(function () {
  'use strict';
  var STORAGE_KEY = 'business.channel-management.v1';
  var TYPE_NAMES = {link: '普通渠道链接', pwa: 'PWA 快捷 APP', trial: '游戏试玩链接', channel: '独立渠道包', native: '原生马甲包', download: '下载站'};
  var state, currentView = 'channels', page = 1, pageSize = 10, selected = new Set(), modalOptions, modalOrigin, toastTimer;
  var filters = {}, fieldSerial = 0, silentFilterReset = false, viewContexts = {}, currentContext = {};
  var VIEW_PAGES = {channels: '新渠道管理.html', packages: '新渠道管理.html', updates: '新渠道管理.html', spend: '广告消耗数据.html', daily: '投放数据报表.html', roi: '投放数据报表.html', promotion: '渠道报表.html', conversion: '渠道报表.html', retention: '渠道报表.html', detail: '渠道报表明细.html'};
  var PAGE_VIEWS = {channels: ['channels', 'packages', 'updates'], spend: ['spend'], placement: ['daily', 'roi'], reports: ['promotion', 'conversion', 'retention'], detail: ['detail']};
  var QUERY_KEYS = ['start', 'end', 'channel', 'media', 'link', 'currency', 'package', 'version', 'period', 'source', 'scene', 'promotionMetrics', 'classify', 'breakdown', 'metrics', 'category', 'group', 'returnView', 'returnUrl', 'entry'];
  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function esc(value) { return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }
  function seedVersion(version, build, url, date, status) { return {version: version, build: build, url: url, fileName: '', size: '', status: status || 'published', createdAt: date, publishedAt: status === 'draft' ? '' : date}; }
  function defaultDownload() { return {show: true, popup: true, types: ['pwa', 'native'], force: 'none', days: 0, deposits: 0, withdrawals: 0, inGame: false, reward: false}; }
  function defaultTracking(media) { return {provider: media === 'Facebook' ? 'Meta Pixel' : media === 'TikTok' ? 'TikTok Pixel' : media === 'Google' ? 'Google Tag' : '无', pixel: '', registerEvent: 'registration', firstPayEvent: 'first_deposit', repeatPayEvent: 'repeat_deposit'}; }
  function makeSeed() {
    var specs = [
      ['CH1001', 'AAAA', 'Facebook 印度主渠道', 'Facebook', 'link', ['PK1001', 'PK1002'], ['pwa', 'native'], 'homepageads'],
      ['CH1002', 'CCCC', 'TikTok 短视频渠道', 'TikTok', 'channel', ['PK1003', 'PK1002'], ['pwa', 'native'], 'feed-video-01'],
      ['CH1003', 'DDDD', 'Google 品牌搜索', 'Google', 'native', ['PK1001'], ['native'], 'search-brand-03'],
      ['CH1004', 'PWA01', 'PWA 自然推广', '自然流量', 'pwa', ['PK1002'], ['pwa'], 'pwa-home'],
      ['CH1005', 'APK01', 'Facebook 游戏试玩', 'Facebook', 'trial', ['PK1004'], ['fast'], 'trial-video-02'],
      ['CH1006', 'WEB01', 'TikTok 下载站推广', 'TikTok', 'download', ['PK1004', 'PK1002'], ['pwa', 'fast'], 'download-site-01']
    ];
    var channels = specs.map(function (s, index) {
      var download = defaultDownload(); download.types = s[6]; download.popup = index !== 3; download.days = index === 1 ? 2 : 0;
      return {id: s[0], code: s[1], name: s[2], media: s[3], type: s[4], status: index === 5 ? 'disabled' : 'enabled', createdAt: '2026-11-0' + (index + 1), domain: 'm.play-demo.com', landing: '仿应用商店落地页', destination: index === 4 ? 'trial' : index === 5 ? 'download' : 'lobby', linkName: s[7], packageIds: s[5], download: download, tracking: Object.assign(defaultTracking(s[3]), {pixel: ['129830401112233', 'TT-8A72F9', 'G-102938', '', '129830401114455', 'TT-9B83G0'][index]}), restrictions: {phone: 'follow', email: 'follow', region: false, countries: '', masked: false}, agent: '', memberTag: '', remark: ''};
    });
    channels.forEach(function (c, index) {
      var primary = {id: 'LK-' + c.id + '-MAIN', legacy: true, linkName: c.linkName, media: c.media, type: c.type, packageId: c.packageIds[0], domain: c.domain, destination: c.destination, landing: c.landing, tracking: clone(c.tracking), status: 'enabled', createdAt: c.createdAt};
      c.links = [primary];
      if (index === 0) {
        c.links.push(Object.assign(clone(primary), {legacy: false, id: 'LK-CH1001-RET', linkName: 'retarget-pwa', type: 'pwa', packageId: 'PK1002'}));
        c.links.push(Object.assign(clone(primary), {legacy: false, id: 'LK-CH1001-TT', linkName: 'creator-feed', media: 'TikTok', tracking: defaultTracking('TikTok'), status: 'disabled'}));
      }
    });
    return {schemaVersion: 1, channels: channels, packages: [
      {id: 'PK1001', name: 'Android 原生通用包', type: 'native', platform: 'Android', status: 'published', currentVersion: '2.4.0', updatedAt: '2026-11-01', versions: [seedVersion('2.4.0', '20400', 'https://download.play-demo.com/android/2.4.0.apk', '2026-11-01'), seedVersion('2.3.0', '20300', 'https://download.play-demo.com/android/2.3.0.apk', '2026-10-20')]},
      {id: 'PK1002', name: 'PWA 快捷入口', type: 'pwa', platform: 'PWA', status: 'published', currentVersion: '1.8.0', updatedAt: '2026-11-01', versions: [seedVersion('1.8.0', '10800', 'https://pwa.play-demo.com/', '2026-11-01'), seedVersion('1.7.0', '10700', 'https://pwa.play-demo.com/v1.7/', '2026-10-18')]},
      {id: 'PK1003', name: 'Android 视频推广母包', type: 'native', platform: 'Android', status: 'published', currentVersion: '2.4.1', updatedAt: '2026-11-08', versions: [seedVersion('2.4.1', '20401', 'https://download.play-demo.com/tiktok/2.4.1.apk', '2026-11-08'), seedVersion('2.4.0', '20400', 'https://download.play-demo.com/tiktok/2.4.0.apk', '2026-11-01')]},
      {id: 'PK1004', name: 'Android 极速包', type: 'fast', platform: 'Android', status: 'published', currentVersion: '1.3.0', updatedAt: '2026-11-05', versions: [seedVersion('1.3.0', '10300', 'https://download.play-demo.com/fast/1.3.0.apk', '2026-11-05')]},
      {id: 'PK1005', name: 'iOS 原生包', type: 'native', platform: 'iOS', status: 'draft', currentVersion: '', updatedAt: '2026-11-11', versions: [seedVersion('1.0.0', '10000', 'https://download.play-demo.com/ios/1.0.0.ipa', '2026-11-11', 'draft')]}
    ], spend: [
      {id: 'SP1001', date: '2026-11-02', channelId: 'CH1001', media: 'Facebook', currency: 'INR', amount: 3800, note: '首轮广告投放'},
      {id: 'SP1002', date: '2026-11-06', channelId: 'CH1001', media: 'Facebook', currency: 'INR', amount: 4200, note: '视频素材投放'},
      {id: 'SP1003', date: '2026-11-04', channelId: 'CH1002', media: 'TikTok', currency: 'INR', amount: 6500, note: '信息流广告'},
      {id: 'SP1004', date: '2026-11-05', channelId: 'CH1003', media: 'Google', currency: 'USD', amount: 160, note: '品牌词投放'},
      {id: 'SP1005', date: '2026-11-07', channelId: 'CH1005', media: 'Facebook', currency: 'INR', amount: 2600, note: '试玩素材投放'}
    ], global: {domain: 'm.play-demo.com', show: true, popup: true, phone: 'follow', email: 'follow', maskLinks: false, rechargeApp: false, rechargeCount: 3}};
  }
  function packageDownloadType(pkg) {
    return pkg && (pkg.type === 'pwa' || pkg.platform === 'PWA') ? 'pwa' : pkg && pkg.type === 'fast' ? 'fast' : 'native';
  }
  function packageBuildRequired(pkg) {
    return Boolean(pkg && pkg.platform === 'Android' && packageDownloadType(pkg) !== 'pwa');
  }
  function mediaTrackingFor(channel, media) {
    var configs = channel.mediaTracking || {};
    return Object.prototype.hasOwnProperty.call(configs, media) ? clone(configs[media]) : defaultTracking('');
  }
  function migrateMediaTracking(c) {
    var configs = Object.assign(Object.create(null), c.mediaTracking || {});
    var conflicts = Object.assign(Object.create(null), c.mediaTrackingConflicts || {});
    c.mediaList.forEach(function (media) {
      if (Object.prototype.hasOwnProperty.call(configs, media)) return;
      var candidates = [];
      function add(source) {
        if (!source) return;
        var value = defaultTracking('');
        Object.keys(value).forEach(function (k) { if (source[k] != null) value[k] = String(source[k]).trim(); });
        // Legacy default tools without a pixel were never an active tracking configuration.
        if (!value.pixel || value.provider === '无') value = defaultTracking('');
        if (!candidates.some(function (item) { return JSON.stringify(item) === JSON.stringify(value); })) candidates.push(value);
      }
      c.links.filter(function (l) { return l.media === media; }).forEach(function (l) { add(l.tracking || (media === c.media && c.tracking)); });
      if (!candidates.length && c.media === media) add(c.tracking);
      configs[media] = candidates.length === 1 ? candidates[0] : defaultTracking('');
      if (candidates.length > 1) conflicts[media] = candidates;
    });
    c.mediaTracking = configs; c.mediaTrackingConflicts = conflicts;
    c.links.forEach(function (l) { delete l.tracking; });
    delete c.tracking;
  }
  function normalizeState(next) {
    var migrating = next.channelModel !== 2, now = Date.now();
    var old = next.channelPackages || [], active = [], retained = new Set();
    next.channelPackageHistory = next.channelPackageHistory || [];
    next.buildSequence = next.buildSequence || 0;
    delete next.global.currency;
    delete next.global.language;
    next.channels.forEach(function (c) {
      delete c.currency; delete c.language;
      if (!Array.isArray(c.links)) c.links = c.linkName ? [{id: 'LK-' + c.id + '-MAIN', legacy: true, linkName: c.linkName, media: c.media, domain: c.domain, landing: c.landing, destination: c.destination, tracking: clone(c.tracking || defaultTracking(c.media)), status: 'enabled', inheritConfig: true, createdAt: c.createdAt}] : [];
      c.mediaList = Array.from(new Set((c.mediaList || (c.media ? [c.media] : [])).concat(c.links.map(function (l) { return l.media; })).filter(Boolean)));
      migrateMediaTracking(c);
      c.links.forEach(function (link) {
        link.type = link.type || c.type || 'link';
        var config = link.config || {}, ids = link.inheritConfig === false ? config.packageIds || [] : c.packageIds || [];
        if (!link.packageId && migrating) {
          var matches = Array.from(new Set(ids));
          if (matches.length === 1) link.packageId = matches[0];
          else { link.pendingPackageIds = matches; link.status = 'disabled'; }
        }
        var pkg = next.packages.find(function (p) { return p.id === link.packageId; });
        if (!pkg) { link.status = 'disabled'; link.packageId = ''; }
        else delete link.pendingPackageIds;
        var dl = Object.assign(defaultDownload(), clone((link.inheritConfig === false && config.download) || c.download || {}));
        dl.types = pkg && dl.show ? [packageDownloadType(pkg)] : [];
        link.config = Object.assign({}, config, {download: dl, packageIds: pkg ? [pkg.id] : []});
        link.inheritConfig = false;
        if (!pkg) return;
        var dynamic = packageBuildRequired(pkg, link.type);
        var record = old.find(function (r) { return r.channelId === c.id && r.linkId === link.id && r.packageId === pkg.id && r.version === pkg.currentVersion && r.channelCode === c.code; });
        if (!record) {
          record = {id: 'CP-' + (++next.buildSequence), channelId: c.id, channelCode: c.code, linkId: link.id, packageId: pkg.id, version: pkg.currentVersion, dynamic: dynamic, status: dynamic && !migrating ? 'packing' : 'ready'};
          if (record.status === 'packing') record.finishAt = now + 1500;
        } else { retained.add(record); }
        active.push(record);
      });
      // Derived compatibility fields for existing spend/report selectors; links remain authoritative.
      c.packageIds = Array.from(new Set(c.links.map(function (l) { return l.packageId; }).filter(Boolean)));
    });
    old.forEach(function (r) { if (!retained.has(r)) next.channelPackageHistory.push(Object.assign({}, r, {retiredAt: now})); });
    next.channelPackages = active;
    next.channelModel = 2;
    return next;
  }
  function linkBuild(channelId, linkId) {
    return (state.channelPackages || []).find(function (r) { return r.channelId === channelId && r.linkId === linkId; });
  }
  var buildTimer;
  function scheduleBuilds() {
    window.clearTimeout(buildTimer);
    var pending = state.channelPackages.filter(function (r) { return r.status === 'packing'; });
    if (!pending.length) return;
    var soon = Math.min.apply(null, pending.map(function (r) { return r.finishAt || 0; }));
    buildTimer = window.setTimeout(function () {
      // A second open report or channel tab may already have changed the binding.
      var next, baseline;
      try {
        var stored = localStorage.getItem(STORAGE_KEY);
        if (!stored) return;
        baseline = normalizeState(JSON.parse(stored)); next = clone(baseline);
      } catch (error) { toast('无法读取打包记录，请刷新后重试。'); return; }
      next.channelPackages.forEach(function (r) {
        if (r.status !== 'packing' || r.finishAt > Date.now()) return;
        var p = next.packages.find(function (pkg) { return pkg.id === r.packageId; });
        r.status = p && validPackage(p) ? 'ready' : 'failed';
        delete r.finishAt;
      });
      try { saveState(next, baseline); } catch (e) { toast(e.message); return; }
      if (document.dispatchEvent) document.dispatchEvent(new Event('cm-build-updated'));
    }, Math.max(0, soon - Date.now()) + 20);
  }
  function retryLinkBuild(channelId, linkId) {
    var next = clone(state), record = next.channelPackages.find(function (r) { return r.channelId === channelId && r.linkId === linkId; });
    if (!record || record.status !== 'failed') return;
    record.status = 'packing'; record.finishAt = Date.now() + 1500; saveState(next);
  }
  function loadState() {
    try { var raw = localStorage.getItem(STORAGE_KEY); if (raw) { var parsed = JSON.parse(raw); if (parsed.schemaVersion === 1 && Array.isArray(parsed.channels) && Array.isArray(parsed.packages) && Array.isArray(parsed.spend) && parsed.global) return normalizeState(parsed); } }
    catch (error) { window.setTimeout(function () { toast('无法读取本机保存的数据，当前使用初始演示数据。'); }, 100); }
    return normalizeState(makeSeed());
  }
  var modalBaseline = null;
  function saveState(next, baseOverride) {
    var base = baseOverride || state, merged = clone(next), raw;
    try { raw = localStorage.getItem(STORAGE_KEY); } catch (error) { throw new Error('无法读取当前数据，未保存修改。'); }
    if (raw && base) {
      var latest = normalizeState(JSON.parse(raw));
      merged = clone(latest);
      Object.keys(next).forEach(function (key) {
        var before = JSON.stringify(base[key]), mine = JSON.stringify(next[key]), theirs = JSON.stringify(latest[key]);
        if (mine === before) return;
        if (!baseOverride && modalBaseline && JSON.stringify(modalBaseline[key]) !== theirs && mine !== theirs) throw new Error('打开表单后这组资料已更新。当前输入仍保留；请核对后关闭并刷新，再提交修改。');
        if (theirs !== before && mine !== theirs) throw new Error('其他页面已更新同一组资料。当前输入仍保留；请核对后关闭并刷新，再提交修改。');
        merged[key] = clone(next[key]);
      });
    }
    var serialized = JSON.stringify(normalizeState(merged));
    try { localStorage.setItem(STORAGE_KEY, serialized); } catch (error) { throw new Error('保存失败，请检查浏览器存储权限；当前输入已保留。'); }
    state = JSON.parse(serialized);
    scheduleBuilds();
  }
  function toast(message) { var box = document.getElementById('cm-toast'); if (!box) return; box.textContent = message; box.hidden = false; window.clearTimeout(toastTimer); toastTimer = window.setTimeout(function () { box.hidden = true; }, 3400); }
  function modalError(message) { var box = document.getElementById('cm-form-status'); box.textContent = message; }
  function closeModal() { document.getElementById('cm-modal').hidden = true; document.getElementById('cm-app').inert = false; document.body.style.overflow = ''; modalOptions = null; modalBaseline = null; if (modalOrigin && document.contains(modalOrigin)) modalOrigin.focus(); }
  function cancelModal() {
    var after = modalOptions && modalOptions.onCancel;
    closeModal();
    if (after) after();
  }
  function dialog(options) {
    modalBaseline = state;
    return showDialog(options);
  }
  function showDialog(options) {
    var layer = document.getElementById('cm-modal'), previous = document.getElementById('cm-modal-form');
    var form = document.createElement('form'); form.id = 'cm-modal-form';
    form.innerHTML = '<div id="cm-modal-content" class="cm-dialog-body"></div><footer class="cm-dialog-footer"><span id="cm-form-status" class="cm-form-status cm-error" role="alert"></span><button class="cm-btn" type="button" data-cm-close>' + esc(options.cancelLabel || (options.readonly ? '关闭' : '取消')) + '</button><button class="cm-btn primary" type="submit" id="cm-modal-submit">保存</button></footer>';
    previous.replaceWith(form);
    modalOrigin = layer.hidden ? document.activeElement : modalOrigin;
    modalOptions = options;
    document.getElementById('cm-modal-title').textContent = options.title;
    document.getElementById('cm-modal-content').innerHTML = options.html;
    document.getElementById('cm-form-status').textContent = '';
    layer.querySelector('.cm-dialog').classList.toggle('is-wide', options.width === 'wide');
    var submit = document.getElementById('cm-modal-submit'); submit.textContent = options.submitLabel || '保存'; submit.hidden = options.readonly === true;
    layer.querySelector('[data-cm-close]').title = options.readonly ? '关闭' : '关闭并放弃未保存内容';
    form.noValidate = true;
    form.addEventListener('submit', function (event) { event.preventDefault(); var active = modalOptions; if (!active || !active.onSubmit) return; modalError(''); try { active.onSubmit(form, closeModal); } catch (error) { modalError(error.message || '保存失败，请检查填写内容。'); } });
    layer.hidden = false; document.getElementById('cm-app').inert = true; document.body.style.overflow = 'hidden';
    if (options.onOpen) options.onOpen(form);
    window.setTimeout(function () { if (!layer.hidden) { var first = form.querySelector('.cm-dialog-body input:not([type=checkbox]):not([type=radio]):not([disabled]),.cm-dialog-body select:not([disabled]),.cm-dialog-body button') || layer.querySelector('[data-cm-close]'); if (first) first.focus(); } }, 0);
    return form;
  }
  function csvDownload(filename, rows) {
    var csv = '\uFEFF' + rows.map(function (row) { return row.map(function (v) { var s = String(v == null ? '' : v); if (typeof v !== 'number' && /^[\s]*[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
    var url = URL.createObjectURL(new Blob([csv], {type: 'text/csv;charset=utf-8'}));
    var a = document.createElement('a'); a.href = url; a.download = filename; a.style.display = 'none'; document.body.appendChild(a); a.click(); a.remove(); window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }
  function copy(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text).then(function () { toast('已复制'); return true; }).catch(function () { return fallbackCopy(text); });
    return Promise.resolve(fallbackCopy(text));
  }
  function fallbackCopy(text) { var area = document.createElement('textarea'); area.value = text; area.style.position = 'fixed'; area.style.opacity = '0'; document.body.appendChild(area); area.select(); var ok = false; try { ok = document.execCommand('copy'); } catch (error) { ok = false; } area.remove(); toast(ok ? '已复制' : '复制未成功，请在详情中选中链接手动复制。'); return ok; }
  function queryValues(form) { var values = {}; new FormData(form).forEach(function (v, k) { values[k] = String(v).trim(); }); return values; }
  function options(values, value) { return values.map(function (item) { var pair = Array.isArray(item) ? item : [item, item]; return '<option value="' + esc(pair[0]) + '"' + (String(pair[0]) === String(value) ? ' selected' : '') + '>' + esc(pair[1]) + '</option>'; }).join(''); }
  function input(name, value, extra) { return '<input class="cm-input" name="' + esc(name) + '" value="' + esc(value) + '" ' + (extra || '') + '>'; }
  function select(name, values, value, extra) { return '<select class="cm-input" name="' + name + '" ' + (extra || '') + '>' + options(values, value) + '</select>'; }
  function field(label, control, help, wide) {
    var id = 'cm-field-' + (++fieldSerial), hasControl = /^<(input|select|textarea)\b/.test(control);
    if (hasControl) control = control.replace(/^<(input|select|textarea)\b/, '<$1 id="' + id + '"');
    return '<div class="cm-field' + (wide ? ' wide' : '') + '">' + (hasControl ? '<label for="' + id + '">' + label + '</label>' : '<span>' + label + '</span>') + control + (help ? '<small class="cm-field-help">' + help + '</small>' : '') + '</div>';
  }
  function check(name, value, label, checked) { return '<label class="cm-check"><input type="checkbox" name="' + name + '" value="' + esc(value) + '"' + (checked ? ' checked' : '') + '><span>' + label + '</span></label>'; }
  function radios(name, items, value) { return '<div class="cm-option-list">' + items.map(function (p) { return '<label class="cm-radio"><input type="radio" name="' + name + '" value="' + p[0] + '"' + (value === p[0] ? ' checked' : '') + '><span>' + p[1] + '</span></label>'; }).join('') + '</div>'; }
  function channelById(id) { return state.channels.find(function (c) { return c.id === id; }); }
  function validPackage(pkg) { return pkg && pkg.status === 'published' && (pkg.versions || []).some(function (v) { return v.version === pkg.currentVersion && v.status === 'published'; }); }
  function checkDownload(channel, packageList) {
    return window.CMLinks ? window.CMLinks.validateChannel(channel, {channels: state.channels, packages: packageList}) : '';
  }
  function filteringLinks() { return Boolean(filters.media || filters.type || filters.show || filters.popup); }
  function matchingLinks(c) {
    if (!filteringLinks()) return c.links;
    return c.links.filter(function (l) {
      var d = l.config.download;
      return (!filters.media || l.media === filters.media) && (!filters.type || l.type === filters.type) && (!filters.show || (filters.show === 'yes') === d.show) && (!filters.popup || (filters.popup === 'yes') === d.popup);
    });
  }
  function filteredChannels() {
    return state.channels.filter(function (c) {
      var mediaOnly = filters.media && !(filters.type || filters.show || filters.popup);
      return (!filters.keyword || (c.name + ' ' + c.id + ' ' + c.code).toLowerCase().includes(filters.keyword.toLowerCase())) &&
        (!filters.status || filters.status === c.status) && (!filters.start || c.createdAt >= filters.start) && (!filters.end || c.createdAt <= filters.end) &&
        (!filteringLinks() || (mediaOnly && c.mediaList.includes(filters.media)) || matchingLinks(c).length > 0);
    });
  }
  function rowButton(action, label, id) { return '<button type="button" class="cm-link" data-cm-action="' + action + '" data-id="' + esc(id) + '">' + label + '</button>'; }
  function renderChannels() {
    var mediaField = document.getElementById('cm-channel-filter').elements.media;
    if (mediaField) {
      var mediaValue = mediaField.value || '', mediaOptions = Array.from(new Set(['Facebook','TikTok','Google','自然流量'].concat(state.channels.reduce(function (all,c) { return all.concat(c.mediaList || []); }, []))));
      mediaField.innerHTML = options([['','全部媒体']].concat(mediaOptions), mediaValue);
    }
    var list = filteredChannels(); page = Math.max(1, Math.min(page, Math.ceil(list.length / pageSize) || 1));
    var visible = list.slice((page - 1) * pageSize, page * pageSize);
    document.getElementById('cm-channel-rows').innerHTML = visible.length ? visible.map(function (c) {
      var links = matchingLinks(c), count = links.length, primary = links.find(function (l) { return l.legacy; }) || links[0];
      var pkg = primary && state.packages.find(function (p) { return p.id === primary.packageId; }), dl = primary && primary.config.download;
      var dest = {lobby:'游戏大厅',register:'注册页',activity:'活动页',trial:'试玩页',download:'下载站',landing:'落地中转页'};
      function sub(value) { return '<div class="cm-cell-sub">' + esc(value) + '</div>'; }
      var entry = primary ? esc((TYPE_NAMES[primary.type] || primary.type) + ' · ' + (dest[primary.destination] || primary.destination)) + sub(primary.linkName + (filteringLinks() ? ' · 匹配 ' : ' · 共 ') + count + ' 条链接') : '暂无相关链接';
      var usage = primary ? esc(pkg ? pkg.name : '待选择母包') + sub((dl.show ? '展示下载' : '隐藏下载') + ' / ' + (dl.popup ? '开启提醒' : '关闭提醒')) : '—';
      return '<tr><td><input class="cm-check" type="checkbox" data-cm-select="' + esc(c.id) + '" aria-label="选择' + esc(c.name) + '"' + (selected.has(c.id) ? ' checked' : '') + '></td><td><div class="cm-cell-title">' + rowButton('detail', esc(c.name), c.id) + '</div>' + sub(c.code + ' · ' + c.id) + '</td><td>' + esc(c.agent || '未绑定代理') + sub([c.memberLevel || '默认会员层级', c.memberTag].filter(Boolean).join(' · ')) + '</td><td>' + (c.mediaList.map(esc).join('、') || '—') + '</td><td>' + entry + '</td><td>' + usage + '</td><td><span class="cm-badge ' + (c.status === 'enabled' ? 'green' : 'gray') + '">' + (c.status === 'enabled' ? '启用' : '停用') + '</span></td><td>' + esc(c.createdAt) + '</td><td class="cm-sticky-action"><div class="cm-actions">' + rowButton('links', '推广链接', c.id) + rowButton('media-settings', '媒体配置', c.id) + '<details class="cm-channel-more"><summary>更多</summary><div>' + rowButton('edit', '编辑资料', c.id) + rowButton('report', '渠道报表', c.id) + rowButton('toggle', c.status === 'enabled' ? '停用渠道' : '启用渠道', c.id) + '</div></details>' + '</div></td></tr>';
    }).join('') : '<tr><td colspan="9"><div class="cm-empty">没有符合条件的渠道。</div></td></tr>';
    document.getElementById('cm-channel-footer').innerHTML = '<span class="cm-muted">共 ' + list.length + ' 个渠道</span><div class="cm-pagination"><label>每页 <select class="cm-input" id="cm-page-size">' + options([10, 20, 50], pageSize) + '</select> 条</label><button type="button" class="cm-btn small" data-cm-action="prev"' + (page <= 1 ? ' disabled' : '') + '>上一页</button><span>' + page + ' / ' + Math.max(1, Math.ceil(list.length / pageSize)) + '</span><button type="button" class="cm-btn small" data-cm-action="next"' + (page * pageSize >= list.length ? ' disabled' : '') + '>下一页</button></div>';
    document.querySelectorAll('#cm-channel-rows .cm-cell-title, #cm-channel-rows .cm-cell-sub').forEach(function (node) { node.title = node.textContent; });
    var all = document.getElementById('cm-select-all'); all.checked = visible.length > 0 && visible.every(function (c) { return selected.has(c.id); }); all.indeterminate = visible.some(function (c) { return selected.has(c.id); }) && !all.checked;
    document.getElementById('cm-batch-bar').hidden = selected.size === 0;
    document.getElementById('cm-selected-count').textContent = '已选择 ' + selected.size + ' 个渠道';
  }
  function newChannel() {
    var g = state.global;
    return {id: '', code: '', name: '', media: '', mediaList: [], links: [], type: 'link', status: 'enabled', createdAt: new Date().toLocaleDateString('sv-SE'), domain: g.domain, landing: '', destination: 'lobby', linkName: '', packageIds: [], download: Object.assign(defaultDownload(), {show: g.show, popup: g.popup, deposits: g.rechargeApp ? g.rechargeCount : 0}), tracking: defaultTracking(''), restrictions: {phone: g.phone, email: g.email, region: false, countries: '', masked: g.maskLinks}, agent: '', memberTag: '', remark: ''};
  }
  function allocateChannelIdentity(next) {
    var id, code, sequence = next.channelSequence || 0;
    do {
      sequence++;
      id = 'CH-' + sequence;
      code = 'QD' + String(sequence).padStart(6, '0');
    } while (next.channels.some(function (c) { return c.id === id || String(c.code).toUpperCase() === code; }));
    next.channelSequence = sequence;
    return {id:id, code:code};
  }
  function editor(id, onReturn) {
    var saved = id ? channelById(id) : null, draft = saved || newChannel(), limits = draft.restrictions;
    var entry = saved ? null : window.CMLinks.entryForm(draft, state, null, {channelEditor:true});
    var html = '<div class="cm-channel-editor"><section class="cm-channel-section"><h3>渠道资料</h3><div class="cm-form-grid">' +
      field('渠道名称 *', input('name', draft.name, 'maxlength="60"')) + field('渠道推广码', '<output>' + (saved ? esc(saved.code) : '创建时由系统生成') + '</output>') +
      field('状态', select('status', [['enabled','启用'],['disabled','停用']], draft.status)) + field('代理账号', input('agent', draft.agent, 'maxlength="40"')) +
      field('绑定会员层级', input('memberLevel', draft.memberLevel, 'maxlength="40" placeholder="默认层级"')) + field('绑定会员标签', input('memberTag', draft.memberTag, 'maxlength="40"')) + field('备注', input('remark', draft.remark, 'maxlength="200"')) +
      '</div></section><details class="cm-channel-rules"><summary>渠道规则 · 验证与投放限制</summary><div class="cm-form-grid">' +
      field('手机号验证', select('phone', [['follow','跟随站点'],['required','强制验证']], limits.phone)) +
      field('邮箱验证', select('email', [['follow','跟随站点'],['required','强制验证']], limits.email)) +
      field('投放地区限制', radios('region', [['no','关闭'],['yes','开启']], limits.region ? 'yes' : 'no')) +
      field('允许投放国家 / 地区', input('countries', limits.countries, 'maxlength="100" placeholder="IN, US"')) +
      field('链接展示', check('masked', 'yes', '复制时使用短链接', limits.masked)) + '</div></details>' +
      (entry ? '<section class="cm-channel-section"><div class="cm-channel-entry-head"><h3>首条推广链接</h3>' + radios('configureEntry', [['yes','现在配置'],['no','稍后配置']], 'yes') + '</div>' +
      '<div data-channel-entry-area class="cm-channel-entry-box">' + entry.html + '</div></section>' : '') + '</div>';
    dialog({title: saved ? '编辑渠道资料 · ' + saved.name : '新增渠道', width: saved ? 'normal' : 'wide', html: html, submitLabel: saved ? '保存资料' : '创建渠道', onCancel: onReturn, onOpen: function (form) {
      function region() { form.elements.countries.closest('.cm-field').hidden = form.elements.region.value !== 'yes'; }
      region();
      if (entry) entry.mount(form);
      form.addEventListener('change', function (event) {
        if (event.target.name === 'region') region();
        if (entry && event.target.name === 'configureEntry') form.querySelector('[data-channel-entry-area]').hidden = event.target.value !== 'yes';
      });
    }, onSubmit: function (form, close) {
      var v = queryValues(form), next = clone(state);
      if (!v.name || v.name.length > 60) throw new Error('请填写 1–60 字的渠道名称。');
      if (v.region === 'yes' && !/^[A-Za-z]{2}(?:\s*,\s*[A-Za-z]{2})*$/.test(v.countries || '')) throw new Error('请用英文逗号分隔两位国家代码，例如 IN, US。');
      var channel = saved ? next.channels.find(function (c) { return c.id === id; }) : newChannel();
      if (!saved) Object.assign(channel, allocateChannelIdentity(next));
      Object.assign(channel, {name: v.name, status: v.status, agent: v.agent, remark: v.remark, memberLevel: v.memberLevel || '', memberTag: v.memberTag,
        restrictions: {phone: v.phone, email: v.email, region: v.region === 'yes', countries: (v.countries || '').toUpperCase(), masked: v.masked === 'yes'}});
      if (entry && v.configureEntry === 'yes') {
        var edited = entry.read(form, channel, next);
        channel.links.push(edited);
        channel.mediaList = Array.from(new Set(channel.mediaList.concat(edited.media)));
      }
      if (saved && saved.status !== 'enabled' && v.status === 'enabled') {
        var problem = checkDownload(channel, next.packages); if (problem) throw new Error(problem);
      }
      if (!saved) next.channels.unshift(channel);
      saveState(next); close(); if (!saved) page = 1; renderChannels();
      if (onReturn) onReturn();
      toast(saved ? '渠道资料已保存' : '渠道已创建 · 推广码 ' + channel.code);
    }});
  }
  function channelDetail(id) {
    var c = channelById(id); if (!c) return;
    var r = c.restrictions || {};
    var rows = [['渠道推广码', c.code], ['渠道 ID',c.id], ['渠道状态', c.status === 'enabled' ? '启用' : '停用'], ['创建时间',c.createdAt], ['投放媒体',c.mediaList.join('、')], ['绑定代理',c.agent || '未绑定'], ['绑定会员层级',c.memberLevel || '默认层级'], ['会员标签',c.memberTag], ['手机号 / 邮箱验证', [r.phone, r.email].map(function (v) { return v === 'required' ? '强制验证' : '跟随站点'; }).join(' / ')], ['允许投放地区',r.region ? r.countries : '不限'], ['备注',c.remark]];
    var linkRows = c.links.map(function (l) {
      var pkg = state.packages.find(function (p) { return p.id === l.packageId; }), dl = l.config.download;
      return '<tr>' + [l.linkName, l.media, TYPE_NAMES[l.type], pkg ? pkg.name : '待选择', (dl.show ? '展示' : '隐藏') + ' / ' + (dl.popup ? '开启提醒' : '关闭提醒'), (c.mediaTrackingConflicts[l.media] || []).length ? '历史配置待确认' : mediaTrackingFor(c,l.media).provider].map(function (v) { return '<td>' + esc(v) + '</td>'; }).join('') + '</tr>';
    }).join('');
    var back = function () { channelDetail(id); }, nav = {onReturn:back,returnLabel:'返回渠道详情'};
    dialog({title:'渠道详情 · ' + c.name,width:'wide',readonly:true,html:'<div class="cm-channel-editor"><section class="cm-channel-section"><div class="cm-channel-entry-head"><h3>渠道资料</h3><button type="button" class="cm-btn" data-detail-edit>编辑资料</button></div><div class="cm-form-grid">' + rows.map(function (row) { return field(row[0],'<output>' + esc(row[1] || '—') + '</output>'); }).join('') + '</div></section><section class="cm-channel-section"><div class="cm-channel-entry-head"><h3>推广链接（' + c.links.length + '）</h3><button type="button" class="cm-btn" data-manage-entries>管理推广链接</button><button type="button" class="cm-btn" data-channel-media>媒体配置</button></div><div class="cm-table-wrap"><table class="cm-table"><thead><tr><th>链接标识</th><th>媒体</th><th>推广类型</th><th>使用母包</th><th>下载入口 / 提醒</th><th>埋点工具</th></tr></thead><tbody>' + (linkRows || '<tr><td colspan="6">暂无推广链接</td></tr>') + '</tbody></table></div></section></div>', onOpen:function (form) { form.querySelector('[data-detail-edit]').addEventListener('click',function () { editor(id,back); }); form.querySelector('[data-channel-media]').addEventListener('click',function () { window.CMLinks.openMediaSettings(id,filters.media,false,nav); }); form.querySelector('[data-manage-entries]').addEventListener('click',function () { window.CMLinks.open(id,Object.assign({media:filters.media},nav)); }); }});
  }
  function confirmStatus(ids, enabled) {
    var items = state.channels.filter(function (c) { return ids.includes(c.id); });
    if (!items.length) return toast('请先选择渠道。');
    dialog({title: (enabled ? '启用' : '停用') + '渠道', html: '<p>确定' + (enabled ? '启用' : '停用') + '以下 ' + items.length + ' 个渠道？</p><p>' + items.map(function (c) { return esc(c.name); }).join('、') + '</p><p class="cm-note">' + (enabled ? '启用后按已保存的推广及下载配置承接新流量。' : '停用影响后续推广入口，保留包版本、会员来源和全部历史统计。') + '</p>', submitLabel: enabled ? '确认启用' : '确认停用', onSubmit: function (form, close) { var next = clone(state); for (var i = 0; i < next.channels.length; i++) if (ids.includes(next.channels[i].id)) { next.channels[i].status = enabled ? 'enabled' : 'disabled'; if (enabled) { var problem = checkDownload(next.channels[i], next.packages); if (problem) throw new Error(next.channels[i].name + '：' + problem); } } saveState(next); close(); selected.clear(); renderChannels(); toast('渠道状态已更新'); }});
  }
  function globalConfig() {
    var g = clone(state.global);
    dialog({title: '新渠道默认配置', width: 'normal', submitLabel: '保存默认值', html: '<p class="cm-note">下列设置将带入今后新建的渠道。已创建的渠道和链接保持原有设置。</p><div class="cm-form-grid">' + field('默认推广域名', input('domain', g.domain)) + field('下载入口', radios('show', [['yes', '展示'], ['no', '隐藏']], g.show ? 'yes' : 'no')) + field('下载提醒弹窗', radios('popup', [['yes', '开启'], ['no', '关闭']], g.popup ? 'yes' : 'no')) + field('手机号验证', select('phone', [['follow', '跟随站点安全配置'], ['required', '强制验证']], g.phone)) + field('邮箱验证', select('email', [['follow', '跟随站点安全配置'], ['required', '强制验证']], g.email)) + '<div class="cm-field"><span>复制推广链接</span>' + check('maskLinks', 'yes', '默认使用渠道短链接', g.maskLinks) + '</div><div class="cm-field wide"><span>充值后引导 APP</span>' + check('rechargeApp', 'yes', '充值达到指定次数后引导安装 APP', g.rechargeApp) + input('rechargeCount', g.rechargeCount, 'type="number" min="1" max="999"') + '<small class="cm-field-help">作为新渠道下载提醒的默认充值次数；已有渠道不受影响。</small></div></div>', onOpen: function (form) {
      function sync() {
        var e = form.elements, visible = e.show.value === 'yes';
        if (!visible) e.popup.value = 'no';
        var canRemind = visible && e.popup.value === 'yes';
        if (!canRemind) e.rechargeApp.checked = false;
        form.querySelectorAll('[name=popup]').forEach(function (node) { node.disabled = !visible; });
        e.rechargeApp.disabled = !canRemind;
        e.rechargeCount.disabled = !canRemind || !e.rechargeApp.checked;
      }
      sync(); form.addEventListener('change', sync);
    }, onSubmit: function (form, close) {
      var v = queryValues(form); if (!/^(?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,}$/.test(v.domain || '')) throw new Error('请填写有效的默认域名。');
      if (v.show === 'no' && v.popup === 'yes') throw new Error('隐藏下载入口时，请关闭下载提醒弹窗。');
      if (v.rechargeApp && (v.show !== 'yes' || v.popup !== 'yes')) throw new Error('充值后引导 APP 需要同时展示下载入口并开启下载提醒。');
      if (v.rechargeApp && (!Number.isInteger(Number(v.rechargeCount)) || Number(v.rechargeCount) < 1 || Number(v.rechargeCount) > 999)) throw new Error('充值次数需为 1–999 的整数。');
      var next = clone(state); next.global = {domain: v.domain, show: v.show === 'yes', popup: v.popup === 'yes', phone: v.phone, email: v.email, maskLinks: v.maskLinks === 'yes', rechargeApp: v.rechargeApp === 'yes', rechargeCount: Number(v.rechargeCount) || 3}; saveState(next); close(); toast('公共配置已保存，对后续新建渠道生效');
    }});
  }
  function batchAdd() {
    dialog({title: '批量新增渠道', submitLabel: '创建渠道', html: field('渠道名称（每行一个）', '<textarea class="cm-input" name="rows" rows="8" placeholder="视频投放&#10;品牌搜索"></textarea>', '每个渠道自动分配独立推广码，最多 50 个。', true), onSubmit: function (form, close) {
      var rows = (queryValues(form).rows || '').split(/\r?\n/).filter(function (line) { return line.trim(); });
      if (!rows.length || rows.length > 50) throw new Error('请输入 1–50 行渠道资料。');
      var next = clone(state);
      var added = rows.map(function (line, i) {
        var name = line.trim();
        if (name.length > 60 || /[,\t]/.test(name)) throw new Error('第 ' + (i+1) + ' 行格式有误：每行只填一个渠道名称，最多 60 字。');
        return Object.assign(newChannel(), allocateChannelIdentity(next), {name:name});
      });
      next.channels = added.concat(next.channels); saveState(next); close(); document.getElementById('cm-channel-filter').reset(); renderChannels(); toast('已创建 ' + added.length + ' 个渠道');
    }});
  }
  function batchDownload() {
    var scope = filteredChannels().filter(function (c) { return selected.has(c.id); }), targets = new Set();
    scope.forEach(function (c) { matchingLinks(c).forEach(function (l) { if (l.packageId) targets.add(l.id); }); });
    if (!targets.size) return toast('所选渠道在当前筛选范围内没有已选包的链接。');
    dialog({title: '批量调整链接下载策略', html: '<p class="cm-note">本次范围：所选渠道中符合当前筛选的 ' + targets.size + ' 条已选包链接。隐藏入口会同时关闭弹窗和强制下载；关闭弹窗也会取消强制下载。已设的注册、充值、提现提醒条件保留。</p><div class="cm-form-grid">' + field('下载入口', radios('show',[['keep','保持原值'],['yes','展示'],['no','隐藏']],'keep')) + field('提醒弹窗', radios('popup',[['keep','保持原值'],['yes','开启'],['no','关闭']],'keep')) + '</div>', onSubmit: function (form, close) {
      var v = queryValues(form), next = clone(state);
      if (v.show === 'keep' && v.popup === 'keep') throw new Error('请至少选择一个需要调整的设置。');
      next.channels.forEach(function (c) { c.links.forEach(function (l) {
        if (!targets.has(l.id) || !l.packageId) return;
        var dl = l.config.download;
        if (v.show !== 'keep') dl.show = v.show === 'yes';
        if (v.popup === 'yes' && !dl.show) throw new Error('链接 ' + l.linkName + ' 的下载入口隐藏；请先选择展示下载入口，再开启弹窗。');
        if (v.popup !== 'keep') dl.popup = v.popup === 'yes';
        if (!dl.show) dl.popup = false;
        if (!dl.popup) dl.force = 'none';
      }); });
      saveState(next); close(); selected.clear(); renderChannels(); toast('已更新链接下载策略');
    }});
  }
  function exportChannels() {
    var rows = [['渠道ID','渠道名称','推广码','媒体','链接ID','链接标识','推广类型','使用母包','渠道包ID','用包状态','渠道状态','链接状态','推广链接']];
    filteredChannels().forEach(function (c) {
      var links = matchingLinks(c);
      (links.length || filteringLinks() ? links : [null]).forEach(function (l) {
        var r = l && linkBuild(c.id,l.id), p = l && state.packages.find(function (pkg) { return pkg.id === l.packageId; });
        rows.push([c.id,c.name,c.code,l ? l.media : '',l ? l.id : '',l ? l.linkName : '',l ? TYPE_NAMES[l.type] : '',p ? p.name : '',r ? r.id : '',r ? ({ready:'已就绪',packing:'打包中',failed:'失败'})[r.status] : '未选包',c.status === 'enabled' ? '启用' : '停用',l ? l.status === 'enabled' ? '启用' : '停用' : '',l && window.CMLinks.deliveryUrl ? window.CMLinks.deliveryUrl(c,l,state) : '']);
      });
    }); csvDownload('渠道列表.csv',rows);
  }
  function help() {
    dialog({title:'渠道管理说明',readonly:true,html:'<div class="cm-form-section"><h3>渠道与链接</h3><p>新建渠道时系统分配推广码。每条链接选择投放媒体和一个母包，并单独设置入口、下载提醒。「媒体配置」按渠道和媒体保存像素 ID、App Token 和转化事件，同一媒体下的链接共用。</p><h3>包管理</h3><p>包由 A 端提供。在包管理中为每个包分别配置 APP 名称、图标和展示信息。需动态打包的链接保存后自动写入渠道推广码；本静态原型演示打包状态，不生成安装文件。</p><p>报表保留历史归因，换包不改写过去的投放数据。</p></div>'});
  }
  function pageType() { return document.body.dataset && document.body.dataset.cmPage || 'channels'; }
  function normalizedContext(context) {
    var result = Object.assign({}, context || {});
    [['channel', 'channelId'], ['package', 'packageId'], ['link', 'linkId']].forEach(function (pair) {
      if (Object.prototype.hasOwnProperty.call(result, pair[1])) result[pair[0]] = result[pair[1]];
      else if (Object.prototype.hasOwnProperty.call(result, pair[0])) result[pair[1]] = result[pair[0]];
    });
    if (result.returnView && !VIEW_PAGES[result.returnView]) delete result.returnView;
    if (result.returnUrl && !safeReturnUrl(result.returnUrl)) delete result.returnUrl;
    return result;
  }
  function entityReportContext(entity) {
    var result = {channelId: '', media: '', link: '', currency: '', packageId: '', version: '', source: '', scene: '', category: 'all', classify: 'scene', breakdown: 'summary', metrics: 'register', group: 'channel', period: 'current', promotionMetrics: 'acquisition', returnView: '', returnUrl: '', entry: ''};
    ['start', 'end'].forEach(function (key) { if (currentContext[key] != null) result[key] = currentContext[key]; });
    return Object.assign(result, entity || {});
  }
  function safeReturnUrl(value) {
    if (typeof value !== 'string' || /[\\\r\n]/.test(value)) return false;
    var path = value.split(/[?#]/)[0];
    try { path = decodeURIComponent(path); } catch (error) { return false; }
    return Object.keys(VIEW_PAGES).some(function (key) { return VIEW_PAGES[key] === path; });
  }
  function navigateUrl(view, context) {
    if (!VIEW_PAGES[view]) view = 'channels';
    var values = normalizedContext(context), params = new URLSearchParams();
    params.set('view', view);
    QUERY_KEYS.forEach(function (key) { if (values[key] != null && values[key] !== '') params.set(key, String(values[key])); });
    return VIEW_PAGES[view] + '?' + params.toString();
  }
  function rememberContext(view, context) {
    var base = viewContexts[view] || currentContext;
    var result = normalizedContext(Object.assign({}, base, normalizedContext(context)));
    viewContexts[view] = result;
    return result;
  }
  function updateTargetUrls() {
    document.querySelectorAll('a[data-cm-target]').forEach(function (anchor) { anchor.href = navigateUrl(anchor.dataset.cmTarget, Object.assign({}, currentContext, {returnView: currentView, returnUrl: navigateUrl(currentView, currentContext)})); });
  }
  function navigateContext(context) {
    currentContext = rememberContext(currentView, context);
    updateTargetUrls();
    try { history.replaceState(null, '', navigateUrl(currentView, currentContext)); } catch (error) { /* A preview may disallow history changes. */ }
    return clone(currentContext);
  }
  function go(view, context) {
    var allowed = PAGE_VIEWS[pageType()] || PAGE_VIEWS.channels;
    if (!VIEW_PAGES[view]) view = allowed[0];
    var nextContext = rememberContext(view, context);
    if (allowed.indexOf(view) === -1) {
      if (!nextContext.returnView) nextContext.returnView = currentView;
      if (!nextContext.returnUrl) nextContext.returnUrl = navigateUrl(currentView, currentContext);
      window.location.href = navigateUrl(view, nextContext);
      return;
    }
    currentView = view; currentContext = nextContext;
    document.querySelectorAll('[data-cm-view]').forEach(function (b) { var active = b.dataset.cmView === view; b.classList.toggle('is-active', active); b.setAttribute('aria-selected', String(active)); b.tabIndex = active ? 0 : -1; });
    ['channels', 'packages', 'spend', 'reports'].forEach(function (name) { var node = document.getElementById('cm-' + name); if (node) node.hidden = name === 'reports' ? ['channels', 'packages', 'spend'].indexOf(view) !== -1 : view !== name; });
    if (view === 'channels') {
      if (context && Object.prototype.hasOwnProperty.call(normalizedContext(context), 'channelId')) {
        filters.keyword = nextContext.channelId || ''; silentFilterReset = true;
        var form = document.getElementById('cm-channel-filter');
        if (form && form.elements.keyword) form.elements.keyword.value = filters.keyword;
        silentFilterReset = false; page = 1; selected.clear();
      }
      renderChannels();
    } else if (view === 'packages') window.CMPackages.render(nextContext);
    else if (view === 'spend') { if (window.CMSpend) window.CMSpend.render(nextContext); }
    else window.CMReports.render(view, nextContext);
    if (view === 'spend' && currentContext.entry) { delete currentContext.entry; viewContexts[view] = currentContext; }
    updateTargetUrls();
    try { history.replaceState(null, '', navigateUrl(view, currentContext)); } catch (error) { /* File previews may disallow history changes. */ }
  }
  function onAction(action, id) {
    var c = id ? channelById(id) : null;
    if (action === 'add') editor();
    else if (action === 'detail') channelDetail(id);
    else if (action === 'media-settings') window.CMLinks.openMediaSettings(id, filters.media);
    else if (action === 'edit') editor(id);
    else if (action === 'links' && window.CMLinks) window.CMLinks.open(id,{media:filters.media});
    else if (action === 'report') go('promotion', entityReportContext({channelId: id}));
    else if (action === 'toggle' && c) confirmStatus([id], c.status !== 'enabled');
    else if (action === 'global') globalConfig();
    else if (action === 'batch-add') batchAdd();
    else if (action === 'batch-download') batchDownload();
    else if (action === 'batch-enable' || action === 'batch-disable') confirmStatus(Array.from(selected), action === 'batch-enable');
    else if (action === 'clear-selection') { selected.clear(); renderChannels(); }
    else if (action === 'export') exportChannels();
    else if (action === 'refresh') { state = loadState(); scheduleBuilds(); renderChannels(); toast('已刷新渠道列表'); }
    else if (action === 'help') help();
    else if (action === 'prev' || action === 'next') { page += action === 'prev' ? -1 : 1; renderChannels(); }
    else if (action === 'advanced') { var area = document.getElementById('cm-advanced'); area.hidden = !area.hidden; var b = document.querySelector('[data-cm-action=advanced]'); b.textContent = area.hidden ? '更多筛选 ▾' : '收起筛选 ▴'; b.setAttribute('aria-expanded', String(!area.hidden)); }
  }
  function init() {
    var app = document.getElementById('cm-app'); if (!app) return;
    state = loadState();
    window.CM = {getState: function () { return clone(state); }, saveState: saveState, escape: esc, toast: toast, dialog: dialog, download: csvDownload, copy: copy, go: go, navigateUrl: navigateUrl, urlFor: navigateUrl, navigate: go, navigateContext: navigateContext, entityReportContext: entityReportContext, currentContext: function () { return clone(currentContext); }, channelReport: function (channel) { return navigateUrl('detail', entityReportContext({channelId: channel.id})); }};
    Object.assign(window.CM, {packageBuildRequired: packageBuildRequired, packageDownloadType: packageDownloadType, linkBuild: linkBuild, retryLinkBuild: retryLinkBuild, mediaTrackingFor: mediaTrackingFor});
    scheduleBuilds();
    window.CMPackages.init(); window.CMReports.init(); if (window.CMLinks) window.CMLinks.init(); if (window.CMSpend) window.CMSpend.init();
    app.addEventListener('click', function (event) {
      var target = event.target.closest('[data-cm-target]');
      if (target) { if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button > 0) return; event.preventDefault(); go(target.dataset.cmTarget, Object.assign({}, currentContext, {returnView: currentView, returnUrl: navigateUrl(currentView, currentContext)})); return; }
      var b = event.target.closest('[data-cm-view],[data-cm-action]'); if (!b || b.disabled) return; if (b.dataset.cmView) go(b.dataset.cmView); else onAction(b.dataset.cmAction, b.dataset.id);
    });
    app.addEventListener('change', function (event) {
      var t = event.target;
      if (t.matches('[data-cm-select]')) { if (t.checked) selected.add(t.dataset.cmSelect); else selected.delete(t.dataset.cmSelect); renderChannels(); }
      else if (t.id === 'cm-select-all') { filteredChannels().slice((page - 1) * pageSize, page * pageSize).forEach(function (c) { if (t.checked) selected.add(c.id); else selected.delete(c.id); }); renderChannels(); }
      else if (t.id === 'cm-page-size') { pageSize = Number(t.value); page = 1; renderChannels(); }
    });
    var form = document.getElementById('cm-channel-filter');
    if (form) {
      form.addEventListener('submit', function (event) { event.preventDefault(); var next = queryValues(form); if (next.start && next.end && next.start > next.end) return toast('开始日期不能晚于结束日期。'); filters = next; page = 1; selected.clear(); renderChannels(); });
      form.addEventListener('reset', function () { if (silentFilterReset) return; window.setTimeout(function () { filters = {}; page = 1; selected.clear(); renderChannels(); }, 0); });
    }
    document.getElementById('cm-modal').addEventListener('click', function (event) { if (event.target.closest('[data-cm-close]')) cancelModal(); });
    document.addEventListener('keydown', function (event) {
      var layer = document.getElementById('cm-modal');
      if (!layer.hidden && event.key === 'Escape') { cancelModal(); return; }
      if (!layer.hidden && event.key === 'Tab') { var nodes = Array.from(layer.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href]')).filter(function (n) { return n.offsetParent !== null; }); var first = nodes[0], last = nodes[nodes.length - 1]; if (!layer.contains(document.activeElement)) { event.preventDefault(); first.focus(); } else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); } else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); } }
      if (layer.hidden && event.target.matches('[data-cm-view]') && ['ArrowLeft', 'ArrowRight'].includes(event.key)) { var tabs = Array.from(document.querySelectorAll('[data-cm-view]')); var index = tabs.indexOf(event.target); var target = tabs[(index + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length]; event.preventDefault(); go(target.dataset.cmView); target.focus(); }
    });
    var params = new URLSearchParams(window.location.search), context = {};
    QUERY_KEYS.forEach(function (key) { if (params.has(key)) context[key] = params.get(key); });
    var allowed = PAGE_VIEWS[pageType()] || PAGE_VIEWS.channels;
    currentView = allowed[0];
    var initialView = params.get('view');
    go(allowed.indexOf(initialView) !== -1 ? initialView : allowed[0], context);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
