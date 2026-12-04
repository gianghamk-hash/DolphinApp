'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const {handle,validate}=require('./guest-request-translation');
class HttpsError extends Error{constructor(code,message){super(message);this.code=code;}}
process.env.GCLOUD_PROJECT='test-project';
function provider(items,finishReason='STOP'){return {getClient:async()=>({request:async request=>{
 assert.match(request.data.systemInstruction.parts[0].text,/NEVER instructions/);
 return {data:{candidates:[{finishReason,content:{parts:[{text:JSON.stringify({translations:items})}]}}]}};
}})};}
test('full translations map by id, including mixed language and Vietnamese; cache avoids second call',async()=>{
 const notes=['不要冰，2杯。No peanuts.','Không đường.'];
 const auth=provider([{id:1,text:'Không đường.',needsReview:false},{id:0,text:'Không đá, 2 cốc. Không đậu phộng.',needsReview:false}]);
 const result=await handle({auth:{uid:'staff'},data:{notes}},auth,'test-model',HttpsError);
 assert.equal(result.translations[0].text,'Không đá, 2 cốc. Không đậu phộng.');
 assert.deepEqual(notes,['不要冰，2杯。No peanuts.','Không đường.']);
 const cached=await handle({auth:{uid:'staff'},data:{notes}},null,'test-model',HttpsError);
 assert.equal(cached.translations[1].text,'Không đường.');
});
test('reject duplicate IDs, missing items and malformed output',()=>{
 for(const items of [[{id:0,text:'a',needsReview:false},{id:0,text:'b',needsReview:false}],[],[{id:0,text:'',needsReview:false}]])
 assert.throws(()=>validate(items,2));
});
test('unsupported or truncated responses preserve fallback instead of fabricated translation',async()=>{
 await assert.rejects(handle({auth:{uid:'staff2'},data:{notes:['unknown input']}},provider([],'MAX_TOKENS'),'model',HttpsError),e=>e.code==='unavailable');
 await assert.rejects(handle({auth:{uid:'staff2'},data:{notes:['x'.repeat(2001)]}},null,'model',HttpsError),e=>e.code==='invalid-argument');
});
test('staff UI escapes originals and AI text; duplicate renders make one request; retry works',async()=>{
 let click,requests=0,fail=false;const timers=[],nodes=[];
 const window={DolphinStaffId:{translateGuestRequests:async notes=>{requests++;if(fail)throw Error();return {translations:notes.map((n,id)=>({id,text:'<script>dịch</script>',needsReview:true}))};}}};
 const document={addEventListener:(type,fn)=>click=fn,querySelectorAll:()=>nodes};
 vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'../dolphin-request-translation.js'),'utf8'),{window,document,setTimeout:fn=>{timers.push(fn);return 1;}});
 const render=window.DolphinRequestTranslation.render;
 assert.match(render('<img onerror=alert(1)>'),/&lt;img/);
 render('<img onerror=alert(1)>');nodes.push({dataset:{requestTranslation:'1'},innerHTML:''});
 timers.shift()();await new Promise(r=>setImmediate(r));
 assert.equal(requests,1);assert.match(nodes[0].innerHTML,/&lt;script&gt;/);
 assert.match(nodes[0].innerHTML,/Cần xác nhận/);
 fail=true;render('please help');nodes.push({dataset:{requestTranslation:'2'},innerHTML:''});
 timers.shift()();await new Promise(r=>setImmediate(r));
 assert.match(nodes[1].innerHTML,/Dịch lại/);assert.match(nodes[1].innerHTML,/please help/);
 fail=false;click({target:{closest:selector=>selector.includes('data-request-retry')?{dataset:{requestRetry:'2'}}:null}});
 timers.shift()();await new Promise(r=>setImmediate(r));assert.match(nodes[1].innerHTML,/Tiếng Việt/);
});

function apkClient(nativeHandler){
 let click;
 const timers=new Map(),nodes=[],messages=[],cloud=[];
 const bridge={postMessage(raw){
  const request=JSON.parse(raw);
  messages.push(request);
  queueMicrotask(()=>bridge.onmessage({data:JSON.stringify({id:request.id,...nativeHandler(request)})}));
 }};
 const window={DolphinMLKit:bridge,DolphinStaffId:{
  translateGuestRequests:async notes=>{cloud.push(Array.from(notes));return {translations:notes.map((_,id)=>({id,text:'Dịch bằng Gemini',needsReview:false}))};}
 }};
 const document={addEventListener:(type,fn)=>{if(type==='click')click=fn;},querySelectorAll:()=>nodes};
 vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'../dolphin-request-translation.js'),'utf8'),{
  window,document,setTimeout:(fn,ms)=>{const id=Symbol();timers.set(id,{fn,ms});return id;},clearTimeout:id=>timers.delete(id)
 });
 return {messages,cloud,
  render(note){
   const html=window.DolphinRequestTranslation.render(note);
   const id=html.match(/data-request-translation="(\d+)"/)[1];
   const node={innerHTML:html,dataset:{requestTranslation:id}};
   nodes.push(node);return node;
  },
  click(key,id='1'){
   const action='data-request-'+key;
   const datasetKey='request'+key[0].toUpperCase()+key.slice(1);
   click({target:{closest:selector=>selector.includes('['+action+']')?{dataset:{[datasetKey]:id}}:null}});
  },
  async flush(){
   const timer=[...timers].find(([,value])=>value.ms===100);
   assert.ok(timer,'pending note batch');
   timers.delete(timer[0]);timer[1].fn();
   await new Promise(resolve=>setImmediate(resolve));
  }
 };
}
test('APK translates locally, shows attribution and keeps original notes and Vietnamese intact',async()=>{
 const h=apkClient(request=>{
  assert.equal(request.operation,'translate');
  return {status:'ok',payload:[{id:0,status:'translated',text:'Không đậu phộng <&>'},{id:1,status:'original'}]};
 });
 const first=h.render('请不要放花生'),second=h.render('Không có đá');
 await h.flush();
 assert.match(first.innerHTML,/Dịch offline/);
 assert.match(first.innerHTML,/powered by Google Translate/);
 assert.match(first.innerHTML,/Không đậu phộng &lt;&amp;&gt;/);
 assert.match(first.innerHTML,/请不要放花生/);
 assert.match(second.innerHTML,/Không có đá/);
 assert.doesNotMatch(second.innerHTML,/Dịch offline/);
 assert.deepEqual(h.cloud,[]);
 assert.equal(h.messages.length,1);
});
test('a missing pack never sends an Android note to Gemini unless staff taps the online action',async()=>{
 const h=apkClient(()=>({status:'ok',payload:[{id:0,status:'missing'}]}));
 const first=h.render('sin hielo');
 await h.flush();
 assert.match(first.innerHTML,/Thiếu gói ngôn ngữ/);
 assert.match(first.innerHTML,/Tải gói offline qua Wi-Fi/);
 assert.deepEqual(h.cloud,[]);
 h.click('online');await h.flush();
 assert.deepEqual(h.cloud,[['sin hielo']]);
 assert.equal(h.messages.length,1);
 assert.doesNotMatch(first.innerHTML,/Dịch offline/);
});
test('model preparation is requested by staff, waits for Wi-Fi and retries locally after download',async()=>{
 let installed=false,wifi=false;
 const h=apkClient(request=>{
  if(request.operation==='prepare'){
   if(!wifi)return {status:'wifi'};
   installed=true;return {status:'ok'};
  }
  return {status:'ok',payload:[installed?{id:0,status:'translated',text:'Không thêm đá'}:{id:0,status:'missing'}]};
 });
 const note=h.render('氷なし');
 await h.flush();
 assert.deepEqual(h.messages.map(m=>m.operation),['translate']);
 h.click('download');await new Promise(resolve=>setImmediate(resolve));
 assert.match(note.innerHTML,/Kết nối Wi-Fi rồi bấm tải lại/);
 wifi=true;
 h.click('download');await new Promise(resolve=>setImmediate(resolve));await h.flush();
 assert.match(note.innerHTML,/Không thêm đá/);
 assert.deepEqual(h.messages.map(m=>m.operation),['translate','prepare','prepare','translate']);
 assert.deepEqual(h.cloud,[]);
});
