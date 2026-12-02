(function (global) {
  "use strict";

  var tagKey = "business-user-tags-v1";
  var assignmentKey = "business-user-tag-assignments-v1";
  var autoSeedKey = "business-user-auto-tags-seeded-v1";
  var defaultManualTags = [
    { id: "tag-focus", name: "重点关注", color: "#d97706", type: "manual" },
    { id: "tag-value", name: "高价值", color: "#1683ff", type: "manual" },
    { id: "tag-risk", name: "风险用户", color: "#d92d20", type: "manual" },
    { id: "tag-new", name: "新注册", color: "#12a06a", type: "manual" }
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
      ruleGroups: [{ logic: "AND", conditions: [{ eventType: "bet", eventField: "bet_count", statRange: "7d", operator: ">=", value: "10" }] }]
    },
    {
      id: "tag-auto-value",
      name: "近30日高充值",
      color: "#7f56d9",
      type: "automatic",
      enabled: true,
      exitHours: 72,
      description: "近30天累计充值达到5000的会员",
      ruleGroups: [{ logic: "AND", conditions: [{ eventType: "deposit", eventField: "deposit_amount", statRange: "30d", operator: ">=", value: "5000" }] }]
    },
    {
      id: "tag-auto-dormant",
      name: "近7日未登录",
      color: "#d92d20",
      type: "automatic",
      enabled: true,
      exitHours: "",
      description: "近7天没有登录记录的会员",
      ruleGroups: [{ logic: "AND", conditions: [{ eventType: "login", eventField: "login_count", statRange: "7d", operator: "=", value: "0" }] }]
    },
    {
      id: "tag-auto-new-no-deposit",
      name: "新注册未首充",
      color: "#f79009",
      type: "automatic",
      enabled: true,
      exitHours: "",
      description: "注册未满7天且累计充值次数为0",
      ruleGroups: [{ logic: "AND", conditions: [
        { eventType: "register", eventField: "days_since_register", statRange: "", operator: "<=", value: "7" },
        { eventType: "deposit", eventField: "deposit_count", statRange: "all", operator: "=", value: "0" }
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
        { eventType: "deposit", eventField: "deposit_count", statRange: "30d", operator: ">=", value: "1" },
        { eventType: "bet", eventField: "bet_count", statRange: "30d", operator: "=", value: "0" }
      ] }]
    },
    {
      id: "tag-auto-login-bet-active",
      name: "登录投注双活跃",
      color: "#1570ef",
      type: "automatic",
      enabled: true,
      exitHours: 24,
      description: "近30天登录不少于10次且投注不少于5次",
      ruleGroups: [{ logic: "AND", conditions: [
        { eventType: "login", eventField: "login_count", statRange: "30d", operator: ">=", value: "10" },
        { eventType: "bet", eventField: "bet_count", statRange: "30d", operator: ">=", value: "5" }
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
        { eventType: "deposit", eventField: "deposit_amount", statRange: "30d", operator: ">=", value: "5000" },
        { eventType: "bet", eventField: "valid_bet", statRange: "30d", operator: ">=", value: "10000" }
      ] }]
    },
    {
      id: "tag-auto-vip-no-upgrade",
      name: "近90日无VIP升级",
      color: "#6172f3",
      type: "automatic",
      enabled: true,
      exitHours: "",
      description: "近90天未发生VIP升级",
      ruleGroups: [{ logic: "NOT_OR", conditions: [{ eventType: "vip", eventField: "vip_upgrade_count", statRange: "90d", operator: ">=", value: "1" }] }]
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
        { eventType: "withdraw", eventField: "withdraw_count", statRange: "30d", operator: ">=", value: "3" },
        { eventType: "withdraw", eventField: "withdraw_success_rate", statRange: "30d", operator: "<", value: "50" }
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
        { eventType: "campaign", eventField: "participation_count", statRange: "30d", operator: ">=", value: "1" },
        { eventType: "bet", eventField: "bet_count", statRange: "30d", operator: "=", value: "0" }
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
        { logic: "AND", conditions: [{ eventType: "deposit", eventField: "deposit_count", statRange: "7d", operator: ">=", value: "1" }] },
        { logic: "AND", conditions: [{ eventType: "bet", eventField: "bet_count", statRange: "7d", operator: ">=", value: "1" }] }
      ]
    },
    {
      id: "tag-auto-withdraw-failed-paused",
      name: "连续提现失败关注",
      color: "#b42318",
      type: "automatic",
      enabled: false,
      exitHours: "",
      description: "近30天提现失败且提现次数不少于3次，当前暂停规则",
      ruleGroups: [{ logic: "AND", conditions: [
        { eventType: "withdraw", eventField: "withdraw_status", statRange: "30d", operator: "=", value: "failed" },
        { eventType: "withdraw", eventField: "withdraw_count", statRange: "30d", operator: ">=", value: "3" }
      ] }]
    },
    {
      id: "tag-auto-large-outflow-paused",
      name: "大额出账观察",
      color: "#667085",
      type: "automatic",
      enabled: false,
      exitHours: "",
      description: "近24小时账变出账达到10000，当前暂停规则",
      ruleGroups: [{ logic: "AND", conditions: [
        { eventType: "ledger", eventField: "ledger_amount", statRange: "24h", operator: ">=", value: "10000" },
        { eventType: "ledger", eventField: "ledger_direction", statRange: "24h", operator: "=", value: "out" }
      ] }]
    }
  ];
  var fallbackTags = defaultManualTags.concat(defaultAutoTags);
  var memory = { tags: null, assignments: null };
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

  function cloneRuleGroups(groups) {
    if (!Array.isArray(groups)) return [];
    return groups.map(function (group) {
      var logic = group && ["AND", "OR", "NOT_AND", "NOT_OR"].indexOf(group.logic) !== -1 ? group.logic : "AND";
      return {
        logic: logic,
        conditions: group && Array.isArray(group.conditions) ? group.conditions.map(function (condition) {
          return {
            eventType: String(condition.eventType || ""),
            eventField: String(condition.eventField || ""),
            statRange: String(condition.statRange || ""),
            operator: String(condition.operator || ""),
            value: String(condition.value == null ? "" : condition.value),
            valueEnd: String(condition.valueEnd == null ? "" : condition.valueEnd),
            negate: condition.negate === true,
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
    return {
      id: String(tag.id),
      name: String(tag.name),
      color: /^#[0-9a-f]{6}$/i.test(String(tag.color || "")) ? String(tag.color) : "#1683ff",
      type: tag.type === "automatic" ? "automatic" : "manual",
      enabled: tag.enabled !== false,
      exitHours: Number.isFinite(exitHours) && exitHours > 0 ? exitHours : "",
      description: String(tag.description || ""),
      ruleGroups: cloneRuleGroups(tag.ruleGroups)
    };
  }

  function getTags() {
    if (memory.tags === null) {
      var stored = read(tagKey, null);
      var hasStoredTags = Array.isArray(stored);
      var source = hasStoredTags ? stored : fallbackTags;
      memory.tags = source.map(normalizeTag).filter(Boolean);
      var shouldSeed = !hasStoredTags || read(autoSeedKey, 0) !== autoSeedVersion;
      var shouldWrite = !hasStoredTags || JSON.stringify(memory.tags) !== JSON.stringify(stored);
      if (hasStoredTags && shouldSeed) {
        defaultAutoTags.forEach(function (seed) {
          var alreadyExists = memory.tags.some(function (tag) {
            return tag.id === seed.id || tag.name.toLowerCase() === seed.name.toLowerCase();
          });
          if (!alreadyExists) memory.tags.push(normalizeTag(seed));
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
    if (stored && typeof stored === "object" && !Array.isArray(stored)) {
      memory.assignments = stored;
    } else if (stored === null) {
      var tagsByName = {};
      getTags().forEach(function (tag) { tagsByName[tag.name] = tag.id; });
      memory.assignments = {};
      Object.keys(initialAssignments).forEach(function (memberId) {
        memory.assignments[memberId] = initialAssignments[memberId]
          .map(function (name) { return tagsByName[name]; })
          .filter(Boolean);
      });
      write(assignmentKey, memory.assignments);
    }
    return memory.assignments;
  }

  function saveAssignments(assignments) {
    memory.assignments = assignments;
    write(assignmentKey, assignments);
  }

  function createTag(name, color, settings) {
    var normalized = String(name || "").trim();
    var options = settings && typeof settings === "object" ? settings : {};
    if (!normalized) throw new Error("请输入标签名称");
    if (getTags().some(function (tag) { return tag.name.toLowerCase() === normalized.toLowerCase(); })) {
      throw new Error("标签名称已存在");
    }
    var tag = {
      id: "tag-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      name: normalized,
      color: color || "#1683ff",
      type: options.type === "automatic" ? "automatic" : "manual",
      enabled: options.enabled !== false,
      exitHours: options.exitHours == null || options.exitHours === "" ? "" : Number(options.exitHours),
      description: String(options.description || ""),
      ruleGroups: cloneRuleGroups(options.ruleGroups)
    };
    memory.tags.push(tag);
    write(tagKey, memory.tags);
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
    var next = normalizeTag(Object.assign({}, memory.tags[existingIndex], patch, { name: normalizedName }));
    memory.tags[existingIndex] = next;
    write(tagKey, memory.tags);
    return normalizeTag(next);
  }

  function deleteTag(id) {
    memory.tags = getTags().filter(function (tag) { return tag.id !== id; });
    write(tagKey, memory.tags);
    var assignments = getAssignments();
    Object.keys(assignments).forEach(function (memberId) {
      assignments[memberId] = assignments[memberId].filter(function (tagId) { return tagId !== id; });
    });
    saveAssignments(assignments);
  }

  function getMemberTagIds(memberId) {
    var ids = getAssignments()[String(memberId)] || [];
    return Array.isArray(ids) ? ids.slice() : [];
  }

  function getMemberTags(memberId) {
    var ids = getMemberTagIds(memberId);
    return getTags().filter(function (tag) { return ids.indexOf(tag.id) !== -1; });
  }

  function setMemberTagIds(memberId, tagIds) {
    var available = getTags().filter(function (tag) { return tag.type === "manual"; }).map(function (tag) { return tag.id; });
    var unique = Array.from(new Set((Array.isArray(tagIds) ? tagIds : []).filter(function (id) {
      return available.indexOf(id) !== -1;
    })));
    var assignments = getAssignments();
    if (unique.length) assignments[String(memberId)] = unique;
    else delete assignments[String(memberId)];
    saveAssignments(assignments);
  }

  function countAssignments(id) {
    return Object.keys(getAssignments()).reduce(function (total, memberId) {
      return total + (getMemberTagIds(memberId).indexOf(id) !== -1 ? 1 : 0);
    }, 0);
  }

  function refresh() {
    memory.tags = null;
    memory.assignments = null;
    getTags();
    getAssignments();
  }

  global.MemberTagStore = {
    getTags: getTags,
    createTag: createTag,
    updateTag: updateTag,
    deleteTag: deleteTag,
    getMemberTags: getMemberTags,
    getMemberTagIds: getMemberTagIds,
    setMemberTagIds: setMemberTagIds,
    countAssignments: countAssignments,
    refresh: refresh
  };
}(window));
