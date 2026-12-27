'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const vm=require('node:vm');

const scriptSrc=fs.readFileSync(path.join(__dirname,'../dolphin-request-translation.js'),'utf8');

function mount(native){
 const nodes=new Map(),listeners={};
 const window={};
 if(native)window.DolphinMLKit=native;
 const document={
  readyState:'complete',
  querySelector:()=>null,
  querySelectorAll:()=>[...nodes.values()],
  addEventListener:(type,fn)=>{listeners[type]=fn;}
 };
 const timers=[];
 vm.runInNewContext(scriptSrc,{window,document,setTimeout:fn=>{timers.push(fn);return 1;},clearTimeout:()=>{}});
 return {
  render:note=>{
   const html=window.DolphinRequestTranslation.render(note);
   const id=html.match(/data-request-translation="(\d+)"/)?.[1];
   const node={dataset:{requestTranslation:id},innerHTML:html};
   if(id)nodes.set(id,node);
   return {html,node,id};
  },
  flushTimers:async()=>{while(timers.length){timers.shift()();await Promise.resolve();await Promise.resolve();}},
  click:dataset=>{
   const target={closest:sel=>{
    if(sel.includes('data-request-download')&&dataset.requestDownload)return {dataset};
    if(sel.includes('data-request-retry')&&dataset.requestRetry)return {dataset};
    return null;
   }};
   listeners.click?.({target});
  }
 };
}

test('web/iPhone without DolphinMLKit shows original text and Google Translate button without calling AI',async()=>{
 const app=mount(null);
 const {html}=app.render('No ice please <script>x</script>');
 assert.match(html,/Nguyên văn khách gửi/);
 assert.match(html,/&lt;script&gt;x&lt;\/script&gt;/);
 assert.match(html,/data-request-google-translate/);
 assert.match(html,/translate\.google\.com\/\?sl=auto&amp;tl=vi&amp;text=/);
 assert.doesNotMatch(html,/Gemini|Dịch online/);
});

test('Android ML Kit translates offline including Thai and Russian, keeping original text',async()=>{
 const native={
  postMessage:raw=>{
   const msg=JSON.parse(raw);
   if(msg.operation==='translate'){
    native.onmessage({data:JSON.stringify({id:msg.id,status:'ok',payload:[
     {id:0,status:'translated',text:'Không lấy đá'},
     {id:1,status:'translated',text:'Thêm khăn giấy'}
    ]})});
   }
  }
 };
 const app=mount(native);
 const a=app.render('ไม่ใส่น้ำแข็ง');
 const b=app.render('Принесите салфетки');
 await app.flushTimers();
 assert.match(a.node.innerHTML,/Tiếng Việt · Dịch offline \(ML Kit\)/);
 assert.match(a.node.innerHTML,/Không lấy đá/);
 assert.match(a.node.innerHTML,/ไม่ใส่น้ำแข็ง/);
 assert.match(b.node.innerHTML,/Thêm khăn giấy/);
 assert.doesNotMatch(a.node.innerHTML,/Gemini/);
});

test('Android ML Kit missing pack shows Wi-Fi download, offline retry, and Google Translate fallback (no Gemini)',async()=>{
 let prepared=false;
 const native={
  postMessage:raw=>{
   const msg=JSON.parse(raw);
   if(msg.operation==='translate'){
    native.onmessage({data:JSON.stringify({id:msg.id,status:'ok',payload:[
     prepared?{id:0,status:'translated',text:'Không cay'}:{id:0,status:'missing'}
    ]})});
   }else if(msg.operation==='prepare'){
    prepared=true;
    native.onmessage({data:JSON.stringify({id:msg.id,status:'ok',payload:['en','ko','hi','ja','es','fr','zh','th','ru']})});
   }
  }
 };
 const app=mount(native);
 const a=app.render('안 맵게 해주세요');
 await app.flushTimers();
 assert.match(a.node.innerHTML,/Tải gói offline qua Wi-Fi/);
 assert.match(a.node.innerHTML,/Dịch lại offline/);
 assert.match(a.node.innerHTML,/data-request-google-translate/);
 assert.doesNotMatch(a.node.innerHTML,/Gemini/);
 app.click({requestDownload:a.id});
 await Promise.resolve();
 await app.flushTimers();
 assert.match(a.node.innerHTML,/Không cay/);
});

test('AndroidOrderTranslation.java includes Thai (th) and Russian (ru)',()=>{
 const java=fs.readFileSync(path.join(__dirname,'../android/AndroidOrderTranslation.java'),'utf8');
 assert.match(java,/"th",\s*"ru"/);
});
