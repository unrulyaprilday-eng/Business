(function () {
  'use strict';

  const fields = {
    reg: '新增注册', added: '站点新增', first: '首充会员',
    deposit: '充值金额', payers: '充值人数', withdraw: '提现金额', withdrawers: '提现人数',
    firstAmount: '首充金额', otherDeposit: '老用户充值金额',
    betUsers: '投注人数', bet: '投注金额', win: '投注输赢营收',
    promo: '优惠', ads: '广告投入', commission: '佣金派送', net: '充提差', revenue: '毛利营收'
  };
  const sections = {
    用户增长: ['reg', 'added', 'first'],
    充值提现: ['deposit', 'payers', 'withdraw', 'withdrawers', 'firstAmount', 'otherDeposit'],
    投注数据: ['betUsers', 'bet', 'win'],
    营销成本: ['promo', 'ads', 'commission'],
    经营结果: ['net', 'revenue']
  };
  const groups = {
    常用字段: ['reg', 'first', 'deposit', 'withdraw', 'net', 'bet', 'promo', 'revenue'],
    用户与资金: [...sections.用户增长, ...sections.充值提现, 'net'],
    投注与损益: [...sections.投注数据, ...sections.营销成本, 'revenue'],
    全部字段: Object.keys(fields)
  };
  const counts = new Set(['reg', 'added', 'first', 'payers', 'withdrawers', 'betUsers']);
  const integer = new Intl.NumberFormat('en-US');
  const money = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const number = (key, value) => counts.has(key) ? integer.format(value) : money.format(value / 100);
  const day = 86400000;
  const iso = time => new Date(time).toISOString().slice(0, 10);
  // UTC is only a calendar arithmetic carrier here, never the reporting zone.
  const shiftDate = (date, days) => iso(Date.parse(date + 'T00:00:00Z') + days * day);

  function init() {
    const $ = id => document.getElementById(id);
    const app = $('reportApp');
    const data = window.summaryReportData;
    const clock = window.MerchantClock;
    if (!app || !$('filterForm') || !$('reportRows') || !data || !clock) return;
    const { sites, records, sum } = data;
    let today;
    let presetDays = 7;
    const start = $('startDate'), end = $('endDate');
    const scroll = $('tableScroll'), dialog = $('detailDialog');
    let chosen = sites, group = '常用字段', page = 1;
    let daily = [], scope, sortedBy = 'date', direction = -1;
    const expanded = new Set();

    function syncClock() {
      const local = clock.now();
      const changed = today !== local.date;
      today = local.date;
      start.max = end.max = today;
      $('updated').textContent = '示例数据 · 商户时区 ' + clock.timeZone + ' (' + local.offset + ') · ' + today + ' ' + local.time.slice(0, 5);
      return changed;
    }
    syncClock();
    $('siteOptions').innerHTML += sites.map(site =>
      `<button type="button" data-id="${site.id}" title="站点 ID：${site.id}">${site.name}</button>`
    ).join('');
    $('groups').innerHTML = Object.keys(groups).map(name => `<button type="button" data-group="${name}">${name}</button>`).join('');

    function pickSites(next) {
      chosen = next.length && next.length < sites.length ? next : sites;
      app.querySelectorAll('[data-id]').forEach(button => {
        const active = chosen === sites ? button.dataset.id === 'all' : chosen.some(site => site.id === button.dataset.id);
        button.setAttribute('aria-pressed', String(active));
      });
      $('siteStatus').textContent = chosen === sites ? '共 ' + sites.length + ' 个 · 可多选' : '已选 ' + chosen.length + ' / ' + sites.length;
    }

    function preset(n) {
      syncClock();
      presetDays = n;
      start.value = shiftDate(today, -n);
      end.value = n ? shiftDate(today, -1) : today;
    }

    // 切换站点沿用已查询的日期，不提交尚未确认的日期草稿。
    function query(from = start.value, to = end.value) {
      syncClock();
      const days = (Date.parse(to) - Date.parse(from)) / day + 1;
      if (!Number.isInteger(days) || days < 1 || days > 366 || to > today) {
        $('filterError').textContent = '请选择不晚于今天的日期，开始日期不得晚于结束日期，单次最多查询 366 天。';
        $('filterError').hidden = false;
        return;
      }
      $('filterError').hidden = true;
      const selected = chosen;
      const name = selected.length === sites.length ? '全部站点（大盘）' : selected.map(s => s.name).join('、');
      scope = { from, to, selected, name };
      daily = Array.from({ length: days }, (_, i) => {
        const date = shiftDate(to, -i);
        const rows = records(date);
        const cells = selected.map(site => rows.find(row => row.siteId === site.id));
        return { date, cells, total: sum(cells) };
      });
      app.querySelectorAll('[data-days]').forEach(button => {
        const n = Number(button.dataset.days);
        const match = from === shiftDate(today, -n) && to === (n ? shiftDate(today, -1) : today);
        button.setAttribute('aria-pressed', String(match));
      });
      const range = from === to ? from : from + ' 至 ' + to;
      $('activeContext').textContent = range + ' · ' + name;
      $('expandAll').hidden = selected.length === 1;
      $('recordCount').textContent = '共 ' + days + ' 天 · ' + selected.length + ' 个站点　人数按日、按站累计';
      expanded.clear();
      page = 1;
      render();
    }

    function reset() {
      preset(7);
      pickSites(sites);
      group = '常用字段';
      sortedBy = 'date';
      direction = -1;
      $('pageSize').value = '10';
      scroll.scrollLeft = 0;
      query();
    }
    $('filterForm').onsubmit = event => { event.preventDefault(); presetDays = null; query(); };
    $('filterForm').onreset = event => { event.preventDefault(); reset(); };
    $('pageSize').onchange = () => { page = 1; render(); };
    $('prevPage').onclick = () => { page--; render(); };
    $('nextPage').onclick = () => { page++; render(); };
    $('expandAll').onclick = () => {
      if (expanded.size === daily.length) expanded.clear();
      else daily.forEach(row => expanded.add(row.date));
      render();
    };

    function header(key, label) {
      const order = key !== sortedBy ? 'none' : direction === 1 ? 'ascending' : 'descending';
      return `<th scope="col" aria-sort="${order}"><button data-sort="${key}">${label}<i aria-hidden="true"></i></button></th>`;
    }
    function values(item) {
      return groups[group].map(key => {
        const value = item[key];
        return `<td${value < 0 ? ' class="negative"' : ''}>${number(key, value)}</td>`;
      }).join('');
    }
    function renderRow(row) {
      const open = expanded.has(row.date);
      const date = scope.selected.length === 1 ? row.date
        : `<button data-expand="${row.date}" aria-expanded="${open}">${row.date}</button>`;
      const parent = `<tr class="${open ? 'expanded' : ''}"><th scope="row">${date}</th>${values(row.total)}</tr>`;
      if (!open) return parent;
      return parent + scope.selected.map((site, i) =>
        `<tr class="child"><th scope="row">${site.name}<small>${site.id}</small></th>${values(row.cells[i])}</tr>`
      ).join('');
    }
    function render(keepPosition = false) {
      const offset = scroll.scrollTop;
      daily.sort((a, b) => direction * (sortedBy === 'date'
        ? a.date.localeCompare(b.date) : a.total[sortedBy] - b.total[sortedBy]));
      app.querySelectorAll('[data-group]').forEach(button => {
        button.setAttribute('aria-pressed', String(group === button.dataset.group));
      });
      const size = Number($('pageSize').value);
      const pages = Math.ceil(daily.length / size);
      const all = expanded.size === daily.length;
      $('expandAll').textContent = all ? '收起分站明细' : '展开分站明细';
      $('expandAll').setAttribute('aria-expanded', String(all));
      const first = scope.selected.length === 1 ? '统计日期' : '统计日期 / 站点';
      $('reportHead').innerHTML = '<tr>' + header('date', first) + groups[group].map(k => header(k, fields[k])).join('') + '</tr>';
      $('reportRows').innerHTML = daily.slice((page - 1) * size, page * size).map(renderRow).join('');
      $('totals').innerHTML = '<tr><th scope="row">区间合计</th>' + values(sum(daily.map(row => row.total))) + '</tr>';
      $('pager').hidden = daily.length <= 10;
      $('pageNumber').textContent = page + ' / ' + pages;
      $('prevPage').disabled = page === 1;
      $('nextPage').disabled = page >= pages;
      scroll.scrollTop = keepPosition ? offset : 0;
    }

    app.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button) return;
      const d = button.dataset;
      if (d.id) {
        const ids = new Set(chosen === sites ? [] : chosen.map(site => site.id));
        if (ids.has(d.id)) ids.delete(d.id);
        else ids.add(d.id);
        pickSites(d.id === 'all' ? sites : sites.filter(site => ids.has(site.id)));
        query(scope.from, scope.to);
      } else if (d.days !== undefined) {
        preset(Number(d.days));
        query();
      } else if (d.group) {
        group = d.group;
        if (!groups[group].includes(sortedBy)) {
          sortedBy = 'date';
          direction = -1;
        }
        scroll.scrollLeft = 0;
        render(true);
      } else if (d.sort) {
        direction = sortedBy === d.sort ? -direction : -1;
        sortedBy = d.sort;
        page = 1;
        render();
      } else if (d.expand) {
        if (expanded.has(d.expand)) expanded.delete(d.expand);
        else expanded.add(d.expand);
        render(true);
      }
    });

    function showDialog(title, content) {
      $('dialogTitle').textContent = title;
      $('dialogBody').innerHTML = content;
      dialog.showModal();
      $('dialogBody').scrollTop = 0;
    }
    $('closeDialog').onclick = () => dialog.close();
    $('definitionToggle').onclick = () => showDialog('指标口径', `
      <dl class="definitions">
        <dt>统计范围</dt><dd>所有站点统一按商户运营地区时区 ${clock.timeZone} 的自然日统计，夏令时自动适配；近 7 日和近 30 日截至商户当地昨日。选择全部站点时显示大盘数据，选择部分站点时仅汇总所选站点。分站明细不重复计入区间合计。</dd>
        <dt>人数合计</dt><dd>人数在各站单日内去重，跨日、跨站直接累计，同一会员在多日参与会重复计入。</dd>
        <dt>首充会员 / 首充金额</dt><dd>首次成功充值的会员数及其首笔充值金额。充值、提现只统计成功订单。</dd>
        <dt>老用户充值金额</dt><dd>充值金额 − 首充金额，含首充会员的后续充值。</dd>
        <dt>充提差</dt><dd>充值金额 − 提现金额。</dd>
        <dt>优惠</dt><dd>活动、任务、返水、返佣、VIP 奖励、充值优惠、余额宝、票券等优惠金额合计。</dd>
        <dt>毛利营收</dt><dd>投注输赢营收 − 优惠 − 佣金派送 − 广告投入。</dd>
      </dl>`);

    function exportCsv(detail) {
      const title = detail ? '分站明细' : '日报';
      const keys = detail ? Object.keys(fields) : groups[group];
      const output = [['日期（商户时区 ' + clock.timeZone + '）', '站点', '站点 ID', ...keys.map(k => fields[k])]];
      function add(date, item, site) {
        const numbers = keys.map(k => counts.has(k) ? item[k] : (item[k] / 100).toFixed(2));
        output.push([date, site ? site.name : scope.name, site ? site.id : '', ...numbers]);
      }
      daily.forEach(row => {
        if (detail) scope.selected.forEach((site, i) => add(row.date, row.cells[i], site));
        else add(row.date, row.total, scope.selected.length === 1 ? scope.selected[0] : null);
      });
      if (!detail) add('区间合计', sum(daily.map(row => row.total)));
      const csv = output.map(line => line.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\r\n');
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
      link.download = '综合数据报表-' + title + '-' + scope.from + '至' + scope.to + '-' + clock.timeZone.replace(/\//g, '_') + '.csv';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    }
    $('exportBtn').onclick = () => exportCsv(false);
    $('exportDetail').onclick = () => exportCsv(true);

    reset();

    function refreshDateBoundary() {
      const followPreset = presetDays !== null && scope && start.value === scope.from && end.value === scope.to;
      if (syncClock() && followPreset) {
        preset(presetDays);
        query();
      }
    }
    // Refresh relative ranges after a local midnight, including a suspended tab.
    window.setInterval(refreshDateBoundary, 30000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) refreshDateBoundary();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}());
