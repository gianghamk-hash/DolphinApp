'use strict';

const {onCall,HttpsError}=require('firebase-functions/v2/https');
const {defineString}=require('firebase-functions/params');
const {getDatabase}=require('firebase-admin/database');
const {GoogleAuth}=require('google-auth-library');
const translation=require('./guest-request-translation');

const model=defineString('GUEST_NOTE_AI_MODEL',{default:'gemini-3.5-flash'});
const auth=new GoogleAuth({scopes:['https://www.googleapis.com/auth/cloud-platform']});

function effectiveModel(){
 const value=model.value();
 return /^(?:gemini-2\.5-flash(?:-lite)?|gemini-3\.1-flash-lite)$/.test(value)?'gemini-3.5-flash':value;
}

async function handle(req){
 if(!req.auth)throw new HttpsError('unauthenticated','Cần đăng nhập Staff ID.');
 const task=req.data?.task;
 if(task!=='translate-requests'){
  throw new HttpsError('failed-precondition','Quốc tịch và ghi chú booking được đọc trên thiết bị. Hãy tải lại Danh sách khách.');
 }
 const db=getDatabase();
 const identity=(await db.ref('staffIdentity/'+req.auth.uid).get()).val();
 const profile=identity?.employeeId?(await db.ref('staffRegistry/'+identity.employeeId).get()).val():null;
 if(!profile?.active||!(identity.verified===true||profile.approved===true)||(profile.registrationSource==='self'&&profile.approved!==true)){
  throw new HttpsError('permission-denied','Cần Staff ID đã được duyệt.');
 }
 return translation.handle(req,auth,effectiveModel(),HttpsError);
}

// Retain this deployed callable name for outlet request translation.
exports.guestSummarizeNotes=onCall({region:'asia-southeast1',timeoutSeconds:60,maxInstances:2,concurrency:4},handle);
