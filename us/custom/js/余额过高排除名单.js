(function () {
  "use strict";

  // Private US prototype directory, matching the visible member-table rows.
  var members = [
    { siteId: "101", memberId: "1010123475", memberName: "xxx123" },
    { siteId: "101", memberId: "1010123474", memberName: "Ampqj3mex5uvj" },
    { siteId: "101", memberId: "1010123473", memberName: "gb107" },
    { siteId: "101", memberId: "1010123472", memberName: "Ampqg3ucz14..." },
    { siteId: "101", memberId: "1010123471", memberName: "dzh7777" },
    { siteId: "101", memberId: "1010123470", memberName: "Amppwy1912s..." },
    { siteId: "101", memberId: "1010123469", memberName: "Amppg2on9e..." },
    { siteId: "101", memberId: "1010123468", memberName: "zzz123" },
    { siteId: "101", memberId: "1010123467", memberName: "lll123" },
    { siteId: "101", memberId: "1010123466", memberName: "kkk123" }
  ];

  function init() {
    var section = document.querySelector("[data-overlimit-exclusions]");
    if (!section) return;
    var form = section.querySelector("[data-exclusion-filter]");
    var rows = section.querySelector("[data-exclusion-rows]");
    var count = section.querySelector("[data-exclusion-count]");
    var error = section.querySelector("[data-exclusion-error]");
    if (!form || !rows || !count || !error) return;

    var appliedQuery = "";
    var currentView = "active";
    var table = section.querySelector(".overlimit-exclusion-table");
    var timeHeading = section.querySelector("[data-exclusion-time-heading]");
    var actionHeading = section.querySelector("[data-exclusion-action-heading]");
    if (!table || !timeHeading || !actionHeading) return;
    var labels = { active: "生效中", expired: "已到期", removed: "手动恢复" };

    function api() { return window.UsBalanceExclusions; }

    function add(parent, tag, value, className) {
      var node = document.createElement(tag);
      if (className) node.className = className;
      node.textContent = value == null || value === "" ? "—" : String(value);
      parent.appendChild(node);
      return node;
    }

    function date(value) {
      return value == null ? "—" : api().formatDate(value);
    }

    function empty(message, hint) {
      var cell = document.createElement("td");
      cell.colSpan = currentView === "history" ? 6 : 7;
      var tr = document.createElement("tr");
      var state = document.createElement("div");
      state.className = "cl-empty-state";
      add(state, "strong", message);
      add(state, "p", hint);
      cell.appendChild(state);
      tr.appendChild(cell);
      rows.appendChild(tr);
    }

    function render() {
      rows.textContent = "";
      error.hidden = true;
      table.classList.toggle("is-history", currentView === "history");
      actionHeading.hidden = currentView === "history";
      timeHeading.textContent = currentView === "history" ? "结束时间 / 添加信息" : "有效期 / 添加时间";
      if (!api() || typeof api().getRecords !== "function") {
        empty("排除名单暂不可用", "请刷新页面后重试。");
        count.textContent = "时间均为北京时间";
        return;
      }
      var records;
      try {
        records = api().getRecords().filter(function (record) {
          var member = String(record.memberId || "").toLowerCase();
          var name = String(record.memberName || "").toLowerCase();
          return (currentView === "active" ? record.status === "active" : record.status === "expired" || record.status === "removed") &&
            (!appliedQuery || member.indexOf(appliedQuery) !== -1 || name.indexOf(appliedQuery) !== -1);
        }).sort(function (a, b) {
          function time(record) { return currentView === "active" ? record.createdAt : record.status === "removed" ? record.removedAt : record.expiresAt; }
          return Number(time(b)) - Number(time(a));
        });
      } catch (exception) {
        empty("排除名单读取失败", "请刷新页面后重试。");
        count.textContent = "时间均为北京时间";
        return;
      }
      if (!records.length) {
        empty(appliedQuery ? "没有匹配的排除记录" : currentView === "active" ? "暂无生效中的排除记录" : "暂无历史记录",
          appliedQuery ? "请调整会员 ID 或账号后查询。" : currentView === "active" ? "点击“添加排除”选择会员，或前往所有会员添加。" : "排除到期或手动恢复拦截后，记录将显示在此处。");
      }
      records.forEach(function (record) {
        var row = document.createElement("tr");
        add(row, "td", record.siteId);
        var member = add(row, "td", record.memberName);
        add(member, "small", "ID：" + record.memberId);
        add(row, "td", record.reason);
        var validity = record.expiresAt == null ? "有效期：长期" : "有效至：" + date(record.expiresAt);
        var times = add(row, "td", currentView === "active" ? validity : "结束：" + date(record.status === "removed" ? record.removedAt : record.expiresAt), "exclusion-date");
        add(times, "small", "添加：" + date(record.createdAt));
        if (currentView === "history") add(times, "small", validity);
        var status = document.createElement("td");
        add(status, "span", labels[record.status] || "—", "cl-status " + (record.status === "active" ? "cl-status-success" : "exclusion-status-" + record.status));
        row.appendChild(status);
        var operator = add(row, "td", record.status === "expired" ? "系统 / 自动到期" : record.status === "removed" ? "恢复：" + (record.removedBy || "—") : "添加：" + (record.operator || "—"));
        if (currentView === "history") add(operator, "small", "添加：" + (record.operator || "—"));
        var action = document.createElement("td");
        if (record.status === "active") {
          var remove = add(action, "button", "恢复拦截", "cl-link");
          remove.type = "button";
          remove.setAttribute("aria-label", "恢复会员 " + record.memberId + " 的余额过高拦截");
          remove.addEventListener("click", function () {
            try {
              api().openRemove(record, remove);
            } catch (exception) {
              error.textContent = "暂时无法恢复拦截，请刷新页面后重试。";
              error.hidden = false;
            }
          });
          row.appendChild(action);
        }
        rows.appendChild(row);
      });
      count.textContent = "共 " + records.length + " 条记录 · 时间均为北京时间";
    }

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      appliedQuery = form.elements.member.value.trim().toLowerCase();
      render();
    });
    form.addEventListener("reset", function () {
      appliedQuery = "";
      render();
    });
    function syncViewButtons() {
      section.querySelectorAll("[data-exclusion-view]").forEach(function (item) {
        var selected = item.getAttribute("data-exclusion-view") === currentView;
        item.classList.toggle("is-active", selected);
        item.setAttribute("aria-selected", selected ? "true" : "false");
      });
    }

    var addButton = section.querySelector("[data-exclusion-add]");
    if (addButton) addButton.addEventListener("click", function () {
      error.hidden = true;
      try {
        if (!api() || typeof api().openAddWithLookup !== "function") throw new Error("unavailable");
        api().openAddWithLookup(members, addButton, function () {
          currentView = "active";
          appliedQuery = "";
          form.elements.member.value = "";
          syncViewButtons();
          render();
        });
      } catch (exception) {
        error.textContent = "暂时无法添加排除，请刷新页面后重试。";
        error.hidden = false;
      }
    });

    section.querySelectorAll("[data-exclusion-view]").forEach(function (button) {
      button.addEventListener("click", function () {
        currentView = button.getAttribute("data-exclusion-view");
        syncViewButtons();
        // Keep the applied search when inspecting the same member's history.
        render();
      });
    });
    document.addEventListener("us-balance-exclusions:change", render);
    render();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
