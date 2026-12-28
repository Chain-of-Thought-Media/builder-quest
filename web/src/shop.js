// Shop Sign. Keep private evidence and the published page URL separate from
// the public-facing storefront. Only an explicit insert reaches the draft.
function wireShop(ev){
  const fronts = ['Corner shop','Cart','Toadstool'];
  const colors = [
    {name:'Poppy', tile:'#f45653', trim:'#9f2d47', paper:'#fff9ea', ink:'#302436', sky:'#95d9ff', horizon:'#ffedbd'},
    {name:'Mint', tile:'#39c5a1', trim:'#116553', paper:'#effff2', ink:'#173444', sky:'#9ae3eb', horizon:'#e1f7bb'},
    {name:'Iris', tile:'#ab77f2', trim:'#6140a1', paper:'#fff4ff', ink:'#302244', sky:'#e3b2ec', horizon:'#ffd798'},
    {name:'Night', tile:'#5072c4', trim:'#303570', paper:'#20203d', ink:'#fff5da', sky:'#282860', horizon:'#8c78bc'}
  ];
  // Draw from a fixed palette. No text or player-provided URLs enter this SVG.
  function storefront(front,palette){
    const {tile,trim,sky,horizon}=colors[palette], night=palette===3;
    const dark='#302139', cream='#fff6d5', honey='#ffcf79', light='#fff79b';
    const brick='#c27850', wood='#874335', green=night?'#386366':'#2c855e';
    const leaf=night?'#49a79b':'#8ed95b', glass=night?'#ffb34a':'#63bfcc';
    const path=(c,d)=>`<path fill="${c}" d="${d}"/>`;
    const r=(c,x,y,w,h)=>path(c,`M${x} ${y}h${w}v${h}h-${w}Z`);
    const at=(x,y,a)=>`<g transform="translate(${x} ${y})">${a}</g>`;
    const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
    const both=a=>a+`<g transform="translate(240 0) scale(-1 1)">${a}</g>`;
    const spark=(x,y,c)=>at(x,y,path(c,'M-1 -4h2v3h3v2H1v3h-2V1h-3v-2h3Z'));
    const flower=(x,y,c)=>at(x,y,r(c,-1,-3,3,7)+r(c,-3,-1,7,3)+r(light,0,0,2,2));
    const cloud=(x,y)=>at(x,y,path(cream,'M0 0v-3h6v-4h7v-5h13v4h6v5h9V0Z')+r(cream,43,-3,6,3));
    const tree=(x,y)=>at(x,y,r(wood,-2,-7,5,9)+path(green,'M-14 -5v-4h-4v-17h4v-9h5v-5H8v5h6v9h4v16h-4v5Z')+
      path(leaf,'M-16 -17v-9h4v-8h5v-5H7v5h4v5H2v7h-8v5Z')+r(leaf,5,-18,5,4)+r(leaf,-11,-13,4,3));
    const pane=(x,y)=>at(x,y,r(dark,0,0,23,20)+r(glass,2,2,19,16)+
      path(night?light:cream,'M2 2h8v2H8v2H6v2H4v2H2ZM13 2h6v2h-2v2h-2v2h-2Z')+
      r(dark,10,0,3,19)+r(dark,0,9,23,2)+r(wood,-2,19,27,4)+r(honey,-2,19,27,2));
    const planter=(x,y)=>at(x,y,r(dark,-8,-8,16,9)+r(brick,-6,-6,12,6)+r(honey,-7,-7,14,2)+
      path(green,'M-7 -8V-17H-3V-14H2V-19H7V-12H4V-8Z')+flower(-5,-14,'#ff8677')+flower(3,-17,cream));
    const door=r(dark,108,62,24,33)+r(wood,110,65,20,29)+r(brick,111,66,15,27)+
      r(dark,113,67,14,13)+r(glass,115,69,10,9)+r(light,115,69,4,4)+r(dark,119,68,2,10)+
      r(dark,123,82,5,4)+r(honey,124,82,3,3)+r(dark,105,93,30,4)+r(honey,107,93,26,2);
    const awning=path(dark,'M70 39H170L182 55V61H179V64H61V61H58V55Z')+
      repeat(9,i=>{
        const x=62+i*13;
        return path(i%2?cream:tile,`M${71+11*i} 41h11L${x+13} 55h-13Z`)+
          at(x,54,path(i%2?honey:trim,'M0 0h13v5h-2v3H2v-3H0Z'))+r(i%2?cream:tile,x,54,13,3);
      });
    const wheels=at(85,91,r(dark,-10,-6,20,12)+r(dark,-6,-10,12,20)+r(wood,-7,-7,14,14)+
      r(honey,-5,-5,10,10)+r(dark,-1,-6,2,12)+r(dark,-6,-1,12,2)+r(brick,-2,-2,4,4));
    let building;
    if(front===0){
      building=r(dark,69,22,102,73)+r(honey,72,25,96,68)+r(brick,72,36,96,32)+
        both(r(wood,72,61,4,32)+r(wood,102,61,4,32)+pane(78,67))+
        r(dark,64,18,112,8)+r(tile,66,20,108,4)+r(cream,73,27,94,10)+
        both(r(trim,76,31,27,2)+spark(82,32,tile))+spark(120,32,trim)+door+awning+
        both(planter(68,96)+planter(86,96));
    }else if(front===1){
      building=both(r(dark,70,35,6,46)+r(brick,71,36,3,44))+
        r(dark,63,73,114,17)+r(brick,66,75,108,13)+repeat(13,i=>r(honey,69+8*i,78,5,8))+
        repeat(4,i=>at(75+23*i,70,repeat(3,k=>r(dark,k*7,-4,8,8)+r(['#ed4753',leaf,honey,tile][i],k*7+1,-4,6,6)+r(cream,k*7+1,-4,2,2))+
          r(green,7,-10,5,5)+r(green,14,-8,6,5)))+
        r(dark,58,73,124,5)+r(honey,60,74,120,2)+both(wheels)+
        path(dark,'M66 40L120 15L174 40Z')+path(trim,'M73 39L120 18L167 39Z')+
        path(tile,'M87 39L120 18L153 39Z')+path(cream,'M109 39L120 18L131 39Z')+
        r(dark,119,6,2,14)+path(tile,'M121 6h20l-4 4 4 4h-20Z')+awning+
        planter(53,96)+planter(187,96);
    }else{
      building=path(dark,'M84 53H156V73H161V87H166V95H74V87H79V73H84Z')+
        path(cream,'M87 56H153V75H158V89H162V93H78V89H82V75H87Z')+
        both(r(honey,87,60,21,12)+pane(83,69))+door+
        path(dark,'M57 60V47H62V38H70V29H80V21H94V14H106V10H135V14H146V21H160V29H170V38H178V47H183V60H176V64H64V60Z')+
        path(trim,'M60 58V48H65V39H73V30H83V22H96V16H108V13H133V16H144V22H157V30H167V39H175V48H180V58H174V61H66V58Z')+
        path(tile,'M63 53V48H65V39H73V30H83V22H96V16H108V13H133V16H144V22H157V30H162V39H167V53Z')+
        [[82,42],[103,24],[149,33],[120,45],[168,50]].map(([x,y])=>at(x,y,r(cream,-7,-4,14,8)+r(cream,-4,-7,8,14))).join('')+
        both(planter(68,96)+flower(79,90,light));
    }
    const lightSource=at(194,23,r(light,-10,-6,20,12)+r(light,-6,-10,12,20)+
      (night?r(sky,-5,-10,16,11)+r(sky,-3,-7,12,12):''));
    const background=r(sky,0,0,240,112)+r(horizon,0,44,240,35)+
      (night?repeat(14,i=>spark(7+(31*i)%232,6+(13*i)%36,light)):cloud(7,26)+cloud(56,13)+cloud(161,39))+
      lightSource+path(night?'#63598e':'#70b7ac','M0 42L38 66L70 39L116 64L179 45L191 55L240 28V91H0Z')+
      r(night?'#285376':'#85c968',0,74,240,38)+tree(8,79)+tree(26,86)+tree(205,80)+tree(232,83)+
      both(r(wood,0,81,82,4)+repeat(6,i=>r(brick,3+i*11,77,4,13)+r(honey,3+i*11,77,4,2)))+
      path(night?'#8c7396':'#ebb56d','M57 90H183L211 112H29Z')+
      path(night?'#a492ad':'#ffda90','M63 92H177L201 112H39Z')+
      r(night?'#493658':'#b07b59',63,95,114,4)+
      both(flower(14,97,cream)+flower(36,92,'#ff929a')+flower(27,106,light)+spark(37,43,cream)+
        r(night?'#73598a':'#e7a959',79,104,15,3)+r(night?'#73598a':'#e7a959',55,109,11,2));
    return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="560" viewBox="0 0 240 112" shape-rendering="crispEdges" aria-hidden="true">${background}${building}</svg>`;
  }

  // The button needs a destination. This is never the separate #lnk submitted
  // as proof of a published page. The preview never follows or fetches it.
  function destination(value){
    if(!/^https:\/\/[^/\\\s]/i.test(value) || /[\s"'<>\\\u0000-\u001f\u007f]/.test(value)) return '';
    try{
      const url=new URL(value);
      return url.protocol==='https:' && url.hostname && !url.username && !url.password ? url.href : '';
    }catch{ return ''; }
  }
  const fields = [
    {id:'shopName', key:'name', label:'Shop name', limit:44, hint:'Clover Paper Co.'},
    {id:'shopOffer', key:'offer', label:'What you sell', limit:180, hint:'Pocket notebooks with hand-printed covers.'},
    {id:'shopAction', key:'action', label:'Button text', limit:32, hint:'Browse notebooks'},
    {id:'shopTarget', key:'target', label:'Button destination', limit:600, hint:'https://…'}
  ];
  const complete=shop=>fields.every(f=>shop[f.key] && shop[f.key].length<=f.limit) && !!destination(shop.target);
  const describe=shop=>fields.map(f=>f.label+': '+shop[f.key]).join('\n')+
    '\nShopfront: '+fronts[shop.front]+' · '+colors[shop.palette].name;

  // Only re-create a shop from this studio's explicit, readable description.
  // Freeform submissions remain untouched, including when reviewing a pass.
  function restore(text){
    const rows=text.trim().split('\n');
    if(rows.length!==fields.length+1) return null;
    const shop={};
    for(const [i,f] of fields.entries()){
      const start=f.label+': ';
      if(!rows[i].startsWith(start)) return null;
      shop[f.key]=rows[i].slice(start.length).trim();
    }
    const design=rows[fields.length].slice('Shopfront: '.length).split(' · ');
    shop.front=fronts.indexOf(design[0]);
    shop.palette=colors.findIndex(c=>c.name===design[1]);
    return shop.front>=0 && shop.palette>=0 && complete(shop) && describe(shop)===text.trim() ? shop : null;
  }

  // A portable page with one link. Only escaped plain text, a validated URL
  // and our own illustration leave the editor. No libraries, scripts or tracking.
  function shopPage(shop,art){
    if(!complete(shop)) throw new Error('Incomplete storefront');
    const theme=colors[shop.palette], night=shop.palette===3;
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${esc(shop.name)}</title>
<meta name="description" content="${esc(shop.offer)}">
<style>
*{box-sizing:border-box}
body{margin:0;padding:clamp(16px,4vw,48px);min-height:100vh;min-height:100svh;display:grid;place-items:center;background:${night?'#13162d':theme.horizon} radial-gradient(${night?'#fff2':'#42233826'} 1px,transparent 1px) 0 0/18px 18px;color:${theme.ink};font-family:system-ui,sans-serif}
main{width:min(100%,720px);min-width:0;background:${theme.paper};text-align:center;border:3px solid;box-shadow:7px 7px;overflow-wrap:anywhere}
svg{display:block;width:100%;height:auto;border-bottom:3px solid}
section{padding:clamp(22px,4vw,40px)}
h1{font:900 clamp(32px,6vw,60px)/1.04 Georgia,serif;letter-spacing:-.045em;margin:0;text-wrap:balance}
p{font-size:clamp(17px,2.5vw,21px);line-height:1.55;max-width:45ch;margin:16px auto 26px;text-wrap:pretty}
a{display:inline-block;max-width:100%;padding:14px 28px;border:2px solid ${theme.ink};box-shadow:4px 4px ${theme.ink};font-weight:750;font-size:18px;color:${night?'#211832':'#fff'};background:${night?'#ffd672':theme.trim};text-decoration:none}
a:hover{text-decoration:underline;text-underline-offset:.2em}a:active{transform:translate(2px,2px);box-shadow:2px 2px ${theme.ink}}
a:focus-visible{outline:3px dashed ${theme.ink};outline-offset:7px}
</style>
</head>
<body>
<main>
${art}
<section>
<h1 dir="auto">${esc(shop.name)}</h1>
<p dir="auto">${esc(shop.offer)}</p>
<a dir="auto" rel="noreferrer" href="${esc(destination(shop.target))}">${esc(shop.action)}</a>
</section>
</main>
</body>
</html>`;
  }

  // The poster contains the sign and offer only. A paper sign shouldn't
  // suggest a working button, and the destination can include private details.
  async function poster(shop,art){
    const image=new Image();
    image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(art);
    await Promise.all([image.decode(), document.fonts.ready]);
    const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d');
    const theme=colors[shop.palette], accent=shop.palette===3?'#ffd672':theme.trim;
    const title='bold 86px Georgia,serif', body='500 46px Inter,sans-serif';
    const wrap=(text,font)=>{
      ctx.font=font;
      const lines=[];
      let line='';
      for(const word of text.split(/\s+/)){
        if(line && ctx.measureText(line+' '+word).width>1030){ lines.push(line); line=''; }
        if(line) line+=' ';
        for(const ch of word){
          if(ctx.measureText(line+ch).width>1030){ lines.push(line); line=''; }
          line+=ch;
        }
      }
      lines.push(line);
      return lines;
    };
    const name=wrap(shop.name,title), offer=wrap(shop.offer,body);
    canvas.width=1200; canvas.height=790+name.length*100+offer.length*66;
    const fill=(x,y,w,h,c)=>{ ctx.fillStyle=c; ctx.fillRect(x,y,w,h); };
    fill(0,0,1200,canvas.height,theme.ink);
    fill(12,12,1176,canvas.height-24,theme.paper);
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(image,12,12,1176,548);
    fill(0,560,1200,10,theme.ink);
    ctx.fillStyle=theme.ink; ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.font=title;
    name.forEach((line,i)=>ctx.fillText(line,600,674+100*i));
    ctx.font=body;
    offer.forEach((line,i)=>ctx.fillText(line,600,686+100*name.length+66*i));
    const y=canvas.height-78;
    fill(364,y,184,5,accent); fill(652,y,184,5,accent);
    fill(593,y-21,14,48,accent); fill(576,y-5,48,14,accent); fill(586,y-12,28,28,accent);
    return new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  }

  if(S.sample) return;
  const fm=ev.closest('#fm'), pageLink=fm.querySelector('#lnk'), existing=restore(ev.value);
  if(ev.readOnly && !existing) return;
  const studio=document.createElement('details');
  studio.id='shopStudio';
  studio.open=!!existing || !ev.value.trim();
  function choices(name,legend,labels){
    return `<fieldset class="shop-options"><legend>${legend}</legend>
      ${labels.map((text,i)=>`<label>
        <input type="radio" name="${name}" value="${i}" ${i===0?'checked':''}>
        <span>${name==='shopPalette'?`<i style="background:${colors[i].tile}" aria-hidden="true"></i>`:''}${text}</span>
      </label>`).join('')}</fieldset>`;
  }
  const editor=`<div class="shop-fields">
      ${fields.map(f=>`<label class="f" for="${f.id}">${f.label}
        ${f.key==='offer'?`<textarea id="${f.id}" maxlength="${f.limit}" rows="2" placeholder="${f.hint}"></textarea>`:
          `<input type="text" id="${f.id}" maxlength="${f.limit}" autocomplete="off" placeholder="${f.hint}" ${f.key==='target'?'inputmode="url" aria-describedby="shopURLNote" autocapitalize="off" spellcheck="false"':''}>`}
      </label>`).join('')}
      <p class="note" id="shopURLNote"></p>
    </div>`;
  studio.innerHTML=`<summary>${ev.readOnly?'Your storefront':'Design your storefront'}</summary>
    <div class="shop-body">
      <div class="shop-layout">
        <div class="shop-look">
          ${ev.readOnly?'':choices('shopFront','Shopfront',fronts)+choices('shopPalette','Colors',colors.map(c=>c.name))}
          <article class="shop-preview" aria-label="Shop page preview">
            <div class="shop-art"></div>
            <div class="shop-sign">
              <strong dir="auto"></strong><p dir="auto"></p><span dir="auto"></span>
            </div>
          </article>
        </div>
        ${ev.readOnly?'':editor}
      </div>
      <div class="shop-exports">
        <button class="btn tc" type="button" id="shopDownload" data-export>Save HTML</button>
        <button class="btn" type="button" id="shopCopy" data-export>Copy HTML</button>
        <button class="btn" type="button" id="shopPoster" data-export>Save poster PNG</button>
      </div>
      <p class="note" id="shopNotice" role="status"></p>
      <label class="f" id="shopManual" hidden>Copy your page source<textarea readonly></textarea></label>
      <details class="shop-help"><summary>How do I put my shop online?</summary>
        <ol>
          <li>Save the HTML file and open it to check the button.</li>
          <li>Upload <code>index.html</code> to a new site on your web host. Anyone with access to the page can see the button destination.</li>
          <li>Open the published page and copy its address into the quest’s link field.</li>
        </ol>
      </details>
      ${ev.readOnly?'':`<div class="shop-insert">
        <p class="note" id="shopDraftNote" role="status"></p>
        <div class="row">
          <button type="button" id="insertShop" class="btn">Add to my work</button>
          <button type="button" class="btn link" id="keepShopWork" hidden>Keep my work</button>
        </div>
      </div>`}
    </div>`;
  (pageLink||ev).closest('label').before(studio);
  const find=s=>studio.querySelector(s);
  const preview=find('.shop-preview'), illustration=find('.shop-art'), manual=find('#shopManual');
  const download=find('#shopDownload'), copy=find('#shopCopy'), png=find('#shopPoster'), notice=find('#shopNotice');
  const insert=find('#insertShop'), keep=find('#keepShopWork'), draftNote=find('#shopDraftNote');
  const inputs=fields.map(f=>find('#'+f.id));
  let shop, art, replacing=null, revision=0;

  function updateInsert(){
    if(!insert) return;
    replacing=null;
    const ready=complete(shop), linked=ready && describe(shop)===ev.value.trim();
    studio.toggleAttribute('data-linked',linked);
    insert.disabled=!ready || linked;
    insert.textContent=linked?'Added to my work':'Add to my work';
    keep.hidden=true;
    draftNote.textContent=linked?'Your design matches the work below.':
      'To keep your design, add it to your work before leaving. You can also submit a page you made elsewhere.';
  }
  function render(next){
    studio.querySelector('.pin-print')?.remove();
    revision++;
    const theme=colors[next.palette];
    if(!shop || shop.front!==next.front || shop.palette!==next.palette){
      art=storefront(next.front,next.palette);
      illustration.innerHTML=art;
      preview.style.setProperty('--shop-paper',theme.paper);
      preview.style.setProperty('--shop-ink',theme.ink);
      preview.style.setProperty('--shop-button',next.palette===3?'#ffd672':theme.trim);
      preview.style.setProperty('--shop-label',next.palette===3?'#211832':'#fff');
    }
    shop=next;
    find('.shop-sign strong').textContent=shop.name || 'Your shop name';
    find('.shop-sign p').textContent=shop.offer || 'A few words about what you sell.';
    find('.shop-sign span').textContent=shop.action || 'Your button';
    if(!ev.readOnly){
      const invalid=!!shop.target && !destination(shop.target);
      find('#shopTarget').setAttribute('aria-invalid',String(invalid));
      find('#shopURLNote').textContent=invalid?'Use a full https:// address without spaces or login details.':
        'Where the button takes visitors. Use a public HTTPS link.';
    }
    download.disabled=copy.disabled=!complete(shop);
    png.disabled=!shop.name || !shop.offer;
    manual.hidden=true;
    manual.querySelector('textarea').value='';
    notice.textContent='The poster shows your shop name and offer. Saving a file doesn’t publish your page.';
    updateInsert();
  }
  function readFields(){
    const next=Object.fromEntries(fields.map((f,i)=>[f.key,inputs[i].value.trim().replace(/\s+/g,' ')]));
    next.front=Number(find('[name=shopFront]:checked').value);
    next.palette=Number(find('[name=shopPalette]:checked').value);
    render(next);
  }
  function populate(data){
    if(ev.readOnly) return render(data);
    fields.forEach((f,i)=>inputs[i].value=data?.[f.key] || '');
    find(`[name=shopFront][value="${data?.front||0}"]`).checked=true;
    find(`[name=shopPalette][value="${data?.palette||0}"]`).checked=true;
    readFields();
  }
  if(!ev.readOnly){
    if(pageLink){
      pageLink.labels[0].firstChild.textContent='Link to your published shop page';
      pageLink.placeholder='https://your-shop.example';
    }
    studio.addEventListener('input',readFields);
    // Keep Enter in the editor from submitting an unrelated existing draft.
    studio.addEventListener('keydown',e=>{
      if(e.key!=='Enter' || e.isComposing || e.target.tagName!=='INPUT') return;
      e.preventDefault();
      const i=inputs.indexOf(e.target);
      if(i>=0) (inputs[i+1] || (download.disabled?inputs[0]:download)).focus();
    });
    ev.addEventListener('input',updateInsert);
    const discard=fm.querySelector('#discardDraft');
    discard?.addEventListener('click',()=>{
      if(discard.hidden && !ev.value && !pageLink?.value) populate(null);
    });
    keep.onclick=()=>{ updateInsert(); insert.focus(); };
    insert.onclick=()=>{
      if(!complete(shop)) return;
      if(ev.value && ev.value!==replacing){
        replacing=ev.value;
        draftNote.textContent='Replace the work below and its saved draft with this shop description?';
        insert.textContent='Yes, replace';
        keep.hidden=false;
        return;
      }
      ev.value=describe(shop);
      ev.dispatchEvent(new Event('input',{bubbles:true}));
      studio.open=false;
      (pageLink && !pageLink.value?pageLink:ev).focus();
    };
  }
  populate(existing);
  if(!ev.readOnly) watchStudio(ev,'your shop design',()=>shop,()=>studio.hasAttribute('data-linked'));

  // Never fetch or publish a page here. Both files are generated on this device.
  async function save(button){
    const version=revision, isPoster=button===png;
    button.disabled=true;
    notice.textContent=isPoster?'Drawing poster…':'Preparing your page…';
    try{
      const blob=isPoster?await poster(shop,art):new Blob([shopPage(shop,art)],{type:'text/html;charset=utf-8'});
      if(version!==revision || !studio.isConnected || S.sample) return;
      await saveStudioImage(blob,isPoster?'builder-quest-shop.png':'index.html');
      if(version===revision) notice.textContent=isPoster?'Poster ready.':'Page ready. Open index.html to test it, then publish it on your host.';
    }catch(e){
      if(version===revision) notice.textContent=['dismissed','cancelled'].includes(e?.code)?'Save canceled.':
        isPoster?'Couldn’t save the poster. Try again.':'Couldn’t save the file. Try Copy HTML instead.';
    }finally{ if(version===revision) button.disabled=false; }
  }
  download.onclick=()=>save(download);
  png.onclick=()=>save(png);
  copy.onclick=async ()=>{
    const html=shopPage(shop,art), version=revision;
    try{
      await navigator.clipboard.writeText(html);
      if(version===revision) notice.textContent='HTML copied. Save it as index.html to test your page.';
    }catch{
      if(version!==revision || !studio.isConnected || S.sample) return;
      manual.hidden=false;
      const source=manual.querySelector('textarea');
      source.disabled=false; source.value=html; source.focus(); source.select();
      notice.textContent='Copy the selected HTML, then save it as index.html.';
    }
  };
}
