(function (window) {
  'use strict';
  var data = window.RechargeActivityData;
  var fields = [
    ['amount', '单笔充值门槛'], ['percent', '赠送比例'],
    ['giftCap', '赠金上限'], ['wagerMultiple', '打码倍数']
  ];
  function emptyTier() { return { amount: '', percent: '', giftCap: '', wagerMultiple: '' }; }
  function copy(value) { return JSON.parse(JSON.stringify(value)); }
  function vipLabel(levels) {
    if (!levels.length) { return '请选择 VIP 等级'; }
    var sorted = levels.slice().sort(function (a, b) { return a - b; });
    var ranges = [];
    for (var i = 0; i < sorted.length; i++) {
      var first = sorted[i];
      while (sorted[i + 1] === sorted[i] + 1) { i++; }
      ranges.push('VIP' + first + (sorted[i] === first ? '' : '–VIP' + sorted[i]));
    }
    return ranges.join('、');
  }
  function levelsFor(record) {
    var previous = record && !record.paymentRules && record.tiers;
    var legacy = previous && previous.length && Number(previous.at(-1).endVip) === 15;
    var saved = record && record.paymentRules && record.paymentRules.some(function (rule) {
      return rule.groups.some(function (group) { return group.levels.includes(15); });
    });
    return legacy || saved ? Array.from({ length: 15 }, function (_, i) { return i + 1; }) : data.levels;
  }
  // Split non-contiguous selections from the former picker without changing any VIP's reward.
  function asRanges(groups) {
    var ranges = [];
    groups.forEach(function (group) {
      var range;
      group.levels.slice().sort(function (a, b) { return a - b; }).forEach(function (level) {
        if (!range || range.levels.at(-1) + 1 !== level) {
          range = { levels: [], tiers: copy(group.tiers) };
          ranges.push(range);
        }
        range.levels.push(level);
      });
    });
    return ranges.sort(function (a, b) { return a.levels[0] - b.levels[0]; });
  }
  function setEnd(groups, index, end) {
    var left = groups[index], right = groups[index + 1];
    if (!right || !Number.isInteger(end) || end < left.levels[0] || end >= right.levels.at(-1)) { return false; }
    var combined = left.levels.concat(right.levels);
    var split = end - combined[0] + 1;
    left.levels = combined.slice(0, split);
    right.levels = combined.slice(split);
    return true;
  }
  function splitRange(groups) {
    for (var i = groups.length - 1; i >= 0; i--) {
      if (groups[i].levels.length < 2) { continue; }
      var rest = groups[i].levels.splice(1);
      groups.splice(i + 1, 0, { levels: rest, tiers: copy(groups[i].tiers) });
      return i;
    }
    return -1;
  }
  function removeRange(groups, index) {
    if (groups.length <= 1) { return; }
    var removed = groups.splice(index, 1)[0];
    if (groups[index]) { groups[index].levels.unshift(...removed.levels); }
    else { groups[index - 1].levels.push(...removed.levels); }
  }
  function matchingRows(rule, vip, amount) {
    var rows = [];
    rule.groups.forEach(function (group, index) {
      if (vip !== '' && !group.levels.includes(Number(vip))) { return; }
      var start = rows.length;
      group.tiers.forEach(function (tier, i) {
        var next = group.tiers[i + 1];
        if (amount !== '' && (Number(amount) < tier.amount || (next && Number(amount) >= next.amount))) { return; }
        rows.push({ tier: tier, next: next, index: index, tierIndex: i });
      });
      if (rows.length === start) { rows.push({ index: index }); }
      rows[start].span = rows.length - start;
    });
    return rows;
  }
  function validateRule(rule, focus, levels) {
    if (!rule.enabled && !focus) { return ''; }
    function invalid(message, field) {
      if (focus) { focus(i, j, field); }
      return message;
    }
    var used = new Set();
    for (var i = 0; i < rule.groups.length; i++) {
      var group = rule.groups[i], prefix = vipLabel(group.levels) + ' ';
      if (!group.levels.length) { return invalid('请设置 VIP 等级上限。'); }
      for (var level of group.levels) {
        if (used.has(level)) { return 'VIP' + level + ' 不能重复配置。'; }
        used.add(level);
      }
      if (!group.tiers.length) { return prefix + '至少添加一个档位。'; }
      var previous = -1;
      for (var j = 0; j < group.tiers.length; j++) {
        var tier = group.tiers[j], label = prefix + '第 ' + (j + 1) + ' 档';
        if (tier.amount === '' || !(tier.amount >= 0)) { return invalid(label + '请填写非负单笔充值金额。', 'amount'); }
        if (Number(tier.amount) <= previous) { return invalid(label + '充值金额须高于上一档。', 'amount'); }
        previous = Number(tier.amount);
        if (!(tier.percent > 0)) { return invalid(label + '请填写大于 0 的赠送比例。', 'percent'); }
        if (!(tier.giftCap > 0)) { return invalid(label + '请填写大于 0 的赠金上限。', 'giftCap'); }
        if (tier.wagerMultiple < 0) { return invalid(label + '打码倍数不能为负数。', 'wagerMultiple'); }
      }
    }
    var missing = (levels || data.levels).filter(function (level) { return !used.has(level); });
    return missing.length ? '请配置剩余等级 ' + vipLabel(missing) + '。' : '';
  }
  function legacyGroups(record) {
    if (!record || record.paymentRules) { return []; }
    function tier(item) {
      return { amount: item.depositAmount ?? 0, percent: item.percent ?? '', giftCap: item.giftCap ?? '',
        wagerMultiple: item.wagerMultiple ?? record.wagerMultiple ?? '' };
    }
    if (record.tiers && record.tiers.length) {
      var levels = levelsFor(record);
      var first = levels[0];
      return record.tiers.map(function (item) {
        var range = levels.filter(function (level) { return level >= first && level <= Number(item.endVip); });
        first = Number(item.endVip) + 1;
        return { levels: range, tiers: [tier(item)] };
      });
    }
    var tiers = (record.amountTiers || []).filter(function (item) { return item.percent > 0; }).map(tier);
    return tiers.length ? [{ levels: data.levels.slice(), tiers: tiers }] : [];
  }
  function summary(group) {
    return vipLabel(group.levels) + '　' + group.tiers.map(function (tier) {
      return '≥ ' + tier.amount + ' 送 ' + tier.percent + '%（上限 ' + (tier.giftCap || '待填写') + '）';
    }).join('，');
  }

  window.DepositBonusEditor = function (record, locked, clearError) {
    function node(id) { return document.getElementById(id); }
    var table = node('dbMethodRows'), dialog = node('dbEditor'), form = node('dbEditForm');
    var groups = node('dbGroups'), error = node('dbError');
    var levels = levelsFor(record);
    var legacy = legacyGroups(record);
    var rules = data.methods.map(function (method) {
      var saved = record && record.paymentRules && record.paymentRules.find(function (rule) { return rule.id === method.id; });
      return saved ? { id: saved.id, enabled: saved.enabled, groups: asRanges(saved.groups) } : { id: method.id, enabled: false, groups: [] };
    });
    var current, draft;
    if (legacy.length) {
      node('dbLegacy').hidden = false;
      node('dbLegacyText').textContent = legacy.map(summary).join('；') + '。原配置未区分充值方式，请逐项确认适用方式并补齐上限。';
    }
    var vip = node('dbVipFilter'), amount = node('dbAmountFilter'), hint = node('dbMatchHint');
    var defaultHint = hint.textContent;
    var addRule = node('dbAddGroup');
    var money = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
    levels.forEach(function (level) { vip.add(new Option('VIP' + level, String(level))); });
    node('dbLookup').addEventListener('submit', function (event) { event.preventDefault(); });
    function cell(row, text, className, span) {
      var td = row.insertCell();
      td.textContent = text;
      if (className) { td.className = className; }
      if (span) { td.rowSpan = span; }
      return td;
    }
    function renderMethods() {
      var filter = amount.validity.valid ? amount.value : '';
      hint.textContent = amount.validity.valid ? defaultHint : '请填写非负的单笔金额，当前显示全部金额档位。';
      table.replaceChildren();
      rules.forEach(function (rule, index) {
        var rows = matchingRows(rule, vip.value, filter);
        if (!rows.length) { rows.push({ span: 1 }); }
        rows.forEach(function (item, i) {
          var row = table.insertRow();
          var group = rule.groups[item.index];
          var tier = item.tier;
          if (!rule.enabled) { row.classList.add('db-muted'); }
          if (!i) {
            row.classList.add('db-start');
            cell(row, data.methods[index].name, 'db-name', rows.length);
            cell(row, rule.enabled ? '开启' : '禁用', rule.enabled ? 'db-on' : 'db-off', rows.length);
          }
          if (item.span) { cell(row, group ? vipLabel(group.levels) : '—', 'db-vip', item.span); }
          if (tier) {
            var lower = money.format(tier.amount);
            cell(row, item.next ? lower + ' ≤ 金额 < ' + money.format(item.next.amount) : '≥ ' + lower, 'db-range');
            cell(row, tier.percent + '%', 'db-num db-percent');
            cell(row, money.format(tier.giftCap), 'db-num');
            cell(row, tier.wagerMultiple == null || tier.wagerMultiple === '' ? '—' : tier.wagerMultiple + ' 倍', 'db-num');
          } else {
            cell(row, group && group.tiers.length ? '未达门槛（≥ ' + money.format(group.tiers[0].amount) + '）' : '未配置', 'db-off').colSpan = 4;
          }
          if (item.span) {
            var button = document.createElement('button');
            button.type = 'button';
            button.dataset.dbEdit = index;
            button.dataset.targetRule = item.index ?? 0;
            button.dataset.targetTier = item.tierIndex ?? 0;
            button.className = 'rg-link';
            button.textContent = locked ? '查看' : (group ? '编辑' : '配置');
            button.setAttribute('aria-label', button.textContent + ' ' + data.methods[index].name + (group ? ' ' + vipLabel(group.levels) : ''));
            cell(row, '', 'db-action', item.span).appendChild(button);
          }
        });
      });
    }
    function filterMethods() {
      renderMethods();
      table.closest('.db-scroll').scrollTop = 0;
    }
    vip.addEventListener('change', filterMethods);
    amount.addEventListener('input', filterMethods);
    node('dbResetFilter').addEventListener('click', function () {
      vip.value = amount.value = '';
      filterMethods();
    });
    function showError(message, target) {
      error.textContent = message;
      error.hidden = false;
      if (target) { target.focus(); }
    }
    function syncLevels() {
      draft.groups.forEach(function (group, index) {
        var body = groups.tBodies[index];
        var input = body.querySelector('.rg-vip-end');
        var next = draft.groups[index + 1];
        body.querySelector('.db-scope').textContent = vipLabel(group.levels);
        input.disabled = locked || !next;
        input.min = group.levels[0];
        input.max = next ? next.levels.at(-1) - 1 : levels.at(-1);
        if (input !== document.activeElement) { input.value = group.levels.at(-1); }
      });
      addRule.disabled = draft.groups.length >= levels.length;
    }
    function renderGroups() {
      Array.from(groups.tBodies).forEach(function (body) { body.remove(); });
      groups.classList.toggle('db-locked', locked);
      groups.tHead.rows[0].cells[6].hidden = locked;
      draft.groups.forEach(function (group, index) {
        var body = groups.createTBody();
        body.dataset.group = index;
        group.tiers.forEach(function (tier, i) {
          var row = body.insertRow();
          row.dataset.tier = i;
          if (!i) {
            var span = group.tiers.length + (locked ? 0 : 1);
            var range = cell(row, '', 'db-range-cell', span);
            range.innerHTML = '<strong class="db-scope"></strong>' +
              (!locked && draft.groups.length > 1 ? '<button type="button" class="rg-link db-remove" data-action="removeRule">删除 VIP 档</button>' : '');
            var limit = cell(row, '', 'db-limit', span);
            limit.innerHTML = '<input class="rg-control rg-vip-end" type="number" step="1" required aria-label="第' + (index + 1) + '档 VIP 等级上限">';
          }
          fields.forEach(function (field) {
            var input = document.createElement('input');
            input.className = 'rg-control';
            input.type = 'number';
            input.min = '0';
            input.disabled = locked;
            input.step = field[0] === 'amount' || field[0] === 'giftCap' ? '0.01' : 'any';
            input.dataset.field = field[0];
            input.setAttribute('aria-label', '第' + (index + 1) + '个 VIP 范围，第' + (i + 1) + '档' + field[1]);
            input.value = tier[field[0]] ?? '';
            input.placeholder = locked ? '—' : field[0] === 'wagerMultiple' ? '选填' : '请输入';
            var wrap = document.createElement('label');
            wrap.className = 'db-number';
            if (field[0] === 'amount') { wrap.append('≥'); }
            wrap.append(input);
            if (field[0] === 'percent') { wrap.append('%'); }
            if (field[0] === 'wagerMultiple') { wrap.append('倍'); }
            row.insertCell().appendChild(wrap);
          });
          if (!locked) {
            row.insertCell().innerHTML = '<button type="button" class="rg-link" data-action="copyTier">复制</button>' +
              (group.tiers.length > 1 ? '<button type="button" class="rg-link db-remove" data-action="removeTier">删除</button>' : '');
          }
        });
        if (!locked) {
          var add = cell(body.insertRow(), '', 'db-add');
          add.colSpan = 5;
          add.innerHTML = '<button type="button" class="rg-link" data-action="addTier">＋ 添加充值档位</button>';
        }
      });
      if (!draft.groups.length) {
        cell(groups.createTBody().insertRow(), '当前充值方式未配置赠金规则。').colSpan = locked ? 6 : 7;
      }
      syncLevels();
    }
    table.addEventListener('click', function (event) {
      var button = event.target.closest('[data-db-edit]');
      if (!button) { return; }
      current = Number(button.dataset.dbEdit);
      draft = copy(rules[current]);
      if (!draft.groups.length && !locked) {
        draft.enabled = true;
        draft.groups = legacy.length ? copy(legacy) : [{ levels: levels.slice(), tiers: [emptyTier()] }];
      }
      node('dbEditTitle').textContent = data.methods[current].name + ' · ' + (locked ? '查看赠送比例' : '编辑赠送比例');
      form.elements.dbMethodStatus.value = draft.enabled ? 'on' : 'off';
      error.hidden = true;
      dialog.hidden = false;
      renderGroups();
      dialog.showModal();
      form.querySelector('.db-body').scrollTop = 0;
      var target = groups.tBodies[Number(button.dataset.targetRule)];
      if (target) {
        var targetRow = target.rows[Number(button.dataset.targetTier)];
        if (targetRow) {
          if (amount.value !== '') { targetRow.classList.add('db-match'); }
          targetRow.scrollIntoView({ block: 'nearest' });
          if (!locked) { targetRow.querySelector('[data-field]').focus({ preventScroll: true }); }
        }
      }
    });
    form.querySelectorAll('[data-db-close]').forEach(function (button) {
      button.addEventListener('click', function () { dialog.close(); });
    });
    dialog.addEventListener('close', function () { dialog.hidden = true; draft = null; });
    renderMethods();
    if (locked) {
      addRule.hidden = node('dbApply').hidden = node('dbDraftHint').hidden = node('dbRangeHint').hidden = true;
      node('dbCancelEdit').textContent = '关闭';
      form.querySelectorAll('[name="dbMethodStatus"]').forEach(function (input) { input.disabled = true; });
    }
    form.addEventListener('input', function (event) {
      if (locked) { return; }
      var input = event.target;
      error.hidden = true;
      if (input.name === 'dbMethodStatus') {
        draft.enabled = input.value === 'on';
      } else if (input.classList.contains('rg-vip-end')) {
        var index = Number(input.closest('tbody').dataset.group);
        if (setEnd(draft.groups, index, input.valueAsNumber)) {
          input.removeAttribute('aria-invalid');
          syncLevels();
        } else {
          input.setAttribute('aria-invalid', 'true');
          showError('VIP 等级上限须为 ' + input.min + ' 至 ' + input.max + ' 的整数。');
        }
      } else if (input.dataset.field) {
        var group = draft.groups[input.closest('[data-group]').dataset.group];
        group.tiers[input.closest('tr').dataset.tier][input.dataset.field] = input.value;
      }
    });
    function validRanges() {
      var invalid = groups.querySelector('.rg-vip-end:invalid');
      if (!invalid) { return true; }
      showError('VIP 等级上限须为 ' + invalid.min + ' 至 ' + invalid.max + ' 的整数。', invalid);
      return false;
    }
    addRule.addEventListener('click', function () {
      if (locked || !validRanges()) { return; }
      var index = splitRange(draft.groups);
      if (index < 0) { return; }
      error.hidden = true;
      renderGroups();
      var input = groups.tBodies[index].querySelector('.rg-vip-end');
      input.focus();
      input.select();
    });
    groups.addEventListener('click', function (event) {
      var button = event.target.closest('button');
      if (!button || locked || !validRanges()) { return; }
      var index = Number(button.closest('[data-group]').dataset.group);
      error.hidden = true;
      var action = button.dataset.action;
      var tiers = draft.groups[index].tiers;
      var row = button.closest('tr[data-tier]');
      var position = row ? Number(row.dataset.tier) : tiers.length;
      if (action === 'removeRule') {
        removeRange(draft.groups, index);
      } else if (action === 'removeTier') {
        tiers.splice(position, 1);
      } else if (action === 'copyTier') {
        tiers.splice(position + 1, 0, Object.assign({}, tiers[position], { amount: '' }));
        position++;
      } else if (action === 'addTier') {
        tiers.push(emptyTier());
      }
      renderGroups();
      if (action === 'copyTier' || action === 'addTier') {
        groups.tBodies[index].rows[position].querySelector('[data-field]').focus();
      }
    });
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (locked) { return; }
      var unconfigured = !draft.enabled && !rules[current].groups.length && !legacy.length &&
        draft.groups.length === 1 && draft.groups[0].tiers.length === 1 &&
        fields.every(function (field) { return draft.groups[0].tiers[0][field[0]] === ''; });
      if (unconfigured) { draft.groups = []; }
      else {
        if (!validRanges() || !form.reportValidity()) { return; }
        var invalidControl;
        var message = validateRule(draft, function (index, row, field) {
          var box = groups.tBodies[index];
          invalidControl = field ? box.rows[row].querySelector('[data-field="' + field + '"]') : box.querySelector('.rg-vip-end');
        }, levels);
        if (message) { showError(message, invalidControl); return; }
        draft.groups.forEach(function (group) {
          group.tiers.forEach(function (tier) {
            tier.amount = Number(tier.amount);
            tier.percent = Number(tier.percent);
            tier.giftCap = Number(tier.giftCap);
          });
        });
      }
      rules[current] = draft;
      renderMethods();
      clearError();
      dialog.close();
    });
    return {
      rules: function () { return copy(rules); },
      validate: function () {
        if (!rules.some(function (rule) { return rule.enabled; })) { return '请至少开启并配置一种充值方式。'; }
        for (var i = 0; i < rules.length; i++) {
          var message = validateRule(rules[i], null, levels);
          if (message) { return data.methods[i].name + '：' + message; }
        }
        return '';
      }
    };
  };
})(window);
