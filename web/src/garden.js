// The exported tracker shares the illustrated checklist with the editor.
// Only its plant names and flower choices travel with it, never ticks or proof.
function wireGarden(ev){
  const kinds=['Coral','Gold','Violet','Ivory'];
  const fresh=()=>[0,1].map(kind=>({kind,name:''}));
  const describe=plants=>'Tiny Garden Tracker\n'+plants.map(({name,kind},i)=>`${i+1}. ${kinds[kind]} pot: ${name}`).join('\n');
  function read(work){
    const [list,...notes]=work.split('\n\n');
    const rows=list.split('\n').slice(1);
    if(!rows.length || rows.length>5) return;
    const plants=[];
    for(const line of rows){
      const match=/^\d\. (\w+) pot: (.{1,28})$/.exec(line);
      if(!match || !kinds.includes(match[1]) || !match[2].trim()) return;
      plants.push({kind:kinds.indexOf(match[1]),name:match[2]});
    }
    if(list===describe(plants)) return {plants,notes:notes.join('\n\n')};
  }
  const restored=read(ev.value);
  if(ev.readOnly && !restored) return;

  // All shapes are fixed. No player text goes into SVG markup.
  function gardenArt(plants,icon=false){
    const ink='#282541',white='#fffbd9',gold='#ffce54',wood='#9c5044',leaf='#227458';
    const path=(c,d)=>`<path fill="${c}" d="${d}"/>`;
    const r=(c,x,y,w,h)=>path(c,`M${x} ${y}h${w}v${h}h-${w}Z`);
    const at=(x,y,s)=>`<g transform="translate(${x} ${y})">${s}</g>`;
    const repeat=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
    const star=(x,y)=>at(x,y,r(white,-1,-4,2,8)+r(white,-4,-1,8,2));
    function plant({kind,name,wet}){
      const [petal,shadow]=[['#ff7291','#c43b63'],['#ffe557','#ef9237'],['#c197ff','#844db8'],['#fffdf4','#a6ceda']][kind];
      const pot=path(ink,'M-15 -19H15V-10H12V-4H10V0H-10V-4H-12V-10H-15Z')+
        r(wood,-10,-12,20,6)+r(wood,-8,-6,16,4)+r('#ea8057',-8,-9,14,6)+
        r('#ffb064',-13,-17,26,5)+r(white,-10,-16,7,2)+r(shadow,7,-17,6,5)+r(petal,8,-16,4,3)+
        r(ink,-5,-8,2,2)+r(ink,3,-8,2,2)+r(ink,-1,-6,2,1);
      const stem=r(ink,-2,-38,5,19)+r('#8bc749',0,-38,2,17)+
        path(ink,'M-1 -22H-10V-25H-14V-34H-6V-31H-2ZM1 -26V-35H6V-38H14V-30H10V-27Z')+
        path(leaf,'M-2 -24H-8V-27H-12V-32H-7V-29H-4ZM3 -29V-33H7V-36H12V-31H8V-29Z')+
        r('#a4db51',-12,-32,5,3)+r('#a4db51',7,-36,5,3);
      // The silhouettes distinguish the flower choices as well as the colors.
      let flower=path(ink,'M-5 -13H5V-9H10V-5H13V4H8V9H4V12H-5V9H-10V4H-13V-5H-9V-9H-5Z')+
        path(shadow,'M-3 -11H3V-7H8V-3H11V2H6V7H2V10H-3V7H-8V2H-11V-3H-7V-7H-3Z')+
        r(petal,-3,-11,6,19)+r(petal,-11,-3,21,5)+r(petal,-7,-7,14,12)+
        r(white,-6,-7,4,3)+r(ink,-4,-4,9,9)+r(gold,-2,-2,5,5)+r(white,-2,-2,2,2);
      if(kind===1) flower+=r(ink,-6,-6,12,12)+r(wood,-4,-4,8,8)+r(gold,-3,-3,2,2)+r(gold,1,1,2,2);
      if(kind===2) flower=path(ink,'M-11 -10H-7V-7H-3V-12H3V-7H7V-10H11V4H8V8H4V11H-4V8H-8V4H-11Z')+
        path(shadow,'M-9 -7H-8V-5H-1V-10H1V-5H8V-7H9V3H6V6H2V9H-2V6H-6V3H-9Z')+
        path(petal,'M-8 -5H-5V-2H-2V-5H3V-1H6V-4H9V2H5V5H-4V2H-8Z')+r(white,-7,-4,2,4);
      if(kind===3) flower=r(ink,-6,-13,12,26)+r(ink,-13,-6,26,12)+r(shadow,-4,-11,8,22)+
        r(shadow,-11,-4,22,8)+r(petal,-4,-11,8,19)+r(petal,-11,-4,22,6)+r(ink,-4,-4,8,8)+r(gold,-3,-3,6,6);
      if(icon) return flower;
      const bud=path(ink,'M-6 -36V-47H-3V-45H3V-47H6V-36Z')+r(shadow,-4,-43,8,5)+r(petal,-4,-43,5,4);
      const blossom=wet?`<g class="garden-bloom">${at(0,-46,flower)}${star(-15,-42)}${star(15,-52)}</g>`:bud;
      return (name.trim()?stem+blossom:at(0,9,stem))+pot;
    }
    const svg=(w,h,content)=>`<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" viewBox="0 0 ${w} ${h}" width="${w*5}" height="${h*5}" shape-rendering="crispEdges">${content}</svg>`;
    if(icon) return svg(32,30,at(16,15,plant(plants[0])));
    const cloud=(x,y)=>at(x,y,path(white,'M0 0V-3H6V-8H12V-12H24V-9H29V-5H36V-2H41V0Z')+r(white,44,-3,6,3));
    const sky=r('#79d8f6',0,0,240,112)+r('#bff2eb',0,31,240,42)+
      r(gold,195,6,18,26)+r(gold,191,10,26,18)+r('#fff592',194,11,19,16)+
      cloud(8,25)+cloud(73,16)+cloud(127,32)+cloud(196,33)+
      path('#69b992','M0 33L22 45L53 29L91 46L134 26L174 49L204 31L240 43V81H0Z')+
      path('#379577','M0 55L31 45L66 60L112 42L153 61L184 48L208 60L240 41V91H0Z');
    const sill=r('#accf51',0,73,240,27)+r(wood,0,65,240,5)+r('#fff5bb',0,65,240,3)+
      repeat(16,i=>at(4+i*15,58,path(wood,'M0 20V4L4 0L8 4V20Z')+r('#ffeab2',1,4,5,16)))+
      repeat(23,i=>r(i%2?gold:white,(i*37)%235,81+i%6,4,3))+
      r(ink,0,90,240,22)+r('#da8256',0,92,240,20)+r('#ffc372',0,92,240,4)+r(wood,0,105,240,2)+
      repeat(12,i=>r(wood,(i*47)%240,98+i%5,10,1));
    const butterfly=(x,y,c)=>at(x,y,path(ink,'M-6 -5H-2V-3H2V-5H6V1H4V4H-4V1H-6Z')+
      r(c,-5,-4,3,4)+r(c,2,-4,3,4)+r(white,-3,1,2,2)+r(white,1,1,2,2));
    const visitors=butterfly(16,38,gold)+butterfly(224,42,'#ff8d97')+
      at(151,15,r(ink,-6,-2,4,2)+r(ink,2,-2,4,2)+r(ink,-2,0,4,2))+
      at(165,10,r(ink,-4,-1,3,1)+r(ink,1,-1,3,1)+r(ink,-1,0,2,1));
    return svg(240,112,sky+sill+visitors+plants.map((p,i)=>at(120+(i-(plants.length-1)/2)*42,100,r(wood,-17,-2,34,4)+plant(p))).join(''));
  }

  // Standalone pages remember one local calendar day. The game preview has
  // neither permission nor a reason to read or write that browser data.
  function play(root,base,art,colors,change,locked=false,quiet=()=>matchMedia('(prefers-reduced-motion: reduce)').matches){
    const find=id=>root.querySelector('#garden'+id);
    const list=find('List'), picture=find('Art'), status=find('Storage');
    const add=find('Add'), clear=find('Reset'), undo=find('Undo');
    const key='tiny-garden:v1:'+location.pathname, standalone=!change;
    const valid=p=>p && typeof p.name==='string' && p.name.length<=28 &&
      Number.isInteger(p.kind) && p.kind>=0 && p.kind<4 && typeof p.wet==='boolean';
    const today=()=>new Date().toDateString();
    let day=today(), timer, previous, lastScene, plants=base.map(p=>({...p,wet:false}));
    let blocked=false, expired=false;
    if(standalone){
      try{
        const saved=JSON.parse(localStorage.getItem(key));
        if(saved?.edition===JSON.stringify(base) && Array.isArray(saved.plants) && saved.plants.length>0 &&
           saved.plants.length<=5 && saved.plants.every(valid)){
          plants=saved.plants;
          expired=day!==saved.day;
          if(expired) plants.forEach(p=>p.wet=false);
        }
      }catch{ blocked=true; }
    }
    function save(){
      if(!standalone) return;
      try{
        localStorage.setItem(key,JSON.stringify({day,plants,edition:JSON.stringify(base)}));
        blocked=false;
      }catch{ blocked=true; }
      const message=blocked?'Saving is unavailable. Changes will be lost on reload.':
        'Saved in this browser. Anyone using this profile can see your list.';
      if(status.textContent!==message) status.textContent=message;
    }
    function update(){
      const named=plants.filter(p=>p.name.trim()), count=named.filter(p=>p.wet).length;
      find('Day').textContent=locked?'Garden print':new Date().toLocaleDateString(undefined,{month:'short',day:'numeric'});
      const summary=locked?(named.length===1?'1 plant':named.length+' plants'):
        named.length?`${count} / ${named.length} watered`:'Name your first plant';
      if(find('Count').textContent!==summary) find('Count').textContent=summary;
      add.disabled=plants.length>=5;
      clear.disabled=!count;
      undo.disabled=!previous;
      const scene=plants.map(p=>p.kind+(p.wet?'b':p.name.trim()?'g':'s')).join('');
      if(scene!==lastScene){
        lastScene=scene;
        picture.innerHTML=art(locked?plants.map(p=>({...p,wet:true})):plants);
      }
      if(change) change(named.map(({name,kind})=>({name:name.trim(),kind})));
    }
    function commit(){
      save();
      update();
    }
    function remember(){ previous=plants.map(p=>({...p})); }
    function render(){
      list.replaceChildren();
      plants.forEach((p,i)=>{
        const row=document.createElement('div');
        row.className='garden-plant';
        row.innerHTML=`<button type="button" class="flower"></button>
          <input type="text" autocomplete="off" maxlength="28" aria-label="Plant ${i+1} name">
          <label><input type="checkbox">Watered</label>
          <button type="button" class="remove">×</button>`;
        const [flower,remove]=row.querySelectorAll('button');
        const [name,tick]=row.querySelectorAll('input');
        function label(){
          const plant=p.name.trim() || 'plant '+(i+1);
          name.placeholder=['Basil','Mint','Aloe','Fern','Ivy'][i];
          tick.disabled=!p.name.trim() || locked;
          tick.setAttribute('aria-label',`Watered ${plant} today`);
          remove.setAttribute('aria-label','Remove '+plant);
          flower.setAttribute('aria-label',colors[p.kind]+' flower for '+plant+(locked?'':'. Change color'));
          flower.title='Change flower color';
        }
        label();
        flower.innerHTML=art([p],true);
        name.value=p.name;
        tick.checked=p.wet;
        if(locked){
          name.readOnly=true;
          flower.disabled=true;
          remove.hidden=row.querySelector('label').hidden=true;
        }else{
          name.oninput=()=>{
            previous=null;
            p.name=name.value;
            tick.checked=p.wet=false;
            label(); commit();
          };
          name.onkeydown=e=>{
            if(e.key!=='Enter' || e.isComposing) return;
            e.preventDefault();
            (row.nextElementSibling?.querySelector('input') || (add.disabled?tick:add)).focus();
          };
          tick.onchange=()=>{
            const checked=tick.checked;
            rollover();
            remember(); p.wet=tick.checked=checked; commit();
            const petals=picture.querySelectorAll('.garden-bloom');
            const selected=petals[plants.slice(0,i).filter(item=>item.wet).length];
            if(p.wet && selected?.animate && !quiet()){
              selected.animate([{scale:'.1',translate:'0 8px'},{scale:'1.18',translate:'0 -1px'},
                {scale:'.96'},{scale:'1'}],{duration:520,easing:'ease-out'});
            }
          };
          flower.onclick=()=>{
            remember(); p.kind=(p.kind+1)%4;
            flower.innerHTML=art([p],true);
            label(); commit();
          };
          remove.onclick=()=>{
            remember(); plants.splice(i,1);
            if(!plants.length) plants.push({name:'',kind:0,wet:false});
            render(); commit();
            list.children[Math.min(i,plants.length-1)].querySelector('input').focus();
          };
        }
        list.append(row);
      });
    }
    function rollover(){
      if(day===today()) return;
      day=today(); previous=null;
      plants.forEach(p=>p.wet=false);
      for(const tick of list.querySelectorAll('input[type=checkbox]')) tick.checked=false;
      commit();
    }
    function schedule(){
      clearTimeout(timer);
      rollover();
      const now=new Date(), next=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1);
      timer=setTimeout(schedule,next-now+100);
    }
    find('Tools').hidden=locked;
    add.onclick=()=>{
      if(plants.length>=5) return;
      remember();
      plants.push({kind:plants.length%4,name:'',wet:false});
      render(); commit(); list.lastElementChild.querySelector('input').focus();
    };
    clear.onclick=()=>{
      remember(); plants.forEach(p=>p.wet=false);
      render(); commit(); undo.focus();
    };
    undo.onclick=()=>{
      if(!previous) return;
      plants=previous; previous=null;
      render(); commit(); list.querySelector('input').focus();
    };
    render(); update();
    if(expired) save();
    else if(standalone){
      status.textContent=blocked?'Saving is unavailable. Changes will be lost on reload.':
        'Names and checks stay in this browser. Anyone using this profile can see your list.';
    }
    if(!locked){
      schedule();
      document.addEventListener('visibilitychange',schedule);
      window.addEventListener('pageshow',schedule);
      window.addEventListener('focus',schedule);
    }
    return ()=>{
      clearTimeout(timer);
      document.removeEventListener('visibilitychange',schedule);
      window.removeEventListener('pageshow',schedule);
      window.removeEventListener('focus',schedule);
    };
  }

  const widget=`<div id="gardenPlay">
    <div id="gardenArt" aria-hidden="true"></div>
    <div class="garden-day"><span id="gardenDay"></span><output id="gardenCount"></output></div>
    <div id="gardenList"></div>
    <div id="gardenTools">
      <button id="gardenAdd" type="button">+ Plant</button>
      <button id="gardenReset" type="button">Clear checks</button>
      <button id="gardenUndo" type="button">Undo</button>
    </div>
    <div id="gardenStorage" role="status"></div>
  </div>`;
  const css=`
    #gardenPlay{background:#fff9e8;color:#222b37;box-shadow:3px 3px #222b37;border:2px solid;container-type:inline-size;font:500 15px/1.4 system-ui,sans-serif}
    #gardenPlay *{box-sizing:border-box;min-width:0}
    #gardenPlay [hidden]{display:none!important}
    #gardenPlay svg{display:block;width:100%;height:auto}
    #gardenArt .garden-bloom{transform-box:fill-box;transform-origin:center bottom}
    .garden-day{display:flex;flex-wrap:wrap;justify-content:space-between;gap:2px 8px;padding:7px 10px;background:#155c48;color:white;font-size:14px;font-weight:700}
    #gardenPlay button,#gardenPlay input[type=text]{border:2px solid #222b37;border-radius:0;min-height:44px;padding:6px;font:inherit;color:inherit;background:white}
    #gardenPlay button{cursor:pointer;background:#ffda64;box-shadow:2px 2px #222b37;font-size:14px;font-weight:700}
    #gardenPlay button:enabled:active{transform:translate(2px,2px);box-shadow:none}
    #gardenPlay button:disabled{cursor:default;background:#ede6d8;color:#655f56;box-shadow:none}
    #gardenPlay :focus-visible{outline:3px dashed #155c48;outline-offset:2px}
    .garden-plant{display:grid;align-items:center;grid-template-columns:44px 1fr auto 44px;gap:8px;padding:8px 10px;border-bottom:1px dashed #947f64}
    #gardenPlay .flower{padding:1px;background:#edf6df}
    #gardenPlay .remove{font-size:22px;padding:0;background:transparent;box-shadow:none;border:0}
    #gardenPlay input[type=text]{width:100%;font-size:16px}
    .garden-plant label{display:flex;align-items:center;gap:7px;min-height:44px;cursor:pointer}
    .garden-plant input[type=checkbox]{width:22px;height:22px;margin:0;accent-color:#155c48;cursor:pointer}
    #gardenTools{display:flex;gap:8px;flex-wrap:wrap;padding:10px 10px 12px}
    #gardenTools button{flex:auto}
    #gardenStorage:not(:empty){padding:4px 10px 10px;font-size:13px}
    @container(max-width:410px){
      .garden-plant{grid-template-columns:44px 1fr 44px;row-gap:2px}
      .garden-plant label{grid-column:2/-1;grid-row:2}
    }
  `;
  function html(){
    const data=JSON.stringify(plants).replace(/</g,'\\u003c');
    return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Tiny Garden</title>
<style>
body{margin:0;color:#203237;background:#cbebd9 radial-gradient(#6eb19e66 1px,transparent 1px) 0 0/16px 16px;font-family:system-ui,sans-serif}
main{max-width:540px;padding:22px 16px 36px;margin:auto}
h1{text-align:center;margin:0;font:700 40px Georgia,serif}
p{line-height:1.45;text-align:center}
${css}
</style></head><body><main>
<h1>Tiny Garden</h1>
<p>Check a plant after watering it. Tap a flower to change its color. Checks clear at local midnight.</p>
${widget}
<noscript>Enable JavaScript to use this tracker.</noscript>
</main><script>(${play.toString()})(document.getElementById('gardenPlay'),${data},${gardenArt.toString()},${JSON.stringify(kinds)});<\/script></body></html>`;
  }

  async function print(){
    const rows=plants;
    const art=new Image();
    art.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(gardenArt(rows.map(p=>({...p,wet:true}))));
    await Promise.all([art.decode(),document.fonts.ready]);
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
    canvas.width=1200; canvas.height=724+rows.length*80;
    ctx.fillStyle='#fff9e8'; ctx.fillRect(0,0,1200,canvas.height);
    ctx.drawImage(art,0,0);
    ctx.fillStyle='#155c48'; ctx.font='700 72px Georgia,serif';
    ctx.textAlign='center'; ctx.fillText('Tiny Garden',600,657);
    ctx.fillStyle='#222b37'; ctx.font='600 42px Inter,sans-serif';
    rows.forEach(({name},i)=>ctx.fillText(`${i+1}. ${name}`,600,740+i*80,1060));
    ctx.strokeStyle='#222b37'; ctx.lineWidth=20; ctx.strokeRect(0,0,1200,canvas.height);
    return new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  }

  const fm=ev.form, url=fm.querySelector('#lnk');
  const studio=document.createElement('details');
  studio.id='gardenStudio';
  studio.open=!!restored || !ev.value.trim();
  studio.innerHTML=`<summary>${ev.readOnly?'Your garden':'Plant a tiny garden'}</summary>
    <style>${css}</style>
    <div class="garden-body">
      ${ev.readOnly?'':'<p class="note">Name up to five plants. Tap a flower to change its color and check a box to see it bloom. Preview checks disappear when you leave.</p>'}
      ${widget}
      <div class="garden-buttons row">
        <button type="button" class="btn" id="gardenDownload" data-export>Save HTML</button>
        <button type="button" class="btn" id="gardenCopy" data-export>Copy HTML</button>
        <button type="button" class="btn" id="gardenSave" data-export>Save PNG</button>
      </div>
      <p class="note">The tracker and garden print include plant names and colors. Checkmarks and private notes stay off both files.</p>
      <p class="note" id="gardenNotice" role="status"></p>
      <label class="f" id="gardenManual" hidden>HTML to copy<textarea readonly spellcheck="false"></textarea></label>
      ${ev.readOnly?'':`<div class="garden-evidence">
        <p class="note">To keep this list, add it to your work. Open <b>index.html</b> to try the tracker. It remembers checks in that browser until local midnight.</p>
        <div class="row"><button type="button" class="btn tc" id="insertGarden">Add plant list</button>
          <button type="button" class="btn" id="keepGardenWork" hidden>Cancel</button></div>
        <p class="note" role="status" id="gardenHint"></p>
        <p class="note">Publish your page on a web host, paste its link below and describe using it for a day. You can also submit your own tracker.</p>
      </div>`}
    </div>`;
  (url||ev).closest('label').before(studio);
  const find=s=>studio.querySelector(s);
  const notice=find('#gardenNotice'), manual=find('#gardenManual'), source=manual.querySelector('textarea');
  const download=find('#gardenDownload'), copy=find('#gardenCopy'), png=find('#gardenSave');
  const insert=find('#insertGarden'), cancel=find('#keepGardenWork'), hint=find('#gardenHint');
  let plants, revision=0, stop, replacing=null;
  const linked=()=>!!plants.length && describe(plants)===ev.value.split('\n\n')[0];
  function updateInsert(){
    if(!insert) return;
    const added=linked();
    replacing=null; cancel.hidden=true;
    studio.toggleAttribute('data-linked',added);
    insert.disabled=!plants.length || added;
    insert.textContent=added?'List added':'Add plant list';
    hint.textContent=added?'Your list matches the work below.':'';
  }
  function change(next){
    if(JSON.stringify(plants)===JSON.stringify(next)) return;
    plants=next;
    revision++;
    source.value=notice.textContent='';
    manual.hidden=true;
    studio.querySelector('.pin-print')?.remove();
    download.disabled=copy.disabled=png.disabled=!plants.length;
    updateInsert();
  }
  function start(base){
    stop?.();
    stop=play(find('#gardenPlay'),base,gardenArt,kinds,change,ev.readOnly,motionOff);
  }
  start(restored?.plants || fresh());
  function cleanup(){
    if(dlg.open && studio.isConnected) return;
    stop();
    dlg.removeEventListener('close',cleanup);
  }
  dlg.addEventListener('close',cleanup);
  if(!ev.readOnly){
    if(url) url.labels[0].firstChild.textContent='Link to your published tracker';
    ev.labels[0].firstChild.textContent='Your plants and how you used the tracker';
    ev.placeholder='What did you water? What happened when you used your page?';
    ev.addEventListener('input',updateInsert);
    cancel.onclick=()=>{ updateInsert(); insert.focus(); };
    insert.onclick=()=>{
      if(!plants.length) return;
      const text=describe(plants);
      if(Handoff.decode(text)){
        hint.textContent='Remove handoff codes from your plant names first.'; return;
      }
      const old=read(ev.value);
      if(ev.value && replacing!==ev.value){
        replacing=ev.value; cancel.hidden=false;
        hint.textContent=old?.notes?'Replace the plant list and keep your notes?':'Replace the work below and its saved draft with this plant list?';
        insert.textContent='Yes, replace'; return;
      }
      ev.value=text+'\n\n'+(old?.notes||'');
      ev.dispatchEvent(new Event('input',{bubbles:true}));
      studio.open=false;
      ev.focus(); ev.setSelectionRange(ev.value.length,ev.value.length);
    };
    fm.querySelector('#discardDraft')?.addEventListener('click',e=>{
      if(e.currentTarget.hidden && !ev.value && !url?.value) start(fresh());
    });
    watchStudio(ev,'your garden',()=>plants,linked);
  }
  async function save(button){
    const turn=revision, picture=button===png;
    button.disabled=true;
    try{
      const blob=picture?await print():new Blob([html()],{type:'text/html;charset=utf-8'});
      if(turn!==revision || !studio.isConnected || S.sample) return;
      await saveStudioImage(blob,picture?'builder-quest-garden.png':'index.html');
      if(turn===revision) notice.textContent=picture?'Garden print ready.':'Tracker ready. Open index.html in your browser.';
    }catch{
      if(turn===revision) notice.textContent=picture?'Couldn’t save your picture. Try again.':'Couldn’t save the file. Try Copy HTML.';
    }finally{ if(turn===revision) button.disabled=false; }
  }
  download.onclick=()=>save(download);
  png.onclick=()=>save(png);
  copy.onclick=async ()=>{
    const page=html(), turn=revision;
    try{
      await navigator.clipboard.writeText(page);
      if(turn===revision) notice.textContent='HTML copied. Save it as index.html.';
    }catch{
      if(turn!==revision || !studio.isConnected || S.sample) return;
      manual.hidden=false;
      source.disabled=false; source.value=page; source.focus(); source.select();
      notice.textContent='Copy the selected HTML and save it as index.html.';
    }
  };
}
