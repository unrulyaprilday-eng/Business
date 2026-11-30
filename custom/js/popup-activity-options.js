(function (window) {
  "use strict";

  // Stable references identify activities, rather than administration pages.
  var STATIC_ACTIVITIES = [
    { id: "recruit-draw", name: "拉新抽豪礼", type: "拼多多" },
    { id: "coupon-red-packet", name: "红包发发发", type: "优惠券赠送" },
    { id: "golden-egg", name: "快乐砸金蛋", type: "优惠券赠送" },
    { id: "lucky-wheel", name: "幸运转盘", type: "幸运转盘" },
    { id: "first-recharge", name: "首充活动", type: "首充奖励" },
    { id: "checkin", name: "签到送好礼", type: "签到奖励" },
    { id: "relief-fund", name: "救济金", type: "救济金" },
    { id: "wager-rebate", name: "打码返水", type: "打码返水" },
    { id: "recruit-reward", name: "拉新送金", type: "拉新返金" },
    { id: "recharge-ranking", name: "充值排行榜", type: "充值排行榜" },
    { id: "game-ranking", name: "排行榜", type: "游戏排行榜" }
  ];
  var SOURCES = [
    { key: "promoChallengeActivities", id: "challenge", type: "连续挑战" },
    { key: "promoRedPacketActivities", id: "red-packet", type: "红包雨" },
    { key: "promoMonthlyCheckinActivities", id: "monthly-checkin", type: "月签到" },
    { key: "promoRechargeGiftActivities", id: "recharge-gift", type: "充值送金", defaults: [
      { id: "recharge-gift-demo", name: "充值送金" }
    ] },
    { key: "promoCouponTaskActivities", id: "coupon-task", type: "优惠券任务", limit: 1 },
    { key: "promoWeeklyCardActivities", id: "weekly-card", type: "周卡" },
    { key: "promoSpecialPackActivities", id: "special-pack", type: "特惠礼包" },
    { key: "promoBargainActivities", id: "bargain", type: "砍一刀" },
    { key: "promoLuckyWheelActivities", id: "lucky-wheel", type: "幸运转盘" },
    { key: "promoRewardWheelActivities", id: "reward-wheel", type: "奖励转盘" },
    { key: "promoFlashRebateActivities", id: "flash-rebate", type: "打码赠金" }
  ];

  function readSource(source) {
    try {
      var raw = window.localStorage.getItem(source.key);
      if (raw === null) return source.defaults || [];
      var records = JSON.parse(raw);
      return Array.isArray(records) ? (source.limit ? records.slice(0, source.limit) : records) : [];
    } catch (error) {
      // One inaccessible or corrupt source must not hide the other choices.
      return [];
    }
  }

  function getAll() {
    var options = [];
    var seen = Object.create(null);

    function append(sourceId, record) {
      if (!record || typeof record !== "object" || typeof record.id !== "string" ||
          !record.id.trim() || typeof record.name !== "string" || !record.name.trim() ||
          record.enabled === false || record.visible === false) return;
      var encodedId;
      try { encodedId = encodeURIComponent(record.id); } catch (error) { return; }
      var value = "activity:" + sourceId + ":" + encodedId;
      if (seen[value]) return;
      seen[value] = true;
      options.push({ value: value, label: record.name.trim() });
    }

    STATIC_ACTIVITIES.forEach(function (record) { append("static", record); });
    SOURCES.forEach(function (source) {
      readSource(source).forEach(function (record) { append(source.id, record); });
    });
    return options;
  }

  window.PopupActivityOptions = { getAll: getAll };
}(window));
