(function () {
  'use strict';
  var STORAGE_KEY = 'promoBargainActivities';
  var LIST_URL = '优惠活动列表.html?activityType=' + encodeURIComponent('砍一刀');
  var params = new URLSearchParams(window.location.search);
  var editId = params.get('bargainId');
  var isReadOnly = params.get('mode') === 'view';
  var invalidEdit = false;
  var editor = null;
  var returnFocus = null;
  var baseWasInert = false;
  var TYPES = {
    depositCount: { label: '完成充值', kind: 'count', prefix: '累计完成充值 ', suffix: ' 次' },
    wagerCount: { label: '完成打码', kind: 'count', prefix: '累计有效投注 ', suffix: ' 次' },
    depositAmount: { label: '累计充值', kind: 'amount', prefix: '累计充值达到 ', suffix: '' },
    wagerAmount: { label: '累计有效打码', kind: 'amount', prefix: '累计有效打码达到 ', suffix: '' },
    phone: { label: '绑定手机', kind: 'once', prefix: '完成手机绑定' },
    email: { label: '绑定邮箱', kind: 'once', prefix: '完成邮箱绑定' },
    app: { label: '下载 / 使用官方 App', kind: 'once', prefix: '下载 / 使用官方 App' }
  };
  var INVITE_TYPES = ['phone', 'email', 'depositAmount', 'wagerAmount'];
  var initialTasks = defaultInitialTasks();
  var personalTasks = defaultPersonalTasks();
  var invitationTasks = defaultInvitationTasks();

  function byId(id) { return document.getElementById(id); }
  function all(selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); }
  function copy(value) { return JSON.parse(JSON.stringify(value)); }
  function uid() { return 'bargain-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10); }
  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function isInteger(value, min) { return /^\d+$/.test(String(value)) && Number.isSafeInteger(Number(value)) && Number(value) >= min; }
  function defaultInitialTasks() {
    return [
      { id: 'initial-official', name: '官方赠送', description: '活动开始后可手动领取', rewardCuts: 1 },
      { id: 'initial-premium', name: '精英玩家赠送', description: '活动开始后可手动领取', rewardCuts: 1 }
    ];
  }
  function defaultPersonalTasks() {
    return [
      { id: 'default-deposit', type: 'depositCount', threshold: '3', rewardCuts: 1, isDefault: true },
      { id: 'default-wager', type: 'wagerCount', threshold: '3', rewardCuts: 1, isDefault: true }
    ];
  }
  function defaultInvitationTasks() {
    return [
      { id: 'invite-deposit', name: '邀请任务 1', conditions: [{ type: 'depositAmount', threshold: '99' }], rewardCuts: 1 },
      { id: 'invite-wager', name: '邀请任务 2', conditions: [{ type: 'wagerAmount', threshold: '299' }], rewardCuts: 1 }
    ];
  }
  function decimalHundredths(value, allowZero) {
    var match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(value));
    if (!match) { return null; }
    var number = Number(match[1]) * 100 + Number(((match[2] || '') + '00').slice(0, 2));
    return Number.isSafeInteger(number) && (allowZero ? number >= 0 : number > 0) ? number : null;
  }
  function decimalText(number) {
    return String(Math.floor(number / 100)) + (number % 100 ? '.' + String(number % 100).padStart(2, '0').replace(/0+$/, '') : '');
  }
  function parseList(value) {
    return String(value || '').split(/[,，、]/).map(function (item) { return item.trim(); }).filter(Boolean);
  }
  function radioValue(name) {
    var selected = document.querySelector('input[name="' + name + '"]:checked');
    return selected ? selected.value : 'unlimited';
  }
  function setRadioValue(name, value) {
    all('input[name="' + name + '"]').forEach(function (input) { input.checked = input.value === value; });
  }
  function renderUserTagOptions() {
    var container = byId('bargainUserTagOptions');
    var store = window.MemberTagStore;
    var tags = store && typeof store.getTags === 'function' ? store.getTags() : [];
    tags = Array.isArray(tags) ? tags.filter(function (tag) {
      return tag && typeof tag.id === 'string' && typeof tag.name === 'string' && tag.enabled !== false;
    }) : [];
    container.innerHTML = tags.length ? tags.map(function (tag) {
      return '<label class="ba-tag-option"><input type="checkbox" data-ba-user-tag value="' + escapeHtml(tag.id) + '"><span>' + escapeHtml(tag.name) + '</span></label>';
    }).join('') : '<span class="ba-hint">暂无可选标签，请先在用户标签管理中配置。</span>';
  }
  function normalizeRecord(record) {
    var normalized = copy(record);
    var oldInitial = Array.isArray(normalized.initialTasks) ? normalized.initialTasks : defaultInitialTasks();
    normalized.initialTasks = oldInitial.map(function (task, index) {
      var legacyNames = { officialCut: '官方赠送', premiumGift: '精英玩家赠送' };
      return {
        id: task.id || uid(),
        name: task.name || legacyNames[task.type] || ('初始赠送任务 ' + (index + 1)),
        description: task.description || '活动开始后可手动领取',
        rewardCuts: task.rewardCuts
      };
    });
    if (!Array.isArray(normalized.personalTasks)) { normalized.personalTasks = defaultPersonalTasks(); }
    normalized.personalTasks = normalized.personalTasks.filter(function (task) { return task && task.type !== 'login'; }).map(function (task, index) {
      return Object.assign({ id: uid(), threshold: '1', rewardCuts: 1 }, task, {
        id: task.id || uid(),
        isDefault: task.isDefault === true || task.id === 'default-deposit' || task.id === 'default-wager'
      });
    });
    if (!Array.isArray(normalized.invitationTasks)) { normalized.invitationTasks = defaultInvitationTasks(); }
    normalized.invitationTasks = normalized.invitationTasks.map(function (task, index) {
      return Object.assign({}, task, {
        id: task.id || uid(),
        name: task.name || ('邀请任务 ' + (index + 1)),
        conditions: Array.isArray(task.conditions) ? task.conditions : []
      });
    });
    var oldPercent = normalized.initialPercent == null ? '85' : String(normalized.initialPercent);
    var oldTotal = normalized.totalCuts == null ? '20' : String(normalized.totalCuts);
    normalized.initialPercentMin = normalized.initialPercentMin == null ? oldPercent : String(normalized.initialPercentMin);
    normalized.initialPercentMax = normalized.initialPercentMax == null ? oldPercent : String(normalized.initialPercentMax);
    normalized.totalCutsMin = normalized.totalCutsMin == null ? oldTotal : String(normalized.totalCutsMin);
    normalized.totalCutsMax = normalized.totalCutsMax == null ? oldTotal : String(normalized.totalCutsMax);
    normalized.participationDurationMinutes = normalized.participationDurationMinutes || normalized.participationMinutes || 60;
    normalized.agentRestriction = normalized.agentRestriction || { mode: 'unlimited', targets: [] };
    normalized.userTagRestriction = normalized.userTagRestriction || { mode: 'unlimited', tags: [] };
    normalized.userTagRestriction.tags = Array.isArray(normalized.userTagRestriction.tags) ? normalized.userTagRestriction.tags : parseList(normalized.userTagRestriction.tags);
    normalized.participationApps = Array.isArray(normalized.participationApps) ? normalized.participationApps : [];
    normalized.sameDeviceLimit = normalized.sameDeviceLimit == null ? 0 : normalized.sameDeviceLimit;
    normalized.appTypes = Array.isArray(normalized.appTypes) ? normalized.appTypes : parseList(normalized.appTypes || '');
    normalized.wagerGameTypes = Array.isArray(normalized.wagerGameTypes) ? normalized.wagerGameTypes : ['电子', '棋牌', '捕鱼'];
    normalized.rewardAmount = normalized.rewardAmount == null ? '100' : normalized.rewardAmount;
    normalized.wagerMultiple = normalized.wagerMultiple == null ? '1' : normalized.wagerMultiple;
    normalized.rewardTarget = normalized.rewardTarget || '余额';
    normalized.enabled = normalized.enabled !== false;
    normalized.longTerm = normalized.longTerm === true;
    normalized.description = typeof normalized.description === 'string' ? normalized.description : '';
    normalized.descriptionHtml = typeof normalized.descriptionHtml === 'string' ? normalized.descriptionHtml : plainTextToHtml(normalized.description);
    return normalized;
  }
  function plainTextToHtml(text) {
    return text ? String(text).split(/\r?\n/).map(function (line) { return '<p>' + (escapeHtml(line) || '<br>') + '</p>'; }).join('') : '';
  }
  function sanitizeDescription(html) {
    var template = document.createElement('template');
    template.innerHTML = html || '';
    function clean(parent) {
      Array.prototype.slice.call(parent.childNodes).forEach(function (node) {
        if (node.nodeType !== 1) { if (node.nodeType !== 3) { node.remove(); } return; }
        if (/^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|SVG|MATH|LINK|META|IMG|VIDEO|AUDIO|TEMPLATE)$/.test(node.tagName)) { node.remove(); return; }
        clean(node);
        if (!/^(P|DIV|BR|STRONG|B|EM|I|U|UL|OL|LI|H2|H3|BLOCKQUOTE)$/.test(node.tagName)) {
          while (node.firstChild) { parent.insertBefore(node.firstChild, node); }
          node.remove();
          return;
        }
        Array.prototype.slice.call(node.attributes).forEach(function (attr) { node.removeAttribute(attr.name); });
      });
    }
    clean(template.content);
    return template.innerHTML;
  }
  function descriptionText() {
    var node = byId('bargainDescription');
    return String(node.innerText || node.textContent || '').replace(/\u00a0/g, ' ').replace(/\r\n/g, '\n').trim();
  }
  function fail(message, errorId) {
    var node = byId(errorId || 'bargainError');
    node.textContent = message;
    node.hidden = false;
    node.scrollIntoView({ block: 'nearest' });
    return false;
  }
  function clearError() {
    if (!invalidEdit) {
      byId('bargainError').textContent = '';
      byId('bargainError').hidden = true;
    }
  }
  function getRecords() {
    var records = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]');
    var ids = new Set();
    if (!Array.isArray(records) || records.some(function (record) {
      if (!record || typeof record.id !== 'string' || !record.id || ids.has(record.id)) { return true; }
      ids.add(record.id);
      return false;
    })) { throw new Error('Invalid bargain activity storage'); }
    return records;
  }
  function taskCondition(task) {
    var meta = TYPES[task.type];
    if (!meta) { return '—'; }
    return meta.prefix + (meta.kind === 'once' ? '' : task.threshold + meta.suffix);
  }
  function conditionSignature(conditions) {
    return INVITE_TYPES.filter(function (type) {
      return conditions.some(function (item) { return item.type === type; });
    }).join('|');
  }
  function personalSignature(task) {
    return task.type + ':' + (TYPES[task.type] && TYPES[task.type].kind === 'amount' ? decimalHundredths(task.threshold, false) : Number(task.threshold));
  }
  function validateTask(task, kind, tasks) {
    if (!task || typeof task.id !== 'string' || !task.id || !isInteger(task.rewardCuts, 1)) { return '赠送刀数须为大于 0 的整数。'; }
    if (tasks.some(function (item) { return item.id === task.id; })) { return '任务编号重复，请重新添加任务。'; }
    if ((kind === 'initial' || kind === 'invitation') && (!task.name || !task.name.trim() || task.name.length > 40)) { return '任务名称须填写且不超过 40 字。'; }
    if (kind === 'initial') {
      if (typeof task.description !== 'string' || !task.description.trim() || task.description.length > 200) { return '领取说明须填写且不超过 200 字。'; }
      return '';
    }
    if (kind === 'personal') {
      var meta = Object.prototype.hasOwnProperty.call(TYPES, task.type) ? TYPES[task.type] : null;
      if (!meta || (meta.kind === 'amount' ? decimalHundredths(task.threshold, false) === null : meta.kind === 'count' && !isInteger(task.threshold, 1))) { return '请填写有效的任务达标条件。'; }
      if (tasks.some(function (item) { return personalSignature(item) === personalSignature(task); })) { return '已存在相同类型及达标条件的个人任务。'; }
      return '';
    }
    if (!Array.isArray(task.conditions) || !task.conditions.length || task.conditions.length > 4) { return '邀请任务至少选择一项好友完成条件。'; }
    var types = new Set();
    for (var i = 0; i < task.conditions.length; i++) {
      var condition = task.conditions[i];
      if (!condition || INVITE_TYPES.indexOf(condition.type) < 0 || types.has(condition.type)) { return '邀请任务条件异常。'; }
      types.add(condition.type);
      if (TYPES[condition.type].kind === 'amount' && decimalHundredths(condition.threshold, false) === null) { return '充值和有效打码门槛须大于 0，最多保留 2 位小数。'; }
    }
    if (tasks.length >= 15 && !tasks.some(function (item) { return item.id === task.id; })) { return '邀请任务最多配置 15 种条件组合。'; }
    if (tasks.some(function (item) { return item.id !== task.id && conditionSignature(item.conditions) === conditionSignature(task.conditions); })) { return '同一好友条件组合仅可配置一次。'; }
    return '';
  }
  function initialCutsFor(tasks) {
    if (!Array.isArray(tasks)) { return null; }
    var ids = new Set(), sum = 0;
    for (var i = 0; i < tasks.length; i++) {
      var task = tasks[i];
      if (!task || typeof task.id !== 'string' || !task.id || ids.has(task.id) ||
          typeof task.name !== 'string' || !task.name.trim() || typeof task.description !== 'string' ||
          !task.description.trim() || !isInteger(task.rewardCuts, 1)) { return null; }
      ids.add(task.id);
      sum += Number(task.rewardCuts);
    }
    return Number.isSafeInteger(sum) ? sum : null;
  }
  function validateTasks(record) {
    if (!Array.isArray(record.initialTasks) || !Array.isArray(record.personalTasks) || !Array.isArray(record.invitationTasks)) { return '任务配置异常，请重新打开活动。'; }
    var groups = [record.initialTasks, record.personalTasks, record.invitationTasks];
    var kinds = ['initial', 'personal', 'invitation'];
    var labels = ['初始赠送任务：', '个人任务：', '邀请任务：'];
    for (var group = 0; group < groups.length; group++) {
      for (var i = 0; i < groups[group].length; i++) {
        var error = validateTask(groups[group][i], kinds[group], groups[group].slice(0, i));
        if (error) { return labels[group] + error; }
      }
    }
    if (!record.personalTasks.some(function (task) { return task.type === 'depositCount' && task.isDefault === true; }) ||
        !record.personalTasks.some(function (task) { return task.type === 'wagerCount' && task.isDefault === true; })) { return '请保留完成充值、完成打码两项默认任务。'; }
    return '';
  }
  function validateRecord(record) {
    if (!record || !record.name.trim() || !record.title.trim() || record.name.length > 40 || record.title.length > 60) { return '请填写活动名称（40 字内）和活动标题（60 字内）。'; }
    var start = new Date(record.startTime).getTime(), end = new Date(record.endTime).getTime();
    if (!Number.isFinite(start) || (!record.longTerm && (!Number.isFinite(end) || end <= start))) { return '请配置活动时间，结束时间须晚于开始时间。'; }
    if (!isInteger(record.participationDurationMinutes, 1)) { return '活动参与时长须为正整数分钟。'; }
    if (['余额', '存钱罐'].indexOf(record.rewardTarget) < 0) { return '请选择中奖金额目标。'; }
    if (record.agentRestriction.mode !== 'unlimited' && !record.agentRestriction.targets.length) { return '选择代理限制方式后，请填写限制对象。'; }
    if (record.userTagRestriction.mode !== 'unlimited' && !record.userTagRestriction.tags.length) { return '选择标签限制方式后，请至少选择一个标签。'; }
    if (!isInteger(record.sameDeviceLimit, 0)) { return '同设备参与限制须为不小于 0 的整数。'; }
    if (decimalHundredths(record.wagerMultiple, true) === null) { return '打码倍数须不小于 0，最多保留 2 位小数。'; }
    if (Number(record.wagerMultiple) > 0 && !record.wagerGameTypes.length) { return '打码倍数大于 0 时，至少选择一种适用游戏类型。'; }
    var minPercent = decimalHundredths(record.initialPercentMin, true), maxPercent = decimalHundredths(record.initialPercentMax, true);
    if (minPercent === null || maxPercent === null || minPercent >= 10000 || maxPercent >= 10000 || minPercent > maxPercent) { return '初始百分比须在 0 至 99.99 之间，且最小值不能大于最大值。'; }
    var initial = initialCutsFor(record.initialTasks);
    if (initial === null) { return '请检查初始赠送任务名称、说明和赠送刀数。'; }
    if (!isInteger(record.totalCutsMin, initial + 1) || !isInteger(record.totalCutsMax, initial + 1) || Number(record.totalCutsMin) > Number(record.totalCutsMax)) { return '获奖总刀数须为整数区间，最小值须大于初始赠送合计且不能大于最大值。'; }
    if (decimalHundredths(record.rewardAmount, false) === null) { return '最终奖励金额须大于 0，最多保留 2 位小数。'; }
    if (typeof record.description !== 'string' || record.description.length > 4000 || typeof record.descriptionHtml !== 'string') { return '活动说明最多填写 4000 字。'; }
    return validateTasks(record);
  }
  function renderTasks() {
    var initialBody = byId('bargainInitialRows');
    var personalBody = byId('bargainPersonalRows');
    var invitationBody = byId('bargainInvitationRows');
    initialBody.innerHTML = initialTasks.length ? initialTasks.map(function (task) {
      return '<tr><td>' + escapeHtml(task.name) + '</td><td>' + escapeHtml(task.description) + '</td><td>' + escapeHtml(task.rewardCuts) + ' 刀</td><td>' + taskActions(task, 'initial') + '</td></tr>';
    }).join('') : '<tr><td class="ba-empty" colspan="4">暂无初始赠送任务，可新增任务。</td></tr>';
    personalBody.innerHTML = personalTasks.length ? personalTasks.map(function (task) {
      return '<tr><td>' + escapeHtml(TYPES[task.type] ? TYPES[task.type].label : '个人任务') + (task.isDefault ? '<span class="ba-tag">默认</span>' : '') + '</td><td>' + escapeHtml(taskCondition(task)) + '</td><td>' + escapeHtml(task.rewardCuts) + ' 刀</td><td>' + taskActions(task, 'personal') + '</td></tr>';
    }).join('') : '<tr><td class="ba-empty" colspan="4">暂无个人任务。</td></tr>';
    invitationBody.innerHTML = invitationTasks.length ? invitationTasks.map(function (task) {
      return '<tr><td>' + escapeHtml(task.name) + '</td><td>' + task.conditions.map(function (condition) {
        return escapeHtml(TYPES[condition.type] && TYPES[condition.type].kind === 'amount' ? taskCondition(condition) : TYPES[condition.type] ? TYPES[condition.type].label : condition.type);
      }).join(' + ') + '</td><td>' + escapeHtml(task.rewardCuts) + ' 刀</td><td>' + taskActions(task, 'invitation') + '</td></tr>';
    }).join('') : '<tr><td class="ba-empty" colspan="4">暂无邀请任务，可添加任务。</td></tr>';
    var total = initialCutsFor(initialTasks);
    byId('bargainInitialCuts').textContent = total === null ? '配置异常' : total + ' 刀';
    byId('bargainInitialTotal').textContent = total === null ? '配置异常' : total + ' 刀';
    syncProgress();
  }
  function taskActions(task, kind) {
    var attrs = ' data-ba-kind="' + kind + '" data-ba-task="' + escapeHtml(task.id) + '"';
    return '<button class="ba-link" type="button" data-ba-edit' + attrs + '>编辑</button>' +
      (kind === 'personal' && task.isDefault ? '' : '<button class="ba-link ba-danger" type="button" data-ba-delete' + attrs + '>移除</button>');
  }
  function syncProgress() {
    var total = initialCutsFor(initialTasks);
    byId('bargainInitialCuts').textContent = total === null ? '请检查任务配置' : total + ' 刀';
    byId('bargainInitialTotal').textContent = total === null ? '请检查任务配置' : total + ' 刀';
    var min = byId('bargainTotalCutsMin').value;
    var max = byId('bargainTotalCutsMax').value;
    var minPercent = byId('bargainInitialPercentMin').value;
    var maxPercent = byId('bargainInitialPercentMax').value;
    byId('bargainProgressHint').textContent = total === null
      ? '初始赠送刀数按任务列表合计。'
      : '初始赠送合计 ' + total + ' 刀；会员参与时随机抽取 ' + minPercent + '% 至 ' + maxPercent + '% 初始进度及 ' + min + ' 至 ' + max + ' 刀，抽取结果保留在参与记录中。';
  }
  function syncLongTerm() {
    var end = byId('bargainEndTime');
    end.disabled = byId('bargainLongTerm').checked;
    end.required = !end.disabled;
  }
  function syncRestrictionFields() {
    var agentMode = radioValue('bargainAgentMode');
    var tagMode = radioValue('bargainTagMode');
    var agentRestricted = agentMode !== 'unlimited';
    var tagRestricted = tagMode !== 'unlimited';
    byId('bargainAgentObjectsField').hidden = !agentRestricted;
    byId('bargainAgentObjects').required = agentRestricted;
    byId('bargainUserTagsField').hidden = !tagRestricted;
  }
  function syncTaskFields() {
    if (!editor) { return; }
    var isInitial = editor.kind === 'initial';
    var isPersonal = editor.kind === 'personal';
    var isInvitation = editor.kind === 'invitation';
    var type = byId('bargainTaskType').value;
    var meta = TYPES[type] || TYPES.depositCount;
    byId('bargainTaskNameField').hidden = isPersonal;
    byId('bargainTaskDescriptionField').hidden = !isInitial;
    byId('bargainTaskTypeField').hidden = !isPersonal;
    byId('bargainTaskType').disabled = !isPersonal || editor.isDefault;
    byId('bargainTaskThresholdField').hidden = !isPersonal || meta.kind === 'once';
    byId('bargainTaskThresholdLabel').textContent = meta.kind === 'amount' ? '达标金额' : '达标次数';
    byId('bargainTaskThreshold').disabled = !isPersonal || meta.kind === 'once';
    byId('bargainTaskThreshold').required = isPersonal && meta.kind !== 'once';
    byId('bargainTaskThreshold').min = meta.kind === 'amount' ? '0.01' : '1';
    byId('bargainTaskThreshold').step = meta.kind === 'amount' ? '0.01' : '1';
    byId('bargainInviteConditions').hidden = !isInvitation;
  }
  function syncInviteConditions() {
    [['depositAmount', 'bargainInviteDeposit'], ['wagerAmount', 'bargainInviteWager']].forEach(function (item) {
      var selected = document.querySelector('[data-ba-condition="' + item[0] + '"]').checked;
      byId(item[1]).disabled = !selected;
      byId(item[1]).required = selected;
    });
  }
  function openTask(kind, task, opener) {
    editor = { kind: kind, id: task ? task.id : '', isDefault: Boolean(task && task.isDefault) };
    returnFocus = opener || document.activeElement;
    byId('bargainTaskModalTitle').textContent = (task ? '编辑' : '新增') + (kind === 'initial' ? '初始赠送任务' : kind === 'personal' ? '个人任务' : '邀请任务');
    byId('bargainTaskName').value = task && task.name ? task.name : (kind === 'invitation' ? '邀请任务 ' + (invitationTasks.length + 1) : '');
    byId('bargainTaskDescription').value = task && task.description ? task.description : '活动开始后可手动领取';
    byId('bargainTaskType').value = task && kind === 'personal' ? task.type : 'depositCount';
    byId('bargainTaskThreshold').value = task && kind === 'personal' ? task.threshold : (kind === 'personal' && byId('bargainTaskType').value === 'wagerAmount' ? '100' : '3');
    byId('bargainTaskRewardCuts').value = task ? String(task.rewardCuts) : '1';
    var conditions = task && kind === 'invitation' ? task.conditions : [];
    all('[data-ba-condition]').forEach(function (input) {
      input.checked = conditions.some(function (condition) { return condition.type === input.getAttribute('data-ba-condition'); });
    });
    [['depositAmount', 'bargainInviteDeposit'], ['wagerAmount', 'bargainInviteWager']].forEach(function (item) {
      var condition = conditions.find(function (entry) { return entry.type === item[0]; });
      byId(item[1]).value = condition ? condition.threshold : '';
    });
    byId('bargainTaskError').textContent = '';
    byId('bargainTaskError').hidden = true;
    syncTaskFields();
    syncInviteConditions();
    baseWasInert = Boolean(byId('base').inert);
    byId('base').inert = true;
    byId('bargainTaskModal').hidden = false;
    (kind === 'initial' ? byId('bargainTaskName') : kind === 'invitation' ? document.querySelector('[data-ba-condition="phone"]') : byId('bargainTaskThreshold')).focus();
  }
  function closeTask() {
    byId('bargainTaskModal').hidden = true;
    byId('base').inert = baseWasInert;
    editor = null;
    if (returnFocus && returnFocus.isConnected) { returnFocus.focus(); }
    returnFocus = null;
  }
  function confirmTask() {
    if (!editor) { return; }
    var task = { id: editor.id || uid(), rewardCuts: byId('bargainTaskRewardCuts').value };
    var tasks = editor.kind === 'initial' ? initialTasks : editor.kind === 'personal' ? personalTasks : invitationTasks;
    if (editor.kind === 'initial') {
      task.name = byId('bargainTaskName').value.trim();
      task.description = byId('bargainTaskDescription').value.trim();
    } else if (editor.kind === 'personal') {
      task.type = byId('bargainTaskType').value;
      task.threshold = TYPES[task.type].kind === 'once' ? '1' : byId('bargainTaskThreshold').value;
      if (editor.isDefault) { task.isDefault = true; }
    } else {
      task.name = byId('bargainTaskName').value.trim();
      task.conditions = all('[data-ba-condition]').filter(function (input) { return input.checked; }).map(function (input) {
        var type = input.getAttribute('data-ba-condition');
        var condition = { type: type };
        if (TYPES[type].kind === 'amount') {
          condition.threshold = byId(type === 'depositAmount' ? 'bargainInviteDeposit' : 'bargainInviteWager').value;
        }
        return condition;
      });
    }
    var error = validateTask(task, editor.kind, tasks.filter(function (item) { return item.id !== editor.id; }));
    if (error) { return fail(error, 'bargainTaskError'); }
    task.rewardCuts = Number(task.rewardCuts);
    if (editor.kind === 'personal') {
      task.threshold = TYPES[task.type].kind === 'amount' ? decimalText(decimalHundredths(task.threshold, false)) : String(Number(task.threshold));
    } else if (editor.kind === 'invitation') {
      task.conditions.forEach(function (condition) {
        if (TYPES[condition.type].kind === 'amount') { condition.threshold = decimalText(decimalHundredths(condition.threshold, false)); }
      });
    }
    var index = tasks.findIndex(function (item) { return item.id === editor.id; });
    if (index < 0) { tasks.push(task); } else { tasks[index] = task; }
    var kind = editor.kind, id = task.id;
    closeTask();
    renderTasks();
    clearError();
    var button = all('[data-ba-edit]').find(function (item) {
      return item.getAttribute('data-ba-kind') === kind && item.getAttribute('data-ba-task') === id;
    });
    if (button) { button.focus(); }
  }
  function collectRecord() {
    var target = document.querySelector('input[name="bargainRewardTarget"]:checked');
    return {
      id: editId || uid(),
      template: '砍一刀',
      name: byId('bargainName').value.trim(),
      title: byId('bargainTitle').value.trim(),
      startTime: byId('bargainStartTime').value,
      endTime: byId('bargainLongTerm').checked ? '' : byId('bargainEndTime').value,
      longTerm: byId('bargainLongTerm').checked,
      enabled: byId('bargainEnabled').checked,
      rewardTarget: target ? target.value : '',
      participationDurationMinutes: byId('bargainParticipationMinutes').value,
      agentRestriction: { mode: radioValue('bargainAgentMode'), targets: parseList(byId('bargainAgentObjects').value) },
      userTagRestriction: { mode: radioValue('bargainTagMode'), tags: all('[data-ba-user-tag]').filter(function (input) { return input.checked; }).map(function (input) { return input.value; }) },
      participationApps: all('[data-ba-app]').filter(function (input) { return input.checked; }).map(function (input) { return input.getAttribute('data-ba-app'); }),
      sameDeviceLimit: byId('bargainSameDeviceLimit').value,
      appTypes: parseList(byId('bargainAppTypes').value),
      wagerMultiple: byId('bargainWagerMultiple').value,
      wagerGameTypes: all('[data-ba-game-type]').filter(function (input) { return input.checked; }).map(function (input) { return input.getAttribute('data-ba-game-type'); }),
      rewardAmount: byId('bargainRewardAmount').value,
      initialPercentMin: byId('bargainInitialPercentMin').value,
      initialPercentMax: byId('bargainInitialPercentMax').value,
      totalCutsMin: byId('bargainTotalCutsMin').value,
      totalCutsMax: byId('bargainTotalCutsMax').value,
      initialTasks: copy(initialTasks),
      personalTasks: copy(personalTasks),
      invitationTasks: copy(invitationTasks),
      description: descriptionText(),
      descriptionHtml: sanitizeDescription(byId('bargainDescription').innerHTML)
    };
  }
  function saveActivity() {
    if (isReadOnly) { return false; }
    if (invalidEdit) { return fail('原活动载入失败，请返回活动列表后重新打开。'); }
    var record = collectRecord();
    var error = validateRecord(record);
    if (error) { return fail(error); }
    record.participationDurationMinutes = Number(record.participationDurationMinutes);
    record.sameDeviceLimit = Number(record.sameDeviceLimit);
    record.wagerMultiple = decimalText(decimalHundredths(record.wagerMultiple, true));
    record.rewardAmount = decimalText(decimalHundredths(record.rewardAmount, false));
    record.initialPercentMin = decimalText(decimalHundredths(record.initialPercentMin, true));
    record.initialPercentMax = decimalText(decimalHundredths(record.initialPercentMax, true));
    record.totalCutsMin = Number(record.totalCutsMin);
    record.totalCutsMax = Number(record.totalCutsMax);
    try {
      var records = getRecords();
      var index = records.findIndex(function (item) { return item.id === record.id; });
      if (editId && index < 0) { return fail('该活动已不存在，请返回活动列表后重试。'); }
      var now = new Date().toISOString();
      record.updatedAt = now;
      record.createdAt = index < 0 ? now : records[index].createdAt || now;
      if (index < 0) { records.unshift(record); } else { records[index] = record; }
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    } catch (storageError) {
      return fail('保存失败，本地存储不可用、数据异常或空间不足。当前配置已保留，请检查后重试。');
    }
    window.location.href = LIST_URL + '&bargainSaved=1';
    return true;
  }
  function setFieldValue(id, value) {
    byId(id).value = value == null ? '' : String(value);
  }
  function loadActivity() {
    if (!editId) { return; }
    var original;
    try { original = getRecords().find(function (record) { return record.id === editId; }); }
    catch (error) { invalidEdit = true; return fail('本地活动数据读取失败，请返回活动列表后重试。'); }
    if (original) { original = normalizeRecord(original); }
    if (!original) { invalidEdit = true; return fail('活动不存在，请返回活动列表后重新打开。'); }
    setFieldValue('bargainName', original.name);
    setFieldValue('bargainTitle', original.title);
    setFieldValue('bargainStartTime', original.startTime);
    setFieldValue('bargainEndTime', original.endTime || original.endTimeFallback);
    setFieldValue('bargainParticipationMinutes', original.participationDurationMinutes);
    setFieldValue('bargainSameDeviceLimit', original.sameDeviceLimit);
    setFieldValue('bargainAppTypes', (original.appTypes || []).join('、'));
    setFieldValue('bargainWagerMultiple', original.wagerMultiple);
    setFieldValue('bargainRewardAmount', original.rewardAmount);
    setFieldValue('bargainInitialPercentMin', original.initialPercentMin);
    setFieldValue('bargainInitialPercentMax', original.initialPercentMax);
    setFieldValue('bargainTotalCutsMin', original.totalCutsMin);
    setFieldValue('bargainTotalCutsMax', original.totalCutsMax);
    byId('bargainEnabled').checked = original.enabled !== false;
    byId('bargainLongTerm').checked = original.longTerm === true;
    setRadioValue('bargainAgentMode', original.agentRestriction.mode || 'unlimited');
    setFieldValue('bargainAgentObjects', (original.agentRestriction.targets || []).join('、'));
    setRadioValue('bargainTagMode', original.userTagRestriction.mode || 'unlimited');
    all('[data-ba-user-tag]').forEach(function (input) {
      input.checked = original.userTagRestriction.tags.indexOf(input.value) >= 0;
    });
    all('[data-ba-app]').forEach(function (input) {
      input.checked = original.participationApps.indexOf(input.getAttribute('data-ba-app')) >= 0;
    });
    all('[data-ba-game-type]').forEach(function (input) {
      input.checked = original.wagerGameTypes.indexOf(input.getAttribute('data-ba-game-type')) >= 0;
    });
    all('input[name="bargainRewardTarget"]').forEach(function (input) { input.checked = input.value === original.rewardTarget; });
    initialTasks = copy(original.initialTasks);
    personalTasks = copy(original.personalTasks);
    invitationTasks = copy(original.invitationTasks);
    byId('bargainDescription').innerHTML = sanitizeDescription(original.descriptionHtml);
  }
  function applyMode() {
    var title = isReadOnly ? '查看活动' : editId ? '编辑活动' : '新增活动';
    var heading = document.querySelector('#u0_text span');
    if (heading) { heading.textContent = title; }
    var pageTitle = byId('bargainPageTitle');
    if (pageTitle) { pageTitle.textContent = isReadOnly ? 'Free Cash' : title; }
    var badge = byId('bargainViewBadge');
    badge.hidden = !isReadOnly;
    var save = byId('u4');
    var cancel = byId('u5');
    if (save) { save.style.display = isReadOnly ? 'none' : ''; }
    var saveLabel = document.querySelector('#u4_text span');
    if (saveLabel) { saveLabel.textContent = '保存'; }
    if (cancel) {
      var label = cancel.querySelector('#u5_text span');
      if (label) { label.textContent = isReadOnly ? '返回' : '取消'; }
    }
    if (isReadOnly) {
      byId('bargainForm').classList.add('ba-readonly');
      all('input,select,textarea,button', byId('bargainForm')).forEach(function (node) {
        node.disabled = true;
      });
      byId('bargainDescription').setAttribute('contenteditable', 'false');
      byId('bargainDescription').setAttribute('aria-readonly', 'true');
    }
    document.title = title + ' - Free Cash';
  }
  function ready() {
    var form = byId('bargainForm');
    var modal = byId('bargainTaskModal');
    if (!form || !modal || form.getAttribute('data-ba-bound') === 'true') { return; }
    form.setAttribute('data-ba-bound', 'true');
    renderUserTagOptions();
    loadActivity();
    syncLongTerm();
    syncRestrictionFields();
    renderTasks();
    applyMode();
    byId('bargainLongTerm').addEventListener('change', syncLongTerm);
    all('input[name="bargainAgentMode"]').forEach(function (input) { input.addEventListener('change', syncRestrictionFields); });
    all('input[name="bargainTagMode"]').forEach(function (input) { input.addEventListener('change', syncRestrictionFields); });
    byId('bargainEnabled').addEventListener('change', function () {
      byId('bargainEnabledText').textContent = this.checked ? '开启' : '关闭';
    });
    ['bargainInitialPercentMin', 'bargainInitialPercentMax', 'bargainTotalCutsMin', 'bargainTotalCutsMax'].forEach(function (id) {
      byId(id).addEventListener('input', syncProgress);
    });
    form.addEventListener('submit', function (event) { event.preventDefault(); saveActivity(); });
    form.addEventListener('input', clearError);
    form.addEventListener('change', clearError);
    all('[data-ba-command]', form).forEach(function (button) {
      button.addEventListener('mousedown', function (event) { event.preventDefault(); });
      button.addEventListener('click', function () {
        byId('bargainDescription').focus();
        document.execCommand(button.getAttribute('data-ba-command'), false, null);
      });
    });
    byId('bargainDescription').addEventListener('paste', function (event) {
      event.preventDefault();
      if (!event.clipboardData) { return; }
      var html = event.clipboardData.getData('text/html');
      document.execCommand(html ? 'insertHTML' : 'insertText', false, html ? sanitizeDescription(html) : event.clipboardData.getData('text/plain'));
    });
    byId('bargainDescription').addEventListener('drop', function (event) { event.preventDefault(); });
    form.addEventListener('click', function (event) {
      var button = event.target.closest('button');
      if (!button) { return; }
      if (button.hasAttribute('data-ba-add')) { openTask(button.getAttribute('data-ba-add'), null, button); return; }
      var kind = button.getAttribute('data-ba-kind');
      var tasks = kind === 'initial' ? initialTasks : kind === 'personal' ? personalTasks : invitationTasks;
      var id = button.getAttribute('data-ba-task');
      var task = tasks.find(function (item) { return item.id === id; });
      if (!task) { return; }
      if (button.hasAttribute('data-ba-edit')) { openTask(kind, task, button); }
      else if (button.hasAttribute('data-ba-delete') && !(kind === 'personal' && task.isDefault) && window.confirm('确定移除该任务吗？保存活动后生效。')) {
        tasks.splice(tasks.indexOf(task), 1);
        renderTasks();
        clearError();
        var addButton = document.querySelector('[data-ba-add="' + kind + '"]');
        if (addButton) { addButton.focus(); }
      }
    });
    byId('bargainTaskType').addEventListener('change', function () { syncTaskFields(); });
    all('[data-ba-condition]').forEach(function (input) { input.addEventListener('change', syncInviteConditions); });
    byId('bargainTaskForm').addEventListener('submit', function (event) { event.preventDefault(); confirmTask(); });
    all('[data-ba-close]', modal).forEach(function (button) { button.addEventListener('click', closeTask); });
    modal.addEventListener('click', function (event) { if (event.target === modal) { closeTask(); } });
    modal.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') { event.preventDefault(); closeTask(); }
      if (event.key !== 'Tab') { return; }
      var nodes = all('button,input,select,textarea', modal).filter(function (node) { return !node.disabled && !node.closest('[hidden]'); });
      if (!nodes.length) { return; }
      var first = nodes[0], last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    });
    ['u4', 'u5', 'u1'].forEach(function (id, index) {
      var button = byId(id);
      if (!button) { return; }
      button.addEventListener('click', function (event) {
        if (!document.body.classList.contains('bargain-template-active')) { return; }
        event.preventDefault();
        event.stopImmediatePropagation();
        if (index === 0) { saveActivity(); } else { window.location.href = LIST_URL; }
      }, true);
    });
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', ready); } else { ready(); }
})();
