(function () {
  "use strict";

  var FIRST_RECHARGE_STORAGE_KEY = "promoFirstRechargeActivities";
  var NEW_USER_GIFT_STORAGE_KEY = "promoNewUserGiftActivities";
  var CHANNEL_CONFIG_KEY = "business.channel-management.v1";
  var ACTIVITY_TYPE = "首充奖励";
  var NEW_USER_GIFT_TYPE = "新客礼包";
  var DEFAULT_ID = "welcome-tiered-first-charge";
  var NEW_USER_GIFT_DEFAULT_ID = "new-user-gift-cycle-reset";
  var GAME_TYPES = ["小游戏", "彩票", "电子", "棋牌", "捕鱼", "视讯", "体育"];
  var APP_TYPES = ["native", "pwa", "fast"];
  var SUPPORTED_LOCALES = [
    { value: "en", label: "English" },
    { value: "pt", label: "Português" },
    { value: "es", label: "Español" }
  ];
  var query = new URLSearchParams(window.location.search);
  var editId = query.get("newUserGiftId") || query.get("firstRechargeId");
  var readOnly = query.get("mode") === "view";
  var editor = document.getElementById("firstRechargeEditor");
  var form = document.getElementById("firstRechargeForm");
  var templateSelect = document.getElementById("u3012_input");
  var tiersBody = document.getElementById("firstRechargeTiers");
  var errorNode = document.getElementById("firstRechargeError");
  var storageFailed = false;
  var original = null;
  var activeLocale = "en";
  var localizedDrafts = Object.create(null);
  var pendingLocaleImages = Object.create(null);
  var selection = { channels: [], tags: [] };
  var selectionCatalog = { channels: [], tags: [] };
  var restrictionModes = { agent: "unlimited", tags: "unlimited" };

  function currentActivityType() {
    if (query.has("newUserGiftId") || query.get("template") === NEW_USER_GIFT_TYPE ||
        templateSelect && templateSelect.value === NEW_USER_GIFT_TYPE) { return NEW_USER_GIFT_TYPE; }
    return ACTIVITY_TYPE;
  }
  function currentStorageKey() {
    return currentActivityType() === NEW_USER_GIFT_TYPE ? NEW_USER_GIFT_STORAGE_KEY : FIRST_RECHARGE_STORAGE_KEY;
  }

  function byId(id) { return document.getElementById(id); }
  function all(selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); }
  function checkedValues(selector, attribute) {
    return all(selector).filter(function (input) { return input.checked; }).map(function (input) { return input.getAttribute(attribute); });
  }
  function radioValue(name, fallback) {
    var selected = document.querySelector('input[name="' + name + '"]:checked');
    return selected ? selected.value : fallback;
  }
  function setRadioValue(name, value) {
    all('input[name="' + name + '"]').forEach(function (input) { input.checked = input.value === value; });
  }
  function defaultLocalizedContent() {
    return {
      en: { image: "" },
      pt: { image: "" },
      es: { image: "" }
    };
  }
  function localeDraft(locale) {
    if (!localizedDrafts[locale]) { localizedDrafts[locale] = { image: "" }; }
    return localizedDrafts[locale];
  }
  function defaultRecord(id, activityType) {
    var isNewUserGift = (activityType || currentActivityType()) === NEW_USER_GIFT_TYPE;
    return {
      id: id || (isNewUserGift ? NEW_USER_GIFT_DEFAULT_ID : DEFAULT_ID),
      template: isNewUserGift ? NEW_USER_GIFT_TYPE : ACTIVITY_TYPE,
      name: isNewUserGift ? NEW_USER_GIFT_TYPE : "首充礼包",
      title: isNewUserGift ? NEW_USER_GIFT_TYPE : "首充礼包",
      startTime: "",
      endTime: "",
      endTimeFallback: "",
      longTerm: false,
      packageMode: isNewUserGift ? "cycle" : "registration",
      resetCycle: isNewUserGift ? "weekly" : "daily",
      timeLimitHours: 24,
      registrationCountdown: { enabled: true, days: 1, hours: 0 },
      sort: "0",
      enabled: true,
      gameTypes: GAME_TYPES.slice(),
      participation: { mode: "all", vipLevels: [] },
      agentRestriction: { mode: "unlimited", targets: [] },
      userTagRestriction: { mode: "unlimited", tags: [] },
      participationApps: ["ios", "android", "pc"],
      sameDeviceEnabled: false,
      appTypes: [],
      introduction: isNewUserGift ? "新客可在指定周期内购买礼包，各档限购次数在周期结束后重置。" : "新会员可在注册限时内购买礼包，各档限购次数以活动配置为准。",
      bannerImage: "",
      descriptionHtml: "<p>完成礼包档位的支付后，按对应档位发放充值本金和赠金。只有支付成功的订单计入限购次数。</p>",
      localizedContent: defaultLocalizedContent(),
      tiers: [
        { id: "tier-50000", depositAmount: 50000, bonusAmount: 10000, wagerMultiple: 2, purchaseLimit: 1 },
        { id: "tier-100000", depositAmount: 100000, bonusAmount: 20000, wagerMultiple: 3, purchaseLimit: 1 },
        { id: "tier-200000", depositAmount: 200000, bonusAmount: 50000, wagerMultiple: 5, purchaseLimit: 1 }
      ],
      completionPolicy: {
        allowMultipleTiers: true,
        maxCompletionsPerTier: "configured",
        orderSource: "activity-panel",
        requireSuccessfulOrder: true,
        bindOrderToTier: true,
        idempotentSettlement: true,
        doNotStackOtherRechargePromotions: true
      },
      visible: true
    };
  }
  function readRecords() {
    var raw = window.localStorage.getItem(currentStorageKey());
    var records = raw === null ? [] : JSON.parse(raw);
    if (!Array.isArray(records) || records.some(function (record) {
      return !record || typeof record !== "object" || typeof record.id !== "string" || !record.id;
    })) { throw new Error("Invalid first recharge records"); }
    return records;
  }
  function showError(message, control) {
    errorNode.textContent = message;
    errorNode.hidden = !message;
    if (control) { control.focus(); }
  }
  function renderLocaleImage() {
    var source = localeDraft(activeLocale).image;
    var preview = byId("firstRechargeBannerPreview");
    if (source) { preview.src = source; } else { preview.removeAttribute("src"); }
    preview.hidden = !source;
    byId("firstRechargeBannerEmpty").hidden = Boolean(source);
    byId("firstRechargeBannerRemove").hidden = !source;
  }
  function uploadImage(file) {
    if (!file) { return; }
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 500 * 1024) {
      showError("请上传 JPG、PNG 或 WebP 图片，单张活动入口图最大 500KB。"); return;
    }
    var locale = activeLocale, reader = new FileReader();
    pendingLocaleImages[locale] = reader;
    reader.onload = function () {
      if (pendingLocaleImages[locale] !== reader) { return; }
      var source = String(reader.result || "");
      if (!/^data:image\/(png|jpeg|webp);base64,/i.test(source)) {
        delete pendingLocaleImages[locale];
        showError("图片读取失败，请更换有效图片。");
        return;
      }
      var preview = new Image();
      preview.onerror = function () {
        if (pendingLocaleImages[locale] !== reader) { return; }
        delete pendingLocaleImages[locale]; showError("图片读取失败，请更换有效图片。");
      };
      preview.onload = function () {
        if (pendingLocaleImages[locale] !== reader) { return; }
        delete pendingLocaleImages[locale];
        localeDraft(locale).image = source;
        if (locale === activeLocale) { renderLocaleImage(); }
        showError("");
      };
      preview.src = source;
    };
    reader.onerror = function () {
      if (pendingLocaleImages[locale] !== reader) { return; }
      delete pendingLocaleImages[locale]; showError("图片读取失败，请更换有效图片。");
    };
    reader.readAsDataURL(file);
  }
  function setLocalizedContent(record, sourceRecord) {
    var legacy = sourceRecord || record || {};
    var localized = legacy.localizedContent;
    var hasLocalized = localized && typeof localized === "object" && !Array.isArray(localized);
    localizedDrafts = Object.create(null);
    SUPPORTED_LOCALES.forEach(function (locale) {
      var source = hasLocalized && localized[locale.value] && typeof localized[locale.value] === "object" ? localized[locale.value] : {};
      var isEnglish = locale.value === "en";
      var image = typeof source.image === "string" ? source.image : (isEnglish ? legacy.bannerImage || "" : "");
      localizedDrafts[locale.value] = { image: /^data:image\/(png|jpeg|webp);base64,/i.test(image) ? image : "" };
    });
    activeLocale = "en";
    showLocale(activeLocale);
  }
  function syncLocaleTabs() {
    all("[data-fr-locale-tab]").forEach(function (button) {
      var active = button.getAttribute("data-fr-locale-tab") === activeLocale;
      button.setAttribute("aria-selected", String(active));
      button.classList.toggle("is-active", active);
      button.tabIndex = active ? 0 : -1;
    });
  }
  function showLocale(locale) {
    activeLocale = locale;
    renderLocaleImage();
    syncLocaleTabs();
  }
  function bindLocalizedContent() {
    var tabs = all("[data-fr-locale-tab]");
    tabs.forEach(function (button) {
      button.addEventListener("click", function () {
        var locale = button.getAttribute("data-fr-locale-tab");
        if (!SUPPORTED_LOCALES.some(function (item) { return item.value === locale; })) { return; }
        showLocale(locale); showError("");
      });
      button.addEventListener("keydown", function (event) {
        var index = tabs.indexOf(button);
        var next = event.key === "ArrowRight" ? (index + 1) % tabs.length : event.key === "ArrowLeft" ? (index + tabs.length - 1) % tabs.length : event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : -1;
        if (next >= 0) { event.preventDefault(); tabs[next].focus(); tabs[next].click(); }
      });
    });
    var imageInput = byId("firstRechargeBannerFile");
    byId("firstRechargeBannerUpload").addEventListener("click", function () { imageInput.click(); });
    imageInput.addEventListener("change", function () { uploadImage(imageInput.files && imageInput.files[0]); imageInput.value = ""; });
    byId("firstRechargeBannerRemove").addEventListener("click", function () {
      var reader = pendingLocaleImages[activeLocale];
      if (reader && typeof reader.abort === "function") { reader.abort(); }
      delete pendingLocaleImages[activeLocale];
      localeDraft(activeLocale).image = "";
      imageInput.value = ""; renderLocaleImage(); showError("");
    });
  }
  function hasPendingLocaleImages() {
    return SUPPORTED_LOCALES.some(function (locale) { return Boolean(pendingLocaleImages[locale.value]); });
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
  function amountMinor(value, allowZero) {
    var match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(value == null ? "" : value).trim());
    if (!match) { return null; }
    var amount = Number(match[1]) * 100 + Number(((match[2] || "") + "00").slice(0, 2));
    return Number.isSafeInteger(amount) && (allowZero ? amount >= 0 : amount > 0) ? amount : null;
  }
  function formatMinor(value) {
    var amount = (value / 100).toFixed(value % 100 ? 2 : 0);
    var parts = amount.split(".");
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return parts.join(".");
  }
  function computeTier(deposit, bonus) {
    var paid = amountMinor(deposit, false), gift = amountMinor(bonus, false);
    if (paid === null || gift === null || !Number.isSafeInteger(paid + gift)) { return null; }
    return { receipt: paid + gift, discount: Math.round((paid / (paid + gift)) * 1000) / 100 };
  }
  function refreshTierDerived(row) {
    var result = computeTier(row.querySelector('[data-fr-tier-field="depositAmount"]').value, row.querySelector('[data-fr-tier-field="bonusAmount"]').value);
    var receipt = row.querySelector('[data-fr-derived="receipt"]');
    var discount = row.querySelector('[data-fr-derived="discount"]');
    receipt.textContent = result ? formatMinor(result.receipt) : "—";
    discount.textContent = result ? result.discount.toFixed(2) + " 折" : "—";
  }
  function makeTierRow(tier) {
    var row = document.createElement("tr");
    var values = {
      depositAmount: tier.depositAmount == null ? "" : String(tier.depositAmount),
      bonusAmount: tier.bonusAmount == null ? (tier.rewardAmount == null ? "" : String(tier.rewardAmount)) : String(tier.bonusAmount),
      wagerMultiple: tier.wagerMultiple == null ? "1" : String(tier.wagerMultiple),
      purchaseLimit: tier.purchaseLimit == null ? (tier.maxPurchases == null ? "1" : String(tier.maxPurchases)) : String(tier.purchaseLimit)
    };
    row.dataset.tierId = tier.id || ("tier-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7));
    var heading = document.createElement("th"); heading.scope = "row";
    row.appendChild(heading);
    [
      { field: "depositAmount", className: "fr-amount", min: "0.01", step: "0.01", label: "充值金额" },
      { field: "bonusAmount", className: "fr-reward", min: "0.01", step: "0.01", label: "奖励金额" },
      { field: "wagerMultiple", className: "fr-multiple", min: "0", step: "0.01", label: "赠金打码倍数" }
    ].forEach(function (meta) {
      var cell = document.createElement("td");
      var input = document.createElement("input");
      input.type = "number"; input.min = meta.min; input.step = meta.step;
      input.className = meta.className; input.value = values[meta.field]; input.required = true;
      input.setAttribute("data-fr-tier-field", meta.field);
      cell.appendChild(input); row.appendChild(cell);
    });
    ["receipt", "discount"].forEach(function (field) {
      var cell = document.createElement("td"), output = document.createElement("output");
      output.setAttribute("data-fr-derived", field); output.textContent = "—";
      cell.appendChild(output); row.appendChild(cell);
    });
    var limitCell = document.createElement("td"), limit = document.createElement("input");
    limit.type = "number"; limit.min = "1"; limit.step = "1"; limit.className = "fr-limit";
    limit.value = values.purchaseLimit; limit.required = true; limit.setAttribute("data-fr-tier-field", "purchaseLimit");
    limitCell.appendChild(limit); row.appendChild(limitCell);
    var actionCell = document.createElement("td"), remove = document.createElement("button");
    remove.type = "button"; remove.className = "fr-delete-tier"; remove.setAttribute("data-remove-tier", "");
    remove.textContent = "删除"; actionCell.appendChild(remove); row.appendChild(actionCell);
    refreshTierDerived(row);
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
      ["depositAmount", "bonusAmount", "wagerMultiple", "purchaseLimit"].forEach(function (field) {
        row.querySelector('[data-fr-tier-field="' + field + '"]').setAttribute("aria-label", label + ({ depositAmount: "充值金额", bonusAmount: "奖励金额", wagerMultiple: "赠金打码倍数", purchaseLimit: "限购次数" }[field]));
      });
      var remove = row.querySelector("[data-remove-tier]");
      remove.hidden = readOnly || rows.length === 1;
      remove.setAttribute("aria-label", "删除" + label);
    });
  }
  function savedChannelOptions() {
    try {
      var config = JSON.parse(window.localStorage.getItem(CHANNEL_CONFIG_KEY) || "null");
      return config && Array.isArray(config.channels) ? config.channels.filter(function (channel) {
        return channel && typeof channel.id === "string" && typeof channel.name === "string" && channel.status !== "disabled" && channel.enabled !== false;
      }).map(function (channel) { return { id: String(channel.id), name: channel.name + (channel.code ? "（" + channel.code + "）" : "") }; }) : [];
    } catch (error) { return []; }
  }
  function savedTagOptions() {
    try {
      var store = window.MemberTagStore;
      var tags = store && typeof store.getTags === "function" ? store.getTags() : [];
      return Array.isArray(tags) ? tags.filter(function (tag) { return tag && typeof tag.id === "string" && typeof tag.name === "string" && tag.enabled !== false; }).map(function (tag) { return { id: String(tag.id), name: tag.name }; }) : [];
    } catch (error) { return []; }
  }
  function selectionLabels(kind) {
    var map = Object.create(null);
    selectionCatalog[kind].forEach(function (item) { map[item.id] = item.name; });
    return selection[kind].map(function (id) { return map[id] || id; });
  }
  function updateSelectionSummary(kind) {
    var labels = selectionLabels(kind);
    byId(kind === "channels" ? "firstRechargeChannelsSummary" : "firstRechargeTagsSummary").textContent = labels.length ? labels.join("、") : (kind === "channels" ? "请选择渠道" : "请选择用户标签");
  }
  function renderSelectionOptions(kind, queryText) {
    var container = byId(kind === "channels" ? "firstRechargeChannelsOptions" : "firstRechargeTagsOptions");
    var term = String(queryText || "").trim().toLowerCase();
    var options = selectionCatalog[kind].slice();
    selection[kind].forEach(function (id) {
      if (!options.some(function (item) { return item.id === id; })) { options.push({ id: id, name: id + "（当前不可用）" }); }
    });
    options = options.filter(function (item) { return !term || (item.name + " " + item.id).toLowerCase().indexOf(term) >= 0; });
    container.replaceChildren();
    if (!options.length) {
      var empty = document.createElement("p"); empty.className = "fr-empty-selection";
      empty.textContent = selectionCatalog[kind].length ? "没有匹配的选项。" : (kind === "channels" ? "渠道管理暂无可用渠道。" : "用户标签管理暂无可用标签。");
      container.appendChild(empty); return;
    }
    options.forEach(function (item) {
      var label = document.createElement("label"), input = document.createElement("input");
      input.type = "checkbox"; input.checked = selection[kind].indexOf(item.id) >= 0;
      input.setAttribute("data-fr-option", kind); input.setAttribute("data-fr-option-id", item.id);
      label.appendChild(input); label.appendChild(document.createTextNode(item.name)); container.appendChild(label);
    });
  }
  function closeSelection(kind) {
    var suffix = kind === "channels" ? "Channels" : "Tags";
    byId("firstRecharge" + suffix + "Dropdown").hidden = true;
    byId("firstRecharge" + suffix + "Trigger").setAttribute("aria-expanded", "false");
  }
  function openSelection(kind) {
    var suffix = kind === "channels" ? "Channels" : "Tags";
    var dropdown = byId("firstRecharge" + suffix + "Dropdown");
    dropdown.hidden = !dropdown.hidden;
    byId("firstRecharge" + suffix + "Trigger").setAttribute("aria-expanded", String(!dropdown.hidden));
    if (!dropdown.hidden) {
      var search = byId("firstRecharge" + suffix + "Search");
      renderSelectionOptions(kind, search.value); search.focus();
    }
  }
  function syncRestrictionFields() {
    restrictionModes.agent = radioValue("firstRechargeAgentMode", "unlimited");
    restrictionModes.tags = radioValue("firstRechargeTagMode", "unlimited");
    byId("firstRechargeChannelsField").hidden = restrictionModes.agent === "unlimited";
    byId("firstRechargeTagsField").hidden = restrictionModes.tags === "unlimited";
    if (restrictionModes.agent === "unlimited") { closeSelection("channels"); }
    if (restrictionModes.tags === "unlimited") { closeSelection("tags"); }
  }
  function syncParticipants() {
    var allMembers = byId("firstRechargeAllMembers").checked;
    all('[data-fr-vip]').forEach(function (input) { input.disabled = allMembers || readOnly; });
  }
  function syncLongTerm() {
    var end = byId("firstRechargeEndTime"), longTerm = byId("firstRechargeLongTerm").checked;
    if (longTerm) { if (end.value) { end.dataset.longTermFallback = end.value; } end.value = ""; }
    else if (!end.value) { end.value = end.dataset.longTermFallback || ""; }
    end.disabled = longTerm || readOnly; end.required = !longTerm && !readOnly;
  }
  function syncPackageMode() {
    var mode = radioValue("firstRechargePackageMode", "registration");
    byId("firstRechargeTimeLimitHint").textContent = mode === "registration"
      ? "注册后开始计时，默认 24 小时。"
      : "每日限时沿用后台现有礼包模板规则。";
  }
  function syncCycleFields() {
    var isNewUserGift = currentActivityType() === NEW_USER_GIFT_TYPE;
    var modeField = byId("firstRechargePackageModeField");
    var hoursField = byId("firstRechargeLimitHoursField");
    var cycleField = byId("firstRechargeCycleField");
    var limitHours = byId("firstRechargeLimitHours");
    if (modeField) { modeField.hidden = isNewUserGift; }
    if (hoursField) { hoursField.hidden = isNewUserGift; }
    if (cycleField) { cycleField.hidden = !isNewUserGift; }
    all('input[name="firstRechargePackageMode"]').forEach(function (input) { input.disabled = isNewUserGift || readOnly; });
    if (limitHours) { limitHours.disabled = isNewUserGift || readOnly; }
    if (byId("firstRechargeResetCycle")) { byId("firstRechargeResetCycle").disabled = !isNewUserGift || readOnly; }
  }
  function updateDescriptionCount() {
    var text = byId("firstRechargeDescription").innerText || "";
    byId("firstRechargeDescriptionCount").textContent = "Character Count: " + text.replace(/\s/g, "").length;
  }
  function normalizeRecord(source) {
    var activityType = source.template === NEW_USER_GIFT_TYPE ? NEW_USER_GIFT_TYPE : (source.template || currentActivityType());
    var record = Object.assign(defaultRecord(source.id, activityType), source);
    var countdown = source.registrationCountdown && typeof source.registrationCountdown === "object" ? source.registrationCountdown : {};
    if (source.timeLimitHours == null) {
      record.timeLimitHours = countdown.enabled ? Number(countdown.days || 0) * 24 + Number(countdown.hours || 0) : 24;
    }
    if (["registration", "daily", "cycle"].indexOf(record.packageMode) < 0) { record.packageMode = activityType === NEW_USER_GIFT_TYPE ? "cycle" : "registration"; }
    if (["daily", "weekly", "monthly"].indexOf(record.resetCycle) < 0) { record.resetCycle = "weekly"; }
    if (!record.participation || typeof record.participation !== "object") { record.participation = { mode: "all", vipLevels: [] }; }
    if (!Array.isArray(record.gameTypes)) { record.gameTypes = GAME_TYPES.slice(); }
    if (!Array.isArray(record.participationApps)) { record.participationApps = ["ios", "android", "pc"]; }
    if (!record.agentRestriction || typeof record.agentRestriction !== "object") { record.agentRestriction = { mode: "unlimited", targets: [] }; }
    if (!record.userTagRestriction || typeof record.userTagRestriction !== "object") { record.userTagRestriction = { mode: "unlimited", tags: [] }; }
    if (!Array.isArray(record.agentRestriction.targets)) { record.agentRestriction.targets = []; }
    if (!Array.isArray(record.userTagRestriction.tags)) { record.userTagRestriction.tags = Array.isArray(record.userTagRestriction.tagIds) ? record.userTagRestriction.tagIds : []; }
    var appType = record.appType || (Array.isArray(record.appTypes) ? record.appTypes[0] : "") || "";
    record.appTypes = appType ? [String(appType)] : [];
    record.sameDeviceEnabled = typeof record.sameDeviceEnabled === "boolean" ? record.sameDeviceEnabled : Number(record.sameDeviceLimit) > 0;
    record.introduction = typeof record.introduction === "string" ? record.introduction : "新会员可在注册限时内购买礼包，各档限购次数以活动配置为准。";
    record.sort = record.sort == null ? "0" : String(record.sort);
    record.tiers = Array.isArray(source.tiers) ? source.tiers.map(function (tier, index) {
      var defaults = defaultRecord().tiers[index] || {};
      return {
        id: String(tier.id || "tier-" + (index + 1)),
        depositAmount: tier.depositAmount == null ? (tier.paid == null ? "" : tier.paid) : tier.depositAmount,
        bonusAmount: tier.bonusAmount == null ? (tier.rewardAmount == null ? (tier.bonus == null ? defaults.bonusAmount : tier.bonus) : tier.rewardAmount) : tier.bonusAmount,
        wagerMultiple: tier.wagerMultiple == null ? (source.wagerMultiple == null ? (defaults.wagerMultiple || 1) : source.wagerMultiple) : tier.wagerMultiple,
        purchaseLimit: tier.purchaseLimit == null ? (tier.maxPurchases == null ? 1 : tier.maxPurchases) : tier.purchaseLimit
      };
    }) : defaultRecord().tiers;
    return record;
  }
  function applyRecord(record) {
    var activityType = record.template === NEW_USER_GIFT_TYPE ? NEW_USER_GIFT_TYPE : ACTIVITY_TYPE;
    byId("firstRechargeTemplate").value = activityType === NEW_USER_GIFT_TYPE ? "新客礼包（New User Bonus）" : "首充礼包（Welcome Bonus）";
    document.getElementById("firstRechargeName").value = record.name === "新客礼包" || !record.name ? (activityType === NEW_USER_GIFT_TYPE ? NEW_USER_GIFT_TYPE : "首充礼包") : record.name;
    byId("firstRechargeStartTime").value = record.startTime || "";
    byId("firstRechargeEndTime").value = record.longTerm ? "" : record.endTime || record.endTimeFallback || "";
    byId("firstRechargeEndTime").dataset.longTermFallback = record.endTimeFallback || record.endTime || "";
    byId("firstRechargeLongTerm").checked = record.longTerm === true;
    byId("firstRechargeSort").value = record.sort;
    setRadioValue("firstRechargeStatus", record.enabled === false ? "disabled" : "enabled");
    setRadioValue("firstRechargePackageMode", record.packageMode === "cycle" ? "registration" : record.packageMode);
    byId("firstRechargeLimitHours").value = String(record.timeLimitHours || 24);
    byId("firstRechargeResetCycle").value = record.resetCycle || "weekly";
    all('[data-fr-game]').forEach(function (input) { input.checked = record.gameTypes.indexOf(input.getAttribute("data-fr-game")) >= 0; });
    byId("firstRechargeAllMembers").checked = record.participation.mode === "all" || !Array.isArray(record.participation.vipLevels) || !record.participation.vipLevels.length;
    all('[data-fr-vip]').forEach(function (input) { input.checked = (record.participation.vipLevels || []).indexOf(input.getAttribute("data-fr-vip")) >= 0; });
    restrictionModes.agent = ["unlimited", "excludeChannel", "includeChannel"].indexOf(record.agentRestriction.mode) >= 0 ? record.agentRestriction.mode : "unlimited";
    restrictionModes.tags = ["unlimited", "exclude", "include"].indexOf(record.userTagRestriction.mode) >= 0 ? record.userTagRestriction.mode : "unlimited";
    setRadioValue("firstRechargeAgentMode", restrictionModes.agent);
    setRadioValue("firstRechargeTagMode", restrictionModes.tags);
    selection.channels = record.agentRestriction.targets.map(String);
    selection.tags = record.userTagRestriction.tags.map(String);
    all('[data-fr-app]').forEach(function (input) { input.checked = record.participationApps.indexOf(input.getAttribute("data-fr-app")) >= 0; });
    byId("firstRechargeSameDeviceEnabled").checked = record.sameDeviceEnabled === true;
    var appType = record.appTypes[0] || "";
    if (appType && APP_TYPES.indexOf(appType) < 0) {
      var unavailable = document.createElement("option"); unavailable.value = appType; unavailable.textContent = appType + "（当前不可用）";
      byId("firstRechargeAppType").appendChild(unavailable);
    }
    byId("firstRechargeAppType").value = appType;
    byId("firstRechargeTitle").value = record.title === "新客礼包" || !record.title ? (activityType === NEW_USER_GIFT_TYPE ? NEW_USER_GIFT_TYPE : "首充礼包") : record.title;
    byId("firstRechargeIntroduction").value = record.introduction;
    if (typeof record.descriptionHtml === "string") { byId("firstRechargeDescription").innerHTML = sanitizeDescription(record.descriptionHtml); }
    renderTiers(record.tiers);
    syncRestrictionFields(); syncParticipants(); syncLongTerm(); syncPackageMode(); syncCycleFields(); updateDescriptionCount();
    ["channels", "tags"].forEach(function (kind) { updateSelectionSummary(kind); renderSelectionOptions(kind, ""); });
  }
  function loadRecord() {
    try {
      var records = readRecords();
      original = editId ? records.find(function (record) { return record.id === editId; }) : null;
      if (editId && !original && editId === DEFAULT_ID) { original = defaultRecord(DEFAULT_ID, ACTIVITY_TYPE); }
      if (editId && !original && editId === NEW_USER_GIFT_DEFAULT_ID) { original = defaultRecord(NEW_USER_GIFT_DEFAULT_ID, NEW_USER_GIFT_TYPE); }
      if (editId && !original) { storageFailed = true; showError("未找到该礼包活动，请返回活动列表重新选择。"); return; }
      var record = normalizeRecord(original || defaultRecord());
      applyRecord(record);
      setLocalizedContent(record, original || record);
    } catch (error) {
      storageFailed = true;
      showError("活动配置读取失败，未覆盖原有数据。请检查浏览器存储后重试。");
    }
  }
  function setReadOnly() {
    if (!readOnly) { return; }
    document.body.classList.add("first-charge-readonly");
    form.querySelectorAll("input, select, textarea, button").forEach(function (control) { control.disabled = true; });
    byId("firstRechargeDescription").setAttribute("contenteditable", "false");
    var cancelText = document.querySelector("#u5_text span");
    if (cancelText) { cancelText.textContent = "返回"; }
  }
  function collectRecord() {
    var record = Object.assign({}, original || defaultRecord());
    var activityType = currentActivityType();
    var isNewUserGift = activityType === NEW_USER_GIFT_TYPE;
    var mode = radioValue("firstRechargePackageMode", "registration");
    var timeLimitHours = byId("firstRechargeLimitHours").value;
    var appType = byId("firstRechargeAppType").value;
    var vipLevels = checkedValues('[data-fr-vip]:checked', "data-fr-vip");
    var gameTypes = checkedValues('[data-fr-game]:checked', "data-fr-game");
    var hours = Number(timeLimitHours);
    record.id = editId || (isNewUserGift ? "new-user-gift-" + Date.now() : DEFAULT_ID);
    record.template = activityType;
    record.name = byId("firstRechargeName").value.trim();
    record.title = byId("firstRechargeTitle").value.trim();
    record.startTime = byId("firstRechargeStartTime").value;
    record.endTime = byId("firstRechargeLongTerm").checked ? "" : byId("firstRechargeEndTime").value;
    record.endTimeFallback = byId("firstRechargeEndTime").dataset.longTermFallback || "";
    record.longTerm = byId("firstRechargeLongTerm").checked;
    record.packageMode = isNewUserGift ? "cycle" : mode;
    record.resetCycle = isNewUserGift ? byId("firstRechargeResetCycle").value : record.resetCycle || "daily";
    record.timeLimitHours = timeLimitHours;
    record.registrationCountdown = { enabled: !isNewUserGift && mode === "registration", days: Math.floor(hours / 24), hours: hours % 24 };
    record.sort = byId("firstRechargeSort").value;
    record.enabled = radioValue("firstRechargeStatus", "enabled") === "enabled";
    record.gameTypes = gameTypes;
    record.wagerGames = gameTypes;
    record.participation = { mode: byId("firstRechargeAllMembers").checked ? "all" : "vip", vipLevels: vipLevels };
    record.agentRestriction = { mode: restrictionModes.agent, targets: selection.channels.slice() };
    record.userTagRestriction = { mode: restrictionModes.tags, tags: selection.tags.slice() };
    record.participationApps = checkedValues('[data-fr-app]:checked', "data-fr-app");
    record.sameDeviceEnabled = byId("firstRechargeSameDeviceEnabled").checked;
    record.appType = appType;
    record.appTypes = appType ? [appType] : [];
    record.localizedContent = {};
    SUPPORTED_LOCALES.forEach(function (locale) {
      record.localizedContent[locale.value] = { image: localeDraft(locale.value).image || "" };
    });
    record.introduction = byId("firstRechargeIntroduction").value.trim();
    record.bannerImage = localizedDrafts.en.image || "";
    record.descriptionHtml = sanitizeDescription(byId("firstRechargeDescription").innerHTML);
    record.tiers = Array.prototype.map.call(tiersBody.querySelectorAll("tr"), function (row) {
      var tier = {
        id: row.dataset.tierId,
        depositAmount: Number(row.querySelector('[data-fr-tier-field="depositAmount"]').value),
        bonusAmount: Number(row.querySelector('[data-fr-tier-field="bonusAmount"]').value),
        wagerMultiple: Number(row.querySelector('[data-fr-tier-field="wagerMultiple"]').value),
        purchaseLimit: Number(row.querySelector('[data-fr-tier-field="purchaseLimit"]').value)
      };
      tier.rewardAmount = tier.bonusAmount;
      tier.maxPurchases = tier.purchaseLimit;
      return tier;
    });
    record.completionPolicy = {
      allowMultipleTiers: true,
      maxCompletionsPerTier: "configured",
      orderSource: "activity-panel",
      requireSuccessfulOrder: true,
      bindOrderToTier: true,
      idempotentSettlement: true,
      doNotStackOtherRechargePromotions: true
    };
    record.visible = original ? original.visible !== false : true;
    delete record.wagerMultiple;
    return record;
  }
  function validateRecord(record) {
    var isNewUserGift = record.template === NEW_USER_GIFT_TYPE;
    if (!record.name) { return { message: "请输入活动名称。", control: byId("firstRechargeName") }; }
    if (!record.title) { return { message: "请输入活动标题。", control: byId("firstRechargeTitle") }; }
    var startTime = new Date(record.startTime).getTime(), endTime = new Date(record.endTime).getTime();
    if (!Number.isFinite(startTime) || (!record.longTerm && (!Number.isFinite(endTime) || endTime <= startTime))) { return { message: "请配置有效活动时间，结束时间须晚于开始时间。", control: byId("firstRechargeStartTime") }; }
    if (!/^\d+$/.test(String(record.sort)) || !Number.isSafeInteger(Number(record.sort)) || Number(record.sort) < 0) { return { message: "活动排序须为不小于 0 的整数。", control: byId("firstRechargeSort") }; }
    if (isNewUserGift) {
      if (["daily", "weekly", "monthly"].indexOf(record.resetCycle) < 0) { return { message: "请选择有效的礼包重置周期。", control: byId("firstRechargeResetCycle") }; }
    } else if (["registration", "daily"].indexOf(record.packageMode) < 0 || !/^\d+$/.test(String(record.timeLimitHours)) || !Number.isSafeInteger(Number(record.timeLimitHours)) || Number(record.timeLimitHours) < 1) {
      return { message: "礼包限时时长须为大于 0 的整数小时。", control: byId("firstRechargeLimitHours") };
    }
    if (!record.gameTypes.length) { return { message: "至少选择一种打码适用游戏类型。", control: document.querySelector('[data-fr-game]') }; }
    if (record.participation.mode !== "all" && !record.participation.vipLevels.length) { return { message: "请选择至少一个参与 VIP 等级。", control: document.querySelector('[data-fr-vip]') }; }
    if (record.agentRestriction.mode !== "unlimited" && !record.agentRestriction.targets.length) { return { message: "选择代理限制后至少选择一个渠道。", control: byId("firstRechargeChannelsTrigger") }; }
    if (record.userTagRestriction.mode !== "unlimited" && !record.userTagRestriction.tags.length) { return { message: "选择标签限制后至少选择一个用户标签。", control: byId("firstRechargeTagsTrigger") }; }
    if (!record.participationApps.length) { return { message: "至少保留一个可参与活动的 APP 端。", control: document.querySelector('[data-fr-app]') }; }
    if (record.appTypes.length > 1 || record.appTypes.some(function (type) { return APP_TYPES.indexOf(type) < 0; })) { return { message: "请选择有效的 APP 类型。", control: byId("firstRechargeAppType") }; }
    if (!record.introduction || record.introduction.length > 200) { return { message: "活动简介须填写且不超过 200 字。", control: byId("firstRechargeIntroduction") }; }
    var description = byId("firstRechargeDescription").innerText || "";
    if (!description.trim() || description.length > 4000) { return { message: "活动说明须填写且不超过 4000 字。", control: byId("firstRechargeDescription") }; }
    if (!record.tiers.length) { return { message: "请至少保留一个奖励档位。", control: byId("firstRechargeAddTier") }; }
    var previousAmount = 0;
    for (var index = 0; index < record.tiers.length; index += 1) {
      var tier = record.tiers[index];
      var deposit = amountMinor(tier.depositAmount, false), bonus = amountMinor(tier.bonusAmount, false);
      var multiple = amountMinor(tier.wagerMultiple, true);
      if (deposit === null || bonus === null || multiple === null || !Number.isSafeInteger(Number(tier.purchaseLimit)) || Number(tier.purchaseLimit) < 1 || !/^\d+$/.test(String(tier.purchaseLimit))) {
        return { message: "第" + (index + 1) + "档金额须大于 0，赠金打码倍数须不小于 0，限购次数须为正整数。", control: tiersBody.querySelectorAll('[data-fr-tier-field="depositAmount"]')[index] };
      }
      if (deposit <= previousAmount) { return { message: "充值金额须从低到高递增，不能重复。", control: tiersBody.querySelectorAll('[data-fr-tier-field="depositAmount"]')[index] }; }
      previousAmount = deposit;
    }
    return null;
  }
  function save() {
    if (readOnly || storageFailed) { return; }
    if (hasPendingLocaleImages()) { showError("活动入口图仍在读取，请完成后再保存。"); return; }
    showError("");
    if (!form.reportValidity()) { return; }
    var record = collectRecord();
    var issue = validateRecord(record);
    if (issue) { showError(issue.message, issue.control); return; }
    record.sort = Number(record.sort);
    record.timeLimitHours = Number(record.timeLimitHours);
    record.registrationCountdown.days = Number(record.registrationCountdown.days);
    record.registrationCountdown.hours = Number(record.registrationCountdown.hours);
    try {
      var records = readRecords();
      var index = records.findIndex(function (item) { return item.id === record.id; });
      if (editId && index < 0 && editId !== DEFAULT_ID && editId !== NEW_USER_GIFT_DEFAULT_ID) { showError("该活动已被删除，请返回列表重新选择。"); return; }
      if (index < 0) { records.push(record); } else { records[index] = record; }
      window.localStorage.setItem(currentStorageKey(), JSON.stringify(records));
    } catch (error) { showError("保存失败，请检查浏览器存储权限或空间后重试；当前输入已保留。"); return; }
    window.location.href = "优惠活动列表.html";
  }
  function goBack() { window.location.href = "优惠活动列表.html"; }
  function syncTemplate() {
    var selectedType = templateSelect && templateSelect.value;
    var active = selectedType === ACTIVITY_TYPE || selectedType === NEW_USER_GIFT_TYPE;
    var isNewUserGift = selectedType === NEW_USER_GIFT_TYPE;
    if (active && !editId) {
      if (byId("firstRechargeName").value === "首充礼包" || byId("firstRechargeName").value === "新客礼包") { byId("firstRechargeName").value = isNewUserGift ? NEW_USER_GIFT_TYPE : "首充礼包"; }
      if (byId("firstRechargeTitle").value === "首充礼包" || byId("firstRechargeTitle").value === "新客礼包") { byId("firstRechargeTitle").value = isNewUserGift ? NEW_USER_GIFT_TYPE : "首充礼包"; }
    }
    byId("firstRechargeTemplate").value = isNewUserGift ? "新客礼包（New User Bonus）" : "首充礼包（Welcome Bonus）";
    document.body.classList.toggle("first-charge-template-active", Boolean(active));
    if (readOnly) { document.body.classList.toggle("first-charge-readonly", Boolean(active)); }
    var submitText = document.querySelector("#u4_text span");
    if (submitText) { submitText.textContent = active ? "确定" : "提交"; }
    var cancelText = document.querySelector("#u5_text span");
    if (cancelText) { cancelText.textContent = active && readOnly ? "返回" : "取消"; }
    editor.hidden = !active;
    if (active) { syncCycleFields(); }
  }
  function handleMainAction(event) {
    if (!document.body.classList.contains("first-charge-template-active")) { return; }
    event.preventDefault(); event.stopImmediatePropagation();
    if (event.currentTarget.id === "u4") { save(); } else { goBack(); }
  }
  function prepareSelectionCatalog() {
    selectionCatalog.channels = savedChannelOptions();
    selectionCatalog.tags = savedTagOptions();
    ["channels", "tags"].forEach(function (kind) { updateSelectionSummary(kind); renderSelectionOptions(kind, ""); });
  }
  function ready(callback) {
    if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", callback); return; }
    callback();
  }

  ready(function () {
    if (!editor || !form || !templateSelect || !tiersBody || !errorNode) { return; }
    prepareSelectionCatalog();
    loadRecord();
    bindLocalizedContent();
    setReadOnly();
    templateSelect.addEventListener("change", syncTemplate);
    byId("firstRechargeLongTerm").addEventListener("change", syncLongTerm);
    byId("firstRechargeAllMembers").addEventListener("change", syncParticipants);
    byId("firstRechargeLimitHours").addEventListener("input", function () { showError(""); });
    byId("firstRechargeResetCycle").addEventListener("change", function () { showError(""); });
    all('input[name="firstRechargePackageMode"]').forEach(function (input) { input.addEventListener("change", syncPackageMode); });
    all('input[name="firstRechargeAgentMode"], input[name="firstRechargeTagMode"]').forEach(function (input) { input.addEventListener("change", syncRestrictionFields); });
    all('[data-fr-vip]').forEach(function (input) { input.addEventListener("change", function () { if (input.checked) { byId("firstRechargeAllMembers").checked = false; syncParticipants(); } }); });
    all('[data-fr-app], [data-fr-game]').forEach(function (input) { input.addEventListener("change", function () { showError(""); }); });
    ["channels", "tags"].forEach(function (kind) {
      var suffix = kind === "channels" ? "Channels" : "Tags";
      byId("firstRecharge" + suffix + "Trigger").addEventListener("click", function () { openSelection(kind); });
      byId("firstRecharge" + suffix + "Search").addEventListener("input", function () { renderSelectionOptions(kind, this.value); });
      byId("firstRecharge" + suffix + "Options").addEventListener("change", function (event) {
        var input = event.target.closest('[data-fr-option="' + kind + '"]');
        if (!input) { return; }
        var id = input.getAttribute("data-fr-option-id"), index = selection[kind].indexOf(id);
        if (input.checked && index < 0) { selection[kind].push(id); }
        if (!input.checked && index >= 0) { selection[kind].splice(index, 1); }
        updateSelectionSummary(kind); showError("");
      });
    });
    document.addEventListener("click", function (event) {
      ["channels", "tags"].forEach(function (kind) {
        var suffix = kind === "channels" ? "Channels" : "Tags";
        var dropdown = byId("firstRecharge" + suffix + "Dropdown");
        if (!dropdown.hidden && !dropdown.parentNode.contains(event.target)) { closeSelection(kind); }
      });
    });
    form.addEventListener("click", function (event) {
      var button = event.target.closest("button");
      if (!button) { return; }
      if (button.hasAttribute("data-fr-select-done")) { closeSelection(button.getAttribute("data-fr-select-done")); }
    });
    form.querySelectorAll("[data-fr-command]").forEach(function (button) {
      button.addEventListener("mousedown", function (event) { event.preventDefault(); });
      button.addEventListener("click", function () {
        var description = byId("firstRechargeDescription");
        description.focus(); document.execCommand(button.getAttribute("data-fr-command"), false, null); updateDescriptionCount();
      });
    });
    byId("firstRechargeDescription").addEventListener("paste", function (event) {
      event.preventDefault();
      if (event.clipboardData) { document.execCommand("insertText", false, event.clipboardData.getData("text/plain")); }
    });
    byId("firstRechargeDescription").addEventListener("input", updateDescriptionCount);
    byId("firstRechargeAddTier").addEventListener("click", function () {
      if (readOnly) { return; }
      tiersBody.appendChild(makeTierRow({ id: "tier-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7), wagerMultiple: 1, purchaseLimit: 1 }));
      syncTierLabels(); tiersBody.lastElementChild.querySelector('[data-fr-tier-field="depositAmount"]').focus();
    });
    tiersBody.addEventListener("input", function (event) {
      var row = event.target.closest("tr");
      if (row) { refreshTierDerived(row); }
      showError("");
    });
    tiersBody.addEventListener("click", function (event) {
      var button = event.target.closest("[data-remove-tier]");
      if (!button || readOnly || tiersBody.rows.length <= 1) { return; }
      button.closest("tr").remove(); syncTierLabels();
    });
    ["u4", "u5", "u1"].forEach(function (id) {
      var button = byId(id);
      if (button) { button.addEventListener("click", handleMainAction, true); }
    });
    var isEditorRoute = Boolean(editId) || query.get("template") === ACTIVITY_TYPE || query.get("template") === NEW_USER_GIFT_TYPE;
    if (isEditorRoute) {
      templateSelect.value = currentActivityType();
      templateSelect.dispatchEvent(new Event("change", { bubbles: true }));
    } else { syncTemplate(); }
  });
}());
