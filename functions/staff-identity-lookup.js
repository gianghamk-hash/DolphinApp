'use strict';
const {getDatabase}=require('firebase-admin/database');
const {onCall,HttpsError}=require('firebase-functions/v2/https');
const staffNames=require('./staff-name-policy.cjs');
const opts={region:'asia-southeast1',maxInstances:20,timeoutSeconds:35};
exports.staffGetIdentity=onCall(opts,async req=>{
 const uid=req.auth?.uid;
 if(!uid)throw new HttpsError('unauthenticated','Vui lòng đăng nhập');
 const db=getDatabase(),v=(await db.ref('staffIdentity/'+uid).once('value')).val();
 if(!v||!v.employeeId)return {verified:false};
 const profile=(await db.ref('staffRegistry/'+v.employeeId).once('value')).val();
 if(!profile||!profile.active)return {
  verified:false,linked:false,rejected:profile?.registrationSource==='self'&&profile?.rejected===true,
  canRegisterAgain:profile?.registrationSource==='self'&&profile?.rejected===true
 };
 const requiresNameChange=await staffNames.liveNameCheck(db,profile);
 return {verified:!requiresNameChange&&(v.verified===true||profile.approved===true)&&(profile.registrationSource!=='self'||profile.approved===true),requiresNameChange,approved:profile.registrationSource!=='self'||profile.approved===true,linked:true,employeeId:profile.employeeId,name:profile.name,
  avatar:profile.avatar||'🐬',profileVersion:profile.profileVersion||0,department:profile.department||'',createdAt:profile.createdAt||null,
  registrationSource:profile.registrationSource||'manager'};
});
