// Name Your Town. Render the print locally from exactly the player's sign,
// current design and optional cast. Never include profile names or XP.
const postcardViews=[
  ['town','Sunny valley','#114d54','#c54d36','#fff5d4'],
  ['market','Lantern fair','#7b2547','#ac562f','#ffead4'],
  ['forest','Forest path','#125848','#9e452d','#f5f3d5'],
  ['harbor','Sky harbor','#154776','#bf4b3e','#ffefd6'],
  ['library','Moon library','#463070','#87522b','#fff3de'],
  ['summit','Star tower','#29254d','#5941a4','#f1eeff']
];
const postcardStamps={star:'Star',compass:'Compass',envelope:'Letter',lantern:'Lantern',seed:'Moon seed',conch:'Shell'};
const postcardButton=`<section id="postcard" aria-label="Postcard studio">
  <div class="row post-commands">
    <button type="button" class="btn" id="savePostcard">Save postcard PNG</button>
    <button type="button" class="pick" id="postDesign" aria-controls="postStudio" aria-expanded="false">Design postcard</button>
  </div>
  <div id="postStudio" hidden>
    <div class="post-menu"><label>Scene<select id="postView">${postcardViews.map(([,name],i)=>'<option value="'+i+'">'+name+'</option>').join('')}</select></label>
      <label>Stamp<select id="postStamp">${Object.entries(postcardStamps).map(([value,name])=>'<option value="'+value+'">'+name+'</option>').join('')}</select></label>
      <label>On the card<select id="postCast"><option value="land">Scenery only</option><option value="cat">Miso</option><option value="builder">My character</option><option value="pair">Both</option></select></label>
    </div>
    <button type="button" id="postZoom" hidden aria-label="Enlarge postcard"><canvas width="1200" height="827" role="img" aria-label="Postcard proof"></canvas><span>Zoom ↗</span></button>
    <p class="note">Download the picture to keep this design. Your choices stay off the welcome sign.</p>
  </div>
  <p class="note" role="status" id="postState"></p>
</section>`;
async function postcardLayer(art,w,h){
  const picture=new Image();
  const xml=new DOMParser().parseFromString(art,'image/svg+xml').documentElement;
  xml.setAttribute('width',w);xml.setAttribute('height',h);
  xml.setAttribute('xmlns','http://www.w3.org/2000/svg');
  picture.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(xml.outerHTML);
  await picture.decode();
  return picture;
}
function cardLines(ctx,sign){
  // Don't bisect a multi-code-point emoji or split a combining accent.
  const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter(undefined,{granularity:'grapheme'}):null;
  const lines=[];
  for(const paragraph of sign.split(/\r?\n/)){
    let line='';
    for(const word of paragraph.trim().split(/\s+/)){
      if(line&&ctx.measureText(line+' '+word).width>1020){lines.push(line);line=''}
      if(line)line+=' ';
      const characters=segmenter?[...segmenter.segment(word)].map(s=>s.segment):[...word];
      for(const c of characters){
        if(line&&ctx.measureText(line+c).width>1020){lines.push(line);line=''}
        line+=c;
      }
    }
    lines.push(line);
  }
  return lines;
}
async function postcardCanvas(sign,{view=0,stamp='star',cast='land',member=0}={}){
  const [place,,accent,red,paper]=postcardViews[view];
  const sunny=place==='town';
  const hero=cast==='builder'||cast==='pair',pet=cast==='cat'||cast==='pair';
  const outfit=hero?Wardrobe.party().find(p=>p.i===member)?.look:null;
  const town=document.getElementById('townArt');
  if(sunny&&!town.getAttribute('src'))town.src=town.dataset.src;
  const type='600 44px "Pixelify Sans", "Inter", sans-serif';
  const [art,seal,player,miso]=await Promise.all([
    sunny?town.decode().then(()=>town):postcardLayer(stageArt(place),1120,560),
    postcardLayer(keepsakeIcon(stamp),96,96),
    outfit?postcardLayer(Wardrobe.figure(outfit),144,168):null,
    pet?postcardLayer(misoArt(HomeRoom.coat()),96,96):null,
    document.fonts.load(type).catch(()=>{})
  ]);
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  ctx.font=type;
  const lines=cardLines(ctx,sign);
  const h=772+lines.length*55;
  canvas.width=1200;canvas.height=h;
  const ink='#28233b';
  const box=(color,x,y,w,height)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,height)};
  box(ink,0,0,1200,h);box(paper,7,7,1186,h-14);
  // The envelope border and scalloped stamp are independent of the game skin.
  ctx.save();ctx.beginPath();ctx.rect(12,12,1176,h-24);ctx.clip();
  for(let x=-20,i=0;x<1210;x+=68,i++){
    ctx.fillStyle=i%2?red:accent;
    for(const y of [12,h-26]){
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+40,y);ctx.lineTo(x+24,y+14);ctx.lineTo(x-16,y+14);ctx.fill();
    }
  }
  ctx.restore();
  box(ink,35,35,1130,570);
  ctx.imageSmoothingEnabled=false;
  if(sunny)ctx.drawImage(art,0,43,art.naturalWidth,600,40,40,1120,560);
  else ctx.drawImage(art,40,40,1120,560);
  function character(pic,x,y,w,height){
    ctx.fillStyle='#18142877';ctx.beginPath();ctx.ellipse(x+w/2,y+height-4,w*.45,11,0,0,Math.PI*2);ctx.fill();
    ctx.drawImage(pic,x,y,w,height);
  }
  if(player)character(player,sunny?513:300,381,144,168);
  if(miso)character(miso,sunny?778:764,453,96,96);
  ctx.save();ctx.translate(1055,138);ctx.rotate(.103);
  box('#21192b66',-65,-65,144,151);
  box(paper,-72,-72,144,144);
  for(let i=-63;i<72;i+=18){
    for(const [x,y] of [[i,-72],[i,72],[-72,i],[72,i]]){
      ctx.fillStyle=paper;ctx.beginPath();ctx.arc(x,y,6,0,Math.PI*2);ctx.fill();
    }
  }
  box(accent,-61,-61,122,122);box(paper,-56,-56,112,112);
  ctx.drawImage(seal,-48,-48,96,96);ctx.restore();
  ctx.textAlign='center';ctx.font=type;ctx.fillStyle=ink;
  lines.forEach((line,i)=>{
    ctx.direction=/^[^A-Za-z]*[\u0590-\u08ff]/u.test(line)?'rtl':'ltr';
    ctx.fillText(line,600,670+55*i,1020);
  });
  ctx.direction='ltr';ctx.fillStyle=accent;ctx.font='700 27px "Pixelify Sans",monospace';
  ctx.fillText('B U I L D E R   Q U E S T',600,h-65);
  for(const x of [271,828])box(accent,x,h-76,101,4);
  return canvas;
}
async function townPostcard(sign,design){
  const card=await postcardCanvas(sign,design);
  return new Promise(resolve=>card.toBlob(resolve,'image/png'));
}
function wirePostcard(button,getSign){
  const host=button.closest('#postcard'),find=s=>host.querySelector(s);
  const panel=find('#postStudio'),open=find('#postDesign'),notice=find('#postState'),zoom=find('#postZoom');
  const sign=document.getElementById('signPreview');
  let revision=0,job=0,timeout,proof;
  const design=()=>({view:Number(find('#postView').value),stamp:find('#postStamp').value,cast:find('#postCast').value});
  const fits=text=>text.length<=400&&text.split('\n').length<=12;
  const limit='A postcard fits up to 400 characters and 12 lines. Your full text is still in the quest.';
  function refresh(){
    clearTimeout(timeout);
    const current=++revision,text=getSign().trim();
    proof=null;notice.textContent='';
    host.querySelector('.pin-print')?.remove();
    host.hidden=!text;
    const show=!!text&&fits(text)&&!panel.hidden;
    sign.classList.toggle('post-proof-ready',show);
    zoom.hidden=!show;
    zoom.disabled=true;
    button.disabled=!fits(text);
    if(!fits(text)){notice.textContent=limit;return}
    if(!show)return;
    timeout=setTimeout(async()=>{
      try{
        const card=await postcardCanvas(text,design());
        if(current!==revision||!host.isConnected)return;
        proof=card;
        card.setAttribute('role','img');
        card.setAttribute('aria-label','Postcard preview');
        zoom.querySelector('canvas').replaceWith(card);
        zoom.disabled=false;
      }catch{
        if(current!==revision)return;
        sign.classList.remove('post-proof-ready');
        zoom.hidden=true;
        notice.textContent='Couldn’t draw this preview. Try another scene.';
      }
    },170);
  }
  function display(show){
    panel.hidden=!show;open.setAttribute('aria-expanded',String(show));
    open.textContent=show?'Hide design':'Design postcard';
    refresh();
  }
  open.onclick=()=>display(panel.hidden);
  host.querySelectorAll('select').forEach(menu=>menu.onchange=refresh);
  zoom.onclick=()=>{if(proof)magnifyPrint(proof,'Welcome postcard')};
  button.onclick=async()=>{
    const text=getSign().trim(),token=revision,request=++job;
    if(!text||!fits(text)){notice.textContent=limit;return}
    button.disabled=true;notice.textContent='Drawing your postcard…';
    try{
      const data=proof?await new Promise(resolve=>proof.toBlob(resolve,'image/png')):await townPostcard(text,design());
      if(!host.isConnected||token!==revision||text!==getSign().trim())return;
      await saveStudioImage(data,'builder-quest-town.png');
      if(token===revision)notice.textContent='Postcard ready. Only you have this copy.';
    }catch(e){
      if(token===revision)notice.textContent=['dismissed','cancelled'].includes(e?.code)?'':'Couldn’t save this postcard. Try again.';
    }finally{if(job===request&&token===revision)button.disabled=false}
  };
  display(practice);
  return refresh;
}
