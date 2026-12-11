(function () {
  "use strict";

  var STORAGE_KEY = "business.join-us-share.v1";
  var GROUP_STORAGE_KEY = "business.join-us-share.groups.v1";
  var MAX_GROUPS = 5;
  var CHANNELS = [
    { id: "whatsapp", label: "WhatsApp" },
    { id: "telegram", label: "Telegram" },
    { id: "x", label: "X / Twitter" },
    { id: "line", label: "LINE" }
  ];
  var GAME_LABELS = { casual: "休闲", slots: "老虎机", sports: "体育" };
  var IMAGE_OPTIONS = [
    { key: "sample-join", label: "Join us 分享卡片", title: "JOIN & WIN", copy: "Invite friends · Get rewards", action: "SHARE NOW" },
    { key: "sample-rewards", label: "好友奖励卡片", title: "SHARE & EARN", copy: "Invite friends and earn rewards", action: "INVITE NOW" },
    { key: "sample-india", label: "India 活动卡片", title: "JOIN US INDIA", copy: "Share the event with your friends", action: "JOIN TODAY" }
  ];
  var DEFAULT_STATE = {
    schemaVersion: 1,
    campaignName: "Join us（India）",
    title: "Join us",
    rewardTarget: "",
    turnoverGames: [],
    activityEnabled: true,
    startAt: "",
    endAt: "",
    longTerm: false,
    channels: { whatsapp: true, telegram: true, x: true, line: true },
    rewardMode: "",
    dailyClaimLimit: "",
    apps: ["iOS", "Android", "PC"],
    kycRequired: "",
    sameIpLimit: "",
    sameDeviceEnabled: false,
    sameDeviceLimit: "",
    appType: "all",
    agentMode: "unlimited",
    agentIds: [],
    tagMode: "unlimited",
    tagIds: [],
    groups: [{ id: "group-1", ogKey: "follow-default", imageKey: "sample-join", title: "Invite friends, get rewards", copy: "Join us and share the rewards with your friends.", link: "/activityDetail?id=join_us_india", saved: true }],
    minReward: "",
    maxReward: "",
    wagerMultiplier: "",
    description: "Invite friends. Share the event and earn rewards."
  };

  var page;
  var state;
  var editing = false;
  var activeGroupIndex = 0;
  var pendingOgKey = "";
  var pendingImageKey = "";
  var toastTimer = null;

  function ready(callback) {
    if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", callback); }
    else { callback(); }
  }

  function copy(value) { return JSON.parse(JSON.stringify(value)); }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function getStorage(key) {
    try { return window.localStorage.getItem(key); }
    catch (error) { return null; }
  }

  function setStorage(key, value) {
    try { window.localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (error) { return false; }
  }

  function loadState() {
    var next = copy(DEFAULT_STATE);
    var saved;
    var savedGroups;
    try { saved = JSON.parse(getStorage(STORAGE_KEY) || "null"); } catch (error) { saved = null; }
    if (saved && saved.schemaVersion === 1 && typeof saved === "object") {
      Object.keys(next).forEach(function (key) {
        if (Object.prototype.hasOwnProperty.call(saved, key)) { next[key] = saved[key]; }
      });
      if (next.campaignName === "Join us · India") { next.campaignName = "Join us（India）"; }
    }
    try { savedGroups = JSON.parse(getStorage(GROUP_STORAGE_KEY) || "null"); } catch (groupError) { savedGroups = null; }
    if (Array.isArray(savedGroups) && savedGroups.length >= 1 && savedGroups.length <= MAX_GROUPS) { next.groups = savedGroups; }
    if (!Array.isArray(next.groups) || !next.groups.length || next.groups.length > MAX_GROUPS) { next.groups = copy(DEFAULT_STATE.groups); }
    if (!next.channels || typeof next.channels !== "object") { next.channels = copy(DEFAULT_STATE.channels); }
    if (!Array.isArray(next.apps)) { next.apps = copy(DEFAULT_STATE.apps); }
    if (!Array.isArray(next.turnoverGames)) { next.turnoverGames = []; }
    if (!Array.isArray(next.agentIds)) { next.agentIds = []; }
    if (!Array.isArray(next.tagIds)) { next.tagIds = []; }
    return next;
  }

  function pageQuery(selector) { return page.querySelector(selector); }
  function pageAll(selector) { return Array.prototype.slice.call(page.querySelectorAll(selector)); }

  function getOgOptions() {
    var library = window.OG_SHARED_LIBRARY;
    var result = [{ value: "follow-default", label: "站点默认 OG", description: "继承站点默认分享卡片", type: "站点 OG" }];
    if (!library || !Array.isArray(library.activityOptions)) { return result; }
    library.activityOptions.forEach(function (option) {
      var key = option.value === "follow-default" ? "site-default" : option.key;
      var row = typeof library.findByKey === "function" ? library.findByKey(key) : null;
      if (!row || row.status !== "on" || option.value === "follow-default") { return; }
      result.push({ value: option.value, label: option.label || row.name, description: row.description || "活动分享卡片", type: row.typeLabel || "活动 OG" });
    });
    return result;
  }

  function getImage(key) {
    for (var index = 0; index < IMAGE_OPTIONS.length; index += 1) {
      if (IMAGE_OPTIONS[index].key === key) { return IMAGE_OPTIONS[index]; }
    }
    return IMAGE_OPTIONS[0];
  }

  function renderGroup(group, index) {
    var ogOptions = getOgOptions();
    var optionHtml = ogOptions.map(function (option) {
      return '<option value="' + escapeHtml(option.value) + '"' + (option.value === group.ogKey ? " selected" : "") + ">" + escapeHtml(option.label) + "</option>";
    }).join("");
    var image = getImage(group.imageKey);
    var statusText = group.saved ? "已保存" : "未保存";
    return '' +
      '<article class="ju-group-card" data-ju-group data-group-index="' + index + '" data-group-id="' + escapeHtml(group.id || ("group-" + (index + 1))) + '" data-image-key="' + escapeHtml(image.key) + '">' +
        '<div class="ju-group-head"><div><span class="ju-group-number">素材组 ' + (index + 1) + '</span><span class="ju-group-status' + (group.saved ? "" : " is-draft") + '" data-ju-group-status>' + statusText + '</span></div><button class="ju-text-button ju-danger-button" type="button" data-ju-action="delete-group" data-ju-editable' + (index === 0 ? " disabled" : "") + '>删除</button></div>' +
        '<div class="ju-form-grid ju-group-grid">' +
          '<label class="ju-field ju-field-wide"><span>OG 配置</span><div class="ju-inline-select"><select class="cl-select" data-ju-group-field="ogKey" data-ju-editable>' + optionHtml + '</select><button class="cl-btn cl-btn-secondary" type="button" data-ju-action="open-og" data-ju-editable>选择 OG</button></div><small>当前预选仅为演示；活动级与单组覆盖方式待确认。</small></label>' +
          '<div class="ju-field ju-image-field"><span>分享图片</span><div class="ju-share-image ju-image-' + escapeHtml(image.key) + '" data-ju-image-preview><div class="ju-share-image-inner"><strong>' + escapeHtml(image.title) + '</strong><small>' + escapeHtml(image.copy) + '</small><span>' + escapeHtml(image.action) + '</span></div></div><button class="cl-btn cl-btn-secondary" type="button" data-ju-action="open-image" data-ju-editable>更换图片</button></div>' +
          '<div class="ju-field ju-group-copy-fields"><label><span>分享标题</span><input class="cl-input" type="text" data-ju-group-field="title" data-ju-editable value="' + escapeHtml(group.title) + '" maxlength="100"></label><label><span>分享文案</span><textarea class="cl-input" rows="3" data-ju-group-field="copy" data-ju-editable maxlength="500">' + escapeHtml(group.copy) + '</textarea></label><label><span>分享链接</span><input class="cl-input" type="text" data-ju-group-field="link" data-ju-editable value="' + escapeHtml(group.link) + '" maxlength="300"></label></div>' +
        '</div>' +
        '<div class="ju-preview-row"><div class="ju-preview-card"><div class="ju-preview-image ju-image-' + escapeHtml(image.key) + '" data-ju-preview-image><div class="ju-share-image-inner"><strong>' + escapeHtml(image.title) + '</strong><small>' + escapeHtml(image.copy) + '</small><span>' + escapeHtml(image.action) + '</span></div></div><div class="ju-preview-copy"><strong data-ju-preview-title>' + escapeHtml(group.title) + '</strong><p data-ju-preview-copy>' + escapeHtml(group.copy) + '</p><span data-ju-preview-link>' + escapeHtml(group.link) + '</span></div></div><div class="ju-preview-checks"><span>✓ 图片</span><span>✓ 文案</span><span>✓ 活动链接</span><small>WhatsApp、Telegram、X、LINE 使用同组内容。</small></div></div>' +
        '<div class="ju-group-footer"><span data-ju-group-feedback aria-live="polite"></span><button class="cl-btn cl-btn-secondary" type="button" data-ju-action="save-group" data-ju-editable disabled>保存本组</button></div>' +
      '</article>';
  }

  function renderGroups() {
    var target = pageQuery("[data-ju-groups]");
    if (!target) { return; }
    target.innerHTML = state.groups.map(renderGroup).join("");
    var addButton = pageQuery('[data-ju-action="add-group"]');
    if (addButton) {
      addButton.disabled = !editing || state.groups.length >= MAX_GROUPS;
      addButton.textContent = state.groups.length >= MAX_GROUPS ? "已达 5 组上限" : "＋ 添加素材组";
    }
    setEditableControls(editing);
  }

  function getFieldValue(key) {
    var control = pageQuery('[data-ju-field="' + key + '"]');
    if (!control) { return ""; }
    return control.type === "checkbox" ? control.checked : control.value;
  }

  function getRadioValue(name, fallback) {
    var selected = pageQuery('input[name="' + name + '"]:checked');
    return selected ? selected.value : fallback;
  }

  function currentPickerValues(kind) {
    var selector = '[data-ju-picker-options="' + kind + '"] input[type="checkbox"]:checked';
    return pageAll(selector).map(function (input) { return String(input.value); });
  }

  function collectState() {
    var next = copy(state || DEFAULT_STATE);
    ["campaignName", "title", "rewardTarget", "startAt", "endAt", "longTerm", "dailyClaimLimit", "kycRequired", "sameIpLimit", "sameDeviceLimit", "appType", "minReward", "maxReward", "wagerMultiplier", "description"].forEach(function (key) {
      next[key] = getFieldValue(key);
    });
    next.activityEnabled = pageQuery('[data-ju-switch="activityEnabled"]').getAttribute("aria-checked") === "true";
    next.sameDeviceEnabled = pageQuery('[data-ju-switch="sameDeviceEnabled"]').getAttribute("aria-checked") === "true";
    next.channels = {};
    CHANNELS.forEach(function (channel) {
      var input = pageQuery('[data-ju-channel="' + channel.id + '"]');
      next.channels[channel.id] = Boolean(input && input.checked);
    });
    next.apps = pageAll("[data-ju-app]:checked").map(function (input) { return input.getAttribute("data-ju-app"); });
    next.turnoverGames = pageAll("[data-ju-game]:checked").map(function (input) { return input.value; });
    next.rewardMode = getRadioValue("juRewardMode", "");
    next.agentMode = getRadioValue("juAgentMode", "unlimited");
    next.agentIds = currentPickerValues("channels");
    next.tagMode = getRadioValue("juTagMode", "unlimited");
    next.tagIds = currentPickerValues("tags");
    next.groups = pageAll("[data-ju-group]").map(function (card, index) {
      function groupValue(name) {
        var field = card.querySelector('[data-ju-group-field="' + name + '"]');
        return field ? field.value : "";
      }
      var status = card.querySelector("[data-ju-group-status]");
      return {
        id: card.getAttribute("data-group-id") || ("group-" + (index + 1)),
        ogKey: groupValue("ogKey"),
        imageKey: card.getAttribute("data-image-key") || "sample-join",
        title: groupValue("title"),
        copy: groupValue("copy"),
        link: groupValue("link"),
        saved: status ? status.textContent === "已保存" : false
      };
    });
    return next;
  }

  function getCatalog(kind) {
    if (kind === "channels") {
      var fallbackChannels = [["CH1001", "Facebook 印度主渠道（AAAA）"], ["CH1002", "TikTok 短视频渠道（CCCC）"], ["CH1003", "Google 品牌搜索（DDDD）"], ["CH1004", "PWA 自然推广（PWA01）"]];
      try {
        var config = JSON.parse(getStorage("business.channel-management.v1") || "null");
        if (config && Array.isArray(config.channels)) {
          var channels = config.channels.filter(function (item) { return item && item.id != null && item.name && item.status !== "disabled"; }).map(function (item) { return [String(item.id), item.name + (item.code ? "（" + item.code + "）" : "")]; });
          if (channels.length) { return channels; }
        }
      } catch (error) { /* use local preview options */ }
      return fallbackChannels;
    }
    var store = window.MemberTagStore;
    var tags = store && typeof store.getTags === "function" ? store.getTags() : [];
    if (Array.isArray(tags)) {
      var mapped = tags.filter(function (tag) { return tag && tag.id != null && typeof tag.name === "string" && tag.enabled !== false; }).map(function (tag) { return [String(tag.id), tag.name]; });
      if (mapped.length) { return mapped; }
    }
    return [["new-member", "新注册用户"], ["vip", "VIP 用户"], ["active", "活跃用户"]];
  }

  function modeValue(kind) {
    return kind === "channels" ? state.agentMode : state.tagMode;
  }

  function selectedFor(kind) {
    return kind === "channels" ? state.agentIds : state.tagIds;
  }

  function getCatalogLabel(kind, id) {
    var list = getCatalog(kind);
    for (var index = 0; index < list.length; index += 1) {
      if (String(list[index][0]) === String(id)) { return list[index][1]; }
    }
    return String(id) + "（当前不可用）";
  }

  function renderPickerOptions(kind) {
    var target = pageQuery('[data-ju-picker-options="' + kind + '"]');
    var search = pageQuery('[data-ju-picker-search="' + kind + '"]');
    if (!target) { return; }
    var needle = String(search ? search.value : "").trim().toLowerCase();
    var options = getCatalog(kind).slice();
    selectedFor(kind).forEach(function (id) {
      if (!options.some(function (item) { return String(item[0]) === String(id); })) { options.push([id, getCatalogLabel(kind, id)]); }
    });
    options = options.filter(function (item) { return !needle || (String(item[0]) + " " + String(item[1])).toLowerCase().indexOf(needle) >= 0; });
    if (!options.length) { target.innerHTML = '<p class="ju-picker-empty">' + (needle ? "没有匹配项。" : "暂无可选项。") + "</p>"; return; }
    target.innerHTML = options.map(function (item) {
      var checked = selectedFor(kind).indexOf(String(item[0])) >= 0;
      return '<label class="ju-picker-option"><input type="checkbox" data-ju-picker-option="' + kind + '" value="' + escapeHtml(item[0]) + '"' + (checked ? " checked" : "") + ' data-ju-editable><span>' + escapeHtml(item[1]) + "</span></label>";
    }).join("");
    setEditableControls(editing);
  }

  function updatePickerSummary(kind) {
    var target = pageQuery('[data-ju-picker-summary="' + kind + '"]');
    var values = kind === "games" ? pageAll("[data-ju-game]:checked").map(function (input) { return input.value; }) : currentPickerValues(kind);
    if (!target) { return; }
    if (kind === "games") {
      target.textContent = values.length ? values.map(function (value) { return GAME_LABELS[value] || value; }).join("、") : "请选择游戏类型";
      return;
    }
    var labels = values.map(function (id) { return getCatalogLabel(kind, id); });
    target.textContent = labels.length ? (labels.length <= 2 ? labels.join("、") : labels.slice(0, 2).join("、") + " 等 " + labels.length + " 项") : (kind === "channels" ? "请选择渠道" : "请选择限制标签");
  }

  function syncRestrictionVisibility() {
    ["channels", "tags"].forEach(function (kind) {
      var mode = kind === "channels" ? getRadioValue("juAgentMode", "unlimited") : getRadioValue("juTagMode", "unlimited");
      var field = pageQuery('[data-ju-picker-field="' + kind + '"]');
      var panel = pageQuery('[data-ju-picker-panel="' + kind + '"]');
      if (field) { field.hidden = mode === "unlimited"; }
      if (mode === "unlimited" && panel) { panel.hidden = true; }
      updatePickerSummary(kind);
    });
  }

  function updateActivityStatus() {
    var enabled = Boolean(state.activityEnabled);
    var stateText = pageQuery("[data-ju-activity-state]");
    var dot = pageQuery("[data-ju-activity-dot]");
    var onCount = pageQuery('[data-ju-count="on"]');
    var offCount = pageQuery('[data-ju-count="off"]');
    var switchButton = pageQuery('[data-ju-switch="activityEnabled"]');
    var switchText = pageQuery('[data-ju-switch-text="activityEnabled"]');
    if (stateText) { stateText.textContent = enabled ? "开启" : "关闭"; }
    if (dot) { dot.style.background = enabled ? "#16a34a" : "#94a3b8"; }
    if (onCount) { onCount.textContent = enabled ? "1" : "0"; }
    if (offCount) { offCount.textContent = enabled ? "0" : "1"; }
    if (switchButton) { switchButton.setAttribute("aria-checked", String(enabled)); switchButton.classList.toggle("is-on", enabled); }
    if (switchText) { switchText.textContent = enabled ? "开启" : "关闭"; }
  }

  function syncConditionalFields() {
    var deviceEnabled = pageQuery('[data-ju-switch="sameDeviceEnabled"]').getAttribute("aria-checked") === "true";
    var deviceField = pageQuery("[data-ju-device-limit]");
    var deviceInput = pageQuery('[data-ju-field="sameDeviceLimit"]');
    var longTerm = Boolean(getFieldValue("longTerm"));
    var start = pageQuery('[data-ju-field="startAt"]');
    var end = pageQuery('[data-ju-field="endAt"]');
    var mode = getRadioValue("juRewardMode", "");
    var daily = pageQuery('[data-ju-field="dailyClaimLimit"]');
    var dailyWrap = pageQuery("[data-ju-daily-limit]");
    if (deviceField) { deviceField.hidden = !deviceEnabled; }
    if (deviceInput) { deviceInput.disabled = !editing || !deviceEnabled; }
    if (start) { start.disabled = !editing || longTerm; }
    if (end) { end.disabled = !editing || longTerm; end.required = editing && !longTerm; }
    if (daily) { daily.disabled = !editing || mode !== "claim"; daily.required = editing && mode === "claim"; }
    if (dailyWrap) { dailyWrap.classList.toggle("is-inactive", mode !== "claim"); }
  }

  function setEditableControls(enabled) {
    pageAll("[data-ju-editable]").forEach(function (control) {
      if (control.getAttribute("data-ju-field") === "sameDeviceLimit") { control.disabled = !enabled || !state.sameDeviceEnabled; return; }
      if (control.getAttribute("data-ju-field") === "startAt" || control.getAttribute("data-ju-field") === "endAt") { control.disabled = !enabled || Boolean(state.longTerm); return; }
      if (control.getAttribute("data-ju-field") === "dailyClaimLimit") { control.disabled = !enabled || state.rewardMode !== "claim"; return; }
      control.disabled = !enabled;
    });
    var addButton = pageQuery('[data-ju-action="add-group"]');
    if (addButton) { addButton.disabled = !enabled || state.groups.length >= MAX_GROUPS; }
    syncConditionalFields();
  }

  function updatePreview() {
    pageAll("[data-ju-group]").forEach(function (card) {
      var title = card.querySelector('[data-ju-group-field="title"]');
      var copyField = card.querySelector('[data-ju-group-field="copy"]');
      var link = card.querySelector('[data-ju-group-field="link"]');
      var previewTitle = card.querySelector("[data-ju-preview-title]");
      var previewCopy = card.querySelector("[data-ju-preview-copy]");
      var previewLink = card.querySelector("[data-ju-preview-link]");
      var image = getImage(card.getAttribute("data-image-key"));
      [card.querySelector("[data-ju-image-preview]"), card.querySelector("[data-ju-preview-image]")].forEach(function (preview) {
        var inner = preview && preview.querySelector(".ju-share-image-inner");
        if (!inner) { return; }
        inner.querySelector("strong").textContent = image.title;
        inner.querySelector("small").textContent = image.copy;
        inner.querySelector("span").textContent = image.action;
      });
      if (previewTitle && title) { previewTitle.textContent = title.value || "分享标题预览"; }
      if (previewCopy && copyField) { previewCopy.textContent = copyField.value || "分享文案预览"; }
      if (previewLink && link) { previewLink.textContent = link.value || "分享链接预览"; }
    });
    pageAll("[data-ju-channel]").forEach(function (input) {
      var status = input.parentNode.querySelector("em");
      if (status) { status.textContent = input.checked ? "已启用" : "已停用"; }
    });
    updatePickerSummary("games");
  }

  function applyState(next) {
    state = next;
    pageAll("[data-ju-field]").forEach(function (control) {
      var key = control.getAttribute("data-ju-field");
      if (key === "longTerm") { control.checked = Boolean(state.longTerm); }
      else if (Object.prototype.hasOwnProperty.call(state, key)) { control.value = state[key] == null ? "" : String(state[key]); }
    });
    pageAll("[data-ju-channel]").forEach(function (input) { input.checked = Boolean(state.channels[input.getAttribute("data-ju-channel")]); });
    pageAll("[data-ju-app]").forEach(function (input) { input.checked = state.apps.indexOf(input.getAttribute("data-ju-app")) >= 0; });
    pageAll("[data-ju-game]").forEach(function (input) { input.checked = state.turnoverGames.indexOf(input.value) >= 0; });
    var activitySwitch = pageQuery('[data-ju-switch="activityEnabled"]');
    var deviceSwitch = pageQuery('[data-ju-switch="sameDeviceEnabled"]');
    activitySwitch.setAttribute("aria-checked", String(Boolean(state.activityEnabled)));
    activitySwitch.classList.toggle("is-on", Boolean(state.activityEnabled));
    deviceSwitch.setAttribute("aria-checked", String(Boolean(state.sameDeviceEnabled)));
    deviceSwitch.classList.toggle("is-on", Boolean(state.sameDeviceEnabled));
    pageAll('input[name="juRewardMode"]').forEach(function (input) { input.checked = input.value === state.rewardMode; });
    pageAll('input[name="juAgentMode"]').forEach(function (input) { input.checked = input.value === state.agentMode; });
    pageAll('input[name="juTagMode"]').forEach(function (input) { input.checked = input.value === state.tagMode; });
    renderGroups();
    ["channels", "tags"].forEach(function (kind) { renderPickerOptions(kind); });
    syncRestrictionVisibility();
    updateActivityStatus();
    updatePreview();
    setEditing(false);
  }

  function setEditing(enabled) {
    editing = Boolean(enabled);
    page.classList.toggle("is-editing", editing);
    var sticky = pageQuery("[data-ju-sticky-actions]");
    var editButton = pageQuery('[data-ju-action="edit"]');
    var saveState = pageQuery("[data-ju-save-state]");
    var draftState = pageQuery("[data-ju-draft-state]");
    if (sticky) { sticky.hidden = !editing; }
    if (editButton) { editButton.hidden = editing; }
    if (saveState) { saveState.textContent = editing ? "编辑中" : "已保存配置"; saveState.classList.toggle("is-editing", editing); }
    if (draftState) { draftState.textContent = "编辑中，未保存"; }
    setEditableControls(editing);
  }

  function updateGroupDraft(card) {
    var status = card && card.querySelector("[data-ju-group-status]");
    if (!status) { return; }
    status.textContent = "未保存";
    status.classList.add("is-draft");
    var feedback = card.querySelector("[data-ju-group-feedback]");
    if (feedback) { feedback.textContent = ""; }
  }

  function showToast(message) {
    var toast = pageQuery("[data-ju-toast]");
    if (!toast) { return; }
    toast.textContent = message;
    toast.hidden = false;
    if (toastTimer) { window.clearTimeout(toastTimer); }
    toastTimer = window.setTimeout(function () { toast.hidden = true; }, 2600);
  }

  function openModal(name) {
    var modal = pageQuery('[data-ju-modal="' + name + '"]');
    if (modal) { modal.hidden = false; }
  }

  function closeModals() { pageAll("[data-ju-modal]").forEach(function (modal) { modal.hidden = true; }); }

  function renderOgOptions() {
    var target = pageQuery("[data-ju-og-options]");
    var card = pageAll("[data-ju-group]")[activeGroupIndex];
    var select = card && card.querySelector('[data-ju-group-field="ogKey"]');
    var current = select ? select.value : "follow-default";
    var options = getOgOptions();
    pendingOgKey = current;
    if (!options.length) { target.innerHTML = '<p class="ju-empty-note">暂无可选 OG 配置。</p>'; return; }
    target.innerHTML = options.map(function (option) {
      return '<label class="ju-og-option' + (option.value === current ? " is-selected" : "") + '"><input type="radio" class="ju-radio" name="juOgChoice" value="' + escapeHtml(option.value) + '"' + (option.value === current ? " checked" : "") + '><span><strong>' + escapeHtml(option.label) + '</strong><small>' + escapeHtml(option.description) + '</small></span><span class="ju-og-tag">' + escapeHtml(option.type) + '</span></label>';
    }).join("");
  }

  function renderImageOptions() {
    var target = pageQuery("[data-ju-image-options]");
    var card = pageAll("[data-ju-group]")[activeGroupIndex];
    pendingImageKey = card ? card.getAttribute("data-image-key") : IMAGE_OPTIONS[0].key;
    target.innerHTML = IMAGE_OPTIONS.map(function (image) {
      return '<button class="ju-image-option' + (image.key === pendingImageKey ? " is-selected" : "") + '" type="button" data-ju-image-choice="' + escapeHtml(image.key) + '"><div class="ju-share-image ju-image-' + escapeHtml(image.key) + '"><div class="ju-share-image-inner"><strong>' + escapeHtml(image.title) + '</strong><small>' + escapeHtml(image.copy) + '</small><span>' + escapeHtml(image.action) + '</span></div></div><strong>' + escapeHtml(image.label) + '</strong></button>';
    }).join("");
  }

  function getActiveGroupCard(button) {
    return button && button.closest ? button.closest("[data-ju-group]") : null;
  }

  function collectPickerState() {
    state.agentIds = currentPickerValues("channels");
    state.tagIds = currentPickerValues("tags");
    state.agentMode = getRadioValue("juAgentMode", state.agentMode);
    state.tagMode = getRadioValue("juTagMode", state.tagMode);
  }

  function clearValidation() {
    pageAll('[aria-invalid="true"]').forEach(function (field) { field.removeAttribute("aria-invalid"); });
    var error = pageQuery("[data-ju-error]");
    if (error) { error.innerHTML = ""; error.hidden = true; }
  }

  function markInvalid(selector) {
    var control = pageQuery(selector);
    if (control) { control.setAttribute("aria-invalid", "true"); }
  }

  function addError(errors, selector, message) {
    errors.push(message);
    if (selector) { markInvalid(selector); }
  }

  function validPositiveNumber(value) {
    return value !== "" && isFinite(Number(value)) && Number(value) > 0;
  }

  function validPositiveInteger(value) {
    return value !== "" && /^\d+$/.test(String(value)) && Number(value) > 0;
  }

  function validate(next) {
    var errors = [];
    clearValidation();
    if (!String(next.campaignName || "").trim()) { addError(errors, '[data-ju-field="campaignName"]', "请填写活动名称。"); }
    if (!String(next.title || "").trim()) { addError(errors, '[data-ju-field="title"]', "请填写活动标题。"); }
    if (!next.rewardTarget) { addError(errors, '[data-ju-field="rewardTarget"]', "请选择中奖金额目标。"); }
    if (next.rewardMode !== "immediate" && next.rewardMode !== "claim") { addError(errors, 'input[name="juRewardMode"]', "请选择派奖方式。"); }
    if (!next.longTerm && !next.startAt) { addError(errors, '[data-ju-field="startAt"]', "请设置活动开始时间，或选择长期有效。"); }
    if (!next.longTerm && !next.endAt) { addError(errors, '[data-ju-field="endAt"]', "请设置活动结束时间，或选择长期有效。"); }
    if (!next.longTerm && next.startAt && next.endAt && new Date(next.startAt).getTime() > new Date(next.endAt).getTime()) { addError(errors, '[data-ju-field="endAt"]', "活动结束时间不能早于开始时间。"); }
    if (!next.turnoverGames.length) { addError(errors, '[data-ju-picker-trigger="games"]', "请选择至少一种奖金流水适用游戏类型。"); }
    if (!CHANNELS.some(function (channel) { return next.channels[channel.id]; })) { addError(errors, '[data-ju-channel="whatsapp"]', "请至少启用一个分享渠道。"); }
    if (!next.apps.length) { addError(errors, '[data-ju-app="iOS"]', "请至少保留一个可参与活动的 APP 端。"); }
    if (next.agentMode !== "unlimited" && !next.agentIds.length) { addError(errors, '[data-ju-picker-trigger="channels"]', "代理限制模式下至少选择一个渠道。"); }
    if (next.tagMode !== "unlimited" && !next.tagIds.length) { addError(errors, '[data-ju-picker-trigger="tags"]', "用户标签限制模式下至少选择一个标签。"); }
    if (next.sameIpLimit && !validPositiveInteger(next.sameIpLimit)) { addError(errors, '[data-ju-field="sameIpLimit"]', "同 IP 参与数量请填写大于 0 的整数；0 值语义待确认。"); }
    if (next.sameDeviceEnabled && !validPositiveInteger(next.sameDeviceLimit)) { addError(errors, '[data-ju-field="sameDeviceLimit"]', "启用同设备限制后，请填写大于 0 的整数。"); }
    if (next.rewardMode === "claim" && !validPositiveInteger(next.dailyClaimLimit)) { addError(errors, '[data-ju-field="dailyClaimLimit"]', "玩家领取模式下，请填写每日领取次数。"); }
    if (!validPositiveNumber(next.minReward)) { addError(errors, '[data-ju-field="minReward"]', "请填写大于 0 的最低奖励金额。"); }
    if (!validPositiveNumber(next.maxReward)) { addError(errors, '[data-ju-field="maxReward"]', "请填写大于 0 的最高奖励金额。"); }
    if (validPositiveNumber(next.minReward) && validPositiveNumber(next.maxReward) && Number(next.minReward) > Number(next.maxReward)) { addError(errors, '[data-ju-field="maxReward"]', "最高奖励金额不能低于最低奖励金额。"); }
    if (!validPositiveNumber(next.wagerMultiplier)) { addError(errors, '[data-ju-field="wagerMultiplier"]', "请填写大于 0 的奖励打码倍数。"); }
    if (!next.groups.length || next.groups.length > MAX_GROUPS) { addError(errors, null, "素材组数量需保持在 1 至 5 组。"); }
    next.groups.forEach(function (group, index) {
      var card = pageAll("[data-ju-group]")[index];
      var title = card && card.querySelector('[data-ju-group-field="title"]');
      var copyField = card && card.querySelector('[data-ju-group-field="copy"]');
      var link = card && card.querySelector('[data-ju-group-field="link"]');
      var og = card && card.querySelector('[data-ju-group-field="ogKey"]');
      if (!String(group.ogKey || "").trim()) { addError(errors, null, "素材组 " + (index + 1) + " 请先选择 OG 配置。"); if (og) { og.setAttribute("aria-invalid", "true"); } }
      if (!String(group.imageKey || "").trim()) { addError(errors, null, "素材组 " + (index + 1) + " 请先选择分享图片。"); }
      if (!String(group.title || "").trim()) { addError(errors, null, "素材组 " + (index + 1) + " 请填写分享标题。"); if (title) { title.setAttribute("aria-invalid", "true"); } }
      if (!String(group.copy || "").trim()) { addError(errors, null, "素材组 " + (index + 1) + " 请填写分享文案。"); if (copyField) { copyField.setAttribute("aria-invalid", "true"); } }
      if (!String(group.link || "").trim()) { addError(errors, null, "素材组 " + (index + 1) + " 请填写分享链接。"); if (link) { link.setAttribute("aria-invalid", "true"); } }
    });
    return errors;
  }

  function showErrors(errors) {
    var target = pageQuery("[data-ju-error]");
    if (!target) { return; }
    target.innerHTML = "";
    var title = document.createElement("strong");
    title.textContent = "保存前请处理以下内容：";
    target.appendChild(title);
    var list = document.createElement("ul");
    errors.forEach(function (message) { var item = document.createElement("li"); item.textContent = message; list.appendChild(item); });
    target.appendChild(list);
    target.hidden = false;
    var invalid = pageQuery('[aria-invalid="true"]');
    if (invalid && typeof invalid.focus === "function") { invalid.focus(); }
  }

  function saveAll() {
    state = collectState();
    var errors = validate(state);
    if (errors.length) { showErrors(errors); return; }
    state.groups.forEach(function (group) { group.saved = true; });
    state.schemaVersion = 1;
    if (!setStorage(STORAGE_KEY, state) || !setStorage(GROUP_STORAGE_KEY, state.groups)) {
      showToast("本地保存失败，请检查浏览器存储空间。");
      return;
    }
    closeModals();
    applyState(copy(state));
    setEditing(false);
    showToast("Join us 配置已保存。");
  }

  function saveOneGroup(button) {
    state = collectState();
    var card = getActiveGroupCard(button);
    var index = card ? Number(card.getAttribute("data-group-index")) : -1;
    var group = state.groups[index];
    if (!group) { return; }
    var errors = [];
    clearValidation();
    if (!String(group.ogKey || "").trim()) { errors.push("请选择 OG 配置。"); }
    if (!String(group.imageKey || "").trim()) { errors.push("请选择分享图片。"); }
    if (!String(group.title || "").trim()) { errors.push("请填写分享标题。"); }
    if (!String(group.copy || "").trim()) { errors.push("请填写分享文案。"); }
    if (!String(group.link || "").trim()) { errors.push("请填写分享链接。"); }
    if (errors.length) { showErrors(errors.map(function (message) { return "素材组 " + (index + 1) + "：" + message; })); return; }
    group.saved = true;
    if (!setStorage(GROUP_STORAGE_KEY, state.groups)) { showToast("素材组保存失败，请检查浏览器存储空间。"); return; }
    renderGroups();
    setEditing(true);
    var currentCard = pageAll("[data-ju-group]")[index];
    var feedback = currentCard && currentCard.querySelector("[data-ju-group-feedback]");
    if (feedback) { feedback.textContent = "本组已单独保存；其余配置仍需全局保存。"; }
    showToast("素材组 " + (index + 1) + " 已单独保存。");
  }

  function cancelEdit() {
    clearValidation();
    closeModals();
    applyState(loadState());
    setEditing(false);
  }

  function toggleSwitch(name) {
    var button = pageQuery('[data-ju-switch="' + name + '"]');
    if (!button || button.disabled) { return; }
    var nextValue = button.getAttribute("aria-checked") !== "true";
    button.setAttribute("aria-checked", String(nextValue));
    button.classList.toggle("is-on", nextValue);
    var text = pageQuery('[data-ju-switch-text="' + name + '"]');
    if (text) { text.textContent = nextValue ? "开启" : "关闭"; }
    if (name === "activityEnabled") { state.activityEnabled = nextValue; updateActivityStatus(); }
    if (name === "sameDeviceEnabled") { state.sameDeviceEnabled = nextValue; syncConditionalFields(); }
  }

  function openPicker(kind) {
    var panel = pageQuery('[data-ju-picker-panel="' + kind + '"]');
    var trigger = pageQuery('[data-ju-picker-trigger="' + kind + '"]');
    if (!panel || !trigger || trigger.disabled) { return; }
    var opening = panel.hidden;
    ["channels", "tags", "games"].forEach(function (other) {
      var otherPanel = pageQuery('[data-ju-picker-panel="' + other + '"]');
      var otherTrigger = pageQuery('[data-ju-picker-trigger="' + other + '"]');
      if (otherPanel) { otherPanel.hidden = other !== kind || !opening; }
      if (otherTrigger) { otherTrigger.setAttribute("aria-expanded", String(other === kind && opening)); }
    });
    if (kind === "channels" || kind === "tags") { renderPickerOptions(kind); }
    if (opening && kind !== "games") {
      var search = pageQuery('[data-ju-picker-search="' + kind + '"]');
      if (search) { search.focus(); }
    }
  }

  function openGroupModal(button, name) {
    var card = getActiveGroupCard(button);
    activeGroupIndex = card ? Number(card.getAttribute("data-group-index")) : 0;
    state = collectState();
    if (name === "og") { renderOgOptions(); }
    else { renderImageOptions(); }
    openModal(name);
  }

  function replaceGroup(index, key, value) {
    state = collectState();
    if (!state.groups[index]) { return; }
    state.groups[index][key] = value;
    state.groups[index].saved = false;
    renderGroups();
    setEditing(true);
  }

  function updateGroupField(event) {
    var target = event.target;
    var card = target.closest ? target.closest("[data-ju-group]") : null;
    if (!card || !target.hasAttribute("data-ju-group-field")) { return; }
    updateGroupDraft(card);
    updatePreview();
  }

  function addGroup() {
    if (state.groups.length >= MAX_GROUPS) { return; }
    state = collectState();
    state.groups.push({ id: "group-" + Date.now(), ogKey: "follow-default", imageKey: "sample-join", title: "", copy: "", link: "", saved: false });
    renderGroups();
    setEditing(true);
    var last = pageAll("[data-ju-group-field='title']").slice(-1)[0];
    if (last) { last.focus(); }
  }

  function deleteGroup(button) {
    var card = getActiveGroupCard(button);
    if (!card) { return; }
    var index = Number(card.getAttribute("data-group-index"));
    if (state.groups.length <= 1 || index < 0) { return; }
    state = collectState();
    state.groups.splice(index, 1);
    renderGroups();
    setEditing(true);
  }

  function bindEvents() {
    page.addEventListener("click", function (event) {
      var target = event.target;
      var action = target.closest ? target.closest("[data-ju-action]") : null;
      if (action) {
        var name = action.getAttribute("data-ju-action");
        if (name === "edit") { state = collectState(); setEditing(true); }
        else if (name === "save") { saveAll(); }
        else if (name === "cancel") { cancelEdit(); }
        else if (name === "add-group") { addGroup(); }
        else if (name === "delete-group") { deleteGroup(action); }
        else if (name === "save-group") { saveOneGroup(action); }
        else if (name === "open-og") { openGroupModal(action, "og"); }
        else if (name === "open-image") { openGroupModal(action, "image"); }
        else if (name === "close-modal") { closeModals(); }
        else if (name === "confirm-og") {
          var selectedOg = pageQuery('input[name="juOgChoice"]:checked');
          if (selectedOg) { replaceGroup(activeGroupIndex, "ogKey", selectedOg.value); }
          closeModals();
        }
        else if (name === "confirm-image") { replaceGroup(activeGroupIndex, "imageKey", pendingImageKey); closeModals(); }
        else if (name === "close-game-picker") { openPicker("games"); }
      }
      var switchButton = target.closest ? target.closest("[data-ju-switch]") : null;
      if (switchButton) { toggleSwitch(switchButton.getAttribute("data-ju-switch")); }
      var trigger = target.closest ? target.closest("[data-ju-picker-trigger]") : null;
      if (trigger) { openPicker(trigger.getAttribute("data-ju-picker-trigger")); }
      var imageChoice = target.closest ? target.closest("[data-ju-image-choice]") : null;
      if (imageChoice) {
        pendingImageKey = imageChoice.getAttribute("data-ju-image-choice");
        pageAll("[data-ju-image-choice]").forEach(function (button) { button.classList.toggle("is-selected", button === imageChoice); });
      }
      var modalBackdrop = target.getAttribute && target.hasAttribute("data-ju-modal") ? target : null;
      if (modalBackdrop && target === event.target) { closeModals(); }
    });

    page.addEventListener("change", function (event) {
      var target = event.target;
      if (target.matches && target.matches('input[name="juOgChoice"]')) {
        pendingOgKey = target.value;
        pageAll(".ju-og-option").forEach(function (label) { label.classList.toggle("is-selected", label.contains(target)); });
      }
      if (target.matches && target.matches("[data-ju-picker-option]")) {
        collectPickerState();
        updatePickerSummary(target.getAttribute("data-ju-picker-option"));
      }
      if (target.matches && target.matches("[data-ju-game]")) { updatePickerSummary("games"); }
      if (target.matches && target.matches('input[name="juAgentMode"], input[name="juTagMode"]')) { syncRestrictionVisibility(); }
      if (target.matches && target.matches("[data-ju-field='longTerm']")) { state.longTerm = target.checked; syncConditionalFields(); }
      if (target.matches && target.matches('input[name="juRewardMode"]')) { state.rewardMode = target.value; syncConditionalFields(); }
      if (target.matches && (target.matches("[data-ju-app]") || target.matches("[data-ju-channel]"))) { updatePreview(); }
      updateGroupField(event);
    });

    page.addEventListener("input", function (event) {
      var target = event.target;
      if (target.matches && target.matches("[data-ju-picker-search]")) { renderPickerOptions(target.getAttribute("data-ju-picker-search")); }
      updateGroupField(event);
    });

    page.addEventListener("keydown", function (event) {
      if (event.key === "Escape") { closeModals(); }
      if (event.key === "Tab" && pageQuery('[data-ju-modal="og"]:not([hidden]), [data-ju-modal="image"]:not([hidden])')) {
        var modal = pageQuery('[data-ju-modal="og"]:not([hidden]), [data-ju-modal="image"]:not([hidden])');
        if (modal && !modal.contains(document.activeElement)) {
          var firstControl = modal.querySelector("button, input");
          if (firstControl) { event.preventDefault(); firstControl.focus(); }
        }
      }
    });

    document.addEventListener("click", function (event) {
      if (!page.contains(event.target)) { return; }
      ["channels", "tags", "games"].forEach(function (kind) {
        var panel = pageQuery('[data-ju-picker-panel="' + kind + '"]');
        var trigger = pageQuery('[data-ju-picker-trigger="' + kind + '"]');
        if (panel && !panel.hidden && !panel.contains(event.target) && trigger && !trigger.contains(event.target)) {
          panel.hidden = true;
          trigger.setAttribute("aria-expanded", "false");
        }
      });
    });

    pageAll(".ju-tabs a").forEach(function (tab) {
      tab.addEventListener("click", function () {
        pageAll(".ju-tabs a").forEach(function (other) { other.classList.toggle("is-active", other === tab); });
      });
    });
  }

  function init() {
    page = document.querySelector("[data-join-us-page]");
    if (!page) { return; }
    state = loadState();
    applyState(state);
    bindEvents();
  }

  ready(init);
}());
