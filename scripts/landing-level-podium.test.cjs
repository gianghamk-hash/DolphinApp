'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),get=p=>fs.readFileSync(path.join(root,p),'utf8');
const landing=get('royal-leaders.js'),ranking=get('ranking/staff-prestige-ranking.js'),
      server=get('functions/staff-prestige.js'),index=get('index.html'),
      directory=get('functions/staff-profile.js'),avatars=get('dolphin-avatars.js');
test('Landing displays the three highest Level positions',()=>{
 new vm.Script(landing);
 assert.match(landing,/grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
 assert.match(landing,/grid-template-areas:"second first third"/);
 assert.match(landing,/const podiums=\['level','level-2','level-3'\]/);
 assert.match(landing,/Number\(b.level\).*Number\(a.level\).*Number\(b.xp\).*Number\(a.xp\)/);
 assert.match(landing,/\.drl-level-surface\[data-banner="mythic"\]::before/);
 assert.match(index,/royal-leaders\.js\?v=level-podium-v1/);
 assert.doesNotMatch(landing,/revenue|drl-work|drl-crown|drlNameFlame|drlFireFlicker/);
 assert.match(landing,/renderAppearance\(type,leader\)/);
 assert.match(landing,/\.drl-name\[data-name-fx="inferno"\]/);
});
test('Level podium renders the equipped Staff ID effects',()=>{
 assert.match(landing,/avatar\.dataset\.frame=safe\('frame'/);
 assert.match(landing,/avatar\.dataset\.avatarMotion=safe\('avatarMotion'/);
 assert.match(landing,/avatar\.dataset\.crewAura=safe\('aura'/);
 assert.match(landing,/surface\.dataset\.crewCard=safe\('cardFx'/);
 assert.match(landing,/surface\.dataset\.banner=safe\('banner'/);
 assert.match(landing,/name\.dataset\.nameFx=safe\('nameFx'/);
 assert.match(landing,/dataset\.crewTrail=safe\('trail'/);
 assert.match(landing,/surface\.dataset\.personalTheme=theme/);
 assert.match(landing,/DolphinFrameFX\?\.decorate\?\.\(avatar\)/);
 assert.match(directory,/selectedBanner:safe\.selectedBanner/);
 assert.match(directory,/engine\.currentCosmetics\(p\)/);
 assert.match(directory,/personalTheme:safe\.personalTheme/);
 assert.match(avatars,/selectedBanner:p\.selectedBanner/);
 assert.match(avatars,/personalTheme:p\.personalTheme/);
});
test('all three podiums use one daily publication with no hidden ranking page',()=>{
 assert.match(landing,/window\.DolphinPrestige\?\.getBoard\?\.\(\)/);
 assert.match(landing,/window\.addEventListener\('dolphin-prestige-updated',event=>applyBoard\(event\.detail\)\)/);
 assert.match(landing,/board\?\.leaderboard/);
 assert.match(server,/publicationDay:day/);
 assert.match(ranking,/board\?\.leaderboard/);
 for(const source of [landing,get('ranking/index.html')])assert.doesNotMatch(source,/getFirestore|onSnapshot\(|landingSnapshot=1|setInterval/);
});

test('Manager APK Landing has no inserted daily overview or redundant staff-online dashboard listener',()=>{
 const ui=get('dolphin-ui.js'),manager=get('manager/dashboard.html');
 assert.doesNotMatch(ui,/function ensureDashEl|function injectDashboardStyles|function renderDashboard|function listenStaff|dashStats/);
 assert.doesNotMatch(ui,/TỔNG QUAN HÔM NAY|mgrGrid|mgrTime/);
 assert.match(ui,/function hideManagerWidgets\(/);
 assert.doesNotMatch(ui,/onSnapshot|firebase-firestore/);
 assert.match(ui,/function updateDelayAlert\(/);
 assert.match(ui,/document\.getElementById\('mgrDash'\)\?\.remove\(\)/);
 assert.match(index,/html\[data-app="manager"\] #mgrDash/);
 const uiAsset=index.match(/src="(dolphin-ui\.js\?v=[^"]+)"/);
 assert.ok(uiAsset,'Landing loads the shared alerts script');
 assert.ok(get('service-worker.js').includes("'/"+uiAsset[1]+"'"),'The service worker caches the same version');
 assert.doesNotMatch(index,/manager\/dashboard\.html|card-dashboard/);
 assert.match(manager,/Manager Dashboard/);
});
