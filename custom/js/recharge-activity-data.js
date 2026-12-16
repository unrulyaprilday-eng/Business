(function (window) {
  'use strict';
  var key = 'promoRechargeGiftActivities';
  // Match the payment groups in 会员充值配置.
  var methods = [
    { id: 'cashapp', name: 'Cashapp' },
    { id: 'paypal', name: 'PayPal' },
    { id: 'trc20', name: 'TRC20' },
    { id: 'erc20', name: 'ERC20' }
  ];
  var levels = Array.from({ length: 11 }, function (_, i) { return i; });
  function isBonus(record) {
    if (record.rechargeRewardType != null) { return String(record.rechargeRewardType) === '0'; }
    return record.rewardMode === 'ratio' || record.template === '笔笔送' ||
      (!record.rewardMode && Array.isArray(record.tiers) && record.tiers.length > 0);
  }
  function editTemplate(query) {
    if (query.has('depositBonusId') || query.get('template') === '笔笔送') { return '笔笔送'; }
    var id = query.get('rechargeGiftId');
    if (id) {
      try {
        var match = JSON.parse(window.localStorage.getItem(key) || '[]').find(function (row) { return row.id === id; });
        if (match && isBonus(match)) { return '笔笔送'; }
      } catch (error) { /* The form reports inaccessible storage. */ }
    }
    return '每日累充';
  }
  function demo() {
    return {
      id: 'deposit-bonus-demo', template: '笔笔送', name: '笔笔送', title: '每笔充值享赠金',
      rewardMode: 'ratio', rechargeRewardType: 0, depositMode: 'single', longTerm: true, startTime: '2026-04-01T00:00',
      endTime: '', enabled: true, visible: true, sort: '2', claimMode: 'immediate',
      intro: '每笔充值均可按比例获得赠金。', description: '根据本次充值方式、VIP 等级和单笔充值金额匹配相应比例，赠金最高为本档上限。',
      paymentRules: methods.map(function (method, i) {
        return { id: method.id, enabled: i !== 3, groups: [
          { levels: levels.slice(0, 5), tiers: [
            { amount: 100, percent: 2 + i, giftCap: 20, wagerMultiple: '1' },
            { amount: 500, percent: 4 + i, giftCap: 80, wagerMultiple: '2' }
          ] },
          { levels: levels.slice(5), tiers: [
            { amount: 100, percent: 5 + i, giftCap: 100, wagerMultiple: '2' }
          ] }
        ] };
      })
    };
  }
  window.RechargeActivityData = { key: key, methods: methods, levels: levels, isBonus: isBonus, editTemplate: editTemplate, demo: demo };
})(window);
