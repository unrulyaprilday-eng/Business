(function (global) {
  'use strict';

  var active = null;

  function dayTime(value, nextDay) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
    var parts = value.split('-').map(Number);
    var day = new Date(parts[0], parts[1] - 1, parts[2]);
    if (day.getFullYear() !== parts[0] || day.getMonth() !== parts[1] - 1 || day.getDate() !== parts[2]) return NaN;
    return nextDay ? new Date(parts[0], parts[1] - 1, parts[2] + 1).getTime() : day.getTime();
  }

  function timeText(value) {
    if (!Number.isFinite(value)) return '未记录';
    var date = new Date(value);
    function pad(number) { return String(number).padStart(2, '0'); }
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes()) + ':' + pad(date.getSeconds());
  }

  function conflicts(tasks, activityId, entryIds, startTime, endExclusiveTime) {
    if (!Array.isArray(tasks) || typeof activityId !== 'string' || !activityId || !Array.isArray(entryIds) || !entryIds.length || entryIds.some(function (id) { return typeof id !== 'string' || !id; }) || !Number.isFinite(startTime) || !Number.isFinite(endExclusiveTime)) throw new Error('Invalid conflict request');
    var start = Math.max(startTime, Date.now());
    if (start >= endExclusiveTime) throw new Error('Invalid collection interval');
    return tasks.filter(function (task) {
      if (!task || typeof task !== 'object') throw new Error('Invalid existing task');
      if (task.activity !== activityId || entryIds.indexOf(task.entry) === -1 || task.closedState === 'cancelled') return false;
      var planStart = dayTime(task.start, false), planEnd = dayTime(task.end, true);
      if (!Number.isFinite(planStart) || !Number.isFinite(planEnd) || planStart >= planEnd || !Number.isFinite(task.collectionStart) || task.collectionStart < planStart || task.collectionStart >= planEnd || (task.closedState && task.closedState !== 'stopped') || (task.closedAt !== undefined && !Number.isFinite(task.closedAt)) || (task.closedState === 'stopped' && !Number.isFinite(task.closedAt))) throw new Error('Invalid existing collection interval: ' + (task.id || 'unknown'));
      var finish = planEnd;
      if (Number.isFinite(task.closedAt)) {
        if (task.closedAt < task.collectionStart) throw new Error('Invalid existing close time: ' + (task.id || 'unknown'));
        finish = Math.min(finish, task.closedAt);
      }
      return task.collectionStart < finish && start < finish && endExclusiveTime > task.collectionStart;
    });
  }

  function addText(parent, tagName, text, className) {
    var element = document.createElement(tagName);
    element.textContent = text;
    if (className) element.className = className;
    parent.appendChild(element);
    return element;
  }

  function periodText(task) {
    if (task.closedState === 'cancelled') return '未采集 · 原计划 ' + task.start + ' 至 ' + task.end;
    if (Number.isFinite(task.collectionStart) && task.collectionStart > Date.now()) return '计划 ' + task.start + ' 至 ' + task.end;
    var start = Number.isFinite(task.collectionStart) ? timeText(task.collectionStart) : '起点未记录';
    var planEnd = dayTime(task.end, true);
    if (task.closedState === 'stopped') return start + ' 至 ' + timeText(task.closedAt);
    if (Number.isFinite(planEnd) && Date.now() >= planEnd) return start + ' 至 ' + timeText(planEnd - 1000);
    return start + ' 至 ' + task.end + '（计划含当日）';
  }

  function stateOf(task) {
    if (task.closedState === 'cancelled') return '已取消';
    if (task.closedState === 'stopped') return '提前结束';
    if (Date.now() < dayTime(task.start, false)) return '待开始';
    return Date.now() >= dayTime(task.end, true) ? '已结束' : '统计中';
  }

  function markTask(row, task, selected) {
    row.dataset.taskId = task.id;
    if (task.id === selected.id) { row.className = 'at-history-current'; row.setAttribute('aria-current', 'true'); }
    var period = addText(row, 'td', periodText(task));
    var label = (task.id === selected.id ? '当前任务 · ' : '') + (task.demo ? '示例 · ' : '') + '任务 ' + task.id;
    addText(period, 'small', label, 'at-history-task').title = task.id;
  }

  function eventsFor(task, now) {
    var events = [];
    function event(name, at) { events.push({ task: task, name: name, at: Number.isFinite(at) ? at : null }); }
    if (Number.isFinite(task.createdAt)) event('创建任务', task.createdAt);
    else if (Number.isFinite(task.collectionStart) && task.collectionStart <= now && task.closedState !== 'cancelled') event('已知采集起点（创建时间未记录）', task.collectionStart);
    else event('原计划开始（创建时间未记录）', dayTime(task.start, false));
    if (task.closedState === 'cancelled') event('取消任务' + (Number.isFinite(task.closedAt) ? '' : '（操作时间未记录）'), task.closedAt);
    else if (task.closedState === 'stopped') event('提前结束' + (Number.isFinite(task.closedAt) ? '' : '（操作时间未记录）'), task.closedAt);
    else {
      var planEnd = dayTime(task.end, true);
      if (Number.isFinite(planEnd) && planEnd <= now) event('到期自动结束', planEnd);
    }
    return events;
  }

  function close() {
    if (!active) return;
    var state = active;
    if (state.dialog.open && typeof state.dialog.close === 'function') state.dialog.close();
    finishClose(state);
  }

  function finishClose(state) {
    if (active !== state) return;
    active = null;
    state.dialog.hidden = true;
    state.cleanups.forEach(function (cleanup) { cleanup(); });
    if (state.trigger && state.trigger.isConnected && typeof state.trigger.focus === 'function') state.trigger.focus();
    else if (typeof state.onLocate === 'function') state.onLocate(state.task);
  }

  function open(options) {
    if (!options || !options.task || !Array.isArray(options.tasks)) throw new Error('Invalid history request');
    var ids = ['atHistoryDialog', 'atHistoryTitle', 'atHistoryScope', 'atHistoryRows', 'atRunRows', 'atHistoryClose', 'atHistoryDone'];
    var ui = {};
    ids.forEach(function (id) { ui[id] = document.getElementById(id); if (!ui[id]) throw new Error('Missing history element: ' + id); });
    if (active) close();
    var selected = options.task;
    var related = options.tasks.filter(function (task) { return task && task.activity === selected.activity && task.entry === selected.entry; });
    if (!related.some(function (task) { return task.id === selected.id; })) related.push(selected);
    var seen = new Set();
    related = related.filter(function (task) { if (seen.has(task.id)) return false; seen.add(task.id); return true; });
    var activity = selected.activitySnapshot || {}, object = selected.objectSnapshot || {};
    ui.atHistoryTitle.textContent = '任务历史 · ' + (object.name || selected.entry);
    ui.atHistoryScope.textContent = (activity.name || selected.activity) + ' · 共 ' + related.length + ' 期 · 按完整统计时段展示';
    var runs = document.createDocumentFragment();
    related.slice().sort(function (a, b) {
      if (a.id === selected.id) return -1;
      if (b.id === selected.id) return 1;
      return b.collectionStart - a.collectionStart;
    }).forEach(function (task) {
      var row = document.createElement('tr'), exposureOnly = !!(task.objectSnapshot && task.objectSnapshot.exposureOnly);
      markTask(row, task, selected);
      var measured = task.demo && typeof options.metricsForTask === 'function' ? options.metricsForTask(task) : null;
      var exposureEvents = measured ? measured.exposureEvents : null, exposureAccounts = measured ? measured.exposure : null;
      var clickEvents = measured && !exposureOnly ? measured.clickEvents : null, clickAccounts = measured && !exposureOnly ? measured.clicks : null;
      addText(row, 'td', exposureEvents === null ? '—' : exposureEvents.toLocaleString('zh-CN'), 'at-num');
      addText(row, 'td', clickEvents === null ? '—' : clickEvents.toLocaleString('zh-CN'), 'at-num');
      addText(row, 'td', exposureEvents > 0 && clickEvents !== null ? (clickEvents / exposureEvents * 100).toFixed(2) + '%' : '—', 'at-num');
      addText(row, 'td', exposureAccounts === null ? '—' : exposureAccounts.toLocaleString('zh-CN'), 'at-num');
      addText(row, 'td', clickAccounts === null ? '—' : clickAccounts.toLocaleString('zh-CN'), 'at-num');
      addText(row, 'td', exposureAccounts > 0 && clickAccounts !== null ? (clickAccounts / exposureAccounts * 100).toFixed(2) + '%' : '—', 'at-num');
      addText(row, 'td', stateOf(task));
      runs.appendChild(row);
    });
    ui.atRunRows.replaceChildren(runs);
    var now = Date.now(), events = [];
    related.forEach(function (task) { events = events.concat(eventsFor(task, now)); });
    events.sort(function (a, b) { return (b.at === null ? -Infinity : b.at) - (a.at === null ? -Infinity : a.at); });
    var fragment = document.createDocumentFragment();
    events.forEach(function (event) {
      var task = event.task, row = document.createElement('tr');
      markTask(row, task, selected);
      addText(row, 'td', event.name);
      addText(row, 'td', timeText(event.at));
      fragment.appendChild(row);
    });
    ui.atHistoryRows.replaceChildren(fragment);
    var state = { task: selected, dialog: ui.atHistoryDialog, trigger: options.trigger || document.activeElement, onLocate: options.onLocate, cleanups: [] };
    function listen(element, type, handler) { element.addEventListener(type, handler); state.cleanups.push(function () { element.removeEventListener(type, handler); }); }
    active = state;
    listen(ui.atHistoryClose, 'click', close);
    listen(ui.atHistoryDone, 'click', close);
    listen(ui.atHistoryDialog, 'close', function () { finishClose(state); });
    listen(ui.atHistoryDialog, 'cancel', function (event) { event.preventDefault(); close(); });
    var repeat = document.getElementById('atHistoryRepeat');
    if (repeat) {
      repeat.hidden = typeof options.onRepeat !== 'function';
      if (!repeat.hidden) listen(repeat, 'click', function () { close(); options.onRepeat(selected); });
    }
    ui.atHistoryDialog.hidden = false;
    try { ui.atHistoryDialog.showModal(); ui.atHistoryDone.focus(); }
    catch (exception) { finishClose(state); throw exception; }
  }

  global.ActivityTrackingHistory = { open: open, close: close, conflicts: conflicts };
})(window);
