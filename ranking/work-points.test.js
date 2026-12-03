const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync(require('node:path').join(__dirname,'index.html'),'utf8');
const start=src.indexOf('function vnDateToTimestamp('),end=src.indexOf('/* ════════ FIREBASE',start);
const funcs=src.slice(start,end)
 +src.slice(src.indexOf('function isExcludedFromRevenue('),src.indexOf('function renderRevenue(){'))
 +src.slice(src.indexOf('function parseStaffNames('),src.indexOf('function renderPoints(){'));
const state={weekStart:Date.UTC(2026,9,25,17),weekEnd:Date.UTC(2026,10,1,17),loungeTables:{},bunTables:{},showTables:{},loungeOrders:[],bunOrders:[],resOrders:[],loungeHistory:[],bunHistory:[],resHistory:[],showHistory:[]};
const context={state,TOP_N:10,PRICE_LOUNGE_PAX:250000,PRICE_BUNGALOW:2000000,PRICE_SHOW_BGL:2000000,PRICE_SHOW_VPS:1390000,PRICE_SHOW_BARVIEW:790000,EXCLUDE_PAYMENTS:['FOC','TA_UNPAID','KTOUR'],Date,Intl,Set,Object,Math,Number,String,console};vm.createContext(context);vm.runInContext(funcs,context);
test('new and old archived Lounge work orders count using existing formula',()=>{
 state.loungeOrders=[{status:'completed',completedAt:Date.UTC(2026,9,27),preparedBy:'A',completedBy:'A'}];
 state.loungeHistory=[{date:'2026-10-27',orders:[{status:'completed',completedTime:'12:30',preparedBy:'B',completedBy:'C'}]}];
 const rows=context.calcPoints();const points=Object.fromEntries(rows.map(x=>[x.name,x.points]));
 assert.equal(points.A,.25);assert.equal(points.B,.1);assert.equal(points.C,.25);
});
test('completedAt Firestore timestamp supported and out-of-week orders excluded',()=>{
 state.loungeOrders=[{status:'completed',completedAt:{seconds:Math.floor(Date.UTC(2026,9,28)/1000)},completedBy:'X'}, {status:'completed',completedAt:Date.UTC(2026,9,1),completedBy:'Y'}];state.loungeHistory=[];
 const p=context.calcPoints();assert.equal(p[0].name,'X');assert.equal(p.find(x=>x.name==='Y'),undefined);
});
test('missing date from active legacy Lounge order is not fabricated',()=>{
 state.loungeOrders=[{status:'completed',completedTime:'13:30',completedBy:'Legacy'}];state.loungeHistory=[];
 assert.equal(context.calcPoints().length,0);
});

test('Lounge and Bungalow/Restaurant use different scoring rules with shared names',()=>{
 state.loungeOrders=[
  {status:'completed',completedAt:Date.UTC(2026,9,27),preparedBy:'Lan',completedBy:'Lan'},
  {status:'completed',completedAt:Date.UTC(2026,9,27),preparedBy:'Minh',completedBy:'Lan'}
 ];
 state.bunOrders=[{status:'completed',completedAt:Date.UTC(2026,9,27),preparedBy:'Lan',completedBy:'Lan'}];
 state.resOrders=[{status:'completed',completedAt:Date.UTC(2026,9,27),preparedBy:'Nam',completedBy:'Lan'}];
 state.loungeHistory=[];
 const points=Object.fromEntries(context.calcPoints().map(x=>[x.name,x.points]));
 assert.equal(points.Lan,2.5); // .25 + .25 + 1 + 1
 assert.equal(points.Minh,.1);
 assert.equal(points.Nam,.5);
});
test('Lounge fractional points render with two decimals',()=>{
 const a=src.indexOf('function formatPoints('),b=src.indexOf('/* ════════ WEEK RANGE',a);
 vm.runInContext(src.slice(a,b),context);
 assert.equal(context.formatPoints(.25),'0,25');
 assert.equal(context.formatPoints(.1),'0,1');
});

test('sales merge case, spaces and equivalent Unicode names across outlets and archives',()=>{
 state.loungeTables={
  a:{openedByStaff:'Giang Đập Chai',pax:8},
  b:{openedByStaff:'  GIANG   ĐẬP CHAI  ',pax:4},
  other:{openedByStaff:'Giang Đẹp Chai',pax:1},
  excluded:{openedByStaff:'GIANG ĐẬP CHAI',pax:100,payment:'FOC'}
 };
 state.bunTables={a:{openedByStaff:'GIANG ĐẬP CHAI'.normalize('NFD')}};
 state.showTables={a:{seller:'giang đập chai',label:'VPS 1',service:{combo:'combo1'}}};
 state.loungeHistory=[{date:'2026-10-27',tables:{a:{openedByStaff:'Giang Đập Chai',pax:2}}}];
 state.bunHistory=[];
 const original=JSON.stringify(state);
 const rows=context.calcRevenue();
 assert.equal(rows.length,2);
 assert.equal(rows[0].name,'Giang Đập Chai');
 assert.equal(rows[0].rev,6890000);
 assert.equal(rows[0].cnt,5);
 assert.equal(rows[0].details.length,5);
 assert.equal(rows[1].name,'Giang Đẹp Chai');
 assert.equal(rows[1].rev,250000);
 assert.equal(JSON.stringify(state),original,'Source orders and names must remain untouched');
});

test('work merges casing across roles without counting one employee twice in an order',()=>{
 const completedAt=Date.UTC(2026,9,27);
 state.loungeOrders=[{status:'completed',completedAt,preparedBy:'GIANG  ĐẬP CHAI & Giang Đập Chai',completedBy:'giang đập chai'}];
 state.bunOrders=[{status:'completed',completedAt,preparedBy:'Giang Đập Chai',completedBy:'GIANG ĐẬP CHAI'}];
 state.resOrders=[];state.loungeHistory=[];state.bunHistory=[];state.resHistory=[];
 const rows=context.calcPoints();
 assert.equal(rows.length,1);
 assert.equal(rows[0].points,1.25);
 assert.equal(rows[0].both,2);
 assert.equal(rows[0].onlyComplete,0);
 assert.equal(rows[0].onlyPrepare,0);
});


test('Show revenue uses paid combo rather than BGL/VPS/Bar View seat type',()=>{
 state.loungeTables={};state.bunTables={};state.loungeHistory=[];state.bunHistory=[];
 state.showTables={
  paid:{seller:'Lan',payment:'Tiền mặt',label:'BGL 201',service:{combo:'singer1'}},
  wine:{seller:'Lan',payment:'Chuyển khoản',label:'VPS 1',service:{combo:'singer2'}},
  large:{seller:'Minh',payment:'Visa',label:'BAR VIEW 2',service:{combo:'singer3'}},
  foc:{seller:'Lan',payment:'FOC',label:'VPS 2',service:{combo:'combo1'}},
  unpaid:{seller:'Lan',payment:'TA_UNPAID',label:'VPS 3',service:{combo:'combo2'}},
  missing:{seller:'Nam',payment:'Tiền mặt',label:'BGL 202'},
  bogus:{seller:'Nam',payment:'Tiền mặt',label:'BGL 203',service:{combo:'unknown'}}
 };
 state.showHistory=[];
 const out=Object.fromEntries(context.calcRevenue().map(x=>[x.name,x]));
 assert.equal(out.Lan.rev,5370000);
 assert.equal(out.Lan.cnt,3);
 assert.equal(out.Minh.rev,3290000);
 assert.equal(out.Nam,undefined);
});
test('Show archive revenue counts only sessions within week and excludes FOC',()=>{
 state.loungeTables={};state.bunTables={};state.loungeHistory=[];state.bunHistory=[];state.showTables={};
 state.showHistory=[
  {date:'2026-10-27',shift:'Ca Tối',bookings:[
   {seller:'Lan',payment:'Visa',label:'BGL 201',service:{combo:'combo3'}},
   {seller:'Lan',payment:'FOC',label:'BGL 202',service:{combo:'combo2'}},
   {seller:'Minh',payment:'Chuyển khoản',label:'BAR VIEW 1',service:{combo:'singer3'}}
  ]},
  {date:'2026-10-20',shift:'Ca Tối',bookings:[
   {seller:'Lan',payment:'Visa',label:'BGL 201',service:{combo:'singer1'}}
  ]}
 ];
 const out=Object.fromEntries(context.calcRevenue().map(x=>[x.name,x]));
 assert.equal(out.Lan.rev,2000000);
 assert.equal(out.Minh.rev,3290000);
});


test('DOL-0006 Lounge sales follow Staff ID across a corrected nickname and archived session',()=>{
 const profile={employeeId:'DOL-0006',name:'Đặng Văn Đạt',avatar:'🐬',nameAliases:['Dat G']};
 context.window={
  DolphinAvatars:{profile:(name,id)=>{
   if(id)return id==='DOL-0006'?profile:null;
   return ['Dat G','Đặng Văn Đạt'].includes(String(name).trim())?profile:null;
  }},
  DolphinStaffId:{get:()=>({employeeId:'DOL-0003',verified:true})}
 };
 state.loungeTables={
  first:{openedByStaff:'Dat G',openedByStaffId:'DOL-0006',pax:3,paymentMethod:'TM'},
  second:{openedByStaff:'Đặng Văn Đạt',openedByStaffId:'DOL-0006',pax:2,paymentMethod:'TM'},
  excluded:{openedByStaff:'Dat G',openedByStaffId:'DOL-0006',pax:100,paymentMethod:'FOC'},
  invalid:{openedByStaff:'Đặng Văn Đạt',openedByStaffId:'DOL-9999',pax:20,paymentMethod:'TM'}
 };
 state.loungeHistory=[{date:'2026-10-27',tables:{
  archived:{openedByStaff:'Dat G',pax:1,paymentMethod:'TM'}
 }}];
 state.bunTables={};state.bunHistory=[];state.showTables={};state.showHistory=[];
 try{
  const rows=context.calcRevenue();
  assert.equal(rows.length,1);
  assert.equal(rows[0].employeeId,'DOL-0006');
  assert.equal(rows[0].name,'Đặng Văn Đạt');
  assert.equal(rows[0].rev,1500000); // 3 + 2 + 1 PAX; excludes FOC and mismatched ID.
  assert.equal(rows[0].cnt,3);
 }finally{delete context.window;}
});
test('excluded Lounge payments remain zero revenue even when valid Staff ID exists',()=>{
 context.window={DolphinAvatars:{profile:(name,id)=>id==='DOL-0006'
  ?{employeeId:'DOL-0006',name:'Đặng Văn Đạt',avatar:'🐬'}:null},
  DolphinStaffId:{get:()=>({employeeId:'DOL-0003',verified:true})}};
 state.loungeTables={
  foc:{openedByStaff:'Dat G',openedByStaffId:'DOL-0006',pax:5,paymentMethod:'FOC'},
  pending:{openedByStaff:'Dat G',openedByStaffId:'DOL-0006',pax:4,paymentMethod:'TA_UNPAID'},
  ktour:{openedByStaff:'Dat G',openedByStaffId:'DOL-0006',pax:3,paymentMethod:'KTOUR'}
 };
 state.loungeHistory=[];state.bunTables={};state.bunHistory=[];state.showTables={};state.showHistory=[];
 try{assert.equal(context.calcRevenue().length,0);}
 finally{delete context.window;}
});


test('verified weekly revenue deduction changes competition score without changing raw sales',()=>{
 const original={
  loungeTables:state.loungeTables,bunTables:state.bunTables,showTables:state.showTables,
  loungeHistory:state.loungeHistory,bunHistory:state.bunHistory,showHistory:state.showHistory,
  deductions:state.revenueDeductions
 };
 const profile={employeeId:'DOL-0006',name:'Đặng Văn Đạt',avatar:'🐬'};
 context.window={DolphinAvatars:{profile:(name,id)=>id==='DOL-0006'?profile:null},
  DolphinStaffId:{get:()=>({employeeId:'DOL-0003',verified:true})}};
 state.loungeTables={one:{openedByStaff:'Đặng Văn Đạt',openedByStaffId:'DOL-0006',pax:5,paymentMethod:'TM'}};
 state.loungeHistory=[];state.bunTables={};state.bunHistory=[];state.showTables={};state.showHistory=[];
 state.revenueDeductions={'DOL-0006':750000};
 const unchanged=JSON.stringify(state.loungeTables);
 try{
  const rows=context.calcRevenue();
  assert.equal(rows.length,1);
  assert.equal(rows[0].rawRevenue,1250000);
  assert.equal(rows[0].revenueDeduction,750000);
  assert.equal(rows[0].rev,500000);
  assert.equal(JSON.stringify(state.loungeTables),unchanged);
  state.revenueDeductions={'DOL-0006':2000000};
  assert.equal(context.calcRevenue().length,0,'A deduction never produces negative ranking revenue');
 }finally{
  delete context.window;
  state.loungeTables=original.loungeTables;state.bunTables=original.bunTables;state.showTables=original.showTables;
  state.loungeHistory=original.loungeHistory;state.bunHistory=original.bunHistory;state.showHistory=original.showHistory;
  state.revenueDeductions=original.deductions;
 }
});

test('revenue and work use the verified identities without loading any avatar directory',()=>{
 const {rankingIdentity}=require('../dolphin-avatars.js');
 const roster=[{employeeId:'DOL-0006',name:'Đặng Văn Đạt',nameAliases:['Dat G']}];
 context.window={
  DolphinPrestige:{getBoard:()=>({rankingRoster:roster})},
  DolphinAvatars:{rankingIdentity,profile:()=>null},
  DolphinStaffId:{get:()=>({employeeId:'DOL-0003',verified:true})}
 };
 const original={...state};
 state.loungeTables={
  verified:{openedByStaff:'Dat G',openedByStaffId:'DOL-0006',pax:3},
  other:{openedByStaff:'Dat G',openedByStaffId:'DOL-9999',pax:50},
 };
 state.loungeHistory=[];state.bunTables={};state.bunHistory=[];state.showTables={};state.showHistory=[];
 state.loungeOrders=[
  {status:'completed',completedAt:Date.UTC(2026,9,27),completedBy:'Dat G'},
  {status:'completed',completedAt:Date.UTC(2026,9,27),completedBy:'Unknown employee'},
 ];
 state.bunOrders=[];state.resOrders=[];state.resHistory=[];
 state.revenueDeductions={};
 try{
  const revenue=context.calcRevenue();
  assert.equal(revenue.length,1);
  assert.equal(revenue[0].employeeId,'DOL-0006');
  assert.equal(revenue[0].rev,750000);
  assert.deepEqual(Array.from(context.calcPoints(),row=>row.name),['Dat G']);
 }finally{
  delete context.window;
  Object.assign(state,original);
 }
});
