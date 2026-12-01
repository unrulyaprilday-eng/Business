'use strict';

// Business invariants only. Hooks are injected into an in-memory source copy;
// no browser, production test API, dependency, or saved production data is used.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const projectRoot = path.join(__dirname, '..');
const pageName = '新渠道管理';
const sourcePath = path.join(projectRoot, 'custom', 'js', pageName + '.js');
const source = fs.readFileSync(sourcePath, 'utf8');
const packagesPath = path.join(projectRoot, 'custom', 'js', 'channel-management-packages.js');
const storageKey = 'business.channel-management.v1';
const startup = "  if (document.readyState === 'loading')";
assert.equal(source.split(startup).length, 2, 'Expected one startup hook location');
const injection = `
  window.__coreTest = {
    makeSeed: makeSeed, clone: clone, checkDownload: checkDownload, loadState: loadState,
    validPackage: validPackage, scheduleBuilds: scheduleBuilds, requestLinkBuild: requestLinkBuild,
    buildCompatibility: buildCompatibility, isVersionBelow: isVersionBelow, showBuildWarnings: showBuildWarnings,
    saveState: saveState, editor: editor, dialog: dialog, globalConfig: globalConfig, escape: esc,
    packageBuildRequired: packageBuildRequired, packageDownloadType: packageDownloadType,
    mediaTrackingFor: mediaTrackingFor,
    newChannel: newChannel, closeModal: closeModal, csvDownload: csvDownload,
    onAction: onAction, confirmStatus: confirmStatus, normalizeState: normalizeState,
    filteredChannels: filteredChannels, renderChannels: renderChannels,
    setFilters: function (value) { filters = clone(value); },
    setSelected: function (ids) { selected = new Set(ids); },
    go: go, navigateUrl: navigateUrl, safeReturnUrl: safeReturnUrl, normalizedContext: normalizedContext, init: init, navigateContext: navigateContext,
    currentContext: function () { return clone(currentContext); },
    snapshot: function () { return clone(state); },
    reset: function () { state = normalizeState(makeSeed()); modalOptions = null; modalBaseline = null; selected.clear(); filters = {}; currentView = 'channels'; currentContext = {}; viewContexts = {}; shownBuildWarnings = new Set(); },
    captureDialogs: function (capture) { showDialog = function (options) { modalOptions = options; return capture(options); }; },
    suppressRendering: function () { renderChannels = function () {}; toast = function () {}; }
  };
`;

const saved = new Map();
let failStorage = false;
let capturedDialog;
let lastBlob;
let downloadAnchor;
let writeCount = 0;
let linkOpenCount = 0;
let lastLinkOpen;
let setupStarts = [];
let fakeNow = 1900000000000, timerSerial = 0;
const timers = new Map();
const nodes = {
  'cm-form-status': {textContent: ''},
  'cm-channel-filter': {reset() {}},
  'cm-modal': {hidden: true},
  'cm-app': {inert: false}
};
const documentMock = {
  readyState: 'loading',
  addEventListener() {},
  querySelectorAll() { return []; },
  contains() { return false; },
  getElementById(id) {
    assert.ok(nodes[id], 'Unexpected DOM dependency: ' + id);
    return nodes[id];
  },
  body: {style: {}, appendChild() {}},
  createElement(tag) {
    assert.equal(tag, 'a', 'Only CSV download anchors are expected');
    downloadAnchor = {style: {}, click() { this.clicked = true; }, remove() {}};
    return downloadAnchor;
  }
};
class FormDataMock {
  constructor(form) { this.values = form.values; }
  forEach(callback) {
    Object.entries(this.values).forEach(([name, value]) => {
      if (value == null) return;
      (Array.isArray(value) ? value : [value]).forEach(item => callback(item, name));
    });
  }
}
const context = {
  window: {setTimeout(callback, delay) { const id = ++timerSerial; timers.set(id, {callback, at: fakeNow + delay}); return id; }, clearTimeout(id) { timers.delete(id); }},
  Date: class extends Date { static now() { return fakeNow; } }, Event: class { constructor(type) { this.type = type; } },
  document: documentMock,
  localStorage: {
    getItem(key) { return saved.get(key) || null; },
    setItem(key, value) {
      if (failStorage) throw new Error('Storage denied');
      writeCount++;
      saved.set(key, value);
    }
  },
  FormData: FormDataMock,
  Blob,
  URLSearchParams,
  URL: {createObjectURL(blob) { lastBlob = blob; return 'blob:core-test'; }, revokeObjectURL() {}},
  navigator: {},
  console
};
vm.createContext(context);
vm.runInContext(fs.readFileSync(packagesPath, 'utf8'), context, {filename: packagesPath});
vm.runInContext(source.replace(startup, injection + startup), context, {filename: sourcePath});
const linksSource = fs.readFileSync(path.join(projectRoot, 'custom/js/channel-management-links.js'), 'utf8');
vm.runInContext(linksSource, context);
const core = context.window.__coreTest;
context.window.CMLinks.open = function (channelId, options) { linkOpenCount++; lastLinkOpen = {channelId, options}; };
const startSetup = context.window.CMLinks.startSetup;
context.window.CMLinks.startSetup = function (channelId) {
  setupStarts.push({channelId, state: plain(core.snapshot()), stored: JSON.parse(saved.get(storageKey)), writes: writeCount});
  assert.equal(typeof startSetup, 'function', 'Guided creation requires the real setup entry point');
  return startSetup.apply(this, arguments);
};
context.window.CM = {
  getState: core.snapshot, saveState: core.saveState, escape: core.escape,
  packageBuildRequired: core.packageBuildRequired, packageDownloadType: core.packageDownloadType,
  requestLinkBuild: core.requestLinkBuild, buildCompatibility: core.buildCompatibility, isVersionBelow: core.isVersionBelow,
  mediaTrackingFor: core.mediaTrackingFor,
  dialog: core.dialog, go() {}, toast() {}
};
core.captureDialogs(options => { capturedDialog = options; return {}; });
core.suppressRendering();
const plain = value => JSON.parse(JSON.stringify(value));

function reset() {
  core.reset();
  saved.clear();
  capturedDialog = null;
  writeCount = 0;
  linkOpenCount = 0;
  lastLinkOpen = null;
  setupStarts = [];
  failStorage = false;
  timers.clear();
  nodes['cm-form-status'].textContent = '';
}
function fakeForm(values) {
  return {
    values: plain(values),
    elements: new Proxy({}, {get() { return {focus() {}}; }}),
    querySelectorAll() { return []; }
  };
}
function submit(options, form, submitter) {
  let closed = false;
  const result = options.onSubmit(form, () => { closed = true; core.closeModal(); }, submitter);
  return {closed, result};
}
function finishBuild() {
  fakeNow += 1600;
  const timer = [...timers.values()].find(item => item.at <= fakeNow);
  assert.ok(timer, 'A requested build should schedule its completion');
  timer.callback();
}
function buildFor(snapshot, channelId, linkId) {
  return snapshot.channelPackages.find(record => record.channelId === channelId && record.linkId === linkId);
}
function channelValues(overrides) {
  return Object.assign({name: 'Created channel', status: 'enabled', agent: '', remark: '', memberTag: ''}, overrides);
}
function linkValues(overrides) {
  return Object.assign({media: 'Facebook', linkName: 'new-link', domain: 'm.play-demo.com', destination: 'lobby', type: 'link', packageId: 'PK1001', status: 'enabled'}, overrides);
}
function assertUniqueIdentities(snapshot) {
  assert.equal(new Set(snapshot.channels.map(channel => channel.id)).size, snapshot.channels.length, 'Channel IDs must be unique even when created in the same millisecond');
  assert.equal(new Set(snapshot.channels.map(channel => channel.code.toLowerCase())).size, snapshot.channels.length, 'Generated promotion codes must be case-insensitively unique');
  for (const channel of snapshot.channels) assert.match(channel.code, /^[A-Za-z0-9_-]{2,32}$/);
}
function entryValues(overrides) {
  return Object.fromEntries(Object.entries(linkValues(overrides)).map(([key, value]) => ['linkEntry_' + key, value]));
}
const tests = [];
function test(name, run) { tests.push({name, run}); }

test('Static page keeps local assets, empty Axure base, unique IDs and fallback content', () => {
  const html = fs.readFileSync(path.join(projectRoot, pageName + '.html'), 'utf8');
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length, 'HTML IDs must be unique');
  assert.match(html, /<div\b[^>]*\bid="base"[^>]*>\s*<\/div>/);
  assert.match(html, /<tbody\b[^>]*id="cm-channel-rows"[^>]*>\s*<tr>/);
  for (const id of ['cm-packages', 'cm-reports', 'cm-modal', 'cm-toast', 'cm-batch-bar']) {
    const tag = [...html.matchAll(/<[a-z][^>]*>/gi)].map(match => match[0]).find(value => value.includes('id="' + id + '"'));
    assert.ok(tag && /\bhidden\b/.test(tag), id + ' must start hidden');
  }
  const urls = [...html.matchAll(/\b(?:href|src)="([^"]+)"/g)].map(match => match[1]);
  const generatedLinks = [...source.matchAll(/\bhref="([^"#?]+\.html)"/g)].map(match => match[1]);
  for (const url of urls.concat(generatedLinks)) {
    assert.ok(!/^(?:[a-z]+:|\/|\\|[A-Z]:)/i.test(url), 'Page references must be relative: ' + url);
    const file = decodeURIComponent(url.split(/[?#]/)[0]);
    if (file) assert.ok(fs.existsSync(path.join(projectRoot, file)), 'Missing page reference: ' + file);
  }
  assert.match(html, new RegExp('<title>' + pageName + '</title>'));
  assert.match(html, /data-axure-page-id="placement_channel_management"/);
  assert.doesNotMatch(html, /充值引导|强制下载|下载弹窗|下载条件|下载入口|cm-advanced|batch-download|更多筛选/);
  assert.match(html,/name="start"/);assert.match(html,/name="end"/);
});

test('Axure runtime order matches the stable report page and custom modules load last', () => {
  const html = fs.readFileSync(path.join(projectRoot, pageName + '.html'), 'utf8');
  const stable = fs.readFileSync(path.join(projectRoot, '渠道报表.html'), 'utf8');
  const scriptTags = value => [...value.matchAll(/<script\b([^>]*\bsrc="([^"]+)"[^>]*)>/gi)];
  const runtime = value => scriptTags(value).map(match => match[2]).filter(url => url.startsWith('resources/scripts/') && !url.endsWith('/ios.js'));
  assert.deepEqual(runtime(html), runtime(stable));
  for (const match of scriptTags(html)) {
    if (match[2].startsWith('resources/scripts/')) assert.doesNotMatch(match[1], /\b(?:defer|async)\b/i);
  }
  const scripts = scriptTags(html).map(match => match[2]);
  assert.ok(scripts.indexOf('data/document.js') < scripts.indexOf('files/' + pageName + '/data.js'));
  const requiredTail = ['custom/js/axure-custom-page-ready.js', 'resources/scripts/axure/ios.js', 'custom/js/placement-landing-catalog.js', 'custom/js/channel-management-packages.js', 'custom/js/channel-management-links.js', 'custom/js/channel-management-reports.js', 'custom/js/placement-spend.js', 'custom/js/' + pageName + '.js', 'custom/js/channel-package-policy-alert.js'];
  assert.deepEqual(scripts.slice(-requiredTail.length), requiredTail);
  assert.ok(html.indexOf('id="cm-modal"') < html.indexOf('src="custom/js/axure-custom-page-ready.js"'));
});

test('Menu identity, first position, page data and saved snapshot remain aligned', () => {
  let documentData, pageData;
  vm.runInNewContext(fs.readFileSync(path.join(projectRoot, 'data', 'document.js'), 'utf8'), {$axure: {loadDocument(value) { documentData = value; }}});
  vm.runInNewContext(fs.readFileSync(path.join(projectRoot, 'files', pageName, 'data.js'), 'utf8'), {$axure: {loadCurrentPage(value) { pageData = value; }}});
  const snapshot = JSON.parse(fs.readFileSync(path.join(__dirname, 'ai-menu-snapshot.json'), 'utf8'));
  const all = [];
  function walk(nodes) { for (const node of nodes || []) { all.push(node); walk(node.children); } }
  walk(documentData.sitemap.rootNodes);
  assert.equal(all.filter(node => node.id === 'placement_channel_management').length, 1);
  assert.equal(new Set(all.map(node => node.id)).size, all.length, 'Sitemap IDs must be unique');
  const parent = all.find(node => node.id === 'agent_placement_management');
  assert.ok(parent, 'Expected placement management menu');
  assert.equal(parent.children[0].id, 'placement_channel_management');
  assert.equal(parent.children[0].pageName, pageName);
  assert.equal(parent.children[0].url, pageName + '.html');
  const snapshotNodes = [];
  function collect(nodes) { for (const node of nodes || []) { snapshotNodes.push(node); collect(node.children); } }
  collect(snapshot.rootNodes);
  const savedParent = snapshotNodes.find(node => node.id === 'agent_placement_management');
  assert.deepEqual(plain(savedParent), plain(parent), 'Placement subtree must match the saved menu baseline');
  assert.equal(pageData.url, pageName + '.html');
  assert.equal(pageData.page.name, pageName);
  assert.equal(pageData.page.packageId, 'placement_channel_management');
  for (const key of ['defaultAdaptiveView', 'adaptiveViews', 'sketchKeys', 'variables']) assert.ok(key in pageData, 'Missing page-data field: ' + key);
  for (const key of ['masters', 'objectPaths']) assert.ok(key in pageData.page, 'Missing page field: ' + key);
  assert.ok(Array.isArray(pageData.page.diagram.objects));
  assert.ok(Array.isArray(pageData.page.annotations));
});

test('Renamed page and menu Chinese labels retain the expected Unicode code points', () => {
  assert.deepEqual([...pageName].map(character => character.codePointAt(0)), [0x65b0, 0x6e20, 0x9053, 0x7ba1, 0x7406]);
  for (const relative of [pageName + '.html', 'custom/js/' + pageName + '.js', 'custom/css/' + pageName + '.css', 'files/' + pageName + '/data.js', 'data/document.js', 'scripts/ai-menu-snapshot.json']) {
    const text = fs.readFileSync(path.join(projectRoot, relative), 'utf8');
    assert.ok(!text.includes('\ufffd'), 'Unexpected replacement character: ' + relative);
    if (relative.endsWith('.html') || relative.endsWith('/data.js') || relative === 'data/document.js' || relative.endsWith('.json')) assert.ok(text.includes(pageName), 'Expected page label missing or corrupted: ' + relative);
    assert.ok(!/\?{3,}/.test(text), 'Suspicious question-mark label: ' + relative);
  }
});

test('Page navigation uses relative target pages and preserves the complete shared query', () => {
  const values = {start: '2026-11-01', end: '2026-11-12', channelId: 'CH1001', media: 'Facebook', link: 'LK-CH1001-MAIN', currency: 'INR', packageId: 'PK1001', version: '2.4.0', period: 'day', source: 'funds', scene: 'download', promotionMetrics: 'funds', classify: 'link', breakdown: 'channel', metrics: 'firstPay', category: 'recharge', group: 'channel', returnView: 'roi', returnUrl: '投放数据报表.html?view=roi&currency=INR'};
  for (const [view, file] of Object.entries({channels: '新渠道管理.html', packages: '新渠道管理.html', updates: '新渠道管理.html', spend: '广告消耗数据.html', daily: '投放数据报表.html', roi: '投放数据报表.html', promotion: '渠道报表.html', conversion: '渠道报表.html', retention: '渠道报表.html', detail: '渠道报表明细.html'})) {
    const address = core.navigateUrl(view, values);
    assert.equal(address.split('?')[0], file);
    const params = new URLSearchParams(address.split('?')[1]);
    assert.equal(params.get('view'), view);
    assert.equal(params.get('channel'), 'CH1001');
    assert.equal(params.get('package'), 'PK1001');
    assert.equal(params.get('link'), 'LK-CH1001-MAIN');
    for (const key of ['start', 'end', 'media', 'currency', 'version', 'period', 'source', 'scene', 'promotionMetrics', 'classify', 'breakdown', 'metrics', 'category', 'group', 'returnView', 'returnUrl']) assert.equal(params.get(key), values[key], key);
  }
  for (const unsafe of ['https://example.test/', '//example.test/', '../新渠道管理.html', 'javascript:alert(1)', '新渠道管理.html\\evil', '%2e%2e/新渠道管理.html']) assert.equal(core.safeReturnUrl(unsafe), false, unsafe);
  assert.equal(new URLSearchParams(core.navigateUrl('detail', {returnUrl: '//evil.test', returnView: 'unknown'}).split('?')[1]).has('returnUrl'), false);
  context.window.location = {href: '新渠道管理.html'};
  core.go('promotion', values);
  assert.ok(context.window.location.href.startsWith('渠道报表.html?'));
  assert.equal(new URLSearchParams(context.window.location.href.split('?')[1]).get('end'), values.end);
});

test('Each page bootstraps its own view and keeps external context and normalized module filters', () => {
  const originalPackages = context.window.CMPackages, originalReports = context.window.CMReports, originalSpend = context.window.CMSpend, originalApi = context.window.CM;
  const renderCalls = [], urls = [];
  context.history = {replaceState(_state, _title, url) { urls.push(url); }};
  context.window.CMPackages = {init() {}, render(value) { renderCalls.push({view: 'packages', context: plain(value)}); }};
  context.window.CMReports = {init() {}, render(view, value) { renderCalls.push({view, context: plain(value)}); context.window.CM.navigateContext({start: value.start, end: '2026-11-11', link: value.link, source: value.source, promotionMetrics: 'funds'}); }};
  context.window.CMSpend = {init() {}, render(value) { renderCalls.push({view: 'spend', context: plain(value)}); context.window.CM.navigateContext({end: '2026-11-11'}); }};
  for (const id of ['cm-app', 'cm-modal', 'cm-channel-filter', 'cm-channels', 'cm-packages', 'cm-spend', 'cm-reports']) {
    nodes[id] = Object.assign(nodes[id] || {}, {addEventListener() {}});
  }
  nodes['cm-channel-filter'].elements = {keyword: {value: ''}};
  try {
    for (const [pageType, view] of [['channels', 'updates'], ['spend', 'spend'], ['placement', 'daily'], ['reports', 'retention'], ['detail', 'detail']]) {
      documentMock.body.dataset = {cmPage: pageType};
      context.window.location = {search: '?view=' + view + '&start=2026-11-01&end=2026-11-12&channel=CH1001&link=LK-CH1001-MAIN&source=funds&currency=INR&promotionMetrics=funds&entry=add'};
      core.init();
      const call = renderCalls[renderCalls.length - 1];
      assert.equal(call.view, view);
      assert.equal(call.context.channelId, 'CH1001');
      assert.equal(call.context.link, 'LK-CH1001-MAIN');
      assert.equal(call.context.start, '2026-11-01');
      assert.equal(call.context.currency, 'INR');
      assert.equal(call.context.source, 'funds');
      const params = new URLSearchParams(urls[urls.length - 1].split('?')[1]);
      assert.equal(params.get('end'), '2026-11-11', 'outer navigation must not overwrite normalized module filters');
      if (view === 'spend') assert.equal(params.has('entry'), false, 'spend entry opens only once');
    }
    // Switching report tabs keeps each view's filter context and never navigates away.
    documentMock.body.dataset = {cmPage: 'reports'};
    context.window.location = {search: '?view=promotion&channel=CH1001&link=LK-CH1001-MAIN&start=2026-11-01'};
    core.init();
    context.window.CM.go('conversion', {link: 'new-link'});
    context.window.CM.go('promotion');
    assert.equal(core.currentContext().link, 'LK-CH1001-MAIN', 'returning to a view restores its prior link filter');
    context.window.CM.go('conversion');
    assert.equal(core.currentContext().link, 'new-link', 'new link aliases override old inherited link IDs');
  } finally {
    context.window.CMPackages = originalPackages; context.window.CMReports = originalReports; context.window.CMSpend = originalSpend; context.window.CM = originalApi;
    delete documentMock.body.dataset;
  }
});

test('Entity drill-ins clear conflicting remembered filters while preserving the active dates', () => {
  const originalPackages = context.window.CMPackages, originalReports = context.window.CMReports, originalLinks = context.window.CMLinks, originalApi = context.window.CM;
  context.window.CMReports = {init() {}, render() {}};
  for (const id of ['cm-app', 'cm-modal', 'cm-channel-filter', 'cm-channels', 'cm-packages', 'cm-spend', 'cm-reports']) nodes[id] = Object.assign(nodes[id] || {}, {addEventListener() {}});
  nodes['cm-channel-filter'].elements = {keyword: {value: ''}};
  context.window.location = {search: '?view=channels&start=2026-11-03&end=2026-11-09&channel=CH1003&media=Google&currency=USD&link=search-brand-03&package=PK1001&version=2.4.0&source=native&scene=app&category=native'};
  documentMock.body.dataset = {cmPage: 'channels'};
  const linksSource = fs.readFileSync(path.join(projectRoot, 'custom/js/channel-management-links.js'), 'utf8');
  const packagesSource = fs.readFileSync(packagesPath, 'utf8');
  try {
    vm.runInContext(linksSource.replace('  window.CMLinks =', '  window.__entityLinkAction = action;\n  window.CMLinks ='), context);
    vm.runInContext(packagesSource.replace('  window.CMPackages =', '  window.__entityPackageReport = packageReport;\n  window.__entityPackageChannel = function (id) { filters.channelId = id; };\n  window.CMPackages ='), context);
    core.init();
    assert.equal(capturedDialog.title, '渠道包版本不兼容', 'Entering channels shows the B-side warning');
    core.closeModal();
    const dirty = {channelId: 'CH1003', media: 'Google', currency: 'USD', link: 'search-brand-03', packageId: 'PK1001', version: '2.4.0', source: 'native', scene: 'app', category: 'native'};
    function assertRoute(view, channelId, linkId, packageId) {
      const params = new URLSearchParams(context.window.location.href.split('?')[1]);
      assert.equal(params.get('view'), view);
      assert.equal(params.get('start'), '2026-11-03');
      assert.equal(params.get('end'), '2026-11-09');
      assert.equal(params.get('channel') || '', channelId);
      assert.equal(params.get('link') || '', linkId);
      assert.equal(params.get('package') || '', packageId);
      for (const key of ['media', 'currency', 'version', 'source', 'scene']) assert.equal(params.has(key), false, key + ' must not conflict with the chosen entity');
      assert.equal(params.get('category'), 'all');
    }
    core.onAction('report', 'CH1001');
    assertRoute('promotion', 'CH1001', '', '');
    context.window.CM.navigateContext(dirty);
    context.window.__entityLinkAction('CH1002', 'report', 'LK-CH1002-MAIN');
    assertRoute('promotion', 'CH1002', 'LK-CH1002-MAIN', '');
    context.window.CM.navigateContext(dirty);
    context.window.__entityPackageChannel('');
    context.window.__entityPackageReport('PK1002');
    assertRoute('conversion', '', '', 'PK1002');
    context.window.CM.navigateContext(dirty);
    context.window.__entityPackageChannel('CH1002');
    context.window.__entityPackageReport('PK1003');
    assertRoute('conversion', 'CH1002', '', 'PK1003');
  } finally {
    context.window.CMPackages = originalPackages; context.window.CMReports = originalReports; context.window.CMLinks = originalLinks; context.window.CM = originalApi;
    delete documentMock.body.dataset;
  }
});

test('Saving is atomic on storage failure and isolates caller-owned data', () => {
  const before = core.snapshot(), next = core.snapshot();
  next.channels[0].name = 'Changed';
  failStorage = true;
  assert.throws(() => core.saveState(next), /保存失败/);
  assert.deepEqual(plain(core.snapshot()), plain(before));
  assert.equal(saved.size, 0);
  failStorage = false;
  core.saveState(next);
  next.channels[0].name = 'Changed after save';
  assert.equal(core.snapshot().channels[0].name, 'Changed');
  assert.equal(JSON.parse([...saved.values()][0]).channels[0].name, 'Changed');
});

test('Saving channel changes merges a newer external advertising-spend domain', () => {
  const before = core.snapshot();
  core.editor(before.channels[0].id);
  const dialog = capturedDialog, newer = core.snapshot();
  newer.spend.push({id: 'SP-OTHER-PAGE', date: '2026-11-10', channelId: 'CH1001', media: 'Facebook', currency: 'INR', amount: 123, note: 'Another page'});
  saved.set(storageKey, JSON.stringify(newer));
  assert.equal(submit(dialog, fakeForm(channelValues({name: 'Edited with fresh spend'}))).closed, true);
  const after = core.snapshot(), persisted = JSON.parse(saved.get(storageKey));
  assert.equal(after.channels[0].name, 'Edited with fresh spend');
  assert.deepEqual(plain(after.spend), plain(newer.spend));
  assert.deepEqual(plain(persisted.spend), plain(newer.spend));
  assert.deepEqual(plain(after.channels[0].links), plain(before.channels[0].links));
});

test('Saving spend merges newer channel profiles without restoring stale channel values', () => {
  const next = core.snapshot(), newer = core.snapshot();
  next.spend.push({id: 'SP-LOCAL', date: '2026-11-10', channelId: 'CH1001', media: 'Facebook', currency: 'INR', amount: 99, note: 'Local spend'});
  newer.channels[0].name = 'External profile';
  newer.channels[0].links[0].linkName = 'external-entry';
  newer.channels[0].links[0].packageId = 'PK1003';
  core.normalizeState(newer);
  saved.set(storageKey, JSON.stringify(newer));
  core.saveState(next);
  const after = core.snapshot();
  assert.equal(after.channels[0].name, 'External profile');
  assert.equal(after.channels[0].links[0].linkName, 'external-entry');
  assert.equal(after.channels[0].links[0].packageId, 'PK1003');
  assert.deepEqual(plain(after.channelPackages), plain(newer.channelPackages));
  assert.deepEqual(plain(after.spend), plain(next.spend));
  assert.deepEqual(JSON.parse(saved.get(storageKey)).channels, plain(after.channels));
});

test('Conflicting channel saves reject atomically and preserve the external version and submitted draft', () => {
  const before = core.snapshot();
  core.editor(before.channels[0].id);
  const dialog = capturedDialog, newer = core.snapshot();
  newer.channels[0].name = 'Other-page profile';
  saved.set(storageKey, JSON.stringify(newer));
  const form = fakeForm(channelValues({name: 'My unsaved profile'})), draft = plain(form.values);
  assert.throws(() => submit(dialog, form), /刷新|重新|更新|冲突|其他/);
  assert.deepEqual(plain(core.snapshot()), plain(before));
  assert.deepEqual(JSON.parse(saved.get(storageKey)), plain(newer));
  assert.deepEqual(plain(form.values), draft);
  assert.equal(writeCount, 0);
});

test('Finishing a requested build cannot let an old channel form overwrite a newer external profile', () => {
  const fixture = core.snapshot();
  fixture.channels[0].links[0].packageId = 'PK1003';
  core.saveState(fixture);
  core.requestLinkBuild(fixture.channels[0].id, fixture.channels[0].links[0].id);
  core.editor(fixture.channels[0].id);
  const dialog = capturedDialog, newer = core.snapshot();
  newer.channels[0].name = 'External profile while form open';
  saved.set(storageKey, JSON.stringify(newer));
  finishBuild();
  const synchronized = core.snapshot(), previousWrites = writeCount;
  assert.equal(synchronized.channels[0].name, 'External profile while form open');
  const form = fakeForm(channelValues({name:'Old form draft'})), draft = plain(form.values);
  assert.throws(() => submit(dialog, form), /刷新|重新|更新|冲突|其他/);
  assert.deepEqual(plain(core.snapshot()), plain(synchronized));
  assert.deepEqual(JSON.parse(saved.get(storageKey)), plain(synchronized));
  assert.deepEqual(plain(form.values), draft);
  assert.equal(writeCount, previousWrites);
});

test('Finishing a requested build may synchronize unrelated spend while the open channel form still saves', () => {
  const fixture = core.snapshot();
  fixture.channels[0].links[0].packageId = 'PK1003';
  core.saveState(fixture);
  core.requestLinkBuild(fixture.channels[0].id, fixture.channels[0].links[0].id);
  core.editor(fixture.channels[0].id);
  const dialog = capturedDialog, newer = core.snapshot();
  newer.spend.push({id:'SP-DURING-EDIT',date:'2026-11-10',channelId:'CH1001',media:'Facebook',currency:'INR',amount:45,note:'External spend'});
  saved.set(storageKey, JSON.stringify(newer));
  finishBuild();
  assert.equal(submit(dialog, fakeForm(channelValues({name:'Profile after background build'}))).closed, true);
  assert.equal(core.snapshot().channels[0].name, 'Profile after background build');
  assert.deepEqual(plain(core.snapshot().spend), plain(newer.spend));
});

test('Public defaults apply to future channels without rewriting existing ones', () => {
  const fixture = core.snapshot();
  fixture.global.phone = 'required'; fixture.global.email = 'required';
  Object.assign(fixture.global,{show:false,popup:true,rechargeApp:true,rechargeCount:7,force:'app',days:-1,deposits:'legacy'});
  core.saveState(fixture);
  const before = core.snapshot();
  core.globalConfig();
  assert.doesNotMatch(capturedDialog.html, /name="(?:show|currency|language|phone|email|popup|rechargeApp|rechargeCount|force|days|deposits|withdrawals|inGame|reward)"|下载入口/);
  assert.match(capturedDialog.html, /name="maskLinks"/);
  const result = submit(capturedDialog, fakeForm({domain: 'new.example.com', currency: 'USD', language: '简体中文', show: 'yes', popup: 'yes', phone: 'follow', email: 'follow', maskLinks: 'yes', rechargeApp: 'yes', rechargeCount: '4'}));
  assert.equal(result.closed, true);
  assert.deepEqual(plain(core.snapshot().channels), plain(before.channels));
  assert.equal(core.snapshot().global.phone, 'required', 'Removed verification inputs cannot overwrite historical defaults');
  assert.equal(core.snapshot().global.email, 'required');
  assert.deepEqual(plain(core.snapshot().global),Object.assign(plain(before.global),{domain:'new.example.com',maskLinks:true}),'Only domain and masking may change');
  const next = core.newChannel();
  assert.equal(next.domain, 'new.example.com');
  assert.equal('currency' in next, false);
  assert.equal('language' in next, false);
  assert.equal('download' in next,false);
  assert.equal(next.restrictions.masked, true);
  assert.equal(next.restrictions.phone, 'follow', 'New channels always follow site verification');
  assert.equal(next.restrictions.email, 'follow');
});

test('Seed and new channels omit download defaults while historical metadata cannot block enabling',()=>{
  const seed=core.makeSeed();
  for(const channel of seed.channels) assert.equal('download' in channel,false);
  assert.equal('show' in seed.global,false);
  assert.equal('download' in core.newChannel(),false);
  const fixture=core.snapshot(),channel=fixture.channels[0];channel.status='disabled';
  channel.download={show:false,types:[],force:'app'};
  for(const link of channel.links) link.config.download={show:false,popup:true,force:'app',days:-1,deposits:'invalid',withdrawals:-3,inGame:true,reward:true};
  core.saveState(fixture);const before=core.snapshot();
  core.confirmStatus([channel.id],true);assert.equal(submit(capturedDialog,fakeForm({})).closed,true);
  assert.equal(core.snapshot().channels[0].status,'enabled');
  assert.deepEqual(plain(core.snapshot().channels[0].links),plain(before.channels[0].links));
});

test('Public-default storage failures preserve every saved channel and the submitted draft', () => {
  const before = core.snapshot();
  core.globalConfig();
  const form = fakeForm({domain: 'new.example.com', show: 'yes', popup: 'yes', phone: 'required', email: 'follow', maskLinks: 'yes', rechargeApp: 'yes', rechargeCount: '4'});
  const draft = plain(form.values);
  failStorage = true;
  assert.throws(() => submit(capturedDialog, form), /保存失败/);
  assert.deepEqual(plain(core.snapshot()), plain(before));
  assert.deepEqual(plain(form.values), draft);
  assert.equal(writeCount, 0);
});

test('Channels can be saved as profile-only drafts and promotion codes are generated by the system', () => {
  const before = core.snapshot();
  for (const suppliedCode of ['', 'aaaa', '?invalid', 'USER_SUPPLIED']) {
    core.editor();
    assert.doesNotMatch(capturedDialog.html, /name="code"/);
    assert.equal(capturedDialog.title, '1 / 2 新增渠道');
    assert.equal(capturedDialog.secondarySubmitLabel, '仅保存渠道');
    for (const name of ['name', 'status', 'agent', 'memberTag', 'remark']) assert.ok(capturedDialog.html.includes('name="' + name + '"'), 'Channel form must retain profile field: ' + name);
    assert.doesNotMatch(capturedDialog.html, /name="(?:currency|language|phone|email|region|countries|masked|memberLevel)"/);
    const statusInput = capturedDialog.html.match(/<input\b[^>]*name="status"[^>]*>/);
    assert.ok(statusInput); assert.match(statusInput[0], /type="checkbox"/); assert.match(statusInput[0], /role="switch"/); assert.match(statusInput[0], /value="enabled"/); assert.match(statusInput[0], /\bchecked\b/);
    assert.equal(submit(capturedDialog, fakeForm(channelValues({code: suppliedCode, agent: 'agent-01', memberTag: 'video', remark: 'Saved profile', phone: 'required', email: 'required', region: 'yes', countries: 'INVALID', masked: 'yes', memberLevel: 'INJECTED'})), {value: 'finish'}).closed, true);
    const created = core.snapshot().channels[0];
    assert.notEqual(created.code, suppliedCode);
    assert.deepEqual(plain(created.links), []);
    assert.deepEqual(plain(created.mediaList), []);
    assert.equal(created.agent, 'agent-01'); assert.equal(created.memberTag, 'video'); assert.equal(created.remark, 'Saved profile');
    assert.equal(created.restrictions.phone, 'follow'); assert.equal(created.restrictions.email, 'follow');
    assert.equal(created.restrictions.region, false); assert.equal(created.restrictions.countries, ''); assert.equal(created.restrictions.masked, before.global.maskLinks);
    assert.ok(!created.memberLevel, 'Removed member-level binding cannot be injected');
    assertUniqueIdentities(core.snapshot());
  }
  const after = core.snapshot();
  assert.deepEqual(plain(after.channels.slice(4)), plain(before.channels));
  assert.deepEqual(plain(after.spend), plain(before.spend));
  assert.deepEqual(plain(after.channelPackages), plain(before.channelPackages));
  assert.equal(linkOpenCount, 0, 'Creating profile-only channels returns to the list');
  assert.equal(setupStarts.length, 0, 'Only-save must not enter media setup');
});

test('Step one contains only channel fields and cancellation never writes a draft', () => {
  const before = core.snapshot();
  const entryForm = context.window.CMLinks.entryForm;
  context.window.CMLinks.entryForm = function () { throw new Error('Step one constructed an entry form'); };
  try { core.editor(); } finally { context.window.CMLinks.entryForm = entryForm; }
  assert.equal(capturedDialog.title, '1 / 2 新增渠道');
  assert.equal(capturedDialog.submitLabel, '保存并新增链接');
  assert.doesNotMatch(capturedDialog.html, /name="(?:configureEntry|selectedEntry|linkEntry_[^"]+|media|trackingMedia|customMedia|provider|pixel|registerEvent|firstPayEvent|repeatPayEvent|linkName|domain|destination|type|packageId)"/);
  core.closeModal();
  assert.deepEqual(plain(core.snapshot()), plain(before));
  assert.equal(writeCount, 0); assert.equal(saved.has(storageKey), false);
  assert.equal(timers.size, 0); assert.equal(setupStarts.length, 0);
});

test('Primary submission saves a unique channel independently before opening its complete link editor', () => {
  const before = core.snapshot();
  core.editor();
  const dialog = capturedDialog;
  const form = fakeForm({...channelValues({configureEntry: 'yes', code: 'IGNORED'}), ...entryValues({packageId: 'MISSING', pixel: 'IGNORED-LINK-PIXEL'})});
  const submittedDraft = plain(form.values);
  failStorage = true;
  assert.throws(() => submit(dialog, form), /保存失败/);
  assert.deepEqual(plain(core.snapshot()), plain(before));
  assert.deepEqual(plain(form.values), submittedDraft);
  assert.equal(capturedDialog, dialog, 'A failed save keeps step one open');
  assert.equal(setupStarts.length, 0, 'A failed save cannot enter media setup');
  assert.equal(writeCount, 0); assert.equal(timers.size, 0);
  failStorage = false;
  assert.equal(submit(dialog, form).closed, true);
  const after = core.snapshot(), created = after.channels[0];
  assert.equal(writeCount, 1, 'The channel is saved without any media or link transaction');
  assert.deepEqual(plain(created.links), []); assert.deepEqual(plain(created.mediaList), []);
  assert.notEqual(created.code, 'IGNORED');
  assert.equal(setupStarts.length, 1); assert.equal(setupStarts[0].channelId, created.id);
  assert.equal(setupStarts[0].writes, 1);
  assert.deepEqual(setupStarts[0].state, plain(after));
  assert.deepEqual(setupStarts[0].stored.channels[0], plain(created), 'Media setup starts after the channel is persisted');
  assert.match(capturedDialog.title, /^2 \/ 2 新增推广链接/);
  assert.notEqual(capturedDialog, dialog, 'The real setup entry point opens the second dialog');
  assert.match(capturedDialog.html, /name="mediaName"/);
  assert.match(capturedDialog.html, /name="mediaType"/);
  assert.match(capturedDialog.html, /name="provider"/);
  assert.match(capturedDialog.html, /name="mediaMode"/);
  assert.match(capturedDialog.html, /name="linkName"/);
  assert.match(capturedDialog.html, /name="packageId"/);
  assert.doesNotMatch(capturedDialog.html, /name="(?:customMedia|trackingMedia|linkEntry_[^"]+)"/);
  assert.deepEqual(plain(after.channels.slice(1)), plain(before.channels));
  assert.deepEqual(plain(after.spend), plain(before.spend));
  assert.deepEqual(plain(after.channelPackages), plain(before.channelPackages));
  assertUniqueIdentities(after);
  core.closeModal();
  assert.deepEqual(plain(core.snapshot()), plain(after), 'Cancelling setup preserves the independently saved channel');
  assert.equal(writeCount, 1);
});

test('Invalid channel values keep step one open without writing or starting media setup', () => {
  const before = core.snapshot(); core.editor();
  const dialog = capturedDialog;
  assert.throws(() => submit(dialog, fakeForm(channelValues({name: ''}))), /渠道名称/);
  assert.equal(writeCount, 0); assert.deepEqual(plain(core.snapshot()), plain(before));
  assert.equal(capturedDialog, dialog); assert.equal(setupStarts.length, 0);
});

test('Guided creation saves link and inline media together in the second step', () => {
  const before = core.snapshot();
  core.editor();
  assert.equal(submit(capturedDialog, fakeForm(channelValues({name: 'Guided channel'}))).closed, true);
  const channel = core.snapshot().channels[0], mediaDialog = capturedDialog;
  assert.equal(mediaDialog.title, '2 / 2 新增推广链接 · Guided channel');
  const mediaDraft={...linkValues(),mediaMode:'new',mediaName: 'Ignored injected media', mediaType:'tiktok', provider: 'TikTok Pixel', pixel: 'guided-pixel', registerEvent: 'register', firstPayEvent: 'first-pay', repeatPayEvent: 'repeat-pay'};
  const savedChannel=core.snapshot();
  assert.throws(()=>submit(mediaDialog,fakeForm({...mediaDraft,mediaType:''})),/媒体|类型/);assert.deepEqual(plain(core.snapshot()),plain(savedChannel));assert.equal(writeCount,1);
  failStorage=true;assert.throws(()=>submit(mediaDialog,fakeForm(mediaDraft)),/保存失败/);assert.deepEqual(plain(core.snapshot()),plain(savedChannel));assert.equal(capturedDialog,mediaDialog);assert.equal(writeCount,1);
  failStorage=false;assert.equal(submit(mediaDialog, fakeForm(mediaDraft)).closed, true);
  const after = core.snapshot(), configured = after.channels.find(item => item.id === channel.id);
  assert.equal(writeCount, 2, 'Channel is saved first, then link and media are persisted atomically');
  assert.match(capturedDialog.title,/^推广链接/);
  assert.equal(configured.mediaProfiles.length,1);
  const profile=configured.mediaProfiles[0];
  assert.equal(profile.name,'TikTok');assert.equal(profile.type,'tiktok');assert.equal(profile.tracking.pixel,'guided-pixel');
  assert.equal(configured.links[0].mediaConfigId,profile.id);assert.equal(configured.links[0].media,'TikTok');
  assert.equal(configured.code, channel.code);
  assert.equal(configured.links.length,1);
  assert.deepEqual(plain(after.channels.slice(1)), plain(before.channels));
  assert.equal(after.channelPackages.length,before.channelPackages.length+1);
  assert.equal(buildFor(after, channel.id, configured.links[0].id).status, 'pending');
  assert.equal(timers.size, 0, 'Saving the link must not launch a build');
  assert.deepEqual(plain(after.channelPackages.filter(record=>record.channelId!==channel.id)),plain(before.channelPackages));
  assert.deepEqual(plain(after.spend), plain(before.spend));
  core.closeModal();
  assert.deepEqual(plain(core.snapshot()), plain(after));
  assert.deepEqual(JSON.parse(saved.get(storageKey)).channels[0], plain(configured));
  assert.equal(writeCount, 2, 'Closing the link list preserves its saved link and media');
  const next = core.snapshot();
  next.channels[0].links = [];
  core.saveState(next);
  const mediaOnly = core.snapshot().channels[0];
  assert.deepEqual(plain(mediaOnly.mediaProfiles), plain(configured.mediaProfiles));
  const markup = context.window.CMLinks.entryForm(mediaOnly).html;
  assert.ok(markup.includes(profile.id) && !markup.includes('legacy:TikTok'), 'Deleting the last link keeps its reusable profile without adding a fake legacy option');
});

test('Editing retains legacy codes and profile-only changes do not modify any saved links', () => {
  const before = core.snapshot(), existing = before.channels[0];
  core.editor(existing.id); core.closeModal(); assert.deepEqual(plain(core.snapshot()), plain(before));
  core.editor(existing.id);
  assert.doesNotMatch(capturedDialog.html, /name="(?:configureEntry|selectedEntry|linkEntry_[^"]+)"/);
  const form = fakeForm(channelValues({name: 'Edited profile', code: 'TAMPERED'})), dialog = capturedDialog;
  failStorage = true; assert.throws(() => submit(dialog, form), /保存失败/); assert.deepEqual(plain(core.snapshot()), plain(before));
  failStorage = false; assert.equal(submit(dialog, form).closed, true);
  const after = core.snapshot();
  assert.equal(after.channels[0].name, 'Edited profile'); assert.equal(after.channels[0].code, existing.code);
  assert.deepEqual(plain(after.channels[0].links), plain(existing.links));
  assert.deepEqual(plain(after.channels.slice(1)), plain(before.channels.slice(1)));
  assert.deepEqual(plain(after.channelPackages), plain(before.channelPackages));
  assert.deepEqual(plain(after.spend), plain(before.spend));
});

test('Profile editing never constructs a promotion-entry form', () => {
  const entryForm = context.window.CMLinks.entryForm;
  context.window.CMLinks.entryForm = function () { throw new Error('Profile editor constructed an entry form'); };
  try {
    core.editor(core.snapshot().channels[0].id);
    assert.match(capturedDialog.html, /name="name"/);
  } finally { context.window.CMLinks.entryForm = entryForm; }
});

test('Editing preserves legacy restrictions and member levels while ignoring removed form fields', () => {
  const fixture = core.snapshot(), original = fixture.channels[0];
  original.restrictions = {phone: 'required', email: 'required', region: true, countries: 'IN, US', masked: true, legacyRule: 'preserved'};
  original.memberLevel = 'Legacy VIP';
  core.saveState(fixture);
  const before = core.snapshot();
  core.editor(original.id);
  assert.doesNotMatch(capturedDialog.html, /name="(?:phone|email|region|countries|masked|memberLevel)"/);
  assert.equal(submit(capturedDialog, fakeForm(channelValues({name: 'Updated retained profile', phone: 'follow', email: 'follow', region: 'no', countries: 'INVALID', masked: 'no', memberLevel: 'INJECTED'}))).closed, true);
  const edited = core.snapshot().channels[0];
  assert.equal(edited.name, 'Updated retained profile');
  assert.equal(edited.memberLevel, before.channels[0].memberLevel);
  assert.deepEqual(plain(edited.restrictions), plain(before.channels[0].restrictions));
  assert.deepEqual(plain(core.snapshot().channels.slice(1)), plain(before.channels.slice(1)));
});

test('Channel status switches save unchecked values as disabled and discard cancelled changes', () => {
  const before = core.snapshot(), channel = before.channels[0];
  assert.equal(channel.status, 'enabled');
  core.editor(channel.id);
  const cancelledDraft = channelValues({status: null});
  core.closeModal();
  assert.deepEqual(plain(core.snapshot()), plain(before));
  assert.equal(writeCount, 0);
  core.editor(channel.id);
  assert.equal(submit(capturedDialog, fakeForm(cancelledDraft)).closed, true);
  assert.equal(core.snapshot().channels[0].status, 'disabled', 'An unchecked checkbox is absent from FormData');
  core.editor(channel.id);
  const statusInput = capturedDialog.html.match(/<input\b[^>]*name="status"[^>]*>/);
  assert.ok(statusInput); assert.match(statusInput[0], /role="switch"/); assert.doesNotMatch(statusInput[0], /\bchecked\b/);
  assert.equal(submit(capturedDialog, fakeForm(channelValues({status: 'enabled'}))).closed, true);
  assert.equal(core.snapshot().channels[0].status, 'enabled');
  core.editor();
  assert.equal(submit(capturedDialog, fakeForm(channelValues({status: null})), {value: 'finish'}).closed, true);
  assert.equal(core.snapshot().channels[0].status, 'disabled', 'Unchecked new channels also save as disabled');
  core.editor(core.snapshot().channels[0].id);
  assert.equal(submit(capturedDialog, fakeForm(channelValues({status: 'disabled'}))).closed, true);
  assert.equal(core.snapshot().channels[0].status, 'disabled', 'Legacy explicit disabled values remain supported');
});

test('List status confirmation changes nothing until confirmed and cancellation preserves saved status', () => {
  const before = core.snapshot(), channel = before.channels[0];
  core.onAction('toggle', channel.id);
  assert.equal(capturedDialog.submitLabel, '确认停用');
  assert.deepEqual(plain(core.snapshot()), plain(before));
  assert.equal(writeCount, 0);
  core.closeModal();
  assert.deepEqual(plain(core.snapshot()), plain(before));
  core.onAction('toggle', channel.id);
  assert.equal(submit(capturedDialog, fakeForm({})).closed, true);
  assert.equal(core.snapshot().channels[0].status, 'disabled');
  assert.deepEqual(plain(core.snapshot().channels[0].links), plain(channel.links));
});

test('Profile-only channels keep their identity and ignore injected entry fields during profile editing', () => {
  core.editor(); assert.equal(submit(capturedDialog, fakeForm(channelValues())).closed, true);
  const profile = core.snapshot().channels[0], before = core.snapshot();
  core.editor(profile.id);
  assert.equal(submit(capturedDialog, fakeForm({...channelValues({configureEntry: 'yes', selectedEntry: '__new__', code: 'TAMPERED'}), ...entryValues({media: 'TikTok', linkName: 'later-video', packageId: 'PK1003'})})).closed, true);
  const after = core.snapshot(), channel = after.channels[0];
  assert.equal(channel.id, profile.id); assert.equal(channel.code, profile.code);
  assert.equal(channel.links.length, 0); assert.deepEqual(plain(channel.mediaList), []);
  assert.deepEqual(plain(after.channels.slice(1)), plain(before.channels.slice(1)));
  assert.deepEqual(plain(after.spend), plain(before.spend));
});

test('Editing an existing channel ignores injected entry changes across multiple media', () => {
  const before = core.snapshot(), channel = before.channels[0], selected = channel.links[0];
  assert.ok(channel.links.some(link => link.media !== selected.media), 'Isolation fixture must contain another media');
  core.editor(channel.id);
  const dialog = capturedDialog;
  const form = fakeForm({...channelValues({configureEntry: 'yes', selectedEntry: selected.id, code: 'TAMPERED'}), ...entryValues({linkName: 'edited-primary', media: selected.media, packageId: 'PK1003', domain: 'new.example.com', provider: '无', show: 'no', popup: 'no'})});
  failStorage = true; assert.throws(() => submit(dialog, form), /保存失败/); assert.deepEqual(plain(core.snapshot()), plain(before)); assert.equal(timers.size, 0);
  failStorage = false; assert.equal(submit(dialog, form).closed, true);
  const after = core.snapshot(), edited = after.channels[0].links.find(link => link.id === selected.id);
  assert.equal(after.channels[0].code, channel.code); assert.equal(after.channels[0].links.length, channel.links.length);
  assert.deepEqual(plain(edited), plain(selected));
  assert.deepEqual(plain(after.channels[0].links), plain(channel.links));
  assert.deepEqual(plain(after.channelPackages), plain(before.channelPackages));
  assert.deepEqual(plain(after.channels.slice(1)), plain(before.channels.slice(1))); assert.deepEqual(plain(after.spend), plain(before.spend));
  assert.deepEqual(plain(after.channelPackageHistory), plain(before.channelPackageHistory));
});

test('Batch channels require only names and reject invalid rows atomically', () => {
  const before = core.snapshot();
  for (const rows of ['', 'First,BATCH_ONE\nSecond,BATCH_TWO', 'First\tBATCH_ONE', 'x'.repeat(61), Array.from({length: 51}, (_, i) => 'Channel ' + i).join('\n')]) {
    core.onAction('batch-add'); assert.throws(() => submit(capturedDialog, fakeForm({rows}))); assert.equal(writeCount, 0); assert.deepEqual(plain(core.snapshot()), plain(before));
  }
  core.onAction('batch-add');
  assert.doesNotMatch(capturedDialog.html, /渠道名称,推广码|VIDEO_A/);
  const form = fakeForm({rows: 'First\nSecond'}), dialog = capturedDialog;
  failStorage = true; assert.throws(() => submit(dialog, form), /保存失败/); assert.deepEqual(plain(core.snapshot()), plain(before)); assert.equal(timers.size, 0);
  failStorage = false; assert.equal(submit(dialog, form).closed, true);
  const after = core.snapshot(); assert.equal(after.channels.length, before.channels.length + 2); assert.deepEqual(plain(after.channels.slice(2)), plain(before.channels));
  assert.deepEqual(plain(after.channels.slice(0, 2).map(channel => channel.name)), ['First', 'Second']);
  for (const added of after.channels.slice(0, 2)) { assert.deepEqual(plain(added.links), []); assert.deepEqual(plain(added.mediaList), []); }
  assertUniqueIdentities(after);
  core.editor(); assert.equal(submit(capturedDialog, fakeForm(channelValues())).closed, true); assertUniqueIdentities(core.snapshot());
  core.onAction('batch-add'); assert.equal(submit(capturedDialog, fakeForm({rows: Array.from({length: 50}, (_, i) => 'Batch ' + i).join('\n')})).closed, true); assertUniqueIdentities(core.snapshot());
  assert.equal(core.snapshot().channels.length, before.channels.length + 53, 'The 50-row maximum is accepted');
});

test('Enabling validates every active link before persisting any channel status', () => {
  const next=core.snapshot(), channel=next.channels[0];channel.status='disabled';next.packages.find(pkg=>pkg.id===channel.links[0].packageId).status='draft';core.saveState(next);
  const before=core.snapshot(), previousWrites=writeCount;core.confirmStatus([channel.id],true);
  assert.throws(()=>submit(capturedDialog,fakeForm({})),/母包/);assert.equal(writeCount,previousWrites);assert.deepEqual(plain(core.snapshot()),plain(before));
});

test('Obsolete APP-configuration flags do not prevent using an A-end published package', () => {
  const fixture = core.snapshot(), channel = fixture.channels[0];
  channel.status = 'disabled';
  channel.links[0].packageId = 'PK1003';
  fixture.packages.find(pkg => pkg.id === 'PK1001').appConfig = {enabled:false};
  fixture.packages.find(pkg => pkg.id === 'PK1003').appConfig = {enabled:false};
  core.saveState(fixture);
  core.confirmStatus([channel.id], true);
  assert.equal(submit(capturedDialog, fakeForm({})).closed, true);
  assert.equal(core.snapshot().channels[0].status, 'enabled');
  core.requestLinkBuild(channel.id, channel.links[0].id);
  finishBuild();
  assert.equal(core.snapshot().channelPackages.find(record => record.channelId === channel.id && record.linkId === channel.links[0].id).status, 'ready');
});

test('Normalization preserves raw historical download metadata without creating new settings', () => {
  const fixture=core.snapshot(),channel=fixture.channels[0],link=channel.links[0];
  const history={show:false,types:['obsolete'],force:'app',days:-1,custom:{retain:true}};
  channel.download=plain(history);link.config.download=plain(history);fixture.global.show=false;
  const normalized=core.normalizeState(fixture);
  assert.deepEqual(plain(normalized.channels[0].download),history);
  assert.deepEqual(plain(normalized.channels[0].links[0].config.download),history);
  assert.equal(normalized.global.show,false);
  for(const other of normalized.channels.slice(1)) {
    assert.equal('download' in other,false);
    for(const item of other.links) assert.equal('download' in item.config,false);
  }
  core.saveState(normalized);const before=core.snapshot();
  core.editor(channel.id);
  assert.equal(submit(capturedDialog,fakeForm(channelValues({name:'Updated profile',show:'yes',download:{show:true}}))).closed,true);
  assert.deepEqual(plain(core.snapshot().channels[0].download),history);
  assert.deepEqual(plain(core.snapshot().channels[0].links),plain(before.channels[0].links));
});

test('Channel export includes the matched media and entry type without unrelated sibling links', async () => {
  core.setFilters({media: 'TikTok', type: 'link'});
  assert.deepEqual(plain(core.filteredChannels().map(channel => channel.id)), ['CH1001']);
  core.onAction('export');
  const csv = Buffer.from(await lastBlob.arrayBuffer()).toString('utf8');
  assert.ok(csv.includes('creator-feed'));
  assert.ok(!csv.includes('homepageads'));
  assert.ok(!csv.includes('retarget-pwa'));
  assert.ok(!csv.includes('feed-video-01'));
  assert.equal(csv.trim().split(/\r?\n/).length, 2);
});

test('Creation dates still filter channels with inclusive bounds after advanced download filters are removed',()=>{
  core.setFilters({start:'2026-11-02',end:'2026-11-04'});
  assert.deepEqual(plain(core.filteredChannels().map(channel=>channel.id)),['CH1002','CH1003','CH1004']);
  core.setFilters({start:'2026-11-04',end:'2026-11-04'});
  assert.deepEqual(plain(core.filteredChannels().map(channel=>channel.id)),['CH1004']);
  core.setFilters({start:'2026-12-01'});assert.deepEqual(plain(core.filteredChannels()),[]);
});

test('Seed links have one mother package and their own build state, with no automatic jobs', () => {
  const snapshot = core.snapshot(), ids = new Set();
  for (const channel of snapshot.channels) for (const link of channel.links) {
    assert.ok(channel.mediaList.includes(link.media));
    assert.ok(snapshot.packages.some(pkg => pkg.id === link.packageId));
    assert.equal(link.inheritConfig, false);
    assert.deepEqual(plain(link.config.packageIds), [link.packageId]);
    const records = snapshot.channelPackages.filter(record => record.channelId === channel.id && record.linkId === link.id);
    assert.equal(records.length, 1);
    assert.equal(records[0].packageId, link.packageId);assert.equal(records[0].channelCode, channel.code);
    assert.equal(records[0].status, !records[0].dynamic || ['LK-CH1002-MAIN', 'LK-CH1003-MAIN'].includes(link.id) ? 'ready' : 'pending');assert.ok(!ids.has(records[0].id));ids.add(records[0].id);
  }
  core.scheduleBuilds();assert.equal(timers.size, 0);
});

test('Legacy one-package migration is stable while ambiguous multi-package links require selection', () => {
  const legacy = plain(core.makeSeed());
  delete legacy.channelModel;delete legacy.channelPackages;
  for (const channel of legacy.channels) {delete channel.links;delete channel.mediaList;}
  legacy.channels[0].packageIds = ['PK1001', 'PK1002'];legacy.channels[1].packageIds = ['PK1003'];
  const history = plain(legacy.spend), aliases = legacy.channels.map(channel => [channel.id, channel.linkName, channel.media]);
  const raw = JSON.stringify(legacy);saved.set(storageKey, raw);
  const migrated = core.loadState();
  assert.equal(writeCount, 0);assert.equal(saved.get(storageKey), raw);
  assert.equal(migrated.channels[0].links[0].id, 'LK-CH1001-MAIN');
  assert.equal(migrated.channels[0].links[0].packageId, '');assert.equal(migrated.channels[0].links[0].status, 'disabled');
  assert.deepEqual(plain(migrated.channels[0].links[0].pendingPackageIds), ['PK1001','PK1002']);
  assert.equal(migrated.channelPackages.some(record => record.channelId === 'CH1001'), false);
  assert.equal(migrated.channels[1].links[0].packageId, 'PK1003');
  assert.deepEqual(plain(migrated.spend), history);assert.deepEqual(plain(migrated.channels.map(channel => [channel.id,channel.linkName,channel.media])), aliases);
  assert.deepEqual(plain(core.normalizeState(plain(migrated))), plain(migrated), 'Repeated reads must not recreate records or change IDs');
  migrated.channels[1].links=[];core.normalizeState(migrated);assert.equal(migrated.channels[1].links.length,0,'Deleted links never migrate back');
});

test('Legacy link tracking migrates by channel and media without overwriting conflicts or historical spend', () => {
  const legacy = plain(core.makeSeed()), target = legacy.channels[0];
  for (const channel of legacy.channels) { delete channel.mediaTracking; delete channel.mediaTrackingConflicts; }
  const original = {provider: 'Meta Pixel', pixel: 'original-pixel', registerEvent: 'register', firstPayEvent: 'first-pay', repeatPayEvent: 'repeat-pay'};
  const alternate = {...original, pixel: 'alternate-pixel'};
  target.tracking = plain(original);
  target.links[0].tracking = plain(original); target.links[1].tracking = plain(alternate);
  target.links[2].tracking = {...original, provider: 'TikTok Pixel', pixel: 'tiktok-pixel'};
  legacy.channels[1].tracking = {...original, provider: 'TikTok Pixel', pixel: 'other-channel-pixel'};
  legacy.channels[1].links[0].tracking = plain(legacy.channels[1].tracking);
  const history = plain(legacy.spend), migrated = core.normalizeState(legacy), channel = migrated.channels[0];
  const candidates = (channel.mediaTrackingConflicts.Facebook || []).map(value => value.pixel);
  assert.ok(candidates.includes('original-pixel') && candidates.includes('alternate-pixel'), 'Distinct same-media historic values must remain recoverable for confirmation');
  assert.equal(core.mediaTrackingFor(channel, 'TikTok').pixel, 'tiktok-pixel');
  assert.equal(core.mediaTrackingFor(migrated.channels[1], 'TikTok').pixel, 'other-channel-pixel');
  for (const item of migrated.channels) for (const link of item.links) assert.equal(Object.prototype.hasOwnProperty.call(link, 'tracking'), false);
  assert.deepEqual(plain(migrated.spend), history);
  assert.deepEqual(plain(core.normalizeState(plain(migrated))), plain(migrated), 'Tracking migration is idempotent and does not recreate resolved values');
  const resolved = plain(migrated); resolved.channels[0].mediaTracking.Facebook = {...original, pixel: 'confirmed-pixel'}; delete resolved.channels[0].mediaTrackingConflicts.Facebook;
  const normalized = core.normalizeState(resolved);
  assert.equal(core.mediaTrackingFor(normalized.channels[0], 'Facebook').pixel, 'confirmed-pixel');
  assert.ok(!normalized.channels[0].mediaTrackingConflicts.Facebook, 'Obsolete channel tracking aliases must not recreate resolved conflicts');
  const matching = plain(core.makeSeed());
  delete matching.channels[0].mediaTracking; delete matching.channels[0].mediaTrackingConflicts;
  matching.channels[0].tracking = plain(original);
  matching.channels[0].links.forEach(link => { link.tracking = link.media === 'Facebook' ? plain(original) : {...original, provider: 'TikTok Pixel', pixel: 'tiktok-pixel'}; });
  core.normalizeState(matching);
  assert.deepEqual(plain(core.mediaTrackingFor(matching.channels[0], 'Facebook')), original);
  assert.ok(!matching.channels[0].mediaTrackingConflicts.Facebook, 'Identical same-media values merge without an invented conflict');
});

test('Changing one link waits for a manual request and saves a separate address only on success', () => {
  const before=core.snapshot(), next=core.snapshot(), channel=next.channels[0], link=channel.links[0];
  const old=buildFor(next, channel.id, link.id);
  link.packageId='PK1003';core.saveState(next);
  const after=core.snapshot(), changed=buildFor(after, channel.id, link.id);
  assert.equal(changed.status,'pending');assert.equal(changed.packageId,'PK1003');assert.notEqual(changed.id,old.id);
  assert.equal(changed.downloadUrl,undefined);assert.equal(timers.size,0);
  assert(after.channelPackageHistory.some(record=>record.id===old.id));
  assert.deepEqual(plain(after.channelPackages.filter(record=>record.linkId!==link.id)),plain(before.channelPackages.filter(record=>record.linkId!==link.id)));
  assert.deepEqual(plain(after.channels[0].links.slice(1)),plain(before.channels[0].links.slice(1)));assert.deepEqual(plain(after.spend),plain(before.spend));
  failStorage=true;assert.throws(()=>core.requestLinkBuild(channel.id,link.id),/保存失败/);assert.deepEqual(plain(core.snapshot()),plain(after));assert.equal(timers.size,0);
  failStorage=false;core.requestLinkBuild(channel.id,link.id);
  const packing=buildFor(core.snapshot(),channel.id,link.id);
  assert.equal(packing.status,'packing');assert.equal(packing.downloadUrl,undefined);
  assert.throws(()=>core.requestLinkBuild(channel.id,link.id),/正在打包/);
  finishBuild();
  const result=buildFor(core.snapshot(),channel.id,link.id);
  assert.equal(result.status,'ready');assert.match(result.downloadUrl,/^https:\/\/[^/]+\/channel-packages\/.+\.apk$/);
  assert.ok(result.downloadUrl.includes(link.id) && result.downloadUrl.includes(result.id));
  assert.equal(buildFor(core.loadState(),channel.id,link.id).downloadUrl,result.downloadUrl);
  assert.equal(core.snapshot().channelPackages.filter(record=>record.channelId===channel.id&&record.linkId===link.id).length,1);
});

test('A manual build fails if its version is withdrawn and can be retried once published', () => {
  const next=core.snapshot(), channel=next.channels[0], link=channel.links[0];link.packageId='PK1003';
  core.saveState(next);core.requestLinkBuild(channel.id,link.id);
  const withdrawn=core.snapshot();withdrawn.packages.find(pkg=>pkg.id==='PK1003').status='draft';core.saveState(withdrawn);
  finishBuild();
  const failed=core.snapshot(), record=buildFor(failed,channel.id,link.id);assert.equal(record.status,'failed');assert.equal(record.downloadUrl,undefined);
  assert.throws(()=>core.requestLinkBuild(channel.id,link.id),/母包/);
  const retry=core.snapshot();retry.packages.find(pkg=>pkg.id==='PK1003').status='published';core.saveState(retry);core.requestLinkBuild(channel.id,link.id);
  assert.equal(core.snapshot().channelPackages.find(item=>item.id===record.id).status,'packing');
  finishBuild();assert.equal(core.snapshot().channelPackages.find(item=>item.id===record.id).status,'ready');
  assert.deepEqual(plain(core.snapshot().channelPackages.filter(item=>item.id!==record.id)),plain(failed.channelPackages.filter(item=>item.id!==record.id)));
});

test('An A-end update keeps a compatible older artifact and prompts only below the configured floor', () => {
  assert.equal(core.isVersionBelow('2.9.0', '2.10.0'), true);
  assert.equal(core.isVersionBelow('v2.10.0+build.1', '2.9.0'), false);
  assert.equal(core.isVersionBelow('2.4.0-rc.2', '2.4.0'), true);
  assert.equal(core.isVersionBelow('2.4.0', '2.4.0'), false);
  const next = core.snapshot(), channel = next.channels.find(item => item.id === 'CH1003'), link = channel.links[0];
  const pkg = next.packages.find(item => item.id === link.packageId), old = buildFor(next, channel.id, link.id);
  next.packages.find(item => item.id === 'PK1003').minCompatibleVersion = '2.3.9';
  pkg.minCompatibleVersion = '2.3.0'; core.saveState(next);
  assert.equal(core.buildCompatibility(pkg, old), null);
  assert.equal(buildFor(core.loadState(), channel.id, link.id).downloadUrl, old.downloadUrl);
  core.showBuildWarnings(); assert.equal(capturedDialog, null);
  const incoming = core.snapshot(); incoming.packages.find(item => item.id === pkg.id).minCompatibleVersion = '2.4.0';
  saved.set(storageKey, JSON.stringify(incoming)); core.onAction('refresh');
  const notice = capturedDialog;
  assert.equal(notice.title, '渠道包版本不兼容');
  assert.match(notice.html, /search-brand-03[\s\S]*成品包 2\.3\.0 · 最低兼容版本 2\.4\.0/);
  let click;
  notice.onOpen({addEventListener(name, callback) { assert.equal(name, 'click'); click = callback; }});
  click({target: {closest() { return {dataset: {cmReviewBuild: '0'}}; }}});
  assert.deepEqual(plain(lastLinkOpen), {channelId: channel.id, options: {media: link.media, focusLinkId: link.id}});
  core.closeModal(); capturedDialog = null; core.onAction('refresh');
  assert.equal(capturedDialog, null, 'Dismissed notices do not repeat during the same visit');
  assert.equal(timers.size, 0, 'Changing a version floor must not start a job');
});

test('A compatible ready link can rebuild the same version and keep running until the new result succeeds', () => {
  const channel = core.snapshot().channels[0], link = channel.links[0];
  core.requestLinkBuild(channel.id, link.id); finishBuild();
  const before = core.snapshot(), old = buildFor(before, channel.id, link.id);

  core.requestLinkBuild(channel.id, link.id);
  const running = core.loadState(), job = buildFor(running, channel.id, link.id);
  assert.equal(job.status, 'packing');
  assert.equal(job.version, old.version); assert.notEqual(job.id, old.id);
  assert.equal(job.previousDownloadUrl, old.downloadUrl);
  assert.equal(core.buildCompatibility(running.packages.find(pkg => pkg.id === link.packageId), job), null);
  assert.ok(context.window.CMLinks.deliveryUrl(channel, link, running));
  assert.throws(() => core.requestLinkBuild(channel.id, link.id), /正在打包/);

  finishBuild();
  const after = core.snapshot(), result = buildFor(after, channel.id, link.id);
  assert.equal(result.status, 'ready'); assert.ok(result.downloadUrl); assert.notEqual(result.downloadUrl, old.downloadUrl);
  assert.equal(result.previousDownloadUrl, undefined);
  assert.deepEqual(plain(after.channels), plain(before.channels));
  assert.deepEqual(plain(after.channelPackages.filter(item => item.linkId !== link.id)), plain(before.channelPackages.filter(item => item.linkId !== link.id)));
});

test('The channel table keeps an actionable version warning until a compatible rebuild succeeds', () => {
  nodes['cm-channel-filter'].elements ||= {};
  for (const id of ['cm-channel-rows', 'cm-channel-footer', 'cm-select-all', 'cm-batch-bar', 'cm-selected-count']) nodes[id] ||= {};
  function rows() { core.renderChannels(); return nodes['cm-channel-rows'].innerHTML; }
  const before = core.snapshot(), channel = before.channels.find(item => item.id === 'CH1003'), link = channel.links[0];
  const old = buildFor(before, channel.id, link.id);
  const affectedRow = rows().split('</tr>').find(row => row.includes('data-cm-select="' + channel.id + '"'));
  assert.match(affectedRow, /DDDD · CH1003[\s\S]*data-cm-action="repack-links" data-id="CH1003"[^>]*><span class="cm-link-warning-icon"[^>]*>!<\/span>1 条链接需重新打包/);
  assert.equal((rows().match(/data-cm-action="repack-links"/g) || []).length, 2);
  core.setFilters({media: 'Facebook'});
  core.onAction('repack-links', channel.id);
  assert.deepEqual(plain(lastLinkOpen), {channelId: channel.id, options: {focusLinkIds: [link.id]}}, 'Warning opens the affected link without carrying over the main table media filter');
  core.setFilters({});
  core.requestLinkBuild(channel.id, link.id);
  const running = core.snapshot(), task = buildFor(running, channel.id, link.id), pkg = running.packages.find(item => item.id === link.packageId);
  assert.equal(task.status, 'packing'); assert.equal(task.version, pkg.currentVersion); assert.notEqual(task.id, old.id);
  assert.deepEqual(plain(core.buildCompatibility(pkg, task)), {version: old.version, minimum: '2.4.0'});
  assert.match(rows(), /1 条链接需重新打包/);
  assert.ok(running.channelPackageHistory.some(record => record.id === old.id && record.downloadUrl === old.downloadUrl));
  pkg.currentVersion = '2.4.1';
  pkg.versions.push({version: pkg.currentVersion, status: 'published'});
  pkg.minCompatibleVersion = pkg.currentVersion; core.saveState(running);
  finishBuild();
  const failed = core.snapshot(), failure = buildFor(failed, channel.id, link.id);
  assert.equal(failure.status, 'failed'); assert.equal(failure.downloadUrl, undefined);
  assert.deepEqual(plain(core.buildCompatibility(pkg, failure)), {version: old.version, minimum: '2.4.1'});
  assert.match(rows(), /1 条链接需重新打包/);
  assert.equal(timers.size, 0);
  core.requestLinkBuild(channel.id, link.id); finishBuild();
  const after = core.snapshot(), result = buildFor(after, channel.id, link.id);
  assert.equal(result.status, 'ready'); assert.equal(result.version, '2.4.1');
  assert.notEqual(result.downloadUrl, old.downloadUrl); assert.ok(result.downloadUrl);
  assert.equal(core.buildCompatibility(pkg, result), null);
  assert.doesNotMatch(rows(), /data-cm-action="repack-links" data-id="CH1003"/);
  assert.match(rows(), /data-cm-action="repack-links" data-id="CH1002"/);
  assert.deepEqual(plain(after.channels), plain(before.channels), 'Repackaging preserves the promotion link and its saved switch state');
});

test('CSV preserves UTF-8 BOM, quoted newlines and formula-injection protection', async () => {
  core.csvDownload('导出.csv', [['渠道', 'text', 'formula', 'number'], ['中文', 'a,"b"\nnext', '=SUM(A1)', -12]]);
  assert.equal(downloadAnchor.clicked, true);
  assert.equal(downloadAnchor.download, '导出.csv');
  assert.equal(lastBlob.type, 'text/csv;charset=utf-8');
  const bytes = Buffer.from(await lastBlob.arrayBuffer());
  assert.equal(bytes.subarray(0, 3).toString('hex'), 'efbbbf');
  const csv = bytes.toString('utf8');
  assert.ok(csv.includes('"中文"'));
  assert.ok(csv.includes('"a,""b""\nnext"'));
  assert.ok(csv.includes('"\'=SUM(A1)"'));
  assert.ok(csv.includes('"-12"'), 'Actual numeric negatives must not receive a text apostrophe');
});

(async function run() {
  for (const item of tests) {
    reset();
    await item.run();
    console.log('PASS ' + item.name);
  }
  console.log('Channel management core checks passed: ' + tests.length);
})().catch(error => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
