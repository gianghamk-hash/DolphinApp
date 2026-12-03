/* Dolphin Staff Prestige: public champion card, private progress and profile perks. */
(function(){
'use strict';
let api=null,connection=null,me=null,publicBoard=null,boardRequest=null,mineRequest=null;
let timer=null,attemptedDay='',retryAt=0,retryCount=0,activeEmployeeId='';
const retryDelays=[60000,120000,360000];
const statuses={};
const boardCacheKey='dolphin-daily-rankings-v1';
const dayMs=86400000;
const offsetToNoon=5*3600000; // 12:00 Vietnam is 05:00 UTC.
const publicationDay=now=>new Date(now-offsetToNoon).toISOString().slice(0,10);
function status(scope,state,message=''){
 statuses[scope]={scope,state,message};
 window.dispatchEvent(new CustomEvent('dolphin-prestige-status',{detail:statuses[scope]}));
}
function bounded(task){
 let timer;
 return Promise.race([task,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Hết thời gian kết nối. Vui lòng thử lại.')),15000);})]).finally(()=>clearTimeout(timer));
}
function failed(scope,error){
 console.warn('[Prestige] chưa lấy được dữ liệu',error.message);
 status(scope,'error','Chưa tải được dữ liệu từ máy chủ. Vui lòng thử lại sau.');
}
async function openConnection(){
 if(api)return api;
 // Share Staff ID auth state, never independently mint a second anonymous UID.
 if(window.DolphinStaffId?.ready)await window.DolphinStaffId.ready();
 const [fb,au,fn]=await Promise.all([
  import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js'),
  import('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js'),
  import('https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js')]);
 const cfg={apiKey:'AIzaSyAtBNp9WBnyIkCiVjXfUpjH2d7-9dbg-JQ',authDomain:'dolphin-f6d67.firebaseapp.com',projectId:'dolphin-f6d67'};
 let app;try{app=fb.getApp('staff-identity-app');}catch(e){app=fb.initializeApp(cfg,'staff-identity-app');}
 const auth=au.getAuth(app);if(auth.authStateReady)await auth.authStateReady();
 if(!auth.currentUser)await au.signInAnonymously(auth);
 const functions=fn.getFunctions(app,'asia-southeast1');api=(name,payload)=>fn.httpsCallable(functions,name)(payload||{}).then(r=>r.data);return api;
}
function connect(){
 if(!connection)connection=bounded(openConnection()).finally(()=>{connection=null;});
 return connection;
}
function injectStyle(){
 if(document.getElementById('prestige-style'))return;
 const style=document.createElement('style');style.id='prestige-style';
 style.textContent=`
.onflame{color:#ffd36b!important;text-shadow:0 0 5px #fabe44,0 0 12px #ff9f1c,0 0 22px #ee5b19;animation:onflame 2.4s ease-in-out infinite alternate}
.onflame.advanced{animation-duration:1.5s}
@keyframes onflame{from{text-shadow:0 0 5px #ffd36b,0 0 10px #ffa51f}to{text-shadow:0 0 9px #fff2aa,0 0 18px #ff9f1c,0 0 25px #e85017}}
@media(prefers-reduced-motion:reduce){.onflame{animation:none}}
`;document.head.appendChild(style);
}
function adoptBoard(board){
 if(!board||publicBoard===board)return;
 if(publicBoard?.publicationDay&&(!board.publicationDay||publicBoard.publicationDay>board.publicationDay))return;
 publicBoard=board;
 window.dispatchEvent(new CustomEvent('dolphin-prestige-updated',{detail:board}));
 status('board','ready');
}
function cachedBoard(){
 try{return JSON.parse(localStorage.getItem(boardCacheKey)||'null');}catch(_){return null;}
}
function loadBoard({force=false}={}){
 if(boardRequest)return boardRequest;
 const day=publicationDay(Date.now()),cached=cachedBoard();
 if(cached?.publicationDay&&cached.publicationDay!==publicBoard?.publicationDay)adoptBoard(cached);
 if(publicBoard?.publicationDay===day||(!force&&attemptedDay===day))return Promise.resolve(publicBoard);
 retryCount=attemptedDay===day?retryCount+1:0;
 attemptedDay=day;
 retryAt=Date.now()+(retryDelays[retryCount]||0);
 status('board','loading');
 boardRequest=(async()=>{
  try{
   const call=await connect();
   const board=await bounded(call('staffGetPrestige',publicBoard?.publicationDay?{waitForDay:day}:undefined));
   if(board?.pending){status('board','ready');return publicBoard;}
   if(board?.publicationDay){
    try{localStorage.setItem(boardCacheKey,JSON.stringify(board));}catch(_){}
   }
   adoptBoard(board);
  }catch(e){failed('board',e);}
  finally{boardRequest=null;}
  return publicBoard;
 })();
 return boardRequest;
}
function setMine(value){
 me=value;
 if(me?.personalTheme){
  try{
   if(localStorage.getItem('dolphin_personal_theme')!==me.personalTheme){
    localStorage.setItem('dolphin_personal_theme',me.personalTheme);
    window.ThemeSystem?.setTheme(me.personalTheme);
   }
  }catch(_){}
 }
 window.dispatchEvent(new CustomEvent('dolphin-my-progress-updated',{detail:me}));
 status('mine',me?'ready':activeEmployeeId?'idle':'unlinked',
  activeEmployeeId?'XP được chốt lúc 12:00. Bấm Tải XP để xem.':'Liên kết hồ sơ nhân viên để xem XP.');
}
async function refresh(){
 if(mineRequest)return mineRequest;
 const employeeId=window.DolphinStaffId?.get()?.employeeId;
 activeEmployeeId=employeeId||'';
 if(!employeeId){setMine(null);return;}
 status('mine','loading');
 mineRequest=(async()=>{
  try{
   const call=await connect(),progress=await bounded(call('staffGetMyProgress'));
   if(window.DolphinStaffId?.get()?.employeeId===employeeId&&progress?.employeeId===employeeId)setMine(progress);
  }catch(e){if(activeEmployeeId===employeeId)failed('mine',e);}
  finally{mineRequest=null;}
 })();
 return mineRequest;
}
window.DolphinPrestige={refresh,loadBoard,setMine,getBoard:()=>publicBoard,getMine:()=>me,getStatus:()=>statuses,
 call:async(name,data)=>(await connect())(name,data)};
function refreshMineButton(){
 const btn=document.getElementById('staff-xp-reconcile');
 if(!btn||btn.disabled)return;
 btn.disabled=true;btn.textContent='Đang tải XP…';
 void refresh().finally(()=>{btn.disabled=false;btn.textContent='Tải XP ↻';});
}
function synchronizeBoard(){
 clearTimeout(timer);
 if(document.hidden)return;
 const now=Date.now(),day=publicationDay(now);
 const next=Date.parse(day+'T05:00:00Z')+dayMs;
 const canRetry=!boardRequest&&attemptedDay===day&&retryCount<retryDelays.length&&publicBoard?.publicationDay!==day&&now>=retryAt;
 void loadBoard({force:canRetry}).then(()=>{
  if(document.hidden)return;
  const retry=publicBoard?.publicationDay!==day&&retryCount<retryDelays.length;
  clearTimeout(timer);
  timer=setTimeout(synchronizeBoard,Math.max(1000,(retry?retryAt:next+1000)-Date.now()));
 });
}
function start(){
 injectStyle();
 document.getElementById('staff-xp-reconcile')?.addEventListener('click',refreshMineButton);
 const resetMine=()=>{
  const id=window.DolphinStaffId?.get()?.employeeId||'';
  if(id===activeEmployeeId)return;
  activeEmployeeId=id;
  setMine(null);
 };
 window.addEventListener('dolphin-staff-id-changed',resetMine);
 resetMine();
 if(!document.getElementById('landing')&&!document.getElementById('week-range'))return;
 document.addEventListener('visibilitychange',synchronizeBoard);
 window.addEventListener('pageshow',synchronizeBoard);
 window.addEventListener('pagehide',()=>clearTimeout(timer));
 window.addEventListener('storage',event=>{
  if(event.key===boardCacheKey)adoptBoard(cachedBoard());
 });
 synchronizeBoard();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
