const {test} = require('node:test');
const assert = require('node:assert/strict');
const {wardrobe} = require('../core/rules.js');
const quests = [...'mwfsx'].flatMap(track=>[1,2,3].map(tier=>({id:track+tier})));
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
