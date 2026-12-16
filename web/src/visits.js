// A public town is a view of the cohort and moderated Square snapshots already in memory.
// Never load a player's journal, switch the viewer's game, or reuse their editable signs.
function visitButton(p){
  if(!p.id || p.id===S.uid) return '';
  return `<button type="button" class="btn link visit-link" data-visit="${esc(p.id)}" aria-haspopup="dialog" aria-label="Visit ${esc(nameOf(p.id))}’s town">Visit town <span aria-hidden="true">→</span></button>`;
}

let activeVisit = null;
function refreshVisit(){ activeVisit?.refresh(); }
document.addEventListener('click', e=>{
  const button = e.target.closest('#v-players [data-visit]');
  if(button && view()==='players') openVisit(button.dataset.visit);
});
window.addEventListener('hashchange', ()=>activeVisit?.close());

function openVisit(id){
  if(activeVisit || id===S.uid || !S.players.some(p=>p.id===id)) return;
  const modal = document.createElement('dialog');
  modal.className = 'visit-town';
  modal.setAttribute('aria-labelledby','visitName');
  modal.innerHTML = `<div class="dlg-h visit-head">
      <div><p class="eyebrow"></p><h2 id="visitName">${esc(nameOf(id))}’s town</h2></div>
      <button class="x" type="button" aria-label="Leave town" autofocus>✕</button>
    </div>
    <div class="world" role="group" aria-label="Explore the five districts"></div>
    <div class="visit-nav">
      <button class="pick" type="button" data-step="-1" aria-label="Previous district">←</button>
      <div aria-live="polite" aria-atomic="true"></div>
      <button class="pick" type="button" data-step="1" aria-label="Next district">→</button>
    </div>
    <div class="visit-detail"></div>`;
  const world = modal.querySelector('.world'), detail = modal.querySelector('.visit-detail');
  let selected, town, quests, posts, mapKey, detailKey;

  function map(done){
    // Adapt a detached copy of the town art. Only the district controls become interactive.
    const template = document.createElement('template');
    template.innerHTML = publicPalette(()=>worldHTML({done}, town, ''));
    template.content.querySelectorAll('[data-q]').forEach(el=>el.remove());
    template.content.querySelectorAll('.lm').forEach(button=>{
      const track = trackOf(button.dataset.go);
      const {count,stage} = town[track.id];
      button.removeAttribute('data-go');
      button.dataset.visitTrack = track.id;
      button.setAttribute('aria-label', `${track.place}, ${Rules.TOWN_STAGES[stage]}, ${badgeCount(count)}`);
      button.querySelector('small').textContent = ' · ' + count;
      button.querySelector('.pips').remove();
    });
    world.replaceChildren(template.content);
    pixelate(world);
  }

  function badgeCount(n){ return n+' badge'+(n===1?'':'s'); }

  function share(post){
    const credit = post.remixOf ? `<p class="note">Remix of ${esc(nameOf(post.remixOf.by))}’s build</p>` : '';
    let link = '';
    if(post.link && HTTPS.test(post.link)){
      try{
        const url = new URL(post.link);
        link = `<a href="${esc(url.href)}" target="_blank" rel="noopener noreferrer">Open build on ${esc(url.hostname)}</a>`;
      }catch{ /* Leave the caption visible if the link isn't usable. */ }
    }
    return `<div class="visit-share"><p class="eyebrow">From the Square</p><p dir="auto">${esc(post.caption)}</p>${credit}${link}</div>`;
  }

  function select(track, pan=true){
    selected = track;
    modal.style.setProperty('--tc', 'var('+track.c+')');
    const {stage,count} = town[track.id];
    modal.querySelector('.visit-nav div').innerHTML = `<h3>${esc(track.place)}</h3>
      <span class="note">${Rules.TOWN_STAGES[stage]} · ${badgeCount(count)}</span>`;
    world.querySelectorAll('.lm').forEach(b=>b.setAttribute('aria-pressed', String(b.dataset.visitTrack===track.id)));
    const cards = quests.filter(q=>q.track===track.id).map(q=>{
      const shared = posts.filter(it=>it.questId===q.id);
      return `<article><div class="visit-badge">${badge(track.id,'posted',41)}<div><b>${esc(q.badge)}</b>
        <p class="note">${esc(q.title)}</p></div></div>${shared.map(share).join('')}</article>`;
    });
    const empty = quests.length ? 'This district is still under construction. Explore another district to see its badges.' : 'The town is under construction. The first badge will open a district.';
    detail.innerHTML = cards.join('') || `<p class="note">${empty}</p>`;
    if(pan) center(true);
  }

  function center(animate){
    const x = world.firstElementChild.clientWidth*TOWN_AT[selected.id][0]/1200;
    world.scrollTo({left:x-world.clientWidth/2,behavior:animate && !motionOff()?'smooth':'instant'});
  }

  function refresh(){
    const player = S.players.find(p=>p.id===id);
    if(!player){ modal.close(); return; }
    const earned = new Set(arr(player.badges));
    quests = Q.filter(q=>!q.future && earned.has(q.id));
    const done = Object.fromEntries(quests.map(q=>[q.id,true]));
    town = Rules.town(done,Q,TRACKS.map(t=>t.id));
    town.gate = !!done.m1;
    modal.querySelector('#visitName').textContent = nameOf(id)+'’s town';
    modal.querySelector('.eyebrow').textContent = 'Visiting · Level '+Math.max(1,Math.floor(num(player.level)))+' · '+badgeCount(quests.length);
    // Until moderation has loaded, show only public badges. Respect removals while the dialog is open.
    posts = S.live && S.hiddenReady ? Rules.squareFeed(S.squareDocs,[],S.players,Q,squareOpts()).filter(it=>it.by===id) : [];
    const key = JSON.stringify([done, motionOff(), isMoonlit()]);
    const redraw = mapKey!==key;
    if(redraw){
      mapKey = key;
      map(done);
    }
    const nextDetail = JSON.stringify(posts.map(it=>[it, it.remixOf && nameOf(it.remixOf.by)]));
    if(redraw || nextDetail!==detailKey){
      detailKey = nextDetail;
      select(selected || TRACKS.reduce((a,b)=>town[b.id].count>town[a.id].count?b:a), false);
      if(redraw) center(false);
    }
  }

  modal.onclick = e=>{
    const stop = e.target.closest('[data-visit-track]'), step = e.target.closest('[data-step]');
    if(stop) select(trackOf(stop.dataset.visitTrack));
    if(step) select(TRACKS[(TRACKS.indexOf(selected)+Number(step.dataset.step)+TRACKS.length)%TRACKS.length]);
    if(e.target.closest('.x')) modal.close();
  };
  const resize = new ResizeObserver(()=>{ if(modal.open && selected) center(false); });
  modal.onclose = ()=>{
    resize.disconnect();
    activeVisit = null;
    modal.remove();
    // A live update can replace the cohort row before the browser restores focus.
    if(view()==='players'){
      const trigger = [...document.querySelectorAll('#v-players [data-visit]')].find(b=>b.dataset.visit===id);
      (trigger || document.querySelector('nav [data-v="players"]'))?.focus({preventScroll:true});
    }
  };
  activeVisit = {refresh, close:()=>modal.close()};
  document.body.append(modal);
  modal.showModal();
  refresh();
  resize.observe(world);
}
