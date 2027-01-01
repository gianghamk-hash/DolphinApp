'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),origin='http://127.0.0.1:8891';
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const worker=fs.readFileSync(path.join(root,'service-worker.js'),'utf8');
const landingAssets=/crew-dolphin-(?:landing|wheel|wardrobe|brief)|assets\/dolphin-wheel\/|dolphin-forms-v|dolphin-three-/i;
const firebaseModules={
 'firebase-app.js':`export function initializeApp(options,name){
  if(name==='dolphin-shell')(window.shellConfigs??=[]).push(options);
  return {options,name};
 }`,
 'firebase-auth.js':`export const getAuth=()=>({currentUser:{uid:'fixture'}});
 export const signInAnonymously=async()=>({user:{uid:'fixture'}});`,
 'firebase-firestore.js':`export const getFirestore=()=>({});
 const watches=new Map();
 export const doc=()=>({}), collection=(_db,name)=>({name}), query=source=>source, where=()=>({}), orderBy=()=>({}), limit=()=>({}), startAfter=()=>({});
 export function onSnapshot(source,...args){
  const cb=args.find(arg=>typeof arg==='function'),callbacks=watches.get(source.name)||new Set();
  callbacks.add(cb);watches.set(source.name,callbacks);
  window.testServiceWatches=watches;
  return ()=>callbacks.delete(cb);
 }
 window.testServiceSnapshot=(name,rows)=>{
  const docs=rows.map(({id,...data})=>({id,data:()=>data}));
  for(const cb of watches.get(name)||[])cb({docs,size:docs.length,metadata:{fromCache:false},forEach:fn=>docs.forEach(fn)});
 };
 export const addDoc=()=>{throw Error('Unexpected write')}, setDoc=addDoc, updateDoc=addDoc, deleteDoc=addDoc, runTransaction=addDoc;
 export const getDocs=async()=>({docs:[]}), Timestamp={};`
};

(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.DOLPHIN_CHROMIUM_PATH||undefined});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
  const page=await context.newPage(),companionRequests=[],moonRequests=[];
  page.on('request',request=>{
   if(landingAssets.test(request.url())||/crew-dolphin-(?:companion|living)/.test(request.url()))
    companionRequests.push(request.url());
   if(request.url().includes('/dolphin-clock-extras.js'))moonRequests.push(request.url());
  });
  await context.route('**/*',route=>{
   const url=new URL(route.request().url());
   const firebaseModule=url.hostname==='www.gstatic.com'&&firebaseModules[path.basename(url.pathname)];
   if(firebaseModule)return route.fulfill({contentType:'application/javascript',headers:{'Access-Control-Allow-Origin':'*'},body:firebaseModule});
   if(url.origin!==origin)return route.abort();
   if(url.pathname==='/index.html')return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
   if(url.pathname==='/staff-id.js')return route.fulfill({contentType:'application/javascript',body:`
    const staff={employeeId:'DOL-TEST',name:'Nhân viên mẫu',verified:true};
    window.DolphinStaffId={ready:async()=>{},get:()=>staff,refresh:async()=>staff};
   `});
   const file=path.resolve(root,'.'+url.pathname);
   if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())
    return route.fulfill({status:404,body:''});
   const type={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.json':'application/json'}[path.extname(file)]||'text/plain';
   return route.fulfill({contentType:type,path:file});
  });
  await page.clock.setFixedTime(new Date('2026-12-05T16:59:59Z'));
  await page.goto(origin+'/index.html?theme=dark');
  await page.locator('#dolphin-royal-leaders article').first().waitFor({state:'attached'});
  assert.equal(await page.locator('#dolphin-royal-leaders article').count(),3);
  assert.equal(await page.locator('#dolphinLandingCompanion, .dcl-flight, .dcl-wheel').count(),0);
  assert.deepEqual(companionRequests,[]);
  assert.doesNotMatch(worker,landingAssets);
  console.log('PASS Landing: three Level positions are present and no mascot or mascot asset loads.');

  // The three Landing watchers get the same credentials from the web and APK asset.
  await page.waitForFunction(()=>window.shellConfigs?.length>=3);
  assert.equal(await page.evaluate(()=>window.shellConfigs.every(config=>
   ['apiKey','authDomain','projectId'].every(key=>config[key]&&config[key]===window.DOLPHIN_PUSH_CONFIG[key]))),true);

  const clock=page.locator('#halongClock');
  await page.waitForFunction(()=>document.getElementById('hclockH').textContent==='23');
  assert.equal(await page.locator('#hclockDate').textContent(),'Thứ Bảy, 05 tháng 12, 2026');
  await page.clock.setFixedTime(new Date('2026-12-05T17:00:00Z'));
  await page.waitForFunction(()=>document.getElementById('hclockDate').textContent==='Chủ Nhật, 06 tháng 12, 2026');
  assert.equal(await page.locator('#hclockH').textContent(),'00');
  assert.match(await clock.locator('.hclock-loc-text').textContent(),/Vịnh Hạ Long.*Quảng Ninh/);
  assert.equal(await clock.locator('.hclock-glow, .hclock-moon, #hclockMoon').count(),0);
  assert.deepEqual(moonRequests,[]);
  assert.doesNotMatch(worker,/dolphin-clock-extras\.js/);

  for(const width of [320,1280]){
   await page.setViewportSize({width,height:844});
   for(const theme of ['dark','light','gray']){
    await page.evaluate(theme=>window.ThemeSystem.setTheme(theme),theme);
    const state=await clock.evaluate(el=>{
     const style=getComputedStyle(el),box=el.getBoundingClientRect();
     const place=el.querySelector('.hclock-loc').getBoundingClientRect();
     return {fill:style.backgroundColor,image:style.backgroundImage,border:style.borderTopWidth,
      shadow:style.boxShadow,blur:style.backdropFilter,inside:box.left>=0&&box.right<=innerWidth&&place.right<=box.right,
      text:getComputedStyle(el.querySelector('.hclock-time')).color};
    });
    assert.deepEqual([state.fill,state.image,state.border,state.shadow,state.blur,state.inside],
     ['rgba(0, 0, 0, 0)','none','0px','none','none',true],`${theme}, ${width}px`);
    if(theme==='light')assert.equal(state.text,'rgb(0, 111, 116)','Clock text follows the light theme contrast');
   }
  }
  console.log('PASS Clock: transparent across themes and viewport sizes, Vietnam midnight rollover, no lunar widget or requests.');

  await page.waitForFunction(()=>window.testServiceWatches?.get('bun_calls')?.size&&window.testServiceWatches?.get('lounge_calls')?.size);
  await page.evaluate(()=>{
   window.bells=0;
   window.DolphinAlerts.playNewOrder=()=>window.bells++;
   const now=Date.now();
   const call=(id,table,timestamp,status='pending')=>({id,table,timestamp,status});
   window.testServiceSnapshot('res_calls',[call('r','REST-1',now-301000)]);
   window.testServiceSnapshot('lounge_calls',[call('l','LOUNGE 5',now-299999)]);
   window.testServiceSnapshot('bun_calls',[call('b','BGL 201',now-301000,'resolved')]);
  });
  assert.equal(await page.locator('#delayedSupport').isVisible(),false);
  assert.equal(await page.evaluate(()=>window.bells),0);
  await page.evaluate(()=>{
   window.testSupportData=[{id:'l',table:'LOUNGE 5',status:'pending',timestamp:Date.now()-300000}];
   window.testServiceSnapshot('lounge_calls',window.testSupportData);
   window.testServiceSnapshot('lounge_calls',window.testSupportData);
   window.testServiceSnapshot('bun_calls',[{id:'b2',table:'BGL 201',status:'pending',timestamp:Date.now()-304000}]);
   window.testServiceSnapshot('bun_orders',[{id:'o',table:'BGL 402',status:'pending',timestamp:Date.now()-305000}]);
  });
  await page.locator('#delayAlert.show #delayedSupport').waitFor();
  assert.match(await page.locator('#delayedSupportTitle').textContent(),/^2 yêu cầu hỗ trợ/);
  assert.match(await page.locator('#delayedSupportList').textContent(),/LOUNGE 5/);
  assert.match(await page.locator('#delayedSupportList').textContent(),/BGL 201/);
  assert.equal(await page.locator('#delayedOrders').isVisible(),true);
  assert.equal(await page.evaluate(()=>window.bells),2,'only the newly overdue support calls ring');
  await page.evaluate(()=>{
   window.openAppForTest=window.openApp;
   window.openApp=area=>window.supportDestination=area;
  });
  await page.locator('#delayedSupport [data-support-area=bungalow]').click();
  assert.equal(await page.evaluate(()=>window.supportDestination),'bungalow');
  await page.evaluate(()=>{
   window.openApp=window.openAppForTest;
   for(const collection of ['lounge_calls','bun_calls','bun_orders'])window.testServiceSnapshot(collection,[]);
   window.closeOrderNotif();
  });
  assert.equal(await page.locator('#delayAlert.show').count(),0);
  console.log('PASS Landing: overdue support rings once per call with an outlet button and clears on resolution.');

  // Desktop Chromium has no physical cutout. Supply the values an iPhone reports in standalone mode.
  await page.setViewportSize({width:393,height:852});
  const iphoneInsets=await page.addStyleTag({content:':root{--dolphin-safe-top:59px;--dolphin-safe-bottom:34px}'});
  await page.waitForFunction(()=>window.DolphinStaffAccess?.isAllowed());
  await page.evaluate(()=>window.openApp('lounge'));
  await page.locator('#app-view.show').waitFor();
  const lounge=page.frameLocator('#app-frame');
  await lounge.locator('#btn-role-admin').waitFor();
  const frame=page.locator('#app-frame');
  const {y,height}=await frame.boundingBox();
  assert.deepEqual([y,height],[59,759],'The parent PWA keeps the entire outlet inside the safe viewport');
  for(const role of ['customer','staff','admin']){
   const button=await lounge.locator('#btn-role-'+role).boundingBox();
   assert.ok(button.y>=59&&button.y+button.height<=818,`${role} is inside the usable screen`);
  }
  assert.equal(await page.locator('#notifPermBtn').evaluate(el=>getComputedStyle(el).top),'73px');
  assert.equal(await page.locator('#delayAlert').evaluate(el=>getComputedStyle(el).top),'73px');

  await lounge.locator('#welcome-tables-lounge input').first().waitFor({state:'attached'});
  await lounge.locator('body').evaluate(()=>{
   const table='LOUNGE 1';
   Object.assign(window.state,{selectedTable:table,tableSelected:true,tableAssignments:{[table]:{pax:2}}});
   window.renderAll();
  });
  const menu=lounge.locator('#menu-items-grid');
  assert.equal(await menu.locator('.lounge-menu-drink').count(),20);
  assert.equal(await menu.locator('.lounge-menu-pastry').count(),2);
  assert.equal(await menu.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),2);
  const assets=await menu.locator('.lounge-menu-photo').evaluateAll(async photos=>{
   const urls=new Set(photos.map(photo=>photo.tagName==='IMG'?photo.src:getComputedStyle(photo).backgroundImage.slice(5,-2)));
   return Promise.all([...urls].map(async url=>{
    const image=new Image();image.src=url;await image.decode();return [new URL(url).pathname.split('/').at(-1),image.naturalWidth];
   }));
  });
  assert.deepEqual(assets.map(([name])=>name).sort(),['blueberry-cake-v1.webp','coffee-hot-v1.webp','coffee-iced-v1.webp','green-tea-cake-v1.webp','juice-v2.webp','tea-hot-v1.webp','tea-iced-v1.webp']);
  assert(assets.every(([,width])=>width>=480));
  await menu.evaluate(()=>window.changeCategory('cat-pastry'));
  assert.equal(await menu.locator('.lounge-menu-pastry').count(),2);
  assert.equal(await menu.locator('.lounge-menu-drink').count(),0);
  const dialog=lounge.locator('#modal-hot-cold');
  const picture=(temperature)=>dialog.locator(`button:has(#lbl-btn-${temperature}) .lounge-temperature-photo`);
  const fileFor=photo=>photo.evaluate(el=>new URL(getComputedStyle(el).backgroundImage.slice(5,-2)).pathname.split('/').at(-1));
  const positionFor=photo=>photo.evaluate(el=>getComputedStyle(el).backgroundPosition);
  let americanoHotPosition;
  let cappuccinoPositions;
  for(const [group,ids] of [['coffee',[1,2,3,7,8]],['tea',[13,14,15,16,17]]]){
   await menu.evaluate((_,group)=>window.changeCategory('cat-'+group),group);
   for(const id of ids){
    await menu.locator('#card-l-m-'+id).evaluate((_,id)=>window.handleMenuClick('l-m-'+id,1),id);
    assert.equal(await dialog.evaluate(el=>el.classList.contains('hidden')),false);
    assert.equal(await fileFor(picture('hot')),group+'-hot-v1.webp');
    assert.equal(await fileFor(picture('cold')),group+'-iced-v1.webp');
    if(id===1)americanoHotPosition=await positionFor(picture('hot'));
    if(id===2)cappuccinoPositions=await Promise.all(['hot','cold'].map(temperature=>positionFor(picture(temperature))));
    if(id===3)assert.deepEqual(await Promise.all(['hot','cold'].map(temperature=>positionFor(picture(temperature)))),cappuccinoPositions);
    if(id===7){
     assert.equal(await positionFor(picture('hot')),americanoHotPosition);
     assert.equal(await positionFor(picture('cold')),'100% 50%');
    }
    await dialog.evaluate(el=>el.classList.add('hidden'));
   }
  }
  await menu.evaluate(()=>window.changeCategory('cat-tea'));
  await menu.locator('#card-l-m-14').evaluate(()=>window.handleMenuClick('l-m-14',1));
  await picture('cold').evaluate(async el=>{
   const image=new Image();image.src=getComputedStyle(el).backgroundImage.slice(5,-2);
   await image.decode();
  });
  await dialog.evaluate(()=>window.confirmHotColdSelection('COLD'));
  assert.equal(await menu.evaluate(()=>window.state.cart['l-m-14_COLD']),1);
  assert.equal(await fileFor(menu.locator('#card-l-m-14 .lounge-menu-drink')),'tea-iced-v1.webp');
  await menu.locator('#card-l-m-14').evaluate(()=>window.handleMenuClick('l-m-14',1));
  await dialog.evaluate(()=>window.confirmHotColdSelection('HOT'));
  assert.equal(await menu.evaluate(()=>window.state.cart['l-m-14_HOT']),1);
  const jasmine=menu.locator('#card-l-m-14 .lounge-menu-split .lounge-menu-drink');
  assert.equal(await jasmine.count(),2);
  assert.equal(await fileFor(jasmine.nth(0)),'tea-hot-v1.webp');
  assert.equal(await fileFor(jasmine.nth(1)),'tea-iced-v1.webp');
  await menu.evaluate(()=>window.clearCart());
  await menu.evaluate(()=>window.changeCategory('cat-coffee'));
  for(const [language,label] of [['VI','Cà phê ủ lạnh'],['EN','Coldbrew'],['ZH','Coldbrew'],['KO','Coldbrew']]){
   await menu.evaluate((_,language)=>{window.state.currentLanguage=language;window.renderCustomer();},language);
   assert.equal(await menu.locator('#card-l-m-24 h3').textContent(),label);
  }
  await menu.locator('#card-l-m-24').evaluate(()=>window.handleMenuClick('l-m-24',1));
  assert.equal(await menu.evaluate(()=>window.state.cart['l-m-24']),1);
  console.log('PASS Lounge: menu images decode and follow all 12 temperature options and the cart.');

  const home=page.locator('#btn-home');
  const box=await home.boundingBox();
  assert.ok(box.y+box.height<=818,'Home is above the iPhone home indicator');
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
  await page.mouse.down();
  await page.mouse.move(box.x+box.width/2,5,{steps:4});
  await page.mouse.up();
  const controls=await page.locator('#home-controls').boundingBox();
  assert.ok(controls.y>=59,'Dragging cannot leave the controls behind the status bar');

  await iphoneInsets.evaluate(el=>el.remove());
  const ordinary=await frame.boundingBox();
  assert.deepEqual([ordinary.y,ordinary.height],[0,852],'A zero-inset viewport keeps the full frame');
  console.log('PASS PWA: the Lounge toolbar, alerts and Home controls respect simulated iPhone safe areas.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
