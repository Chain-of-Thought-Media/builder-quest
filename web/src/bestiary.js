// The bestiary: every foe of the campaign as a collection, opened from My room. Everything on it is read from
// Rules.campaign() and Foes at the moment it opens. Nothing is stored and nothing is granted: no XP, badge or unlock.
// A foe you haven't met keeps its secrets: no name, no quest title, only a silhouette.
const Bestiary = (()=>{
  const html = s => String(s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  // Page globals, read late and defensively: this file is inlined before they are declared.
  const sampleOn = ()=>{ try{ return !!S.sample; }catch{ return false; } };

  /** The bestiary's cards, from a Rules.campaign() result. Pure, so the hiding rule is tested in Node:
   * waiting and sealed cards carry only {id, state}, never a name, title, taunt or weakness.
   * quests: the quest list; tracks: [{id, place, c}] in district order; foeOf: Foes.of.
   * done: Rules.derive(...).done, read only to tell a self-reported win from before Ada from one she passed. */
  function cards(camp, quests, tracks, foeOf, done={}){
    const byId = new Map(quests.map(q=>[q.id, q]));
    let sealed = 0;
    const districts = tracks.filter(t=>camp.fronts[t.id]).map(t=>({id:t.id, place:t.place, c:t.c,
      fallen:camp.fronts[t.id].fallen, total:camp.fronts[t.id].total,
      cards:camp.fronts[t.id].foes.map(f=>{
        const foe = foeOf(f.id), q = byId.get(f.id);
        if(f.state==='sealed'){ sealed++; return {id:f.id, state:'sealed'}; }
        if(f.state==='waiting' || !foe || !q) return {id:f.id, state:'waiting'};
        if(f.state==='facing') return {id:f.id, state:'facing', name:foe.name, title:q.title, tries:f.tries};
        return {id:f.id, state:'fallen', name:foe.name, title:q.title, taunt:foe.taunt, parting:foe.fallen || '', tries:f.tries,
          logged:done[f.id]?.tier==='claimed'};
      })}));
    return {beaten:camp.fallen, total:camp.total, sealed, districts};
  }

  const LABEL = {fallen:'Beaten', facing:'Facing now', waiting:'Not met yet', sealed:'Next season'};
  // tries counts Ada's not-yets, so the winning try is one more.
  const took = n => n ? `on try ${n+1}` : 'on the first try';
  function card(c){
    const art = Foes.art(c.id, {size:64, state:c.state});
    let text;
    if(c.state==='fallen') text = `<h4 class="bst-name">${html(c.name)}</h4><p class="bst-how">Fell to ${html(c.title)}${c.logged ? '. Self-reported, from before Ada checked work' : ' '+took(c.tries)}.</p>
      <p class="bst-taunt">“${html(c.taunt)}”</p>${c.parting?`<p class="bst-part">${html(c.parting)}</p>`:''}`;
    else if(c.state==='facing') text = `<h4 class="bst-name">${html(c.name)}</h4>${c.tries?`<p class="bst-how">${c.tries} ${c.tries===1?'try':'tries'} so far.</p>`:''}
      <button type="button" class="btn bst-go" data-q="${html(c.id)}">Try ${html(c.title)} →</button>`;
    else text = c.state==='sealed' ? '<p class="bst-how">Sealed until a later season.</p>' : '<p class="bst-name bst-unknown" aria-hidden="true">???</p>';
    return `<li class="bst-card" data-state="${c.state}" data-foe="${html(c.id)}"><span class="bst-art">${art}</span>
      <div class="bst-text"><p class="bst-tag">${LABEL[c.state]}</p>${text}</div></li>`;
  }

  /** The entry button for My room. */
  const button = () => '<button type="button" class="btn" id="bestiaryBtn" data-bestiary aria-haspopup="dialog">Bestiary</button>';

  function open(){
    if(sampleOn() || dlg.open) return;
    // Like the journal: on Claude or the hosted site, wait until the player's own game has loaded, or the cards would
    // show the empty campaign this browser started with.
    if((window.claude?.use || window.BQHost || S.uid) && !S.live){ toast('Waiting for your game to load. Try again in a moment.'); return; }
    const camp = Rules.campaign(S.subs, Q, TRACKS.map(t=>t.id)), b = cards(camp, Q, TRACKS, Foes.of, derive(S.subs).done);
    body.style.removeProperty('--tc');
    body.innerHTML = `<div class="dlg bestiary">
      <div class="dlg-h"><div><p class="eyebrow">My room · collection</p><h2 id="dlgTitle">Bestiary</h2><p class="bst-score" id="bstScore">${b.beaten} of ${b.total} foes beaten</p></div>
        <button type="button" class="x" id="dlgX" aria-label="Close">✕</button></div>
      <p class="note bst-lede">Every foe that stands between you and making things. Pass a quest and its foe joins the collection.${b.sealed?` ${b.sealed} more wait for next season.`:''}</p>
      ${b.districts.map(d=>`<section class="bst-district" style="--tc:var(${d.c})" aria-labelledby="bst-${d.id}">
        <h3 id="bst-${d.id}">${html(d.place)} <span class="bst-count">${d.fallen} of ${d.total} beaten</span></h3>
        <ul class="bst-grid">${d.cards.map(card).join('')}</ul></section>`).join('')}
    </div>`;
    const root = body.querySelector('.bestiary');
    body.querySelector('#dlgX').onclick = ()=>dlg.close();
    dlg.showModal(); dlg.scrollTop = 0;
    // The page's own close handler redraws My room first; then focus goes back to the (redrawn) entry button.
    dlg.addEventListener('close', ()=>{
      if(!root.isConnected) return;
      body.replaceChildren();
      document.getElementById('bestiaryBtn')?.focus({preventScroll:true});
    }, {once:true});
  }

  if(typeof document!=='undefined') document.addEventListener('click', e=>{ if(e.target.closest?.('[data-bestiary]')) open(); });
  return {cards, button, open};
})();
