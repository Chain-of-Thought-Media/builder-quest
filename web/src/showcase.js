// The invitation has a separate editor and rendering path from Ada's evidence.
// No account names, submissions, or private notes are read by the illustrator.
function wireShowcase(ev){
  const themes = [
    {name:'Velvet', sky:'#431e54', dark:'#231939', shadow:'#791f4b', drape:'#d62e55', light:'#ff7382', glow:'#ffca60'},
    {name:'Lagoon', sky:'#11556b', dark:'#102840', shadow:'#10506c', drape:'#158e94', light:'#6ce1c0', glow:'#ffe987'},
    {name:'Twilight', sky:'#373378', dark:'#191d42', shadow:'#452776', drape:'#7c4abf', light:'#d296ff', glow:'#7bf9ed'}
  ];
  const prompts = [
    ['First look','What did you notice first, and why?'],
    ['Clarity','Where did you wish you had a little more explanation?'],
    ['Next version','If you could change one thing, what would it be?']
  ];
  const clean = value=>value.trim().replace(/\s+/gu,' ');
  function draw(canvas, character, theme, title, question){
    const ctx=canvas.getContext('2d');
    const {sky,dark,shadow,drape,light,glow}=theme;
    const paper='#fff2d7', ink='#281b37', gold='#ffbc56';
    const display=size=>`700 ${size}px "Pixelify Sans",monospace`;
    const bodyFont='600 45px Inter,sans-serif';
    // Move a trailing word down when it evens out two lines. Leave split words intact.
    function balance(text,rows){
      if(rows.join(' ')!==text) return;
      for(let i=rows.length-1;i>0;i--){
        let split;
        while((split=rows[i-1].lastIndexOf(' '))>0){
          const next=rows[i-1].slice(split+1)+' '+rows[i];
          if(ctx.measureText(next).width>=ctx.measureText(rows[i-1]).width) break;
          rows[i]=next; rows[i-1]=rows[i-1].slice(0,split);
        }
      }
    }
    // Fit the title to its half of the stage. For long text the card grows vertically.
    let size=92, titleLines;
    do{
      size-=4; ctx.font=display(size);
      titleLines=comicLines(ctx,title,612);
    }while(titleLines.length>3 && size>52);
    balance(title,titleLines);
    ctx.font=bodyFont;
    const lines=comicLines(ctx,question,932);
    balance(question,lines);
    const top=Math.max(520,252+size*titleLines.length), h=top+160+lines.length*56;
    canvas.width=1800; canvas.height=h*1.5;
    ctx.scale(1.5,1.5);
    ctx.imageSmoothingEnabled=false;
    function rect(c,x,y,w,h){ctx.fillStyle=c;ctx.fillRect(x,y,w,h);}
    function path(c,d){ctx.fillStyle=c;ctx.fill(new Path2D(d));}
    function star(x,y,s,c){
      ctx.save(); ctx.translate(x,y); ctx.scale(s,s);
      path(c,'M-1-5H1V-2H2V-1H5V1H2V2H1V5H-1V2H-2V1H-5V-1H-2V-2H-1Z');
      ctx.restore();
    }
    function lettering(value,font,color,x,y,max){
      ctx.fillStyle=color; ctx.font=font; ctx.fillText(value,x,y,max);
    }
    rect(ink,0,0,1200,h);
    rect(drape,8,8,1184,h-16);
    rect(glow,20,20,1160,h-40);
    rect(dark,26,26,1148,h-52);
    const gradient=ctx.createLinearGradient(0,0,750,top);
    gradient.addColorStop(0,sky); gradient.addColorStop(1,dark);
    rect(gradient,38,38,1124,h-76);
    for(let x=62;x<1150;x+=28){
      rect(glow,x,36,10,6); rect(glow,x,h-42,10,6);
    }
    for(let y=76;y<h-70;y+=44){
      rect(light,36,y,6,12); rect(light,1158,y,6,12);
    }
    [[40,40],[1160,40],[40,h-40],[1160,h-40]].forEach(([x,y])=>star(x,y,4,glow));

    // Left half of the ticket, with a little cut-paper banner and a guest stub.
    ctx.textAlign='left';
    path(shadow,'M76 84H482L462 117L482 150H76Z');
    path(drape,'M76 76H476L456 109L476 142H76Z');
    rect(light,76,76,400,6);
    star(114,110,3,glow);
    lettering('YOU’RE INVITED',display(38),paper,148,121,280);
    const middle=(top+4)/2 + 18;
    titleLines.forEach((line,i)=>{
      const y=middle+size*(i-(titleLines.length-1)/2)+size*.34;
      lettering(line,display(size),shadow,82,y+6,612);
      lettering(line,display(size),paper,78,y,612);
    });
    for(let x=82;x<666;x+=20) rect('#ffffff44',x,top-102,10,4);
    lettering('Builder Quest', display(36),glow,80,top-48,308);
    for(let i=0,x=464;x<660;i++){
      const w=[4,8,2,6,10,2,4,2][i%8];
      rect('#fff3ccaa',x,top-80,w,34); x+=w+4;
    }
    // Spotlight, pleated velvet curtains, painted stage and footlights.
    ctx.save(); ctx.translate(728,(top-448)/2+6);
    rect(ink,0,24,396,416); rect(glow,6,28,384,408);
    rect(dark,12,34,372,396);
    const beam=ctx.createLinearGradient(0,95,0,384);
    beam.addColorStop(0,'#fff4c008'); beam.addColorStop(1,'#fff4c059');
    path(beam,'M154 74H242L378 390H18Z');
    [[102,158,2],[295,308,2],[80,272,2],[266,128,3],[286,200,1],[128,320,1],[98,214,1],[318,234,2]].forEach(([x,y,s])=>star(x,y,s,glow));
    rect('#b65a43',12,360,372,62); rect('#ffb565',12,364,372,28);
    for(let n=0;n<9;n++) rect('#8e453c',14+n*44,364,4,28);
    rect('#ffd382',12,364,372,5); rect('#66313a',12,392,372,6);
    for(const mirrored of [false,true]){
      ctx.save();
      if(mirrored){ctx.translate(396,0);ctx.scale(-1,1);}
      path(shadow,'M12 66H172L154 114L124 156L94 190L60 216L100 364H12Z');
      path(drape,'M12 66H150L132 118L98 162L50 210L82 364H12Z');
      path(light,'M24 76H56L46 146L29 198H22ZM84 76H114L84 148L44 196L72 136ZM24 224L42 224L54 358H22Z');
      rect(shadow,12,199,50,30); rect(gold,12,204,50,16); rect(paper,12,204,50,4);
      rect(glow,60,212,6,28);rect(gold,56,236,14,18);
      ctx.restore();
    }
    rect(shadow,0,26,396,66); rect(gold,0,22,396,6); rect(gold,0,86,396,6);
    rect(ink,42,10,312,86); rect(glow,48,16,300,74); rect(paper,48,16,300,6);
    ctx.textAlign='center';
    lettering('ADMIT ONE',display(43),ink,198,68,245);
    for(const x of [15,366]) for(const y of [38,62]) rect(paper,x,y,14,14);
    for(let x=26;x<380;x+=42){rect(gold,x,402,12,14);rect(paper,x,402,12,8);}
    ctx.fillStyle='#25163570'; ctx.beginPath();ctx.ellipse(198,372,82,12,0,0,Math.PI*2);ctx.fill();
    ctx.drawImage(character,78,104,240,280);
    ctx.restore();

    // A speech balloon points to the builder. Its text comes only from the invite.
    const balloon=h-top-68;
    rect(glow,68,top+10,1064,balloon);
    rect(paper,68,top,1064,balloon);
    path(paper,`M882 ${top}h62v-36Z`);
    ctx.textAlign='left';
    lettering('“',display(112),drape,90,top+126,72);
    lines.forEach((line,i)=>lettering(line,bodyFont,ink,168,top+89+i*56,932));
  }

  const fm=ev.closest('#fm');
  if(!fm || S.sample) return;
  const invite=document.createElement('details');
  invite.id='showcaseStudio';
  invite.open=ev.readOnly || !ev.value;
  invite.innerHTML=`<summary>Make a demo invite</summary>
    <div class="demo-editor">
      <p class="note">Give one friend a first look. You’ll send the invite yourself and show them what you made.</p>
      <label class="f" for="demoTitle">What will you show?
        <textarea id="demoTitle" rows="2" autocomplete="off" maxlength="72" placeholder="A game about messages in bottles"></textarea>
      </label>
      <div>
        <label class="f" for="demoQuestion">What would you like to ask?
          <textarea id="demoQuestion" autocomplete="off" rows="2" maxlength="120"></textarea>
        </label>
        <div class="demo-options" role="group" aria-label="Try a question">
          ${prompts.map(([label],i)=>`<button type="button" data-prompt="${i}">${label}</button>`).join('')}
        </div>
        <button type="button" class="btn link" id="demoUndo" hidden>Restore my question</button>
      </div>
      <canvas role="img" id="demoCard" width="1800" height="1104" aria-label="Demo invitation preview"></canvas>
      <div class="demo-options" role="group" aria-label="Stage colors">
        ${themes.map(({name,drape,sky},i)=>`<button type="button" data-curtain="${i}"><i aria-hidden="true" style="background:linear-gradient(135deg, ${sky} 50%, ${drape} 50%)"></i>${name}</button>`).join('')}
      </div>
      <div class="row">
        <button type="button" class="btn tc" id="demoSave" data-export disabled>Save invite PNG</button>
        <button type="button" class="btn" id="demoCopy" disabled>Copy invite text</button>
      </div>
      <p role="status" class="note" id="demoStatus"></p>
      <textarea hidden readonly id="demoManual" aria-label="Invitation text to copy"></textarea>
      <label class="demo-keep"><input type="checkbox" id="demoRemember" autocomplete="off">Remember this invite in this browser</label>
      <p class="note" id="demoStorage" role="status"></p>
    </div>`;
  // Keep the invite usable after a pass, and outside the judge's form.
  fm.before(invite);
  const find=selector=>invite.querySelector(selector);
  const title=find('#demoTitle'), question=find('#demoQuestion'), canvas=find('#demoCard');
  const remember=find('#demoRemember'), storage=find('#demoStorage'), manual=find('#demoManual');
  const copy=find('#demoCopy'), save=find('#demoSave'), status=find('#demoStatus');
  const buttons=invite.querySelectorAll('[data-prompt]'), curtains=invite.querySelectorAll('[data-curtain]');
  const undo=find('#demoUndo');
  let theme=0, ready=false, failed=false, exporting=false, custom='', revision=0;
  question.value=prompts[0][1];

  // Use a separate, opt-in entry under this player's local draft prefix.
  // The invite may be reused after a pass. It must never be reconstructed from their work.
  const owner=draftKey('x1');
  const key=owner && owner+':invite';
  let last=null;
  try{
    if(!key) throw new Error();
    last=localStorage.getItem(key);
    if(last){
      let saved;
      try{ saved=JSON.parse(last); }catch{ /* Allow overwriting a damaged invite. */ }
      if(typeof saved?.title==='string' && typeof saved.question==='string'){
        title.value=saved.title.slice(0,title.maxLength);
        question.value=saved.question.slice(0,question.maxLength);
        if(Number.isInteger(saved.theme) && themes[saved.theme]) theme=saved.theme;
        remember.checked=true;
        storage.textContent='Invite restored. Uncheck to forget it here.';
      }else{
        storage.textContent='Couldn’t read the saved invite. Check to save a new one.';
      }
    }
  }catch{
    remember.disabled=true;
    storage.textContent='Local saving is unavailable. Copy or download the invite before leaving.';
  }
  function keep(){
    if(!key || remember.disabled || owner!==draftKey('x1')) return;
    const next=remember.checked?JSON.stringify({title:title.value,question:question.value,theme}):null;
    try{
      if(localStorage.getItem(key)!==last){
        remember.disabled=true;
        storage.textContent='Another tab changed this invite. Copy your edits before reopening the quest.';
        return;
      }
      if(next) localStorage.setItem(key,next); else localStorage.removeItem(key);
      last=next;
      storage.textContent=next?'Saved here. Uncheck to forget this invite.':'Local invite removed.';
    }catch{
      remember.checked=!!last;
      storage.textContent='Couldn’t update storage. Copy your invite before leaving.';
    }
  }
  remember.onchange=keep;
  const inviteState=()=>({title:title.value,question:question.value,theme});
  watchStudio(ev,'your invitation',inviteState,()=>remember.checked && last===JSON.stringify(inviteState()));
  const character=new Image();
  const valid=()=>!!clean(title.value) && !!clean(question.value);
  function render(){
    const subject=clean(title.value), ask=clean(question.value);
    copy.disabled=!valid();
    save.disabled=!valid() || !ready || exporting;
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(ask===prompts[i][1])));
    curtains.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===theme)));
    if(ready) draw(canvas,character,themes[theme],subject || 'Your project',ask || 'Your question');
    canvas.setAttribute('aria-label',`${themes[theme].name} invitation with your builder. ${subject || 'Your project'}. ${ask || 'Your question'}`);
    if(!manual.hidden) return;
    status.textContent=!subject?'Name your project to save or copy this invite.':!ask?'Add a question for your friend.':
      failed?'The picture didn’t load. You can still copy the invite.':
      !ready?'Drawing your builder…':'Only your project title, question and builder appear on the card.';
  }
  function change(){
    revision++;
    manual.hidden=true; manual.value='';
    // The gallery offer refers to a specific downloaded image, not this new preview.
    invite.querySelector('.pin-print')?.remove();
    if(remember.checked) keep();
    render();
  }
  title.oninput=change;
  question.oninput=()=>{ custom=''; undo.hidden=true; change(); };
  buttons.forEach((button,i)=>button.onclick=()=>{
    const ask=clean(question.value);
    if(ask && !prompts.some(([,text])=>text===ask)) custom=question.value;
    undo.hidden=!custom;
    question.value=prompts[i][1]; change();
  });
  undo.onclick=()=>{
    question.value=custom;
    question.focus(); question.select();
    question.oninput();
  };
  curtains.forEach((button,i)=>button.onclick=()=>{ theme=i; change(); });
  title.onkeydown=e=>{
    if(e.key!=='Enter' || e.isComposing) return;
    e.preventDefault(); question.focus(); question.select();
  };
  copy.onclick=async ()=>{
    const id=++revision;
    const text=`You’re invited to a first look at “${clean(title.value)}”.\n\n${clean(question.value)}`;
    try{
      await navigator.clipboard.writeText(text);
      if(id!==revision) return;
      manual.hidden=true; manual.value='';
      status.textContent='Invitation copied. Send it with your project when you’re ready.';
    }catch{
      if(id!==revision || !invite.isConnected || !dlg.open) return;
      status.textContent='Copy the selected invitation text.';
      manual.hidden=false; manual.value=text; manual.focus(); manual.select();
    }
  };
  save.onclick=async ()=>{
    const id=++revision;
    manual.hidden=true; manual.value='';
    exporting=true; save.disabled=true;
    status.textContent='Preparing your invite…';
    try{
      const data=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if(!invite.isConnected || !dlg.open || S.sample || owner!==draftKey('x1')) return;
      await saveStudioImage(data,'builder-quest-demo.png');
      if(id===revision) status.textContent='Invite ready. Show your work and listen for one specific reaction.';
    }catch(error){
      if(id===revision) status.textContent=['dismissed','cancelled'].includes(error?.code)?'Download cancelled.':'Couldn’t save the invite. Try again.';
    }finally{ exporting=false; save.disabled=!valid(); }
  };
  render();
  // The only SVG input is the local wardrobe illustration. Both preview and download use the same canvas.
  const look=Wardrobe.guide(0).look;
  character.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="560" viewBox="0 0 48 56">${Wardrobe.art(look)}</svg>`);
  Promise.all([character.decode(),document.fonts.load('700 72px "Pixelify Sans"').catch(()=>{}),
    document.fonts.load('600 45px Inter').catch(()=>{})]).then(()=>{
      if(!invite.isConnected) return;
      ready=true; render();
    }).catch(()=>{ failed=true; ready=false; canvas.hidden=true; render(); });

  if(ev.readOnly) return;
  const notes=document.createElement('details');
  notes.id='demoNotes';
  notes.innerHTML=`<summary>After the demo · Record a reply</summary>
    <div class="demo-editor">
      <p class="note">Show the project first. Add one real reaction below. These notes stay out of the invitation.</p>
      <label class="f" for="demoShown">What did you show?<input id="demoShown" type="text" maxlength="250" autocomplete="off"></label>
      <button class="btn link" id="demoUseTitle" type="button">Use invite title</button>
      <label class="f" for="demoWho">Who saw it? No names needed.<input id="demoWho" type="text" maxlength="100" autocomplete="off" placeholder="A friend, teammate or neighbor"></label>
      <label class="f" for="demoReply">What did they actually say?<textarea id="demoReply" rows="3" maxlength="1400" autocomplete="off" placeholder="A detail they noticed, a question they asked, or a change they suggested"></textarea></label>
      <div class="row">
        <button class="btn" type="button" id="demoInsert">Insert into my draft</button>
        <button class="btn link" type="button" id="demoCancel" hidden>Keep my work</button>
      </div>
      <p role="status" class="note"></p>
    </div>`;
  ev.closest('.f').before(notes);
  const [shown,who,reply]=notes.querySelectorAll('input,textarea');
  const insert=notes.querySelector('#demoInsert'), use=notes.querySelector('#demoUseTitle');
  const cancel=notes.querySelector('#demoCancel'), warning=notes.querySelector('[role=status]');
  const work=()=>`What I showed: ${clean(shown.value)}\nWho saw it: ${clean(who.value)}\nTheir feedback: ${reply.value.trim()}`;
  let replacing=null;
  function hint(){
    use.hidden=!clean(title.value) || !!shown.value;
  }
  function reset(){
    replacing=null; cancel.hidden=true;
    insert.textContent='Insert into my draft';
    const code=Handoff.decode(work());
    insert.disabled=ev.disabled || !!code || ![shown,who,reply].every(el=>el.value.trim()) || work()===ev.value;
    warning.textContent=code?'Remove the handoff code from these notes. Paste it directly into your work instead.':
      work()===ev.value?'Your work already contains these notes.':'Insert these notes into your draft before leaving.';
    hint();
  }
  // Only restore the private helper from its own structured draft. Leave arbitrary evidence untouched.
  const match=/^What I showed: (.+)\nWho saw it: (.+)\nTheir feedback: ([\s\S]+)$/.exec(ev.value);
  if(match){
    shown.value=match[1]; who.value=match[2]; reply.value=match[3];
  }
  watchStudio(ev,'your demo feedback',work,()=>work()===ev.value);
  title.addEventListener('input',hint);
  use.onclick=()=>{ shown.value=clean(title.value); reset(); who.focus(); };
  notes.oninput=reset;
  notes.onkeydown=e=>{
    if(e.key!=='Enter' || e.isComposing || ![shown,who].includes(e.target)) return;
    e.preventDefault();
    (e.target===shown?who:reply).focus();
  };
  cancel.onclick=()=>{ reset(); insert.focus(); };
  insert.onclick=()=>{
    if(ev.disabled || ev.readOnly) return;
    if(ev.value && ev.value!==replacing){
      replacing=ev.value;
      warning.textContent='Replace your current work and saved draft with these notes?';
      insert.textContent='Yes, replace'; cancel.hidden=false; return;
    }
    ev.value=work();
    ev.dispatchEvent(new Event('input',{bubbles:true}));
    notes.open=false;
    ev.focus();
  };
  ev.addEventListener('input',reset);
  fm.querySelector('#discardDraft')?.addEventListener('click',()=>{
    if(!ev.value){
      shown.value=who.value=reply.value='';
      reset();
    }
  });
  reset();
}
