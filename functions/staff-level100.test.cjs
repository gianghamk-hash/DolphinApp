'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const engine=require('./staff-xp-engine.cjs');
test('all 100 thresholds, cap and new effect tiers agree; deductions relock effects',()=>{
 for(let lv=2;lv<=100;lv++){
  assert.equal(engine.levelForXP(engine.xpForLevel(lv)-1),lv-1);
  assert.equal(engine.levelForXP(engine.xpForLevel(lv)),lv);
 }
 assert.equal(engine.levelForXP(Number.MAX_SAFE_INTEGER),100);
 assert.equal(engine.progress(engine.xpForLevel(100)).xpNeeded,0);
 for(const [id,lv] of [['polar',70],['galaxy',80],['sovereign',90],['eternal',100]]){
  const equipped=engine.automaticStyle(lv);
  for(const kind of Object.keys(engine.COSMETIC_CHOICES)){
   const field='selected'+kind[0].toUpperCase()+kind.slice(1);
   assert.equal(equipped[field],id);
   const downgraded=engine.equipOnLevelUp({active:true,xp:engine.xpForLevel(lv)},{active:true,...equipped,xp:engine.xpForLevel(lv-1)});
   assert.notEqual(downgraded[field],id);
  }
 }
 // Existing aurora banner/card remain available at their original thresholds.
 assert.equal(engine.COSMETIC_CHOICES.banner.aurora,12);
 assert.equal(engine.COSMETIC_CHOICES.cardFx.aurora,52);
});
