// Local exports work in the hosted game, in the artifact and in browser-only practice.
async function saveStudioImage(data, filename, offer=true){
  const source=document.querySelector('#emotes[open],#storyWalk[open],#partyDialog[open]')||body.firstElementChild;
  function saved(){
    soundCue('export');
    if(offer && source?.isConnected) Gallery.offer(data,filename);
  }
  if(!data) throw new Error('Image unavailable');
  const dl = window.claude?.use && await claude.use('downloads');
  if(dl){ await dl.save({filename, data}); saved(); return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(data);
  a.download = filename;
  a.click();
  saved();
  setTimeout(()=>URL.revokeObjectURL(a.href), 30000);
}

function studioBrief(q){
  if(q.id==='m1') return 'Choose a town name below or ask your AI for ideas. Write a welcome sign with a detail only locals would know.';
  return q.make;
}

const studioEditors = {
  'sq-postcard':ev=>wireMail(ev,'sq-postcard'), 'sq-gift':ev=>wireMail(ev,'sq-gift'),
  'sq-thanks':ev=>wireMail(ev,'sq-thanks'),
  'sq-name':ev=>wireNaming(ev),
  w1:wireVillager, f1:wirePitch, s1:wireShop, x1:wireShowcase,
  'sq-map':ev=>wireIsland(ev), 'sq-almanac':ev=>wireAlmanac(ev), m2:ev=>wireJar(ev), w2:ev=>wirePoem(ev),
  'sq-garden':ev=>wireGarden(ev), 'sq-recipe':ev=>wireRecipe(ev)
};
const DESKS = /*@DESKS@*/[];
let lastDesks;
function renderDesks(sample, d, drafts){
  const host = document.getElementById('desks');
  host.hidden = !!sample;
  if(sample) return;
  const items = DESKS.filter(({id})=>qById(id) && isOpen(qById(id), d.done));
  const cards = items.filter(item=>!item.extra).map(({id,name,action,image})=>{
    const status = d.done[id] ? 'View quest' : drafts.some(x=>x.id===id) ? 'Resume draft' : action;
    return `<button type="button" data-q="${id}"><img width="54" height="48" alt="" src="${image}"><span><b>${esc(name)}</b>${esc(status)}</span></button>`;
  });
  const markup = `<div class="row"><h2>Creative studio</h2>${Gallery.button()}</div><div class="desk-grid">${cards.join('')}</div>
    <div class="expeditions">
      <button class="story-start" type="button" data-walk>
        <span aria-hidden="true" class="walk-token">${keepsakeIcon('compass')}</span>
        <span><b>Take a story walk →</b><small>Follow the road and make an illustrated tale.</small></span>
      </button>
      <button class="story-start play-start" type="button" data-playhouse>
        <span aria-hidden="true" class="walk-token">${keepsakeIcon('star')}</span>
        <span><b>Make a game →</b><small>Write the choices. Play every ending.</small></span>
      </button>
      <div class="expedition-list">
        ${items.filter(item=>item.extra).map(item=>`<button class="pick" data-q="${item.id}"><img width="28" height="25" alt="" src="${item.image}">${esc(item.name)}</button>`).join('')}
        ${isOpen(qById('m2'),d.done)?'<button class="pick" data-q="m2">Idea jar</button>':''}
        ${isOpen(qById('w2'),d.done)?'<button class="pick" data-q="w2">Poem print</button>':''}
        <button class="pick" data-rewards>Wardrobe rewards</button>
      </div>
    </div>`;
  if(lastDesks!==markup){
    lastDesks=markup;
    const current=host.contains(document.activeElement)?document.activeElement:null;
    const focused=current?.dataset.q;
    const control=current && ['walk','gallery','rewards'].find(k=>k in current.dataset);
    host.innerHTML = markup;
    if(control) host.querySelector(`[data-${control}]`)?.focus({preventScroll:true});
    if(focused) host.querySelector(`[data-q="${focused}"]`)?.focus({preventScroll:true});
  }
}

// Another editor must never silently discard unsaved work when storage is unavailable.
function wireDeskNavigation(q, fm, ev){
  const i = DESKS.findIndex(item=>item.id===q.id);
  if(i<0) return;
  const next = DESKS[(i+1)%DESKS.length];
  const box = document.createElement('div');
  box.className='desk-footer';
  box.innerHTML=`<div class="row"><button type="button" class="btn">Try ${esc(next.name)} →</button><button type="button" class="btn link">My work</button></div><p role="status" class="note"></p>`;
  fm.after(box);
  const [other, library] = box.querySelectorAll('button');
  function navigate(action){
    const url = fm.querySelector('#lnk')?.value||'';
    const d = readDraft(draftKey(q.id));
    if((ev.value.trim()||url.trim()) && (d?.work!==ev.value || d?.link!==url)){
      box.querySelector('p').textContent='Your edits aren’t saved. Copy them before leaving this quest.';
      return;
    }
    if(leaveStudio()) action();
  }
  other.onclick=()=>navigate(()=>openQuest(next.id));
  library.onclick=()=>navigate(()=>{
    dlg.close();
    function focusWork(){
      requestAnimationFrame(()=>{
        const target = document.getElementById('workHeading');
        if(!target) return;
        target.tabIndex=-1;
        target.focus({preventScroll:true});
        target.scrollIntoView({block:'center',behavior:'instant'});
      });
    }
    if(view()!=='profile'){
      window.addEventListener('hashchange',focusWork,{once:true});
      location.hash='#profile';
    }else{ render(); focusWork(); }
  });
}

// After a pass has saved, name the same quest the map card will: a draft, a tracked reward, then campaign order
// (pickNext). A harder quest the pass also opened gets one line, not the main button. Returns whether it showed one.
function showNextStep(before, after, sub){
  const goal=Wardrobe.target([...S.subs,sub]);
  // The pass may not be in S.subs yet, so a leftover draft of this same quest must not come back as "next".
  const next=pickNext(after, questDrafts().filter(x=>!after.done[x.id]), goal);
  if(!next) return false;
  const unlocked=Q.filter(item=>!item.future && !item.side && !item.partner && item.id!==next.id && !after.done[item.id] &&
    !isOpen(item, before.done) && isOpen(item, after.done));
  const draft=readDraft(draftKey(next.id));
  const section = document.createElement('section');
  section.className='next-step';
  section.innerHTML=`<div><p class="eyebrow">${goal?.next===next.id?'Next for '+esc(goal.name):draft?'Your draft':'Next quest'}</p><h3>${esc(next.title)}</h3><p>${esc(studioBrief(next))}</p>
    ${unlocked.length?`<p class="note also">Also unlocked: ${unlocked.map(q=>esc(q.title)).join(', ')}</p>`:''}</div>
    <button class="btn cta" type="button">${draft?'Resume draft':'Start quest'} →</button>`;
  const start = section.querySelector('button');
  start.onclick=()=>{
    if(!isOpen(next,derive(S.subs).done)){
      toast('Your progress is syncing. Please try again in a moment.'); return;
    }
    openQuest(next.id);
  };
  body.querySelector('#backToTown').before(section);
  return true;
}

// Studio helpers are scratchpads. Only the work box and link are part of a
// quest draft, so ask before throwing away changes that only exist in a tool.
const studioScratch=new WeakMap();
function watchStudio(ev,label,snapshot,linked){
  const states=studioScratch.get(ev)||[];
  studioScratch.set(ev,states);
  let clean=JSON.stringify(snapshot());
  states.push(()=>!linked() && JSON.stringify(snapshot())!==clean ? label : '');
  ev.addEventListener('input',()=>{ if(linked()) clean=JSON.stringify(snapshot()); });
  ev.form?.querySelector('#discardDraft')?.addEventListener('click',e=>{
    if(e.currentTarget.hidden && !ev.value) clean=JSON.stringify(snapshot());
  });
}
function studioWarning(){
  if(!dlg.open) return '';
  const ev=body.querySelector('#ev');
  if(!ev || ev.disabled) return '';
  const pending=(studioScratch.get(ev)||[]).map(read=>read()).filter(Boolean);
  return pending.length?'Changes to '+pending.join(' and ')+' are only in this editor. Leave without keeping them?':'';
}
function leaveStudio(){
  const message=studioWarning();
  return !message || confirm(message);
}
document.addEventListener('cancel',e=>{
  if(e.target===dlg && !leaveStudio()) e.preventDefault();
},true);
window.addEventListener('beforeunload',e=>{
  if(studioWarning()){ e.preventDefault(); e.returnValue=true; }
});
