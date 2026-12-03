'use strict';
// Name policy is shared by registration, login, and legacy-name remediation.
// NFKC + case folding makes visually equivalent spacing/case/Unicode collide.
const normalize=name=>String(name||'').normalize('NFKC').trim().replace(/\s+/g,' ');
const key=name=>normalize(name).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[đĐ]/g,'d').toLowerCase();
const valid=name=>{const n=normalize(name);return n.length>=7&&n.length<=64&&!/[\u0000-\u001f<>]/.test(n);};
const approved=p=>p?.registrationSource!=='self'||p.approved===true;
const ordered=registry=>Object.values(registry||{}).filter(p=>p&&p.active&&p.employeeId)
 .sort((a,b)=>(Number(a.createdAt)||0)-(Number(b.createdAt)||0)||String(a.employeeId).localeCompare(String(b.employeeId)));
function nameConflict(registry,name,exceptId=''){
 const k=key(name);
 return Object.values(registry||{}).find(p=>p?.employeeId&&p.employeeId!==exceptId&&key(p.name)===k)||null;
}
function needsRename(registry,id){
 const p=registry?.[id];if(!p?.active)return false;
 if(!valid(p.name))return true;
 // Old duplicate names: retain the earliest account; others must rename.
 const first=ordered(registry).find(x=>key(x.name)===key(p.name));
 return !!first&&first.employeeId!==id;
}
// Staff mutations still validate names transactionally against the registry.
// Hot operational reads use a bounded, per-process index and refresh early
// for changed, missing or colliding names.
const indexes=new WeakMap();
const refreshMs=60000;
async function liveNameCheck(db,profile){
 const id=profile.employeeId;
 let entry=indexes.get(db);
 if(!entry||entry.loading||entry.until<=Date.now()||entry.names.get(id)!==profile.name||entry.rename.has(id)){
  if(!entry?.loading){
   entry={loading:(async()=>{
    const registry=(await db.ref('staffRegistry').once('value')).val()||{};
    const names=new Map(),rename=new Set(),owners=new Map();
    for(const staff of ordered(registry)){
     const nameKey=key(staff.name);
     if(!owners.has(nameKey))owners.set(nameKey,staff.employeeId);
    }
    for(const [employeeId,staff] of Object.entries(registry)){
     if(!staff?.active||staff.employeeId!==employeeId)continue;
     names.set(employeeId,staff.name);
     if(!valid(staff.name)||owners.get(key(staff.name))!==employeeId)rename.add(employeeId);
    }
    return {names,rename,until:Date.now()+refreshMs};
   })()};
   indexes.set(db,entry);
  }
  try{
   const loaded=await entry.loading;
   if(indexes.get(db)===entry)indexes.set(db,loaded);
   entry=loaded;
  }catch(error){if(indexes.get(db)===entry)indexes.delete(db);throw error;}
 }
 return entry.rename.has(id);
}
module.exports={normalize,key,valid,approved,ordered,nameConflict,needsRename,liveNameCheck};
