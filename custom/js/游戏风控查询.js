(function () {
  'use strict';

  // All financial values in this immutable demo ledger are integer minor units.
  // Historical configuration snapshots intentionally never read mutable settings.
  function create(api) {
    var catalog = api.catalog;
    var h = api.h;
    var contexts = {};
    var fieldPrefix = '';
    var modes = { overall: '大盘经营报表', vendor: '厂商经营报表', game: '游戏经营报表', rtp: 'RTP执行报表', daily: '风控日报' };
    var libraries = [
      { id: 'RK-001', name: '巴西主策略库', markets: ['A', 'B'], low: 3, high: 6.5 },
      { id: 'RK-002', name: '巴西体验策略库', markets: ['C', 'D'], low: 3, high: 6.5 },
      { id: 'RK-003', name: '菲律宾策略库', markets: ['P'], low: 3, high: 6.5 }
    ];
    var experiments = [
      { id: 'EX-001', name: '标签RTP · 三档方案对比', module: '标签RTP', status: '进行中', game: 'G-101', start: '2026-11-10 00:00:00' },
      { id: 'EX-002', name: '个人剧本策略 · 开关对比', module: '个人剧本', status: '进行中', game: 'G-102', start: '2026-11-11 00:00:00' },
      { id: 'EX-003', name: '个人RTP动态调控 · 参数对比', module: '动态调控', status: '进行中', game: 'G-103', start: '2026-11-12 00:00:00' },
      { id: 'EX-004', name: '大盘基础 · 兜底方案对比', module: '大盘基础', status: '已结束', game: 'G-104', start: '2026-11-10 00:00:00' },
      { id: 'EX-005', name: '标签RTP · 方案A/B', module: '标签RTP', status: '进行中', game: 'G-101', start: '2026-11-11 00:00:00' },
      { id: 'EX-006', name: '大盘基础 · 第二轮对比', module: '大盘基础', status: '进行中', game: '', start: '2026-11-10 00:00:00' }
    ];
    function freeze(value) {
      if (value && typeof value === 'object') {
        Object.keys(value).forEach(function (key) { freeze(value[key]); });
        Object.freeze(value);
      }
      return value;
    }
    function libraryFor(market) { return libraries.filter(function (x) { return x.markets.indexOf(market) >= 0; })[0]; }
    function marketName(id) { var m = catalog.markets.filter(function (x) { return x.id === id; })[0]; return m ? m.name : id; }
    function gameName(id) { var g = catalog.games.filter(function (x) { return x.id === id; })[0]; return g ? g.name : id; }
    function libraryName(id) { var l = libraries.filter(function (x) { return x.id === id; })[0]; return l ? l.name : id; }
    function libraryOptions() {
      var options = libraries.map(function (l) { return { id: l.id, name: l.name }; });
      (api.getState().libraries || []).forEach(function (l) { if (!options.some(function (x) { return x.id === l.id; })) { options.push({ id: l.id, name: l.name }); } });
      return options;
    }
    function buildLedger() {
      var rows = [];
      ['2026-11-10', '2026-11-11', '2026-11-12'].forEach(function (date, day) {
        catalog.markets.forEach(function (market, mi) {
          catalog.games.forEach(function (game, gi) {
            for (var i = 0; i < 12; i += 1) {
              var serial = rows.length + 1;
              var lib = libraryFor(market.id);
              var bet = (50 + (gi * 23 + i * 17 + mi * 9) % 151) * 100;
              var effective = market.id !== 'D' && i !== 10;
              var settlement = market.id === 'D' ? (i % 2 ? 'void' : 'pending') : (i === 11 ? 'pending' : (i === 10 ? 'void' : 'settled'));
              var rate = market.id === 'C' ? 10250 : market.id === 'B' ? 9800 : market.id === 'P' ? 9550 : 9500;
              var payout = settlement === 'settled' ? Math.round(bet * (rate + (i % 5 - 2) * 250 + (day - 1) * 80 + gi * 25) / 10000) : null;
              var nativeGame = game.id === 'G-105';
              var actualType = nativeGame ? '原生流程' : i % 5 === 0 ? '剧本' : i % 5 === 1 ? '动态RTP' : i % 5 === 2 ? '兜底RTP' : '标签RTP';
              var plan = nativeGame ? '' : market.currency === 'PHP' ? 'RTP-005' : actualType === '兜底RTP' ? 'RTP-004' : (i % 3 === 0 ? 'RTP-002' : 'RTP-001');
              var caps = plan === 'RTP-004' ? { multiplier: 100, amount: 200000, version: 'v1' } : plan === 'RTP-005' ? { multiplier: 50, amount: 2000000, version: 'v1' } : plan === 'RTP-002' ? { multiplier: 100, amount: 500000, version: 'v1' } : { multiplier: 50, amount: 500000, version: 'v2' };
              var tag = i < 3 ? '大R标签' : ['首充用户', '新注册用户', '活跃用户', '召回用户', '普通用户'][(i + gi) % 5];
              var owner = i < 3 ? '大R独立归属' : tag === '首充用户' || tag === '新注册用户' ? '普通标签集群 / 首充、新注册用户' : '其他用户 / ' + tag;
              var personalMissing = i % 4 === 0;
              var user = 'U' + String(100000 + mi * 1000 + gi * 100 + (i % 10)).slice(-6);
              rows.push({
                id: 'R' + date.replace(/-/g, '').slice(2) + String(serial).padStart(5, '0'), date: date,
                time: date + ' ' + String(9 + i).padStart(2, '0') + ':' + String(gi * 10 + mi).padStart(2, '0') + ':12',
                user: user, market: market.id, currency: market.currency, vendor: game.vendor, game: game.id,
                library: lib.id, libraryVersion: 'v1.1', tag: tag, tagVersion: 'v1.1', vip: i < 3 ? 'yes' : 'no', owner: owner,
                bet: bet, payout: payout, valid: effective, settlement: settlement,
                plannedType: nativeGame ? '原生流程' : i === 2 ? '个人剧本' : actualType, actualType: actualType, plan: plan,
                planName: nativeGame ? '不适用（第三方原生）' : plan + (plan === 'RTP-002' ? ' / 94%' : plan === 'RTP-004' ? ' / 98%' : ' / 96.5%'),
                planVersion: nativeGame ? '不适用' : plan === 'RTP-002' ? 'v1.0.3' : 'v1.2.0', basicPlan: nativeGame ? '不适用' : market.currency === 'PHP' ? 'RTP-005' : 'RTP-001',
                develop: nativeGame ? '不适用' : plan === 'RTP-002' ? '高波' : plan === 'RTP-004' ? '低波' : '中波',
                target: nativeGame ? null : plan === 'RTP-002' ? 94 : plan === 'RTP-004' ? 98 : 96.5,
                association: nativeGame ? '第三方原生，未关联风控方案' : '已关联',
                room: i % 4 === 0 ? null : '普通房', entered: i % 4 === 0 ? null : date + ' 08:59:30', loadMs: i % 4 === 0 ? null : 210 + gi * 13,
                carry: i % 4 === 0 ? null : 250000, windowRounds: 100 + i * 7, windowStake: 3500000 + i * 110000,
                multiplierCap: nativeGame ? null : caps.multiplier, amountCap: nativeGame ? null : caps.amount, capVersion: nativeGame ? '不适用' : caps.version,
                lifetimeDeposit: nativeGame || personalMissing ? null : 500000, successfulWithdraw: nativeGame || personalMissing ? null : 50000,
                pendingWithdraw: nativeGame || personalMissing ? null : 10000, balanceBeforeDebit: nativeGame || personalMissing ? null : 300000,
                tierBonus: nativeGame || personalMissing ? null : 10, tierVersion: nativeGame || personalMissing ? null : 'v1.1',
                personalSnapshotAt: nativeGame || personalMissing ? null : date + ' 08:59:59',
                personalCap: nativeGame || personalMissing ? null : 190000,
                personalApplies: !nativeGame && settlement === 'settled' && payout > 0 && (actualType === '剧本' || payout >= bet),
                doubleCap: nativeGame ? null : Math.min(bet * caps.multiplier, caps.amount),
                restriction: nativeGame ? '第三方原生流程，无风控方案上限' : actualType === '剧本' ? '双上限；任何正派奖叠加个人上限' : '双上限；普通派奖≥1倍时叠加个人上限',
                rerolls: nativeGame ? null : i % 3, result: settlement === 'settled' ? (payout > 0 ? '中奖' : '未中奖') : settlement === 'void' ? '已作废' : '待确认',
                transaction: settlement === 'settled' ? 'TX-' + String(serial).padStart(8, '0') : null,
                balanceBefore: 300000, balanceAfter: settlement === 'settled' ? 300000 - bet + payout : null,
                historicalRtp: 97.8, standardRtp: 96.5, deviation: 1.3, firstRange: '[0, 2)', secondRange: '[1, 2)',
                personalTarget: 96.5, progress: Math.min(i * 9, 100), scriptTrigger: i === 2 ? '触发条件成立，资格不足' : '累计充值达标',
                scriptEligible: i === 2 ? '未通过' : '通过', scriptReward: i === 2 ? 0 : 20000, scriptStatus: i === 2 ? '未执行，降级兜底' : '已执行',
                remaining: Math.max(0, 20 - i), duration: 60 + i * 18 + gi * 7,
                deposits: 50000 + i * 1000, withdrawals: 25000 + i * 700
              });
            }
          });
        });
      });
      return freeze(rows);
    }
    var ledger = buildLedger();
    function defaults(view) {
      var value = { dateFrom: '2026-11-12', dateTo: '2026-11-12', currency: 'BRL', market: '', vendor: '', game: '', library: '', tag: '', tagVersion: '', vip: '', owner: '', user: '', round: '', settlement: '', valid: '', execution: '', plan: '', planVersion: '', basicPlan: '', develop: '', capVersion: '', restriction: '', status: '', module: '', operator: '', object: '', action: '', cohort: '', selfDeveloped: '' };
      if (view === 'audit') { value.dateFrom = ''; value.dateTo = ''; value.currency = ''; }
      return value;
    }
    function context(view) { return contexts[view] || (contexts[view] = { filters: defaults(view), mode: 'overall', page: 1, size: 10, rows: [] }); }
    function open(view, mode, filters) {
      var c = context(view);
      if (mode && typeof mode === 'object') { filters = mode; mode = undefined; }
      if (mode) { c.mode = mode; c.page = 1; }
      if (filters && Object.keys(filters).length) {
        c.filters = Object.assign(defaults(view), filters);
        if (filters.date) { c.filters.dateFrom = filters.date; c.filters.dateTo = filters.date; }
        c.page = 1;
      }
      api.showView(view, view === 'reports' ? c.mode : undefined);
    }
    function closeForDrill() { if (typeof api.closeDialog === 'function') { api.closeDialog(); } }
    function money(value) { return value === null || value === undefined ? '未记录' : (value / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
    function pct(value) { return value === null || !isFinite(value) ? '—' : value.toFixed(4) + '%'; }
    function text(value) { return value === null || value === undefined || value === '' ? '未记录' : String(value); }
    function btn(label, action, id, cls) { return '<button type="button" class="' + (cls || 'cl-link') + '" data-r-action="' + h(action) + '"' + (id !== undefined ? ' data-r-id="' + h(id) + '"' : '') + '>' + h(label) + '</button>'; }
    function option(value, label, current) { return '<option value="' + h(value) + '"' + (value === current ? ' selected' : '') + '>' + h(label) + '</option>'; }
    function select(name, label, items, current) {
      return '<div class="cl-filter-field"><label for="' + fieldPrefix + name + '">' + h(label) + '</label><select class="cl-select" id="' + fieldPrefix + name + '" name="' + name + '">' + option('', '全部', current) + items.map(function (x) { return option(x.id === undefined ? x : x.id, x.name === undefined ? x : x.name, current); }).join('') + '</select></div>';
    }
    function input(name, label, value, type) { return '<div class="cl-filter-field"><label for="' + fieldPrefix + name + '">' + h(label) + '</label><input class="cl-input" id="' + fieldPrefix + name + '" name="' + name + '" type="' + (type || 'text') + '" value="' + h(value) + '"></div>'; }
    function filterForm(view, f) {
      fieldPrefix = 'grr-' + view + '-';
      var dates = input('dateFrom', view === 'audit' ? '操作日期' : '业务日期', f.dateFrom, 'date') + input('dateTo', '至', f.dateTo, 'date');
      var markets = select('market', 'APP / 盘口', catalog.markets, f.market) + select('currency', '币种', ['BRL', 'PHP'], f.currency);
      var gameFields = select('vendor', '厂商', Array.from(new Set(catalog.games.map(function (g) { return g.vendor; }))), f.vendor) + select('game', '游戏', catalog.games, f.game);
      var libraryField = select('library', '策略库', libraryOptions(), f.library);
      var tagFields = select('tag', '用户标签', catalog.tags, f.tag) + select('vip', '大R', [{ id: 'yes', name: '是' }, { id: 'no', name: '否' }], f.vip);
      var ownerField = select('owner', '统计归属', Array.from(new Set(ledger.map(function (r) { return r.owner; }))), f.owner);
      var actions = '<div class="cl-filter-actions"><button type="submit" class="cl-btn cl-btn-primary">查询</button>' + btn('重置', 'reset', undefined, 'cl-btn') + '</div>';
      var html = dates + markets;
      var more = '';
      var first = '';
      if (view === 'audit') {
        more = input('operator', '操作人', f.operator) + input('object', '配置对象', f.object) + input('action', '操作类型', f.action) + select('status', '操作状态', ['保存成功', '保存失败'], f.status);
      } else {
        if (view === 'reports' && context(view).mode === 'daily') { more = gameFields + libraryField + tagFields + ownerField; }
        else if (view === 'overview') { html = dates + libraryField + markets + select('status', '运行状态', ['异常告警', '需要关注', '稳定运行', '无法完整判断'], f.status); more = gameFields + tagFields + ownerField; }
        else if (view === 'experiments') { html = select('module', '实验模块', ['标签RTP', '个人剧本', '动态调控', '大盘基础'], f.module) + select('status', '实验状态', ['进行中', '已结束'], f.status) + dates + markets; more = libraryField + gameFields + tagFields + ownerField; }
        else { html += gameFields + libraryField + tagFields; more = ownerField; }
        if (view === 'rounds') {
          first = '<div class="gr-filter-row">' + input('user', '用户ID', f.user) + input('round', '回合ID', f.round) + actions + '</div>';
          more += select('settlement', '结算状态', [{ id: 'settled', name: '已结算' }, { id: 'pending', name: '待确认' }, { id: 'void', name: '已作废' }], f.settlement) + select('valid', '有效性', [{ id: 'yes', name: '有效' }, { id: 'no', name: '无效' }], f.valid) + select('cohort', '演示实验分组', [{ id: 'A', name: 'A / 用户尾号0–4' }, { id: 'B', name: 'B / 用户尾号5–9' }], f.cohort) + select('selfDeveloped', '回合范围', [{ id: 'yes', name: '自研 / 复刻' }], f.selfDeveloped);
        }
        if (view === 'rounds' || (view === 'reports' && context(view).mode === 'rtp')) { more += select('execution', '实际执行类型', ['标签RTP', '动态RTP', '剧本', '兜底RTP', '原生流程'], f.execution) + input('plan', '实际方案ID', f.plan); }
      }
      var moreActive = ['owner', 'settlement', 'valid', 'cohort', 'selfDeveloped', 'execution', 'plan', 'operator', 'object', 'action', 'status', 'game', 'vendor', 'tag', 'vip', 'library'].some(function (key) { return !!f[key]; });
      return '<form class="cl-filter-bar gr-filter gr-filter-surface" data-r-filter>' + first + '<div class="gr-filter-row">' + html + (view === 'rounds' ? '' : actions) + '</div>' + (more ? '<details' + (moreActive ? ' open' : '') + '><summary>更多筛选</summary><div class="gr-filter-row">' + more + '</div></details>' : '') + '<p class="gr-note" data-r-filter-error role="status"></p></form>';
    }
    function filtered(f) {
      return ledger.filter(function (r) {
        return (!f.dateFrom || r.date >= f.dateFrom) && (!f.dateTo || r.date <= f.dateTo) &&
          (!f.currency || r.currency === f.currency) && (!f.market || r.market === f.market) && (!f.vendor || r.vendor === f.vendor) &&
          (!f.game || r.game === f.game) && (!f.library || r.library === f.library) && (!f.tag || r.tag === f.tag) && (!f.vip || r.vip === f.vip) && (!f.owner || r.owner === f.owner) &&
          (!f.user || r.user.toLowerCase().indexOf(f.user.toLowerCase()) >= 0) && (!f.round || r.id.toLowerCase().indexOf(f.round.toLowerCase()) >= 0) &&
          (!f.settlement || r.settlement === f.settlement) && (!f.valid || r.valid === (f.valid === 'yes')) &&
          (!f.execution || r.actualType === f.execution) && (!f.plan || r.plan === f.plan) &&
          (!f.planVersion || r.planVersion === f.planVersion) && (!f.tagVersion || r.tagVersion === f.tagVersion) &&
          (!f.basicPlan || r.basicPlan === f.basicPlan) && (!f.develop || r.develop === f.develop) && (!f.capVersion || r.capVersion === f.capVersion) && (!f.restriction || r.restriction === f.restriction) &&
          (!f.selfDeveloped || r.actualType !== '原生流程') &&
          (!f.cohort || (Number(r.user.slice(-1)) < 5 ? 'A' : 'B') === f.cohort);
      });
    }
    function eligible(rows) { return rows.filter(function (r) { return r.valid && r.settlement === 'settled'; }); }
    function aggregate(rows) {
      var result = { rounds: rows.length, users: new Set(), bet: 0, payout: 0, duration: 0, deposits: 0, withdrawals: 0 };
      rows.forEach(function (r) { result.users.add(r.user); result.bet += r.bet; result.payout += r.payout || 0; result.duration += r.duration; result.deposits += r.deposits; result.withdrawals += r.withdrawals; });
      result.users = result.users.size;
      result.profit = result.bet - result.payout;
      result.rtp = result.bet ? result.payout / result.bet * 100 : null;
      result.margin = result.bet ? result.profit / result.bet * 100 : null;
      return result;
    }
    function group(rows, fields) {
      var map = {};
      rows.forEach(function (r) {
        var key = fields.map(function (field) { return r[field]; }).join('|');
        if (!map[key]) { map[key] = { key: key, data: {}, source: [] }; fields.forEach(function (field) { map[key].data[field] = r[field]; }); }
        map[key].source.push(r);
      });
      return Object.keys(map).sort().map(function (key) { map[key].metrics = aggregate(map[key].source); return map[key]; });
    }
    function table(headers, rows, groups) {
      var hasOperation = headers[headers.length - 1] === '操作';
      var groupHead = groups ? '<tr class="gr-group-head">' + groups.map(function (g) { return '<th colspan="' + g[1] + '">' + h(g[0]) + '</th>'; }).join('') + (hasOperation ? '<th class="gr-operation" scope="col" rowspan="2">操作</th>' : '') + '</tr>' : '';
      return '<div class="cl-table-wrap gr-table-wrap"><table class="cl-table gr-table"><thead>' + groupHead + '<tr>' + headers.map(function (header, i) { return groups && hasOperation && i === headers.length - 1 ? '' : '<th scope="col"' + (i === headers.length - 1 && header === '操作' ? ' class="gr-operation"' : '') + '>' + h(header) + '</th>'; }).join('') + '</tr></thead><tbody>' + (rows.length ? rows.join('') : '<tr><td colspan="' + headers.length + '"><div class="gr-empty">暂无符合条件的数据</div></td></tr>') + '</tbody></table></div>';
    }
    function cells(values, hasOperation) { return '<tr>' + values.map(function (value, i) { return '<td' + (hasOperation !== false && i === values.length - 1 ? ' class="gr-operation"' : '') + '>' + value + '</td>'; }).join('') + '</tr>'; }
    function paginate(c, rows) {
      var total = rows.length;
      var pages = Math.max(1, Math.ceil(total / c.size));
      c.page = Math.min(c.page, pages);
      return { rows: rows.slice((c.page - 1) * c.size, c.page * c.size), footer: '<footer class="cl-pagination" aria-label="分页"><span>共 ' + total + ' 条</span><select class="cl-select" data-r-size aria-label="每页条数">' + [10, 20, 50].map(function (s) { return option(String(s), s + ' 条/页', String(c.size)); }).join('') + '</select><button type="button" class="cl-btn cl-page-btn" data-r-action="prev"' + (c.page <= 1 ? ' disabled' : '') + '>上一页</button><span class="cl-btn cl-btn-primary cl-page-btn" aria-current="page" aria-label="第 ' + c.page + ' 页，共 ' + pages + ' 页">' + c.page + '</span><button type="button" class="cl-btn cl-page-btn" data-r-action="next"' + (c.page >= pages ? ' disabled' : '') + '>下一页</button></footer>' };
    }
    function deets(items) { return '<dl class="gr-deets">' + items.map(function (item) { return '<dt>' + h(item[0]) + '</dt><dd>' + h(text(item[1])) + '</dd>'; }).join('') + '</dl>'; }
    function section(title, items) { return '<section class="gr-set"><h3>' + h(title) + '</h3>' + deets(items) + '</section>'; }
    function reportFields(mode) {
      var base = ['date', 'currency', 'market'];
      if (mode === 'daily') { return base; }
      base.push('library');
      if (mode === 'vendor' || mode === 'game') { base.push('vendor'); }
      if (mode === 'game') { base.push('game'); }
      if (mode === 'rtp') { base.push('owner', 'actualType', 'basicPlan', 'plan', 'develop', 'planVersion', 'multiplierCap', 'amountCap', 'capVersion', 'restriction'); } else { base.push('tag', 'tagVersion'); }
      return base;
    }
    function rowFilters(f, data) {
      var next = Object.assign({}, f, data);
      if (data.date) { next.dateFrom = data.date; next.dateTo = data.date; delete next.date; }
      if (data.actualType) { next.execution = data.actualType; delete next.actualType; }
      delete next.status;
      return next;
    }
    function reportMetrics(m) { return [h(m.users), h(m.rounds), money(m.bet), money(m.payout), pct(m.rtp), money(m.profit), pct(m.margin)]; }
    function reportShortcuts() {
      return '<div class="gr-shortcuts">' + Object.keys(modes).filter(function (key) { return key !== 'daily'; }).map(function (key) { return btn(modes[key], 'shortcut-report', key, 'cl-btn'); }).join('') + btn('游戏回合日志', 'shortcut-rounds', undefined, 'cl-btn') + btn('配置操作日志', 'shortcut-audit', undefined, 'cl-btn') + '</div>';
    }
    function renderReports(panel, c) {
      var mode = modes[c.mode] ? c.mode : 'overall';
      var fields = reportFields(mode);
      var names = { date: '业务日期', currency: '币种', market: '盘口', library: '策略库', vendor: '厂商', game: '游戏', tag: '用户标签', tagVersion: '标签组版本', owner: '统计归属', actualType: '实际执行类型', basicPlan: '基础方案', plan: '实际方案', develop: '波动类型', planVersion: '开发版本', multiplierCap: '倍数上限', amountCap: '金额上限', capVersion: '上限版本', restriction: '所受限制' };
      var rows = group(eligible(filtered(c.filters)), fields);
      c.rows = rows;
      var page = paginate(c, rows);
      var head = fields.map(function (field) { return names[field]; }).concat(['用户数', '有效结算回合', '有效押注', '总派奖', '实际RTP', '平台盈亏', '平台盈利率', '操作']);
      var reportTable = table(head, page.rows.map(function (row) {
        var values = fields.map(function (field) { var value = row.data[field]; return h(field === 'market' ? marketName(value) : field === 'game' ? gameName(value) : field === 'library' ? libraryName(value) : field === 'plan' && !value ? '不适用（原生流程）' : field === 'multiplierCap' ? value === null ? '不适用' : value + '倍' : field === 'amountCap' ? value === null ? '不适用' : money(value) : value); });
        var index = rows.indexOf(row);
        var actions = btn('回合明细', 'report-rounds', index);
        if (mode === 'overall') { actions = btn('厂商报表', 'drill-vendor', index) + ' ' + btn('当日明细', 'daily-detail', index) + ' ' + actions; }
        if (mode === 'vendor') { actions = btn('游戏报表', 'drill-game', index) + ' ' + actions; }
        if (mode === 'game') { actions = btn('用户明细', 'users', index) + ' ' + actions; }
        if (mode === 'daily') { actions = btn('查看明细', 'daily-detail', index) + ' ' + actions; }
        return cells(values.concat(reportMetrics(row.metrics), [actions]));
      }), mode === 'rtp' ? [['基本信息', 4], ['执行方案与限制', fields.length - 4], ['经营数据', 7]] : [['基本信息', fields.length], ['经营数据', 7]]);
      var note = '<p class="gr-note">演示数据｜仅有效且已结算回合参与经营统计；金额按整数分求和，币种分行展示。平台盈亏＝有效押注－总派奖；实际RTP＝总派奖÷有效押注。</p>';
      if (mode === 'daily') {
        panel.innerHTML = '<div class="gr-view-head"><div><h2>风控日报</h2><p class="gr-note">按业务日期比较实际RTP、盈利率和方案执行情况。</p></div></div><section class="gr-surface"><h3>日报查询</h3>' + filterForm('reports', c.filters) + reportTable + page.footer + reportShortcuts() + note + '</section><div class="gr-shortcuts">' + btn('返回风控策略库', 'back-libraries', undefined, 'cl-btn') + '</div>';
      } else {
        panel.innerHTML = '<section class="gr-surface"><div class="gr-view-head"><h2>' + modes[mode] + '</h2>' + (mode === 'overall' ? btn('风控日报', 'open-daily', undefined, 'cl-btn') : '') + '</div>' + filterForm('reports', c.filters) + reportTable + page.footer + note + '</section>';
      }
    }
    function openDailyDetail(row, f) {
      var detailFields = ['currency', 'market', 'library', 'vendor', 'game', 'owner', 'tag', 'actualType', 'plan'];
      var rows = group(row.source, detailFields);
      var html = '<p class="gr-note">当前日报归属：' + h(row.data.date || f.dateFrom) + '；普通标签集群、大R及其他用户独立归属。明细仅包含该行有效已结算回合，保留上层查询条件。</p>' + table(['币种', '盘口', '策略库', '厂商', '游戏', '统计归属', '标签', '实际执行类型', '实际方案', '回合', '有效押注', '总派奖', '实际RTP', '平台盈亏', '操作'], rows.map(function (r, i) { return cells([h(r.data.currency), h(marketName(r.data.market)), h(libraryName(r.data.library)), h(r.data.vendor), h(gameName(r.data.game)), h(r.data.owner), h(r.data.tag), h(r.data.actualType), h(r.data.plan || '不适用（原生流程）'), h(r.metrics.rounds), money(r.metrics.bet), money(r.metrics.payout), pct(r.metrics.rtp), money(r.metrics.profit), btn('RTP执行报表', 'dialog-rtp', i) + ' ' + btn('回合明细', 'dialog-rounds', i)]); }));
      api.openDialog('风控日报 · 归属明细', html, { wide: true, closeLabel: '关闭', onOpen: function (form) {
        Array.prototype.forEach.call(form.querySelectorAll('[data-r-action="dialog-rounds"], [data-r-action="dialog-rtp"]'), function (button) { button.onclick = function () { var r = rows[Number(button.dataset.rId)]; closeForDrill(); open(button.dataset.rAction === 'dialog-rtp' ? 'reports' : 'rounds', button.dataset.rAction === 'dialog-rtp' ? 'rtp' : undefined, Object.assign(rowFilters(f, Object.assign({}, row.data, r.data)), { settlement: 'settled', valid: 'yes' })); }; });
      } });
    }
    function showUsers(row, f) {
      var rows = group(row.source, ['currency', 'user']);
      api.openDialog('游戏用户明细', table(['币种', '用户ID', '有效结算回合', '有效押注', '总派奖', '实际RTP', '平台盈亏', '操作'], rows.map(function (r, i) { return cells([h(r.data.currency), h(r.data.user), h(r.metrics.rounds), money(r.metrics.bet), money(r.metrics.payout), pct(r.metrics.rtp), money(r.metrics.profit), btn('查询回合', 'user-rounds', i)]); })), { wide: true, closeLabel: '关闭', onOpen: function (form) { Array.prototype.forEach.call(form.querySelectorAll('[data-r-action="user-rounds"]'), function (button) { button.onclick = function () { closeForDrill(); open('rounds', undefined, Object.assign(rowFilters(f, row.data), rows[Number(button.dataset.rId)].data, { settlement: 'settled', valid: 'yes' })); }; }); } });
    }
    function roundDetail(r) {
      var stateName = { settled: '已结算', pending: '待确认', void: '已作废' };
      var html = '<p class="gr-note">每行对应一个历史回合。缺失字段显示“未记录”；配置变更不会追溯改变历史快照。</p>';
      html += section('回合定位', [['回合ID', r.id], ['用户ID', r.user], ['业务日期', r.date], ['币种', r.currency], ['盘口', marketName(r.market)], ['策略库 / 版本', libraryName(r.library) + ' / ' + r.libraryVersion], ['厂商 / 游戏', r.vendor + ' / ' + gameName(r.game)], ['用户标签 / 版本', r.tag + ' / ' + r.tagVersion], ['大R', r.vip === 'yes' ? '是' : '否']]);
      html += section('进房与押注', [['房间', r.room], ['进房时间', r.entered], ['载入耗时(ms)', r.loadMs], ['实际携入金额', r.carry === null ? null : money(r.carry)], ['回合时间', r.time], ['押注金额', money(r.bet)], ['有效押注', r.valid ? '是' : '否'], ['押注前余额', money(r.balanceBefore)]]);
      if (r.actualType === '原生流程') {
        html += section('原生流程', [['统计归属', r.owner], ['实际执行类型', r.actualType], ['游戏关联状态', r.association], ['风控方案', '不适用'], ['风控双上限 / 个人上限', '不适用（第三方原生游戏）'], ['经营统计', r.valid && r.settlement === 'settled' ? '有效已结算，计入经营总量' : '不计入有效已结算经营统计']]);
      } else {
        var effectiveLimit = r.settlement === 'void' ? '已作废，不适用结算限制' : r.settlement === 'pending' ? '待确认，适用结果未记录' : r.personalApplies ? r.personalCap === null ? '个人快照缺失，无法完整追溯' : money(Math.min(r.doubleCap, r.personalCap)) : money(r.doubleCap);
        var personalRule = r.settlement === 'void' ? '已作废，不参与判断' : r.settlement === 'pending' ? '待确认，暂不判断' : r.actualType === '剧本' && r.payout > 0 ? '剧本任何正派奖均叠加个人上限' : r.payout > 0 && r.payout < r.bet ? '普通正派奖低于1倍，继续使用双上限' : r.payout >= r.bet ? '普通正派奖达到1倍，叠加个人上限' : '无正派奖，不触发个人中奖限制';
        html += section('策略判断与方案执行', [['统计归属', r.owner], ['窗口有效回合样本', r.windowRounds], ['窗口有效押注', money(r.windowStake)], ['基础方案', r.basicPlan], ['计划执行类型', r.plannedType], ['实际执行类型', r.actualType], ['实际方案 / 开发版本', r.planName + ' / ' + r.planVersion], ['波动类型', r.develop], ['游戏关联状态', r.association], ['方案目标RTP', pct(r.target)], ['倍数上限', r.multiplierCap + '倍'], ['金额上限', money(r.amountCap)], ['上限版本', r.capVersion], ['双上限取小结果', money(r.doubleCap)], ['本回合适用限制', personalRule], ['本回合有效上限快照', effectiveLimit], ['重摇次数', r.rerolls]]);
        html += '<p class="gr-note">个人上限＝历史累计成功充值×（1＋命中档位加成比例）－生涯已成功提现－待审提现－本次扣款前游戏内余额。以下输入限定同一用户、盘口和币种；缺失字段不补算。</p>';
        html += section('个人上限历史快照', [['生涯累计成功充值', r.lifetimeDeposit === null ? null : money(r.lifetimeDeposit)], ['生涯已成功提现', r.successfulWithdraw === null ? null : money(r.successfulWithdraw)], ['待审提现', r.pendingWithdraw === null ? null : money(r.pendingWithdraw)], ['本次扣款前游戏内余额', r.balanceBeforeDebit === null ? null : money(r.balanceBeforeDebit)], ['命中档位加成比例', r.tierBonus === null ? null : r.tierBonus + '%'], ['档位版本', r.tierVersion], ['快照时间', r.personalSnapshotAt], ['个人上限结果', r.personalCap === null ? null : money(r.personalCap)]]);
      }
      if (r.actualType === '动态RTP') { html += section('个人RTP动态调控', [['历史RTP', pct(r.historicalRtp)], ['标准RTP', pct(r.standardRtp)], ['偏离', r.deviation + '个百分点'], ['命中第一层区间', r.firstRange], ['命中第二层区间', r.secondRange], ['目标RTP', pct(r.personalTarget)], ['执行进度', r.progress + '%']]); }
      if (r.actualType === '剧本' || r.plannedType === '个人剧本') { html += section('个人剧本', [['触发', r.scriptTrigger], ['资格检查', r.scriptEligible], ['奖励金额', money(r.scriptReward)], ['执行状态', r.scriptStatus]]); }
      html += section('结果、结算与剩余回合', [['结果', r.result], ['派奖金额', money(r.payout)], ['结算状态', stateName[r.settlement]], ['交易ID', r.transaction], ['结算后余额', money(r.balanceAfter)], ['平台盈亏', r.settlement === 'settled' && r.valid ? money(r.bet - r.payout) : '未纳入经营统计'], ['剩余回合', r.remaining]]);
      api.openDialog('本回合风控记录 · ' + r.id, html, { wide: true, closeLabel: '关闭' });
    }
    function renderRounds(panel, c) {
      var rows = filtered(c.filters).slice().sort(function (a, b) { return b.time.localeCompare(a.time) || b.id.localeCompare(a.id); });
      c.rows = rows;
      var page = paginate(c, rows);
      var validRows = eligible(rows);
      var totals = group(validRows, ['currency']);
      panel.innerHTML = '<section class="gr-surface"><div class="gr-view-head"><h2>游戏回合日志</h2></div>' + filterForm('rounds', c.filters) + table(['回合ID', '用户ID', '盘口', '币种', '策略库 / 版本', '厂商', '游戏', '房间', '进房时间', '载入耗时(ms)', '实际携入金额', '回合时间', '押注', '有效性', '用户标签', '实际执行类型', '实际方案', '结算状态', '派奖', '结果', '剩余回合', '操作'], page.rows.map(function (r) { return cells([h(r.id), h(r.user), h(marketName(r.market)), h(r.currency), h(libraryName(r.library) + ' / ' + r.libraryVersion), h(r.vendor), h(gameName(r.game)), h(text(r.room)), h(text(r.entered)), h(text(r.loadMs)), money(r.carry), h(r.time), money(r.bet), r.valid ? '有效' : '无效', h(r.tag), h(r.actualType), h(r.plan || '不适用（原生流程）'), { settled: '已结算', pending: '待确认', void: '已作废' }[r.settlement], money(r.payout), h(r.result), h(r.remaining), btn('详情', 'round-detail', r.id)]); }), [['回合定位', 7], ['进房', 4], ['押注', 3], ['策略判断 / 执行', 3], ['结果 / 结算', 3], ['剩余回合', 1]]) + page.footer + '<p class="gr-note">一行一个回合，按进房、押注、策略、执行、结果、结算排列；缺失字段显示“未记录”。当前有效已结算口径：' + (totals.length ? totals.map(function (r) { return h(r.data.currency) + ' / ' + r.metrics.rounds + '回合 / 押注 ' + money(r.metrics.bet) + ' / 派奖 ' + money(r.metrics.payout); }).join('；') : '无可用样本') + '。</p></section><section class="gr-surface"><h3>回合查询结果说明</h3><p class="gr-note">按日期、盘口、游戏、用户ID或回合ID查询。点击“详情”核对实际执行方案、历史快照与结算。</p><div class="gr-shortcuts">' + (rows.length ? btn('打开当前首个回合详情', 'round-detail', rows[0].id, 'cl-btn cl-btn-primary') : '') + btn('查看风控日报', 'open-daily', undefined, 'cl-btn') + '</div></section>';
    }
    function auditRows(f) {
      return (api.getState().audit || []).filter(function (r) {
        return (!f.dateFrom || r.time.slice(0, 10) >= f.dateFrom) && (!f.dateTo || r.time.slice(0, 10) <= f.dateTo) && (!f.currency || r.currency === f.currency) && (!f.market || String(r.market || '').split(',').map(function (id) { return id.trim(); }).indexOf(f.market) >= 0) && (!f.operator || r.operator.indexOf(f.operator) >= 0) && (!f.object || r.object.indexOf(f.object) >= 0) && (!f.action || r.action.indexOf(f.action) >= 0) && (!f.status || r.status === f.status);
      }).slice().sort(function (a, b) { return b.time.localeCompare(a.time) || b.id.localeCompare(a.id); });
    }
    function auditMarket(value) { return value ? String(value).split(',').map(function (id) { return marketName(id.trim()); }).join('、') : '全部 / 未限定'; }
    function clipped(value) { var full = text(value); return '<span class="gr-truncate" title="' + h(full) + '">' + h(full.length > 48 ? full.slice(0, 48) + '…' : full) + '</span>'; }
    function renderAudit(panel, c) {
      var rows = auditRows(c.filters); c.rows = rows; var page = paginate(c, rows);
      var associations = rows.filter(function (r) { return r.action === '关联游戏'; });
      panel.innerHTML = '<section class="gr-surface"><div class="gr-view-head"><h2>配置操作日志</h2></div>' + filterForm('audit', c.filters) + table(['操作时间', '操作类型', '配置对象', '操作人', '盘口', '币种', '变更前', '变更后', '版本', '状态', '失败原因', '操作'], page.rows.map(function (r) { return cells([h(r.time), h(r.action), h(r.object), h(r.operator), h(auditMarket(r.market)), h(r.currency || '全部 / 未限定'), clipped(r.before), clipped(r.after), h(text(r.version)), '<span class="cl-status ' + (r.status === '保存成功' ? 'cl-status-success' : 'cl-status-danger') + '">' + h(r.status) + '</span>', h(r.reason || '—'), btn('详情', 'audit-detail', r.id)]); }), [['操作信息', 6], ['变更前后对照', 3], ['操作结果', 2]]) + page.footer + '<p class="gr-note">展示成功配置变更与预置的保存失败示例；表格摘要在详情中完整展示，包含版本、关联变化、生效及首次采用记录。</p></section><section class="gr-surface"><h3>RTP方案关联变更</h3><p class="gr-note">由当前筛选结果中的关联变更记录派生，沿用原操作日志。</p>' + table(['操作时间', '盘口', '币种', '配置对象', '变更前', '变更后', '操作人', '结果', '操作'], associations.map(function (r) { return cells([h(r.time), h(auditMarket(r.market)), h(r.currency || '全部 / 未限定'), h(r.object), clipped(r.before), clipped(r.after), h(r.operator), h(r.status), btn('详情', 'audit-detail', r.id)]); })) + '</section>';
    }
    function auditDetail(r) {
      var html = section('操作与归属', [['日志ID', r.id], ['操作时间', r.time], ['操作人', r.operator], ['操作类型', r.action], ['配置对象', r.object], ['盘口', auditMarket(r.market)], ['币种', r.currency || '全部 / 未限定'], ['版本', r.version], ['保存状态', r.status]]);
      html += section('变更内容', [['变更前', r.before], ['变更后', r.after], ['关联变化', r.association || (/关联/.test(r.action) ? text(r.before) + ' → ' + text(r.after) : '本操作未记录关联变化')], ['原因 / 失败原因', r.reason || (r.status === '保存成功' ? '未记录' : '未记录失败原因')]]);
      html += section('生效与采用', [['生效', r.effective || (r.status === '保存失败' ? '未生效' : '保存成功；具体生效记录未记录')], ['首次采用', r.firstApplied || '未记录'], ['历史回合', '保留回合配置快照，不因本次操作重算']]);
      api.openDialog('配置操作详情', html, { wide: true, closeLabel: '关闭' });
    }
    function overviewRows(f) {
      var candidates = catalog.markets.filter(function (m) { return (!f.market || m.id === f.market) && (!f.currency || m.currency === f.currency) && (!f.library || libraryFor(m.id).id === f.library); });
      return candidates.map(function (m) {
        var source = eligible(filtered(Object.assign({}, f, { market: m.id, status: '' })));
        var metrics = aggregate(source);
        var lib = libraryFor(m.id);
        var status = !metrics.rounds ? '无法完整判断' : metrics.margin < 0 ? '异常告警' : metrics.margin < lib.low || metrics.margin >= lib.high ? '需要关注' : '稳定运行';
        return { data: { currency: m.currency, market: m.id, library: lib.id }, metrics: metrics, source: source, status: status, low: lib.low, high: lib.high };
      }).filter(function (r) { return !f.status || r.status === f.status; });
    }
    function renderOverview(panel, c) {
      var rows = overviewRows(c.filters); c.rows = rows;
      var sampleScope = c.filters.status ? overviewRows(Object.assign({}, c.filters, { status: '' })) : rows;
      var statusCounts = [{ name: '覆盖盘口', status: '', count: sampleScope.length }].concat(['异常告警', '需要关注', '稳定运行'].map(function (status) { return { name: status, status: status, count: sampleScope.filter(function (r) { return r.status === status; }).length }; }));
      var summary = statusCounts.map(function (s) { return '<button type="button" class="gr-stat" data-r-action="overview-status" data-r-id="' + h(s.status) + '" aria-pressed="' + (s.status === c.filters.status) + '"><span>' + h(s.name) + '</span><strong>' + s.count + '</strong><span>个盘口</span></button>'; }).join('');
      var missing = sampleScope.filter(function (r) { return r.status === '无法完整判断'; }).length;
      var cards = libraries.map(function (lib) {
        var markets = rows.filter(function (r) { return r.data.library === lib.id; });
        if (!markets.length) { return ''; }
        var source = []; markets.forEach(function (r) { source = source.concat(r.source); });
        var metrics = aggregate(source);
        var counts = ['异常告警', '需要关注', '稳定运行'].map(function (status) { return '<span>' + h(status) + ' <strong>' + markets.filter(function (r) { return r.status === status; }).length + '</strong></span>'; }).join('');
        return '<article class="gr-dashboard-card"><div class="gr-card-head"><h3>' + h(lib.name) + '</h3><span>' + h(markets[0].data.currency) + ' / v1.1</span></div><div class="gr-card-counts">' + counts + '</div><div class="gr-dashboard-metrics"><div><h4>平台盈利率</h4><strong>' + pct(metrics.margin) + '</strong></div><div><h4>策略库整体RTP</h4><strong>' + pct(metrics.rtp) + '</strong></div><div><h4>有效投注用户</h4><strong>' + metrics.users + '</strong></div><div><h4>游戏回合</h4><strong>' + metrics.rounds + '</strong></div></div><div class="gr-shortcuts">' + markets.map(function (r) { return btn(marketName(r.data.market) + ' · ' + r.status, 'overview-market', rows.indexOf(r), 'cl-btn'); }).join('') + '</div><div class="gr-shortcuts">' + btn('查看盘口明细', 'overview-library', lib.id) + markets.map(function (r) { return btn(marketName(r.data.market) + '厂商', 'overview-vendor', rows.indexOf(r)); }).join('') + '</div></article>';
      }).join('');
      panel.innerHTML = '<div class="gr-view-head"><h2>策略总览</h2><div class="gr-actions">' + btn('返回策略配置', 'back-libraries', undefined, 'cl-btn') + '</div></div><div class="gr-shortcuts">' + btn('实验对比', 'open-experiments', undefined, 'cl-btn') + '</div><section class="gr-surface">' + filterForm('overview', c.filters) + '</section><div class="gr-view-head"><div><h3>策略库运行总览</h3><p class="gr-note">历史运行快照；状态由当前样本盈利率与区间判断。' + (missing ? missing + ' 个盘口无有效已结算样本，无法完整判断。' : '') + '</p></div></div><div class="gr-status-grid">' + summary + '</div><div class="gr-dashboard-grid">' + (cards || '<div class="gr-empty">暂无符合条件的策略库</div>') + '</div><section class="gr-surface"><details' + (c.filters.library || c.filters.market || c.filters.status ? ' open' : '') + '><summary>盘口运行明细</summary>' + table(['策略库 / 版本', '盘口', '币种', '有效用户', '有效结算回合', '有效押注', '总派奖', '实际RTP', '平台盈利率', '判断区间', '状态', '操作'], rows.map(function (r, i) { var cls = r.status === '异常告警' ? 'cl-status-danger' : r.status === '稳定运行' ? 'cl-status-success' : 'cl-status-warning'; return cells([h(libraryName(r.data.library) + ' / v1.1'), h(marketName(r.data.market)), h(r.data.currency), h(r.metrics.users), h(r.metrics.rounds), money(r.metrics.bet), money(r.metrics.payout), pct(r.metrics.rtp), pct(r.metrics.margin), '[' + r.low + '%, ' + r.high + '%)', '<span class="cl-status ' + cls + '">' + h(r.status) + '</span>', btn('厂商明细', 'overview-vendor', i) + ' ' + btn('游戏明细', 'overview-game', i) + ' ' + btn('回合查询', 'overview-rounds', i)]); })) + '</details><p class="gr-note">按盘口及币种独立判断：负盈利率为异常，区间外为关注，区间内为稳定；稳定仅代表未触发此样本阈值。点击库卡的盘口可联动明细，继续下钻厂商、游戏及回合。</p></section>';
    }
    function experimentSource(exp, f) { return eligible(filtered(Object.assign({}, f, { game: f.game || exp.game, status: '' }))).filter(function (r) { return r.actualType !== '原生流程' && r.time >= exp.start && (!exp.game || r.game === exp.game); }); }
    function cohortMetrics(rows) {
      var m = aggregate(rows);
      m.averageDuration = m.users ? m.duration / m.users / 60 : null;
      m.averageRounds = m.users ? m.rounds / m.users : null;
      m.withdrawRatio = m.deposits ? m.withdrawals / m.deposits * 100 : null;
      m.averageGgr = m.users ? m.profit / m.users / 100 : null;
      // Demo ledger records settled GGR; no fabricated net-profit number is inferred.
      return m;
    }
    function compareCell(a, b, percentage) {
      function fmt(value) { return value === null ? '—' : value.toFixed(2) + (percentage ? '%' : ''); }
      var diff = a === null || b === null ? null : b - a;
      var relative = a === null || b === null || a === 0 ? null : (b - a) / a * 100;
      return '<div class="gr-compare-values"><span>A ' + fmt(a) + '</span><span>B ' + fmt(b) + '</span></div><div class="gr-compare-delta">绝对差 ' + (diff === null ? '—' : (diff >= 0 ? '+' : '') + diff.toFixed(2) + (percentage ? ' 个百分点' : '')) + '<br>相对差 ' + (relative === null ? '—' : (relative >= 0 ? '+' : '') + relative.toFixed(2) + '%') + '</div>';
    }
    function experimentGroups(exp, f) {
      return group(experimentSource(exp, f), ['currency']).map(function (r) { return { currency: r.data.currency, source: r.source, a: cohortMetrics(r.source.filter(function (x) { return Number(x.user.slice(-1)) < 5; })), b: cohortMetrics(r.source.filter(function (x) { return Number(x.user.slice(-1)) >= 5; })) }; });
    }
    function renderExperiments(panel, c) {
      var defs = experiments.filter(function (e) { return (!c.filters.module || e.module === c.filters.module) && (!c.filters.status || e.status === c.filters.status); });
      var rows = []; defs.forEach(function (exp) { var groups = experimentGroups(exp, c.filters); if (!groups.length) { rows.push({ exp: exp, currency: c.filters.currency || '—', source: [], a: cohortMetrics([]), b: cohortMetrics([]) }); } else { groups.forEach(function (g) { g.exp = exp; rows.push(g); }); } }); c.rows = rows;
      var cards = rows.map(function (r, i) {
        var metricItems = [
          ['平均游戏时长(分钟/人)', compareCell(r.a.averageDuration, r.b.averageDuration)],
          ['平均游戏回合', compareCell(r.a.averageRounds, r.b.averageRounds)],
          ['实际RTP', compareCell(r.a.rtp, r.b.rtp, true)],
          ['提充比', compareCell(r.a.withdrawRatio, r.b.withdrawRatio, true)],
          ['人均GGR', compareCell(r.a.averageGgr, r.b.averageGgr)],
          ['人均净利润', '<span>未记录</span>']
        ];
        return '<article class="gr-dashboard-card"><div class="gr-card-head"><h3>' + h(r.exp.name) + '</h3><span class="cl-status ' + (r.exp.status === '进行中' ? 'cl-status-info' : 'cl-status-success') + '">' + h(r.exp.status) + '</span></div><div class="gr-card-counts"><span>上线 ' + h(r.exp.start) + '</span><span>币种 ' + h(r.currency) + '</span></div>' + table(['分组', '用户尾号', '人数', '回合'], [cells(['对照组 A', '0–4', h(r.a.users), h(r.a.rounds)], false), cells(['测试组 B', '5–9', h(r.b.users), h(r.b.rounds)], false)]) + '<div class="gr-dashboard-metrics">' + metricItems.map(function (item) { return '<div><h4>' + h(item[0]) + '</h4>' + item[1] + '</div>'; }).join('') + '</div><p class="gr-note">绝对差 B−A；相对差 (B−A)÷A；A为0时不计算。</p><div class="gr-shortcuts">' + btn('组内详情 →', 'experiment-detail', i) + '</div></article>';
      }).join('');
      panel.innerHTML = '<div class="gr-view-head"><h2>实验对比</h2>' + btn('返回策略配置', 'back-libraries', undefined, 'cl-btn') + '</div><div class="gr-shortcuts">' + btn('策略总览', 'open-overview', undefined, 'cl-btn') + '</div><section class="gr-surface">' + filterForm('experiments', c.filters) + '<div class="gr-card-counts"><span>全部 ' + defs.length + '</span><span>进行中 ' + defs.filter(function (e) { return e.status === '进行中'; }).length + '</span><span>已结束 ' + defs.filter(function (e) { return e.status === '已结束'; }).length + '</span></div></section><p class="gr-note">固定尾号分组不交叉。观察窗口为所选业务日期且不早于上线时间；仅有效已结算的自研/复刻回合计入。人均GGR使用平台盈亏；净利润缺失不作推算。演示数据不代表实验因果结论。</p><div class="gr-dashboard-grid">' + (cards || '<div class="gr-empty">暂无符合条件的实验</div>') + '</div>';
    }
    function experimentDetail(row, f) {
      var groups = ['A', 'B'].map(function (cohort) { var source = row.source.filter(function (r) { return (Number(r.user.slice(-1)) < 5 ? 'A' : 'B') === cohort; }); return { name: cohort, source: source, metrics: aggregate(source) }; });
      var html = '<p class="gr-note">' + h(row.exp.name) + '；' + h(row.currency) + '；固定用户尾号分组。组内用户和回合可追溯至同一历史数据源。</p>';
      groups.forEach(function (g) { html += '<h3>' + (g.name === 'A' ? '对照组 A（尾号0–4）' : '测试组 B（尾号5–9）') + '</h3>' + deets([['人数', g.metrics.users], ['回合', g.metrics.rounds], ['有效押注', money(g.metrics.bet)], ['总派奖', money(g.metrics.payout)], ['实际RTP', pct(g.metrics.rtp)], ['平台盈亏', money(g.metrics.profit)]]) + btn('查询' + g.name + '组回合', 'cohort-rounds', g.name, 'cl-btn'); });
      api.openDialog('实验组内详情', html, { wide: true, closeLabel: '关闭', onOpen: function (form) { Array.prototype.forEach.call(form.querySelectorAll('[data-r-action="cohort-rounds"]'), function (button) { button.onclick = function () { closeForDrill(); open('rounds', undefined, Object.assign({}, f, { dateFrom: f.dateFrom < row.exp.start.slice(0, 10) ? row.exp.start.slice(0, 10) : f.dateFrom, currency: row.currency, game: row.exp.game || f.game, cohort: button.dataset.rId, selfDeveloped: 'yes', settlement: 'settled', valid: 'yes', status: '' })); }; }); } });
    }
    function applyFilter(panel, c) {
      var form = panel.querySelector('[data-r-filter]');
      var next = Object.assign({}, c.filters);
      Array.prototype.forEach.call(form.querySelectorAll('[name]'), function (field) { next[field.name] = field.value.trim(); });
      var error = form.querySelector('[data-r-filter-error]');
      if (next.dateFrom && next.dateTo && next.dateFrom > next.dateTo) { error.textContent = '开始日期不能晚于结束日期'; return false; }
      if (next.market && next.currency) { var m = catalog.markets.filter(function (x) { return x.id === next.market; })[0]; if (m && m.currency !== next.currency) { error.textContent = '盘口与币种不匹配，请调整查询条件'; return false; } }
      c.filters = next; c.page = 1; return true;
    }
    function bind(panel, view, c) {
      panel.onsubmit = function (event) { if (!event.target.matches('[data-r-filter]')) { return; } event.preventDefault(); if (applyFilter(panel, c)) { render(view, panel); } };
      panel.onchange = function (event) { if (event.target.matches('[data-r-size]')) { c.size = Number(event.target.value); c.page = 1; render(view, panel); } };
      panel.onclick = function (event) {
        var button = event.target.closest('[data-r-action]'); if (!button || !panel.contains(button)) { return; }
        var action = button.dataset.rAction; var id = button.dataset.rId; var row = c.rows[Number(id)];
        if (action === 'reset') { c.filters = defaults(view); c.page = 1; render(view, panel); }
        else if (action === 'prev') { if (c.page > 1) { c.page -= 1; render(view, panel); } }
        else if (action === 'next') { if (c.page < Math.ceil(c.rows.length / c.size)) { c.page += 1; render(view, panel); } }
        else if (action === 'round-detail') { var round = ledger.filter(function (r) { return r.id === id; })[0]; if (round) { roundDetail(round); } }
        else if (action === 'audit-detail') { var audit = c.rows.filter(function (r) { return r.id === id; })[0]; if (audit) { auditDetail(audit); } }
        else if (action === 'drill-vendor') { open('reports', 'vendor', rowFilters(c.filters, row.data)); }
        else if (action === 'drill-game') { open('reports', 'game', rowFilters(c.filters, row.data)); }
        else if (action === 'report-rounds') { open('rounds', undefined, Object.assign(rowFilters(c.filters, row.data), { settlement: 'settled', valid: 'yes' })); }
        else if (action === 'daily-detail') { openDailyDetail(row, rowFilters(c.filters, row.data)); }
        else if (action === 'users') { showUsers(row, c.filters); }
        else if (action === 'overview-vendor') { open('reports', 'vendor', rowFilters(c.filters, row.data)); }
        else if (action === 'overview-game') { open('reports', 'game', rowFilters(c.filters, row.data)); }
        else if (action === 'overview-rounds') { open('rounds', undefined, rowFilters(c.filters, row.data)); }
        else if (action === 'overview-status') { c.filters = Object.assign({}, c.filters, { status: id }); render(view, panel); panel.querySelector('[data-r-action="overview-status"][aria-pressed="true"]')?.focus({ preventScroll: true }); }
        else if (action === 'overview-market') { c.filters = Object.assign({}, c.filters, { market: row.data.market, library: row.data.library }); render(view, panel); }
        else if (action === 'overview-library') { c.filters = Object.assign({}, c.filters, { market: '', library: id }); render(view, panel); }
        else if (action === 'experiment-detail') { experimentDetail(row, c.filters); }
        else if (action === 'open-daily') { open('reports', 'daily', c.filters); }
        else if (action === 'shortcut-report') { open('reports', id, c.filters); }
        else if (action === 'shortcut-rounds') { open('rounds', undefined, c.filters); }
        else if (action === 'shortcut-audit') { open('audit', undefined, c.filters); }
        else if (action === 'back-libraries') { api.showView('libraries'); }
        else if (action === 'open-experiments') { open('experiments', undefined, Object.assign({}, c.filters, { status: '', module: '' })); }
        else if (action === 'open-overview') { open('overview', undefined, Object.assign({}, c.filters, { status: '', module: '' })); }
      };
    }
    function render(view, panel) {
      if (!panel) { return; }
      var c = context(view);
      if (view === 'reports') { renderReports(panel, c); }
      else if (view === 'rounds') { renderRounds(panel, c); }
      else if (view === 'audit') { renderAudit(panel, c); }
      else if (view === 'overview') { renderOverview(panel, c); }
      else if (view === 'experiments') { renderExperiments(panel, c); }
      else { return; }
      bind(panel, view, c);
    }
    return { render: render, open: open };
  }
  window.gameRiskReports = { create: create };
}());
