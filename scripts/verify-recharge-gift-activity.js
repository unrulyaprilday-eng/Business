/* Targeted static/VM checks. No server, browser or external packages required. */
const fs = require('fs');
const vm = require('vm');
const assert = require('assert/strict');
const page = String.fromCodePoint(0x65b0, 0x589e, 0x6d3b, 0x52a8);
const list = String.fromCodePoint(0x4f18, 0x60e0, 0x6d3b, 0x52a8, 0x5217, 0x8868);
const html = fs.readFileSync(page + '.html', 'utf8');
const source = fs.readFileSync('custom/js/recharge-gift-activity.js', 'utf8');
const core = fs.readFileSync('custom/js/' + page + '.js', 'utf8');
const listSource = fs.readFileSync('custom/js/' + list + '.js', 'utf8');
const css = fs.readFileSync('custom/css/recharge-gift-activity.css', 'utf8');
const key = 'promoRechargeGiftActivities';

// Validate actual tag nesting, especially the extra state in the Axure panel.
const stack = [];
const ids = new Map();
for (const match of html.matchAll(/<!--[\s\S]*?-->|<\/?([a-z][a-z0-9]*)\b[^>]*>/gi)) {
  if (!match[1]) continue;
  const tag = match[1].toLowerCase();
  if (match[0].startsWith('</')) {
    const index = stack.map(item => item.tag).lastIndexOf(tag);
    if (index >= 0) stack.length = index;
    continue;
  }
  const idMatch = match[0].match(/\bid="([^"]+)"/);
  const entry = { tag, id: idMatch && idMatch[1], parent: stack[stack.length - 1] };
  if (entry.id) { assert(!ids.has(entry.id), 'duplicate id: ' + entry.id); ids.set(entry.id, entry); }
  if (!/^(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/.test(tag) && !match[0].endsWith('/>')) stack.push(entry);
}
assert.equal(ids.get('u6_state8').parent.id, 'u6');
const panelStates = [...ids.values()].filter(item => item.parent && item.parent.id === 'u6' && /^u6_state\d+$/.test(item.id));
assert(panelStates.length >= 9, 'recharge gift state must exist alongside the original templates');
assert.deepEqual(panelStates.map(item => item.id), panelStates.map((_, index) => 'u6_state' + index), 'template state indices must stay contiguous');
for (const match of source.matchAll(/byId\('([^']+)'\)/g)) assert(ids.has(match[1]), 'missing form control: ' + match[1]);
assert(!/\?{3,}|\ufffd/.test(html + source + css + listSource), 'invalid text encoding');
assert(css.includes('appearance: none') && css.includes('[hidden]'), 'scoped controls/hidden styles');
assert(html.includes('custom/js/recharge-gift-activity.js') && html.includes('custom/css/recharge-gift-activity.css'));
assert(core.includes('"累计充值送金": 8'));
const panel = html.slice(html.indexOf('id="u6_state8"'), html.indexOf('id="u6_state9"'));
assert.deepEqual([...panel.matchAll(/<h3>([^<]+)<\/h3>/g)].map(m => m[1]), ['基本配置', '活动配置', '奖金配置', '活动说明']);
assert(!/Banner|rechargeGiftWager|单笔充值|存钱罐/i.test(panel));
assert.equal((panel.match(/rg-deposit-amount/g) || []).length, 7);
assert.equal((panel.match(/rg-gift-amount/g) || []).length, 7);
assert.equal((panel.match(/rg-multiple/g) || []).length, 7);
assert.equal((panel.match(/rg-percent/g) || []).length, 7);
assert(!panel.includes('rg-vip-end'));
assert(html.includes('value="累计充值送金">累充送金（Deposit Bonus）</option>'));

function control(value = '') {
  return { value, hidden: false, disabled: false, checked: false, textContent: '', attributes: {},
    setAttribute(name, next) { this.attributes[name] = next; }, getAttribute(name) { return this.attributes[name]; },
    focus() {}, scrollIntoView() {}, showModal() { this.open = true; } };
}
function amountTier(deposit = '', gift = '', multiple = '') {
  const controls = { '.rg-deposit-amount': control(deposit), '.rg-gift-amount': control(gift), '.rg-multiple': control(multiple), '.rg-percent': control() };
  return { querySelector(selector) { return controls[selector]; } };
}
function formHarness(search = '', initial = []) {
  const nodes = {};
  for (const id of ids.keys()) if (/^(rechargeGift|rg)/.test(id)) nodes[id] = control();
  const groups = {};
  for (const match of panel.matchAll(/<input[^>]*name="([^"]+)" value="([^"]+)"([^>]*)>/g)) {
    (groups[match[1]] ||= []).push(Object.assign(control(match[2]), { checked: match[3].includes('checked') }));
  }
  let raw = JSON.stringify(initial);
  let failWrite = false;
  const window = { location: { search, href: '' }, ActivityAppTypes: { isValid() { return true; } },
    localStorage: { getItem(name) { return name === key ? raw : null; }, setItem(name, next) {
      assert.equal(name, key); if (failWrite) throw new Error('quota'); raw = next;
    } } };
  nodes.rechargeGiftName.value = 'Test recharge';
  nodes.rechargeGiftTitle.value = 'Test title';
  nodes.rechargeGiftStart.value = '2026-10-23T00:00';
  nodes.rechargeGiftEnd.value = '2026-12-31T23:59';
  nodes.rechargeGiftEnd.previousElementSibling = control();
  nodes.rgDuration.value = '48';
  nodes.rgPeriod.value = '周';
  nodes.rechargeGiftError.hidden = true;
  nodes.rechargeGiftForm.reportValidity = () => true;
  nodes.rechargeGiftAmountTiers.rows = Array.from({ length: 7 }, (_, i) =>
    initial.length ? amountTier() : amountTier((i + 1) * 100, (i + 1) * 5, String(i + 0.125)));
  function find(selector) {
    const inputs = groups[selector.match(/name="([^"]+)"/)[1]];
    return selector.endsWith(':checked') ? inputs.filter(input => input.checked) : inputs;
  }
  const document = { readyState: 'loading', addEventListener() {}, getElementById(id) { return nodes[id]; },
    querySelector(selector) { return find(selector)[0]; }, querySelectorAll: find,
    createElement() { return { innerHTML: '', content: { textContent: '' } }; } };
  const marker = "  if (document.readyState === 'loading')";
  const api = 'window.testApi = {save, getRecords, syncForm, loadRecord, selection, setSelected, confirm() { onConfirm(); }};';
  vm.runInNewContext(source.replace(marker, api + '\n' + marker), { document, window, URLSearchParams });
  window.testApi.syncForm();
  return { api: window.testApi, nodes, window, groups, records() { return JSON.parse(raw); },
    setRaw(next) { raw = next; }, failWrite() { failWrite = true; },
    save() { window.testApi.save({ preventDefault() {} }); },
    load() { window.testApi.loadRecord(); window.testApi.syncForm(); } };
}
const create = formHarness();
assert(create.nodes.rechargeGiftAmountTiers.rows.every(row => row.querySelector('.rg-percent').disabled));
create.nodes.rgLongTerm.checked = true;
create.nodes.rgIntro.value = 'Short intro';
create.nodes.rechargeGiftDescription.value = 'Detailed text';
create.api.setSelected('rechargeGiftAgent', 'includeChannel');
create.api.selection.Channels.push('CH1001');
create.api.syncForm();
assert(create.nodes.rechargeGiftEnd.disabled);
create.save();
assert(create.nodes.rgModal.open && !create.records().length, 'confirmation must precede writes');
create.api.confirm();
const record = create.records()[0];
assert.equal(record.endTime, '');
assert.equal(record.durationHours, '48');
assert.equal(record.period, '周');
assert.equal(record.depositMode, 'cumulative');
assert.equal(record.rewardMode, 'amount');
assert.deepEqual(record.participationApps, ['ios', 'android', 'pc']);
assert.equal(record.amountTiers[6].wagerMultiple, '6.125');
assert.equal(record.amountTiers[0].wagerMultiple, '0.125');
assert(!('wagerMultiple' in record || 'banner' in record));
assert(create.window.location.href.startsWith(list + '.html'));
const editQuery = '?rechargeGiftId=' + record.id;
const edit = formHarness(editQuery, [record]);
edit.load();
assert.equal(edit.nodes.rgIntro.value, 'Short intro');
assert.equal(edit.nodes.rechargeGiftDescription.value, 'Detailed text');
assert(!edit.nodes.rgChannelsField.hidden);
assert.equal(edit.api.selection.Channels[0], 'CH1001');
edit.api.setSelected('rechargeGiftRewardMode', 'ratio');
edit.api.syncForm();
const sharedRows = edit.nodes.rechargeGiftAmountTiers.rows;
assert.equal(edit.nodes.rgRewardHeading.textContent, '赠金比例（%）');
edit.save();
assert(!edit.nodes.rgModal.open, 'fixed amounts cannot satisfy missing percentages');
sharedRows.forEach((row, i) => {
  assert(row.querySelector('.rg-gift-amount').disabled && !row.querySelector('.rg-percent').hidden);
  row.querySelector('.rg-percent').value = String(i + 1.5);
});
sharedRows[1].querySelector('.rg-deposit-amount').value = 100;
edit.save();
assert(!edit.nodes.rgModal.open, 'duplicate thresholds must be rejected in ratio mode');
sharedRows[1].querySelector('.rg-deposit-amount').value = 250;
edit.api.setSelected('rechargeGiftRewardMode', 'amount');
edit.api.syncForm();
assert.equal(sharedRows[1].querySelector('.rg-gift-amount').value, 10);
assert.equal(sharedRows[1].querySelector('.rg-deposit-amount').value, 250);
edit.api.setSelected('rechargeGiftRewardMode', 'ratio');
edit.api.syncForm();
edit.api.setSelected('rechargeGiftStatus', 'disabled');
edit.save();
edit.api.confirm();
assert.equal(edit.records().length, 1);
assert.equal(edit.records()[0].enabled, false);
assert.equal(edit.records()[0].rewardMode, 'ratio');
const ratioRecord = edit.records()[0];
assert(!('tiers' in ratioRecord));
assert.deepEqual(ratioRecord.amountTiers[1], { depositAmount: 250, giftAmount: 10, percent: 2.5, wagerMultiple: '1.125' });
const ratioView = formHarness(editQuery + '&mode=view', [ratioRecord]);
ratioView.load();
assert.equal(ratioView.nodes.rechargeGiftAmountTiers.rows[6].querySelector('.rg-percent').value, 7.5);
assert(ratioView.nodes.rechargeGiftAmountSection.disabled);
const oldRatio = formHarness(editQuery, [{ ...record, rewardMode: 'ratio', tiers: [{ endVip: 15, percent: 6 }] }]);
oldRatio.load();
assert(oldRatio.nodes.rgLegacyValues.textContent.includes('6%'));
assert.equal(oldRatio.nodes.rechargeGiftAmountTiers.rows[0].querySelector('.rg-percent').value, '');
const legacy = formHarness(editQuery, [{ ...record, wagerMultiple: '3', amountTiers: [{ depositAmount: 100, giftAmount: 10 }] }]);
legacy.load();
assert.equal(legacy.nodes.rechargeGiftAmountTiers.rows[0].querySelector('.rg-multiple').value, '3');
assert.equal(legacy.nodes.rechargeGiftAmountTiers.rows[1].querySelector('.rg-multiple').value, '');
const view = formHarness(editQuery + '&mode=view', [record]);
view.load(); view.save();
assert(view.nodes.rechargeGiftAmountSection.disabled && !view.nodes.rgModal.open);
for (const invalid of ['time', 'duration', 'members', 'channel', 'tag', 'apps', 'duplicate', 'incomplete', 'quota']) {
  const state = formHarness();
  if (invalid === 'time') state.nodes.rechargeGiftEnd.value = state.nodes.rechargeGiftStart.value;
  if (invalid === 'duration') state.nodes.rgDuration.value = '0';
  if (invalid === 'members') state.api.selection.Members = [];
  if (invalid === 'channel') state.api.setSelected('rechargeGiftAgent', 'excludeChannel');
  if (invalid === 'tag') state.api.setSelected('rechargeGiftTag', 'include');
  if (invalid === 'apps') state.groups.rgApp.forEach(input => { input.checked = false; });
  if (invalid === 'duplicate') state.nodes.rechargeGiftAmountTiers.rows[1] = amountTier(100, 10);
  if (invalid === 'incomplete') state.nodes.rechargeGiftAmountTiers.rows[1] = amountTier(200);
  state.save();
  if (invalid === 'quota') { state.failWrite(); state.api.confirm(); }
  assert.equal(state.records().length, 0, invalid);
  assert.equal(state.window.location.href, '');
  assert(!state.nodes.rechargeGiftError.hidden, invalid);
}
const malformed = formHarness();
malformed.setRaw('{}');
assert.throws(() => malformed.api.getRecords());

// Exercise list seeding and rendering independently of other templates' demo rows.
function render(initial) {
  let raw = initial;
  const rows = [];
  const body = { rows, querySelectorAll() { return []; }, insertBefore(row) { rows.unshift(row); } };
  const document = { addEventListener() {}, getElementById() { return body; }, querySelector() {}, querySelectorAll() { return []; },
    createElement() { return { cells: [], attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; } }; } };
  const window = { localStorage: { getItem() { return raw; }, setItem(name, next) { assert.equal(name, key); raw = next; } } };
  vm.runInNewContext(listSource.replace('  function renderRechargeGiftRows(', '  window.render = renderRechargeGiftRows; function renderRechargeGiftRows('), { document, window });
  window.render();
  return { rows, stored: JSON.parse(raw) };
}
const seeded = render(null);
assert.equal(seeded.stored[0].amountTiers.length, 7);
assert.equal(render('[]').rows.length, 0, 'deleted demo must stay deleted');
const saved = render(JSON.stringify([record]));
assert(saved.rows[0].innerHTML.includes('累计充值送金'));
assert(saved.rows[0].innerHTML.includes('长期有效'));
assert(saved.rows[0].innerHTML.includes('6.125 倍'));
assert.equal(saved.rows[0].attrs['data-recharge-gift-id'], record.id);
assert(render(JSON.stringify([ratioRecord])).rows[0].innerHTML.includes('1.125 倍'));
console.log('PASS: UTF-8, seven shared deposit tiers, reward modes, audience, duration, confirmation, save/edit/view, migration and list.');
