/* Villager Hello. Only the player's own textarea goes to drafts and Ada. */
const villageCast = [
  {name:'Fox', coat:'#f47b35', shade:'#b34933', scarf:'#45ccbd', pixels:[
    '..##........##..',
    '..#o#......#o#..',
    '..#so######os#..',
    '..#wooohhooww#..',
    '..#oooooooooo#..',
    '.#oooooooooooo#.',
    '.#oo##oooo##oo#.',
    '#woo##owwo##oow#',
    '#wwpoow##woopww#',
    '.#wwwwwsswwwww#.',
    '..##wwwwwwww##..',
    '....########....',
    '...#aaaaaaaa#...',
    '...##ssaaa###...',
    '..#oo#ww#aa#o#..',
    '..#ss#ww#ss#s#..']},
  {name:'Owl', coat:'#996abf', shade:'#64477f', scarf:'#fdae57', pixels:[
    '................',
    '.##..........##.',
    '.#o##......##o#.',
    '.#ooo######ooo#.',
    '..#oohoooohoo#..',
    '.#owwwwoowwwwo#.',
    '.#ww##wwww##ww#.',
    '.#ww##wwww##ww#.',
    '.#owwwwaawwwwo#.',
    '..#ppooaaoopp#..',
    '..#soowwwwoos#..',
    '...##########...',
    '..#aaaaaaaaaa#..',
    '.#os##waaw##so#.',
    '.#oos#wwww#soo#.',
    '..#ss#woow#ss#..']},
  {name:'Frog', coat:'#78c852', shade:'#39906c', scarf:'#fa6376', pixels:[
    '................',
    '................',
    '..####....####..',
    '.#hooo####hooo#.',
    '.#owwoohoowwwo#.',
    '.#w##woooow##w#.',
    '#oo##oooooo##oo#',
    '#oooooooooooooo#',
    '#oppowwwwwwoppo#',
    '#www#wwwwww#www#',
    '.#www######www#.',
    '..##wwwwwwww##..',
    '...##########...',
    '..#aaaaaaaaaa#..',
    '..##s#www#aa##..',
    '.#ooowwww#aaao#.']},
  {name:'Cat', coat:'#80a9cf', shade:'#5067a1', scarf:'#ffd150', pixels:[
    '................',
    '..##........##..',
    '..#o##....##o#..',
    '..#ppo####opp#..',
    '..#ooosososoo#..',
    '.#soooosooooos#.',
    '.#oo##oooo##oo#.',
    '.#so##owwo##os#.',
    '##oopwwppwwpoo##',
    '.#ooww#ww#wwoo#.',
    '##sowww##wwwos##',
    '..##wwwwwwww##..',
    '....########....',
    '...#aaaaaaaa#...',
    '..#so#www#aa##..',
    '..#oo#www#ssos#.']}
];
const villageHabits = [
  'Names every raindrop that lands on their nose.',
  'Apologizes to doors before opening them.',
  'Translates every sound into a weather forecast.',
  'Collects the last word of every conversation.',
  'Tries to sell visitors their own shadows.',
  'Asks a pocket-sized cabbage for advice.',
  'Counts down to something, then starts over.',
  'Gives precise directions to places that don’t exist.'
];
// Keep the cast between visits to the desk in this tab, without storing extra player data.
let villagerKey = 'Fox', habitIndex = 0;
function villagerPortrait(canvas, character){
  const ctx = canvas.getContext('2d');
  const palette = {'#':'#26213e', o:character.coat, s:character.shade, a:character.scarf,
    w:'#fff4d8', p:'#fa9899', h:'#ffeab3'};
  character.pixels.forEach((row,y)=>[...row].forEach((pixel,x)=>{
    if(pixel!=='.'){ ctx.fillStyle=palette[pixel]; ctx.fillRect(x,y,1,1); }
  }));
}

// Wrap at word boundaries first. Long words still fit, including unspaced scripts.
function comicLines(ctx, text, width){
  const rows = [];
  let line = '';
  for(const word of text.split(/(\s+)/u)){
    if(ctx.measureText(line+word).width<=width){ line+=word; continue; }
    if(line.trim()) rows.push(line.trimEnd());
    line = '';
    for(const ch of word.trim()){
      if(ctx.measureText(line+ch).width>width){ rows.push(line); line=''; }
      line+=ch;
    }
  }
  if(line.trim()) rows.push(line.trimEnd());
  return rows;
}
function drawVillagerComic(canvas, portrait, lines){
  const ctx = canvas.getContext('2d');
  const ink='#282341', paper='#fff7e3', font='600 34px Inter, sans-serif';
  ctx.font = font;
  const panels = lines.map(line=>{
    const rows = comicLines(ctx,line,624);
    return {rows,height:Math.max(164, rows.length*44+68)};
  });
  canvas.width = 900;
  canvas.height = 104 + panels.reduce((h,p)=>h+p.height+10,0);
  ctx.imageSmoothingEnabled=false;
  const rect = (x,y,w,h,c)=>{ ctx.fillStyle=c; ctx.fillRect(x,y,w,h); };
  rect(0,0,canvas.width,canvas.height,ink);
  ctx.font='700 48px "Pixelify Sans", monospace'; ctx.fillStyle=paper;
  ctx.fillText('Villager Hello',26,63);
  ctx.font='600 23px Inter, sans-serif'; ctx.fillStyle='#ffdc83';
  ctx.textAlign='right'; ctx.fillText('BUILDER QUEST',876,59); ctx.textAlign='left';
  const skies=['#ffb58d','#91ded6','#88bde6','#c49ade','#615793'];
  let y = 94;
  panels.forEach(({rows,height},i)=>{
    const flip=i%2===1, bottom=y+height;
    ctx.save();
    if(flip){ctx.translate(900,0); ctx.scale(-1,1);}
    rect(10,y,880,height,skies[i]);
    // A patch of meadow in five different lights.
    rect(10,bottom-36,880,36,'#539589');
    rect(10,bottom-27,880,27,'#286374');
    for(let j=0;j<12;j++) rect(24+j*74,bottom-36,8,10,'#95cf84');
    for(const [x,dy] of [[34,34],[158,56],[874,24]]){
      rect(x,y+dy-10,6,26,'#fff6bc'); rect(x-10,y+dy,26,6,'#fff6bc');
    }
    rect(32,bottom-22,132,12,ink);
    ctx.drawImage(portrait,34,bottom-144,128,128);
    // Stepped speech balloon, mirrored with the portrait. Text stays upright.
    const top=y+18, h=height-36, mid=y+Math.floor(height/2), tail=bottom-82;
    rect(208,top,644,h,ink); rect(196,top+12,668,h-24,ink);
    rect(174,tail,32,18,ink); rect(184,tail-10,22,12,ink);
    rect(214,top+6,632,h-12,paper); rect(202,top+16,656,h-32,paper);
    rect(182,tail+5,22,7,paper); rect(190,tail-4,16,12,paper);
    ctx.restore();
    ctx.fillStyle=ink; ctx.font=font; ctx.textBaseline='middle';
    rows.forEach((row,k)=>ctx.fillText(row,flip?58:218,mid+(k-(rows.length-1)/2)*44));
    y=bottom+10;
  });
}

function wireVillager(ev){
  const label = ev.closest('label'), form = ev.form;
  if(!ev.readOnly && label.firstChild.nodeType===Node.TEXT_NODE) label.firstChild.textContent = 'Write five lines. Start each on a new line.';
  ev.placeholder = 'What does your villager say when a stranger arrives?';
  // The wardrobe filters locked members and equipment, and returns no one
  // during a sample visit. Use member ids so a new unlock never recasts a role.
  const party = Wardrobe.party().map(({i,look})=>({name:Wardrobe.names[i], i, look}));
  const actors = [...villageCast,...party];
  let selected = actors.findIndex(v=>(v.i ?? v.name)===villagerKey);
  if(selected<0) selected=0;
  const desk = document.createElement('section');
  desk.className = 'villagers';
  desk.innerHTML = `<h3>Cast your villager</h3>
    <div class="cast" role="group" aria-label="Comic character" style="--cast-columns:${actors.length>5?Math.ceil(actors.length/2):actors.length}">${actors.map(v=>
      `<button type="button" data-export${v.look?' data-cast-member="'+v.i+'"':''}>${v.look?Wardrobe.figure(v.look):'<canvas width="16" height="16" aria-hidden="true"></canvas>'}${esc(v.name)}</button>`).join('')}</div>
    <div class="row"><strong>Odd habit idea</strong><button type="button" class="btn link" id="newHabit">Another idea ↻</button></div>
    <p class="habit" aria-live="polite"></p>`;
  if(ev.readOnly){
    desk.querySelector('.row').hidden = true;
    desk.querySelector('.habit').hidden = true;
  }
  label.before(desk);
  const studio = document.createElement('section');
  studio.className = 'comic';
  studio.innerHTML = `<div class="row"><strong id="comicCount" role="status"></strong>
    <button type="button" class="btn" id="saveComic" data-export>Save comic PNG</button></div>
    <p class="note" role="status"></p><canvas id="comicPreview" role="img"></canvas>`;
  form.querySelector('#draftBar').after(studio);
  const cast = [...desk.querySelectorAll('.cast button')], habit = desk.querySelector('.habit');
  const count = studio.querySelector('#comicCount'), canvas = studio.querySelector('canvas');
  const save = studio.querySelector('button'), note = studio.querySelector('p');
  const portraits = cast.map((button,i)=>{
    const actor = actors[i];
    button.onclick = ()=>{
      selected=i;
      villagerKey=actor.i ?? actor.name;
      preview();
    };
    if(!actor.look){
      const sprite = button.querySelector('canvas');
      villagerPortrait(sprite,actor);
      return sprite;
    }
    // Render the same saved outfit as the picker, padded to a square. Keep
    // export disabled until the selected sprite is ready for the canvas.
    const image = new Image();
    image.onload = image.onerror = ()=>{
      if(desk.isConnected && selected===i) preview();
    };
    const source = `<svg xmlns="http://www.w3.org/2000/svg" width="112" height="112" viewBox="-4 0 56 56">${Wardrobe.art(actor.look)}</svg>`;
    image.src = 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(source);
    return image;
  });
  habit.textContent = villageHabits[habitIndex];
  desk.querySelector('#newHabit').onclick = ()=>{
    habitIndex = (habitIndex+1)%villageHabits.length;
    habit.textContent = villageHabits[habitIndex];
  };
  function preview(){
    studio.querySelector('.pin-print')?.remove();
    const lines=ev.value.split('\n').map(line=>line.trim()).filter(Boolean);
    cast.forEach((button,i)=>button.setAttribute('aria-pressed', String(selected===i)));
    count.textContent = `${lines.length} of 5 lines`;
    const portrait = portraits[selected];
    const waiting = actors[selected].look && !portrait.naturalWidth;
    const warning = waiting ? (portrait.complete?'Couldn’t draw this character. Pick another villager.':'Drawing your character…') :
      lines.length>5 ? 'A comic fits five lines. Combine or remove a line.' :
      lines.some(line=>[...line].length>160) ? 'For the comic, keep each line to 160 characters or fewer.' : '';
    note.textContent = warning || (lines.length<5 ? 'Your words become a comic. Fill five panels to save it.' : '');
    save.disabled = lines.length!==5 || !!warning;
    canvas.hidden = !lines.length || !!warning;
    if(canvas.hidden){
      canvas.width = 0;
      canvas.removeAttribute('aria-label');
      return;
    }
    canvas.setAttribute('aria-label',actors[selected].name+' comic. '+lines.join(' '));
    drawVillagerComic(canvas, portrait, lines);
  }
  ev.addEventListener('input', preview);
  form.querySelector('#discardDraft')?.addEventListener('click', preview);
  preview();
  save.onclick = async ()=>{
    const filename = 'builder-quest-villager.png';
    const snapshot = ev.value, actor = selected;
    try{
      const data = await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if(!data) throw new Error();
      if(!save.isConnected || ev.value!==snapshot || selected!==actor || S.sample) return;
      await saveStudioImage(data, filename);
      note.textContent = 'Comic ready. Only you have this copy.';
    }catch(e){
      if(!['dismissed','cancelled'].includes(e?.code)) note.textContent='Couldn’t save the comic. Try again.';
    }
  };
}
