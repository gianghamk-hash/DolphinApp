'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync('dolphin-show.html','utf8');
const start=html.indexOf("const SHOW_GROUPS = ");
const end=html.indexOf("/* ===== LAYOUT SHOW ===== */",start);
assert(start>=0&&end>start,'Combo definitions must be found');
const definition=html.slice(start,end);
const context={};
vm.runInNewContext(definition+'\nthis.COMBOS=COMBOS;this.SHOW_GROUPS=SHOW_GROUPS;',context);
const combos=context.COMBOS;
test('Existing three Daily Show combo IDs and prices remain stable',()=>{
  assert.deepEqual(['combo1','combo2','combo3'].map(id=>combos[id].price),['1390K','790K','2000K']);
  assert(['combo1','combo2','combo3'].every(id=>combos[id].group==='daily'));
  assert.equal(Object.values(combos).filter(x=>x.group==='daily').length,3);
});
test('Singer Show has three unique combo IDs and printed prices',()=>{
  assert.deepEqual(['singer1','singer2','singer3'].map(id=>combos[id].price),
    ['2.290.000 VND','2.290.000 VND','3.290.000 VND']);
  assert(['singer1','singer2','singer3'].every(id=>combos[id].group==='singer'));
  assert.equal(Object.keys(combos).length,9);
});
test('Singer Combo 1 has two fixed dishes and four cocktail/mocktail selections',()=>{
  const c=combos.singer1;
  assert.equal(c.maxDrinks,4);
  assert.equal(c.allowedDrinks.length,4);
  assert.deepEqual(Object.keys(c.fixedFoods),['HẠT ĐIỀU TẨM VỊ','PHÔ MAI SỢI']);
  assert.equal(c.guests,'2–4 người');
});
test('Singer Combo 2 includes exactly one De Bortoli wine bottle',()=>{
  const c=combos.singer2;
  assert.equal(c.maxDrinks,1);
  assert.equal(c.allowedDrinks.length,2);
  assert(c.allowedDrinks.every(name=>name.includes('DE BORTOLI')));
  assert.deepEqual(Object.keys(c.fixedFoods),['HẠT ĐIỀU TẨM VỊ','PHÔ MAI SỢI']);
});
test('Singer Combo 3 includes eight drinks, cashews, squid and cheese',()=>{
  const c=combos.singer3;
  assert.equal(c.maxDrinks,8);
  assert.deepEqual(Array.from(c.allowedDrinks),['COKE','I-ON WATER 300ML','BIA TIGER']);
  assert.deepEqual(Object.keys(c.fixedFoods),['HẠT ĐIỀU TẨM VỊ','MỰC KHÔ','PHÔ MAI SỢI']);
  assert.equal(c.guests,'6–8 người');
});
test('Show service stores package and same old combo ID; history remains compatible',()=>{
  assert.match(html,/combo:\s*currentCombo,\s*package:\s*comboGroup\(currentCombo\)/);
  assert.match(html,/const comboGroup = id => COMBOS\[id\]\?\.group \|\| 'daily'/);
  assert.match(html,/selected\.fixedFoods && drinkTotal!==selected\.maxDrinks/);
  assert.match(html,/service\.foods=\{\.\.\.selected\.fixedFoods\}/);
  assert.match(html,/const comboName = sv\.combo \? comboDisplay\(sv\.combo\) : '-'/);
  assert.match(html,/COL_LIVE = 'show_tables', COL_HISTORY = 'show_history'/);
});
test('Core Firebase order, booking and completion functions remain present',()=>{
  for(const value of ['window.saveBooking = async','window.confirmMove = async','window.saveService = async','window.updateShowServiceStatus=async','window.executeArchive = async','window.fetchHistory = async'])assert(html.includes(value),value);
  assert(html.includes("status:'pending'"));
  assert(html.includes("nextStatus==='preparing'"));
  assert(html.includes("nextStatus==='completed'"));
});

test('Every Daily Show set includes ALL menu foods, one of each',()=>{
  for(const id of ['combo1','combo2','combo3']){
    const c=combos[id];
    assert.equal(c.maxFoods,1);
    assert(c.allowedFoods.length>=2);
    assert.equal(new Set(c.allowedFoods).size,c.allowedFoods.length);
  }
  assert.match(html,/selected\.allowedFoods\.forEach\(food=>\{service\.foods\[food\]=1;\}\)/);
  assert.match(html,/ĐỒ ĂN ĐI KÈM \(GỒM:/);
  assert.match(html,/Số lượng SET \(tối đa 01\)/);
});
test('Daily set count strictly limited to zero or one, no individual food choice',()=>{
  assert.match(html,/\^\[01\]\$/);
  assert.match(html,/data-g="foods_set"/);
  assert.doesNotMatch(html,/data-g="food_choice"/);
  assert.match(html,/setQty>1/);
});
test('Singer items are all included as one fixed set with quantities one',()=>{
  for(const id of ['singer1','singer2','singer3']){
    const c=combos[id];
    assert(Object.values(c.fixedFoods).every(q=>q===1));
  }
  assert.match(html,/ĐỒ ĂN ĐI KÈM \(ĐÃ BAO GỒM, KHÔNG ĐƯỢC TĂNG\)/);
  assert.match(html,/service\.foods=\{\.\.\.selected\.fixedFoods\}/);
});
test('Historical Daily combo IDs and order schema remain backward-compatible',()=>{
  assert.match(html,/const qty=Object\.values\(b\.service\.foods\)\.map\(v=>Number\(v\)\)/);
  assert.match(html,/setInput\.value=qty\.some\(n=>n>0\)\?'1':'0'/);
  assert.match(html,/combo: currentCombo, package: comboGroup\(currentCombo\)/);
});
test('Invalid drink amounts rejected before Firestore write',()=>{
  assert.match(html,/Number\.isSafeInteger\(Number\(i\.value\)\)/);
  assert.match(html,/Số đồ uống phải là số nguyên không âm/);
});

test('Countdown Combo group has three combos with Coldcut / single food choice rules',()=>{
  assert.equal(context.SHOW_GROUPS.countdown,'COUNTDOWN COMBO');
  assert(['countdown1','countdown2','countdown3'].every(id=>combos[id].group==='countdown'));
  assert.deepEqual(Array.from(combos.countdown1.allowedDrinks),Array.from(combos.singer1.allowedDrinks));
  assert.equal(combos.countdown1.maxDrinks,4);
  assert.deepEqual(Object.keys(combos.countdown1.fixedFoods),['ĐĨA COLDCUT']);
  assert.deepEqual(Array.from(combos.countdown2.allowedDrinks),Array.from(combos.singer2.allowedDrinks));
  assert.equal(combos.countdown2.maxDrinks,1);
  assert.deepEqual(Object.keys(combos.countdown2.fixedFoods),['ĐĨA COLDCUT']);
  assert.deepEqual(Array.from(combos.countdown3.allowedDrinks),['COKE','I-ON WATER 300ML','BIA TIGER','DOLPHIN ON THE BAY (COCKTAIL)','DOLPHIN DREAM (COCKTAIL)']);
  assert.deepEqual(Array.from(combos.countdown3.exclusiveDrinkGroups,g=>({items:Array.from(g.items),maxDrinks:g.maxDrinks})),[{items:['COKE','I-ON WATER 300ML','BIA TIGER'],maxDrinks:12},{items:['DOLPHIN ON THE BAY (COCKTAIL)','DOLPHIN DREAM (COCKTAIL)'],maxDrinks:2}]);
  assert.equal(combos.countdown3.maxDrinks,12);
  assert.deepEqual(Array.from(combos.countdown3.singleFoodChoices),['ĐĨA COLDCUT','ĐĨA HOA QUẢ']);
});
