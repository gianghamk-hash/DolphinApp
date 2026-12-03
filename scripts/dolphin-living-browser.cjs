'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),origin='http://127.0.0.1:8893';
const output=process.env.COMPANION_QA_OUTPUT||path.join(root,'reports/companion-preview');
fs.mkdirSync(output,{recursive:true});
const profilePage=fs.readFileSync(path.join(root,'dolphin-profile.html'),'utf8')
 .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
  await context.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.origin!==origin)return route.abort();
   const uri=u.pathname;
   if(uri==='/dolphin-profile.html')return route.fulfill({contentType:'text/html; charset=utf-8',body:profilePage});
   const file=path.resolve(root,'.'+uri);
   if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return route.fulfill({status:404,body:''});
   const type={'.css':'text/css','.js':'application/javascript','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml'}[path.extname(file)]||'text/plain';
   return route.fulfill({contentType:type,body:fs.readFileSync(file)});
  });
  const owner='DOL-0001',errors=[];
  const profile=await context.newPage();
  profile.on('pageerror',error=>errors.push(error.message));
  await profile.goto(origin+'/dolphin-profile.html');
  await profile.evaluate(id=>{
   window.owner=id;
   window.progress={employeeId:id,level:100,xp:24012450};
   window.DolphinStaffId={get:()=>window.owner?{employeeId:window.owner,verified:true,approved:true}:null};
   window.DolphinPrestige={getMine:()=>window.progress,call:()=>{throw Error('No profile pet XP writes')}};
   document.documentElement.classList.add('dolphin-access-allowed');
  },owner);
  await profile.addScriptTag({url:origin+'/crew-dolphin-companion.js'});
  await profile.addScriptTag({url:origin+'/crew-dolphin-living.js'});
  const profilePanel=profile.locator('.dcl-living-panel');
  assert(await profilePanel.isVisible(),'Profile interaction panel is visible');
  await profile.getByRole('button',{name:'Tạo dáng với Avatar'}).click();
  assert.equal(await profile.locator('.dolphin-pet-stage').getAttribute('data-avatar'),'true');
  assert(await profile.locator('.dcl-living-avatar-fx').isVisible());
  await profile.screenshot({path:path.join(output,'living-profile-avatar.png'),fullPage:true});
  await profile.waitForTimeout(3300);
  assert.equal(await profile.locator('.dolphin-pet-stage').getAttribute('data-avatar'),null);
  await profile.getByRole('button',{name:'Biểu diễn Eternal Ocean'}).click();
  assert(await profile.locator('.dcl-living-scene[data-skill="eternal"]').isVisible());
  await profile.evaluate(()=>{
   window.progress={...window.progress,level:20,xp:2000};
   dispatchEvent(new CustomEvent('dolphin-my-progress-updated',{detail:window.progress}));
  });
  assert.equal(await profile.locator('.dcl-living-scene').isHidden(),true,'Level deduction cancels Level 100 effect');
  assert.equal(await profile.locator('.dcl-living-panel .dcl-living-button').first().getAttribute('aria-label'),
   'Biểu diễn Coral Bloom (Level 20)');
  await profile.evaluate(()=>{window.owner=null;dispatchEvent(new Event('dolphin-staff-id-changed'));});
  assert(await profilePanel.isHidden(),'unlinked profile cannot interact');
  assert.deepEqual(errors,[],'no browser runtime errors');
  console.log('PASS Profile Pet: Level-exclusive effects, avatar interaction, access gate and Level deductions.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
