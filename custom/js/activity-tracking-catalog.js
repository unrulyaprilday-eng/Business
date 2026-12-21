(function (window) {
  "use strict";

  // Keep the same namespaces as PopupActivityOptions so existing bindings survive.
  // Defaults below are existing list/editor defaults, never persisted by this adapter.
  var SOURCES = [
    { key: "promoFirstRechargeActivities", id: "first-recharge", defaults: [
      { id: "welcome-tiered-first-charge", name: "Welcome Bonus" }
    ] },
    { key: "promoNewUserGiftActivities", id: "new-user-gift", defaults: [
      { id: "new-user-gift-cycle-reset", name: "新客礼包" }
    ] },
    { key: "promoSpecialPackActivities", id: "special-pack", jumpPosition: "activity.specialGift" },
    { key: "promoLuckyWheelActivities", id: "lucky-wheel", jumpPosition: "activity.turntable" },
    { key: "promoRewardWheelActivities", id: "reward-wheel" },
    { key: "promoBargainActivities", id: "bargain", defaults: [
      { id: "free-cash-prototype", name: "Free Cash" }
    ] },
    { key: "business.promo.flash-rebate.v2", legacyKey: "promoFlashRebateActivities", id: "flash-rebate" },
    { key: "promoWeeklyCardActivities", id: "weekly-card", jumpPosition: "activity.weekCard" },
    { key: "promoRedPacketActivities", id: "red-packet", jumpPosition: "activity.redPacketRain" }
  ];
  var SOURCE_KINDS = {
    "first-recharge": "payment", "new-user-gift": "payment",
    "special-pack": "payment", "weekly-card": "payment",
    "flash-rebate": "game", "lucky-wheel": "wheel", "reward-wheel": "wheel",
    bargain: "bargain", "join-us": "share", "red-packet": "rain"
  };
  var FIXED_KINDS = {
    "activity:legacy:welcome-bonus": "payment",
    "activity:legacy:new-user-gift-pack": "payment",
    "activity:legacy:special-gift": "payment",
    "activity:legacy:week-card": "payment",
    "activity:legacy:flash-rebate": "game",
    "activity:legacy:turntable": "wheel",
    "activity:legacy:red-packet-rain": "rain",
    "activity:static:first-recharge": "payment",
    "activity:static:lucky-wheel": "wheel"
  };

  function read(source) {
    try {
      var raw = window.localStorage.getItem(source.key);
      if (raw === null && source.legacyKey) raw = window.localStorage.getItem(source.legacyKey);
      if (raw === null) return source.defaults || [];
      var records = JSON.parse(raw);
      return Array.isArray(records) ? records : [];
    } catch (error) {
      // A corrupt or inaccessible source must not prevent reading other sources.
      return [];
    }
  }

  function joinUs() {
    try {
      var raw = window.localStorage.getItem("business.join-us-share.v1");
      var record = raw === null ? { schemaVersion: 1, campaignName: "Join us（India）", activityEnabled: true } : JSON.parse(raw);
      if (!record || Array.isArray(record) || typeof record !== "object" || record.schemaVersion !== 1) return [];
      // This editor stores one configuration, not an array of campaign instances.
      return [{ id: "default", name: record.campaignName, enabled: record.activityEnabled,
        visible: record.visible, activityEnabled: record.activityEnabled }];
    } catch (error) { return []; }
  }

  function kind(id) {
    if (typeof id !== "string") return "other";
    if (Object.prototype.hasOwnProperty.call(FIXED_KINDS, id)) return FIXED_KINDS[id];
    var match = /^activity:([^:]+):(.+)$/.exec(id);
    return match && Object.prototype.hasOwnProperty.call(SOURCE_KINDS, match[1]) ? SOURCE_KINDS[match[1]] : "other";
  }

  function options() {
    var output = [];
    var seen = Object.create(null);

    function append(option) {
      if (!option || typeof option.value !== "string" || !/^activity:[^:]+:.+$/.test(option.value) ||
          typeof option.label !== "string" || !option.label.trim() || seen[option.value]) return;
      var item = { value: option.value, label: option.label.trim() };
      if (typeof option.jumpPosition === "string" && option.jumpPosition) item.jumpPosition = option.jumpPosition;
      seen[item.value] = true;
      output.push(item);
    }

    function appendRecord(source, record) {
      if (!record || typeof record !== "object" || Array.isArray(record) ||
          typeof record.id !== "string" || !record.id.trim() ||
          typeof record.name !== "string" || !record.name.trim() ||
          record.enabled === false || record.visible === false || record.activityEnabled === false) return;
      var id;
      try { id = encodeURIComponent(record.id); } catch (error) { return; }
      // Stored jumpPosition is user data; only reuse established source mappings.
      append({ value: "activity:" + source.id + ":" + id, label: record.name, jumpPosition: source.jumpPosition });
    }

    try {
      var existing = window.PopupActivityOptions && window.PopupActivityOptions.getAll("click");
      if (Array.isArray(existing)) existing.forEach(append);
    } catch (error) {
      // Supplemental sources remain available if the older adapter is unavailable.
    }
    SOURCES.forEach(function (source) {
      read(source).forEach(function (record) { appendRecord(source, record); });
    });
    joinUs().forEach(function (record) { appendRecord({ id: "join-us" }, record); });
    return output;
  }

  window.ActivityTrackingCatalog = { options: options, kind: kind };
}(window));
