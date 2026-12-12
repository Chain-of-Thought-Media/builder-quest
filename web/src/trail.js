// Local exports work in the hosted game, in the artifact and in browser-only practice.
async function saveStudioImage(data, filename, offer=true){
  const source=body.firstElementChild;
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

const studioEditors = {w1:wireVillager, f1:wirePitch, s1:ev=>wireShop(ev), x1:ev=>wireShowcase(ev)};
const DESKS = /*@DESKS@*/[];
function renderDesks(sample, d, drafts){
  const host = document.getElementById('desks');
  host.hidden = !!sample;
  if(sample) return;
  const items = DESKS.filter(({id})=>qById(id) && isOpen(qById(id), d.done));
  const cards = items.map(({id,name,action,image})=>{
    const status = d.done[id] ? 'View quest' : drafts.some(x=>x.id===id) ? 'Resume draft' : action;
    return `<button type="button" data-q="${id}"><img width="54" height="48" alt="" src="${image}"><span><b>${esc(name)}</b>${esc(status)}</span></button>`;
  });
  const markup = `<div class="row"><h2>Creative studio</h2>${Gallery.button()}</div><div class="desk-grid">${cards.join('')}</div>`;
  if(host.innerHTML!==markup){
    const focused = host.contains(document.activeElement) && document.activeElement.dataset.q;
    host.innerHTML = markup;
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
    action();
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

// Offer a newly unlocked project after the submission has actually saved.
function showNextStep(before, after){
  const unlocked = Q.find(item=>!item.future && !after.done[item.id] &&
    !isOpen(item, before.done) && isOpen(item, after.done));
  const alternative = DESKS.map(item=>qById(item.id)).find(item=>item && !after.done[item.id] && isOpen(item, after.done));
  const next = unlocked || alternative;
  if(!next) return;
  const section = document.createElement('section');
  section.className='next-step';
  section.innerHTML=`<div><p class="eyebrow">${unlocked?'Quest unlocked':'Another quick project'}</p><h3>${esc(next.title)}</h3><p>${esc(next.make)}</p></div>
    <button class="btn" type="button">Start quest →</button>`;
  const start = section.querySelector('button');
  start.onclick=()=>{
    if(!isOpen(next,derive(S.subs).done)){
      toast('Your progress is syncing. Please try again in a moment.'); return;
    }
    openQuest(next.id);
  };
  body.querySelector('#backToTown').before(section);
}
