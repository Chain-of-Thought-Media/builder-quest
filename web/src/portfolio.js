// Print a contact sheet from a deliberately selected set of gallery PNGs.
// The preview canvas is the exact file exported, with no underlying metadata.
function composePortfolio(host, prints, leave, valid){
  host.innerHTML=`<div class="row"><button type="button" class="btn" id="leavePoster">← Gallery</button><h3>Exhibition poster</h3></div>
    <p class="note" id="printInstructions">Pick up to six prints in the order you want them to appear. Only the title and the prints you choose will go on the poster.</p>
    <div class="poster-picks" role="group" aria-label="Choose prints" aria-describedby="printInstructions">${prints.map(({url,name},i)=>`<button type="button" aria-pressed="false" aria-label="${i+1}. ${esc(name)}"><img alt="" src="${url}"><span></span></button>`).join('')}</div>
    <label class="f" for="posterTitle">Exhibition title<input type="text" id="posterTitle" autocomplete="off" maxlength="36" placeholder="My first collection"></label>
    <div class="row"><label class="f" for="posterPaper">Paper</label><select id="posterPaper"><option>Sunshine</option><option>Midnight</option><option>Rose</option></select><output role="status"></output></div>
    <canvas id="folio" width="1600" height="1200" role="img" aria-label="Poster preview" hidden></canvas>
    <button type="button" class="btn cta" id="savePoster" disabled>Download poster PNG</button>`;
  const find=s=>host.querySelector(s);
  const canvas=find('#folio'), ctx=canvas.getContext('2d'), save=find('#savePoster');
  const picks=[...host.querySelectorAll('.poster-picks button')];
  const title=find('#posterTitle'), paper=find('#posterPaper'), status=find('output');
  let selection=[], generation=0;
  find('#leavePoster').onclick=leave;
  function draw(images){
    const [bg,ink,honey,accent,mat]=[
      ['#fff5d6','#162438','#ffbd28','#e8543e','#ffffff'],
      ['#191631','#fff4d6','#ffe692','#7ce4cf','#383464'],
      ['#ffe4d8','#401d40','#ff8761','#ac3380','#fffafa']
    ][paper.selectedIndex];
    const n=images.length, cols=n<=1?1:n<=4?2:3;
    const h=n===1?960:cols===2?580:445;
    const width=1600,height=310+Math.ceil(n/cols)*(h+42);
    canvas.height=height;
    const box=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h)};
    const type=(size,color,x,y,value,max)=>{
      ctx.font='700 '+size+'px "Pixelify Sans", monospace';
      ctx.fillStyle=color;
      ctx.fillText(value,x,y,max);
    };
    function star(x,y,s,c){
      for(let i=-3;i<=3;i++){
        const w=[3,1,0,0][Math.abs(i)];
        box(x-s*w,y+s*i,s*(1+2*w),s,c);
      }
    }
    box(0,0,width,height,ink);
    box(12,12,width-24,height-24,bg);
    for(let x=48;x<width-48;x+=48) box(x,41,25,8,accent);
    type(32,ink,76,109,'B U I L D E R   Q U E S T     /     S T U D I O',1200);
    type(83,ink,76,195,title.value.trim()||'My first collection',1200);
    star(1376,127,15,honey);star(1450,179,8,accent);star(1496,99,5,ink);
    images.forEach((img,i)=>{
      const row=Math.floor(i/cols), columns=Math.min(cols,n-row*cols);
      const w=Math.floor((1480-columns*42)/columns);
      const x=76+i%cols*(w+42), y=246+row*(h+42);
      box(x+11,y+11,w,h,accent); box(x,y,w,h,ink); box(x+6,y+6,w-12,h-12,mat);
      const scale=Math.min((w-56)/img.naturalWidth,(h-64)/img.naturalHeight);
      const iw=Math.round(scale*img.naturalWidth), ih=Math.round(scale*img.naturalHeight);
      ctx.imageSmoothingEnabled=scale<1;ctx.imageSmoothingQuality='high';
      ctx.drawImage(img,x+Math.round((w-iw)/2),y+Math.round((h-ih)/2),iw,ih);
      box(x+Math.floor(w/2)-62,y-11,124,29,honey);
      box(x+Math.floor(w/2)-62,y+12,124,6,accent);
    });
    for(let x=48;x<width-48;x+=48) box(x,height-48,25,8,accent);
  }
  async function refresh(){
    const turn=++generation;
    save.disabled=true;
    canvas.hidden=!selection.length;
    status.textContent=selection.length+' / 6 selected';
    for(const [i,button] of picks.entries()){
      const rank=selection.indexOf(i);
      button.setAttribute('aria-pressed',rank>=0);
      button.querySelector('span').textContent=rank>=0?rank+1:'';
      button.disabled=rank<0 && selection.length>=6;
    }
    if(!selection.length) return;
    const images=selection.map(i=>picks[i].querySelector('img'));
    try{
      await Promise.all(images.map(img=>img.decode()));
      if(turn!==generation || !canvas.isConnected || !valid()) return;
      draw(images);
      save.disabled=false;
    }catch{
      if(turn!==generation) return;
      canvas.hidden=true;
      status.textContent='One print couldn’t load. Try another selection.';
    }
  }
  picks.forEach((btn,i)=>btn.onclick=()=>{
    selection=selection.includes(i)?selection.filter(n=>n!==i):[...selection,i];
    refresh();
  });
  title.oninput=paper.onchange=refresh;
  save.onclick=async()=>{
    const turn=generation;
    save.disabled=true;
    try{
      const blob=await new Promise(resolve=>canvas.toBlob(resolve));
      if(!canvas.isConnected || turn!==generation || !valid()) return;
      await saveStudioImage(blob,'builder-quest-exhibition.png',false);
      if(turn===generation) status.textContent='Poster ready · '+canvas.width+' × '+canvas.height;
    }catch{ if(turn===generation) status.textContent='Download stopped.'; }
    finally{ if(turn===generation) save.disabled=false; }
  };
  refresh();
  picks[0].focus();
}
