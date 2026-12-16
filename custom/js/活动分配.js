(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const root = $('assignment');
  if (!root || !$('matrix') || !$('assignmentDialog')) return;
  const model = window.ActivityAssignments;
  const {sites, types, assignable} = model;
  const dialog = $('assignmentDialog');
  const editor = $('editor');
  const e = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  const typeOf = code => types.find(type => type.code === code);
  const siteOf = id => sites.find(site => site.id === id);
  const option = (id, label, selected) => '<option value="'+e(id)+'"'+(selected?' selected':'')+'>'+e(label)+'</option>';
  const checked = yes => yes ? ' checked' : '';
  const link = (action, text, id = '') => '<button type="button" class="cl-link" data-action="'+action+'" data-id="'+id+'">'+text+'</button>';
  const siteOptions = id => sites.map(site => option(site.id, site.name+' · '+site.id, site.id === id)).join('');
  const typeLabel = type => /^P\d+/.test(type.code) ? type.name+' · '+type.code.split('-')[0] : type.name;
  const kinds = {edit:'编辑分配', review:'批量分配', copy:'复制站点活动', columns:'显示列'};
  const columnKey = 'business.activity-assignment.columns.v1';
  const matrix = $('matrix');
  const allCodes = assignable.map(t => t.code);
  const working = () => draft || state;
  const rows = () => sites.filter(site => (site.name+' '+site.id).toLowerCase().includes(query));
  let state, draft, action, currentId, pending, timer;
  let query = '', filter = '', nameQuery = '', sourceQuery = '';
  let columns = allCodes;
  let visible = [];
  let edits = [];

  function notice(text) {
    clearTimeout(timer);
    $('notice').textContent = text;
    $('notice').hidden = false;
    timer = setTimeout(() => { $('notice').hidden = true; }, 2700);
  }

  function activityGroups() {
    return assignable.filter(t => filter ? t.code === filter : nameQuery || sourceQuery || columns.includes(t.code)).map(type => {
      const items = state.activities[type.code].filter(item =>
        (!sourceQuery || sourceQuery === (item.url ? 'config' : 'list')) &&
        (item.name+' '+item.id).toLowerCase().includes(nameQuery));
      return {type, items};
    }).filter(group => group.items.length);
  }

  // 同一类型下重名的配置需要能在表格、弹窗和保存预览中区分。
  function displayName(type,item) {
    const duplicate = state.activities[type.code].some(other => other.id !== item.id && other.name === item.name);
    return duplicate ? item.name+' · '+item.id : item.name;
  }

  function header(groups) {
    const categories = groups.map(({type,items}) =>
      '<th scope="colgroup" colspan="'+items.length+'" title="'+e(typeLabel(type))+'">'+
        type.name.split('（')[0]+(items.length > 1 && !type.multiple ? '<small>限选一项</small>' : '')+'</th>');
    const names = visible.map(({type,item}, i) => {
      const title = (item.url ? '独立配置' : '优惠活动列表')+' · '+type.name+' · '+item.name+' ('+item.id+')';
      return '<th scope="col" class="'+(item.enabled?'':'aa-disabled')+'">'+
        '<label class="aa-column" title="'+e(title)+'"><span class="aa-name">'+e(displayName(type,item))+'</span>'+
        '<span class="aa-count"><input type="checkbox" data-all="'+i+'" aria-label="为筛选内全部站点分配'+e(item.name)+'">'+
        '<span data-count></span>'+(item.enabled?'':'<small>已关闭</small>')+'</span></label></th>';
    });
    return '<thead><tr><th class="aa-site" rowspan="2" scope="col">站点名称<small>站点编号</small></th>'+
      categories.join('')+'<th rowspan="2" class="aa-ops" scope="col">操作</th></tr><tr>'+names.join('')+'</tr></thead>';
  }

  function siteRow(site) {
    const cells = visible.map(({type,item}, i) => {
      const text = site.name+' · '+type.name+' · '+item.name+(item.enabled?'':'（已关闭）');
      return '<td class="'+(item.enabled?'':'aa-disabled')+'"><label class="aa-cell" title="'+e(text)+'">'+
        '<input type="checkbox" data-column="'+i+'" data-site="'+site.id+'" aria-label="'+e(text)+'"></label></td>';
    });
    return '<tr><th class="aa-site" scope="row">'+site.name+'<small>'+site.id+'</small></th>'+cells.join('')+
      '<td class="aa-ops"><div class="aa-flex">'+link('edit','编辑',site.id)+link('copy','复制',site.id)+'</div></td></tr>';
  }

  function render() {
    const groups = activityGroups();
    visible = groups.flatMap(({type,items}) => items.map(item => ({type,item})));
    const sitesShown = rows();
    const empty = !sitesShown.length || !visible.length;
    $('matrixWrap').hidden = empty;
    $('empty').hidden = !empty;
    $('emptyText').textContent = !sitesShown.length ? '未找到匹配的站点' : '暂无匹配的活动配置';
    const all = Object.values(state.activities).flat();
    const independent = all.filter(item => item.url).length;
    const narrowed = visible.length < all.length;
    $('total').textContent = sitesShown.length+' 个站点 · 共 '+all.length+' 个活动（列表 '+(all.length-independent)+
      '，独立配置 '+independent+'）'+(narrowed ? ' · 当前显示 '+visible.length+' 个' : '');
    $('showAll').hidden = !narrowed;
    $('selection').textContent = draft ? '表头勾选仅影响当前筛选的站点' : '列头数字为已分配站点数 / 当前站点数';
    $('beginEdit').hidden = !!draft;
    $('beginEdit').disabled = empty;
    $('saveBar').hidden = !draft;
    root.classList.toggle('is-editing', !!draft);
    matrix.innerHTML = empty ? '' : header(groups)+'<tbody>'+sitesShown.map(siteRow).join('')+'</tbody>';
    syncMatrix();
  }

  function syncMatrix() {
    const count = visible.map(() => 0);
    const total = rows().length;
    matrix.querySelectorAll('[data-column]').forEach(box => {
      const {column,site} = box.dataset;
      const {type,item} = visible[column];
      const on = working().bySite[site][type.code].includes(item.id);
      const changed = on !== state.bySite[site][type.code].includes(item.id);
      box.checked = on;
      box.disabled = !draft;
      box.closest('td').classList.toggle('aa-changed',changed);
      if (on) count[column]++;
    });
    matrix.querySelectorAll('[data-all]').forEach(box => {
      const n = count[box.dataset.all];
      box.disabled = !draft;
      box.checked = n === total;
      box.indeterminate = n > 0 && n < total;
      box.nextElementSibling.textContent = n+' / '+total;
    });
    if (draft) {
      edits = sites.flatMap(site => {
        const operations = {};
        for (const code of allCodes) {
          const ids = draft.bySite[site.id][code];
          if (ids !== state.bySite[site.id][code]) operations[code] = {mode:'replace', ids};
        }
        return model.changes(state,[site.id],operations);
      });
      $('saveDraft').disabled = !edits.length;
      $('draftInfo').textContent = edits.length ? summary(edits) : '勾选分配，取消勾选解除分配';
    }
  }

  function summary(list) {
    const replaced = list.filter(change => !typeOf(change.code).multiple && change.before.length && change.after.length);
    return '共 '+new Set(list.map(change => change.siteId)).size+' 个站点，'+list.length+' 项变更'+
      (replaced.length ? '，含 '+replaced.length+' 项替换' : '');
  }

  // 单选按整个编码替换，筛选隐藏的互斥活动也会在预览中列出。
  function toggle(box) {
    const {site, column, all} = box.dataset;
    const {type,item} = visible[column ?? all];
    const targets = site ? [site] : rows().map(row => row.id);
    const mode = box.checked ? (type.multiple?'append':'replace') : 'remove';
    const list = model.changes(draft, targets, {[type.code]:{mode,ids:[item.id]}});
    applyDraft(list);
  }

  function applyDraft(list) {
    for (const {siteId, code, ids} of list) draft.bySite[siteId][code] = ids;
    syncMatrix();
  }

  function begin() {
    const bySite = {};
    for (const site of sites) bySite[site.id] = {...state.bySite[site.id]};
    draft = {...state, bySite};
    render();
  }

  function end() {
    draft = null;
    edits = [];
    refresh();
  }

  function diffTable(edits) {
    const names = list => list.length ? list.map(e).join('、') : '<span class="aa-muted">未分配</span>';
    return '<table class="cl-table aa-diff"><thead><tr><th>站点</th><th>活动类型</th><th>分配前</th><th>分配后</th></tr></thead><tbody>'+
      edits.map(row => '<tr><td>'+siteOf(row.siteId).name+'</td><td>'+typeOf(row.code).name+'</td><td>'+names(row.before)+'</td><td>'+names(row.after)+'</td></tr>').join('')+'</tbody></table>';
  }

  function targetFields() {
    return '<div class="aa-field"><b>目标站点</b><div class="aa-options">'+sites.map(site =>
      '<label><input type="checkbox" name="target" value="'+site.id+'">'+site.name+'</label>'
    ).join('')+link('allTargets','全选')+'</div></div>';
  }

  function assignmentFields() {
    const fields = assignable.map(type => {
      const items = state.activities[type.code];
      if (!items.length) return '';
      const ids = working().bySite[currentId][type.code];
      const choices = items.map(item =>
        '<label data-name="'+e((item.name+' '+item.id).toLowerCase())+'" title="'+e(item.id)+'">'+
        '<input type="checkbox" name="activity" value="'+e(item.id)+'"'+checked(ids.includes(item.id))+'>'+
        '<span>'+e(displayName(type,item))+(item.enabled?'':' <small>已关闭</small>')+'</span></label>');
      return '<div class="aa-field" data-code="'+type.code+'"><b>'+type.name+
        '<small>'+(type.multiple?'可多选':'最多选一项')+'</small></b><div class="aa-options">'+choices.join('')+'</div></div>';
    });
    return '<div class="aa-search"><input class="cl-input" id="findActivity" type="search" placeholder="搜索活动类型、名称或编号" aria-label="搜索活动">'+
      '<label><input type="checkbox" id="onlyAssigned">只看已分配</label><span id="siteCount" class="aa-muted"></span></div>'+
      '<div class="aa-replacement" role="status" id="replacement" hidden></div>'+fields.join('')+
      '<div class="aa-empty" id="noResults" hidden>没有匹配的活动</div>';
  }

  function filterChoices() {
    const keyword = $('findActivity').value.trim().toLowerCase();
    const assignedOnly = $('onlyAssigned').checked;
    let displayed = 0;
    editor.querySelectorAll('[data-code]').forEach(field => {
      const matches = typeLabel(typeOf(field.dataset.code)).toLowerCase().includes(keyword);
      let any = false;
      field.querySelectorAll('[data-name]').forEach(label => {
        label.hidden = (!matches && !label.dataset.name.includes(keyword)) || (assignedOnly && !label.querySelector('input').checked);
        if (!label.hidden) any = true;
      });
      field.hidden = !any;
      if (any) displayed++;
    });
    $('noResults').hidden = displayed > 0;
    $('siteCount').textContent = '已分配 '+values('activity').length+' 个活动';
  }

  function changeChoice(box) {
    const field = box.closest('[data-code]');
    const type = typeOf(field.dataset.code);
    $('replacement').hidden = true;
    if (box.checked && !type.multiple) {
      field.querySelectorAll('input:checked').forEach(other => {
        if (other === box) return;
        other.checked = false;
        const previous = state.activities[type.code].find(item => item.id === other.value);
        $('replacement').textContent = '已取消「'+displayName(type,previous)+'」的勾选。'+type.name+'最多选一项。';
        $('replacement').hidden = false;
      });
    }
    filterChoices();
  }

  function radio(name,value,text,active) {
    return '<label><input type="radio" name="'+name+'" value="'+value+'"'+checked(active)+'>'+text+'</label>';
  }
  function typeBoxes(items, chosen) {
    return '<div class="aa-type-grid">'+items.map(t => '<label><input name="types" type="checkbox" value="'+t.code+'"'+
      checked(chosen.includes(t.code))+'>'+t.name+'</label>').join('')+'</div>';
  }
  function copyFields() {
    const source = currentId || '';
    return '<label class="aa-field"><b>来源站点</b><select id="source" class="cl-select">'+option('','请选择站点')+siteOptions(source)+'</select></label>'+
      targetFields()+'<div class="aa-field"><b>复制范围</b><div class="aa-options">'+radio('scope','all','全部活动',true)+
      radio('scope','some','指定活动类型')+'</div></div><div id="someTypes" hidden>'+typeBoxes(availableTypes(),[])+'</div>'+
      '<div class="aa-field"><b>处理方式</b><div class="aa-options">'+radio('mode','fill','仅补充缺少的活动',true)+radio('mode','replace','与来源站点一致')+'</div></div>'+
      '<p class="aa-note" id="copyNote"></p>';
  }
  function syncCopy() {
    const source = $('source').value;
    editor.querySelectorAll('[name="target"]').forEach(box => {
      box.disabled = box.value === source;
      if (box.disabled) box.checked = false;
    });
    $('someTypes').hidden = editor.querySelector('[name="scope"]:checked').value !== 'some';
    $('copyNote').textContent = editor.querySelector('[name="mode"]:checked').value === 'fill' ?
      '单选保留目标站原配置，多选追加缺少的活动。仅复制分配关系。' :
      '所选范围内，来源站未分配的活动也会从目标站移除。仅复制分配关系。';
  }
  function syncTargetLabel() {
    const toggle = editor.querySelector('[data-action="allTargets"]');
    if (toggle) toggle.textContent = editor.querySelector('[name="target"]:enabled:not(:checked)') ? '全选' : '取消全选';
  }
  function showError(message) {
    $('dialogError').textContent = message;
    $('dialogError').hidden = !message;
  }

  function availableTypes() {
    return assignable.filter(type => state.activities[type.code].length);
  }

  const values = (name, container = editor) => Array.from(container.querySelectorAll('[name="'+name+'"]:checked:not(:disabled)'), box => box.value);

  function stage(preview) {
    const inDraft = draft && action !== 'review';
    editor.hidden = preview;
    $('preview').hidden = !preview;
    dialog.querySelector('[data-action="back"]').hidden = !preview || action === 'review';
    $('confirm').textContent = preview ? (inDraft ? '应用到表格' : '确认保存') : action === 'columns' ? '确定' : '预览变更';
    $('dialogTitle').textContent = preview ? '确认分配变更' : action === 'edit' ?
      '编辑活动分配 · '+siteOf(currentId).name+'（'+currentId+'）' : kinds[action];
    showError('');
  }

  function open(kind,id) {
    action = kind;
    currentId = id;
    pending = null;
    stage(false);
    if (kind === 'columns') editor.innerHTML = '<div class="aa-bar">'+link('allTypes','全选')+link('clearTypes','清空')+'</div>'+typeBoxes(availableTypes(),columns);
    if (kind === 'edit') {
      editor.innerHTML = assignmentFields();
      filterChoices();
    }
    if (kind === 'copy') {
      editor.innerHTML = copyFields();
      syncCopy();
      syncTargetLabel();
    }
    if (kind === 'review') previewChanges(edits,'');
    editor.scrollTop = 0;
    dialog.showModal();
  }

  function previewChanges(list,source) {
    if (!list.length) return showError('分配关系没有变化。');
    for (const row of list) {
      const names = ids => state.activities[row.code].filter(item => ids.includes(item.id))
        .map(item => displayName(typeOf(row.code),item));
      row.before = names((action === 'review' ? state : working()).bySite[row.siteId][row.code]);
      row.after = names(row.ids);
    }
    pending = {list,source};
    const note = draft && action !== 'review' ? '应用到表格后，点击底部「保存」才会生效。' : '确认后更新分配关系，已关闭的活动保持关闭。';
    $('preview').innerHTML = '<p class="aa-note">'+summary(list)+'。'+note+'</p>'+diffTable(list);
    stage(true);
    $('preview').scrollTop = 0;
  }

  function prepare() {
    const operations = {};
    if (action === 'copy') {
      const source = $('source').value;
      const targets = values('target');
      if (!source) return showError('请选择来源站点。');
      if (!targets.length) return showError('请选择目标站点。');
      const codes = values('scope')[0] === 'some' ? values('types') : allCodes;
      if (!codes.length) return showError('请勾选要复制的活动类型。');
      for (const code of codes) operations[code] = {mode:values('mode')[0], ids:working().bySite[source][code]};
      return previewChanges(model.changes(working(),targets,operations),source);
    }
    for (const row of editor.querySelectorAll('[data-code]')) {
      operations[row.dataset.code] = {mode:'replace',ids:values('activity',row)};
    }
    previewChanges(model.changes(working(),[currentId],operations),'');
  }

  function confirm() {
    if (action === 'columns') {
      const next = values('types');
      if (!next.length) return showError('请至少选择一列。');
      const hidden = availableTypes().filter(t => !next.includes(t.code));
      const preferences = allCodes.filter(code => !hidden.some(type => type.code === code));
      localStorage.setItem(columnKey,JSON.stringify({hidden:hidden.map(type => type.code)}));
      columns = preferences;
      filter = $('typeQuery').value = '';
      sourceQuery = $('sourceQuery').value = '';
      nameQuery = $('nameQuery').value = '';
      render();
    } else {
      if (!pending) return prepare();
      if (draft && action !== 'review') {
        applyDraft(pending.list);
        notice('已应用到表格，请保存分配变更');
      } else {
        state = model.save(localStorage, state, pending.list, kinds[action], pending.source);
        draft = null;
        edits = [];
        notice('已保存 '+pending.list.length+' 项分配变更');
      }
    }
    dialog.close();
  }

  function refresh() {
    if (dialog.open || draft) return;
    try {
      state = model.snapshot(localStorage);
      const stored = JSON.parse(localStorage.getItem(columnKey) || 'null');
      // 兼容旧版只保存可见列的偏好，新接入的类型默认展示。
      if (Array.isArray(stored)) {
        columns = allCodes.filter(code => stored.includes(code) || typeOf(code).url || !/^P\d+/.test(code));
      } else {
        columns = allCodes.filter(code => !stored?.hidden?.includes(code));
      }
      if (!availableTypes().some(t => columns.includes(t.code))) columns = allCodes;
      $('typeQuery').innerHTML = option('','全部类型')+availableTypes().map(type => option(type.code,typeLabel(type))).join('');
      $('typeQuery').value = filter;
      if (!$('typeQuery').value) filter = '';
      render();
      $('loadError').hidden = true;
    } catch (err) {
      $('loadError').textContent = '读取活动或分配记录失败，请检查本地数据后刷新页面。';
      $('loadError').hidden = false;
    }
  }

  function search(reset) {
    if (!$('loadError').hidden) return;
    query = reset ? '' : $('siteQuery').value.trim().toLowerCase();
    filter = reset ? '' : $('typeQuery').value;
    sourceQuery = reset ? '' : $('sourceQuery').value;
    nameQuery = reset ? '' : $('nameQuery').value.trim().toLowerCase();
    render();
    $('matrixWrap').scrollLeft = 0;
  }

  function start() {
    $('siteOptions').innerHTML = sites.map(site => option(site.id,site.name)).join('');
    $('independent').innerHTML = '独立配置'+types.filter(t => t.url).map(t =>
      '<a class="cl-link" href="'+t.url+'" target="_blank" rel="noopener">'+t.name+' ↗</a>').join('');
    refresh();
    $('filters').addEventListener('submit', event => {
      event.preventDefault();
      search(false);
    });
    $('filters').addEventListener('reset', () => search(true));
    root.addEventListener('change', event => {
      const input = event.target;
      if (draft && matrix.contains(input)) toggle(input);
      if (!editor.contains(input)) return;
      showError('');
      if (action === 'copy') {
        syncCopy();
        syncTargetLabel();
      }
      if (input.name === 'activity') changeChoice(input);
      if (input.id === 'onlyAssigned') filterChoices();
    });
    editor.addEventListener('input', event => {
      if (event.target.id === 'findActivity') filterChoices();
    });
    root.addEventListener('click', event => {
      const button = event.target.closest('[data-action]');
      if (!button) return;
      const {action:cmd, id} = button.dataset;
      if (cmd === 'close') return dialog.close();
      if (!$('loadError').hidden) return;
      if (cmd === 'begin') return begin();
      if (cmd === 'cancel') return end();
      if (cmd === 'reset') return $('filters').reset();
      if (cmd === 'showAll') {
        filter = $('typeQuery').value = '';
        nameQuery = $('nameQuery').value = '';
        sourceQuery = $('sourceQuery').value = '';
        columns = allCodes;
        try { localStorage.removeItem(columnKey); }
        catch (err) { notice('已显示全部活动，本次设置未能保存'); }
        render();
        $('matrixWrap').scrollLeft = 0;
        return;
      }
      if (cmd === 'confirm') {
        try { confirm(); }
        catch (err) {
          const conflict = err.message.startsWith('活动或分配');
          showError(conflict ? '活动或分配已在其他页面变更。请取消本次编辑，重新核对后再保存。' : '保存失败，请检查本地存储后重试。当前选择已保留。');
        }
      } else if (cmd === 'back') {
        pending = null;
        stage(false);
      } else if (cmd === 'allTypes' || cmd === 'clearTypes') {
        editor.querySelectorAll('[name="types"]').forEach(box => { box.checked = cmd === 'allTypes'; });
      } else if (cmd === 'allTargets') {
        const targets = Array.from(editor.querySelectorAll('[name="target"]:enabled'));
        const select = !targets.every(box => box.checked);
        targets.forEach(box => { box.checked = select; });
        syncTargetLabel();
      } else open(cmd,id);
    });
    dialog.addEventListener('close',refresh);
    window.addEventListener('storage',refresh);
    window.addEventListener('beforeunload',event => {
      if (edits.length) {
        event.preventDefault();
        event.returnValue = '';
      }
    });
    window.addEventListener('pageshow',event => { if (event.persisted) refresh(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
