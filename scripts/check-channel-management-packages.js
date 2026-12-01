'use strict';
// Business-only VM checks: no browser or saved production data.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const sourcePath = path.join(__dirname, '../custom/js/channel-management-packages.js');
const source = fs.readFileSync(sourcePath, 'utf8');
const copy = value => JSON.parse(JSON.stringify(value));
const decode = value => String(value || '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const escape = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const attr = (tag, name) => decode((tag.match(new RegExp('\\b' + name + '="([^"]*)"')) || [,''])[1]);
function fakeForm(html) {
  const form = {elements: {}, nodes: {}, events: {}, closed: false};
  for (const match of html.matchAll(/<input\b[^>]*>/g)) {
    const tag = match[0], name = attr(tag, 'name');
    if (name) form.elements[name] = {value: attr(tag, 'value'), checked: /\schecked\b/.test(tag), disabled: /\sdisabled\b/.test(tag), files: [], validity: {badInput:false}, focus() {}};
  }
  for (const match of html.matchAll(/<select\b([^>]*)>([\s\S]*?)<\/select>/g)) {
    const options = [...match[2].matchAll(/<option\b([^>]*)>/g)].map(item => ({value: attr(item[1], 'value'), selected: /\sselected\b/.test(item[1])}));
    form.elements[attr(match[1], 'name')] = {value: (options.find(item => item.selected) || options[0] || {}).value || '', disabled: /\sdisabled\b/.test(match[1])};
  }
  for (const match of html.matchAll(/<textarea\b([^>]*)>([\s\S]*?)<\/textarea>/g)) form.elements[attr(match[1], 'name')] = {value: decode(match[2]), disabled: /\sdisabled\b/.test(match[1])};
  function node(selector) { return form.nodes[selector] ||= {hidden: true, textContent: '', innerHTML: '', events: {}, addEventListener(name, fn) { this.events[name] = fn; }, querySelector: node, insertAdjacentHTML() {}}; }
  form.querySelector = node;form.querySelectorAll = () => [];
  form.addEventListener = (name, fn) => (form.events[name] ||= []).push(fn);
  form.emit = (name, target) => (form.events[name] || []).forEach(fn => fn({target}));
  return form;
}
function harness() {
  const env = {data: {packages: [
    {id:'PK1',name:'Native One',type:'native',platform:'Android',status:'published',updatedAt:'2026-11-01',currentVersion:'1.0',versions:[{version:'1.0',status:'published',url:'https://download.example.test/native.apk',publishedAt:'2026-11-01'}]},
    {id:'PK2',name:'PWA Two',type:'pwa',platform:'PWA',status:'published',currentVersion:'1.0',versions:[{version:'1.0',status:'published',url:'https://pwa.example.test/'}]}
  ],channels:[{id:'CH1',name:'One',code:'AAAA',status:'enabled',packageIds:['PK2'],links:[{id:'L1',linkName:'first',packageId:'PK1',type:'channel',media:'Facebook',status:'enabled'},{id:'L2',linkName:'second',packageId:'PK2',type:'pwa',media:'TikTok',status:'enabled'}]}], channelPackages:[{id:'CP1',channelId:'CH1',linkId:'L1',packageId:'PK1',channelCode:'AAAA',status:'ready'},{id:'FOREIGN',channelId:'OTHER',linkId:'L1',packageId:'PK1',channelCode:'OTHER',status:'ready'}],global:{},spend:[]}, dialogs:[],events:{},fail:false,saves:0,navigations:[]};
  env.root = {innerHTML:'',addEventListener: (name,fn) => (env.events[name] ||= []).push(fn)};
  const api = {getState:()=>copy(env.data),saveState(next) {if(env.fail) throw new Error('Storage denied');env.data=copy(next);env.saves++;},escape,toast(){},copy(){return Promise.resolve(true);},go(view,context){env.navigations.push({view,context});},dialog(options){const record={options,form:fakeForm(options.html)};env.dialogs.push(record);if(options.onOpen)options.onOpen(record.form);return record.form;}};
  env.api=api;
  env.documentEvents={};env.dimensions=[512,512];env.deliverable=true;env.copies=[];
  api.copy=value=>{env.copies.push(value);return Promise.resolve(true);};
  const context={window:{CM:api,localStorage:{getItem(){return null;}},CMLinks:{deliveryUrl(channel,link){return env.deliverable && channel.status==='enabled' && link.status==='enabled' ? 'https://entry.example.test/?linkId='+link.id:'';},open(id,options){env.opened=id;env.openOptions=options;}}},document:{addEventListener(name,fn){env.documentEvents[name]=fn;},getElementById(id){if(id==='cm-packages')return env.root;if(id==='cm-modal')return {hidden:false,querySelector(){const found=env.latest().options.html.match(/data-pkg-usage="([^"]+)"/);return found?{getAttribute(){return found[1];}}:null;}};return null;}},URL,Promise,console,
    FileReader:class{readAsDataURL(){this.result='data:image/png;base64,YQ==';this.onload();}},
    Image:class{set src(_value){this.width=env.dimensions[0];this.height=env.dimensions[1];this.onload();}}
  };
  vm.runInNewContext(source,context,{filename:sourcePath});env.module=context.window.CMPackages;
  env.latest=()=>env.dialogs.at(-1);
  env.click=(action,id)=>{for(const fn of env.events.click||[])fn({target:{closest:()=>({dataset:{pkgAction:action,pkgId:id}})}});return env.latest();};
  env.submit=()=>{const r=env.latest();return r.options.onSubmit(r.form,()=>{r.form.closed=true;});};
  env.set=values=>{for(const [name,value] of Object.entries(values))env.latest().form.elements[name].value=value;};
  env.find=id=>env.data.packages.find(item=>item.id===id);
  env.module.init();env.module.render();return env;
}
let checks=0;
function test(name,run){run(harness());checks++;console.log('PASS '+name);}
test('A-side package catalog excludes B-side creation, uploads and lifecycle mutation',env=>{
  env.module.init();assert.equal(env.events.click.length,1);
  for(const action of ['create','new-version','disable','restore'])assert(!env.root.innerHTML.includes('data-pkg-action="'+action+'"'));
  for(const action of ['app-config','usage-links','install-reward','versions'])assert(env.root.innerHTML.includes('data-pkg-action="'+action+'"'));
  const before=JSON.stringify(env.data);env.click('create');env.click('disable','PK1');env.click('new-version','PK1');assert.equal(JSON.stringify(env.data),before);assert.equal(env.dialogs.length,0);
});
test('A-side minimum compatible version is optional read-only metadata beside the current version',env=>{
  assert(!env.root.innerHTML.includes('最低兼容版本：'));
  env.find('PK1').minCompatibleVersion='1.0<beta>';const before=JSON.stringify(env.data);env.module.render();
  assert(env.root.innerHTML.includes('<span class="cm-cell-sub">最低兼容版本：1.0&lt;beta&gt;</span></td>'));
  assert(!env.root.innerHTML.includes('name="minCompatibleVersion"'));assert.equal(JSON.stringify(env.data),before);
});
test('Usage comes only from each link and preserves exact channel-package ownership',env=>{
  assert.deepEqual(copy(env.module.usageLinks('PK1',env.data)).map(item=>item.link.id),['L1']);
  assert.deepEqual(copy(env.module.usageLinks('PK2',env.data)).map(item=>item.link.id),['L2']);
  env.module.showUsageLinks('PK1');const options=env.latest().options;
  assert.equal(options.readonly,true);assert(options.html.includes('CP1'));assert(!options.html.includes('FOREIGN'));assert(!options.html.includes('second'));
  env.api.buildCompatibility=()=>({version:'0.9',minimum:'1.0'});
  env.module.showUsageLinks('PK1');assert.match(env.latest().options.html,/成品包 0\.9 低于最低兼容版本<\/span>/);assert.doesNotMatch(env.latest().options.html,/重新打包/);
  env.data.channelPackages[0].status='packing';
  env.module.showUsageLinks('PK1');assert.match(env.latest().options.html,/成品包 0\.9 低于最低兼容版本 · 打包中<\/span>/);
  env.module.openBind('CH1');assert.equal(env.opened,'CH1');
});
test('APP configuration starts read-only and unsaved edits stay isolated',env=>{
  env.click('app-config','PK1');assert.equal(env.latest().options.readonly,true);
  for(const name of ['appName','desktopName','description','displayMode'])assert.equal(env.latest().form.elements[name].disabled,true,name);
  assert.equal(env.latest().form.elements.orientation,undefined);
  assert.equal(env.latest().form.elements.appEnabled,undefined);
  const before=JSON.stringify(env.data);assert.equal(env.submit(),false);
  env.latest().form.querySelector('[data-pkg-edit-app]').events.click();assert.equal(env.latest().options.readonly,false);
  env.set({appName:'Unsaved',desktopName:'Unsaved',description:'draft'});env.latest().options.onCancel();assert.equal(JSON.stringify(env.data),before);
  assert.equal(env.latest().options.readonly,true);assert.equal(env.latest().form.elements.appName.value,'Native One');
});
test('APP saves validate fields, retry persistence failures and change one package only',env=>{
  const before=copy(env.data);env.module.openAppConfig('PK1',true);const edit=env.latest();
  env.set({appName:'x'.repeat(61)});assert.equal(env.submit(),false);assert.equal(env.saves,0);
  env.set({appName:'App One',desktopName:'Desktop One',description:'Saved description',displayMode:'fullscreen'});
  env.fail=true;assert.equal(env.submit(),false);assert.equal(edit.form.closed,false);assert.equal(env.latest(),edit);assert.deepEqual(env.data,before);
  env.fail=false;assert.equal(env.submit(),true);assert.equal(env.latest().options.readonly,true);
  assert.deepEqual(env.find('PK1').appConfig,{appName:'App One',desktopName:'Desktop One',description:'Saved description',displayMode:'fullscreen',icon:null,splash:null});
  assert.deepEqual(env.find('PK2'),before.packages[1]);assert.deepEqual(env.data.channels,before.channels);assert.deepEqual(env.data.channelPackages,before.channelPackages);
  for(const key of ['name','type','platform','status','currentVersion','versions','updatedAt'])assert.deepEqual(env.find('PK1')[key],before.packages[0][key]);
});
test('Only PWA APP settings expose, validate and save screen orientation',env=>{
  env.module.openAppConfig('PK2');
  assert.equal(env.latest().form.elements.orientation.disabled,true);
  assert.equal(env.latest().form.elements.orientation.value,'portrait');
  env.latest().form.querySelector('[data-pkg-edit-app]').events.click();
  assert.equal(env.latest().form.elements.orientation.disabled,false);
  env.set({orientation:'invalid'});assert.equal(env.submit(),false);assert.equal(env.saves,0);
  assert.equal(env.latest().form.querySelector('[data-pkg-error]').textContent,'请选择有效的屏幕方向。');
  for(const orientation of ['landscape','portrait','any']){
    env.module.openAppConfig('PK2',true);env.set({orientation});assert.equal(env.submit(),true);
    assert.equal(env.find('PK2').appConfig.orientation,orientation);
    assert.equal(env.latest().form.elements.orientation.value,orientation);
  }
  assert.equal(env.find('PK1').appConfig,undefined);
});
test('Non-PWA APP settings ignore legacy orientation and omit it on save for every other type',env=>{
  for(const type of ['native','channel','fast']){
    const item=env.find('PK1');item.type=type;item.appConfig={orientation:'landscape',appName:'Existing',desktopName:'Existing',displayMode:'fullscreen'};
    const before=JSON.stringify(env.data);assert.equal(env.module.appConfig(item).orientation,undefined);
    env.module.openAppConfig('PK1');assert.equal(env.latest().form.elements.orientation,undefined);
    assert(!env.latest().options.html.includes('屏幕方向'));assert.equal(JSON.stringify(env.data),before);
    env.module.openAppConfig('PK1',true);assert.equal(env.latest().form.elements.orientation,undefined);
    env.set({appName:'Updated'});assert.equal(env.submit(),true);
    assert.equal(env.find('PK1').appConfig.orientation,undefined);assert.equal(env.find('PK1').appConfig.appName,'Updated');
    assert.equal(env.find('PK1').appConfig.displayMode,'fullscreen');
  }
});
test('PWA platform packages follow the existing package classification for orientation',env=>{
  env.find('PK1').platform='PWA';env.module.openAppConfig('PK1',true);
  env.set({orientation:'landscape'});assert.equal(env.submit(),true);
  assert.equal(env.find('PK1').appConfig.orientation,'landscape');
});
test('Blank display names fall back to package names and legacy APP enable flags have no UI effect',env=>{
  env.find('PK1').appConfig={appName:' ',desktopName:'',enabled:false};env.module.render();
  const value=env.module.appConfig(env.find('PK1'));assert.equal(value.appName,'Native One');assert.equal(value.desktopName,'Native One');assert.equal(value.enabled,undefined);
  assert(!env.root.innerHTML.includes('APP：停用'));env.click('copy','PK1');assert.equal(env.copies.length,1);
  env.module.openAppConfig('PK1',true);assert.equal(env.latest().form.elements.appEnabled,undefined);env.set({appName:'',desktopName:''});assert.equal(env.submit(),true);
  assert.equal(env.find('PK1').appConfig.enabled,undefined);assert.equal(env.module.appConfig(env.find('PK1')).appName,'Native One');assert.equal(env.data.channels[0].links[0].packageId,'PK1');
});
test('Downloads recheck A-side package and current-version publication while history remains available',env=>{
  env.click('copy','PK1');assert.equal(env.copies.length,1);
  env.find('PK1').versions[0].status='draft';env.click('copy','PK1');assert.equal(env.copies.length,1);env.module.render();assert(!env.root.innerHTML.includes('A 端状态 / 可用性'));assert(!env.root.innerHTML.includes('当前版本未发布'));
  env.find('PK1').versions[0].status='published';env.find('PK1').status='disabled';env.click('copy','PK1');assert.equal(env.copies.length,1);
  const before=JSON.stringify(env.data);env.click('versions','PK1');assert.equal(env.latest().options.readonly,true);assert(env.latest().options.html.includes('2026-11-01'));assert.equal(JSON.stringify(env.data),before);
});
test('Managing a usage link can return to the same package usage list',env=>{
  env.module.showUsageLinks('PK1');env.latest().form.emit('click',{closest:()=>({dataset:{pkgUsageOpen:'CH1'},hasAttribute(){return true;}})});
  assert.equal(env.opened,'CH1');assert.equal(typeof env.openOptions.onReturn,'function');env.openOptions.onReturn();assert(env.latest().options.html.includes('data-pkg-usage="PK1"'));
});
test('Invalid image uploads never enter saved APP configuration',env=>{
  env.module.openAppConfig('PK1',true);const form=env.latest().form,before=JSON.stringify(env.data);
  form.emit('change',{name:'splashFile',files:[{name:'bad.svg',type:'image/svg+xml',size:100}]});assert.equal(env.submit(),false);assert.equal(JSON.stringify(env.data),before);
  form.emit('click',{closest:()=>({dataset:{pkgRemoveAsset:'splash'}})});
  form.emit('change',{name:'iconFile',files:[{name:'huge.png',type:'image/png',size:2097153}]});assert.equal(env.submit(),false);assert.equal(JSON.stringify(env.data),before);
  form.emit('click',{closest:()=>({dataset:{pkgRemoveAsset:'icon'}})});assert.equal(env.submit(),true);assert.equal(env.find('PK1').appConfig.icon,null);
});
test('Image dimensions enforce square icons and 512 by 512 splash assets before saving',env=>{
  env.module.openAppConfig('PK1',true);const form=env.latest().form,before=JSON.stringify(env.data),file={name:'splash.png',type:'image/png',size:100};
  env.dimensions=[512,511];form.emit('change',{name:'splashFile',files:[file]});assert.equal(env.submit(),false);assert.equal(JSON.stringify(env.data),before);
  env.dimensions=[512,512];form.emit('change',{name:'splashFile',files:[file]});assert.equal(env.submit(),true);assert.deepEqual(env.find('PK1').appConfig.splash,{name:'splash.png',data:'data:image/png;base64,YQ==',width:512,height:512});
  env.module.openAppConfig('PK1',true);env.dimensions=[100,200];env.latest().form.emit('change',{name:'iconFile',files:[{...file,name:'icon.png'}]});assert.equal(env.submit(),false);assert.equal(env.find('PK1').appConfig.icon,null);
});
test('Build events refresh usage lists and leave APP and reward drafts open',env=>{
  env.module.showUsageLinks('PK1');let count=env.dialogs.length;env.documentEvents['cm-build-updated']();assert.equal(env.dialogs.length,count+1);
  env.module.openAppConfig('PK1',true);const appDraft=env.latest();env.set({appName:'Unsaved'});env.documentEvents['cm-build-updated']();assert.equal(env.latest(),appDraft);assert.equal(appDraft.form.elements.appName.value,'Unsaved');
  env.click('install-reward','PK1');env.latest().form.querySelector('[data-pkg-edit-reward]').events.click();const rewardDraft=env.latest();env.documentEvents['cm-build-updated']();assert.equal(env.latest(),rewardDraft);
});
test('Usage copy rechecks current readiness, status and mother-package association',env=>{
  env.module.showUsageLinks('PK1');const oldForm=env.latest().form;
  const copyTarget={dataset:{pkgUsageCopy:'0'},hasAttribute(){return false;}};
  const click=()=>oldForm.emit('click',{closest:()=>copyTarget});
  click();assert.equal(env.copies.length,1);
  env.deliverable=false;click();assert.equal(env.copies.length,1,'Packing or failed links cannot copy from a stale ready row');
  env.deliverable=true;env.data.channels[0].links[0].status='disabled';click();assert.equal(env.copies.length,1);
  env.data.channels[0].links[0].status='enabled';env.data.channels[0].links[0].packageId='PK2';click();assert.equal(env.copies.length,1,'Changed-package links cannot copy from the old package usage list');
});
test('Install rewards start read-only and remain isolated from APP settings and other packages',env=>{
  env.click('install-reward','PK1');assert.equal(env.latest().options.readonly,true);env.latest().form.querySelector('[data-pkg-edit-reward]').events.click();
  const form=env.latest().form;form.elements.installEnabled.checked=true;env.set({installAmount:'55.50',installCondition:'deposit',installMinimum:''});
  const before=JSON.stringify(env.data);assert.equal(env.submit(),false);env.set({installMinimum:'300'});env.fail=true;assert.equal(env.submit(),false);assert.equal(JSON.stringify(env.data),before);assert.equal(form.closed,false);
  env.fail=false;assert.equal(env.submit(),true);assert.deepEqual(env.find('PK1').installReward,{enabled:true,amount:'55.50',condition:'deposit',minimum:'300'});assert.equal(env.find('PK2').installReward,undefined);assert.equal(env.find('PK1').appConfig,undefined);assert.equal(env.find('PK1').updatedAt,'2026-11-01');
});
assert(!source.includes('\ufffd'));assert(!/\?{3,}/.test(source));
console.log('Channel management package checks passed: '+checks);
