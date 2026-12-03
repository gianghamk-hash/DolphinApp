'use strict';
const {currentCosmetics}=require('./staff-xp-engine.cjs');
const {clean,names,tableValue}=require('./staff-xp-live-engine.cjs');
const TOP_COUNT=10;
const nameKey=name=>clean(name).toLocaleLowerCase('vi-VN');
function staffResolver(profiles){
 const byId=new Map(),byName=new Map();
 for(const profile of profiles){
  const person={employeeId:profile.employeeId,name:profile.name,...currentCosmetics(profile)};
  byId.set(profile.employeeId,person);
  for(const name of new Set([profile.name,...(Array.isArray(profile.nameAliases)?profile.nameAliases:[])].map(nameKey))){
   if(!name)continue;
   byName.set(name,byName.has(name)?null:person);
  }
 }
 return (name,id)=>id?byId.get(id):byName.get(nameKey(name));
}
function midnight(date){
 return /^\d{4}-\d{2}-\d{2}$/.test(date||'')?Date.parse(date+'T00:00:00+07:00'):0;
}
function completedAt(order,date){
 const raw=order.completedAt;
 if(typeof raw==='number'&&Number.isFinite(raw)&&raw>0)return raw;
 if(raw&&typeof raw.toMillis==='function')return raw.toMillis();
 if(raw&&Number.isFinite(raw.seconds))return raw.seconds*1000+Math.floor((raw.nanoseconds||0)/1e6);
 const day=midnight(date);
 if(!day)return 0;
 const time=String(order.completedTime||'').match(/^(\d{1,2}):(\d{2})/);
 return day+(time&&+time[1]<24&&+time[2]<60?(+time[1]*60+ +time[2])*60000:0);
}
function calculateRankings(state,resolve){
 const inWeek=time=>time>=state.weekStart&&time<state.weekEnd&&time<state.cutoff;
 const byRevenue=new Map(),byWork=new Map();
 const stats={lounge:0,bungalow:0,show:0,completed:0};
 function sale(area,kind,table){
  if(!table)return;
  stats[area]++;
  const show=area==='show';
  const profile=resolve(show?table.seller:table.openedByStaff,show?table.sellerStaffId:table.openedByStaffId);
  // Show's payment field takes priority for legacy archived bookings.
  const amount=tableValue(kind,show?{...table,paymentMethod:table.payment||table.paymentMethod}:table);
  if(!profile||amount<=0)return;
  const id=profile.employeeId;
  if(!byRevenue.has(id))byRevenue.set(id,{...profile,rawRevenue:0,cnt:0,details:[]});
  const row=byRevenue.get(id);
  row.rawRevenue+=amount;
  row.cnt++;
  if(row.details.length<3)row.details.push(show?String(table.service?.combo)+' · '+String(table.label||'').slice(0,64):area==='lounge'?'Lounge x'+Math.floor(amount/250000):'BGL');
 }
 function work(area,order,date){
  if(!order||order.status!=='completed'||!inWeek(completedAt(order,date)))return;
  stats.completed++;
  function actors(value,id){
   const list=names(value);
   // The preparing Staff ID belongs to the first preparer. Archived orders
   // can omit IDs, so resolve the remaining names only through unique aliases.
   const people=list.map((name,i)=>resolve(name,i===0?id:''));
   if(!list.length&&id)people.push(resolve('',id));
   return new Map(people.filter(Boolean).map(p=>[p.employeeId,p]));
  }
  const prepared=actors(order.preparedBy,order.preparedByStaffId);
  const completed=actors(order.completedBy,order.completedByStaffId);
  for(const [id,profile] of new Map([...prepared,...completed])){
   if(!byWork.has(id))byWork.set(id,{...profile,points:0,both:0,onlyComplete:0,onlyPrepare:0});
   const row=byWork.get(id),didPrepare=prepared.has(id),didComplete=completed.has(id);
   const lounge=area==='lounge';
   row.points+=didComplete?(lounge?0.25:1):(lounge?0.1:0.5);
   if(didPrepare&&didComplete)row.both++;
   else if(didComplete)row.onlyComplete++;
   else row.onlyPrepare++;
  }
 }
 for(const [area,kind,key] of [
  ['lounge','lounge_tables','lounge'],['bungalow','bun_tables','bun'],
  ['show','show_tables','show'],['restaurant',null,'res']
 ]){
  if(kind)for(const table of Object.values(state[key+'Tables']||{}))sale(area,kind,table);
  for(const order of state[key+'Orders']||[])work(area,order);
  for(const session of state[key+'History']||[]){
   if(!inWeek(midnight(session.date)))continue;
   if(kind){
    const tables=area==='show'?session.bookings:session.tables;
    for(const table of Object.values(tables||{}))sale(area,kind,table);
   }
   for(const order of session.orders||[])work(area,order,session.date);
  }
 }
 const revenue=[...byRevenue.values()].map(row=>{
  const deduction=state.revenueDeductions?.[row.employeeId]?.totalDeducted;
  const revenueDeduction=Number.isSafeInteger(deduction)&&deduction>0?deduction:0;
  return {...row,revenueDeduction,rev:Math.max(0,row.rawRevenue-revenueDeduction)};
 }).filter(row=>row.rev>0).sort((a,b)=>b.rev-a.rev||a.employeeId.localeCompare(b.employeeId)).slice(0,TOP_COUNT);
 const workRows=[...byWork.values()].map(row=>({...row,points:Number(row.points.toFixed(2))}))
  .sort((a,b)=>b.points-a.points||a.name.localeCompare(b.name,'vi')).slice(0,TOP_COUNT);
 return {revenue,work:workRows,stats,weekStart:state.weekStart,weekEnd:state.weekEnd};
}
module.exports={calculateRankings,staffResolver};
