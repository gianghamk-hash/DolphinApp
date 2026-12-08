const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const ranking=fs.readFileSync('ranking/index.html','utf8'),theme=fs.readFileSync('theme-system.js','utf8');
test('ranking opens on the complete Level and XP board',()=>{
 assert.match(ranking,/<section id="section-level"[^>]*aria-labelledby="level-heading">/);
 assert.match(ranking,/id="level-board-more"/);
 assert.doesNotMatch(ranking,/revenue-list|points-list|Doanh Thu|Điểm Công Việc|Cách tính điểm|id="rank-hall"/);
});
test('ranking inherits the three shared display modes',()=>{
 assert.match(ranking,/theme-system\.js/);
 assert.match(theme,/body\[data-theme\] :is\(\.glass-card,\.glass/);
});
