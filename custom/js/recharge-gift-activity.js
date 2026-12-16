(function () {
  'use strict';
  var data = window.RechargeActivityData;
  var STORAGE_KEY = data.key;
  var query = new URLSearchParams(window.location.search);
  var requestedId = query.get('depositBonusId') || query.get('rechargeGiftId');
  var editTemplate = data.editTemplate(query);
  function cleanDescription(html) {
    var template = document.createElement('template');
    template.innerHTML = html || '';
    template.content.querySelectorAll('script,style,iframe,object,svg,math').forEach(function (node) { node.remove(); });
    template.content.querySelectorAll('*').forEach(function (node) {
      if (!/^(P|DIV|BR|B|STRONG|I|EM|U|UL|OL|LI)$/.test(node.tagName)) {
        node.replaceWith.apply(node, Array.from(node.childNodes));
        return;
      }
      Array.from(node.attributes).forEach(function (attr) { node.removeAttribute(attr.name); });
    });
    return template.innerHTML;
  }
  function createEditor(bonus) {
    var TEMPLATE = bonus ? '笔笔送' : '每日累充';
    var LIST_URL = '优惠活动列表.html';
    var editId = editTemplate === TEMPLATE ? requestedId : null;
    var activityId = editId || (bonus ? 'deposit-bonus-' : 'recharge-gift-') + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
    var readOnly = query.get('mode') === 'view';
    var payments;
    var images = {};
    var pending = new Map();
    var original = null;
    var storageFailed = false;

    function field(id) {
      return bonus ? id.replace(/^rechargeGift/, 'depositBonus').replace(/^rg/, 'db') : id;
    }
    function byId(id) { return document.getElementById(field(id)); }
    function each(nodes, callback) { Array.prototype.forEach.call(nodes, callback); }
    function fail(message, control) {
      var error = byId('rechargeGiftError');
      error.textContent = message;
      error.hidden = false;
      if (control) { control.focus(); }
      else { error.scrollIntoView({ block: 'nearest' }); }
      return false;
    }
    function clearError() { byId('rechargeGiftError').hidden = true; }
    function getRecords() {
      var records = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]');
      if (!Array.isArray(records) || records.some(function (record) {
        return !record || typeof record !== 'object' || typeof record.id !== 'string' || !record.id;
      })) { throw new Error('Invalid activity storage'); }
      return records;
    }
    function selected(name) {
      var node = document.querySelector('input[name="' + field(name) + '"]:checked');
      return node ? node.value : '';
    }
    function setSelected(name, value) {
      each(document.querySelectorAll('input[name="' + field(name) + '"]'), function (input) { input.checked = input.value === value; });
    }
    var selection = { Members: ['全体用户'], Channels: [], Tags: [] };
    var nouns = { Channels: '渠道', Tags: '用户标签', Members: '适用人群' };
    var currentPicker, draft, choices, onConfirm;
    function catalog(kind) {
      if (kind === 'Members') {
        var members = ['全体用户'].concat(Array.from({ length: 11 }, function (_, i) { return 'VIP' + i; }), ['代理', '大R', '首充用户', '新注册用户', '高价值用户']);
        return members.map(function (name) { return { id: name, name: name }; });
      }
      try {
        var channels = kind === 'Channels';
        var raw = channels && window.localStorage.getItem('business.channel-management.v1');
        if (channels && raw === null) {
          return window.activityChannelDefaults().map(function (pair) { return { id: pair[0], name: pair[1] }; });
        }
        var items = channels ? JSON.parse(raw).channels : window.MemberTagStore.getTags();
        return (items || []).filter(function (item) {
          return item && item.id != null && item.name && item.enabled !== false && item.status !== 'disabled';
        }).map(function (item) {
          return { id: String(item.id), name: item.name + (channels && item.code ? '（' + item.code + '）' : '') };
        });
      } catch (error) { return []; }
    }
    function summary(kind) {
      var node = byId('rg' + kind + 'Summary');
      var names = new Map(catalog(kind).map(function (option) { return [option.id, option.name]; }));
      var labels = selection[kind].map(function (id) { return names.get(id) || id; });
      node.textContent = labels.length ? labels.slice(0, 2).join('、') + (labels.length > 2 ? ' 等 ' + labels.length + ' 项' : '') : '请选择' + nouns[kind];
      node.parentNode.title = labels.join('、');
    }
    function modal(title, message, action, callback, kind) {
      currentPicker = kind;
      onConfirm = callback;
      byId('rgModalTitle').textContent = title;
      byId('rgMessage').hidden = !message;
      byId('rgMessage').textContent = message;
      byId('rgChoices').hidden = !kind;
      byId('rgClear').hidden = !kind || readOnly;
      byId('rgBack').textContent = kind && action ? '取消' : (action ? '返回表单' : '关闭');
      byId('rgConfirm').hidden = !action;
      byId('rgConfirm').textContent = action;
      var dialog = byId('rgModal');
      dialog.hidden = false;
      dialog.showModal();
      if (kind) { byId('rgSearch').focus(); }
    }
    function renderOptions() {
      var root = byId('rgOptions');
      var keyword = byId('rgSearch').value.trim().toLowerCase();
      root.classList.toggle('rg-members', currentPicker === 'Members');
      root.replaceChildren();
      choices.forEach(function (item) {
        if (!(item.id + ' ' + item.name).toLowerCase().includes(keyword)) { return; }
        var label = document.createElement('label');
        var input = document.createElement('input');
        input.type = 'checkbox';
        input.value = item.id;
        input.checked = draft.has(item.id);
        input.disabled = readOnly;
        label.append(input, item.name);
        root.appendChild(label);
      });
      if (!root.childElementCount) { root.textContent = keyword ? '没有匹配的选项' : '暂无可用' + nouns[currentPicker]; }
      byId('rgSelection').textContent = '已选 ' + draft.size + ' 项';
    }
    function selectAudience(kind) {
      draft = new Set(selection[kind]);
      choices = catalog(kind);
      draft.forEach(function (id) {
        if (!choices.some(function (item) { return item.id === id; })) {
          choices.push({ id: id, name: id + (kind === 'Members' ? '' : '（当前不可用）') });
        }
      });
      byId('rgSearch').value = '';
      byId('rgSearch').placeholder = kind === 'Channels' ? '搜索渠道名称或编码' : '搜索' + nouns[kind];
      modal(nouns[kind], '', readOnly ? '' : '确定', function () {
        selection[kind] = Array.from(draft);
        summary(kind);
        clearError();
      }, kind);
      renderOptions();
    }
    function syncForm() {
      if (!bonus) { byId('rechargeGiftAmountSection').disabled = readOnly || storageFailed; }
      byId('rgChannelsField').hidden = selected('rechargeGiftAgent') === 'unlimited';
      byId('rgTagsField').hidden = selected('rechargeGiftTag') === 'unlimited';
      var longTerm = byId('rgLongTerm').checked;
      byId('rechargeGiftEnd').disabled = readOnly || longTerm;
      byId('rechargeGiftEnd').required = !longTerm;
      byId('rechargeGiftEnd').hidden = longTerm;
      byId('rechargeGiftEnd').previousElementSibling.hidden = longTerm;
    }
    function collectRecord() {
      var record = Object.assign({}, original || {});
      delete record.banner;
      delete record.wagerMultiple;
      record.id = activityId;
      record.template = TEMPLATE;
      record.name = byId('rechargeGiftName').value.trim();
      record.title = byId('rechargeGiftTitle').value.trim();
      record.startTime = byId('rechargeGiftStart').value;
      record.longTerm = byId('rgLongTerm').checked;
      record.endTime = record.longTerm ? '' : byId('rechargeGiftEnd').value;
      record.enabled = selected('rechargeGiftStatus') === 'enabled';
      record.visible = !original || original.visible !== false;
      delete record.rewardTarget;
      record.turnoverGameType = byId('rechargeGiftGameType').value;
      record.agentRestriction = { mode: selected('rechargeGiftAgent'), targets: selection.Channels.slice() };
      record.userTagRestriction = { mode: selected('rechargeGiftTag'), tags: selection.Tags.slice() };
      record.participationApps = Array.from(document.querySelectorAll('input[name="' + field('rgApp') + '"]:checked'), function (input) { return input.value; });
      record.sameDeviceEnabled = byId('rgDevice').checked;
      record.appType = byId('rgAppType').value;
      record.claimMode = selected('rechargeGiftClaim');
      record.firstRechargeOnly = byId('rechargeGiftFirst').checked;
      record.ipOnce = byId('rechargeGiftIp').checked;
      if (bonus) {
        delete record.durationHours;
        record.rewardMode = 'ratio';
        record.rechargeRewardType = 0;
        record.depositMode = 'single';
        record.trigger = '单笔充值达到配置档位';
        record.paymentRules = payments.rules();
        delete record.period;
        delete record.resetCycle;
        delete record.amountTiers;
        delete record.tiers;
        delete record.members;
      } else {
        record.durationHours = byId('rgDuration').value;
        record.localizedContent = images;
        record.descriptionHtml = cleanDescription(byId('rechargeGiftDescription').innerHTML);
        record.rewardMode = 'amount';
        record.rechargeRewardType = 1;
        record.depositMode = 'cumulative';
        record.trigger = '当日累计充值达到配置档位';
        record.period = '日';
        record.resetCycle = 'daily';
        record.members = selection.Members.slice();
        delete record.tiers;
        record.amountTiers = Array.from(byId('rechargeGiftAmountTiers').rows, function (row) {
          var deposit = row.querySelector('.rg-deposit-amount').value;
          var gift = row.querySelector('.rg-gift-amount').value;
          return { depositAmount: deposit === '' ? '' : Number(deposit), giftAmount: gift === '' ? '' : Number(gift),
            wagerMultiple: row.querySelector('.rg-multiple').value };
        });
      }
      record.sort = byId('rechargeGiftSort').value || '0';
      record.intro = byId('rgIntro').value.trim();
      record.description = bonus ? byId('rechargeGiftDescription').value : byId('rechargeGiftDescription').innerText;
      record.descriptionFormat = 'text';
      return record;
    }

    function validateTiers(tiers) {
      var rows = byId('rechargeGiftAmountTiers').rows;
      var previous = 0;
      var firstEmpty = null;
      for (var i = 0; i < tiers.length; i++) {
        var tier = tiers[i];
        var reward = tier.giftAmount;
        var deposit = rows[i].querySelector('.rg-deposit-amount');
        if (tier.depositAmount === '' && reward === '' && tier.wagerMultiple === '') {
          firstEmpty = firstEmpty || deposit;
          continue;
        }
        if (firstEmpty) { return fail('请从第一档开始连续填写充值档位。', firstEmpty); }
        var prefix = '第' + (i + 1) + '档';
        if (!(tier.depositAmount > 0)) { return fail('请填写' + prefix + '的累计充值金额。', deposit); }
        if (tier.depositAmount <= previous) { return fail(prefix + '充值金额须高于上一档。', deposit); }
        if (!(reward > 0)) {
          return fail('请填写' + prefix + '的固定奖励金额。', rows[i].querySelector('.rg-gift-amount'));
        }
        previous = tier.depositAmount;
      }
      return previous > 0 || fail('请至少配置一个充值档位。', firstEmpty);
    }
    function save(event) {
      event.preventDefault();
      if (readOnly || storageFailed) { return; }
      clearError();
      var record = collectRecord();
      if (!record.name) { return fail('请输入活动名称。', byId('rechargeGiftName')); }
      if (!record.title) { return fail('请输入活动标题。', byId('rechargeGiftTitle')); }
      if (!byId('rechargeGiftForm').reportValidity()) { return; }
      if (!record.longTerm && record.endTime <= record.startTime) { return fail('结束时间必须晚于开始时间。', byId('rechargeGiftEnd')); }
      if (record.agentRestriction.mode !== 'unlimited' && !selection.Channels.length) { return fail('请至少选择一个渠道。', byId('rgChannelsSummary').parentNode); }
      if (record.userTagRestriction.mode !== 'unlimited' && !selection.Tags.length) { return fail('请至少选择一个用户标签。', byId('rgTagsSummary').parentNode); }
      if (!record.participationApps.length) { return fail('请至少选择一个参与活动 APP。', document.querySelector('[name="' + field('rgApp') + '"]')); }
      if (!window.ActivityAppTypes.isValid(record.appType)) { return fail('请重新选择 APP 类型。', byId('rgAppType')); }
      var message;
      if (bonus) {
        var error = payments.validate();
        if (error) { return fail(error, byId('dbMethodRows').querySelector('button')); }
        message = '请核对各充值方式的适用 VIP、单笔金额、赠送比例、上限和打码倍数。';
      } else {
        if (!(Number(record.durationHours) > 0)) { return fail('活动持续时间须大于 0 小时。', byId('rgDuration')); }
        if (!record.members.length) { return fail('请至少选择一类适用人群。', byId('rgMembersSummary').parentNode); }
        if (!validateTiers(record.amountTiers)) { return; }
        if (pending.size) { return fail('活动入口图仍在读取，请完成后再保存。'); }
        if (!record.intro || record.intro.length > 200) { return fail('请填写不超过 200 字的活动简介。', byId('rgIntro')); }
        if (!record.description.trim() || record.description.length > 4000) { return fail('请填写不超过 4000 字的活动说明。', byId('rechargeGiftDescription')); }
        message = '请核对当日累计充值门槛、固定奖励金额和各档奖励打码倍数。累计进度每日重置。';
      }
      modal('保存配置', message, '确认保存', function () { persist(record); });
    }
    var listUrl = LIST_URL + '?activityType=' + encodeURIComponent(TEMPLATE);
    function persist(record) {
      try {
        var records = getRecords();
        var index = records.findIndex(function (item) { return item.id === record.id; });
        if (editId && index < 0) { return fail('该活动已被删除，请返回列表重新选择。'); }
        if (index >= 0) {
          record.visible = records[index].visible !== false;
          if (record.enabled === (original.enabled !== false)) { record.enabled = records[index].enabled !== false; }
          records[index] = record;
        } else { records.push(record); }
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
      } catch (error) { return fail('保存失败，请检查浏览器存储权限或剩余空间后重试；当前输入已保留。'); }
      window.location.href = listUrl + '&rechargeGiftSaved=1';
    }
    function loadRecord() {
      if (!editId) { return; }
      original = getRecords().find(function (record) { return record.id === editId; });
      if (!original || data.isBonus(original) !== bonus) { throw new Error('Missing record'); }
      byId('rechargeGiftDialogTitle').textContent = readOnly ? '查看活动' : '编辑活动';
      byId('rechargeGiftName').value = original.name || '';
      byId('rechargeGiftTitle').value = original.title || '';
      byId('rechargeGiftStart').value = original.startTime || '';
      byId('rechargeGiftEnd').value = original.endTime || '';
      byId('rgLongTerm').checked = Boolean(original.longTerm);
      byId('rechargeGiftSort').value = original.sort == null ? '0' : original.sort;
      byId('rechargeGiftFirst').checked = Boolean(original.firstRechargeOnly);
      byId('rechargeGiftIp').checked = Boolean(original.ipOnce);
      byId('rgDevice').checked = Boolean(original.sameDeviceEnabled);
      setSelected('rechargeGiftStatus', original.enabled === false ? 'disabled' : 'enabled');
      setSelected('rechargeGiftClaim', original.claimMode || 'immediate');
      var agent = original.agentRestriction || {};
      var tag = original.userTagRestriction || {};
      setSelected('rechargeGiftAgent', agent.mode || 'unlimited');
      setSelected('rechargeGiftTag', tag.mode || 'unlimited');
      selection.Channels = (agent.targets || []).map(String);
      selection.Tags = (tag.tags || []).map(String);
      selection.Members = original.members || ['全体用户'];
      if (original.participationApps) {
        each(document.querySelectorAll('input[name="' + field('rgApp') + '"]'), function (input) { input.checked = original.participationApps.includes(input.value); });
      }
      if (!bonus) {
        byId('rgDuration').value = original.durationHours || '';
        loadDailyTiers();
      }
      byId('rgIntro').value = original.intro || '';
      var description = original.description || '';
      if (original.descriptionFormat !== 'text' && /<[^>]+>/.test(description)) {
        var template = document.createElement('template');
        template.innerHTML = description.replace(/<br\s*\/?>|<\/(p|div|li)>/gi, '\n');
        description = template.content.textContent.trim();
      }
      var editor = byId('rechargeGiftDescription');
      if (bonus) { editor.value = description; }
      else if (original.descriptionHtml) { editor.innerHTML = cleanDescription(original.descriptionHtml); }
      else { editor.innerText = description; }
    }
    function bindDailyContent(form, locked) {
      var tabs = Array.from(form.querySelectorAll('[data-rg-locale]'));
      var file = byId('rgImageFile');
      var preview = byId('rgImagePreview');
      var remove = byId('rgImageRemove');
      var editor = byId('rechargeGiftDescription');
      var active = 'en';
      var imageType = /^data:image\/(jpeg|png|webp);base64,/i;
      function show(locale) {
        active = locale;
        tabs.forEach(function (tab) {
          var selected = tab.dataset.rgLocale === active;
          tab.setAttribute('aria-selected', String(selected));
          tab.tabIndex = selected ? 0 : -1;
        });
        var source = images[active].image;
        if (source) { preview.src = source; } else { preview.removeAttribute('src'); }
        preview.hidden = !source;
        byId('rgImageEmpty').hidden = Boolean(source);
        byId('rgImageEmpty').textContent = locked ? '未上传入口图' : '＋ 选择活动入口图';
        remove.hidden = locked || !source;
      }
      tabs.forEach(function (tab, index) {
        var locale = tab.dataset.rgLocale;
        var saved = original && original.localizedContent && original.localizedContent[locale];
        images[locale] = { image: saved && imageType.test(saved.image) ? saved.image : '' };
        tab.addEventListener('click', function () { show(locale); });
        tab.addEventListener('keydown', function (event) {
          var next = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: tabs.length - 1 }[event.key];
          if (next == null) { return; }
          event.preventDefault();
          var target = tabs[(next + tabs.length) % tabs.length];
          target.focus();
          target.click();
        });
      });
      show(active);
      function count() { byId('rgCount').textContent = '字数：' + editor.innerText.length + ' / 4000'; }
      count();
      if (locked) { editor.contentEditable = 'false'; return; }
      byId('rgImageUpload').addEventListener('click', function () { file.click(); });
      file.addEventListener('change', function () {
        var upload = file.files[0];
        file.value = '';
        if (!upload) { return; }
        if (!/^image\/(png|jpeg|webp)$/.test(upload.type) || upload.size > 500 * 1024) {
          return fail('请上传不超过 500 KB 的 JPG、PNG 或 WebP 图片。');
        }
        var locale = active;
        var reader = new FileReader();
        pending.set(locale, reader);
        function finish(source) {
          if (pending.get(locale) !== reader) { return; }
          pending.delete(locale);
          if (!source) { return fail('图片读取失败，请更换图片。'); }
          images[locale].image = source;
          if (active === locale) { show(locale); }
          clearError();
        }
        reader.onerror = function () { finish(); };
        reader.onload = function () {
          if (!imageType.test(reader.result)) { finish(); return; }
          var image = new Image();
          image.onload = function () { finish(reader.result); };
          image.onerror = function () { finish(); };
          image.src = reader.result;
        };
        reader.readAsDataURL(upload);
      });
      remove.addEventListener('click', function () {
        pending.delete(active);
        images[active].image = '';
        show(active);
        clearError();
      });
      each(form.querySelectorAll('[data-rg-command]'), function (button) {
        button.addEventListener('mousedown', function (event) { event.preventDefault(); });
        button.addEventListener('click', function () {
          editor.focus();
          document.execCommand(button.dataset.rgCommand, false, null);
          count();
        });
      });
      editor.addEventListener('input', count);
      editor.addEventListener('drop', function (event) { event.preventDefault(); });
      editor.addEventListener('paste', function (event) {
        event.preventDefault();
        document.execCommand('insertText', false, event.clipboardData.getData('text/plain'));
      });
    }
    function loadDailyTiers() {
      // Only populated legacy rows inherit the old activity-wide value.
      function restoreMultiple(row, tier, populated) {
        var value = tier.wagerMultiple;
        if (value == null && populated) { value = original.wagerMultiple; }
        row.querySelector('.rg-multiple').value = value == null ? '' : value;
      }
      var amountRows = byId('rechargeGiftAmountTiers').rows;
      (original.amountTiers || []).forEach(function (tier, i) {
        if (!amountRows[i]) { return; }
        var row = amountRows[i];
        row.querySelector('.rg-deposit-amount').value = tier.depositAmount == null ? '' : tier.depositAmount;
        row.querySelector('.rg-gift-amount').value = tier.giftAmount == null ? '' : tier.giftAmount;
        restoreMultiple(row, tier, tier.depositAmount);
      });
      if (original.amountTiers && original.amountTiers.length > amountRows.length) {
        storageFailed = true;
        fail('旧配置超过七档，当前仅展示前七档。为保留原有档位，此记录暂不可覆盖。');
      }
    }
    function ready() {
      var form = byId('rechargeGiftForm');
      var master = byId('u3012_input');
      if (!form || !master || !byId('rgModal')) { return; }
      try { loadRecord(); }
      catch (error) { storageFailed = true; fail('无法读取活动，请返回列表检查记录后重试。'); }
      byId('rgIdField').hidden = false;
      byId('rgActivityId').textContent = activityId;
      window.ActivityAppTypes.populateSelect(byId('rgAppType'), original && original.appType);
      if (editId) { master.disabled = true; }
      if (bonus) {
        delete selection.Members;
        payments = window.DepositBonusEditor(original, readOnly || storageFailed, clearError);
      } else { bindDailyContent(form, readOnly || storageFailed); }
      Object.keys(selection).forEach(summary);
      syncForm();
      if (readOnly || storageFailed) {
        each(form.querySelectorAll('input:not([form="dbLookup"]),select:not([form="dbLookup"]),textarea,button:not([data-rg-picker],#rgCopy,#dbCopy,#dbResetFilter,[data-db-edit],[data-rg-locale])'), function (input) { input.disabled = true; });
        byId('rechargeGiftSave').hidden = true;
        byId('rechargeGiftDialog').querySelector('.rg-foot [data-rg-close]').textContent = '关闭';
      }
      each(byId('rechargeGiftDialog').querySelectorAll('[data-rg-close]'), function (button) {
        button.addEventListener('click', function () {
          if (readOnly || storageFailed) { window.location.href = listUrl; return; }
          modal('取消编辑', '尚未保存的修改将丢失，确定返回活动列表吗？', '放弃修改', function () { window.location.href = listUrl; });
        });
      });
      var dialog = byId('rgModal');
      dialog.addEventListener('close', function () { dialog.hidden = true; });
      each(dialog.querySelectorAll('[data-rg-dismiss]'), function (button) {
        button.addEventListener('click', function () { dialog.close(); });
      });
      byId('rgConfirm').addEventListener('click', function () {
        dialog.close();
        if (onConfirm) { onConfirm(); }
      });
      byId('rgSearch').addEventListener('input', renderOptions);
      byId('rgClear').addEventListener('click', function () { draft.clear(); renderOptions(); });
      byId('rgOptions').addEventListener('change', function (event) {
        var input = event.target;
        if (input.checked) { draft.add(input.value); } else { draft.delete(input.value); }
        byId('rgSelection').textContent = '已选 ' + draft.size + ' 项';
      });
      byId('rgCopy').addEventListener('click', async function () {
        try {
          await navigator.clipboard.writeText(activityId);
          byId('rgCopy').textContent = '已复制';
        } catch (error) { window.prompt('请复制活动 ID', activityId); }
      });
      form.addEventListener('submit', save);
      form.addEventListener('change', function () { syncForm(); });
      form.addEventListener('input', function () {
        if (storageFailed) { return; }
        clearError();
      });
      form.addEventListener('click', function (event) {
        var button = event.target.closest('button');
        if (!button) { return; }
        if (button.hasAttribute('data-rg-picker')) { selectAudience(button.dataset.rgPicker); }
      });
    }
    return ready;
  }
  function init() {
    createEditor(false)();
    createEditor(true)();
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', init); }
  else { init(); }
})();
