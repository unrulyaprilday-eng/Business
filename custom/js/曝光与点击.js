(function () {
  'use strict';
  function ready() {
    var ids = ['atPanel', 'atCreate', 'atQueryStart', 'atQueryEnd', 'atQueryReset', 'atQueryError', 'atFilterActivity', 'atFilterState', 'atCount', 'atRows', 'atPrev', 'atNext', 'atPageText', 'atCreateDialog', 'atForm', 'atActivity', 'atEntryOptions', 'atStart', 'atEnd', 'atError', 'atCreateCancel', 'atCreateClose', 'atStopDialog', 'atStopTitle', 'atStopText', 'atStopConfirm', 'atStopCancel', 'atStopClose', 'atMessage'];
    var ui = {};
    if (!ids.every(function (id) { ui[id] = document.getElementById(id); return !!ui[id]; })) return;
    var storageKey = 'business.activity-tracking.v1';
    var welcomeId = 'activity:legacy:welcome-bonus', welcomeName = '新客礼包';
    var stateNames = { upcoming: '待开始', active: '统计中', ended: '已结束', stopped: '提前结束', cancelled: '已取消' };
    var records = [], activities = [], activityIndex = new Map(), writable = true, sourceError = '';
    var page = 1, pageSize = 10, mutationBusy = false, collapsedActivities = Object.create(null);
    var pendingStop = null, createTrigger = null, stopTrigger = null, repeatUnavailable = '';
    // Existing v1 records are retained as historical snapshots, never offered as new bindings.
    var legacyActivities = {
      'first-deposit': { name: '新客礼包', entries: [
        { id: 'home-popup', name: '首页首充弹窗', kind: 'entry', target: '充值页' },
        { id: 'new-user-card', name: '新人列表首充卡', kind: 'entry', target: '首充详情页' },
        { id: 'activity-detail', name: '首充详情页 · 页面到达', kind: 'page', exposureOnly: true },
        { id: 'activity-detail-recharge', name: '首充详情页 · 去充值', kind: 'page', button: '去充值' }
      ] },
      'check-in': { name: '签到挑战', entries: [
        { id: 'home-banner', name: '首页签到横幅', kind: 'entry', target: '签到活动页' },
        { id: 'activity-list', name: '活动列表签到卡', kind: 'entry', target: '签到活动页' },
        { id: 'activity-detail', name: '签到活动页 · 页面到达', kind: 'page', exposureOnly: true },
        { id: 'activity-detail-check-in', name: '签到活动页 · 立即签到', kind: 'page', button: '立即签到' }
      ] },
      'weekend-tournament': { name: '周末锦标赛', entries: [
        { id: 'home-banner', name: '首页赛事横幅', kind: 'entry', target: '锦标赛活动页' },
        { id: 'activity-list', name: '活动列表赛事卡', kind: 'entry', target: '锦标赛活动页' },
        { id: 'activity-detail', name: '锦标赛活动页 · 页面到达', kind: 'page', exposureOnly: true },
        { id: 'activity-detail-register', name: '锦标赛活动页 · 立即报名', kind: 'page', button: '立即报名' }
      ] }
    };
    function activityFor(id) { return activityIndex.get(id); }
    function entryFor(activity, id) { return activity && activity.entries.find(function (entry) { return entry.id === id; }); }
    function localDate(date) { return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0'); }
    function dateTime(value, afterDay) { var parts = value.split('-').map(Number); return new Date(parts[0], parts[1] - 1, parts[2] + (afterDay ? 1 : 0)).getTime(); }
    function validDate(value) { return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && localDate(new Date(dateTime(value, false))) === value; }
    function stateOf(task) {
      if (task.closedState) return task.closedState;
      if (Date.now() < dateTime(task.start, false)) return 'upcoming';
      return Date.now() >= dateTime(task.end, true) ? 'ended' : 'active';
    }
    function message(text) { ui.atMessage.textContent = text; }
    function error(text) { ui.atError.textContent = text; ui.atError.hidden = !text; }
    function snapshot(activity, entry) { return { eventKind: entry.eventKind === 'close' ? 'close' : 'click', activitySnapshot: { id: activity.id, name: activity.name }, objectSnapshot: Object.assign({}, entry) }; }
    function taskActivity(task) { return task.activitySnapshot; }
    function taskEntry(task) { return task.objectSnapshot; }
    function targetFor(entry, activity) {
      if (entry.exposureOnly) return entry.source || '全部来源';
      if (entry.eventKind === 'close' && entry.closeType === 'popup') return '推广弹窗 · ' + entry.name;
      return entry.kind === 'entry' ? entry.target : activity.name;
    }
    function denominatorName(entry) { return entry.eventKind === 'close' ? '关闭控件可见人数' : entry.kind === 'entry' ? '入口可见人数' : entry.exposureOnly ? '页面到达人数' : '页面按钮可见人数'; }
    function objectLabel(entry) {
      if (entry.eventKind === 'close') return entry.closeType === 'popup' ? '弹窗关闭 · ' + entry.name : '活动页关闭';
      return entry.kind === 'entry' ? '入口点击 · ' + entry.name : entry.exposureOnly ? '页面到达' : '页面按钮 · ' + entry.button;
    }
    function sample(id, entry, exposure, clicks, start, end) {
      start = start || '2026-11-16'; end = end || '2026-11-22';
      return Object.assign({ id: id, activity: welcomeId, entry: entry.id, start: start, end: end, exposure: exposure, clicks: clicks, demo: true, collectionStart: dateTime(start, false), closedState: null }, snapshot({ id: welcomeId, name: welcomeName }, entry));
    }
    // Immutable historical results survive unbinding, deletion and configuration renaming.
    var samples = [
      sample('demo-welcome-home', { id: 'home:welcome-bonus', name: '首页快捷图标 · 新客礼包', kind: 'entry', target: welcomeName }, 800, 96),
      sample('demo-welcome-promo', { id: 'popup:welcome-promo', name: '推广弹窗 · 新客礼包推广图', kind: 'entry', target: welcomeName }, 1000, 180),
      sample('demo-welcome-arrival', { id: 'page:all', name: '活动页 · 页面到达', kind: 'page', exposureOnly: true }, 420, null),
      sample('demo-welcome-arrival-home', { id: 'page:source:home:welcome-bonus', name: '活动页 · 首页快捷图标', kind: 'page', exposureOnly: true, source: '首页快捷图标 · 新客礼包' }, 96, null),
      sample('demo-welcome-arrival-promo', { id: 'page:source:popup:welcome-promo', name: '活动页 · 推广弹窗', kind: 'page', exposureOnly: true, source: '推广弹窗 · 新客礼包推广图' }, 180, null),
      sample('demo-welcome-arrival-direct', { id: 'page:source:direct:welcome-direct', name: '活动页 · 直接弹出', kind: 'page', exposureOnly: true, source: '直接弹出 · 新客礼包活动页' }, 160, null),
      sample('demo-welcome-recharge', { id: 'page:button:recharge', name: '活动页 · 去充值', kind: 'page', button: '去充值' }, 300, 75),
      sample('demo-welcome-home-prior', { id: 'home:welcome-bonus', name: '首页快捷图标 · 新客礼包', kind: 'entry', target: welcomeName }, 100, 15, '2026-11-09', '2026-11-15'),
      sample('demo-welcome-close-promo', { id: 'page:close:popup:welcome-promo', name: '新客礼包推广图弹窗', kind: 'page', eventKind: 'close', closeType: 'popup', sourceId: 'popup:welcome-promo' }, 360, 54)
    ];
    function queryRange() {
      var start = ui.atQueryStart.value, end = ui.atQueryEnd.value, text = '';
      if ((start && !validDate(start)) || (end && !validDate(end))) text = '请选择有效日期。';
      else if (start && end && start > end) text = '结束日期不得早于开始日期。';
      ui.atQueryError.textContent = text; ui.atQueryError.hidden = !text;
      ui.atQueryStart.setAttribute('aria-invalid', String(!!text)); ui.atQueryEnd.setAttribute('aria-invalid', String(!!text));
      return text ? null : { start: start ? dateTime(start, false) : -Infinity, end: end ? dateTime(end, true) : Infinity };
    }
    function overlapsQuery(task, range) {
      // Cancelled tasks retain their planned dates for management discovery; stopped tasks end at the actual stop time.
      var start = task.closedState === 'cancelled' ? dateTime(task.start, false) : Math.max(dateTime(task.start, false), task.collectionStart);
      var end = dateTime(task.end, true);
      if (task.closedState === 'stopped' && Number.isFinite(task.closedAt)) end = Math.min(end, task.closedAt);
      return start < end && start < range.end && end > range.start;
    }
    function demoMetrics(range) {
      // Fixed account cohorts describe repeat visits on two of the seven local dates, rather than scaling aggregate totals.
      // Home arrivals 1..96 and promo arrivals 81..260 overlap by 16 accounts; direct 261..420 makes 420 in all.
      // Only transient account sets are allocated per query; no event log is kept in memory or browser storage.
      var sets = Object.create(null), result = Object.create(null), dayStarts = [];
      samples.forEach(function (task) { sets[task.id] = { exposure: new Set(), clicks: new Set() }; });
      for (var day = 0; day < 7; day++) dayStarts.push(new Date(2026, 10, 16 + day).getTime());
      function inside(time) { return time >= range.start && time < range.end; }
      function arrival(account, time, sourceId) {
        if (inside(time)) { sets['demo-welcome-arrival'].exposure.add(account); sets[sourceId].exposure.add(account); }
        if (account <= 300 && inside(time + 60000)) sets['demo-welcome-recharge'].exposure.add(account);
        if (account <= 75 && inside(time + 120000)) sets['demo-welcome-recharge'].clicks.add(account);
      }
      function visits(first, last, arrivedLast, hour, entryId, sourceId) {
        for (var account = first; account <= last; account++) {
          var firstDay = (account - first) % 7;
          for (var visit = 0; visit < 2; visit++) {
            var time = dayStarts[(firstDay + visit * 2) % 7] + hour * 3600000;
            if (entryId && inside(time)) sets[entryId].exposure.add(account);
            if (account > arrivedLast) continue;
            // An entrance click counts only after visible exposure and a successful target-page open, one minute later.
            if (entryId && inside(time + 60000)) sets[entryId].clicks.add(account);
            arrival(account, time + 60000, sourceId);
          }
        }
      }
      visits(1, 800, 96, 9, 'demo-welcome-home', 'demo-welcome-arrival-home');
      visits(81, 1080, 260, 10, 'demo-welcome-promo', 'demo-welcome-arrival-promo');
      visits(261, 420, 420, 11, null, 'demo-welcome-arrival-direct');
      var prior = sets['demo-welcome-home-prior'];
      for (var priorAccount = 1; priorAccount <= 100; priorAccount++) {
        var priorFirstDay = (priorAccount - 1) % 7;
        for (var priorVisit = 0; priorVisit < 2; priorVisit++) {
          var priorTime = dateTime('2026-11-09', false) + ((priorFirstDay + priorVisit * 2) % 7) * 86400000 + 9 * 3600000;
          if (inside(priorTime)) prior.exposure.add(priorAccount);
          if (priorAccount <= 15 && inside(priorTime + 60000)) prior.clicks.add(priorAccount);
        }
      }
      var closeSample = sets['demo-welcome-close-promo'];
      for (var closeAccount = 1; closeAccount <= 360; closeAccount++) {
        var closeDay = (closeAccount - 1) % 7, closeTime = dateTime('2026-11-16', false) + closeDay * 86400000 + 11 * 3600000;
        if (inside(closeTime)) closeSample.exposure.add(closeAccount);
        if (closeAccount <= 54 && inside(closeTime + 120000)) closeSample.clicks.add(closeAccount);
      }
      samples.forEach(function (task) {
        var accounts = sets[task.id], clicks = 0;
        accounts.clicks.forEach(function (account) { if (accounts.exposure.has(account)) clicks++; });
        result[task.id] = { exposure: accounts.exposure.size, clicks: taskEntry(task).exposureOnly ? null : clicks };
      });
      return result;
    }
    function readTask(task) {
      if (!task || typeof task.id !== 'string' || !task.id || typeof task.activity !== 'string' || !task.activity || typeof task.entry !== 'string' || !task.entry || !validDate(task.start) || !validDate(task.end) || task.start > task.end || task.demo !== false || task.exposure !== 0 || (task.clicks !== 0 && task.clicks !== null) || !Number.isFinite(task.collectionStart) || task.collectionStart < dateTime(task.start, false) || task.collectionStart >= dateTime(task.end, true) || (task.createdAt !== undefined && !Number.isFinite(task.createdAt)) || (task.closedState && ['stopped', 'cancelled'].indexOf(task.closedState) === -1) || (task.closedAt !== undefined && !Number.isFinite(task.closedAt)) || (task.closedState === 'stopped' && Number.isFinite(task.closedAt) && task.closedAt < task.collectionStart)) throw new Error('Invalid task');
      var activity = task.activitySnapshot, entry = task.objectSnapshot;
      if (activity || entry) {
        if (!activity || activity.id !== task.activity || typeof activity.name !== 'string' || !activity.name || !entry || entry.id !== task.entry || typeof entry.name !== 'string' || !entry.name || ['entry', 'page'].indexOf(entry.kind) === -1 || (entry.kind === 'entry' && typeof entry.target !== 'string') || (entry.kind === 'page' && !entry.exposureOnly && entry.eventKind !== 'close' && typeof entry.button !== 'string') || (entry.eventKind === 'close' && (!/^page:close:/.test(entry.id) || typeof entry.sourceId !== 'string' || !entry.sourceId || ['popup', 'page'].indexOf(entry.closeType) === -1)) || task.eventKind !== undefined && task.eventKind !== 'click' && task.eventKind !== 'close' || task.eventKind === 'close' !== (entry.eventKind === 'close') || task.clicks !== (entry.exposureOnly ? null : 0)) throw new Error('Invalid snapshot');
        return task;
      }
      var old = legacyActivities[task.activity], oldEntry = old && entryFor(old, task.entry);
      if (!oldEntry || task.clicks !== (oldEntry.exposureOnly ? null : 0)) throw new Error('Invalid legacy task');
      return Object.assign({}, task, snapshot({ id: task.activity, name: old.name }, oldEntry));
    }
    function readStored() {
      var raw = localStorage.getItem(storageKey), parsed = raw === null ? [] : JSON.parse(raw);
      if (!Array.isArray(parsed)) throw new Error('Invalid tasks');
      var tasks = parsed.map(readTask);
      if (new Set(tasks.map(function (task) { return task.id; })).size !== tasks.length) throw new Error('Duplicate tasks');
      return { raw: raw, tasks: tasks };
    }
    try {
      records = readStored().tasks;
    } catch (exception) {
      records = []; writable = false;
      message('本地任务读取失败，已保留原存储。当前展示历史示例，暂不可保存任务；请检查浏览器存储后刷新。');
    }
    function transaction(change) {
      function commit() {
        if (!writable) throw new Error('Storage unavailable');
        var stored = readStored(), result = change(stored.tasks);
        if (localStorage.getItem(storageKey) !== stored.raw) throw new Error('Storage changed');
        localStorage.setItem(storageKey, JSON.stringify(result.tasks)); records = result.tasks;
        return result;
      }
      // Cooperating tabs serialize read/validate/write; older browsers still re-read immediately before saving.
      if (window.navigator && window.navigator.locks && typeof window.navigator.locks.request === 'function') return window.navigator.locks.request(storageKey, commit);
      return Promise.resolve().then(commit);
    }
    function appendOption(select, value, label) { var option = document.createElement('option'); option.value = value; option.textContent = label; select.appendChild(option); }
    function refreshActivities() {
      activities = []; activityIndex = new Map(); sourceError = '';
      var options = [], bindings = [], home = null, homeInvalid = false;
      try {
        if (!window.PopupActivityOptions || !window.PopupTrackingSource) throw new Error('Source unavailable');
        options = window.PopupActivityOptions.getAll('click'); bindings = window.PopupTrackingSource.listBindings();
      } catch (exception) { sourceError = '活动或弹窗配置读取失败，历史任务和示例已保留，请检查配置存储后重新打开。'; }
      var known = new Map(options.map(function (option) { return [option.value, option]; }));
      function ensure(id) {
        var option = known.get(id); if (!option) return null;
        if (!activityIndex.has(id)) { var item = { id: id, name: option.label, entries: [] }; activities.push(item); activityIndex.set(id, item); }
        return activityIndex.get(id);
      }
      function entry(activity, item) { if (activity && !entryFor(activity, item.id)) activity.entries.push(item); }
      function source(activity, id, name) { entry(activity, { id: 'page:source:' + id, name: '活动页 · ' + name, kind: 'page', exposureOnly: true, source: name }); }
      function closeSource(activity, id, name, closeType) { entry(activity, { id: 'page:close:' + id, name: name, kind: 'page', eventKind: 'close', closeType: closeType, sourceId: id }); }
      // Map only documented activity shortcuts; account/security, wallet and other general features are excluded.
      var homeMappings = [['welcome-bonus', welcomeId, '新客礼包']];
      // A generic shortcut can only be attributed to an individual activity when its destination is unique.
      [['carnival', 'activity.carnival', '嘉年华'], ['weekly-card', 'activity.weekCard', '周卡'],
       ['check-in', 'activity.dailySign', '每日签到'], ['rank', 'activity.rank', '排行榜'],
       ['prize-wheel', 'activity.turntable', '幸运转盘']].forEach(function (shortcut) {
        var matches = options.filter(function (option) { return option.jumpPosition === shortcut[1]; });
        if (matches.length === 1) homeMappings.push([shortcut[0], matches[0].value, shortcut[2]]);
      });
      try {
        var homeRaw = localStorage.getItem('business.site-front.home-activity-shortcuts.v1');
        if (homeRaw !== null) {
          home = JSON.parse(homeRaw);
          if (!Array.isArray(home) || !home.every(function (item) { return item && typeof item.id === 'string' && typeof item.visible === 'boolean'; })) throw new Error('Invalid shortcuts');
        }
      } catch (exception) { homeInvalid = true; sourceError = '首页快捷图标配置读取失败，历史任务和示例已保留，请检查配置存储后重新打开。'; }
      homeMappings.forEach(function (mapping) {
        if (homeInvalid) return;
        var configured = home && home.find(function (item) { return item.id === mapping[0]; });
        if (configured && !configured.visible) return;
        // The editor restores default shortcuts omitted by older saved arrays, including an empty array.
        var activity = ensure(mapping[1]); if (!activity) return;
        var name = '首页快捷图标 · ' + mapping[2];
        entry(activity, { id: 'home:' + mapping[0], name: name, kind: 'entry', target: activity.name }); source(activity, 'home:' + mapping[0], name);
      });
      var rangeStart = validDate(ui.atStart.value) ? dateTime(ui.atStart.value, false) : dateTime(localDate(new Date()), false);
      var rangeEnd = validDate(ui.atEnd.value) ? dateTime(ui.atEnd.value, true) : rangeStart + 86400000;
      bindings.forEach(function (binding) {
        if (!binding || binding.enabled !== true || ['entry', 'direct'].indexOf(binding.mode) === -1 || typeof binding.popupId !== 'string') return;
        var begin = binding.start ? new Date(binding.start).getTime() : -Infinity, finish = binding.end ? new Date(binding.end).getTime() : Infinity;
        if ((!Number.isFinite(begin) && begin !== -Infinity) || (!Number.isFinite(finish) && finish !== Infinity) || begin > finish || begin >= rangeEnd || finish < Math.max(rangeStart, Date.now())) return;
        var activity = ensure(binding.activityId); if (!activity) return;
        if (binding.mode === 'entry') {
          var name = '推广弹窗 · ' + binding.name;
          entry(activity, { id: 'popup:' + binding.popupId, name: name, kind: 'entry', target: activity.name }); source(activity, 'popup:' + binding.popupId, name); closeSource(activity, 'popup:' + binding.popupId, binding.name, 'popup');
        } else { var directName = '直接弹出 · ' + binding.name; source(activity, 'direct:' + binding.popupId, directName); }
      });
      // An activity page can be measured independently of any configured delivery entrance.
      options.forEach(function (option) { ensure(option.value); });
      activities.forEach(function (activity) {
        entry(activity, { id: 'page:all', name: '活动页 · 页面到达（全部来源）', kind: 'page', exposureOnly: true });
        entry(activity, { id: 'page:close:activity', name: '活动页关闭', kind: 'page', eventKind: 'close', closeType: 'page', sourceId: 'activity' });
        // Only the known New Customer Gift recharge button is provided; no arbitrary buttons are invented.
        if (activity.id === welcomeId) entry(activity, { id: 'page:button:recharge', name: '活动页 · 去充值', kind: 'page', button: '去充值' });
        activity.entries.sort(function (a, b) { return a.kind === b.kind ? (a.id === 'page:all' ? -1 : b.id === 'page:all' ? 1 : 0) : a.kind === 'entry' ? -1 : 1; });
      });
      var previous = ui.atActivity.value;
      ui.atActivity.replaceChildren(); appendOption(ui.atActivity, '', '请选择活动');
      activities.forEach(function (activity) { appendOption(ui.atActivity, activity.id, activity.name); });
      ui.atActivity.value = activityFor(previous) ? previous : ''; renderFilterOptions();
    }
    function renderFilterOptions() {
      var selected = ui.atFilterActivity.value, all = new Map();
      records.concat(samples).forEach(function (task) { if (!all.has(task.activity)) all.set(task.activity, taskActivity(task).name); });
      ui.atFilterActivity.replaceChildren(); appendOption(ui.atFilterActivity, 'all', '全部活动');
      all.forEach(function (name, id) { appendOption(ui.atFilterActivity, id, name); }); ui.atFilterActivity.value = all.has(selected) ? selected : 'all';
    }
    function renderEntries(retainSelection) {
      var checked = retainSelection ? new Set(Array.from(ui.atEntryOptions.querySelectorAll('input:checked')).map(function (input) { return input.value; })) : new Set();
      ui.atEntryOptions.replaceChildren(); var activity = activityFor(ui.atActivity.value);
      if (!activity) { ui.atEntryOptions.textContent = '请先选择活动'; return; }
      ['entry', 'page'].forEach(function (kind) {
        var items = activity.entries.filter(function (item) { return item.kind === kind; }); if (!items.length) return;
        var group = document.createElement('fieldset'); group.className = 'at-option-group';
        var legend = document.createElement('legend'); legend.textContent = kind === 'entry' ? '入口效果' : '活动页面效果'; group.appendChild(legend);
        items.forEach(function (item) {
          var label = document.createElement('label'); label.className = 'at-entry-option';
          var input = document.createElement('input'); input.type = 'checkbox'; input.name = 'entries'; input.value = item.id; input.checked = checked.has(item.id);
          var text = document.createElement('span'); text.className = 'at-option-name'; text.textContent = item.eventKind === 'close' ? objectLabel(item) : item.name;
          label.append(input, text); group.appendChild(label);
        }); ui.atEntryOptions.appendChild(group);
      });
    }
    function cell(row, text, numeric) { var td = document.createElement('td'); td.textContent = text; if (numeric) td.className = 'at-num'; row.appendChild(td); return td; }
    function note(element, text, className) { var small = document.createElement('small'); small.className = className || 'at-object-note'; small.textContent = text; element.appendChild(small); }
    function renderTask(task, parent, metrics) {
      var item = taskEntry(task), state = stateOf(task), row = document.createElement('tr');
      var measured = task.demo ? metrics[task.id] : null;
      var name = objectLabel(item);
      row.dataset.taskId = task.id; row.dataset.activityId = task.activity; row.hidden = !!collapsedActivities[task.activity];
      var activityCell = cell(row, taskActivity(task).name); if (task.demo) note(activityCell, '示例', 'at-demo');
      cell(row, name);
      cell(row, targetFor(item, taskActivity(task)));
      var period = cell(row, task.start + ' 至 ' + task.end);
      if (task.closedAt) note(period, (state === 'cancelled' ? '取消于 ' : '停止于 ') + new Date(task.closedAt).toLocaleString('zh-CN', { hour12: false }), 'at-period-note');
      cell(row, measured ? measured.exposure.toLocaleString('zh-CN') : '—', true);
      cell(row, !measured || item.exposureOnly ? '—' : measured.clicks.toLocaleString('zh-CN'), true);
      var rate = cell(row, !measured || item.exposureOnly || measured.exposure === 0 ? '—' : (measured.clicks / measured.exposure * 100).toFixed(2) + '%', true);
      rate.title = item.eventKind === 'close' ? '明确关闭人数 ÷ 实际看到关闭控件的人数；空白点击不计入' : item.exposureOnly ? '页面到达按账号去重，不计算点击或点击率' : '有效点击人数 ÷ ' + denominatorName(item);
      var stateCell = cell(row, ''), badge = document.createElement('span'); badge.className = 'at-badge'; badge.dataset.state = state; badge.textContent = stateNames[state]; stateCell.appendChild(badge);
      var actions = cell(row, '');
      var history = document.createElement('button'); history.type = 'button'; history.className = 'at-link'; history.dataset.historyId = task.id; history.textContent = '记录'; actions.appendChild(history);
      if (!task.demo && (state === 'active' || state === 'upcoming')) {
        var button = document.createElement('button'); button.type = 'button'; button.className = 'at-link'; button.dataset.taskId = task.id; button.textContent = state === 'upcoming' ? '取消任务' : '提前结束'; actions.appendChild(button);
      }
      parent.appendChild(row);
    }
    function renderActivityGroup(activityId, tasks, totalCount, parent) {
      var row = document.createElement('tr'), heading = document.createElement('td');
      row.className = 'at-activity-group'; row.dataset.activityGroup = activityId; row.hidden = false; heading.colSpan = 9;
      var toggle = document.createElement('button'), caret = document.createElement('span'), name = document.createElement('span'), count = document.createElement('span');
      var collapsed = !!collapsedActivities[activityId];
      toggle.type = 'button'; toggle.className = 'at-group-toggle'; toggle.dataset.activityId = activityId;
      toggle.setAttribute('aria-expanded', String(!collapsed)); toggle.title = collapsed ? '展开活动任务' : '收起活动任务';
      caret.className = 'at-group-caret'; caret.setAttribute('aria-hidden', 'true');
      name.className = 'at-group-name'; name.textContent = taskActivity(tasks[0]).name;
      count.className = 'at-group-count'; count.textContent = totalCount + ' 个统计任务';
      toggle.append(caret, name, count); heading.appendChild(toggle); row.appendChild(heading); parent.appendChild(row);
    }
    function render() {
      var range = queryRange();
      if (!range) {
        var invalid = document.createElement('tr'), invalidCell = cell(invalid, '请调整查询日期'); invalidCell.colSpan = 9; invalidCell.className = 'at-empty';
        ui.atRows.replaceChildren(invalid); ui.atCount.textContent = '—'; ui.atPageText.textContent = '—'; ui.atPrev.disabled = true; ui.atNext.disabled = true; return;
      }
      var metrics = demoMetrics(range);
      var visible = records.concat(samples).filter(function (task) {
        var state = stateOf(task);
        return (ui.atFilterActivity.value === 'all' || ui.atFilterActivity.value === task.activity) && (ui.atFilterState.value === 'all' || ui.atFilterState.value === state) && overlapsQuery(task, range);
      });
      function compareTasks(a, b) {
        return (Number.isFinite(b.createdAt) ? b.createdAt : b.collectionStart) - (Number.isFinite(a.createdAt) ? a.createdAt : a.collectionStart) ||
          dateTime(b.start, false) - dateTime(a.start, false) || b.id.localeCompare(a.id);
      }
      visible.sort(compareTasks);
      var count = visible.length, pages = Math.max(1, Math.ceil(count / pageSize)); page = Math.max(1, Math.min(page, pages));
      var fragment = document.createDocumentFragment();
      var pageTasks = visible.slice((page - 1) * pageSize, page * pageSize), groups = new Map(), groupCounts = new Map();
      visible.forEach(function (task) { groupCounts.set(task.activity, (groupCounts.get(task.activity) || 0) + 1); });
      pageTasks.forEach(function (task) { if (!groups.has(task.activity)) groups.set(task.activity, []); groups.get(task.activity).push(task); });
      Array.from(groups.keys()).forEach(function (id) {
        var tasks = groups.get(id); renderActivityGroup(id, tasks, groupCounts.get(id), fragment);
        tasks.forEach(function (task) { renderTask(task, fragment, metrics); });
      });
      if (!count) { var row = document.createElement('tr'), empty = cell(row, '暂无符合条件的统计任务'); empty.colSpan = 9; empty.className = 'at-empty'; fragment.appendChild(row); }
      ui.atRows.replaceChildren(fragment); ui.atCount.textContent = '共 ' + count + ' 个统计任务，' + new Set(visible.map(function (task) { return task.activity; })).size + ' 个活动'; ui.atPageText.textContent = page + ' / ' + pages + ' 页'; ui.atPrev.disabled = page <= 1; ui.atNext.disabled = page >= pages;
    }
    function show(dialog) { dialog.hidden = false; try { dialog.showModal(); } catch (exception) { dialog.hidden = true; throw exception; } }
    function setBusy(value) {
      mutationBusy = value; ui.atCreate.disabled = value;
      Array.from(ui.atForm.elements).forEach(function (element) { element.disabled = value; });
      ui.atCreateClose.disabled = value; ui.atCreateCancel.disabled = value; ui.atStopConfirm.disabled = value; ui.atStopClose.disabled = value; ui.atStopCancel.disabled = value;
    }
    function closeCreate(force) { if (!mutationBusy || force === true) ui.atCreateDialog.close(); }
    function closeStop(force) { if (!mutationBusy || force === true) ui.atStopDialog.close(); }
    [ui.atCreateDialog, ui.atStopDialog].forEach(function (dialog) { dialog.addEventListener('cancel', function (event) { if (mutationBusy) event.preventDefault(); }); });
    function openCreate(repeated) {
      if (mutationBusy) return;
      createTrigger = document.activeElement; ui.atForm.reset(); repeatUnavailable = '';
      ui.atStart.min = localDate(new Date()); ui.atEnd.min = ui.atStart.min; ui.atStart.value = ui.atStart.min; ui.atEnd.value = ui.atStart.min;
      if (repeated) {
        var nextDay = localDate(new Date(dateTime(repeated.end, true)));
        ui.atStart.value = nextDay > ui.atStart.min ? nextDay : ui.atStart.min; ui.atEnd.min = ui.atStart.value; ui.atEnd.value = ui.atStart.value;
      }
      refreshActivities();
      if (repeated) {
        var current = activityFor(repeated.activity), item = entryFor(current, repeated.entry);
        ui.atActivity.value = current ? current.id : '';
        if (!current || !item) repeatUnavailable = '原任务的活动或统计对象已失效，无法再次统计：' + taskActivity(repeated).name + ' · ' + taskEntry(repeated).name + '。请明确选择当前有效的活动和对象后创建。';
      }
      renderEntries();
      if (repeated && !repeatUnavailable) Array.from(ui.atEntryOptions.querySelectorAll('input')).forEach(function (input) { input.checked = input.value === repeated.entry; });
      error(sourceError || repeatUnavailable);
      try { show(ui.atCreateDialog); ui.atActivity.focus(); } catch (exception) { message('无法打开新增任务窗口，请刷新后重试。'); }
    }
    ui.atCreate.addEventListener('click', function () { openCreate(null); });
    ui.atActivity.addEventListener('change', function () { repeatUnavailable = ''; renderEntries(); error(sourceError); });
    ui.atEntryOptions.addEventListener('change', function () { repeatUnavailable = ''; error(sourceError); });
    function refreshDatedEntries() { refreshActivities(); renderEntries(true); error(sourceError || repeatUnavailable); }
    ui.atStart.addEventListener('change', function () { ui.atEnd.min = ui.atStart.value || localDate(new Date()); refreshDatedEntries(); });
    ui.atEnd.addEventListener('change', refreshDatedEntries);
    ui.atCreateCancel.addEventListener('click', closeCreate); ui.atCreateClose.addEventListener('click', closeCreate);
    ui.atCreateDialog.addEventListener('close', function () { ui.atCreateDialog.hidden = true; ui.atForm.reset(); renderEntries(); error(''); if (createTrigger && createTrigger.isConnected) createTrigger.focus(); });
    ui.atForm.addEventListener('submit', function (event) {
      event.preventDefault(); if (mutationBusy) return; error(''); var activity = activityFor(ui.atActivity.value);
      var entries = Array.from(ui.atEntryOptions.querySelectorAll('input:checked')).map(function (input) { return input.value; });
      var start = ui.atStart.value, end = ui.atEnd.value;
      if (sourceError || repeatUnavailable) { error(sourceError || repeatUnavailable); return; } if (!activity) { error('请选择活动。'); return; }
      if (!entries.length) { error('请至少选择一个统计对象。'); return; }
      if (!entries.every(function (id) { return !!entryFor(activity, id); })) { error('统计对象已变化，请重新选择活动。'); return; }
      if (!validDate(start) || !validDate(end)) { error('请选择有效的开始日期和结束日期。'); return; }
      if (start < localDate(new Date())) { error('开始日期不得早于今天；统计任务不补采历史数据。'); return; }
      if (end < start) { error('结束日期不得早于开始日期。'); return; }
      // Validate against current saved bindings without discarding selections on a failed save.
      var chosen = entries.map(function (id) { return JSON.stringify(entryFor(activity, id)); });
      refreshActivities(); var current = activityFor(activity.id);
      if (sourceError || !current || current.name !== activity.name || entries.some(function (id, index) { return JSON.stringify(entryFor(current, id)) !== chosen[index]; })) { error(sourceError || '活动配置已变化，请重新选择活动和统计对象。'); return; }
      setBusy(true);
      transaction(function (latest) {
        // The lock may have waited behind another tab: dates and source bindings are validated again at commit time.
        var commitTime = Date.now();
        if (start < localDate(new Date(commitTime))) throw new Error('Draft expired');
        refreshActivities(); var live = activityFor(activity.id);
        if (sourceError || !live || live.name !== activity.name || entries.some(function (id, index) { return JSON.stringify(entryFor(live, id)) !== chosen[index]; })) throw new Error('Bindings changed');
        if (!window.ActivityTrackingHistory || typeof window.ActivityTrackingHistory.conflicts !== 'function') throw new Error('History unavailable');
        var collectionStart = Math.max(commitTime, dateTime(start, false));
        var overlaps = window.ActivityTrackingHistory.conflicts(latest.concat(samples), activity.id, entries, collectionStart, dateTime(end, true));
        if (overlaps.length) {
          var conflict = new Error('Conflicting tasks');
          conflict.detail = '未创建任何任务，以下对象已存在重叠任务：' + overlaps.map(function (task) { return taskEntry(task).name + '（' + task.start + ' 至 ' + task.end + (task.closedState === 'stopped' ? '，提前结束于 ' + new Date(task.closedAt).toLocaleString('zh-CN', { hour12: false }) : '') + '）'; }).join('；') + '。请调整对象或日期。';
          throw conflict;
        }
        var usedIds = new Set(latest.concat(samples).map(function (task) { return task.id; }));
        var next = entries.map(function (entryId, index) {
          var item = entryFor(live, entryId), id = 'task-' + commitTime + '-' + index + '-' + Math.random().toString(36).slice(2, 9), suffix = 0;
          while (usedIds.has(id)) id = 'task-' + commitTime + '-' + index + '-' + (++suffix);
          usedIds.add(id);
          return Object.assign({ id: id, activity: live.id, entry: entryId, start: start, end: end, exposure: 0, clicks: item.exposureOnly ? null : 0, demo: false, createdAt: commitTime, collectionStart: collectionStart, closedState: null }, snapshot(live, item));
        });
        return { tasks: next.concat(latest), count: next.length };
      }).then(function (result) {
        page = 1; renderFilterOptions(); ui.atFilterActivity.value = 'all'; ui.atFilterState.value = 'all'; ui.atQueryStart.value = ''; ui.atQueryEnd.value = ''; render(); closeCreate(true); message('已创建 ' + result.count + ' 个独立统计任务。');
      }).catch(function (exception) {
        error(exception.detail || (exception.message === 'Bindings changed' ? '活动配置已变化，草稿已保留。请重新确认活动和统计对象。' : exception.message === 'Draft expired' ? '开始日期已过期，草稿已保留，请调整日期。' : '保存失败，草稿已保留。请检查本地任务数据和浏览器存储后重试。'));
      }).then(function () { setBusy(false); });
    });
    ui.atRows.addEventListener('click', function (event) {
      var groupButton = event.target.closest('button[data-activity-id]');
      if (groupButton) {
        var activityId = groupButton.dataset.activityId;
        collapsedActivities[activityId] = !collapsedActivities[activityId];
        var collapsed = !!collapsedActivities[activityId];
        groupButton.setAttribute('aria-expanded', String(!collapsed)); groupButton.title = collapsed ? '展开活动任务' : '收起活动任务';
        Array.from(ui.atRows.children).forEach(function (row) { if (row.dataset.activityId === activityId) row.hidden = collapsed; });
        return;
      }
      var historyButton = event.target.closest('button[data-history-id]');
      if (historyButton) {
        try { records = readStored().tasks; }
        catch (exception) { message('本地任务读取失败，当前记录按已读取快照展示，原存储已保留。'); }
        try {
          var historical = records.concat(samples).find(function (item) { return item.id === historyButton.dataset.historyId; });
          if (!historical) { render(); message('该任务已在其他页面变化，请重新选择记录。'); return; }
          window.ActivityTrackingHistory.open({ task: historical, tasks: records.concat(samples), trigger: historyButton, onRepeat: openCreate });
        } catch (exception) { message('无法读取任务记录，原存储已保留。请检查本地任务数据后重试。'); }
        return;
      }
      var button = event.target.closest('button[data-task-id]'); if (!button) return;
      try { records = readStored().tasks; } catch (exception) { message('本地任务读取失败，原存储已保留，暂不可操作。'); return; }
      var task = records.find(function (item) { return item.id === button.dataset.taskId; }); if (!task) return;
      var state = stateOf(task); if (state !== 'upcoming' && state !== 'active') { render(); return; }
      pendingStop = task.id; stopTrigger = button; ui.atStopTitle.textContent = state === 'upcoming' ? '取消统计任务' : '提前结束统计'; ui.atStopConfirm.textContent = state === 'upcoming' ? '确认取消任务' : '确认提前结束';
      ui.atStopText.textContent = taskActivity(task).name + ' · ' + taskEntry(task).name + (state === 'upcoming' ? '：取消后不再开始采集，任务记录保留。' : '：结束后立即停止采集，已产生的数据和任务记录保留。');
      try { show(ui.atStopDialog); ui.atStopCancel.focus(); } catch (exception) { pendingStop = null; message('无法打开确认窗口，请刷新后重试。'); }
    });
    ui.atStopCancel.addEventListener('click', closeStop); ui.atStopClose.addEventListener('click', closeStop);
    ui.atStopDialog.addEventListener('close', function () { ui.atStopDialog.hidden = true; pendingStop = null; if (stopTrigger && stopTrigger.isConnected) stopTrigger.focus(); else ui.atCreate.focus(); });
    ui.atStopConfirm.addEventListener('click', function () {
      if (mutationBusy || !pendingStop) return;
      var stopId = pendingStop; setBusy(true);
      transaction(function (latest) {
        var task = latest.find(function (item) { return item.id === stopId; });
        if (!task) return { tasks: latest, unchanged: true };
        var state = stateOf(task);
        if (state !== 'upcoming' && state !== 'active') return { tasks: latest, unchanged: true };
        var closedState = state === 'upcoming' ? 'cancelled' : 'stopped', closedAt = Date.now();
        return { tasks: latest.map(function (item) { return item.id === stopId ? Object.assign({}, item, { closedState: closedState, closedAt: closedAt }) : item; }), closedState: closedState };
      }).then(function (result) {
        closeStop(true); render(); message(result.unchanged ? '该任务已经结束或已移除，无需再次操作。' : result.closedState === 'cancelled' ? '已取消待开始任务，记录已保留。' : '已提前结束统计，现有数据已保留。'); ui.atCreate.focus();
      }).catch(function () { ui.atStopText.textContent = '保存失败，任务仍保持原状态。请检查浏览器本地存储后重试，或取消本次操作。';
      }).then(function () { setBusy(false); });
    });
    function filterChanged() { page = 1; render(); }
    ui.atFilterActivity.addEventListener('change', filterChanged); ui.atFilterState.addEventListener('change', filterChanged);
    ui.atQueryStart.addEventListener('change', filterChanged); ui.atQueryEnd.addEventListener('change', filterChanged);
    ui.atQueryReset.addEventListener('click', function () { ui.atQueryStart.value = ''; ui.atQueryEnd.value = ''; filterChanged(); });
    ui.atPrev.addEventListener('click', function () { if (page > 1) { page--; render(); } });
    ui.atNext.addEventListener('click', function () { page++; render(); });
    window.addEventListener('storage', function (event) {
      if (event.key !== storageKey && event.key !== null) return;
      try { records = readStored().tasks; renderFilterOptions(); render(); }
      catch (exception) { message('其他页面的任务存储无法读取，当前记录已保留，暂不更新列表。'); }
    });
    ui.atPanel.hidden = false; refreshActivities(); renderEntries(); render(); if (sourceError && writable) message(sourceError);
    var lastDay = localDate(new Date()); window.setInterval(function () { var today = localDate(new Date()); if (today !== lastDay && !ui.atStopDialog.open && !ui.atCreateDialog.open) { lastDay = today; render(); } }, 30000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready); else ready();
})();
