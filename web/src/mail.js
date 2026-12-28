// Post Office exports only the handpicked pictures and their accessible text.
// The page works offline. Without JavaScript, every card is available in order.
function mailPage(cards){
  function deliver(){
    const root=document.querySelector('main'), control=document.querySelector('button');
    const deck=[...document.images], count=document.querySelector('output');
    let index=-1;
    root.className='sealed';
    deck.forEach(image=>image.hidden=true);
    control.hidden=false;
    root.querySelector('.letter').onclick=()=>control.click();
    deck.forEach(card=>card.onclick=()=>control.click());
    control.onclick=()=>{
      if(deck.length===1&&index===0){
        index=-1;
        deck[0].hidden=true;
        root.className='sealed';
        control.textContent='Open envelope';
        count.textContent='';
        return;
      }
      const opening=index===-1;
      if(!opening)deck[index].hidden=true;
      index=(index+1)%deck.length;
      const next=deck[index];
      next.hidden=false;
      root.className='open';
      count.textContent=(index+1)+' / '+deck.length;
      control.textContent=deck.length===1?'Close envelope':index===deck.length-1?'Back to first ↻':'Next postcard →';
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&next.animate){
        next.animate([
          {transform:'translateY(14%) rotate(-5deg) scale(.72)',opacity:.3},
          {transform:'translateY(-3%) rotate(1deg)',opacity:1,offset:.68},
          {transform:'none',opacity:1}
        ],{duration:480,easing:'ease-out'});
      }

    };
  }
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Postcards for you</title>
<style>
*{box-sizing:border-box}
body{margin:0;display:grid;place-items:center;min-height:100vh;min-height:100svh;font:600 16px/1.4 system-ui,sans-serif;color:#ffedbc;
background:radial-gradient(ellipse at bottom,#75457188,transparent 78%),radial-gradient(circle,#d4ceef55 1px,transparent 1.6px) 0 0/34px 34px,#1d1938}
main{text-align:center;padding:18px 14px;width:min(100%,900px)}
h1{font:bold clamp(22px,5vw,34px)/1.1 ui-monospace,monospace;margin:0 0 20px}
img{width:auto;max-width:100%;max-height:67vh;max-height:67svh;box-shadow:6px 7px #120d23;margin:0 auto 12px}
button{font:inherit;background:#ffda77;color:#25152e;box-shadow:4px 4px #0f0a26;border:2px solid #0f0a26;cursor:pointer;padding:12px 22px}
button:focus-visible{outline:3px solid white;outline-offset:5px}
button:hover{background:#fff2a9}
output{font:700 15px monospace;letter-spacing:2px;display:block;margin-top:12px}
.letter{display:none}
.open img,.sealed .letter{cursor:pointer}
.sealed .letter{display:grid;position:relative;place-items:center;width:76%;max-width:510px;aspect-ratio:1.58;
background:#efbf88;margin:35px auto;box-shadow:6px 8px #100a28;transform:rotate(-4deg);border:5px solid #392038}
.letter:before,.letter:after{content:"";position:absolute;inset:0;background:#ffe4ad;clip-path:polygon(0 12%,50% 66%,100% 12%,100% 100%,0 100%)}
.letter:after{background:linear-gradient(#fff9d8,#ffdc98);clip-path:polygon(0 0,100% 0,100% 10%,50% 63%,0 10%);box-shadow:inset 0 9px #fff9db}
.letter svg{position:absolute;top:44%;width:20%;z-index:1;filter:drop-shadow(2px 4px #54344c55)}
@media(prefers-reduced-motion:no-preference){.letter{animation:drift 2.6s ease-in-out 2}@keyframes drift{50%{transform:translateY(-8px) rotate(-1deg)}}}
@media print{main .letter,button,output{display:none!important}img[hidden]{display:block}}
</style></head><body><main>
<h1>Postcards for you</h1>
<div class="letter" aria-hidden="true">${keepsakeIcon('star')}</div>
<div aria-live="polite" aria-atomic="true">${cards.map(c=>'<img alt="'+esc(c.text)+'" src="'+c.png+'">').join('')}</div>
<button hidden>Open envelope</button><output></output></main>
<script>(${deliver.toString()})()<\/script></body></html>`;
}

function wireMail(ev,quest){
  const generator=quest==='sq-postcard';
  const minimum=generator?3:1;
  const studio=document.createElement('section');
  studio.id='mailStudio';
  studio.setAttribute('aria-label','Post Office');
  const party=Wardrobe.party();
  const prompt=generator?'Try a little advice, a local secret and a wish for tomorrow.':
    quest==='sq-gift'?'Ask your AI for ideas. Write something only your recipient would understand.':'What did their work make possible for you? Tell them in a note.';
  studio.innerHTML=`<div class="mail-title">${keepsakeIcon('envelope')}<h3>Post Office</h3></div>
    <p class="note">${prompt} One postcard per line, up to six. Each holds 180 characters.</p>
    <label class="f">Your messages<textarea id="mailText" rows="3" placeholder="${generator?'Three different messages…':'A note to someone…'}"></textarea></label>
    <div class="post-menu">
      <label>Scene<select id="mailPlace"><option value="mix">Travel set</option>${postcardViews.map(([,name],i)=>'<option value="'+i+'">'+name+'</option>').join('')}</select></label>
      <label>Stamp<select id="mailSeal"><option value="mix">Assorted</option>${Object.entries(postcardStamps).map(([id,name])=>'<option value="'+id+'">'+name+'</option>').join('')}</select></label>
      <label>On the card<select id="mailActor"><option value="land">Scenery only</option><option value="cat">Miso</option>
        ${party.map(({i})=>'<option value="'+i+'">'+(i?Wardrobe.guide(i).name:'My character')+' + Miso</option>').join('')}</select></label>
    </div>
    <button type="button" id="mailProof" aria-label="Enlarge postcard" hidden><canvas></canvas></button>
    <div class="row mail-nav" hidden><button class="btn" type="button" aria-label="Previous postcard">←</button>
      <output></output><button class="btn" type="button" aria-label="Next postcard">→</button></div>
    <p class="note" role="status" id="mailStatus"></p>
    <div class="row"><button type="button" class="btn tc" id="mailPage" disabled>Save page HTML</button>
      <button type="button" class="btn" id="mailPng" disabled>Save card PNG</button></div>
    <p class="note">The page includes every message and picture above. Anyone with the file can read them. Save before leaving. Nothing is sent automatically.</p>
    <p class="note">${generator?'Open index.html to test each click. Publish it yourself, then add the page link below.':
      quest==='sq-gift'?'Give your gift, then describe it and the reaction below. Keep names private.':'Send the note yourself, then describe who you thanked and why below.'}</p>
    ${generator&&!ev.readOnly?'<button class="btn" id="mailQuote" type="button" disabled>Add messages to work</button>':''}`;
  (ev.form.querySelector('#lnk')||ev).closest('label').before(studio);
  const get=id=>studio.querySelector('#mail'+id);
  const text=get('Text'), proof=get('Proof'), nav=studio.querySelector('.mail-nav');
  const status=get('Status'), html=get('Page'), png=get('Png'), quote=get('Quote');
  let turn=0,at=0,job,confirmed='',saved='',cards=[],current;
  const design=()=>[text.value,get('Place').value,get('Seal').value,get('Actor').value];
  const signature=()=>JSON.stringify(design());
  const lines=()=>text.value.split('\n').map(x=>x.trim()).filter(Boolean);
  function art(i){
    const [,place,seal,actor]=design();
    return postcardCanvas(cards[i],{
      view:place==='mix'?[3,2,1,4,5,0][i]:Number(place),
      stamp:seal==='mix'?Object.keys(postcardStamps)[i]:seal,
      cast:['land','cat'].includes(actor)?actor:'pair', member:Number(actor)||0
    });
  }
  function update(reset=true){
    const gen=++turn;
    clearTimeout(job);
    studio.querySelector('.pin-print')?.remove();
    confirmed='';
    if(quote){quote.textContent='Add messages to work';quote.disabled=true}
    if(reset)at=0;
    cards=lines();
    current=null;
    png.disabled=html.disabled=proof.disabled=true;
    const invalid=cards.length>6?'Keep up to six messages.':
      cards.some(t=>[...t].length>180)?'Shorten each message to 180 characters.':
      new Set(cards).size!==cards.length?'Give each postcard a different message.':'';
    proof.hidden=!!invalid||!cards.length;
    nav.hidden=proof.hidden||cards.length<2;
    status.textContent=invalid||(cards.length<minimum?'Add '+(minimum-cards.length)+' more '+(minimum-cards.length===1?'message':'messages')+' to make your page.':'');
    if(proof.hidden)return;
    nav.querySelector('output').textContent=(at+1)+' / '+cards.length;
    if(quote)quote.disabled=cards.length<minimum;
    job=setTimeout(async()=>{
      try{
        const canvas=await art(at);
        if(gen!==turn||!studio.isConnected)return;
        current=canvas;
        proof.querySelector('canvas').replaceWith(canvas);
        proof.disabled=png.disabled=false;
        html.disabled=cards.length<minimum;
        if(!reset&&!motionOff())canvas.animate([{opacity:.25,transform:'translateY(6px)'},{opacity:1,transform:'none'}],{duration:220});
      }catch{if(gen===turn)status.textContent='Couldn’t draw this card. Try another scene.'}
    },reset?150:0);
  }
  nav.querySelectorAll('button').forEach((button,i)=>button.onclick=()=>{
    at=(at+(i?1:-1)+cards.length)%cards.length;
    update(false);
  });
  proof.onclick=()=>magnifyPrint(current,'Post Office');
  text.oninput=()=>update();
  studio.querySelectorAll('select').forEach(menu=>menu.onchange=()=>update());
  if(quote)quote.onclick=()=>{
    const work='Postcard messages\n'+cards.join('\n');
    if(ev.value.trim()&&ev.value!==work&&confirmed!==ev.value){
      confirmed=ev.value;
      quote.textContent='Yes, replace work';
      status.textContent='Replace the text in your work box? Your link stays.';
      return;
    }
    ev.value=work;
    ev.dispatchEvent(new Event('input',{bubbles:true}));
    quote.textContent='Messages added';
    status.textContent='Describe what happens when you click, in your own words.';
    ev.focus();
  };
  async function download(page){
    const gen=turn, sig=signature(), canvas=current;
    const valid=()=>gen===turn&&studio.isConnected&&dlg.open;
    png.disabled=html.disabled=true;
    try{
      if(page){
        const prints=[];
        for(let i=0;i<cards.length;i++){
          status.textContent='Packing postcard '+(i+1)+' of '+cards.length+'…';
          const card=i===at?canvas:await art(i);
          if(!valid())return;
          prints.push({text:cards[i],png:card.toDataURL()});
        }
        await saveStudioImage(new Blob([mailPage(prints)],{type:'text/html;charset=utf-8'}),'index.html',false);
      }else{
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
        if(!valid())return;
        await saveStudioImage(blob,'builder-quest-mail.png');
      }
      if(page||cards.length===1)saved=sig;
      if(valid())status.textContent=page?'Page ready. Open index.html to try your envelope.':'Postcard ready.';
    }catch{if(valid())status.textContent='Couldn’t save the file. Try again.'}
    finally{if(valid()){png.disabled=false;html.disabled=cards.length<minimum}}
  }
  png.onclick=()=>download(false);
  html.onclick=()=>download(true);
  watchStudio(ev,'your postcards',design,()=>!text.value.trim()||signature()===saved);
  update();
}
