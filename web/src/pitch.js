// A scratchpad inside One-Line Pitch. Only the editable work field feeds the draft and Ada.
function wirePitch(ev){
  const fm = ev.closest('#fm');
  if(!ev.readOnly){
    const guide = document.createElement('details');
    guide.id = 'pitchStudio';
    guide.open = !ev.value;
    guide.innerHTML = `<summary>Build your pitch in three parts</summary>
      <p class="note">Think of one person and a frustration they had this week. Write short phrases, then insert the sentence to save it as a draft.</p>
      <label class="f">For<input type="text" id="pitchWho" autocomplete="off" maxlength="80" placeholder="night shift nurses"></label>
      <label class="f">who<input type="text" id="pitchProblem" autocomplete="off" maxlength="120" placeholder="miss the last bus home"></label>
      <label class="f">I’m building<input type="text" id="pitchWhat" autocomplete="off" maxlength="140" placeholder="a ride board for coworkers"></label>
      <output for="pitchWho pitchProblem pitchWhat"></output>
      <div class="row"><button type="button" class="btn" id="insertPitch">Insert pitch</button>
      <button type="button" class="btn link" hidden>Keep my work</button></div>
      <span role="status" class="note"></span>`;
    ev.closest('.f').before(guide);
    const fields = [...guide.querySelectorAll('input')];
    const output = guide.querySelector('output');
    const [insert, cancel] = guide.querySelectorAll('button');
    const warning = guide.querySelector('[role=status]');
    watchStudio(ev,'your pitch phrases',()=>fields.map(field=>field.value),()=>ev.value===output.textContent);
    let replacing = null;
    function update(){
      const [who, problem, what] = fields.map(field=>field.value.trim().replace(/[.!?,;]+$/, '').trim());
      output.textContent = `For ${who || '[people]'} who ${problem || '[face a problem]'}, I’m building ${what || '[a solution]'}.`;
      insert.disabled = !(who && problem && what) || output.textContent===ev.value;
      insert.textContent = 'Insert pitch';
      cancel.hidden = true;
      warning.textContent = '';
      replacing = null;
    }
    guide.addEventListener('input', update);
    guide.addEventListener('keydown', e=>{
      if(e.key!=='Enter' || e.isComposing || !fields.includes(e.target)) return;
      e.preventDefault(); // Don't submit an earlier draft when moving between phrases.
      (fields[fields.indexOf(e.target)+1] || insert).focus();
    });
    cancel.onclick = ()=>{ update(); insert.focus(); };
    insert.onclick = ()=>{
      if(ev.value && ev.value!==replacing){
        replacing = ev.value;
        warning.textContent = 'Replace your current work and its saved draft with this pitch?';
        insert.textContent = 'Yes, replace';
        cancel.hidden = false;
        return;
      }
      ev.value = output.textContent;
      ev.dispatchEvent(new Event('input', {bubbles:true}));
      guide.open = false;
      ev.focus();
    };
    ev.addEventListener('input', update);
    fm.querySelector('#discardDraft')?.addEventListener('click', ()=>{
      if(!ev.value){ fields.forEach(f=>f.value=''); update(); }
    });
    update();
  }
  const card = document.createElement('div');
  card.id = 'pitchCard';
  card.innerHTML = `<canvas aria-label="Founder card preview" role="img"></canvas>
    <div class="row"><button type="button" class="btn link" data-export>Save founder card as PNG</button>
    <span class="note" role="status"></span></div>`;
  fm.querySelector('#draftBar').after(card);
  const canvas = card.querySelector('canvas');
  const save = card.querySelector('button');
  const status = card.querySelector('[role=status]');
  function preview(){
    card.querySelector('.pin-print')?.remove();
    const text = ev.value.trim().replace(/\s+/g, ' ');
    card.hidden = !text;
    canvas.hidden = save.hidden = text.length>400;
    status.textContent = canvas.hidden ? 'A founder card fits up to 400 characters.' : '';
    if(!card.hidden && !canvas.hidden) drawFounderCard(canvas, text);
  }
  ev.addEventListener('input', preview);
  fm.querySelector('#discardDraft')?.addEventListener('click', preview);
  preview();
  document.fonts.ready.then(()=>{ if(card.isConnected) preview(); });
  save.onclick = async ()=>{
    const snapshot=ev.value;
    save.disabled = true;
    status.textContent = 'Preparing your card…';
    try{
      const blob = await new Promise(resolve=>canvas.toBlob(resolve, 'image/png'));
      if(!blob) throw new Error();
      if(!card.isConnected || snapshot!==ev.value) return;
      await saveStudioImage(blob, 'builder-quest-founder.png');
      status.textContent = 'Founder card ready.';
    }catch(err){
      status.textContent = ['dismissed','cancelled'].includes(err?.code) ? '' : 'Couldn’t save the card. Try again.';
    }finally{ save.disabled = false; }
  };
}

// The same canvas is both preview and export. Grow the page for longer pitches.
function drawFounderCard(canvas, text){
  const ctx = canvas.getContext('2d');
  const css = getComputedStyle(canvas);
  const token = name=>css.getPropertyValue('--'+name).trim();
  const font = '600 56px '+token('f-body');
  ctx.font = font;
  let line = '';
  const lines = [];
  for(const word of text.split(' ')){
    if(line && ctx.measureText(line+' '+word).width>1040){ lines.push(line); line=''; }
    if(line) line+=' ';
    for(const ch of word){
      if(ctx.measureText(line+ch).width>1040){ lines.push(line); line=''; }
      line+=ch;
    }
  }
  lines.push(line);
  const h = 330 + lines.length*72;
  canvas.width = 1200;
  canvas.height = h;
  const rect = (x,y,w,height,color)=>{ ctx.fillStyle = token(color); ctx.fillRect(x,y,w,height); };
  rect(0,0,1200,h,'t-founder');
  rect(10,10,1180,h-20,'bg');
  rect(64,130,1072,5,'t-founder');
  rect(64,144,1072,2,'t-founder');
  rect(64,h-105,1072,3,'t-founder');
  // A sailboat for the Harbor, drawn in the same palette as the surrounding quest.
  rect(110,40,5,50,'ink');
  for(let i=0;i<6;i++){
    rect(100-i*6,46+i*7,6+i*6,7,'t-founder');
    rect(119,58+i*5,5+i*5,5,'gold');
  }
  rect(64,94,96,7,'ink');
  rect(72,101,80,7,'ink');
  rect(80,108,64,5,'ink');
  ctx.fillStyle = token('t-founder');
  ctx.font = '700 69px '+token('f-display');
  ctx.fillText('The Harbor', 184, 99, 820);
  ctx.font = '700 30px '+token('f-body');
  ctx.fillText('FOUNDER',64,h-47);
  ctx.textAlign = 'right';
  ctx.fillText('BUILDER QUEST',1136,h-47);
  ctx.textAlign = 'center';
  ctx.fillStyle = token('ink');
  ctx.font = font;
  lines.forEach((value,i)=>ctx.fillText(value,600,241+72*i));
}
