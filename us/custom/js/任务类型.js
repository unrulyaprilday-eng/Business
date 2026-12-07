(function () {
  'use strict';
  function ready() {
    var source = window.GeneralTaskTypes;
    var body = document.getElementById('tc-rows');
    if (!source || !Array.isArray(source.types) || !Array.isArray(source.categories) || !body) return;
    var labels = {};
    source.categories.forEach(function (item) {
      labels[item.id] = item.id + ' ' + item.label;
    });
    function cell(row, value, className) {
      var td = document.createElement('td');
      if (className) td.className = className;
      td.textContent = value;
      row.appendChild(td);
      return td;
    }
    function configuration(item) {
      var parts = item.kind === 'event' ? ['—'] : ['比较符', item.targetLabel || '目标值'];
      if (item.gameScope) parts.push('游戏范围（可选）');
      return parts.join('、');
    }
    function render() {
      var rows = source.types;
      body.textContent = '';
      rows.forEach(function (item) {
        var row = document.createElement('tr');
        cell(row, labels[item.categoryId] || item.categoryId);
        cell(row, item.code, 'tc-code');
        cell(row, item.name);
        var kindCell = cell(row, '');
        var tag = document.createElement('span');
        tag.className = 'tc-kind' + (item.kind === 'event' ? ' tc-kind-event' : '');
        tag.textContent = item.kind === 'event' ? '单次事件' : '数值条件';
        kindCell.appendChild(tag);
        cell(row, item.basis);
        cell(row, configuration(item));
        body.appendChild(row);
      });
    }
    render();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
  else ready();
}());
