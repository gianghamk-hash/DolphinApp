/* Optional browser integration: local HTTP + Firestore emulator only.
   NODE_PATH, TFT_ASSET_CACHE and TFT_CHROMIUM_PATH follow the TFT browser harness. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const base='http://127.0.0.1:8765',host=process.env.FIRESTORE_EMULATOR_HOST;
assert.equal(host,'127.0.0.1:8088','Use the local test emulator only');
const cache=process.env.TFT_ASSET_CACHE,root=path.resolve(__dirname,'..');
async function write(col,id,data){
 if(col.endsWith('_orders'))data.items=[];
 const fields=Object.fromEntries(Object.entries(data).map(([k,v])=>[k,Array.isArray(v)?{arrayValue:{values:[]}}:typeof v==='number'?{integerValue:String(v)}:{stringValue:v}]));
 const r=await fetch('http://'+host+'/v1/projects/demo-dolphin-tft/databases/(default)/documents/'+col+'/'+id,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({fields})});assert.ok(r.ok,await r.text());
}
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.TFT_CHROMIUM_PATH,args:['--no-sandbox']});
 try{
 const context=await browser.newContext({serviceWorkers:'block'}),errors=[];
 await context.route('**/*',async route=>{
  const url=new URL(route.request().url()),name=url.pathname.split('/').pop();
  if(url.hostname==='127.0.0.1'){

   if(url.pathname.startsWith('/__sdk/'))return route.fulfill({path:path.join(cache,name),contentType:'application/javascript'});
   return route.continue();
  }
  if(url.hostname==='www.gstatic.com' && url.pathname.includes('/10.12.2/')){
   let body;
   if(name==='firebase-app.js')body=`export * from '${base}/__sdk/firebase-app.js';import {initializeApp as real} from '${base}/__sdk/firebase-app.js';export function initializeApp(c,...args){return real({...c,projectId:'demo-dolphin-tft'},...args);}`;
   else if(name==='firebase-auth.js')body=`export function getAuth(){return {currentUser:{uid:'emulator-staff'}}}export async function signInAnonymously(){return {user:{uid:'emulator-staff'}}}`;
   else if(name==='firebase-functions.js')body=`export const getFunctions=()=>({});export const httpsCallable=(_functions,name)=>async params=>({data:name==='staffGetPublicRevenueDeductions'?{weekStart:params.weekStart,deductions:{}}:name==='staffGetPrestige'?{rankingRoster:[{employeeId:'DOL-0909',name:'Ranking Fixture'}]}:{}});`;
   else if(name==='firebase-firestore.js')body=`export * from '${base}/__sdk/firebase-firestore.js';import {initializeFirestore as real,connectFirestoreEmulator} from '${base}/__sdk/firebase-firestore.js';const seen=new WeakSet();export function getFirestore(app){let db=real(app,{experimentalForceLongPolling:true,useFetchStreams:false});if(!seen.has(db)){connectFirestoreEmulator(db,'127.0.0.1',8088);seen.add(db)}return db}`;
   if(body)return route.fulfill({body,contentType:'application/javascript',headers:{'Access-Control-Allow-Origin':'*'}});
  }
  if(name==='tailwind.js'||url.hostname==='cdn.tailwindcss.com')return route.fulfill({path:path.join(cache,'tailwind.js'),contentType:'application/javascript'});
  // No production Firebase or remote writes are allowed in this test.
  if(url.hostname==='www.gstatic.com' && fs.existsSync(path.join(cache,name)))return route.fulfill({path:path.join(cache,name),contentType:'application/javascript'});
  return route.abort();
 });
 const home=await context.newPage();home.on('console',m=>{if(m.type()==='error'||m.text().startsWith('SNAP'))console.log('HOME',m.text())});home.on('response',async r=>{if(r.status()>=400&&r.url().includes('8088'))console.log('EMULATOR HTTP',r.status(),r.url(),(await r.text()).slice(0,350))});home.on('pageerror',e=>errors.push('home: '+e.message));
 await home.goto(base+'/index.html');await home.waitForFunction(()=>window.dolphinOrderNotificationsReady,null,{timeout:15000}).catch(e=>{console.log(errors);throw e});
 await home.waitForTimeout(1500);await home.mouse.click(15,15);
 await home.evaluate(()=>{
  window.testOrderBells=0;
  window.DolphinAlerts.playNewOrder=()=>window.testOrderBells++;
 });
 let expectedBells=0;
 let trackedOrder;
 for(const col of ['bun_orders','lounge_orders','res_orders','bun_calls','lounge_calls','res_calls']){
  const id='browser-'+Date.now(),timestamp=Date.now();await write(col,id,{status:'pending',timestamp,table:'TEST-'+col});
  if(col==='bun_orders')trackedOrder={id,timestamp};
  
  await home.waitForFunction(col=>document.getElementById('orderNotif').classList.contains('show')&&document.getElementById('orderNotif').dataset.collection===col,col,{timeout:15000}).catch(async e=>{console.log('NOTIFICATION FAILURE',col,errors,await home.locator('#orderNotif').evaluate(el=>el.outerHTML));throw e;});console.log('Alert passed',col);
  assert.match(await home.locator('#orderNotifSub').textContent(),new RegExp('TEST-'+col));
  if(col.endsWith('_orders'))expectedBells++;
  assert.equal(await home.evaluate(()=>window.testOrderBells),expectedBells,col);
  if(col==='lounge_orders'){
   await home.evaluate(()=>window.closeOrderNotif());await write(col,id,{status:'pending',timestamp:Date.now()+1,table:'TEST-addon'});
   await home.waitForFunction(()=>document.getElementById('orderNotif').classList.contains('show')&&document.getElementById('orderNotifSub').textContent.includes('TEST-addon'));
   expectedBells++;
   assert.equal(await home.evaluate(()=>window.testOrderBells),expectedBells,'fresh Lounge add-on');
  }
 }
 await home.evaluate(()=>{
  const now=Date.now();
  Date.now=()=>now+301000;
  window.dispatchEvent(new Event('dolphin-pending-orders'));
 });
 await home.waitForFunction(()=>document.getElementById('delayAlert').classList.contains('show'));
 assert.equal(await home.evaluate(()=>window.testOrderBells),expectedBells,'delayed orders display silently');
 await home.evaluate(tracked=>{
  window.closeOrderNotif();
  window.testTrackedOrder=tracked;
 },trackedOrder);
 for(const status of ['preparing','pending','completed']){
  await write('bun_orders',trackedOrder.id,{status,timestamp:trackedOrder.timestamp,table:'TEST-bun_orders'});
  await home.waitForFunction(status=>window.dolphinPendingOrderTimes.bungalow.includes(window.testTrackedOrder.timestamp)===(status==='pending'),status);
  assert.equal(await home.evaluate(()=>window.testOrderBells),expectedBells,status);
 }
 assert.equal(await home.locator('#orderNotif.show').count(),0,'no new-order banner for status-only changes');
 console.log('Home: real-time order/call updates, Lounge add-on, and silent status and delay alerts');
 await write('lounge_tables','ranking-fixture',{openedByStaff:'Ranking Fixture',openedByStaffId:'DOL-0909',pax:4,payment:'CASH'});
 await write('lounge_orders','ranking-completed',{status:'completed',timestamp:Date.now(),completedAt:Date.now(),completedBy:'Ranking Fixture',table:'RANKING-TEST'});
 await home.evaluate(()=>{
  localStorage.removeItem('dolphin-landing-leaders-v2');
  document.documentElement.classList.remove('dolphin-access-allowed');
  window.DolphinAvatars.setOwn({employeeId:'DOL-0909',name:'Ranking Fixture',avatar:'🐬'});
  document.documentElement.classList.add('dolphin-access-allowed');
  window.dispatchEvent(new Event('pageshow'));
 });
 await home.waitForFunction(()=>document.getElementById('drl-revenue-name')?.textContent==='Ranking Fixture'&&
  document.getElementById('drl-work-name')?.textContent==='Ranking Fixture',null,{timeout:15000});
 assert.equal(await home.locator('#landing iframe').count(),0,'Snapshot collector is removed after reading the two leaders');
 assert.equal(await home.locator('#card-dashboard').count(),0);
 console.log('Landing: operational ranking snapshot from Firestore, no persistent collector and no Dashboard shortcut');
 await home.close();
 const manager=await context.newPage();manager.on('pageerror',e=>errors.push('dashboard: '+e.message));await manager.goto(base+'/manager/dashboard.html');await manager.waitForFunction(()=>window.__db);await manager.waitForTimeout(1000);
 await write('res_calls','manager-'+Date.now(),{status:'pending',timestamp:Date.now(),table:'MANAGER-TEST'});
 await manager.getByRole('alert').filter({hasText:'MANAGER-TEST'}).waitFor();console.log('Standalone dashboard service call: visible alert');await manager.close();
 // Each customer outlet must initialize and receive staff events without JS errors.
 for(const [pageName,role,col] of [['bungalow','bungalow','bun_orders'],['restaurant','staff','res_orders'],['lounge','staff','lounge_orders']]){
  const page=await context.newPage();page.on('pageerror',e=>errors.push(pageName+': '+e.message));await page.goto(base+'/dolphin-'+pageName+'.html');await page.waitForFunction(()=>typeof window.changeRole==='function');
  await page.evaluate(role=>window.changeRole(role),role);await page.waitForTimeout(1400);
  await write(col,'outlet-'+Date.now(),{status:'pending',timestamp:Date.now(),table:'OUTLET-TEST'});
  await page.waitForFunction(()=>document.getElementById('toast-msg')?.textContent.includes('MỚI'));
  await write(col.replace('_orders','_calls'),'outlet-call-'+Date.now(),{status:'pending',timestamp:Date.now(),table:'OUTLET-CALL'});
  await page.waitForFunction(()=>document.getElementById('toast-msg')?.textContent.includes('GỌI PHỤC VỤ'));await page.close();
 }
 console.log('All three standalone staff outlet pages: new order and service call toasts');
 const show=await context.newPage();show.on('pageerror',e=>errors.push('show: '+e.message));
 await write('show_tables','A1',{label:'A1',leader:'SHOW-ARCHIVE-TEST',dining:'Bàn A1',guests:4,seller:'Nhân viên thử nghiệm'});
 await show.goto(base+'/dolphin-show.html');
 await show.waitForFunction(()=>window.__showStopLive);
 await show.evaluate(async ()=>{
  window.openArchive();
  await window.executeArchive();
 });
 assert.match(await show.locator('#toast-msg').textContent(),/Đã đóng/);
 const date=await show.evaluate(async ()=>{
  const day=window.DolphinOrderHistory.dateAt();
  document.getElementById('h-date').value=day;
  await window.fetchHistory();
  return day;
 });
 assert.match(await show.locator('#h-body').textContent(),/SHOW-ARCHIVE-TEST/);
 const archive=await fetch('http://'+host+'/v1/projects/demo-dolphin-tft/databases/(default)/documents/show_history').then(r=>r.json());
 const saved=archive.documents.find(doc=>doc.fields.date.stringValue===date);
 const policy=require('../order-history.js');
 assert.equal(Date.parse(saved.fields.expireAt.timestampValue),policy.expiresAt(date));
 await show.close();
 console.log('Show booking archive, date lookup and expiry timestamp passed');
 assert.deepEqual(errors,[]);console.log('No page JavaScript exceptions');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
