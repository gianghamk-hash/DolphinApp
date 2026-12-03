'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const engine=require('./staff-xp-engine.cjs');
const realCalc=require('./staff-ranking-calculations.cjs');
const cutoff='2026-12-04T05:00:00.000Z';
const staff={
 employeeId:'DOL-0002',name:'Nhân viên thử',nameAliases:['Tên cũ'],active:true,xp:engine.xpForLevel(80),
 avatar:'🐬',selectedNameFx:'galaxy',selectedFrame:'galaxy',selectedAvatarMotion:'galaxy',selectedAura:'galaxy',
 selectedTrail:'galaxy',selectedTitle:'galaxy',selectedBanner:'galaxy',selectedCardFx:'galaxy',personalTheme:'cosmic'
};
function fixture({publishedDay=null}={}){
 const jobs=[],settled=[],read=[],posted=[];
 const database={
  'staffPrestige/public/publicationDay':publishedDay,
  staffRegistry:{[staff.employeeId]:staff},
  'staffRevenueScoreAdjustments/2026-11-30':{[staff.employeeId]:{totalDeducted:50000}}
 };
 const collections={
  lounge_tables:[{openedByStaff:'Tên cũ',pax:2}],
  lounge_orders:[{status:'completed',completedBy:'Tên cũ',completedAt:Date.parse(cutoff)-1},
   {status:'completed',completedBy:'Tên cũ',completedAt:Date.parse(cutoff)}]
 };
 const dependency={
  'firebase-admin/database':{getDatabase:()=>({ref:path=>({once:async()=>({val:()=>database[path]})})})},
  'firebase-admin/firestore':{getFirestore:()=>({collection:path=>{
   const filters=[];
   const query={where:(...filter)=>{filters.push(filter);return query;},
    get:async()=>{read.push({path,filters});return {docs:(collections[path]||[]).map(row=>({data:()=>row}))};}};
   return query;
  }})},
  'firebase-functions/v2/scheduler':{onSchedule:(options,handler)=>{jobs.push(options);return handler;}},
  './staff-xp-actions':{_settlePendingXP:async time=>{settled.push(time);return {processed:1};}},
  './staff-prestige':{_rankableProfiles:registry=>Object.values(registry),_publishBoard:async args=>{posted.push(args);}},
  './staff-manager-adjustments':{_mondayVN:()=>({week:'2026-11-30',weekStart:Date.parse('2026-11-30T00:00:00+07:00')})},
  './staff-ranking-calculations.cjs':realCalc
 };
 const api={};
 vm.runInNewContext(fs.readFileSync(__dirname+'/staff-daily-sync.js','utf8'),{exports:api,console:{info(){}},require:name=>{
  assert.ok(dependency[name],name);return dependency[name];
 }});
 return {api,jobs,settled,read,posted};
}
test('midnight settlement uses the scheduled Vietnam cut-off even when the job starts late',async()=>{
 const h=fixture();
 assert.deepEqual(h.jobs.map(job=>[job.schedule,job.timeZone]),[['0 0 * * *','Asia/Ho_Chi_Minh'],['0 12 * * *','Asia/Ho_Chi_Minh']]);
 const midnight='2026-12-03T17:00:00Z';
 await h.api.staffSettleDailyXP({scheduleTime:midnight});
 assert.deepEqual(h.settled,[Date.parse(midnight)]);
 assert.equal(h.read.length,0);
});
test('noon reads operational data once and publishes scores with full equipped winner cosmetics',async()=>{
 const h=fixture();
 await h.api.staffPublishDailyRankings({scheduleTime:cutoff});
 assert.equal(h.read.length,10);
 assert.equal(h.read.filter(r=>r.filters.some(f=>f[0]==='status'&&f[2]==='completed')).length,3);
 assert.equal(h.read.filter(r=>r.filters.some(f=>f[0]==='date'&&f[2]==='2026-11-30')).length,4);
 const result=h.posted[0];
 assert.equal(result.day,'2026-12-04');
 assert.equal(result.rankings.revenue[0].rev,450000);
 assert.equal(result.rankings.work[0].points,0.25);
 assert.equal(result.rankings.stats.completed,1);
 for(const p of [result.rankings.revenue[0],result.rankings.work[0]]){
  for(const field of ['selectedFrame','selectedAvatarMotion','selectedAura','selectedTrail','selectedNameFx','selectedTitle','selectedBanner','selectedCardFx','personalTheme'])
   assert.equal(p[field],staff[field],field);
  assert.equal(p.avatar,staff.avatar);
  assert.equal(p.nameAliases,undefined);
 }
});
test('retries after a successful publication do not scan again or move the board backwards',async()=>{
 for(const publishedDay of ['2026-12-04','2026-12-05']){
  const h=fixture({publishedDay});
  await h.api.staffPublishDailyRankings({scheduleTime:cutoff});
  assert.equal(h.read.length,0);assert.equal(h.posted.length,0);
 }
});
