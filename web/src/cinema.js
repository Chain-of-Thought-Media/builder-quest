// A single atlas and frame model drive the public WebGL layer and portable 2D canvas.
function valleyAtlas(){
  const sheet=document.createElement('canvas');
  sheet.width=256; sheet.height=128;
  const c=sheet.getContext('2d'), frames={};
  function tile(name,x,y,w,h,draw){
    frames[name]={x,y,w,h};
    c.save(); c.translate(x,y); draw(); c.restore();
  }
  function block(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
  function pixel(name,x,y,rows,palette){
    tile(name,x,y,rows[0].length,rows.length,()=>rows.forEach((row,j)=>[...row].forEach((v,i)=>{
      if(palette[v]) block(i,j,1,1,palette[v]);
    })));
  }
  tile('glow',0,0,64,64,()=>{
    const g=c.createRadialGradient(32,32,1,32,32,32);
    ['#fff8ae','#ffb43a77','#ff861000'].forEach((col,i)=>g.addColorStop(i/2,col)); block(0,0,64,64,g);
  });
  tile('shade',128,0,128,64,()=>{
    c.scale(2,1);
    const g=c.createRadialGradient(32,32,5,32,32,32);
    g.addColorStop(0,'#251b51');g.addColorStop(1,'#251b5100');block(0,0,64,64,g);
  });
  tile('rain',64,0,4,9,()=>{for(let i=0;i<4;i++) block(3-i,i*2,1,3,'#b7eaff')});
  tile('ripple',70,0,12,3,()=>{block(0,1,2,1,'#e5fbff');block(10,1,2,1,'#e5fbff');block(2,2,8,1,'#fff')});
  pixel('petal',84,0,['..pp','pplp','.pp.'],{p:'#ffbaca',l:'#fffbe2'});
  pixel('bud',90,0,['.ll','llp','.p.'],{p:'#ff955f',l:'#fff6a3'});
  pixel('shine',96,0,['..s..','..s..','sssss','..s..','..s..'],{s:'#fff9c8'});
  // All four coats share the same walk cycle. Select a frame at draw time
  // so changing Miso never requires rebuilding the Pixi renderer.
  const coats={ginger:['#eb702c','#ffb751'],silver:['#7b849e','#c7cfe0'],
    tuxedo:['#211f39','#454063'],calico:['#251b36','#ff9538']};
  Object.entries(coats).forEach(([coat,[c,h]],j)=>{
    const fur={o:'#472943',c,h,w:'#fff0ce',b:'#231a3d'};
    ['..oo..oo..','...o..o...'].forEach((feet,i)=>pixel(coat+i,j*32+i*16,72,[
      '.....o..o.','o....cooc.','c...ohhhho','.c..ocbobo','..ooccwwwo','..chhcwwo.','..occwwo..',feet],fur));
  });
  const wing={o:'#352949',l:'#ffe888',a:'#ff7d35'};
  pixel('wing0',64,32,['o...o','laoal','.lol.','a.o.a'],wing);
  pixel('wing1',71,32,['.o.o.','.lal.','..o..','..o..'],wing);
  pixel('lamp',80,32,['..o..','.obo.','ooooo','oyyyo','oylyo','oyyyo','.ooo.','..b..','..b..','..b..','..b..','..o..'],{o:'#402640',b:'#805338',y:'#ffab38',l:'#fffbd1'});
  return {sheet,frames};
}

let weather='clear', cinemaLayer, camera;
function setupCinema(){
  const world=document.getElementById('world'), btn=document.getElementById('cinemaBtn');
  const weatherBtn=document.getElementById('weatherBtn');
  const skies=['clear','petals','rain'];
  try{const saved=localStorage.getItem('bq-weather'); if(skies.includes(saved)) weather=saved}catch{}
  function weatherLabel(){
    weatherBtn.textContent='Weather · '+({clear:'Clear',petals:'Petals',rain:'Rain'})[weather];
    if(world.firstChild) world.firstChild.dataset.weather=weather;
  }
  weatherLabel();
  weatherBtn.onclick=()=>{
    weather=skies[(skies.indexOf(weather)+1)%skies.length]; weatherLabel();
    try{localStorage.setItem('bq-weather',weather)}catch{}
    cinemaLayer?.refresh();
  };
  const bar=document.createElement('div');
  bar.id='cinemaBar'; bar.hidden=true;
  bar.innerHTML='<button class="pick" aria-label="Previous district">←</button><output></output><button class="pick" aria-label="Next district">→</button><button class="pick">Pause</button><button class="pick" aria-pressed="false">Preview festival</button><button class="pick">Exit</button>';
  document.getElementById('panStops').after(bar);
  const [prev,next,play,festival,exit]=bar.querySelectorAll('button');
  let travel=null, index=0, auto=false, savedScroll=0, visible=false;
  function schedule(){
    clearTimeout(travel);
    if(auto && visible) travel=setTimeout(()=>shot(index+1),4500);
  }
  function stop(){
    clearTimeout(travel);
    auto=false; play.textContent='Play';
  }
  function preview(show){
    const inner=world.firstChild;
    inner.classList.toggle('festival-preview',show);
    festival.setAttribute('aria-pressed',String(show));
    festival.textContent=show?'End preview':'Preview festival';
    inner.querySelectorAll('.future-art').forEach(el=>el.remove());
    if(!show){ cinemaLayer?.wake();return; }
    const stage=Rules.TOWN_STAGES.length-1;
    const future=Object.fromEntries(TRACKS.map(t=>[t.id,{stage}]));
    for(const el of inner.querySelectorAll('.district')){
      const id=el.dataset.t;
      el.insertAdjacentHTML('beforeend',`<svg class="future-art" aria-hidden="true" viewBox="0 0 300 210">${districtArt(id,stage)}</svg>`);
    }
    inner.insertAdjacentHTML('beforeend',townLife(future,Wardrobe.party()).replace('class="life"','class="life future-art"'));
    cinemaLayer?.wake();
  }
  festival.onclick=()=>preview(festival.getAttribute('aria-pressed')!=='true');
  function close(){
    if(bar.hidden) return;
    preview(false);stop();bar.hidden=true;world.classList.remove('cinema');
    const inner=world.firstChild;
    inner.style.transform=inner.style.transition=inner.querySelector('.wsvg').style.transform=inner.querySelector('.wsvg').style.transition='';
    world.scrollLeft=savedScroll;btn.setAttribute('aria-pressed','false');btn.textContent='Panorama';
  }
  function shot(i,instant=false){
    index=(i+TRACKS.length)%TRACKS.length;
    const t=TRACKS[index], [x,y]=TOWN_AT[t.id], inner=world.firstChild;
    const scale=Math.min(1.73,Math.max(1.12,world.clientWidth/inner.clientWidth*3.1));
    const clamp=(n,full,viewport)=>Math.max(viewport-full*scale,Math.min(0,n));
    const dx=clamp(world.clientWidth/2-x/1200*inner.clientWidth*scale,inner.clientWidth,world.clientWidth);
    const dy=clamp(world.clientHeight*.54-(y-80)/440*inner.clientHeight*scale,inner.clientHeight,world.clientHeight);
    inner.style.transition=instant||motionOff()?'none':'transform 1.9s cubic-bezier(.32,.05,.14,1)';
    inner.style.transform='translate('+dx+'px,'+dy+'px) scale('+scale+')';
    const hills=inner.querySelector('.wsvg');
    hills.style.transition=inner.style.transition;
    hills.style.transform='translateX('+((x-600)/600*1.4)+'%) scale(1.03)';
    bar.querySelector('output').textContent=t.place;
    schedule();
  }
  function start(){
    savedScroll=world.scrollLeft;world.scrollLeft=0;
    world.classList.add('cinema');bar.hidden=false;play.hidden=motionOff();auto=!motionOff();
    btn.setAttribute('aria-pressed','true');btn.textContent='Exit panorama';
    play.textContent='Pause';shot(0);
    world.scrollIntoView({block:'center',behavior:motionOff()?'instant':'smooth'});
  }
  prev.onclick=()=>{stop();shot(index-1)};
  next.onclick=()=>{stop();shot(index+1)};
  play.onclick=()=>{if(auto)stop();else{auto=true;play.textContent='Pause';shot(index+1)}};
  exit.onclick=()=>{close();btn.focus({preventScroll:true})};
  btn.onclick=()=>bar.hidden?start():close();
  document.addEventListener('keydown',e=>{if(!bar.hidden&&!dlg.open&&e.key==='Escape')exit.click()});
  window.addEventListener('resize',()=>{if(!bar.hidden)shot(index,true)});
  window.addEventListener('hashchange',close);
  camera={close, setVisible(value){
    if(visible===value) return;
    visible=value;
    schedule();
  }};
}
function constructionShot(el,id){
  camera.close();
  const [x,y]=TOWN_AT[id], inner=el.parentNode;
  const origin=(x/12)+'% '+((y-90)/4.4)+'%';
  inner.animate([1,1.19,1.19,1].map(n=>({transform:'scale('+n+')',transformOrigin:origin})),{duration:1700,easing:'ease-in-out'});
  cinemaLayer?.burst(x,y);
}

// All sprites are specified in map units, independent of screen size.
function valleyFrame(draw,t,night,town,burst,coat='ginger'){
  const rain=weather==='rain';
  for(let i=0;i<3;i++) draw('shade',((i*657+t*15)%1880)-320,196+i*60,560,174,rain?.27:.14);
  for(let i=0;i<18;i++){
    const y=(t*55+i*11)%39, low=i%2;
    draw('shine',(low?687:707)+(i*17%(low?39:24)),(low?183:142)+y,2,5,.64);
  }
  for(let i=0;i<16;i++) draw('ripple',610+(i*57%105)+6*Math.sin(i+t),393+i*7%44,10+(i*13%20),2,.45+.35*Math.cos(t*2+i));
  for(const [x,y] of [[286,306],[515,323],[753,297],[927,307],[1111,350]]){
    draw('lamp',x,y-23,10,24);
    if(night||rain) draw('glow',x-26,y-46,62,62,.81+.09*Math.sin(5*t+x));
  }
  for(const {id} of TRACKS){
    const [x,y,k]=TOWN_AT[id],stage=town[id].stage;
    if(night&&stage) draw('glow',x-60*k,y-105*k,120*k,110*k,.3+stage*.05);
    if(stage===4) for(let j=0;j<8;j++) draw('shine',x-70+j*19,y-80-((t*21+j*29)%100),7,7,.6);
  }
  const walk=Math.sin(.32*t), frame=Math.floor(t*6)%2;
  draw(coat+frame,842+60*walk,350+Math.floor(Math.sin(t*14)),24,20,1,Math.cos(.32*t)<0);
  if(!rain) for(let i=0;i<9;i++){
    const x=68+137*i+Math.sin(.76*t+i)*38,y=330+43*Math.sin(i*4)+17*Math.cos(2*t+i);
    draw(night?'glow':'wing'+(i+frame)%2,x,y,night?13:9,night?13:8,.85);
  }
  if(rain){
    for(let i=0;i<180;i++){
      const y=(i*67+t*(321+i%7*26))%440;
      draw('rain',(i*101-y*.39+1200)%1200,y,5,12,.32+i%4*.09);
    }
    for(let i=0;i<30;i++){
      const phase=(i*.57+t*1.8)%1;
      draw('ripple',(i*151)%1200,313+i*73%122,4+phase*19,4,(1-phase)*.58);
    }
  }else if(weather==='petals'){
    for(let i=0;i<79;i++){
      const y=(i*71+t*(22+i%8*4))%440;
      draw(i%3?'petal':'bud',(i*397+y*1.3+30*Math.cos(y*.037+i)+1200)%1200,y,5+i%5,3+i%5,.9);
    }
  }
  if(burst){
    const dt=t-burst.t;
    if(dt<1.6) for(let i=0;i<40;i++){
      const dx=i*137%240-120;
      draw(i%2?'shine':'bud',burst.x+dx*dt,burst.y-(250+i%7*31)*dt+225*dt*dt,8,8,1-dt/1.6);
    }
  }
}
function makeAtmosphere(){
  const {sheet,frames}=valleyAtlas();
  const surface=document.createElement('canvas');
  surface.width=1200; surface.height=440;
  surface.className='atmosphere';surface.setAttribute('aria-hidden','true');
  const ctx=surface.getContext('2d');
  ctx.imageSmoothingEnabled=false;
  let host,coat='ginger',active=false,time=0,last=0,town,night,burst,raf=0,gpu;
  function paint2d(name,x,y,w,h,a=1,mirror=false){
    const f=frames[name];
    ctx.globalAlpha=a;
    if(mirror){ctx.save();ctx.scale(-1,1);x=-x-w}
    ctx.drawImage(sheet,f.x,f.y,f.w,f.h,Math.round(x),Math.round(y),Math.round(w),h);
    if(mirror) ctx.restore();
  }
  function refresh(){
    if(!host) return;
    if(gpu) gpu.paint(time,night,town,burst,coat);
    else {
      ctx.clearRect(0,0,1200,440);
      valleyFrame(paint2d,time,night,town,burst,coat);
    }
  }
  function tick(now){
    if(now-last>=1000/30){
      time+=Math.min(64,now-last)*.001;last=now;
      refresh();
    }
    raf=requestAnimationFrame(tick);
  }
  let tried=false;
  function wake(){
    cancelAnimationFrame(raf);
    if(!host?.isConnected) return;
    const running=active && !document.hidden && !motionOff() && !document.querySelector('dialog[open]');
    // SVG motion paths and CSS animations run independently of the canvas
    // clock. Pause them in place so the same villagers resume on return.
    host.classList.toggle('valley-resting',!running);
    const festival=host.classList.contains('festival-preview');
    for(const life of host.querySelectorAll('svg.life')){
      if(running && (!festival || life.classList.contains('future-art'))) life.unpauseAnimations();
      else life.pauseAnimations();
    }
    camera.setVisible(running);
    if(!running) return;
    raf=requestAnimationFrame(tick);
    if(!tried){
      tried=true;
      enhance().catch(()=>{}); // Keep Canvas if the optional renderer is offline.
    }
  }
  const observer=new IntersectionObserver(entries=>{active=entries.at(-1).isIntersecting;wake()});
  document.addEventListener('visibilitychange',wake);
  new MutationObserver(changes=>{
    if(changes.some(change=>change.target.localName==='dialog')) wake();
  }).observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']});
  async function enhance(){
    const asset=document.querySelector('meta[name=town-renderer]');
    if(!asset || navigator.connection?.saveData || !window.WebGLRenderingContext) return;
    // A deep link straight into a studio needs no 3D context or Pixi bundle.
    const probe=document.createElement('canvas').getContext('webgl');
    if(!probe) return;
    probe.getExtension('WEBGL_lose_context')?.loseContext();
    await new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src=asset.content; script.onload=resolve; script.onerror=reject;
      document.head.append(script);
    });
    const P=window.PIXI;
    if(!P || !P.isWebGLSupported()) return;
    const renderer=new P.WebGLRenderer();
    await renderer.init({width:1200,height:440,backgroundAlpha:0,antialias:false});
    const stage=new P.Container(), source=P.Texture.from(sheet).source;
    source.scaleMode='nearest';
    const textures={}, pool=[];
    for(const [key,f] of Object.entries(frames)) textures[key]=new P.Texture({source,frame:new P.Rectangle(f.x,f.y,f.w,f.h)});
    let cursor=0;
    function sprite(name,x,y,w,h,a=1,mirror=false){
      let item=pool[cursor];
      if(!item){item=new P.Sprite(textures[name]);stage.addChild(item);pool.push(item)}
      cursor++; item.visible=true;item.texture=textures[name];
      item.position.set(Math.round(x)+(mirror?w:0),Math.round(y));
      item.scale.set((mirror?-w:w)/frames[name].w,h/frames[name].h);
      item.alpha=a;
    }
    const canvas=renderer.canvas;
    canvas.className=surface.className;canvas.setAttribute('aria-hidden','true');canvas.dataset.engine='pixi';
    const paint=(...args)=>{
      cursor=0;valleyFrame(sprite,...args);
      for(let i=cursor;i<pool.length;i++)pool[i].visible=false;
      renderer.render(stage);
    };
    paint(time,night,town,burst,coat);
    gpu={canvas,paint};
    canvas.addEventListener('webglcontextlost',()=>{
      canvas.replaceWith(surface);gpu=null;refresh();
    },{once:true});
    surface.replaceWith(canvas);
  }
  return {
    refresh,wake,
    burst(x,y){burst={x,y,t:time}},
    attach(el,T){
      const selected=S.sample?'ginger':HomeRoom.coat();
      if(el===host){
        if(coat!==selected){coat=selected;refresh()}
        return;
      }
      coat=selected;
      if(host) camera.close();
      host=el;town=T;night=isMoonlit();burst=null;
      host.dataset.weather=weather;
      host.append(gpu?.canvas||surface);
      observer.disconnect();observer.observe(host);
      refresh();wake();
    }
  };
}
function syncCinema(host,T){
  cinemaLayer??=makeAtmosphere();
  cinemaLayer.attach(host,T);
}
