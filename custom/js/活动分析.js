(function () {
  'use strict';

  function ready() {
    var ids = ['atLegacyTab', 'atTrackingTab', 'base', 'atPanel', 'atCreate', 'atFilterActivity', 'atFilterState', 'atCount', 'atRows', 'atCreateDialog', 'atForm', 'atActivity', 'atEntryOptions', 'atStart', 'atEnd', 'atError', 'atCreateCancel', 'atCreateClose', 'atStopDialog', 'atStopTitle', 'atStopText', 'atStopConfirm', 'atStopCancel', 'atStopClose', 'atMessage'];
    var ui = {};
    if (!ids.every(function (id) { ui[id] = document.getElementById(id); return !!ui[id]; })) return;
    var storageKey = 'business.activity-tracking.v1';
    var activities = [
      { id: 'first-deposit', name: '首充礼包', entries: [{ id: 'home-popup', name: '首页首充弹窗' }, { id: 'new-user-card', name: '新人列表首充卡' }, { id: 'activity-detail', name: '活动详情页', exposureOnly: true }] },
      { id: 'check-in', name: '签到挑战', entries: [{ id: 'home-banner', name: '首页签到横幅' }, { id: 'activity-list', name: '活动列表签到卡' }, { id: 'activity-detail', name: '活动详情页', exposureOnly: true }] },
      { id: 'weekend-tournament', name: '周末锦标赛', entries: [{ id: 'home-banner', name: '首页赛事横幅' }, { id: 'activity-list', name: '活动列表赛事卡' }, { id: 'activity-detail', name: '活动详情页', exposureOnly: true }] }
    ];
    var stateNames = { upcoming: '待开始', active: '统计中', ended: '已结束', stopped: '提前结束', cancelled: '已取消' };
    var records = [];
    var writable = true;
    var pendingStop = null;
    var createTrigger = null;
    var stopTrigger = null;

    function activityFor(id) { return activities.find(function (item) { return item.id === id; }); }
    function entryFor(activity, id) { return activity && activity.entries.find(function (item) { return item.id === id; }); }
    function localDate(date) {
      return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
    }
    function dateTime(value, afterDay) {
      var parts = value.split('-').map(Number);
      return new Date(parts[0], parts[1] - 1, parts[2] + (afterDay ? 1 : 0)).getTime();
    }
    function validDate(value) { return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && localDate(new Date(dateTime(value, false))) === value; }
    function stateOf(task) {
      if (task.closedState) return task.closedState;
      var now = Date.now();
      if (now < dateTime(task.start, false)) return 'upcoming';
      return now >= dateTime(task.end, true) ? 'ended' : 'active';
    }
    function message(text) { ui.atMessage.textContent = text; }
    function error(text) { ui.atError.textContent = text; ui.atError.hidden = !text; }
    function sample(id, activity, entry, exposure, clicks) {
      return { id: id, activity: activity, entry: entry, start: '2026-11-16', end: '2026-11-22', exposure: exposure, clicks: clicks, demo: true, collectionStart: dateTime('2026-11-16', false), closedState: null };
    }
    var samples = [sample('demo-first-popup', 'first-deposit', 'home-popup', 1000, 180), sample('demo-first-card', 'first-deposit', 'new-user-card', 800, 96), sample('demo-first-detail', 'first-deposit', 'activity-detail', 420, null), sample('demo-check-in-zero', 'check-in', 'home-banner', 156, 0)];
    function validTask(task) {
      var activity = task && activityFor(task.activity);
      var entry = task && entryFor(activity, task.entry);
      return task && typeof task.id === 'string' && !!entry && validDate(task.start) && validDate(task.end) && task.start <= task.end && task.demo === false && task.exposure === 0 && task.clicks === (entry.exposureOnly ? null : 0) && Number.isFinite(task.collectionStart) && (!task.closedState || ['stopped', 'cancelled'].indexOf(task.closedState) !== -1);
    }
    try {
      var saved = localStorage.getItem(storageKey);
      if (saved !== null) {
        var parsed = JSON.parse(saved);
        if (!Array.isArray(parsed) || !parsed.every(validTask) || new Set(parsed.map(function (task) { return task.id; })).size !== parsed.length) throw new Error('Invalid stored tasks');
        records = parsed;
      }
    } catch (exception) {
      writable = false;
      message('本地任务读取失败，已保留原存储。当前仅展示示例，暂不可保存任务；请检查浏览器存储后刷新。');
    }
    function persist(next) {
      if (!writable) throw new Error('本地任务存储不可用，请检查浏览器存储后刷新。');
      localStorage.setItem(storageKey, JSON.stringify(next));
      records = next;
    }
    function appendOption(select, value, label) {
      var option = document.createElement('option'); option.value = value; option.textContent = label; select.appendChild(option);
    }
    ui.atActivity.replaceChildren(); appendOption(ui.atActivity, '', '请选择活动');
    ui.atFilterActivity.replaceChildren(); appendOption(ui.atFilterActivity, 'all', '全部活动');
    activities.forEach(function (activity) { appendOption(ui.atActivity, activity.id, activity.name); appendOption(ui.atFilterActivity, activity.id, activity.name); });
    function renderEntries() {
      ui.atEntryOptions.replaceChildren();
      var activity = activityFor(ui.atActivity.value);
      if (!activity) { ui.atEntryOptions.textContent = '请先选择活动'; return; }
      activity.entries.forEach(function (entry) {
        var label = document.createElement('label'); label.className = 'at-entry-option';
        var input = document.createElement('input'); input.type = 'checkbox'; input.name = 'entries'; input.value = entry.id;
        label.append(input, document.createTextNode(entry.name + (entry.exposureOnly ? '（仅曝光）' : ''))); ui.atEntryOptions.appendChild(label);
      });
    }
    function cell(row, text, numeric) {
      var td = document.createElement('td'); td.textContent = text; if (numeric) td.className = 'at-num'; row.appendChild(td); return td;
    }
    function render() {
      var tasks = records.concat(samples).filter(function (task) { return (ui.atFilterActivity.value === 'all' || ui.atFilterActivity.value === task.activity) && (ui.atFilterState.value === 'all' || ui.atFilterState.value === stateOf(task)); });
      ui.atRows.replaceChildren();
      tasks.forEach(function (task) {
        var activity = activityFor(task.activity), entry = entryFor(activity, task.entry), state = stateOf(task);
        var row = document.createElement('tr');
        var nameCell = cell(row, activity.name);
        if (task.demo) { var demo = document.createElement('small'); demo.className = 'at-demo'; demo.textContent = '示例数据'; nameCell.appendChild(demo); }
        cell(row, entry.name);
        var period = cell(row, task.start + ' 至 ' + task.end);
        if (task.closedAt) { var closed = document.createElement('small'); closed.className = 'at-period-note'; closed.textContent = (state === 'cancelled' ? '取消于 ' : '停止于 ') + new Date(task.closedAt).toLocaleString('zh-CN', { hour12: false }); period.appendChild(closed); }
        var stateCell = cell(row, ''); var badge = document.createElement('span'); badge.className = 'at-badge'; badge.dataset.state = state; badge.textContent = stateNames[state]; stateCell.appendChild(badge);
        cell(row, task.demo ? task.exposure.toLocaleString('zh-CN') : '—', true);
        cell(row, !task.demo || entry.exposureOnly ? '—' : task.clicks.toLocaleString('zh-CN'), true);
        cell(row, !task.demo || entry.exposureOnly || task.exposure === 0 ? '—' : (task.clicks / task.exposure * 100).toFixed(2) + '%', true);
        var actions = cell(row, '');
        if (!task.demo && (state === 'active' || state === 'upcoming')) {
          var button = document.createElement('button'); button.type = 'button'; button.className = 'at-link'; button.dataset.taskId = task.id; button.textContent = state === 'upcoming' ? '取消任务' : '提前结束'; actions.appendChild(button);
        } else actions.textContent = '—';
        ui.atRows.appendChild(row);
      });
      if (!tasks.length) { var row = document.createElement('tr'); var empty = cell(row, '暂无符合条件的统计任务'); empty.colSpan = 8; empty.className = 'at-empty'; ui.atRows.appendChild(row); }
      ui.atCount.textContent = '共 ' + tasks.length + ' 条';
    }
    ui.base.setAttribute('role', 'tabpanel');
    ui.base.setAttribute('aria-labelledby', 'atLegacyTab');
    function selectTab(tracking, focus, remember) {
      ui.base.hidden = tracking; ui.atPanel.hidden = !tracking;
      document.body.classList.toggle('at-tracking-mode', tracking);
      ui.atLegacyTab.setAttribute('aria-selected', String(!tracking)); ui.atTrackingTab.setAttribute('aria-selected', String(tracking));
      ui.atLegacyTab.tabIndex = tracking ? -1 : 0; ui.atTrackingTab.tabIndex = tracking ? 0 : -1;
      if (focus) (tracking ? ui.atTrackingTab : ui.atLegacyTab).focus();
      if (tracking) render();
      if (remember) {
        window.scrollTo(0, 0);
        try {
          var url = new URL(window.location.href);
          if (tracking) url.searchParams.set('view', 'tracking'); else url.searchParams.delete('view');
          window.history.replaceState(window.history.state, '', url.href);
        } catch (exception) { /* Some local-file previews restrict history updates. */ }
      }
      try {
        if (window.parent !== window && window.parent.$axure && window.parent.$axure.player) {
          var player = window.parent.$axure.player;
          if (typeof player.resizeContent === 'function') player.resizeContent(true);
          if (typeof player.refreshViewPort === 'function') player.refreshViewPort();
        }
      } catch (exception) { /* A standalone page does not require the Axure player. */ }
    }
    [ui.atLegacyTab, ui.atTrackingTab].forEach(function (tab, index) {
      tab.addEventListener('click', function () { selectTab(index === 1, false, true); });
      tab.addEventListener('keydown', function (event) {
        var next;
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') next = index === 0;
        if (event.key === 'Home') next = false;
        if (event.key === 'End') next = true;
        if (typeof next === 'boolean') { event.preventDefault(); selectTab(next, true, true); }
      });
    });
    function show(dialog) { dialog.hidden = false; try { dialog.showModal(); } catch (exception) { dialog.hidden = true; throw exception; } }
    function closeCreate() { ui.atCreateDialog.close(); }
    function closeStop() { ui.atStopDialog.close(); }
    ui.atCreate.addEventListener('click', function () {
      createTrigger = document.activeElement; ui.atForm.reset(); error(''); renderEntries();
      ui.atStart.min = localDate(new Date()); ui.atEnd.min = ui.atStart.min;
      ui.atStart.value = ui.atStart.min; ui.atEnd.value = ui.atStart.min;
      try { show(ui.atCreateDialog); ui.atActivity.focus(); } catch (exception) { message('无法打开新增任务窗口，请刷新后重试。'); }
    });
    ui.atActivity.addEventListener('change', function () { renderEntries(); error(''); });
    ui.atStart.addEventListener('change', function () { ui.atEnd.min = ui.atStart.value || localDate(new Date()); });
    ui.atCreateCancel.addEventListener('click', closeCreate); ui.atCreateClose.addEventListener('click', closeCreate);
    ui.atCreateDialog.addEventListener('close', function () { ui.atCreateDialog.hidden = true; ui.atForm.reset(); renderEntries(); error(''); if (createTrigger && createTrigger.isConnected) createTrigger.focus(); });
    ui.atForm.addEventListener('submit', function (event) {
      event.preventDefault(); error('');
      var activity = activityFor(ui.atActivity.value);
      var entries = Array.from(ui.atEntryOptions.querySelectorAll('input:checked')).map(function (input) { return input.value; });
      var start = ui.atStart.value, end = ui.atEnd.value, now = Date.now();
      if (!activity) { error('请选择活动。'); return; }
      if (!entries.length) { error('请至少选择一个展示入口。'); return; }
      if (!validDate(start) || !validDate(end)) { error('请选择有效的开始日期和结束日期。'); return; }
      if (start < localDate(new Date())) { error('开始日期不得早于今天；统计任务不补采历史数据。'); return; }
      if (end < start) { error('结束日期不得早于开始日期。'); return; }
      var collectionStart = Math.max(now, dateTime(start, false));
      var conflicts = records.concat(samples).some(function (task) { return task.activity === activity.id && entries.indexOf(task.entry) !== -1 && stateOf(task) !== 'cancelled' && collectionStart < (task.closedAt || dateTime(task.end, true)) && dateTime(end, true) > task.collectionStart; });
      if (conflicts) { error('该活动的所选入口已存在时段重叠的任务，请调整入口或统计日期。'); return; }
      var next = entries.map(function (entryId, index) { var entry = entryFor(activity, entryId); return { id: 'task-' + now + '-' + index + '-' + Math.random().toString(36).slice(2, 9), activity: activity.id, entry: entryId, start: start, end: end, exposure: 0, clicks: entry.exposureOnly ? null : 0, demo: false, collectionStart: collectionStart, closedState: null }; });
      try { persist(next.concat(records)); } catch (exception) { error('保存失败，草稿已保留。请检查浏览器本地存储后重试。'); return; }
      ui.atFilterActivity.value = 'all'; ui.atFilterState.value = 'all'; render(); closeCreate();
      message('已创建 ' + next.length + ' 条入口统计任务。尚未收到数据，人数和点击率显示「—」。');
    });
    ui.atRows.addEventListener('click', function (event) {
      var button = event.target.closest('button[data-task-id]'); if (!button) return;
      var task = records.find(function (item) { return item.id === button.dataset.taskId; }); if (!task) return;
      var state = stateOf(task); if (state !== 'upcoming' && state !== 'active') { render(); return; }
      pendingStop = task.id; stopTrigger = button;
      ui.atStopTitle.textContent = state === 'upcoming' ? '取消统计任务' : '提前结束统计';
      ui.atStopConfirm.textContent = state === 'upcoming' ? '确认取消任务' : '确认提前结束';
      ui.atStopText.textContent = activityFor(task.activity).name + ' · ' + entryFor(activityFor(task.activity), task.entry).name + (state === 'upcoming' ? '：取消后将不再开始采集，任务记录保留。' : '：结束后立即停止采集，已产生的数据和任务记录保留，不补采历史数据。');
      try { show(ui.atStopDialog); ui.atStopCancel.focus(); } catch (exception) { pendingStop = null; message('无法打开确认窗口，请刷新后重试。'); }
    });
    ui.atStopCancel.addEventListener('click', closeStop); ui.atStopClose.addEventListener('click', closeStop);
    ui.atStopDialog.addEventListener('close', function () { ui.atStopDialog.hidden = true; pendingStop = null; if (stopTrigger && stopTrigger.isConnected) stopTrigger.focus(); else ui.atCreate.focus(); });
    ui.atStopConfirm.addEventListener('click', function () {
      var task = records.find(function (item) { return item.id === pendingStop; }); if (!task) { closeStop(); return; }
      var state = stateOf(task);
      if (state !== 'upcoming' && state !== 'active') { closeStop(); render(); message('该任务已经结束，无需再次操作。'); return; }
      var closedState = state === 'upcoming' ? 'cancelled' : 'stopped';
      var next = records.map(function (item) { return item.id === task.id ? Object.assign({}, item, { closedState: closedState, closedAt: Date.now() }) : item; });
      try { persist(next); } catch (exception) { ui.atStopText.textContent = '保存失败，任务仍保持原状态。请检查浏览器本地存储后重试，或取消本次操作。'; return; }
      closeStop(); render(); message(closedState === 'cancelled' ? '已取消待开始任务，记录已保留。' : '已提前结束统计，现有数据已保留。');
      ui.atCreate.focus();
    });
    ui.atFilterActivity.addEventListener('change', render); ui.atFilterState.addEventListener('change', render);
    renderEntries(); render(); selectTab(new URLSearchParams(window.location.search).get('view') === 'tracking', false);
    var lastDay = localDate(new Date());
    window.setInterval(function () {
      var today = localDate(new Date());
      if (today !== lastDay && !ui.atPanel.hidden && !ui.atStopDialog.open && !ui.atCreateDialog.open) { lastDay = today; render(); }
    }, 30000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready); else ready();
})();
