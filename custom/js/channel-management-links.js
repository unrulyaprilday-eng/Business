(function () {
  'use strict';
  var serial = 0, activeList = '', listOptions = {};
  var downloadTypes = {pwa: 'PWA 快捷 APP', native: '原生 APP', fast: '极速 APP'};
  var mediaTypeOptions = [['facebook', 'Facebook'], ['tiktok', 'TikTok'], ['google', 'Google'], ['organic', '自然流量'], ['other', '其他']];
  var trackingProviders = ['无', 'Meta Pixel', 'TikTok Pixel', 'Google Tag', 'Adjust'];
  var trackingKeys = ['provider', 'pixel', 'registerEvent', 'firstPayEvent', 'repeatPayEvent'];
  var trackingLabels = {provider: '埋点工具', pixel: '像素 ID / App Token', registerEvent: '注册事件', firstPayEvent: '首充事件', repeatPayEvent: '复充事件'};
  function api() { return window.CM; }
  function esc(value) { return api().escape(value == null ? '' : value); }
  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function findChannel(id, state) { return (state || api().getState()).channels.find(function (channel) { return channel.id === id; }); }
  function findPackage(id, state) { return (state.packages || []).find(function (pkg) { return pkg.id === id; }); }
  function mediaList(channel) {
    return (channel.mediaList || []).concat(Object.keys(channel.mediaTracking || {}), Object.keys(channel.mediaTrackingConflicts || {}), (channel.mediaProfiles || []).map(function (profile) { return profile.name; }), (channel.links || []).map(function (link) { return link.media; }), channel.media || []).filter(function (name, index, all) { return name && all.indexOf(name) === index; });
  }
  function mediaTypeById(id) { return mediaTypeOptions.find(function (item) { return item[0] === id; }); }
  function mediaTypeFor(channel, name) {
    var stored = channel.mediaTypes && channel.mediaTypes[name];
    var type = mediaTypeById(stored) || mediaTypeOptions.find(function (item) { return item[1].toLowerCase() === name.toLowerCase(); });
    return type || mediaTypeOptions[mediaTypeOptions.length - 1];
  }
  function mediaFormValues(form) {
    var values = {}; new FormData(form).forEach(function (value, key) { values[key] = String(value).trim(); }); return values;
  }
  function readMediaName(values, type) {
    var custom = type[0] === 'other', name = custom ? values.mediaName || '' : type[1];
    if (custom && (!name || name.length > 40 || /[<>\r\n]/.test(name) || /^(?:__custom__|__proto__|constructor|prototype)$/i.test(name))) throw new Error('请填写有效的媒体名称，最多 40 个字符。');
    if (custom && mediaTypeOptions.some(function (item) { return item[0] !== 'other' && item[1].toLowerCase() === name.toLowerCase(); })) throw new Error('该名称对应预设媒体，请选择相应的媒体类型。');
    return name;
  }
  function defaultTracking(value) { return Object.assign({provider: '无', pixel: '', registerEvent: '', firstPayEvent: '', repeatPayEvent: ''}, value || {}); }
  function mediaField(name, label, control, detail) {
    var id = 'cm-media-field-' + name;
    return '<div class="cm-field"' + (detail ? ' data-media-tracking-detail' + (detail === 'hidden' ? ' hidden' : '') : '') + '><label for="' + id + '">' + label + '</label>' + control.replace(/^<(input|select)\b/, '<$1 id="' + id + '"') + '</div>';
  }
  function trackingFields(tracking) {
    return trackingKeys.map(function (key) {
      if (key === 'provider') return mediaField(key, trackingLabels[key], select(key, trackingProviders, tracking[key]));
      return mediaField(key, trackingLabels[key] + ' *', input(key, tracking[key], 'maxlength="' + (key === 'pixel' ? 100 : 80) + '"'), tracking.provider === '无' ? 'hidden' : 'visible');
    }).join('');
  }
  function readTracking(values) {
    var draft = {}; trackingKeys.forEach(function (key) { draft[key] = values[key] || ''; });
    if (trackingProviders.indexOf(draft.provider) === -1) throw new Error('请选择有效的埋点工具。');
    if (draft.provider === '无') return defaultTracking();
    if (trackingKeys.slice(1).some(function (key) { return !draft[key]; })) throw new Error('选择埋点工具后，请补全像素 ID / App Token 和全部事件标识。');
    if (trackingKeys.some(function (key) { return draft[key].length > (key === 'pixel' ? 100 : key === 'provider' ? 40 : 80) || /[<>\r\n]/.test(draft[key]); })) throw new Error('埋点字段内容无效，请检查长度及特殊字符。');
    return draft;
  }
  function mediaTracking(channel, media, legacyLink) {
    if (!channel.mediaTracking) return defaultTracking(legacyLink && legacyLink.media === media && legacyLink.tracking || channel.media === media && channel.tracking);
    if (api().mediaTrackingFor) return defaultTracking(api().mediaTrackingFor(channel, media));
    return defaultTracking(channel.mediaTracking[media]);
  }
  function mediaChoices(channel) {
    var profiles = (channel.mediaProfiles || []).slice(), links = channel.links || [];
    mediaList(channel).forEach(function (name) {
      var stored = Object.prototype.hasOwnProperty.call(channel.mediaTracking || {}, name), conflicts = (channel.mediaTrackingConflicts || {})[name] || [];
      var oldLink = links.find(function (link) { return link.media === name && (!link.mediaConfigId || link.mediaConfigId === 'legacy:' + name); });
      if (!stored && !conflicts.length && !oldLink && profiles.some(function (p) { return p.name === name; }) && name !== channel.media) return;
      var type = mediaTypeFor(channel, name)[0];
      profiles.push({id: 'legacy:' + name, name: name, type: type, tracking: mediaTracking(channel, name, oldLink), conflict: !!conflicts.length});
      conflicts.forEach(function (entry, index) {
        profiles.push({id: 'candidate:' + index + ':' + name, name: name, type: type, tracking: defaultTracking(entry.tracking || entry), candidate: true});
      });
    });
    return profiles;
  }
  function linkMediaId(link) { return link.mediaConfigId || (link.media ? 'legacy:' + link.media : ''); }
  function trackingLabel(tracking) {
    tracking = tracking || {};
    var token = tracking.pixel || '';
    if (token && tracking.provider === 'Adjust') token = '…' + token.slice(-4);
    return tracking.provider && tracking.provider !== '无' ? tracking.provider + (token ? ' · ' + token : '') : '无埋点';
  }
  function mediaProfileLabel(profile) { return trackingLabel(profile.tracking) + (profile.candidate ? ' · 历史候选' : profile.conflict ? ' · 历史埋点待确认' : ''); }
  function mediaOptionLabel(profile) { return profile.name + ' · ' + mediaProfileLabel(profile); }
  function trackingSummary(profile) {
    if (!profile) return '请选择一份已保存的媒体配置。';
    var tracking = profile.tracking || {}, events = [tracking.registerEvent, tracking.firstPayEvent, tracking.repeatPayEvent].filter(Boolean).join(' / ');
    return esc(mediaProfileLabel(profile)) + (events && tracking.provider !== '无' ? '<br>注册 / 首充 / 复充：' + esc(events) : '') + (profile.conflict ? '<br>可选择某份历史候选，或为此链接新建媒体配置。' : '');
  }
  function ensureProfile(target, profiles, candidate) {
    var same = profiles.find(function (profile) {
      return !profile.conflict && !profile.candidate && profile.type === candidate.type && profile.name.toLowerCase() === candidate.name.toLowerCase() &&
        trackingKeys.every(function (key) { return ((profile.tracking || {})[key] || '') === ((candidate.tracking || {})[key] || ''); });
    });
    if (same) return same;
    var id;
    do { id = 'MC-' + Date.now().toString(36) + '-' + (++serial); } while ((target.mediaProfiles || []).some(function (item) { return item.id === id; }));
    var created = {id: id, name: candidate.name, type: candidate.type, tracking: clone(candidate.tracking)};
    target.mediaProfiles = (target.mediaProfiles || []).concat(created);
    return created;
  }
  function selectedPackage(channel, link) {
    if (Object.prototype.hasOwnProperty.call(link, 'packageId')) return link.packageId || '';
    return (link.config && link.config.packageIds || [])[0] || '';
  }
  function packageDownloadType(pkg) {
    return pkg ? api().packageDownloadType ? api().packageDownloadType(pkg) : pkg.type === 'pwa' || pkg.platform === 'PWA' ? 'pwa' : pkg.type === 'fast' ? 'fast' : 'native' : '';
  }
  function effective(channel, link) {
    var result = Object.assign({}, channel, link);
    result.id = channel.id; result.code = channel.code;
    result.type = link.type || channel.type || 'link';
    result.status = channel.status === 'enabled' && link.status !== 'disabled' ? 'enabled' : 'disabled';
    result.packageId = selectedPackage(channel, link);
    result.packageIds = result.packageId ? [result.packageId] : [];
    delete result.download;
    var profile = (channel.mediaProfiles || []).find(function (item) { return item.id === link.mediaConfigId; });
    result.tracking = profile ? defaultTracking(profile.tracking) : link.mediaConfigId && link.mediaConfigId !== 'legacy:' + link.media ? defaultTracking() : mediaTracking(channel, link.media, link);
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
  function button(action, text, id, disabledHint, extraClass) { return '<button type="button" class="cm-link' + (extraClass ? ' ' + extraClass : '') + '" data-link-action="' + action + '" data-link-id="' + esc(id || '') + '"' + (disabledHint ? ' disabled title="' + esc(disabledHint) + '"' : '') + '>' + esc(text) + '</button>'; }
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
  function buildFor(channel, link, pkg, source) {
    return (source.channelPackages || []).find(function (record) {
      return record.dynamic && record.channelId === channel.id && record.linkId === link.id && record.packageId === pkg.id && record.channelCode === channel.code;
    });
  }
  function buildRequired(pkg, type) { return !!(pkg && api().packageBuildRequired && api().packageBuildRequired(pkg, type)); }
  function currentVersionBelowMinimum(pkg) { return !!(pkg && api().isVersionBelow && api().isVersionBelow(pkg.currentVersion, pkg.minCompatibleVersion)); }
  function buildSummary(channel, link, pkg, source) {
    var type = link.type || channel.type, required = buildRequired(pkg, type), build = required ? buildFor(channel, link, pkg, source) : null;
    var warning = build && api().buildCompatibility ? api().buildCompatibility(pkg, build) : null;
    var available = availablePackage(pkg), matches = matchesType(pkg, type);
    var reason = !available ? 'A 端当前版本不可用，请先发布有效版本。' : !matches ? '请先为链接选择兼容的母包。' : currentVersionBelowMinimum(pkg) ? 'A 端当前版本低于最低兼容版本，请先发布兼容版本。' : '';
    if (warning) return {text: '\u5fc5\u987b\u91cd\u65b0\u6253\u5305' + (build.status === 'packing' ? ' \u00b7 \u6253\u5305\u4e2d' : build.status === 'failed' ? ' \u00b7 \u6253\u5305\u5931\u8d25' : ''), color: 'red', ready: false, id: build.id, warning: warning, request: build.status === 'packing' ? '' : '重新打包', requestDisabled: reason};
    if (!available) return {text: pkg ? '母包不可用' : '待选母包', color: 'gray', ready: false};
    if (!matches) return {text: '母包与入口不匹配', color: 'gray', ready: false};
    if (!required) return {text: '无需打包', color: 'green', ready: true};
    var status = build && build.status || 'pending';
    var previousUrl = (status === 'packing' || status === 'failed') && build.previousVersion && build.previousDownloadUrl;
    return {
      text: status === 'ready' ? '打包成功' : status === 'failed' ? '打包失败' : status === 'packing' ? '打包中' : '待打包',
      color: status === 'ready' ? 'green' : status === 'failed' ? 'red' : 'orange', ready: status === 'ready' || !!previousUrl,
      id: status !== 'pending' && build && build.id,
      request: status === 'pending' ? '打包' : status === 'ready' || status === 'failed' ? '重新打包' : '', requestDisabled: reason,
      downloadUrl: status === 'ready' ? build.downloadUrl : previousUrl || '', servingPrevious: !!previousUrl
    };
  }
  function buildDownloadUrl(channel, link, source) {
    if (!channel || !link) return '';
    return buildSummary(channel, link, findPackage(selectedPackage(channel, link), source), source).downloadUrl || '';
  }
  function showBuildAddress(channel, link, source) {
    var address = buildDownloadUrl(channel, link, source);
    if (!address) return api().toast('当前链接尚无可用的成品包下载地址。');
    var settings = Object.assign({}, listOptions);
    api().dialog({title: '成品包下载地址 · ' + link.linkName, readonly: true, cancelLabel: '返回链接列表', onCancel: function () { open(channel.id, settings); },
      html: '<div class="cm-field"><label for="cm-link-build-address">下载地址</label>' + input('buildAddress', address, 'id="cm-link-build-address" readonly') + '<span class="cm-field-help">此地址用于下载本链接的成品包。原型提供演示地址。</span></div><div class="cm-link-build-action"><button type="button" class="cm-btn" data-link-build-copy>复制下载地址</button></div>',
      onOpen: function (form) {
        form.querySelector('[data-link-build-copy]').addEventListener('click', function () {
          var next = api().getState(), current = findChannel(channel.id, next);
          var currentLink = current && (current.links || []).find(function (item) { return item.id === link.id; });
          if (buildDownloadUrl(current, currentLink, next) !== address) return api().toast('成品包已变更，请返回链接列表查看。');
          api().copy(address);
        });
      }});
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
    var pending = pendingSummary(link, source);
    var buildActions = (build.downloadUrl ? button('download-address', '成品包下载地址', link.id) : '') + (build.request ? button('build', build.request, link.id, build.requestDisabled, build.warning ? 'cm-link-rebuild' : '') : '');
    var warning = build.warning ? '<div class="cm-link-version-warning"><span class="cm-link-warning-icon" aria-hidden="true">!</span><span>成品包 ' + esc(build.warning.version) + ' 低于最低兼容版本 ' + esc(build.warning.minimum) + (build.request ? '，请重新打包。' : '，正在重新打包。') + '</span></div>' : '';
    var buildDetail = (build.id ? '<div class="cm-cell-sub">' + esc(build.id) + '</div>' : '') + warning + (build.servingPrevious ? '<div class="cm-cell-sub">沿用上次成功的成品包</div>' : '') + (buildActions ? '<div class="cm-link-build-action">' + buildActions + '</div>' : '') + (build.request && build.requestDisabled ? '<div class="cm-cell-sub">' + esc(build.requestDisabled) + '</div>' : '');
    var statusSwitch = '<button type="button" class="cm-status-switch" role="switch" aria-label="启用推广链接 ' + esc(link.linkName) + '" aria-checked="' + (link.status !== 'disabled') + '" data-link-action="toggle" data-link-id="' + esc(link.id) + '"></button>';
    var statusControl = '<div class="cm-status-control">' + statusSwitch + '<span class="cm-badge ' + (disabled ? 'gray' : build.ready ? 'green' : 'orange') + '">' + status + '</span></div>';
    var tracking = trackingLabel(item.tracking);
    var copyDisabled = disabled ? status : build.warning ? '成品包低于最低兼容版本，请先重新打包' : !build.ready ? '当前母包或成品包尚未就绪' : '';
    return '<tr><td><strong>' + esc(link.linkName) + '</strong><div class="cm-cell-sub">' + esc(link.id) + '</div></td><td>' + esc(link.media || '—') + (link.media ? '<div class="cm-cell-sub cm-link-media-tracking" title="' + esc(tracking) + '">' + esc(tracking) + '</div>' : '') + '</td><td><div class="cm-link-package-cell">' + (pkg ? iconHtml(pkg) : '') + '<div><strong>' + esc(pkg ? packageName(pkg) : '待选母包') + '</strong><div class="cm-cell-sub">' + esc(item.packageId || '—') + (pkg && pkg.currentVersion ? ' · ' + esc(pkg.currentVersion) : '') + '</div></div></div>' + (!pkg && pending ? '<div class="cm-cell-sub">历史候选：' + esc(pending) + '，请编辑确认一个母包。</div>' : '') + '</td><td><span class="cm-badge ' + build.color + '">' + build.text + '</span>' + buildDetail + '</td><td>' + statusControl + '</td><td><div class="cm-actions">' + button('edit', '编辑', link.id) + button('copy-url', '复制推广地址', link.id, copyDisabled) + button('duplicate', '复制新增', link.id) + button('report', '报表', link.id) + button('delete', '删除', link.id) + '</div></td></tr>';
  }
  function filteredRows(channel, source, media) {
    var links = (channel.links || []).filter(function (link) { return !media || link.media === media; });
    if (listOptions.focusLinkId) links.sort(function (a, b) { return (a.id === listOptions.focusLinkId ? -1 : 0) - (b.id === listOptions.focusLinkId ? -1 : 0); });
    return links.map(function (link) { return linkRow(channel, link, source); }).join('') || '<tr><td colspan="6" class="cm-empty">暂无符合条件的推广链接，可切换媒体或新增推广链接。</td></tr>';
  }
  function open(channelId, settings) {
    var source = api().getState(), channel = findChannel(channelId, source); if (!channel) return api().toast('渠道不存在。');
    var links = channel.links || [], groups = mediaList(channel); activeList = channelId; listOptions = Object.assign({}, settings || {});
    var selectedMedia = groups.indexOf(listOptions.media) !== -1 ? listOptions.media : ''; listOptions.media = selectedMedia;
    api().dialog({title: '推广链接 · ' + channel.name, width: 'wide', readonly: true, onCancel: listOptions.onReturn, cancelLabel: listOptions.onReturn ? listOptions.returnLabel || '返回' : '关闭',
      html: '<div class="cm-link-detail-meta" data-link-list="' + esc(channelId) + '"><strong>' + esc(channel.name) + '</strong><span class="cm-muted">渠道推广码 ' + esc(channel.code) + ' · ' + (channel.status === 'disabled' ? '已停用' : '已启用') + '</span></div><p class="cm-note">新建链接时，可复用本渠道的媒体配置，或为同一平台新建一份独立的埋点。</p><div class="cm-toolbar"><div class="cm-link-list-filter">' + field('投放媒体', select('linkMediaFilter', [['', '全部媒体']].concat(groups), selectedMedia)) + '<span class="cm-muted">共 ' + links.length + ' 条推广链接</span></div><div class="cm-actions"><button type="button" class="cm-btn primary" data-link-action="create">新增推广链接</button></div></div><div class="cm-table-wrap"><table class="cm-table cm-link-table"><thead><tr><th>链接标识 / ID</th><th>媒体</th><th>已选母包</th><th>打包状态</th><th>投放状态</th><th>操作</th></tr></thead><tbody data-link-rows>' + filteredRows(channel, source, selectedMedia) + '</tbody></table></div>',
      onOpen: function (form) {
        form.elements.linkMediaFilter.addEventListener('change', function () { listOptions.media = form.elements.linkMediaFilter.value; refreshBuilds(); });
        form.addEventListener('click', function (event) { var target = event.target.closest('[data-link-action]'); if (target && !target.disabled) action(channelId, target.dataset.linkAction, target.dataset.linkId, listOptions.media); });
      }});
  }
  function startSetup(channelId) {
    listOptions = {};
    edit(channelId, null, false, '', {setup: true});
  }
  function readLandingCatalog() {
    if (!window.CMLanding || !window.CMLanding.list) throw new Error('落地页目录未加载，请刷新后重试。');
    try { return window.CMLanding.list(); } catch (error) { throw new Error('落地页目录读取失败，请到落地页管理检查后重试；当前修改尚未保存。'); }
  }
  function packageChoices(source, selected) {
    var packages = (source.packages || []).filter(availablePackage);
    return '<div class="cm-parent-package-list" role="radiogroup" aria-label="选择一个母包">' + packages.map(function (pkg) {
      return '<label class="cm-parent-package-option" data-link-package="' + esc(pkg.id) + '"><input type="radio" name="packageId" value="' + esc(pkg.id) + '"' + (selected === pkg.id ? ' checked' : '') + '>' + iconHtml(pkg) + '<span><strong>' + esc(pkg.name) + '</strong>' + (packageName(pkg) !== pkg.name ? '<small class="cm-field-help">APP 名称：' + esc(packageName(pkg)) + '</small>' : '') + '<small class="cm-field-help">' + esc(pkg.id + ' · ' + (downloadTypes[packageDownloadType(pkg)] || pkg.type || '') + (pkg.platform ? ' · ' + pkg.platform : '') + (pkg.currentVersion ? ' · ' + pkg.currentVersion : '')) + '</small></span></label>';
    }).join('') + '</div><p class="cm-field-help" data-link-package-empty' + (packages.length ? ' hidden' : '') + '>' + (packages.length ? '暂无与此链接兼容的母包，请在 A 端发布匹配的 APP。' : '暂无可选母包，请先在 A 端发布 APP 的有效当前版本。') + '</p>' + (selected && !packages.some(function (pkg) { return pkg.id === selected; }) ? '<p class="cm-error">原母包 ' + esc(selected) + ' 已不可用，请重新选择。</p>' : '');
  }
  function entryForm(channel, source, existingLink, settings) {
    settings = settings || {};
    source = source || api().getState();
    var saved = existingLink || null, duplicate = !!settings.duplicate, profiles = mediaChoices(channel);
    var initialProfile = existingLink ? profiles.find(function (item) { return item.id === linkMediaId(existingLink); }) : null;
    if (!initialProfile && settings.media) {
      var matches = profiles.filter(function (item) { return item.name === settings.media; });
      if (matches.length === 1) initialProfile = matches[0];
    }
    var mode = profiles.length ? 'existing' : 'new';
    var link = saved ? clone(saved) : {linkName: '', domain: channel.domain, destination: 'lobby', type: 'link', packageId: '', status: 'enabled', createdAt: new Date().toISOString().slice(0, 10)};
    if (duplicate) { link.legacy = false; saved = null; }
    if (!saved) {
      do { link.linkName = 'entry-' + Date.now().toString(36) + '-' + (++serial); } while ((channel.links || []).some(function (item) { return String(item.linkName).toLowerCase() === link.linkName.toLowerCase(); }));
    }
    var config = effective(channel, link), entryType = config.type, destination = config.destination || 'lobby';
    var pending = pendingSummary(link, source);
    var modeHtml = profiles.length ? '<fieldset class="cm-link-media-mode"><legend>媒体来源</legend><div class="cm-option-list"><label class="cm-radio"><input type="radio" name="mediaMode" value="existing" checked>复用已有媒体</label><label class="cm-radio"><input type="radio" name="mediaMode" value="new">新建媒体</label></div></fieldset>' : '<input type="hidden" name="mediaMode" value="new"><p class="cm-field-help">此渠道尚无媒体，保存链接时将一并新建。</p>';
    var mediaTypes = [['', '请选择平台']].concat(mediaTypeOptions.map(function (item) { return item[0] === 'other' ? ['other', '其他（自定义）'] : item; }));
    var mediaHtml = '<section class="cm-link-editor-section cm-link-editor-media"><h3>投放媒体</h3>' + modeHtml +
      '<div data-link-media-existing' + (mode === 'new' ? ' hidden' : '') + '>' +
      mediaField('media', '媒体配置 *', select('media', [['', '请选择已保存的媒体']].concat(profiles.map(function (item) { return [item.id, mediaOptionLabel(item)]; })), initialProfile ? initialProfile.id : '')) +
      '<div class="cm-link-tracking-inline" data-link-tracking-summary>' + trackingSummary(initialProfile) + '</div></div>' +
      '<div class="cm-form-grid cm-link-editor-fields" data-link-media-new' + (mode === 'existing' ? ' hidden' : '') + '>' +
      mediaField('mediaType', '媒体类型 *', select('mediaType', mediaTypes, '')) +
      '<div data-link-media-name hidden>' + mediaField('mediaName', '媒体名称 *', input('mediaName', '', 'maxlength="40" placeholder="请输入媒体名称"')) + '</div>' +
      trackingFields(defaultTracking()) + '</div></section>';
    var html = '<div data-link-entry-form>' + (duplicate ? '<p class="cm-note">沿用原链接设置，保存后生成新的链接标识和投放记录。</p>' : '') +
      '<div class="cm-link-editor-main"><div class="cm-link-editor-primary"><section class="cm-link-editor-section"><h3>链接信息</h3><div class="cm-form-grid cm-link-editor-fields">' +
      field('推广域名 *', input('domain', link.domain, 'aria-label="推广域名"')) +
      field('链接标识 *', input('linkName', link.linkName, 'maxlength="60" aria-label="链接标识"'), (saved ? '' : '已自动生成，可修改。') + '支持 2–60 位字母、数字、下划线或短横线。') + '</div></section>' + mediaHtml + '</div>' +
      '<section class="cm-link-editor-section cm-link-editor-packages"><h3>选择母包（单选） *</h3>' + (pending ? '<p class="cm-note">历史候选：' + esc(pending) + '。请确认一个母包。</p>' : '<p class="cm-field-help">可选母包由 A 端提供。</p>') + packageChoices(source, config.packageId) + '<p class="cm-field-help" data-link-package-summary role="status">请选择一个母包。</p></section></div></div>';
    var statusHtml = '<div class="cm-link-editor-status"><label class="cm-status-control"><span>启用推广链接</span><input type="checkbox" role="switch" class="cm-status-switch" name="status" value="enabled" aria-label="启用推广链接" aria-describedby="cm-link-status-help"' + (link.status !== 'disabled' ? ' checked' : '') + '></label><small id="cm-link-status-help">开启后，渠道已启用且包就绪时可复制投放地址；关闭只停用此链接。保存后生效。</small></div>';
    function rootFor(form) { return form.querySelector('[data-link-entry-form]') || form; }
    function value(root, name) {
      var nodes = root.querySelectorAll('[name="' + name + '"]'), radio = nodes.length && nodes[0].type === 'radio';
      var node = radio ? Array.from(nodes).find(function (item) { return item.checked; }) : nodes[0];
      return node ? node.value : '';
    }
    return {html: html, statusHtml: statusHtml,
      mount: function (form) {
        var root = rootFor(form);
        if (root.dataset.linkEntryMounted) return;
        root.dataset.linkEntryMounted = 'true';
        function sync() {
          var existing = root.querySelector('[data-link-media-existing]'), fresh = root.querySelector('[data-link-media-new]');
          var creating = value(root, 'mediaMode') === 'new', custom = value(root, 'mediaType') === 'other', tracking = value(root, 'provider') !== '无';
          existing.hidden = creating; fresh.hidden = !creating;
          existing.querySelector('select').disabled = creating;
          fresh.querySelector('[name="mediaType"]').disabled = !creating;
          fresh.querySelector('[name="provider"]').disabled = !creating;
          var nameBox = fresh.querySelector('[data-link-media-name]');
          nameBox.hidden = !custom; nameBox.querySelector('input').disabled = !creating || !custom;
          fresh.querySelectorAll('[data-media-tracking-detail]').forEach(function (node) { node.hidden = !tracking; node.querySelector('input').disabled = !creating || !tracking; });
          var key = value(root, 'media');
          root.querySelector('[data-link-tracking-summary]').innerHTML = trackingSummary(profiles.find(function (item) { return item.id === key; }));
          var visible = 0;
          root.querySelectorAll('[data-link-package]').forEach(function (row) { var pkg = findPackage(row.dataset.linkPackage, source), radio = row.querySelector('input'); row.hidden = !matchesType(pkg, entryType); radio.disabled = row.hidden; if (row.hidden) radio.checked = false; else visible++; });
          root.querySelector('[data-link-package-empty]').hidden = visible > 0;
          var pkg = findPackage(value(root, 'packageId'), source), summary = root.querySelector('[data-link-package-summary]');
          summary.hidden = !visible;
          var build = pkg && saved && config.packageId === pkg.id ? buildFor(channel, saved, pkg, source) : null;
          var buildHint = currentVersionBelowMinimum(pkg) ? '当前母包版本低于最低兼容版本，需等 A 端发布兼容版本后打包。' : build && build.status !== 'pending' ? '请在推广链接列表查看打包状态和结果。' : '保存后，在推广链接列表点击「打包」。';
          summary.textContent = pkg ? '下载内容：' + (downloadTypes[packageDownloadType(pkg)] || 'APP') + '。' + (buildRequired(pkg, entryType) ? buildHint : '直接使用已选母包。') : '请选择一个母包。';
        }
        sync(); root.addEventListener('change', sync);
      },
      read: function (form, target, next) {
        if (!target) throw new Error('渠道已不存在，请关闭后刷新。');
        next = next || api().getState();
        var values = mediaFormValues(form);
        if (!Object.prototype.hasOwnProperty.call(values, 'status')) values.status = 'disabled';
        if (!/^[A-Za-z0-9_-]{2,60}$/.test(values.linkName || '')) throw new Error('请填写有效的广告链接标识。');
        if ((target.links || []).some(function (entry) { return (!saved || entry.id !== saved.id) && entry.linkName.toLowerCase() === values.linkName.toLowerCase(); })) throw new Error('同一渠道的广告链接标识不可重复。');
        if (!/^(?=.{3,253}$)(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$/.test(values.domain || '')) throw new Error('请输入有效域名，不含协议或路径。');
        if (['enabled', 'disabled'].indexOf(values.status) === -1) throw new Error('链接状态无效，请重新选择。');
        var pkg = findPackage(values.packageId, next); if (!availablePackage(pkg) || !matchesType(pkg, entryType)) throw new Error('请选择一个兼容、已发布且当前版本有效的母包。');
        if (duplicate && destination === 'landing' && (!link.landingId || !readLandingCatalog().some(function (item) { return item.id === link.landingId && item.status === 'enabled'; }))) {
          throw new Error('原链接的落地页模板已不可用，无法复制。可直接新增推广链接。');
        }
        if (saved && !(target.links || []).some(function (item) { return item.id === saved.id; })) throw new Error('链接已不存在，请关闭后刷新。');
        var currentProfiles = mediaChoices(target), mediaMode = values.mediaMode || 'existing', profile;
        if (mediaMode === 'new') {
          var type = mediaTypeById(values.mediaType);
          if (!type) throw new Error('请选择有效的媒体类型。');
          profile = ensureProfile(target, currentProfiles, {name: readMediaName(values, type), type: type[0], tracking: readTracking(values)});
        } else if (mediaMode === 'existing') {
          profile = currentProfiles.find(function (item) { return item.id === values.media; });
          if (!profile) throw new Error('请选择该渠道已保存的媒体配置。');
          if (profile.candidate) {
            var original = profiles.find(function (item) { return item.id === profile.id; });
            if (!original || JSON.stringify(original.tracking) !== JSON.stringify(profile.tracking)) throw new Error('历史媒体配置已更新，请关闭后重新选择。');
            profile = ensureProfile(target, currentProfiles, profile);
          }
        } else throw new Error('请选择复用已有媒体或新建媒体。');
        var draft = Object.assign({}, link, {id: saved ? saved.id : idFor(next), legacy: saved ? !!saved.legacy : false, linkName: values.linkName, media: profile.name, mediaConfigId: profile.id, domain: values.domain, destination: destination, type: entryType, packageId: pkg.id, status: values.status, inheritConfig: false});
        draft.config = Object.assign({}, link.config || {}, {packageIds: [pkg.id]});
        if (!saved) { delete draft.download; delete draft.config.download; }
        delete draft.pendingPackageIds;
        return draft;
      }};
  }
  function edit(channelId, linkId, duplicate, media, settings) {
    activeList = '';
    settings = settings || {};
    if (settings.setup) listOptions = {};
    var source = api().getState(), channel = findChannel(channelId, source); if (!channel) return;
    var saved = (channel.links || []).find(function (link) { return link.id === linkId; });
    var entry = entryForm(channel, source, saved, {duplicate: duplicate, media: media});
    api().dialog({title: (settings.setup ? '2 / 2 新增推广链接' : saved && !duplicate ? '编辑推广链接' : duplicate ? '复制新增推广链接' : '新增推广链接') + ' · ' + channel.name, width: 'wide', html: entry.html, beforeFooterHtml: entry.statusHtml,
      submitLabel: saved && !duplicate ? '保存修改' : '创建链接', cancelLabel: settings.setup ? '稍后配置' : '取消', onCancel: settings.setup ? undefined : function () { open(channelId, listOptions); }, onOpen: entry.mount,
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
    if (name === 'create') return edit(channelId, null, false, media);
    if (!link) return;
    if (name === 'edit' || name === 'duplicate') return edit(channelId, linkId, name === 'duplicate');
    if (name === 'copy-url') { var address = deliveryUrl(channel, link, source); if (!address) return api().toast('渠道或链接已停用，或母包与成品包尚未就绪，暂不可复制投放地址。'); return api().copy(address); }
    if (name === 'download-address') return showBuildAddress(channel, link, source);
    if (name === 'build') {
      if (!api().requestLinkBuild) return api().toast('打包功能尚未就绪，请刷新后重试。');
      var summary = buildSummary(channel, link, findPackage(selectedPackage(channel, link), source), source);
      if (!summary.request || summary.requestDisabled) return api().toast(summary.requestDisabled || '此链接无需重复提交打包。');
      try {
        api().requestLinkBuild(channelId, linkId);
        refreshBuilds();
      } catch (error) { api().toast(error.message || '无法提交打包，请稍后重试。'); }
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
      var rowButtons = Array.from(modal.querySelectorAll('[data-link-action]')).filter(function (button) { return button.dataset.linkId === focusId; });
      var replacement = rowButtons.find(function (button) { return button.dataset.linkAction === focusAction; });
      if (!replacement && focusAction === 'build') replacement = rowButtons.find(function (button) { return button.dataset.linkAction === 'edit'; });
      if (replacement && !replacement.disabled) replacement.focus({preventScroll: true});
    }
    if (body) body.scrollTop = scrollTop;
  }
  function init() {
    if (api()) api().openLinks = open;
    document.addEventListener('cm-build-updated', refreshBuilds);
  }
  window.CMLinks = {init: init, open: open, startSetup: startSetup, entryForm: entryForm, effective: effective, trackingLabel: trackingLabel, validateChannel: validateChannel, url: url, deliveryUrl: deliveryUrl};
})();
