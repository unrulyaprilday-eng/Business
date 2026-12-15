(function () {
  'use strict';
  var STORAGE_KEY = 'promoBargainActivities';
  var LIST_URL = '优惠活动列表.html?activityType=' + encodeURIComponent('砍一刀');
  var params = new URLSearchParams(window.location.search);
  var editId = params.get('bargainId');
  var isReadOnly = params.get('mode') === 'view';
  var invalidEdit = false;
  var legacyAppTypes = [];
  var editor = null;
  var SUPPORTED_LOCALES = [
    { value: 'en', label: 'English' },
    { value: 'pt', label: 'Português' },
    { value: 'es', label: 'Español' }
  ];
  var activeLocale = 'en';
  var languageDrafts = Object.create(null);
  var pendingImages = new Map();
  var descriptionImageBusy = false;
  var descriptionImageVersion = 0;
  var CHANNEL_CONFIG_KEY = 'business.channel-management.v1';
  var GAME_TYPES = ['电子', '棋牌', '捕鱼', '视讯', '体育', '彩票', '小游戏'];
  var DEMO_CHANNELS = [
    ['CH1001', 'Facebook 印度主渠道（AAAA）'],
    ['CH1002', 'TikTok 短视频渠道（CCCC）'],
    ['CH1003', 'Google 品牌搜索（DDDD）'],
    ['CH1004', 'PWA 自然推广（PWA01）'],
    ['CH1005', 'Facebook 游戏试玩（APK01）']
  ];
  var selectionCatalog = { channels: [], tags: [], gameTypes: GAME_TYPES.map(function (type) { return [type, type]; }) };
  var selectionValues = { channels: [], tags: [], gameTypes: ['电子', '棋牌', '捕鱼'] };
  var TYPES = {
    depositCount: { label: '完成充值', kind: 'count', prefix: '累计完成充值 ', suffix: ' 次' },
    wagerCount: { label: '完成打码', kind: 'count', prefix: '累计有效投注 ', suffix: ' 次' },
    depositAmount: { label: '累计充值', kind: 'amount', prefix: '累计充值达到 ', suffix: '' },
    wagerAmount: { label: '累计有效打码', kind: 'amount', prefix: '累计有效打码达到 ', suffix: '' },
    phone: { label: '绑定手机', kind: 'once', prefix: '完成手机绑定' },
    email: { label: '绑定邮箱', kind: 'once', prefix: '完成邮箱绑定' },
    app: { label: '下载 / 使用官方 App', kind: 'once', prefix: '下载 / 使用官方 App' }
  };
  var INVITE_TYPES = ['phone', 'email', 'depositAmount', 'wagerAmount'];
  var initialTasks = [];
  var personalTasks = defaultPersonalTasks();
  var invitationTasks = defaultInvitationTasks();

  function byId(id) { return document.getElementById(id); }
  function all(selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); }
  function copy(value) { return JSON.parse(JSON.stringify(value)); }
  function uid() { return 'bargain-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10); }
  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function isInteger(value, min) { return /^\d+$/.test(String(value)) && Number.isSafeInteger(Number(value)) && Number(value) >= min; }
  function defaultPersonalTasks() {
    return [
      { id: 'default-deposit', type: 'depositCount', threshold: '3', rewardCuts: 1, isDefault: true },
      { id: 'default-wager', type: 'wagerCount', threshold: '3', rewardCuts: 1, isDefault: true }
    ];
  }
  function defaultInvitationTasks() {
    return [
      { id: 'invite-deposit', name: '邀请任务 1', conditions: [{ type: 'depositAmount', threshold: '99' }], rewardCuts: 1 },
      { id: 'invite-wager', name: '邀请任务 2', conditions: [{ type: 'wagerAmount', threshold: '299' }], rewardCuts: 1 }
    ];
  }
  function decimalHundredths(value, allowZero) {
    var match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(value));
    if (!match) { return null; }
    var number = Number(match[1]) * 100 + Number(((match[2] || '') + '00').slice(0, 2));
    return Number.isSafeInteger(number) && (allowZero ? number >= 0 : number > 0) ? number : null;
  }
  function decimalText(number) {
    return String(Math.floor(number / 100)) + (number % 100 ? '.' + String(number % 100).padStart(2, '0').replace(/0+$/, '') : '');
  }
  function parseList(value) {
    return String(value || '').split(/[,，、]/).map(function (item) { return item.trim(); }).filter(Boolean);
  }
  function radioValue(name) {
    var selected = document.querySelector('input[name="' + name + '"]:checked');
    return selected ? selected.value : 'unlimited';
  }
  function setRadioValue(name, value) {
    all('input[name="' + name + '"]').forEach(function (input) { input.checked = input.value === value; });
  }
  function channelOptions() {
    try {
      var config = JSON.parse(window.localStorage.getItem(CHANNEL_CONFIG_KEY) || 'null');
      if (config && Array.isArray(config.channels)) {
        var channels = config.channels.filter(function (item) {
          return item && typeof item.id === 'string' && item.name && item.status !== 'disabled';
        }).map(function (item) {
          return [item.id, item.name + (item.code ? '（' + item.code + '）' : '')];
        });
        if (channels.length) { return channels; }
      }
    } catch (error) { /* Use the local prototype sample list when channel storage is unavailable. */ }
    return DEMO_CHANNELS;
  }
  function prepareSelectionCatalog() {
    var store = window.MemberTagStore;
    var tags = store && typeof store.getTags === 'function' ? store.getTags() : [];
    selectionCatalog.channels = channelOptions();
    selectionCatalog.tags = Array.isArray(tags) ? tags.filter(function (tag) {
      return tag && typeof tag.id === 'string' && typeof tag.name === 'string' && tag.enabled !== false;
    }).map(function (tag) { return [String(tag.id), tag.name]; }) : [];
    ['channels', 'tags', 'gameTypes'].forEach(function (kind) {
      selectionValues[kind] = selectionValues[kind].map(String);
    });
  }
  function selectionDefinition(kind) {
    var prefix = kind === 'channels' ? 'bargainChannels' :
      kind === 'tags' ? 'bargainTags' : 'bargainGameTypes';
    var placeholder = kind === 'channels' ? '请选择渠道' :
      kind === 'tags' ? '请选择限制标签' : '请选择打码适用游戏类型';
    return {
      trigger: prefix + 'Trigger',
      summary: prefix + 'Summary',
      dropdown: prefix + 'Dropdown',
      search: prefix + 'Search',
      options: prefix + 'Options',
      placeholder: placeholder
    };
  }
  function selectionLabel(kind, id) {
    var option = selectionCatalog[kind].find(function (item) { return String(item[0]) === String(id); });
    return option ? option[1] : String(id) + '（当前不可用）';
  }
  function renderSelectionOptions(kind, query) {
    var definition = selectionDefinition(kind);
    var container = byId(definition.options);
    var selected = selectionValues[kind].map(String);
    var options = selectionCatalog[kind].slice();
    selected.forEach(function (id) {
      if (!options.some(function (option) { return String(option[0]) === id; })) {
        options.push([id, id + '（当前不可用）']);
      }
    });
    var needle = String(query || '').trim().toLowerCase();
    var visible = options.filter(function (option) {
      return !needle || (String(option[0]) + ' ' + String(option[1])).toLowerCase().indexOf(needle) !== -1;
    });
    container.innerHTML = visible.map(function (option) {
      var id = String(option[0]), checked = selected.indexOf(id) !== -1;
      return '<label class="ba-select-option" role="option" aria-selected="' + checked + '">' +
        '<input type="checkbox" data-ba-select-option data-ba-select-kind="' + kind + '" value="' + escapeHtml(id) + '"' +
        (checked ? ' checked' : '') + '><span>' + escapeHtml(option[1]) + '</span></label>';
    }).join('') || '<p class="ba-select-empty">没有匹配项。</p>';
  }
  function syncSelectionSummary(kind) {
    var definition = selectionDefinition(kind);
    var names = selectionValues[kind].map(function (id) { return selectionLabel(kind, id); });
    var summary = !names.length ? definition.placeholder :
      names.length <= 2 ? names.join('、') : names.slice(0, 2).join('、') + ' 等 ' + names.length + ' 项';
    byId(definition.summary).textContent = summary;
    byId(definition.trigger).setAttribute('aria-label', names.length ? '已选择 ' + names.length + ' 项：' + names.join('、') : definition.placeholder);
  }
  function setSelectionValues(kind, values) {
    selectionValues[kind] = Array.isArray(values) ? Array.from(new Set(values.map(String))) : [];
    syncSelectionSummary(kind);
    renderSelectionOptions(kind, byId(selectionDefinition(kind).search).value);
  }
  function setSelectionOpen(kind, open) {
    var definition = selectionDefinition(kind);
    byId(definition.dropdown).hidden = !open;
    byId(definition.trigger).setAttribute('aria-expanded', String(open));
    if (open) {
      renderSelectionOptions(kind, byId(definition.search).value);
      byId(definition.search).focus();
    }
  }
  function normalizeRecord(record) {
    var normalized = copy(record);
    var oldInitial = Array.isArray(normalized.initialTasks) ? normalized.initialTasks : [];
    normalized.initialTasks = oldInitial.map(function (task, index) {
      var legacyNames = { officialCut: '官方赠送', premiumGift: '精英玩家赠送' };
      return {
        id: task.id || uid(),
        name: task.name || legacyNames[task.type] || ('初始赠送任务 ' + (index + 1)),
        description: task.description || '活动开始后可手动领取',
        rewardCuts: task.rewardCuts
      };
    });
    if (!Array.isArray(normalized.personalTasks)) { normalized.personalTasks = defaultPersonalTasks(); }
    normalized.personalTasks = normalized.personalTasks.filter(function (task) { return task && task.type !== 'login'; }).map(function (task, index) {
      return Object.assign({ id: uid(), threshold: '1', rewardCuts: 1 }, task, {
        id: task.id || uid(),
        isDefault: task.isDefault === true || task.id === 'default-deposit' || task.id === 'default-wager'
      });
    });
    if (!Array.isArray(normalized.invitationTasks)) { normalized.invitationTasks = defaultInvitationTasks(); }
    normalized.invitationTasks = normalized.invitationTasks.map(function (task, index) {
      return Object.assign({}, task, {
        id: task.id || uid(),
        name: task.name || ('邀请任务 ' + (index + 1)),
        conditions: Array.isArray(task.conditions) ? task.conditions : []
      });
    });
    var oldPercent = normalized.initialPercent == null ? '85' : String(normalized.initialPercent);
    var oldTotal = normalized.totalCuts == null ? '20' : String(normalized.totalCuts);
    normalized.initialPercentMin = normalized.initialPercentMin == null ? oldPercent : String(normalized.initialPercentMin);
    normalized.initialPercentMax = normalized.initialPercentMax == null ? oldPercent : String(normalized.initialPercentMax);
    normalized.totalCutsMin = normalized.totalCutsMin == null ? oldTotal : String(normalized.totalCutsMin);
    normalized.totalCutsMax = normalized.totalCutsMax == null ? oldTotal : String(normalized.totalCutsMax);
    normalized.participationDurationMinutes = normalized.participationDurationMinutes || normalized.participationMinutes || 60;
    normalized.agentRestriction = normalized.agentRestriction || { mode: 'unlimited', targets: [] };
    if (['unlimited', 'excludeChannel', 'includeChannel'].indexOf(normalized.agentRestriction.mode) < 0) {
      normalized.agentRestriction.mode = 'unlimited';
    }
    normalized.agentRestriction.targets = Array.isArray(normalized.agentRestriction.targets)
      ? normalized.agentRestriction.targets.map(String)
      : parseList(normalized.agentRestriction.targets);
    normalized.userTagRestriction = normalized.userTagRestriction || { mode: 'unlimited', tags: [] };
    normalized.userTagRestriction.tags = Array.isArray(normalized.userTagRestriction.tags) ? normalized.userTagRestriction.tags : parseList(normalized.userTagRestriction.tags);
    normalized.participationApps = Array.isArray(normalized.participationApps) ? normalized.participationApps : [];
    normalized.sameDeviceLimit = normalized.sameDeviceLimit == null ? 0 : normalized.sameDeviceLimit;
    normalized.appTypes = Array.isArray(normalized.appTypes) ? normalized.appTypes : parseList(normalized.appTypes || '');
    normalized.wagerGameTypes = Array.isArray(normalized.wagerGameTypes) ? normalized.wagerGameTypes : ['电子', '棋牌', '捕鱼'];
    normalized.rewardAmount = normalized.rewardAmount == null ? '100' : normalized.rewardAmount;
    normalized.wagerMultiple = normalized.wagerMultiple == null ? '1' : normalized.wagerMultiple;
    normalized.enabled = normalized.enabled !== false;
    normalized.longTerm = normalized.longTerm === true;
    normalized.description = typeof normalized.description === 'string' ? normalized.description : '';
    normalized.descriptionHtml = typeof normalized.descriptionHtml === 'string' ? normalized.descriptionHtml : plainTextToHtml(normalized.description);
    return normalized;
  }
  function plainTextToHtml(text) {
    return text ? String(text).split(/\r?\n/).map(function (line) { return '<p>' + (escapeHtml(line) || '<br>') + '</p>'; }).join('') : '';
  }
  function sanitizeDescription(html) {
    var template = document.createElement('template');
    template.innerHTML = html || '';
    function clean(parent) {
      Array.prototype.slice.call(parent.childNodes).forEach(function (node) {
        if (node.nodeType !== 1) { if (node.nodeType !== 3) { node.remove(); } return; }
        if (/^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|SVG|MATH|LINK|META|VIDEO|AUDIO|TEMPLATE)$/.test(node.tagName)) { node.remove(); return; }
        clean(node);
        if (node.tagName === 'IMG') {
          var source = node.getAttribute('src') || '';
          var alt = node.getAttribute('alt') || '';
          if (!/^data:image\/(png|jpeg|webp);base64,/i.test(source)) { node.remove(); return; }
          Array.prototype.slice.call(node.attributes).forEach(function (attr) { node.removeAttribute(attr.name); });
          node.setAttribute('src', source);
          if (alt) { node.setAttribute('alt', alt); }
          return;
        }
        if (!/^(P|DIV|BR|STRONG|B|EM|I|U|UL|OL|LI|H2|H3|BLOCKQUOTE)$/.test(node.tagName)) {
          while (node.firstChild) { parent.insertBefore(node.firstChild, node); }
          node.remove();
          return;
        }
        Array.prototype.slice.call(node.attributes).forEach(function (attr) { node.removeAttribute(attr.name); });
      });
    }
    clean(template.content);
    return template.innerHTML;
  }
  function descriptionTextFromHtml(html) {
    var template = document.createElement('template');
    template.innerHTML = sanitizeDescription(html);
    return String(template.content.textContent || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function updateDescriptionCount() {
    var count = descriptionTextFromHtml(byId('bargainDescription').innerHTML).replace(/\s/g, '').length;
    byId('bargainDescriptionCharCount').textContent = '字符数：' + count;
  }
  function localeDraft(locale) {
    if (!languageDrafts[locale]) { languageDrafts[locale] = { image: '', intro: '', descriptionHtml: '' }; }
    return languageDrafts[locale];
  }
  function rememberLocale() {
    var content = localeDraft(activeLocale);
    content.intro = byId('bargainLocalizedIntro').value;
    content.descriptionHtml = sanitizeDescription(byId('bargainDescription').innerHTML);
  }
  function syncLocaleTabs(locale) {
    all('[data-ba-locale-tab]').forEach(function (button) {
      var active = button.getAttribute('data-ba-locale-tab') === locale;
      button.setAttribute('aria-selected', String(active));
      button.classList.toggle('is-active', active);
      button.tabIndex = active ? 0 : -1;
    });
  }
  function renderActivityImage() {
    var source = localeDraft(activeLocale).image;
    var preview = byId('bargainBannerPreview');
    if (source) { preview.src = source; }
    else { preview.removeAttribute('src'); }
    preview.hidden = !source;
    byId('bargainBannerHint').hidden = Boolean(source);
    byId('bargainBannerRemove').hidden = !source || isReadOnly;
  }
  function showLocale(locale) {
    activeLocale = locale;
    var content = localeDraft(locale);
    byId('bargainLocalizedIntro').value = content.intro;
    byId('bargainDescription').innerHTML = sanitizeDescription(content.descriptionHtml);
    renderActivityImage();
    syncLocaleTabs(locale);
    updateDescriptionCount();
  }
  function initLocalizedContent(record) {
    var localized = record && record.localizedContent;
    var hasLocalized = localized && typeof localized === 'object' && !Array.isArray(localized);
    languageDrafts = Object.create(null);
    SUPPORTED_LOCALES.forEach(function (locale) {
      if (!hasLocalized) { return; }
      var source = localized && localized[locale.value];
      if (source && typeof source === 'object') {
        languageDrafts[locale.value] = {
          image: /^data:image\/(png|jpeg|webp);base64,/i.test(source.image || '') ? source.image : '',
          intro: typeof source.intro === 'string' ? source.intro : '',
          descriptionHtml: sanitizeDescription(typeof source.descriptionHtml === 'string' ? source.descriptionHtml : '')
        };
      }
    });
    if (!languageDrafts.en) {
      var legacyImage = record && (record.banner || record.bannerImage || record.detailImage);
      languageDrafts.en = {
        image: /^data:image\/(png|jpeg|webp);base64,/i.test(legacyImage || '') ? legacyImage : '',
        intro: '',
        descriptionHtml: record && typeof record.descriptionHtml === 'string'
          ? sanitizeDescription(record.descriptionHtml)
          : sanitizeDescription(byId('bargainDescription').innerHTML)
      };
    }
    SUPPORTED_LOCALES.forEach(function (locale) { localeDraft(locale.value); });
    activeLocale = 'en';
    showLocale(activeLocale);
    all('[data-ba-locale-tab]').forEach(function (button) {
      button.addEventListener('click', function () {
        var locale = button.getAttribute('data-ba-locale-tab');
        if (!SUPPORTED_LOCALES.some(function (item) { return item.value === locale; })) { return; }
        if (!isReadOnly) { rememberLocale(); }
        showLocale(locale);
        clearError();
      });
      button.addEventListener('keydown', function (event) {
        var tabs = all('[data-ba-locale-tab]');
        var index = tabs.indexOf(button);
        var next = event.key === 'ArrowRight' ? (index + 1) % tabs.length : event.key === 'ArrowLeft' ? (index + tabs.length - 1) % tabs.length : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : -1;
        if (next >= 0) { event.preventDefault(); tabs[next].focus(); tabs[next].click(); }
      });
    });
  }
  function uploadActivityImage(file) {
    if (!file || isReadOnly) { return; }
    var locale = activeLocale;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 500 * 1024) {
      return fail('请上传 JPG、PNG 或 WebP 图片，活动图片最大 500 KB。');
    }
    var reader = new FileReader();
    pendingImages.set(locale, reader);
    function failImage() {
      if (pendingImages.get(locale) !== reader) { return; }
      pendingImages.delete(locale);
      fail('活动图片读取失败，请更换有效图片后重试。');
    }
    reader.onerror = failImage;
    reader.onload = function () {
      if (pendingImages.get(locale) !== reader) { return; }
      var image = new Image();
      image.onerror = failImage;
      image.onload = function () {
        if (pendingImages.get(locale) !== reader) { return; }
        pendingImages.delete(locale);
        localeDraft(locale).image = reader.result;
        if (locale === activeLocale) { renderActivityImage(); }
        clearError();
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  }
  function bindActivityImage() {
    var input = byId('bargainBannerFile');
    var upload = byId('bargainBannerUpload');
    upload.addEventListener('click', function () { if (!isReadOnly) { input.click(); } });
    upload.addEventListener('dragover', function (event) { event.preventDefault(); });
    upload.addEventListener('drop', function (event) {
      event.preventDefault();
      if (isReadOnly) { return; }
      uploadActivityImage(event.dataTransfer && event.dataTransfer.files[0]);
    });
    input.addEventListener('change', function () {
      uploadActivityImage(input.files && input.files[0]);
      input.value = '';
    });
    byId('bargainBannerRemove').addEventListener('click', function () {
      pendingImages.delete(activeLocale);
      localeDraft(activeLocale).image = '';
      input.value = '';
      renderActivityImage();
      clearError();
    });
  }
  function insertDescriptionImage(file) {
    if (!file || isReadOnly) { return; }
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 1024 * 1024) {
      return fail(file.size > 1024 * 1024 ? '说明内的图片不能超过 1 MB。' : '请使用 PNG、JPG 或 WebP 图片。');
    }
    if (descriptionImageBusy) { return fail('图片仍在读取，请完成后再保存。'); }
    descriptionImageBusy = true;
    var version = ++descriptionImageVersion;
    var locale = activeLocale;
    var reader = new FileReader();
    reader.onload = function () {
      if (version !== descriptionImageVersion) { return; }
      descriptionImageBusy = false;
      var source = '<p><img src="' + escapeHtml(reader.result) + '" alt=""></p>';
      if (locale === activeLocale && byId('bargainDescription').isContentEditable) {
        byId('bargainDescription').focus();
        document.execCommand('insertImage', false, reader.result);
        updateDescriptionCount();
      } else {
        localeDraft(locale).descriptionHtml += source;
      }
      clearError();
    };
    reader.onerror = function () {
      if (version !== descriptionImageVersion) { return; }
      descriptionImageBusy = false;
      fail('说明图片读取失败，请重试。');
    };
    reader.readAsDataURL(file);
  }
  function bindDescriptionImage(form) {
    var input = byId('bargainDescriptionImage');
    all('[data-ba-action="image"]', form).forEach(function (button) {
      button.addEventListener('mousedown', function (event) { event.preventDefault(); });
      button.addEventListener('click', function () { if (!isReadOnly) { input.click(); } });
    });
    input.addEventListener('change', function () {
      insertDescriptionImage(input.files && input.files[0]);
      input.value = '';
    });
  }
  function fail(message, errorId) {
    var node = byId(errorId || 'bargainError');
    node.textContent = message;
    node.hidden = false;
    node.scrollIntoView({ block: 'nearest' });
    return false;
  }
  function clearError() {
    if (!invalidEdit) {
      byId('bargainError').textContent = '';
      byId('bargainError').hidden = true;
    }
  }
  function getRecords() {
    var records = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]');
    var ids = new Set();
    if (!Array.isArray(records) || records.some(function (record) {
      if (!record || typeof record.id !== 'string' || !record.id || ids.has(record.id)) { return true; }
      ids.add(record.id);
      return false;
    })) { throw new Error('Invalid bargain activity storage'); }
    return records;
  }
  function taskCondition(task) {
    var meta = TYPES[task.type];
    if (!meta) { return '—'; }
    return meta.prefix + (meta.kind === 'once' ? '' : task.threshold + meta.suffix);
  }
  function conditionSignature(conditions) {
    return INVITE_TYPES.filter(function (type) {
      return conditions.some(function (item) { return item.type === type; });
    }).join('|');
  }
  function personalSignature(task) {
    return task.type + ':' + (TYPES[task.type] && TYPES[task.type].kind === 'amount' ? decimalHundredths(task.threshold, false) : Number(task.threshold));
  }
  function validateTask(task, kind, tasks) {
    if (!task || typeof task.id !== 'string' || !task.id || !isInteger(task.rewardCuts, 1)) { return '赠送刀数须为大于 0 的整数。'; }
    if (tasks.some(function (item) { return item.id === task.id; })) { return '任务编号重复，请重新添加任务。'; }
    if ((kind === 'initial' || kind === 'invitation') && (!task.name || !task.name.trim() || task.name.length > 40)) { return '任务名称须填写且不超过 40 字。'; }
    if (kind === 'initial') {
      if (typeof task.description !== 'string' || !task.description.trim() || task.description.length > 200) { return '领取说明须填写且不超过 200 字。'; }
      return '';
    }
    if (kind === 'personal') {
      var meta = Object.prototype.hasOwnProperty.call(TYPES, task.type) ? TYPES[task.type] : null;
      if (!meta || (meta.kind === 'amount' ? decimalHundredths(task.threshold, false) === null : meta.kind === 'count' && !isInteger(task.threshold, 1))) { return '请填写有效的任务达标条件。'; }
      if (tasks.some(function (item) { return personalSignature(item) === personalSignature(task); })) { return '已存在相同类型及达标条件的个人任务。'; }
      return '';
    }
    if (!Array.isArray(task.conditions) || !task.conditions.length || task.conditions.length > 4) { return '邀请任务至少选择一项好友完成条件。'; }
    var types = new Set();
    for (var i = 0; i < task.conditions.length; i++) {
      var condition = task.conditions[i];
      if (!condition || INVITE_TYPES.indexOf(condition.type) < 0 || types.has(condition.type)) { return '邀请任务条件异常。'; }
      types.add(condition.type);
      if (TYPES[condition.type].kind === 'amount' && decimalHundredths(condition.threshold, false) === null) { return '充值和有效打码门槛须大于 0，最多保留 2 位小数。'; }
    }
    if (tasks.length >= 15 && !tasks.some(function (item) { return item.id === task.id; })) { return '邀请任务最多配置 15 种条件组合。'; }
    if (tasks.some(function (item) { return item.id !== task.id && conditionSignature(item.conditions) === conditionSignature(task.conditions); })) { return '同一好友条件组合仅可配置一次。'; }
    return '';
  }
  function initialCutsFor(tasks) {
    if (!Array.isArray(tasks)) { return null; }
    var ids = new Set(), sum = 0;
    for (var i = 0; i < tasks.length; i++) {
      var task = tasks[i];
      if (task && task.draft === true) { continue; }
      if (!task || typeof task.id !== 'string' || !task.id || ids.has(task.id) ||
          typeof task.name !== 'string' || !task.name.trim() || typeof task.description !== 'string' ||
          !task.description.trim() || !isInteger(task.rewardCuts, 1)) { return null; }
      ids.add(task.id);
      sum += Number(task.rewardCuts);
    }
    return Number.isSafeInteger(sum) ? sum : null;
  }
  function validateTasks(record) {
    if (!Array.isArray(record.initialTasks) || !Array.isArray(record.personalTasks) || !Array.isArray(record.invitationTasks)) { return '任务配置异常，请重新打开活动。'; }
    var groups = [record.initialTasks, record.personalTasks, record.invitationTasks];
    var kinds = ['initial', 'personal', 'invitation'];
    var labels = ['初始赠送任务：', '个人任务：', '邀请任务：'];
    for (var group = 0; group < groups.length; group++) {
      for (var i = 0; i < groups[group].length; i++) {
        var error = validateTask(groups[group][i], kinds[group], groups[group].slice(0, i));
        if (error) { return labels[group] + error; }
      }
    }
    if (!record.personalTasks.some(function (task) { return task.type === 'depositCount' && task.isDefault === true; }) ||
        !record.personalTasks.some(function (task) { return task.type === 'wagerCount' && task.isDefault === true; })) { return '请保留完成充值、完成打码两项默认任务。'; }
    return '';
  }
  function validateRecord(record) {
    if (!record || !record.name.trim() || !record.title.trim() || record.name.length > 40 || record.title.length > 60) { return '请填写活动名称（40 字内）和活动标题（60 字内）。'; }
    var start = new Date(record.startTime).getTime(), end = new Date(record.endTime).getTime();
    if (!Number.isFinite(start) || (!record.longTerm && (!Number.isFinite(end) || end <= start))) { return '请配置活动时间，结束时间须晚于开始时间。'; }
    if (!isInteger(record.sort, 0)) { return '活动排序须为不小于 0 的整数。'; }
    if (!isInteger(record.participationDurationMinutes, 1)) { return '活动参与时长须为正整数分钟。'; }
    if (record.agentRestriction.mode !== 'unlimited' && !record.agentRestriction.targets.length) { return '选择代理限制方式后，请填写限制对象。'; }
    if (record.userTagRestriction.mode !== 'unlimited' && !record.userTagRestriction.tags.length) { return '选择标签限制方式后，请至少选择一个标签。'; }
    if (!record.participationApps.length) { return '请至少选择一个参与端。'; }
    if (record.sameDeviceLimit !== 0 && !isInteger(record.sameDeviceLimit, 1)) { return '同设备参与人数上限须为正整数。'; }
    if (decimalHundredths(record.wagerMultiple, true) === null) { return '打码倍数须不小于 0，最多保留 2 位小数。'; }
    if (Number(record.wagerMultiple) > 0 && !record.wagerGameTypes.length) { return '打码倍数大于 0 时，至少选择一种打码适用游戏类型。'; }
    var minPercent = decimalHundredths(record.initialPercentMin, true), maxPercent = decimalHundredths(record.initialPercentMax, true);
    if (minPercent === null || maxPercent === null || minPercent >= 10000 || maxPercent >= 10000 || minPercent > maxPercent) { return '初始百分比须在 0 至 99.99 之间，且最小值不能大于最大值。'; }
    var initial = initialCutsFor(record.initialTasks);
    if (initial === null) { return '请检查初始赠送任务名称、说明和赠送刀数。'; }
    if (!isInteger(record.totalCutsMin, initial + 1) || !isInteger(record.totalCutsMax, initial + 1) || Number(record.totalCutsMin) > Number(record.totalCutsMax)) { return '获奖总刀数须为整数区间，最小值须大于初始赠送合计且不能大于最大值。'; }
    if (decimalHundredths(record.rewardAmount, false) === null) { return '最终奖励金额须大于 0，最多保留 2 位小数。'; }
    if (typeof record.description !== 'string' || record.description.length > 4000 || !record.localizedContent || typeof record.localizedContent !== 'object') { return '活动说明最多填写 4000 字。'; }
    for (var localeIndex = 0; localeIndex < SUPPORTED_LOCALES.length; localeIndex++) {
      var localized = record.localizedContent[SUPPORTED_LOCALES[localeIndex].value];
      if (!localized || typeof localized.intro !== 'string' || typeof localized.descriptionHtml !== 'string' || descriptionTextFromHtml(localized.descriptionHtml).length > 4000) { return '各语言活动说明最多填写 4000 字。'; }
    }
    return validateTasks(record);
  }
  function renderTasks() {
    var initialBody = byId('bargainInitialRows');
    var personalBody = byId('bargainPersonalRows');
    var invitationBody = byId('bargainInvitationRows');
    initialBody.innerHTML = initialTasks.length ? initialTasks.map(function (task) {
      var attrs = ' data-ba-kind="initial" data-ba-task="' + escapeHtml(task.id) + '"';
      if (task.editing) {
        return '<tr class="ba-row-editing"' + attrs + '><td><input class="ba-row-input ba-medium" data-ba-task-field="name" maxlength="40" placeholder="请输入任务名称" value="' + escapeHtml(task.name) + '"></td>' +
          '<td><input class="ba-row-input" data-ba-task-field="description" maxlength="200" placeholder="请输入领取说明" value="' + escapeHtml(task.description) + '"></td>' +
          '<td><div class="ba-row-inline"><input class="ba-row-input ba-short" data-ba-task-field="rewardCuts" type="number" min="1" step="1" value="' + escapeHtml(task.rewardCuts) + '"><span>刀</span></div></td>' +
          '<td>' + taskActions(task, 'initial') + '</td></tr>';
      }
      return '<tr' + attrs + '><td>' + escapeHtml(task.name) + '</td><td>' + escapeHtml(task.description) + '</td><td>' + escapeHtml(task.rewardCuts) + ' 刀</td><td>' + taskActions(task, 'initial') + '</td></tr>';
    }).join('') : '<tr><td class="ba-empty" colspan="4">未配置初始赠送任务，会员可通过个人任务和邀请任务获得砍刀。</td></tr>';
    personalBody.innerHTML = personalTasks.length ? personalTasks.map(function (task) {
      var attrs = ' data-ba-kind="personal" data-ba-task="' + escapeHtml(task.id) + '"';
      if (task.editing) {
        return '<tr class="ba-row-editing"' + attrs + '><td><select class="ba-row-input ba-medium" data-ba-task-field="type"' + (task.isDefault ? ' disabled' : '') + '>' +
          Object.keys(TYPES).map(function (type) { return '<option value="' + type + '"' + (task.type === type ? ' selected' : '') + '>' + escapeHtml(TYPES[type].label) + '</option>'; }).join('') +
          '</select>' + (task.isDefault ? '<span class="ba-tag">默认</span>' : '') + '</td>' +
          '<td><div class="ba-row-inline"><span>' + escapeHtml(TYPES[task.type].prefix) + '</span>' +
          (TYPES[task.type].kind === 'once' ? '<span>1 次</span>' : '<input class="ba-row-input ba-short" data-ba-task-field="threshold" type="number" min="' + (TYPES[task.type].kind === 'amount' ? '0.01' : '1') + '" step="' + (TYPES[task.type].kind === 'amount' ? '0.01' : '1') + '" value="' + escapeHtml(task.threshold) + '">' + escapeHtml(TYPES[task.type].suffix)) +
          '</div></td><td><div class="ba-row-inline"><input class="ba-row-input ba-short" data-ba-task-field="rewardCuts" type="number" min="1" step="1" value="' + escapeHtml(task.rewardCuts) + '"><span>刀</span></div></td>' +
          '<td>' + taskActions(task, 'personal') + '</td></tr>';
      }
      return '<tr' + attrs + '><td>' + escapeHtml(TYPES[task.type] ? TYPES[task.type].label : '个人任务') + (task.isDefault ? '<span class="ba-tag">默认</span>' : '') + '</td>' +
        '<td>' + escapeHtml(taskCondition(task)) + '</td><td>' + escapeHtml(task.rewardCuts) + ' 刀</td><td>' + taskActions(task, 'personal') + '</td></tr>';
    }).join('') : '<tr><td class="ba-empty" colspan="4">暂无个人任务。</td></tr>';
    invitationBody.innerHTML = invitationTasks.length ? invitationTasks.map(function (task) {
      var attrs = ' data-ba-kind="invitation" data-ba-task="' + escapeHtml(task.id) + '"';
      if (task.editing) {
        return '<tr class="ba-row-editing"' + attrs + '><td><input class="ba-row-input ba-medium" data-ba-task-field="name" maxlength="40" placeholder="请输入任务名称" value="' + escapeHtml(task.name) + '"></td>' +
          '<td><div class="ba-condition-editor">' + INVITE_TYPES.map(function (type) {
            var condition = task.conditions.find(function (item) { return item.type === type; });
            var amount = TYPES[type].kind === 'amount';
            return '<label><input type="checkbox" data-ba-invite-condition="' + type + '"' + (condition ? ' checked' : '') + '><span>' + escapeHtml(TYPES[type].label) + '</span>' +
              (amount ? '<input class="ba-row-input ba-short" data-ba-invite-threshold="' + type + '" type="number" min="0.01" step="0.01" value="' + escapeHtml(condition ? condition.threshold : '') + '"' + (condition ? '' : ' disabled') + ' aria-label="' + escapeHtml(TYPES[type].label) + '门槛">' : '') +
              '</label>';
          }).join('') + '</div></td><td><div class="ba-row-inline"><input class="ba-row-input ba-short" data-ba-task-field="rewardCuts" type="number" min="1" step="1" value="' + escapeHtml(task.rewardCuts) + '"><span>刀</span></div></td>' +
          '<td>' + taskActions(task, 'invitation') + '</td></tr>';
      }
      return '<tr' + attrs + '><td>' + escapeHtml(task.name) + '</td><td>' + task.conditions.map(function (condition) {
        return escapeHtml(TYPES[condition.type] && TYPES[condition.type].kind === 'amount' ? taskCondition(condition) : TYPES[condition.type] ? TYPES[condition.type].label : condition.type);
      }).join(' + ') + '</td><td>' + escapeHtml(task.rewardCuts) + ' 刀</td><td>' + taskActions(task, 'invitation') + '</td></tr>';
    }).join('') : '<tr><td class="ba-empty" colspan="4">暂无邀请任务，可添加任务。</td></tr>';
    var clearInitial = byId('bargainClearInitial');
    clearInitial.hidden = isReadOnly || !initialTasks.some(function (task) { return !task.draft; });
    clearInitial.disabled = Boolean(editor);
    all('[data-ba-add], [data-ba-edit], [data-ba-delete]', byId('bargainForm')).forEach(function (button) {
      button.disabled = isReadOnly || Boolean(editor);
    });
    syncProgress();
  }
  function taskActions(task, kind) {
    var attrs = ' data-ba-kind="' + kind + '" data-ba-task="' + escapeHtml(task.id) + '"';
    if (task.editing) {
      return '<button class="ba-link" type="button" data-ba-confirm-task' + attrs + '>确定</button><button class="ba-link ba-danger" type="button" data-ba-cancel-task' + attrs + '>取消</button>';
    }
    return '<button class="ba-link" type="button" data-ba-edit' + attrs + '>编辑</button>' +
      (kind === 'personal' && task.isDefault ? '' : '<button class="ba-link ba-danger" type="button" data-ba-delete' + attrs + '>移除</button>');
  }
  function syncProgress() {
    var total = initialCutsFor(initialTasks);
    byId('bargainInitialCuts').textContent = total === null ? '请检查任务配置' : total + ' 刀';
    byId('bargainInitialTotal').textContent = total === null ? '请检查任务配置' : total + ' 刀';
    var min = byId('bargainTotalCutsMin').value;
    var max = byId('bargainTotalCutsMax').value;
    var minPercent = byId('bargainInitialPercentMin').value;
    var maxPercent = byId('bargainInitialPercentMax').value;
    var minPercentValue = decimalHundredths(minPercent, true);
    var maxPercentValue = decimalHundredths(maxPercent, true);
    var percentError = minPercentValue === null || maxPercentValue === null || minPercentValue >= 10000 || maxPercentValue >= 10000 || minPercentValue > maxPercentValue;
    byId('bargainInitialPercentMin').classList.toggle('is-invalid', percentError);
    byId('bargainInitialPercentMax').classList.toggle('is-invalid', percentError);
    byId('bargainInitialPercentMin').setAttribute('aria-invalid', String(percentError));
    byId('bargainInitialPercentMax').setAttribute('aria-invalid', String(percentError));
    byId('bargainInitialPercentError').hidden = !percentError;
    var minCutsValue = Number(min), maxCutsValue = Number(max);
    var cutsError = !isInteger(min, total === null ? 1 : total + 1) || !isInteger(max, total === null ? 1 : total + 1) || minCutsValue > maxCutsValue;
    byId('bargainTotalCutsMin').classList.toggle('is-invalid', cutsError);
    byId('bargainTotalCutsMax').classList.toggle('is-invalid', cutsError);
    byId('bargainTotalCutsMin').setAttribute('aria-invalid', String(cutsError));
    byId('bargainTotalCutsMax').setAttribute('aria-invalid', String(cutsError));
    byId('bargainTotalCutsError').hidden = !cutsError;
    byId('bargainProgressHint').textContent = total === null
      ? '初始赠送刀数按任务列表合计。'
      : '初始赠送合计 ' + total + ' 刀；会员参与时随机抽取 ' + minPercent + '% 至 ' + maxPercent + '% 初始进度及 ' + min + ' 至 ' + max + ' 刀，抽取结果保留在参与记录中。';
  }
  function syncLongTerm() {
    var end = byId('bargainEndTime');
    end.disabled = byId('bargainLongTerm').checked;
    end.required = !end.disabled;
  }
  function syncRestrictionFields() {
    var agentMode = radioValue('bargainAgentMode');
    var tagMode = radioValue('bargainTagMode');
    var agentRestricted = agentMode === 'excludeChannel' || agentMode === 'includeChannel';
    var tagRestricted = tagMode !== 'unlimited';
    byId('bargainAgentObjectsField').hidden = !agentRestricted;
    byId('bargainUserTagsField').hidden = !tagRestricted;
  }
  function activateSection(name, form) {
    all('[data-ba-section]', form).forEach(function (section) {
      section.hidden = section.getAttribute('data-ba-section') !== name;
    });
    all('[data-ba-nav]', form).forEach(function (button) {
      var active = button.getAttribute('data-ba-nav') === name;
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
    });
  }
  function refreshPersonalTaskCondition(row, type) {
    var meta = TYPES[type];
    if (!row || !meta) { return; }
    var cell = row.cells[1];
    var existing = row.querySelector('[data-ba-task-field="threshold"]');
    var value = existing && existing.value !== '' ? existing.value : '1';
    if (meta.kind === 'once') {
      cell.innerHTML = '<div class="ba-row-inline"><span>' + escapeHtml(meta.prefix) + '</span><span>1 次</span></div>';
      return;
    }
    cell.innerHTML = '<div class="ba-row-inline"><span>' + escapeHtml(meta.prefix) + '</span><input class="ba-row-input ba-short" data-ba-task-field="threshold" type="number" min="' + (meta.kind === 'amount' ? '0.01' : '1') + '" step="' + (meta.kind === 'amount' ? '0.01' : '1') + '" value="' + escapeHtml(value) + '">' + escapeHtml(meta.suffix) + '</div>';
  }
  function taskList(kind) {
    return kind === 'initial' ? initialTasks : kind === 'personal' ? personalTasks : invitationTasks;
  }
  function taskRow(kind, id) {
    return all('tr[data-ba-kind]').find(function (row) {
      return row.getAttribute('data-ba-kind') === kind && row.getAttribute('data-ba-task') === id;
    });
  }
  function beginTask(kind, task) {
    if (editor) { return; }
    var tasks = taskList(kind);
    if (!task) {
      task = kind === 'initial'
        ? { id: uid(), name: '', description: '活动开始后可手动领取', rewardCuts: 1, draft: true }
        : kind === 'personal'
          ? { id: uid(), type: 'depositCount', threshold: '3', rewardCuts: 1 }
          : { id: uid(), name: '邀请任务 ' + (invitationTasks.length + 1), conditions: [{ type: 'phone' }], rewardCuts: 1 };
      tasks.push(task);
    }
    task.editing = true;
    editor = { kind: kind, id: task.id, draft: task.draft === true };
    renderTasks();
    var row = taskRow(kind, task.id);
    var first = row && row.querySelector('[data-ba-task-field]');
    if (first && !first.disabled) { first.focus(); }
  }
  function cancelTask() {
    if (!editor) { return; }
    var tasks = taskList(editor.kind);
    var task = tasks.find(function (item) { return item.id === editor.id; });
    if (task && editor.draft) { tasks.splice(tasks.indexOf(task), 1); }
    else if (task) { delete task.editing; }
    var kind = editor.kind;
    editor = null;
    renderTasks();
    var addButton = document.querySelector('[data-ba-add="' + kind + '"]');
    if (addButton) { addButton.focus(); }
  }
  function taskRowError(row, message) {
    var actions = row.querySelector('td:last-child');
    var error = actions.querySelector('.ba-task-error');
    if (!error) {
      error = document.createElement('p');
      error.className = 'ba-task-error';
      error.setAttribute('role', 'alert');
      actions.appendChild(error);
    }
    error.textContent = message;
  }
  function confirmTask() {
    if (!editor) { return; }
    var kind = editor.kind;
    var row = taskRow(kind, editor.id);
    var tasks = taskList(kind);
    var current = tasks.find(function (item) { return item.id === editor.id; });
    if (!row || !current) { editor = null; return; }
    var task = { id: editor.id, rewardCuts: row.querySelector('[data-ba-task-field="rewardCuts"]').value };
    if (kind === 'initial') {
      task.name = row.querySelector('[data-ba-task-field="name"]').value.trim();
      task.description = row.querySelector('[data-ba-task-field="description"]').value.trim();
    } else if (kind === 'personal') {
      task.type = row.querySelector('[data-ba-task-field="type"]').value;
      task.threshold = TYPES[task.type].kind === 'once' ? '1' : row.querySelector('[data-ba-task-field="threshold"]').value;
      if (current.isDefault) { task.isDefault = true; }
    } else {
      task.name = row.querySelector('[data-ba-task-field="name"]').value.trim();
      task.conditions = all('[data-ba-invite-condition]:checked', row).map(function (input) {
        var type = input.getAttribute('data-ba-invite-condition');
        var condition = { type: type };
        if (TYPES[type].kind === 'amount') {
          condition.threshold = row.querySelector('[data-ba-invite-threshold="' + type + '"]').value;
        }
        return condition;
      });
    }
    var error = validateTask(task, kind, tasks.filter(function (item) { return item.id !== editor.id; }));
    if (error) { taskRowError(row, error); return false; }
    task.rewardCuts = Number(task.rewardCuts);
    if (kind === 'personal') {
      task.threshold = TYPES[task.type].kind === 'amount' ? decimalText(decimalHundredths(task.threshold, false)) : String(Number(task.threshold));
    } else if (kind === 'invitation') {
      task.conditions.forEach(function (condition) {
        if (TYPES[condition.type].kind === 'amount') { condition.threshold = decimalText(decimalHundredths(condition.threshold, false)); }
      });
    }
    Object.assign(current, task);
    delete current.editing;
    delete current.draft;
    editor = null;
    renderTasks();
    clearError();
    var button = all('[data-ba-edit]').find(function (item) { return item.getAttribute('data-ba-kind') === kind && item.getAttribute('data-ba-task') === task.id; });
    if (button) { button.focus(); }
    return true;
  }
  function collectRecord() {
    rememberLocale();
    var englishContent = localeDraft('en');
    return {
      id: editId || uid(),
      template: '砍一刀',
      name: byId('bargainName').value.trim(),
      title: byId('bargainTitle').value.trim(),
      startTime: byId('bargainStartTime').value,
      endTime: byId('bargainLongTerm').checked ? '' : byId('bargainEndTime').value,
      longTerm: byId('bargainLongTerm').checked,
      enabled: byId('bargainEnabled').checked,
      sort: byId('bargainSort').value,
      participationDurationMinutes: byId('bargainParticipationMinutes').value,
      agentRestriction: { mode: radioValue('bargainAgentMode'), targets: selectionValues.channels.slice() },
      userTagRestriction: { mode: radioValue('bargainTagMode'), tags: selectionValues.tags.slice() },
      participationApps: all('[data-ba-app]').filter(function (input) { return input.checked; }).map(function (input) { return input.getAttribute('data-ba-app'); }),
      sameDeviceLimit: byId('bargainDeviceEnabled').checked ? byId('bargainSameDeviceLimit').value : 0,
      appTypes: selectedAppTypes(),
      wagerMultiple: byId('bargainWagerMultiple').value,
      wagerGameTypes: selectionValues.gameTypes.slice(),
      rewardAmount: byId('bargainRewardAmount').value,
      initialPercentMin: byId('bargainInitialPercentMin').value,
      initialPercentMax: byId('bargainInitialPercentMax').value,
      totalCutsMin: byId('bargainTotalCutsMin').value,
      totalCutsMax: byId('bargainTotalCutsMax').value,
      initialTasks: copy(initialTasks),
      personalTasks: copy(personalTasks),
      invitationTasks: copy(invitationTasks),
      description: descriptionTextFromHtml(englishContent.descriptionHtml),
      localizedContent: copy(languageDrafts)
    };
  }
  function selectedAppTypes() {
    var value = byId('bargainAppType').value;
    if (value === 'legacy-multiple') { return legacyAppTypes.slice(); }
    return value ? [value] : [];
  }
  function saveActivity() {
    if (isReadOnly) { return false; }
    if (invalidEdit) { return fail('原活动载入失败，请返回活动列表后重新打开。'); }
    if (editor) { return fail('请先确定或取消正在编辑的任务。'); }
    if (pendingImages.size || descriptionImageBusy) { return fail('图片仍在读取，请完成后再保存。'); }
    var record = collectRecord();
    var error = validateRecord(record);
    if (error) { return fail(error); }
    record.participationDurationMinutes = Number(record.participationDurationMinutes);
    record.sameDeviceLimit = Number(record.sameDeviceLimit);
    record.sort = Number(record.sort);
    record.wagerMultiple = decimalText(decimalHundredths(record.wagerMultiple, true));
    record.rewardAmount = decimalText(decimalHundredths(record.rewardAmount, false));
    record.initialPercentMin = decimalText(decimalHundredths(record.initialPercentMin, true));
    record.initialPercentMax = decimalText(decimalHundredths(record.initialPercentMax, true));
    record.totalCutsMin = Number(record.totalCutsMin);
    record.totalCutsMax = Number(record.totalCutsMax);
    try {
      var records = getRecords();
      var index = records.findIndex(function (item) { return item.id === record.id; });
      if (editId && index < 0) { return fail('该活动已不存在，请返回活动列表后重试。'); }
      var now = new Date().toISOString();
      record.updatedAt = now;
      record.createdAt = index < 0 ? now : records[index].createdAt || now;
      if (index < 0) { records.unshift(record); } else { records[index] = record; }
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    } catch (storageError) {
      return fail('保存失败，本地存储不可用、数据异常或空间不足。当前配置已保留，请检查后重试。');
    }
    window.location.href = LIST_URL + '&bargainSaved=1';
    return true;
  }
  function setFieldValue(id, value) {
    byId(id).value = value == null ? '' : String(value);
  }
  function loadActivity() {
    if (!editId) { return false; }
    var original;
    try { original = getRecords().find(function (record) { return record.id === editId; }); }
    catch (error) { invalidEdit = true; return fail('本地活动数据读取失败，请返回活动列表后重试。'); }
    if (original) { original = normalizeRecord(original); }
    if (!original) { invalidEdit = true; return fail('活动不存在，请返回活动列表后重新打开。'); }
    setFieldValue('bargainName', original.name);
    setFieldValue('bargainTitle', original.title);
    setFieldValue('bargainStartTime', original.startTime);
    setFieldValue('bargainEndTime', original.endTime || original.endTimeFallback);
    setFieldValue('bargainSort', original.sort == null ? '0' : original.sort);
    setFieldValue('bargainParticipationMinutes', original.participationDurationMinutes);
    byId('bargainDeviceEnabled').checked = Number(original.sameDeviceLimit) > 0;
    if (byId('bargainDeviceEnabled').checked) { setFieldValue('bargainSameDeviceLimit', original.sameDeviceLimit); }
    var appType = byId('bargainAppType');
    if (original.appTypes.length > 1) {
      legacyAppTypes = original.appTypes.slice();
      var previous = document.createElement('option');
      previous.value = 'legacy-multiple';
      previous.textContent = original.appTypes.join('、') + '（原配置）';
      appType.appendChild(previous);
      appType.value = previous.value;
    } else {
      window.ActivityAppTypes.populateSelect(appType, original.appTypes[0] || '');
    }
    setSelectionValues('gameTypes', original.wagerGameTypes || []);
    setFieldValue('bargainWagerMultiple', original.wagerMultiple);
    setFieldValue('bargainRewardAmount', original.rewardAmount);
    setFieldValue('bargainInitialPercentMin', original.initialPercentMin);
    setFieldValue('bargainInitialPercentMax', original.initialPercentMax);
    setFieldValue('bargainTotalCutsMin', original.totalCutsMin);
    setFieldValue('bargainTotalCutsMax', original.totalCutsMax);
    byId('bargainEnabled').checked = original.enabled !== false;
    byId('bargainEnabledText').textContent = byId('bargainEnabled').checked ? '开启' : '关闭';
    byId('bargainLongTerm').checked = original.longTerm === true;
    setRadioValue('bargainAgentMode', original.agentRestriction.mode || 'unlimited');
    setSelectionValues('channels', original.agentRestriction.targets || []);
    setRadioValue('bargainTagMode', original.userTagRestriction.mode || 'unlimited');
    setSelectionValues('tags', original.userTagRestriction.tags || []);
    all('[data-ba-app]').forEach(function (input) {
      input.checked = !original.participationApps.length || original.participationApps.indexOf(input.getAttribute('data-ba-app')) >= 0;
    });
    initialTasks = copy(original.initialTasks);
    personalTasks = copy(original.personalTasks);
    invitationTasks = copy(original.invitationTasks);
    initLocalizedContent(original);
    return true;
  }
  function applyMode() {
    var title = isReadOnly ? '查看活动' : editId ? '编辑活动' : '新增活动';
    var save = byId('u4');
    var cancel = byId('u5');
    if (save) { save.style.display = isReadOnly ? 'none' : ''; }
    var saveLabel = document.querySelector('#u4_text span');
    if (saveLabel) { saveLabel.textContent = '保存'; }
    if (cancel) {
      var label = cancel.querySelector('#u5_text span');
      if (label) { label.textContent = isReadOnly ? '返回' : '取消'; }
    }
    if (isReadOnly) {
      byId('bargainForm').classList.add('ba-readonly');
      all('input,select,textarea,button', byId('bargainForm')).forEach(function (node) {
        if (!node.hasAttribute('data-ba-nav') && !node.hasAttribute('data-ba-locale-tab')) { node.disabled = true; }
      });
      byId('bargainDescription').setAttribute('contenteditable', 'false');
      byId('bargainDescription').setAttribute('aria-readonly', 'true');
    }
    document.title = title + ' - Free Cash';
  }
  function ready() {
    var form = byId('bargainForm');
    if (!form || form.getAttribute('data-ba-bound') === 'true') { return; }
    form.setAttribute('data-ba-bound', 'true');
    prepareSelectionCatalog();
    window.ActivityAppTypes.populateSelect(byId('bargainAppType'));
    if (!loadActivity()) { initLocalizedContent(null); }
    var device = byId('bargainDeviceEnabled');
    function syncDevice() { byId('bargainDeviceField').hidden = !device.checked; }
    device.addEventListener('change', syncDevice);
    syncDevice();
    ['channels', 'tags', 'gameTypes'].forEach(function (kind) {
      syncSelectionSummary(kind);
      renderSelectionOptions(kind, '');
    });
    syncLongTerm();
    syncRestrictionFields();
    renderTasks();
    applyMode();
    bindActivityImage();
    bindDescriptionImage(form);
    activateSection('basic', form);
    all('[data-ba-nav]', form).forEach(function (button) {
      button.addEventListener('click', function () { activateSection(button.getAttribute('data-ba-nav'), form); });
      button.addEventListener('keydown', function (event) {
        var tabs = all('[data-ba-nav]', form);
        var index = tabs.indexOf(button);
        var next = event.key === 'ArrowRight' ? (index + 1) % tabs.length : event.key === 'ArrowLeft' ? (index + tabs.length - 1) % tabs.length : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : -1;
        if (next >= 0) { event.preventDefault(); tabs[next].focus(); activateSection(tabs[next].getAttribute('data-ba-nav'), form); }
      });
    });
    all('[data-ba-multiselect]', form).forEach(function (control) {
      var kind = control.getAttribute('data-ba-multiselect');
      var definition = selectionDefinition(kind);
      byId(definition.trigger).addEventListener('click', function () {
        var open = byId(definition.dropdown).hidden;
        all('[data-ba-multiselect]', form).forEach(function (other) {
          var otherKind = other.getAttribute('data-ba-multiselect');
          if (otherKind !== kind) { setSelectionOpen(otherKind, false); }
        });
        setSelectionOpen(kind, open);
      });
      byId(definition.search).addEventListener('input', function () { renderSelectionOptions(kind, this.value); });
    });
    document.addEventListener('click', function (event) {
      if (event.target.closest('.ba-multiselect')) { return; }
      all('[data-ba-multiselect]', form).forEach(function (control) {
        setSelectionOpen(control.getAttribute('data-ba-multiselect'), false);
      });
    });
    byId('bargainLongTerm').addEventListener('change', syncLongTerm);
    all('input[name="bargainAgentMode"]').forEach(function (input) { input.addEventListener('change', syncRestrictionFields); });
    all('input[name="bargainTagMode"]').forEach(function (input) { input.addEventListener('change', syncRestrictionFields); });
    byId('bargainEnabled').addEventListener('change', function () {
      byId('bargainEnabledText').textContent = this.checked ? '开启' : '关闭';
    });
    ['bargainInitialPercentMin', 'bargainInitialPercentMax', 'bargainTotalCutsMin', 'bargainTotalCutsMax'].forEach(function (id) {
      byId(id).addEventListener('input', syncProgress);
    });
    form.addEventListener('submit', function (event) { event.preventDefault(); saveActivity(); });
    form.addEventListener('input', clearError);
    form.addEventListener('change', clearError);
    all('[data-ba-command]', form).forEach(function (button) {
      button.addEventListener('mousedown', function (event) { event.preventDefault(); });
      button.addEventListener('click', function () {
        byId('bargainDescription').focus();
        document.execCommand(button.getAttribute('data-ba-command'), false, null);
        updateDescriptionCount();
      });
    });
    byId('bargainDescription').addEventListener('paste', function (event) {
      event.preventDefault();
      if (!event.clipboardData) { return; }
      var html = event.clipboardData.getData('text/html');
      document.execCommand(html ? 'insertHTML' : 'insertText', false, html ? sanitizeDescription(html) : event.clipboardData.getData('text/plain'));
      updateDescriptionCount();
    });
    byId('bargainDescription').addEventListener('drop', function (event) { event.preventDefault(); });
    byId('bargainDescription').addEventListener('input', updateDescriptionCount);
    form.addEventListener('click', function (event) {
      var button = event.target.closest('button');
      if (!button || isReadOnly) { return; }
      if (button.id === 'bargainClearInitial') {
        if (editor || !initialTasks.length || !window.confirm('确定清空全部 ' + initialTasks.length + ' 项初始赠送任务吗？保存活动后生效。')) { return; }
        initialTasks = [];
        renderTasks();
        clearError();
        form.querySelector('[data-ba-add="initial"]').focus();
        return;
      }
      if (button.hasAttribute('data-ba-add')) { beginTask(button.getAttribute('data-ba-add'), null); return; }
      var kind = button.getAttribute('data-ba-kind');
      var tasks = kind === 'initial' ? initialTasks : kind === 'personal' ? personalTasks : invitationTasks;
      var id = button.getAttribute('data-ba-task');
      var task = tasks.find(function (item) { return item.id === id; });
      if (!task) { return; }
      if (editor && (kind !== editor.kind || id !== editor.id)) { return; }
      if (button.hasAttribute('data-ba-confirm-task')) { event.preventDefault(); confirmTask(); }
      else if (button.hasAttribute('data-ba-cancel-task')) { event.preventDefault(); cancelTask(); }
      else if (button.hasAttribute('data-ba-edit')) { beginTask(kind, task); }
      else if (button.hasAttribute('data-ba-delete') && !(kind === 'personal' && task.isDefault) && window.confirm('确定移除该任务吗？保存活动后生效。')) {
        tasks.splice(tasks.indexOf(task), 1);
        renderTasks();
        clearError();
        var addButton = document.querySelector('[data-ba-add="' + kind + '"]');
        if (addButton) { addButton.focus(); }
      }
    });
    form.addEventListener('change', function (event) {
      var target = event.target;
      if (target.matches('[data-ba-select-option]')) {
        var kind = target.getAttribute('data-ba-select-kind');
        var definition = selectionDefinition(kind);
        var values = selectionValues[kind].slice();
        if (target.checked && values.indexOf(target.value) < 0) { values.push(target.value); }
        if (!target.checked) { values = values.filter(function (value) { return value !== target.value; }); }
        setSelectionValues(kind, values);
        var selectedOption = all('[data-ba-select-option]', byId(definition.options)).find(function (option) { return option.value === target.value; });
        if (selectedOption) { selectedOption.focus(); }
      } else if (target.matches('[data-ba-task-field="type"]')) {
        refreshPersonalTaskCondition(target.closest('tr'), target.value);
      } else if (target.matches('[data-ba-invite-condition]')) {
        var threshold = target.closest('label').querySelector('[data-ba-invite-threshold]');
        if (threshold) { threshold.disabled = !target.checked; if (target.checked && !threshold.value) { threshold.focus(); } }
      }
    });
    form.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' && event.target.matches('[data-ba-task-field]:not(select), [data-ba-invite-threshold]')) {
        event.preventDefault();
        confirmTask();
      } else if (event.key === 'Escape' && editor && event.target.closest('tr[data-ba-kind]')) {
        event.preventDefault();
        cancelTask();
      }
    });
    ['u4', 'u5', 'u1'].forEach(function (id, index) {
      var button = byId(id);
      if (!button) { return; }
      button.addEventListener('click', function (event) {
        if (!document.body.classList.contains('bargain-template-active')) { return; }
        event.preventDefault();
        event.stopImmediatePropagation();
        if (index === 0) { saveActivity(); } else { window.location.href = LIST_URL; }
      }, true);
    });
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', ready); } else { ready(); }
})();
