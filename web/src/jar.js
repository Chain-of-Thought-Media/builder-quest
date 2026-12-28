// The maker and its downloadable page use the same jar. Only an explicit
// confirmation writes the player's chosen slips and actual draw to #ev.
function wireJar(ev){
  const palettes = [
    {name:'Mint',sky:'#86d8ea',light:'#f8f4bf',hill:'#76bf95',leaf:'#278367',ribbon:'#ee6554',edge:'#9e3a4b',glass:'#a4efef',shade:'#53babb',ink:'#145f53',paper:'#effbf2'},
    {name:'Peach',sky:'#f6a48f',light:'#fff1ac',hill:'#db8398',leaf:'#95557f',ribbon:'#fa9957',edge:'#b23e46',glass:'#ffdfb1',shade:'#ea9c78',ink:'#993245',paper:'#fff5e4'},
    {name:'Dusk',sky:'#41457e',light:'#ad9cd9',hill:'#675894',leaf:'#40446e',ribbon:'#c383fb',edge:'#694796',glass:'#bbdbff',shade:'#859ce2',ink:'#553c8e',paper:'#f8efff'}
  ];
  function describe(jar){
    const slips = jar.ideas.map((text,i)=>`${i+1}. ${text}`).join('\n');
    return `Idea Jar: ${jar.title}\nStyle: ${jar.palette.name}\nMy ideas:\n${slips}\nI drew: ${jar.pick}`;
  }
  // Rebuild only a complete jar made here. Never pull arbitrary evidence or a
  // submitted URL into a page someone might share.
  function read(text){
    const lines = text.trim().split('\n');
    if(lines.length<6 || lines.length>16) return null;
    const title = lines[0].slice('Idea Jar: '.length);
    const palette = palettes.find(p=>'Style: '+p.name===lines[1]);
    const ideas = lines.slice(3,-1).map((line,i)=>line.slice(`${i+1}. `.length));
    const pick = lines.at(-1).slice('I drew: '.length);
    if(!palette || !title.trim() || title.length>36 || !ideas.includes(pick) ||
      ideas.some(idea=>!idea.trim() || idea.length>84)) return null;
    const jar = {title,palette,ideas,pick};
    return describe(jar)===text.trim() ? jar : null;
  }
  const existing = read(ev.value);
  if(ev.readOnly && !existing) return;
  const jar = existing || {title:'Idea Jar',palette:palettes[0],ideas:[],pick:''};

  // This entire function travels with index.html. It has no game dependencies,
  // persistence or network access. Player text always goes through textContent.
  function playJar(root, jar, changed=()=>{}, locked=false, quiet=()=>matchMedia('(prefers-reduced-motion: reduce)').matches){
    const get = id=>root.querySelector('#'+id);
    const art = get('jarArt'), input = get('jarIdea'), add = get('jarAdd');
    const draw = get('jarDraw'), result = get('jarResult'), list = get('jarList');
    const message = get('jarMessage');
    const ticketColors=['#ffcf58','#fc8691','#a48cf4','#9ade79'];
    // Pixel art uses a 220 × 132 grid. The cork, tickets and glass move separately.
    function scene(t, count){
      const dark='#30243e', white='#fffbe6', gold='#ffdc78', wood='#a65747';
      const night=t.name==='Dusk';
      const path=(fill,d)=>`<path fill="${fill}" d="${d}"/>`;
      const rect=(fill,x,y,w,h)=>path(fill,`M${x} ${y}h${w}v${h}h-${w}Z`);
      const at=(x,y,shape)=>`<g transform="translate(${x} ${y})">${shape}</g>`;
      const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
      const star=(x,y,c)=>at(x,y,path(c,'M-1 -5H1V-2H2V-1H5V1H2V2H1V5H-1V2H-2V1H-5V-1H-2V-2H-1Z'));
      const cloud=(x,y)=>at(x,y,path(white,'M0 0V-3H6V-7H12V-11H24V-8H27V-4H35V-2H39V0Z')+rect(white,41,-2,5,2));
      const tree=(x,y)=>at(x,y,path(t.leaf,'M0 0V-8H-3V-16H-5V-12H-8V-5H-10V0ZM-5 0H3V-9H6V-17H8V-23H10V-17H12V-9H15V0Z'));
      const sky=rect(t.sky,0,0,220,132)+rect(t.light,0,49,220,48)+
        rect(t.light,0,43,220,3)+rect(t.sky,0,52,220,2)+
        at(172,19,rect(gold,-10,-7,20,14)+rect(gold,-7,-10,14,20)+rect(white,-7,-7,14,14)+
          (night?rect(t.sky,-3,-10,15,14)+rect(t.sky,0,3,11,3):''))+
        (night?repeat(18,i=>rect(white,(i*41+9)%218,(i*23+8)%42,2,2)):cloud(6,24)+cloud(141,39)+cloud(199,14))+
        path(t.hill,'M0 60L25 39L52 67L70 52L119 76L164 48L182 56L210 33L220 45V100H0Z')+
        path(t.leaf,'M0 66L16 74L41 68L78 85L136 84L165 65L197 78L220 58V96H0Z')+
        tree(9,76)+tree(47,79)+tree(191,75)+tree(210,70)+
        star(54,36,white)+star(14,11,white)+star(194,31,white)+star(148,12,white);
      const desk=rect(dark,0,90,220,42)+rect('#d48857',0,92,220,40)+
        rect('#ffbf76',0,93,220,4)+rect(wood,0,109,220,2)+rect('#f0aa69',0,111,220,2)+
        repeat(16,i=>rect(i%2?'#f1a165':wood,(i*27)%218,99+(i*13)%32,6+i%4*4,2))+
        rect(wood,69,119,82,4)+rect(wood,79,123,62,2);
      const plant=at(28,98,rect(wood,-20,0,40,4)+
        path(dark,'M-13 -18H14V-7H11V0H-10V-6H-13Z')+rect('#ec805b',-10,-15,21,8)+rect('#ab4c47',-8,-7,17,5)+
        rect(dark,-16,-24,33,10)+rect('#ffb375',-14,-22,29,5)+rect(white,-11,-21,7,2)+
        path(dark,'M-4 -24V-28H-13V-32H-18V-43H-7V-40H-4V-53H5V-48H9V-37H20V-30H16V-26H5V-24Z')+
        path('#4fa56e','M-1 -24V-30H-11V-34H-16V-41H-9V-38H-3V-32H1V-36H7V-35H18V-32H14V-28H3V-24Z')+
        path('#9ad858','M-2 -51H3V-46H7V-39H2V-35H-2Z')+rect('#cee880',-14,-40,7,3)+rect('#cee880',8,-35,8,3));
      const book=(x,y,c)=>at(x,y,rect(dark,0,0,43,10)+rect(c,2,2,39,6)+rect(white,8,3,33,4)+rect(gold,4,2,2,6));
      const books=rect(wood,164,108,54,4)+book(169,99,t.edge)+book(164,90,'#39877c')+
        at(186,89,rect(dark,6,-14,13,11)+rect('#ffdeb2',8,-12,9,7)+rect(t.leaf,9,-10,6,3)+
          rect(dark,-12,-17,24,18)+rect(white,-10,-15,20,13)+rect('#894539',-9,-15,18,3)+
          rect('#ffd09b',-10,-5,20,3)+rect(t.ribbon,-4,-10,7,4)+rect(t.ribbon,-2,-6,3,2)+
          path(white,'M-4 -21V-25H-7V-30H-4V-34H-2V-29H-5V-26H-2V-21ZM4 -23V-27H6V-32H8V-26H6V-23Z'));
      const outer='M78 28H142V40H148V44H154V50H158V110H154V116H148V120H72V116H66V110H62V50H66V44H72V40H78Z';
      const inner='M81 31H139V43H146V47H151V53H155V108H151V113H145V117H75V113H69V108H65V53H69V47H74V43H81Z';
      const body=`<g fill-rule="evenodd">${path(dark,outer+inner)}</g>
        <g opacity=".72">${path(t.shade,inner)}</g>
        <g opacity=".61">${path(t.glass,'M83 42H137V46H143V50H148V55H151V105H147V109H73V105H69V55H73V50H77V46H83Z')}</g>
        <g opacity=".24">${path(white,'M72 74L96 50H107L72 85ZM74 89L113 50H117L74 93Z')}</g>`+
        rect(white,79,113,51,2);
      const lid=rect(dark,76,26,68,10)+rect(t.glass,79,28,62,5)+rect(white,83,28,15,3)+
        rect(dark,80,14,60,14)+rect('#cf7349',83,16,54,10)+rect('#f3a75f',83,16,54,5)+
        rect(dark,76,10,68,10)+rect('#ffc77d',79,12,62,5)+rect(white,83,12,29,2)+
        repeat(8,i=>rect(wood,86+6*i,21+i%2*2,3,2));
      const bow=rect(dark,78,36,64,7)+rect(t.ribbon,81,37,58,4)+
        at(132,39,path(dark,'M0 -4L10 -9H15V5H9L5 4L10 15H4L0 11L-4 17H-10L-6 4H-15V-9H-10Z')+
          path(t.ribbon,'M-2 -2L-11 -7H-13V2H-7L-2 0ZM2 -2L10 -7H13V3H10L2 0Z')+
          path(t.edge,'M-2 1L-7 14H-5L0 8L5 13H7L2 0Z')+rect(dark,-4,-4,8,8)+rect(gold,-2,-2,4,4));
      const spots=[[82,100,-12],[111,101,7],[137,99,-17],[97,89,10],[124,87,-11],[84,77,15],
        [112,75,-7],[138,74,8],[97,63,-13],[122,62,15],[83,54,7],[112,51,-5]];
      const ticket=(i)=>{
        const [x,y,angle]=spots[i], color=ticketColors[i%4];
        return `<g transform="translate(${x} ${y}) rotate(${angle})">${rect(dark,-12,-7,24,14)+rect(color,-10,-5,20,10)+
          rect(white,-10,-5,20,2)+rect(dark,-6,-1,11,1)+rect(dark,-6,2,7,1)}</g>`;
      };
      const shine=rect(white,72,54,4,20)+rect(white,73,77,3,4)+rect(white,76,50,6,4)+
        rect(white,146,79,3,19)+rect(white,141,102,5,3)+star(149,60,white)+star(69,91,white);
      return `<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="1100" height="660" viewBox="0 0 220 132" shape-rendering="crispEdges">
        ${sky+desk+plant+books}
        <g class="jar-bottle">${body}<g class="jar-slips">${repeat(count,ticket)}</g>${shine+bow}<g class="jar-lid">${lid}</g></g>
        <g class="jar-sparks">${star(57,53,gold)+star(162,68,white)+star(65,22,white)+star(156,27,gold)}</g>
      </svg>`;
    }

    function animate(selector, frames, duration, delay=0){
      const el = root.querySelector(selector);
      if(quiet() || !el.animate) return;
      el.getAnimations().forEach(a=>a.cancel());
      el.animate(frames,{duration,delay,fill:'backwards',easing:'ease-in-out'});
    }
    function showPick(){
      result.textContent = jar.pick || (jar.ideas.length>=2 ? 'Ready to draw' :
        jar.ideas.length ? 'Add one more idea' : 'Add two ideas to start');
      const selected=jar.ideas.indexOf(jar.pick);
      result.classList.toggle('drawn',selected>=0);
      result.style.setProperty('--slip',ticketColors[selected%4] || '');
      for(const [i,li] of Array.from(list.children).entries()) li.classList.toggle('drawn',i===selected);
      if(selected>=0) list.scrollTop=list.children[selected].offsetTop-12;
    }
    function paint(){
      get('jarTitle').textContent = jar.title;
      root.style.setProperty('--jar-ink',jar.palette.ink);
      root.style.setProperty('--jar-page',jar.palette.paper);
      art.innerHTML = scene(jar.palette,jar.ideas.length);
      showPick();
      changed();
    }
    function update(){
      list.replaceChildren();
      jar.ideas.forEach((idea,i)=>{
        const li = document.createElement('li');
        li.style.setProperty('--slip',ticketColors[i%4]);
        const slip = document.createElement('span');
        slip.dir='auto';
        slip.textContent=idea;
        li.append(slip);
        if(!locked){
          const remove=document.createElement('button');
          remove.type='button';
          remove.textContent='×';
          remove.setAttribute('aria-label','Remove '+idea);
          remove.onclick=()=>{
            jar.ideas.splice(i,1);
            jar.pick='';
            update();
            message.textContent='Idea removed.';
            (list.children[Math.min(i,list.children.length-1)]?.querySelector('button') || input).focus();
          };
          li.append(remove);
        }
        list.append(li);
      });
      get('jarCount').textContent=jar.ideas.length+' / 12 slips';
      get('jarHint').hidden=jar.ideas.length>0;
      get('jarEntry').hidden = locked;
      draw.hidden = locked;
      add.disabled = input.disabled = jar.ideas.length>=12;
      draw.disabled = jar.ideas.length<2 || !!input.value.trim();
      message.textContent=add.disabled && !locked?'Jar full. Remove a slip to make room.':'';
      paint();
    }
    if(!locked){
      function insert(){
        const text=input.value.trim();
        if(!text || jar.ideas.some(idea=>idea.toLowerCase()===text.toLowerCase())){
          message.textContent=text?'That slip is already inside. Write a different idea.':'Write an idea first.';
          input.focus(); return;
        }
        if(jar.ideas.length>=12) return;
        jar.ideas.push(text);
        input.value='';
        jar.pick='';
        update();
        list.scrollTop=list.scrollHeight;
        animate('.jar-slips g:last-child',[{translate:'0 -38px',opacity:0},{translate:'0 2px',opacity:1},{translate:'0 0'}],360);
        (input.disabled?draw:input).focus();
      }
      input.onkeydown=e=>{
        if(e.key==='Enter' && !e.isComposing){ e.preventDefault(); insert(); }
      };
      input.oninput=()=>{
        message.textContent=input.value.trim()?'Choose Add to put this idea in the jar.':'';
        draw.disabled=!!input.value.trim() || jar.ideas.length<2;
        changed();
      };
      add.onclick=insert;
      draw.onclick=()=>{
        if(jar.ideas.length<2) return;
        jar.pick=jar.ideas[Math.floor(Math.random()*jar.ideas.length)];
        showPick();
        animate('.jar-bottle',[0,-8,7,-6,5,-2,0].map(angle=>({transform:`rotate(${angle}deg)`})),520);
        animate('.jar-slips',[0,-10,0,-7,0].map(y=>({transform:`translateY(${y}px)`})),510);
        animate('.jar-lid',[{transform:'none'},{transform:'translateY(-9px) rotate(3deg)'},{transform:'none'}],370,220);
        animate('.jar-sparks',[{transform:'scale(.75)',opacity:0},{transform:'scale(1.16)',opacity:1},{transform:'scale(1)'}],450,300);
        animate('#jarResult',[{transform:'translateY(-20px) scale(.84)',opacity:0},{transform:'translateY(3px) scale(1.04)',opacity:1},{transform:'none'}],300,370);
        changed();
      };
    }
    update();
    return paint;
  }

  const widget = `<div id="jarPlay">
    <div class="jar-card">
      <strong id="jarTitle" dir="auto"></strong>
      <div id="jarArt"></div>
      <output id="jarResult" aria-live="polite" dir="auto"></output>
      <button type="button" id="jarDraw">Shake &amp; draw</button>
    </div>
    <div class="jar-notes">
      <div id="jarEntry">
        <label for="jarIdea">Write a slip</label>
        <div class="jar-row"><input type="text" id="jarIdea" autocomplete="off" maxlength="84" placeholder="Make a tiny kite">
          <button type="button" id="jarAdd">Add</button></div>
        <div id="jarMessage" role="status"></div>
      </div>
      <div id="jarCount" aria-live="polite"></div>
      <p id="jarHint">Try places to explore, things to build or games to play. Every slip has the same chance.</p>
      <ol id="jarList" aria-label="Ideas in the jar"></ol>
    </div>
  </div>`;
  // Shared widget styling is included in both the in-game preview and export.
  const widgetStyle = `
    #jarPlay{display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(min(100%,215px),1fr));align-items:start;color:#30243e;font:500 15px/1.4 system-ui,sans-serif;overflow-wrap:anywhere}
    #jarPlay *{box-sizing:border-box;min-width:0}
    #jarPlay [hidden]{display:none!important}
    #jarPlay .jar-card,#jarPlay .jar-notes{background:var(--jar-page);box-shadow:3px 3px #30243e;border:2px solid #30243e}
    #jarPlay .jar-card{text-align:center;padding-bottom:12px}
    #jarTitle{display:block;margin:12px 8px;color:var(--jar-ink);font:700 24px/1.08 Georgia,serif;letter-spacing:-.035em}
    #jarArt svg{display:block;width:100%;height:auto;border-block:2px solid #30243e}
    #jarArt g{transform-box:fill-box;transform-origin:center}
    #jarArt .jar-bottle{transform-origin:center bottom}
    #jarResult{display:block;padding:12px 8px;font-size:16px;font-weight:700}
    #jarResult.drawn{margin:10px;padding:8px;background:var(--slip);border:2px solid #30243e;box-shadow:2px 2px #30243e}
    #jarPlay button,#jarPlay input{border:2px solid #30243e;border-radius:0;min-height:44px;padding:6px 9px;font:inherit;font-weight:700;cursor:pointer;background:var(--jar-ink);color:white;box-shadow:2px 2px #30243e}
    #jarPlay button:disabled,#jarPlay input:disabled{cursor:default;color:#595261;background:#e0dae4;border-color:#81758c;box-shadow:none}
    #jarPlay button:enabled:active{transform:translate(2px,2px);box-shadow:none}
    #jarPlay :focus-visible{outline:3px dashed var(--jar-ink);outline-offset:3px}
    #jarPlay .jar-notes{padding:12px}
    #jarPlay .jar-row{display:flex;gap:8px;margin-top:6px}
    #jarPlay input{flex:1;width:0;font-size:16px;font-weight:400;color:#30243e;background:#fff;box-shadow:none;cursor:text}
    #jarPlay input::placeholder{color:#736775}
    #jarEntry label{font-size:14px;font-weight:700}
    #jarCount,#jarMessage{margin-top:9px;font-size:13px}
    #jarCount{color:var(--jar-ink);font-weight:700}
    #jarHint{margin:8px 0;font-size:14px;color:inherit}
    #jarList{position:relative;margin:0;padding:0;list-style:none;max-height:222px;overflow:auto}
    #jarList li{display:flex;align-items:center;gap:8px;border-top:1px dashed #30243e66;padding:4px}
    #jarList span{flex:1}
    #jarList li:before{content:'';flex:none;width:12px;height:8px;border:1px solid #30243e;background:var(--slip);transform:rotate(-8deg)}
    #jarList li.drawn{background:var(--slip);font-weight:700}
    #jarList li.drawn:before{background:#fffbe6}
    #jarList li.drawn button{color:#30243e}
    #jarList li:first-child{margin-top:6px}
    #jarList button{font-size:22px;line-height:1;flex:none;padding:0;min-width:44px;min-height:44px;background:transparent;box-shadow:none;border:0;color:var(--jar-ink)}
    #jarList button:focus-visible{outline-offset:-3px}
  `;
  function page(){
    // Embed only the public jar configuration as data. In particular, never
    // interpolate raw player text into a script, or include the evidence form.
    const data=JSON.stringify({title:jar.title,palette:jar.palette,ideas:jar.ideas,pick:''}).replace(/</g,'\\u003c');
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${esc(jar.title)}</title>
<style>
body{margin:0;min-height:100vh;min-height:100svh;display:grid;place-items:center;background:${jar.palette.sky} radial-gradient(#30243e28 1px,transparent 1px) 0 0/16px 16px}
main{width:min(calc(100% - 36px),740px);padding:32px 0}
h1,main>p{font:700 18px/1.45 system-ui,sans-serif;color:#30243e;background:${jar.palette.paper};width:fit-content;padding:6px 12px;border:2px solid;margin:0 auto 16px;text-align:center}
main>p{font-size:14px;font-weight:500;margin:20px auto 0}
${widgetStyle}
</style>
</head>
<body>
<main>
<h1>Pick your next idea</h1>
${widget}
<p>Add a slip or draw one at random. Your changes last until you reload.</p>
<noscript>Enable JavaScript to use the jar.</noscript>
</main>
<script>(${playJar.toString()})(document.getElementById('jarPlay'),${data});<\/script>
</body>
</html>`;
  }

  async function postcard(){
    const image=new Image();
    image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(find('#jarArt svg').outerHTML);
    const title=jar.title, pick=jar.pick, theme=jar.palette;
    await Promise.all([image.decode(),document.fonts.ready]);
    const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d');
    const heading='bold 75px Georgia,serif', body='600 46px Inter,sans-serif';
    function wrap(text,font){
      ctx.font=font;
      const lines=[];
      let line='';
      for(const word of text.split(/\s+/)){
        if(line && ctx.measureText(line+' '+word).width>1010){ lines.push(line); line=''; }
        if(line) line+=' ';
        for(const ch of word){
          if(ctx.measureText(line+ch).width>1010){ lines.push(line); line=''; }
          line+=ch;
        }
      }
      lines.push(line);
      return lines;
    }
    const name=wrap(title,heading), slip=wrap(pick,body);
    canvas.width=1124;
    canvas.height=844+name.length*88+slip.length*60;
    const fill=(color,x,y,w,h)=>{ ctx.fillStyle=color; ctx.fillRect(x,y,w,h); };
    const ink='#30243e';
    fill(ink,0,0,canvas.width,canvas.height);
    fill(theme.paper,12,12,1100,canvas.height-24);
    ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.font=heading; ctx.fillStyle=theme.ink;
    name.forEach((line,i)=>ctx.fillText(line,562,81+i*88));
    const y=66+name.length*88;
    fill(ink,0,y-8,1124,676);
    ctx.drawImage(image,12,y,1100,660);
    ctx.fillStyle=theme.ink;
    ctx.font='700 26px Inter,sans-serif';
    ctx.fillText('THE DRAW',562,y+714);
    ctx.font=body; ctx.fillStyle=ink;
    slip.forEach((line,i)=>ctx.fillText(line,562,y+770+i*60));
    return new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  }

  const form=ev.form, url=form.querySelector('#lnk'), studio=document.createElement('details');
  studio.id='jarStudio';
  studio.open=!!existing || !ev.value.trim();
  studio.innerHTML=`<summary>${ev.readOnly?'Your idea jar':'Make an idea jar'}</summary>
    <style>${widgetStyle}</style>
    <div class="jar-body">
      ${ev.readOnly?'':`<div class="jar-settings">
        <label class="f" for="jarName">Jar name<input id="jarName" type="text" maxlength="36" placeholder="Idea Jar" autocomplete="off"></label>
        <fieldset><legend>Color</legend>
          ${palettes.map((p,i)=>`<label><input type="radio" name="jarTheme" value="${i}"><span style="--swatch:${p.sky}">${p.name}</span></label>`).join('')}
        </fieldset>
      </div>`}
      ${widget}
      <div class="jar-files">
        <button type="button" class="btn" id="jarDownload" data-export>Save HTML</button>
        <button type="button" class="btn" id="jarCopy" data-export>Copy HTML</button>
        <button type="button" class="btn" id="jarSave" data-export>Save draw PNG</button>
      </div>
      <p class="note">The page includes your jar name and every slip. The PNG shows the name and your draw.</p>
      <p class="note" role="status" id="jarNotice"></p>
      <label class="f" id="jarManual" hidden>Page HTML to copy<textarea readonly spellcheck="false"></textarea></label>
      ${ev.readOnly?'':`<div class="jar-evidence">
        <p class="note" id="jarDraftNote" role="status"></p>
        <div class="row"><button type="button" class="btn tc" id="insertJar">Add to my work</button>
          <button type="button" class="btn" id="keepJarWork" hidden>Cancel</button></div>
        <p class="note">Saving a file doesn’t publish it. Test <b>index.html</b>, upload it to a web host, then paste the public page link below for Ada. You can also use a jar you built elsewhere.</p>
      </div>`}
    </div>`;
  (url || ev).closest('label').before(studio);
  const find=selector=>studio.querySelector(selector);
  const download=find('#jarDownload'), copy=find('#jarCopy'), png=find('#jarSave');
  const notice=find('#jarNotice'), manual=find('#jarManual'), source=manual.querySelector('textarea');
  const insert=find('#insertJar'), cancel=find('#keepJarWork'), hint=find('#jarDraftNote');
  const name=find('#jarName'), idea=find('#jarIdea');
  let confirming=false, revision=0;
  function updateInsert(){
    if(!insert) return;
    confirming=false;
    const ready=!!jar.pick && !idea.value.trim();
    const linked=ready && describe(jar)===ev.value.trim();
    studio.toggleAttribute('data-linked',linked);
    insert.disabled=!ready || linked;
    insert.textContent=linked?'Added to my work':'Add to my work';
    cancel.hidden=true;
    hint.textContent=linked?'Your work below matches this draw.':
      'To keep your jar in this draft, draw an idea and add it to your work before leaving.';
  }
  function changed(){
    studio.querySelector('.pin-print')?.remove();
    revision++;
    download.disabled=copy.disabled=jar.ideas.length<2 || !!idea.value.trim();
    png.disabled=!jar.pick || !!idea.value.trim();
    manual.hidden=true;
    source.value=notice.textContent='';
    updateInsert();
  }
  let paint=playJar(find('#jarPlay'),jar,changed,ev.readOnly,motionOff);
  if(!ev.readOnly){
    if(url) url.labels[0].firstChild.textContent='Link to your published jar page';
    name.value=existing?.title || '';
    name.oninput=()=>{ jar.title=name.value.trim() || 'Idea Jar'; paint(); };
    name.onkeydown=e=>{ if(e.key==='Enter' && !e.isComposing){ e.preventDefault(); idea.focus(); } };
    for(const radio of studio.querySelectorAll('[name=jarTheme]')){
      radio.checked=palettes[Number(radio.value)]===jar.palette;
      radio.onchange=()=>{ jar.palette=palettes[Number(radio.value)]; paint(); };
    }
    ev.addEventListener('input',updateInsert);
    cancel.onclick=()=>{ updateInsert(); insert.focus(); };
    insert.onclick=()=>{
      if(!jar.pick || idea.value.trim()) return;
      const evidence=describe(jar);
      if(Handoff.decode(evidence)){
        hint.textContent='Remove the handoff code from your jar before adding it to your work.';
        return;
      }
      if(!confirming){
        confirming=true;
        hint.textContent=ev.value?'Replace your current work and its draft with this jar and draw?':
          'Add the jar name, all your ideas and this draw to your work below?';
        insert.textContent=ev.value?'Yes, replace':'Yes, add';
        cancel.hidden=false;
        return;
      }
      ev.value=evidence;
      ev.dispatchEvent(new Event('input',{bubbles:true}));
      studio.open=false;
      (url && !url.value?url:ev).focus();
    };
    const discard=form.querySelector('#discardDraft');
    discard?.addEventListener('click',()=>{
      if(!discard.hidden || ev.value || url?.value) return;
      Object.assign(jar,{title:'Idea Jar',palette:palettes[0],ideas:[],pick:''});
      name.value=idea.value='';
      find('[name=jarTheme]').checked=true;
      paint=playJar(find('#jarPlay'),jar,changed,false,motionOff);
    });
  }

  if(!ev.readOnly) watchStudio(ev,'your idea jar',()=>[jar,idea.value],()=>studio.hasAttribute('data-linked'));
  async function save(button){
    const turn=revision, picture=button===png;
    button.disabled=true;
    notice.textContent=picture?'Drawing your card…':'Building your page…';
    try{
      const data=picture?await postcard():new Blob([page()],{type:'text/html;charset=utf-8'});
      if(turn!==revision || !studio.isConnected || S.sample) return;
      await saveStudioImage(data,picture?'builder-quest-jar.png':'index.html');
      if(turn===revision) notice.textContent=picture?'Draw card ready.':'Page ready. Open index.html in a browser to try it.';
    }catch(error){
      if(turn===revision) notice.textContent=['dismissed','cancelled'].includes(error?.code)?'Save canceled.':
        picture?'Couldn’t save your draw. Please try again.':'Couldn’t save your page. Try Copy HTML instead.';
    }finally{
      if(turn===revision) button.disabled=false;
    }
  }
  download.onclick=()=>save(download);
  png.onclick=()=>save(png);
  copy.onclick=async ()=>{
    const html=page(), turn=revision;
    try{
      await navigator.clipboard.writeText(html);
      if(turn===revision) notice.textContent='HTML copied. Save it as index.html to try your page.';
    }catch{
      if(turn!==revision || !studio.isConnected || S.sample) return;
      manual.hidden=false;
      source.disabled=false; source.value=html; source.focus(); source.select();
      notice.textContent='Copy the selected HTML, then save it as index.html.';
    }
  };
}
