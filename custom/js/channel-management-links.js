(function () {
  'use strict';
  var serial = 0, activeList = '', listOptions = {};
  var destinations = {lobby: '大厅', register: '注册页', activity: '活动页', trial: '试玩页', download: '下载站', landing: '落地中转页'};
  var entryTypes = {link: '普通渠道链接', pwa: 'PWA 快捷 APP', trial: '游戏试玩链接', channel: '独立渠道包', native: '原生马甲包', download: '下载站'};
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
    return (channel.mediaList || []).concat(Object.keys(channel.mediaTracking || {}), Object.keys(channel.mediaTrackingConflicts || {}), (channel.links || []).map(function (link) { return link.media; }), channel.media || []).filter(function (name, index, all) { return name && all.indexOf(name) === index; });
  }
  function hasMedia(names, name) { return names.some(function (item) { return item.toLowerCase() === name.toLowerCase(); }); }
  function mediaTypeById(id) { return mediaTypeOptions.find(function (item) { return item[0] === id; }); }
  function mediaTypeFor(channel, name) {
    var stored = channel.mediaTypes && channel.mediaTypes[name];
    var type = mediaTypeById(stored) || mediaTypeOptions.find(function (item) { return item[1].toLowerCase() === name.toLowerCase(); });
    return type || mediaTypeOptions[mediaTypeOptions.length - 1];
  }
  function mediaTypeSelect(channel, media) {
    var added = media ? [] : mediaList(channel), current = media ? mediaTypeFor(channel, media)[0] : '';
    return '<select class="cm-input" name="mediaType" required>' + options([['', '请选择媒体类型']], current) + mediaTypeOptions.map(function (item) {
      var custom = item[0] === 'other', used = !custom && hasMedia(added, item[1]);
      return '<option value="' + esc(item[0]) + '"' + (item[0] === current ? ' selected' : '') + (used ? ' disabled' : '') + '>' + esc(custom ? '其他（自定义）' : item[1] + (used ? '（已添加）' : '')) + '</option>';
    }).join('') + '</select>';
  }
  function syncMediaName(form) {
    var typeInput = form.elements.mediaType, nameInput = form.elements.mediaName, customDraft = '', wasCustom = false;
    function sync() {
      if (wasCustom) customDraft = nameInput.value;
      var type = mediaTypeById(typeInput.value), custom = Boolean(type && type[0] === 'other');
      nameInput.value = custom ? customDraft : type ? type[1] : '';
      nameInput.readOnly = !custom;
      nameInput.required = custom;
      nameInput.placeholder = custom ? '请输入媒体名称' : '随媒体类型自动填写';
      wasCustom = custom;
    }
    sync(); typeInput.addEventListener('change', sync);
  }
  function mediaFormValues(form) {
    var values = {}; new FormData(form).forEach(function (value, key) { values[key] = String(value).trim(); }); return values;
  }
  function readMediaName(values, channel, type) {
    var custom = type[0] === 'other', name = custom ? values.mediaName || '' : type[1];
    if (custom && (!name || name.length > 40 || /[<>\r\n]/.test(name) || /^(?:__custom__|__proto__|constructor|prototype)$/i.test(name))) throw new Error('请填写有效的媒体名称，最多 40 个字符。');
    if (hasMedia(mediaList(channel), name)) throw new Error('此渠道已存在同名媒体。');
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
  function syncTrackingFields(form) {
    var empty = form.elements.provider.value === '无';
    form.querySelectorAll('[data-media-tracking-detail]').forEach(function (node) { node.hidden = empty; node.querySelector('input').disabled = empty; });
  }
  function readTracking(values) {
    var draft = {}; trackingKeys.forEach(function (key) { draft[key] = values[key] || ''; });
    if (trackingProviders.indexOf(draft.provider) === -1) throw new Error('请选择有效的埋点工具。');
    if (draft.provider === '无') return defaultTracking();
    if (trackingKeys.slice(1).some(function (key) { return !draft[key]; })) throw new Error('选择埋点工具后，请补全像素 ID / App Token 和全部事件标识。');
    if (trackingKeys.some(function (key) { return draft[key].length > (key === 'pixel' ? 100 : key === 'provider' ? 40 : 80) || /[<>\r\n]/.test(draft[key]); })) throw new Error('埋点字段内容无效，请检查长度及特殊字符。');
    return draft;
  }
  function storeTracking(target, media, draft, values, conflicts) {
    var currentConflicts = target.mediaTrackingConflicts && target.mediaTrackingConflicts[media] || [];
    if (currentConflicts.length && values.trackingConfirm !== 'yes') throw new Error('请确认统一该媒体的历史埋点配置。');
    if (JSON.stringify(currentConflicts) !== JSON.stringify(conflicts)) throw new Error('历史候选已更新，请取消并重新打开后核对。');
    target.mediaTracking = Object.assign({}, target.mediaTracking || {}); target.mediaTracking[media] = draft;
    target.mediaList = mediaList(target);
    if (target.mediaTrackingConflicts) delete target.mediaTrackingConflicts[media];
  }
  function trackingConflictsHtml(conflicts) {
    if (!conflicts.length) return '';
    var html = '<section class="cm-media-conflicts"><h3>历史埋点需要确认</h3><p class="cm-field-help">同一媒体存在 ' + conflicts.length + ' 份历史候选。请核对并选择统一配置，确认保存后所有关联链接使用该配置。</p>';
    html += mediaField('trackingConflict', '使用配置', select('trackingConflict', [['-1', '当前已保存配置']].concat(conflicts.map(function (entry, index) { var candidate = defaultTracking(entry.tracking || entry); return [String(index), '历史候选 ' + (index + 1) + ' · ' + (candidate.provider || '无') + ' · ' + (candidate.pixel || '未填像素 ID')]; })), '-1'));
    html += conflicts.map(function (entry, index) { var candidate = defaultTracking(entry.tracking || entry); return '<p class="cm-field-help">候选 ' + (index + 1) + '：' + esc([candidate.provider, candidate.pixel, candidate.registerEvent, candidate.firstPayEvent, candidate.repeatPayEvent].map(function (value) { return value || '—'; }).join(' / ')) + '</p>'; }).join('');
    html += '<label class="cm-check"><input type="checkbox" name="trackingConfirm" value="yes">确认使用下方配置统一该媒体的历史埋点</label>';
    return html + '</section>';
  }
  function mediaTracking(channel, media, legacyLink) {
    if (!channel.mediaTracking) return defaultTracking(legacyLink && legacyLink.media === media && legacyLink.tracking || channel.media === media && channel.tracking);
    if (api().mediaTrackingFor) return defaultTracking(api().mediaTrackingFor(channel, media));
    return defaultTracking(channel.mediaTracking[media]);
  }
  function trackingSummary(channel, media, legacyLink) {
    var tracking = mediaTracking(channel, media, legacyLink), conflicts = channel.mediaTrackingConflicts && channel.mediaTrackingConflicts[media];
    return conflicts && conflicts.length ? '<span class="cm-error">该媒体有待确认的历史埋点，请在「媒体配置」中处理。</span>' :
      '媒体埋点：' + (tracking.provider && tracking.provider !== '无' ? '使用已保存的 <strong>' + esc(tracking.provider) + '</strong> 配置' : '未配置，可在「媒体配置」中统一设置');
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
    var statusSwitch = '<button type="button" class="cm-status-switch" role="switch" aria-label="启用推广链接 ' + esc(link.linkName) + '" aria-checked="' + (link.status !== 'disabled') + '" data-link-action="toggle" data-link-id="' + esc(link.id) + '"></button>';
    var statusControl = '<div class="cm-status-control">' + statusSwitch + '<span class="cm-badge ' + (disabled ? 'gray' : build.ready ? 'green' : 'orange') + '">' + status + '</span></div>';
    return '<tr><td><strong>' + esc(link.linkName) + '</strong><div class="cm-cell-sub">' + esc(link.id) + '</div></td><td>' + esc(link.media || '—') + '</td><td>' + esc(entryTypes[item.type] || item.type) + '<div class="cm-cell-sub">' + esc(destinations[item.destination] || item.destination) + (item.destination === 'landing' ? ' · ' + esc(item.landing || '未选落地页') : '') + '</div></td><td><div class="cm-link-package-cell">' + (pkg ? iconHtml(pkg) : '') + '<div><strong>' + esc(pkg ? packageName(pkg) : '待选母包') + '</strong><div class="cm-cell-sub">' + esc(item.packageId || '—') + (pkg && pkg.currentVersion ? ' · ' + esc(pkg.currentVersion) : '') + '</div></div></div>' + (!pkg && pending ? '<div class="cm-cell-sub">历史候选：' + esc(pending) + '，请编辑确认一个母包。</div>' : '') + '</td><td><span class="cm-badge ' + build.color + '">' + build.text + '</span>' + (record && record.id ? '<div class="cm-cell-sub">' + esc(record.id) + '</div>' : '') + (build.failed ? '<div class="cm-cell-sub">' + button('retry-build', '重新打包', link.id) + '</div>' : '') + '</td><td>' + statusControl + '</td><td><div class="cm-actions">' + button('edit', '编辑', link.id) + button('copy-url', '复制地址', link.id, '', !deliveryUrl(channel, link, source)) + button('duplicate', '复制新增', link.id) + button('report', '报表', link.id) + button('delete', '删除', link.id) + '</div></td></tr>';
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
  function mediaEditor(channelId, settings) {
    activeList = '';
    var channel = findChannel(channelId), media = settings.media || '', editing = Boolean(media);
    if (!channel) return api().toast('渠道已不存在，请刷新后重试。');
    if (editing && mediaList(channel).indexOf(media) === -1) return api().toast('该媒体已不在此渠道，请刷新后重试。');
    var tracking = editing ? mediaTracking(channel, media) : defaultTracking();
    var conflicts = editing && channel.mediaTrackingConflicts && channel.mediaTrackingConflicts[media] || [];
    var nameInput = input('mediaName', media, editing ? 'readonly title="名称用于已有链接归因"' : 'readonly maxlength="40" placeholder="随媒体类型自动填写"');
    var html = '<div class="cm-media-editor">' + (settings.note ? '<p class="cm-note">' + esc(settings.note) + '</p>' : '') +
      '<div class="cm-form-grid cm-media-profile-fields">' + mediaField('mediaType', '媒体类型 *', mediaTypeSelect(channel, media)) +
      mediaField('mediaName', '媒体名称', nameInput) + '</div>' +
      trackingConflictsHtml(conflicts) + '<section class="cm-media-editor-tracking"><h3>媒体埋点</h3><p class="cm-field-help">无需埋点可选「无」。同一渠道下使用此媒体的链接共用这份配置。</p>' +
      '<div class="cm-form-grid">' + trackingFields(tracking) + '</div></section></div>';
    api().dialog({title: (settings.title || (editing ? '编辑媒体' : '添加媒体')) + ' · ' + channel.name, submitLabel: settings.submitLabel || (editing ? '保存修改' : '保存媒体'), cancelLabel: settings.cancelLabel, secondarySubmitLabel: settings.secondarySubmitLabel,
      html: html, onCancel: settings.onReturn,
      onOpen: function (form) {
        if (!editing) syncMediaName(form);
        function fill(candidate) { trackingKeys.forEach(function (key) { form.elements[key].value = candidate[key] || (key === 'provider' ? '无' : ''); }); syncTrackingFields(form); }
        syncTrackingFields(form);
        form.elements.provider.addEventListener('change', function () { syncTrackingFields(form); });
        var conflictControl = form.elements.trackingConflict;
        if (conflictControl) conflictControl.addEventListener('change', function () {
          var candidate = conflicts[Number(conflictControl.value)];
          fill(candidate ? defaultTracking(candidate.tracking || candidate) : tracking);
        });
      },
      onSubmit: function (form, close, submitter) {
        var next = api().getState(), target = findChannel(channelId, next);
        if (!target) throw new Error('渠道已不存在，当前修改未保存。');
        if (editing && mediaList(target).indexOf(media) === -1) throw new Error('该媒体已不在此渠道，请关闭后刷新。');
        var values = mediaFormValues(form), type = mediaTypeById(values.mediaType);
        if (!type) throw new Error('请选择有效的媒体类型。');
        var name = editing ? media : readMediaName(values, target, type);
        storeTracking(target, name, readTracking(values), values, conflicts);
        target.mediaTypes = Object.assign(Object.create(null), target.mediaTypes || {});
        target.mediaTypes[name] = values.mediaType;
        api().saveState(next);
        if (api().refreshChannelList) api().refreshChannelList();
        close(); api().toast(editing ? '媒体配置已保存' : '媒体已添加');
        if (settings.onSaved) settings.onSaved(name, submitter);
      }});
  }
  function addMedia(channelId, settings) {
    settings = settings || {};
    mediaEditor(channelId, {note: settings.note, onReturn: settings.onReturn,
      onSaved: function (name) {
        if (settings.onAdded) settings.onAdded(name); else openMediaSettings(channelId, name, false, settings.afterAdd || settings);
      }});
  }
  function openMediaSettings(channelId, media, editing, settings) {
    activeList = '';
    settings = settings || {};
    var channel = findChannel(channelId);
    if (!channel) return api().toast('渠道已不存在，请刷新后重试。');
    function back() { openMediaSettings(channelId, media, false, settings); }
    if (editing && media) return mediaEditor(channelId, {media: media, onReturn: back, onSaved: back});
    var choices = mediaList(channel);
    var rows = choices.map(function (name) {
      var tracking = mediaTracking(channel, name), conflict = channel.mediaTrackingConflicts && channel.mediaTrackingConflicts[name];
      var tool = conflict && conflict.length ? '<span class="cm-error">待确认</span>' : esc(tracking.provider === '无' ? '未配置' : tracking.provider);
      return '<tr><td>' + esc(name) + '</td><td>' + esc(mediaTypeFor(channel, name)[1]) + '</td><td>' + tool + '</td><td><button type="button" class="cm-link" data-media-edit="' + esc(name) + '" aria-label="编辑媒体 ' + esc(name) + '">编辑</button></td></tr>';
    }).join('');
    var html = '<div class="cm-media-settings"><div class="cm-toolbar"><button type="button" class="cm-btn primary" data-media-add>＋ 添加媒体</button></div>' +
      (rows ? '<div class="cm-table-wrap"><table class="cm-table" aria-label="渠道媒体"><thead><tr><th>媒体名称</th><th>媒体类型</th><th>埋点工具</th><th>操作</th></tr></thead><tbody>' + rows + '</tbody></table></div>' :
        '<div class="cm-empty">该渠道还没有媒体。</div>') + '</div>';
    api().dialog({title: '媒体配置 · ' + channel.name, readonly: true, html: html,
      cancelLabel: settings.onReturn ? settings.returnLabel || '返回' : '关闭', onCancel: settings.onReturn,
      onOpen: function (form) {
        form.addEventListener('click', function (event) {
          var button = event.target.closest('[data-media-add], [data-media-edit]');
          if (!button) return;
          if (button.hasAttribute('data-media-add')) addMedia(channelId, {onReturn: back, afterAdd: settings});
          else openMediaSettings(channelId, button.dataset.mediaEdit, true, settings);
        });
      }});
  }
  function startSetup(channelId) {
    listOptions = {};
    mediaEditor(channelId, {title: '2 / 3 配置媒体', cancelLabel: '稍后配置', submitLabel: '保存并继续', secondarySubmitLabel: '仅保存媒体',
      onSaved: function (name, submitter) {
        if (!submitter || submitter.value !== 'finish') edit(channelId, null, false, name, {setup: true});
      }});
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
    var saved = existingLink || null, duplicate = !!settings.duplicate, fixedMedia = settings.fixedMedia || '';
    var availableMedia = mediaList(channel), initialMedia = availableMedia.indexOf(settings.media) !== -1 ? settings.media : availableMedia[0];
    var link = saved ? clone(saved) : {linkName: '', media: initialMedia, domain: channel.domain, destination: 'lobby', type: 'link', packageId: '', status: 'enabled', createdAt: new Date().toISOString().slice(0, 10)};
    if (duplicate) { link.legacy = false; saved = null; }
    if (!saved) {
      do { link.linkName = 'entry-' + Date.now().toString(36) + '-' + (++serial); } while ((channel.links || []).some(function (item) { return String(item.linkName).toLowerCase() === link.linkName.toLowerCase(); }));
    }
    var config = effective(channel, link), entryType = config.type, destination = config.destination || 'lobby';
    var pending = pendingSummary(link, source);
    var html = '<div data-link-entry-form>' + (duplicate ? '<p class="cm-note">沿用原链接设置，保存后生成新的链接标识和投放记录。</p>' : '') +
      '<div class="cm-link-editor-main"><div class="cm-link-editor-primary"><section class="cm-link-editor-section"><h3>链接信息</h3><div class="cm-form-grid cm-link-editor-fields">' +
      field('投放媒体 *', fixedMedia ? input('media', fixedMedia, 'readonly aria-label="投放媒体"') : '<select class="cm-input" name="media" aria-label="投放媒体">' + options(availableMedia, link.media) + '</select>', fixedMedia ? '沿用上一步保存的媒体。' : '在「媒体配置」中添加其他媒体。') +
      field('推广域名 *', input('domain', link.domain, 'aria-label="推广域名"')) +
      field('链接标识 *', input('linkName', link.linkName, 'maxlength="60" aria-label="链接标识"'), (saved ? '' : '已自动生成，可修改。') + '支持 2–60 位字母、数字、下划线或短横线。', true) +
      '<div class="cm-link-tracking-inline wide" data-link-tracking-summary>' + trackingSummary(channel, link.media, link) + '</div></div></section></div>' +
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
          root.querySelector('[data-link-tracking-summary]').innerHTML = trackingSummary(channel, value(root, 'media'), link);
          var visible = 0;
          root.querySelectorAll('[data-link-package]').forEach(function (row) { var pkg = findPackage(row.dataset.linkPackage, source), radio = row.querySelector('input'); row.hidden = !matchesType(pkg, entryType); radio.disabled = row.hidden; if (row.hidden) radio.checked = false; else visible++; });
          root.querySelector('[data-link-package-empty]').hidden = visible > 0;
          var pkg = findPackage(value(root, 'packageId'), source), summary = root.querySelector('[data-link-package-summary]');
          summary.hidden = !visible;
          summary.textContent = pkg ? '下载内容：' + (downloadTypes[packageDownloadType(pkg)] || 'APP') + '。' + (buildRequired(pkg, entryType) ? '保存后自动生成带渠道推广码的包。' : '直接使用已选母包。') : '请选择一个母包。';
        }
        sync(); root.addEventListener('change', sync);
      },
      read: function (form, target, next) {
        if (!target) throw new Error('渠道已不存在，请关闭后刷新。');
        next = next || api().getState();
        var values = mediaFormValues(form);
        if (!Object.prototype.hasOwnProperty.call(values, 'status')) values.status = 'disabled';
        if (fixedMedia && (values.media !== fixedMedia || mediaList(target).indexOf(fixedMedia) === -1)) throw new Error('投放媒体须沿用上一步已保存的媒体，请关闭后重新设置。');
        if (mediaList(target).indexOf(values.media) === -1) throw new Error('请选择该渠道已添加的媒体。');
        if (!/^[A-Za-z0-9_-]{2,60}$/.test(values.linkName || '')) throw new Error('请填写有效的广告链接标识。');
        if ((target.links || []).some(function (entry) { return (!saved || entry.id !== saved.id) && entry.linkName.toLowerCase() === values.linkName.toLowerCase(); })) throw new Error('同一渠道的广告链接标识不可重复。');
        if (!/^(?=.{3,253}$)(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$/.test(values.domain || '')) throw new Error('请输入有效域名，不含协议或路径。');
        if (['enabled', 'disabled'].indexOf(values.status) === -1) throw new Error('链接状态无效，请重新选择。');
        var pkg = findPackage(values.packageId, next); if (!availablePackage(pkg) || !matchesType(pkg, entryType)) throw new Error('请选择一个兼容、已发布且当前版本有效的母包。');
        if (duplicate && destination === 'landing' && (!link.landingId || !readLandingCatalog().some(function (item) { return item.id === link.landingId && item.status === 'enabled'; }))) {
          throw new Error('原链接的落地页模板已不可用，无法复制。可直接新增推广链接。');
        }
        var draft = Object.assign({}, link, {id: saved ? saved.id : idFor(next), legacy: saved ? !!saved.legacy : false, linkName: values.linkName, media: values.media, domain: values.domain, destination: destination, type: entryType, packageId: pkg.id, status: values.status, inheritConfig: false});
        draft.config = Object.assign({}, link.config || {}, {packageIds: [pkg.id]});
        if (!saved) { delete draft.download; delete draft.config.download; }
        delete draft.pendingPackageIds;
        if (saved && !(target.links || []).some(function (item) { return item.id === saved.id; })) throw new Error('链接已不存在，请关闭后刷新。');
        return draft;
      }};
  }
  function edit(channelId, linkId, duplicate, media, settings) {
    activeList = '';
    settings = settings || {};
    if (settings.setup) listOptions = {};
    var source = api().getState(), channel = findChannel(channelId, source); if (!channel) return;
    var saved = (channel.links || []).find(function (link) { return link.id === linkId; });
    if (!saved && !mediaList(channel).length) {
      return addMedia(channelId, {note: '该渠道还没有投放媒体。添加后将继续创建推广链接。',
        onReturn: function () { open(channelId, listOptions); }, onAdded: function (name) { edit(channelId, null, false, name, settings); }});
    }
    var entry = entryForm(channel, source, saved, {duplicate: duplicate, media: media, fixedMedia: settings.setup ? media : ''});
    api().dialog({title: (settings.setup ? '3 / 3 新增推广链接' : saved && !duplicate ? '编辑推广链接' : duplicate ? '复制新增推广链接' : '新增推广链接') + ' · ' + channel.name, width: 'wide', html: entry.html, beforeFooterHtml: entry.statusHtml,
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
  window.CMLinks = {init: init, open: open, startSetup: startSetup, openMediaSettings: openMediaSettings, entryForm: entryForm, effective: effective, validateChannel: validateChannel, url: url, deliveryUrl: deliveryUrl};
})();
