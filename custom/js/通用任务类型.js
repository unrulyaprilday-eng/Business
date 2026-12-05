(function (global) {
  'use strict';

  var categories = [
    { id: '1', label: '账号与客户端' },
    { id: '2', label: '充提' },
    { id: '3', label: '游戏行为' },
    { id: '4', label: '活动参与' },
    { id: '5', label: '邀请' }
  ];
  var comparators = [
    { id: 'gt', symbol: '>', label: '大于' },
    { id: 'gte', symbol: '≥', label: '至少' },
    { id: 'lt', symbol: '<', label: '小于' },
    { id: 'lte', symbol: '≤', label: '最多' }
  ];
  var scopeModes = [
    { id: '', label: '不限' },
    { id: 'vendor', label: '厂商' },
    { id: 'gameType', label: '游戏类型' },
    { id: 'gameIds', label: '游戏 ID' }
  ];
  function definition(code, name, kind, basis, unit, targetLabel, legacyCode, phrase) {
    return {
      code: code, name: name, categoryId: code.charAt(0), kind: kind,
      basis: basis, unit: unit, targetLabel: targetLabel,
      gameScope: code.charAt(0) === '3',
      fixedSource: code === '40001' ? { id: '45', name: '红包雨' } : null,
      legacyCode: legacyCode, phrase: phrase
    };
  }
  var types = [
    definition('10001', '用户登录', 'event', '登录事件', null, '', '1003', '完成用户登录'),
    definition('10002', '绑定手机', 'event', '手机绑定成功', null, '', null, '成功绑定手机'),
    definition('10003', '绑定邮箱', 'event', '邮箱绑定成功', null, '', null, '成功绑定邮箱'),
    definition('10004', '下载 APP', 'event', '收到可归属当前会员的下载完成信号，信号来源由接入活动确认', null, '', null, '完成 APP 下载并经来源系统确认'),
    definition('10005', '完成 KYC', 'event', 'KYC 审核通过', null, '', null, '完成 KYC 并审核通过'),
    definition('20001', '单次存款金额', 'numeric', '单笔存款金额，盘口币种', 'currency', '目标金额', '1002', '单笔存款金额'),
    definition('20002', '存款金额（累计）', 'numeric', '累计存款金额，盘口币种', 'currency', '目标金额', '2001', '累计存款金额'),
    definition('20003', '存款次数（累计）', 'numeric', '存款笔数，笔', '笔', '目标笔数', '2002', '累计存款笔数'),
    definition('20004', '完成首充', 'event', '充值业务判定为首充且交易成功', null, '', null, '完成首次成功充值'),
    definition('20005', '完成提现', 'event', '一笔提现成功完成', null, '', null, '成功完成一笔提现'),
    definition('30001', '投注金额（单次）', 'numeric', '单笔投注金额，盘口币种', 'currency', '目标金额', '4101', '单笔投注金额'),
    definition('30002', '投注次数', 'numeric', '投注次数，次', '次', '目标次数', '4201', '投注次数'),
    definition('30003', '投注金额（累计）', 'numeric', '累计投注金额，盘口币种', 'currency', '目标金额', '4202', '累计投注金额'),
    definition('30004', '盈利金额（单次）', 'numeric', '单笔盈利金额，盘口币种', 'currency', '目标金额', '4102', '单笔盈利金额'),
    definition('30005', '盈利倍数（单次）', 'numeric', '单笔盈利倍数，倍', '倍', '目标倍数', '4103', '单笔盈利倍数'),
    definition('30006', '盈利金额（累计）', 'numeric', '累计盈利金额，盘口币种', 'currency', '目标金额', '4204', '累计盈利金额'),
    definition('30007', '连续胜出任务', 'numeric', '连续胜出次数，次', '次', '目标次数', '4205', '连续胜出次数'),
    definition('40001', '参与红包雨活动任务', 'numeric', '领取 ID 45 红包雨的次数，次', '次', '目标次数', '12002', '领取红包雨（ID 45）次数'),
    definition('40002', '领取一次返利', 'event', '对应活动认定的一笔返利领取成功', null, '', null, '成功领取一笔返利'),
    definition('50001', '邀请好友任务（人数）', 'numeric', '邀请好友人数，人', '人', '目标人数', '3002', '邀请好友人数'),
    definition('50002', '有效邀请人数任务', 'numeric', '符合现有有效邀请条件的人数，人', '人', '目标人数', '13003', '有效邀请人数')
  ];
  function string(value) { return value == null ? '' : String(value).trim(); }
  function resolve(code) {
    code = string(code);
    return types.filter(function (type) { return type.code === code || type.legacyCode === code; })[0] || null;
  }
  function comparatorId(value) {
    var aliases = { '>': 'gt', '>=': 'gte', '≥': 'gte', '<': 'lt', '<=': 'lte', '≤': 'lte' };
    value = string(value);
    return Object.prototype.hasOwnProperty.call(aliases, value) ? aliases[value] : value;
  }
  function getComparators(type, context) {
    type = resolve(type && typeof type === 'object' ? type.code : type);
    if (!type || type.kind === 'event') return [];
    var mapping = (context && context.comparatorsByType) || {};
    var permitted = Object.prototype.hasOwnProperty.call(mapping, type.code) ? mapping[type.code] : mapping['*'];
    if (!Array.isArray(permitted)) return [];
    permitted = permitted.map(comparatorId);
    return comparators.filter(function (item) { return permitted.indexOf(item.id) !== -1; });
  }
  function normalize(input) {
    input = input || {};
    var type = resolve(input.typeCode);
    var row = {
      id: input.id,
      typeCode: type ? type.code : string(input.typeCode),
      comparator: comparatorId(input.comparator),
      target: string(input.target),
      scopeMode: string(input.scopeMode),
      scopeValues: []
    };
    var values = Array.isArray(input.scopeValues) ? input.scopeValues : (input.scopeValues == null || input.scopeValues === '' ? [] : [input.scopeValues]);
    values.forEach(function (value) {
      value = string(value);
      if (value && row.scopeValues.indexOf(value) === -1) row.scopeValues.push(value);
    });
    if (type && type.kind === 'event') { row.comparator = ''; row.target = ''; }
    if (type && !type.gameScope) { row.scopeMode = ''; row.scopeValues = []; }
    if (!row.scopeMode) row.scopeValues = [];
    return row;
  }
  function error(field, message) { return { field: field, message: message }; }
  function precision(value) {
    return typeof value === 'number' && isFinite(value) && value >= 0 && Math.floor(value) === value ? value : 2;
  }
  function validate(input, context) {
    context = context || {};
    var row = normalize(input);
    var type = resolve(row.typeCode);
    if (!type) return error('typeCode', '请选择有效的任务类型');
    if (Array.isArray(context.allowedCodes) && context.allowedCodes.indexOf(type.code) === -1) return error('typeCode', '当前活动不支持此任务类型');
    if (type.kind === 'numeric') {
      if (!getComparators(type, context).some(function (item) { return item.id === row.comparator; })) return error('comparator', '请选择当前活动支持的比较符');
      // Keep decimal strings intact: conversion to Number would lose precision or accept exponent notation.
      if (!/^\d+(?:\.\d+)?$/.test(row.target) || !/[1-9]/.test(row.target)) return error('target', '请输入大于 0 的目标值');
      var parts = row.target.split('.');
      if (type.unit !== 'currency' && type.unit !== '倍' && parts.length > 1) return error('target', '笔数、次数和人数必须为正整数');
      if (type.unit === 'currency' || type.unit === '倍') {
        var limit = precision(type.unit === 'currency' ? context.currencyPrecision : context.multiplierPrecision);
        if (parts.length > 1 && parts[1].length > limit) return error('target', '目标值最多支持 ' + limit + ' 位小数');
        if (type.unit === 'currency' && !string(context.currency)) return error('target', '缺少当前盘口币种');
      }
    }
    if (type.gameScope && row.scopeMode) {
      if (!scopeModes.some(function (mode) { return mode.id === row.scopeMode; })) return error('scopeMode', '请选择有效的游戏范围方式');
      if (!row.scopeValues.length) return error('scopeValues', '请选择游戏范围');
      if (row.scopeMode !== 'gameIds' && row.scopeValues.length !== 1) return error('scopeValues', '厂商和游戏类型仅支持单选');
      var options = context.scopeOptions && context.scopeOptions[row.scopeMode];
      if (!Array.isArray(options) || !row.scopeValues.every(function (value) { return options.some(function (option) { return string(option.id) === value; }); })) return error('scopeValues', '游戏范围包含无效或已失效的选项');
    }
    return null;
  }
  function preview(input, context) {
    context = context || {};
    if (validate(input, context)) return '';
    var row = normalize(input);
    var type = resolve(row.typeCode);
    if (type.kind === 'event') return type.phrase;
    var comparator = getComparators(type, context).filter(function (item) { return item.id === row.comparator; })[0];
    var text = type.phrase + comparator.label + ' ' + row.target + (type.unit === 'currency' ? ' ' + string(context.currency) : ' ' + type.unit);
    if (row.scopeMode) {
      var options = context.scopeOptions[row.scopeMode];
      var names = row.scopeValues.map(function (value) { return options.filter(function (option) { return string(option.id) === value; })[0].name; });
      var mode = scopeModes.filter(function (item) { return item.id === row.scopeMode; })[0];
      text += '（' + mode.label + '：' + names.join('、') + '）';
    }
    return text;
  }
  global.GeneralTaskTypes = {
    categories: categories, types: types, comparators: comparators, scopeModes: scopeModes,
    resolve: resolve, getComparators: getComparators, normalize: normalize, validate: validate, preview: preview
  };
})(window);
