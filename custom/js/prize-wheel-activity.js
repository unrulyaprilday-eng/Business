(function () {
  "use strict";

  var STORAGE_KEY = "promoRewardWheelActivities";
  var CHANNEL_CONFIG_KEY = "business.channel-management.v1";
  var COUPON_STORAGE_KEY = "business-ticket-coupons-v1";
  var query = new URLSearchParams(window.location.search);
  var editId = query.get("rewardWheelId");
  var campaignId = editId || makeId("reward-wheel");
  var editor = document.getElementById("prizeWheelEditor");
  var form = document.getElementById("luckyWheelActivityForm");
  var taskRows = document.getElementById("pwTaskRows");
  var giftRows = document.getElementById("pwTaskGiftRows");
  var prizeRows = document.getElementById("pwPrizeRows");
  var PRIZE_SLOT_COUNT = 12;
  var taskTemplate;
  var giftTemplate;
  var prizeTemplate;
  var selection = { channels: [], tags: [] };
  var catalog = { channels: [], tags: [] };
  var couponCatalog = [];
  var localeDrafts = { en: "", pt: "", es: "" };
  var activeLocale = "en";
  var invalidEdit = false;
  var taskNames = { turnover: "流水任务", deposit: "充值任务", invite: "邀请任务" };
  var taskConditions = {
    turnover: { condition: "累计有效投注金额", unit: "活动币种", min: "0.01", step: "0.01", placeholder: "请输入金额" },
    deposit: { condition: "累计成功充值金额", unit: "活动币种", min: "0.01", step: "0.01", placeholder: "请输入金额" },
    invite: { condition: "有效邀请人数", unit: "人", min: "1", step: "1", placeholder: "请输入人数" }
  };
  var scopeOptions = {
    vendor: [["pg", "PG Soft"], ["jili", "JILI"], ["pragmatic", "Pragmatic Play"]],
    gameType: [["slots", "电子"], ["chess", "棋牌"], ["fishing", "捕鱼"], ["sports", "体育"]],
    gameId: [["g1001", "G1001"], ["g1002", "G1002"], ["g1003", "G1003"]]
  };
  var defaultWheelDescription = "<ol><li>Complete tasks and claim additional draws; each task tier can be claimed once per configured draw cycle.</li><li>Free draws reset according to the selected activity cycle.</li><li>Rewards are credited immediately. Unclaimed task draws expire and unused draws are cleared when the activity ends.</li></ol>";

  function byId(id) { return document.getElementById(id); }
  function all(selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); }
  function active() {
    var select = byId("u3012_input");
    return Boolean(select && select.value === "\u5956\u52b1\u8f6c\u76d8");
  }
  function makeId(prefix) {
    if (window.crypto && typeof window.crypto.randomUUID === "function") { return window.crypto.randomUUID(); }
    return (prefix || "pw") + "-" + Date.now() + "-" + Math.random().toString(36).slice(2, 10);
  }
  function records() {
    var raw = window.localStorage.getItem(STORAGE_KEY);
    var value = raw === null ? [] : JSON.parse(raw);
    if (!Array.isArray(value) || value.some(function (item) { return !item || typeof item !== "object" || typeof item.id !== "string" || !item.id; })) {
      throw new Error("Invalid Prize Wheel records");
    }
    return value;
  }
  function readCoupons() {
    try {
      var value = JSON.parse(window.localStorage.getItem(COUPON_STORAGE_KEY) || "[]");
      if (!Array.isArray(value)) { return []; }
      return value.filter(function (coupon) {
        return coupon && typeof coupon.id === "string" && coupon.id && coupon.enabled !== false;
      });
    } catch (error) { return []; }
  }
  function couponDescription(coupon) {
    if (coupon.type === "recharge_fixed") { return "充值满 " + (coupon.rechargeThreshold || 0) + " 赠 " + (coupon.fixedBonus || 0); }
    if (coupon.type === "recharge_percent") { return "充值赠 " + (coupon.bonusRate || 0) + "%，上限 " + (coupon.maxBonus || 0); }
    return "优惠券";
  }
  function couponOptionLabel(coupon) {
    return (coupon.name || coupon.id || "未命名优惠券") + "（" + couponDescription(coupon) + "）";
  }
  function ensurePrizeCouponSelect(row) {
    var select = row.querySelector("[data-pw-prize-coupon]");
    if (!select) {
      select = document.createElement("select");
      select.setAttribute("data-pw-prize-coupon", "");
      select.setAttribute("aria-label", "选择优惠券");
      row.querySelector("[data-pw-prize-value]").parentNode.appendChild(select);
    }
    return select;
  }
  function populatePrizeCoupons(row, selectedId, snapshot) {
    var select = ensurePrizeCouponSelect(row);
    var choices = couponCatalog.slice();
    if (snapshot && selectedId && !choices.some(function (coupon) { return coupon.id === selectedId; })) {
      choices.push(Object.assign({}, snapshot, { id: selectedId }));
    }
    select.replaceChildren();
    var placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = couponCatalog.length ? "请选择优惠券" : "暂无可用优惠券，请先配置";
    select.appendChild(placeholder);
    choices.forEach(function (coupon) {
      var option = document.createElement("option");
      option.value = coupon.id;
      var available = couponCatalog.some(function (current) { return current.id === coupon.id; });
      option.textContent = couponOptionLabel(coupon) + (available ? "" : "（当前不可用，保留原配置）");
      select.appendChild(option);
    });
    select.value = selectedId || "";
    select.disabled = choices.length === 0;
    row._pwCouponSnapshot = snapshot || null;
  }
  function selectedPrizeCoupon(row) {
    var select = ensurePrizeCouponSelect(row);
    var id = select.value;
    if (!id) { return null; }
    return couponCatalog.find(function (coupon) { return coupon.id === id; }) ||
      (row._pwCouponSnapshot && row._pwCouponSnapshot.id === id ? row._pwCouponSnapshot : null);
  }
  function showError(message, control) {
    var node = byId("luckyWheelError");
    if (!node) { return; }
    node.textContent = message;
    node.hidden = !message;
    if (message) {
      node.scrollIntoView({ block: "nearest" });
      if (control && typeof control.focus === "function") { control.focus(); }
    }
  }
  function clearError() { if (!invalidEdit) { showError(""); } }
  function copyActivityId() {
    var input = byId("pwActivityId");
    var status = byId("pwCopyStatus");
    function fallbackCopy() {
      input.focus(); input.select();
      var copied = false;
      try { copied = document.execCommand("copy"); } catch (error) { copied = false; }
      status.textContent = copied ? "已复制活动 ID" : "请手动复制活动 ID";
    }
    if (window.navigator.clipboard && window.isSecureContext) {
      window.navigator.clipboard.writeText(campaignId).then(function () { status.textContent = "已复制活动 ID"; }, fallbackCopy);
    } else { fallbackCopy(); }
  }
  function radioValue(name, fallback) {
    var selected = document.querySelector('input[name="' + name + '"]:checked');
    return selected ? selected.value : fallback;
  }
  function setRadio(name, value) {
    all('input[name="' + name + '"]').forEach(function (input) { input.checked = input.value === value; });
  }
  function syncMode() {
    if (!editor) { return; }
    editor.hidden = !active();
    if (active() && !editId) {
      var description = byId("luckyWheelDescription");
      if (description && /Extra Multiplier Wheel/.test(description.textContent || "")) {
        description.innerHTML = defaultWheelDescription;
      }
    }
  }
  function syncLongTerm() {
    var longTerm = byId("pwLongTerm");
    var endTime = byId("pwEndTime");
    if (!longTerm || !endTime) { return; }
    if (longTerm.checked) {
      if (endTime.value) { endTime.dataset.longTermFallback = endTime.value; }
      endTime.value = "";
    } else if (!endTime.value) {
      endTime.value = endTime.dataset.longTermFallback || "";
    }
    endTime.disabled = longTerm.checked;
    endTime.required = !longTerm.checked;
  }
  function sharedChannels() {
    try {
      var config = JSON.parse(window.localStorage.getItem(CHANNEL_CONFIG_KEY) || "null");
      return config && Array.isArray(config.channels) ? config.channels.filter(function (item) {
        return item && typeof item.id === "string" && typeof item.name === "string" && item.status !== "disabled" && item.enabled !== false;
      }).map(function (item) { return { id: String(item.id), name: item.name + (item.code ? "（" + item.code + "）" : "") }; }) : [];
    } catch (error) { return []; }
  }
  function sharedTags() {
    try {
      var store = window.MemberTagStore;
      var tags = store && typeof store.getTags === "function" ? store.getTags() : [];
      return Array.isArray(tags) ? tags.filter(function (item) {
        return item && typeof item.id === "string" && typeof item.name === "string" && item.enabled !== false;
      }).map(function (item) { return { id: String(item.id), name: item.name }; }) : [];
    } catch (error) { return []; }
  }
  function optionName(kind, id) {
    var found = catalog[kind].find(function (item) { return item.id === id; });
    return found ? found.name : id + "（当前不可用）";
  }
  function selectionSummary(kind) {
    var suffix = kind === "channels" ? "Channels" : "Tags";
    var labels = selection[kind].map(function (id) { return optionName(kind, id); });
    byId("pw" + suffix + "Summary").textContent = labels.length ? labels.join("、") : (kind === "channels" ? "请选择渠道" : "请选择用户标签");
  }
  function renderPicker(kind, queryText) {
    var suffix = kind === "channels" ? "Channels" : "Tags";
    var list = byId("pw" + suffix + "Options");
    var term = String(queryText || "").trim().toLowerCase();
    var options = catalog[kind].slice();
    selection[kind].forEach(function (id) {
      if (!options.some(function (item) { return item.id === id; })) { options.push({ id: id, name: id + "（当前不可用）" }); }
    });
    options = options.filter(function (item) { return !term || (item.id + " " + item.name).toLowerCase().indexOf(term) >= 0; });
    list.replaceChildren();
    if (!options.length) {
      var empty = document.createElement("p");
      empty.textContent = catalog[kind].length ? "没有匹配的选项。" : (kind === "channels" ? "渠道管理暂无可用渠道。" : "用户标签管理暂无可用标签。");
      list.appendChild(empty);
      return;
    }
    options.forEach(function (item) {
      var label = document.createElement("label");
      var checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = selection[kind].indexOf(item.id) >= 0;
      checkbox.setAttribute("data-pw-option", kind);
      checkbox.setAttribute("data-pw-option-id", item.id);
      label.appendChild(checkbox);
      label.appendChild(document.createTextNode(item.name));
      list.appendChild(label);
    });
  }
  function closePicker(kind) {
    var suffix = kind === "channels" ? "Channels" : "Tags";
    byId("pw" + suffix + "Dropdown").hidden = true;
    byId("pw" + suffix + "Trigger").setAttribute("aria-expanded", "false");
  }
  function syncRestrictionFields() {
    var agentMode = radioValue("pwAgentMode", "unlimited");
    var tagMode = radioValue("pwTagMode", "unlimited");
    byId("pwChannelsField").hidden = agentMode === "unlimited";
    byId("pwTagsField").hidden = tagMode === "unlimited";
    if (agentMode === "unlimited") { closePicker("channels"); }
    if (tagMode === "unlimited") { closePicker("tags"); }
  }
  function setPickerSelection(kind, values) {
    selection[kind] = Array.isArray(values) ? values.map(String) : [];
    selectionSummary(kind);
  }
  function setSelectOptions(select, options, value) {
    select.replaceChildren();
    options.forEach(function (option) {
      var node = document.createElement("option");
      node.value = option[0];
      node.textContent = option[1];
      select.appendChild(node);
    });
    if (options.some(function (option) { return option[0] === String(value); })) { select.value = String(value); }
  }
  function syncTaskRow(row, reset) {
    var type = row.querySelector("[data-pw-task-select]").value;
    var condition = taskConditions[type] || taskConditions.turnover;
    var limit = row.querySelector("[data-pw-limit]");
    var scope = row.querySelector("[data-pw-scope]");
    var threshold = row.querySelector("[data-pw-threshold]");
    row.setAttribute("data-pw-task-type", type);
    row.querySelector("[data-pw-condition]").textContent = condition.condition;
    row.querySelector("[data-pw-unit]").textContent = condition.unit;
    threshold.min = condition.min;
    threshold.step = condition.step;
    threshold.placeholder = condition.placeholder;
    threshold.setAttribute("aria-label", taskNames[type] + condition.condition + "门槛");
    if (type === "turnover") {
      setSelectOptions(limit, [["all", "不限"], ["vendor", "按厂商"], ["gameType", "按游戏类型"], ["gameId", "按游戏 ID"]], reset ? "all" : limit.value);
      limit.disabled = false;
      limit.setAttribute("aria-label", "流水任务统计限制");
      var choices = scopeOptions[limit.value] || [];
      if (limit.value === "all") {
        setSelectOptions(scope, [["all", "所有有效投注"]], "all");
        scope.disabled = true;
      } else {
        setSelectOptions(scope, choices, reset ? choices[0][0] : scope.value);
        scope.disabled = false;
      }
      scope.setAttribute("aria-label", "流水任务统计范围");
    } else if (type === "deposit") {
      setSelectOptions(limit, [["success", "成功充值"]], "success");
      setSelectOptions(scope, [["currency", "按当前活动币种统计"]], "currency");
      limit.disabled = true;
      scope.disabled = true;
    } else {
      setSelectOptions(limit, [["inviteRule", "邀请规则"]], "inviteRule");
      setSelectOptions(scope, [["effective", "有效邀请人数"], ["allInvites", "邀请人数"]], reset ? "effective" : scope.value);
      limit.disabled = true;
      scope.disabled = false;
    }
    row.setAttribute("data-pw-task-id", row.getAttribute("data-pw-task-id") || makeId("task"));
    if (reset) { threshold.value = ""; }
  }
  function currentGiftValues() {
    var values = Object.create(null);
    all("[data-pw-gift-row]", giftRows).forEach(function (row) {
      values[row.getAttribute("data-pw-gift-type")] = row.querySelector("[data-pw-gift-count]").value;
    });
    return values;
  }
  function renderGiftRows(values) {
    var types = all("[data-pw-task-row]", taskRows).map(function (row) { return row.querySelector("[data-pw-task-select]").value; });
    giftRows.replaceChildren();
    if (!types.length) {
      var empty = document.createElement("tr");
      var cell = document.createElement("td");
      cell.colSpan = 2;
      cell.textContent = "暂无任务，请先添加参与次数任务。";
      empty.appendChild(cell);
      giftRows.appendChild(empty);
      return;
    }
    types.forEach(function (type) {
      var row = giftTemplate.cloneNode(true);
      row.setAttribute("data-pw-gift-type", type);
      row.querySelector("th").textContent = taskNames[type];
      row.querySelector("[data-pw-gift-count]").value = values[type] == null ? "" : values[type];
      row.querySelector("[data-pw-gift-count]").setAttribute("aria-label", taskNames[type] + "赠送次数");
      giftRows.appendChild(row);
    });
  }
  function syncTaskRows(preservedGifts) {
    var rows = all("[data-pw-task-row]", taskRows);
    var used = rows.map(function (row) { return row.querySelector("[data-pw-task-select]").value; });
    rows.forEach(function (row, index) {
      syncTaskRow(row, false);
      var select = row.querySelector("[data-pw-task-select]");
      all("option", select).forEach(function (option) {
        option.disabled = option.value !== select.value && used.indexOf(option.value) >= 0;
      });
      row.querySelector("[data-pw-remove-task]").disabled = rows.length <= 1;
      row.querySelector("[data-pw-remove-task]").setAttribute("aria-label", "删除" + taskNames[select.value]);
      row.setAttribute("data-row-number", String(index + 1));
    });
    var add = editor.querySelector("[data-pw-add-task]");
    if (add) { add.disabled = rows.length >= 3; }
    renderGiftRows(preservedGifts || currentGiftValues());
  }
  function newTaskRow(type) {
    var row = taskTemplate.cloneNode(true);
    row.querySelector("[data-pw-task-select]").value = type;
    row.querySelector("[data-pw-threshold]").value = "";
    syncTaskRow(row, true);
    return row;
  }
  function taskGiftMap() {
    var values = Object.create(null);
    all("[data-pw-gift-row]", giftRows).forEach(function (row) {
      var type = row.getAttribute("data-pw-gift-type");
      values[type] = row.querySelector("[data-pw-gift-count]").value.trim();
    });
    return values;
  }
  function renderTaskRules(source, gifts) {
    var rows = taskRows.querySelectorAll("[data-pw-task-row]");
    var fallback = source && source.length ? source : [];
    if (!fallback.length) {
      syncTaskRows(gifts);
      return;
    }
    var values = [];
    fallback.slice(0, 3).forEach(function (task) {
      if (!task || !taskConditions[task.type]) { return; }
      values.push(task);
    });
    if (!values.length) { syncTaskRows(gifts); return; }
    taskRows.replaceChildren();
    values.forEach(function (task) {
      var row = newTaskRow(task.type);
      row.setAttribute("data-pw-task-id", task.id || makeId("task"));
      row.querySelector("[data-pw-threshold]").value = task.threshold == null ? "" : task.threshold;
      row.querySelector("[data-pw-limit]").value = task.statisticLimit || task.limit || (task.type === "turnover" ? "all" : "");
      syncTaskRow(row, false);
      row.querySelector("[data-pw-scope]").value = task.statisticScope || task.scope || row.querySelector("[data-pw-scope]").value;
      taskRows.appendChild(row);
      if (task.giftChances != null && gifts[task.type] == null) { gifts[task.type] = String(task.giftChances); }
    });
    syncTaskRows(gifts);
  }
  function collectTasks() {
    var gifts = taskGiftMap();
    var seen = Object.create(null);
    var result = [];
    var failure = null;
    all("[data-pw-task-row]", taskRows).forEach(function (row, index) {
      var select = row.querySelector("[data-pw-task-select]");
      var type = select.value;
      var thresholdInput = row.querySelector("[data-pw-threshold]");
      var threshold = thresholdInput.value.trim();
      var giftInput = giftRows.querySelector('[data-pw-gift-row][data-pw-gift-type="' + type + '"] [data-pw-gift-count]');
      var gift = giftInput ? giftInput.value.trim() : "";
      var numeric = Number(threshold);
      var isInvite = type === "invite";
      if (seen[type] && !failure) { failure = { message: "每种任务只能配置一行。", control: select }; }
      seen[type] = true;
      if (!failure && (!threshold || !Number.isFinite(numeric) || numeric <= 0 || numeric > Number.MAX_SAFE_INTEGER || (isInvite && (!/^\d+$/.test(threshold) || !Number.isSafeInteger(numeric))))) {
        failure = { message: taskNames[type] + "达标值" + (isInvite ? "须为正整数。" : "须大于 0。"), control: thresholdInput };
      }
      if (!failure && (!gift || !/^\d+$/.test(gift) || !Number.isSafeInteger(Number(gift)) || Number(gift) <= 0)) {
        failure = { message: taskNames[type] + "赠送次数须为正整数。", control: giftInput };
      }
      result.push({
        id: row.getAttribute("data-pw-task-id") || makeId("task"),
        type: type,
        threshold: threshold,
        statisticLimit: row.querySelector("[data-pw-limit]").value,
        statisticScope: row.querySelector("[data-pw-scope]").value,
        giftChances: gift,
        sort: index + 1
      });
    });
    if (failure) { showError(failure.message, failure.control); return null; }
    return result;
  }
  function resetPrizeRow(row) {
    row.setAttribute("data-pw-prize-id", makeId("prize"));
    row.querySelector("[data-pw-prize-name]").value = "";
    row.querySelector("[data-pw-prize-code]").value = "";
    row.querySelector("[data-pw-prize-type]").value = "coin";
    row.querySelector("[data-pw-prize-value]").value = "";
    row._pwCouponSnapshot = null;
    populatePrizeCoupons(row, "", null);
    row.querySelector("[data-pw-prize-weight]").value = "1";
    row.querySelector("[data-pw-prize-multiple]").value = "1";
    syncPrizeType(row, false);
  }
  function syncPrizeType(row, reset) {
    var type = row.querySelector("[data-pw-prize-type]").value;
    var value = row.querySelector("[data-pw-prize-value]");
    var coupon = ensurePrizeCouponSelect(row);
    var multiple = row.querySelector("[data-pw-prize-multiple]");
    if (type === "coin") {
      value.type = "number"; value.min = "0.01"; value.step = "0.01"; value.placeholder = "金币数量"; value.disabled = false;
      value.hidden = false; coupon.hidden = true; coupon.disabled = true;
      multiple.disabled = false; multiple.min = "1"; multiple.placeholder = "最低 1";
      if (reset) { multiple.value = "1"; }
    } else if (type === "item") {
      value.type = "text"; value.removeAttribute("min"); value.removeAttribute("step"); value.placeholder = "请选择优惠券"; value.disabled = true;
      value.hidden = true; coupon.hidden = false; coupon.disabled = coupon.options.length <= 1;
      multiple.value = ""; multiple.disabled = true; multiple.placeholder = "按优惠券规则";
    } else {
      value.type = "text"; value.removeAttribute("min"); value.removeAttribute("step"); value.value = ""; value.placeholder = "—"; value.disabled = true; value.hidden = true;
      coupon.value = ""; coupon.hidden = true; coupon.disabled = true;
      multiple.value = ""; multiple.disabled = true; multiple.placeholder = "—";
    }
  }
  function syncPrizeRows() {
    var rows = all("[data-pw-prize-row]", prizeRows);
    rows.forEach(function (row, index) {
      row.setAttribute("data-pw-prize-id", row.getAttribute("data-pw-prize-id") || makeId("prize"));
      row.querySelector("[data-pw-index]").textContent = String(index + 1);
      ensurePrizeCouponSelect(row).setAttribute("aria-label", "第 " + (index + 1) + " 个奖项选择优惠券");
      syncPrizeType(row, false);
    });
    byId("pwPrizeCount").textContent = String(rows.length);
    var total = rows.reduce(function (sum, row) { return sum + (Number(row.querySelector("[data-pw-prize-weight]").value) || 0); }, 0);
    byId("pwTotalWeight").textContent = String(Number(total.toFixed(2)));
  }
  function renderPrizeRows(prizes) {
    prizeRows.replaceChildren();
    var data = Array.isArray(prizes) ? prizes.slice(0, PRIZE_SLOT_COUNT) : [];
    while (data.length < PRIZE_SLOT_COUNT) { data.push({}); }
    data.forEach(function (prize) {
      var row = prizeTemplate.cloneNode(true);
      resetPrizeRow(row);
      if (prize && Object.keys(prize).length) {
        var type = prize.type === "coupon" ? "item" : prize.type || "coin";
        if (["coin", "item", "extra", "none"].indexOf(type) < 0) { type = "coin"; }
        row.setAttribute("data-pw-prize-id", prize.id || prize.awardId || makeId("prize"));
        row.querySelector("[data-pw-prize-name]").value = prize.name || "";
        row.querySelector("[data-pw-prize-code]").value = prize.identifier || prize.code || "";
        row.querySelector("[data-pw-prize-type]").value = type;
        row.querySelector("[data-pw-prize-value]").value = type === "coin" && prize.value != null ? String(prize.value) : "";
        row.querySelector("[data-pw-prize-weight]").value = prize.weight == null ? "1" : String(prize.weight);
        row.querySelector("[data-pw-prize-multiple]").value = prize.wagerMultiple == null ? (prize.turnoverMultiple == null ? "1" : String(prize.turnoverMultiple)) : String(prize.wagerMultiple);
        if (type === "item") {
          var snapshot = prize.couponSnapshot && typeof prize.couponSnapshot === "object" ? prize.couponSnapshot : null;
          var selectedId = String(prize.couponId || (snapshot && snapshot.id) || "");
          var legacyValue = prize.value == null ? "" : String(prize.value);
          var currentCoupon = couponCatalog.find(function (coupon) { return coupon.id === selectedId; }) ||
            couponCatalog.find(function (coupon) { return coupon.id === legacyValue || coupon.name === legacyValue; });
          if (currentCoupon) {
            selectedId = currentCoupon.id;
            snapshot = currentCoupon;
          } else if (!selectedId && legacyValue) {
            selectedId = legacyValue;
          }
          if (!snapshot && selectedId) {
            snapshot = { id: selectedId, name: prize.couponName || legacyValue || selectedId, type: prize.couponType || "", enabled: false };
          } else if (snapshot && !snapshot.id) {
            snapshot = Object.assign({}, snapshot, { id: selectedId });
          }
          populatePrizeCoupons(row, selectedId, snapshot);
        }
      }
      syncPrizeType(row, false);
      prizeRows.appendChild(row);
    });
    syncPrizeRows();
  }
  function collectPrizes() {
    var result = [];
    var failure = null;
    all("[data-pw-prize-row]", prizeRows).forEach(function (row, index) {
      var type = row.querySelector("[data-pw-prize-type]").value;
      var name = row.querySelector("[data-pw-prize-name]").value.trim();
      var value = row.querySelector("[data-pw-prize-value]").value.trim();
      var coupon = type === "item" ? selectedPrizeCoupon(row) : null;
      var weightInput = row.querySelector("[data-pw-prize-weight]");
      var weight = Number(weightInput.value);
      var multipleInput = row.querySelector("[data-pw-prize-multiple]");
      var multiple = Number(multipleInput.value);
      if (!failure && !name) { failure = { message: "请填写第 " + (index + 1) + " 个奖项名称。", control: row.querySelector("[data-pw-prize-name]") }; }
      if (!failure && type === "coin" && (!value || !Number.isFinite(Number(value)) || Number(value) <= 0)) {
        failure = { message: "金币奖项数值须大于 0。", control: row.querySelector("[data-pw-prize-value]") };
      }
      if (!failure && type === "item" && !coupon) { failure = { message: "请选择一张优惠券。", control: ensurePrizeCouponSelect(row) }; }
      if (!failure && (!Number.isFinite(weight) || weight <= 0)) { failure = { message: "奖项权重须大于 0。", control: weightInput }; }
      if (!failure && type === "coin" && (!Number.isFinite(multiple) || multiple < 1)) { failure = { message: "金币奖励流水倍数最低为 1。", control: multipleInput }; }
      result.push({
        id: row.getAttribute("data-pw-prize-id") || makeId("prize"),
        name: name,
        identifier: row.querySelector("[data-pw-prize-code]").value.trim(),
        type: type,
        value: type === "coin" ? value : (coupon ? coupon.id : ""),
        weight: String(weight),
        wagerMultiple: type === "coin" ? String(multiple) : "",
        sort: index + 1
      });
      if (coupon) {
        result[result.length - 1].couponId = coupon.id;
        result[result.length - 1].couponName = coupon.name || "";
        result[result.length - 1].couponType = coupon.type || "";
        result[result.length - 1].couponSnapshot = coupon;
        result[result.length - 1].wagerMultiple = coupon.wagerMultiple == null ? "" : String(coupon.wagerMultiple);
      }
    });
    if (failure) { showError(failure.message, failure.control); return null; }
    return result;
  }
  function selectedValues(selector, attr) {
    return all(selector, editor).filter(function (input) { return input.checked; }).map(function (input) { return input.getAttribute(attr); });
  }
  function getAudience() {
    var apps = selectedValues("[data-pw-app]", "data-pw-app");
    var agentMode = radioValue("pwAgentMode", "unlimited");
    var tagMode = radioValue("pwTagMode", "unlimited");
    var sameIp = byId("pwSameIpLimit").value.trim();
    var appType = byId("pwAppType").value;
    var error = null;
    if (!apps.length) { error = { message: "参与活动 APP 至少保留一个。", control: editor.querySelector("[data-pw-app]") }; }
    if (!error && agentMode !== "unlimited" && !selection.channels.length) { error = { message: "选择代理限制模式后至少选择一个渠道。", control: byId("pwChannelsTrigger") }; }
    if (!error && tagMode !== "unlimited" && !selection.tags.length) { error = { message: "选择用户标签限制模式后至少选择一个标签。", control: byId("pwTagsTrigger") }; }
    if (!error && sameIp && (!/^\d+$/.test(sameIp) || !Number.isSafeInteger(Number(sameIp)) || Number(sameIp) < 1)) { error = { message: "同 IP 参与数量限制须为正整数，或留空表示不限制。", control: byId("pwSameIpLimit") }; }
    if (!error && window.ActivityAppTypes && !window.ActivityAppTypes.isValid(appType)) { error = { message: "请选择有效的 APP 类型。", control: byId("pwAppType") }; }
    if (error) { showError(error.message, error.control); return null; }
    return {
      agentRestriction: { mode: agentMode, targets: selection.channels.slice() },
      userTagRestriction: { mode: tagMode, tags: selection.tags.slice() },
      participationApps: apps,
      kycRequired: byId("pwKycRequired").checked,
      sameIpLimit: sameIp,
      sameDeviceEnabled: byId("pwSameDeviceEnabled").checked,
      appType: appType,
      appTypes: appType ? [appType] : []
    };
  }
  function setAudience(record) {
    var agent = record.agentRestriction || { mode: "unlimited", targets: [] };
    var tags = record.userTagRestriction || { mode: "unlimited", tags: [] };
    setRadio("pwAgentMode", agent.mode || "unlimited");
    setRadio("pwTagMode", tags.mode || "unlimited");
    setPickerSelection("channels", agent.targets || agent.channels || []);
    setPickerSelection("tags", tags.tags || []);
    all("[data-pw-app]", editor).forEach(function (input) {
      var values = Array.isArray(record.participationApps) ? record.participationApps : ["ios", "android", "pc"];
      input.checked = values.indexOf(input.getAttribute("data-pw-app")) >= 0;
    });
    byId("pwKycRequired").checked = record.kycRequired === true;
    byId("pwSameIpLimit").value = record.sameIpLimit == null ? "" : String(record.sameIpLimit);
    byId("pwSameDeviceEnabled").checked = record.sameDeviceEnabled === true;
    var appType = record.appType || (Array.isArray(record.appTypes) ? record.appTypes[0] : "") || "";
    if (window.ActivityAppTypes) { window.ActivityAppTypes.populateSelect(byId("pwAppType"), appType); }
    else { byId("pwAppType").value = appType; }
    syncRestrictionFields();
  }
  function setDescription(record) {
    var editorNode = byId("luckyWheelDescription");
    var locales = record.descriptionLocales && typeof record.descriptionLocales === "object" ? record.descriptionLocales : null;
    var english = locales && typeof locales.en === "string" ? locales.en : (record.descriptionHtml || defaultWheelDescription);
    if (!locales && /Extra Multiplier Wheel/.test(english)) { english = defaultWheelDescription; }
    localeDrafts = {
      en: english,
      pt: locales && typeof locales.pt === "string" ? locales.pt : "",
      es: locales && typeof locales.es === "string" ? locales.es : ""
    };
    activeLocale = "en";
    localeDrafts.en = sanitizeHtml(localeDrafts.en);
    localeDrafts.pt = sanitizeHtml(localeDrafts.pt);
    localeDrafts.es = sanitizeHtml(localeDrafts.es);
    editorNode.innerHTML = localeDrafts.en;
    syncLocaleTabs();
  }
  function sanitizeHtml(html) {
    var template = document.createElement("template");
    var allowed = "P BR DIV SPAN STRONG B EM I U S DEL H1 H2 H3 H4 H5 H6 BLOCKQUOTE UL OL LI A IMG TABLE THEAD TBODY TR TD TH".split(" ");
    var forbidden = "SCRIPT STYLE IFRAME OBJECT EMBED SVG MATH LINK META".split(" ");
    template.innerHTML = String(html || "");
    all("*", template.content).forEach(function (element) {
      var parent = element.parentNode;
      if (!parent) { return; }
      if (forbidden.indexOf(element.tagName) >= 0) { parent.removeChild(element); return; }
      if (allowed.indexOf(element.tagName) < 0) {
        while (element.firstChild) { parent.insertBefore(element.firstChild, element); }
        parent.removeChild(element);
        return;
      }
      Array.prototype.slice.call(element.attributes).forEach(function (attribute) {
        var name = attribute.name.toLowerCase();
        var value = attribute.value.trim();
        var keep = (element.tagName === "A" && name === "href") ||
          (element.tagName === "IMG" && (name === "src" || name === "alt" || name === "title")) ||
          ((element.tagName === "TD" || element.tagName === "TH") && (name === "colspan" || name === "rowspan"));
        if (!keep || /^\s*javascript:/i.test(value)) { element.removeAttribute(attribute.name); return; }
        if (element.tagName === "A" && name === "href" && !/^(https?:\/\/|mailto:|\/|\.\.?\/|#)/i.test(value)) { element.removeAttribute(attribute.name); }
        if (element.tagName === "IMG" && name === "src" && !/^data:image\/(png|jpeg|webp);base64,/i.test(value)) { element.removeAttribute(attribute.name); }
      });
    });
    return template.innerHTML;
  }
  function switchLocale(locale) {
    var editorNode = byId("luckyWheelDescription");
    localeDrafts[activeLocale] = editorNode.classList.contains("is-source") ? editorNode.textContent : sanitizeHtml(editorNode.innerHTML);
    activeLocale = locale;
    editorNode.innerHTML = localeDrafts[activeLocale] || "";
    syncLocaleTabs();
    editorNode.dispatchEvent(new Event("input", { bubbles: true }));
  }
  function syncLocaleTabs() {
    all("[data-pw-locale]", form).forEach(function (button) {
      var selected = button.getAttribute("data-pw-locale") === activeLocale;
      button.setAttribute("aria-selected", String(selected));
      button.tabIndex = selected ? 0 : -1;
    });
  }
  function fillRecord(record) {
    campaignId = record.id;
    byId("pwActivityId").value = campaignId;
    byId("pwName").value = record.name || "";
    byId("pwTitle").value = record.title || "";
    setRadio("pwStatus", record.enabled === false ? "disabled" : "enabled");
    setRadio("pwRewardTarget", record.rewardTarget || "余额");
    byId("pwStartTime").value = record.startTime || "";
    byId("pwEndTime").value = record.endTime || "";
    byId("pwLongTerm").checked = record.longTerm === true;
    byId("pwDurationHours").value = record.durationHours == null ? "" : String(record.durationHours);
    byId("pwSort").value = record.sort == null ? "0" : String(record.sort);
    all("[data-pw-game]", editor).forEach(function (input) {
      var games = Array.isArray(record.turnoverGameTypes) ? record.turnoverGameTypes : ["小游戏", "彩票", "电子", "棋牌", "捕鱼", "视讯", "体育"];
      input.checked = games.indexOf(input.getAttribute("data-pw-game")) >= 0;
    });
    setAudience(record);
    byId("pwDrawPeriod").value = record.drawPeriod || "daily";
    byId("pwFreeCount").value = record.freeDrawCount == null ? (record.defaultChances == null ? "1" : record.defaultChances) : String(record.freeDrawCount);
    setRadio("pwNeedsDeposit", record.needsDeposit === true ? "yes" : "no");
    var tasks = Array.isArray(record.taskRules) ? record.taskRules : [];
    var gifts = Object.create(null);
    if (!tasks.length && record.chanceTasks && typeof record.chanceTasks === "object") {
      Object.keys(taskNames).forEach(function (type) {
        var legacy = record.chanceTasks[type];
        if (!legacy || legacy.enabled === false || !Array.isArray(legacy.tiers) || !legacy.tiers.length) { return; }
        tasks.push({ type: type, threshold: legacy.tiers[0].threshold, giftChances: legacy.tiers[0].chances, statisticLimit: type === "turnover" ? "all" : "", statisticScope: "" });
      });
    }
    tasks.forEach(function (task) { if (task.giftChances != null) { gifts[task.type] = String(task.giftChances); } });
    renderTaskRules(tasks, gifts);
    renderPrizeRows(record.prizes);
    setDescription(record);
    syncLongTerm();
  }
  function loadEditRecord() {
    if (!editId) { return; }
    try {
      var record = records().find(function (item) { return item.id === editId; });
      if (!record) { throw new Error("missing record"); }
      fillRecord(record);
    } catch (error) {
      invalidEdit = true;
      showError("无法读取该 Prize Wheel 活动，请返回列表刷新后重试。");
    }
  }
  function descriptionLocales() {
    var node = byId("luckyWheelDescription");
    localeDrafts[activeLocale] = node.classList.contains("is-source") ? node.textContent : sanitizeHtml(node.innerHTML);
    return { en: sanitizeHtml(localeDrafts.en), pt: sanitizeHtml(localeDrafts.pt), es: sanitizeHtml(localeDrafts.es) };
  }
  function imageSource(id) {
    var node = byId(id);
    var source = node && node.getAttribute("src") || "";
    return /^data:image\/(png|jpeg|webp);base64,/i.test(source) ? source : "";
  }
  function save() {
    if (!active()) { return; }
    if (invalidEdit) { showError("无法编辑该活动，请返回列表重新打开。"); return; }
    var name = byId("pwName").value.trim();
    var title = byId("pwTitle").value.trim();
    var startTime = byId("pwStartTime").value;
    var endTime = byId("pwEndTime").value;
    var longTerm = byId("pwLongTerm").checked;
    var duration = byId("pwDurationHours").value.trim();
    var sort = byId("pwSort").value.trim();
    var freeCount = byId("pwFreeCount").value.trim();
    var audience;
    var tasks;
    var prizes;
    var games = selectedValues("[data-pw-game]", "data-pw-game");
    var locales;
    var list;
    var record;
    var index;
    if (!name || !title || !startTime || (!longTerm && !endTime) || (!longTerm && startTime >= endTime)) {
      showError("请填写活动名称、标题和有效时间；活动结束时间需晚于开始时间。", !name ? byId("pwName") : (!title ? byId("pwTitle") : (!startTime ? byId("pwStartTime") : byId("pwEndTime"))));
      return;
    }
    if (duration && (!Number.isFinite(Number(duration)) || Number(duration) <= 0)) { showError("个人活动持续时间须大于 0 小时，或留空表示不限制。", byId("pwDurationHours")); return; }
    if (sort && (!/^\d+$/.test(sort) || !Number.isSafeInteger(Number(sort)))) { showError("活动排序请输入大于或等于 0 的整数。", byId("pwSort")); return; }
    if (!/^\d+$/.test(freeCount) || !Number.isSafeInteger(Number(freeCount))) { showError("免费次数须为大于或等于 0 的整数。", byId("pwFreeCount")); return; }
    if (!games.length) { showError("奖金流水适用游戏类型至少选择一项。", editor.querySelector("[data-pw-game]")); return; }
    audience = getAudience();
    if (!audience) { return; }
    tasks = collectTasks();
    if (!tasks) { return; }
    prizes = collectPrizes();
    if (!prizes) { return; }
    locales = descriptionLocales();
    try { list = records(); }
    catch (error) { showError("Prize Wheel 活动数据读取失败，请检查浏览器本地存储后重试。"); return; }
    record = {
      id: campaignId,
      schemaVersion: 2,
      configurationVersion: 1,
      activityType: "奖励转盘",
      template: "奖励转盘",
      name: name,
      title: title,
      enabled: radioValue("pwStatus", "enabled") === "enabled",
      sort: sort ? String(Number(sort)) : "0",
      startTime: startTime,
      endTime: longTerm ? "" : endTime,
      longTerm: longTerm,
      durationHours: duration ? String(Number(duration)) : "",
      rewardTarget: radioValue("pwRewardTarget", "余额"),
      turnoverGameTypes: games,
      agentRestriction: audience.agentRestriction,
      userTagRestriction: audience.userTagRestriction,
      participationApps: audience.participationApps,
      kycRequired: audience.kycRequired,
      sameIpLimit: audience.sameIpLimit,
      sameDeviceEnabled: audience.sameDeviceEnabled,
      appType: audience.appType,
      appTypes: audience.appTypes,
      drawPeriod: byId("pwDrawPeriod").value,
      freeDrawCount: String(Number(freeCount)),
      defaultChances: String(Number(freeCount)),
      needsDeposit: radioValue("pwNeedsDeposit", "no") === "yes",
      taskRules: tasks,
      chanceRewardMode: "each-task-once-per-period",
      prizes: prizes,
      resultSnapshotRule: "store-configuration-version-and-display-fields",
      banner: imageSource("luckyWheelBannerPreview"),
      detailImage: imageSource("luckyWheelDetailPreview"),
      descriptionLocales: locales,
      descriptionHtml: locales.en,
      updatedAt: new Date().toISOString()
    };
    index = list.findIndex(function (item) { return item.id === record.id; });
    if (index < 0) { list.push(record); } else { list[index] = record; }
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); }
    catch (error) { showError("Prize Wheel 活动保存失败，请检查浏览器存储权限或剩余空间后重试。"); return; }
    window.location.href = "优惠活动列表.html?rewardWheelSaved=1";
  }
  function loadOptions() {
    catalog.channels = sharedChannels();
    catalog.tags = sharedTags();
    couponCatalog = readCoupons();
    if (window.ActivityAppTypes) { window.ActivityAppTypes.populateSelect(byId("pwAppType"), ""); }
    selectionSummary("channels");
    selectionSummary("tags");
  }
  function bind() {
    if (!editor || !form || editor.getAttribute("data-pw-bound") === "true") { return; }
    editor.setAttribute("data-pw-bound", "true");
    byId("pwActivityId").value = campaignId;
    all('[data-pw-prize-type] option[value="item"]', prizeRows).forEach(function (option) { option.textContent = "优惠券"; });
    var prizeTable = prizeRows.closest("table");
    if (prizeTable) { prizeTable.querySelector("thead th:nth-child(5)").textContent = "奖励内容"; }
    var prizeSummary = document.querySelector(".rw-prize-summary");
    if (prizeSummary && prizeSummary.lastElementChild) { prizeSummary.lastElementChild.textContent = "金币奖励流水倍数最低为 1；优惠券沿用票券中心规则。"; }
    taskTemplate = taskRows.querySelector("[data-pw-task-row]").cloneNode(true);
    giftTemplate = giftRows.querySelector("[data-pw-gift-row]").cloneNode(true);
    prizeTemplate = prizeRows.querySelector("[data-pw-prize-row]").cloneNode(true);
    loadOptions();
    syncMode();
    syncRestrictionFields();
    syncLongTerm();
    syncTaskRows();
    renderPrizeRows([]);
    loadEditRecord();

    var templateSelect = byId("u3012_input");
    if (templateSelect) { templateSelect.addEventListener("change", syncMode); }
    var legacyTemplate = byId("luckyWheelTemplate");
    if (legacyTemplate) { legacyTemplate.addEventListener("change", syncMode); }
    byId("pwLongTerm").addEventListener("change", syncLongTerm);
    all('input[name="pwAgentMode"], input[name="pwTagMode"]').forEach(function (input) { input.addEventListener("change", syncRestrictionFields); });
    all("[data-pw-picker-done]").forEach(function (button) {
      button.addEventListener("click", function () { closePicker(button.getAttribute("data-pw-picker-done")); });
    });
    ["channels", "tags"].forEach(function (kind) {
      var suffix = kind === "channels" ? "Channels" : "Tags";
      byId("pw" + suffix + "Trigger").addEventListener("click", function () {
        var dropdown = byId("pw" + suffix + "Dropdown");
        dropdown.hidden = !dropdown.hidden;
        byId("pw" + suffix + "Trigger").setAttribute("aria-expanded", String(!dropdown.hidden));
        if (!dropdown.hidden) { renderPicker(kind, byId("pw" + suffix + "Search").value); byId("pw" + suffix + "Search").focus(); }
      });
      byId("pw" + suffix + "Search").addEventListener("input", function () { renderPicker(kind, this.value); });
    });
    editor.addEventListener("click", function (event) {
      var addTask = event.target.closest("[data-pw-add-task]");
      var removeTask = event.target.closest("[data-pw-remove-task]");
      var locale = event.target.closest("[data-pw-locale]");
      var copyId = event.target.closest("[data-pw-copy-id]");
      if (addTask && !addTask.disabled) {
        var used = all("[data-pw-task-select]", taskRows).map(function (select) { return select.value; });
        var type = ["turnover", "deposit", "invite"].filter(function (candidate) { return used.indexOf(candidate) < 0; })[0];
        if (type) { taskRows.appendChild(newTaskRow(type)); syncTaskRows(); clearError(); }
      } else if (removeTask && !removeTask.disabled) {
        var giftValues = currentGiftValues();
        var removedType = removeTask.closest("[data-pw-task-row]").querySelector("[data-pw-task-select]").value;
        delete giftValues[removedType];
        removeTask.closest("[data-pw-task-row]").remove();
        syncTaskRows(giftValues); clearError();
      } else if (copyId) {
        copyActivityId();
      } else if (locale) { switchLocale(locale.getAttribute("data-pw-locale")); }
    });
    editor.addEventListener("change", function (event) {
      var row = event.target.closest("[data-pw-task-row]");
      if (event.target.matches("[data-pw-option]")) {
        var kind = event.target.getAttribute("data-pw-option");
        var value = event.target.getAttribute("data-pw-option-id");
        var selected = selection[kind];
        if (event.target.checked && selected.indexOf(value) < 0) { selected.push(value); }
        if (!event.target.checked) { selection[kind] = selected.filter(function (item) { return item !== value; }); }
        selectionSummary(kind);
      } else if (row && event.target.matches("[data-pw-task-select]")) {
        var giftValues = currentGiftValues();
        var oldType = row.getAttribute("data-pw-task-type");
        var newType = event.target.value;
        delete giftValues[oldType];
        row.querySelector("[data-pw-threshold]").value = "";
        syncTaskRow(row, true);
        syncTaskRows(giftValues);
      } else if (row && event.target.matches("[data-pw-limit]")) {
        syncTaskRow(row, false);
      } else if (event.target.matches("[data-pw-prize-type]")) {
        var prizeRow = event.target.closest("[data-pw-prize-row]");
        prizeRow.querySelector("[data-pw-prize-value]").value = "";
        ensurePrizeCouponSelect(prizeRow).value = "";
        prizeRow._pwCouponSnapshot = null;
        syncPrizeType(prizeRow, true);
      } else if (event.target.matches("[data-pw-prize-weight]")) {
        syncPrizeRows();
      }
      clearError();
    });
    editor.addEventListener("input", function () {
      if (!invalidEdit) { showError(""); }
      syncPrizeRows();
    });
    document.addEventListener("click", function (event) {
      if (!event.target.closest(".rw-picker")) { closePicker("channels"); closePicker("tags"); }
    });
    all("[data-pw-locale]", form).forEach(function (button) {
      button.addEventListener("click", function () { switchLocale(button.getAttribute("data-pw-locale")); });
      button.addEventListener("keydown", function (event) {
      if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        event.preventDefault();
        var locales = all("[data-pw-locale]", form);
        var index = locales.indexOf(button);
        var next = locales[(index + (event.key === "ArrowRight" ? 1 : locales.length - 1)) % locales.length];
        next.click(); next.focus();
      }
      });
    });
    form.addEventListener("input", function () { if (!invalidEdit) { showError(""); } });
  }
  function init() {
    if (!editor || !form) { return; }
    bind();
  }

  window.PrizeWheelActivityExtension = { save: save, sync: syncMode };
  if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", init); }
  else { init(); }
})();
