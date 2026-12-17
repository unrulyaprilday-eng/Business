(function () {
  "use strict";

  var eventOptions = [
    { value: "register", label: "注册事件" },
    { value: "login", label: "登录事件" },
    { value: "bet", label: "投注事件" },
    { value: "deposit", label: "充值事件" },
    { value: "withdraw", label: "提现事件" },
    { value: "campaign", label: "活动事件" },
    { value: "ledger", label: "账变事件" },
    { value: "vip", label: "VIP事件" }
  ];
  var enumOptions = {
    "会员类型": ["会员", "代理"],
    "注册应用类型": ["h5", "pwa", "官方app", "马甲包", "原生apk", "原生apk（IOS）"],
    "注册操作系统类型": ["未知", "PC", "Android", "IOS"],
    "注册类型": ["手机号注册", "第三方注册", "账号注册", "邮箱注册", "体验金注册", "测试账号", "受限测试账号", "高级测试账号", "google包审核人员"],
    "注册方式": [{ value: "web", label: "网页" }, { value: "app", label: "APP" }, { value: "third_party", label: "第三方" }],
    "注册设备": [{ value: "desktop", label: "电脑" }, { value: "mobile", label: "手机" }, { value: "tablet", label: "平板" }],
    "最近登录设备": [{ value: "desktop", label: "电脑" }, { value: "mobile", label: "手机" }, { value: "tablet", label: "平板" }],
    "游戏类型": [{ value: "slot", label: "老虎机" }, { value: "live", label: "真人" }, { value: "sport", label: "体育" }, { value: "fish", label: "捕鱼" }],
    "充值渠道": [{ value: "online", label: "线上" }, { value: "offline", label: "线下" }, { value: "third_party", label: "第三方" }],
    "最近提现状态": [{ value: "success", label: "成功" }, { value: "pending", label: "处理中" }, { value: "failed", label: "失败" }],
    "活动参与状态": [{ value: "participating", label: "参与中" }, { value: "completed", label: "已完成" }, { value: "expired", label: "已过期" }],
    "账变类型": [{ value: "deposit", label: "充值" }, { value: "withdraw", label: "提现" }, { value: "bet", label: "投注" }, { value: "reward", label: "奖励" }],
    "变动方向": [{ value: "in", label: "增加" }, { value: "out", label: "减少" }]
  };
  var fieldRows = [
    ["register", "总代", "number", ""],
    ["register", "渠道编码", "text", "", "", "channel_code", ["渠道", "channel_code"]],
    ["register", "用户ID", "number", "", "identifier"],
    ["register", "会员类型", "enum", ""],
    ["register", "注册应用类型", "enum", ""],
    ["register", "注册操作系统类型", "enum", ""],
    ["register", "注册类型", "enum", ""],
    ["register", "注册IP", "text", ""],
    ["register", "注册国家", "text", ""],
    ["register", "注册地区", "text", ""],
    ["register", "注册域名", "text", ""],
    ["register", "注册设备ID", "text", ""],
    ["register", "注册设备型号", "text", ""],
    ["register", "用户昵称", "text", ""],
    ["register", "是否KYC认证", "boolean", ""],
    ["register", "注册时间", "datetime", "", "", "register_time"],
    ["register", "距注册天数", "number", "", "", "days_since_register"],
    ["register", "注册方式", "enum", "", "", "register_method"],
    ["register", "注册设备", "enum", "", "", "device_type"],
    ["register", "邀请码", "text", "", "", "invite_code"],
    ["login", "最后登录地区", "text", ""],
    ["login", "最近登录时间", "datetime", "", "", "last_login_time", ["最后登录时间"]],
    ["login", "连续登录天数", "number", "n_days"],
    ["login", "登录次数", "number", "n_days", "", "login_count"],
    ["login", "最近登录IP", "text", "", "", "last_login_ip", ["最后登录IP"]],
    ["login", "登录设备数", "number", "n_days", "", "device_count"],
    ["login", "最近登录设备", "enum", "", "", "device_type"],
    ["bet", "亏损金额", "number", "n_days"],
    ["bet", "单笔平均投注金额", "number", "n_days"],
    ["bet", "单笔最高投注", "number", "n_days", "", "max_single_bet", ["单笔最大投注金额"]],
    ["bet", "单笔投注金额众数", "number", "n_days"],
    ["bet", "完成打码量", "number", "n_days", "", "wager_completed", ["已完成打码量"], "统计范围内实际计入打码要求的有效投注金额，不等同于全部投注金额。"],
    ["bet", "打码完成率", "number", "n_days", "", "wager_completion_rate", ["完成流水率"], "完成打码量 ÷ 需求打码量 × 100%；需求打码量为 0 时按后端约定处理。"],
    ["bet", "投注天数", "number", "n_days"],
    ["bet", "投注次数", "number", "n_days", "", "bet_count"],
    ["bet", "投注金额", "number", "n_days", "", "bet_amount"],
    ["bet", "盈利金额", "number", "n_days"],
    ["bet", "连续亏损天数", "number", "n_days"],
    ["bet", "连续盈利天数", "number", "n_days"],
    ["bet", "最后投注时间", "datetime", ""],
    ["bet", "有效投注", "number", "n_days", "", "valid_bet"],
    ["bet", "游戏类型", "enum", "n_days", "", "game_type"],
    ["bet", "游戏名称", "text", "n_days", "", "game_name"],
    ["deposit", "充值适用打码倍数", "number", "n_days", "", "deposit_wager_multiple", ["充值打码倍数", "打码倍数"], "充值或充值奖励产生的打码规则倍数；标签读取账变/打码任务中的配置，不从投注金额倒推。"],
    ["deposit", "充值次数", "number", "n_days", "", "deposit_count"],
    ["deposit", "充值金额", "number", "n_days", "", "deposit_amount"],
    ["deposit", "单笔最大充值金额", "number", "n_days", "", "max_single_deposit"],
    ["deposit", "最近充值时间", "datetime", "", "", "latest_deposit_time", ["最后充值时间"]],
    ["deposit", "首次充值时间", "datetime", "", "", "first_deposit_time"],
    ["deposit", "充值渠道", "enum", "n_days", "", "deposit_channel"],
    ["withdraw", "发起提现次数", "number", "n_days"],
    ["withdraw", "提现成功率", "number", "n_days", "", "withdraw_success_rate"],
    ["withdraw", "提现次数", "number", "n_days", "", "withdraw_count"],
    ["withdraw", "提现金额", "number", "n_days", "", "withdraw_amount"],
    ["withdraw", "最近提现时间", "datetime", "", "", "latest_withdraw_time", ["最后提现时间"]],
    ["withdraw", "最近提现状态", "enum", "", "", "withdraw_status"],
    ["campaign", "奖励领取金额", "number", "n_days", "", "reward_amount"],
    ["campaign", "活动参与次数", "number", "n_days", "", "participation_count"],
    ["campaign", "最近参与时间", "datetime", "", "", "latest_participation_time", ["最后参与活动时间"]],
    ["campaign", "活动名称", "text", "n_days", "", "campaign_name"],
    ["campaign", "活动参与状态", "enum", "n_days", "", "campaign_status"],
    ["ledger", "亏损金额", "number", "n_days"],
    ["ledger", "盈利金额", "number", "n_days"],
    ["ledger", "连续亏损天数", "number", "n_days"],
    ["ledger", "连续盈利天数", "number", "n_days"],
    ["ledger", "需求打码量", "number", "n_days"],
    ["ledger", "当前适用打码倍数", "number", "", "", "current_wager_multiple", ["适用打码倍数", "打码倍数"], "当前仍未完成的打码任务所对应的配置倍数；不是投注金额与余额的计算结果。"],
    ["ledger", "当前本金余额", "number", "", "", "principal_balance", ["本金余额"], "会员当前本金账户余额；不含统计范围，是否包含冻结或奖金余额需由账户口径定义。"],
    ["ledger", "账变次数", "number", "n_days", "", "ledger_count"],
    ["ledger", "变动金额", "number", "n_days", "", "ledger_amount"],
    ["ledger", "最近账变时间", "datetime", "", "", "latest_ledger_time"],
    ["ledger", "账变类型", "enum", "n_days", "", "ledger_type"],
    ["ledger", "变动方向", "enum", "n_days", "", "ledger_direction"],
    ["vip", "VIP积分", "number", ""],
    ["vip", "VIP等级", "number", "", "", "vip_level"],
    ["vip", "VIP经验值", "number", "", "", "vip_experience"],
    ["vip", "VIP升级次数", "number", "n_days", "", "vip_upgrade_count"],
    ["vip", "最近升级时间", "datetime", "", "", "vip_upgrade_time"]
  ];
  var typeLabels = { number: "数值", text: "文本", enum: "枚举", boolean: "是或否", datetime: "时间" };
  var operatorOptions = {
    number: [
      { value: ">", label: ">" }, { value: ">=", label: ">=" }, { value: "=", label: "=" },
      { value: "<=", label: "<=" }, { value: "<", label: "<" }
    ],
    identifier: [{ value: "=", label: "=" }, { value: "!=", label: "!=" }],
    text: [{ value: "=", label: "=" }, { value: "!=", label: "!=" }, { value: "contains", label: "包含" }, { value: "not_contains", label: "不包含" }],
    enum: [{ value: "=", label: "=" }, { value: "!=", label: "!=" }],
    boolean: [{ value: "=", label: "=" }],
    datetime: [
      { value: ">", label: "晚于" }, { value: ">=", label: "晚于或等于" }, { value: "=", label: "=" },
      { value: "<=", label: "早于或等于" }, { value: "<", label: "早于" }, { value: "between", label: "介于" }
    ]
  };
  var fieldCatalog = fieldRows.map(function (row) {
    return {
      eventType: row[0],
      eventField: row[5] || row[1],
      value: row[5] || row[1],
      label: row[1],
      type: row[2],
      range: row[3],
      operatorGroup: row[4] || "",
      code: row[5] || "",
      aliases: [row[1]].concat(row[6] || []),
      choices: enumOptions[row[1]] || [],
      help: row[7] || ""
    };
  });
  var legacyFieldNames = {
    register_time: "注册时间", days_since_register: "距注册天数", channel_code: "渠道编码",
    register_method: "注册方式", device_type: "设备类型", invite_code: "邀请码",
    login_count: "登录次数", last_login_time: "最近登录时间", last_login_ip: "最近登录IP", device_count: "登录设备数",
    bet_count: "投注次数", bet_amount: "投注金额", valid_bet: "有效投注", wager_completed: "完成打码量", wager_completion_rate: "打码完成率", max_single_bet: "单笔最高投注", game_type: "游戏类型", game_name: "游戏名称",
    deposit_count: "充值次数", deposit_amount: "充值金额", deposit_wager_multiple: "充值适用打码倍数", max_single_deposit: "单笔最高充值",
    first_deposit_time: "首次充值时间", latest_deposit_time: "最近充值时间", deposit_channel: "充值渠道",
    withdraw_count: "提现次数", withdraw_amount: "提现金额", withdraw_success_rate: "提现成功率",
    latest_withdraw_time: "最近提现时间", withdraw_status: "最近提现状态",
    participation_count: "参与次数", reward_amount: "领取奖励金额", campaign_name: "活动名称",
    latest_participation_time: "最近参与时间", campaign_status: "活动参与状态",
    ledger_count: "账变次数", ledger_amount: "变动金额", ledger_type: "账变类型",
    latest_ledger_time: "最近账变时间", current_wager_multiple: "当前适用打码倍数", principal_balance: "当前本金余额", wager_required: "需求打码量", ledger_direction: "变动方向",
    vip_level: "VIP等级", vip_experience: "VIP经验值", vip_upgrade_count: "VIP升级次数", vip_upgrade_time: "最近升级时间"
  };
  var eventNameById = {};
  eventOptions.forEach(function (event) { eventNameById[event.value] = event.label; });

  function init() {
    var root = document.querySelector(".user-tag-page");
    var store = window.MemberTagStore;
    if (!root || !store) return;

    var tagType = "automatic";
    var groupType = "rule";
    var editingTagId = "";
    var editingGroupId = "";
    var pendingAction = null;
    var groupDraftTagIds = [];
    var returnToGroupAfterTag = false;
    var mapEvent = "";
    var mapVisit = null;

    var tagModal = root.querySelector('[data-modal="tag"]');
    var groupModal = root.querySelector('[data-modal="group"]');
    var detailModal = root.querySelector('[data-modal="detail"]');
    var deleteModal = root.querySelector('[data-modal="delete"]');
    var mapModal = root.querySelector('[data-modal="mapping"]');
    var mapPanel = root.querySelector('[data-view-panel="mapping"]');
    var mapContent = root.querySelector("[data-map-content]");
    var mapForm = root.querySelector("[data-map-filter-form]");
    var tagForm = root.querySelector("[data-tag-form]");
    var groupForm = root.querySelector("[data-group-form]");
    var tagExitMode = root.querySelector("[data-tag-exit-mode]");
    var immediateExitOption = tagExitMode && tagExitMode.querySelector('[value="immediate"]');
    var tagExitHours = root.querySelector("[data-tag-exit-hours]");
    var tagExitHoursRow = root.querySelector("[data-rule-tag-exit-hours]");
    var ruleGroupsNode = root.querySelector("[data-rule-groups]");
    var ruleGroupTemplate = ruleGroupsNode && ruleGroupsNode.querySelector("[data-rule-group]");
    var conditionTemplate = ruleGroupTemplate && ruleGroupTemplate.querySelector("[data-rule-condition]");
    var feedback = root.querySelector("[data-feedback]");
    if (!tagForm || !groupForm || !conditionTemplate || !feedback || !mapModal || !mapPanel || !mapContent || !mapForm) return;
    if (!tagExitMode || !immediateExitOption || !tagExitHours || !tagExitHoursRow) return;
    var mapSearch = mapForm.querySelector("[data-map-name]");
    var mapType = mapForm.querySelector("[data-map-type]");
    var mapDialogContent = mapModal.querySelector("[data-map-dialog-content]");
    var mapReturn = mapModal.querySelector("[data-map-return]");
    var mapBackground = root.querySelectorAll(".tag-titlebar, .tag-workspace");
    if (!mapSearch || !mapType || !mapDialogContent || !mapReturn) return;
    var refreshRequested = false;

    function refreshAxureHeight() {
      if (refreshRequested) return;
      refreshRequested = true;
      window.setTimeout(function () {
        refreshRequested = false;
        try {
          var player = window.parent !== window && window.parent.$axure && window.parent.$axure.player;
          if (player) {
            player.resizeContent(true);
            player.refreshViewPort();
          }
        } catch (error) {
          // The direct file preview can be outside the Axure player.
        }
      }, 0);
    }

    function showFeedback(message, isError) {
      feedback.textContent = message;
      feedback.classList.toggle("is-error", !!isError);
      feedback.hidden = false;
      window.clearTimeout(showFeedback.timer);
      showFeedback.timer = window.setTimeout(function () { feedback.hidden = true; }, 3000);
    }

    function showFormError(selector, message) {
      var node = root.querySelector(selector);
      if (!node) return;
      node.textContent = message;
      node.hidden = !message;
    }

    function hideModal(modal) {
      if (!modal) return;
      modal.hidden = true;
      if (modal.returnFocus && modal.returnFocus.isConnected) modal.returnFocus.focus();
    }

    function showModal(modal) {
      if (!modal) return;
      modal.returnFocus = document.activeElement;
      modal.hidden = false;
      modal.querySelector("[data-close-modal]").focus();
    }

    function makeOption(value, label) {
      var option = document.createElement("option");
      option.value = value;
      option.textContent = label;
      return option;
    }

    function fillSelect(select, rows, placeholder, selectedValue) {
      if (!select) return;
      select.textContent = "";
      if (placeholder) select.appendChild(makeOption("", placeholder));
      rows.forEach(function (row) {
        select.appendChild(makeOption(row.value, row.label));
      });
      if (selectedValue != null && rows.some(function (row) { return row.value === selectedValue; })) select.value = selectedValue;
    }

    function getField(eventType, fieldName) {
      return fieldCatalog.find(function (field) {
        return field.eventType === eventType && (field.eventField === fieldName || field.value === fieldName || field.code === fieldName || field.aliases.indexOf(fieldName) !== -1);
      }) || null;
    }

    function choiceValue(choice) {
      return choice && typeof choice === "object" ? choice.value : choice;
    }

    function choiceLabel(choice) {
      return choice && typeof choice === "object" ? choice.label : choice;
    }

    function getFieldOperators(field) {
      return field ? operatorOptions[field.operatorGroup || field.type] || [] : [];
    }

    function scopeLabel(scope) {
      if (scope === "long_term") return "长期";
      if (scope === "real_time") return "实时";
      if (scope === "n_days") return "近 N 天";
      return "—";
    }

    function eventLabel(id) {
      return eventNameById[id] || id || "—";
    }

    function typeLabel(type) {
      return typeLabels[type] || type || "—";
    }

    function addCell(row, value, className) {
      var cell = document.createElement("td");
      if (className) cell.className = className;
      if (value && value.nodeType) cell.appendChild(value);
      else cell.textContent = value == null || value === "" ? "—" : String(value);
      row.appendChild(cell);
      return cell;
    }

    function actionButton(label, action, className) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = className || "text-action";
      button.textContent = label;
      button.setAttribute("data-action", action);
      return button;
    }

    function statusBadge(enabled) {
      var badge = document.createElement("span");
      badge.className = "tag-status-badge " + (enabled ? "is-enabled" : "is-disabled");
      badge.textContent = enabled ? "启用" : "停用";
      return badge;
    }

    function allGroups(type) {
      return store.getGroups(type);
    }

    function ruleGroupsForTag(tagId) {
      return allGroups("rule").filter(function (group) { return group.tagIds.indexOf(tagId) !== -1; });
    }

    function groupTags(group) {
      var tags = store.getTags();
      if (group.type === "manual") return tags.filter(function (tag) { return tag.type === "manual" && tag.groupId === group.id; });
      var byId = new Map(tags.filter(function (tag) { return tag.type === "automatic"; }).map(function (tag) { return [tag.id, tag]; }));
      return group.tagIds.map(function (id) { return byId.get(id); }).filter(Boolean);
    }

    function tagGroupNames(tag) {
      if (tag.type === "manual") {
        var manualGroup = allGroups("manual").find(function (group) { return group.id === tag.groupId; });
        return manualGroup ? manualGroup.name : "未分组";
      }
      var names = ruleGroupsForTag(tag.id).map(function (group) { return group.name; });
      return names.length ? names.join("、") : "—";
    }

    function tagEvents(tag) {
      var ids = [];
      (tag.ruleGroups || []).forEach(function (group) {
        (group.conditions || []).forEach(function (condition) {
          if (condition.eventType && ids.indexOf(condition.eventType) === -1) ids.push(condition.eventType);
        });
      });
      return ids;
    }

    function displayStatRange(condition, field) {
      if (field) {
        if (field.range === "n_days") return condition.statDays ? "近 " + condition.statDays + " 天" : "近 N 天";
        return field.range ? scopeLabel(field.range) : "";
      }
      var legacy = { "all": "累计", "24h": "近24小时", "7d": "近7天", "30d": "近30天", "90d": "近90天", "latest": "最近一次" };
      return legacy[condition.statRange] || "";
    }

    function valueText(value) {
      return Array.isArray(value) ? value.join("、") : String(value == null ? "" : value);
    }

    function conditionValueText(field, value) {
      function show(item) {
        if (!field || field.type !== "enum") return item;
        var option = field.choices.find(function (choice) { return choiceValue(choice) === item; });
        return option ? choiceLabel(option) : item;
      }
      return Array.isArray(value) ? value.map(show).join("、") : show(value);
    }

    function conditionSummary(condition) {
      var field = getField(condition.eventType, condition.eventField);
      var operator = getFieldOperators(field).find(function (item) { return item.value === condition.operator; });
      var summary = (condition.negate ? "NOT " : "") + eventLabel(condition.eventType) + " · " + (field ? field.label : legacyFieldLabel(condition.eventField));
      var range = displayStatRange(condition, field);
      if (range) summary += " · " + range;
      var value = conditionValueText(field, condition.value);
      summary += " " + (operator ? operator.label : (condition.operator || "待配置")) + " " + (valueText(value) || "待配置");
      if (condition.valueEnd) summary += " 至 " + condition.valueEnd;
      return summary;
    }

    function legacyFieldLabel(name) {
      return Object.hasOwn(legacyFieldNames, name) ? legacyFieldNames[name] : name || "历史字段";
    }

    function ruleSummary(tag) {
      var groups = tag.ruleGroups || [];
      if (!groups.length) return "待配置条件";
      return groups.map(function (group) {
        var logic = group.logic === "OR" || group.logic === "NOT_OR" ? " OR " : " AND ";
        var contents = (group.conditions || []).map(conditionSummary).join(logic);
        if (group.logic === "NOT_AND" || group.logic === "NOT_OR") return "NOT (" + contents + ")";
        return groups.length > 1 ? "(" + contents + ")" : contents;
      }).join(" OR ");
    }

    function hasLegacyRule(tag) {
      return (tag.ruleGroups || []).some(function (group) {
        return ["AND", "OR", "NOT_AND", "NOT_OR"].indexOf(group.logic) === -1 || (group.conditions || []).some(function (condition) {
          var field = getField(condition.eventType, condition.eventField);
          var expectedRange = field && field.range || "";
          return !field || condition.negate || !getFieldOperators(field).some(function (option) { return option.value === condition.operator; }) ||
            String(condition.statRange || "") !== expectedRange;
        });
      });
    }

    function exitModeForTag(tag) {
      if (!tag) return "long_term";
      if (tag.exitHours) return "hours";
      return tag.exitMode === "long_term" ? "long_term" : "immediate";
    }

    function exitLabel(tag) {
      var mode = exitModeForTag(tag);
      if (mode === "hours") return tag.exitHours + " 小时";
      return mode === "long_term" ? "长期" : "条件不满足时";
    }

    function exitDetailLabel(tag) {
      var mode = exitModeForTag(tag);
      if (mode === "hours") return "打上标签后 " + tag.exitHours + " 小时移除";
      return mode === "long_term" ? "长期保留" : "不再满足规则条件时移除";
    }

    function setView(name) {
      root.querySelectorAll("[data-view-target]").forEach(function (button) {
        var selected = button.getAttribute("data-view-target") === name;
        button.classList.toggle("is-active", selected);
        if (selected) button.setAttribute("aria-current", "page");
        else button.removeAttribute("aria-current");
      });
      root.querySelectorAll("[data-view-panel]").forEach(function (panel) {
        panel.hidden = panel.getAttribute("data-view-panel") !== name;
      });
      refreshAxureHeight();
    }

    function populateTagFilters() {
      var select = root.querySelector("[data-filter-group]");
      var groups = allGroups(tagType === "manual" ? "manual" : "rule");
      fillSelect(select, groups.map(function (group) { return { value: group.id, label: group.name }; }), "全部标签组", select.value);
    }

    function setTagType(type) {
      if (tagType !== type) root.querySelector("[data-tag-filter-form]").reset();
      tagType = type === "manual" ? "manual" : "automatic";
      root.querySelectorAll("[data-tag-type]").forEach(function (button) {
        var selected = button.getAttribute("data-tag-type") === tagType;
        button.classList.toggle("is-active", selected);
        button.setAttribute("aria-pressed", selected ? "true" : "false");
      });
      root.querySelectorAll("[data-rule-filter]").forEach(function (node) { node.hidden = tagType !== "automatic"; });
      root.querySelector("[data-tag-list-title]").textContent = tagType === "manual" ? "手动标签列表" : "规则标签列表";
      root.querySelector("[data-open-tag]").textContent = tagType === "manual" ? "＋ 新增手动标签" : "＋ 新增规则标签";
      populateTagFilters();
      renderTags();
    }

    function renderTags() {
      var form = root.querySelector("[data-tag-filter-form]");
      var nameQuery = (form.querySelector("[data-filter-name]").value || "").trim().toLowerCase();
      var groupId = form.querySelector("[data-filter-group]").value;
      var status = tagType === "automatic" ? form.querySelector("[data-filter-status]").value : "";
      var eventType = tagType === "automatic" ? form.querySelector("[data-filter-event]").value : "";
      showFormError("[data-filter-error]", "");
      var rowsNode = root.querySelector("[data-tag-rows]");
      var headNode = root.querySelector("[data-tag-head]");
      var tagTable = root.querySelector(".tag-rule-table, .tag-manual-table");
      tagTable.classList.toggle("tag-rule-table", tagType === "automatic");
      tagTable.classList.toggle("tag-manual-table", tagType === "manual");
      var tags = store.getTags().filter(function (tag) {
        if (tag.type !== tagType) return false;
        if (nameQuery && tag.name.toLowerCase().indexOf(nameQuery) === -1) return false;
        if (groupId) {
          var belongs = tagType === "manual"
            ? tag.groupId === groupId
            : ruleGroupsForTag(tag.id).some(function (group) { return group.id === groupId; });
          if (!belongs) return false;
        }
        if (status && (tag.enabled ? "enabled" : "disabled") !== status) return false;
        if (eventType && tagEvents(tag).indexOf(eventType) === -1) return false;
        return true;
      });
      var headerRow = document.createElement("tr");
      var headers = tagType === "automatic"
        ? ["标签名称", "所属标签组", "会员数", "判定条件摘要", "状态", "退出时间", "操作"]
        : ["标签名称", "所属标签组", "会员数", "来源", "备注", "最近更新时间", "修改人", "操作"];
      headers.forEach(function (label) {
        var th = document.createElement("th");
        th.textContent = label;
        headerRow.appendChild(th);
      });
      headNode.textContent = "";
      headNode.appendChild(headerRow);
      rowsNode.textContent = "";
      tags.forEach(function (tag) {
        var row = document.createElement("tr");
        var name = document.createElement("span");
        var dot = document.createElement("i");
        dot.className = "tag-color-dot";
        dot.style.backgroundColor = tag.color || "#1683ff";
        name.appendChild(dot);
        name.appendChild(document.createTextNode(tag.name));
        addCell(row, name, "tag-name-cell");
        addCell(row, tagGroupNames(tag));
        var count = store.countAssignments(tag.id);
        var countLink = document.createElement("a");
        countLink.className = "tag-member-count";
        countLink.href = "所有会员.html?tagId=" + encodeURIComponent(tag.id);
        countLink.textContent = String(count);
        countLink.setAttribute("aria-label", "查询“" + tag.name + "”关联的会员，共 " + count + " 位");
        addCell(row, countLink, "tag-count-cell");
        if (tagType === "automatic") {
          var summary = ruleSummary(tag);
          var summaryValue = document.createElement("span");
          summaryValue.className = "tag-summary-value";
          summaryValue.textContent = summary;
          var cell = addCell(row, summaryValue, "tag-summary-cell");
          cell.title = summary;
          if (hasLegacyRule(tag)) {
            var label = document.createElement("small");
            label.className = "tag-legacy-marker";
            label.textContent = "条件待更新";
            cell.appendChild(label);
          }
          addCell(row, statusBadge(tag.enabled));
        }
        if (tagType === "automatic") {
          addCell(row, exitLabel(tag));
        } else {
          addCell(row, tag.source);
          addCell(row, tag.note || "—");
          addCell(row, String(tag.updatedAt || "").slice(0, 16));
          addCell(row, tag.modifiedBy || "—");
        }
        var actions = document.createElement("div");
        actions.className = "tag-row-actions";
        actions.appendChild(actionButton(tagType === "automatic" ? "查看规则" : "详情", "view-tag"));
        actions.lastChild.dataset.id = tag.id;
        actions.appendChild(actionButton("编辑", "edit-tag"));
        actions.lastChild.dataset.id = tag.id;
        if (tagType === "automatic") {
          actions.appendChild(actionButton(tag.enabled ? "停用" : "启用", "toggle-tag"));
          actions.lastChild.dataset.id = tag.id;
        }
        actions.appendChild(actionButton("删除", "delete-tag", "text-action danger-action"));
        actions.lastChild.dataset.id = tag.id;
        addCell(row, actions, "tag-action-cell");
        rowsNode.appendChild(row);
      });
      root.querySelector("[data-tag-empty]").hidden = tags.length > 0;
      root.querySelector("[data-tag-result-count]").textContent = "共 " + tags.length + " 条" + (nameQuery || groupId || status || eventType ? "筛选结果" : "标签");
      refreshAxureHeight();
    }

    function controlKind(field, operator) {
      if (!field || !operator) return "";
      if (field.type === "enum") return "enum";
      if (field.type === "datetime" && operator.indexOf("days_") === 0) return operator === "days_between" ? "day-interval" : "days";
      return field.type + (operator === "between" ? "-interval" : "");
    }

    function createConditionControl(tagName, type, value, choices, multiple) {
      var control = document.createElement(tagName);
      control.setAttribute("data-condition-value", "");
      control.setAttribute("aria-label", "条件值");
      if (tagName === "input" && type) control.type = type;
      if (multiple) {
        control.multiple = true;
        control.size = Math.min(choices.length, 4);
      }
      if (tagName === "select") {
        if (!multiple) control.appendChild(makeOption("", "请选择"));
        choices.forEach(function (choice) {
          control.appendChild(makeOption(choiceValue(choice), choiceLabel(choice)));
        });
        if (multiple) {
          var values = Array.isArray(value) ? value : (value ? [String(value)] : []);
          Array.prototype.forEach.call(control.options, function (option) {
            option.selected = values.indexOf(option.value) !== -1;
          });
        } else if (choices.some(function (choice) { return choiceValue(choice) === value; })) {
          control.value = String(value);
        }
      } else {
        control.value = value == null ? "" : String(value);
        control.placeholder = "输入条件值";
        if (type === "number") control.step = "any";
      }
      return control;
    }

    function renderConditionValue(row, field, operator, condition) {
      var host = row.querySelector("[data-condition-value-controls]");
      row.dataset.operator = operator;
      host.textContent = "";
      var value = condition && condition.value != null ? condition.value : "";
      var valueEnd = condition && condition.valueEnd || "";
      var rangeOperator = operator === "between" || operator === "days_between";
      var choices = field && field.choices || [];
      var primary;
      if (!field || !operator) {
        primary = createConditionControl("input", "text", "", [], false);
        primary.disabled = true;
        primary.placeholder = field ? "请先选择运算符" : "请先选择字段";
      } else if (field.type === "enum") {
        primary = createConditionControl("select", "", value, choices, false);
      } else if (field.type === "boolean") {
        primary = createConditionControl("select", "", value, [{ value: "是", label: "是" }, { value: "否", label: "否" }], false);
      } else {
        var isDayValue = operator.indexOf("days_") === 0;
        var inputType = field.type === "datetime" && !isDayValue ? "datetime-local" : (field.type === "number" && field.operatorGroup !== "identifier" || isDayValue ? "number" : "text");
        primary = createConditionControl("input", inputType, value, [], false);
        if (field.operatorGroup === "identifier") primary.inputMode = "numeric";
        if (field.type === "text") primary.maxLength = 160;
        if (isDayValue) {
          primary.min = "0";
          primary.step = "1";
          primary.placeholder = "天数";
        }
      }
      host.appendChild(primary);
      if (rangeOperator) {
        var separator = document.createElement("span");
        separator.className = "tag-value-separator";
        separator.textContent = "至";
        var secondType = field && field.type === "datetime" && operator === "between" ? "datetime-local" : "number";
        var second = createConditionControl("input", secondType, valueEnd, [], false);
        second.setAttribute("data-condition-value-end", "");
        primary.setAttribute("aria-label", secondType === "datetime-local" ? "开始时间" : "最小值");
        second.setAttribute("aria-label", secondType === "datetime-local" ? "结束时间" : "最大值");
        if (secondType === "number") {
          primary.placeholder = "最小值";
          second.placeholder = "最大值";
        }
        if (operator === "days_between") {
          second.min = "0";
          second.step = "1";
        }
        host.appendChild(separator);
        host.appendChild(second);
        host.classList.add("is-range");
      } else {
        host.classList.remove("is-range");
      }
    }

    function refreshCondition(row, condition) {
      var eventType = row.querySelector("[data-condition-event]").value;
      var fieldSelect = row.querySelector("[data-condition-field]");
      var field = getField(eventType, fieldSelect.value);
      var operatorSelect = row.querySelector("[data-condition-operator]");
      var currentOperator = condition && !condition.negate ? condition.operator || "" : "";
      fillSelect(operatorSelect, getFieldOperators(field), field ? "请选择运算符" : "请先选择字段", currentOperator);
      operatorSelect.disabled = !field;
      var scope = row.querySelector("[data-condition-scope]");
      var daysWrap = row.querySelector("[data-condition-days-wrap]");
      scope.textContent = scopeLabel(field && field.range);
      daysWrap.hidden = !field || field.range !== "n_days";
      scope.hidden = !daysWrap.hidden;
      row.querySelector("[data-condition-days]").value = !daysWrap.hidden && condition && condition.statDays || "";
      renderConditionValue(row, field, operatorSelect.value, condition || {});
    }

    function refreshFieldOptions(row, fieldName, condition) {
      var eventType = row.querySelector("[data-condition-event]").value;
      var select = row.querySelector("[data-condition-field]");
      var rows = fieldCatalog.filter(function (field) { return field.eventType === eventType; }).map(function (field) {
        return { value: field.value, label: field.label };
      });
      fillSelect(select, rows, "请选择条件字段", "");
      select.disabled = !eventType;
      var resolvedField = getField(eventType, fieldName);
      if (fieldName && !resolvedField) {
        select.appendChild(makeOption(fieldName, legacyFieldLabel(fieldName) + "（不可用）"));
      }
      select.value = resolvedField ? resolvedField.value : (fieldName || "");
      refreshCondition(row, condition || {});
    }

    function createConditionRow(condition) {
      var data = condition || {};
      var row = conditionTemplate.cloneNode(true);
      row.querySelector("[data-condition-event]").value = data.eventType || "";
      refreshFieldOptions(row, data.eventField || "", data);
      return row;
    }

    function createRuleConditionGroup(group, index) {
      var node = ruleGroupTemplate.cloneNode(true);
      node.querySelector("[data-condition-group-title]").textContent = "条件组 " + (index + 1);
      var logic = node.querySelector("[data-group-logic]");
      if (group && ["AND", "OR", "NOT_AND", "NOT_OR"].indexOf(group.logic) === -1) {
        logic.insertBefore(makeOption("", "请重新选择条件关系"), logic.firstChild);
        logic.value = "";
      } else {
        logic.value = group && group.logic ? group.logic : "AND";
      }
      var conditions = group && Array.isArray(group.conditions) && group.conditions.length ? group.conditions : [{}];
      var list = node.querySelector("[data-condition-list]");
      list.textContent = "";
      conditions.forEach(function (condition) { list.appendChild(createConditionRow(condition)); });
      return node;
    }

    function renderRuleGroups(groups) {
      ruleGroupsNode.textContent = "";
      var data = Array.isArray(groups) && groups.length ? groups : [{ logic: "AND", conditions: [{}] }];
      data.forEach(function (group, index) { ruleGroupsNode.appendChild(createRuleConditionGroup(group, index)); });
    }

    function readConditionValue(row) {
      var control = row.querySelector("[data-condition-value]");
      var value = control && control.multiple
        ? Array.prototype.filter.call(control.options, function (option) { return option.selected; }).map(function (option) { return option.value; })
        : (control ? control.value.trim() : "");
      var end = row.querySelector("[data-condition-value-end]");
      return { value: value, valueEnd: end ? end.value.trim() : "" };
    }

    function readRuleGroups() {
      return Array.prototype.map.call(ruleGroupsNode.querySelectorAll("[data-rule-group]"), function (group) {
        return {
          logic: group.querySelector("[data-group-logic]").value,
          conditions: Array.prototype.map.call(group.querySelectorAll("[data-rule-condition]"), function (row) {
            var values = readConditionValue(row);
            var field = getField(row.querySelector("[data-condition-event]").value, row.querySelector("[data-condition-field]").value);
            return {
              eventType: row.querySelector("[data-condition-event]").value,
              eventField: row.querySelector("[data-condition-field]").value,
              statRange: field ? field.range : "",
              statDays: field && field.range === "n_days" ? row.querySelector("[data-condition-days]").value : "",
              operator: row.querySelector("[data-condition-operator]").value,
              value: values.value,
              valueEnd: values.valueEnd
            };
          })
        };
      });
    }

    function validateRuleGroups(groups) {
      if (!groups.length) return "请至少添加一个条件组";
      for (var groupIndex = 0; groupIndex < groups.length; groupIndex += 1) {
        var group = groups[groupIndex];
        if (["AND", "OR", "NOT_AND", "NOT_OR"].indexOf(group.logic) === -1) return "请为条件组 " + (groupIndex + 1) + " 选择条件关系";
        if (!group.conditions.length) return "每个条件组至少保留一条条件";
        for (var conditionIndex = 0; conditionIndex < group.conditions.length; conditionIndex += 1) {
          var condition = group.conditions[conditionIndex];
          var field = getField(condition.eventType, condition.eventField);
          var operator = getFieldOperators(field).some(function (item) { return item.value === condition.operator; });
          if (!field || !operator) return "请重新选择条件组 " + (groupIndex + 1) + " 中的事件、字段和运算符";
          if (field.range === "n_days" && (!Number.isSafeInteger(Number(condition.statDays)) || Number(condition.statDays) < 1)) return "近 N 天的天数必须为大于 0 的整数";
          var values = Array.isArray(condition.value) ? condition.value : [condition.value];
          if (!values.length || values.some(function (value) { return value === ""; })) return "请填写条件组 " + (groupIndex + 1) + " 的条件值";
          var isInterval = condition.operator === "between" || condition.operator === "days_between";
          if (isInterval && !condition.valueEnd) return "请填写区间的两个端点";
          if (isInterval) values = values.concat(condition.valueEnd);
          if (field.operatorGroup === "identifier" && values.some(function (value) { return !/^\d+$/.test(String(value)); })) return "ID 只能输入数字";
          if (field.type === "number" && field.operatorGroup !== "identifier" && values.some(function (value) { return !Number.isFinite(Number(value)); })) return "数值条件必须填写有效数字";
          if (field.type === "text" && values.some(function (value) { return String(value).length > 160; })) return "文本条件最多输入 160 个字符";
          if (field.type === "enum" && values.some(function (value) { return !field.choices.some(function (choice) { return choiceValue(choice) === value; }); })) return "枚举条件只能选择映射中的选项";
          if (field.type === "boolean" && values[0] !== "是" && values[0] !== "否") return "请选择“是”或“否”";
          var compareDays = condition.operator.indexOf("days_") === 0;
          if (compareDays && values.some(function (value) { return !Number.isSafeInteger(Number(value)) || Number(value) < 0; })) return "距今天数请输入有效的非负整数";
          if (field.type === "datetime" && !compareDays && values.some(function (value) { return !Number.isFinite(Date.parse(value)); })) return "请填写有效的日期时间";
          if (isInterval && (field.type === "datetime" && !compareDays ? Date.parse(values[0]) > Date.parse(values[1]) : Number(values[0]) > Number(values[1]))) {
            return "区间开始值不能大于结束值";
          }
        }
      }
      return "";
    }

    function updateExitHoursField() {
      var expires = !tagExitMode.disabled && tagExitMode.value === "hours";
      tagExitHoursRow.hidden = !expires;
      tagExitHours.disabled = !expires;
    }

    function setTagFormType(type, tag) {
      var automatic = type === "automatic";
      tagForm.classList.toggle("is-manual", !automatic);
      root.querySelector("[data-tag-modal-title]").textContent = (editingTagId ? "编辑" : "新增") + (automatic ? "规则标签" : "手动标签");
      root.querySelector("[data-automatic-fields]").hidden = !automatic;
      root.querySelector("[data-automatic-fields]").disabled = !automatic;
      root.querySelector("[data-rule-tag-status]").hidden = !automatic;
      root.querySelector("[data-rule-tag-exit]").hidden = !automatic;
      var exitMode = automatic ? exitModeForTag(tag) : "long_term";
      immediateExitOption.hidden = immediateExitOption.disabled = exitMode !== "immediate";
      tagExitMode.disabled = !automatic;
      tagExitMode.value = exitMode;
      tagExitHours.value = automatic && tag ? tag.exitHours || "" : "";
      updateExitHoursField();
      root.querySelector("[data-manual-tag-group-field]").hidden = automatic;
      root.querySelector("[data-manual-tag-help]").hidden = automatic;
      root.querySelector("[data-tag-color-row]").hidden = automatic;
      var groupSelect = root.querySelector("[data-tag-group]");
      fillSelect(groupSelect, allGroups("manual").map(function (group) { return { value: group.id, label: group.name }; }), "请选择手动标签组", tag && tag.groupId || "");
      if (tag) {
        root.querySelector("[data-tag-name]").value = tag.name || "";
        root.querySelector("[data-tag-color]").value = tag.color || "#1683ff";
        root.querySelector("[data-tag-enabled]").value = tag.enabled ? "true" : "false";
        root.querySelector("[data-tag-note]").value = tag.note || "";
        renderRuleGroups(tag.ruleGroups);
      } else {
        root.querySelector("[data-tag-color]").value = "#1683ff";
        root.querySelector("[data-tag-enabled]").value = "true";
        root.querySelector("[data-tag-note]").value = "";
        renderRuleGroups([]);
      }
    }

    function openTagModal(type, tag, fromGroupId) {
      editingTagId = tag ? tag.id : "";
      tagForm.reset();
      setTagFormType(type, tag || null);
      var selectGroup = root.querySelector("[data-tag-group]");
      selectGroup.disabled = !!fromGroupId;
      if (fromGroupId) selectGroup.value = fromGroupId;
      showFormError("[data-tag-error]", "");
      var legacyAlert = root.querySelector("[data-tag-legacy]");
      var hasUnavailableConditions = tag && type === "automatic" && hasLegacyRule(tag);
      legacyAlert.textContent = hasUnavailableConditions ? "部分判断条件已不可用，请更新条件后保存。" : "";
      legacyAlert.hidden = !hasUnavailableConditions;
      showModal(tagModal);
      root.querySelector("[data-tag-name]").focus();
    }

    function submitTag(event) {
      event.preventDefault();
      var type = tagModal.querySelector("[data-automatic-fields]").hidden ? "manual" : "automatic";
      var name = root.querySelector("[data-tag-name]").value.trim();
      if (!name) return showFormError("[data-tag-error]", "请输入标签名称");
      if (name.length > 40) return showFormError("[data-tag-error]", "标签名称最多 40 个字符");
      var current = editingTagId && store.getTags().find(function (tag) { return tag.id === editingTagId; });
      var settings = { color: root.querySelector("[data-tag-color]").value, note: root.querySelector("[data-tag-note]").value.trim() };
      if (type === "manual") {
        var groupId = root.querySelector("[data-tag-group]").value;
        if (!groupId) return showFormError("[data-tag-error]", "请选择所属手动标签组");
        Object.assign(settings, { type: "manual", groupId: groupId });
      } else {
        var exitMode = tagExitMode.value;
        var exitHours = exitMode === "hours" ? tagExitHours.value.trim() : "";
        if (exitMode === "hours" && (tagExitHours.validity.badInput || !Number.isSafeInteger(Number(exitHours)) || Number(exitHours) < 1)) {
          return showFormError("[data-tag-error]", "保留时长必须为大于 0 的整数小时");
        }
        var groups = readRuleGroups();
        var ruleError = validateRuleGroups(groups);
        if (ruleError) return showFormError("[data-tag-error]", ruleError);
        Object.assign(settings, {
          type: "automatic",
          enabled: root.querySelector("[data-tag-enabled]").value === "true",
          exitHours: exitHours,
          // Preserve the legacy mode for existing rules that remove the tag when the member no longer qualifies.
          exitMode: exitMode === "immediate" ? "" : exitMode,
          source: current ? current.source : "自定义规则",
          ruleGroups: groups
        });
      }
      try {
        var savedTag;
        if (editingTagId) savedTag = store.updateTag(editingTagId, Object.assign({ name: name }, settings));
        else savedTag = store.createTag(name, settings.color, settings);
        hideModal(tagModal);
        renderAll();
        showFeedback(editingTagId ? "标签已更新" : "标签已新增");
        if (returnToGroupAfterTag && savedTag.type === "automatic") {
          if (groupDraftTagIds.indexOf(savedTag.id) === -1) groupDraftTagIds.push(savedTag.id);
          renderGroupTagPicker();
          showModal(groupModal);
          returnToGroupAfterTag = false;
        }
        editingTagId = "";
      } catch (error) {
        showFormError("[data-tag-error]", error.message || "保存失败");
      }
    }

    function openTagDetail(tag) {
      var content = root.querySelector("[data-detail-content]");
      content.textContent = "";
      var automatic = tag.type === "automatic";
      root.querySelector("[data-detail-title]").textContent = automatic ? "规则标签详情" : "手动标签详情";
      var details = [
        ["标签名称", tag.name],
        ["所属标签组", tagGroupNames(tag)],
        ["标签类型", automatic ? "规则标签" : "手动标签"],
        ["会员数", String(store.countAssignments(tag.id))],
        ["来源", tag.source],
        ["业务引用", "—"],
        ["备注", tag.note || "—"],
        ["最近更新时间", tag.updatedAt || "—"],
        ["修改人", tag.modifiedBy || "—"]
      ];
      if (automatic) {
        var heading = document.createElement("h3");
        heading.className = "tag-detail-heading";
        heading.textContent = "基本信息";
        content.appendChild(heading);
        details.splice(5, 0, ["开启状态", tag.enabled ? "启用" : "停用"], ["移除方式", exitDetailLabel(tag)],
          ["依赖事件", tagEvents(tag).map(eventLabel).join("、")]);
      }
      appendDetails(content, details);
      if (automatic) appendRuleConditionDetails(content, tag);
      showModal(detailModal);
    }

    function appendRuleConditionDetails(content, tag) {
      var section = document.createElement("section");
      section.className = "tag-detail-conditions";
      var heading = document.createElement("h3");
      heading.className = "tag-detail-heading";
      heading.textContent = "条件配置";
      section.appendChild(heading);
      var groups = tag.ruleGroups || [];
      if (!groups.length) {
        var empty = document.createElement("p");
        empty.className = "tag-rule-note";
        empty.textContent = "暂无条件";
        section.appendChild(empty);
      }
      var relationLabels = { AND: "AND", OR: "OR", NOT_AND: "NOT (AND)", NOT_OR: "NOT (OR)" };
      groups.forEach(function (group, index) {
        var groupTitle = "条件组 " + (index + 1);
        var groupHeading = document.createElement("h4");
        groupHeading.className = "tag-detail-group-heading";
        groupHeading.textContent = groupTitle;
        var relation = document.createElement("span");
        relation.textContent = "条件关系：" + (relationLabels[group.logic] || "—");
        groupHeading.appendChild(relation);
        section.appendChild(groupHeading);

        var wrap = document.createElement("div");
        wrap.className = "tag-table-wrap";
        var table = document.createElement("table");
        table.className = "tag-table tag-detail-condition-table";
        table.setAttribute("aria-label", groupTitle);
        var head = document.createElement("thead");
        var header = document.createElement("tr");
        ["条件类型", "条件字段", "统计范围", "运算符", "条件值"].forEach(function (text) {
          var cell = document.createElement("th");
          cell.scope = "col";
          cell.textContent = text;
          header.appendChild(cell);
        });
        head.appendChild(header);
        table.appendChild(head);
        var body = document.createElement("tbody");
        (group.conditions || []).forEach(function (condition) {
          var field = getField(condition.eventType, condition.eventField);
          var operator = getFieldOperators(field).find(function (item) { return item.value === condition.operator; });
          var row = document.createElement("tr");
          var value = conditionValueText(field, condition.value);
          var valueEnd = valueText(condition.valueEnd);
          addCell(row, eventLabel(condition.eventType));
          addCell(row, field ? field.label : legacyFieldLabel(condition.eventField));
          addCell(row, displayStatRange(condition, field));
          addCell(row, (condition.negate ? "NOT " : "") + (operator ? operator.label : condition.operator || "—"));
          addCell(row, valueEnd ? (value || "—") + " 至 " + valueEnd : value);
          body.appendChild(row);
        });
        if (!body.children.length) {
          var row = document.createElement("tr");
          addCell(row, "暂无条件").colSpan = header.children.length;
          body.appendChild(row);
        }
        table.appendChild(body);
        wrap.appendChild(table);
        section.appendChild(wrap);
      });
      var mapLink = document.createElement("button");
      mapLink.className = "text-action tag-map-link";
      mapLink.type = "button";
      mapLink.setAttribute("data-open-field-map", "");
      mapLink.setAttribute("data-map-event-hint", tagEvents(tag)[0] || "");
      mapLink.textContent = "查看八类事件与字段映射";
      section.appendChild(mapLink);
      content.appendChild(section);
    }

    function appendDetails(content, details) {
      var dl = document.createElement("dl");
      dl.className = "tag-detail-list";
      details.forEach(function (item) {
        var wrapper = document.createElement("div");
        var term = document.createElement("dt");
        var value = document.createElement("dd");
        term.textContent = item[0];
        value.textContent = item[1] == null || item[1] === "" ? "—" : String(item[1]);
        wrapper.appendChild(term);
        wrapper.appendChild(value);
        dl.appendChild(wrapper);
      });
      content.appendChild(dl);
    }

    function openGroupDetail(group) {
      var content = root.querySelector("[data-detail-content]");
      var tags = groupTags(group);
      content.textContent = "";
      root.querySelector("[data-detail-title]").textContent = group.type === "rule" ? "规则标签组详情" : "手动标签组详情";
      appendDetails(content, [
        ["标签组名称", group.name],
        [group.type === "rule" ? "最多命中数" : "会员可打标签数", group.type === "rule" ? group.maxHitCount : group.memberTagLimit || "不限制"],
        ["业务引用", "—"],
        ["备注", group.note]
      ]);
      var heading = document.createElement("h3");
      heading.className = "tag-selected-heading";
      heading.textContent = group.type === "rule" ? "组内标签（按展示顺序）" : "组内标签";
      content.appendChild(heading);
      var list = document.createElement(group.type === "rule" ? "ol" : "ul");
      list.className = "tag-member-list";
      tags.forEach(function (tag) {
        var li = document.createElement("li");
        li.textContent = tag.name;
        list.appendChild(li);
      });
      if (!tags.length) {
        var empty = document.createElement("p");
        empty.textContent = "组内暂无标签";
        content.appendChild(empty);
      } else {
        content.appendChild(list);
      }
      showModal(detailModal);
    }

    function openConfirmation(kind, item) {
      var toggle = kind === "toggle-tag";
      var action = toggle ? (item.enabled ? "停用" : "启用") : "删除";
      var name = item.name;
      var effects = [];
      if (kind === "tag" || toggle) {
        var groups = ruleGroupsForTag(item.id).filter(function (group) { return !toggle || group.enabled; });
        if (groups.length) effects.push("规则标签组：" + groups.map(function (group) { return group.name; }).join("、"));
        var count = store.countAssignments(item.id);
        if (count) effects.push("关联会员：" + count + " 位");
      } else if (kind === "group") {
        effects.push("组内标签：" + groupTags(item).length + " 个");
      }
      pendingAction = { kind: kind, id: item.id, enabled: !item.enabled };
      showFormError("[data-confirm-error]", "");
      root.querySelector("[data-confirm-title]").textContent = action + "确认";
      root.querySelector("[data-delete-copy]").textContent = "确认" + action + "“" + name + "”吗？" + (effects.length ? " " + effects.join("；") + "。" : "");
      var confirm = root.querySelector("[data-confirm-delete]");
      confirm.textContent = "确认" + action;
      confirm.className = action === "启用" ? "tag-primary" : "tag-danger";
      showModal(deleteModal);
    }

    function renderGroups() {
      var form = root.querySelector("[data-group-filter-form]");
      var query = (form.querySelector("[data-group-filter-name]").value || "").trim().toLowerCase();
      var groups = allGroups(groupType).filter(function (group) { return !query || group.name.toLowerCase().indexOf(query) !== -1; });
      var head = root.querySelector("[data-group-head]");
      var body = root.querySelector("[data-group-rows]");
      head.textContent = "";
      body.textContent = "";
      var columns = groupType === "rule"
        ? ["标签组名称", "状态", "标签数", "最多命中数", "依赖事件", "业务引用", "来源", "备注", "最近更新时间", "修改人", "操作"]
        : ["标签组名称", "标签数", "会员可打标签数", "业务引用", "来源", "备注", "最近更新时间", "修改人", "操作"];
      var headerRow = document.createElement("tr");
      columns.forEach(function (column) { var th = document.createElement("th"); th.textContent = column; headerRow.appendChild(th); });
      head.appendChild(headerRow);
      groups.forEach(function (group) {
        var row = document.createElement("tr");
        var tags = groupTags(group);
        addCell(row, group.name);
        if (group.type === "rule") addCell(row, statusBadge(group.enabled));
        var count = actionButton(String(tags.length), "group-tags");
        count.dataset.id = group.id;
        count.setAttribute("aria-label", "查看“" + group.name + "”内的标签");
        addCell(row, count);
        if (group.type === "rule") {
          addCell(row, String(group.maxHitCount));
          var deps = [];
          tags.forEach(function (tag) { tagEvents(tag).forEach(function (id) { if (deps.indexOf(id) === -1) deps.push(id); }); });
          addCell(row, deps.map(eventLabel).join("、") || "—");
        } else {
          addCell(row, group.memberTagLimit > 0 ? String(group.memberTagLimit) : "不限制");
        }
        addCell(row, "—");
        addCell(row, group.source || "自定义");
        addCell(row, group.note || "—");
        addCell(row, String(group.updatedAt || "").slice(0, 16));
        addCell(row, group.modifiedBy || "—");
        var actions = document.createElement("div");
        actions.className = "tag-row-actions";
        actions.appendChild(actionButton("编辑标签组", "edit-group"));
        actions.lastChild.dataset.id = group.id;
        if (group.type === "manual") {
          actions.appendChild(actionButton("新增标签", "add-manual-in-group"));
          actions.lastChild.dataset.id = group.id;
        }
        actions.appendChild(actionButton("删除", "delete-group", "text-action danger-action"));
        actions.lastChild.dataset.id = group.id;
        addCell(row, actions, "tag-action-cell");
        body.appendChild(row);
      });
      root.querySelector("[data-group-empty]").hidden = groups.length > 0;
      root.querySelector("[data-group-list-title]").textContent = groupType === "rule" ? "规则标签组列表" : "手动标签组列表";
      root.querySelector("[data-open-group]").textContent = groupType === "rule" ? "＋ 新增规则标签组" : "＋ 新增手动标签组";
      root.querySelector("[data-group-result-count]").textContent = "共 " + groups.length + " 个" + (query ? "匹配标签组" : "标签组");
      refreshAxureHeight();
    }

    function setGroupType(type) {
      if (groupType !== type) root.querySelector("[data-group-filter-form]").reset();
      groupType = type === "manual" ? "manual" : "rule";
      root.querySelectorAll("[data-group-type]").forEach(function (button) {
        var selected = button.getAttribute("data-group-type") === groupType;
        button.classList.toggle("is-active", selected);
        button.setAttribute("aria-pressed", selected ? "true" : "false");
      });
      renderGroups();
    }

    function renderGroupTagPicker() {
      var options = root.querySelector("[data-group-tag-options]");
      var order = root.querySelector("[data-group-tag-order]");
      var ruleTags = store.getTags().filter(function (tag) { return tag.type === "automatic"; });
      var query = root.querySelector("[data-group-tag-search]").value.trim().toLowerCase();
      var available = ruleTags.filter(function (tag) { return tag.name.toLowerCase().indexOf(query) !== -1; });
      options.textContent = "";
      available.forEach(function (tag) {
        var label = document.createElement("label");
        label.className = "tag-group-option";
        var checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.value = tag.id;
        checkbox.checked = groupDraftTagIds.indexOf(tag.id) !== -1;
        checkbox.setAttribute("data-group-tag-check", "");
        var name = document.createElement("span");
        name.textContent = tag.name;
        label.appendChild(checkbox);
        label.appendChild(name);
        options.appendChild(label);
      });
      if (!available.length) options.textContent = "没有匹配的规则标签";
      order.textContent = "";
      groupDraftTagIds.forEach(function (id, index) {
        var tag = ruleTags.find(function (item) { return item.id === id; });
        if (!tag) return;
        var item = document.createElement("li");
        var label = document.createElement("span");
        label.textContent = (index + 1) + ". " + tag.name;
        item.appendChild(label);
        var controls = document.createElement("span");
        controls.className = "tag-order-actions";
        var up = actionButton("上移", "move-group-tag-up", "icon-text-action");
        up.dataset.id = id;
        up.disabled = index === 0;
        var down = actionButton("下移", "move-group-tag-down", "icon-text-action");
        down.dataset.id = id;
        down.disabled = index === groupDraftTagIds.length - 1;
        var remove = actionButton("移除", "remove-group-tag", "text-action danger-action");
        remove.dataset.id = id;
        controls.appendChild(up);
        controls.appendChild(down);
        controls.appendChild(remove);
        item.appendChild(controls);
        order.appendChild(item);
      });
      if (!order.children.length) {
        var empty = document.createElement("li");
        empty.textContent = "尚未选择标签";
        order.appendChild(empty);
      }
    }

    function openGroupModal(type, group) {
      editingGroupId = group ? group.id : "";
      groupType = type === "manual" ? "manual" : "rule";
      groupForm.reset();
      groupDraftTagIds = group && group.type === "rule" ? groupTags(group).map(function (tag) { return tag.id; }) : [];
      root.querySelector("[data-group-modal-title]").textContent = (group ? "编辑" : "新增") + (groupType === "rule" ? "规则标签组" : "手动标签组");
      root.querySelector("[data-rule-group-status-field]").hidden = groupType !== "rule";
      root.querySelector("[data-rule-group-limit-field]").hidden = groupType !== "rule";
      root.querySelector("[data-manual-group-limit-field]").hidden = groupType !== "manual";
      root.querySelector("[data-rule-group-tags]").hidden = groupType !== "rule";
      root.querySelector("[data-group-name]").value = group && group.name || "";
      root.querySelector("[data-rule-group-enabled]").value = group && group.enabled === false ? "false" : "true";
      root.querySelector("[data-rule-group-limit]").value = group && group.maxHitCount || 1;
      root.querySelector("[data-manual-group-limit]").value = group && group.memberTagLimit != null ? group.memberTagLimit : 0;
      root.querySelector("[data-group-note]").value = group && group.note || "";
      showFormError("[data-group-error]", "");
      renderGroupTagPicker();
      showModal(groupModal);
      root.querySelector("[data-group-name]").focus();
    }

    function submitGroup(event) {
      event.preventDefault();
      var name = root.querySelector("[data-group-name]").value.trim();
      if (!name) return showFormError("[data-group-error]", "请输入标签组名称");
      var values;
      if (groupType === "rule") {
        var maxHitCount = Number(root.querySelector("[data-rule-group-limit]").value);
        if (!Number.isInteger(maxHitCount) || maxHitCount < 1) return showFormError("[data-group-error]", "最多命中个数必须为大于 0 的整数");
        values = {
          name: name,
          enabled: root.querySelector("[data-rule-group-enabled]").value === "true",
          maxHitCount: maxHitCount,
          note: root.querySelector("[data-group-note]").value.trim(),
          tagIds: groupDraftTagIds.slice()
        };
      } else {
        var limitValue = root.querySelector("[data-manual-group-limit]").value;
        var limit = Number(limitValue);
        if (limitValue === "" || !Number.isSafeInteger(limit) || limit < 0) return showFormError("[data-group-error]", "会员可打标签数请输入非负整数");
        values = { name: name, memberTagLimit: limit, note: root.querySelector("[data-group-note]").value.trim() };
      }
      try {
        if (editingGroupId) store.updateGroup(editingGroupId, values);
        else store.createGroup(groupType, values);
        hideModal(groupModal);
        renderAll();
        showFeedback(editingGroupId ? "标签组已更新" : "标签组已新增");
        editingGroupId = "";
      } catch (error) {
        showFormError("[data-group-error]", error.message || "保存失败");
      }
    }

    function mappingInput(field) {
      if (field.operatorGroup === "identifier") return "数字 ID 精确匹配";
      if (field.type === "enum") return field.choices.length > 1 ? "单选下拉" : "下拉选择";
      if (field.type === "boolean") return "是 / 否";
      if (field.type === "datetime") return "日期时间";
      return field.type === "number" ? "数字输入" : "文本输入";
    }

    function operatorText(field) {
      return getFieldOperators(field).map(function (item) { return item.label; }).join("、");
    }

    function renderFieldMap() {
      var query = mapSearch.value.trim().toLowerCase();
      var type = mapType.value;
      mapContent.querySelectorAll("[data-map-event]").forEach(function (button) {
        var active = button.getAttribute("data-map-event") === mapEvent;
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-pressed", active ? "true" : "false");
      });
      var fields = fieldCatalog.filter(function (field) {
        return (!mapEvent || field.eventType === mapEvent) &&
          (!type || field.type === type) &&
          (!query || field.label.toLowerCase().indexOf(query) !== -1 || field.eventField.toLowerCase().indexOf(query) !== -1 ||
            field.aliases.some(function (alias) { return alias.toLowerCase().indexOf(query) !== -1; }));
      });
      var body = root.querySelector("[data-map-rows]");
      body.textContent = "";
      fields.forEach(function (field) {
        var row = document.createElement("tr");
        addCell(row, eventLabel(field.eventType));
        var fieldCell = addCell(row, field.label);
        if (field.label === "单笔投注金额众数") fieldCell.title = "在近 N 天内出现次数最多的单笔投注金额";
        if (field.help) fieldCell.title = field.help;
        addCell(row, field.range === "n_days" ? "近 N 天" : scopeLabel(field.range));
        addCell(row, typeLabel(field.type));
        addCell(row, mappingInput(field));
        addCell(row, operatorText(field));
        addCell(row, field.help || "—");
        body.appendChild(row);
      });
      root.querySelector("[data-map-empty]").hidden = fields.length > 0;
      root.querySelector("[data-map-total]").textContent = String(fieldCatalog.length);
      root.querySelector("[data-map-result-count]").textContent = "显示 " + fields.length + " / " + fieldCatalog.length + " 条字段";
      refreshAxureHeight();
    }

    function openFieldMap(trigger) {
      var source = trigger.closest(".tag-modal-mask");
      if (mapVisit || (source !== tagModal && source !== detailModal)) return;
      var formEvent = source === tagModal && Array.prototype.find.call(tagForm.querySelectorAll("[data-condition-event]"), function (select) {
        return select.value;
      });
      var eventHint = formEvent ? formEvent.value : trigger.getAttribute("data-map-event-hint");
      var sourceContent = source.querySelector(".tag-modal-content");
      mapVisit = {
        source: source,
        trigger: trigger,
        sourceContent: sourceContent,
        scrollTop: sourceContent.scrollTop,
        event: mapEvent,
        query: mapSearch.value,
        type: mapType.value
      };

      // Keep the original dialog and its unsaved controls in place while the shared map is open.
      source.hidden = true;
      mapDialogContent.appendChild(mapContent);
      mapBackground.forEach(function (node) { node.inert = true; });
      mapReturn.textContent = source === tagModal ? "返回规则表单" : "返回规则详情";
      mapEvent = eventOptions.some(function (event) { return event.value === eventHint; }) ? eventHint : "";
      mapSearch.value = "";
      mapType.value = "";
      mapModal.hidden = false;
      renderFieldMap();
      mapDialogContent.scrollTop = 0;
      mapReturn.focus();
    }

    function returnFromFieldMap() {
      if (!mapVisit) return;
      var visit = mapVisit;
      mapVisit = null;
      mapModal.hidden = true;
      mapPanel.appendChild(mapContent);
      mapBackground.forEach(function (node) { node.inert = false; });
      mapEvent = visit.event;
      mapSearch.value = visit.query;
      mapType.value = visit.type;
      renderFieldMap();

      visit.source.hidden = false;
      visit.sourceContent.scrollTop = visit.scrollTop;
      visit.trigger.focus({ preventScroll: true });
    }

    function setBusinessType(type) {
      root.querySelectorAll("[data-business-type]").forEach(function (button) {
        var selected = button.getAttribute("data-business-type") === type;
        button.classList.toggle("is-active", selected);
        button.setAttribute("aria-pressed", selected ? "true" : "false");
      });
      root.querySelectorAll("[data-business-example]").forEach(function (example) {
        example.hidden = example.getAttribute("data-business-example") !== type;
      });
      refreshAxureHeight();
    }

    function renderAll() {
      populateTagFilters();
      renderTags();
      renderGroups();
      renderFieldMap();
    }

    root.querySelectorAll("[data-view-target]").forEach(function (button) {
      button.addEventListener("click", function () { setView(button.getAttribute("data-view-target")); });
    });
    root.querySelectorAll("[data-tag-type]").forEach(function (button) {
      button.addEventListener("click", function () { setTagType(button.getAttribute("data-tag-type")); });
    });
    root.querySelectorAll("[data-group-type]").forEach(function (button) {
      button.addEventListener("click", function () { setGroupType(button.getAttribute("data-group-type")); });
    });
    root.querySelectorAll("[data-business-type]").forEach(function (button) {
      button.addEventListener("click", function () { setBusinessType(button.getAttribute("data-business-type")); });
    });

    root.querySelector("[data-tag-filter-form]").addEventListener("submit", function (event) {
      event.preventDefault();
      renderTags();
    });
    root.querySelector("[data-tag-filter-form]").addEventListener("reset", function () {
      window.setTimeout(renderTags, 0);
    });
    root.querySelector("[data-group-filter-form]").addEventListener("submit", function (event) {
      event.preventDefault();
      renderGroups();
    });
    root.querySelector("[data-group-filter-form]").addEventListener("reset", function () {
      window.setTimeout(renderGroups, 0);
    });
    mapContent.querySelectorAll("[data-map-event]").forEach(function (button) {
      button.addEventListener("click", function () {
        mapEvent = button.getAttribute("data-map-event");
        renderFieldMap();
      });
    });
    mapForm.addEventListener("submit", function (event) {
      event.preventDefault();
      renderFieldMap();
    });
    mapForm.addEventListener("reset", function () {
      mapEvent = "";
      window.setTimeout(renderFieldMap, 0);
    });
    root.addEventListener("click", function (event) {
      var trigger = event.target.closest("[data-open-field-map]");
      if (trigger) openFieldMap(trigger);
    });
    root.querySelector("[data-open-tag]").addEventListener("click", function () { openTagModal(tagType); });
    root.querySelector("[data-open-group]").addEventListener("click", function () { openGroupModal(groupType); });
    tagExitMode.addEventListener("change", updateExitHoursField);
    tagForm.addEventListener("submit", submitTag);
    groupForm.addEventListener("submit", submitGroup);

    ruleGroupsNode.addEventListener("change", function (event) {
      var row = event.target.closest("[data-rule-condition]");
      if (!row) return;
      if (event.target.matches("[data-condition-event]")) {
        row.querySelector("[data-condition-field]").value = "";
        row.querySelector("[data-condition-operator]").value = "";
        refreshFieldOptions(row, "", {});
      } else if (event.target.matches("[data-condition-field]")) {
        row.querySelector("[data-condition-operator]").value = "";
        refreshCondition(row, {});
      } else if (event.target.matches("[data-condition-operator]")) {
        var field = getField(row.querySelector("[data-condition-event]").value, row.querySelector("[data-condition-field]").value);
        var previousKind = controlKind(field, row.dataset.operator);
        var newKind = controlKind(field, event.target.value);
        renderConditionValue(row, field, event.target.value, previousKind && previousKind === newKind ? readConditionValue(row) : {});
      }
      showFormError("[data-tag-error]", "");
    });
    ruleGroupsNode.addEventListener("input", function () { showFormError("[data-tag-error]", ""); });
    ruleGroupsNode.addEventListener("click", function (event) {
      var add = event.target.closest("[data-add-condition]");
      if (add) {
        add.closest("[data-rule-group]").querySelector("[data-condition-list]").appendChild(createConditionRow({}));
        return;
      }
      var removeCondition = event.target.closest("[data-remove-condition]");
      if (removeCondition) {
        var list = removeCondition.closest("[data-condition-list]");
        if (list.querySelectorAll("[data-rule-condition]").length > 1) removeCondition.closest("[data-rule-condition]").remove();
        else showFormError("[data-tag-error]", "每个条件组至少保留一条条件");
        return;
      }
      var removeGroup = event.target.closest("[data-remove-group]");
      if (removeGroup) {
        var groups = ruleGroupsNode.querySelectorAll("[data-rule-group]");
        if (groups.length < 2) return showFormError("[data-tag-error]", "至少保留一个条件组");
        removeGroup.closest("[data-rule-group]").remove();
        ruleGroupsNode.querySelectorAll("[data-condition-group-title]").forEach(function (title, index) { title.textContent = "条件组 " + (index + 1); });
      }
    });
    root.querySelector("[data-add-group]").addEventListener("click", function () {
      ruleGroupsNode.appendChild(createRuleConditionGroup({ logic: "AND", conditions: [{}] }, ruleGroupsNode.querySelectorAll("[data-rule-group]").length));
    });

    root.querySelector("[data-group-tag-options]").addEventListener("change", function (event) {
      if (!event.target.matches("[data-group-tag-check]")) return;
      var id = event.target.value;
      if (event.target.checked && groupDraftTagIds.indexOf(id) === -1) groupDraftTagIds.push(id);
      if (!event.target.checked) groupDraftTagIds = groupDraftTagIds.filter(function (item) { return item !== id; });
      renderGroupTagPicker();
      var replacement = Array.from(root.querySelectorAll("[data-group-tag-check]")).find(function (input) { return input.value === id; });
      if (replacement) replacement.focus();
    });
    root.querySelector("[data-group-tag-search]").addEventListener("input", renderGroupTagPicker);
    root.querySelector("[data-group-tag-order]").addEventListener("click", function (event) {
      var button = event.target.closest("[data-action]");
      if (!button) return;
      var index = groupDraftTagIds.indexOf(button.dataset.id);
      if (button.dataset.action === "move-group-tag-up" && index > 0) {
        groupDraftTagIds.splice(index - 1, 0, groupDraftTagIds.splice(index, 1)[0]);
      } else if (button.dataset.action === "move-group-tag-down" && index >= 0 && index < groupDraftTagIds.length - 1) {
        groupDraftTagIds.splice(index + 1, 0, groupDraftTagIds.splice(index, 1)[0]);
      } else if (button.dataset.action === "remove-group-tag") {
        groupDraftTagIds = groupDraftTagIds.filter(function (id) { return id !== button.dataset.id; });
      }
      renderGroupTagPicker();
    });
    root.querySelector("[data-create-rule-tag-in-group]").addEventListener("click", function () {
      returnToGroupAfterTag = true;
      hideModal(groupModal);
      openTagModal("automatic");
    });

    root.querySelector("[data-tag-rows]").addEventListener("click", function (event) {
      var button = event.target.closest("[data-action]");
      if (!button) return;
      var tag = store.getTags().find(function (item) { return item.id === button.dataset.id; });
      if (!tag) return;
      if (button.dataset.action === "view-tag") openTagDetail(tag);
      if (button.dataset.action === "edit-tag") openTagModal(tag.type, tag);
      if (button.dataset.action === "delete-tag") openConfirmation("tag", tag);
      if (button.dataset.action === "toggle-tag") openConfirmation("toggle-tag", tag);
    });
    root.querySelector("[data-group-rows]").addEventListener("click", function (event) {
      var button = event.target.closest("[data-action]");
      if (!button) return;
      var group = allGroups().find(function (item) { return item.id === button.dataset.id; });
      if (!group) return;
      if (button.dataset.action === "group-tags") openGroupDetail(group);
      if (button.dataset.action === "edit-group") openGroupModal(group.type, group);
      if (button.dataset.action === "add-manual-in-group") openTagModal("manual", null, group.id);
      if (button.dataset.action === "delete-group") openConfirmation("group", group);
    });

    root.querySelector("[data-confirm-delete]").addEventListener("click", function () {
      if (!pendingAction) return;
      try {
        var message = "已删除";
        if (pendingAction.kind === "tag") {
          store.deleteTag(pendingAction.id);
        } else if (pendingAction.kind === "toggle-tag") {
          var tag = store.getTags().find(function (item) { return item.id === pendingAction.id; });
          if (!tag) throw new Error("标签不存在");
          if (pendingAction.enabled && validateRuleGroups(tag.ruleGroups || [])) throw new Error("请先补齐规则条件，再启用标签");
          store.updateTag(tag.id, { enabled: pendingAction.enabled });
          message = pendingAction.enabled ? "规则标签已启用" : "规则标签已停用";
        } else if (pendingAction.kind === "group") {
          store.deleteGroup(pendingAction.id);
        }
        hideModal(deleteModal);
        pendingAction = null;
        renderAll();
        showFeedback(message);
      } catch (error) {
        showFormError("[data-confirm-error]", error.message || "操作失败");
      }
    });

    function closeDialog(modal) {
      if (modal === mapModal) {
        returnFromFieldMap();
        return;
      }
      hideModal(modal);
      if (modal === tagModal) {
        editingTagId = "";
        if (returnToGroupAfterTag) {
          returnToGroupAfterTag = false;
          showModal(groupModal);
        }
      }
      if (modal === deleteModal) pendingAction = null;
      if (modal === groupModal) editingGroupId = "";
    }

    root.querySelectorAll("[data-close-modal]").forEach(function (button) {
      button.addEventListener("click", function () {
        closeDialog(button.closest(".tag-modal-mask"));
      });
    });
    root.querySelectorAll(".tag-modal-mask").forEach(function (modal) {
      modal.addEventListener("click", function (event) {
        if (event.target === modal) closeDialog(modal);
      });
      modal.addEventListener("keydown", function (event) {
        if (event.key === "Escape") {
          event.preventDefault();
          closeDialog(modal);
        }
      });
    });

    window.addEventListener("storage", function (event) {
      if (!event.key || event.key.indexOf("business-user-tag") === 0) {
        store.refresh();
        renderAll();
      }
    });

    fillSelect(root.querySelector("[data-filter-event]"), eventOptions, "全部事件", "");
    setTagType("automatic");
    setGroupType("rule");
    setBusinessType("activity");
    renderFieldMap();
    setView(new URLSearchParams(window.location.search).get("view") === "mapping" ? "mapping" : "tags");
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
}());
