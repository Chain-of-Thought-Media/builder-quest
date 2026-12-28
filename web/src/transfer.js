// A practice draft can travel as a regular quest handoff. Keep its contents
// out of URLs, network requests and storage outside the existing draft.
function wireTransfer(q, ev, lnk){
  const fm = ev.form;
  const plain = fm.querySelector('#copyPractice');
  const note = fm.querySelector('.practice-note');
  const game = note.querySelector('a');
  const box = document.createElement('section');
  box.className = 'transfer';
  box.setAttribute('aria-label','Take your work to Ada');
  box.innerHTML = `<p class="note" id="transferHelp">Copy for Ada makes a code for the signed-in game. Anyone with it can read your work. Nothing is sent automatically.</p>
  <p class="note" id="transferStatus" role="status"></p>
  <textarea id="transferCode" readonly hidden spellcheck="false"></textarea>
  <ol class="transfer-steps" hidden>
    <li>Open <span></span> and sign in.</li>
    <li>Choose <b>Paste a code</b> on the map, or <b>Paste from your agent</b> below the quests on older versions. Paste the code and open your quest.</li>
    <li>Review your work before you send it to Ada.</li>
  </ol>`;
  plain.before(box);
  // The buttons sit at the bottom of the form, a direct child of it, so they stay in reach while the player works
  // (the same sticky row as "Send to the judge").
  const actions = document.createElement('div');
  actions.className = 'transfer-actions submit-row';
  actions.innerHTML = '<button type="button" class="btn tc" id="copyForAda" aria-describedby="transferHelp">Copy for Ada</button>';
  box.after(actions);
  plain.textContent = 'Copy plain text';
  actions.append(plain);
  box.querySelector('li span').append(game);
  note.textContent = 'Practice mode. Anyone using this browser profile can read your draft.';
  const copy = actions.querySelector('#copyForAda');
  const status = box.querySelector('#transferStatus');
  const manual = box.querySelector('#transferCode');
  const steps = box.querySelector('ol');
  let version = 0;
  function reset(){
    version++;
    steps.hidden = manual.hidden = true;
    manual.value = status.textContent = '';
    status.classList.remove('ready');
  }
  function encode(work, link){
    if(Handoff.decode(work)) throw new Error('Paste that code directly on the signed-in map.');
    if(link){
      try{ new URL(link); }
      catch{ throw new Error('Use a complete https:// link, or leave the link blank.'); }
    }
    const code = Handoff.encode({questId:q.id, work, link, agent:'practice mode'});
    // The shared encoder shortens long descriptions. Never silently lose
    // part of a draft or link when copying from the editor.
    const decoded = Handoff.decode(code);
    if(decoded?.work!==work || decoded.link!==link){
      throw new Error('Shorten your work to 4,000 characters for a code, or copy the full draft as plain text.');
    }
    return code;
  }
  async function transfer(asCode){
    reset();
    const turn = version;
    const work = ev.value.trim(), link = lnk?.value.trim() || '';
    let text;
    try{
      text = asCode ? encode(work, link) : [work,link].filter(Boolean).join('\n');
      if(!text) throw new Error('Add your work before copying.');
    }catch(error){
      status.textContent = error.message;
      status.scrollIntoView({block:'nearest'});
      return;
    }
    let copied = false;
    try{ await navigator.clipboard.writeText(text); copied = true; }
    catch{ /* Some mobile browsers and embedded pages block clipboard access. */ }
    if(turn!==version || !copy.isConnected || !dlg.open) return;
    steps.hidden = !asCode;
    status.classList.add('ready');
    offerAnother();
    if(copied){
      status.textContent = asCode ? 'Code copied. Take it to Ada in three steps.' : 'Plain text copied.';
      (asCode ? steps : status).scrollIntoView({block:'nearest'});
    }else{
      status.textContent = asCode ? 'Copy the selected code, then follow these steps.' : 'Copy the selected text.';
      manual.setAttribute('aria-label', asCode ? 'Handoff code to copy' : 'Plain text to copy');
      manual.value = text;
      manual.hidden = false;
      manual.focus();
      manual.select();
      manual.scrollTop = 0;
    }
  }
  // Once a draft is copied, offer another quick quest: one a beginner finishes in minutes (no page to publish), that
  // isn't this one and hasn't been drafted yet. Practice still earns nothing.
  function offerAnother(){
    if(box.querySelector('.another')) return;
    const skip = {[q.id]:true}; for(const d of questDrafts()) skip[d.id] = true;
    const quick = Q.filter(x=>!x.link && !x.partner && (x.side || x.tier===1));
    const next = Rules.nextQuest(skip, quick, TRACKS.map(t=>t.id));
    if(!next) return;
    const offer = document.createElement('p');
    offer.className = 'note another';
    offer.innerHTML = `Want another quick one? <button type="button" class="btn link">Try ${esc(next.title)} →</button>`;
    offer.querySelector('button').onclick = ()=>{ if(leaveStudio()) openQuest(next.id); };
    box.append(offer);
  }
  fm.addEventListener('input', reset);
  fm.querySelector('#discardDraft').addEventListener('click', reset);
  fm.querySelector('#restoreDraft').addEventListener('click', reset);
  plain.onclick = ()=>transfer(false);
  copy.onclick = ()=>transfer(true);
}
