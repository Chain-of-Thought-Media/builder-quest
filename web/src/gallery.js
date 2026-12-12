// The gallery is a local shelf of PNGs. No evidence, account names or public URLs.
const Gallery = (()=>{
  const kinds = new Map([
    ['town',['Town postcard','#savePostcard','m1']], ['villager',['Pixel comic','#saveComic','w1']],
    ['founder',['Pitch card','#pitchCard [data-export]','f1']], ['shop',['Shop sign','#shopPoster','s1']],
    ['demo',['Demo invite','#demoSave','x1']], ['portrait',['Town portrait','#portraitSave']],
    ['party',['Party portrait','#partySave']],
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
    if(!owner || !kind || !dlg.open || data.type!=='image/png') return;
    const host=kind==='party'?document.querySelector('#partyDialog[open]'):body;
    const anchor=host?.querySelector(kinds.get(kind)[1]);
    if(!anchor) return;
    host.querySelector('.pin-print')?.remove();
    const wrap=document.createElement('div');
    wrap.className='pin-print';
    wrap.innerHTML='<button class="btn" type="button">Keep in gallery</button><span role="status" class="note">Visible to anyone using this browser profile. Only on this device.</span>';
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
        ${rows.length?`<button type="button" class="btn" id="composePoster">Make an exhibition poster</button><div class="print-grid">${rows.map(({kind,at},i)=>`<button type="button" class="print-tile" data-print="${i}"><img src="${urls[i]}" alt=""><b>${kinds.get(kind)[0]}</b><small>${esc(new Date(at).toLocaleDateString())}</small></button>`).join('')}</div>`:
          '<div class="empty"><b>Hang your first print</b>Save a PNG from a studio, your wardrobe or a town portrait. Choose “Keep in gallery” after downloading.</div>'}
        ${dlg.open?'':'<div class="row">'+DESKS.map(d=>`<button class="pick" type="button" data-make="${d.id}">${esc(d.name)} →</button>`).join('')+'</div>'}`;
      const compose=wall.querySelector('#composePoster');
      if(compose) compose.onclick=()=>composePortfolio(wall,
        rows.map((r,i)=>({name:kinds.get(r.kind)[0],url:urls[i]})),
        ()=>{display();wall.querySelector('#composePoster')?.focus();},
        ()=>owner===key() && panel.open);
      wall.querySelectorAll('[data-make]').forEach(btn=>btn.onclick=()=>{panel.close();openQuest(btn.dataset.make);});
      wall.querySelectorAll('[data-print]').forEach(btn=>btn.onclick=()=>inspect(Number(btn.dataset.print)));
      if(focusIndex!=null) (wall.querySelectorAll('[data-print]')[focusIndex]||panel.querySelector('.x')).focus();
    }
    function inspect(i){
      const row=rows[i];
      wall.innerHTML=`<h3>${kinds.get(row.kind)[0]}</h3><img class="print-large" src="${urls[i]}" alt="${kinds.get(row.kind)[0]}">
        <div class="row"><button class="btn">← All prints</button><button class="btn cta">Save PNG</button><button class="btn link">Remove</button></div>`;
      const [back,save,remove]=wall.querySelectorAll('button');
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
  return {offer,open,button};
})();
