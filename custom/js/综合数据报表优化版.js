(function () {
  'use strict';

  var data = window.summaryReportData;
  var form = document.getElementById('reportFilter');
  if (!data || !form) return;

  var sites = data.sites;
  var siteFilter = document.querySelector('.site-filter');
  var siteOptions = document.getElementById('siteOptions');
  var siteStatus = document.getElementById('siteStatus');
  var startDate = document.getElementById('startDate');
  var endDate = document.getElementById('endDate');
  var domainFilter = document.getElementById('domainFilter');
  var reportRows = document.getElementById('reportRows');
  var reportTotals = document.getElementById('reportTotals');
  var filterError = document.getElementById('filterError');
  var exportButton = document.getElementById('exportBtn');
  var selectedIds = new Set(sites.map(function (site) { return site.id; }));
  var currentRows = [];
  var currentRange = { from: startDate.value, to: endDate.value };
  var counts = new Set(['reg', 'added', 'first', 'payers', 'withdrawers', 'betUsers']);
  var integerFormat = new Intl.NumberFormat('en-US');
  var moneyFormat = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var columns = [
    ['reg', '新增注册'],
    ['added', '站点新增'],
    ['first', '首充会员'],
    ['deposit', '充值金额'],
    ['payers', '充值人数'],
    ['withdraw', '提现金额'],
    ['withdrawers', '提现人数'],
    ['firstAmount', '首充金额'],
    ['otherDeposit', '老用户充值金额'],
    ['betUsers', '投注人数'],
    ['bet', '投注金额'],
    ['promo', '优惠'],
    ['ads', '广告投入(USDT)'],
    ['commission', '佣金派送'],
    ['net', '充提差'],
    ['revenue', '毛利营收(USDT)']
  ];

  function buildSiteOptions() {
    sites.forEach(function (site) {
      var button = document.createElement('button');
      button.type = 'button';
      button.dataset.id = site.id;
      button.textContent = site.name;
      siteOptions.appendChild(button);
    });
  }

  function updateSiteOptions() {
    siteOptions.querySelectorAll('button').forEach(function (button) {
      var active = selectedIds.has(button.dataset.id);
      button.setAttribute('aria-pressed', String(active));
    });
    siteStatus.textContent = selectedIds.size === sites.length
      ? '全部 ' + sites.length + ' 个站点'
      : selectedIds.size === 0
        ? '未选择站点'
        : '已选 ' + selectedIds.size + ' / ' + sites.length + ' 个站点';
  }

  function isValidDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    var timestamp = Date.parse(value + 'T00:00:00Z');
    return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value;
  }

  function dateText(timestamp) {
    return new Date(timestamp).toISOString().slice(0, 10);
  }

  function formatValue(key, value) {
    return counts.has(key) ? integerFormat.format(value) : moneyFormat.format(value / 100);
  }

  function valueCell(key, value) {
    var className = value < 0 ? 'negative' : (key === 'net' || key === 'revenue' ? 'positive' : '');
    var content = formatValue(key, value);
    if (key === 'promo') {
      content = '<a class="amount-link" href="优惠数据报表.html">' + content + '</a>';
    }
    return '<td' + (className ? ' class="' + className + '"' : '') + '>' + content + '</td>';
  }

  function renderRow(row) {
    var html = '<tr><td>' + row.date + '</td>';
    columns.forEach(function (column) {
      html += valueCell(column[0], row.total[column[0]]);
    });
    return html + '</tr>';
  }

  function renderTotal(total) {
    var html = '<tr class="summary-row"><td>合计</td>';
    columns.forEach(function (column) {
      html += valueCell(column[0], total[column[0]]);
    });
    return html + '</tr>';
  }

  function query(from, to) {
    from = from || startDate.value;
    to = to || endDate.value;
    var fromTime = Date.parse(from + 'T00:00:00Z');
    var toTime = Date.parse(to + 'T00:00:00Z');
    var dayCount = (toTime - fromTime) / 86400000 + 1;

    if (!isValidDate(from) || !isValidDate(to) || dayCount < 1) {
      filterError.textContent = '请选择有效日期，并确保开始日期不晚于结束日期。';
      filterError.hidden = false;
      return;
    }
    if (dayCount > 31) {
      filterError.textContent = '单次最多查询 31 天。';
      filterError.hidden = false;
      return;
    }

    filterError.hidden = true;
    currentRange = { from: from, to: to };
    currentRows = [];
    for (var timestamp = toTime; timestamp >= fromTime; timestamp -= 86400000) {
      var date = dateText(timestamp);
      var selectedRows = data.records(date).filter(function (row) {
        return selectedIds.has(row.siteId);
      });
      currentRows.push({ date: date, total: data.sum(selectedRows) });
    }

    var totals = data.sum(currentRows.map(function (row) { return row.total; }));
    reportRows.innerHTML = currentRows.map(renderRow).join('');
    reportTotals.innerHTML = renderTotal(totals);
  }

  siteFilter.addEventListener('click', function (event) {
    var button = event.target.closest('button');
    if (!button) return;
    var action = button.dataset.action;
    if (action === 'select-all') {
      selectedIds = new Set(sites.map(function (site) { return site.id; }));
      updateSiteOptions();
      query(currentRange.from, currentRange.to);
      return;
    }
    if (action === 'invert') {
      selectedIds = new Set(sites.filter(function (site) {
        return !selectedIds.has(site.id);
      }).map(function (site) { return site.id; }));
      updateSiteOptions();
      query(currentRange.from, currentRange.to);
      return;
    }

    var id = button.dataset.id;
    if (!id) return;

    if (selectedIds.has(id)) selectedIds.delete(id);
    else selectedIds.add(id);
    updateSiteOptions();
    query(currentRange.from, currentRange.to);
  });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    query();
  });

  form.addEventListener('reset', function (event) {
    event.preventDefault();
    startDate.value = '2026-05-16';
    endDate.value = '2026-05-18';
    domainFilter.value = '';
    selectedIds = new Set(sites.map(function (site) { return site.id; }));
    updateSiteOptions();
    query();
  });

  exportButton.addEventListener('click', function () {
    var output = [['日期', '站点范围'].concat(columns.map(function (column) { return column[1]; }))];
    var siteNames = sites.filter(function (site) { return selectedIds.has(site.id); })
      .map(function (site) { return site.name; }).join('、');
    currentRows.forEach(function (row) {
      output.push([row.date, siteNames].concat(columns.map(function (column) {
        var key = column[0];
        return counts.has(key) ? String(row.total[key]) : (row.total[key] / 100).toFixed(2);
      })));
    });
    var total = data.sum(currentRows.map(function (row) { return row.total; }));
    output.push(['合计', siteNames].concat(columns.map(function (column) {
      var key = column[0];
      return counts.has(key) ? String(total[key]) : (total[key] / 100).toFixed(2);
    })));
    var csv = output.map(function (line) {
      return line.map(function (value) {
        return '"' + String(value).replace(/"/g, '""') + '"';
      }).join(',');
    }).join('\r\n');
    var link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
    link.download = '综合数据报表-' + currentRange.from + '至' + currentRange.to + '.csv';
    link.click();
    window.setTimeout(function () { URL.revokeObjectURL(link.href); }, 1000);
  });

  buildSiteOptions();
  updateSiteOptions();
  query();
}());
