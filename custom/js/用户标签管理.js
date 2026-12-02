(function () {
  "use strict";

  function init() {
    var tableBody = document.querySelector("[data-tag-rows]");
    var emptyState = document.querySelector("[data-tag-empty]");
    var addModal = document.querySelector('[data-modal="add-tag"]');
    var deleteModal = document.querySelector('[data-modal="delete-tag"]');
    var addForm = document.querySelector("[data-tag-form]");
    var nameInput = document.querySelector("[data-tag-name]");
    var colorInput = document.querySelector("[data-tag-color]");
    var feedback = document.querySelector("[data-feedback]");
    var pendingDeleteId = "";

    if (!tableBody || !addModal || !deleteModal || !window.MemberTagStore) return;

    function showFeedback(message) {
      feedback.textContent = message;
      feedback.hidden = false;
      window.clearTimeout(showFeedback.timer);
      showFeedback.timer = window.setTimeout(function () { feedback.hidden = true; }, 2600);
    }

    function closeModal(modal) {
      modal.hidden = true;
    }

    function render() {
      var tags = window.MemberTagStore.getTags();
      tableBody.textContent = "";
      emptyState.hidden = tags.length > 0;
      tags.forEach(function (tag, index) {
        var row = document.createElement("tr");
        var numberCell = document.createElement("td");
        var nameCell = document.createElement("td");
        var colorCell = document.createElement("td");
        var countCell = document.createElement("td");
        var actionCell = document.createElement("td");
        var swatch = document.createElement("span");
        var deleteButton = document.createElement("button");

        numberCell.textContent = String(index + 1);
        swatch.className = "tag-swatch";
        swatch.style.backgroundColor = tag.color;
        swatch.setAttribute("aria-label", "标签颜色");
        nameCell.textContent = tag.name;
        colorCell.appendChild(swatch);
        countCell.textContent = String(window.MemberTagStore.countAssignments(tag.id));
        deleteButton.type = "button";
        deleteButton.className = "text-action danger-action";
        deleteButton.textContent = "删除";
        deleteButton.setAttribute("data-delete-tag", tag.id);
        actionCell.appendChild(deleteButton);
        row.appendChild(numberCell);
        row.appendChild(nameCell);
        row.appendChild(colorCell);
        row.appendChild(countCell);
        row.appendChild(actionCell);
        tableBody.appendChild(row);
      });
    }

    document.querySelector("[data-open-add]").addEventListener("click", function () {
      nameInput.value = "";
      colorInput.value = "#1683ff";
      addModal.hidden = false;
      nameInput.focus();
    });

    addForm.addEventListener("submit", function (event) {
      event.preventDefault();
      try {
        window.MemberTagStore.createTag(nameInput.value, colorInput.value);
        closeModal(addModal);
        render();
        showFeedback("标签已添加");
      } catch (error) {
        nameInput.setCustomValidity(error.message);
        nameInput.reportValidity();
        nameInput.addEventListener("input", function clearValidity() {
          nameInput.setCustomValidity("");
          nameInput.removeEventListener("input", clearValidity);
        });
      }
    });

    document.querySelector("[data-tag-rows]").addEventListener("click", function (event) {
      var button = event.target.closest("[data-delete-tag]");
      if (!button) return;
      pendingDeleteId = button.getAttribute("data-delete-tag");
      var tag = window.MemberTagStore.getTags().find(function (item) { return item.id === pendingDeleteId; });
      document.querySelector("[data-delete-name]").textContent = tag ? tag.name : "该标签";
      deleteModal.hidden = false;
    });

    document.querySelector("[data-confirm-delete]").addEventListener("click", function () {
      if (!pendingDeleteId) return;
      window.MemberTagStore.deleteTag(pendingDeleteId);
      pendingDeleteId = "";
      closeModal(deleteModal);
      render();
      showFeedback("标签已删除，关联会员的标签已同步移除");
    });

    document.querySelectorAll("[data-close-modal]").forEach(function (button) {
      button.addEventListener("click", function () {
        closeModal(button.closest(".tag-modal-mask"));
        pendingDeleteId = "";
      });
    });

    [addModal, deleteModal].forEach(function (modal) {
      modal.addEventListener("click", function (event) {
        if (event.target === modal) closeModal(modal);
      });
    });

    render();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
}());
