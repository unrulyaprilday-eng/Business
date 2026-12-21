(function (window, document) {
  'use strict';

  // 奖励到账后的流水范围。与任务限制、活动游戏绑定各自独立。
  var types = {
    slots: '电子', casual: '小游戏', poker: '棋牌', fish: '捕鱼',
    live: '视讯', sports: '体育', lottery: '彩票', blockchain: '区块链'
  };
  var aliases = new Map([
    ['老虎机', 'slots'], ['休闲', 'casual'], ['真人', 'live'], ['真人游戏', 'live'],
    ['chess', 'poker'], ['fishing', 'fish'], ['slot', 'slots'],
    ['电子（老虎机）', 'slots'], ['休闲（小游戏）', 'casual']
  ]);
  var typeIds = Object.keys(types);
  typeIds.forEach(function (id) { aliases.set(types[id], id); });

  // 与子游戏列表共用演示目录和启停口径。
  var catalog = [
    { id: 'slot-yellowbat::tigerboom', name: 'Tiger Boom', type: '电子', supplier: 'GX-INR', vendor: 'GXgame' },
    { id: '60096', name: 'Crash Touchdown', type: '区块链', supplier: 'GB-USD', vendor: 'JL' },
    { id: 'wg_3025', name: 'Black Myth: Wukong', type: '电子', supplier: 'HG-USD', vendor: 'WG' },
    { id: 'wg_3032', name: 'Mahjong Ways 2', type: '电子', supplier: 'HG-USD', vendor: 'WG' },
    { id: 'wg_3031', name: 'Fortune Tiger', type: '电子', supplier: 'HG-USD', vendor: 'WG' },
    { id: 'wg_3029', name: 'Mahjong Ways', type: '电子', supplier: 'HG-USD', vendor: 'WG' },
    { id: 'wg_3028', name: "Dragon's Treasure2", type: '电子', supplier: 'HG-USD', vendor: 'WG' }
  ];
  var byId = new Map(catalog.map(function (game) { return [game.id, game]; }));
  var editors = new Map();
  var fields = { added: '附加打码游戏', excluded: '排除打码游戏' };
  var activePicker = null;

  function availableGames() {
    var saved;
    try { saved = JSON.parse(window.localStorage.getItem('business.subgames.config.v1') || '[]'); }
    catch (error) { return []; }
    if (!Array.isArray(saved)) { return []; }
    return catalog.filter(function (game) {
      return !saved.some(function (item) {
        return item && item.id === game.id && item.supplier === game.supplier &&
          item.vendor === game.vendor && item.enabled === false;
      });
    });
  }

  function unique(values) {
    return Array.from(new Set((Array.isArray(values) ? values : values ? [values] : []).map(String)));
  }
  function typeId(value) {
    var name = value.replace(/-games$/, '');
    return aliases.get(name) || name;
  }
  function normalized(value) {
    var mode = value.mode;
    var selected = mode === 'types' ? unique(unique(value.types).map(typeId)) : [];
    var excluded = mode === 'games' ? [] : unique(value.excluded);
    // 老草稿可能停在“指定类型”但未勾选任何类型，重新编辑时允许直接附加单款游戏。
    if (mode === 'types' && !selected.length && !excluded.length) {
      mode = 'games';
    }
    return {
      mode: mode,
      types: selected,
      games: mode === 'games' ? unique(value.mode === 'types' ? value.added : value.games) : [],
      added: mode === 'types' ? unique(value.added) : [],
      excluded: excluded
    };
  }

  function fromRecord(record, legacyTypes) {
    if (record && record.wagerScope) { return normalized(record.wagerScope); }
    var old = record && record.selections || {};
    var selected = unique(old.wagerGames || legacyTypes).filter(function (name) {
      return !['全部', '全部游戏', '不限', 'all', '待业务确认'].includes(name);
    });
    var added = unique(old.additionalGames), excluded = unique(old.excludedGames);
    // 无类型但只录入具体游戏的旧活动按名单还原，不扩大为全游戏。
    var mode = selected.length || (added.length && excluded.length) ? 'types' : added.length ? 'games' : 'all';
    return normalized({ mode: mode, types: selected, added: added, games: added, excluded: excluded });
  }
  function typeLabels(scope) {
    return scope.types.map(function (id) { return Object.hasOwn(types, id) ? types[id] : id; });
  }
  function gameName(id) { return byId.has(id) ? byId.get(id).name : id; }
  function describe(value) {
    if (!value) { return '全部游戏'; }
    var scope = normalized(value);
    if (scope.mode === 'games') { return '仅计入：' + (scope.games.map(gameName).join('、') || '未选择'); }
    var base = scope.mode === 'all' ? '全部游戏' : typeLabels(scope).join('、') || '未选择类型';
    if (scope.added.length) { base += '；附加：' + scope.added.map(gameName).join('、'); }
    if (scope.excluded.length) { base += '；排除：' + scope.excluded.map(gameName).join('、'); }
    return base;
  }
  function covers(scope, id) {
    return scope.mode === 'all' || (byId.has(id) && scope.types.includes(typeId(byId.get(id).type)));
  }

  // 页面只有类型和两份游戏名单，读写时沿用原活动的范围结构。
  function selectedTypes(scope) { return scope.mode === 'all' ? typeIds : scope.types; }
  function gameList(scope, field) {
    return field === 'added' && scope.mode === 'games' ? scope.games : scope[field];
  }
  function changeTypes(scope, selected) {
    var all = typeIds.every(function (id) { return selected.includes(id); });
    var next = normalized({ mode: !selected.length ? 'games' : all ? 'all' : 'types', types: selected });
    // 类型已覆盖的附加项和不再属于所选类型的排除项不重复提交。
    if (!all) {
      next[selected.length ? 'added' : 'games'] = gameList(scope, 'added').filter(function (id) {
        return !covers(next, id);
      });
    }
    if (selected.length) {
      next.excluded = scope.excluded.filter(function (id) { return !byId.has(id) || covers(next, id); });
    }
    return next;
  }

  function issue(scope) {
    if (!['all', 'types', 'games'].includes(scope.mode)) { return ['types', '请重新选择游戏类型。']; }
    if ((scope.mode === 'types' && !scope.types.length) || (scope.mode === 'games' && !scope.games.length)) {
      return ['types', '请选择游戏类型或附加打码游戏。'];
    }
    if (scope.mode === 'types') {
      if (scope.types.some(function (id) { return !Object.hasOwn(types, id); })) {
        return ['types', '原有游戏类型已不可用，请移除后重新选择。'];
      }
    }
    var active = new Set(availableGames().map(function (game) { return game.id; }));
    for (var field of Object.keys(fields)) {
      if (gameList(scope, field).some(function (id) { return !active.has(id); })) {
        return [field, fields[field] + '中有旧游戏类型或不可用游戏，请移除后重新选择。'];
      }
    }
    if (scope.added.some(function (id) { return scope.excluded.includes(id); })) {
      return ['added', '同一游戏不能同时附加和排除。'];
    }
    if (scope.added.some(function (id) { return covers(scope, id); })) {
      return ['added', '附加的游戏已被所选类型覆盖，请移除重复项。'];
    }
    if (scope.excluded.some(function (id) { return !covers(scope, id); })) {
      return ['excluded', '排除名单里有范围外的游戏，请移除或调整游戏类型。'];
    }
    var covered = catalog.filter(function (game) { return covers(scope, game.id); });
    if (covered.length && !scope.added.length && covered.every(function (game) {
      return !active.has(game.id) || scope.excluded.includes(game.id);
    })) {
      return ['excluded', '没有可计入的游戏，请调整游戏类型或排除名单。'];
    }
    return null;
  }

  function create(tag, cls, label) {
    var el = document.createElement(tag);
    el.className = cls;
    if (label != null) { el.textContent = label; }
    if (tag === 'button') { el.type = 'button'; }
    return el;
  }
  function mount(key, root) {
    var panel = create('div', 'promo-fields aw-fields');
    var options = ['all'].concat(typeIds).map(function (id) {
      return '<label><input type="checkbox" name="aw-' + key + '-types" data-aw-choice="types" value="' +
        id + '"><span>' + (id === 'all' ? '全部' : types[id]) + '</span></label>';
    });
    panel.innerHTML =
      '<div class="promo-row aw-types"><span>游戏类型</span><div class="promo-options" role="group" aria-label="游戏类型">' +
      options.join('') + '</div></div><div class="aw-games"></div><p class="aw-error" role="alert" hidden></p>';
    Object.keys(fields).forEach(function (field) {
      var row = create('div', 'promo-row aw-game');
      row.dataset.awRow = field;
      row.innerHTML = '<span>' + fields[field] + '</span><div class="aw-control"><button type="button" class="aw-pick" ' +
        'data-aw-pick="' + field + '" aria-expanded="false"></button><div class="aw-chips"></div></div>';
      panel.querySelector('.aw-games').appendChild(row);
    });
    var note = create('p', 'aw-exempt', '打码倍数为 0，奖励免打码。');
    root.append(panel, note);
    var editor = { panel: panel, note: note };
    panel.addEventListener('change', function (event) {
      var input = event.target;
      if (editor.locked || editor.exempt || !input.dataset.awChoice) { return; }
      var selected = input.value === 'all' ? (input.checked ? typeIds : []) :
        Array.from(panel.querySelectorAll('[data-aw-choice]:checked'), function (el) { return el.value; })
          .filter(function (id) { return id !== 'all'; });
      editor.scope = changeTypes(editor.scope, selected);
      render(editor);
    });
    panel.addEventListener('click', function (event) {
      var button = event.target.closest('button');
      if (!button || editor.locked || editor.exempt) { return; }
      if (button.dataset.awPick) { openPicker(editor, button); }
      var field = button.dataset.awRemove;
      if (!field) { return; }
      if (field === 'types') {
        editor.scope = changeTypes(editor.scope, selectedTypes(editor.scope).filter(function (id) { return id !== button.value; }));
      } else {
        var list = gameList(editor.scope, field);
        list.splice(list.indexOf(button.value), 1);
      }
      notifyChange(editor);
      focusField(editor, field).focus();
    });
    return editor;
  }
  function notifyChange(editor) {
    render(editor);
    editor.panel.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function chip(field, id, text, locked, problem) {
    var item = create('span', 'aw-chip' + (problem ? ' aw-bad' : ''), text);
    if (!locked) {
      var button = create('button', 'aw-remove', '×');
      button.dataset.awRemove = field;
      button.value = id;
      button.setAttribute('aria-label', '移除' + text);
      item.appendChild(button);
    }
    return item;
  }
  function focusField(editor, field) {
    var picker = editor.panel.querySelector('[data-aw-pick="' + field + '"]');
    return picker && !picker.disabled ? picker : editor.panel.querySelector('[data-aw-choice]');
  }
  function showError(editor, force) {
    var fault = editor.exempt ? null : issue(editor.scope);
    var error = editor.panel.querySelector('.aw-error');
    editor.panel.querySelectorAll('[aria-invalid]').forEach(function (node) { node.removeAttribute('aria-invalid'); });
    var display = fault && (force || fault[0] !== 'types' || editor.scope.types.length);
    error.hidden = !display;
    error.textContent = display ? fault[1] : '';
    editor.problem = display ? fault[0] : '';
    if (display) { focusField(editor, fault[0]).setAttribute('aria-invalid', 'true'); }
    return error.textContent;
  }
  function render(editor) {
    var scope = editor.scope, panel = editor.panel;
    var selected = selectedTypes(scope);
    var all = typeIds.every(function (id) { return selected.includes(id); });
    var locked = editor.locked || editor.exempt;
    panel.hidden = editor.exempt;
    editor.note.hidden = !editor.exempt;
    panel.querySelectorAll('[data-aw-choice]').forEach(function (input) {
      input.checked = input.value === 'all' ? all : selected.includes(input.value);
      input.indeterminate = input.value === 'all' && !all && selected.length > 0;
      input.disabled = locked;
    });
    var typeRow = panel.querySelector('.aw-types');
    typeRow.querySelectorAll('.aw-chip').forEach(function (el) { el.remove(); });
    selected.forEach(function (id) {
      if (!Object.hasOwn(types, id)) { typeRow.lastElementChild.appendChild(chip('types', id, id + '（不可用）', locked, true)); }
    });
    var active = new Set(availableGames().map(function (game) { return game.id; }));
    Object.keys(fields).forEach(function (field) {
      var row = panel.querySelector('[data-aw-row="' + field + '"]');
      var picker = row.querySelector('button'), list = gameList(scope, field);
      var blocked = field === 'added' ? all : !selected.length;
      picker.disabled = locked || blocked;
      picker.hidden = locked && list.length > 0;
      picker.textContent = list.length ? '已选 ' + list.length + ' 款' : locked ? '无' :
        !blocked ? '请选择游戏' : all ? '已包含全部游戏' : '请先选择游戏类型';
      picker.setAttribute('aria-label', fields[field] + '，' + picker.textContent);
      var chips = row.querySelector('.aw-chips');
      chips.replaceChildren();
      list.forEach(function (id) {
        var status = !active.has(id) ? '不可用' : field === 'added' && covers(scope, id) ? '类型已覆盖' :
          field === 'excluded' && !covers(scope, id) ? '范围外' : '';
        var text = gameName(id) + (status ? '（' + status + '）' : '');
        chips.appendChild(chip(field, id, text, locked, !!status));
      });
    });
    showError(editor, false);
  }

  // 下拉层放在页面上，避免被不同活动表单的滚动容器裁切。
  function positionPicker(button, dropdown) {
    var rect = button.getBoundingClientRect();
    var width = Math.min(Math.max(rect.width, 320), window.innerWidth - 16);
    var below = window.innerHeight - rect.bottom - 12;
    var above = rect.top - 12;
    var up = below < 260 && above > below;
    dropdown.style.width = width + 'px';
    dropdown.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)) + 'px';
    dropdown.style.maxHeight = Math.max(0, Math.min(352, up ? above : below)) + 'px';
    dropdown.style.top = (up ? rect.top - dropdown.offsetHeight - 4 : rect.bottom + 4) + 'px';
  }
  function closePicker() {
    if (!activePicker) { return; }
    activePicker.events.abort();
    activePicker.dropdown.remove();
    activePicker.button.setAttribute('aria-expanded', 'false');
    activePicker.button.removeAttribute('aria-controls');
    activePicker = null;
  }
  function openPicker(editor, button) {
    var same = activePicker && activePicker.button === button;
    closePicker();
    if (same || button.disabled) { return; }
    var field = button.dataset.awPick, scope = editor.scope;
    var selected = gameList(scope, field);
    var dropdown = create('div', 'aw-dropdown');
    dropdown.id = 'aw-game-options';
    dropdown.setAttribute('role', 'group');
    dropdown.setAttribute('aria-label', fields[field]);
    dropdown.innerHTML = '<div class="aw-search"><input type="search" aria-label="搜索' + fields[field] +
      '" placeholder="搜索游戏名称、ID、类型或厂商"><button type="button" class="aw-clear">清空</button></div>' +
      '<div class="aw-results"></div>';
    var search = dropdown.querySelector('input'), clear = dropdown.querySelector('button');
    var results = dropdown.querySelector('.aw-results');
    function position() { positionPicker(button, dropdown); }
    function list() {
      var term = search.value.trim().toLowerCase();
      results.replaceChildren();
      availableGames().forEach(function (game) {
        if (covers(scope, game.id) !== (field === 'excluded')) { return; }
        var caption = game.type + ' · ' + game.vendor + ' · ' + game.id;
        if (!(game.name + ' ' + caption).toLowerCase().includes(term)) { return; }
        var row = create('label', 'aw-option');
        var checkbox = create('input', '');
        checkbox.type = 'checkbox';
        checkbox.value = game.id;
        checkbox.checked = selected.includes(game.id);
        var info = create('span', '', game.name);
        info.appendChild(create('small', '', caption));
        row.append(checkbox, info);
        results.appendChild(row);
      });
      if (!results.childElementCount) {
        results.appendChild(create('p', '', term ? '没有匹配的游戏' :
          field === 'added' ? '其他类型暂无可附加游戏' : '所选类型暂无可排除游戏'));
      }
      clear.disabled = !selected.length;
      position();
    }
    search.addEventListener('input', list);
    results.addEventListener('change', function (event) {
      var input = event.target;
      if (input.checked) { selected.push(input.value); }
      else { selected.splice(selected.indexOf(input.value), 1); }
      clear.disabled = !selected.length;
      notifyChange(editor);
      position();
    });
    clear.addEventListener('click', function () {
      selected.length = 0;
      notifyChange(editor);
      list();
      search.focus();
    });
    dropdown.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closePicker();
        button.focus();
      } else if (event.key === 'Enter' && event.target === search && !event.isComposing) {
        event.preventDefault();
        var match = results.querySelector('input');
        if (match) { match.click(); }
      }
    });
    var events = new AbortController();
    activePicker = { editor: editor, button: button, dropdown: dropdown, events: events };
    var capture = { capture: true, signal: events.signal };
    function outside(event) {
      if (!dropdown.contains(event.target) && !button.contains(event.target)) { closePicker(); }
    }
    document.addEventListener('pointerdown', outside, capture);
    document.addEventListener('focusin', outside, capture);
    document.addEventListener('click', outside, capture);
    document.addEventListener('change', function (event) {
      if (event.target !== editor.panel) { outside(event); }
    }, capture);
    window.addEventListener('resize', position, capture);
    window.addEventListener('scroll', function (event) {
      if (event.target !== results) { position(); }
    }, capture);
    document.body.appendChild(dropdown);
    button.setAttribute('aria-expanded', 'true');
    button.setAttribute('aria-controls', dropdown.id);
    list();
    search.focus({ preventScroll: true });
  }

  function restore(key, record, legacyTypes, locked) {
    var editor = editors.get(key);
    if (!editor) {
      var root = document.querySelector('[data-wager-scope="' + key + '"]');
      if (!root) { return; }
      editor = mount(key, root);
      editors.set(key, editor);
    }
    if (activePicker && activePicker.editor === editor) { closePicker(); }
    editor.scope = fromRecord(record, legacyTypes);
    editor.locked = !!locked;
    editor.exempt = false;
    render(editor);
  }
  function setFlag(key, flag, value) {
    var editor = editors.get(key);
    if (!editor || editor[flag] === !!value) { return; }
    if (activePicker && activePicker.editor === editor) { closePicker(); }
    editor[flag] = !!value;
    render(editor);
  }
  window.addEventListener('storage', function (event) {
    if (event.key === 'business.subgames.config.v1' || event.key === null) {
      closePicker();
      editors.forEach(render);
    }
  });
  window.ActivityWager = {
    catalog: catalog,
    availableGames: availableGames,
    fromRecord: fromRecord,
    describe: describe,
    validate: function (scope) { var fault = issue(normalized(scope)); return fault ? fault[1] : ''; },
    restore: restore,
    read: function (key) { return normalized(editors.get(key).scope); },
    error: function (key) { return showError(editors.get(key), true); },
    control: function (key) { var editor = editors.get(key); return focusField(editor, editor.problem); },
    setReadOnly: function (key, value) { setFlag(key, 'locked', value); },
    setExempt: function (key, value) { setFlag(key, 'exempt', value); }
  };
})(window, document);
