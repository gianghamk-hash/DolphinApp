'use strict';
const {getDatabase}=require('firebase-admin/database');
const {onCall,HttpsError}=require('firebase-functions/v2/https');
const engine=require('./staff-xp-engine.cjs');
const namePolicy=require('./staff-name-policy.cjs');
const opts={region:'asia-southeast1',maxInstances:5,timeoutSeconds:30};
const staffPattern=/^DOL-(?:[0-9]{4,6}|[A-F0-9]{10})$/;
const TEST_ADMIN_ID='DOL-0001'; // Dolphin Crew Club game sandbox; excluded from XP competitions.
function uid(req){if(!req.auth?.uid)throw new HttpsError('unauthenticated','Hãy đăng nhập');return req.auth.uid;}
function admins(){return new Set(String(process.env.STAFF_ADMIN_UIDS||'').split(',').map(x=>x.trim()).filter(Boolean));}
function isAdmin(req){return admins().has(uid(req));}
async function currentStaff(req){
 const identity=(await getDatabase().ref('staffIdentity/'+uid(req)).once('value')).val();
 const id=identity?.employeeId;
 if(!id||!staffPattern.test(id))throw new HttpsError('permission-denied','Cần liên kết Staff ID');
 const db=getDatabase(),p=(await db.ref('staffRegistry/'+id).once('value')).val();
 if(!p?.active)throw new HttpsError('permission-denied','Nhân viên không còn hoạt động');
 if(await namePolicy.liveNameCheck(db,p))throw new HttpsError('permission-denied','Cần cập nhật tên hợp lệ trước khi sử dụng hồ sơ.');
 return {id,profile:p,testAdmin:id===TEST_ADMIN_ID&&identity?.verified===true&&p.registrationSource!=='self'};
}
function cosmeticChoice(type,selected,level){
 const choices=engine.COSMETIC_CHOICES[type],fallback=type==='banner'?'default':'none';
 return typeof selected==='string'&&Object.hasOwn(choices,selected)&&level>=choices[selected]?selected:fallback;
}
function expose(p){
 const xp=Math.max(0,Number(p?.xp)||0),progress=engine.progress(xp);
 const level=progress.level,highestLevel=Math.min(100,Math.max(level,Number(p?.levelPeak)||1));
 const cosmetics=engine.currentCosmetics(p);
 return {employeeId:p.employeeId,name:p.name,avatar:cosmetics.avatar,
  level,highestLevel,levelPeak:highestLevel,rank:engine.rankForLevel(level),xp,
  autoStyleLevel:Number(p.autoStyleLevel)||0,nextLevelAt:level>=100?null:engine.xpForLevel(level+1),
  unlocked:[...engine.PERKS.filter(x=>level>=x.level).map(x=>x.id),...engine.COSMETIC_REWARDS.filter(x=>level>=x.level).map(x=>x.id)],
  rewardCatalog:engine.COSMETIC_REWARDS,perkCatalog:engine.PERKS,nextReward:engine.COSMETIC_REWARDS.find(x=>x.level>level)||null,
  ...cosmetics,rankingVisible:p.employeeId===TEST_ADMIN_ID?p.rankingVisible===true:true,
  showcase:Array.isArray(p.showcase)?p.showcase:[]};
}
function isApprovedProfile(p){
 return !!p?.active&&(p.registrationSource!=='self'||p.approved===true);
}
function rankableProfiles(registry){
 const entries=Object.entries(registry||{});
 const canonical=entries.filter(([key,p])=>staffPattern.test(key)&&p?.employeeId===key);
 const source=canonical.length?canonical:entries,used=new Set();
 return source.map(([,p])=>p).filter(p=>{
  if(!isApprovedProfile(p)||!staffPattern.test(p.employeeId)||!p.name||
     (p.employeeId===TEST_ADMIN_ID&&p.rankingVisible!==true)||used.has(p.employeeId))return false;
  if(namePolicy.needsRename(registry,p.employeeId))return false;
  used.add(p.employeeId);return true;
 });
}
function publicProfile(p){
 const xp=Math.max(0,Number(p.xp)||0),level=engine.levelForXP(xp);
 const highestLevel=Math.min(100,Math.max(level,Number(p.levelPeak)||1));
 return {employeeId:p.employeeId,name:p.name,xp,level,highestLevel,levelPeak:highestLevel,rank:engine.rankForLevel(level),...engine.currentCosmetics(p)};
}
function leaderboard(registry){
 return rankableProfiles(registry).map(publicProfile)
  .sort((a,b)=>b.level-a.level||b.xp-a.xp||a.employeeId.localeCompare(b.employeeId)).slice(0,25);
}
const emptyBoard=()=>({champion:null,leaderboard:[],revenue:[],work:[],legends:[],updatedAt:0});
async function readBoard(){
 const snapshot=await getDatabase().ref('staffPrestige/public').once('value');
 return {...emptyBoard(),...snapshot.val()};
}
async function publishBoard({registry,rankings,day,cutoff}){
 const db=getDatabase(),ref=db.ref('staffPrestige/public');
 const previous=(await ref.once('value')).val();
 if(previous?.publicationDay>=day)return {published:false};
 const board=leaderboard(registry),top=board[0];
 const champion=top?{...top,title:'Dolphin Emperor',tiedWith:board.filter(p=>p.xp===top.xp).map(p=>p.employeeId)}:null;
 if(top)await db.ref('staffPrestige/legends/'+top.employeeId).transaction(v=>v||{name:top.name,avatar:top.avatar,level:top.level,firstAt:cutoff});
 const [legends,milestone]=await Promise.all([
  db.ref('staffPrestige/legends').orderByChild('firstAt').limitToLast(25).once('value'),
  db.ref('staffPrestige/events/last').once('value')
 ]);
 const profiles=new Map(rankableProfiles(registry).map(p=>[p.employeeId,p]));
 const announcement=top&&previous?.champion?.employeeId!==top.employeeId
  ?{id:'champion-'+top.employeeId+'-'+day,type:'champion',name:top.name,level:top.level,text:'👑 '+top.name+' đã trở thành Dolphin Emperor!',at:cutoff}
  :milestone.val()||previous?.announcement||null;
 const current={...rankings,publicationDay:day,updatedAt:cutoff,levelRulesVersion:engine.LEVEL_RULES_VERSION,
  showAdminRanking:profiles.has(TEST_ADMIN_ID),champion,announcement,leaderboard:board,
  legends:Object.entries(legends.val()||{}).filter(([id])=>profiles.has(id))
   .map(([id,p])=>({...p,name:profiles.get(id).name})).sort((a,b)=>b.firstAt-a.firstAt)};
 const result=await ref.transaction(existing=>existing?.publicationDay>=day?undefined:current,undefined,false);
 return {published:result.committed};
}
exports.staffGetPrestige=onCall(opts,async req=>{
 uid(req);
 const expected=req.data?.waitForDay;
 if(typeof expected==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(expected)){
  const published=(await getDatabase().ref('staffPrestige/public/publicationDay').once('value')).val();
  if(!published||published<expected)return {pending:true};
 }
 return readBoard();
});
exports.staffGetMyProgress=onCall(opts,async req=>{
 const {profile,testAdmin}=await currentStaff(req);
 return {...expose(profile),testAdmin};
});
exports.staffSetShowcase=onCall(opts,async req=>{
 const {id}=await currentStaff(req);
 const ids=req.data?.showcase;
 if(!Array.isArray(ids)||ids.length>5||ids.some(x=>typeof x!=='string'||x.length>64)||new Set(ids).size!==ids.length)
  throw new HttpsError('invalid-argument','Tối đa 5 huy hiệu');
 const ref=getDatabase().ref('staffRegistry/'+id);
 const result=await ref.transaction(p=>!p?.active?undefined:{...p,showcase:ids,updatedAt:Date.now()});
 if(!result.committed)throw new HttpsError('failed-precondition','Hồ sơ không hợp lệ');
 return expose(result.snapshot.val());
});
const themeLevels=engine.THEME_LEVELS;
exports.staffSetPersonalStyle=onCall(opts,async req=>{
 const {id}=await currentStaff(req);
 const theme=String(req.data?.theme||'dark');
 const flame=req.data?.nameFlame===true;
 const selected={frame:req.data?.selectedFrame,avatarMotion:req.data?.selectedAvatarMotion,title:req.data?.selectedTitle,banner:req.data?.selectedBanner,gradient:req.data?.nameGradient,
  nameFx:req.data?.selectedNameFx,aura:req.data?.selectedAura,trail:req.data?.selectedTrail,cardFx:req.data?.selectedCardFx};
 for(const type of ['frame','avatarMotion','title','banner','nameFx','aura','trail','cardFx']){
  if(selected[type]!==undefined&&!Object.hasOwn(engine.COSMETIC_CHOICES[type],selected[type]))
   throw new HttpsError('invalid-argument','Phần thưởng không hợp lệ: '+type);
 }
 if(selected.gradient!==undefined&&typeof selected.gradient!=='boolean')
  throw new HttpsError('invalid-argument','Hiệu ứng tên không hợp lệ');
 if(!['dark','light','gray',...Object.keys(themeLevels)].includes(theme))
  throw new HttpsError('invalid-argument','Chủ đề không hợp lệ');
 const ref=getDatabase().ref('staffRegistry/'+id);
 const profile=(await ref.once('value')).val();
 if(!profile?.active)throw new HttpsError('failed-precondition','Hồ sơ không còn hoạt động');
 // Firebase RTDB may invoke its first speculative transaction with null.
 let firstUpdate=true;
 const result=await ref.transaction(v=>{
  const initial=firstUpdate;firstUpdate=false;
  const current=v===null&&initial?profile:v;
  if(!current?.active)return;
  const level=engine.levelForXP(Math.max(0,Number(current.xp)||0));
  if((themeLevels[theme]||1)>level||(flame&&level<3)||
    (selected.gradient===true&&level<45)||
    ['frame','avatarMotion','title','banner','nameFx','aura','trail','cardFx'].some(type=>selected[type]!==undefined&&engine.COSMETIC_CHOICES[type][selected[type]]>level))return;
  return {...engine.restrictLevelEffects(current),personalTheme:theme,nameFlame:flame,
    selectedFrame:selected.frame===undefined?cosmeticChoice('frame',current.selectedFrame,level):selected.frame,
    selectedAvatarMotion:selected.avatarMotion===undefined?cosmeticChoice('avatarMotion',current.selectedAvatarMotion,level):selected.avatarMotion,
    selectedTitle:selected.title===undefined?cosmeticChoice('title',current.selectedTitle,level):selected.title,
    selectedBanner:selected.banner===undefined?cosmeticChoice('banner',current.selectedBanner,level):selected.banner,
    selectedNameFx:selected.nameFx===undefined?cosmeticChoice('nameFx',current.selectedNameFx,level):selected.nameFx,
    selectedAura:selected.aura===undefined?cosmeticChoice('aura',current.selectedAura,level):selected.aura,
    selectedTrail:selected.trail===undefined?cosmeticChoice('trail',current.selectedTrail,level):selected.trail,
    selectedCardFx:selected.cardFx===undefined?cosmeticChoice('cardFx',current.selectedCardFx,level):selected.cardFx,
    nameGradient:selected.gradient===undefined?!!current.nameGradient&&level>=45:selected.gradient,updatedAt:Date.now()};
 },undefined,false);
 if(!result.committed){
  const latest=(await ref.once('value')).val();
  if(!latest?.active)throw new HttpsError('failed-precondition','Hồ sơ không còn hoạt động');
  const level=engine.levelForXP(Math.max(0,Number(latest.xp)||0));
  if((themeLevels[theme]||1)>level||(flame&&level<3)||(selected.gradient===true&&level<45)||
    ['frame','avatarMotion','title','banner','nameFx','aura','trail','cardFx'].some(type=>selected[type]!==undefined&&engine.COSMETIC_CHOICES[type][selected[type]]>level))
   throw new HttpsError('permission-denied','Phần thưởng chưa mở khóa ở Level '+level);
  throw new HttpsError('aborted','Giao dịch lưu giao diện bị gián đoạn. Hãy thử lại.');
 }
 return expose(result.snapshot.val());
});


/* Dolphin Crew Club is for fun only. DOL-0001 is a verified sandbox admin,
 * never a participant in the public XP league. No effect on orders or payroll.
 * This endpoint deliberately adjusts only the caller's own Staff ID.
 */
exports.staffAdjustOwnTestXP=onCall(opts,async req=>{
 const {id,profile,testAdmin}=await currentStaff(req);
 if(!testAdmin)throw new HttpsError('permission-denied','Chỉ Admin DOL-0001 được thử XP của chính mình.');
 const action=String(req.data?.action||'');
 const amount=req.data?.amount;
 if(!['add','reset','level'].includes(action)||
    (action==='add'&&(!Number.isSafeInteger(amount)||amount<1||amount>1000000))||
    (action==='level'&&(!Number.isInteger(amount)||amount<1||amount>engine.MAX_LEVEL))||
    (action==='reset'&&amount!==undefined))
  throw new HttpsError('invalid-argument','Chọn cộng 1–1.000.000 XP, Level 1–100 hoặc đặt lại XP.');
 const ref=getDatabase().ref('staffRegistry/'+id),now=Date.now();
 let firstUpdate=true;
 const result=await ref.transaction(value=>{
  const initial=firstUpdate;firstUpdate=false;
  const current=value===null&&initial?profile:value;
  if(!current?.active||current.employeeId!==TEST_ADMIN_ID||current.registrationSource==='self')return;
  const before=Math.max(0,Number(current.xp)||0);
  const xp=action==='reset'?0:action==='level'?engine.xpForLevel(amount):Math.min(engine.xpForLevel(engine.MAX_LEVEL),before+amount);
  if(!Number.isSafeInteger(xp)||xp>engine.xpForLevel(engine.MAX_LEVEL))return;
  const peak=action==='reset'?1:Math.max(Number(current.levelPeak)||1,engine.levelForXP(xp));
  const next={...current,xp,levelPeak:peak,
    ...(action==='reset'?{nameFlame:false,nameGradient:false,selectedFrame:'none',selectedAvatarMotion:'none',selectedTitle:'none',selectedBanner:'default',selectedNameFx:'none',selectedAura:'none',selectedTrail:'none',selectedCardFx:'none',personalTheme:'dark',showcase:[],autoStyleLevel:1,autoStyleVersion:1}:{}),
    testXPUpdatedAt:now,updatedAt:now};
  return action==='reset'?next:engine.equipOnLevelUp(current,next);
 },undefined,false);
 if(!result.committed){
  const latest=(await ref.once('value')).val();
  if(!latest?.active)throw new HttpsError('failed-precondition','Hồ sơ Admin không còn hoạt động.');
  throw new HttpsError('failed-precondition','Không ghi được XP thử nghiệm hoặc đã đạt XP tối đa.');
 }
 // The real-work ledger remains untouched. Resetting XP resets level/rewards,
 // but the same historical activity cannot be credited twice.
 return {...expose(result.snapshot.val()),testAdmin:true,mode:'sandbox'};
});

/* Admin-only reconciliation: sources must be verified externally, never trust client order payloads. */
async function awardVerifiedXP(req,data,options={}){
 // Trusted Firestore triggers may award XP without Manager approval; the browser cannot use this path.
 if(!options.trusted&&!isAdmin(req))throw new HttpsError('permission-denied','Chỉ quản lý được cấp điểm');
 const employeeId=String(data?.employeeId||'').toUpperCase();
 const eventId=String(data?.eventId||'');
 const source=String(data?.source||'');
 const amount=Number(data?.amount);
 if(!staffPattern.test(employeeId)||!/^[a-zA-Z0-9_.:-]{8,120}$/.test(eventId)||
  !['revenue','work','correction'].includes(source)||!Number.isFinite(amount)||
  Math.abs(amount)>1000000||Math.round(amount*100)!==amount*100)
  throw new HttpsError('invalid-argument','Sự kiện XP không hợp lệ');
 if(source!=='correction'&&amount<0)throw new HttpsError('invalid-argument','XP âm cần sự kiện điều chỉnh');
 const db=getDatabase();
 const recipient=options.recipient||(await db.ref('staffRegistry/'+employeeId).once('value')).val();
 if(!isApprovedProfile(recipient))throw new HttpsError('permission-denied','Chỉ hồ sơ đã duyệt mới được nhận XP.');
 const approvedBy=options.approvedBy||(options.trusted?'automatic-firestore-trigger':uid(req));
 if(!options.settle){
  const receipt=(await db.ref('staffXpLedger/'+employeeId+'/'+eventId).once('value')).val();
  if(receipt&&receipt.state!=='pending')return {duplicate:true,employeeId,eventId};
  return require('./staff-xp-actions')._queueAward({employeeId,eventId,source,amount},approvedBy);
 }
 const ref=db.ref('staffXpLedger/'+employeeId+'/'+eventId);
 const record={employeeId,eventId,source,amount,approvedBy,at:Date.now(),state:'pending'};
 const written=await ref.transaction(v=>v?undefined:record);
 const receipt=(await ref.once('value')).val();
 // Legacy receipts have no state and are already accounted for. New pending
 // receipts can be retried after a process crash at any point.
 if(!written.committed&&receipt?.state!=='pending')return {duplicate:true,employeeId,eventId};
 if(receipt.employeeId!==employeeId||receipt.source!==source||receipt.amount!==amount)
  throw new HttpsError('failed-precondition','Sự kiện XP không khớp biên nhận.');
 const profileRef=db.ref('staffRegistry/'+employeeId);
 let progress,applied=false;
 try{
  // RTDB transaction updater can receive an initial null even when this
  // profile exists in the server. Aborting on that transient cold-cache null
  // incorrectly reports an active profile as inactive and drops the XP award.
  const prefetched=recipient;
  if(!prefetched?.active)throw Error('Hồ sơ không còn hoạt động');
  let firstUpdate=true;
  const tx=await profileRef.transaction(v=>{
   applied=false;
   const initial=firstUpdate;
   firstUpdate=false;
   // Only the first speculative callback may use the just-read server state.
   // If a subsequent server update sees null (real deletion), abort safely.
   const current=v===null&&initial?prefetched:v;
   if(!current?.active)return;
   if(current.appliedXPEvents?.[eventId])return current;
   applied=true;
   const xp=Math.max(0,Number(((Number(current.xp)||0)+amount).toFixed(2)));
   return engine.equipOnLevelUp(current,{...current,xp,appliedXPEvents:{...current.appliedXPEvents,[eventId]:true},levelPeak:Math.max(Number(current.levelPeak)||1,engine.levelForXP(xp)),updatedAt:Date.now()});
  },undefined,false);
  if(!tx.committed){
   const latest=(await profileRef.once('value')).val();
   throw Error(latest?.active?'Không thể ghi XP do giao dịch dữ liệu bị gián đoạn':'Hồ sơ không còn hoạt động');
  }
  progress=expose(tx.snapshot.val());
  await ref.set({...receipt,state:'credited'});
  if(amount>0){
   const prev=engine.levelForXP(Math.max(0,Number((progress.xp-amount).toFixed(2))));
   if(Math.floor(progress.level/10)>Math.floor(prev/10)&&progress.level>=10){
    const milestone=Math.floor(progress.level/10)*10;
    await db.ref('staffPrestige/events/last').set({id:'milestone-'+employeeId+'-'+milestone,
      type:'level',name:progress.name,level:milestone,text:'🌟 '+progress.name+' đã đạt Level '+milestone+'!',at:Date.now()});
   }
  }
 }catch(e){throw new HttpsError('internal','Không thể cấp XP: '+e.message);}
 return {duplicate:!applied,...progress};
}
exports.staffGrantVerifiedXP=onCall(opts,req=>awardVerifiedXP(req,req.data));
exports.staffRebuildPrestige=onCall(opts,async req=>{
 if(!isAdmin(req))throw new HttpsError('permission-denied','Chỉ quản lý');
 return readBoard();
});
module.exports._leaderboard=leaderboard;
module.exports._awardVerifiedXP=awardVerifiedXP;
module.exports._rankableProfiles=rankableProfiles;
module.exports._publishBoard=publishBoard;

// Internal only: functions/index.js deliberately skips underscore-prefixed exports.
module.exports._awardTrustedLiveXP=(data,options={})=>awardVerifiedXP(null,data,{trusted:true,...options});


/* DOL-0001 is the sole authorized owner of its public leaderboard visibility.
   Defaults to hidden; never grant this permission using a client-supplied ID. */
exports.staffSetOwnRankingVisibility=onCall(opts,async req=>{
 const {id,testAdmin}=await currentStaff(req);
 if(id!==TEST_ADMIN_ID||!testAdmin)throw new HttpsError('permission-denied','Chỉ DOL-0001 đã xác minh được đổi chế độ xếp hạng.');
 if(typeof req.data?.visible!=='boolean')throw new HttpsError('invalid-argument','Trạng thái hiển thị không hợp lệ.');
 const ref=getDatabase().ref('staffRegistry/'+id),visible=req.data.visible;
 const result=await ref.transaction(p=>{
  if(p===null)return null;
  if(!p.active||p.employeeId!==TEST_ADMIN_ID)return;
  return {...p,rankingVisible:visible,updatedAt:Date.now()};
 },undefined,false);
 if(!result.committed||!result.snapshot.val()?.active)throw new HttpsError('failed-precondition','Không thể cập nhật hồ sơ quản lý.');
 return {visible,employeeId:id};
});

