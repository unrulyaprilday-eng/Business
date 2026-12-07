(function () {
  "use strict";

  var storageKey = "business.us.balanceOverlimitExclusions.v1";
  var changeEvent = "us-balance-exclusions:change";
  var hourMs = 60 * 60 * 1000;
  var maxTimeoutMs = 2147483647;
  var operator = "当前操作员";
  var timer;
  var dialog;
  var draft;
  var dateFormatter = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  });

  function formatDate(timestamp) {
    if (!Number.isFinite(timestamp) || Math.abs(timestamp) > 8640000000000000) return "—";
    return dateFormatter.format(timestamp).replace(/\//g, "-");
  }

  function readRecords() {
    var json = window.localStorage.getItem(storageKey);
    var records = json === null ? [] : JSON.parse(json);
    if (!Array.isArray(records) || records.some(function (record) {
      return !record || typeof record.id !== "string";
    })) throw new Error("Invalid balance exclusion records.");
    return records;
  }

  function seedDemoRecords() {
    try {
      var saved = readRecords();
      var now = Date.now();
      var siteId = "101";
      var demoOperator = "演示操作员";
      var samples = [
        { memberId: "1010123475", memberName: "xxx123", reason: "审核通过，长期排除余额拦截", addedHoursAgo: 3 },
        { memberId: "1010123468", memberName: "zzz123", reason: "按运营申请临时排除 24 小时", addedHoursAgo: 1, durationHours: 24 },
        { memberId: "1010123467", memberName: "lll123", reason: "临时排除 6 小时，已自然到期", addedHoursAgo: 8, durationHours: 6 },
        { memberId: "1010123473", memberName: "gb107", reason: "临时排除 24 小时，后续手动恢复拦截", addedHoursAgo: 7, durationHours: 24, removedHoursAgo: 2 }
      ];
      var additions = samples.filter(function (sample) {
        return !saved.some(function (record) {
          return record.siteId === siteId && record.memberId === sample.memberId;
        });
      }).map(function (sample) {
        var createdAt = now - sample.addedHoursAgo * hourMs;
        return {
          id: "demo:" + siteId + ":" + sample.memberId,
          siteId: siteId,
          memberId: sample.memberId,
          memberName: sample.memberName,
          reason: sample.reason,
          createdAt: createdAt,
          expiresAt: sample.durationHours ? createdAt + sample.durationHours * hourMs : null,
          operator: demoOperator,
          removedAt: sample.removedHoursAgo ? now - sample.removedHoursAgo * hourMs : null,
          removedBy: sample.removedHoursAgo ? demoOperator : ""
        };
      });
      if (additions.length) window.localStorage.setItem(storageKey, JSON.stringify(saved.concat(additions)));
    } catch (error) {
      // Keep existing data intact if storage is unavailable or invalid.
    }
  }

  function statusOf(record, now) {
    if (record.removedAt != null) return "removed";
    if (record.expiresAt != null && record.expiresAt <= now) return "expired";
    return "active";
  }

  function getRecords() {
    var now = Date.now();
    return readRecords().map(function (record) {
      return Object.assign(record, { status: statusOf(record, now) });
    });
  }

  function findActive(records, siteId, memberId, now) {
    return records.find(function (record) {
      return record.siteId === siteId && record.memberId === memberId &&
        statusOf(record, now) === "active";
    }) || null;
  }

  function getActive(siteId, memberId) {
    try {
      var record = findActive(readRecords(), String(siteId), String(memberId), Date.now());
      return record && Object.assign(record, { status: "active" });
    } catch (error) {
      return null;
    }
  }

  function scheduleExpiry() {
    window.clearTimeout(timer);
    var now = Date.now();
    var nextExpiry;
    try {
      nextExpiry = readRecords().reduce(function (next, record) {
        return statusOf(record, now) === "active" && record.expiresAt > now
          ? Math.min(next, record.expiresAt) : next;
      }, Infinity);
    } catch (error) {
      return;
    }
    if (Number.isFinite(nextExpiry)) {
      timer = window.setTimeout(refresh, Math.min(nextExpiry - now, maxTimeoutMs));
    }
  }

  function refresh() {
    scheduleExpiry();
    document.dispatchEvent(new Event(changeEvent));
  }

  function field(selector) {
    return dialog.querySelector(selector);
  }

  function setError(message, input) {
    var box = field("[data-us-be-error]");
    box.textContent = message;
    box.hidden = !message;
    if (input) input.focus();
  }

  function closeDialog() {
    var trigger = draft && draft.trigger;
    draft = null;
    dialog.close();
    dialog.hidden = true;
    if (trigger && trigger.isConnected) trigger.focus();
  }

  function syncHours() {
    var showHours = field("[data-us-be-by-hours]").checked;
    field("[data-us-be-hours-field]").hidden = !showHours;
    field("#us-be-hours").disabled = !showHours;
  }

  function showMember(member, canConfirm) {
    field("[data-us-be-summary]").hidden = !member;
    field("[data-us-be-site]").textContent = member ? member.siteId : "";
    field("[data-us-be-member]").textContent = member ? member.memberId : "";
    field("[data-us-be-name]").textContent = member ? (member.memberName || "—") : "";
    field("[data-us-be-add]").hidden = draft.mode !== "add" || !member || !canConfirm;
    field("[data-us-be-submit]").disabled = !member || !canConfirm;
  }

  function clearLookup() {
    if (!draft || !draft.members) return;
    if (draft.member) {
      field("[data-us-be-by-hours]").checked = true;
      field("#us-be-hours").value = "";
      field("#us-be-reason").value = "";
      syncHours();
    }
    draft.member = null;
    showMember(null, false);
    setError("");
  }

  function lookupMember() {
    if (!draft || !draft.members) return;
    var input = field("#us-be-member-query");
    var siteId = field("#us-be-site-select").value;
    var query = input.value.trim().toLowerCase();
    if (!query) {
      clearLookup();
      setError("请输入会员 ID 或账号。", input);
      return;
    }
    var siteMembers = draft.members.filter(function (member) { return member.siteId === siteId; });
    var match = siteMembers.find(function (member) { return member.memberId.toLowerCase() === query; });
    if (!match) {
      var byAccount = siteMembers.filter(function (member) { return member.memberName.toLowerCase() === query; });
      if (byAccount.length > 1) {
        clearLookup();
        setError("该站点有多个相同账号，请按会员 ID 查找。", input);
        return;
      }
      match = byAccount[0];
    }
    if (!match) {
      clearLookup();
      setError("未找到该会员，请核对站点和会员 ID 或账号。", input);
      return;
    }

    if (draft.member && draft.member !== match) clearLookup();
    draft.member = match;
    var active = getActive(match.siteId, match.memberId);
    showMember(match, !active);
    setError(active ? "该会员已有生效中的排除记录。" : "");
  }

  function submit(event) {
    event.preventDefault();
    if (!draft) return;
    setError("");
    if (!draft.member) {
      setError("请先查找并核对会员。", field("#us-be-member-query"));
      return;
    }

    var now = Date.now();
    var records;
    try {
      records = readRecords();
    } catch (error) {
      setError("读取排除名单失败，请重试。");
      return;
    }

    if (draft.mode === "add") {
      var member = draft.member;
      var hoursInput = field("#us-be-hours");
      var reasonInput = field("#us-be-reason");
      var reason = reasonInput.value.trim();
      var expiresAt = null;

      if (findActive(records, member.siteId, member.memberId, now)) {
        refresh();
        setError("该会员已有生效中的排除记录。");
        return;
      }
      if (field("[data-us-be-by-hours]").checked) {
        var hours = Number(hoursInput.value);
        expiresAt = now + hours * hourMs;
        if (!Number.isSafeInteger(hours) || hours < 1 || expiresAt > 8640000000000000) {
          setError("请输入大于 0 的整数小时数。", hoursInput);
          return;
        }
      }
      if (!reason || reason.length > 120) {
        setError("请填写排除原因，最多 120 个字符。", reasonInput);
        return;
      }

      records.push({
        id: [member.siteId, member.memberId, now, records.length].join(":"),
        siteId: member.siteId,
        memberId: member.memberId,
        memberName: member.memberName,
        reason: reason,
        createdAt: now,
        expiresAt: expiresAt,
        operator: operator,
        removedAt: null,
        removedBy: ""
      });
    } else {
      var record = records.find(function (item) { return item.id === draft.recordId; });
      if (!record || statusOf(record, now) !== "active") {
        refresh();
        setError("该排除已结束，无需再次恢复拦截。");
        return;
      }
      record.removedAt = now;
      record.removedBy = operator;
    }

    try {
      window.localStorage.setItem(storageKey, JSON.stringify(records));
    } catch (error) {
      setError("保存排除名单失败，请重试。");
      return;
    }
    var onAdded = draft.onAdded;
    closeDialog();
    refresh();
    if (typeof onAdded === "function") onAdded();
  }

  function ensureDialog() {
    if (dialog) return;
    dialog = document.createElement("dialog");
    dialog.className = "us-be-dialog";
    dialog.hidden = true;
    dialog.setAttribute("aria-labelledby", "us-be-title");
    dialog.innerHTML = [
      '<form novalidate>',
        '<header class="us-be-head">',
          '<h2 id="us-be-title"></h2>',
          '<button class="us-be-close" type="button" data-us-be-close aria-label="关闭">×</button>',
        '</header>',
        '<div class="us-be-body">',
          '<div class="us-be-lookup" data-us-be-lookup hidden>',
            '<div class="us-be-field"><label for="us-be-site-select">站点 ID</label><select id="us-be-site-select"></select></div>',
            '<div class="us-be-field"><label for="us-be-member-query">会员 ID / 账号</label><input id="us-be-member-query" type="search" maxlength="100" placeholder="输入会员 ID 或账号" autocomplete="off"></div>',
            '<button class="us-be-button" type="button" data-us-be-find>查找</button>',
          '</div>',
          '<dl class="us-be-member" data-us-be-summary>',
            '<div><dt>站点 ID</dt><dd data-us-be-site></dd></div>',
            '<div><dt>会员 ID</dt><dd data-us-be-member></dd></div>',
            '<div><dt>会员账号</dt><dd data-us-be-name></dd></div>',
          '</dl>',
          '<div data-us-be-add>',
            '<fieldset class="us-be-duration">',
              '<legend>有效期</legend>',
              '<label><input type="radio" name="us-be-duration" value="permanent">长期有效</label>',
              '<label><input type="radio" name="us-be-duration" value="hours" data-us-be-by-hours checked>按小时</label>',
            '</fieldset>',
            '<div class="us-be-field" data-us-be-hours-field>',
              '<label for="us-be-hours"><span class="us-be-required">*</span>排除时长</label>',
              '<div class="us-be-hours-input"><input id="us-be-hours" type="number" min="1" step="1" placeholder="请输入小时数" required><span>小时</span></div>',
              '<p class="us-be-hint">确认后开始计时，到期自动移出生效名单。</p>',
            '</div>',
            '<div class="us-be-field">',
              '<label for="us-be-reason"><span class="us-be-required">*</span>排除原因</label>',
              '<textarea id="us-be-reason" rows="3" maxlength="120" placeholder="请输入排除原因" required></textarea>',
            '</div>',
            '<p class="us-be-hint">生效期间，该会员达到余额上限时可继续游戏。这项排除仅适用于余额过高拦截。</p>',
          '</div>',
          '<p class="us-be-notice" data-us-be-remove hidden>恢复后，会员下次进入游戏或开始新一局时，余额达到或超过配置的上限才会触发拦截。已开始的回合正常结算。</p>',
          '<p class="us-be-error" data-us-be-error role="alert" hidden></p>',
        '</div>',
        '<footer class="us-be-foot">',
          '<button class="us-be-button" type="button" data-us-be-close>取消</button>',
          '<button class="us-be-button us-be-primary" type="submit" data-us-be-submit></button>',
        '</footer>',
      '</form>'
    ].join("");
    document.body.appendChild(dialog);
    field("form").addEventListener("submit", submit);
    field(".us-be-duration").addEventListener("change", syncHours);
    field("#us-be-site-select").addEventListener("change", clearLookup);
    field("#us-be-member-query").addEventListener("input", clearLookup);
    field("#us-be-member-query").addEventListener("keydown", function (event) {
      if (event.key !== "Enter" || event.isComposing) return;
      event.preventDefault();
      lookupMember();
    });
    field("[data-us-be-find]").addEventListener("click", lookupMember);
    dialog.querySelectorAll("[data-us-be-close]").forEach(function (button) {
      button.addEventListener("click", closeDialog);
    });
    dialog.addEventListener("cancel", function (event) {
      event.preventDefault();
      closeDialog();
    });
  }

  function openDialog(nextDraft) {
    if (!document.body) return;
    ensureDialog();
    if (dialog.open) return;
    draft = nextDraft;
    var removing = draft.mode === "remove";
    var lookingUp = Boolean(draft.members);

    field("form").reset();
    field("#us-be-title").textContent = removing ? "恢复余额拦截" : lookingUp ? "添加排除" : "排除余额过高拦截";
    field("[data-us-be-lookup]").hidden = !lookingUp;
    if (lookingUp) {
      var select = field("#us-be-site-select");
      select.textContent = "";
      new Set(draft.members.map(function (member) { return member.siteId; })).forEach(function (siteId) {
        var option = document.createElement("option");
        option.value = siteId;
        option.textContent = siteId;
        select.appendChild(option);
      });
    }
    showMember(draft.member, !lookingUp);
    field("[data-us-be-remove]").hidden = !removing;
    var confirm = field("[data-us-be-submit]");
    confirm.textContent = removing ? "确认恢复" : "确认添加";
    confirm.classList.toggle("us-be-danger", removing);
    syncHours();
    setError("");
    dialog.hidden = false;
    dialog.showModal();
    field(removing ? ".us-be-foot [data-us-be-close]" : lookingUp ? "#us-be-member-query" : "[data-us-be-by-hours]").focus();
  }

  function openAdd(member, trigger) {
    if (!member) return;
    var target = {
      siteId: String(member.siteId == null ? "" : member.siteId).trim(),
      memberId: String(member.memberId == null ? "" : member.memberId).trim(),
      memberName: String(member.memberName || "").trim()
    };
    if (target.siteId && target.memberId) openDialog({ mode: "add", member: target, trigger: trigger });
  }

  function openAddWithLookup(members, trigger, onAdded) {
    openDialog({ mode: "add", member: null, members: members, trigger: trigger, onAdded: onAdded });
  }

  function openRemove(record, trigger) {
    if (record) openDialog({ mode: "remove", member: record, trigger: trigger, recordId: record.id });
  }

  window.UsBalanceExclusions = Object.freeze({
    getActive: getActive,
    getRecords: getRecords,
    openAdd: openAdd,
    openAddWithLookup: openAddWithLookup,
    openRemove: openRemove,
    formatDate: formatDate
  });
  window.addEventListener("storage", function (event) {
    if (event.key === storageKey || event.key === null) refresh();
  });
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) refresh();
  });
  seedDemoRecords();
  scheduleExpiry();
})();
