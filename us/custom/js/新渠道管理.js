(function () {
  'use strict';
  var STORAGE_KEY = 'business.channel-management.v1';
  var PACKAGE_POLICY_KEY = 'platform.installation-packages.v1';
  var TYPE_NAMES = {link: '普通渠道链接', pwa: 'PWA 快捷 APP', trial: '游戏试玩链接', channel: '独立渠道包', native: '原生马甲包', download: '下载站'};
  var state, currentView = 'channels', page = 1, pageSize = 10, selected = new Set(), modalOptions, modalOrigin, toastTimer;
  var filters = {}, fieldSerial = 0, silentFilterReset = false, viewContexts = {}, currentContext = {}, shownBuildWarnings = new Set();
  var VIEW_PAGES = {channels: '新渠道管理.html', packages: '新渠道管理.html', updates: '新渠道管理.html', spend: '广告消耗数据.html', daily: '投放数据报表.html', roi: '投放数据报表.html', promotion: '渠道报表.html', conversion: '渠道报表.html', retention: '渠道报表.html', detail: '渠道报表明细.html'};
  var PAGE_VIEWS = {channels: ['channels', 'packages', 'updates'], spend: ['spend'], placement: ['daily', 'roi'], reports: ['promotion', 'conversion', 'retention'], detail: ['detail']};
  var QUERY_KEYS = ['start', 'end', 'channel', 'media', 'link', 'currency', 'package', 'version', 'period', 'source', 'scene', 'promotionMetrics', 'classify', 'breakdown', 'metrics', 'category', 'group', 'returnView', 'returnUrl', 'entry'];
  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function esc(value) { return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }
  function seedVersion(version, build, url, date, status) { return {version: version, build: build, url: url, fileName: '', size: '', status: status || 'published', createdAt: date, publishedAt: status === 'draft' ? '' : date}; }
  function defaultTracking(media) { return {provider: media === 'Facebook' ? 'Meta Pixel' : media === 'TikTok' ? 'TikTok Pixel' : media === 'Google' ? 'Google Tag' : '无', pixel: '', registerEvent: 'registration', firstPayEvent: 'first_deposit', repeatPayEvent: 'repeat_deposit'}; }
  function repackDemoBuilds() {
    return [
      {id: 'CP-1', channelId: 'CH1003', linkId: 'LK-CH1003-MAIN', packageId: 'PK1001', channelCode: 'DDDD', version: '2.3.0', dynamic: true, status: 'ready'},
      {id: 'CP-2', channelId: 'CH1002', linkId: 'LK-CH1002-MAIN', packageId: 'PK1003', channelCode: 'CCCC', version: '2.3.9', dynamic: true, status: 'ready'}
    ];
  }
  function makeSeed() {
    var specs = [
      ['CH1001', 'AAAA', 'Facebook 印度主渠道', 'Facebook', 'link', ['PK1001', 'PK1002'], 'homepageads'],
      ['CH1002', 'CCCC', 'TikTok 短视频渠道', 'TikTok', 'channel', ['PK1003', 'PK1002'], 'feed-video-01'],
      ['CH1003', 'DDDD', 'Google 品牌搜索', 'Google', 'native', ['PK1001'], 'search-brand-03'],
      ['CH1004', 'PWA01', 'PWA 自然推广', '自然流量', 'pwa', ['PK1002'], 'pwa-home'],
      ['CH1005', 'APK01', 'Facebook 游戏试玩', 'Facebook', 'trial', ['PK1004'], 'trial-video-02'],
      ['CH1006', 'WEB01', 'TikTok 下载站推广', 'TikTok', 'download', ['PK1004', 'PK1002'], 'download-site-01']
    ];
    var channels = specs.map(function (s, index) {
      return {id: s[0], code: s[1], name: s[2], media: s[3], type: s[4], status: index === 5 ? 'disabled' : 'enabled', createdAt: '2026-11-0' + (index + 1), domain: 'm.play-demo.com', landing: '仿应用商店落地页', destination: index === 4 ? 'trial' : index === 5 ? 'download' : 'lobby', linkName: s[6], packageIds: s[5], tracking: Object.assign(defaultTracking(s[3]), {pixel: ['129830401112233', 'TT-8A72F9', 'G-102938', '', '129830401114455', 'TT-9B83G0'][index]}), restrictions: {phone: 'follow', email: 'follow', region: false, countries: '', masked: false}, agent: '', memberTag: '', remark: ''};
    });
    channels.forEach(function (c, index) {
      var primary = {id: 'LK-' + c.id + '-MAIN', legacy: true, linkName: c.linkName, media: c.media, type: c.type, packageId: c.packageIds[0], domain: c.domain, destination: c.destination, landing: c.landing, tracking: clone(c.tracking), status: 'enabled', createdAt: c.createdAt};
      c.links = [primary];
      if (index === 0) {
        c.links.push(Object.assign(clone(primary), {legacy: false, id: 'LK-CH1001-RET', linkName: 'retarget-pwa', type: 'pwa', packageId: 'PK1002'}));
        c.links.push(Object.assign(clone(primary), {legacy: false, id: 'LK-CH1001-TT', linkName: 'creator-feed', media: 'TikTok', tracking: defaultTracking('TikTok'), status: 'disabled'}));
      }
    });
    return {schemaVersion: 1, channels: channels, buildSequence: 2, channelPackages: repackDemoBuilds(), repackDemosSeeded: true, packages: [
      {id: 'PK1001', name: 'Android 原生通用包', type: 'native', platform: 'Android', status: 'published', currentVersion: '2.4.0', minCompatibleVersion: '2.4.0', updatedAt: '2026-11-01', versions: [seedVersion('2.4.0', '20400', 'https://download.play-demo.com/android/2.4.0.apk', '2026-11-01'), seedVersion('2.3.0', '20300', 'https://download.play-demo.com/android/2.3.0.apk', '2026-10-20')]},
      {id: 'PK1002', name: 'PWA 快捷入口', type: 'pwa', platform: 'PWA', status: 'published', currentVersion: '1.8.0', updatedAt: '2026-11-01', versions: [seedVersion('1.8.0', '10800', 'https://pwa.play-demo.com/', '2026-11-01'), seedVersion('1.7.0', '10700', 'https://pwa.play-demo.com/v1.7/', '2026-10-18')]},
      {id: 'PK1003', name: 'Android 视频推广母包', type: 'native', platform: 'Android', status: 'published', currentVersion: '2.4.1', minCompatibleVersion: '2.4.0', updatedAt: '2026-11-08', versions: [seedVersion('2.4.1', '20401', 'https://download.play-demo.com/tiktok/2.4.1.apk', '2026-11-08'), seedVersion('2.4.0', '20400', 'https://download.play-demo.com/tiktok/2.4.0.apk', '2026-11-01')]},
      {id: 'PK1004', name: 'Android 极速包', type: 'fast', platform: 'Android', status: 'published', currentVersion: '1.3.0', minCompatibleVersion: '1.3.0', updatedAt: '2026-11-05', versions: [seedVersion('1.3.0', '10300', 'https://download.play-demo.com/fast/1.3.0.apk', '2026-11-05')]},
      {id: 'PK1005', name: 'iOS 原生包', type: 'native', platform: 'iOS', status: 'draft', currentVersion: '', updatedAt: '2026-11-11', versions: [seedVersion('1.0.0', '10000', 'https://download.play-demo.com/ios/1.0.0.ipa', '2026-11-11', 'draft')]}
    ], spend: [
      {id: 'SP1001', date: '2026-11-02', channelId: 'CH1001', media: 'Facebook', currency: 'INR', amount: 3800, note: '首轮广告投放'},
      {id: 'SP1002', date: '2026-11-06', channelId: 'CH1001', media: 'Facebook', currency: 'INR', amount: 4200, note: '视频素材投放'},
      {id: 'SP1003', date: '2026-11-04', channelId: 'CH1002', media: 'TikTok', currency: 'INR', amount: 6500, note: '信息流广告'},
      {id: 'SP1004', date: '2026-11-05', channelId: 'CH1003', media: 'Google', currency: 'USD', amount: 160, note: '品牌词投放'},
      {id: 'SP1005', date: '2026-11-07', channelId: 'CH1005', media: 'Facebook', currency: 'INR', amount: 2600, note: '试玩素材投放'}
    ], global: {domain: 'm.play-demo.com', phone: 'follow', email: 'follow', maskLinks: false}};
  }
  function compareVersions(a, b) {
    if (!/^\d+\.\d+\.\d+$/.test(a || '') || !/^\d+\.\d+\.\d+$/.test(b || '')) return null;
    var left = a.split('.').map(Number), right = b.split('.').map(Number);
    for (var i = 0; i < 3; i++) { if (left[i] !== right[i]) return left[i] < right[i] ? -1 : 1; }
    return 0;
  }
  function mergePackagePolicy(next) {
    var catalog;
    try { catalog = JSON.parse(localStorage.getItem(PACKAGE_POLICY_KEY) || 'null'); } catch (error) { return next; }
    if (!catalog || catalog.schemaVersion !== 1 || !Array.isArray(catalog.packages)) return next;
    var previous = next.packages || [];
    next.packages = catalog.packages.filter(function (p) { return p && typeof p.id === 'string' && Array.isArray(p.versions); }).map(function (p) {
      var own = previous.find(function (item) { return item.id === p.id; });
      var merged = clone(p);
      if (own) ['appConfig', 'installReward'].forEach(function (key) { if (own[key] !== undefined) merged[key] = clone(own[key]); });
      return merged;
    });
    return next;
  }
  function requiresRebuild(record, pkg) {
    var successful = record && (record.previousVersion || (record.status === 'ready' ? record.version : ''));
    return !!(packageBuildRequired(pkg) && record && record.dynamic && successful && isVersionBelow(successful, pkg.minCompatibleVersion));
  }
  function affectedPackages(source) {
    var rows = [];
    (source.channelPackages || []).forEach(function (record) {
      var pkg = source.packages.find(function (p) { return p.id === record.packageId; });
      var channel = source.channels.find(function (c) { return c.id === record.channelId; });
      var link = channel && channel.links.find(function (l) { return l.id === record.linkId; });
      if (channel && link && requiresRebuild(record, pkg)) rows.push({channel: channel, link: link, package: pkg, record: record, actualVersion: record.previousVersion || record.version});
    });
    return rows;
  }
  function packageDownloadType(pkg) {
    return pkg && (pkg.type === 'pwa' || pkg.platform === 'PWA') ? 'pwa' : pkg && pkg.type === 'fast' ? 'fast' : 'native';
  }
  function packageBuildRequired(pkg) {
    return Boolean(pkg && pkg.platform === 'Android' && packageDownloadType(pkg) !== 'pwa');
  }
  function isVersionBelow(version, minimum) {
    function parse(value) {
      var match = /^v?(\d+(?:\.\d+)*)(?:-([0-9a-z-]+(?:\.[0-9a-z-]+)*))?(?:\+[0-9a-z.-]+)?$/i.exec(String(value == null ? '' : value).trim());
      return match ? {numbers: match[1].split('.').map(Number), prerelease: match[2] ? match[2].split('.') : []} : null;
    }
    var actual = parse(version), floor = parse(minimum);
    if (!actual || !floor) return false;
    for (var i = 0; i < Math.max(actual.numbers.length, floor.numbers.length); i++) {
      var number = actual.numbers[i] || 0, limit = floor.numbers[i] || 0;
      if (number !== limit) return number < limit;
    }
    if (!floor.prerelease.length) return actual.prerelease.length > 0;
    if (!actual.prerelease.length) return false;
    for (var j = 0; j < Math.min(actual.prerelease.length, floor.prerelease.length); j++) {
      var left = actual.prerelease[j], right = floor.prerelease[j];
      if (left === right) continue;
      var leftNumeric = /^\d+$/.test(left), rightNumeric = /^\d+$/.test(right);
      if (leftNumeric !== rightNumeric) return leftNumeric;
      if (!leftNumeric) return left < right;
      if (Number(left) !== Number(right)) return Number(left) < Number(right);
    }
    return actual.prerelease.length < floor.prerelease.length;
  }
  function buildCompatibility(pkg, record) {
    var version = record && record.dynamic && (record.status === 'ready' ? record.version : record.previousVersion);
    var minimum = pkg && pkg.minCompatibleVersion;
    return packageBuildRequired(pkg) && isVersionBelow(version, minimum) ? {version: version, minimum: minimum} : null;
  }
  function isBuildBinding(record, channel, link, pkg) {
    return record.channelId === channel.id && record.linkId === link.id && record.packageId === pkg.id && record.channelCode === channel.code;
  }
  function newBuildRecord(next, channel, link, pkg, dynamic) {
    return {id: 'CP-' + (++next.buildSequence), channelId: channel.id, channelCode: channel.code, linkId: link.id, packageId: pkg.id, version: pkg.currentVersion, dynamic: dynamic, status: dynamic ? 'pending' : 'ready'};
  }
  function resultDownloadAddress(record) {
    return 'https://downloads.example.com/channel-packages/' + [record.channelCode, record.linkId, record.id].map(encodeURIComponent).join('/') + '.apk';
  }
  function addMissingRepackDemos(next) {
    if (next.repackDemosSeeded) return;
    next.repackDemosSeeded = true;
    repackDemoBuilds().forEach(function (demo) {
      var pkg = next.packages.find(function (p) { return p.id === demo.packageId; });
      if (!validPackage(pkg) || !requiresRebuild(demo, pkg)) return;
      var channel = next.channels.find(function (c) { return c.id === demo.channelId; });
      var link = channel && Array.isArray(channel.links) && channel.links.find(function (l) { return l.id === demo.linkId && l.packageId === pkg.id; });
      var existing = link && next.channelPackages.find(function (record) { return isBuildBinding(record, channel, link, pkg) && record.dynamic; });
      if (existing && requiresRebuild(existing, pkg)) return;
      if (existing && existing.status === 'pending' && existing.requestedAt == null && !existing.previousVersion) {
        Object.assign(existing, {version: demo.version, status: 'ready'});
        return;
      }

      // Keep saved jobs and packages intact; give the added sample its own link and build.
      var media = demo.channelId === 'CH1002' ? 'TikTok' : 'Google';
      if (!channel || !Array.isArray(channel.links)) return;
      var entry = {id: 'LK-' + channel.id + '-REPACK-DEMO', linkName: media.toLowerCase() + '-repack-demo', media: media, type: 'link', domain: channel.domain || next.global.domain, destination: 'lobby', packageId: pkg.id, status: 'enabled', createdAt: channel.createdAt};
      if (channel.links.some(function (l) { return l.id === entry.id || l.linkName === entry.linkName; })) return;
      channel.links.push(entry);
      next.channelPackages.push(Object.assign(newBuildRecord(next, channel, entry, pkg, true), {version: demo.version, status: 'ready'}));
    });
  }
  function mediaTrackingFor(channel, media) {
    var configs = channel.mediaTracking || {};
    return Object.prototype.hasOwnProperty.call(configs, media) ? clone(configs[media]) : defaultTracking('');
  }
  function migrateMediaTracking(c) {
    var configs = Object.assign(Object.create(null), c.mediaTracking || {});
    var conflicts = Object.assign(Object.create(null), c.mediaTrackingConflicts || {});
    var profiles = Array.isArray(c.mediaProfiles) ? c.mediaProfiles : [];
    c.mediaList.forEach(function (media) {
      if (Object.prototype.hasOwnProperty.call(configs, media)) return;
      var legacyLinks = c.links.filter(function (l) { return l.media === media && (!l.mediaConfigId || l.mediaConfigId === 'legacy:' + media); });
      // A reusable profile remains valid even after its last link is removed.
      if (!legacyLinks.length && c.media !== media && !Object.prototype.hasOwnProperty.call(conflicts, media) && profiles.some(function (profile) { return profile.name === media; })) return;
      var candidates = [];
      function add(source) {
        if (!source) return;
        var value = defaultTracking('');
        Object.keys(value).forEach(function (k) { if (source[k] != null) value[k] = String(source[k]).trim(); });
        // Legacy default tools without a pixel were never an active tracking configuration.
        if (!value.pixel || value.provider === '无') value = defaultTracking('');
        if (!candidates.some(function (item) { return JSON.stringify(item) === JSON.stringify(value); })) candidates.push(value);
      }
      legacyLinks.forEach(function (l) { add(l.tracking || (media === c.media && c.tracking)); });
      if (!candidates.length && c.media === media) add(c.tracking);
      configs[media] = candidates.length === 1 ? candidates[0] : defaultTracking('');
      if (candidates.length > 1) conflicts[media] = candidates;
    });
    c.mediaTracking = configs; c.mediaTrackingConflicts = conflicts;
    c.links.forEach(function (l) { delete l.tracking; });
    delete c.tracking;
  }
  function normalizeState(next) {
    var minimumDefaults = {PK1001: '2.4.0', PK1003: '2.4.0', PK1004: '1.3.0'};
    next.packages.forEach(function (p) { if (p.minCompatibleVersion === undefined) p.minCompatibleVersion = minimumDefaults[p.id] || ''; });
    mergePackagePolicy(next);
    var migrating = next.channelModel !== 2, now = Date.now();
    next.channelPackages = next.channelPackages || [];
    next.channelPackageHistory = next.channelPackageHistory || [];
    next.buildSequence = next.buildSequence || 0;
    addMissingRepackDemos(next);
    var old = next.channelPackages, active = [], retained = new Set();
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
        link.config = Object.assign({}, config, {packageIds: pkg ? [pkg.id] : []});
        link.inheritConfig = false;
        if (!pkg) return;
        var dynamic = packageBuildRequired(pkg, link.type);
        var record = old.find(function (r) { return isBuildBinding(r, c, link, pkg) && r.dynamic === dynamic && (dynamic || r.version === pkg.currentVersion); });
        if (!record) record = newBuildRecord(next, c, link, pkg, dynamic);
        else retained.add(record);
        // Older automatic jobs without an explicit request must wait for the row action.
        if (dynamic && record.status === 'packing' && (!Number.isFinite(record.requestedAt) || !Number.isFinite(record.finishAt))) {
          record.status = 'pending'; delete record.finishAt;
        }
        // Published updates must not overwrite the version of an artifact or a running job.
        if (record.status === 'pending') record.version = pkg.currentVersion;
        if (dynamic && record.status === 'ready') {
          if (!record.downloadUrl) record.downloadUrl = resultDownloadAddress(record);
          delete record.previousVersion;
          delete record.previousDownloadUrl;
        } else delete record.downloadUrl;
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
        r.status = p && p.status === 'published' && (p.versions || []).some(function (v) { return v.version === r.version && v.status === 'published'; }) && !isVersionBelow(r.version, p.minCompatibleVersion) ? 'ready' : 'failed';
        delete r.finishAt;
      });
      try { saveState(next, baseline); } catch (e) { toast(e.message); return; }
      if (currentView === 'channels' && pageType() === 'channels') { renderChannels(); showBuildWarnings(); }
      if (document.dispatchEvent) document.dispatchEvent(new Event('cm-build-updated'));
    }, Math.max(0, soon - Date.now()) + 20);
  }
  function requestLinkBuild(channelId, linkId) {
    var baseline = loadState(), next = clone(baseline);
    var channel = next.channels.find(function (c) { return c.id === channelId; });
    var link = channel && channel.links.find(function (l) { return l.id === linkId; });
    var pkg = link && next.packages.find(function (p) { return p.id === link.packageId; });
    if (!validPackage(pkg)) throw new Error('请选择已发布且当前版本有效的母包。');
    var record = next.channelPackages.find(function (r) { return isBuildBinding(r, channel, link, pkg); });
    if (!record || !record.dynamic || !packageBuildRequired(pkg)) throw new Error('此链接无需打包，或所选母包已变更。');
    if (record.status === 'ready') {
      var replacement = newBuildRecord(next, channel, link, pkg, true);
      replacement.previousVersion = record.version;
      replacement.previousDownloadUrl = record.downloadUrl;
      next.channelPackageHistory.push(Object.assign({}, record, {retiredAt: Date.now()}));
      next.channelPackages[next.channelPackages.indexOf(record)] = replacement;
      record = replacement;
    } else if (record.status !== 'pending' && record.status !== 'failed') throw new Error('此链接正在打包，请等待完成。');
    record.version = pkg.currentVersion;
    record.status = 'packing'; record.requestedAt = Date.now(); record.finishAt = record.requestedAt + 1500;
    saveState(next, baseline);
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
  function closeModal() { document.getElementById('cm-modal').hidden = true; document.getElementById('cm-app').inert = false; document.body.style.overflow = ''; modalOptions = null; modalBaseline = null; if (modalOrigin && document.contains(modalOrigin)) modalOrigin.focus(); if (document.dispatchEvent) document.dispatchEvent(new Event('cm-policy-ready')); }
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
    form.innerHTML = '<div id="cm-modal-content" class="cm-dialog-body"></div>' + (options.beforeFooterHtml || '') + '<footer class="cm-dialog-footer"><span id="cm-form-status" class="cm-form-status cm-error" role="alert"></span><button class="cm-btn" type="button" data-cm-close>' + esc(options.cancelLabel || (options.readonly ? '关闭' : '取消')) + '</button>' + (!options.readonly && options.secondarySubmitLabel ? '<button class="cm-btn" type="button" data-cm-finish value="finish">' + esc(options.secondarySubmitLabel) + '</button>' : '') + '<button class="cm-btn primary" type="submit" id="cm-modal-submit">保存</button></footer>';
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
    function submitDialog(submitter) {
      var active = modalOptions; if (active !== options || !active.onSubmit) return;
      modalError('');
      try { active.onSubmit(form, closeModal, submitter); } catch (error) { modalError(error.message || '保存失败，请检查填写内容。'); }
    }
    form.addEventListener('submit', function (event) { event.preventDefault(); submitDialog(event.submitter); });
    var finish = form.querySelector('[data-cm-finish]');
    if (finish) finish.addEventListener('click', function () { submitDialog(finish); });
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
  function channelById(id) { return state.channels.find(function (c) { return c.id === id; }); }
  function validPackage(pkg) { return pkg && pkg.status === 'published' && (pkg.versions || []).some(function (v) { return v.version === pkg.currentVersion && v.status === 'published'; }); }
  function checkDownload(channel, packageList) {
    return window.CMLinks ? window.CMLinks.validateChannel(channel, {channels: state.channels, packages: packageList}) : '';
  }
  function filteringLinks() { return Boolean(filters.media || filters.type); }
  function matchingLinks(c) {
    if (!filteringLinks()) return c.links;
    return c.links.filter(function (l) {
      return (!filters.media || l.media === filters.media) && (!filters.type || l.type === filters.type);
    });
  }
  function filteredChannels() {
    return state.channels.filter(function (c) {
      var mediaOnly = filters.media && !filters.type;
      return (!filters.keyword || (c.name + ' ' + c.id + ' ' + c.code).toLowerCase().includes(filters.keyword.toLowerCase())) &&
        (!filters.status || filters.status === c.status) && (!filters.start || c.createdAt >= filters.start) && (!filters.end || c.createdAt <= filters.end) &&
        (!filteringLinks() || (mediaOnly && c.mediaList.includes(filters.media)) || matchingLinks(c).length > 0);
    });
  }
  function rowButton(action, label, id) { return '<button type="button" class="cm-link" data-cm-action="' + action + '" data-id="' + esc(id) + '">' + label + '</button>'; }
  function channelRepackButton(channel, count) {
    return '<button type="button" class="cm-channel-repack" data-cm-action="repack-links" data-id="' + esc(channel.id) + '" title="查看成品包低于最低兼容版本的链接"><span class="cm-link-warning-icon" aria-hidden="true">!</span>' + count + ' 条链接需重新打包</button>';
  }
  function channelStatus(c) {
    var enabled = c.status === 'enabled';
    return '<div class="cm-status-control"><button type="button" class="cm-status-switch" role="switch" aria-label="启用渠道 ' + esc(c.name) + '" aria-checked="' + enabled + '" data-cm-action="toggle" data-id="' + esc(c.id) + '"></button><span>' + (enabled ? '启用' : '停用') + '</span></div>';
  }
  function buildWarningItems() {
    var issues = [];
    state.channelPackages.forEach(function (record) {
      var pkg = state.packages.find(function (p) { return p.id === record.packageId; });
      var compatibility = buildCompatibility(pkg, record);
      if (!compatibility) return;
      var channel = channelById(record.channelId);
      var link = channel && channel.links.find(function (l) { return l.id === record.linkId; });
      if (!link) return;
      issues.push({channel: channel, link: link, compatibility: compatibility});
    });
    return issues;
  }
  function showBuildWarnings() {
    if (window.CMPackagePolicyAlert) return;
    if (currentView !== 'channels' || modalOptions) return;
    var issues = buildWarningItems();
    var keys = issues.map(function (item) { return JSON.stringify([item.channel.id, item.link.id, item.compatibility.version, item.compatibility.minimum]); });
    var hasNew = keys.some(function (key) { return !shownBuildWarnings.has(key); });
    shownBuildWarnings = new Set(keys);
    if (!hasNew) return;
    var items = issues.map(function (item, index) {
      return '<li class="cm-link-warning-item"><div class="cm-link-warning-copy"><strong>' + esc(item.channel.name + ' / ' + item.link.linkName) + '</strong><div>成品包 ' + esc(item.compatibility.version) + ' · 最低兼容版本 ' + esc(item.compatibility.minimum) + '</div></div><button type="button" class="cm-btn small danger" data-cm-review-build="' + index + '">查看链接</button></li>';
    }).join('');
    dialog({title:'渠道包版本不兼容',readonly:true,cancelLabel:'稍后处理',html:'<div class="cm-link-alert-intro"><span class="cm-link-warning-icon" aria-hidden="true">!</span><strong>共影响 ' + issues.length + ' 条推广链接</strong></div><ul class="cm-link-warning-list">' + items + '</ul>', onOpen:function (form) {
      form.addEventListener('click', function (event) {
        var target = event.target.closest('[data-cm-review-build]');
        var item = target && issues[Number(target.dataset.cmReviewBuild)];
        if (item && window.CMLinks) window.CMLinks.open(item.channel.id, {media:item.link.media, focusLinkId:item.link.id});
      });
    }});
  }
  function renderChannels() {
    var mediaField = document.getElementById('cm-channel-filter').elements.media;
    if (mediaField) {
      var mediaValue = mediaField.value || '', mediaOptions = Array.from(new Set(['Facebook','TikTok','Google','自然流量'].concat(state.channels.reduce(function (all,c) { return all.concat(c.mediaList || []); }, []))));
      mediaField.innerHTML = options([['','全部媒体']].concat(mediaOptions), mediaValue);
    }
    var list = filteredChannels(); page = Math.max(1, Math.min(page, Math.ceil(list.length / pageSize) || 1));
    var visible = list.slice((page - 1) * pageSize, page * pageSize);
    var warningsByChannel = new Map();
    buildWarningItems().forEach(function (item) { var id = item.channel.id; warningsByChannel.set(id, (warningsByChannel.get(id) || 0) + 1); });
    document.getElementById('cm-channel-rows').innerHTML = visible.length ? visible.map(function (c) {
      var links = matchingLinks(c), count = links.length, primary = links.find(function (l) { return l.legacy; }) || links[0];
      var pkg = primary && state.packages.find(function (p) { return p.id === primary.packageId; });
      var dest = {lobby:'游戏大厅',register:'注册页',activity:'活动页',trial:'试玩页',download:'下载站',landing:'落地中转页'};
      function sub(value) { return '<div class="cm-cell-sub">' + esc(value) + '</div>'; }
      var entry = primary ? esc((TYPE_NAMES[primary.type] || primary.type) + ' · ' + (dest[primary.destination] || primary.destination)) + sub(primary.linkName + (filteringLinks() ? ' · 匹配 ' : ' · 共 ') + count + ' 条链接') : '暂无相关链接';
      var usage = primary ? esc(pkg ? pkg.name : '待选择母包') : '—';
      var warningCount = warningsByChannel.get(c.id);
      var identity = '<div class="cm-cell-title">' + rowButton('detail', esc(c.name), c.id) + '</div>' + sub(c.code + ' · ' + c.id) + (warningCount ? channelRepackButton(c, warningCount) : '');
      return '<tr><td><input class="cm-check" type="checkbox" data-cm-select="' + esc(c.id) + '" aria-label="选择' + esc(c.name) + '"' + (selected.has(c.id) ? ' checked' : '') + '></td><td>' + identity + '</td><td>' + esc(c.agent || '未绑定代理') + (c.memberTag ? sub(c.memberTag) : '') + '</td><td>' + (c.mediaList.map(esc).join('、') || '—') + '</td><td>' + entry + '</td><td>' + usage + '</td><td>' + esc(c.createdAt) + '</td><td>' + channelStatus(c) + '</td><td class="cm-sticky-action"><div class="cm-actions">' + rowButton('links', '推广链接', c.id) + rowButton('edit', '编辑资料', c.id) + rowButton('report', '渠道报表', c.id) + '</div></td></tr>';
    }).join('') : '<tr><td colspan="9"><div class="cm-empty">没有符合条件的渠道。</div></td></tr>';
    document.getElementById('cm-channel-footer').innerHTML = '<span class="cm-muted">共 ' + list.length + ' 个渠道</span><div class="cm-pagination"><label>每页 <select class="cm-input" id="cm-page-size">' + options([10, 20, 50], pageSize) + '</select> 条</label><button type="button" class="cm-btn small" data-cm-action="prev"' + (page <= 1 ? ' disabled' : '') + '>上一页</button><span>' + page + ' / ' + Math.max(1, Math.ceil(list.length / pageSize)) + '</span><button type="button" class="cm-btn small" data-cm-action="next"' + (page * pageSize >= list.length ? ' disabled' : '') + '>下一页</button></div>';
    document.querySelectorAll('#cm-channel-rows .cm-cell-title, #cm-channel-rows .cm-cell-sub').forEach(function (node) { node.title = node.textContent; });
    var all = document.getElementById('cm-select-all'); all.checked = visible.length > 0 && visible.every(function (c) { return selected.has(c.id); }); all.indeterminate = visible.some(function (c) { return selected.has(c.id); }) && !all.checked;
    document.getElementById('cm-batch-bar').hidden = selected.size === 0;
    document.getElementById('cm-selected-count').textContent = '已选择 ' + selected.size + ' 个渠道';
  }
  function newChannel() {
    var g = state.global;
    return {id: '', code: '', name: '', media: '', mediaList: [], links: [], type: 'link', status: 'enabled', createdAt: new Date().toLocaleDateString('sv-SE'), domain: g.domain, landing: '', destination: 'lobby', linkName: '', packageIds: [], tracking: defaultTracking(''), restrictions: {phone: 'follow', email: 'follow', region: false, countries: '', masked: g.maskLinks}, agent: '', memberTag: '', remark: ''};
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
    var saved = id ? channelById(id) : null, draft = saved || newChannel();
    var html = '<div class="cm-channel-editor">' + (saved ? '' : '<p class="cm-note">先保存渠道资料，再新增推广链接。新增链接时可新建或复用媒体配置，也可以只保存渠道，稍后从列表继续。</p>') + '<section class="cm-channel-section"><h3>渠道资料</h3><div class="cm-form-grid">' +
      field('渠道名称 *', input('name', draft.name, 'maxlength="60"')) + (saved ? field('渠道推广码', '<output>' + esc(saved.code) + '</output>') : '') +
      field('代理账号', input('agent', draft.agent, 'maxlength="40"')) +
      field('绑定会员标签', input('memberTag', draft.memberTag, 'maxlength="40"')) + field('备注', input('remark', draft.remark, 'maxlength="200"')) +
      '</div></section></div><div class="cm-form-status-row"><label class="cm-status-control"><span>启用渠道</span><input type="checkbox" role="switch" class="cm-status-switch" name="status" value="enabled"' + (draft.status === 'enabled' ? ' checked' : '') + '></label></div>';
    dialog({title: saved ? '编辑渠道资料 · ' + saved.name : '1 / 2 新增渠道', width: 'normal', html: html, submitLabel: saved ? '保存资料' : '保存并新增链接', secondarySubmitLabel: saved ? '' : '仅保存渠道', onCancel: onReturn, onSubmit: function (form, close, submitter) {
      var v = queryValues(form), next = clone(state);
      if (!v.name || v.name.length > 60) throw new Error('请填写 1–60 字的渠道名称。');
      var channel = saved ? next.channels.find(function (c) { return c.id === id; }) : newChannel();
      if (!saved) Object.assign(channel, allocateChannelIdentity(next));
      Object.assign(channel, {name: v.name, status: v.status === 'enabled' ? 'enabled' : 'disabled', agent: v.agent, remark: v.remark, memberTag: v.memberTag});
      if (saved && saved.status !== 'enabled' && channel.status === 'enabled') {
        var problem = checkDownload(channel, next.packages); if (problem) throw new Error(problem);
      }
      if (!saved) next.channels.unshift(channel);
      saveState(next); close(); if (!saved) page = 1; renderChannels();
      if (onReturn) onReturn();
      toast(saved ? '渠道资料已保存' : '渠道已创建 · 推广码 ' + channel.code);
      if (!saved && (!submitter || submitter.value !== 'finish')) window.CMLinks.startSetup(channel.id);
    }});
  }
  function channelDetail(id) {
    var c = channelById(id); if (!c) return;
    var rows = [['渠道推广码', c.code], ['渠道 ID',c.id], ['渠道状态', c.status === 'enabled' ? '启用' : '停用'], ['创建时间',c.createdAt], ['投放媒体',c.mediaList.join('、')], ['绑定代理',c.agent || '未绑定'], ['会员标签',c.memberTag], ['备注',c.remark]];
    var linkRows = c.links.map(function (l) {
      var pkg = state.packages.find(function (p) { return p.id === l.packageId; });
      var legacyConflict = (!l.mediaConfigId || l.mediaConfigId === 'legacy:' + l.media) && (c.mediaTrackingConflicts[l.media] || []).length;
      var tracking = legacyConflict ? '历史埋点待确认' : window.CMLinks.trackingLabel(window.CMLinks.effective(c, l).tracking);
      return '<tr>' + [l.linkName, l.media, TYPE_NAMES[l.type], pkg ? pkg.name : '待选择'].map(function (v) { return '<td>' + esc(v) + '</td>'; }).join('') + '<td><span class="cm-cell-sub" title="' + esc(tracking) + '">' + esc(tracking) + '</span></td></tr>';
    }).join('');
    var back = function () { channelDetail(id); }, nav = {onReturn:back,returnLabel:'返回渠道详情'};
    dialog({title:'渠道详情 · ' + c.name,width:'wide',readonly:true,html:'<div class="cm-channel-editor"><section class="cm-channel-section"><div class="cm-channel-entry-head"><h3>渠道资料</h3><button type="button" class="cm-btn" data-detail-edit>编辑资料</button></div><div class="cm-form-grid">' + rows.map(function (row) { return field(row[0],'<output>' + esc(row[1] || '—') + '</output>'); }).join('') + '</div></section><section class="cm-channel-section"><div class="cm-channel-entry-head"><h3>推广链接（' + c.links.length + '）</h3><button type="button" class="cm-btn" data-manage-entries>管理推广链接</button></div><div class="cm-table-wrap"><table class="cm-table"><thead><tr><th>链接标识</th><th>媒体</th><th>推广类型</th><th>使用母包</th><th>埋点工具</th></tr></thead><tbody>' + (linkRows || '<tr><td colspan="5">暂无推广链接</td></tr>') + '</tbody></table></div></section></div>', onOpen:function (form) { form.querySelector('[data-detail-edit]').addEventListener('click',function () { editor(id,back); }); form.querySelector('[data-manage-entries]').addEventListener('click',function () { window.CMLinks.open(id,Object.assign({media:filters.media},nav)); }); }});
  }
  function confirmStatus(ids, enabled) {
    var items = state.channels.filter(function (c) { return ids.includes(c.id); });
    if (!items.length) return toast('请先选择渠道。');
    dialog({title: (enabled ? '启用' : '停用') + '渠道', html: '<p>确定' + (enabled ? '启用' : '停用') + '以下 ' + items.length + ' 个渠道？</p><p>' + items.map(function (c) { return esc(c.name); }).join('、') + '</p><p class="cm-note">' + (enabled ? '渠道启用后，已启用且包就绪的推广链接可用于投放。' : '停用影响后续推广入口，保留包版本、会员来源和全部历史统计。') + '</p>', submitLabel: enabled ? '确认启用' : '确认停用', onSubmit: function (form, close) { var next = clone(state); for (var i = 0; i < next.channels.length; i++) if (ids.includes(next.channels[i].id)) { next.channels[i].status = enabled ? 'enabled' : 'disabled'; if (enabled) { var problem = checkDownload(next.channels[i], next.packages); if (problem) throw new Error(next.channels[i].name + '：' + problem); } } saveState(next); close(); selected.clear(); renderChannels(); toast('渠道状态已更新'); }});
  }
  function globalConfig() {
    var g = clone(state.global);
    dialog({title: '新渠道默认配置', width: 'normal', submitLabel: '保存默认值', html: '<p class="cm-note">下列设置将带入今后新建的渠道。已创建的渠道和链接保持原有设置。</p><div class="cm-form-grid">' + field('默认推广域名', input('domain', g.domain)) + '<div class="cm-field"><span>复制推广链接</span>' + check('maskLinks', 'yes', '默认使用渠道短链接', g.maskLinks) + '</div></div>', onSubmit: function (form, close) {
      var v = queryValues(form); if (!/^(?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,}$/.test(v.domain || '')) throw new Error('请填写有效的默认域名。');
      var next = clone(state); Object.assign(next.global, {domain: v.domain, maskLinks: v.maskLinks === 'yes'}); saveState(next); close(); toast('公共配置已保存，对后续新建渠道生效');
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
  function exportChannels() {
    var rows = [['渠道ID','渠道名称','推广码','媒体','链接ID','链接标识','推广类型','使用母包','渠道包ID','用包状态','渠道状态','链接状态','推广链接']];
    filteredChannels().forEach(function (c) {
      var links = matchingLinks(c);
      (links.length || filteringLinks() ? links : [null]).forEach(function (l) {
        var r = l && linkBuild(c.id,l.id), p = l && state.packages.find(function (pkg) { return pkg.id === l.packageId; });
        var useStatus = buildCompatibility(p, r) && r.status !== 'packing' ? '需重新打包' : r ? ({pending:'待打包',ready:'已就绪',packing:'打包中',failed:'失败'})[r.status] : '未选包';
        rows.push([c.id,c.name,c.code,l ? l.media : '',l ? l.id : '',l ? l.linkName : '',l ? TYPE_NAMES[l.type] : '',p ? p.name : '',r ? r.id : '',useStatus,c.status === 'enabled' ? '启用' : '停用',l ? l.status === 'enabled' ? '启用' : '停用' : '',l && window.CMLinks.deliveryUrl ? window.CMLinks.deliveryUrl(c,l,state) : '']);
      });
    }); csvDownload('渠道列表.csv',rows);
  }
  function help() {
    dialog({title:'渠道管理说明',readonly:true,html:'<div class="cm-form-section"><h3>渠道与链接</h3><p>新建渠道时系统分配推广码，保存后可直接新增推广链接，也可以仅保存渠道。每条链接选择一个母包，并在新增链接时新建或复用媒体配置。媒体配置保存媒体名称、类型、像素 ID、App Token 和转化事件；同一平台可以建立多份配置，链接按所选配置使用埋点。</p><h3>母包与打包</h3><p>包和最低兼容版本由 A 端提供。选择母包并保存后，在推广链接列表点击「打包」；成功后可单独复制成品包下载地址，也可按需点击「重新打包」。旧成品包仍兼容时，继续供投放使用，直到新包打包成功。成品包低于最低兼容版本时，渠道管理会提醒重新打包。本静态原型演示打包流程和下载地址。</p><p>报表保留历史归因，换包不改写过去的投放数据。</p></div>'});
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
    else if (action === 'edit') editor(id);
    else if (action === 'links' && window.CMLinks) window.CMLinks.open(id,{media:filters.media});
    else if (action === 'repack-links' && c && window.CMLinks) {
      var linkIds = buildWarningItems().filter(function (item) { return item.channel.id === id; }).map(function (item) { return item.link.id; });
      window.CMLinks.open(id, {focusLinkIds: linkIds});
    }
    else if (action === 'report') go('promotion', entityReportContext({channelId: id}));
    else if (action === 'toggle' && c) confirmStatus([id], c.status !== 'enabled');
    else if (action === 'global') globalConfig();
    else if (action === 'batch-add') batchAdd();
    else if (action === 'batch-enable' || action === 'batch-disable') confirmStatus(Array.from(selected), action === 'batch-enable');
    else if (action === 'clear-selection') { selected.clear(); renderChannels(); }
    else if (action === 'export') exportChannels();
    else if (action === 'refresh') { state = loadState(); scheduleBuilds(); renderChannels(); toast('已刷新渠道列表'); showBuildWarnings(); }
    else if (action === 'help') help();
    else if (action === 'prev' || action === 'next') { page += action === 'prev' ? -1 : 1; renderChannels(); }
  }
  function init() {
    var app = document.getElementById('cm-app'); if (!app) return;
    state = loadState();
    window.CM = {getState: function () { return clone(state); }, saveState: saveState, escape: esc, toast: toast, dialog: dialog, download: csvDownload, copy: copy, go: go, navigateUrl: navigateUrl, urlFor: navigateUrl, navigate: go, navigateContext: navigateContext, entityReportContext: entityReportContext, currentContext: function () { return clone(currentContext); }, channelReport: function (channel) { return navigateUrl('detail', entityReportContext({channelId: channel.id})); }};
    window.CM.requiresRebuild = requiresRebuild;
    window.CM.affectedPackages = function () { return affectedPackages(state); };
    window.CM.refreshPackagePolicy = function () {
      // An open form keeps its draft and baseline. Its next save still merges current policy.
      if (modalOptions && !modalOptions.readonly) return false;
      state = loadState(); scheduleBuilds();
      if (currentView === 'channels') renderChannels();
      else if (currentView === 'packages') window.CMPackages.render();
      if (document.dispatchEvent) document.dispatchEvent(new Event('cm-build-updated'));
      return true;
    };
    Object.assign(window.CM, {packageBuildRequired: packageBuildRequired, packageDownloadType: packageDownloadType, linkBuild: linkBuild, requestLinkBuild: requestLinkBuild, buildCompatibility: buildCompatibility, mediaTrackingFor: mediaTrackingFor, refreshChannelList: renderChannels});
    scheduleBuilds();
    window.CMPackages.init(); window.CMReports.init(); if (window.CMLinks) window.CMLinks.init(); if (window.CMSpend) window.CMSpend.init();
    app.addEventListener('click', function (event) {
      var target = event.target.closest('[data-cm-target]');
      if (target) { if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button > 0) return; event.preventDefault(); go(target.dataset.cmTarget, Object.assign({}, currentContext, {returnView: currentView, returnUrl: navigateUrl(currentView, currentContext)})); return; }
      var b = event.target.closest('[data-cm-view],[data-cm-action]'); if (!b || b.disabled) return; if (b.dataset.cmView) { go(b.dataset.cmView); showBuildWarnings(); } else onAction(b.dataset.cmAction, b.dataset.id);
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
      if (layer.hidden && event.target.matches('[data-cm-view]') && ['ArrowLeft', 'ArrowRight'].includes(event.key)) { var tabs = Array.from(document.querySelectorAll('[data-cm-view]')); var index = tabs.indexOf(event.target); var target = tabs[(index + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length]; event.preventDefault(); go(target.dataset.cmView); target.focus(); showBuildWarnings(); }
    });
    var params = new URLSearchParams(window.location.search), context = {};
    QUERY_KEYS.forEach(function (key) { if (params.has(key)) context[key] = params.get(key); });
    var allowed = PAGE_VIEWS[pageType()] || PAGE_VIEWS.channels;
    currentView = allowed[0];
    var initialView = params.get('view');
    go(allowed.indexOf(initialView) !== -1 ? initialView : allowed[0], context);
    showBuildWarnings();
  }
  window.CMPackagePolicy = {key: PACKAGE_POLICY_KEY, read: loadState, affected: affectedPackages, compareVersions: compareVersions, requiresRebuild: requiresRebuild};
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
