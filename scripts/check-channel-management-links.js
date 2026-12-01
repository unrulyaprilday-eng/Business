'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, 'custom', 'js', file), 'utf8');
const clone = value => JSON.parse(JSON.stringify(value));
let data, captured, failStorage = false, writes = 0, buildRequests = 0;
const dialogs = [], notices = [], navigations = [];
const context = {window: {}, document: {readyState: 'loading', addEventListener() {}}, FormData: class {
  constructor(form) { this.values = form.values; }
  forEach(callback) { Object.entries(this.values).forEach(([key, value]) => (Array.isArray(value) ? value : [value]).forEach(item => { if (item != null) callback(item, key); })); }
}, console};
vm.createContext(context);
const coreSource = read('新渠道管理.js');
vm.runInContext(coreSource.replace("  if (document.readyState === 'loading')", "  window.__seed = function () { return normalizeState(makeSeed()); }; window.__normalize=normalizeState;window.__mediaTrackingFor=mediaTrackingFor;window.__buildRequired=packageBuildRequired;window.__downloadType=packageDownloadType;window.__compatibility=buildCompatibility;\n  if (document.readyState === 'loading')"), context);
const packageSource = read('channel-management-packages.js');
vm.runInContext(packageSource, context);
const linksSource = read('channel-management-links.js');
vm.runInContext(linksSource.replace('  window.CMLinks =', '  window.__links = {edit: edit, action: action};\n  window.CMLinks ='), context);
context.window.CM = {
  getState: () => clone(data),
  saveState(next) { if (failStorage) throw new Error('Storage denied'); data = clone(context.window.__normalize(clone(next))); writes++; },
  packageBuildRequired: context.window.__buildRequired, packageDownloadType: context.window.__downloadType,
  mediaTrackingFor: context.window.__mediaTrackingFor,
  buildCompatibility: context.window.__compatibility,
  requestLinkBuild(channelId, linkId) {
    if (failStorage) throw new Error('Storage denied');
    const record=data.channelPackages.find(item=>item.channelId===channelId&&item.linkId===linkId);
    assert(record&&record.dynamic);assert.notEqual(record.status,'packing');
    const pkg=data.packages.find(item=>item.id===record.packageId);
    if(record.status==='ready') {record.previousVersion=record.version;record.previousDownloadUrl=record.downloadUrl;}
    record.status='packing';record.version=pkg.currentVersion;delete record.downloadUrl;buildRequests++;
  },
  escape: value => String(value == null ? '' : value).replace(/[&<>"']/g, char => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[char])),
  dialog(options) { captured = options; dialogs.push(options); return {}; },
  toast(value) { notices.push(value); },
  go(view, args) { navigations.push({view, context: args}); },
  copy(value) { notices.push(value); return Promise.resolve(true); }
};
const links = context.window.CMLinks, hooks = context.window.__links;
function reset() { data = clone(context.window.__seed());data.channels[0].links=data.channels[0].links.slice(0,1);data=clone(context.window.__normalize(data)); captured = null; failStorage = false; writes = 0; buildRequests=0; dialogs.length = 0; notices.length = 0; navigations.length = 0; context.window.CMLanding = {list() { return []; }}; }
function channel() { return data.channels[0]; }
function primary() { return channel().links[0]; }
function clearChannelMedia(target = channel()) { target.media = ''; target.mediaList = []; target.mediaProfiles = []; target.mediaTypes = {}; target.mediaTracking = {}; target.mediaTrackingConflicts = {}; target.links = []; }
function form(values) { return {values: clone(values), elements: Object.fromEntries(Object.entries(values).map(([key,value])=>[key,{value}])), querySelectorAll() { return []; }, querySelector() { return {hidden: true, textContent: ''}; }}; }
function values(link, overrides) {
  const effective = links.effective(channel(), link || primary() || {type:'link',domain:channel().domain,packageId:'PK1001'});
  const result = Object.assign({linkName: link ? link.linkName : 'new-entry', mediaMode: 'existing', media: link && link.mediaConfigId || 'legacy:' + effective.media, domain: effective.domain, packageId: effective.packageId, status: 'enabled'}, overrides);
  if (result.mediaMode === 'existing' && result.media && !result.media.startsWith('legacy:') && !(channel().mediaProfiles || []).some(profile => profile.id === result.media)) result.media = 'legacy:' + result.media;
  return result;
}
function trackingValues(overrides) { return Object.assign({provider: 'Meta Pixel', pixel: 'shared-pixel', registerEvent: 'media-register', firstPayEvent: 'media-first-pay', repeatPayEvent: 'media-repeat-pay'}, overrides); }
function newMediaValues(overrides) { return values(null, Object.assign({mediaMode: 'new', mediaType: 'other', mediaName: 'Inline Partner', provider: '无'}, overrides)); }
function submit(value, submitter) { let closed = false; captured.onSubmit(form(value), () => { closed = true; }, submitter); return closed; }
const tests = [];
function test(name, run) { tests.push({name, run}); }

test('Migration creates one stable main link without changing the legacy history aliases', () => {
  assert.equal(primary().id, 'LK-CH1001-MAIN');
  assert.equal(primary().legacy, true);
  assert.equal(primary().inheritConfig, false);
  const effective = links.effective(channel(), primary());
  assert.deepEqual(clone(effective.packageIds), channel().packageIds);
  assert.equal('download' in effective, false);
  assert.equal('download' in primary().config, false);
  assert.equal(links.validateChannel(channel(), data), '');
  const url = new URL(links.url(Object.assign({}, channel(), {language: 'English', currency: 'INR'}), primary()));
  assert.equal(url.searchParams.get('linkId'), 'LK-CH1001-MAIN');
  assert.equal(url.searchParams.has('lang'), false);
  assert.equal(url.searchParams.has('currency'), false);
});

test('Create, edit, duplicate, copy and report actions keep stable IDs and immutable history aliases', () => {
  const historic = clone(channel());
  hooks.edit(channel().id);
  assert.equal(submit(values(null)), true);
  assert.equal(channel().links.length, 2);
  const created = clone(channel().links[1]);
  assert.equal(created.legacy, false);
  assert.notEqual(created.id, primary().id);
  hooks.edit(channel().id, primary().id);
  assert.equal(submit(values(primary(), {linkName: 'main-renamed', media: 'TikTok'})), true);
  assert.equal(primary().id, historic.links[0].id);
  assert.equal(primary().linkName, 'main-renamed');
  assert.equal(channel().linkName, historic.linkName);
  assert.equal(channel().media, historic.media);
  assert.equal(JSON.stringify(data.spend), JSON.stringify(context.window.__seed().spend));
  hooks.action(channel().id, 'duplicate', created.id);
  assert.equal(submit(values(created, {linkName: 'new-entry-copy-2'})), true);
  assert.equal(channel().links.length, 3);
  assert.equal(new Set(channel().links.map(link => link.id)).size, 3);
  assert.equal(channel().links[2].legacy, false);
  hooks.action(channel().id, 'copy-url', created.id);
  assert.ok(!notices[notices.length - 1].includes('linkId=' + created.id),'Packing links do not expose copy-ready addresses');
  data.channelPackages.find(record=>record.channelId===channel().id&&record.linkId===created.id).status='ready';
  hooks.action(channel().id, 'copy-url', created.id);
  assert.ok(notices[notices.length - 1].includes('linkId=' + created.id));
  hooks.action(channel().id, 'report', created.id);
  assert.equal(navigations[navigations.length - 1].context.link, created.id);
});

test('Duplicate names are case-insensitive and failed persistence preserves the same editable draft', () => {
  const before = JSON.stringify(data);
  hooks.edit(channel().id);
  const options = captured, draft = values(null, {linkName: primary().linkName.toUpperCase()});
  assert.throws(() => submit(draft), /不可重复/);
  assert.equal(JSON.stringify(data), before);
  assert.equal(writes, 0);
  draft.linkName = 'fresh-link';
  failStorage = true;
  assert.throws(() => submit(draft), /Storage denied/);
  assert.equal(JSON.stringify(data), before);
  assert.equal(captured, options, 'failed persistence keeps the editor open');
  failStorage = false;
  assert.equal(submit(draft), true);
  assert.equal(channel().links.length, 2);
});

test('Closing a link editor leaves all saved data untouched', () => {
  const before = JSON.stringify(data);
  hooks.edit(channel().id, primary().id);
  assert.equal(JSON.stringify(data), before);
  links.open(channel().id);
  assert.equal(JSON.stringify(data), before);
  assert.equal(captured.readonly, true);
  assert.ok(captured.html.includes('data-link-action="create"'));
});

test('Link status switches preserve drafts and save an unchecked native checkbox as disabled', () => {
  hooks.edit(channel().id);
  assert.match(captured.beforeFooterHtml, /<input type="checkbox" role="switch" class="cm-status-switch" name="status" value="enabled" aria-label="启用推广链接" aria-describedby="cm-link-status-help" checked>/);
  assert.match(captured.beforeFooterHtml,/id="cm-link-status-help"/);
  assert.doesNotMatch(captured.html, /name="status"/);
  const unchecked = values(null); delete unchecked.status;
  const before = clone(data), editing = captured;
  failStorage = true;
  assert.throws(() => submit(unchecked), /Storage denied/);
  assert.deepEqual(data, before); assert.equal(captured, editing);
  failStorage = false;
  assert.equal(submit(unchecked), true);
  const created = channel().links[1]; assert.equal(created.status, 'disabled');
  hooks.edit(channel().id, created.id);
  assert.match(captured.beforeFooterHtml, /aria-label="启用推广链接" aria-describedby="cm-link-status-help">/);
  assert.equal(submit(values(created, {status: 'enabled'})), true);
  assert.equal(channel().links[1].status, 'enabled');
  hooks.edit(channel().id, created.id);
  assert.equal(submit(values(created, {status: 'disabled'})), true);
  assert.equal(channel().links[1].status, 'disabled');
});

test('Link row switches reflect saved link state independently of channel and build readiness', () => {
  const switchPattern = /<button type="button" class="cm-status-switch" role="switch"[^>]*aria-checked="true"[^>]*data-link-action="toggle"[^>]*><\/button>/;
  links.open(channel().id);
  assert.match(captured.html, switchPattern);
  assert.equal((captured.html.match(/data-link-action="toggle"/g) || []).length, 1);
  const firstRow = captured.html.match(/<tbody data-link-rows>(<tr>.*?<\/tr>)/)[1];
  assert.doesNotMatch(firstRow.split('<td>').at(-1), /data-link-action="toggle"/);
  channel().status = 'disabled';
  links.open(channel().id); assert.match(captured.html, switchPattern); assert.match(captured.html, /渠道已停用/);
  channel().status = 'enabled';
  data.channelPackages.find(item => item.channelId === channel().id && item.linkId === primary().id).status = 'packing';
  links.open(channel().id); assert.match(captured.html, switchPattern); assert.match(captured.html, /待就绪/);
  primary().status = 'disabled';
  links.open(channel().id); assert.match(captured.html, /role="switch"[^>]*aria-checked="false"/); assert.match(captured.html, /链接已停用/);
});

test('New links record only their mother package and ignore all injected download fields', () => {
  hooks.edit(channel().id);
  assert.throws(() => submit(values(null, {packageId:'PK-MISSING'})), /母包/);
  assert.equal(channel().links.length, 1);
  assert.equal(submit(values(null, {packageId:'PK1002',show:'no',download:{show:false},popup:'yes',force:'app',days:'-1',deposits:'bad',withdrawals:'-2',inGame:'yes',reward:'yes'})), true);
  const separate = channel().links[1];
  assert.equal(separate.type,'link');assert.equal(separate.destination,'lobby');
  assert.equal(separate.packageId,'PK1002');assert.equal(separate.inheritConfig,false);
  assert.deepEqual(separate.config.packageIds, ['PK1002']);
  assert.deepEqual(separate.config,{packageIds:['PK1002']});
  const pwaBuild=data.channelPackages.find(record=>record.channelId===channel().id&&record.linkId===separate.id);
  assert.equal(pwaBuild.dynamic,false);assert.equal(pwaBuild.status,'ready','PWA mother packages are immediately usable without dynamic packing');
  channel().packageIds = ['PK1003']; channel().download={show:false,types:['fast'],days:99};
  assert.deepEqual(clone(links.effective(channel(), primary()).packageIds), ['PK1001']);
  assert.deepEqual(clone(links.effective(channel(), separate).packageIds), ['PK1002']);
  assert.equal('download' in links.effective(channel(),separate),false);
  assert.equal('download' in links.effective(channel(),primary()),false);
});

test('Links accept no visibility choice and ignore arbitrary obsolete choices',()=>{
  for(const [index,show] of [undefined,'keep','invalid','no'].entries()) {
    hooks.edit(channel().id);
    assert.doesNotMatch(captured.html,/name="show"|下载入口/);
    assert.equal(submit(values(null,{linkName:'no-download-'+index,show,force:'app',popup:'yes',days:'invalid'})),true);
    assert.deepEqual(channel().links.at(-1).config,{packageIds:['PK1001']});
  }
});

test('Historical download metadata survives edits but never affects effective settings or enabling', () => {
  const history={show:false,types:['missing'],popup:true,force:'app',days:-1,deposits:'invalid',withdrawals:-4,inGame:true,reward:true,customHistory:{note:'retain'}};
  primary().config.download=clone(history);
  primary().packageId='PK1002';primary().config.packageIds=['PK1002'];primary().status='disabled';
  data=clone(context.window.__normalize(data));
  assert.deepEqual(primary().config.download,history);
  assert.equal('download' in links.effective(channel(),primary()),false);
  assert.equal(links.validateChannel(channel(),data),'');
  hooks.edit(channel().id,primary().id);
  assert.equal(submit(values(primary(),{show:'no',popup:'no',force:'none',days:'99',deposits:'99',withdrawals:'99',inGame:'no',reward:'no'})),true);
  assert.deepEqual(primary().config.download,history);
  assert.equal('download' in links.effective(channel(),primary()),false);
  assert.equal(primary().status,'enabled');
  assert.ok(links.deliveryUrl(channel(),primary(),data),'Historical download settings cannot block delivery');
  hooks.action(channel().id,'duplicate',primary().id);
  assert.equal(submit(values(primary(),{linkName:'history-copy',popup:'yes',force:'app',days:'-1'})),true);
  assert.deepEqual(channel().links[1].config,{packageIds:['PK1002']});
});

test('Toggle and delete require confirmation; failed storage changes neither links nor historical spend', () => {
  const history = JSON.stringify(data.spend), id = primary().id;
  hooks.action(channel().id, 'toggle', id);
  assert.equal(primary().status, 'enabled');
  failStorage = true;
  assert.throws(() => submit({}), /Storage denied/);
  assert.equal(primary().status, 'enabled');
  failStorage = false;
  assert.equal(submit({}), true);
  assert.equal(primary().status, 'disabled');
  hooks.action(channel().id, 'toggle', id); assert.equal(submit({}), true);
  assert.equal(primary().status, 'enabled');
  hooks.action(channel().id, 'delete', id);
  assert.equal(channel().links.length, 1);
  assert.equal(submit({}), true);
  assert.equal(channel().links.length, 0);
  assert.equal(JSON.stringify(data.spend), history);
});

test('A dynamic Android mother package can be selected without stopping other links or the channel', () => {
  hooks.edit(channel().id);
  const existing=clone(primary());assert.equal(submit(values(null,{packageId:'PK1003'})),true);
  assert.equal(channel().status,'enabled');assert.deepEqual(primary(),existing);
  const record=data.channelPackages.find(item=>item.linkId===channel().links[1].id);assert.equal(record.packageId,'PK1003');assert.equal(record.channelCode,channel().code);assert.equal(record.status,'pending');
});

test('Entry forms omit routing controls and new links ignore injected routing values without reading the landing catalog', () => {
  let catalogReads=0;
  context.window.CMLanding={list(){catalogReads++;throw new Error('corrupt');}};
  hooks.edit(channel().id);
  assert.doesNotMatch(captured.html, /name="(?:type|destination|landingId|landing)"|data-link-landing/);
  for(const id of ['PK1001','PK1002','PK1003']) assert(captured.html.includes('data-link-package="'+id+'"'));
  assert.equal(submit(values(null,{type:'invalid-injected-type',destination:'landing',landingId:'LP-INJECTED',landing:'Injected material'})),true);
  const created=channel().links[1];
  assert.equal(created.type,'link');assert.equal(created.destination,'lobby');
  assert.equal(created.landingId,undefined);assert.equal(created.landing||'','');
  assert.equal(catalogReads,0);
});

test('Historical routing remains immutable on edit, including deleted and legacy landing references', () => {
  let catalogReads=0;
  context.window.CMLanding={list(){catalogReads++;throw new Error('corrupt');}};
  for(const landingId of [undefined,'LP-DELETED']){
    primary().type='native';primary().destination='landing';primary().landing='Saved material';
    if(landingId) primary().landingId=landingId; else delete primary().landingId;
    const original=clone(primary());
    hooks.edit(channel().id,primary().id);
    assert.doesNotMatch(captured.html,/name="(?:type|destination|landingId|landing)"|data-link-landing/);
    assert.equal(submit(values(primary(),{type:'pwa',destination:'lobby',landingId:'LP-INJECTED',landing:'Injected material'})),true);
    for(const key of ['type','destination','landingId','landing']) assert.equal(primary()[key],original[key]);
  }
  assert.equal(catalogReads,0,'Editing historic references never consults the current landing catalog');
  hooks.edit(channel().id,primary().id);
  const before=clone(data);
  assert.throws(()=>submit(values(primary(),{packageId:'PK1002',type:'link'})),/兼容/);
  assert.deepEqual(data,before,'Injected type cannot bypass historical mother-package restrictions');
});

test('Duplicating a landing link preserves routing and checks its source template again at save time', () => {
  primary().type='native';primary().destination='landing';primary().landingId='LP-SOURCE';primary().landing='Saved material';
  let catalog=[{id:'LP-SOURCE',name:'Current material',status:'enabled'}],catalogReads=0;
  context.window.CMLanding={list(){catalogReads++;return catalog;}};
  hooks.action(channel().id,'duplicate',primary().id);
  assert.equal(catalogReads,0,'Opening the duplicate form does not validate or expose landing choices');
  assert.doesNotMatch(captured.html,/name="(?:type|destination|landingId|landing)"|data-link-landing/);
  const source=clone(primary());
  assert.equal(submit(values(primary(),{linkName:'landing-copy',type:'pwa',destination:'lobby',landingId:'LP-INJECTED',landing:'Injected material'})),true);
  const copied=channel().links[1];
  assert.equal(copied.type,source.type);assert.equal(copied.destination,source.destination);assert.equal(copied.landingId,source.landingId);
  assert(links.url(channel(),copied).includes('template=LP-SOURCE'));assert.deepEqual(primary(),source);assert.equal(catalogReads,1);
  for(const invalid of [[],[{id:'LP-SOURCE',name:'Disabled material',status:'disabled'}]]){
    catalog=[{id:'LP-SOURCE',name:'Current material',status:'enabled'}];
    hooks.action(channel().id,'duplicate',primary().id);
    catalog=invalid;
    const before=clone(data),editing=captured;
    assert.throws(()=>submit(values(primary(),{linkName:'blocked-copy'})),/落地页|模板/);
    assert.deepEqual(data,before);assert.equal(captured,editing);
  }
  delete primary().landingId;
  hooks.action(channel().id,'duplicate',primary().id);
  const before=clone(data);
  assert.throws(()=>submit(values(primary(),{linkName:'legacy-copy',landingId:'LP-SOURCE'})),/落地页|模板/);
  assert.deepEqual(data,before,'A submitted catalog ID cannot replace a legacy source reference while duplicating');
});

test('Direct link duplication preserves its saved route without consulting a broken landing catalog',()=>{
  primary().type='native';primary().destination='register';
  context.window.CMLanding={list(){throw new Error('Direct copies must not read this catalog');}};
  const original=clone(primary());
  hooks.action(channel().id,'duplicate',primary().id);
  assert.equal(submit(values(primary(),{linkName:'register-copy',type:'pwa',destination:'landing',landingId:'LP-INJECTED'})),true);
  assert.equal(channel().links[1].type,'native');assert.equal(channel().links[1].destination,'register');
  assert.deepEqual(primary(),original);
});

test('Replacing a link package affects one owned build only and preserves other links and spend', () => {
  hooks.edit(channel().id);assert.equal(submit(values(null,{packageId:'PK1002'})),true);
  const before=clone(data), other=clone(channel().links[1]);
  const otherBuild=clone(data.channelPackages.find(record=>record.channelId===channel().id&&record.linkId===other.id));
  hooks.edit(channel().id,primary().id);const draft=values(primary(),{packageId:'PK1003'}), options=captured;
  failStorage=true;assert.throws(()=>submit(draft),/Storage denied/);assert.deepEqual(data,before);assert.equal(captured,options);
  failStorage=false;assert.equal(submit(draft),true);assert.equal(primary().packageId,'PK1003');assert.deepEqual(channel().links[1],other);
  assert.deepEqual(data.channelPackages.find(record=>record.id===otherBuild.id),otherBuild);
  const records=data.channelPackages.filter(record=>record.channelId===channel().id&&record.linkId===primary().id);assert.equal(records.length,1);assert.equal(records[0].packageId,'PK1003');assert.equal(records[0].status,'pending');
  assert.deepEqual(data.spend,before.spend);assert(data.channelPackageHistory.some(record=>record.packageId==='PK1001'&&record.linkId===primary().id));
});

test('Inline media creation is atomic with its link and cancellation creates no profile',()=>{
  hooks.edit(channel().id);
  const before=clone(data);
  for(const name of ['mediaMode','media','mediaType','mediaName','provider','pixel','registerEvent','firstPayEvent','repeatPayEvent']) assert(captured.html.includes('name="'+name+'"'),name);
  if(captured.onCancel) captured.onCancel();
  assert.deepEqual(data,before);assert.equal(writes,0);
  hooks.edit(channel().id);const current=captured;
  for(const draft of [newMediaValues({mediaType:''}),newMediaValues({mediaType:'invalid'}),newMediaValues({mediaName:''}),newMediaValues({mediaType:'facebook',...trackingValues({pixel:''})}),newMediaValues({packageId:'MISSING'})]) {
    assert.throws(()=>submit(draft),/媒体|类型|名称|补全|像素|母包/);assert.deepEqual(data,before);assert.equal(captured,current);assert.equal(writes,0);
  }
  failStorage=true;assert.throws(()=>submit(newMediaValues()),/Storage denied/);assert.deepEqual(data,before);assert.equal(captured,current);
  failStorage=false;assert.equal(submit(newMediaValues()),true);assert.equal(writes,1);
  const created=channel().links[1],profile=channel().mediaProfiles.find(item=>item.id===created.mediaConfigId);
  assert(profile);assert.equal(profile.name,'Inline Partner');assert.equal(profile.type,'other');assert.equal(created.media,'Inline Partner');
  assert.deepEqual(profile.tracking,{provider:'无',pixel:'',registerEvent:'',firstPayEvent:'',repeatPayEvent:''});
  assert.deepEqual(data.channels.slice(1),before.channels.slice(1));assert.deepEqual(data.spend,before.spend);
});

test('Standard media names derive from type and each Pixel owns a reusable configuration',()=>{
  const before=clone(data);
  for(const [type,name] of [['facebook','Facebook'],['tiktok','TikTok'],['google','Google'],['organic','自然流量']]) {
    hooks.edit(channel().id);assert.equal(submit(newMediaValues({linkName:'standard-'+type,mediaType:type,mediaName:'Injected name'})),true);
    const created=channel().links[channel().links.length-1],profile=channel().mediaProfiles.find(item=>item.id===created.mediaConfigId);
    assert.equal(profile.name,name);assert.equal(profile.type,type);assert.equal(created.media,name);
  }
  const ids=[];
  for(const pixel of ['pixel-one','pixel-two']) {
    hooks.edit(channel().id);assert.equal(submit(newMediaValues({linkName:pixel,mediaType:'facebook',...trackingValues({pixel})})),true);
    ids.push(channel().links[channel().links.length-1].mediaConfigId);
  }
  assert.notEqual(ids[0],ids[1]);assert.deepEqual(ids.map(id=>channel().mediaProfiles.find(profile=>profile.id===id).tracking.pixel),['pixel-one','pixel-two']);
  hooks.action(channel().id,'create',undefined,'Facebook');
  assert.match(captured.html, /<option value="" selected>请选择已保存的媒体<\/option>/);
  assert.match(captured.html, /Facebook · Meta Pixel · pixel-one/);
  assert.match(captured.html, /Facebook · Meta Pixel · pixel-two/);
  const profileCount=channel().mediaProfiles.length;
  hooks.edit(channel().id);assert.equal(submit(newMediaValues({linkName:'exact-profile-reuse',mediaType:'facebook',...trackingValues({pixel:'pixel-one'})})),true);
  assert.equal(channel().mediaProfiles.length,profileCount);assert.equal(channel().links[channel().links.length-1].mediaConfigId,ids[0]);
  const savedProfiles=clone(channel().mediaProfiles);
  hooks.edit(channel().id);assert.equal(submit(values(null,{linkName:'reuse-first-pixel',media:ids[0],pixel:'INJECTED',provider:'Adjust'})),true);
  const reused=channel().links[channel().links.length-1];assert.equal(reused.mediaConfigId,ids[0]);assert.equal(links.effective(channel(),reused).tracking.pixel,'pixel-one');assert.deepEqual(channel().mediaProfiles,savedProfiles);
  const oldLink=clone(channel().links[channel().links.length-2]),historic=clone(primary());
  hooks.edit(channel().id,reused.id);assert.equal(submit(values(reused,{mediaMode:'new',mediaType:'facebook',...trackingValues({pixel:'replacement-pixel'})})),true);
  assert.deepEqual(channel().mediaProfiles.slice(0,savedProfiles.length),savedProfiles);assert.deepEqual(channel().links[channel().links.length-2],oldLink);assert.deepEqual(primary(),historic);
  assert.equal(channel().links[channel().links.length-1].id,reused.id);assert.equal(channel().links[channel().links.length-1].media,'Facebook');assert.deepEqual(data.spend,before.spend);
});

test('Existing media selections remain scoped to the channel and preserve legacy configuration',()=>{
  const before=clone(data),legacyTracking=clone(channel().mediaTracking);
  hooks.edit(channel().id);const editing=captured;
  for(const media of ['legacy:Missing Partner','missing-profile-id']) {
    assert.throws(()=>submit(values(null,{media})),/媒体/);assert.deepEqual(data,before);assert.equal(captured,editing);
  }
  assert.equal(submit(values(null,{media:'Facebook',provider:'Adjust',pixel:'INJECTED'})),true);
  assert.equal(channel().links[1].media,'Facebook');assert.deepEqual(channel().mediaTracking,legacyTracking);assert.deepEqual(primary(),before.channels[0].links[0]);
  hooks.edit(channel().id);assert.equal(submit(newMediaValues({linkName:'private-profile'})),true);
  const privateId=channel().links[channel().links.length-1].mediaConfigId;
  hooks.edit(data.channels[1].id);const scoped=clone(data);
  assert.throws(()=>submit({...newMediaValues(),mediaMode:'existing',media:privateId}),/媒体/);assert.deepEqual(data,scoped);
});

test('Two-step setup opens the complete link form directly and an empty channel stays atomic',()=>{
  const id=channel().id;clearChannelMedia();const before=clone(data);
  links.startSetup(id);assert.match(captured.title,/2 \/ 2 新增推广链接/);assert.equal(captured.secondarySubmitLabel,undefined);
  assert.match(captured.html,/name="mediaMode"/);assert.match(captured.html,/name="linkName"/);assert.match(captured.html,/name="packageId"/);
  assert.match(captured.html,/<input[^>]*name="mediaMode"[^>]*value="new"/);
  if(captured.onCancel)captured.onCancel();assert.deepEqual(data,before);assert.equal(writes,0);
  links.startSetup(id);failStorage=true;assert.throws(()=>submit(newMediaValues()),/Storage denied/);assert.deepEqual(data,before);
  failStorage=false;assert.equal(submit(newMediaValues()),true);assert.equal(writes,1);assert.equal(channel().links.length,1);assert.equal(channel().mediaProfiles.length,1);
  assert.equal(primary().mediaConfigId,channel().mediaProfiles[0].id);assert.match(captured.title,/^推广链接/);
  assert.deepEqual(data.spend,before.spend);assert.deepEqual(data.channels.slice(1),before.channels.slice(1));
  assert.equal(links.openMediaSettings,undefined);assert.doesNotMatch(linksSource,/data-link-action="(?:add-media|media-settings)"/);
});

test('Unselected migrated links never borrow another link package',()=>{
  primary().packageId='';primary().pendingPackageIds=['PK1001','PK1002'];primary().status='disabled';channel().packageIds=['PK1003'];
  assert.equal(links.effective(channel(),primary()).packageId,'');assert.deepEqual(clone(links.effective(channel(),primary()).packageIds),[]);
});

test('Delivery URLs require an enabled link and usable package with its own ready build',()=>{
  const link=primary(),record=data.channelPackages.find(item=>item.channelId===channel().id&&item.linkId===link.id);
  record.status='ready';
  assert(links.deliveryUrl(channel(),link,data).includes('linkId='+link.id));
  for(const status of ['packing','failed']){record.status=status;assert.equal(links.deliveryUrl(channel(),link,data),'');}
  record.status='ready';link.status='disabled';assert.equal(links.deliveryUrl(channel(),link,data),'');link.status='enabled';
  channel().status='disabled';assert.equal(links.deliveryUrl(channel(),link,data),'');channel().status='enabled';
  const pkg=data.packages.find(pkg=>pkg.id===link.packageId);pkg.appConfig={enabled:false};assert(links.deliveryUrl(channel(),link,data),'Removed APP enabled flag does not block published packages');
  pkg.status='draft';assert.equal(links.deliveryUrl(channel(),link,data),'');pkg.status='published';
  const version=pkg.currentVersion;pkg.currentVersion='missing-current';assert.equal(links.deliveryUrl(channel(),link,data),'');pkg.currentVersion=version;
  channel().restrictions.masked=true;assert.equal(links.deliveryUrl(channel(),link,data),'https://'+link.domain+'/s/'+link.id);
  assert(links.url(channel(),link).includes('channel='+channel().code),'Full attribution URL remains available for history independently of masked delivery');
});

test('Channel link list has one table and create action with a media column and retained media filter',()=>{
  hooks.edit(channel().id);assert.equal(submit(values(null,{media:'TikTok'})),true);
  let returned=0;links.open(channel().id,{media:'TikTok',onReturn(){returned++;}});
  assert.equal((captured.html.match(/<table\b/g)||[]).length,1);
  assert.equal((captured.html.match(/data-link-action="create"/g)||[]).length,1);
  assert.match(captured.html,/<th>媒体<\/th>/);assert.match(captured.html,/name="linkMediaFilter"/);
  assert(captured.html.includes(channel().links[1].id));assert(!captured.html.includes(primary().id));
  assert(!captured.html.includes('data-link-action="add-media"'));
  captured.onCancel();assert.equal(returned,1);
  assert(!captured.html.includes('data-link-action="media-settings"'));
  hooks.action(channel().id,'edit',channel().links[1].id);captured.onCancel();assert(captured.html.includes('value="TikTok" selected'));
});

test('All new link paths generate distinct aliases, while edits retain the saved alias and ID',()=>{
  function alias(html){const result=html.match(/name="linkName" value="([^"]+)"/);assert(result);return result[1];}
  hooks.edit(channel().id);const first=alias(captured.html);assert.match(first,/^entry-/);assert.equal(captured.submitLabel,'创建链接');
  assert.equal(submit(values(null,{linkName:first})),true);
  hooks.action(channel().id,'duplicate',primary().id);const duplicate=alias(captured.html);assert.match(duplicate,/^entry-/);assert.notEqual(duplicate,first);assert.notEqual(duplicate,primary().linkName);
  links.startSetup(channel().id);const setupName=alias(captured.html);assert.match(setupName,/^entry-/);assert.notEqual(setupName,duplicate);assert.doesNotMatch(captured.html,/linkEntry_/);
  hooks.edit(channel().id,primary().id);assert.equal(alias(captured.html),primary().linkName);assert.equal(captured.submitLabel,'保存修改');
});

test('Entry form mounts package and media summaries without download controls',()=>{
  const markers=Object.fromEntries(['tracking-summary','package-empty','package-summary','media-existing','media-new'].map(key=>['[data-link-'+key+']',{hidden:false,innerHTML:'',textContent:''}]));
  const controls={};
  function radios(name,all,selected){controls[name]=all.map(value=>({type:'radio',value,checked:value===selected,disabled:false}));}
  function set(name,value){controls[name].forEach(node=>node.type==='radio'?node.checked=node.value===value:node.value=value);}
  radios('packageId',['PK1001','PK1002'],'PK1001');
  radios('mediaMode',['existing','new'],'existing');
  for(const [name,value] of Object.entries({media:'legacy:Facebook',mediaType:'',mediaName:'',provider:'无',pixel:'',registerEvent:'',firstPayEvent:'',repeatPayEvent:''})) controls[name]=[{value,disabled:false}];
  const nameBox={hidden:true,querySelector(){return controls.mediaName[0];}};
  const details=['pixel','registerEvent','firstPayEvent','repeatPayEvent'].map(name=>({hidden:true,querySelector(){return controls[name][0];}}));
  markers['[data-link-media-existing]'].querySelector=()=>controls.media[0];
  markers['[data-link-media-new]'].querySelector=selector=>selector==='[data-link-media-name]'?nameBox:controls[selector.match(/name="([^"]+)"/)[1]][0];
  markers['[data-link-media-new]'].querySelectorAll=()=>details;
  const packages=controls.packageId.map(input=>({dataset:{linkPackage:input.value},hidden:false,querySelector(){return input;}}));
  let sync;
  const root={dataset:{},querySelector(selector){assert.doesNotMatch(selector,/data-link-(?:landing|download-details|download-triggers)/);return markers[selector];},querySelectorAll(selector){assert.doesNotMatch(selector,/name="(?:type|destination|landingId|show|popup|force|days|deposits|withdrawals|inGame|reward)"/);if(selector==='[data-link-package]')return packages;const match=selector.match(/^\[name="([^"]+)"\]$/);return match?controls[match[1]]||[]:[];},addEventListener(name,listener){if(name==='change')sync=listener;}};
  const entry=links.entryForm(channel(),data,primary());
  assert.doesNotMatch(entry.html,/data-link-custom-media|name="customMedia"|value="__custom__"/);
  assert.doesNotMatch(entry.html,/name="(?:show|popup|force|days|deposits|withdrawals|inGame|reward)"|data-link-download-(?:details|triggers)|下载入口/);
  for(const marker of Object.keys(markers)) assert(entry.html.includes(marker.slice(1,-1)),marker+' must remain mounted');
  entry.mount({querySelector(){return root;}});
  assert.equal(packages[0].hidden,false);assert.equal(packages[1].hidden,false);assert.equal(markers['[data-link-package-empty]'].hidden,true);
  assert.match(markers['[data-link-package-summary]'].textContent,/列表点击「打包」/);
  set('media','legacy:TikTok');sync();assert.match(markers['[data-link-tracking-summary]'].innerHTML,/Pixel|无埋点/);
  set('mediaMode','new');set('mediaType','other');set('provider','Meta Pixel');sync();
  assert.equal(markers['[data-link-media-existing]'].hidden,true);assert.equal(markers['[data-link-media-new]'].hidden,false);assert.equal(controls.media[0].disabled,true);assert.equal(nameBox.hidden,false);assert.equal(controls.mediaName[0].disabled,false);assert(details.every(row=>!row.hidden));assert.equal(controls.pixel[0].disabled,false);
  set('mediaType','facebook');set('provider','无');sync();assert.equal(nameBox.hidden,true);assert.equal(controls.mediaName[0].disabled,true);assert(details.every(row=>row.hidden));assert.equal(controls.pixel[0].disabled,true);
  set('mediaMode','existing');sync();assert.equal(controls.media[0].disabled,false);assert.equal(controls.mediaType[0].disabled,true);assert.equal(controls.provider[0].disabled,true);
  set('packageId','PK1002');sync();
  assert.match(markers['[data-link-package-summary]'].textContent,/直接使用已选母包/);
  const historical=clone(primary());historical.type='pwa';historical.packageId='PK1002';
  root.dataset={};set('packageId','PK1001');
  links.entryForm(channel(),data,historical).mount({querySelector(){return root;}});
  assert.equal(packages[0].hidden,true);assert.equal(controls.packageId[0].checked,false);assert.equal(controls.packageId[0].disabled,true);assert.equal(packages[1].hidden,false);assert.equal(controls.packageId[1].disabled,false);
  set('packageId','PK1002');sync();assert.match(markers['[data-link-package-summary]'].textContent,/直接使用已选母包/);
});

test('Media filter updates the shared link table and remains applied when build status refreshes',()=>{
  hooks.edit(channel().id);assert.equal(submit(values(null,{media:'TikTok'})),true);
  const table={innerHTML:''},body={scrollTop:88};
  const modal={hidden:false,querySelector(selector){return {'[data-link-list]':{},'[data-link-rows]':table,'.cm-dialog-body':body}[selector];},querySelectorAll(){return [];}};
  context.document.getElementById=()=>modal;
  let change;
  const filter={value:'TikTok',addEventListener(name,listener){change=listener;}};
  links.open(channel().id);captured.onOpen({elements:{linkMediaFilter:filter},addEventListener(){}});change();
  assert(table.innerHTML.includes(channel().links[1].id));assert(!table.innerHTML.includes(primary().id));assert.equal(body.scrollTop,88);
  filter.value='';change();assert(table.innerHTML.includes(primary().id));assert(table.innerHTML.includes(channel().links[1].id));
  delete context.document.getElementById;
});

test('Saving a newly selected media reveals its link rather than leaving it behind an old media filter',()=>{
  links.open(channel().id,{media:'Facebook'});
  hooks.action(channel().id,'create',undefined,'Facebook');assert(captured.html.includes('value="legacy:Facebook" selected'));
  assert.equal(submit(values(null,{media:'TikTok'})),true);
  const created=channel().links[1];assert(captured.html.includes(created.id));assert(captured.html.includes('value="TikTok" selected'));
});

test('Manual row action starts a saved link once and provides a separate copyable artifact address',()=>{
  context.document.getElementById=()=>null;
  const id=primary().id, record=data.channelPackages.find(item=>item.linkId===id);
  links.open(channel().id);assert.match(captured.html,/data-link-action="build"[^>]*>打包<\/button>/);
  assert.equal(record.status,'pending');assert.equal(buildRequests,0);assert.equal(links.deliveryUrl(channel(),primary(),data),'');
  failStorage=true;hooks.action(channel().id,'build',id);assert.equal(record.status,'pending');assert.match(notices.at(-1),/Storage denied/);
  failStorage=false;hooks.action(channel().id,'build',id);assert.equal(buildRequests,1);assert.equal(record.status,'packing');
  hooks.action(channel().id,'build',id);assert.equal(buildRequests,1);
  record.status='ready';data=clone(context.window.__normalize(data));
  const ready=data.channelPackages.find(item=>item.linkId===id);assert(ready.downloadUrl);
  links.open(channel().id);assert.match(captured.html,/成品包下载地址/);assert.match(captured.html,/class="cm-link" data-link-action="build"[^>]*>重新打包<\/button>/);
  hooks.action(channel().id,'download-address',id);assert(captured.html.includes(ready.downloadUrl));
  let copy;captured.onOpen({querySelector(){return {addEventListener(event,listener){copy=listener;}};}});copy();assert.equal(notices.at(-1),ready.downloadUrl);
  assert.notEqual(ready.downloadUrl,links.deliveryUrl(channel(),primary(),data));
  hooks.action(channel().id,'build',id);assert.equal(buildRequests,2);
  links.open(channel().id);assert.match(captured.html,/打包中/);assert.match(captured.html,/沿用上次成功的成品包/);assert.doesNotMatch(captured.html,/data-link-action="build"/);
  copy();assert.equal(notices.at(-1),ready.previousDownloadUrl);
  ready.status='failed';links.open(channel().id);assert.match(captured.html,/打包失败/);assert.match(captured.html,/重新打包/);assert.match(captured.html,/成品包下载地址/);assert.ok(links.deliveryUrl(channel(),primary(),data));
  data.packages.find(pkg=>pkg.id===ready.packageId).minCompatibleVersion='9.0.0';copy();assert.notEqual(notices.at(-1),ready.previousDownloadUrl);
});

test('Incompatible artifacts keep a red rebuild warning through packing and failure and block stale addresses',()=>{
  context.document.getElementById=()=>null;
  const target=data.channels.find(item=>item.id==='CH1003'), link=target.links[0], pkg=data.packages.find(item=>item.id===link.packageId);
  const record=data.channelPackages.find(item=>item.linkId===link.id), enabled=link.status;
  links.open(target.id,{media:link.media,focusLinkId:link.id});
  assert.match(captured.html,/cm-link-warning-icon/);assert.match(captured.html,/成品包 2\.3\.0 低于最低兼容版本 2\.4\.0<\/span>/);
  assert.doesNotMatch(captured.html,/需重新打包|请重新打包|cm-badge red/);
  assert.match(captured.html,/class="cm-link cm-link-rebuild"[^>]*>重新打包/);
  assert.doesNotMatch(captured.html,/data-link-action="download-address"/);
  assert.match(captured.html,/role="switch"[^>]*aria-checked="true"/);
  assert.equal(links.deliveryUrl(target,link,data),'');
  hooks.action(target.id,'download-address',link.id);assert.match(notices.at(-1),/尚无可用/);
  hooks.action(target.id,'copy-url',link.id);assert.doesNotMatch(notices.at(-1),/linkId=/);
  pkg.status='draft';links.open(target.id);assert.match(captured.html,/cm-link-rebuild[^>]*disabled/);hooks.action(target.id,'build',link.id);assert.equal(buildRequests,0);pkg.status='published';
  links.open(target.id);assert.doesNotMatch(captured.html,/cm-link-rebuild[^>]*disabled/);
  hooks.action(target.id,'build',link.id);assert.equal(buildRequests,1);assert.equal(record.status,'packing');
  links.open(target.id);assert.match(captured.html,/cm-link-warning-icon/);assert.match(captured.html,/打包中/);assert.doesNotMatch(captured.html,/data-link-action="build"/);
  hooks.action(target.id,'build',link.id);assert.equal(buildRequests,1);
  record.status='failed';links.open(target.id);assert.match(captured.html,/cm-link-rebuild/);assert.match(captured.html,/成品包 2\.3\.0/);assert.match(captured.html,/cm-badge red">打包失败<\/span>/);assert.equal(link.status,enabled);
  record.status='ready';data=clone(context.window.__normalize(data));
  const current=data.channels.find(item=>item.id===target.id);links.open(current.id);assert.doesNotMatch(captured.html,/cm-link-warning-icon/);assert.match(captured.html,/成品包下载地址/);
});

test('Compatible older artifacts stay usable and PWA retains direct delivery without packaging',()=>{
  const record=data.channelPackages.find(item=>item.linkId===primary().id),pkg=data.packages.find(item=>item.id===primary().packageId);
  record.status='ready';record.version='2.3.0';pkg.minCompatibleVersion='2.2.0';data=clone(context.window.__normalize(data));
  assert(links.deliveryUrl(channel(),primary(),data));links.open(channel().id);assert.match(captured.html,/成品包下载地址/);assert.doesNotMatch(captured.html,/cm-link-warning-icon/);
  primary().packageId='PK1002';data=clone(context.window.__normalize(data));links.open(channel().id);
  assert.match(captured.html,/无需打包/);assert.doesNotMatch(captured.html,/data-link-action="build"|成品包下载地址/);assert(links.deliveryUrl(channel(),primary(),data));
});

test('Focused link moves first within its retained media filter',()=>{
  hooks.edit(channel().id);assert.equal(submit(values(null,{linkName:'focus-target'})),true);
  const focused=channel().links[1];links.open(channel().id,{media:focused.media,focusLinkId:focused.id});
  const rows=captured.html.split('<tbody data-link-rows>')[1];assert(rows.indexOf(focused.id)<rows.indexOf(primary().id));assert(captured.html.includes('value="'+focused.media+'" selected'));
  focused.media='TikTok';links.open(channel().id,{media:primary().media,focusLinkId:focused.id});assert(!captured.html.includes(focused.id));
  const targets=[focused];
  hooks.edit(channel().id);assert.equal(submit(values(null,{linkName:'second-target'})),true);
  targets.push(channel().links[2]);
  links.open(channel().id,{focusLinkIds:targets.map(link=>link.id)});
  const allRows=captured.html.split('<tbody data-link-rows>')[1];
  for(const target of targets) assert(allRows.indexOf(target.id)>=0 && allRows.indexOf(target.id)<allRows.indexOf(primary().id));
});

for (const item of tests) { reset(); item.run(); console.log('PASS ' + item.name); }
assert.equal(linksSource.includes('\ufffd'), false);
assert.equal(/\?{3}/.test(linksSource), false);
console.log('Channel management link checks passed: ' + tests.length);
