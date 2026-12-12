// A deterministic 600 × 220 pixel landscape. Buildings, travelers and weather
// live on separate layers, so the landscape never has to repaint during motion.
const terrainCache = new Map();
function isMoonlit(){
  return getComputedStyle(document.documentElement).getPropertyValue('--stars').trim()==='1';
}
function terrainUrl(){
  const night=isMoonlit();
  if(!terrainCache.has(night)) terrainCache.set(night, paintValley(night));
  return terrainCache.get(night);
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
  gradient(0,122,colors('2998e5 7edbff fff4c2','100f47 2d418e da78a4'));
  if(night){
    for(let i=0;i<230;i++) rect(rand()*600,rand()*80,1,1,pick(['#87b4e5','#fffdda','#6476af']));
    for(let i=0;i<510;i++){
      const y=27+12*Math.sin(i*.014)+5*Math.cos(i*.032), h=18+rand()*16;
      const g=c.createLinearGradient(0,y-h,0,y+6);
      g.addColorStop(0,'#245ebe00'); g.addColorStop(.8,'#2effd868'); g.addColorStop(1,'#65faa000');
      rect(i,y-h,1,h+6,g);
    }
  }
  const orb=night?'#fffbd3':'#fffcc5';
  disk(510,33,29,'#ffedaa19'); disk(510,33,20,'#fff4b435'); disk(510,33,14,orb);
  if(night) disk(516,28,12,'#242f72');
  const cloud=colors('c7eeff fffef1','343979 6758a4');
  for(const [x,y,w] of [[-15,33,75],[75,16,33],[138,41,58],[210,27,27],[335,30,68],[422,15,30],[550,27,53]]){
    for(let i=0;i<w;i++){
      const b=Math.sin(i*Math.PI/w);
      const h=1+2*Math.floor(b*(2+1.5*Math.sin(i*.18)+1.5*Math.cos(i*.25)+rand()*.6));
      rect(x+i,y-h,1,h,cloud[0]); rect(x+i,y-h,1,Math.max(1,h-3),cloud[1]);
    }
    rect(x+8,y+2,w*.55,1,cloud[0]);
  }
  // Layered crags with sunlit western faces, broken snow caps and a hazy tree line.
  const rock=colors('6da8db 87caef badff6 f3fcff 4381ba 559fc9','3b438a 595fa3 8c8ccd b7c9ff 283873 374983');
  for(const [cx,peak,width] of [[42,39,90],[108,52,90],[275,25,118],[310,39,96],[372,53,96],[558,38,112]]){
    let jitter=0;
    for(let x=-width;x<=width;x++){
      jitter=jitter*.84+rand()*2.8-1.4;
      const y=Math.round(peak+Math.abs(x)*.63+jitter+3*Math.sin(x*.19));
      const sunny=x<0;
      rect(cx+x,y,1,114-y,rock[sunny?1:0]);
      const ice=peak+14-y+rand()*5;
      if(ice>0) rect(cx+x,y,1,ice+Math.sin(x)*2,rock[sunny?3:2]);
      if(rand()<.45) rect(cx+x,y+Math.max(0,ice)+rand()*8,1,rand()*9,rock[sunny?2:5]);
    }
  }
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
  const ridges=colors('4f93b5 36879a 236e73','323e7b 263b6f 182d57');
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
  const lawn=colors('398e54 58ab4f 83c947 a6d846 cde964','1e4356 235966 286874 338580 4da596');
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
  for(let x=-3;x<610;x+=4+rand()*7) fir(x,122+Math.sin(x*.033)*7+rand()*7,12+rand()*30);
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
  const d=derive(mySubs()), {stage,count}=Rules.town(d.done,Q,[id])[id];
  const quests=Q.filter(q=>q.track===id && !q.future && !q.partner && !q.side);
  const next=quests.find(q=>!d.done[q.id] && isOpen(q,d.done));
  const index=TRACKS.indexOf(t), last=Rules.TOWN_STAGES.length-1;
  const travel=offset=>{
    const dest=TRACKS[(index+offset+TRACKS.length)%TRACKS.length];
    return `<button class="pick" type="button" data-go="${dest.id}">${offset<0?'← ':''}${esc(dest.place)}${offset>0?' →':''}</button>`;
  };
  body.style.setProperty('--tc', 'var('+t.c+')');
  body.innerHTML=`<div id="tourArt"></div><div class="dlg">
    <div class="dlg-h"><div><p class="eyebrow">${esc(t.name)} · ${count} quest${count===1?'':'s'} done</p>
      <h2 id="dlgTitle" tabindex="-1">${esc(t.place)}</h2></div>
      <button class="x" id="dlgX" aria-label="Close">✕</button></div>
    <div class="tour-steps"><label for="tourStage">Preview growth</label><strong id="tourCaption"></strong>
      <input type="range" min="0" max="${last}" value="${stage}" id="tourStage">
      <span>${Rules.TOWN_STAGES[0]}</span><span>${Rules.TOWN_STAGES[last]}</span></div>
    ${S.sample?`<p>Visiting ${esc(sampleOf(S.sample).name)}’s sample town · ${Rules.TOWN_STAGES[stage]}</p>`:
      next?`<p class="make">${esc(studioBrief(next))}</p><button class="btn cta" data-q="${next.id}">${practice?'Practice':'Start'} · ${esc(next.title)} →</button>`:
      `<p>${esc(t.blurb)}</p><button class="btn" id="tourPath">See the quest path</button>`}
    <div class="row tour-nav">${travel(-1)}${travel(1)}</div></div>`;
  const slider=document.getElementById('tourStage');
  slider.oninput=()=>{
    const pos=slider.valueAsNumber;
    const caption=Rules.TOWN_STAGES[pos]+' · '+(pos===stage?'Current':pos===0?'Start':Rules.TOWN_STEPS[pos-1]+'+ quests');
    document.getElementById('tourArt').innerHTML=scene(id,190,pos);
    document.getElementById('tourCaption').textContent=caption;
    slider.setAttribute('aria-valuetext',caption);
  };
  slider.oninput();
  document.getElementById('dlgX').onclick=()=>dlg.close();
  const path=document.getElementById('tourPath');
  if(path) path.onclick=()=>{
    dlg.close();
    document.getElementById('r-'+id)?.querySelector('button')?.focus();
  };
  if(!dlg.open) dlg.showModal();
  dlg.scrollTop=0;
  document.getElementById('dlgTitle').focus({preventScroll:true});
}
