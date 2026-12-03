'use strict';
const {getDatabase}=require('firebase-admin/database');
const {getFirestore}=require('firebase-admin/firestore');
const {onSchedule}=require('firebase-functions/v2/scheduler');
const {_settlePendingXP}=require('./staff-xp-actions');
const {_rankableProfiles,_publishBoard}=require('./staff-prestige');
const {_mondayVN}=require('./staff-manager-adjustments');
const {calculateRankings,staffResolver}=require('./staff-ranking-calculations.cjs');

const options={region:'asia-southeast1',timeZone:'Asia/Ho_Chi_Minh',
 timeoutSeconds:540,maxInstances:1,retryCount:3,minBackoffSeconds:60,maxRetrySeconds:3600};
const dayMs=86400000;
const vnDate=time=>new Date(time+7*3600000).toISOString().slice(0,10);
function scheduledCutoff(event){
 const cutoff=Date.parse(event.scheduleTime);
 if(!Number.isFinite(cutoff))throw Error('Invalid daily staff schedule time');
 return cutoff;
}
const sources={
 loungeTables:'lounge_tables',bunTables:'bun_tables',showTables:'show_tables',
 loungeOrders:'lounge_orders',bunOrders:'bun_orders',resOrders:'res_orders',
 loungeHistory:'lounge_history_sessions',bunHistory:'bun_history',
 resHistory:'res_history',showHistory:'show_history'
};
async function readSources(cutoff,week){
 const db=getFirestore();
 // Same five Vietnam calendar days as order-history.js, within this ranking week.
 const earliest=vnDate(cutoff-4*dayMs);
 const firstDate=earliest>week?earliest:week;
 const day=vnDate(cutoff);
 const entries=await Promise.all(Object.entries(sources).map(async ([key,path])=>{
  const collection=db.collection(path);
  const query=key.endsWith('History')?collection.where('date','>=',firstDate).where('date','<=',day):
   key.endsWith('Orders')?collection.where('status','==','completed'):collection;
  const result=await query.get();
  return [key,result.docs.map(doc=>doc.data())];
 }));
 return Object.fromEntries(entries);
}
exports.staffSettleDailyXP=onSchedule({...options,schedule:'0 0 * * *'},async event=>{
 const result=await _settlePendingXP(scheduledCutoff(event));
 console.info('[Daily staff XP]',result);
});
exports.staffPublishDailyRankings=onSchedule({...options,schedule:'0 12 * * *'},async event=>{
 const cutoff=scheduledCutoff(event),day=vnDate(cutoff),db=getDatabase();
 const boardDay=(await db.ref('staffPrestige/public/publicationDay').once('value')).val();
 if(boardDay>=day)return;
 const {week,weekStart}=_mondayVN(cutoff);
 const [registrySnap,deductions,sourceRows]=await Promise.all([
  db.ref('staffRegistry').once('value'),
  db.ref('staffRevenueScoreAdjustments/'+week).once('value'),
  readSources(cutoff,week)
 ]);
 const registry=registrySnap.val()||{};
 const rankings=calculateRankings({...sourceRows,weekStart,weekEnd:weekStart+7*dayMs,cutoff,
  revenueDeductions:deductions.val()||{}},staffResolver(_rankableProfiles(registry)));
 await _publishBoard({registry,rankings,day,cutoff});
});
