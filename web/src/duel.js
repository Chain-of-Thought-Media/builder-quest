// The quest window as a duel: the foe guarding a ladder quest, with the judge's checklist as its shields. A not-yet
// shows how many shields broke instead of reading as a failure; a pass knocks the foe over. Nothing here is stored or
// awarded: the header reads the page's own submissions through Rules.campaign, and every attempt is judged afresh.
const Duel = (()=>{
  const GAP = 180; // ms between one shield breaking and the next
  let gen = 0, timers = [];
  // Page globals, read late and defensively: this file is inlined before they are declared.
  const seqNow = ()=>{ try{ return QSEQ; }catch{ return 0; } };
  const still = ()=>{ try{ return motionOff(); }catch{ return !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches; } };
  const practiceMode = ()=>{ try{ return !!practice; }catch{ return false; } };
  const html = s => String(s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const foeFor = q => q && !q.side && !q.partner && !q.future ? Foes.of(q.id) : null;
  const shields = n => n===1 ? '1 shield' : `${n} shields`;
  const cue = (e, t)=>{ try{ soundCue(e, t); }catch{} }; // silent unless the player turned sound on

  /** Ada's last reading of this quest, one true/false/null per checklist line, or null when there isn't one. */
  function lastReading(q){
    try{
      const f = Rules.campaign(S.subs, Q, [q.track]).fronts[q.track].foes.find(f=>f.id===q.id);
      return f && f.state==='facing' && Array.isArray(f.checks) && f.checks.length===q.rubric.length ? f.checks : null;
    }catch{ return null; }
  }
  const pip = c => `<i class="duel-pip ${c===true?'down':c===null?'unsure':'up'}"></i>`;
  const tally = read => ({down:read.filter(c=>c===true).length, unsure:read.filter(c=>c===null).length});

  /** The foe above the checklist, or '' for a quest without one (side, featured and future quests). */
  function header(q, {done=false}={}){
    const foe = foeFor(q); if(!foe) return '';
    const n = (q.rubric||[]).length, practising = practiceMode();
    const last = done || practising ? null : lastReading(q);
    let pips = '', status;
    if(done){
      pips = q.rubric.map(()=>pip(true)).join('');
      status = `Beaten. All ${shields(n)} down.`;
    }else if(practising){
      status = 'Falls only when Ada checks your work.';
    }else if(last){
      const {down, unsure} = tally(last);
      pips = last.map(pip).join('');
      status = `Last try: ${down} of ${n} shields down${unsure?`, ${unsure} unsure`:''}.`;
    }else{
      pips = q.rubric.map(()=>pip(false)).join('');
      status = 'Each checklist line breaks a shield.';
    }
    return `<section class="duel${last?' duel-last':''}" id="duel" data-foe="${html(q.id)}" data-state="${done?'fallen':'facing'}" role="group" aria-label="Foe: ${html(foe.name)}" aria-describedby="duelLine duelStatus">
      <div class="duel-side"><div class="duel-foe foe-idle">${Foes.art(q.id, {size:72, state:done?'fallen':'facing'})}</div>${pips?`<span class="duel-pips" aria-hidden="true">${pips}</span>`:''}</div>
      <div class="duel-body">
        <p class="duel-name">${html(foe.name)}</p>
        <p class="duel-line" id="duelLine">${html(done ? foe.fallen : '“'+foe.taunt+'”')}</p>
        <p class="duel-status" id="duelStatus">${html(status)}</p>
      </div></section>`;
  }

  // The foe bursts into its own colours when it falls.
  function burst(box, id){
    const at = box.querySelector('.duel-foe'); if(!at) return;
    const colours = Foes.colours(id), wrap = document.createElement('span');
    wrap.className = 'duel-burst'; wrap.setAttribute('aria-hidden','true');
    for(let i=0;i<18;i++){
      const a = i/18*Math.PI*2, r = 34+((i*7)%5)*6, bit = document.createElement('i');
      bit.style.setProperty('--dx', Math.round(Math.cos(a)*r)+'px');
      bit.style.setProperty('--dy', Math.round(Math.sin(a)*r-10)+'px');
      bit.style.background = colours[i%colours.length]||'currentColor';
      wrap.append(bit);
    }
    at.append(wrap);
    return wrap;
  }

  function fall(box, q, foe){
    box.dataset.state = 'fallen';
    box.querySelector('.duel-foe .foe-art')?.remove();
    box.querySelector('.duel-foe').insertAdjacentHTML('afterbegin', Foes.art(q.id, {size:72, state:'fallen'}));
    box.querySelector('.duel-line').textContent = foe.fallen;
  }

  /** After Ada's verdict: met shields break one by one, the rest glint; a pass knocks the foe over. Runs just before
   * the verdict is written to #out, which already announces it, so the header only changes what is on screen. */
  function verdict(q, {checks, passed=false}={}){
    try{ play(q, checks, !!passed); }catch{} // the duel is decoration: it must never stop Ada's verdict appearing
  }
  function play(q, checks, passed){
    const foe = foeFor(q), box = document.getElementById('duel');
    if(!foe || !box || box.dataset.foe!==q.id) return;
    const n = (q.rubric||[]).length;
    let read = Array.isArray(checks) && checks.length===n ? q.rubric.map((_,i)=>checks[i]===true?true:checks[i]===false?false:null) : null;
    if(!read && !passed) return; // nothing readable: leave the header as it was
    if(passed) read = q.rubric.map(()=>true);
    // A resend or a second look plays again in the same dialog: cancel the last run before starting this one.
    const my = ++gen, seq = seqNow();
    timers.forEach(clearTimeout); timers = [];
    const dialog = box.closest('dialog');
    const alive = ()=>my===gen && seq===seqNow() && box.isConnected && (!dialog || dialog.open);
    const later = (ms, fn)=>timers.push(setTimeout(()=>{ if(alive()) fn(); }, ms));
    box.querySelector('.duel-burst')?.remove();
    box.classList.remove('duel-last','duel-stagger','duel-shake','duel-won');
    let row = box.querySelector('.duel-pips');
    if(!row){ row = document.createElement('span'); row.className = 'duel-pips'; row.setAttribute('aria-hidden','true'); box.querySelector('.duel-side').append(row); }
    row.innerHTML = q.rubric.map(()=>pip(false)).join('');
    const pips = [...row.children];
    const {down, unsure} = tally(read);
    const status = box.querySelector('.duel-status');
    const missed = read.findIndex(c=>c===false), unclear = read.findIndex(c=>c===null);
    status.textContent = passed ? `Beaten! All ${shields(n)} down.`
      : `${down} of ${n} shields down. `+(missed>=0 ? `Still standing: ${q.rubric[missed]}.` : unclear>=0 ? `Ada wasn’t sure about: ${q.rubric[unclear]}.` : 'Ada wasn’t sure.')
        +(missed>=0 && unsure ? ` Ada wasn’t sure about ${unsure===1?'one more':unsure+' more'}.` : '');
    const settle = ()=>{
      read.forEach((c,i)=>{ pips[i].className = 'duel-pip '+(c===true?'down':c===null?'unsure':still()?'up':'up glint'); });
      if(passed){ fall(box, q, foe); box.classList.add('duel-won'); }
      else box.classList.add('duel-stagger');
    };
    const order = read.map((c,i)=>c===true?i:-1).filter(i=>i>=0);
    if(still()){ settle(); if(order.length) cue('shield', q.track); return; }
    order.forEach((i,k)=>later(k*GAP, ()=>{ pips[i].className = 'duel-pip down crack'; cue('shield', q.track); }));
    const end = order.length*GAP + 80;
    if(passed){
      later(end, ()=>box.classList.add('duel-shake'));
      later(end+420, ()=>{ box.classList.remove('duel-shake'); burst(box, q.id); settle(); });
      later(end+1200, ()=>box.querySelector('.duel-burst')?.remove());
    }else later(end, settle);
  }

  return {header, verdict};
})();
