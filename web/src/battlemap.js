// The battle map: Rules.campaign() drawn as a war table. It shows progress and opens quests. It never grants anything.
const BattleMap = (()=>{
  const campaign = subs => Rules.campaign(subs, Q, TRACKS.map(t=>t.id));
  function render(){}
  function show(){}
  function fell(){}
  return {campaign, render, show, fell};
})();
