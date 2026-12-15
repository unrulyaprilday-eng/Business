(function () {
  'use strict';
  var STORAGE_KEY = 'promoWeeklyCardActivities';
  var MAX_TIERS = 7;
  var LIST_URL = '优惠活动列表.html';
  var editId = new URLSearchParams(window.location.search).get('weeklyCardId');
  var original = null;
  var invalidEdit = false;
  var form, rows, tierTemplate, dayTemplate, addDialog, savedDialog;
  var currentLanguage = 'en';
  var locales = {};
  var selection = { channels: [], tags: [], agents: [], gameTypes: [] };
  var games = ['小游戏', '彩票', '电子', '棋牌', '捕鱼', '视讯', '体育'];
  var pickers = {};
  var imageState = { Banner: { source: '', busy: false, version: 0 }, Detail: { source: '', busy: false, version: 0 } };

  function byId(id) { return document.getElementById(id); }
  function each(nodes, callback) { Array.prototype.forEach.call(nodes, callback); }
  function all(root, selector) { return Array.from(root.querySelectorAll(selector)); }
  function mode(name) { return form.elements.namedItem(name).value; }
  function fail(message, control) {
    var error = addDialog.open ? addDialog.querySelector('.wc-error') : byId('weeklyCardError');
    error.textContent = message;
    error.hidden = false;
    if (control) {
      control.setAttribute('aria-invalid', 'true');
      control.focus({ preventScroll: true });
      control.scrollIntoView({ block: 'center', inline: 'nearest' });
    } else { error.scrollIntoView({ block: 'nearest' }); }
    return false;
  }
  function clearError() {
    var root = addDialog.open ? addDialog : form;
    if (!invalidEdit) { root.querySelector('.wc-error').hidden = true; }
    each(root.querySelectorAll('[aria-invalid]'), function (node) { node.removeAttribute('aria-invalid'); });
  }
  function getRecords() {
    var records = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]');
    if (!Array.isArray(records) || records.some(function (item) { return !item || typeof item.id !== 'string' || !item.id; })) {
      throw new Error('Invalid weekly card storage');
    }
    return records;
  }
  function amountCents(value, positive) {
    if (value == null || String(value).trim() === '') { return null; }
    var amount = Number(value);
    var cents = Math.round(amount * 100);
    if (!Number.isFinite(amount) || amount < 0 || (positive && amount === 0) || !Number.isSafeInteger(cents) || Math.abs(amount * 100 - cents) > 0.000001) { return null; }
    return cents;
  }
  function totalCents(values) {
    var total = 0;
    for (var index = 0; index < values.length; index++) {
      var cents = amountCents(values[index], false);
      if (cents === null) { return null; }
      total += cents;
    }
    return Number.isSafeInteger(total) ? total : null;
  }
  function formatCents(cents) { return cents === null ? '—' : (cents / 100).toLocaleString('en-US', { maximumFractionDigits: 2 }); }

  function catalog(kind) {
    if (kind === 'gameTypes') { return games.map(function (name) { return { id: name, name: name }; }); }
    try {
      var items = kind === 'channels'
        ? (JSON.parse(localStorage.getItem('business.channel-management.v1') || '{}').channels || [])
        : window.MemberTagStore.getTags();
      return items.filter(function (item) {
        return item && item.id != null && item.name && item.status !== 'disabled' && item.enabled !== false;
      }).map(function (item) {
        return { id: String(item.id), name: item.name + (kind === 'channels' && item.code ? '（' + item.code + '）' : '') };
      });
    } catch (error) { return []; }
  }
  function closePickers() {
    Object.values(pickers).forEach(function (picker) { picker.close(); });
  }
  function bindPicker(row) {
    var kind = row.dataset.wcPicker;
    var trigger = row.querySelector('.wc-trigger');
    var placeholder = trigger.textContent;
    var panel = row.querySelector('.wc-dropdown');
    var search = panel.querySelector('input');
    var options = panel.querySelector('.wc-choices');
    var items;
    function summarize() {
      var labels = selection[kind].map(function (id) {
        var item = items.find(function (entry) { return entry.id === id; });
        return item ? item.name : id + '（当前不可用）';
      });
      trigger.title = labels.join('、');
      trigger.textContent = labels.length > 2 ? labels.slice(0, 2).join('、') + ' 等 ' + labels.length + ' 项' : trigger.title || placeholder;
      trigger.classList.toggle('wc-empty', !labels.length);
    }
    function render() {
      var query = search.value.trim().toLowerCase();
      options.replaceChildren();
      items.forEach(function (item) {
        if (!(item.id + ' ' + item.name).toLowerCase().includes(query)) { return; }
        var label = document.createElement('label');
        var box = document.createElement('input');
        box.type = 'checkbox';
        box.value = item.id;
        box.checked = selection[kind].includes(item.id);
        label.append(box, item.name);
        options.appendChild(label);
      });
      if (!options.children.length) {
        options.textContent = items.length ? '没有匹配的选项' : kind === 'channels' ? '渠道管理暂无可用渠道' : '用户标签管理暂无可用标签';
      }
    }
    function refresh() {
      items = catalog(kind);
      selection[kind].forEach(function (id) {
        if (!items.some(function (entry) { return entry.id === id; })) { items.push({ id: id, name: id + '（当前不可用）' }); }
      });
      summarize();
    }
    function close() { panel.hidden = true; trigger.setAttribute('aria-expanded', 'false'); }
    trigger.onclick = function () {
      var open = panel.hidden;
      closePickers();
      if (!open) { return; }
      search.value = '';
      refresh();
      render();
      panel.hidden = false;
      trigger.setAttribute('aria-expanded', 'true');
      search.focus();
    };
    search.oninput = render;
    options.onchange = function (event) {
      var box = event.target;
      if (box.checked) { selection[kind].push(box.value); }
      else { selection[kind] = selection[kind].filter(function (id) { return id !== box.value; }); }
      summarize();
    };
    panel.querySelector('[data-wc-done]').onclick = function () { close(); trigger.focus(); };
    panel.onkeydown = function (event) {
      if (event.key === 'Enter' && event.target === search) { event.preventDefault(); }
      if (event.key === 'Escape') { close(); trigger.focus(); }
    };
    pickers[kind] = { row: row, trigger: trigger, close: close };
    refresh();
  }
  function renderAgents() {
    var list = byId('wcAgentList');
    list.replaceChildren();
    selection.agents.forEach(function (id) {
      var token = document.createElement('button');
      token.type = 'button';
      token.textContent = id + ' ×';
      token.setAttribute('aria-label', '移除总代 ' + id);
      token.onclick = function () {
        selection.agents = selection.agents.filter(function (item) { return item !== id; });
        renderAgents();
      };
      list.appendChild(token);
    });
  }
  function addAgent() {
    var input = byId('wcAgentInput');
    var id = input.value.trim();
    if (id && !selection.agents.includes(id)) { selection.agents.push(id); renderAgents(); }
    input.value = '';
    clearError();
  }
  function syncLimits() {
    var agent = mode('wcAgentMode');
    pickers.channels.row.hidden = !agent.endsWith('Channel');
    byId('wcAgents').hidden = !agent.endsWith('Agent');
    pickers.tags.row.hidden = mode('wcTagMode') === 'unlimited';
    byId('wcDeviceField').hidden = byId('wcDeviceHelp').hidden = byId('wcDeviceLimit').disabled = !byId('wcDeviceEnabled').checked;
    closePickers();
  }

  function field(root, key) { return root.querySelector('[data-wc-key="' + key + '"]'); }
  function fillFields(root, values) {
    each(root.querySelectorAll('[data-wc-key]'), function (input) {
      var value = values[input.dataset.wcKey];
      if (value != null) { input.value = value; }
    });
  }
  function readFields(root) {
    var values = {};
    each(root.querySelectorAll('[data-wc-key]'), function (input) { values[input.dataset.wcKey] = input.value; });
    return values;
  }
  function calculate(tier) {
    var daily = totalCents(all(tier, '[data-wc-key="reward"]').map(function (input) { return input.value; }));
    var immediate = amountCents(field(tier, 'immediateReward').value, false);
    var total = daily !== null && immediate !== null && Number.isSafeInteger(daily + immediate) ? daily + immediate : null;
    tier.querySelector('.wc-daily-total').textContent = formatCents(daily);
    tier.querySelector('.wc-grand-total').textContent = formatCents(total);
    return total;
  }
  function renumber() {
    var count = rows.children.length;
    each(rows.children, function (tier, index) {
      var title = '档位 ' + (index + 1);
      tier.querySelector('h4').textContent = title;
      var remove = tier.querySelector('[data-wc-remove]');
      remove.disabled = count <= 1;
      remove.setAttribute('aria-label', '移除' + title);
    });
    byId('weeklyCardTierCount').textContent = '已配置 ' + count + ' / ' + MAX_TIERS + ' 档';
    byId('weeklyCardAddTier').disabled = count >= MAX_TIERS;
  }
  function appendTier(data) {
    var tier = tierTemplate.cloneNode(true);
    var legacyMultiple = original && original.wagerMultiple;
    fillFields(tier.querySelector('.wc-tier-top'), {
      purchaseAmount: data.purchaseAmount ?? data.deposit,
      immediateReward: data.immediateReward,
      immediateWagerMultiple: data.immediateWagerMultiple ?? legacyMultiple
    });
    for (var day = 1; day <= 7; day++) {
      var item = (data.dailyRewards || []).find(function (entry) { return entry && Number(entry.day) === day; }) || {};
      var card = dayTemplate.cloneNode(true);
      card.querySelector('h5').textContent = '第 ' + day + ' 天';
      fillFields(card, Object.assign({}, item, { wagerMultiple: item.wagerMultiple ?? legacyMultiple }));
      tier.querySelector('.wc-days').appendChild(card);
    }
    rows.appendChild(tier);
    calculate(tier);
    return tier;
  }
  function readTier(tier, index) {
    var data = readFields(tier.querySelector('.wc-tier-top'));
    data.tierNumber = index + 1;
    data.dailyRewards = all(tier, '.wc-day').map(function (day, i) {
      return Object.assign({ day: i + 1 }, readFields(day));
    });
    return data;
  }
  function checkFields(root, prefix, previous) {
    return all(root, '[data-wc-key]').every(function (input) {
      var key = input.dataset.wcKey;
      var label = prefix + input.parentNode.firstChild.textContent;
      if (key === 'wagerMultiple' || key === 'immediateWagerMultiple') {
        if (input.value === '' || !Number.isFinite(+input.value) || +input.value < 0) { return fail(label + '须为非负数。', input); }
      } else {
        var purchase = key === 'purchaseAmount';
        var cents = amountCents(input.value, purchase);
        if (cents === null) { return fail(label + (purchase ? '须大于 0' : '须为非负数') + '，最多两位小数。', input); }
        if (purchase && cents <= previous) { return fail(label + '须高于上一档。', input); }
      }
      return true;
    });
  }
  function openAdd() {
    if (rows.children.length >= MAX_TIERS) { return; }
    byId('wcAddForm').reset();
    byId('wcAddHint').textContent = '确认添加后进入 ' + (rows.children.length + 1) + ' / 7 档配置状态。';
    addDialog.hidden = false;
    addDialog.showModal();
    clearError();
  }
  function submitAdd(event) {
    event.preventDefault();
    if (rows.children.length >= MAX_TIERS) { return; }
    var lastAmount = amountCents(field(rows.lastElementChild, 'purchaseAmount').value, true);
    clearError();
    if (!checkFields(addDialog, '新增档位的', lastAmount || 0)) { return; }
    var tier = appendTier(readFields(addDialog));
    renumber();
    addDialog.close();
    clearError();
    tier.scrollIntoView({ block: 'start' });
    field(tier, 'reward').focus({ preventScroll: true });
  }

  function sanitizeDescription(html) {
    var template = document.createElement('template');
    var allowed = { P: true, BR: true, STRONG: true, B: true, EM: true, I: true, U: true, UL: true, OL: true, LI: true, H2: true, H3: true, BLOCKQUOTE: true };
    template.innerHTML = html || '';
    function clean(parent) {
      Array.prototype.slice.call(parent.childNodes).forEach(function (node) {
        if (node.nodeType !== 1) { if (node.nodeType !== 3) { node.remove(); } return; }
        if (!allowed[node.tagName]) {
          if (/^(SCRIPT|STYLE|IFRAME|OBJECT|SVG|MATH)$/.test(node.tagName)) { node.remove(); return; }
          clean(node);
          while (node.firstChild) { parent.insertBefore(node.firstChild, node); }
          node.remove();
          return;
        }
        each(Array.prototype.slice.call(node.attributes), function (attribute) { node.removeAttribute(attribute.name); });
        clean(node);
      });
    }
    clean(template.content);
    return template.innerHTML;
  }
  function syncLongTerm() {
    var input = byId('weeklyCardEndTime');
    var enabled = byId('weeklyCardLongTerm').checked;
    if (enabled) {
      if (input.value) { input.dataset.longTermFallback = input.value; }
      input.value = '';
    } else if (!input.value) { input.value = input.dataset.longTermFallback || ''; }
    input.disabled = enabled;
    input.required = !enabled;
  }
  function setImage(kind, source) {
    var preview = byId('weeklyCard' + kind + 'Preview');
    imageState[kind].source = source || '';
    if (source) { preview.src = source; } else { preview.removeAttribute('src'); }
    preview.hidden = !source;
    document.querySelector('[data-wc-remove-image="' + kind + '"]').hidden = !source;
  }
  function uploadImage(kind, file) {
    if (!file) { return; }
    var state = imageState[kind];
    var version = ++state.version;
    var max = kind === 'Banner' ? 500 * 1024 : 1024 * 1024;
    state.busy = false;
    if (!new RegExp('^image/(png|jpeg|webp)$').test(file.type) || file.size > max) { return fail('请上传 JPG、PNG 或 WebP 图片；Banner 最大500KB，内页图最大1MB。'); }
    state.busy = true;
    var reader = new FileReader();
    function imageError() { if (version === state.version) { state.busy = false; fail('图片读取失败，请更换有效图片。'); } }
    reader.onerror = imageError;
    reader.onload = function () {
      if (version !== state.version) { return; }
      var preview = new Image();
      preview.onerror = imageError;
      preview.onload = function () {
        if (version !== state.version) { return; }
        state.busy = false;
        setImage(kind, reader.result);
        clearError();
      };
      preview.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  function saveLocale() {
    locales[currentLanguage] = {
      bannerImage: imageState.Banner.source,
      detailImage: imageState.Detail.source,
      descriptionHtml: sanitizeDescription(byId('weeklyCardDescription').innerHTML)
    };
  }
  function displayLocale(language) {
    currentLanguage = language;
    var data = locales[language] || {};
    each(form.querySelectorAll('[data-wc-language]'), function (button) {
      button.setAttribute('aria-pressed', String(button.dataset.wcLanguage === language));
    });
    ['Banner', 'Detail'].forEach(function (kind) {
      var image = data[kind === 'Banner' ? 'bannerImage' : 'detailImage'];
      setImage(kind, /^data:image\/(png|jpeg|webp);base64,/i.test(image) ? image : '');
    });
    byId('weeklyCardDescription').innerHTML = sanitizeDescription(data.descriptionHtml);
  }
  function imagesReady() {
    return (!imageState.Banner.busy && !imageState.Detail.busy) || fail('图片正在读取，请稍后操作。');
  }
  function validate() {
    if (!byId('weeklyCardName').value.trim()) { return fail('请输入活动名称。', byId('weeklyCardName')); }
    if (!pickers.channels.row.hidden && !selection.channels.length) { return fail('请至少选择一个渠道。', pickers.channels.trigger); }
    if (!byId('wcAgents').hidden) {
      addAgent();
      if (!selection.agents.length) { return fail('请至少添加一个总代 ID。', byId('wcAgentInput')); }
    }
    if (!pickers.tags.row.hidden && !selection.tags.length) { return fail('请至少选择一个用户标签。', pickers.tags.trigger); }
    if (!form.querySelector('[name="wcApps"]:checked')) { return fail('请至少选择一个参与活动 APP。', form.querySelector('[name="wcApps"]')); }
    var limit = byId('wcDeviceLimit');
    if (!limit.disabled && (!/^\d+$/.test(limit.value) || !Number.isSafeInteger(+limit.value))) {
      return fail('同设备有效持卡账号上限须为非负整数，0 表示不限。', limit);
    }
    var appType = byId('wcAppType');
    if (!window.ActivityAppTypes.isValid(appType.value)) { return fail('请选择有效的 APP 类型。', appType); }
    if (!selection.gameTypes.length) { return fail('请至少选择一个打码适用游戏类型。', pickers.gameTypes.trigger); }
    var start = byId('weeklyCardStartTime');
    var end = byId('weeklyCardEndTime');
    if (!start.value) { return fail('请选择活动开始时间。', start); }
    if (!end.disabled && (!end.value || end.valueAsNumber <= start.valueAsNumber)) {
      return fail('活动结束时间须晚于开始时间，或选择长期有效。', end);
    }
    if (!rows.children.length || rows.children.length > MAX_TIERS) { return fail('周卡需配置 1 至 7 档。', rows); }
    var previous = 0;
    for (var index = 0; index < rows.children.length; index++) {
      var tier = rows.children[index];
      var prefix = '第 ' + (index + 1) + ' 档';
      if (!checkFields(tier.querySelector('.wc-tier-top'), prefix, previous)) { return false; }
      previous = amountCents(field(tier, 'purchaseAmount').value, true);
      var days = all(tier, '.wc-day');
      if (days.length !== 7) { return fail(prefix + '需配置完整的 7 日奖励。', tier); }
      if (!days.every(function (day, i) { return checkFields(day, prefix + '第 ' + (i + 1) + ' 天的'); })) { return false; }
      if (calculate(tier) === null) { return fail(prefix + '奖励合计超出可处理范围。', field(tier, 'immediateReward')); }
    }
    var title = byId('weeklyCardTitle');
    if (!title.value.trim()) { return fail('请输入活动标题。', title); }
    var sort = byId('weeklyCardSort');
    if (!/^\d+$/.test(sort.value) || !Number.isSafeInteger(+sort.value)) { return fail('排序须为非负整数。', sort); }
    return true;
  }
  function collectRecord() {
    saveLocale();
    var agent = mode('wcAgentMode');
    var tags = mode('wcTagMode');
    var record = Object.assign({}, original, {
      id: editId || 'weekly-card-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8),
      version: (Number(original && original.version) || 0) + 1,
      template: '周卡', name: byId('weeklyCardName').value.trim(), title: byId('weeklyCardTitle').value.trim(),
      sort: byId('weeklyCardSort').value, enabled: mode('wcStatus') === 'enabled',
      agentRestriction: { mode: agent, targets: agent === 'unlimited' ? [] : selection[agent.endsWith('Agent') ? 'agents' : 'channels'] },
      userTagRestriction: { mode: tags, tags: tags === 'unlimited' ? [] : selection.tags },
      participationApps: all(form, '[name="wcApps"]:checked').map(function (box) { return box.value; }),
      sameIpOnce: byId('weeklyCardSameIpOnce').checked,
      sameWithdrawalAccountOnce: byId('weeklyCardWithdrawalAccountOnce').checked,
      sameDeviceEnabled: byId('wcDeviceEnabled').checked,
      sameDeviceLimit: byId('wcDeviceLimit').disabled ? 0 : Number(byId('wcDeviceLimit').value),
      appType: byId('wcAppType').value, gameTypes: selection.gameTypes,
      startTime: byId('weeklyCardStartTime').value, endTime: byId('weeklyCardEndTime').value,
      endTimeFallback: byId('weeklyCardEndTime').dataset.longTermFallback || '',
      longTerm: byId('weeklyCardLongTerm').checked,
      dayBoundary: 'site-local-calendar-day', tiers: Array.from(rows.children, readTier), locales: locales
    });
    // 旧版只有一份展示内容和统一倍数，新版以语言和奖励项为准。
    delete record.bannerImage;
    delete record.detailImage;
    delete record.descriptionHtml;
    delete record.wagerMultiple;
    delete record.resetTime;
    delete record.rewardTarget;
    return record;
  }
  function saveActivity() {
    if (invalidEdit) { return fail('未能载入原活动，请返回活动列表重新打开。'); }
    if (addDialog.open || savedDialog.open) { return; }
    clearError();
    closePickers();
    if (!imagesReady() || !validate()) { return; }
    var record = collectRecord();
    try {
      var records = getRecords();
      var index = records.findIndex(function (item) { return item.id === record.id; });
      if (editId && index < 0) { return fail('该活动已不存在，请返回列表重试。'); }
      if (index < 0) { records.unshift(record); } else { records[index] = record; }
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    } catch (error) { return fail('保存失败，请检查本地存储权限、数据或剩余空间。当前配置已保留。'); }
    byId('wcSavedId').textContent = record.id;
    savedDialog.hidden = false;
    savedDialog.showModal();
  }
  function loadActivity() {
    if (!editId) {
      appendTier({});
      appendTier({});
      return;
    }
    try {
      original = getRecords().find(function (item) { return item.id === editId; });
      if (!original || !Array.isArray(original.tiers) || !original.tiers.length) { throw new Error('Invalid record'); }
      byId('wcActivityId').textContent = editId;
      byId('wcCopyId').hidden = false;
      var fields = { Name: 'name', Title: 'title', StartTime: 'startTime', EndTime: 'endTime', Sort: 'sort' };
      Object.keys(fields).forEach(function (suffix) { byId('weeklyCard' + suffix).value = original[fields[suffix]] ?? ''; });
      byId('weeklyCardEndTime').dataset.longTermFallback = original.endTimeFallback || original.endTime || '';
      byId('weeklyCardLongTerm').checked = !!original.longTerm;
      byId('weeklyCardSameIpOnce').checked = !!original.sameIpOnce;
      byId('weeklyCardWithdrawalAccountOnce').checked = !!original.sameWithdrawalAccountOnce;
      byId('wcDeviceEnabled').checked = !!original.sameDeviceEnabled;
      byId('wcDeviceLimit').value = original.sameDeviceLimit ?? 0;
      form.elements.wcStatus.value = original.enabled === false ? 'disabled' : 'enabled';
      var agent = original.agentRestriction || {};
      var tags = original.userTagRestriction || {};
      form.elements.wcAgentMode.value = agent.mode || 'unlimited';
      form.elements.wcTagMode.value = tags.mode || 'unlimited';
      selection[(agent.mode || '').endsWith('Agent') ? 'agents' : 'channels'] = (agent.targets || []).map(String);
      selection.tags = (tags.tags || []).map(String);
      selection.gameTypes = Array.isArray(original.gameTypes) ? original.gameTypes.slice() : games.slice();
      if (Array.isArray(original.participationApps)) {
        each(form.querySelectorAll('[name="wcApps"]'), function (box) { box.checked = original.participationApps.includes(box.value); });
      }
      locales = original.locales || { en: {
        bannerImage: original.bannerImage, detailImage: original.detailImage, descriptionHtml: original.descriptionHtml
      } };
      original.tiers.forEach(appendTier);
    } catch (error) {
      invalidEdit = true;
      fail('活动不存在或数据异常，请返回活动列表后重新打开。');
    }
  }
  function bindNav() {
    var panel = byId('u6_state9');
    var links = all(form, '[data-wc-jump]');
    links.forEach(function (link) {
      link.onclick = function () { byId(link.dataset.wcJump).scrollIntoView({ block: 'start' }); };
    });
    panel.addEventListener('scroll', function () {
      var top = panel.getBoundingClientRect().top + 64;
      var current = links.filter(function (link) { return byId(link.dataset.wcJump).getBoundingClientRect().top <= top; }).pop() || links[0];
      if (panel.scrollTop + panel.clientHeight >= panel.scrollHeight - 1) { current = links[links.length - 1]; }
      links.forEach(function (link) {
        if (link === current) { link.setAttribute('aria-current', 'true'); } else { link.removeAttribute('aria-current'); }
      });
    }, { passive: true });
  }
  function ready() {
    form = byId('weeklyCardForm');
    rows = byId('weeklyCardTierRows');
    addDialog = byId('wcAddDialog');
    savedDialog = byId('wcSavedDialog');
    if (!form || form.dataset.wcBound || !rows || !rows.firstElementChild || !addDialog || !savedDialog) { return; }
    form.dataset.wcBound = 'true';
    tierTemplate = rows.removeChild(rows.firstElementChild);
    dayTemplate = tierTemplate.querySelector('.wc-day');
    dayTemplate.remove();
    loadActivity();
    renumber();
    displayLocale(currentLanguage);
    window.ActivityAppTypes.populateSelect(byId('wcAppType'), original && original.appType);
    each(form.querySelectorAll('[data-wc-picker]'), bindPicker);
    renderAgents();
    syncLimits();
    syncLongTerm();
    bindNav();
    byId('weeklyCardLongTerm').onchange = syncLongTerm;
    byId('wcDeviceEnabled').onchange = syncLimits;
    each(form.querySelectorAll('[name="wcAgentMode"],[name="wcTagMode"]'), function (radio) { radio.onchange = syncLimits; });
    byId('wcAddAgent').onclick = addAgent;
    byId('wcAgentInput').onkeydown = function (event) {
      if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); addAgent(); }
    };
    byId('wcCopyId').onclick = async function () {
      try { await navigator.clipboard.writeText(editId); byId('wcCopyStatus').textContent = '已复制'; }
      catch (error) { byId('wcCopyStatus').textContent = '请手动复制活动 ID'; }
    };
    document.addEventListener('click', function (event) {
      if (!event.target.closest('.wc-picker')) { closePickers(); }
    });
    byId('weeklyCardAddTier').onclick = openAdd;
    byId('wcAddForm').onsubmit = submitAdd;
    addDialog.oninput = clearError;
    addDialog.onclose = function () { addDialog.hidden = true; };
    each(addDialog.querySelectorAll('[data-wc-cancel]'), function (button) { button.onclick = function () { addDialog.close(); }; });
    savedDialog.onclose = function () { window.location.href = LIST_URL + '?weeklyCardSaved=1'; };
    each(savedDialog.querySelectorAll('[data-wc-return]'), function (button) { button.onclick = function () { savedDialog.close(); }; });
    form.addEventListener('submit', function (event) { event.preventDefault(); saveActivity(); });
    form.addEventListener('input', function (event) {
      var tier = event.target.closest('.wc-tier');
      if (tier) { calculate(tier); }
      clearError();
    });
    form.addEventListener('click', function (event) {
      var button = event.target.closest('button');
      if (!button) { return; }
      if (button.hasAttribute('data-wc-remove') && rows.children.length > 1) {
        button.closest('.wc-tier').remove();
        renumber();
        clearError();
      }
      if (button.dataset.wcLanguage && button.dataset.wcLanguage !== currentLanguage && imagesReady()) {
        saveLocale();
        displayLocale(button.dataset.wcLanguage);
      }
      if (button.hasAttribute('data-wc-upload')) { byId('weeklyCard' + button.getAttribute('data-wc-upload') + 'File').click(); }
      if (button.hasAttribute('data-wc-remove-image')) {
        var kind = button.getAttribute('data-wc-remove-image');
        imageState[kind].version++; imageState[kind].busy = false; setImage(kind, '');
      }
    });
    ['Banner', 'Detail'].forEach(function (kind) {
      var input = byId('weeklyCard' + kind + 'File');
      input.addEventListener('change', function () { uploadImage(kind, input.files && input.files[0]); input.value = ''; });
    });
    each(form.querySelectorAll('[data-wc-command]'), function (button) {
      button.addEventListener('mousedown', function (event) { event.preventDefault(); });
      button.addEventListener('click', function () { byId('weeklyCardDescription').focus(); document.execCommand(button.getAttribute('data-wc-command'), false, null); });
    });
    byId('weeklyCardDescription').addEventListener('paste', function (event) {
      event.preventDefault();
      if (event.clipboardData) { document.execCommand('insertText', false, event.clipboardData.getData('text/plain')); }
    });
    ['u4', 'u5', 'u1'].forEach(function (id, index) {
      var button = byId(id);
      if (!button) { return; }
      button.addEventListener('click', function (event) {
        if (!document.body.classList.contains('weekly-card-template-active')) { return; }
        event.preventDefault(); event.stopImmediatePropagation();
        if (index === 0) { saveActivity(); } else { window.location.href = LIST_URL; }
      }, true);
    });
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', ready); } else { ready(); }
})();
