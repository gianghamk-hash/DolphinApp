'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const rules=require('../dolphin-guest-special-rules.js');
const source=fs.readFileSync(require.resolve('../dolphin-guest-note-summary.js'),'utf8');
const knownRooms=['304','401','402'];

function setup(){
 const window={DolphinGuestSpecialRules:rules};
 Object.defineProperty(window,'DolphinStaffId',{get(){assert.fail('Booking notes must not touch a cloud callable');}});
 vm.runInNewContext(source,{window,fetch(){assert.fail('Booking notes must not send a network request');}});
 const api=window.DolphinGuestNoteSummary;
 return {api,read:(dietNoteRaw,other={})=>api.apply({dietNoteRaw,...other},knownRooms)};
}

test('the local classifier reads explicit rooms, quantities, lounge tickets and meal categories offline',()=>{
 const {read,api}=setup();
 const booking=read('Đặt 2 bungalow; 3 vé Premium Lounge; 01 suất Chay Âu; 2 set Non-veg');
 assert.equal(booking.bung[0].n,2);
 assert.equal(booking.loungeTicket.category,'Premium Lounge');
 assert.equal(booking.loungeTicket.quantity,3);
 assert.deepEqual(Array.from(booking.diet,item=>item.t),['Chay Âu','Non-veg']);
 assert.equal(booking.noteClassification.needsReview,false);
 assert.match(api.preview(booking),/Bungalow ×2.*Premium Lounge ×3.*Chay Âu ×1/);
});

test('room numbers and prices never become room quantities, and Show types are retained',()=>{
 const {read,api}=setup();
 const booking=read('- bungalow 401, phụ thu 2tr trên tàu',{
  showSlots:[{type:'VPS',num:3},{type:'BAR VIEW',num:4},{type:'BGL',num:402}]
 });
 assert.equal(booking.bung[0].num,'401');
 assert.equal(booking.bung[0].n,1);
 assert.deepEqual(Array.from(booking.showSlots,slot=>[slot.type,slot.num]),[['VPS',3],['BAR VIEW',4],['BGL',401]]);
 assert.equal(api.preview(booking),'Bungalow ×1 (401) · Có phụ thu');
 assert.equal(read('Đặt 02 bungalow (1tr8) đã thanh toán').bung[0].n,2);
 assert.equal(read('Đặt bungalow 999').bung.length,0);
 assert.equal(read('Đặt 11 bungalow').bung.length,0);
 assert.equal(read('Đặt 0 bungalow').bung.length,0);
});

test('Bungalow bookings keep the chosen room and onboard amount with common thousands separators',()=>{
 const {read,api}=setup();
 for(const [amount,room] of [['2,000,000đ','401'],['2.000.000đ','304'],['2 000 000 VND','304']]){
  const charge='Thu '+amount+' trên tàu',note=charge+', bungalow '+room;
  const booking=read('- '+note+'\n- 1 veg meal => buffet');
  assert.deepEqual(Array.from(booking.bung,x=>[x.num,x.n,x.s]),[[room,1,note]]);
  assert.equal(api.pending(booking,'bungalow'),false);
  assert.ok(api.preview(booking).includes(charge));
 }
 for(const note of ['Thu 2,000,000đ trên tàu, bungalow 999','Thu 2.000.000đ trên tàu, hủy bungalow 304','Thu 2.000.000đ trên tàu, bungalow 304 nếu còn phòng','Thu 2.000.000đ trên tàu, bungalow 304 đã thanh toán']){
  assert.equal(read(note).bung.length,0,note);
 }
});

test('a Bungalow discount is informational and cannot invalidate a real booking in a separate line',()=>{
 const {read,api}=setup();
 const policy='Khách hàng được giảm 10% đối với dịch vụ Bungalow,(Ưu đãi không áp dụng đối với đồ uống tại VIP , các chương trình khuyến mại/ưu đãi khác)';
 const notes='* Áp dụng ưu đãi độc quyền cho KTOUR - Exclusive Partner Benefits\n- '+policy;
 const booking=read(notes);
 assert.equal(booking.bung.length,0);
 assert.equal(api.pending(booking,'bungalow'),false);
 assert.equal(api.pending({dietNoteRaw:notes},'bungalow'),false);
 assert.match(api.preview(booking),/được giảm 10%/);
 assert.equal(read(notes+'\n- Đặt Bungalow 401').bung[0].num,'401');
 assert.equal(read(notes+'\n- Hủy Bungalow 401').bung.length,0);
});

test('a fixed Bungalow reservation can offer floors without inventing a room number',()=>{
 const {read,api}=setup();
 const note='Đặt 01 Bungalow  tầng 3 hoặc 4 (1,800,000VND - đã thanh toán)';
 const booking=read('bàn view đẹp, bàn đẹp, bàn cạnh cửa sổ\n'+note);
 assert.equal(booking.bung[0].n,1);
 assert.equal(booking.bung[0].num,'');
 assert.deepEqual(Array.from(booking.bung[0].floors),['3','4']);
 assert.equal(api.pending(booking,'bungalow'),false);
 assert.match(api.preview(booking),/Bungalow ×1 \(tầng 3 hoặc 4, đã thanh toán\)/);
 for(const uncertain of ['Đặt 01 Bungalow tầng 3 hoặc 4 nếu còn phòng','Đặt 01 Bungalow tầng 3 hoặc 2 vé Lounge','Hủy 01 Bungalow tầng 3 hoặc 4','Đặt 01 Bungalow tầng 3 hoặc Bungalow 401']){
  assert.equal(read(uncertain).bung.length,0,uncertain);
 }
});

test('cancellations and dietary restrictions do not create orders or counts',()=>{
 const {read,api}=setup();
 const booking=read('Không ăn tôm hùm; đặt 2 bungalow; hủy 2 vé lounge; 1 khách ăn chay Việt');
 assert.equal(booking.lob.length,0);
 assert.equal(booking.loungeTicket,null);
 assert.equal(booking.bung[0].n,2);
 assert.equal(booking.diet[0].t,'Chay Việt');
 assert.equal(booking.noteClassification.needsReview,true);
 assert.equal(api.pending(booking,'food'),true);
 assert.equal(api.pending(booking,'lounge'),false);
 assert.equal(read('Đặt 1 BGL; Hủy BGL').bung.length,0);
 assert.equal(read('2 vé Premium Lounge đã hủy').loungeTicket,null);
});

test('Lounge ticket descriptions with tea, cake, price and payment still enable sending',()=>{
 const {api,read}=setup();
 const note='Đặt 02 suất lounge (trà + bánh) (200k) đã thanh toán';
 const ticket=read(note).loungeTicket;
 assert.equal(ticket.note,note);
 assert.equal(ticket.quantity,2);
 assert.equal(ticket.paymentMethod,'TA_PAID');
 assert.equal(read('2 vé Lounge (trà và bánh) unpaid').loungeTicket.paymentMethod,'TA_UNPAID');
 assert.equal(read('Tặng 2 vé Premium Lounge (tea & cake)').loungeTicket.paymentMethod,'FOC');
 assert.equal(read('Chốt 2 vé Lounge (trà + bánh) + Bungalow 401').bung[0].num,'401');
 assert.equal(read('Hủy 2 suất Lounge (trà + bánh)').loungeTicket,null);
 const tentative=read('2 vé Lounge (trà + bánh) nếu còn chỗ');
 assert.equal(tentative.loungeTicket,null);
 assert.equal(api.pending(tentative,'lounge'),true);
});

test('a Premium Lounge combo with onboard collection and a window request keeps the complete note',()=>{
 const {api,read}=setup();
 const note='Thu 500k trên tàu, 2 slots premium lounge (combo tặng bánh + nước), request ngồi cạnh cửa sổ';
 for(const evidence of [note,note.replace('premium lounge','premium louge')]){
  const booking=read('- '+evidence);
  assert.equal(booking.loungeTicket.quantity,2);
  assert.equal(booking.loungeTicket.category,'Premium Lounge');
  assert.equal(booking.loungeTicket.note,evidence);
  assert.equal(booking.loungeTicket.paymentMethod,'');
  assert.equal(api.pending(booking,'lounge'),false);
  assert.equal(api.preview(booking),'Premium Lounge ×2 (Thu 500k trên tàu)');
 }
 const seated=read('2 slots Premium Lounge đã thanh toán, yêu cầu ngồi gần cửa sổ');
 assert.equal(seated.loungeTicket.paymentMethod,'TA_PAID');
});

test('Lounge seat counts are recognized alongside per-seat prices and separate food or guide notes',()=>{
 const {api,read}=setup();
 const onboard='Thu 500k trên tàu, 2 slots premium lounge view đẹp (combo tặng bánh + nước)';
 const tea='Đặt 02 chỗ ngồi trong lounge trà bánh (250k/01 suất), đã thanh toán';
 const premium='Đặt 8 chỗ ngồi trong premium lounge (trà + bánh) (250k/01 suất), đã thanh toán';
 for(const [note,evidence,category,pax,pay] of [
  ['- '+onboard+'\n- Guide Hàn',onboard,'Premium Lounge',2,''],
  [tea+'\nĐặt 01 Half grilled lobster 450k nướng mọi - đã thanh toán (without cheese)',tea,'Lounge trà bánh',2,'TA_PAID'],
  ['1 khách dị ứng tôm, 1 khách dị ứng thịt vịt.\n'+premium+'\nChuẩn bị 01 bánh sinh nhật cho khách',premium,'Premium Lounge',8,'TA_PAID']
 ]){
  const booking=read(note);
  assert.equal(booking.loungeTicket.category,category,note);
  assert.equal(booking.loungeTicket.quantity,pax,note);
  assert.equal(booking.loungeTicket.paymentMethod,pay,note);
  assert.equal(booking.loungeTicket.note,evidence);
  assert.equal(api.pending(booking,'lounge'),false);
 }
 const alternative=read('Đặt 3 chỗ tại Lounge trà bánh (250k/suất) - chưa thanh toán');
 assert.equal(alternative.loungeTicket.quantity,3);
 assert.equal(alternative.loungeTicket.paymentMethod,'TA_UNPAID');
 const allergy=read('1 khách dị ứng tôm.\n'+premium);
 assert.equal(api.pending(allergy,'food'),true);
 assert.match(api.preview(allergy),/dị ứng tôm/);
});

test('collection or seat details cannot confirm a canceled, tentative, or ambiguous Lounge request',()=>{
 const {api,read}=setup();
 for(const note of [
  'Thu 500k trên tàu, hủy 2 slots Premium Lounge, request ngồi cạnh cửa sổ',
  'Thu 500k trên tàu, 2 slots Premium Lounge nếu còn chỗ',
  'Thu 500k trên tàu, 2 slots Premium Lounge (combo tặng bánh + nước nhưng chưa xác nhận)',
  'Thu 500k trên tàu, 2 slots Premium Lounge đã thanh toán',
  'Thu 500k trên tàu, 2 slots Premium Lounge, còn lại 1 suất',
  'Thu 500k trên tàu, Premium Lounge',
  'Đặt 8 chỗ ngồi trong Premium Lounge (250k/01 suất) nếu còn chỗ',
  'Hủy 8 chỗ ngồi trong Premium Lounge (250k/01 suất), đã thanh toán',
  'Đặt 8 chỗ ngồi trong Premium Lounge (250k/01 suất); Hủy Premium Lounge',
  'Premium Lounge (250k/01 suất), đã thanh toán',
  'Đặt 0 chỗ ngồi trong Premium Lounge (250k/01 suất), đã thanh toán'
 ]) assert.equal(read(note).loungeTicket,null,note);
 assert.equal(api.pending(read('Thu 500k trên tàu, 2 slots Premium Louge nếu còn chỗ'),'lounge'),true);
});

test('only column H can create, change or flag a food, room or ticket request',()=>{
 const {api,read}=setup();
 const secondary='Bungalow 401; 2 vé Lounge; 4 suất Halal';
 const booking=read('1 suất Chay Việt',{showNoteRaw:'1 suất Chay Việt\n'+secondary,serviceNoteRaw:secondary});
 assert.equal(booking.bung.length,0);
 assert.equal(booking.loungeTicket,null);
 assert.deepEqual(Array.from(booking.diet,item=>item.t),['Chay Việt']);
 assert.equal(api.preview(booking),'Chay Việt ×1');
 assert.equal(api.preview(read('',{serviceNoteRaw:secondary})),'');
 assert.equal(api.pending({dietNoteRaw:'',noteRaw:secondary},'lounge'),false);
 const confirmed=read('2 vé Lounge; Bungalow 401',{serviceNoteRaw:'Hủy 2 vé Lounge; Hủy Bungalow 401'});
 assert.equal(confirmed.loungeTicket.quantity,2);
 assert.equal(confirmed.bung[0].num,'401');
 assert.equal(api.pending(confirmed,'lounge'),false);
 assert.equal(api.pending(confirmed,'bungalow'),false);
});

test('options, conditions, overlap and tentative changes stay visible for review',()=>{
 const {read,api}=setup();
 for(const note of [
  'Bungalow 401 hoặc Lounge',
  'Bungalow 401; hoặc 2 vé Lounge',
  'Nếu còn phòng, đặt 2 bungalow',
  'Đặt 2 bungalow; chờ xác nhận',
  'Đặt 2 bungalow; hủy 1',
  'Đặt 2 bungalow; đặt 1 bungalow',
  'Đặt 1 bungalow, chưa chốt',
  'Gần Bungalow 401',
  '2 vé Lounge; Lounge đang hỏi',
  'Ngồi gần Lounge',
  '2 vé Lounge + 2 vé Premium Lounge',
  '2 vé hoặc 3 vé Lounge',
  'Đặt 2 bungalow và hủy 1 bungalow'
 ]){
  const booking=read(note);
  assert.equal(booking.bung.length,0,note);
  assert.equal(booking.loungeTicket,null,note);
  assert.equal(booking.noteClassification.needsReview,true,note);
  assert.ok(api.pending(booking,'bungalow')||api.pending(booking,'lounge'),note);
 }
 const options=read('Bungalow 401 hoặc Lounge');
 assert.equal(api.pending(options,'lounge'),true);
 assert.equal(api.pending(options,'bungalow'),true);
 assert.equal(read('1 vé Lounge; hủy 2 vé Premium Lounge').loungeTicket,null);
});

test('independent named rooms and different explicit lobster dishes can be totaled safely',()=>{
 const {read,api}=setup();
 const booking=read('Bungalow 401; Bungalow 402; phụ thu 2tr trên tàu, 2 suất tôm hùm nướng mọi + 3 suất tôm hùm hấp bia');
 assert.deepEqual(Array.from(booking.bung,item=>item.num),['401','402']);
 assert.equal(booking.lob.length,2);
 const itemised=read('Phụ thu 2 triệu trên tàu: 2 phần tôm hùm nướng mọi + 3 suất tôm hùm hấp bia');
 assert.equal(api.preview(itemised),'Có phụ thu · Tôm hùm ×5');
 assert.match(api.preview(booking),/Có phụ thu · Tôm hùm ×5$/);
 assert.equal(read('1 tôm hùm nướng; 2 tôm hùm nướng mọi').lob.length,0);
 assert.equal(read('2 suất tôm hùm; hủy tôm hùm').lob.length,0);
 assert.equal(read('2 suất tôm hùm; dị ứng hải sản').lob.length,0);
 assert.equal(read('Đặt 2 bungalow và 3 suất tôm hùm').lob.length,1);
 assert.equal(read('2 suất tôm hùm; 2 suất tôm hùm').lob.length,1);
});

test('unread or unstructured notes stay reviewable with no invented values',()=>{
 const {read,api}=setup();
 const note='13 set Veg 1 => nhờ bếp chia thành 14 set';
 const booking=read(note);
 assert.equal(booking.dietNoteRaw,note);
 assert.equal(booking.diet.length,0);
 assert.equal(api.pending(booking,'food'),true);
 assert.equal(api.preview(booking),'“'+note+'”');
 assert.equal(read('Nội dung khác').noteClassification.needsReview,true);
 assert.equal(read('Bungalow 401 '+'*'.repeat(2001)).bung.length,0);
 assert.equal(read('2 set Veg; Veg đang hỏi').diet.length,0);
 assert.equal(read('  ').noteClassification.needsReview,false);
});

test('booking summaries identify ticket payments, room codes, and unknown counts',()=>{
 const {read,api}=setup();
 const booking=read('Vé Premium Lounge: 03 suất - đã thanh toán; Đã đặt phòng Bungalow 401');
 assert.equal(booking.bung[0].num,'401');
 assert.equal(booking.loungeTicket.quantity,3);
 assert.equal(booking.loungeTicket.paymentMethod,'TA_PAID');
 assert.equal(api.preview(booking),'Bungalow ×1 (401) · Premium Lounge ×3 (đã thanh toán)');
 assert.equal(api.preview(booking,{foodOnly:true}),'');
 assert.equal(api.preview(read('Bungalow: 02 phòng; Tặng vé Lounge')),'Bungalow ×2 · Lounge (vé tặng, chưa ghi số suất)');
 assert.equal(api.preview(read('2 vé Lounge chưa thanh toán; Tặng Bungalow 402')),'Bungalow ×1 (402) (phòng tặng) · Lounge ×2 (chưa thanh toán)');
 assert.equal(read('Vé Lounge: 200k').loungeTicket,null);
 assert.equal(read('Bungalow: 1800k').bung.length,0);
});

test('offline excerpts preserve staff requests without marking options as purchases',()=>{
 const {read,api}=setup();
 const proposed='Bungalow 401 hoặc 2 vé Lounge';
 const booking=read('Đặt 01 set Pakora; Dị ứng đậu phộng; '+proposed);
 assert.equal(booking.bung.length,0);
 assert.equal(booking.loungeTicket,null);
 assert.equal(api.preview(booking),'Bungalow chưa xác nhận phòng · Lounge chưa xác nhận vé · Pakora ×1 · “Dị ứng đậu phộng” · “'+proposed+'”');
 assert.equal(api.preview(booking,{foodOnly:true}),'Pakora ×1 · “Dị ứng đậu phộng” · “'+proposed+'”');
 assert.equal(api.preview(read('Hủy 2 vé Lounge; không mua Bungalow')),'Không đặt Bungalow · Lounge đã hủy');
 const change=read('2 vé Lounge; Hủy 2 vé Lounge');
 assert.equal(change.loungeTicket,null);
 assert.match(api.preview(change),/^Lounge chưa xác nhận vé.*“2 vé Lounge”.*“Hủy 2 vé Lounge”/);
 const long='Ghi chú khác '.repeat(50);
 const preview=api.preview(read(long));
 assert.equal(long.startsWith(preview.slice(1,-2)),true);
 assert.match(preview,/…”$/);
 assert.ok(preview.length<=112);
});

test('alternate labels, catering add-ons, and column H scope survive reload and tour switches',()=>{
 const {read,api}=setup();
 const cases=[
  ['pure vegetarian','Veg'],['non-veg','Non-veg'],['Jain','Jain'],['Halal','Halal'],
  ['Chay Việt','Chay Việt'],['Western vegetarian','Chay Âu'],['Indian Food','Indian Food'],
  ['Gói menu Ấn','Indian Food']
 ];
 for(const [note,category] of cases)assert.equal(read(note).diet[0].t,category,note);
 const raw='Đặt 01 set Pakora cho 04 khách (200k) đã thanh toán';
 const booking=read(raw,{noteRaw:raw+'\nĐặt bungalow 401'});
 assert.equal(booking.specialFood[0].payment,'paid');
 assert.equal(booking.bung.length,0);
 assert.equal(read('',{noteRaw:'Đặt bungalow 401'}).bung.length,0);
 assert.equal(api.preview(read('Bungalow 402')),'Bungalow ×1 (402)');
 assert.equal(api.preview(read('Bungalow 401')),'Bungalow ×1 (401)');
 assert.equal(read('1private bungalow.').bung[0].n,1);
});

test('explicit multipliers are read offline and allergy markers remain review-only',()=>{
 const {read,api}=setup();
 const booking=read('Chốt 2 x Bungalow; Premium Lounge ×3; Jain x2; không dùng hành tỏi; allergy to peanuts');
 assert.equal(booking.bung[0].n,2);
 assert.equal(booking.loungeTicket.quantity,3);
 assert.equal(booking.diet[0].t,'Jain');
 assert.deepEqual(Array.from(booking.noteClassification.restrictions),['Hành, tỏi','Đậu phộng, hạt']);
 assert.equal(api.pending(booking,'food'),true);
 assert.match(api.preview(booking),/Jain ×2/);
 assert.equal(read('Veg 1').diet.length,0,'a menu label is not a confirmed quantity');
 assert.equal(read('2 x lobster; no shellfish').lob.length,0);
 assert.equal(read('Lounge × 0').loungeTicket,null);
});

test('room descriptors and inline supplements preserve confirmed room counts and the full note',()=>{
 const {api,read}=setup();
 for(const evidence of [
  '1 sun deck bungalow phụ thu 2 triệu trên tàu',
  '1 bungalow phụ thu 2 triệu trên tàu',
  'Đặt 01 phòng Sun-deck Bungalow - có phụ thu 2.000.000đ trên tàu',
  'Booked 1 sundeck BGL extra charge 2,000,000 VND onboard'
 ]){
  const booking=read('- Guide Hàn\n- '+evidence+'\n- Nhờ xếp cùng bàn ăn');
  assert.equal(booking.bung[0].s,evidence);
  assert.equal(booking.bung[0].n,1);
  assert.equal(booking.bung[0].num,'');
  assert.equal(booking.showSlots.length,1);
  assert.equal(api.pending(booking,'bungalow'),false);
 }
 const combined=read('1 sun deck bungalow phụ thu 2 triệu trên tàu, 1 suất Chay Âu');
 assert.equal(combined.bung[0].n,1);
 assert.equal(combined.diet[0].t,'Chay Âu');
 for(const note of [
  'Hủy 1 sun deck Bungalow phụ thu 2 triệu trên tàu',
  '1 bungalow phụ thu 2 triệu trên tàu nếu còn phòng',
  'Phụ thu 2 triệu trên tàu',
  'Khách được giảm 10% đối với dịch vụ Bungalow'
 ])assert.equal(read(note).bung.length,0,note);
});

test('English seating requests do not hide Lounge tickets or turn collection into a payment',()=>{
 const {api,read}=setup();
 for(const seats of ['request window seats.','prefer a window table','seats by the window please']){
  const evidence='Thu 500k trên tàu, 2 slots premium lounge (combo tặng bánh + nước), '+seats;
  const booking=read(evidence);
  assert.equal(booking.loungeTicket.quantity,2);
  assert.equal(booking.loungeTicket.category,'Premium Lounge');
  assert.equal(booking.loungeTicket.note,evidence);
  assert.equal(booking.loungeTicket.paymentMethod,'');
  assert.equal(api.pending(booking,'lounge'),false);
 }
 assert.equal(read('Booked 2 seats at Premium Lounge').loungeTicket.quantity,2);
});

test('unfamiliar details allow staff review without treating mentions, policies or cancellations as bookings',()=>{
 const {api,read}=setup();
 const room='01 bungalow, khách xin thêm gối';
 const lounge='2 vé Premium Lounge, nhờ trang trí bàn sinh nhật';
 assert.equal(api.reviewCandidate(read(room),'bungalow'),room);
 assert.equal(api.reviewCandidate(read(lounge),'lounge'),lounge);
 assert.equal(read(room).bung.length,0);
 assert.equal(read(lounge).loungeTicket,null);
 for(const [group,note] of [
  ['lounge','Nhờ xếp bàn gần Lounge'],
  ['lounge','Không mua 2 vé Premium Lounge, nhờ báo lại'],
  ['lounge',lounge+'; hủy vé Lounge'],
  ['lounge','Bungalow 401 hoặc 2 vé Lounge'],
  ['lounge','Đặt 2 vé Lounge nếu còn chỗ'],
  ['lounge','2 vé Lounge, báo giá giúp'],
  ['lounge','Đặt Lounge <img src=x>'],
  ['bungalow','Khách KTour được hưởng ưu đãi giảm giá 10% khi đặt Bungalow'],
  ['bungalow','Hỏi giá 1 Bungalow cho mai'],
  ['bungalow','Đặt 1 Bungalow, chưa chốt'],
  ['bungalow',room+'; hủy Bungalow']
 ])assert.equal(api.reviewCandidate(read(note),group),'',note);
 assert.equal(api.reviewCandidate(read('',{showNoteRaw:lounge}),'lounge'),'');
});
