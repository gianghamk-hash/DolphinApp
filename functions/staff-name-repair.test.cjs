'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const names=require('./staff-name-policy.cjs');

function fixture({coldAborts=0}={}){
 const registry={
  'DOL-0006':{employeeId:'DOL-0006',name:'Đạt G',active:true,createdAt:2,xp:16302.5,levelPeak:4,revenue:900000},
  'DOL-0001':{employeeId:'DOL-0001',name:'Nguyễn Văn An',active:true,createdAt:1}
 };
 const identities={uid6:{employeeId:'DOL-0006',name:'Đạt G'}};
 const snap=v=>({val:()=>structuredClone(v)});
 let rateAccess=0,transactionAttempts=0,rootTransactions=0;
 const db={ref(path){
  if(path.startsWith('staffProfileRate/')){rateAccess++;throw Error('Unexpected profile throttle');}
  if(path==='staffRegistry')return {
   once:async()=>snap(registry),
   transaction:async()=>{rootTransactions++;throw Error('Root registry transaction forbidden for rename');},
   child:id=>({
    once:async()=>snap(registry[id]),
    transaction:async updater=>{
     transactionAttempts++;
     // Firebase may first call updater with a cold null local cache.
     const first=updater(null);
     if(coldAborts-->0)return {committed:false,snapshot:snap(registry[id])};
     const next=updater(structuredClone(registry[id]));
     if(next===undefined)return {committed:false,snapshot:snap(registry[id])};
     registry[id]=next;
     return {committed:true,snapshot:snap(next)};
    }
   })
  };
  if(path==='staffIdentity')return {once:async()=>snap(identities)};
  if(path.startsWith('staffIdentity/')){
   const id=path.slice('staffIdentity/'.length);
   return {once:async()=>snap(identities[id]),transaction:async updater=>{
    const next=updater(structuredClone(identities[id]));
    if(next!==undefined)identities[id]=next;
    return {committed:next!==undefined,snapshot:snap(identities[id])};
   }};
  }
  throw Error('Unexpected path: '+path);
 }};
 const exported={};
 const code=fs.readFileSync(require.resolve('./staff-profile.js'),'utf8');
 const fakeRequire=id=>{
  if(id==='node:crypto')return require('node:crypto');
  if(id==='./staff-name-policy.cjs')return names;
  if(id==='firebase-admin/database')return {getDatabase:()=>db};
  if(id==='firebase-functions/v2/https')return {onCall:(_opts,fn)=>fn,HttpsError:class HttpsError extends Error{constructor(code,message){super(message);this.code=code;}}};
  if(id==='./staff-avatar-catalog.json')return {'Lv.1':['🐬']};
  if(id==='./staff-prestige')return {_rebuildPrestige:async()=>{}};
  if(id==='./staff-xp-engine.cjs')return require('./staff-xp-engine.cjs');
  throw Error('Unexpected import: '+id);
 };
 vm.runInNewContext(code,{module:{exports:exported},exports:exported,require:fakeRequire,console,Date,Buffer,setTimeout,clearTimeout});
 return {repair:exported.staffRepairMyName,registry,identities,getRateAccess:()=>rateAccess,getTransactionAttempts:()=>transactionAttempts,getRootTransactions:()=>rootTransactions};
}

test('mandatory repair bypasses unrelated 1.5-second profile throttle and retains Staff ID and XP',async()=>{
 const f=fixture();
 const r=await f.repair({auth:{uid:'uid6'},data:{name:'Đỗ Thành Đạt'}});
 assert.equal(r.employeeId,'DOL-0006');
 assert.equal(r.name,'Đỗ Thành Đạt');
 assert.equal(f.getRateAccess(),0);
 assert.equal(f.registry['DOL-0006'].xp,16302.5);
 assert.equal(f.registry['DOL-0006'].revenue,900000);
 assert.equal(f.registry['DOL-0006'].levelPeak,4);
 assert.deepEqual(Array.from(f.registry['DOL-0006'].nameAliases),['Đạt G']);
 assert.equal(f.identities.uid6.name,'Đỗ Thành Đạt');
});
test('repeated repair after successful commit is idempotent',async()=>{
 const f=fixture(), req={auth:{uid:'uid6'},data:{name:'Đỗ Thành Đạt'}};
 await f.repair(req);
 const version=f.registry['DOL-0006'].profileVersion;
 const repeat=await f.repair(req);
 assert.equal(repeat.name,'Đỗ Thành Đạt');
 assert.equal(f.registry['DOL-0006'].profileVersion,version);
});
test('reject duplicate and arbitrary rename while preserving stored identity',async()=>{
 const f=fixture();
 await assert.rejects(()=>f.repair({auth:{uid:'uid6'},data:{name:'Nguyen Van An'}}),e=>e.code==='already-exists');
 assert.equal(f.registry['DOL-0006'].name,'Đạt G');
 await f.repair({auth:{uid:'uid6'},data:{name:'Đỗ Thành Đạt'}});
 await assert.rejects(()=>f.repair({auth:{uid:'uid6'},data:{name:'Đỗ Thành Đạt Mới'}}),e=>e.code==='failed-precondition');
 assert.equal(f.registry['DOL-0006'].name,'Đỗ Thành Đạt');
});

test('employee-only transaction avoids directory-wide contention and safely handles a cold cache',async()=>{
 const f=fixture();
 const r=await f.repair({auth:{uid:'uid6'},data:{name:'Đỗ Thành Đạt'}});
 assert.equal(r.employeeId,'DOL-0006');
 assert.equal(f.getTransactionAttempts(),1);
 assert.equal(f.getRootTransactions(),0);
 assert.equal(f.registry['DOL-0006'].xp,16302.5);
 assert.equal(f.registry['DOL-0006'].revenue,900000);
});
test('aborted employee transaction reports retry instead of false success',async()=>{
 const f=fixture({coldAborts:1});
 await assert.rejects(()=>f.repair({auth:{uid:'uid6'},data:{name:'Đỗ Thành Đạt'}}),e=>e.code==='unavailable');
 assert.equal(f.registry['DOL-0006'].name,'Đạt G');
});

test('the hot-path staff name index coalesces registry reads and detects a changed staff name',async()=>{
 const {liveNameCheck}=require('./staff-name-policy.cjs');
 const first={employeeId:'DOL-0001',name:'Nguyễn Văn Nam',active:true,createdAt:1};
 const second={employeeId:'DOL-0002',name:'Trần Văn Minh',active:true,createdAt:2};
 const registry={'DOL-0001':first,'DOL-0002':second};
 let reads=0;
 const db={ref:path=>{assert.equal(path,'staffRegistry');return {once:async()=>{reads++;return {val:()=>registry};}};}};
 assert.deepEqual(await Promise.all([liveNameCheck(db,first),liveNameCheck(db,second)]),[false,false]);
 assert.equal(await liveNameCheck(db,second),false);
 assert.equal(reads,1);
 second.name='Nguyen Van Nam';
 assert.equal(await liveNameCheck(db,second),true);
 assert.equal(reads,2);
 second.name='Đặng Văn Minh';
 assert.equal(await liveNameCheck(db,second),false);
 assert.equal(reads,3);
});
