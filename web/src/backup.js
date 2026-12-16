// Carry selected unsent text between devices. A file never supplies a storage
// key, timestamp, account, profile, verdict or progress. Reload every slot
// immediately before writing so a stale preview cannot replace local edits.
function draftBackup(){
  const scope=draftKey('library');
  const owned=()=>scope&&draftKey('library')===scope&&(!S.uid||S.live);
  if(!owned())return;
  const format='builder-quest-drafts-v1', maxBytes=12*1024*1024;
  body.innerHTML=`<div class="dlg draft-backup">
    <div class="dlg-h"><div><p class="eyebrow">Work library</p><h2 id="dlgTitle">Move drafts</h2></div>
      <button class="x" id="dlgX" aria-label="Close">✕</button></div>
    <p class="note">Take work boxes and links with you. Pictures, studio settings, submissions and progress stay here. Anyone with the file can read your drafts.</p>
    <div class="row"><button class="btn" id="backupExport">Back up drafts</button>
      <button class="btn" id="backupImport">Open backup</button>
      <input type="file" id="backupFile" accept=".json,application/json" hidden></div>
    <p role="status" id="backupStatus" class="note"></p>
    <div id="backupRows"></div>
    <div class="row"><button class="btn cta" id="backupSave" hidden></button>
      <button class="btn" id="backupDone">Done</button></div>
    </div>`;
  const panel=body.firstElementChild, find=id=>panel.querySelector('#backup'+id);
  const status=find('Status'), file=find('File'), rows=find('Rows'), save=find('Save');
  const active=()=>owned()&&dlg.open&&panel.isConnected;
  let version=0;
  panel.querySelector('#dlgX').onclick=find('Done').onclick=()=>dlg.close();
  dlg.addEventListener('close',()=>{
    if(!dlg.open&&panel.isConnected)panel.remove();
  },{once:true});
  function reset(){
    rows.replaceChildren();
    save.hidden=true;
    save.onclick=null;
    return ++version;
  }
  function reason(q){
    const {done}=derive(S.subs);
    if(done[q.id])return 'Already completed';
    if(q.future||!isOpen(q,done))return 'Quest locked';
    try{
      return localStorage.getItem(draftKey(q.id))===null?'':'Draft already here';
    }catch{return 'Storage unavailable'}
  }
  function list(entries,importing){
    const turn=reset();
    const choices=[];
    for(const data of entries){
      const q=qById(data.id);
      const locked=importing?reason(q):'';
      const row=document.createElement('div');
      row.className='backup-row';
      row.innerHTML=`<label><input type="checkbox"><span><b>${esc(q.title)}</b><small></small></span></label>
        <details><summary>Read draft</summary><pre dir="auto"></pre></details>`;
      row.querySelector('pre').textContent=[data.work,data.link].filter(Boolean).join('\n\n');
      row.querySelector('small').textContent=locked||[data.work.length+' characters',data.link?'link':''].filter(Boolean).join(' · ');
      const box=row.querySelector('input');
      box.disabled=!!locked;
      box.onchange=update;
      rows.append(row);
      if(!locked)choices.push({box,data,q});
    }
    const selected=()=>choices.filter(c=>c.box.checked);
    function update(){
      const n=selected().length;
      save.disabled=!n;
      save.textContent=(importing?'Restore':'Download')+(n?' '+n:'')+' draft'+(n===1?'':'s');
    }
    status.textContent=importing?
      (choices.length?'Review the text first. Only selected drafts will be added to this browser. Nothing goes to Ada.':'No empty, open quests match this file. Your drafts are unchanged.'):
      (entries.length?'Choose the drafts to put in your private file.':'No saved drafts on this device. Open a backup to bring some here.');
    save.hidden=!choices.length;
    update();
    save.onclick=async()=>{
      if(!active()||turn!==version)return;
      const picked=selected();
      if(!picked.length)return;
      if(!importing){
        const drafts=picked.map(({data})=>data);
        const blob=new Blob([JSON.stringify({format,drafts},null,2)],{type:'application/json'});
        if(blob.size>maxBytes){status.textContent='Choose fewer drafts to fit in a 12 MB backup.';return}
        save.disabled=true;
        try{
          await saveStudioImage(blob,'builder-quest-drafts.json',false);
          if(active()&&turn===version)status.textContent='Backup prepared. Keep your downloaded file private.';
        }catch{if(active()&&turn===version)status.textContent='Couldn’t save the file. Your drafts are still here.'}
        finally{if(active()&&turn===version)update()}
        return;
      }
      let added=0;
      for(const {q,data} of picked){
        if(!active()||reason(q))continue;
        try{
          const {work,link}=data;
          localStorage.setItem(draftKey(q.id),JSON.stringify({work,link,updated:Date.now()}));
          added++;
        }catch{ /* Lack of space in one slot must not erase another. */ }
      }
      if(added)render();
      list(entries,true);
      const skipped=picked.length-added;
      status.textContent='Restored '+added+' draft'+(added===1?'':'s')+'.'+
        (skipped?' Skipped '+skipped+'. Check for an existing draft or full storage.':' Find them in your work library.');
      status.scrollIntoView({block:'nearest'});
    };
  }
  function outgoing(){
    const drafts=Q.flatMap(q=>{
      const d=readDraft(draftKey(q.id));
      return d?[{id:q.id,work:d.work,link:d.link}]:[];
    });
    list(drafts,false);
  }
  find('Export').onclick=outgoing;
  find('Import').onclick=()=>file.click();
  file.onchange=async()=>{
    const input=file.files[0];
    if(!input)return;
    file.value='';
    const turn=reset();
    status.textContent='Reading the file on this device…';
    try{
      if(input.size>maxBytes)throw Error();
      const b=JSON.parse(await input.text());
      if(!active()||turn!==version)return;
      if(b?.format!==format||!Array.isArray(b.drafts)||!b.drafts.length||b.drafts.length>Q.length)throw Error();
      const seen=new Set();
      const entries=b.drafts.map(({id,work,link})=>{
        const q=qById(id);
        if(!q||seen.has(id)||typeof work!=='string'||typeof link!=='string'||
           !(work.trim()||link.trim())||Handoff.decode(work)||(link&&(!q.link||/[\r\n]/.test(link))))throw Error();
        seen.add(id);
        return {id,work,link};
      });
      list(entries,true);
    }catch{
      if(active()&&turn===version)status.textContent='Choose a valid Builder Quest draft backup (.json, up to 12 MB). Nothing changed.';
    }
  };
  outgoing();
  dlg.showModal();
  dlg.scrollTop=0;
}
