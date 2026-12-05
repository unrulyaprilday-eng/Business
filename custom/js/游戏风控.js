(function () {
  'use strict';

  const storageKey = 'business.game-risk-control.v1';
  const catalog = {
    markets: [
      { id: 'A', name: '盘口A', currency: 'BRL' }, { id: 'B', name: '盘口B', currency: 'BRL' },
      { id: 'C', name: '盘口C', currency: 'BRL' }, { id: 'D', name: '盘口D', currency: 'BRL' },
      { id: 'P', name: '盘口PH', currency: 'PHP' }
    ],
    games: [
      { id: 'G-101', name: '发财虎', vendor: '复刻游戏', eligible: true },
      { id: 'G-102', name: '野狼黄金', vendor: '复刻游戏', eligible: true },
      { id: 'G-103', name: '彩虹矿场', vendor: '星河游戏', eligible: true },
      { id: 'G-104', name: '幸运转轮', vendor: '星河游戏', eligible: true },
      { id: 'G-105', name: '森林宝藏', vendor: '三方游戏', eligible: false }
    ],
    tags: ['首充用户', '新注册用户', '活跃用户', '召回用户', '大R标签', '普通用户']
  };
  const currencies = ['BRL', 'PHP'];
  const states = [['enabled', '启用'], ['disabled', '停用']];
  const templates = {
    miss: '连续不中后必中', ratio: '低投充比兜底', profit: '连续盈利天数', loss: '连续亏损天数', inactive: '未充值天数'
  };
  const compare = [['gte', '大于等于'], ['gt', '大于'], ['eq', '等于'], ['lt', '小于'], ['lte', '小于等于']];
  const units = [['multiplier', '倍率'], ['amount', '金额']];
  const defaultLimits = { betMin: 1, betMax: 20, limitMultiplier: 20, limitAmount: 200 };
  const awardLimits = { windowHours: 24, maxAwards: 1, cooldown: 8 };
  const templateDefaults = {
    miss: { ...awardLimits, nMin: 20, nMax: 20, rewardUnit: 'multiplier', rewardMin: 1, rewardMax: 4 },
    ratio: { ...awardLimits, ratio: 50, balanceUnit: 'percent', balance: 10, rewardMin: 5, rewardMax: 15 },
    profit: { comparison: 'gte', days: 3, plan: 'RTP-002', rounds: 20 },
    loss: { comparison: 'gte', days: 3, plan: 'RTP-004', rounds: 20 },
    inactive: { comparison: 'gte', days: 7, paidPlan: 'RTP-001', unpaidPlan: 'RTP-002', paidComparison: 'gte', paidAmount: 10, unpaidComparison: 'eq', unpaidAmount: 0, dailyRounds: 10, rewardUnit: 'amount', jackpot: 30 }
  };
  const sample = {
    counters: { libraries: 3, scripts: 5, audit: 3 },
    libraries: [
      { id: 'RK-001', name: '巴西主策略库', currency: 'BRL', status: 'enabled', marketIds: ['A', 'B'], gameIds: ['G-101', 'G-102', 'G-103'], fallback: 'RTP-001', low: 3, high: 6.5, minimumRounds: 50, minimumStake: 500, version: 2,
        config: {
          labels: { rows: [
            { id: 'LBL-001', name: '首充与新客', tags: ['首充用户', '新注册用户'], order: 1, scope: 'independent', status: 'enabled', gameIds: ['G-101', 'G-102'], low: 3, high: 6.5, minimumRounds: 50, minimumStake: 500, down: 'RTP-002', normal: 'RTP-001', up: 'RTP-004', personal: true },
            { id: 'LBL-002', name: '大R集群', tags: ['大R标签'], order: 2, scope: 'vip', status: 'enabled', gameIds: ['G-101', 'G-102', 'G-103'], low: 2, high: 5.5, minimumRounds: 20, minimumStake: 800, down: 'RTP-002', normal: 'RTP-001', up: 'RTP-004', personal: false }
          ] },
          bindings: { rows: [{ id: 'BND-001', name: '活跃用户保障', tags: ['活跃用户'], scriptId: 'PC-001', status: 'enabled' }] },
          wins: { rows: [
            { id: 'WIN-001', marketId: 'A', currency: 'BRL', start: 0, end: 100, bonus: 30 },
            { id: 'WIN-002', marketId: 'A', currency: 'BRL', start: 100, end: null, bonus: 50 }
          ] },
          dynamic: { rows: [
            { id: 'DYN-001', name: '首档偏离调控', marketId: 'A', currency: 'BRL', status: 'enabled', start: 0, end: 100, roundMin: 10, roundMax: 20, targetFloor: 80, maxUp: 4,
              bands: [{ low: -20, high: 0, adjust: 3 }, { low: 0, high: 30, adjust: 2 }] }
          ] }
        } },
      { id: 'RK-002', name: '巴西体验策略库', currency: 'BRL', status: 'enabled', marketIds: ['C'], gameIds: ['G-101', 'G-104'], fallback: 'RTP-002', low: 2, high: 5, minimumRounds: 30, minimumStake: 300, version: 1, config: {} },
      { id: 'RK-003', name: '菲律宾策略库', currency: 'PHP', status: 'disabled', marketIds: ['P'], gameIds: ['G-101', 'G-103'], fallback: 'RTP-005', low: 4, high: 7, minimumRounds: 50, minimumStake: 2000, version: 1, config: {} }
    ],
    plans: [
      { id: 'RTP-001', name: '96.5% 中波动', currency: 'BRL', target: 96.5, develop: 'v1.2.0', multiplier: 50, amount: 5000, gameIds: ['G-101', 'G-102', 'G-103', 'G-104'], version: 2 },
      { id: 'RTP-002', name: '94.0% 高波动', currency: 'BRL', target: 94, develop: 'v1.0.3', multiplier: 100, amount: 5000, gameIds: ['G-101', 'G-102', 'G-103', 'G-104'], version: 1 },
      { id: 'RTP-003', name: '94.0% 低波动', currency: 'BRL', target: 94, develop: 'v1.2.0', multiplier: 30, amount: 3000, gameIds: [], version: 1 },
      { id: 'RTP-004', name: '98.0% 低波动', currency: 'BRL', target: 98, develop: 'v1.2.0', multiplier: 100, amount: 2000, gameIds: ['G-101', 'G-102', 'G-103'], version: 1 },
      { id: 'RTP-005', name: '96.5% 中波动', currency: 'PHP', target: 96.5, develop: 'v1.2.0', multiplier: 50, amount: 20000, gameIds: ['G-101', 'G-103'], version: 1 }
    ],
    scripts: [
      { id: 'PC-001', name: '连续不中 · 活跃用户', type: 'miss', currency: 'BRL', marketId: 'A', status: 'enabled', version: 1 },
      { id: 'PC-002', name: '低投充比 · 首充用户', type: 'ratio', currency: 'BRL', marketId: '', status: 'enabled', version: 1 },
      { id: 'PC-003', name: '连续盈利 · 活跃用户', type: 'profit', currency: 'BRL', marketId: '', status: 'enabled', version: 1 },
      { id: 'PC-004', name: '连续亏损 · 活跃用户', type: 'loss', currency: 'BRL', marketId: '', status: 'disabled', version: 1 },
      { id: 'PC-005', name: '未充值 · 召回用户', type: 'inactive', currency: 'BRL', marketId: 'C', status: 'enabled', version: 1 }
    ].map((row) => ({ ...row, params: { ...defaultLimits, ...templateDefaults[row.type] } })),
    audit: [
      { id: 'LOG-003', time: '2026-11-12 14:25:00', operator: 'OP-010', object: 'RTP-001', action: '关联游戏', before: '发财虎、野狼黄金、彩虹矿场', after: '发财虎、野狼黄金、彩虹矿场、幸运转轮', market: '', currency: 'BRL', version: 'v2', status: '保存成功', effective: '保存后的下一次新押注', firstApplied: '2026-11-12 14:25:21' },
      { id: 'LOG-002', time: '2026-11-12 14:22:00', operator: 'OP-010', object: '巴西主策略库 / RK-001', action: '编辑基础配置', before: '盈利率 [3%, 6.5%)', after: '盈利率 [7%, 6.5%)', market: 'A', currency: 'BRL', version: 'v2', status: '保存失败', reason: '盈利率下限必须小于上限' },
      { id: 'LOG-001', time: '2026-11-12 14:20:00', operator: 'OP-010', object: 'RTP-001', action: '编辑方案上限', before: '倍率 40，金额 5,000.00', after: '倍率 50，金额 5,000.00', market: 'A', currency: 'BRL', version: 'v1', status: '保存成功', effective: '保存后的下一次新押注', firstApplied: '2026-11-12 14:20:04' }
    ]
  };

  function h(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  }

  const money = new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const clock = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', dateStyle: 'short', timeStyle: 'medium', hourCycle: 'h23' });
  const percent = (value) => `${Number(value).toFixed(2)}%`;
  const stateText = (status) => status === 'enabled' ? '启用' : '停用';
  const marketName = (id) => catalog.markets.find((row) => row.id === id)?.name || '';
  const gameNames = (ids) => catalog.games.filter((row) => ids.includes(row.id)).map((row) => row.name);
  const contains = (value, query) => value.toLowerCase().includes(query.trim().toLowerCase());
  const clone = (value) => JSON.parse(JSON.stringify(value));
  const makeId = (prefix, serial) => `${prefix}-${String(serial).padStart(3, '0')}`;
  const idFor = (next, key, prefix) => makeId(prefix, ++next.counters[key]);
  const configKeys = ['libraries', 'plans', 'scripts'];
  const startupStorage = () => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(storageKey));
      if (saved && saved.counters && [...configKeys, 'audit'].every((key) => Array.isArray(saved[key]))) return saved;
    } catch (_) { /* The initial examples are available even when storage is unavailable. */ }
    return clone(sample);
  };

  function options(values, current) {
    return values.map((value) => {
      const [id, name] = Array.isArray(value) ? value : [value, value];
      return `<option value="${h(id)}"${String(id) === String(current) ? ' selected' : ''}>${h(name)}</option>`;
    }).join('');
  }

  function select(name, values, current, attrs = '') {
    return `<select class="cl-select" name="${name}" ${attrs}>${options(values, current)}</select>`;
  }

  function input(name, value, attrs = '') {
    return `<input class="cl-input" name="${name}" value="${h(value)}" ${attrs}>`;
  }

  function field(label, control, wide = false) {
    return `<label class="cl-form-field${wide ? ' gr-wide' : ''}"><span>${h(label)}</span>${control}</label>`;
  }

  function filterField(label, control) {
    return `<label class="cl-filter-field"><span>${h(label)}</span>${control}</label>`;
  }

  function defList(items) {
    return `<dl class="gr-deets">${items.map(([term, description]) => `<dt>${h(term)}</dt><dd>${h(description || '—')}</dd>`).join('')}</dl>`;
  }

  function status(value) {
    return `<span class="cl-status cl-status-${value === 'enabled' ? 'success' : 'muted'}">${stateText(value)}</span>`;
  }

  const action = (label, key, id, style = 'cl-link') => `<button type="button" class="${style}" data-gr-action="${key}" data-gr-id="${h(id)}">${h(label)}</button>`;
  const noResults = '<p class="gr-empty">没有符合条件的记录，请调整筛选条件。</p>';
  const readOnlyField = (label, value) => `<div class="cl-form-field"><span>${h(label)}</span><span class="gr-readonly-value">${h(value)}</span></div>`;

  function statusControl(value) {
    const enabled = value === 'enabled';
    return `<input type="hidden" name="status" form="gr-dialog-form" value="${h(value)}" data-gr-draft-status><button class="cl-switch-button${enabled ? ' is-on' : ''}" type="button" aria-label="启用状态" aria-pressed="${enabled}" data-gr-status-switch></button><span data-gr-status-text>${stateText(value)}</span>`;
  }

  function table(columns, rows) {
    return `<div class="cl-table-wrap gr-table-wrap"><table class="cl-table gr-table"><thead><tr>${columns.map((column, i) => `<th scope="col"${i === columns.length - 1 ? ' class="gr-operation"' : ''}>${h(column)}</th>`).join('')}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((cell, i) => `<td${i === row.length - 1 ? ' class="gr-operation"' : ''}>${cell}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${columns.length}">${noResults}</td></tr>`}</tbody></table></div>`;
  }

  function filterForm(key, fields, extraActions = '') {
    return `<form class="cl-filter-bar gr-filter${key === 'libraries' ? ' gr-filter-surface' : ''}" data-gr-filter="${key}">${fields}<div class="cl-filter-actions"><button class="cl-btn cl-btn-primary" type="submit">查询</button><button class="cl-btn" type="button" data-gr-action="reset">重置</button>${extraActions}</div></form>`;
  }

  function header(title, caption, buttons = '') {
    return `<header class="gr-view-head"><div><h2>${h(title)}</h2>${caption ? `<p class="gr-note">${h(caption)}</p>` : ''}</div>${buttons ? `<div class="gr-actions">${buttons}</div>` : ''}</header>`;
  }

  function pageOf(items, page) {
    const totalPages = Math.max(1, Math.ceil(items.length / page.size));
    const current = page.number = Math.min(totalPages, Math.max(1, page.number));
    return {
      items: items.slice((current - 1) * page.size, current * page.size),
      footer: `<footer class="cl-pagination gr-list-pagination" aria-label="分页"><span>共 ${items.length} 条</span><select class="cl-select" data-gr-page-size aria-label="每页条数">${options([20, 50, 100].map((size) => [size, `${size} 条/页`]), page.size)}</select><button type="button" class="cl-btn cl-page-btn" data-gr-action="previous-page"${current === 1 ? ' disabled' : ''}>上一页</button><span class="cl-btn cl-btn-primary cl-page-btn" aria-current="page" aria-label="第 ${current} 页，共 ${totalPages} 页">${current}</span><button type="button" class="cl-btn cl-page-btn" data-gr-action="next-page"${current === totalPages ? ' disabled' : ''}>下一页</button></footer>`
    };
  }

  function init() {
    const root = document.querySelector('[data-gr-root]');
    if (!root || root.dataset.grReady) return;
    const dialog = document.getElementById('gr-dialog');
    const form = document.getElementById('gr-dialog-form');
    const modalTitle = document.getElementById('gr-dialog-title');
    const modalTools = document.getElementById('gr-dialog-tools');
    const modalBody = document.getElementById('gr-dialog-body');
    const modalError = document.getElementById('gr-dialog-error');
    const modalSave = document.getElementById('gr-dialog-save');
    const modalCancel = document.getElementById('gr-dialog-cancel');
    const notice = document.getElementById('gr-notice');
    const modalCard = dialog?.querySelector('.gr-modal');
    const navItems = Array.from(root.querySelectorAll('[data-gr-view]'));
    const panels = new Map(Array.from(root.querySelectorAll('[data-gr-panel]'), (node) => [node.dataset.grPanel, node]));
    if (!dialog || !form || !modalTitle || !modalTools || !modalBody || !modalError || !modalSave || !modalCancel || !notice || !modalCard || !panels.has('libraries') || !navItems.length) return;
    root.dataset.grReady = 'true';

    let model = startupStorage();
    let currentView = 'libraries';
    let currentMode = '';
    let modalOptions = null;
    let returnFocus = null;
    let noticeTimer;
    const defaults = { libraries: { currency: '', status: '' }, plans: { q: '', currency: '' }, scripts: { q: '', status: '' } };
    const filters = clone(defaults);
    const pages = Object.fromEntries(Object.keys(defaults).map((key) => [key, { number: 1, size: 50 }]));

    function notify(message) {
      window.clearTimeout(noticeTimer);
      notice.hidden = false;
      notice.textContent = message;
      noticeTimer = window.setTimeout(() => { notice.hidden = true; }, 3000);
    }

    function update(mutate, meta) {
      let next;
      try {
        next = clone(model);
        mutate(next);
        if (meta) {
          const snapshots = configKeys.flatMap((kind) => {
            const previous = new Map(model[kind].map((row) => [row.id, row]));
            const changes = next[kind].flatMap((row) => {
              const before = previous.get(row.id) || null;
              previous.delete(row.id);
              return JSON.stringify(before) === JSON.stringify(row) ? [] : [{ before, after: row }];
            });
            return changes.concat(Array.from(previous.values(), (before) => ({ before, after: null })));
          });
          next.audit.unshift({ market: '', currency: '', version: '', reason: '', ...meta, id: idFor(next, 'audit', 'LOG'), time: clock.format(new Date()), operator: 'OP-010', status: '保存成功', effective: '保存后的下一次新押注', snapshots });
        }
        window.localStorage.setItem(storageKey, JSON.stringify(next));
      } catch (_) {
        return '保存失败：浏览器未能保存配置。请检查本地存储后重试。';
      }
      model = next;
      renderActive();
      notify('保存成功');
      return '';
    }

    function openDialog(title, body, opts = {}) {
      if (dialog.hidden) {
        const trigger = document.activeElement;
        returnFocus = trigger instanceof HTMLElement ? { element: trigger, id: trigger.dataset.grId, action: trigger.dataset.grAction } : null;
      }
      modalOptions = opts;
      modalTitle.textContent = title;
      modalTools.innerHTML = opts.head || '';
      modalTools.hidden = !opts.head;
      modalBody.innerHTML = body;
      modalBody.scrollTop = 0;
      modalError.textContent = '';
      modalError.hidden = true;
      modalSave.hidden = !opts.onSubmit;
      modalSave.textContent = opts.submitLabel || '保存';
      modalCancel.textContent = opts.closeLabel || (opts.onSubmit ? '取消' : '关闭');
      modalCard.classList.toggle('gr-modal-wide', Boolean(opts.wide));
      modalCard.classList.toggle('gr-modal-form', Boolean(opts.formLayout));
      dialog.hidden = false;
      document.body.classList.add('cl-modal-open');
      if (opts.onOpen) opts.onOpen(form);
      dialog.querySelector('[data-gr-autofocus]')?.focus();
      if (!dialog.contains(document.activeElement)) modalCancel.focus();
    }

    function closeDialog() {
      if (dialog.hidden) return;
      dialog.hidden = true;
      document.body.classList.remove('cl-modal-open');
      modalOptions = null;
      const focus = returnFocus?.element;
      const equivalent = returnFocus?.action && Array.from(panels.get(currentView).querySelectorAll('[data-gr-action]')).find((button) => button.dataset.grId === returnFocus.id && button.dataset.grAction === returnFocus.action);
      (focus?.isConnected ? focus : equivalent || currentNavItem())?.focus();
      returnFocus = null;
    }

    function dismissDialog() {
      if (modalOptions?.onCancel) modalOptions.onCancel();
      else closeDialog();
    }

    const api = { catalog, h, getState: () => model, update, openDialog, closeDialog, showView };
    const reports = window.gameRiskReports?.create(api);

    function currentNavItem() {
      const navMode = currentMode === 'daily' ? 'overall' : currentMode;
      return navItems.find((item) => item.dataset.grView === currentView && (currentView !== 'reports' || item.dataset.grMode === navMode));
    }

    function renderActive() {
      const panel = panels.get(currentView);
      if (!panel) return;
      if (currentView === 'libraries') panel.innerHTML = libraryPanel();
      else if (currentView === 'plans') panel.innerHTML = planPanel();
      else if (currentView === 'scripts') panel.innerHTML = scriptPanel();
      else reports?.render(currentView, panel);
    }

    function showView(key, mode) {
      if (!panels.has(key)) return;
      if (!dialog.hidden) closeDialog();
      const nextMode = key === 'reports' ? mode || currentMode || 'overall' : '';
      const changed = currentView !== key || currentMode !== nextMode;
      currentView = key;
      currentMode = nextMode;
      const activeNav = currentNavItem();
      navItems.forEach((item) => {
        item.classList.toggle('is-active', item === activeNav);
        if (item === activeNav) item.setAttribute('aria-current', 'page');
        else item.removeAttribute('aria-current');
      });
      panels.forEach((panel, id) => { panel.hidden = id !== key; });
      renderActive();
      if (changed) {
        window.scrollTo(0, 0);
        activeNav?.focus({ preventScroll: true });
      }
    }

    function libraryPanel() {
      const f = filters.libraries;
      const match = model.libraries.filter((library) => (!f.currency || library.currency === f.currency) && (!f.status || library.status === f.status));
      const buttons = action('风控日报', 'daily', '', 'cl-btn') + action('＋ 新增风控策略库', 'new-library', '', 'cl-btn cl-btn-primary');
      const page = pageOf(match, pages.libraries);
      return filterForm('libraries', filterField('币种', select('currency', [['', '全部币种'], ...currencies], f.currency)) + filterField('开启状态', select('status', [['', '全部状态'], ...states], f.status))) +
        `<div class="gr-surface">${header('风控策略库', '', buttons)}${match.length ? `<div class="gr-cards">${page.items.map(libraryCard).join('')}</div>` : noResults}${page.footer}</div>`;
    }

    function libraryCard(library) {
      const plan = model.plans.find((row) => row.id === library.fallback);
      const matchedTags = Array.from(new Set((library.config?.labels?.rows || []).filter((row) => row.status === 'enabled').flatMap((row) => row.tags || [row.tag]).filter(Boolean)));
      const markets = library.marketIds.map(marketName);
      return `<article class="gr-card gr-library-card"><header class="gr-card-head"><div class="gr-library-identity"><h3>${h(library.name)}</h3>${status(library.status)}</div>${action('修改配置', 'edit-library', library.id, 'cl-btn')}</header>` +
        `<div class="gr-library-meta"><span class="gr-code">${h(library.id)} · v${library.version}</span><span>用户标签：${h(matchedTags.join('、') || '未配置')}</span></div>` +
        `<div class="gr-library-body">${defList([
          ['币种', library.currency], ['基础兜底 RTP', plan ? `${plan.name} · ${plan.multiplier}× / ${money.format(plan.amount)}` : '未配置'],
          ['盈利率区间', `[${percent(library.low)}, ${percent(library.high)})`],
          ['生效游戏', gameNames(library.gameIds).join('、')], ['关联盘口', markets.length ? `${markets.length} 个：${markets.join('、')}` : '未关联']
        ])}<div class="gr-library-actions">${action('游戏RTP策略调控', 'labels', library.id, 'cl-btn')}${action('个人剧本调控', 'bindings', library.id, 'cl-btn')}${action('个人RTP动态调控', 'dynamic', library.id, 'cl-btn')}${action('编辑关联盘口', 'link-markets', library.id, 'cl-btn')}${action('个人赢金上限', 'wins', library.id, 'cl-btn cl-btn-primary')}${action('删除风控策略库', 'delete-library', library.id, 'cl-btn gr-delete-button')}</div></div>` +
        `<div class="gr-library-meta gr-library-foot"><span>样本门槛：${h(library.minimumRounds)} 回合 / ${money.format(library.minimumStake)}</span>${action('查看日报', 'daily', library.id)}</div></article>`;
    }

    function planPanel() {
      const f = filters.plans;
      const rows = model.plans.filter((plan) => (!f.currency || plan.currency === f.currency) && contains(`${plan.id} ${plan.name}`, f.q)).map((plan) => [
        h(plan.id), h(plan.name), percent(plan.target), h(plan.develop), `v${plan.version}`, h(plan.currency), `${plan.multiplier}×`, money.format(plan.amount), plan.gameIds.length ? `<span class="cl-status cl-status-success">已关联 ${plan.gameIds.length} 个</span>` : '<span class="cl-status cl-status-warning">未关联</span>',
        `<span class="cl-row-actions">${action('编辑上限', 'edit-plan', plan.id)}${action('关联游戏', 'link-games', plan.id)}</span>`
      ]);
      const page = pageOf(rows, pages.plans);
      return `<div class="gr-surface">${header('RTP方案管理')}${filterForm('plans', filterField('方案名称', input('q', f.q, 'placeholder="方案 ID 或名称"')) + filterField('币种', select('currency', [['', '全部币种'], ...currencies], f.currency)))}${
        table(['方案 ID', 'RTP方案名称', '目标 RTP', '开发配置版本', '上限版本', '币种', '倍率上限', '中奖金额上限', '关联状态', '操作'], page.items)
      }${page.footer}<p class="gr-note">单回合同时受倍率上限和金额上限约束；方案只能用于已关联且存在可用开发配置的游戏。</p></div>`;
    }

    function triggerText(script) {
      const p = script.params;
      if (script.type === 'miss') return `连续 ${p.nMin === p.nMax ? p.nMin : `${p.nMin}–${p.nMax}`} 次不中`;
      if (script.type === 'ratio') return `投充比低于 ${p.ratio}% 且满足低余额门槛`;
      return `${templates[script.type]} ${compare.find(([id]) => id === p.comparison)?.[1] || ''} ${p.days} 天`;
    }

    function executionText(script) {
      const p = script.params;
      if (script.type === 'miss') return `奖励 ${p.rewardMin}–${p.rewardMax}${p.rewardUnit === 'multiplier' ? ' 倍' : `（${script.currency}）`}`;
      if (script.type === 'ratio') return `最近成功充值的 ${p.rewardMin}%–${p.rewardMax}%`;
      if (script.type === 'inactive') return `已充 ${p.paidPlan} / 未充 ${p.unpaidPlan}`;
      return `${p.plan} / ${p.rounds} 回合`;
    }

    function scriptPanel() {
      const f = filters.scripts;
      const rows = model.scripts.filter((script) => (!f.status || script.status === f.status) && contains(`${script.id} ${script.name}`, f.q)).map((script) => [
        h(script.id), h(script.name), h(templates[script.type]), h(triggerText(script)), h(executionText(script)), h(script.currency), h(marketName(script.marketId) || '同币种全部盘口'), `v${script.version}`, status(script.status), action('编辑', 'edit-script', script.id)
      ]);
      const page = pageOf(rows, pages.scripts);
      return `<div class="gr-surface">${header('点控策略管理')}${filterForm('scripts', filterField('策略名称', input('q', f.q, 'placeholder="策略 ID 或名称"')) + filterField('开启状态', select('status', [['', '全部状态'], ...states], f.status)), action('＋ 新增点控策略', 'new-script', '', 'cl-btn cl-btn-primary'))}${
        table(['策略配置 ID', '策略名称', '点控模板', '触发条件', '执行动作', '币种', '适用盘口', '版本', '状态', '操作'], page.items)
      }${page.footer}</div>`;
    }

    function plansFor(currency) {
      return model.plans.filter((plan) => plan.currency === currency && plan.gameIds.length).map((plan) => [plan.id, `${plan.id} · ${plan.name}`]);
    }

    function editLibrary(record) {
      const library = record || { name: '', currency: 'BRL', status: 'enabled', fallback: '', low: 3, high: 6.5, minimumRounds: 50, minimumStake: 500, gameIds: [] };
      const eligible = catalog.games.filter((game) => game.eligible);
      const gamePicker = `<div class="cl-form-field"><span>生效游戏</span><details class="gr-game-picker" data-gr-library-games><summary>${library.gameIds.length ? `已选 ${library.gameIds.length} 个游戏` : '请选择游戏'}</summary><div class="gr-inline">${eligible.map((game) => `<label class="gr-choice"><input type="checkbox" name="games" value="${game.id}"${library.gameIds.includes(game.id) ? ' checked' : ''}>${h(game.name)}</label>`).join('')}</div></details></div>`;
      const body = `<div class="gr-form-grid">${field('策略库名称', input('name', library.name, 'required maxlength="40" data-gr-autofocus'))}${field('币种', select('currency', currencies, library.currency, record ? 'disabled' : ''))}
        ${field('基础兜底 RTP 方案', select('fallback', [['', '请选择方案'], ...plansFor(library.currency)], library.fallback, 'required'), true)}
        ${field('盈利率下限（%）', input('low', library.low, 'type="number" step="0.01" required'))}${field('盈利率上限（%）', input('high', library.high, 'type="number" step="0.01" required'))}
        ${gamePicker}${readOnlyField('盈利率统计窗口（小时）', '24')}
        ${field('最低有效结算回合', input('minimumRounds', library.minimumRounds, 'type="number" step="1" min="1" required'))}${field('最低有效押注金额', input('minimumStake', library.minimumStake, 'type="number" step="0.01" min="0.01" required'))}</div>
        <p class="gr-note gr-form-note">盈利率区间包含下限、不含上限；基础兜底方案须覆盖所选游戏。停用后，新回合使用有效的基础兜底方案。</p>`;
      openDialog(record ? '修改策略库基础配置' : '新增风控策略库', body, {
        formLayout: true, head: statusControl(library.status),
        onOpen: (node) => {
          node.elements.currency.addEventListener('change', () => { node.elements.fallback.innerHTML = options([['', '请选择方案'], ...plansFor(node.elements.currency.value)], ''); });
          const picker = node.querySelector('[data-gr-library-games]');
          picker.addEventListener('change', () => {
            const count = picker.querySelectorAll('input:checked').length;
            picker.querySelector('summary').textContent = count ? `已选 ${count} 个游戏` : '请选择游戏';
          });
        },
        onSubmit: (node) => {
          const data = new FormData(node);
          const name = String(data.get('name')).trim();
          const currency = record?.currency || data.get('currency');
          const low = Number(data.get('low'));
          const high = Number(data.get('high'));
          const gameIds = data.getAll('games');
          const fallback = data.get('fallback');
          const plan = model.plans.find((item) => item.id === fallback && item.currency === currency);
          if (!name || model.libraries.some((item) => item.currency === currency && item.name === name && item.id !== record?.id)) return '请输入该币种下未使用的策略库名称。';
          if (!Number.isFinite(low) || !Number.isFinite(high) || low >= high) return '盈利率下限必须小于上限。';
          if (!gameIds.length || !plan || gameIds.some((id) => !plan.gameIds.includes(id))) return '请选择生效游戏，并选择覆盖这些游戏的兜底方案。';
          if (record?.config?.labels?.rows?.some((row) => row.gameIds?.some((id) => !gameIds.includes(id)))) return '有标签策略仍引用拟移除的游戏，请先调整游戏 RTP 策略。';
          const values = { name, currency, status: data.get('status'), fallback, low, high, gameIds, minimumRounds: Number(data.get('minimumRounds')), minimumStake: Number(data.get('minimumStake')) };
          if (record && Object.keys(values).every((key) => JSON.stringify(values[key]) === JSON.stringify(record[key]))) return '';
          const version = (record?.version || 0) + 1;
          const id = record?.id || makeId('RK', model.counters.libraries + 1);
          const summary = (value) => value ? `${value.name}；${stateText(value.status)}；兜底 ${value.fallback}；盈利率 [${percent(value.low)}, ${percent(value.high)})；样本 ${value.minimumRounds} 回合 / ${money.format(value.minimumStake)}；游戏 ${gameNames(value.gameIds).join('、')}` : '未创建';
          return update((next) => {
            if (record) Object.assign(next.libraries.find((item) => item.id === record.id), values, { version });
            else next.libraries.push({ ...values, id: idFor(next, 'libraries', 'RK'), marketIds: [], config: {}, version });
          }, { object: `${record?.name || name} / ${id}`, action: record ? '编辑基础配置' : '新增策略库', before: summary(record), after: summary(values), market: record?.marketIds.join(',') || '', currency, version: `v${version}` });
        }
      });
    }

    function linkMarkets(record) {
      const markets = catalog.markets.filter((market) => market.currency === record.currency);
      const draft = new Set(record.marketIds);
      const ownerOf = (id) => model.libraries.find((item) => item.id !== record.id && item.marketIds.includes(id));
      const pane = (side, label) => `<section class="gr-transfer-pane"><h3>${h(label)}</h3><label class="cl-filter-field"><span class="gr-sr-only">搜索${h(label)}</span>${input(`${side}Search`, '', `type="search" placeholder="输入盘口 ID 或名称"${side === 'available' ? ' data-gr-autofocus' : ''}`)}</label><div data-gr-market-list="${side}"></div></section>`;
      openDialog(`编辑关联盘口 · ${record.name}`, `<div class="gr-transfer" data-gr-market-transfer>${pane('available', `盘口 / 当前策略库（${record.currency}）`)}<div class="gr-transfer-controls"><button class="cl-btn cl-btn-primary" type="button" data-gr-move="add" disabled>添加 →</button><button class="cl-btn" type="button" data-gr-move="remove" disabled>← 移除</button></div>${pane('selected', '已选择盘口 / 当前策略库')}</div><p class="gr-note gr-form-note">同一个盘口只可归属一个同币种策略库。保存后，下次新押注使用新配置；已受理回合继续使用原配置。</p>`, {
        wide: true,
        onOpen: (node) => {
          const transfer = node.querySelector('[data-gr-market-transfer]');
          const sides = ['available', 'selected'];
          const lists = Object.fromEntries(sides.map((side) => [side, transfer.querySelector(`[data-gr-market-list="${side}"]`)]));
          const moves = { available: transfer.querySelector('[data-gr-move="add"]'), selected: transfer.querySelector('[data-gr-move="remove"]') };
          function renderList(side) {
            const search = node.elements[`${side}Search`].value;
            const visible = markets.filter((market) => (side === 'available' || draft.has(market.id)) && contains(`${market.id} ${market.name}`, search));
            const rows = visible.map((market) => {
              const owner = ownerOf(market.id);
              const locked = side === 'available' && (owner || draft.has(market.id));
              const association = owner ? owner.name : record.marketIds.includes(market.id) ? record.name : '未关联';
              const label = side === 'available' ? '添加' : '移除';
              return `<tr><td><input type="checkbox" value="${h(market.id)}" data-gr-pick-market aria-label="${label}${h(market.name)}"${locked ? ' disabled' : ''}></td><td>${h(market.name)} <span class="gr-code">${h(market.id)}</span></td><td>${h(association)}${side === 'available' && draft.has(market.id) ? ' · 已选择' : ''}</td></tr>`;
            });
            lists[side].innerHTML = `<div class="cl-table-wrap gr-table-wrap"><table class="cl-table gr-table"><thead><tr><th scope="col">选择</th><th scope="col">盘口</th><th scope="col">当前归属</th></tr></thead><tbody>${rows.join('') || '<tr><td colspan="3">没有匹配的盘口</td></tr>'}</tbody></table></div>`;
            moves[side].disabled = true;
          }
          sides.forEach((side) => {
            const search = node.elements[`${side}Search`];
            search.addEventListener('input', () => renderList(side));
            search.addEventListener('keydown', (event) => { if (event.key === 'Enter') event.preventDefault(); });
            lists[side].addEventListener('change', () => { moves[side].disabled = !lists[side].querySelector('[data-gr-pick-market]:checked'); });
            moves[side].addEventListener('click', () => {
              lists[side].querySelectorAll('[data-gr-pick-market]:checked').forEach((row) => {
                if (side === 'available') draft.add(row.value);
                else draft.delete(row.value);
              });
              sides.forEach(renderList);
              search.focus();
            });
            renderList(side);
          });
        },
        onSubmit: () => {
          const marketIds = markets.filter((market) => draft.has(market.id)).map((market) => market.id);
          if (marketIds.some((id) => !markets.some((market) => market.id === id) || model.libraries.some((item) => item.id !== record.id && item.marketIds.includes(id)))) return '盘口归属已变化，请重新选择。';
          if (marketIds.join() === record.marketIds.join()) return '';
          const version = record.version + 1;
          return update((next) => Object.assign(next.libraries.find((item) => item.id === record.id), { marketIds, version }),
            { object: `${record.name} / ${record.id}`, action: '关联盘口', before: record.marketIds.map(marketName).join('、') || '未关联', after: marketIds.map(marketName).join('、') || '未关联', market: Array.from(new Set([...record.marketIds, ...marketIds])).join(','), currency: record.currency, version: `v${version}` });
        }
      });
    }

    function deleteLibrary(record) {
      if (record.marketIds.length) {
        openDialog('无法删除策略库', `<p>${h(record.name)} 还有 ${record.marketIds.length} 个关联盘口。请先解除全部关联。</p>`);
        return;
      }
      openDialog('删除风控策略库', `<p>确定删除「${h(record.name)}」？历史配置和回合记录将继续保留。</p>`, {
        submitLabel: '确定删除', onSubmit: () => update((next) => { next.libraries = next.libraries.filter((item) => item.id !== record.id); },
          { object: `${record.name} / ${record.id}`, action: '删除策略库', before: `${record.name}；${stateText(record.status)}；兜底 ${record.fallback}`, after: '已删除', currency: record.currency, version: `v${record.version}` })
      });
    }

    function editPlan(plan) {
      openDialog('编辑 RTP 方案上限', `<div class="gr-form-grid">${readOnlyField('方案 ID', plan.id)}${readOnlyField('RTP 方案', plan.name)}${readOnlyField('目标 RTP', percent(plan.target))}${readOnlyField('开发配置版本', plan.develop)}${field('倍率上限（×）', input('multiplier', plan.multiplier, 'type="number" min="1" step="1" required data-gr-autofocus'))}${field(`中奖金额上限（${plan.currency}）`, input('amount', plan.amount, 'type="number" min="0.01" step="0.01" required'))}</div><p class="gr-note gr-form-note">单回合有效金额上限为押注金额乘倍率上限与金额上限中的较小值。</p>`, {
        formLayout: true,
        onSubmit: (node) => {
          const multiplier = node.elements.multiplier.valueAsNumber;
          const amount = node.elements.amount.valueAsNumber;
          if (!Number.isSafeInteger(multiplier) || multiplier <= 0 || !Number.isFinite(amount) || amount <= 0) return '倍率上限须为正整数，金额上限须为正金额。';
          if (multiplier === plan.multiplier && amount === plan.amount) return '';
          const version = plan.version + 1;
          return update((next) => Object.assign(next.plans.find((row) => row.id === plan.id), { multiplier, amount, version }),
            { object: plan.id, action: '编辑方案上限', before: `倍率 ${plan.multiplier}，金额 ${money.format(plan.amount)}`, after: `倍率 ${multiplier}，金额 ${money.format(amount)}`, currency: plan.currency, version: `v${version}` });
        }
      });
    }

    function linkGames(plan) {
      const draft = new Set(plan.gameIds);
      const eligible = (game) => game.eligible && (plan.currency !== 'PHP' || ['G-101', 'G-103'].includes(game.id));
      openDialog('关联游戏', `<h3>${h(plan.id)} / ${h(plan.name)} / ${h(plan.currency)}</h3><details class="gr-set gr-link-games" open><summary>选择可关联游戏</summary><label class="cl-filter-field"><span>搜索游戏</span>${input('gameSearch', '', 'type="search" placeholder="游戏名称、ID 或厂商" data-gr-autofocus')}</label><div data-gr-game-list></div></details><p class="gr-note gr-form-note">全选只作用于当前结果。保存后从下次新押注开始使用新关联；已受理回合继续使用原配置。</p>`, {
        formLayout: true,
        onOpen: (node) => {
          const list = node.querySelector('[data-gr-game-list]');
          let visible;
          function fill() {
            const query = node.elements.gameSearch.value;
            visible = catalog.games.filter((game) => contains(`${game.name} ${game.id} ${game.vendor}`, query));
            const allowed = visible.filter(eligible);
            const checked = allowed.filter((game) => draft.has(game.id)).length;
            const body = visible.map((game) => `<tr><td>${h(game.name)} · ${h(game.id)}</td><td>${h(game.vendor)}</td><td>${eligible(game) ? h(plan.develop) : '—'}</td><td>${eligible(game) ? plan.gameIds.includes(game.id) ? '已关联' : '可关联' : '无可用开发配置'}</td><td>${h(model.plans.filter((row) => row.currency === plan.currency && row.gameIds.includes(game.id)).map((row) => row.id).join('、') || '—')}</td><td><input type="checkbox" value="${game.id}" data-gr-game aria-label="关联${h(game.name)}"${draft.has(game.id) ? ' checked' : ''}${eligible(game) ? '' : ' disabled'}></td></tr>`).join('');
            list.innerHTML = `<div class="cl-table-wrap gr-table-wrap"><table class="cl-table gr-table"><thead><tr><th scope="col">游戏 / 游戏 ID</th><th scope="col">厂商</th><th scope="col">开发配置版本</th><th scope="col">当前关联</th><th scope="col">已保存方案</th><th scope="col"><label><input type="checkbox" data-gr-all-games${allowed.length ? '' : ' disabled'}${allowed.length && checked === allowed.length ? ' checked' : ''}> 全选<span class="gr-sr-only">当前可关联游戏</span></label></th></tr></thead><tbody>${body || '<tr><td colspan="6">没有匹配游戏</td></tr>'}</tbody></table></div><p class="gr-note" aria-live="polite">已选择 ${draft.size} 个游戏</p>`;
            list.querySelector('[data-gr-all-games]').indeterminate = checked > 0 && checked < allowed.length;
          }
          list.addEventListener('change', (event) => {
            const checked = event.target.checked;
            if (event.target.matches('[data-gr-all-games]')) visible.filter(eligible).forEach((game) => checked ? draft.add(game.id) : draft.delete(game.id));
            else if (event.target.matches('[data-gr-game]')) checked ? draft.add(event.target.value) : draft.delete(event.target.value);
            const focusSelector = event.target.matches('[data-gr-all-games]') ? '[data-gr-all-games]' : `[data-gr-game][value="${event.target.value}"]`;
            fill();
            list.querySelector(focusSelector)?.focus();
          });
          node.elements.gameSearch.addEventListener('input', fill);
          node.elements.gameSearch.addEventListener('keydown', (event) => { if (event.key === 'Enter') event.preventDefault(); });
          fill();
        },
        onSubmit: () => {
          const gameIds = catalog.games.filter((game) => draft.has(game.id) && eligible(game)).map((game) => game.id);
          if (gameIds.join() === plan.gameIds.join()) return '';
          const removed = plan.gameIds.filter((id) => !gameIds.includes(id));
          const reference = model.libraries.find((library) => library.fallback === plan.id && library.gameIds.some((id) => removed.includes(id)) ||
            (library.config?.labels?.rows || []).some((row) => [row.down, row.normal, row.up].includes(plan.id) && (row.gameIds || library.gameIds).some((id) => removed.includes(id))));
          if (reference) return `拟解除的游戏仍被「${reference.name}」引用，请先修改策略配置。`;
          if (!gameIds.length && model.scripts.some((script) => [script.params.plan, script.params.paidPlan, script.params.unpaidPlan].includes(plan.id))) return '该方案仍被点控策略引用，请先调整点控策略。';
          const version = plan.version + 1;
          return update((next) => Object.assign(next.plans.find((row) => row.id === plan.id), { gameIds, version }),
            { object: plan.id, action: '关联游戏', before: gameNames(plan.gameIds).join('、') || '未关联', after: gameNames(gameIds).join('、') || '未关联', currency: plan.currency, version: `v${version}` });
        }
      });
    }

    function pickTemplate() {
      openDialog('选择点控模板', `<p class="gr-note">选择模板后填写并保存一条新的点控策略。</p><div class="gr-template-list">${Object.entries(templates).map(([type, title], index) => `<button type="button" class="gr-template-option" data-gr-template="${type}"${index === 0 ? ' data-gr-autofocus' : ''}><strong>${h(title)}</strong><span>继续 ›</span></button>`).join('')}</div>`, {
        closeLabel: '取消', onOpen: (node) => node.querySelectorAll('[data-gr-template]').forEach((button) => button.addEventListener('click', () => editScript(null, button.dataset.grTemplate)))
      });
    }

    function scriptFields(type, params, currency) {
      const number = (name, label, min = 0.01, step = 0.01) => field(label, input(name, params[name], `type="number" min="${min}" step="${step}" required`));
      const chosen = (name, label, values, attrs = '') => field(label, select(name, values, params[name], attrs));
      const plan = (name, label) => chosen(name, label, [['', '请选择方案'], ...plansFor(currency)], 'required data-gr-plan-option');
      const group = (legend, body) => `<fieldset class="gr-set"><legend>${legend}</legend><div class="gr-form-grid">${body}</div></fieldset>`;
      const betRange = number('betMin', '触发押注下限（所选币种）', 0) + number('betMax', '触发押注上限（所选币种）');
      const prizeLimits = number('limitMultiplier', '最高中奖倍率（×）') + number('limitAmount', '最高中奖金额（所选币种）');
      const dayCheck = chosen('comparison', '天数比较符', compare) + number('days', `${templates[type]}阈值（天）`, 1, 1);
      const rewards = group('奖励频次', number('windowHours', '滚动统计时长（小时）', 1, 1) + number('maxAwards', '窗口内最多奖励次数（次）', 1, 1) + number('cooldown', '冷却时长（小时）', 0) + readOnlyField('单次奖励次数', '1 次'));
      if (type === 'miss') {
        return group('触发条件', betRange + number('nMin', '连续不中次数下限（回合）', 1, 1) + number('nMax', '连续不中次数上限（回合）', 1, 1)) +
          group('奖励配置', chosen('rewardUnit', '奖励范围类型', units, 'data-gr-reward-unit') + readOnlyField('奖励币种', '与触发押注币种一致') + number('rewardMin', '奖励下限（所选类型）') + number('rewardMax', '奖励上限（所选类型）') + prizeLimits) + rewards;
      }
      if (type === 'ratio') {
        const balanceType = `<fieldset class="gr-radio-field"><legend>低余额门槛（二选一）</legend><div class="gr-inline">${[['percent', '最近充值百分比'], ['amount', '固定金额']].map(([id, name]) => `<label class="gr-choice"><input type="radio" name="balanceUnit" value="${id}"${params.balanceUnit === id ? ' checked' : ''}>${h(name)}</label>`).join('')}</div></fieldset>`;
        const balance = `<label class="cl-form-field"><span data-gr-balance-label>${params.balanceUnit === 'percent' ? '最近一次成功充值百分比（%）' : '固定金额（所选币种）'}</span>${input('balance', params.balance, 'type="number" min="0.01" step="0.01" required')}</label>`;
        return group('触发条件', betRange + number('ratio', '投充比阈值（%）') + '<span aria-hidden="true"></span>' + balanceType + balance) +
          group('奖励配置', number('rewardMin', '充值奖励比例下限（%）') + number('rewardMax', '充值奖励比例上限（%）')) + rewards + group('派奖上限', prizeLimits);
      }
      if (type === 'inactive') {
        const branches = `<div class="gr-branch-grid"><fieldset class="gr-set"><legend>当日充值：是</legend>${plan('paidPlan', 'RTP 方案')}${chosen('paidComparison', '当日成功充值金额比较符', compare)}${number('paidAmount', '当日成功充值金额', 0)}</fieldset><fieldset class="gr-set"><legend>当日充值：否</legend>${plan('unpaidPlan', 'RTP 方案')}${chosen('unpaidComparison', '当日成功充值金额比较符', compare)}${number('unpaidAmount', '当日成功充值金额', 0)}</fieldset></div>`;
        return group('触发条件', dayCheck) + branches + group('两分支共用的大奖条件', number('dailyRounds', '当日有效回合数须超过', 0, 1) + chosen('rewardUnit', '指定大奖类型', units) + number('jackpot', '指定大奖值')) + group('执行限制', betRange + prizeLimits);
      }
      return group('触发条件与执行动作', dayCheck + plan('plan', type === 'profit' ? '下调方向 RTP 方案' : '上调方向 RTP 方案') + number('rounds', '本轮执行回合数', 1, 1)) + group('执行限制', betRange + prizeLimits);
    }

    function editScript(record, template) {
      const type = record?.type || template;
      if (!templates[type]) return;
      const row = record || { name: '', currency: 'BRL', marketId: '', status: 'enabled', params: { ...defaultLimits, ...templateDefaults[type] } };
      const marketChoices = (currency) => [['', '同币种全部盘口'], ...catalog.markets.filter((market) => market.currency === currency).map((market) => [market.id, market.name])];
      openDialog(`${templates[type]}${record ? ` · ${row.id}` : ''}`, `<div class="gr-form-grid">${field('策略名称', input('name', row.name, 'required maxlength="40" data-gr-autofocus'))}${readOnlyField('策略类型', templates[type])}${field('奖励及押注区间币种', select('currency', currencies, row.currency))}${field('适用盘口', select('market', marketChoices(row.currency), row.marketId))}</div>
        <div class="gr-sets">${scriptFields(type, row.params, row.currency)}</div><p class="gr-note gr-form-note">策略保存后，按策略配置 ID 在库内绑定。个人剧本的正派奖同时受剧本上限、实际方案上限和个人赢金上限约束。</p>`, {
        formLayout: true, head: statusControl(row.status),
        onOpen: (node) => {
          node.elements.currency.addEventListener('change', () => {
            const currency = node.elements.currency.value;
            node.elements.market.innerHTML = options(marketChoices(currency), '');
            node.querySelectorAll('[data-gr-plan-option]').forEach((control) => { control.innerHTML = options([['', '请选择方案'], ...plansFor(currency)], ''); });
          });
          node.querySelectorAll('[name="balanceUnit"]').forEach((radio) => {
            radio.addEventListener('change', () => {
              node.querySelector('[data-gr-balance-label]').textContent = radio.value === 'percent' ? '最近一次成功充值百分比（%）' : '固定金额（所选币种）';
            });
          });
        },
        onSubmit: (node) => {
          const data = new FormData(node);
          const name = String(data.get('name')).trim();
          const currency = data.get('currency');
          const marketId = data.get('market');
          if (!name || model.scripts.some((script) => script.currency === currency && script.name === name && script.id !== record?.id)) return '请输入该币种下未使用的策略名称。';
          const params = {};
          for (const [key, value] of Object.entries({ ...defaultLimits, ...templateDefaults[type] })) {
            params[key] = typeof value === 'number' ? Number(data.get(key)) : data.get(key);
            if (typeof value === 'number' && !Number.isFinite(params[key])) return '请输入有效的数值。';
          }
          if (params.betMin > params.betMax || params.nMin > params.nMax || params.rewardMin > params.rewardMax) return '区间下限不能大于上限。';
          const codes = [params.plan, params.paidPlan, params.unpaidPlan].filter(Boolean);
          if (codes.some((id) => !plansFor(currency).some(([available]) => available === id))) return '请选择当前币种下已关联游戏的 RTP 方案。';
          const values = { name, type, currency, marketId, status: data.get('status'), params };
          if (record && Object.keys(values).every((key) => JSON.stringify(values[key]) === JSON.stringify(record[key]))) return '';
          const version = (record?.version || 0) + 1;
          const id = record?.id || makeId('PC', model.counters.scripts + 1);
          const summary = (value) => value ? `${value.name}；${stateText(value.status)}；${marketName(value.marketId) || '同币种全部盘口'}；${triggerText(value)}；${executionText(value)}；押注 ${value.params.betMin}–${value.params.betMax}；最高派奖 ${money.format(value.params.limitAmount)} / ${value.params.limitMultiplier}×` : '未创建';
          return update((next) => {
            if (record) Object.assign(next.scripts.find((item) => item.id === record.id), values, { version });
            else next.scripts.push({ ...values, id: idFor(next, 'scripts', 'PC'), version });
          }, { object: `${record?.name || name} / ${id}`, action: record ? '编辑点控策略' : '新增点控策略', before: summary(record), after: summary(values), market: marketId, currency, version: `v${version}` });
        }
      });
    }

    root.addEventListener('click', (event) => {
      const nav = event.target.closest('[data-gr-view]');
      if (nav) {
        const { grView, grMode } = nav.dataset;
        if (grMode && reports) reports.open(grView, grMode);
        else showView(grView, grMode);
        return;
      }
      const button = event.target.closest('[data-gr-action]');
      if (!button || !Object.hasOwn(defaults, currentView)) return;
      const key = button.dataset.grAction;
      const id = button.dataset.grId;
      if (key === 'reset') { filters[currentView] = { ...defaults[currentView] }; pages[currentView].number = 1; renderActive(); return; }
      if (key === 'previous-page' || key === 'next-page') { pages[currentView].number += key === 'next-page' ? 1 : -1; renderActive(); return; }
      if (key === 'new-library') { editLibrary(); return; }
      if (key === 'new-script') { pickTemplate(); return; }
      const library = model.libraries.find((item) => item.id === id);
      const plan = model.plans.find((item) => item.id === id);
      const script = model.scripts.find((item) => item.id === id);
      if (key === 'daily') {
        reports?.open('reports', 'daily', { currency: library?.currency || '', market: library?.marketIds.length === 1 ? library.marketIds[0] : '', library: library?.id || '' });
      } else if (library) {
        if (key === 'edit-library') editLibrary(library);
        else if (key === 'link-markets') linkMarkets(library);
        else if (key === 'delete-library') deleteLibrary(library);
        else if (['labels', 'wins', 'bindings', 'dynamic'].includes(key)) window.gameRiskLibraryConfig?.open(key, library.id, api);
      } else if (plan) {
        if (key === 'link-games') linkGames(plan);
        else if (key === 'edit-plan') editPlan(plan);
      } else if (script && key === 'edit-script') editScript(script);
    });

    root.addEventListener('submit', (event) => {
      if (event.target === form) return;
      const target = event.target.closest('[data-gr-filter]');
      if (!target || !Object.hasOwn(defaults, target.dataset.grFilter)) return;
      event.preventDefault();
      const key = target.dataset.grFilter;
      filters[key] = Object.fromEntries(new FormData(target));
      pages[key].number = 1;
      renderActive();
    });

    root.addEventListener('change', (event) => {
      if (!event.target.matches('[data-gr-page-size]') || !pages[currentView]) return;
      pages[currentView].size = Number(event.target.value);
      pages[currentView].number = 1;
      renderActive();
      panels.get(currentView).querySelector('[data-gr-page-size]')?.focus({ preventScroll: true });
    });

    navItems[0].parentElement.addEventListener('keydown', (event) => {
      const index = navItems.indexOf(event.target);
      if (index < 0 || !['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? navItems.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + navItems.length) % navItems.length;
      navItems[next].focus();
    });

    dialog.addEventListener('click', (event) => {
      if (event.target.closest('[data-gr-dialog-close]')) dismissDialog();
      const toggle = event.target.closest('[data-gr-status-switch]');
      if (!toggle) return;
      const enabled = toggle.getAttribute('aria-pressed') !== 'true';
      const next = enabled ? 'enabled' : 'disabled';
      toggle.setAttribute('aria-pressed', String(enabled));
      toggle.classList.toggle('is-on', enabled);
      modalTools.querySelector('[data-gr-draft-status]').value = next;
      modalTools.querySelector('[data-gr-status-text]').textContent = stateText(next);
    });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (!modalOptions?.onSubmit) return;
      const result = modalOptions.onSubmit(form);
      if (result === false) return;
      if (typeof result === 'string' && result) {
        modalError.textContent = result;
        modalError.hidden = false;
      } else closeDialog();
    });
    dialog.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') { event.preventDefault(); dismissDialog(); }
      if (event.key === 'Tab') {
        const focusable = Array.from(dialog.querySelectorAll('button, input, select, textarea, a[href], summary, [tabindex="0"]')).filter((item) => !item.disabled && item.tabIndex >= 0 && item.getClientRects().length);
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    });
    showView('libraries');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
