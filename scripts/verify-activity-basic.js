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
const nodes = {};
for (const match of html.matchAll(/\sid="([^"]+)"/g)) {
  nodes[match[1]] = { dataset: {}, value: '', setAttribute() {}, focus() {}, scrollIntoView() {} };
}
const document = {
  readyState: 'loading', addEventListener() {}, getElementById: id => nodes[id],
  querySelectorAll: () => [], querySelector: () => null
};
const window = { location: { search: '?bargainId=old' }, localStorage: { getItem: () => JSON.stringify([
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
  window.test = { selections, syncScope, getOptions, openPicker, renderPickerOptions, closePicker };
`);
const originalStorage = window.localStorage;
const local = {};
window.localStorage = { getItem: key => local[key] || null };
daily.selections.wagerGames = ['slots'];
daily.selections.additionalGames = ['60096'];
daily.selections.excludedGames = ['wg_3029'];
assert.equal(daily.syncScope(), '');
assert.match(nodes.dcScopeTypes.textContent, /电子/);
assert.match(nodes.dcAddedList.innerHTML, /Crash Touchdown/);
assert.match(nodes.dcExcludedList.innerHTML, /Mahjong Ways/);
daily.openPicker({ getAttribute: () => 'additionalGames', focus() {} });
nodes.dcPickerSearch.value = 'WG_3029';
daily.renderPickerOptions();
assert.match(nodes.dcPickerOptions.innerHTML, /value="wg_3029" disabled.*已排除/);
assert.doesNotMatch(nodes.dcPickerOptions.innerHTML, /Crash Touchdown/);
daily.closePicker();
assert.deepEqual(daily.selections.additionalGames, ['60096']);
daily.selections.additionalGames = ['slots'];
assert.match(daily.syncScope(), /旧游戏类型/);
daily.selections.additionalGames = ['wg_3029'];
assert.match(daily.syncScope(), /不能同时/);
daily.selections.additionalGames = [];
local['business.subgames.config.v1'] = JSON.stringify([{ id: 'wg_3029', vendor: 'WG', supplier: 'HG-USD', enabled: false }]);
assert.match(daily.syncScope(), /不可用/);
local['business.channel-management.v1'] = JSON.stringify({ channels: [{ id: 'CH9', name: '渠道九' }, { id: 'CH8', name: '渠道八', status: 'disabled' }] });
assert.deepEqual(Array.from(daily.getOptions('channels'), item => item[0]), ['CH9']);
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
console.log('PASS: English templates, Join us, field order, audience defaults, weekly limits and time, Free Cash legacy restrictions.');
