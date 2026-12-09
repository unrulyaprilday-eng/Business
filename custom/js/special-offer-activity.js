(function () {
  'use strict';

  var STORAGE_KEY = 'promoSpecialPackActivities';
  var LIST_URL = '优惠活动列表.html';
  var CYCLES = ['daily', 'weekly', 'monthly'];
  var CYCLE_META = {
    daily: { label: '日礼包', duration: '24', unit: 'hours', comboPrice: '270', paid: ['60', '100', '140'], bonus: ['40', '60', '80'], wager: ['3', '3', '3'] },
    weekly: { label: '周礼包', duration: '7', unit: 'days', comboPrice: '540', paid: ['120', '200', '280'], bonus: ['80', '120', '160'], wager: ['3', '3', '3'] },
    monthly: { label: '月礼包', duration: '30', unit: 'days', comboPrice: '1080', paid: ['240', '400', '560'], bonus: ['160', '240', '320'], wager: ['3', '3', '3'] }
  };
  var GAME_OPTIONS = [
    { id: 'slot-games', name: '老虎机' },
    { id: 'live-games', name: '真人游戏' },
    { id: 'chess-games', name: '棋牌' },
    { id: 'fishing-games', name: '捕鱼' },
    { id: 'sports-games', name: '体育' },
    { id: 'lottery-games', name: '彩票' },
    { id: 'blockchain-games', name: '区块链' }
  ];
  var params = new URLSearchParams(window.location.search);
  var editId = params.get('specialPackId');
  var original = null;
  var invalidEdit = false;
  var selection = { tags: [], games: ['slot-games', 'live-games'] };
  var selectionCatalog = { tags: [], games: GAME_OPTIONS.slice() };
  var cycles = makeSampleCycles();

  function byId(id) { return document.getElementById(id); }
  function all(selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); }
  function uid(prefix) { return prefix + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 9); }
  function makeSampleCycles() {
    var result = {};
    CYCLES.forEach(function (key) {
      var meta = CYCLE_META[key];
      result[key] = {
        duration: meta.duration,
        durationUnit: meta.unit,
        oneClickEnabled: true,
        comboPrice: meta.comboPrice,
        tiers: meta.paid.map(function (paid, index) {
          return { id: key + '-sample-' + (index + 1), paid: paid, bonus: meta.bonus[index], wagerMultiple: meta.wager[index] };
        })
      };
    });
    return result;
  }
  function parseHundredths(value, allowZero) {
    if (typeof value !== 'string' && typeof value !== 'number') { return null; }
    var match = String(value).trim().match(/^(\d+)(?:\.(\d{1,2}))?$/);
    if (!match) { return null; }
    var amount = Number(match[1]) * 100 + Number(((match[2] || '') + '00').slice(0, 2));
    return Number.isSafeInteger(amount) && (allowZero ? amount >= 0 : amount > 0) ? amount : null;
  }
  function money(cents) { return (cents / 100).toFixed(2); }
  function computeTier(tier) {
    var paid = parseHundredths(tier.paid, false);
    var bonus = parseHundredths(tier.bonus, false);
    var multiplier = parseHundredths(tier.wagerMultiple, true);
    if (paid === null || bonus === null || multiplier === null || !Number.isSafeInteger(paid + bonus)) { return null; }
    var receipt = paid + bonus, wagerProduct = bonus * multiplier;
    if (!Number.isSafeInteger(receipt) || !Number.isSafeInteger(wagerProduct)) { return null; }
    var wager = Math.round(wagerProduct / 100);
    return { paid: paid, bonus: bonus, receipt: receipt, discount: Math.round(paid / receipt * 1000), wager: wager };
  }
  function summarizeCycle(cycle) {
    if (!cycle || !Array.isArray(cycle.tiers)) { return null; }
    var rows = cycle.tiers.map(computeTier);
    if (!rows.length || rows.some(function (row) { return !row; })) { return null; }
    var paid = rows.reduce(function (total, row) { return total + row.paid; }, 0);
    var bonus = rows.reduce(function (total, row) { return total + row.bonus; }, 0);
    var wager = rows.reduce(function (total, row) { return total + row.wager; }, 0);
    var expectedReceipt = paid + bonus;
    if (![paid, bonus, wager, expectedReceipt].every(Number.isSafeInteger)) { return null; }
    var combo = cycle.oneClickEnabled ? parseHundredths(cycle.comboPrice, false) : null;
    var gap = combo === null ? null : paid - combo;
    var comboBonus = gap === null ? null : bonus + gap;
    return {
      paid: paid,
      bonus: bonus,
      wager: wager,
      combo: combo,
      gap: gap,
      comboBonus: comboBonus,
      receipt: combo === null ? null : combo + comboBonus,
      expectedReceipt: expectedReceipt
    };
  }
  function defaultDescription() {
    return '日、周、月礼包按各自活动时段开放。\n选择单档购买，或在一键购买开放时按组合价购买本组礼包。\n赠送金额按档位设置的倍数产生流水要求，适用游戏范围以活动配置为准。\n有效订单延迟支付成功后，仍按创建订单时的奖励规则结算。';
  }
  function textFromLegacyHtml(value) {
    return String(value || '').replace(/<\/(?:li|p|div)>/gi, '\n').replace(/<br\s*\/?\s*>/gi, '\n').replace(/<[^>]*>/g, '').replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').trim();
  }
  function normalizeCycles(record) {
    var normalized = {};
    CYCLES.forEach(function (key) {
      var source = record.cycles && record.cycles[key];
      var defaults = makeSampleCycles()[key];
      if (!source) { normalized[key] = defaults; return; }
      var tiers = Array.isArray(source.tiers) ? source.tiers : [];
      normalized[key] = {
        duration: source.duration == null ? defaults.duration : String(source.duration),
        durationUnit: source.durationUnit === 'hours' ? 'hours' : source.durationUnit === 'days' ? 'days' : defaults.durationUnit,
        oneClickEnabled: typeof source.oneClickEnabled === 'boolean' ? source.oneClickEnabled : false,
        comboPrice: source.comboPrice == null ? '' : String(source.comboPrice),
        tiers: tiers.map(function (tier, index) {
          var oldAmount = parseHundredths(tier.amount, false);
          var oldPrice = parseHundredths(tier.price, false);
          var paid = tier.paid == null ? (tier.purchaseAmount == null ? (oldPrice === null ? '' : money(oldPrice)) : tier.purchaseAmount) : tier.paid;
          var bonus = tier.bonus == null ? (tier.giftAmount == null ? (oldAmount !== null && oldPrice !== null && oldAmount > oldPrice ? money(oldAmount - oldPrice) : '') : tier.giftAmount) : tier.bonus;
          return {
            id: String(tier.id || key + '-tier-' + (index + 1)),
            paid: String(paid),
            bonus: String(bonus),
            wagerMultiple: String(tier.wagerMultiple == null ? (record.wagerMultiple == null ? '1' : record.wagerMultiple) : tier.wagerMultiple)
          };
        })
      };
    });
    return normalized;
  }
  function getRecords() {
    var records = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]');
    if (!Array.isArray(records) || records.some(function (record) { return !record || typeof record.id !== 'string' || !record.id; })) {
      throw new Error('Invalid Special Offer records');
    }
    return records;
  }
  function firstIssue(record, records) {
    if (!record.activityId) { return { message: '请输入活动 ID。', target: byId('specialPackActivityId') }; }
    var duplicate = records.some(function (item) {
      return item.id !== record.id && String(item.activityId || item.id) === record.activityId;
    });
    if (duplicate) { return { message: '活动 ID 已存在，请使用其他 ID。', target: byId('specialPackActivityId') }; }
    if (record.audience.mode !== 'all' && !record.audience.tagIds.length) {
      return { message: '请选择限定展示人群对应的用户标签。', target: byId('specialPackTagsTrigger') };
    }
    if (!record.wagerGames.length) { return { message: '至少选择一个奖金流水适用游戏。', target: byId('specialPackGamesTrigger') }; }
    for (var i = 0; i < CYCLES.length; i++) {
      var key = CYCLES[i], cycle = record.cycles[key], meta = CYCLE_META[key];
      var duration = String(cycle.duration).trim();
      if (!/^\d+$/.test(duration) || !Number.isSafeInteger(Number(duration)) || Number(duration) < 1 || ['hours', 'days'].indexOf(cycle.durationUnit) < 0) {
        return { message: meta.label + '持续时间须为大于 0 的整数。', cycle: key, target: document.querySelector('[data-sp-duration="' + key + '"]') };
      }
      if (!cycle.tiers.length) { return { message: meta.label + '至少需要配置一个档位。', cycle: key, target: document.querySelector('[data-sp-add="' + key + '"]') }; }
      for (var t = 0; t < cycle.tiers.length; t++) {
        if (!computeTier(cycle.tiers[t])) {
          var field = parseHundredths(cycle.tiers[t].paid, false) === null ? 'paid' :
            parseHundredths(cycle.tiers[t].bonus, false) === null ? 'bonus' : 'wagerMultiple';
          return { message: meta.label + '第' + (t + 1) + '档金额和流水倍数须为有效数字，金额大于 0，倍数不得小于 0，最多保留 2 位小数。', cycle: key, tierId: cycle.tiers[t].id, field: field };
        }
      }
      if (cycle.oneClickEnabled) {
        var combo = parseHundredths(cycle.comboPrice, false);
        var summary = summarizeCycle(cycle);
        if (combo === null || !summary || combo >= summary.paid) {
          return { message: meta.label + '组合实付价必须大于 0 且低于本组单买实付金额合计。', cycle: key, target: document.querySelector('[data-sp-combo-price="' + key + '"]') };
        }
      }
    }
    if (!record.description.title) { return { message: '请填写活动说明标题。', target: byId('specialPackDescriptionHeading') }; }
    if (!record.description.body) { return { message: '请填写活动说明正文。', target: byId('specialPackDescriptionBody') }; }
    return null;
  }
  function collectRecord() {
    var activityId = byId('specialPackActivityId').value.trim();
    var audienceMode = document.querySelector('input[name="specialPackAudienceMode"]:checked');
    var status = document.querySelector('input[name="specialPackStatus"]:checked');
    var record = Object.assign({}, original || {}, {
      id: original ? original.id : activityId,
      activityId: activityId,
      template: '特惠礼包',
      status: status ? status.value : 'enabled',
      enabled: Boolean(status && status.value === 'enabled'),
      audience: { mode: audienceMode ? audienceMode.value : 'all', tagIds: selection.tags.slice() },
      wagerGames: selection.games.slice(),
      cycles: JSON.parse(JSON.stringify(cycles)),
      description: {
        title: byId('specialPackDescriptionHeading').value.trim(),
        body: byId('specialPackDescriptionBody').value.trim()
      },
      title: byId('specialPackDescriptionHeading').value.trim(),
      sort: original && original.sort != null ? original.sort : '0'
    });
    ['name', 'startTime', 'endTime', 'endTimeFallback', 'longTerm', 'wagerMultiple', 'rewardTarget', 'currency',
      'sameIpOnce', 'sameWithdrawalAccountOnce', 'bannerImage', 'detailImage', 'descriptionHtml'].forEach(function (key) { delete record[key]; });
    return record;
  }
  function fail(text, issue) {
    byId('specialPackError').textContent = text || '';
    byId('specialPackError').hidden = !text;
    all('[data-sp-cycle-error]').forEach(function (node) { node.textContent = ''; node.hidden = true; });
    if (issue && issue.cycle) {
      var node = document.querySelector('[data-sp-cycle-error="' + issue.cycle + '"]');
      node.textContent = issue.message; node.hidden = false;
    }
    if (issue && issue.target) {
      issue.target.scrollIntoView({ block: 'center', behavior: 'smooth' });
      issue.target.focus();
    } else if (issue && issue.cycle && issue.tierId) {
      var row = all('[data-sp-tier-id]', document.querySelector('[data-sp-rows="' + issue.cycle + '"]')).find(function (item) {
        return item.getAttribute('data-sp-tier-id') === issue.tierId;
      });
      var field = row && row.querySelector('[data-sp-tier-field="' + issue.field + '"]');
      if (field) { field.scrollIntoView({ block: 'center' }); field.focus(); }
    }
  }
  function clearError() {
    byId('specialPackError').textContent = '';
    byId('specialPackError').hidden = true;
    all('[data-sp-cycle-error]').forEach(function (node) { node.textContent = ''; node.hidden = true; });
    all('[data-sp-draft-error]').forEach(function (node) { node.textContent = ''; node.hidden = true; });
  }
  function renderRow(key, tier, index) {
    var row = document.createElement('tr');
    row.setAttribute('data-sp-tier-id', tier.id);
    var number = document.createElement('th');
    number.scope = 'row'; number.textContent = '档位 ' + (index + 1); row.appendChild(number);
    ['paid', 'bonus', 'wagerMultiple'].forEach(function (field) {
      var cell = document.createElement('td');
      var input = document.createElement('input');
      input.type = 'number'; input.min = field === 'wagerMultiple' ? '0' : '0.01'; input.step = '0.01'; input.value = tier[field];
      input.className = 'sp-tier-input'; input.setAttribute('data-sp-tier-field', field);
      input.setAttribute('aria-label', CYCLE_META[key].label + '档位 ' + (index + 1) + (field === 'paid' ? '充值金额实付' : field === 'bonus' ? '礼包金额赠送' : '赠送流水倍数'));
      var error = document.createElement('small'); error.className = 'sp-field-error'; error.setAttribute('data-sp-field-error', field); error.hidden = true;
      input.setAttribute('aria-describedby', 'sp-error-' + key + '-' + tier.id + '-' + field);
      error.id = 'sp-error-' + key + '-' + tier.id + '-' + field;
      cell.appendChild(input); cell.appendChild(error); row.appendChild(cell);
    });
    ['receipt', 'discount'].forEach(function (field) {
      var cell = document.createElement('td');
      var output = document.createElement('output'); output.setAttribute('data-sp-derived', field); output.textContent = '—';
      cell.appendChild(output); row.appendChild(cell);
    });
    var action = document.createElement('td'); action.className = 'sp-row-action';
    var remove = document.createElement('button'); remove.type = 'button'; remove.className = 'sp-delete-tier';
    remove.setAttribute('data-sp-delete', key); remove.setAttribute('aria-label', '删除' + CYCLE_META[key].label + '档位 ' + (index + 1)); remove.textContent = '删除';
    action.appendChild(remove); row.appendChild(action);
    return row;
  }
  function renderCycle(key) {
    var cycle = cycles[key], body = document.querySelector('[data-sp-rows="' + key + '"]');
    body.textContent = '';
    if (!cycle.tiers.length) {
      var empty = document.createElement('tr'), cell = document.createElement('td');
      cell.colSpan = 7; cell.className = 'sp-empty'; cell.textContent = '暂无档位，请点击“新增档位”配置。';
      empty.appendChild(cell); body.appendChild(empty);
    } else {
      cycle.tiers.forEach(function (tier, index) { body.appendChild(renderRow(key, tier, index)); });
    }
    document.querySelector('[data-sp-duration="' + key + '"]').value = cycle.duration;
    document.querySelector('[data-sp-duration-unit="' + key + '"]').value = cycle.durationUnit;
    var clickChoice = all('[data-sp-one-click="' + key + '"]');
    clickChoice.forEach(function (input) { input.checked = input.value === (cycle.oneClickEnabled ? 'yes' : 'no'); });
    var comboField = document.querySelector('[data-sp-combo-field="' + key + '"]');
    var comboInput = document.querySelector('[data-sp-combo-price="' + key + '"]');
    comboField.hidden = !cycle.oneClickEnabled; comboInput.disabled = !cycle.oneClickEnabled; comboInput.value = cycle.comboPrice;
    document.querySelector('[data-sp-summary="' + key + '"]').hidden = !cycle.oneClickEnabled;
    updateCycleSummary(key);
  }
  function updateTierRow(key, tier, row) {
    var computed = computeTier(tier);
    row.classList.toggle('sp-tier-invalid', !computed);
    row.querySelector('[data-sp-derived="receipt"]').textContent = computed ? money(computed.receipt) : '—';
    row.querySelector('[data-sp-derived="discount"]').textContent = computed ? (computed.discount / 100).toFixed(2) + ' 折' : '—';
    ['paid', 'bonus', 'wagerMultiple'].forEach(function (field) {
      var input = row.querySelector('[data-sp-tier-field="' + field + '"]');
      var valid = field === 'wagerMultiple' ? parseHundredths(tier[field], true) !== null : parseHundredths(tier[field], false) !== null;
      input.setAttribute('aria-invalid', String(!valid));
      var note = row.querySelector('[data-sp-field-error="' + field + '"]');
      note.textContent = valid ? '' : (field === 'wagerMultiple' ? '必填且不得小于 0，最多 2 位小数' : '必填且须大于 0，最多 2 位小数'); note.hidden = valid;
    });
  }
  function updateCycleSummary(key) {
    var cycle = cycles[key], body = document.querySelector('[data-sp-rows="' + key + '"]');
    all('[data-sp-tier-id]', body).forEach(function (row) {
      var tier = cycle.tiers.find(function (item) { return item.id === row.getAttribute('data-sp-tier-id'); });
      if (tier) { updateTierRow(key, tier, row); }
    });
    var summary = summarizeCycle(cycle);
    var values = summary ? {
      paid: money(summary.paid), gap: summary.gap === null ? '—' : money(summary.gap), bonus: money(summary.bonus),
      comboBonus: summary.comboBonus === null ? '—' : money(summary.comboBonus), receipt: summary.receipt === null ? '—' : money(summary.receipt), wager: money(summary.wager)
    } : { paid: '—', gap: '—', bonus: '—', comboBonus: '—', receipt: '—', wager: '—' };
    Object.keys(values).forEach(function (field) {
      var output = document.querySelector('[data-sp-output="' + key + ':' + field + '"]');
      output.textContent = values[field];
      output.classList.toggle('is-negative', field === 'gap' && summary && summary.gap !== null && summary.gap < 0);
    });
  }
  function selectionLabel(kind, id) {
    var option = selectionCatalog[kind].find(function (item) { return String(item.id) === String(id); });
    return option ? option.name : String(id) + '（当前不可用）';
  }
  function renderSelection(kind) {
    var target = byId(kind === 'tags' ? 'specialPackTagsOptions' : 'specialPackGamesOptions');
    var search = byId(kind === 'tags' ? 'specialPackTagsSearch' : 'specialPackGamesSearch');
    var selected = selection[kind].map(String);
    var options = selectionCatalog[kind].slice();
    selected.forEach(function (id) {
      if (!options.some(function (item) { return String(item.id) === id; })) { options.push({ id: id, name: selectionLabel(kind, id) }); }
    });
    var query = search.value.trim().toLowerCase();
    var visible = options.filter(function (item) { return !query || (item.name + ' ' + item.id).toLowerCase().indexOf(query) !== -1; });
    target.textContent = '';
    if (!visible.length) {
      var empty = document.createElement('p'); empty.className = 'sp-empty-selection'; empty.textContent = '没有匹配项。'; target.appendChild(empty); return;
    }
    visible.forEach(function (item) {
      var label = document.createElement('label'); label.className = 'sp-select-option'; label.setAttribute('role', 'option');
      label.setAttribute('aria-selected', String(selected.indexOf(String(item.id)) !== -1));
      var input = document.createElement('input'); input.type = 'checkbox'; input.checked = selected.indexOf(String(item.id)) !== -1;
      input.value = String(item.id); input.setAttribute('data-sp-option-kind', kind);
      var name = document.createElement('span'); name.textContent = item.name;
      label.appendChild(input); label.appendChild(name); target.appendChild(label);
    });
  }
  function updateSelectionSummary(kind) {
    var names = selection[kind].map(function (id) { return selectionLabel(kind, id); });
    var summary = byId(kind === 'tags' ? 'specialPackTagsSummary' : 'specialPackGamesSummary');
    var trigger = byId(kind === 'tags' ? 'specialPackTagsTrigger' : 'specialPackGamesTrigger');
    summary.textContent = !names.length ? (kind === 'tags' ? '请选择用户标签' : '请选择游戏') : names.length <= 2 ? names.join('、') : names.slice(0, 2).join('、') + ' 等 ' + names.length + ' 项';
    trigger.setAttribute('aria-label', names.length ? '已选择 ' + names.length + ' 项：' + names.join('、') : summary.textContent);
  }
  function closeSelection(kind) {
    byId(kind === 'tags' ? 'specialPackTagsDropdown' : 'specialPackGamesDropdown').hidden = true;
    byId(kind === 'tags' ? 'specialPackTagsTrigger' : 'specialPackGamesTrigger').setAttribute('aria-expanded', 'false');
  }
  function openSelection(kind) {
    var dropdown = byId(kind === 'tags' ? 'specialPackTagsDropdown' : 'specialPackGamesDropdown');
    dropdown.hidden = !dropdown.hidden;
    byId(kind === 'tags' ? 'specialPackTagsTrigger' : 'specialPackGamesTrigger').setAttribute('aria-expanded', String(!dropdown.hidden));
    if (!dropdown.hidden) {
      renderSelection(kind);
      byId(kind === 'tags' ? 'specialPackTagsSearch' : 'specialPackGamesSearch').focus();
    }
  }
  function syncAudience() {
    var mode = document.querySelector('input[name="specialPackAudienceMode"]:checked');
    var needsTags = Boolean(mode && mode.value !== 'all');
    byId('specialPackTagsField').hidden = !needsTags;
    if (!needsTags) { closeSelection('tags'); }
  }
  function setField(id, value) { byId(id).value = value == null ? '' : String(value); }
  function loadActivity() {
    if (!editId) { return; }
    try { original = getRecords().find(function (record) { return record.id === editId; }); }
    catch (error) { invalidEdit = true; fail('活动配置读取失败，请返回活动列表后重试。'); return; }
    if (!original) { invalidEdit = true; fail('该活动不存在，请返回活动列表后重新打开。'); return; }
    setField('specialPackActivityId', original.activityId || original.id);
    var status = original.status === 'disabled' || original.status === '关闭' || original.enabled === false ? 'disabled' : 'enabled';
    all('input[name="specialPackStatus"]').forEach(function (input) { input.checked = input.value === status; });
    var audience = original.audience || { mode: 'all', tagIds: [] };
    all('input[name="specialPackAudienceMode"]').forEach(function (input) { input.checked = input.value === audience.mode; });
    selection.tags = Array.isArray(audience.tagIds) ? audience.tagIds.map(String) : [];
    selection.games = Array.isArray(original.wagerGames) ? original.wagerGames.map(String) : ['slot-games', 'live-games'];
    cycles = normalizeCycles(original);
    var description = original.description && typeof original.description === 'object' ? original.description : {};
    setField('specialPackDescriptionHeading', description.title || original.descriptionTitle || original.title || 'Special Offer 活动特惠礼包');
    setField('specialPackDescriptionBody', description.body || original.descriptionBody || (typeof original.description === 'string' ? original.description : '') || textFromLegacyHtml(original.descriptionHtml) || defaultDescription());
  }
  function prepareSelectionCatalog() {
    var store = window.MemberTagStore;
    var tags = [];
    try { tags = store && typeof store.getTags === 'function' ? store.getTags() : []; } catch (error) { tags = []; }
    selectionCatalog.tags = Array.isArray(tags) ? tags.filter(function (tag) {
      return tag && typeof tag.id === 'string' && typeof tag.name === 'string' && tag.enabled !== false;
    }).map(function (tag) { return { id: String(tag.id), name: tag.name }; }) : [];
    updateSelectionSummary('tags'); updateSelectionSummary('games');
    renderSelection('tags'); renderSelection('games');
  }
  function resetTierDraft(key) {
    ['paid', 'bonus', 'wagerMultiple'].forEach(function (field) {
      var input = document.querySelector('[data-sp-draft-field="' + key + ':' + field + '"]');
      input.value = '';
    });
    var error = document.querySelector('[data-sp-draft-error="' + key + '"]'); error.textContent = ''; error.hidden = true;
    document.querySelector('[data-sp-editor="' + key + '"]').hidden = true;
  }
  function commitTierDraft(key) {
    var draft = {};
    ['paid', 'bonus', 'wagerMultiple'].forEach(function (field) {
      draft[field] = document.querySelector('[data-sp-draft-field="' + key + ':' + field + '"]').value.trim();
    });
    var issue = !computeTier(draft) ? '请输入有效金额和流水倍数；金额须大于 0，倍数不得小于 0，最多保留 2 位小数。' : '';
    var error = document.querySelector('[data-sp-draft-error="' + key + '"]');
    if (issue) {
      error.textContent = issue; error.hidden = false;
      var badField = parseHundredths(draft.paid, false) === null ? 'paid' : parseHundredths(draft.bonus, false) === null ? 'bonus' : 'wagerMultiple';
      document.querySelector('[data-sp-draft-field="' + key + ':' + badField + '"]').focus(); return;
    }
    cycles[key].tiers.push({ id: uid(key + '-tier'), paid: draft.paid, bonus: draft.bonus, wagerMultiple: draft.wagerMultiple });
    resetTierDraft(key); renderCycle(key); updateCycleSummary(key); clearError();
  }
  function saveActivity() {
    if (invalidEdit) { fail('未能载入原活动，请返回活动列表后重新打开。'); return; }
    var record = collectRecord(), records;
    try { records = getRecords(); }
    catch (error) { fail('活动配置读取失败，请检查浏览器本地存储后重试。'); return; }
    if (editId && !records.some(function (item) { return item.id === editId; })) { fail('该活动已不存在，请返回活动列表后重试。'); return; }
    var issue = firstIssue(record, records);
    if (issue) { fail(issue.message, issue); return; }
    var index = records.findIndex(function (item) { return item.id === record.id; });
    if (index < 0) { records.unshift(record); } else { records[index] = record; }
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records)); }
    catch (error) { fail('保存失败，当前配置已保留，请检查浏览器存储权限或空间后重试。'); return; }
    window.location.href = LIST_URL + '?specialPackSaved=1';
  }
  function cancelActivity() { window.location.href = LIST_URL; }
  function ready() {
    var form = byId('specialPackForm');
    if (!form || form.getAttribute('data-sp-bound') === 'true') { return; }
    form.setAttribute('data-sp-bound', 'true');
    loadActivity(); prepareSelectionCatalog(); syncAudience(); CYCLES.forEach(renderCycle);
    ['tags', 'games'].forEach(function (kind) {
      var trigger = byId(kind === 'tags' ? 'specialPackTagsTrigger' : 'specialPackGamesTrigger');
      trigger.addEventListener('click', function () { openSelection(kind); });
      byId(kind === 'tags' ? 'specialPackTagsSearch' : 'specialPackGamesSearch').addEventListener('input', function () { renderSelection(kind); });
      document.querySelector('[data-sp-select-done="' + kind + '"]').addEventListener('click', function () { closeSelection(kind); trigger.focus(); });
    });
    all('input[name="specialPackAudienceMode"]').forEach(function (input) { input.addEventListener('change', syncAudience); });
    form.addEventListener('input', function (event) {
      var field = event.target.getAttribute('data-sp-tier-field');
      if (field) {
        var row = event.target.closest('[data-sp-tier-id]');
        var key = event.target.closest('[data-sp-panel]').getAttribute('data-sp-panel');
        var tier = cycles[key].tiers.find(function (item) { return item.id === row.getAttribute('data-sp-tier-id'); });
        if (tier) { tier[field] = event.target.value; updateTierRow(key, tier, row); updateCycleSummary(key); }
      }
      var durationKey = event.target.getAttribute('data-sp-duration');
      if (durationKey) { cycles[durationKey].duration = event.target.value; }
      var comboKey = event.target.getAttribute('data-sp-combo-price');
      if (comboKey) { cycles[comboKey].comboPrice = event.target.value; updateCycleSummary(comboKey); }
      clearError();
    });
    form.addEventListener('change', function (event) {
      var optionKind = event.target.getAttribute('data-sp-option-kind');
      if (optionKind) {
        var id = String(event.target.value), selected = selection[optionKind];
        selection[optionKind] = event.target.checked ? (selected.indexOf(id) < 0 ? selected.concat(id) : selected) : selected.filter(function (item) { return item !== id; });
        updateSelectionSummary(optionKind); renderSelection(optionKind); clearError();
      }
      var durationKey = event.target.getAttribute('data-sp-duration-unit');
      if (durationKey) { cycles[durationKey].durationUnit = event.target.value; }
      var oneClickKey = event.target.getAttribute('data-sp-one-click');
      if (oneClickKey) {
        cycles[oneClickKey].oneClickEnabled = event.target.value === 'yes';
        var field = document.querySelector('[data-sp-combo-field="' + oneClickKey + '"]');
        var input = document.querySelector('[data-sp-combo-price="' + oneClickKey + '"]');
        field.hidden = !cycles[oneClickKey].oneClickEnabled; input.disabled = !cycles[oneClickKey].oneClickEnabled;
        document.querySelector('[data-sp-summary="' + oneClickKey + '"]').hidden = !cycles[oneClickKey].oneClickEnabled;
        updateCycleSummary(oneClickKey);
      }
      clearError();
    });
    form.addEventListener('submit', function (event) { event.preventDefault(); saveActivity(); });
    form.addEventListener('click', function (event) {
      var button = event.target.closest('button'); if (!button) { return; }
      var key = button.getAttribute('data-sp-add');
      if (key) {
        var editor = document.querySelector('[data-sp-editor="' + key + '"]'); editor.hidden = false;
        var first = document.querySelector('[data-sp-draft-field="' + key + ':paid"]'); first.focus(); return;
      }
      key = button.getAttribute('data-sp-cancel-add'); if (key) { resetTierDraft(key); return; }
      key = button.getAttribute('data-sp-commit-add'); if (key) { commitTierDraft(key); return; }
      key = button.getAttribute('data-sp-delete');
      if (key) {
        var row = button.closest('[data-sp-tier-id]'), id = row.getAttribute('data-sp-tier-id');
        cycles[key].tiers = cycles[key].tiers.filter(function (tier) { return tier.id !== id; });
        renderCycle(key); clearError(); document.querySelector('[data-sp-add="' + key + '"]').focus();
      }
    });
    document.addEventListener('click', function (event) {
      if (!event.target.closest('.sp-multiselect')) { closeSelection('tags'); closeSelection('games'); }
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') { closeSelection('tags'); closeSelection('games'); }
    });
    ['u4', 'u5', 'u1'].forEach(function (id, index) {
      var control = byId(id); if (!control) { return; }
      control.addEventListener('click', function (event) {
        if (!document.body.classList.contains('special-pack-template-active')) { return; }
        event.preventDefault(); event.stopImmediatePropagation();
        if (index === 0) { saveActivity(); } else { cancelActivity(); }
      }, true);
    });
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', ready); } else { ready(); }
})();
