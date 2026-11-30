'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, 'custom', 'js', file), 'utf8');
const clone = value => JSON.parse(JSON.stringify(value));
let data, captured, failStorage = false, writes = 0;
const dialogs = [], notices = [], navigations = [];
const context = {window: {}, document: {readyState: 'loading', addEventListener() {}}, FormData: class {
  constructor(form) { this.values = form.values; }
  forEach(callback) { Object.entries(this.values).forEach(([key, value]) => (Array.isArray(value) ? value : [value]).forEach(item => { if (item != null) callback(item, key); })); }
}, console};
vm.createContext(context);
const coreSource = read('新渠道管理.js');
vm.runInContext(coreSource.replace("  if (document.readyState === 'loading')", "  window.__seed = function () { return normalizeState(makeSeed()); }; window.__normalize=normalizeState;window.__mediaTrackingFor=mediaTrackingFor;window.__buildRequired=packageBuildRequired;window.__downloadType=packageDownloadType;\n  if (document.readyState === 'loading')"), context);
const packageSource = read('channel-management-packages.js');
vm.runInContext(packageSource, context);
const linksSource = read('channel-management-links.js');
vm.runInContext(linksSource.replace('  window.CMLinks =', '  window.__links = {edit: edit, action: action, addMedia:addMedia};\n  window.CMLinks ='), context);
context.window.CM = {
  getState: () => clone(data),
  saveState(next) { if (failStorage) throw new Error('Storage denied'); data = clone(context.window.__normalize(clone(next))); writes++; },
  packageBuildRequired: context.window.__buildRequired, packageDownloadType: context.window.__downloadType,
  mediaTrackingFor: context.window.__mediaTrackingFor,
  escape: value => String(value == null ? '' : value).replace(/[&<>"']/g, char => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[char])),
  dialog(options) { captured = options; dialogs.push(options); return {}; },
  toast(value) { notices.push(value); },
  go(view, args) { navigations.push({view, context: args}); },
  copy(value) { notices.push(value); return Promise.resolve(true); }
};
const links = context.window.CMLinks, hooks = context.window.__links;
function reset() { data = clone(context.window.__seed());data.channels[0].links=data.channels[0].links.slice(0,1);data=clone(context.window.__normalize(data)); captured = null; failStorage = false; writes = 0; dialogs.length = 0; notices.length = 0; navigations.length = 0; context.window.CMLanding = {list() { return []; }}; }
function channel() { return data.channels[0]; }
function primary() { return channel().links[0]; }
function form(values) { return {values: clone(values), elements: Object.fromEntries(Object.entries(values).map(([key,value])=>[key,{value}])), querySelectorAll() { return []; }, querySelector() { return {hidden: true, textContent: ''}; }}; }
function values(link, overrides) {
  const effective = links.effective(channel(), link || primary());
  return Object.assign({linkName: link ? link.linkName : 'new-entry', media: effective.media, domain: effective.domain, destination: effective.destination, type: effective.type, packageId: effective.packageId, status: 'enabled', landingId: link ? link.landingId || (link.landing ? '__legacy__' : '') : '', show: effective.download.show ? 'yes' : 'no', popup: effective.download.popup ? 'yes' : 'no', force: effective.download.force, days: String(effective.download.days), deposits: String(effective.download.deposits), withdrawals: String(effective.download.withdrawals), inGame: 'no', reward: 'no'}, overrides);
}
function trackingValues(overrides) { return Object.assign({provider: 'Meta Pixel', pixel: 'shared-pixel', registerEvent: 'media-register', firstPayEvent: 'media-first-pay', repeatPayEvent: 'media-repeat-pay'}, overrides); }
function submit(value) { let closed = false; captured.onSubmit(form(value), () => { closed = true; }); return closed; }
const tests = [];
function test(name, run) { tests.push({name, run}); }

test('Migration creates one stable main link without changing the legacy history aliases', () => {
  assert.equal(primary().id, 'LK-CH1001-MAIN');
  assert.equal(primary().legacy, true);
  assert.equal(primary().inheritConfig, false);
  const effective = links.effective(channel(), primary());
  assert.deepEqual(clone(effective.packageIds), channel().packageIds);
  assert.deepEqual(clone(effective.download), primary().config.download);
  assert.equal(links.validateChannel(channel(), data), '');
  const url = new URL(links.url(Object.assign({}, channel(), {language: 'English', currency: 'INR'}), primary()));
  assert.equal(url.searchParams.get('linkId'), 'LK-CH1001-MAIN');
  assert.equal(url.searchParams.has('lang'), false);
  assert.equal(url.searchParams.has('currency'), false);
});

test('Create, edit, duplicate, copy and report actions keep stable IDs and immutable history aliases', () => {
  const historic = clone(channel());
  hooks.edit(channel().id);
  assert.equal(submit(values(null)), true);
  assert.equal(channel().links.length, 2);
  const created = clone(channel().links[1]);
  assert.equal(created.legacy, false);
  assert.notEqual(created.id, primary().id);
  hooks.edit(channel().id, primary().id);
  assert.equal(submit(values(primary(), {linkName: 'main-renamed', media: 'TikTok'})), true);
  assert.equal(primary().id, historic.links[0].id);
  assert.equal(primary().linkName, 'main-renamed');
  assert.equal(channel().linkName, historic.linkName);
  assert.equal(channel().media, historic.media);
  assert.equal(JSON.stringify(data.spend), JSON.stringify(context.window.__seed().spend));
  hooks.action(channel().id, 'duplicate', created.id);
  assert.equal(submit(values(created, {linkName: 'new-entry-copy-2'})), true);
  assert.equal(channel().links.length, 3);
  assert.equal(new Set(channel().links.map(link => link.id)).size, 3);
  assert.equal(channel().links[2].legacy, false);
  hooks.action(channel().id, 'copy-url', created.id);
  assert.ok(!notices[notices.length - 1].includes('linkId=' + created.id),'Packing links do not expose copy-ready addresses');
  data.channelPackages.find(record=>record.channelId===channel().id&&record.linkId===created.id).status='ready';
  hooks.action(channel().id, 'copy-url', created.id);
  assert.ok(notices[notices.length - 1].includes('linkId=' + created.id));
  hooks.action(channel().id, 'report', created.id);
  assert.equal(navigations[navigations.length - 1].context.link, created.id);
});

test('Duplicate names are case-insensitive and failed persistence preserves the same editable draft', () => {
  const before = JSON.stringify(data);
  hooks.edit(channel().id);
  const options = captured, draft = values(null, {linkName: primary().linkName.toUpperCase()});
  assert.throws(() => submit(draft), /不可重复/);
  assert.equal(JSON.stringify(data), before);
  assert.equal(writes, 0);
  draft.linkName = 'fresh-link';
  failStorage = true;
  assert.throws(() => submit(draft), /Storage denied/);
  assert.equal(JSON.stringify(data), before);
  assert.equal(captured, options, 'failed persistence keeps the editor open');
  failStorage = false;
  assert.equal(submit(draft), true);
  assert.equal(channel().links.length, 2);
});

test('Closing a link editor leaves all saved data untouched', () => {
  const before = JSON.stringify(data);
  hooks.edit(channel().id, primary().id);
  assert.equal(JSON.stringify(data), before);
  links.open(channel().id);
  assert.equal(JSON.stringify(data), before);
  assert.equal(captured.readonly, true);
  assert.ok(captured.html.includes('data-link-action="create"'));
});

test('Each link selects one matching mother package and saves an isolated download policy', () => {
  hooks.edit(channel().id);
  assert.throws(() => submit(values(null, {type:'native',packageId:'PK1002'})), /匹配/);
  assert.equal(channel().links.length, 1);
  assert.throws(() => submit(values(null, {days:'-1'})), /非负整数/);
  assert.throws(() => submit(values(null, {packageId:'PK1002',force:'app'})), /PWA/);
  assert.equal(submit(values(null, {packageId:'PK1002',type:'pwa',days:'4',deposits:'2'})), true);
  const separate = channel().links[1];
  assert.equal(separate.packageId,'PK1002');assert.equal(separate.inheritConfig,false);
  assert.deepEqual(separate.config.packageIds, ['PK1002']);
  assert.deepEqual(separate.config.download.types,['pwa']);
  channel().packageIds = ['PK1003']; channel().download.types = ['fast'];channel().download.days=99;
  assert.deepEqual(clone(links.effective(channel(), primary()).packageIds), ['PK1001']);
  assert.deepEqual(clone(links.effective(channel(), separate).packageIds), ['PK1002']);
  assert.equal(links.effective(channel(),separate).download.days,4);assert.equal(links.effective(channel(),primary()).download.days,0);
});

test('Toggle and delete require confirmation; failed storage changes neither links nor historical spend', () => {
  const history = JSON.stringify(data.spend), id = primary().id;
  hooks.action(channel().id, 'toggle', id);
  assert.equal(primary().status, 'enabled');
  failStorage = true;
  assert.throws(() => submit({}), /Storage denied/);
  assert.equal(primary().status, 'enabled');
  failStorage = false;
  assert.equal(submit({}), true);
  assert.equal(primary().status, 'disabled');
  hooks.action(channel().id, 'toggle', id); assert.equal(submit({}), true);
  assert.equal(primary().status, 'enabled');
  hooks.action(channel().id, 'delete', id);
  assert.equal(channel().links.length, 1);
  assert.equal(submit({}), true);
  assert.equal(channel().links.length, 0);
  assert.equal(JSON.stringify(data.spend), history);
});

test('A channel-code package can be selected without stopping other links or the channel', () => {
  hooks.edit(channel().id);
  const existing=clone(primary());assert.equal(submit(values(null,{type:'channel',packageId:'PK1003'})),true);
  assert.equal(channel().status,'enabled');assert.deepEqual(primary(),existing);
  const record=data.channelPackages.find(item=>item.linkId===channel().links[1].id);assert.equal(record.packageId,'PK1003');assert.equal(record.channelCode,channel().code);assert.equal(record.status,'packing');
});

test('Landing catalog saves an independent material reference and safely handles corrupt catalog storage', () => {
  context.window.CMLanding = {list() { return [{id: 'LP1123', name: '1123', status: 'enabled'}]; }};
  hooks.edit(channel().id);
  assert.ok(captured.html.includes('name="landingId"'));
  assert.equal(submit(values(null, {destination: 'landing', landingId: 'LP1123'})), true);
  assert.equal(channel().links[1].landingId, 'LP1123');
  assert.equal(channel().links[1].landing, '1123');
  assert.ok(links.url(channel(), channel().links[1]).includes('template=LP1123'));
  context.window.CMLanding.list = () => { throw new Error('corrupt'); };
  assert.doesNotThrow(() => hooks.edit(channel().id, channel().links[1].id));
  assert.match(captured.html, /落地页目录读取失败/);
  assert.match(captured.html, /name="landingId" disabled/);
  const before = JSON.stringify(data);
  assert.throws(() => submit(values(channel().links[1], {linkName: 'catalog-kept'})), /读取失败/);
  assert.equal(JSON.stringify(data), before, 'catalog read failure cannot report a successful reference save');
  assert.equal(channel().links[1].landingId, 'LP1123');
  hooks.edit(channel().id);
  assert.equal(submit(values(null, {linkName: 'direct-during-error', destination: 'lobby'})), true, 'broken landing catalog must not block an ordinary direct link');
  assert.equal(channel().links[2].landingId, undefined);
});

test('A valid empty catalog offers no invented templates and blocks new landing destinations', () => {
  hooks.edit(channel().id);
  assert.ok(captured.html.includes('暂无可用落地页模板'));
  assert.equal(captured.html.includes('value="__legacy__"'), false, 'new links cannot inherit an unreferenced historic template');
  assert.equal(captured.html.includes('name="landing"'), false);
  const before = JSON.stringify(data);
  assert.throws(() => submit(values(null, {destination: 'landing'})), /目录中有效/);
  assert.throws(() => submit(values(null, {destination: 'landing', landingId: 'LP-DELETED'})), /目录中有效/);
  assert.throws(() => submit(values(null, {destination: 'landing', landingId: '__legacy__'})), /目录中有效/);
  assert.equal(JSON.stringify(data), before);
  assert.equal(submit(values(null, {destination: 'lobby'})), true, 'ordinary direct links need no landing template');
});

test('Historical links retain their old template read-only and replacement requires a current catalog ID', () => {
  primary().destination = 'landing';
  const legacyName = primary().landing;
  hooks.edit(channel().id, primary().id);
  assert.ok(captured.html.includes('历史配置'));
  assert.equal(submit(values(primary(), {landing: 'tampered-template'})), true);
  assert.equal(primary().landing, legacyName, 'historic label is preserved from saved data, not submitted text');
  hooks.action(channel().id, 'duplicate', primary().id);
  assert.equal(captured.html.includes('value="__legacy__"'), false, 'copying creates a new link requiring a valid template');
  assert.throws(() => submit(values(null, {destination: 'landing', landingId: '__legacy__'})), /目录中有效/);
  context.window.CMLanding = {list() { return [{id: 'LP-NEW', name: 'New material', status: 'enabled'}]; }};
  hooks.edit(channel().id, primary().id);
  assert.equal(submit(values(primary(), {landingId: 'LP-NEW'})), true);
  assert.equal(primary().landingId, 'LP-NEW');
  assert.equal(primary().landing, 'New material');
  hooks.edit(channel().id, primary().id);
  context.window.CMLanding.list = () => [];
  const before = JSON.stringify(data);
  assert.throws(() => submit(values(primary())), /目录中有效/);
  assert.equal(JSON.stringify(data), before, 'deleted references are rechecked at save time');
});

test('Replacing a link package affects one owned build only and preserves other links and spend', () => {
  hooks.edit(channel().id);assert.equal(submit(values(null,{packageId:'PK1002',type:'pwa'})),true);
  const before=clone(data), other=clone(channel().links[1]);
  const otherBuild=clone(data.channelPackages.find(record=>record.channelId===channel().id&&record.linkId===other.id));
  hooks.edit(channel().id,primary().id);const draft=values(primary(),{packageId:'PK1003'}), options=captured;
  failStorage=true;assert.throws(()=>submit(draft),/Storage denied/);assert.deepEqual(data,before);assert.equal(captured,options);
  failStorage=false;assert.equal(submit(draft),true);assert.equal(primary().packageId,'PK1003');assert.deepEqual(channel().links[1],other);
  assert.deepEqual(data.channelPackages.find(record=>record.id===otherBuild.id),otherBuild);
  const records=data.channelPackages.filter(record=>record.channelId===channel().id&&record.linkId===primary().id);assert.equal(records.length,1);assert.equal(records[0].packageId,'PK1003');assert.equal(records[0].status,'packing');
  assert.deepEqual(data.spend,before.spend);assert(data.channelPackageHistory.some(record=>record.packageId==='PK1001'&&record.linkId===primary().id));
});

test('Links select built-in media directly while saved custom media remain available',()=>{
  channel().mediaList = ['Facebook'];
  hooks.edit(channel().id);assert.equal(submit(values(null,{media:'Google'})),true);assert.equal(channel().links[1].media,'Google');assert(channel().mediaList.includes('Google'));
  hooks.addMedia(channel().id);const before=clone(data),options=captured;failStorage=true;assert.throws(()=>submit({media:'__custom__',customMedia:'Affiliate'}),/Storage denied/);assert.deepEqual(data,before);assert.equal(captured,options);
  failStorage=false;assert.equal(submit({media:'__custom__',customMedia:'Affiliate'}),true);assert(channel().mediaList.includes('Affiliate'));assert.deepEqual(channel().links,before.channels[0].links);
  hooks.addMedia(channel().id);assert.throws(()=>submit({media:'__custom__',customMedia:'affiliate'}),/已存在/);
  hooks.edit(channel().id,undefined,false,'Affiliate');assert.equal(submit(values(null,{media:'Affiliate',linkName:'affiliate-entry'})),true);assert.equal(channel().links[2].media,'Affiliate');
  hooks.edit(channel().id);const snapshot=JSON.stringify(data);assert.throws(()=>submit(values(null,{linkName:'bad-group',media:'MissingMedia'})),/选项无效/);assert.equal(JSON.stringify(data),snapshot);
});

test('Link forms omit media pixel fields and creating or editing links cannot overwrite media settings', () => {
  const before = clone(data), media = clone(channel().mediaTracking);
  hooks.edit(channel().id);
  assert.doesNotMatch(captured.html, /name="(?:provider|pixel|registerEvent|firstPayEvent|repeatPayEvent)"/);
  assert.equal(submit(values(null, {provider: 'Meta Pixel', pixel: 'UNTRUSTED-LINK-PIXEL'})), true);
  const created = channel().links[1];
  assert.equal(Object.prototype.hasOwnProperty.call(created, 'tracking'), false);
  assert.deepEqual(channel().mediaTracking, media);
  hooks.edit(channel().id, created.id);
  assert.equal(submit(values(created, {provider: 'TikTok Pixel', pixel: 'ANOTHER-UNTRUSTED-PIXEL'})), true);
  assert.deepEqual(channel().mediaTracking, media);
  assert.equal(Object.prototype.hasOwnProperty.call(channel().links[1], 'tracking'), false);
  assert.deepEqual(data.channels.slice(1), before.channels.slice(1));
  assert.deepEqual(data.spend, before.spend);
});

test('One media configuration updates every same-media link without affecting other media, channels or history', () => {
  hooks.edit(channel().id); assert.equal(submit(values(null, {linkName: 'second-facebook'})), true);
  hooks.edit(channel().id); assert.equal(submit(values(null, {linkName: 'separate-tiktok', media: 'TikTok'})), true);
  const before = clone(data), id = channel().id;
  links.openMediaSettings(id, 'Facebook'); assert.equal(captured.readonly, true); assert.equal(captured.onSubmit, undefined); assert.equal(writes, 2);
  links.openMediaSettings(id, 'Facebook', true);
  for (const name of ['provider', 'pixel', 'registerEvent', 'firstPayEvent', 'repeatPayEvent']) assert.ok(captured.html.includes('name="' + name + '"'));
  const editing = captured;
  failStorage = true; assert.throws(() => submit(trackingValues()), /Storage denied/); assert.deepEqual(data, before); assert.equal(captured, editing);
  failStorage = false; assert.equal(submit(trackingValues()), true);
  assert.equal(writes, 3, 'All same-media entries share one configuration write');
  for (const link of channel().links.filter(item => item.media === 'Facebook')) assert.deepEqual(clone(links.effective(channel(), link).tracking), trackingValues());
  const other = channel().links.find(item => item.media === 'TikTok');
  assert.deepEqual(clone(links.effective(channel(), other).tracking), clone(links.effective(before.channels[0], before.channels[0].links.find(item => item.id === other.id)).tracking));
  assert.deepEqual(channel().links, before.channels[0].links);
  assert.deepEqual(data.channels.slice(1), before.channels.slice(1)); assert.deepEqual(data.spend, before.spend);
  assert.deepEqual(data.channelPackages, before.channelPackages); assert.deepEqual(data.channelPackageHistory, before.channelPackageHistory);
});

test('Invalid or cancelled media edits preserve saved settings and conflicts require explicit confirmation', () => {
  const before = clone(data), id = channel().id;
  links.openMediaSettings(id, 'Facebook', true);
  assert.throws(() => submit(trackingValues({pixel: ''})), /补全|像素/); assert.deepEqual(data, before);
  if (captured.onCancel) captured.onCancel(); assert.deepEqual(data, before);
  channel().mediaTrackingConflicts = {Facebook: [trackingValues({pixel: 'historic-one'}), trackingValues({pixel: 'historic-two'})]};
  const conflicted = clone(data);
  links.openMediaSettings(id, 'Facebook', true);
  assert.match(captured.html, /name="trackingConfirm"/);
  assert.throws(() => submit(trackingValues()), /确认/); assert.deepEqual(data, conflicted);
  assert.equal(submit({...trackingValues(), trackingConfirm: 'yes', trackingConflict: '-1'}), true);
  assert.ok(!channel().mediaTrackingConflicts || !channel().mediaTrackingConflicts.Facebook);
  assert.deepEqual(channel().mediaTracking.Facebook, trackingValues());
  assert.deepEqual(channel().links, conflicted.channels[0].links); assert.deepEqual(data.spend, conflicted.spend);
});

test('Unselected migrated links never borrow another link package',()=>{
  primary().packageId='';primary().pendingPackageIds=['PK1001','PK1002'];primary().status='disabled';channel().packageIds=['PK1003'];
  assert.equal(links.effective(channel(),primary()).packageId,'');assert.deepEqual(clone(links.effective(channel(),primary()).packageIds),[]);
});

test('Delivery URLs require an enabled link and usable package with its own ready build',()=>{
  const link=primary(),record=data.channelPackages.find(item=>item.channelId===channel().id&&item.linkId===link.id);
  assert(links.deliveryUrl(channel(),link,data).includes('linkId='+link.id));
  for(const status of ['packing','failed']){record.status=status;assert.equal(links.deliveryUrl(channel(),link,data),'');}
  record.status='ready';link.status='disabled';assert.equal(links.deliveryUrl(channel(),link,data),'');link.status='enabled';
  channel().status='disabled';assert.equal(links.deliveryUrl(channel(),link,data),'');channel().status='enabled';
  const pkg=data.packages.find(pkg=>pkg.id===link.packageId);pkg.appConfig={enabled:false};assert(links.deliveryUrl(channel(),link,data),'Removed APP enabled flag does not block published packages');
  pkg.status='draft';assert.equal(links.deliveryUrl(channel(),link,data),'');pkg.status='published';
  const version=pkg.currentVersion;pkg.currentVersion='missing-current';assert.equal(links.deliveryUrl(channel(),link,data),'');pkg.currentVersion=version;
  channel().restrictions.masked=true;assert.equal(links.deliveryUrl(channel(),link,data),'https://'+link.domain+'/s/'+link.id);
  assert(links.url(channel(),link).includes('channel='+channel().code),'Full attribution URL remains available for history independently of masked delivery');
});

test('Channel link list has one table and create action with a media column and retained media filter',()=>{
  hooks.edit(channel().id);assert.equal(submit(values(null,{media:'TikTok'})),true);
  let returned=0;links.open(channel().id,{media:'TikTok',onReturn(){returned++;}});
  assert.equal((captured.html.match(/<table\b/g)||[]).length,1);
  assert.equal((captured.html.match(/data-link-action="create"/g)||[]).length,1);
  assert.match(captured.html,/<th>媒体<\/th>/);assert.match(captured.html,/name="linkMediaFilter"/);
  assert(captured.html.includes(channel().links[1].id));assert(!captured.html.includes(primary().id));
  assert(!captured.html.includes('data-link-action="add-media"'));
  captured.onCancel();assert.equal(returned,1);
  hooks.action(channel().id,'media-settings',undefined,'TikTok');
  captured.onCancel();assert.match(captured.html,/name="linkMediaFilter"/);assert(captured.html.includes('value="TikTok" selected'));
  hooks.action(channel().id,'edit',channel().links[1].id);captured.onCancel();assert(captured.html.includes('value="TikTok" selected'));
});

test('All new link paths generate distinct aliases, while edits retain the saved alias and ID',()=>{
  function alias(html,prefix=''){const result=html.match(new RegExp('name="'+prefix+'linkName" value="([^"]+)"'));assert(result);return result[1];}
  hooks.edit(channel().id);const first=alias(captured.html);assert.match(first,/^entry-/);
  assert.equal(submit(values(null,{linkName:first})),true);
  hooks.action(channel().id,'duplicate',primary().id);const duplicate=alias(captured.html);assert.match(duplicate,/^entry-/);assert.notEqual(duplicate,first);assert.notEqual(duplicate,primary().linkName);
  const embedded=links.entryForm(channel(),data,null,{channelEditor:true});const embeddedName=alias(embedded.html,'linkEntry_');assert.match(embeddedName,/^entry-/);assert.notEqual(embeddedName,duplicate);assert.match(embedded.html,/name="linkEntry_linkName"[^>]*readonly/);
  hooks.edit(channel().id,primary().id);assert.equal(alias(captured.html),primary().linkName);assert.match(captured.html,/历史归因保持不变/);
});

test('Creating a custom-media link is atomic and immediately makes it available for shared media tracking',()=>{
  hooks.edit(channel().id);assert.match(captured.html,/value="__custom__"/);assert.match(captured.html,/name="customMedia"/);
  const before=clone(data), draft=values(null,{media:'__custom__',customMedia:'Direct Partner',linkName:'direct-partner'});
  assert.throws(()=>submit({...draft,customMedia:''}),/自定义媒体名称/);
  assert.throws(()=>submit({...draft,customMedia:'facebook'}),/已存在/);
  failStorage=true;assert.throws(()=>submit(draft),/Storage denied/);assert.deepEqual(data,before);
  failStorage=false;assert.equal(submit(draft),true);assert(channel().mediaList.includes('Direct Partner'));assert.equal(channel().links[1].media,'Direct Partner');
  links.openMediaSettings(channel().id,'Direct Partner');assert(captured.html.includes('value="Direct Partner" selected'));assert.match(captured.html,/data-media-add/);
});

test('Media configuration returns directly to its origin and cancellation of edits restores its saved view',()=>{
  let returned=0;const origin={onReturn(){returned++;}};
  links.openMediaSettings(channel().id,'Facebook',false,origin);captured.onCancel();assert.equal(returned,1);
  links.openMediaSettings(channel().id,'Facebook',true,origin);const before=clone(data);captured.onCancel();assert.equal(captured.readonly,true);assert.deepEqual(data,before);captured.onCancel();assert.equal(returned,2);
  links.openMediaSettings(channel().id,'Facebook');assert.equal(captured.onCancel,undefined,'An independent media entry closes without opening another detail modal');
});

test('Entry form reveals custom media and only the download controls that apply to the chosen policy',()=>{
  const markers=Object.fromEntries(['tracking-summary','custom-media','landing','package-empty','package-summary','download-details','download-triggers'].map(key=>['[data-link-'+key+']',{hidden:false,innerHTML:'',textContent:''}]));
  const controls={};
  function radios(name,all,selected){controls[name]=all.map(value=>({type:'radio',value,checked:value===selected,disabled:false}));}
  function set(name,value){controls[name].forEach(node=>node.type==='radio'?node.checked=node.value===value:node.value=value);}
  radios('type',['link','pwa','native'],'link');radios('destination',['lobby','landing'],'lobby');radios('show',['yes','no'],'no');radios('popup',['yes','no'],'yes');radios('packageId',['PK1001','PK1002'],'PK1001');
  const appOption={hidden:false,disabled:false};controls.media=[{value:'Facebook'}];controls.force=[{value:'remind',querySelector(){return appOption;}}];
  const packages=controls.packageId.map(input=>({dataset:{linkPackage:input.value},hidden:false,querySelector(){return input;}}));
  let sync;
  const root={dataset:{},querySelector(selector){return markers[selector];},querySelectorAll(selector){if(selector==='[data-link-package]')return packages;const match=selector.match(/^\[name="([^"]+)"\]$/);return match?controls[match[1]]||[]:[];},addEventListener(name,listener){if(name==='change')sync=listener;}};
  links.entryForm(channel(),data,primary()).mount({querySelector(){return root;}});
  assert.equal(markers['[data-link-download-details]'].hidden,true);assert.equal(controls.force[0].value,'none');
  set('show','yes');sync();assert.equal(markers['[data-link-download-details]'].hidden,false);assert.equal(markers['[data-link-download-triggers]'].hidden,true);
  set('popup','yes');sync();assert.equal(markers['[data-link-download-triggers]'].hidden,false);
  set('media','__custom__');sync();assert.equal(markers['[data-link-custom-media]'].hidden,false);assert.match(markers['[data-link-tracking-summary]'].innerHTML,/自定义媒体/);
  set('type','pwa');sync();assert.equal(packages[0].hidden,true);assert.equal(controls.packageId[0].checked,false);assert.equal(packages[1].hidden,false);
  set('packageId','PK1002');set('force','app');sync();assert.equal(appOption.hidden,true);assert.equal(appOption.disabled,true);assert.equal(controls.force[0].value,'none');
  set('destination','landing');sync();assert.equal(markers['[data-link-landing]'].hidden,false);
});

test('Media filter updates the shared link table and remains applied when build status refreshes',()=>{
  hooks.edit(channel().id);assert.equal(submit(values(null,{media:'TikTok'})),true);
  const table={innerHTML:''},body={scrollTop:88};
  const modal={hidden:false,querySelector(selector){return {'[data-link-list]':{},'[data-link-rows]':table,'.cm-dialog-body':body}[selector];},querySelectorAll(){return [];}};
  context.document.getElementById=()=>modal;
  let change;
  const filter={value:'TikTok',addEventListener(name,listener){change=listener;}};
  links.open(channel().id);captured.onOpen({elements:{linkMediaFilter:filter},addEventListener(){}});change();
  assert(table.innerHTML.includes(channel().links[1].id));assert(!table.innerHTML.includes(primary().id));assert.equal(body.scrollTop,88);
  filter.value='';change();assert(table.innerHTML.includes(primary().id));assert(table.innerHTML.includes(channel().links[1].id));
  delete context.document.getElementById;
});

test('Saving a newly selected media reveals its link rather than leaving it behind an old media filter',()=>{
  links.open(channel().id,{media:'Facebook'});
  hooks.action(channel().id,'create',undefined,'Facebook');assert(captured.html.includes('value="Facebook" selected'));
  assert.equal(submit(values(null,{media:'TikTok'})),true);
  const created=channel().links[1];assert(captured.html.includes(created.id));assert(captured.html.includes('value="TikTok" selected'));
});

for (const item of tests) { reset(); item.run(); console.log('PASS ' + item.name); }
assert.equal(linksSource.includes('\ufffd'), false);
assert.equal(/\?{3}/.test(linksSource), false);
console.log('Channel management link checks passed: ' + tests.length);
