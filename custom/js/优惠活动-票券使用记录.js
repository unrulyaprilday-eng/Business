(function () {
  var form = document.querySelector(".usage-toolbar");
  var rows = Array.prototype.slice.call(document.querySelectorAll("#usageRows tr"));
  var searchButton = document.getElementById("searchUsage");

  function syncTicketTypes() {
    var select = form.elements.namedItem("ticketType");
    var labels;
    try {
      labels = window.parent.ticketCenterTypeLabels;
    } catch (error) {
      // 本地文件可能无法读取父页，保留页面自带的类型和标签。
      return;
    }
    if (!select || !labels) { return; }

    var selected = select.value;
    select.options.length = 1;
    Object.keys(labels).forEach(function (type) {
      select.add(new Option(labels[type], type));
    });
    select.value = labels[selected] ? selected : "";

    rows.forEach(function (row) {
      var tag = row.querySelector(".tag");
      if (tag) { tag.textContent = labels[row.getAttribute("data-ticket-type")] || "—"; }
    });
  }

  function normalize(value) {
    return (value || "").trim().toLowerCase();
  }

  function rowMatches(row, values) {
    var cells = row.children;
    var userId = normalize(cells[1].textContent);
    var ticketName = normalize(cells[4].textContent);
    var ticketType = normalize(row.getAttribute("data-ticket-type"));
    var status = normalize(cells[6].textContent);

    return (!values.userId || userId.indexOf(values.userId) !== -1) &&
      (!values.ticketKeyword || ticketName.indexOf(values.ticketKeyword) !== -1) &&
      (!values.ticketName || ticketName.indexOf(values.ticketName) !== -1) &&
      (!values.ticketType || ticketType === values.ticketType) &&
      (!values.status || status === values.status);
  }

  function applyFilter() {
    var data = new FormData(form);
    var values = {
      userId: normalize(data.get("userId")),
      ticketKeyword: normalize(data.get("ticketId")),
      ticketName: normalize(data.get("ticketName")),
      ticketType: normalize(data.get("ticketType")),
      status: normalize(data.get("status"))
    };

    rows.forEach(function (row) {
      row.hidden = !rowMatches(row, values);
    });
  }

  if (searchButton && form) {
    syncTicketTypes();
    searchButton.addEventListener("click", applyFilter);
    form.addEventListener("reset", function () {
      window.setTimeout(function () {
        rows.forEach(function (row) {
          row.hidden = false;
        });
      }, 0);
    });
  }
})();
