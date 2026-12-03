(function () {
  'use strict';

  var tabs = Array.prototype.slice.call(document.querySelectorAll('[data-at-view]'));
  var views = Array.prototype.slice.call(document.querySelectorAll('[data-at-view-panel]'));
  var taskNotes = document.getElementById('atRules');
  var form = document.getElementById('atEventFilters');
  var rowsBody = document.getElementById('atEventRows');
  var activity = document.getElementById('atEventActivity');
  var start = document.getElementById('atEventStart');
  var end = document.getElementById('atEventEnd');
  var category = document.getElementById('atEventCategory');
  var status = document.getElementById('atEventStatus');
  var keyword = document.getElementById('atEventKeyword');
  var count = document.getElementById('atEventCount');
  var empty = document.getElementById('atEventEmpty');
  var error = document.getElementById('atEventError');
  var exportButton = document.getElementById('atEventExport');
  var defaultEventId = 'EVT_DEFAULT';

  if (!tabs.length || !views.length || !form || !rowsBody || !activity || !start || !end || !category || !status || !keyword || !count || !empty || !error || !exportButton) return;

  Array.prototype.forEach.call(document.querySelectorAll('.at-event-id'), function (element) {
    element.textContent = defaultEventId;
    element.title = '统一原型占位值，正式事件 ID 由开发阶段定义';
  });

  function selectView(name, focusTab) {
    tabs.forEach(function (tab) {
      var active = tab.getAttribute('data-at-view') === name;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      if (active && focusTab) tab.focus();
    });
    views.forEach(function (view) {
      view.hidden = view.getAttribute('data-at-view-panel') !== name;
    });
    if (taskNotes) taskNotes.hidden = name !== 'tasks';
  }

  function filterEvents() {
    var startDate = start.value;
    var endDate = end.value;
    if (startDate && endDate && startDate > endDate) {
      error.textContent = '结束日期不得早于开始日期。';
      error.hidden = false;
      return;
    }
    error.textContent = '';
    error.hidden = true;
    var selectedCategory = category.value;
    var selectedStatus = status.value;
    var query = keyword.value.trim().toLocaleLowerCase();
    var visible = 0;
    Array.prototype.forEach.call(rowsBody.querySelectorAll('tr[data-event-category]'), function (row) {
      var categoryMatch = selectedCategory === 'all' || row.getAttribute('data-event-category') === selectedCategory;
      var statusMatch = selectedStatus === 'all' || row.getAttribute('data-event-status') === selectedStatus;
      var queryMatch = !query || row.textContent.toLocaleLowerCase().indexOf(query) !== -1;
      var show = categoryMatch && statusMatch && queryMatch;
      row.hidden = !show;
      if (show) {
        visible += 1;
        renderSampleMetric(row, startDate, endDate);
      }
    });
    empty.hidden = visible !== 0;
    count.textContent = '共 ' + visible + ' 项事件';
  }

  function renderSampleMetric(row, startDate, endDate) {
    var key = row.getAttribute('data-event-key');
    if (!key) return;
    var countCell = row.querySelector('[data-event-count]');
    var userCell = row.querySelector('[data-event-users]');
    var metric = window.ActivityExposureReport && window.ActivityExposureReport.getSampleEvent(
      key,
      startDate,
      endDate,
      activity.value
    );
    [countCell, userCell].forEach(function (cell) {
      if (cell) {
        cell.replaceChildren();
        delete cell.dataset.exportValue;
      }
    });
    var note = row.querySelector('.at-event-note');
    if (note && note.dataset.defaultText === undefined) note.dataset.defaultText = note.textContent;
    if (!metric) {
      if (countCell) { countCell.textContent = '—'; countCell.dataset.exportValue = '—'; }
      if (userCell) { userCell.textContent = '—'; userCell.dataset.exportValue = '—'; }
      if (note && note.textContent.indexOf('示例数据') !== 0) note.textContent = '当前筛选范围暂无示例统计';
      return;
    }
    if (note) note.textContent = note.dataset.defaultText;
    if (countCell) {
      countCell.textContent = Number(metric.count).toLocaleString('zh-CN');
      countCell.dataset.exportValue = String(metric.count);
      var countNote = document.createElement('small');
      countNote.className = 'at-event-sample';
      countNote.textContent = metric.source;
      countCell.appendChild(countNote);
    }
    if (userCell) {
      userCell.textContent = Number(metric.users).toLocaleString('zh-CN');
      userCell.dataset.exportValue = String(metric.users);
      var userNote = document.createElement('small');
      userNote.className = 'at-event-sample';
      userNote.textContent = metric.source;
      userCell.appendChild(userNote);
    }
  }

  function csvCell(value) {
    return '"' + String(value).replace(/"/g, '""').replace(/\s+/g, ' ').trim() + '"';
  }

  function exportEvents() {
    var visibleRows = Array.prototype.filter.call(rowsBody.querySelectorAll('tr[data-event-category]'), function (row) {
      return !row.hidden;
    });
    var output = [['序号', '事件名称', '事件环节', '事件 ID', '事件次数 / 指标值', '触发用户', '定义与统计状态']];
    visibleRows.forEach(function (row) {
      output.push(Array.prototype.map.call(row.cells, function (cell) { return cell.dataset.exportValue || cell.textContent; }));
    });
    var content = String.fromCharCode(65279) + output.map(function (row) {
      return row.map(csvCell).join(',');
    }).join('\r\n');
    var url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
    var link = document.createElement('a');
    link.href = url;
    link.download = '活动埋点统计.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 0);
  }

  tabs.forEach(function (tab, index) {
    tab.addEventListener('click', function () { selectView(tab.getAttribute('data-at-view'), false); });
    tab.addEventListener('keydown', function (event) {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      var offset = event.key === 'ArrowRight' ? 1 : -1;
      var next = tabs[(index + offset + tabs.length) % tabs.length];
      selectView(next.getAttribute('data-at-view'), true);
    });
  });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    filterEvents();
  });
  form.addEventListener('reset', function () {
    window.setTimeout(filterEvents, 0);
  });
  category.addEventListener('change', filterEvents);
  status.addEventListener('change', filterEvents);
  activity.addEventListener('change', filterEvents);
  start.addEventListener('change', filterEvents);
  end.addEventListener('change', filterEvents);
  keyword.addEventListener('input', filterEvents);
  exportButton.addEventListener('click', exportEvents);
  selectView('events', false);
  filterEvents();
}());
