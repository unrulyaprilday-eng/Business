(function (window) {
  "use strict";

  var STORAGE_KEY = "popupManagementRecordsV1";
  var DEFAULT_POPUPS = [
    { id: "202610001", name: "新人首登礼包", refs: "2个方案", planRefs: "新人首充转化 v6、注册未首充自动培育 v2", todayExposure: 8642, todayClicks: 1286, sortOrder: 1, imageTheme: "light", platform: "APP", trigger: "register_success", jumpType: "外链", jumpLink: "https://gift.example.com", language: "语言1", status: "开启", startTime: "2026-06-30 00:00:00", endTime: "2026-07-30 23:59:59", createdTime: "2026-06-28 10:21:16" },
    { id: "202610004", name: "每日首登签到提醒", todayExposure: 0, todayClicks: 0, sortOrder: 2, imageTheme: "purple", platform: "H5", trigger: "daily_first_login", jumpType: "内链", jumpLink: "签到中心", language: "语言2", status: "开启", startTime: "2026-06-29 00:00:00", endTime: "2026-09-30 23:59:59", createdTime: "2026-06-24 09:16:31" },
    { id: "202610002", name: "余额补贴提示", todayExposure: 0, todayClicks: 0, sortOrder: 3, imageTheme: "purple", platform: "H5", trigger: "low_balance", jumpType: "内链", jumpLink: "充值中心", language: "语言1", status: "开启", startTime: "2026-06-30 00:00:00", endTime: "2026-08-31 23:59:59", createdTime: "2026-06-27 16:35:22" },
    { id: "202610003", name: "回厅再冲礼包", todayExposure: 0, todayClicks: 0, sortOrder: 4, imageTheme: "light", platform: "APP,H5", trigger: "lobby_return", jumpType: "内链", jumpLink: "充值中心", language: "语言1", status: "关闭", startTime: "2026-06-26 12:00:00", endTime: "2026-12-31 23:59:59", createdTime: "2026-06-25 14:08:53" },
    { id: "welcome-promo", name: "Welcome Bonus 推广图弹窗", todayExposure: 0, todayClicks: 0, sortOrder: 5, imageTheme: "light", platform: "APP", trigger: "login_success", contentMode: "配置弹窗", imageBlocks: [{ jumpType: "活动", target: "activity:legacy:welcome-bonus", jumpPosition: "pay.first" }], jumpType: "活动", jumpLink: "activity:legacy:welcome-bonus", jumpPosition: "pay.first", language: "语言1", status: "开启", startTime: "2026-01-01 00:00:00", endTime: "2099-12-31 23:59:59", createdTime: "2026-11-30 10:00:00" },
    { id: "welcome-direct", name: "Welcome Bonus 直接活动弹窗", todayExposure: 0, todayClicks: 0, sortOrder: 6, imageTheme: "purple", platform: "APP", trigger: "login_success", contentMode: "功能弹窗", functionSource: "活动", imageBlocks: [], jumpType: "活动", jumpLink: "activity:legacy:welcome-bonus", jumpPosition: "pay.first", language: "语言1", status: "开启", startTime: "2026-01-01 00:00:00", endTime: "2099-12-31 23:59:59", createdTime: "2026-11-30 10:00:00" }
  ];

  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function validate(records) {
    var seen = Object.create(null);
    if (!Array.isArray(records)) throw new Error("弹窗配置存储格式错误，未覆盖原数据。");
    records.forEach(function (item) {
      if (!item || typeof item !== "object" || typeof item.id !== "string" || !item.id.trim() || seen[item.id] ||
          typeof item.name !== "string" || typeof item.platform !== "string" ||
          ["开启", "关闭"].indexOf(item.status) === -1 || typeof item.startTime !== "string" || typeof item.endTime !== "string" ||
          (item.imageBlocks !== undefined && (!Array.isArray(item.imageBlocks) || item.imageBlocks.some(function (block) { return !block || typeof block !== "object"; })))) {
        throw new Error("弹窗配置存储内容损坏，未覆盖原数据。");
      }
      seen[item.id] = true;
    });
    return records;
  }
  function list() {
    var raw;
    try { raw = window.localStorage.getItem(STORAGE_KEY); }
    catch (error) { throw new Error("无法读取本地弹窗配置，请检查浏览器存储权限。"); }
    if (raw === null) return clone(DEFAULT_POPUPS);
    var records;
    try { records = JSON.parse(raw); }
    catch (error) { throw new Error("弹窗配置存储内容损坏，未覆盖原数据。"); }
    return clone(validate(records));
  }
  function write(records) {
    validate(records);
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records)); }
    catch (error) { throw new Error("弹窗配置保存失败，请检查浏览器存储权限或空间后重试。"); }
    return clone(records);
  }
  function upsert(item, requireExisting) {
    var records = list();
    var index = records.map(function (record) { return record.id; }).indexOf(item.id);
    if (requireExisting && index === -1) throw new Error("该弹窗已被其他窗口删除，请刷新列表。");
    if (index === -1) records.unshift(clone(item));
    else records[index] = clone(item);
    return write(records);
  }
  function remove(id) {
    return write(list().filter(function (record) { return record.id !== id; }));
  }
  function setStatus(id, status) {
    var records = list();
    var item = records.filter(function (record) { return record.id === id; })[0];
    if (!item) throw new Error("该弹窗已被其他窗口删除，请刷新列表。");
    item.status = status;
    return write(records);
  }
  function listBindings() {
    var bindings = [];
    var seen = Object.create(null);
    function append(popup, activityId, mode) {
      if (typeof activityId !== "string" || !/^activity:[^:]+:.+$/.test(activityId)) return;
      var key = JSON.stringify([popup.id, activityId, mode]);
      if (seen[key]) return;
      seen[key] = true;
      bindings.push({ popupId: popup.id, name: popup.name, activityId: activityId, mode: mode, enabled: popup.status === "开启", start: popup.startTime, end: popup.endTime });
    }
    list().forEach(function (popup) {
      if (String(popup.platform).split(",").indexOf("APP") === -1) return;
      if (popup.contentMode === "活动" || (popup.contentMode === "功能弹窗" && popup.functionSource === "活动")) {
        append(popup, popup.jumpLink, "direct");
      } else if (!popup.contentMode || popup.contentMode === "配置弹窗") {
        var blocks = popup.imageBlocks || [];
        if (!blocks.length && popup.jumpType === "活动") append(popup, popup.jumpLink, "entry");
        blocks.forEach(function (block) {
          if (block.jumpType === "活动") append(popup, block.target, "entry");
        });
      }
    });
    return bindings;
  }

  window.PopupTrackingSource = { storageKey: STORAGE_KEY, list: list, listBindings: listBindings, upsert: upsert, remove: remove, setStatus: setStatus };
}(window));
