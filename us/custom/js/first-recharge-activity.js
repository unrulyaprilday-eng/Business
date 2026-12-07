(function () {
  "use strict";

  var STORAGE_KEY = "promoFirstRechargeActivities";
  var ACTIVITY_TYPE = "首充奖励";
  var DEFAULT_ID = "welcome-tiered-first-charge";
  var query = new URLSearchParams(window.location.search);
  var editId = query.get("firstRechargeId");
  var readOnly = query.get("mode") === "view";
  var editor = document.getElementById("firstRechargeEditor");
  var form = document.getElementById("firstRechargeForm");
  var select = document.getElementById("u3012_input");
  var tiersBody = document.getElementById("firstRechargeTiers");
  var errorNode = document.getElementById("firstRechargeError");
  var storageFailed = false;
  var original = null;
  var imageState = { Banner: { source: "", busy: false, version: 0 }, Detail: { source: "", busy: false, version: 0 } };

  function defaultRecord(id) {
    return {
      id: id || DEFAULT_ID,
      name: "新客礼包",
      title: "新客礼包",
      startTime: "",
      endTime: "",
      endTimeFallback: "",
      longTerm: false,
      registrationCountdown: { enabled: false, days: 1, hours: 0 },
      sort: "0",
      wagerMultiple: "1",
      bannerImage: "",
      detailImage: "",
      descriptionHtml: "<p>活动期间完成首充档位，即可领取对应奖励。</p>",
      tiers: [
        { id: "tier-50000", depositAmount: 50000, rewardAmount: 10000 },
        { id: "tier-100000", depositAmount: 100000, rewardAmount: 20000 },
        { id: "tier-200000", depositAmount: 200000, rewardAmount: 50000 }
      ],
      completionPolicy: {
        allowMultipleTiers: true,
        maxCompletionsPerTier: 1,
        orderSource: "activity-panel",
        requireSuccessfulOrder: true,
        bindOrderToTier: true
      },
      enabled: true,
      visible: true
    };
  }

  function readRecords() {
    var raw = window.localStorage.getItem(STORAGE_KEY);
    var records = raw === null ? [] : JSON.parse(raw);
    if (!Array.isArray(records) || records.some(function (record) {
      return !record || typeof record !== "object" || typeof record.id !== "string" ||
        !record.id || !Array.isArray(record.tiers);
    })) {
      throw new Error("Invalid first recharge records");
    }
    return records;
  }

  function showError(message, control) {
    errorNode.textContent = message;
    errorNode.hidden = !message;
    if (control) { control.focus(); }
  }

  function sanitizeDescription(html) {
    var template = document.createElement("template");
    var allowed = { P: true, BR: true, STRONG: true, B: true, EM: true, I: true, U: true, UL: true, OL: true, LI: true, H2: true, H3: true, BLOCKQUOTE: true };
    template.innerHTML = html || "";
    function clean(parent) {
      Array.prototype.slice.call(parent.childNodes).forEach(function (node) {
        if (node.nodeType !== 1) { if (node.nodeType !== 3) { node.remove(); } return; }
        if (!allowed[node.tagName]) {
          if (/^(SCRIPT|STYLE|IFRAME|OBJECT|SVG|MATH)$/.test(node.tagName)) { node.remove(); return; }
          clean(node);
          while (node.firstChild) { parent.insertBefore(node.firstChild, node); }
          node.remove();
          return;
        }
        Array.prototype.slice.call(node.attributes).forEach(function (attribute) { node.removeAttribute(attribute.name); });
        clean(node);
      });
    }
    clean(template.content);
    return template.innerHTML;
  }

  function setImage(kind, source) {
    var preview = document.getElementById("firstRecharge" + kind + "Preview");
    imageState[kind].source = source || "";
    if (source) { preview.src = source; } else { preview.removeAttribute("src"); }
    preview.hidden = !source;
    document.querySelector('[data-fr-remove-image="' + kind + '"]').hidden = !source;
  }

  function uploadImage(kind, file) {
    if (!file) { return; }
    var state = imageState[kind], version = ++state.version;
    var max = kind === "Banner" ? 500 * 1024 : 1024 * 1024;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > max) { showError("请上传 JPG、PNG 或 WebP 图片；Banner 最大 500KB，内页图最大 1MB。"); return; }
    state.busy = true;
    var reader = new FileReader();
    function imageError() { if (version === state.version) { state.busy = false; showError("图片读取失败，请更换有效图片。"); } }
    reader.onerror = imageError;
    reader.onload = function () {
      if (version !== state.version) { return; }
      var preview = new Image();
      preview.onerror = imageError;
      preview.onload = function () {
        if (version !== state.version) { return; }
        state.busy = false; setImage(kind, reader.result); showError("");
      };
      preview.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  function syncLongTerm() {
    var end = document.getElementById("firstRechargeEndTime"), longTerm = document.getElementById("firstRechargeLongTerm").checked;
    if (longTerm) { if (end.value) { end.dataset.longTermFallback = end.value; } end.value = ""; }
    else if (!end.value) { end.value = end.dataset.longTermFallback || ""; }
    end.disabled = longTerm; end.required = !longTerm;
  }

  function collectRegistrationCountdown() {
    var enabled = document.getElementById("firstRechargeRegistrationCountdownEnabled").checked;
    return {
      enabled: enabled,
      days: enabled ? document.getElementById("firstRechargeRegistrationCountdownDays").value : 0,
      hours: enabled ? document.getElementById("firstRechargeRegistrationCountdownHours").value : 0
    };
  }

  function validateRegistrationCountdown(value) {
    if (!value || typeof value !== "object" || Array.isArray(value) || typeof value.enabled !== "boolean") {
      return "注册后倒计时配置异常，请重新打开活动。";
    }
    if (!value.enabled) { return ""; }
    if (!Number.isSafeInteger(Number(value.days)) || Number(value.days) < 0 ||
        !Number.isSafeInteger(Number(value.hours)) || Number(value.hours) < 0 || Number(value.hours) > 23) {
      return "倒计时天数须为不小于 0 的整数，小时须为 0 至 23 的整数。";
    }
    var totalHours = Number(value.days) * 24 + Number(value.hours);
    if (!Number.isSafeInteger(totalHours * 3600000) || totalHours <= 0) {
      return "注册后有效时长须大于 0，且不能超出可处理范围。";
    }
    return "";
  }

  function syncRegistrationCountdown() {
    var value = collectRegistrationCountdown();
    var fields = document.getElementById("firstRechargeRegistrationCountdownFields");
    var toggle = document.getElementById("firstRechargeRegistrationCountdownEnabled");
    fields.hidden = !value.enabled;
    toggle.setAttribute("aria-expanded", String(value.enabled));
    ["Days", "Hours"].forEach(function (suffix) {
      var input = document.getElementById("firstRechargeRegistrationCountdown" + suffix);
      input.disabled = !value.enabled || readOnly;
      input.required = value.enabled && !readOnly;
    });
    var hint = "未设置注册后时限，会员参与仅受活动有效期限制。启用后从玩家注册时间开始计算。";
    if (value.enabled) {
      hint = validateRegistrationCountdown(value)
        ? "从玩家注册时间起算；天数须为非负整数，小时为 0 至 23，总时长须大于 0。"
        : "从玩家注册时间起算，有效时长为 " + Number(value.days) + " 天 " + Number(value.hours) + " 小时；仍受活动有效期限制。";
    }
    document.getElementById("firstRechargeRegistrationCountdownHint").textContent = hint;
  }

  function updateDescriptionCount() {
    var text = document.getElementById("firstRechargeDescription").innerText || "";
    document.getElementById("firstRechargeDescriptionCount").textContent = "Character Count: " + text.replace(/\s/g, "").length;
  }

  function makeTierRow(tier) {
    var row = document.createElement("tr");
    var heading = document.createElement("th");
    var depositCell = document.createElement("td");
    var rewardCell = document.createElement("td");
    var actionCell = document.createElement("td");
    var deposit = document.createElement("input");
    var reward = document.createElement("input");
    var remove = document.createElement("button");

    row.dataset.tierId = tier.id || ("tier-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7));
    heading.scope = "row";
    deposit.type = "number";
    deposit.min = "1";
    deposit.step = "1";
    deposit.className = "fr-amount";
    deposit.value = tier.depositAmount == null ? "" : String(tier.depositAmount);
    reward.type = "number";
    reward.min = "1";
    reward.step = "1";
    reward.className = "fr-reward";
    reward.value = tier.rewardAmount == null ? "" : String(tier.rewardAmount);
    remove.type = "button";
    remove.className = "fr-delete-tier";
    remove.dataset.removeTier = "";
    remove.textContent = "删除";

    depositCell.appendChild(deposit);
    rewardCell.appendChild(reward);
    actionCell.appendChild(remove);
    row.append(heading, depositCell, rewardCell, actionCell);
    return row;
  }

  function renderTiers(tiers) {
    tiersBody.replaceChildren();
    (tiers || []).forEach(function (tier) { tiersBody.appendChild(makeTierRow(tier)); });
    syncTierLabels();
  }

  function syncTierLabels() {
    var rows = tiersBody.querySelectorAll("tr");
    Array.prototype.forEach.call(rows, function (row, index) {
      var label = "第" + (index + 1) + "档";
      row.querySelector("th").textContent = label;
      row.querySelector(".fr-amount").setAttribute("aria-label", label + "充值门槛");
      row.querySelector(".fr-reward").setAttribute("aria-label", label + "奖励金额");
      var remove = row.querySelector("[data-remove-tier]");
      remove.hidden = readOnly || rows.length === 1;
      remove.setAttribute("aria-label", "删除" + label);
    });
  }

  function loadRecord() {
    try {
      var records = readRecords();
      original = editId ? records.find(function (record) { return record.id === editId; }) : null;
      if (editId && !original && editId === DEFAULT_ID) { original = defaultRecord(DEFAULT_ID); }
      if (editId && !original) {
        storageFailed = true;
        showError("未找到该首充活动，请返回活动列表重新选择。");
        return;
      }
      var record = original || defaultRecord();
      document.getElementById("firstRechargeName").value = record.name || "新客礼包";
      document.getElementById("firstRechargeTitle").value = record.title || "新客礼包";
      document.getElementById("firstRechargeStartTime").value = record.startTime || "";
      document.getElementById("firstRechargeEndTime").value = record.longTerm ? "" : record.endTime || "";
      document.getElementById("firstRechargeEndTime").dataset.longTermFallback = record.endTimeFallback || record.endTime || "";
      document.getElementById("firstRechargeLongTerm").checked = record.longTerm === true;
      var countdown = record.registrationCountdown || { enabled: false, days: 1, hours: 0 };
      document.getElementById("firstRechargeRegistrationCountdownEnabled").checked = countdown.enabled === true;
      document.getElementById("firstRechargeRegistrationCountdownDays").value = String(countdown.enabled === true ? countdown.days : 1);
      document.getElementById("firstRechargeRegistrationCountdownHours").value = String(countdown.enabled === true ? countdown.hours : 0);
      document.getElementById("firstRechargeSort").value = record.sort == null ? "0" : record.sort;
      document.getElementById("firstRechargeWagerMultiple").value = record.wagerMultiple == null ? "1" : record.wagerMultiple;
      document.getElementById("firstRechargeEnabled").checked = record.enabled !== false;
      document.getElementById("firstRechargeEnabledText").textContent = record.enabled === false ? "关闭" : "开启";
      ["Banner", "Detail"].forEach(function (kind) {
        var source = record[kind === "Banner" ? "bannerImage" : "detailImage"];
        if (source && /^data:image\/(png|jpeg|webp);base64,/i.test(source)) { setImage(kind, source); }
      });
      if (typeof record.descriptionHtml === "string") { document.getElementById("firstRechargeDescription").innerHTML = sanitizeDescription(record.descriptionHtml); }
      syncLongTerm(); syncRegistrationCountdown(); updateDescriptionCount();
      renderTiers(record.tiers);
    } catch (error) {
      storageFailed = true;
      showError("活动配置读取失败，未覆盖原有数据。请检查浏览器存储后重试。");
    }
  }

  function setReadOnly() {
    if (!readOnly) { return; }
    document.body.classList.add("first-charge-readonly");
    form.querySelectorAll("input, button").forEach(function (control) { control.disabled = true; });
    document.getElementById("firstRechargeDescription").setAttribute("contenteditable", "false");
    document.getElementById("firstRechargeAddTier").disabled = true;
    var cancelText = document.querySelector("#u5_text span");
    if (cancelText) { cancelText.textContent = "返回"; }
  }

  function collectRecord() {
    var record = Object.assign({}, original || defaultRecord());
    record.id = editId || DEFAULT_ID;
    record.name = document.getElementById("firstRechargeName").value.trim();
    record.title = document.getElementById("firstRechargeTitle").value.trim();
    record.startTime = document.getElementById("firstRechargeStartTime").value;
    record.endTime = document.getElementById("firstRechargeLongTerm").checked ? "" : document.getElementById("firstRechargeEndTime").value;
    record.endTimeFallback = document.getElementById("firstRechargeEndTime").dataset.longTermFallback || "";
    record.longTerm = document.getElementById("firstRechargeLongTerm").checked;
    record.registrationCountdown = collectRegistrationCountdown();
    record.sort = document.getElementById("firstRechargeSort").value;
    record.wagerMultiple = document.getElementById("firstRechargeWagerMultiple").value;
    record.bannerImage = imageState.Banner.source;
    record.detailImage = imageState.Detail.source;
    record.descriptionHtml = sanitizeDescription(document.getElementById("firstRechargeDescription").innerHTML);
    record.tiers = Array.prototype.map.call(tiersBody.querySelectorAll("tr"), function (row) {
      return {
        id: row.dataset.tierId,
        depositAmount: Number(row.querySelector(".fr-amount").value),
        rewardAmount: Number(row.querySelector(".fr-reward").value)
      };
    });
    record.completionPolicy = {
      allowMultipleTiers: true,
      maxCompletionsPerTier: 1,
      orderSource: "activity-panel",
      requireSuccessfulOrder: true,
      bindOrderToTier: true
    };
    record.enabled = document.getElementById("firstRechargeEnabled").checked;
    record.visible = original ? original.visible !== false : true;
    return record;
  }

  function validateRecord(record) {
    if (!record.name) { return { message: "请输入活动名称。", control: document.getElementById("firstRechargeName") }; }
    if (!record.title) { return { message: "请输入前端标题。", control: document.getElementById("firstRechargeTitle") }; }
    var startTime = new Date(record.startTime).getTime(), endTime = new Date(record.endTime).getTime();
    if (!Number.isFinite(startTime) || (!record.longTerm && (!Number.isFinite(endTime) || endTime <= startTime))) { return { message: "请配置有效活动时间，结束时间须晚于开始时间。", control: document.getElementById("firstRechargeStartTime") }; }
    var countdownError = validateRegistrationCountdown(record.registrationCountdown);
    if (countdownError) { return { message: countdownError, control: document.getElementById("firstRechargeRegistrationCountdownEnabled") }; }
    if (String(record.wagerMultiple).trim() === "" || !Number.isFinite(Number(record.wagerMultiple)) || Number(record.wagerMultiple) < 0) { return { message: "活动奖励打码量倍数须为不小于 0 的数字。", control: document.getElementById("firstRechargeWagerMultiple") }; }
    if (String(record.sort).trim() === "" || !Number.isSafeInteger(Number(record.sort)) || Number(record.sort) < 0) { return { message: "活动排序须为不小于 0 的整数。", control: document.getElementById("firstRechargeSort") }; }
    if (!record.tiers.length) { return { message: "请至少保留一个奖励档位。" }; }
    var previousAmount = 0;
    for (var index = 0; index < record.tiers.length; index += 1) {
      var tier = record.tiers[index];
      if (!Number.isSafeInteger(tier.depositAmount) || tier.depositAmount <= 0 ||
          !Number.isSafeInteger(tier.rewardAmount) || tier.rewardAmount <= 0) {
        return { message: "第" + (index + 1) + "档金额须为大于 0 的整数。" };
      }
      if (tier.depositAmount <= previousAmount) {
        return { message: "充值门槛须从低到高递增，不能重复。", control: tiersBody.querySelectorAll(".fr-amount")[index] };
      }
      previousAmount = tier.depositAmount;
    }
    return null;
  }

  function save() {
    if (readOnly || storageFailed) { return; }
    if (imageState.Banner.busy || imageState.Detail.busy) { showError("图片仍在读取，请完成后再保存。"); return; }
    showError("");
    if (!form.reportValidity()) { return; }
    var record = collectRecord();
    var issue = validateRecord(record);
    if (issue) { showError(issue.message, issue.control); return; }
    record.registrationCountdown.days = Number(record.registrationCountdown.days);
    record.registrationCountdown.hours = Number(record.registrationCountdown.hours);
    try {
      var records = readRecords();
      var index = records.findIndex(function (item) { return item.id === record.id; });
      if (editId && index < 0 && editId !== DEFAULT_ID) {
        showError("该活动已被删除，请返回列表重新选择。");
        return;
      }
      if (index < 0) { records.push(record); } else { records[index] = record; }
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    } catch (error) {
      showError("保存失败，请检查浏览器存储权限或空间后重试；当前输入已保留。");
      return;
    }
    window.location.href = "优惠活动列表.html";
  }

  function goBack() { window.location.href = "优惠活动列表.html"; }

  function syncTemplate() {
    var active = select && select.value === ACTIVITY_TYPE;
    document.body.classList.toggle("first-charge-template-active", Boolean(active));
    if (readOnly) {
      document.body.classList.toggle("first-charge-readonly", Boolean(active));
      var cancelText = document.querySelector("#u5_text span");
      if (cancelText) { cancelText.textContent = active ? "返回" : "取消"; }
    }
    editor.hidden = !active;
  }

  function handleMainAction(event) {
    if (!document.body.classList.contains("first-charge-template-active")) { return; }
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.currentTarget.id === "u4") { save(); } else { goBack(); }
  }

  function ready(callback) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", callback);
      return;
    }
    callback();
  }

  ready(function () {
    if (!editor || !form || !select || !tiersBody) { return; }
    loadRecord();
    setReadOnly();
    select.addEventListener("change", syncTemplate);
    document.getElementById("firstRechargeLongTerm").addEventListener("change", syncLongTerm);
    document.getElementById("firstRechargeRegistrationCountdownEnabled").addEventListener("change", syncRegistrationCountdown);
    ["Days", "Hours"].forEach(function (suffix) {
      document.getElementById("firstRechargeRegistrationCountdown" + suffix).addEventListener("input", syncRegistrationCountdown);
    });
    document.getElementById("firstRechargeEnabled").addEventListener("change", function () {
      document.getElementById("firstRechargeEnabledText").textContent = this.checked ? "开启" : "关闭";
    });
    form.addEventListener("click", function (event) {
      var button = event.target.closest("button");
      if (!button) { return; }
      if (button.hasAttribute("data-fr-upload")) { document.getElementById("firstRecharge" + button.getAttribute("data-fr-upload") + "File").click(); }
      if (button.hasAttribute("data-fr-remove-image")) {
        var kind = button.getAttribute("data-fr-remove-image");
        imageState[kind].version += 1; imageState[kind].busy = false; setImage(kind, ""); showError("");
      }
    });
    ["Banner", "Detail"].forEach(function (kind) {
      var input = document.getElementById("firstRecharge" + kind + "File");
      input.addEventListener("change", function () { uploadImage(kind, input.files && input.files[0]); input.value = ""; });
    });
    form.querySelectorAll("[data-fr-command]").forEach(function (button) {
      button.addEventListener("mousedown", function (event) { event.preventDefault(); });
      button.addEventListener("click", function () {
        var editor = document.getElementById("firstRechargeDescription");
        editor.focus(); document.execCommand(button.getAttribute("data-fr-command"), false, null); updateDescriptionCount();
      });
    });
    document.getElementById("firstRechargeDescription").addEventListener("paste", function (event) {
      event.preventDefault();
      if (event.clipboardData) { document.execCommand("insertText", false, event.clipboardData.getData("text/plain")); }
    });
    document.getElementById("firstRechargeDescription").addEventListener("input", updateDescriptionCount);
    document.getElementById("firstRechargeAddTier").addEventListener("click", function () {
      if (readOnly) { return; }
      tiersBody.appendChild(makeTierRow({ id: "tier-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7) }));
      syncTierLabels();
      tiersBody.lastElementChild.querySelector(".fr-amount").focus();
    });
    tiersBody.addEventListener("click", function (event) {
      var button = event.target.closest("[data-remove-tier]");
      if (!button || readOnly || tiersBody.rows.length <= 1) { return; }
      button.closest("tr").remove();
      syncTierLabels();
    });
    ["u4", "u5", "u1"].forEach(function (id) {
      var button = document.getElementById(id);
      if (button) { button.addEventListener("click", handleMainAction, true); }
    });

    var isEditorRoute = Boolean(editId) || query.get("template") === ACTIVITY_TYPE;
    if (isEditorRoute) {
      select.value = ACTIVITY_TYPE;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    } else {
      syncTemplate();
    }
  });
}());
