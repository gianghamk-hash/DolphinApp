'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../staff-prestige-client.js'),'utf8').replace(/\bimport\(/g,'loadModule(');
function harness({linked=true,boardFails=false,mineFails=false,connectHangs=false,screen='landing'}={}){
 const events=[],calls=[],payloads=[],timers=new Map(),listeners={},cache=new Map();
 let now=Date.parse('2026-12-04T11:59:50+07:00');
 let published='2026-12-03';
 const window={DolphinStaffId:{ready:()=>connectHangs?new Promise(()=>{}):Promise.resolve(),get:()=>linked?{employeeId:'DOL-0001'}:null},
  dispatchEvent:e=>events.push(e),addEventListener:(type,handler)=>{listeners[type]=handler;}};
 const document={readyState:'loading',hidden:false,getElementById:id=>['prestige-style',screen].includes(id)?{}:null,
  addEventListener:(type,handler)=>{listeners[type]=handler;}};
 const modules={getApp:()=>({}),getAuth:()=>({currentUser:{uid:'test'},authStateReady:async()=>{}}),getFunctions:()=>({}),httpsCallable:(_,name)=>async data=>{
  calls.push(name);payloads.push(data);
  if(name==='staffGetPrestige'&&boardFails||name==='staffGetMyProgress'&&mineFails)throw Error('unavailable');
  return {data:name==='staffGetPrestige'?(data?.waitForDay>published?{pending:true}:{publicationDay:published,leaderboard:[]}):{
   employeeId:'DOL-0001',xp:25,personalTheme:'dark'}};
 }};
 class Clock extends Date{static now(){return now;}}
 vm.runInNewContext(source,{window,document,console:{warn(){}},Date:Clock,
  CustomEvent:class{constructor(type,opts){this.type=type;this.detail=opts.detail;}},
  loadModule:async()=>modules,setTimeout:(fn,ms)=>{timers.set(fn,ms);return fn;},clearTimeout:fn=>timers.delete(fn),
  localStorage:{getItem:key=>cache.get(key)||null,setItem:(key,data)=>cache.set(key,data)}});
 return {api:window.DolphinPrestige,calls,payloads,events,timers,listeners,
  update:(time,day)=>{now=Date.parse(time);published=day;}};
}
test('public board failure does not block a manually requested XP read',async()=>{
 const h=harness({boardFails:true});
 await Promise.all([h.api.loadBoard(),h.api.refresh()]);
 assert.equal(h.api.getMine().xp,25);
 assert.equal(h.api.getStatus().board.state,'error');
 assert.equal(h.api.getStatus().mine.state,'ready');
 assert.equal(h.timers.size,0);
});
test('personal XP failure does not discard public rankings',async()=>{
 const h=harness({mineFails:true});
 await Promise.all([h.api.refresh(),h.api.loadBoard()]);
 assert.ok(h.api.getBoard());
 assert.equal(h.api.getStatus().mine.state,'error');
 assert.equal(h.api.getStatus().board.state,'ready');
});
test('unlinked profile makes no personal XP request',async()=>{
 const h=harness({linked:false});await h.api.refresh();
 assert.equal(h.api.getStatus().mine.state,'unlinked');
 assert.deepEqual(h.calls,[]);
 assert.equal(h.api.getMine(),null);
});
test('a stalled connection leaves loading state and allows a manual retry',async()=>{
 const h=harness({connectHangs:true});
 for(let i=0;i<2;i++){
  const pending=h.api.refresh();assert.equal(h.api.getStatus().mine.state,'loading');
  for(const fn of h.timers.keys())fn();
  await pending;assert.equal(h.api.getStatus().mine.state,'error');
 }
});
test('landing opens and resumes without reading personal XP or refetching a daily board',async()=>{
 const h=harness();
 h.listeners.DOMContentLoaded();
 await h.api.loadBoard();
 h.listeners.pageshow();h.listeners.visibilitychange();h.listeners['dolphin-staff-id-changed']();
 await h.api.loadBoard();
 assert.deepEqual(h.calls,['staffGetPrestige']);
 assert.equal(h.api.getMine(),null);
 await h.api.refresh();
 assert.deepEqual(h.calls,['staffGetPrestige','staffGetMyProgress']);
});
test('concurrent consumers reuse the board and the new publication is loaded after Vietnam noon',async()=>{
 const h=harness();
 await Promise.all([h.api.loadBoard(),h.api.loadBoard(),h.api.loadBoard()]);
 assert.equal(h.api.getBoard().publicationDay,'2026-12-03');
 h.update('2026-12-04T12:01:00+07:00','2026-12-04');
 await h.api.loadBoard();await h.api.loadBoard();
 assert.deepEqual(h.calls,['staffGetPrestige','staffGetPrestige']);
 assert.equal(h.api.getBoard().publicationDay,'2026-12-04');
});
test('opening an order screen reads neither the public board nor personal XP',()=>{
 const h=harness({screen:'order'});
 h.listeners.DOMContentLoaded();
 assert.deepEqual(h.calls,[]);
 assert.equal(h.listeners.visibilitychange,undefined);
});

test('landing keeps yesterday’s board during noon settlement and retries the publication check',async()=>{
 const h=harness();
 h.listeners.DOMContentLoaded();
 await h.api.loadBoard();
 h.update('2026-12-04T12:00:02+07:00','2026-12-03');
 h.listeners.visibilitychange();
 await h.api.loadBoard();
 assert.equal(h.api.getBoard().publicationDay,'2026-12-03');
 assert.equal(h.payloads[1].waitForDay,'2026-12-04');
 h.update('2026-12-04T12:01:05+07:00','2026-12-04');
 h.listeners.visibilitychange();
 await h.api.loadBoard();
 assert.equal(h.api.getBoard().publicationDay,'2026-12-04');
 assert.deepEqual(h.calls,['staffGetPrestige','staffGetPrestige','staffGetPrestige']);
});
