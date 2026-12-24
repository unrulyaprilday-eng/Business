(function () {
  var CHALLENGE_STORAGE_KEY = 'promoChallengeActivities';
  var RED_PACKET_STORAGE_KEY = 'promoRedPacketActivities';
  var MONTHLY_CHECKIN_STORAGE_KEY = 'promoMonthlyCheckinActivities';
  var RECHARGE_GIFT_STORAGE_KEY = 'promoRechargeGiftActivities';
  var NEW_USER_GIFT_STORAGE_KEY = 'promoNewUserGiftActivities';
  var NEW_USER_GIFT_DEFAULT_ID = 'new-user-gift-cycle-reset';
  var COUPON_TASK_STORAGE_KEY = 'promoCouponTaskActivities';
  var WEEKLY_CARD_STORAGE_KEY = 'promoWeeklyCardActivities';
  var SPECIAL_PACK_STORAGE_KEY = 'promoSpecialPackActivities';
  var BARGAIN_STORAGE_KEY = 'promoBargainActivities';
  var LUCKY_WHEEL_STORAGE_KEY = 'promoLuckyWheelActivities';
  var REWARD_WHEEL_STORAGE_KEY = 'promoRewardWheelActivities';
  var activeActivityType = '全部类型';
  var activeActivityName = '';

  function scopeCell(record, legacy) {
    var scope = window.ActivityWager.fromRecord(record, legacy);
    var text = window.ActivityWager.describe(scope);
    return '<td class="ellipsis" title="' + escapeHtml('奖励打码范围：' + text) + '">' + escapeHtml(text) + '</td>';
  }

  function renderFirstRechargeScopes() {
    var sample = document.querySelector('[data-first-recharge-id]');
    if (!sample) { return; }
    var records;
    try { records = JSON.parse(window.localStorage.getItem('promoFirstRechargeActivities') || '[]'); }
    catch (error) { return; }
    if (!Array.isArray(records)) { return; }
    records.forEach(function (record) {
      if (!record || !record.id) { return; }
      var row = record.id === sample.dataset.firstRechargeId ? sample : sample.cloneNode(true);
      row.dataset.firstRechargeId = record.id;
      row.cells[0].textContent = record.name;
      row.cells[1].outerHTML = scopeCell(record, record.gameTypes || record.wagerGames);
      row.cells[2].textContent = record.title;
      row.cells[5].textContent = formatTime(record.startTime);
      row.cells[6].textContent = record.longTerm ? '长期有效' : formatTime(record.endTime);
      row.cells[9].textContent = '按档位';
      row.cells[12].textContent = record.sort || '0';
      var url = '新增活动.html?firstRechargeId=' + encodeURIComponent(record.id);
      row.querySelectorAll('a[href]').forEach(function (link) {
        link.href = url + (link.getAttribute('href').includes('mode=view') ? '&mode=view' : '');
      });
      if (row !== sample) { sample.before(row); }
    });
  }

  function ensureRankSummaryCells(row) {
    if (!row) { return; }
    var activityType = row.cells[3] ? row.cells[3].textContent.trim() : '';
    var isRankingActivity = activityType === '排行榜';
    var rankSubtype = isRankingActivity ? (row.getAttribute('data-rank-subtype') || '待配置') : '—';
    var period = isRankingActivity ? (row.getAttribute('data-rank-period') || '待配置') : '—';
    var awardDuration = isRankingActivity ? (row.getAttribute('data-award-duration') || '待配置') : '—';
    if (row.cells.length === 12) {
      row.insertCell(4).textContent = rankSubtype;
      row.insertCell(7).textContent = period;
      row.insertCell(8).textContent = awardDuration;
    } else if (row.cells.length === 14) {
      row.insertCell(4).textContent = rankSubtype;
    }
  }

  function applyActivityFilter() {
    var tbody = document.getElementById('promoActivityRows');
    var listPage = document.querySelector('.promo-list-page');
    var count = 0;
    if (!tbody) { return; }
    if (listPage) { listPage.classList.toggle('bargain-list-mode', activeActivityType === '砍一刀'); }
    Array.prototype.forEach.call(tbody.rows, function (row) {
      ensureRankSummaryCells(row);
      var rowActivityType = row.getAttribute('data-activity-type') || (row.cells[3] ? row.cells[3].textContent.trim() : '');
      var matchesType = activeActivityType === '全部类型' ||
        rowActivityType === activeActivityType;
      var matchesName = !activeActivityName ||
        (row.cells.length > 0 && row.cells[0].textContent.trim().toLowerCase().indexOf(activeActivityName.toLowerCase()) >= 0);
      var matches = matchesType && matchesName;
      row.hidden = !matches;
      if (matches) { count += 1; }
    });
    var paginationSpans = document.querySelectorAll('.pagination > span');
    if (paginationSpans.length) {
      paginationSpans[paginationSpans.length - 1].textContent = '共 ' + count + ' 条记录';
    }
  }

  function defaultBargainRecord() {
    return {
      id: 'free-cash-prototype',
      template: '砍一刀',
      name: 'Free Cash',
      title: 'Free cash',
      startTime: '2026-11-04T00:00',
      endTime: '2029-01-13T00:00',
      longTerm: false,
      enabled: true,
      participationDurationMinutes: 720,
      userTagRestriction: { mode: 'unlimited', tags: [] },
      participationApps: [],
      sameDeviceLimit: 0,
      appTypes: [],
      wagerMultiple: '1',
      wagerGameTypes: ['电子', '棋牌', '捕鱼'],
      rewardAmount: '100',
      initialPercentMin: '80',
      initialPercentMax: '88',
      totalCutsMin: 18,
      totalCutsMax: 22,
      initialTasks: [
        { id: 'initial-official', name: '官方赠送', description: '活动开始后可手动领取', rewardCuts: 1 },
        { id: 'initial-premium', name: '精英玩家赠送', description: '活动开始后可手动领取', rewardCuts: 1 }
      ],
      personalTasks: [
        { id: 'default-deposit', type: 'depositCount', threshold: '3', rewardCuts: 1, isDefault: true },
        { id: 'default-wager', type: 'wagerCount', threshold: '3', rewardCuts: 1, isDefault: true }
      ],
      invitationTasks: [
        { id: 'invite-deposit', name: '邀请任务 1', conditions: [{ type: 'depositAmount', threshold: '99' }], rewardCuts: 1 },
        { id: 'invite-wager', name: '邀请任务 2', conditions: [{ type: 'wagerAmount', threshold: '299' }], rewardCuts: 1 }
      ],
      description: 'Free cash',
      descriptionHtml: '<p>Free cash</p>'
    };
  }

  function getBargainRecords() {
    try {
      var stored = window.localStorage.getItem(BARGAIN_STORAGE_KEY);
      var records = JSON.parse(stored || '[]');
      if (stored === null) {
        records = [defaultBargainRecord()];
        window.localStorage.setItem(BARGAIN_STORAGE_KEY, JSON.stringify(records));
      }
      var ids = new Set();
      if (!Array.isArray(records) || records.some(function (record) {
        if (!record || typeof record !== 'object' || typeof record.id !== 'string' || !record.id || ids.has(record.id)) { return true; }
        ids.add(record.id); return false;
      })) { throw new Error('Invalid bargain records'); }
      return records;
    } catch (error) {
      window.alert('砍一刀活动数据读取失败，请检查浏览器本地存储后重试。');
      return null;
    }
  }

  function setBargainRecords(records) {
    try {
      window.localStorage.setItem(BARGAIN_STORAGE_KEY, JSON.stringify(records));
      return true;
    } catch (error) {
      window.alert('砍一刀活动保存失败，请检查浏览器存储权限或剩余空间后重试。');
      return false;
    }
  }

  function renderBargainRows(records) {
    var tbody = document.getElementById('promoActivityRows');
    if (!tbody) { return; }
    if (!records) { records = getBargainRecords(); }
    if (!records) { return; }
    Array.prototype.forEach.call(tbody.querySelectorAll('[data-bargain-id]'), function (row) { row.remove(); });
    records.slice().reverse().forEach(function (record) {
      var row = document.createElement('tr');
      var enabled = record.enabled !== false;
      row.setAttribute('data-activity-type', '砍一刀');
      row.setAttribute('data-bargain-id', record.id);
      row.innerHTML = [
        '<td>' + escapeHtml(record.name) + '</td>',
        scopeCell(record, record.wagerGameTypes),
        '<td title="' + escapeHtml(record.title) + '">' + escapeHtml(record.title) + '</td>',
        '<td>砍一刀（Free Cash）</td>',
        '<td>' + escapeHtml(formatRechargeGiftTime(record.startTime)) + '</td>',
        '<td>' + (record.longTerm ? '长期有效' : escapeHtml(formatRechargeGiftTime(record.endTime))) + '</td>',
        '<td>' + escapeHtml(record.wagerMultiple == null ? '1' : record.wagerMultiple) + '</td>',
        '<td>-</td>',
        '<td><button class="switch' + (enabled ? ' on' : '') + '" type="button" data-bargain-toggle role="switch" aria-checked="' + enabled + '" aria-label="' + (enabled ? '关闭活动' : '启用活动') + '"></button><span class="bargain-status ' + (enabled ? 'is-enabled' : 'is-disabled') + '">' + (enabled ? '已启用' : '已关闭') + '</span></td>',
        '<td>-</td>',
        '<td>admin</td>',
        '<td class="actions"><button type="button" data-bargain-view>查看</button><button type="button" data-bargain-edit>编辑</button><button class="danger" type="button" data-bargain-delete>删除</button></td>'
      ].join('');
      tbody.insertBefore(row, tbody.firstChild);
    });
    applyActivityFilter();
  }

  function updateBargainRecord(id) {
    var records = getBargainRecords();
    if (!records) { return; }
    var record = records.find(function (item) { return item.id === id; });
    if (!record) {
      window.alert('该砍一刀活动已不存在，请刷新列表。');
      renderBargainRows(records);
      return;
    }
    record.enabled = record.enabled === false;
    record.updatedAt = new Date().toISOString();
    if (setBargainRecords(records)) { renderBargainRows(records); }
  }

  function getSpecialPackRecords() {
    try {
      var records = JSON.parse(window.localStorage.getItem(SPECIAL_PACK_STORAGE_KEY) || '[]');
      if (!Array.isArray(records) || records.some(function (record) {
        return !record || typeof record !== 'object' || typeof record.id !== 'string' || !record.id;
      })) { throw new Error('Invalid special pack records'); }
      return records;
    } catch (error) {
      window.alert('特惠礼包活动数据读取失败，请检查浏览器本地存储后重试。');
      return null;
    }
  }

  function setSpecialPackRecords(records) {
    try {
      window.localStorage.setItem(SPECIAL_PACK_STORAGE_KEY, JSON.stringify(records));
      return true;
    } catch (error) {
      window.alert('特惠礼包活动保存失败，请检查浏览器存储权限或剩余空间后重试。');
      return false;
    }
  }

  function renderSpecialPackRows(records) {
    var tbody = document.getElementById('promoActivityRows');
    if (!tbody) { return; }
    if (!records) { records = getSpecialPackRecords(); }
    if (!records) { return; }
    Array.prototype.forEach.call(tbody.querySelectorAll('[data-special-pack-id]'), function (row) { row.remove(); });
    records.slice().reverse().forEach(function (record) {
      var row = document.createElement('tr');
      var enabled = record.enabled !== false;
      var activityId = record.activityId || record.id;
      var descriptionTitle = record.description && record.description.title || record.descriptionTitle || record.title || 'Special Offer 活动特惠礼包';
      row.setAttribute('data-activity-type', '特惠礼包');
      row.setAttribute('data-special-pack-id', record.id);
      row.innerHTML = [
        '<td title="' + escapeHtml(activityId) + '">' + escapeHtml(activityId) + '</td>',
        scopeCell(record, record.wagerGames),
        '<td title="' + escapeHtml(descriptionTitle) + '">' + escapeHtml(descriptionTitle) + '</td>',
        '<td>特惠礼包（Special Offer）</td>',
        '<td>活动本次开启</td>',
        '<td>按礼包组时长</td>',
        '<td>日、周、月</td>',
        '<td>-</td>',
        '<td>各档分别设置</td>',
        '<td>-</td>',
        '<td><button class="switch' + (enabled ? ' on' : '') + '" type="button" data-special-pack-toggle role="switch" aria-checked="' + enabled + '" aria-label="' + (enabled ? '关闭活动' : '启用活动') + '"></button></td>',
        '<td>' + escapeHtml(record.sort == null ? '0' : record.sort) + '</td>',
        '<td>admin</td>',
        '<td class="actions"><button type="button" data-special-pack-edit>编辑</button><button class="danger" type="button" data-special-pack-delete>删除</button></td>'
      ].join('');
      tbody.insertBefore(row, tbody.firstChild);
    });
    applyActivityFilter();
  }

  function updateSpecialPackRecord(id) {
    var records = getSpecialPackRecords();
    if (!records) { return; }
    var record = records.find(function (item) { return item.id === id; });
    if (!record) {
      window.alert('该特惠礼包活动已不存在，请刷新列表。');
      renderSpecialPackRows(records);
      return;
    }
    record.enabled = record.enabled === false;
    record.status = record.enabled ? 'enabled' : 'disabled';
    if (setSpecialPackRecords(records)) { renderSpecialPackRows(records); }
  }

  function getWeeklyCardRecords() {
    try {
      var records = JSON.parse(window.localStorage.getItem(WEEKLY_CARD_STORAGE_KEY) || '[]');
      if (!Array.isArray(records) || records.some(function (record) {
        return !record || typeof record !== 'object' || typeof record.id !== 'string' || !record.id;
      })) { throw new Error('Invalid weekly card records'); }
      return records;
    } catch (error) {
      window.alert('周卡活动数据读取失败，请检查浏览器本地存储后重试。');
      return null;
    }
  }

  function setWeeklyCardRecords(records) {
    try {
      window.localStorage.setItem(WEEKLY_CARD_STORAGE_KEY, JSON.stringify(records));
      return true;
    } catch (error) {
      window.alert('周卡活动保存失败，请检查浏览器存储权限或剩余空间后重试。');
      return false;
    }
  }

  function weeklyCardMultiple(record) {
    var values = new Set();
    (Array.isArray(record.tiers) ? record.tiers : []).forEach(function (tier) {
      if (!tier) { return; }
      if (tier.immediateWagerMultiple != null) { values.add(Number(tier.immediateWagerMultiple)); }
      (Array.isArray(tier.dailyRewards) ? tier.dailyRewards : []).forEach(function (day) {
        if (day && day.wagerMultiple != null) { values.add(Number(day.wagerMultiple)); }
      });
    });
    if (!values.size) { return record.wagerMultiple == null ? '—' : record.wagerMultiple; }
    return values.size === 1 ? Array.from(values)[0] : '按奖励项';
  }

  function renderWeeklyCardRows(records) {
    var tbody = document.getElementById('promoActivityRows');
    if (!tbody) { return; }
    if (!records) { records = getWeeklyCardRecords(); }
    if (!records) { return; }
    Array.prototype.forEach.call(tbody.querySelectorAll('[data-weekly-card-id]'), function (row) { row.remove(); });
    records.slice().reverse().forEach(function (record) {
      var row = document.createElement('tr');
      var enabled = record.enabled !== false;
      row.setAttribute('data-weekly-card-id', record.id);
      row.setAttribute('data-activity-type', '周卡');
      row.innerHTML = [
        '<td>' + escapeHtml(record.name) + '</td>',
        scopeCell(record, record.gameTypes),
        '<td title="' + escapeHtml(record.title) + '">' + escapeHtml(record.title) + '</td>',
        '<td>周卡（Weekly Card）</td>',
        '<td>' + escapeHtml(formatRechargeGiftTime(record.startTime)) + '</td>',
        '<td>' + (record.longTerm ? '长期有效' : escapeHtml(formatRechargeGiftTime(record.endTime))) + '</td>',
        '<td>' + escapeHtml(String(weeklyCardMultiple(record))) + '</td>',
        '<td>-</td>',
        '<td><button class="switch' + (enabled ? ' on' : '') + '" type="button" data-weekly-card-toggle role="switch" aria-checked="' + enabled + '" aria-label="' + (enabled ? '关闭活动' : '启用活动') + '"></button></td>',
        '<td>' + escapeHtml(record.sort == null ? '0' : record.sort) + '</td>',
        '<td>admin</td>',
        '<td class="actions"><button type="button" data-weekly-card-edit>编辑</button><button class="danger" type="button" data-weekly-card-delete>删除</button></td>'
      ].join('');
      tbody.insertBefore(row, tbody.firstChild);
    });
    applyActivityFilter();
  }

  function getLuckyWheelRecords() {
    try {
      var records = JSON.parse(window.localStorage.getItem(LUCKY_WHEEL_STORAGE_KEY) || '[]');
      if (!Array.isArray(records) || records.some(function (record) {
        return !record || typeof record !== 'object' || typeof record.id !== 'string' || !record.id;
      })) { throw new Error('Invalid lucky wheel records'); }
      return records;
    } catch (error) {
      window.alert('每日转盘活动数据读取失败，请检查浏览器本地存储后重试。');
      return null;
    }
  }

  function setLuckyWheelRecords(records) {
    try {
      window.localStorage.setItem(LUCKY_WHEEL_STORAGE_KEY, JSON.stringify(records));
      return true;
    } catch (error) {
      window.alert('每日转盘活动保存失败，请检查浏览器存储权限或剩余空间后重试。');
      return false;
    }
  }

  function renderLuckyWheelRows(records) {
    var tbody = document.getElementById('promoActivityRows');
    if (!tbody) { return; }
    if (!records) { records = getLuckyWheelRecords(); }
    if (!records) { return; }
    Array.prototype.forEach.call(tbody.querySelectorAll('[data-lucky-wheel-id]'), function (row) { row.remove(); });
    records.slice().reverse().forEach(function (record) {
      var row = document.createElement('tr');
      var enabled = record.enabled !== false;
      var endTime = record.longTerm ? '长期有效' : formatTime(record.endTime);
      row.setAttribute('data-lucky-wheel-id', record.id);
      row.setAttribute('data-activity-type', '每日转盘');
      row.innerHTML = [
        '<td>' + escapeHtml(record.name) + '</td>',
        scopeCell(record, null),
        '<td title="' + escapeHtml(record.title) + '">' + escapeHtml(record.title) + '</td>',
        '<td>每日转盘（Daily Coins）</td>',
        '<td>' + escapeHtml(formatTime(record.startTime)) + '</td>',
        '<td>' + escapeHtml(endTime) + '</td>',
        '<td>' + escapeHtml(record.wheelOne ? '按奖项配置' : (record.wagerMultiple == null ? '1' : record.wagerMultiple)) + '</td>',
        '<td>-</td>',
        '<td><button class="switch' + (enabled ? ' on' : '') + '" type="button" data-lucky-wheel-toggle role="switch" aria-checked="' + enabled + '" aria-label="' + (enabled ? '关闭活动' : '启用活动') + '"></button></td>',
        '<td>' + escapeHtml(record.sort == null ? '0' : record.sort) + '</td>',
        '<td>admin</td>',
        '<td class="actions"><button type="button" data-lucky-wheel-edit>编辑</button><button class="danger" type="button" data-lucky-wheel-delete>删除</button></td>'
      ].join('');
      tbody.insertBefore(row, tbody.firstChild);
    });
    applyActivityFilter();
  }

  function updateLuckyWheelRecord(id) {
    var records = getLuckyWheelRecords();
    var record;
    if (!records) { return; }
    record = records.find(function (item) { return item.id === id; });
    if (!record) {
      window.alert('该每日转盘活动已不存在，请刷新列表。');
      renderLuckyWheelRows(records);
      return;
    }
    record.enabled = record.enabled === false;
    if (setLuckyWheelRecords(records)) { renderLuckyWheelRows(records); }
  }

  function getRewardWheelRecords() {
    try {
      var records = JSON.parse(window.localStorage.getItem(REWARD_WHEEL_STORAGE_KEY) || '[]');
      if (!Array.isArray(records) || records.some(function (record) {
        return !record || typeof record !== 'object' || typeof record.id !== 'string' || !record.id;
      })) { throw new Error('Invalid Prize Wheel records'); }
      return records;
    } catch (error) {
      window.alert('Prize Wheel 活动数据读取失败，请检查浏览器本地存储后重试。');
      return null;
    }
  }

  function setRewardWheelRecords(records) {
    try {
      window.localStorage.setItem(REWARD_WHEEL_STORAGE_KEY, JSON.stringify(records));
      return true;
    } catch (error) {
      window.alert('Prize Wheel 活动保存失败，请检查浏览器存储权限或剩余空间后重试。');
      return false;
    }
  }

  function renderRewardWheelRows(records) {
    var tbody = document.getElementById('promoActivityRows');
    if (!tbody) { return; }
    if (!records) { records = getRewardWheelRecords(); }
    if (!records) { return; }
    Array.prototype.forEach.call(tbody.querySelectorAll('[data-reward-wheel-id]'), function (row) { row.remove(); });
    records.slice().reverse().forEach(function (record) {
      var row = document.createElement('tr');
      var enabled = record.enabled !== false;
      var endTime = record.longTerm ? '长期有效' : formatTime(record.endTime);
      row.setAttribute('data-reward-wheel-id', record.id);
      row.setAttribute('data-activity-type', '奖励转盘');
      row.innerHTML = [
        '<td>' + escapeHtml(record.name) + '</td>',
        scopeCell(record, record.turnoverGameTypes),
        '<td title="' + escapeHtml(record.title) + '">' + escapeHtml(record.title) + '</td>',
        '<td>奖励转盘（Prize Wheel）</td>',
        '<td>' + escapeHtml(formatTime(record.startTime)) + '</td>',
        '<td>' + escapeHtml(endTime) + '</td>',
        '<td>' + escapeHtml(record.schemaVersion >= 2 ? '按奖项配置' : (record.wagerMultiple == null ? '1' : record.wagerMultiple)) + '</td>',
        '<td>-</td>',
        '<td><button class="switch' + (enabled ? ' on' : '') + '" type="button" data-reward-wheel-toggle role="switch" aria-checked="' + enabled + '" aria-label="' + (enabled ? '关闭活动' : '启用活动') + '"></button></td>',
        '<td>' + escapeHtml(record.sort == null ? '0' : record.sort) + '</td>',
        '<td>admin</td>',
        '<td class="actions"><button type="button" data-reward-wheel-edit>编辑</button><button class="danger" type="button" data-reward-wheel-delete>删除</button></td>'
      ].join('');
      tbody.insertBefore(row, tbody.firstChild);
    });
    applyActivityFilter();
  }

  function updateRewardWheelRecord(id) {
    var records = getRewardWheelRecords();
    var record;
    if (!records) { return; }
    record = records.find(function (item) { return item.id === id; });
    if (!record) {
      window.alert('该 Prize Wheel 活动已不存在，请刷新列表。');
      renderRewardWheelRows(records);
      return;
    }
    record.enabled = record.enabled === false;
    if (setRewardWheelRecords(records)) { renderRewardWheelRows(records); }
  }

  function updateWeeklyCardRecord(id) {
    var records = getWeeklyCardRecords();
    if (!records) { return; }
    var record = records.find(function (item) { return item.id === id; });
    if (!record) {
      window.alert('该周卡活动已不存在，请刷新列表。');
      renderWeeklyCardRows(records);
      return;
    }
    record.enabled = record.enabled === false;
    if (setWeeklyCardRecords(records)) { renderWeeklyCardRows(records); }
  }

  function getRechargeGiftRecords() {
    try {
      var raw = window.localStorage.getItem(RECHARGE_GIFT_STORAGE_KEY);
      var records;
      if (raw === null) {
        records = [{
          id: 'recharge-gift-demo', template: '每日累充', name: '每日累充', title: '每日累充送好礼',
          startTime: '2026-04-01T00:00', endTime: '', longTerm: true,
          claimMode: 'manual', firstRechargeOnly: false, ipOnce: false,
          period: '日', resetCycle: 'daily', rewardMode: 'amount', depositMode: 'cumulative',
          amountTiers: [[100, 5, 1], [200, 12, 1], [500, 35, 2], [1000, 80, 2],
            [2000, 180, 3], [5000, 500, 3], [10000, 1200, 4]].map(function (tier) {
              return { depositAmount: tier[0], giftAmount: tier[1], wagerMultiple: String(tier[2]) };
            }),
          intro: '每日累充达标可获得固定赠金。', description: '当日累计充值达到对应档位即可获得该档固定奖励，累计进度每日重置。',
          sort: '1', enabled: true, visible: true
        }, window.RechargeActivityData.demo()];
        if (!setRechargeGiftRecords(records)) { return null; }
        return records;
      }
      records = JSON.parse(raw);
      if (!Array.isArray(records) || records.some(function (record) {
        return !record || typeof record !== 'object' || typeof record.id !== 'string' || !record.id;
      })) { throw new Error('Invalid recharge gift records'); }
      var demo = records.find(function (record) {
        return record.id === 'recharge-gift-demo' && record.template === '累计充值送金' && !window.RechargeActivityData.isBonus(record);
      });
      if (demo) {
        demo.template = '每日累充';
        demo.period = '日';
        demo.resetCycle = 'daily';
        if (demo.name === '累计充值送金') { demo.name = '每日累充'; }
        if (demo.title === '累计充值送好礼') { demo.title = '每日累充送好礼'; }
        if (demo.intro === '活动期间累计充值达标即可获得赠金。') { demo.intro = '每日累充达标可获得固定赠金。'; }
        if (demo.description === '首次参与后 72 小时内累计充值，达到对应档位可获得该档赠金。') {
          demo.description = '当日累计充值达到对应档位即可获得该档固定奖励，累计进度每日重置。';
        }
        if (!records.some(function (item) { return item.id === 'deposit-bonus-demo' || window.RechargeActivityData.isBonus(item); })) {
          records.push(window.RechargeActivityData.demo());
        }
        if (!setRechargeGiftRecords(records)) { return null; }
      }
      return records;
    } catch (error) {
      window.alert('充值活动数据读取失败，请检查浏览器本地存储后重试。');
      return null;
    }
  }

  function setRechargeGiftRecords(records) {
    try {
      window.localStorage.setItem(RECHARGE_GIFT_STORAGE_KEY, JSON.stringify(records));
      return true;
    } catch (error) {
      window.alert('充值活动保存失败，请检查浏览器存储权限或剩余空间后重试。');
      return false;
    }
  }

  function formatRechargeGiftTime(value) {
    var time = String(value || '').replace('T', ' ');
    return /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(time) ? time + ':00' : time;
  }

  function renderRechargeGiftRows(records) {
    var tbody = document.getElementById('promoActivityRows');
    if (!tbody) { return; }
    if (!records) { records = getRechargeGiftRecords(); }
    if (!records) { return; }
    Array.prototype.forEach.call(tbody.querySelectorAll('tr[data-recharge-gift-id]'), function (row) {
      row.remove();
    });
    records.slice().reverse().forEach(function (record) {
      var row = document.createElement('tr');
      var enabled = record.enabled !== false;
      var visible = record.visible !== false;
      row.setAttribute('data-recharge-gift-id', record.id);
      var bonus = window.RechargeActivityData.isBonus(record);
      row.setAttribute('data-activity-type', bonus ? '笔笔送' : '每日累充');
      var tiers = bonus && record.tiers ? record.tiers : record.amountTiers;
      var multiples = (Array.isArray(tiers) ? tiers : []).map(function (tier, i) {
        if (!tier || !(tier.depositAmount || tier.percent)) { return ''; }
        var value = tier.wagerMultiple == null ? record.wagerMultiple : tier.wagerMultiple;
        return '第' + (i + 1) + '档：' + (value == null || value === '' ? '未填写' : value + ' 倍');
      }).filter(Boolean).join('；');
      if (bonus && record.paymentRules) {
        multiples = record.paymentRules.filter(function (rule) { return rule.enabled; }).map(function (rule) {
          var method = window.RechargeActivityData.methods.find(function (item) { return item.id === rule.id; });
          return (method ? method.name : rule.id) + '：' + rule.groups.map(function (group) {
            return 'VIP ' + group.levels.join('/') + '（' + group.tiers.map(function (tier) {
              return '≥' + tier.amount + '：' + (tier.wagerMultiple === '' ? '未填写' : tier.wagerMultiple + ' 倍');
            }).join('，') + '）';
          }).join('、');
        }).join('\n');
      }
      row.innerHTML = [
        '<td>' + escapeHtml(record.name) + '</td>',
        scopeCell(record, record.turnoverGameType),
        '<td title="' + escapeHtml(record.title) + '">' + escapeHtml(record.title) + '</td>',
        bonus ? '<td>笔笔送（Deposit Bonus）</td>' : '<td>每日累充（Daily Recharge）</td>',
        '<td>' + escapeHtml(formatRechargeGiftTime(record.startTime)) + '</td>',
        '<td>' + (record.longTerm ? '长期有效' : escapeHtml(formatRechargeGiftTime(record.endTime))) + '</td>',
        '<td title="' + escapeHtml(multiples) + '">按档位</td>',
        '<td><button class="switch' + (visible ? ' on' : '') + '" type="button" data-recharge-gift-visible role="switch" aria-checked="' + visible + '" aria-label="活动可见"></button></td>',
        '<td><button class="switch' + (enabled ? ' on' : '') + '" type="button" data-recharge-gift-enabled role="switch" aria-checked="' + enabled + '" aria-label="活动启用"></button></td>',
        '<td>' + escapeHtml(record.sort == null ? '0' : record.sort) + '</td>',
        '<td>' + (record.id === 'recharge-gift-demo' ? 'qitian' : 'admin') + '</td>',
        '<td class="actions challenge-row-actions"><button type="button" data-recharge-gift-view>查看</button><button type="button" data-recharge-gift-edit>编辑</button><button class="danger" type="button" data-recharge-gift-delete>删除</button></td>'
      ].join('');
      tbody.insertBefore(row, tbody.firstChild);
    });
    applyActivityFilter();
  }

  function updateRechargeGiftRecord(id, field) {
    var records = getRechargeGiftRecords();
    if (!records) { return; }
    var record = records.find(function (item) { return item.id === id; });
    if (!record) {
      window.alert('该充值活动已不存在，请刷新列表。');
      renderRechargeGiftRows(records);
      return;
    }
    record[field] = record[field] === false;
    if (setRechargeGiftRecords(records)) { renderRechargeGiftRows(records); }
  }

  function getNewUserGiftRecords() {
    try {
      var raw = window.localStorage.getItem(NEW_USER_GIFT_STORAGE_KEY);
      var records = raw === null ? [{
        id: NEW_USER_GIFT_DEFAULT_ID,
        template: '新客礼包',
        name: '新客礼包',
        title: '周期重置新客礼包',
        startTime: '2026-04-01T00:00',
        endTime: '',
        longTerm: true,
        packageMode: 'cycle',
        resetCycle: 'weekly',
        enabled: true,
        visible: true,
        sort: '0'
      }] : JSON.parse(raw);
      if (!Array.isArray(records) || records.some(function (record) {
        return !record || typeof record !== 'object' || typeof record.id !== 'string' || !record.id;
      })) { throw new Error('Invalid new user gift records'); }
      if (raw === null) { window.localStorage.setItem(NEW_USER_GIFT_STORAGE_KEY, JSON.stringify(records)); }
      return records;
    } catch (error) {
      window.alert('新客礼包活动数据读取失败，请检查浏览器本地存储后重试。');
      return null;
    }
  }

  function setNewUserGiftRecords(records) {
    try {
      window.localStorage.setItem(NEW_USER_GIFT_STORAGE_KEY, JSON.stringify(records));
      return true;
    } catch (error) {
      window.alert('新客礼包活动保存失败，请检查浏览器存储权限或剩余空间后重试。');
      return false;
    }
  }

  function renderNewUserGiftRows(records) {
    var tbody = document.getElementById('promoActivityRows');
    var cycleLabels = { daily: '每日', weekly: '每周', monthly: '每月' };
    if (!tbody) { return; }
    if (!records) { records = getNewUserGiftRecords(); }
    if (!records) { return; }
    Array.prototype.forEach.call(tbody.querySelectorAll('[data-new-user-gift-id]'), function (row) { row.remove(); });
    records.slice().reverse().forEach(function (record) {
      var row = document.createElement('tr');
      var enabled = record.enabled !== false;
      var visible = record.visible !== false;
      row.setAttribute('data-activity-type', '新客礼包');
      row.setAttribute('data-new-user-gift-id', record.id);
      row.innerHTML = [
        '<td>' + escapeHtml(record.name || '新客礼包') + '</td>',
        scopeCell(record, record.gameTypes || record.wagerGames),
        '<td title="' + escapeHtml(record.title || '周期重置新客礼包') + '">' + escapeHtml(record.title || '周期重置新客礼包') + '</td>',
        '<td>新客礼包（New User Bonus）</td>',
        '<td>' + escapeHtml(formatRechargeGiftTime(record.startTime)) + '</td>',
        '<td>' + (record.longTerm ? '长期有效' : escapeHtml(formatRechargeGiftTime(record.endTime))) + '</td>',
        '<td>' + (cycleLabels[record.resetCycle] || '每周') + '重置</td>',
        '<td>按周期重置</td>',
        '<td>各档分别设置</td>',
        '<td><button class="switch' + (visible ? ' on' : '') + '" type="button" data-new-user-gift-visible role="switch" aria-checked="' + visible + '" aria-label="活动可见"></button></td>',
        '<td><button class="switch' + (enabled ? ' on' : '') + '" type="button" data-new-user-gift-enabled role="switch" aria-checked="' + enabled + '" aria-label="活动启用"></button></td>',
        '<td>' + escapeHtml(record.sort == null ? '0' : record.sort) + '</td>',
        '<td>admin</td>',
        '<td class="actions"><button type="button" data-new-user-gift-view>查看</button><button type="button" data-new-user-gift-edit>编辑</button><button class="danger" type="button" data-new-user-gift-delete>删除</button></td>'
      ].join('');
      tbody.insertBefore(row, tbody.firstChild);
    });
    applyActivityFilter();
  }

  function updateNewUserGiftRecord(id, field) {
    var records = getNewUserGiftRecords();
    if (!records) { return; }
    var record = records.find(function (item) { return item.id === id; });
    if (!record) {
      window.alert('该新客礼包活动已不存在，请刷新列表。');
      renderNewUserGiftRows(records);
      return;
    }
    record[field] = record[field] === false;
    if (setNewUserGiftRecords(records)) { renderNewUserGiftRows(records); }
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getRecords() {
    try {
      return JSON.parse(window.localStorage.getItem(CHALLENGE_STORAGE_KEY) || '[]');
    } catch (error) {
      return [];
    }
  }

  function setRecords(records) {
    try {
      window.localStorage.setItem(CHALLENGE_STORAGE_KEY, JSON.stringify(records));
    } catch (error) {
      return false;
    }
    return true;
  }

  function getRedPacketRecords() {
    try {
      return JSON.parse(window.localStorage.getItem(RED_PACKET_STORAGE_KEY) || '[]');
    } catch (error) {
      return [];
    }
  }

  function setRedPacketRecords(records) {
    try {
      window.localStorage.setItem(RED_PACKET_STORAGE_KEY, JSON.stringify(records));
    } catch (error) {
      return false;
    }
    return true;
  }

  function getMonthlyCheckinRecords() {
    try {
      return JSON.parse(window.localStorage.getItem(MONTHLY_CHECKIN_STORAGE_KEY) || '[]');
    } catch (error) {
      return [];
    }
  }

  function getCouponTaskRecords() {
    try {
      var records = JSON.parse(window.localStorage.getItem(COUPON_TASK_STORAGE_KEY) || '[]');
      if (!Array.isArray(records) || records.some(function (record) {
        return !record || typeof record !== 'object' || typeof record.id !== 'string' || !record.id;
      })) { return []; }
      return records.slice(0, 1);
    } catch (error) {
      window.alert('优惠券任务活动数据读取失败，请检查浏览器本地存储后重试。');
      return [];
    }
  }

  function setCouponTaskRecords(records) {
    try {
      window.localStorage.setItem(COUPON_TASK_STORAGE_KEY, JSON.stringify(records));
      return true;
    } catch (error) {
      window.alert('优惠券任务活动保存失败，请检查浏览器存储权限或剩余空间后重试。');
      return false;
    }
  }

  function getCouponTaskSummary(record) {
    var labels = {
      recharge_total: '累计充值',
      wager: '打码',
      recharge_single: '单次充值',
      login_total: '累计登录'
    };
    var tasks = Array.isArray(record.tasks) ? record.tasks : (record.taskType ? [record] : []);
    var counts = {};
    tasks.forEach(function (task) { counts[task.taskType] = (counts[task.taskType] || 0) + 1; });
    var categories = Object.keys(labels).filter(function (type) { return counts[type]; }).map(function (type) {
      return labels[type] + ' ' + counts[type] + '档';
    });
    return tasks.length + ' 个任务档' + (categories.length ? '：' + categories.join('、') : '');
  }

  function renderCouponTaskRows(records) {
    var tbody = document.getElementById('promoActivityRows');
    if (!tbody) { return; }
    records = records || getCouponTaskRecords();
    Array.prototype.forEach.call(tbody.querySelectorAll('[data-coupon-task-id]'), function (row) { row.remove(); });
    records.slice(0, 1).forEach(function (record) {
      var tasks = Array.isArray(record.tasks) ? record.tasks : (record.taskType ? [record] : []);
      var row = document.createElement('tr');
      var enabled = record.enabled !== false;
      row.setAttribute('data-coupon-task-id', record.id);
      row.innerHTML = [
        '<td>' + escapeHtml(record.name) + '</td>',
        '<td>-</td>',
        '<td title="' + escapeHtml(getCouponTaskSummary(record)) + '">' + escapeHtml(getCouponTaskSummary(record)) + '</td>',
        '<td>优惠券任务（' + tasks.length + '档）</td>',
        '<td>' + escapeHtml(formatRechargeGiftTime(record.startTime)) + '</td>',
        '<td>' + escapeHtml(formatRechargeGiftTime(record.endTime)) + '</td>',
        '<td>' + escapeHtml(record.wagerMultiple == null ? '-' : record.wagerMultiple) + '</td>',
        '<td><span class="switch on" aria-label="活动可见"></span></td>',
        '<td><button class="switch' + (enabled ? ' on' : '') + '" type="button" data-coupon-task-toggle aria-label="' + (enabled ? '关闭活动' : '启用活动') + '"></button></td>',
        '<td>' + escapeHtml(record.sort || '0') + '</td>',
        '<td>admin</td>',
        '<td class="actions"><a href="票券中心.html?tab=tasks" data-coupon-task-edit>编辑</a></td>'
      ].join('');
      tbody.insertBefore(row, tbody.firstChild);
    });
    applyActivityFilter();
  }

  function updateCouponTaskRecord(id, updater) {
    var records = getCouponTaskRecords();
    records = records.map(function (record) {
      if (record.id === id) { updater(record); }
      return record;
    });
    if (setCouponTaskRecords(records)) { renderCouponTaskRows(records); }
  }

  function setMonthlyCheckinRecords(records) {
    try {
      window.localStorage.setItem(MONTHLY_CHECKIN_STORAGE_KEY, JSON.stringify(records));
    } catch (error) {
      return false;
    }
    return true;
  }

  function formatTime(value) {
    return String(value || '').replace('T', ' ') + (value ? ':00' : '');
  }

  function isNewUserGiftChallengeName(value) {
    var name = String(value || '').trim();
    var normalized = name.toLowerCase().replace(/[^a-z0-9]/g, '');
    return normalized === 'newuserbonus' || normalized === 'newusergift' || name === '新客礼包' || name === '新手奖励';
  }

  function renderChallengeRows() {
    var tbody = document.getElementById('promoActivityRows');
    var records = getRecords();
    var existing;
    if (!tbody) {
      return;
    }
    existing = tbody.querySelectorAll('[data-challenge-id]');
    Array.prototype.forEach.call(existing, function (row) { row.remove(); });
    records.filter(function (record) { return !isNewUserGiftChallengeName(record.name); }).slice().reverse().forEach(function (record) {
      var row = document.createElement('tr');
      var enabled = record.enabled !== false;
      row.setAttribute('data-challenge-id', record.id);
      row.innerHTML = [
        '<td>' + escapeHtml(record.name) + '</td>',
        '<td>全部游戏</td>',
        '<td title="' + escapeHtml(record.title) + '">' + escapeHtml(record.title) + '</td>',
        '<td>连续挑战</td>',
        '<td>' + escapeHtml(formatTime(record.startTime)) + '</td>',
        '<td>' + escapeHtml(formatTime(record.endTime)) + '</td>',
        '<td>-</td>',
        '<td><span class="switch on" aria-label="活动可见"></span></td>',
        '<td><button class="switch challenge-status-switch' + (enabled ? ' on' : '') + '" type="button" data-challenge-toggle aria-label="' + (enabled ? '关闭活动' : '启用活动') + '"></button></td>',
        '<td>' + escapeHtml(record.sort || '0') + '</td>',
        '<td>admin</td>',
        '<td class="actions challenge-row-actions"><button type="button" data-challenge-edit>编辑</button><button type="button" data-challenge-toggle>' + (enabled ? '关闭' : '启用') + '</button><button class="danger" type="button" data-challenge-delete>删除</button></td>'
      ].join('');
      tbody.insertBefore(row, tbody.firstChild);
    });
  }

  function renderRedPacketRows() {
    var tbody = document.getElementById('promoActivityRows');
    var records = getRedPacketRecords();
    var existing;
    if (!tbody) {
      return;
    }
    existing = tbody.querySelectorAll('[data-red-packet-id]');
    Array.prototype.forEach.call(existing, function (row) { row.remove(); });
    records.slice().reverse().forEach(function (record) {
      var row = document.createElement('tr');
      var enabled = record.enabled !== false;
      var cycle = record.cycle || {};
      var hasCycle = (cycle.monthDays || record.monthDays || []).length || (cycle.weekDays || record.weekDays || []).length;
      var startTime = record.startTime ? formatTime(record.startTime) : '-';
      var endTime = record.longTerm === true ? '长期有效' : (record.endTime ? formatTime(record.endTime) : '-');
      row.setAttribute('data-red-packet-id', record.id);
      row.setAttribute('data-activity-type', '红包雨');
      row.innerHTML = [
        '<td>' + escapeHtml(record.name) + '</td>',
        scopeCell(record, record.turnoverGameType),
        '<td>' + escapeHtml(record.title || record.name) + '</td>',
        '<td>红包雨（Red Packet Rain）</td>',
        '<td>—</td>',
        '<td>' + escapeHtml(startTime) + '</td>',
        '<td>' + escapeHtml(endTime) + '</td>',
        '<td>' + (hasCycle ? '按所选周期' : '每天') + '</td>',
        '<td>—</td>',
        '<td>按档位配置</td>',
        '<td><span class="switch on" aria-label="活动可见"></span></td>',
        '<td><button class="switch red-packet-status-switch' + (enabled ? ' on' : '') + '" type="button" data-red-packet-toggle aria-label="' + (enabled ? '关闭活动' : '启用活动') + '"></button></td>',
        '<td>—</td>',
        '<td>admin</td>',
        '<td class="actions red-packet-row-actions"><button type="button" data-red-packet-edit>编辑</button><button type="button" data-red-packet-toggle>' + (enabled ? '关闭' : '启用') + '</button><button class="danger" type="button" data-red-packet-delete>删除</button></td>'
      ].join('');
      tbody.insertBefore(row, tbody.firstChild);
    });
  }

  function getMonthlyCheckinWagerMultiple(record) {
    var dailyReward = ((record.dailyRewards || []).find(function (item) { return item.wagerMultiple; }) || {}).wagerMultiple;
    var milestone = ((record.milestones || []).find(function (item) { return item.wagerMultiple; }) || {}).wagerMultiple;
    return record.wagerMultiple || dailyReward || milestone || '1';
  }

  function renderMonthlyCheckinRows() {
    var tbody = document.getElementById('promoActivityRows');
    var records = getMonthlyCheckinRecords();
    if (!tbody) { return; }
    Array.prototype.forEach.call(tbody.querySelectorAll('[data-monthly-checkin-id]'), function (row) { row.remove(); });
    records.slice().reverse().forEach(function (record) {
      var row = document.createElement('tr');
      var enabled = record.enabled !== false;
      row.setAttribute('data-monthly-checkin-id', record.id);
      row.innerHTML = [
        '<td>' + escapeHtml(record.name) + '</td>',
        '<td>-</td>',
        '<td title="' + escapeHtml(record.title) + '">' + escapeHtml(record.title) + '</td>',
        '<td>月签到</td>',
        '<td>' + escapeHtml(formatTime(record.startTime)) + '</td>',
        '<td>' + (record.longTerm ? '长期有效' : escapeHtml(formatTime(record.endTime))) + '</td>',
        '<td>' + escapeHtml(getMonthlyCheckinWagerMultiple(record)) + '</td>',
        '<td>-</td>',
        '<td><button class="switch' + (enabled ? ' on' : '') + '" type="button" data-monthly-checkin-toggle aria-label="' + (enabled ? '关闭活动' : '启用活动') + '"></button></td>',
        '<td>' + escapeHtml(record.sort || '0') + '</td>',
        '<td>admin</td>',
        '<td class="actions"><button type="button" data-monthly-checkin-edit>编辑</button><button class="danger" type="button" data-monthly-checkin-delete>删除</button></td>'
      ].join('');
      tbody.insertBefore(row, tbody.firstChild);
    });
  }

  function updateMonthlyCheckinRecord(id, updater) {
    var records = getMonthlyCheckinRecords().map(function (record) {
      if (record.id === id) { updater(record); }
      return record;
    });
    setMonthlyCheckinRecords(records);
    renderMonthlyCheckinRows();
    applyActivityFilter();
  }

  function updateRecord(id, updater) {
    var records = getRecords();
    records = records.map(function (record) {
      if (record.id === id) { updater(record); }
      return record;
    });
    setRecords(records);
    renderChallengeRows();
    applyActivityFilter();
  }

  function updateRedPacketRecord(id, updater) {
    var records = getRedPacketRecords();
    records = records.map(function (record) {
      if (record.id === id) { updater(record); }
      return record;
    });
    setRedPacketRecords(records);
    renderRedPacketRows();
    applyActivityFilter();
  }

  document.addEventListener('DOMContentLoaded', function () {
    var createButton = document.getElementById('createActivityBtn');
    var tbody = document.getElementById('promoActivityRows');
    var specialPackFeedback = document.getElementById('specialPackSaveFeedback');
    if (specialPackFeedback && new URLSearchParams(window.location.search).get('specialPackSaved') === '1') { specialPackFeedback.hidden = false; }
    var typeFilter = document.getElementById('activityTypeFilter');
    var nameFilter = document.getElementById('activityNameFilter');
    var searchButton = document.getElementById('searchActivitiesBtn');
    var resetButton = document.getElementById('resetActivitiesBtn');
    var requestedType = new URLSearchParams(window.location.search).get('activityType');
    var rechargeFeedback = document.getElementById('rechargeGiftSaveFeedback');
    if (rechargeFeedback && new URLSearchParams(window.location.search).get('rechargeGiftSaved') === '1') {
      rechargeFeedback.textContent = (requestedType === '笔笔送' ? '笔笔送' : '每日累充') + '配置已保存';
      rechargeFeedback.hidden = false;
      window.setTimeout(function () { rechargeFeedback.hidden = true; }, 3000);
    }
    if (requestedType === '充值送金' || requestedType === '累计充值送金') { requestedType = '每日累充'; }
    if (['砍一刀', '每日累充', '笔笔送'].includes(requestedType) && typeFilter) {
      typeFilter.value = requestedType;
      activeActivityType = requestedType;
    }
    renderFirstRechargeScopes();
    renderChallengeRows();
    renderNewUserGiftRows();
    renderRedPacketRows();
    renderMonthlyCheckinRows();
    renderRechargeGiftRows();
    renderWeeklyCardRows();
    renderSpecialPackRows();
    renderBargainRows();
    renderLuckyWheelRows();
    renderRewardWheelRows();
    renderCouponTaskRows();
    applyActivityFilter();

    if (window.addEventListener) {
      window.addEventListener('storage', function (event) {
        if (event.storageArea && event.storageArea !== window.localStorage) { return; }
        if (event.key === BARGAIN_STORAGE_KEY || event.key === null) { renderBargainRows(); }
        if (event.key === RECHARGE_GIFT_STORAGE_KEY || event.key === null) { renderRechargeGiftRows(); }
        if (event.key === REWARD_WHEEL_STORAGE_KEY || event.key === null) { renderRewardWheelRows(); }
      });
    }

    if (searchButton && typeFilter) {
      searchButton.addEventListener('click', function () {
        activeActivityType = typeFilter.value;
        activeActivityName = nameFilter ? nameFilter.value.trim() : '';
        applyActivityFilter();
      });
    }
    if (resetButton && typeFilter) {
      resetButton.addEventListener('click', function () {
        typeFilter.selectedIndex = 0;
        if (nameFilter) { nameFilter.value = ''; }
        activeActivityType = '全部类型';
        activeActivityName = '';
        applyActivityFilter();
      });
    }
    if (nameFilter && searchButton) {
      nameFilter.addEventListener('keydown', function (event) {
        if (event.key === 'Enter') { event.preventDefault(); searchButton.click(); }
      });
    }

    if (createButton) {
      createButton.addEventListener('click', function () {
        window.location.href = '新增活动.html' + (['每日累充', '笔笔送'].includes(activeActivityType) ? '?template=' + encodeURIComponent(activeActivityType) : '');
      });
    }

    if (tbody) {
      tbody.addEventListener('click', function (event) {
        var challengeRow = event.target.closest('[data-challenge-id]');
        var redPacketRow = event.target.closest('[data-red-packet-id]');
        var monthlyCheckinRow = event.target.closest('[data-monthly-checkin-id]');
        var rechargeGiftRow = event.target.closest('[data-recharge-gift-id]');
        var newUserGiftRow = event.target.closest('[data-new-user-gift-id]');
        var weeklyCardRow = event.target.closest('[data-weekly-card-id]');
        var specialPackRow = event.target.closest('[data-special-pack-id]');
        var bargainRow = event.target.closest('[data-bargain-id]');
        var luckyWheelRow = event.target.closest('[data-lucky-wheel-id]');
        var rewardWheelRow = event.target.closest('[data-reward-wheel-id]');
        var couponTaskRow = event.target.closest('[data-coupon-task-id]');
        var toggle = event.target.closest('[data-challenge-toggle]');
        var redPacketToggle = event.target.closest('[data-red-packet-toggle]');
        var id;
        if (couponTaskRow) {
          id = couponTaskRow.getAttribute('data-coupon-task-id');
          if (event.target.closest('[data-coupon-task-edit]')) {
            event.preventDefault();
            window.location.href = '票券中心.html?tab=tasks';
            return;
          }
          if (event.target.closest('[data-coupon-task-toggle]')) {
            updateCouponTaskRecord(id, function (record) { record.enabled = record.enabled === false; });
            return;
          }
          return;
        }
        if (bargainRow) {
          id = bargainRow.getAttribute('data-bargain-id');
          if (event.target.closest('[data-bargain-view]')) {
            window.location.href = '新增活动.html?template=' + encodeURIComponent('砍一刀') + '&bargainId=' + encodeURIComponent(id) + '&mode=view';
            return;
          }
          if (event.target.closest('[data-bargain-edit]')) {
            window.location.href = '新增活动.html?template=' + encodeURIComponent('砍一刀') + '&bargainId=' + encodeURIComponent(id);
            return;
          }
          if (event.target.closest('[data-bargain-toggle]')) {
            updateBargainRecord(id);
            return;
          }
          if (event.target.closest('[data-bargain-delete]') && window.confirm('确定删除该砍一刀活动吗？删除后不可恢复。')) {
            var bargainRecords = getBargainRecords();
            if (bargainRecords && setBargainRecords(bargainRecords.filter(function (record) { return record.id !== id; }))) {
              renderBargainRows();
            }
          }
          return;
        }
        if (specialPackRow) {
          id = specialPackRow.getAttribute('data-special-pack-id');
          if (event.target.closest('[data-special-pack-edit]')) {
            window.location.href = '新增活动.html?template=' + encodeURIComponent('特惠礼包') + '&specialPackId=' + encodeURIComponent(id);
            return;
          }
          if (event.target.closest('[data-special-pack-toggle]')) {
            updateSpecialPackRecord(id);
            return;
          }
          if (event.target.closest('[data-special-pack-delete]') && window.confirm('确定删除该特惠礼包活动吗？删除后不可恢复。')) {
            var specialPackRecords = getSpecialPackRecords();
            if (specialPackRecords && setSpecialPackRecords(specialPackRecords.filter(function (record) { return record.id !== id; }))) {
              renderSpecialPackRows();
            }
          }
          return;
        }
        if (weeklyCardRow) {
          id = weeklyCardRow.getAttribute('data-weekly-card-id');
          if (event.target.closest('[data-weekly-card-edit]')) {
            window.location.href = '新增活动.html?weeklyCardId=' + encodeURIComponent(id);
            return;
          }
          if (event.target.closest('[data-weekly-card-toggle]')) {
            updateWeeklyCardRecord(id);
            return;
          }
          if (event.target.closest('[data-weekly-card-delete]') && window.confirm('确定删除该周卡活动吗？删除后不可恢复。')) {
            var weeklyCardRecords = getWeeklyCardRecords();
            if (weeklyCardRecords && setWeeklyCardRecords(weeklyCardRecords.filter(function (record) { return record.id !== id; }))) {
              renderWeeklyCardRows();
            }
          }
          return;
        }
        if (luckyWheelRow) {
          id = luckyWheelRow.getAttribute('data-lucky-wheel-id');
          if (event.target.closest('[data-lucky-wheel-edit]')) {
            window.location.href = '新增活动.html?luckyWheelId=' + encodeURIComponent(id);
            return;
          }
          if (event.target.closest('[data-lucky-wheel-toggle]')) {
            updateLuckyWheelRecord(id);
            return;
          }
          if (event.target.closest('[data-lucky-wheel-delete]') && window.confirm('确定删除该每日转盘活动吗？删除后不可恢复。')) {
            var luckyWheelRecords = getLuckyWheelRecords();
            if (luckyWheelRecords && setLuckyWheelRecords(luckyWheelRecords.filter(function (record) { return record.id !== id; }))) {
              renderLuckyWheelRows();
            }
          }
          return;
        }
        if (rewardWheelRow) {
          id = rewardWheelRow.getAttribute('data-reward-wheel-id');
          if (event.target.closest('[data-reward-wheel-edit]')) {
            window.location.href = '新增活动.html?rewardWheelId=' + encodeURIComponent(id);
            return;
          }
          if (event.target.closest('[data-reward-wheel-toggle]')) {
            updateRewardWheelRecord(id);
            return;
          }
          if (event.target.closest('[data-reward-wheel-delete]') && window.confirm('确定删除该 Prize Wheel 活动吗？删除后不可恢复。')) {
            var rewardWheelRecords = getRewardWheelRecords();
            if (rewardWheelRecords && setRewardWheelRecords(rewardWheelRecords.filter(function (record) { return record.id !== id; }))) {
              renderRewardWheelRows();
            }
          }
          return;
        }
        if (newUserGiftRow) {
          id = newUserGiftRow.getAttribute('data-new-user-gift-id');
          if (event.target.closest('[data-new-user-gift-view], [data-new-user-gift-edit]')) {
            window.location.href = '新增活动.html?template=' + encodeURIComponent('新客礼包') + '&newUserGiftId=' + encodeURIComponent(id) +
              (event.target.closest('[data-new-user-gift-view]') ? '&mode=view' : '');
            return;
          }
          if (event.target.closest('[data-new-user-gift-visible]')) {
            updateNewUserGiftRecord(id, 'visible');
            return;
          }
          if (event.target.closest('[data-new-user-gift-enabled]')) {
            updateNewUserGiftRecord(id, 'enabled');
            return;
          }
          if (event.target.closest('[data-new-user-gift-delete]') && window.confirm('确定删除该新客礼包活动吗？删除后不可恢复。')) {
            var newUserGiftRecords = getNewUserGiftRecords();
            if (newUserGiftRecords && setNewUserGiftRecords(newUserGiftRecords.filter(function (record) { return record.id !== id; }))) {
              renderNewUserGiftRows();
            }
          }
          return;
        }
        if (rechargeGiftRow) {
          id = rechargeGiftRow.getAttribute('data-recharge-gift-id');
          if (event.target.closest('[data-recharge-gift-view], [data-recharge-gift-edit]')) {
            var idKey = rechargeGiftRow.getAttribute('data-activity-type') === '笔笔送' ? 'depositBonusId' : 'rechargeGiftId';
            window.location.href = '新增活动.html?' + idKey + '=' + encodeURIComponent(id) +
              (event.target.closest('[data-recharge-gift-view]') ? '&mode=view' : '');
            return;
          }
          if (event.target.closest('[data-recharge-gift-visible]')) {
            updateRechargeGiftRecord(id, 'visible');
            return;
          }
          if (event.target.closest('[data-recharge-gift-enabled]')) {
            updateRechargeGiftRecord(id, 'enabled');
            return;
          }
          if (event.target.closest('[data-recharge-gift-delete]') && window.confirm('确定删除该充值活动吗？删除后不可恢复。')) {
            var rechargeGiftRecords = getRechargeGiftRecords();
            if (rechargeGiftRecords && setRechargeGiftRecords(rechargeGiftRecords.filter(function (record) { return record.id !== id; }))) {
              renderRechargeGiftRows();
            }
          }
          return;
        }
        if (monthlyCheckinRow) {
          id = monthlyCheckinRow.getAttribute('data-monthly-checkin-id');
          if (event.target.closest('[data-monthly-checkin-edit]')) {
            window.location.href = '新增活动.html?monthlyCheckinId=' + encodeURIComponent(id);
            return;
          }
          if (event.target.closest('[data-monthly-checkin-toggle]')) {
            updateMonthlyCheckinRecord(id, function (record) { record.enabled = record.enabled === false; });
            return;
          }
          if (event.target.closest('[data-monthly-checkin-delete]') && window.confirm('确定删除该月签到活动吗？删除后不可恢复。')) {
            setMonthlyCheckinRecords(getMonthlyCheckinRecords().filter(function (record) { return record.id !== id; }));
            renderMonthlyCheckinRows();
            applyActivityFilter();
          }
          return;
        }
        if (redPacketRow) {
          id = redPacketRow.getAttribute('data-red-packet-id');
          if (event.target.closest('.switch') && !redPacketToggle) {
            event.target.closest('.switch').classList.toggle('on');
            return;
          }
          if (event.target.closest('[data-red-packet-edit]')) {
            window.location.href = '新增活动.html?redPacketId=' + encodeURIComponent(id);
            return;
          }
          if (redPacketToggle) {
            updateRedPacketRecord(id, function (record) { record.enabled = record.enabled === false; });
            return;
          }
          if (event.target.closest('[data-red-packet-delete]') && window.confirm('确定删除该红包雨活动吗？删除后不可恢复。')) {
            setRedPacketRecords(getRedPacketRecords().filter(function (record) { return record.id !== id; }));
            renderRedPacketRows();
            applyActivityFilter();
          }
          return;
        }
        if (!challengeRow) {
          var genericSwitch = event.target.closest('.switch');
          if (genericSwitch) { genericSwitch.classList.toggle('on'); }
          return;
        }
        id = challengeRow.getAttribute('data-challenge-id');
        if (event.target.closest('[data-challenge-edit]')) {
          window.location.href = '新增活动.html?challengeId=' + encodeURIComponent(id);
          return;
        }
        if (toggle) {
          updateRecord(id, function (record) {
            record.enabled = record.enabled === false;
            record.status = record.enabled ? '开放' : '关闭';
          });
          return;
        }
        if (event.target.closest('[data-challenge-delete]') && window.confirm('确定删除该连续挑战活动吗？删除后不可恢复。')) {
          setRecords(getRecords().filter(function (record) { return record.id !== id; }));
          renderChallengeRows();
          applyActivityFilter();
        }
      });
    }

    document.querySelectorAll('.switch').forEach(function (toggle) {
      if (toggle.closest('[data-challenge-id], [data-red-packet-id], [data-monthly-checkin-id], [data-recharge-gift-id], [data-new-user-gift-id], [data-weekly-card-id], [data-special-pack-id], [data-bargain-id], [data-lucky-wheel-id], [data-reward-wheel-id], [data-coupon-task-id]')) { return; }
      toggle.addEventListener('click', function () { toggle.classList.toggle('on'); });
    });
  });
})();
