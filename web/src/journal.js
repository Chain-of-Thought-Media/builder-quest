/* The journal keeps only cosmetic choices in this browser. Every earned pin comes from the game. */
const {applyLivery, liverySignature, publicPalette, roofPaint, flagPaint, openJournal} = (()=>{
  const paints = [
    ['Original',null],
    ['Lagoon',['#afffea','#2bcba5','#17818a','#174266']],
    ['Poppy',['#ffcc83','#fe6542','#c72b52','#662451']],
    ['Iris',['#fcbaff','#ad77ff','#6536b8','#33275e']],
    ['Honey',['#fff397','#ffbd2f','#e77713','#813724']],
    ['Ocean',['#a7efff','#35a5ff','#2564bd','#233560']],
    ['Slate',['#bbd9f1','#7292bc','#485981','#252949']],
  ];
  const key = ()=>S.sample ? null : savedQuestKey()?.replace('bq-saved:','bq-journal:');
  const pigment = i=>Number.isInteger(i) && paints[i] ? i : 0;
  function read(){
    const k = key();
    let data;
    try{ if(k) data = JSON.parse(localStorage.getItem(k)); }catch{}
    return {
      roofs:Object.fromEntries(TRACKS.map(t=>[t.id,pigment(data?.roofs?.[t.id])])),
      flag:pigment(data?.flag),
      pins:[...new Set(arr(data?.pins).filter(qById))].slice(0,3),
    };
  }
  let colors;
  function applyLivery(){
    colors = read();
    return liverySignature();
  }
  function publicPalette(draw){
    // Visits never inherit the viewer's private paint choices.
    const prior=colors;
    colors={flag:0,roofs:Object.fromEntries(TRACKS.map(t=>[t.id,0]))};
    try{return draw()}finally{colors=prior}
  }
  function liverySignature(){
    return [colors.flag,...Object.values(colors.roofs)].join('-');
  }
  function roofPaint(track,original){ return paints[colors?.roofs[track]]?.[1] || original; }
  function flagPaint(original){ return paints[colors?.flag]?.[1] || original; }

  // Die-cut enamel motifs. Undiscovered secrets stay out of the album.
  const motifs = {
    m1:'M2 11L12 3L22 11H19V21H5V11ZM10 21V14H14V21',
    m2:'M6 3H18V6H6ZM7 6V8L5 11V19Q5 22 12 22T19 19V11L17 8V6M10 15L12 12L14 15L12 18Z',
    m3:'M4 8L9 3H17L21 7L17 11L14 8L6 21L3 18L11 7L8 6Z',
    m4:'M3 7H21V13Q21 18 15 17L12 14L9 17Q3 18 3 13ZM6 11H10M8 9V13M15 12H16M18 10H19',
    w1:'M12 6Q6 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q18 3 12 6V20',
    w2:'M4 21L16 9M6 19L7 10Q10 3 21 3L20 9L16 10L19 11L14 16Z',
    w3:'M3 9L20 3V19L3 14ZM6 15L8 21H12L10 16M15 6V16',
    w4:'M6 8V3H18V8M6 17H3V8H21V17H18M6 13H18V21H6ZM9 17H15',
    f1:'M9 17H15Q15 15 18 12A7 7 0 1 0 6 12Q9 15 9 17ZM10 21H14M9 9L12 12L15 9M12 12V17',
    f2:'M3 15V11A9 9 0 0 1 21 11V15M3 12H7V20H3ZM17 12H21V20H17Z',
    f3:'M12 2L21 6Q21 18 12 22Q3 18 3 6ZM7 11L11 15L17 8',
    f4:'M2 9L12 3L22 9ZM4 20H20M6 10V17M12 10V17M18 10V17',
    s1:'M3 11L5 4H19L21 11Q18 15 15 11Q12 15 9 11Q6 15 3 11ZM5 13V21H19V13M10 21V16H14V21',
    s2:'M3 3H13L22 12L12 22L3 13ZM8 7V9',
    s3:'M12 2A10 10 0 1 0 12.1 2M15 8H10Q6 8 10 12H14Q18 16 14 16H9M12 6V18',
    s4:'M3 10Q6 2 16 6L20 9M20 4V9H15M21 14Q18 22 8 18L4 15M4 20V15H9',
    x1:'M3 5H21V17H3ZM10 9L15 11L10 13ZM12 17V21M8 21H16',
    x2:'M9 6A3 3 0 0 1 15 6V11A3 3 0 0 1 9 11ZM5 11A7 7 0 0 0 19 11M12 18V22M9 22H15',
    x3:'M4 20H15V4H4ZM9 12H22L18 8M22 12L18 16',
    x4:'M12 11L7 22H17ZM8 7Q4 11 8 15M16 7Q20 11 16 15M5 3Q-2 11 5 18M19 3Q26 11 19 18',
    'p-suno':'M9 16V5L20 3V14M9 8L20 6M9 16A3 3 0 1 1 8.99 16M20 14A3 3 0 1 1 19.99 14',
    'p-dreamforge':'M12 2L21 7V17L12 22L3 17V7ZM3 7L12 12L21 7M12 12V22',
    'p-substack':'M4 4H20M4 8H20M4 12H20V22L12 17L4 22Z',
    'p-lovable':'M7 2H17V22H7ZM11 18H13M10 6H14',
    'p-elevenlabs':'M3 10V14M7 6V18M12 3V21M17 8V16M21 10V14',
    'sq-almanac':'M3 6H21V21H3ZM7 3V8M17 3V8M4 11H20M8 15H9M13 15H16',
    'sq-postcard':'M2 5H22V19H2ZM3 17L9 10L13 14L16 12L21 17M16 8H17',
    'sq-name':'M3 9H21V19H3ZM10 9V5H14V9M7 14H11M15 14H17',
    'sq-map':'M2 6L9 3L15 6L22 3V18L15 21L9 18L2 21ZM9 3V18M15 6V21',
    'sq-gift':'M2 9H22V13H2ZM4 13V21H20V13M12 21V9Q2 9 6 4Q10 2 12 9Q14 2 18 4Q22 9 12 9',
    'sq-garden':'M12 22V12Q12 4 22 4Q22 12 12 12ZM12 17Q2 17 2 8Q12 8 12 17Z',
    'sq-thanks':'M2 5H22V19H2ZM2 5L12 13L22 5',
    'sq-recipe':'M4 11H20V15Q20 20 12 20T4 15ZM2 12H4M20 12H22M8 8L10 4M14 8L16 4',
    'sq-taste':'M3 3V10Q7 17 11 10V3M7 3V21M18 3Q11 13 18 13V21M18 3V13',
    owl:'M4 3L8 7H16L20 3V14Q20 22 12 22T4 14ZM8 11H9M15 11H16M11 15L12 17L13 15',
    hat:'M3 19L12 2L21 19ZM7 12L16 15M9 8L14 10',
    back:'M9 4L3 10L9 16M3 10H16Q23 10 18 19',
    wind:'M2 9H15Q21 9 17 4H14M2 13H20M6 17H13Q19 17 15 21',
    smith:'M5 20L3 21L4 15L16 3L21 8L9 20ZM13 6L18 11M5 14L10 19',
    heart:'M12 21L4 13Q-2 3 7 3Q11 3 12 7Q13 3 17 3Q26 3 20 13Z',
  };
  function enamel(pin){
    const id = 'pin'+(++gid);
    const ink = pin.got ? 'var(--ink)' : 'var(--muted)';
    const rim = pin.got ? ['#fff5ca','#be7437','#ffe78b','#9c542b'] : ['var(--line)','var(--line)','var(--muted)','var(--line)'];
    const face = pin.got ? `var(${trackOf(pin.track).c})` : 'var(--sunk)';
    const path = motifs[pin.id] || motifs.heart;
    return `<svg class="enamel" aria-hidden="true" viewBox="0 0 80 86">
      <defs><linearGradient id="${id}" x2=".5" y2="1">${rim.map((c,i)=>`<stop offset="${i/3}" stop-color="${c}"/>`).join('')}</linearGradient></defs>
      <path d="M21 45L13 81L29 75L37 83L42 57L47 83L55 75L70 81L59 45Z" fill="${face}" stroke="${ink}" stroke-width="2"/>
      <path d="M40 2L53 7L65 9L69 20L77 31L74 45L69 57L57 62L40 71L23 62L11 57L6 45L3 31L11 20L15 9L27 7Z" fill="url(#${id})" stroke="${ink}" stroke-width="2"/>
      <circle cx="40" cy="35" r="27" fill="${face}" stroke="#422549" stroke-width="2"/>
      <path d="M15 35Q20 2 57 17L33 40Z" fill="#fff" opacity=".2"/>
      <g transform="translate(16 11) scale(2)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">
        <path d="${path}" fill="none" stroke="${pin.got?'var(--on-track)':ink}"/>
      </g>
      <path d="M11 22L13 13L19 10L14 9L12 3L9 10L3 13L9 15Z" fill="${rim[0]}"/>
    </svg>`;
  }

  function openJournal(firstPage='case'){
    const scope = key();
    if(S.sample || dlg.open) return;
    if(!scope || (S.uid && !S.live)){ toast('Waiting for your game to load. Try again in a moment.'); return; }
    const d = derive(S.subs);
    const projects = Q.filter(q=>!q.future || d.done[q.id]).map(q=>({
      id:q.id, track:q.track, name:q.badge, title:q.title, got:d.done[q.id], q
    }));
    const earned = projects.filter(p=>p.got).sort((a,b)=>b.got.at-a.got.at);
    const extras = HIDDEN.filter(h=>d.hidden.has(h.id)).map(h=>({...h,title:h.hint,got:true}));
    const helpers = S.live ? helpNow().helpers.get(S.uid)?.badges || [] : [];
    for(const name of helpers) extras.push({id:'helper-'+name,track:'show',name,title:'Helped a fellow builder',got:true});
    const style = read();
    style.pins = style.pins.filter(id=>d.done[id]);
    let track='maker', selected=earned[0] || projects[0], filter='';
    body.innerHTML=`<div class="dlg collector">
      <div class="dlg-h"><div><p class="eyebrow">My room · ${earned.length} project${earned.length===1?"":"s"}</p><h2 id="dlgTitle">Collector’s journal</h2></div>
        <button class="x" id="dlgX" aria-label="Close">✕</button></div>
      <div class="collector-views" role="group" aria-label="Journal pages">
        <button data-book="case">Trophies</button><button data-book="pins">Pin album</button><button data-book="gear">Wardrobe</button><button data-book="colors">Town colors</button>
      </div>
      <div id="bookPage"></div><p class="note" id="bookNote" role="status"></p>
    </div>`;
    const page=body.querySelector('#bookPage'), note=body.querySelector('#bookNote');
    body.querySelector('#dlgX').onclick=()=>dlg.close();
    function save(patch){
      if(scope!==key()) return false;
      try{
        localStorage.setItem(scope, JSON.stringify({...read(),...patch}));
        applyLivery(); note.textContent='Saved in this browser.'; return true;
      }catch{ note.textContent='Couldn’t save. Check your browser storage and try again.'; return false; }
    }
    function show(view){
      note.textContent='';
      body.querySelectorAll('[data-book]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.book===view));
      if(view==='gear'){ Wardrobe.catalog(page); return; }
      if(view==='colors'){ swatches(); return; }
      if(view==='case'){
        const pinned=style.pins.map(id=>earned.find(p=>p.id===id));
        const trophies=pinned.length?pinned:earned.slice(0,3);
        page.innerHTML=`<div class="trophy-case"><p class="eyebrow">${pinned.length?'My favorites':'Newest projects'}</p>
          <div class="trophy-rack">${[0,1,2].map(i=>{
            const p=trophies[i];
            return p ? `<button data-inspect="${esc(p.id)}">${enamel(p)}<span>${esc(p.name)}</span></button>`
              : '<button data-inspect="" aria-label="Browse the pin album"><span aria-hidden="true">＋</span></button>';
          }).join('')}</div></div>
          ${earned.length?`<h3>Finished projects</h3><p class="note">Choose up to three favorites for your shelf. Only you see this selection.</p>
            <div class="trophy-projects">${earned.map(p=>{
              const on=style.pins.includes(p.id);
              return `<div><button data-inspect="${esc(p.id)}">${enamel(p)}<span><b>${esc(p.q.id==='m1' && shownTownName() || p.q.id==='m3' && shownTool() || p.title)}</b><small>${esc(p.name)} · ${p.got.tier==='claimed'?'Legacy log':esc(new Date(p.got.at).toLocaleDateString())}</small></span></button>
                <button data-fave="${esc(p.id)}" aria-pressed="${on}" aria-label="Favorite ${esc(p.name)}">${on?'★':'☆'}</button></div>`;
            }).join('')}</div>`:
            `<p>${practice?'Practice drafts stay in your work library. Play on Claude to earn your first pin.':'Finish a quest with Ada to display your first project here.'}</p><button class="btn cta" data-inspect="">Explore the pin album</button>`}`;
        page.querySelectorAll('[data-inspect]').forEach(b=>b.onclick=()=>{
          selected=earned.find(p=>p.id===b.dataset.inspect)||selected; filter=''; show('pins');
          page.querySelector('#albumTrack').focus();
        });
        page.querySelectorAll('[data-fave]').forEach(b=>b.onclick=()=>{
          const id=b.dataset.fave, pins=style.pins.includes(id)?style.pins.filter(x=>x!==id):[...style.pins,id];
          if(pins.length>3){ note.textContent='Your shelf is full. Remove a favorite to make room.'; return; }
          if(save({pins})){
            const position=page.querySelector('.trophy-projects').scrollTop;
            style.pins=pins; show('case');
            page.querySelector('.trophy-projects').scrollTop=position;
            page.querySelector(`[data-fave="${id}"]`).focus({preventScroll:true});
            note.textContent='Shelf updated in this browser.';
          }
        });
        return;
      }
      const items = [...projects,...extras];
      page.innerHTML=`<select id="albumTrack" aria-label="Filter pins">
        <option value="">All projects</option>${TRACKS.map(t=>`<option value="${t.id}">${t.name}</option>`).join('')}
        <option value="got">Collected</option></select>
        <div id="albumInfo" aria-live="polite"></div><div id="albumGrid"></div>`;
      const menu=page.querySelector('select'), grid=page.querySelector('#albumGrid'), info=page.querySelector('#albumInfo');
      function inspect(){
        grid.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pin===selected?.id)));
        if(!selected){ info.innerHTML='No collected pins yet. Open a quest to get started.'; return; }
        const p=selected, open=p.q && !p.q.future && (p.got || isOpen(p.q,d.done));
        info.innerHTML=`${enamel(p)}<div><p class="eyebrow">${p.got?p.got.tier==='claimed'?'Legacy log':'Collected':open?'Ready to try':'Locked'}</p>
          <h3>${esc(p.name)}</h3><p class="note">${esc(p.title)}</p>
          ${open?`<button class="btn link" data-q="${esc(p.id)}">${p.got?'View quest':'Start quest'} →</button>`:''}</div>`;
      }
      function list(){
        const visible=filter==='got'?items.filter(p=>p.got):projects.filter(p=>!filter||p.track===filter);
        if(!visible.includes(selected)) selected=visible[0];
        grid.innerHTML=visible.map(p=>`<button data-pin="${esc(p.id)}" class="${p.got?'collected':'unearned'}" aria-label="${esc(p.name)} · ${p.got?'Collected':'Not collected'}">${enamel(p)}${esc(p.name)}</button>`).join('');
        grid.querySelectorAll('button').forEach(b=>b.onclick=()=>{ selected=visible.find(p=>p.id===b.dataset.pin); inspect(); });
        inspect();
      }
      menu.value=filter;
      menu.onchange=()=>{ filter=menu.value; list(); };
      list();
    }
    function swatches(){
      page.innerHTML=`<div id="paintPreview" aria-label="Town color preview"></div>
        <label class="f" for="roofTrack">Roof colors<select id="roofTrack"><option value="all">All districts</option>
        ${TRACKS.map(t=>`<option value="${t.id}">${t.place}</option>`).join('')}</select></label>
        ${['roof','flag'].map(part=>`<div>${part==='flag'?'<b>Town flags</b>':''}
          <div class="paint-row" role="group" aria-label="${part==='roof'?'Roof':'Flag'} colors">
          ${paints.map(([name,c],i)=>`<button data-paint="${part}" data-color="${i}"><i style="background:${c?`linear-gradient(145deg,${c.join(',')})`:'linear-gradient(135deg,#4384d4,#a267ce,#ffdb56,#e75160)'}"></i>${name}</button>`).join('')}</div></div>`).join('')}
        <div class="row"><button class="btn cta" id="paintSave">Save colors</button>
          <button class="btn link" id="paintReset">Restore originals</button>
          <a href="#map" id="paintVisit" hidden>View town →</a></div>
        <p class="note">Choose a roof color for each district and a flag color for the whole town. Your choices stay in this browser.</p>`;
      const menu=page.querySelector('#roofTrack'); menu.value=track;
      const visit=page.querySelector('#paintVisit');
      visit.onclick=()=>dlg.close();
      function preview(){
        visit.hidden=true;
        const actual=colors;
        const stages=Rules.town(d.done,Q,TRACKS.map(t=>t.id));
        try{
          colors=style;
          page.querySelector('#paintPreview').innerHTML=TRACKS.map(t=>`<svg viewBox="26 0 248 210" class="${track===t.id?'chosen':''}" role="img" aria-label="${esc(t.place)}">${districtArt(t.id,stages[t.id].stage)}</svg>`).join('');
        }finally{ colors=actual; }
        page.querySelectorAll('[data-paint]').forEach(b=>{
          const i=Number(b.dataset.color);
          const on=b.dataset.paint==='flag'?style.flag===i:track==='all'?Object.values(style.roofs).every(x=>x===i):style.roofs[track]===i;
          b.setAttribute('aria-pressed',String(on));
        });
      }
      menu.onchange=()=>{ track=menu.value; preview(); };
      page.querySelectorAll('[data-paint]').forEach(b=>b.onclick=()=>{
        const i=Number(b.dataset.color);
        if(b.dataset.paint==='flag') style.flag=i;
        else for(const t of TRACKS) if(track==='all'||track===t.id) style.roofs[t.id]=i;
        note.textContent='Preview only. Save colors to update the map.'; preview();
      });
      page.querySelector('#paintSave').onclick=()=>{ if(save({roofs:style.roofs,flag:style.flag})) visit.hidden=false; };
      page.querySelector('#paintReset').onclick=()=>{
        style.flag=0;
        for(const t of TRACKS) style.roofs[t.id]=0;
        note.textContent='Previewing the original colors. Save to keep them.'; preview();
      };
      preview();
    }
    body.querySelectorAll('[data-book]').forEach(b=>b.onclick=()=>show(b.dataset.book));
    show(firstPage); dlg.showModal(); dlg.scrollTop=0;
    dlg.addEventListener('close', ()=>{
      if(!dlg.open && page.isConnected) body.replaceChildren();
    }, {once:true});
  }
  return {applyLivery,liverySignature,publicPalette,roofPaint,flagPaint,openJournal};
})();
