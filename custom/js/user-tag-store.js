(function (global) {
  "use strict";

  var tagKey = "business-user-tags-v1";
  var assignmentKey = "business-user-tag-assignments-v1";
  var autoAssignmentKey = "business-user-auto-tag-assignments-v1";
  var groupKey = "business-user-tag-groups-v1";
  var autoSeedKey = "business-user-auto-tags-seeded-v1";
  var defaultManualGroupId = "group-manual-operation";
  var defaultManualTags = [
    { id: "tag-focus", name: "重点关注", color: "#d97706", type: "manual", groupId: defaultManualGroupId },
    { id: "tag-value", name: "高价值", color: "#1683ff", type: "manual", groupId: defaultManualGroupId },
    { id: "tag-risk", name: "风险用户", color: "#d92d20", type: "manual", groupId: defaultManualGroupId },
    { id: "tag-new", name: "新注册", color: "#12a06a", type: "manual", groupId: "group-manual-retention" }
  ];
  var defaultGroups = [
    { id: defaultManualGroupId, type: "manual", name: "运营维护", memberTagLimit: 2, note: "运营手动维护标签", source: "自定义", tagIds: [] },
    { id: "group-manual-retention", type: "manual", name: "回访人群", memberTagLimit: 1, note: "会员回访标签", source: "自定义", tagIds: [] },
    { id: "group-rule-return", type: "rule", name: "召回人群", enabled: true, maxHitCount: 2, note: "活跃与回访规则标签", source: "自定义", tagIds: ["tag-auto-active", "tag-auto-dormant", "tag-auto-recent-transaction"] },
    { id: "group-rule-value", type: "rule", name: "价值与风险", enabled: true, maxHitCount: 2, note: "价值和风险规则标签", source: "自定义", tagIds: ["tag-auto-value", "tag-auto-high-contribution", "tag-auto-withdraw-watch"] }
  ];
  var autoSeedVersion = 3;
  var defaultAutoTags = [
    {
      id: "tag-auto-active",
      name: "近7日活跃投注",
      color: "#0e9384",
      type: "automatic",
      enabled: true,
      exitHours: 24,
      description: "近7天投注达到10次的会员",
      ruleGroups: [{ logic: "AND", conditions: [{ eventType: "bet", eventField: "投注次数", statRange: "n_days", statDays: "7", operator: ">=", value: "10" }] }]
    },
    {
      id: "tag-auto-value",
      name: "近30日高充值",
      color: "#7f56d9",
      type: "automatic",
      enabled: true,
      exitHours: 72,
      description: "近30天累计充值达到5000的会员",
      ruleGroups: [{ logic: "AND", conditions: [{ eventType: "deposit", eventField: "充值金额", statRange: "n_days", statDays: "30", operator: ">=", value: "5000" }] }]
    },
    {
      id: "tag-auto-dormant",
      name: "近7日连续登录天数为0",
      color: "#d92d20",
      type: "automatic",
      enabled: true,
      exitHours: "",
      description: "近7天连续登录天数为0的会员",
      ruleGroups: [{ logic: "AND", conditions: [{ eventType: "login", eventField: "连续登录天数", statRange: "n_days", statDays: "7", operator: "=", value: "0" }] }]
    },
    {
      id: "tag-auto-new-no-deposit",
      name: "新注册未首充",
      color: "#f79009",
      type: "automatic",
      enabled: true,
      exitHours: "",
      description: "注册不超过7天且近7天充值次数为0",
      ruleGroups: [{ logic: "AND", conditions: [
        { eventType: "register", eventField: "距注册天数", statRange: "", operator: "<=", value: "7" },
        { eventType: "deposit", eventField: "充值次数", statRange: "n_days", statDays: "7", operator: "=", value: "0" }
      ] }]
    },
    {
      id: "tag-auto-deposit-no-bet",
      name: "首充后未投注",
      color: "#f04438",
      type: "automatic",
      enabled: true,
      exitHours: 24,
      description: "近30天有充值但没有投注记录",
      ruleGroups: [{ logic: "AND", conditions: [
        { eventType: "deposit", eventField: "充值次数", statRange: "n_days", statDays: "30", operator: ">=", value: "1" },
        { eventType: "bet", eventField: "投注次数", statRange: "n_days", statDays: "30", operator: "=", value: "0" }
      ] }]
    },
    {
      id: "tag-auto-login-bet-active",
      name: "连续登录与投注活跃",
      color: "#1570ef",
      type: "automatic",
      enabled: true,
      exitHours: 24,
      description: "近30天连续登录天数不少于10且投注不少于5次",
      ruleGroups: [{ logic: "AND", conditions: [
        { eventType: "login", eventField: "连续登录天数", statRange: "n_days", statDays: "30", operator: ">=", value: "10" },
        { eventType: "bet", eventField: "投注次数", statRange: "n_days", statDays: "30", operator: ">=", value: "5" }
      ] }]
    },
    {
      id: "tag-auto-high-contribution",
      name: "充值或投注高贡献",
      color: "#7f56d9",
      type: "automatic",
      enabled: true,
      exitHours: 72,
      description: "近30天充值金额或有效投注达到门槛",
      ruleGroups: [{ logic: "OR", conditions: [
        { eventType: "deposit", eventField: "充值金额", statRange: "n_days", statDays: "30", operator: ">=", value: "5000" },
        { eventType: "bet", eventField: "投注金额", statRange: "n_days", statDays: "30", operator: ">=", value: "10000" }
      ] }]
    },
    {
      id: "tag-auto-vip-no-upgrade",
      name: "VIP经验值较低",
      color: "#6172f3",
      type: "automatic",
      enabled: true,
      exitHours: "",
      description: "VIP经验值不高于100",
      ruleGroups: [{ logic: "AND", conditions: [{ eventType: "vip", eventField: "vip_experience", statRange: "", operator: "<=", value: "100" }] }]
    },
    {
      id: "tag-auto-withdraw-watch",
      name: "高频提现关注",
      color: "#c11574",
      type: "automatic",
      enabled: true,
      exitHours: 48,
      description: "近30天提现不少于3次且成功率低于50",
      ruleGroups: [{ logic: "AND", conditions: [
        { eventType: "withdraw", eventField: "提现次数", statRange: "n_days", statDays: "30", operator: ">=", value: "3" },
        { eventType: "withdraw", eventField: "提现成功率", statRange: "n_days", statDays: "30", operator: "<", value: "50" }
      ] }]
    },
    {
      id: "tag-auto-campaign-no-bet",
      name: "参与活动未投注",
      color: "#039855",
      type: "automatic",
      enabled: true,
      exitHours: 24,
      description: "近30天参与活动但没有投注记录",
      ruleGroups: [{ logic: "AND", conditions: [
        { eventType: "campaign", eventField: "活动参与次数", statRange: "n_days", statDays: "30", operator: ">=", value: "1" },
        { eventType: "bet", eventField: "投注次数", statRange: "n_days", statDays: "30", operator: "=", value: "0" }
      ] }]
    },
    {
      id: "tag-auto-recent-transaction",
      name: "近7日有充值或投注",
      color: "#0086c9",
      type: "automatic",
      enabled: true,
      exitHours: 24,
      description: "近7天发生充值或投注任一行为",
      ruleGroups: [
        { logic: "AND", conditions: [{ eventType: "deposit", eventField: "充值次数", statRange: "n_days", statDays: "7", operator: ">=", value: "1" }] },
        { logic: "AND", conditions: [{ eventType: "bet", eventField: "投注次数", statRange: "n_days", statDays: "7", operator: ">=", value: "1" }] }
      ]
    },
    {
      id: "tag-auto-withdraw-failed-paused",
      name: "低成功率提现关注",
      color: "#b42318",
      type: "automatic",
      enabled: false,
      exitHours: "",
      description: "近30天提现成功率偏低且发起次数不少于3次，当前暂停规则",
      ruleGroups: [{ logic: "AND", conditions: [
        { eventType: "withdraw", eventField: "提现成功率", statRange: "n_days", statDays: "30", operator: "<", value: "50" },
        { eventType: "withdraw", eventField: "发起提现次数", statRange: "n_days", statDays: "30", operator: ">=", value: "3" }
      ] }]
    },
    {
      id: "tag-auto-large-outflow-paused",
      name: "账变亏损观察",
      color: "#667085",
      type: "automatic",
      enabled: false,
      exitHours: "",
      description: "近1天亏损金额达到10000，当前暂停规则",
      ruleGroups: [{ logic: "AND", conditions: [
        { eventType: "ledger", eventField: "亏损金额", statRange: "n_days", statDays: "1", operator: ">=", value: "10000" }
      ] }]
    }
  ];
  var demoDate = "2026-12-03 14:20:00";
  var fallbackTags = defaultManualTags.concat(defaultAutoTags);
  var memory = { tags: null, assignments: null, autoAssignments: null, groups: null };
  var initialAutoAssignments = {
    "1010123475": ["tag-auto-active", "tag-auto-value"],
    "1010123474": ["tag-auto-new-no-deposit"],
    "1010123473": ["tag-auto-withdraw-watch"]
  };
  var initialAssignments = {
    "1010123475": ["重点关注", "高价值"],
    "1010123474": ["新注册"],
    "1010123473": ["风险用户"]
  };

  function read(key, defaultValue) {
    try {
      var raw = global.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : defaultValue;
    } catch (error) {
      return defaultValue;
    }
  }

  function write(key, value) {
    try {
      global.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      return false;
    }
  }

  function persist(key, value) {
    if (!write(key, value)) throw new Error("本地存储不可用，变更未保存");
  }

  function updatedAt() {
    return new Date().toLocaleString("sv-SE", { timeZone: "Asia/Shanghai", hourCycle: "h23" });
  }

  function seedTag(tag) {
    return Object.assign({ updatedAt: demoDate, exitMode: tag.exitHours ? "hours" : "long_term" }, tag);
  }

  function cloneRuleGroups(groups) {
    if (!Array.isArray(groups)) return [];
    return groups.map(function (group) {
      var logic = group && ["AND", "OR", "NOT_AND", "NOT_OR"].indexOf(group.logic) !== -1 ? group.logic : "AND";
      return {
        logic: logic,
        conditions: group && Array.isArray(group.conditions) ? group.conditions.map(function (condition) {
          return {
            eventType: String(condition.eventType || ""),
            eventField: condition.eventType === "vip" && ["VIP积分", "VIP经验值"].indexOf(condition.eventField) !== -1
              ? "vip_experience" : String(condition.eventField || ""),
            statRange: String(condition.statRange || ""),
            operator: String(condition.operator || ""),
            value: Array.isArray(condition.value) ? condition.value.map(String) : String(condition.value == null ? "" : condition.value),
            valueEnd: String(condition.valueEnd == null ? "" : condition.valueEnd),
            negate: condition.negate === true,
            statDays: String(condition.statDays == null ? "" : condition.statDays),
            startDate: String(condition.startDate || ""),
            endDate: String(condition.endDate || "")
          };
        }) : []
      };
    });
  }

  function normalizeTag(tag) {
    if (!tag || typeof tag !== "object" || !tag.id || !tag.name) return null;
    var exitHours = tag.exitHours == null || tag.exitHours === "" ? "" : Number(tag.exitHours);
    var type = tag.type === "automatic" ? "automatic" : "manual";
    return {
      id: String(tag.id),
      name: String(tag.name),
      color: /^#[0-9a-f]{6}$/i.test(String(tag.color || "")) ? String(tag.color) : "#1683ff",
      type: type,
      enabled: tag.enabled !== false,
      exitHours: Number.isFinite(exitHours) && exitHours > 0 ? exitHours : "",
      exitMode: exitHours ? "hours" : tag.exitMode === "long_term" ? "long_term" : "",
      groupId: type === "manual" ? String(tag.groupId || (tag.id === "tag-new" ? "group-manual-retention" : defaultManualGroupId)) : "",
      source: String(tag.source || (type === "automatic" ? "规则计算" : "自定义")),
      note: String(tag.note == null ? (tag.description || "") : tag.note),
      updatedAt: String(tag.updatedAt || ""),
      modifiedBy: String(tag.modifiedBy || "运营管理员"),
      ruleGroups: cloneRuleGroups(tag.ruleGroups)
    };
  }

  function cloneGroup(group) {
    return {
      id: String(group.id),
      type: group.type === "rule" ? "rule" : "manual",
      name: String(group.name || ""),
      enabled: group.enabled !== false,
      maxHitCount: Math.max(1, Number(group.maxHitCount) || 1),
      memberTagLimit: Math.max(0, Number(group.memberTagLimit) || 0),
      note: String(group.note || ""),
      source: String(group.source || "自定义"),
      tagIds: group.type === "rule" && Array.isArray(group.tagIds) ? Array.from(new Set(group.tagIds.map(String))) : [],
      updatedAt: String(group.updatedAt || ""),
      modifiedBy: String(group.modifiedBy || "运营管理员")
    };
  }

  function getGroups(type) {
    if (memory.groups === null) {
      var stored = read(groupKey, null);
      memory.groups = Array.isArray(stored)
        ? stored.filter(function (group) { return group && group.id && group.name; }).map(cloneGroup)
        : defaultGroups.map(function (group) { return cloneGroup(Object.assign({ updatedAt: demoDate }, group)); });
      if (!Array.isArray(stored)) write(groupKey, memory.groups);
    }
    return memory.groups.filter(function (group) { return !type || group.type === type; }).map(cloneGroup);
  }

  function getTags() {
    if (memory.tags === null) {
      var stored = read(tagKey, null);
      var hasStoredTags = Array.isArray(stored);
      var source = hasStoredTags ? stored : fallbackTags.map(seedTag);
      memory.tags = source.map(normalizeTag).filter(Boolean);
      var oldVipTag = hasStoredTags && memory.tags.find(function (tag) {
        return tag.type === "automatic" && tag.id === "tag-auto-vip-no-upgrade"
          && tag.name === "VIP积分较低" && tag.note === "VIP积分不高于100";
      });
      if (oldVipTag) {
        var vipSeed = defaultAutoTags.find(function (tag) { return tag.id === oldVipTag.id; });
        if (vipSeed && !memory.tags.some(function (tag) { return tag.name.toLowerCase() === vipSeed.name.toLowerCase(); })) {
          oldVipTag.name = vipSeed.name;
          oldVipTag.note = vipSeed.description;
        }
      }
      var shouldSeed = !hasStoredTags || read(autoSeedKey, 0) !== autoSeedVersion;
      var shouldWrite = !hasStoredTags || JSON.stringify(memory.tags) !== JSON.stringify(stored);
      if (hasStoredTags && shouldSeed) {
        defaultAutoTags.forEach(function (seed) {
          var alreadyExists = memory.tags.some(function (tag) {
            return tag.id === seed.id || tag.name.toLowerCase() === seed.name.toLowerCase();
          });
          if (!alreadyExists) memory.tags.push(normalizeTag(seedTag(seed)));
        });
        shouldWrite = true;
      }
      if (shouldWrite && write(tagKey, memory.tags) && shouldSeed) {
        write(autoSeedKey, autoSeedVersion);
      }
    }
    return memory.tags.map(function (tag) { return normalizeTag(tag); });
  }

  function getAssignments() {
    if (memory.assignments !== null) return memory.assignments;
    var stored = read(assignmentKey, null);
    memory.assignments = normalizeAssignments(stored);
    if (stored === null) {
      var tagsByName = Object.create(null);
      getTags().filter(function (tag) { return tag.type === "manual"; }).forEach(function (tag) { tagsByName[tag.name] = tag.id; });
      Object.keys(initialAssignments).forEach(function (memberId) {
        memory.assignments[memberId] = initialAssignments[memberId]
          .map(function (name) { return tagsByName[name]; })
          .filter(Boolean);
      });
      write(assignmentKey, memory.assignments);
    }
    return memory.assignments;
  }

  function normalizeAssignments(stored) {
    var result = Object.create(null);
    if (stored && typeof stored === "object" && !Array.isArray(stored)) {
      Object.keys(stored).forEach(function (memberId) {
        if (!Array.isArray(stored[memberId])) return;
        result[memberId] = Array.from(new Set(stored[memberId].filter(function (id) {
          return typeof id === "string";
        })));
      });
    }
    return result;
  }

  function getAutoAssignments() {
    if (memory.autoAssignments !== null) return memory.autoAssignments;
    var stored = read(autoAssignmentKey, null);
    memory.autoAssignments = normalizeAssignments(stored === null ? initialAutoAssignments : stored);
    if (stored === null) write(autoAssignmentKey, memory.autoAssignments);
    return memory.autoAssignments;
  }

  function saveAssignments(assignments) {
    persist(assignmentKey, assignments);
    memory.assignments = assignments;
  }

  function createTag(name, color, settings) {
    var normalized = String(name || "").trim();
    var options = settings && typeof settings === "object" ? settings : {};
    if (!normalized) throw new Error("请输入标签名称");
    if (getTags().some(function (tag) { return tag.name.toLowerCase() === normalized.toLowerCase(); })) {
      throw new Error("标签名称已存在");
    }
    var type = options.type === "automatic" ? "automatic" : "manual";
    var groupId = type === "manual" ? String(options.groupId || "") : "";
    if (type === "manual" && !getGroups("manual").some(function (group) { return group.id === groupId; })) {
      throw new Error("请选择有效的手动标签组");
    }
    var tag = normalizeTag({
      id: "tag-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      name: normalized,
      color: color || "#1683ff",
      type: type,
      enabled: options.enabled !== false,
      exitHours: options.exitHours == null || options.exitHours === "" ? "" : Number(options.exitHours),
      exitMode: options.exitMode,
      groupId: groupId,
      source: String(options.source || (type === "automatic" ? "自定义规则" : "自定义")),
      note: String(options.note || ""),
      updatedAt: updatedAt(),
      modifiedBy: "运营管理员",
      ruleGroups: cloneRuleGroups(options.ruleGroups)
    });
    var next = memory.tags.concat(tag);
    persist(tagKey, next);
    memory.tags = next;
    return normalizeTag(tag);
  }

  function updateTag(id, changes) {
    var patch = changes && typeof changes === "object" ? changes : {};
    var existingIndex = getTags().findIndex(function (tag) { return tag.id === id; });
    if (existingIndex < 0) throw new Error("标签不存在");
    var normalizedName = String(patch.name == null ? memory.tags[existingIndex].name : patch.name).trim();
    if (!normalizedName) throw new Error("请输入标签名称");
    if (getTags().some(function (tag) { return tag.id !== id && tag.name.toLowerCase() === normalizedName.toLowerCase(); })) {
      throw new Error("标签名称已存在");
    }
    var current = memory.tags[existingIndex];
    if (current.type === "manual" && patch.groupId != null && !getGroups("manual").some(function (group) { return group.id === patch.groupId; })) {
      throw new Error("请选择有效的手动标签组");
    }
    if (current.type === "manual" && patch.groupId && patch.groupId !== current.groupId) {
      var targetGroup = getGroups("manual").find(function (group) { return group.id === patch.groupId; });
      var currentAssignments = getAssignments();
      if (targetGroup && targetGroup.memberTagLimit > 0) {
        Object.keys(currentAssignments).forEach(function (memberId) {
          if ((currentAssignments[memberId] || []).indexOf(id) === -1) return;
          var countInTarget = getTags().filter(function (tag) {
            return tag.type === "manual" && tag.groupId === targetGroup.id && tag.id !== id && (currentAssignments[memberId] || []).indexOf(tag.id) !== -1;
          }).length;
          if (countInTarget >= targetGroup.memberTagLimit) throw new Error("调整所属组会超过“" + targetGroup.name + "”的会员打标上限");
        });
      }
    }
    var next = normalizeTag(Object.assign({}, current, patch, {
      id: current.id, type: current.type, name: normalizedName, updatedAt: updatedAt(), modifiedBy: "运营管理员"
    }));
    var nextTags = memory.tags.slice();
    nextTags[existingIndex] = next;
    persist(tagKey, nextTags);
    memory.tags = nextTags;
    return normalizeTag(next);
  }

  function deleteTag(id) {
    var referenced = getGroups("rule").some(function (group) { return group.tagIds.indexOf(id) !== -1; });
    if (referenced) throw new Error("该标签仍被规则标签组引用，请先从标签组中移除");
    if (countAssignments(id)) throw new Error("该标签仍有会员归属，请先处理关联会员");
    var next = getTags().filter(function (tag) { return tag.id !== id; });
    persist(tagKey, next);
    memory.tags = next;
  }

  function getMemberTagIds(memberId) {
    var ids = getAssignments()[String(memberId)] || [];
    return Array.isArray(ids) ? ids.slice() : [];
  }

  function getMemberTags(memberId) {
    var autoIds = getAutoAssignments()[String(memberId)] || [];
    var ids = getMemberTagIds(memberId).concat(Array.isArray(autoIds) ? autoIds : []);
    return getTags().filter(function (tag) { return ids.indexOf(tag.id) !== -1; });
  }

  function setMemberTagIds(memberId, tagIds) {
    var manualTags = getTags().filter(function (tag) { return tag.type === "manual"; });
    var byId = new Map(manualTags.map(function (tag) { return [tag.id, tag]; }));
    var previous = getMemberTagIds(memberId);
    var unique = Array.from(new Set((Array.isArray(tagIds) ? tagIds : []).filter(function (id) {
      return byId.has(id);
    })));
    var groups = getGroups("manual");
    var byGroup = new Map(groups.map(function (group) { return [group.id, group]; }));
    var additions = new Set();
    unique.forEach(function (id) {
      if (previous.indexOf(id) !== -1) return;
      var tag = byId.get(id);
      if (!tag.enabled || !byGroup.has(tag.groupId)) throw new Error("该手动标签当前不可添加");
      additions.add(tag.groupId);
    });
    additions.forEach(function (groupId) {
      var group = byGroup.get(groupId);
      var count = unique.filter(function (id) { return byId.get(id).groupId === groupId; }).length;
      if (group.memberTagLimit > 0 && count > group.memberTagLimit) {
        throw new Error("“" + group.name + "”每位会员最多可打 " + group.memberTagLimit + " 个标签");
      }
    });
    var assignments = Object.assign(Object.create(null), getAssignments());
    if (unique.length) assignments[String(memberId)] = unique;
    else delete assignments[String(memberId)];
    saveAssignments(assignments);
  }

  function countAssignments(id) {
    var tag = getTags().find(function (item) { return item.id === id; });
    if (tag && tag.type === "automatic") {
      return Object.keys(getAutoAssignments()).reduce(function (total, memberId) {
        return total + ((getAutoAssignments()[memberId] || []).indexOf(id) !== -1 ? 1 : 0);
      }, 0);
    }
    return Object.keys(getAssignments()).reduce(function (total, memberId) {
      return total + (getMemberTagIds(memberId).indexOf(id) !== -1 ? 1 : 0);
    }, 0);
  }

  function manualTagBatchSnapshot() {
    var storedTags = read(tagKey, null);
    var storedGroups = read(groupKey, null);
    var storedAssignments = read(assignmentKey, null);
    var tags = Array.isArray(storedTags) ? storedTags.map(normalizeTag).filter(Boolean) : getTags();
    var groups = Array.isArray(storedGroups)
      ? storedGroups.filter(function (group) { return group && group.id && group.name; }).map(cloneGroup)
      : getGroups();
    var assignments = normalizeAssignments(storedAssignments);
    if (storedAssignments === null) {
      var tagsByName = Object.create(null);
      tags.filter(function (tag) { return tag.type === "manual"; }).forEach(function (tag) { tagsByName[tag.name] = tag.id; });
      Object.keys(initialAssignments).forEach(function (memberId) {
        assignments[memberId] = initialAssignments[memberId].map(function (name) { return tagsByName[name]; }).filter(Boolean);
      });
    }
    return { tags: tags, groups: groups, assignments: assignments };
  }

  function planManualTagBatch(mode, memberIds, tagId, snapshot) {
    if (mode !== "add" && mode !== "remove") throw new Error("请选择有效的批量标签操作");
    if (!Array.isArray(memberIds)) throw new Error("请选择需要处理的会员");
    var tag = snapshot.tags.find(function (item) { return item.id === tagId && item.type === "manual"; });
    if (!tag) throw new Error("请选择有效的手动标签");
    var group = snapshot.groups.find(function (item) { return item.type === "manual" && item.id === tag.groupId; });
    if (mode === "add" && (!tag.enabled || !group)) throw new Error("该手动标签当前不可添加");
    var groupTagIds = new Set(snapshot.tags.filter(function (item) {
      return item.type === "manual" && item.groupId === tag.groupId;
    }).map(function (item) { return item.id; }));
    var next = Object.assign(Object.create(null), snapshot.assignments);
    var items = Array.from(new Set(memberIds.map(String))).map(function (memberId) {
      var assigned = snapshot.assignments[memberId] || [];
      var present = assigned.indexOf(tagId) !== -1;
      var status;
      if (mode === "add" && present) status = "already_present";
      else if (mode === "remove" && !present) status = "missing";
      else if (mode === "add" && group.memberTagLimit > 0 && assigned.filter(function (id) { return groupTagIds.has(id); }).length >= group.memberTagLimit) status = "limit";
      else {
        status = "ready";
        var changed = mode === "add" ? assigned.concat(tagId) : assigned.filter(function (id) { return id !== tagId; });
        if (changed.length) next[memberId] = changed;
        else delete next[memberId];
      }
      return { memberId: memberId, status: status };
    });
    return { items: items, assignments: next };
  }

  function previewManualTagBatch(mode, memberIds, tagId) {
    var plan = planManualTagBatch(mode, memberIds, tagId, manualTagBatchSnapshot());
    return { items: plan.items };
  }

  function applyManualTagBatch(mode, memberIds, tagId) {
    // Re-read immediately before planning so a preview never overwrites later browser changes.
    var snapshot = manualTagBatchSnapshot();
    var plan = planManualTagBatch(mode, memberIds, tagId, snapshot);
    memory.tags = snapshot.tags;
    memory.groups = snapshot.groups;
    memory.assignments = snapshot.assignments;
    if (plan.items.some(function (item) { return item.status === "ready"; })) {
      saveAssignments(plan.assignments);
      plan.items.forEach(function (item) { if (item.status === "ready") item.status = "changed"; });
    }
    return { items: plan.items };
  }

  function checkGroupValues(type, values) {
    if (type === "rule") {
      if (!Number.isSafeInteger(Number(values.maxHitCount)) || Number(values.maxHitCount) < 1) {
        throw new Error("最多命中数必须为正整数");
      }
      var automaticIds = new Set(getTags().filter(function (tag) { return tag.type === "automatic"; }).map(function (tag) { return tag.id; }));
      if (!Array.isArray(values.tagIds) || values.tagIds.some(function (id) { return !automaticIds.has(id); })) {
        throw new Error("规则标签组只能关联有效的规则标签");
      }
    } else if (!Number.isSafeInteger(Number(values.memberTagLimit)) || Number(values.memberTagLimit) < 0) {
      throw new Error("每位会员可打标签数必须为非负整数");
    }
  }

  function createGroup(type, values) {
    var data = Object.assign({ maxHitCount: 1, memberTagLimit: 0, tagIds: [] }, values);
    var normalizedName = String(data.name || "").trim();
    var groupType = type === "rule" ? "rule" : "manual";
    if (!normalizedName) throw new Error("请输入标签组名称");
    if (getGroups(groupType).some(function (group) { return group.name.toLowerCase() === normalizedName.toLowerCase(); })) {
      throw new Error("标签组名称已存在");
    }
    checkGroupValues(groupType, data);
    var group = cloneGroup(Object.assign({}, data, {
      id: "group-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      type: groupType,
      name: normalizedName,
      updatedAt: updatedAt(),
      modifiedBy: "运营管理员"
    }));
    var next = getGroups().concat(group);
    persist(groupKey, next);
    memory.groups = next;
    return cloneGroup(group);
  }

  function updateGroup(id, changes) {
    var patch = changes && typeof changes === "object" ? changes : {};
    var index = getGroups().findIndex(function (group) { return group.id === id; });
    if (index < 0) throw new Error("标签组不存在");
    var current = memory.groups[index];
    var normalizedName = String(patch.name == null ? current.name : patch.name).trim();
    if (!normalizedName) throw new Error("请输入标签组名称");
    if (getGroups(current.type).some(function (group) { return group.id !== id && group.name.toLowerCase() === normalizedName.toLowerCase(); })) {
      throw new Error("标签组名称已存在");
    }
    checkGroupValues(current.type, Object.assign({}, current, patch));
    if (current.type === "manual" && patch.memberTagLimit != null && Number(patch.memberTagLimit) !== current.memberTagLimit) {
      var nextLimit = Math.max(0, Number(patch.memberTagLimit) || 0);
      if (nextLimit > 0) {
        var assignments = getAssignments();
        Object.keys(assignments).forEach(function (memberId) {
          var assigned = assignments[memberId] || [];
          var count = getTags().filter(function (tag) { return tag.type === "manual" && tag.groupId === id && assigned.indexOf(tag.id) !== -1; }).length;
          if (count > nextLimit) throw new Error("会员“" + memberId + "”已有 " + count + " 个组内标签，不能将上限调低至 " + nextLimit);
        });
      }
    }
    var next = memory.groups.slice();
    next[index] = cloneGroup(Object.assign({}, current, patch, {
      id: current.id, type: current.type, name: normalizedName,
      updatedAt: updatedAt(),
      modifiedBy: "运营管理员"
    }));
    persist(groupKey, next);
    memory.groups = next;
    return cloneGroup(next[index]);
  }

  function deleteGroup(id) {
    var group = getGroups().find(function (item) { return item.id === id; });
    if (!group) throw new Error("标签组不存在");
    var hasTags = group.type === "rule"
      ? group.tagIds.length > 0
      : getTags().some(function (tag) { return tag.type === "manual" && tag.groupId === id; });
    if (hasTags) throw new Error("请先移除或转移组内标签，再删除标签组");
    var next = memory.groups.filter(function (item) { return item.id !== id; });
    persist(groupKey, next);
    memory.groups = next;
  }

  function refresh() {
    memory.tags = null;
    memory.assignments = null;
    memory.autoAssignments = null;
    memory.groups = null;
    getTags();
    getAssignments();
    getAutoAssignments();
    getGroups();
  }

  global.MemberTagStore = {
    getTags: getTags,
    getGroups: getGroups,
    createGroup: createGroup,
    updateGroup: updateGroup,
    deleteGroup: deleteGroup,
    createTag: createTag,
    updateTag: updateTag,
    deleteTag: deleteTag,
    getMemberTags: getMemberTags,
    getMemberTagIds: getMemberTagIds,
    setMemberTagIds: setMemberTagIds,
    previewManualTagBatch: previewManualTagBatch,
    applyManualTagBatch: applyManualTagBatch,
    countAssignments: countAssignments,
    refresh: refresh
  };
}(window));
