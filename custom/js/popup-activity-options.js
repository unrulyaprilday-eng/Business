(function (window) {
  "use strict";

  // Stable references identify activities, rather than administration pages.
  var STATIC_ACTIVITIES = [
    { id: "recruit-draw", name: "拉新抽豪礼", type: "拼多多" },
    { id: "coupon-red-packet", name: "红包发发发", type: "优惠券赠送" },
    { id: "golden-egg", name: "快乐砸金蛋", type: "优惠券赠送" },
    { id: "lucky-wheel", name: "幸运转盘", type: "幸运转盘", jumpPosition: "activity.turntable" },
    { id: "first-recharge", name: "首充活动", type: "首充奖励" },
    { id: "checkin", name: "签到送好礼", type: "签到奖励", jumpPosition: "activity.dailySign" },
    { id: "relief-fund", name: "救济金", type: "救济金", jumpPosition: "activity.rescueFunds" },
    { id: "wager-rebate", name: "打码返水", type: "打码返水", jumpPosition: "rebate" },
    { id: "recruit-reward", name: "拉新送金", type: "拉新返金" },
    { id: "recharge-ranking", name: "充值排行榜", type: "充值排行榜" },
    { id: "game-ranking", name: "排行榜", type: "游戏排行榜", jumpPosition: "activity.rank" }
  ];
  // Legacy client positions are separate from the stable instance references.
  // The two newcomer gifts and the two monthly sign-in destinations are distinct.
  var LEGACY_ACTIVITIES = [
    { id: "welcome-bonus", name: "新客礼包", jumpPosition: "pay.first" },
    { id: "daily-recharge", name: "每日累充", jumpPosition: "activity.dailyRecharge" },
    { id: "carnival", name: "狂欢活动", jumpPosition: "activity.carnival" },
    { id: "independent", name: "独立日活动", jumpPosition: "activity.independent" },
    { id: "turntable", name: "转盘活动", jumpPosition: "activity.turntable" },
    { id: "month-sign-in-daily", name: "月每日签到", jumpPosition: "activity.monthSignInDaily" },
    { id: "month-sign-in-cumulative", name: "月累计签到", jumpPosition: "activity.monthSignInCumulative" },
    { id: "daily-sign", name: "每日签到", jumpPosition: "activity.dailySign" },
    { id: "seven-day", name: "七日福利", jumpPosition: "activity.sevenDay" },
    { id: "week-card", name: "周卡", jumpPosition: "activity.weekCard" },
    { id: "rescue-funds", name: "救援金", jumpPosition: "activity.rescueFunds" },
    { id: "official-award", name: "官网包奖励", jumpPosition: "official.award" },
    { id: "flash-rebate", name: "限时返利", jumpPosition: "activity.flashRebate" },
    { id: "special-gift", name: "特惠礼包", jumpPosition: "activity.specialGift" },
    { id: "rank", name: "排行榜", jumpPosition: "activity.rank" },
    { id: "red-packet-rain", name: "红包雨", jumpPosition: "activity.redPacketRain" },
    { id: "challenge", name: "挑战任务", jumpPosition: "activity.challenge" },
    { id: "new-user-gift-pack", name: "新人礼包", jumpPosition: "activity.newUserGiftPack" },
    { id: "free-purchase", name: "0 元购", jumpPosition: "activity.freePurchase", clickOnly: true }
  ];
  var SOURCES = [
    { key: "promoChallengeActivities", id: "challenge", type: "连续挑战", jumpPosition: "activity.challenge" },
    { key: "promoRedPacketActivities", id: "red-packet", type: "红包雨", jumpPosition: "activity.redPacketRain" },
    { key: "promoMonthlyCheckinActivities", id: "monthly-checkin", type: "月签到" },
    { key: "promoRechargeGiftActivities", id: "recharge-gift", defaults: [
      { id: "recharge-gift-demo", name: "每日累充", rewardMode: "amount" },
      { id: "deposit-bonus-demo", name: "笔笔送", rewardMode: "ratio" }
    ] },
    { key: "promoCouponTaskActivities", id: "coupon-task", type: "优惠券任务", limit: 1 },
    { key: "promoWeeklyCardActivities", id: "weekly-card", type: "周卡", jumpPosition: "activity.weekCard" },
    { key: "promoSpecialPackActivities", id: "special-pack", type: "特惠礼包", jumpPosition: "activity.specialGift" },
    { key: "promoBargainActivities", id: "bargain", type: "砍一刀" },
    { key: "promoLuckyWheelActivities", id: "lucky-wheel", type: "幸运转盘", jumpPosition: "activity.turntable" },
    { key: "promoRewardWheelActivities", id: "reward-wheel", type: "奖励转盘" },
    { key: "business.promo.flash-rebate.v2", legacyKey: "promoFlashRebateActivities", id: "flash-rebate", type: "打码赠金" }
  ];

  function readSource(source) {
    try {
      var raw = window.localStorage.getItem(source.key);
      if (raw === null && source.legacyKey) raw = window.localStorage.getItem(source.legacyKey);
      if (raw === null) return source.defaults || [];
      var records = JSON.parse(raw);
      return Array.isArray(records) ? (source.limit ? records.slice(0, source.limit) : records) : [];
    } catch (error) {
      // One inaccessible or corrupt source must not hide the other choices.
      return [];
    }
  }

  function monthlyPosition(record) {
    // The current editor saves dailyRewards AND milestones in one record.
    // Mixed configurations have no unambiguous single legacy destination.
    var daily = Array.isArray(record.dailyRewards) && record.dailyRewards.some(function (item) {
      return item && Number(item.day) >= 1 && Number(item.day) <= 31 && Number(item.reward) > 0;
    });
    var cumulative = Array.isArray(record.milestones) && record.milestones.some(function (item) {
      return item && Number(item.count) > 0 && Number(item.reward) > 0;
    });
    if (daily && !cumulative) return "activity.monthSignInDaily";
    if (cumulative && !daily) return "activity.monthSignInCumulative";
    return "";
  }

  function getAll(mode, retainedValues) {
    var options = [];
    var seen = Object.create(null);
    var seenTargets = Object.create(null);

    function append(sourceId, record, jumpPosition) {
      if (!record || typeof record !== "object" || typeof record.id !== "string" ||
          !record.id.trim() || typeof record.name !== "string" || !record.name.trim() ||
          record.enabled === false || record.visible === false ||
          (record.clickOnly && mode !== "click")) return;
      var encodedId;
      try { encodedId = encodeURIComponent(record.id); } catch (error) { return; }
      var value = "activity:" + sourceId + ":" + encodedId;
      if (seen[value]) return;
      var label = record.name.trim();
      var position = jumpPosition || record.jumpPosition;
      var targetKey = position ? JSON.stringify([label, position]) : "";
      // Only a built-in fallback can duplicate a named destination.
      // Two configured instances with the same name still have distinct IDs.
      if (sourceId === "legacy" && targetKey && seenTargets[targetKey] &&
          !(retainedValues && retainedValues.indexOf(value) !== -1)) return;
      seen[value] = true;
      if (targetKey) seenTargets[targetKey] = true;
      var option = { value: value, label: label };
      if (position) option.jumpPosition = position;
      options.push(option);
    }

    SOURCES.forEach(function (source) {
      readSource(source).forEach(function (record) {
        // Stored jumpPosition fields are not trusted as official mappings.
        var position = source.id === "monthly-checkin" && record ? monthlyPosition(record) : source.jumpPosition;
        if (source.id === "recharge-gift" && record && (record.rechargeRewardType == null ? record.rewardMode === "amount" : String(record.rechargeRewardType) === "1")) {
          position = "activity.dailyRecharge";
        }
        if (record && typeof record === "object") {
          append(source.id, { id: record.id, name: record.name, enabled: record.enabled, visible: record.visible }, position);
        }
      });
    });
    STATIC_ACTIVITIES.forEach(function (record) { append("static", record); });
    LEGACY_ACTIVITIES.forEach(function (record) { append("legacy", record); });
    return options;
  }

  window.PopupActivityOptions = { getAll: getAll };
}(window));
