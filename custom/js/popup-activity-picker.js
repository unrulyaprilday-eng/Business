(function () {
  "use strict";

  var mounted = new WeakMap();

  function mount(root, options, selectedId, onSelect) {
    var state = mounted.get(root);
    if (!state) {
      state = { root: root };
      mounted.set(root, state);
      bind(state);
    }
    state.input = root.querySelector('input[type="search"]');
    state.list = root.querySelector('[role="listbox"]');
    if (!state.input || !state.list) throw new Error("Activity picker requires a search input and listbox.");
    state.options = (options || []).map(function (option) {
      return { value: String(option.value), label: String(option.label) };
    });
    state.onSelect = typeof onSelect === "function" ? onSelect : function () {};
    state.selected = state.options.find(function (option) { return option.value === String(selectedId || ""); }) || null;
    state.input.value = state.selected ? state.selected.label : "";
    state.input.setAttribute("aria-autocomplete", "list");
    state.input.setCustomValidity("");
    state.input.removeAttribute("aria-invalid");
    close(state);

    return {
      validate: function () {
        if (state.selected && state.input.value === state.selected.label && state.options.indexOf(state.selected) !== -1) {
          state.input.setCustomValidity("");
          state.input.removeAttribute("aria-invalid");
          return true;
        }
        state.input.setCustomValidity("请从列表中选择有效的活动");
        state.input.setAttribute("aria-invalid", "true");
        state.input.focus();
        open(state);
        state.input.reportValidity();
        return false;
      }
    };
  }

  function close(state) {
    state.list.hidden = true;
    state.input.setAttribute("aria-expanded", "false");
    state.input.removeAttribute("aria-activedescendant");
    state.active = -1;
  }

  function open(state) {
    var query = state.selected && state.input.value === state.selected.label ? "" : state.input.value.trim().toLocaleLowerCase();
    state.filtered = state.options.filter(function (option) { return option.label.toLocaleLowerCase().indexOf(query) !== -1; });
    state.list.textContent = "";
    state.active = -1;
    state.filtered.forEach(function (option, index) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = "announcement-option";
      button.setAttribute("role", "option");
      button.setAttribute("tabindex", "-1");
      button.setAttribute("data-activity-index", String(index));
      button.id = state.list.id + "-option-" + index;
      button.textContent = option.label;
      button.setAttribute("aria-selected", state.selected === option ? "true" : "false");
      button.classList.toggle("is-selected", state.selected === option);
      state.list.appendChild(button);
    });
    if (!state.filtered.length) {
      var empty = document.createElement("span");
      empty.className = "announcement-empty";
      empty.textContent = "未找到匹配的活动";
      state.list.appendChild(empty);
    }
    state.list.hidden = false;
    state.input.setAttribute("aria-expanded", "true");
    state.input.removeAttribute("aria-activedescendant");
  }

  function highlight(state, index) {
    state.active = index;
    var buttons = state.list.querySelectorAll("[data-activity-index]");
    Array.prototype.forEach.call(buttons, function (button, position) {
      button.classList.toggle("is-selected", position === index);
    });
    var active = buttons[index];
    if (active) {
      state.input.setAttribute("aria-activedescendant", active.id);
      if (active.scrollIntoView) active.scrollIntoView({ block: "nearest" });
    }
  }

  function select(state, index) {
    var option = state.filtered[index];
    if (!option) return;
    state.selected = option;
    state.input.value = option.label;
    state.input.setCustomValidity("");
    state.input.removeAttribute("aria-invalid");
    close(state);
    state.onSelect(option.value);
  }

  function bind(state) {
    state.root.addEventListener("focusin", function (event) {
      if (event.target === state.input) open(state);
    });
    state.root.addEventListener("focusout", function (event) {
      if (!state.root.contains(event.relatedTarget)) close(state);
    });
    state.root.addEventListener("input", function (event) {
      if (event.target !== state.input) return;
      state.selected = null;
      state.input.setCustomValidity("");
      state.input.removeAttribute("aria-invalid");
      open(state);
      state.onSelect("");
    });
    state.root.addEventListener("pointerdown", function (event) {
      var button = event.target.closest("[data-activity-index]");
      if (button && state.list.contains(button)) event.preventDefault();
    });
    state.root.addEventListener("click", function (event) {
      if (event.target === state.input) {
        open(state);
        return;
      }
      var button = event.target.closest("[data-activity-index]");
      if (button && state.list.contains(button)) select(state, Number(button.getAttribute("data-activity-index")));
    });
    state.root.addEventListener("keydown", function (event) {
      if (event.target !== state.input) return;
      if (event.key === "Escape") {
        if (!state.list.hidden) {
          event.preventDefault();
          event.stopPropagation();
          close(state);
        }
        return;
      }
      if (event.key === "Tab") { close(state); return; }
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        if (state.list.hidden) open(state);
        if (!state.filtered.length) return;
        var direction = event.key === "ArrowDown" ? 1 : -1;
        var next = state.active < 0 ? (direction > 0 ? 0 : state.filtered.length - 1) : (state.active + direction + state.filtered.length) % state.filtered.length;
        highlight(state, next);
      } else if (event.key === "Enter" && !state.list.hidden) {
        event.preventDefault();
        if (state.active >= 0) select(state, state.active);
      }
    });
  }

  window.PopupActivityPicker = { mount: mount };
}());
