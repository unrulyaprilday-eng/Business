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
          record.enabled === false || record.visible === false || record.activityEnabled === false) return;
      // The current Special Offer editor deliberately removes name from saved records.
      var name = source.id === "special-pack" ? record.activityId || record.id : record.name;
      if (typeof name !== "string" || !name.trim()) return;
      var id;
      try { id = encodeURIComponent(record.id); } catch (error) { return; }
      // Stored jumpPosition is user data; only reuse established source mappings.
      append({ value: "activity:" + source.id + ":" + id, label: name, jumpPosition: source.jumpPosition });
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

  function day(value, next) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
    var parts = value.split("-").map(Number), date = new Date(parts[0], parts[1] - 1, parts[2]);
    if (date.getFullYear() !== parts[0] || date.getMonth() !== parts[1] - 1 || date.getDate() !== parts[2]) return NaN;
    return next ? new Date(parts[0], parts[1] - 1, parts[2] + 1).getTime() : date.getTime();
  }

  function bindingTime(value, end) {
    if (value === "") return end ? Infinity : -Infinity;
    if (typeof value !== "string") return NaN;
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return end ? day(value, true) - 1 : day(value, false);
    var match = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);
    if (!match || !Number.isFinite(day(match[1], false)) || Number(match[2]) > 23 || Number(match[3]) > 59 || Number(match[4] || 0) > 59) return NaN;
    return day(match[1], false) + Number(match[2]) * 3600000 + Number(match[3]) * 60000 + Number(match[4] || 0) * 1000;
  }

  function configuredRecord(activityId) {
    var match = /^activity:([^:]+):(.+)$/.exec(activityId);
    var source = match && SOURCES.find(function (item) { return item.id === match[1]; });
    if (!source) return null;
    try {
      var id = decodeURIComponent(match[2]), raw = window.localStorage.getItem(source.key);
      if (raw === null && source.legacyKey) raw = window.localStorage.getItem(source.legacyKey);
      var records = raw === null ? source.defaults || [] : JSON.parse(raw);
      if (!Array.isArray(records)) throw new Error();
      var matches = records.filter(function (record) { return record && record.id === id; });
      if (matches.length !== 1) throw new Error();
      return matches[0];
    } catch (error) { throw new Error("活动配置读取失败或实例已失效，请检查活动列表后重试。"); }
  }

  function points(activityId, start, end) {
    var from = day(start, false), until = day(end, true);
    if (!Number.isFinite(from) || !Number.isFinite(until) || from >= until) throw new Error("请选择有效的统计起止日期。");
    if (typeof activityId !== "string") throw new Error("请选择活动。");
    var record = configuredRecord(activityId), choices = options();
    if (!choices.some(function (option) { return option.value === activityId; })) throw new Error("该活动已停用、隐藏或不存在，请重新选择。");
    var output = [], ids = Object.create(null), names = Object.create(null);
    function add(id, name, group) {
      if (ids[id]) throw new Error("采集点标识重复，请检查来源配置。");
      // Separate popups may intentionally share a display name.
      if (names[name]) name += "（" + id + "）";
      if (names[name]) throw new Error("采集点名称重复，请检查来源配置。");
      ids[id] = true; names[name] = true;
      output.push({ id: id, name: name, group: group });
    }
    add("banner:" + activityId, "Banner", "entry");
    add("promotion:" + activityId, "活动中心", "entry");

    var home;
    try {
      var raw = window.localStorage.getItem("business.site-front.home-activity-shortcuts.v1");
      home = raw === null ? [] : JSON.parse(raw);
      var homeIds = Object.create(null);
      if (!Array.isArray(home) || home.some(function (item) {
        if (!item || typeof item.id !== "string" || !item.id || typeof item.visible !== "boolean" || homeIds[item.id]) return true;
        homeIds[item.id] = true; return false;
      })) throw new Error();
    } catch (error) { throw new Error("首页快捷图标配置读取失败，请检查配置后重试。"); }
    var mappings = [["welcome-bonus", "activity:legacy:welcome-bonus", "新客礼包"]];
    [["carnival", "activity.carnival", "嘉年华"], ["weekly-card", "activity.weekCard", "周卡"],
      ["check-in", "activity.dailySign", "每日签到"], ["rank", "activity.rank", "排行榜"],
      ["prize-wheel", "activity.turntable", "幸运转盘"]].forEach(function (shortcut) {
      var matches = choices.filter(function (option) { return option.jumpPosition === shortcut[1]; });
      if (matches.length === 1) mappings.push([shortcut[0], matches[0].value, shortcut[2]]);
    });
    mappings.forEach(function (mapping) {
      var saved = home.find(function (item) { return item.id === mapping[0]; });
      // The home editor restores omitted defaults, including an empty saved array.
      if (mapping[1] === activityId && (!saved || saved.visible)) add("home:" + mapping[0], "首页快捷 · " + mapping[2], "entry");
    });

    var bindings;
    try {
      if (!window.PopupTrackingSource || typeof window.PopupTrackingSource.listBindings !== "function") throw new Error();
      bindings = window.PopupTrackingSource.listBindings();
      if (!Array.isArray(bindings)) throw new Error();
    } catch (error) { throw new Error("弹窗活动关联读取失败，请检查弹窗配置后重试。"); }
    var related = [];
    bindings.forEach(function (binding) {
      if (!binding || binding.activityId !== activityId || binding.enabled !== true) return;
      if (typeof binding.popupId !== "string" || !binding.popupId || typeof binding.name !== "string" ||
          ["entry", "direct"].indexOf(binding.mode) === -1) throw new Error("弹窗活动关联无效，请检查弹窗配置。");
      var begin = bindingTime(binding.start, false), finish = bindingTime(binding.end, true);
      if (Number.isNaN(begin) || Number.isNaN(finish) || begin > finish) throw new Error("弹窗有效期无效，请检查弹窗配置。");
      if (begin < until && finish >= from) related.push(binding);
    });
    related.filter(function (binding) { return binding.mode === "entry"; }).forEach(function (binding) {
      add("popup:" + binding.popupId, "推广弹窗 · " + binding.name, "entry");
    });
    add("page:all", "活动页面", "page");
    related.forEach(function (binding) {
      if (binding.mode === "direct") add("page:source:direct:" + binding.popupId, "直接活动弹窗 · " + binding.name, "page");
      add("page:close:" + (binding.mode === "direct" ? "direct:" : "popup:") + binding.popupId,
        (binding.mode === "direct" ? "直接活动弹窗关闭 · " : "推广弹窗关闭 · ") + binding.name, "page");
    });
    add("page:close:activity", "页面关闭", "page");

    var type = kind(activityId), sourceId = activityId.split(":")[1];
    if (type === "payment") {
      add("page:button:recharge", "去充值或购买", "business");
      add("pay:page", "充值页面", "business");
      add("pay:submit", "支付发起与结果", "business");
      if (sourceId === "special-pack" && record && record.cycles && Object.keys(record.cycles).some(function (key) {
        return record.cycles[key] && record.cycles[key].oneClickEnabled === true;
      })) add("pay:combo", "一键购买", "business");
      if (sourceId === "weekly-card" || activityId === "activity:legacy:week-card") add("week:claim", "周卡每日领取", "business");
    } else if (type === "game") {
      add("page:button:game", "流水任务 Go", "business");
      if (!(record && record.binding && record.binding.mode === "single")) add("game:list", "游戏选择页", "business");
      add("game:enter", "游戏进入", "business");
    } else if (type === "wheel") {
      add("page:button:wheel", "开始抽奖", "business");
      if (sourceId === "reward-wheel") {
        add("wheel:claim", "领取抽奖次数", "business");
        add("wheel:task", "转盘任务", "business");
      }
    } else if (type === "bargain") {
      add("page:button:bargain", "使用砍刀", "business");
      add("bargain:claim", "领取砍刀", "business");
      add("bargain:invite", "邀请好友", "business");
    } else if (type === "share") {
      add("page:button:share", "选择分享渠道", "business");
      add("share:launch", "唤起分享应用", "business");
    } else if (type === "rain") {
      add("page:button:rain", "抢红包", "business");
      add("rain:session", "红包场次", "business");
    }
    return output;
  }

  window.ActivityTrackingCatalog = { options: options, kind: kind, points: points };
}(window));
