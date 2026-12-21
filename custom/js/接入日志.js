(function () {
  if (!document.querySelector("#onlineRows") || !document.querySelector("#sessionRows")) return;

  function pad(value) { return String(value).padStart(2, "0"); }

  // 在线示例使用本地日期，历史记录保留原始登录、下线时间。
  var sampleLogin = new Date(Date.now() - 2 * 3600000);
  var sampleDate = [sampleLogin.getFullYear(), pad(sampleLogin.getMonth() + 1), pad(sampleLogin.getDate())].join("-");
  var online = [
    { agent: "Mia", account: "cs_1021", site: "sport", siteName: "体育站", login: sampleDate + " " + pad(sampleLogin.getHours()) + ":00", logout: null, sessions: 5 },
    { agent: "Mia", account: "cs_1021", site: "sport", siteName: "体育站", login: "2026-05-22 11:56", logout: "2026-05-22 18:14", sessions: 18 },
    { agent: "Noah", account: "cs_1036", site: "main", siteName: "主站", login: "2026-05-22 09:02", logout: "2026-05-22 17:45", sessions: 22 },
    { agent: "Aiden", account: "cs_1008", site: "main", siteName: "主站", login: "2026-05-22 08:57", logout: "2026-05-22 18:03", sessions: 26 },
    { agent: "Aiden", account: "cs_1008", site: "live", siteName: "娱乐城", login: "2026-05-21 18:58", logout: "2026-05-21 23:04", sessions: 11 }
  ];
  var sessions = [
    { date: "2026-05-22", id: "CS20260522001", member: "Aiden_8831", vip: "VIP 4", site: "main", siteName: "主站", agent: "Aiden", account: "cs_1008", start: "14:26", end: "14:41", result: "已解决", transcript: ["Aiden_8831 · 14:26|我充值已经扣款了，但是账户余额还没增加。", "Aiden · 14:27|您好，我先帮您核对订单和到账记录，请稍等。", "Aiden · 14:40|订单已补记到账，您可以刷新余额查看。"] },
    { date: "2026-05-22", id: "CS20260522002", member: "Mia_2190", vip: "VIP 2", site: "sport", siteName: "体育站", agent: "Mia", account: "cs_1021", start: "13:12", end: "13:28", result: "已解决", transcript: ["Mia_2190 · 13:12|提现一直在审核中，请问什么时候可以到账？", "Mia · 13:14|我已为您查询审核节点，预计今天完成。"] },
    { date: "2026-05-22", id: "CS20260522003", member: "Noah_5567", vip: "VIP 1", site: "main", siteName: "主站", agent: "Noah", account: "cs_1036", start: "10:05", end: "10:17", result: "转交处理", transcript: ["Noah_5567 · 10:05|昨天参与活动的奖励没有派发。", "Noah · 10:10|我先为您核对活动资格，转交活动专员继续处理。"] }
  ];
  var $ = function (selector) { return document.querySelector(selector); };
  var escapeHtml = function (value) { return String(value == null ? "" : value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); };
  function filters() { return { site: $("#siteFilter").value, agent: $("#agentFilter").value, date: $("#dateFilter").value, keyword: $("#keywordFilter").value.trim().toLowerCase() }; }
  function match(row, filter, isSession) {
    var date = isSession ? row.date : row.login.slice(0, 10);
    var text = [row.id, row.member, row.agent, row.account, row.siteName].join(" ").toLowerCase();
    return (!filter.date || date === filter.date) &&
      (filter.site === "all" || row.site === filter.site) &&
      (filter.agent === "all" || row.account === filter.agent) &&
      (!filter.keyword || text.includes(filter.keyword));
  }

  function duration(start, end) {
    var seconds = Math.floor((end - start) / 1000);
    if (!Number.isFinite(seconds) || seconds < 0) return "—";
    return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(pad).join(":");
  }

  function renderOnline() {
    var filter = filters();
    var rows = online.filter(function (row) { return match(row, filter, false); });
    $("#onlineRows").innerHTML = rows.map(function (row) {
      var start = Date.parse(row.login.replace(" ", "T"));
      var end = row.logout ? Date.parse(row.logout.replace(" ", "T")) : Date.now();
      var status = row.logout ? '<span class="status done">已下线</span>' : '<span class="status success">在线</span>';
      var timer = row.logout ? "" : ' data-login="' + start + '"';
      return "<tr><td><strong>" + escapeHtml(row.account) + "</strong><small>" + escapeHtml(row.agent) + "</small></td>" +
        "<td>" + escapeHtml(row.siteName) + "<small>" + escapeHtml(row.site) + "</small></td>" +
        "<td>" + escapeHtml(row.login) + "</td><td>" + escapeHtml(row.logout || "—") + "</td>" +
        "<td" + timer + ">" + duration(start, end) + "</td><td>" + row.sessions + "</td><td>" + status + "</td></tr>";
    }).join("") || '<tr><td colspan="7" class="empty-cell">暂无符合条件的在线记录</td></tr>';
    return rows.length;
  }
  function renderSessions() { var filter = filters(); var rows = sessions.filter(function (row) { return match(row, filter, true); }); $("#sessionRows").innerHTML = rows.map(function (row) { return "<tr><td>" + row.id + "</td><td><strong>" + escapeHtml(row.member) + "</strong><small>" + row.vip + "</small></td><td>" + row.siteName + "<small>" + row.site + "</small></td><td>" + row.agent + "<small>" + row.account + "</small></td><td>" + row.start + "</td><td>" + row.end + "</td><td><span class=\"status " + (row.result === "已解决" ? "success" : "done") + "\">" + row.result + "</span></td><td><button class=\"action-link\" data-view=\"" + row.id + "\" type=\"button\">查看记录</button></td></tr>"; }).join("") || "<tr><td colspan=\"8\" class=\"empty-cell\">暂无符合条件的会话记录</td></tr>"; return rows.length; }
  function render() {
    var count = $('[data-panel="online"]').hidden ? renderSessions() : renderOnline();
    $("#resultCount").textContent = "共 " + count + " 条记录";
  }
  function showConversation(id) { var row = sessions.find(function (item) { return item.id === id; }); if (!row) return; $("#modalMeta").textContent = row.id + " · " + row.siteName + "｜" + row.site + " · " + row.agent; $(".conversation-meta").innerHTML = "<span>接入 " + row.start + "</span><span>结束 " + row.end + "</span><span>结果：" + row.result + "</span>"; $("#transcript").innerHTML = row.transcript.map(function (item, i) { var parts = item.split("|"); return "<div class=\"bubble " + (i ? "agent" : "customer") + "\"><small>" + escapeHtml(parts[0]) + "</small>" + escapeHtml(parts[1]) + "</div>"; }).join(""); $("#conversationModal").hidden = false; $("#conversationModal").setAttribute("aria-hidden", "false"); }
  document.addEventListener("click", function (event) { var tab = event.target.closest("[data-tab]"); if (tab) { document.querySelectorAll("[data-tab]").forEach(function (item) { item.classList.toggle("is-active", item === tab); }); document.querySelectorAll("[data-panel]").forEach(function (panel) { panel.hidden = panel.getAttribute("data-panel") !== tab.getAttribute("data-tab"); }); render(); return; } var view = event.target.closest("[data-view]"); if (view) { showConversation(view.getAttribute("data-view")); return; } if (event.target.closest("#closeModal") || event.target.closest("#closeModalFooter")) { $("#conversationModal").hidden = true; $("#conversationModal").setAttribute("aria-hidden", "true"); } });
  $("#applyFilters").addEventListener("click", render); $("#recordFilter").addEventListener("change", function () { var value = this.value; if (value !== "all") { var tab = document.querySelector("[data-tab='" + value + "']"); if (tab) tab.click(); } }); $("#resetFilters").addEventListener("click", function () { $("#siteFilter").value = "all"; $("#agentFilter").value = "all"; $("#dateFilter").value = ""; $("#recordFilter").value = "all"; $("#keywordFilter").value = ""; render(); });
  render();
  setInterval(function () {
    if (document.hidden || $('[data-panel="online"]').hidden) return;
    document.querySelectorAll("#onlineRows [data-login]").forEach(function (cell) {
      cell.textContent = duration(Number(cell.dataset.login), Date.now());
    });
  }, 1000);
}());
