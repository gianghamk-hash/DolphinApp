'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),html=fs.readFileSync(path.join(root,'dolphin-guests.html'),'utf8');
const part=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b));
async function verifyBookingPage(browser){
 const guestPage=await browser.newPage({viewport:{width:390,height:844}});
 const origin='http://127.0.0.1:8894';
 let csv=[
  ['1','DEMO-CONFIRMED','Demo','Khách mẫu A','2','Việt Nam','A1','Bungalow 401; 3 vé Lounge; 1 suất Chay Âu',''],
  ['2','DEMO-REVIEW','Demo','Khách mẫu B','2','Việt Nam','A2','Bungalow 402 hoặc 2 vé Lounge',''],
  ['3','DEMO-CANCEL','Demo','Khách mẫu C','2','Việt Nam','A3','Hủy 2 vé Lounge','']
 ].map(row=>row.join(',')).join('\n');
 let sheetsOnline=true,requestsToAI=0;
 await guestPage.clock.install({time:new Date('2026-12-03T04:00:00Z')});
 await guestPage.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.hostname==='sheets.googleapis.com'){
   if(!sheetsOnline)return route.abort('internetdisconnected');
   return route.fulfill({json:{sheets:[{properties:{title:'DOLPHIN 03.12'}}]}});
  }
  if(url.hostname==='docs.google.com'){
   if(!sheetsOnline)return route.abort('internetdisconnected');
   return route.fulfill({contentType:'text/csv; charset=utf-8',body:csv});
  }
  if(url.origin!==origin){
   if(/aiplatform|guestSummarizeNotes/.test(url.href))requestsToAI++;
   return route.abort();
  }
  if(url.pathname==='/staff-id.js'){
   return route.fulfill({contentType:'application/javascript',body:'window.DolphinStaffId={ready:async()=>{},get:()=>({employeeId:"DOL-0002",name:"Demo",verified:true}),summarizeGuestNotes(){window.aiCalls=(window.aiCalls||0)+1;throw Error("Unexpected model call")}}'});
  }
  const file=path.resolve(root,'.'+url.pathname);
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404});
  const ext=path.extname(file),type={'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml'}[ext];
  return route.fulfill({path:file,...(type?{contentType:type+(ext==='.html'?'; charset=utf-8':'')}:{})});
 });
 await guestPage.goto(origin+'/dolphin-guests.html');
 await guestPage.waitForFunction(()=>window.DolphinStaffAccess?.isAllowed());
 await guestPage.locator('#out .special-note-preview').first().waitFor();
 assert.match(await guestPage.locator('#out').textContent(),/Bungalow ×1 \(401\).*Lounge ×3.*Chay Âu ×1/s);
 assert.equal(await guestPage.locator('#guestNoteStatus').textContent(),'1 ghi chú cần kiểm tra');
 await guestPage.locator('#tabs [data-t=lg]').click();
 assert.equal(await guestPage.locator('#out [data-lounge-send]').count(),1);
 assert.match(await guestPage.locator('#out .service-review').textContent(),/DEMO-REVIEW/);
 assert.doesNotMatch(await guestPage.locator('#out').textContent(),/DEMO-CANCEL/);
 await guestPage.locator('#tabs [data-t=sp]').click();
 assert.match(await guestPage.locator('#out').textContent(),/Chay Âu/);
 await guestPage.locator('#tabs [data-t=bg]').click();
 assert.equal(await guestPage.locator('#out [data-push]').count(),1);
 assert.equal(await guestPage.locator('#out select[data-pk]').inputValue(),'401');

 sheetsOnline=false;
 await guestPage.clock.fastForward(65000);
 await guestPage.waitForFunction(()=>document.getElementById('upd').textContent.includes('Không tải được bản mới'));
 assert.equal(await guestPage.locator('#out select[data-pk]').inputValue(),'401');
 assert.match(await guestPage.locator('#out .service-review').textContent(),/DEMO-REVIEW/);
 assert.equal(await guestPage.locator('#out [data-push]').isDisabled(),true);
 await guestPage.locator('#tabs [data-t=lg]').click();
 assert.equal(await guestPage.locator('#out [data-lounge-send]').isDisabled(),true);
 assert.equal(await guestPage.evaluate(()=>window.aiCalls||0),0);
 assert.equal(requestsToAI,0);
 sheetsOnline=true;
 csv=csv.replace('Bungalow 401','Bungalow 403');
 await guestPage.clock.fastForward(65000);
 await guestPage.waitForFunction(()=>document.getElementById('upd').textContent.startsWith('Cập nhật '));
 assert.equal(await guestPage.locator('#out [data-lounge-send]').isEnabled(),true);
 await guestPage.locator('#tabs [data-t=bg]').click();
 assert.equal(await guestPage.locator('#out select[data-pk]').inputValue(),'403');
 sheetsOnline=false;
 await guestPage.locator('#tDn').click();
 await guestPage.locator('#out .err').waitFor();
 assert.doesNotMatch(await guestPage.locator('#out').textContent(),/DEMO-CONFIRMED|DEMO-REVIEW/);
 await guestPage.close();
}

(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}});
  await page.setContent('<style>'+html.match(/<style>([\s\S]*?)<\/style>/)[1]+'</style><button id="assignTables"></button><section id="unassignedBookings"></section><main id="out"></main><section id="noteTest"></section>');
  await page.addScriptTag({path:path.join(root,'dolphin-guest-table-input.js')});
  await page.evaluate(()=>{
   window.$=id=>document.getElementById(id);window.esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
   window.B=[{stt:'17',code:'DP4634118',name:'Khách thử nghiệm',agent:'Agent',pax:36,tbl:'',tb:[]},{stt:'18',code:'OTHER-BKK',name:'Khách khác',tb:['A15'],tbl:'A15'}];
   window.syncingSheets=false;window.usingLastSheet=false;window.status='ok';window.foundName='DOLPHIN 14.11';window.tour='am';
   window.load=async()=>{};window.toast=()=>{};window.saved=[];
   window.DolphinStaffId={assignGuestTable:async p=>{if(window.remoteConflict)throw Error('Bàn đã có booking khác.');window.saved.push(p);}};
  });
  await page.addScriptTag({content:part('function renderUnassigned(){','function updateMiniStats(){')+'\nrenderUnassigned();'});
  let dialogs=[];page.on('dialog',async dialog=>{dialogs.push(dialog.message());await dialog.accept();});
  await page.locator('input[name=table]').fill('A11-A16');await page.locator('form button').click();
  await page.waitForFunction(()=>document.querySelector('[role=status]').textContent.includes('BÀN ĐÃ BỊ TRÙNG'));
  assert.equal(dialogs.length,1);assert.match(dialogs[0],/A15 · BKK OTHER-BKK/);
  assert.equal(await page.evaluate(()=>saved.length),0);assert(await page.locator('form button').isEnabled());
  await page.locator('input[name=table]').fill('B1-B2');await page.locator('form button').click();
  assert.equal(await page.evaluate(()=>saved[0].table),'B1,B2');
  await page.evaluate(()=>{remoteConflict=true;renderUnassigned();});
  await page.locator('input[name=table]').fill('C1');await page.locator('form button').click();
  await page.waitForFunction(()=>document.querySelector('form button').disabled===false);
  assert.equal(dialogs.length,2);assert.match(dialogs[1],/booking khác/);
  await page.addScriptTag({path:path.join(root,'dolphin-guest-special-rules.js')});
  await page.addScriptTag({path:path.join(root,'dolphin-guest-note-summary.js')});
  await page.addScriptTag({content:part('var SPECIAL_CATEGORIES=[','function getPriority(b){')});
  const raw='FOC 01 HDV ăn như khách\nGhi chú chưa phân loại '+ 'nguyên văn '.repeat(30)+'<img src=x onerror=alert(1)>';
  await page.evaluate(raw=>{
   const b={dietNoteRaw:raw,noteRaw:raw+'\nKhông kayak/bamboo',diet:[],lob:[],specialFood:[],bung:[],showSlots:[]};
   document.getElementById('noteTest').innerHTML=tagHtml(b,false);
  },raw);
  assert.equal(await page.locator('#noteTest details').getAttribute('open'),null);
  assert.equal(await page.locator('#noteTest .special-source-text').isVisible(),false);
  await page.locator('#noteTest summary').click();
  assert(await page.locator('#noteTest .special-source-text').isVisible());
  assert.equal(await page.locator('#noteTest .special-source-text').textContent(),raw);
  assert.equal(await page.locator('#noteTest img').count(),0);
  assert.equal(await page.locator('#noteTest .special-compact').count(),0,'No generic F&B heading');
  assert.equal(await page.locator('#noteTest summary span').textContent(),'Xem ghi chú gốc');
  await page.locator('#noteTest summary').press('Enter');
  assert.equal(await page.locator('#noteTest .special-source-text').isVisible(),false);
  assert.equal(dialogs.length,2,'Note text must never execute HTML');
  const classified=await page.evaluate(()=>{
   const note='Không ăn tôm hùm; đặt 2 bungalow; hủy lounge';
   const b=DolphinGuestNoteSummary.apply({dietNoteRaw:note,lob:['old keyword hit']},['401','402']);
   return {keys:specialCategoryKeys(b),bung:b.bung.length,lob:b.lob.length,lounge:b.loungeTicket};
  });
  assert.deepEqual(classified,{keys:[],bung:1,lob:0,lounge:null});
  await page.addScriptTag({path:path.join(root,'dolphin-country-data.js')});
  await page.addScriptTag({path:path.join(root,'dolphin-guest-flags.js')});
  await page.route('https://flags.test/assets/flags/**',route=>route.fulfill({contentType:'image/svg+xml',body:fs.readFileSync(path.join(root,'assets/flags',path.basename(route.request().url())))}));
  await page.evaluate(()=>{
   const base=document.createElement('base');base.href='https://flags.test/';document.head.appendChild(base);
   document.getElementById('noteTest').innerHTML=DolphinGuestFlags.html('Đài Loan + Việt Nam');
  });
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('.guest-flag')).every(i=>i.complete&&i.naturalWidth>0));
  assert.equal(await page.locator('.guest-flag').count(),2);
  const flagBox=await page.locator('.guest-flag').first().boundingBox();assert.equal(flagBox.width,18);assert.equal(flagBox.height,14);
  assert.equal(await page.locator('.guest-flag').first().getAttribute('alt'),'Cờ Đài Loan');
  await page.addScriptTag({content:part('function nationalitySummary(A){','function viewOverview(L){')});
  await page.evaluate(()=>document.getElementById('noteTest').innerHTML=nationalitySummary({nationalities:{'Ả RẬP XÊ ÚT':2,'VIỆT NAM':6,'ĐÀI LOAN':1}}));
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('.guest-flag')).every(i=>i.complete&&i.naturalWidth>0));
  assert.equal(await page.locator('.nationality-summary img').count(),3);
  assert.equal(await page.locator('.nationality-summary img[src$="sa.svg"]').count(),1);
  assert.deepEqual((await page.locator('.nationality-summary dd').allTextContents()).sort(),['01','02','06']);
  await page.addScriptTag({path:path.join(root,'dolphin-guest-audit.js')});
  await page.evaluate(()=>DolphinGuestAudit.open([{code:'AUDIT-BKK',stt:'5',name:'Test',paxRaw:'bad',tbl:'',tb:[],dietNoteRaw:'<script>bad</script>'}],'15/11 · Sáng',b=>window.auditSelected=b.code));
  assert(await page.locator('dialog').isVisible());
  await page.locator('dialog details summary').first().click();
  await page.locator('dialog details button').first().click();
  assert.equal(await page.evaluate(()=>window.auditSelected),'AUDIT-BKK');
  assert.equal(await page.locator('dialog').isVisible(),false);
  await page.addScriptTag({content:part('function serviceReview(L,group){','function loungeView(L){')});
  await page.evaluate(()=>{
   window.card=b=>'<article>'+esc(b.code)+'</article>';
   const booking=DolphinGuestNoteSummary.apply({code:'DP-OFFLINE-REVIEW',dietNoteRaw:'- bungalow 401, phụ thu 2tr trên tàu <img src=x onerror=alert(1)>'},['401']);
   document.getElementById('noteTest').innerHTML=serviceReview([booking],'bungalow');
  });
  assert.match(await page.locator('#noteTest').textContent(),/DP-OFFLINE-REVIEW/);
  assert.match(await page.locator('#noteTest h3').textContent(),/Cần kiểm tra/);
  assert.equal(await page.locator('#noteTest [data-push]').count(),0);
  assert.equal(await page.locator('#noteTest img').count(),0);
  await page.locator('#noteTest summary').click();
  assert(await page.locator('#noteTest .slot-note').isVisible());
  await verifyBookingPage(browser);
  console.log('PASS: mobile booking notes, review and service counts, zero Gemini requests, and last loaded list remains visible offline.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
