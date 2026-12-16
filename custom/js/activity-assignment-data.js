(function () {
  'use strict';

  // 与子站点管理中的站点编号保持一致。
  const sites = [
    { id: '104', name: '测试003' }, { id: '103', name: '测试站点03' },
    { id: '102', name: '测试站点2' }, { id: '101', name: '测试站点' }
  ];
  const types = [
    ['P01', '首充奖励'], ['P02-0', '笔笔送（Deposit Bonus）'], ['P02-1', '每日累充（Daily Recharge）', true],
    ['P04', '救济金'], ['P05', '签到奖励', true], ['P06', '打码返水'], ['P07', '优惠券赠送', true],
    ['P09', '游戏排行榜'], ['P10', '充值排行榜'], ['P11', '老虎机'], ['P12', '连续挑战', true],
    ['P13', '月签到'], ['P14', '红包雨'], ['P15', '周卡'], ['P16', 'VIP 打码反水', false, '返水配置.html'],
    ['P17', '打码赠金', true], ['P18', '特惠礼包'], ['P19', '昨日亏损救济金', false, '救济金.html'],
    ['P20', '幸运转盘', true], ['P21', '奖励转盘'], ['P22', '七日福利', false, '七日福利.html'],
    ['P23', '砍一刀'], ['P24', '首充礼包'], ['P25', '新客礼包'], ['P30', '拼多多'],
    ['P40', '分享活动', true], ['P99', '自定义活动', true],
    // 没有业务编码的配置沿用页面标识，不占用 P 系列编码。
    ['recruit-reward', '拉新返金', true], ['invite-ranking', '邀请排行榜', true],
    ['coupon-task', '优惠券任务'], ['activity_global_config', '全局配置', true],
    ['redeem_code_manage', '兑换码管理'], ['piggy_bank_config', 'PIGGY BANK'],
    ['deposit_bank', '存款银行'], ['operation_task_center', '任务中心']
  ].map(([code, name, multiple = false, url]) => ({code, name, multiple, url}));
  // 独立页维护规则，分配页只记录站点和活动的关联。
  const assignable = types;
  const key = 'business.activity-assignment.v1';
  const sources = {
    P01: 'promoFirstRechargeActivities', P12: 'promoChallengeActivities', P13: 'promoMonthlyCheckinActivities',
    P14: 'promoRedPacketActivities', P15: 'promoWeeklyCardActivities', P17: 'business.promo.flash-rebate.v2',
    P18: 'promoSpecialPackActivities', P20: 'promoLuckyWheelActivities', P21: 'promoRewardWheelActivities',
    P23: 'promoBargainActivities', P25: 'promoNewUserGiftActivities',
    'coupon-task': 'promoCouponTaskActivities'
  };
  // 无动态来源的活动与优惠活动列表首屏保持一致。仅在未初始化时使用默认记录。
  const defaults = {
    P01: [['welcome-tiered-first-charge', 'Welcome Bonus']],
    'P02-0': [['deposit-bonus-demo', '笔笔送']],
    'P02-1': [['recharge-gift-demo', '每日累充']],
    P04: [['relief', '救济金']], P05: [['checkin', '签到送好礼']], P06: [['rebate', '打码返水']],
    P07: [['packets', '红包发发发'], ['eggs', '快乐砸金蛋']],
    P09: [['game-ranking', '排行榜']], P10: [['ranking', '充值排行榜']],
    'recruit-reward': [['recruit-reward', '拉新送金']], 'invite-ranking': [['invite-ranking', '邀请排行榜']],
    P23: [['free-cash-prototype', 'Free Cash']],
    P25: [['new-user-gift-cycle-reset', '新客礼包']], P30: [['referral', '拉新抽豪礼']]
  };

  function catalog(storage) {
    const result = {};
    for (const {code} of assignable) {
      result[code] = (defaults[code] || []).map(([id, name]) => ({id, name, enabled:true}));
    }
    function read(source) {
      const raw = storage.getItem(source);
      return raw === null ? null : JSON.parse(raw);
    }
    function load(code, records) {
      if (records === null) return;
      if (!Array.isArray(records)) throw new Error('活动列表异常');
      const seen = new Set();
      result[code] = records.map(record => {
        if (!record.id || seen.has(String(record.id))) throw new Error('活动编号异常');
        const id = String(record.id);
        seen.add(id);
        return { id, name: String(record.name || record.activityId || record.title || id), enabled: record.enabled !== false };
      });
    }
    for (const [code, source] of Object.entries(sources)) {
      let rows = read(source);
      if (code === 'coupon-task' && Array.isArray(rows)) rows = rows.slice(0,1);
      if (code === 'P17' && rows === null) rows = read('promoFlashRebateActivities');
      // 与活动列表一致，排除旧版连续挑战里已移至新客礼包的记录。
      if (code === 'P12' && Array.isArray(rows)) {
        rows = rows.filter(row => {
          const name = String(row.name || '').trim();
          return !['新客礼包', '新手奖励'].includes(name) &&
            !['newuserbonus', 'newusergift'].includes(name.toLowerCase().replace(/[^a-z0-9]/g, ''));
        });
      }
      if (code === 'P01' && Array.isArray(rows)) {
        load('P24', rows.filter(row => row.code === 'P24' || row.template === '首充礼包'));
        rows = rows.filter(row => row.code !== 'P24' && row.template !== '首充礼包');
        if (!rows.some(row => row.id === defaults.P01[0][0])) rows.push(result.P01[0]);
      }
      load(code, rows);
    }
    const gifts = read(window.RechargeActivityData.key);
    if (gifts !== null) {
      const ratio = window.RechargeActivityData.isBonus;
      // 匹配列表首次打开时的旧示例迁移，不改写活动源数据。
      const demo = gifts.find(row => row.id === 'recharge-gift-demo' && row.template === '累计充值送金' && !ratio(row));
      if (demo) {
        if (demo.name === '累计充值送金') demo.name = '每日累充';
        if (!gifts.some(row => row.id === 'deposit-bonus-demo' || ratio(row))) gifts.push(window.RechargeActivityData.demo());
      }
      load('P02-0', gifts.filter(ratio));
      load('P02-1', gifts.filter(row => !ratio(row)));
    }

    function standalone(code, id, name, url, enabled = true) {
      result[code].push({id, name, url, enabled});
    }
    const seven = read('business.seven-day-benefits.inline.v1');
    const globalConfig = read('business.activity-global-config.v1');
    const binding = globalConfig?.bindingEnabled ?? seven?.modules?.bindAccount?.enabled;
    const share = read('business.join-us-share.v1');
    standalone('activity_global_config','binding','绑定奖励','活动全局配置.html',binding);
    standalone('activity_global_config','update','更新奖励','活动全局配置.html',globalConfig?.updateEnabled ?? false);
    standalone('P22','seven-day','七日福利','七日福利.html',seven?.masterOn);
    standalone('P16','vip-rebate','VIP 打码反水','返水配置.html',read('business.rebate.settings.v1')?.enabled);
    standalone('P19','rescue','昨日亏损救济金','救济金.html');
    standalone('P20','vip-draw','VIP抽奖','幸运转盘配置.html');
    standalone('P40','join-us',String(share?.campaignName || 'Join us（India）'),'Joinus分享活动.html',share?.activityEnabled);
    standalone('redeem_code_manage','redeem','兑换码','兑换码管理.html');
    standalone('piggy_bank_config','piggy-bank','PiggyBank','PIGGY BANK配置.html');
    standalone('deposit_bank','deposit-bank','存款银行','存款银行.html',read('business-deposit-bank-config-v4')?.config?.enabled);
    standalone('operation_task_center','task-center','任务中心','任务中心.html');
    // 票券中心初始化后，同一条任务在优惠活动列表中展示，沿用它的 ID。
    if (storage.getItem(sources['coupon-task']) === null) {
      standalone('coupon-task','coupon-activity-demo-2026','多类别优惠券任务','票券中心.html?tab=tasks');
    }
    return result;
  }

  const examples = {
    104: {P01:['welcome-tiered-first-charge'], 'P02-1':['recharge-gift-demo'], P05:['checkin'], P06:['rebate'], P07:['packets','eggs'], P23:['free-cash-prototype']},
    103: {P04:['relief'], P05:['checkin'], P07:['eggs'], P10:['ranking'], P25:['new-user-gift-cycle-reset']},
    102: {P01:['welcome-tiered-first-charge'], 'P02-1':['recharge-gift-demo'], P30:['referral'], P40:['join-us']},
    101: {}
  };
  function snapshot(storage) {
    const activities = catalog(storage);
    const raw = storage.getItem(key);
    const saved = raw === null ? {bySite: examples, log: []} : JSON.parse(raw);
    if (!saved.bySite || !Array.isArray(saved.log)) throw new Error('分配记录异常');
    const bySite = {};
    for (const site of sites) {
      const row = saved.bySite[site.id];
      if (!row) throw new Error('站点缺失');
      bySite[site.id] = {};
      for (const {code, multiple} of assignable) {
        const ids = row[code] || [];
        if (!Array.isArray(ids) || (!multiple && ids.length > 1)) throw new Error('分配数据异常');
        bySite[site.id][code] = activities[code].filter(item => ids.includes(item.id)).map(item => item.id);
      }
    }
    return {activities, bySite, log:saved.log, raw};
  }

  function changes(state, targets, operations) {
    const result = [];
    for (const siteId of targets) {
      for (const {code, multiple} of assignable) {
        const operation = operations[code];
        if (!operation) continue;
        const {mode, ids} = operation;
        const before = state.bySite[siteId][code];
        const options = state.activities[code];
        if (ids.some(id => !options.some(item => item.id === id))) throw new Error('活动已变更，请重新选择。');
        if (mode === 'fill' && !multiple && before.length) continue;
        const selected = options.filter(item => {
          const had = before.includes(item.id);
          const has = ids.includes(item.id);
          if (mode === 'remove') return had && !has;
          if (mode === 'append' || mode === 'fill') return had || has;
          return has;
        }).map(item => item.id);
        if (!multiple && selected.length > 1) throw new Error('同一站点只能选择一条该类型活动。');
        if (selected.length === before.length && selected.every(id => before.includes(id))) continue;
        const names = list => options.filter(item => list.includes(item.id)).map(item => item.name);
        result.push({siteId, code, ids:selected, before:names(before), after:names(selected)});
      }
    }
    return result;
  }

  function save(storage, state, edits, kind, source = '') {
    if (storage.getItem(key) !== state.raw || JSON.stringify(catalog(storage)) !== JSON.stringify(state.activities)) {
      throw new Error('活动或分配已更新，请关闭弹窗后重新操作。');
    }
    const bySite = JSON.parse(JSON.stringify(state.bySite));
    for (const change of edits) bySite[change.siteId][change.code] = change.ids;
    const entry = {time:Date.now(), kind, source, edits:edits.map(({siteId, code, before, after}) => ({siteId, code, before, after}))};
    const log = [entry, ...state.log];
    const raw = JSON.stringify({bySite, log});
    storage.setItem(key, raw);
    return {...state, bySite, log, raw};
  }

  window.ActivityAssignments = {sites, types, assignable, snapshot, changes, save};
})();
