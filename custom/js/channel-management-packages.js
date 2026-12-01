(function () {
  'use strict';

  var filters = { keyword: '', type: '', platform: '', status: '', channelId: '' };
  var page = 1;
  var pageSize = 10;
  var initialized = false;
  var types = { native: '原生 APP', pwa: 'PWA 快捷 APP', channel: '渠道包', fast: '极速 APP' };
  var statuses = { published: '已发布', draft: '草稿', disabled: '已停用' };
  var rewardConditions = { bet: '有效投注', deposit: '充值' };
  var rewardKey = 'business.placement.install-reward.v1';
  var legacyRewardKey = 'business.activity-global-config.v1';
  var displayModes = { standalone: '独立窗口', fullscreen: '全屏', 'minimal-ui': '精简浏览器', browser: '浏览器' };
  var orientations = { portrait: '竖屏', landscape: '横屏', any: '自动旋转' };

  function api() { return window.CM; }
  function esc(value) { return api().escape(value == null ? '' : value); }
  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function state() { return api().getState(); }
  function findPackage(id, source) { return (source || state()).packages.find(function (item) { return item.id === id; }); }
  function findChannel(id, source) { return (source || state()).channels.find(function (item) { return item.id === id; }); }
  function currentVersion(item) { return (item.versions || []).find(function (version) { return version.version === item.currentVersion; }); }
  function available(item) { var version = item && currentVersion(item); return !!(item && item.status === 'published' && version && version.status === 'published'); }
  function usageLinks(id, source) {
    var rows = [];
    (source || state()).channels.forEach(function (channel) {
      (channel.links || []).forEach(function (link) { if (link.packageId === id) rows.push({ channel: channel, link: link }); });
    });
    return rows;
  }
  function relatedChannels(id, source) { return (source || state()).channels.filter(function (channel) { return (channel.links || []).some(function (link) { return link.packageId === id; }); }); }
  function option(value, label, selected) { return '<option value="' + esc(value) + '"' + (value === selected ? ' selected' : '') + '>' + esc(label) + '</option>'; }
  function typeOptions(selected, all) {
    return (all ? option('', '全部类型', selected) : '') + Object.keys(types).map(function (key) { return option(key, types[key], selected); }).join('');
  }
  function platformOptions(selected, all) {
    return (all ? option('', '全部平台', selected) : '') + ['Android', 'iOS', 'PWA'].map(function (value) { return option(value, value, selected); }).join('');
  }
  function statusOptions(selected) {
    return option('', '全部状态', selected) + Object.keys(statuses).map(function (key) { return option(key, statuses[key], selected); }).join('');
  }
  function badge(status) { return '<span class="cm-badge ' + (status === 'published' ? 'green' : status === 'draft' ? 'orange' : 'gray') + '">' + esc(statuses[status] || status) + '</span>'; }
  function button(action, label, id, extra) {
    return '<button type="button" class="cm-link" data-pkg-action="' + action + '" data-pkg-id="' + esc(id) + '"' + (extra || '') + '>' + esc(label) + '</button>';
  }
  function field(label, input) { return '<label class="cm-field"><span>' + label + '</span>' + input + '</label>'; }
  function input(name, value, attributes) { return '<input class="cm-input" name="' + name + '" value="' + esc(value) + '"' + (attributes || '') + '>'; }
  function error(form, message) {
    var node = form.querySelector('[data-pkg-error]');
    if (node) { node.textContent = message; node.hidden = false; }
    return false;
  }
  function errorHtml() { return '<p class="cm-error" data-pkg-error role="alert" hidden></p>'; }
  function save(next, form, close, message) {
    try { api().saveState(next); }
    catch (failure) { return error(form, '保存失败，当前填写内容已保留。请检查浏览器存储空间后重试。'); }
    close();
    render();
    api().toast(message || '已保存');
    return true;
  }

  function validRewardAmount(value) {
    return typeof value === 'string' && /^\d{1,12}(?:\.\d{1,2})?$/.test(value) && Number(value) > 0;
  }

  function packageReward(value) {
    value = value || {};
    var amount = validRewardAmount(value.amount) ? value.amount : '';
    var condition = value.condition === 'bet' || value.condition === 'deposit' ? value.condition : '';
    var minimum = condition && validRewardAmount(value.minimum) ? value.minimum : '';
    return { enabled: value.enabled === true && !!(amount && condition && minimum), amount: amount, condition: condition, minimum: minimum };
  }

  function legacyReward() {
    var stored;
    try { stored = JSON.parse(window.localStorage.getItem(rewardKey) || window.localStorage.getItem(legacyRewardKey) || 'null'); }
    catch (failure) { /* Use a disabled rule if storage cannot be read. */ }
    stored = stored || {};
    var reward = validRewardAmount(stored.installReward) ? stored.installReward : '';
    var condition = stored.installCondition === 'bet' || stored.installCondition === 'deposit' ? stored.installCondition : '';
    var minimum = condition && validRewardAmount(stored.installMinimum) ? stored.installMinimum : '';
    if (stored.installCondition === undefined && stored.installMinimum === undefined) {
      var bet = validRewardAmount(stored.installBetMinimum);
      var deposit = validRewardAmount(stored.installDepositMinimum);
      if (bet !== deposit) {
        condition = bet ? 'bet' : 'deposit';
        minimum = bet ? stored.installBetMinimum : stored.installDepositMinimum;
      }
    }
    return packageReward({ amount: reward, condition: condition, minimum: minimum });
  }

  function rewardFields(saved, canUseLegacy) {
    return '<section class="cm-package-reward-editor"><div class="cm-package-form-head">' +
      '<label class="cm-check"><input type="checkbox" name="installEnabled"' + (saved.enabled ? ' checked' : '') + '>启用安装奖励</label>' +
      (canUseLegacy ? '<button class="cm-link" type="button" data-pkg-use-legacy-reward>沿用原配置</button>' : '') + '</div>' +
      '<div class="cm-form-grid cm-package-reward-fields">' +
      '<div class="cm-field wide" role="radiogroup" aria-labelledby="cm-install-condition"><span id="cm-install-condition">获奖条件</span><div class="cm-option-list">' +
      Object.keys(rewardConditions).map(function (key) { return '<label class="cm-radio"><input type="radio" name="installCondition" value="' + key + '"' + (saved.condition === key ? ' checked' : '') + '>' + rewardConditions[key] + '</label>'; }).join('') + '</div></div>' +
      field('奖励金额（IDR）', input('installAmount', saved.amount, ' type="number" min="0.01" step="0.01"')) +
      '<label class="cm-field" data-pkg-reward-minimum' + (saved.condition ? '' : ' hidden') + '><span>达标金额（IDR）</span>' +
      input('installMinimum', saved.minimum, ' type="number" min="0.01" step="0.01"' + (saved.condition ? '' : ' disabled')) + '</label></div></section>';
  }

  function setupRewardFields(form, legacy) {
    var fields = form.elements;
    function sync() {
      var condition = fields.installCondition.value;
      var row = form.querySelector('[data-pkg-reward-minimum]');
      row.hidden = !condition;
      fields.installMinimum.disabled = !condition;
      fields.installMinimum.required = !!condition && fields.installEnabled.checked;
      fields.installAmount.required = fields.installEnabled.checked;
    }
    sync();
    form.addEventListener('change', function (event) {
      if (event.target.name === 'installCondition') fields.installMinimum.value = '';
      if (event.target.name === 'installCondition' || event.target.name === 'installEnabled') sync();
    });
    var reuse = form.querySelector('[data-pkg-use-legacy-reward]');
    if (reuse) reuse.addEventListener('click', function () {
      fields.installAmount.value = legacy.amount;
      fields.installCondition.value = legacy.condition;
      fields.installMinimum.value = legacy.minimum;
      sync();
    });
  }

  function readPackageReward(form) {
    var enabled = form.elements.installEnabled.checked;
    var amount = form.elements.installAmount;
    var conditions = form.elements.installCondition;
    var condition = conditions.value;
    var minimum = form.elements.installMinimum;
    function invalid(control, message) { control.focus(); return error(form, message); }
    if (amount.validity.badInput || ((enabled || amount.value) && !validRewardAmount(amount.value))) return invalid(amount, '请输入大于 0 的奖励金额，最多 12 位整数、2 位小数。');
    if (enabled && !condition) return invalid(conditions[0], '请选择一项获奖条件。');
    if (condition && (minimum.validity.badInput || ((enabled || minimum.value) && !validRewardAmount(minimum.value)))) return invalid(minimum, '请输入大于 0 的达标金额，最多 12 位整数、2 位小数。');
    return packageReward({ enabled: enabled, amount: amount.value, condition: condition, minimum: minimum.value });
  }

  function rewardSummary(value) {
    var rule = packageReward(value);
    if (!rule.amount && !rule.condition) return '<span class="cm-muted">未配置</span>';
    return rule.enabled ? esc(rule.amount) + ' IDR' : '<span class="cm-muted">已停用</span>';
  }

  function editInstallReward(id, editing) {
    var item = findPackage(id);
    if (!item) return;
    var reward = packageReward(item.installReward);
    var legacy = !reward.amount && !reward.condition ? legacyReward() : null;
    api().dialog({
      title: '安装奖励 · ' + item.name + '（' + item.id + '）',
      readonly: !editing,
      onCancel: editing ? function () { editInstallReward(id); } : null,
      html: errorHtml() + rewardFields(reward, legacy && (legacy.amount || legacy.condition)),
      onOpen: function (form) {
        setupRewardFields(form, legacy);
        if (!editing) {
          Array.prototype.forEach.call(form.querySelectorAll('.cm-dialog-body input, .cm-dialog-body button'), function (node) { node.disabled = true; });
          var head = form.querySelector('.cm-package-form-head');
          head.insertAdjacentHTML('beforeend', '<button type="button" class="cm-btn" data-pkg-edit-reward>编辑</button>');
          head.querySelector('[data-pkg-edit-reward]').addEventListener('click', function () { editInstallReward(id, true); });
        }
      },
      onSubmit: function (form, close) {
        var updated = readPackageReward(form);
        if (!updated) return false;
        var next = clone(state());
        var target = findPackage(id, next);
        if (!target || !editing) return error(form, '该包已不存在或不在编辑状态，请关闭后刷新。');
        target.installReward = updated;
        if (save(next, form, close, '安装奖励已保存')) { editInstallReward(id); return true; }
        return false;
      }
    });
  }

  function render(context) {
    var container = document.getElementById('cm-packages');
    if (!container || !api()) return;
    if (context && Object.prototype.hasOwnProperty.call(context, 'channelId')) {
      filters = { keyword: '', type: '', platform: '', status: '', channelId: context.channelId || '' };
      page = 1;
    }
    var source = state();
    var channel = findChannel(filters.channelId, source);
    var keyword = filters.keyword.toLowerCase();
    var results = source.packages.filter(function (item) {
      return (!keyword || (item.name + ' ' + item.id + ' ' + appConfig(item).appName).toLowerCase().indexOf(keyword) !== -1) &&
        (!filters.type || item.type === filters.type) && (!filters.platform || item.platform === filters.platform) &&
        (!filters.status || item.status === filters.status) && (!channel || relatedChannels(item.id, source).some(function (entry) { return entry.id === channel.id; }));
    });
    var pages = Math.max(1, Math.ceil(results.length / pageSize));
    page = Math.min(page, pages);
    var rows = results.slice((page - 1) * pageSize, page * pageSize).map(function (item) {
      var version = currentVersion(item);
      var channels = relatedChannels(item.id, source);
      var affected = api().affectedPackages ? api().affectedPackages().filter(function (row) { return row.package.id === item.id; }) : [];
      var links = usageLinks(item.id, source);
      var app = appConfig(item);
      var primary = button('app-config', 'APP 资料', item.id) + button('usage-links', '查看使用链接（' + links.length + '）', item.id);
      primary += button('install-reward', '安装奖励', item.id, ' aria-label="' + esc(item.name + '的安装奖励') + '"');
      var secondary = button('conversion', '查看转化', item.id) + button('versions', '版本历史', item.id);
      if (available(item) && version.url) secondary += button('copy', '复制下载地址', item.id);
      return '<tr><td><strong class="cm-cell-title" title="' + esc(item.name) + '">' + esc(item.name) + '</strong><span class="cm-cell-sub">' + esc(item.id) + '</span>' +
        '<span class="cm-cell-sub" title="' + esc(app.appName) + '">APP：' + esc(app.appName) + '</span></td>' +
        '<td>' + esc(types[item.type] || item.type) + '<span class="cm-cell-sub">' + esc(item.platform) + '</span></td>' +
        '<td>' + (version ? esc(version.version) + (version.build ? '<span class="cm-cell-sub">Build ' + esc(version.build) + '</span>' : '') : '<span class="cm-muted">尚未发布</span>') +
        (item.minCompatibleVersion ? '<span class="cm-cell-sub">最低兼容版本：' + esc(item.minCompatibleVersion) + '</span>' : '') + (affected.length ? '<span class="cm-badge red">' + affected.length + ' \u6761\u94fe\u63a5\u5fc5\u987b\u91cd\u65b0\u6253\u5305</span>' : '') + '</td>' +
        '<td>' + badge(item.status) + '<span class="cm-cell-sub">' + (available(item) ? '当前版本可用' : item.status === 'published' ? '当前版本未发布' : '当前不可用') + '</span></td>' +
        '<td>' + (links.length ? '<span class="cm-cell-title">' + links.length + ' 条链接 / ' + channels.length + ' 个渠道</span>' : '<span class="cm-muted">暂无使用链接</span>') + '</td>' +
        '<td>' + esc(item.updatedAt || '—') + '</td><td>' + rewardSummary(item.installReward) + '</td>' +
        '<td class="cm-sticky-action"><div class="cm-package-row-actions"><div class="cm-actions">' + primary + secondary + '</div></div></td></tr>';
    }).join('');
    container.innerHTML = '<form class="cm-filter" data-pkg-filter>' + field('包名 / APP 名称 / ID', input('keyword', filters.keyword, ' placeholder="请输入包名、APP 名称或 ID" maxlength="80"')) + field('包类型', '<select class="cm-input" name="type">' + typeOptions(filters.type, true) + '</select>') + field('平台', '<select class="cm-input" name="platform">' + platformOptions(filters.platform, true) + '</select>') + field('状态', '<select class="cm-input" name="status">' + statusOptions(filters.status) + '</select>') + '<div class="cm-actions"><button class="cm-btn primary" type="submit">查询</button><button class="cm-btn" type="button" data-pkg-action="reset">重置</button></div></form>' +
      (channel ? '<p class="cm-note">当前查看渠道：' + esc(channel.name) + '（' + esc(channel.code) + '） ' + button('clear-channel', '查看全部包', '') + button('bind-context', '管理使用链接', channel.id) + '</p>' : '') +
      '<div class="cm-toolbar cm-package-toolbar"><div><h2>包列表</h2><span class="cm-muted">共 ' + results.length + ' 个包 · 包和版本由 A 端维护；APP 资料未填写时使用基础包名</span></div></div>' +
      '<div class="cm-table-wrap cm-package-table-wrap"><table class="cm-table cm-package-table" aria-label="包列表"><thead><tr><th scope="col">包名称 / ID</th><th scope="col">类型 / 平台</th><th scope="col">当前版本</th><th scope="col">A 端状态 / 可用性</th><th scope="col">使用链接</th><th scope="col">A 端更新时间</th><th scope="col">安装奖励</th><th scope="col" class="cm-sticky-action">操作</th></tr></thead><tbody>' + (rows || '<tr><td colspan="8" class="cm-empty">暂无符合条件的 A 端包，请调整查询条件。</td></tr>') + '</tbody></table></div>' +
      '<div class="cm-pagination"><span>共 ' + results.length + ' 条，第 ' + page + ' / ' + pages + ' 页</span><button type="button" class="cm-btn small" data-pkg-action="previous"' + (page <= 1 ? ' disabled' : '') + '>上一页</button><button type="button" class="cm-btn small" data-pkg-action="next"' + (page >= pages ? ' disabled' : '') + '>下一页</button></div>';
  }

  function appConfig(item) {
    var value = item.appConfig || {};
    return {
      appName: value.appName == null || !String(value.appName).trim() ? item.name : String(value.appName).trim(),
      desktopName: value.desktopName == null || !String(value.desktopName).trim() ? item.name : String(value.desktopName).trim(),
      description: value.description == null ? '' : String(value.description),
      displayMode: displayModes[value.displayMode] ? value.displayMode : 'standalone',
      orientation: orientations[value.orientation] ? value.orientation : 'portrait',
      icon: value.icon || null,
      splash: value.splash || null
    };
  }
  function enumOptions(values, selected) { return Object.keys(values).map(function (key) { return option(key, values[key], selected); }).join(''); }
  function imageMarkup(image) {
    return image && /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(image.data || '') ? '<img src="' + esc(image.data) + '" alt="已保存图片"><span>' + esc(image.name || '已配置图片') + '<small>' + esc(image.width) + ' × ' + esc(image.height) + '</small></span>' : '<span class="cm-muted">未配置图片</span>';
  }
  function assetField(key, label, image, editing) {
    return '<section class="cm-pkg-asset"><span>' + label + '</span><div class="cm-pkg-asset-preview" data-pkg-preview="' + key + '">' + imageMarkup(image) + '</div>' +
      (editing ? '<input class="cm-input" name="' + key + 'File" type="file" accept="image/png,image/jpeg,image/webp"><small class="cm-field-help">PNG / JPEG / WebP，不超过 2 MB；' + (key === 'splash' ? '尺寸必须为 512 × 512。' : '请使用正方形图片。') + '</small><button class="cm-link" type="button" data-pkg-remove-asset="' + key + '">清除图片</button>' : '') + '</section>';
  }
  function appFields(value, editing) {
    var disabled = editing ? '' : ' disabled';
    return '<div class="cm-pkg-app-config"><div class="cm-package-form-head"><h3>APP 展示资料</h3>' + (!editing ? '<button class="cm-btn" type="button" data-pkg-edit-app>编辑</button>' : '<span class="cm-muted">编辑中，保存后生效</span>') + '</div>' +
      '<div class="cm-form-grid">' +
      field('应用名称', input('appName', value.appName, ' maxlength="60" placeholder="未填写时使用基础包名"' + disabled)) +
      field('桌面显示名称', input('desktopName', value.desktopName, ' maxlength="30" placeholder="未填写时使用基础包名"' + disabled)) +
      '<label class="cm-field wide"><span>描述</span><textarea class="cm-input" name="description" rows="3" maxlength="500"' + disabled + '>' + esc(value.description) + '</textarea></label>' +
      field('显示模式', '<select class="cm-input" name="displayMode"' + disabled + '>' + enumOptions(displayModes, value.displayMode) + '</select>') +
      field('屏幕方向', '<select class="cm-input" name="orientation"' + disabled + '>' + enumOptions(orientations, value.orientation) + '</select>') + '</div>' +
      '<div class="cm-pkg-assets">' + assetField('icon', '桌面图标', value.icon, editing) + assetField('splash', '启动图（512 × 512）', value.splash, editing) + '</div></div>';
  }
  function setupAssets(form, draft) {
    var pending = {}, invalid = {}, revisions = { icon: 0, splash: 0 };
    function preview(key) { var node = form.querySelector('[data-pkg-preview="' + key + '"]'); if (node) node.innerHTML = imageMarkup(draft[key]); }
    form.addEventListener('click', function (event) {
      var target = event.target.closest('[data-pkg-remove-asset]');
      if (!target) return;
      var key = target.dataset.pkgRemoveAsset;
      revisions[key] += 1; pending[key] = false; invalid[key] = ''; draft[key] = null;
      form.elements[key + 'File'].value = ''; preview(key);
    });
    form.addEventListener('change', function (event) {
      var key = event.target.name === 'iconFile' ? 'icon' : event.target.name === 'splashFile' ? 'splash' : '';
      if (!key) return;
      var revision = ++revisions[key], file = event.target.files && event.target.files[0];
      pending[key] = false; invalid[key] = '';
      if (!file) return;
      function fail(message) { if (revision !== revisions[key]) return; pending[key] = false; invalid[key] = message; error(form, message); }
      if (!/^image\/(png|jpeg|webp)$/.test(file.type)) { fail('请选择 PNG、JPEG 或 WebP 图片。'); return; }
      if (file.size > 2 * 1024 * 1024) { fail('图片不能超过 2 MB，请压缩后重试。'); return; }
      pending[key] = true;
      var reader = new FileReader();
      reader.onerror = function () { fail('图片读取失败，请重新选择。'); };
      reader.onload = function () {
        if (revision !== revisions[key]) return;
        var image = new Image();
        image.onerror = function () { fail('无法识别图片内容，请重新选择有效图片。'); };
        image.onload = function () {
          if (revision !== revisions[key]) return;
          if (key === 'splash' && (image.width !== 512 || image.height !== 512)) { fail('启动图尺寸必须为 512 × 512。'); return; }
          if (key === 'icon' && image.width !== image.height) { fail('桌面图标必须为正方形。'); return; }
          draft[key] = { name: file.name, data: String(reader.result), width: image.width, height: image.height };
          pending[key] = false; invalid[key] = ''; preview(key);
          var notice = form.querySelector('[data-pkg-error]'); if (notice) notice.hidden = true;
        };
        image.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
    return function () { return Object.keys(pending).some(function (key) { return pending[key]; }) ? '图片正在处理，请稍后保存。' : invalid.icon || invalid.splash || ''; };
  }
  function openAppConfig(id, editing) {
    var item = findPackage(id);
    if (!item) return;
    var draft = clone(appConfig(item)), checkAssets = function () { return ''; };
    api().dialog({
      title: 'APP 资料 · ' + item.name + '（' + id + '）', width: 'wide', readonly: !editing,
      onCancel: editing ? function () { openAppConfig(id); } : null,
      html: errorHtml() + '<p class="cm-note">仅维护此包的 APP 展示资料。名称未填写时使用基础包名；配置资料不改变包状态、已发布版本或已有链接和下载的可用性。</p>' + appFields(draft, editing),
      onOpen: function (form) {
        if (editing) checkAssets = setupAssets(form, draft);
        else form.querySelector('[data-pkg-edit-app]').addEventListener('click', function () { openAppConfig(id, true); });
      },
      onSubmit: function (form, close) {
        if (!editing) return false;
        var next = clone(state()), target = findPackage(id, next);
        if (!target) return error(form, '该包已不存在，请关闭后刷新。');
        var assetError = checkAssets(); if (assetError) return error(form, assetError);
        var name = form.elements.appName.value.trim(), desktopName = form.elements.desktopName.value.trim(), description = form.elements.description.value.trim();
        if (name.length > 60) return error(form, '应用名称不得超过 60 个字符。');
        if (desktopName.length > 30) return error(form, '桌面显示名称不得超过 30 个字符。');
        if (description.length > 500) return error(form, '描述不得超过 500 个字符。');
        if (!displayModes[form.elements.displayMode.value] || !orientations[form.elements.orientation.value]) return error(form, '请选择有效的显示模式和屏幕方向。');
        target.appConfig = {appName: name, desktopName: desktopName, description: description, displayMode: form.elements.displayMode.value, orientation: form.elements.orientation.value, icon: clone(draft.icon), splash: clone(draft.splash)};
        if (save(next, form, close, 'APP 资料已保存')) { openAppConfig(id); return true; }
        return false;
      }
    });
  }
  function showUsageLinks(id) {
    var source = state(), item = findPackage(id, source);
    if (!item) return;
    var entries = usageLinks(id, source);
    var rows = entries.map(function (entry, index) {
      var channel = entry.channel, link = entry.link;
      var records = (source.channelPackages || []).filter(function (record) { return record.packageId === id && record.channelId === channel.id && record.linkId === link.id; });
      var url = deliveryUrl(channel, link, source);
      var needsBuild = api().packageBuildRequired ? api().packageBuildRequired(item, link.type || channel.type) : null;
      var affected = records.some(function (record) { return api().requiresRebuild && api().requiresRebuild(record, item); });
      var recordHtml = records.length ? records.map(function (record) {
        var warning = api().buildCompatibility && api().buildCompatibility(item, record);
        var buildStatus = warning ? record.status === 'packing' ? '重新打包中' : '需重新打包' : ({pending:'待打包',packing:'打包中',building:'打包中',ready:'已完成',success:'已完成',published:'已完成',failed:'失败',disabled:'已停用'}[record.status] || '状态待确认');
        return esc(record.id) + '<span class="cm-cell-sub' + (warning ? ' cm-error' : '') + '">' + esc(record.channelCode || channel.code) + ' · ' + esc(buildStatus) + '</span>';
      }).join('<br>') : '<span class="cm-muted">' + (needsBuild === false ? '直接使用' : '等待打包') + '</span>';
      var status = channel.status !== 'enabled' || link.status === 'disabled' ? '停用' : url ? '可投放' : '待就绪';
      if (affected) { status = '<span class="cm-badge red">必须重新打包</span>'; recordHtml += '<span class="cm-cell-sub">实际成品：' + esc(records[0].previousVersion || records[0].version) + ' / 最低：' + esc(item.minCompatibleVersion) + '</span>'; }
      return '<tr><td>' + esc(channel.name) + '<span class="cm-cell-sub">' + esc(channel.id + ' / ' + channel.code) + '</span></td><td>' + esc(link.linkName || link.name || link.id) + '<span class="cm-cell-sub">' + esc(link.id) + '</span></td><td>' + status + '</td><td>' + recordHtml + '</td><td><input class="cm-input cm-pkg-url" readonly aria-label="推广链接地址" value="' + esc(url) + '"' + (url ? '' : ' placeholder="停用或未就绪，暂无可用地址"') + '></td><td><div class="cm-actions"><button type="button" class="cm-link" data-pkg-usage-copy="' + index + '"' + (url ? '' : ' disabled') + '>复制链接</button><button type="button" class="cm-link" data-pkg-usage-open="' + esc(channel.id) + '">管理链接</button></div></td></tr>';
    }).join('');
    api().dialog({
      title: '使用链接 · ' + item.name, width: 'wide', readonly: true,
      html: '<div data-pkg-usage="' + esc(id) + '"><p class="cm-note">最低兼容版本：' + esc(item.minCompatibleVersion || '未设置') + '。低于最低版本的成品包必须重新打包，请点击「管理链接」进入打包入口。共 ' + entries.length + ' 条使用链接。</p><div class="cm-table-wrap"><table class="cm-table"><thead><tr><th>渠道 / 渠道码</th><th>链接名称 / ID</th><th>状态</th><th>关联渠道包</th><th>推广链接地址</th><th>操作</th></tr></thead><tbody>' + (rows || '<tr><td colspan="6" class="cm-empty">暂无推广链接使用此包。</td></tr>') + '</tbody></table></div></div>',
      onOpen: function (form) { form.addEventListener('click', function (event) {
        var target = event.target.closest('[data-pkg-usage-copy], [data-pkg-usage-open]'); if (!target) return;
        if (target.hasAttribute('data-pkg-usage-open')) { var row = target.closest && target.closest('tr'); var copy = row && row.querySelector('[data-pkg-usage-copy]'); openBind(target.dataset.pkgUsageOpen, id, copy ? copy.getAttribute('data-pkg-usage-copy') : undefined); return; }
        var entry = entries[Number(target.dataset.pkgUsageCopy)], latest = state();
        var channel = entry && findChannel(entry.channel.id, latest);
        var link = channel && (channel.links || []).find(function (value) { return value.id === entry.link.id && value.packageId === id; });
        var address = channel && link ? deliveryUrl(channel, link, latest) : '';
        if (address) copyAddress(address);
        else { api().toast('该链接已停用、变更或尚未就绪，请刷新后再试。'); showUsageLinks(id); }
      }); }
    });
  }
  function deliveryUrl(channel, link, source) {
    if (channel.status !== 'enabled' || link.status === 'disabled') return '';
    return window.CMLinks && window.CMLinks.deliveryUrl ? window.CMLinks.deliveryUrl(channel, link, source) || '' : '';
  }
  function copyAddress(address) {
    Promise.resolve(api().copy(address)).then(function (success) { if (!success) api().toast('复制失败，请选中地址手动复制。'); }).catch(function () { api().toast('复制失败，请选中地址手动复制。'); });
  }
  function copyVersion(id) { var item = findPackage(id), version = item && currentVersion(item); if (available(item) && version.url) copyAddress(version.url); else api().toast('当前包或版本尚未发布，没有可用下载地址'); }
  function showVersions(id) {
    var item = findPackage(id);
    if (!item) return;
    var rows = (item.versions || []).map(function (version) {
      return '<tr><td>' + esc(version.version) + (version.version === item.currentVersion ? '<span class="cm-cell-sub">当前版本</span>' : '') + '</td><td>' + esc(version.build || '—') + '</td><td>' + badge(version.status) + '</td><td>' + esc(version.publishedAt || '—') + '</td></tr>';
    }).join('');
    api().dialog({title: '版本历史 · ' + item.name, readonly: true, html: '<p class="cm-note">版本与发布状态由 A 端维护。历史版本仅供查看，下载使用已发布的当前版本。</p><div class="cm-table-wrap"><table class="cm-table"><thead><tr><th>版本</th><th>Build</th><th>状态</th><th>发布时间</th></tr></thead><tbody>' + (rows || '<tr><td colspan="4" class="cm-empty">暂无版本记录。</td></tr>') + '</tbody></table></div>'});
  }
  function openBind(channelId, packageId, entryIndex) {
    if (!findChannel(channelId)) { api().toast('渠道不存在'); return; }
    var entries = packageId ? usageLinks(packageId) : [], entry = entryIndex !== undefined && entries[Number(entryIndex)];
    if (window.CMLinks && window.CMLinks.open) window.CMLinks.open(channelId, packageId ? {onReturn: function () { showUsageLinks(packageId); }, focusLinkId: entry ? entry.link.id : '', media: entry ? entry.link.media : ''} : undefined);
    else api().go('channels', {channelId: channelId});
  }
  function init() {
    var container = document.getElementById('cm-packages');
    if (!container || initialized) return;
    initialized = true;
    document.addEventListener('cm-build-updated', function () {
      var modal = document.getElementById('cm-modal');
      var usage = modal && !modal.hidden && modal.querySelector('[data-pkg-usage]');
      if (usage) showUsageLinks(usage.getAttribute('data-pkg-usage'));
    });
    container.addEventListener('submit', function (event) {
      if (!event.target.matches('[data-pkg-filter]')) return;
      event.preventDefault();
      ['keyword', 'type', 'platform', 'status'].forEach(function (key) { filters[key] = event.target.elements[key].value.trim(); });
      page = 1;
      render();
    });
    container.addEventListener('click', function (event) {
      var target = event.target.closest('[data-pkg-action]');
      if (!target) return;
      var action = target.dataset.pkgAction;
      var id = target.dataset.pkgId;
      if (action === 'reset') { filters = { keyword: '', type: '', platform: '', status: '', channelId: '' }; page = 1; render(); }
      if (action === 'clear-channel') { filters.channelId = ''; page = 1; render(); }
      if (action === 'bind-context') openBind(id);
      if (action === 'app-config' || action === 'edit') openAppConfig(id);
      if (action === 'usage-links') showUsageLinks(id);
      if (action === 'install-reward') editInstallReward(id);
      if (action === 'copy') copyVersion(id);
      if (action === 'versions') showVersions(id);
      if (action === 'conversion') packageReport(id);
      if (action === 'previous') { page = Math.max(1, page - 1); render(); }
      if (action === 'next') { page += 1; render(); }
    });
  }
  function packageReport(id) {
    var report = {packageId: id, channelId: filters.channelId || '', media: '', link: '', currency: '', version: '', source: '', scene: '', category: 'all', period: 'current', returnView: '', returnUrl: '', entry: ''};
    api().go('conversion', api().entityReportContext ? api().entityReportContext(report) : report);
  }
  window.CMPackages = { init: init, render: render, openBind: openBind, appConfig: appConfig, usageLinks: usageLinks, openAppConfig: openAppConfig, showUsageLinks: showUsageLinks };
}());
