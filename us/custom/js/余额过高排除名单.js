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
    var appliedStatus = "active";
    var statusSelect = form.elements.status;
    var table = section.querySelector(".overlimit-exclusion-table");
    var timeHeading = section.querySelector("[data-exclusion-time-heading]");
    var actionHeading = section.querySelector("[data-exclusion-action-heading]");
    if (!statusSelect || !table || !timeHeading || !actionHeading) return;
    var labels = { active: "生效中", expired: "已到期", removed: "手动恢复" };
    var emptyMessages = {
      active: ["暂无生效中的排除记录", "点击“添加排除”选择会员，或前往所有会员添加。"],
      expired: ["暂无已到期的排除记录", "按小时设置的排除到期后会显示在这里。"],
      removed: ["暂无手动恢复记录", "手动恢复余额拦截后，记录会显示在这里。"]
    };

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
      cell.colSpan = appliedStatus === "active" ? 7 : 6;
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
      var isHistory = appliedStatus !== "active";
      rows.textContent = "";
      error.hidden = true;
      table.classList.toggle("is-history", isHistory);
      actionHeading.hidden = isHistory;
      timeHeading.textContent = isHistory ? "结束时间 / 添加信息" : "有效期 / 添加时间";
      if (!api() || typeof api().getRecords !== "function") {
        empty("排除名单暂不可用", "请刷新页面后重试。");
        count.textContent = "时间均为北京时间";
        return;
      }
      var records;
      try {
        var timeKey = appliedStatus === "active" ? "createdAt" : appliedStatus === "removed" ? "removedAt" : "expiresAt";
        records = api().getRecords().filter(function (record) {
          var member = String(record.memberId || "").toLowerCase();
          var name = String(record.memberName || "").toLowerCase();
          return record.status === appliedStatus &&
            (!appliedQuery || member.indexOf(appliedQuery) !== -1 || name.indexOf(appliedQuery) !== -1);
        }).sort(function (a, b) {
          return Number(b[timeKey]) - Number(a[timeKey]);
        });
      } catch (exception) {
        empty("排除名单读取失败", "请刷新页面后重试。");
        count.textContent = "时间均为北京时间";
        return;
      }
      if (!records.length) {
        var message = emptyMessages[appliedStatus];
        empty(appliedQuery ? "没有匹配的排除记录" : message[0],
          appliedQuery ? "请调整会员或状态条件后查询。" : message[1]);
      }
      records.forEach(function (record) {
        var row = document.createElement("tr");
        add(row, "td", record.siteId);
        var member = add(row, "td", record.memberName);
        add(member, "small", "ID：" + record.memberId);
        add(row, "td", record.reason);
        var validity = record.expiresAt == null ? "有效期：长期" : "有效至：" + date(record.expiresAt);
        var times = add(row, "td", isHistory ? "结束：" + date(record.status === "removed" ? record.removedAt : record.expiresAt) : validity, "exclusion-date");
        add(times, "small", "添加：" + date(record.createdAt));
        if (isHistory) add(times, "small", validity);
        var status = document.createElement("td");
        add(status, "span", labels[record.status] || "—", "cl-status " + (record.status === "active" ? "cl-status-success" : "exclusion-status-" + record.status));
        row.appendChild(status);
        var operator = add(row, "td", record.status === "expired" ? "系统 / 自动到期" : record.status === "removed" ? "恢复：" + (record.removedBy || "—") : "添加：" + (record.operator || "—"));
        if (isHistory) add(operator, "small", "添加：" + (record.operator || "—"));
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

    function applyFilters() {
      appliedQuery = form.elements.member.value.trim().toLowerCase();
      appliedStatus = statusSelect.value;
      render();
    }

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      applyFilters();
    });
    statusSelect.addEventListener("change", applyFilters);
    form.addEventListener("reset", function () {
      appliedQuery = "";
      appliedStatus = "active";
      render();
    });

    var addButton = section.querySelector("[data-exclusion-add]");
    if (addButton) addButton.addEventListener("click", function () {
      error.hidden = true;
      try {
        if (!api() || typeof api().openAddWithLookup !== "function") throw new Error("unavailable");
        api().openAddWithLookup(members, addButton, function () { form.reset(); });
      } catch (exception) {
        error.textContent = "暂时无法添加排除，请刷新页面后重试。";
        error.hidden = false;
      }
    });

    document.addEventListener("us-balance-exclusions:change", render);
    applyFilters();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
