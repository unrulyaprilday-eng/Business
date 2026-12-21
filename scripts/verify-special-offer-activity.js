const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

const html = fs.readFileSync('新增活动.html', 'utf8');
const source = fs.readFileSync('custom/js/special-offer-activity.js', 'utf8');
const css = fs.readFileSync('custom/css/special-offer-activity.css', 'utf8');
assert(!/\uFFFD|\?{3,}/.test(html + source + css), 'UTF-8 integrity');
assert(html.includes('id="specialPackActivityId" class="sp-readonly-field" type="text" readonly="readonly" aria-readonly="true"'), 'activity ID is displayed as read-only');
assert(html.includes('系统生成，不可修改'), 'activity ID explains its read-only state');
assert(!html.includes('specialPackRestrictionTitle'), 'audience restrictions belong to the basic configuration section');
assert(html.includes('custom/css/special-offer-activity.css'));
assert(html.includes('custom/js/special-offer-activity.js'));
assert(html.includes('data-wager-scope="sp"'), 'shared wagering scope belongs to the basic configuration');
assert(!html.includes('id="specialPackGamesTrigger"'), 'the former game type selector is removed');
assert(html.includes('包含模式命中任一标签即可参与；排除模式命中任一标签不可参与。'));
assert(html.includes('id="specialPackDeviceEnabled" type="checkbox" role="switch"'));
assert(html.includes('data-sp-locale-tab="en"') && html.includes('data-sp-locale-tab="pt"') && html.includes('data-sp-locale-tab="es"'));
assert(html.includes('id="specialPackLocaleImageFile"'), 'each language has an activity image control');
assert(css.includes('[hidden]'));
assert(css.includes('.sp-form input[readonly]') && css.includes('cursor: not-allowed'), 'read-only inputs have a non-editable appearance');

function makeDom(htmlText, initialRecords = [], search = '') {
  const nodes = Object.create(null), attributeNodes = [], allNodes = [];
  const selectorListeners = [];
  const eventTargets = [];
  let active = null;
  function element(tag = 'div') {
    const node = {
      tagName: tag.toUpperCase(), id: '', value: '', checked: false, hidden: false, disabled: false, required: false, readOnly: false,
      attributes: {}, children: [], listeners: {}, parent: null, text: '', innerHTML: '', className: '', classList: {
        toggle(name, enabled) { const names = new Set(node.className.split(/\s+/).filter(Boolean)); if (enabled) names.add(name); else names.delete(name); node.className = [...names].join(' '); }
      },
      setAttribute(name, value) { this.attributes[name] = String(value); if (name === 'id') { this.id = String(value); nodes[this.id] = this; } },
      getAttribute(name) { return Object.prototype.hasOwnProperty.call(this.attributes, name) ? this.attributes[name] : null; },
      hasAttribute(name) { return Object.prototype.hasOwnProperty.call(this.attributes, name); },
      removeAttribute(name) { delete this.attributes[name]; },
      appendChild(child) { child.parent = this; this.children.push(child); return child; },
      addEventListener(name, callback, capture) { (this.listeners[name] ||= []).push({ callback, capture: Boolean(capture) }); },
      dispatch(name, target = this, detail = {}) { const event = Object.assign({ target, preventDefault() {}, stopImmediatePropagation() {}, key: '' }, detail); for (const entry of this.listeners[name] || []) entry.callback.call(this, event); },
      focus() { active = this; }, scrollIntoView() {},
      closest(selector) {
        let current = this;
        while (current) {
          if (selector === 'button' && current.tagName === 'BUTTON') return current;
          if (selector === '.sp-multiselect' && current.className.split(/\s+/).includes('sp-multiselect')) return current;
          if (selector === '[data-sp-tier-id]' && current.hasAttribute('data-sp-tier-id')) return current;
          if (selector === '[data-sp-panel]' && current.hasAttribute('data-sp-panel')) return current;
          current = current.parent;
        }
        return null;
      },
      querySelectorAll(selector) {
        if (this.id === 'specialPackForm' && /^input\[name="/.test(selector)) return allNodes.filter(node => matches(node, selector));
        return select(selector, this);
      },
      querySelector(selector) { return this.querySelectorAll(selector)[0] || null; },
      remove() { if (this.parent) this.parent.children = this.parent.children.filter(child => child !== this); },
      set textContent(value) { this.text = String(value); this.children = []; },
      get textContent() { return this.text + this.children.map(child => child.textContent).join(''); }
    };
    Object.defineProperty(node, 'className', { get() { return node._className || ''; }, set(value) { node._className = String(value); } });
    allNodes.push(node);
    return node;
  }
  function matches(node, selector) {
    let match = /^\[([^\]=]+)(?:="([^"]*)")?\]$/.exec(selector);
    if (match) return node.hasAttribute(match[1]) && (match[2] === undefined || node.getAttribute(match[1]) === match[2]);
    match = /^input\[name="([^"]+)"\]:checked$/.exec(selector);
    if (match) return node.tagName === 'INPUT' && node.getAttribute('name') === match[1] && node.checked;
    match = /^input\[name="([^"]+)"\]$/.exec(selector);
    if (match) return node.tagName === 'INPUT' && node.getAttribute('name') === match[1];
    if (selector === 'button') return node.tagName === 'BUTTON';
    if (selector === '.sp-multiselect') return node.className.split(/\s+/).includes('sp-multiselect');
    if (selector === '[data-sp-tier-id]') return node.hasAttribute('data-sp-tier-id');
    return false;
  }
  function select(selector, root) {
    const sourceNodes = root ? root.children.flatMap(child => [child, ...select('*', child)]) : allNodes;
    if (selector === '*') return sourceNodes;
    return sourceNodes.filter(node => matches(node, selector));
  }
  function attr(name, value, tag) { const node = element(tag); node.setAttribute(name, value); attributeNodes.push(node); return node; }

  for (const match of htmlText.matchAll(/<([a-z][\w:-]*)\b[^>]*>/gi)) {
    const node = element(match[1]);
    node.checked = /\schecked\b/.test(match[0]);
    if (match[1] === 'select') {
      node.options = node.children;
      node.remove = index => node.children.splice(index, 1);
    }
    for (const attribute of match[0].matchAll(/\b(id|data-[\w-]+|name|value|class|type|aria-[\w-]+|role|hidden|checked|selected|disabled|readonly|scope|colspan|for)="([^"]*)"/g)) {
      const name = attribute[1], value = attribute[2];
      if (name === 'id') { node.id = value; nodes[value] = node; }
      else if (name === 'class') node.className = value;
      else if (name === 'value') node.value = value;
      else { node.setAttribute(name, value); if (name === 'readonly') node.readOnly = true; }
      if (name.startsWith('data-')) attributeNodes.push(node);
    }
  }
  ['u4', 'u5', 'u1', 'base'].forEach(id => { if (!nodes[id]) nodes[id] = element(); });
  const classNames = new Set(['special-pack-template-active']);
  const body = element(); body.classList = { contains(name) { return classNames.has(name); } };
  const document = {
    readyState: 'loading', activeElement: null, body,
    addEventListener(name, callback) { if (name === 'DOMContentLoaded') this.ready = callback; else selectorListeners.push({ name, callback }); },
    getElementById(id) { return nodes[id] || null; },
    querySelector(selector) {
      const selected = /^input\[name="([^"]+)"\]:checked$/.exec(selector);
      if (selected) return allNodes.find(node => matches(node, selector)) || null;
      return this.querySelectorAll(selector)[0] || null;
    },
    querySelectorAll(selector) {
      const named = /^input\[name="([^"]+)"\](?::checked)?$/.exec(selector);
      if (named) return allNodes.filter(node => node.tagName === 'INPUT' && node.getAttribute('name') === named[1] && (!selector.endsWith(':checked') || node.checked));
      if (selector.startsWith('[data-')) return attributeNodes.filter(node => matches(node, selector));
      return select(selector);
    },
    createElement(tag) { return element(tag); }
  };
  for (const id of ['u4', 'u5', 'u1']) nodes[id].id = id;
  for (const [name, values] of Object.entries({ specialPackStatus: ['enabled', 'disabled'], specialPackAudienceMode: ['all', 'exclude', 'include'], spOneClickDaily: ['yes', 'no'], spOneClickWeekly: ['yes', 'no'], spOneClickMonthly: ['yes', 'no'] })) {
    values.forEach((value, index) => { const radio = element('input'); radio.setAttribute('name', name); radio.value = value; radio.checked = index === 0; });
  }
  const form = nodes.specialPackForm; form.setAttribute('data-sp-bound', 'false');
  const window = { location: { search, href: '' }, localStorage: new Map(), MemberTagStore: { getTags() { return [{ id: 'tag-new', name: '新注册', enabled: true }, { id: 'tag-return', name: '回访用户', enabled: true }]; } } };
  // Only stub the view; use the shared migration and validation against the real game catalog.
  const env = { addEventListener() {}, localStorage: { getItem: () => null } };
  vm.runInNewContext(fs.readFileSync('custom/js/activity-wager.js', 'utf8'), { window: env, document });
  const wagerControl = element("button");
  let wagerScope;
  window.ActivityWager = {
    restore(key, record, legacyTypes) {
      assert.equal(key, 'sp');
      wagerScope = env.ActivityWager.fromRecord(record, legacyTypes);
    },
    read(key) { assert.equal(key, 'sp'); return JSON.parse(JSON.stringify(wagerScope)); },
    error(key) { assert.equal(key, 'sp'); return env.ActivityWager.validate(wagerScope); },
    control(key) { assert.equal(key, 'sp'); return wagerControl; }
  };
  window.localStorage = {
    getItem(key) { return storage.has(key) ? storage.get(key) : null; },
    setItem(key, value) { if (failWrite) throw Error('quota'); storage.set(key, value); }
  };
  const storage = new Map([['promoSpecialPackActivities', JSON.stringify(initialRecords)]]); let failWrite = false;
  class FileReaderStub {
    readAsDataURL(file) { this.result = file.previewData || 'data:image/png;base64,dGVzdA=='; if (this.onload) this.onload(); }
    abort() { if (this.onabort) this.onabort(); }
  }
  const exposed = '  window.testApi = { parseHundredths, computeTier, summarizeCycle, makeSampleCycles, normalizeCycles, collectRecord, firstIssue, saveActivity, updateCycleSummary };\n';
  vm.runInNewContext(fs.readFileSync('custom/js/activity-app-types.js', 'utf8'), { window, document });
  vm.runInNewContext(fs.readFileSync('custom/js/activity-vip.js', 'utf8'), { window, document });
  vm.runInNewContext(source.replace("  if (document.readyState === 'loading')", exposed + "  if (document.readyState === 'loading')"), { window, document, URLSearchParams, FileReader: FileReaderStub, console });
  document.ready();
  function queryAttr(name, value) { return attributeNodes.find(node => node.getAttribute(name) === value); }
  function click(node) { form.dispatch('click', node); }
  return { nodes, window, document, classNames, click, queryAttr, storage, wagerControl,
    setWagerScope(value) { wagerScope = env.ActivityWager.fromRecord({ wagerScope: value }); },
    setFailWrite(value) { failWrite = value; }, setSearch(value) { window.location.search = value; } };
}

const test = makeDom(html);
const api = test.window.testApi;
assert.equal(test.nodes.specialPackActivityId.readOnly, true, 'activity ID input cannot be edited');
assert.match(test.nodes.specialPackActivityId.value, /^SO-\d+-[a-z0-9]+$/, 'new activity ID is visible on initialization');
assert.equal(api.parseHundredths('12.34', false), 1234);
assert.equal(api.parseHundredths('0', true), 0);
assert.equal(api.parseHundredths('1.001', true), null);
assert.deepEqual(JSON.parse(JSON.stringify(api.computeTier({ paid: '60', bonus: '40', wagerMultiple: '3' }))), { paid: 6000, bonus: 4000, receipt: 10000, discount: 600, wager: 12000 });
const summary = api.summarizeCycle({ oneClickEnabled: true, comboPrice: '270', tiers: [
  { paid: '60', bonus: '40', wagerMultiple: '3' }, { paid: '100', bonus: '60', wagerMultiple: '3' }, { paid: '140', bonus: '80', wagerMultiple: '3' }
] });
assert.equal(summary.paid, 30000);
assert.equal(summary.bonus, 18000);
assert.equal(summary.gap, 3000);
assert.equal(summary.comboBonus, 21000);
assert.equal(summary.receipt, 48000);
assert.equal(summary.expectedReceipt, 48000);
assert.equal(summary.wager, 54000);
const sampleCycles = api.makeSampleCycles();
assert.deepEqual(['daily', 'weekly', 'monthly'].map(key => api.summarizeCycle(sampleCycles[key]).receipt), [48000, 96000, 192000]);
assert.deepEqual(['daily', 'weekly', 'monthly'].map(key => api.summarizeCycle(sampleCycles[key]).wager), [54000, 108000, 216000]);
const legacyCycles = api.normalizeCycles({ wagerMultiple: '3', cycles: { daily: { tiers: [{ id: 'old-tier', amount: '100', price: '60' }] } } });
assert.equal(legacyCycles.daily.tiers[0].paid, '60.00');
assert.equal(legacyCycles.daily.tiers[0].bonus, '40.00', 'legacy gift total is migrated to the new bonus amount');
assert.equal(legacyCycles.daily.tiers[0].wagerMultiple, '3');
assert.equal(legacyCycles.daily.oneClickEnabled, false);
assert.equal(legacyCycles.daily.duration, '24');
assert.equal(test.nodes.specialPackTagsField.hidden, true, 'all-audience mode hides tags');
assert.equal(test.nodes.specialPackChannelsField, undefined);
assert.equal(test.nodes.specialPackDeviceField.hidden, true);
assert.equal(api.collectRecord().sameDeviceLimit, 0);
assert.equal(test.nodes.specialPackAppType.value, '', 'app type defaults to unlimited');
assert.deepEqual(api.collectRecord().wagerScope, { mode: 'all', types: [], games: [], added: [], excluded: [] }, 'new activities default to all game types through the shared editor');
assert.equal(test.queryAttr('data-sp-locale-tab', 'en').getAttribute('aria-selected'), 'true');
assert.equal(test.nodes.specialPackDescriptionHeading.value, 'Special Offer Gift Packs');
assert.deepEqual(test.document.querySelectorAll('[data-sp-app]').map(input => [input.getAttribute('data-sp-app'), input.checked]), [['ios', true], ['android', true], ['pc', true]]);
assert.equal(test.queryAttr('data-sp-summary', 'daily').hidden, false, 'one-click summary is initially visible');
assert.equal(test.queryAttr('data-sp-output', 'daily:receipt').textContent, '480.00');

let cycleRadio = test.document.querySelector('input[name="spOneClickDaily"]:checked');
cycleRadio.checked = false;
const disableCombo = test.document.querySelectorAll('input[name="spOneClickDaily"]').find(node => node.value === 'no');
disableCombo.checked = true;
test.nodes.specialPackForm.dispatch('change', disableCombo);
assert.equal(test.queryAttr('data-sp-combo-field', 'daily').hidden, true);
assert.equal(test.queryAttr('data-sp-summary', 'daily').hidden, true);

for (const key of ['daily', 'weekly', 'monthly']) {
  const rows = test.queryAttr('data-sp-rows', key);
  rows.children.splice(0);
  for (const values of [['60', '40', '3'], ['100', '60', '3'], ['140', '80', '3']]) {
    const row = test.document.createElement('tr'); row.setAttribute('data-sp-tier-id', key + '-' + values[0]); row.setAttribute('data-sp-panel', key);
    for (const field of ['paid', 'bonus', 'wagerMultiple', 'receipt', 'discount']) {
      const cell = test.document.createElement('td');
      if (['paid', 'bonus', 'wagerMultiple'].includes(field)) { const input = test.document.createElement('input'); input.setAttribute('data-sp-tier-field', field); input.value = values[['paid', 'bonus', 'wagerMultiple'].indexOf(field)]; cell.appendChild(input); }
      else { const output = test.document.createElement('output'); output.setAttribute('data-sp-derived', field); cell.appendChild(output); }
      row.appendChild(cell);
    }
    rows.appendChild(row);
  }
  test.queryAttr('data-sp-duration', key).value = key === 'daily' ? '24' : key === 'weekly' ? '7' : '30';
  test.queryAttr('data-sp-duration-unit', key).value = key === 'daily' ? 'hours' : 'days';
  test.queryAttr('data-sp-combo-price', key).value = key === 'daily' ? '270' : key === 'weekly' ? '540' : '1080';
}


let mode = test.document.querySelector('input[name="specialPackAudienceMode"]:checked'); mode.checked = false;
const include = test.document.querySelectorAll('input[name="specialPackAudienceMode"]').find(node => node.value === 'include'); include.checked = true;
include.dispatch('change', include);
test.nodes.specialPackForm.dispatch('change', include);
assert.equal(test.nodes.specialPackTagsField.hidden, false);
assert.equal(api.firstIssue(api.collectRecord(), []).message, '请选择用户标签限制对应的用户标签。');

const tag = test.document.createElement('input'); tag.setAttribute('data-sp-option-kind', 'tags'); tag.value = 'tag-new'; tag.checked = true;
test.nodes.specialPackForm.dispatch('change', tag);
assert.equal(test.nodes.specialPackTagsSummary.textContent, '新注册');
const selectedWagerScope = { mode: 'types', types: ['slots'], games: [], added: ['60096'], excluded: ['wg_3032'] };
test.setWagerScope(selectedWagerScope);
assert.deepEqual(api.collectRecord().wagerScope, selectedWagerScope, 'shared editor scope is collected without using the removed selector');
test.document.querySelectorAll('[data-sp-app]').forEach(input => { input.checked = false; });
assert.equal(api.firstIssue(api.collectRecord(), []).message, '请至少选择一个参与端。');
test.queryAttr('data-sp-app', 'ios').checked = true;
test.nodes.specialPackDeviceEnabled.checked = true;
test.nodes.specialPackDeviceEnabled.dispatch('change', test.nodes.specialPackDeviceEnabled);
assert.equal(test.nodes.specialPackDeviceField.hidden, false);
test.nodes.specialPackSameDeviceLimit.value = '0';
assert.equal(api.firstIssue(api.collectRecord(), []).message, '同设备参与人数上限须为正整数。');
test.nodes.specialPackSameDeviceLimit.value = '2';
test.nodes.specialPackAppType.value = 'pwa';
test.setWagerScope({ mode: 'types', types: [] });
assert.equal(api.firstIssue(api.collectRecord(), []).message, '请选择游戏类型或附加打码游戏。');
assert.equal(api.firstIssue(api.collectRecord(), []).target, test.wagerControl, 'range validation focuses the shared editor');
test.setWagerScope({ mode: 'games', games: [] });
assert.equal(api.firstIssue(api.collectRecord(), []).message, '请选择游戏类型或附加打码游戏。');
test.setWagerScope(selectedWagerScope);

test.nodes.specialPackDescriptionHeading.value = 'Special Offer English';
test.nodes.specialPackDescriptionHeading.dispatch('input');
test.nodes.specialPackDescriptionBody.value = 'English activity rules';
test.nodes.specialPackDescriptionBody.dispatch('input');
test.nodes.specialPackLocaleImageFile.files = [{ type: 'image/png', size: 20, previewData: 'data:image/png;base64,ZW4=' }];
test.nodes.specialPackLocaleImageFile.dispatch('change');
assert.equal(test.nodes.specialPackLocaleImagePreview.getAttribute('src'), 'data:image/png;base64,ZW4=');
test.queryAttr('data-sp-locale-tab', 'pt').dispatch('click');
assert.equal(test.nodes.specialPackDescriptionHeading.value, '', 'Portuguese starts with its own translation fields');
test.nodes.specialPackDescriptionHeading.value = 'Oferta especial';
test.nodes.specialPackDescriptionHeading.dispatch('input');
test.nodes.specialPackDescriptionBody.value = 'Regras da oferta';
test.nodes.specialPackDescriptionBody.dispatch('input');
test.nodes.specialPackLocaleImageFile.files = [{ type: 'image/jpeg', size: 24, previewData: 'data:image/jpeg;base64,cHQ=' }];
test.nodes.specialPackLocaleImageFile.dispatch('change');
test.queryAttr('data-sp-locale-tab', 'es').dispatch('click');
test.nodes.specialPackDescriptionHeading.value = 'Oferta especial';
test.nodes.specialPackDescriptionHeading.dispatch('input');
test.nodes.specialPackDescriptionBody.value = 'Reglas de la oferta';
test.nodes.specialPackDescriptionBody.dispatch('input');
test.queryAttr('data-sp-locale-tab', 'en').dispatch('click');
assert.equal(test.nodes.specialPackDescriptionBody.value, 'English activity rules', 'switching languages restores the selected language content');

const validRecord = api.collectRecord();
assert.equal(validRecord.activityId, validRecord.id);
assert.match(validRecord.activityId, /^SO-\d+-[a-z0-9]+$/);
assert.equal(test.nodes.specialPackActivityId.value, validRecord.activityId, 'displayed ID matches the collected record');
assert.equal(api.collectRecord().activityId, validRecord.activityId, 'new activity ID remains stable while editing the draft');
assert.equal(api.firstIssue(validRecord, []), null);
const collisionCheckedRecord = api.collectRecord([validRecord]);
assert.notEqual(collisionCheckedRecord.activityId, validRecord.activityId, 'generated activity IDs avoid existing IDs');
assert.equal(api.firstIssue(collisionCheckedRecord, [validRecord]), null);
const duplicateIdRecord = Object.assign({}, collisionCheckedRecord, { activityId: validRecord.activityId });
assert.match(api.firstIssue(duplicateIdRecord, [validRecord]).message, /活动标识冲突/);
assert.match(api.firstIssue(Object.assign({}, validRecord, { cycles: Object.assign({}, validRecord.cycles, { daily: Object.assign({}, validRecord.cycles.daily, { oneClickEnabled: true, comboPrice: '300' }) }) }), []).message, /必须大于 0 且低于/);

test.nodes.specialPackForm.dispatch('submit', test.nodes.specialPackForm);
assert.equal(test.window.location.href, '优惠活动列表.html?specialPackSaved=1');
const saved = JSON.parse(test.storage.get('promoSpecialPackActivities'))[0];
assert.equal(saved.activityId, saved.id);
assert.match(saved.activityId, /^SO-\d+-[a-z0-9]+$/);
assert.equal(saved.audience.tagIds[0], 'tag-new');
assert.equal(saved.agentRestriction, undefined);
assert.deepEqual(saved.wagerScope, selectedWagerScope, 'saving persists the complete wagering scope');
assert.deepEqual(JSON.parse(JSON.stringify(saved.userTagRestriction)), { mode: 'include', tags: ['tag-new'] });
assert.deepEqual(JSON.parse(JSON.stringify(saved.participationApps)), ['ios']);
assert.equal(saved.sameDeviceLimit, 2);
assert.deepEqual(JSON.parse(JSON.stringify(saved.appTypes)), ['pwa']);
assert.deepEqual(JSON.parse(JSON.stringify(saved.localizedContent.en)), { title: 'Special Offer English', body: 'English activity rules', image: 'data:image/png;base64,ZW4=' });
assert.deepEqual(JSON.parse(JSON.stringify(saved.localizedContent.pt)), { title: 'Oferta especial', body: 'Regras da oferta', image: 'data:image/jpeg;base64,cHQ=' });
assert.deepEqual(JSON.parse(JSON.stringify(saved.localizedContent.es)), { title: 'Oferta especial', body: 'Reglas de la oferta', image: '' });
assert.equal(saved.cycles.daily.tiers[0].paid, '60');
assert.equal(saved.cycles.daily.tiers[0].bonus, '40');
assert.equal(saved.cycles.daily.tiers[0].wagerMultiple, '3');
for (const key of ['startTime', 'endTime', 'wagerMultiple', 'sameIpOnce', 'sameWithdrawalAccountOnce', 'bannerImage', 'detailImage']) assert(!Object.hasOwn(saved, key));

const edit = makeDom(html, [saved], '?specialPackId=' + encodeURIComponent(saved.id));
assert.equal(edit.nodes.specialPackActivityId.readOnly, true);
assert.equal(edit.nodes.specialPackActivityId.value, saved.activityId, 'editing displays the existing activity ID');
assert.deepEqual(edit.window.testApi.collectRecord().wagerScope, selectedWagerScope, 'editing restores types and special game lists from wagerScope');
edit.nodes.specialPackForm.dispatch('submit', edit.nodes.specialPackForm);
const edited = JSON.parse(edit.storage.get('promoSpecialPackActivities'))[0];
assert.equal(edited.id, saved.id, 'editing preserves the system activity ID');
assert.equal(edited.activityId, saved.activityId, 'editing preserves the displayed activity ID');
assert.equal(edited.agentRestriction, undefined);
assert.deepEqual(edited.wagerScope, selectedWagerScope, 'editing preserves the saved wagering scope');
assert.deepEqual(JSON.parse(JSON.stringify(edited.userTagRestriction)), JSON.parse(JSON.stringify(saved.userTagRestriction)));
assert.deepEqual(JSON.parse(JSON.stringify(edited.participationApps)), ['ios']);
assert.equal(edited.sameDeviceLimit, 2);
assert.deepEqual(JSON.parse(JSON.stringify(edited.appTypes)), ['pwa']);
assert.equal(edit.window.location.href, '优惠活动列表.html?specialPackSaved=1');

const legacy = Object.assign({}, saved); delete legacy.activityId; delete legacy.localizedContent;
const legacyEdit = makeDom(html, [legacy], '?specialPackId=' + encodeURIComponent(saved.id));
legacyEdit.nodes.specialPackForm.dispatch('submit', legacyEdit.nodes.specialPackForm);
const migrated = JSON.parse(legacyEdit.storage.get('promoSpecialPackActivities'))[0];
assert.equal(migrated.id, saved.id, 'editing a legacy record preserves its internal ID');
assert.equal(migrated.activityId, saved.id, 'legacy records fall back to their internal ID for display');
assert.equal(migrated.localizedContent.en.title, saved.description.title, 'legacy English text is migrated into localized content');

const legacyWager = Object.assign({}, saved, { wagerGames: ['slot-games', 'live-games'] });
delete legacyWager.wagerScope;
const legacyWagerEdit = makeDom(html, [legacyWager], '?specialPackId=' + encodeURIComponent(saved.id));
const legacyWagerScope = { mode: 'types', types: ['slots', 'live'], games: [], added: [], excluded: [] };
assert.deepEqual(legacyWagerEdit.window.testApi.collectRecord().wagerScope, legacyWagerScope, 'legacy records retain their saved partial game types');
legacyWagerEdit.nodes.specialPackForm.dispatch('submit', legacyWagerEdit.nodes.specialPackForm);
assert.deepEqual(JSON.parse(legacyWagerEdit.storage.get('promoSpecialPackActivities'))[0].wagerScope, legacyWagerScope, 'saving migrates legacy partial types without broadening the scope');

const noWager = Object.assign({}, saved);
delete noWager.wagerScope;
delete noWager.wagerGames;
const noWagerEdit = makeDom(html, [noWager], '?specialPackId=' + encodeURIComponent(saved.id));
assert.deepEqual(noWagerEdit.window.testApi.collectRecord().wagerScope, { mode: 'all', types: [], games: [], added: [], excluded: [] }, 'records without saved wagering data default to all types');

for (const selectedScope of [
  { mode: 'all', types: [], games: [], added: [], excluded: ['wg_3032'] },
  { mode: 'games', types: [], games: ['wg_3031'], added: [], excluded: [] }
]) {
  const scopeRecord = Object.assign({}, saved, { wagerScope: selectedScope });
  delete scopeRecord.wagerGames;
  const scopeEdit = makeDom(html, [scopeRecord], '?specialPackId=' + encodeURIComponent(saved.id));
  assert.deepEqual(scopeEdit.window.testApi.collectRecord().wagerScope, selectedScope, 'restoration only needs wagerScope for ' + selectedScope.mode);
  scopeEdit.nodes.specialPackForm.dispatch('submit', scopeEdit.nodes.specialPackForm);
  assert.equal(scopeEdit.window.location.href, '优惠活动列表.html?specialPackSaved=1');
  assert.deepEqual(JSON.parse(scopeEdit.storage.get('promoSpecialPackActivities'))[0].wagerScope, selectedScope, 'save preserves ' + selectedScope.mode + ' range');
}

const failure = makeDom(html); failure.setFailWrite(true);
for (const key of ['daily', 'weekly', 'monthly']) {
  const rows = failure.queryAttr('data-sp-rows', key); rows.children.splice(0);
  const row = failure.document.createElement('tr'); row.setAttribute('data-sp-tier-id', key + '-one'); row.setAttribute('data-sp-panel', key);
  for (const field of ['paid', 'bonus', 'wagerMultiple', 'receipt', 'discount']) { const cell = failure.document.createElement('td'); if (['paid', 'bonus', 'wagerMultiple'].includes(field)) { const input = failure.document.createElement('input'); input.setAttribute('data-sp-tier-field', field); input.value = field === 'paid' ? '60' : field === 'bonus' ? '40' : '3'; cell.appendChild(input); } row.appendChild(cell); }
  rows.appendChild(row);
}
failure.nodes.specialPackForm.dispatch('submit', failure.nodes.specialPackForm);
assert.equal(failure.window.location.href, '');
assert.match(failure.nodes.specialPackError.textContent, /当前配置已保留/);
console.log('PASS: Special Offer calculations, activity restrictions, wagering scope create/edit/restore, system-generated IDs, and storage failure retention.');
