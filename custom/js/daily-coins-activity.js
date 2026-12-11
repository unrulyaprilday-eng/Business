(function () {
  "use strict";

  var STORAGE_KEY = "promoLuckyWheelActivities";
  var LIST_URL = "优惠活动列表.html";
  var editId = new URLSearchParams(window.location.search).get("luckyWheelId");
  var gameOptions = [
    ["casual", "休闲 - Casual Games"],
    ["slots", "老虎机 - Slots Games"],
    ["sports", "体育 - Sports"]
  ];
  var pickerDefinitions = {
    channels: { title: "选择渠道", summary: "dcChannelsSummary", placeholder: "请选择渠道" },
    tags: { title: "选择用户标签", summary: "dcTagsSummary", placeholder: "请选择用户标签" },
    wagerGames: { title: "选择奖金流水适用游戏类型", summary: "dcWagerGamesSummary", placeholder: "请选择游戏类型" },
    additionalGames: { title: "选择附加打码游戏", summary: "dcAdditionalGamesSummary", placeholder: "请选择游戏" },
    excludedGames: { title: "选择排除打码游戏", summary: "dcExcludedGamesSummary", placeholder: "请选择游戏" }
  };
  var selections = { channels: [], tags: [], wagerGames: [], additionalGames: [], excludedGames: [] };
  var imageData = { en: "", pt: "", es: "" };
  var pickerType = "";
  var pickerDraft = [];
  var lastSaved = null;

  function readRecords() {
    var records = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(records) ? records : [];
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
      if (config && Array.isArray(config.channels)) {
        var stored = config.channels.filter(function (item) { return item && item.id != null && item.name && item.status !== "disabled"; }).map(function (item) {
          return [String(item.id), String(item.name) + (item.code ? "（" + item.code + "）" : "")];
        });
        return stored;
      }
    } catch (error) { return []; }
    return [];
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
    return gameOptions.slice();
  }
  function labelsFor(type, ids) {
    var options = getOptions(type);
    return (ids || []).map(function (id) {
      var item = options.find(function (option) { return String(option[0]) === String(id); });
      return item ? item[1] : String(id) + "（当前不可用）";
    });
  }
  function syncSummary(type) {
    var definition = pickerDefinitions[type];
    var summary = definition && byId(definition.summary);
    if (!summary) { return; }
    var labels = labelsFor(type, selections[type]);
    summary.textContent = !labels.length ? definition.placeholder : labels.length <= 2 ? labels.join("、") : labels.slice(0, 2).join("、") + " 等 " + labels.length + " 项";
    var trigger = document.querySelector('[data-dc-open-picker="' + type + '"]');
    if (trigger) { trigger.setAttribute("aria-label", labels.length ? "已选择 " + labels.length + " 项：" + labels.join("、") : definition.placeholder); }
  }
  function syncAudience() {
    var agentMode = checkedRadio("dcAgentMode");
    var tagMode = checkedRadio("dcTagMode");
    byId("dcChannelField").hidden = !agentMode || agentMode === "unlimited";
    byId("dcTagField").hidden = !tagMode || tagMode === "unlimited";
  }
  function setError(message) {
    var error = byId("dcError");
    error.textContent = message || "";
    error.hidden = !message;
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
  }
  function renderPickerOptions() {
    var container = byId("dcPickerOptions");
    var needle = String(byId("dcPickerSearch").value || "").trim().toLowerCase();
    var options = getOptions(pickerType);
    pickerDraft.forEach(function (id) {
      if (!options.some(function (item) { return String(item[0]) === String(id); })) { options.push([id, String(id) + "（当前不可用）"]); }
    });
    options = options.filter(function (item) { return !needle || (String(item[0]) + " " + String(item[1])).toLowerCase().indexOf(needle) >= 0; });
    container.innerHTML = options.map(function (item) {
      var id = String(item[0]);
      var selected = pickerDraft.indexOf(id) >= 0;
      return '<label class="dc-picker-option" role="option" aria-selected="' + selected + '"><input type="checkbox" value="' + escapeHtml(id) + '"' + (selected ? " checked" : "") + '><span>' + escapeHtml(item[1]) + '</span><small>' + escapeHtml(id) + "</small></label>";
    }).join("");
    byId("dcPickerEmpty").hidden = options.length > 0;
  }
  function openPicker(type) {
    var definition = pickerDefinitions[type];
    if (!definition) { return; }
    pickerType = type;
    pickerDraft = selections[type].slice();
    byId("dcPickerTitle").textContent = definition.title;
    byId("dcPickerSearch").value = "";
    renderPickerOptions();
    byId("dcPickerModal").hidden = false;
    byId("dcPickerSearch").focus();
  }
  function createPrizeRow(kind, value) {
    var row = document.createElement("tr");
    var item = value || {};
    row.setAttribute("data-dc-prize-row", "");
    if (kind === "one") {
      row.innerHTML = '<td><input data-dc-order type="number" min="1" value="' + escapeHtml(item.order || "1") + '" aria-label="转盘1奖项排序"></td>' +
        '<td><input data-dc-name value="' + escapeHtml(item.name || "金币奖励") + '" aria-label="转盘1奖项名称"></td>' +
        '<td><input data-dc-key value="' + escapeHtml(item.key || ("inner-coin-" + Date.now().toString(36))) + '" aria-label="转盘1奖项标识"></td>' +
        '<td><select data-dc-type aria-label="转盘1奖项类型"><option' + (item.type !== "现金" && item.type !== "余额" ? " selected" : "") + '>金币</option><option' + (item.type === "现金" ? " selected" : "") + '>现金</option><option' + (item.type === "余额" ? " selected" : "") + '>余额</option></select></td>' +
        '<td><input data-dc-value type="number" min="0" step="0.01" value="' + escapeHtml(item.value == null ? "10" : item.value) + '" aria-label="内圈金额"></td>' +
        '<td><input data-dc-weight type="number" min="0" step="0.01" value="' + escapeHtml(item.weight == null ? "10" : item.weight) + '" aria-label="转盘1奖项权重"></td>' +
        '<td><input data-dc-wager type="number" min="0" step="0.1" value="' + escapeHtml(item.wager == null ? "1" : item.wager) + '" aria-label="转盘1奖励打码倍数"></td>' +
        '<td><input data-dc-win-icon value="' + escapeHtml(item.winIcon || "") + '" placeholder="图标标识" aria-label="转盘1中奖图标"></td>' +
        '<td><input data-dc-prize-icon value="' + escapeHtml(item.prizeIcon || "") + '" placeholder="图标标识" aria-label="转盘1奖项图标"></td>' +
        '<td><button class="dc-link dc-danger" type="button" data-dc-remove-row>删除</button></td>';
    } else {
      row.innerHTML = '<td><input data-dc-order type="number" min="1" value="' + escapeHtml(item.order || "1") + '" aria-label="转盘2奖项排序"></td>' +
        '<td><input data-dc-name value="' + escapeHtml(item.name || "额外金币") + '" aria-label="转盘2奖项名称"></td>' +
        '<td><input data-dc-key value="' + escapeHtml(item.key || ("outer-coin-" + Date.now().toString(36))) + '" aria-label="转盘2奖项标识"></td>' +
        '<td><select data-dc-mode aria-label="奖励模式"><option value="amount"' + (item.mode !== "multiplier" ? " selected" : "") + '>金额</option><option value="multiplier"' + (item.mode === "multiplier" ? " selected" : "") + '>倍率</option></select></td>' +
        '<td><input data-dc-min type="number" min="0" step="' + (item.mode === "multiplier" ? "0.1" : "0.01") + '" value="' + escapeHtml(item.min == null ? "5" : item.min) + '" aria-label="最小值"></td>' +
        '<td><input data-dc-max type="number" min="0" step="' + (item.mode === "multiplier" ? "0.1" : "0.01") + '" value="' + escapeHtml(item.max == null ? "15" : item.max) + '" aria-label="最大值"></td>' +
        '<td><input data-dc-weight type="number" min="0" step="0.01" value="' + escapeHtml(item.weight == null ? "10" : item.weight) + '" aria-label="转盘2奖项权重"></td>' +
        '<td><input data-dc-wager type="number" min="0" step="0.1" value="' + escapeHtml(item.wager == null ? "1" : item.wager) + '" aria-label="转盘2奖励打码倍数"></td>' +
        '<td><input data-dc-win-icon value="' + escapeHtml(item.winIcon || "") + '" placeholder="图标标识" aria-label="转盘2中奖图标"></td>' +
        '<td><input data-dc-prize-icon value="' + escapeHtml(item.prizeIcon || "") + '" placeholder="图标标识" aria-label="转盘2奖项图标"></td>' +
        '<td><button class="dc-link dc-danger" type="button" data-dc-remove-row>删除</button></td>';
    }
    return row;
  }
  function syncRowActions() {
    ["dcWheelOneRows", "dcWheelTwoRows"].forEach(function (id) {
      var rows = byId(id).querySelectorAll("[data-dc-prize-row]");
      Array.prototype.forEach.call(rows, function (row) { row.querySelector("[data-dc-remove-row]").disabled = rows.length <= 1; });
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
    return Array.prototype.map.call(body.querySelectorAll("[data-dc-prize-row]"), function (row) {
      var common = {
        order: row.querySelector("[data-dc-order]").value,
        name: row.querySelector("[data-dc-name]").value.trim(),
        key: row.querySelector("[data-dc-key]").value.trim(),
        weight: row.querySelector("[data-dc-weight]").value,
        wager: row.querySelector("[data-dc-wager]").value,
        winIcon: row.querySelector("[data-dc-win-icon]").value.trim(),
        prizeIcon: row.querySelector("[data-dc-prize-icon]").value.trim()
      };
      if (kind === "one") {
        common.type = row.querySelector("[data-dc-type]").value;
        common.value = row.querySelector("[data-dc-value]").value;
      } else {
        common.mode = row.querySelector("[data-dc-mode]").value;
        common.min = row.querySelector("[data-dc-min]").value;
        common.max = row.querySelector("[data-dc-max]").value;
      }
      return common;
    });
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
      wheelOne: { enabled: byId("dcWheelOneEnabled").checked, free: byId("dcWheelOneFree").value, awards: collectRows("one") },
      wheelTwo: { enabled: byId("dcWheelTwoEnabled").checked, free: byId("dcWheelTwoFree").value, threshold: byId("dcDepositThreshold").value, awards: collectRows("two") },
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
    if (source.agentMode) { setRadio("dcAgentMode", source.agentMode); }
    if (source.tagMode) { setRadio("dcTagMode", source.tagMode); }
    if (source.depositRequired) { setRadio("dcDepositRequired", source.depositRequired); }
    if (source.guidePopup) { setRadio("dcGuidePopup", source.guidePopup); }
    if (source.apps) {
      Array.prototype.forEach.call(document.querySelectorAll("[data-dc-app]"), function (input) { input.checked = source.apps.indexOf(input.getAttribute("data-dc-app")) >= 0; });
    }
    if (source.selections) {
      Object.keys(selections).forEach(function (type) { selections[type] = Array.isArray(source.selections[type]) ? source.selections[type].map(String) : []; });
    }
    ["channels", "tags", "wagerGames", "additionalGames", "excludedGames"].forEach(syncSummary);
    var one = source.wheelOne || {};
    byId("dcWheelOneEnabled").checked = one.enabled !== false;
    if (one.free != null) { byId("dcWheelOneFree").value = one.free; }
    var two = source.wheelTwo || {};
    byId("dcWheelTwoEnabled").checked = two.enabled !== false;
    if (two.free != null) { byId("dcWheelTwoFree").value = two.free; }
    if (two.threshold != null) { byId("dcDepositThreshold").value = two.threshold; }
    if (Array.isArray(one.awards)) {
      byId("dcWheelOneRows").innerHTML = "";
      one.awards.forEach(function (item) { byId("dcWheelOneRows").appendChild(createPrizeRow("one", item)); });
    }
    if (Array.isArray(two.awards)) {
      byId("dcWheelTwoRows").innerHTML = "";
      two.awards.forEach(function (item) { byId("dcWheelTwoRows").appendChild(createPrizeRow("two", item)); });
    }
    ["en", "pt", "es"].forEach(function (locale) {
      var data = source.locales && source.locales[locale] || {};
      var intro = document.querySelector('[data-dc-intro="' + locale + '"]');
      var detail = document.querySelector('[data-dc-detail="' + locale + '"]');
      intro.value = data.intro || "";
      detail.innerHTML = sanitizeHtml(data.detail || (locale === "en" ? "Daily Coins is refreshed every day. Rewards are calculated according to the current wheel configuration." : ""));
      setLocaleImage(locale, data.image || "");
    });
    syncAudience();
    syncRowActions();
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
    if (record.agentMode !== "unlimited" && !record.selections.channels.length) { errors.push("选择代理限制后至少选择一个渠道。"); }
    if (record.tagMode !== "unlimited" && !record.selections.tags.length) { errors.push("选择用户标签限制后至少选择一个用户标签。"); }
    if (!record.apps.length) { errors.push("参与活动 APP 至少保留一个端。"); }
    if (window.ActivityAppTypes && !window.ActivityAppTypes.isValid(record.appType)) { errors.push("请选择有效的 APP 类型。"); }
    if (!numeric(record.ipLimit) || !Number.isInteger(Number(record.ipLimit))) { errors.push("同 IP 参与数量限制须为非负整数。"); }
    if (!numeric(record.lookbackDays) || Number(record.lookbackDays) < 1 || !Number.isInteger(Number(record.lookbackDays))) { errors.push("充值统计自然日数须为正整数。"); }
    if (!numeric(record.dailyExtraSpins) || !Number.isInteger(Number(record.dailyExtraSpins))) { errors.push("达标增加次数须为非负整数。"); }
    function validateWheel(wheel, label, kind) {
      if (!wheel.enabled) { return; }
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
        if (kind === "one" && !numeric(award.value)) { errors.push(rowLabel + "内圈金额须为非负数。"); }
        if (kind === "two") {
          if (!numeric(award.min) || !numeric(award.max)) { errors.push(rowLabel + "请输入有效的奖励区间。"); }
          else if (Number(award.min) > Number(award.max)) { errors.push(rowLabel + "最小值不能大于最大值。"); }
          if (award.mode === "multiplier" && [award.min, award.max].some(function (value) { return numeric(value) && Math.abs(Number(value) * 10 - Math.round(Number(value) * 10)) > 0.0000001; })) { errors.push(rowLabel + "倍率最多保留 1 位小数。"); }
        }
      });
      if (totalWeight <= 0) { errors.push(label + "奖项权重总和必须大于 0。"); }
    }
    validateWheel(record.wheelOne, "转盘 1", "one");
    if (record.wheelTwo.enabled && !numeric(record.wheelTwo.threshold)) { errors.push("转盘 2 累计充值金额门槛须为非负数。"); }
    validateWheel(record.wheelTwo, "转盘 2", "two");
    return errors;
  }
  function openSaveModal() {
    var errors = validate();
    if (errors.length) {
      setError(errors[0]);
      var section = errors[0].indexOf("转盘") >= 0 ? "bonus" : errors[0].indexOf("充值统计") >= 0 || errors[0].indexOf("增加次数") >= 0 ? "activity" : "basic";
      document.querySelector('[data-dc-section="' + section + '"]').scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    setError("");
    byId("dcSaveError").hidden = true;
    byId("dcSaveModal").hidden = false;
  }
  function saveRecord() {
    var record = collectRecord();
    var records;
    var index;
    record.id = record.id || makeId();
    record.activityId = record.id;
    record.savedAt = new Date().toISOString();
    try {
      records = readRecords();
      index = records.findIndex(function (item) { return item && item.id === record.id; });
      if (index < 0) { records.push(record); } else { records[index] = record; }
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
    var stored = editId ? readRecords().find(function (item) { return item && item.id === editId; }) : null;
    if (!byId("dcActivityId").value) { byId("dcActivityId").value = stored && stored.id ? stored.id : makeId(); }
    byId("dcHeaderActivityId").textContent = byId("dcActivityId").value;
    applyRecord(stored || {});
    lastSaved = clone(collectRecord());
    document.querySelectorAll("[data-dc-nav]").forEach(function (tab) {
      tab.addEventListener("click", function () {
        var section = document.querySelector('[data-dc-section="' + tab.getAttribute("data-dc-nav") + '"]');
        if (section) { section.scrollIntoView({ behavior: "smooth", block: "start" }); }
      });
    });
    byId("dcForm").addEventListener("scroll", updateNav);
    Array.prototype.forEach.call(document.querySelectorAll('input[name="dcAgentMode"], input[name="dcTagMode"]'), function (input) {
      input.addEventListener("change", function () { syncAudience(); setError(""); });
    });
    ["dcEnabled", "dcDeviceLimit"].forEach(function (id) {
      byId(id).addEventListener("change", function () { byId(id).nextElementSibling.textContent = byId(id).checked ? (id === "dcEnabled" ? "开启" : "启用") : "关闭"; });
    });
    document.addEventListener("click", function (event) {
      var open = event.target.closest("[data-dc-open-picker]");
      var add = event.target.closest("[data-dc-add-row]");
      var remove = event.target.closest("[data-dc-remove-row]");
      var imageRemove = event.target.closest("[data-dc-remove-image]");
      if (open) { openPicker(open.getAttribute("data-dc-open-picker")); }
      if (add) {
        var kind = add.getAttribute("data-dc-add-row");
        var body = byId(kind === "one" ? "dcWheelOneRows" : "dcWheelTwoRows");
        var nextOrder = body.querySelectorAll("[data-dc-prize-row]").length + 1;
        var keyPrefix = kind === "one" ? "inner-coin-" : "outer-coin-";
        body.appendChild(createPrizeRow(kind, { order: nextOrder, key: keyPrefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) }));
        syncRowActions();
        syncModeLabels();
      }
      if (remove) {
        var row = remove.closest("[data-dc-prize-row]");
        if (row && row.parentNode.querySelectorAll("[data-dc-prize-row]").length > 1) { row.remove(); syncRowActions(); }
      }
      if (imageRemove) { setLocaleImage(imageRemove.getAttribute("data-dc-remove-image"), ""); }
      if (event.target.matches("[data-dc-picker-close]")) { closePicker(); }
      if (event.target.matches("[data-dc-picker-confirm]")) {
        selections[pickerType] = pickerDraft.slice();
        syncSummary(pickerType);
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
      input.closest(".dc-picker-option").setAttribute("aria-selected", String(input.checked));
    });
    byId("dcPickerSearch").addEventListener("input", renderPickerOptions);
    ["dcSaveModal", "dcPickerModal"].forEach(function (id) {
      byId(id).addEventListener("click", function (event) { if (event.target === byId(id)) { byId(id).hidden = true; } });
    });
    byId("dcForm").addEventListener("submit", function (event) { event.preventDefault(); openSaveModal(); });
    byId("dcForm").addEventListener("input", function () { setError(""); byId("dcSaveStatus").hidden = true; });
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
