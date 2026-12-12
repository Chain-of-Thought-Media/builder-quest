const {test} = require('node:test');
const assert = require('node:assert/strict');
const {wardrobe} = require('../core/rules.js');
const quests = [...'mwfsx'].flatMap(track=>[1,2,3].map(tier=>({id:track+tier})));
const side=['sq-map','sq-almanac','sq-garden','sq-recipe','sq-thanks','sq-gift'];
quests.push(...side.map(id=>({id,side:true})));
const pass = questId=>({questId,tier:'judged',verdict:'pass'});
test('starter looks and party remain unchanged by failed checks, old claims or unknown quests',()=>{
  const start = wardrobe([],quests);
  assert.deepEqual(start.member[0],[]);
  assert.deepEqual(start.outfit.slice(0,2),[[],[]]);
  assert.deepEqual(start,wardrobe([{...pass('m1'),tier:'claimed'}, {...pass('w1'),verdict:'needs_more'}, pass('unknown')], quests));
  assert.deepEqual(start,wardrobe([pass('m1')],[{id:'m1',future:true}]));
});
test('cross-district cloak needs every first quest, repeat passes never substitute',()=>{
  const subs = ['m1','f1','s1','m1','x1'].map(pass);
  assert.deepEqual(wardrobe(subs,quests).outfit[7],['w1']);
  const full = wardrobe([...subs,pass('w1')],quests);
  assert.ok(full.member.every(ids=>!ids.length));
  assert.deepEqual(full.outfit[7],[]);
  assert.deepEqual(full.outfit[2],['m2']);
  assert.deepEqual(full.hat[1],[]);
});
test('every reward can be earned and gear does not backfill other unlocks',()=>{
  const full=wardrobe(quests.map(q=>pass(q.id)),quests);
  assert.ok(Object.values(full).flat().every(ids=>!ids.length));
  assert.deepEqual(wardrobe([pass('w3')],quests).member[2],['w1']);
});

test('side quests award the corresponding garment only after a checked pass',()=>{
  const base=wardrobe([],quests);
  side.forEach((id,n)=>{
    const field=n<2?'outfit':'hat', index=n<2?n+8:n+4;
    assert.deepEqual(base[field][index],[id]);
    const earned=wardrobe([pass(id)],quests);
    assert.deepEqual(earned[field][index],[]);
    const other=wardrobe([{...pass(id),tier:'claimed'}],quests);
    assert.deepEqual(other,base);
    assert.deepEqual(earned.member,base.member);
  });
});
test('furnishings follow checked results, including every district for the cloak',()=>{
  const {roomDecor}=require('../core/rules.js');
  const invalid=[{...pass('w1'),tier:'claimed'},{...pass('m2'),verdict:'needs_more'},pass('bogus')];
  assert.deepEqual(roomDecor(invalid,quests),roomDecor([],quests));
  const partial=roomDecor(['m1','m2','w1','f1','x1','sq-garden'].map(pass),quests);
  assert.deepEqual(partial.cloak,['s1']);
  assert.deepEqual(partial.jar,[]);
  assert.deepEqual(partial.plant,[]);
  assert.deepEqual(roomDecor([pass('m2')],[{id:'m2',future:true}]).jar,['m2']);
  assert.ok(Object.values(roomDecor(quests.map(q=>pass(q.id)),quests)).every(ids=>!ids.length));
});
