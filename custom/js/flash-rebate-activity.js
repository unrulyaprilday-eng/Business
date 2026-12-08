(function () {
  'use strict';

  var STORAGE_KEY = 'business.promo.flash-rebate.v2';
  var LEGACY_STORAGE_KEY = 'promoFlashRebateActivities';
  var GAME_CONFIG_KEY = 'business.subgames.config.v1';
  var CHANNEL_CONFIG_KEY = 'business.channel-management.v1';
  var LIST_URL = '优惠活动列表.html';
  var MAX_TIERS = 20;
  var MAX_GAMES = 100;
  var MAX_GAME_TEXT = 2000;
  var selectedGames = [];
  var singleGame = null;
  var activeLocale = '';
  var languageDrafts = Object.create(null);
  var pendingImages = new Map();
  var descriptionImageBusy = false;
  var descriptionImageVersion = 0;
  var viewOnly = false;
  var invalidControl = null;
  // Same sample catalog as the subgame list. Its local status overrides apply below.
  var GAME_CATALOG = [
    { id: 'slot-yellowbat::tigerboom', name: 'Tiger Boom', type: '电子', supplier: 'GX-INR', vendor: 'GXgame' },
    { id: '60096', name: 'Crash Touchdown', type: '区块链', supplier: 'GB-USD', vendor: 'JL' },
    { id: 'wg_3025', name: 'Black Myth: Wukong', type: '电子', supplier: 'HG-USD', vendor: 'WG' },
    { id: 'wg_3032', name: 'Mahjong Ways 2', type: '电子', supplier: 'HG-USD', vendor: 'WG' },
    { id: 'wg_3031', name: 'Fortune Tiger', type: '电子', supplier: 'HG-USD', vendor: 'WG' },
    { id: 'wg_3029', name: 'Mahjong Ways', type: '电子', supplier: 'HG-USD', vendor: 'WG' },
    { id: 'wg_3028', name: "Dragon's Treasure2", type: '电子', supplier: 'HG-USD', vendor: 'WG' }
  ];
  var GAME_TYPES = Array.from(new Set(GAME_CATALOG.map(function (game) { return game.type; })));
  var APP_TYPES = [['native', '原生包'], ['pwa', 'PWA 快捷 APP'], ['fast', '极速包']];
  var DEMO_CHANNELS = [
    ['CH1001', 'Facebook 印度主渠道（AAAA）'],
    ['CH1002', 'TikTok 短视频渠道（CCCC）'],
    ['CH1003', 'Google 品牌搜索（DDDD）'],
    ['CH1004', 'PWA 自然推广（PWA01）'],
    ['CH1005', 'Facebook 游戏试玩（APK01）']
  ];

  function byId(id) { return document.getElementById(id); }
  function all(selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); }
  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function sanitizeDescription(html) {
    var template = document.createElement('template');
    var allowedTags = 'P BR DIV SPAN STRONG B EM I U S DEL H1 H2 H3 H4 H5 H6 BLOCKQUOTE UL OL LI A IMG TABLE THEAD TBODY TR TD TH'.split(' ');
    var removedTags = 'SCRIPT STYLE IFRAME OBJECT EMBED SVG MATH LINK META'.split(' ');
    template.innerHTML = String(html || '');
    Array.prototype.forEach.call(template.content.querySelectorAll('*'), function (element) {
      var tag = element.tagName;
      var parent = element.parentNode;
      if (!parent) { return; }
      if (removedTags.indexOf(tag) !== -1) { parent.removeChild(element); return; }
      if (allowedTags.indexOf(tag) === -1) {
        while (element.firstChild) { parent.insertBefore(element.firstChild, element); }
        parent.removeChild(element);
        return;
      }
      Array.prototype.slice.call(element.attributes).forEach(function (attribute) {
        var name = attribute.name.toLowerCase();
        var value = attribute.value.trim();
        var allowed = (tag === 'A' && name === 'href') ||
          (tag === 'IMG' && (name === 'src' || name === 'alt' || name === 'title')) ||
          ((tag === 'TD' || tag === 'TH') && (name === 'colspan' || name === 'rowspan'));
        if (!allowed || /^\s*javascript:/i.test(value)) { element.removeAttribute(attribute.name); return; }
        if (tag === 'A' && name === 'href' && !/^(https?:\/\/|mailto:|\/|\.\.?\/|#)/i.test(value)) { element.removeAttribute(attribute.name); return; }
        if (tag === 'IMG' && name === 'src' && !/^data:image\/(png|jpeg|webp);base64,/i.test(value)) { element.removeAttribute(attribute.name); }
      });
    });
    return template.innerHTML;
  }
  function getDescriptionHtml() {
    var editor = byId('fraDescription');
    return sanitizeDescription(editor.classList.contains('is-source') ? editor.textContent : editor.innerHTML);
  }
  function updateDescriptionCount() {
    var editor = byId('fraDescription');
    if (!editor) { return; }
    var text = editor.classList.contains('is-source') ? editor.textContent : editor.innerText;
    byId('fraDescriptionCharCount').textContent = '字符数：' + String(text || '').replace(/\s/g, '').length;
  }
  function localeDraft(locale) {
    if (!languageDrafts[locale]) { languageDrafts[locale] = { image: '', intro: '', descriptionHtml: '' }; }
    return languageDrafts[locale];
  }
  function renderActivityImage() {
    var source = localeDraft(activeLocale).image;
    var preview = byId('fraBannerPreview');
    if (source) { preview.src = source; }
    else { preview.removeAttribute('src'); }
    preview.hidden = !source;
    byId('fraBannerHint').hidden = Boolean(source);
    byId('fraBannerRemove').hidden = !source || viewOnly;
  }
  function uploadActivityImage(file) {
    if (!file) { return; }
    var locale = activeLocale;
    var control = byId('fraBannerUpload');
    pendingImages.delete(locale);
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 500 * 1024) {
      setError('请上传 JPG、PNG 或 WebP 图片，活动图片最大 500 KB。', control);
      return;
    }
    var reader = new FileReader();
    pendingImages.set(locale, reader);
    function failImage() {
      if (pendingImages.get(locale) !== reader) { return; }
      pendingImages.delete(locale);
      setError('活动图片读取失败，请更换有效图片后重试。', locale === activeLocale ? control : byId('fraLocale'));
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
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  }
  function bindActivityImage() {
    var input = byId('fraBannerFile');
    var upload = byId('fraBannerUpload');
    upload.addEventListener('click', function () { input.click(); });
    upload.addEventListener('dragover', function (event) { event.preventDefault(); });
    upload.addEventListener('drop', function (event) {
      event.preventDefault();
      if (viewOnly) { return; }
      clearError();
      uploadActivityImage(event.dataTransfer && event.dataTransfer.files[0]);
    });
    input.addEventListener('change', function () {
      clearError();
      uploadActivityImage(input.files && input.files[0]);
      input.value = '';
    });
    byId('fraBannerRemove').addEventListener('click', function () {
      pendingImages.delete(activeLocale);
      localeDraft(activeLocale).image = '';
      input.value = '';
      renderActivityImage();
      clearError();
    });
  }
  function insertDescriptionImage(file, editor) {
    if (!file) { return; }
    var version = ++descriptionImageVersion;
    var locale = activeLocale;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 1024 * 1024) {
      descriptionImageBusy = false;
      setError(file.size > 1024 * 1024 ? '说明内的图片不能超过 1 MB。' : '请使用 PNG、JPG 或 WebP 图片。', editor);
      return;
    }
    descriptionImageBusy = true;
    var reader = new FileReader();
    reader.onload = function () {
      if (version !== descriptionImageVersion) { return; }
      descriptionImageBusy = false;
      if (locale === activeLocale && editor.isContentEditable && !editor.classList.contains('is-source')) {
        editor.focus();
        document.execCommand('insertImage', false, reader.result);
        updateDescriptionCount();
        return;
      }
      var content = localeDraft(locale);
      var source = '<p><img src="' + escapeHtml(reader.result) + '" alt=""></p>';
      content.descriptionHtml = (locale === activeLocale ? getDescriptionHtml() : content.descriptionHtml) + source;
      if (locale === activeLocale) {
        if (editor.classList.contains('is-source')) { editor.textContent = content.descriptionHtml; }
        else { editor.innerHTML = content.descriptionHtml; }
        updateDescriptionCount();
      }
    };
    reader.onerror = function () {
      if (version !== descriptionImageVersion) { return; }
      descriptionImageBusy = false;
      setError('说明图片读取失败，请重试。', locale === activeLocale ? editor : byId('fraLocale'));
    };
    reader.readAsDataURL(file);
  }
  function setDescriptionMode(mode, html) {
    var editor = byId('fraDescription');
    var sourceMode = mode === 'source';
    var previewMode = mode === 'preview';
    var content = html == null ? getDescriptionHtml() : sanitizeDescription(html);
    editor.classList.toggle('is-source', sourceMode);
    editor.classList.toggle('is-preview', previewMode);
    editor.setAttribute('contenteditable', String(!viewOnly && !previewMode));
    if (sourceMode) { editor.textContent = content; }
    else { editor.innerHTML = content; }
    all('[data-fra-mode]', byId('flashRebateForm')).forEach(function (button) {
      button.setAttribute('aria-pressed', String(button.getAttribute('data-fra-mode') === mode));
    });
    updateDescriptionCount();
  }
  function bindDescriptionEditor(form) {
    var editor = byId('fraDescription');
    var imageInput = byId('fraDescriptionImage');
    function canFormat() {
      return !viewOnly && !editor.classList.contains('is-source') && !editor.classList.contains('is-preview');
    }
    Array.prototype.forEach.call(form.querySelectorAll('[data-fra-command]'), function (button) {
      button.addEventListener('mousedown', function (event) { event.preventDefault(); });
      button.addEventListener('click', function () {
        if (!canFormat()) { return; }
        editor.focus();
        document.execCommand(button.getAttribute('data-fra-command'), false, button.getAttribute('data-fra-value') || null);
        updateDescriptionCount();
      });
    });
    Array.prototype.forEach.call(form.querySelectorAll('[data-fra-action]'), function (button) {
      button.addEventListener('mousedown', function (event) { event.preventDefault(); });
      button.addEventListener('click', function () {
        if (!canFormat()) { return; }
        var action = button.getAttribute('data-fra-action');
        if (action === 'link') {
          var url = window.prompt('请输入链接地址');
          if (!url || !/^(https?:\/\/|mailto:)/i.test(url)) { return; }
          editor.focus();
          document.execCommand('createLink', false, url);
        } else if (action === 'image') {
          imageInput.click();
        } else if (action === 'table') {
          editor.focus();
          document.execCommand('insertHTML', false, '<table><tbody><tr><td><br></td><td><br></td></tr><tr><td><br></td><td><br></td></tr></tbody></table><p><br></p>');
        }
        updateDescriptionCount();
      });
    });
    Array.prototype.forEach.call(form.querySelectorAll('[data-fra-mode]'), function (button) {
      button.addEventListener('mousedown', function (event) { event.preventDefault(); });
      button.addEventListener('click', function () {
        var mode = button.getAttribute('data-fra-mode');
        setDescriptionMode(editor.classList.contains('is-' + mode) ? '' : mode);
      });
    });
    imageInput.addEventListener('change', function () {
      insertDescriptionImage(imageInput.files && imageInput.files[0], editor);
      imageInput.value = '';
    });
    editor.addEventListener('input', updateDescriptionCount);
    editor.addEventListener('paste', function (event) {
      var html = event.clipboardData && event.clipboardData.getData('text/html');
      if (!html || !canFormat()) { return; }
      event.preventDefault();
      document.execCommand('insertHTML', false, sanitizeDescription(html));
      updateDescriptionCount();
    });
    updateDescriptionCount();
  }
  function rememberLocale() {
    var content = localeDraft(activeLocale);
    content.intro = byId('fraIntro').value;
    content.descriptionHtml = getDescriptionHtml();
  }
  function syncLocaleTabs(locale) {
    all('[data-fra-locale-tab]').forEach(function (button) {
      var active = button.getAttribute('data-fra-locale-tab') === locale;
      button.setAttribute('aria-selected', String(active));
      button.classList.toggle('is-active', active);
    });
  }
  function showLocale(locale) {
    activeLocale = locale;
    var content = localeDraft(locale);
    byId('fraIntro').value = content.intro;
    setDescriptionMode('', content.descriptionHtml);
    renderActivityImage();
    syncLocaleTabs(locale);
  }
  function initLocalizedContent(record) {
    var select = byId('fraLocale');
    var localized = record && record.localizedContent;
    if (localized && typeof localized === 'object') {
      Object.keys(localized).forEach(function (locale) {
        var source = localized[locale];
        if (!source || typeof source !== 'object') { return; }
        languageDrafts[locale] = {
          image: /^data:image\/(png|jpeg|webp);base64,/i.test(source.image) ? source.image : '',
          intro: typeof source.intro === 'string' ? source.intro : '',
          descriptionHtml: sanitizeDescription(source.descriptionHtml)
        };
      });
    } else {
      var legacy = localeDraft(select.value);
      var image = record && (record.banner || record.bannerImage || record.detailImage);
      legacy.image = /^data:image\/(png|jpeg|webp);base64,/i.test(image) ? image : '';
      legacy.descriptionHtml = record && typeof record.descriptionHtml === 'string' ? sanitizeDescription(record.descriptionHtml) : getDescriptionHtml();
    }
    showLocale(select.value);
    select.addEventListener('change', function () {
      if (!viewOnly) { rememberLocale(); }
      showLocale(select.value);
      clearError();
    });
    all('[data-fra-locale-tab]').forEach(function (button) {
      button.addEventListener('click', function () {
        select.value = button.getAttribute('data-fra-locale-tab');
        select.dispatchEvent(new Event('change', { bubbles: true }));
      });
    });
  }
  function readLocal(key) {
    try { return JSON.parse(window.localStorage.getItem(key)); }
    catch (error) { return null; }
  }
  function allGames() {
    var saved = readLocal(GAME_CONFIG_KEY);
    return GAME_CATALOG.filter(function (game) {
      return !Array.isArray(saved) || !saved.some(function (entry) {
        return entry && entry.id === game.id && entry.supplier === game.supplier && entry.vendor === game.vendor && entry.enabled === false;
      });
    });
  }
  function readRecords() {
    var records = readLocal(STORAGE_KEY);
    if (records === null) { records = readLocal(LEGACY_STORAGE_KEY); }
    return Array.isArray(records) ? records.filter(function (record) { return record && typeof record.id === 'string'; }) : [];
  }
  function nextActivityId(records) {
    var sequence = 1024;
    while ((records || []).some(function (record) { return record.id === 'FR-' + sequence; })) { sequence += 1; }
    return 'FR-' + sequence;
  }
  function writeRecords(records) {
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records)); return true; }
    catch (error) { window.alert('打码赠金活动保存失败，请检查浏览器存储空间后重试。'); return false; }
  }
  function setError(message, control) {
    var node = byId('fraError');
    if (!node) { window.alert(message); return; }
    clearError();
    node.textContent = message;
    node.hidden = false;
    if (control) {
      invalidControl = control;
      control.setAttribute('aria-invalid', 'true');
      control.setAttribute('aria-errormessage', 'fraError');
      control.focus({ preventScroll: true });
      control.scrollIntoView({ block: 'nearest' });
    }
  }
  function clearError() {
    var node = byId('fraError');
    if (node) { node.hidden = true; }
    if (invalidControl) {
      invalidControl.removeAttribute('aria-invalid');
      invalidControl.removeAttribute('aria-errormessage');
      invalidControl = null;
    }
  }
  function syncLongTerm() {
    var longTerm = byId('fraLongTerm').checked;
    byId('fraEnd').disabled = longTerm || viewOnly;
    byId('fraEnd').required = !longTerm;
    byId('fraTimePickerButton').disabled = longTerm || viewOnly;
  }
  function radioValue(name) {
    var control = byId('flashRebateForm').querySelector('input[name="' + name + '"]:checked');
    return control ? control.value : '';
  }
  function selectRadio(name, value) {
    all('input[name="' + name + '"]', byId('flashRebateForm')).forEach(function (control) {
      control.checked = control.value === value;
    });
  }
  function checkedValues(id) {
    return all('input[type="checkbox"]:checked', byId(id)).map(function (input) { return input.value; });
  }
  function selectedValues(id) {
    return all('option', byId(id)).filter(function (option) { return option.selected; })
      .map(function (option) { return option.value; }).filter(Boolean);
  }
  function renderSelectOptions(id, options, placeholder, selected) {
    var select = byId(id);
    var values = options.slice();
    var value = selected == null ? '' : String(selected);
    if (value && !values.some(function (option) { return String(option[0]) === value; })) {
      values.push([value, value + '（当前不可用）']);
    }
    select.innerHTML = '<option value="">' + escapeHtml(placeholder) + '</option>' +
      values.map(function (option) {
        return '<option value="' + escapeHtml(option[0]) + '">' + escapeHtml(option[1]) + '</option>';
      }).join('');
    select.value = value;
  }
  function addSelectOptions(id, options) {
    var select = byId(id);
    options.forEach(function (item) {
      var option = document.createElement('option');
      option.value = item[0];
      option.textContent = item[1];
      select.appendChild(option);
    });
  }
  function channelOptions() {
    var config = readLocal(CHANNEL_CONFIG_KEY);
    if (!config || !Array.isArray(config.channels)) { return DEMO_CHANNELS; }
    return config.channels.filter(function (item) {
      return item && typeof item.id === 'string' && item.name && item.status !== 'disabled';
    }).map(function (item) { return [item.id, item.name + (item.code ? '（' + item.code + '）' : '')]; });
  }
  function renderChannelPickerOptions(query) {
    var container = byId('fraAgentChannelOptions');
    var needle = String(query || '').trim().toLowerCase();
    var options = all('option', byId('fraAgentChannel')).filter(function (option) {
      return !needle || (option.textContent + ' ' + option.value).toLowerCase().indexOf(needle) !== -1;
    });
    container.innerHTML = options.map(function (option) {
      var selected = option.selected;
      return '<label class="fra-search-option fra-option" role="option" aria-selected="' + selected + '">' +
        '<input type="checkbox" data-fra-channel-option value="' + escapeHtml(option.value) + '"' +
        (selected ? ' checked' : '') + '><span>' + escapeHtml(option.textContent) + '</span></label>';
    }).join('') || '<p class="fra-search-empty">没有匹配的渠道。</p>';
  }
  function renderChannelPickerSummary() {
    var selected = all('option', byId('fraAgentChannel')).filter(function (option) { return option.selected; });
    var names = selected.map(function (option) { return option.textContent; });
    var summary = !names.length ? '请选择渠道' :
      names.length <= 2 ? names.join('、') : names.slice(0, 2).join('、') + ' 等 ' + names.length + ' 个渠道';
    byId('fraAgentChannelSummary').textContent = summary;
    byId('fraAgentChannelTrigger').setAttribute('aria-label',
      names.length ? '已选择 ' + names.length + ' 个渠道：' + names.join('、') : '请选择渠道');
  }
  function setChannelPickerOpen(open) {
    var dropdown = byId('fraAgentChannelDropdown');
    var trigger = byId('fraAgentChannelTrigger');
    dropdown.hidden = !open;
    trigger.setAttribute('aria-expanded', String(open));
    if (open) {
      renderChannelPickerOptions(byId('fraAgentChannelSearch').value);
      byId('fraAgentChannelSearch').focus();
    }
  }
  function populateChannelPicker(selectedIds) {
    var select = byId('fraAgentChannel');
    var selected = Array.isArray(selectedIds) ? selectedIds.map(String) : [];
    var options = channelOptions();
    var known = new Set(options.map(function (option) { return String(option[0]); }));
    selected.forEach(function (id) {
      if (!known.has(id)) { options.push([id, id + '（当前不可用）']); }
    });
    select.innerHTML = options.map(function (option) {
      return '<option value="' + escapeHtml(option[0]) + '"' +
        (selected.indexOf(String(option[0])) !== -1 ? ' selected' : '') + '>' +
        escapeHtml(option[1]) + '</option>';
    }).join('');
    byId('fraAgentChannelSearch').value = '';
    setChannelPickerOpen(false);
    renderChannelPickerSummary();
    renderChannelPickerOptions('');
  }
  function setChannelSelected(id, selected) {
    var option = all('option', byId('fraAgentChannel')).find(function (item) { return item.value === id; });
    if (option) { option.selected = selected; }
    renderChannelPickerSummary();
    all('[data-fra-channel-option]', byId('fraAgentChannelOptions')).forEach(function (input) {
      if (input.value !== id) { return; }
      input.checked = selected;
      input.closest('[role="option"]').setAttribute('aria-selected', String(selected));
    });
  }
  function tagOptions() {
    var store = window.MemberTagStore;
    if (!store) { return []; }
    return store.getTags().filter(function (tag) { return tag.enabled !== false; })
      .map(function (tag) { return [String(tag.id), tag.name]; });
  }
  function syncRestrictions() {
    var agentMode = radioValue('fraAgentMode');
    byId('fraAgentChannelField').hidden = agentMode.indexOf('-channel') === -1;
    byId('fraTagSelector').hidden = radioValue('fraTagMode') === 'all';
  }
  function populateRestrictions(restrictions) {
    var saved = restrictions || {};
    var agent = saved.agent || {};
    var tags = saved.tags || {};
    var channelIds = Array.isArray(agent.channelIds) ? agent.channelIds : (agent.channelId ? [agent.channelId] : []);
    var agentMode = agent.mode;
    if (['all', 'include-channel', 'exclude-channel'].indexOf(agentMode) === -1) {
      if (agentMode === 'include' || agentMode === 'exclude') {
        agentMode = channelIds.length ? agentMode + '-channel' : 'all';
      } else { agentMode = 'all'; }
    }
    selectRadio('fraAgentMode', agentMode);
    selectRadio('fraTagMode', tags.mode === 'include' || tags.mode === 'exclude' ? tags.mode : 'all');
    populateChannelPicker(channelIds);
    renderSelectOptions('fraPlayerTag', tagOptions(), '请选择用户标签', (tags.tagIds || [])[0]);
    all('input[type="checkbox"]', byId('fraAppTargets')).forEach(function (control) {
      var targets = saved.appTargets;
      if (Array.isArray(targets) && targets.indexOf('web') !== -1 && targets.indexOf('pc') === -1) {
        targets = targets.concat('pc');
      }
      control.checked = !Array.isArray(targets) || targets.indexOf(control.value) !== -1;
    });
    byId('fraDeviceLimit').checked = saved.sameDeviceLimit === true;
    byId('fraAppType').value = saved.appType || '';
    syncRestrictions();
  }
  function collectRestrictions() {
    var agent = radioValue('fraAgentMode');
    var tags = radioValue('fraTagMode');
    var channelMode = agent.indexOf('-channel') !== -1;
    var tagId = byId('fraPlayerTag').value;
    return {
      agent: {
        mode: agent,
        channelIds: channelMode ? selectedValues('fraAgentChannel') : []
      },
      tags: { mode: tags, tagIds: tags !== 'all' && tagId ? [tagId] : [] },
      appTargets: checkedValues('fraAppTargets'),
      sameDeviceLimit: byId('fraDeviceLimit').checked,
      appType: byId('fraAppType').value
    };
  }
  function goPath(id) { return 'play/' + encodeURIComponent(id); }
  function goMatches(link, id) {
    var match = /^(?:\.\/|\/)?play\/([^/?#\\]+)\/?(?:[?#].*)?$/.exec(link);
    try { return Boolean(match) && decodeURIComponent(match[1]) === id; }
    catch (error) { return false; }
  }
  function bindingOf(record) {
    var binding = record.binding;
    return binding && ['single', 'manual', 'type'].indexOf(binding.mode) !== -1 ? binding : { mode: 'manual' };
  }
  function gamesForRecord(record) {
    var hasGames = Array.isArray(record.selectedGames) && record.selectedGames.length;
    var ids = Array.isArray(record.selectedIds) ? record.selectedIds : [];
    var games = hasGames ? record.selectedGames : ids.map(function (id, index) {
      return { id: id, name: (record.selectedNames || [])[index] };
    });
    return games.filter(function (game) { return game && (game.id || game.key || game.name); }).map(function (game) {
      var id = String(game.id || game.key || game.name);
      var known = GAME_CATALOG.find(function (item) { return item.id === id; });
      if (!known && !record.binding) { known = GAME_CATALOG.find(function (item) { return item.name === game.name; }); }
      return { id: known ? known.id : id, name: known ? known.name : game.name || id, text: String(game.text || '') };
    });
  }
  function renderGameSearch(mode) {
    var single = mode === 'single';
    var input = byId(single ? 'fraSingleSearch' : 'fraGameSearch');
    var container = byId(single ? 'fraSingleResults' : 'fraGames');
    var query = input.value.trim().toLowerCase();
    if (!query) {
      container.innerHTML = '<p class="fra-empty-selection">输入游戏名称或 ID 搜索。</p>';
      return;
    }
    var games = allGames().filter(function (game) {
      return (game.name + ' ' + game.id).toLowerCase().indexOf(query) !== -1;
    });
    container.innerHTML = games.map(function (game) {
      var name = '<span class="fra-choice-copy"><strong>' + escapeHtml(game.name) + '</strong><small>ID：' + escapeHtml(game.id) + '</small></span>';
      if (single) {
        var chosen = Boolean(singleGame && singleGame.id === game.id);
        return '<div class="fra-choice">' + name + '<button type="button" data-fra-single-game="' +
          escapeHtml(game.id) + '"' + (chosen ? ' disabled' : '') + '>' + (chosen ? '已绑定' : '选择') + '</button></div>';
      }
      var checked = selectedGames.some(function (selected) { return selected.id === game.id; });
      return '<label class="fra-choice fra-option">' + name + '<input type="checkbox" data-fra-manual-game="' +
        escapeHtml(game.id) + '" aria-label="选择 ' + escapeHtml(game.name) + '"' + (checked ? ' checked' : '') +
        (!checked && selectedGames.length >= MAX_GAMES ? ' disabled' : '') + '></label>';
    }).join('') || '<p class="fra-empty-selection">没有匹配的可绑定游戏。</p>';
  }
  function renderSingleGame() {
    var summary = byId('fraSingleSelected');
    summary.textContent = singleGame ? '已绑定：' + singleGame.name + '（' + singleGame.id + '）' +
      (allGames().some(function (game) { return game.id === singleGame.id; }) ? '' : ' · 当前不可用') : '尚未绑定游戏。';
    if (!viewOnly) { renderGameSearch('single'); }
  }
  function renderSelectedGames() {
    var container = byId('fraSelectedGames');
    var enabledIds = new Set(allGames().map(function (game) { return game.id; }));
    byId('fraSelectionSummary').textContent = '已选 ' + selectedGames.length + ' / ' + MAX_GAMES + ' 款游戏';
    byId('fraGamePickerSummary').textContent = selectedGames.length ?
      (selectedGames.length <= 3 ? selectedGames.map(function (game) { return game.name; }).join('、') :
        selectedGames.slice(0, 3).map(function (game) { return game.name; }).join('、') + ' 等 ' + selectedGames.length + ' 款游戏') : '请选择游戏';
    container.innerHTML = selectedGames.map(function (game) {
      return '<article class="fra-selected-game">' +
        '<div class="fra-selected-game-head"><span class="fra-game-number">' + escapeHtml(game.name) + '</span>' +
        (viewOnly ? '' : '<button type="button" data-fra-remove-game="' + escapeHtml(game.id) +
          '" aria-label="移除 ' + escapeHtml(game.name) + '">移除</button>') +
        '<small>ID：' + escapeHtml(game.id) + (enabledIds.has(game.id) ? '' : ' · 当前不可用') + '</small></div>' +
        '<label><span>配套文字</span><textarea data-fra-copy="' + escapeHtml(game.id) + '" maxlength="' + MAX_GAME_TEXT +
        '" rows="2" placeholder="请输入该游戏专属的活动文案"' + (viewOnly ? ' readonly' : '') + '>' + escapeHtml(game.text) + '</textarea></label>' +
        '</article>';
    }).join('') || '<p class="fra-empty-selection">' + (viewOnly ? '未选择游戏。' : '请从上方搜索并勾选游戏。') + '</p>';
  }
  function renderTypeSummary() {
    var type = byId('fraGameType').value;
    var count = type ? allGames().filter(function (game) { return game.type === type; }).length : 0;
    byId('fraTypeSummary').textContent = type ?
      ('当前目录有 ' + count + ' 款可用游戏。' + (count ? '名单随游戏目录更新。' : '该类型暂无可展示游戏。')) :
      '请选择游戏类型，活动游戏名单将随当前目录更新。';
  }
  function syncBinding() {
    var mode = radioValue('fraBindingMode');
    all('[data-fra-binding-panel]', byId('flashRebateForm')).forEach(function (panel) {
      panel.hidden = panel.getAttribute('data-fra-binding-panel') !== mode;
    });
    if (mode === 'single') { renderSingleGame(); }
    if (mode === 'manual') {
      renderSelectedGames();
      if (!viewOnly) { renderGameSearch('manual'); }
      else { byId('fraGamePickerTrigger').disabled = true; }
    }
    if (mode === 'type') { renderTypeSummary(); }
  }
  function createTierRow(tier, index) {
    tier = tier || {};
    return '<tr><td class="fra-tier-index">第' + (index + 1) + '档</td>' +
      '<td><input data-fra-threshold type="number" min="0" step="any" placeholder="请输入流水门槛" required value="' + escapeHtml(tier.threshold == null ? '' : tier.threshold) + '" aria-label="第' + (index + 1) + '档累计有效流水"></td>' +
      '<td><input data-fra-reward type="number" min="0.01" step="0.01" placeholder="请输入固定金额" required value="' + escapeHtml(tier.reward == null ? '' : tier.reward) + '" aria-label="第' + (index + 1) + '档固定奖励金额"></td>' +
      '<td class="fra-tier-actions"><button type="button" data-fra-insert-tier aria-label="在第' + (index + 1) + '档下方新增">＋</button>' +
      '<button type="button" data-fra-remove-tier aria-label="删除第' + (index + 1) + '档">−</button></td></tr>';
  }
  function syncTierRows() {
    var rows = all('tr', byId('fraTierRows'));
    rows.forEach(function (row, index) {
      row.querySelector('.fra-tier-index').textContent = '第' + (index + 1) + '档';
      row.querySelector('[data-fra-threshold]').setAttribute('aria-label', '第' + (index + 1) + '档累计有效流水');
      row.querySelector('[data-fra-reward]').setAttribute('aria-label', '第' + (index + 1) + '档固定奖励金额');
      row.querySelector('[data-fra-insert-tier]').setAttribute('aria-label', '在第' + (index + 1) + '档下方新增');
      row.querySelector('[data-fra-remove-tier]').setAttribute('aria-label', '删除第' + (index + 1) + '档');
      row.querySelector('[data-fra-insert-tier]').disabled = viewOnly || rows.length >= MAX_TIERS;
      row.querySelector('[data-fra-remove-tier]').disabled = viewOnly || rows.length <= 1;
    });
    byId('fraAddTier').disabled = viewOnly || rows.length >= MAX_TIERS;
    byId('fraAddTier').textContent = rows.length >= MAX_TIERS ? '已达档位上限' : '＋ 新增档位';
  }
  function renderTiers(tiers) {
    var values = Array.isArray(tiers) && tiers.length ? tiers : [{}];
    byId('fraTierRows').innerHTML = values.slice(0, MAX_TIERS).map(createTierRow).join('');
    syncTierRows();
  }
  function readTiers() {
    return all('tr', byId('fraTierRows')).map(function (row) {
      return {
        threshold: row.querySelector('[data-fra-threshold]').value.trim(),
        reward: row.querySelector('[data-fra-reward]').value.trim()
      };
    });
  }
  function populateForm(record) {
    var binding = bindingOf(record);
    var games = gamesForRecord(record);
    byId('fraActivityIdField').hidden = false;
    byId('fraActivityId').value = record.id;
    byId('fraName').value = record.name || '';
    byId('fraTitle').value = record.title || '';
    byId('fraStart').value = record.startTime || '';
    byId('fraEnd').value = record.endTime || '';
    byId('fraLongTerm').checked = record.longTerm === true;
    byId('fraWagerMultiple').value = record.wagerMultiple == null ? '1' : record.wagerMultiple;
    byId('fraSort').value = record.sort == null ? '' : record.sort;
    selectRadio('fraEnabled', record.enabled !== false ? 'on' : 'off');
    selectRadio('fraBindingMode', binding.mode);
    if (binding.mode === 'manual') { selectedGames = games; }
    if (binding.mode === 'single' && binding.gameId) {
      singleGame = games.find(function (game) { return game.id === binding.gameId; }) ||
        { id: binding.gameId, name: binding.gameId, text: '' };
      byId('fraGoLink').value = binding.goLink || '';
      byId('fraSingleCopy').value = singleGame.text;
    }
    if (binding.mode === 'type') { byId('fraGameType').value = binding.gameType || ''; }
    renderTiers(record.tiers);
  }
  function collectRecord(existing) {
    var mode = radioValue('fraBindingMode');
    var binding = { mode: mode };
    var games = [];
    if (mode === 'manual') { games = selectedGames.slice(); }
    if (mode === 'single') {
      binding.gameId = singleGame ? singleGame.id : '';
      binding.goLink = byId('fraGoLink').value.trim();
      if (singleGame) {
        games = [{ id: singleGame.id, name: singleGame.name, text: byId('fraSingleCopy').value }];
      }
    }
    if (mode === 'type') { binding.gameType = byId('fraGameType').value; }
    rememberLocale();
    var record = Object.assign({}, existing, {
      id: existing ? existing.id : byId('fraActivityId').value,
      name: byId('fraName').value.trim(),
      title: byId('fraTitle').value.trim(),
      template: '打码赠金',
      startTime: byId('fraStart').value,
      endTime: byId('fraEnd').value,
      longTerm: byId('fraLongTerm').checked,
      wagerMultiple: byId('fraWagerMultiple').value.trim(),
      sort: Number(byId('fraSort').value || 0),
      enabled: radioValue('fraEnabled') === 'on',
      visible: !existing || existing.visible !== false,
      createdAt: existing ? existing.createdAt : new Date().toISOString(),
      binding: binding,
      scopeLabel: mode === 'type' ? '游戏类型：' + binding.gameType : '游戏：' + games.map(function (game) { return game.name; }).join('、'),
      selectedIds: games.map(function (game) { return game.id; }),
      selectedNames: games.map(function (game) { return game.name; }),
      selectedGames: games,
      restrictions: collectRestrictions(),
      tiers: readTiers(),
      localizedContent: languageDrafts
    });
    // Legacy single-language content was migrated into localizedContent.
    delete record.banner;
    delete record.bannerImage;
    delete record.descriptionHtml;
    return record;
  }
  function bindingIssue(record) {
    var binding = bindingOf(record);
    var available = new Set(allGames().map(function (game) { return game.id; }));
    if (binding.mode === 'type') {
      return GAME_TYPES.indexOf(binding.gameType) !== -1 ? null :
        ['fraGameType', '请选择当前目录中的游戏类型。'];
    }
    if (binding.mode === 'single') {
      if (!binding.gameId) { return ['fraSingleSearch', '请绑定一款游戏。']; }
      if (!available.has(binding.gameId)) { return ['fraSingleSearch', '已绑定游戏当前不可用，请重新选择。']; }
      if (!binding.goLink) { return ['fraGoLink', '请输入绑定游戏的 Go 链接。']; }
      if (!goMatches(binding.goLink, binding.gameId)) { return ['fraGoLink', 'Go 链接须指向已绑定的游戏。']; }
      var single = gamesForRecord(record)[0];
      return single && single.text.length > MAX_GAME_TEXT ? ['fraSingleCopy', '游戏配套文字最多 2,000 字。'] : null;
    }
    var games = gamesForRecord(record);
    if (!games.length) { return ['fraGameSearch', '请至少选择一款游戏。']; }
    if (games.length > MAX_GAMES) { return ['fraGameSearch', '最多手选 100 款游戏。']; }
    for (var index = 0; index < games.length; index += 1) {
      var game = games[index];
      if (!available.has(game.id)) { return ['fraGameSearch', '游戏「' + game.name + '」当前不可用，请移除或重新选择。']; }
      if (game.text.length > MAX_GAME_TEXT) { return ['fraGameSearch', '游戏「' + game.name + '」的配套文字最多 2,000 字。']; }
    }
    return null;
  }
  function tierIssue(tiers) {
    if (!Array.isArray(tiers) || !tiers.length || tiers.length > MAX_TIERS) { return [null, 0, '请配置 1 至 20 个奖励档位。']; }
    for (var index = 0; index < tiers.length; index += 1) {
      var tier = tiers[index] || {};
      var threshold = Number(tier.threshold);
      var reward = Number(tier.reward);
      var rowNumber = '第 ' + (index + 1) + ' 档';
      if (!Number.isFinite(threshold) || threshold <= 0) {
        return ['threshold', index, rowNumber + '累计有效打码量须大于 0。'];
      }
      if (index > 0 && threshold <= Number(tiers[index - 1].threshold)) {
        return ['threshold', index, rowNumber + '累计有效打码量须高于上一档。'];
      }
      if (!Number.isFinite(reward) || reward <= 0) {
        return ['reward', index, rowNumber + '固定奖励金额须大于 0。'];
      }
      if (!/^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(String(tier.reward))) {
        return ['reward', index, rowNumber + '固定奖励金额最多两位小数。'];
      }
    }
    return null;
  }
  function configIssue(record) {
    var wagerMultiple = Number(record.wagerMultiple);
    var restrictions = record.restrictions || {};
    var agent = restrictions.agent || {};
    var tags = restrictions.tags || {};
    if (!record.name) { return ['fraName', '请输入活动名称。']; }
    if (!record.title) { return ['fraTitle', '请输入活动标题。']; }
    if (!record.startTime) { return ['fraStart', '请选择活动开始时间。']; }
    if (!record.longTerm && !record.endTime) { return ['fraEnd', '请选择活动结束时间，或勾选长期有效。']; }
    if (!record.longTerm && record.endTime <= record.startTime) { return ['fraEnd', '活动结束时间必须晚于开始时间。']; }
    if (record.sort != null && (!Number.isSafeInteger(Number(record.sort)) || Number(record.sort) < 0)) { return ['fraSort', '排序请输入大于或等于 0 的整数。']; }
    if ((agent.mode === 'include-channel' || agent.mode === 'exclude-channel') && !(agent.channelIds || []).length) {
      return ['fraAgentChannelTrigger', '请选择要' + (agent.mode === 'exclude-channel' ? '排除' : '包含') + '的渠道。'];
    }
    if (tags.mode && tags.mode !== 'all' && !(tags.tagIds || []).length) {
      return ['fraPlayerTag', '请选择要' + (tags.mode === 'exclude' ? '排除' : '包含') + '的用户标签。'];
    }
    if (restrictions.appTargets && !restrictions.appTargets.length) {
      return ['fraAppTargets', '请至少选择一个参与终端。'];
    }
    var invalidBinding = bindingIssue(record);
    if (invalidBinding) { return invalidBinding; }
    if (record.wagerMultiple === '' || !Number.isFinite(wagerMultiple) || wagerMultiple < 0) {
      return ['fraWagerMultiple', '请输入大于或等于 0 的奖金打码倍数。'];
    }
    var rewardIssue = tierIssue(record.tiers);
    if (rewardIssue) { return ['fraAddTier', rewardIssue[2], rewardIssue[0], rewardIssue[1]]; }
    return null;
  }
  function showConfigIssue(issue) {
    var control = byId(issue[0]);
    if (issue[2]) {
      control = all('[data-fra-' + issue[2] + ']', byId('fraTierRows'))[issue[3]] || control;
    } else if (issue[0] === 'fraAppTargets') {
      control = control.querySelector('input');
    }
    setError(issue[1], control);
  }
  function validateRecord(record) {
    var issue = configIssue(record);
    if (issue) { showConfigIssue(issue); return false; }
    if (pendingImages.size || descriptionImageBusy) { setError('图片仍在读取，请完成后再保存。'); return false; }
    return true;
  }
  function copyActivityId() {
    var id = byId('fraActivityId');
    var status = byId('fraCopyStatus');
    function fallback() {
      id.focus();
      id.select();
      try {
        status.textContent = document.execCommand('copy') ? '已复制' : '请手动复制选中的活动 ID';
      } catch (error) { status.textContent = '请手动复制选中的活动 ID'; }
    }
    if (window.navigator.clipboard && window.navigator.clipboard.writeText) {
      window.navigator.clipboard.writeText(id.value).then(function () { status.textContent = '已复制'; }, fallback);
    } else { fallback(); }
  }
  function insertTier(after) {
    var rows = byId('fraTierRows');
    if (rows.children.length >= MAX_TIERS) { return; }
    if (after) { after.insertAdjacentHTML('afterend', createTierRow(null, after.rowIndex)); }
    else { rows.insertAdjacentHTML('beforeend', createTierRow(null, rows.children.length)); }
    syncTierRows();
    (after ? after.nextElementSibling : rows.lastElementChild).querySelector('[data-fra-threshold]').focus();
  }
  function enableViewMode(form) {
    form.closest('.fra-dialog').classList.add('is-view');
    all('input, textarea, select, button', form).forEach(function (control) {
      if (control.id === 'fraLocale' || control.hasAttribute('data-fra-locale-tab') || control.hasAttribute('data-fra-copy-id')) { return; }
      if (control.tagName === 'TEXTAREA' || control.type === 'text' || control.type === 'number') {
        control.readOnly = true;
      } else { control.disabled = true; }
    });
    byId('fraGameSearch').closest('.fra-game-search').hidden = true;
    byId('fraGames').hidden = true;
    byId('fraSingleSearch').closest('label').hidden = true;
    byId('fraSingleResults').hidden = true;
    byId('fraBannerHint').querySelector('small').textContent = '暂无活动图片';
    byId('fraDescription').setAttribute('contenteditable', 'false');
    byId('fraDescription').setAttribute('aria-readonly', 'true');
    byId('fraSubmit').hidden = true;
    byId('fraCancel').textContent = '关闭';
  }
  function bindForm() {
    var form = byId('flashRebateForm');
    if (!form) { return; }
    var params = new URLSearchParams(window.location.search);
    var editId = params.get('flashRebateId');
    var records = readRecords();
    var existing = editId ? records.find(function (record) { return record.id === editId; }) : null;
    viewOnly = Boolean(editId && (params.get('flashRebateView') === '1' || !existing));
    all('[data-fra-cancel]', form.closest('.fra-dialog')).forEach(function (button) {
      button.addEventListener('click', function () { window.location.href = LIST_URL; });
    });
    form.querySelector('[data-fra-copy-id]').addEventListener('click', copyActivityId);
    byId('fraTimePickerButton').addEventListener('click', function () {
      if (byId('fraLongTerm').checked || viewOnly) { return; }
      var start = byId('fraStart');
      start.focus();
      if (typeof start.showPicker === 'function') {
        try { start.showPicker(); return; } catch (error) { /* Continue with the native input click. */ }
      }
      start.click();
    });
    addSelectOptions('fraGameType', GAME_TYPES.map(function (type) { return [type, type]; }));
    addSelectOptions('fraAppType', APP_TYPES);
    if (existing) { populateForm(existing); }
    else if (!editId) {
      byId('fraActivityIdField').hidden = false;
      byId('fraActivityId').value = nextActivityId(records);
    }
    populateRestrictions(existing && existing.restrictions);
    initLocalizedContent(existing);
    syncLongTerm();
    syncBinding();
    if (viewOnly) {
      byId('fraAgentChannelDropdown').hidden = true;
      byId('fraAgentChannelTrigger').setAttribute('aria-expanded', 'false');
      enableViewMode(form);
      form.addEventListener('submit', function (event) { event.preventDefault(); });
      if (!existing) {
        setError('该打码赠金活动不存在或已删除。');
      }
      return;
    }
    bindActivityImage();
    bindDescriptionEditor(form);
    if (existing && params.get('flashRebateCheck') === 'enable') {
      var issue = configIssue(existing);
      if (issue) { showConfigIssue(issue); }
    }
    byId('fraGameSearch').addEventListener('input', function () { renderGameSearch('manual'); });
    byId('fraSingleSearch').addEventListener('input', function () { renderGameSearch('single'); });
    byId('fraGamePickerTrigger').addEventListener('click', function () {
      var dialog = byId('fraGamePickerModal');
      dialog.hidden = false;
      byId('fraGameSearch').focus();
    });
    all('[data-fra-close-game-picker]').forEach(function (button) {
      button.addEventListener('click', function () {
        byId('fraGamePickerModal').hidden = true;
        byId('fraGamePickerTrigger').focus();
      });
    });
    byId('fraGamePickerModal').addEventListener('click', function (event) {
      if (event.target === byId('fraGamePickerModal')) {
        byId('fraGamePickerModal').hidden = true;
        byId('fraGamePickerTrigger').focus();
      }
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !byId('fraGamePickerModal').hidden) {
        byId('fraGamePickerModal').hidden = true;
        byId('fraGamePickerTrigger').focus();
      }
    });
    window.addEventListener('storage', function (event) {
      if (event.key === GAME_CONFIG_KEY || event.key === null) { syncBinding(); }
    });
    form.addEventListener('input', function (event) {
      var id = event.target.getAttribute('data-fra-copy');
      var game = id && selectedGames.find(function (item) { return item.id === id; });
      if (game) { game.text = event.target.value; }
      if (event.target.id === 'fraAgentChannelSearch') {
        renderChannelPickerOptions(event.target.value);
      }
      if (event.target === invalidControl) { clearError(); }
    });
    form.addEventListener('change', function (event) {
      var target = event.target;
      var manualId = target.getAttribute('data-fra-manual-game');
      if (manualId) {
        var game = allGames().find(function (item) { return item.id === manualId; });
        if (target.checked && game && selectedGames.length < MAX_GAMES && !selectedGames.some(function (item) { return item.id === manualId; })) {
          selectedGames.push({ id: game.id, name: game.name, text: '' });
        } else if (!target.checked) { selectedGames = selectedGames.filter(function (item) { return item.id !== manualId; }); }
        renderSelectedGames();
        // Update the visible checkboxes in place so the checked item keeps keyboard focus.
        all('[data-fra-manual-game]', byId('fraGames')).forEach(function (input) {
          input.checked = selectedGames.some(function (item) { return item.id === input.getAttribute('data-fra-manual-game'); });
          input.disabled = !input.checked && selectedGames.length >= MAX_GAMES;
        });
      } else if (target.id === 'fraLongTerm') { syncLongTerm(); }
      else if (target.name === 'fraAgentMode' || target.name === 'fraTagMode') { syncRestrictions(); }
      else if (target.name === 'fraBindingMode') { syncBinding(); }
      else if (target.id === 'fraGameType') { renderTypeSummary(); }
      else if (target.hasAttribute('data-fra-channel-option')) {
        setChannelSelected(target.value, target.checked);
        clearError();
        return;
      }
      clearError();
    });
    form.addEventListener('click', function (event) {
      var single = event.target.closest('[data-fra-single-game]');
      var removeGame = event.target.closest('[data-fra-remove-game]');
      var insertAfter = event.target.closest('[data-fra-insert-tier]');
      var removeTier = event.target.closest('[data-fra-remove-tier]');
      var channelTrigger = event.target.closest('#fraAgentChannelTrigger');
      if (channelTrigger) {
        setChannelPickerOpen(byId('fraAgentChannelDropdown').hidden);
        return;
      } else if (single) {
        var game = allGames().find(function (item) { return item.id === single.getAttribute('data-fra-single-game'); });
        if (!game) { setError('该游戏当前不可用，请重新搜索。', byId('fraSingleSearch')); return; }
        singleGame = game;
        byId('fraGoLink').value = goPath(game.id);
        byId('fraSingleCopy').value = '';
        renderSingleGame();
        byId('fraGoLink').focus();
      } else if (removeGame) {
        selectedGames = selectedGames.filter(function (item) { return item.id !== removeGame.getAttribute('data-fra-remove-game'); });
        renderSelectedGames();
        renderGameSearch('manual');
        byId('fraGameSearch').focus();
      } else if (insertAfter || event.target.closest('#fraAddTier')) {
        insertTier(insertAfter ? insertAfter.closest('tr') : null);
      } else if (removeTier && byId('fraTierRows').children.length > 1) {
        var row = removeTier.closest('tr');
        var next = row.nextElementSibling || row.previousElementSibling;
        row.remove();
        syncTierRows();
        next.querySelector('[data-fra-threshold]').focus();
      } else { return; }
      clearError();
    });
    document.addEventListener('click', function (event) {
      var picker = byId('fraAgentChannelPicker');
      if (picker && !picker.contains(event.target) && !byId('fraAgentChannelDropdown').hidden) {
        setChannelPickerOpen(false);
      }
    });
    byId('fraAgentChannelSearch').addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        setChannelPickerOpen(false);
        byId('fraAgentChannelTrigger').focus();
      }
    });
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      clearError();
      var current = readRecords();
      var saved = existing && current.find(function (item) { return item.id === existing.id; });
      if (existing && !saved) { setError('该活动已删除，无法保存。'); return; }
      var record = collectRecord(saved);
      if (!validateRecord(record)) { return; }
      if (saved) { current = current.map(function (item) { return item.id === record.id ? record : item; }); }
      else { current.unshift(record); }
      if (writeRecords(current)) { window.location.href = LIST_URL; }
    });
  }
  function formatTime(value) { return value ? String(value).replace('T', ' ') : '-'; }
  function renderActivityRows() {
    var tbody = byId('promoActivityRows');
    var records = readRecords();
    var typeFilter = byId('activityTypeFilter');
    if (!tbody) { return; }
    all('[data-flash-rebate-id]', tbody).forEach(function (row) { row.remove(); });
    records.slice().reverse().forEach(function (record) {
      var row = document.createElement('tr');
      var enabled = record.enabled !== false;
      var visible = record.visible !== false;
      var details = record.scopeLabel || (record.selectedNames || []).join('、') || '-';
      row.hidden = Boolean(typeFilter && typeFilter.value !== '全部类型' && typeFilter.value !== '打码赠金');
      row.setAttribute('data-flash-rebate-id', record.id);
      row.innerHTML = [
        '<td title="' + escapeHtml(record.name) + '">' + escapeHtml(record.name) + '</td>',
        '<td class="ellipsis" title="' + escapeHtml(details) + '">' + escapeHtml(details) + '</td>',
        '<td title="' + escapeHtml(record.title) + '">' + escapeHtml(record.title) + '</td>',
        '<td>打码赠金</td>',
        '<td>' + escapeHtml(formatTime(record.startTime)) + '</td>',
        '<td>' + escapeHtml(record.longTerm ? '长期有效' : formatTime(record.endTime)) + '</td>',
        '<td>' + escapeHtml(record.wagerMultiple == null ? '-' : record.wagerMultiple) + '</td>',
        '<td>' + listSwitch('visible', visible, '是否可见') + '</td>',
        '<td>' + listSwitch('enabled', enabled, '启用状态') + '</td>',
        '<td>' + escapeHtml(record.sort == null ? '0' : record.sort) + '</td><td>admin</td>',
        '<td class="actions"><button type="button" data-fra-view>查看</button><button type="button" data-fra-edit>编辑</button><button class="danger" type="button" data-fra-delete>删除</button></td>'
      ].join('');
      tbody.insertBefore(row, tbody.firstChild);
    });
    updateListCount(tbody);
  }
  function listSwitch(key, on, label) {
    return '<button class="switch' + (on ? ' on' : '') + '" type="button" data-fra-toggle="' + key +
      '" role="switch" aria-checked="' + on + '" aria-label="' + label + '"></button>';
  }
  function updateListCount(tbody) {
    var count = Array.prototype.filter.call(tbody.rows, function (row) { return !row.hidden; }).length;
    var spans = document.querySelectorAll('.pagination > span');
    if (spans.length) { spans[spans.length - 1].textContent = '共 ' + count + ' 条记录'; }
  }
  function bindList() {
    var tbody = byId('promoActivityRows');
    if (!tbody) { return; }
    renderActivityRows();
    tbody.addEventListener('click', function (event) {
      var row = event.target.closest('[data-flash-rebate-id]');
      if (!row) { return; }
      event.preventDefault();
      event.stopImmediatePropagation();
      var id = row.getAttribute('data-flash-rebate-id');
      var inspect = event.target.closest('[data-fra-view]');
      if (inspect || event.target.closest('[data-fra-edit]')) {
        window.location.href = '新增活动.html?flashRebateId=' + encodeURIComponent(id) + (inspect ? '&flashRebateView=1' : '');
        return;
      }
      var toggle = event.target.closest('[data-fra-toggle]');
      var records = readRecords();
      if (toggle) {
        var field = toggle.getAttribute('data-fra-toggle');
        var record = records.find(function (item) { return item.id === id; });
        if (!record || (field !== 'enabled' && field !== 'visible')) { return; }
        var next = record[field] === false;
        if (field === 'enabled' && next && configIssue(record)) {
          window.location.href = '新增活动.html?flashRebateId=' + encodeURIComponent(id) + '&flashRebateCheck=enable';
          return;
        }
        record[field] = next;
        if (writeRecords(records)) {
          toggle.classList.toggle('on', next);
          toggle.setAttribute('aria-checked', String(next));
        }
        return;
      }
      if (event.target.closest('[data-fra-delete]') && window.confirm('确定删除该打码赠金活动吗？删除后不可恢复。')) {
        if (writeRecords(records.filter(function (record) { return record.id !== id; }))) {
          row.remove();
          updateListCount(tbody);
        }
      }
    }, true);
  }
  document.addEventListener('DOMContentLoaded', function () {
    bindForm();
    bindList();
  });
})();
