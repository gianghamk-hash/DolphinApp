'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const http=require('node:http');
const root=path.resolve(__dirname,'..'),html=fs.readFileSync(path.join(root,'dolphin-guests.html'),'utf8');
const part=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b));
const atlasPath='/assets/flags/atlas-v1.png';

async function verifyOfflineFlagCache(browser){
 let atlasRequests=0;
 const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://127.0.0.1');
  if(url.pathname==='/flag-cache-test.html'){
   res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
   return res.end('<!doctype html><script src="/dolphin-country-data.js"></script><script src="/dolphin-guest-flags.js"></script>');
  }
  if(url.pathname===atlasPath)atlasRequests++;
  const file=path.resolve(root,'.'+url.pathname);
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){
   res.writeHead(404);return res.end();
  }
  const type={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.png':'image/png'}[path.extname(file)];
  if(type)res.setHeader('Content-Type',type);
  fs.createReadStream(file).pipe(res);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const context=await browser.newContext();
 try{
  const page=await context.newPage();
  await page.goto('http://127.0.0.1:'+server.address().port+'/flag-cache-test.html');
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  assert.equal(atlasRequests,1,'The worker downloads all flags as one atlas');
  await context.setOffline(true);
  const dimensions=await page.evaluate(async pathname=>{
   const response=await fetch(pathname+'?offline-test',{cache:'no-store'});
   const url=URL.createObjectURL(await response.blob());
   try{
    const image=new Image();image.src=url;await image.decode();
    return [image.naturalWidth,image.naturalHeight];
   }finally{URL.revokeObjectURL(url);}
  },atlasPath);
  assert.deepEqual(dimensions,[576,448]);
  assert.equal(atlasRequests,1,'Offline rendering serves the atlas from the service worker cache');
 }finally{
  await context.close();
  await new Promise(resolve=>server.close(resolve));
 }
}

async function verifyBookingPage(browser){
 const guestPage=await browser.newPage({viewport:{width:390,height:844}});
 const origin='http://127.0.0.1:8894';
 const loungeNote='Đặt 02 chỗ ngồi trong lounge trà bánh (250k/01 suất), đã thanh toán';
 const onboardNote='Thu 500k trên tàu, 2 slots premium lounge (combo tặng bánh + nước), request window seats.';
 const premiumNote='Đặt 8 chỗ ngồi trong premium lounge (trà + bánh) (250k/01 suất), đã thanh toán';
 const bungalow401='Thu 2,000,000đ trên tàu, bungalow 401';
 const bungalow304='Thu 2.000.000đ trên tàu, bungalow 304';
 const bungalowSundeck='1 sun deck bungalow phụ thu 2 triệu trên tàu';
 const bungalowCollection='1 bungalow phụ thu 2 triệu trên tàu';
 const bungalowReview='01 bungalow, khách xin thêm gối';
 const loungeReview='2 vé Premium Lounge, nhờ trang trí bàn sinh nhật';
 const bungalowFloor='Đặt 01 Bungalow tầng 3 hoặc 4 (1,800,000VND - đã thanh toán)';
 let csv=[
  ['1','DEMO-CONFIRMED','Demo','Khách mẫu A','2','Việt Nam','A1',loungeNote+'; 1 suất Chay Âu; '+bungalow401,'Hủy 3 vé Lounge; Hủy Bungalow 401'],
  ['2','DEMO-REVIEW','Demo','Khách mẫu B','2','Taiwann','A2','Bungalow 402 hoặc 2 vé Lounge',''],
  ['3','DEMO-CANCEL','Demo','Khách mẫu C','2','Việt Nam','','Hủy 2 vé Lounge',''],
  ['4','DEMO-SECONDARY','Demo','Khách mẫu D','2','Việt Nam','A4','','2 vé Lounge; Bungalow 402; 4 suất Halal'],
  ['5','DEMO-ONBOARD','Demo','Khách mẫu E','2','Việt Nam','E8','- '+onboardNote+'\n- Guide Hàn',''],
  ['6','DEMO-DIET-LOUNGE','Demo','Khách mẫu F','8','Việt Nam','A12','1 khách dị ứng tôm, 1 khách dị ứng thịt vịt.\n'+premiumNote,''],
  ['7','DEMO-BUNG-304','Demo','Khách mẫu G','2','Việt Nam','A10',bungalow304+'\n1 veg meal => buffet',''],
  ['8','DEMO-KTOUR','KTour','Khách mẫu H','2','Việt Nam','E2','Khách hàng được giảm 10% đối với dịch vụ Bungalow,(Ưu đãi không áp dụng đối với đồ uống tại VIP , các chương trình khuyến mại/ưu đãi khác)',''],
  ['9','DEMO-BUNG-FLOOR','Demo','Khách mẫu I','2','Việt Nam','A11','bàn view đẹp, bàn đẹp, bàn cạnh cửa sổ\n'+bungalowFloor,''],
  ['10','DEMO-SUNDECK','Demo','Khách mẫu J','4','Việt Nam','E1','Guide Hàn\n'+bungalowSundeck,''],
  ['11','DEMO-ROOM-A + DEMO-ROOM-B','Demo','Khách mẫu K','2','Việt Nam','E2',bungalowCollection+'\nNhờ xếp cùng bàn ăn',''],
  ['12','DEMO-ROOM-REVIEW','Demo','Khách mẫu L','2','Việt Nam','E3',bungalowReview,''],
  ['13','DEMO-TICKET-REVIEW','Demo','Khách mẫu M','2','Việt Nam','E4',loungeReview,'']
 ].map(row=>row.map(value=>/[",\r\n]/.test(value)?'"'+value.replace(/"/g,'""')+'"':value).join(',')).join('\n');
 let sheetsOnline=true,sheetsApiDenied=true,requestsToAI=0;
 const sheetReads=[];
 const sheetWrites=[];
 const firebaseModules={
  'firebase-app.js':'export const initializeApp=()=>({});',
  'firebase-auth.js':'export const getAuth=()=>({}); export const signInAnonymously=async()=>({});',
  'firebase-firestore.js':`
   const rooms={lounge_tables:{'LOUNGE 2':{customerName:'Booking đã có bàn'}},bun_tables:{},show_tables:{}};
   const listeners=new Map();
   window.guestServiceWrites=[];
   const snapshot=path=>({forEach:fn=>Object.entries(rooms[path]).forEach(([id,data])=>fn({id,data:()=>data}))});
   export const getFirestore=()=>({});
   export const collection=(_db,path)=>path;
   export const doc=(_db,path,id)=>({path,id});
   export function onSnapshot(path,callback){
    listeners.set(path,callback);queueMicrotask(()=>callback(snapshot(path)));
    return ()=>listeners.delete(path);
   }
   export async function setDoc({path,id},data,options){
    window.guestServiceWrites.push({path,id,data,options});
    rooms[path][id]={...rooms[path][id],...data};
    listeners.get(path)?.(snapshot(path));
   }
  `
 };
 await guestPage.clock.install({time:new Date('2026-12-03T04:00:00Z')});
 await guestPage.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.hostname==='sheets.googleapis.com'){
   if(!sheetsOnline)return route.abort('internetdisconnected');
   if(sheetsApiDenied)return route.fulfill({status:403,json:{error:{message:'Permission denied on the service.'}}});
   return route.fulfill({json:{sheets:[{properties:{title:'DOLPHIN 03.12',sheetId:105}}]}});
  }
  if(url.hostname==='docs.google.com'){
   if(!sheetsOnline)return route.abort('internetdisconnected');
   sheetReads.push(url.pathname.split('/').at(-1)+' '+(url.searchParams.get('gid')||''));
   if(url.pathname.endsWith('/htmlview'))return route.fulfill({contentType:'text/html',body:String.raw`<script>
    var items = [];items.push({name: "DOLPHIN 3.12", pageUrl: "https:\/\/docs.google.com\/spreadsheets\/htmlview\/sheet?headers\x3dtrue&gid=105", gid: "105",initialSheet: ("105" == gid)});
    </script>`});
   if(!url.pathname.endsWith('/export')||url.searchParams.get('gid')!=='105')return route.fulfill({status:400});
   return route.fulfill({contentType:'text/csv; charset=utf-8',body:csv});
  }
  if(url.hostname==='www.gstatic.com'){
   const body=firebaseModules[url.pathname.split('/').at(-1)];
   if(body)return route.fulfill({contentType:'application/javascript',headers:{'Access-Control-Allow-Origin':'*'},body});
  }
  if(url.origin!==origin){
   if(/aiplatform|guestSummarizeNotes/.test(url.href))requestsToAI++;
   return route.abort();
  }
  if(url.pathname==='/mock-sheet'){
   const request=route.request().postDataJSON();
   sheetWrites.push(request);
   if(request.action==='assign')csv=csv.replace('DEMO-CANCEL,Demo,Khách mẫu C,2,Việt Nam,,','DEMO-CANCEL,Demo,Khách mẫu C,2,Việt Nam,'+request.table+',');
   return route.fulfill({json:{ok:true,count:1,table:request.table}});
  }
  if(url.pathname==='/staff-id.js'){
   return route.fulfill({contentType:'application/javascript',body:`
    const sheet=async data=>(await fetch('/mock-sheet',{method:'POST',body:JSON.stringify(data)})).json();
    window.DolphinStaffId={ready:async()=>{},get:()=>({employeeId:'DOL-0002',name:'Demo',verified:true}),
     assignGuestTable:data=>sheet({action:'assign',...data}),syncGuestSheets:()=>sheet({action:'sync'}),
     summarizeGuestNotes(){window.aiCalls=(window.aiCalls||0)+1;throw Error('Unexpected model call');},
     resolveGuestNationalities(){window.aiCalls=(window.aiCalls||0)+1;throw Error('Unexpected nationality call');}};
   `});
  }
  const file=path.resolve(root,'.'+url.pathname);
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404});
  const ext=path.extname(file),type={'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png'}[ext];
  return route.fulfill({path:file,...(type?{contentType:type+(ext==='.html'?'; charset=utf-8':'')}:{})});
 });
 await guestPage.goto(origin+'/dolphin-guests.html');
 await guestPage.waitForFunction(()=>window.DolphinStaffAccess?.isAllowed());
 await guestPage.locator('#out .special-note-preview').first().waitFor();
 assert.deepEqual(sheetReads,['htmlview ','export 105'],'A denied API can still resolve and load the first sheet by ID');
 assert.equal(await guestPage.locator('#sheetName').textContent(),'DOLPHIN 3.12');
 const bookingCard=code=>guestPage.locator('#out .bk').filter({hasText:code});
 const previewFor=code=>bookingCard(code).locator('.special-note-preview').textContent();
 assert.equal(await previewFor('DEMO-CONFIRMED'),'Bungalow ×1 (401) (Thu 2,000,000đ trên tàu) · Lounge ×2 (đã thanh toán) · Chay Âu ×1');
 assert.equal(await previewFor('DEMO-REVIEW'),'Bungalow chưa xác nhận phòng · Lounge chưa xác nhận vé · “Bungalow 402 hoặc 2 vé Lounge”');
 assert.equal(await previewFor('DEMO-CANCEL'),'Lounge đã hủy');
 assert.equal(await previewFor('DEMO-ONBOARD'),'Premium Lounge ×2 (Thu 500k trên tàu) · “Guide Hàn”');
 assert.match(await previewFor('DEMO-DIET-LOUNGE'),/Premium Lounge ×8 \(đã thanh toán\).*dị ứng tôm/);
 assert.match(await previewFor('DEMO-KTOUR'),/giảm 10%/);
 assert.equal(await bookingCard('DEMO-SECONDARY').count(),1);
 assert.equal(await bookingCard('DEMO-SECONDARY').locator('.special-source').count(),0);
 assert.doesNotMatch(await bookingCard('DEMO-CONFIRMED').textContent(),/Hủy 3 vé Lounge|Hủy Bungalow 401/);
 assert.equal(await guestPage.locator('#guestNoteStatus').textContent(),'3 BKK chưa xác nhận Lounge/Bungalow');
 assert.equal(await guestPage.locator('#out [data-guest-nationality=Taiwann] .guest-flag-unknown').count(),1);
 await guestPage.locator('#tabs [data-t=lg]').click();
 assert.equal(await guestPage.locator('#out [data-lounge-send]').count(),4);
 assert.match(await guestPage.locator('#out .service-review').textContent(),/DEMO-REVIEW/);
 assert.doesNotMatch(await guestPage.locator('#out').textContent(),/DEMO-CANCEL/);
 await guestPage.waitForFunction(()=>window.LoungeSync?.ready);
 await bookingCard('DEMO-CONFIRMED').locator('[data-lounge-send]').click();
 const loungeDialog=guestPage.locator('#loungePushDlg');
 assert(await loungeDialog.isVisible());
 assert.equal(await loungeDialog.locator('#lgSourceNote').textContent(),loungeNote);
 assert.equal(await loungeDialog.locator('#lgPax').inputValue(),'2');
 assert.equal(await loungeDialog.locator('#lgPayment').inputValue(),'TA_PAID');
 await loungeDialog.locator('#lgTable').selectOption('LOUNGE 2');
 assert(await loungeDialog.locator('#lgConfirm').isDisabled());
 await loungeDialog.locator('#lgTable').selectOption('LOUNGE 1');
 await loungeDialog.locator('#lgStaff').fill('Nhân viên mẫu');
 await loungeDialog.locator('#lgConfirm').click();
 await loungeDialog.waitFor({state:'hidden'});
 assert.match(await guestPage.locator('#out').textContent(),/Đã gửi: LOUNGE 1/);
 await bookingCard('DEMO-ONBOARD').locator('[data-lounge-send]').click();
 assert.equal(await loungeDialog.locator('#lgSourceNote').textContent(),onboardNote);
 assert.equal(await loungeDialog.locator('#lgPax').inputValue(),'2');
 assert.equal(await loungeDialog.locator('#lgPayment').inputValue(),'');
 await loungeDialog.locator('#lgTable').selectOption('LOUNGE 3');
 await loungeDialog.locator('#lgPayment').selectOption('TM');
 await loungeDialog.locator('#lgStaff').fill('Nhân viên mẫu');
 await loungeDialog.locator('#lgConfirm').click();
 await loungeDialog.waitFor({state:'hidden'});
 assert.match(await bookingCard('DEMO-ONBOARD').textContent(),/Đã gửi: LOUNGE 3/);
 await bookingCard('DEMO-DIET-LOUNGE').locator('[data-lounge-send]').click();
 assert.equal(await loungeDialog.locator('#lgSourceNote').textContent(),premiumNote);
 assert.equal(await loungeDialog.locator('#lgPax').inputValue(),'8');
 assert.equal(await loungeDialog.locator('#lgPayment').inputValue(),'TA_PAID');
 await loungeDialog.locator('#lgTable').selectOption('LOUNGE 4');
 await loungeDialog.locator('#lgStaff').fill('Nhân viên mẫu');
 await loungeDialog.locator('#lgConfirm').click();
 await loungeDialog.waitFor({state:'hidden'});
 assert.equal(await bookingCard('DEMO-REVIEW').locator('[data-lounge-send]').count(),0);
 await bookingCard('DEMO-TICKET-REVIEW').getByRole('button',{name:'Đối chiếu và gửi Lounge'}).click();
 assert.equal(await loungeDialog.locator('#lgSourceNote').textContent(),loungeReview);
 assert.equal(await loungeDialog.locator('#lgPax').inputValue(),'');
 assert.equal(await loungeDialog.locator('#lgPayment').inputValue(),'');
 assert.equal(await loungeDialog.locator('#lgType').inputValue(),'');
 await loungeDialog.locator('#lgTable').selectOption('LOUNGE 5');
 await loungeDialog.locator('#lgPax').fill('2');
 await loungeDialog.locator('#lgPayment').selectOption('TA_PAID');
 await loungeDialog.locator('#lgStaff').fill('Nhân viên mẫu');
 await loungeDialog.locator('#lgConfirm').click();
 assert(await loungeDialog.isVisible(),'Manual review requires selecting the ticket type');
 await loungeDialog.locator('#lgType').selectOption('Premium Lounge');
 await loungeDialog.locator('#lgConfirm').click();
 await loungeDialog.waitFor({state:'hidden'});
 await guestPage.locator('[data-lgfilter=sent]').click();
 assert.match(await bookingCard('DEMO-TICKET-REVIEW').textContent(),/Đã gửi: LOUNGE 5/);
 await guestPage.locator('[data-lgfilter=all]').click();
 await guestPage.locator('#tabs [data-t=sp]').click();
 assert.match(await guestPage.locator('#out').textContent(),/Chay Âu/);
 await guestPage.locator('#tabs [data-t=bg]').click();
 const roomFor=code=>bookingCard(code).locator('select[data-pk]');
 const pushFor=code=>bookingCard(code).locator('[data-push]');
 assert.equal(await guestPage.locator('#out [data-push]').count(),6);
 assert.equal(await bookingCard('DEMO-KTOUR').count(),0);
 assert.equal(await roomFor('DEMO-CONFIRMED').inputValue(),'401');
 assert.equal(await roomFor('DEMO-BUNG-304').inputValue(),'304');
 await guestPage.waitForFunction(()=>window.BunSync?.ready);
 const bungalowDialog=guestPage.locator('#pushDlg');
 async function sendBungalow(code,note,payment){
  await pushFor(code).click();
  assert(await bungalowDialog.isVisible());
  assert.equal(await bungalowDialog.locator('#pkServiceNote').textContent(),note);
  assert.equal(await bungalowDialog.locator('#pkPayment').inputValue(),'');
  await bungalowDialog.locator('#pkPayment').selectOption(payment);
  await bungalowDialog.locator('#pkStaff').fill('Nhân viên mẫu');
  await bungalowDialog.locator('#pkYes').click();
  await bungalowDialog.waitFor({state:'hidden'});
 }
 await sendBungalow('DEMO-CONFIRMED',bungalow401,'Tiền mặt');
 await sendBungalow('DEMO-BUNG-304',bungalow304,'Tiền mặt');
 assert.equal(await roomFor('DEMO-BUNG-FLOOR').inputValue(),'');
 assert(await pushFor('DEMO-BUNG-FLOOR').isDisabled());
 const floors=await roomFor('DEMO-BUNG-FLOOR').locator('option').evaluateAll(opts=>[...new Set(opts.map(opt=>opt.value[0]).filter(Boolean))]);
 assert.deepEqual(floors,['3','4']);
 await roomFor('DEMO-BUNG-FLOOR').selectOption('303');
 await sendBungalow('DEMO-BUNG-FLOOR',bungalowFloor,'TA đã thanh toán');
 assert.equal(await bookingCard('DEMO-REVIEW').locator('[data-push]').count(),0);
 for(const [code,room,evidence] of [
  ['DEMO-SUNDECK','402',bungalowSundeck],
  ['DEMO-ROOM-A + DEMO-ROOM-B','301',bungalowCollection],
  ['DEMO-ROOM-REVIEW','302',bungalowReview]
 ]){
  assert.equal(await roomFor(code).inputValue(),'');
  assert(await pushFor(code).isDisabled());
  if(code==='DEMO-ROOM-REVIEW')assert.match(await pushFor(code).textContent(),/Đối chiếu và gửi Bungalow/);
  await roomFor(code).selectOption(room);
  await sendBungalow(code,evidence,'Tiền mặt');
 }
 const writes=await guestPage.evaluate(()=>window.guestServiceWrites);
 assert.deepEqual(writes.map(write=>[write.path,write.id,write.data.sheetCode,write.data.sheetNote]),[
  ['lounge_tables','LOUNGE 1','DEMO-CONFIRMED',loungeNote],
  ['lounge_tables','LOUNGE 3','DEMO-ONBOARD',onboardNote],
  ['lounge_tables','LOUNGE 4','DEMO-DIET-LOUNGE',premiumNote],
  ['lounge_tables','LOUNGE 5','DEMO-TICKET-REVIEW',loungeReview],
  ['bun_tables','401','DEMO-CONFIRMED',bungalow401],
  ['bun_tables','304','DEMO-BUNG-304',bungalow304],
  ['bun_tables','303','DEMO-BUNG-FLOOR',bungalowFloor],
  ['bun_tables','402','DEMO-SUNDECK',bungalowSundeck],
  ['bun_tables','301','DEMO-ROOM-A + DEMO-ROOM-B',bungalowCollection],
  ['bun_tables','302','DEMO-ROOM-REVIEW',bungalowReview]
 ]);
 assert.equal(writes[0].data.pax,2);
 assert.equal(writes[0].data.paymentMethod,'TA_PAID');
 assert.equal(writes[1].data.pax,2);
 assert.equal(writes[1].data.paymentMethod,'TM');
 assert.equal(writes[1].data.loungeTicketType,'Premium Lounge');
 assert.equal(writes[1].data.restaurantTable,'E8');
 assert.equal(writes[2].data.pax,8);
 assert.equal(writes[2].data.paymentMethod,'TA_PAID');
 for(const write of [writes[0],writes[4]]){
  assert.equal(write.data.customerName,'Khách mẫu A');
  assert.equal(write.data.restaurantTable,'A1');
  assert.equal(write.data.sheetDate,'2026-12-03');
  assert.deepEqual(write.options,{merge:true});
 }

 await guestPage.locator('#unassignedBookings input').fill('A3');
 await guestPage.locator('#unassignedBookings button[type=submit]').click();
 await guestPage.waitForFunction(()=>document.getElementById('unassignedBookings').textContent.includes('Không có BKK'));
 assert.deepEqual(sheetWrites[0],{action:'assign',sheetName:'DOLPHIN 3.12',code:'DEMO-CANCEL',stt:'3',expectedTable:'',table:'A3'});
 await guestPage.locator('#reload').click();
 await guestPage.waitForFunction(()=>document.getElementById('reload').disabled===false);
 assert.deepEqual(sheetWrites[1],{action:'sync'});
 assert.doesNotMatch(await guestPage.locator('#unassignedBookings').textContent(),/DEMO-CANCEL/);

 sheetsOnline=false;
 await guestPage.clock.fastForward(65000);
 await guestPage.waitForFunction(()=>document.getElementById('upd').textContent.includes('Không tải được bản mới'));
 assert.equal(await roomFor('DEMO-CONFIRMED').inputValue(),'401');
 assert.match(await guestPage.locator('#out .service-review').textContent(),/DEMO-REVIEW/);
 assert.equal(await guestPage.locator('#out [data-push]:disabled').count(),6);
 await guestPage.locator('#tabs [data-t=lg]').click();
 assert.equal(await guestPage.locator('#out [data-lounge-send]:disabled').count(),4);
 await guestPage.getByRole('button',{name:'Cờ quốc tịch',exact:true}).click();
 const flagDialog=guestPage.locator('#guestFlagLibrary');
 assert.equal(await flagDialog.locator('#guestFlagLabel').inputValue(),'taiwann');
 await flagDialog.locator('#guestFlagCountry').selectOption('tw');
 await flagDialog.getByRole('button',{name:'Lưu cờ'}).click();
 assert.match(await flagDialog.locator('#guestFlagLibraryStatus').textContent(),/Đã lưu cờ trên thiết bị/);
 await flagDialog.getByRole('button',{name:'Đóng',exact:true}).click();
 await guestPage.locator('#tabs [data-t=ov]').click();
 assert.equal(await guestPage.locator('#out [data-guest-nationality=Taiwann] [data-flag-code=tw]').count(),1);
 assert.equal(await guestPage.evaluate(()=>window.aiCalls||0),0);
 assert.equal(requestsToAI,0);
 sheetsOnline=true;
 csv=csv.replace('bungalow 401','bungalow 403');
 await guestPage.clock.fastForward(65000);
 await guestPage.waitForFunction(()=>document.getElementById('upd').textContent.startsWith('Cập nhật '));
 sheetsApiDenied=false;
 await guestPage.reload();
 await guestPage.waitForFunction(()=>window.DolphinStaffAccess?.isAllowed());
 await guestPage.locator('#out [data-guest-nationality=Taiwann] [data-flag-code=tw]').waitFor();
 await guestPage.locator('#tabs [data-t=lg]').click();
 assert.equal(await guestPage.locator('#out [data-lounge-send]:enabled').count(),4);
 await guestPage.locator('#tabs [data-t=bg]').click();
 assert.equal(await roomFor('DEMO-CONFIRMED').inputValue(),'403');
 sheetsOnline=false;
 await guestPage.locator('#tDn').click();
 await guestPage.locator('#out .err').waitFor();
 assert.doesNotMatch(await guestPage.locator('#out').textContent(),/DEMO-CONFIRMED|DEMO-REVIEW/);
 await guestPage.close();
}

(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.DOLPHIN_CHROMIUM_PATH||undefined});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}});
  await page.setContent('<base href="https://flags.test/"><style>'+html.match(/<style>([\s\S]*?)<\/style>/)[1]+'</style><button id="assignTables"></button><section id="unassignedBookings"></section><main id="out"></main><section id="noteTest"></section>');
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
   const b=DolphinGuestNoteSummary.apply({dietNoteRaw:raw,serviceNoteRaw:'Không kayak/bamboo'},[]);
   document.getElementById('noteTest').innerHTML=tagHtml(b,false);
  },raw);
  assert.equal(await page.locator('#noteTest details').getAttribute('open'),null);
  assert.equal(await page.locator('#noteTest .special-source-text').isVisible(),false);
  await page.locator('#noteTest summary').click();
  assert(await page.locator('#noteTest .special-source-text').isVisible());
  assert.equal(await page.locator('#noteTest .special-source-text').textContent(),'Nguyên văn ghi chú'+raw);
  assert.equal(await page.locator('#noteTest img').count(),0);
  assert.equal(await page.locator('#noteTest .special-compact').count(),0,'No generic F&B heading');
  assert.match(await page.locator('#noteTest summary span').textContent(),/^“FOC 01 HDV ăn như khách” · “Ghi chú chưa phân loại .*…”$/);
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
  await page.route('https://flags.test'+atlasPath,route=>route.fulfill({contentType:'image/png',path:path.join(root,'.'+atlasPath)}));
  const atlas=page.waitForResponse(response=>response.url().endsWith(atlasPath)&&response.ok());
  await page.evaluate(()=>document.getElementById('noteTest').innerHTML=DolphinGuestFlags.html('Đài Loan + Việt Nam'));
  await atlas;
  assert.equal(await page.locator('.guest-flag').count(),2);
  const flagBox=await page.locator('.guest-flag').first().boundingBox();
  assert.equal(flagBox.width,18);assert.equal(flagBox.height,14);
  assert.equal(await page.locator('.guest-flag').first().getAttribute('aria-label'),'Cờ Đài Loan');
  await page.addScriptTag({content:part('function nationalitySummary(A){','function viewOverview(L){')});
  await page.evaluate(()=>document.getElementById('noteTest').innerHTML=nationalitySummary({nationalities:{'Ả RẬP XÊ ÚT':2,'VIỆT NAM':6,'ĐÀI LOAN':1}}));
  assert.equal(await page.locator('.nationality-summary .guest-flag').count(),3);
  assert.equal(await page.locator('.nationality-summary [data-flag-code=sa]').count(),1);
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
   window.card=b=>'<article>'+esc(b.code)+tagHtml(b,false)+'</article>';
   const booking=DolphinGuestNoteSummary.apply({code:'DP-OFFLINE-REVIEW',dietNoteRaw:'- bungalow 401, phụ thu 2tr trên tàu <img src=x onerror=alert(1)>'},['401']);
   document.getElementById('noteTest').innerHTML=serviceReview([booking],'bungalow');
  });
  assert.match(await page.locator('#noteTest').textContent(),/DP-OFFLINE-REVIEW/);
  assert.match(await page.locator('#noteTest h3').textContent(),/Bungalow chưa xác nhận phòng/);
  assert.equal(await page.locator('#noteTest [data-push]').count(),0);
  assert.equal(await page.locator('#noteTest img').count(),0);
  await page.locator('#noteTest summary').click();
  assert(await page.locator('#noteTest .special-source-text').isVisible());
  await verifyBookingPage(browser);
  await verifyOfflineFlagCache(browser);
  console.log('PASS: booking notes, zero Gemini requests, offline flags, learned alias persistence and retained offline list.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
