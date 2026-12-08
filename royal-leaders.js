(function(){
'use strict';
const css=document.createElement('style');
css.textContent=`
#dolphin-royal-leaders{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px;width:100%;max-width:860px;margin:13px auto 18px;align-items:center;overflow:visible}
.drl-card{position:relative;min-width:0;isolation:isolate;overflow:visible;padding:8px 4px;border:none!important;box-shadow:none!important;background:transparent!important;text-align:center;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;transition:transform .28s ease}
.drl-title{font-size:10px;letter-spacing:.045em;font-weight:900;color:#ffe3a8;text-shadow:0 0 7px #fbd77a66}
.drl-name{position:relative;display:inline-block;max-width:100%;margin:1px auto;padding:0 2px;font-size:14px;line-height:1.25;font-weight:900;color:#f8fffd;overflow-wrap:anywhere;animation:none;text-shadow:none}
.drl-name::before,.drl-name::after{content:none}
@media(prefers-reduced-motion:reduce){.drl-card{transition:none!important}}
#dolphin-royal-leaders .drl-card .drl-level-surface{position:relative;isolation:isolate;min-height:248px;padding:14px 15px 17px;overflow:visible;border:1px solid #e8c47eaa;border-radius:23px;background:radial-gradient(ellipse at 50% 14%,color-mix(in srgb,var(--drl-accent,#ffe1a2) 25%,transparent),transparent 62%),linear-gradient(150deg,#153b39,#132121)!important;box-shadow:0 0 24px #ffd88933,inset 0 0 19px #e3b99418}
#dolphin-royal-leaders .drl-card .drl-level-surface::before{content:'';position:absolute;inset:7px;border:1px solid #ffffff21;border-radius:17px;pointer-events:none;z-index:0}
#dolphin-royal-leaders .drl-card .drl-level-surface::after{content:'';position:absolute;inset:-5px;border-radius:inherit;pointer-events:none;z-index:-1;background:radial-gradient(ellipse at 12% 15%,var(--drl-accent,#e3c37b),transparent 62%),radial-gradient(ellipse at 85% 90%,var(--drl-accent2,#8deaff),transparent 58%);filter:blur(15px);opacity:.27}
#dolphin-royal-leaders .drl-card [data-banner="wave"]{background:radial-gradient(ellipse at top,#66d9ed42,transparent 66%),repeating-linear-gradient(168deg,#0d3857 0 10px,#10465e 11px 23px)!important}
#dolphin-royal-leaders .drl-card [data-banner="gold"]{background:radial-gradient(ellipse at top,#fff1a556,transparent 63%),linear-gradient(145deg,#483916,#151f27 70%,#694d24)!important}
#dolphin-royal-leaders .drl-card [data-banner="mythic"]{background:radial-gradient(ellipse at 50% 10%,#bd8aff85,transparent 58%),conic-gradient(from 40deg at 50% 60%,#24244f,#174855,#5c286c,#302142,#24244f)!important}
#dolphin-royal-leaders .drl-card [data-crew-card="soft"]{box-shadow:0 0 24px #8cdeff66,inset 0 0 17px #b8f7f633!important}
#dolphin-royal-leaders .drl-card [data-crew-card="energy"]{border:2px solid #8deafc!important;box-shadow:0 0 26px #80dcff99,inset 0 0 23px #aa7bff66!important}
#dolphin-royal-leaders .drl-card [data-crew-card="mythic"]{border:3px solid #efd4ff!important;box-shadow:inset 0 0 25px #a485efaa,0 0 28px #b879ffdd,0 0 46px #83dfff88!important}
.drl-level-eyebrow{position:relative;z-index:3;color:#ffe4a6;font-size:11px;font-weight:1000;letter-spacing:.12em;text-shadow:0 0 10px #fbd77a9a}

.drl-level-avatar-stage{position:relative;display:flex;align-items:center;justify-content:center;min-height:107px;margin:12px auto 6px;overflow:visible}
#dolphin-royal-leaders .drl-card .drl-level-avatar.hero-avatar{position:relative;display:grid;place-items:center;flex-shrink:0;width:73px;height:73px;margin:0;border:2px solid #e1ba80;border-radius:23px;background:radial-gradient(circle at 32% 20%,#34756e,#143033 85%);font-size:42px;line-height:1;isolation:isolate;overflow:visible!important;box-shadow:0 0 18px #ffe3a966}
.drl-level-glyph{position:relative;z-index:1;display:block;line-height:1;pointer-events:none}
.drl-level-name-wrap{position:relative;z-index:4;max-width:100%;overflow:visible}
#dolphin-royal-leaders .drl-card .drl-name{display:inline-block;position:relative;max-width:100%;margin:1px auto;padding:0 2px;font-size:19px;line-height:1.35;letter-spacing:.01em;color:#f8fffd;text-shadow:none;animation:none;filter:none}
#dolphin-royal-leaders .drl-card .drl-name::before,#dolphin-royal-leaders .drl-card .drl-name::after{content:none!important;display:none!important}
#dolphin-royal-leaders .drl-card .drl-name[data-name-fx="prism"]{animation:crew-prism-shift 4.5s linear infinite}
#dolphin-royal-leaders .drl-card .drl-name[data-name-fx="celestial"]{animation:crew-prism-shift 3.5s linear infinite}
.drl-level-title{position:relative;z-index:3;color:#ffe2a0;font-weight:800;letter-spacing:.04em;font-size:11px;line-height:1.4;margin-top:6px}
.drl-level-score{position:relative;z-index:3;color:#dffdf5;font-weight:950;font-size:12px;margin-top:7px}
.drl-level-theme{position:relative;z-index:3;font-size:9px;color:#d2efe7;letter-spacing:.02em;margin-top:6px;opacity:.86}
#dolphin-royal-leaders .drl-card[data-status="empty"] .drl-level-avatar-stage,#dolphin-royal-leaders .drl-card[data-status="empty"] .drl-level-title{opacity:.62}
/* The unique ID selector on the podium must not suppress equipped name tiers. */
#dolphin-royal-leaders .drl-card .drl-name[data-name-fx="ember"]{color:#ffe1a0!important;-webkit-text-fill-color:#ffe1a0;text-shadow:0 0 3px #fff0bd,0 0 10px #ffa323,0 0 21px #e3551a;animation:none}
#dolphin-royal-leaders .drl-card .drl-name[data-name-fx="inferno"]{background:linear-gradient(180deg,#fff9da 0%,#ffe36d 37%,#ff762c 76%,#fb3344 100%);background-clip:text;-webkit-background-clip:text;color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:0 0 13px #ff761b90,0 0 28px #d8321790;filter:drop-shadow(0 0 5px #ffb24c);animation:none}
#dolphin-royal-leaders .drl-card .drl-name[data-name-fx="prism"]{background:linear-gradient(100deg,#eaffff,#77eaff,#b9a1ff,#ffacdd,#eaffff);background-size:250% 100%;background-clip:text;-webkit-background-clip:text;color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:0 0 12px #8bdbff80,0 0 22px #b791ff70;animation:crew-prism-shift 4.5s linear infinite}
#dolphin-royal-leaders .drl-card .drl-name[data-name-fx="celestial"]{background:linear-gradient(95deg,#fffadc,#89f4ff,#ffd36b,#f0a7ff,#fffadc);background-size:280% 100%;background-clip:text;-webkit-background-clip:text;color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:0 0 11px #fff0b880,0 0 26px #73eaffad;filter:drop-shadow(0 0 7px #f1b5ff);animation:crew-prism-shift 3.5s linear infinite}

/* Keep the same glowing sigil used by the equipped Inferno/Celestial name tiers. */
#dolphin-royal-leaders .drl-card .drl-name[data-name-fx="inferno"]::after,#dolphin-royal-leaders .drl-card .drl-name[data-name-fx="celestial"]::after{position:absolute;right:-.7em;top:-.4em;left:auto;bottom:auto;z-index:2;width:auto;height:auto;display:block!important;pointer-events:none;filter:none;opacity:1;animation:crew-sigil-float 2.6s ease-in-out infinite alternate}
#dolphin-royal-leaders .drl-card .drl-name[data-name-fx="inferno"]::after{content:'✦'!important;color:#ffab3d;-webkit-text-fill-color:#ffab3d;text-shadow:0 0 11px #ffab3d}
#dolphin-royal-leaders .drl-card .drl-name[data-name-fx="celestial"]::after{content:'✧'!important;color:#c5f5ff;-webkit-text-fill-color:#c5f5ff;text-shadow:0 0 11px #c5f5ff}

/* Compact Level podium with the equipped theme and banner accents. */
#dolphin-royal-leaders{grid-template-columns:repeat(3,minmax(0,1fr));grid-template-areas:"second first third";align-items:center;column-gap:9px;max-width:860px;margin:13px auto 18px}
#drl-level{width:100%;min-width:0;grid-area:first;transform:translateY(-12px);padding:8px 4px;z-index:3}
#dolphin-royal-leaders .drl-card .drl-level-surface{min-height:0;padding:8px 5px 10px;border:1px solid #e8c47e2b;border-radius:18px;background:transparent!important;box-shadow:none;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
#dolphin-royal-leaders .drl-card .drl-level-surface[data-banner]{background:transparent!important}
#dolphin-royal-leaders .drl-card .drl-level-surface::before{inset:2px;border:0;border-radius:15px;background:radial-gradient(ellipse at 50% 8%,var(--drl-accent,#ffe1a2),transparent 68%);opacity:.095;pointer-events:none;z-index:0}
#dolphin-royal-leaders .drl-card .drl-level-surface[data-banner="wave"]::before{background:repeating-linear-gradient(155deg,#46d9f0 0 8px,transparent 8px 22px);opacity:.08}
#dolphin-royal-leaders .drl-card .drl-level-surface[data-banner="gold"]::before{background:radial-gradient(circle at 50% 8%,#ffe48f,transparent 72%);opacity:.14}
#dolphin-royal-leaders .drl-card .drl-level-surface[data-banner="mythic"]::before{background:conic-gradient(from 20deg at 50% 30%,#c68bff,#65dfff,#f5d48f,#c68bff);opacity:.12;animation:drl-level-banner-flow 10s linear infinite}
#dolphin-royal-leaders .drl-card .drl-level-surface::after{inset:-2px;opacity:.18;filter:blur(12px)}
@keyframes drl-level-banner-flow{to{filter:hue-rotate(360deg)}}
#dolphin-royal-leaders .drl-card .drl-level-eyebrow{font-size:10px;letter-spacing:.04em}

#dolphin-royal-leaders .drl-card .drl-level-avatar-stage{min-height:63px;margin:5px auto 3px}
#dolphin-royal-leaders .drl-card .drl-level-avatar.hero-avatar{width:51px;height:51px;border-radius:15px;font-size:29px}
#dolphin-royal-leaders .drl-card .drl-level-name-wrap{width:100%;min-width:0}
#dolphin-royal-leaders .drl-card .drl-name{font-size:14px;line-height:1.2;overflow-wrap:anywhere;max-width:100%}
#dolphin-royal-leaders .drl-card .drl-level-title{font-size:9px;line-height:1.2;margin-top:3px}
#dolphin-royal-leaders .drl-card .drl-level-score{font-size:10px;line-height:1.3;margin-top:5px}
#dolphin-royal-leaders .drl-card .drl-level-theme{font-size:8px;line-height:1.3;margin-top:3px}
#dolphin-royal-leaders .drl-card[data-status="loading"] .drl-level-surface,#dolphin-royal-leaders .drl-card[data-status="empty"] .drl-level-surface{opacity:.76}
@media(hover:hover){#drl-level:hover{transform:translateY(-15px)}}
@media(max-width:700px){
 #dolphin-royal-leaders{grid-template-columns:repeat(3,minmax(0,1fr));grid-template-areas:"second first third";gap:5px;margin:10px auto 13px}
 #drl-level{width:100%;justify-self:stretch;transform:translateY(-9px);padding:5px 1px}
 #dolphin-royal-leaders .drl-card .drl-level-surface{height:154px;min-height:0;max-height:154px;box-sizing:border-box;padding:5px 3px;border-radius:15px;display:flex;flex-direction:column;align-items:center;justify-content:center}
 #dolphin-royal-leaders .drl-card .drl-level-eyebrow{font-size:9px;letter-spacing:0}

 #dolphin-royal-leaders .drl-card .drl-level-avatar-stage{min-height:49px;margin:2px auto 1px}
 #dolphin-royal-leaders .drl-card .drl-level-avatar.hero-avatar{width:42px;height:42px;border-radius:13px;font-size:25px}
 #dolphin-royal-leaders .drl-card .drl-name{font-size:12px;line-height:1.22}
 #dolphin-royal-leaders .drl-card .drl-level-title{font-size:8px;margin-top:1px}
 #dolphin-royal-leaders .drl-card .drl-level-score{font-size:9px;margin-top:2px}
 #dolphin-royal-leaders .drl-card .drl-level-theme{display:none}
}
@media(max-width:360px){
 #dolphin-royal-leaders{grid-template-columns:repeat(3,minmax(0,1fr));gap:3px}
 #drl-level{width:100%;padding-inline:0}
 #dolphin-royal-leaders .drl-card .drl-name{font-size:11px}
 #dolphin-royal-leaders .drl-card .drl-level-avatar.hero-avatar{width:42px;height:42px;font-size:23px}
}
@media(prefers-reduced-motion:reduce){#dolphin-royal-leaders .drl-card .drl-level-surface::before{animation:none!important}}

#drl-level-2{grid-area:second}#drl-level-3{grid-area:third}
`;document.head.appendChild(css);
const $=id=>document.getElementById(id);
const allowed={
 frame:['none','bronze','silver','gold','mythic','emerald','sapphire','nebula'],
 avatarMotion:['none','pulse','float','wave','orbit','prism','ascension','comet','tide','vortex','phoenix','supernova'],
 aura:['none','spark','dual','celestial','ripple','nebula','stardust'],
 trail:['none','wave','comet','nova','stardust','meteor','starfall'],
 nameFx:['none','ember','inferno','prism','celestial','tide','nova','royal'],
 banner:['default','wave','gold','mythic','abyss','aurora','neon','cosmic'],
 cardFx:['none','soft','energy','mythic','ocean','prism','aurora']
};
for(const list of Object.values(allowed))list.push('polar','galaxy','sovereign','eternal');
const titles={polar:'✦ Cực quang',galaxy:'✦ Ngân hà',sovereign:'✦ Đế vương',eternal:'✦ Vĩnh cửu',none:'',rookie:'⭐ Rookie Star',wave:'🌊 Wave Rider',legend:'👑 Dolphin Legend',navigator:'🧭 Ocean Navigator',guardian:'🛡️ Coral Guardian',titan:'⚔️ Tidal Titan',emperor:'👑 Abyss Emperor'};
const themeColors={
 dark:['#fbd77a','#76e9dd','Dark'],light:['#f3e4ba','#8ddce8','Light'],gray:['#c7d2e5','#7cdacf','Gray'],
 default:['#fbd77a','#71e3d5','Dolphin'],spring:['#b6ee9b','#8fdbfc','Spring'],summer:['#ffd87f','#58e9cf','Summer'],
 autumn:['#f4af79','#d9c36e','Autumn'],winter:['#b0dbff','#95c3ec','Winter'],tet:['#ff8f89','#ffe17a','Tết'],
 valentine:['#ff9fc7','#e4a3ff','Valentine'],womenday:['#e1b6ff','#f2c1dc','Women’s Day'],
 reunification:['#ffb867','#fbea7a','30/4'],children:['#83e8fa','#fec0b6','Children'],
 nationalday:['#ffb76f','#ffe978','Quốc Khánh'],midautumn:['#f7d58c','#c9a9ff','Trung Thu'],
 halloween:['#ffa45b','#b282f7','Halloween'],christmas:['#8aebbb','#ef9aa7','Christmas'],
 newyear:['#c7abff','#87eaff','New Year'],
 abyss:['#56f4ee','#a8f7ff','Vực sâu'],aurora:['#b9f8ea','#bd9cff','Cực quang'],coral:['#ffac9d','#ffe6b4','San hô'],neon:['#69ffe8','#eab4ff','Cyber Neon'],cosmic:['#a9bfff','#efabff','Ngân hà'],royal:['#ffe39c','#eed1ff','Hoàng gia'],obsidian:['#e6d9ff','#99e9ff','Obsidian']
};
const safe=(kind,value,fallback)=>allowed[kind].includes(value)?value:fallback;
let levelBoardLoaded=false;
function renderAppearance(type,leader){
 const surface=$('drl-'+type+'-surface'),avatar=$('drl-'+type+'-avatar');
 if(!surface||!avatar)return;
 const valid=leader&&typeof leader.name==='string'&&leader.name.trim();
 const theme=valid&&Object.hasOwn(themeColors,leader.personalTheme)?leader.personalTheme:'dark';
 surface.style.setProperty('--drl-accent',themeColors[theme][0]);
 surface.style.setProperty('--drl-accent2',themeColors[theme][1]);
 surface.dataset.personalTheme=theme;
 surface.dataset.banner=safe('banner',valid?leader.selectedBanner:null,'default');
 surface.dataset.crewCard=safe('cardFx',valid?leader.selectedCardFx:null,'none');
 avatar.dataset.frame=safe('frame',valid?leader.selectedFrame:null,'none');
 avatar.dataset.avatarMotion=safe('avatarMotion',valid?leader.selectedAvatarMotion:null,'none');
 avatar.dataset.crewAura=safe('aura',valid?leader.selectedAura:null,'none');
 avatar.dataset.crewTrail=safe('trail',valid?leader.selectedTrail:null,'none');
 $('drl-'+type+'-glyph').textContent=valid?String(leader.avatar||'🐬').slice(0,24):'🐬';
 const name=$('drl-'+type+'-name');
 name.textContent=valid?leader.name.trim().slice(0,120):'Chưa có dữ liệu';
 name.dataset.nameFx=safe('nameFx',valid?leader.selectedNameFx:null,'none');
 name.classList.toggle('onflame',!!(valid&&leader.nameFlame&&name.dataset.nameFx==='none'));
 name.classList.toggle('name-gradient',!!(valid&&leader.nameGradient&&name.dataset.nameFx==='none'));
 $('drl-'+type+'-name-wrap').dataset.crewTrail=safe('trail',valid?leader.selectedTrail:null,'none');
 const title=$('drl-'+type+'-title');
 title.textContent=valid?(titles[leader.selectedTitle]|| String(leader.rank||'Dolphin Crew')):'';
 title.hidden=!title.textContent;
 const themeHint=$('drl-'+type+'-theme');
 if(themeHint)themeHint.textContent=valid?'✦ Chủ đề '+themeColors[theme][2]:'';
 // Same frame/motion/orbit renderer as Crew Club Personal Profile.
 window.DolphinFrameFX?.decorate?.(avatar);
}
function hasStaffId(person){
 return /^DOL-(?:[0-9]{4,6}|[A-F0-9]{10})$/.test(String(person?.employeeId||''))&&
  typeof person.name==='string'&&person.name.trim();
}
const podiums=['level','level-2','level-3'];
function drawLevel(type,leader,position){
 const card=$('drl-'+type);
 renderAppearance(type,leader);
 card.dataset.status=leader?'ready':levelBoardLoaded?'empty':'loading';
 if(!leader)$('drl-'+type+'-name').textContent=levelBoardLoaded?'Chưa có nhân viên':'Đang tải Level…';
 const score=$('drl-'+type+'-score');
 score.textContent=leader?'Lv.'+Math.min(100,Math.max(1,Number(leader.level)||1))+
  ' · '+Number(leader.xp||0).toLocaleString('vi-VN',{maximumFractionDigits:2})+' XP':'—';
 card.setAttribute('aria-label','Top '+position+' Level: '+$('drl-'+type+'-name').textContent+(leader?', '+score.textContent:''));
}

function ready(){
 const landing=document.getElementById('landing');if(!landing)return;
 const banner=document.createElement('section');banner.id='dolphin-royal-leaders';banner.setAttribute('aria-label','Top 3 nhân viên theo Level');
 const podium=(type,heading)=>'<article class="drl-card drl-level" id="drl-'+type+'" data-status="loading" aria-label="'+heading+'">'+
 '<div class="drl-level-surface" id="drl-'+type+'-surface" data-banner="default" data-crew-card="none">'+
 '<div class="drl-level-eyebrow">'+heading+'</div>'+
 '<div class="drl-level-avatar-stage"><span class="hero-avatar drl-level-avatar" id="drl-'+type+'-avatar" data-frame="none" data-avatar-motion="none" data-crew-aura="none" aria-hidden="true"><span class="drl-level-glyph" id="drl-'+type+'-glyph">🐬</span></span></div>'+
 '<div class="drl-level-name-wrap" id="drl-'+type+'-name-wrap" data-crew-trail="none"><span class="drl-name leader-tile-name" id="drl-'+type+'-name" data-name-fx="none">Đang tải…</span></div>'+
 '<div class="drl-level-title" id="drl-'+type+'-title"></div>'+
 '<div class="drl-level-score" id="drl-'+type+'-score">—</div><div class="drl-level-theme" id="drl-'+type+'-theme"></div></div></article>';
 banner.innerHTML=podiums.map((type,i)=>podium(type,'TOP '+(i+1)+' LEVEL')).join('');
 const ann=document.getElementById('announcementBar');
 if(ann&&ann.parentNode)ann.parentNode.insertBefore(banner,ann);else landing.appendChild(banner);
 function applyBoard(board){
  levelBoardLoaded=!!board;
  const leaders=(Array.isArray(board?.leaderboard)?board.leaderboard:[]).filter(hasStaffId)
   .sort((a,b)=>(Number(b.level)||1)-(Number(a.level)||1)||(Number(b.xp)||0)-(Number(a.xp)||0));
  podiums.forEach((type,i)=>drawLevel(type,leaders[i]||null,i+1));
 }
 applyBoard(window.DolphinPrestige?.getBoard?.()||null);
 window.addEventListener('dolphin-prestige-updated',event=>applyBoard(event.detail));
 window.addEventListener('dolphin-prestige-status',event=>{
  if(event.detail?.scope==='board'&&event.detail.state==='error'&&!levelBoardLoaded){
   for(const type of podiums){
    $('drl-'+type+'-name').textContent='Chưa thể tải';
    $('drl-'+type).dataset.status='error';
   }
  }
 });
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ready);else ready();
})();
