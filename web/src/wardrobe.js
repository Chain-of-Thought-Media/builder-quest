// Saved looks are palette indices only. Recheck every slot against the current
// player's earned rewards before displaying it, including after an account change.
const Wardrobe = (()=>{
  const people = [
    ['You','Town builder', [2,0,0,0,0,0]],
    ['Pip','Workshop tinkerer',[4,1,3,2,1,0]],
    ['Nell','Library keeper',[1,5,4,4,0,0]],
    ['Kai','Harbor pilot',[3,0,1,1,0,0]],
    ['Rue','Market florist',[5,3,2,3,1,1]],
    ['Lumi','Stage director',[0,4,5,0,0,0]]
  ];
  const labels={
    member:people.map(p=>p[0]),
    skin:['Porcelain','Peach','Sand','Amber','Umber','Deep brown'],
    hair:['Espresso','Chestnut','Copper','Gold','Plum','Silver','Ocean','Rose'],
    dye:['Pine','Cobalt','Berry','Marigold','Violet','Lagoon','Rose','Midnight'],
    style:['Crop','Waves','Curls','Braid','Bun','Shaved'],
    outfit:['Trailblazer','Gardener','Forge apron','Moon scribe','Sea captain','Silk trader','Headliner','Celestial cloak'],
    hat:['Bare head','Daisy','Goggles','Quill beret','Tricorn','Star crown']
  };
  const palette={
    skin:['#ffdfc2','#ffc394','#eda46f','#bd734b','#8a4a37','#60332e'],
    hair:['#382534','#794135','#cb5834','#ffbc49','#824887','#e4e4ff','#277b92','#ee6680'],
    dye:['#148768','#376cd1','#c3395d','#e79221','#844ac7','#119da6','#eb698d','#3e456d']
  };
  const fields=['skin','hair','dye','style','outfit','hat'];
  const key=()=>S.sample?null:savedQuestKey()?.replace('bq-saved:','bq-wardrobe:');
  const needs=()=>Rules.wardrobe(S.subs,Q);
  function read(locks){
    let saved;
    try{const k=key(); if(k) saved=JSON.parse(localStorage.getItem(k))}catch{}
    return people.map(([, ,defaults],i)=>Object.fromEntries(fields.map((field,j)=>{
      const value=saved?.[i]?.[field];
      const allowed=Number.isInteger(value)&&value>=0&&value<labels[field].length&&!locks[field]?.[value].length;
      const fallback=defaults[j];
      return [field,allowed?value:locks[field]?.[fallback].length?0:fallback];
    })));
  }
  function art(look){
    const colors=Object.fromEntries(Object.entries(palette).map(([field,list])=>[field,list[look[field]]]));
    return characterArt({...look,...colors});
  }
  const figure=look=>`<svg aria-hidden="true" class="hero-doll" viewBox="0 0 48 56" shape-rendering="crispEdges">${art(look)}</svg>`;
  function party(){
    if(S.sample) return [];
    const locks=needs();
    return read(locks).map((look,i)=>({look,i})).filter(({i})=>!locks.member[i].length);
  }
  function walker({look,i}){
    return `<g data-character="${i}" transform="translate(-13 -29) scale(.54)"><ellipse cx="24" cy="54" rx="19" ry="3" fill="#251931" opacity=".3"/>${art(look)}</g>`;
  }
  function rewards(id){
    const locks=needs();
    const items=[];
    for(const [field,options] of Object.entries(locks)){
      options.forEach((ids,i)=>{if(ids.length===1&&ids[0]===id) items.push({field,i})});
    }
    return items;
  }
  const names=items=>items.map(({field,i})=>labels[field][i]+(field==='member'?' · '+people[i][1]:'')).join(' + ');
  function promise(id){
    const items=rewards(id);
    return items.length?`<p class="ward-promise"><b>${practice?'Pass with Ada to unlock':'Unlocks'}</b> · ${names(items)}</p>`:'';
  }
  function reveal(items){
    if(!items.length) return;
    const {field,i}=items[0];
    const looks=read(needs());
    const sample={...looks[field==='member'?i:0]};
    if(field!=='member') sample[field]=i;
    const reward=document.createElement('button');
    reward.type='button';reward.className='new-thread';
    reward.innerHTML=figure(sample)+`<span><small>Wardrobe unlock</small><b>${names(items)}</b>Try it on →</span>`;
    reward.onclick=()=>open(field,i);
    body.querySelector('#backToTown')?.before(reward);
  }
  // Compose saved party members only, keeping the builder in the middle.
  async function lineup(){
    const crew=party();
    const scale=Math.min(5.8,24/crew.length),gap=46*scale;
    crew.splice(Math.floor(crew.length/2),0,crew.shift());
    const sprites=crew.map(({look},i)=>{
      const x=600+(i-(crew.length-1)/2)*gap;
      return `<g transform="translate(${x} 405) scale(${scale})">
        <ellipse rx="21" ry="3" fill="#372535" opacity=".44"/>
        <g transform="translate(-24 -54)">${art(look)}</g></g>`;
    }).join('');
    const img=new Image();
    img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="2400" height="880" viewBox="0 0 1200 440">
      <rect width="1200" height="440" fill="#1c1236" opacity=".22"/>
      <path fill="#512f43" d="M0 352H1200V440H0Z"/><path fill="#e29056" d="M0 357H1200V432H0Z"/>
      <path stroke="#965142" stroke-width="4" d="M0 377H1200M0 401H1200M0 427H1200M150 377V401M890 377V401M306 401V427M1072 401V427M565 357V377"/>
      <path stroke="#ffd88f" stroke-width="4" d="M0 360H1200M0 381H1200M0 405H1200"/>
      <g shape-rendering="crispEdges">${sprites}</g></svg>`);
    await img.decode();
    return img;
  }
  async function download(look){
    const img=new Image();
    img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="768" height="896" viewBox="0 0 48 56" shape-rendering="crispEdges">${art(look)}</svg>`);
    await img.decode();
    const canvas=document.createElement('canvas');
    canvas.width=768;canvas.height=896;
    canvas.getContext('2d').drawImage(img,0,0);
    await saveStudioImage(await new Promise(resolve=>canvas.toBlob(resolve)),'builder-quest-character.png');
  }
  function open(field='member',index=0){
    if(S.sample) return;
    const owner=key();
    if(!owner){toast('Wait for your account to finish loading.');return}
    const locks=needs();
    let saved=read(locks), member=field==='member'?index:0;
    const edits=saved.map(look=>({...look}));
    if(field!=='member') edits[0][field]=index;
    let tab=field==='member'?'outfit':field;
    body.innerHTML=`<div class="dlg wardrobe">
      <div class="dlg-h"><div><div class="eyebrow">Town tailor</div><h2 id="dlgTitle">Wardrobe</h2></div>
        <button class="x" id="dlgX" aria-label="Close">✕</button></div>
      <div class="cast" role="group" aria-label="Choose a character"></div>
      <div class="fitting">
        <div class="mirror"><div class="backdrop"><div id="model"></div></div>
          <div class="tailor-caption"></div>
        </div>
        <div class="swatches">
          <div class="tailor-tabs" role="group" aria-label="Customize">
            <button data-tailor="outfit">Outfits</button><button data-tailor="hat">Hats</button><button data-tailor="style">Looks</button>
          </div>
          <div id="tailorOptions"></div>
        </div>
      </div>
      <div id="fitNote" role="status"></div>
      <div class="row tailor-actions">
        <button class="btn cta" id="wear">Save look</button>
        <button class="btn" id="sticker">Save PNG</button>
        <button class="btn link" id="undoLook">Revert</button>
      </div>
      <p class="note">Each look saves separately in this browser. ${practice?'Practice lets you try everything on. Earn companions and gear by passing quests with Ada on Claude.':'Pass quests with Ada to grow your party.'}</p>
    </div>`;
    const host=body.querySelector('.wardrobe'), find=s=>host.querySelector(s);
    const note=find('#fitNote');
    const missing=(lockset)=>[...new Set(['member','outfit','hat'].flatMap(f=>lockset[f][f==='member'?member:edits[member][f]]))];
    function choices(f){
      return labels[f].map((name,i)=>{
        const locked=locks[f]?.[i].length;
        const current=f==='member'?member:edits[member][f];
        const content=palette[f]?`<i style="background:${palette[f][i]}"></i>`:
          figure(f==='member'?edits[i]:{...edits[member],[f]:i,...(f==='style'?{hat:0}:{})})+`<span>${name}</span>`;
        return `<button type="button" data-slot="${f}" data-choice="${i}" aria-label="${name}${locked?', locked':''}" title="${name}" aria-pressed="${current===i}">${content}${locked?'<i class="lock-icon" aria-hidden="true"></i>':''}</button>`;
      }).join('');
    }
    function colors(f,title){
      return `<div class="pigments" role="group" aria-label="${title}"><b>${title}</b>${choices(f)}</div>`;
    }
    function draw(){
      const focus=host.contains(document.activeElement)?document.activeElement.dataset:null;
      const look=edits[member];
      find('.cast').innerHTML=choices('member');
      find('#model').innerHTML=figure(look);
      find('.tailor-caption').innerHTML=`<strong>${people[member][0]}</strong><span>${people[member][1]}</span>`;
      host.querySelectorAll('[data-tailor]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tailor===tab));
      find('#tailorOptions').innerHTML=`<div class="pieces">${choices(tab)}</div>`+
        (tab==='style'?colors('skin','Skin')+colors('hair','Hair'):colors('dye','Dye'));
      const need=missing(locks);
      find('#wear').disabled=find('#sticker').disabled=!!need.length;
      const goal=need.map(qById).find(q=>q && isOpen(q,derive(S.subs).done));
      note.innerHTML=need.length?`<b>Preview only</b> · Pass ${need.map(id=>esc(qById(id).title)).join(' and ')} with Ada.
        ${goal?`<button class="btn link" data-q="${goal.id}">${practice?'Practice':'Open'} ${esc(goal.title)} →</button>`:''}`:
        `<b>${labels.outfit[look.outfit]}</b> · ${labels.hat[look.hat]}`;
      if(focus?.slot) find(`[data-slot="${focus.slot}"][data-choice="${focus.choice}"]`)?.focus({preventScroll:true});
    }
    const valid=()=>{
      if(owner!==key()||missing(needs()).length){note.textContent='Your party changed. Close the wardrobe and reopen it.';return false}
      return true;
    };
    host.onclick=e=>{
      const b=e.target.closest('button');
      if(!b) return;
      const {slot,choice,tailor}=b.dataset;
      if(tailor) tab=tailor;
      else if(slot==='member') member=Number(choice);
      else if(slot) edits[member][slot]=Number(choice);
      else if(b.id==='undoLook') edits[member]={...saved[member]};
      else return;
      draw();
    };
    find('#dlgX').onclick=()=>dlg.close();
    find('#wear').onclick=()=>{
      if(!valid()) return;
      const next=read(needs());
      next[member]={...edits[member]};
      try{localStorage.setItem(owner,JSON.stringify(next))}
      catch{note.textContent='Storage unavailable. Your changes are still here to try on.';return}
      saved=next;
      render();
      note.textContent='Saved · '+people[member][0]+' will wear this look in town.';
    };
    find('#sticker').onclick=async()=>{
      if(!valid())return;
      try{await download({...edits[member]});note.textContent='Character PNG ready.'}
      catch{note.textContent='Could not save the picture. Please try again.'}
    };
    draw();
    if(!dlg.open)dlg.showModal();
    dlg.scrollTop=0;
    find('[data-slot="member"][aria-pressed="true"]').focus({preventScroll:true});
  }
  return {open,party,lineup,walker,figure,promise,reveal,rewards};
})();
