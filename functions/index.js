'use strict';
const crypto=require('node:crypto');
const {initializeApp}=require('firebase-admin/app');
const {getDatabase}=require('firebase-admin/database');
const {onCall,HttpsError}=require('firebase-functions/v2/https');
initializeApp();
const opts={region:'asia-southeast1',maxInstances:20,timeoutSeconds:35};
const requireUid=req=>{if(!req.auth||!req.auth.uid)throw new HttpsError('unauthenticated','Vui lòng đăng nhập');return req.auth.uid;};

async function throttleStaffLink(uid, wait) {
 const ref=getDatabase().ref('tacticsRate/'+uid),now=Date.now();
 const result=await ref.transaction(value=>!value||now-(value.last||0)>=wait?{last:now}:undefined,undefined,false);
 if(!result.committed)throw new HttpsError('resource-exhausted','Thao tác quá nhanh');
}

/* Staff ID issuance / device enrolment — server enforced.
 * Deployment prerequisite: set STAFF_ADMIN_UIDS in Cloud Functions environment
 * to comma-separated Firebase Authentication UIDs of authorized managers.
 * Client-side Master flags / APK user-agent are NEVER authority here.
 */
const staffAdminIds=()=>new Set(String(process.env.STAFF_ADMIN_UIDS||'').split(',').map(x=>x.trim()).filter(Boolean));
function requireStaffAdmin(req){
 const uid=requireUid(req);
 if(!staffAdminIds().has(uid))throw new HttpsError('permission-denied','UID chưa được cấp quyền quản trị nhân sự');
 return uid;
}
const staffNames=require('./staff-name-policy.cjs');
const staffCodePattern=/^DOL-(?:[0-9]{4,6}|[A-F0-9]{10})$/;
const staffRoot=()=>getDatabase().ref('staffRegistry');
const staffTokenRoot=()=>getDatabase().ref('staffEnrollmentCodes');
exports.staffCreateProfile=onCall(opts,async req=>{
 requireStaffAdmin(req);
 const employeeId=String(req.data?.employeeId||'').trim().toUpperCase();
 const name=staffNames.normalize(req.data?.name);
 if(!staffCodePattern.test(employeeId)||!staffNames.valid(name))throw new HttpsError('invalid-argument','Mã nhân viên và họ tên dài hơn 6 ký tự là bắt buộc');
 let duplicate=false;
 const created=await staffRoot().transaction(registry=>{
  registry=registry||{};
  if(registry[employeeId])return;
  if(staffNames.nameConflict(registry,name)){duplicate=true;return;}
  return {...registry,[employeeId]:{employeeId,name,active:true,createdAt:Date.now()}};
 },undefined,false);
 if(!created.committed)throw new HttpsError('already-exists',duplicate?'Tên đã có hồ sơ nhân viên.':'Mã nhân viên đã được cấp');
 return {employeeId,name};
});
exports.staffIssueLinkCode=onCall(opts,async req=>{
 requireStaffAdmin(req);
 const employeeId=String(req.data?.employeeId||'').trim().toUpperCase();
 if(!staffCodePattern.test(employeeId))throw new HttpsError('invalid-argument','Mã nhân viên không hợp lệ');
 const snap=await staffRoot().child(employeeId).once('value'),profile=snap.val();
 if(!profile||!profile.active)throw new HttpsError('not-found','Không tìm thấy nhân viên đang hoạt động');
 const code=crypto.randomBytes(18).toString('hex').toUpperCase();
 const tokenHash=crypto.createHash('sha256').update(code).digest('hex');
 await staffTokenRoot().child(tokenHash).set({employeeId,issuedAt:Date.now(),expiresAt:Date.now()+10*60*1000});
 return {employeeId,name:profile.name,code,expiresInMinutes:10};
});
exports.staffClaimLinkCode=onCall(opts,async req=>{
 const uid=requireUid(req);
 const current=(await getDatabase().ref('staffIdentity/'+uid).once('value')).val();
 if(current?.employeeId){
  const pendingProfile=(await staffRoot().child(current.employeeId).once('value')).val();
  if(pendingProfile?.active&&pendingProfile.registrationSource==='self'&&pendingProfile.approved!==true)
   throw new HttpsError('permission-denied','Đang chờ quản lý duyệt. Không thể chuyển hoặc liên kết Staff ID khác.');
  const oldProfile=(await staffRoot().child(current.employeeId).once('value')).val();
  if(oldProfile?.rejected===true)
   throw new HttpsError('permission-denied','Đăng ký cũ đã bị từ chối. Hãy đăng ký mới trước khi liên kết thiết bị.');
 }
 if(current&&current.employeeId&&req.data?.replaceCurrent!==true)throw new HttpsError('failed-precondition','Thiết bị đã có hồ sơ. Hãy xác nhận chuyển hồ sơ trước khi nhập mã.');
 if(req.data?.replaceCurrent===true&&String(req.data.expectedEmployeeId||'')!==(current?.employeeId||''))
  throw new HttpsError('failed-precondition','Hồ sơ trên thiết bị vừa thay đổi. Hãy tải lại và xác nhận.');
 const code=String(req.data?.code||'').trim().toUpperCase();
 if(!/^[0-9A-F]{36}$/.test(code))throw new HttpsError('invalid-argument','Mã liên kết không hợp lệ');
 await throttleStaffLink(uid,2500);
 const tokenHash=crypto.createHash('sha256').update(code).digest('hex');
 const ref=staffTokenRoot().child(tokenHash);
 const result=await ref.transaction(v=>{
  // An uncached transaction starts with null even when the token exists.
  // Submit the null proposal so RTDB can retry against the server value.
  if(v===null)return null;
  if(req.data?.managerSession===true&&v.employeeId!=='DOL-0001')return;
  if(v.usedAt||!Number.isFinite(v.expiresAt)||v.expiresAt<=Date.now())return;
  return {...v,usedAt:Date.now(),claimedUid:uid};
 },undefined,false);
 const issued=result.committed?result.snapshot.val():null;
 if(!issued||issued.claimedUid!==uid)throw new HttpsError('failed-precondition','Mã hết hạn hoặc đã được sử dụng');
 const snap=await staffRoot().child(issued.employeeId).once('value'),profile=snap.val();
 if(!profile||!profile.active)throw new HttpsError('failed-precondition','Nhân viên không còn hoạt động');
 const verified=profile.registrationSource!=='self'||profile.approved===true;
 const linked=await getDatabase().ref('staffIdentity/'+uid).transaction(v=>{
  if(v===null&&current?.employeeId)return null;
  if((v?.employeeId||'')!==(current?.employeeId||''))return;
  return {employeeId:profile.employeeId,name:profile.name,verified,updatedAt:Date.now()};
 });
 if(!linked.committed||linked.snapshot.val()?.employeeId!==profile.employeeId)throw new HttpsError('failed-precondition','Thiết bị vừa được liên kết với hồ sơ khác.');
 return {employeeId:profile.employeeId,name:profile.name,verified,linked:true};
});
exports.staffGetIdentity=onCall(opts,async req=>{
 const uid=requireUid(req);
 const snap=await getDatabase().ref('staffIdentity/'+uid).once('value'),v=snap.val();
 if(!v||!v.employeeId)return {verified:false};
 const profile=(await staffRoot().child(v.employeeId).once('value')).val();
 if(!profile||!profile.active)return {
  verified:false,linked:false,rejected:profile?.registrationSource==='self'&&profile?.rejected===true,
  canRegisterAgain:profile?.registrationSource==='self'&&profile?.rejected===true
 };
 const registry=(await staffRoot().once('value')).val()||{};
 const requiresNameChange=staffNames.needsRename(registry,profile.employeeId);
 return {verified:!requiresNameChange&&(v.verified===true||profile.approved===true)&&(profile.registrationSource!=='self'||profile.approved===true),requiresNameChange,approved:profile.registrationSource!=='self'||profile.approved===true,linked:true,employeeId:profile.employeeId,name:profile.name,
  avatar:profile.avatar||'🐬',profileVersion:profile.profileVersion||0,department:profile.department||'',createdAt:profile.createdAt||null,
  registrationSource:profile.registrationSource||'manager'};
});

for(const [name,handler] of Object.entries(require('./staff-profile')))exports[name]=handler;
for(const [name,handler] of Object.entries(require('./staff-prestige')))if(!name.startsWith('_'))exports[name]=handler;
for(const [name,handler] of Object.entries(require('./staff-xp-reconcile')))if(!name.startsWith('_'))exports[name]=handler;
for(const [name,handler] of Object.entries(require('./staff-xp-live')))if(!name.startsWith('_'))exports[name]=handler;
for(const [name,handler] of Object.entries(require('./staff-xp-actions')))if(!name.startsWith('_'))exports[name]=handler;
Object.assign(exports,require('./staff-daily-sync'));
for(const [name,handler] of Object.entries(require('./staff-xp-rank-sync')))if(!name.startsWith('_'))exports[name]=handler;
for(const [name,handler] of Object.entries(require('./staff-manager-adjustments')))if(!name.startsWith('_'))exports[name]=handler;

// Manager background push (isolated from the Staff callable APIs).
for (const [name, handler] of Object.entries(require('./push'))) {
  if (!name.startsWith('_')) exports[name] = handler;
}

exports.guestAssignTable=require('./guest-table-sheet').guestAssignTable;

exports.guestSheetBridge=require('./guest-sheet-bridge').guestSheetBridge;

exports.guestSummarizeNotes=require('./guest-note-summary').guestSummarizeNotes;
