'use strict';
const fs=require('node:fs'),path=require('node:path');
const ascension={
 'staff-prestige':['staffAdjustOwnTestXP','staffGetMyProgress','staffGetPrestige','staffSetPersonalStyle','staffSetShowcase','staffSetOwnRankingVisibility'],
 'staff-profile':['staffUpdateMyProfile','staffRenameManager','staffGetAvatarDirectory'],
 'staff-xp-actions':['staffRecordLiveAction']
};
const secure={
 'staff-identity-lookup':['staffGetIdentity'],
 'staff-prestige':[...ascension['staff-prestige'],'staffGrantVerifiedXP','staffRebuildPrestige'],
 'staff-profile':[...ascension['staff-profile'],'staffRepairMyName','staffApproveRegistration','staffRejectRegistration','staffDeleteEmployee'],
 'staff-xp-actions':ascension['staff-xp-actions'],
 'staff-xp-reconcile':['staffIsPrestigeAdmin','staffPreviewArchiveXP','staffApproveArchiveXP'],
 'staff-manager-adjustments':['staffManagerAdjustEmployee','staffManagerGetEmployeeAdjustments'],
 'staff-daily-sync':['staffPublishDailyRankings','staffKeepLoungeRankingArchive','staffKeepBungalowRankingArchive',
  'staffKeepRestaurantRankingArchive','staffKeepShowRankingArchive']
};
const mode=process.argv[2];
if(mode&&mode!=='--secure-xp')throw Error('Unknown staff deployment profile');
const modules=mode?secure:ascension;
const root=mode?'.firebase-staff-secure-xp':'.firebase-staff-ascension';
const out=path.resolve(root,'functions');
fs.mkdirSync(out,{recursive:true});
for(const file of fs.readdirSync('functions')){
 if(/\.(?:js|cjs|json)$/.test(file)&&!file.includes('.test.')&&file!=='index.js')fs.copyFileSync(path.join('functions',file),path.join(out,file));
}
const pkg=JSON.parse(fs.readFileSync('functions/package.json','utf8'));
pkg.main='index.js';delete pkg.scripts;
fs.writeFileSync(path.join(out,'package.json'),JSON.stringify(pkg,null,2));
let entry="'use strict';\nrequire('firebase-admin/app').initializeApp();\n";
for(const [mod,names] of Object.entries(modules))for(const name of names)entry+="exports."+name+"=require('./"+mod+"')."+name+";\n";
fs.writeFileSync(path.join(out,'index.js'),entry);
fs.writeFileSync(path.join(root,'firebase.json'),JSON.stringify({functions:{source:'functions',runtime:'nodejs22'}}));
fs.writeFileSync(path.join(root,'targets.txt'),Object.values(modules).flat().map(n=>'functions:'+n).join(','));
if(process.env.STAFF_ADMIN_UIDS){
 const ids=process.env.STAFF_ADMIN_UIDS;
 if(!/^[a-zA-Z0-9,_-]+$/.test(ids))throw Error('Invalid admin allowlist');
 fs.writeFileSync(path.join(out,'.env.dolphin-f6d67'),'STAFF_ADMIN_UIDS='+ids+'\nSTAFF_AUTO_XP_ENABLED=false\nSTAFF_SECURE_AUTO_XP_ENABLED=true\n',{mode:0o600});
}
console.log('Prepared '+Object.values(modules).flat().length+' staff endpoints; legacy XP remains disabled.');
