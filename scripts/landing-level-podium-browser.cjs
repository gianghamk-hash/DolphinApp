'use strict';
/* Browser acceptance of the real Landing podium with the daily board, no Firebase writes. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),origin='http://127.0.0.1:8877';
const champion={
 employeeId:'DOL-0022',name:'Huyền Thoại 🐬',avatar:'🐬',level:60,xp:12183500,rank:'Legend',
 selectedFrame:'mythic',selectedAvatarMotion:'ascension',selectedAura:'celestial',
 selectedTrail:'nova',selectedNameFx:'celestial',selectedTitle:'legend',
 selectedBanner:'mythic',selectedCardFx:'mythic',personalTheme:'winter'
};
const directoryProfiles=[
 {employeeId:'DOL-0042',name:'Chiến',avatar:'🦊',selectedFrame:'mythic',selectedAvatarMotion:'ascension',selectedAura:'celestial',selectedTrail:'nova',selectedNameFx:'prism',selectedTitle:'legend',selectedBanner:'mythic',selectedCardFx:'mythic',personalTheme:'winter'},
 {employeeId:'DOL-0088',name:'Louis Đặng',avatar:'🐉',selectedFrame:'gold',selectedAvatarMotion:'float',selectedAura:'spark',selectedTrail:'wave',selectedNameFx:'ember',selectedTitle:'wave',selectedBanner:'gold',selectedCardFx:'energy',personalTheme:'autumn'}
];
let rankingRequests=0;
const fixtureBoard={publicationDay:'2026-12-04',
 leaderboard:[{...directoryProfiles[1],level:58,xp:99999999},champion,
  {...directoryProfiles[0],level:59,xp:1250000},{...champion,employeeId:'DOL-0100',name:'Fourth place',level:58,xp:100000}],
 champion,revenue:[{name:'Legacy revenue winner',rev:250000}],work:[{name:'Legacy work winner',points:1}]};
const landingPage='<!doctype html><html class="dolphin-access-allowed"><head><meta name="viewport" content="width=device-width,initial-scale=1">'+
 '<script>window.fixtureBoard='+JSON.stringify(fixtureBoard)+';'+
 'window.DolphinPrestige={getBoard:()=>window.fixtureBoard};'+
 'window.directoryReads=0;window.DolphinStaffId={ready:()=>Promise.resolve(),get:()=>null,avatarDirectory:async()=>{directoryReads++;return {profiles:'+JSON.stringify(directoryProfiles)+'}}};</script>'+
 '<script src="/royal-leaders.js" defer></script><script src="/dolphin-avatars.js" defer></script></head>'+
 '<body style="background:#071d1b;color:#fff;margin:0"><div id="landing" style="width:100%;max-width:1100px;margin:auto">'+
 '<button data-staff-directory-refresh aria-describedby="directory-status">Làm mới danh mục nhân viên</button><p id="directory-status" role="status"></p>'+
 '<div id="announcementBar">Thông báo</div></div></body></html>';
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.DOLPHIN_CHROMIUM_PATH||undefined});
 try{
  const context=await browser.newContext({viewport:{width:1180,height:890},serviceWorkers:'block',reducedMotion:'no-preference'});
  await context.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin!==origin)return route.abort();
   if(url.pathname==='/landing-podium-test.html')return route.fulfill({contentType:'text/html; charset=utf-8',body:landingPage});
   if(url.pathname.startsWith('/ranking/'))rankingRequests++;
   const file=path.resolve(root,'.'+url.pathname);
   if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return route.fulfill({status:404,body:'missing '+url.pathname});
   const type=file.endsWith('.css')?'text/css':file.endsWith('.js')?'application/javascript':'text/plain';
   return route.fulfill({contentType:type,body:fs.readFileSync(file)});
  });
  const page=await context.newPage();
  page.setDefaultTimeout(20000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.clock.install();
  await page.goto(origin+'/landing-podium-test.html');
  await page.waitForFunction(()=>document.querySelector('#drl-level')?.dataset.status==='ready'&&
   document.querySelectorAll('#drl-level-avatar .crew-mythic-orbit').length===4&&
   !!document.getElementById('crew-cosmetics-stylesheet')?.sheet);
  let state=await page.evaluate(()=>{
   const $=id=>document.getElementById(id);
   const avatar=$('drl-level-avatar'),name=$('drl-level-name'),surface=$('drl-level-surface');
   return {who:name.textContent,frame:avatar.dataset.frame,motion:avatar.dataset.avatarMotion,
    aura:avatar.dataset.crewAura,trail:$('drl-level-name-wrap').dataset.crewTrail,
    title:$('drl-level-title').textContent,score:$('drl-level-score').textContent,
    banner:surface.dataset.banner,cardFx:surface.dataset.crewCard,theme:surface.dataset.personalTheme,
    nameFx:name.dataset.nameFx,orbitCount:avatar.querySelectorAll('.crew-mythic-orbit').length,
    hasMotion:!!avatar.querySelector('.crew-avatar-motion'),
    orbitAnimation:getComputedStyle(avatar.querySelector('.crew-mythic-orbit')).animationName,
    motionAnimation:getComputedStyle(avatar.querySelector('.crew-avatar-motion')).animationName,
    trailAnimation:getComputedStyle($('drl-level-name-wrap')).animationName,
    nameBackground:getComputedStyle(name).backgroundImage,
    bannerBackground:getComputedStyle(surface).backgroundImage,
    bannerGlow:getComputedStyle(surface,'::before').backgroundImage,
    bannerColor:getComputedStyle(surface).backgroundColor
   };
  });
  assert.equal(state.who,champion.name);
  assert.deepEqual([state.frame,state.motion,state.aura,state.trail,state.banner,state.cardFx,state.theme,state.nameFx],
   ['mythic','ascension','celestial','nova','mythic','mythic','winter','celestial']);
  assert.equal(state.title,'👑 Dolphin Legend');
  assert.match(state.score,/Lv\.60/);assert.equal(state.orbitCount,4);
  assert.equal(state.hasMotion,true);assert.match(state.orbitAnimation,/crew-mythic-rotate/);
  assert.match(state.motionAnimation,/crew-mythic-rotate/);
  assert.match(state.trailAnimation,/crew-v5-name-nova/);
  assert.match(state.nameBackground,/gradient/);
  assert.equal(state.bannerBackground,'none','Level podium must not have an opaque panel');
  assert.match(state.bannerGlow,/gradient/,'equipped banner still appears as a subtle translucent light accent');
  await page.setViewportSize({width:360,height:800});
  assert.equal(await page.locator('#dolphin-royal-leaders article').count(),3);
  await page.waitForFunction(()=>document.getElementById('drl-level-2-name')?.textContent==='Chiến' &&
    document.getElementById('drl-level-3-name')?.textContent==='Louis Đặng'&&!document.querySelector('#landing iframe'));
  assert.equal(rankingRequests,0,'Landing has no ranking iframe or ranking page fetch');
  assert.doesNotMatch(await page.locator('#dolphin-royal-leaders').textContent(),/Legacy|Fourth place/);
  await page.evaluate(()=>{
   window.dispatchEvent(new Event('focus'));
   document.dispatchEvent(new Event('visibilitychange'));
   window.dispatchEvent(new CustomEvent('dolphin-staff-id-changed',{detail:null}));
  });
  await page.clock.fastForward(125000);
  assert.equal(await page.evaluate(()=>directoryReads),0,'Load and focus do not fetch a directory');
  for(const [kind,person] of [['level-2',directoryProfiles[0]],['level-3',directoryProfiles[1]]]){
   const values=await page.evaluate(kind=>{
    const get=id=>document.getElementById('drl-'+kind+'-'+id);
    return [get('glyph').textContent,get('avatar').dataset.frame,get('avatar').dataset.avatarMotion,
     get('avatar').dataset.crewAura,get('name-wrap').dataset.crewTrail,get('name').dataset.nameFx,
     get('surface').dataset.banner,get('surface').dataset.crewCard,get('surface').dataset.personalTheme,
     get('title').textContent];
   },kind);
   assert.deepEqual(values.slice(0,9),[person.avatar,person.selectedFrame,person.selectedAvatarMotion,
    person.selectedAura,person.selectedTrail,person.selectedNameFx,person.selectedBanner,person.selectedCardFx,person.personalTheme]);
   assert.ok(values[9]);
  }
  assert.equal(await page.locator('#drl-level-2-avatar .crew-mythic-orbit').count(),4);
  assert.equal(await page.locator('#drl-level-3-avatar .crew-fx-ring').count(),3);
  await page.getByRole('button',{name:'Làm mới danh mục nhân viên'}).click();
  await page.waitForFunction(()=>directoryReads===1);
  assert.equal(await page.locator('#drl-level-2-glyph').textContent(),'🦊');
  await page.reload();
  await page.waitForFunction(()=>document.getElementById('drl-level-3-name')?.textContent==='Louis Đặng');
  assert.equal(rankingRequests,0);
  assert.equal(await page.evaluate(()=>directoryReads),0);
  console.log('PASS: Level #2 and #3 get the complete effects from the daily board with no roster fetch.');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=360),'no horizontal overflow on mobile');
  // Any other window attempting to post a forged champion must be rejected.
  await page.evaluate(()=>window.postMessage({type:'dolphin-level-leader',leader:{employeeId:'DOL-0009',name:'FORGED',level:60}},location.origin));
  await page.waitForTimeout(60);
  assert.equal(await page.locator('#drl-level-name').textContent(),champion.name);
  await page.evaluate(()=>{
   window.fixtureBoard={leaderboard:[{
    employeeId:'DOL-0077',name:'New leader',avatar:'🐯',level:45,xp:700000,rank:'Legend',
    selectedFrame:'gold',selectedAvatarMotion:'float',selectedAura:'spark',
    selectedTrail:'wave',selectedNameFx:'prism',selectedTitle:'wave',selectedBanner:'wave',selectedCardFx:'energy',
    personalTheme:'summer'
   }]};
   window.dispatchEvent(new CustomEvent('dolphin-prestige-updated',{detail:window.fixtureBoard}));
  });
  await page.waitForFunction(()=>document.getElementById('drl-level-name').textContent==='New leader'&&
   document.querySelectorAll('#drl-level-avatar .crew-fx-ring').length===3);
  assert.equal(await page.locator('#drl-level-avatar .crew-mythic-orbit').count(),0);
  assert.equal(await page.locator('#drl-level-avatar').getAttribute('data-avatar-motion'),'float');
  assert.equal(await page.locator('#drl-level-surface').getAttribute('data-banner'),'wave');
  console.log('PASS: new Level #1 replaces all equipped effects without stale Mythic satellites.');
  await page.evaluate(()=>{
   window.fixtureBoard={leaderboard:[]};
   window.dispatchEvent(new CustomEvent('dolphin-prestige-updated',{detail:window.fixtureBoard}));
  });
  await page.waitForFunction(()=>document.getElementById('drl-level')?.dataset.status==='empty');
  assert.equal(await page.locator('#drl-level-avatar .crew-fx-orbits').count(),0);
  assert.equal(await page.locator('#drl-level-avatar .crew-avatar-motion').count(),0);

  // Simulate the Manager APK user agent with the real Landing UI enhancer.
  await page.evaluate(async()=>{
   Object.defineProperty(navigator,'userAgent',{configurable:true,get:()=> 'DolphinManager Test'});
   await new Promise((resolve,reject)=>{
    const script=document.createElement('script');script.src='/dolphin-ui.js';
    script.onload=resolve;script.onerror=reject;document.body.appendChild(script);
   });
  });
  await page.waitForFunction(()=>!!document.getElementById('delayAlert'));
  assert.equal(await page.locator('#mgrDash').count(),0);
  assert.equal(await page.locator('#delayAlert').count(),1);
  console.log('PASS: Manager APK Landing does not inject daily summary and still has delayed-order alerts.');

  assert.equal(errors.length,0,'browser runtime errors: '+errors.join('; '));
  console.log('PASS: no leader state clears chosen effects, frame remains stable.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
