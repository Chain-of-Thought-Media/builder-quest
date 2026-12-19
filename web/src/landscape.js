// A deterministic 600 × 220 pixel landscape. Buildings, travelers and weather
// live on separate layers, so the landscape never has to repaint during motion.
const terrainCache = new Map();
function isMoonlit(){
  return getComputedStyle(document.documentElement).getPropertyValue('--stars').trim()==='1';
}
function terrainUrl(){
  const night=isMoonlit();
  if(terrainCache.has(night)) return terrainCache.get(night);
  // Public practice ships lossless frames from scripts/valley.py. Fetch just
  // the selected sky. If the file is unavailable, render the same view here.
  const assets=document.querySelector('meta[name="town-terrain"]');
  const file=night?assets?.dataset.night:assets?.content;
  if(!file){
    const png=paintValley(night);
    terrainCache.set(night,png);
    return png;
  }
  terrainCache.set(night,file);
  const frame=new Image();
  frame.onerror=()=>{
    const png=paintValley(night);
    terrainCache.set(night,png);
    if(isMoonlit()!==night) return;
    document.documentElement.style.setProperty('--valley','url('+png+')');
    const current=document.querySelector('#world .wsvg');
    if(current?.getAttribute('src')===file) current.src=png;
  };
  frame.src=file;
  return file;
}
function paintValley(night){
  const canvas=document.createElement('canvas');
  canvas.width=600; canvas.height=220;
  const c=canvas.getContext('2d');
  let seed=72117;
  const rand=()=> (seed=seed*16807%2147483647)/2147483647;
  const pick=a=>a[Math.floor(rand()*a.length)];
  const colors=(light,dark)=>(night?dark:light).split(' ').map(x=>'#'+x);
  function rect(x,y,w,h,col){
    c.fillStyle=col; c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));
  }
  function disk(x,y,r,col){
    for(let d=-r;d<=r;d++){
      const w=Math.round(Math.sqrt(r*r-d*d));
      rect(x-w,y+d,w*2+1,1,col);
    }
  }
  function gradient(y,h,stops){
    const g=c.createLinearGradient(0,y,0,y+h);
    stops.forEach((color,i)=>g.addColorStop(i/(stops.length-1),color));
    rect(0,y,600,h,g);
  }
  function glow(x,y,r,col){
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,col); g.addColorStop(1,col.slice(0,7)+'00');
    rect(x-r,y-r,r*2,r*2,g);
  }
  gradient(0,110,colors('367fce 7acce9 ffdfa5 ffb17e','090932 252666 4951a6 ce7094'));
  if(night){
    for(let i=0;i<230;i++) rect(rand()*600,rand()*80,1,1,pick(['#87b4e5','#fffdda','#6476af']));
    for(let i=0;i<510;i++){
      const y=27+12*Math.sin(i*.014)+5*Math.cos(i*.032), h=18+rand()*16;
      const g=c.createLinearGradient(0,y-h,0,y+6);
      g.addColorStop(0,'#245ebe00'); g.addColorStop(.8,'#2effd868'); g.addColorStop(1,'#65faa000');
      rect(i,y-h,1,h+6,g);
    }
  }
  // A glowing bank of cumulus clouds. Shade each bank from the bottom upward.
  const clouds=colors('ef9e97 ffd1ab ffe8bc fffff1','524693 625295 7b63a5 b687bc');
  function billow(x,y,w,h){
    const humps=Array.from({length:9},()=>[rand()*.72+.14,.05+rand()*.2,rand()*.66+.3]);
    for(let i=0;i<w;i++){
      const a=i/w;
      const peak=Math.max(...humps.map(([center,r,alt])=>alt*Math.sqrt(Math.max(0,1-((a-center)/r)**2))));
      const top=Math.round(h*peak*Math.sin(Math.PI*a)**.5);
      rect(x+i,y-top,1,top+1,clouds[3]);
      if(top>2) rect(x+i,y-top+2,1,top-1,clouds[2]);
      if(top>6) rect(x+i,y-top*.58,1,top*.58+1,clouds[1]);
    }
    for(let j=0;j<w/4;j++){
      const k=rand()*w*.86;
      rect(x+k,y+2+rand()*5,1+rand()*w*.14,1,pick(clouds));
    }
  }
  for(const args of [[-30,33,126,33],[42,44,114,18],[101,18,50,6],[159,54,118,19],[208,29,39,6],[301,38,75,17],[347,51,110,21],[416,19,49,8],[475,50,117,14],[537,29,85,28]]) billow(...args);
  glow(510,33,night?62:156,night?'#a3c9ff77':'#ffd66bbf');
  disk(510,33,29,'#ffedaa19'); disk(510,33,20,'#fff4b435'); disk(510,33,14,'#fffed3');
  if(night) disk(516,28,12,'#242f72');

  // Fractured mountain faces. Ridges drift apart as they descend from each peak.
  const rock=colors('536ea9 7789bf 93a5d5 d89093 ffa57e f6b895','242255 333275 444695 57529d 6654a1 8664ad');
  const snow=colors('8ba4cf b9cdf0 ffe2d8 fffbde','4b4d9a 6b6dc0 938dda c4c9ff');
  // Resolve each crag in memory so tens of thousands of single-pixel facets
  // need only one canvas upload, even on a phone.
  const peaks=c.createImageData(600,104);
  const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)).concat(255);
  const stones=rock.map(rgb), icecaps=snow.map(rgb);
  for(const [cx,peak,width] of [[62,38,103],[122,48,96],[8,53,92],[184,43,105],[312,33,111],[270,14,116],[232,48,89],[381,54,80],[478,53,94],[555,32,102],[599,48,80]]){
    const slope=(110-peak)/width;
    let jitter=0;
    for(let d=-width;d<=width;d++){
      jitter=jitter*.75+rand()*2.5-1.25;
      const top=Math.max(1,Math.round(Math.abs(d)*slope+jitter+3*Math.sin(d*.19)));
      const ice=11+Math.sin(d*.34)*4+rand()*6;
      if(cx+d<0 || cx+d>=600) continue;
      for(let h=top;h<103-peak;h++){
        const face=d/h+Math.sin(h*.88)*.033+Math.sin(h*.27)*.023+Math.sin(h*3.53)*.016;
        const v=Math.sin(face*15+h*.031)+Math.cos(face*26)+Math.sin(face*70+h*.31)*.45;
        const light=face>.14;
        const shade=light?(v<-.4?3:v<1?4:5):(v<-.8?0:v<.45?1:2);
        const cap=h<ice+(v>.35?6:0);
        const color=cap?icecaps[(light?2:0)+(v>-.6?1:0)]:stones[shade];
        peaks.data.set(color,4*((peak+h)*600+cx+d));
      }
    }
  }
  const faceLayer=document.createElement('canvas');
  faceLayer.width=600; faceLayer.height=peaks.height;
  faceLayer.getContext('2d').putImageData(peaks,0,0);
  c.drawImage(faceLayer,0,0);
  gradient(45,54,night?['#aa81fc00','#ec85c236']:['#ffebb100','#ffd4b9c4']);
  const pineColors=colors('234354 17565a 137263 2f9a54 84c145 c7dc5a','101333 152250 1c3a66 215781 347993 52b4b1');
  function fir(x,y,h,p=pineColors){
    const w=h*.22;
    rect(x-1,y-h,3,h,p[0]);
    for(let j=3;j>=0;j--){
      const tip=y-h+j*h*.15, size=h*(.25+j*.055);
      for(let k=0;k<size;k++){
        const span=Math.max(1,Math.floor((j+2)*.2*w*k/size+rand()*1.4));
        rect(x-span,tip+k,span*2+1,1,p[0]);
        if(k>size-3) continue;
        rect(x-span+1,tip+k,span*1.4,1,p[j===0?3:2]);
        rect(x-span,tip+k,span*.62,1,p[k<size*.58?4:3]);
        if(rand()<.23) rect(x-span+1,tip+k,2,1,p[5]);
      }
    }
  }
  const ridges=colors('767e9d 486780 33576b','323e7b 263b6f 182d57');
  // A tiny citadel above an arched aqueduct. Distant windows glow after dusk.
  const walls=colors('645890 946f9c b4809c edb89f fff5b2','252459 38346e 564384 8f77b2 ffc679');
  function tower(x,y,w,h){
    rect(x,y,w,h,walls[1]); rect(x+w*.6,y,w*.4,h,walls[3]);
    rect(x-1,y,w+2,2,walls[0]);
    for(let j=0;j<w*1.7;j++){
      const half=(1-j/(w*1.7))*(w/2+1);
      rect(x+w/2-half,y-j,Math.ceil(2*half),1,walls[0]);
      if(j<w) rect(x+w/2,y-j,half,1,walls[2]);
    }
    for(let j=3;j<h-3;j+=5) rect(x+1,y+j,1,2,night?walls[4]:walls[0]);
  }
  for(let j=0;j<8;j++){
    const x=56+j*11;
    rect(x,70,11,3,walls[1]); rect(x,69,11,1,walls[3]);
    rect(x,73,3,25,walls[0]); rect(x+3,73,1,24,walls[2]);
    rect(x+3,73,2,2,walls[1]); rect(x+10,73,1,2,walls[1]);
  }
  tower(138,54,8,25); tower(148,49,10,37); tower(160,59,7,26);
  tower(134,63,5,18); tower(155,62,6,22);
  rect(153,27,1,11,walls[0]); rect(154,28,7,3,walls[3]);
  ridges.forEach((col,i)=>{
    for(let x=0;x<600;x++){
      const y=78+i*14+Math.sin(x*.025+i*4)*9+Math.cos(x*.051)*3+rand()*3;
      rect(x,y,1,145-y,col);
      if(rand()<.49){
        const h=2+rand()*9;
        for(let k=0;k<h;k++) rect(x-k*.2,y-h+k,1+.4*k,1,col);
      }
    }
  });
  // The river rises above a two-tier falls. Keep the central gap in the firs.
  const cliff=colors('354d71 515378 856077 c5846d 486f60 8fa955','141839 252555 333465 56458c 1b4964 38677a');
  for(let x=304;x<=424;x++){
    const d=x-366, a=Math.abs(d);
    const top=Math.round(67+a*.86+Math.cos(d*.21)*3+rand()*2);
    if(top>119) continue;
    const i=Math.floor(x/3)%4;
    rect(x,top,1,124-top,cliff[i]);
    rect(x,top,1,6+rand()*7,cliff[4]);
    rect(x,top,1,1+rand()*3,cliff[5]);
    if(a>11 && rand()<.56){
      const h=rand()*7;
      rect(x,top-h,1,h+1,cliff[4]);
    }
    if(top<92){
      for(let j=96;j<122;j++) if(rand()<.35) rect(x,j,1,rand()*5,cliff[1]);
      rect(x,92,1,5,cliff[0]); rect(x,91,1,2,cliff[4]);
      rect(x,90,1,1,cliff[5]);
    }
  }
  const foam=colors('459abc 85d4d6 a5e5ef fffae1','324e99 4373ad 639ad7 abbcef');
  for(const [x,y,w,h] of [[359,71,13,20],[353,92,22,21]]){
    rect(x-2,y,4+w,1,foam[3]);
    for(let i=0;i<w;i++){
      rect(x+i,y+1,1,h,pick(foam.slice(0,3)));
      rect(x+i,y,1,rand()*h*.6,foam[3]);
      rect(x+i,y+rand()*h*.75,1,rand()*5,foam[2]);
    }
    for(let j=0;j<w;j++) disk(x+rand()*w,y+h+rand()*3,1+Math.floor(rand()*3),pick(foam.slice(1)));
    glow(x+w/2,y+h,w,night?'#a0c4ff4f':'#fffbdc91');
  }
  const lawn=colors('236048 55853e 85ad42 bcc54c e0d75c','1e4356 235966 286874 338580 4da596');
  for(let x=0;x<600;x++){
    const y=113+Math.sin(x*.032)*6+Math.sin(x*.07)*4;
    rect(x,y,1,220-y,lawn[1]);
    for(let layer=0;layer<5;layer++){
      const top=y+6+layer*20+Math.cos(x*.033+layer)*6;
      rect(x,top,1,220-top,lawn[[3,2,3,2,1][layer]]);
    }
  }
  for(let j=0;j<3100;j++){
    const x=rand()*600, y=125+rand()*96;
    rect(x,y,1+rand()*6,1,pick(lawn.slice(1)));
  }
  for(let x=-3;x<610;x+=4+rand()*7) if(Math.abs(x-365)>16) fir(x,122+Math.sin(x*.033)*7+rand()*7,12+rand()*30);
  // The central inlet and a narrow channel running down from the hills.
  const water=colors('195786 148cae 30bbca 84ece4 fff9c1','141f56 284080 305e9a 539eda b8e4ff');
  const bank=colors('5b524a b99873 fde8a3','202343 4a5179 7587a4');
  function shore(x,y,w){
    rect(x-w-5,y,2*w+10,1,bank[0]); rect(x-w-4,y,2*w+8,1,bank[1]);
    rect(x-w-2,y,2*w+4,1,bank[2]); rect(x-w,y,2*w,1,water[0]);
    rect(x-w+2,y,2*w-4,1,water[1]);
    for(let i=0;i<w/5;i++) rect(x-w+1+rand()*(2*w-7),y,1+rand()*5,1,pick(water.slice(1)));
  }
  for(let y=106;y<220;y++) shore(366+Math.sin(y*.09)*9,y,5+(y-108)*.067+rand());
  for(let y=192;y<220;y++) shore(329+7*Math.sin(y*.4),y,24+Math.sqrt(y-192)*15+rand()*2);
  for(const [x,y,h] of [[12,156,59],[32,146,42],[56,143,36],[134,130,52],[148,138,41],[255,146,57],[270,136,32],[347,140,46],[393,126,31],[465,146,53],[479,140,38],[564,147,54],[590,162,79],[605,143,63]]) fir(x,y,h);
  const road=colors('99613d d99550 f7c56c ffe096','483754 856078 b88b87 e1ad90');
  c.save(); c.scale(.5,.5); c.lineCap='round';
  const path=new Path2D(ROAD_D);
  [24,21,16,12].forEach((w,i)=>{ c.strokeStyle=road[i]; c.lineWidth=w; c.stroke(path); });
  c.restore();
  // Scattered warm stones clipped to the rolled center of the road.
  c.save(); c.scale(.5,.5);
  const stone=colors('c67e46 eca864 f9be6a fff4b6','765877 a87880 cc9892 f9c489');
  c.lineWidth=15;
  for(let y=260;y<373;y+=4){
    for(let x=rand()*10;x<1200;x+=7+rand()*8){
      if(!c.isPointInStroke(path,x,y)) continue;
      rect(x-3,y,2+rand()*6,2,pick(stone.slice(1)));
      if(rand()<.26) rect(x-4,y,2,2,stone[0]);
    }
  }
  c.restore();
  // Bridge follows the diagonal of the road between the harbor and market.
  for(let x=352;x<382;x++){
    const y=161-(x-352)*.62;
    rect(x,y-7,1,17,bank[0]); rect(x,y-6,1,14,road[(x%4===0)?1:2]);
    if(x%6===0){ rect(x,y-12,2,8,road[0]); rect(x,y-12,2,1,road[3]); }
    rect(x,y-10,1,2,road[0]);
  }
  const petals=colors('fffbc6 ff934f fffdf2 ee6371','abd6ff 958ee5 fbc681 ffa5c2');
  for(let i=0;i<94;i++){
    const x=rand()*600,y=187+rand()*34;
    if(x>214&&x<437) continue;
    for(let k=0;k<8;k++){
      const u=x+rand()*11,v=y+rand()*5;
      rect(u,v,1,3,lawn[0]); rect(u-1,v+1,1,1,lawn[3]);
      if(rand()<.5) rect(u,v,2,1,pick(petals));
    }
  }
  for(const [x,y,h] of [[-5,220,91],[12,213,58],[31,222,36],[40,224,29],[138,211,50],[151,214,34],[223,222,48],[241,225,29],[441,226,54],[453,219,31],[570,223,42],[590,220,58],[603,212,94]]) fir(x,y,h);
  // Scalloped canopies with cool undersides and a rim of sunlit leaves.
  const amber=colors('573449 973f3d cf5430 ee8736 ffb747 fff294','10142d 292046 4a295d 653778 97568b df859f');
  const birch=colors('28383d 174a42 357442 698a2e b1bd32 ffd961','0e1230 141b42 202c55 294172 38659a 6e94c5');
  function bough(x,y,w,col){
    for(let i=0;i<5;i++){
      const r=Math.round(w*(.5+rand()*.3)), cx=x+rand()*w-w/2, cy=y-i*w*.19;
      for(let j=-r;j<=r;j++){
        const dx=Math.sqrt(r*r-j*j);
        rect(cx-dx,cy+j,2*dx+1,1,col[0]);
        const n=Math.floor(2*dx);
        for(let k=1;k<n;k+=2){
          const shade=Math.max(1,Math.min(5, Math.floor(2.8+(k-dx-j*2)/r+rand()*.9)));
          rect(cx-dx+k,cy+j,2,1,col[shade]);
        }
      }
    }
  }
  function tree(x,y,h,col){
    for(let i=-4;i<4;i++){
      const w=Math.sqrt(16-i*i)*h*.13;
      rect(x-w-4,y+i,w*2,1,'#201f4266');
    }
    rect(x-3,y-h,6,h,col[0]); rect(x+1,y-h,2,h,col[2]);
    for(const dir of [-1,1]){
      for(let j=0;j<4;j++) rect(x+dir*j*2-2,y+j-4,4,2,col[0]);
      for(let j=0;j<h*.34;j++) rect(x+dir*j-1,y-h*.39-j,3,2,col[0]);
      bough(x+dir*h*.25,y-h*.61,h*.32,col);
    }
    bough(x,y-h*.82,h*.38,col);
    for(let i=0;i<55;i++){
      const u=rand()-.5, v=rand()-.5;
      if(u*u+v*v<.17) rect(x+h*u,y-h*.86+h*v*.86,1+rand()*2,1,pick(col.slice(2)));
    }
  }
  for(const [x,y,h] of [[6,164,52],[127,127,30],[273,134,28],[469,127,34],[585,155,48]]) tree(x,y,h,amber);
  for(const [x,y,w] of [[1,203,21],[12,215,17],[38,222,8],[121,222,9],[153,220,11],[205,221,8],[225,220,10],[447,224,16],[562,221,8],[590,214,23],[599,187,11]]) bough(x,y,w,birch);
  for(const [x,y,w] of [[8,220,12],[25,220,8],[135,223,8],[465,223,8],[594,222,14]]) bough(x,y,w,amber);
  return canvas.toDataURL();
}

// Track illustrations use the same district sprites as the live map.
function scene(track,h=96,stage=2){
  const x=TOWN_AT[track][0];
  return `<div class="scene" aria-hidden="true" style="height:${h}px;background-position:${x/12}% center"><svg viewBox="0 0 300 210">${districtArt(track,stage)}</svg></div>`;
}
const quietDevice=matchMedia('(prefers-reduced-motion: reduce)');
let paused=false;
function motionOff(){ return paused || quietDevice.matches; }
function updateSceneryControls(){
  const root=document.documentElement, light=isMoonlit()?'night':'day';
  if(root.dataset.valley!==light){
    root.dataset.valley=light;
    root.style.setProperty('--valley', 'url('+terrainUrl()+')');
  }
  const sky=document.getElementById('skyBtn'), motion=document.getElementById('motionBtn');
  sky.textContent=isMoonlit()?'Daylight':'Moonlight';
  sky.title=isMoonlit()?'Switch to daylight':'Switch to moonlight';
  motion.textContent=motionOff()?'Play motion':'Pause motion';
  motion.hidden=quietDevice.matches;
  document.documentElement.classList.toggle('quiet-town',motionOff());
}
function setupScenery(){
  const root=document.documentElement;
  function sky(value){
    root.style.setProperty('--stars',value==='night'?'1':'0');
    root.dataset.sky=value;
  }
  try{
    const value=localStorage.getItem('bq-sky');
    if(value==='day'||value==='night') sky(value);
    paused=localStorage.getItem('bq-motion')==='paused';
  }catch{}
  document.getElementById('skyBtn').onclick=()=>{
    sky(isMoonlit()?'day':'night');
    try{ localStorage.setItem('bq-sky',root.dataset.sky); }catch{}
    render();
  };
  document.getElementById('motionBtn').onclick=()=>{
    paused=!paused;
    try{ localStorage.setItem('bq-motion',paused?'paused':'playing'); }catch{}
    render();
  };
  document.getElementById('portraitBtn').onclick=()=>openPortrait();
  quietDevice.addEventListener('change',()=>render());
  const pan=document.getElementById('panStops');
  pan.innerHTML=TRACKS.map(t=>`<button type="button" data-pan="${t.id}">${esc(t.place.replace(/^The /,''))}</button>`).join('');
  pan.onclick=e=>{
    const id=e.target.closest('[data-pan]')?.dataset.pan;
    if(!id) return;
    const world=document.getElementById('world');
    world.scrollTo({left:world.firstChild.clientWidth*TOWN_AT[id][0]/1200-world.clientWidth/2,behavior:motionOff()?'instant':'smooth'});
  };
}

// A look ahead at each district. Only the illustration changes when scrubbing.
function visitDistrict(id){
  const t=trackOf(id);
  if(!t) return;
  soundCue('visit',id);
  const d=derive(mySubs()), {stage,count}=Rules.town(d.done,Q,[id])[id];
  const quests=Q.filter(q=>q.track===id && !q.future && !q.partner && !q.side);
  const next=quests.find(q=>!d.done[q.id] && isOpen(q,d.done));
  const index=TRACKS.indexOf(t), last=Rules.TOWN_STAGES.length-1;
  const travel=offset=>{
    const dest=TRACKS[(index+offset+TRACKS.length)%TRACKS.length];
    return `<button class="pick" type="button" data-go="${dest.id}">${offset<0?'← ':''}${esc(dest.place)}${offset>0?' →':''}</button>`;
  };
  body.style.setProperty('--tc', 'var('+t.c+')');
  body.innerHTML=`<div class="tour-window"><div id="tourArt"></div><button class="pick" id="insideBtn">Step inside →</button></div><div class="dlg">
    <div class="dlg-h"><div><p class="eyebrow">${esc(t.name)} · ${count} quest${count===1?'':'s'} done</p>
      <h2 id="dlgTitle" tabindex="-1">${esc(t.place)}</h2></div>
      <button class="x" id="dlgX" aria-label="Close">✕</button></div>
    <div class="tour-steps"><label for="tourStage">Preview growth</label><strong id="tourCaption"></strong>
      <input type="range" min="0" max="${last}" value="${stage}" id="tourStage">
      <span>${Rules.TOWN_STAGES[0]}</span><span>${Rules.TOWN_STAGES[last]}</span></div>
    ${districtGuide(id,next)}
    ${S.sample?`<p>Visiting ${esc(sampleOf(S.sample).name)}’s sample town · ${Rules.TOWN_STAGES[stage]}</p>`:
      next?`<p class="make">${esc(studioBrief(next))}</p><button class="btn cta" data-q="${next.id}">${practice?'Practice':'Start'} · ${esc(next.title)} →</button>`:
      `<p>${esc(t.blurb)}</p><button class="btn" id="tourPath">See the quest path</button>`}
    <div class="row tour-nav">${travel(-1)}${travel(1)}</div></div>`;
  const slider=document.getElementById('tourStage');
  const door=document.getElementById('insideBtn');
  let inside=false;
  door.onclick=()=>{
    inside=!inside;
    door.textContent=inside?'← Outside':'Step inside →';
    slider.oninput();
  };
  slider.oninput=()=>{
    const pos=slider.valueAsNumber;
    const caption=Rules.TOWN_STAGES[pos]+' · '+(pos===stage?'Current':pos===0?'Start':Rules.TOWN_STEPS[pos-1]+'+ quests');
    document.getElementById('tourArt').innerHTML=inside?interiorArt(id,pos):scene(id,190,pos);
    document.getElementById('tourCaption').textContent=caption;
    slider.setAttribute('aria-valuetext',caption);
  };
  slider.oninput();
  wireGuide(id,next);
  document.getElementById('dlgX').onclick=()=>dlg.close();
  const path=document.getElementById('tourPath');
  if(path) path.onclick=()=>{
    dlg.close();
    openRegion(id); // a folded district on a phone opens first
    document.getElementById('r-'+id)?.querySelector('.path button')?.focus();
  };
  if(!dlg.open) dlg.showModal();
  if(!motionOff()){
    const district=document.querySelector('#world .district[data-t="'+id+'"]');
    if(district){
      const rect=district.getBoundingClientRect(), dest=dlg.getBoundingClientRect();
      const dx=rect.x+rect.width/2-dest.x-dest.width/2, dy=rect.y+rect.height/2-dest.y-dest.height/2;
      dlg.animate([{transform:'translate('+dx+'px,'+dy+'px) scale(.4)',opacity:0},{transform:'none',opacity:1}],{duration:360,easing:'cubic-bezier(.15,.85,.22,1)'});
    }
  }
  dlg.scrollTop=0;
  document.getElementById('dlgTitle').focus({preventScroll:true});
}
