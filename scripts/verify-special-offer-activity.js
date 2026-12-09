const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

const html = fs.readFileSync('新增活动.html', 'utf8');
const source = fs.readFileSync('custom/js/special-offer-activity.js', 'utf8');
const css = fs.readFileSync('custom/css/special-offer-activity.css', 'utf8');
assert(!/\uFFFD|\?{3,}/.test(html + source + css), 'UTF-8 integrity');
assert(html.includes('custom/css/special-offer-activity.css'));
assert(html.includes('custom/js/special-offer-activity.js'));
assert(css.includes('[hidden]'));

function makeDom(htmlText) {
  const nodes = Object.create(null), attributeNodes = [], allNodes = [];
  const selectorListeners = [];
  const eventTargets = [];
  let active = null;
  function element(tag = 'div') {
    const node = {
      tagName: tag.toUpperCase(), id: '', value: '', checked: false, hidden: false, disabled: false, required: false,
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
    for (const attribute of match[0].matchAll(/\b(id|data-[\w-]+|name|value|class|type|aria-[\w-]+|role|hidden|checked|selected|disabled|scope|colspan|for)="([^"]*)"/g)) {
      const name = attribute[1], value = attribute[2];
      if (name === 'id') { node.id = value; nodes[value] = node; }
      else if (name === 'class') node.className = value;
      else if (name === 'value') node.value = value;
      else node.setAttribute(name, value);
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
  nodes.specialPackDescriptionBody.value = '活动说明示例内容';
  const form = nodes.specialPackForm; form.setAttribute('data-sp-bound', 'false');
  const window = { location: { search: '', href: '' }, localStorage: new Map(), MemberTagStore: { getTags() { return [{ id: 'tag-new', name: '新注册', enabled: true }, { id: 'tag-return', name: '回访用户', enabled: true }]; } } };
  window.localStorage = {
    getItem(key) { return storage.has(key) ? storage.get(key) : null; },
    setItem(key, value) { if (failWrite) throw Error('quota'); storage.set(key, value); }
  };
  const storage = new Map(); let failWrite = false;
  const exposed = '  window.testApi = { parseHundredths, computeTier, summarizeCycle, makeSampleCycles, normalizeCycles, collectRecord, firstIssue, saveActivity, updateCycleSummary };\n';
  vm.runInNewContext(source.replace("  if (document.readyState === 'loading')", exposed + "  if (document.readyState === 'loading')"), { window, document, URLSearchParams, console });
  document.ready();
  function queryAttr(name, value) { return attributeNodes.find(node => node.getAttribute(name) === value); }
  function click(node) { form.dispatch('click', node); }
  return { nodes, window, document, classNames, click, queryAttr, storage, setFailWrite(value) { failWrite = value; }, setSearch(value) { window.location.search = value; } };
}

const test = makeDom(html);
const api = test.window.testApi;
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
assert.equal(test.queryAttr('data-sp-summary', 'daily').hidden, false, 'one-click summary is initially visible');
assert.equal(test.queryAttr('data-sp-output', 'daily:receipt').textContent, '480.00');

let cycleRadio = test.document.querySelector('input[name="spOneClickDaily"]:checked');
cycleRadio.checked = false;
const disableCombo = test.document.querySelectorAll('input[name="spOneClickDaily"]').find(node => node.value === 'no');
disableCombo.checked = true;
test.nodes.specialPackForm.dispatch('change', disableCombo);
assert.equal(test.queryAttr('data-sp-combo-field', 'daily').hidden, true);
assert.equal(test.queryAttr('data-sp-summary', 'daily').hidden, true);

const activity = test.nodes.specialPackActivityId; activity.value = 'SO-DEMO-001';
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
assert.equal(api.firstIssue(api.collectRecord(), []).message, '请选择限定展示人群对应的用户标签。');

const tag = test.document.createElement('input'); tag.setAttribute('data-sp-option-kind', 'tags'); tag.value = 'tag-new'; tag.checked = true;
test.nodes.specialPackForm.dispatch('change', tag);
assert.equal(test.nodes.specialPackTagsSummary.textContent, '新注册');
const game = test.document.createElement('input'); game.setAttribute('data-sp-option-kind', 'games'); game.value = 'slot-games'; game.checked = true;
test.nodes.specialPackForm.dispatch('change', game);
assert.equal(test.nodes.specialPackGamesSummary.textContent, '老虎机、真人游戏');

const validRecord = api.collectRecord();
assert.equal(api.firstIssue(validRecord, []), null);
assert.match(api.firstIssue(Object.assign({}, validRecord, { cycles: Object.assign({}, validRecord.cycles, { daily: Object.assign({}, validRecord.cycles.daily, { oneClickEnabled: true, comboPrice: '300' }) }) }), []).message, /必须大于 0 且低于/);
assert.equal(api.firstIssue(validRecord, [Object.assign({}, validRecord, { id: 'other' })]).message, '活动 ID 已存在，请使用其他 ID。');

test.nodes.specialPackForm.dispatch('submit', test.nodes.specialPackForm);
assert.equal(test.window.location.href, '优惠活动列表.html?specialPackSaved=1');
const saved = JSON.parse(test.storage.get('promoSpecialPackActivities'))[0];
assert.equal(saved.activityId, 'SO-DEMO-001');
assert.equal(saved.audience.tagIds[0], 'tag-new');
assert.equal(saved.cycles.daily.tiers[0].paid, '60');
assert.equal(saved.cycles.daily.tiers[0].bonus, '40');
assert.equal(saved.cycles.daily.tiers[0].wagerMultiple, '3');
for (const key of ['startTime', 'endTime', 'wagerMultiple', 'sameIpOnce', 'sameWithdrawalAccountOnce', 'bannerImage', 'detailImage']) assert(!Object.hasOwn(saved, key));

const failure = makeDom(html); failure.nodes.specialPackActivityId.value = 'SO-FAIL'; failure.setFailWrite(true);
for (const key of ['daily', 'weekly', 'monthly']) {
  const rows = failure.queryAttr('data-sp-rows', key); rows.children.splice(0);
  const row = failure.document.createElement('tr'); row.setAttribute('data-sp-tier-id', key + '-one'); row.setAttribute('data-sp-panel', key);
  for (const field of ['paid', 'bonus', 'wagerMultiple', 'receipt', 'discount']) { const cell = failure.document.createElement('td'); if (['paid', 'bonus', 'wagerMultiple'].includes(field)) { const input = failure.document.createElement('input'); input.setAttribute('data-sp-tier-field', field); input.value = field === 'paid' ? '60' : field === 'bonus' ? '40' : '3'; cell.appendChild(input); } row.appendChild(cell); }
  rows.appendChild(row);
}
failure.nodes.specialPackForm.dispatch('submit', failure.nodes.specialPackForm);
assert.equal(failure.window.location.href, '');
assert.match(failure.nodes.specialPackError.textContent, /当前配置已保留/);
console.log('PASS: Special Offer calculations, group price validation, audience/game selection, save, and storage failure retention.');
