(function (window, document) {
  'use strict';

  function ready() {
    const history = window.ActivityTrackingHistory, report = window.ActivityEventReport, catalog = window.ActivityTrackingCatalog;
    const ui = {};
    const ids = 'Panel Filters FilterActivity QueryStart QueryEnd FilterState Reset Count Export Create Message Rows Prev PageText Next ' +
      'CreateDialog FormTitle Form Activity Start End Entries Hint Error Save StopDialog StopTitle StopText StopError Confirm ' +
      'DetailDialog DetailTitle DetailBody';
    if (!ids.split(' ').every(id => (ui[id] = document.getElementById('at' + id)))) return;
    if (!history || !report || !catalog) {
      ui.Message.textContent = '统计模块加载失败，请刷新重试。';
      ui.Create.disabled = ui.Export.disabled = true;
      return;
    }

    const expanded = new Set([report.samples[0].id]);
    const pageSize = 10;
    let page = 1, records = [], filtered = [], query = {}, readError = '';
    let editing = null, confirmation = null, busy = false;
    const allTasks = () => records.concat(report.samples);
    const status = task => history.labels[history.state(task)];
    function append(parent, tag, text, className) {
      const el = document.createElement(tag);
      if (text != null) el.textContent = text;
      if (className) el.className = className;
      parent.appendChild(el);
      return el;
    }
    function cell(row, text, cls) { return append(row, 'td', text, cls); }
    function button(parent, label, task, action, cls = 'at-link') {
      const el = append(parent, 'button', label, cls);
      el.type = 'button';
      el.dataset.action = action;
      el.dataset.id = task.id;
      return el;
    }
    function table(parent, columns, cls = 'at-detail-table') {
      const el = append(parent, 'table', null, cls);
      const tr = append(append(el, 'thead'), 'tr');
      columns.forEach((label, i) => {
        const th = append(tr, 'th', label, cls === 'at-result-table' && i > 0 && i < 7 ? 'at-num' : '');
        th.scope = 'col';
      });
      return append(el, 'tbody');
    }
    function feedback(message = '', error = false) {
      ui.Message.className = 'at-feedback' + (error || readError ? ' at-error' : '');
      ui.Message.textContent = readError || message;
    }

    function detailsRow(task, container) {
      const inset = append(container, 'div', null, 'at-inset');
      const body = table(inset, report.columns, 'at-result-table');
      body.parentNode.setAttribute('aria-label', task.name + ' · ' + history.period(task) + ' · 统计结果');
      for (const point of task.points) {
        const row = append(body, 'tr');
        const link = button(cell(row), point.name, task, 'point', 'at-link at-point-link');
        link.dataset.point = point.id;
        link.title = report.definition(point);
        const values = report.values(point);
        values.slice(1, 7).forEach(value => cell(row, value, 'at-num'));
        cell(row, values[7], 'at-result');
      }
      const review = append(inset, 'div', null, 'at-review');
      for (const [label, value] of report.review(task)) append(append(review, 'span', label), 'strong', value);
      if (!task.demo) {
        const messages = { upcoming: '待开始', cancelled: '已取消，未采集数据' };
        append(review, 'span', messages[history.state(task)] || '暂无采集数据');
      }
      if (task.points.some(p => p.group === 'entry' || p.id.startsWith('page:source:direct:'))) {
        button(review, '来源分析', task, 'sources');
      }
    }
    function setExpanded(row, task, open) {
      const detail = row.nextElementSibling;
      row.classList.toggle('is-expanded', open);
      const arrow = row.querySelector('.at-toggle');
      arrow.setAttribute('aria-label', (open ? '收起' : '展开') + task.name + '统计');
      for (const control of row.querySelectorAll('button[data-action="toggle"]')) {
        control.setAttribute('aria-expanded', String(open));
        control.setAttribute('aria-controls', detail.id);
      }
      if (open && !detail.firstChild) {
        const container = cell(detail);
        container.colSpan = 9;
        detailsRow(task, container);
      }
      detail.hidden = !open;
    }

    function taskRow(task, index) {
      const row = append(ui.Rows, 'tr', null, 'at-task-row');
      const arrow = button(cell(row), null, task, 'toggle', 'at-toggle');
      append(arrow, 'span', null, 'at-caret').setAttribute('aria-hidden', 'true');
      const name = cell(row);
      button(name, task.name, task, 'toggle', 'at-name');
      if (task.demo) append(name, 'span', '示例', 'at-demo');
      cell(row, history.period(task)).title = '计划采集：' + task.start + ' 至 ' + task.end;
      button(cell(row), task.points.length + ' 个', task, 'toggle').title = task.points.map(p => p.name).join('、');
      report.summary(task).slice(3).forEach(value => {
        cell(row, value, 'at-num').title = '仅统计已选推广入口，跨入口按账号去重';
      });
      const state = history.state(task);
      append(cell(row), 'span', history.labels[state], 'at-badge').dataset.state = state;
      const ops = cell(row, null, 'at-ops');
      button(ops, '详情', task, 'detail');
      if (state === 'active') button(ops, '结束', task, 'stop', 'at-link at-danger');
      else if (state === 'upcoming') {
        button(ops, '编辑', task, 'edit');
        button(ops, '取消', task, 'cancel', 'at-link at-danger');
      } else button(ops, '再次采集', task, 'repeat').disabled = !!readError;
      const detail = append(ui.Rows, 'tr', null, 'at-expanded');
      detail.id = 'atResult' + index;
      setExpanded(row, task, expanded.has(task.id));
    }

    function matches(task) {
      const stop = task.closedState === 'stopped' && task.closedAt ? history.date(task.closedAt) : task.end;
      return (!query.activity || task.activity === query.activity) &&
        (!query.state || history.state(task) === query.state) &&
        (!query.start || query.start <= stop) && (!query.end || query.end >= task.start);
    }
    function render() {
      filtered = allTasks().filter(matches);
      const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
      page = Math.max(1, Math.min(page, pages));
      ui.Rows.replaceChildren();
      filtered.slice((page - 1) * pageSize, page * pageSize).forEach(taskRow);
      if (!filtered.length) cell(append(ui.Rows, 'tr'), '未找到符合条件的采集任务', 'at-empty').colSpan = 9;
      ui.Count.textContent = '共 ' + filtered.length + ' 条' + (query.start || query.end ? ' · 按时段交集筛选，显示完整任务数据' : '');
      ui.Export.disabled = !filtered.length;
      ui.Create.disabled = !!readError;
      ui.Prev.disabled = page === 1;
      ui.Next.disabled = page === pages;
      ui.PageText.textContent = page + ' / ' + pages;
    }
    const types = {
      legacy: '通用活动', static: '固定活动', 'new-user-gift': '新客礼包配置', 'first-recharge': '首充配置',
      'special-pack': '特惠礼包', 'reward-wheel': '任务转盘', 'lucky-wheel': '幸运转盘配置',
      'flash-rebate': '打码赠金配置', 'weekly-card': '周卡配置', 'red-packet': '红包雨配置'
    };
    function options(select, choices, placeholder, initial, selected) {
      select.replaceChildren();
      append(select, 'option', placeholder).value = initial;
      const labels = new Set();
      for (const { value, label } of choices) {
        let name = label;
        if (choices.some(other => other.value !== value && other.label === label)) {
          const [, type, code] = value.split(':');
          name += '（' + (types[type] || code || value) + '）';
          if (labels.has(name)) name += ' · ' + code;
        }
        labels.add(name);
        append(select, 'option', name).value = value;
      }
      select.value = choices.some(o => o.value === selected) ? selected : initial;
    }
    function updateFilter() {
      const choices = new Map();
      function include(id, name) {
        if (!choices.has(id)) choices.set(id, new Set());
        choices.get(id).add(name);
      }
      allTasks().forEach(t => include(t.activity, t.name));
      catalog.options().forEach(o => include(o.value, o.label));
      options(ui.FilterActivity, Array.from(choices, ([value, names]) => ({ value, label: Array.from(names).join(' / ') })),
        '全部活动', 'all', ui.FilterActivity.value);
    }
    function reset() {
      ui.FilterActivity.value = ui.FilterState.value = 'all';
      ui.QueryStart.value = ui.QueryEnd.value = '';
      query = {};
      page = 1;
      feedback();
    }
    function reload() {
      try { records = history.read().tasks; readError = ''; }
      catch (error) { readError = error.message; records = []; }
      updateFilter();
      feedback();
      render();
    }
    ui.Filters.addEventListener('submit', event => {
      event.preventDefault();
      const start = ui.QueryStart.value, end = ui.QueryEnd.value;
      if ((start && !history.valid(start)) || (end && !history.valid(end)) || (start && end && start > end)) {
        feedback('查询时段无效，结束日期不能早于开始日期。', true);
        return;
      }
      query = { start, end, activity: ui.FilterActivity.value === 'all' ? '' : ui.FilterActivity.value,
        state: ui.FilterState.value === 'all' ? '' : ui.FilterState.value };
      feedback();
      page = 1;
      render();
    });
    ui.Reset.addEventListener('click', () => { reset(); render(); });
    ui.Prev.addEventListener('click', () => { page--; render(); });
    ui.Next.addEventListener('click', () => { page++; render(); });

    function show(dialog) {
      dialog.hidden = false;
      try { dialog.showModal(); }
      catch (error) { dialog.hidden = true; feedback('弹窗打开失败，请刷新后重试。', true); }
    }
    for (const dialog of [ui.CreateDialog, ui.StopDialog, ui.DetailDialog]) {
      dialog.addEventListener('close', () => { if (!dialog.open) dialog.hidden = true; });
      dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
      dialog.addEventListener('click', event => {
        if (!busy && event.target.closest('[data-dismiss]')) dialog.close();
      });
    }
    function meta(rows) {
      const dl = append(ui.DetailBody, 'dl', null, 'at-meta');
      for (const [label, value] of rows) {
        append(dl, 'dt', label);
        append(dl, 'dd', value);
      }
    }
    function detailTable(columns, rows) {
      const body = table(append(ui.DetailBody, 'div', null, 'at-table-wrap'), columns);
      for (const values of rows) {
        const tr = append(body, 'tr');
        values.forEach(value => cell(tr, value));
      }
    }
    function detail(task) {
      ui.DetailTitle.textContent = '采集任务详情';
      const state = history.state(task);
      const rows = [
        ['活动名称', task.name + (task.demo ? '（示例）' : '')], ['任务状态', history.labels[state]],
        ['计划时段', task.start + ' 至 ' + task.end], ['采集点', task.points.map(p => p.name).join('、')]
      ];
      if (state !== 'cancelled' && state !== 'upcoming') rows.push(['开始采集', history.time(task.collectionStart)]);
      if (state === 'stopped') rows.push(['提前结束', history.time(task.closedAt)]);
      rows.push(['主表口径', '展示、点击人数仅统计已选推广入口，按账号跨天、跨入口去重。用户CTR＝点击人数 ÷ 展示人数。'],
        ['活动参与率', '同期曝光后有效参与的人数 ÷ 曝光人数。曝光包含直接展示活动页的账号，跨来源去重。'],
        ['有效参与', report.rule(task.activity)]);
      meta(rows);
      const events = task.logs.slice();
      if (state === 'ended') events.push({ at: history.midnight(task.end, true), action: '到期结束' });
      append(ui.DetailBody, 'h3', '操作记录', 'at-subtitle');
      detailTable(['时间', '操作', '配置记录'], events.reverse().map(l => [history.time(l.at), l.action, l.note || '—']));
    }
    function sources(task) {
      ui.DetailTitle.textContent = '来源分析';
      meta([['活动名称', task.name], ['采集时段', history.period(task)]]);
      const rows = [];
      for (const point of task.points) {
        if (point.group !== 'entry' && !point.id.startsWith('page:source:direct:')) continue;
        const direct = point.group !== 'entry';
        const reached = direct ? point.views : point.arrivals;
        const users = direct ? point.viewers : point.reached?.length;
        const missed = !direct && Number.isFinite(reached) ? point.clicks - reached : null;
        rows.push([point.name, report.number(point.clicks), report.number(reached), report.number(users),
          report.rate(reached, point.clicks), report.number(missed), report.number(point.bounced),
          report.rate(point.bounced, reached)]);
      }
      detailTable(['来源', '点击次数', '到达次数', '到达人数', '到达率', '未到达', '跳失次数', '跳失率'], rows);
      append(ui.DetailBody, 'p', '到达率按入口点击次数计算。跳失指到达后未继续互动即离开，分母为到达次数。直接弹出活动页只计展示，不补记点击。');
    }
    function pointInfo(task, point) {
      ui.DetailTitle.textContent = '采集点说明';
      const data = report.values(point);
      const rows = [['活动名称', task.name], ['采集时段', history.period(task)], ['采集点', point.name],
        ['统计规则', report.definition(point)], ['CTR', '点击次数 ÷ 展示次数：' + data[3]],
        ['用户CTR', '点击人数 ÷ 展示人数：' + data[6]], ['转化结果', data[7]]];
      if (point.detail) rows.push(['结果明细', point.detail]);
      if (point.group === 'business') rows.push(['有效参与', report.rule(task.activity)]);
      if (point.id !== 'game:enter') rows.push(['事件 ID', 'EVT_DEFAULT']);
      rows.push(['数据说明', '人数按任务时段内的账号去重。未采集、不适用或分母为零时显示「—」。']);
      meta(rows);
    }
    function openDetails(task, action, pointId) {
      ui.DetailBody.replaceChildren();
      if (action === 'point') pointInfo(task, task.points.find(p => p.id === pointId));
      else if (action === 'sources') sources(task);
      else detail(task);
      show(ui.DetailDialog);
      ui.DetailBody.scrollTop = 0;
    }

    const groupNames = { entry: '入口采集', page: '页面采集', business: '业务采集' };
    function selected() {
      return Array.from(ui.Entries.querySelectorAll('input:checked'), input => input.value);
    }
    function refreshPoints(ids = selected()) {
      const activity = ui.Activity.value, start = ui.Start.value, end = ui.End.value;
      ui.End.min = start || ui.Start.min;
      ui.Error.textContent = ui.Hint.textContent = '';
      if (!activity) { ui.Entries.replaceChildren(); return; }
      if (!history.valid(start) || !history.valid(end) || start > end) {
        ui.Error.textContent = '请先选择有效的采集时段。';
        return;
      }
      ui.Entries.replaceChildren();
      let points;
      try { points = catalog.points(activity, start, end); }
      catch (error) { ui.Error.textContent = error.message; return; }
      const type = catalog.kind(activity);
      const titles = { payment: '充值与支付采集', game: '游戏采集', bargain: '砍价采集', wheel: '抽奖采集', share: '分享采集', rain: '红包采集' };
      for (const [group, title] of Object.entries(groupNames)) {
        const groupPoints = points.filter(p => p.group === group);
        if (!groupPoints.length) continue;
        const field = append(ui.Entries, 'fieldset', null, 'at-option-group');
        append(field, 'legend', group === 'business' ? titles[type] || title : title);
        for (const point of groupPoints) {
          const label = append(field, 'label', null, 'at-entry-option');
          label.title = report.definition(point);
          const box = append(label, 'input');
          box.type = 'checkbox';
          box.value = point.id;
          box.checked = ids.includes(point.id);
          append(label, 'span', point.name);
        }
      }
      const missing = ids.filter(id => !points.some(p => p.id === id));
      ui.Hint.textContent = missing.length ? '有 ' + missing.length + ' 个原采集点在当前时段不可用，请核对后保存。' :
        '每个入口同时采集展示与点击，转化结果按业务记录计算。';
    }

    function openForm(task, edit = false) {
      editing = edit ? task : null;
      ui.Entries.replaceChildren();
      ui.FormTitle.textContent = edit ? '编辑采集任务' : task ? '再次采集' : '添加采集任务';
      const today = history.date();
      ui.Start.min = today;
      ui.Start.value = edit ? task.start : today;
      if (edit) ui.End.value = task.end;
      else {
        const until = new Date(history.midnight(today));
        const period = task ? Math.round((history.midnight(task.end) - history.midnight(task.start)) / 86400000) : 6;
        until.setDate(until.getDate() + period);
        ui.End.value = history.date(until);
      }
      const choices = catalog.options();
      options(ui.Activity, choices, '请选择活动', '', task ? task.activity : query.activity);
      refreshPoints(task ? task.points.map(p => p.id) : []);
      if (!choices.length) ui.Error.textContent = '暂无可选活动，请检查活动配置。';
      else if (task && !ui.Activity.value) ui.Error.textContent = '原活动当前不可用，请重新选择活动和采集点。';
      show(ui.CreateDialog);
    }
    ui.Create.addEventListener('click', () => openForm());
    ui.Activity.addEventListener('change', () => refreshPoints([]));
    ui.Start.addEventListener('change', () => refreshPoints());
    ui.End.addEventListener('change', () => refreshPoints());

    function confirmChange(task, action) {
      const ending = action === 'stop';
      confirmation = { action, task };
      ui.StopTitle.textContent = ending ? '提前结束采集' : '取消采集任务';
      ui.StopText.textContent = '「' + task.name + '」' + history.period(task) + '，共 ' + task.points.length +
        ' 个采集点。' + (ending ? '结束后立即停止采集，已采集的数据会保留。' : '取消后该任务将不再启动。');
      ui.StopError.textContent = '';
      ui.Confirm.textContent = ending ? '确认结束' : '确认取消';
      show(ui.StopDialog);
    }
    async function commit(action, task, draft) {
      if (busy) return;
      const dialog = draft ? ui.CreateDialog : ui.StopDialog;
      const errorBox = draft ? ui.Error : ui.StopError;
      errorBox.textContent = '';
      busy = ui.Save.disabled = ui.Confirm.disabled = true;
      let result;
      try {
        result = await history.change(action, task, draft);
      } catch (error) {
        errorBox.textContent = error.message || '保存失败，请重试。';
        return;
      } finally {
        busy = ui.Save.disabled = ui.Confirm.disabled = false;
      }
      records = result.tasks;
      dialog.close();
      updateFilter();
      const saved = result.task;
      const cleared = draft && !matches(saved);
      if (cleared) reset();
      if (draft) {
        expanded.add(saved.id);
        page = 1 + Math.floor(allTasks().filter(matches).indexOf(saved) / pageSize);
      }
      render();
      const messages = { create: '采集任务已添加', edit: '任务已更新', cancel: '任务已取消', stop: '已提前结束采集' };
      feedback(messages[action] + (cleared ? '，已重置筛选以显示该任务。' : '。'));
    }
    ui.Form.addEventListener('submit', event => {
      event.preventDefault();
      const draft = { activity: ui.Activity.value, start: ui.Start.value, end: ui.End.value, ids: selected() };
      if (draft.activity && !ui.Entries.firstChild && ui.Error.textContent) {
        refreshPoints();
        return;
      }
      commit(editing ? 'edit' : 'create', editing, draft);
    });
    ui.Confirm.addEventListener('click', () => {
      if (confirmation) commit(confirmation.action, confirmation.task);
    });
    ui.Rows.addEventListener('click', event => {
      const target = event.target.closest('button[data-action]');
      if (!target) return;
      const { action, id, point } = target.dataset;
      const task = filtered.find(t => t.id === id);
      if (!task) return;
      if (action === 'toggle') {
        if (expanded.has(id)) expanded.delete(id);
        else expanded.add(id);
        setExpanded(target.closest('tr'), task, expanded.has(id));
      } else if (action === 'edit' || action === 'repeat') {
        openForm(task, action === 'edit');
      } else if (action === 'cancel' || action === 'stop') {
        confirmChange(task, action);
      } else {
        openDetails(task, action, point);
      }
    });

    function csvField(value) {
      let text = String(value ?? '');
      if (/^\s*[=+@-]/.test(text)) text = "'" + text;
      return '"' + text.replace(/"/g, '""') + '"';
    }
    ui.Export.addEventListener('click', () => {
      const data = [['任务编号', '活动名称', '采集时段', '任务状态', '数据类型', '采集点数', ...report.columns]];
      for (const task of filtered) {
        const info = [task.id, task.name, history.period(task), status(task), task.demo ? '示例' : '采集', task.points.length];
        const review = report.review(task).map(item => item.join(' ')).join('；');
        data.push([...info, '推广入口汇总', ...report.summary(task), review || '—']);
        for (const point of task.points) data.push([...info, ...report.values(point)]);
      }
      const csv = data.map(row => row.map(csvField).join(',')).join('\r\n');
      const link = append(document.body, 'a');
      link.href = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }));
      link.download = '活动埋点统计-' + history.date() + '.csv';
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    });
    window.addEventListener('storage', event => {
      if (!event.key || event.key === history.key || event.key === history.previousKey) reload();
    });
    let currentDay = history.date();
    function checkDay() {
      const today = history.date();
      if (today !== currentDay) { currentDay = today; render(); }
    }
    document.addEventListener('visibilitychange', checkDay);
    window.setInterval(checkDay, 60000);
    reload();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
  else ready();
}(window, document));
