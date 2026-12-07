(function () {
  'use strict';

  var form = document.getElementById('atEventFilters');
  var rowsBody = document.getElementById('atEventRows');
  var activity = document.getElementById('atEventActivity');
  var start = document.getElementById('atEventStart');
  var end = document.getElementById('atEventEnd');
  var keyword = document.getElementById('atEventKeyword');
  var count = document.getElementById('atEventCount');
  var error = document.getElementById('atEventError');
  var exportButton = document.getElementById('atEventExport');
  var tableHead = document.querySelector('.at-event-table thead');
  var samplePeriod = { start: '2026-11-16', end: '2026-11-22' };
  var prototypeEvents = {
    rechargeActivityClick: { count: 180, users: 90 },
    paymentClick: { count: 132, users: 124 },
    paymentSuccessRate: { successes: 114, attempts: 132, users: 109 },
    turnoverTaskClick: { count: 326, users: 245 },
    gamePageSelectionExposure: { count: 1186, users: 441 },
    participationRate: { participants: 286, visitors: 822, users: 286 },
    activityReview: { users: 286 }
  };
  var points = [
    { key: 'bannerExposure', name: 'banner入口曝光', kind: 'exposure' },
    { key: 'activityCenterExposure', name: '活动中心入口曝光', kind: 'exposure' },
    { key: 'popupExposure', name: '弹窗入口曝光', kind: 'exposure' },
    { key: 'bannerClick', name: 'banner入口点击', kind: 'click', exposureKey: 'bannerExposure' },
    { key: 'activityCenterClick', name: '活动中心入口点击', kind: 'click', exposureKey: 'activityCenterExposure' },
    { key: 'popupClick', name: '弹窗入口点击', kind: 'click', exposureKey: 'popupExposure' },
    { key: 'activityPageExposure', name: '活动页面曝光', kind: 'exposure' },
    { key: 'rechargeActivityClick', name: '充值活动点击', kind: 'click' },
    { key: 'rechargePageExposure', name: '充值页面曝光', kind: 'exposure' },
    { key: 'paymentClick', name: '支付点击', kind: 'click' },
    { key: 'paymentSuccessRate', name: '接支付成功率', kind: 'result' },
    { key: 'turnoverTaskClick', name: '流水任务点击', kind: 'click' },
    { key: 'gamePageSelectionExposure', name: '游戏页面选择曝光', kind: 'exposure' },
    { key: 'participationRate', name: '接参由率', kind: 'result' },
    { key: 'activityReview', name: '活动复盘核心指标复盘', kind: 'review' }
  ];
  var headers = ['序号', '活动', '采集点', '事件 ID', '展示次数', '点击次数', 'CTR', '展示用户数', '点击用户数', '用户 CTR', '结果指标'];

  if (!form || !rowsBody || !activity || !start || !end || !keyword || !count || !error || !exportButton || !tableHead) return;

  function formatNumber(value) {
    return Number(value || 0).toLocaleString('zh-CN');
  }

  function rate(numerator, denominator) {
    return denominator ? (numerator / denominator * 100).toFixed(2) + '%' : '—';
  }

  function selectedDays(startDate, endDate) {
    var rangeStart = startDate || samplePeriod.start;
    var rangeEnd = endDate || samplePeriod.end;
    var clippedStart = rangeStart > samplePeriod.start ? rangeStart : samplePeriod.start;
    var clippedEnd = rangeEnd < samplePeriod.end ? rangeEnd : samplePeriod.end;
    if (clippedStart > clippedEnd) return 0;
    return Math.round((Date.parse(clippedEnd + 'T00:00:00Z') - Date.parse(clippedStart + 'T00:00:00Z')) / 86400000) + 1;
  }

  function prototypeMetric(key, days) {
    var source = prototypeEvents[key];
    if (!source || !days || (activity.value !== 'all' && activity.value !== 'activity:legacy:welcome-bonus')) return null;
    function scaled(value) { return Math.round(value * days / 7); }
    if (key === 'paymentSuccessRate') {
      var successes = scaled(source.successes);
      var attempts = scaled(source.attempts);
      return { successes: successes, attempts: attempts, users: scaled(source.users), rate: rate(successes, attempts) };
    }
    if (key === 'participationRate') {
      var participants = scaled(source.participants);
      var visitors = scaled(source.visitors);
      return { participants: participants, visitors: visitors, users: scaled(source.users), rate: rate(participants, visitors) };
    }
    if (key === 'activityReview') return { users: scaled(source.users) };
    return { count: scaled(source.count), users: scaled(source.users) };
  }

  function metricFor(key, startDate, endDate) {
    var metric = window.ActivityExposureReport && window.ActivityExposureReport.getSampleEvent(
      key,
      startDate,
      endDate,
      activity.value
    );
    if (metric) return metric;
    return prototypeMetric(key, selectedDays(startDate, endDate));
  }

  function appendCell(row, value, className) {
    var cell = document.createElement('td');
    if (className) cell.className = className;
    cell.textContent = value === undefined || value === null || value === '' ? '—' : String(value);
    row.appendChild(cell);
    return cell;
  }

  function resultFor(point, metric, metrics) {
    if (point.key === 'activityPageExposure') {
      var arrivals = metricFor('entryArrival', start.value, end.value);
      return arrivals ? formatNumber(arrivals.count) + ' 次到达 / ' + formatNumber(arrivals.users) + ' 人' : '—';
    }
    if (point.key === 'rechargePageExposure') {
      var rechargeClick = metrics.rechargeActivityClick;
      return rechargeClick && metric ? '到达率 ' + rate(metric.count, rechargeClick.count) : '—';
    }
    if (point.key === 'paymentSuccessRate' && metric) {
      return metric.rate + '（成功 ' + formatNumber(metric.successes) + ' 单 / 发起 ' + formatNumber(metric.attempts) + ' 次）';
    }
    if (point.key === 'participationRate' && metric) {
      return metric.rate + '（参与 ' + formatNumber(metric.participants) + ' 人 / 访问 ' + formatNumber(metric.visitors) + ' 人）';
    }
    if (point.key === 'activityReview') {
      var payment = metrics.paymentSuccessRate;
      var participation = metrics.participationRate;
      var exposureTotal = ['bannerExposure', 'activityCenterExposure', 'popupExposure'].reduce(function (sum, key) {
        return sum + (metrics[key] ? metrics[key].count : 0);
      }, 0);
      var clickTotal = ['bannerClick', 'activityCenterClick', 'popupClick'].reduce(function (sum, key) {
        return sum + (metrics[key] ? metrics[key].count : 0);
      }, 0);
      return '入口 CTR ' + rate(clickTotal, exposureTotal) + ' · 支付成功率 ' + (payment ? payment.rate : '—') + ' · 参与率 ' + (participation ? participation.rate : '—');
    }
    return '—';
  }

  function buildRow(point, index, metrics) {
    var row = document.createElement('tr');
    row.setAttribute('data-event-key', point.key);
    appendCell(row, index + 1);
    appendCell(row, '新客礼包');
    appendCell(row, point.name);
    appendCell(row, 'EVT_DEFAULT');

    var metric = metrics[point.key];
    var exposure = point.kind === 'exposure' ? metric : null;
    var clicks = point.kind === 'click' ? metric : null;
    var exposureUsers = exposure && exposure.users;
    var clickUsers = clicks && clicks.users;
    if (point.exposureKey) {
      exposure = metrics[point.exposureKey];
      exposureUsers = exposure && exposure.users;
    }
    var exposureCount = exposure && exposure.count;
    var clickCount = clicks && clicks.count;
    var ctr = point.exposureKey && exposureCount ? rate(clickCount, exposureCount) : '—';
    var userCtr = point.exposureKey && exposureUsers ? rate(clickUsers, exposureUsers) : '—';

    appendCell(row, exposureCount === undefined ? '—' : formatNumber(exposureCount), 'at-num');
    appendCell(row, clickCount === undefined ? '—' : formatNumber(clickCount), 'at-num');
    appendCell(row, ctr, 'at-num');
    appendCell(row, exposureUsers === undefined ? '—' : formatNumber(exposureUsers), 'at-num');
    appendCell(row, clickUsers === undefined ? '—' : formatNumber(clickUsers), 'at-num');
    appendCell(row, userCtr, 'at-num');
    appendCell(row, resultFor(point, metric, metrics));
    return row;
  }

  function renderTable(startDate, endDate, query) {
    var metrics = Object.create(null);
    points.forEach(function (point) {
      metrics[point.key] = metricFor(point.key, startDate, endDate);
    });
    var rows = points.filter(function (point) {
      return !query || point.name.toLocaleLowerCase().indexOf(query) !== -1;
    }).map(function (point) {
      return point;
    });
    var headerRow = document.createElement('tr');
    headers.forEach(function (header) { appendCell(headerRow, header); });
    tableHead.replaceChildren(headerRow);
    rowsBody.replaceChildren();
    rows.forEach(function (point) {
      rowsBody.appendChild(buildRow(point, points.indexOf(point), metrics));
    });
    if (!rows.length) {
      var emptyRow = document.createElement('tr');
      var emptyCell = appendCell(emptyRow, '没有符合条件的采集点');
      emptyCell.colSpan = headers.length;
      emptyCell.className = 'at-empty';
      rowsBody.appendChild(emptyRow);
    }
    count.textContent = rows.length + ' 条记录';
  }

  function filterEvents() {
    var startDate = start.value;
    var endDate = end.value;
    if (startDate && endDate && startDate > endDate) {
      error.textContent = '结束日期不得早于开始日期。';
      error.hidden = false;
      return;
    }
    error.textContent = '';
    error.hidden = true;
    renderTable(startDate, endDate, keyword.value.trim().toLocaleLowerCase());
  }

  function csvCell(value) {
    return '"' + String(value).replace(/"/g, '""').replace(/\s+/g, ' ').trim() + '"';
  }

  function exportEvents() {
    var output = [headers];
    Array.prototype.forEach.call(rowsBody.querySelectorAll('tr[data-event-key]'), function (row) {
      output.push(Array.prototype.map.call(row.cells, function (cell) { return cell.textContent.trim(); }));
    });
    var content = String.fromCharCode(65279) + output.map(function (row) {
      return row.map(csvCell).join(',');
    }).join('\r\n');
    var url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
    var link = document.createElement('a');
    link.href = url;
    link.download = '入口采集任务统计.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 0);
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    filterEvents();
  });
  form.addEventListener('reset', function () { window.setTimeout(filterEvents, 0); });
  activity.addEventListener('change', filterEvents);
  start.addEventListener('change', filterEvents);
  end.addEventListener('change', filterEvents);
  keyword.addEventListener('input', filterEvents);
  exportButton.addEventListener('click', exportEvents);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', filterEvents);
  else filterEvents();
}());
