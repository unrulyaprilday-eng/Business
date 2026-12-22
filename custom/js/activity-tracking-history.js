(function (window) {
  'use strict';

  const key = 'business.activity-tracking.v2';
  const previousKey = 'business.activity-tracking.v1';
  const labels = { upcoming: '待开始', active: '采集中', ended: '已结束', stopped: '提前结束', cancelled: '已取消' };
  const pad = value => String(value).padStart(2, '0');
  function date(value = Date.now()) {
    const d = new Date(value);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function time(value) {
    if (!Number.isFinite(value)) return '—';
    const d = new Date(value);
    return date(value) + ' ' + [d.getHours(), d.getMinutes(), d.getSeconds()].map(pad).join(':');
  }
  function midnight(day, next = false) {
    const parts = day.split('-').map(Number);
    return new Date(parts[0], parts[1] - 1, parts[2] + Number(next)).getTime();
  }
  function valid(day) {
    return typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) && date(midnight(day)) === day;
  }
  function state(task, now = Date.now()) {
    if (task.closedState) return task.closedState;
    if (now < midnight(task.start)) return 'upcoming';
    return now < midnight(task.end, true) ? 'active' : 'ended';
  }
  function period(task) {
    const end = task.closedState === 'stopped' && task.closedAt ? date(task.closedAt) : task.end;
    return task.start + ' 至 ' + end;
  }

  // Pre-snapshot records used fixed codes. Never guess a current binding from a display name.
  const legacy = {
    'first-deposit': ['新客礼包', { 'home-popup': '首页首充弹窗', 'new-user-card': '新人列表首充卡',
      'activity-detail': '首充详情页', 'activity-detail-recharge': '去充值' }],
    'check-in': ['签到挑战', { 'home-banner': '首页签到横幅', 'activity-list': '活动列表签到卡',
      'activity-detail': '签到活动页', 'activity-detail-check-in': '立即签到' }],
    'weekend-tournament': ['周末锦标赛', { 'home-banner': '首页赛事横幅', 'activity-list': '活动列表赛事卡',
      'activity-detail': '锦标赛活动页', 'activity-detail-register': '立即报名' }]
  };
  function log(action, at, task) {
    return { at, action, note: task ? task.name + ' · ' + period(task) + ' · ' + task.points.map(p => p.name).join('、') : '' };
  }
  function requireData(ok) {
    if (!ok) throw new Error('任务数据异常，已保留原记录，请检查本地存储。');
  }
  function unique(list) {
    return new Set(list.map(item => item.id)).size === list.length;
  }
  function migrate(items) {
    const groups = new Map();
    for (const old of items) {
      requireData(old && old.demo === false && old.exposure === 0 && (old.clicks === null || old.clicks === 0));
      const fallback = legacy[old.activity];
      const name = old.activitySnapshot?.name || fallback?.[0];
      const point = old.objectSnapshot || { id: old.entry, name: fallback?.[1]?.[old.entry],
        kind: old.entry.startsWith('activity-detail') ? 'page' : 'entry' };
      requireData(point.id === old.entry && (!old.activitySnapshot || old.activitySnapshot.id === old.activity));
      const batch = /^task-(\d+)-(\d+)-[a-z0-9]+$/.exec(old.id);
      const sameSave = batch && Number(batch[1]) === old.createdAt;
      const group = sameSave ? JSON.stringify([old.createdAt, old.activity, name, old.start, old.end,
        old.collectionStart, old.closedState, old.closedAt]) : old.id;
      if (!groups.has(group)) {
        groups.set(group, { id: old.id, activity: old.activity, name, start: old.start, end: old.end,
          createdAt: old.createdAt ?? null, collectionStart: old.collectionStart, closedState: old.closedState || null,
          closedAt: old.closedAt ?? null, points: [], logs: [] });
      }
      const task = groups.get(group);
      const business = point.button || /^page:button:/.test(point.id);
      const label = point.eventKind === 'close' && !point.name.includes('关闭') ? point.name + '关闭' : point.name;
      task.points.push({ id: point.id, name: label, group: point.kind === 'entry' ? 'entry' : business ? 'business' : 'page' });
    }
    const tasks = Array.from(groups.values());
    for (const task of tasks) {
      task.logs.push(log('创建任务', task.createdAt));
      if (task.closedState) task.logs.push(log(labels[task.closedState], task.closedAt));
    }
    return tasks;
  }

  function populated(value) { return typeof value === 'string' && value.length > 0; }
  function read() {
    const raw = window.localStorage.getItem(key);
    const previous = raw === null ? window.localStorage.getItem(previousKey) : null;
    const items = JSON.parse(raw ?? previous ?? '[]');
    requireData(Array.isArray(items) && unique(items));
    const tasks = previous === null ? items : migrate(items);
    for (const t of tasks) {
      requireData(populated(t.id) && populated(t.activity) && populated(t.name) && !t.demo &&
        valid(t.start) && valid(t.end) && t.start <= t.end && Number.isFinite(t.collectionStart) &&
        t.collectionStart >= midnight(t.start) && t.collectionStart < midnight(t.end, true) &&
        (!t.closedState || ['stopped', 'cancelled'].includes(t.closedState)) &&
        (t.closedAt == null || Number.isFinite(t.closedAt)) && Array.isArray(t.logs) &&
        t.logs.every(l => l && populated(l.action) && (l.at === null || Number.isFinite(l.at))) &&
        Array.isArray(t.points) && t.points.length && unique(t.points) &&
        t.points.every(p => populated(p.id) && populated(p.name) && ['entry', 'page', 'business'].includes(p.group)));
    }
    return { tasks, raw, previous };
  }
  function readSafe() {
    try { return read(); }
    catch (error) { throw new Error('本地任务读取失败，已保留原记录，请检查浏览器存储后刷新。'); }
  }

  function saveDraft(tasks, original, draft, now) {
    const { activity, start, end, ids } = draft;
    if (!activity) throw new Error('请选择活动。');
    if (!valid(start) || !valid(end) || start > end) throw new Error('请选择有效的采集时段，结束日期不能早于开始日期。');
    if (start < date(now)) throw new Error('开始日期不能早于今天。');
    if (!ids.length) throw new Error('请至少选择一个采集点。');
    const catalog = window.ActivityTrackingCatalog;
    const live = catalog.options().find(o => o.value === activity);
    if (!live) throw new Error('活动已不可用，请重新选择。');
    const points = catalog.points(activity, start, end).filter(p => ids.includes(p.id));
    if (points.length !== ids.length) throw new Error('采集点关联已变化，请重新选择活动和采集点。');
    const collectionStart = Math.max(now, midnight(start));
    for (const task of tasks) {
      if (task === original || task.activity !== activity || task.closedState ||
          task.collectionStart >= midnight(end, true) || midnight(task.end, true) <= collectionStart) continue;
      const duplicate = task.points.find(p => ids.includes(p.id));
      if (duplicate) throw new Error('「' + duplicate.name + '」与已有任务（' + period(task) + '）时段重叠，请调整时段或采集点。');
    }
    const task = original || { id: 'task-' + now + '-' + Math.random().toString(36).slice(2, 10),
      createdAt: now, closedState: null, logs: [] };
    Object.assign(task, { activity, name: live.label, points, start, end, collectionStart });
    task.logs.push(log(original ? '编辑任务' : '创建任务', now, task));
    if (!original) tasks.unshift(task);
    return task;
  }

  function change(action, snapshot, draft) {
    function commit() {
      const { tasks, raw, previous } = readSafe();
      const now = Date.now();
      let task = snapshot && tasks.find(t => t.id === snapshot.id);
      if (snapshot && (!task || JSON.stringify(task) !== JSON.stringify(snapshot) ||
          state(task, now) !== (action === 'stop' ? 'active' : 'upcoming'))) {
        throw new Error('任务已变化，请关闭弹窗后重新查看。');
      }
      if (action === 'cancel' || action === 'stop') {
        task.closedState = action === 'cancel' ? 'cancelled' : 'stopped';
        task.closedAt = now;
        task.logs.push(log(labels[task.closedState], now));
      } else {
        task = saveDraft(tasks, task, draft, now);
      }
      if (window.localStorage.getItem(key) !== raw ||
          (raw === null && window.localStorage.getItem(previousKey) !== previous)) {
        throw new Error('任务记录已更新，请重试。');
      }
      try { window.localStorage.setItem(key, JSON.stringify(tasks)); }
      catch (error) { throw new Error('保存失败，请检查浏览器存储后重试。'); }
      return { tasks, task };
    }
    const locks = window.navigator?.locks;
    return locks?.request ? locks.request(key, commit) : Promise.resolve().then(commit);
  }

  window.ActivityTrackingHistory = { key, previousKey, date, time, midnight, valid, state, labels, period, read: readSafe, change };
}(window));
