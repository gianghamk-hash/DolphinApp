/* Staff-only note presentation. Uses Google ML Kit offline on Android APK, and quick Google Translate link on Web/iPhone. */
(function(root){
 'use strict';
 const records=new Map();
 const chipStyle='margin-top:6px;margin-right:10px;text-decoration:underline';
 const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const languageNames={en:'Anh',ko:'Hàn',hi:'Hindi',ja:'Nhật',es:'Tây Ban Nha',fr:'Pháp',zh:'Trung',th:'Thái',ru:'Nga'};
 const native=root.DolphinMLKit;
 const pending=new Map();
 let next=0,messageId=0,busy=false,timer=null,preparing=null,packMessage='';
 const brandUrl='https://appassets.androidplatform.net/assets/offline/google-translate-attribution.png';
 function googleTranslateUrl(note){
  return 'https://translate.google.com/?sl=auto&tl=vi&text='+encodeURIComponent(note)+'&op=translate';
 }
 function translateLink(note){
  return '<a href="'+escape(googleTranslateUrl(note))+'" target="_blank" rel="noopener noreferrer" data-request-google-translate style="display:inline-block;margin-top:6px;margin-right:10px;padding:4px 10px;border-radius:8px;border:1px solid #b99b51;background:rgba(185,155,81,0.18);color:#ffebb0;font-weight:700;text-decoration:none">🌐 Mở Google Dịch</a>';
 }
 function nativeRequest(operation,data={},timeout=30000){
  const id=++messageId;
  return new Promise((resolve,reject)=>{
   const deadline=setTimeout(()=>{
    pending.delete(id);
    reject(Error('ML Kit timed out'));
   },timeout);
   pending.set(id,{resolve,deadline});
   try{native.postMessage(JSON.stringify({id,operation,...data}));}
   catch(error){clearTimeout(deadline);pending.delete(id);reject(error);}
  });
 }
 if(native)native.onmessage=event=>{
  let message;
  try{message=JSON.parse(event.data);}catch(_){return;}
  const request=pending.get(message?.id);
  if(!request)return;
  pending.delete(message.id);
  clearTimeout(request.deadline);
  request.resolve(message);
 };
 function button(action,id,label){
  return '<button type="button" data-request-'+action+'="'+id+'" style="'+chipStyle+'">'+label+'</button>';
 }
 function body(r){
  let summary='';
  if(r.state==='done'){
   summary='<strong>Tiếng Việt · Dịch offline (ML Kit)</strong>'+
    '<div style="white-space:pre-wrap;overflow-wrap:anywhere">'+escape(r.text)+'</div>'+
    '<a href="https://translate.google.com/" target="_blank" rel="noopener noreferrer" aria-label="Bản dịch do Google Translate cung cấp"><img src="'+escape(brandUrl)+'" alt="powered by Google Translate" style="display:inline-block;margin-top:4px;max-width:100%;background:white;padding:3px;border-radius:3px"></a>'+
    (r.needsReview?'<div>Cần xác nhận lại với khách: nội dung chưa rõ.</div>':'');
  }else if(r.state!=='original'&&r.state!=='web'){
   const status={
    error:'Chưa dịch offline được — xem nguyên văn bên dưới.',
    long:'Yêu cầu dài hơn 2.000 ký tự — xem nguyên văn.',
    missing:'Thiếu gói ngôn ngữ để dịch offline.',
    unsupported:'Chưa xác định được ngôn ngữ hoặc ngôn ngữ chưa hỗ trợ offline.'
   };
   summary='<div role="status">'+(status[r.state]||'Đang dịch offline sang tiếng Việt…')+'</div>';
  }
  const canRetry=Boolean(native)&&['error','missing','unsupported'].includes(r.state);
  const showGoogleBtn=(r.state==='web')||canRetry||(r.state==='long');
  return summary+'<details open style="margin-top:6px"><summary>Nguyên văn khách gửi</summary><div style="white-space:pre-wrap;overflow-wrap:anywhere">'+escape(r.note)+'</div></details>'+
   (r.state==='missing'?'<span role="status">'+escape(packMessage)+'</span>'+
    (preparing?'':button('download',r.id,'Tải gói offline qua Wi-Fi')):'')+
   (canRetry?button('retry',r.id,'Dịch lại offline'):'')+
   (showGoogleBtn?translateLink(r.note):'');
 }
 function update(){
  const byId=new Map([...records.values()].map(r=>[r.id,r]));
  document.querySelectorAll('[data-request-translation]').forEach(node=>{
   const r=byId.get(node.dataset.requestTranslation);
   if(r)node.innerHTML=body(r);
  });
 }
 function schedule(){if(!timer)timer=setTimeout(()=>{timer=null;void flush();},100);}
 function validItems(items,count){
  return Array.isArray(items)&&items.length===count&&new Set(items.map(i=>i?.id)).size===count&&
   items.every(i=>Number.isInteger(i?.id)&&i.id>=0&&i.id<count);
 }
 async function offlineBatch(batch){
  const result=await nativeRequest('translate',{notes:batch.map(r=>r.note)});
  const items=result.payload;
  if(result.status!=='ok'||!validItems(items,batch.length))throw Error('ML Kit unavailable');
  for(const item of items){
   const record=batch[item.id];
   if(item.status==='translated'&&typeof item.text==='string'&&item.text.trim()){
    Object.assign(record,{state:'done',text:item.text,local:true,needsReview:true});
   }else{
    record.state=['original','missing','unsupported'].includes(item.status)?item.status:'error';
   }
  }
 }
 async function flush(){
  if(busy||!native)return;
  const ready=[...records.values()].filter(r=>r.state==='pending');
  if(!ready.length)return;
  const batch=ready.slice(0,10);
  busy=true;batch.forEach(r=>{r.state='loading';});
  try{await offlineBatch(batch);}
  catch(_){batch.forEach(r=>r.state='error');}
  finally{busy=false;update();if([...records.values()].some(r=>r.state==='pending'))schedule();}
 }
 function render(note){
  note=String(note||'');if(!note.trim())return '';
  let r=records.get(note);
  if(!r){
   if(records.size>=500){
    const oldest=[...records].find(([,v])=>!['pending','loading'].includes(v.state));
    if(oldest)records.delete(oldest[0]);
   }
   const initState=!native?'web':(note.length>2000?'long':'pending');
   r={id:String(++next),note,state:initState};records.set(note,r);
  }
  if(r.state==='pending')schedule();
  return '<div data-request-translation="'+r.id+'" style="padding:10px;margin-bottom:12px;border:1px solid #b99b51;border-radius:10px;color:#ffebb0;font-size:12px;overflow-wrap:anywhere">'+body(r)+'</div>';
 }
 function packPanel(){
  return document.querySelector?.('[data-offline-translation-settings]');
 }
 function showPackStatus(message,complete=false){
  const panel=packPanel();
  if(!panel)return;
  const text=panel.querySelector('[data-offline-translation-status]');
  const download=panel.querySelector('[data-offline-translation-download]');
  text.textContent=message;
  download.disabled=!!preparing||complete;
 }
 async function refreshPackStatus(){
  try{
   const response=await nativeRequest('models');
   if(response.status!=='ok'||!Array.isArray(response.payload))return;
   const ready=new Set(response.payload);
   const missing=Object.entries(languageNames).filter(([key])=>!ready.has(key)).map(([,name])=>name);
   if(!missing.length)showPackStatus('Đã sẵn sàng dịch offline cả 9 ngôn ngữ.',true);
   else showPackStatus('Cần tải để dịch sang tiếng Việt: '+missing.join(', ')+'.');
  }catch(_){showPackStatus('Chưa kiểm tra được các gói đã tải.');}
 }
 function prepare(){
  if(!native||preparing)return;
  preparing=nativeRequest('prepare',{},20*60*1000);
  packMessage='Đang tải gói ngôn ngữ qua Wi-Fi…';
  showPackStatus(packMessage);
  update();
  void (async()=>{
   let state;
   try{state=(await preparing).status;}
   catch(_){state='unavailable';}
   finally{preparing=null;}
   if(state==='ok'){
    packMessage='';
    showPackStatus('Đã tải các gói ngôn ngữ.',true);
    for(const r of records.values())if(r.state==='missing')r.state='pending';
    schedule();
   }else{
    packMessage=state==='wifi'?'Kết nối Wi-Fi rồi bấm tải lại.':state==='busy'?
     'Thiết bị đang tải gói ở màn hình khác.':'Chưa tải xong các gói. Hãy thử lại khi có Wi-Fi.';
    showPackStatus(packMessage);
   }
   update();
  })();
 }
 document.addEventListener('click',event=>{
  const target=event.target;
  if(target.closest?.('[data-offline-translation-download],[data-request-download]')){prepare();return;}
  const retryBtn=target.closest?.('[data-request-retry]');
  if(!retryBtn||!native)return;
  const r=[...records.values()].find(x=>x.id===retryBtn.dataset.requestRetry);
  if(r&&['error','missing','unsupported'].includes(r.state)){r.state='pending';update();schedule();}
 });
 if(native){
  const init=()=>{
   const panel=packPanel();
   if(!panel)return;
   panel.hidden=false;
   void refreshPackStatus();
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
 }
 root.DolphinRequestTranslation={render};
})(window);
