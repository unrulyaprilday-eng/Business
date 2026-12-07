(function () {
  function ready(fn) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", fn);
    } else {
      fn();
    }
  }

  function $(selector, root) {
    return (root || document).querySelector(selector);
  }

  function $all(selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  }

  function notifyPlayer() {
    try {
      if (window.parent && window.parent !== window && window.parent.$axure && window.parent.$axure.player) {
        window.parent.$axure.player.resizeContent(true);
        window.parent.$axure.player.refreshViewPort();
      }
    } catch (error) {
      // Local file security can block parent access in some browsers.
    }
  }

  function schedulePlayerRefresh() {
    notifyPlayer();
    if (window.requestAnimationFrame) {
      window.requestAnimationFrame(notifyPlayer);
      window.requestAnimationFrame(function () {
        window.requestAnimationFrame(notifyPlayer);
      });
    }
    window.setTimeout(notifyPlayer, 60);
    window.setTimeout(notifyPlayer, 180);
    window.setTimeout(notifyPlayer, 360);
  }

  function initMemberPage() {
    var tagStore = window.MemberTagStore;
    var selectedMemberId = "1010123475";
    var memberTable = $(".member-table");
    var detailModal = document.querySelector('[data-modal="detail"]');
    var detailDemoMemberId = "1010123475";
    var detailDemoValues = detailModal ? $all("[data-detail-demo]", detailModal).map(function (node) {
      return { node: node, text: node.textContent };
    }) : [];
    var detailDemoTables = detailModal ? $all(".tab-panel:not([data-panel=profile]) table", detailModal).map(function (table) {
      return { table: table, body: $("tbody", table), html: $("tbody", table).innerHTML };
    }) : [];
    var memberColumns = new Map($all("thead [data-member-column]", memberTable).map(function (cell) {
      return [cell.dataset.memberColumn, cell.cellIndex];
    }));
    var createModal = document.querySelector('[data-modal="create"]');
    var manualModal = document.querySelector('[data-modal="manual-balance"]');
    var createViews = createModal ? createModal.querySelectorAll("[data-create-view]") : [];
    var createFooters = createModal ? createModal.querySelectorAll("[data-create-footer]") : [];
    var createUsername = createModal ? createModal.querySelector("[data-create-username]") : null;
    var createMobile = createModal ? createModal.querySelector("[data-create-mobile]") : null;
    var createPassword = createModal ? createModal.querySelector("[data-create-password]") : null;
    var createChannel = createModal ? createModal.querySelector("[data-create-channel]") : null;
    var createTip = createModal ? createModal.querySelector(".form-tip") : null;
    var createTitle = createModal ? createModal.querySelector("[data-create-title]") : null;
    var resultUsername = createModal ? createModal.querySelector("[data-result-username]") : null;
    var resultPassword = createModal ? createModal.querySelector("[data-result-password]") : null;
    var copyButton = createModal ? createModal.querySelector("[data-copy-account]") : null;
    var defaultTipText = createTip ? createTip.textContent : "";
    var defaultCopyText = copyButton ? copyButton.textContent : "";

    if (!createModal) {
      schedulePlayerRefresh();
      window.addEventListener("load", schedulePlayerRefresh);
      return;
    }

    function setCreateMode(mode) {
      Array.prototype.forEach.call(createViews, function (view) {
        view.hidden = view.getAttribute("data-create-view") !== mode;
      });
      Array.prototype.forEach.call(createFooters, function (footer) {
        footer.hidden = footer.getAttribute("data-create-footer") !== mode;
      });
      if (mode === "form") {
        if (createTitle) {
          createTitle.textContent = "创建玩家";
        }
        if (createTip) {
          createTip.textContent = defaultTipText;
          createTip.classList.remove("error");
        }
        if (copyButton) {
          copyButton.textContent = defaultCopyText;
        }
      } else {
        if (createTitle) {
          createTitle.textContent = "账号已创建";
        }
      }
      schedulePlayerRefresh();
    }

    function resetCreateForm() {
      if (createUsername) createUsername.value = "";
      if (createMobile) createMobile.value = "";
      if (createPassword) createPassword.value = "123456";
      if (createChannel) createChannel.selectedIndex = 0;
      setCreateMode("form");
    }

    function memberRows() {
      return memberTable ? $all("tbody tr", memberTable) : [];
    }

    function memberCell(row, column) {
      return row && row.cells ? row.cells[memberColumns.get(column)] : null;
    }

    function readMemberCell(row, column) {
      var cell = memberCell(row, column);
      if (column === "balance" && cell) {
        var balanceValue = $("[data-member-balance-value]", cell);
        if (balanceValue) return balanceValue.textContent.trim();
      }
      return cell ? cell.textContent.trim() : "";
    }

    function renderBalanceExclusions() {
      var exclusions = window.UsBalanceExclusions;
      if (!exclusions) return;
      memberRows().forEach(function (row) {
        var member = getMemberFromRow(row);
        var cell = memberCell(row, "balance");
        var actions = $(".sticky-action", row);
        var siteId = readMemberCell(row, "site");
        if (!cell || !actions || !siteId || !member.memberId) return;
        var value = $("[data-member-balance-value]", cell);
        if (!value) {
          value = document.createElement("span");
          value.setAttribute("data-member-balance-value", "");
          value.textContent = member.balance;
          cell.textContent = "";
          cell.appendChild(value);
        }
        var state = $("[data-member-balance-exclusion-state]", cell);
        if (!state) {
          state = document.createElement("span");
          state.className = "member-balance-exclusion-state";
          state.setAttribute("data-member-balance-exclusion-state", "");
          cell.appendChild(state);
        }
        var action = $("[data-member-balance-exclusion]", actions);
        if (!action) {
          action = document.createElement("button");
          action.type = "button";
          action.setAttribute("data-member-balance-exclusion", "");
          actions.appendChild(action);
        }
        var record = exclusions.getActive(siteId, member.memberId);
        row.dataset.balanceExcluded = record ? "true" : "false";
        action.textContent = record ? "恢复拦截" : "排除拦截";
        action.title = record ? "恢复该会员的余额过高拦截" : "将该会员加入余额过高拦截排除名单";
        state.hidden = !record;
        state.textContent = "";
        if (record) {
          var label = document.createElement("span");
          label.className = "member-balance-exclusion-label";
          label.textContent = "余额拦截已排除";
          var validity = document.createElement("span");
          validity.className = "member-balance-exclusion-validity";
          validity.textContent = record.expiresAt == null ? "长期有效" : exclusions.formatDate(record.expiresAt) + " 到期";
          state.appendChild(label);
          state.appendChild(validity);
        }
      });
      notifyPlayer();
    }

    function getMemberFromRow(row) {
      return {
        memberId: readMemberCell(row, "id"),
        memberName: readMemberCell(row, "username") || "-",
        merchantId: readMemberCell(row, "site") || "101",
        balance: readMemberCell(row, "balance") || "-"
      };
    }

    function renderMemberDetail(row) {
      if (!detailModal || !row) return;
      selectedMemberId = readMemberCell(row, "id");
      var hasDemo = selectedMemberId === detailDemoMemberId;
      $all("[data-detail-column]", detailModal).forEach(function (node) {
        var value = readMemberCell(row, node.dataset.detailColumn);
        node.textContent = value ? (node.dataset.detailPrefix || "") + value : "—";
      });
      detailDemoValues.forEach(function (item) { item.node.textContent = hasDemo ? item.text : "—"; });
      var deposit = readMemberCell(row, "total-deposit");
      var withdraw = readMemberCell(row, "total-withdraw");
      var net = $("[data-detail-net-deposit]", detailModal);
      if (net) net.textContent = deposit && withdraw && Number.isFinite(Number(deposit)) && Number.isFinite(Number(withdraw))
        ? (Number(deposit) - Number(withdraw)).toFixed(2) : "—";
      detailDemoTables.forEach(function (item) {
        if (hasDemo) item.body.innerHTML = item.html;
        else {
          item.body.textContent = "";
          var emptyRow = document.createElement("tr");
          var emptyCell = document.createElement("td");
          emptyCell.colSpan = item.table.querySelectorAll("thead th").length;
          emptyCell.textContent = "暂无该会员的演示记录";
          emptyRow.appendChild(emptyCell);
          item.body.appendChild(emptyRow);
        }
      });
      $all(".pager", detailModal).forEach(function (pager) { pager.hidden = !hasDemo; });
      $all("input", detailModal).forEach(function (input) { input.value = input.defaultValue; });
      var phone = $("[data-detail-phone]", detailModal);
      if (phone) phone.value = readMemberCell(row, "phone");
      $all(".detail-tabs [data-tab]", detailModal).forEach(function (tab) { tab.classList.toggle("active", tab.dataset.tab === "profile"); });
      $all(".tab-panel", detailModal).forEach(function (panel) { panel.classList.toggle("active", panel.dataset.panel === "profile"); });
      renderDetailTags();
    }

    function fillManualMember(member) {
      if (!manualModal) return;

      var memberIdInput = $("[data-balance-member-id]", manualModal);
      var memberNameNode = $("[data-balance-member-name]", manualModal);
      var merchantIdNode = $("[data-balance-merchant-id]", manualModal);
      var balanceNode = $("[data-balance-member-balance]", manualModal);

      manualModal.dataset.memberId = member.memberId || "";
      manualModal.dataset.memberName = member.memberName || "-";
      manualModal.dataset.merchantId = member.merchantId || "101";
      manualModal.dataset.memberBalance = member.balance || "-";

      if (memberIdInput) {
        memberIdInput.value = member.memberId || "";
      }
      if (memberNameNode) {
        memberNameNode.textContent = member.memberName || "-";
      }
      if (merchantIdNode) {
        merchantIdNode.textContent = member.merchantId || "101";
      }
      if (balanceNode) {
        balanceNode.textContent = member.balance || "-";
      }
    }

    function setBalanceMode(mode) {
      if (!manualModal) return;

      manualModal.classList.toggle("is-minus", mode === "minus");
      $all('input[name="memberBalanceAction"]', manualModal).forEach(function (input) {
        input.checked = input.value === mode;
      });
      schedulePlayerRefresh();
    }

    function resetBalanceForm() {
      if (!manualModal) return;

      var amountInput = $("[data-balance-amount]", manualModal);
      var multipleInput = $("[data-balance-multiple]", manualModal);
      var remarkInput = $("[data-balance-remark]", manualModal);
      var addType = $("[data-balance-add-type]", manualModal);
      var minusType = $("[data-balance-minus-type]", manualModal);

      if (amountInput) amountInput.value = "";
      if (multipleInput) multipleInput.value = "";
      if (remarkInput) remarkInput.value = "";
      if (addType) addType.selectedIndex = 0;
      if (minusType) minusType.selectedIndex = 0;

      setBalanceMode("add");
    }

    function findMemberById(memberId) {
      var matchedRow = memberRows().find(function (row) {
        return readMemberCell(row, "id") === memberId;
      });

      if (matchedRow) {
        return getMemberFromRow(matchedRow);
      }

      return {
        memberId: memberId,
        memberName: memberId || "-",
        merchantId: manualModal ? manualModal.dataset.merchantId || "101" : "101",
        balance: "-"
      };
    }

    function openManualBalance(trigger) {
      if (!manualModal) return;

      fillManualMember(getMemberFromRow(trigger ? trigger.closest("tr") : null));
      resetBalanceForm();
      manualModal.hidden = false;
      schedulePlayerRefresh();
    }

    function searchManualBalance() {
      if (!manualModal) return;

      var memberIdInput = $("[data-balance-member-id]", manualModal);
      fillManualMember(findMemberById(memberIdInput ? memberIdInput.value.trim() : ""));
      schedulePlayerRefresh();
    }

    function buildCopyText(username, password) {
      return "账号：" + username + "\n密码：" + password;
    }

    function copyText(text) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        return navigator.clipboard.writeText(text);
      }
      return new Promise(function (resolve, reject) {
        var textarea = document.createElement("textarea");
        textarea.value = text;
        textarea.setAttribute("readonly", "readonly");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        try {
          document.execCommand("copy");
          document.body.removeChild(textarea);
          resolve();
        } catch (error) {
          document.body.removeChild(textarea);
          reject(error);
        }
      });
    }

    function openModal(name) {
      var modal = document.querySelector('[data-modal="' + name + '"]');
      if (modal) {
        if (name === "create") {
          resetCreateForm();
        }
        modal.hidden = false;
        schedulePlayerRefresh();
      }
    }

    function getTagsForMember(memberId) {
      return tagStore && memberId ? tagStore.getMemberTags(memberId) : [];
    }

    function createTagChip(tag, removable) {
      var chip = document.createElement(removable ? "button" : "span");
      chip.className = removable ? "member-tag-remove" : "member-tag-chip";
      if (removable) {
        chip.type = "button";
        chip.setAttribute("data-remove-member-tag", tag.id);
      }
      chip.style.borderColor = tag.color || "#b9d7fb";
      chip.style.color = tag.color || "#2878c8";
      if (tag.type === "automatic") chip.title = "规则标签 · 演示数据";
      chip.appendChild(document.createTextNode(tag.name));
      if (removable) {
        var removeMark = document.createElement("span");
        removeMark.setAttribute("aria-hidden", "true");
        removeMark.textContent = "×";
        chip.appendChild(removeMark);
      }
      return chip;
    }

    function renderMemberTagCells() {
      memberRows().forEach(function (row) {
        var cell = memberCell(row, "tags");
        if (!cell) return;
        cell.textContent = "";
        var tags = getTagsForMember(readMemberCell(row, "id"));
        if (!tags.length) {
          var empty = document.createElement("span");
          empty.className = "member-tag-empty";
          empty.textContent = "—";
          cell.appendChild(empty);
          return;
        }
        tags.forEach(function (tag) {
          cell.appendChild(createTagChip(tag, false));
        });
      });
    }

    function renderTagFilter() {
      var filter = document.querySelector("[data-tag-filter]");
      if (!filter || !tagStore) return;
      var selected = filter.value;
      filter.options.length = 1;
      tagStore.getTags().forEach(function (tag) {
        var option = document.createElement("option");
        option.value = tag.id;
        option.textContent = tag.name;
        filter.appendChild(option);
      });
      filter.value = Array.from(filter.options).some(function (option) { return option.value === selected; }) ? selected : "";
    }

    function initTagFilterPicker(select) {
      if (!select) return function () {};
      var field = select.parentElement;
      var picker = $("[data-tag-filter-picker]", field);
      if (!picker) return function () {};
      var trigger = $("button", picker);
      var label = $("[data-tag-filter-label]", picker);
      var menu = $("[data-tag-filter-menu]", picker);
      var search = $("[data-tag-filter-search]", picker);
      var list = $('[role="listbox"]', picker);
      var empty = $("[data-tag-filter-empty]", picker);
      if (!trigger || !label || !menu || !search || !list || !empty) return function () {};
      var active = null;

      function highlight(option) {
        if (active) active.classList.remove("is-active");
        active = option;
        if (!active) {
          search.removeAttribute("aria-activedescendant");
          return;
        }
        active.classList.add("is-active");
        search.setAttribute("aria-activedescendant", active.id);
        var top = active.offsetTop;
        var bottom = top + active.offsetHeight;
        if (top < list.scrollTop) list.scrollTop = top;
        else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
      }

      function renderOptions(preferred) {
        var query = search.value.trim().toLowerCase();
        var preferredOption = null;
        list.textContent = "";
        Array.from(select.options).forEach(function (option, index) {
          if (query && (!option.value || option.textContent.toLowerCase().indexOf(query) === -1)) return;
          var item = document.createElement("div");
          item.id = list.id + "-" + index;
          item.className = "member-tag-picker-option";
          item.dataset.tagFilterOption = option.value;
          item.setAttribute("role", "option");
          item.setAttribute("aria-selected", option.value === select.value ? "true" : "false");
          item.textContent = option.textContent;
          list.appendChild(item);
          if (option.value === preferred) preferredOption = item;
        });
        list.scrollTop = 0;
        empty.hidden = !!list.children.length;
        highlight(preferredOption || list.firstElementChild);
      }

      function fitMenu() {
        if (menu.hidden) return;
        menu.style.left = "";
        var overhang = menu.getBoundingClientRect().right + 8 - document.documentElement.clientWidth;
        if (overhang > 0) menu.style.left = -overhang + "px";
      }

      function open() {
        search.value = "";
        menu.hidden = false;
        trigger.setAttribute("aria-expanded", "true");
        search.setAttribute("aria-expanded", "true");
        renderOptions(select.value);
        fitMenu();
        search.focus();
      }

      function close(restoreFocus) {
        if (menu.hidden) return;
        menu.hidden = true;
        trigger.setAttribute("aria-expanded", "false");
        search.setAttribute("aria-expanded", "false");
        highlight(null);
        if (restoreFocus) trigger.focus();
      }

      function choose(option) {
        if (!option) return;
        select.value = option.dataset.tagFilterOption;
        close(true);
        select.dispatchEvent(new Event("change", { bubbles: true }));
      }

      trigger.addEventListener("click", function () {
        if (menu.hidden) open();
        else close(true);
      });
      search.addEventListener("input", function () { renderOptions(); });
      list.addEventListener("mousedown", function (event) {
        if (event.target.closest("[data-tag-filter-option]")) event.preventDefault();
      });
      list.addEventListener("click", function (event) {
        choose(event.target.closest("[data-tag-filter-option]"));
      });
      picker.addEventListener("keydown", function (event) {
        if (event.isComposing || event.keyCode === 229) return;
        if (event.key === "Escape" && !menu.hidden) {
          event.preventDefault();
          close(true);
        } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          if (event.target === trigger) {
            event.preventDefault();
            if (menu.hidden) open();
            else search.focus();
          } else if (event.target === search) {
            event.preventDefault();
            var items = Array.from(list.children);
            if (!items.length) return;
            var direction = event.key === "ArrowDown" ? 1 : -1;
            var index = (items.indexOf(active) + direction + items.length) % items.length;
            highlight(items[index]);
          }
        } else if (event.key === "Enter" && event.target === search) {
          event.preventDefault();
          choose(active);
        }
      });
      field.addEventListener("focusout", function (event) {
        if (event.relatedTarget && !field.contains(event.relatedTarget)) close(false);
      });
      document.addEventListener("pointerdown", function (event) {
        if (!field.contains(event.target)) close(false);
      });
      window.addEventListener("resize", fitMenu);

      var fieldLabel = $("label", field);
      if (fieldLabel) fieldLabel.setAttribute("for", trigger.id);
      select.hidden = true;
      picker.hidden = false;
      return function () {
        var selected = select.options[select.selectedIndex];
        label.textContent = selected ? selected.textContent : "全部标签";
        trigger.title = label.textContent;
        if (!menu.hidden) renderOptions(active ? active.dataset.tagFilterOption : select.value);
      };
    }

    function renderDetailTags() {
      var tagList = document.querySelector("[data-detail-member-tags]");
      var editorTagList = document.querySelector("[data-editor-member-tags]");
      var tagSelect = document.querySelector("[data-detail-tag-select]");
      var memberIdNode = document.querySelector("[data-selected-member-id]");
      var assigned = getTagsForMember(selectedMemberId);
      var assignedIds = assigned.map(function (tag) { return tag.id; });

      if (memberIdNode) memberIdNode.textContent = selectedMemberId || "-";
      [
        { node: tagList, removable: false },
        { node: editorTagList, removable: true }
      ].forEach(function (target) {
        if (!target.node) return;
        target.node.textContent = "";
        if (!assigned.length) {
          var empty = document.createElement("span");
          empty.className = "member-tag-empty";
          empty.textContent = "暂无标签";
          target.node.appendChild(empty);
        } else {
          assigned.forEach(function (tag) {
            target.node.appendChild(createTagChip(tag, target.removable && tag.type === "manual"));
          });
        }
      });
      if (tagSelect && tagStore) {
        tagSelect.options.length = 1;
        var groups = new Map(tagStore.getGroups("manual").map(function (group) { return [group.id, group.name]; }));
        tagStore.getTags().filter(function (tag) { return tag.type === "manual" && tag.enabled && groups.has(tag.groupId); }).forEach(function (tag) {
          if (assignedIds.indexOf(tag.id) !== -1) return;
          var option = document.createElement("option");
          option.value = tag.id;
          option.textContent = tag.name + "（" + groups.get(tag.groupId) + "）";
          tagSelect.appendChild(option);
        });
        tagSelect.selectedIndex = 0;
      }
    }

    function refreshMemberTags() {
      renderMemberTagCells();
      renderTagFilter();
      renderDetailTags();
    }

    function initBatchTags() {
      var bar = $("[data-member-batch-bar]");
      var selectAll = $("[data-member-check-visible]", memberTable);
      var modal = $('[data-modal="batch-tags"]');
      if (!memberTable || !bar || !selectAll || !modal || !tagStore ||
          typeof tagStore.previewManualTagBatch !== "function" || typeof tagStore.applyManualTagBatch !== "function") {
        return function () {};
      }
      var batch = {};
      var fields = ["title", "form", "scope", "group", "search", "choice", "preview", "error", "result", "cancel", "confirm", "done"];
      if (!fields.every(function (field) {
        batch[field] = $("[data-batch-tag-" + field + "]", modal);
        return !!batch[field];
      })) return function () {};

      var count = $("[data-member-batch-count]", bar);
      var clear = $("[data-member-batch-clear]", bar);
      var actions = $all("[data-member-batch-open]", bar);
      var selected = new Set();
      var draft = null;

      function setSelected(id, checked) {
        if (!id) return;
        if (checked) selected.add(id);
        else selected.delete(id);
      }

      function scopeText(total, outside) {
        return "已选 " + total + " 位会员" + (outside ? "（" + outside + " 位不在当前列表）" : "");
      }

      function syncSelection() {
        var visible = new Set();
        memberRows().forEach(function (row) {
          var checkbox = $("[data-member-check]", row);
          var id = readMemberCell(row, "id");
          if (!checkbox || !id) return;
          checkbox.disabled = false;
          checkbox.checked = selected.has(id);
          row.classList.toggle("is-selected", checkbox.checked);
          if (!row.hidden) visible.add(id);
        });
        var checked = Array.from(visible).filter(function (id) { return selected.has(id); }).length;
        selectAll.disabled = !visible.size;
        selectAll.checked = !!visible.size && checked === visible.size;
        selectAll.indeterminate = checked > 0 && checked < visible.size;
        if (count) {
          var text = scopeText(selected.size, selected.size - checked);
          if (count.textContent !== text) count.textContent = text;
        }
        if (clear) clear.hidden = !selected.size;
        actions.forEach(function (button) { button.disabled = !selected.size; });
        if (draft && !batch.form.hidden) {
          var outside = draft.memberIds.filter(function (id) { return !visible.has(id); }).length;
          batch.scope.textContent = scopeText(draft.memberIds.length, outside);
        }
      }

      function addOption(select, value, label) {
        var option = document.createElement("option");
        option.value = value;
        option.textContent = label;
        select.appendChild(option);
      }

      function showError(message) {
        batch.error.textContent = message;
        batch.error.hidden = !message;
      }

      function describeImpact(items, committed, tagName) {
        var counts = { ready: 0, changed: 0, already_present: 0, limit: 0, missing: 0 };
        items.forEach(function (item) { counts[item.status] += 1; });
        var affected = committed ? counts.changed : counts.ready;
        var action = draft.mode === "remove" ? "从 " + affected + " 位会员移除" : "为 " + affected + " 位会员添加";
        var message = committed
          ? (affected ? "已" + action + "「" + tagName + "」。" : "「" + tagName + "」未发生变更。")
          : "预计" + action + "此标签。";
        if (counts.missing) message += " 未持有此标签的 " + counts.missing + " 位会员" + (committed ? "已跳过。" : "将跳过。");
        if (counts.already_present) message += " 已持有此标签：" + counts.already_present + " 位。";
        if (counts.limit) message += " 已达标签组上限：" + counts.limit + " 位。";
        return message;
      }

      function renderPreview() {
        if (!draft || batch.form.hidden) return;
        showError("");
        batch.confirm.disabled = true;
        if (!batch.choice.value) {
          batch.preview.textContent = batch.choice.disabled
            ? (batch.group.value || batch.search.value.trim() ? "请调整筛选条件。" : "暂无可选的手动标签。")
            : "选择标签后可查看预计变更人数。";
          return;
        }
        try {
          var preview = tagStore.previewManualTagBatch(draft.mode, draft.memberIds, batch.choice.value);
          batch.preview.textContent = describeImpact(preview.items, false);
          batch.confirm.disabled = false;
        } catch (error) {
          batch.preview.textContent = "无法预览当前选择。";
          showError(error.message || "请重新选择手动标签");
        }
      }

      function renderChoices() {
        if (!draft || batch.form.hidden) return;
        var selectedGroup = batch.group.value;
        var selectedTag = batch.choice.value;
        var query = batch.search.value.trim().toLowerCase();
        var groups = new Map(tagStore.getGroups("manual").map(function (group) { return [group.id, group.name]; }));
        batch.group.options.length = 1;
        groups.forEach(function (name, id) { addOption(batch.group, id, name); });
        batch.group.value = groups.has(selectedGroup) ? selectedGroup : "";

        var matches = tagStore.getTags().filter(function (tag) {
          return tag.type === "manual" &&
            (draft.mode === "remove" || (tag.enabled && groups.has(tag.groupId))) &&
            (!batch.group.value || tag.groupId === batch.group.value) &&
            (!query || tag.name.toLowerCase().indexOf(query) !== -1);
        });
        batch.choice.options.length = 0;
        addOption(batch.choice, "", matches.length ? "请选择手动标签" : "没有匹配的手动标签");
        draft.tags = new Map();
        matches.forEach(function (tag) {
          var label = tag.name + "（" + (groups.get(tag.groupId) || "未分组") + "）";
          addOption(batch.choice, tag.id, label + (tag.enabled ? "" : " · 已停用"));
          draft.tags.set(tag.id, tag.name);
        });
        batch.choice.disabled = !matches.length;
        batch.choice.value = draft.tags.has(selectedTag) ? selectedTag : "";
        renderPreview();
      }

      function open(trigger) {
        if (!selected.size) return;
        var mode = trigger.dataset.memberBatchOpen;
        draft = { mode: mode, memberIds: Array.from(selected), trigger: trigger };
        var action = mode === "remove" ? "移除" : "添加";
        batch.title.textContent = "批量" + action + "手动标签";
        batch.confirm.textContent = "确认" + action;
        batch.group.value = "";
        batch.search.value = "";
        batch.choice.value = "";
        batch.form.hidden = batch.cancel.hidden = batch.confirm.hidden = false;
        batch.result.hidden = batch.done.hidden = true;
        syncSelection();
        renderChoices();
        modal.hidden = false;
        batch.search.focus();
        schedulePlayerRefresh();
      }

      function close() {
        if (!draft) return;
        var trigger = draft.trigger;
        draft = null;
        modal.hidden = true;
        trigger.focus();
        schedulePlayerRefresh();
      }

      function submit() {
        if (!draft || batch.form.hidden || batch.confirm.disabled || !draft.tags.has(batch.choice.value)) return;
        var result;
        var tagId = batch.choice.value;
        showError("");
        try {
          result = tagStore.applyManualTagBatch(draft.mode, draft.memberIds, tagId);
        } catch (error) {
          showError(error.message || "标签未保存，请重试");
          return;
        }
        batch.form.hidden = batch.cancel.hidden = batch.confirm.hidden = true;
        batch.result.textContent = describeImpact(result.items, true, draft.tags.get(tagId));
        batch.result.hidden = batch.done.hidden = false;
        refreshMemberTags();
        applyMemberFilters();
        batch.result.focus();
      }

      memberTable.addEventListener("change", function (event) {
        var target = event.target;
        if (target === selectAll && !selectAll.disabled) {
          memberRows().forEach(function (row) {
            if (!row.hidden && $("[data-member-check]", row)) setSelected(readMemberCell(row, "id"), selectAll.checked);
          });
        } else if (target.matches("[data-member-check]") && !target.closest("tr").hidden) {
          setSelected(readMemberCell(target.closest("tr"), "id"), target.checked);
        } else {
          return;
        }
        syncSelection();
      });
      bar.addEventListener("click", function (event) {
        var trigger = event.target.closest("[data-member-batch-open]");
        if (trigger && !trigger.disabled) open(trigger);
        if (event.target === clear) {
          selected.clear();
          syncSelection();
          if (!selectAll.disabled) selectAll.focus();
          else if (memberSearch) memberSearch.focus();
        }
      });
      batch.group.addEventListener("change", renderChoices);
      batch.search.addEventListener("input", renderChoices);
      batch.choice.addEventListener("change", renderPreview);
      modal.addEventListener("click", function (event) {
        if (event.target === modal || event.target.closest("[data-batch-tag-close]")) {
          event.stopPropagation();
          close();
        } else if (event.target === batch.confirm) {
          submit();
        }
      });
      modal.addEventListener("keydown", function (event) {
        if (event.key === "Escape") {
          event.preventDefault();
          close();
        } else if (event.key === "Tab") {
          var focusable = $all("button:not([disabled]), input:not([disabled]), select:not([disabled])", modal).filter(function (node) {
            return !node.closest("[hidden]");
          });
          var first = focusable[0];
          var last = focusable[focusable.length - 1];
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
          }
        }
      });
      bar.hidden = false;
      return function () {
        syncSelection();
        if (draft && !batch.form.hidden) renderChoices();
      };
    }

    function updateMemberTags(nextIds, message) {
      if (!tagStore || !selectedMemberId) return;
      var feedback = document.querySelector("[data-tag-feedback]");
      try {
        tagStore.setMemberTagIds(selectedMemberId, nextIds);
      } catch (error) {
        if (feedback) {
          feedback.textContent = error.message || "标签未保存";
          feedback.classList.add("is-error");
        }
        return;
      }
      refreshMemberTags();
      applyMemberFilters();
      if (feedback) {
        feedback.textContent = message;
        feedback.classList.remove("is-error");
      }
      schedulePlayerRefresh();
    }

    function addMemberTag() {
      var tagSelect = document.querySelector("[data-detail-tag-select]");
      if (!tagStore || !tagSelect || !tagSelect.value) return;
      var ids = getTagsForMember(selectedMemberId).map(function (tag) { return tag.id; });
      if (ids.indexOf(tagSelect.value) !== -1) return;
      ids.push(tagSelect.value);
      updateMemberTags(ids, "标签已添加");
    }

    function removeMemberTag(tagId) {
      var ids = getTagsForMember(selectedMemberId).filter(function (tag) {
        return tag.id !== tagId;
      }).map(function (tag) { return tag.id; });
      updateMemberTags(ids, "标签已移除");
    }

    function closeModal(target) {
      var modal = target.closest(".modal-mask");
      if (modal) {
        modal.hidden = true;
        schedulePlayerRefresh();
      }
    }

    function submitCreate() {
      if (!createModal || !createPassword) return;
      var username = createUsername ? createUsername.value.trim() : "";
      var mobile = createMobile ? createMobile.value.trim() : "";
      var password = createPassword.value.trim();
      var account = username || mobile;

      if (!account) {
        if (createTip) {
          createTip.textContent = "请至少填写用户名或手机号";
          createTip.classList.add("error");
        }
        return;
      }

      if (!password) {
        if (createTip) {
          createTip.textContent = "请填写密码";
          createTip.classList.add("error");
        }
        return;
      }

      if (resultUsername) resultUsername.textContent = account;
      if (resultPassword) resultPassword.textContent = password;
      setCreateMode("result");
    }

    document.addEventListener("click", function (event) {
      var exclusionButton = event.target.closest("[data-member-balance-exclusion]");
      if (exclusionButton) {
        var exclusions = window.UsBalanceExclusions;
        var exclusionRow = exclusionButton.closest("tr");
        if (!exclusions || !exclusionRow) return;
        var exclusionMember = getMemberFromRow(exclusionRow);
        var siteId = readMemberCell(exclusionRow, "site");
        var record = exclusions.getActive(siteId, exclusionMember.memberId);
        if (record) exclusions.openRemove(record, exclusionButton);
        else exclusions.openAdd({
          siteId: siteId,
          memberId: exclusionMember.memberId,
          memberName: exclusionMember.memberName
        }, exclusionButton);
        return;
      }
      var removeTagButton = event.target.closest("[data-remove-member-tag]");
      if (removeTagButton) {
        removeMemberTag(removeTagButton.getAttribute("data-remove-member-tag"));
        return;
      }
      if (event.target.closest("[data-add-member-tag]")) {
        addMemberTag();
        return;
      }
      if (event.target.closest("[data-edit-member-tags]")) {
        var tagFeedback = document.querySelector("[data-tag-feedback]");
        if (tagFeedback) tagFeedback.textContent = "";
        renderDetailTags();
        openModal("tag-editor");
        return;
      }
      var manualButton = event.target.closest("[data-manual-balance]");
      if (manualButton) {
        openManualBalance(manualButton);
        return;
      }
      if (event.target.closest("[data-operate]")) {
        openModal("operate");
        return;
      }
      var detailButton = event.target.closest("[data-detail]");
      if (detailButton) {
        var feedback = document.querySelector("[data-tag-feedback]");
        if (feedback) feedback.textContent = "";
        renderMemberDetail(detailButton.closest("tr"));
        openModal("detail");
        return;
      }
      if (event.target.closest("[data-create]")) {
        openModal("create");
        return;
      }
      if (event.target.closest("[data-create-submit]")) {
        submitCreate();
        return;
      }
      if (event.target.closest("[data-create-reset]")) {
        resetCreateForm();
        return;
      }
      if (event.target.closest("[data-copy-account]")) {
        var copiedUsername = resultUsername ? resultUsername.textContent.trim() : "";
        var copiedPassword = resultPassword ? resultPassword.textContent.trim() : "";
        copyText(buildCopyText(copiedUsername, copiedPassword)).then(function () {
          if (copyButton) {
            copyButton.textContent = "已复制";
            window.setTimeout(function () {
              copyButton.textContent = defaultCopyText;
            }, 1600);
          }
        }).catch(function () {
          if (copyButton) {
            copyButton.textContent = "复制失败";
            window.setTimeout(function () {
              copyButton.textContent = defaultCopyText;
            }, 1600);
          }
        });
        return;
      }
      if (event.target.closest("[data-balance-search]")) {
        searchManualBalance();
        return;
      }
      if (event.target.matches("[data-close]")) {
        closeModal(event.target);
        return;
      }
      if (event.target.classList.contains("modal-mask")) {
        event.target.hidden = true;
        schedulePlayerRefresh();
        return;
      }
      var select = event.target.closest("[data-toggle-select]");
      if (select) {
        var menu = select.closest(".operate-form").querySelector(".select-menu");
        menu.hidden = !menu.hidden;
        select.classList.toggle("open", !menu.hidden);
        return;
      }
      var tab = event.target.closest("[data-tab]");
      if (tab) {
        var modal = tab.closest(".detail-modal");
        var name = tab.dataset.tab;
        Array.prototype.forEach.call(modal.querySelectorAll(".detail-tabs button"), function (item) {
          item.classList.toggle("active", item.dataset.tab === name);
        });
        Array.prototype.forEach.call(modal.querySelectorAll(".tab-panel"), function (panel) {
          panel.classList.toggle("active", panel.dataset.panel === name);
        });
        schedulePlayerRefresh();
      }
    });

    document.addEventListener("change", function (event) {
      if (event.target.matches('input[name="memberBalanceAction"]')) {
        setBalanceMode(event.target.value);
      }
    });

    var channelFilter = document.querySelector("[data-channel-filter]");
    var tagFilter = document.querySelector("[data-tag-filter]");
    var memberIdFilter = document.querySelector("[data-member-id-filter]");
    var memberNameFilter = document.querySelector("[data-member-name-filter]");
    var excludedFilter = document.querySelector("[data-member-excluded-filter]");
    var tagResults = document.querySelector("[data-member-tag-results]");
    var pager = document.querySelector("[data-member-pager]");
    var memberSearch = document.querySelector("[data-member-search]");
    var memberReset = document.querySelector("[data-member-reset]");
    var channelSamples = ["111", "112", "113", ""];
    var syncTagFilterPicker = initTagFilterPicker(tagFilter);
    var syncBatchTags = initBatchTags();
    renderMemberTagCells();
    renderTagFilter();
    renderDetailTags();
    var requestedTagId = new URLSearchParams(window.location.search).get("tagId");
    if (tagFilter && requestedTagId && Array.from(tagFilter.options).some(function (option) { return option.value === requestedTagId; })) tagFilter.value = requestedTagId;
    memberRows().forEach(function (row, index) {
      var cell = memberCell(row, "channel");
      if (cell) cell.textContent = channelSamples[index % channelSamples.length];
    });
    function applyMemberFilters() {
      var channel = channelFilter ? channelFilter.value : "";
      var tagId = tagFilter ? tagFilter.value : "";
      var requestedId = memberIdFilter ? memberIdFilter.value.trim() : "";
      var requestedName = memberNameFilter ? memberNameFilter.value.trim().toLowerCase() : "";
      var excludedOnly = Boolean(excludedFilter && excludedFilter.checked);
      var showMatchCount = Boolean(channel || tagId || requestedId || requestedName || excludedOnly);
      var count = 0;
      memberRows().forEach(function (row) {
        var memberChannel = readMemberCell(row, "channel");
        var channelMatches = !channel || (channel === "none" ? !memberChannel : channel === memberChannel);
        var memberId = readMemberCell(row, "id");
        var tagMatches = !tagId || getTagsForMember(memberId).some(function (tag) { return tag.id === tagId; });
        var idMatches = !requestedId || memberId === requestedId;
        var nameMatches = !requestedName || readMemberCell(row, "username").toLowerCase().includes(requestedName);
        var exclusionMatches = !excludedOnly || row.dataset.balanceExcluded === "true";
        var shouldShow = channelMatches && tagMatches && idMatches && nameMatches && exclusionMatches;
        row.hidden = !shouldShow;
        if (shouldShow) count += 1;
      });
      if (tagResults) {
        tagResults.hidden = !showMatchCount;
        tagResults.textContent = count ? "共 " + count + " 位匹配会员（演示数据）" : "没有匹配的会员";
      }
      if (pager) pager.hidden = showMatchCount;
      syncTagFilterPicker();
      syncBatchTags();
      schedulePlayerRefresh();
    }

    if (memberSearch) memberSearch.addEventListener("click", applyMemberFilters);
    [memberIdFilter, memberNameFilter].forEach(function (input) {
      if (input) input.addEventListener("keydown", function (event) {
        if (event.key === "Enter" && !event.isComposing) applyMemberFilters();
      });
    });
    if (tagFilter) tagFilter.addEventListener("change", applyMemberFilters);
    if (excludedFilter) excludedFilter.addEventListener("change", refreshBalanceExclusions);
    if (memberReset) {
      memberReset.addEventListener("click", function () {
        $all(".filterbar input").forEach(function (input) {
          if (input.type === "checkbox") input.checked = false;
          else input.value = "";
        });
        $all(".filterbar select").forEach(function (select) { select.selectedIndex = 0; });
        applyMemberFilters();
      });
    }
    var refreshingBalanceExclusions = false;
    function refreshBalanceExclusions() {
      if (refreshingBalanceExclusions) return;
      refreshingBalanceExclusions = true;
      try {
        renderBalanceExclusions();
        applyMemberFilters();
      } finally {
        refreshingBalanceExclusions = false;
      }
    }
    refreshBalanceExclusions();
    document.addEventListener("us-balance-exclusions:change", refreshBalanceExclusions);

    window.addEventListener("storage", function (event) {
      if (!event.key || event.key.indexOf("business-user-tag") === 0 || event.key === "business-user-auto-tag-assignments-v1") {
        if (tagStore && tagStore.refresh) tagStore.refresh();
        refreshMemberTags();
        applyMemberFilters();
      }
    });

    window.addEventListener("pageshow", function (event) {
      if (event.persisted && tagStore && tagStore.refresh) tagStore.refresh();
      refreshMemberTags();
      refreshBalanceExclusions();
    });

    schedulePlayerRefresh();
    window.addEventListener("load", schedulePlayerRefresh);
  }

  ready(initMemberPage);
})();
