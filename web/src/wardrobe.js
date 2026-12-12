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
  // The private journal subscription already delivers these documents. One per
  // character lets different devices dress different companions independently.
  let account=null, remote=[];
  function receive(uid,docs){
    account=uid;
    remote=people.map((_,i)=>docs.find(d=>d.kind==='wardrobe'&&d.id==='wardrobe-'+i)?.look);
  }
  const inRange=(field,value)=>Number.isInteger(value)&&value>=0&&value<labels[field].length;
  const same=(a,b)=>fields.every(f=>a[f]===b[f]);
  function read(locks){
    let saved;
    try{const k=key(); if(k) saved=JSON.parse(localStorage.getItem(k))}catch{}
    return people.map(([, ,defaults],i)=>Object.fromEntries(fields.map((field,j)=>{
      const source=!S.sample && S.uid && account===S.uid && remote[i] || saved?.[i];
      const value=source?.[field];
      const allowed=inRange(field,value)&&!locks[field]?.[value].length;
      const fallback=defaults[j];
      return [field,allowed?value:locks[field]?.[fallback].length?0:fallback];
    })));
  }
  // Version 1 contains six palette indices and a check digit. It deliberately
  // carries no identity, progression or text. Imported gear still needs a pass.
  function code(look){
    const digits=fields.map(f=>look[f]);
    const check=digits.reduce((sum,n,i)=>sum+(i+1)*n,0)%11;
    return 'BQ1-'+digits.join('')+'-'+(check===10?'X':check);
  }
  function decode(value){
    const text=value.trim().toUpperCase();
    if(!/^BQ1-[0-9]{6}-[0-9X]$/.test(text)) return null;
    const look=Object.fromEntries(fields.map((f,i)=>[f,Number(text[4+i])]));
    return fields.every(f=>inRange(f,look[f]))&&code(look)===text?look:null;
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
  async function download(look,card=false){
    const img=new Image();
    img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="768" height="896" viewBox="0 0 48 56" shape-rendering="crispEdges">${art(look)}</svg>`);
    await img.decode();
    if(card) return styleCard(look,img);
    const canvas=document.createElement('canvas');
    canvas.width=768;canvas.height=896;
    canvas.getContext('2d').drawImage(img,0,0);
    await saveStudioImage(await new Promise(resolve=>canvas.toBlob(resolve)),'builder-quest-character.png');
  }
  async function styleCard(look,img){
    // Keep the recipe independent of player identity, selected character and account.
    const land=new Image();
    land.src=terrainUrl();
    await Promise.all([land.decode(),document.fonts.load('700 60px "Pixelify Sans"').catch(()=>{})]);
    const canvas=document.createElement('canvas');
    canvas.width=1080;canvas.height=1350;
    const ctx=canvas.getContext('2d');
    ctx.imageSmoothingEnabled=false;
    const dye=palette.dye[look.dye], ink='#1d1834', paper='#fff1cd', gold='#f7ba49';
    const rect=(color,x,y,w,h)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)};
    function title(content,size,y,color){
      ctx.font='700 '+size+'px "Pixelify Sans",monospace';
      ctx.textAlign='center';ctx.fillStyle=color;ctx.fillText(content,540,y,915);
    }
    function star(x,y,r){
      rect(ink,x-r-5,y-11,2*r+10,22);rect(ink,x-11,y-r-5,22,2*r+10);
      rect(gold,x-r,y-6,2*r,12);rect(gold,x-6,y-r,12,2*r);
      rect(paper,x-6,y-6,12,12);
    }
    rect(ink,0,0,1080,1350);rect(gold,18,18,1044,1314);
    rect(ink,27,27,1026,1296);rect(paper,42,42,996,1266);
    title('B U I L D E R   Q U E S T',39,111,ink);
    rect(ink,67,146,946,775);
    ctx.drawImage(land,164,0,272,220,76,155,928,757);
    rect('#22174535',76,155,928,757);
    rect(ink,163,817,754,95);rect(dye,179,834,722,78);
    rect(gold,179,834,722,11);rect(ink,209,853,662,10);
    ctx.drawImage(img,252,188,576,672);
    for(const [x,y,r] of [[168,80,23],[912,80,23],[167,548,40],[876,390,33],[239,309,20],[855,694,19]]) star(x,y,r);
    title(labels.outfit[look.outfit],81,1010,ink);
    title(labels.dye[look.dye]+'  ·  '+labels.hat[look.hat]+'  ·  '+labels.style[look.style],40,1073,ink);
    rect(ink,67,1110,946,169);
    title('W A R D R O B E   /   S T Y L E   C O D E',26,1164,gold);
    title(code(look),74,1243,paper);
    await saveStudioImage(await new Promise(resolve=>canvas.toBlob(resolve)),'builder-quest-style.png');
  }
  function open(field='member',index=0){
    if(S.sample) return;
    const owner=key();
    if(!owner || (S.uid && (!S.live || account!==S.uid))){toast('Wait for your account to finish loading.');return}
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
        <button class="btn" id="partyBtn">Party portrait</button>
        <button class="btn link" id="undoLook">Revert</button>
      </div>
      <details class="style-code"><summary>Share or try a style code</summary>
        <p class="note">Codes contain only appearance choices. They never unlock rewards.</p>
        <div class="code-row"><code id="lookCode"></code><button class="pick" id="copyLook">Copy code</button></div>
        <button id="styleCard" type="button" class="pick">Save illustrated style card ↓</button>
        <form class="code-row" id="tryCode"><input aria-label="Style code" maxlength="24" placeholder="Paste a style code" autocomplete="off" autocapitalize="characters" spellcheck="false"><button class="pick">Try on</button></form>
        <span class="note" id="codeStatus" role="status"></span>
      </details>
      <p class="note">${S.uid?'Each look saves privately to your account.':'Each look saves separately in this browser.'} ${practice?'Practice lets you try everything on. Earn companions and gear by passing quests with Ada on Claude.':'Pass quests with Ada to grow your party.'}</p>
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
    const status=find('#codeStatus'), wear=find('#wear');
    let busy=false;
    function draw(){
      const focus=host.contains(document.activeElement)?document.activeElement.dataset:null;
      const look=edits[member];
      find('#lookCode').textContent=code(look);
      status.textContent='';
      find('.cast').innerHTML=choices('member');
      find('#model').innerHTML=figure(look);
      find('.tailor-caption').innerHTML=`<strong>${people[member][0]}</strong><span>${people[member][1]}</span>`;
      host.querySelectorAll('[data-tailor]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tailor===tab));
      find('#tailorOptions').innerHTML=`<div class="pieces">${choices(tab)}</div>`+
        (tab==='style'?colors('skin','Skin')+colors('hair','Hair'):colors('dye','Dye'));
      const need=missing(locks);
      wear.disabled=busy||!!need.length;
      find('#styleCard').disabled=find('#sticker').disabled=!!need.length;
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
    find('#copyLook').onclick=async()=>{
      const value=code(edits[member]);
      try{
        await navigator.clipboard.writeText(value);
        status.textContent='Copied '+value;
      }catch{
        const range=document.createRange();
        range.selectNodeContents(find('#lookCode'));
        const selection=window.getSelection();
        selection.removeAllRanges(); selection.addRange(range);
        status.textContent='Select and copy the code above.';
      }
    };
    find('#tryCode').onsubmit=e=>{
      e.preventDefault();
      const look=decode(find('#tryCode input').value);
      if(!look){status.textContent='Check the code and try again.';return}
      edits[member]=look;
      draw();
      status.textContent=missing(locks).length?'Preview only. Earn the items listed above to save.':'Trying it on. Choose Save look to keep it.';
    };
    wear.onclick=async()=>{
      if(busy||!valid()) return;
      const i=member, look={...edits[i]}, uid=S.uid;
      const current=read(needs());
      if(!same(current[i],saved[i])){
        saved[i]=current[i];
        note.textContent='This look changed elsewhere. Revert to load it or save again to replace it.';
        return;
      }
      busy=true; wear.disabled=true;
      try{
        if(uid){
          if(!S.live||uid!==account) throw new Error('not ready');
          note.textContent='Saving to your account…';
          await S.db.collection('data/users/'+uid).doc('wardrobe-'+i).set({kind:'wardrobe',look});
          if(owner!==key()||uid!==account) return;
          remote[i]=look;
        }
        const next=read(needs());
        next[i]=look;
        let cached=true;
        try{localStorage.setItem(owner,JSON.stringify(next))}
        catch{cached=false}
        if(!cached&&!uid){
          note.textContent='Storage unavailable. Your changes are still here to try on.';return;
        }
        saved[i]=look;
        render();
        if(i===member && same(look,edits[i])){
          note.textContent=(uid?'Saved to your account':'Saved in this browser')+' · '+people[i][0]+(cached?'':' · Browser storage unavailable');
        }
      }catch{
        note.textContent='Could not save the look for '+people[i][0]+'. Your changes are still here. Try again.';
      }finally{
        busy=false; wear.disabled=!!missing(locks).length;
      }
    };
    find('#styleCard').onclick=async()=>{
      if(!valid()) return;
      try{await download({...edits[member]},true);status.textContent='Style card ready · 1080 × 1350 PNG'}
      catch{status.textContent='Could not save the card. Please try again.'}
    };
    find('#partyBtn').onclick=openParty;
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
  return {open,receive,party,lineup,walker,figure,promise,reveal,rewards,art,names:labels.member,
    guide:i=>({name:people[i][0],role:people[i][1],look:read(needs())[i]})};
})();
