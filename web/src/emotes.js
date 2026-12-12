// A 72×72 stage, 24 frames. Pose the actual costume rig for each drawing.
// Render one sprite sheet per selection. Playback never rebuilds the SVG.
function stickerPose(look,action,frame){
  const t=frame/24, a=t*Math.PI*2;
  const wave=Math.sin(a), beat=Math.sin(2*a);
  const smooth=x=>.5-.5*Math.cos(Math.PI*Math.max(0,Math.min(1,x)));
  const lift=smooth(Math.min(t/.18,(1-t)/.18));
  let left=0,right=0,step=0,tilt=0,x=0,y=0,front='',back='',mood=look.mood;
  const gold='#ffca45', white='#fff8c6', red='#ff5379', ink='#291b43', mint='#5de1c6', lilac='#cb9afa';
  const at=(x,y,art)=>'<g transform="translate('+Math.round(x)+' '+Math.round(y)+')">'+art+'</g>';
  const shape=(c,d)=>'<path fill="'+c+'" d="'+d+'"/>';
  const blink=(u,v,c,size=2)=>at(u,v,size<1?'':size<2?shape(c,'M-1 -1h2v2h-2Z'):
    shape(c,'M-1 -3h2v2h2v2h-2v2h-2v-2h-2v-2h2Z')+shape(white,'M-1 -1h2v2h-2Z'));
  const heart=(u,v,c,big=false)=>at(u,v,big?
    shape(ink,'M-6 -4h5v1h2v-1h5v2h1v5H5v2H3v2H1v1h-2V7h-2V5h-2V3h-2v-5h1Z')+
    shape(c,'M-5 -3h4v1h2v-1h4v2h1v3H4v2H2v2H1v1h-2V6h-1V4h-2V2h-2v-3h1Z')+
    shape(white,'M-4 -2h2v1h-1v2h-2v-2h1Z'):
    shape(c,'M-3 -2h2v1h2v-1h2v1h1v2H3v1H2v1H1v1h-2V3h-1V2h-1V1h-1v-2h1Z'));
  switch(action){
    case 'hello':
      right=lift*(105+24*Math.sin(3*a));tilt=-5*lift;
      y=-Math.abs(beat);left=lift*9;
      if(frame>=8&&frame<14)mood=2;
      if(lift>.6)front=blink(62,21+beat*2,gold)+blink(66,30,white,1+wave);
      break;
    case 'cheer':{
      const jump=Math.max(0,-Math.cos(2*a));
      y=-8*jump;left=right=16+108*smooth((jump+.1)*.9);step=jump*3;tilt=wave*5;
      if(jump>.1)mood=1;
      for(let i=0;i<15;i++){
        const u=(t+i*.17)%1, side=i%2?1:-1;
        back+=at(36+side*(13+18*u),56-45*Math.sin(Math.PI*u*.92)+i%7,
          shape([mint,gold,red,lilac][i%4],i%2?'M-1 -1h2v4h-2Z':'M-2 -1h4v2h-4Z'));
      }
      break;
    }
    case 'love':
      left=right=lift*42;tilt=wave*6;
      if(lift>.45)mood=1;
      for(let i=0;i<4;i++){
        const u=(t+i*.25)%1;
        if(u<.92)front+=heart(36+(i%2?-1:1)*(18+u*10),44-39*u,i%2?red:'#ff88b8',u>.22&&u<.72);
      }
      if(lift>.3)front+=heart(36,49+beat*2,red,true);
      break;
    case 'dance':
      left=44+39*wave;right=44-39*wave;x=3*wave;tilt=-8*wave;
      step=3*wave;y=-Math.abs(beat)*2;
      if(Math.abs(wave)>.85)mood=1;
      for(let i=0;i<2;i++){
        const u=(t+i*.5)%1;
        back+=at(i?10:60,44-u*31,shape(i?gold:mint,'M0 -5h6v4H2v6h-5V2h3Z')+shape(white,'M1 -4h4v1H1Z'));
      }
      break;
    case 'magic':
      tilt=wave*6;left=right=20+lift*55;
      if(lift>.8)mood=3;
      for(let i=0;i<9;i++){
        const p=a+i*2*Math.PI/9, px=36+29*Math.cos(p),py=41+9*Math.sin(p)-13*lift;
        const dust=blink(px,py,[mint,gold,lilac][i%3],i%3===1?1:2);
        if(Math.sin(p)>0)front+=dust;else back+=dust;
      }
      break;
    case 'nap':
      tilt=5+3*wave;y=1+wave;left=right=3+3*wave;mood=5;
      for(let i=0;i<2;i++){
        const u=(t+i*.5)%1;
        if(u<.9)front+=at(54+10*u,27-23*u,shape(i?lilac:mint,'M-3 -3h6v2H2v1H1v1H0v1h3v2h-6V2h1V1h1V0h1v-1h-3Z'));
      }
      break;
  }
  const pose=Object.fromEntries(Object.entries({left,right,step,tilt}).map(([k,v])=>[k,Math.round(v)]));
  return back+at(12+x,10+y,Wardrobe.art({...look,mood,pose}))+front;
}

async function stickerFrames(look,action,outline){
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="432" height="288" shape-rendering="crispEdges">'+
    Array.from({length:24},(_,i)=>'<g transform="translate('+i%6*72+' '+Math.floor(i/6)*72+')">'+stickerPose(look,action,i)+'</g>').join('')+'</svg>';
  const image=new Image();
  const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
  try{image.src=url;await image.decode()}finally{URL.revokeObjectURL(url)}
  const sheet=document.createElement('canvas');
  sheet.width=432;sheet.height=288;
  const ctx=sheet.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(image,0,0);
  const frames=[];
  for(let i=0;i<24;i++){
    const tile=ctx.getImageData(i%6*72,Math.floor(i/6)*72,72,72);
    if(outline){
      const pixels=tile.data;
      for(let j=0;j<72*72;j++){
        const index=j*4;
        if(pixels[index+3]!==255)continue;
        for(const n of [-72,72,1,-1]){
          const k=(j+n)*4;
          if(!pixels[k+3]&&k>=0&&k<pixels.length&&Math.abs(j%72-(j+n)%72)<2){
            pixels[k]=255;pixels[k+1]=253;pixels[k+2]=235;pixels[k+3]=254;
          }
        }
      }
      for(let k=3;k<pixels.length;k+=4)if(pixels[k]===254)pixels[k]=255;
      ctx.putImageData(tile,i%6*72,Math.floor(i/6)*72);
    }
    frames.push(tile.data);
  }
  return {sheet,frames};
}

function openEmotes(look){
  const owner=draftKey('emote');
  if(!owner||document.getElementById('emotes'))return;
  const panel=document.createElement('dialog');
  panel.id='emotes';panel.setAttribute('aria-labelledby','emoteTitle');
  const options={hello:'Wave',cheer:'Cheer',love:'Hearts',dance:'Dance',magic:'Stardust',nap:'Doze'};
  panel.innerHTML=`<div class="dlg"><div class="dlg-h"><div><p class="eyebrow">Town tailor</p>
    <h2 id="emoteTitle">Animated stickers</h2></div><button class="x" aria-label="Close animated stickers">✕</button></div>
    <div class="sticker-desk">
      <div><div class="sticker-screen"><canvas width="72" height="72" role="img" aria-label="Character sticker"></canvas></div>
        <div class="pose-scrub"><button class="pick" type="button" id="posePlay"></button>
        <input id="poseFrame" type="range" min="1" max="24" value="1" aria-label="Frame"><output>1 / 24</output></div>
      </div>
      <div class="pose-side"><div class="pose-picker" role="group" aria-label="Action">
        ${Object.entries(options).map(([id,name])=>'<button type="button" class="btn" data-pose-pick="'+id+'">'+name+'</button>').join('')}</div>
        <div class="row"><label>Speed <select id="poseSpeed"><option value="12">Slow</option><option value="8" selected>Normal</option><option value="5">Fast</option></select></label>
          <label><input type="checkbox" checked id="poseBorder"> Cream outline</label></div>
        <div class="row"><button type="button" class="btn cta" id="poseGif">Save GIF</button>
          <button type="button" class="btn" id="poseSave">Save frame PNG</button></div>
        <button type="button" class="btn link" id="poseSheet">Save sprite sheet →</button>
        <p class="note">Transparent loop · 432 × 432. Scrub to pick a still, or save all 24 frames in a 6 × 4 grid.</p>
        <p id="poseStatus" role="status" class="note"></p>
      </div>
    </div></div>`;
  document.body.append(panel);
  const $=s=>panel.querySelector(s);
  const display=$('canvas'),ctx=display.getContext('2d'),range=$('#poseFrame');
  const message=$('#poseStatus'),play=$('#posePlay'),speed=$('#poseSpeed');
  const active=()=>panel.open&&owner===draftKey('emote');
  let at=0, data, action='hello', running=!motionOff(), tick=0, revision=0;
  function paint(){
    if(!active()||!data)return;
    ctx.clearRect(0,0,72,72);
    ctx.drawImage(data.sheet,at%6*72,Math.floor(at/6)*72,72,72,0,0,72,72);
    range.value=at+1;
    $('output').textContent=(at+1)+' / 24';
  }
  function schedule(){
    clearTimeout(tick);
    play.textContent=running?'Pause':'Play';
    if(!active()||!running||!data||document.hidden)return;
    tick=setTimeout(()=>{at=(at+1)%24;paint();schedule()},Number(speed.value)*10);
  }
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const preference=()=>{if(motionOff()){running=false;schedule()}};
  reduced.addEventListener('change',preference);
  document.addEventListener('visibilitychange',schedule);
  panel.onclose=()=>{
    clearTimeout(tick);revision++;
    reduced.removeEventListener('change',preference);
    document.removeEventListener('visibilitychange',schedule);
    panel.remove();
  };
  function enabled(ok){
    for(const control of [play,range,$('#poseGif'),$('#poseSave'),$('#poseSheet')])control.disabled=!ok;
  }
  async function load(){
    const job=++revision;
    data=null;enabled(false);schedule();
    ctx.clearRect(0,0,72,72);
    message.textContent='Drawing…';
    panel.querySelector('.pin-print')?.remove();
    panel.querySelectorAll('[data-pose-pick]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.posePick===action));
    try{
      const result=await stickerFrames(look,action,$('#poseBorder').checked);
      if(!active()||job!==revision)return;
      data=result;at=running?0:6;
      message.textContent='';
      display.setAttribute('aria-label',options[action]+' sticker');
      enabled(true);paint();schedule();
    }catch{if(job===revision)message.textContent='Couldn’t draw the frames. Choose another action to retry.'}
  }
  async function save(type){
    if(!data||!active())return;
    const job=revision, frame=at;
    const filename=type==='still'?'builder-quest-emote.png':'builder-quest-'+action+(type==='gif'?'.gif':'-sheet.png');
    message.textContent='Preparing file…';
    try{
      let file;
      if(type==='gif'){
        const bytes=stickerGif(data.frames,72,72,6,Number(speed.value));
        file=new Blob([bytes],{type:'image/gif'});
      }else{
        const out=document.createElement('canvas'),c=out.getContext('2d');
        const sheet=type==='sheet';
        out.width=sheet?1728:864;out.height=sheet?1152:864;
        c.imageSmoothingEnabled=false;
        if(sheet)c.drawImage(data.sheet,0,0,out.width,out.height);
        else c.drawImage(data.sheet,frame%6*72,Math.floor(frame/6)*72,72,72,0,0,864,864);
        file=await new Promise(resolve=>out.toBlob(resolve,'image/png'));
      }
      if(!active()||job!==revision)return;
      await saveStudioImage(file,filename,type==='still');
      if(job===revision)message.textContent=type==='gif'?'Loop saved.':type==='still'?'Saved frame '+(frame+1)+'.':'Sprite sheet saved · 288 × 288 per frame.';
    }catch{if(job===revision)message.textContent='Couldn’t save that file. Try again or pick another format.'}
  }
  panel.querySelectorAll('[data-pose-pick]').forEach(b=>b.onclick=()=>{action=b.dataset.posePick;load()});
  $('#poseBorder').onchange=load;
  $('#poseGif').onclick=()=>save('gif');
  $('#poseSave').onclick=()=>save('still');
  $('#poseSheet').onclick=()=>save('sheet');
  $('.x').onclick=()=>panel.close();
  play.onclick=()=>{running=!running;schedule()};
  range.oninput=()=>{running=false;at=Number(range.value)-1;paint();schedule()};
  speed.onchange=schedule;
  panel.showModal();load();
}
