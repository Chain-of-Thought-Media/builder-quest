/* Private work library. The list only shows quest metadata. Open a quest to see the work. */
const renderLibrary = (()=>{
  let owner, search = '', filter = '', expanded = false;
  const date = at => at && Number.isFinite(new Date(at).getTime())
    ? new Date(at).toLocaleDateString(undefined, {day:'numeric', month:'short', year:'numeric'}) : 'Undated';
  const status = s => s.draft ? 'Draft' : s.tier==='claimed' ? 'Logged' : s.verdict==='pass' ? 'Passed' : 'Not yet';
  const text = value => typeof value==='string' ? value : '';
  function history(){
    const {done} = derive(S.subs);
    const byQuest = new Map();
    for(const s of S.subs){
      if(!byQuest.has(s.questId)) byQuest.set(s.questId, []);
      byQuest.get(s.questId).push(s);
    }
    const entries = [];
    for(const q of Q){
      const attempts = (byQuest.get(q.id)||[]).sort((a,b)=>num(b.at)-num(a.at));
      const draft = readDraft(draftKey(q.id));
      if(!attempts.length && !draft) continue;
      const versions = [...attempts];
      if(draft) versions.unshift({draft:true, at:draft.updated, evidence:draft.work, link:draft.link});
      entries.push({q, versions, draft, done:done[q.id], at:Math.max(num(draft?.updated),num(attempts[0]?.at))});
    }
    return entries.sort((a,b)=>b.at-a.at);
  }
  function linkHTML(link){
    if(!link) return '';
    try{
      const url = new URL(link);
      if(url.protocol==='https:' && !url.username && !url.password){
        return `<a href="${esc(url.href)}" rel="noopener noreferrer" target="_blank">${esc(link)} <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12"><path d="M2 10 10 2M2 2H10V10" stroke="currentColor" stroke-width="2" fill="none"/></svg></a>`;
      }
    }catch{}
    return `<span>${esc(link)}</span>`;
  }
  function review({q, versions, done, draft}){
    const scope = draftKey(q.id);
    if(!scope) return;
    const t = trackOf(q.track);
    body.style.setProperty('--tc', `var(${t.c})`);
    body.innerHTML = `<div class="dlg work-review">
      <div class="dlg-h">${badge(q.track,done?.tier||'judged',48,done?'got':'none')}
        <div><p class="eyebrow">Work library · ${esc(t.name)}</p><h2 id="dlgTitle">${esc(q.title)}</h2></div>
        <button class="x" id="dlgX" aria-label="Close">✕</button></div>
      <label class="f" for="workVersion">Saved versions
        <select id="workVersion">${versions.map((s,i)=>`<option value="${i}">${s.draft?'Draft in this browser':`${versions.length-i}. ${s.appeal?'Second look':'Submission'} · ${status(s)}`}</option>`).join('')}</select>
      </label>
      <div id="workDetail"></div>
    </div>`;
    const select = body.querySelector('#workVersion'), detail = body.querySelector('#workDetail');
    body.querySelector('#dlgX').onclick = ()=>dlg.close();
    function show(){
      if(scope!==draftKey(q.id)){ dlg.close(); return; }
      const s = versions[select.selectedIndex], work = text(s.evidence), link = text(s.link);
      const copy = [work,link].filter(Boolean).join('\n\n');
      const canRevise = !done && !draft && copy && !Handoff.decode(work);
      const action = done ? 'Open quest' : draft ? 'Resume draft' : canRevise ? 'Start a revision' : 'Open quest';
      detail.innerHTML = `<div class="work-page">
          <p class="eyebrow">${s.draft?'Your draft':'Your work'} · ${esc(date(num(s.at)))}${s.via==='connector'?' · via connector':''}</p>
          ${work?`<p class="work-prose" dir="auto">${esc(work)}</p>`:''}${linkHTML(link)}
          ${!copy?'<p class="note">No work was saved with this entry.</p>':''}
          ${!s.draft && work.length===4000?'<p class="note">Submissions save up to 4,000 characters. This copy may be incomplete.</p>':''}
        </div>
        ${s.feedback || s.quote ? `<div class="work-notes"><p class="eyebrow">Ada’s notes · ${status(s)}</p>
          <p class="work-prose">${esc(s.feedback)}</p>${s.quote?`<p class="note">“${esc(s.quote)}”</p>`:''}</div>`:''}
        ${draft && !s.draft && !done?'<p class="note">You have a separate draft in this browser. Resume it or copy this version to keep both.</p>':''}
        <div class="row">
          ${!q.future && (done || isOpen(q,derive(S.subs).done))?`<button class="btn tc" id="workOpen">${action}</button>`:''}
          ${copy?'<button class="btn" id="workCopy">Copy work</button>':''}
        </div>
        <p class="note" role="status"></p>`;
      const message = detail.querySelector('[role=status]');
      const copyButton = detail.querySelector('#workCopy');
      if(copyButton) copyButton.onclick = async ()=>{
        if(scope!==draftKey(q.id)) return;
        try{
          await navigator.clipboard.writeText(copy);
          message.textContent = link ? 'Work and link copied.' : 'Work copied.';
        }catch{
          if(!dlg.open || !message.isConnected) return;
          let box = detail.querySelector('textarea');
          if(!box){
            box = document.createElement('textarea');
            box.readOnly = true; box.value = copy; box.setAttribute('aria-label','Work to copy');
            message.after(box);
          }
          message.textContent = 'Copy the selected text.';
          box.focus(); box.select();
        }
      };
      const open = detail.querySelector('#workOpen');
      if(open) open.onclick = ()=>{
        if(scope!==draftKey(q.id)){ dlg.close(); return; }
        // A second tab might have saved since this history opened. Always prefer that draft.
        const current = readDraft(scope);
        if(current?.updated!==draft?.updated){
          message.textContent = 'Your draft changed. Close this window and reopen the library entry to see it.';
          return;
        }
        openQuest(q.id);
        const ev = body.querySelector('#ev'), url = body.querySelector('#lnk');
        if(!ev || ev.readOnly || ev.disabled || derive(S.subs).done[q.id]) return;
        if(canRevise && !current && !ev.value && !url?.value){
          if(url) url.value = link;
          ev.value = work + (link && !url ? `\n\nLink: ${link}` : '');
          ev.dispatchEvent(new Event('input',{bubbles:true}));
        }
        ev.focus();
      };
    }
    select.onchange = show;
    show(); dlg.showModal(); dlg.scrollTop = 0;
    dlg.addEventListener('close', ()=>{
      if(!dlg.open && detail.isConnected) body.replaceChildren();
    }, {once:true});
  }
  return function renderLibrary(host){
    const scope = draftKey('library');
    if(!scope || (S.uid && !S.live)){ host.hidden = true; return; }
    if(owner!==scope){ owner = scope; search = filter = ''; expanded = false; }
    const entries = history();
    host.innerHTML = `<section class="card work-library" aria-labelledby="workHeading">
      <div class="row"><h2 id="workHeading">Work library</h2><span id="workCount" class="eyebrow" role="status"></span></div>
      <p class="note">${S.uid?'Your submissions and Ada’s notes are private. Drafts stay in this browser.':'Drafts stay in this browser. Anyone using this browser profile can read them.'}</p>
      ${entries.length?`<div class="work-tools">
        <input id="workSearch" type="search" data-state autocomplete="off" aria-label="Search by quest or track" placeholder="Search by quest or track">
        ${practice?'':`<select id="workFilter" aria-label="Filter work"><option value="">All work</option><option value="draft">Drafts</option><option value="revise">To revise</option><option value="passed">Passed</option></select>`}
      </div><div id="workList"></div><button class="btn link" id="workMore" hidden></button>`
      :`<p class="work-empty">Start writing in a quest and your first draft will appear here. <a href="#map">Find a quest →</a></p>`}
      <button class="btn" type="button" aria-haspopup="dialog" id="moveDrafts">Move drafts</button>
    </section>`;
    host.querySelector('#moveDrafts').onclick=draftBackup;
    if(!entries.length) return;
    const input = host.querySelector('#workSearch'), menu = host.querySelector('#workFilter');
    const list = host.querySelector('#workList'), more = host.querySelector('#workMore');
    function update(){
      const query = search.trim().toLowerCase();
      const matches = entries.filter(({q,draft,done,versions})=>{
        if(filter==='draft' && !draft || filter==='passed' && done?.verdict!=='pass' ||
          filter==='revise' && (done || !versions.some(s=>s.verdict==='needs_more'))) return false;
        return [q.title,trackOf(q.track).name,q.badge,q.partner].some(v=>text(v).toLowerCase().includes(query));
      });
      host.querySelector('#workCount').textContent = `${matches.length} quest${matches.length===1?'':'s'}`;
      list.innerHTML = matches.length ? matches.slice(0,expanded?matches.length:5).map(({q,versions,done,draft,at})=>`
        <button class="work-row" data-work="${esc(q.id)}" id="work-${esc(q.id)}" aria-haspopup="dialog">
          ${badge(q.track,done?.tier||'judged',38,done?'got':'none')}
          <span><strong>${esc(q.title)}</strong><span class="note">${esc(date(at))}${versions.length>1?` · ${versions.length} versions`:''}</span></span>
          <span class="work-state${done && !draft?' finished':''}">${draft?'Draft':status(done||versions[0])}</span><span aria-hidden="true">→</span>
        </button>`).join('') : '<p class="work-empty">No matching quests. <button class="btn link" id="workReset">Clear filters</button></p>';
      more.hidden = matches.length<=5;
      more.textContent = expanded ? 'Show fewer' : `Show all ${matches.length} quests`;
    }
    input.value = search;
    input.oninput = ()=>{ search = input.value; expanded = false; update(); };
    if(menu){
      menu.value = filter;
      menu.onchange = ()=>{ filter = menu.value; expanded = false; update(); };
    }
    more.onclick = ()=>{ expanded = !expanded; update(); };
    list.onclick = e=>{
      if(e.target.id==='workReset'){
        input.value = search = filter = ''; if(menu) menu.value = '';
        update(); input.focus(); return;
      }
      const button = e.target.closest('[data-work]');
      if(button && scope===draftKey('library')) review(entries.find(x=>x.q.id===button.dataset.work));
    };
    update();
  };
})();
