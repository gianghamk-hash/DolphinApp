'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const engine=require('./staff-xp-engine.cjs');
const realCalc=require('./staff-ranking-calculations.cjs');
const history=require('./staff-ranking-history.cjs');
const cutoff='2026-12-04T05:00:00.000Z';
const staff={
 employeeId:'DOL-0002',name:'Nhân viên thử',nameAliases:['Tên cũ'],active:true,xp:engine.xpForLevel(80),
 avatar:'🐬',selectedNameFx:'galaxy',selectedFrame:'galaxy',selectedAvatarMotion:'galaxy',selectedAura:'galaxy',
 selectedTrail:'galaxy',selectedTitle:'galaxy',selectedBanner:'galaxy',selectedCardFx:'galaxy',personalTheme:'cosmic'
};
function monday(time){
 const local=new Date(time+7*3600000),days=(local.getUTCDay()+6)%7;
 const monday=Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate()-days);
 return {week:new Date(monday).toISOString().slice(0,10),weekStart:monday-7*3600000};
}
function fixture({publishedDay=null}={}){
 const jobs=[],triggers=[],settled=[],read=[],posted=[];
 const database={
  'staffPrestige/public/publicationDay':publishedDay,
  'staffPrestige/weekly/2026-11-23/closedAt':Date.parse('2026-11-30T05:00:00Z'),
  staffRegistry:{[staff.employeeId]:staff},
  'staffRevenueScoreAdjustments/2026-11-30':{[staff.employeeId]:{totalDeducted:50000}}
 };
 const collections={
  lounge_tables:{L1:{openedByStaff:'Tên cũ',pax:2,updatedAt:Date.parse(cutoff)-5}},
  lounge_orders:{one:{status:'completed',completedBy:'Tên cũ',completedAt:Date.parse(cutoff)-1},
   two:{status:'completed',completedBy:'Tên cũ',completedAt:Date.parse(cutoff)}}
 };
 const store=path=>collections[path]||=(Object.create(null));
 const snapshot=(path,id,select)=>({id,exists:!!store(path)[id],
  data:()=>!select?store(path)[id]:Object.fromEntries(select.map(key=>[key,store(path)[id][key]])),ref:ref(path,id)});
 const ref=(path,id)=>({get:async()=>{read.push({path,id});return snapshot(path,id);},
  set:async row=>{store(path)[id]=row;},delete:()=>delete store(path)[id]});
 const db={collection:path=>{
  const filters=[];
  let projection;
  const query={where:(...filter)=>{filters.push(filter);return query;},select:(...keys)=>{projection=keys;return query;},
   doc:id=>ref(path,id),limit:()=>query,
   get:async()=>{read.push({path,filters,projection});return {docs:Object.entries(store(path))
    .filter(([,row])=>filters.every(([key,operator,value])=>operator==='=='?row[key]===value:operator==='>='?row[key]>=value:operator==='<='?row[key]<=value:row[key]<value))
    .map(([id])=>snapshot(path,id,projection&&!path.endsWith('_tables')?projection:null))};}};
  return query;
 },batch:()=>({delete:record=>record.delete(),commit:async()=>{}})};
 const dependency={
  'firebase-admin/database':{getDatabase:()=>({ref:path=>({once:async()=>({val:()=>database[path]}),
   transaction:async updater=>{database[path]=updater(database[path]);if(database[path]?.closedAt)database[path+'/closedAt']=database[path].closedAt;}})})},
  'firebase-admin/firestore':{getFirestore:()=>db},
  'firebase-functions/v2/firestore':{onDocumentCreated:(opts,handler)=>{triggers.push(opts.document);return handler;}},
  'firebase-functions/v2/scheduler':{onSchedule:(options,handler)=>{jobs.push(options);return handler;}},
  './staff-xp-actions':{_settlePendingXP:async time=>{settled.push(time);return {processed:1};}},
  './staff-prestige':{_rankableProfiles:registry=>Object.values(registry),_publishBoard:async args=>{
   assert.ok(settled.includes(args.cutoff),'the same cutoff is used to settle XP before publishing');
   posted.push(args);database['staffPrestige/public/publicationDay']=args.day;
  }},
  './staff-manager-adjustments':{_mondayVN:monday},
  './staff-ranking-calculations.cjs':realCalc,
  './staff-ranking-history.cjs':history
 };
 const api={};
 vm.runInNewContext(fs.readFileSync(__dirname+'/staff-daily-sync.js','utf8'),{exports:api,console,require:name=>{
  assert.ok(dependency[name],name);return dependency[name];
 }});
 return {api,db,database,collections,jobs,triggers,settled,read,posted,snapshot};
}
test('one Vietnam noon job settles personal XP before publishing the three boards',async()=>{
 const h=fixture();
 assert.deepEqual(h.jobs.map(job=>[job.schedule,job.timeZone]),[['0 12 * * *','Asia/Ho_Chi_Minh']]);
 assert.equal(h.triggers.length,4);
 await h.api.staffPublishDailyRankings({scheduleTime:cutoff});
 assert.deepEqual(h.settled,[Date.parse(cutoff)]);
 assert.equal(h.posted[0].day,'2026-12-04');
 assert.equal(h.read.filter(r=>r.filters?.some(f=>f[0]==='status'&&f[2]==='completed')).length,3);
 assert.equal(h.read.filter(r=>r.projection?.includes('date')).length,4);
 const rank=h.posted[0].rankings;
 assert.equal(rank.revenue[0].rev,450000);
 assert.equal(rank.work[0].points,0.25);
 for(const p of [rank.revenue[0],rank.work[0]]){
  for(const field of ['selectedFrame','selectedAvatarMotion','selectedAura','selectedTrail','selectedNameFx','selectedTitle','selectedBanner','selectedCardFx','personalTheme'])
   assert.equal(p[field],staff[field],field);
  assert.equal(p.avatar,staff.avatar);
  assert.equal(p.nameAliases,undefined);
 }
});
test('Sunday retains Monday and Tuesday scores after both original shift documents expire',async()=>{
 const h=fixture(),older={
  mon:{date:'2026-11-30',tables:{L6:{openedByStaff:'Tên cũ',pax:2,customerName:'Not retained'}},
   orders:[{recordId:'order-1',status:'completed',completedBy:'Tên cũ',completedTime:'21:00',requestNote:'Not retained'}]},
  tue:{date:'2026-12-01',tables:{L7:{openedByStaff:'Tên cũ',pax:1}}}
 };
 h.collections.lounge_history_sessions=older;
 for(const id of Object.keys(older))await h.api.staffKeepLoungeRankingArchive({data:h.snapshot('lounge_history_sessions',id)});
 assert.doesNotMatch(JSON.stringify(h.collections[history.archiveCollection]),/Not retained/);
 delete older.mon;delete older.tue;
 await h.api.staffPublishDailyRankings({scheduleTime:'2026-12-06T05:00:00Z'});
 assert.equal(h.posted[0].rankings.revenue[0].rev,1200000);
 assert.equal(h.posted[0].rankings.work[0].points,0.75);
 assert.ok(h.read.some(r=>r.path===history.archiveCollection&&r.filters?.[0][2]==='2026-11-30'));
});
test('Monday noon closes the prior week with Sunday evening and opens only the new Monday',async()=>{
 const h=fixture();
 h.collections.lounge_tables.L2={openedByStaff:'Tên cũ',pax:3,updatedAt:Date.parse('2026-12-07T10:00:00+07:00')};
 h.collections.lounge_history_sessions={last:{date:'2026-12-06',timestamp:Date.parse('2026-12-06T22:30:00+07:00'),
  orders:[{id:'last',status:'completed',completedBy:'Tên cũ',completedAt:Date.parse('2026-12-06T21:00:00+07:00')}]}};
 await h.api.staffPublishDailyRankings({scheduleTime:'2026-12-07T05:00:00Z'});
 const closed=h.database['staffPrestige/weekly/2026-11-30'];
 assert.equal(closed.work[0].points,0.75);
 assert.equal(closed.revenue[0].rev,450000);
 assert.equal(h.posted[0].rankings.revenue[0].rev,750000);
 assert.equal(h.posted[0].rankings.work.length,0);
 assert.ok(Object.values(h.collections[history.archiveCollection]).some(row=>row.date==='2026-12-06'),
  'the noon job backfills a still-retained archive when the trigger has not run');
});
test('a repeated daily run skips XP and source reads once the board is published',async()=>{
 for(const publishedDay of ['2026-12-04','2026-12-05']){
  const h=fixture({publishedDay});
  await h.api.staffPublishDailyRankings({scheduleTime:cutoff});
  assert.equal(h.read.length,0);assert.equal(h.posted.length,0);assert.equal(h.settled.length,0);
 }
});

test('durable verified rows survive live removal and later archives do not duplicate them',async()=>{
 const h=fixture(),at=Date.parse('2026-12-04T04:30:00Z');
 const tx={set:(ref,value)=>ref.set(value)};
 history.recordRanking(tx,h.db,'loungeHistory','sale','L9',{
  openedByStaffId:'DOL-0002',openedByStaff:'Tên cũ',pax:1,rankingOpenedAt:at,customerName:'Private'
 },at);
 history.recordRanking(tx,h.db,'resHistory','work','completed',{
  status:'completed',completedByStaffId:'DOL-0002',completedAt:at,requestNote:'Private'
 },at);
 const sheet=h.collections[history.archiveCollection];
 assert.equal(Object.values(sheet).length,2);
 assert.doesNotMatch(JSON.stringify(sheet),/Private/);
 h.collections.lounge_history_sessions={later:{date:'2026-12-04',timestamp:at+1,
  tables:{L9:{openedByStaff:'Tên cũ',pax:1,rankingOpenedAt:at}}}};
 h.collections.res_history={later:{date:'2026-12-04',timestamp:at+1,
  orders:[{id:'completed',status:'completed',completedByStaffId:'DOL-0002',completedAt:at}]}};
 await h.api.staffPublishDailyRankings({scheduleTime:cutoff});
 assert.equal(h.posted[0].rankings.revenue[0].rev,700000);
 assert.equal(h.posted[0].rankings.work[0].points,1.25);
});

test('sale revisions replace the earlier amount and later changes wait for the next noon',async()=>{
 const h=fixture(),at=Date.parse(cutoff)-5000;
 const tx={set:(ref,value)=>ref.set(value)};
 const row={openedByStaffId:'DOL-0002',openedByStaff:'Tên cũ',pax:1,rankingOpenedAt:at};
 history.recordRanking(tx,h.db,'loungeHistory','sale','L9',row,at);
 history.recordRanking(tx,h.db,'loungeHistory','sale','L9',{...row,pax:3},at+1000);
 history.recordRanking(tx,h.db,'loungeHistory','sale','L9',{...row,pax:3,paymentMethod:'FOC'},Date.parse(cutoff)+10);
 await h.api.staffPublishDailyRankings({scheduleTime:cutoff});
 assert.equal(h.posted[0].rankings.revenue[0].rev,1200000);
 await h.api.staffPublishDailyRankings({scheduleTime:'2026-12-05T05:00:00.000Z'});
 assert.equal(h.posted[1].rankings.revenue[0].rev,450000);
});
