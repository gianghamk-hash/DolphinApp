/* Classify column H locally. Only explicit, understood statements populate service lists. */
(function(root){
 'use strict';
 const rules=root.DolphinGuestSpecialRules;
 const roomLabel='(?:bungalow|bgl)';
 const roomType='(?:(?:private|sun[ -]?deck) )?';
 const bungalowDiscount=new RegExp('^khach(?: hang)? duoc giam \\d{1,3}\\s*% (?:doi voi|cho) dich vu '+roomLabel+'(?:\\s*,?\\s*\\(uu dai khong ap dung [^()]*\\))?[.!]*$');
 const teaCake='(?:tra\\s*(?:[+&]\\s*|va\\s+)?banh|tea\\s*(?:and|[+&])\\s*cake)';
 const loungeName='(?:lounge|louge)';
 const cakeAndDrink='combo tang banh\\s*(?:[+&]\\s*|va\\s+)nuoc';
 const loungeLabel='(?:(?:premium\\s*)?'+loungeName+'(?: view dep)?(?: '+teaCake+'|\\s*\\((?:'+teaCake+'|'+cakeAndDrink+')\\))?|'+teaCake+')';
 const loungeHint=new RegExp('\\b(?:'+loungeName+'|'+teaCake+')\\b');
 const loungeUnit='(?:ve|suat|slots?|seats?|tickets?|luot|cho(?: ngoi)?)';
 const lobsterLabel='(?:tom hum|lobster)';
 const lobsterStyle='(?:nuong moi|nuong pho mai|nuong bo toi|hap bia|hap|luoc|nuong)';
 const order='(?:(?:da )?(?:dat(?: them)?|mua(?: them)?|tang|chot|book(?:ed)?|order(?:ed)?|confirmed) |foc )?';
 const roomNumber=new RegExp('^'+order+'(?:phong )?'+roomType+roomLabel+'\\s*(?:[#:]\\s*|(?:so|p\\.?)\\s*)?(\\d{3})$');
 const roomCount=new RegExp('^'+order+'(\\d{1,2})\\s*(?:phong )?'+roomType+roomLabel+'$');
 const roomCountAfterLabel=new RegExp('^'+order+roomLabel+'\\s*:\\s*(\\d{1,2})\\s*phong$');
 const lounge=new RegExp('^'+order+'(?:(\\d{1,3})\\s*(?:'+loungeUnit+' (?:(?:trong|tai|o|in|at) )?)?|ve |suat |luot )('+loungeLabel+')$');
 const loungeCountAfterLabel=new RegExp('^'+order+'(?:ve )?('+loungeLabel+')\\s*:\\s*(\\d{1,3})\\s*'+loungeUnit+'$');
 const lobster=new RegExp('^'+order+'(\\d{1,3})\\s*(?:(?:suat|phan|con) )?'+lobsterLabel+'(?: ('+lobsterStyle+'))?$');
 const lobsterOnly=new RegExp('^'+lobsterLabel+'$');
 const roomOnly=new RegExp('^'+roomLabel+'$');
 const loungeOnly=new RegExp('^'+loungeLabel+'$');
 const meals=[
  ['Non-veg','non[ -]?veg(?:etarian)?',/\bnon[ -]?veg(?:etarian)?\b/],
  ['Chay Âu','chay (?:au|tay)|(?:western|european) (?:veg|vegetarian)',/\b(?:chay (?:au|tay)|(?:western|european) (?:veg|vegetarian))\b/],
  ['Chay Việt','chay(?: viet| vn)?|vietnamese (?:veg|vegetarian)',/\b(?:chay(?! (?:au|tay)\b)|vietnamese (?:veg|vegetarian))\b/],
  ['Indian Food','indian (?:food|meal|menu|set(?: menu)?)|(?:goi )?menu an(?: do)?',/\b(?:indian (?:food|meal|menu|set)|menu an)\b/],
  ['Veg','(?:pure )?veg(?:an|etarian)?',/\bveg(?:an|etarian)?\b/],
  ['Jain','jain',/\bjain\b/],
  ['Halal','halal',/\bhalal\b/]
 ].map(([category,label,hint])=>({
  category,hint,
  pattern:new RegExp('^'+order+'(?:we are )?(?:(\\d{1,3})\\s*(?:(?:set(?: menu)?|suat|phan|khach|pax|guests?) )?)?(?:set(?: menu)? |suat )?(?:an )?(?:'+label+')(?: set menu)?$')
 }));
 const allergens=[
  ['Hành, tỏi',/\b(?:hanh(?: tay)?|toi|onions?|garlic)\b/],
  ['Hải sản',/\b(?:hai san|do bien|seafood|shellfish|crustaceans?|tom|shrimp|prawns?)\b/],
  ['Đậu phộng, hạt',/\b(?:dau phong|lac|peanuts?|tree nuts?|nuts?)\b/],
  ['Sữa',/\b(?:sua|milk|dairy|lactose)\b/],
  ['Trứng',/\b(?:trung|eggs?)\b/],
  ['Gluten',/\b(?:gluten|wheat|lua mi)\b/]
 ];
 function isDietRestriction(text){
  return restrictedFood.test(text)||/\b(?:no|without|khong (?:dung|co)|omit)\b/.test(text)&&allergens.some(([,pattern])=>pattern.test(text));
 }
 function markedQuantity(core){
  // A literal multiplier disambiguates explicit counts from names like “Veg 1”.
  const match=core.match(/^(.+?)\s*[x×]\s*(\d{1,3})$/);
  return match?match[2]+' '+match[1]:core.replace(/\b(\d{1,3})\s*[x×]\s*(?=[a-z])/,'$1 ');
 }
 const distinctStyles=new Set(['nuong moi','nuong pho mai','nuong bo toi','hap bia','luoc']);
 const currencyAmount='(?:\\d{1,3}(?:,\\d{3})+|\\d{1,3}(?:\\.\\d{3})+|\\d{1,3}(?: \\d{3})+|\\d+(?:[.,]\\d+)?)\\s*(?:trieu|tr|nghin|ngan|k|vnd|d|dong|₫)(?:\\d{1,3})?';
 const surcharge=new RegExp('^(?:co )?(?:phu thu(?: them)?|thu them|surcharge|extra charge)(?: (?:tren tau|on ?board))?(?:[ :]+'+currencyAmount+')?(?: (?:tren tau|on ?board))?$');
 const onboardCollection=new RegExp('^(?:can )?thu '+currencyAmount+' (?:tren tau|on ?board)$');
 const windowSeat=/^(?:(?:request|yeu cau|xin) )?ngoi (?:canh|gan|sat) cua so$|^(?:(?:request(?:ed)?|prefer|please assign) )?(?:(?:a )?window (?:seats?|tables?)|(?:seats?|tables?) (?:by|near) (?:the )?window)(?: please)?$/;
 const inlineSurcharge=/^(.+?)\s+((?:(?:có|co)\s+)?(?:phụ\s+thu|phu\s+thu|thu\s+thêm|thu\s+them|surcharge|extra\s+charge)\b.*)$/i;
 const paymentLabel='da thanh toan|chua thanh toan|thanh toan roi|prepaid|unpaid|paid';
 const payment=new RegExp('(?:\\s*[,–—-]\\s*|\\s+|^)('+paymentLabel+')$');
 const price=new RegExp('\\s*\\('+currencyAmount+'(?:\\s*/\\s*(?:\\d{1,3}\\s*)?'+loungeUnit+')?\\)$');
 const bungalowFloorChoice=new RegExp('^'+order+'(\\d{1,2})\\s*(?:phong )?'+roomType+roomLabel+' tang ([234])(?: hoac (?:tang )?([234]))?(?:\\s*\\('+currencyAmount+'(?:\\s*[-–—]\\s*(?:'+paymentLabel+'))?\\))?$');
 const cancelPrefix=/^(?:da huy|huy|cancel(?:led)?|khong (?:dat|mua|lay|can|dung|su dung|co|bao gom|an)|no)\s+/;
 const cancelSuffix=/\s+(?:da huy|huy|cancelled)$/;
 const conditional=/\b(?:hoac|hay|or|neu|if|tuy|tru khi|chua (?:chot|xac nhan|dat)|dang hoi|cho xac nhan|can xac nhan|pending|maybe|thay vi|doi sang)\b|\?/;
 const uncertainService=/\b(?:huy|cancel\w*|khong (?:muon|dat|mua|lay|can|dung|su dung|co|bao gom)|not (?:booked|confirmed|included)|no|chua (?:mua|lay)|chi hoi|hoi gia|bao gia|gia tham khao|giam gia|discount|offers?|uu dai|khuyen mai|con lai|bo bot|update)\b/;
 const serviceIntent={
  bungalow:new RegExp('(?:\\b0*[1-9]\\d?\\s*(?:x |phong )?'+roomType+roomLabel+'\\b|\\b'+roomLabel+'\\s+(?:so |p\\.? )?\\d{3}\\b)'),
  lounge:new RegExp('\\b0*[1-9]\\d{0,2}\\s*'+loungeUnit+' (?:[a-z]+ ){0,5}(?:'+loungeName+'|'+teaCake+')\\b')
 };
 const bookingVerb=/\b(?:dat(?! (?:ban|mon))|mua|book(?:ed)?|reserved|chot|tang|foc)\b/;
 const continuation=/^(?:hoac|hay|or|va|and|neu|if|tuy|tru khi|chua (?:chot|xac nhan)|dang hoi|(?:con )?cho xac nhan|can xac nhan|pending|thay vi|doi sang)\b/;
 const amendment=/^(?:(?:da )?huy|cancel\w*|bo bot|con lai|khong (?:dat|lay|dung)|update)\b/;
 const restrictedFood=/\b(?:di ung|allerg\w*|kieng|khong an|avoid|intoleran\w*)\b/;
 const lobsterDeclared=/\b(?:tom hum|lobster)\b/;
 const shellfish=/\b(?:tom|hai san|shellfish|crustaceans?|shrimp|prawns?)\b/;
 const knownAddOn=new RegExp('^'+order+'(?:\\d{1,3}\\s*(?:(?:set|suat|phan|ly|coc) )?)?(?:pakor(?:a|e)?|pakoda|(?:coconut|dua|nuoc dua) (?:welcome|chao mung|don khach)|(?:welcome|chao mung|don khach) (?:coconut|dua|nuoc dua)|tra (?:an(?: do)?|india(?:n)?|masala|chai)|(?:indian|india|masala) (?:tea|chai)|chai tea)$');
 const otherAddOn=/^(?:mua them|dat them|order them|bo sung mon|dat mon) [0-9]{1,3} ?(?:set|suat|phan|mon) [^,()]+$/;
 const groupFor=category=>category==='bungalow'?'bungalow':(['lounge','premium-lounge'].includes(category)?'lounge':'food');

 function hints(text){
  const groups=[];
  if(/bungalow|\bbgl\b/.test(text)&&!bungalowDiscount.test(text))groups.push('bungalow');
  if(loungeHint.test(text))groups.push('lounge');
  if(lobsterDeclared.test(text)||isDietRestriction(text)||meals.some(meal=>meal.hint.test(text))||
     /\b(?:pakor(?:a|e)?|pakoda|coconut welcome|welcome coconut|tra an|indian tea|dat mon|mua them)\b/.test(text))groups.push('food');
  return groups;
 }

 function clauses(note){
  const result=[];
  for(const part of note.split(/[\n\r;]+/)){
   const evidence=part.replace(/^[\s*•\-–—]+/,'').trim();
   if(!evidence)continue;
   const previous=result[result.length-1];
   const current=rules.normalize(evidence), prior=rules.normalize(previous);
   if(previous&&(continuation.test(current)||
      (amendment.test(current)&&!hints(current).length)||
      /\b(?:hoac|hay|or|va|and|neu|if)$/.test(prior)||
      (conditional.test(prior)&&!hints(prior).length))){
    result[result.length-1]=previous+'\n'+evidence;
   }else result.push(evidence);
  }
  return result;
 }

 function read(evidence,rooms){
  const text=rules.normalize(evidence).replace(/[.!]+$/,'').trim();
  if(conditional.test(text)||/[<>]/.test(text))return null;
  if(surcharge.test(text))return {category:'surcharge',state:'confirmed',quantity:0,evidence};
  if(isDietRestriction(text))return null;

  // A trailing surcharge describes the reservation. Preserve the whole clause for the receiving app.
  const extra=evidence.match(inlineSurcharge);
  if(extra&&surcharge.test(rules.normalize(extra[2]).replace(/[.!]+$/,''))){
   const room=read(extra[1].replace(/\s+[-–—]$/,''),rooms);
   if(room?.category==='bungalow'&&room.state==='confirmed'&&!servicePayment(room.evidence)){
    return {...room,evidence,collectionNote:extra[2]};
   }
  }

  const core=text.replace(payment,'').replace(price,'').trim();
  const request=core.replace(cancelPrefix,'').replace(cancelSuffix,'');
  const state=request===core?'confirmed':'excluded';
  const counted=markedQuantity(request);
  const item=(category,quantity=0,room='',style='')=>({category,state,quantity,room,style,evidence});
  let match=request.match(roomNumber);
  if(match)return rooms.includes(match[1])?item('bungalow',1,match[1]):null;
  match=counted.match(roomCount)||request.match(roomCountAfterLabel);
  if(match)return +match[1]>0&&+match[1]<=10?item('bungalow',+match[1]):null;
  if(state==='excluded'&&roomOnly.test(request))return item('bungalow');
  match=counted.match(lounge);
  if(match)return match[1]&&+match[1]===0?null:item(match[2].startsWith('premium')?'premium-lounge':'lounge',Number(match[1])||0);
  match=request.match(loungeCountAfterLabel);
  if(match&&+match[2]>0)return item(match[1].startsWith('premium')?'premium-lounge':'lounge',+match[2]);
  if(state==='excluded'&&loungeOnly.test(request))return item('lounge');
  match=counted.match(lobster);
  if(match)return +match[1]>0?item('lobster',+match[1],'',match[2]||''):null;
  if(state==='excluded'&&lobsterOnly.test(request))return item('lobster');
  for(const meal of meals){
   match=counted.match(meal.pattern);
   if(match)return match[1]&&+match[1]===0?null:item(meal.category,Number(match[1])||0);
  }

  // Reuse the add-on catalog only for a single, unambiguous whole clause.
  const dish=core.replace(/ (?:cho|for) \d{1,3} ?(?:khach|nguoi|pax|guests?)$/,'');
  if(!knownAddOn.test(dish)&&!otherAddOn.test(dish))return null;
  if(/\b(?:khong|huy|cancel\w*|no|chua|hdv|guide)\b/.test(dish))return null;
  const addOns=rules.detect(evidence);
  return addOns.length===1?{...item(addOns[0].type,addOns[0].quantity||0),addOn:addOns[0]}:null;
 }

 function readServiceWithDetails(evidence,parts,items){
  const service=items.find(item=>item?.state==='confirmed'&&item.quantity&&groupFor(item.category)!=='food');
  if(!service)return null;
  const isLounge=groupFor(service.category)==='lounge';
  let collectionNote='';
  for(const [index,part] of parts.entries()){
   if(items[index]===service)continue;
   const text=rules.normalize(part).replace(/[.!]+$/,'');
   if(isLounge&&windowSeat.test(text))continue;
   if(collectionNote||!onboardCollection.test(text))return null;
   collectionNote=part;
  }
  const paymentMethod=servicePayment(service.evidence);
  if(collectionNote&&paymentMethod)return null;
  return {...service,evidence,collectionNote,paymentMethod};
 }

 function readClause(evidence,rooms){
  const text=rules.normalize(evidence);
  // A fixed room count can be confirmed even when only the floor is flexible.
  const floorChoice=text.replace(/[.!]+$/,'').match(bungalowFloorChoice);
  if(floorChoice){
   const quantity=Number(floorChoice[1]);
   const floors=[...new Set(floorChoice.slice(2).filter(Boolean))];
   if(quantity<1||quantity>10||!floors.every(floor=>rooms.some(room=>room.startsWith(floor))))return [];
   return [{category:'bungalow',state:'confirmed',quantity,room:'',floors,evidence,paymentMethod:servicePayment(text.replace(/\)[.!]*$/,''))}];
  }
  if(conditional.test(text)||isDietRestriction(text)||/[<>]/.test(evidence))return [];
  // Separate independent services only when every part can be read on its own.
  const parts=evidence.split(/(?:\s+\+\s+|\s+(?:và|and)\s+|,\s+)(?![^()]*\))|:\s+(?=\d{1,3}\s*(?:(?:suất|suat|phần|phan|con)\s+)?(?:tôm hùm|tom hum|lobster)\b)/i).map(part=>part.trim());
  if(parts.length>1){
   const items=parts.map(part=>read(part,rooms));
   if(items.every(item=>item?.state==='confirmed'))return items;
   const service=readServiceWithDetails(evidence,parts,items);
   if(service)return [service];
  }
  const item=read(evidence,rooms);
  return item?[item]:[];
 }

 function classify(note,rooms){
  const reviewGroups=new Set(),unresolvedFood=new Set(),restrictions=new Set();
  const items=[],excerpts=[],seen=new Set();
  let needsReview=false;
  const review=groups=>{
   needsReview=true;
   groups.forEach(group=>reviewGroups.add(group));
  };
  const longNote=note.length>2000;
  for(const clause of longNote?[note]:clauses(note)){
   const text=rules.normalize(clause);
   if(bungalowDiscount.test(text)){
    excerpts.push({evidence:clause,priority:0});
    continue;
   }
   const groups=hints(text);
   const parsed=longNote?[]:readClause(clause,rooms);
   if(!parsed.length){
    const restriction=!longNote&&isDietRestriction(text);
    excerpts.push({evidence:clause,priority:restriction?2:groups.length?1:0});
    review(groups);
    if(restriction)for(const [label,pattern] of allergens){if(pattern.test(text))restrictions.add(label);}
    if(lobsterDeclared.test(text)||(restriction&&shellfish.test(text)))unresolvedFood.add('lobster');
    for(const meal of meals)if(meal.hint.test(text))unresolvedFood.add(meal.category);
    continue;
   }
   for(const item of parsed){
    const key=rules.normalize(item.evidence);
    if(seen.has(key))continue;
    seen.add(key);
    items.push(item);
   }
  }

  const byService=new Map();
  for(const item of items){
   if(item.category==='surcharge'||item.addOn)continue;
   const service=groupFor(item.category)==='lounge'?'lounge':item.category;
   if(!byService.has(service))byService.set(service,[]);
   byService.get(service).push(item);
  }
  for(const [service,entries] of byService){
   const confirmed=entries.filter(item=>item.state==='confirmed');
   if(!confirmed.length)continue;
   const group=groupFor(service);
   const distinct=service==='bungalow'&&entries.every(item=>item.room)||
    service==='lobster'&&entries.every(item=>distinctStyles.has(item.style));
   const distinctDetails=new Set(entries.map(item=>item.room||item.style)).size===entries.length;
   if((group!=='food'&&reviewGroups.has(group))||
      unresolvedFood.has(service)||
      (entries.length>1&&(!distinct||!distinctDetails||confirmed.length!==entries.length))){
    review([group]);
    confirmed.forEach(item=>item.state='uncertain');
   }
  }
  return {items,excerpts,needsReview,reviewGroups,restrictions:[...restrictions]};
 }

 function servicePayment(evidence){
  const text=rules.normalize(evidence).replace(/[.!]+$/,'');
  const status=text.match(payment)?.[1];
  if(status==='unpaid'||status==='chua thanh toan')return 'TA_UNPAID';
  if(/^(?:da )?(?:tang|foc)\b/.test(text))return status?'':'FOC';
  return status?'TA_PAID':'';
 }

 function apply(booking,rooms){
  const note=booking.dietNoteRaw||'';
  const classification=classify(note,rooms);
  booking.noteClassification=classification;
  booking.bung=[];
  booking.lob=[];
  booking.diet=[];
  booking.specialFood=[];
  booking.loungeTicket=null;
  booking.showSlots=(booking.showSlots||[]).filter(slot=>slot.type!=='BGL');
  for(const item of classification.items){
   if(item.state!=='confirmed')continue;
   const {category,evidence,quantity,room}=item;
   if(category==='bungalow'){
    booking.bung.push({s:evidence,n:quantity,num:room,quantityKnown:true,...(item.floors?{floors:item.floors}:{})});
    for(let i=0;i<quantity;i++)booking.showSlots.push({type:'BGL',num:room?Number(room):null,note:evidence});
   }else if(category==='lounge'||category==='premium-lounge'){
    booking.loungeTicket={note:evidence,quantity:quantity||null,category:category==='premium-lounge'?'Premium Lounge':'Lounge trà bánh',paymentMethod:item.paymentMethod??servicePayment(evidence)};
   }else if(category==='lobster')booking.lob.push(evidence);
   else if(item.addOn)booking.specialFood.push(item.addOn);
   else if(category!=='surcharge')booking.diet.push({t:category,s:evidence,setMenu:true});
  }
  return booking;
 }

 function pending(booking,group){
  if(booking.noteClassification)return booking.noteClassification.reviewGroups.has(group);
  return clauses(booking.dietNoteRaw||'').some(clause=>hints(rules.normalize(clause)).includes(group));
 }

 function reviewCandidate(booking,group){
  if(!Object.hasOwn(serviceIntent,group)||!pending(booking,group))return '';
  const relevant=clauses(booking.dietNoteRaw||'').filter(clause=>hints(rules.normalize(clause)).includes(group));
  if(relevant.length!==1)return '';
  const evidence=relevant[0],text=rules.normalize(evidence);
  if(conditional.test(text)||uncertainService.test(text)||amendment.test(text)||/[<>]/.test(text))return '';
  return serviceIntent[group].test(text)||bookingVerb.test(text)?evidence:'';
 }

 function preview(booking,{foodOnly=false}={}){
  const classification=booking.noteClassification;
  if(!classification)return '';
  const {items,reviewGroups,excerpts}=classification;
  const labels={bungalow:'Bungalow',lounge:'Lounge','premium-lounge':'Premium Lounge'};
  const payments={TA_PAID:'đã thanh toán',TA_UNPAID:'chưa thanh toán'};
  const parts=[];
  const describe=item=>(item.addOn?.label||labels[item.category]||item.category)+
   (item.quantity?' ×'+item.quantity:'')+(item.room?' ('+item.room+')':'');
  const confirmed=items.filter(item=>item.state==='confirmed');
  if(!foodOnly){
   for(const group of ['bungalow','lounge']){
    const entries=items.filter(item=>groupFor(item.category)===group);
    if(reviewGroups.has(group)){
     parts.push(labels[group]+(group==='lounge'?' chưa xác nhận vé':' chưa xác nhận phòng'));
    }else if(entries.some(item=>item.state==='confirmed')){
     for(const item of entries){
      const payment=item.paymentMethod??servicePayment(item.evidence);
      const status=item.collectionNote||(payment==='FOC'?(group==='lounge'?'vé tặng':'phòng tặng'):payments[payment]);
      const details=[item.floors?'tầng '+item.floors.join(' hoặc '):'',status,group==='lounge'&&!item.quantity?'chưa ghi số suất':''].filter(Boolean);
      parts.push(describe(item)+(details.length?' ('+details.join(', ')+')':''));
     }
    }else if(entries.length){
     const cancelled=entries.some(item=>/\b(?:huy|cancel(?:led)?)\b/.test(rules.normalize(item.evidence)));
     parts.push(cancelled?labels[group]+' đã hủy':'Không đặt '+labels[group]);
    }
   }
  }
  if(confirmed.some(item=>item.category==='surcharge'))parts.push('Có phụ thu');
  const lobsterCount=confirmed.filter(item=>item.category==='lobster').reduce((sum,item)=>sum+item.quantity,0);
  if(lobsterCount)parts.push('Tôm hùm ×'+lobsterCount);
  parts.push(...confirmed.filter(item=>groupFor(item.category)==='food'&&item.category!=='surcharge'&&item.category!=='lobster').map(describe));

  // Quote the original wording when the rule cannot safely reduce it to a label or count.
  const unresolved=items.filter(item=>(!foodOnly||groupFor(item.category)==='food')&&
   (item.state==='uncertain'||item.state==='excluded'&&reviewGroups.has(groupFor(item.category))))
   .map(item=>({evidence:item.evidence,priority:1}));
  const snippets=[...excerpts,...unresolved]
   .sort((a,b)=>b.priority-a.priority).map(entry=>entry.evidence.replace(/\s+/g,' ').trim());
  for(const note of [...new Set(snippets)].slice(0,2)){
   const short=note.length>110?note.slice(0,107).trimEnd()+'…':note;
   parts.push('“'+short+'”');
  }
  return parts.join(' · ');
 }

 root.DolphinGuestNoteSummary={apply,pending,reviewCandidate,preview};
})(window);
