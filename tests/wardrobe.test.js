const {test} = require('node:test');
const assert = require('node:assert/strict');
const {wardrobe} = require('../core/rules.js');
const quests = [...'mwfsx'].flatMap(track=>[1,2,3].map(tier=>({id:track+tier,track,tier})));
const side=['sq-map','sq-almanac','sq-garden','sq-recipe','sq-thanks','sq-gift'];
const tailors=['sq-name','sq-postcard','sq-taste','p-suno','p-substack','p-elevenlabs'];
quests.push(...tailors.map(id=>({id,side:id.startsWith('sq-'),partner:id.startsWith('p-')})));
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
test('tracking gear follows quest gates, and never substitutes a claim for a checked result',()=>{
  const {wardrobePath,BRONZE_RETIRED}=require('../core/rules.js');
  const route=(subs,field='hat',n=2)=>wardrobePath(subs,quests,field,n);
  assert.equal(route([],'hat',0),null);
  assert.equal(route([],'__proto__',1),null);
  assert.equal(route([],'hat','2'),null);
  assert.equal(route([],'outfit',98),null);
  assert.deepEqual(route([]).steps,[
    {id:'m1',complete:false,available:true},
    {id:'m2',complete:false,available:false},
    {id:'m3',complete:false,available:false}
  ]);
  const claimed=[{questId:'m1',tier:'claimed',verdict:'claimed',at:BRONZE_RETIRED-1}];
  assert.equal(route(claimed).steps[1].available,true);
  assert.equal(route(claimed,'member',1).earned,false);
  assert.equal(route([...claimed,pass('m1')],'member',1).earned,true);
  assert.equal(route([pass('m3')]).earned,true);
  assert.equal(route([pass('m1')],'outfit',7).steps.filter(s=>s.available).length,4);
  assert.deepEqual(route([],'outfit',8).steps,[{id:'sq-map',complete:false,available:true}]);
});

test('new outfits and hats need their own checked quest and no other unlocks',()=>{
  tailors.forEach((id,n)=>{
    const slot=n<3?'outfit':'hat', index=10+n%3;
    const locked=wardrobe([],quests);
    assert.deepEqual(locked[slot][index],[id]);
    assert.deepEqual(wardrobe([{...pass(id),verdict:'needs_more'}],quests),locked);
    locked[slot][index]=[];
    assert.deepEqual(wardrobe([pass(id)],quests),locked);
  });
});
