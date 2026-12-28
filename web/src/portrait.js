/* Draw a travel print from the map's art layers only. No screenshots, account details or quest text. */
async function openPortrait(){
  const world = document.querySelector('#world .world-in');
  if(S.sample || !world || dlg.open) return;
  const canName = S.live || (!window.claude?.use && !window.BQHost);
  const town = canName && world.querySelector('.gate-sign:not(.blank)')?.textContent || '';
  const tool = canName && world.querySelector('.tool-sign')?.textContent || '';
  body.innerHTML = `<div class="dlg portrait">
    <div class="dlg-h"><div><p class="eyebrow">Builder Quest · Print shop</p>
      <h2 id="dlgTitle">Town portrait</h2></div><button class="x" id="dlgX" aria-label="Close">✕</button></div>
    <canvas id="portraitPreview" width="2400" height="1260" role="img" aria-label="Preview of your town" hidden></canvas>
    <fieldset disabled>
      <legend class="vh">Portrait options</legend>
      <div class="portrait-frames">
        <label><input type="radio" name="frame" value="postcard" checked> Postcard</label>
        <label><input type="radio" name="frame" value="panorama"> Panorama</label>
        <label><input type="radio" name="frame" value="party"> Party</label>
      </div>
      ${town || tool?`<label class="portrait-check"><input type="checkbox" id="portraitNames"> Include ${town && tool?'town and tool names':town?'town name':'tool name'}</label>
        <p class="note">${[town,tool].filter(Boolean).map(n=>esc(n)).join(' · ')}</p>`:''}
    </fieldset>
    <div class="row"><button type="button" class="btn cta" id="portraitSave" disabled>Download PNG</button>
      <span class="note" role="status">Drawing your town…</span></div>
    <p class="note">Only the picture above goes into your file. Nothing is posted.</p>
  </div>`;
  const canvas = body.querySelector('canvas'), save = body.querySelector('#portraitSave');
  const options = body.querySelector('fieldset'), names = body.querySelector('#portraitNames');
  const note = body.querySelector('[role=status]');
  body.querySelector('#dlgX').onclick = ()=>dlg.close();
  dlg.showModal(); dlg.scrollTop = 0;
  // Release both large canvases and the optional names once the print shop closes.
  dlg.addEventListener('close', ()=>{
    if(!dlg.open && canvas.isConnected) body.replaceChildren();
  }, {once:true});
  try{
    const [scene,lineup] = await Promise.all([portraitScene(world),Wardrobe.lineup().catch(()=>null), document.fonts.load('700 60px "Pixelify Sans"').catch(()=>{})]);
    if(!dlg.open || !canvas.isConnected) return;
    if(!lineup) options.querySelector('[value=party]').disabled=true;
    function refresh(){
      body.querySelector('.pin-print')?.remove();
      const frame=options.querySelector('[name=frame]:checked').value;
      const party=frame==='party', postcard=frame!=='panorama';
      if(names) names.disabled=party;
      if(party){
        canvas.height=1260;
        const c=canvas.getContext('2d');
        c.scale(2,2);
        portraitFrame(c,'Builder Quest');
        c.imageSmoothingEnabled=false;
        c.drawImage(scene,30,30,1140,418);
        c.drawImage(lineup,30,30,1140,418);
        canvas.setAttribute('aria-label','Party portrait with your saved looks');
        note.textContent='2400 × 1260 px · Saved looks only, no names';
        return;
      }
      const show = names?.checked;
      canvas.height = postcard ? 1260 : 880;
      const ctx = canvas.getContext('2d');
      ctx.scale(2,2);
      if(postcard){
        portraitFrame(ctx, show && town || 'Builder Quest');
        ctx.translate(30,30); ctx.scale(.95,.95);
      }
      ctx.drawImage(scene,0,0,1200,440);
      function sign(name, x, y, max){
        if(!name) return;
        ctx.font = '700 17px "Pixelify Sans", sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const width = Math.min(max,ctx.measureText(name).width+18);
        x = Math.max(width/2+5,x);
        ctx.fillStyle='#192638'; ctx.fillRect(x-width/2-2,y-14,width+4,30);
        ctx.fillStyle='#ffdfa0'; ctx.fillRect(x-width/2,y-12,width,24);
        ctx.fillStyle='#192638'; ctx.fillText(name,x,y,width-12);
      }
      if(show){
        sign(town,GATE_AT[0],GATE_AT[1]-88,160);
        sign(tool,TOWN_AT.maker[0],TOWN_AT.maker[1]-43,142);
      }
      canvas.setAttribute('aria-label',`${postcard?'Postcard':'Panorama'} of ${show && town || 'your town'}${show && tool?', with '+tool+' on the Workshop':''}`);
      note.textContent = `${canvas.width} × ${canvas.height} px`;
    }
    refresh(); canvas.hidden = false;
    options.disabled = save.disabled = false;
    options.onchange = refresh;
    save.onclick = async ()=>{
      options.disabled = save.disabled = true;
      note.textContent = 'Preparing PNG…';
      try{
        const file = await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
        if(!dlg.open || !canvas.isConnected || S.sample) return;
        await saveStudioImage(file,'builder-quest-portrait.png');
        note.textContent = 'PNG ready. Share it with a friend!';
      }catch(e){ note.textContent = ['cancelled','dismissed'].includes(e?.code) ? 'Download cancelled.' : 'Couldn’t save this image. Try again.'; }
      finally{ options.disabled = save.disabled = false; }
    };
  }catch{ note.textContent = 'Couldn’t draw the portrait. Reopen the print shop to try again.'; }
}

// Assemble the same geometry even on a phone where only one district fits on screen.
async function portraitScene(world){
  const css = getComputedStyle(document.documentElement);
  const color = name => css.getPropertyValue(name).trim();
  function image(url){
    return new Promise((resolve,reject)=>{
      const img = new Image();
      img.onload = ()=>resolve(img); img.onerror = reject;
      img.src = url;
    });
  }
  function svg(content){
    const xml = `<svg xmlns="http://www.w3.org/2000/svg" width="2400" height="880" viewBox="0 0 1200 440">${content}</svg>`;
    return image('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(xml.replace(/var\((--[\w-]+)\)/g, (_,key)=>color(key))));
  }
  const scene = document.createElement('canvas');
  scene.width=2400; scene.height=880;
  const ctx = scene.getContext('2d'); ctx.scale(2,2);
  const base = image(terrainUrl());
  const districts = TRACKS.map(({id})=>{
    const [x,y,k] = TOWN_AT[id];
    const stage = Number(world.querySelector(`.district[data-t="${id}"]`).className.match(/\bst(\d+)\b/)[1]);
    return `<g transform="translate(${x-150*k} ${y-190*k}) scale(${k})">${districtArt(id,stage)}</g>`;
  }).join('');
  // Pin walkers to distinct spots along the road. Keep the live builders, gate and festival flags.
  const life = world.querySelector('.life').cloneNode(true);
  const road = document.createElementNS('http://www.w3.org/2000/svg','path');
  road.setAttribute('d',ROAD_D);
  const walkers = [...life.querySelectorAll('animateMotion')].filter(m=>m.getAttribute('path')===ROAD_D);
  // Leave the five entrances clear, with room for the last traveler (the cart).
  const stops = [.244, .785, .612, .26, .804, .588, .434, .636, .792, .452];
  walkers.forEach((motion,i)=>{
    const cart = i===walkers.length-1 && walkers.length>=4;
    const p = road.getPointAtLength(road.getTotalLength() * (cart ? .408 : stops[i % stops.length]));
    motion.parentElement.setAttribute('transform',`translate(${p.x} ${p.y+3})`);
    motion.parentElement.insertAdjacentHTML('afterbegin', `<ellipse rx="${cart?20:8}" ry="2" fill="#1a2446" opacity=".36"/>`);
  });
  life.querySelectorAll('animate,animateMotion,animateTransform').forEach(el=>el.remove());
  const extras = [...world.querySelectorAll('.fire')].map(el=>{
    const x = parseFloat(el.style.left)*12, y = parseFloat(el.style.top)*4.4;
    return `<path d="M${x-4} ${y}v-6h3v-6h2v5h3v7Z" fill="#e8602e"/><rect x="${x-2}" y="${y-6}" width="4" height="6" fill="#ffde62"/>`;
  }).join('');
  const boat = world.querySelector('.boat svg')?.innerHTML || '';
  const birds = world.querySelector('.birds svg')?.innerHTML || '';
  const sky = isMoonlit() ? '' : `<g transform="translate(284 61)">${birds}</g><g transform="translate(879 95) scale(.82)">${birds}</g>`;
  const foreground = svg(`${sky}${districts}<g shape-rendering="crispEdges">${life.innerHTML}${extras}<g transform="translate(725 386)">${boat}</g></g>`);
  const [land, town] = await Promise.all([base,foreground]);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(land,0,0,1200,440);
  ctx.drawImage(town,0,0,1200,440);
  if(isMoonlit()){
    for(const light of world.querySelectorAll('.beacon,.fly,.fire')){
      const x = parseFloat(light.style.left)*12, y = parseFloat(light.style.top)*4.4;
      const radius = light.classList.contains('beacon')?34:13;
      const glow = ctx.createRadialGradient(x,y,1,x,y,radius);
      glow.addColorStop(0,'#ffef89'); glow.addColorStop(.2,'#ffe45a80'); glow.addColorStop(1,'#ffc53000');
      ctx.fillStyle=glow; ctx.fillRect(x-radius,y-radius,2*radius,2*radius);
    }
  }
  return scene;
}

function portraitFrame(ctx,title){
  const paper='#fff4da', ink='#192638', red='#ba4938', blue='#2b6791';
  ctx.fillStyle=paper; ctx.fillRect(0,0,1200,630);
  // Airmail trim and a dark keyline around the scene.
  for(let i=0;i<40;i++){
    ctx.fillStyle=i%2?red:blue;
    for(const y of [6,616]){
      ctx.beginPath(); ctx.moveTo(6+30*i,y+8); ctx.lineTo(14+30*i,y); ctx.lineTo(30+30*i,y);
      ctx.lineTo(22+30*i,y+8); ctx.fill();
    }
  }
  ctx.fillStyle=ink; ctx.fillRect(26,26,1148,426);
  ctx.fillStyle=red; ctx.font='700 22px "Pixelify Sans",sans-serif'; ctx.fillText('G R E E T I N G S   F R O M',36,500);
  ctx.font='700 76px "Pixelify Sans",sans-serif';
  ctx.fillStyle='#efbe67'; ctx.fillText(title,37,578,800);
  ctx.fillStyle=ink; ctx.fillText(title,34,574,800);
  // Perforated pixel castle stamp and cancellation.
  ctx.save(); ctx.translate(1106,531); ctx.rotate(.06);
  ctx.fillStyle=ink; ctx.fillRect(-58,-62,116,124);
  ctx.fillStyle=paper;
  for(let i=-48;i<=48;i+=12){
    for(const n of [-1,1]){
      ctx.beginPath(); ctx.arc(i,n*62,4,0,2*Math.PI); ctx.fill();
      ctx.beginPath(); ctx.arc(n*58,i,4,0,2*Math.PI); ctx.fill();
    }
  }
  ctx.fillStyle='#8dcfc8'; ctx.fillRect(-49,-53,98,106);
  ctx.fillStyle='#ffd368'; ctx.fillRect(13,-45,24,24);
  ctx.fillStyle=red; ctx.fillRect(-1,-44,14,10);
  ctx.fillStyle=ink; ctx.fillRect(-3,-44,3,24); ctx.fillRect(-49,23,98,30);
  for(const x of [-30,-9,12]){
    const y=x===-9?-28:-14;
    ctx.fillStyle=ink; ctx.fillRect(x,y,18,25-y);
    ctx.fillStyle=paper; ctx.fillRect(x+3,y+6,12,18-y);
    ctx.fillRect(x+6,y,6,3);
    ctx.fillStyle=ink; ctx.fillRect(x+7,y+11,4,8);
  }
  ctx.fillRect(-5,10,10,15);
  ctx.fillStyle=paper; ctx.textAlign='center'; ctx.font='700 14px "Pixelify Sans",sans-serif';
  ctx.fillText('Builder Quest',0,43,88);
  ctx.restore();
  ctx.save(); ctx.strokeStyle=blue; ctx.lineWidth=3; ctx.globalAlpha=.75;
  for(let i=0;i<4;i++){
    const y=510+i*15;
    ctx.beginPath(); ctx.moveTo(888,y);
    for(let j=0;j<4;j++) ctx.bezierCurveTo(900+j*48,y-14,924+j*48,y+14,936+j*48,y);
    ctx.stroke();
  }
  ctx.restore();
}
