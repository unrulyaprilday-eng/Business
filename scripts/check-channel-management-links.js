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
function clearChannelMedia(target = channel()) { target.media = ''; target.mediaList = []; target.mediaTypes = {}; target.mediaTracking = {}; target.mediaTrackingConflicts = {}; target.links = []; }
function form(values) { return {values: clone(values), elements: Object.fromEntries(Object.entries(values).map(([key,value])=>[key,{value}])), querySelectorAll() { return []; }, querySelector() { return {hidden: true, textContent: ''}; }}; }
function values(link, overrides) {
  const effective = links.effective(channel(), link || primary());
  return Object.assign({linkName: link ? link.linkName : 'new-entry', media: effective.media, domain: effective.domain, packageId: effective.packageId, status: 'enabled'}, overrides);
}
function trackingValues(overrides) { return Object.assign({provider: 'Meta Pixel', pixel: 'shared-pixel', registerEvent: 'media-register', firstPayEvent: 'media-first-pay', repeatPayEvent: 'media-repeat-pay'}, overrides); }
function mediaValues(mediaName, mediaType = 'other', overrides) { return Object.assign({mediaName, mediaType, provider: '无'}, overrides); }
function submit(value, submitter) { let closed = false; captured.onSubmit(form(value), () => { closed = true; }, submitter); return closed; }
const tests = [];
function test(name, run) { tests.push({name, run}); }

test('Migration creates one stable main link without changing the legacy history aliases', () => {
  assert.equal(primary().id, 'LK-CH1001-MAIN');
  assert.equal(primary().legacy, true);
  assert.equal(primary().inheritConfig, false);
  const effective = links.effective(channel(), primary());
  assert.deepEqual(clone(effective.packageIds), channel().packageIds);
  assert.equal('download' in effective, false);
  assert.equal('download' in primary().config, false);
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

test('Link status switches preserve drafts and save an unchecked native checkbox as disabled', () => {
  hooks.edit(channel().id);
  assert.match(captured.beforeFooterHtml, /<input type="checkbox" role="switch" class="cm-status-switch" name="status" value="enabled" aria-label="启用推广链接" aria-describedby="cm-link-status-help" checked>/);
  assert.match(captured.beforeFooterHtml,/id="cm-link-status-help"/);
  assert.doesNotMatch(captured.html, /name="status"/);
  const unchecked = values(null); delete unchecked.status;
  const before = clone(data), editing = captured;
  failStorage = true;
  assert.throws(() => submit(unchecked), /Storage denied/);
  assert.deepEqual(data, before); assert.equal(captured, editing);
  failStorage = false;
  assert.equal(submit(unchecked), true);
  const created = channel().links[1]; assert.equal(created.status, 'disabled');
  hooks.edit(channel().id, created.id);
  assert.match(captured.beforeFooterHtml, /aria-label="启用推广链接" aria-describedby="cm-link-status-help">/);
  assert.equal(submit(values(created, {status: 'enabled'})), true);
  assert.equal(channel().links[1].status, 'enabled');
  hooks.edit(channel().id, created.id);
  assert.equal(submit(values(created, {status: 'disabled'})), true);
  assert.equal(channel().links[1].status, 'disabled');
});

test('Link row switches reflect saved link state independently of channel and build readiness', () => {
  const switchPattern = /<button type="button" class="cm-status-switch" role="switch"[^>]*aria-checked="true"[^>]*data-link-action="toggle"[^>]*><\/button>/;
  links.open(channel().id);
  assert.match(captured.html, switchPattern);
  assert.equal((captured.html.match(/data-link-action="toggle"/g) || []).length, 1);
  const firstRow = captured.html.match(/<tbody data-link-rows>(<tr>.*?<\/tr>)/)[1];
  assert.doesNotMatch(firstRow.split('<td>').at(-1), /data-link-action="toggle"/);
  channel().status = 'disabled';
  links.open(channel().id); assert.match(captured.html, switchPattern); assert.match(captured.html, /渠道已停用/);
  channel().status = 'enabled';
  data.channelPackages.find(item => item.channelId === channel().id && item.linkId === primary().id).status = 'packing';
  links.open(channel().id); assert.match(captured.html, switchPattern); assert.match(captured.html, /待就绪/);
  primary().status = 'disabled';
  links.open(channel().id); assert.match(captured.html, /role="switch"[^>]*aria-checked="false"/); assert.match(captured.html, /链接已停用/);
});

test('New links record only their mother package and ignore all injected download fields', () => {
  hooks.edit(channel().id);
  assert.throws(() => submit(values(null, {packageId:'PK-MISSING'})), /母包/);
  assert.equal(channel().links.length, 1);
  assert.equal(submit(values(null, {packageId:'PK1002',show:'no',download:{show:false},popup:'yes',force:'app',days:'-1',deposits:'bad',withdrawals:'-2',inGame:'yes',reward:'yes'})), true);
  const separate = channel().links[1];
  assert.equal(separate.type,'link');assert.equal(separate.destination,'lobby');
  assert.equal(separate.packageId,'PK1002');assert.equal(separate.inheritConfig,false);
  assert.deepEqual(separate.config.packageIds, ['PK1002']);
  assert.deepEqual(separate.config,{packageIds:['PK1002']});
  const pwaBuild=data.channelPackages.find(record=>record.channelId===channel().id&&record.linkId===separate.id);
  assert.equal(pwaBuild.dynamic,false);assert.equal(pwaBuild.status,'ready','PWA mother packages are immediately usable without dynamic packing');
  channel().packageIds = ['PK1003']; channel().download={show:false,types:['fast'],days:99};
  assert.deepEqual(clone(links.effective(channel(), primary()).packageIds), ['PK1001']);
  assert.deepEqual(clone(links.effective(channel(), separate).packageIds), ['PK1002']);
  assert.equal('download' in links.effective(channel(),separate),false);
  assert.equal('download' in links.effective(channel(),primary()),false);
});

test('Links accept no visibility choice and ignore arbitrary obsolete choices',()=>{
  for(const [index,show] of [undefined,'keep','invalid','no'].entries()) {
    hooks.edit(channel().id);
    assert.doesNotMatch(captured.html,/name="show"|下载入口/);
    assert.equal(submit(values(null,{linkName:'no-download-'+index,show,force:'app',popup:'yes',days:'invalid'})),true);
    assert.deepEqual(channel().links.at(-1).config,{packageIds:['PK1001']});
  }
});

test('Historical download metadata survives edits but never affects effective settings or enabling', () => {
  const history={show:false,types:['missing'],popup:true,force:'app',days:-1,deposits:'invalid',withdrawals:-4,inGame:true,reward:true,customHistory:{note:'retain'}};
  primary().config.download=clone(history);
  primary().packageId='PK1002';primary().config.packageIds=['PK1002'];primary().status='disabled';
  data=clone(context.window.__normalize(data));
  assert.deepEqual(primary().config.download,history);
  assert.equal('download' in links.effective(channel(),primary()),false);
  assert.equal(links.validateChannel(channel(),data),'');
  hooks.edit(channel().id,primary().id);
  assert.equal(submit(values(primary(),{show:'no',popup:'no',force:'none',days:'99',deposits:'99',withdrawals:'99',inGame:'no',reward:'no'})),true);
  assert.deepEqual(primary().config.download,history);
  assert.equal('download' in links.effective(channel(),primary()),false);
  assert.equal(primary().status,'enabled');
  assert.ok(links.deliveryUrl(channel(),primary(),data),'Historical download settings cannot block delivery');
  hooks.action(channel().id,'duplicate',primary().id);
  assert.equal(submit(values(primary(),{linkName:'history-copy',popup:'yes',force:'app',days:'-1'})),true);
  assert.deepEqual(channel().links[1].config,{packageIds:['PK1002']});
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

test('A dynamic Android mother package can be selected without stopping other links or the channel', () => {
  hooks.edit(channel().id);
  const existing=clone(primary());assert.equal(submit(values(null,{packageId:'PK1003'})),true);
  assert.equal(channel().status,'enabled');assert.deepEqual(primary(),existing);
  const record=data.channelPackages.find(item=>item.linkId===channel().links[1].id);assert.equal(record.packageId,'PK1003');assert.equal(record.channelCode,channel().code);assert.equal(record.status,'packing');
});

test('Entry forms omit routing controls and new links ignore injected routing values without reading the landing catalog', () => {
  let catalogReads=0;
  context.window.CMLanding={list(){catalogReads++;throw new Error('corrupt');}};
  hooks.edit(channel().id);
  assert.doesNotMatch(captured.html, /name="(?:type|destination|landingId|landing)"|data-link-landing/);
  for(const id of ['PK1001','PK1002','PK1003']) assert(captured.html.includes('data-link-package="'+id+'"'));
  assert.equal(submit(values(null,{type:'invalid-injected-type',destination:'landing',landingId:'LP-INJECTED',landing:'Injected material'})),true);
  const created=channel().links[1];
  assert.equal(created.type,'link');assert.equal(created.destination,'lobby');
  assert.equal(created.landingId,undefined);assert.equal(created.landing||'','');
  assert.equal(catalogReads,0);
});

test('Historical routing remains immutable on edit, including deleted and legacy landing references', () => {
  let catalogReads=0;
  context.window.CMLanding={list(){catalogReads++;throw new Error('corrupt');}};
  for(const landingId of [undefined,'LP-DELETED']){
    primary().type='native';primary().destination='landing';primary().landing='Saved material';
    if(landingId) primary().landingId=landingId; else delete primary().landingId;
    const original=clone(primary());
    hooks.edit(channel().id,primary().id);
    assert.doesNotMatch(captured.html,/name="(?:type|destination|landingId|landing)"|data-link-landing/);
    assert.equal(submit(values(primary(),{type:'pwa',destination:'lobby',landingId:'LP-INJECTED',landing:'Injected material'})),true);
    for(const key of ['type','destination','landingId','landing']) assert.equal(primary()[key],original[key]);
  }
  assert.equal(catalogReads,0,'Editing historic references never consults the current landing catalog');
  hooks.edit(channel().id,primary().id);
  const before=clone(data);
  assert.throws(()=>submit(values(primary(),{packageId:'PK1002',type:'link'})),/兼容/);
  assert.deepEqual(data,before,'Injected type cannot bypass historical mother-package restrictions');
});

test('Duplicating a landing link preserves routing and checks its source template again at save time', () => {
  primary().type='native';primary().destination='landing';primary().landingId='LP-SOURCE';primary().landing='Saved material';
  let catalog=[{id:'LP-SOURCE',name:'Current material',status:'enabled'}],catalogReads=0;
  context.window.CMLanding={list(){catalogReads++;return catalog;}};
  hooks.action(channel().id,'duplicate',primary().id);
  assert.equal(catalogReads,0,'Opening the duplicate form does not validate or expose landing choices');
  assert.doesNotMatch(captured.html,/name="(?:type|destination|landingId|landing)"|data-link-landing/);
  const source=clone(primary());
  assert.equal(submit(values(primary(),{linkName:'landing-copy',type:'pwa',destination:'lobby',landingId:'LP-INJECTED',landing:'Injected material'})),true);
  const copied=channel().links[1];
  assert.equal(copied.type,source.type);assert.equal(copied.destination,source.destination);assert.equal(copied.landingId,source.landingId);
  assert(links.url(channel(),copied).includes('template=LP-SOURCE'));assert.deepEqual(primary(),source);assert.equal(catalogReads,1);
  for(const invalid of [[],[{id:'LP-SOURCE',name:'Disabled material',status:'disabled'}]]){
    catalog=[{id:'LP-SOURCE',name:'Current material',status:'enabled'}];
    hooks.action(channel().id,'duplicate',primary().id);
    catalog=invalid;
    const before=clone(data),editing=captured;
    assert.throws(()=>submit(values(primary(),{linkName:'blocked-copy'})),/落地页|模板/);
    assert.deepEqual(data,before);assert.equal(captured,editing);
  }
  delete primary().landingId;
  hooks.action(channel().id,'duplicate',primary().id);
  const before=clone(data);
  assert.throws(()=>submit(values(primary(),{linkName:'legacy-copy',landingId:'LP-SOURCE'})),/落地页|模板/);
  assert.deepEqual(data,before,'A submitted catalog ID cannot replace a legacy source reference while duplicating');
});

test('Direct link duplication preserves its saved route without consulting a broken landing catalog',()=>{
  primary().type='native';primary().destination='register';
  context.window.CMLanding={list(){throw new Error('Direct copies must not read this catalog');}};
  const original=clone(primary());
  hooks.action(channel().id,'duplicate',primary().id);
  assert.equal(submit(values(primary(),{linkName:'register-copy',type:'pwa',destination:'landing',landingId:'LP-INJECTED'})),true);
  assert.equal(channel().links[1].type,'native');assert.equal(channel().links[1].destination,'register');
  assert.deepEqual(primary(),original);
});

test('Replacing a link package affects one owned build only and preserves other links and spend', () => {
  hooks.edit(channel().id);assert.equal(submit(values(null,{packageId:'PK1002'})),true);
  const before=clone(data), other=clone(channel().links[1]);
  const otherBuild=clone(data.channelPackages.find(record=>record.channelId===channel().id&&record.linkId===other.id));
  hooks.edit(channel().id,primary().id);const draft=values(primary(),{packageId:'PK1003'}), options=captured;
  failStorage=true;assert.throws(()=>submit(draft),/Storage denied/);assert.deepEqual(data,before);assert.equal(captured,options);
  failStorage=false;assert.equal(submit(draft),true);assert.equal(primary().packageId,'PK1003');assert.deepEqual(channel().links[1],other);
  assert.deepEqual(data.channelPackages.find(record=>record.id===otherBuild.id),otherBuild);
  const records=data.channelPackages.filter(record=>record.channelId===channel().id&&record.linkId===primary().id);assert.equal(records.length,1);assert.equal(records[0].packageId,'PK1003');assert.equal(records[0].status,'packing');
  assert.deepEqual(data.spend,before.spend);assert(data.channelPackageHistory.some(record=>record.packageId==='PK1001'&&record.linkId===primary().id));
});

test('Links select only channel-bound media and reject presets or custom names that were never added',()=>{
  channel().mediaList = ['Facebook'];channel().mediaTracking = {Facebook: channel().mediaTracking.Facebook};channel().mediaTrackingConflicts = {};
  hooks.edit(channel().id);
  assert.doesNotMatch(captured.html,/value="(?:Google|TikTok|__custom__)"|name="customMedia"/);
  const before=clone(data), options=captured;
  for(const media of ['Google','TikTok','MissingMedia','__custom__']){
    assert.throws(()=>submit(values(null,{linkName:'bad-group',media,customMedia:'Implicit Partner'})),/媒体/);
    assert.deepEqual(data,before);assert.equal(captured,options);assert.equal(writes,0);
  }
  hooks.addMedia(channel().id);const adding=captured;
  assert.match(captured.html,/name="mediaName"/);assert.match(captured.html,/name="mediaType"/);assert.doesNotMatch(captured.html,/name="(?:mediaMode|customMedia|trackingMedia)"/);
  failStorage=true;assert.throws(()=>submit(mediaValues('Affiliate')),/Storage denied/);assert.deepEqual(data,before);assert.equal(captured,adding);
  failStorage=false;assert.equal(submit(mediaValues('Affiliate')),true);assert(channel().mediaList.includes('Affiliate'));assert.equal(channel().mediaTypes.Affiliate,'other');assert.deepEqual(channel().links,before.channels[0].links);
  hooks.addMedia(channel().id);assert.throws(()=>submit(mediaValues('affiliate')),/已存在/);
  hooks.edit(channel().id,undefined,false,'Affiliate');assert.equal(submit(values(null,{media:'Affiliate',linkName:'affiliate-entry'})),true);assert.equal(channel().links[1].media,'Affiliate');
});

test('Independent media derive standard names and require valid custom names with one atomic save',()=>{
  hooks.addMedia(channel().id);const before=clone(data),editing=captured;
  assert.doesNotMatch(captured.html,/name="(?:mediaMode|customMedia|trackingMedia)"/);
  for(const draft of [mediaValues(''),mediaValues('   '),mediaValues('Partner',''),mediaValues('Partner','invalid'),{mediaName:'Partner',provider:'无'},mediaValues('facebook'),mediaValues('Partner','google',trackingValues({pixel:''}))]){
    assert.throws(()=>submit(draft),/媒体|类型|已存在|补全|像素/);assert.deepEqual(data,before);assert.equal(captured,editing);assert.equal(writes,0);
  }
  if(captured.onCancel)captured.onCancel();assert.deepEqual(data,before);assert.equal(writes,0);
  for(const name of ['Google','TikTok','自然流量']) { assert.throws(()=>submit(mediaValues(name,'other')),/媒体|类型|选择/);assert.deepEqual(data,before); }
  hooks.addMedia(channel().id);assert.equal(submit(mediaValues('Injected Partner','google',trackingValues())),true);
  assert(channel().mediaList.includes('Google'));assert(!channel().mediaList.includes('Injected Partner'));assert.equal(channel().mediaTypes.Google,'google');assert.deepEqual(channel().mediaTracking.Google,trackingValues());assert.equal(writes,1);
  assert.deepEqual(channel().links,before.channels[0].links);assert.deepEqual(data.spend,before.spend);assert.deepEqual(data.channelPackages,before.channelPackages);
  hooks.addMedia(channel().id);assert.throws(()=>submit(mediaValues('GOOGLE','google')),/已存在/);assert.equal(writes,1);
  hooks.addMedia(channel().id);assert.equal(submit(mediaValues('Partner custom')),true);assert.equal(channel().mediaTypes['Partner custom'],'other');
  for(const type of ['facebook','tiktok','google']) { hooks.addMedia(channel().id);const option=captured.html.match(new RegExp('<option[^>]*value="'+type+'"[^>]*>'));assert(option);assert.match(option[0],/\bdisabled\b/);assert.throws(()=>submit(mediaValues('Bypass duplicate',type)),/已存在/); }
  hooks.addMedia(channel().id);assert.equal(submit(mediaValues('Ignored organic name','organic')),true);assert.equal(channel().mediaTypes['自然流量'],'organic');
  assert.deepEqual(channel().links,before.channels[0].links);
});

test('Every standard type creates its canonical media name even when submitted names are missing or injected',()=>{
  clearChannelMedia();data=clone(context.window.__normalize(data));const before=clone(data);
  for(const [type,name] of [['facebook','Facebook'],['tiktok','TikTok'],['google','Google'],['organic','自然流量']]) {
    hooks.addMedia(channel().id);const draft={mediaType:type,provider:'无'};if(type==='facebook'||type==='google')draft.mediaName='Injected '+type;assert.equal(submit(draft),true);
    assert(channel().mediaList.includes(name));assert.equal(channel().mediaTypes[name],type);assert(!channel().mediaList.includes('Injected '+type));
  }
  assert.equal(writes,4);assert.deepEqual(channel().links,[]);assert.deepEqual(data.spend,before.spend);assert.deepEqual(data.channelPackages,before.channelPackages);
});

test('Type changes autofill standard names and restore the custom name draft while editing keeps its saved name',()=>{
  function mount(dialog,type='',name='') {
    const listeners={};const typeControl={value:type,addEventListener(event,handler){listeners[event]=handler;}};
    const nameControl={value:name,readOnly:true,required:false};const provider={value:'无',addEventListener(){}};
    dialog.onOpen({elements:{mediaType:typeControl,mediaName:nameControl,provider},querySelectorAll(){return [];}});
    return {name:nameControl,change(value){typeControl.value=value;if(listeners.change)listeners.change();}};
  }
  hooks.addMedia(channel().id);assert.match(captured.html,/<input[^>]*name="mediaName"[^>]*readonly/);
  const before=clone(data),editor=mount(captured);assert.equal(editor.name.value,'');assert.equal(editor.name.readOnly,true);
  editor.change('google');assert.equal(editor.name.value,'Google');assert.equal(editor.name.readOnly,true);assert.equal(editor.name.required,false);
  editor.change('other');assert.equal(editor.name.value,'');assert.equal(editor.name.readOnly,false);assert.equal(editor.name.required,true);
  editor.name.value='My custom draft';editor.change('organic');assert.equal(editor.name.value,'自然流量');assert.equal(editor.name.readOnly,true);
  editor.change('other');assert.equal(editor.name.value,'My custom draft');editor.change('');assert.equal(editor.name.value,'');assert.equal(editor.name.readOnly,true);
  editor.change('other');assert.equal(editor.name.value,'My custom draft');assert.deepEqual(data,before);assert.equal(writes,0);
  links.openMediaSettings(channel().id,'Facebook',true);const existing=mount(captured,'facebook','Facebook');existing.change('google');assert.equal(existing.name.value,'Facebook');assert.equal(existing.name.readOnly,true);
});

test('Link media availability is scoped to the current channel and includes saved tracking and linked media',()=>{
  channel().mediaList=['Facebook'];channel().mediaTracking={Facebook:channel().mediaTracking.Facebook,'Tracking Partner':trackingValues()};channel().mediaTrackingConflicts={};
  data.channels[1].mediaList.push('Other Channel Partner');
  hooks.edit(channel().id);assert.match(captured.html,/<option value="Tracking Partner"/);assert.doesNotMatch(captured.html,/<option value="Other Channel Partner"/);
  const before=clone(data);assert.throws(()=>submit(values(null,{media:'Other Channel Partner'})),/媒体/);assert.deepEqual(data,before);
  delete channel().mediaTracking['Tracking Partner'];const removed=clone(data);
  assert.throws(()=>submit(values(null,{media:'Tracking Partner'})),/媒体/);assert.deepEqual(data,removed,'Media removed while the editor was open cannot be reintroduced implicitly');
  channel().mediaTracking['Tracking Partner']=trackingValues();
  assert.equal(submit(values(null,{media:'Tracking Partner'})),true);
  channel().mediaList=['Facebook'];delete channel().mediaTracking['Tracking Partner'];
  hooks.edit(channel().id);assert.match(captured.html,/<option value="Tracking Partner"/);
  links.openMediaSettings(channel().id);assert.doesNotMatch(captured.html,/<option value="(?:Google|自然流量|Other Channel Partner)"/);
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

test('Legacy media infer their type from their name without changing saved attribution',()=>{
  const target=channel();target.mediaList=['Facebook','TikTok','Google','自然流量','Legacy Partner'];delete target.mediaTypes;
  const before=clone(data);
  links.openMediaSettings(target.id);
  for(const [name,label] of [['Facebook','Facebook'],['TikTok','TikTok'],['Google','Google'],['自然流量','自然流量'],['Legacy Partner','其他']]) {
    assert(captured.html.includes('<td>'+name+'</td><td>'+label+'</td>'));
  }
  links.openMediaSettings(target.id,'Legacy Partner',true);assert.match(captured.html,/<option value="other" selected>/);
  assert.deepEqual(data,before);assert.equal(writes,0);
});

test('One media configuration updates every same-media link without affecting other media, channels or history', () => {
  hooks.edit(channel().id); assert.equal(submit(values(null, {linkName: 'second-facebook'})), true);
  hooks.edit(channel().id); assert.equal(submit(values(null, {linkName: 'separate-tiktok', media: 'TikTok'})), true);
  const before = clone(data), id = channel().id;
  links.openMediaSettings(id, 'Facebook'); assert.equal(captured.readonly, true); assert.equal(captured.onSubmit, undefined); assert.equal(writes, 2);
  for(const heading of ['媒体名称','媒体类型','埋点工具','操作']) assert(captured.html.includes(heading));
  assert.equal((captured.html.match(/<table\b/g)||[]).length,1);
  links.openMediaSettings(id, 'Facebook', true);
  assert.match(captured.html,/<input[^>]*name="mediaName"[^>]*readonly/);
  assert.match(captured.html,/<select[^>]*name="mediaType"/);
  assert.doesNotMatch(captured.html,/name="(?:mediaMode|customMedia|trackingMedia)"/);
  for (const name of ['provider', 'pixel', 'registerEvent', 'firstPayEvent', 'repeatPayEvent']) assert.ok(captured.html.includes('name="' + name + '"'));
  const editing = captured;
  const draft=mediaValues('Injected name','google',trackingValues());
  failStorage = true; assert.throws(() => submit(draft), /Storage denied/); assert.deepEqual(data, before); assert.equal(captured, editing);
  failStorage = false; assert.equal(submit(draft), true);
  assert.equal(writes, 3, 'All same-media entries share one configuration write');
  assert.equal(channel().mediaTypes.Facebook,'google');assert(!channel().mediaList.includes('Injected name'));assert.equal(captured.readonly,true);assert.match(captured.html,/<table\b/);
  for (const link of channel().links.filter(item => item.media === 'Facebook')) assert.deepEqual(clone(links.effective(channel(), link).tracking), trackingValues());
  const other = channel().links.find(item => item.media === 'TikTok');
  assert.deepEqual(clone(links.effective(channel(), other).tracking), clone(links.effective(before.channels[0], before.channels[0].links.find(item => item.id === other.id)).tracking));
  assert.deepEqual(channel().links, before.channels[0].links);
  assert.deepEqual(data.channels.slice(1), before.channels.slice(1)); assert.deepEqual(data.spend, before.spend);
  assert.deepEqual(data.channelPackages, before.channelPackages); assert.deepEqual(data.channelPackageHistory, before.channelPackageHistory);
});

test('Invalid or cancelled media edits preserve saved settings and confirmed editing resolves migrated conflicts', () => {
  const before = clone(data), id = channel().id;
  links.openMediaSettings(id, 'Facebook', true);
  assert.throws(() => submit(mediaValues('Facebook','facebook',trackingValues({pixel: ''}))), /补全|像素/); assert.deepEqual(data, before);
  assert.throws(() => submit(mediaValues('Facebook','',trackingValues())), /媒体|类型/);assert.deepEqual(data,before);
  if (captured.onCancel) captured.onCancel(); assert.deepEqual(data, before);
  channel().mediaTrackingConflicts = {Facebook: [trackingValues({pixel: 'historic-one'}), trackingValues({pixel: 'historic-two'})]};
  const conflicted = clone(data);
  links.openMediaSettings(id, 'Facebook', true);
  assert.match(captured.html, /name="trackingConfirm"/);
  assert.throws(()=>submit(mediaValues('Facebook','facebook',trackingValues())),/确认/);assert.deepEqual(data,conflicted);
  assert.equal(submit(mediaValues('Facebook','facebook',{...trackingValues(),trackingConfirm:'yes',trackingConflict:'-1'})), true);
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
  function alias(html){const result=html.match(/name="linkName" value="([^"]+)"/);assert(result);return result[1];}
  hooks.edit(channel().id);const first=alias(captured.html);assert.match(first,/^entry-/);assert.equal(captured.submitLabel,'创建链接');
  assert.equal(submit(values(null,{linkName:first})),true);
  hooks.action(channel().id,'duplicate',primary().id);const duplicate=alias(captured.html);assert.match(duplicate,/^entry-/);assert.notEqual(duplicate,first);assert.notEqual(duplicate,primary().linkName);
  links.startSetup(channel().id);assert.equal(submit(mediaValues('Alias Partner')),true);const setupName=alias(captured.html);assert.match(setupName,/^entry-/);assert.notEqual(setupName,duplicate);assert.doesNotMatch(captured.html,/linkEntry_/);
  hooks.edit(channel().id,primary().id);assert.equal(alias(captured.html),primary().linkName);assert.equal(captured.submitLabel,'保存修改');
});

test('Setup saves media independently, keeps failures editable and can finish without creating a link',()=>{
  const before=clone(data),id=channel().id;
  links.startSetup(id);assert.match(captured.title,/2 \/ 3 配置媒体/);assert.equal(captured.submitLabel,'保存并继续');assert.equal(captured.secondarySubmitLabel,'仅保存媒体');assert.equal(captured.onCancel,undefined);
  const editing=captured,draft=mediaValues('Setup Partner','other',{pixel:'ignored-draft'});
  failStorage=true;assert.throws(()=>submit(draft,{value:'finish'}),/Storage denied/);assert.equal(captured,editing);assert.deepEqual(data,before);
  failStorage=false;assert.equal(submit(draft,{value:'finish'}),true);assert.equal(captured,editing,'Finishing media must not open another dialog');assert.equal(writes,1);assert(channel().mediaList.includes('Setup Partner'));assert.equal(channel().mediaTypes['Setup Partner'],'other');assert.deepEqual(channel().mediaTracking['Setup Partner'],{provider:'无',pixel:'',registerEvent:'',firstPayEvent:'',repeatPayEvent:''});assert.deepEqual(channel().links,before.channels[0].links);assert.deepEqual(data.channels.slice(1),before.channels.slice(1));assert.deepEqual(data.spend,before.spend);
});

test('Setup carries its saved media into a fixed link form and opens a clean current-channel list',()=>{
  let returned=0;
  links.open(data.channels[1].id,{media:'TikTok',onReturn(){returned++;}});
  const id=channel().id,before=clone(data);
  links.startSetup(id);assert.equal(submit(mediaValues('New Setup Media','other',trackingValues())),true);
  assert.match(captured.title,/3 \/ 3 新增推广链接/);assert.match(captured.html,/name="media" value="New Setup Media" readonly/);assert.equal(captured.onCancel,undefined);assert.equal(writes,1);assert.deepEqual(channel().links,before.channels[0].links);
  const step3=captured,savedMedia=clone(data);
  assert.throws(()=>submit(values(null,{media:'Facebook'})),/上一步/);assert.deepEqual(data,savedMedia);assert.equal(captured,step3);
  failStorage=true;assert.throws(()=>submit(values(null,{media:'New Setup Media'})),/Storage denied/);assert.deepEqual(data,savedMedia);assert.equal(captured,step3);
  failStorage=false;assert.equal(submit(values(null,{media:'New Setup Media'})),true);assert.equal(channel().links[1].media,'New Setup Media');assert.deepEqual(channel().mediaTracking['New Setup Media'],trackingValues());assert.match(captured.title,/^推广链接/);assert.equal(captured.onCancel,undefined);assert.match(captured.html,/value="" selected>全部媒体/);assert.equal(returned,0);assert.deepEqual(data.channels.slice(1),before.channels.slice(1));assert.deepEqual(data.spend,before.spend);
});

test('An empty channel adds and persists a media before opening the link editor',()=>{
  const linkDraft=values(null,{media:'Direct Partner',linkName:'direct-partner'}),id=channel().id;clearChannelMedia();const before=clone(data);
  hooks.edit(id);assert.match(captured.title,/添加媒体/);const adding=captured;
  if(captured.onCancel)captured.onCancel();assert.deepEqual(data,before);assert.equal(writes,0);
  hooks.edit(id);failStorage=true;assert.throws(()=>submit(mediaValues('Direct Partner')),/Storage denied/);assert.deepEqual(data,before);assert.match(captured.title,/添加媒体/);
  failStorage=false;assert.equal(submit(mediaValues('Direct Partner')),true);assert.notEqual(captured,adding);assert.equal(writes,1);assert.equal(channel().links.length,0);
  assert.match(captured.html,/value="Direct Partner" selected/);assert.doesNotMatch(captured.html,/name="customMedia"|value="__custom__"/);
  const savedMedia=clone(data);
  if(captured.onCancel)captured.onCancel();assert.deepEqual(data,savedMedia);
  hooks.edit(id);failStorage=true;assert.throws(()=>submit(linkDraft),/Storage denied/);assert.deepEqual(data,savedMedia);
  failStorage=false;assert.equal(submit(linkDraft),true);assert.equal(channel().links.length,1);assert.equal(primary().media,'Direct Partner');
  assert.deepEqual(data.channels.slice(1),before.channels.slice(1));assert.deepEqual(data.spend,before.spend);
});

test('Empty media configuration offers adding a media without exposing unbound presets',()=>{
  const id=channel().id;clearChannelMedia();const before=clone(data);
  links.openMediaSettings(id);assert.match(captured.html,/data-media-add/);assert.doesNotMatch(captured.html,/<option value="(?:Facebook|TikTok|Google|自然流量)"/);assert.equal(captured.onSubmit,undefined);assert.deepEqual(data,before);
});

test('Setup adds only new media with mandatory fields and one atomic save',()=>{
  const before=clone(data);links.startSetup(channel().id);assert.match(captured.html,/name="mediaName"/);assert.match(captured.html,/name="mediaType"/);assert.doesNotMatch(captured.html,/name="(?:mediaMode|customMedia|trackingMedia)"/);const editing=captured;
  for(const draft of [mediaValues(''),mediaValues('Setup Partner',''),mediaValues('Setup Partner','invalid'),{mediaName:'Setup Partner',provider:'无'},mediaValues('facebook'),mediaValues('Setup Partner','facebook',trackingValues({pixel:''}))]){
    assert.throws(()=>submit(draft),/媒体|类型|已存在|补全|像素/);assert.deepEqual(data,before);assert.equal(captured,editing);assert.equal(writes,0);
  }
  assert.equal(submit(mediaValues('Injected Setup Name','google',trackingValues()),{value:'finish'}),true);assert(channel().mediaList.includes('Google'));assert(!channel().mediaList.includes('Injected Setup Name'));assert.equal(channel().mediaTypes.Google,'google');assert.deepEqual(channel().mediaTracking.Google,trackingValues());assert.equal(writes,1);
  assert.deepEqual(channel().links,before.channels[0].links);assert.deepEqual(data.spend,before.spend);assert.deepEqual(data.channelPackages,before.channelPackages);
  links.startSetup(channel().id);const saved=clone(data);assert.throws(()=>submit(mediaValues('GOOGLE','other'),{value:'finish'}),/已存在/);assert.deepEqual(data,saved);assert.equal(writes,1);
  channel().mediaTrackingConflicts={Facebook:[trackingValues({pixel:'historic-one'}),trackingValues({pixel:'historic-two'})]};
  const conflicted=clone(data);links.startSetup(channel().id);assert.throws(()=>submit(mediaValues('Facebook','facebook',trackingValues()),{value:'finish'}),/已存在/);assert.deepEqual(data,conflicted);
  links.openMediaSettings(channel().id,'Facebook',true);assert.equal(submit(mediaValues('Facebook','facebook',{...trackingValues(),trackingConfirm:'yes',trackingConflict:'-1'})),true);assert(!channel().mediaTrackingConflicts.Facebook);
});

test('Media configuration returns directly to its origin and cancellation of edits restores its saved view',()=>{
  let returned=0;const origin={onReturn(){returned++;}};
  links.openMediaSettings(channel().id,'Facebook',false,origin);captured.onCancel();assert.equal(returned,1);
  links.openMediaSettings(channel().id,'Facebook',true,origin);const before=clone(data);captured.onCancel();assert.equal(captured.readonly,true);assert.deepEqual(data,before);captured.onCancel();assert.equal(returned,2);
  links.openMediaSettings(channel().id,'Facebook');assert.equal(captured.onCancel,undefined,'An independent media entry closes without opening another detail modal');
});

test('Entry form mounts package and media summaries without download controls',()=>{
  const markers=Object.fromEntries(['tracking-summary','package-empty','package-summary'].map(key=>['[data-link-'+key+']',{hidden:false,innerHTML:'',textContent:''}]));
  const controls={};
  function radios(name,all,selected){controls[name]=all.map(value=>({type:'radio',value,checked:value===selected,disabled:false}));}
  function set(name,value){controls[name].forEach(node=>node.type==='radio'?node.checked=node.value===value:node.value=value);}
  radios('packageId',['PK1001','PK1002'],'PK1001');
  controls.media=[{value:'Facebook'}];
  const packages=controls.packageId.map(input=>({dataset:{linkPackage:input.value},hidden:false,querySelector(){return input;}}));
  let sync;
  const root={dataset:{},querySelector(selector){assert.doesNotMatch(selector,/data-link-(?:landing|download-details|download-triggers)/);return markers[selector];},querySelectorAll(selector){assert.doesNotMatch(selector,/name="(?:type|destination|landingId|show|popup|force|days|deposits|withdrawals|inGame|reward)"/);if(selector==='[data-link-package]')return packages;const match=selector.match(/^\[name="([^"]+)"\]$/);return match?controls[match[1]]||[]:[];},addEventListener(name,listener){if(name==='change')sync=listener;}};
  const entry=links.entryForm(channel(),data,primary());
  assert.doesNotMatch(entry.html,/data-link-custom-media|name="customMedia"|value="__custom__"/);
  assert.doesNotMatch(entry.html,/name="(?:show|popup|force|days|deposits|withdrawals|inGame|reward)"|data-link-download-(?:details|triggers)|下载入口/);
  for(const marker of Object.keys(markers)) assert(entry.html.includes(marker.slice(1,-1)),marker+' must remain mounted');
  entry.mount({querySelector(){return root;}});
  assert.equal(packages[0].hidden,false);assert.equal(packages[1].hidden,false);assert.equal(markers['[data-link-package-empty]'].hidden,true);
  assert.match(markers['[data-link-package-summary]'].textContent,/自动生成/);
  set('media','TikTok');sync();assert.match(markers['[data-link-tracking-summary]'].innerHTML,/媒体埋点/);
  set('packageId','PK1002');sync();
  assert.match(markers['[data-link-package-summary]'].textContent,/直接使用已选母包/);
  const historical=clone(primary());historical.type='pwa';historical.packageId='PK1002';
  root.dataset={};set('packageId','PK1001');
  links.entryForm(channel(),data,historical).mount({querySelector(){return root;}});
  assert.equal(packages[0].hidden,true);assert.equal(controls.packageId[0].checked,false);assert.equal(controls.packageId[0].disabled,true);assert.equal(packages[1].hidden,false);assert.equal(controls.packageId[1].disabled,false);
  set('packageId','PK1002');sync();assert.match(markers['[data-link-package-summary]'].textContent,/直接使用已选母包/);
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
