(function (global) {
  "use strict";

  var tagKey = "business-user-tags-v1";
  var assignmentKey = "business-user-tag-assignments-v1";
  var fallbackTags = [
    { id: "tag-focus", name: "重点关注", color: "#d97706" },
    { id: "tag-value", name: "高价值", color: "#1683ff" },
    { id: "tag-risk", name: "风险用户", color: "#d92d20" },
    { id: "tag-new", name: "新注册", color: "#12a06a" }
  ];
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

  function getTags() {
    if (memory.tags === null) {
      var stored = read(tagKey, null);
      memory.tags = Array.isArray(stored) ? stored : fallbackTags.slice();
      if (!Array.isArray(stored)) write(tagKey, memory.tags);
    }
    return memory.tags.map(function (tag) {
      return { id: tag.id, name: tag.name, color: tag.color };
    });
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

  function createTag(name, color) {
    var normalized = String(name || "").trim();
    if (!normalized) throw new Error("请输入标签名称");
    if (getTags().some(function (tag) { return tag.name.toLowerCase() === normalized.toLowerCase(); })) {
      throw new Error("标签名称已存在");
    }
    var tag = {
      id: "tag-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      name: normalized,
      color: color || "#1683ff"
    };
    memory.tags.push(tag);
    write(tagKey, memory.tags);
    return { id: tag.id, name: tag.name, color: tag.color };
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
    var available = getTags().map(function (tag) { return tag.id; });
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
    deleteTag: deleteTag,
    getMemberTags: getMemberTags,
    getMemberTagIds: getMemberTagIds,
    setMemberTagIds: setMemberTagIds,
    countAssignments: countAssignments,
    refresh: refresh
  };
}(window));
