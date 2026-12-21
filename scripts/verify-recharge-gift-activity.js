/* Targeted static/VM checks. No server, browser or external packages required. */
const fs = require('fs');
const vm = require('vm');
const assert = require('assert/strict');
const page = String.fromCodePoint(0x65b0, 0x589e, 0x6d3b, 0x52a8);
const list = String.fromCodePoint(0x4f18, 0x60e0, 0x6d3b, 0x52a8, 0x5217, 0x8868);
const html = fs.readFileSync(page + '.html', 'utf8');
const source = fs.readFileSync('custom/js/recharge-gift-activity.js', 'utf8');
const shared = fs.readFileSync('custom/js/recharge-activity-data.js', 'utf8');
const wagerSource = fs.readFileSync('custom/js/activity-wager.js', 'utf8');
const bonusSource = fs.readFileSync('custom/js/deposit-bonus-activity.js', 'utf8');
const core = fs.readFileSync('custom/js/' + page + '.js', 'utf8');
const listSource = fs.readFileSync('custom/js/' + list + '.js', 'utf8');
const css = fs.readFileSync('custom/css/recharge-gift-activity.css', 'utf8');
const key = 'promoRechargeGiftActivities';
const allWager = { mode: 'all', types: [], games: [], added: [], excluded: [] };
const typeWager = { mode: 'types', types: ['slots', 'sports'], games: [], added: ['60096'], excluded: ['wg_3025'] };
const gameWager = { mode: 'games', types: [], games: ['60096', 'wg_3025'], added: [], excluded: [] };
const copy = value => JSON.parse(JSON.stringify(value));
const wagerHelpers = { addEventListener() {}, localStorage: { getItem: () => null } };
vm.runInNewContext(wagerSource, { window: wagerHelpers, document: {} });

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
assert(html.includes('custom/js/activity-wager.js'));
assert(html.indexOf('custom/js/activity-wager.js') < html.indexOf('custom/js/recharge-gift-activity.js'));
for (const prefix of ['rg', 'db']) assert(html.includes('data-wager-scope="' + prefix + '"'));
assert(!ids.has('rechargeGiftGameType') && !ids.has('depositBonusGameType'));
assert(source.includes("window.ActivityWager.restore(bonus ? 'db' : 'rg', original"));
assert(listSource.includes('window.ActivityWager.fromRecord(record, legacy)') && listSource.includes('window.ActivityWager.describe(scope)'));
assert(core.includes('"每日累充": 8'));
const panel = html.slice(html.indexOf('id="u6_state8"'), html.indexOf('id="u6_state9"'));
assert.deepEqual([...panel.matchAll(/<h3>([^<]+)<\/h3>/g)].map(m => m[1]), ['基本配置', '活动配置', '奖金配置', '活动说明']);
assert(!/Banner|rechargeGiftWager|单笔充值|存钱罐/i.test(panel));
assert.equal((panel.match(/rg-deposit-amount/g) || []).length, 7);
assert.equal((panel.match(/rg-gift-amount/g) || []).length, 7);
assert.equal((panel.match(/rg-multiple/g) || []).length, 7);
assert(!/rg-percent|rg-gift-cap|rechargeGiftRewardMode|rgPeriod/.test(panel));
assert.deepEqual([...panel.matchAll(/data-rg-locale="(.*?)"/g)].map(m => m[1]), ['en', 'pt', 'es']);
assert(panel.includes('contenteditable="true"') && panel.includes('rgImagePreview'));
assert(core.includes('"笔笔送": 15') && ids.get('u6_state15').parent.id === 'u6');
assert(html.includes('value="笔笔送">笔笔送（Deposit Bonus）</option>'));
for (const match of bonusSource.matchAll(/node\('([^']+)'\)/g)) assert(ids.has(match[1]), match[1]);
assert(!/\?{3,}|\ufffd/.test(shared + bonusSource));
assert(panel.includes('每日重置'));
assert(!panel.includes('rg-vip-end'));
assert(html.includes('value="每日累充">每日累充（Daily Recharge）</option>'));

function control(value = '') {
  return { value, hidden: false, disabled: false, checked: false, textContent: '', attributes: {},
    setAttribute(name, next) { this.attributes[name] = next; }, getAttribute(name) { return this.attributes[name]; },
    focus() {}, scrollIntoView() {}, showModal() { this.open = true; } };
}
function amountTier(deposit = '', gift = '', multiple = '') {
  const controls = { '.rg-deposit-amount': control(deposit), '.rg-gift-amount': control(gift), '.rg-multiple': control(multiple) };
  return { querySelector(selector) { return controls[selector]; } };
}
function formHarness(search = '', initial = [], paymentRules) {
  const nodes = {};
  for (const id of ids.keys()) if (/^(rechargeGift|rg|depositBonus|db)/.test(id)) nodes[id] = control();
  const groups = {};
  const current = paymentRules ? html.slice(html.indexOf('id="u6_state15"'), html.indexOf('id="dbEditor"')) : panel;
  for (const match of current.matchAll(/<input[^>]*name="([^"]+)" value="([^"]+)"([^>]*)>/g)) {
    (groups[match[1]] ||= []).push(Object.assign(control(match[2]), { checked: match[3].includes('checked') }));
  }
  let raw = JSON.stringify(initial);
  let failWrite = false;
  const window = { location: { search, href: '' }, ActivityAppTypes: { isValid() { return true; } },
    localStorage: { getItem(name) { return name === key ? raw : null; }, setItem(name, next) {
      assert.equal(name, key); if (failWrite) throw new Error('quota'); raw = next;
    } } };
  const wagerState = {};
  window.ActivityWager = {
    restore(prefix, record, legacy, readOnly) {
      wagerState[prefix] = { scope: copy(wagerHelpers.ActivityWager.fromRecord(record, legacy)), readOnly: !!readOnly };
    },
    read(prefix) { assert(wagerState[prefix], 'scope must be restored before read'); return copy(wagerState[prefix].scope); },
    error(prefix) { return wagerHelpers.ActivityWager.validate(wagerState[prefix].scope); },
    control(prefix) { assert(wagerState[prefix]); return control(); }
  };
  nodes.rechargeGiftName.value = 'Test recharge';
  nodes.rechargeGiftTitle.value = 'Test title';
  nodes.rechargeGiftStart.value = '2026-10-23T00:00';
  nodes.rechargeGiftEnd.value = '2026-12-31T23:59';
  nodes.rechargeGiftEnd.previousElementSibling = control();
  nodes.rechargeGiftError.hidden = true;
  nodes.rgIntro.value = 'Short intro';
  nodes.rechargeGiftDescription.innerText = 'Detailed text';
  nodes.rechargeGiftDescription.innerHTML = '<b>Detailed text</b>';
  nodes.rechargeGiftForm.reportValidity = () => true;
  if (paymentRules) {
    nodes.depositBonusName.value = 'Per payment';
    nodes.depositBonusTitle.value = 'Bonus';
    nodes.dbIntro.value = 'Short intro';
    nodes.depositBonusDescription.innerText = 'Detailed text';
    nodes.depositBonusDescription.innerHTML = '<b>Detailed text</b>';
    nodes.depositBonusStart.value = nodes.rechargeGiftStart.value;
    nodes.depositBonusEnd.value = nodes.rechargeGiftEnd.value;
    nodes.depositBonusEnd.previousElementSibling = control();
    nodes.depositBonusForm.reportValidity = () => true;
    window.rules = paymentRules;
  }
  nodes.rechargeGiftAmountTiers.rows = Array.from({ length: 7 }, (_, i) =>
    initial.length ? amountTier() : amountTier((i + 1) * 100, (i + 1) * 5, String(i + 0.125)));
  function find(selector) {
    const inputs = groups[selector.match(/name="([^"]+)"/)[1]];
    return selector.endsWith(':checked') ? inputs.filter(input => input.checked) : inputs;
  }
  const document = { readyState: 'loading', addEventListener() {}, getElementById(id) { return nodes[id]; },
    querySelector(selector) { return find(selector)[0]; }, querySelectorAll: find,
    createElement() { return { innerHTML: '', content: { textContent: '', querySelectorAll() { return []; } } }; } };
  vm.runInNewContext(fs.readFileSync('custom/js/activity-vip.js', 'utf8'), { window, document });
  const marker = "  return ready;";
  const api = 'if (bonus) payments = {rules: () => window.rules, validate: () => ""}; function restoreWager() { window.ActivityWager.restore(bonus ? "db" : "rg", original, original && original.turnoverGameType, readOnly || storageFailed); } restoreWager(); window.testApi = {save, getRecords, syncForm, loadRecord() { loadRecord(); restoreWager(); }, selection, setSelected, confirm() { onConfirm(); }};';
  vm.runInNewContext(shared + source.replace(marker, api + '\n' + marker).replace('  function init() {', '  createEditor(!!window.rules); function init() {'), { document, window, URLSearchParams });
  window.testApi.syncForm();
  return { api: window.testApi, nodes, window, groups, wagerState, records() { return JSON.parse(raw); },
    setRaw(next) { raw = next; }, failWrite() { failWrite = true; },
    save() { window.testApi.save({ preventDefault() {} }); },
    load() { window.testApi.loadRecord(); window.testApi.syncForm(); } };
}
const create = formHarness();
assert.deepEqual(create.window.ActivityWager.read('rg'), allWager);
create.window.ActivityWager.restore('rg', { wagerScope: typeWager }, null, false);
create.nodes.rgVipOnly.checked = true;
create.nodes.rgVip3.checked = create.nodes.rgVip8.checked = true;
create.api.setSelected('rechargeGiftTag', 'exclude');
create.api.selection.Tags.push('risk');
create.nodes.rgLongTerm.checked = true;
create.api.syncForm();
assert(create.nodes.rechargeGiftEnd.disabled);
create.save();
assert(create.nodes.rgModal.open && !create.records().length, 'confirmation must precede writes');
create.api.confirm();
const record = create.records()[0];
assert.deepEqual(record.wagerScope, typeWager);
assert(!('turnoverGameType' in record));
assert.deepEqual(record.participation, { mode: 'vip', vipLevels: ['VIP3', 'VIP8'] });
assert.deepEqual(record.userTagRestriction, { mode: 'exclude', tags: ['risk'] });
assert(!('members' in record));
assert.equal(record.endTime, '');
assert(!('durationHours' in record));
assert.equal(record.descriptionHtml, '<b>Detailed text</b>');
assert.equal(record.period, '日');
assert.equal(record.resetCycle, 'daily');
assert.equal(record.depositMode, 'cumulative');
assert.equal(record.rewardMode, 'amount');
assert.deepEqual(record.participationApps, ['ios', 'android', 'pc']);
assert.equal(record.amountTiers[6].wagerMultiple, '6.125');
assert.equal(record.amountTiers[0].wagerMultiple, '0.125');
assert(!('wagerMultiple' in record || 'banner' in record));
assert(create.window.location.href.startsWith(list + '.html'));
const editQuery = '?rechargeGiftId=' + record.id;
const edit = formHarness(editQuery, [{ ...record, durationHours: '72' }]);
edit.nodes.rechargeGiftDescription.innerHTML = '';
edit.load();
assert.deepEqual(edit.window.ActivityWager.read('rg'), typeWager);
edit.window.ActivityWager.restore('rg', { wagerScope: gameWager }, null, false);
assert(edit.nodes.rgVipOnly.checked && edit.nodes.rgVip3.checked && edit.nodes.rgVip8.checked);
const legacyDaily = formHarness(editQuery, [{ ...record, participation: undefined, members: ['VIP1', '大R'] }]);
legacyDaily.load();
assert(legacyDaily.nodes.rgVip1.checked && !legacyDaily.nodes.rgVipLegacy.hidden);
assert.equal(edit.nodes.rgIntro.value, 'Short intro');
assert.equal(edit.nodes.rechargeGiftDescription.innerHTML, '<b>Detailed text</b>');
assert.equal(edit.api.selection.Channels, undefined);
edit.nodes.rechargeGiftAmountTiers.rows[1].querySelector('.rg-deposit-amount').value = 250;
edit.api.setSelected('rechargeGiftStatus', 'disabled');
edit.save();
edit.api.confirm();
assert.equal(edit.records().length, 1);
assert(!('durationHours' in edit.records()[0]));
assert.equal(edit.records()[0].enabled, false);
assert.equal(edit.records()[0].rewardMode, 'amount');
assert.deepEqual(edit.records()[0].wagerScope, gameWager);
assert.deepEqual(edit.records()[0].amountTiers[1], { depositAmount: 250, giftAmount: 10, wagerMultiple: '1.125' });
const legacy = formHarness(editQuery, [{ ...record, wagerMultiple: '3', amountTiers: [{ depositAmount: 100, giftAmount: 10 }] }]);
legacy.load();
assert.equal(legacy.nodes.rechargeGiftAmountTiers.rows[0].querySelector('.rg-multiple').value, '3');
assert.equal(legacy.nodes.rechargeGiftAmountTiers.rows[1].querySelector('.rg-multiple').value, '');
const view = formHarness(editQuery + '&mode=view', [record]);
view.load(); view.save();
assert.equal(view.wagerState.rg.readOnly, true);
assert(view.nodes.rechargeGiftAmountSection.disabled && !view.nodes.rgModal.open);
for (const invalid of ['time', 'description', 'intro', 'vip', 'tag', 'apps', 'duplicate', 'incomplete', 'quota', 'wager-types', 'wager-games']) {
  const state = formHarness();
  if (invalid === 'description') state.nodes.rechargeGiftDescription.innerText = ' ';
  if (invalid === 'intro') state.nodes.rgIntro.value = ' ';
  if (invalid === 'time') state.nodes.rechargeGiftEnd.value = state.nodes.rechargeGiftStart.value;
  if (invalid === 'vip') state.nodes.rgVipOnly.checked = true;
  if (invalid === 'tag') state.api.setSelected('rechargeGiftTag', 'include');
  if (invalid === 'apps') state.groups.rgApp.forEach(input => { input.checked = false; });
  if (invalid.startsWith('wager-')) state.window.ActivityWager.restore('rg', { wagerScope: { ...allWager, mode: invalid.slice(6) } }, null, false);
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
  const window = { addEventListener() {}, localStorage: { getItem() { return raw; }, setItem(name, next) { assert.equal(name, key); raw = next; } } };
  vm.runInNewContext(wagerSource, { document, window });
  vm.runInNewContext(shared + listSource.replace('  function renderRechargeGiftRows(', '  window.render = renderRechargeGiftRows; function renderRechargeGiftRows('), { document, window });
  window.render();
  return { rows, stored: JSON.parse(raw) };
}
const seeded = render(null);
assert.equal(seeded.stored[0].amountTiers.length, 7);
assert.equal(seeded.rows[1].attrs['data-activity-type'], '笔笔送');
assert(seeded.rows[1].innerHTML.includes('笔笔送（Deposit Bonus）'));
const upgraded = render(JSON.stringify([{...record, id:'recharge-gift-demo', template:'累计充值送金', name:'自定义活动名'}]));
assert.equal(upgraded.stored[0].name, '自定义活动名');
assert.equal(upgraded.stored[0].template, '每日累充');
assert.equal(upgraded.stored[1].template, '笔笔送');
assert.equal(render(JSON.stringify(upgraded.stored.slice(0, 1))).stored.length, 1);
const perPayment = formHarness('?template=笔笔送', [record], seeded.stored[1].paymentRules);
assert.deepEqual(perPayment.window.ActivityWager.read('db'), allWager);
perPayment.window.ActivityWager.restore('db', { wagerScope: gameWager }, null, false);
perPayment.save();
assert(perPayment.nodes.dbModal.open && perPayment.records().length === 1);
perPayment.api.confirm();
assert.deepEqual(perPayment.records()[0], record);
const savedBonus = perPayment.records()[1];
assert.deepEqual(savedBonus.wagerScope, gameWager);
assert.equal(savedBonus.template, '笔笔送');
assert.equal(savedBonus.depositMode, 'single');
assert(!('amountTiers' in savedBonus || 'resetCycle' in savedBonus));
assert.deepEqual(savedBonus.paymentRules, seeded.stored[1].paymentRules);
const bonusEdit = formHarness('?depositBonusId=' + savedBonus.id, perPayment.records(), savedBonus.paymentRules);
bonusEdit.load();
assert.deepEqual(bonusEdit.window.ActivityWager.read('db'), gameWager);
bonusEdit.window.ActivityWager.restore('db', { wagerScope: typeWager }, null, false);
assert.equal(bonusEdit.nodes.depositBonusName.value, 'Per payment');
bonusEdit.nodes.depositBonusName.value = 'Edited';
bonusEdit.save();
bonusEdit.api.confirm();
assert.equal(bonusEdit.records()[1].name, 'Edited');
assert.deepEqual(bonusEdit.records()[1].wagerScope, typeWager);
assert.equal(bonusEdit.records().length, 2);
const bonus = { localStorage: { getItem() { return JSON.stringify([{ id: 'old', rewardMode: 'ratio' }]); } } };
vm.runInNewContext(shared + bonusSource.replace('  window.DepositBonusEditor =', '  Object.assign(window, {check: validateRule, legacy: legacyGroups, matchingRows, asRanges, setEnd, splitRange, removeRange, levelsFor}); window.DepositBonusEditor ='), { window: bonus });
assert.equal(bonus.RechargeActivityData.editTemplate(new URLSearchParams('rechargeGiftId=old')), '笔笔送');
assert.equal(bonus.legacy({amountTiers:[{depositAmount:300,percent:5}]})[0].tiers[0].amount, 300);
const method = seeded.stored[1].paymentRules[0];
const beforeLookup = JSON.stringify(method);
assert.equal(bonus.matchingRows(method, '', '').length, 3);
assert.equal(bonus.matchingRows(method, '0', '99.99')[0].tier, undefined);
assert.equal(bonus.matchingRows(method, '0', '100')[0].tier.percent, 2);
assert.equal(bonus.matchingRows(method, '4', '499.99')[0].tier.giftCap, 20);
const boundary = bonus.matchingRows(method, '4', '500');
assert.equal(boundary.length, 1);
assert.equal(boundary[0].tier.giftCap, 80);
assert.equal(boundary[0].tierIndex, 1);
assert.equal(bonus.matchingRows(method, '5', '500')[0].tier.percent, 5);
assert.equal(JSON.stringify(method), beforeLookup);
const draft = JSON.parse(beforeLookup);
assert.equal(bonus.setEnd(draft.groups, 0, 5), true);
assert.equal(bonus.setEnd(draft.groups, 0, 10), false);
assert.equal(bonus.setEnd(draft.groups, 1, 9), false);
assert.equal(bonus.check(draft), '');
assert.equal(bonus.matchingRows(draft, '5', '500')[0].tier.percent, 4);
assert.equal(bonus.matchingRows(draft, '6', '500')[0].tier.percent, 5);
bonus.removeRange(draft.groups, 1);
assert.equal(bonus.splitRange(draft.groups), 0);
assert.equal(bonus.setEnd(draft.groups, 0, 3), true);
draft.groups[1].tiers[1].percent = 8;
assert.equal(bonus.check(draft), '');
assert.equal(bonus.matchingRows(draft, '3', '500')[0].tier.percent, 4);
assert.equal(bonus.matchingRows(draft, '4', '500')[0].tier.percent, 8);
assert.equal(bonus.matchingRows(draft, '4', '499')[0].tier.percent, 2);
bonus.removeRange(draft.groups, 0);
assert.equal(bonus.check(draft), '');
assert.equal(bonus.matchingRows(draft, '0', '500')[0].tier.percent, 8);
const scattered = JSON.parse(beforeLookup);
scattered.groups[0].levels = [0, 2, 3, 4];
scattered.groups[1].levels.push(1);
const contiguous = {enabled: true, groups: bonus.asRanges(scattered.groups)};
assert.equal(contiguous.groups.length, 4);
assert.equal(bonus.check(contiguous), '');
for (let i = 0; i <= 10; i++) {
  for (const amount of ['100', '500']) {
    assert.equal(bonus.matchingRows(contiguous, String(i), amount)[0].tier.percent,
      bonus.matchingRows(scattered, String(i), amount)[0].tier.percent);
  }
}
const oldVip = {tiers: [{endVip: 5, percent: 2, giftCap: 15}, {endVip: 15, percent: 5, giftCap: 100}]};
const oldRules = {enabled: true, groups: bonus.legacy(oldVip)};
assert.equal(oldRules.groups[0].levels[0], 1);
assert.equal(oldRules.groups[1].levels.at(-1), 15);
assert.equal(bonus.check(oldRules, null, bonus.levelsFor({paymentRules:[oldRules]})), '');
assert.equal(JSON.stringify(method), beforeLookup);
assert.equal(bonus.check(method), '');
method.groups[0].levels.push(5);
assert.match(bonus.check(method), /重复/);
method.groups[0].levels.pop();
method.groups[0].levels.pop();
assert.match(bonus.check(method), /VIP4/);
method.groups[0].levels.push(4);
method.groups[0].tiers[1].giftCap = '';
assert.match(bonus.check(method), /上限/);
method.groups[0].tiers[1].giftCap = 99;
method.groups[0].tiers[1].amount = 100;
assert.match(bonus.check(method), /上一档/);
assert.equal(render('[]').rows.length, 0, 'deleted demo must stay deleted');
const saved = render(JSON.stringify([record]));
assert(saved.rows[0].innerHTML.includes(wagerHelpers.ActivityWager.describe(typeWager)), 'actual list must render saved type scope');
assert(render(JSON.stringify([{ ...record, wagerScope: gameWager }])).rows[0].innerHTML.includes(wagerHelpers.ActivityWager.describe(gameWager)), 'actual list must render saved game scope');
const legacyScope = formHarness(editQuery, [{ ...record, wagerScope: undefined, turnoverGameType: 'sports-games' }]);
legacyScope.load();
assert.deepEqual(legacyScope.window.ActivityWager.read('rg'), { ...allWager, mode: 'types', types: ['sports'] });
assert(saved.rows[0].innerHTML.includes('每日累充（Daily Recharge）'));
assert(saved.rows[0].innerHTML.includes('长期有效'));
assert(saved.rows[0].innerHTML.includes('6.125 倍'));
assert.equal(saved.rows[0].attrs['data-recharge-gift-id'], record.id);
console.log('PASS: daily tiers, save/edit/view, payment lookup, continuous VIP ranges, nested tiers, caps, migration, wager scope persistence/validation and actual list.');
