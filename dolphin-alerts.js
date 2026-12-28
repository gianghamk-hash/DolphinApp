/* Shared order/call detection. Cache snapshots never establish the server baseline. */
(function(root){
  'use strict';
  var authPromises=new WeakMap();
  function signIn(auth,authenticate){if(!authPromises.has(auth)){var promise=authenticate(auth).catch(function(error){authPromises.delete(auth);throw error;});authPromises.set(auth,promise);}return authPromises.get(auth);}
  function createFeed(now, ordersOnly){
    var started=now===undefined?Date.now():now, ready=false, seen=new Map();
    return function(snapshot){
      if(snapshot.metadata && snapshot.metadata.fromCache)return [];
      var fresh=[];
      snapshot.forEach(function(doc){
        if(doc.metadata && doc.metadata.hasPendingWrites)return;
        var data=doc.data(), previous=seen.get(doc.id);
        var stamp=data.timestamp && typeof data.timestamp.toMillis==='function'?data.timestamp.toMillis():Number(data.timestamp)||0;
        var token=ordersOnly?stamp:data.status+':'+stamp;
        if(data.status==='pending' && previous!==token && (previous!==undefined || ready || stamp>=started))fresh.push(Object.assign({id:doc.id},data));
        if(!ordersOnly||data.status==='pending'||previous===undefined)seen.set(doc.id,token);
      });
      ready=true;
      return fresh;
    };
  }
  function createOverdueCallTracker(publish){
    const overdueMs=5*60*1000, pending=new Map(), warned=new Map();
    let timer;
    function check(){
      clearTimeout(timer);
      const now=Date.now(), overdue=new Map();
      let next=Infinity, ring=false;
      for(const [area,calls] of pending){
        const warnings=warned.get(area);
        for(const [id,call] of calls){
          const remaining=call.timestamp+overdueMs-now;
          if(remaining>0){next=Math.min(next,remaining);continue;}
          if(!overdue.has(area))overdue.set(area,[]);
          overdue.get(area).push(call);
          if(!warnings.has(id)){warnings.add(id);ring=true;}
        }
      }
      publish(overdue,ring);
      if(Number.isFinite(next))timer=setTimeout(check,Math.min(next,2147483647));
    }
    function clear(area){
      pending.delete(area);
      check();
    }
    function update(area,snapshot){
      if(snapshot.metadata?.fromCache){clear(area);return;}
      if(snapshot.metadata?.hasPendingWrites)return;
      const calls=new Map();
      snapshot.forEach(doc=>{
        const data=doc.data();
        const timestamp=data.timestamp?.toMillis?.()??Number(data.timestamp);
        if(!doc.metadata?.hasPendingWrites&&data.status==='pending'&&Number.isFinite(timestamp)&&timestamp>0)
          calls.set(doc.id,{timestamp,table:String(data.table||'')});
      });
      const previous=warned.get(area)||new Set();
      warned.set(area,new Set([...previous].filter(id=>calls.has(id))));
      pending.set(area,calls);
      check();
    }
    function stop(){
      pending.clear();
      check();
    }
    return {update,clear,check,stop};
  }
  var base=root.document?new URL('./',document.currentScript.src).href:'';
  var ctx=null, banner=null, timer=null,lastConnectionError=0;
  function unlock(){
    try{
      if(root.parent!==root && root.parent.DolphinAlerts)root.parent.DolphinAlerts.unlock();
      if(!ctx)ctx=new(root.AudioContext||root.webkitAudioContext)();
      if(ctx.state==='suspended')return ctx.resume().catch(function(){});
    }catch(e){}
    return Promise.resolve();
  }
  function parentHandlesOrders(){try{return root.parent!==root && !!root.parent.dolphinOrderNotificationsReady;}catch(e){return false;}}
  function announce(message, isNewOrder){
    if(!root.document)return;
    if(!banner){banner=document.createElement('div');banner.setAttribute('role','alert');banner.style.cssText='position:fixed;top:76px;left:50%;transform:translateX(-50%);z-index:2147483647;background:#073d3a;color:#fff;padding:18px 24px;border:2px solid #fbd77a;border-radius:14px;max-width:90vw;box-shadow:0 8px 30px #0008;cursor:pointer';banner.onclick=function(){banner.hidden=true;};document.body.appendChild(banner);}
    banner.textContent='🔔 '+message;banner.hidden=false;clearTimeout(timer);timer=setTimeout(function(){banner.hidden=true;},12000);
    if(isNewOrder&&!parentHandlesOrders())playNewOrder();
  }
  function ringBell(){
    try {
      if(!ctx||ctx.state!=='running')return;
      const now = ctx.currentTime;
      const master = ctx.createGain(); master.gain.value = 0.8; master.connect(ctx.destination);
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 4; comp.connect(master);
      const delay = ctx.createDelay(); delay.delayTime.value = 0.02;
      const dg = ctx.createGain(); dg.gain.value = 0.3; delay.connect(dg); dg.connect(master);
      function strike(freq, time, g, dec){
        [{r:1,g:1,d:1},{r:2,g:0.6,d:0.85},{r:2.76,g:0.4,d:0.7},{r:4.07,g:0.25,d:0.55},{r:5.43,g:0.15,d:0.4}].forEach(p => {
          const o = ctx.createOscillator(), gg = ctx.createGain();
          o.type = 'sine'; o.frequency.value = freq * p.r;
          o.detune.value = (Math.random() - 0.5) * 4;
          const peak = g * p.g, d = dec * p.d;
          gg.gain.setValueAtTime(0.0001, time);
          gg.gain.exponentialRampToValueAtTime(peak, time + 0.005);
          gg.gain.exponentialRampToValueAtTime(0.0001, time + d);
          o.connect(gg); gg.connect(comp); gg.connect(delay);
          o.start(time); o.stop(time + d + 0.05);
        });
      }
      const base = 1046.5;
      strike(base, now + 0.0, 0.5, 1.2);
      strike(base, now + 0.35, 0.5, 1.2);
      strike(base, now + 0.70, 0.5, 2.5);
      strike(base * 0.75, now + 0.70, 0.35, 2.5);
      strike(base * 0.5, now + 0.72, 0.25, 2.5);
      if (navigator.vibrate){ try { navigator.vibrate([200,100,200,100,400]); } catch(e){} }
    } catch(e){ console.warn('[Notif]', e); }
  }
  function playNewOrder(){
    try {
      var ready = unlock();
      if(ctx && ctx.state==='running'){ ringBell(); return; }
      if(ready && typeof ready.then==='function'){
        ready.then(function(){ if(ctx && ctx.state==='running') ringBell(); });
      }
    } catch(e){ console.warn('[Notif]', e); }
  }

  function connectionError(error){
    console.error('[Realtime notification]',error);
    if(Date.now()-lastConnectionError<60000)return;
    lastConnectionError=Date.now();announce('Mất kết nối dữ liệu. Đơn và yêu cầu phục vụ có thể chưa cập nhật. Vui lòng tải lại sau khi kiểm tra mạng.');
  }
  function wrapSnapshot(listen){
    return function(){var args=Array.prototype.slice.call(arguments),callbacks=args.filter(function(a){return typeof a==='function';});
      if(callbacks.length===1)args.push(connectionError);
      return listen.apply(null,args);
    };
  }
  async function systemNotify(title,body,tag){
    // Only suppress *duplicate order/call* system alerts. Manager reminders,
    // alarms and any other local notifications must continue working unchanged.
    var isOrderOrCall=/^(bun|lounge|res)_(orders|calls)-/.test(String(tag||''));
    if(isOrderOrCall && root.DolphinPush && root.DolphinPush.active)return false;
    if(!('Notification' in root)||Notification.permission!=='granted')return false;
    var options={body:body,tag:tag,silent:!/^(bun|lounge|res)_(orders|calls)-/.test(String(tag||'')),icon:base+'pwa-icons/icon-192.png.png',badge:base+'pwa-icons/icon-96.png.png'};
    try{
      var reg=navigator.serviceWorker && await navigator.serviceWorker.getRegistration(base);
      if(reg && reg.active){await reg.showNotification(title,options);return true;}
      var n=new Notification(title,options);n.onclick=function(){root.focus();n.close();};return true;
    }catch(e){console.warn('[System notification]',e);return false;}
  }
  root.DolphinAlerts={signIn:signIn,parentHandlesOrders:parentHandlesOrders,connectionError:connectionError,wrapSnapshot:wrapSnapshot,systemNotify:systemNotify,createFeed:createFeed,createOverdueCallTracker:createOverdueCallTracker,unlock:unlock,announce:announce,playNewOrder:playNewOrder};
  if(root.document)['pointerdown','touchend','keydown'].forEach(function(event){document.addEventListener(event,unlock,{passive:true,capture:true});});
  if(typeof module!=='undefined')module.exports=root.DolphinAlerts;
})(typeof window==='undefined'?globalThis:window);
