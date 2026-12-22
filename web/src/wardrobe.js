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
    style:['Crop','Waves','Curls','Braid','Bun','Shaved','Bob','Twin puffs','Locs','Mohawk'],
    outfit:['Trailblazer','Gardener','Forge apron','Moon scribe','Sea captain','Silk trader','Headliner','Celestial cloak','Cartographer','Four Seasons','Sign painter','Postmaster','Alchemist','Auctioneer','Time traveler','Whittler'],
    hat:['Bare head','Daisy','Goggles','Quill beret','Tricorn','Star crown','Sprout cap','Chef’s hat','Mail carrier','Miso hood','Melody cans','Newsboy cap','Studio headset','Storm hat','Bellhop cap','Answer cap','Showrunner’s hat'],
    detail:['Natural','Freckles','Round glasses','Square glasses','Shades','Blush','Mustache','Short beard','Long beard','Face paint'],
    mood:['Classic','Joy','Wink','Surprised','Determined','Sleepy']
  };
  const palette={
    skin:['#ffdfc2','#ffc394','#eda46f','#bd734b','#8a4a37','#60332e'],
    hair:['#382534','#794135','#cb5834','#ffbc49','#824887','#e4e4ff','#277b92','#ee6680'],
    dye:['#148768','#376cd1','#c3395d','#e79221','#844ac7','#119da6','#eb698d','#3e456d']
  };
  const fields=['skin','hair','dye','style','outfit','hat','detail','mood'];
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
      const fallback=defaults[j]??0;
      return [field,allowed?value:locks[field]?.[fallback].length?0:fallback];
    })));
  }
  // Existing six-digit recipes keep their exact code. Extended recipes use
  // eight base-36 indices and a check character modulo 37. Neither carries IDs.
  function code(look){
    const digits=fields.map(f=>look[f]??0);
    if(!digits[6]&&!digits[7]&&digits[3]<6&&digits.slice(0,6).every(n=>n<10)){
      const check=digits.reduce((sum,n,i)=>sum+(i+1)*n,0)%11;
      return 'BQ1-'+digits.slice(0,6).join('')+'-'+(check===10?'X':check);
    }
    const alphabet='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ*';
    const check=digits.reduce((sum,n,i)=>sum+(i+1)*n,0)%37;
    return 'BQ2-'+digits.map(n=>alphabet[n]).join('')+'-'+alphabet[check];
  }
  function decode(value){
    const text=value.trim().toUpperCase();
    if(!/^BQ1-[0-9]{6}-[0-9X]$/.test(text)&&!/^BQ2-[0-9A-Z]{8}-[0-9A-Z*]$/.test(text)) return null;
    const digits=text.split('-')[1];
    const look=Object.fromEntries(fields.map((f,i)=>[f,parseInt(digits[i]||'0',36)]));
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
  // Use the sticker rig for a short greeting, then leave a still illustration.
  // A closed quest or a change to reduced motion immediately stops playback.
  async function greet(canvas,look,action){
    if(motionOff())return;
    try{
      const {sheet}=await stickerFrames(look,action,true);
      const ctx=canvas.getContext('2d');
      const start=performance.now();
      function advance(){
        if(!canvas.isConnected||!dlg.open||motionOff()||document.hidden){
          canvas.hidden=true;
          return;
        }
        const frame=Math.floor((performance.now()-start)/80);
        if(frame>=48){canvas.hidden=true;return}
        canvas.hidden=false;
        ctx.clearRect(0,0,72,72);
        ctx.drawImage(sheet,frame%6*72,Math.floor(frame%24/6)*72,72,72,0,0,72,72);
        setTimeout(advance,80);
      }
      advance();
    }catch{canvas.hidden=true}
  }
  function reveal(items,gifts){
    const back=body.querySelector('#backToTown');
    if(!back||(!items.length&&!gifts.length))return;
    const looks=read(needs());
    const awards=document.createElement('section');
    awards.className='quest-prizes';
    awards.setAttribute('aria-label','New unlocks');
    back.before(awards);
    for(const [j,{field,i}] of items.entries()){
      const member=field==='member';
      const sample={...looks[member?i:0]};
      if(!member)sample[field]=i;
      const reward=document.createElement('button');
      reward.type='button';reward.className='new-thread';
      const place=member?['','forest','library','harbor','market','summit'][i]:'summit';
      const label=member?'Joined your party':field==='hat'?'New headwear':'New outfit';
      reward.innerHTML=`<span class="prize-window" aria-hidden="true">
        ${figure(sample)}<canvas width="72" height="72" hidden></canvas>
        </span><span><small>${label}</small><b>${labels[field][i]}</b>
        ${member?'<span class="prize-role">'+people[i][1]+'</span>':''}
        <span class="prize-action">${member?'Dress '+labels[field][i]:'Try it on'} →</span></span>`;
      reward.querySelector('.prize-window').style.backgroundImage='url("data:image/svg+xml,'+encodeURIComponent(stageArt(place))+'")';
      reward.onclick=()=>open(field,i);
      awards.append(reward);
      if(j===0)greet(reward.querySelector('canvas'),sample,member?'hello':'cheer');
    }
    if(gifts.length){
      const room=document.createElement('button');
      room.type='button';room.className='room-prize';
      room.textContent='In your room · '+gifts.join(' + ')+' →';
      room.onclick=()=>{
        dlg.close();
        if(view()!=='profile')location.hash='#profile';
        else document.getElementById('homeRoom').scrollIntoView({block:'start'});
      };
      awards.append(room);
    }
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
    const history=saved.map(()=>({undo:[],redo:[]}));
    function edit(next){
      if(same(edits[member],next))return;
      const {undo,redo}=history[member];
      undo.push(edits[member]);if(undo.length>40)undo.shift();
      redo.length=0;
      edits[member]=next;
    }
    function travel(from,to){
      const stack=history[member];
      if(!stack[from].length)return;
      stack[to].push(edits[member]);
      edits[member]=stack[from].pop();
      draw();
    }
    if(field!=='member') edit({...edits[0],[field]:index});
    let tab=field==='member'?'outfit':field;
    body.innerHTML=`<div class="dlg wardrobe">
      <div class="dlg-h"><div><div class="eyebrow">Town tailor</div><h2 id="dlgTitle">Wardrobe</h2></div>
        <button class="x" id="dlgX" aria-label="Close">✕</button></div>
      <div class="cast" role="group" aria-label="Choose a character"></div>
      <div class="fitting">
        <div class="mirror"><div class="backdrop"><div id="model"></div></div>
          <div class="tailor-meta">
            <div class="tailor-caption"></div>
            <div class="tailor-history">
              <button type="button" class="pick" id="lookUndo" title="Undo (Ctrl or ⌘ Z)">Undo</button>
              <button type="button" class="pick" id="lookRedo" title="Redo (Ctrl or ⌘ Shift Z)">Redo</button>
            </div>
          </div>
        </div>
        <div class="swatches">
          <div class="tailor-tabs" role="group" aria-label="Customize">
            <button data-tailor="outfit">Outfits</button><button data-tailor="hat">Hats</button><button data-tailor="style">Hair & skin</button><button data-tailor="detail">Face</button>
          </div>
          <div class="rack-tools">
            <div><button type="button" class="pick" id="showOwned" aria-pressed="false">Owned only</button>
              <span id="rackTotal" class="note"></span></div>
            <div class="rack-move"><button type="button" class="pick" id="rackPrev" aria-label="Previous styles">←</button>
              <button type="button" class="pick" id="rackMore" aria-label="More styles">→</button></div>
          </div>
          <div id="tailorOptions"></div>
        </div>
      </div>
      <div id="fitNote" role="status"></div>
      <div class="row tailor-actions">
        <button class="btn cta" id="wear">Save look</button>
        <button class="btn" id="sticker">Save PNG</button>
        <button class="btn" id="emoteBtn">Animate</button>
        <button class="btn" id="partyBtn">Party portrait</button>
        <button class="btn link" id="undoLook">Revert</button>
      </div>
      <details class="rack">
        <summary>Favorite looks <span id="rackCount"></span></summary>
        <p class="note">Keep up to six looks for your party in this browser. Choose one to preview it on the selected character.</p>
        <div class="row"><button type="button" class="btn" id="pinLook">Favorite this look</button><button type="button" class="pick" id="surpriseLook">Shuffle outfit</button></div>
        <div id="outfitRack"></div><span class="note" role="status" id="rackNote"></span>
      </details>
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
    let ownedOnly=false;
    const move=dir=>{
      const strip=find('#tailorOptions .pieces');
      strip.scrollBy({left:dir*Math.max(100,strip.clientWidth-42),behavior:motionOff()?'instant':'smooth'});
    };
    find('#rackPrev').onclick=()=>move(-1);find('#rackMore').onclick=()=>move(1);
    find('#showOwned').onclick=()=>{ownedOnly=!ownedOnly;draw()};
    const missing=(lockset)=>[...new Set(['member','outfit','hat'].flatMap(f=>lockset[f][f==='member'?member:edits[member][f]]))];
    const closeup=look=>`<svg aria-hidden="true" class="face-swatch" viewBox="2 2 44 36" shape-rendering="crispEdges">${art(look)}</svg>`;
    function choices(f){
      return labels[f].map((name,i)=>{
        const locked=locks[f]?.[i].length;
        if(ownedOnly&&f!=='member'&&locked)return '';
        const current=f==='member'?member:edits[member][f];
        const content=palette[f]?`<i style="background:${palette[f][i]}"></i>`:
          (f==='detail'||f==='mood'?closeup({...edits[member],[f]:i,hat:0}):figure(f==='member'?edits[i]:{...edits[member],[f]:i,...(f==='style'?{hat:0}:{})}))+`<span>${name}</span>`;
        return `<button type="button" data-slot="${f}" data-choice="${i}" aria-label="${name}${locked?', locked':''}" title="${name}" aria-pressed="${current===i}">${content}${locked?'<i class="lock-icon" aria-hidden="true"></i>':''}</button>`;
      }).join('');
    }
    function colors(f,title){
      return `<div class="pigments" role="group" aria-label="${title}"><b>${title}</b>${choices(f)}</div>`;
    }
    const status=find('#codeStatus'), wear=find('#wear');
    let busy=false;
    // Presets store validated style codes only. Equipping one goes through the
    // same preview, unlock and user-confirmed save path as an imported look.
    const rackKey=owner.replace('bq-wardrobe:','bq-rack:');
    const rack=find('#outfitRack'), rackNote=find('#rackNote');
    function readRack(){
      try{
        const raw=JSON.parse(localStorage.getItem(rackKey)||'[]');
        if(!Array.isArray(raw)) return [];
        return [...new Set(raw.filter(c=>typeof c==='string' && decode(c)))].slice(0,6);
      }catch{ return []; }
    }
    function writeRack(list){
      if(owner!==key()) return false;
      try{
        if(list.length) localStorage.setItem(rackKey,JSON.stringify(list));
        else localStorage.removeItem(rackKey);
        return true;
      }catch{ rackNote.textContent='Couldn’t update this browser. Copy your style code instead.'; return false; }
    }
    function showRack(){
      const savedCodes=readRack(), current=code(edits[member]);
      rack.innerHTML=savedCodes.map((c,i)=>{
        const look=decode(c);
        const name=[labels.dye[look.dye]+' '+labels.outfit[look.outfit],labels.hat[look.hat],labels.detail[look.detail],labels.mood[look.mood]].join(' · ');
        return `<div><button class="rack-item" type="button" data-look="${c}" aria-pressed="${c===current}" aria-label="Try ${name}">
          ${figure(look)}<span>${labels.dye[look.dye]} ${labels.outfit[look.outfit]}</span></button>
          <button class="btn link" type="button" data-forget="${c}" aria-label="Remove look ${i+1} from favorites">Remove</button></div>`;
      }).join('');
      const pin=find('#pinLook');
      pin.textContent=savedCodes.includes(current)?'In favorites':savedCodes.length===6?'Favorites full':'Favorite this look';
      pin.disabled=savedCodes.includes(current)||savedCodes.length===6||!!missing(locks).length;
      find('#rackCount').textContent=savedCodes.length+' / 6';
    }
    find('#pinLook').onclick=()=>{
      if(!valid()) return;
      const list=readRack(), current=code(edits[member]);
      if(list.length>=6 || list.includes(current)){ showRack(); return; }
      if(writeRack([current,...list])){
        showRack();
        rackNote.textContent='Look saved on this device. Try it on any character.';
        rack.querySelector('[data-look]').focus({preventScroll:true});
      }
    };
    rack.onclick=e=>{
      const button=e.target.closest('button');
      if(owner!==key()||!button) return;
      const {look,forget}=button.dataset;
      if(forget){
        const list=readRack();
        if(writeRack(list.filter(c=>c!==forget))){
          showRack();
          rackNote.textContent='Removed from favorites. Your equipped look is unchanged.';
          (rack.querySelector('[data-look]')||find('#pinLook:not(:disabled)')||find('.rack summary')).focus({preventScroll:true});
        }
      }else if(look){
        const recipe=decode(look);
        if(!recipe) return;
        edit(recipe);
        draw();
        rackNote.textContent='Previewing on '+people[member][0]+'. Choose Save look to wear it.';
        wear.disabled?find('#undoLook').focus():wear.focus();
      }
    };
    find('#surpriseLook').onclick=()=>{
      const current=edits[member];
      const roll=field=>{
        const available=labels[field].map((_,i)=>i).filter(i=>!locks[field]?.[i].length && current[field]!==i);
        return available.length?available[Math.floor(Math.random()*available.length)]:current[field];
      };
      // Styling never changes the character’s complexion, hair or identity.
      edit({...current,dye:roll('dye'),outfit:roll('outfit'),hat:roll('hat')});
      draw();
    };
    function draw(){
      host.querySelector('.pin-print')?.remove();
      rackNote.textContent='';
      showRack();
      const focus=host.contains(document.activeElement)?document.activeElement.dataset:null;
      const look=edits[member];
      find('#lookCode').textContent=code(look);
      status.textContent='';
      find('.cast').innerHTML=choices('member');
      const zoom=tab==='detail';
      const model=find('#model');
      model.classList.toggle('zoomed',zoom);
      model.innerHTML=zoom?closeup(look):figure(look);
      find('#lookUndo').disabled=!history[member].undo.length;
      find('#lookRedo').disabled=!history[member].redo.length;
      find('.tailor-caption').innerHTML=`<strong>${people[member][0]}</strong><span>${people[member][1]}</span>`;
      host.querySelectorAll('[data-tailor]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tailor===tab));
      find('#tailorOptions').innerHTML=`<div class="pieces" data-group="${tab}">${choices(tab)}</div>`+
        (tab==='style'?colors('skin','Skin')+colors('hair','Hair'):tab==='detail'?
          '<h3 class="mood-label">Expression</h3><div class="pieces" data-group="mood">'+choices('mood')+'</div>':colors('dye','Dye'));
      const strip=find('#tailorOptions .pieces');
      const filter=find('#showOwned');
      filter.hidden=!locks[tab];
      filter.setAttribute('aria-pressed',String(ownedOnly));
      find('#rackTotal').textContent=labels[tab].length+(tab==='detail'?' details':tab==='style'?' styles':' items');
      if(locks[tab])find('#rackTotal').textContent=locks[tab].filter(ids=>!ids.length).length+' / '+labels[tab].length+' owned';
      const point=()=>{
        const over=strip.scrollWidth-strip.clientWidth;
        find('.rack-move').hidden=over<2;
        find('#rackPrev').disabled=strip.scrollLeft<2;
        find('#rackMore').disabled=strip.scrollLeft>over-2;
      };
      strip.onscroll=point;
      requestAnimationFrame(()=>{
        if(!strip.isConnected)return;
        const selected=strip.querySelector('[aria-pressed=true]');
        if(selected&&strip.scrollWidth>strip.clientWidth){
          const rect=selected.getBoundingClientRect(), area=strip.getBoundingClientRect();
          if(rect.left<area.left||rect.right>area.right)strip.scrollLeft+=rect.left-area.left-(area.width-rect.width)/2;
        }
        point();
      });
      const need=missing(locks);
      wear.disabled=busy||!!need.length;
      find('#styleCard').disabled=find('#emoteBtn').disabled=find('#sticker').disabled=!!need.length;
      const progress=derive(S.subs);
      const goal=need.map(qById).find(q=>q && isOpen(q,progress.done));
      note.innerHTML=need.length?`<b>Preview only</b> · Pass ${need.map(id=>esc(qById(id).title)).join(' and ')} with Ada.
        ${goal?`<button class="btn link" data-q="${goal.id}">${practice?'Practice':'Open'} ${esc(goal.title)} →</button>`:''}`:
        `<b>${labels.outfit[look.outfit]}</b> · ${labels.hat[look.hat]}`;
      const locked=[tab,'member','outfit','hat'].find(f=>locks[f]?.[f==='member'?member:look[f]]?.length);
      if(locked)tracker(note,locked,locked==='member'?member:look[locked]);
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
      else if(slot) edit({...edits[member],[slot]:Number(choice)});
      else if(b.id==='undoLook') edit({...saved[member]});
      else return;
      draw();
    };
    find('#lookUndo').onclick=()=>travel('undo','redo');
    find('#lookRedo').onclick=()=>travel('redo','undo');
    host.onkeydown=e=>{
      if(!(e.ctrlKey||e.metaKey)||e.altKey||e.target.closest('input,textarea,select,[contenteditable]'))return;
      const key=e.key.toLowerCase();
      if(key!=='z'&&key!=='y')return;
      e.preventDefault();
      if(key==='y'||e.shiftKey)travel('redo','undo');else travel('undo','redo');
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
      edit(look);
      ownedOnly=false;draw();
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
    find('#emoteBtn').onclick=()=>{
      if(valid())openEmotes({...edits[member]});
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
  // Store the destination, never progress. Recompute the route as checked
  // results arrive, including results from another device or the connector.
  const pinKey=()=>S.sample||S.uid&&!S.live?null:draftKey('reward');
  function target(subs=S.subs){
    const storage=pinKey();
    if(!storage)return null;
    try{
      const source=localStorage.getItem(storage);
      if(!source)return null;
      const [field,i]=JSON.parse(source);
      if(typeof field!=='string')return null;
      const route=Rules.wardrobePath(subs,Q,field,i);
      if(!route)return null;
      return {...route,field,i,name:labels[field][i],next:route.earned?null:route.steps.find(s=>s.available)?.id};
    }catch{return null}
  }
  function pin(field,i){
    const storage=pinKey();
    if(!storage)return false;
    try{
      if(field)localStorage.setItem(storage,JSON.stringify([field,i]));
      else localStorage.removeItem(storage);
      render();
      return true;
    }catch{return false}
  }
  function tracker(where,field,i){
    const destination=target();
    const same=destination?.field===field&&destination.i===i;
    const btn=document.createElement('button');
    btn.type='button';btn.className='pick';btn.dataset.trackReward=field+'-'+i;
    function update(on){
      btn.textContent=on?'Stop tracking':'Track '+labels[field][i];
      btn.setAttribute('aria-pressed',String(on));
    }
    update(same);
    const line=document.createElement('div');
    line.className='track-reward';
    const status=document.createElement('span');
    status.className='note';status.setAttribute('role','status');
    status.textContent=same?'On your world map.':destination?'Replaces '+destination.name+' on your map.':'Follows this reward on your map in this browser.';
    btn.onclick=()=>{
      const on=btn.getAttribute('aria-pressed')!=='true';
      if(!pin(on?field:null,i)){status.textContent='Couldn’t update browser storage.';return}
      update(on);
      status.textContent=on?'Tracked on your world map.':'Removed from your map.';
    };
    line.append(btn,status);where.append(line);
  }
  let lastRoute='';
  function routeCard(goal,selected){
    const panel=document.getElementById('rewardRoute');
    const sig=goal?JSON.stringify([goal,selected,party()[0]?.look]):'';
    if(lastRoute===sig)return;
    lastRoute=sig;
    panel.hidden=!goal;
    panel.replaceChildren();
    if(!goal)return;
    const {field,i,next,name,steps,earned}=goal;
    const looks=read(needs());
    const look=field==='member'?looks[i]:{...looks[0],[field]:i};
    const n=steps.filter(s=>s.complete).length;
    panel.innerHTML=`<button type="button" data-route-preview class="route-figure" aria-label="Preview ${esc(name)}">${figure(look)}</button>
      <div><p class="eyebrow">${earned?'Unlocked':practice?'Practice route':'Tracking'} · ${n} / ${steps.length}</p>
      <b>${esc(name)}</b>
      <div class="route-stops">${steps.map(s=>`<span class="${s.complete?'met':s.id===next?'now':''}">${s.complete?'✓ ':s.id===next?'→ ':''}${esc(qById(s.id).title)}</span>`).join('')}</div>
      ${practice?'<small>Pass with Ada in the full game to earn this reward.</small>':''}</div>
      <div class="row">${earned?'<button type="button" class="btn cta" data-route-preview>Try on →</button>':
        next&&next!==selected?`<button type="button" class="btn" data-q="${next}">${practice?'Practice':'Start'} ${esc(qById(next).title)} →</button>`:''}
        <button type="button" class="pick" id="dropGoal">${earned?'Dismiss':'Stop tracking'}</button></div>`;
    panel.querySelectorAll('[data-route-preview]').forEach(b=>b.onclick=()=>open(field,i));
    panel.querySelector('#dropGoal').onclick=()=>{
      if(!pin(null)){toast('Couldn’t update browser storage.');return}
      document.querySelector('#nextCard .cta')?.focus({preventScroll:true});
    };
  }

  // Derive both the catalog and its remaining tasks from the same rule table.
  function catalog(page){
    const locks=needs(), base=Rules.wardrobe([],Q), looks=read(locks), progress=derive(S.subs);
    const pieces=Object.entries(base).flatMap(([field,options])=>options.flatMap((ids,i)=>{
      if(!ids.length) return [];
      const look=field==='member'?looks[i]:{...looks[0],[field]:i};
      return [{field,i,ids,name:labels[field][i],remaining:locks[field][i],look}];
    }));
    const earned=pieces.filter(p=>!p.remaining.length).length;
    page.innerHTML=`<div class="row"><h3>Wardrobe rewards</h3>
      <span class="note">${earned} / ${pieces.length} earned</span></div>
      <div class="reward-line" aria-hidden="true"><div style="width:${100*earned/pieces.length}%"></div></div>
      <div id="rewardDetails" aria-live="polite"></div>
      <div class="row"><label for="gearFilter">Show</label>
        <select id="gearFilter"><option value="">All rewards</option><option value="member">Companions</option><option value="outfit">Outfits</option><option value="hat">Headwear</option><option value="got">Earned</option><option value="next">Available quests</option></select>
      </div><div class="reward-grid"></div>`;
    const detail=page.querySelector('#rewardDetails'), grid=page.querySelector('.reward-grid');
    const menu=page.querySelector('#gearFilter');
    const ready=id=>{ const q=qById(id); return q && !q.future && isOpen(q,progress.done); };
    function choose(piece){
      grid.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',pieces[b.dataset.gear]===piece));
      if(!piece){
        detail.innerHTML='<p>Nothing here yet. Select another group to explore the rewards.</p>';
        return;
      }
      const {field,i,ids,name,look,remaining}=piece;
      const done=!remaining.length;
      const role=field==='member'?people[i][1]:field==='hat'?'Headwear':'Outfit';
      const route=Rules.wardrobePath(S.subs,Q,field,i);
      const todo=remaining.find(ready)||route.steps.find(s=>s.available)?.id;
      detail.innerHTML=`<div class="reward-stand">${figure(look)}</div>
        <div><p class="eyebrow">${done?'Collected':'Preview'} · ${role}</p>
        <h3>${esc(name)}</h3>
        <p class="note">${done?'Earned with Ada':practice?'Pass on Claude to unlock':'Pass with Ada to unlock'}</p>
        <ul>${ids.map(id=>`<li>${remaining.includes(id)?'':'✓ '}${esc(qById(id)?.title||id)}</li>`).join('')}</ul>
        <div class="row"><button type="button" class="btn" data-try>${field==='member'?(done?'Edit look':'Meet '+name):'Try on'}</button>
        ${todo?`<button class="btn cta" type="button" data-q="${esc(todo)}">${practice?'Practice':'Start'} ${esc(qById(todo).title)} →</button>`:done?'':'<span class="note">Finish the previous quest in this district first.</span>'}</div></div>`;
      detail.querySelector('[data-try]').onclick=()=>open(field,i);
      if(!done)tracker(detail.lastElementChild,field,i);
    }
    function filter(){
      const visible=pieces.filter(p=>{
        if(menu.value==='got') return !p.remaining.length;
        if(menu.value==='next') return p.remaining.some(ready);
        return !menu.value || menu.value===p.field;
      });
      grid.innerHTML=visible.map(piece=>`<button type="button" data-gear="${pieces.indexOf(piece)}">
        ${figure(piece.look)}<span>${esc(piece.name)}</span>
        ${piece.remaining.length?'<i class="lock-icon" aria-label="Locked"></i>':'<span class="gear-check" aria-label="Earned">✓</span>'}</button>`).join('');
      grid.querySelectorAll('button').forEach(b=>b.onclick=()=>choose(pieces[b.dataset.gear]));
      const goal=target();
      choose(visible.find(p=>goal?.field===p.field&&goal.i===p.i)||visible[0]);
    }
    menu.onchange=filter;
    filter();
  }
  return {open,catalog,target,routeCard,receive,party,lineup,walker,figure,promise,reveal,rewards,art,names:labels.member,
    guide:i=>({name:people[i][0],role:people[i][1],look:read(needs())[i]})};
})();
