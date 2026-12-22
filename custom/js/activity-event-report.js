(function (window) {
  'use strict';
  const dash = '—';
  const columns = ['采集点', '展示次数', '点击次数', 'CTR', '展示人数', '点击人数', '用户CTR', '转化结果'];
  const number = n => Number.isFinite(n) ? n.toLocaleString('zh-CN') : dash;
  const rate = (n, d) => Number.isFinite(n) && d > 0 ? (100 * n / d).toFixed(2) + '%' : dash;
  const rules = {
    payment: '仅计算本活动绑定档位的成功订单，普通充值、赠金不计。支付成功不等同于首次充值。',
    game: '参游率＝点击 Go 后进入指定游戏的人数 ÷ 点击 Go 的人数。首次产生有效流水才算参与活动。',
    wheel: '实际成功完成抽奖才算参与，领取次数、中奖和奖励到账分别统计。',
    bargain: '首次主动有效用刀才算参与，登录自动建档和系统初始赠刀不计。',
    share: '渠道唤起不代表分享成功，只计算可确认的有效分享。',
    rain: '按有效领取记录统计，重复回调只计一次。'
  };
  function rule(activity) {
    const type = window.ActivityTrackingCatalog.kind(activity);
    if (/^activity:(weekly-card:|legacy:week-card$)/.test(activity)) return '周卡支付成功、开通和每日领奖分别统计。参与按成功购买账号去重。';
    if (/^activity:(special-pack:|legacy:special-gift$)/.test(activity)) return '单档和一键购买分别归因。组合购买按实际有效订单去重，发奖条目不计为多笔支付。';
    return rules[type] || '按活动规则确认有效参与，奖励按实际到账账号去重。';
  }
  function definition(point) {
    const id = point.id;
    if (id.startsWith('banner:')) return '只计实际可见的轮播图和点击该图的跳转。未轮播到的图片不计展示。';
    if (id.startsWith('promotion:')) return '具体活动卡进入可视区域才记展示。打开活动中心不代表所有活动卡已展示。';
    if (id.startsWith('popup:')) return '推广图实际展示及其跳转按钮点击。关闭、暂不参加、自动跳转和直接打开活动页均不计点击。';
    if (id.startsWith('page:close:')) return '关闭次数和人数按实际点击关闭控件计算。关闭率以控件可见次数为分母，不混入推广点击。';
    if (id.startsWith('page:source:direct:')) return '直接展示完整活动页，已包含在活动页面展示内，不补记推广入口展示或点击。';
    if (id.startsWith('page:source:')) return '只计算由指定来源成功打开的活动页面，属于页面总展示的一部分。';
    if (point.group === 'entry') return '入口实际可见时记展示，点击跳转时记点击，目标内容成功显示后才计到达。';
    const descriptions = {
      'page:all': '活动内容成功显示才记展示。已含入口到达和直接弹出的活动页；只加载、跳过或打开失败不计。点击统计页内有效操作，不含关闭。',
      'page:button:recharge': '去充值或购买按钮的展示和点击。到达须匹配同一次点击并成功打开充值页。',
      'pay:page': '从活动进入并成功显示充值页，不包含其他来源充值。页面展示不等于提交支付。',
      'pay:submit': '支付点击按确认动作计。支付成功率＝成功订单数 ÷ 同批有效发起订单数。按订单去重，重复点击不增加订单数，迟到结果归回原批次。',
      'pay:combo': '只统计一键购买入口和由此发起的组合订单，单独购买不计。',
      'week:claim': '只计每日领取操作及实际到账，区别于购买和开通。',
      'page:button:game': '按当前活动的任务行归因 Go 按钮展示与点击，后续进入须匹配指定游戏。',
      'game:list': '多游戏模式下非空选择列表成功显示。单游戏直达、空列表、加载失败不计。',
      'game:enter': '只计点击 Go 后成功进入指定游戏的账号，进入游戏不代表产生有效流水。',
      'wheel:claim': '领取抽奖次数和使用抽奖次数是不同操作。',
      'wheel:task': '统计转盘任务操作和实际完成情况，不按此计算抽奖成功。',
      'bargain:claim': '手动领取砍刀，不含自动赠送。',
      'bargain:invite': '记录邀请操作，助力成功以实际有效助力为准。',
      'share:launch': '统计成功唤起的渠道，不能据此推算分享成功数。',
      'rain:session': '按活动场次统计实际展示，领取结果按有效记录统计。'
    };
    return descriptions[id] || '只计该操作入口实际可见和主动点击，业务结果按成功记录统计。';
  }

  // Immutable examples for separate collection periods. Ranges represent overlapping account IDs.
  function users(first, count) {
    return Array.from({ length: count }, (_, i) => first + i);
  }
  function entry(id, name, first, reach, clicked, landed, bounced) {
    return { id, name, group: 'entry', views: 2 * reach, clicks: 2 * clicked,
      audience: users(first, reach), visitors: users(first, clicked), reached: users(first, landed),
      arrivals: 2 * landed, bounced };
  }
  function point(id, name, views, viewers, clicks, clickers, result, detail) {
    const page = id === 'page:all' || id.startsWith('page:source:') || id.startsWith('page:close:');
    return { id, name, group: page ? 'page' : 'business', views, viewers, clicks, clickers, result, detail };
  }
  function close(id, name, views, viewers, total, accounts) {
    return point('page:close:' + id, name, views, viewers, null, null,
      '关闭 ' + total + ' 次 / ' + accounts + ' 人 · ' + rate(total, views));
  }
  function example(id, activity, name, points, review, prior = false) {
    const start = prior ? '2026-11-09' : '2026-11-16';
    const createdAt = window.ActivityTrackingHistory.midnight(start);
    return { id: 'demo-' + id, activity, name, demo: true, start, end: prior ? '2026-11-15' : '2026-11-22',
      createdAt, collectionStart: createdAt, points, review, logs: [{ action: '创建任务', at: createdAt }] };
  }
  const welcome = 'activity:legacy:welcome-bonus';
  const flash = 'activity:legacy:flash-rebate';
  const wheel = 'activity:static:lucky-wheel';
  const bargain = 'activity:bargain:free-cash-prototype';
  const samples = [
    example('welcome', welcome, '新客礼包', [
      entry('banner:' + welcome, 'Banner', 1301, 400, 150, 120, 24),
      entry('promotion:' + welcome, '活动中心', 901, 500, 100, 80, 16),
      entry('popup:welcome-promo', '推广弹窗 · 新客礼包', 81, 1000, 220, 180, 34),
      entry('home:welcome-bonus', '首页快捷 · 新客礼包', 1, 800, 120, 96, 0),
      point('page:all', '活动页面', 1272, 620, 240, 110, '入口到达 952 次 · 直弹 320 次', '入口到达 460 人，直接弹出 160 人。'),
      Object.assign(point('page:source:direct:welcome-direct', '直接活动弹窗 · 新客礼包', 320, 160, null, null, '已计入活动页面展示'), { direct: users(261, 160) }),
      close('popup:welcome-promo', '推广弹窗关闭', 2000, 1000, 54, 54),
      close('direct:welcome-direct', '直接活动弹窗关闭', 320, 160, 42, 21),
      close('activity', '页面关闭', 952, 460, 41, 41),
      point('page:button:recharge', '去充值', 632, 300, 200, 90, '到达充值页 150 次 · ' + rate(150, 200)),
      point('pay:page', '充值页面', 150, 75, null, null, '发起支付 70 人'),
      point('pay:submit', '支付发起与结果', null, null, 146, 70, '支付成功率 ' + rate(114, 132) + '（114 / 132）',
        '有效发起 132 单，成功 114 单，失败 12 单，待确认 6 单。支付成功 57 人。')
    ], { joined: 57, rewarded: 55 }),
    example('flash', flash, '打码赠金（Flash Rebate）', [
      entry('promotion:' + flash, '活动中心', 1, 480, 180, 160),
      point('page:all', '活动页面', 320, 160, 240, 120, '入口到达 320 次'),
      point('page:button:game', '流水任务 Go', 320, 160, 240, 120, '点击后进入游戏 95 人'),
      point('game:list', '游戏选择页', 220, 110, null, null, '成功展示 110 人'),
      point('game:enter', '游戏进入', null, null, null, null, '参游率 ' + rate(95, 120) + '（95 / 120）', '实际产生有效流水 79 人。')
    ], { joined: 79, rewarded: 47 }),
    example('wheel', wheel, '幸运转盘', [
      entry('promotion:' + wheel, '活动中心', 1, 350, 170, 146),
      point('page:all', '活动页面', 292, 146, 206, 103, '入口到达 292 次'),
      point('page:button:wheel', '开始抽奖', 292, 146, 206, 103, '完成抽奖 98 人 · 到账 95 人')
    ], { joined: 98, rewarded: 95 }),
    example('bargain', bargain, '砍一刀（Free Cash）', [
      entry('promotion:' + bargain, '活动中心', 1, 260, 122, 110),
      point('page:all', '活动页面', 220, 110, 178, 89, '入口到达 220 次'),
      point('page:button:bargain', '使用砍刀', 220, 110, 178, 89, '主动有效用刀 84 人 · 到账 52 人')
    ], { joined: 84, rewarded: 52 }),
    example('welcome-prior', welcome, '新客礼包', [
      entry('home:welcome-bonus', '首页快捷 · 新客礼包', 1, 100, 18, 15)
    ], null, true)
  ];

  function metrics(views, clicks, viewers, clickers) {
    return [number(views), number(clicks), rate(clicks, views), number(viewers), number(clickers), rate(clickers, viewers)];
  }
  function summary(task) {
    const entries = task.points.filter(p => p.group === 'entry');
    if (!entries.length || entries.some(p => !p.audience || !p.visitors)) return metrics();
    const total = name => entries.reduce((sum, p) => sum + p[name], 0);
    const union = name => new Set(entries.flatMap(p => p[name])).size;
    return metrics(total('views'), total('clicks'), union('audience'), union('visitors'));
  }
  function values(p) {
    const result = p.reached ? '到达 ' + number(p.arrivals) + ' 次 · ' + rate(p.arrivals, p.clicks) : p.result;
    return [p.name, ...metrics(p.views, p.clicks, p.audience?.length ?? p.viewers, p.visitors?.length ?? p.clickers), result || dash];
  }
  function review(task) {
    const ctr = summary(task)[2];
    const items = ctr === dash ? [] : [['入口 CTR', ctr]];
    if (task.review) {
      // Direct displays overlap entry audiences; page arrivals are a subset, never an additional source.
      const audience = new Set(task.points.flatMap(p => p.audience || p.direct || []));
      const { joined, rewarded } = task.review;
      items.push(['有效参与', number(joined) + ' 人'], ['活动参与率', rate(joined, audience.size)], ['奖励到账', number(rewarded) + ' 人']);
    }
    return items;
  }

  window.ActivityEventReport = { columns, samples, definition, rule, rate, number, summary, review, values };
}(window));
