(function (window, document) {
  'use strict';
  var levels = Array.from({ length: 11 }, function (_, index) { return 'VIP' + index; });

  function control(prefix, key) {
    return document.getElementById(prefix + 'Vip' + key);
  }

  function read(prefix) {
    var limited = control(prefix, 'Only').checked;
    return {
      mode: limited ? 'vip' : 'all',
      vipLevels: limited ? levels.filter(function (_, index) { return control(prefix, index).checked; }) : []
    };
  }

  function restore(prefix, rule) {
    var limited = !!rule && rule.mode === 'vip';
    var selected = limited && Array.isArray(rule.vipLevels) ? rule.vipLevels : [];
    control(prefix, 'Only').checked = limited;
    control(prefix, 'All').checked = !limited;
    levels.forEach(function (name, index) { control(prefix, index).checked = selected.includes(name); });
  }

  function restoreDaily(record) {
    var members = Array.isArray(record.members) ? record.members : [];
    var rule = record.participation;
    var warning = control('rg', 'Legacy');
    warning.hidden = true;
    if (!rule && members.length && !members.includes('全体用户')) {
      var selected = members.filter(function (name) { return levels.includes(name); });
      var other = members.filter(function (name) { return !levels.includes(name); });
      rule = { mode: selected.length ? 'vip' : 'all', vipLevels: selected };
      if (other.length) {
        warning.textContent = '原适用人群中的“' + other.join('、') + '”未自动转换。请在用户标签限制中确认后再保存。';
        warning.hidden = false;
      }
    }
    restore('rg', rule);
  }

  function invalid(rule) {
    return !!rule && rule.mode === 'vip' && !rule.vipLevels.length;
  }

  window.ActivityVip = {
    read: read, restore: restore, restoreDaily: restoreDaily,
    invalid: invalid, message: '请至少选择一个 VIP 等级。'
  };
})(window, document);
