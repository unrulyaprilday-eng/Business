(function () {
  var TEMPLATE_TO_STATE = {
    "\u9996\u5145\u5956\u52b1": 0,
    "\u6253\u7801\u8fd4\u6c34": 0,
    "\u62fc\u591a\u591a": 1,
    "\u5206\u4eab\u6d3b\u52a8": 3,
    "\u81ea\u5b9a\u4e49\u6d3b\u52a8": 4,
    "\u8fde\u7eed\u6311\u6218": 5,
    "\u7ea2\u5305\u96e8": 6,
    "\u6708\u7b7e\u5230\u6d3b\u52a8": 7,
    "\u5145\u503c\u9001\u91d1": 8,
    "\u5468\u5361": 9,
    "\u5e78\u8fd0\u8f6c\u76d8": 10,
    "\u5956\u52b1\u8f6c\u76d8": 10,
    "\u6253\u7801\u8d60\u91d1": 11,
    "\u7279\u60e0\u793c\u5305": 12,
    "\u65b0\u5ba2\u793c\u5305": 0,
    "\u780d\u4e00\u5200": 13,
    "\u6392\u884c\u699c": 0
  };

  var CHALLENGE_NAME_OPTIONS = [
    { value: "holiday-benefits", label: "Holiday Benefits", localLabel: "\u8282\u65e5\u798f\u5229" },
    { value: "carnival", label: "Carnival", localLabel: "\u5609\u5e74\u534e" },
    { value: "challenge", label: "Challenge", localLabel: "\u6311\u6218" }
  ];

  var panelStateCache = {};
  var MONTHLY_CHECKIN_STORAGE_KEY = "promoMonthlyCheckinActivities";

  function ready(callback) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", callback);
      return;
    }
    callback();
  }

  function escapeHtml(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function setText(id, text) {
    var node = document.querySelector("#" + id + "_text span");
    if (node && node.textContent !== text) {
      node.textContent = text;
    }
  }

  function createRewardTargetField(stateIndex) {
    var field = document.createElement("div");
    var inputName = "activityRewardTarget" + stateIndex;

    field.className = "custom-field activity-reward-target";
    field.setAttribute("data-activity-reward-target", String(stateIndex));
    field.innerHTML = [
      "<span>\u4e2d\u5956\u91d1\u989d\u76ee\u6807</span>",
      '<div class="custom-radio-group">',
      '<label><input type="radio" name="' + inputName + '" value="\u4f59\u989d" checked>\u4f59\u989d</label>',
      '<label><input type="radio" name="' + inputName + '" value="\u5b58\u94b1\u7f50">\u5b58\u94b1\u7f50</label>',
      "</div>"
    ].join("");
    return field;
  }

  function ensureRewardTargetFields() {
    var stateIndex;

    for (stateIndex = 0; stateIndex <= 6; stateIndex += 1) {
      var state = document.getElementById("u6_state" + stateIndex);
      var content;
      var grid;
      var field;

      if (!state) {
        continue;
      }

      if (stateIndex === 6) {
        field = state.querySelector(".red-packet-target-field");
        if (field) {
          field.classList.add("activity-reward-target");
          field.querySelector("span").textContent = "\u4e2d\u5956\u91d1\u989d\u76ee\u6807";
          Array.prototype.forEach.call(field.querySelectorAll('input[name="redPacketRewardTarget"]'), function (input) {
            var label = input.parentNode;
            if (input.value === "\u91d1\u989d") {
              input.value = "\u4f59\u989d";
              if (label) {
                label.lastChild.nodeValue = "\u4f59\u989d";
              }
            }
          });
        }
        continue;
      }

      if (state.querySelector("[data-activity-reward-target]")) {
        continue;
      }

      field = createRewardTargetField(stateIndex);
      grid = state.querySelector(".custom-relief-grid, .custom-share-grid");
      if (grid) {
        grid.insertBefore(field, grid.children[2] || null);
        continue;
      }

      content = document.getElementById("u6_state" + stateIndex + "_content");
      if (content) {
        field.classList.add("activity-reward-target-legacy");
        content.appendChild(field);
      }
    }
  }

  function getPanelStates(panel) {
    if (panel.id && panelStateCache[panel.id]) {
      return panelStateCache[panel.id];
    }

    var states = Array.prototype.filter.call(panel.children, function (child) {
      return child && child.classList && child.classList.contains("panel_state");
    });

    if (panel.id) {
      panelStateCache[panel.id] = states;
    }

    return states;
  }

  function isStateVisible(state) {
    return Boolean(state) && state.style.display !== "none" && state.style.visibility !== "hidden";
  }

  function showPanelState(panelId, stateIndex) {
    var panel = document.getElementById(panelId);
    var states;
    var activeState;

    if (!panel) {
      return;
    }

    states = getPanelStates(panel);
    activeState = panel.getAttribute("data-active-state");

    if (!states.length) {
      return;
    }

    if (activeState === String(stateIndex) && isStateVisible(states[stateIndex])) {
      return;
    }

    states.forEach(function (state, index) {
      var isActive = index === stateIndex;
      var nextVisibility = isActive ? "visible" : "hidden";
      var nextDisplay = isActive ? "block" : "none";
      var nextAriaHidden = isActive ? "false" : "true";

      if (state.style.visibility !== nextVisibility) {
        state.style.visibility = nextVisibility;
      }
      if (state.style.display !== nextDisplay) {
        state.style.display = nextDisplay;
      }
      if (state.getAttribute("aria-hidden") !== nextAriaHidden) {
        state.setAttribute("aria-hidden", nextAriaHidden);
      }
    });

    panel.setAttribute("data-active-state", String(stateIndex));
  }

  function setTemplateState(template) {
    var state = Object.prototype.hasOwnProperty.call(TEMPLATE_TO_STATE, template) ? TEMPLATE_TO_STATE[template] : 0;
    var isRelief = template === "\u6551\u6d4e\u91d1";
    var isShare = template === "\u5206\u4eab\u6d3b\u52a8";
    var isCustom = template === "\u81ea\u5b9a\u4e49\u6d3b\u52a8";
    var isChallenge = template === "\u8fde\u7eed\u6311\u6218";
    var isRedPacket = template === "\u7ea2\u5305\u96e8";
    var isMonthlyCheckin = template === "\u6708\u7b7e\u5230\u6d3b\u52a8";
    var isRechargeGift = template === "\u5145\u503c\u9001\u91d1";
    var isWeeklyCard = template === "\u5468\u5361";
    var isLuckyWheel = template === "\u5e78\u8fd0\u8f6c\u76d8";
    var isRewardWheel = template === "\u5956\u52b1\u8f6c\u76d8";
    var isFlashRebate = template === "\u6253\u7801\u8d60\u91d1";
    var isSpecialPack = template === "\u7279\u60e0\u793c\u5305";
    var isBargain = template === "\u780d\u4e00\u5200";
    var isRankActivity = template === "\u6392\u884c\u699c";

    // Change the template classes together, preserving the shared frame classes.
    var templateClasses = {
      "relief-template-active": isRelief,
      "share-template-active": isShare,
      "custom-template-active": isCustom,
      "challenge-template-active": isChallenge,
      "red-packet-template-active": isRedPacket,
      "month-checkin-template-active": isMonthlyCheckin,
      "recharge-gift-template-active": isRechargeGift,
      "weekly-card-template-active": isWeeklyCard,
      "lucky-wheel-template-active": isLuckyWheel || isRewardWheel,
      "reward-wheel-template-active": isRewardWheel,
      "flash-rebate-template-active": isFlashRebate,
      "special-pack-template-active": isSpecialPack,
      "bargain-template-active": isBargain,
      "rank-activity-template-active": isRankActivity
    };
    var previousClasses = document.body.className;
    var nextClasses = previousClasses.split(/\s+/).filter(function (name) {
      return name && !Object.prototype.hasOwnProperty.call(templateClasses, name);
    }).concat(Object.keys(templateClasses).filter(function (name) { return templateClasses[name]; })).join(" ");
    if (previousClasses !== nextClasses) { document.body.className = nextClasses; }
    showPanelState("u6", state);
    var rankEditor = document.getElementById("rankActivityEditor");
    if (rankEditor) { rankEditor.hidden = !isRankActivity; }
    if (isRankActivity) { syncRankType(); }
    syncChallengeFooter(isChallenge || isRedPacket || isMonthlyCheckin || isWeeklyCard || isLuckyWheel || isRewardWheel || isSpecialPack || isBargain);
  }

  function syncRankType() {
    var type = document.getElementById("rankType");
    var name = document.getElementById("rankName");
    if (!type || !name) { return; }
    name.value = type.value === "bet" ? "\u6253\u7801\u6392\u884c\u699c" :
      (type.value === "recharge" ? "\u5145\u503c\u6392\u884c\u699c" : "\u9080\u8bf7\u6392\u884c\u699c");
  }

  function bindRankActivity() {
    var body = document.getElementById("rankRewardTiers");
    var form = document.getElementById("rankActivityForm");
    var error = document.getElementById("rankActivityError");
    var add = document.getElementById("rankAddTier");
    var rankType = document.getElementById("rankType");
    var rankPeriod = document.getElementById("rankPeriod");
    var activityStart = document.getElementById("rankActivityStart");
    var activityEnd = document.getElementById("rankActivityEnd");
    var longTerm = document.getElementById("rankActivityLongTerm");
    var awardDays = document.getElementById("rankAwardDays");
    var demoOccupiedKeys = { "bet:month": true, "recharge:week": true, "invite:day": true };
    var restrictionCatalog = { channels: [], tags: [] };
    var restrictionValues = { channels: [], tags: [] };
    var demoChannels = [
      ["CH1001", "Facebook 印度主渠道（AAAA）"],
      ["CH1002", "TikTok 短视频渠道（CCCC）"],
      ["CH1003", "Google 品牌搜索（DDDD）"],
      ["CH1004", "PWA 自然推广（PWA01）"],
      ["CH1005", "Facebook 游戏试玩（APK01）"]
    ];
    if (!body || !form || !error || !add) { return; }
    if (rankType) { rankType.addEventListener("change", syncRankType); }
    function syncLongTermFields() {
      if (!activityEnd || !longTerm) { return; }
      activityEnd.disabled = longTerm.checked;
      activityEnd.required = !longTerm.checked;
      if (longTerm.checked) { activityEnd.value = ""; }
    }
    if (longTerm) {
      longTerm.addEventListener("change", syncLongTermFields);
      syncLongTermFields();
    }
    function prepareRestrictionCatalog() {
      try {
        var channelConfig = JSON.parse(window.localStorage.getItem("business.channel-management.v1") || "null");
        if (channelConfig && Array.isArray(channelConfig.channels)) {
          restrictionCatalog.channels = channelConfig.channels.filter(function (item) {
            return item && typeof item.id === "string" && item.name && item.status !== "disabled";
          }).map(function (item) {
            return [item.id, item.name + (item.code ? "（" + item.code + "）" : "")];
          });
        }
      } catch (channelError) { restrictionCatalog.channels = []; }
      if (!restrictionCatalog.channels.length) { restrictionCatalog.channels = demoChannels.slice(); }
      try {
        var tagStore = window.MemberTagStore;
        var tags = tagStore && typeof tagStore.getTags === "function" ? tagStore.getTags() : [];
        restrictionCatalog.tags = Array.isArray(tags) ? tags.filter(function (tag) {
          return tag && tag.id != null && typeof tag.name === "string" && tag.enabled !== false;
        }).map(function (tag) { return [String(tag.id), tag.name]; }) : [];
      } catch (tagError) { restrictionCatalog.tags = []; }
    }
    function restrictionDefinition(kind) {
      return kind === "channels" ? {
        values: restrictionCatalog.channels, selected: restrictionValues.channels,
        options: "rankChannelsOptions", search: "rankChannelsSearch", trigger: "rankChannelsTrigger",
        summary: "rankChannelsSummary", dropdown: "rankChannelsDropdown", emptyText: "暂无可选渠道。"
      } : {
        values: restrictionCatalog.tags, selected: restrictionValues.tags,
        options: "rankTagsOptions", search: "rankTagsSearch", trigger: "rankTagsTrigger",
        summary: "rankTagsSummary", dropdown: "rankTagsDropdown", emptyText: "暂无可用用户标签。"
      };
    }
    function restrictionLabel(kind, id) {
      var definition = restrictionDefinition(kind);
      var item = definition.values.find(function (option) { return String(option[0]) === String(id); });
      return item ? item[1] : String(id) + "（当前不可用）";
    }
    function renderRestrictionOptions(kind) {
      var definition = restrictionDefinition(kind);
      var target = document.getElementById(definition.options);
      var needle = String(document.getElementById(definition.search).value || "").trim().toLowerCase();
      if (!target) { return; }
      var options = definition.values.slice();
      definition.selected.forEach(function (id) {
        if (!options.some(function (item) { return String(item[0]) === String(id); })) {
          options.push([id, String(id) + "（当前不可用）"]);
        }
      });
      options = options.filter(function (item) {
        return !needle || (String(item[0]) + " " + String(item[1])).toLowerCase().indexOf(needle) >= 0;
      });
      target.innerHTML = options.length ? options.map(function (item) {
        var id = String(item[0]);
        var selected = definition.selected.indexOf(id) >= 0;
        return '<label class="ra-select-option" role="option" aria-selected="' + selected + '"><input type="checkbox" data-rank-select-option data-rank-select-kind="' + kind + '" value="' + escapeHtml(id) + '"' + (selected ? " checked" : "") + '><span>' + escapeHtml(item[1]) + "</span></label>";
      }).join("") : '<p class="ra-select-empty">' + (needle ? "没有匹配项。" : definition.emptyText) + "</p>";
    }
    function syncRestrictionSummary(kind) {
      var definition = restrictionDefinition(kind);
      var names = definition.selected.map(function (id) { return restrictionLabel(kind, id); });
      var summary = document.getElementById(definition.summary);
      var trigger = document.getElementById(definition.trigger);
      if (summary) { summary.textContent = !names.length ? (kind === "channels" ? "请选择渠道" : "请选择限制标签") : names.length <= 2 ? names.join("、") : names.slice(0, 2).join("、") + " 等 " + names.length + " 项"; }
      if (trigger) { trigger.setAttribute("aria-label", names.length ? "已选择 " + names.length + " 项：" + names.join("、") : (kind === "channels" ? "请选择渠道" : "请选择限制标签")); }
    }
    function setRestrictionOpen(kind, open) {
      var definition = restrictionDefinition(kind);
      var dropdown = document.getElementById(definition.dropdown);
      var trigger = document.getElementById(definition.trigger);
      if (!dropdown || !trigger) { return; }
      dropdown.hidden = !open;
      trigger.setAttribute("aria-expanded", String(open));
      if (open) {
        renderRestrictionOptions(kind);
        document.getElementById(definition.search).focus();
      }
    }
    function syncRestrictionFields() {
      var agentMode = form.querySelector('input[name="rankAgentMode"]:checked');
      var tagMode = form.querySelector('input[name="rankTagMode"]:checked');
      document.getElementById("rankAgentChannelField").hidden = !agentMode || agentMode.value === "unlimited";
      document.getElementById("rankUserTagsField").hidden = !tagMode || tagMode.value === "unlimited";
    }
    prepareRestrictionCatalog();
    ["channels", "tags"].forEach(function (kind) {
      syncRestrictionSummary(kind);
      renderRestrictionOptions(kind);
      var definition = restrictionDefinition(kind);
      document.getElementById(definition.trigger).addEventListener("click", function () {
        var opening = document.getElementById(definition.dropdown).hidden;
        setRestrictionOpen(kind === "channels" ? "tags" : "channels", false);
        setRestrictionOpen(kind, opening);
      });
      document.getElementById(definition.search).addEventListener("input", function () { renderRestrictionOptions(kind); });
    });
    Array.prototype.forEach.call(form.querySelectorAll('input[name="rankAgentMode"],input[name="rankTagMode"]'), function (input) {
      input.addEventListener("change", syncRestrictionFields);
    });
    syncRestrictionFields();
    form.addEventListener("change", function (event) {
      var option = event.target.closest("[data-rank-select-option]");
      if (!option) { return; }
      var kind = option.getAttribute("data-rank-select-kind");
      var values = restrictionValues[kind].slice();
      if (option.checked && values.indexOf(option.value) < 0) { values.push(option.value); }
      if (!option.checked) { values = values.filter(function (id) { return id !== option.value; }); }
      restrictionValues[kind] = values;
      syncRestrictionSummary(kind);
      renderRestrictionOptions(kind);
    });
    document.addEventListener("click", function (event) {
      if (!event.target.closest(".ra-multiselect")) {
        setRestrictionOpen("channels", false);
        setRestrictionOpen("tags", false);
      }
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        setRestrictionOpen("channels", false);
        setRestrictionOpen("tags", false);
      }
    });
    [
      { key: "banner", inputId: "rankActivityBanner", previewId: "rankActivityBannerPreview", maxBytes: 512000 },
      { key: "detail", inputId: "rankActivityDetailImage", previewId: "rankActivityDetailPreview", maxBytes: 1048576 }
    ].forEach(function (imageConfig) {
      var input = document.getElementById(imageConfig.inputId);
      var preview = document.getElementById(imageConfig.previewId);
      var upload = form.querySelector('[data-rank-upload="' + imageConfig.key + '"]');
      var remove = form.querySelector('[data-rank-remove-image="' + imageConfig.key + '"]');
      var objectUrl = "";
      if (!input || !preview || !upload || !remove) { return; }
      upload.addEventListener("click", function () { input.click(); });
      input.addEventListener("change", function () {
        var file = input.files && input.files[0];
        if (!file) { return; }
        if (["image/png", "image/jpeg", "image/webp"].indexOf(file.type) < 0 || file.size > imageConfig.maxBytes) {
          error.textContent = imageConfig.key === "banner" ? "\u6d3b\u52a8 Banner \u4ec5\u652f\u6301 JPG\u3001PNG\u3001WebP\uff0c\u6587\u4ef6\u4e0d\u5f97\u8d85\u8fc7 500KB\u3002" : "\u6d3b\u52a8\u5185\u9875\u56fe\u4ec5\u652f\u6301 JPG\u3001PNG\u3001WebP\uff0c\u6587\u4ef6\u4e0d\u5f97\u8d85\u8fc7 1MB\u3002";
          error.hidden = false;
          error.classList.remove("ra-success");
          input.value = "";
          return;
        }
        if (objectUrl) { window.URL.revokeObjectURL(objectUrl); }
        objectUrl = window.URL.createObjectURL(file);
        preview.src = objectUrl;
        preview.hidden = false;
        remove.hidden = false;
        upload.textContent = "\u66f4\u6362\u56fe\u7247";
      });
      remove.addEventListener("click", function () {
        if (objectUrl) { window.URL.revokeObjectURL(objectUrl); objectUrl = ""; }
        input.value = "";
        preview.removeAttribute("src");
        preview.hidden = true;
        remove.hidden = true;
        upload.textContent = imageConfig.key === "banner" ? "\uff0b \u70b9\u51fb\u4e0a\u4f20 Banner" : "\uff0b \u70b9\u51fb\u4e0a\u4f20\u5185\u9875\u56fe";
      });
    });
    function syncButtons() {
      Array.prototype.forEach.call(body.querySelectorAll("[data-rank-remove]"), function (button) { button.disabled = body.rows.length <= 1; });
    }
    function validate() {
      var rankKey = rankType && rankPeriod ? rankType.value + ":" + rankPeriod.value : "";
      var tiers = Array.prototype.map.call(body.rows, function (row) {
        return { from: Number(row.querySelector("[data-rank-from]").value), to: Number(row.querySelector("[data-rank-to]").value), reward: Number(row.querySelector("[data-rank-reward]").value) };
      }).sort(function (a, b) { return a.from - b.from; });
      var agentMode = form.querySelector('input[name="rankAgentMode"]:checked');
      var tagMode = form.querySelector('input[name="rankTagMode"]:checked');
      var participationApps = form.querySelectorAll('input[name="rankParticipationApp"]:checked');
      var message = "";
      if (!form.checkValidity()) { message = "\u8bf7\u8865\u5168\u5fc5\u586b\u9879\u5e76\u68c0\u67e5\u6570\u503c\u8303\u56f4\u3002"; }
      else if (!longTerm.checked && !(activityStart.value < activityEnd.value)) { message = "\u6d3b\u52a8\u7ed3\u675f\u65f6\u95f4\u5fc5\u987b\u665a\u4e8e\u6d3b\u52a8\u5f00\u59cb\u65f6\u95f4\u3002"; }
      else if (!awardDays || Number(awardDays.value) < 1) { message = "\u8bf7\u8bbe\u7f6e\u6bcf\u671f\u7ed3\u675f\u540e\u7684\u6709\u6548\u9886\u5956\u5929\u6570\u3002"; }
      else if (agentMode && agentMode.value !== "unlimited" && !restrictionValues.channels.length) { message = "\u8bf7\u9009\u62e9\u4ee3\u7406\u9650\u5236\u5bf9\u5e94\u7684\u6e20\u9053\u3002"; }
      else if (tagMode && tagMode.value !== "unlimited" && !restrictionValues.tags.length) { message = "\u8bf7\u9009\u62e9\u7528\u6237\u6807\u7b7e\u3002"; }
      else if (!participationApps.length) { message = "\u8bf7\u81f3\u5c11\u9009\u62e9\u4e00\u4e2a\u53ef\u53c2\u4e0e\u6d3b\u52a8\u7684 APP\u7aef\u3002"; }
      else if (demoOccupiedKeys[rankKey]) { message = "\u540c\u4e00\u5468\u671f\u7684\u540c\u4e00\u699c\u5355\u5b50\u7c7b\u578b\u53ea\u80fd\u914d\u7f6e\u4e00\u4e2a\uff1b\u8be5\u7ec4\u5408\u5df2\u5728\u9759\u6001\u793a\u4f8b\u4e2d\u5360\u7528\u3002"; }
      else if (tiers.some(function (tier, index) { return tier.from < 1 || tier.to < tier.from || tier.reward < 0 || (index > 0 && tier.from <= tiers[index - 1].to); })) { message = "\u5956\u52b1\u6863\u4f4d\u540d\u6b21\u4e0d\u80fd\u91cd\u53e0\uff0c\u4e14\u7ed3\u675f\u540d\u6b21\u4e0d\u5f97\u5c0f\u4e8e\u8d77\u59cb\u540d\u6b21\u3002"; }
      error.textContent = message || "\u914d\u7f6e\u6821\u9a8c\u901a\u8fc7\uff1b\u6b64\u539f\u578b\u9875\u5c1a\u672a\u63a5\u5165\u4fdd\u5b58\u63a5\u53e3\uff0c\u914d\u7f6e\u4e0d\u4f1a\u6301\u4e45\u5316\u3002";
      error.hidden = false;
      error.classList.toggle("ra-success", !message);
      if (message) {
        var invalid = form.querySelector(":invalid");
        if (invalid) { invalid.focus(); }
        else if (agentMode && agentMode.value !== "unlimited" && !restrictionValues.channels.length) { document.getElementById("rankChannelsTrigger").focus(); }
        else if (tagMode && tagMode.value !== "unlimited" && !restrictionValues.tags.length) { document.getElementById("rankTagsTrigger").focus(); }
        else if (!participationApps.length) { form.querySelector('input[name="rankParticipationApp"]').focus(); }
      }
      return !message;
    }
    add.addEventListener("click", function () {
      var row = body.insertRow(-1);
      var index = body.rows.length;
      var lastTo = Number(body.rows[index - 2].querySelector("[data-rank-to]").value) || 0;
      row.innerHTML = '<td><input data-rank-from type="number" min="1" step="1" value="' + (lastTo + 1) + '" required aria-label="\u7b2c' + index + '\u6863\u8d77\u59cb\u540d\u6b21"></td><td><input data-rank-to type="number" min="1" step="1" value="' + (lastTo + 1) + '" required aria-label="\u7b2c' + index + '\u6863\u7ed3\u675f\u540d\u6b21"></td><td><input data-rank-reward type="number" min="0" step="any" value="0" required aria-label="\u7b2c' + index + '\u6863\u5956\u52b1\u91d1\u989d"></td><td><button type="button" data-rank-remove>\u5220\u9664</button></td>';
      syncButtons();
      row.querySelector("[data-rank-from]").focus();
    });
    body.addEventListener("click", function (event) {
      var button = event.target.closest("[data-rank-remove]");
      if (button && body.rows.length > 1) { button.closest("tr").remove(); syncButtons(); }
    });
    form.addEventListener("submit", function (event) { event.preventDefault(); validate(); });
    ["u4", "u5", "u1"].forEach(function (id) {
      var button = document.getElementById(id);
      if (!button) { return; }
      button.addEventListener("click", function (event) {
        if (!document.body.classList.contains("rank-activity-template-active")) { return; }
        event.preventDefault(); event.stopImmediatePropagation();
        if (id === "u4") { validate(); } else { window.location.href = "\u4f18\u60e0\u6d3b\u52a8\u5217\u8868.html"; }
      }, true);
    });
    syncButtons();
  }

  function bindTemplateSelect(select) {
    var apply = function () {
      setTemplateState(select.value);
    };

    if (select.getAttribute("data-template-bound") === "true") {
      return;
    }

    select.setAttribute("data-template-bound", "true");
    select.addEventListener("change", apply);
    apply();
  }

  function nextReliefTierLabel(table) {
    var rows = table.querySelectorAll(".custom-relief-table-row");
    var lastEditableRow = rows.length > 1 ? rows[rows.length - 2] : null;
    var lastEditableInput = lastEditableRow ? lastEditableRow.querySelector(".custom-vip-end") : null;
    var start = lastEditableInput ? Number(lastEditableInput.value) + 1 : 1;
    return String(start || 1);
  }

  function createReliefRewardRow(table) {
    var row = document.createElement("div");
    row.className = "custom-relief-table-row";
    row.innerHTML = [
      '<span class="custom-tier">' + nextReliefTierLabel(table) + "</span>",
      '<div class="custom-vip-cell">',
      '<input class="custom-vip-end" type="number" placeholder="\u8bf7\u8f93\u5165VIP\u7b49\u7ea7">',
      "<small></small>",
      "</div>",
      '<input class="custom-reward-input" type="number" placeholder="\u8bf7\u8f93\u5165\u5145\u503c\u767e\u5206\u6bd4">',
      '<button type="button" class="custom-row-delete" aria-label="\u5220\u9664">\u5220\u9664</button>'
    ].join("");
    return row;
  }

  function formatTierLabel(start, end) {
    if (!start || !end) {
      return start ? String(start) : "";
    }
    return start === end ? String(start) : start + " - " + end;
  }

  function setVipError(row, message) {
    var messageNode = row.querySelector(".custom-vip-cell small");
    row.classList.toggle("is-error", Boolean(message));
    if (messageNode) {
      messageNode.textContent = message || "";
    }
  }

  function syncReliefTierRanges(table) {
    var rows = Array.prototype.slice.call(table.querySelectorAll(".custom-relief-table-row"));
    var expectedStart = 1;

    rows.forEach(function (row, index) {
      var input = row.querySelector(".custom-vip-end");
      var tier = row.querySelector(".custom-tier");
      var isLast = index === rows.length - 1;
      var end = input ? Number(input.value) : 0;
      var message = "";

      if (!input || !tier) {
        return;
      }

      input.min = expectedStart;
      input.max = 15;

      if (isLast) {
        input.value = "15";
        input.disabled = true;
        end = 15;
      } else {
        input.disabled = false;
        if (!input.value) {
          end = expectedStart;
          input.value = String(end);
        } else if (end < expectedStart) {
          message = "\u5fc5\u987b\u5927\u4e8e\u4e0a\u4e00\u6863";
        } else if (end >= 15) {
          end = 14;
          input.value = "14";
          message = "\u6700\u540e\u4e00\u6863\u81ea\u52a8\u8865\u523015";
        }
      }

      tier.textContent = formatTierLabel(expectedStart, end);
      setVipError(row, message);
      expectedStart = end + 1;
    });
  }

  function bindReliefRewardTable(table) {
    if (!table || table.getAttribute("data-relief-bound") === "true") {
      return;
    }

    table.setAttribute("data-relief-bound", "true");
    syncReliefTierRanges(table);

    table.addEventListener("input", function (event) {
      if (event.target && event.target.classList.contains("custom-vip-end")) {
        syncReliefTierRanges(table);
      }
    });

    table.addEventListener("click", function (event) {
      var target = event.target;
      if (!target) {
        return;
      }

      if (target.classList.contains("custom-row-delete")) {
        var row = target.closest(".custom-relief-table-row");
        if (row) {
          row.parentNode.removeChild(row);
          syncReliefTierRanges(table);
        }
        return;
      }

      if (target.classList.contains("custom-add-row")) {
        var body = table.querySelector(".custom-relief-table-body");
        if (body) {
          var rows = body.querySelectorAll(".custom-relief-table-row");
          var lastRow = rows.length ? rows[rows.length - 1] : null;
          body.insertBefore(createReliefRewardRow(table), lastRow);
          syncReliefTierRanges(table);
        }
      }
    });
  }

  function getOgLibrary() {
    return window.OG_SHARED_LIBRARY || null;
  }

  function getActivityOgRecord(value) {
    var ogLibrary = getOgLibrary();
    var options = ogLibrary && ogLibrary.activityOptions ? ogLibrary.activityOptions : [];
    var option = null;
    var record = null;
    var index;

    for (index = 0; index < options.length; index += 1) {
      if (options[index].value === value) {
        option = options[index];
        break;
      }
    }

    if (!option || !ogLibrary || typeof ogLibrary.findByKey !== "function") {
      return null;
    }

    record = ogLibrary.findByKey(option.key);

    if (!record) {
      return null;
    }

    return {
      value: option.value,
      key: option.key,
      label: option.label,
      typeLabel: option.value === "follow-default" ? "\u7ad9\u70b9OG" : record.typeLabel,
      bizType: record.bizType,
      path: record.path,
      title: record.title,
      description: record.description,
      image: record.image,
      status: record.status
    };
  }

  function getEnabledActivityOgOptions() {
    var ogLibrary = getOgLibrary();
    var options = ogLibrary && ogLibrary.activityOptions ? ogLibrary.activityOptions : [];

    return options.map(function (option) {
      return getActivityOgRecord(option.value);
    }).filter(function (record) {
      return record && record.status === "on";
    });
  }

  function normalizeSearchText(value) {
    return String(value || "").toLowerCase().replace(/\s+/g, "");
  }

  function matchActivityOgRecord(record, keyword) {
    var haystack;

    if (!keyword) {
      return true;
    }

    haystack = normalizeSearchText([
      record.label,
      record.title,
      record.path,
      record.bizType,
      record.typeLabel
    ].join(" "));

    return haystack.indexOf(keyword) !== -1;
  }

  function renderActivityOgSelectionCards(values, listNode, emptyNode) {
    var records = values.map(function (value) {
      return getActivityOgRecord(value);
    }).filter(Boolean);

    if (!records.length) {
      listNode.innerHTML = "";
      emptyNode.hidden = false;
      return;
    }

    emptyNode.hidden = true;
    listNode.innerHTML = records.map(function (record) {
      return [
        '<div class="custom-og-selection-card" data-og-value="' + escapeHtml(record.value) + '">',
        '<strong class="custom-og-name">' + escapeHtml(record.label) + "</strong>",
        '<div class="custom-og-preview">',
        '<span class="custom-og-preview-label">\u9884\u89c8</span>',
        '<div class="custom-og-preview-image">' + escapeHtml(record.image || "OG") + "</div>",
        "<p>" + escapeHtml(record.title) + "</p>",
        "</div>",
        '<button type="button" class="custom-og-remove-button" data-og-remove="' + escapeHtml(record.value) + '">\u5220\u9664</button>',
        "</div>"
      ].join("");
    }).join("");
  }

  function renderActivityOgDropdown(records, dropdownNode, activeValue) {
    if (!records.length) {
      dropdownNode.innerHTML = '<div class="custom-og-empty-option">\u672a\u627e\u5230\u53ef\u6dfb\u52a0\u7684OG\u914d\u7f6e</div>';
      return;
    }

    dropdownNode.innerHTML = records.map(function (record) {
      var isActive = record.value === activeValue;

      return [
        '<button type="button" class="custom-og-option' + (isActive ? " is-active" : "") + '" data-og-option="' + escapeHtml(record.value) + '">',
        "<strong>" + escapeHtml(record.label) + "</strong>",
        "</button>"
      ].join("");
    }).join("");
  }

  function bindActivityOgSelection() {
    var input = document.getElementById("activityOgSearch");
    var addButton = document.getElementById("activityOgAdd");
    var dropdownNode = document.getElementById("activityOgDropdown");
    var countNode = document.getElementById("activityOgCount");
    var listNode = document.getElementById("activityOgSelectionList");
    var emptyNode = document.getElementById("activityOgEmpty");
    var selectedValues = [];
    var activeOptionValue = "";
    var dropdownVisible = false;
    var MAX_SELECTION = 5;

    function getAvailableRecords() {
      var keyword = normalizeSearchText(input.value);

      return getEnabledActivityOgOptions().filter(function (record) {
        return selectedValues.indexOf(record.value) === -1 && matchActivityOgRecord(record, keyword);
      });
    }

    function syncCount() {
      countNode.textContent = "\u5df2\u6dfb\u52a0 " + selectedValues.length + " / " + MAX_SELECTION;
    }

    function setDropdownVisible(visible) {
      dropdownVisible = visible;
      dropdownNode.hidden = !visible;
    }

    function resetPicker() {
      activeOptionValue = "";
      input.value = "";
      input.removeAttribute("data-selected-value");
      addButton.disabled = true;
    }

    function refreshPicker(openDropdown) {
      var records = getAvailableRecords();

      renderActivityOgSelectionCards(selectedValues, listNode, emptyNode);
      renderActivityOgDropdown(records, dropdownNode, activeOptionValue);
      syncCount();

      if (selectedValues.length >= MAX_SELECTION) {
        addButton.disabled = true;
        input.disabled = true;
        setDropdownVisible(false);
        return;
      }

      input.disabled = false;
      addButton.disabled = !activeOptionValue;

      if (openDropdown && records.length) {
        setDropdownVisible(true);
        return;
      }

      if (!dropdownVisible || !records.length) {
        setDropdownVisible(false);
      }
    }

    if (!input || !addButton || !dropdownNode || !countNode || !listNode || !emptyNode) {
      return;
    }

    Array.prototype.forEach.call(listNode.querySelectorAll("[data-og-value]"), function (node) {
      var value = node.getAttribute("data-og-value");
      if (value) {
        selectedValues.push(value);
      }
    });

    input.addEventListener("focus", function () {
      refreshPicker(true);
    });

    input.addEventListener("click", function () {
      refreshPicker(true);
    });

    input.addEventListener("input", function () {
      activeOptionValue = "";
      input.removeAttribute("data-selected-value");
      addButton.disabled = true;
      refreshPicker(true);
    });

    input.addEventListener("blur", function () {
      window.setTimeout(function () {
        setDropdownVisible(false);
      }, 120);
    });

    dropdownNode.addEventListener("click", function (event) {
      var optionButton = event.target.closest("[data-og-option]");
      var record;

      if (!optionButton) {
        return;
      }

      activeOptionValue = optionButton.getAttribute("data-og-option");
      record = getActivityOgRecord(activeOptionValue);

      if (!record) {
        return;
      }

      input.value = record.label;
      input.setAttribute("data-selected-value", activeOptionValue);
      addButton.disabled = false;
      setDropdownVisible(false);
    });

    addButton.addEventListener("click", function () {
      if (!activeOptionValue || selectedValues.length >= MAX_SELECTION) {
        return;
      }

      if (selectedValues.indexOf(activeOptionValue) !== -1) {
        return;
      }

      selectedValues.push(activeOptionValue);
      resetPicker();
      refreshPicker(false);
    });

    listNode.addEventListener("click", function (event) {
      var removeButton = event.target.closest("[data-og-remove]");
      var value;

      if (!removeButton) {
        return;
      }

      value = removeButton.getAttribute("data-og-remove");
      selectedValues = selectedValues.filter(function (item) {
        return item !== value;
      });
      refreshPicker(false);
    });

    refreshPicker(false);
  }

  function getCheckedValue(name, fallback) {
    var checked = document.querySelector('input[name="' + name + '"]:checked');
    return checked ? checked.value : fallback;
  }

  function syncCustomActivityJump() {
    var mode = getCheckedValue("customActivityJumpMode", "detail");
    var jumpType = getCheckedValue("customActivityJumpType", "inner");
    var innerType = getCheckedValue("customActivityInnerType", "internal");
    var buttonField = document.getElementById("customActivityButtonField");
    var targetLabel = document.getElementById("customActivityTargetLabel");
    var innerTypeRow = document.getElementById("customActivityInnerTypeRow");
    var systemTarget = document.getElementById("customActivitySystemTarget");
    var internalTargetSelect = document.getElementById("customActivityInternalTargetSelect");
    var internalTargetInput = document.getElementById("customActivityInternalTargetInput");
    var externalTargetInput = document.getElementById("customActivityExternalTargetInput");
    var tip = document.getElementById("customActivityJumpTip");
    var isOuter = jumpType === "outer";
    var isPopup = !isOuter && innerType === "popup";
    var target = "";
    var targetTypeLabel = "";
    var actionLabel = mode === "cover" ? "\u5c01\u9762\u70b9\u51fb\u540e\u5c06\u8df3\u8f6c\u81f3" : "\u8be6\u60c5\u6309\u94ae\u5c06\u8df3\u8f6c\u81f3";

    if (!innerTypeRow || !targetLabel || !systemTarget || !internalTargetSelect || !internalTargetInput || !externalTargetInput) {
      return;
    }

    innerTypeRow.hidden = isOuter;
    systemTarget.hidden = !isPopup;
    internalTargetSelect.hidden = isOuter || isPopup;
    internalTargetInput.hidden = isOuter || isPopup || Boolean(internalTargetSelect.value);
    externalTargetInput.hidden = !isOuter;

    if (isOuter) {
      targetLabel.textContent = "\u5916\u90e8\u94fe\u63a5";
      target = externalTargetInput.value || "https://promo.example.com";
      targetTypeLabel = "\u5916\u94fe";
    } else if (isPopup) {
      targetLabel.textContent = "\u7cfb\u7edf\u529f\u80fd";
      target = systemTarget.value || "\u5145\u503c\u5f39\u7a97";
      targetTypeLabel = "\u7cfb\u7edf\u529f\u80fd\u5f39\u7a97";
    } else {
      targetLabel.textContent = "\u8df3\u8f6c\u94fe\u63a5";
      target = internalTargetSelect.value || internalTargetInput.value || "/activity/custom-campaign";
      targetTypeLabel = "\u5185\u90e8\u94fe\u63a5";
    }

    if (buttonField) {
      buttonField.classList.toggle("is-secondary", mode === "cover");
    }
    if (tip) {
      tip.textContent = actionLabel + targetTypeLabel + " " + target + "\u3002";
    }
  }

  function bindCustomActivityJump() {
    var root = document.getElementById("u6_state4");

    if (!root || root.getAttribute("data-custom-jump-bound") === "true") {
      return;
    }

    root.setAttribute("data-custom-jump-bound", "true");
    root.addEventListener("change", function (event) {
      if (event.target && event.target.name && event.target.name.indexOf("customActivity") === 0) {
        syncCustomActivityJump();
      }
      if (event.target && event.target.id === "customActivityInternalTargetSelect") {
        syncCustomActivityJump();
      }
    });
    root.addEventListener("input", function (event) {
      if (event.target && event.target.id && event.target.id.indexOf("customActivity") === 0) {
        syncCustomActivityJump();
      }
    });
    syncCustomActivityJump();
  }

  var CHALLENGE_STORAGE_KEY = "promoChallengeActivities";

  function syncChallengeFooter(active) {
    setText("u4", active ? "\u4fdd\u5b58" : "\u63d0\u4ea4");
    setText("u5", "\u53d6\u6d88");
  }

  function getChallengeTaskMeta(type) {
    var meta = {
      "\u5145\u503c": { label: "\u7d2f\u8ba1\u5145\u503c\u6ee1", unit: "", condition: "100" },
      "\u6709\u6548\u6253\u7801": { label: "\u6709\u6548\u6253\u7801\u6ee1", unit: "", condition: "1000" },
      "\u6bcf\u65e5\u767b\u5f55": { label: "\u8fde\u7eed\u767b\u5f55", unit: "\u5929", condition: "1" },
      "\u9080\u8bf7\u597d\u53cb": { label: "\u6210\u529f\u9080\u8bf7", unit: "\u4eba", condition: "1" }
    };
    return meta[type] || meta["\u5145\u503c"];
  }

  function getChallengeTaskTypeOptions(selectedType) {
    return ["\u5145\u503c", "\u6709\u6548\u6253\u7801", "\u6bcf\u65e5\u767b\u5f55", "\u9080\u8bf7\u597d\u53cb"].map(function (type) {
      return "<option" + (type === selectedType ? " selected" : "") + ">" + type + "</option>";
    }).join("");
  }

  function createChallengeTaskRow(type, orderIndex) {
    var meta = getChallengeTaskMeta(type);
    var row = document.createElement("tr");
    row.setAttribute("data-task-type", type);
    row.innerHTML = [
      "<td><select class=\"challenge-task-type-select\">" + getChallengeTaskTypeOptions(type) + "</select></td>",
      "<td><div class=\"challenge-condition\"><span class=\"challenge-condition-label\">" + meta.label + "</span><input type=\"number\" value=\"" + meta.condition + "\" min=\"1\"><span class=\"challenge-condition-unit\">" + meta.unit + "</span></div></td>",
      "<td class=\"challenge-row-reward\"><select class=\"challenge-reward-type\"><option value=\"\u91d1\u989d\">\u91d1\u989d</option><option value=\"\u5b58\u94b1\u7f50\">\u5b58\u94b1\u7f50</option><option value=\"\u4f18\u60e0\u5238\">\u4f18\u60e0\u5238</option></select><span class=\"challenge-unified-label\">\u5168\u90e8\u4efb\u52a1\u5b8c\u6210\u540e\u7edf\u4e00\u53d1\u653e</span></td>",
      "<td class=\"challenge-row-reward\"><input class=\"challenge-reward-value\" type=\"number\" value=\"5\" min=\"0\" step=\"0.01\"><span class=\"challenge-unified-label\">--</span></td>",
      "<td class=\"challenge-order-cell\"><span class=\"challenge-order-index\">" + orderIndex + "</span><span class=\"challenge-order-actions\"><button type=\"button\" data-challenge-move-up title=\"\u4e0a\u79fb\u4efb\u52a1\" aria-label=\"\u4e0a\u79fb\u4efb\u52a1\">\u2191</button><button type=\"button\" data-challenge-move-down title=\"\u4e0b\u79fb\u4efb\u52a1\" aria-label=\"\u4e0b\u79fb\u4efb\u52a1\">\u2193</button></span></td>",
      "<td><button class=\"challenge-row-action danger\" type=\"button\" data-challenge-delete-task>\u5220\u9664</button></td>"
    ].join("");
    return row;
  }

  function syncChallengeTaskRow(row, resetCondition) {
    var typeSelect = row.querySelector(".challenge-task-type-select");
    var condition = row.querySelector(".challenge-condition");
    var input = condition ? condition.querySelector("input") : null;
    var label = condition ? condition.querySelector(".challenge-condition-label") : null;
    var unit = condition ? condition.querySelector(".challenge-condition-unit") : null;
    var meta;
    if (!typeSelect || !condition || !input || !label || !unit) { return; }
    meta = getChallengeTaskMeta(typeSelect.value);
    row.setAttribute("data-task-type", typeSelect.value);
    label.textContent = meta.label;
    unit.textContent = meta.unit;
    if (resetCondition) { input.value = meta.condition; }
  }

  function syncChallengeTaskOrder(rows) {
    var root = document.getElementById("u6_state5");
    var parallel = getCheckedValue("challengeCompletionMode", "\u987a\u5e8f\u5b8c\u6210") === "\u5e76\u884c\u5b8c\u6210";
    var rowList = Array.prototype.slice.call(rows.querySelectorAll("tr"));
    var orderHeader = document.getElementById("challengeOrderHeader");
    if (root) { root.classList.toggle("is-parallel-tasks", parallel); }
    if (orderHeader) { orderHeader.textContent = parallel ? "\u5b8c\u6210\u65b9\u5f0f" : "\u6267\u884c\u987a\u5e8f"; }
    rowList.forEach(function (row, index) {
      var order = row.querySelector(".challenge-order-index");
      var up = row.querySelector("[data-challenge-move-up]");
      var down = row.querySelector("[data-challenge-move-down]");
      if (order) { order.textContent = parallel ? "\u5e76\u884c" : String(index + 1); }
      if (up) { up.disabled = index === 0; }
      if (down) { down.disabled = index === rowList.length - 1; }
    });
  }

  function syncChallengeRewardControl(row) {
    var typeSelect = row.querySelector(".challenge-reward-type");
    var oldControl = row.querySelector(".challenge-reward-value");
    var control;
    if (!typeSelect || !oldControl) {
      return;
    }
    if (typeSelect.value === "\u4f18\u60e0\u5238" && oldControl.tagName !== "SELECT") {
      control = document.createElement("select");
      control.className = "challenge-reward-value";
      control.innerHTML = "<option>5\u5143\u65e0\u95e8\u69db\u5238</option><option>10\u5143\u6ee150\u51cf\u514d\u5238</option><option>VIP\u4e13\u5c5e\u52a0\u606f\u5238</option>";
      oldControl.parentNode.replaceChild(control, oldControl);
    } else if (typeSelect.value !== "\u4f18\u60e0\u5238" && oldControl.tagName !== "INPUT") {
      control = document.createElement("input");
      control.className = "challenge-reward-value";
      control.type = "number";
      control.min = "0";
      control.step = "0.01";
      control.value = "5";
      oldControl.parentNode.replaceChild(control, oldControl);
    }
  }

  function syncChallengeGrandRewardControl() {
    var typeSelect = document.getElementById("challengeGrandRewardType");
    var oldControl = document.getElementById("challengeGrandRewardValue");
    var control;
    if (!typeSelect || !oldControl) { return; }
    if (typeSelect.value === "\u4f18\u60e0\u5238" && oldControl.tagName !== "SELECT") {
      control = document.createElement("select");
      control.id = "challengeGrandRewardValue";
      control.required = true;
      control.innerHTML = "<option>5\u5143\u65e0\u95e8\u69db\u5238</option><option>10\u5143\u6ee150\u51cf\u514d\u5238</option><option>VIP\u4e13\u5c5e\u52a0\u606f\u5238</option>";
      oldControl.parentNode.replaceChild(control, oldControl);
    } else if (typeSelect.value !== "\u4f18\u60e0\u5238" && oldControl.tagName !== "INPUT") {
      control = document.createElement("input");
      control.id = "challengeGrandRewardValue";
      control.type = "number";
      control.min = "0";
      control.step = "0.01";
      control.value = "50";
      control.required = true;
      oldControl.parentNode.replaceChild(control, oldControl);
    }
  }

  function syncChallengeRewardSettings() {
    var taskEnabledInput = document.getElementById("challengeTaskRewardEnabled");
    var grandEnabledInput = document.getElementById("challengeGrandRewardEnabled");
    var root = document.getElementById("u6_state5");
    var grandPanel = document.getElementById("challengeGrandReward");
    var taskEnabled = Boolean(taskEnabledInput && taskEnabledInput.checked);
    var grandEnabled = Boolean(grandEnabledInput && grandEnabledInput.checked);

    if (root) { root.classList.toggle("is-task-reward-disabled", !taskEnabled); }
    if (grandPanel) { grandPanel.hidden = !grandEnabled; }
    Array.prototype.forEach.call(document.querySelectorAll("#challengeTaskRows .challenge-reward-type, #challengeTaskRows .challenge-reward-value"), function (control) {
      control.disabled = !taskEnabled;
      control.required = taskEnabled;
    });
    Array.prototype.forEach.call(document.querySelectorAll("#challengeGrandReward select, #challengeGrandReward input"), function (control) {
      control.disabled = !grandEnabled;
      control.required = grandEnabled;
    });
    return taskEnabled || grandEnabled;
  }

  function showChallengeRewardTip() {
    var tip = document.getElementById("challengeRewardTip");
    var confirmButton;
    if (!tip) { return; }
    tip.hidden = false;
    confirmButton = tip.querySelector(".challenge-tip-confirm");
    if (confirmButton) { confirmButton.focus(); }
  }

  function closeChallengeRewardTip() {
    var tip = document.getElementById("challengeRewardTip");
    if (tip) { tip.hidden = true; }
  }

  function enforceChallengeRewardSelection(input) {
    var taskEnabledInput = document.getElementById("challengeTaskRewardEnabled");
    var grandEnabledInput = document.getElementById("challengeGrandRewardEnabled");
    if (taskEnabledInput && grandEnabledInput && !taskEnabledInput.checked && !grandEnabledInput.checked) {
      input.checked = true;
      showChallengeRewardTip();
    }
    syncChallengeRewardSettings();
  }

  function getChallengeRecords() {
    try {
      return JSON.parse(window.localStorage.getItem(CHALLENGE_STORAGE_KEY) || "[]");
    } catch (error) {
      return [];
    }
  }

  function setChallengeRecords(records) {
    try {
      window.localStorage.setItem(CHALLENGE_STORAGE_KEY, JSON.stringify(records));
    } catch (error) {
      return false;
    }
    return true;
  }

  function getNamedValues(name) {
    return Array.prototype.map.call(document.querySelectorAll('input[name="' + name + '"]:checked'), function (input) {
      return input.value;
    });
  }

  function getChallengeNameOption(value) {
    return CHALLENGE_NAME_OPTIONS.find(function (option) {
      return option.value === value;
    }) || null;
  }

  function getChallengeNameValue() {
    var select = document.getElementById("challengeNamePreset");
    var customInput = document.getElementById("challengeNameCustom");
    var option;
    if (!select) {
      return "";
    }
    if (select.value === "custom") {
      return customInput ? customInput.value.trim() : "";
    }
    option = getChallengeNameOption(select.value);
    return option ? option.label : "";
  }

  function isNewUserGiftChallengeName(value) {
    var name = String(value || "").trim();
    var normalized = name.toLowerCase().replace(/[^a-z0-9]/g, "");
    return normalized === "newuserbonus" || normalized === "newusergift" ||
      name === "\u65b0\u5ba2\u793c\u5305" || name === "\u65b0\u624b\u5956\u52b1";
  }

  function syncChallengeNamePicker() {
    var select = document.getElementById("challengeNamePreset");
    var customInput = document.getElementById("challengeNameCustom");
    var isCustom;

    if (!select) {
      return;
    }

    isCustom = select.value === "custom";
    if (customInput) {
      customInput.hidden = !isCustom;
      customInput.required = isCustom;
    }
  }

  function setChallengeNameSelection(record) {
    var select = document.getElementById("challengeNamePreset");
    var customInput = document.getElementById("challengeNameCustom");
    var savedName = String(record && record.name || "").trim();
    var option = record && record.nameKey ? getChallengeNameOption(record.nameKey) : null;
    var isCustom = Boolean(record && record.nameMode === "custom");

    if (!select) {
      return;
    }
    if (!isCustom && !option) {
      option = CHALLENGE_NAME_OPTIONS.find(function (item) {
        return item.label === savedName || item.localLabel === savedName;
      }) || null;
    }
    if (option && !isCustom) {
      select.value = option.value;
      if (customInput) {
        customInput.value = "";
      }
    } else {
      select.value = "custom";
      if (customInput) {
        customInput.value = savedName;
      }
    }
    syncChallengeNamePicker();
  }

  function collectChallengeRecord() {
    var taskRows = Array.prototype.map.call(document.querySelectorAll("#challengeTaskRows tr"), function (row, index) {
      var condition = row.querySelector(".challenge-condition input");
      var rewardType = row.querySelector(".challenge-reward-type");
      var rewardValue = row.querySelector(".challenge-reward-value");
      var typeSelect = row.querySelector(".challenge-task-type-select");
      return { taskType: typeSelect ? typeSelect.value : row.getAttribute("data-task-type"), condition: condition ? condition.value : "", rewardType: rewardType ? rewardType.value : "", rewardValue: rewardValue ? rewardValue.value : "", order: index + 1 };
    });
    var taskTypes = taskRows.map(function (task) { return task.taskType; }).filter(function (type, index, values) { return values.indexOf(type) === index; });
    var grandRewardType = document.getElementById("challengeGrandRewardType");
    var grandRewardValue = document.getElementById("challengeGrandRewardValue");
    var taskRewardEnabledInput = document.getElementById("challengeTaskRewardEnabled");
    var grandRewardEnabledInput = document.getElementById("challengeGrandRewardEnabled");
    var taskRewardEnabled = Boolean(taskRewardEnabledInput && taskRewardEnabledInput.checked);
    var grandRewardEnabled = Boolean(grandRewardEnabledInput && grandRewardEnabledInput.checked);
    var rewardMode = taskRewardEnabled && grandRewardEnabled ? "\u5b50\u4efb\u52a1\u5956\u52b1+\u5b8c\u6210\u5927\u5956" : (taskRewardEnabled ? "\u6bcf\u9879\u4efb\u52a1\u72ec\u7acb\u5956\u52b1" : "\u5168\u90e8\u4efb\u52a1\u5b8c\u6210\u540e\u7edf\u4e00\u5956\u52b1");
    var nameSelect = document.getElementById("challengeNamePreset");
    var nameOption = nameSelect ? getChallengeNameOption(nameSelect.value) : null;
    var nameMode = nameSelect && nameSelect.value !== "custom" ? "fixed" : "custom";
    return {
      id: new URLSearchParams(window.location.search).get("challengeId") || "challenge-" + Date.now(),
      name: getChallengeNameValue(),
      nameMode: nameMode,
      nameKey: nameMode === "fixed" && nameOption ? nameOption.value : "",
      title: document.getElementById("challengeTitle").value.trim(),
      startTime: document.getElementById("challengeStartTime").value,
      endTime: document.getElementById("challengeEndTime").value,
      status: getCheckedValue("challengeStatus", "\u5f00\u653e"),
      enabled: getCheckedValue("challengeStatus", "\u5f00\u653e") !== "\u5173\u95ed",
      vips: getNamedValues("challengeVip"),
      cycle: getCheckedValue("challengeCycle", "\u6bcf\u65e5"),
      claimMode: getCheckedValue("challengeClaimMode", "\u624b\u52a8\u9886\u53d6"),
      taskRewardEnabled: taskRewardEnabled,
      grandRewardEnabled: grandRewardEnabled,
      rewardMode: rewardMode,
      completionMode: getCheckedValue("challengeCompletionMode", "\u987a\u5e8f\u5b8c\u6210"),
      taskTypes: taskTypes,
      tasks: taskRows,
      grandReward: { type: grandRewardType ? grandRewardType.value : "\u91d1\u989d", value: grandRewardValue ? grandRewardValue.value : "50" },
      rules: document.getElementById("challengeRules").value,
      sort: document.getElementById("challengeSort").value || "0"
    };
  }

  function saveChallengeActivity() {
    var form = document.getElementById("challengeActivityForm");
    var record;
    var records;
    var index;
    if (!form) {
      return;
    }
    if (!syncChallengeRewardSettings()) {
      showChallengeRewardTip();
      return;
    }
    if (!form.checkValidity()) {
      if (form) { form.reportValidity(); }
      return;
    }
    record = collectChallengeRecord();
    if (isNewUserGiftChallengeName(record.name)) {
      window.alert("New-User Bonus \u5df2\u6539\u4e3a\u793c\u5305\u6d3b\u52a8\uff0c\u8bf7\u4ece\u201c\u65b0\u5ba2\u793c\u5305\u201d\u6a21\u677f\u8fdb\u884c\u914d\u7f6e\u3002");
      return;
    }
    if (!record.vips.length || !record.taskTypes.length || !record.tasks.length) {
      window.alert("\u8bf7\u81f3\u5c11\u9009\u62e9\u4e00\u4e2aVIP\u7b49\u7ea7\u548c\u4e00\u79cd\u4efb\u52a1\u7c7b\u578b\u3002");
      return;
    }
    records = getChallengeRecords();
    index = records.findIndex(function (item) { return item.id === record.id; });
    if (index === -1) { records.unshift(record); } else { records[index] = record; }
    setChallengeRecords(records);
    window.location.href = "\u4f18\u60e0\u6d3b\u52a8\u5217\u8868.html?challengeSaved=1";
  }

  function loadChallengeRecord() {
    var id = new URLSearchParams(window.location.search).get("challengeId");
    var record = id ? getChallengeRecords().find(function (item) { return item.id === id; }) : null;
    var rows = document.getElementById("challengeTaskRows");
    var legacyRewardMode;
    var taskRewardEnabled;
    var grandRewardEnabled;
    var savedGrandReward;
    if (!record) { return; }
    setChallengeNameSelection(record);
    document.getElementById("challengeTitle").value = record.title || "";
    document.getElementById("challengeStartTime").value = record.startTime || "";
    document.getElementById("challengeEndTime").value = record.endTime || "";
    document.getElementById("challengeSort").value = record.sort || "0";
    document.getElementById("challengeRules").value = record.rules || "";
    legacyRewardMode = record.rewardMode || "\u6bcf\u9879\u4efb\u52a1\u72ec\u7acb\u5956\u52b1";
    taskRewardEnabled = typeof record.taskRewardEnabled === "boolean" ? record.taskRewardEnabled : legacyRewardMode !== "\u5168\u90e8\u4efb\u52a1\u5b8c\u6210\u540e\u7edf\u4e00\u5956\u52b1";
    grandRewardEnabled = typeof record.grandRewardEnabled === "boolean" ? record.grandRewardEnabled : (legacyRewardMode === "\u5168\u90e8\u4efb\u52a1\u5b8c\u6210\u540e\u7edf\u4e00\u5956\u52b1" || legacyRewardMode === "\u5b50\u4efb\u52a1\u5956\u52b1+\u5b8c\u6210\u5927\u5956");
    document.getElementById("challengeTaskRewardEnabled").checked = taskRewardEnabled;
    document.getElementById("challengeGrandRewardEnabled").checked = grandRewardEnabled;
    ["challengeStatus", "challengeCycle", "challengeClaimMode", "challengeCompletionMode"].forEach(function (name) {
      var completionMode = record.completionMode === "\u6309\u987a\u5e8f\u5b8c\u6210" ? "\u987a\u5e8f\u5b8c\u6210" : (record.completionMode === "\u540c\u65f6\u5b8c\u6210" ? "\u5e76\u884c\u5b8c\u6210" : (record.completionMode || "\u987a\u5e8f\u5b8c\u6210"));
      var value = { challengeStatus: record.status === "\u7ef4\u62a4" ? "\u5f00\u653e" : record.status, challengeCycle: record.cycle, challengeClaimMode: record.claimMode, challengeCompletionMode: completionMode }[name];
      var input = document.querySelector('input[name="' + name + '"][value="' + value + '"]');
      if (input) { input.checked = true; }
    });
    Array.prototype.forEach.call(document.querySelectorAll('input[name="challengeVip"]'), function (input) {
      input.checked = (record.vips || []).indexOf(input.value) !== -1;
    });
    rows.innerHTML = "";
    (record.tasks || []).forEach(function (task, index) {
      var row = createChallengeTaskRow(task.taskType, index + 1);
      row.querySelector(".challenge-condition input").value = task.condition;
      row.querySelector(".challenge-reward-type").value = task.rewardType;
      rows.appendChild(row);
      syncChallengeRewardControl(row);
      row.querySelector(".challenge-reward-value").value = task.rewardValue;
    });
    savedGrandReward = record.grandReward || record.unifiedReward;
    if (savedGrandReward) {
      document.getElementById("challengeGrandRewardType").value = savedGrandReward.type || "\u91d1\u989d";
      syncChallengeGrandRewardControl();
      document.getElementById("challengeGrandRewardValue").value = savedGrandReward.value || "50";
    }
    syncChallengeRewardSettings();
    syncChallengeTaskOrder(rows);
  }

  function bindChallengeActivity() {
    var root = document.getElementById("u6_state5");
    var rows = document.getElementById("challengeTaskRows");
    var empty = document.getElementById("challengeTaskEmpty");
    var addTask = document.getElementById("challengeAddTask");
    var rewardTip = document.getElementById("challengeRewardTip");
    if (!root || !rows) { return; }
    if (rewardTip) {
      Array.prototype.forEach.call(rewardTip.querySelectorAll("[data-challenge-reward-tip-close]"), function (button) {
        button.addEventListener("click", closeChallengeRewardTip);
      });
    }
    loadChallengeRecord();
    syncChallengeNamePicker();
    syncChallengeRewardSettings();
    root.addEventListener("change", function (event) {
      var input = event.target;
      if (input && input.id === "challengeNamePreset") { syncChallengeNamePicker(); }
      if (input && (input.id === "challengeTaskRewardEnabled" || input.id === "challengeGrandRewardEnabled")) { enforceChallengeRewardSelection(input); }
      if (input && input.classList.contains("challenge-reward-type")) { syncChallengeRewardControl(input.closest("tr")); syncChallengeRewardSettings(); }
      if (input && input.classList.contains("challenge-task-type-select")) {
        syncChallengeTaskRow(input.closest("tr"), true);
      }
      if (input && input.name === "challengeCompletionMode") { syncChallengeTaskOrder(rows); }
      if (input && input.id === "challengeGrandRewardType") { syncChallengeGrandRewardControl(); syncChallengeRewardSettings(); }
    });
    root.addEventListener("input", function (event) {
      if (event.target && event.target.id === "challengeNameCustom") { syncChallengeNamePicker(); }
    });
    if (addTask) {
      addTask.addEventListener("click", function () {
        var lastTypeSelect = rows.lastElementChild ? rows.lastElementChild.querySelector(".challenge-task-type-select") : null;
        var type = lastTypeSelect ? lastTypeSelect.value : "\u5145\u503c";
        rows.appendChild(createChallengeTaskRow(type, rows.children.length + 1));
        empty.hidden = true;
        syncChallengeRewardSettings();
        syncChallengeTaskOrder(rows);
      });
    }
    rows.addEventListener("click", function (event) {
      var button = event.target.closest("button");
      var row;
      if (!button) { return; }
      row = button.closest("tr");
      if (button.hasAttribute("data-challenge-delete-task")) {
        row.remove();
      } else if (button.hasAttribute("data-challenge-move-up") && row.previousElementSibling) {
        rows.insertBefore(row, row.previousElementSibling);
      } else if (button.hasAttribute("data-challenge-move-down") && row.nextElementSibling) {
        rows.insertBefore(row.nextElementSibling, row);
      }
      syncChallengeTaskOrder(rows);
      empty.hidden = Boolean(rows.children.length);
    });
    syncChallengeRewardSettings();
    syncChallengeTaskOrder(rows);
    empty.hidden = Boolean(rows.children.length);
    [document.getElementById("u4"), document.getElementById("u5"), document.getElementById("u1")].forEach(function (button, index) {
      if (!button) { return; }
      button.addEventListener("click", function (event) {
        if (!document.body.classList.contains("challenge-template-active")) { return; }
        event.preventDefault();
        event.stopImmediatePropagation();
        if (index === 0) { saveChallengeActivity(); } else { window.location.href = "\u4f18\u60e0\u6d3b\u52a8\u5217\u8868.html"; }
      }, true);
    });
  }

  var RED_PACKET_STORAGE_KEY = "promoRedPacketActivities";

  function parseRedPacketTime(value) {
    var parts = String(value || "").split(":");
    var hours;
    var minutes;
    if (parts.length !== 2) { return null; }
    hours = Number(parts[0]);
    minutes = Number(parts[1]);
    if (!Number.isInteger(hours) || !Number.isInteger(minutes) || hours < 0 || hours > 23 || minutes < 0 || minutes > 59) { return null; }
    return hours * 60 + minutes;
  }

  function formatRedPacketTime(totalMinutes) {
    var hours = Math.floor(totalMinutes / 60);
    var minutes = totalMinutes % 60;
    return String(hours).padStart(2, "0") + ":" + String(minutes).padStart(2, "0");
  }

  function createRedPacketTimeRow(start, end) {
    var row = document.createElement("div");
    row.className = "red-packet-time-row";
    row.innerHTML = [
      '<span class="red-packet-time-index"></span>',
      '<input class="red-packet-start-time" type="time" value="' + (start || "12:00") + '" aria-label="\u5f00\u59cb\u65f6\u95f4">',
      "<em>\u81f3</em>",
      '<input class="red-packet-end-time" type="time" value="' + (end || "13:00") + '" aria-label="\u7ed3\u675f\u65f6\u95f4">',
      '<button type="button" data-red-packet-remove-time aria-label="\u5220\u9664\u65f6\u95f4\u6bb5">\u5220\u9664</button>'
    ].join("");
    return row;
  }

  function syncRedPacketTimeRows() {
    var rows = Array.prototype.slice.call(document.querySelectorAll("#redPacketTimeRanges .red-packet-time-row"));
    rows.forEach(function (row, index) {
      var indexNode = row.querySelector(".red-packet-time-index");
      if (indexNode) { indexNode.textContent = String(index + 1); }
    });
  }

  function getNextRedPacketTimeDefaults() {
    var rows = document.querySelectorAll("#redPacketTimeRanges .red-packet-time-row");
    var lastRow = rows.length ? rows[rows.length - 1] : null;
    var lastEnd = lastRow ? lastRow.querySelector(".red-packet-end-time") : null;
    var endMinutes;
    if (!lastEnd || !lastEnd.value) { return { start: "12:00", end: "13:00" }; }
    endMinutes = parseRedPacketTime(lastEnd.value);
    if (endMinutes === null || endMinutes + 60 > 1439) { return null; }
    return { start: lastEnd.value, end: formatRedPacketTime(endMinutes + 60) };
  }

  function createRedPacketTierRow(tier) {
    var row = document.createElement("tr");
    var item = tier || { min: "0.1", max: "1", count: "10", recharge: "100", validBet: "0" };
    row.innerHTML = [
      '<td class="red-packet-tier-index"></td>',
      '<td><input class="red-packet-tier-min" type="number" value="' + escapeHtml(item.min) + '" min="0" step="0.01" aria-label="\u6700\u5c0f\u91d1\u989d"></td>',
      '<td><input class="red-packet-tier-max" type="number" value="' + escapeHtml(item.max) + '" min="0" step="0.01" aria-label="\u6700\u5927\u91d1\u989d"></td>',
      '<td><input class="red-packet-tier-count" type="number" value="' + escapeHtml(item.count) + '" min="1" aria-label="\u7ea2\u5305\u6570\u91cf"></td>',
      '<td><input class="red-packet-tier-recharge" type="number" value="' + escapeHtml(item.recharge === undefined ? "100" : item.recharge) + '" min="0" step="0.01" aria-label="\u5145\u503c\u8fbe\u5230"></td>',
      '<td><input class="red-packet-tier-valid-bet" type="number" value="' + escapeHtml(item.validBet === undefined ? "0" : item.validBet) + '" min="0" step="0.01" aria-label="\u6709\u6548\u6295\u6ce8\u8fbe\u5230"></td>',
      '<td><button type="button" data-red-packet-remove-tier>\u5220\u9664</button></td>'
    ].join("");
    return row;
  }

  function syncRedPacketTierIndexes() {
    Array.prototype.forEach.call(document.querySelectorAll("#redPacketTierRows tr"), function (row, index) {
      var node = row.querySelector(".red-packet-tier-index");
      if (node) { node.textContent = String(index + 1); }
    });
  }

  function syncRedPacketConditionMode() {
    var disabled = getCheckedValue("redPacketConditionMode", "\u6ee1\u8db3\u4efb\u610f\u4e00\u4e2a") === "\u4e0d\u9650\u5236";
    var panel = document.getElementById("redPacketConditionPanel");
    var lookback = document.getElementById("redPacketLookbackDays");
    var lookbackField = document.getElementById("redPacketLookbackField");
    if (!panel) { return; }
    if (lookbackField) { lookbackField.hidden = disabled; }
    if (lookback) { lookback.disabled = disabled; }
    Array.prototype.forEach.call(document.querySelectorAll("#redPacketTierRows .red-packet-tier-recharge, #redPacketTierRows .red-packet-tier-valid-bet"), function (control) {
      control.disabled = disabled;
    });
  }

  function syncRedPacketEnabledLabel() {
    var input = document.getElementById("redPacketEnabled");
    var label = input ? input.closest("label") : null;
    var textNode = label ? label.querySelector("b") : null;
    if (textNode) { textNode.textContent = input.checked ? "\u5f00\u542f" : "\u5173\u95ed"; }
  }

  function getRedPacketRecords() {
    try {
      return JSON.parse(window.localStorage.getItem(RED_PACKET_STORAGE_KEY) || "[]");
    } catch (error) {
      return [];
    }
  }

  function setRedPacketRecords(records) {
    try {
      window.localStorage.setItem(RED_PACKET_STORAGE_KEY, JSON.stringify(records));
    } catch (error) {
      return false;
    }
    return true;
  }

  function collectRedPacketRecord() {
    return {
      id: new URLSearchParams(window.location.search).get("redPacketId") || "red-packet-" + Date.now(),
      name: document.getElementById("redPacketName").value.trim(),
      sort: document.getElementById("redPacketSort").value || "0",
      enabled: document.getElementById("redPacketEnabled").checked,
      monthDays: getNamedValues("redPacketMonthDay"),
      weekDays: getNamedValues("redPacketWeekDay"),
      cycleRelation: getCheckedValue("redPacketCycleRelation", "or"),
      timeRanges: Array.prototype.map.call(document.querySelectorAll("#redPacketTimeRanges .red-packet-time-row"), function (row) {
        return { start: row.querySelector(".red-packet-start-time").value, end: row.querySelector(".red-packet-end-time").value };
      }),
      wagerMultiple: document.getElementById("redPacketWagerMultiple").value,
      dailyClaimLimit: document.getElementById("redPacketDailyClaimLimit").value,
      totalDisplay: document.getElementById("redPacketTotalDisplay").value,
      singleDisplay: document.getElementById("redPacketSingleDisplay").value,
      totalLimit: document.getElementById("redPacketTotalLimit").value,
      singleLimit: document.getElementById("redPacketSingleLimit").value,
      tiers: Array.prototype.map.call(document.querySelectorAll("#redPacketTierRows tr"), function (row) {
        return {
          min: row.querySelector(".red-packet-tier-min").value,
          max: row.querySelector(".red-packet-tier-max").value,
          count: row.querySelector(".red-packet-tier-count").value,
          recharge: row.querySelector(".red-packet-tier-recharge").value,
          validBet: row.querySelector(".red-packet-tier-valid-bet").value
        };
      }),
      rewardTarget: getCheckedValue("redPacketRewardTarget", "\u4f59\u989d"),
      conditionMode: getCheckedValue("redPacketConditionMode", "\u6ee1\u8db3\u4efb\u610f\u4e00\u4e2a"),
      lookbackDays: document.getElementById("redPacketLookbackDays").value,
      description: document.getElementById("redPacketDescription").value
    };
  }

  function validateRedPacketTimeRanges(ranges) {
    var previousEnd = null;
    for (var index = 0; index < ranges.length; index += 1) {
      var range = ranges[index];
      var start = parseRedPacketTime(range.start);
      var end = parseRedPacketTime(range.end);
      if (start === null || end === null) { return "请完整配置每个红包时间段的开始和结束时间。"; }
      if (end <= start) { return "时间段须在当日内配置，结束时间需晚于开始时间。"; }
      if (previousEnd !== null && start < previousEnd) { return "后一时间段不能早于前一时间段结束时间，时间段之间不能重叠。"; }
      previousEnd = end;
    }
    return "";
  }

  function saveRedPacketActivity() {
    var form = document.getElementById("redPacketActivityForm");
    var record;
    var records;
    var index;
    var rangeError;
    var invalidTier;
    if (!form || !form.checkValidity()) {
      if (form) { form.reportValidity(); }
      return;
    }
    record = collectRedPacketRecord();
    rangeError = validateRedPacketTimeRanges(record.timeRanges);
    invalidTier = record.tiers.some(function (tier) {
      return tier.min === "" || tier.max === "" || tier.count === "" || tier.recharge === "" || tier.validBet === "" || Number(tier.min) > Number(tier.max);
    });
    if (!record.monthDays.length && !record.weekDays.length) {
      window.alert("\u8bf7\u81f3\u5c11\u9009\u62e9\u4e00\u4e2a\u7ea2\u5305\u5468\u671f\u3002");
      return;
    }
    if (record.cycleRelation === "and" && (!record.monthDays.length || !record.weekDays.length)) {
      window.alert("\u9009\u62e9\u201c\u540c\u65f6\u6ee1\u8db3\uff08\u4e14\uff09\u201d\u65f6，\u6bcf\u6708\u548c\u6bcf\u5468\u90fd\u9700\u81f3\u5c11\u914d\u7f6e\u4e00\u9879。");
      return;
    }
    if (!record.timeRanges.length || rangeError) {
      window.alert(rangeError || "\u8bf7\u81f3\u5c11\u914d\u7f6e\u4e00\u4e2a\u7ea2\u5305\u65f6\u95f4\u6bb5。");
      return;
    }
    if (!record.tiers.length || invalidTier) {
      window.alert("\u8bf7\u81f3\u5c11\u914d\u7f6e\u4e00\u4e2a\u7ea2\u5305\u6863\u4f4d\uff0c\u4e14\u6700\u5927\u91d1\u989d\u4e0d\u5f97\u5c0f\u4e8e\u6700\u5c0f\u91d1\u989d\u3002");
      return;
    }
    records = getRedPacketRecords();
    index = records.findIndex(function (item) { return item.id === record.id; });
    if (index === -1) { records.unshift(record); } else { records[index] = record; }
    setRedPacketRecords(records);
    window.location.href = "\u4f18\u60e0\u6d3b\u52a8\u5217\u8868.html?redPacketSaved=1";
  }

  function setRedPacketFieldValue(id, value) {
    var control = document.getElementById(id);
    if (control && value !== undefined && value !== null) { control.value = value; }
  }

  function loadRedPacketRecord() {
    var id = new URLSearchParams(window.location.search).get("redPacketId");
    var record = id ? getRedPacketRecords().find(function (item) { return item.id === id; }) : null;
    var timeRows = document.getElementById("redPacketTimeRanges");
    var tierRows = document.getElementById("redPacketTierRows");
    var timeHeader;
    var legacyLookback;
    if (!record) { return; }
    setRedPacketFieldValue("redPacketName", record.name);
    setRedPacketFieldValue("redPacketSort", record.sort);
    setRedPacketFieldValue("redPacketWagerMultiple", record.wagerMultiple);
    setRedPacketFieldValue("redPacketDailyClaimLimit", record.dailyClaimLimit);
    setRedPacketFieldValue("redPacketTotalDisplay", record.totalDisplay);
    setRedPacketFieldValue("redPacketSingleDisplay", record.singleDisplay);
    setRedPacketFieldValue("redPacketTotalLimit", record.totalLimit);
    setRedPacketFieldValue("redPacketSingleLimit", record.singleLimit);
    setRedPacketFieldValue("redPacketDescription", record.description);
    legacyLookback = record.conditions && record.conditions.length ? record.conditions[0].days : "3";
    setRedPacketFieldValue("redPacketLookbackDays", record.lookbackDays || legacyLookback);
    document.getElementById("redPacketEnabled").checked = record.enabled !== false;
    Array.prototype.forEach.call(document.querySelectorAll('input[name="redPacketMonthDay"]'), function (input) { input.checked = (record.monthDays || []).indexOf(input.value) !== -1; });
    Array.prototype.forEach.call(document.querySelectorAll('input[name="redPacketWeekDay"]'), function (input) { input.checked = (record.weekDays || []).indexOf(input.value) !== -1; });
    ["redPacketRewardTarget", "redPacketConditionMode", "redPacketCycleRelation"].forEach(function (name) {
      var value = name === "redPacketRewardTarget" ? (record.rewardTarget === "\u91d1\u989d" ? "\u4f59\u989d" : (record.rewardTarget || "\u4f59\u989d")) : (name === "redPacketConditionMode" ? record.conditionMode : (record.cycleRelation || "or"));
      var input = document.querySelector('input[name="' + name + '"][value="' + value + '"]');
      if (input) { input.checked = true; }
    });
    timeHeader = timeRows.querySelector(".red-packet-time-header");
    timeRows.innerHTML = "";
    if (timeHeader) { timeRows.appendChild(timeHeader); }
    (record.timeRanges || []).forEach(function (range) { timeRows.appendChild(createRedPacketTimeRow(range.start, range.end)); });
    tierRows.innerHTML = "";
    (record.tiers || []).forEach(function (tier) { tierRows.appendChild(createRedPacketTierRow(tier)); });
    syncRedPacketTimeRows();
    syncRedPacketTierIndexes();
    syncRedPacketConditionMode();
    syncRedPacketEnabledLabel();
  }

  function bindRedPacketActivity() {
    var root = document.getElementById("u6_state6");
    var timeRows = document.getElementById("redPacketTimeRanges");
    var tierRows = document.getElementById("redPacketTierRows");
    if (!root || !timeRows || !tierRows) { return; }
    loadRedPacketRecord();
    root.addEventListener("click", function (event) {
      var target = event.target.closest("button");
      var row;
      if (!target) { return; }
      if (target.hasAttribute("data-red-packet-month-select-all")) {
        Array.prototype.forEach.call(document.querySelectorAll('input[name="redPacketMonthDay"]'), function (input) { input.checked = true; });
      } else if (target.hasAttribute("data-red-packet-month-invert")) {
        Array.prototype.forEach.call(document.querySelectorAll('input[name="redPacketMonthDay"]'), function (input) { input.checked = !input.checked; });
      } else if (target.hasAttribute("data-red-packet-month-clear")) {
        Array.prototype.forEach.call(document.querySelectorAll('input[name="redPacketMonthDay"]'), function (input) { input.checked = false; });
      } else if (target.id === "redPacketAddTimeRange") {
        var nextDefaults = getNextRedPacketTimeDefaults();
        if (!nextDefaults) {
          window.alert("\u5f53\u524d\u65f6\u95f4\u5df2\u63a5\u8fd1\u5f53\u65e5\u7ed3\u675f，\u8bf7\u5148\u8c03\u6574\u4e0a\u4e00\u6bb5\u65f6\u95f4\u3002");
          return;
        }
        timeRows.appendChild(createRedPacketTimeRow(nextDefaults.start, nextDefaults.end));
        syncRedPacketTimeRows();
      } else if (target.id === "redPacketAddTier") {
        tierRows.appendChild(createRedPacketTierRow());
        syncRedPacketTierIndexes();
        syncRedPacketConditionMode();
      } else if (target.hasAttribute("data-red-packet-remove-time")) {
        row = target.closest(".red-packet-time-row");
        if (row) { row.remove(); syncRedPacketTimeRows(); }
      } else if (target.hasAttribute("data-red-packet-remove-tier")) {
        row = target.closest("tr");
        if (row) { row.remove(); syncRedPacketTierIndexes(); }
      }
    });
    root.addEventListener("change", function (event) {
      if (event.target && event.target.name === "redPacketConditionMode") { syncRedPacketConditionMode(); }
      if (event.target && event.target.id === "redPacketEnabled") { syncRedPacketEnabledLabel(); }
    });
    syncRedPacketTimeRows();
    syncRedPacketTierIndexes();
    syncRedPacketConditionMode();
    syncRedPacketEnabledLabel();
    [document.getElementById("u4"), document.getElementById("u5"), document.getElementById("u1")].forEach(function (button, index) {
      if (!button) { return; }
      button.addEventListener("click", function (event) {
        if (!document.body.classList.contains("red-packet-template-active")) { return; }
        event.preventDefault();
        event.stopImmediatePropagation();
        if (index === 0) { saveRedPacketActivity(); } else { window.location.href = "\u4f18\u60e0\u6d3b\u52a8\u5217\u8868.html"; }
      }, true);
    });
  }

  function getMonthlyCheckinRecords() {
    try {
      return JSON.parse(window.localStorage.getItem(MONTHLY_CHECKIN_STORAGE_KEY) || "[]");
    } catch (error) {
      return [];
    }
  }

  function setMonthlyCheckinRecords(records) {
    try {
      window.localStorage.setItem(MONTHLY_CHECKIN_STORAGE_KEY, JSON.stringify(records));
      return true;
    } catch (error) {
      return false;
    }
  }

  function sanitizeMonthlyCheckinHtml(html) {
    var template = document.createElement("template");
    var allowedTags = { P: true, BR: true, STRONG: true, B: true, EM: true, I: true, U: true, UL: true, OL: true, LI: true, A: true, H2: true, H3: true, BLOCKQUOTE: true };
    template.innerHTML = html || "";
    function clean(parent) {
      Array.prototype.slice.call(parent.childNodes).forEach(function (node) {
        var tag;
        var href;
        if (node.nodeType !== 1) {
          if (node.nodeType !== 3) { node.remove(); }
          return;
        }
        tag = node.tagName;
        if (!allowedTags[tag]) {
          if (/^(SCRIPT|STYLE|IFRAME|OBJECT|SVG|MATH)$/.test(tag)) {
            node.remove();
          } else {
            clean(node);
            while (node.firstChild) { parent.insertBefore(node.firstChild, node); }
            node.remove();
          }
          return;
        }
        href = tag === "A" ? node.getAttribute("href") : null;
        Array.prototype.slice.call(node.attributes).forEach(function (attribute) {
          if (tag !== "A" || attribute.name !== "href") { node.removeAttribute(attribute.name); }
        });
        if (tag === "A") {
          if (href && /^https?:\/\//i.test(href)) {
            node.setAttribute("href", href);
            node.setAttribute("target", "_blank");
            node.setAttribute("rel", "noopener noreferrer");
          } else {
            node.removeAttribute("href");
          }
        }
        clean(node);
      });
    }
    clean(template.content);
    return template.innerHTML;
  }

  function collectMonthlyCheckinRecord() {
    return {
      id: new URLSearchParams(window.location.search).get("monthlyCheckinId") || "monthly-checkin-" + Date.now(),
      name: document.getElementById("monthCheckinName").value.trim(),
      title: document.getElementById("monthCheckinTitle").value.trim(),
      rewardTarget: getCheckedValue("activityRewardTarget7", "\u4f59\u989d"),
      startTime: document.getElementById("monthCheckinStartTime").value,
      endTime: document.getElementById("monthCheckinLongTerm").checked ? "" : document.getElementById("monthCheckinEndTime").value,
      endTimeFallback: document.getElementById("monthCheckinEndTime").dataset.longTermFallback || "",
      longTerm: document.getElementById("monthCheckinLongTerm").checked,
      sort: document.getElementById("monthCheckinSort").value || "0",
      enabled: document.getElementById("monthCheckinEnabled").checked,
      sameIpOnce: document.getElementById("monthCheckinSameIpOnce").checked,
      sameWithdrawalAccountOnce: document.getElementById("monthCheckinWithdrawalAccountOnce").checked,
      resetTime: document.getElementById("monthCheckinResetTime").value,
      dailyRewards: Array.prototype.map.call(document.querySelectorAll("#monthCheckinDailyRows tr"), function (row) {
        return {
          day: Number(row.getAttribute("data-day")),
          reward: row.querySelector(".month-checkin-daily-reward").value
        };
      }),
      wagerMultiple: document.getElementById("monthCheckinWagerMultiple").value,
      chestDeposit: document.getElementById("monthCheckinChestDeposit").value,
      milestones: Array.prototype.map.call(document.querySelectorAll("#monthCheckinMilestoneRows tr"), function (row) {
        return {
          count: row.querySelector(".month-checkin-milestone-count").value,
          reward: row.querySelector(".month-checkin-milestone-reward").value
        };
      }),
      retryTiers: Array.prototype.map.call(document.querySelectorAll("#monthCheckinRetryRows tr"), function (row) {
        return { deposit: row.querySelector(".month-checkin-retry-deposit").value, retries: row.querySelector(".month-checkin-retry-count").value };
      }),
      doubleDeposit: document.getElementById("monthCheckinDoubleDeposit").value,
      doubleMultiplier: document.getElementById("monthCheckinDoubleMultiplier").value,
      bannerImage: document.getElementById("monthCheckinBannerPreview").getAttribute("src") || "",
      detailImage: document.getElementById("monthCheckinDetailPreview").getAttribute("src") || "",
      descriptionHtml: sanitizeMonthlyCheckinHtml(document.getElementById("monthCheckinDescription").innerHTML)
    };
  }

  function isStrictlyIncreasing(values) {
    return values.every(function (value, index) { return index === 0 || value > values[index - 1]; });
  }

  function validateMonthlyCheckinRecord(record) {
    var start = new Date(record.startTime);
    var end = record.longTerm ? null : new Date(record.endTime);
    var milestoneCounts = record.milestones.map(function (tier) { return Number(tier.count); });
    var retryDeposits = record.retryTiers.map(function (tier) { return Number(tier.deposit); });
    if (record.dailyRewards.length !== 31 || !record.milestones.length || !record.retryTiers.length) {
      return "\u8bf7\u4fdd\u7559Day 1\u81f3Day 31\u5956\u52b1\uff0c\u5e76\u81f3\u5c11\u914d\u7f6e\u4e00\u4e2a\u5b9d\u7bb1\u548c\u8865\u7b7e\u6863\u4f4d\u3002";
    }
    if (isNaN(start.getTime()) || (!record.longTerm && (isNaN(end.getTime()) || start >= end))) {
      return "\u6d3b\u52a8\u7ed3\u675f\u65f6\u95f4\u5fc5\u987b\u665a\u4e8e\u5f00\u59cb\u65f6\u95f4\u3002";
    }
    if (!isStrictlyIncreasing(milestoneCounts) || !isStrictlyIncreasing(retryDeposits)) {
      return "\u5b9d\u7bb1\u7d2f\u8ba1\u6b21\u6570\u548c\u8865\u7b7e\u5145\u503c\u6863\u4f4d\u9700\u4ece\u5c0f\u5230\u5927\u6392\u5217\uff0c\u4e14\u4e0d\u80fd\u91cd\u590d\u3002";
    }
    return "";
  }

  function saveMonthlyCheckinActivity() {
    var form = document.getElementById("monthlyCheckinForm");
    var record;
    var records;
    var index;
    var errorMessage;
    if (!form || !form.checkValidity()) {
      if (form) { form.reportValidity(); }
      return;
    }
    record = collectMonthlyCheckinRecord();
    errorMessage = validateMonthlyCheckinRecord(record);
    if (errorMessage) {
      window.alert(errorMessage);
      return;
    }
    records = getMonthlyCheckinRecords();
    index = records.findIndex(function (item) { return item.id === record.id; });
    if (index === -1) { records.unshift(record); } else { records[index] = record; }
    if (!setMonthlyCheckinRecords(records)) {
      window.alert("\u4fdd\u5b58\u5931\u8d25\uff0c\u8bf7\u68c0\u67e5\u6d4f\u89c8\u5668\u672c\u5730\u5b58\u50a8\u7a7a\u95f4\u3002");
      return;
    }
    window.location.href = "\u4f18\u60e0\u6d3b\u52a8\u5217\u8868.html?monthlyCheckinSaved=1";
  }

  function createMonthlyCheckinRow(type, record) {
    var row = document.createElement("tr");
    record = record || {};
    if (type === "milestone") {
      row.innerHTML = '<td><input class="month-checkin-milestone-count" type="number" min="1" step="1" value="' + escapeHtml(record.count || "1") + '" required aria-label="\u7d2f\u8ba1\u9886\u53d6\u6b21\u6570"></td><td><input class="month-checkin-milestone-reward" type="number" min="0" step="0.01" value="' + escapeHtml(record.reward || "0") + '" required aria-label="\u5b9d\u7bb1\u5956\u52b1"></td><td><button type="button" data-month-checkin-remove-row>\u5220\u9664</button></td>';
    } else {
      row.innerHTML = '<td><input class="month-checkin-retry-deposit" type="number" min="1" step="1" value="' + escapeHtml(record.deposit || "1") + '" required aria-label="\u5f53\u6708\u7d2f\u8ba1\u5145\u503c\u8fbe\u5230"></td><td><input class="month-checkin-retry-count" type="number" min="1" step="1" value="' + escapeHtml(record.retries || "1") + '" required aria-label="\u8865\u7b7e\u6b21\u6570"></td><td><button type="button" data-month-checkin-remove-row>\u5220\u9664</button></td>';
    }
    return row;
  }

  function loadMonthlyCheckinRecord() {
    var id = new URLSearchParams(window.location.search).get("monthlyCheckinId");
    var record = id ? getMonthlyCheckinRecords().find(function (item) { return item.id === id; }) : null;
    var milestoneRows = document.getElementById("monthCheckinMilestoneRows");
    var retryRows = document.getElementById("monthCheckinRetryRows");
    var endTimeInput = document.getElementById("monthCheckinEndTime");
    var legacyWagerMultiple;
    if (!record) { return; }
    document.getElementById("monthCheckinName").value = record.name || "";
    document.getElementById("monthCheckinTitle").value = record.title || "";
    Array.prototype.forEach.call(document.querySelectorAll('input[name="activityRewardTarget7"]'), function (input) {
      input.checked = input.value === (record.rewardTarget === "\u5b58\u94b1\u7f50" ? "\u5b58\u94b1\u7f50" : "\u4f59\u989d");
    });
    document.getElementById("monthCheckinStartTime").value = record.startTime || "";
    endTimeInput.dataset.longTermFallback = record.endTimeFallback || record.endTime || endTimeInput.dataset.longTermFallback || "";
    endTimeInput.value = record.longTerm ? "" : (record.endTime || endTimeInput.dataset.longTermFallback);
    document.getElementById("monthCheckinLongTerm").checked = record.longTerm === true;
    endTimeInput.disabled = record.longTerm === true;
    document.getElementById("monthCheckinSort").value = record.sort || "0";
    document.getElementById("monthCheckinEnabled").checked = record.enabled !== false;
    document.getElementById("monthCheckinEnabled").closest("label").querySelector("b").textContent = record.enabled === false ? "\u5173\u95ed" : "\u5f00\u542f";
    if (typeof record.sameIpOnce === "boolean") {
      document.getElementById("monthCheckinSameIpOnce").checked = record.sameIpOnce;
    } else if (record.ipClaimLimit != null) {
      document.getElementById("monthCheckinSameIpOnce").checked = Number(record.ipClaimLimit) > 0;
    }
    if (typeof record.sameWithdrawalAccountOnce === "boolean") { document.getElementById("monthCheckinWithdrawalAccountOnce").checked = record.sameWithdrawalAccountOnce; }
    document.getElementById("monthCheckinResetTime").value = record.resetTime || "06:00";
    document.getElementById("monthCheckinChestDeposit").value = record.chestDeposit || "0";
    document.getElementById("monthCheckinDoubleDeposit").value = record.doubleDeposit || "100000000";
    document.getElementById("monthCheckinDoubleMultiplier").value = record.doubleMultiplier || "5";
    legacyWagerMultiple = ((record.dailyRewards || []).find(function (item) { return item.wagerMultiple; }) || {}).wagerMultiple || ((record.milestones || []).find(function (item) { return item.wagerMultiple; }) || {}).wagerMultiple;
    document.getElementById("monthCheckinWagerMultiple").value = record.wagerMultiple || legacyWagerMultiple || "1";
    if (record.bannerImage) { showMonthlyCheckinImage("monthCheckinBannerPreview", record.bannerImage); }
    if (record.detailImage) { showMonthlyCheckinImage("monthCheckinDetailPreview", record.detailImage); }
    if (typeof record.descriptionHtml === "string") {
      document.getElementById("monthCheckinDescription").innerHTML = sanitizeMonthlyCheckinHtml(record.descriptionHtml);
    }
    Array.prototype.forEach.call(document.querySelectorAll("#monthCheckinDailyRows tr"), function (row) {
      var day = Number(row.getAttribute("data-day"));
      var saved = (record.dailyRewards || []).find(function (item) { return Number(item.day) === day; });
      if (saved) {
        row.querySelector(".month-checkin-daily-reward").value = saved.reward;
      }
    });
    milestoneRows.innerHTML = "";
    (record.milestones || []).forEach(function (tier) {
      milestoneRows.appendChild(createMonthlyCheckinRow("milestone", {
        count: tier.count,
        reward: tier.reward
      }));
    });
    retryRows.innerHTML = "";
    (record.retryTiers || []).forEach(function (tier) { retryRows.appendChild(createMonthlyCheckinRow("retry", tier)); });
  }

  function showMonthlyCheckinImage(previewId, source) {
    var preview = document.getElementById(previewId);
    var removeButton = document.querySelector('[data-month-checkin-remove-image="' + previewId + '"]');
    if (!preview) { return; }
    preview.setAttribute("src", source);
    preview.hidden = !source;
    if (removeButton) { removeButton.hidden = !source; }
  }

  function bindMonthlyCheckinActivity() {
    var root = document.getElementById("u6_state7");
    var milestoneRows = document.getElementById("monthCheckinMilestoneRows");
    var retryRows = document.getElementById("monthCheckinRetryRows");
    var enabled = document.getElementById("monthCheckinEnabled");
    var longTerm = document.getElementById("monthCheckinLongTerm");
    var endTime = document.getElementById("monthCheckinEndTime");
    var description = document.getElementById("monthCheckinDescription");
    if (!root || !milestoneRows || !retryRows) { return; }
    endTime.dataset.longTermFallback = endTime.value;
    loadMonthlyCheckinRecord();
    endTime.required = !longTerm.checked;
    longTerm.addEventListener("change", function () {
      if (longTerm.checked) {
        if (endTime.value) { endTime.dataset.longTermFallback = endTime.value; }
        endTime.value = "";
        endTime.disabled = true;
        endTime.required = false;
      } else {
        endTime.disabled = false;
        endTime.required = true;
        endTime.value = endTime.dataset.longTermFallback || "";
      }
    });
    enabled.addEventListener("change", function () {
      var textNode = enabled.closest("label").querySelector("b");
      if (textNode) {
        textNode.textContent = enabled.checked ? "\u5f00\u542f" : "\u5173\u95ed";
      }
    });
    Array.prototype.forEach.call(root.querySelectorAll(".month-checkin-image-file"), function (input) {
      input.addEventListener("change", function () {
        var file = input.files && input.files[0];
        var maxSize = input.id === "monthCheckinBannerFile" ? 512000 : 1048576;
        var previewId = input.id === "monthCheckinBannerFile" ? "monthCheckinBannerPreview" : "monthCheckinDetailPreview";
        var reader;
        if (!file) { return; }
        if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > maxSize) {
          window.alert(file.size > maxSize ? "\u56fe\u7247\u8d85\u8fc7\u5141\u8bb8\u5927\u5c0f\u3002" : "\u8bf7\u9009\u62e9 JPG\u3001PNG \u6216 WebP \u56fe\u7247\u3002");
          input.value = "";
          return;
        }
        reader = new FileReader();
        reader.onload = function () { showMonthlyCheckinImage(previewId, reader.result); };
        reader.onerror = function () { window.alert("\u56fe\u7247\u8bfb\u53d6\u5931\u8d25\uff0c\u8bf7\u91cd\u8bd5\u3002"); };
        reader.readAsDataURL(file);
      });
    });
    Array.prototype.forEach.call(root.querySelectorAll("[data-month-checkin-command]"), function (button) {
      button.addEventListener("mousedown", function (event) { event.preventDefault(); });
      button.addEventListener("click", function () {
        var command = button.getAttribute("data-month-checkin-command");
        var url;
        description.focus();
        if (command === "createLink") {
          url = window.prompt("\u8bf7\u8f93\u5165\u94fe\u63a5\u5730\u5740");
          if (!url || !/^https?:\/\//i.test(url)) { return; }
        }
        document.execCommand(command, false, url || null);
      });
    });
    root.addEventListener("click", function (event) {
      var target = event.target.closest("button");
      var row;
      if (!target) { return; }
      if (target.hasAttribute("data-month-checkin-upload-file")) {
        document.getElementById(target.getAttribute("data-month-checkin-upload-file")).click();
      } else if (target.hasAttribute("data-month-checkin-remove-image")) {
        showMonthlyCheckinImage(target.getAttribute("data-month-checkin-remove-image"), "");
        document.getElementById(target.getAttribute("data-month-checkin-remove-image").replace("Preview", "File")).value = "";
      } else if (target.id === "monthCheckinAddMilestone") {
        milestoneRows.appendChild(createMonthlyCheckinRow("milestone"));
      } else if (target.id === "monthCheckinAddRetryTier") {
        retryRows.appendChild(createMonthlyCheckinRow("retry"));
      } else if (target.hasAttribute("data-month-checkin-remove-row")) {
        row = target.closest("tr");
        if (row && row.parentNode.querySelectorAll("tr").length > 1) { row.remove(); }
      }
    });
    [document.getElementById("u4"), document.getElementById("u5"), document.getElementById("u1")].forEach(function (button, index) {
      if (!button) { return; }
      button.addEventListener("click", function (event) {
        if (!document.body.classList.contains("month-checkin-template-active")) { return; }
        event.preventDefault();
        event.stopImmediatePropagation();
        if (index === 0) { saveMonthlyCheckinActivity(); } else { window.location.href = "\u4f18\u60e0\u6d3b\u52a8\u5217\u8868.html"; }
      }, true);
    });
  }

  ready(function () {
    var select = document.getElementById("u3012_input");

    setText("u3011", "\u6d3b\u52a8\u6a21\u677f");
    ensureRewardTargetFields();
    Array.prototype.forEach.call(document.querySelectorAll(".custom-relief-table"), bindReliefRewardTable);
    bindActivityOgSelection();
    bindCustomActivityJump();
    bindChallengeActivity();
    bindRedPacketActivity();
    bindMonthlyCheckinActivity();
    bindRankActivity();

    if (select) {
      select.setAttribute("aria-label", "\u6d3b\u52a8\u6a21\u677f");
      if (!select.value) {
        select.value = "\u5206\u4eab\u6d3b\u52a8";
      }
      if (new URLSearchParams(window.location.search).get("template") === "\u6253\u7801\u8d60\u91d1") {
        select.value = "\u6253\u7801\u8d60\u91d1";
      }
      if (new URLSearchParams(window.location.search).has("firstRechargeId")) {
        select.value = "\u9996\u5145\u5956\u52b1";
      }
      if (new URLSearchParams(window.location.search).has("newUserGiftId") || new URLSearchParams(window.location.search).get("template") === "\u65b0\u5ba2\u793c\u5305") {
        select.value = "\u65b0\u5ba2\u793c\u5305";
      }
      if (new URLSearchParams(window.location.search).has("challengeId")) {
        select.value = "\u8fde\u7eed\u6311\u6218";
      }
      if (new URLSearchParams(window.location.search).has("redPacketId")) {
        select.value = "\u7ea2\u5305\u96e8";
      }
      if (new URLSearchParams(window.location.search).has("monthlyCheckinId")) {
        select.value = "\u6708\u7b7e\u5230\u6d3b\u52a8";
      }
      if (new URLSearchParams(window.location.search).has("rechargeGiftId")) {
        select.value = "\u5145\u503c\u9001\u91d1";
      }
      if (new URLSearchParams(window.location.search).has("weeklyCardId")) {
        select.value = "\u5468\u5361";
      }
      if (new URLSearchParams(window.location.search).has("luckyWheelId")) {
        select.value = "\u5e78\u8fd0\u8f6c\u76d8";
      }
      if (new URLSearchParams(window.location.search).has("rewardWheelId")) {
        select.value = "\u5956\u52b1\u8f6c\u76d8";
      }
      if (new URLSearchParams(window.location.search).has("flashRebateId")) {
        select.value = "\u6253\u7801\u8d60\u91d1";
      }
      if (new URLSearchParams(window.location.search).has("specialPackId") || new URLSearchParams(window.location.search).get("template") === "\u7279\u60e0\u793c\u5305") {
        select.value = "\u7279\u60e0\u793c\u5305";
      }
      if (new URLSearchParams(window.location.search).has("bargainId") || new URLSearchParams(window.location.search).get("template") === "\u780d\u4e00\u5200") {
        select.value = "\u780d\u4e00\u5200";
      }
      bindTemplateSelect(select);
    }
  });
})();
