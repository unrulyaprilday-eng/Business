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
  var fieldsByEvent = {
    register: [
      { value: "register_time", label: "注册时间", type: "date" },
      { value: "days_since_register", label: "距注册天数", type: "number" },
      { value: "channel_code", label: "渠道编码", type: "text" },
      { value: "register_method", label: "注册方式", type: "enum", choices: [{ value: "web", label: "网页" }, { value: "app", label: "APP" }, { value: "third_party", label: "第三方" }] },
      { value: "device_type", label: "注册设备", type: "enum", choices: [{ value: "desktop", label: "电脑" }, { value: "mobile", label: "手机" }, { value: "tablet", label: "平板" }] },
      { value: "invite_code", label: "邀请码", type: "text" }
    ],
    login: [
      { value: "login_count", label: "登录次数", type: "number" },
      { value: "last_login_time", label: "最近登录时间", type: "date" },
      { value: "last_login_ip", label: "最近登录IP", type: "text" },
      { value: "device_count", label: "登录设备数", type: "number" },
      { value: "device_type", label: "最近登录设备", type: "enum", choices: [{ value: "desktop", label: "电脑" }, { value: "mobile", label: "手机" }, { value: "tablet", label: "平板" }] }
    ],
    bet: [
      { value: "bet_count", label: "投注次数", type: "number" },
      { value: "bet_amount", label: "投注金额", type: "number" },
      { value: "valid_bet", label: "有效投注", type: "number" },
      { value: "max_single_bet", label: "单笔最高投注", type: "number" },
      { value: "game_type", label: "游戏类型", type: "enum", choices: [{ value: "slot", label: "老虎机" }, { value: "live", label: "真人" }, { value: "sport", label: "体育" }, { value: "fish", label: "捕鱼" }] },
      { value: "game_name", label: "游戏名称", type: "text" }
    ],
    deposit: [
      { value: "deposit_count", label: "充值次数", type: "number" },
      { value: "deposit_amount", label: "充值金额", type: "number" },
      { value: "max_single_deposit", label: "单笔最高充值", type: "number" },
      { value: "first_deposit_time", label: "首次充值时间", type: "date" },
      { value: "latest_deposit_time", label: "最近充值时间", type: "date" },
      { value: "deposit_channel", label: "充值渠道", type: "enum", choices: [{ value: "online", label: "线上" }, { value: "offline", label: "线下" }, { value: "third_party", label: "第三方" }] }
    ],
    withdraw: [
      { value: "withdraw_count", label: "提现次数", type: "number" },
      { value: "withdraw_amount", label: "提现金额", type: "number" },
      { value: "withdraw_success_rate", label: "提现成功率", type: "number" },
      { value: "latest_withdraw_time", label: "最近提现时间", type: "date" },
      { value: "withdraw_status", label: "最近提现状态", type: "enum", choices: [{ value: "success", label: "成功" }, { value: "pending", label: "处理中" }, { value: "failed", label: "失败" }] }
    ],
    campaign: [
      { value: "participation_count", label: "参与次数", type: "number" },
      { value: "reward_amount", label: "领取奖励金额", type: "number" },
      { value: "campaign_name", label: "活动名称", type: "text" },
      { value: "latest_participation_time", label: "最近参与时间", type: "date" },
      { value: "campaign_status", label: "活动参与状态", type: "enum", choices: [{ value: "participating", label: "参与中" }, { value: "completed", label: "已完成" }, { value: "expired", label: "已过期" }] }
    ],
    ledger: [
      { value: "ledger_count", label: "账变次数", type: "number" },
      { value: "ledger_amount", label: "变动金额", type: "number" },
      { value: "ledger_type", label: "账变类型", type: "enum", choices: [{ value: "deposit", label: "充值" }, { value: "withdraw", label: "提现" }, { value: "bet", label: "投注" }, { value: "reward", label: "奖励" }] },
      { value: "latest_ledger_time", label: "最近账变时间", type: "date" },
      { value: "ledger_direction", label: "变动方向", type: "enum", choices: [{ value: "in", label: "增加" }, { value: "out", label: "减少" }] }
    ],
    vip: [
      { value: "vip_level", label: "VIP等级", type: "number" },
      { value: "vip_experience", label: "VIP经验值", type: "number" },
      { value: "vip_upgrade_count", label: "VIP升级次数", type: "number" },
      { value: "vip_upgrade_time", label: "最近升级时间", type: "date" }
    ]
  };
  var ranges = [
    { value: "all", label: "累计" }, { value: "24h", label: "近24小时" }, { value: "7d", label: "近7天" },
    { value: "30d", label: "近30天" }, { value: "90d", label: "近90天" }, { value: "latest", label: "最近一次" },
    { value: "custom", label: "自定义时间" }
  ];
  var operatorsByType = {
    number: [{ value: ">", label: "大于 (>)" }, { value: ">=", label: "大于等于 (>=)" }, { value: "=", label: "等于 (=)" }, { value: "<=", label: "小于等于 (<=)" }, { value: "<", label: "小于 (<)" }],
    date: [{ value: ">", label: "晚于" }, { value: ">=", label: "晚于或等于" }, { value: "=", label: "等于" }, { value: "<=", label: "早于或等于" }, { value: "<", label: "早于" }, { value: "between", label: "介于" }],
    text: [{ value: "=", label: "等于" }, { value: "!=", label: "不等于" }, { value: "contains", label: "包含" }, { value: "not_contains", label: "不包含" }],
    enum: [{ value: "=", label: "等于" }, { value: "!=", label: "不等于" }]
  };

  function init() {
    var tableBody = document.querySelector("[data-tag-rows]");
    var emptyState = document.querySelector("[data-tag-empty]");
    var addModal = document.querySelector('[data-modal="add-tag"]');
    var deleteModal = document.querySelector('[data-modal="delete-tag"]');
    var addForm = document.querySelector("[data-tag-form]");
    var nameInput = document.querySelector("[data-tag-name]");
    var colorInput = document.querySelector("[data-tag-color]");
    var feedback = document.querySelector("[data-feedback]");
    var automaticFields = document.querySelector("[data-automatic-fields]");
    var typeChoice = document.querySelector("[data-tag-type-choice]");
    var ruleGroupsNode = document.querySelector("[data-rule-groups]");
    var groupTemplate = ruleGroupsNode && ruleGroupsNode.querySelector("[data-rule-group]");
    var conditionTemplate = groupTemplate && groupTemplate.querySelector("[data-rule-condition]");
    var typeFilter = document.querySelector("[data-tag-type-filter]");
    var editId = "";
    var pendingDeleteId = "";

    if (!tableBody || !addModal || !deleteModal || !addForm || !window.MemberTagStore || !groupTemplate || !conditionTemplate) return;

    function showFeedback(message) {
      feedback.textContent = message;
      feedback.hidden = false;
      window.clearTimeout(showFeedback.timer);
      showFeedback.timer = window.setTimeout(function () { feedback.hidden = true; }, 2600);
    }

    function showModalError(message) {
      var errorNode = document.querySelector("[data-modal-error]");
      if (!errorNode) return;
      errorNode.textContent = message;
      errorNode.hidden = !message;
    }

    function closeModal(modal) {
      modal.hidden = true;
    }

    function addOptions(select, options, placeholder, selectedValue) {
      select.textContent = "";
      var placeholderOption = document.createElement("option");
      placeholderOption.value = "";
      placeholderOption.textContent = placeholder;
      select.appendChild(placeholderOption);
      options.forEach(function (option) {
        var node = document.createElement("option");
        node.value = option.value;
        node.textContent = option.label;
        select.appendChild(node);
      });
      select.value = selectedValue || "";
    }

    function getFieldDefinition(eventType, fieldKey) {
      return (fieldsByEvent[eventType] || []).find(function (field) { return field.value === fieldKey; }) || null;
    }

    function usesTimeRange(eventType, field) {
      if (!field || field.type === "date" || eventType === "register") return false;
      return !(eventType === "vip" && (field.value === "vip_level" || field.value === "vip_experience"));
    }

    function renderConditionValue(row, field, operator, value, valueEnd) {
      var oldControl = row.querySelector("[data-condition-value]");
      var control = document.createElement(field && field.type === "enum" ? "select" : "input");
      control.setAttribute("data-condition-value", "");
      if (field && field.type === "enum") {
        addOptions(control, field.choices || [], "请选择条件值", value);
      } else {
        control.type = field && field.type === "number" ? "number" : field && field.type === "date" ? "datetime-local" : "text";
        if (control.type === "number") control.step = "any";
        control.placeholder = field ? "请输入条件值" : "请先选择条件字段";
        control.value = value == null ? "" : String(value);
      }
      oldControl.replaceWith(control);
      var endControl = row.querySelector("[data-condition-value-end]");
      var showEnd = !!(field && field.type === "date" && operator === "between");
      row.querySelector("[data-condition-value-controls]").classList.toggle("is-range", showEnd);
      endControl.hidden = !showEnd;
      endControl.value = showEnd && valueEnd ? String(valueEnd) : "";
      row.querySelector("[data-value-separator]").hidden = !showEnd;
    }

    function refreshFieldControls(row, condition) {
      var eventSelect = row.querySelector("[data-condition-event]");
      var fieldSelect = row.querySelector("[data-condition-field]");
      var field = getFieldDefinition(eventSelect.value, fieldSelect.value);
      var operatorSelect = row.querySelector("[data-condition-operator]");
      var operatorValue = condition && condition.operator ? condition.operator : "";
      var value = condition && condition.value != null ? condition.value : "";
      addOptions(operatorSelect, field ? operatorsByType[field.type] || [] : [], field ? "请选择运算符" : "请先选择条件字段", operatorValue);
      renderConditionValue(row, field, operatorSelect.value, value, condition && condition.valueEnd);
      var rangeField = row.querySelector("[data-condition-range-field]");
      var hasTimeRange = usesTimeRange(eventSelect.value, field);
      rangeField.hidden = !hasTimeRange;
      row.querySelector("[data-no-range]").hidden = hasTimeRange;
      if (!hasTimeRange) row.querySelector("[data-condition-range]").value = "";
    }

    function refreshFieldOptions(row, selectedField, condition) {
      var eventSelect = row.querySelector("[data-condition-event]");
      var fieldSelect = row.querySelector("[data-condition-field]");
      var eventFields = fieldsByEvent[eventSelect.value] || [];
      addOptions(fieldSelect, eventFields, "请选择条件字段", selectedField || "");
      refreshFieldControls(row, condition);
    }

    function setCustomDateRange(row, condition) {
      var dateRange = row.querySelector("[data-condition-date-range]");
      var showDates = !row.querySelector("[data-condition-range-field]").hidden && row.querySelector("[data-condition-range]").value === "custom";
      dateRange.hidden = !showDates;
      row.querySelector("[data-condition-start]").value = condition && condition.startDate || "";
      row.querySelector("[data-condition-end]").value = condition && condition.endDate || "";
    }

    function createConditionRow(condition) {
      var data = condition || {};
      var row = conditionTemplate.cloneNode(true);
      row.dataset.legacyNegate = data.negate === true ? "true" : "false";
      row.querySelector("[data-condition-event]").value = data.eventType || "";
      row.querySelector("[data-condition-range]").value = data.statRange || "";
      refreshFieldOptions(row, data.eventField || "", data);
      setCustomDateRange(row, data);
      return row;
    }

    function createRuleGroup(group, index) {
      var node = groupTemplate.cloneNode(true);
      node.querySelector("[data-group-title]").textContent = "条件组 " + (index + 1);
      var list = node.querySelector("[data-condition-list]");
      list.textContent = "";
      var conditions = group && Array.isArray(group.conditions) && group.conditions.length ? group.conditions : [{}];
      var logic = group && ["AND", "OR", "NOT_AND", "NOT_OR"].indexOf(group.logic) !== -1 ? group.logic : "AND";
      var allNegated = conditions.length > 0 && conditions.every(function (condition) { return condition && condition.negate === true; });
      if (allNegated && (logic === "AND" || logic === "OR")) {
        logic = logic === "AND" ? "NOT_OR" : "NOT_AND";
        conditions = conditions.map(function (condition) { return Object.assign({}, condition, { negate: false }); });
      }
      node.querySelector("[data-group-logic]").value = logic;
      conditions.forEach(function (condition) { list.appendChild(createConditionRow(condition)); });
      return node;
    }

    function renderRuleGroups(groups) {
      var safeGroups = Array.isArray(groups) && groups.length ? groups : [{ logic: "AND", conditions: [{}] }];
      ruleGroupsNode.textContent = "";
      safeGroups.forEach(function (group, index) { ruleGroupsNode.appendChild(createRuleGroup(group, index)); });
    }

    function setTagMode(type) {
      var isAutomatic = type === "automatic";
      automaticFields.hidden = !isAutomatic;
      automaticFields.disabled = !isAutomatic;
      typeChoice.querySelectorAll("[data-tag-mode]").forEach(function (button) {
        button.classList.toggle("is-active", button.getAttribute("data-tag-mode") === type);
        button.setAttribute("aria-pressed", button.getAttribute("data-tag-mode") === type ? "true" : "false");
      });
      addForm.dataset.tagType = isAutomatic ? "automatic" : "manual";
      showModalError("");
    }

    function resetModal() {
      editId = "";
      addForm.reset();
      document.querySelector("[data-modal-title]").textContent = "新增标签";
      typeChoice.hidden = false;
      colorInput.value = "#1683ff";
      var enabledInput = addForm.querySelector('input[name="tagEnabled"][value="true"]');
      if (enabledInput) enabledInput.checked = true;
      renderRuleGroups([]);
      setTagMode("manual");
      showModalError("");
    }

    function editTag(tag) {
      editId = tag.id;
      document.querySelector("[data-modal-title]").textContent = "编辑标签";
      typeChoice.hidden = true;
      nameInput.value = tag.name;
      colorInput.value = tag.color || "#1683ff";
      setTagMode(tag.type);
      var enabledInput = addForm.querySelector('input[name="tagEnabled"][value="' + (tag.enabled ? "true" : "false") + '"]');
      if (enabledInput) enabledInput.checked = true;
      document.querySelector("[data-tag-exit-hours]").value = tag.exitHours || "";
      document.querySelector("[data-tag-description]").value = tag.description || "";
      renderRuleGroups(tag.ruleGroups);
      showModalError("");
      addModal.hidden = false;
      nameInput.focus();
    }

    function readRuleGroups() {
      return Array.prototype.map.call(ruleGroupsNode.querySelectorAll("[data-rule-group]"), function (group) {
        return {
          logic: group.querySelector("[data-group-logic]").value,
          conditions: Array.prototype.map.call(group.querySelectorAll("[data-rule-condition]"), function (row) {
            return {
              eventType: row.querySelector("[data-condition-event]").value,
              eventField: row.querySelector("[data-condition-field]").value,
              statRange: row.querySelector("[data-condition-range]").value,
              operator: row.querySelector("[data-condition-operator]").value,
              value: row.querySelector("[data-condition-value]").value.trim(),
              valueEnd: row.querySelector("[data-condition-value-end]").value,
              negate: row.dataset.legacyNegate === "true",
              startDate: row.querySelector("[data-condition-start]").value,
              endDate: row.querySelector("[data-condition-end]").value
            };
          })
        };
      });
    }

    function validateRuleGroups(groups) {
      if (!groups.length) return "请至少添加一个条件组";
      for (var groupIndex = 0; groupIndex < groups.length; groupIndex += 1) {
        var conditions = groups[groupIndex].conditions;
        if (!conditions.length) return "每个条件组至少保留一个条件";
        for (var conditionIndex = 0; conditionIndex < conditions.length; conditionIndex += 1) {
          var condition = conditions[conditionIndex];
          var field = getFieldDefinition(condition.eventType, condition.eventField);
          var rangeRequired = usesTimeRange(condition.eventType, field);
          var dateBetween = field && field.type === "date" && condition.operator === "between";
          if (!condition.eventType || !field || (rangeRequired && !condition.statRange) || !condition.operator || !(operatorsByType[field.type] || []).some(function (item) { return item.value === condition.operator; }) || condition.value === "" || (dateBetween && !condition.valueEnd)) {
            return "请补全条件组 " + (groupIndex + 1) + " 中的事件、字段、范围、运算符和条件值";
          }
          if (dateBetween && condition.value > condition.valueEnd) {
            return "条件组 " + (groupIndex + 1) + " 的日期开始值不能晚于结束值";
          }
          if (rangeRequired && condition.statRange === "custom" && (!condition.startDate || !condition.endDate || condition.startDate > condition.endDate)) {
            return "请为条件组 " + (groupIndex + 1) + " 选择有效的开始和结束时间";
          }
        }
      }
      return "";
    }

    function eventLabel(value) {
      var event = eventOptions.find(function (item) { return item.value === value; });
      return event ? event.label : "事件";
    }

    function fieldLabel(eventType, fieldValue) {
      var field = (fieldsByEvent[eventType] || []).find(function (item) { return item.value === fieldValue; });
      return field ? field.label : fieldValue;
    }

    function rangeLabel(value) {
      var range = ranges.find(function (item) { return item.value === value; });
      return range ? range.label : "";
    }

    function usesOrInGroup(logic) {
      return logic === "OR" || logic === "NOT_OR";
    }

    function isNegatedGroup(logic) {
      return logic === "NOT_AND" || logic === "NOT_OR";
    }

    function operatorLabel(condition) {
      var field = getFieldDefinition(condition.eventType, condition.eventField);
      var operator = field && (operatorsByType[field.type] || []).find(function (item) { return item.value === condition.operator; });
      return operator ? operator.label : condition.operator;
    }

    function getRuleSummary(tag) {
      var groups = tag.ruleGroups || [];
      if (!groups.length) return "待配置条件";
      var summaries = groups.map(function (group) {
        var conditions = group.conditions || [];
        var logic = ["AND", "OR", "NOT_AND", "NOT_OR"].indexOf(group.logic) !== -1 ? group.logic : "AND";
        var summary = conditions.map(function (condition) {
          if (!condition.eventType || !condition.eventField) return "待配置条件";
          var field = getFieldDefinition(condition.eventType, condition.eventField);
          var itemSummary = (condition.negate ? "NOT " : "") + eventLabel(condition.eventType) + " · " + fieldLabel(condition.eventType, condition.eventField);
          if (usesTimeRange(condition.eventType, field)) {
            itemSummary += " · " + rangeLabel(condition.statRange);
            if (condition.statRange === "custom") itemSummary += " " + (condition.startDate || "?") + " 至 " + (condition.endDate || "?");
          }
          itemSummary += " " + operatorLabel(condition) + " " + condition.value;
          if (condition.operator === "between") itemSummary += " 至 " + (condition.valueEnd || "?");
          return itemSummary;
        }).join(usesOrInGroup(logic) ? " OR " : " AND ");
        return (isNegatedGroup(logic) ? "NOT (" : "") + summary + (isNegatedGroup(logic) ? ")" : "");
      });
      return summaries.slice(0, 2).join("；") + (summaries.length > 2 ? "；另有 " + (summaries.length - 2) + " 组" : "");
    }

    function render() {
      var tags = window.MemberTagStore.getTags();
      var typeValue = typeFilter ? typeFilter.value : "";
      var visibleTags = tags.filter(function (tag) { return !typeValue || tag.type === typeValue; });
      tableBody.textContent = "";
      emptyState.hidden = visibleTags.length > 0;
      visibleTags.forEach(function (tag, index) {
        var row = document.createElement("tr");
        var numberCell = document.createElement("td");
        var nameCell = document.createElement("td");
        var typeCell = document.createElement("td");
        var ruleCell = document.createElement("td");
        var countCell = document.createElement("td");
        var statusCell = document.createElement("td");
        var actionCell = document.createElement("td");
        var colorDot = document.createElement("span");
        var typeBadge = document.createElement("span");
        var statusBadge = document.createElement("span");
        var editButton = document.createElement("button");
        var deleteButton = document.createElement("button");

        numberCell.textContent = String(index + 1);
        colorDot.className = "tag-color-dot";
        colorDot.style.backgroundColor = tag.color;
        colorDot.setAttribute("aria-label", "标签颜色");
        nameCell.appendChild(colorDot);
        nameCell.appendChild(document.createTextNode(tag.name));
        typeBadge.className = "tag-type-badge " + (tag.type === "automatic" ? "is-automatic" : "is-manual");
        typeBadge.textContent = tag.type === "automatic" ? "自动标签" : "手动标签";
        typeCell.appendChild(typeBadge);
        ruleCell.className = tag.type === "automatic" ? "tag-rule-summary" : "tag-manual-summary";
        ruleCell.textContent = tag.type === "automatic" ? getRuleSummary(tag) : "手动维护";
        ruleCell.title = ruleCell.textContent;
        countCell.textContent = tag.type === "automatic" ? "—" : String(window.MemberTagStore.countAssignments(tag.id));
        statusBadge.className = "tag-status-badge " + (tag.enabled ? "is-enabled" : "is-disabled");
        statusBadge.textContent = tag.enabled ? "启用" : "停用";
        statusCell.appendChild(statusBadge);
        editButton.type = "button";
        editButton.className = "text-action";
        editButton.textContent = "编辑";
        editButton.setAttribute("data-edit-tag", tag.id);
        deleteButton.type = "button";
        deleteButton.className = "text-action danger-action";
        deleteButton.textContent = "删除";
        deleteButton.setAttribute("data-delete-tag", tag.id);
        actionCell.appendChild(editButton);
        actionCell.appendChild(deleteButton);
        row.appendChild(numberCell);
        row.appendChild(nameCell);
        row.appendChild(typeCell);
        row.appendChild(ruleCell);
        row.appendChild(countCell);
        row.appendChild(statusCell);
        row.appendChild(actionCell);
        tableBody.appendChild(row);
      });
    }

    document.querySelector("[data-open-add]").addEventListener("click", function () {
      resetModal();
      addModal.hidden = false;
      nameInput.focus();
    });

    addForm.addEventListener("submit", function (event) {
      event.preventDefault();
      var name = nameInput.value.trim();
      if (!name) {
        showModalError("请输入标签名称");
        nameInput.focus();
        return;
      }
      var type = addForm.dataset.tagType || "manual";
      var settings = { type: type };
      if (type === "automatic") {
        var exitHours = document.querySelector("[data-tag-exit-hours]").value.trim();
        var groups = readRuleGroups();
        var ruleError = validateRuleGroups(groups);
        if (exitHours && (!Number.isFinite(Number(exitHours)) || Number(exitHours) <= 0)) {
          showModalError("退出时间需填写大于 0 的小时数");
          return;
        }
        if (ruleError) {
          showModalError(ruleError);
          return;
        }
        settings = {
          type: "automatic",
          enabled: addForm.querySelector('input[name="tagEnabled"]:checked').value === "true",
          exitHours: exitHours,
          description: document.querySelector("[data-tag-description]").value.trim(),
          ruleGroups: groups
        };
      }
      try {
        if (editId) window.MemberTagStore.updateTag(editId, { name: name, color: colorInput.value, enabled: settings.enabled, exitHours: settings.exitHours, description: settings.description, ruleGroups: settings.ruleGroups });
        else window.MemberTagStore.createTag(name, colorInput.value, settings);
        closeModal(addModal);
        render();
        showFeedback(editId ? "标签已更新" : "标签已添加");
        editId = "";
      } catch (error) {
        showModalError(error.message || "保存失败，请检查填写内容");
      }
    });

    tableBody.addEventListener("click", function (event) {
      var editButton = event.target.closest("[data-edit-tag]");
      if (editButton) {
        var editTagData = window.MemberTagStore.getTags().find(function (tag) { return tag.id === editButton.getAttribute("data-edit-tag"); });
        if (editTagData) editTag(editTagData);
        return;
      }
      var deleteButton = event.target.closest("[data-delete-tag]");
      if (!deleteButton) return;
      pendingDeleteId = deleteButton.getAttribute("data-delete-tag");
      var tag = window.MemberTagStore.getTags().find(function (item) { return item.id === pendingDeleteId; });
      document.querySelector("[data-delete-name]").textContent = tag ? tag.name : "该标签";
      deleteModal.hidden = false;
    });

    document.querySelector("[data-confirm-delete]").addEventListener("click", function () {
      if (!pendingDeleteId) return;
      window.MemberTagStore.deleteTag(pendingDeleteId);
      pendingDeleteId = "";
      closeModal(deleteModal);
      render();
      showFeedback("标签已删除，关联会员的标签已同步移除");
    });

    document.querySelectorAll("[data-close-modal]").forEach(function (button) {
      button.addEventListener("click", function () {
        closeModal(button.closest(".tag-modal-mask"));
        pendingDeleteId = "";
        editId = "";
        showModalError("");
      });
    });

    [addModal, deleteModal].forEach(function (modal) {
      modal.addEventListener("click", function (event) {
        if (event.target === modal) {
          closeModal(modal);
          pendingDeleteId = "";
          editId = "";
          showModalError("");
        }
      });
    });

    typeChoice.addEventListener("click", function (event) {
      var button = event.target.closest("[data-tag-mode]");
      if (button) setTagMode(button.getAttribute("data-tag-mode"));
    });

    ruleGroupsNode.addEventListener("change", function (event) {
      var row = event.target.closest("[data-rule-condition]");
      if (row && event.target.matches("[data-condition-event]")) {
        row.querySelector("[data-condition-range]").value = "";
        refreshFieldOptions(row, "", {});
        setCustomDateRange(row, {});
      } else if (row && event.target.matches("[data-condition-field]")) {
        row.querySelector("[data-condition-range]").value = "";
        refreshFieldControls(row, {});
        setCustomDateRange(row, {});
      } else if (row && event.target.matches("[data-condition-operator]")) {
        refreshFieldControls(row, {
          operator: event.target.value,
          value: row.querySelector("[data-condition-value]").value,
          valueEnd: row.querySelector("[data-condition-value-end]").value
        });
      } else if (row && event.target.matches("[data-condition-range]")) {
        setCustomDateRange(row, {
          startDate: row.querySelector("[data-condition-start]").value,
          endDate: row.querySelector("[data-condition-end]").value
        });
      }
      showModalError("");
    });

    ruleGroupsNode.addEventListener("input", function () { showModalError(""); });

    ruleGroupsNode.addEventListener("click", function (event) {
      var addCondition = event.target.closest("[data-add-condition]");
      if (addCondition) {
        addCondition.closest("[data-rule-group]").querySelector("[data-condition-list]").appendChild(createConditionRow({}));
        return;
      }
      var removeCondition = event.target.closest("[data-remove-condition]");
      if (removeCondition) {
        var conditionList = removeCondition.closest("[data-condition-list]");
        if (conditionList.querySelectorAll("[data-rule-condition]").length > 1) removeCondition.closest("[data-rule-condition]").remove();
        else showModalError("每个条件组至少保留一个条件");
        return;
      }
      var removeGroup = event.target.closest("[data-remove-group]");
      if (removeGroup) {
        if (ruleGroupsNode.querySelectorAll("[data-rule-group]").length > 1) {
          removeGroup.closest("[data-rule-group]").remove();
          ruleGroupsNode.querySelectorAll("[data-group-title]").forEach(function (title, index) { title.textContent = "条件组 " + (index + 1); });
        } else showModalError("至少保留一个条件组");
      }
    });

    document.querySelector("[data-add-group]").addEventListener("click", function () {
      ruleGroupsNode.appendChild(createRuleGroup({ logic: "AND", conditions: [{}] }, ruleGroupsNode.querySelectorAll("[data-rule-group]").length));
    });

    if (typeFilter) typeFilter.addEventListener("change", render);
    render();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
}());
