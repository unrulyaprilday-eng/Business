(function () {
  'use strict';

  // 序号保留运营需求中的顺序。结果项直接引用业务数据，不把比例当作客户端事件。
  var points = [
    ['bannerExposure', 'Banner 入口曝光', 'entry', '对应活动的 Banner 实际可见；轮播中未展示的图片不计。', 'banner'],
    ['activityCenterExposure', '活动中心入口曝光', 'entry', '活动中心的具体活动卡进入可视区域，打开列表不代表每张卡都已曝光。', 'center'],
    ['popupExposure', '弹窗入口曝光', 'entry', '推广图实际展示时记录。等待展示、直接弹出完整活动页均不计。', 'popup'],
    ['bannerClick', 'Banner 入口点击', 'entry', '点对应 Banner 跳转；目标加载成功后再记到达。', 'banner'],
    ['activityCenterClick', '活动中心入口点击', 'entry', '点击该活动卡片。滑动和其他活动的点击不计。', 'center'],
    ['popupClick', '弹窗入口点击', 'entry', '点击推广图的跳转按钮。关闭、暂不参加和关闭后自动跳转不计。', 'popup'],
    ['activityPageExposure', '活动页面曝光', 'page', '活动内容实际展示一次计一次。入口到达属于总展示，直接弹出活动页也计展示；跳过活动页不补记。'],
    ['rechargeActivityClick', '充值活动点击', 'pay', '点击活动内可见的去充值或购买按钮。CTR 按按钮本身的展示计算。'],
    ['rechargePageExposure', '充值页面曝光', 'pay', '从该活动成功打开充值页。同一次点击最多匹配一次到达，其他方式进入的充值页不计入到达率。'],
    ['paymentClick', '支付点击', 'pay', '确认支付时记点击。重复点击、未成功创建订单的点击都不能增加订单数。'],
    ['paymentSuccessRate', '支付成功率', 'pay', '按查询期内发起的活动有效订单去重。支付成功单数 ÷ 同批有效发起单数。迟到结果归回原批次；普通充值和赠金不计。'],
    ['turnoverTaskClick', '流水任务点击', 'game', '点击当前活动的流水任务 Go 按钮。按活动及任务行匹配后续游戏。'],
    ['gamePageSelectionExposure', '游戏选择页曝光', 'game', '多游戏模式下，非空的可选游戏列表成功显示。单游戏直达、空列表和加载失败不计。'],
    ['participationRate', '活动参与率', 'result', '查询期内实际曝光后又有效参与的账号数 ÷ 同期曝光账号数。跨入口、跨天按账号去重，不要求先点某个入口。'],
    ['activityReview', '活动复盘', 'result', '入口 CTR 汇总已采集的 Banner、活动中心、引导图和首页快捷入口，不含直接弹出的活动页。奖励按实际到账账号去重。']
  ];
  var rules = {
    payment: '本活动入口绑定档位的成功购买；普通充值不计入，购买成功不等同于首次充值。',
    game: '在活动游戏范围内首次产生有效流水。任务点击后参游率＝点击 Go 后进入指定游戏的账号数 ÷ 点击 Go 的账号数。进入游戏不等于有效投注，其他入口产生的合规流水仍可计入活动。',
    wheel: '以实际完成抽奖为准，领取抽奖次数不算抽奖，抽中和奖励到账分别统计。',
    bargain: '首次主动有效用刀才算参与，登录自动建档和系统初始赠刀不计。',
    share: '分享渠道唤起不等于分享成功，按可确认的实际结果统计。',
    rain: '按该活动的有效领取记录统计，重复回调只计一次。'
  };
  var headers = ['序号', '活动', '采集点', '展示次数', '点击次数', 'CTR', '展示账号数', '点击账号数', '用户 CTR', '结果指标'];
  var dash = '—';
  function number(n) { return n.toLocaleString('zh-CN'); }
  function rate(n, d) { return d ? (100 * n / d).toFixed(2) + '%' : dash; }
  function fraction(n, d) { return rate(n, d) + '（' + number(n) + ' / ' + number(d) + '）'; }
  function ctr(clicks, views) { return clicks.hasData && views.hasData ? rate(clicks.events, views.events) : dash; }
  function metric(events, users) { return { hasData: true, events: events, users: users }; }
  function measure(data, users) { return data && data.hasData ? number(users ? data.users.size : data.events) : dash; }
  function payment(outcome) {
    var stats = { success: 0, failed: 0, pending: 0 };
    outcome.orders.forEach(function (state) { stats[state]++; });
    return stats;
  }
  function pointName(point, row) {
    return point[0] === 'participationRate' && row.kind === 'game' ? '参与率与参游率' : point[1];
  }
  function values(point, row) {
    var key = point[0], category = point[2], item = row[point[4]], outcome = row.outcome;
    var views, clicks, result = '', detail = '';
    var missing = row.demo ? '未采集' : row.state + ' · 暂无数据';
    if ((category === 'pay' && row.kind !== 'payment') || (category === 'game' && row.kind !== 'game')) {
      result = '不适用';
    } else if (item) {
      views = item.views;
      if (key.endsWith('Click')) {
        clicks = item.clicks;
        if (clicks.hasData && item.arrivals.hasData) {
          result = '到达 ' + number(item.arrivals.events) + ' 次 · ' + rate(item.arrivals.events, clicks.events);
          detail = '成功到达 ' + fraction(item.arrivals.events, clicks.events) + '，未匹配到达 ' + number(clicks.events - item.arrivals.events) + ' 次。';
        }
      }
      if (!views.hasData) result = missing;
    } else if (key === 'activityPageExposure') {
      views = row.page;
      result = views.hasData ? '入口到达 ' + measure(row.arrivals) + ' 次' : missing;
      if (row.direct.hasData) result += ' · 直接弹出 ' + measure(row.direct) + ' 次';
      if (views.hasData) detail = '入口到达 ' + measure(row.arrivals, true) + ' 个账号' +
        (row.direct.hasData ? '，直接弹出 ' + measure(row.direct, true) + ' 个账号' : '') + '。同一账号可有多个来源。';
    } else if (key === 'activityReview' && row.entries.views.hasData) {
      result = '入口 CTR ' + ctr(row.entries.clicks, row.entries.views);
      detail = '入口点击 ' + number(row.entries.clicks.events) + ' 次，入口展示 ' + number(row.entries.views.events) + ' 次。';
      if (outcome) {
        result += ' · 参与 ' + number(outcome.joined.size) + ' 人 · 到账 ' + number(outcome.rewarded.size) + ' 人';
        detail += '活动参与率 ' + rate(outcome.joined.size, row.audience.users.size) + '。';
        if (row.kind === 'payment') detail += '支付成功率 ' + rate(payment(outcome).success, outcome.orders.size) + '。';
        if (row.kind === 'game') detail += '参游率 ' + rate(outcome.entered.size, row.action.users.size) + '。';
      }
    } else if (!outcome) {
      result = missing;
    } else if (key === 'rechargeActivityClick' || key === 'turnoverTaskClick') {
      views = row.button; clicks = row.action;
      if (category === 'game') result = '进入游戏 ' + number(outcome.entered.size) + ' 人';
    } else if (key === 'rechargePageExposure' || key === 'gamePageSelectionExposure') {
      views = row.target;
      result = '到达率 ' + fraction(views.events, row.action.events);
    } else if (key === 'paymentClick') {
      clicks = metric(outcome.payClicks, outcome.payUsers);
      result = '有效发起 ' + number(outcome.orders.size) + ' 单';
    } else if (key === 'paymentSuccessRate') {
      var stats = payment(outcome);
      result = fraction(stats.success, outcome.orders.size) + ' · 失败 ' + stats.failed + ' · 处理中 ' + stats.pending;
      detail = '截至 2026-11-22 23:59，成功 ' + stats.success + ' 单，失败 ' + stats.failed + ' 单，处理中 ' + stats.pending + ' 单。';
    } else if (key === 'participationRate') {
      result = '参与 ' + fraction(outcome.joined.size, row.audience.users.size);
      if (row.kind === 'game') result += ' · 参游 ' + fraction(outcome.entered.size, row.action.users.size);
      detail = '曝光 ' + number(row.audience.users.size) + ' 个账号，随后有效参与 ' + number(outcome.joined.size) + ' 个账号。';
    }
    var userCtr = clicks && views && clicks.hasData && views.hasData ? rate(clicks.users.size, views.users.size) : dash;
    return {
      cells: [measure(views), measure(clicks), clicks && views ? ctr(clicks, views) : dash,
        measure(views, true), measure(clicks, true), userCtr, result || dash],
      detail: detail
    };
  }

  function init() {
    var report = window.ActivityExposureReport;
    var ui = {};
    var ids = ['Activity', 'Filters', 'Start', 'End', 'Type', 'Keyword', 'Rows', 'Count', 'Error', 'Export', 'Sources'];
    if (!report || !ids.every(function (name) {
      ui[name] = document.getElementById('atEvent' + name);
      return !!ui[name];
    })) return;
    var dialog = document.getElementById('atPointDialog'), meta = document.getElementById('atPointMeta');
    var title = document.getElementById('atPointTitle'), done = document.getElementById('atPointDone');
    var close = document.getElementById('atPointClose'), badge = document.getElementById('atSampleBadge');
    if (!dialog || !title || !meta || !done || !close || !badge) return;
    var initial = ui.Activity.value, exported = [], collapsed = new Set();
    function append(parent, tag, text, className) {
      var node = document.createElement(tag);
      node.textContent = text;
      if (className) node.className = className;
      parent.appendChild(node);
      return node;
    }
    function options(selected) {
      var list = report.activities();
      ui.Activity.replaceChildren();
      var all = append(ui.Activity, 'option', '全部活动');
      all.value = 'all';
      list.forEach(function (a) {
        var duplicate = list.some(function (b) { return a.name === b.name && a.id !== b.id; });
        var option = append(ui.Activity, 'option', duplicate ? a.name + ' · ' + a.id.split(':').pop() : a.name);
        option.value = a.id;
        option.defaultSelected = a.id === initial;
      });
      ui.Activity.value = list.some(function (a) { return a.id === selected; }) ? selected : 'all';
    }
    function period() {
      return (ui.Start.value || '最早记录') + ' 至 ' + (ui.End.value || '最新记录');
    }
    function showPoint(point, row, numbers) {
      function line(key, value) { append(meta, 'dt', key); append(meta, 'dd', value); }
      title.textContent = pointName(point, row);
      meta.replaceChildren();
      line('活动', row.name + ' · ' + period());
      var derived = point[2] === 'result' || point[0] === 'paymentSuccessRate';
      line('数据来源', derived ? '业务记录与统计汇总' : '客户端行为');
      if (!derived) line('事件 ID', 'EVT_DEFAULT');
      line(derived ? '计算口径' : '触发条件', point[3]);
      if (point[0] === 'participationRate' && rules[row.kind]) line('有效参与', rules[row.kind]);
      if (point[0].endsWith('Click') && point[4]) line('到达率', '成功到达次数 ÷ 该入口点击次数。同一次点击最多匹配一次到达。');
      if (numbers.detail) line('结果明细', numbers.detail);
      else if (numbers.cells[6] !== dash) line('查询结果', numbers.cells[6]);
      dialog.hidden = false;
      dialog.showModal(); done.focus();
    }
    done.addEventListener('click', function () { dialog.close(); });
    close.addEventListener('click', function () { dialog.close(); });
    dialog.addEventListener('close', function () { dialog.hidden = true; });
    function addRow(row, point) {
      var tr = document.createElement('tr'), name = pointName(point, row), index = points.indexOf(point) + 1;
      tr.dataset.eventKey = point[0];
      tr.dataset.activityId = row.id;
      var numbers = values(point, row);
      append(tr, 'td', index);
      append(tr, 'td', row.name);
      var button = append(append(tr, 'td', ''), 'button', name, 'at-link at-point-link');
      button.type = 'button';
      button.title = '查看' + name + '口径';
      button.addEventListener('click', function () { showPoint(point, row, numbers); });
      numbers.cells.forEach(function (value, i) { append(tr, 'td', value, i < 6 ? 'at-num' : ''); });
      exported.push([index, row.name, name].concat(numbers.cells, [row.id, period(), row.demo ? '原型样例' : row.state]));
      ui.Rows.appendChild(tr);
      return tr;
    }
    function tableGroup(row, items) {
      var body = [];
      if (ui.Activity.value === 'all') {
        var group = append(ui.Rows, 'tr', '', 'at-activity-group');
        var cell = append(group, 'td', '');
        cell.colSpan = headers.length;
        var toggle = append(cell, 'button', '', 'at-group-toggle');
        toggle.type = 'button';
        append(toggle, 'span', '', 'at-group-caret');
        append(toggle, 'span', row.name, 'at-group-name');
        append(toggle, 'span', items.length + ' 项' + (row.demo ? ' · 示例' : ' · ' + row.state), 'at-group-count');
        toggle.setAttribute('aria-expanded', String(!collapsed.has(row.id)));
        toggle.addEventListener('click', function () {
          if (collapsed.has(row.id)) collapsed.delete(row.id); else collapsed.add(row.id);
          toggle.setAttribute('aria-expanded', String(!collapsed.has(row.id)));
          body.forEach(function (tr) { tr.hidden = collapsed.has(row.id); });
        });
      }
      items.forEach(function (point) {
        var tr = addRow(row, point);
        tr.hidden = ui.Activity.value === 'all' && collapsed.has(row.id);
        body.push(tr);
      });
    }
    function render() {
      var start = ui.Start.value, end = ui.End.value;
      var invalid = start && end && start > end;
      var keyword = ui.Keyword.value.trim().toLowerCase();
      ui.Error.textContent = invalid ? '结束日期不得早于开始日期。' : '';
      ui.Error.hidden = !invalid; ui.Rows.replaceChildren(); exported = [];
      var rows = invalid ? [] : report.rows(ui.Activity.value, start, end);
      badge.hidden = !rows.some(function (r) { return r.demo; });
      rows.forEach(function (row) {
        var items = points.filter(function (point) {
          var name = pointName(point, row);
          if (point[0] === 'participationRate') name += ' 活动参与率' + (row.kind === 'game' ? ' 游戏参游率' : '');
          return (ui.Type.value === 'all' || point[2] === ui.Type.value) && name.toLowerCase().includes(keyword);
        });
        if (items.length) tableGroup(row, items);
      });
      if (!exported.length) {
        var message = invalid ? '请调整统计日期' : rows.length ? '没有符合条件的采集点' : '该时段暂无采集记录';
        append(append(ui.Rows, 'tr', ''), 'td', message, 'at-empty').colSpan = headers.length;
      }
      ui.Count.textContent = '共 ' + exported.length + ' 条记录';
      ui.Export.disabled = !exported.length;
      ui.Sources.disabled = !rows.length;
    }
    function csvCell(value) {
      var text = String(value).replace(/\s+/g, ' ').trim();
      if (/^[=+@-]/.test(text)) text = "'" + text;
      return '"' + text.replace(/"/g, '""') + '"';
    }
    ui.Export.addEventListener('click', function () {
      if (!exported.length) return;
      var output = [headers.concat(['活动 ID', '统计日期', '数据状态'])].concat(exported);
      var text = output.map(function (line) { return line.map(csvCell).join(','); }).join('\r\n');
      var url = URL.createObjectURL(new Blob(['\ufeff', text], { type: 'text/csv;charset=utf-8' }));
      var link = document.createElement('a');
      link.href = url;
      link.download = '活动埋点统计.csv';
      document.body.appendChild(link); link.click(); link.remove();
      window.setTimeout(function () { URL.revokeObjectURL(url); }, 0);
    });
    ui.Sources.addEventListener('click', function () { report.sources(ui.Activity.value, ui.Start.value, ui.End.value); });
    ui.Filters.addEventListener('submit', function (event) { event.preventDefault(); render(); });
    ui.Filters.addEventListener('reset', function () {
      window.setTimeout(function () { ui.Activity.value = initial; collapsed.clear(); render(); }, 0);
    });
    [ui.Activity, ui.Start, ui.End, ui.Type].forEach(function (input) { input.addEventListener('change', render); });
    ui.Keyword.addEventListener('input', render);
    window.addEventListener('activity-tasks-updated', function (event) {
      var changed = event.detail;
      options(changed ? changed.activity : ui.Activity.value);
      if (changed) {
        ui.Start.value = changed.start; ui.End.value = changed.end;
        ui.Keyword.value = ''; ui.Type.value = 'all';
      }
      render();
    });
    options(initial);
    render();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}());
