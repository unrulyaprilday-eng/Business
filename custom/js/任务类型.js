(function () {
  'use strict';
  function ready() {
    var source = window.GeneralTaskTypes;
    var body = document.getElementById('tc-rows');
    var category = document.getElementById('tc-category');
    var kind = document.getElementById('tc-kind');
    var query = document.getElementById('tc-query');
    var reset = document.getElementById('tc-reset');
    var count = document.getElementById('tc-count');
    var filter = document.getElementById('tc-filter');
    if (!source || !Array.isArray(source.types) || !Array.isArray(source.categories) || !body || !category || !kind || !query || !reset || !count || !filter) return;
    var labels = {};
    source.categories.forEach(function (item) {
      labels[item.id] = item.id + ' ' + item.label;
      var option = document.createElement('option');
      option.value = item.id;
      option.textContent = labels[item.id];
      category.appendChild(option);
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
      if (item.fixedSource) parts.push('来源固定：' + item.fixedSource.name + '（' + item.fixedSource.id + '）');
      return parts.join('；');
    }
    function render() {
      var keyword = query.value.trim().toLowerCase();
      var rows = source.types.filter(function (item) {
        return (!category.value || String(item.categoryId) === category.value) && (!kind.value || item.kind === kind.value) && (!keyword || (item.code + ' ' + item.name).toLowerCase().indexOf(keyword) !== -1);
      });
      count.textContent = rows.length === source.types.length ? '共 ' + rows.length + ' 种任务类型' : '显示 ' + rows.length + ' / ' + source.types.length + ' 种任务类型';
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
      if (!rows.length) {
        var emptyRow = document.createElement('tr');
        var empty = cell(emptyRow, '未找到匹配的任务类型，请调整筛选条件。', 'tc-empty');
        empty.colSpan = 6;
        body.appendChild(emptyRow);
      }
    }
    category.addEventListener('change', render);
    kind.addEventListener('change', render);
    query.addEventListener('input', render);
    filter.addEventListener('submit', function (event) { event.preventDefault(); render(); });
    reset.addEventListener('click', function () { category.value = ''; kind.value = ''; query.value = ''; render(); });
    render();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
  else ready();
}());
