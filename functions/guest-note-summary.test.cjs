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
  './guest-request-translation':{handle:async(req,auth,model)=>calls.push({kind:'translate-requests',req,model})},
 };
 vm.runInNewContext(source,{exports:module.exports,require:name=>deps[name]});
 return {handle:module.exports.guestSummarizeNotes,reads:()=>reads,calls};
}

test('legacy booking notes and nationalities stop before reading Firebase or calling Vertex',async()=>{
 const h=setup();
 for(const data of [{notes:['2 suất chay'],refresh:true},{task:'booking-notes'},{task:'nationalities',names:['Taiwann']},{task:'typo'}]){
  await assert.rejects(h.handle({auth:{uid:'staff'},data}),{code:'failed-precondition'});
 }
 assert.equal(h.reads(),0);
 assert.equal(h.calls.length,0);
});

test('outlet translation still requires an approved, active Staff ID',async()=>{
 const data={task:'translate-requests'},pending=setup({verified:false,approved:false}),inactive=setup({active:false});
 await assert.rejects(pending.handle({data}),{code:'unauthenticated'});
 await assert.rejects(pending.handle({auth:{uid:'staff'},data}),{code:'permission-denied'});
 await assert.rejects(inactive.handle({auth:{uid:'staff'},data}),{code:'permission-denied'});
 assert.equal(pending.calls.length+inactive.calls.length,0);
});

test('the deployed callable still dispatches outlet translation',async()=>{
 const h=setup();
 const translation={auth:{uid:'staff'},data:{task:'translate-requests',notes:['No peanuts']}};
 await h.handle(translation);
 assert.equal(h.reads(),2);
 assert.deepEqual(h.calls.map(({kind,req,model})=>[kind,req,model]),[
  ['translate-requests',translation,'gemini-3.5-flash'],
 ]);
});
