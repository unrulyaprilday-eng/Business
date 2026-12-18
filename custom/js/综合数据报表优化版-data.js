(function () {
  'use strict';

  const sites = Array.from({ length: 8 }, (_, index) => ({
    id: String(10401 + index), name: '子站点' + String(index + 1).padStart(2, '0')
  }));
  const metrics = ['reg', 'added', 'first', 'deposit', 'payers', 'withdraw', 'withdrawers',
    'firstAmount', 'otherDeposit', 'betUsers', 'bet', 'win', 'promo', 'ads', 'commission', 'net', 'revenue'];
  const inputMetrics = metrics.filter(function (key) {
    return key !== 'otherDeposit' && key !== 'net' && key !== 'revenue';
  });
  // 金额统一存整数分；人数为各日人数之和，不表示跨日去重用户数。
  const preserved = {
    '2026-05-16': { reg: 1104, added: 151, first: 251, deposit: 73588000, payers: 1095,
      withdraw: 42160000, withdrawers: 652, firstAmount: 7946000, betUsers: 4208,
      bet: 312643000, promo: 10987500, ads: 1520000, commission: 3548000, win: 30428000 },
    '2026-05-17': { reg: 1286, added: 164, first: 286, deposit: 79230000, payers: 1172,
      withdraw: 46896000, withdrawers: 701, firstAmount: 8873000, betUsers: 4512,
      bet: 340176000, promo: 11623000, ads: 1690000, commission: 3976000, win: 32334000 },
    '2026-05-18': { reg: 1428, added: 186, first: 318, deposit: 85642000, payers: 1286,
      withdraw: 50218000, withdrawers: 746, firstAmount: 9654000, betUsers: 4826,
      bet: 365290000, promo: 12856000, ads: 1860000, commission: 4218000, win: 35517000 }
  };

  function hash(value) {
    let result = 2166136261;
    for (let i = 0; i < value.length; i += 1) result = Math.imul(result ^ value.charCodeAt(i), 16777619);
    return result >>> 0;
  }

  function dayNumber(date) {
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new RangeError('Invalid report date');
    const time = Date.parse(date + 'T00:00:00Z');
    if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== date) throw new RangeError('Invalid report date');
    return Math.floor(time / 86400000);
  }

  function dailyTotals(date) {
    if (preserved[date]) return preserved[date];
    const seed = hash(date);
    const reg = 920 + seed % 1130;
    const deposit = (620000 + seed % 590001) * 100;
    const bet = Math.round(deposit * (3.5 + (seed % 111) / 100));
    return {
      reg: reg, added: Math.round(reg * (0.09 + seed % 8 / 100)), first: Math.round(reg * 0.23),
      deposit: deposit, payers: Math.round(reg * 0.91),
      withdraw: Math.round(deposit * (0.44 + seed % 26 / 100)), withdrawers: Math.round(reg * 0.55),
      firstAmount: Math.round(deposit * (0.10 + seed % 5 / 100)), betUsers: reg * 3 + seed % 700,
      bet: bet, win: Math.round(bet * (0.06 + seed % 6 / 100)),
      promo: Math.round(deposit * 0.15), ads: Math.round(deposit * 0.022), commission: Math.round(deposit * 0.05)
    };
  }

  // 最大余数分配保证每项日合计精确，且允许输赢权重为负。
  function allocate(total, weights) {
    const weightSum = weights.reduce(function (value, weight) { return value + weight; }, 0);
    const exact = weights.map(function (weight) { return total * weight / weightSum; });
    const output = exact.map(Math.floor);
    const order = exact.map(function (value, index) { return { index: index, remainder: value - output[index] }; })
      .sort(function (a, b) { return b.remainder - a.remainder || a.index - b.index; });
    const remaining = total - output.reduce(function (value, amount) { return value + amount; }, 0);
    for (let i = 0; i < remaining; i += 1) output[order[i].index] += 1;
    return output;
  }

  function records(date) {
    const day = dayNumber(date);
    const totals = dailyTotals(date);
    const ranks = [28, 20, 15, 12, 9, 7, 5, 4];
    const rotation = ((day % sites.length) + sites.length) % sites.length;
    const output = sites.map(site => ({ date, siteId: site.id }));
    inputMetrics.forEach(function (key) {
      const weights = sites.map(function (site, index) {
        const rank = (index + rotation) % sites.length;
        let weight = ranks[rank];
        // 小站可因集中提现或玩家盈利产生负充提差、负毛利。
        if (key === 'withdraw' && rank === 7) weight = 18;
        if (key === 'win' && rank >= 6) weight = rank === 6 ? -4 : -6;
        const variation = 0.88 + hash(date + key + site.id) % 25 / 100;
        return weight * variation;
      });
      allocate(totals[key], weights).forEach(function (amount, index) { output[index][key] = amount; });
    });
    output.forEach(function (row) {
      row.otherDeposit = row.deposit - row.firstAmount;
      row.net = row.deposit - row.withdraw;
      row.revenue = row.win - row.promo - row.ads - row.commission;
    });
    return output;
  }

  function sum(list) {
    const result = {};
    metrics.forEach(function (key) { result[key] = 0; });
    list.forEach(function (row) {
      metrics.forEach(function (key) { result[key] += row[key]; });
    });
    return result;
  }

  window.summaryReportData = { sites: sites, records: records, sum: sum };
}());
