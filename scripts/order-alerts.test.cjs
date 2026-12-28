'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {createFeed}=require('../dolphin-alerts');
function snapshot(rows,{cache=false,local=false}={}){return {metadata:{fromCache:cache},forEach(fn){rows.forEach(([id,status,timestamp])=>fn({id,metadata:{hasPendingWrites:local},data:()=>({status,timestamp})}));}};}
test('cache baseline and historical data do not trigger false alerts; first server new request does',()=>{
 const feed=createFeed(100);assert.equal(feed(snapshot([['old','pending',5]],{cache:true})).length,0);
 assert.deepEqual(feed(snapshot([['old','pending',5],['new','pending',101]])).map(d=>d.id),['new']);
 assert.equal(feed(snapshot([['old','pending',5],['new','pending',101]])).length,0);
});
test('additional Lounge order on same ID triggers once; status and metadata updates do not replay',()=>{
 const feed=createFeed(100,true);feed(snapshot([['o','pending',5]]));
 assert.equal(feed(snapshot([['o','pending',110]])).length,1);
 assert.equal(feed(snapshot([['o','pending',110]])).length,0);
 assert.equal(feed(snapshot([['o','preparing',110]])).length,0);
 assert.equal(feed(snapshot([['o','pending',110]])).length,0,'status-only requeue stays silent');
 assert.equal(feed(snapshot([['o','pending',120]])).length,1);
});
test('server acknowledgment of local request triggers; reconnect does not repeat',()=>{
 const feed=createFeed(100);feed(snapshot([]));assert.equal(feed(snapshot([['call','pending',110]],{local:true})).length,0);
 assert.equal(feed(snapshot([['call','pending',110]])).length,1);
 feed(snapshot([],{cache:true}));assert.equal(feed(snapshot([['call','pending',110]])).length,0);
 feed(snapshot([]));assert.equal(feed(snapshot([['call','pending',110]])).length,0);
 assert.equal(feed(snapshot([['call2','pending',1]])).length,1,'new event after baseline survives guest clock skew');
});
test('shared shell authentication is coalesced and can retry a failure',async()=>{
 const {signIn}=require('../dolphin-alerts');const auth={};let attempts=0;
 const authenticate=async()=>{attempts++;if(attempts===1)throw Error('offline');return 'ready'};
 const first=signIn(auth,authenticate);assert.equal(signIn(auth,authenticate),first);await assert.rejects(first,/offline/);
 assert.equal(await signIn(auth,authenticate),'ready');assert.equal(attempts,2);
});

test('FCM only de-duplicates order/call alerts; Manager reminder alarms still notify',async()=>{
  const fs=require('node:fs'),vm=require('node:vm');
  const source=fs.readFileSync(require('node:path').join(__dirname,'../dolphin-alerts.js'),'utf8');
  const emitted=[];
  class FakeNotification {
    static permission='granted';
    constructor(title,options){this.title=title;this.options=options;emitted.push([title,options.silent]);}
    close(){}
  }
  const window={DolphinPush:{active:true},Notification:FakeNotification};
  const context={window,Notification:FakeNotification,navigator:{},console,URL,Date,Map,WeakMap};
  vm.runInNewContext(source,context);
  const alerts=window.DolphinAlerts;
  assert.equal(await alerts.systemNotify('Đơn mới','BGL 201','bun_orders-order1'),false);
  assert.equal(await alerts.systemNotify('Khách gọi','BGL 201','bun_calls-call1'),false);
  assert.equal(await alerts.systemNotify('Báo thức Manager','Họp giao ca','alarm-reminder1'),true);
  window.DolphinPush.active=false;
  assert.equal(await alerts.systemNotify('Khách gọi','BGL 201','bun_calls-call1'),true);
  assert.equal(await alerts.systemNotify('Đơn mới','BGL 201','bun_orders-order1'),true);
  assert.deepEqual(emitted,[['Báo thức Manager',true],['Khách gọi',false],['Đơn mới',false]]);
});

test('support requests ring once after five minutes and clear when handled',()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 let now=1000,timer,view,bells=0;
 const window={};
 const context={window,Date:{now:()=>now},setTimeout(fn,delay){timer={fn,at:now+delay};return timer;},clearTimeout(){timer=null;}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../dolphin-alerts'),'utf8'),context);
 const overdue=window.DolphinAlerts.createOverdueCallTracker((calls,ring)=>{view=calls;if(ring)bells++;});
 const call=snapshot([['one','pending',now]]);
 overdue.update('lounge',snapshot([['cached','pending',now]],{cache:true}));
 assert.equal(timer,null);
 overdue.update('lounge',call);
 overdue.update('bungalow',snapshot([['one','pending',now+1000]]));
 assert.equal(view.size,0);
 assert.equal(timer.at,301000);
 now=300999;
 overdue.check();
 assert.equal(bells,0);
 now=timer.at;
 timer.fn();
 assert.equal(bells,1);
 assert.equal(view.get('lounge').length,1);
 overdue.update('lounge',call);
 assert.equal(bells,1);
 overdue.update('bungalow',snapshot([]));
 overdue.update('lounge',snapshot([['one','resolved',1000]]));
 assert.equal(view.size,0);
 assert.equal(timer,null);
 assert.equal(bells,1);
 overdue.update('bungalow',snapshot([['one','pending',{toMillis:()=>1000}]]));
 assert.equal(view.get('bungalow').length,1);
 assert.equal(bells,2);
 overdue.stop();
 assert.equal(view.size,0);
 overdue.update('bungalow',snapshot([['one','pending',1000]]));
 assert.equal(bells,2,'Returning from pagehide must not replay an existing request');
});
