/* Staff-only note presentation. The order always keeps the original text. */
(function(root){
 'use strict';
 const records=new Map();
 const chipStyle='margin-top:6px;margin-right:10px;text-decoration:underline';
 const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const languageNames={en:'Anh',ko:'Hàn',hi:'Hindi',ja:'Nhật',es:'Tây Ban Nha',fr:'Pháp',zh:'Trung'};
 const native=root.DolphinMLKit;
 const pending=new Map();
 let next=0,messageId=0,busy=false,timer=null,preparing=null,packMessage='';
 const brandUrl='https://appassets.androidplatform.net/assets/offline/google-translate-attribution.png';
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
   summary='<strong>Tiếng Việt · '+(r.local?'Dịch offline':'AI')+'</strong>'+
    '<div style="white-space:pre-wrap;overflow-wrap:anywhere">'+escape(r.text)+'</div>'+
    (r.local?'<a href="https://translate.google.com/" target="_blank" rel="noopener noreferrer" aria-label="Bản dịch do Google Translate cung cấp"><img src="'+escape(brandUrl)+'" alt="powered by Google Translate" style="display:inline-block;margin-top:4px;max-width:100%;background:white;padding:3px;border-radius:3px"></a>':'')+
    (r.needsReview?'<div>Cần xác nhận lại với khách: nội dung chưa rõ.</div>':'');
  }else if(r.state!=='original'){
   const status={
    error:'Chưa dịch được — xem nguyên văn bên dưới.',
    long:'Yêu cầu dài hơn 2.000 ký tự — xem nguyên văn.',
    missing:'Thiếu gói ngôn ngữ để dịch offline.',
    unsupported:'Chưa xác định được ngôn ngữ hoặc ngôn ngữ chưa hỗ trợ offline.'
   };
   summary='<div role="status">'+(status[r.state]||'Đang dịch sang tiếng Việt…')+'</div>';
  }
  const canRetry=['error','missing','unsupported'].includes(r.state);
  return summary+'<details open style="margin-top:6px"><summary>Nguyên văn khách gửi</summary><div style="white-space:pre-wrap;overflow-wrap:anywhere">'+escape(r.note)+'</div></details>'+
   (r.state==='missing'?'<span role="status">'+escape(packMessage)+'</span>'+
    (preparing?'':button('download',r.id,'Tải gói offline qua Wi-Fi')):'')+
   (canRetry?(native?button('online',r.id,'Dịch online bằng Gemini'):button('retry',r.id,'Dịch lại')):'');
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
 async function cloudBatch(batch){
  if(!root.DolphinStaffId?.translateGuestRequests)throw Error('Not ready');
  const result=await root.DolphinStaffId.translateGuestRequests(batch.map(r=>r.note));
  const items=result?.translations;
  if(!validItems(items,batch.length)||items.some(i=>typeof i.text!=='string'||!i.text.trim()||typeof i.needsReview!=='boolean'))
   throw Error('Invalid response');
  for(const item of items)Object.assign(batch[item.id],{state:'done',text:item.text,local:false,needsReview:item.needsReview});
 }
 async function flush(){
  if(busy)return;
  const ready=[...records.values()].filter(r=>r.state==='pending');
  if(!ready.length)return;
  const local=!!native&&!ready[0].online;
  const batch=ready.filter(r=>(!!native&&!r.online)===local).slice(0,10);
  busy=true;batch.forEach(r=>{r.state='loading';r.online=false;});
  try{await (local?offlineBatch(batch):cloudBatch(batch));}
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
   r={id:String(++next),note,state:note.length>2000?'long':'pending'};records.set(note,r);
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
   if(!missing.length)showPackStatus('Đã sẵn sàng dịch offline cả 7 ngôn ngữ.',true);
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
  const button=target.closest?.('[data-request-online],[data-request-retry]');
  if(!button)return;
  const online=button.dataset.requestOnline!==undefined;
  const r=[...records.values()].find(x=>x.id===(online?button.dataset.requestOnline:button.dataset.requestRetry));
  if(r&&['error','missing','unsupported'].includes(r.state)){r.online=online;r.state='pending';update();schedule();}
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
