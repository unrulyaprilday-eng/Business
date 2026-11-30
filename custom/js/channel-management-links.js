(function () {
  'use strict';
  var serial = 0, activeList = '', listOptions = {};
  var destinations = {lobby: '大厅', register: '注册页', activity: '活动页', trial: '试玩页', download: '下载站', landing: '落地中转页'};
  var entryTypes = {link: '普通渠道链接', pwa: 'PWA 快捷 APP', trial: '游戏试玩链接', channel: '独立渠道包', native: '原生马甲包', download: '下载站'};
  var downloadTypes = {pwa: 'PWA 快捷 APP', native: '原生 APP', fast: '极速 APP'};
  var mediaNames = ['Facebook', 'TikTok', 'Google', '自然流量'];
  var trackingProviders = ['无', 'Meta Pixel', 'TikTok Pixel', 'Google Tag', 'Adjust'];
  var trackingKeys = ['provider', 'pixel', 'registerEvent', 'firstPayEvent', 'repeatPayEvent'];
  function api() { return window.CM; }
  function esc(value) { return api().escape(value == null ? '' : value); }
  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function findChannel(id, state) { return (state || api().getState()).channels.find(function (channel) { return channel.id === id; }); }
  function findPackage(id, state) { return (state.packages || []).find(function (pkg) { return pkg.id === id; }); }
  function mediaList(channel) {
    return (channel.mediaList || []).concat(Object.keys(channel.mediaTracking || {}), Object.keys(channel.mediaTrackingConflicts || {}), (channel.links || []).map(function (link) { return link.media; }), channel.media || []).filter(function (name, index, all) { return name && all.indexOf(name) === index; });
  }
  function defaultTracking(value) { return Object.assign({provider: '无', pixel: '', registerEvent: '', firstPayEvent: '', repeatPayEvent: ''}, value || {}); }
  function mediaTracking(channel, media, legacyLink) {
    if (!channel.mediaTracking) return defaultTracking(legacyLink && legacyLink.media === media && legacyLink.tracking || channel.media === media && channel.tracking);
    if (api().mediaTrackingFor) return defaultTracking(api().mediaTrackingFor(channel, media));
    return defaultTracking(channel.mediaTracking[media]);
  }
  function trackingSummary(channel, media, legacyLink) {
    var tracking = mediaTracking(channel, media, legacyLink), conflicts = channel.mediaTrackingConflicts && channel.mediaTrackingConflicts[media];
    return '<strong>' + esc(media || '未选择媒体') + '</strong>' + (tracking.provider && tracking.provider !== '无' ? '<dl class="cm-media-tracking-summary">' + [['埋点工具', tracking.provider], ['像素 ID / App Token', tracking.pixel], ['注册事件', tracking.registerEvent], ['首充事件', tracking.firstPayEvent], ['复充事件', tracking.repeatPayEvent]].map(function (row) { return '<div><dt>' + row[0] + '</dt><dd>' + esc(row[1] || '—') + '</dd></div>'; }).join('') + '</dl>' : '<p class="cm-field-help">尚未配置埋点。可在渠道详情的“媒体配置”中统一设置，不影响创建推广链接。</p>') + (conflicts && conflicts.length ? '<p class="cm-error">历史埋点存在多个值，请到媒体配置中确认统一配置。</p>' : '');
  }
  function selectedPackage(channel, link) {
    if (Object.prototype.hasOwnProperty.call(link, 'packageId')) return link.packageId || '';
    return (link.config && link.config.packageIds || [])[0] || '';
  }
  function packageDownloadType(pkg) {
    return pkg ? api().packageDownloadType ? api().packageDownloadType(pkg) : pkg.type === 'pwa' || pkg.platform === 'PWA' ? 'pwa' : pkg.type === 'fast' ? 'fast' : 'native' : '';
  }
  function defaultsDownload(value) { return Object.assign({show: false, popup: false, force: 'none', days: 0, deposits: 0, withdrawals: 0, inGame: false, reward: false, types: []}, value || {}); }
  function effective(channel, link) {
    var result = Object.assign({}, channel, link), config = link.config || {};
    result.id = channel.id; result.code = channel.code;
    result.type = link.type || channel.type || 'link';
    result.status = channel.status === 'enabled' && link.status !== 'disabled' ? 'enabled' : 'disabled';
    result.packageId = selectedPackage(channel, link);
    result.packageIds = result.packageId ? [result.packageId] : [];
    result.download = defaultsDownload(link.inheritConfig !== false ? channel.download : config.download || channel.download);
    result.tracking = mediaTracking(channel, link.media, link);
    return result;
  }
  function availablePackage(pkg) {
    return !!(pkg && pkg.status === 'published' && (pkg.versions || []).some(function (version) { return version.version === pkg.currentVersion && version.status === 'published'; }));
  }
  function matchesType(pkg, type) {
    if (!pkg) return false;
    var group = packageDownloadType(pkg);
    return type === 'pwa' ? group === 'pwa' : type === 'channel' ? pkg.platform === 'Android' && group !== 'pwa' : type === 'native' ? group === 'native' : true;
  }
  function validateDownload(download, pkg) {
    if (['none', 'remind', 'app'].indexOf(download.force) === -1) return '请选择有效的强制下载方式。';
    if (!download.show && (download.popup || download.force !== 'none')) return '隐藏下载展示时，请关闭下载弹窗并选择不强制下载。';
    if (download.force !== 'none' && !download.popup) return '强制提醒或强制下载需开启下载弹窗。';
    if (download.force === 'app' && packageDownloadType(pkg) === 'pwa') return 'PWA 母包不支持下载后仅允许 APP，请调整强制下载方式。';
    if (!['days', 'deposits', 'withdrawals'].every(function (key) { return Number.isInteger(Number(download[key])) && Number(download[key]) >= 0 && Number(download[key]) <= (key === 'days' ? 3650 : 9999); })) return '下载触发条件需为范围内的非负整数。';
    return '';
  }
  function validateChannel(channel, state) {
    var ids = [], names = [], source = state || api().getState();
    for (var i = 0; i < (channel.links || []).length; i++) {
      var link = channel.links[i], name = String(link.linkName || '').toLowerCase(), item = effective(channel, link);
      if (!link.id || ids.indexOf(link.id) !== -1) return '推广链接 ID 不可重复。';
      if (!name || names.indexOf(name) !== -1) return '同一渠道的推广链接标识不可重复。';
      ids.push(link.id); names.push(name);
      var pkg = findPackage(item.packageId, source);
      if (link.status !== 'disabled' && channel.status !== 'disabled') {
        if (!availablePackage(pkg)) return '推广链接“' + link.linkName + '”需选择一个 A 端已发布且当前版本有效的母包。';
        if (!matchesType(pkg, item.type)) return '推广链接“' + link.linkName + '”的母包与入口类型不匹配。';
      }
      var reason = validateDownload(item.download, pkg);
      if (reason) return '推广链接“' + link.linkName + '”：' + reason;
    }
    return '';
  }
  function url(channel, link) {
    var item = effective(channel, link), paths = {lobby: '/', register: '/register', activity: '/promotions', trial: '/trial', download: '/download', landing: '/landing'};
    var address = 'https://' + item.domain + (paths[item.destination] || '/') + '?channel=' + encodeURIComponent(channel.code) + '&media=' + encodeURIComponent(item.media || '') + '&link=' + encodeURIComponent(item.linkName) + '&linkId=' + encodeURIComponent(link.id);
    if (item.destination === 'landing') address += '&template=' + encodeURIComponent(item.landingId || item.landing || '');
    return address;
  }
  function input(name, value, extra) { return '<input class="cm-input" name="' + name + '" value="' + esc(value) + '" ' + (extra || '') + '>'; }
  function field(label, control, help, wide) { return '<div class="cm-field' + (wide ? ' wide' : '') + '"><span>' + label + '</span>' + control + (help ? '<small class="cm-field-help">' + help + '</small>' : '') + '</div>'; }
  function options(items, value) { return items.map(function (item) { var pair = Array.isArray(item) ? item : [item, item]; return '<option value="' + esc(pair[0]) + '"' + (String(value) === String(pair[0]) ? ' selected' : '') + '>' + esc(pair[1]) + '</option>'; }).join(''); }
  function select(name, items, value) { return '<select class="cm-input" name="' + name + '">' + options(items, value) + '</select>'; }
  function radios(name, items, value) { return '<div class="cm-option-list">' + items.map(function (item) { return '<label class="cm-radio"><input type="radio" name="' + name + '" value="' + esc(item[0]) + '"' + (value === item[0] ? ' checked' : '') + '><span>' + esc(item[1]) + '</span></label>'; }).join('') + '</div>'; }
  function button(action, text, id, media, disabled) { return '<button type="button" class="cm-link" data-link-action="' + action + '" data-link-id="' + esc(id || '') + '" data-link-media="' + esc(media || '') + '"' + (disabled ? ' disabled title="母包或成品包就绪后可复制投放地址"' : '') + '>' + esc(text) + '</button>'; }
  function idFor(state) {
    var id;
    do { id = 'LK-' + Date.now().toString(36).toUpperCase() + '-' + (++serial); } while (state.channels.some(function (channel) { return (channel.links || []).some(function (link) { return link.id === id; }); }));
    return id;
  }
  function save(next, close, channelId, message, revealMedia) {
    var channel = findChannel(channelId, next), reason = validateChannel(channel, next);
    if (reason) throw new Error(reason);
    var allIds = [];
    next.channels.forEach(function (item) { (item.links || []).forEach(function (link) { if (allIds.indexOf(link.id) !== -1) throw new Error('推广链接 ID 不可重复。'); allIds.push(link.id); }); });
    api().saveState(next);
    if (listOptions.media && revealMedia && listOptions.media !== revealMedia) listOptions = Object.assign({}, listOptions, {media: revealMedia});
    close(); api().go('channels'); api().toast(message); open(channelId, listOptions);
  }
  function buildFor(channel, link, source) {
    var record = Array.isArray(source.channelPackages) ? source.channelPackages.find(function (build) { return build.channelId === channel.id && build.linkId === link.id && build.packageId === selectedPackage(channel, link); }) : api().linkBuild && api().linkBuild(channel.id, link.id);
    return record && record.channelId === channel.id && record.linkId === link.id && record.packageId === selectedPackage(channel, link) ? record : null;
  }
  function buildRequired(pkg, type) { return !!(pkg && api().packageBuildRequired && api().packageBuildRequired(pkg, type)); }
  function buildSummary(channel, link, pkg, source) {
    if (!availablePackage(pkg)) return {text: pkg ? '母包不可用' : '待选母包', color: 'gray', ready: false};
    if (!matchesType(pkg, link.type || channel.type)) return {text: '母包与入口不匹配', color: 'gray', ready: false};
    if (!buildRequired(pkg, link.type || channel.type)) return {text: '无需打包', color: 'green', ready: true};
    var build = buildFor(channel, link, source), status = build && build.status;
    return {text: status === 'ready' ? '打包完成' : status === 'failed' ? '打包失败' : status === 'packing' ? '打包中' : '等待打包', color: status === 'ready' ? 'green' : status === 'failed' ? 'red' : 'orange', ready: status === 'ready', failed: status === 'failed'};
  }
  function deliveryUrl(channel, link, source) {
    if (!channel || !link || channel.status !== 'enabled' || link.status === 'disabled') return '';
    source = source || api().getState();
    var item = effective(channel, link), pkg = findPackage(item.packageId, source);
    if (!buildSummary(channel, link, pkg, source).ready) return '';
    return item.restrictions && item.restrictions.masked ? 'https://' + item.domain + '/s/' + encodeURIComponent(link.id) : url(channel, link);
  }
  function packageName(pkg) { return pkg && (pkg.appConfig && pkg.appConfig.appName || pkg.name) || '母包不存在'; }
  function pendingSummary(link, source) { return (link.pendingPackageIds || []).map(function (id) { var pkg = findPackage(id, source); return pkg ? packageName(pkg) + '（' + id + '）' : id; }).join('、'); }
  function iconHtml(pkg) {
    var icon = pkg && (pkg.appConfig && pkg.appConfig.icon || pkg.icon || pkg.iconUrl) || '';
    if (typeof icon === 'object') icon = icon.data || icon.url || icon.src || '';
    if (typeof icon === 'string' && icon && (/^data:image\//i.test(icon) || !/^[a-z][a-z0-9+.-]*:/i.test(icon) && icon.indexOf('//') !== 0)) return '<img class="cm-parent-package-icon" src="' + esc(icon) + '" alt="" loading="lazy">';
    return '<span class="cm-parent-package-icon cm-package-fallback" aria-hidden="true">' + esc(packageName(pkg).slice(0, 1)) + '</span>';
  }
  function linkRow(channel, link, source) {
    var item = effective(channel, link), pkg = findPackage(item.packageId, source), build = buildSummary(channel, link, pkg, source);
    var disabled = channel.status === 'disabled' || link.status === 'disabled', status = disabled ? channel.status === 'disabled' ? '渠道已停用' : '链接已停用' : build.ready ? '可投放' : '待就绪';
    var pending = pendingSummary(link, source), record = pkg && buildRequired(pkg, item.type) && buildFor(channel, link, source);
    return '<tr><td><strong>' + esc(link.linkName) + '</strong><div class="cm-cell-sub">' + esc(link.id) + '</div></td><td>' + esc(link.media || '—') + '</td><td>' + esc(entryTypes[item.type] || item.type) + '<div class="cm-cell-sub">' + esc(destinations[item.destination] || item.destination) + (item.destination === 'landing' ? ' · ' + esc(item.landing || '未选落地页') : '') + '</div></td><td><div class="cm-link-package-cell">' + (pkg ? iconHtml(pkg) : '') + '<div><strong>' + esc(pkg ? packageName(pkg) : '待选母包') + '</strong><div class="cm-cell-sub">' + esc(item.packageId || '—') + (pkg && pkg.currentVersion ? ' · ' + esc(pkg.currentVersion) : '') + '</div></div></div>' + (!pkg && pending ? '<div class="cm-cell-sub">历史候选：' + esc(pending) + '，请编辑确认一个母包。</div>' : '') + '</td><td><span class="cm-badge ' + build.color + '">' + build.text + '</span>' + (record && record.id ? '<div class="cm-cell-sub">' + esc(record.id) + '</div>' : '') + (build.failed ? '<div class="cm-cell-sub">' + button('retry-build', '重新打包', link.id) + '</div>' : '') + '</td><td><span class="cm-badge ' + (disabled ? 'gray' : build.ready ? 'green' : 'orange') + '">' + status + '</span><div class="cm-cell-sub">下载' + (item.download.show ? '展示' : '隐藏') + ' · 弹窗' + (item.download.popup ? '开启' : '关闭') + '</div></td><td><div class="cm-actions">' + button('edit', '编辑', link.id) + button('copy-url', '复制地址', link.id, '', !deliveryUrl(channel, link, source)) + button('duplicate', '复制新增', link.id) + button('toggle', link.status === 'disabled' ? '启用' : '停用', link.id) + button('report', '报表', link.id) + button('delete', '删除', link.id) + '</div></td></tr>';
  }
  function filteredRows(channel, source, media) {
    var links = (channel.links || []).filter(function (link) { return !media || link.media === media; });
    return links.map(function (link) { return linkRow(channel, link, source); }).join('') || '<tr><td colspan="7" class="cm-empty">暂无符合条件的推广链接，可切换媒体或新增推广链接。</td></tr>';
  }
  function open(channelId, settings) {
    var source = api().getState(), channel = findChannel(channelId, source); if (!channel) return api().toast('渠道不存在。');
    var links = channel.links || [], groups = mediaList(channel); activeList = channelId; listOptions = Object.assign({}, settings || {});
    var selectedMedia = groups.indexOf(listOptions.media) !== -1 ? listOptions.media : ''; listOptions.media = selectedMedia;
    api().dialog({title: '推广链接 · ' + channel.name, width: 'wide', readonly: true, onCancel: listOptions.onReturn, cancelLabel: listOptions.onReturn ? listOptions.returnLabel || '返回' : '关闭',
      html: '<div class="cm-link-detail-meta" data-link-list="' + esc(channelId) + '"><strong>' + esc(channel.name) + '</strong><span class="cm-muted">渠道推广码 ' + esc(channel.code) + ' · ' + (channel.status === 'disabled' ? '已停用' : '已启用') + '</span></div><p class="cm-note">每条推广链接选择一个媒体与母包。同一渠道、同一媒体共用已保存的埋点配置；编辑、停用与删除保留历史归因。</p><div class="cm-toolbar"><div class="cm-link-list-filter">' + field('投放媒体', select('linkMediaFilter', [['', '全部媒体']].concat(groups), selectedMedia)) + '<span class="cm-muted">共 ' + links.length + ' 条推广链接</span></div><div class="cm-actions"><button type="button" class="cm-btn" data-link-action="media-settings">媒体配置</button><button type="button" class="cm-btn primary" data-link-action="create">新增推广链接</button></div></div><div class="cm-table-wrap"><table class="cm-table cm-link-table"><thead><tr><th>链接标识 / ID</th><th>媒体</th><th>入口类型 / 直达位置</th><th>已选母包</th><th>打包状态</th><th>投放状态</th><th>操作</th></tr></thead><tbody data-link-rows>' + filteredRows(channel, source, selectedMedia) + '</tbody></table></div>',
      onOpen: function (form) {
        form.elements.linkMediaFilter.addEventListener('change', function () { listOptions.media = form.elements.linkMediaFilter.value; refreshBuilds(); });
        form.addEventListener('click', function (event) { var target = event.target.closest('[data-link-action]'); if (target && !target.disabled) action(channelId, target.dataset.linkAction, target.dataset.linkId, target.dataset.linkMedia || listOptions.media); });
      }});
  }
  function addMedia(channelId, settings) {
    activeList = '';
    var channel = findChannel(channelId); if (!channel) return;
    var existing = mediaList(channel), candidates = mediaNames.filter(function (name) { return existing.indexOf(name) === -1; });
    settings = settings || {};
    api().dialog({title: '添加媒体 · ' + channel.name, submitLabel: '添加媒体', onCancel: settings.onReturn, html: '<p class="cm-note">内置媒体可在新增推广链接时直接选择。自定义媒体添加后，可在媒体配置统一维护埋点。</p><div class="cm-form-grid">' + field('投放媒体', select('media', candidates.concat([['__custom__', '其他媒体（自定义）']]), '__custom__')) + field('自定义媒体名称', input('customMedia', '', 'maxlength="40"'), '选择其他媒体后填写，最多 40 个字符。') + '</div>',
      onOpen: function (form) { function sync() { form.elements.customMedia.disabled = form.elements.media.value !== '__custom__'; } sync(); form.elements.media.addEventListener('change', sync); },
      onSubmit: function (form, close) {
        var next = api().getState(), target = findChannel(channelId, next); if (!target) throw new Error('渠道已不存在。');
        var name = form.elements.media.value === '__custom__' ? form.elements.customMedia.value.trim() : form.elements.media.value;
        if (!name || name.length > 40 || /[<>\r\n]/.test(name)) throw new Error('请填写有效的媒体名称，最多 40 个字符。');
        var all = (form.elements.media.value === '__custom__' ? mediaNames : []).concat(mediaList(target)); if (all.some(function (item) { return item.toLowerCase() === name.toLowerCase(); })) throw new Error('该媒体已存在，请直接选择。');
        target.mediaList = mediaList(target).concat(name); api().saveState(next); close(); api().toast('媒体已添加'); openMediaSettings(channelId, name, false, settings.afterAdd || settings);
      }});
  }
  function openMediaSettings(channelId, media, editing, settings) {
    activeList = '';
    settings = settings || {};
    var source = api().getState(), channel = findChannel(channelId, source);
    if (!channel) return api().toast('渠道已不存在，请刷新后重试。');
    var choices = mediaNames.concat(mediaList(channel)).filter(function (name, index, all) { return name && all.indexOf(name) === index; });
    media = choices.indexOf(media) !== -1 ? media : choices[0];
    var tracking = mediaTracking(channel, media), conflicts = channel.mediaTrackingConflicts && channel.mediaTrackingConflicts[media] || [];
    var labels = {provider: '埋点工具', pixel: '像素 ID / App Token', registerEvent: '注册事件', firstPayEvent: '首充事件', repeatPayEvent: '复充事件'};
    var html = '<p class="cm-note">每个渠道的每个媒体只保存一份埋点配置，关联该媒体的推广链接统一使用。未保存的修改不会生效。</p><div class="cm-media-settings-head">' + field('投放媒体', select('trackingMedia', choices, media)) + '<div class="cm-actions">' + (!editing ? '<button type="button" class="cm-btn" data-media-add>添加自定义媒体</button><button type="button" class="cm-btn primary" data-media-edit>编辑埋点</button>' : '<button type="button" class="cm-btn" data-media-clear>清空配置</button>') + '</div></div>';
    if (conflicts.length) {
      html += '<section class="cm-media-conflicts"><h3>历史埋点需要确认</h3><p class="cm-field-help">同一媒体存在 ' + conflicts.length + ' 份历史候选。请核对并选择统一配置，确认保存后所有关联链接使用该配置。</p>';
      if (editing) html += field('使用配置', select('trackingConflict', [['-1', '当前已保存配置']].concat(conflicts.map(function (entry, index) { var candidate = defaultTracking(entry.tracking || entry); return [String(index), '历史候选 ' + (index + 1) + ' · ' + (candidate.provider || '无') + ' · ' + (candidate.pixel || '未填像素 ID')]; })), '-1'));
      html += conflicts.map(function (entry, index) { var candidate = defaultTracking(entry.tracking || entry); return '<p class="cm-field-help">候选 ' + (index + 1) + '：' + esc([candidate.provider, candidate.pixel, candidate.registerEvent, candidate.firstPayEvent, candidate.repeatPayEvent].map(function (value) { return value || '—'; }).join(' / ')) + '</p>'; }).join('');
      if (editing) html += '<label class="cm-check"><input type="checkbox" name="trackingConfirm" value="yes">确认使用下方配置统一该媒体的历史埋点</label>';
      html += '</section>';
    }
    html += '<section class="cm-form-section"><h3>媒体埋点</h3><div class="cm-form-grid">' + trackingKeys.map(function (key) { return field(labels[key], editing ? key === 'provider' ? select(key, trackingProviders, tracking[key]) : input(key, tracking[key], 'maxlength="' + (key === 'pixel' ? 100 : 80) + '"') : '<output>' + esc(tracking[key] || '—') + '</output>'); }).join('') + '</div></section>';
    api().dialog({title: '媒体配置 · ' + channel.name, width: 'wide', readonly: !editing, html: html, submitLabel: '保存媒体配置', cancelLabel: editing ? '取消' : settings.onReturn ? settings.returnLabel || '返回' : '关闭',
      onCancel: editing ? function () { openMediaSettings(channelId, media, false, settings); } : settings.onReturn,
      onOpen: function (form) {
        var mediaControl = form.elements.trackingMedia;
        mediaControl.disabled = !!editing;
        if (!editing) {
          mediaControl.addEventListener('change', function () { openMediaSettings(channelId, mediaControl.value, false, settings); });
          form.querySelector('[data-media-edit]').addEventListener('click', function () { openMediaSettings(channelId, media, true, settings); });
          form.querySelector('[data-media-add]').addEventListener('click', function () { addMedia(channelId, {onReturn: function () { openMediaSettings(channelId, media, false, settings); }, afterAdd: settings}); });
          return;
        }
        function fill(candidate) { trackingKeys.forEach(function (key) { form.elements[key].value = candidate[key] || (key === 'provider' ? '无' : ''); }); }
        var conflictControl = form.elements.trackingConflict;
        if (conflictControl) conflictControl.addEventListener('change', function () { var candidate = conflicts[Number(conflictControl.value)]; fill(candidate ? defaultTracking(candidate.tracking || candidate) : tracking); });
        form.querySelector('[data-media-clear]').addEventListener('click', function () { fill(defaultTracking()); });
      },
      onSubmit: editing ? function (form, close) {
        var next = api().getState(), target = findChannel(channelId, next);
        if (!target) throw new Error('渠道已不存在，当前修改未保存。');
        var values = {}; new FormData(form).forEach(function (value, key) { values[key] = String(value).trim(); });
        var draft = {}; trackingKeys.forEach(function (key) { draft[key] = values[key] || ''; });
        if (trackingProviders.indexOf(draft.provider) === -1) throw new Error('请选择有效的埋点工具。');
        if (draft.provider !== '无' && trackingKeys.slice(1).some(function (key) { return !draft[key]; })) throw new Error('选择埋点工具后，请补全像素 ID / App Token 和全部事件标识。');
        if (trackingKeys.some(function (key) { return draft[key].length > (key === 'pixel' ? 100 : key === 'provider' ? 40 : 80) || /[<>\r\n]/.test(draft[key]); })) throw new Error('埋点字段内容无效，请检查长度及特殊字符。');
        var currentConflicts = target.mediaTrackingConflicts && target.mediaTrackingConflicts[media] || [];
        if (currentConflicts.length && values.trackingConfirm !== 'yes') throw new Error('请确认统一该媒体的历史埋点配置。');
        if (JSON.stringify(currentConflicts) !== JSON.stringify(conflicts)) throw new Error('历史候选已更新，请取消并重新打开后核对。');
        target.mediaTracking = Object.assign({}, target.mediaTracking || {}); target.mediaTracking[media] = draft;
        target.mediaList = mediaList(target);
        if (target.mediaTrackingConflicts) delete target.mediaTrackingConflicts[media];
        api().saveState(next); close(); api().toast('媒体配置已保存，关联链接统一使用新配置'); openMediaSettings(channelId, media, false, settings);
      } : undefined});
  }
  function readLandingCatalog() {
    if (!window.CMLanding || !window.CMLanding.list) throw new Error('落地页目录未加载，请刷新后重试。');
    try { return window.CMLanding.list(); } catch (error) { throw new Error('落地页目录读取失败，请到落地页管理检查后重试；当前修改尚未保存。'); }
  }
  function landingChoices(saved) {
    var list = [], error = '';
    try { list = readLandingCatalog().filter(function (entry) { return entry.status === 'enabled' || saved && entry.id === saved.landingId; }); } catch (problem) { error = problem.message; }
    var legacy = saved && !saved.landingId && saved.landing;
    var items = [['', list.length ? '请选择落地页模板' : '暂无可用落地页模板']];
    if (legacy) items.push(['__legacy__', saved.landing + '（历史配置）']);
    return {items: items.concat(list.map(function (entry) { return [entry.id, entry.name]; })), value: saved && saved.landingId || (legacy ? '__legacy__' : ''), error: error};
  }
  function packageChoices(source, selected) {
    var packages = (source.packages || []).filter(availablePackage);
    return '<div class="cm-parent-package-list" role="radiogroup" aria-label="选择一个母包">' + (packages.map(function (pkg) {
      return '<label class="cm-parent-package-option" data-link-package="' + esc(pkg.id) + '"><input type="radio" name="packageId" value="' + esc(pkg.id) + '"' + (selected === pkg.id ? ' checked' : '') + '>' + iconHtml(pkg) + '<span><strong>' + esc(pkg.name) + '</strong>' + (packageName(pkg) !== pkg.name ? '<small class="cm-field-help">APP 名称：' + esc(packageName(pkg)) + '</small>' : '') + '<small class="cm-field-help">' + esc(pkg.id + ' · ' + (downloadTypes[packageDownloadType(pkg)] || pkg.type || '') + (pkg.platform ? ' · ' + pkg.platform : '') + (pkg.currentVersion ? ' · ' + pkg.currentVersion : '')) + '</small></span></label>';
    }).join('') || '<p class="cm-empty">暂无可选母包，请先在 A 端发布 APP 的有效当前版本。</p>') + '</div><p class="cm-field-help" data-link-package-empty hidden>此入口类型暂无可选母包，请先在 A 端发布匹配的 APP。</p>' + (selected && !packages.some(function (pkg) { return pkg.id === selected; }) ? '<p class="cm-error">原母包 ' + esc(selected) + ' 已不可用，请重新选择。</p>' : '');
  }
  function entryForm(channel, source, existingLink, settings) {
    settings = settings || {};
    source = source || api().getState();
    var saved = existingLink || null, duplicate = !!settings.duplicate, prefix = settings.channelEditor ? 'linkEntry_' : '';
    var availableMedia = mediaNames.concat(mediaList(channel)).filter(function (name, index, all) { return name && all.indexOf(name) === index; });
    var link = saved ? clone(saved) : {linkName: '', media: settings.media || mediaList(channel)[0] || channel.media || availableMedia[0], domain: channel.domain, destination: 'lobby', type: 'link', packageId: '', status: 'enabled', createdAt: new Date().toISOString().slice(0, 10)};
    if (duplicate) { link.legacy = false; saved = null; }
    if (duplicate && !link.landingId) link.landing = '';
    if (!saved) {
      do { link.linkName = 'entry-' + Date.now().toString(36) + '-' + (++serial); } while ((channel.links || []).some(function (item) { return String(item.linkName).toLowerCase() === link.linkName.toLowerCase(); }));
    }
    var config = effective(channel, link), dl = config.download, landing = landingChoices(link);
    var html = '<p class="cm-note">' + (duplicate ? '沿用原链接的入口与下载设置，保存后创建独立链接与归因记录。' : saved ? '修改当前链接设置；链接 ID 和历史归因保持不变。' : '选择媒体、入口与一个母包，链接标识已自动生成。') + ' 同一渠道、同一媒体共用已保存的埋点配置。</p>' +
      '<section class="cm-form-section"><h3>推广入口</h3><div class="cm-form-grid">' +
      field('入口类型 *', radios('type', Object.keys(entryTypes).map(function (key) { return [key, entryTypes[key]]; }), config.type), '', true) +
      field('直达位置 *', radios('destination', Object.keys(destinations).map(function (key) { return [key, destinations[key]]; }), link.destination), '', true) +
      field('媒体 *', select('media', availableMedia.concat([['__custom__', '其他媒体（自定义）']]), link.media)) + '<div class="cm-field" data-link-custom-media hidden><span>自定义媒体名称 *</span>' + input('customMedia', '', 'maxlength="40"') + '<small class="cm-field-help">保存链接时一并添加，可在媒体配置维护埋点。</small></div>' + field('推广域名 *', input('domain', link.domain)) +
      field('链接标识', input('linkName', link.linkName, 'maxlength="60"' + (settings.channelEditor && !saved ? ' readonly' : '')), settings.channelEditor && !saved ? '系统自动生成，保存渠道时一并创建，与渠道推广码分别归因。' : '自动生成，可改为可读别名；2–60 位字母、数字、下划线或短横线，与渠道推广码分别归因。') +
      field('状态', select('status', [['enabled', '启用'], ['disabled', '停用']], link.status)) +
      '<div class="cm-field wide" data-link-landing><span>落地页模板 *</span><select class="cm-input" name="landingId"' + (landing.error ? ' disabled' : '') + '>' + options(landing.items, landing.value) + '</select><small class="cm-field-help">' + esc(landing.error || '从已启用的落地页模板中选择。') + ' <a class="cm-link" href="落地页管理.html" target="_blank" rel="noopener">落地页管理 ↗</a></small></div></div></section>' +
      '<section class="cm-form-section"><h3>选择母包（单选）*</h3>' + (pendingSummary(link, source) ? '<p class="cm-note">历史配置关联多个包：' + esc(pendingSummary(link, source)) + '。请从中核对并选择一个母包。</p>' : '') + packageChoices(source, config.packageId) + '<p class="cm-field-help" data-link-package-summary>请选择一个母包，系统将使用该母包的下载内容。</p></section>' +
      '<section class="cm-form-section"><h3>下载展示与触发条件</h3><div class="cm-form-grid">' +
      field('展示下载入口', radios('show', [['yes', '展示'], ['no', '隐藏']], dl.show ? 'yes' : 'no')) +
      '</div><div class="cm-form-grid" data-link-download-details>' +
      field('下载提醒弹窗', radios('popup', [['yes', '开启'], ['no', '关闭']], dl.popup ? 'yes' : 'no')) +
      field('下载奖励', radios('reward', [['no', '关闭'], ['yes', '开启']], dl.reward ? 'yes' : 'no')) +
      '<div class="cm-form-grid wide" data-link-download-triggers>' + field('强制下载', select('force', [['none', '不强制下载'], ['remind', '强制提醒，仍可使用网页'], ['app', '下载后仅允许 APP']], dl.force)) +
      ['days', 'deposits', 'withdrawals'].map(function (key) { return field({days: '注册天数', deposits: '充值次数', withdrawals: '提现次数'}[key], input(key, dl[key], 'type="number" min="0" max="' + (key === 'days' ? 3650 : 9999) + '"'), '0 表示不按此条件触发'); }).join('') +
      field('游戏中提醒', radios('inGame', [['no', '关闭'], ['yes', '开启']], dl.inGame ? 'yes' : 'no')) + '</div>' +
      '</div></section><section class="cm-form-section"><h3>媒体埋点（渠道统一配置）</h3><div data-link-tracking-summary>' + trackingSummary(channel, link.media, link) + '</div></section>';
    html = '<div data-link-entry-form>' + (prefix ? html.replace(/name="([^"]+)"/g, 'name="' + prefix + '$1"') : html) + '</div>';
    function rootFor(form) { return form.querySelector('[data-link-entry-form]') || form; }
    function controls(root, name) { return root.querySelectorAll('[name="' + prefix + name + '"]'); }
    function value(root, name, replacement) {
      var nodes = controls(root, name), radio = nodes.length && nodes[0].type === 'radio';
      if (arguments.length > 2) { nodes.forEach(function (node) { if (radio) node.checked = node.value === replacement; else node.value = replacement; }); return replacement; }
      var node = radio ? Array.from(nodes).find(function (item) { return item.checked; }) : nodes[0];
      return node ? node.value : '';
    }
    return {html: html,
      mount: function (form) {
        var root = rootFor(form);
        if (root.dataset.linkEntryMounted) return;
        root.dataset.linkEntryMounted = 'true';
        function sync() {
          var custom = value(root, 'media') === '__custom__';
          root.querySelector('[data-link-custom-media]').hidden = !custom;
          root.querySelector('[data-link-tracking-summary]').innerHTML = custom ? '<p class="cm-field-help">自定义媒体保存后可在“媒体配置”维护埋点，当前无需重复填写。</p>' : trackingSummary(channel, value(root, 'media'), link);
          root.querySelector('[data-link-landing]').hidden = value(root, 'destination') !== 'landing';
          var visible = 0;
          root.querySelectorAll('[data-link-package]').forEach(function (row) { var pkg = findPackage(row.dataset.linkPackage, source), radio = row.querySelector('input'); row.hidden = !matchesType(pkg, value(root, 'type')); radio.disabled = row.hidden; if (row.hidden) radio.checked = false; else visible++; });
          root.querySelector('[data-link-package-empty]').hidden = visible > 0;
          var pkg = findPackage(value(root, 'packageId'), source), summary = root.querySelector('[data-link-package-summary]');
          summary.textContent = pkg ? '下载内容：' + (downloadTypes[packageDownloadType(pkg)] || 'APP') + '；' + (buildRequired(pkg, value(root, 'type')) ? '保存后自动生成带渠道码的成品包，完成后可投放。' : '此母包无需动态打包，保存后即可使用。') : '请选择一个母包，系统将使用该母包的下载内容。';
          var forceControl = controls(root, 'force')[0], appOption = forceControl.querySelector('option[value="app"]'), pwa = packageDownloadType(pkg) === 'pwa';
          if (appOption) { appOption.hidden = pwa; appOption.disabled = pwa; }
          if (pwa && value(root, 'force') === 'app') value(root, 'force', 'none');
          var hidden = value(root, 'show') === 'no';
          root.querySelector('[data-link-download-details]').hidden = hidden;
          root.querySelector('[data-link-download-triggers]').hidden = value(root, 'popup') === 'no';
          if (hidden) { value(root, 'popup', 'no'); value(root, 'force', 'none'); }
          if (value(root, 'popup') === 'no') value(root, 'force', 'none');
          controls(root, 'popup').forEach(function (radio) { radio.disabled = hidden; });
          controls(root, 'force')[0].disabled = hidden || value(root, 'popup') === 'no';
        }
        sync(); root.addEventListener('change', sync);
      },
      read: function (form, target, next) {
        if (!target) throw new Error('渠道已不存在，请关闭后刷新。');
        next = next || api().getState();
        var values = {};
        new FormData(form).forEach(function (value, key) { if (!prefix || key.indexOf(prefix) === 0) values[key.slice(prefix.length)] = String(value).trim(); });
        if (!/^[A-Za-z0-9_-]{2,60}$/.test(values.linkName || '')) throw new Error('请填写有效的广告链接标识。');
        if ((target.links || []).some(function (entry) { return (!saved || entry.id !== saved.id) && entry.linkName.toLowerCase() === values.linkName.toLowerCase(); })) throw new Error('同一渠道的广告链接标识不可重复。');
        if (!/^(?=.{3,253}$)(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$/.test(values.domain || '')) throw new Error('请输入有效域名，不含协议或路径。');
        var validMedia = mediaNames.concat(mediaList(target), availableMedia);
        if (values.media === '__custom__') {
          var customMedia = String(values.customMedia || '').trim();
          if (!customMedia || customMedia.length > 40 || /[<>\r\n]/.test(customMedia)) throw new Error('请填写有效的自定义媒体名称，最多 40 个字符。');
          if (validMedia.some(function (name) { return name.toLowerCase() === customMedia.toLowerCase(); })) throw new Error('该媒体已存在，请直接选择已有媒体。');
          values.media = customMedia; validMedia.push(customMedia);
        }
        if (!entryTypes[values.type] || !destinations[values.destination] || validMedia.indexOf(values.media) === -1 || ['enabled', 'disabled'].indexOf(values.status) === -1) throw new Error('推广链接选项无效，请重新选择。');
        var pkg = findPackage(values.packageId, next); if (!availablePackage(pkg) || !matchesType(pkg, values.type)) throw new Error('请选择一个与入口类型匹配、A 端已发布且当前版本有效的母包。');
        var draft = Object.assign({}, link, {id: saved ? saved.id : idFor(next), legacy: saved ? !!saved.legacy : false, linkName: values.linkName, media: values.media, domain: values.domain, destination: values.destination, type: values.type, packageId: pkg.id, status: values.status, inheritConfig: false});
        if (draft.destination === 'landing') {
          if (landing.error) throw new Error(landing.error);
          if (values.landingId === '__legacy__' && saved && link.landing && !link.landingId) { draft.landing = link.landing; delete draft.landingId; }
          else {
            var entry = readLandingCatalog().find(function (item) { return item.id === values.landingId; });
            if (!entry || (entry.status !== 'enabled' && (!saved || entry.id !== saved.landingId))) throw new Error('请选择目录中有效的落地页模板。');
            draft.landingId = entry.id; draft.landing = entry.name;
          }
        } else { delete draft.landingId; draft.landing = ''; }
        var download = {show: values.show === 'yes', popup: values.show === 'yes' && values.popup === 'yes', force: values.force || 'none', types: [packageDownloadType(pkg)], days: Number(values.days), deposits: Number(values.deposits), withdrawals: Number(values.withdrawals), inGame: values.inGame === 'yes', reward: values.reward === 'yes'};
        if (['days', 'deposits', 'withdrawals'].some(function (key) { return values[key] === ''; })) throw new Error('请填写下载触发条件，0 表示不按此条件触发。');
        var downloadReason = validateDownload(download, pkg); if (downloadReason) throw new Error(downloadReason);
        draft.config = Object.assign({}, link.config || {}, {packageIds: [pkg.id], download: download});
        delete draft.pendingPackageIds;
        if (saved && !(target.links || []).some(function (item) { return item.id === saved.id; })) throw new Error('链接已不存在，请关闭后刷新。');
        return draft;
      }};
  }
  function edit(channelId, linkId, duplicate, media) {
    activeList = '';
    var source = api().getState(), channel = findChannel(channelId, source); if (!channel) return;
    var saved = (channel.links || []).find(function (link) { return link.id === linkId; });
    var entry = entryForm(channel, source, saved, {duplicate: duplicate, media: media});
    api().dialog({title: (saved && !duplicate ? '编辑推广链接' : duplicate ? '复制新增推广链接' : '新增推广链接') + ' · ' + channel.name, width: 'wide', html: entry.html, onCancel: function () { open(channelId, listOptions); }, onOpen: entry.mount,
      onSubmit: function (form, close) {
        var next = api().getState(), target = findChannel(channelId, next), draft = entry.read(form, target, next);
        if (saved && !duplicate) target.links = target.links.map(function (item) { return item.id === saved.id ? draft : item; }); else { target.links = target.links || []; target.links.push(draft); }
        target.mediaList = mediaList(target);
        save(next, close, channelId, saved && !duplicate ? '推广链接已保存，历史归因保留原值' : '推广链接已创建，历史数据从本次投放开始累计', draft.media);
      }});
  }
  function action(channelId, name, linkId, media) {
    var source = api().getState(), channel = findChannel(channelId, source), link = channel && (channel.links || []).find(function (item) { return item.id === linkId; });
    if (!channel) return;
    if (name === 'add-media') return addMedia(channelId, {onReturn: function () { open(channelId, listOptions); }});
    if (name === 'media-settings') return openMediaSettings(channelId, media, false, {returnLabel: '返回推广链接', onReturn: function () { open(channelId, listOptions); }});
    if (name === 'create') return edit(channelId, null, false, media);
    if (!link) return;
    if (name === 'edit' || name === 'duplicate') return edit(channelId, linkId, name === 'duplicate');
    if (name === 'copy-url') { var address = deliveryUrl(channel, link, source); if (!address) return api().toast('渠道或链接已停用，或母包与成品包尚未就绪，暂不可复制投放地址。'); return api().copy(address); }
    if (name === 'retry-build') {
      if (!api().retryLinkBuild) return api().toast('打包服务尚未就绪，请刷新后重试。');
      try { var result = api().retryLinkBuild(channelId, linkId); if (result && result.then) return result.then(refreshBuilds).catch(function (error) { api().toast(error.message || '重新打包失败'); }); refreshBuilds(); } catch (error) { api().toast(error.message || '重新打包失败'); }
      return;
    }
    if (name === 'report') {
      activeList = '';
      var report = {channelId: channelId, link: linkId, media: '', currency: '', packageId: '', version: '', source: '', scene: '', category: 'all', period: 'current', returnView: '', returnUrl: '', entry: ''};
      return api().go('promotion', api().entityReportContext ? api().entityReportContext(report) : report);
    }
    if (name !== 'toggle' && name !== 'delete') return;
    activeList = '';
    api().dialog({title: name === 'delete' ? '删除推广链接' : link.status === 'disabled' ? '启用推广链接' : '停用推广链接', html: '<p>确认' + (name === 'delete' ? '删除' : link.status === 'disabled' ? '启用' : '停用') + '“' + esc(link.linkName) + '”？</p><p class="cm-note">保留历史报表与消耗记录中的链接归因。停用或删除仅影响后续推广入口。</p>', submitLabel: '确定', onCancel: function () { open(channelId, listOptions); }, onSubmit: function (form, close) {
      var next = api().getState(), target = findChannel(channelId, next), item = target && (target.links || []).find(function (entry) { return entry.id === linkId; });
      if (!item) throw new Error('链接已不存在，请关闭后刷新。');
      if (name === 'delete') target.links = target.links.filter(function (entry) { return entry.id !== linkId; }); else item.status = item.status === 'disabled' ? 'enabled' : 'disabled';
      save(next, close, channelId, '推广链接已更新');
    }});
  }
  function refreshBuilds() {
    var modal = document.getElementById('cm-modal');
    if (!activeList || !modal || modal.hidden || !modal.querySelector('[data-link-list]')) return;
    var source = api().getState(), channel = findChannel(activeList, source); if (!channel) return;
    var body = modal.querySelector('.cm-dialog-body'), scrollTop = body && body.scrollTop, focused = document.activeElement;
    var focusAction = focused && focused.dataset && focused.dataset.linkAction, focusId = focused && focused.dataset && focused.dataset.linkId;
    var rows = modal.querySelector('[data-link-rows]');
    if (rows) rows.innerHTML = filteredRows(channel, source, listOptions.media || '');
    if (focusAction && focusId) {
      var replacement = Array.from(modal.querySelectorAll('[data-link-action]')).find(function (button) { return button.dataset.linkAction === focusAction && button.dataset.linkId === focusId; });
      if (replacement && !replacement.disabled) replacement.focus({preventScroll: true});
    }
    if (body) body.scrollTop = scrollTop;
  }
  function init() {
    if (api()) { api().openLinks = open; api().openMediaSettings = openMediaSettings; }
    document.addEventListener('cm-build-updated', refreshBuilds);
  }
  window.CMLinks = {init: init, open: open, openMediaSettings: openMediaSettings, entryForm: entryForm, effective: effective, validateChannel: validateChannel, url: url, deliveryUrl: deliveryUrl};
})();
