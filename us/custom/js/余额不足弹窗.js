(function () {
  var storageKey = "business.balanceShortagePopupConfig.v1";
  var defaults = {
    enabled: true,
    balanceLimit: 20,
    shortageCopy: {
      title: "余额不足",
      description: "余额不足，请充值后继续游戏。",
      closeButtonText: "关闭",
      rechargeButtonText: "立即充值"
    },
    tiers: [
      { threshold: 0, rechargeAmount: 10 },
      { threshold: 100, rechargeAmount: 100 },
      { threshold: 500, rechargeAmount: 500 }
    ],
    overlimit: {
      enabled: true,
      threshold: 10000,
      scenes: ["lobby_enter", "in_game"],
      title: "余额过高",
      description: "你的余额过高，继续前请先提现。",
      closeButtonText: "关闭",
      withdrawButtonText: "提现"
    }
  };

  var page = document.querySelector(".balance-config-page");
  var tierRows = document.querySelector("[data-tier-rows]");
  var pageMessage = document.querySelector("[data-page-message]");
  var shortageSaveError = document.querySelector("[data-shortage-save-error]");
  var tierError = document.querySelector("[data-tier-error]");
  var overlimitError = document.querySelector("[data-overlimit-error]");
  var shortagePanel = document.querySelector('[data-cl-tab-panel="shortage"]');
  var overlimitPanel = document.querySelector('[data-cl-tab-panel="overlimit"]');

  var config;
  var shortageDraft = null;
  var editingIndex = null;
  var activeTab = "shortage";
  var isShortageEditing = false;
  var isOverlimitEditing = false;

  if (
    !page || !tierRows || !pageMessage || !shortageSaveError ||
    !tierError || !overlimitError || !shortagePanel || !overlimitPanel
  ) return;

  function copy(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function finiteNumber(value, fallback) {
    var number = Number(value);
    return Number.isFinite(number) ? number : fallback;
  }

  function isValidAmountInput(value) {
    return /^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(String(value).trim());
  }

  function normalizeAmount(value, fallback) {
    var number = finiteNumber(value, fallback);
    return Number(number.toFixed(2));
  }

  function normalizeShortageCopy(value, legacyTiers) {
    var source = value && typeof value === "object" ? value : {};
    var legacy = Array.isArray(legacyTiers) && legacyTiers[0] && typeof legacyTiers[0] === "object"
      ? legacyTiers[0]
      : {};
    return {
      title: String(source.title || legacy.title || defaults.shortageCopy.title),
      description: String(source.description || legacy.description || defaults.shortageCopy.description),
      closeButtonText: String(source.closeButtonText || legacy.closeButtonText || defaults.shortageCopy.closeButtonText),
      rechargeButtonText: String(source.rechargeButtonText || legacy.buttonText || defaults.shortageCopy.rechargeButtonText)
    };
  }

  function normalizeOverlimit(value, balanceLimit) {
    var source = value && typeof value === "object" ? value : {};
    var threshold = normalizeAmount(source.threshold, defaults.overlimit.threshold);
    if (threshold <= balanceLimit) {
      threshold = Math.max(defaults.overlimit.threshold, Number((balanceLimit + 100).toFixed(2)));
    }
    return {
      enabled: source.enabled !== false,
      threshold: threshold,
      scenes: defaults.overlimit.scenes.slice(),
      title: String(source.title || defaults.overlimit.title),
      description: String(source.description || defaults.overlimit.description),
      closeButtonText: String(source.closeButtonText || defaults.overlimit.closeButtonText),
      withdrawButtonText: String(source.withdrawButtonText || defaults.overlimit.withdrawButtonText)
    };
  }

  function normalizeConfig(value) {
    if (!value || typeof value !== "object") return copy(defaults);
    var sourceTiers = Array.isArray(value.tiers) ? value.tiers : [];
    var tiers = sourceTiers.filter(function (tier) {
      return tier && typeof tier === "object";
    }).map(function (tier) {
      var threshold = normalizeAmount(tier.threshold, 0);
      return {
        threshold: threshold,
        rechargeAmount: Math.max(0.01, normalizeAmount(tier.rechargeAmount, threshold || 10))
      };
    }).filter(function (tier) {
      return tier.threshold >= 0;
    }).sort(function (left, right) {
      return left.threshold - right.threshold;
    });

    if (tiers.length === 0 || tiers[0].threshold !== 0) {
      tiers = copy(defaults.tiers);
    }

    var balanceLimit = Math.max(0, normalizeAmount(value.balanceLimit, defaults.balanceLimit));
    return {
      enabled: value.enabled !== false,
      balanceLimit: balanceLimit,
      shortageCopy: normalizeShortageCopy(value.shortageCopy, sourceTiers),
      tiers: tiers,
      overlimit: normalizeOverlimit(value.overlimit, balanceLimit)
    };
  }

  function loadConfig() {
    try {
      var stored = window.localStorage.getItem(storageKey);
      return stored ? normalizeConfig(JSON.parse(stored)) : copy(defaults);
    } catch (error) {
      return copy(defaults);
    }
  }

  config = loadConfig();

  function formatAmount(value) {
    return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)));
  }

  function setMessage(message, isError) {
    pageMessage.textContent = message;
    pageMessage.classList.toggle("is-error", Boolean(isError));
    pageMessage.hidden = !message;
  }

  function setErrorBox(element, message) {
    element.textContent = message;
    element.hidden = !message;
  }

  function setSwitchLabel(node, enabled) {
    node.textContent = enabled ? "启用" : "停用";
    node.classList.toggle("is-disabled", !enabled);
  }

  function renderPopupPreview(prefix, data, fallback) {
    page.querySelector("[data-" + prefix + "-preview-title]").textContent = data.title || fallback.title;
    page.querySelector("[data-" + prefix + "-preview-description]").textContent = data.description || fallback.description;
    page.querySelector("[data-" + prefix + "-preview-close]").textContent = data.closeButtonText || fallback.closeButtonText;
    page.querySelector("[data-" + prefix + "-preview-primary]").textContent = data.primaryButtonText || fallback.primaryButtonText;
  }

  function validatePopupCopy(data, primaryLabel) {
    if (!data.title) return "请填写弹窗标题。";
    if (!data.closeButtonText) return "请填写关闭按钮文案。";
    if (!data.primaryButtonText) return "请填写" + primaryLabel + "。";
    if (!data.description) return "请填写弹窗文本。";
    return "";
  }

  function syncShortageUiState() {
    var disabled = !isShortageEditing;
    document.querySelector("#triggerEnabled").disabled = disabled;
    document.querySelector("#balanceLimitInput").disabled = disabled;
    document.querySelector("#shortageTitle").disabled = disabled;
    document.querySelector("#shortageCloseText").disabled = disabled;
    document.querySelector("#shortageRechargeText").disabled = disabled;
    document.querySelector("#shortageDescription").disabled = disabled;
    page.querySelector('[data-action="edit-shortage-config"]').hidden = isShortageEditing;
    page.querySelector('[data-action="cancel-shortage-config"]').hidden = disabled;
    page.querySelector('[data-action="save-shortage-config"]').hidden = disabled;
    page.querySelector('[data-action="add-tier"]').hidden = disabled;
  }

  function fillShortageForm(source) {
    var shortage = source || config;
    var copyData = shortage.shortageCopy;
    document.querySelector("#triggerEnabled").checked = shortage.enabled;
    document.querySelector("#balanceLimitInput").value = formatAmount(shortage.balanceLimit);
    setSwitchLabel(page.querySelector("[data-view-enabled]"), shortage.enabled);
    page.querySelectorAll("[data-shortage-limit-ref]").forEach(function (node) {
      node.textContent = formatAmount(shortage.balanceLimit);
    });
    document.querySelector("#shortageTitle").value = copyData.title;
    document.querySelector("#shortageCloseText").value = copyData.closeButtonText;
    document.querySelector("#shortageRechargeText").value = copyData.rechargeButtonText;
    document.querySelector("#shortageDescription").value = copyData.description;
    renderShortagePreview(copyData);
    renderTiers(shortage.tiers, isShortageEditing);
  }

  function readShortageCopyDraft() {
    return {
      title: document.querySelector("#shortageTitle").value.trim(),
      closeButtonText: document.querySelector("#shortageCloseText").value.trim(),
      rechargeButtonText: document.querySelector("#shortageRechargeText").value.trim(),
      description: document.querySelector("#shortageDescription").value.trim()
    };
  }

  function renderShortagePreview(source) {
    var data = source || config.shortageCopy;
    renderPopupPreview("shortage", {
      title: data.title,
      description: data.description,
      closeButtonText: data.closeButtonText,
      primaryButtonText: data.rechargeButtonText
    }, {
      title: defaults.shortageCopy.title,
      description: defaults.shortageCopy.description,
      closeButtonText: defaults.shortageCopy.closeButtonText,
      primaryButtonText: defaults.shortageCopy.rechargeButtonText
    });
  }

  function renderTiers(tiers, editable) {
    tierRows.innerHTML = tiers.map(function (tier, index) {
      var threshold = Number(tier.threshold);
      var isDefault = String(tier.threshold).trim() !== "" && threshold === 0;
      var defaultText = isDefault ? "未充值用户适用" : "满足门槛后命中";
      var thresholdCell = editable
        ? '<input class="cl-input tier-input tier-threshold-input" type="number" min="0" step="0.01" value="' + String(tier.threshold) + '" aria-label="档位门槛"' + (isDefault ? " readonly" : "") + "><small>" + defaultText + "</small>"
        : '<strong class="threshold">≥ ' + formatAmount(threshold) + "</strong><small>" + defaultText + "</small>";
      var rechargeCell = editable
        ? '<input class="cl-input tier-input tier-recharge-input" type="number" min="0.01" step="0.01" value="' + String(tier.rechargeAmount) + '" aria-label="预填金额">'
        : formatAmount(Number(tier.rechargeAmount));
      var actions = editable && !isDefault
        ? '<button class="text-button danger" type="button" data-tier-action="delete" data-index="' + index + '">删除</button>'
        : '<span class="row-muted">—</span>';

      return [
        "<tr>",
        "<td>", thresholdCell, "</td>",
        "<td>", rechargeCell, "</td>",
        '<td><span class="row-actions">', actions, "</span></td>",
        "</tr>"
      ].join("");
    }).join("");
  }

  function fillOverlimitForm() {
    var overlimit = config.overlimit;
    document.querySelector("#overlimitEnabled").checked = overlimit.enabled;
    setSwitchLabel(page.querySelector("[data-overlimit-view-enabled]"), overlimit.enabled);
    document.querySelector("#overlimitThresholdInput").value = formatAmount(overlimit.threshold);
    document.querySelector("#overlimitTitle").value = overlimit.title;
    document.querySelector("#overlimitCloseText").value = overlimit.closeButtonText;
    document.querySelector("#overlimitWithdrawText").value = overlimit.withdrawButtonText;
    document.querySelector("#overlimitDescription").value = overlimit.description;
  }

  function renderOverlimitPreview(source) {
    var data = source || config.overlimit;
    renderPopupPreview("overlimit", {
      title: data.title,
      description: data.description,
      closeButtonText: data.closeButtonText,
      primaryButtonText: data.withdrawButtonText
    }, {
      title: defaults.overlimit.title,
      description: defaults.overlimit.description,
      closeButtonText: defaults.overlimit.closeButtonText,
      primaryButtonText: defaults.overlimit.withdrawButtonText
    });
  }

  function syncOverlimitUiState() {
    var disabled = !isOverlimitEditing;

    document.querySelector("#overlimitEnabled").disabled = disabled;
    document.querySelector("#overlimitThresholdInput").disabled = disabled;
    document.querySelector("#overlimitTitle").disabled = disabled;
    document.querySelector("#overlimitCloseText").disabled = disabled;
    document.querySelector("#overlimitWithdrawText").disabled = disabled;
    document.querySelector("#overlimitDescription").disabled = disabled;

    page.querySelector('[data-action="edit-overlimit"]').hidden = isOverlimitEditing;
    page.querySelector('[data-action="cancel-overlimit"]').hidden = disabled;
    page.querySelector('[data-action="save-overlimit"]').hidden = disabled;
  }

  function render() {
    if (!isShortageEditing) fillShortageForm(config);
    syncShortageUiState();
    if (!isOverlimitEditing) {
      fillOverlimitForm();
      renderOverlimitPreview(config.overlimit);
    }
    syncOverlimitUiState();
  }

  function persistConfig(nextConfig) {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(nextConfig));
      config = normalizeConfig(nextConfig);
      render();
      return true;
    } catch (error) {
      return false;
    }
  }

  function enterShortageConfigEdit() {
    setMessage("", false);
    setErrorBox(shortageSaveError, "");
    setErrorBox(tierError, "");
    shortageDraft = copy(config);
    isShortageEditing = true;
    fillShortageForm(shortageDraft);
    syncShortageUiState();
    document.querySelector("#balanceLimitInput").focus();
  }

  function cancelShortageConfigEdit() {
    isShortageEditing = false;
    shortageDraft = null;
    setErrorBox(shortageSaveError, "");
    setErrorBox(tierError, "");
    fillShortageForm(config);
    syncShortageUiState();
  }

  function validateShortageDraft(balanceRaw, copyDraft) {
    var balanceLimit = balanceRaw === "" ? NaN : Number(balanceRaw);
    if (!isValidAmountInput(balanceRaw) || !Number.isFinite(balanceLimit) || balanceLimit < 0) {
      return "余额不足金额限制须 ≥ 0，且最多两位小数。";
    }
    if (balanceLimit >= config.overlimit.threshold) {
      return "余额不足金额限制须小于全局余额过高拦截阈值（" + formatAmount(config.overlimit.threshold) + "）。";
    }
    var copyError = validatePopupCopy({
      title: copyDraft.title,
      closeButtonText: copyDraft.closeButtonText,
      primaryButtonText: copyDraft.rechargeButtonText,
      description: copyDraft.description
    }, "充值按钮文案");
    if (copyError) return copyError;

    return "";
  }

  function readTierDraft() {
    return Array.prototype.map.call(tierRows.querySelectorAll("tr"), function (row) {
      return {
        threshold: row.querySelector(".tier-threshold-input").value.trim(),
        rechargeAmount: row.querySelector(".tier-recharge-input").value.trim()
      };
    });
  }

  function validateTierDraft(tiers) {
    var defaultCount = tiers.filter(function (tier) {
      return tier.threshold !== "" && Number(tier.threshold) === 0;
    }).length;
    if (defaultCount !== 1) return "充值档位必须且只能包含一个门槛为 0 的默认档。";

    var thresholds = [];
    for (var index = 0; index < tiers.length; index += 1) {
      var tier = tiers[index];
      var threshold = tier.threshold === "" ? NaN : Number(tier.threshold);
      var rechargeAmount = tier.rechargeAmount === "" ? NaN : Number(tier.rechargeAmount);
      if (!isValidAmountInput(tier.threshold) || !Number.isFinite(threshold) || threshold < 0) {
        return "第 " + (index + 1) + " 行充值门槛须 ≥ 0，且最多两位小数。";
      }
      if (!isValidAmountInput(tier.rechargeAmount) || !Number.isFinite(rechargeAmount) || rechargeAmount <= 0) {
        return "第 " + (index + 1) + " 行预填金额须大于 0，且最多两位小数。";
      }
      if (thresholds.indexOf(threshold) !== -1) return "充值门槛不能重复。";
      thresholds.push(threshold);
    }
    return "";
  }

  function saveShortageConfig() {
    var balanceRaw = document.querySelector("#balanceLimitInput").value.trim();
    var copyDraft = readShortageCopyDraft();
    var tierInputs = readTierDraft();
    setErrorBox(shortageSaveError, "");
    setErrorBox(tierError, "");
    var tierValidationError = validateTierDraft(tierInputs);
    if (tierValidationError) {
      setErrorBox(tierError, tierValidationError);
      return;
    }
    var error = validateShortageDraft(balanceRaw, copyDraft);
    if (error) {
      setErrorBox(shortageSaveError, error);
      return;
    }

    var nextConfig = copy(config);
    nextConfig.enabled = document.querySelector("#triggerEnabled").checked;
    nextConfig.balanceLimit = Number(balanceRaw);
    nextConfig.shortageCopy = copyDraft;
    nextConfig.tiers = tierInputs.map(function (tier) {
      return { threshold: Number(tier.threshold), rechargeAmount: Number(tier.rechargeAmount) };
    }).sort(function (left, right) {
      return left.threshold - right.threshold;
    });
    var savedDraft = copy(shortageDraft);
    savedDraft.tiers = copy(nextConfig.tiers);
    isShortageEditing = false;
    shortageDraft = null;
    if (!persistConfig(nextConfig)) {
      isShortageEditing = true;
      shortageDraft = savedDraft;
      syncShortageUiState();
      setErrorBox(shortageSaveError, "保存失败，请重试。");
      return;
    }
    setErrorBox(shortageSaveError, "");
    setMessage("余额不足提醒配置已保存。", false);
  }

  function addTier() {
    if (!isShortageEditing || !shortageDraft) return;
    var tiers = readTierDraft();
    var maximum = tiers.reduce(function (value, tier) {
      var threshold = Number(tier.threshold);
      return Number.isFinite(threshold) ? Math.max(value, threshold) : value;
    }, 0);
    var nextThreshold = maximum + 100;
    tiers.push({ threshold: String(nextThreshold), rechargeAmount: String(nextThreshold) });
    renderTiers(tiers, true);
    setErrorBox(tierError, "");
    setErrorBox(shortageSaveError, "");
    tierRows.querySelector("tr:last-child .tier-threshold-input").focus();
  }

  function readOverlimitDraft() {
    var thresholdRaw = document.querySelector("#overlimitThresholdInput").value.trim();
    return {
      thresholdRaw: thresholdRaw,
      data: {
        enabled: document.querySelector("#overlimitEnabled").checked,
        threshold: thresholdRaw === "" ? NaN : Number(thresholdRaw),
        scenes: defaults.overlimit.scenes.slice(),
        title: document.querySelector("#overlimitTitle").value.trim(),
        description: document.querySelector("#overlimitDescription").value.trim(),
        closeButtonText: document.querySelector("#overlimitCloseText").value.trim(),
        withdrawButtonText: document.querySelector("#overlimitWithdrawText").value.trim()
      }
    };
  }

  function enterOverlimitEdit() {
    setMessage("", false);
    setErrorBox(overlimitError, "");
    fillOverlimitForm();
    isOverlimitEditing = true;
    syncOverlimitUiState();
    renderOverlimitPreview(config.overlimit);
  }

  function cancelOverlimitEdit() {
    setErrorBox(overlimitError, "");
    fillOverlimitForm();
    isOverlimitEditing = false;
    syncOverlimitUiState();
    renderOverlimitPreview(config.overlimit);
  }

  function validateOverlimit(draft) {
    var data = draft.data;
    if (!isValidAmountInput(draft.thresholdRaw) || !Number.isFinite(data.threshold) || data.threshold <= 0) {
      return "金额限制须大于 0，且最多两位小数。";
    }
    if (data.threshold <= config.balanceLimit) {
      return "金额限制须大于余额不足金额限制（" + formatAmount(config.balanceLimit) + "）。";
    }
    return validatePopupCopy({
      title: data.title,
      closeButtonText: data.closeButtonText,
      primaryButtonText: data.withdrawButtonText,
      description: data.description
    }, "提现按钮文案");
  }

  function saveOverlimit() {
    var draft = readOverlimitDraft();
    var error = validateOverlimit(draft);
    if (error) {
      setErrorBox(overlimitError, error);
      return;
    }

    var nextConfig = copy(config);
    nextConfig.overlimit = draft.data;
    isOverlimitEditing = false;
    if (!persistConfig(nextConfig)) {
      isOverlimitEditing = true;
      syncOverlimitUiState();
      setErrorBox(overlimitError, "保存失败，请重试。");
      return;
    }

    setErrorBox(overlimitError, "");
    setMessage("余额过高拦截配置已保存。", false);
  }

  function deleteTier(index) {
    if (!isShortageEditing || !shortageDraft) return;
    var tiers = readTierDraft();
    var tier = tiers[index];
    if (!tier || Number(tier.threshold) === 0) return;
    if (!window.confirm("确定删除充值金额门槛 ≥ " + tier.threshold + " 的档位吗？")) return;
    tiers.splice(index, 1);
    renderTiers(tiers, true);
    setErrorBox(tierError, "");
    setErrorBox(shortageSaveError, "");
  }

  document.querySelector("#triggerEnabled").addEventListener("change", function (event) {
    setSwitchLabel(page.querySelector("[data-view-enabled]"), event.target.checked);
  });

  function handleShortageDraftChange(event) {
    if (!isShortageEditing) return;
    if (event.target.id === "triggerEnabled") {
      setSwitchLabel(page.querySelector("[data-view-enabled]"), event.target.checked);
    }
    if (event.target.id === "balanceLimitInput") {
      page.querySelectorAll("[data-shortage-limit-ref]").forEach(function (node) {
        node.textContent = event.target.value || "—";
      });
    }
    if (event.target.closest("[data-tier-rows]")) {
      setErrorBox(tierError, "");
      setErrorBox(shortageSaveError, "");
    }
    if (event.target.closest(".copy-config-block")) renderShortagePreview(readShortageCopyDraft());
  }

  shortagePanel.addEventListener("input", handleShortageDraftChange);
  shortagePanel.addEventListener("change", handleShortageDraftChange);

  function handleOverlimitDraftChange() {
    if (!isOverlimitEditing) return;
    var draft = readOverlimitDraft();
    setSwitchLabel(page.querySelector("[data-overlimit-view-enabled]"), draft.data.enabled);
    renderOverlimitPreview(draft.data);
  }

  overlimitPanel.addEventListener("input", handleOverlimitDraftChange);
  overlimitPanel.addEventListener("change", handleOverlimitDraftChange);

  // Guard before the component library's target listeners hide a draft's controls.
  document.addEventListener("click", function (event) {
    var tab = event.target.closest("[data-cl-tab][data-cl-tab-group]");
    if (!tab) return;
    var group = tab.getAttribute("data-cl-tab-group");
    var next = tab.getAttribute("data-cl-tab");
    var blocked = group === "balancePopupTabs" &&
      ((isShortageEditing && next !== "shortage") || (isOverlimitEditing && next !== "overlimit"));
    blocked = blocked || (group === "overlimitViews" && isOverlimitEditing && next !== "config");
    if (!blocked) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    setMessage("请先保存或取消当前配置，再切换视图。", true);
  }, true);

  document.addEventListener("click", function (event) {
    var viewTab = event.target.closest('[data-cl-tab-group="overlimitViews"][data-cl-tab]');
    if (viewTab) {
      page.querySelectorAll('[data-cl-tab-group="overlimitViews"][data-cl-tab]').forEach(function (item) {
        item.setAttribute("aria-selected", item === viewTab ? "true" : "false");
      });
      setMessage("", false);
      return;
    }
    var tab = event.target.closest('[data-cl-tab-group="balancePopupTabs"][data-cl-tab]');
    if (tab) {
      var nextTab = tab.getAttribute("data-cl-tab") || "shortage";
      activeTab = nextTab;
      page.querySelectorAll('[data-cl-tab-group="balancePopupTabs"][data-cl-tab]').forEach(function (item) {
        item.setAttribute("aria-selected", item === tab ? "true" : "false");
      });
      setMessage("", false);
      syncOverlimitUiState();
      return;
    }

    var action = event.target.closest("[data-action]");
    if (action) {
      var name = action.dataset.action;
      if (name === "edit-shortage-config") enterShortageConfigEdit();
      else if (name === "cancel-shortage-config") cancelShortageConfigEdit();
      else if (name === "save-shortage-config") saveShortageConfig();
      else if (name === "add-tier") addTier();
      else if (name === "edit-overlimit") enterOverlimitEdit();
      else if (name === "cancel-overlimit") cancelOverlimitEdit();
      else if (name === "save-overlimit") saveOverlimit();
      return;
    }

    var tierAction = event.target.closest("[data-tier-action]");
    if (!tierAction) return;
    var index = Number(tierAction.dataset.index);
    if (tierAction.dataset.tierAction === "delete") deleteTier(index);
  });

  render();
})();
