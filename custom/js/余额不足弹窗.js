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
        route: "direct"
      },
      {
        threshold: 100,
        title: "继续游戏",
        description: "余额不足，充值后即可继续游戏。",
        buttonText: "前往充值",
        route: "system"
      },
      {
        threshold: 500,
        title: "余额不足",
        description: "请补充余额后继续本局游戏。",
        buttonText: "立即充值",
        route: "direct"
      }
    ]
  };
  var page = document.querySelector(".balance-config-page");
  var tierRows = document.querySelector("[data-tier-rows]");
  var balanceInput = document.querySelector("[data-balance-input]");
  var pageMessage = document.querySelector("[data-page-message]");
  var balanceError = document.querySelector("[data-balance-error]");
  var tierError = document.querySelector("[data-tier-error]");
  var savedConfig;
  var draft;
  var editingIndex = null;

  if (!page || !tierRows || !balanceInput || !pageMessage || !balanceError || !tierError) return;
  savedConfig = loadConfig();
  draft = copy(savedConfig);

  function copy(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function finiteNumber(value, fallback) {
    var number = Number(value);
    return Number.isFinite(number) ? number : fallback;
  }

  function normalizeConfig(value) {
    if (!value || typeof value !== "object") return copy(defaults);
    var sourceTiers = Array.isArray(value.tiers) ? value.tiers : [];
    var tiers = sourceTiers.map(function (tier) {
      return {
        threshold: finiteNumber(tier.threshold, 0),
        title: String(tier.title || ""),
        description: String(tier.description || ""),
        buttonText: String(tier.buttonText || ""),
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
      balanceLimit: Math.max(0, finiteNumber(value.balanceLimit, defaults.balanceLimit)),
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
    var status = page.querySelector("[data-view-enabled]");
    var switchButton = page.querySelector("[data-action='toggle-enabled']");
    var viewBalance = page.querySelector("[data-view-balance]");
    status.textContent = draft.enabled ? "已启用" : "已停用";
    status.classList.toggle("is-disabled", !draft.enabled);
    switchButton.classList.toggle("is-on", draft.enabled);
    switchButton.setAttribute("aria-pressed", String(draft.enabled));
    switchButton.setAttribute("aria-label", draft.enabled ? "停用弹窗" : "启用弹窗");
    viewBalance.textContent = formatAmount(draft.balanceLimit);
    if (!page.classList.contains("is-editing")) {
      balanceInput.value = formatAmount(draft.balanceLimit);
    }
  }

  function renderTiers() {
    tierRows.innerHTML = draft.tiers.map(function (tier, index) {
      var defaultText = index === 0 ? "默认档，包含未充值用户" : "按最高满足门槛命中";
      var actions = [
        '<button class="text-button" type="button" data-tier-action="preview" data-index="' + index + '" data-cl-modal-open="tierPreview">预览</button>',
        '<span class="edit-row-actions" data-edit-actions hidden>',
        '<button class="text-button" type="button" data-tier-action="edit" data-index="' + index + '">编辑</button>'
      ];
      if (tier.threshold !== 0) {
        actions.push('<button class="text-button danger" type="button" data-tier-action="delete" data-index="' + index + '">删除</button>');
      }
      actions.push("</span>");

      return [
        "<tr>",
        '<td><strong class="threshold">≥ ', formatAmount(tier.threshold), "</strong><small>", defaultText, "</small></td>",
        "<td>", escapeHtml(tier.title), "</td>",
        '<td class="description-cell" title="', escapeHtml(tier.description), '">', escapeHtml(tier.description), "</td>",
        '<td><span class="route-tag ', tier.route === "system" ? "system" : "direct", '">', escapeHtml(routeLabel(tier.route)), "</span></td>",
        '<td><span class="row-actions">', actions.join(""), "</span></td>",
        "</tr>"
      ].join("");
    }).join("");

    page.querySelectorAll("[data-edit-actions]").forEach(function (actions) {
      actions.hidden = !page.classList.contains("is-editing");
    });
  }

  function render() {
    page.classList.remove("is-editing");
    renderSettings();
    renderTiers();
    page.querySelector("[data-save-bar]").hidden = true;
    page.querySelector("[data-action='edit-config']").hidden = false;
    page.querySelector("[data-action='toggle-enabled']").hidden = true;
    balanceInput.hidden = true;
    page.querySelector("[data-view-enabled]").hidden = false;
    page.querySelector("[data-view-balance]").hidden = false;
    page.querySelector("[data-action='add-tier']").hidden = true;
    balanceError.hidden = true;
    setMessage("", false);
  }

  function startEditing() {
    draft = copy(savedConfig);
    page.classList.add("is-editing");
    page.querySelector("[data-save-bar]").hidden = false;
    page.querySelector("[data-action='edit-config']").hidden = true;
    page.querySelector("[data-action='toggle-enabled']").hidden = false;
    balanceInput.hidden = false;
    page.querySelector("[data-view-enabled]").hidden = true;
    page.querySelector("[data-view-balance]").hidden = true;
    page.querySelector("[data-action='add-tier']").hidden = false;
    balanceInput.value = formatAmount(draft.balanceLimit);
    renderSettings();
    renderTiers();
    setMessage("", false);
  }

  function closeModal(id) {
    var modal = document.querySelector('[data-cl-modal="' + id + '"]');
    if (modal) modal.hidden = true;
    document.body.classList.remove("cl-modal-open");
  }

  function openModal(id) {
    var modal = document.querySelector('[data-cl-modal="' + id + '"]');
    if (modal) modal.hidden = false;
    document.body.classList.add("cl-modal-open");
  }

  function setTierForm(tier, index) {
    editingIndex = index;
    document.querySelector("#tierDialogTitle").textContent = index === null ? "添加档位" : "编辑档位";
    document.querySelector("#tierThreshold").value = tier ? formatAmount(tier.threshold) : "";
    document.querySelector("#tierTitle").value = tier ? tier.title : "";
    document.querySelector("#tierDescription").value = tier ? tier.description : "";
    document.querySelector("#tierButtonText").value = tier ? tier.buttonText : "立即充值";
    document.querySelectorAll('input[name="rechargeRoute"]').forEach(function (input) {
      input.checked = input.value === (tier ? tier.route : "direct");
    });
    tierError.hidden = true;
    tierError.textContent = "";
  }

  function openTierEditor(index) {
    var tier = index === null ? null : draft.tiers[index];
    if (index === null) {
      var lastThreshold = draft.tiers.length ? draft.tiers[draft.tiers.length - 1].threshold : 0;
      setTierForm({
        threshold: lastThreshold + 100,
        title: "",
        description: "",
        buttonText: "立即充值",
        route: "direct"
      }, null);
    } else {
      setTierForm(tier, index);
    }
    openModal("tierDialog");
    document.querySelector("#tierThreshold").focus();
  }

  function validateTier(tier) {
    if (!Number.isFinite(tier.threshold) || tier.threshold < 0) return "请输入不小于 0 的充值金额门槛。";
    if (editingIndex !== null && draft.tiers.some(function (item, index) {
      return index !== editingIndex && item.threshold === tier.threshold;
    })) return "充值金额门槛不能重复。";
    if (editingIndex === null && draft.tiers.some(function (item) {
      return item.threshold === tier.threshold;
    })) return "充值金额门槛不能重复。";
    if (!tier.title.trim()) return "请填写弹窗标题。";
    if (!tier.description.trim()) return "请填写弹窗说明。";
    if (!tier.buttonText.trim()) return "请填写充值按钮文案。";
    if (!tier.route) return "请选择充值打开方式。";
    return "";
  }

  function saveTier() {
    var thresholdValue = document.querySelector("#tierThreshold").value.trim();
    var routeInput = document.querySelector('input[name="rechargeRoute"]:checked');
    var tier = {
      threshold: thresholdValue === "" ? NaN : Number(thresholdValue),
      title: document.querySelector("#tierTitle").value.trim(),
      description: document.querySelector("#tierDescription").value.trim(),
      buttonText: document.querySelector("#tierButtonText").value.trim(),
      route: routeInput ? routeInput.value : ""
    };
    var error = validateTier(tier);
    if (error) {
      tierError.textContent = error;
      tierError.hidden = false;
      return;
    }
    if (editingIndex === null) draft.tiers.push(tier);
    else draft.tiers[editingIndex] = tier;
    draft.tiers.sort(function (left, right) {
      return left.threshold - right.threshold;
    });
    closeModal("tierDialog");
    renderTiers();
    setMessage("", false);
  }

  function previewTier(index) {
    var tier = draft.tiers[index];
    if (!tier) return;
    page.querySelector("[data-preview-title]").textContent = tier.title;
    page.querySelector("[data-preview-description]").textContent = tier.description;
    page.querySelector("[data-preview-button]").textContent = tier.buttonText;
    page.querySelector("[data-preview-route]").textContent = routeDescription(tier.route);
    openModal("tierPreview");
  }

  function saveConfig() {
    var balanceValue = balanceInput.value.trim();
    var balanceLimit = balanceValue === "" ? NaN : Number(balanceValue);
    var thresholds = draft.tiers.map(function (tier) {
      return tier.threshold;
    });
    var sortedThresholds = thresholds.slice().sort(function (left, right) {
      return left - right;
    });
    var error = "";

    if (!Number.isFinite(balanceLimit) || balanceLimit < 0) {
      error = "余额触发上限必须是大于等于 0 的数字。";
    } else if (sortedThresholds.length === 0 || sortedThresholds[0] !== 0) {
      error = "必须保留上次充值金额门槛为 0 的默认档。";
    } else if (new Set(thresholds).size !== thresholds.length) {
      error = "充值金额门槛不能重复。";
    }

    if (error) {
      balanceError.textContent = error;
      balanceError.hidden = false;
      setMessage("", false);
      return;
    }

    draft.balanceLimit = balanceLimit;
    draft.tiers.sort(function (left, right) {
      return left.threshold - right.threshold;
    });
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(draft));
      savedConfig = copy(draft);
      render();
      setMessage("配置已保存。", false);
    } catch (storageError) {
      setMessage("保存失败，当前编辑内容仍保留。", true);
    }
  }

  document.addEventListener("click", function (event) {
    var action = event.target.closest("[data-action]");
    if (action) {
      var actionName = action.dataset.action;
      if (actionName === "edit-config") {
        startEditing();
      } else if (actionName === "toggle-enabled") {
        draft.enabled = !draft.enabled;
        renderSettings();
      } else if (actionName === "add-tier") {
        openTierEditor(null);
      } else if (actionName === "save-tier") {
        saveTier();
      } else if (actionName === "save-config") {
        saveConfig();
      } else if (actionName === "cancel-edit") {
        draft = copy(savedConfig);
        render();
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
      if (draft.tiers[index] && draft.tiers[index].threshold !== 0) {
        draft.tiers.splice(index, 1);
        renderTiers();
        setMessage("", false);
      }
    }
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") {
      document.querySelectorAll(".cl-modal-layer:not([hidden])").forEach(function (modal) {
        modal.hidden = true;
      });
      document.body.classList.remove("cl-modal-open");
    }
    if (event.key === "Enter" && event.target.closest("#tierForm")) {
      event.preventDefault();
      saveTier();
    }
  });

  render();
})();
