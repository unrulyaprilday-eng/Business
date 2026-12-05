(function (global) {
  'use strict';

  function ready() {
    const page = document.getElementById('gtc-page');
    const catalog = global.GeneralTaskTypes;
    if (!page || !catalog || !global.GeneralTaskEditor) return;

    const activity = page.querySelector('#gtc-activity');
    const group = page.querySelector('[data-gtc-group]');
    const currency = page.querySelector('[data-gtc-currency]');
    const period = page.querySelector('[data-gtc-period]');
    if (!activity || !group || !currency || !period) return;

    const scopeOptions = {
      vendor: [
        { id: 'pg', name: 'PG Soft' },
        { id: 'jili', name: 'JILI' },
        { id: 'pp', name: 'Pragmatic Play' }
      ],
      gameType: [
        { id: 'slots', name: '电子' },
        { id: 'live', name: '真人' },
        { id: 'table', name: '棋牌' }
      ],
      gameIds: [
        { id: '10081', name: '财富之树' },
        { id: '10086', name: '幸运金牛' },
        { id: '20010', name: '经典百家乐' },
        { id: '31004', name: '欢乐捕鱼' }
      ]
    };

    const examples = {
      'claim-10': {
        id: 'claim-10', ownerId: 'reward-1', group: '首档奖励', currency: 'MXN', period: '活动有效期内',
        currencyPrecision: 2, multiplierPrecision: 2, scopeOptions,
        allowedCodes: catalog.types.map((type) => type.code),
        comparatorsByType: { '*': ['gt', 'gte', 'lt', 'lte'] },
        initialRows: [
          { id: 'claim-01', typeCode: '20001', comparator: 'gte', target: '10' },
          { id: 'claim-02', typeCode: '30003', comparator: 'gte', target: '10' }
        ]
      },
      'starter-challenge': {
        id: 'starter-challenge', ownerId: 'stage-1', group: '第 1 阶段', currency: 'BRL', period: '第 1 阶段有效期内',
        currencyPrecision: 2, multiplierPrecision: 2, scopeOptions,
        allowedCodes: catalog.types.filter((type) => type.gameScope || ['10002', '20004', '40001'].includes(type.code)).map((type) => type.code),
        comparatorsByType: { '*': ['gte'], '30005': ['gt', 'gte'] },
        initialRows: [
          { id: 'starter-01', typeCode: '20004' },
          { id: 'starter-02', typeCode: '4202', comparator: '>=', target: '30', scopeMode: 'vendor', scopeValues: ['pg'] },
          { id: 'starter-03', typeCode: '40001', comparator: 'gte', target: '1' }
        ]
      }
    };

    function storageKey(context) {
      return ['business:general-task-config:v1', context.id, context.ownerId, context.currency].join(':');
    }

    function loadRows(context) {
      try {
        const stored = JSON.parse(global.localStorage.getItem(storageKey(context)));
        if (Array.isArray(stored) && stored.every((row) => row && typeof row.id === 'string' && row.id) &&
            new Set(stored.map((row) => row.id)).size === stored.length) {
          return stored;
        }
      } catch (error) {
        // A browser that blocks storage can still show the saved example. A failed save retains the draft.
      }
      return context.initialRows;
    }

    const editor = global.GeneralTaskEditor.mount(page.querySelector('[data-task-editor]'), {
      save(context, rows) {
        global.localStorage.setItem(storageKey(context), JSON.stringify(rows));
      },
      onEditingChange(editing) {
        activity.disabled = editing;
      }
    });
    if (!editor) return;

    function showActivity() {
      const context = examples[activity.value];
      if (!context || !editor.show(context, loadRows(context))) return;
      group.textContent = context.group;
      currency.textContent = context.currency;
      period.textContent = context.period;
    }

    activity.addEventListener('change', showActivity);
    showActivity();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready, { once: true });
  else ready();
})(window);
