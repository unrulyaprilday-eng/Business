(function () {
  // 静态演示数据：服务端接口接入前用于展示筛选和榜单结果交互。
  var rows = [
    { rank: 1, account: "mango_5566", score: "2,168,800.00", reward: "18,888.00", status: "待领取", rankType: "打码排行榜", activity: "排行榜·打码·月榜", cycle: "月榜" },
    { rank: 2, account: "alice8821", score: "1,826,600.00", reward: "12,660.00", status: "待领取", rankType: "打码排行榜", activity: "排行榜·打码·月榜", cycle: "月榜" },
    { rank: 3, account: "bravo777", score: "1,398,200.00", reward: "8,200.00", status: "已领取", rankType: "打码排行榜", activity: "排行榜·打码·月榜", cycle: "月榜" },
    { rank: 1, account: "cn_player09", score: "88,800.00", reward: "8,888.00", status: "待领取", rankType: "充值排行榜", activity: "排行榜·充值·周榜", cycle: "周榜" },
    { rank: 2, account: "sunny_1008", score: "66,600.00", reward: "6,660.00", status: "已领取", rankType: "充值排行榜", activity: "排行榜·充值·周榜", cycle: "周榜" },
    { rank: 3, account: "member6021", score: "52,000.00", reward: "5,200.00", status: "已过期", rankType: "充值排行榜", activity: "排行榜·充值·周榜", cycle: "周榜" },
    { rank: 1, account: "invite_master", score: "328", reward: "8,888.00", status: "已领取", rankType: "邀请排行榜", activity: "排行榜·邀请·日榜", cycle: "日榜" },
    { rank: 2, account: "share_2026", score: "286", reward: "6,660.00", status: "待领取", rankType: "邀请排行榜", activity: "排行榜·邀请·日榜", cycle: "日榜" },
    { rank: 3, account: "team_builder", score: "241", reward: "5,200.00", status: "已过期", rankType: "邀请排行榜", activity: "排行榜·邀请·日榜", cycle: "日榜" }
  ];

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (character) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[character];
    });
  }

  function selectedValue(name) {
    var select = document.querySelector('[data-select="' + name + '"]');
    var active = select && select.querySelector(".select-menu li.active");
    return active ? active.getAttribute("data-value") : "";
  }

  function filterRows() {
    var rankType = selectedValue("rankType");
    var activity = selectedValue("activity");
    var cycle = selectedValue("cycle");
    return rows.filter(function (item) {
      return (!rankType || item.rankType === rankType) &&
        (!activity || item.activity === activity) &&
        (!cycle || item.cycle === cycle);
    });
  }

  function renderRows(filteredRows) {
    var tbody = document.getElementById("rankRows");
    var total = document.getElementById("totalRows");
    var pageTotal = document.getElementById("pageTotal");
    if (!tbody || !total) return;

    if (!filteredRows.length) {
      tbody.innerHTML = '<tr class="empty-row"><td colspan="6">暂无符合条件的排行榜数据</td></tr>';
    } else {
      tbody.innerHTML = filteredRows.map(function (item) {
        var topClass = item.rank <= 3 ? " top" + item.rank : "";
        var statusClass = item.status === "已领取" ? "is-received" : (item.status === "已过期" ? "is-expired" : "is-pending");
        return [
          "<tr>",
          "<td>" + escapeHtml(item.activity.replace(/·/g, " · ")) + "</td>",
          '<td><span class="rank-badge' + topClass + '">' + escapeHtml(item.rank) + "</span></td>",
          "<td>" + escapeHtml(item.account) + "</td>",
          "<td>" + escapeHtml(item.score) + "</td>",
          '<td class="reward">' + escapeHtml(item.reward) + "</td>",
          '<td><span class="status-tag ' + statusClass + '">' + escapeHtml(item.status) + "</span></td>",
          "</tr>"
        ].join("");
      }).join("");
    }

    total.textContent = String(filteredRows.length);
    if (pageTotal) pageTotal.textContent = filteredRows.length ? "1" : "0";
  }

  function closeSelects(except) {
    Array.prototype.forEach.call(document.querySelectorAll(".select-control"), function (select) {
      if (select !== except) {
        select.classList.remove("open");
        var menu = select.querySelector(".select-menu");
        if (menu) menu.hidden = true;
      }
    });
  }

  function bindSelects() {
    Array.prototype.forEach.call(document.querySelectorAll(".select-control"), function (select) {
      var trigger = select.querySelector(".select-trigger");
      var label = select.querySelector(".select-trigger span");
      var menu = select.querySelector(".select-menu");
      if (!trigger || !label || !menu) return;

      trigger.addEventListener("click", function () {
        var opening = menu.hidden;
        closeSelects(select);
        menu.hidden = !opening;
        select.classList.toggle("open", opening);
      });

      Array.prototype.forEach.call(menu.querySelectorAll("li"), function (item) {
        item.addEventListener("click", function () {
          Array.prototype.forEach.call(menu.querySelectorAll("li"), function (li) {
            li.classList.remove("active");
          });
          item.classList.add("active");
          label.textContent = item.textContent.trim();
          label.style.color = "#303133";
          menu.hidden = true;
          select.classList.remove("open");
        });
      });
    });

    document.addEventListener("click", function (event) {
      if (!event.target.closest(".select-control")) closeSelects();
    });
  }

  function bindForm() {
    var form = document.getElementById("rankFilter");
    if (!form) return;

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      renderRows(filterRows());
    });

    form.addEventListener("reset", function () {
      window.setTimeout(function () {
        Array.prototype.forEach.call(form.querySelectorAll(".select-control"), function (select) {
          var label = select.querySelector(".select-trigger span");
          if (label) {
            label.style.color = "#a8b2c0";
            label.textContent = select.getAttribute("data-select") === "cycle" ? "全部周期" :
              (select.getAttribute("data-select") === "activity" ? "请选择活动" : "请选择榜单子类型");
          }
          Array.prototype.forEach.call(select.querySelectorAll(".select-menu li"), function (li) {
            li.classList.remove("active");
          });
          select.classList.remove("open");
          var menu = select.querySelector(".select-menu");
          if (menu) menu.hidden = true;
        });
        renderRows(rows);
      }, 0);
    });
  }

  function init() {
    var form = document.getElementById("rankFilter");
    if (!form) return;
    renderRows(rows);
    bindSelects();
    bindForm();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
