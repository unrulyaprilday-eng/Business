(function () {
  'use strict';
  var titles = { labels: '游戏 RTP 策略配置', wins: '个人赢金上限', bindings: '个人剧本配置', dynamic: '个人 RTP 动态调控' };
  var templates = { miss: '连续不中后必中', ratio: '低投充比兜底', profit: '连续盈利天数', loss: '连续亏损天数', inactive: '未充值天数' };
  var scopes = { library: '库大盘', independent: '独立统计', vip: '大 R 集群' };
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function open(kind, libraryId, api) {
    if (!titles[kind]) return;
    var h = api.h, market = '', query = '', statusFilter = '';
    function lib() { return api.getState().libraries.find(function (v) { return v.id === libraryId; }); }
    if (!lib()) return;
    function rows() { return clone(((lib().config || {})[kind] || {}).rows || []); }
    function markets() { return api.catalog.markets.filter(function (m) { return lib().marketIds.indexOf(m.id) >= 0 && m.currency === lib().currency; }); }
    function plans() { return api.getState().plans.filter(function (p) { return p.currency === lib().currency && (!p.status || p.status === 'enabled'); }); }
    function applicable(s) { return s.status === 'enabled' && s.currency === lib().currency && (!s.marketId || lib().marketIds.indexOf(s.marketId) >= 0); }
    function option(value, label, selected) { return '<option value="' + h(value) + '"' + (String(value) === String(selected) ? ' selected' : '') + '>' + h(label) + '</option>'; }
    function button(label, attr, cls) { return '<button type="button" class="' + (cls || 'cl-btn') + '" ' + attr + '>' + h(label) + '</button>'; }
    function input(name, value, type, extra) { return '<input class="cl-input" name="' + name + '" type="' + (type || 'text') + '" value="' + h(value == null ? '' : value) + '" ' + (extra || '') + '>'; }
    function select(name, values, current) { return '<select class="cl-select" name="' + name + '">' + values.map(function (v) { return option(v[0], v[1], current); }).join('') + '</select>'; }
    function field(label, html, wide) { var tag = /^<(input|select)\b/.test(html) ? 'label' : 'div'; return '<' + tag + ' class="cl-form-field' + (wide ? ' gr-wide' : '') + '"><span>' + h(label) + '</span>' + html + '</' + tag + '>'; }
    function checks(name, values, selected) { return '<div class="gr-inline">' + values.map(function (v) { return '<label class="gr-choice"><input type="checkbox" name="' + name + '" value="' + h(v[0]) + '"' + (selected.indexOf(v[0]) >= 0 ? ' checked' : '') + '> ' + h(v[1]) + '</label>'; }).join('') + '</div>'; }
    function table(head, body) { return '<div class="cl-table-wrap gr-table-wrap"><table class="cl-table gr-table"><thead><tr>' + head.map(function (v) { return '<th scope="col">' + h(v) + '</th>'; }).join('') + '</tr></thead><tbody>' + (body || '<tr><td colspan="' + head.length + '"><div class="gr-empty">暂无配置，请点击“新增”建立配置。</div></td></tr>') + '</tbody></table></div>'; }
    function tags(r) { return r.tags || (r.tag ? [r.tag] : []); }
    function range(a, b) { return '[' + a + ', ' + (b == null ? '无上限' : b) + ')'; }
    function planName(id) { var p = api.getState().plans.find(function (v) { return v.id === id; }); return p ? p.name + ' · ' + p.target + '%' : id || '未配置'; }
    function status(v) { return v === 'enabled' ? '启用' : '停用'; }
    function save(nextRows, action, row) {
      var original = lib(), originalVersion = original.version;
      return api.update(function (next) {
        var target = next.libraries.find(function (v) { return v.id === libraryId; });
        if (!target || target.version !== originalVersion) throw new Error('策略库已变更，请关闭弹窗后重试。');
        target.config = target.config || {}; target.config[kind] = { rows: nextRows }; target.version++;
      }, { object: original.name + ' / ' + titles[kind], action: action, before: JSON.stringify(rows()), after: JSON.stringify(nextRows), market: row && row.marketId || original.marketIds.join(','), currency: original.currency, version: 'v' + (originalVersion + 1) });
    }
    function header() {
      return '<p class="gr-note">' + h(lib().name) + ' · ' + h(lib().currency) + (kind === 'labels' ? ' · 按标签查看 · 最近 24 小时盈利率' : '') + '</p>';
    }
    function textLines(lines) { return lines.map(function (line, i) { return '<div' + (i ? ' class="gr-note"' : '') + '>' + h(line) + '</div>'; }).join(''); }
    function rowActions(r, editLabel) { return '<div class="gr-actions">' + button(editLabel || '编辑', 'data-gr-edit="' + h(r.id) + '"', 'cl-link') + button('删除', 'data-gr-delete="' + h(r.id) + '"', 'cl-link cl-link-danger') + '</div>'; }
    function readonlyStatus(r) { return textLines([status(r.status)].concat(invalidReason(r) ? [invalidReason(r)] : [])); }
    function dynamicGroup(r) {
      var body = (r.bands || []).map(function (b) { return '<tr><td>' + h(b.low) + '</td><td>' + h(b.high) + '</td><td>' + h(b.adjust) + '</td></tr>'; }).join('');
      var summary = [['累充金额区间（' + r.currency + '）', range(r.start, r.end)], ['持续回合数', r.roundMin + '–' + r.roundMax], ['正偏离目标 RTP 下限', r.targetFloor + '%'], ['负偏离最大上调', r.maxUp + ' 个百分点']];
      var info = '<dl class="gr-deets">' + summary.map(function (item) { return '<dt>' + h(item[0]) + '</dt><dd>' + h(item[1]) + '</dd>'; }).join('') + '</dl>';
      return '<section class="gr-set" data-gr-charge-group="' + h(r.id) + '"><div class="gr-set-head"><div><strong>' + h(r.name) + '</strong> · ' + h(status(r.status)) + '</div>' + rowActions(r, '编辑区间') + '</div><div class="gr-form-grid"><div>' + info + (invalidReason(r) ? '<p class="gr-note">' + h(invalidReason(r)) + '</p>' : '') + '</div><div><div class="gr-set-head"><strong>RTP 偏离档位（百分点）</strong></div>' + table(['下限（含）', '上限（不含）', '对应调整幅度'], body) + '</div></div></section>';
    }
    function show() {
      var all = rows();
      var marketOptions = markets().map(function (m) { return [m.id, m.name + ' · ' + m.currency]; });
      all.forEach(function (r) { if (r.marketId && !marketOptions.some(function (m) { return m[0] === r.marketId; })) marketOptions.push([r.marketId, '已移除盘口 ' + r.marketId + '（残留配置）']); });
      if ((kind === 'wins' || kind === 'dynamic') && !market && marketOptions.length) market = marketOptions[0][0];
      var html = header();
      if (kind === 'wins' || kind === 'dynamic') html += '<div class="gr-filter-row">' + field('盘口 · ' + lib().currency, select('marketView', marketOptions, market)) + '</div>';
      if (kind === 'wins') html += '<div class="gr-set-head"><strong>生涯累计成功充值档位</strong>' + button('新增档位', 'data-gr-add', 'cl-btn cl-btn-primary') + '</div>';
      else html += '<div class="gr-filter-row">' + field(kind === 'labels' ? '用户标签' : '策略名称', input('query', query, 'search', 'placeholder="' + (kind === 'labels' ? '按标签或策略组名称查询' : '按策略名称查询') + '"')) + field('开启状态', select('statusFilter', [['', '全部'], ['enabled', '启用'], ['disabled', '停用']], statusFilter)) + '<div class="gr-actions">' + button('查询', 'data-gr-query', 'cl-btn cl-btn-primary') + button('重置', 'data-gr-reset') + button({ labels: '新增标签配置', bindings: '新增个人剧本', dynamic: '新增充值区间' }[kind], 'data-gr-add', 'cl-btn cl-btn-primary') + '</div></div>';
      var visible = all.filter(function (r) { return ((kind !== 'wins' && kind !== 'dynamic') || r.marketId === market) && (!statusFilter || r.status === statusFilter) && (!query || [r.name, tags(r).join(' '), r.scriptId].join(' ').toLowerCase().indexOf(query.toLowerCase()) >= 0); });
      if (kind === 'labels') visible.sort(function (a, b) { return a.order - b.order; });
      var heads = kind === 'labels' ? ['排序', '用户标签 / 策略组', '状态', '个人调控', '统计归属', 'RTP 方案', '盈利率区间', '操作'] : kind === 'wins' ? ['充值金额下限（' + lib().currency + '）', '充值金额上限（' + lib().currency + '）', '档位加成比例', '操作'] : ['绑定 ID', '用户标签', '策略名称 / 关联剧本', '状态', '操作'];
      if (kind === 'dynamic') html += '<div class="gr-sets">' + (visible.length ? visible.map(dynamicGroup).join('') : '<div class="cl-empty">暂无充值区间，请点击“新增充值区间”建立配置。</div>') + '</div>';
      else html += table(heads, visible.map(function (r) {
        var cells;
        if (kind === 'labels') {
          var gameNames = (r.gameIds || []).map(function (id) { var g = api.catalog.games.find(function (v) { return v.id === id; }); return g ? g.name : id; }).join('、');
          cells = [h(r.order), textLines([tags(r).join('、'), r.name, '适用游戏：' + gameNames]), readonlyStatus(r), h(r.personal ? '开启' : '关闭'), textLines([scopes[r.scope] || r.scope, '最低回合：' + (r.minimumRounds == null ? lib().minimumRounds : r.minimumRounds), '最低押注：' + (r.minimumStake == null ? lib().minimumStake : r.minimumStake)]), textLines(['下调：' + planName(r.down), '正常：' + planName(r.normal), '上调：' + planName(r.up)]), h(range(r.low, r.high) + '%')];
        } else if (kind === 'wins') cells = [textLines([r.start, r.id].concat(invalidReason(r) ? [invalidReason(r)] : [])), h(r.end == null ? '无上限' : r.end), h(r.bonus + '%')];
        else { var s = api.getState().scripts.find(function (v) { return v.id === r.scriptId; }); cells = [textLines([r.id, r.name]), h(tags(r).join('、')), textLines([s ? s.name : '策略已不存在', r.scriptId + ' · ' + (s ? templates[s.type] || s.type : '—')]), readonlyStatus(r)]; }
        return '<tr>' + cells.map(function (v) { return '<td>' + v + '</td>'; }).join('') + '<td>' + rowActions(r) + '</td></tr>';
      }).join(''));
      var notes = { labels: '多标签任一命中；启用组按匹配顺序取首条。盈利率低于下界使用下调档，处于 [下界, 上界) 使用正常档，达到上界使用上调档。近 24 小时样本不足或盈利率不可计算时使用正常档。', wins: '按用户、盘口与币种独立计算；区间含下限、不含上限。个人单回合派奖上限 = 生涯累充 × (1 + 档位加成比例) − 已成功提现 − 待审提现 − 押注扣款前游戏内余额；RTP 方案的倍数和金额双上限同时生效。', bindings: '绑定 ID 与策略 ID 独立。只可绑定已启用且适用当前策略库盘口、币种的点控策略；名称与模板分别显示。', dynamic: '偏离值 = 个人历史 RTP − 本回合基础方案目标 RTP。正偏离下调，负偏离上调，0 不调整。累充与偏离区间均含下限、不含上限；同层区间不得重叠。' };
      html += kind === 'wins' ? '<p class="gr-note">下限计入本档，上限归入下一档。</p><section class="gr-set"><div class="gr-set-head"><strong>个人单回合派奖上限</strong></div><p class="gr-note">' + notes.wins + '</p><p class="gr-note">例：累充 100、加成 50%、提现 0、扣款前余额 100，个人上限为 50。普通及动态调控回合低于 1 倍时仍执行方案双上限；达到或超过 1 倍且超过个人上限时按规则重摇。个人剧本始终受个人上限约束。</p></section>' : '<p class="gr-note">' + notes[kind] + '</p>';
      var marketName = marketOptions.find(function (m) { return m[0] === market; });
      api.openDialog(titles[kind] + (kind === 'dynamic' && marketName ? ' · ' + marketName[1] : ''), html, { wide: true, closeLabel: '关闭', onOpen: function (form) {
        form.querySelector('[data-gr-add]').addEventListener('click', function () { edit(null); });
        form.querySelectorAll('[data-gr-edit]').forEach(function (b) { b.addEventListener('click', function () { edit(b.dataset.grEdit); }); });
        form.querySelectorAll('[data-gr-delete]').forEach(function (b) { b.addEventListener('click', function () { remove(b.dataset.grDelete); }); });
        var m = form.elements.marketView; if (m) m.addEventListener('change', function () { market = m.value; show(); });
        var q = form.querySelector('[data-gr-query]'); if (q) q.addEventListener('click', function () { query = form.elements.query.value.trim(); statusFilter = form.elements.statusFilter.value; show(); });
        var reset = form.querySelector('[data-gr-reset]'); if (reset) reset.addEventListener('click', function () { query = ''; statusFilter = ''; show(); });
      } });
    }
    function invalidReason(r) {
      if (kind === 'wins' || kind === 'dynamic') {
        if (!markets().some(function (m) { return m.id === r.marketId; })) return '盘口已移除或币种不匹配，可删除残留配置';
        if (r.currency !== lib().currency) return '币种不匹配，请编辑或删除';
      } else if (kind === 'bindings') {
        var script = api.getState().scripts.find(function (s) { return s.id === r.scriptId; });
        if (!script) return '引用策略已删除，请重新选择或删除绑定';
        if (script.status !== 'enabled') return '引用策略已停用';
        if (!applicable(script)) return '引用策略盘口或币种不适用';
      } else if (kind === 'labels') {
        if ((r.gameIds || []).some(function (g) { return lib().gameIds.indexOf(g) < 0; })) return '适用游戏已移出策略库';
        if (['down', 'normal', 'up'].some(function (key) { return !plans().some(function (p) { return p.id === r[key] && (r.gameIds || []).every(function (g) { return (p.gameIds || []).indexOf(g) >= 0; }); }); })) return '引用方案已失效或游戏范围不适用';
      }
      return '';
    }
    function remove(id) {
      api.openDialog('删除配置', '<p>确定删除配置 ' + h(id) + '？删除后将不再参与策略匹配。</p>', { submitLabel: '确定删除', closeLabel: '取消', onCancel: show, onSubmit: function () { var err = save(rows().filter(function (r) { return r.id !== id; }), '删除', rows().find(function (r) { return r.id === id; })); if (err) return err; show(); return false; } });
    }
    function edit(id) {
      var existing = rows().find(function (r) { return r.id === id; });
      var prefix = { labels: 'TAG', wins: 'WIN', bindings: 'BIND', dynamic: 'DYN' }[kind];
      var draft = { id: prefix + '-' + Date.now().toString(36).toUpperCase() };
      if (kind === 'labels') Object.assign(draft, { name: '', tags: [], order: rows().reduce(function (n, r) { return Math.max(n, r.order || 0); }, 0) + 1, status: 'enabled', scope: 'library', personal: true, gameIds: lib().gameIds.slice(), minimumRounds: lib().minimumRounds, minimumStake: lib().minimumStake, low: lib().low, high: lib().high, down: lib().fallback, normal: lib().fallback, up: lib().fallback });
      else if (kind === 'bindings') Object.assign(draft, { name: '', tags: [], status: 'enabled', scriptId: '' });
      else {
        Object.assign(draft, { marketId: market || (lib().marketIds[0] || ''), currency: lib().currency, start: 0, end: null });
        if (kind === 'wins') draft.bonus = 50;
        else Object.assign(draft, { name: '', status: 'enabled', roundMin: 3, roundMax: 7, targetFloor: 0, maxUp: 20, bands: [{ low: -20, high: 0, adjust: 5 }, { low: 0, high: 5, adjust: 5 }] });
      }
      if (existing) { Object.keys(draft).forEach(function (key) { if (existing[key] !== undefined) draft[key] = clone(existing[key]); }); if (kind === 'labels' || kind === 'bindings') draft.tags = tags(existing); }
      var html = '<p class="gr-note">' + h(lib().name) + ' · ' + h(lib().currency) + ' · ' + (existing ? '编辑已保存配置；取消不保留本次修改。' : '新增配置；保存后才加入策略库。') + '</p><div class="gr-form-grid">';
      html += field('配置 ID', input('id', draft.id, 'text', 'readonly'));
      if (kind !== 'wins') html += field('名称', input('name', draft.name, 'text', 'maxlength="60" required'));
      if (kind === 'labels' || kind === 'bindings') html += field('用户标签（任一命中）', checks('tags', api.catalog.tags.map(function (t) { return [t, t]; }), tags(draft)), true);
      if (kind !== 'wins') html += field('状态', select('status', [['enabled', '启用'], ['disabled', '停用']], draft.status));
      if (kind === 'labels') {
        html += field('匹配顺序', input('order', draft.order, 'number', 'min="1" step="1" required')) + field('统计归属', select('scope', Object.keys(scopes).map(function (s) { return [s, scopes[s]]; }), draft.scope));
        html += field('盈利率下界（%）', input('low', draft.low, 'number', 'step="any" required')) + field('盈利率上界（%）', input('high', draft.high, 'number', 'step="any" required'));
        html += field('最低有效结算回合数', input('minimumRounds', draft.minimumRounds == null ? lib().minimumRounds : draft.minimumRounds, 'number', 'min="1" step="1" required')) + field('最低有效押注金额', input('minimumStake', draft.minimumStake == null ? lib().minimumStake : draft.minimumStake, 'number', 'min="0.01" step="any" required'));
        ['down', 'normal', 'up'].forEach(function (name, i) { html += field(['下调档 RTP 方案', '正常档 RTP 方案', '上调档 RTP 方案'][i], select(name, [['', '请选择方案']].concat(plans().map(function (p) { return [p.id, p.id + ' · ' + p.name + ' · ' + p.target + '%']; })), draft[name])); });
        html += field('个人调控', select('personal', [['true', '开启'], ['false', '关闭']], String(draft.personal)));
        html += field('适用游戏', checks('gameIds', api.catalog.games.filter(function (g) { return lib().gameIds.indexOf(g.id) >= 0; }).map(function (g) { return [g.id, g.name]; }), draft.gameIds || []), true);
      } else if (kind === 'bindings') {
        html += field('点控策略（ID · 名称 · 模板）', select('scriptId', [['', '请选择已启用的适用策略']].concat(api.getState().scripts.filter(applicable).map(function (s) { return [s.id, s.id + ' · ' + s.name + ' · ' + (templates[s.type] || s.type)]; })), draft.scriptId), true);
      } else {
        html += field('已关联盘口', select('marketId', markets().map(function (m) { return [m.id, m.name + ' · ' + m.currency]; }), draft.marketId));
        html += field('累充金额下限（含）', input('start', draft.start, 'number', 'min="0" step="any" required')) + field('累充金额上限（不含；末档可空）', input('end', draft.end, 'number', 'min="0" step="any"'));
        if (kind === 'wins') html += field('档位加成比例（%）', input('bonus', draft.bonus, 'number', 'min="0" step="any" required'));
        else {
          html += field('持续回合数下限', input('roundMin', draft.roundMin, 'number', 'min="1" step="1" required')) + field('持续回合数上限', input('roundMax', draft.roundMax, 'number', 'min="1" step="1" required'));
          html += field('正偏离下调目标 RTP 下限（%）', input('targetFloor', draft.targetFloor, 'number', 'min="0" step="any" required')) + field('负偏离最大上调（百分点）', input('maxUp', draft.maxUp, 'number', 'min="0" step="any" required'));
          html += '<section class="gr-set gr-wide"><div class="gr-set-head"><strong>本充值区间的 RTP 偏离档位</strong>' + button('新增档位', 'data-gr-band-add') + '</div><div class="cl-table-wrap"><table class="cl-table"><thead><tr><th>偏离下限（含）</th><th>偏离上限（不含）</th><th>调整幅度（百分点）</th><th>操作</th></tr></thead><tbody data-gr-bands>' + (draft.bands || []).map(bandHtml).join('') + '</tbody></table></div><p class="gr-note">每档独立配置非负调整幅度；偏离值为 0 时不调整。</p></section>';
        }
      }
      html += '</div>';
      api.openDialog((existing ? '编辑' : '新增') + titles[kind], html, { wide: true, submitLabel: '保存', closeLabel: '取消', onCancel: show, onOpen: function (form) {
        var add = form.querySelector('[data-gr-band-add]');
        if (add) add.addEventListener('click', function () { form.querySelector('[data-gr-bands]').insertAdjacentHTML('beforeend', bandHtml({ low: 0, high: 10, adjust: 5 })); });
        var bands = form.querySelector('[data-gr-bands]');
        if (bands) bands.addEventListener('click', function (e) { var b = e.target.closest('[data-gr-band-remove]'); if (b) b.closest('[data-gr-band]').remove(); });
      }, onSubmit: function (form) {
        var result = read(form, draft); if (typeof result === 'string') return result;
        var all = rows(), index = all.findIndex(function (r) { return r.id === id; }); if (index < 0) all.push(result); else all[index] = result;
        if (kind === 'labels') all.sort(function (a, b) { return a.order - b.order; });
        var err = save(all, existing ? '编辑' : '新增', result); if (err) return err;
        query = ''; statusFilter = ''; if (result.marketId) market = result.marketId; show(); return false;
      } });
    }
    function bandHtml(b) { return '<tr data-gr-band><td>' + input('bandLow', b.low, 'number', 'aria-label="偏离下限（含）" step="any" required') + '</td><td>' + input('bandHigh', b.high, 'number', 'aria-label="偏离上限（不含）" step="any" required') + '</td><td>' + input('bandAdjust', b.adjust, 'number', 'aria-label="调整幅度（百分点）" min="0" step="any" required') + '</td><td>' + button('移除', 'data-gr-band-remove', 'cl-link cl-link-danger') + '</td></tr>'; }
    function read(form, draft) {
      function value(n) { return form.elements[n].value.trim(); }
      function num(n) { return value(n) === '' ? NaN : Number(value(n)); }
      function checked(n) { return Array.from(form.querySelectorAll('input[name="' + n + '"]:checked')).map(function (e) { return e.value; }); }
      var r = clone(draft), others = rows().filter(function (v) { return v.id !== r.id; });
      if (kind !== 'wins') { r.name = value('name'); r.status = value('status'); if (!r.name) return '请输入配置名称。'; }
      if (kind === 'labels' || kind === 'bindings') { r.tags = checked('tags'); delete r.tag; if (!r.tags.length || r.tags.some(function (t) { return api.catalog.tags.indexOf(t) < 0; })) return '请至少选择一个有效用户标签。'; }
      if (kind === 'labels') {
        r.order = num('order'); r.scope = value('scope'); r.low = num('low'); r.high = num('high'); r.personal = value('personal') === 'true'; r.gameIds = checked('gameIds');
        if (!Number.isInteger(r.order) || r.order < 1 || others.some(function (v) { return v.order === r.order; })) return '匹配顺序必须为不重复的正整数。';
        if (!Number.isFinite(r.low) || !Number.isFinite(r.high) || r.low >= r.high) return '盈利率下界必须小于上界，允许负值。';
        r.minimumRounds = num('minimumRounds'); r.minimumStake = num('minimumStake');
        if (!Number.isInteger(r.minimumRounds) || r.minimumRounds <= 0 || !Number.isFinite(r.minimumStake) || r.minimumStake <= 0) return '最低有效结算回合数须为正整数，最低有效押注金额须大于 0。';
        if (!r.gameIds.length || r.gameIds.some(function (g) { return lib().gameIds.indexOf(g) < 0; })) return '请至少选择一个策略库内的适用游戏。';
        var chosen = []; ['down', 'normal', 'up'].forEach(function (n) { r[n] = value(n); chosen.push(plans().find(function (p) { return p.id === r[n] && r.gameIds.every(function (g) { return p.gameIds.indexOf(g) >= 0; }); })); });
        if (chosen.some(function (p) { return !p; })) return '三档均须选择币种和游戏范围匹配的 RTP 方案。';
        if (!(Number(chosen[0].target) <= Number(chosen[1].target) && Number(chosen[1].target) <= Number(chosen[2].target))) return '方案目标 RTP 必须满足：下调档 ≤ 正常档 ≤ 上调档。';
      } else if (kind === 'bindings') {
        r.scriptId = value('scriptId'); var script = api.getState().scripts.find(function (s) { return s.id === r.scriptId; });
        if (!script || !applicable(script)) return '请选择已启用且匹配策略库盘口和币种的点控策略。';
        if (others.some(function (v) { return v.scriptId === r.scriptId && v.tags && v.tags.some(function (t) { return r.tags.indexOf(t) >= 0; }); })) return '同一策略与用户标签已有绑定，请编辑已有绑定。';
      } else {
        r.marketId = value('marketId'); r.currency = lib().currency; r.start = num('start'); r.end = value('end') === '' ? null : num('end');
        if (!markets().some(function (m) { return m.id === r.marketId; })) return '请选择当前策略库已关联的同币种盘口。';
        if (!Number.isFinite(r.start) || r.start < 0 || (r.end !== null && (!Number.isFinite(r.end) || r.end <= r.start))) return '累充区间下限须为非负数，且上限必须大于下限。';
        if (others.some(function (v) { return v.marketId === r.marketId && r.start < (v.end == null ? Infinity : v.end) && v.start < (r.end == null ? Infinity : r.end); })) return '该盘口的累充区间重叠；区间应含下限、不含上限，只有末档可无上限。';
        if (kind === 'wins') { r.bonus = num('bonus'); if (!Number.isFinite(r.bonus) || r.bonus < 0) return '档位加成比例必须为非负数。'; }
        else {
          r.roundMin = num('roundMin'); r.roundMax = num('roundMax'); r.targetFloor = num('targetFloor'); r.maxUp = num('maxUp');
          if (!Number.isInteger(r.roundMin) || r.roundMin < 1 || !Number.isInteger(r.roundMax) || r.roundMax < r.roundMin) return '持续回合数必须为正整数，且上限不小于下限。';
          if (!Number.isFinite(r.targetFloor) || r.targetFloor < 0 || !Number.isFinite(r.maxUp) || r.maxUp < 0) return '目标 RTP 下限与最大上调幅度须为有限非负数。';
          r.bands = Array.from(form.querySelectorAll('[data-gr-band]')).map(function (el) { function n(s) { var v = el.querySelector('[name="' + s + '"]').value.trim(); return v === '' ? NaN : Number(v); } return { low: n('bandLow'), high: n('bandHigh'), adjust: n('bandAdjust') }; });
          if (!r.bands.length) return '请至少配置一条偏离档位。';
          if (r.bands.some(function (b) { return !Number.isFinite(b.low) || !Number.isFinite(b.high) || b.low >= b.high || !Number.isFinite(b.adjust) || b.adjust < 0; })) return '偏离区间须为有限数且下限小于上限，调整幅度须为非负数。';
          r.bands.sort(function (a, b) { return a.low - b.low; });
          if (r.bands.some(function (b, i) { return i > 0 && b.low < r.bands[i - 1].high; })) return '同一累充区间内的 RTP 偏离档位不能重叠。';
        }
      }
      return r;
    }
    show();
  }
  window.gameRiskLibraryConfig = { open: open };
}());
