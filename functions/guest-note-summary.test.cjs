'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=fs.readFileSync(require.resolve('./guest-note-summary.js'),'utf8');

function setup({verified=true,approved=true,active=true}={}){
 let reads=0;
 const calls=[];
 class HttpsError extends Error{
  constructor(code,message){super(message);this.code=code;}
 }
 const module={exports:{}};
 const deps={
  'firebase-functions/v2/https':{onCall:(_,handler)=>handler,HttpsError},
  'firebase-functions/params':{defineString:()=>({value:()=> 'gemini-3.1-flash-lite'})},
  'firebase-admin/database':{getDatabase:()=>({
   ref:path=>({get:async()=>{
    reads++;
    return {val:()=>path.startsWith('staffIdentity')
     ?{employeeId:'DP1',verified}
     :{active,approved,registrationSource:'self'}};
   }}),
  })},
  'google-auth-library':{GoogleAuth:class{}},
  './guest-nationalities':{handle:async(req,auth,model)=>calls.push({kind:'nationalities',req,model})},
  './guest-request-translation':{handle:async(req,auth,model)=>calls.push({kind:'translate-requests',req,model})},
 };
 vm.runInNewContext(source,{exports:module.exports,require:name=>deps[name]});
 return {handle:module.exports.guestSummarizeNotes,reads:()=>reads,calls};
}

test('legacy booking-note calls are stopped before reading Firebase or calling Vertex',async()=>{
 const h=setup();
 for(const data of [{notes:['2 suất chay'],refresh:true},{task:'booking-notes'},{task:'typo'}]){
  await assert.rejects(h.handle({auth:{uid:'staff'},data}),{code:'failed-precondition'});
 }
 assert.equal(h.reads(),0);
 assert.equal(h.calls.length,0);
});

test('nationality and outlet translation require an approved active identity',async()=>{
 for(const task of ['nationalities','translate-requests']){
  const data={task},pending=setup({verified:false,approved:false}),inactive=setup({active:false});
  await assert.rejects(pending.handle({data}),{code:'unauthenticated'});
  await assert.rejects(pending.handle({auth:{uid:'staff'},data}),{code:'permission-denied'});
  await assert.rejects(inactive.handle({auth:{uid:'staff'},data}),{code:'permission-denied'});
  assert.equal(pending.calls.length+inactive.calls.length,0);
 }
});

test('the same deployed callable still dispatches nationalities and outlet translation separately',async()=>{
 const h=setup();
 const flags={auth:{uid:'staff'},data:{task:'nationalities',names:['Taiwann']}};
 const translation={auth:{uid:'staff'},data:{task:'translate-requests',notes:['No peanuts']}};
 await h.handle(flags);
 await h.handle(translation);
 assert.equal(h.reads(),4);
 assert.deepEqual(h.calls.map(({kind,req,model})=>[kind,req,model]),[
  ['nationalities',flags,'gemini-3.5-flash'],
  ['translate-requests',translation,'gemini-3.5-flash'],
 ]);
});
