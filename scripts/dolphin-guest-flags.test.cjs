'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const prefix='dolphin-nationality-v1:';

function setup(saved=new Map()){
 const writes=[],listeners=new Map(),window={
  get DolphinStaffId(){assert.fail('The offline flag reader must not use a cloud callable');},
  localStorage:{
   get length(){return saved.size;},key:i=>Array.from(saved.keys())[i],
   getItem:key=>saved.get(key)??null,setItem:(key,value)=>{writes.push(key);saved.set(key,value);},
   removeItem:key=>saved.delete(key)
  },
  addEventListener:(name,fn)=>listeners.set(name,fn)
 };
 const document={querySelectorAll:()=>[],getElementById:()=>null};
 const context={window,document,fetch(){assert.fail('The country resolver must not use the network');}};
 for(const f of ['dolphin-country-data.js','dolphin-guest-flags.js'])
  vm.runInNewContext(fs.readFileSync(path.join(root,f),'utf8'),context);
 return {api:window.DolphinGuestFlags,data:window.DolphinCountryData,saved,writes,listeners};
}
function flagCodes(api,label){return Array.from(api.resolve(label).codes);}

test('names, codes and mixed nationalities match the offline canon',()=>{
 const {api}=setup();
 for(const [label,expected] of [
  ['Ả Rập Xê Út',['sa']],['Ả Rập Xê-út',['sa']],['Ả RẬP XÊ ÚT',['sa']],['KSA',['sa']],
  ['Đài Loan',['tw']],['Đài',['tw']],['Mỹ + Trung Quốc',['us','cn']],['Việt Nam và Hàn Quốc',['vn','kr']],
  ['Taiwan / Việt Nam / Taiwan',['tw','vn']],['Indonesia',['id']],['NZ',['nz']],
  ['ISO: MY',['my']],['Mã quốc gia: AO',['ao']],['Áo',['at']],
  ['Trinidad & Tobago / Việt Nam',['tt','vn']]
 ]){
  assert.deepEqual(flagCodes(api,label),expected,label);
  assert.equal(api.resolve(label).unknown,false,label);
 }
 for(const label of ['Châu Âu','Khách quốc tế','MY','AO','France or Spain','__proto__','constructor']){
  assert.deepEqual(flagCodes(api,label),[],label);
  assert.equal(api.resolve(label).unknown,true,label);
 }
});

test('the atlas contains one position per original country and the image metadata is safe',()=>{
 const {api,data}=setup();
 const codes=Object.keys(data.names).sort();
 assert.equal(codes.length,249);
 const png=fs.readFileSync(path.join(root,'assets/flags/atlas-v1.png'));
 assert.equal(png.subarray(1,4).toString(),'PNG');
 assert.equal(png.readUInt32BE(16),576);
 assert.equal(png.readUInt32BE(20),448);
 for(const [index,code] of codes.entries()){
  assert.equal(fs.existsSync(path.join(root,'assets/flags',code+'.svg')),true,code);
  const html=api.html('ISO: '+code);
  assert.match(html,new RegExp('data-flag-code="'+code+'"'));
  assert.ok(html.includes('--flag-x:'+(-(index%16)*18)+'px;--flag-y:'+(-Math.floor(index/16)*14)+'px'),code);
 }
 assert.match(api.html('Đài Loan'),/role="img" aria-label="Cờ Đài Loan"/);
 assert.doesNotMatch(api.html('<img src=x onerror=alert(1)>'),/<img src=x/);
});

test('the daily pass learns only deterministic spellings and remembers unresolved labels for review',()=>{
 const {api,saved,writes}=setup();
 const today=Date.UTC(2026,11,3,1);
 const rows=[
  {nat:'Quốc tịch: Việt Nam',dietNoteRaw:'Dị ứng đậu phộng'},
  {nat:'Quốc tịch: Việt Nam'},
  {nat:'V.N.'},
  {nat:'Taiwann'},
  {nat:'Châu Âu'},
  {nat:'',noteRaw:'Bungalow 401'}
 ];
 api.observe(rows,today);
 assert.deepEqual(flagCodes(api,'QUỐC TỊCH: VIỆT NAM'),['vn']);
 assert.deepEqual(flagCodes(api,'V.N.'),['vn']);
 assert.deepEqual(flagCodes(api,'Taiwann'),[]);
 assert.deepEqual(writes,[prefix+'quốc tịch: việt nam',prefix+'v.n.',prefix+'taiwann']);
 const pending=JSON.parse(saved.get(prefix+'taiwann'));
 assert.equal(pending.source,'pending');
 assert.equal(pending.day,'2026-12-03');
 api.observe(rows,today+3600000);
 assert.equal(writes.length,3,'Sheet refreshes within a day do not write the same labels again');
 api.observe(rows,today+86400000);
 assert.equal(writes.length,6);
 assert.equal(JSON.parse(saved.get(prefix+'taiwann')).day,'2026-12-04');
});

test('staff confirmation survives reload and can be corrected or removed for a mixed booking',()=>{
 const {api,saved}=setup();
 api.observe([{nat:'Việt Nam + Taiwann'}]);
 assert.deepEqual(flagCodes(api,'Việt Nam + Taiwann'),['vn']);
 assert.equal(api.resolve('Việt Nam + Taiwann').unknown,true);
 assert.equal(api.remember('taiwann','../evil'),null);
 assert.equal(api.remember('taiwann','tw'),true);
 const reloaded=setup(saved).api;
 assert.deepEqual(flagCodes(reloaded,'Việt Nam + TAIWANN'),['vn','tw']);
 assert.equal(reloaded.resolve('Việt Nam + TAIWANN').unknown,false);
 assert.equal(reloaded.remember('taiwann','th'),true);
 assert.deepEqual(flagCodes(setup(saved).api,'Taiwann'),['th']);
 assert.equal(reloaded.forget('taiwann'),true);
 assert.deepEqual(flagCodes(setup(saved).api,'Việt Nam + Taiwann'),['vn']);
});

test('invalid saved records and candidate strings never select arbitrary images or become stored labels',()=>{
 const saved=new Map([[prefix+'taiwann',JSON.stringify({label:'Taiwann',day:'2026-12-03',source:'staff',code:'../evil'})]]);
 const {api,writes}=setup(saved);
 assert.deepEqual(flagCodes(api,'Taiwann'),[]);
 api.observe([{nat:'<img src=x onerror=alert(1)>'},{nat:'Quốc tế'}]);
 assert.deepEqual(writes,[]);
 assert.equal(api.remember('taiwann','tw'),null);
});

test('area summaries keep exact counts with images from the atlas and escape unsafe labels',()=>{
 const {api}=setup(),window={DolphinGuestFlags:api};
 const html=fs.readFileSync(path.join(root,'dolphin-guests.html'),'utf8');
 const fn=html.slice(html.indexOf('function nationalitySummary(A){'),html.indexOf('function viewOverview(L){'));
 const area={nationalities:{'Ả RẬP XÊ ÚT':2,'VIỆT NAM':6,'<script>':1}};
 const rendered=vm.runInNewContext(fn+';nationalitySummary(A)',{window,A:area,esc:s=>String(s).replace(/</g,'&lt;')});
 assert.match(rendered,/data-flag-code="sa"/);assert.match(rendered,/data-flag-code="vn"/);
 assert.match(rendered,/<dd>02<\/dd>/);assert.match(rendered,/<dd>06<\/dd>/);
 assert.doesNotMatch(rendered,/<script>/);assert.equal(area.nationalities['Ả RẬP XÊ ÚT'],2);
});


test('a daily scan with a stale in-memory queue preserves another tab’s staff confirmation',()=>{
 const first=setup();
 const now=Date.UTC(2026,11,3,1);
 first.api.observe([{nat:'Taiwann'}],now);
 const second=setup(first.saved);
 assert.equal(second.api.remember('taiwann','tw'),true);
 first.api.observe([{nat:'Taiwann'}],now+2*86400000);
 assert.deepEqual(flagCodes(first.api,'Taiwann'),['tw']);
 assert.equal(JSON.parse(first.saved.get(prefix+'taiwann')).source,'staff');
 assert.equal(second.api.forget('taiwann'),true);
 first.api.observe([{nat:'Taiwann'}],now+3*86400000);
 assert.deepEqual(flagCodes(first.api,'Taiwann'),[]);
});
