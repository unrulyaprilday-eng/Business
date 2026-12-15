(function () {
  'use strict';
  var STORAGE_KEY = 'promoRechargeGiftActivities';
  var TEMPLATE = '累计充值送金';
  var LIST_URL = '优惠活动列表.html';
  var editId = new URLSearchParams(window.location.search).get('rechargeGiftId');
  var activityId = editId || 'recharge-gift-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
  var readOnly = new URLSearchParams(window.location.search).get('mode') === 'view';
  var original = null;
  var storageFailed = false;

  function byId(id) { return document.getElementById(id); }
  function each(nodes, callback) { Array.prototype.forEach.call(nodes, callback); }
  function fail(message, control) {
    var error = byId('rechargeGiftError');
    error.textContent = message;
    error.hidden = false;
    if (control) { control.focus(); }
    else { error.scrollIntoView({ block: 'nearest' }); }
    return false;
  }
  function clearError() { byId('rechargeGiftError').hidden = true; }
  function getRecords() {
    var records = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]');
    if (!Array.isArray(records) || records.some(function (record) {
      return !record || typeof record !== 'object' || typeof record.id !== 'string' || !record.id;
    })) { throw new Error('Invalid activity storage'); }
    return records;
  }
  function selected(name) {
    var node = document.querySelector('input[name="' + name + '"]:checked');
    return node ? node.value : '';
  }
  function setSelected(name, value) {
    each(document.querySelectorAll('input[name="' + name + '"]'), function (input) { input.checked = input.value === value; });
  }
  var selection = { Members: ['全体用户'], Channels: [], Tags: [] };
  var nouns = { Channels: '渠道', Tags: '用户标签', Members: '适用人群' };
  var currentPicker, draft, choices, onConfirm;
  function catalog(kind) {
    if (kind === 'Members') {
      var members = ['全体用户'].concat(Array.from({ length: 11 }, function (_, i) { return 'VIP' + i; }), ['代理', '大R', '首充用户', '新注册用户', '高价值用户']);
      return members.map(function (name) { return { id: name, name: name }; });
    }
    try {
      var channels = kind === 'Channels';
      var raw = channels && window.localStorage.getItem('business.channel-management.v1');
      if (channels && raw === null) {
        return window.activityChannelDefaults().map(function (pair) { return { id: pair[0], name: pair[1] }; });
      }
      var items = channels ? JSON.parse(raw).channels : window.MemberTagStore.getTags();
      return (items || []).filter(function (item) {
        return item && item.id != null && item.name && item.enabled !== false && item.status !== 'disabled';
      }).map(function (item) {
        return { id: String(item.id), name: item.name + (channels && item.code ? '（' + item.code + '）' : '') };
      });
    } catch (error) { return []; }
  }
  function summary(kind) {
    var node = byId('rg' + kind + 'Summary');
    var names = new Map(catalog(kind).map(function (option) { return [option.id, option.name]; }));
    var labels = selection[kind].map(function (id) { return names.get(id) || id; });
    node.textContent = labels.length ? labels.slice(0, 2).join('、') + (labels.length > 2 ? ' 等 ' + labels.length + ' 项' : '') : '请选择' + nouns[kind];
    node.parentNode.title = labels.join('、');
  }
  function modal(title, message, action, callback, kind) {
    currentPicker = kind;
    onConfirm = callback;
    byId('rgModalTitle').textContent = title;
    byId('rgMessage').hidden = !message;
    byId('rgMessage').textContent = message;
    byId('rgChoices').hidden = !kind;
    byId('rgClear').hidden = !kind || readOnly;
    byId('rgBack').textContent = kind && action ? '取消' : (action ? '返回表单' : '关闭');
    byId('rgConfirm').hidden = !action;
    byId('rgConfirm').textContent = action;
    var dialog = byId('rgModal');
    dialog.hidden = false;
    dialog.showModal();
    if (kind) { byId('rgSearch').focus(); }
  }
  function renderOptions() {
    var root = byId('rgOptions');
    var keyword = byId('rgSearch').value.trim().toLowerCase();
    root.classList.toggle('rg-members', currentPicker === 'Members');
    root.replaceChildren();
    choices.forEach(function (item) {
      if (!(item.id + ' ' + item.name).toLowerCase().includes(keyword)) { return; }
      var label = document.createElement('label');
      var input = document.createElement('input');
      input.type = 'checkbox';
      input.value = item.id;
      input.checked = draft.has(item.id);
      input.disabled = readOnly;
      label.append(input, item.name);
      root.appendChild(label);
    });
    if (!root.childElementCount) { root.textContent = keyword ? '没有匹配的选项' : '暂无可用' + nouns[currentPicker]; }
    byId('rgSelection').textContent = '已选 ' + draft.size + ' 项';
  }
  function selectAudience(kind) {
    draft = new Set(selection[kind]);
    choices = catalog(kind);
    draft.forEach(function (id) {
      if (!choices.some(function (item) { return item.id === id; })) {
        choices.push({ id: id, name: id + (kind === 'Members' ? '' : '（当前不可用）') });
      }
    });
    byId('rgSearch').value = '';
    byId('rgSearch').placeholder = kind === 'Channels' ? '搜索渠道名称或编码' : '搜索' + nouns[kind];
    modal(nouns[kind], '', readOnly ? '' : '确定', function () {
      selection[kind] = Array.from(draft);
      summary(kind);
      clearError();
    }, kind);
    renderOptions();
  }
  function syncForm() {
    var amount = selected('rechargeGiftRewardMode') === 'amount';
    byId('rechargeGiftRatioSection').hidden = amount;
    byId('rechargeGiftRatioSection').disabled = readOnly || amount;
    byId('rechargeGiftAmountSection').hidden = !amount;
    byId('rechargeGiftAmountSection').disabled = readOnly || !amount;
    byId('rgChannelsField').hidden = selected('rechargeGiftAgent') === 'unlimited';
    byId('rgTagsField').hidden = selected('rechargeGiftTag') === 'unlimited';
    var longTerm = byId('rgLongTerm').checked;
    byId('rechargeGiftEnd').disabled = readOnly || longTerm;
    byId('rechargeGiftEnd').required = !longTerm;
    byId('rechargeGiftEnd').hidden = longTerm;
    byId('rechargeGiftEnd').previousElementSibling.hidden = longTerm;
  }
  function syncTiers() {
    var rows = byId('rechargeGiftTiers').querySelectorAll('tr');
    var start = 1;
    each(rows, function (row, index) {
      var input = row.querySelector('.rg-vip-end');
      var last = index === rows.length - 1;
      var end;
      input.disabled = readOnly || last;
      input.min = String(start);
      input.max = String(last ? 15 : 14 - (rows.length - index - 2));
      if (last) { input.value = '15'; }
      end = Number(input.value);
      row.querySelector('.rg-tier').textContent = start === end ? String(start) : start + ' - ' + (input.value || '…');
      input.setAttribute('aria-label', '第' + (index + 1) + '档 VIP等级上限');
      row.querySelector('.rg-percent').setAttribute('aria-label', '第' + (index + 1) + '档百分比');
      row.querySelector('.rg-multiple').setAttribute('aria-label', '第' + (index + 1) + '档奖励打码倍数');
      row.querySelector('[data-rg-delete-tier]').hidden = readOnly || rows.length === 1;
      start = end + 1;
    });
    byId('rechargeGiftAddTier').disabled = readOnly || rows.length >= 15;
  }
  function createTier(tier) {
    var row = byId('rechargeGiftTiers').firstElementChild.cloneNode(true);
    row.querySelector('.rg-vip-end').value = String(tier.endVip);
    row.querySelector('.rg-percent').value = tier.percent == null ? '' : String(tier.percent);
    row.querySelector('.rg-multiple').value = '';
    return row;
  }
  function validTiers() {
    var rows = byId('rechargeGiftTiers').querySelectorAll('tr');
    var end = 0;
    var valid = true;
    each(rows, function (row) {
      var input = row.querySelector('.rg-vip-end');
      var current = Number(input.value);
      if (!Number.isInteger(current) || current <= end || current > 15) { valid = false; }
      end = current;
    });
    return valid && end === 15;
  }
  function collectRecord() {
    var record = Object.assign({}, original || {});
    delete record.banner;
    delete record.wagerMultiple;
    record.id = activityId;
    record.template = TEMPLATE;
    record.name = byId('rechargeGiftName').value.trim();
    record.title = byId('rechargeGiftTitle').value.trim();
    record.startTime = byId('rechargeGiftStart').value;
    record.longTerm = byId('rgLongTerm').checked;
    record.endTime = record.longTerm ? '' : byId('rechargeGiftEnd').value;
    record.enabled = selected('rechargeGiftStatus') === 'enabled';
    record.visible = !original || original.visible !== false;
    delete record.rewardTarget;
    record.turnoverGameType = byId('rechargeGiftGameType').value;
    record.agentRestriction = { mode: selected('rechargeGiftAgent'), targets: selection.Channels.slice() };
    record.userTagRestriction = { mode: selected('rechargeGiftTag'), tags: selection.Tags.slice() };
    record.participationApps = Array.from(document.querySelectorAll('input[name="rgApp"]:checked'), function (input) { return input.value; });
    record.sameDeviceEnabled = byId('rgDevice').checked;
    record.appType = byId('rgAppType').value;
    record.durationHours = byId('rgDuration').value;
    record.claimMode = selected('rechargeGiftClaim');
    record.rewardMode = selected('rechargeGiftRewardMode');
    record.depositMode = 'cumulative';
    record.trigger = byId('rgTrigger').textContent;
    record.period = byId('rgPeriod').value;
    record.firstRechargeOnly = byId('rechargeGiftFirst').checked;
    record.ipOnce = byId('rechargeGiftIp').checked;
    record.members = selection.Members.slice();
    record.tiers = Array.from(byId('rechargeGiftTiers').rows, function (row) {
      var percent = row.querySelector('.rg-percent').value;
      return { endVip: Number(row.querySelector('.rg-vip-end').value), percent: percent === '' ? '' : Number(percent),
        wagerMultiple: row.querySelector('.rg-multiple').value };
    });
    record.amountTiers = Array.from(byId('rechargeGiftAmountTiers').rows, function (row) {
      var deposit = row.querySelector('.rg-deposit-amount').value;
      var gift = row.querySelector('.rg-gift-amount').value;
      return { depositAmount: deposit === '' ? '' : Number(deposit), giftAmount: gift === '' ? '' : Number(gift),
        wagerMultiple: row.querySelector('.rg-multiple').value };
    });
    record.sort = byId('rechargeGiftSort').value || '0';
    record.intro = byId('rgIntro').value.trim();
    record.description = byId('rechargeGiftDescription').value;
    record.descriptionFormat = 'text';
    return record;
  }

  function amountTierError(tiers) {
    var previous = 0;
    var gap = false;
    for (var i = 0; i < tiers.length; i++) {
      var tier = tiers[i];
      if (tier.depositAmount === '' && tier.giftAmount === '' && tier.wagerMultiple === '') { gap = true; continue; }
      if (gap) { return '请从第一档开始连续填写充值档位。'; }
      if (!(tier.depositAmount > 0 && tier.giftAmount > 0)) { return '请填写第' + (i + 1) + '档的累计充值金额和固定奖励金额。'; }
      if (tier.depositAmount <= previous) { return '第' + (i + 1) + '档充值金额须高于上一档。'; }
      previous = tier.depositAmount;
    }
    return previous ? '' : '请至少配置一个充值档位。';
  }
  function save(event) {
    event.preventDefault();
    if (readOnly || storageFailed) { return; }
    clearError();
    var record = collectRecord();
    if (!record.name) { return fail('请输入活动名称。', byId('rechargeGiftName')); }
    if (!record.title) { return fail('请输入活动标题。', byId('rechargeGiftTitle')); }
    if (!byId('rechargeGiftForm').reportValidity()) { return; }
    if (!record.longTerm && record.endTime <= record.startTime) { return fail('结束时间必须晚于开始时间。', byId('rechargeGiftEnd')); }
    if (record.agentRestriction.mode !== 'unlimited' && !selection.Channels.length) { return fail('请至少选择一个渠道。', byId('rgChannelsSummary').parentNode); }
    if (record.userTagRestriction.mode !== 'unlimited' && !selection.Tags.length) { return fail('请至少选择一个用户标签。', byId('rgTagsSummary').parentNode); }
    if (!record.participationApps.length) { return fail('请至少选择一个参与活动 APP。', document.querySelector('[name="rgApp"]')); }
    if (!window.ActivityAppTypes.isValid(record.appType)) { return fail('请重新选择 APP 类型。', byId('rgAppType')); }
    if (!(Number(record.durationHours) > 0)) { return fail('活动持续时间须大于 0 小时。', byId('rgDuration')); }
    if (!record.members.length) { return fail('请至少选择一类适用人群。', byId('rgMembersSummary').parentNode); }
    var amount = record.rewardMode === 'amount';
    if (!amount && !validTiers()) { return fail('VIP 档位须连续递增并覆盖 VIP1 至 VIP15。'); }
    var error = amount && amountTierError(record.amountTiers);
    if (error) { return fail(error, byId('rechargeGiftAmountTiers').rows[0].querySelector('.rg-deposit-amount')); }
    var message = amount ? '请核对累计充值门槛、固定奖励金额和各档奖励打码倍数。' : '请核对 VIP 范围、赠金比例和各档奖励打码倍数。';
    if (original && original.depositMode === 'single') { message += '\n保存后将从单笔充值改为累计充值。'; }
    modal('保存配置', message, '确认保存', function () { persist(record); });
  }
  var listUrl = LIST_URL + '?activityType=' + encodeURIComponent(TEMPLATE);
  function persist(record) {
    try {
      var records = getRecords();
      var index = records.findIndex(function (item) { return item.id === record.id; });
      if (editId && index < 0) { return fail('该活动已被删除，请返回列表重新选择。'); }
      if (index >= 0) {
        record.visible = records[index].visible !== false;
        if (record.enabled === (original.enabled !== false)) { record.enabled = records[index].enabled !== false; }
        records[index] = record;
      } else { records.push(record); }
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    } catch (error) { return fail('保存失败，请检查浏览器存储权限或剩余空间后重试；当前输入已保留。'); }
    window.location.href = listUrl + '&rechargeGiftSaved=1';
  }
  function loadRecord() {
    if (!editId) { return; }
    original = getRecords().find(function (record) { return record.id === editId; });
    if (!original) { throw new Error('Missing record'); }
    byId('rechargeGiftDialogTitle').textContent = readOnly ? '查看活动' : '编辑活动';
    byId('rechargeGiftName').value = original.name || '';
    byId('rechargeGiftTitle').value = original.title || '';
    byId('rechargeGiftStart').value = original.startTime || '';
    byId('rechargeGiftEnd').value = original.endTime || '';
    byId('rgLongTerm').checked = Boolean(original.longTerm);
    byId('rgDuration').value = original.durationHours || '';
    byId('rgPeriod').value = original.period || '活动期间';
    byId('rechargeGiftSort').value = original.sort == null ? '0' : original.sort;
    byId('rechargeGiftFirst').checked = Boolean(original.firstRechargeOnly);
    byId('rechargeGiftIp').checked = Boolean(original.ipOnce);
    byId('rgDevice').checked = Boolean(original.sameDeviceEnabled);
    setSelected('rechargeGiftStatus', original.enabled === false ? 'disabled' : 'enabled');
    setSelected('rechargeGiftClaim', original.claimMode || 'immediate');
    setSelected('rechargeGiftRewardMode', original.rewardMode === 'amount' ? 'amount' : 'ratio');
    var agent = original.agentRestriction || {};
    var tag = original.userTagRestriction || {};
    setSelected('rechargeGiftAgent', agent.mode || 'unlimited');
    setSelected('rechargeGiftTag', tag.mode || 'unlimited');
    selection.Channels = (agent.targets || []).map(String);
    selection.Tags = (tag.tags || []).map(String);
    selection.Members = original.members || ['全体用户'];
    if (original.participationApps) {
      each(document.querySelectorAll('input[name="rgApp"]'), function (input) { input.checked = original.participationApps.includes(input.value); });
    }
    // Only populated legacy rows inherit the old activity-wide value.
    function restoreMultiple(row, tier, populated) {
      var value = tier.wagerMultiple;
      if (value == null && populated) { value = original.wagerMultiple; }
      row.querySelector('.rg-multiple').value = value == null ? '' : value;
    }
    var rows = byId('rechargeGiftTiers');
    if (original.tiers && original.tiers.length) {
      rows.replaceChildren.apply(rows, original.tiers.map(function (tier) {
        var row = createTier(tier);
        restoreMultiple(row, tier, tier.percent);
        return row;
      }));
    }
    var amountRows = byId('rechargeGiftAmountTiers').rows;
    (original.amountTiers || []).forEach(function (tier, i) {
      if (!amountRows[i]) { return; }
      var row = amountRows[i];
      row.querySelector('.rg-deposit-amount').value = tier.depositAmount == null ? '' : tier.depositAmount;
      row.querySelector('.rg-gift-amount').value = tier.giftAmount == null ? '' : tier.giftAmount;
      restoreMultiple(row, tier, tier.depositAmount);
    });
    if (original.amountTiers && original.amountTiers.length > amountRows.length) {
      storageFailed = true;
      fail('旧配置超过七档，当前仅展示前七档。为保留原有档位，此记录暂不可覆盖。');
    }
    byId('rgIntro').value = original.intro || '';
    var description = original.description || '';
    if (original.descriptionFormat !== 'text') {
      var template = document.createElement('template');
      template.innerHTML = description.replace(/<br\s*\/?>|<\/(p|div|li)>/gi, '\n');
      description = template.content.textContent.trim();
    }
    byId('rechargeGiftDescription').value = description;
  }
  function ready() {
    var form = byId('rechargeGiftForm');
    var master = byId('u3012_input');
    if (!form || !master || !byId('rgModal')) { return; }
    try { loadRecord(); }
    catch (error) { storageFailed = true; fail('无法读取活动，请返回列表检查记录后重试。'); }
    byId('rgIdField').hidden = false;
    byId('rgActivityId').textContent = activityId;
    window.ActivityAppTypes.populateSelect(byId('rgAppType'), original && original.appType);
    if (editId) { master.disabled = true; }
    Object.keys(selection).forEach(summary);
    syncTiers();
    syncForm();
    if (readOnly || storageFailed) {
      each(form.querySelectorAll('input,select,textarea,button:not([data-rg-picker],#rgCopy,#rgTrigger)'), function (input) { input.disabled = true; });
      byId('rechargeGiftSave').hidden = true;
      byId('rechargeGiftDialog').querySelector('.rg-foot [data-rg-close]').textContent = '关闭';
    }
    each(byId('rechargeGiftDialog').querySelectorAll('[data-rg-close]'), function (button) {
      button.addEventListener('click', function () {
        if (readOnly || storageFailed) { window.location.href = listUrl; return; }
        modal('取消编辑', '尚未保存的修改将丢失，确定返回活动列表吗？', '放弃修改', function () { window.location.href = listUrl; });
      });
    });
    var dialog = byId('rgModal');
    dialog.addEventListener('close', function () { dialog.hidden = true; });
    each(dialog.querySelectorAll('[data-rg-dismiss]'), function (button) {
      button.addEventListener('click', function () { dialog.close(); });
    });
    byId('rgConfirm').addEventListener('click', function () {
      dialog.close();
      if (onConfirm) { onConfirm(); }
    });
    byId('rgSearch').addEventListener('input', renderOptions);
    byId('rgClear').addEventListener('click', function () { draft.clear(); renderOptions(); });
    byId('rgOptions').addEventListener('change', function (event) {
      var input = event.target;
      if (input.checked) { draft.add(input.value); } else { draft.delete(input.value); }
      byId('rgSelection').textContent = '已选 ' + draft.size + ' 项';
    });
    byId('rgTrigger').addEventListener('click', function () {
      modal('活动触发方式', '累计充值达到配置档位', '');
    });
    byId('rgCopy').addEventListener('click', async function () {
      try {
        await navigator.clipboard.writeText(activityId);
        byId('rgCopy').textContent = '已复制';
      } catch (error) { window.prompt('请复制活动 ID', activityId); }
    });
    form.addEventListener('submit', save);
    form.addEventListener('change', function () { syncForm(); });
    form.addEventListener('input', function (event) {
      if (storageFailed) { return; }
      clearError();
      if (event.target.classList.contains('rg-vip-end')) { syncTiers(); }
    });
    form.addEventListener('click', function (event) {
      var button = event.target.closest('button');
      if (!button) { return; }
      if (button.hasAttribute('data-rg-picker')) { selectAudience(button.dataset.rgPicker); }
      if (!readOnly && button.hasAttribute('data-rg-delete-tier')) { button.closest('tr').remove(); syncTiers(); }
    });
    byId('rechargeGiftAddTier').addEventListener('click', function () {
      if (readOnly) { return; }
      if (!validTiers()) { return fail('请先调整当前档位的 VIP 等级上限。'); }
      var rows = byId('rechargeGiftTiers').querySelectorAll('tr');
      if (rows.length >= 15) { return; }
      var last = rows[rows.length - 1];
      var start = rows.length > 1 ? Number(rows[rows.length - 2].querySelector('.rg-vip-end').value) + 1 : 1;
      if (start >= 15) { return fail('VIP15 已占满，请先调小前一档 VIP 等级上限。'); }
      last.querySelector('.rg-vip-end').value = String(start);
      byId('rechargeGiftTiers').appendChild(createTier({ endVip: 15, percent: '' }));
      syncTiers(); clearError();
    });
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', ready); }
  else { ready(); }
})();
