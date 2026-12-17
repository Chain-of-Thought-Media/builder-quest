// The foes: one per ladder quest, each an obstacle that stops people making things. Never a player, a real person or
// a featured partner. Rules.campaign() decides their state; this file only names and draws them.
const Foes = (()=>{
  const CAST = {};
  const of = id => CAST[id] || null;
  const art = (id, {size=48, state='facing'}={}) => '';
  return {of, art};
})();
