// A tiny branching game. The preview and offline export run the exact same
// renderer. Only our own SVG goes through innerHTML. Story text is always text.
const Playhouse=(()=>{
  const settings={forest:'Lantern wood',harbor:'Sky harbor',summit:'Star tower',market:'Festival street',library:'Moon library'};
  const places=Object.keys(settings);
  const emotions=['Neutral','Love','Surprise','Question','Delight','Worry'];
  // Only trusted glyphs enter the little reaction bubble.
  const glyphs=[
    '', 'M2 3h4v2h2V3h4v2h2v5h-2v2h-2v2H8v2H6v-2H4v-2H2v-2H0V5h2Z',
    'M5 1h4v9H5zM5 12h4v4H5z',
    'M3 1h8v2h2v5h-2v2H9v1H5V8h2V6h3V4H4v2H1V3h2zM5 13h4v3H5z',
    'M6 0h2v4h2v2h4v3h-4v2H8v4H6v-4H4V9H0V6h4V4h2z',
    'M6 0h2v3h2v3h2v3h2v5h-2v2H2v-2H0V9h2V6h2V3h2z'
  ];
  const glyph=n=>n?'<svg viewBox="0 0 22 24" shape-rendering="crispEdges"><path fill="'+['','#da2f57','#c83921','#51338f','#ea8510','#1c70be'][n]+'" d="'+glyphs[n]+'" transform="translate(4 4)"/></svg>':'';
  const template=()=>({
    title:'The last light',hero:'Scout',friend:-1,scenes:{
      '':{place:'market',voice:1,emotion:3,line:'The festival starts in ten minutes and the stars are still asleep. I found one in a teacup. Can we get it back into the sky?',a:'Climb the star tower',b:'Borrow a flying boat'},
      a:{place:'summit',voice:0,emotion:5,line:'We’re above the clouds, but the star is too shy to jump. From here it looks about the size of a pea.',a:'Sing to it',b:'Jump with it'},
      aa:{place:'forest',voice:2,line:'A little hum travels through the trees. One by one the fireflies answer. The star moves into the woods and the festival follows.'},
      ab:{place:'summit',voice:1,emotion:4,line:'You’re flying! Look down. Every little light on that street is someone holding up a teacup to catch us.'},
      b:{place:'harbor',voice:2,line:'The captain needs a compass. You set the star on the bow. On the way up it finds its family and the whole fleet follows them home.'}
    }
  });
  const empty=place=>({place,voice:2,line:''});
  const blank=()=>({title:'',hero:'Scout',friend:-1,scenes:{
    '':{...empty('forest'),a:'',b:''},a:empty('library'),b:empty('harbor')
  }});
  const titleFor=path=>!path?'Opening':path.toUpperCase().split('').join(' → ');
  const paths=book=>Object.keys(book.scenes).sort();
  const branches=scene=>Object.hasOwn(scene,'a');
  function restore(data){
    // Only accept the paths our two-decision tree can reach.
    const book=blank();
    function take(path){
      const item=data?.scenes?.[path], cut=(v,n)=>typeof v==='string'?v.slice(0,n):'';
      const place=places.includes(item?.place)?item.place:'forest';
      const scene={place,line:cut(item?.line,240),voice:[0,1,2].includes(item?.voice)?item.voice:2};
      scene.emotion=Number.isInteger(item?.emotion)&&emotions[item.emotion]?item.emotion:0;
      book.scenes[path]=scene;
      if(!path || path.length===1 && typeof item?.a==='string'){
        for(const k of ['a','b']){scene[k]=cut(item?.[k],48);take(path+k)}
      }
    }
    take('');
    if(typeof data?.title==='string')book.title=data.title.slice(0,48);
    if(typeof data?.hero==='string')book.hero=data.hero.slice(0,20);
    if(Number.isInteger(data?.friend))book.friend=data.friend;
    return book;
  }
  // This CSS also travels in the exported page without game skins or fonts.
  const filmCSS=`
.bq-film{font:16px/1.45 system-ui,sans-serif;background:#251e39;color:#fff4d9;border:3px solid #251e39;text-align:left;overflow-wrap:anywhere;min-width:0;isolation:isolate}
.bq-film *{box-sizing:border-box}
.bq-film .reel{position:relative;aspect-ratio:2;overflow:hidden;background:#302448;isolation:isolate;container-type:inline-size}
.bq-film .set,.bq-film .set>svg,.bq-film .performer svg{display:block;width:100%;height:100%}
.bq-film .performer{position:absolute;bottom:10.94%;width:13.4%;height:31.25%;left:25.6%;transform-origin:50% 95%}
.bq-film .performer.second{left:61%}
.bq-film .performer.cat{width:11.8%;height:23.6%;left:61.8%}
.bq-film .performer:before{content:"";position:absolute;bottom:-4%;width:96%;height:14%;background:#170f36a3;border-radius:50%;z-index:-1}
.bq-film .bubble{position:absolute;width:45%;aspect-ratio:1;bottom:110%;left:27.5%;background:#fffae0;box-shadow:0 0 0 2px #2d1a3e,0 3px 0 2px #2d1a3e}
.bq-film .cat .bubble{width:52%}
.bq-film .bubble:after{content:"";position:absolute;top:97%;left:37%;width:26%;height:18%;background:#fffae0;box-shadow:0 2px #2d1a3e}
.bq-film .performer.talking:not(:has(.bubble)):after{content:"";position:absolute;bottom:107%;left:41%;width:18%;aspect-ratio:1;background:#ffe476;transform:rotate(45deg);box-shadow:0 0 0 2px #251e39,0 0 10px #fff4bb}
.bq-film .film-strip,.bq-film .film-tags{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.bq-film .film-strip{padding:9px 14px}
.bq-film .film-strip strong{font:700 18px var(--f-display,monospace);color:#fff3c1;flex:1}
.bq-film .film-strip button,.bq-film .film-tags{font:600 13px/1.25 system-ui,sans-serif}
.bq-film button{cursor:pointer;background:transparent;border:1px solid #a59dc1;color:inherit;font:inherit;padding:7px 9px}
.bq-film button:focus-visible{outline:3px solid #56ead2;outline-offset:3px}
.bq-film button:hover{filter:brightness(1.12)}
.bq-film .film-body{padding:14px 16px 17px}
.bq-film .film-tags,.bq-film .film-tags b{color:#fbd878}
.bq-film .film-tags span{color:#cfc8fa}
.bq-film .scene-text{font:500 clamp(16px,1.4vw,19px)/1.45 system-ui,sans-serif;margin:9px 0 15px;color:#fffaf0;white-space:pre-wrap}
.bq-film .film-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.bq-film .film-actions button{background:#ffdd70;color:#251e39;border:2px solid #161328;box-shadow:0 3px #a96c49;padding:10px;font:700 16px/1.3 system-ui,sans-serif;min-height:46px;text-align:left}
.bq-film .film-actions button+button{background:#91efd5;box-shadow:0 3px #48878e}
.bq-film .film-complete{color:#a8ffe9;font-weight:700;margin:0 0 12px}
@media(max-width:490px){
 .bq-film .film-actions{grid-template-columns:1fr}
 .bq-film .film-body{padding:11px}
 .bq-film .film-strip strong{flex-basis:100%}
}
@media(prefers-reduced-motion:no-preference){
 :root:not(.quiet-town) .bq-film:not(.still) .set{animation:bq-arrive .35s ease-out}
 :root:not(.quiet-town) .bq-film:not(.still) .stage-glint{animation:bq-glint 2s ease-in-out infinite alternate}
 :root:not(.quiet-town) .bq-film:not(.still) .stage-float{animation:bq-float 2.5s ease-in-out infinite alternate}
 :root:not(.quiet-town) .bq-film:not(.still) .stage-swing{animation:bq-swing 2.8s ease-in-out infinite alternate;transform-box:fill-box;transform-origin:top center}
 :root:not(.quiet-town) .bq-film:not(.still) .stage-drift{animation:bq-drift 14s ease-in-out infinite alternate}
 :root:not(.quiet-town) .bq-film:not(.still) .bubble{animation:bq-react .35s ease-out,bq-bob 2s .35s infinite alternate}
 :root:not(.quiet-town) .bq-film:not(.still) .performer>svg{transform-origin:bottom center;animation:bq-breathe 2s ease-in-out infinite alternate}
 :root:not(.quiet-town) .bq-film:not(.still) .second>svg{animation-delay:-1.4s}
 :root:not(.quiet-town) .bq-film:not(.still) .talking{animation:bq-speak .36s ease-out}
}
.bq-film.still *{animation:none!important}
@keyframes bq-react{0%{scale:0}67%{scale:1.15}}
@keyframes bq-bob{to{translate:0 -8%}}
@keyframes bq-breathe{to{scale:1 .974}}
@keyframes bq-arrive{from{opacity:.4;scale:1.04}}
@keyframes bq-glint{from{opacity:.38}to{opacity:1}}
@keyframes bq-float{to{translate:0 -3px}}
@keyframes bq-swing{from{rotate:-4deg}to{rotate:4deg}}
@keyframes bq-drift{from{translate:-5px 0}to{translate:5px 0}}
@keyframes bq-speak{45%{translate:0 -7%;scale:1.04}}
`;
  function project(root,film,start='',editing=false){
    root.className='bq-film';
    root.innerHTML='<div class="film-strip"><strong></strong></div><div class="reel" aria-hidden="true"></div><div class="film-body" tabindex="-1"><div class="film-tags"><b></b><span></span></div><p class="scene-text" dir="auto"></p><div class="film-actions"></div></div>';
    const find=s=>root.querySelector(s), ends=new Set();
    const branch=s=>Object.prototype.hasOwnProperty.call(s,'a');
    const count=Object.values(film.scenes).filter(s=>!branch(s)).length;
    const strip=find('.film-strip'), actions=find('.film-actions'), box=find('.film-body');
    const button=(into,label,doIt)=>{
      const el=document.createElement('button');el.type='button';el.textContent=label;
      el.onclick=doIt;into.append(el);return el;
    };
    let current=start;
    find('strong').textContent=film.title||'Untitled adventure';
    if(!editing){
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches && !document.documentElement.classList.contains('quiet-town')){
        const toggle=button(strip,'Pause motion',()=>{
          toggle.textContent=root.classList.toggle('still')?'Play motion':'Pause motion';
        });
      }
      button(strip,'Restart',()=>play(''));
    }
    function play(path,focus=true){
      current=path;
      const scene=film.scenes[path], finale=!branch(scene);
      if(finale)ends.add(path);
      const stage=find('.reel');
      const reaction=film.reactions[scene.emotion];
      stage.innerHTML='<div class="set">'+film.sets[scene.place]+'</div>'+
        film.actors.map((actor,i)=>'<div class="performer'+(i?' second':'')+(actor.cat?' cat':'')+(scene.voice===i?' talking':'')+'">'+actor.art+
          (scene.voice===i&&reaction?'<div class="bubble">'+reaction+'</div>':'')+'</div>').join('');
      find('.film-tags b').textContent=film.actors[scene.voice]?.name||'Narrator';
      if(reaction&&scene.voice!==2)find('.film-tags b').setAttribute('aria-label',find('.film-tags b').textContent+', '+film.feelings[scene.emotion]);
      else find('.film-tags b').removeAttribute('aria-label');
      find('.film-tags span').textContent=film.names[scene.place]+(finale?' · Ending':'');
      find('.scene-text').textContent=scene.line||'…';
      actions.replaceChildren();
      find('.film-complete')?.remove();
      if(!editing){
        if(finale){
          const done=document.createElement('div');done.className='film-complete';
          done.textContent=(ends.size===count?'Every ending found!':'The end')+' · '+ends.size+' / '+count;
          actions.before(done);
        }
        button(actions,finale?'Play again':scene.a,()=>play(finale?'':path+'a'));
        if(!finale)button(actions,scene.b,()=>play(path+'b'));
        else if(path.length>1)button(actions,'Try the last choice again',()=>play(path.slice(0,-1)));
      }
      if(focus){
        box.focus({preventScroll:true});
        if(root.getBoundingClientRect().top<0||actions.getBoundingClientRect().bottom>innerHeight)
          root.scrollIntoView({block:root.offsetHeight>innerHeight?'end':'start'});
      }
    }
    play(current,false);
  }
  function page(film){
    const data=JSON.stringify(film).replace(/</g,'\\u003c');
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${esc(film.title)}</title><style>body{margin:0;min-height:100vh;background:radial-gradient(ellipse at 50% 18%,#513779,#151328 80%);display:grid;place-items:center}main{width:min(830px,95vw);margin:4vh auto;box-shadow:0 12px 40px #0b091966}${filmCSS}</style></head>
<body><main aria-label="Interactive story"></main><script>(${project.toString()})(document.querySelector('main'),${data});<\/script></body></html>`;
  }
  const owner=()=>S.uid&&!S.live?null:draftKey('playhouse');
  let session;
  function open(){
    const key=owner();
    if(!key){toast('Wait for your town to load.');return}
    if(document.querySelector('#playhouse'))return;
    if(session?.key!==key){
      let source=null,data;
      try{source=localStorage.getItem(key);data=JSON.parse(source)}catch{}
      session={key,source,book:data?restore(data):template(),changed:!!data};
    }
    const panel=document.createElement('dialog');
    panel.id='playhouse';panel.setAttribute('aria-labelledby','showTitle');
    const crew=Wardrobe.party().slice(1);
    const sets={}, actors=new Map([[-1,{cat:true,name:'Miso',art:misoArt(HomeRoom.coat())}]]);
    for(const p of crew)actors.set(p.i,{name:Wardrobe.names[p.i],art:Wardrobe.figure(p.look)});
    const heroArt=Wardrobe.figure(Wardrobe.party()[0].look);
    let book=session.book, path='', playing=false;
    if(!actors.has(book.friend))book.friend=-1;
    function film(all=false){
      const scenes=all?book.scenes:{[path]:book.scenes[path]};
      const art={};
      for(const {place} of Object.values(scenes))art[place]=sets[place]??=stageArt(place);
      return {title:book.title,scenes,sets:art,names:settings,reactions:glyphs.map((_,i)=>glyph(i)),feelings:emotions,actors:[{art:heroArt,name:book.hero||'Hero'},actors.get(book.friend)]};
    }
    panel.innerHTML=`<style>${filmCSS}</style><div class="dlg">
      <div class="dlg-h"><div><p class="eyebrow">Playhouse</p><h2 id="showTitle">Make a game</h2></div>
        <button id="playEdit" class="btn cta" hidden type="button">Edit game</button>
        <button class="x" type="button" aria-label="Close playhouse">✕</button></div>
      <div id="playLead">Write two choices and give each a different ending. Play your game or download it as a single web page.</div>
      <div id="playLayout"><div class="film-view">
        <div id="playScreen"></div>
        <div class="play-cast">
          <label>Game title<input id="playName" maxlength="48" autocomplete="off" placeholder="Name your adventure"></label>
          <label>Hero’s name<input id="playHero" maxlength="20" placeholder="Hero" autocomplete="off"></label>
          <label>Co-star<select id="playGuest">${[...actors].map(([n,p])=>'<option value="'+n+'">'+esc(p.name)+'</option>').join('')}</select></label>
        </div>
      </div>
      <div id="playScript">
        <div class="scene-tabs" role="group" aria-label="Story paths"></div>
        <div class="play-fields">
          <label>Setting<select id="playPlace">${places.map(k=>'<option value="'+k+'">'+settings[k]+'</option>').join('')}</select></label>
          <label>Speaker<select id="playWho"><option value="0">Hero</option><option value="1">Co-star</option><option value="2">Narrator</option></select></label>
        </div>
        <label id="playEmoteLabel">Reaction<select id="playEmote">${emotions.map((name,i)=>'<option value="'+i+'">'+name+'</option>').join('')}</select></label>
        <label><span id="playSceneName"></span><textarea id="playLine" rows="4" maxlength="240" placeholder="What happens here?"></textarea></label>
        <div id="playChoices">${['a','b'].map(k=>`<label>Choice ${k.toUpperCase()}<span class="choice-row"><input id="pick${k}" maxlength="48" autocomplete="off" placeholder="An action"><button type="button" class="pick" data-follow="${k}">Write →</button></span></label>`).join('')}</div>
        <div class="row"><button id="playParent" type="button" class="pick">← Back a scene</button><button id="playFork" type="button" class="pick"></button></div>
        <div id="playMissing" class="note"></div>
        <div class="row"><button id="playTest" class="btn cta" type="button">Play game</button>
          <button id="playSave" class="btn" type="button">Download HTML</button></div>
      </div></div>
      <div id="playFoot">
        <div class="row"><label><input type="checkbox" id="playRemember"> Keep draft in this browser</label>
          <button type="button" class="pick" id="playBlank">Blank story</button>
          <button type="button" class="pick" id="playStarter">Load example</button></div>
        <p class="note" id="playPrivacy"></p>
        <details class="play-file"><summary>Save or open an editable project</summary>
          <p class="note">A project saves your script and casting choices, even if it’s unfinished. It uses your current outfits when you reopen it. Everyone with the file can read the whole story.</p>
          <div class="row"><button type="button" class="btn" id="playProject">Save project</button>
          <button type="button" class="btn" id="playLoad">Open project</button>
          <input id="playFile" type="file" hidden accept=".json,application/json"></div></details>
        <p class="note">Your file includes the whole story and the two character looks. Nothing is published. Making this game earns no XP.</p>
      </div><span id="playNotice" class="note" role="status"></span></div>`;
    document.body.append(panel);
    const $=s=>panel.querySelector(s), screen=$('#playScreen'), notice=$('#playNotice'), remember=$('#playRemember');
    const active=()=>panel.open&&owner()===key;
    const current=()=>book.scenes[path];
    const valid=s=>s?.line.trim()&&(!branches(s)||s.a.trim()&&s.b.trim()&&s.a.trim()!==s.b.trim());
    function check(){
      const unfinished=paths(book).find(p=>!valid(book.scenes[p]));
      const missing=!book.title.trim()?'Give your game a title.':unfinished!==undefined?
        'Finish '+titleFor(unfinished)+(branches(book.scenes[unfinished])?' with a scene and two different choices.':' with an ending.'):'';
      $('#playMissing').textContent=missing;
      $('#playSave').disabled=$('#playTest').disabled=!!missing;
      for(const tab of panel.querySelectorAll('[data-scene]')){
        const complete=!!valid(book.scenes[tab.dataset.scene]);
        tab.classList.toggle('unwritten',!complete);
        tab.setAttribute('aria-label',titleFor(tab.dataset.scene)+(complete?'':' · unfinished'));
      }
      return !missing;
    }
    function privacy(){
      $('#playPrivacy').textContent=remember.checked?
        'Anyone using this browser profile can see the draft. Uncheck to remove the saved copy.':
        'This tab only. Reloading closes unsaved work.';
    }
    remember.checked=!!session.source;
    function store(){
      if(!active())return;
      notice.textContent='';
      privacy();
      if(!remember.checked&&!session.source)return;
      try{
        if(session.source!==localStorage.getItem(key)){
          notice.textContent='The saved draft changed in another tab. Download a copy before reloading.';return;
        }
        const source=remember.checked?JSON.stringify(book):null;
        if(source)localStorage.setItem(key,source);
        else localStorage.removeItem(key);
        session.source=source;
      }catch{
        remember.checked=!!session.source;
        privacy();
        notice.textContent='Browser storage could not be updated. Keep a separate copy.';
      }
    }
    remember.onchange=store;
    function preview(){
      project(screen,film(),path,true);
      check();
    }
    function update(){
      session.changed=true;
      session.book=book;
      store();
      check();
    }
    function viewScene(next,focus=false){
      path=next;
      const scene=current(), fork=branches(scene);
      $('.scene-tabs').replaceChildren();
      for(const p of paths(book)){
        const button=document.createElement('button');button.type='button';
        button.className='pick';button.dataset.scene=p;
        button.setAttribute('aria-pressed',p===path);
        button.textContent=titleFor(p);
        button.onclick=()=>{viewScene(p);panel.querySelector('[data-scene="'+p+'"]').focus()};
        $('.scene-tabs').append(button);
      }
      $('#playName').value=book.title;$('#playHero').value=book.hero;$('#playGuest').value=book.friend;
      $('#playPlace').value=scene.place;$('#playWho').value=scene.voice;
      $('#playEmote').value=scene.emotion||0;$('#playEmoteLabel').hidden=scene.voice===2;
      $('#playLine').value=scene.line;
      $('#playSceneName').textContent=path?(fork?'Scene':'Ending')+' · '+titleFor(path):'Opening scene';
      $('#playChoices').hidden=!fork;
      for(const k of ['a','b']){
        $('#pick'+k).value=scene[k]||'';
        const btn=$('[data-follow="'+k+'"]');
        btn.textContent=book.scenes[path+k]?.line?.trim()?'Visit →':'Write →';
        btn.setAttribute('aria-label','Go to '+titleFor(path+k));
      }
      $('#playFork').hidden=path.length!==1;
      $('#playFork').textContent=fork?'Remove this fork':'Split into two endings';
      $('#playParent').hidden=!path;
      preview();
      if(focus)$('#playLine').focus();
    }
    function mode(play){
      playing=play;
      panel.classList.toggle('watching',play);
      for(const s of ['#playLead','.play-cast','#playScript','#playFoot'])$(s).hidden=play;
      $('#playEdit').hidden=!play;
      $('#showTitle').textContent=play?'Play game':'Make a game';
      notice.textContent='';
      if(play)project(screen,film(true));
      else viewScene(path);
      panel.scrollTop=0;
    }
    function reset(example){
      if(session.changed&&!confirm('Replace all scenes and choices in this game?'))return;
      book=example?template():blank();
      session.changed=!example;
      session.book=book;
      store();viewScene('');
      $('#playName').focus();
    }
    $('#playBlank').onclick=()=>reset(false);
    $('#playStarter').onclick=()=>reset(true);
    $('#playEdit').onclick=()=>{mode(false);$('#playName').focus({preventScroll:true})};
    $('#playTest').onclick=()=>{if(check()){mode(true);screen.querySelector('.film-body').focus({preventScroll:true})}};
    $('#playParent').onclick=()=>viewScene(path.slice(0,-1),true);
    $('#playFork').onclick=()=>{
      if(path.length!==1)return;
      const scene=current();
      if(branches(scene)){
        if(!confirm('Remove both endings under this scene? Its current text becomes the ending.'))return;
        for(const k of ['a','b']){delete scene[k];delete book.scenes[path+k]}
      }else{
        scene.a=scene.b='';
        book.scenes[path+'a']=empty(scene.place);book.scenes[path+'b']=empty('summit');
      }
      viewScene(path);update();
      $(branches(scene)?'#picka':'#playLine').focus();
    };
    for(const k of ['a','b']){
      $('[data-follow="'+k+'"]').onclick=()=>viewScene(path+k,true);
      $('#pick'+k).oninput=e=>{current()[k]=e.target.value;update()};
    }
    $('#playName').oninput=e=>{book.title=e.target.value;screen.querySelector('strong').textContent=book.title||'Untitled adventure';update()};
    $('#playHero').oninput=e=>{
      book.hero=e.target.value;
      if(current().voice===0)screen.querySelector('.film-tags b').textContent=book.hero||'Hero';
      update();
    };
    $('#playGuest').onchange=e=>{book.friend=Number(e.target.value);update();preview()};
    $('#playPlace').onchange=e=>{current().place=e.target.value;update();preview()};
    $('#playWho').onchange=e=>{current().voice=Number(e.target.value);$('#playEmoteLabel').hidden=current().voice===2;update();preview()};
    $('#playEmote').onchange=e=>{current().emotion=Number(e.target.value);update();preview()};
    $('#playLine').oninput=e=>{current().line=e.target.value;screen.querySelector('.scene-text').textContent=current().line||'…';update()};
    $('#playProject').onclick=async()=>{
      if(!active())return;
      try{
        const json=JSON.stringify({format:'builder-quest-playhouse-v1',book});
        await saveStudioImage(new Blob([json],{type:'application/json'}),'adventure.json',false);
        notice.textContent='Project saved. Use Open project to edit this version again.';
      }catch{notice.textContent='Couldn’t save the project. Your scenes are still here.'}
    };
    $('#playLoad').onclick=()=>$('#playFile').click();
    $('#playFile').onchange=async e=>{
      const file=e.target.files[0];
      e.target.value='';
      if(!file)return;
      try{
        if(file.size>65536)throw Error();
        const project=JSON.parse(await file.text());
        if(project.format!=='builder-quest-playhouse-v1'||typeof project.book?.scenes?.['']?.line!=='string')throw Error();
        const next=restore(project.book);
        const substitute=!actors.has(next.friend);
        if(substitute)next.friend=-1;
        if(!active()||!confirm('Open “'+(next.title||'Untitled')+'” and replace this game?'+
          (remember.checked?' This also replaces the draft saved in this browser.':'')))return;
        book=next;session.book=book;session.changed=true;
        viewScene('');update();
        if(!notice.textContent)notice.textContent=substitute?'Opened with Miso. The original co-star hasn’t joined your party yet.':'Project opened.';
      }catch{notice.textContent='Choose a Playhouse project (.json). Your current game hasn’t changed.'}
    };
    $('#playSave').onclick=async()=>{
      if(!active()||!check())return;
      try{
        await saveStudioImage(new Blob([page(film(true))],{type:'text/html;charset=utf-8'}),'index.html',false);
        notice.textContent='Open index.html in a browser to play. Both the game and its artwork work offline.';
      }catch{notice.textContent='Couldn’t download the game. Your scenes are still here.'}
    };
    $('.x').onclick=()=>panel.close();
    panel.oncancel=e=>{
      if(playing){e.preventDefault();$('#playEdit').click()}
    };
    panel.onclose=()=>panel.remove();
    camera.close();
    panel.showModal();
    privacy();mode(!session.changed);
  }
  return {open};
})();
