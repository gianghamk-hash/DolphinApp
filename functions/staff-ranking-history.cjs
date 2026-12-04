'use strict';
const {createHash}=require('node:crypto');

const archives={
 loungeHistory:'lounge_history_sessions',bunHistory:'bun_history',
 resHistory:'res_history',showHistory:'show_history'
};
const archiveCollection='dolphin_push_rank_archives';
const salesFields=['label','pax','openedByStaff','openedByStaffId','seller','sellerStaffId',
 'payment','paymentMethod','updatedAt','rankingOpenedAt','rankingRecordId'];
const workFields=['status','timestamp','completedAt','completedTime','preparedBy','preparedByStaffId','completedBy','completedByStaffId'];
const datePattern=/^\d{4}-\d{2}-\d{2}$/;
const dayMs=86400000;
const vnDate=time=>new Date(time+7*3600000).toISOString().slice(0,10);
function midnight(date){
 if(!datePattern.test(date||''))return 0;
 const time=Date.parse(date+'T00:00:00+07:00');
 return Number.isFinite(time)&&vnDate(time)===date?time:0;
}
function millis(value){
 if(typeof value==='number'&&Number.isFinite(value)&&value>0)return value;
 if(typeof value?.toMillis==='function')return value.toMillis();
 if(Number.isFinite(value?.seconds))return value.seconds*1000+Math.floor((value.nanoseconds||0)/1e6);
 return 0;
}
const timeFields=new Set(['timestamp','completedAt','updatedAt','rankingOpenedAt']);
function fields(value,keys){
 const result={};
 for(const key of keys){
  const field=value?.[key];
  if(timeFields.has(key)){const time=millis(field);if(time)result[key]=time;}
  else if(typeof field==='string')result[key]=field.slice(0,200);
  else if(Number.isFinite(field))result[key]=field;
 }
 return result;
}
function saleRow(table,id){
 if(!table||typeof table!=='object')return null;
 const result={...fields(table,salesFields),recordId:table.rankingRecordId||table.recordId||id||''};
 if(typeof table.service?.combo==='string')result.service={combo:table.service.combo.slice(0,32),savedAt:millis(table.service.savedAt),rankingSoldAt:millis(table.service.rankingSoldAt)};
 return result;
}
function orderRow(order,id){
 if(!order||order.status!=='completed')return null;
 return {...fields(order,workFields),recordId:order.recordId||id||order.id||''};
}
function compactArchive(source,id,raw){
 if(!raw||!midnight(raw.date))return null;
 const row={source,sourceId:id,date:raw.date,timestamp:millis(raw.timestamp)};
 if(source==='showHistory'){
  row.bookings=(Array.isArray(raw.bookings)?raw.bookings:[]).map(table=>saleRow(table,'')).filter(Boolean);
 }else{
  if(source!=='resHistory')row.tables=Object.entries(raw.tables||{}).map(([key,table])=>saleRow(table,key)).filter(Boolean);
  row.orders=(Array.isArray(raw.orders)?raw.orders:[]).map(order=>orderRow(order,'')).filter(Boolean);
 }
 return row;
}
const archiveId=(source,id)=>source+'-'+createHash('sha256').update(id).digest('hex');
async function saveArchive(db,source,doc){
 const raw=doc.data(),row=compactArchive(source,doc.id,raw);
 if(row)await db.collection(archiveCollection).doc(archiveId(source,doc.id)).set(row);
 return row;
}
// The verified order/booking mutation and its ranking contribution commit
// together. Keep revisions so a delayed noon run can honor the original cutoff.
function recordRanking(tx,db,source,action,id,row,recordedAt){
 const sale=action==='sale';
 const show=source==='showHistory';
 const value=sale?saleRow(row,id):orderRow(row,id);
 if(!value)return;
 const saleTime=show?millis(row.service?.rankingSoldAt)||millis(row.service?.savedAt):millis(row.rankingOpenedAt);
 const when=sale?saleTime||recordedAt:millis(row.completedAt)||recordedAt;
 const session={source,date:vnDate(when),timestamp:recordedAt};
 session[sale?(show?'bookings':'tables'):'orders']=[value];
 const eventId=archiveId('live-'+source,action+':'+id+':'+recordedAt);
 tx.set(db.collection(archiveCollection).doc(eventId),session);
}
async function readArchives(db,first,last,cutoff){
 const values=await db.collection(archiveCollection).where('date','>=',first).where('date','<=',last).get();
 const rows=new Map(values.docs.map(doc=>[doc.id,doc.data()]));
 // Backfill still-retained shifts on rollout and reconcile delayed archive triggers.
 // Read source metadata and fetch the complete document only for a missing copy.
 const backfillStart=vnDate(cutoff-4*dayMs);
 await Promise.all(Object.entries(archives).map(async ([source,path])=>{
  const raw=await db.collection(path).where('date','>=',first>backfillStart?first:backfillStart)
   .where('date','<=',last).select('date').get();
  await Promise.all(raw.docs.map(async doc=>{
   const key=archiveId(source,doc.id);
   if(rows.has(key))return;
   const full=await doc.ref.get();
   if(!full.exists)return;
   const row=await saveArchive(db,source,full);
   if(row)rows.set(key,row);
  }));
 }));
 const grouped=Object.fromEntries(Object.keys(archives).map(source=>[source,[]]));
 for(const row of rows.values())if(grouped[row.source])grouped[row.source].push(row);
 return grouped;
}
async function pruneArchives(db,cutoff){
 const oldest=vnDate(cutoff-21*dayMs);
 const page=await db.collection(archiveCollection).where('date','<',oldest).limit(400).get();
 if(!page.docs.length)return;
 const batch=db.batch();
 for(const doc of page.docs)batch.delete(doc.ref);
 await batch.commit();
}
module.exports={archives,archiveCollection,salesFields,workFields,dayMs,vnDate,midnight,millis,
 saleRow,orderRow,compactArchive,saveArchive,recordRanking,readArchives,pruneArchives};
