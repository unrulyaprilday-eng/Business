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
  var CHANNEL_CONFIG_KEY = 'business.channel-management.v1';
  var SUPPORTED_LOCALES = [
    { value: 'en', label: 'English' },
    { value: 'pt', label: 'Português' },
    { value: 'es', label: 'Español' }
  ];
  var params = new URLSearchParams(window.location.search);
  var editId = params.get('specialPackId');
  var original = null;
  var draftActivityId = '';
  var invalidEdit = false;
  var selection = { channels: [], tags: [], games: ['slot-games', 'live-games'] };
  var selectionCatalog = { channels: [], tags: [], games: GAME_OPTIONS.slice() };
  var restrictionModes = { agent: 'unlimited', tags: 'unlimited' };
  var activeLocale = 'en';
  var languageDrafts = Object.create(null);
  var pendingLocaleImages = Object.create(null);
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
    return 'Daily, weekly, and monthly packs are available for their configured durations.\nBuy a single tier, or use the group price for one-click purchase when enabled.\nBonus amounts generate wagering requirements based on each tier’s multiplier and the eligible games.\nSuccessful delayed payments are settled under the reward rules saved with the order.';
  }
  function textFromLegacyHtml(value) {
    return String(value || '').replace(/<\/(?:li|p|div)>/gi, '\n').replace(/<br\s*\/?\s*>/gi, '\n').replace(/<[^>]*>/g, '').replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').trim();
  }
  function localeDraft(locale) {
    if (!languageDrafts[locale]) { languageDrafts[locale] = { title: '', body: '', image: '' }; }
    return languageDrafts[locale];
  }
  function saveCurrentLocale() {
    var content = localeDraft(activeLocale);
    content.title = byId('specialPackDescriptionHeading').value;
    content.body = byId('specialPackDescriptionBody').value;
  }
  function renderLocaleImage() {
    var source = localeDraft(activeLocale).image;
    var preview = byId('specialPackLocaleImagePreview');
    if (source) { preview.setAttribute('src', source); } else { preview.removeAttribute('src'); }
    preview.hidden = !source;
    byId('specialPackLocaleImageEmpty').hidden = Boolean(source);
    byId('specialPackLocaleImageRemove').hidden = !source;
  }
  function syncLocaleTabs() {
    all('[data-sp-locale-tab]').forEach(function (button) {
      var active = button.getAttribute('data-sp-locale-tab') === activeLocale;
      button.setAttribute('aria-selected', String(active));
      button.classList.toggle('is-active', active);
      button.tabIndex = active ? 0 : -1;
    });
  }
  function showLocale(locale) {
    activeLocale = locale;
    var content = localeDraft(locale);
    setField('specialPackDescriptionHeading', content.title);
    setField('specialPackDescriptionBody', content.body);
    renderLocaleImage();
    syncLocaleTabs();
  }
  function initLocalizedContent(record) {
    var localized = record && record.localizedContent;
    var hasLocalized = localized && typeof localized === 'object' && !Array.isArray(localized);
    var description = record && record.description && typeof record.description === 'object' ? record.description : {};
    var legacyTitle = description.title || record && (record.descriptionTitle || record.title) || 'Special Offer Gift Packs';
    var legacyBody = description.body || record && record.descriptionBody || (record && typeof record.description === 'string' ? record.description : '') || textFromLegacyHtml(record && record.descriptionHtml);
    languageDrafts = Object.create(null);
    SUPPORTED_LOCALES.forEach(function (locale) {
      var source = hasLocalized && localized[locale.value] && typeof localized[locale.value] === 'object' ? localized[locale.value] : {};
      var body = typeof source.body === 'string' ? source.body : typeof source.intro === 'string' ? source.intro : textFromLegacyHtml(source.descriptionHtml);
      languageDrafts[locale.value] = {
        title: typeof source.title === 'string' ? source.title : '',
        body: body || '',
        image: /^data:image\/(png|jpeg|webp);base64,/i.test(source.image || '') ? source.image : ''
      };
    });
    if (!languageDrafts.en.title) { languageDrafts.en.title = legacyTitle; }
    if (!languageDrafts.en.body) { languageDrafts.en.body = legacyBody || defaultDescription(); }
    if (!languageDrafts.en.image && record) {
      var legacyImage = record.bannerImage || record.detailImage || '';
      if (/^data:image\/(png|jpeg|webp);base64,/i.test(legacyImage)) { languageDrafts.en.image = legacyImage; }
    }
    activeLocale = 'en';
    showLocale(activeLocale);
  }
  function uploadLocaleImage(file) {
    if (!file) { return; }
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 500 * 1024) {
      fail('请上传 JPG、PNG 或 WebP 图片，单张最大 500 KB。'); return;
    }
    var locale = activeLocale, reader = new FileReader();
    pendingLocaleImages[locale] = reader;
    reader.onload = function () {
      if (pendingLocaleImages[locale] !== reader) { return; }
      delete pendingLocaleImages[locale];
      var source = String(reader.result || '');
      if (!/^data:image\/(png|jpeg|webp);base64,/i.test(source)) { fail('图片读取失败，请更换有效图片后重试。'); return; }
      localeDraft(locale).image = source;
      if (locale === activeLocale) { renderLocaleImage(); }
      clearError();
    };
    reader.onerror = function () {
      if (pendingLocaleImages[locale] !== reader) { return; }
      delete pendingLocaleImages[locale];
      fail('图片读取失败，请更换有效图片后重试。');
    };
    reader.readAsDataURL(file);
  }
  function bindLocaleContent() {
    all('[data-sp-locale-tab]').forEach(function (button) {
      button.addEventListener('click', function () {
        var locale = button.getAttribute('data-sp-locale-tab');
        if (!SUPPORTED_LOCALES.some(function (item) { return item.value === locale; })) { return; }
        saveCurrentLocale(); showLocale(locale); clearError();
      });
      button.addEventListener('keydown', function (event) {
        var tabs = all('[data-sp-locale-tab]'), index = tabs.indexOf(button);
        var next = event.key === 'ArrowRight' ? (index + 1) % tabs.length : event.key === 'ArrowLeft' ? (index + tabs.length - 1) % tabs.length : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : -1;
        if (next >= 0) { event.preventDefault(); tabs[next].focus(); tabs[next].click(); }
      });
    });
    byId('specialPackDescriptionHeading').addEventListener('input', saveCurrentLocale);
    byId('specialPackDescriptionBody').addEventListener('input', saveCurrentLocale);
    var imageInput = byId('specialPackLocaleImageFile');
    byId('specialPackLocaleImageUpload').addEventListener('click', function () { imageInput.click(); });
    imageInput.addEventListener('change', function () { uploadLocaleImage(imageInput.files && imageInput.files[0]); imageInput.value = ''; });
    byId('specialPackLocaleImageRemove').addEventListener('click', function () {
      if (pendingLocaleImages[activeLocale]) {
        if (typeof pendingLocaleImages[activeLocale].abort === 'function') { pendingLocaleImages[activeLocale].abort(); }
        delete pendingLocaleImages[activeLocale];
      }
      localeDraft(activeLocale).image = ''; imageInput.value = ''; renderLocaleImage(); clearError();
    });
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
  function makeActivityId(records) {
    var used = Object.create(null);
    (records || []).forEach(function (record) {
      if (!record) { return; }
      if (record.id) { used[String(record.id)] = true; }
      if (record.activityId) { used[String(record.activityId)] = true; }
    });
    var activityId;
    do { activityId = uid('SO'); } while (used[activityId]);
    return activityId;
  }
  function setActivityId(value) {
    draftActivityId = String(value || '');
    byId('specialPackActivityId').value = draftActivityId;
  }
  function initializeActivityId() {
    if (editId) {
      setActivityId(original ? (original.activityId || original.id) : '');
      return;
    }
    try { setActivityId(makeActivityId(getRecords())); }
    catch (error) { setActivityId(''); }
  }
  function firstIssue(record, records) {
    if (!record.id || !record.activityId) { return { message: '活动标识生成失败，请刷新页面后重试。' }; }
    var duplicate = records.some(function (item) {
      return item.id !== record.id && (String(item.activityId || item.id) === record.activityId || String(item.id) === record.id);
    });
    if (duplicate) { return { message: '活动标识冲突，请重新保存。' }; }
    if (!/^\d+$/.test(String(record.sort)) || !Number.isSafeInteger(Number(record.sort)) || Number(record.sort) < 0) {
      return { message: '活动排序须为不小于 0 的整数。', target: byId('specialPackSort') };
    }
    if (record.agentRestriction.mode !== 'unlimited' && !record.agentRestriction.targets.length) {
      return { message: '请选择代理限制对应的渠道。', target: byId('specialPackChannelsTrigger') };
    }
    if (record.userTagRestriction.mode !== 'unlimited' && !record.userTagRestriction.tags.length) {
      return { message: '请选择用户标签限制对应的用户标签。', target: byId('specialPackTagsTrigger') };
    }
    if (!record.participationApps.length) {
      return { message: '请至少选择一个参与端。', target: all('[data-sp-app]')[0] };
    }
    if (record.sameDeviceLimit !== 0 && (!/^\d+$/.test(record.sameDeviceLimit) || !Number.isSafeInteger(Number(record.sameDeviceLimit)) || Number(record.sameDeviceLimit) < 1)) {
      return { message: '同设备参与人数上限须为正整数。', target: byId('specialPackSameDeviceLimit') };
    }
    if (record.appTypes.length > 1 || !window.ActivityAppTypes.isValid(record.appTypes[0])) {
      return { message: '请选择有效的 App 类型。', target: byId('specialPackAppType') };
    }
    if (!record.localizedContent || typeof record.localizedContent !== 'object') {
      return { message: '请配置各语言的活动说明。', target: byId('specialPackDescriptionHeading') };
    }
    for (var localeIndex = 0; localeIndex < SUPPORTED_LOCALES.length; localeIndex++) {
      var locale = SUPPORTED_LOCALES[localeIndex].value, content = record.localizedContent[locale];
      if (!content || typeof content.title !== 'string' || typeof content.body !== 'string' || content.title.length > 120 || content.body.length > 2000) {
        return { message: '各语言活动说明标题最多 120 字，正文最多 2000 字。', target: byId('specialPackDescriptionHeading') };
      }
    }
    if (!record.localizedContent.en.title.trim()) { return { message: '请填写 English 活动说明标题。', target: byId('specialPackDescriptionHeading') }; }
    if (!record.localizedContent.en.body.trim()) { return { message: '请填写 English 活动说明正文。', target: byId('specialPackDescriptionBody') }; }
    if (!record.wagerGames.length) { return { message: '至少选择一个打码适用游戏。', target: byId('specialPackGamesTrigger') }; }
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
          return { message: meta.label + '第' + (t + 1) + '档金额和打码倍数须为有效数字，金额大于 0，倍数不得小于 0，最多保留 2 位小数。', cycle: key, tierId: cycle.tiers[t].id, field: field };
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
    return null;
  }
  function collectRecord(records) {
    var activityId = original ? (original.activityId || original.id) : draftActivityId;
    if (!original && (!activityId || (records || []).some(function (item) {
      return item && (String(item.id) === activityId || String(item.activityId || item.id) === activityId);
    }))) {
      activityId = makeActivityId(records);
      setActivityId(activityId);
    }
    saveCurrentLocale();
    var localizedContent = JSON.parse(JSON.stringify(languageDrafts));
    var englishContent = localizedContent.en;
    var tagMode = restrictionModes.tags;
    var status = document.querySelector('input[name="specialPackStatus"]:checked');
    var selectedApps = all('[data-sp-app]').filter(function (input) { return input.checked; }).map(function (input) { return input.getAttribute('data-sp-app'); });
    var appType = byId('specialPackAppType').value;
    var record = Object.assign({}, original || {}, {
      id: original ? original.id : activityId,
      activityId: activityId,
      template: '特惠礼包',
      status: status ? status.value : 'enabled',
      enabled: Boolean(status && status.value === 'enabled'),
      agentRestriction: { mode: restrictionModes.agent, targets: selection.channels.slice() },
      userTagRestriction: { mode: tagMode, tags: selection.tags.slice() },
      audience: { mode: tagMode === 'unlimited' ? 'all' : tagMode, tagIds: selection.tags.slice() },
      participationApps: selectedApps,
      sameDeviceLimit: byId('specialPackDeviceEnabled').checked ? byId('specialPackSameDeviceLimit').value.trim() : 0,
      appTypes: appType ? [appType] : [],
      localizedContent: localizedContent,
      wagerGames: selection.games.slice(),
      cycles: JSON.parse(JSON.stringify(cycles)),
      description: {
        title: englishContent.title.trim(),
        body: englishContent.body.trim()
      },
      title: englishContent.title.trim(),
      sort: byId('specialPackSort').value.trim()
    });
    ['name', 'startTime', 'endTime', 'endTimeFallback', 'longTerm', 'wagerMultiple', 'rewardTarget', 'currency', 'appType',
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
      input.setAttribute('aria-label', CYCLE_META[key].label + '档位 ' + (index + 1) + (field === 'paid' ? '充值金额实付' : field === 'bonus' ? '奖励金额赠送' : '赠送打码倍数'));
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
  function selectionIds(kind) {
    var prefix = kind === 'channels' ? 'specialPackChannels' : kind === 'tags' ? 'specialPackTags' : 'specialPackGames';
    return { field: prefix + 'Field', trigger: prefix + 'Trigger', summary: prefix + 'Summary', dropdown: prefix + 'Dropdown', search: prefix + 'Search', options: prefix + 'Options' };
  }
  function renderSelection(kind) {
    var ids = selectionIds(kind), target = byId(ids.options), search = byId(ids.search);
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
    var ids = selectionIds(kind);
    var names = selection[kind].map(function (id) { return selectionLabel(kind, id); });
    var summary = byId(ids.summary), trigger = byId(ids.trigger);
    var placeholder = kind === 'channels' ? '请选择渠道' : kind === 'tags' ? '请选择用户标签' : '请选择游戏';
    summary.textContent = !names.length ? placeholder : names.length <= 2 ? names.join('、') : names.slice(0, 2).join('、') + ' 等 ' + names.length + ' 项';
    trigger.setAttribute('aria-label', names.length ? '已选择 ' + names.length + ' 项：' + names.join('、') : summary.textContent);
  }
  function closeSelection(kind) {
    var ids = selectionIds(kind);
    byId(ids.dropdown).hidden = true;
    byId(ids.trigger).setAttribute('aria-expanded', 'false');
  }
  function openSelection(kind) {
    var ids = selectionIds(kind), dropdown = byId(ids.dropdown);
    dropdown.hidden = !dropdown.hidden;
    byId(ids.trigger).setAttribute('aria-expanded', String(!dropdown.hidden));
    if (!dropdown.hidden) {
      renderSelection(kind);
      byId(ids.search).focus();
    }
  }
  function syncRestrictionFields() {
    var agent = document.querySelector('input[name="specialPackAgentMode"]:checked');
    var tags = document.querySelector('input[name="specialPackAudienceMode"]:checked');
    restrictionModes.agent = agent ? agent.value : 'unlimited';
    restrictionModes.tags = tags ? (tags.value === 'all' ? 'unlimited' : tags.value) : 'unlimited';
    var needsChannels = restrictionModes.agent !== 'unlimited';
    var needsTags = restrictionModes.tags !== 'unlimited';
    byId('specialPackChannelsField').hidden = !needsChannels;
    byId('specialPackTagsField').hidden = !needsTags;
    if (!needsChannels) { closeSelection('channels'); }
    if (!needsTags) { closeSelection('tags'); }
  }
  function setField(id, value) { byId(id).value = value == null ? '' : String(value); }
  function loadActivity() {
    if (!editId) { return; }
    try { original = getRecords().find(function (record) { return record.id === editId; }); }
    catch (error) { invalidEdit = true; fail('活动配置读取失败，请返回活动列表后重试。'); return; }
    if (!original) { invalidEdit = true; fail('该活动不存在，请返回活动列表后重新打开。'); return; }
    setField('specialPackSort', original.sort == null ? '0' : original.sort);
    var status = original.status === 'disabled' || original.status === '关闭' || original.enabled === false ? 'disabled' : 'enabled';
    all('input[name="specialPackStatus"]').forEach(function (input) { input.checked = input.value === status; });
    var agentRestriction = original.agentRestriction || { mode: 'unlimited', targets: [] };
    restrictionModes.agent = ['unlimited', 'excludeChannel', 'includeChannel'].indexOf(agentRestriction.mode) >= 0 ? agentRestriction.mode : 'unlimited';
    all('input[name="specialPackAgentMode"]').forEach(function (input) { input.checked = input.value === restrictionModes.agent; });
    selection.channels = Array.isArray(agentRestriction.targets) ? agentRestriction.targets.map(String) : [];
    var tagRestriction = original.userTagRestriction || original.audience || { mode: 'unlimited', tags: [], tagIds: [] };
    restrictionModes.tags = tagRestriction.mode === 'all' || tagRestriction.mode === 'unlimited' || !tagRestriction.mode ? 'unlimited' : tagRestriction.mode;
    all('input[name="specialPackAudienceMode"]').forEach(function (input) { input.checked = input.value === (restrictionModes.tags === 'unlimited' ? 'all' : restrictionModes.tags); });
    var savedTags = Array.isArray(tagRestriction.tags) ? tagRestriction.tags : tagRestriction.tagIds;
    selection.tags = Array.isArray(savedTags) ? savedTags.map(String) : [];
    var savedApps = Array.isArray(original.participationApps) ? original.participationApps.map(String) : [];
    all('[data-sp-app]').forEach(function (input) { input.checked = !savedApps.length || savedApps.indexOf(input.getAttribute('data-sp-app')) !== -1; });
    byId('specialPackDeviceEnabled').checked = Number(original.sameDeviceLimit) > 0;
    if (byId('specialPackDeviceEnabled').checked) { setField('specialPackSameDeviceLimit', original.sameDeviceLimit); }
    var appType = original.appType || (Array.isArray(original.appTypes) ? original.appTypes[0] : '') || '';
    window.ActivityAppTypes.populateSelect(byId('specialPackAppType'), appType);
    selection.games = Array.isArray(original.wagerGames) ? original.wagerGames.map(String) : ['slot-games', 'live-games'];
    cycles = normalizeCycles(original);
  }
  function prepareSelectionCatalog() {
    var store = window.MemberTagStore;
    var tags = [];
    try { tags = store && typeof store.getTags === 'function' ? store.getTags() : []; } catch (error) { tags = []; }
    var channels = [];
    try {
      var config = JSON.parse(window.localStorage.getItem(CHANNEL_CONFIG_KEY) || 'null');
      channels = config && Array.isArray(config.channels) ? config.channels.filter(function (channel) {
        return channel && typeof channel.id === 'string' && typeof channel.name === 'string' && channel.status !== 'disabled';
      }).map(function (channel) { return { id: String(channel.id), name: channel.name + (channel.code ? '（' + channel.code + '）' : '') }; }) : [];
    } catch (error) { channels = []; }
    selectionCatalog.channels = channels;
    selectionCatalog.tags = Array.isArray(tags) ? tags.filter(function (tag) {
      return tag && typeof tag.id === 'string' && typeof tag.name === 'string' && tag.enabled !== false;
    }).map(function (tag) { return { id: String(tag.id), name: tag.name }; }) : [];
    ['channels', 'tags', 'games'].forEach(function (kind) { updateSelectionSummary(kind); renderSelection(kind); });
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
    var issue = !computeTier(draft) ? '请输入有效金额和打码倍数；金额须大于 0，倍数不得小于 0，最多保留 2 位小数。' : '';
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
    if (Object.keys(pendingLocaleImages).length) { fail('图片仍在读取，请完成后再保存。'); return; }
    var records, record;
    try { records = getRecords(); }
    catch (error) { fail('活动配置读取失败，请检查浏览器本地存储后重试。'); return; }
    if (editId && !records.some(function (item) { return item.id === editId; })) { fail('该活动已不存在，请返回活动列表后重试。'); return; }
    record = collectRecord(records);
    var issue = firstIssue(record, records);
    if (issue) { fail(issue.message, issue); return; }
    record.sort = Number(record.sort);
    record.sameDeviceLimit = Number(record.sameDeviceLimit);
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
    window.ActivityAppTypes.populateSelect(byId('specialPackAppType'));
    loadActivity(); initializeActivityId(); initLocalizedContent(original); prepareSelectionCatalog(); syncRestrictionFields(); CYCLES.forEach(renderCycle);
    var device = byId('specialPackDeviceEnabled');
    function syncDevice() { byId('specialPackDeviceField').hidden = !device.checked; }
    device.addEventListener('change', syncDevice);
    syncDevice();
    bindLocaleContent();
    ['channels', 'tags', 'games'].forEach(function (kind) {
      var ids = selectionIds(kind), trigger = byId(ids.trigger);
      trigger.addEventListener('click', function () { openSelection(kind); });
      byId(ids.search).addEventListener('input', function () { renderSelection(kind); });
      document.querySelector('[data-sp-select-done="' + kind + '"]').addEventListener('click', function () { closeSelection(kind); trigger.focus(); });
    });
    all('input[name="specialPackAgentMode"]').forEach(function (input) { input.addEventListener('change', syncRestrictionFields); });
    all('input[name="specialPackAudienceMode"]').forEach(function (input) { input.addEventListener('change', syncRestrictionFields); });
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
      if (!event.target.closest('.sp-multiselect')) { ['channels', 'tags', 'games'].forEach(closeSelection); }
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') { ['channels', 'tags', 'games'].forEach(closeSelection); }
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
