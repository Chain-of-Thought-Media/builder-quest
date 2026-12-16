// A story walk uses your own town and saved party. There is no submission or score.
const StoryWalk=(()=>{
  const finds=[
    [
      ['clock','Backward clock','It ticks backward whenever you tell the truth.'],
      ['lantern','Blue lantern','It lights up beside something lost.'],
      ['key','Copper key','The teeth change shape at sunset.']
    ],[
      ['book','Blank book','One new sentence appears every night.'],
      ['quill','Singing quill','It sings the last song you forgot.'],
      ['envelope','Hidden letter','The address is your name, ten years from now.']
    ],[
      ['conch','Echo shell','Hold it close to hear a conversation on another shore.'],
      ['compass','Wild compass','It points toward whatever you miss most.'],
      ['bottle','Bottled storm','Somebody drew a tiny door on the cork.']
    ],[
      ['apple','Glass apple','The seeds are little stars.'],
      ['seed','Moon seed','Plant it where the moon touches the river.'],
      ['bell','Quiet bell','Only animals hear it ring.']
    ],[
      ['mask','Fox mask','Put it on and everyone knows your secret.'],
      ['ticket','Golden ticket','There’s one seat left on the last cloud.'],
      ['star','Fallen star','Tonight is its last chance to go home.']
    ]
  ];
  const item=(n,id)=>finds[n]?.find(entry=>entry[0]===id);
  const ownerKey=()=>draftKey('story-walk');
  const clamp=(min,max,v)=>Math.max(min,Math.min(v,max));
  let session;
  function load(){
    const key=ownerKey();
    if(!key) return null;
    if(session?.key===key) return session;
    let source=null, data;
    try{ source=localStorage.getItem(key); data=JSON.parse(source); }catch{}
    const bag=[];
    for(const pair of arr(data?.bag)){
      if(!Array.isArray(pair)) continue;
      const [n,id]=pair;
      if(Number.isInteger(n) && item(n,id) && !bag.some(([i])=>i===n)) bag.push([n,id]);
      if(bag.length===3) break;
    }
    session={key,source,remember:!!data,bag,
      at:Number.isInteger(data?.at)?clamp(0,4,data.at):0,
      companion:Number.isInteger(data?.companion)?data.companion:0,
      title:typeof data?.title==='string'?data.title.slice(0,40):'',
      story:typeof data?.story==='string'?data.story.slice(0,360):''};
    return session;
  }
  function open(){
    if(S.sample || document.getElementById('storyWalk')) return;
    const state=load();
    if(!state || S.uid && !S.live){ toast('Wait for your town to load.'); return; }
    camera.close();
    const cat={i:-1,coat:HomeRoom.coat()};
    const crew=[...Wardrobe.party(),cat];
    const titleFor=i=>i===-1?'Miso':Wardrobe.names[i];
    const party=()=>[crew[0],crew.find(p=>p.i!==0 && p.i===state.companion)].filter(Boolean);
    const panel=document.createElement('dialog');
    panel.id='storyWalk'; panel.setAttribute('aria-labelledby','walkTitle');
    const options=crew.slice(1).map(({i})=>`<option value="${i}">${esc(titleFor(i))}</option>`).join('');
    panel.innerHTML=`<div class="dlg">
      <div class="dlg-h"><div><p class="eyebrow">A town adventure</p><h2 id="walkTitle">Story walk</h2></div>
        ${options?`<label class="walk-buddy">Walk with<select id="walkCompanion"><option value="0">Solo</option>${options}</select></label>`:''}
        <button class="x" type="button" aria-label="Close story walk" autofocus>✕</button></div>
      <section id="walkPlay">
        <p class="walk-intro">Collect a keepsake from three different stops. Write a story about how they fit together.</p>
        <div class="walk-scene" aria-label="Walk the road. Press the left or right arrow to travel." tabindex="0" role="group"></div>
        <div class="walk-route" role="group" aria-label="Choose your next stop">
          ${TRACKS.map((t,i)=>`<button type="button" data-stop="${i}">${esc(t.place.replace(/^The /,''))}</button>`).join('')}
        </div>
        <div class="walk-dialogue" aria-live="polite"></div>
        <div class="walk-choices" role="group" aria-label="Choose one keepsake"></div>
      </section>
      <div class="pack-row"><div><b>Story bag</b><span id="bagCount"></span></div>
        <div id="walkBag"></div><button type="button" id="writeStory" class="btn cta">Write story →</button></div>
      <section id="storyEditor" hidden>
        <button class="btn link" type="button" id="backToWalk">← Return to the road</button>
        <div class="story-hints"></div>
        <label class="f">Title<input id="storyName" maxlength="40" autocomplete="off" placeholder="The road home"></label>
        <label class="f">Your story<textarea id="storyText" maxlength="360" placeholder="The trouble started when…"></textarea></label>
        <span class="note" id="storyCount"></span>
        <div class="row"><button type="button" class="btn" id="storyPreview">Illustrate my story</button>
          <button type="button" class="btn" id="zoomStory" hidden>Zoom</button>
          <button type="button" class="btn cta" id="storySave" disabled>Save story PNG</button></div>
        <div role="status" id="storyStatus"></div>
        <canvas hidden aria-label="Illustrated story preview" role="img"></canvas>
      </section>
      <div class="walk-foot"><label><input type="checkbox" id="rememberWalk"> Remember on this device</label>
        <button class="btn link" type="button" id="resetWalk">Start over</button></div>
      <span id="walkNote" class="note" role="status"></span></div>`;
    document.body.append(panel);
    const find=s=>panel.querySelector(s), note=find('#walkNote'), remember=find('#rememberWalk');
    const active=()=>panel.open && ownerKey()===state.key;
    const ephemeral='This tab only. Save a PNG to keep your story. No XP or badges.';
    remember.checked=state.remember;
    note.textContent=state.remember?'Saved here. Anyone using this browser profile can see this walk.':ephemeral;
    function persist(){
      if(!active()) return;
      if(!remember.checked && !state.remember){ note.textContent=ephemeral; return; }
      try{
        if(localStorage.getItem(state.key)!==state.source){
          note.textContent='Another tab changed this walk. Keep a PNG before reloading.'; return;
        }
        const {at,companion,bag,title,story}=state;
        const content=remember.checked?JSON.stringify({at,companion,bag,title,story}):null;
        if(content) localStorage.setItem(state.key,content); else localStorage.removeItem(state.key);
        state.source=content; state.remember=remember.checked;
        note.textContent=content?'Saved here. Anyone using this browser profile can see this walk.':'Device copy removed. '+ephemeral;
      }catch{
        remember.checked=state.remember;
        note.textContent='Couldn’t update browser storage. Keep a separate copy.';
      }
    }
    remember.onchange=persist;
    const play=find('#walkPlay'), editor=find('#storyEditor'), scene=find('.walk-scene');
    const choices=find('.walk-choices'), bag=find('#walkBag'), write=find('#writeStory');
    const stops=[...panel.querySelectorAll('[data-stop]')];
    const heading=find('#storyName'), text=find('#storyText'), canvas=find('canvas'), preview=find('#storyPreview'), save=find('#storySave'), message=find('#storyStatus');
    heading.value=state.title; text.value=state.story;
    const zoom=find('#zoomStory');
    zoom.onclick=()=>magnifyPrint(canvas,'Story page');
    let revision=0;
    function invalidate(){
      revision++; zoom.hidden=canvas.hidden=true; save.disabled=true; message.textContent='';
      find('.pin-print')?.remove();
      preview.disabled=!state.story.trim();
      find('#storyCount').textContent=state.story.length+' / 360 characters';
    }
    heading.oninput=text.oninput=()=>{
      state.title=heading.value;state.story=text.value;invalidate();persist();
    };
    // Copy just the town backdrop and buildings. No live controls, player signs or journal.
    const terrain=document.createElement('div');
    terrain.className='world-in walk-land';
    document.querySelectorAll('#world .world-in > :is(.wsvg,.stars,.district,.boat,.fire,.smoke,.beacon,.fly,.cloudd)').forEach(el=>{
      const clone=el.cloneNode(true);
      clone.removeAttribute('id'); clone.classList.remove('rise');
      terrain.append(clone);
    });
    terrain.setAttribute('aria-hidden','true');
    scene.append(terrain);
    const pos=TRACKS.map(t=>TOWN_AT[t.id][0]);
    const road=document.createElementNS('http://www.w3.org/2000/svg','path');
    road.setAttribute('d',ROAD_D);
    const length=road.getTotalLength();
    const route=Array.from({length:241},(_,i)=>road.getPointAtLength(length*i/240));
    function ground(x){
      const i=route.findIndex(p=>p.x>=x);
      if(i<1) return 350;
      const a=route[i-1], b=route[i];
      return a.y+(b.y-a.y)*(x-a.x)/(b.x-a.x);
    }
    const guides=TRACKS.map(t=>Wardrobe.guide(districtVoices[t.id].member));
    const pixels=(el,x,y)=>{el.style.left=x/12+'%';el.style.top=y/4.4+'%'};
    const markers=guides.map(({look,name},i)=>{
      const guide=document.createElement('div');
      guide.className='walk-npc';
      guide.innerHTML=Wardrobe.figure(look)+`<b>${esc(name)}</b>`;
      pixels(guide,pos[i]+34,ground(pos[i]+34));
      terrain.append(guide);
      return guide;
    });
    let frame=0, last=0, x=pos[state.at], destination=state.at, direction=1, travelers=[], stride=0;
    function pose(moving=false){
      const scale=terrain.offsetWidth/1200;
      const cameraX=clamp(0,Math.max(0,terrain.offsetWidth-scene.clientWidth),x*scale-scene.clientWidth*.47);
      const cameraY=clamp(0,Math.max(0,terrain.offsetHeight-scene.clientHeight),ground(x)*scale-scene.clientHeight*.78);
      terrain.style.transform='translate3d('+(-Math.round(cameraX))+'px,'+(-Math.round(cameraY))+'px,0)';
      travelers.forEach((walker,i)=>{
        const u=x-31-i*49;
        const step=moving?Math.sin(stride+i*1.6):0;
        const phase=step>.46?'right':step<-.46?'left':'rest';
        if(walker.dataset.stride!==phase)walker.dataset.stride=phase;
        pixels(walker,u,ground(u)-Math.abs(step)*3);
        walker.style.setProperty('--facing',moving?direction:1);
        walker.style.setProperty('--lean',step*3+'deg');
      });
    }
    if(!crew.some(({i})=>i===state.companion)) state.companion=0;
    function cast(){
      for(const el of travelers) el.remove();
      markers.forEach((marker,n)=>marker.hidden=state.companion===districtVoices[TRACKS[n].id].member);
      travelers=party().map(({look,i})=>{
        const actor=document.createElement('div');
        actor.className='walk-actor'+(i===-1?' walk-cat':'');
        const frames=i===-1?misoArt(cat.coat,'walk'):
          [['rest',{}],['left',{step:3,left:4,right:32,tilt:-2}],['right',{step:-3,left:32,right:4,tilt:2}]]
            .map(([id,pose])=>'<span class="stride-'+id+'">'+Wardrobe.figure({...look,pose})+'</span>').join('');
        actor.innerHTML=frames+(i?'<b>'+esc(titleFor(i))+'</b>':'');
        terrain.append(actor);return actor;
      });
      pose();
    }
    const buddy=find('#walkCompanion');
    if(buddy){
      buddy.value=String(party()[1]?.i||0);
      buddy.onchange=()=>{state.companion=Number(buddy.value);cast();invalidate();persist();};
    }
    function unpack(){
      find('#bagCount').textContent=' · '+state.bag.length+' / 3';
      write.disabled=state.bag.length!==3;
      write.hidden=!editor.hidden;
      bag.innerHTML=Array.from({length:3},(_,slot)=>{
        if(!state.bag[slot]) return '<span aria-hidden="true"></span>';
        const [id,name]=item(...state.bag[slot]);
        return `<button type="button" data-drop="${slot}" aria-label="Remove ${esc(name)}" title="Remove ${esc(name)}">${keepsakeIcon(id)}</button>`;
      }).join('');
      stops.forEach((el,i)=>{
        el.setAttribute('aria-pressed',i===destination);
        const got=state.bag.some(([n])=>n===i);
        el.classList.toggle('gathered',got);
        el.setAttribute('aria-label',TRACKS[i].place+(got?', collected':''));
        markers[i].classList.toggle('here',i===state.at);
      });
    }
    function greet(){
      const n=state.at, picked=state.bag.find(([i])=>i===n);
      const line=picked?item(...picked)[2]:state.bag.length===3?'Your bag is full. Write your story or remove an item to swap it.':
        ['Everything here has a secret. Which one would you take?','These came out of the same book. They all want different endings.','The tide brought these in. What was on the other shore?','I’d trade any of these for a good story.','Pick a prop. The curtain goes up in a minute.'][n];
      choices.innerHTML=finds[n].map(([id,name])=>`<button type="button" data-find="${id}" aria-pressed="${picked?.[1]===id}" ${!picked&&state.bag.length>=3?'disabled':''}>${keepsakeIcon(id)}<span>${esc(name)}</span></button>`).join('');
      find('.walk-dialogue').innerHTML=`<b>${esc(guides[n].name)}</b> ${esc(line)}`;
      unpack();
    }
    function arrive(){
      frame=0;x=pos[destination];state.at=destination;
      pose();greet();persist();soundCue('visit',TRACKS[state.at].id);
    }
    function step(time){
      if(!active()){ frame=0;return; }
      const gap=pos[destination]-x;
      const dist=Math.min(Math.max(time-last,0),50)*.51;
      if(Math.abs(gap)<=dist || motionOff()){ arrive();return; }
      direction=Math.sign(gap);x+=direction*dist;stride+=dist*.145;
      last=time;pose(true);frame=requestAnimationFrame(step);
    }
    function walk(i){
      if(!editor.hidden || !active()) return;
      destination=clamp(0,4,i);cancelAnimationFrame(frame);
      if(motionOff() || pos[destination]===x){arrive();return}
      find('.walk-dialogue').textContent='Walking to '+TRACKS[destination].place.replace('The ','the ')+'…';
      choices.querySelectorAll('button').forEach(b=>b.disabled=true);
      stops.forEach((el,n)=>el.setAttribute('aria-pressed',n===destination));
      last=performance.now();frame=requestAnimationFrame(step);
    }
    stops.forEach((el,i)=>el.onclick=()=>walk(i));
    scene.onclick=e=>{
      const rect=terrain.getBoundingClientRect();
      const target=(e.clientX-rect.left)*1200/rect.width;
      const closest=pos.reduce((a,v,i)=>Math.abs(v-target)<Math.abs(pos[a]-target)?i:a,0);
      walk(closest===destination && Math.abs(target-pos[closest])>56?closest+Math.sign(target-pos[closest]):closest);
    };
    panel.onkeydown=e=>{
      if(!editor.hidden || e.altKey || e.metaKey || e.ctrlKey || e.target.matches('select,input,textarea')) return;
      if(['ArrowLeft','ArrowRight'].includes(e.key)){
        e.preventDefault();
        if(!e.repeat) walk(destination+(e.key==='ArrowRight'?1:-1));
      }
      if(e.target===scene && ['Enter',' '].includes(e.key)){
        e.preventDefault();choices.querySelector('button:enabled')?.focus();
      }
    };
    choices.onclick=e=>{
      const b=e.target.closest('[data-find]');
      if(!b || frame || !active()) return;
      const id=b.dataset.find;
      const old=state.bag.findIndex(([n])=>n===state.at);
      if(old<0 && state.bag.length===3) return;
      const entry=[state.at,id];
      if(old<0) state.bag.push(entry);else state.bag[old]=entry;
      invalidate();greet();persist();soundCue('draft');
      choices.querySelector('[aria-pressed=true]').focus({preventScroll:true});
    };
    bag.onclick=e=>{
      const b=e.target.closest('[data-drop]');
      if(!b || !active()) return;
      state.bag.splice(Number(b.dataset.drop),1);
      invalidate();play.hidden=false;editor.hidden=true;
      walk(destination);
      unpack();stops[destination].focus();
    };
    function compose(){
      play.hidden=true; editor.hidden=false; unpack();
      find('.story-hints').innerHTML=state.bag.map(pair=>{
        const [,name,line]=item(...pair);
        return `<p><b>${esc(name)}</b> · ${esc(line)}</p>`;
      }).join('');
      heading.focus();
    }
    write.onclick=()=>{ if(frame){cancelAnimationFrame(frame);arrive();} compose(); };
    find('#backToWalk').onclick=()=>{
      play.hidden=false;editor.hidden=true;
      unpack();pose();write.focus();
    };
    preview.onclick=async()=>{
      if(!state.story.trim() || !active()) return;
      preview.disabled=true; message.textContent='Drawing the page…';
      const turn=revision, next=document.createElement('canvas');
      const items=state.bag.map(pair=>{
        const [id,name]=item(...pair);
        return {name,icon:keepsakeIcon(id),place:TRACKS[pair[0]].place};
      });
      try{
        await drawStoryPrint(next,{title:state.title.trim()||'A story walk',story:state.story.trim(),items,crew:party(),night:isMoonlit()});
        if(!active()||turn!==revision) return;
        canvas.width=next.width;canvas.height=next.height;
        canvas.getContext('2d').drawImage(next,0,0);
        zoom.hidden=canvas.hidden=false;save.disabled=false;message.textContent='Your page is ready.';
        canvas.scrollIntoView({block:'nearest'});
      }catch{if(turn===revision)message.textContent='Couldn’t draw your page. Your story is still here.';}
      finally{if(turn===revision)preview.disabled=false;}
    };
    save.onclick=async()=>{
      const turn=revision;
      save.disabled=true;
      try{
        const data=await new Promise(resolve=>canvas.toBlob(resolve));
        if(turn!==revision || !active()) return;
        await saveStudioImage(data,'builder-quest-story.png');
        message.textContent='Story saved as a picture.';
      }catch{message.textContent='Download stopped.';}
      finally{if(turn===revision)save.disabled=false;}
    };
    find('#resetWalk').onclick=()=>{
      if(!active() || !confirm('Clear this story and all three keepsakes? Gallery prints will stay.')) return;
      state.at=0;destination=0;x=pos[0];state.bag=[];
      state.title=state.story=heading.value=text.value='';
      editor.hidden=true;play.hidden=false;
      cancelAnimationFrame(frame);frame=0;
      remember.checked=false;invalidate();persist();pose();greet();
      stops[0].focus();
    };
    const resize=new ResizeObserver(()=>{if(!play.hidden) pose();});
    resize.observe(scene);
    panel.onclose=()=>{resize.disconnect();cancelAnimationFrame(frame);panel.remove();};
    panel.querySelector('.x').onclick=()=>panel.close();
    panel.showModal();cast();greet();invalidate();
    if(state.bag.length===3 && state.story) compose();
    panel.scrollTop=0;
  }
  return {open};
})();
