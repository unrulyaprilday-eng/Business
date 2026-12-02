(function () {
  var storageKey = "business.balanceShortagePopupConfig.v1";
  var defaults = {
    enabled: true,
    balanceLimit: 20,
    tiers: [
      {
        threshold: 0,
        title: "游戏余额不足",
        description: "当前可用余额不足，请充值后继续游戏。",
        buttonText: "立即充值",
        rechargeAmount: 10,
        route: "direct"
      },
      {
        threshold: 100,
        title: "继续游戏",
        description: "余额不足，充值后即可继续游戏。",
        buttonText: "前往充值",
        rechargeAmount: 100,
        route: "system"
      },
      {
        threshold: 500,
        title: "余额不足",
        description: "请补充余额后继续本局游戏。",
        buttonText: "立即充值",
        rechargeAmount: 500,
        route: "direct"
      }
    ]
  };
  var page = document.querySelector(".balance-config-page");
  var tierRows = document.querySelector("[data-tier-rows]");
  var pageMessage = document.querySelector("[data-page-message]");
  var triggerError = document.querySelector("[data-trigger-error]");
  var tierError = document.querySelector("[data-tier-error]");
  var config;
  var editingIndex = null;

  if (!page || !tierRows || !pageMessage || !triggerError || !tierError) return;
  config = loadConfig();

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

  function normalizeConfig(value) {
    if (!value || typeof value !== "object") return copy(defaults);
    var sourceTiers = Array.isArray(value.tiers) ? value.tiers : [];
    var tiers = sourceTiers.filter(function (tier) {
      return tier && typeof tier === "object";
    }).map(function (tier) {
      var threshold = normalizeAmount(tier.threshold, 0);
      return {
        threshold: threshold,
        title: String(tier.title || ""),
        description: String(tier.description || ""),
        buttonText: String(tier.buttonText || ""),
        rechargeAmount: Math.max(0.01, normalizeAmount(tier.rechargeAmount, threshold || 10)),
        route: tier.route === "system" ? "system" : "direct"
      };
    }).filter(function (tier) {
      return tier.threshold >= 0;
    }).sort(function (left, right) {
      return left.threshold - right.threshold;
    });

    if (tiers.length === 0 || tiers[0].threshold !== 0) return copy(defaults);
    return {
      enabled: value.enabled !== false,
      balanceLimit: Math.max(0, normalizeAmount(value.balanceLimit, defaults.balanceLimit)),
      tiers: tiers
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

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (character) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      }[character];
    });
  }

  function formatAmount(value) {
    return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)));
  }

  function routeLabel(route) {
    return route === "system" ? "系统充值面板" : "直充面板";
  }

  function routeDescription(route) {
    return route === "system" ? "系统充值：拉起系统的充值面板" : "直充：直接拉起充值面板";
  }

  function setMessage(message, isError) {
    pageMessage.textContent = message;
    pageMessage.classList.toggle("is-error", Boolean(isError));
    pageMessage.hidden = !message;
  }

  function renderSettings() {
    page.querySelector("[data-view-enabled]").textContent = config.enabled ? "已启用" : "已停用";
    page.querySelector("[data-view-enabled]").classList.toggle("is-disabled", !config.enabled);
    page.querySelector("[data-view-balance]").textContent = formatAmount(config.balanceLimit);
  }

  function renderTiers() {
    tierRows.innerHTML = config.tiers.map(function (tier, index) {
      var defaultText = tier.threshold === 0 ? "默认档，包含未充值用户" : "按最高满足门槛命中";
      var actions = [
        '<button class="text-button" type="button" data-tier-action="preview" data-index="' + index + '">预览</button>',
        '<button class="text-button" type="button" data-tier-action="edit" data-index="' + index + '">编辑</button>'
      ];
      if (tier.threshold !== 0) {
        actions.push('<button class="text-button danger" type="button" data-tier-action="delete" data-index="' + index + '">删除</button>');
      }

      return [
        "<tr>",
        '<td><strong class="threshold">≥ ', formatAmount(tier.threshold), "</strong><small>", defaultText, "</small></td>",
        "<td>", escapeHtml(tier.title), "</td>",
        '<td class="description-cell" title="', escapeHtml(tier.description), '">', escapeHtml(tier.description), "</td>",
        '<td><span class="route-tag ', tier.route === "system" ? "system" : "direct", '">', escapeHtml(routeLabel(tier.route)), "</span></td>",
        "<td>", formatAmount(tier.rechargeAmount), "</td>",
        '<td><span class="row-actions">', actions.join(""), "</span></td>",
        "</tr>"
      ].join("");
    }).join("");
  }

  function render() {
    renderSettings();
    renderTiers();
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

  function openModal(id) {
    var modal = document.querySelector('[data-cl-modal="' + id + '"]');
    if (modal) modal.hidden = false;
    document.body.classList.add("cl-modal-open");
  }

  function closeModal(id) {
    var modal = document.querySelector('[data-cl-modal="' + id + '"]');
    if (modal) modal.hidden = true;
    document.body.classList.remove("cl-modal-open");
  }

  function openTriggerEditor() {
    document.querySelector("#triggerEnabled").checked = config.enabled;
    document.querySelector("#balanceLimitInput").value = formatAmount(config.balanceLimit);
    triggerError.textContent = "";
    triggerError.hidden = true;
    openModal("triggerDialog");
  }

  function saveTrigger() {
    var balanceValue = document.querySelector("#balanceLimitInput").value.trim();
    var balanceLimit = balanceValue === "" ? NaN : Number(balanceValue);
    if (!isValidAmountInput(balanceValue) || !Number.isFinite(balanceLimit) || balanceLimit < 0) {
      triggerError.textContent = "余额触发上限须为大于等于 0 且最多保留两位小数的数字。";
      triggerError.hidden = false;
      return;
    }

    var nextConfig = copy(config);
    nextConfig.enabled = document.querySelector("#triggerEnabled").checked;
    nextConfig.balanceLimit = balanceLimit;
    if (!persistConfig(nextConfig)) {
      triggerError.textContent = "保存失败，请重试。";
      triggerError.hidden = false;
      return;
    }
    closeModal("triggerDialog");
    setMessage("触发条件已保存。", false);
  }

  function setTierForm(tier, index) {
    editingIndex = index;
    document.querySelector("#tierDialogTitle").textContent = index === null ? "添加档位" : "编辑档位";
    var thresholdInput = document.querySelector("#tierThreshold");
    thresholdInput.value = tier ? formatAmount(tier.threshold) : "";
    thresholdInput.readOnly = Boolean(tier && tier.threshold === 0);
    document.querySelector("#tierTitle").value = tier ? tier.title : "";
    document.querySelector("#tierDescription").value = tier ? tier.description : "";
    document.querySelector("#tierButtonText").value = tier ? tier.buttonText : "立即充值";
    document.querySelector("#tierRechargeAmount").value = tier ? formatAmount(tier.rechargeAmount) : "";
    document.querySelectorAll('input[name="rechargeRoute"]').forEach(function (input) {
      input.checked = input.value === (tier ? tier.route : "direct");
    });
    tierError.textContent = "";
    tierError.hidden = true;
  }

  function openTierEditor(index) {
    var tier = index === null ? null : config.tiers[index];
    if (index === null) {
      var lastThreshold = config.tiers.length ? config.tiers[config.tiers.length - 1].threshold : 0;
      setTierForm({
        threshold: lastThreshold + 100,
        title: "",
        description: "",
        buttonText: "立即充值",
        rechargeAmount: lastThreshold + 100,
        route: "direct"
      }, null);
    } else {
      setTierForm(tier, index);
    }
    openModal("tierDialog");
    document.querySelector("#tierThreshold").focus();
  }

  function validateTier(tier, thresholdValue, rechargeAmountValue) {
    if (!isValidAmountInput(thresholdValue) || !Number.isFinite(tier.threshold) || tier.threshold < 0) {
      return "充值金额门槛须为大于等于 0 且最多保留两位小数的数字。";
    }
    if (!isValidAmountInput(rechargeAmountValue) || !Number.isFinite(tier.rechargeAmount) || tier.rechargeAmount <= 0) {
      return "默认充值金额须大于 0 且最多保留两位小数。";
    }
    if (editingIndex !== null && config.tiers[editingIndex].threshold === 0 && tier.threshold !== 0) {
      return "默认档门槛固定为 0，不能修改。";
    }
    if (config.tiers.some(function (item, index) {
      return index !== editingIndex && item.threshold === tier.threshold;
    })) return "充值金额门槛不能重复。";
    if (!tier.title) return "请填写弹窗标题。";
    if (!tier.description) return "请填写弹窗说明。";
    if (!tier.buttonText) return "请填写充值按钮文案。";
    if (!tier.route) return "请选择充值打开方式。";
    return "";
  }

  function saveTier() {
    var thresholdValue = document.querySelector("#tierThreshold").value.trim();
    var rechargeAmountValue = document.querySelector("#tierRechargeAmount").value.trim();
    var routeInput = document.querySelector('input[name="rechargeRoute"]:checked');
    var tier = {
      threshold: thresholdValue === "" ? NaN : Number(thresholdValue),
      title: document.querySelector("#tierTitle").value.trim(),
      description: document.querySelector("#tierDescription").value.trim(),
      buttonText: document.querySelector("#tierButtonText").value.trim(),
      rechargeAmount: rechargeAmountValue === "" ? NaN : Number(rechargeAmountValue),
      route: routeInput ? routeInput.value : ""
    };
    var error = validateTier(tier, thresholdValue, rechargeAmountValue);
    if (error) {
      tierError.textContent = error;
      tierError.hidden = false;
      return;
    }

    var nextConfig = copy(config);
    if (editingIndex === null) nextConfig.tiers.push(tier);
    else nextConfig.tiers[editingIndex] = tier;
    nextConfig.tiers.sort(function (left, right) {
      return left.threshold - right.threshold;
    });
    if (!persistConfig(nextConfig)) {
      tierError.textContent = "保存失败，请重试。";
      tierError.hidden = false;
      return;
    }
    closeModal("tierDialog");
    setMessage("档位已保存。", false);
  }

  function previewTier(index) {
    var tier = config.tiers[index];
    if (!tier) return;
    page.querySelector("[data-preview-title]").textContent = tier.title;
    page.querySelector("[data-preview-description]").textContent = tier.description;
    page.querySelector("[data-preview-amount]").textContent = formatAmount(tier.rechargeAmount);
    page.querySelector("[data-preview-button]").textContent = tier.buttonText;
    page.querySelector("[data-preview-route]").textContent = routeDescription(tier.route);
    openModal("tierPreview");
  }

  function deleteTier(index) {
    var tier = config.tiers[index];
    if (!tier || tier.threshold === 0) return;
    if (!window.confirm("确定删除充值金额门槛 ≥ " + formatAmount(tier.threshold) + " 的档位吗？")) return;
    var nextConfig = copy(config);
    nextConfig.tiers.splice(index, 1);
    if (!persistConfig(nextConfig)) {
      setMessage("删除失败，请重试。", true);
      return;
    }
    setMessage("档位已删除。", false);
  }

  document.addEventListener("click", function (event) {
    var action = event.target.closest("[data-action]");
    if (action) {
      if (action.dataset.action === "edit-trigger") {
        openTriggerEditor();
      } else if (action.dataset.action === "save-trigger") {
        saveTrigger();
      } else if (action.dataset.action === "add-tier") {
        openTierEditor(null);
      } else if (action.dataset.action === "save-tier") {
        saveTier();
      }
      return;
    }

    var tierAction = event.target.closest("[data-tier-action]");
    if (!tierAction) return;
    var index = Number(tierAction.dataset.index);
    if (tierAction.dataset.tierAction === "preview") {
      previewTier(index);
    } else if (tierAction.dataset.tierAction === "edit") {
      openTierEditor(index);
    } else if (tierAction.dataset.tierAction === "delete") {
      deleteTier(index);
    }
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") {
      document.querySelectorAll(".cl-modal-layer:not([hidden])").forEach(function (modal) {
        modal.hidden = true;
      });
      document.body.classList.remove("cl-modal-open");
    }
  });

  render();
})();
