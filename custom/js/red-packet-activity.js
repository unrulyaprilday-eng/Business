(function (window, document) {
  "use strict";

  var STORAGE_KEY = "promoRedPacketActivities";
  var query = new URLSearchParams(window.location.search);
  var editId = query.get("redPacketId");
  var campaignId = editId || makeId("red-packet");
  var form = document.getElementById("redPacketConfigForm");
  var sessionRoot = document.getElementById("rpSessions");
  var recordMissing = false;
  var selection = { channels: [], tags: [], agents: [], activeAgentTarget: "channels" };
  var catalog = { channels: [], tags: [] };
  var pendingSessionId = "";
  var pendingDeleteTrigger = null;

  function makeId(prefix) {
    if (window.crypto && typeof window.crypto.randomUUID === "function") { return window.crypto.randomUUID(); }
    return (prefix || "rp") + "-" + Date.now() + "-" + Math.random().toString(36).slice(2, 9);
  }
  function byId(id) { return document.getElementById(id); }
  function all(selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); }
  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function records() {
    var value = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "[]");
    if (!Array.isArray(value)) { throw new Error("Invalid red packet records"); }
    return value;
  }
  function radioValue(name, fallback) {
    var checked = document.querySelector('input[name="' + name + '"]:checked');
    return checked ? checked.value : fallback;
  }
  function setRadio(name, value) {
    all('input[name="' + name + '"]').forEach(function (input) { input.checked = input.value === String(value); });
  }
  function showError(message, control) {
    var node = byId("rpError");
    all(".rp-invalid", form).forEach(function (item) { item.classList.remove("rp-invalid"); });
    node.textContent = message || "";
    node.hidden = !message;
    if (message) {
      (control || node).scrollIntoView({ block: "center" });
      if (control) {
        control.classList.add("rp-invalid");
        if (typeof control.focus === "function") { control.focus(); }
      }
      byId("rpSaveStatus").hidden = true;
    }
  }
  function showStatus(message) {
    showError("");
    byId("rpSaveStatus").textContent = message;
    byId("rpSaveStatus").hidden = !message;
  }
  function sharedChannels() {
    try {
      var config = JSON.parse(window.localStorage.getItem("business.channel-management.v1") || "null");
      return config && Array.isArray(config.channels) ? config.channels.filter(function (item) {
        return item && item.id != null && item.name && item.status !== "disabled" && item.enabled !== false;
      }).map(function (item) { return { id: String(item.id), name: String(item.name) + (item.code ? "（" + item.code + "）" : "") }; }) : [];
    } catch (error) { return []; }
  }
  function sharedTags() {
    try {
      var store = window.MemberTagStore;
      var tags = store && typeof store.getTags === "function" ? store.getTags() : [];
      return Array.isArray(tags) ? tags.filter(function (item) { return item && item.id != null && item.name && item.enabled !== false; }).map(function (item) {
        return { id: String(item.id), name: String(item.name) };
      }) : [];
    } catch (error) { return []; }
  }
  function pickerIds(kind) { return selection[kind]; }
  function pickerCatalog(kind) { return catalog[kind]; }
  function pickerNodes(kind) {
    var suffix = kind === "channels" ? "Channels" : "Tags";
    return { suffix: suffix, trigger: byId("rp" + suffix + "Trigger"), dropdown: byId("rp" + suffix + "Dropdown"), search: byId("rp" + suffix + "Search"), options: byId("rp" + suffix + "Options"), summary: byId("rp" + suffix + "Summary") };
  }
  function labelFor(kind, id) {
    var found = pickerCatalog(kind).find(function (item) { return item.id === id; });
    return found ? found.name : id + "（当前不可用）";
  }
  function renderPicker(kind) {
    var nodes = pickerNodes(kind);
    var needle = String(nodes.search.value || "").trim().toLowerCase();
    var options = pickerCatalog(kind).slice();
    pickerIds(kind).forEach(function (id) {
      if (!options.some(function (item) { return item.id === id; })) { options.push({ id: id, name: id + "（当前不可用）" }); }
    });
    options = options.filter(function (item) { return !needle || (item.id + " " + item.name).toLowerCase().indexOf(needle) >= 0; });
    nodes.options.replaceChildren();
    if (!options.length) {
      var empty = document.createElement("p");
      empty.textContent = pickerCatalog(kind).length ? "没有匹配的选项。" : (kind === "channels" ? "渠道管理暂无可用渠道。" : "用户标签管理暂无可用标签。");
      nodes.options.appendChild(empty);
    }
    options.forEach(function (item) {
      var label = document.createElement("label");
      var input = document.createElement("input");
      input.type = "checkbox";
      input.checked = pickerIds(kind).indexOf(item.id) >= 0;
      input.setAttribute("data-rp-option", kind);
      input.setAttribute("data-rp-option-id", item.id);
      label.appendChild(input);
      label.appendChild(document.createTextNode(item.name));
      nodes.options.appendChild(label);
    });
  }
  function updatePickerSummary(kind) {
    var nodes = pickerNodes(kind);
    var labels = pickerIds(kind).map(function (id) { return labelFor(kind, id); });
    nodes.summary.textContent = labels.length ? (labels.length <= 2 ? labels.join("、") : labels.slice(0, 2).join("、") + " 等 " + labels.length + " 项") : (kind === "channels" ? "请选择渠道" : "请选择用户标签");
  }
  function closePicker(kind) {
    var nodes = pickerNodes(kind);
    nodes.dropdown.hidden = true;
    nodes.trigger.setAttribute("aria-expanded", "false");
  }
  function setPickerValues(kind, values) {
    selection[kind] = Array.isArray(values) ? values.map(String) : [];
    updatePickerSummary(kind);
  }
  function syncRestrictionFields() {
    var agentMode = radioValue("rpAgentMode", "unlimited");
    var tagMode = radioValue("rpTagMode", "unlimited");
    var channelMode = agentMode === "excludeChannel" || agentMode === "includeChannel";
    var agentLimitMode = agentMode === "excludeAgent" || agentMode === "includeAgent";
    byId("rpChannelsField").hidden = !channelMode;
    byId("rpAgentsField").hidden = !agentLimitMode;
    byId("rpTagsField").hidden = tagMode === "unlimited";
    if (!channelMode) { closePicker("channels"); }
    if (tagMode === "unlimited") { closePicker("tags"); }
  }
  function renderAgents() {
    var container = byId("rpAgentTokens");
    container.replaceChildren();
    selection.agents.forEach(function (id) {
      var token = document.createElement("span");
      var remove = document.createElement("button");
      token.className = "rp-token";
      token.appendChild(document.createTextNode(id));
      remove.type = "button";
      remove.textContent = "×";
      remove.setAttribute("data-rp-remove-agent", id);
      remove.setAttribute("aria-label", "移除总代 " + id);
      token.appendChild(remove);
      container.appendChild(token);
    });
  }
  function addAgentId() {
    var input = byId("rpAgentInput");
    var value = input.value.trim();
    if (!value) { input.focus(); return; }
    if (selection.agents.indexOf(value) < 0) { selection.agents.push(value); }
    input.value = "";
    renderAgents();
  }
  function syncDevice() {
    var limit = byId("rpSameDeviceLimit");
    limit.parentElement.hidden = limit.disabled = !byId("rpSameDeviceEnabled").checked;
    limit.required = !limit.disabled;
  }
  function syncMonthSummary() {
    var days = all("[data-rp-month]:checked", form).map(function (input) { return input.dataset.rpMonth; });
    byId("rpMonthSummary").textContent = days.length === 31 ? "每月全部日期" : days.length ? days.join("、") + " 日" : "请选择日期";
  }
  function syncLongTerm() {
    var longTerm = byId("rpLongTerm");
    var end = byId("rpEndTime");
    if (longTerm.checked) {
      if (end.value) { end.dataset.longTermFallback = end.value; }
      end.value = "";
    } else if (!end.value) {
      end.value = end.dataset.longTermFallback || "";
    }
    end.disabled = longTerm.checked;
    end.required = !longTerm.checked;
  }
  function syncIndexes() {
    var cards = all("[data-rp-session]", sessionRoot);
    cards.forEach(function (card, index) {
      card.querySelector("[data-rp-session-title]").textContent = "场次 " + (index + 1);
      all("[data-rp-tier]", card).forEach(function (row, tierIndex) {
        row.querySelector("[data-rp-tier-index]").textContent = String(tierIndex + 1);
      });
    });
  }
  function syncSessionCondition(card) {
    var selected = card.querySelector("[data-rp-condition]:checked");
    var unlimited = selected && selected.getAttribute("data-rp-condition") === "unlimited";
    var lookback = card.querySelector(".rp-lookback");
    lookback.hidden = Boolean(unlimited);
    lookback.querySelector("input").disabled = Boolean(unlimited);
    all('[data-rp-tier-field="recharge"], [data-rp-tier-field="validBet"]', card).forEach(function (input) { input.disabled = Boolean(unlimited); });
  }
  function syncSessionConditions() { all("[data-rp-session]", sessionRoot).forEach(syncSessionCondition); }
  function tierRow(tier) {
    var item = tier || {};
    return '<tr data-rp-tier><th scope="row" data-rp-tier-index></th>' +
      '<td><input data-rp-tier-field="recharge" type="number" min="0" step="0.01" value="' + escapeHtml(item.recharge) + '" required aria-label="充值达到"></td>' +
      '<td><input data-rp-tier-field="validBet" type="number" min="0" step="0.01" value="' + escapeHtml(item.validBet) + '" required aria-label="有效投注达到"></td>' +
      '<td><input data-rp-tier-field="min" type="number" min="0" step="0.01" value="' + escapeHtml(item.min) + '" required aria-label="最低奖励金额"></td>' +
      '<td><input data-rp-tier-field="max" type="number" min="0" step="0.01" value="' + escapeHtml(item.max) + '" required aria-label="最高奖励金额"></td>' +
      '<td><input data-rp-tier-field="count" type="number" min="1" step="1" value="' + escapeHtml(item.count) + '" required aria-label="红包数量"></td>' +
      '<td><input data-rp-tier-field="wagerMultiple" type="number" min="0" step="0.01" value="' + escapeHtml(item.wagerMultiple) + '" required aria-label="打码倍数"></td>' +
      '<td><button class="rw-link rw-danger" type="button" data-rp-remove-tier>删除</button></td></tr>';
  }
  function sessionCard(session, index) {
    var item = session || {};
    var id = String(item.id || makeId("session"));
    var mode = item.conditionMode || "any";
    var tiers = Array.isArray(item.tiers) && item.tiers.length ? item.tiers : [{}];
    var rowHtml = tiers.map(tierRow).join("");
    return '<article class="rp-session" data-rp-session data-session-id="' + escapeHtml(id) + '">' +
      '<header class="rp-session-head"><h4 data-rp-session-title>场次 ' + (index + 1) + '</h4><div><button class="rw-button" type="button" data-rp-copy-session>复制场次</button><button type="button" class="rw-button" data-rp-toggle-session aria-expanded="true">收起</button><button class="rw-button rp-danger-button" type="button" data-rp-remove-session>删除场次</button></div></header>' +
      '<div class="rp-session-body" data-rp-session-body><div class="rp-session-fields">' +
      sessionField("startTime", "开始时间", "time", item.startTime, "", true) +
      sessionField("endTime", "结束时间", "time", item.endTime, "", true) +
      sessionField("dailyClaimLimit", "单场领取红包次数", "number", item.dailyClaimLimit, ' min="1" step="1"', true) +
      sessionField("totalDisplay", "场次红包总额展示", "number", item.totalDisplay, ' min="0" step="0.01"', true) +
      sessionField("totalLimit", "场次总金额限制", "number", item.totalLimit, ' min="0" step="0.01"', true) +
      sessionField("singleLimit", "单个红包金额上限", "number", item.singleLimit, ' min="0" step="0.01"', true) +
      '</div><div class="rp-condition-row"><strong>领取条件</strong><div class="rw-choice-row">' +
      conditionRadio(id, "any", "满足任意一个", mode) + conditionRadio(id, "all", "必须全部满足", mode) + conditionRadio(id, "unlimited", "不限制", mode) +
      '</div><label class="rw-field rp-lookback"><span>统计最近天数（含今日）</span><input data-rp-session-field="lookbackDays" type="number" min="1" step="1" value="' + escapeHtml(item.lookbackDays) + '"></label></div>' +
      '<div class="rp-tier-heading"><div><strong>红包档位</strong><span>按行从上到下，取首个命中档位；门槛填 0 表示跳过该项</span></div><button class="rw-button" type="button" data-rp-add-tier>＋ 新增档位</button></div>' +
      '<div class="rw-table-wrap"><table class="rw-table rp-tier-table"><thead><tr><th>#</th><th>充值达到</th><th>有效投注达到</th><th>最低奖励金额</th><th>最高奖励金额</th><th>红包数量</th><th>打码倍数</th><th>操作</th></tr></thead><tbody data-rp-tier-rows>' + rowHtml + '</tbody></table></div></div></article>';
  }
  function sessionField(key, label, type, value, attributes, required) {
    return '<label class="rw-field"><span>' + label + '</span><input data-rp-session-field="' + key + '" type="' + type + '" value="' + escapeHtml(value) + '"' + attributes + (required ? " required" : "") + '></label>';
  }
  function conditionRadio(id, value, label, selected) {
    return '<label><input class="rw-radio" type="radio" name="rpCondition_' + escapeHtml(id) + '" data-rp-condition="' + value + '"' + (selected === value ? " checked" : "") + '>' + label + '</label>';
  }
  function renderSessions(items) {
    var values = Array.isArray(items) && items.length ? items : [{ id: makeId("session"), tiers: [{}] }];
    sessionRoot.innerHTML = values.map(sessionCard).join("");
    syncIndexes();
    syncSessionConditions();
  }
  function renderMonthDays(selected) {
    var selectedValues = Array.isArray(selected) ? selected.map(String) : [];
    byId("rpMonthDays").innerHTML = Array.from({ length: 31 }, function (_, index) {
      var day = String(index + 1);
      return '<label><input type="checkbox" data-rp-month="' + day + '"' + (selectedValues.indexOf(day) >= 0 ? " checked" : "") + '>' + day + ' 日</label>';
    }).join("");
  }
  function collectSession(card) {
    var mode = card.querySelector("[data-rp-condition]:checked");
    var result = { id: card.getAttribute("data-session-id"), conditionMode: mode ? mode.getAttribute("data-rp-condition") : "any", tiers: [] };
    all("[data-rp-session-field]", card).forEach(function (control) { result[control.getAttribute("data-rp-session-field")] = control.value.trim(); });
    result.tiers = all("[data-rp-tier]", card).map(function (row) {
      var tier = {};
      all("[data-rp-tier-field]", row).forEach(function (control) { tier[control.getAttribute("data-rp-tier-field")] = control.value.trim(); });
      return tier;
    });
    return result;
  }
  function collectSessions() {
    return all("[data-rp-session]", sessionRoot).map(collectSession);
  }
  function readCurrentRecord() {
    var agentMode = radioValue("rpAgentMode", "unlimited");
    var tagMode = radioValue("rpTagMode", "unlimited");
    var targetKind = agentMode.indexOf("Agent") >= 0 ? "agents" : (agentMode.indexOf("Channel") >= 0 ? "channels" : selection.activeAgentTarget);
    selection.activeAgentTarget = targetKind;
    return {
      id: campaignId,
      activityId: byId("rpActivityId").value,
      template: "红包雨",
      name: byId("rpName").value.trim(),
      title: byId("rpTitle").value.trim(),
      enabled: radioValue("rpStatus", "enabled") === "enabled",
      agentRestriction: { mode: agentMode, targetType: targetKind, targets: selection[targetKind].slice(), channelTargets: selection.channels.slice(), agentTargets: selection.agents.slice() },
      userTagRestriction: { mode: tagMode, tags: selection.tags.slice() },
      participationApps: all("[data-rp-app]:checked", form).map(function (input) { return input.getAttribute("data-rp-app"); }),
      kycRequired: byId("rpKycRequired").checked,
      sameIpLimit: byId("rpSameIpLimit").value.trim(),
      sameDeviceEnabled: byId("rpSameDeviceEnabled").checked,
      sameDeviceLimit: byId("rpSameDeviceEnabled").checked ? byId("rpSameDeviceLimit").value.trim() : "",
      appType: byId("rpAppType").value,
      turnoverGameType: byId("rpTurnoverGameType").value,
      longTerm: byId("rpLongTerm").checked,
      startTime: byId("rpStartTime").value,
      endTime: byId("rpEndTime").value,
      cycle: { relation: radioValue("rpCycleRelation", "or"), monthDays: all("[data-rp-month]:checked", form).map(function (input) { return input.getAttribute("data-rp-month"); }), weekDays: all("[data-rp-week]:checked", form).map(function (input) { return input.getAttribute("data-rp-week"); }) },
      sessions: collectSessions(),
      description: byId("rpDescription").value,
      updatedAt: new Date().toISOString()
    };
  }
  function numberValue(value) { return value !== "" && Number.isFinite(Number(value)); }
  function fail(message, control) {
    var card = control && control.closest ? control.closest("[data-rp-session]") : null;
    if (card) {
      var body = card.querySelector("[data-rp-session-body]");
      var toggle = card.querySelector("[data-rp-toggle-session]");
      if (body && body.hidden) {
        body.hidden = false;
        toggle.setAttribute("aria-expanded", "true");
        toggle.textContent = "收起";
      }
    }
    showError(message, control);
    return false;
  }
  function validate(record) {
    var apps = all("[data-rp-app]:checked", form);
    var start = byId("rpStartTime");
    var end = byId("rpEndTime");
    var sameIp = byId("rpSameIpLimit");
    if (!record.name) { return fail("请填写活动名称。", byId("rpName")); }
    if (!record.title) { return fail("请填写活动标题。", byId("rpTitle")); }
    if (!record.startTime) { return fail("请选择活动开始时间。", start); }
    if (!record.longTerm && !record.endTime) { return fail("请选择活动结束时间，或勾选长期有效。", end); }
    if (!record.longTerm && record.endTime <= record.startTime) { return fail("活动结束时间须晚于开始时间。", end); }
    if (!apps.length) { return fail("参与活动 APP 至少保留一个端。", form.querySelector("[data-rp-app]")); }
    if (record.agentRestriction.mode !== "unlimited" && !record.agentRestriction.targets.length) { return fail(record.agentRestriction.mode.indexOf("Channel") >= 0 ? "选择代理限制模式后至少选择一个渠道。" : "选择代理限制模式后至少填写一个总代 ID。", record.agentRestriction.mode.indexOf("Channel") >= 0 ? byId("rpChannelsTrigger") : byId("rpAgentInput")); }
    if (record.userTagRestriction.mode !== "unlimited" && !record.userTagRestriction.tags.length) { return fail("选择用户标签限制模式后至少选择一个标签。", byId("rpTagsTrigger")); }
    if (record.sameIpLimit && (!/^\d+$/.test(record.sameIpLimit) || !Number.isSafeInteger(Number(record.sameIpLimit)) || Number(record.sameIpLimit) < 1)) { return fail("同 IP 参与数量限制须为正整数，或留空表示不限制。", sameIp); }
    if (record.sameDeviceEnabled && (!/^\d+$/.test(record.sameDeviceLimit) || !Number.isSafeInteger(Number(record.sameDeviceLimit)) || Number(record.sameDeviceLimit) < 1)) {
      return fail("请填写同设备允许参与的人数，须为正整数。", byId("rpSameDeviceLimit"));
    }
    if (window.ActivityAppTypes && !window.ActivityAppTypes.isValid(record.appType)) { return fail("请选择有效的 APP 类型。", byId("rpAppType")); }
    if (!record.turnoverGameType) { return fail("请选择打码适用游戏类型。", byId("rpTurnoverGameType")); }
    if (!record.sessions.length) { return fail("请至少配置一个红包场次。", byId("rpSessionsSection")); }
    for (var i = 0; i < record.sessions.length; i += 1) {
      var session = record.sessions[i];
      var card = all("[data-rp-session]", sessionRoot)[i];
      var timeStart = card.querySelector('[data-rp-session-field="startTime"]');
      var timeEnd = card.querySelector('[data-rp-session-field="endTime"]');
      if (!session.startTime) { return fail("请填写场次 " + (i + 1) + " 开始时间。", timeStart); }
      if (!session.endTime) { return fail("请填写场次 " + (i + 1) + " 结束时间。", timeEnd); }
      if (session.endTime <= session.startTime) { return fail("场次 " + (i + 1) + " 结束时间须晚于开始时间。", timeEnd); }
      var requiredFields = ["dailyClaimLimit", "totalDisplay", "totalLimit", "singleLimit"];
      for (var f = 0; f < requiredFields.length; f += 1) {
        var key = requiredFields[f];
        var field = card.querySelector('[data-rp-session-field="' + key + '"]');
        var minimum = key === "dailyClaimLimit" ? 1 : 0;
        if (!numberValue(session[key]) || Number(session[key]) < minimum || (key === "dailyClaimLimit" && !Number.isInteger(Number(session[key])))) {
          return fail("请填写有效的场次“" + field.previousElementSibling.textContent + "”。", field);
        }
      }
      if (session.conditionMode !== "unlimited" && (!/^\d+$/.test(session.lookbackDays || "") || Number(session.lookbackDays) < 1)) { return fail("场次 " + (i + 1) + " 统计最近天数须为正整数。", card.querySelector('[data-rp-session-field="lookbackDays"]')); }
      if (!session.tiers.length) { return fail("场次 " + (i + 1) + " 至少配置一个红包档位。", card.querySelector("[data-rp-add-tier]")); }
      for (var t = 0; t < session.tiers.length; t += 1) {
        var tier = session.tiers[t];
        var row = all("[data-rp-tier]", card)[t];
        var tierFields = session.conditionMode === "unlimited" ? ["min", "max", "count", "wagerMultiple"] : ["recharge", "validBet", "min", "max", "count", "wagerMultiple"];
        for (var tf = 0; tf < tierFields.length; tf += 1) {
          var tierKey = tierFields[tf];
          var tierControl = row.querySelector('[data-rp-tier-field="' + tierKey + '"]');
          var minValue = tierKey === "count" ? 1 : 0;
          if (!numberValue(tier[tierKey]) || Number(tier[tierKey]) < minValue || (tierKey === "count" && !Number.isInteger(Number(tier[tierKey])))) { return fail("请填写场次 " + (i + 1) + " 第 " + (t + 1) + " 档的有效数值。", tierControl); }
        }
        if (Number(tier.max) < Number(tier.min)) { return fail("第 " + (t + 1) + " 档最高奖励金额不得小于最低奖励金额。", row.querySelector('[data-rp-tier-field="max"]')); }
        if (Number(tier.max) > Number(session.singleLimit)) { return fail("第 " + (t + 1) + " 档最高奖励金额不得超过本场单个红包金额上限。", row.querySelector('[data-rp-tier-field="max"]')); }
      }
    }
    for (var a = 0; a < record.sessions.length; a += 1) {
      for (var b = a + 1; b < record.sessions.length; b += 1) {
        var left = record.sessions[a];
        var right = record.sessions[b];
        if (left.startTime < right.endTime && right.startTime < left.endTime) { return fail("场次 " + (a + 1) + " 与场次 " + (b + 1) + " 时间重叠，请调整后再保存。", all("[data-rp-session]", sessionRoot)[b].querySelector('[data-rp-session-field="startTime"]')); }
      }
    }
    return true;
  }
  function save() {
    var record = readCurrentRecord();
    var list;
    var index;
    if (recordMissing) { showError("未找到要编辑的红包雨活动，请从活动列表重新进入。"); return; }
    if (!validate(record)) { return; }
    try { list = records(); }
    catch (error) { showError("红包雨活动数据读取失败，无法保存。请检查浏览器本地存储后重试。"); return; }
    index = list.findIndex(function (item) { return item && item.id === record.id; });
    if (index < 0) { list.unshift(record); } else { list[index] = record; }
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); }
    catch (error) { showError("红包雨活动保存失败，请检查浏览器存储权限或剩余空间后重试。"); return; }
    showStatus("已保存 · 已开启场次沿用开场配置，修改从下一场生效");
  }
  function oldSessionFromRecord(record) {
    if (Array.isArray(record.sessions) && record.sessions.length) { return record.sessions; }
    var oldTiers = Array.isArray(record.tiers) ? record.tiers : [];
    var oldRanges = Array.isArray(record.timeRanges) ? record.timeRanges : [];
    if (!oldRanges.length) {
      return [{ id: makeId("session"), dailyClaimLimit: record.dailyClaimLimit, totalDisplay: record.totalDisplay, totalLimit: record.totalLimit, singleLimit: record.singleLimit, conditionMode: record.conditionMode === "不限制" ? "unlimited" : (record.conditionMode === "必须全部满足" ? "all" : "any"), lookbackDays: record.lookbackDays, tiers: oldTiers.map(function (tier) { return Object.assign({}, tier, { wagerMultiple: tier.wagerMultiple == null ? (record.wagerMultiple == null ? "" : String(record.wagerMultiple)) : String(tier.wagerMultiple) }); }) }];
    }
    return oldRanges.map(function (range) {
      return {
        id: makeId("session"), startTime: range.start, endTime: range.end,
        dailyClaimLimit: record.dailyClaimLimit, totalDisplay: record.totalDisplay, totalLimit: record.totalLimit,
        singleLimit: record.singleLimit, conditionMode: record.conditionMode === "不限制" ? "unlimited" : (record.conditionMode === "必须全部满足" ? "all" : "any"),
        lookbackDays: record.lookbackDays,
        tiers: oldTiers.map(function (tier) { return { recharge: tier.recharge, validBet: tier.validBet, min: tier.min, max: tier.max, count: tier.count, wagerMultiple: tier.wagerMultiple == null ? (record.wagerMultiple == null ? "" : String(record.wagerMultiple)) : String(tier.wagerMultiple) }; })
      };
    });
  }
  function migrate(record) {
    var cycle = record.cycle || {};
    var agent = record.agentRestriction || {};
    var tags = record.userTagRestriction || {};
    var monthDays = Array.isArray(cycle.monthDays) ? cycle.monthDays : (Array.isArray(record.monthDays) ? record.monthDays : []);
    var weekDays = Array.isArray(cycle.weekDays) ? cycle.weekDays : (Array.isArray(record.weekDays) ? record.weekDays : []);
    return {
      id: record.id,
      activityId: record.activityId || record.id,
      name: record.name || "",
      title: record.title || record.name || "",
      enabled: record.enabled !== false,
      agentRestriction: { mode: agent.mode || "unlimited", targetType: agent.targetType || (String(agent.mode || "").indexOf("Agent") >= 0 ? "agents" : "channels"), targets: Array.isArray(agent.targets) ? agent.targets.map(String) : [], channelTargets: Array.isArray(agent.channelTargets) ? agent.channelTargets.map(String) : [], agentTargets: Array.isArray(agent.agentTargets) ? agent.agentTargets.map(String) : [] },
      userTagRestriction: { mode: tags.mode || "unlimited", tags: Array.isArray(tags.tags) ? tags.tags.map(String) : [] },
      participationApps: Array.isArray(record.participationApps) ? record.participationApps : ["ios", "android", "pc"],
      kycRequired: record.kycRequired === true,
      sameIpLimit: record.sameIpLimit == null ? "" : String(record.sameIpLimit),
      sameDeviceEnabled: record.sameDeviceEnabled === true,
      sameDeviceLimit: record.sameDeviceLimit == null ? "" : String(record.sameDeviceLimit),
      appType: record.appType || "",
      turnoverGameType: record.turnoverGameType || "",
      longTerm: record.longTerm == null ? !(record.startTime && record.endTime) : record.longTerm === true,
      startTime: record.startTime || "",
      endTime: record.endTime || "",
      cycle: { relation: cycle.relation || record.cycleRelation || "or", monthDays: monthDays.map(String), weekDays: weekDays.map(String) },
      sessions: oldSessionFromRecord(record),
      description: record.description || ""
    };
  }
  function loadRecord() {
    var record;
    try { record = editId ? records().find(function (item) { return item && item.id === editId; }) : null; }
    catch (error) {
      recordMissing = Boolean(editId);
      showError("红包雨活动数据读取失败，请检查浏览器本地存储后重试。");
      return;
    }
    if (!record) {
      renderSessions([{ id: "session-initial", tiers: [{}] }]);
      if (editId) {
        recordMissing = true;
        showError("未找到要编辑的红包雨活动，请从活动列表重新进入。");
      }
      return;
    }
    record = migrate(record);
    campaignId = record.id;
    byId("rpActivityId").value = record.activityId || record.id;
    byId("rpName").value = record.name;
    byId("rpTitle").value = record.title;
    setRadio("rpStatus", record.enabled ? "enabled" : "disabled");
    setRadio("rpAgentMode", record.agentRestriction.mode);
    setRadio("rpTagMode", record.userTagRestriction.mode);
    selection.activeAgentTarget = record.agentRestriction.targetType || (record.agentRestriction.mode.indexOf("Agent") >= 0 ? "agents" : "channels");
    selection.agents = record.agentRestriction.agentTargets.length ? record.agentRestriction.agentTargets.slice() : (selection.activeAgentTarget === "agents" ? record.agentRestriction.targets.slice() : []);
    setPickerValues("channels", record.agentRestriction.channelTargets.length ? record.agentRestriction.channelTargets : (selection.activeAgentTarget === "channels" ? record.agentRestriction.targets : []));
    setPickerValues("tags", record.userTagRestriction.tags);
    all("[data-rp-app]", form).forEach(function (input) { input.checked = record.participationApps.indexOf(input.getAttribute("data-rp-app")) >= 0; });
    byId("rpKycRequired").checked = record.kycRequired;
    byId("rpSameIpLimit").value = record.sameIpLimit;
    byId("rpSameDeviceEnabled").checked = record.sameDeviceEnabled;
    byId("rpSameDeviceLimit").value = record.sameDeviceLimit;
    byId("rpStartTime").value = record.startTime;
    byId("rpEndTime").value = record.endTime;
    byId("rpLongTerm").checked = record.longTerm;
    byId("rpTurnoverGameType").value = record.turnoverGameType;
    if (window.ActivityAppTypes) { window.ActivityAppTypes.populateSelect(byId("rpAppType"), record.appType); }
    else { byId("rpAppType").value = record.appType; }
    setRadio("rpCycleRelation", record.cycle.relation);
    renderMonthDays(record.cycle.monthDays);
    all("[data-rp-week]", form).forEach(function (input) { input.checked = record.cycle.weekDays.indexOf(input.getAttribute("data-rp-week")) >= 0; });
    byId("rpDescription").value = record.description;
    renderSessions(record.sessions);
    renderAgents();
    syncRestrictionFields();
    syncLongTerm();
  }
  function copyId() {
    var input = byId("rpActivityId");
    var status = byId("rpCopyStatus");
    function fallback() {
      input.focus(); input.select();
      try { status.textContent = document.execCommand("copy") ? "已复制活动 ID" : "请手动复制活动 ID"; }
      catch (error) { status.textContent = "请手动复制活动 ID"; }
    }
    if (window.navigator.clipboard && window.isSecureContext) { window.navigator.clipboard.writeText(campaignId).then(function () { status.textContent = "已复制活动 ID"; }, fallback); }
    else { fallback(); }
  }
  function cancel() { window.location.href = "优惠活动列表.html"; }
  function closeDeleteModal() {
    byId("rpDeleteModal").hidden = true;
    document.body.classList.remove("red-packet-delete-open");
    pendingSessionId = "";
    if (pendingDeleteTrigger && document.contains(pendingDeleteTrigger)) { pendingDeleteTrigger.focus(); }
    pendingDeleteTrigger = null;
  }
  function askDeleteSession(card, trigger) {
    pendingSessionId = card.getAttribute("data-session-id");
    pendingDeleteTrigger = trigger;
    byId("rpDeleteMessage").textContent = "确认删除“" + card.querySelector("[data-rp-session-title]").textContent + "”及其场次配置？";
    document.body.classList.add("red-packet-delete-open");
    byId("rpDeleteModal").hidden = false;
    byId("rpDeleteModal").querySelector("[data-rp-delete-cancel]").focus();
  }
  function bind() {
    if (!form || !sessionRoot || form.getAttribute("data-rp-bound") === "true") { return; }
    form.setAttribute("data-rp-bound", "true");
    var nav = byId("rpJump");
    var panel = form.closest(".panel_state");
    var links = all("[data-rp-jump]", nav);
    function syncJump() {
      if (!panel.clientHeight) { return; }
      var atEnd = panel.scrollTop > 0 && panel.scrollTop + panel.clientHeight >= panel.scrollHeight - 1;
      var inSessions = byId("rpSessionsSection").getBoundingClientRect().top <= nav.getBoundingClientRect().bottom + 18;
      var current = atEnd || inSessions ? "rpSessionsSection" : "rpBasicSection";
      links.forEach(function (link) {
        if (link.dataset.rpJump === current) { link.setAttribute("aria-current", "location"); }
        else { link.removeAttribute("aria-current"); }
      });
    }
    nav.addEventListener("click", function (event) {
      var button = event.target.closest("[data-rp-jump]");
      if (button) { byId(button.dataset.rpJump).scrollIntoView({ block: "start" }); }
    });
    panel.addEventListener("scroll", syncJump, { passive: true });
    if (window.ResizeObserver) {
      var observer = new window.ResizeObserver(syncJump);
      observer.observe(form);
      observer.observe(panel);
    }
    byId("rpActivityId").value = campaignId;
    catalog.channels = sharedChannels();
    catalog.tags = sharedTags();
    if (window.ActivityAppTypes) { window.ActivityAppTypes.populateSelect(byId("rpAppType"), ""); }
    setPickerValues("channels", []);
    setPickerValues("tags", []);
    renderMonthDays([]);
    renderSessions([{ id: "session-initial", tiers: [{}] }]);
    loadRecord();
    syncDevice();
    syncMonthSummary();
    byId("rpSameDeviceEnabled").addEventListener("change", syncDevice);
    var dates = form.querySelector(".rp-dates");
    document.addEventListener("click", function (event) {
      if (!dates.contains(event.target)) { dates.open = false; }
    });
    dates.addEventListener("keydown", function (event) {
      if (event.key === "Escape") { dates.open = false; byId("rpMonthSummary").focus(); }
    });

    form.addEventListener("submit", function (event) { event.preventDefault(); save(); });
    form.addEventListener("input", function () { if (!byId("rpError").hidden) { showError(""); } byId("rpSaveStatus").hidden = true; });
    form.addEventListener("change", function (event) {
      if (!byId("rpError").hidden) { showError(""); }
      byId("rpSaveStatus").hidden = true;
      if (event.target.matches("[data-rp-month]")) { syncMonthSummary(); }
      if (event.target.matches("[data-rp-condition]")) { syncSessionCondition(event.target.closest("[data-rp-session]")); }
    });
    all('input[name="rpAgentMode"]', form).forEach(function (input) { input.addEventListener("change", function () {
      if (input.value.indexOf("Agent") >= 0) { selection.activeAgentTarget = "agents"; }
      if (input.value.indexOf("Channel") >= 0) { selection.activeAgentTarget = "channels"; }
      syncRestrictionFields();
    }); });
    all('input[name="rpTagMode"]', form).forEach(function (input) { input.addEventListener("change", syncRestrictionFields); });
    byId("rpLongTerm").addEventListener("change", syncLongTerm);
    ["channels", "tags"].forEach(function (kind) {
      var nodes = pickerNodes(kind);
      nodes.trigger.addEventListener("click", function () {
        var open = nodes.dropdown.hidden;
        all(".rw-picker-dropdown", form).forEach(function (dropdown) { dropdown.hidden = true; });
        all(".rw-picker-trigger", form).forEach(function (trigger) { trigger.setAttribute("aria-expanded", "false"); });
        nodes.dropdown.hidden = !open;
        nodes.trigger.setAttribute("aria-expanded", String(open));
        if (open) { renderPicker(kind); nodes.search.focus(); }
      });
      nodes.search.addEventListener("input", function () { renderPicker(kind); });
      nodes.options.addEventListener("change", function (event) {
        var input = event.target.closest("[data-rp-option]");
        if (!input) { return; }
        var id = input.getAttribute("data-rp-option-id");
        if (input.checked && selection[kind].indexOf(id) < 0) { selection[kind].push(id); }
        if (!input.checked) { selection[kind] = selection[kind].filter(function (value) { return value !== id; }); }
        updatePickerSummary(kind);
      });
    });
    all("[data-rp-picker-done]", form).forEach(function (button) { button.addEventListener("click", function () { closePicker(button.getAttribute("data-rp-picker-done")); }); });

    form.addEventListener("click", function (event) {
      var target = event.target.closest("button");
      var card;
      if (!target) { return; }
      if (target.matches("[data-rp-add-session],[data-rp-copy-session],[data-rp-add-tier],[data-rp-remove-tier],[data-rp-delete-confirm],[data-rp-month-tool],[data-rp-add-agent],[data-rp-remove-agent]")) {
        showError("");
        byId("rpSaveStatus").hidden = true;
      }
      if (target.hasAttribute("data-rp-copy-id")) { copyId(); }
      else if (target.hasAttribute("data-rp-cancel")) { cancel(); }
      else if (target.hasAttribute("data-rp-add-agent")) { addAgentId(); }
      else if (target.hasAttribute("data-rp-remove-agent")) { selection.agents = selection.agents.filter(function (value) { return value !== target.getAttribute("data-rp-remove-agent"); }); renderAgents(); }
      else if (target.matches("[data-rp-add-session],[data-rp-copy-session]")) {
        var next = target.hasAttribute("data-rp-copy-session") ? collectSession(target.closest("[data-rp-session]")) : { tiers: [{}] };
        next.id = makeId("session");
        next.startTime = next.endTime = "";
        sessionRoot.insertAdjacentHTML("beforeend", sessionCard(next, sessionRoot.children.length));
        card = sessionRoot.lastElementChild;
        syncSessionCondition(card);
        syncIndexes();
        card.scrollIntoView({ block: "nearest" });
        card.querySelector('[data-rp-session-field="startTime"]').focus();
      }
      else if (target.hasAttribute("data-rp-toggle-session")) {
        card = target.closest("[data-rp-session]");
        var body = card.querySelector("[data-rp-session-body]");
        body.hidden = !body.hidden;
        target.setAttribute("aria-expanded", String(!body.hidden));
        target.textContent = body.hidden ? "展开" : "收起";
      } else if (target.hasAttribute("data-rp-remove-session")) { askDeleteSession(target.closest("[data-rp-session]"), target); }
      else if (target.hasAttribute("data-rp-add-tier")) {
        card = target.closest("[data-rp-session]");
        card.querySelector("[data-rp-tier-rows]").insertAdjacentHTML("beforeend", tierRow({}));
        syncSessionCondition(card);
        syncIndexes();
      } else if (target.hasAttribute("data-rp-remove-tier")) { target.closest("[data-rp-tier]").remove(); syncIndexes(); }
      else if (target.hasAttribute("data-rp-delete-cancel")) { closeDeleteModal(); }
      else if (target.hasAttribute("data-rp-delete-confirm")) {
        card = all("[data-rp-session]", sessionRoot).find(function (item) { return item.getAttribute("data-session-id") === pendingSessionId; });
        if (card) { card.remove(); }
        closeDeleteModal();
        syncIndexes();
      } else if (target.hasAttribute("data-rp-month-tool")) {
        var monthMode = target.getAttribute("data-rp-month-tool");
        all("[data-rp-month]", form).forEach(function (input) { if (monthMode === "all") { input.checked = true; } else if (monthMode === "clear") { input.checked = false; } else { input.checked = !input.checked; } });
        syncMonthSummary();
      }
    });
    byId("rpAgentInput").addEventListener("keydown", function (event) { if (event.key === "Enter") { event.preventDefault(); addAgentId(); } });
    byId("rpDeleteModal").addEventListener("click", function (event) { if (event.target === byId("rpDeleteModal")) { closeDeleteModal(); } });
    document.addEventListener("keydown", function (event) { if (event.key === "Escape" && !byId("rpDeleteModal").hidden) { closeDeleteModal(); } });
    document.addEventListener("click", function (event) {
      if (!event.target.closest(".rp-editor .rw-picker")) { closePicker("channels"); closePicker("tags"); }
    });
    [byId("u4"), byId("u5"), byId("u1")].forEach(function (button, index) {
      if (!button) { return; }
      button.addEventListener("click", function (event) {
        if (!document.body.classList.contains("red-packet-template-active")) { return; }
        event.preventDefault();
        event.stopImmediatePropagation();
        if (index === 0) { save(); } else { cancel(); }
      }, true);
    });
  }

  if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", bind); }
  else { bind(); }
})(window, document);
