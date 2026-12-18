(function () {
  "use strict";

  var STORAGE_KEY = "promoLuckyWheelActivities";
  var LIST_URL = "优惠活动列表.html";
  var WHEEL_SLOT_COUNT = 12;
  var editId = new URLSearchParams(window.location.search).get("luckyWheelId");
  var gameTypes = [
    ["slots", "电子（老虎机）"], ["casual", "休闲（小游戏）"], ["sports", "体育"],
    ["blockchain", "区块链"], ["poker", "棋牌"], ["fish", "捕鱼"], ["live", "视讯"], ["lottery", "彩票"]
  ];
  // 与子游戏列表使用相同的 ID、厂商和供应商，启停状态读取其本地配置。
  var games = [
    { id: "slot-yellowbat::tigerboom", name: "Tiger Boom", type: "slots", supplier: "GX-INR", vendor: "GXgame" },
    { id: "60096", name: "Crash Touchdown", type: "blockchain", supplier: "GB-USD", vendor: "JL" },
    { id: "wg_3025", name: "Black Myth: Wukong", type: "slots", supplier: "HG-USD", vendor: "WG" },
    { id: "wg_3032", name: "Mahjong Ways 2", type: "slots", supplier: "HG-USD", vendor: "WG" },
    { id: "wg_3031", name: "Fortune Tiger", type: "slots", supplier: "HG-USD", vendor: "WG" },
    { id: "wg_3029", name: "Mahjong Ways", type: "slots", supplier: "HG-USD", vendor: "WG" },
    { id: "wg_3028", name: "Dragon's Treasure2", type: "slots", supplier: "HG-USD", vendor: "WG" }
  ];
  var pickerDefinitions = {
    channels: { title: "选择渠道", summary: "dcChannelsSummary", placeholder: "请选择渠道" },
    tags: { title: "选择用户标签", summary: "dcTagsSummary", placeholder: "请选择用户标签" },
    wagerGames: { title: "选择打码适用游戏类型", summary: "dcWagerGamesSummary", placeholder: "请选择游戏类型" },
    additionalGames: { title: "选择附加打码游戏", summary: "dcAdditionalGamesSummary", placeholder: "请选择游戏", list: "dcAddedList", opposite: "excludedGames", conflict: "已排除" },
    excludedGames: { title: "选择排除打码游戏", summary: "dcExcludedGamesSummary", placeholder: "请选择游戏", list: "dcExcludedList", opposite: "additionalGames", conflict: "已附加" }
  };
  var selections = { channels: [], tags: [], wagerGames: [], additionalGames: [], excludedGames: [] };
  var pickerTrigger;
  var loadError = "";
  var imageData = { en: "", pt: "", es: "" };
  var pickerType = "";
  var pickerDraft = [];
  var lastSaved = null;

  function readRecords() {
    var records = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "[]");
    if (!Array.isArray(records)) { throw new Error("活动数据格式异常"); }
    return records;
  }

  function makeId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") { return window.crypto.randomUUID(); }
    return "lucky-wheel-" + Date.now() + "-" + Math.random().toString(36).slice(2, 9);
  }

  function byId(id) { return document.getElementById(id); }
  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function checkedRadio(name) {
    var selected = document.querySelector('input[name="' + name + '"]:checked');
    return selected ? selected.value : "";
  }
  function setRadio(name, value) {
    var selected = Array.prototype.find.call(document.querySelectorAll('input[name="' + name + '"]'), function (input) { return input.value === String(value); });
    if (selected) { selected.checked = true; }
  }
  function getChannels() {
    try {
      var config = JSON.parse(window.localStorage.getItem("business.channel-management.v1") || "null");
      if (!config) {
        // 渠道管理首次打开前，沿用该页默认启用的渠道。
        return [["CH1001", "Facebook 印度主渠道（AAAA）"], ["CH1002", "TikTok 短视频渠道（CCCC）"],
          ["CH1003", "Google 品牌搜索（DDDD）"], ["CH1004", "PWA 自然推广（PWA01）"], ["CH1005", "Facebook 游戏试玩（APK01）"]];
      }
      return config.channels.filter(function (item) {
        return item && item.id != null && item.name && item.status !== "disabled";
      }).map(function (item) { return [String(item.id), item.name + (item.code ? "（" + item.code + "）" : "")]; });
    } catch (error) { return []; }
  }
  function getTags() {
    try {
      var store = window.MemberTagStore;
      var tags = store && typeof store.getTags === "function" ? store.getTags() : [];
      return Array.isArray(tags) ? tags.filter(function (tag) { return tag && tag.id != null && tag.name && tag.enabled !== false; }).map(function (tag) {
        return [String(tag.id), String(tag.name)];
      }) : [];
    } catch (error) { return []; }
  }
  function getOptions(type) {
    if (type === "channels") { return getChannels(); }
    if (type === "tags") { return getTags(); }
    if (type === "wagerGames") { return gameTypes.slice(); }
    var saved;
    try { saved = JSON.parse(window.localStorage.getItem("business.subgames.config.v1") || "[]"); }
    catch (error) { return []; }
    return games.filter(function (game) {
      return Array.isArray(saved) && !saved.some(function (item) {
        return item && item.id === game.id && item.vendor === game.vendor && item.supplier === game.supplier && item.enabled === false;
      });
    }).map(function (game) {
      var label = gameTypes.find(function (entry) { return entry[0] === game.type; })[1];
      return [game.id, game.name, label + " · " + game.vendor, game.type];
    });
  }
  function unavailableLabel(type, id) {
    if (pickerDefinitions[type].list) {
      var legacy = gameTypes.find(function (entry) { return entry[0] === id; });
      if (legacy) { return legacy[1] + "（旧类型，请重选游戏）"; }
      var game = games.find(function (entry) { return entry.id === id; });
      if (game) { return game.name + "（当前不可用）"; }
    }
    return id + "（当前不可用）";
  }
  function labelsFor(type, ids) {
    var options = getOptions(type);
    return (ids || []).map(function (id) {
      var item = options.find(function (option) { return String(option[0]) === String(id); });
      return item ? item[1] : unavailableLabel(type, id);
    });
  }
  function syncSummary(type) {
    var definition = pickerDefinitions[type];
    var summary = definition && byId(definition.summary);
    if (!summary) { return; }
    var labels = labelsFor(type, selections[type]);
    summary.textContent = !labels.length ? definition.placeholder : labels.length <= 2 ? labels.join("、") : labels.slice(0, 2).join("、") + " 等 " + labels.length + " 项";
    var trigger = document.querySelector('[data-dc-open-picker="' + type + '"]');
    if (trigger) {
      trigger.title = labels.join("、");
      trigger.setAttribute("aria-label", definition.title + (labels.length ? "，已选：" + trigger.title : ""));
    }
    if (type === "wagerGames") { byId("dcScopeTypes").textContent = labels.join("、") || "未选择"; }
    if (definition.list) {
      if (labels.length) { summary.textContent = "已选 " + labels.length + " 款游戏，点击修改"; }
      byId(definition.list).innerHTML = labels.map(function (label, index) {
        return '<button type="button" data-dc-remove="' + type + '" data-index="' + index + '" title="' +
          escapeHtml(selections[type][index]) + '" aria-label="移除 ' + escapeHtml(label) + '">' + escapeHtml(label) + ' <span aria-hidden="true">×</span></button>';
      }).join("");
    }
  }
  function hasUnavailable(type) {
    var available = new Set(getOptions(type).map(function (item) { return item[0]; }));
    return selections[type].some(function (id) { return !available.has(id); });
  }
  function syncScope() {
    ["wagerGames", "additionalGames", "excludedGames"].forEach(syncSummary);
    var warning = byId("dcScopeWarning");
    var message = "";
    if (hasUnavailable("wagerGames")) {
      message = "打码适用游戏类型中有不可用的选项，请重新选择。";
    } else if (hasUnavailable("additionalGames") || hasUnavailable("excludedGames")) {
      message = "附加或排除列表含旧游戏类型或不可用游戏，请移除标记项并重新选择具体游戏。";
    } else if (selections.additionalGames.some(function (id) { return selections.excludedGames.includes(id); })) {
      message = "同一款游戏不能同时附加和排除，请从其中一项移除。";
    }
    warning.textContent = message;
    warning.hidden = !message;
    return message;
  }
  function syncDailyRule() {
    var days = byId("dcLookbackDays").value;
    var threshold = byId("dcDepositThreshold").value;
    var extra = byId("dcDailyExtraSpins").value;
    byId("dcDailyRule").textContent = "每日更新时，按含当天在内的最近 " + (days || "—") + " 个自然日统计本盘口充值。累计充值大于 " +
      (threshold || "—") + " 时触发转盘 2，增加 " + (extra || "0") + " 次抽奖机会；小于或等于门槛时仅触发转盘 1。";
  }
  function syncAudience() {
    byId("dcChannelField").hidden = checkedRadio("dcAgentMode") === "unlimited";
    var tagMode = checkedRadio("dcTagMode");
    byId("dcTagField").hidden = !tagMode || tagMode === "unlimited";
  }
  function setError(message) {
    var error = byId("dcError");
    error.textContent = loadError || message || "";
    error.hidden = !error.textContent;
    byId("dcSaveStatus").hidden = true;
  }
  function setStatus(message) {
    setError("");
    var status = byId("dcSaveStatus");
    status.textContent = message;
    status.hidden = !message;
  }
  function closePicker() {
    byId("dcPickerModal").hidden = true;
    pickerType = "";
    pickerDraft = [];
    if (pickerTrigger) { pickerTrigger.focus({ preventScroll: true }); pickerTrigger = null; }
  }
  function updatePickerCount() {
    byId("dcPickerCount").textContent = "已选 " + pickerDraft.length + " 项";
    byId("dcPickerClear").disabled = !pickerDraft.length;
  }
  function renderPickerOptions() {
    var container = byId("dcPickerOptions");
    var definition = pickerDefinitions[pickerType];
    var needle = String(byId("dcPickerSearch").value || "").trim().toLowerCase();
    var options = getOptions(pickerType);
    pickerDraft.forEach(function (id) {
      if (!options.some(function (item) { return item[0] === id; })) { options.push([id, unavailableLabel(pickerType, id)]); }
    });
    options = options.filter(function (item) { return !needle || item.join(" ").toLowerCase().includes(needle); });
    container.innerHTML = options.map(function (item) {
      var id = String(item[0]);
      var selected = pickerDraft.indexOf(id) >= 0;
      var conflict = definition.opposite && selections[definition.opposite].includes(id);
      var status = conflict ? definition.conflict : item[3] && selections.wagerGames.includes(item[3]) ? "类型已覆盖" : "";
      var detail = item[2] ? '<small>' + escapeHtml(item[2]) + ' · ID: ' + escapeHtml(id) + '</small>' : "";
      return '<label class="dc-picker-option" role="option" aria-selected="' + selected + '"><input type="checkbox" value="' + escapeHtml(id) + '"' +
        (selected ? " checked" : conflict ? " disabled" : "") + '><span>' + escapeHtml(item[1]) + detail + '</span><small>' +
        escapeHtml(definition.list ? status : id) + "</small></label>";
    }).join("");
    byId("dcPickerEmpty").hidden = options.length > 0;
    updatePickerCount();
  }
  function openPicker(trigger) {
    var type = trigger.getAttribute("data-dc-open-picker");
    var definition = pickerDefinitions[type];
    if (!definition) { return; }
    pickerType = type;
    pickerTrigger = trigger;
    pickerDraft = selections[type].slice();
    byId("dcPickerTitle").textContent = definition.title;
    byId("dcPickerSearch").value = "";
    byId("dcPickerSearch").placeholder = definition.list ? "搜索游戏名称、游戏 ID、类型或厂商" : "搜索名称或 ID";
    byId("dcPickerHint").hidden = !definition.list;
    byId("dcPickerHint").textContent = definition.list ? definition.conflict + "的游戏不可重复选择，请先从另一列表移除。" : "";
    renderPickerOptions();
    byId("dcPickerModal").hidden = false;
    byId("dcPickerOptions").scrollTop = 0;
    byId("dcPickerSearch").focus();
  }
  function createPrizeRow(kind, value) {
    var row = document.createElement("tr");
    var item = value || {};
    row.setAttribute("data-dc-prize-row", "");
    if (kind === "one") {
      row.innerHTML = '<th scope="row" class="dc-slot-index">' + escapeHtml(item.order || "1") + '</th>' +
        '<td><input data-dc-name value="' + escapeHtml(item.name || "金额奖励") + '" aria-label="转盘1奖项名称"></td>' +
        '<td><input data-dc-key value="' + escapeHtml(item.key || ("inner-amount-" + Date.now().toString(36))) + '" aria-label="转盘1奖项标识"></td>' +
        '<td><input data-dc-value type="number" min="0" step="0.01" value="' + escapeHtml(item.value == null ? "10" : item.value) + '" aria-label="内圈奖励金额"></td>' +
        '<td><input data-dc-weight type="number" min="0" step="0.01" value="' + escapeHtml(item.weight == null ? "10" : item.weight) + '" aria-label="转盘1奖项权重"></td>' +
        '<td><input data-dc-wager type="number" min="0" step="0.1" value="' + escapeHtml(item.wager == null ? "1" : item.wager) + '" aria-label="转盘1奖励打码倍数"></td>';
    } else {
      row.innerHTML = '<th scope="row" class="dc-slot-index">' + escapeHtml(item.order || "1") + '</th>' +
        '<td><input data-dc-name value="' + escapeHtml(item.name || "额外奖励金额") + '" aria-label="转盘2奖项名称"></td>' +
        '<td><input data-dc-key value="' + escapeHtml(item.key || ("outer-coin-" + Date.now().toString(36))) + '" aria-label="转盘2奖项标识"></td>' +
        '<td><select data-dc-mode aria-label="奖励模式"><option value="amount"' + (item.mode !== "multiplier" ? " selected" : "") + '>金额</option><option value="multiplier"' + (item.mode === "multiplier" ? " selected" : "") + '>倍率</option></select></td>' +
        '<td><input data-dc-min type="number" min="0" step="' + (item.mode === "multiplier" ? "0.1" : "0.01") + '" value="' + escapeHtml(item.min == null ? "5" : item.min) + '" aria-label="最小值"></td>' +
        '<td><input data-dc-max type="number" min="0" step="' + (item.mode === "multiplier" ? "0.1" : "0.01") + '" value="' + escapeHtml(item.max == null ? "15" : item.max) + '" aria-label="最大值"></td>' +
        '<td><input data-dc-weight type="number" min="0" step="0.01" value="' + escapeHtml(item.weight == null ? "10" : item.weight) + '" aria-label="转盘2奖项权重"></td>' +
        '<td><input data-dc-wager type="number" min="0" step="0.1" value="' + escapeHtml(item.wager == null ? "1" : item.wager) + '" aria-label="转盘2奖励打码倍数"></td>';
    }
    return row;
  }
  function defaultAward(kind, index) {
    var slot = index + 1;
    if (kind === "one") {
      return { order: slot, name: "金额奖励", key: "inner-amount-" + slot, value: slot === 1 ? "10" : slot === 2 ? "20" : "0", weight: slot === 1 ? "70" : slot === 2 ? "30" : "0", wager: "1" };
    }
    return { order: slot, name: "额外奖励金额", key: "outer-coin-" + slot, mode: "amount", min: slot === 1 ? "5" : "0", max: slot === 1 ? "15" : "0", weight: slot === 1 ? "100" : "0", wager: "1" };
  }
  function normalizeAwards(kind, awards) {
    var source = Array.isArray(awards) ? awards : [];
    return Array.from({ length: WHEEL_SLOT_COUNT }, function (_, index) {
      var defaults = defaultAward(kind, index);
      var award = source[index] && typeof source[index] === "object" ? source[index] : {};
      Object.keys(defaults).forEach(function (key) {
        if (key !== "order" && award[key] != null) { defaults[key] = award[key]; }
      });
      return defaults;
    });
  }
  function syncModeLabels() {
    var tbody = byId("dcWheelTwoRows");
    var header = tbody.closest("table").querySelectorAll("thead th");
    if (header[4]) { header[4].textContent = "最小值"; }
    if (header[5]) { header[5].textContent = "最大值"; }
    Array.prototype.forEach.call(tbody.querySelectorAll("[data-dc-prize-row]"), function (row) {
      var select = row.querySelector("[data-dc-mode]");
      var isMultiplier = select && select.value === "multiplier";
      [row.querySelector("[data-dc-min]"), row.querySelector("[data-dc-max]")].forEach(function (input, index) {
        input.step = isMultiplier ? "0.1" : "0.01";
        input.setAttribute("aria-label", (index ? "最大" : "最小") + (isMultiplier ? "倍率" : "金额"));
        input.title = (index ? "最大" : "最小") + (isMultiplier ? "倍率" : "金额");
      });
    });
  }
  function collectRows(kind) {
    var body = byId(kind === "one" ? "dcWheelOneRows" : "dcWheelTwoRows");
    var awards = Array.prototype.map.call(body.querySelectorAll("[data-dc-prize-row]"), function (row, index) {
      var common = {
        order: String(index + 1),
        name: row.querySelector("[data-dc-name]").value.trim(),
        key: row.querySelector("[data-dc-key]").value.trim(),
        weight: row.querySelector("[data-dc-weight]").value,
        wager: row.querySelector("[data-dc-wager]").value
      };
      if (kind === "one") {
        common.value = row.querySelector("[data-dc-value]").value;
      } else {
        common.mode = row.querySelector("[data-dc-mode]").value;
        common.min = row.querySelector("[data-dc-min]").value;
        common.max = row.querySelector("[data-dc-max]").value;
      }
      return common;
    });
    return normalizeAwards(kind, awards);
  }
  function collectRecord() {
    var locales = {};
    ["en", "pt", "es"].forEach(function (locale) {
      locales[locale] = {
        image: imageData[locale],
        intro: document.querySelector('[data-dc-intro="' + locale + '"]').value,
        detail: document.querySelector('[data-dc-detail="' + locale + '"]').innerHTML
      };
    });
    return {
      id: byId("dcActivityId").value,
      activityId: byId("dcActivityId").value,
      activityType: "幸运转盘",
      name: byId("dcName").value,
      title: byId("dcTitleInput").value,
      startTime: byId("dcStartTime").value,
      endTime: byId("dcEndTime").value,
      enabled: byId("dcEnabled").checked,
      longTerm: false,
      sort: "0",
      agentMode: checkedRadio("dcAgentMode"),
      tagMode: checkedRadio("dcTagMode"),
      participation: window.ActivityVip.read('dc'),
      kyc: checkedRadio("dcKyc"),
      ipLimit: byId("dcIpLimit").value,
      deviceLimit: byId("dcDeviceLimit").checked,
      appType: byId("dcAppType").value,
      apps: Array.prototype.map.call(document.querySelectorAll("[data-dc-app]:checked"), function (input) { return input.getAttribute("data-dc-app"); }),
      selections: clone(selections),
      cycle: byId("dcCycle").value,
      depositRequired: checkedRadio("dcDepositRequired"),
      lookbackDays: byId("dcLookbackDays").value,
      dailyExtraSpins: byId("dcDailyExtraSpins").value,
      guidePopup: checkedRadio("dcGuidePopup"),
      wheelOne: { enabled: true, free: byId("dcWheelOneFree").value, awards: collectRows("one") },
      wheelTwo: { enabled: true, free: byId("dcWheelTwoFree").value, threshold: byId("dcDepositThreshold").value, awards: collectRows("two") },
      locales: locales
    };
  }
  function setLocaleImage(locale, source) {
    imageData[locale] = source || "";
    var preview = document.querySelector('[data-dc-preview="' + locale + '"]');
    var remove = document.querySelector('[data-dc-remove-image="' + locale + '"]');
    if (source) { preview.src = source; }
    else { preview.removeAttribute("src"); }
    preview.hidden = !source;
    if (remove) { remove.hidden = !source; }
  }
  function sanitizeHtml(html) {
    var allowed = { B: true, STRONG: true, I: true, EM: true, U: true, S: true, UL: true, OL: true, LI: true, P: true, BR: true, H3: true, BLOCKQUOTE: true };
    var template = document.createElement("template");
    template.innerHTML = String(html || "");
    function clean(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (child) {
        if (child.nodeType === 1) {
          if (!allowed[child.tagName]) {
            child.replaceWith(document.createTextNode(child.textContent || ""));
          } else {
            Array.prototype.slice.call(child.attributes).forEach(function (attribute) { child.removeAttribute(attribute.name); });
            clean(child);
          }
        } else if (child.nodeType !== 3) { child.remove(); }
      });
    }
    clean(template.content);
    return template.innerHTML;
  }
  function applyRecord(record) {
    var source = record || {};
    ["activityId", "name", "title", "startTime", "endTime", "ipLimit", "appType", "cycle", "lookbackDays", "dailyExtraSpins"].forEach(function (key) {
      var map = { activityId: "dcActivityId", name: "dcName", title: "dcTitleInput", startTime: "dcStartTime", endTime: "dcEndTime", ipLimit: "dcIpLimit", appType: "dcAppType", cycle: "dcCycle", lookbackDays: "dcLookbackDays", dailyExtraSpins: "dcDailyExtraSpins" };
      if (source[key] != null && byId(map[key])) {
        if (key === "appType" && window.ActivityAppTypes) { window.ActivityAppTypes.populateSelect(byId(map[key]), source[key]); }
        else { byId(map[key]).value = source[key]; }
      }
    });
    if (source.activityId == null && source.id != null) { byId("dcActivityId").value = source.id; }
    if (source.enabled != null) { byId("dcEnabled").checked = source.enabled; }
    if (source.deviceLimit != null) { byId("dcDeviceLimit").checked = source.deviceLimit; }
    if (source.kyc) { setRadio("dcKyc", source.kyc); }
    window.ActivityVip.restore('dc', source.participation);
    setRadio("dcAgentMode", source.agentMode || "unlimited");
    if (source.tagMode) { setRadio("dcTagMode", source.tagMode); }
    if (source.depositRequired) { setRadio("dcDepositRequired", source.depositRequired); }
    if (source.guidePopup) { setRadio("dcGuidePopup", source.guidePopup); }
    if (source.apps) {
      Array.prototype.forEach.call(document.querySelectorAll("[data-dc-app]"), function (input) { input.checked = source.apps.indexOf(input.getAttribute("data-dc-app")) >= 0; });
    }
    Object.keys(selections).forEach(function (type) {
      var ids = source.selections && source.selections[type];
      selections[type] = Array.isArray(ids) ? Array.from(new Set(ids.map(String))) : [];
    });
    syncSummary("channels");
    syncSummary("tags");
    syncScope();
    var one = source.wheelOne || {};
    if (one.free != null) { byId("dcWheelOneFree").value = one.free; }
    var two = source.wheelTwo || {};
    if (two.free != null) { byId("dcWheelTwoFree").value = two.free; }
    if (two.threshold != null) { byId("dcDepositThreshold").value = two.threshold; }
    byId("dcWheelOneRows").innerHTML = "";
    normalizeAwards("one", one.awards).forEach(function (item) { byId("dcWheelOneRows").appendChild(createPrizeRow("one", item)); });
    byId("dcWheelTwoRows").innerHTML = "";
    normalizeAwards("two", two.awards).forEach(function (item) { byId("dcWheelTwoRows").appendChild(createPrizeRow("two", item)); });
    ["en", "pt", "es"].forEach(function (locale) {
      var data = source.locales && source.locales[locale] || {};
      var intro = document.querySelector('[data-dc-intro="' + locale + '"]');
      var detail = document.querySelector('[data-dc-detail="' + locale + '"]');
      intro.value = data.intro || "";
      detail.innerHTML = sanitizeHtml(data.detail || (locale === "en" ? "Lucky Wheel is refreshed every day. Rewards are calculated according to the current wheel configuration." : ""));
      setLocaleImage(locale, data.image || "");
    });
    syncAudience();
    syncDailyRule();
    syncModeLabels();
    byId("dcHeaderActivityId").textContent = byId("dcActivityId").value;
    byId("dcEnabled").nextElementSibling.textContent = byId("dcEnabled").checked ? "开启" : "关闭";
    byId("dcDeviceLimit").nextElementSibling.textContent = byId("dcDeviceLimit").checked ? "启用" : "关闭";
  }
  function validate() {
    var record = collectRecord();
    var errors = [];
    var numeric = function (value) { return value !== "" && Number.isFinite(Number(value)) && Number(value) >= 0; };
    if (!record.name.trim()) { errors.push("请填写活动名称。"); }
    if (!record.title.trim()) { errors.push("请填写活动标题。"); }
    if (!record.startTime || !record.endTime) { errors.push("请设置活动开始和结束时间。"); }
    else if (record.startTime > record.endTime) { errors.push("活动结束时间不能早于开始时间。"); }
    if (record.agentMode !== "unlimited" && (!record.selections.channels.length || hasUnavailable("channels"))) { errors.push("请至少选择一个有效渠道，并移除不可用的渠道。"); }
    if (record.tagMode !== "unlimited" && (!record.selections.tags.length || hasUnavailable("tags"))) { errors.push("请至少选择一个有效用户标签，并移除不可用的标签。"); }
    if (window.ActivityVip.invalid(record.participation)) { errors.push(window.ActivityVip.message); }
    if (!record.apps.length) { errors.push("参与活动 APP 至少保留一个端。"); }
    if (window.ActivityAppTypes && !window.ActivityAppTypes.isValid(record.appType)) { errors.push("请选择有效的 APP 类型。"); }
    if (!numeric(record.ipLimit) || !Number.isInteger(Number(record.ipLimit))) { errors.push("同 IP 参与数量限制须为非负整数。"); }
    if (!numeric(record.lookbackDays) || Number(record.lookbackDays) < 1 || !Number.isInteger(Number(record.lookbackDays))) { errors.push("充值统计自然日数须为正整数。"); }
    if (!numeric(record.dailyExtraSpins) || !Number.isInteger(Number(record.dailyExtraSpins))) { errors.push("达标增加次数须为非负整数。"); }
    var scopeError = syncScope();
    if (scopeError) { errors.push(scopeError); }
    function validateWheel(wheel, label, kind) {
      if (!numeric(wheel.free) || !Number.isInteger(Number(wheel.free))) { errors.push(label + "免费次数须为非负整数。"); }
      if (!wheel.awards.length) { errors.push(label + "至少配置一个奖项。"); return; }
      var totalWeight = 0;
      wheel.awards.forEach(function (award, index) {
        var rowLabel = label + "\u7b2c " + (index + 1) + " \u9879\u5956\u9879";
        if (!award.name) { errors.push(rowLabel + "请填写奖项名称。"); }
        if (!award.key) { errors.push(rowLabel + "请填写奖项标识。"); }
        if (!numeric(award.weight)) { errors.push(rowLabel + "权重须为非负数。"); }
        else { totalWeight += Number(award.weight); }
        if (!numeric(award.wager)) { errors.push(rowLabel + "奖励打码倍数须为非负数。"); }
        if (kind === "one" && !numeric(award.value)) { errors.push(rowLabel + "内圈奖励金额须为非负数。"); }
        if (kind === "two") {
          if (!numeric(award.min) || !numeric(award.max)) { errors.push(rowLabel + "请输入有效的奖励区间。"); }
          else if (Number(award.min) > Number(award.max)) { errors.push(rowLabel + "最小值不能大于最大值。"); }
          if (award.mode === "multiplier" && [award.min, award.max].some(function (value) { return numeric(value) && Math.abs(Number(value) * 10 - Math.round(Number(value) * 10)) > 0.0000001; })) { errors.push(rowLabel + "倍率最多保留 1 位小数。"); }
        }
      });
      if (totalWeight <= 0) { errors.push(label + "奖项权重总和必须大于 0。"); }
    }
    validateWheel(record.wheelOne, "转盘 1", "one");
    if (!numeric(record.wheelTwo.threshold)) { errors.push("转盘 2 累计充值金额门槛须为非负数。"); }
    validateWheel(record.wheelTwo, "转盘 2", "two");
    return errors;
  }
  function scrollToSection(section) {
    var form = byId("dcForm");
    if (!section || !form) { return; }
    var top = form.scrollTop + section.getBoundingClientRect().top - form.getBoundingClientRect().top - 12;
    form.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  }
  function openSaveModal() {
    if (loadError) { setError(loadError); return; }
    var errors = validate();
    if (errors.length) {
      setError(errors[0]);
      if (errors[0] === byId("dcScopeWarning").textContent) {
        setError("");
        scrollToSection(document.querySelector("#dcActivitySection .dc-scope"));
        return;
      }
      var section = errors[0].indexOf("转盘") >= 0 ? "bonus" : errors[0].indexOf("充值统计") >= 0 || errors[0].indexOf("增加次数") >= 0 ? "activity" : "basic";
      scrollToSection(document.querySelector('[data-dc-section="' + section + '"]'));
      return;
    }
    setError("");
    byId("dcSaveMessage").textContent = "确认保存「" + byId("dcName").value.trim() + "」？\n打码适用游戏类型：" + byId("dcScopeTypes").textContent +
      "\n附加打码游戏：" + (labelsFor("additionalGames", selections.additionalGames).join("、") || "无") +
      "\n排除打码游戏：" + (labelsFor("excludedGames", selections.excludedGames).join("、") || "无");
    byId("dcSaveError").hidden = true;
    byId("dcSaveModal").hidden = false;
  }
  function saveRecord() {
    var errors = validate();
    if (loadError || errors.length) {
      byId("dcSaveError").textContent = loadError || errors[0];
      byId("dcSaveError").hidden = false;
      return;
    }
    var record = collectRecord();
    var records;
    var index;
    record.id = record.id || makeId();
    record.activityId = record.id;
    record.savedAt = new Date().toISOString();
    try {
      records = readRecords();
      index = records.findIndex(function (item) { return item && item.id === record.id; });
      if (editId && index < 0) {
        byId("dcSaveError").textContent = "该活动已不存在，请返回活动列表。";
        byId("dcSaveError").hidden = false;
        return;
      }
      if (index < 0) { records.push(record); } else { records[index] = Object.assign({}, records[index], record); }
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
      lastSaved = clone(record);
      window.location.href = LIST_URL + "?luckyWheelSaved=1";
    } catch (error) {
      byId("dcSaveError").textContent = "保存失败，请检查浏览器本地存储空间后重试。";
      byId("dcSaveError").hidden = false;
    }
  }
  function cancelEdit() {
    if (lastSaved) { applyRecord(lastSaved); }
    else { applyRecord({}); }
    setError("");
    closePicker();
    byId("dcSaveModal").hidden = true;
    window.location.href = LIST_URL;
  }
  function updateNav() {
    var sections = Array.prototype.slice.call(document.querySelectorAll("[data-dc-section]"));
    var current = sections[0];
    sections.forEach(function (section) {
      if (section.getBoundingClientRect().top < 180) { current = section; }
    });
    if (current) {
      Array.prototype.forEach.call(document.querySelectorAll("[data-dc-nav]"), function (tab) {
        tab.setAttribute("aria-selected", String(tab.getAttribute("data-dc-nav") === current.getAttribute("data-dc-section")));
      });
    }
  }
  function bind() {
    var select = byId("u3012_input");
    if (!byId("dcForm")) { return; }
    if (window.ActivityAppTypes) { window.ActivityAppTypes.populateSelect(byId("dcAppType"), ""); }
    ["dcPickerModal", "dcSaveModal"].forEach(function (id) { document.body.appendChild(byId(id)); });
    var stored;
    if (editId) {
      try {
        stored = readRecords().find(function (item) { return item && item.id === editId; });
        if (!stored) { loadError = "该活动已不存在，请返回活动列表。"; }
      } catch (error) { loadError = "无法读取幸运转盘配置，请返回活动列表后重试。"; }
    }
    if (!byId("dcActivityId").value) { byId("dcActivityId").value = stored && stored.id ? stored.id : makeId(); }
    byId("dcHeaderActivityId").textContent = byId("dcActivityId").value;
    applyRecord(stored || {});
    if (loadError) { setError(loadError); }
    lastSaved = clone(collectRecord());
    document.querySelectorAll("[data-dc-nav]").forEach(function (tab) {
      tab.addEventListener("click", function () {
        var section = document.querySelector('[data-dc-section="' + tab.getAttribute("data-dc-nav") + '"]');
        scrollToSection(section);
      });
    });
    byId("dcForm").addEventListener("scroll", updateNav);
    Array.prototype.forEach.call(document.querySelectorAll('input[name="dcTagMode"], input[name="dcAgentMode"]'), function (input) {
      input.addEventListener("change", function () { syncAudience(); setError(""); });
    });
    ["dcEnabled", "dcDeviceLimit"].forEach(function (id) {
      byId(id).addEventListener("change", function () { byId(id).nextElementSibling.textContent = byId(id).checked ? (id === "dcEnabled" ? "开启" : "启用") : "关闭"; });
    });
    document.addEventListener("click", function (event) {
      var open = event.target.closest("[data-dc-open-picker]");
      var imageRemove = event.target.closest("[data-dc-remove-image]");
      if (open) { openPicker(open); }
      var remove = event.target.closest("[data-dc-remove]");
      if (remove) {
        selections[remove.dataset.dcRemove].splice(Number(remove.dataset.index), 1);
        syncScope();
        setError("");
      }
      if (event.target.matches("[data-dc-jump]")) { scrollToSection(byId(event.target.dataset.dcJump)); }
      if (imageRemove) { setLocaleImage(imageRemove.getAttribute("data-dc-remove-image"), ""); }
      if (event.target.matches("[data-dc-picker-close]")) { closePicker(); }
      if (event.target.matches("[data-dc-picker-confirm]")) {
        selections[pickerType] = pickerDraft.slice();
        if (pickerType === "channels" || pickerType === "tags") { syncSummary(pickerType); }
        else { syncScope(); }
        closePicker();
        setError("");
      }
      if (event.target.matches("[data-dc-save]")) { openSaveModal(); }
      if (event.target.matches("[data-dc-confirm-save]")) { saveRecord(); }
      if (event.target.matches("[data-dc-save-close]") || event.target.matches("[data-dc-cancel]")) {
        if (event.target.matches("[data-dc-cancel]")) { cancelEdit(); }
        else { byId("dcSaveModal").hidden = true; }
      }
      if (event.target.id === "dcPickerModal") { closePicker(); }
      if (event.target.id === "dcSaveModal") { byId("dcSaveModal").hidden = true; }
      if (event.target.matches("[data-dc-copy]")) {
        var value = byId("dcActivityId").value;
        if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(value).then(function () { setStatus("活动 ID 已复制。"); }); }
        else { byId("dcActivityId").select(); document.execCommand("copy"); setStatus("活动 ID 已复制。"); }
      }
    });
    byId("dcPickerOptions").addEventListener("change", function (event) {
      var input = event.target;
      if (!input.matches('input[type="checkbox"]')) { return; }
      if (input.checked && pickerDraft.indexOf(input.value) === -1) { pickerDraft.push(input.value); }
      else if (!input.checked) { pickerDraft = pickerDraft.filter(function (id) { return id !== input.value; }); }
      updatePickerCount();
      var opposite = pickerDefinitions[pickerType].opposite;
      if (!input.checked && opposite && selections[opposite].includes(input.value)) { input.disabled = true; }
      input.closest(".dc-picker-option").setAttribute("aria-selected", String(input.checked));
    });
    byId("dcPickerClear").addEventListener("click", function () { pickerDraft = []; renderPickerOptions(); });
    byId("dcPickerSearch").addEventListener("input", renderPickerOptions);
    ["dcSaveModal", "dcPickerModal"].forEach(function (id) {
      byId(id).addEventListener("click", function (event) { if (event.target === byId(id)) { byId(id).hidden = true; } });
    });
    byId("dcForm").addEventListener("submit", function (event) { event.preventDefault(); openSaveModal(); });
    byId("dcForm").addEventListener("input", function (event) {
      setError("");
      if (event.target.matches("#dcLookbackDays, #dcDepositThreshold, #dcDailyExtraSpins")) { syncDailyRule(); }
    });
    byId("dcForm").addEventListener("change", function (event) {
      setError("");
      if (event.target.matches("[data-dc-mode]")) { syncModeLabels(); }
      if (event.target.matches('[data-dc-image]')) {
        var file = event.target.files && event.target.files[0];
        var locale = event.target.getAttribute("data-dc-image");
        if (!file) { return; }
        if (!/^image\/(png|jpeg|webp)$/.test(file.type)) { setError("活动图片仅支持 PNG、JPG 或 WebP。"); event.target.value = ""; return; }
        if (file.size > 1048576) { setError("活动图片大小不能超过 1 MB。"); event.target.value = ""; return; }
        var reader = new FileReader();
        reader.onload = function () { setLocaleImage(locale, reader.result); };
        reader.onerror = function () { setError("图片读取失败，请重试。"); };
        reader.readAsDataURL(file);
      }
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-dc-image]"), function (input) {
      var remove = document.createElement("button");
      remove.type = "button";
      remove.className = "dc-link dc-danger";
      remove.setAttribute("data-dc-remove-image", input.getAttribute("data-dc-image"));
      remove.textContent = "移除图片";
      remove.hidden = !imageData[input.getAttribute("data-dc-image")];
      input.parentNode.appendChild(remove);
    });
    document.querySelectorAll("[data-dc-locale]").forEach(function (tab) {
      tab.addEventListener("click", function () {
        var locale = tab.getAttribute("data-dc-locale");
        document.querySelectorAll("[data-dc-locale]").forEach(function (item) { item.setAttribute("aria-selected", String(item === tab)); });
        document.querySelectorAll("[data-dc-locale-panel]").forEach(function (panel) { panel.hidden = panel.getAttribute("data-dc-locale-panel") !== locale; });
      });
    });
    document.querySelectorAll("[data-dc-command]").forEach(function (button) {
      button.addEventListener("mousedown", function (event) { event.preventDefault(); });
      button.addEventListener("click", function () {
        var command = button.getAttribute("data-dc-command");
        var detail = button.closest(".dc-rich-editor").querySelector("[contenteditable]");
        detail.focus();
        document.execCommand(command, false, null);
      });
    });
    document.querySelectorAll("[data-dc-mode]").forEach(function (input) { input.addEventListener("change", syncModeLabels); });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        if (!byId("dcPickerModal").hidden) { closePicker(); }
        if (!byId("dcSaveModal").hidden) { byId("dcSaveModal").hidden = true; }
      }
    });
    [byId("u4"), byId("u5"), byId("u1")].forEach(function (button, index) {
      if (!button) { return; }
      button.addEventListener("click", function (event) {
        if (!document.body.classList.contains("daily-coins-template-active")) { return; }
        event.preventDefault();
        event.stopImmediatePropagation();
        if (index === 0) { openSaveModal(); } else { cancelEdit(); }
      }, true);
    });
    if (select && (editId || new URLSearchParams(window.location.search).get("template") === "\u5e78\u8fd0\u8f6c\u76d8")) { select.value = "\u5e78\u8fd0\u8f6c\u76d8"; select.dispatchEvent(new Event("change", { bubbles: true })); }
  }

  if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", bind); }
  else { bind(); }
})();
