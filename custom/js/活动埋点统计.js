(function () {
  'use strict';
  function ready() {
    var ids = ['atPanel', 'atCreate', 'atSourceAnalysis', 'atQueryStart', 'atQueryEnd', 'atQueryReset', 'atQueryError', 'atFilterActivity', 'atFilterState', 'atCount', 'atRows', 'atPrev', 'atNext', 'atPageText', 'atCreateDialog', 'atForm', 'atActivity', 'atEntryOptions', 'atStart', 'atEnd', 'atError', 'atCreateCancel', 'atCreateClose', 'atStopDialog', 'atStopTitle', 'atStopText', 'atStopConfirm', 'atStopCancel', 'atStopClose', 'atMessage', 'atDetailDialog', 'atDetailTitle', 'atDetailScope', 'atDetailClickRows', 'atDetailCloseRows', 'atDetailTaskCount', 'atDetailTaskRows', 'atDetailClose', 'atDetailDone', 'atSourceDialog', 'atSourceScope', 'atSourcePosition', 'atSourceRows', 'atSourceClose', 'atSourceDone'];
    var ui = {};
    if (!ids.every(function (id) { ui[id] = document.getElementById(id); return !!ui[id]; })) return;
    var storageKey = 'business.activity-tracking.v1';
    var welcomeId = 'activity:legacy:welcome-bonus', welcomeName = '新客礼包';
    var catalog = window.ActivityTrackingCatalog;
    if (!catalog) return;
    var scenarios = [
      { id: 'activity:legacy:flash-rebate', name: '打码赠金（Flash Rebate）', key: 'game', button: '流水任务 Go', target: '活动游戏', reach: 480, clicks: 180, visits: 160, actions: 120, joined: 79 },
      { id: 'activity:static:lucky-wheel', name: '幸运转盘', key: 'wheel', button: '开始抽奖', target: '抽奖结果', reach: 350, clicks: 170, visits: 146, actions: 103, joined: 98 },
      { id: 'activity:bargain:free-cash-prototype', name: '砍一刀（Free Cash）', key: 'bargain', button: '使用砍刀', target: '砍刀使用结果', reach: 260, clicks: 122, visits: 110, actions: 89, joined: 84 }
    ];
    var stateNames = { upcoming: '待开始', active: '统计中', ended: '已结束', stopped: '提前结束', cancelled: '已取消', mixed: '部分结束' };
    var records = [], activities = [], activityIndex = new Map(), writable = true, sourceError = '';
    var page = 1, pageSize = 10, mutationBusy = false, collapsedActivities = Object.create(null), summaryIndex = Object.create(null), currentMetrics = Object.create(null);
    var pendingStop = null, createTrigger = null, stopTrigger = null, repeatUnavailable = '', activeDetailId = null, activeDetailTrigger = null;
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
      return entry.kind === 'entry' ? entry.target : entry.target || activity.name;
    }
    function denominatorName(entry) { return entry.eventKind === 'close' ? '关闭控件可见账号数' : entry.kind === 'entry' ? '入口可见账号数' : entry.exposureOnly ? '页面到达账号数' : '页面按钮可见账号数'; }
    function objectLabel(entry) {
      if (entry.eventKind === 'close') return entry.closeType === 'popup' ? '弹窗关闭 · ' + entry.name : '活动页关闭';
      return entry.kind === 'entry' ? '入口点击 · ' + entry.name : entry.exposureOnly ? '页面到达' : '页面按钮 · ' + entry.button;
    }
    function objectKind(entry) {
      if (entry.eventKind === 'close') return entry.closeType === 'popup' ? '弹窗关闭' : '活动页关闭';
      return entry.kind === 'entry' ? '入口点击' : entry.exposureOnly ? '页面到达' : '功能按钮';
    }
    function objectDetail(entry) {
      if (entry.eventKind === 'close') return '关闭控件点击';
      if (entry.kind === 'entry') return entry.name;
      return entry.exposureOnly ? '活动页内容显示' : entry.button;
    }
    function sample(id, entry, exposure, clicks, start, end, activity) {
      start = start || '2026-11-16'; end = end || '2026-11-22';
      activity = activity || { id: welcomeId, name: welcomeName };
      return Object.assign({ id: id, activity: activity.id, entry: entry.id, start: start, end: end, exposure: exposure, clicks: clicks, demo: true, collectionStart: dateTime(start, false), closedState: null }, snapshot({ id: activity.id, name: activity.name }, entry));
    }
    // Immutable historical results survive unbinding, deletion and configuration renaming.
    var samples = [
      sample('demo-welcome-home', { id: 'home:welcome-bonus', name: '首页快捷入口 · 新客礼包', kind: 'entry', position: '首页快捷入口', target: welcomeName }, 1600, 240),
      sample('demo-welcome-promo', { id: 'popup:welcome-promo', name: '新客礼包推广图', kind: 'entry', position: '弹窗-引导图', target: welcomeName }, 2000, 440),
      sample('demo-welcome-promotion', { id: 'promotion:welcome-bonus', name: 'Promotion 列表 · 新客礼包', kind: 'entry', position: 'Promotion 列表', target: welcomeName }, 1000, 200),
      sample('demo-welcome-banner', { id: 'banner:welcome-bonus', name: 'Banner · 新客礼包', kind: 'entry', position: 'Banner', target: welcomeName }, 800, 300),
      sample('demo-welcome-arrival', { id: 'page:all', name: '活动页 · 页面到达', kind: 'page', exposureOnly: true }, 1272, null),
      sample('demo-welcome-arrival-home', { id: 'page:source:home:welcome-bonus', name: '活动页 · 首页快捷入口', kind: 'page', exposureOnly: true, source: '首页快捷入口 · 新客礼包', sourceId: 'home:welcome-bonus', position: '首页快捷入口' }, 192, null),
      sample('demo-welcome-arrival-promo', { id: 'page:source:popup:welcome-promo', name: '活动页 · 弹窗引导图', kind: 'page', exposureOnly: true, source: '弹窗引导图 · 新客礼包推广图', sourceId: 'popup:welcome-promo', position: '弹窗-引导图' }, 360, null),
      sample('demo-welcome-arrival-direct', { id: 'page:source:direct:welcome-direct', name: '活动页 · 弹窗直接活动', kind: 'page', exposureOnly: true, source: '弹窗直接活动 · 新客礼包', sourceId: 'direct:welcome-direct', position: '弹窗-直接活动' }, 320, null),
      sample('demo-welcome-arrival-promotion', { id: 'page:source:promotion:welcome-bonus', name: '活动页 · Promotion 列表', kind: 'page', exposureOnly: true, source: 'Promotion 列表 · 新客礼包', sourceId: 'promotion:welcome-bonus', position: 'Promotion 列表' }, 160, null),
      sample('demo-welcome-arrival-banner', { id: 'page:source:banner:welcome-bonus', name: '活动页 · Banner', kind: 'page', exposureOnly: true, source: 'Banner · 新客礼包', sourceId: 'banner:welcome-bonus', position: 'Banner' }, 240, null),
      sample('demo-welcome-recharge', { id: 'page:button:recharge', name: '活动页 · 去充值', kind: 'page', button: '去充值', target: '充值页' }, 300, 190),
      sample('demo-welcome-home-prior', { id: 'home:welcome-bonus', name: '首页快捷入口 · 新客礼包', kind: 'entry', position: '首页快捷入口', target: welcomeName }, 200, 36, '2026-11-09', '2026-11-15'),
      sample('demo-welcome-close-promo', { id: 'page:close:popup:welcome-promo', name: '新客礼包推广图弹窗', kind: 'page', eventKind: 'close', closeType: 'popup', sourceId: 'popup:welcome-promo', position: '弹窗-引导图' }, 2000, 54),
      sample('demo-welcome-close-direct', { id: 'page:close:direct:welcome-direct', name: '新客礼包活动弹窗', kind: 'page', eventKind: 'close', closeType: 'popup', sourceId: 'direct:welcome-direct', position: '弹窗-直接活动' }, 320, 42),
      sample('demo-welcome-close-page', { id: 'page:close:activity', name: '活动页关闭', kind: 'page', eventKind: 'close', closeType: 'page', sourceId: 'activity' }, 952, 41)
    ];
    scenarios.forEach(function (s) {
      var sourceId = 'promotion:' + s.id;
      function add(key, entry, views, clicks) {
        samples.push(sample(s.key + '-' + key, entry, views * 2, clicks == null ? null : clicks * 2, null, null, s));
      }
      add('entry', { id: sourceId, name: '活动中心 · ' + s.name, kind: 'entry', position: 'Promotion 列表', target: s.name }, s.reach, s.clicks);
      add('arrival', { id: 'page:all', name: '活动页 · 页面到达（全部来源）', kind: 'page', exposureOnly: true }, s.visits);
      add('center', { id: 'page:source:' + sourceId, name: '活动页 · 活动中心', kind: 'page', exposureOnly: true, source: '活动中心', sourceId: sourceId, position: 'Promotion 列表' }, s.visits);
      add('action', { id: 'page:button:' + s.key, name: '活动页 · ' + s.button, kind: 'page', button: s.button, target: s.target }, s.visits, s.actions);
    });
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
      var sets = Object.create(null), result = Object.create(null), bounceStats = Object.create(null), sourceActions = Object.create(null), dayStarts = [];
      var outcomes = new Map();
      function outcome(id) {
        var value = { orders: new Map(), payClicks: 0, payUsers: new Set(), entered: new Set(), joined: new Set(), rewarded: new Set() };
        outcomes.set(id, value);
        return value;
      }
      var gift = outcome(welcomeId);
      function checkout(account, time, visit) {
        if (!inside(time) || account > 70) return;
        // 重复点击与未创建订单的点击不增加订单分母。发奖结果与支付分开记录。
        gift.payClicks += account <= 6 && !visit ? 2 : 1;
        gift.payUsers.add(account);
        if (account > 66) return;
        var status = account <= 57 ? 'success' : account <= 63 ? 'failed' : 'pending';
        gift.orders.set(account + '-' + visit, status);
        if (status === 'success') gift.joined.add(account);
        if (account <= 55) gift.rewarded.add(account);
      }
      samples.forEach(function (task) { sets[task.id] = { exposure: new Set(), clicks: new Set(), successes: new Set(), exposureEvents: 0, clickEvents: 0, successEvents: 0 }; });
      for (var day = 0; day < 7; day++) dayStarts.push(new Date(2026, 10, 16 + day).getTime());
      function inside(time) { return time >= range.start && time < range.end; }
      function add(id, eventType, account, time) {
        if (!sets[id] || !inside(time)) return false;
        var bucket = sets[id];
        if (eventType === 'exposure') { bucket.exposure.add(account); bucket.exposureEvents++; }
        if (eventType === 'click') { bucket.clicks.add(account); bucket.clickEvents++; }
        if (eventType === 'success') { bucket.successes.add(account); bucket.successEvents++; }
        return true;
      }
      function arrival(account, time, sourceTaskId, sourceId, visit, direct) {
        if (!add('demo-welcome-arrival', 'exposure', account, time) || !add(sourceTaskId, 'exposure', account, time)) return;
        if (account <= 300) add('demo-welcome-recharge', 'exposure', account, time + 60000);
        if (account <= 90) {
          add('demo-welcome-recharge', 'click', account, time + 90000);
          if (account <= 75 && add('demo-welcome-recharge', 'success', account, time + 120000)) {
            checkout(account, time + 150000, visit);
          }
        }
        if (direct) {
          add('demo-welcome-close-direct', 'exposure', account, time);
          if (account >= 300 && account <= 320) add('demo-welcome-close-direct', 'click', account, time + 30000);
          if (account >= 261 && account <= 280) {
            var directAction = sourceActions[sourceId] || (sourceActions[sourceId] = { clicks: new Set(), clickEvents: 0, successes: new Set(), successEvents: 0 });
            directAction.clicks.add(account); directAction.clickEvents++;
          }
        } else {
          add('demo-welcome-close-page', 'exposure', account, time);
          if (account >= 220 && account <= 260 && visit === 0) add('demo-welcome-close-page', 'click', account, time + 30000);
          if (account > 90 && account % 10 === 0) {
            var bounce = bounceStats[sourceId] || (bounceStats[sourceId] = { events: 0, accounts: new Set() });
            bounce.events++; bounce.accounts.add(account);
          }
        }
      }
      function visits(first, last, arrivedLast, clickLast, hour, entryId, sourceTaskId, sourceId, direct) {
        for (var account = first; account <= last; account++) {
          var firstDay = (account - first) % 7;
          for (var visit = 0; visit < 2; visit++) {
            var time = dayStarts[(firstDay + visit * 2) % 7] + hour * 3600000;
            if (entryId) add(entryId, 'exposure', account, time);
            if (entryId && account <= clickLast) add(entryId, 'click', account, time + 15000);
            if (entryId && account <= arrivedLast) add(entryId, 'success', account, time + 60000);
            if (entryId === 'demo-welcome-promo') {
              add('demo-welcome-close-promo', 'exposure', account, time);
              if (account >= 261 && account <= 314 && visit === 0) add('demo-welcome-close-promo', 'click', account, time + 30000);
            }
            if (account > arrivedLast) continue;
            arrival(account, time + 60000, sourceTaskId, sourceId, visit, direct);
          }
        }
      }
      visits(1, 800, 96, 120, 9, 'demo-welcome-home', 'demo-welcome-arrival-home', 'home:welcome-bonus', false);
      visits(81, 1080, 260, 300, 10, 'demo-welcome-promo', 'demo-welcome-arrival-promo', 'popup:welcome-promo', false);
      visits(901, 1400, 980, 1000, 12, 'demo-welcome-promotion', 'demo-welcome-arrival-promotion', 'promotion:welcome-bonus', false);
      visits(1301, 1700, 1420, 1450, 13, 'demo-welcome-banner', 'demo-welcome-arrival-banner', 'banner:welcome-bonus', false);
      visits(261, 420, 420, 420, 11, null, 'demo-welcome-arrival-direct', 'direct:welcome-direct', true);
      scenarios.forEach(function (s) {
        var path = outcome(s.id);
        for (var player = 1; player <= s.reach; player++) {
          for (var run = 0; run < 2; run++) {
            var at = dayStarts[(player + run * 3) % 7] + 14 * 3600000;
            if (!add(s.key + '-entry', 'exposure', player, at) || player > s.clicks) continue;
            add(s.key + '-entry', 'click', player, at + 5000);
            if (player > s.visits) continue;
            add(s.key + '-entry', 'success', player, at + 9000);
            add(s.key + '-arrival', 'exposure', player, at + 9000);
            add(s.key + '-center', 'exposure', player, at + 9000);
            add(s.key + '-action', 'exposure', player, at + 10000);
            if (player > s.actions) continue;
            add(s.key + '-action', 'click', player, at + 15000);
            if (s.key === 'game') {
              if (player > 110) continue;
              if (player <= 95) path.entered.add(player);
            } else if (player > s.joined) continue;
            add(s.key + '-action', 'success', player, at + 20000);
            if (player <= s.joined) path.joined.add(player);
            if (player <= s.joined - (s.key === 'wheel' ? 3 : 32)) path.rewarded.add(player);
          }
        }
      });
      result.outcomes = outcomes;
      var prior = sets['demo-welcome-home-prior'];
      for (var priorAccount = 1; priorAccount <= 100; priorAccount++) {
        var priorFirstDay = (priorAccount - 1) % 7;
        for (var priorVisit = 0; priorVisit < 2; priorVisit++) {
          var priorTime = dateTime('2026-11-09', false) + ((priorFirstDay + priorVisit * 2) % 7) * 86400000 + 9 * 3600000;
          add('demo-welcome-home-prior', 'exposure', priorAccount, priorTime);
          if (priorAccount <= 18) add('demo-welcome-home-prior', 'click', priorAccount, priorTime + 15000);
          if (priorAccount <= 15) add('demo-welcome-home-prior', 'success', priorAccount, priorTime + 60000);
        }
      }
      samples.forEach(function (task) {
        var accounts = sets[task.id];
        result[task.id] = { exposure: accounts.exposure.size, exposureEvents: accounts.exposureEvents, clicks: accounts.clicks.size, clickEvents: accounts.clickEvents, successes: accounts.successes.size, successEvents: accounts.successEvents, exposureAccounts: accounts.exposure, clickAccounts: accounts.clicks, successAccounts: accounts.successes };
      });
      result.bounces = bounceStats; result.sourceActions = sourceActions;
      return result;
    }
    function reportActivities() {
      var index = new Map();
      samples.concat(records).forEach(function (t) {
        if (!index.has(t.activity)) index.set(t.activity, taskActivity(t));
      });
      return Array.from(index.values());
    }
    // 主表、来源和任务共用样例明细。未采集的任务不以其他活动数据或按日比例补齐。
    function reportRows(activityId, start, end) {
      var range = { start: start ? dateTime(start, false) : -Infinity, end: end ? dateTime(end, true) : Infinity };
      var metrics = demoMetrics(range), groups = new Map();
      samples.concat(records).forEach(function (task) {
        if (activityId !== 'all' && task.activity !== activityId) return;
        if (stateOf(task) === 'cancelled' || !overlapsQuery(task, range)) return;
        if (!groups.has(task.activity)) groups.set(task.activity, []);
        groups.get(task.activity).push(task);
      });
      return Array.from(groups.values()).map(function (group) {
        var activity = taskActivity(group[0]), demo = group.filter(function (task) { return task.demo; });
        function select(test) { return demo.filter(function (t) { return test(taskEntry(t)); }); }
        function entry(position) {
          var tasks = select(function (item) { return item.kind === 'entry' && (!position || sourcePosition(item) === position); });
          return { views: aggregate(tasks, metrics, 'exposure'), clicks: aggregate(tasks, metrics, 'click'), arrivals: aggregate(tasks, metrics, 'success') };
        }
        var allEntries = select(function (item) { return item.kind === 'entry'; });
        var pages = select(function (item) { return item.id === 'page:all'; });
        var landings = select(function (item) { return item.exposureOnly && item.sourceId && !item.sourceId.startsWith('direct:'); });
        var directs = select(function (item) { return item.exposureOnly && item.sourceId && item.sourceId.startsWith('direct:'); });
        var buttons = select(function (item) { return !!item.button; });
        var states = Array.from(new Set(group.map(function (task) { return stateNames[stateOf(task)]; })));
        return {
          id: activity.id, name: activity.name, kind: catalog.kind(activity.id), demo: !!demo.length, state: states.join('、'),
          banner: entry('Banner'), center: entry('Promotion 列表'), popup: entry('弹窗-引导图'),
          entries: entry(), page: aggregate(pages, metrics, 'exposure'),
          arrivals: aggregate(landings, metrics, 'exposure'), direct: aggregate(directs, metrics, 'exposure'),
          audience: aggregate(allEntries.concat(pages), metrics, 'exposure'),
          button: aggregate(buttons, metrics, 'exposure'), action: aggregate(buttons, metrics, 'click'),
          target: aggregate(buttons, metrics, 'success'),
          outcome: buttons.length ? metrics.outcomes.get(activity.id) : null
        };
      });
    }
    window.ActivityExposureReport = {
      activities: reportActivities,
      rows: reportRows,
      sources: function (activity, start, end) {
        ui.atFilterActivity.value = activity;
        ui.atQueryStart.value = start; ui.atQueryEnd.value = end;
        ui.atFilterState.value = 'all'; ui.atSourcePosition.value = 'all';
        filterChanged(); openSourceAnalysis();
      }
    };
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
        options = catalog.options(); bindings = window.PopupTrackingSource.listBindings();
      } catch (exception) { sourceError = '活动或弹窗配置读取失败，历史任务和示例已保留，请检查配置存储后重新打开。'; }
      var known = new Map(options.map(function (option) { return [option.value, option]; }));
      function ensure(id) {
        var option = known.get(id); if (!option) return null;
        if (!activityIndex.has(id)) { var item = { id: id, name: option.label, entries: [] }; activities.push(item); activityIndex.set(id, item); }
        return activityIndex.get(id);
      }
      function entry(activity, item) { if (activity && !entryFor(activity, item.id)) activity.entries.push(item); }
      function source(activity, id, name, position) { entry(activity, { id: 'page:source:' + id, name: '活动页 · ' + name, kind: 'page', exposureOnly: true, source: name, sourceId: id, position: position }); }
      function closeSource(activity, id, name, closeType, position) { entry(activity, { id: 'page:close:' + id, name: name, kind: 'page', eventKind: 'close', closeType: closeType, sourceId: id, position: position }); }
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
        entry(activity, { id: 'home:' + mapping[0], name: name, kind: 'entry', position: '首页快捷入口', target: activity.name }); source(activity, 'home:' + mapping[0], name, '首页快捷入口');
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
          entry(activity, { id: 'popup:' + binding.popupId, name: name, kind: 'entry', position: '弹窗-引导图', target: activity.name }); source(activity, 'popup:' + binding.popupId, name, '弹窗-引导图'); closeSource(activity, 'popup:' + binding.popupId, binding.name, 'popup', '弹窗-引导图');
        } else { var directName = '直接弹出 · ' + binding.name; source(activity, 'direct:' + binding.popupId, directName, '弹窗-直接活动'); closeSource(activity, 'direct:' + binding.popupId, binding.name, 'popup', '弹窗-直接活动'); }
      });
      // An activity page can be measured independently of any configured delivery entrance.
      options.forEach(function (option) { ensure(option.value); });
      activities.forEach(function (activity) {
        entry(activity, { id: 'promotion:' + activity.id, name: 'Promotion 列表 · ' + activity.name, kind: 'entry', position: 'Promotion 列表', target: activity.name });
        source(activity, 'promotion:' + activity.id, 'Promotion 列表 · ' + activity.name, 'Promotion 列表');
        entry(activity, { id: 'banner:' + activity.id, name: 'Banner · ' + activity.name, kind: 'entry', position: 'Banner', target: activity.name });
        source(activity, 'banner:' + activity.id, 'Banner · ' + activity.name, 'Banner');
        entry(activity, { id: 'page:all', name: '活动页 · 页面到达（全部来源）', kind: 'page', exposureOnly: true });
        entry(activity, { id: 'page:close:activity', name: '活动页关闭', kind: 'page', eventKind: 'close', closeType: 'page', sourceId: 'activity' });
        var kind = catalog.kind(activity.id);
        var flows = {
          payment: ['去充值 / 购买', '充值页 → 支付点击'],
          game: ['流水任务 Go', '活动游戏（单游戏直达）'],
          wheel: ['开始抽奖', '抽奖结果'],
          bargain: ['使用砍刀', '砍刀使用结果'],
          share: ['选择分享渠道', '唤起分享应用'],
          rain: ['抢红包', '领取结果']
        };
        var flow = flows[kind];
        if (flow) entry(activity, { id: 'page:button:' + (kind === 'payment' ? 'recharge' : kind), name: flow[0] + ' → ' + flow[1], kind: 'page', button: flow[0], target: flow[1] });
        activity.entries.sort(function (a, b) { return a.kind === b.kind ? (a.id === 'page:all' ? -1 : b.id === 'page:all' ? 1 : 0) : a.kind === 'entry' ? -1 : 1; });
      });
      var previous = ui.atActivity.value;
      ui.atActivity.replaceChildren(); appendOption(ui.atActivity, '', '请选择活动');
      var counts = new Map();
      activities.forEach(function (a) { counts.set(a.name, (counts.get(a.name) || 0) + 1); });
      activities.forEach(function (activity) {
        var suffix = counts.get(activity.name) > 1 ? ' · ' + activity.id.split(':').pop() : '';
        appendOption(ui.atActivity, activity.id, activity.name + suffix);
      });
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
    function sourcePosition(entry) {
      if (entry.position) return entry.position;
      var id = entry.id || '';
      if (id.indexOf('page:source:') === 0) id = entry.sourceId || id.slice('page:source:'.length);
      if (id.indexOf('page:close:') === 0) id = entry.sourceId || id.slice('page:close:'.length);
      if (id.indexOf('direct:') === 0) return '弹窗-直接活动';
      if (id.indexOf('popup:') === 0) return '弹窗-引导图';
      if (id.indexOf('home:') === 0) return '首页快捷入口';
      if (id.indexOf('promotion:') === 0) return 'Promotion 列表';
      if (id.indexOf('banner:') === 0) return 'Banner';
      return '';
    }
    function aggregate(tasks, metrics, kind) {
      var users = new Set(), events = 0, hasData = false;
      tasks.forEach(function (task) {
        if (!task.demo || !metrics[task.id]) return;
        var measured = metrics[task.id], setName = kind === 'exposure' ? 'exposureAccounts' : kind === 'success' ? 'successAccounts' : 'clickAccounts';
        var eventName = kind === 'exposure' ? 'exposureEvents' : kind === 'success' ? 'successEvents' : 'clickEvents';
        hasData = true; events += measured[eventName]; measured[setName].forEach(function (id) { users.add(id); });
      });
      return { hasData: hasData, events: events, users: users };
    }
    function summaryState(tasks) {
      var states = tasks.map(stateOf), unique = new Set(states);
      if (unique.size === 1) return states[0];
      if (states.indexOf('active') !== -1) return 'active';
      if (states.indexOf('upcoming') !== -1) return 'upcoming';
      if (unique.size && Array.from(unique).every(function (state) { return state === 'cancelled'; })) return 'cancelled';
      if (unique.size && Array.from(unique).every(function (state) { return state === 'stopped'; })) return 'stopped';
      if (unique.size && Array.from(unique).every(function (state) { return state === 'ended'; })) return 'ended';
      return 'mixed';
    }
    function buildSummaries(tasks, metrics) {
      var periods = new Map(), summaries = [];
      tasks.forEach(function (task) {
        var key = JSON.stringify([task.activity, task.start, task.end]);
        if (!periods.has(key)) periods.set(key, []);
        periods.get(key).push(task);
      });
      periods.forEach(function (periodTasks) {
        var first = periodTasks[0], popupEntries = periodTasks.filter(function (task) { var item = taskEntry(task); return item.kind === 'entry' && sourcePosition(item) === '弹窗-引导图'; });
        popupEntries.forEach(function (entryTask) {
          var sourceId = taskEntry(entryTask).id;
          var arrivalTask = periodTasks.find(function (task) { return taskEntry(task).sourceId === sourceId && taskEntry(task).exposureOnly; });
          var closeTasks = periodTasks.filter(function (task) { var item = taskEntry(task); return item.eventKind === 'close' && item.sourceId === sourceId; });
          var related = [entryTask].concat(arrivalTask ? [arrivalTask] : [], closeTasks);
          summaries.push({ id: 'popup|' + first.activity + '|' + first.start + '|' + sourceId, activity: first.activity, activityName: taskActivity(first).name, kind: 'popup', name: taskEntry(entryTask).name.replace(/^推广弹窗\s*[·-]\s*/, ''), start: first.start, end: first.end, tasks: related, displayTasks: [entryTask], clickTasks: [entryTask], landingTasks: arrivalTask ? [arrivalTask] : [], closeTasks: closeTasks, sourceId: sourceId });
        });
        var pageEvents = periodTasks.filter(function (task) {
          var item = taskEntry(task);
          return item.kind === 'page' && !(item.eventKind === 'close' && item.closeType === 'popup' && item.sourceId.indexOf('popup:') === 0);
        });
        if (pageEvents.length) {
          var pageSources = periodTasks.filter(function (task) { var item = taskEntry(task); return item.kind === 'entry' && ['首页快捷入口', 'Promotion 列表', 'Banner'].indexOf(sourcePosition(item)) !== -1; });
          var pageTasks = pageEvents.concat(pageSources);
          var pageClickTasks = pageTasks.filter(function (task) { var item = taskEntry(task); return item.kind === 'page' && !item.exposureOnly && item.eventKind !== 'close'; });
          var pageDisplay = pageTasks.filter(function (task) { return taskEntry(task).id === 'page:all'; });
          var pageLanding = pageTasks.filter(function (task) { var item = taskEntry(task); return item.exposureOnly && item.sourceId && item.sourceId.indexOf('direct:') !== 0; });
          var pageClose = pageTasks.filter(function (task) { return taskEntry(task).eventKind === 'close'; });
          summaries.push({ id: 'page|' + first.activity + '|' + first.start + '|' + first.end, activity: first.activity, activityName: taskActivity(first).name, kind: 'page', name: taskActivity(first).name + '活动页', start: first.start, end: first.end, tasks: pageTasks, displayTasks: pageDisplay, clickTasks: pageClickTasks, landingTasks: pageLanding, closeTasks: pageClose, sourceId: null });
        }
      });
      // 只选一个入口或关闭控件时，也必须能在任务管理中查看、停止及再次统计。
      var covered = new Set();
      summaries.forEach(function (summary) { summary.tasks.forEach(function (t) { covered.add(t.id); }); });
      tasks.forEach(function (task) {
        if (covered.has(task.id)) return;
        var item = taskEntry(task), isEntry = item.kind === 'entry';
        summaries.push({
          id: 'single|' + task.id, activity: task.activity, activityName: taskActivity(task).name,
          kind: 'source', name: item.name, start: task.start, end: task.end, tasks: [task],
          displayTasks: isEntry ? [task] : [], clickTasks: isEntry ? [task] : [],
          landingTasks: [], closeTasks: isEntry ? [] : [task], sourceId: item.sourceId || item.id
        });
      });
      summaries.forEach(function (item) {
        item.state = summaryState(item.tasks);
        item.display = aggregate(item.displayTasks, metrics, 'exposure');
        item.click = aggregate(item.clickTasks, metrics, 'click');
        item.directActions = item.kind === 'page' ? item.tasks.filter(function (task) { return sourcePosition(taskEntry(task)) === '弹窗-直接活动' && taskEntry(task).exposureOnly; }).map(function (task) { return taskEntry(task).sourceId; }).filter(Boolean) : [];
        item.directActions.forEach(function (sourceId) {
          var action = metrics.sourceActions[sourceId];
          if (!action) return;
          item.click.hasData = true; item.click.events += action.clickEvents; action.clicks.forEach(function (id) { item.click.users.add(id); });
        });
        item.close = aggregate(item.closeTasks, metrics, 'click');
        item.landing = aggregate(item.landingTasks, metrics, 'exposure');
        item.bounceEvents = 0; item.bounceUsers = new Set(); item.bounceAvailable = false;
        item.landingTasks.forEach(function (task) {
          var sourceId = taskEntry(task).sourceId, bounce = sourceId && metrics.bounces[sourceId];
          if (!bounce) return;
          item.bounceAvailable = true; item.bounceEvents += bounce.events; bounce.accounts.forEach(function (id) { item.bounceUsers.add(id); });
        });
        item.clicksPerDisplay = item.click.hasData && item.display.events ? item.click.events / item.display.events * 100 : null;
        item.usersPerViewer = item.click.hasData && item.display.users.size ? item.click.users.size / item.display.users.size * 100 : null;
        if (item.kind === 'popup' && item.sourceId && metrics.bounces[item.sourceId]) {
          item.bounceEvents = metrics.bounces[item.sourceId].events; item.bounceUsers = new Set(metrics.bounces[item.sourceId].accounts); item.bounceAvailable = true;
        }
      });
      return summaries;
    }
    function addMetricPair(row, data) {
      var td = document.createElement('td'); td.className = 'at-num';
      if (!data.hasData) td.textContent = '—';
      else {
        var events = document.createElement('span'), users = document.createElement('span');
        events.className = 'at-pair'; users.className = 'at-pair';
        events.textContent = '次数 '; var eventValue = document.createElement('strong'); eventValue.textContent = data.events.toLocaleString('zh-CN'); events.appendChild(eventValue);
        users.textContent = '账号 '; var userValue = document.createElement('strong'); userValue.textContent = data.users.size.toLocaleString('zh-CN'); users.appendChild(userValue);
        td.append(events, users);
      }
      row.appendChild(td); return td;
    }
    function addMetricValue(row, data, accounts) {
      var value = !data.hasData ? '—' : accounts ? data.users.size.toLocaleString('zh-CN') : data.events.toLocaleString('zh-CN');
      cell(row, value, true);
    }
    function renderObjectRow(object, parent) {
      var row = document.createElement('tr'), objectCell = document.createElement('td'), kind = document.createElement('span'), detail = document.createElement('span');
      row.dataset.activityId = object.activity; row.dataset.objectId = object.id; row.hidden = !!collapsedActivities[object.activity];
      kind.className = 'at-object-kind'; kind.textContent = object.kind === 'popup' ? '弹窗 · 引导图' : object.kind === 'source' ? objectKind(taskEntry(object.tasks[0])) : '活动页面';
      detail.className = 'at-object-detail'; detail.textContent = object.name;
      objectCell.append(kind, detail); if (object.tasks.some(function (task) { return task.demo; })) note(objectCell, '示例数据', 'at-demo'); row.appendChild(objectCell);
      cell(row, object.start + ' 至 ' + object.end);
      addMetricValue(row, object.display, false); addMetricValue(row, object.click, false);
      cell(row, object.clicksPerDisplay === null ? '—' : object.clicksPerDisplay.toFixed(2) + '%', true);
      addMetricValue(row, object.display, true); addMetricValue(row, object.click, true);
      cell(row, object.usersPerViewer === null ? '—' : object.usersPerViewer.toFixed(2) + '%', true);
      var result = cell(row, '');
      if (!object.landing.hasData) result.textContent = '—';
      else {
        var landingLabel = object.kind === 'page' ? '其中入口到达（已计入展示） ' : '目标活动页到达（即活动页展示） ';
        note(result, landingLabel + object.landing.events.toLocaleString('zh-CN') + ' 次 / ' + object.landing.users.size.toLocaleString('zh-CN') + ' 账号', 'at-result-line');
        if (object.bounceAvailable && object.landing.events) note(result, (object.kind === 'page' ? '入口到达跳失 ' : '到达后跳失 ') + object.bounceEvents.toLocaleString('zh-CN') + ' 次 / ' + (object.bounceEvents / object.landing.events * 100).toFixed(2) + '%', 'at-result-line');
      }
      var closeCell = addMetricPair(row, object.close);
      if (object.kind === 'popup' && object.close.hasData && object.display.users.size) note(closeCell, '关闭率 ' + (object.close.users.size / object.display.users.size * 100).toFixed(2) + '%', 'at-result-line');
      var stateCell = cell(row, ''), badge = document.createElement('span'); badge.className = 'at-badge'; badge.dataset.state = object.state; badge.textContent = stateNames[object.state]; stateCell.appendChild(badge);
      var actions = cell(row, ''), details = document.createElement('button'); details.type = 'button'; details.className = 'at-link'; details.dataset.objectDetail = object.id; details.textContent = '详情'; actions.appendChild(details);
      parent.appendChild(row);
    }
    function renderActivityGroup(activityId, objects, parent) {
      var row = document.createElement('tr'), heading = document.createElement('td');
      row.className = 'at-activity-group'; row.dataset.activityGroup = activityId; row.hidden = false; heading.colSpan = 12;
      var toggle = document.createElement('button'), caret = document.createElement('span'), name = document.createElement('span'), count = document.createElement('span');
      var collapsed = !!collapsedActivities[activityId];
      toggle.type = 'button'; toggle.className = 'at-group-toggle'; toggle.dataset.activityId = activityId;
      toggle.setAttribute('aria-expanded', String(!collapsed)); toggle.title = collapsed ? '展开活动统计' : '收起活动统计';
      caret.className = 'at-group-caret'; caret.setAttribute('aria-hidden', 'true');
      name.className = 'at-group-name'; name.textContent = objects[0].activityName;
      count.className = 'at-group-count'; count.textContent = objects.length + ' 个统计对象';
      toggle.append(caret, name, count); heading.appendChild(toggle); row.appendChild(heading); parent.appendChild(row);
    }
    function render() {
      var range = queryRange();
      if (!range) {
        var invalid = document.createElement('tr'), invalidCell = cell(invalid, '请调整查询日期'); invalidCell.colSpan = 12; invalidCell.className = 'at-empty';
        ui.atRows.replaceChildren(invalid); ui.atCount.textContent = '—'; ui.atPageText.textContent = '—'; ui.atPrev.disabled = true; ui.atNext.disabled = true; return;
      }
      var metrics = demoMetrics(range), matching = records.concat(samples).filter(function (task) {
        return (ui.atFilterActivity.value === 'all' || ui.atFilterActivity.value === task.activity) && overlapsQuery(task, range);
      });
      currentMetrics = metrics;
      var summaries = buildSummaries(matching, metrics);
      summaries = summaries.filter(function (item) { return ui.atFilterState.value === 'all' || item.tasks.some(function (task) { return stateOf(task) === ui.atFilterState.value; }); });
      summaries.sort(function (a, b) { return dateTime(b.start, false) - dateTime(a.start, false) || a.activityName.localeCompare(b.activityName) || a.kind.localeCompare(b.kind); });
      summaryIndex = Object.create(null); summaries.forEach(function (item) { summaryIndex[item.id] = item; });
      var groups = new Map();
      summaries.forEach(function (item) { if (!groups.has(item.activity)) groups.set(item.activity, []); groups.get(item.activity).push(item); });
      var groupPages = [], pageGroups = [], objectCount = 0;
      groups.forEach(function (objects, id) {
        if (pageGroups.length && objectCount + objects.length > pageSize) { groupPages.push(pageGroups); pageGroups = []; objectCount = 0; }
        pageGroups.push([id, objects]); objectCount += objects.length;
      });
      if (pageGroups.length || !groupPages.length) groupPages.push(pageGroups);
      var pages = groupPages.length; page = Math.max(1, Math.min(page, pages));
      var fragment = document.createDocumentFragment();
      groupPages[page - 1].forEach(function (group) { renderActivityGroup(group[0], group[1], fragment); group[1].forEach(function (object) { renderObjectRow(object, fragment); }); });
      if (!summaries.length) { var row = document.createElement('tr'), empty = cell(row, '暂无符合条件的统计对象'); empty.colSpan = 12; empty.className = 'at-empty'; fragment.appendChild(row); }
      ui.atRows.replaceChildren(fragment); ui.atCount.textContent = '共 ' + summaries.length + ' 个统计对象，' + groups.size + ' 个活动'; ui.atPageText.textContent = page + ' / ' + pages + ' 页'; ui.atPrev.disabled = page <= 1; ui.atNext.disabled = page >= pages;
      renderSourceOptions(metrics, range);
    }
    function tableEmpty(body, colspan, text) {
      var row = document.createElement('tr'), empty = cell(row, text); empty.colSpan = colspan; empty.className = 'at-empty'; body.replaceChildren(row);
    }
    function renderDetails(object, keepOpen) {
      activeDetailId = object.id; ui.atDetailTitle.textContent = object.kind === 'popup' ? object.name + ' · 弹窗详情' : object.kind === 'source' ? object.name + ' · 来源详情' : object.name + ' · 页面详情';
      ui.atDetailScope.textContent = object.activityName + ' · ' + object.start + ' 至 ' + object.end;
      var clickFragment = document.createDocumentFragment(), clickCount = 0;
      object.clickTasks.forEach(function (task) {
        var item = taskEntry(task), measured = task.demo ? currentMetrics[task.id] : null, row = document.createElement('tr');
        cell(row, item.kind === 'entry' ? (sourcePosition(item).indexOf('弹窗-') === 0 ? '弹窗跳转' : '入口点击') : (item.button || '功能按钮'));
        cell(row, item.target || item.targetActivity || '站内功能');
        cell(row, measured ? measured.clickEvents.toLocaleString('zh-CN') : '—', true);
        cell(row, measured ? measured.clicks.toLocaleString('zh-CN') : '—', true);
        var success = item.kind === 'entry' ? object.landing : measured && item.target ? { hasData: true, events: measured.successEvents, users: measured.successAccounts } : null;
        cell(row, success && success.hasData ? success.events.toLocaleString('zh-CN') + ' 次 / ' + success.users.size.toLocaleString('zh-CN') + ' 账号' : '—');
        clickFragment.appendChild(row); clickCount++;
      });
      object.directActions.forEach(function (sourceId) {
        var action = currentMetrics.sourceActions[sourceId]; if (!action) return;
        var row = document.createElement('tr'); cell(row, '直接活动弹窗 CTA'); cell(row, '活动内操作'); cell(row, action.clickEvents.toLocaleString('zh-CN'), true); cell(row, action.clicks.size.toLocaleString('zh-CN'), true); cell(row, '不适用'); clickFragment.appendChild(row); clickCount++;
      });
      if (clickCount) ui.atDetailClickRows.replaceChildren(clickFragment); else tableEmpty(ui.atDetailClickRows, 5, '暂无点击数据');
      var closeFragment = document.createDocumentFragment(), closeCount = 0;
      object.closeTasks.forEach(function (task) {
        var item = taskEntry(task), measured = task.demo ? currentMetrics[task.id] : null, row = document.createElement('tr');
        cell(row, item.closeType === 'popup' ? (sourcePosition(item) === '弹窗-直接活动' ? '直接活动弹窗关闭' : '引导图弹窗关闭') : '活动页面关闭');
        cell(row, measured ? measured.clickEvents.toLocaleString('zh-CN') : '—', true);
        cell(row, measured ? measured.clicks.toLocaleString('zh-CN') : '—', true);
        closeFragment.appendChild(row); closeCount++;
      });
      if (closeCount) ui.atDetailCloseRows.replaceChildren(closeFragment); else tableEmpty(ui.atDetailCloseRows, 3, '暂无关闭数据');
      var taskFragment = document.createDocumentFragment(), uniqueTasks = new Map();
      object.tasks.forEach(function (task) { uniqueTasks.set(task.id, task); });
      Array.from(uniqueTasks.values()).forEach(function (task) {
        var item = taskEntry(task), state = stateOf(task), row = document.createElement('tr');
        row.dataset.activityId = task.activity;
        cell(row, item.name);
        var period = cell(row, task.start + ' 至 ' + task.end);
        if (task.closedAt) note(period, (state === 'cancelled' ? '取消于 ' : '停止于 ') + new Date(task.closedAt).toLocaleString('zh-CN', { hour12: false }), 'at-period-note');
        var stateCell = cell(row, ''), badge = document.createElement('span'); badge.className = 'at-badge'; badge.dataset.state = state; badge.textContent = stateNames[state]; stateCell.appendChild(badge);
        var actions = cell(row, ''), history = document.createElement('button'); history.type = 'button'; history.className = 'at-link'; history.dataset.historyId = task.id; history.textContent = '记录'; actions.appendChild(history);
        if (!task.demo && (state === 'active' || state === 'upcoming')) { var stop = document.createElement('button'); stop.type = 'button'; stop.className = 'at-link'; stop.dataset.taskId = task.id; stop.textContent = state === 'upcoming' ? '取消任务' : '提前结束'; actions.appendChild(stop); }
        taskFragment.appendChild(row);
      });
      ui.atDetailTaskRows.replaceChildren(taskFragment); ui.atDetailTaskCount.textContent = '(' + uniqueTasks.size + ')';
      if (!keepOpen) { ui.atDetailDialog.hidden = false; try { ui.atDetailDialog.showModal(); ui.atDetailDone.focus(); } catch (exception) { ui.atDetailDialog.hidden = true; message('无法打开对象详情，请刷新后重试。'); } }
    }
    function sourceRows(metrics, range) {
      var buckets = new Map(), tasks = records.concat(samples).filter(function (task) {
        return (ui.atFilterActivity.value === 'all' || ui.atFilterActivity.value === task.activity) && (ui.atFilterState.value === 'all' || stateOf(task) === ui.atFilterState.value) && overlapsQuery(task, range);
      });
      function ensure(task, sourceId, position) {
        if (!sourceId || sourceId === 'activity' || !position) return null;
        var key = JSON.stringify([task.activity, task.start, task.end, sourceId]);
        if (!buckets.has(key)) buckets.set(key, { id: key, activity: task.activity, activityName: taskActivity(task).name, start: task.start, end: task.end, sourceId: sourceId, position: position, tasks: [] });
        return buckets.get(key);
      }
      tasks.forEach(function (task) {
        var item = taskEntry(task), bucket = null;
        if (item.kind === 'entry') bucket = ensure(task, item.id, sourcePosition(item));
        else if (item.kind === 'page' && item.sourceId && item.sourceId !== 'activity') bucket = ensure(task, item.sourceId, sourcePosition(item));
        if (bucket) bucket.tasks.push(task);
      });
      return Array.from(buckets.values());
    }
    function renderSourceOptions(metrics, range) {
      var values = ['弹窗-直接活动', '弹窗-引导图', '首页快捷入口', 'Promotion 列表', 'Banner'], selected = ui.atSourcePosition.value;
      ui.atSourcePosition.replaceChildren(); appendOption(ui.atSourcePosition, 'all', '全部位置');
      values.forEach(function (value) { appendOption(ui.atSourcePosition, value, value); });
      ui.atSourcePosition.value = values.indexOf(selected) === -1 ? 'all' : selected;
      var selectedActivity = ui.atFilterActivity.value === 'all' ? '全部活动' : (reportActivities().find(function (a) { return a.id === ui.atFilterActivity.value; }) || {}).name || '当前活动';
      var dateLabel = (ui.atQueryStart.value || '全部日期') + (ui.atQueryEnd.value ? ' 至 ' + ui.atQueryEnd.value : '');
      ui.atSourceScope.textContent = selectedActivity + ' · ' + dateLabel;
      if (!ui.atSourceDialog.open) return;
      var rows = document.createDocumentFragment(), items = sourceRows(metrics, range).filter(function (item) { return ui.atSourcePosition.value === 'all' || item.position === ui.atSourcePosition.value; });
      items.sort(function (a, b) { return a.activityName.localeCompare(b.activityName) || values.indexOf(a.position) - values.indexOf(b.position) || dateTime(b.start, false) - dateTime(a.start, false); });
      items.forEach(function (source) {
        var entryTask = source.tasks.find(function (task) { return taskEntry(task).id === source.sourceId && taskEntry(task).kind === 'entry'; });
        var arrivalTask = source.tasks.find(function (task) { var item = taskEntry(task); return item.exposureOnly && item.sourceId === source.sourceId; });
        var closeTasks = source.tasks.filter(function (task) { var item = taskEntry(task); return item.eventKind === 'close' && item.sourceId === source.sourceId; });
        var displayTask = entryTask || arrivalTask, display = aggregate(displayTask ? [displayTask] : [], metrics, 'exposure');
        var click = entryTask ? aggregate([entryTask], metrics, 'click') : metrics.sourceActions[source.sourceId] ? { hasData: true, events: metrics.sourceActions[source.sourceId].clickEvents, users: metrics.sourceActions[source.sourceId].clicks } : { hasData: false, events: 0, users: new Set() };
        var landed = source.position === '弹窗-直接活动' ? { hasData: false, events: 0, users: new Set() } : aggregate(arrivalTask ? [arrivalTask] : [], metrics, 'exposure');
        var closed = aggregate(closeTasks, metrics, 'click'), row = document.createElement('tr');
        cell(row, source.activityName); cell(row, source.position); cell(row, source.position === '弹窗-直接活动' ? '—（直接展示）' : source.activityName + '活动页'); cell(row, source.start + ' 至 ' + source.end);
        addMetricValue(row, display, false); addMetricValue(row, click, false);
        cell(row, display.hasData && display.events ? (click.events / display.events * 100).toFixed(2) + '%' : '—', true);
        addMetricValue(row, display, true); addMetricValue(row, click, true);
        cell(row, display.hasData && display.users.size ? (click.users.size / display.users.size * 100).toFixed(2) + '%' : '—', true);
        var landingCell = cell(row, '');
        if (source.position === '弹窗-直接活动') note(landingCell, '直接展示，无跳转到达', 'at-result-line');
        else if (landed.hasData) {
          note(landingCell, '到达（即活动页展示） ' + landed.events.toLocaleString('zh-CN') + ' 次 / ' + landed.users.size.toLocaleString('zh-CN') + ' 账号', 'at-result-line');
          var bounce = metrics.bounces[source.sourceId] || { events: 0 };
          if (landed.events) note(landingCell, '跳失 ' + bounce.events.toLocaleString('zh-CN') + ' 次 / ' + (bounce.events / landed.events * 100).toFixed(2) + '%', 'at-result-line');
        } else landingCell.textContent = '—';
        var closeCell = cell(row, '');
        if (closed.hasData) {
          note(closeCell, closed.events.toLocaleString('zh-CN') + ' 次 / ' + closed.users.size.toLocaleString('zh-CN') + ' 账号', 'at-result-line');
          if (source.position.indexOf('弹窗-') === 0 && display.users.size) note(closeCell, '关闭率 ' + (closed.users.size / display.users.size * 100).toFixed(2) + '%', 'at-result-line');
        } else closeCell.textContent = '—';
        var sourceSummary = {
          id: 'source|' + source.id,
          activity: source.activity,
          activityName: source.activityName,
          kind: 'source',
          name: source.position + ' · ' + source.activityName,
          start: source.start,
          end: source.end,
          tasks: source.tasks,
          displayTasks: displayTask ? [displayTask] : [],
          clickTasks: entryTask ? [entryTask] : [],
          directActions: !entryTask && source.position === '弹窗-直接活动' ? [source.sourceId] : [],
          landingTasks: arrivalTask && source.position !== '弹窗-直接活动' ? [arrivalTask] : [],
          closeTasks: closeTasks,
          sourceId: source.sourceId
        };
        sourceSummary.state = summaryState(source.tasks);
        sourceSummary.display = aggregate(sourceSummary.displayTasks, metrics, 'exposure');
        sourceSummary.click = aggregate(sourceSummary.clickTasks, metrics, 'click');
        sourceSummary.landing = aggregate(sourceSummary.landingTasks, metrics, 'exposure');
        sourceSummary.close = aggregate(sourceSummary.closeTasks, metrics, 'click');
        sourceSummary.bounceEvents = (metrics.bounces[source.sourceId] || { events: 0 }).events;
        sourceSummary.bounceAvailable = sourceSummary.landing.hasData && !!metrics.bounces[source.sourceId];
        if (sourceSummary.directActions.length) {
          var sourceAction = metrics.sourceActions[source.sourceId];
          if (sourceAction) sourceSummary.click = { hasData: true, events: sourceAction.clickEvents, users: sourceAction.clicks };
        }
        summaryIndex[sourceSummary.id] = sourceSummary;
        var actions = cell(row, ''), details = document.createElement('button');
        details.type = 'button'; details.className = 'at-link'; details.dataset.objectDetail = sourceSummary.id; details.textContent = '详情'; actions.appendChild(details);
        rows.appendChild(row);
      });
      if (items.length) ui.atSourceRows.replaceChildren(rows); else tableEmpty(ui.atSourceRows, 13, '暂无来源统计数据');
    }
    function openSourceAnalysis() {
      var range = queryRange(); if (!range) return;
      ui.atSourceDialog.hidden = false;
      try { ui.atSourceDialog.showModal(); renderSourceOptions(currentMetrics, range); ui.atSourcePosition.focus(); } catch (exception) { ui.atSourceDialog.hidden = true; message('无法打开来源分析，请刷新后重试。'); }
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
    ui.atCreate.addEventListener('click', function () {
      openCreate(null);
      var filter = document.getElementById('atEventActivity');
      if (filter && activityFor(filter.value)) { ui.atActivity.value = filter.value; renderEntries(); }
    });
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
        page = 1; renderFilterOptions(); ui.atFilterActivity.value = activity.id; ui.atFilterState.value = 'all';
        ui.atQueryStart.value = start; ui.atQueryEnd.value = end;
        render(); closeCreate(true); message('已创建 ' + result.count + ' 个独立统计任务。');
        ui.atPanel.querySelector('.at-task-management').open = true;
        window.dispatchEvent(new CustomEvent('activity-tasks-updated', { detail: { activity: activity.id, start: start, end: end } }));
      }).catch(function (exception) {
        error(exception.detail || (exception.message === 'Bindings changed' ? '活动配置已变化，草稿已保留。请重新确认活动和统计对象。' : exception.message === 'Draft expired' ? '开始日期已过期，草稿已保留，请调整日期。' : '保存失败，草稿已保留。请检查本地任务数据和浏览器存储后重试。'));
      }).then(function () { setBusy(false); });
    });
    function handleTaskAction(event) {
      var groupButton = event.target.closest('button[data-activity-id]');
      if (groupButton) {
        var activityId = groupButton.dataset.activityId;
        collapsedActivities[activityId] = !collapsedActivities[activityId];
        var collapsed = !!collapsedActivities[activityId];
        groupButton.setAttribute('aria-expanded', String(!collapsed)); groupButton.title = collapsed ? '展开活动任务' : '收起活动任务';
        Array.from(ui.atRows.children).forEach(function (row) { if (row.dataset.activityId === activityId) row.hidden = collapsed; });
        return;
      }
      var detailsButton = event.target.closest('button[data-object-detail]');
      if (detailsButton) {
        var summary = summaryIndex[detailsButton.dataset.objectDetail]; if (!summary) return;
        activeDetailTrigger = detailsButton; renderDetails(summary); return;
      }
      var historyButton = event.target.closest('button[data-history-id]');
      if (historyButton) {
        try { records = readStored().tasks; }
        catch (exception) { message('本地任务读取失败，当前记录按已读取快照展示，原存储已保留。'); }
        try {
          var historical = records.concat(samples).find(function (item) { return item.id === historyButton.dataset.historyId; });
          if (!historical) { render(); message('该任务已在其他页面变化，请重新选择记录。'); return; }
          window.ActivityTrackingHistory.open({ task: historical, tasks: records.concat(samples), trigger: historyButton, onRepeat: openCreate, metricsForTask: function (task) { return task.demo ? demoMetrics({ start: dateTime(task.start, false), end: dateTime(task.end, true) })[task.id] : null; } });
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
    }
    ui.atRows.addEventListener('click', handleTaskAction); ui.atDetailDialog.addEventListener('click', handleTaskAction); ui.atSourceRows.addEventListener('click', handleTaskAction);
    ui.atSourceAnalysis.addEventListener('click', openSourceAnalysis);
    ui.atSourcePosition.addEventListener('change', function () { var range = queryRange(); if (range) renderSourceOptions(currentMetrics, range); });
    ui.atDetailClose.addEventListener('click', function () { ui.atDetailDialog.close(); }); ui.atDetailDone.addEventListener('click', function () { ui.atDetailDialog.close(); });
    ui.atDetailDialog.addEventListener('close', function () { ui.atDetailDialog.hidden = true; activeDetailId = null; if (activeDetailTrigger && activeDetailTrigger.isConnected) activeDetailTrigger.focus(); });
    ui.atSourceClose.addEventListener('click', function () { ui.atSourceDialog.close(); }); ui.atSourceDone.addEventListener('click', function () { ui.atSourceDialog.close(); });
    ui.atSourceDialog.addEventListener('close', function () {
      ui.atSourceDialog.hidden = true;
      (ui.atPanel.querySelector('.at-task-management').open ? ui.atSourceAnalysis : document.getElementById('atEventSources')).focus();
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
        closeStop(true); render(); window.dispatchEvent(new CustomEvent('activity-tasks-updated'));
        if (activeDetailId && summaryIndex[activeDetailId]) { renderDetails(summaryIndex[activeDetailId], true); ui.atDetailDone.focus(); } else ui.atCreate.focus();
        message(result.unchanged ? '该任务已经结束或已移除，无需再次操作。' : result.closedState === 'cancelled' ? '已取消待开始任务，记录已保留。' : '已提前结束统计，现有数据已保留。');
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
      try { records = readStored().tasks; renderFilterOptions(); render(); window.dispatchEvent(new CustomEvent('activity-tasks-updated')); }
      catch (exception) { message('其他页面的任务存储无法读取，当前记录已保留，暂不更新列表。'); }
    });
    ui.atPanel.hidden = false; refreshActivities(); renderEntries(); render(); if (sourceError && writable) message(sourceError);
    var lastDay = localDate(new Date()); window.setInterval(function () { var today = localDate(new Date()); if (today !== lastDay && !ui.atStopDialog.open && !ui.atCreateDialog.open) { lastDay = today; render(); } }, 30000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready); else ready();
})();
