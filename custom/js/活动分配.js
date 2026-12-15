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
  const typeLabel = type => type.name+' · '+type.code.split('-')[0];
  const kinds = {batch:'批量分配', edit:'编辑分配', copy:'复制站点活动', columns:'显示列'};
  const columnKey = 'business.activity-assignment.columns.v1';
  const selected = new Set();
  const expanded = new Set();
  let state, action, currentId, pending, timer;
  let query = '', filter = '';
  let columns = types.map(t => t.code);
  const order = ['P01','P02-1','P04','P05','P07','P12','P13','P14','P15'];
  const orderedTypes = order.map(typeOf).concat(types.filter(t => !order.includes(t.code)));

  function notice(text) {
    clearTimeout(timer);
    $('notice').textContent = text;
    $('notice').hidden = false;
    timer = setTimeout(() => { $('notice').hidden = true; }, 2700);
  }
  function entries(id, code) {
    return state.activities[code].filter(item => state.bySite[id][code].includes(item.id));
  }
  function configLink(type) {
    return '<a class="cl-link" href="'+type.url+'" target="_blank" rel="noopener">独立配置 ↗</a>';
  }
  function label(item) {
    return item.enabled ? e(item.name) : '<span class="aa-off">'+e(item.name)+' · 已关闭</span>';
  }
  function cell(site, type) {
    if (type.url) return configLink(type);
    const list = entries(site.id, type.code);
    if (!list.length) return '<span class="aa-dash">—</span>';
    const off = list.filter(item => !item.enabled).length;
    const content = list.length === 1 ? label(list[0]) : list.length+' 个活动'+(off?' <span class="aa-off">('+off+' 已关闭)</span>':'');
    const title = list.map(item => item.name + (item.enabled ? '' : '（已关闭）')).join('、');
    return '<button class="aa-cell" title="'+e(title)+'" data-action="detail" data-id="'+site.id+'">'+content+'</button>';
  }
  function detail(site, visible) {
    const rows = visible.filter(t => !t.url && state.bySite[site.id][t.code].length).map(t =>
      '<div><b>'+t.name+'</b><span>'+entries(site.id, t.code).map(label).join('、')+'</span></div>');
    return '<tr class="aa-detail"><td colspan="'+(visible.length+3)+'"><div class="aa-grid">'+
      (rows.join('') || '当前范围内暂无已分配活动')+'</div></td></tr>';
  }
  function selection() {
    const boxes = Array.from($('matrix').querySelectorAll('[data-select]'));
    $('allSites').checked = !!boxes.length && boxes.every(box => box.checked);
    $('allSites').indeterminate = !$('allSites').checked && boxes.some(box => box.checked);
    $('selection').textContent = selected.size ? '已选 '+selected.size+' 个站点' : '';
  }
  function render() {
    const visible = orderedTypes.filter(t => filter ? t.code === filter : columns.includes(t.code));
    const rows = sites.filter(site => (site.name+' '+site.id).toLowerCase().includes(query));
    $('matrix').innerHTML = '<thead><tr><th class="cl-check-col"><input type="checkbox" id="allSites" aria-label="全选当前站点"></th>'+
      '<th class="aa-site">站点名称</th>'+visible.map(t => '<th title="'+typeLabel(t)+'">'+t.name+'</th>').join('')+
      '<th class="aa-ops">操作</th></tr></thead><tbody>'+rows.map(site => {
        const id = site.id;
        return '<tr><td class="cl-check-col"><input type="checkbox" data-select="'+id+'" aria-label="选择'+site.name+'"'+checked(selected.has(id))+'></td>'+
          '<td class="aa-site">'+site.name+'<small>'+id+'</small></td>'+visible.map(t => '<td>'+cell(site,t)+'</td>').join('')+
          '<td class="aa-ops"><div class="aa-flex">'+link('edit','编辑',id)+link('copy','复制',id)+link('expand',expanded.has(id)?'收起':'展开',id)+'</div></td></tr>'+
          (expanded.has(id) ? detail(site, visible) : '');
      }).join('')+'</tbody>';
    if (!rows.length) $('matrix').tBodies[0].innerHTML = '<tr><td class="aa-empty" colspan="'+(visible.length+3)+'"><div>未找到匹配的站点</div></td></tr>';
    $('total').textContent = '共 '+rows.length+' 个站点';
    selection();
  }

  function diffTable(edits) {
    const names = list => list.length ? list.map(e).join('、') : '<span class="aa-muted">未分配</span>';
    return '<table class="cl-table aa-diff"><thead><tr><th>站点</th><th>活动类型</th><th>分配前</th><th>分配后</th></tr></thead><tbody>'+
      edits.map(row => '<tr><td>'+siteOf(row.siteId).name+'</td><td>'+typeOf(row.code).name+'</td><td>'+names(row.before)+'</td><td>'+names(row.after)+'</td></tr>').join('')+'</tbody></table>';
  }
  function renderLog() {
    const site = $('logSite').value;
    const kind = $('logKind').value;
    const rows = state.log.map((entry, index) => {
      if (kind && entry.kind !== kind) return '';
      const edits = entry.edits.filter(row => !site || site === row.siteId);
      if (!edits.length) return '';
      const targets = [...new Set(edits.map(row => siteOf(row.siteId).name))];
      return '<tr><td>'+new Date(entry.time).toLocaleString('zh-CN',{hour12:false})+'</td><td>'+e(entry.kind)+'</td><td>'+
        (entry.source ? siteOf(entry.source).name : '—')+'</td><td>'+targets.join('、')+'</td><td>'+edits.length+'</td><td>'+
        link('history','查看明细',index)+'</td></tr>';
    }).join('');
    $('logTable').innerHTML = '<table class="cl-table"><thead><tr><th>操作时间</th><th>操作内容</th><th>来源站点</th><th>目标站点</th><th>变更项</th><th>操作</th></tr></thead><tbody>'+
      (rows || '<tr><td colspan="6" class="aa-empty">暂无操作记录</td></tr>')+'</tbody></table>';
  }

  function targetFields(source) {
    return '<div class="aa-field"><b>目标站点</b><div class="aa-options">'+sites.map(site =>
      '<label><input type="checkbox" name="target" value="'+site.id+'"'+checked(selected.has(site.id) && site.id !== source)+'>'+site.name+'</label>'
    ).join('')+link('allTargets','全选')+'</div></div>';
  }
  function choices(list, ids) {
    return '<div class="aa-options">'+list.map(item => '<label><input type="checkbox" name="activity" value="'+e(item.id)+'"'+
      checked(ids.includes(item.id))+'>'+label(item)+'</label>').join('')+'</div>';
  }
  function assignmentFields(batch) {
    const rows = types.map(type => {
      const code = type.code;
      const title = '<span>'+type.name+'<small>'+code.split('-')[0]+'</small></span>';
      if (type.url) return batch ? '' : '<div class="aa-field" data-search="'+typeLabel(type)+'">'+title+configLink(type)+'</div>';
      const list = state.activities[code];
      const ids = batch ? [] : state.bySite[currentId][code];
      const head = batch ? '<label><input type="checkbox" name="include"'+(!list.length?' disabled':'')+'>'+title+'</label>' : title;
      const keyword = typeLabel(type)+' '+list.map(item => item.name).join(' ');
      let control = '<span class="aa-muted">暂无可分配活动</span>';
      if (list.length && type.multiple) {
        const mode = batch ? '<select class="cl-select aa-mode" aria-label="'+type.name+'分配方式" name="mode"><option value="append">追加</option><option value="replace">替换</option><option value="remove">移除</option><option value="clear">全部移除</option></select>' : '';
        control = mode+choices(list,ids);
      } else if (list.length) {
        control = '<select class="cl-select" name="single" aria-label="'+type.name+'">'+
          (batch ? option('','请选择活动')+option('clear','解除分配') : option('','未分配'))+
          list.map((item,index) => option(index+1,item.name+(item.enabled?'':'（已关闭）'),ids.includes(item.id))).join('')+'</select>';
      }
      return '<div class="aa-field" data-code="'+code+'" data-search="'+e(keyword)+'">'+head+'<fieldset'+(batch?' disabled':'')+'>'+control+'</fieldset></div>';
    });
    return (batch ? targetFields() : '<div class="aa-field"><b>站点名称</b><strong>'+siteOf(currentId).name+' · '+currentId+'</strong></div>')+
      '<div class="aa-search"><input class="cl-input" id="findActivity" type="search" placeholder="搜索活动类型、编码或名称" aria-label="搜索活动">'+
      '<span class="aa-muted">'+(batch?'仅修改勾选的活动类型':'单选可清空，多选可取消勾选')+'</span></div>'+
      rows.join('')+'<div class="aa-empty" id="noResults" hidden>没有匹配的活动</div>';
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
      targetFields(source)+'<div class="aa-field"><b>复制范围</b><div class="aa-options">'+radio('scope','all','全部活动',true)+
      radio('scope','some','指定活动类型')+'</div></div><div id="someTypes" hidden>'+typeBoxes(assignable,[])+'</div>'+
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
      '单选保留目标站原配置，多选追加缺少的活动。独立配置页不参与复制。' :
      '所选范围内，来源站未分配的活动也会从目标站移除。独立配置页不参与复制。';
  }
  function syncTargetLabel() {
    const toggle = editor.querySelector('[data-action="allTargets"]');
    if (toggle) toggle.textContent = editor.querySelector('[name="target"]:enabled:not(:checked)') ? '全选' : '取消全选';
  }
  function showError(message) {
    $('dialogError').textContent = message;
    $('dialogError').hidden = !message;
  }
  function stage(preview) {
    editor.hidden = preview;
    $('preview').hidden = !preview;
    dialog.querySelector('[data-action="back"]').hidden = !preview;
    $('confirm').textContent = preview ? '确认保存' : action === 'columns' ? '确定' : '预览变更';
    $('confirm').hidden = action === 'history';
    dialog.querySelector('footer [data-action="close"]').textContent = action === 'history' ? '关闭' : '取消';
    $('dialogTitle').textContent = preview ? '确认分配变更' : kinds[action] || '操作明细';
    showError('');
  }
  function open(kind,id) {
    action = kind;
    currentId = id;
    pending = null;
    stage(false);
    if (kind === 'history') editor.innerHTML = diffTable(state.log[id].edits);
    if (kind === 'columns') editor.innerHTML = '<div class="aa-bar">'+link('allTypes','全选')+link('clearTypes','清空')+'</div>'+typeBoxes(orderedTypes,columns);
    if (kind === 'edit' || kind === 'batch') editor.innerHTML = assignmentFields(kind === 'batch');
    if (kind === 'copy') {
      editor.innerHTML = copyFields();
      syncCopy();
    }
    syncTargetLabel();
    editor.scrollTop = 0;
    dialog.showModal();
  }

  const values = (name, container = editor) => Array.from(container.querySelectorAll('[name="'+name+'"]:checked:not(:disabled)'), box => box.value);

  function prepare() {
    const targets = action === 'edit' ? [currentId] : values('target');
    const operations = {};
    let source = '';
    if (action === 'copy') {
      source = $('source').value;
      if (!source) return showError('请选择来源站点。');
      const codes = values('scope')[0] === 'some' ? values('types') : assignable.map(t => t.code);
      for (const code of codes) operations[code] = {mode:values('mode')[0], ids:state.bySite[source][code]};
    } else {
      for (const row of editor.querySelectorAll('[data-code]')) {
        const code = row.dataset.code;
        const list = state.activities[code];
        if (!list.length || row.querySelector('fieldset').disabled) continue;
        const select = row.querySelector('[name="single"]');
        const mode = row.querySelector('[name="mode"]')?.value || 'replace';
        let ids = [];
        if (select) {
          if (action === 'batch' && !select.value) return showError('请选择「'+typeOf(code).name+'」的活动或解除分配。');
          if (Number(select.value) > 0) ids = [list[Number(select.value)-1].id];
        } else if (mode !== 'clear') {
          ids = values('activity',row);
          if (action === 'batch' && !ids.length) return showError('请勾选「'+typeOf(code).name+'」的活动。');
        }
        operations[code] = {mode, ids};
      }
    }
    if (!targets.length) return showError('请选择目标站点。');
    if (!Object.keys(operations).length) return showError('请勾选要处理的活动类型。');
    const edits = model.changes(state, targets, operations);
    if (!edits.length) return showError('分配关系没有变化。');
    pending = {edits, source};
    $('preview').innerHTML = '<p class="aa-note">本次修改涉及 '+new Set(edits.map(row => row.siteId)).size+
      ' 个站点，共 '+edits.length+' 项变更。已关闭活动仅保留分配关系。</p>'+diffTable(edits);
    stage(true);
    $('preview').scrollTop = 0;
  }
  function confirm() {
    if (action === 'columns') {
      const next = values('types');
      if (!next.length) return showError('请至少选择一列。');
      localStorage.setItem(columnKey,JSON.stringify(next));
      columns = next;
      filter = $('typeQuery').value = '';
    } else {
      if (!pending) return prepare();
      state = model.save(localStorage, state, pending.edits, kinds[action], pending.source);
      selected.clear();
      notice('已保存 '+pending.edits.length+' 项分配变更');
    }
    dialog.close();
    render();
    renderLog();
  }
  function refresh() {
    if (dialog.open) return;
    try {
      state = model.snapshot(localStorage);
      const stored = JSON.parse(localStorage.getItem(columnKey) || 'null');
      const visible = types.filter(t => Array.isArray(stored) && stored.includes(t.code));
      if (visible.length) columns = visible.map(t => t.code);
      render();
      renderLog();
      $('loadError').hidden = true;
    } catch (err) {
      $('loadError').textContent = '读取活动或分配记录失败，请检查本地数据后刷新页面。';
      $('loadError').hidden = false;
    }
  }
  function start() {
    $('siteOptions').innerHTML = sites.map(site => option(site.id,site.name)).join('');
    $('typeQuery').innerHTML += types.map(type => option(type.code,typeLabel(type))).join('');
    $('logSite').innerHTML += siteOptions();
    refresh();
    $('filters').addEventListener('submit', event => {
      event.preventDefault();
      if ($('loadError').hidden) {
        query = $('siteQuery').value.trim().toLowerCase();
        filter = $('typeQuery').value;
        selected.clear();
        render();
        $('matrixWrap').scrollLeft = 0;
      }
    });
    $('filters').addEventListener('reset', () => {
      if (!$('loadError').hidden) return;
      query = filter = '';
      selected.clear();
      expanded.clear();
      render();
      $('matrixWrap').scrollLeft = 0;
    });
    root.addEventListener('change', event => {
      const input = event.target;
      if (input.id === 'logSite' || input.id === 'logKind') { if (state) renderLog(); }
      if (input.id === 'allSites' || input.dataset.select) {
        $('matrix').querySelectorAll('[data-select]').forEach(box => {
          if (input.id === 'allSites') box.checked = input.checked;
          if (box.checked) selected.add(box.dataset.select);
          else selected.delete(box.dataset.select);
        });
        selection();
      }
      if (!editor.contains(input)) return;
      showError('');
      if (action === 'copy') syncCopy();
      syncTargetLabel();
      if (input.name === 'include') input.closest('[data-code]').querySelector('fieldset').disabled = !input.checked;
      if (input.name === 'mode' && action === 'batch') input.nextElementSibling.hidden = input.value === 'clear';
    });
    editor.addEventListener('input', event => {
      if (event.target.id !== 'findActivity') return;
      const keyword = event.target.value.trim().toLowerCase();
      const rows = Array.from(editor.querySelectorAll('[data-search]'));
      rows.forEach(row => { row.hidden = !row.dataset.search.toLowerCase().includes(keyword); });
      $('noResults').hidden = rows.some(row => !row.hidden);
    });
    root.addEventListener('click', event => {
      const button = event.target.closest('[data-action]');
      if (!button) return;
      const {action:cmd, id} = button.dataset;
      if (cmd === 'close') return dialog.close();
      if (!$('loadError').hidden) return;
      if (cmd === 'confirm') {
        try { confirm(); }
        catch (err) { showError(err.message.startsWith('活动或分配') ? err.message : '保存失败，请检查本地存储后重试。当前选择已保留。'); }
      } else if (cmd === 'back') {
        pending = null;
        stage(false);
      } else if (cmd === 'expand' || cmd === 'detail') {
        if (expanded.has(id)) expanded.delete(id);
        else expanded.add(id);
        render();
      } else if (cmd === 'allTypes' || cmd === 'clearTypes') {
        editor.querySelectorAll('[name="types"]').forEach(box => { box.checked = cmd === 'allTypes'; });
      } else if (cmd === 'allTargets') {
        const targets = Array.from(editor.querySelectorAll('[name="target"]:enabled'));
        const select = !targets.every(box => box.checked);
        targets.forEach(box => { box.checked = select; });
        button.textContent = select ? '取消全选' : '全选';
      } else open(cmd,id);
    });
    dialog.addEventListener('close',refresh);
    window.addEventListener('storage',refresh);
    window.addEventListener('pageshow',event => { if (event.persisted) refresh(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
