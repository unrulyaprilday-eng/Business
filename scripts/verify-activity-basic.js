const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = file => fs.readFileSync(file, 'utf8');
const html = read('新增活动.html');
const join = read('Joinus分享活动.html');
const shared = 'custom/css/activity-basic.css';
const styles = read(shared);
assert.equal(styles.split('{').length, styles.split('}').length);
for (const page of [html, join]) {
  assert(page.includes(shared) && page.includes('custom/js/activity-app-types.js'));
  assert(!/\uFFFD|\?{3,}/.test(page));
  const ids = [...page.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const match of page.matchAll(/aria-controls="([^"]+)"/g)) {
    assert(ids.includes(match[1]), match[1]);
  }
}
const templates = [...html.matchAll(/class="u3012_input_option"[^>]*>([^<]+（[a-z ]+）)<\/option>/gi)].map(m => m[1]);
assert.equal(templates.length, 12);
const states = [...html.matchAll(/id="u6_state(\d+)" class="panel_state"/g)];
const basicStates = [];
const order = ['活动模板', '活动名称', '活动标题', '活动 ID', '活动状态', '活动排序', '活动时间',
  '用户标签限制', 'VIP 等级限制', '参与活动 APP', '同设备参与限制', 'APP 类型限制'];
function verifyBlock(source, key) {
  const block = source.split('<div class="promo-fields">')[1].split(/\n\s*<\/div>/)[0];
  const rows = block.trim().split('\n');
  const labels = rows.map(row => row.match(/<span[^>]*>([^<]+)<\/span>/)[1]);
  if (key === '14') {
    const modes = rows[labels.indexOf('代理限制')];
    assert.match(modes, /value="unlimited" checked>不限.*value="exclude">排除渠道.*value="include">包含渠道/);
    assert.match(rows[labels.indexOf('限制渠道')], /hidden.*data-dc-open-picker="channels"/);
    assert(labels.indexOf('限制渠道') < labels.indexOf('用户标签限制'));
    assert.doesNotMatch(block, /总代 ID/);
  } else {
    assert.doesNotMatch(block, /代理限制|限制渠道|总代 ID/, key);
  }
  assert.deepEqual(labels.filter(name => order.includes(name)), order.filter(name => labels.includes(name)), key);
  for (const name of ['活动模板', ...order.slice(7)]) { assert(labels.includes(name), key + name); }
  const row = name => rows[labels.indexOf(name)];
  assert.equal((row('参与活动 APP').match(/type="checkbox"[^>]* checked/g) || []).length, 3, key);
  assert.match(row('同设备参与限制'), /role="switch"/);
  assert.doesNotMatch(row('同设备参与限制'), /\schecked[ >]|aria-checked="true"/);
  assert.match(row('APP 类型限制'), /<select[^>]*><option value=""[^>]*>不限制/);
  assert.doesNotMatch(row('APP 类型限制'), /multiple/);
  assert.match(row('用户标签限制'), /type="radio"[^>]* checked>[^<]*?(?:<span>)?不限/);
}
states.forEach((state, index) => {
  const panel = html.slice(state.index, states[index + 1]?.index);
  if (!panel.includes('promo-basic')) { return; }
  basicStates.push(Number(state[1]));
  verifyBlock(panel, state[1]);
});
assert.deepEqual(basicStates, [0, 3, 6, 8, 9, 10, 11, 12, 13, 14, 15]);
verifyBlock(join, 'Join us');
for (const page of [html, join]) {
  assert(page.includes('custom/css/activity-wager.css'));
  assert(page.includes('custom/js/activity-wager.js'));
  assert.doesNotMatch(page, /dcScopeTypes|dcAddedList|dcExcludedList|class="dc-scope"/);
}
assert.deepEqual([...html.matchAll(/data-wager-scope="([^"]+)"/g)].map(match => match[1]).sort(),
  ['ba', 'db', 'dc', 'fr', 'fra', 'pw', 'rg', 'rp', 'share', 'sp', 'wc']);
assert.deepEqual([...join.matchAll(/data-wager-scope="([^"]+)"/g)].map(match => match[1]), ['ju']);
const integrations = {
  'first-recharge-activity.js': ['fr'], '新增活动.js': ['share'], 'red-packet-activity.js': ['rp'],
  'recharge-gift-activity.js': ['rg', 'db'], 'weekly-card-activity.js': ['wc'], 'prize-wheel-activity.js': ['pw'],
  'flash-rebate-activity.js': ['fra'], 'special-offer-activity.js': ['sp'], 'bargain-activity.js': ['ba'],
  'daily-coins-activity.js': ['dc'], 'Joinus分享活动.js': ['ju']
};
for (const [file, keys] of Object.entries(integrations)) {
  const source = read('custom/js/' + file);
  for (const method of ['restore', 'read', 'error']) {
    assert(source.includes('ActivityWager.' + method + '('), file + ': ' + method);
  }
  assert(source.includes('wagerScope'), file + ': saved scope');
  for (const key of keys) { assert(new RegExp('[\\\'"]' + key + '[\\\'"]').test(source), file + ': ' + key); }
}
const nodes = {};
for (const match of html.matchAll(/\sid="([^"]+)"/g)) {
  nodes[match[1]] = { dataset: {}, value: '', setAttribute() {}, focus() {}, scrollIntoView() {} };
}
const document = {
  readyState: 'loading', addEventListener() {}, getElementById: id => nodes[id],
  querySelectorAll: () => [], querySelector: () => null
};
const window = { addEventListener() {}, location: { search: '?bargainId=old' }, localStorage: { getItem: () => JSON.stringify([
  { id: 'old', appTypes: ['native', 'pwa'], sameDeviceLimit: 3, enabled: false }
]) } };
vm.runInNewContext(read('custom/js/activity-vip.js'), { window, document });
for (const page of [html, join]) {
  assert(page.includes('custom/js/activity-vip.js'));
  const rows = page.split('\n').filter(line => line.includes('class="promo-vip-modes'));
  assert.equal(rows.length, page === html ? 12 : 1);
  for (const row of rows) {
    const prefix = row.match(/id="(\w+)VipAll"/)[1];
    assert.match(row, /value="all"[^>]* checked>不限/);
    assert.equal((row.match(/type="checkbox"/g) || []).length, 11);
    for (const match of row.matchAll(/id="([^"]+)"/g)) nodes[match[1]] = {};
    const vip = window.ActivityVip;
    vip.restore(prefix, { mode: 'vip', vipLevels: ['VIP0', 'VIP8', 'VIP10'] });
    assert.deepEqual(Array.from(vip.read(prefix).vipLevels), ['VIP0', 'VIP8', 'VIP10']);
    vip.restore(prefix, { mode: 'vip', vipLevels: [] });
    assert(vip.invalid(vip.read(prefix)));
    vip.restore(prefix);
    assert.equal(vip.read(prefix).mode, 'all');
  }
}
function load(file, expose) {
  const source = read('custom/js/' + file + '-activity.js');
  vm.runInNewContext(source.replace(/\}\)\(\);\s*$/, expose + '\n})();'), { window, document, URLSearchParams });
  return window.test;
}
const daily = load('daily-coins', `
  window.test = { selections, getOptions, openPicker, renderPickerOptions, closePicker };
`);
const originalStorage = window.localStorage;
const local = {};
window.localStorage = { getItem: key => local[key] || null };
// Exercise the real shared restore/read/render/error path with a minimal DOM.
function element() {
  return { dataset: {}, children: [], attributes: {}, value: '',
    appendChild(child) { this.children.push(child); return child; },
    replaceChildren() { this.children = []; },
    setAttribute(name, value) { this.attributes[name] = value; },
    removeAttribute(name) { delete this.attributes[name]; },
    querySelectorAll() { return []; }, focus() {}, scrollIntoView() {} };
}
document.createElement = element;
vm.runInNewContext(read('custom/js/activity-wager.js').replace(/\}\)\(window, document\);\s*$/,
  'window.wagerTest = { editors, changeTypes };\n})(window, document);'), { window, document });
const wager = window.ActivityWager;
function mockEditor(key) {
  const error = element(), typeRow = element();
  const choices = ['all', 'slots', 'casual', 'poker', 'fish', 'live', 'sports', 'lottery', 'blockchain']
    .map(value => Object.assign(element(), { value, type: 'checkbox' }));
  const rows = {};
  for (const field of ['added', 'excluded']) {
    const row = element(), picker = element(), chips = element();
    row.querySelector = selector => selector === 'button' ? picker : chips;
    rows[field] = { row, picker, chips };
  }
  typeRow.lastElementChild = element();
  const panel = element();
  panel.querySelector = selector => {
    if (selector === '.aw-error') { return error; }
    if (selector === '.aw-types') { return typeRow; }
    const match = selector.match(/^\[data-aw-(row|pick)="(\w+)"\]$/);
    if (selector === '[data-aw-choice]') { return choices[0]; }
    return match && rows[match[2]] ? rows[match[2]][match[1] === 'row' ? 'row' : 'picker'] : null;
  };
  panel.querySelectorAll = selector => selector === '[data-aw-choice]' ? choices :
    selector === '[aria-invalid]' ? [choices[0], ...Object.values(rows).map(row => row.picker)] : [];
  const editor = { panel, note: element() };
  window.wagerTest.editors.set(key, editor);
  wager.restore(key, null, null, false);
  return { editor, error, typeRow, rows, choices };
}
const ui = mockEditor('dc');
mockEditor('wc');
mockEditor('ba');
const plain = value => JSON.parse(JSON.stringify(value));
function restoreScope(scope) { wager.restore('dc', { wagerScope: scope }, null, false); }
assert.equal(wager.read('dc').mode, 'all');
assert.equal(wager.error('dc'), '');
assert.equal(wager.describe(wager.read('dc')), '全部游戏');
assert(ui.choices.every(box => box.checked));
assert(ui.rows.added.picker.disabled && !ui.rows.excluded.picker.disabled);
wager.restore('dc', { selections: { wagerGames: ['slots'], additionalGames: ['60096'], excludedGames: ['wg_3029'] } }, null, false);
const migrated = wager.read('dc');
assert.deepEqual(plain(migrated), { mode: 'types', types: ['slots'], games: [], added: ['60096'], excluded: ['wg_3029'] });
assert.equal(wager.error('dc'), '');
assert.match(wager.describe(migrated), /电子.*附加：Crash Touchdown.*排除：Mahjong Ways/);
assert.match(ui.rows.added.chips.children[0].textContent, /Crash Touchdown/);
assert.match(ui.rows.excluded.chips.children[0].textContent, /Mahjong Ways/);
assert(ui.choices[0].indeterminate && !ui.choices[0].checked);
assert(!ui.rows.added.picker.disabled && !ui.rows.excluded.picker.disabled);
const onlyAdded = window.wagerTest.changeTypes(migrated, []);
assert.deepEqual(plain(onlyAdded), { mode: 'games', types: [], games: ['60096'], added: [], excluded: [] });
restoreScope(onlyAdded);
assert(ui.choices.every(box => !box.checked && !box.indeterminate));
assert(!ui.rows.added.picker.disabled && ui.rows.excluded.picker.disabled);
assert.match(ui.rows.added.chips.children[0].textContent, /Crash Touchdown/);
assert.deepEqual(plain(window.wagerTest.changeTypes(onlyAdded, ['slots'])).added, ['60096']);
assert.deepEqual(plain(window.wagerTest.changeTypes(onlyAdded, ['blockchain'])).added, []);
wager.restore('dc', { wagerScope: { mode: 'games', games: ['60096'] }, selections: { wagerGames: ['slots'] } }, ['live'], true);
assert.deepEqual(plain(wager.read('dc')), { mode: 'games', types: [], games: ['60096'], added: [], excluded: [] });
assert.equal(wager.error('dc'), '');
assert.equal(ui.editor.locked, true);
assert(ui.choices.every(choice => choice.disabled));
assert(ui.rows.added.picker.disabled && ui.rows.excluded.picker.disabled);
assert.match(ui.rows.added.chips.children[0].textContent, /Crash Touchdown/);
assert.match(wager.describe(wager.read('dc')), /仅计入：Crash Touchdown/);
wager.restore('dc', { selections: { additionalGames: ['60096'] } }, null, false);
assert.equal(wager.read('dc').mode, 'games');
restoreScope({ mode: 'types', types: [], added: ['60096'] });
assert.deepEqual(plain(wager.read('dc')), plain(onlyAdded), 'old drafts with no types only count their added games');
wager.restore('dc', null, ['slot-games', '真人'], false);
assert.deepEqual(Array.from(wager.read('dc').types), ['slots', 'live']);
for (const [scope, pattern] of [
  [{ mode: 'missing' }, /重新选择/],
  [{ mode: 'types', types: [] }, /请选择游戏类型或附加打码游戏/],
  [{ mode: 'types', types: ['missing'] }, /类型已不可用/],
  [{ mode: 'games', games: [] }, /请选择游戏类型或附加打码游戏/],
  [{ mode: 'types', types: ['slots'], added: ['slots'] }, /旧游戏类型/],
  [{ mode: 'types', types: ['slots'], added: ['60096'], excluded: ['60096'] }, /不能同时/],
  [{ mode: 'types', types: ['slots'], added: ['wg_3029'] }, /已被所选类型覆盖/],
  [{ mode: 'types', types: ['slots'], excluded: ['60096'] }, /范围外/],
  [{ mode: 'all', excluded: wager.catalog.map(game => game.id) }, /没有可计入/]
]) {
  restoreScope(scope);
  assert.match(wager.error('dc'), pattern);
  assert.equal(wager.control('dc').attributes['aria-invalid'], 'true');
}
restoreScope({ mode: 'games', games: ['wg_3029'] });
local['business.subgames.config.v1'] = JSON.stringify([{ id: 'wg_3029', vendor: 'WG', supplier: 'HG-USD', enabled: false }]);
assert.match(wager.error('dc'), /不可用/);
delete local['business.subgames.config.v1'];
restoreScope({ mode: 'types', types: [] });
wager.setExempt('dc', true);
assert.equal(wager.error('dc'), '');
assert.equal(ui.editor.panel.hidden, true);
wager.setExempt('dc', false);
assert.match(wager.error('dc'), /请选择游戏类型或附加打码游戏/);
wager.restore('dc', null, null, false);
assert.equal(wager.read('dc').mode, 'all');
assert.equal(wager.error('dc'), '');
local['business.channel-management.v1'] = JSON.stringify({ channels: [{ id: 'CH9', name: '渠道九' }, { id: 'CH8', name: '渠道八', status: 'disabled' }] });
assert.deepEqual(Array.from(daily.getOptions('channels'), item => item[0]), ['CH9']);
window.MemberTagStore = { getTags: () => [{ id: 'T1', name: '保留标签' }, { id: 'T2', name: '禁用标签', enabled: false }] };
assert.deepEqual(Array.from(daily.getOptions('tags'), item => item[0]), ['T1']);
daily.selections.tags = ['T1'];
daily.openPicker({ getAttribute: () => 'tags', focus() {} });
nodes.dcPickerSearch.value = 'T1';
daily.renderPickerOptions();
assert.match(nodes.dcPickerOptions.innerHTML, /value="T1" checked/);
daily.closePicker();
assert.deepEqual(daily.selections.tags, ['T1']);
assert.deepEqual(Object.keys(daily.selections).sort(), ['channels', 'tags']);
window.localStorage = originalStorage;
const week = load('weekly-card', `
  form = { elements: { namedItem: name => byId(name) }, querySelector: () => null };
  addDialog = byId('wcAddDialog');
  ['tags'].forEach(kind => { pickers[kind] = { row: {}, close() {} }; });
  window.test = { syncLimits, syncLongTerm, validate, pickers };
`);
nodes.wcTagMode = { value: 'exclude' };
nodes.weeklyCardName.value = 'Weekly Card';
week.syncLimits();
assert.equal(week.pickers.tags.row.hidden, false);
assert.equal(nodes.wcDeviceField.hidden, true);
week.validate();
assert.match(nodes.weeklyCardError.textContent, /标签/);
nodes.wcTagMode.value = 'unlimited';
nodes.wcDeviceEnabled.checked = true;
week.syncLimits();
assert.equal(nodes.wcDeviceLimit.disabled, false);
week.validate();
assert.match(nodes.weeklyCardError.textContent, /参与活动 APP/);
nodes.weeklyCardEndTime.value = '2027-01-01T00:00';
nodes.weeklyCardLongTerm.checked = true;
week.syncLongTerm();
assert(nodes.weeklyCardEndTime.disabled);
nodes.weeklyCardLongTerm.checked = false;
week.syncLongTerm();
assert.equal(nodes.weeklyCardEndTime.value, '2027-01-01T00:00');
document.createElement = () => ({});
nodes.bargainAppType.appendChild = () => {};
const cash = load('bargain', `
  initLocalizedContent = function () {};
  window.test = { loadActivity, selectedAppTypes, validateRecord, normalizeRecord };
`);
assert(cash.loadActivity());
assert.equal(nodes.bargainDeviceEnabled.checked, true);
assert.equal(nodes.bargainSameDeviceLimit.value, '3');
assert.deepEqual(Array.from(cash.selectedAppTypes()), ['native', 'pwa']);
nodes.bargainAppType.value = 'fast';
assert.deepEqual(Array.from(cash.selectedAppTypes()), ['fast']);
const record = cash.normalizeRecord({ name: 'Free Cash', title: 'Free Cash', sort: 0, startTime: '2026-12-01', longTerm: true });
assert.match(cash.validateRecord(record), /参与端/);
record.participationApps = ['PC'];
record.sameDeviceLimit = '0';
assert.match(cash.validateRecord(record), /正整数/);
console.log('PASS: templates and Join us integration, type selection, legacy migration, added/excluded and invalid games, audience defaults, weekly limits and time, Free Cash legacy restrictions.');
