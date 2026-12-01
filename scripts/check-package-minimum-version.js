'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const corePath = path.join(root, 'custom/js/\u65b0\u6e20\u9053\u7ba1\u7406.js');
const coreSource = fs.readFileSync(corePath, 'utf8');
const hook = "  if (document.readyState === 'loading')";
const injection = `window.__test = {seed:makeSeed, normalize:normalizeState, load:loadState, save:saveState, request:requestLinkBuild, schedule:scheduleBuilds, set:function(v){state=v;}, snapshot:function(){return clone(state);}};\n`;
const saved = new Map(), timers = new Map();
let serial = 0, now = 1900000000000, failWrite = false;
const context = {
  window: {setTimeout(fn, delay) {const id = ++serial; timers.set(id, {fn, due:now + delay}); return id;}, clearTimeout(id) {timers.delete(id);}},
  localStorage: {getItem(key) {return saved.get(key) || null;}, setItem(key, value) {if (failWrite) throw Error('denied'); saved.set(key, value);}},
  document: {readyState:'loading', body:{dataset:{cmPage:'reports'}}, addEventListener(){}, getElementById(){return null;}, dispatchEvent(){}},
  Date: class extends Date {static now(){return now;}}, URLSearchParams, Event:class {constructor(type){this.type=type;}}, console
};
vm.createContext(context);
vm.runInContext(coreSource.replace(hook, injection + hook), context);
const api = context.window.__test, policy = context.window.CMPackagePolicy;
const key = 'business.channel-management.v1', policyKey = policy.key;
const copy = value => JSON.parse(JSON.stringify(value));
function actual(state) {return state.channelPackages.find(r => r.linkId === 'LK-CH1003-MAIN');}
function googleWarnings(state) {return policy.affected(state).filter(row => row.link.id === 'LK-CH1003-MAIN').length;}
function pkg(state) {return state.packages.find(p => p.id === 'PK1001');}
function reset() {saved.clear(); timers.clear(); failWrite=false; const state=api.load(); api.set(state); return state;}
function store(state) {saved.set(key, JSON.stringify(state)); api.set(api.load());}
function catalog(state) {saved.set(policyKey, JSON.stringify({schemaVersion:1,packages:state.packages}));}
function finish() {now += 1600; const job=[...timers.values()].find(t=>t.due<=now); assert.ok(job,'A requested job must be scheduled'); timers.clear(); job.fn();}

assert.equal(policy.compareVersions('2.10.0','2.9.9'),1);
assert.equal(policy.compareVersions('2.3.0','2.3.0'),0);
assert.equal(policy.compareVersions('2.4','2.4.0'),null);
let state = reset();
assert.equal(actual(state).version,'2.3.0');
assert.deepEqual(copy(policy.affected(state).map(row => [row.channel.id,row.link.linkName,row.actualVersion,row.package.minCompatibleVersion])), [
  ['CH1002','feed-video-01','2.3.9','2.4.0'], ['CH1003','search-brand-03','2.3.0','2.4.0']
], 'Two separate channels have an outdated demonstration package');
assert.equal(pkg(state).minCompatibleVersion,'2.4.0');
for (const legacy of ['v2.3.0', '2.4.0-rc.1', '2.3.0+old.2']) {const next=copy(state);actual(next).version=legacy;assert.equal(googleWarnings(next),1,'Legacy successful version format stays checked');}
for (const minimum of ['', '2.2.0', '2.3.0']) {const next=copy(state);pkg(next).minCompatibleVersion=minimum;assert.equal(googleWarnings(next),0);}
const neverBuilt=copy(state);actual(neverBuilt).status='pending';delete actual(neverBuilt).previousVersion;
assert.equal(googleWarnings(neverBuilt),0);
const pwa=copy(state);pkg(pwa).platform='PWA';assert.equal(googleWarnings(pwa),0);

// Older browser saves gain the second demo without replacing an existing result.
for (const status of ['pending', 'ready']) {
  const legacy=copy(state);delete legacy.repackDemosSeeded;
  const tiktok=legacy.channelPackages.find(r=>r.linkId==='LK-CH1002-MAIN');
  tiktok.status=status;tiktok.version='2.4.1';
  store(legacy);
  const seeded=api.snapshot(), demos=policy.affected(seeded);
  assert.equal(demos.length,2);assert.ok(demos.some(row=>row.channel.id==='CH1002'&&row.actualVersion==='2.3.9'));
  assert.equal(actual(seeded).id,actual(legacy).id);
  assert.deepEqual(copy(seeded.spend),legacy.spend);
  if(status==='ready') assert.deepEqual(copy(seeded.channelPackages.find(r=>r.id===tiktok.id)),tiktok);
  api.save(seeded);
  assert.deepEqual(copy(api.load()),copy(seeded),'Saving or refreshing never duplicates the added demo');
}

// New published versions and unrelated saves must retain the actual successful build.
state = reset();store(state);
let update=copy(state);pkg(update).currentVersion='2.5.0';pkg(update).versions.unshift({version:'2.5.0',status:'published'});catalog(update);
let loaded=api.load();assert.equal(actual(loaded).version,'2.3.0');assert.equal(actual(loaded).id,actual(state).id);
api.set(loaded);const unrelated=copy(loaded);unrelated.global.domain='example.com';api.save(unrelated);
assert.equal(actual(api.snapshot()).version,'2.3.0');assert.equal(googleWarnings(api.snapshot()),1);

// B-owned APP settings and rewards survive full A catalog updates.
state=reset();pkg(state).appConfig={appName:'Business name'};pkg(state).installReward={enabled:true,amount:'10'};store(state);
update=copy(state);delete pkg(update).appConfig;delete pkg(update).installReward;pkg(update).name='Platform renamed';catalog(update);
loaded=api.load();assert.equal(pkg(loaded).name,'Platform renamed');assert.equal(pkg(loaded).appConfig.appName,'Business name');assert.equal(pkg(loaded).installReward.amount,'10');

// Rebuilding uses the newest published current version, keeps the old successful
// version visible through packing/failed states, and clears only after persistence.
state=reset();store(state);api.request('CH1003','LK-CH1003-MAIN');
loaded=api.snapshot();assert.equal(actual(loaded).status,'packing');assert.equal(actual(loaded).version,'2.4.0');assert.equal(actual(loaded).previousVersion,'2.3.0');assert.equal(googleWarnings(loaded),1);
assert.equal(googleWarnings(api.load()),1,'Refreshing during build does not clear warning');
finish();loaded=api.snapshot();assert.equal(actual(loaded).status,'ready');assert.equal(actual(loaded).version,'2.4.0');assert.equal(googleWarnings(loaded),0);assert.equal(googleWarnings(api.load()),0);
assert.equal(policy.affected(api.load()).length,1,'Updating the Google demo leaves the TikTok demo in place');

state=reset();store(state);api.request('CH1003','LK-CH1003-MAIN');
update=api.snapshot();pkg(update).status='draft';catalog(update);finish();
assert.equal(actual(api.snapshot()).status,'failed');assert.equal(googleWarnings(api.snapshot()),1);
update=copy(state);catalog(update);api.request('CH1003','LK-CH1003-MAIN');finish();assert.equal(googleWarnings(api.snapshot()),0);

// A raises the threshold again while a job is running: completing the older
// request is successful, but it must not remove the remaining incompatibility.
state=reset();store(state);api.request('CH1003','LK-CH1003-MAIN');
update=copy(state);pkg(update).currentVersion='2.5.0';pkg(update).minCompatibleVersion='2.5.0';pkg(update).versions.unshift({version:'2.5.0',status:'published'});catalog(update);finish();
loaded=api.snapshot();assert.equal(actual(loaded).version,'2.4.0');assert.equal(actual(loaded).status,'failed');assert.equal(googleWarnings(loaded),1);
api.request('CH1003','LK-CH1003-MAIN');assert.equal(actual(api.snapshot()).version,'2.5.0');finish();assert.equal(googleWarnings(api.snapshot()),0);

state=reset();store(state);failWrite=true;assert.throws(()=>api.request('CH1003','LK-CH1003-MAIN'));failWrite=false;assert.equal(actual(api.snapshot()).status,'ready');assert.equal(actual(api.load()).version,'2.3.0');assert.equal(googleWarnings(api.load()),1);

// Existing records are not overwritten by the fresh-demo old-version fixture.
state=reset();actual(state).version='2.4.0';actual(state).previousVersion='2.4.0';store(state);assert.equal(actual(api.load()).version,'2.4.0');assert.equal(googleWarnings(api.load()),0);
state=reset();saved.set(policyKey,'invalid-json');assert.equal(policy.affected(api.load()).length,2);

// The actual link row uses persisted build identity and prevents incompatible
// packages from yielding a ready download/promotion entry.
let linksSource=fs.readFileSync(path.join(root,'custom/js/channel-management-links.js'),'utf8');
linksSource=linksSource.replace('  window.CMLinks = {','  window.__linkSummary = buildSummary;\n  window.CMLinks = {');
context.window.CM={getState:api.snapshot,buildCompatibility:(p,r)=>policy.requiresRebuild(r,p)?{version:r.previousVersion||r.version,minimum:p.minCompatibleVersion}:null,packageBuildRequired:p=>p&&p.platform==='Android'&&p.type!=='pwa'};
vm.runInContext(linksSource,context);
state=reset();let channel=state.channels.find(c=>c.id==='CH1003'),link=channel.links[0];
let summary=context.window.__linkSummary(channel,link,pkg(state),state);assert.equal(summary.ready,false);assert.equal(summary.color,'red');assert.equal(summary.text,'');assert.ok(summary.request);assert.equal(summary.warning.version,'2.3.0');assert.equal(summary.warning.minimum,'2.4.0');
actual(state).previousVersion=actual(state).version;actual(state).status='packing';summary=context.window.__linkSummary(channel,link,pkg(state),state);assert.equal(summary.ready,false);assert.equal(summary.color,'red');assert.equal(summary.request,'');
// Exercise the strong notice in a small DOM harness, without a browser.
const alertSource=fs.readFileSync(path.join(root,'custom/js/channel-package-policy-alert.js'),'utf8');
function alertHarness(options={}) {
  const nodes=[],events={},windowEvents={},app={inert:false,firstChild:null,insertBefore(node){nodes.push(node);}},base={inert:false};
  const body={style:{},getAttribute(){return options.channel?'channels':null;},appendChild(node){nodes.push(node);}};
  const origin={focus(){doc.activeElement=this;}};
  const doc={readyState:'complete',body,activeElement:origin,contains(){return true;},getElementById(id){return id==='cm-app'&&options.channel?app:id==='base'?base:id==='cm-modal'?{hidden:!options.formOpen}:null;},addEventListener(type,fn){events[type]=fn;},createElement(){
    const node={listeners:{},controls:{},setAttribute(){},remove(){const i=nodes.indexOf(node);if(i>=0)nodes.splice(i,1);},addEventListener(type,fn){node.listeners[type]=fn;},contains(target){return Object.values(node.controls).includes(target);},querySelector(selector){return node.controls[selector]||=( {listeners:{},addEventListener(type,fn){this.listeners[type]=fn;},focus(){doc.activeElement=this;}} );},querySelectorAll(){return Object.values(node.controls);}};
    return node;
  }};
  let affected=options.rows===undefined?[{channel:{id:'CH1002',name:'Channel'},link:{id:'L1',linkName:'Link'},package:{name:'Package',id:'PK1003',minCompatibleVersion:'2.4.1'},actualVersion:'2.4.0',record:{id:'CP1'}}]:options.rows;
  let openCount=0;
  const win={CMPackagePolicy:{key:policyKey,read(){return {};},affected(){return affected;}},location:{search:options.search||'',href:''},addEventListener(type,fn){windowEvents[type]=fn;},setTimeout(fn){fn();}};
  if(options.channel){win.CM={refreshPackagePolicy(){return !options.formOpen;},go(){}};win.CMLinks={open(){openCount++;}};}
  vm.runInNewContext(alertSource,{window:win,document:doc,URLSearchParams});
  return {nodes,events,windowEvents,win,app,base,doc,origin,setRows(rows){affected=rows;},rows(){return affected;},opened(){return openCount;}};
}
const isOverlay=node=>node.className==='cm-policy-layer';
let notice=alertHarness();let overlay=notice.nodes.find(isOverlay);assert.ok(overlay);assert.equal(notice.base.inert,true);assert.match(overlay.innerHTML,/渠道包版本过低<\/h2>/);assert.match(overlay.innerHTML,/共影响 1 条推广链接/);
overlay.listeners.click({target:{closest(){return null;}}});assert.ok(notice.nodes.includes(overlay),'Outside click must not dismiss notice');
let prevented=false,stopped=false;overlay.listeners.keydown({key:'Escape',preventDefault(){prevented=true;},stopPropagation(){stopped=true;}});assert.equal(prevented,true);assert.equal(stopped,true);assert.ok(!notice.nodes.includes(overlay));
assert.equal(notice.base.inert,false);assert.notEqual(notice.doc.body.style.overflow,'hidden');assert.equal(notice.doc.activeElement,notice.origin);
notice.windowEvents.focus();assert.ok(!notice.nodes.some(isOverlay),'Focus does not immediately reopen a dismissed alert');
notice=alertHarness();overlay=notice.nodes.find(isOverlay);
overlay.listeners.click({target:{closest(selector){return selector==='[data-policy-row]'?{getAttribute(){return '0';}}:null;}}});assert.match(notice.win.location.href,/entry=repack/);assert.equal(notice.base.inert,false);
notice=alertHarness({channel:true});overlay=notice.nodes.find(isOverlay);const banner=notice.nodes.find(n=>n.className==='cm-policy-banner');
assert.match(overlay.innerHTML,/aria-label="关闭提醒"/);assert.match(overlay.innerHTML,/data-policy-close>稍后处理/);
const dismiss={target:{closest(selector){return selector==='[data-policy-close]'?{}:null;}}};
overlay.listeners.click(dismiss);assert.ok(!notice.nodes.some(isOverlay));assert.ok(notice.nodes.includes(banner));
notice.windowEvents.focus();assert.ok(!notice.nodes.some(isOverlay));
const bannerButton=banner.querySelector('button');bannerButton.focus();bannerButton.listeners.click();overlay=notice.nodes.find(isOverlay);assert.ok(overlay);
notice.events['cm-build-updated']();overlay.listeners.click(dismiss);assert.equal(notice.doc.activeElement,bannerButton,'The banner button stays focused after closing its dialog');
const existing=notice.rows()[0];notice.setRows([existing,{...existing,link:{id:'L2',linkName:'Second link'}}]);notice.events['cm-build-updated']();assert.ok(notice.nodes.some(isOverlay),'A new warning can open the alert again');
notice.nodes.find(isOverlay).listeners.click(dismiss);notice.setRows([existing]);notice.events['cm-build-updated']();assert.ok(!notice.nodes.some(isOverlay),'Resolving a warning does not reopen the alert for remaining acknowledged warnings');
notice=alertHarness({rows:[]});assert.equal(notice.nodes.length,0,'No incompatible successful package means no popup');
notice=alertHarness({channel:true,search:'?entry=repack&channel=CH1002'});assert.ok(notice.nodes.some(n=>n.className==='cm-policy-banner'));assert.ok(!notice.nodes.some(n=>n.className==='cm-policy-layer'));assert.equal(notice.opened(),1,'Dashboard CTA goes directly to channel link list without a repeated strong popup');
notice.setRows([{channel:{id:'CH1002',name:'Channel'},link:{id:'L1',linkName:'Link'},package:{name:'Package',id:'PK1003',minCompatibleVersion:'2.4.1'},actualVersion:'2.4.0',record:{id:'REPLACED-CP'}}]);notice.events['cm-build-updated']();assert.ok(!notice.nodes.some(n=>n.className==='cm-policy-layer'),'Replacement artifact ID must not repeat the same incompatibility alert');
notice=alertHarness({channel:true,formOpen:true});assert.ok(!notice.nodes.some(n=>n.className==='cm-policy-layer'),'Open form draft must not be replaced');notice.windowEvents.storage({key:policyKey});assert.ok(notice.nodes.some(n=>n.className==='cm-policy-banner'));assert.ok(!notice.nodes.some(n=>n.className==='cm-policy-layer'));
console.log('PASS package minimum-version: rebuild boundaries, dismissible notice, persistent banner, dashboard handoff, and open-draft safety.');
