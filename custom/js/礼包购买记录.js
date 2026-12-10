(function () {
  function ready(callback) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", callback);
      return;
    }
    callback();
  }

  ready(function () {
    var filterButtons = Array.prototype.slice.call(
      document.querySelectorAll("[data-package-filter]")
    );
    var rows = Array.prototype.slice.call(
      document.querySelectorAll("#giftRecordRows tr[data-package]")
    );
    var tableBody = document.getElementById("giftRecordRows");
    var emptyState = document.getElementById("giftRecordEmpty");
    var countLabel = document.getElementById("giftRecordCount");

    if (!filterButtons.length || !tableBody || !emptyState || !countLabel) return;

    function applyFilter(filter) {
      var visibleCount = 0;

      rows.forEach(function (row) {
        var visible = filter === "all" || row.getAttribute("data-package") === filter;
        row.hidden = !visible;
        if (visible) visibleCount += 1;
      });

      filterButtons.forEach(function (button) {
        var active = button.getAttribute("data-package-filter") === filter;
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-selected", active ? "true" : "false");
      });

      tableBody.hidden = visibleCount === 0;
      emptyState.hidden = visibleCount !== 0;
      countLabel.textContent = visibleCount === 0
        ? "共 0 笔订单"
        : "共 " + visibleCount + " 笔订单";
    }

    filterButtons.forEach(function (button) {
      button.addEventListener("click", function () {
        applyFilter(button.getAttribute("data-package-filter"));
      });
    });
  });
})();
