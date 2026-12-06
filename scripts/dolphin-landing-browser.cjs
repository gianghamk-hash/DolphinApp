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
 export const doc=()=>({}), collection=()=>({}), onSnapshot=()=>()=>{}, query=()=>({}), where=()=>({}), orderBy=()=>({}), limit=()=>({});`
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
   const file=path.resolve(root,'.'+url.pathname);
   if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())
    return route.fulfill({status:404,body:''});
   const type={'.css':'text/css','.js':'application/javascript','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.json':'application/json'}[path.extname(file)]||'text/plain';
   return route.fulfill({contentType:type,path:file});
  });
  await page.clock.setFixedTime(new Date('2026-12-05T16:59:59Z'));
  await page.goto(origin+'/index.html?theme=dark');
  await page.locator('#dolphin-royal-leaders article').first().waitFor({state:'attached'});
  assert.equal(await page.locator('#dolphin-royal-leaders article').count(),3);
  assert.equal(await page.locator('#dolphinLandingCompanion, .dcl-flight, .dcl-wheel').count(),0);
  assert.deepEqual(companionRequests,[]);
  assert.doesNotMatch(worker,landingAssets);
  console.log('PASS Landing: the three rankings are present and no mascot or mascot asset loads.');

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
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
