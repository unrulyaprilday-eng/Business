(function (window, document) {
  "use strict";

  var options = [
    { id: "native", name: "\u539f\u751f\u5305" },
    { id: "pwa", name: "PWA \u5feb\u6377 APP" },
    { id: "fast", name: "\u6781\u901f\u5305" }
  ];

  function getOptions() {
    return options.map(function (option) { return { id: option.id, name: option.name }; });
  }

  function isValid(value) {
    return !value || options.some(function (option) { return option.id === String(value); });
  }

  function populateSelect(select, selectedValue) {
    if (!select) { return; }
    var value = selectedValue == null ? select.value : String(selectedValue);
    while (select.options.length) { select.remove(0); }
    var unlimited = document.createElement("option");
    unlimited.value = "";
    unlimited.textContent = "\u4e0d\u9650\u5236";
    select.appendChild(unlimited);
    getOptions().forEach(function (item) {
      var option = document.createElement("option");
      option.value = item.id;
      option.textContent = item.name;
      select.appendChild(option);
    });
    if (value && !isValid(value)) {
      var unavailable = document.createElement("option");
      unavailable.value = value;
      unavailable.textContent = "\u5f53\u524d\u4e0d\u53ef\u7528\u7c7b\u578b (" + value + ")";
      unavailable.disabled = true;
      select.appendChild(unavailable);
    }
    select.value = value || "";
  }

  window.ActivityAppTypes = {
    getOptions: getOptions,
    isValid: isValid,
    populateSelect: populateSelect
  };
})(window, document);
