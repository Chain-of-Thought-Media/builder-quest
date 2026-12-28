// The gallery is a local shelf of PNGs. No evidence, account names or public URLs.
const Gallery = (()=>{
  const kinds = new Map([
    ['naming',['Project sign','#namingPng','sq-name']],
    ['mail',['Post Office','#mailPng','sq-postcard']],
    ['town',['Town postcard','#savePostcard','m1']], ['villager',['Pixel comic','#saveComic','w1']],
    ['founder',['Pitch card','#pitchCard [data-export]','f1']], ['shop',['Shop sign','#shopPoster','s1']],
    ['demo',['Demo invite','#demoSave','x1']], ['portrait',['Town portrait','#portraitSave']],
    ['island',['Island map','#islandSave','sq-map']], ['almanac',['Seasonal almanac','#almanacSave','sq-almanac']],
    ['garden',['Garden print','#gardenSave','sq-garden']],
    ['recipe',['Recipe card','#recipeSave','sq-recipe']],
    ['poem',['Poem print','#poemSave','w2']],
    ['jar',['Idea jar','#jarSave','m2']],
    ['story',['Story walk','#storySave']],
    ['party',['Party portrait','#partySave']],
    ['emote',['Sticker pose','#poseSave']],
    ['character',['Character sticker','#sticker']], ['style',['Style card','#styleCard']]
  ]);
  const limit=12, full='Your gallery is full. Remove a print to make room.';
  const unavailable='Gallery storage is unavailable. Keep a downloaded copy instead.';
  const key=()=>S.sample || (S.uid && !S.live) ? null : savedQuestKey()?.replace('bq-saved:','bq-gallery:');
  const filename=kind=>'builder-quest-'+kind+'.png';
  function mark(owner,n){
    if(!owner || key()!==owner) return;
    try{
      if(n) localStorage.setItem(owner,String(n));
      else localStorage.removeItem(owner);
    }catch{}
    document.querySelectorAll('[data-gallery-count]').forEach(el=>el.textContent=n?' ('+n+')':'');
  }
  function button(){
    let n=0;
    try{ if(key()) n=Number(localStorage.getItem(key())); }catch{}
    return '<button type="button" class="btn" data-gallery aria-haspopup="dialog">Your gallery<span data-gallery-count>'+
      (n>0 && n<=limit?' ('+n+')':'')+'</span></button>';
  }
  // Read, check capacity and insert in one transaction so two open tabs cannot evict work.
  function records(owner,change){
    return new Promise((resolve,reject)=>{
      if(!owner || owner!==key()) return reject();
      const request=indexedDB.open(owner,1);
      request.onupgradeneeded=()=>request.result.createObjectStore('prints',{keyPath:'id',autoIncrement:true});
      request.onerror=()=>reject();
      request.onsuccess=()=>{
        const db=request.result;
        db.onversionchange=()=>db.close();
        if(owner!==key()){ db.close(); reject(); return; }
        const tx=db.transaction('prints',change?'readwrite':'readonly'), store=tx.objectStore('prints');
        let rows;
        tx.onabort=()=>reject();
        tx.oncomplete=()=>{
          if(owner!==key()) return reject();
          mark(owner,rows.length);
          if(change) window.dispatchEvent(new Event("gallerychange"));
          resolve(rows.reverse());
        };
        const all=store.getAll();
        all.onsuccess=()=>{
          rows=all.result.filter(r=>Number.isSafeInteger(r.id) && kinds.has(r.kind) && r.data instanceof Blob && r.data.type==='image/png');
          if(change?.remove){
            store.delete(change.remove);
            rows=rows.filter(r=>r.id!==change.remove);
          }else if(change){
            if(rows.length>=limit || rows.reduce((n,r)=>n+r.data.size,change.data.size)>24*1024*1024){
              reject(full); tx.abort(); return;
            }
            const add=store.add(change);
            add.onsuccess=()=>rows.push({...change,id:add.result});
          }
        };
        db.close();
      };
    });
  }
  function offer(data,name){
    const owner=key(), kind=[...kinds.keys()].find(k=>filename(k)===name);
    if(!owner || !kind || data.type!=='image/png') return;
    const host=kind==='emote'?document.querySelector('#emotes[open]'):
      kind==='party'?document.querySelector('#partyDialog[open]'):
      kind==='story'?document.querySelector('#storyWalk[open]'):dlg.open?body:null;
    const anchor=host?.querySelector(kinds.get(kind)[1]);
    if(!anchor) return;
    host.querySelector('.pin-print')?.remove();
    const wrap=document.createElement('div');
    wrap.className='pin-print';
    wrap.innerHTML='<button class="btn" type="button">Keep in gallery</button><span role="status" class="note">Visible to anyone using this browser profile. Only on this device.</span>';
    // Show exactly which exported version will be kept, even after an edit.
    const proof=new Image();
    proof.alt=kinds.get(kind)[0]+' print';
    const url=URL.createObjectURL(data);
    proof.onload=proof.onerror=()=>URL.revokeObjectURL(url);
    proof.src=url;
    wrap.prepend(proof);
    (anchor.closest('.row')||anchor).after(wrap);
    const btn=wrap.querySelector('button'), status=wrap.querySelector('span');
    btn.onclick=async()=>{
      btn.disabled=true;
      try{
        const rows=await records(owner,{kind,data,at:Date.now()});
        status.textContent='Kept on this device · '+rows.length+' / '+limit;
        btn.textContent='View gallery';
        btn.onclick=open;
        soundCue('draft');
      }catch(error){
        status.textContent=error===full?full:unavailable;
        if(error===full){ btn.textContent='Manage gallery'; btn.onclick=open; }
      }finally{ btn.disabled=false; }
    };
  }
  async function open(){
    const owner=key();
    if(!owner){ toast('Wait for your progress to load.'); return; }
    if(document.getElementById('gallery')) return;
    const panel=document.createElement('dialog');
    panel.id='gallery'; panel.setAttribute('aria-labelledby','galleryTitle');
    panel.innerHTML=`<div class="dlg"><div class="dlg-h"><div><p class="eyebrow">Creative studio</p><h2 id="galleryTitle">Your gallery</h2></div>
      <button type="button" class="x" aria-label="Close gallery">✕</button></div>
      <p class="note">Private to this browser profile. Keep downloaded copies of favorites. Clearing site data${window.BQHost?' or signing out':''} removes your prints.</p>
      <div role="status" class="note">Opening gallery…</div><div class="print-wall"></div></div>`;
    document.body.append(panel);
    const wall=panel.querySelector('.print-wall'), status=panel.querySelector('[role=status]');
    let rows=[], urls=[];
    const release=()=>{ urls.forEach(u=>URL.revokeObjectURL(u)); urls=[]; };
    panel.onclose=()=>{release(); panel.remove();};
    panel.querySelector('.x').onclick=()=>panel.close();
    panel.showModal();
    function display(focusIndex){
      if(!panel.open || key()!==owner) return;
      release();
      urls=rows.map(r=>URL.createObjectURL(r.data));
      status.textContent=rows.length+' / '+limit+' prints';
      const collected=new Set(rows.map(r=>kinds.get(r.kind)[2]));
      wall.innerHTML=`<div class="print-stamps" aria-label="Studio collection">${DESKS.map(d=>`<span class="${collected.has(d.id)?'kept':''}"><img width="48" height="44" src="${d.image}" alt="${esc(d.name)} · ${collected.has(d.id)?'collected':'missing'}"></span>`).join('')}</div>
        ${rows.length?`<button type="button" class="btn" id="composePoster">Make an exhibition poster</button><div class="print-grid">${rows.map(({kind,at,id},i)=>`<button type="button" class="print-tile" data-print="${i}"><img src="${urls[i]}" alt=""><b>${kinds.get(kind)[0]}</b><small>#${id} · ${esc(new Date(at).toLocaleDateString())}</small></button>`).join('')}</div>`:
          '<div class="empty"><b>Hang your first print</b>Save a PNG from a studio, your wardrobe or a town portrait. Choose “Keep in gallery” after downloading.</div>'}
        ${dlg.open || document.querySelector('#storyWalk[open]')?'':'<div class="row">'+DESKS.map(d=>`<button class="pick" type="button" data-make="${d.id}">${esc(d.name)} →</button>`).join('')+'</div>'}`;
      const compose=wall.querySelector('#composePoster');
      if(compose) compose.onclick=()=>composePortfolio(wall,
        rows.map((r,i)=>({name:kinds.get(r.kind)[0]+' #'+r.id,url:urls[i]})),
        ()=>{display();wall.querySelector('#composePoster')?.focus();},
        ()=>owner===key() && panel.open);
      wall.querySelectorAll('[data-make]').forEach(btn=>btn.onclick=()=>{panel.close();openQuest(btn.dataset.make);});
      wall.querySelectorAll('[data-print]').forEach(btn=>btn.onclick=()=>inspect(Number(btn.dataset.print)));
      if(focusIndex!=null) (wall.querySelectorAll('[data-print]')[focusIndex]||panel.querySelector('.x')).focus();
    }
    function inspect(i){
      const row=rows[i];
      wall.innerHTML=`<h3>${kinds.get(row.kind)[0]} · #${row.id}</h3><img class="print-large" src="${urls[i]}" alt="${kinds.get(row.kind)[0]}">
        <div class="row"><button class="btn">← All prints</button><button class="btn cta">Save PNG</button><button class="btn">Zoom</button><button class="btn link">Remove</button></div>`;
      const [back,save,enlarge,remove]=wall.querySelectorAll('button');
      enlarge.onclick=()=>magnifyPrint(wall.querySelector('.print-large'),kinds.get(row.kind)[0]);
      back.onclick=()=>display(i);
      back.focus({preventScroll:true});
      save.onclick=async()=>{
        if(owner!==key()) return;
        try{ await saveStudioImage(row.data,filename(row.kind),false); status.textContent='PNG ready.'; }
        catch{ status.textContent='Download stopped.'; }
      };
      remove.onclick=async()=>{
        if(!confirm('Remove this print from this browser? Your drafts and downloads will stay.')) return;
        remove.disabled=true;
        try{ rows=await records(owner,{remove:row.id}); display(Math.min(i,rows.length-1)); }
        catch{ status.textContent='Couldn’t remove this print.'; remove.disabled=false; }
      };
    }
    try{ rows=await records(owner); display(); }
    catch{ status.textContent=unavailable; }
  }
  document.addEventListener('click',e=>{if(e.target.closest('[data-gallery]')) open();});
  async function prints(){
    return (await records(key())).map(({id,kind,data,at})=>({id,data,at,name:kinds.get(kind)[0]+' #'+id}));
  }
  return {offer,open,button,prints};
})();

// A phone preview often shrinks body text below reading size. Inspect the same
// pixels locally with zoom and keyboard/pointer panning, without starting a save.
function magnifyPrint(source,label){
  if(!source?.isConnected || source.hidden || document.getElementById('loupe')) return;
  const viewer=document.createElement('dialog');
  viewer.id='loupe'; viewer.setAttribute('aria-label',label);
  viewer.innerHTML=`<div class="row">
    <button class="btn" type="button" aria-label="Zoom out">−</button>
    <output aria-live="polite"></output>
    <button class="btn" type="button" aria-label="Zoom in">+</button>
    <button class="btn" type="button">Fit</button>
    <button class="x" type="button" aria-label="Close zoom">✕</button>
    </div><div tabindex="0" class="pan-print" role="region" aria-label="Pan picture with arrow keys or swipe"></div>`;
  const area=viewer.querySelector('.pan-print');
  const [minus,plus,fit,close]=viewer.querySelectorAll('button');
  const image=source.cloneNode(false);
  image.removeAttribute('id'); image.removeAttribute('class');
  image.setAttribute('role','img'); image.setAttribute('aria-label',label);
  if(source.tagName==='CANVAS') image.getContext('2d').drawImage(source,0,0);
  area.append(image);
  document.body.append(viewer); viewer.showModal();
  let zoom=1;
  function move(next){
    const x=(area.scrollLeft+area.clientWidth/2)/area.scrollWidth;
    const y=(area.scrollTop+area.clientHeight/2)/area.scrollHeight;
    zoom=Math.max(1,Math.min(5,next));
    image.style.width=(zoom*100)+'%';
    viewer.querySelector('output').textContent=Math.round(zoom*100)+'%';
    minus.disabled=zoom<=1;plus.disabled=zoom>=5;
    area.scrollLeft=x*area.scrollWidth-area.clientWidth/2;
    area.scrollTop=y*area.scrollHeight-area.clientHeight/2;
  }
  plus.onclick=()=>move(zoom+.5);
  minus.onclick=()=>move(zoom-.5);
  fit.onclick=()=>move(1);
  close.onclick=()=>viewer.close();
  viewer.onclose=()=>viewer.remove();
  viewer.onkeydown=e=>{
    if(e.ctrlKey || e.metaKey || e.altKey) return;
    if(e.key==='+' || e.key==='=') move(zoom+.5);
    if(e.key==='-') move(zoom-.5);
  };
  let origin;
  area.onpointerdown=e=>{
    if(e.pointerType!=='mouse' || e.button!==0) return;
    origin=[e.clientX+area.scrollLeft,e.clientY+area.scrollTop];
    area.setPointerCapture(e.pointerId);e.preventDefault();area.focus();
  };
  area.onpointermove=e=>{
    if(!origin||!area.hasPointerCapture(e.pointerId)) return;
    area.scrollLeft=origin[0]-e.clientX;
    area.scrollTop=origin[1]-e.clientY;
  };
  area.onlostpointercapture=()=>{origin=null;};
  move(1);area.focus();
}
