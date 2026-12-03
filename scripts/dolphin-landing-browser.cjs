'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),origin='http://127.0.0.1:8891';
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const worker=fs.readFileSync(path.join(root,'service-worker.js'),'utf8');
const landingAssets=/crew-dolphin-(?:landing|wheel|wardrobe|brief)|assets\/dolphin-wheel\/|dolphin-forms-v|dolphin-three-/i;

(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
  const page=await context.newPage(),companionRequests=[];
  page.on('request',request=>{
   if(landingAssets.test(request.url())||/crew-dolphin-(?:companion|living)/.test(request.url()))
    companionRequests.push(request.url());
  });
  await context.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.origin!==origin)return route.abort();
   if(url.pathname==='/index.html')return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
   const file=path.resolve(root,'.'+url.pathname);
   if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())
    return route.fulfill({status:404,body:''});
   const type={'.css':'text/css','.js':'application/javascript','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.json':'application/json'}[path.extname(file)]||'text/plain';
   return route.fulfill({contentType:type,path:file});
  });
  await page.goto(origin+'/index.html');
  await page.locator('#dolphin-royal-leaders article').first().waitFor({state:'attached'});
  assert.equal(await page.locator('#dolphin-royal-leaders article').count(),3);
  assert.equal(await page.locator('#dolphinLandingCompanion, .dcl-flight, .dcl-wheel').count(),0);
  assert.deepEqual(companionRequests,[]);
  assert.doesNotMatch(worker,landingAssets);
  console.log('PASS Landing: the three rankings are present and no mascot or mascot asset loads.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
