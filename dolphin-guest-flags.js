/* Offline nationality matching. Artwork comes from the app's ISO flag atlas. */
(function(root){
 'use strict';
 const data=root.DolphinCountryData;
 const codes=Object.keys(data.names).sort();
 const flagIndex=new Map(codes.map((code,i)=>[code,i]));
 const prefix='dolphin-nationality-v1:';
 const records=new Map(),pendingLimit=200;
 const tidy=value=>String(value??'').normalize('NFKC').trim().replace(/\s+/g,' ');
 const keyFor=value=>tidy(value).toLocaleLowerCase('vi');
 const plain=value=>keyFor(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
 const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const names=new Map(codes.map(code=>[keyFor(data.names[code]),code]));
 const codeIsValid=code=>flagIndex.has(code);
 const learnable=label=>label.length>0&&label.length<=120&&/^[\p{L}\p{M}\p{N} .():'’‐‑–—-]+$/u.test(label)&&/\p{L}/u.test(label);
 const dayAt=now=>new Date(now+7*3600000).toISOString().slice(0,10);
 const general=new Set([
  'khong ro','chua ro','chua xac dinh','khach quoc te','quoc te','mixed','unknown','international',
  'chau au','chau a','chau phi','chau my','chau dai duong','europe','asia','africa','americas','oceania','eu'
 ]);
 function dictionary(label){
  const local=names.get(keyFor(label));
  if(local)return local;
  const cleaned=plain(label);
  const alias=Object.hasOwn(data.aliases,cleaned)?data.aliases[cleaned]:null;
  const iso=/^[a-z]{2}$/i.test(label)&&codeIsValid(cleaned)?cleaned:null;
  // Without accents or an explicit ISO prefix, MY/AO and similar shortcuts may mean another country.
  if(iso&&alias&&iso!==alias)return null;
  return iso||(codeIsValid(alias)?alias:null);
 }
 function rule(label){
  const explicit=label.match(/^(?:ISO(?:\s*3166(?:-1)?)?|mã quốc gia)\s*[:：]\s*([a-z]{2})$/i);
  if(explicit){
   const code=explicit[1].toLowerCase();
   return codeIsValid(code)?code:null;
  }
  const formatted=label
   .replace(/^(?:quốc tịch|quoc tich|nationality|nationalité|citizenship)\s*[:：]\s*/i,'')
   .replace(/^\(([^()]+)\)$/,'$1').replace(/^\[([^\[\]]+)\]$/,'$1')
   .replace(/[‐‑–—]/g,'-').replace(/^[A-Za-z](?:\.[A-Za-z]){1,2}\.?$/,value=>value.replace(/\./g,''))
   .replace(/\.$/,'');
  return formatted===label?null:dictionary(tidy(formatted));
 }
 function match(raw){
  const label=tidy(raw),key=keyFor(label);
  const exact=dictionary(label);
  if(exact)return {label,code:exact,source:'dictionary'};
  const stored=records.get(key);
  if(stored?.code)return {label,code:stored.code,source:stored.source};
  const automatic=rule(label);
  if(automatic)return {label,code:automatic,source:'rule'};
  return {label,code:null,source:'pending'};
 }
 function entries(raw){
  const single=match(raw);
  if(single.code)return [single];
  // First keep exact country names such as Trinidad & Tobago intact within a group.
  return String(raw??'').split(/[+,;/|\n]/)
   .flatMap(group=>{
    const whole=match(group);
    return whole.code?[whole]:group.split(/\s*(?:&|\s+và\s+|\s+and\s+)\s*/i).map(match);
   }).filter(entry=>entry.label);
 }
 function resolve(raw){
  const items=entries(raw);
  return {codes:[...new Set(items.map(item=>item.code).filter(codeIsValid))],unknown:!items.length||items.some(item=>!item.code)};
 }
 function flag(code){
  const i=flagIndex.get(code),title='Cờ '+data.names[code];
  const x=-(i%16)*18,y=-Math.floor(i/16)*14;
  return '<span class="guest-flag" role="img" aria-label="'+escape(title)+'" title="'+escape(title)+'" data-flag-code="'+code+'" style="--flag-x:'+x+'px;--flag-y:'+y+'px"></span>';
 }
 function icons(raw){
  const result=resolve(raw);
  return result.codes.map(flag).join('')+(result.unknown?'<span class="guest-flag-unknown" title="Chưa xác định quốc tịch" aria-label="Quốc tịch chưa xác định">?</span>':'');
 }
 function html(raw){
  return '<span class="guest-flags" data-guest-nationality="'+escape(raw)+'">'+icons(raw)+'</span> '+escape(raw);
 }
 function update(){
  document.querySelectorAll('[data-guest-nationality]').forEach(node=>node.innerHTML=icons(node.dataset.guestNationality));
 }
 function recordAt(key,value){
  try{
   const record=JSON.parse(value);
   if(record&&keyFor(record.label)===key&&learnable(record.label)&&/^\d{4}-\d{2}-\d{2}$/.test(record.day)&&
      ((record.source==='pending'&&record.code===null)||(['rule','staff'].includes(record.source)&&codeIsValid(record.code)))){
    return record;
   }
  }catch(_){}
  return null;
 }
 function restore(){
  try{
   const storage=root.localStorage;
   if(!storage)return;
   for(let i=0;i<storage.length;i++){
    const name=storage.key(i);
    if(!name?.startsWith(prefix))continue;
    const key=name.slice(prefix.length),record=recordAt(key,storage.getItem(name));
    if(record)records.set(key,record);
   }
  }catch(_){}
 }
 function writeRecord(record){
  const key=keyFor(record.label);
  if(record.source==='pending'&&!records.has(key)){
   const pending=[...records.values()].filter(item=>item.source==='pending');
   if(pending.length>=pendingLimit){
    pending.sort((a,b)=>a.day.localeCompare(b.day));
    deleteRecord(keyFor(pending[0].label));
   }
  }
  records.set(key,record);
  try{
   if(!root.localStorage)return false;
   root.localStorage.setItem(prefix+key,JSON.stringify(record));
   return true;
  }catch(_){return false;}
 }
 function deleteRecord(key){
  records.delete(key);
  try{root.localStorage?.removeItem(prefix+key);}catch(_){}
 }
 function observe(bookings,now=Date.now()){
  const day=dayAt(now);
  for(const booking of bookings)for(const item of entries(booking.nat)){
   if(!learnable(item.label)||item.source==='dictionary'||general.has(plain(item.label)))continue;
   const key=keyFor(item.label);
   if(records.get(key)?.day>=day)continue;
   let stored;
   try{stored=recordAt(key,root.localStorage?.getItem(prefix+key));}catch(_){}
   // A slow refresh in one tab must not replace a correction saved in another.
   if(stored)records.set(key,stored);
   if(stored?.day>=day)continue;
   const next=stored&&(stored.source==='staff'||item.source!=='rule')?stored:item;
   writeRecord({...next,day});
  }
 }
 function remember(key,code){
  const record=records.get(key);
  if(!record||record.source==='rule'||!codeIsValid(code))return null;
  return writeRecord({...record,code,source:'staff',day:dayAt(Date.now())});
 }
 function forget(key){
  const record=records.get(key);
  if(record?.source!=='staff')return false;
  writeRecord({...record,code:null,source:'pending'});
  return true;
 }
 const countries=codes.slice().sort((a,b)=>data.names[a].localeCompare(data.names[b],'vi'));
 let dialogReady=false;
 function renderLibrary(preferredKey){
  const label=document.getElementById('guestFlagLabel');
  const country=document.getElementById('guestFlagCountry');
  const previous=preferredKey||label.value;
  label.replaceChildren(new Option('Chọn tên quốc tịch',''));
  const pending=[...records.values()].filter(item=>item.source==='pending');
  const learned=[...records.values()].filter(item=>item.source!=='pending');
  for(const [group,items] of [['Chưa nhận diện',pending],['Đã lưu trên thiết bị',learned]]){
   if(!items.length)continue;
   const options=document.createElement('optgroup');
   options.label=group;
   items.sort((a,b)=>b.day.localeCompare(a.day)||a.label.localeCompare(b.label,'vi'))
    .forEach(item=>options.append(new Option(item.label,keyFor(item.label))));
   label.append(options);
  }
  label.value=records.has(previous)?previous:pending.length?keyFor(pending[0].label):'';
  country.value=records.get(label.value)?.code||'';
  document.getElementById('guestFlagCounts').textContent=learned.length+' cách gọi đã lưu · '+pending.length+' cần kiểm tra';
  renderSelection();
 }
 function renderSelection(){
  const record=records.get(document.getElementById('guestFlagLabel').value);
  const country=document.getElementById('guestFlagCountry');
  country.disabled=!record||record.source==='rule';
  document.getElementById('guestFlagSave').disabled=country.disabled||!codeIsValid(country.value);
  document.getElementById('guestFlagForget').hidden=record?.source!=='staff';
  document.getElementById('guestFlagPreview').innerHTML=codeIsValid(country.value)?flag(country.value):'';
 }
 function openLibrary(){
  const dialog=document.getElementById('guestFlagLibrary');
  if(!dialog)return;
  const label=document.getElementById('guestFlagLabel');
  const country=document.getElementById('guestFlagCountry');
  const status=document.getElementById('guestFlagLibraryStatus');
  if(!dialogReady){
   country.append(new Option('Chọn quốc gia hoặc vùng lãnh thổ',''));
   countries.forEach(code=>country.append(new Option(data.names[code]+' ('+code.toUpperCase()+')',code)));
   label.addEventListener('change',()=>{
    country.value=records.get(label.value)?.code||'';
    status.textContent='';
    renderSelection();
   });
   country.addEventListener('change',renderSelection);
   document.getElementById('guestFlagForm').addEventListener('submit',event=>{
    event.preventDefault();
    const result=remember(label.value,country.value);
    if(result===null)return;
    status.textContent=result?'Đã lưu cờ trên thiết bị này.':'Đã hiện cờ trong phiên này. Thiết bị chưa cho lưu.';
    update();
    renderLibrary(label.value);
   });
   document.getElementById('guestFlagForget').addEventListener('click',()=>{
    if(!forget(label.value))return;
    status.textContent='Đã gỡ cách gọi đã lưu.';
    update();
    renderLibrary(label.value);
   });
   document.getElementById('guestFlagClose').addEventListener('click',()=>dialog.close());
   dialogReady=true;
  }
  status.textContent='';
  renderLibrary();
  if(!dialog.open)dialog.showModal();
 }
 restore();
 // Direct visits to the Guest List also get the shared offline artwork cache.
 const serviceWorker=root.navigator?.serviceWorker;
 if(serviceWorker&&!serviceWorker.controller&&document.currentScript?.src){
  serviceWorker.register(new URL('service-worker.js',document.currentScript.src)).catch(()=>{});
 }
 root.addEventListener?.('storage',event=>{
  if(!event.key?.startsWith(prefix))return;
  const key=event.key.slice(prefix.length),record=recordAt(key,event.newValue);
  if(record)records.set(key,record);
  else records.delete(key);
  update();
  if(document.getElementById('guestFlagLibrary')?.open)renderLibrary();
 });
 root.DolphinGuestFlags={resolve,html,observe,openLibrary,remember,forget};
})(window);
