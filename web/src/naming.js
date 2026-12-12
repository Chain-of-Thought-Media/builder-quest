// A shortlist tournament chooses a favorite. Availability is always checked
// by the player. Only the winning name is painted on the exported shopfront.
async function projectSign(name,place){
  const view=await postcardLayer(stageArt(place),1536,768);
  const hero=Wardrobe.party()[0];
  const [player,cat]=await Promise.all([
    hero?postcardLayer(Wardrobe.figure(hero.look),192,224):null,
    postcardLayer(misoArt(HomeRoom.coat()),124,124),
    document.fonts.load('700 96px "Pixelify Sans"').catch(()=>{})
  ]);
  const canvas=document.createElement('canvas');
  canvas.width=1536;canvas.height=768;
  const c=canvas.getContext('2d');
  c.imageSmoothingEnabled=false;
  c.drawImage(view,0,0);
  const box=(color,x,y,w,h)=>{c.fillStyle=color;c.fillRect(x,y,w,h)};
  const ink='#291731',gold='#f9bf4b',light='#fff1b3';
  const wood=place==='library'?'#61264c':place==='harbor'?'#174769':'#155149';
  for(const x of [356,1156]){
    box(ink,x,0,24,172);box(gold,x+6,0,8,172);
    for(let y=0;y<108;y+=42){
      box(ink,x-7,y,38,16);box(light,x,y+4,24,6);
    }
  }
  for(const [n,color] of [[0,ink],[12,'#b6592a'],[24,gold],[32,ink],[40,wood]]){
    box(color,160+n,136+n,1216-2*n,176-2*n);
    box(color,184+n,112+n,1168-2*n,224-2*n);
  }
  for(const x of [221,1291])for(const y of [168,256]){
    box(ink,x-4,y-4,32,32);box(gold,x,y,24,24);box(light,x,y,12,12);
  }
  c.textAlign='center';c.textBaseline='middle';
  let size=108;
  do{c.font='700 '+size+'px "Pixelify Sans", sans-serif';size-=2}while(size>40&&c.measureText(name).width>994);
  c.direction=/^[^A-Za-z]*[\u0590-\u08ff]/u.test(name)?'rtl':'ltr';
  c.fillStyle=ink;c.fillText(name,768,230,998);
  c.fillStyle=light;c.fillText(name,768,224,998);
  for(const [sprite,x,w,h] of [[player,400,192,224],[cat,976,124,124]]){
    if(!sprite)continue;
    c.fillStyle='#22132b77';c.beginPath();c.ellipse(x+w/2,680,w*.46,14,0,0,Math.PI*2);c.fill();
    c.drawImage(sprite,x,684-h,w,h);
  }
  return canvas;
}
function wireNaming(ev){
  const panel=document.createElement('section');
  panel.id='naming';
  panel.setAttribute('aria-label','Name tournament');
  panel.innerHTML=`<h3>Name tournament</h3>
    <div id="namingEntry"><label class="f">Your shortlist<textarea id="namingList" rows="5" placeholder="Paste 10 to 16 names, one per line"></textarea></label>
      <p class="note">Use names up to 36 characters. We’ll shuffle the list, then you’ll pick between pairs until one remains.</p>
      <button type="button" class="btn tc" id="namingStart">Start tournament</button></div>
    <div id="namingGame" hidden>
      <progress aria-label="Decisions made" value="0"></progress>
      <p id="namingScore" class="eyebrow" role="status"></p>
      <div id="namingPair"><button type="button"></button><button type="button"></button></div>
      <div id="namingWin" hidden>
        <h3 tabindex="-1"></h3>
        <button id="namingZoom" type="button" aria-label="Enlarge project sign" hidden><canvas></canvas></button>
        <div class="row"><select aria-label="Setting" id="namingPlace"><option value="market">Night market</option>
          <option value="harbor">Sky harbor</option><option value="library">Library</option><option value="forest">Forest</option></select>
          <button class="btn" type="button" id="namingPng">Save sign PNG</button></div>
        <p class="note">The image includes your winner, character and Miso. Your shortlist and notes stay off the sign.</p>
      </div>
      <div class="row"><button class="btn" type="button" id="namingUndo">Undo pick</button>
        <button class="btn" type="button" id="namingEdit">Edit list</button></div>
    </div>
    <p id="namingNote" class="note" role="status"></p>
    ${ev.readOnly?'':`<button class="btn" type="button" id="namingInsert">Add shortlist to work</button>
    <p class="note">Keep the list in your work box before leaving. Explain your choice and check a domain or social handle yourself. Include what you found.</p>`}
    `;
  ev.closest('label').before(panel);
  const get=id=>panel.querySelector('#naming'+id);
  const entry=get('Entry'),game=get('Game'),list=get('List'),note=get('Note'),pair=get('Pair');
  const win=get('Win'),zoom=get('Zoom'),save=get('Png'),place=get('Place'),insert=get('Insert');
  let history=[],remaining=[],revision=0,proof,replace=null;
  const names=()=>list.value.split('\n').map(s=>s.trim()).filter(Boolean);
  const favorite=()=>remaining.length===1?remaining[0]:'';
  const snapshot=()=>[list.value,favorite()];
  const quote=()=>['Shortlist',...names(),...(favorite()?['My pick: '+favorite()]:[])].join('\n');
  const linked=()=>!names().length||ev.value===quote()||ev.value.startsWith(quote()+'\n');
  function update(){
    replace=null;
    const n=names();
    const error=n.length>16?'Use up to 16 names.':
      n.some(s=>[...s].length>36)?'Keep names to 36 characters each.':
      n.length!==new Set(n.map(s=>s.normalize().toLowerCase())).size?'Remove repeated names before playing.':'';
    note.textContent=error||(n.length<10?(10-n.length)+' more to start.':'');
    get('Start').disabled=!!error||n.length<10;
    if(insert){
      insert.textContent=favorite()?'Add list and winner to work':'Add shortlist to work';
      insert.disabled=!n.length||!!error||linked();
    }
    panel.querySelector('.pin-print')?.remove();
  }
  list.oninput=update;
  async function draw(){
    const token=++revision;
    panel.querySelector('.pin-print')?.remove();
    zoom.hidden=true;
    save.disabled=true;
    try{
      const canvas=await projectSign(favorite(),place.value);
      if(token!==revision||!panel.isConnected)return;
      proof=canvas;
      zoom.querySelector('canvas').replaceWith(canvas);
      zoom.hidden=save.disabled=false;
    }catch{if(token===revision)note.textContent='Couldn’t paint the sign. Try another setting.'}
  }
  function round(){
    ++revision;
    update();
    const n=names().length;
    entry.hidden=true;
    game.hidden=false;
    get('Undo').disabled=!history.length;
    const gauge=game.querySelector('progress');
    gauge.max=n-1;gauge.value=history.length;
    pair.hidden=!!favorite();
    win.hidden=!pair.hidden;
    if(favorite()){
      get('Score').textContent='Your winner';
      const title=win.querySelector('h3');
      title.textContent=favorite();
      title.focus();
      draw();
      return;
    }
    get('Score').textContent=remaining.length===2?'Final choice':'Pick '+(history.length+1)+' of '+(n-1)+' · which name fits better?';
    [...pair.children].forEach((button,i)=>{
      button.textContent=remaining[i];
      if(!motionOff())button.animate([{transform:'translateY(4px)',opacity:.55},{transform:'none',opacity:1}],{duration:150});
    });
    pair.firstElementChild.focus();
  }
  get('Start').onclick=()=>{
    remaining=names();
    for(let i=remaining.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [remaining[i],remaining[j]]=[remaining[j],remaining[i]];
    }
    round();
  };
  [...pair.children].forEach((button,i)=>button.onclick=()=>{
    if(remaining.length<2)return;
    history.push(remaining);
    remaining=[...remaining.slice(2),remaining[i]];
    round();
  });
  get('Undo').onclick=()=>{remaining=history.pop();round()};
  get('Edit').onclick=()=>{
    ++revision;
    history=[];remaining=[];
    game.hidden=true;entry.hidden=false;update();list.focus();
  };
  place.onchange=draw;
  zoom.onclick=()=>magnifyPrint(proof,'Project sign');
  save.onclick=async()=>{
    const token=revision;
    save.disabled=true;
    try{
      const data=await new Promise(resolve=>proof.toBlob(resolve,'image/png'));
      if(token!==revision||!panel.isConnected)return;
      await saveStudioImage(data,'builder-quest-naming.png');
      if(token===revision)note.textContent='Sign ready. Remember to check availability.';
    }catch{if(token===revision)note.textContent='Couldn’t save this sign. Try again.'}
    finally{if(token===revision)save.disabled=false}
  };
  if(insert){
    insert.onclick=()=>{
      if(ev.value.trim()&&replace!==ev.value){
        replace=ev.value;insert.textContent='Yes, replace work';
        note.textContent='Replace the current work box, including any notes?';
        return;
      }
      ev.value=quote();ev.dispatchEvent(new Event('input',{bubbles:true}));ev.focus();
    };
    ev.addEventListener('input',update);
  }
  watchStudio(ev,'your shortlist',snapshot,linked);
  update();
}
