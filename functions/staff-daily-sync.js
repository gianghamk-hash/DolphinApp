'use strict';
const {getDatabase}=require('firebase-admin/database');
const {getFirestore}=require('firebase-admin/firestore');
const {onDocumentCreated}=require('firebase-functions/v2/firestore');
const {onSchedule}=require('firebase-functions/v2/scheduler');
const {_settlePendingXP}=require('./staff-xp-actions');
const {_rankableProfiles,_publishBoard}=require('./staff-prestige');
const {_mondayVN}=require('./staff-manager-adjustments');
const {calculateRankings,staffResolver}=require('./staff-ranking-calculations.cjs');
const history=require('./staff-ranking-history.cjs');

const options={region:'asia-southeast1',timeZone:'Asia/Ho_Chi_Minh',
 timeoutSeconds:540,maxInstances:1,retryCount:3,minBackoffSeconds:60,maxRetrySeconds:3600};
const {dayMs,vnDate}=history;
function scheduledCutoff(event){
 const cutoff=Date.parse(event.scheduleTime);
 if(!Number.isFinite(cutoff))throw Error('Invalid daily staff schedule time');
 return cutoff;
}
const liveSources={
 loungeTables:'lounge_tables',bunTables:'bun_tables',showTables:'show_tables',
 loungeOrders:'lounge_orders',bunOrders:'bun_orders',resOrders:'res_orders'
};
const archiveFunctions={
 loungeHistory:'staffKeepLoungeRankingArchive',bunHistory:'staffKeepBungalowRankingArchive',
 resHistory:'staffKeepRestaurantRankingArchive',showHistory:'staffKeepShowRankingArchive'
};
for(const [key,path] of Object.entries(history.archives)){
 exports[archiveFunctions[key]]=onDocumentCreated({region:options.region,document:path+'/{session}',retry:true},
  event=>event.data?history.saveArchive(getFirestore(),key,event.data):null);
}
async function readLive(db){
 const entries=await Promise.all(Object.entries(liveSources).map(async ([key,path])=>{
  const collection=db.collection(path),orders=key.endsWith('Orders');
  const query=orders?collection.where('status','==','completed').select(...history.workFields):
   collection.select(...history.salesFields,'service.combo','service.savedAt','service.rankingSoldAt');
  const result=await query.get();
  const toRow=orders?history.orderRow:history.saleRow;
  return [key,result.docs.map(doc=>toRow(doc.data(),doc.id)).filter(Boolean)];
 }));
 return Object.fromEntries(entries);
}
exports.staffPublishDailyRankings=onSchedule({...options,schedule:'0 12 * * *'},async event=>{
 const cutoff=scheduledCutoff(event),day=vnDate(cutoff),db=getDatabase(),firestore=getFirestore();
 const boardDay=(await db.ref('staffPrestige/public/publicationDay').once('value')).val();
 if(boardDay>=day)return;
 // The Level board must reflect the same cut-off as personal XP. A retry
 // finishes outstanding receipts before publishing any of the three boards.
 const xp=await _settlePendingXP(cutoff);
 console.info('[Daily staff XP]',xp);
 const {week,weekStart}=_mondayVN(cutoff);
 const lastWeek=_mondayVN(weekStart-1);
 const closed=await db.ref('staffPrestige/weekly/'+lastWeek.week+'/closedAt').once('value');
 const previous=closed.val()?null:lastWeek;
 const deductionsFor=async key=>(await db.ref('staffRevenueScoreAdjustments/'+key).once('value')).val()||{};
 const [registrySnap,deductions,archiveRows,live,priorDeductions]=await Promise.all([
  db.ref('staffRegistry').once('value'),deductionsFor(week),
  history.readArchives(firestore,previous?.week||week,day,cutoff),readLive(firestore),
  previous?deductionsFor(previous.week):null
 ]);
 const registry=registrySnap.val()||{};
 const resolve=staffResolver(_rankableProfiles(registry));
 const sourceRows={...archiveRows,...live,observedAt:cutoff};
 const rankings=calculateRankings({...sourceRows,weekStart,weekEnd:weekStart+7*dayMs,cutoff,revenueDeductions:deductions},resolve);
 if(previous){
  const finished=calculateRankings({...sourceRows,weekStart:previous.weekStart,weekEnd:weekStart,cutoff:weekStart,
   revenueDeductions:priorDeductions},resolve);
  await db.ref('staffPrestige/weekly/'+previous.week).transaction(value=>value||{...finished,closedAt:cutoff});
 }
 await _publishBoard({registry,rankings,day,cutoff});
 console.info('[Daily rankings]',{day,week,records:Object.values(sourceRows).filter(Array.isArray).reduce((total,rows)=>total+rows.length,0)});
 try{await history.pruneArchives(firestore,cutoff);}
 catch(error){console.warn('[Ranking] Compact history cleanup deferred:',error.message);}
});
