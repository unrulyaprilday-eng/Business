(function (global) {
  'use strict';

  let editorCount = 0;

  function element(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value != null) node.textContent = value;
    return node;
  }

  function option(value, title) {
    const node = element('option', '', title);
    node.value = value;
    return node;
  }

  function placeholderSelect(placeholder) {
    const node = element('select', 'cl-select');
    node.append(option('', placeholder));
    return node;
  }

  function mount(root, options) {
    const catalog = global.GeneralTaskTypes;
    if (!root || !catalog || !options || typeof options.save !== 'function') return null;

    const part = (name) => root.querySelector('[data-task-' + name + ']');
    const button = (action) => root.querySelector('[data-task-action="' + action + '"]');
    const rowsBody = part('rows');
    const operationColumn = part('action-column');
    const count = part('count');
    const mode = part('mode');
    const bar = part('bar');
    const barMessage = part('save-message');
    const notice = part('notice');
    const edit = button('edit');
    const add = button('add');
    const cancel = button('cancel');
    const save = button('save');
    if (![rowsBody, operationColumn, count, mode, bar, barMessage, notice, edit, add, cancel, save].every(Boolean)) return null;

    const editorId = ++editorCount;
    let nextRow = 0;
    let committed = [];
    let draft = null;
    let context = null;
    let saving = false;
    let attempted = false;
    let views = [];
    const saveHint = '保存后更新当前活动的任务要求。';

    function blankRow(id) {
      return { id, typeCode: '', comparator: '', target: '', scopeMode: '', scopeValues: [] };
    }

    function setNotice(message) {
      notice.textContent = message;
      notice.hidden = !message;
    }

    function setSaveMessage(message, isError) {
      barMessage.textContent = message;
      barMessage.classList.toggle('is-error', Boolean(isError));
    }

    function refreshChrome() {
      const editing = draft !== null;
      root.dataset.mode = editing ? 'edit' : 'view';
      mode.textContent = editing ? '编辑中' : '只读';
      mode.classList.toggle('is-editing', editing);
      edit.hidden = editing;
      add.hidden = bar.hidden = operationColumn.hidden = !editing;
      edit.disabled = !context;
      add.disabled = cancel.disabled = save.disabled = saving;
      rowsBody.inert = saving;
      save.textContent = saving ? '保存中…' : '保存';
      if (typeof options.onEditingChange === 'function') options.onEditingChange(editing);
    }

    function focusField(field, scroll) {
      if (!field) return;
      if (scroll) field.node.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      field.node.focus({ preventScroll: true });
    }

    function allowedTypes() {
      if (!Array.isArray(context.allowedCodes)) return catalog.types;
      return catalog.types.filter((type) => context.allowedCodes.includes(type.code));
    }

    function renderRow(row, index, editing) {
      const fields = Object.create(null);
      const type = catalog.resolve(row.typeCode);
      const tr = element('tr');
      const rowNumber = (index + 1).toString().padStart(2, '0');
      tr.append(element('td', 'gtc-row-number', rowNumber));

      function register(parent, name, label, control, focusNode) {
        const wrapper = element('div', 'gtc-field');
        const error = element('span', 'gtc-field-error');
        const node = focusNode || control;
        error.id = 'gtc-' + editorId + '-' + index + '-' + name;
        error.hidden = true;
        node.setAttribute('aria-label', '第 ' + (index + 1) + ' 条：' + label);
        fields[name] = { node, error };
        wrapper.append(control, error);
        parent.append(wrapper);
      }

      function changed() {
        paintRow(view);
        updateSaveMessage();
      }

      const typeCell = element('td');
      if (editing) {
        const select = placeholderSelect('请选择任务类型');
        const available = allowedTypes();
        catalog.categories.forEach((category) => {
          const group = element('optgroup');
          group.label = category.label;
          available.filter((item) => item.categoryId === category.id).forEach((item) => {
            group.append(option(item.code, item.code + ' · ' + item.name));
          });
          if (group.children.length) select.append(group);
        });
        if (available.some((item) => item.code === row.typeCode)) select.value = row.typeCode;
        register(typeCell, 'typeCode', '任务类型', select);
        select.addEventListener('change', () => {
          Object.assign(row, blankRow(row.id), { typeCode: select.value });
          renderRows();
          focusField(views[index].fields.typeCode);
          updateSaveMessage();
        });
      } else {
        typeCell.append(element('strong', 'gtc-type-name', type ? type.name : '未知任务类型'));
      }
      if (type) {
        const meta = element('span', 'gtc-type-meta');
        if (!editing) meta.append(element('code', '', type.code));
        meta.append(element('span', '', type.kind === 'event' ? '单次事件' : '数值条件'));
        typeCell.append(meta);
      }
      tr.append(typeCell);

      if (type && type.kind === 'event') {
        const note = element('td', 'gtc-event-note', '按完成事件判断');
        note.colSpan = 2;
        tr.append(note);
      } else if (type) {
        const comparators = catalog.getComparators(type, context);
        const unit = type.unit === 'currency' ? context.currency : type.unit;
        const comparatorCell = element('td');
        const targetCell = element('td');
        if (editing) {
          const select = placeholderSelect('请选择');
          comparators.forEach((item) => select.append(option(item.id, item.label + ' ' + item.symbol)));
          if (comparators.some((item) => item.id === row.comparator)) select.value = row.comparator;
          register(comparatorCell, 'comparator', '比较符', select);
          select.addEventListener('change', () => { row.comparator = select.value; changed(); });

          const input = element('input', 'cl-input');
          input.type = 'text';
          input.inputMode = type.unit === 'currency' || type.unit === '倍' ? 'decimal' : 'numeric';
          input.autocomplete = 'off';
          input.placeholder = type.targetLabel;
          input.value = row.target;
          const targetInput = element('div', 'gtc-target-input');
          targetInput.append(input, element('span', 'gtc-unit', unit));
          register(targetCell, 'target', type.targetLabel + (unit ? '（' + unit + '）' : ''), targetInput, input);
          input.addEventListener('input', () => { row.target = input.value; changed(); });
        } else {
          const comparator = comparators.find((item) => item.id === row.comparator);
          comparatorCell.append(comparator ? document.createTextNode(comparator.label + ' ') : element('span', 'gtc-muted', '—'));
          if (comparator) comparatorCell.append(element('span', 'gtc-muted', comparator.symbol));
          targetCell.append(element('span', 'gtc-target-value', row.target || '—'));
          if (row.target && unit) targetCell.append(document.createTextNode(' '), element('span', 'gtc-unit', unit));
        }
        tr.append(comparatorCell, targetCell);
      } else {
        tr.append(element('td', 'gtc-muted', '—'), element('td', 'gtc-muted', '—'));
      }

      const scopeCell = element('td');
      if (type && type.fixedSource) {
        scopeCell.append(element('span', 'gtc-fixed-source', type.fixedSource.name + ' · ID ' + type.fixedSource.id));
      } else if (type && type.gameScope) {
        const scopeMode = catalog.scopeModes.find((item) => item.id === row.scopeMode);
        const values = context.scopeOptions && context.scopeOptions[row.scopeMode] || [];
        if (editing) {
          const select = element('select', 'cl-select');
          catalog.scopeModes.forEach((item) => select.append(option(item.id, item.id ? '按' + item.label : '不限游戏')));
          select.value = scopeMode ? scopeMode.id : '';
          register(scopeCell, 'scopeMode', '游戏范围', select);
          select.addEventListener('change', () => {
            row.scopeMode = select.value;
            row.scopeValues = [];
            renderRows();
            focusField(views[index].fields.scopeMode);
            updateSaveMessage();
          });
          if (scopeMode && scopeMode.id === 'gameIds') {
            const details = element('details');
            const summary = element('summary', 'gtc-pick-summary');
            const list = element('div', 'gtc-game-options');
            const updateSummary = () => {
              const total = row.scopeValues.length;
              summary.textContent = total ? '已选 ' + total + ' 个游戏' : '选择游戏（可多选）';
            };
            values.forEach((item) => {
              const label = element('label', 'gtc-game-option');
              const checkbox = element('input');
              const id = String(item.id);
              checkbox.type = 'checkbox';
              checkbox.checked = row.scopeValues.includes(id);
              checkbox.addEventListener('change', () => {
                row.scopeValues = row.scopeValues.filter((value) => value !== id);
                if (checkbox.checked) row.scopeValues.push(id);
                updateSummary();
                changed();
              });
              label.append(checkbox, element('span', '', item.name + ' / ' + id));
              list.append(label);
            });
            if (!values.length) list.append(element('p', 'gtc-muted', '当前活动无可选游戏。'));
            details.append(summary, list);
            updateSummary();
            register(scopeCell, 'scopeValues', '选择游戏（可多选）', details, summary);
          } else if (scopeMode && scopeMode.id) {
            const valueSelect = placeholderSelect('请选择' + scopeMode.label);
            values.forEach((item) => valueSelect.append(option(item.id, item.name)));
            if (values.some((item) => String(item.id) === row.scopeValues[0])) valueSelect.value = row.scopeValues[0];
            register(scopeCell, 'scopeValues', scopeMode.label, valueSelect);
            valueSelect.addEventListener('change', () => {
              row.scopeValues = valueSelect.value ? [valueSelect.value] : [];
              changed();
            });
          }
        } else if (scopeMode && scopeMode.id) {
          const labels = row.scopeValues.map((value) => values.find((item) => String(item.id) === value)?.name || value);
          scopeCell.textContent = scopeMode.label + '：' + (labels.join('、') || '—');
        } else {
          scopeCell.textContent = '不限游戏';
        }
      } else {
        scopeCell.className = 'gtc-muted';
        scopeCell.textContent = '—';
      }
      tr.append(scopeCell);

      const preview = element('span', 'gtc-preview-text');
      const previewCell = element('td', 'gtc-preview');
      previewCell.append(preview);
      tr.append(previewCell);
      if (editing) {
        const remove = element('button', 'cl-link gtc-remove', '移除');
        remove.type = 'button';
        remove.setAttribute('aria-label', '移除第 ' + (index + 1) + ' 条要求');
        remove.addEventListener('click', () => {
          draft.splice(index, 1);
          renderRows();
          const next = views[Math.min(index, views.length - 1)];
          if (next) focusField(next.fields.typeCode);
          else add.focus();
          updateSaveMessage();
        });
        const cell = element('td');
        cell.append(remove);
        tr.append(cell);
      }
      const view = { tr, row, type, fields, preview };
      paintRow(view);
      return view;
    }

    function paintRow(view) {
      const issue = attempted ? catalog.validate(view.row, context) : null;
      const message = catalog.preview(view.row, context);
      view.preview.textContent = message || (draft ? (view.type ? '补齐有效条件后预览' : '选择任务类型后预览') : '暂不可生成');
      view.preview.classList.toggle('is-empty', !message);
      Object.entries(view.fields).forEach(([name, field]) => {
        const invalid = issue && name === issue.field;
        field.error.hidden = !invalid;
        field.error.textContent = invalid ? issue.message : '';
        if (invalid) {
          field.node.setAttribute('aria-invalid', 'true');
          field.node.setAttribute('aria-describedby', field.error.id);
        } else {
          field.node.removeAttribute('aria-invalid');
          field.node.removeAttribute('aria-describedby');
        }
      });
    }

    function renderRows() {
      const editing = draft !== null;
      const current = editing ? draft : committed;
      views = current.map((row, index) => renderRow(row, index, editing));
      count.textContent = '共 ' + views.length + ' 条要求';
      if (views.length) {
        rowsBody.replaceChildren(...views.map((view) => view.tr));
      } else {
        const row = element('tr');
        const cell = element('td', 'gtc-empty');
        cell.colSpan = editing ? 7 : 6;
        cell.append(element('strong', '', '暂无任务要求'), element('p', '', editing ? '点击「新增要求」，为当前活动设置达标条件。' : '当前活动未设置任务要求。'));
        row.append(cell);
        rowsBody.replaceChildren(row);
      }
    }

    function firstIssue() {
      for (let index = 0; index < draft.length; index++) {
        const issue = catalog.validate(draft[index], context);
        if (issue) return { index, field: issue.field };
      }
      return null;
    }

    function updateSaveMessage() {
      const invalid = attempted && firstIssue();
      setSaveMessage(invalid ? '请完善第 ' + (invalid.index + 1) + ' 条要求中标记的字段。' : saveHint, invalid);
      return invalid;
    }

    edit.addEventListener('click', () => {
      if (!context || draft) return;
      draft = committed.map(catalog.normalize);
      attempted = false;
      setNotice('');
      setSaveMessage(saveHint);
      refreshChrome();
      renderRows();
      if (views.length) focusField(views[0].fields.typeCode);
      else add.focus();
    });

    add.addEventListener('click', () => {
      if (!draft || saving) return;
      let id;
      do { id = 'r-' + Date.now().toString(36) + '-' + editorId + '-' + (++nextRow); }
      while (draft.some((row) => row.id === id));
      draft.push(blankRow(id));
      renderRows();
      focusField(views[views.length - 1].fields.typeCode, true);
      updateSaveMessage();
    });

    cancel.addEventListener('click', () => {
      if (saving) return;
      draft = null;
      attempted = false;
      refreshChrome();
      renderRows();
      edit.focus({ preventScroll: true });
    });

    save.addEventListener('click', async () => {
      if (!draft || saving) return;
      attempted = true;
      views.forEach(paintRow);
      const invalid = updateSaveMessage();
      if (invalid) {
        focusField(views[invalid.index].fields[invalid.field], true);
        return;
      }

      const rows = draft.map(catalog.normalize);
      saving = true;
      setSaveMessage('正在保存任务要求…');
      refreshChrome();
      try {
        await options.save(context, rows);
      } catch (error) {
        saving = false;
        refreshChrome();
        setSaveMessage('保存失败，已保留编辑内容，请重试。', true);
        save.focus({ preventScroll: true });
        return;
      }

      saving = false;
      committed = rows;
      draft = null;
      attempted = false;
      refreshChrome();
      renderRows();
      setNotice('任务要求已保存。');
      edit.focus({ preventScroll: true });
    });

    // The host owns scope, the saved rows and persistence. This component keeps its own draft.
    return {
      show(activityContext, savedRows) {
        if (!activityContext || draft) return false;
        context = activityContext;
        committed = savedRows.map(catalog.normalize);
        setNotice('');
        refreshChrome();
        renderRows();
        return true;
      }
    };
  }

  global.GeneralTaskEditor = { mount };
})(window);
