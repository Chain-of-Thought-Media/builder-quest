// The room is a private, local view of the player's collection. No gameplay
// claims live here. Rebuild the guest list and décor from checked progress.
const HomeRoom=(()=>{
  const host=document.getElementById('homeRoom');
  const coats=['ginger','tuxedo','silver','calico'];
  const choices={
    theme:['Woodwork','Honey oak','Sage','Rosewood','Indigo'],
    windowView:['View','Valley','Harbor','Waterfall'],
    light:['Time','Day','Sunset','Night'],
    decor:['Textiles','Patchwork','Botanical','Starlight'],
    coat:['Miso’s coat','Ginger','Tuxedo','Silver','Calico'],
  };
  const prizes={jar:'Firefly jar',plant:'Monstera',theatre:'Puppet theatre',book:'Open tome',
    sailboat:'Model ship',map:'Wall chart',almanac:'Moon calendar',cloak:'Guild cloak'};
  const key=()=>S.sample||S.uid&&!S.live?null:savedQuestKey()?.replace('bq-saved:','bq-room:');
  function read(){
    let raw;
    try{raw=JSON.parse(localStorage.getItem(key()))}catch{}
    const pick={};
    for(const [id,list] of Object.entries(choices)){
      const n=raw?.[id];
      pick[id]=Number.isInteger(n)&&n>=0&&n<list.length-1?n:id==='light'&&isMoonlit()?2:0;
    }
    pick.guest=Number.isInteger(raw?.guest)?raw.guest:0;
    pick.frames=[0,1].map(i=>/^\d{1,16}-\d{1,16}$/.test(String(raw?.frames?.[i]))?String(raw.frames[i]):'');
    pick.hidden=Object.keys(prizes).filter(k=>Array.isArray(raw?.hidden)&&raw.hidden.includes(k));
    return pick;
  }
  let owner, signature, state, crew, locks, prints=[], generation=0, timer, pose;
  const $=s=>host.querySelector(s);
  const guest=()=>crew.find(p=>p.i>0&&p.i===state.guest);
  const items=()=>Object.keys(prizes).filter(id=>!locks[id].length&&!state.hidden.includes(id));
  const picture=i=>prints.find(p=>p.ref===state.frames[i]);
  function release(){
    ++generation;
    prints.forEach(p=>URL.revokeObjectURL(p.url));
    prints=[];
  }
  function frameArt(){
    for(const i of [0,1]){
      const img=$('#homeFrame'+i), print=picture(i);
      img.hidden=!print;
      if(print){img.src=print.url;img.alt=print.name}
      else img.removeAttribute('src');
    }
    $('#homeInclude').checked=false;
    $('#homeInclude').parentElement.hidden=!picture(0)&&!picture(1);
  }
  async function fetchArt(){
    release();
    frameArt();
    const ticket=generation;
    let all;
    try{ all=await Gallery.prints() }catch{}
    if(ticket!==generation||owner!==key())return;
    prints=(all||[]).map(p=>({...p,ref:p.id+'-'+p.at,url:URL.createObjectURL(p.data)}));
    for(const i of [0,1]){
      const menu=$('#homePrint'+i);
      menu.replaceChildren(new Option('Landscape',''));
      prints.forEach(p=>menu.add(new Option(p.name,p.ref)));
      menu.disabled=!prints.length;
      menu.value=picture(i)?.ref||'';
      menu.onchange=()=>{state.frames[i]=menu.value;frameArt();edited()};
    }
    $('#homePrintNote').textContent=!all?'Gallery unavailable. Your saved choices are unchanged.':
      prints.length?'Pictures crop to fit. Open the gallery to see the originals.':'Save a PNG and choose “Keep in gallery” to hang it here.';
    frameArt();
  }
  window.addEventListener('gallerychange',()=>{if(owner&&key()===owner)fetchArt()});
  function compose(){
    $('#homeArt').innerHTML=homesteadArt({...state,items:items()});
    $('#homePlayer').innerHTML=Wardrobe.figure(crew[0].look);
    const friend=guest();
    $('#homeFriend').hidden=!friend;
    $('#homePlayer').style.left=(friend?184:216)/4.8+'%';
    if(friend){
      $('#homeFriend').innerHTML=Wardrobe.figure(friend.look);
      $('#homeFriend').ariaLabel='Dress '+Wardrobe.names[friend.i];
    }
    $('#homeCat').innerHTML=misoArt(coats[state.coat],pose);
    $('#homeTime').textContent=choices.windowView[state.windowView+1]+' · '+choices.light[state.light+1];
  }
  function pet(){
    pose=({sit:'play',play:'pounce',pounce:'nap',nap:'sit'})[pose];
    $('#homeCat').innerHTML=misoArt(coats[state.coat],pose);
    const voice=$('#homeVoice');
    voice.textContent=({play:'Prrrp!',pounce:'Mrrrow!',nap:'Z z z …',sit:'Purr ♥'})[pose];
    clearTimeout(timer);
    timer=setTimeout(()=>voice.textContent='',2300);
    soundCue('pet');
  }
  function edited(){
    $('#homeStatus').textContent='Preview · Save to keep your changes.';
    $('#homeKeep').disabled=false;
    $('#homeUndo').disabled=false;
  }
  function controls(){
    const options=list=>list.map((name,i)=>'<option value="'+i+'">'+esc(name)+'</option>').join('');
    $('#homeChoices').innerHTML=Object.entries(choices).map(([id,[name,...list]])=>
      '<label>'+name+'<select data-room="'+id+'">'+options(list)+'</select></label>').join('')+
      '<label>Guest<select data-room="guest"><option value="0">Just me</option>'+
      crew.slice(1).map(p=>'<option value="'+p.i+'">'+esc(Wardrobe.names[p.i])+'</option>').join('')+'</select></label>';
    host.querySelectorAll('[data-room]').forEach(menu=>{
      const id=menu.dataset.room;
      menu.value=String(id==='guest'?guest()?.i||0:state[id]);
      menu.onchange=()=>{state[id]=Number(menu.value);compose();edited()};
    });
    $('#homeGifts').innerHTML=Object.entries(prizes).map(([id,name])=>{
      const missing=locks[id];
      return missing.length?'<div><b>'+name+'</b><small>Pass '+missing.map(q=>esc(qById(q)?.title||q)).join(' + ')+'</small></div>':
        '<label><input type="checkbox" data-furniture="'+id+'" '+(items().includes(id)?'checked':'')+'>'+name+'</label>';
    }).join('');
    $('#homeCount').textContent=Object.values(locks).filter(m=>!m.length).length+' / '+Object.keys(prizes).length;
    host.querySelectorAll('[data-furniture]').forEach(box=>box.onchange=()=>{
      const id=box.dataset.furniture;
      state.hidden=state.hidden.filter(k=>k!==id);
      if(!box.checked)state.hidden.push(id);
      compose();edited();
    });
  }
  function decorate(id){
    $('#homeEditor').hidden=false;
    $('#homeEdit').setAttribute('aria-expanded','true');
    if(id)$(id).focus();
    if($('#homeChoices').getBoundingClientRect().bottom>innerHeight)
      $('#homeEditor').scrollIntoView({block:'nearest'});
    if(!prints.length)fetchArt();
  }
  function build(){
    host.innerHTML=`<div class="home-top"><h2>My room</h2><span class="eyebrow" id="homeTime"></span>
      <button type="button" id="homeEdit" class="btn cta" aria-controls="homeEditor" aria-expanded="false">Decorate</button></div>
      <div class="home-stage">
        <div id="homeArt" aria-hidden="true"></div>
        <img id="homeFrame0" hidden><img id="homeFrame1" hidden>
        <button class="home-zone" id="homeTailor" aria-label="Open wardrobe" title="Wardrobe"></button>
        <button class="home-zone" id="homeFrames" aria-label="Change framed art" title="Picture frames"></button>
        <button class="home-zone" id="homeWindow" aria-label="Change view" title="Change view"></button>
        <button class="home-zone" id="homeBooks" aria-label="Open collector’s journal" title="Journal"></button>
        <button class="home-person" id="homePlayer" aria-label="Dress your character"></button>
        <button class="home-person" id="homeFriend" hidden></button>
        <button id="homeCat" aria-label="Pet Miso" title="Pet Miso"></button>
        <span role="status" id="homeVoice"></span>
      </div>
      <div id="homeEditor" hidden>
        <div class="home-grid" id="homeChoices"></div>
        <details><summary>Quest keepsakes · <span id="homeCount"></span></summary>
          <p class="note">Earn these with Ada’s checks in the full game. Choose which ones to display.</p><div id="homeGifts"></div></details>
        <details id="homeWall"><summary>Picture frames</summary>
          <div class="home-grid"><label>Left print<select disabled id="homePrint0"></select></label><label>Right print<select disabled id="homePrint1"></select></label></div>
          <p class="note" id="homePrintNote"></p></details>
        <div class="row"><button class="btn primary" id="homeKeep" disabled>Save room</button>
          <button class="btn" id="homeUndo" disabled>Undo changes</button></div>
        <p class="note" role="status" id="homeStatus"></p>
        <p class="note">Room settings stay in this browser. Anyone using this profile can see them.${S.uid?' Signing out clears them.':''}</p>
      </div>
      <div class="home-bottom"><button class="pick" id="homeGallery">Gallery</button>
        <button class="pick" id="homePhoto">Save room PNG</button>
        <label hidden><input type="checkbox" id="homeInclude"> Include my framed prints</label>
        <span class="note">Tap the furniture or pet Miso.</span></div>`;
    $('#homeEdit').onclick=()=>{
      if($('#homeEditor').hidden)decorate();
      else{$('#homeEditor').hidden=true;$('#homeEdit').setAttribute('aria-expanded','false')}
    };
    $('#homePlayer').onclick=$('#homeTailor').onclick=()=>Wardrobe.open();
    $('#homeFriend').onclick=()=>Wardrobe.open('member',guest().i);
    $('#homeBooks').onclick=()=>openJournal();
    $('#homeGallery').onclick=()=>Gallery.open();
    $('#homeFrames').onclick=()=>{$('#homeWall').open=true;decorate('#homeWall summary')};
    $('#homeWindow').onclick=()=>decorate('[data-room="windowView"]');
    $('#homeCat').onclick=pet;
    $('#homePhoto').onclick=photo;
    $('#homeKeep').onclick=()=>{
      if(!owner||owner!==key())return;
      try{localStorage.setItem(owner,JSON.stringify(state))}
      catch{$('#homeStatus').textContent='Couldn’t save. Allow browser storage and try again.';return}
      $('#homeKeep').disabled=$('#homeUndo').disabled=true;
      $('#homeStatus').textContent='Room saved in this browser.';
      soundCue('export');
    };
    $('#homeUndo').onclick=()=>{
      state=read();compose();controls();fetchArt();
      $('#homeKeep').disabled=$('#homeUndo').disabled=true;
      $('#homeStatus').textContent='Changes undone.';
    };
    pose='sit';
    state=read();
    if(state.frames.some(Boolean))fetchArt();
  }
  function render(visible){
    const next=visible&&key();
    host.hidden=!next;
    if(owner!==next){
      release();clearTimeout(timer);
      owner=next;signature=null;state=null;crew=null;
      host.replaceChildren();
    }
    if(!owner)return;
    const group=Wardrobe.party(), needs=Rules.roomDecor(S.subs,Q);
    const sig=JSON.stringify([group,needs]);
    if(sig===signature)return;
    crew=group;locks=needs;
    if(!signature)build();
    signature=sig;
    compose();controls();
  }
  async function photo(){
    const button=$('#homePhoto'), include=$('#homeInclude').checked;
    button.disabled=true;
    try{
      const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d');
      canvas.width=1920;canvas.height=960;
      ctx.imageSmoothingEnabled=false;
      const layers=[];
      function layer(selector,x,y,w,h){
        const svg=$(selector+' svg').cloneNode(true);
        svg.setAttribute('xmlns','http://www.w3.org/2000/svg');
        svg.setAttribute('width',w*4);svg.setAttribute('height',h*4);
        const image=new Image();
        image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg.outerHTML);
        layers.push({image,x,y,w,h});
      }
      layer('#homeArt',0,0,480,240);
      layer('#homePlayer',guest()?157:189,156,54,63);
      if(guest())layer('#homeFriend',221,156,54,63);
      layer('#homeCat',291,177,42,42);
      const frames=include?[picture(0),picture(1)]:[];
      await Promise.all(layers.map(l=>l.image.decode()));
      for(const {image,x,y,w,h} of layers)ctx.drawImage(image,x*4,y*4,w*4,h*4);
      for(const [i,p] of frames.entries()){
        if(!p)continue;
        const img=new Image();img.src=p.url;await img.decode();
        const w=img.naturalWidth,h=img.naturalHeight,s=Math.min(w,h);
        ctx.drawImage(img,(w-s)/2,(h-s)/2,s,s,(101+64*i)*4,144,192,192);
      }
      const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if(button.isConnected&&owner===key())await saveStudioImage(png,'builder-quest-room.png',false);
    }catch{if(button.isConnected)toast('Couldn’t make a room picture. Try again.')}
    finally{button.disabled=false}
  }
  function gifts(quest){
    const remaining=Rules.roomDecor(S.subs,Q);
    return Object.keys(prizes).filter(id=>remaining[id].length===1 && remaining[id][0]===quest).map(id=>prizes[id]);
  }
  return {render,gifts,coat:()=>coats[read().coat]};
})();
