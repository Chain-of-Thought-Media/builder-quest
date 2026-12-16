// Four original cookbook illustrations. Draw the plate once per selection,
// then use the same image for the print, editor and offline page.
const recipeStyles=[
  ['Vine tomatoes','#a73327','#fff8e9','#f8e1c9'],
  ['Lemon grove','#266150','#fffbee','#e2efce'],
  ['Sourdough','#914722','#fff4dc','#f9dfba'],
  ['Berry pie','#8d304f','#fff7ea','#f6dece']
];
function recipePlate(style,scale=2){
  const canvas=document.createElement('canvas');
  canvas.width=360*scale; canvas.height=300*scale;
  const c=canvas.getContext('2d');
  c.scale(scale,scale);
  c.lineJoin=c.lineCap='round';
  let seed=735;
  const rand=()=>(seed=seed*16807%2147483647)/2147483647;
  function at(x,y,a,fn,k=1){
    c.save();c.translate(x,y);c.rotate(a);c.scale(k,k);fn();c.restore();
  }
  function oval(x,y,rx,ry,color,angle=0){
    c.beginPath();c.ellipse(x,y,rx,ry,angle,0,Math.PI*2);c.fillStyle=color;c.fill();
  }
  function paint(d,color){
    c.fillStyle=color;c.fill(new Path2D(d));
  }
  function stroke(d,color,width=2){
    c.strokeStyle=color;c.lineWidth=width;c.stroke(new Path2D(d));
  }
  function tone(radius,...colors){
    const g=c.createRadialGradient(-radius*.36,-radius*.41,1,0,0,radius);
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));return g;
  }
  function speckle(radius,color,count=130){
    for(let i=0;i<count;i++){
      const a=rand()*Math.PI*2, d=radius*Math.sqrt(rand());
      oval(Math.cos(a)*d,Math.sin(a)*d,.4+rand()*1.1,.4+rand()*.8,color);
    }
  }
  function leaf(x,y,angle,k){
    at(x,y,angle,()=>{
      paint('M0 0Q10 -36 82 -9Q51 27 0 0','#376a48');
      paint('M0 0Q16 -32 82 -9Q39 -11 0 0','#729848');
      stroke('M-8 3Q27 -8 70 -8M21 -3L34 -13M31 -5L47 5M45 -7L57 -12','#bbcd74',1.4);
    },k);
  }
  function sprig(x,y,angle,k=1){
    at(x,y,angle,()=>{
      stroke('M0 0Q32 -10 100 0','#375c42',2.6);
      for(let i=0;i<5;i++){
        const x=i*16+6, y=i===0?-2:-4;
        oval(x+10,y-6,15-i,3.6,'#51834a',-.75);
        oval(x+13,y+7,15-i,3.5,'#296047',.63);
      }
      oval(95,-1,14,3,'#4b793f',.1);
    },k);
  }
  function bloom(x,y,k){
    at(x,y,.2,()=>{
      for(let i=0;i<5;i++)at(0,0,i*Math.PI*.4,()=>{
        oval(10,0,13,7,'#e8c891');oval(9,0,12,6,'#fffef5');
      });
      oval(0,0,5,5,'#eba026');
      for(let i=0;i<8;i++)oval(Math.cos(i)*6,Math.sin(i)*6,1.5,1.4,'#f8bc30');
    },k);
  }
  oval(182,241,141,22,'#9146291c');
  oval(186,237,119,18,'#91532925');
  if(style===0){
    function tomato(x,y,k,angle){
      at(x,y,angle,()=>{
        const shape='M0 -57C-51 -86 -93 -45 -83 13C-79 68 -15 86 1 78C55 85 91 39 83 -12C77 -66 41 -74 0 -57';
        paint(shape,tone(92,'#ff9d5f','#fa532d','#d72921','#8b1624'));
        stroke(shape,'#95372c',2);
        stroke('M-39 -39Q-80 -17 -62 27M-26 -49Q-43 -34 -42 -20','#ffb379',4);
        stroke('M4 -26Q28 -9 11 60M50 -40Q83 12 42 50','#a126222f',6);
        speckle(68,'#ffbe804d');
        oval(-53,-29,11,4,'#ffdcc4',-.75);
        oval(-63,-16,3,3,'#fff0c4');
        paint('M0 -45Q-20 -60 -50 -40Q-24 -47 -16 -40L-38 -19Q-7 -30 0 -36Q11 -34 22 -10L14 -36Q22 -32 50 -33L17 -45Q19 -54 38 -56Q18 -63 0 -45','#28533a');
        stroke('M1 -43Q-10 -50 7 -68','#39663d',9);
        stroke('M-2 -44Q-9 -52 5 -67','#8aa741',3);
        stroke('M-34 -42L-16 -45M2 -40L12 -32','#a2bb4e',2);
      },k);
    }
    leaf(155,97,-2.8,1.55);leaf(180,96,-1.77,1.06);leaf(224,128,-.79,1.29);
    tomato(222,143,1.03,.32);tomato(120,184,.94,-.35);tomato(253,223,.51,-.28);
    sprig(212,235,-.49,.95);bloom(198,235,.77);
  }else if(style===1){
    function lemon(x,y,a,k){
      at(x,y,a,()=>{
        const shape='M-95 -7Q-83 -8 -75 -25C-50 -77 41 -80 76 -27Q84 -13 99 -5L100 5Q86 6 80 19C52 73 -50 82 -79 21Q-84 9 -95 6Z';
        paint(shape,tone(91,'#fff89c','#ffdc34','#ffb113','#db7208'));stroke(shape,'#c28a16');
        c.save();c.clip(new Path2D(shape));speckle(100,'#bc5e1450',560);c.restore();
        stroke('M-58 -22Q-32 -51 5 -44','#fff7bf',7);
        oval(-67,-10,4,4,'#ffffcc');
      },k);
    }
    leaf(167,118,-2.71,1.7);leaf(181,125,-1.9,1.4);leaf(188,107,-.65,1.72);
    leaf(154,130,-3.06,1.48);
    lemon(148,177,-.5,1.2);
    at(243,195,.32,()=>{
      oval(0,0,70,68,'#dc840c');oval(0,-4,68,65,'#ffcc27');oval(0,-4,62,60,'#fff7cf');
      for(let i=0;i<9;i++)at(0,-4,i*Math.PI*2/9,()=>{
        paint('M6 1L54 -16Q60 0 54 16L6 4Z',i%2?'#ffbc25':'#ffda40');
        stroke('M18 2L48 7M24 -3L51 -9','#fff59f',2);
        if(i%3===0)oval(22,0,6,2.8,'#fffbcb');
      });
    });
    leaf(144,230,2.9,1.25);bloom(104,239,1.07);bloom(175,72,.78);bloom(271,57,.49);
  }else if(style===2){
    sprig(186,96,-.76,1.1);sprig(162,103,-1.88,.9);
    at(176,162,-.17,()=>{
      c.scale(1.5,1);
      const loaf='M-93 -10C-85 -110 79 -126 95 -9C114 107 -119 100 -93 -10';
      paint(loaf,tone(104,'#ffd97d','#dc8230','#ae4c12','#692b1c'));
      stroke(loaf,'#893c1c');
      c.save();c.clip(new Path2D(loaf));
      speckle(110,'#fff0ae77',720);
      speckle(106,'#76241450',310);
      for(let i=0;i<4;i++)at(-61+i*38,-28,.1,()=>{
        paint('M-11 -71Q-20 -9 15 48C-15 6 -43 -35 -11 -71','#884114');
        paint('M-11 -71Q-12 -14 15 48Q-16 7 -16 -27Z','#fff0b3');
        stroke('M-18 -64Q-25 -28 -7 9','#eeb45c',5);
      });
      c.restore();
    });
    sprig(161,224,2.84,1.14);sprig(196,227,-.25,1.2);
    for(let i=0;i<20;i++)oval(180+rand()*133,240+rand()*26,2+rand()*2,2,'#c8833b',rand());
  }else{
    const berry=(x,y,size)=>at(x,y,0,()=>{
      oval(0,0,10,10,tone(10,'#b7b0de','#665788','#302545'));
      oval(-3,-4,3,1,'#e4dcef',-.4);
      oval(3,1,3,2,'#37213e');
    },size);
    oval(184,185,158,74,'#bb7376');oval(184,174,158,74,'#fff2d1');
    oval(184,174,147,64,'#f2d2b5');oval(184,174,138,60,'#fff7e0');
    paint('M66 128Q154 99 274 75L274 180L68 215Z','#a84820');
    paint('M64 143L276 110L276 165L64 202Z','#812240');
    for(let i=0;i<34;i++){
      const x=82+rand()*180;
      oval(x,175-(x-82)*.17+rand()*20-10,9,6,i%3?'#b1284a':'#571933',rand());
    }
    paint('M57 142L263 59Q291 80 279 119L64 158Z','#f69839');
    paint('M58 141L258 55L275 116L62 151Z','#7a2042');
    c.save();c.clip(new Path2D('M58 141L258 55L275 116L62 151Z'));
    for(let i=0;i<10;i++)stroke('M'+(42+32*i)+' 45l80 122','#d17230',13);
    for(let i=0;i<10;i++)stroke('M'+(42+32*i)+' 45l-60 122','#ffbf62',13);
    c.restore();
    for(let i=0;i<6;i++){oval(248+6*i,58+i*12,13,11,'#d47428');oval(248+6*i,56+i*12,11,6,'#ffd37d');}
    leaf(148,102,-1.3,.97);leaf(155,92,-2.5,1.1);
    berry(124,103,1.45);berry(156,88,1.71);berry(172,107,1.45);
    berry(236,209,1.5);berry(202,223,1.34);berry(265,224,1.04);bloom(246,235,.77);
  }
  return canvas;
}

const recipeLines=text=>text.split('\n').map(s=>s.trim()).filter(Boolean);
function recipePrint(canvas,data,plate,scale){
  const [,ink,paper,tint]=recipeStyles[data.style];
  const c=canvas.getContext('2d'), char='#342825';
  const serif='Georgia, "Times New Roman", serif';
  const title='bold 54px '+serif, source='italic 28px '+serif, prose='26px '+serif;
  const sans='bold 18px Arial, sans-serif';
  function wrap(text,font,width){
    c.font=font;
    const lines=[];
    let line='';
    for(const word of text.trim().split(/\s+/)){
      const next=line?line+' '+word:word;
      if(c.measureText(next).width<=width){line=next;continue;}
      if(line) lines.push(line);
      line='';
      for(const ch of word){
        if(c.measureText(line+ch).width>width){lines.push(line);line='';}
        line+=ch;
      }
    }
    if(line) lines.push(line);
    return lines;
  }
  const name=data.title || 'Your recipe';
  let heading=wrap(name,title,395);
  // Balance a two-line heading so a short word needn't sit on its own.
  if(heading.length===2){
    const words=name.split(/\s+/);
    let best=396;
    for(let i=1;i<words.length;i++){
      const pair=[words.slice(0,i).join(' '),words.slice(i).join(' ')];
      const width=Math.max(...pair.map(text=>c.measureText(text).width));
      if(width<best){heading=pair;best=width;}
    }
  }
  const byline=wrap(data.source?'From '+data.source:'From the kitchen of…',source,392);
  const meta=wrap([data.serves?'Serves '+data.serves:'',data.time].filter(Boolean).join('   ·   '),sans,392);
  const story=recipeLines(data.story).flatMap(line=>wrap(line,'italic '+prose,605));
  const ingredients=recipeLines(data.ingredients).map(line=>wrap(line,prose,225));
  const steps=recipeLines(data.method).map(line=>wrap(line,prose,345));
  const section=Math.max(332,155+heading.length*56+byline.length*34+meta.length*26);
  const top=section+(story.length?story.length*33+56:0);
  const extent=rows=>rows.reduce((n,lines)=>n+lines.length*33+15,0);
  const height=Math.max(1000,top+182+Math.max(extent(ingredients),extent(steps)));
  if(height>3400) return false;
  canvas.width=800*scale;canvas.height=height*scale;
  c.scale(scale,scale);
  function rect(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h);}
  function line(x,y,w,color=ink){rect(x,y,w,1.5,color);}
  function text(lines,font,x,y,gap,color=char){
    c.fillStyle=color;c.font=font;
    for(const part of lines){c.fillText(part,x,y);y+=gap;}
    return y;
  }
  rect(0,0,800,height,paper);
  // Printed gingham edging and a fine inner rule.
  for(const x of [0,776]){
    rect(x?x+12:0,0,12,height,ink+'49');
    for(let y=0;y<height;y+=24) rect(x,y,24,12,ink+'55');
  }
  line(58,44,684);line(58,49,684);
  c.drawImage(plate,452,63,305,255);
  text(['T H E   R E C I P E   B O X'],sans,65,95,0,ink);
  const under=text(heading,title,63,162,56,ink);
  const credit=text(byline,source,65,under-5,34);
  text(meta,sans,66,credit+3,26,ink);
  if(story.length){
    rect(58,section,684,story.length*33+27,tint);
    rect(58,section,5,story.length*33+27,ink);
    text(['“'],'bold 60px '+serif,74,section+54,0,ink);
    text(story,'italic '+prose,112,section+36,33);
  }
  line(58,top,684);
  rect(335,top+20,1,height-top-111,ink+'75');
  text(['Ingredients'],'bold 34px '+serif,64,top+53,0,ink);
  text(['Method'],'bold 34px '+serif,364,top+53,0,ink);
  function list(rows,x,w,numbered){
    let y=top+102;
    if(!rows.length){
      for(let i=0;i<6;i++)line(x,y+i*44,w,ink+'50');
    }
    rows.forEach((lines,i)=>{
      if(numbered)text([String(i+1).padStart(2,'0')],sans,x,y-1,0,ink);
      else {c.lineWidth=1.7;c.strokeStyle=ink;c.strokeRect(x,y-15,14,14);}
      y=text(lines,prose,x+(numbered?36:26),y,33)+15;
    });
  }
  list(ingredients,64,245,false);list(steps,364,371,true);
  line(58,height-56,295);line(447,height-56,295);
  c.fillStyle=ink;
  for(const side of [1,-1]) for(let i=0;i<3;i++){
    c.beginPath();c.ellipse(400+side*(10+i*10),height-58,7,3.5,side*(i===1?.85:-.6),0,Math.PI*2);c.fill();
  }
  return true;
}

// Runs inside the downloaded page. Its only inputs are the rendered lists and
// kitchen controls. Nothing is stored, and the whole recipe works without JS.
function cookRecipe(){
  const $=id=>document.getElementById(id);
  const ingredients=[...document.querySelectorAll('#pantry input')];
  const steps=[...document.querySelectorAll('#directions li')];
  function count(){
    $('ready').textContent=ingredients.filter(el=>el.checked).length+' of '+ingredients.length+' ready';
  }
  ingredients.forEach(el=>el.onchange=count);
  $('reset').onclick=()=>{ingredients.forEach(el=>el.checked=false);count();};
  count();
  let focus=-1;
  function show(n){
    focus=n===steps.length?-1:n;
    steps.forEach((el,i)=>el.hidden=focus!==-1&&i!==focus);
    $('along').hidden=focus===-1;
    $('previous').disabled=focus===0;
    $('next').textContent=focus===steps.length-1?'Finish':'Next step';
    $('mode').textContent=focus<0?'Cook one step at a time':'Show all steps';
    $('position').textContent=focus<0?'':'Step '+(focus+1)+' of '+steps.length;
    if(focus<0) $('mode').focus();
  }
  $('mode').onclick=()=>show(focus<0?0:-1);
  $('next').onclick=()=>show(focus+1);
  $('previous').onclick=()=>show(focus-1);

  let clock,remaining=0,finish=0,audio;
  const minutes=$('minutes'),seconds=$('seconds');
  const chime=$('chime');
  function noAudio(){
    chime.checked=false;
    $('message').textContent='Sound unavailable. Watch the countdown instead.';
  }
  chime.onchange=()=>{
    if(!chime.checked)return;
    try{
      audio=audio||new AudioContext();
      audio.resume().catch(noAudio);
    }catch{noAudio();}
  };
  function ring(){
    if(!chime.checked||!audio||audio.state!=='running')return;
    [523,659,784,1047].forEach((hz,i)=>{
      const note=audio.createOscillator(), gain=audio.createGain();
      const at=audio.currentTime+i*.18;
      note.frequency.value=hz;
      gain.gain.setValueAtTime(0,at);
      gain.gain.linearRampToValueAtTime(.16,at+.01);
      gain.gain.exponentialRampToValueAtTime(.001,at+.65);
      note.connect(gain).connect(audio.destination);
      note.start(at);note.stop(at+.7);
    });
  }
  function display(){
    const n=Math.ceil(remaining/1000);
    $('time').textContent=String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
  }
  function stop(){
    clearInterval(clock);clock=null;
    minutes.disabled=seconds.disabled=false;
    $('start').textContent=remaining?'Resume':'Start';
  }
  function reset(){
    remaining=0;stop();
    $('message').textContent='';
    $('time').textContent='00:00';
  }
  function tick(){
    remaining=Math.max(0,finish-Date.now());
    display();
    if(!remaining){stop();$('message').textContent='Time’s up!';ring();}
  }
  minutes.oninput=seconds.oninput=reset;
  $('clear').onclick=reset;
  $('start').onclick=()=>{
    if(clock){tick();stop();return;}
    if(!minutes.reportValidity()||!seconds.reportValidity()) return;
    remaining=remaining||(+minutes.value*60 + +seconds.value)*1000;
    if(!remaining){$('message').textContent='Enter a duration.';minutes.focus();return;}
    $('message').textContent='';
    finish=Date.now()+remaining;
    minutes.disabled=seconds.disabled=true;
    $('start').textContent='Pause';
    clock=setInterval(tick,200);tick();
  };
  $('print').onclick=()=>window.print();
  document.body.classList.add('active');
}
function recipePage(data,plate){
  const [,ink,paper,tint]=recipeStyles[data.style];
  const parts=recipeLines(data.ingredients).map(line=>`<li><label><input type="checkbox"><span>${esc(line)}</span></label></li>`);
  const steps=recipeLines(data.method).map((line,i)=>`<li value="${i+1}">${esc(line)}</li>`);
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
<title>${esc(data.title)}</title>
<style>
*{box-sizing:border-box}body{margin:0;color:#342825;background:${tint};font:19px/1.52 Georgia,serif}
main{max-width:940px;margin:auto;background:${paper};padding:clamp(18px,5vw,54px);overflow-wrap:anywhere;border-block:12px solid ${ink}}
header,.spread{display:grid;grid-template-columns:1.15fr 1fr;align-items:center;gap:20px}
header{border-top:4px double ${ink};padding-block:22px}header img{width:100%;max-width:330px;justify-self:center}
small,button,label,output,#message,#position,#ready{font:600 15px/1.4 system-ui,sans-serif}
h1,h2,p{margin:0 0 .5em}h1,h2,small,li::marker,#time{color:${ink}}h1{font-size:clamp(34px,6vw,65px);line-height:1.05;text-wrap:balance}
h2{font-size:32px;line-height:1.2}small{letter-spacing:.12em;font-size:13px}
.story{font-style:italic;white-space:pre-wrap;border-left:5px solid ${ink};background:${tint};padding:16px 22px;margin-bottom:25px}
.spread{grid-template-columns:2fr 3fr;align-items:start;border-top:1px solid ${ink};padding-top:24px;gap:clamp(20px,5vw,50px)}
.spread>*{min-width:0}ul{list-style:none;padding:0}ol{padding-left:1.6em}li{margin:.6em 0}ol li::marker{font-weight:bold}
li label{display:flex;align-items:flex-start;gap:12px;font:inherit;cursor:pointer}
input{accent-color:${ink}}input[type=checkbox]{width:20px;height:20px;margin:4px 0;flex:none}
input:checked+span{text-decoration:line-through;color:#675f57}
button,input[type=number]{min-height:44px;padding:7px 12px;border:1px solid ${ink};border-radius:6px;color:${ink};background:${paper}}
button{cursor:pointer}button:disabled{opacity:.6;cursor:default}button.primary{background:${ink};color:${paper}}
input[type=number]{display:block;width:100%;font:inherit;font-size:16px;margin-top:3px}
.tools{display:none}.active .tools:not([hidden]){display:flex;gap:10px;flex-wrap:wrap;align-items:center}
#position{flex-basis:100%}#along:not([hidden])+ol{font-size:1.35em}
aside{container-type:inline-size;margin-top:22px;padding:20px;background:${tint}}aside h2{font-size:24px;margin:0}#time{font-size:25px;font-variant-numeric:tabular-nums}
aside p{width:100%;font-size:16px;margin:0}aside>label{display:flex;gap:8px;width:100%;align-items:center;cursor:pointer}
.duration{display:grid;width:100%;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;align-items:end}
@container(min-width:365px){.duration{grid-template-columns:1fr 1fr auto auto}}
#message:empty{display:none}footer{margin-top:18px}
@media(max-width:650px){header,.spread{grid-template-columns:minmax(0,1fr)}header img{grid-row:1;max-width:215px}header{gap:10px}}
@media print{.active .tools:not([hidden]){display:none}body{font-size:12pt;background:white}main{padding:0;border:none}
header img{max-width:180px}header,.spread{grid-template-columns:2fr 3fr}ol li[hidden]{display:list-item!important}
#along:not([hidden])+ol{font-size:inherit}li{break-inside:avoid}input:checked+span{text-decoration:none;color:inherit}}
</style></head><body><main>
<header><div><small>THE RECIPE BOX</small><h1 dir="auto">${esc(data.title)}</h1><p><em>From ${esc(data.source)}</em></p>
<strong>${esc([data.serves?'Serves '+data.serves:'',data.time].filter(Boolean).join(' · '))}</strong></div>
<img alt="" width="720" style="height:auto" src="${plate.toDataURL()}"></header>
${data.story?`<p class="story" dir="auto">${esc(data.story)}</p>`:''}
<div class="spread">
<section><h2>Ingredients</h2><div class="tools"><span id="ready" role="status"></span><button id="reset">Uncheck all</button></div>
<ul id="pantry">${parts.join('')}</ul></section>
<section><h2>Method</h2><div class="tools"><button id="mode">Cook one step at a time</button></div>
<div class="tools" id="along" hidden><span id="position" role="status"></span><button id="previous">Previous</button><button class="primary" id="next">Next step</button></div>
<ol id="directions" aria-live="polite">${steps.join('')}</ol>
<aside class="tools"><h2>Kitchen timer</h2><output id="time" aria-live="off">00:00</output>
<p>Keep this page open and your screen awake.</p>
<div class="duration">
<label>Minutes<input type="number" inputmode="numeric" id="minutes" min="0" max="720" value="5"></label>
<label>Seconds<input type="number" inputmode="numeric" id="seconds" min="0" max="59" value="0"></label>
<button class="primary" id="start">Start</button><button id="clear">Reset</button></div>
<label><input type="checkbox" id="chime" autocomplete="off">Chime when done</label><p role="status" id="message"></p></aside>
</section></div>
<footer class="tools"><button id="print">Print recipe</button></footer>
</main><script>(${cookRecipe.toString()})();<\/script></body></html>`;
}

function wireRecipe(ev){
  const fm=ev.closest('#fm');
  if(!fm||S.sample)return;
  const fields=[
    ['title','Recipe name',56,'Sunday soup'],
    ['source','Who passed it down?',56,'A name or family nickname'],
    ['serves','Serves',18,'4'],
    ['time','Total time',28,'40 minutes'],
    ['story','A kitchen memory',260,'What smell, sound or little ritual takes you back?',3],
    ['ingredients','Ingredients · one per line',540,'1 onion, diced\n2 tbsp olive oil',4],
    ['method','Method · one step per line',880,'Write each step in your own words. The card adds numbers.',5]
  ];
  const blank=()=>Object.fromEntries([['style',0],...fields.map(([key])=>[key,''])]);
  const markers=['Memory:','Ingredients:','Method:','— End recipe —'];
  function describe(d){
    if(!fields.some(([key])=>d[key]))return '';
    return ['Heirloom recipe · '+recipeStyles[d.style][0],'Recipe: '+d.title,'From: '+d.source,
      'Serves: '+d.serves,'Time: '+d.time,markers[0],d.story,markers[1],d.ingredients,markers[2],d.method,markers[3]].join('\n');
  }
  // Only restore an exact card. Appended notes and links belong to the player
  // and must never silently appear on an exported recipe.
  function restore(text){
    if(!text||text.length>2000)return;
    const rows=text.split('\n'), d=blank();
    d.style=recipeStyles.findIndex(([name])=>rows[0]==='Heirloom recipe · '+name);
    if(d.style<0)return;
    const bounds=markers.map(key=>rows.indexOf(key));
    if(bounds[0]!==5||bounds.some((n,i)=>n<0||rows.lastIndexOf(markers[i])!==n))return;
    fields.forEach(([key],i)=>{
      d[key]=i<4?rows[i+1].slice(rows[i+1].indexOf(':')+1).trim():
        rows.slice(bounds[i-4]+1,bounds[i-3]).join('\n').trim();
    });
    if(fields.some(([key,,max])=>d[key].length>max)||describe(d)!==text)return;
    return d;
  }
  const existing=restore(ev.value);
  if(ev.readOnly&&!existing)return;
  const link=fm.querySelector('#lnk');
  const studio=document.createElement('details');
  studio.id='recipeStudio';studio.open=!!existing||!ev.value;
  const id=key=>'recipe'+key[0].toUpperCase()+key.slice(1);
  const inputs=fields.map(([key,label,max,example,rows])=>{
    const attrs=`id="${id(key)}" dir="auto" autocomplete="off" maxlength="${max}" placeholder="${example}"`;
    return `<label class="f" for="${id(key)}">${label}${rows?`<textarea ${attrs} rows="${rows}"></textarea>`:
      `<input type="text" ${attrs}>`}</label>`;
  });
  const editor=`<div class="recipe-write">
    ${inputs[0]}${inputs[1]}
    <div class="recipe-pair">${inputs[2]}${inputs[3]}</div>
    ${inputs.slice(4).join('')}
  </div>`;
  const design=`<fieldset class="recipe-art"><legend>Illustration</legend>
    ${recipeStyles.map(([label],i)=>`<label><input type="radio" name="recipeStyle" value="${i}">
    <span><canvas width="180" height="150" aria-hidden="true"></canvas>${label}</span></label>`).join('')}
    </fieldset>`;
  const actions=`<div class="recipe-keep">
    <div class="row"><button type="button" class="btn" id="recipeInsert">Insert into my draft</button>
    <button type="button" class="btn link" id="recipeCancel" hidden>Keep my work</button></div>
    <p class="note" role="status" id="recipeDraft"></p>
    <details><summary>How do I share the recipe?</summary>
      <p>Send the picture or web page to relatives. Ask permission before sharing family details.</p>
      <p>For this quest, put <code>index.html</code> on a site you control or post the card on a public page.
      Check the link while signed out, then paste it below for Ada.</p>
    </details>
  </div>`;
  studio.innerHTML=`<summary>${ev.readOnly?'Your recipe card':'The recipe box'}</summary>
    <div class="recipe-body">
      <div class="recipe-layout">
        ${ev.readOnly?'':editor}
        <div class="recipe-right">
          <div class="recipe-paper"><canvas id="recipePreview" role="img"></canvas></div>
          ${ev.readOnly?'':design}
        </div>
      </div>
      <p id="recipeHint" class="note"></p>
      <div class="row recipe-files">
        <button type="button" class="btn tc" id="recipeSave" data-export>Save card PNG</button>
        <button type="button" class="btn" id="recipeHTML" data-export>Save cook-along HTML</button>
      </div>
      <p id="recipeStatus" role="status" class="note"></p>
      <p class="note">Open the HTML in a browser for a checklist, step view and timer. Files include only the recipe card. Saving doesn’t publish it.</p>
      ${ev.readOnly?'':actions}
    </div>`;
  (link||ev).closest('label').before(studio);
  const get=key=>studio.querySelector('#recipe'+key);
  const field=key=>studio.querySelector('#'+id(key));
  const canvas=get('Preview'), png=get('Save'), html=get('HTML'), status=get('Status');
  const insert=get('Insert'), cancel=get('Cancel'), draft=get('Draft');
  const styles=[...studio.querySelectorAll('[name=recipeStyle]')];
  let recipe, plate, last=-1, revision=0, replacing=null;
  const description=()=>describe(recipe);
  const linked=()=>!!ev.value && ev.value===description();
  function updateDraft(){
    if(!insert)return;
    const text=description(), match=linked();
    const handoff=Handoff.decode(text);
    const reserved=[recipe.story,recipe.ingredients,recipe.method].some(s=>s.split('\n').some(row=>markers.includes(row)));
    replacing=null;cancel.hidden=true;
    studio.toggleAttribute('data-linked',match);
    insert.disabled=!text||match||!!handoff||reserved;
    insert.textContent=match?'In my draft':'Insert into my draft';
    draft.textContent=match?'This recipe matches your draft below.':
      handoff?'Leave out the handoff code. Paste it directly into the work box instead.':
      reserved?'Remove the section heading from your text. The recipe box adds headings for you.':
      'These edits stay here until you insert the recipe into your draft.';
  }
  function refresh(){
    revision++;
    studio.querySelector('.pin-print')?.remove();
    status.textContent='';
    if(last!==recipe.style){last=recipe.style;plate=recipePlate(last);}
    const ready=recipe.title&&recipe.source&&recipe.ingredients&&recipe.method;
    const fits=recipePrint(canvas,recipe,plate,1);
    canvas.parentElement.hidden=!fits;
    canvas.setAttribute('aria-label',description()||'Recipe card preview');
    get('Hint').textContent=!fits?'Too many lines for a picture. Shorten the recipe or save the complete web page.':
      !ready?'Add a name, source, ingredients and method to save a card.':
      !recipe.story?'Add a memory or a personal twist to make this recipe yours.':'Your recipe is ready to check.';
    png.disabled=!ready||!fits;html.disabled=!ready;
    updateDraft();
  }
  function fill(value){
    recipe=value||blank();
    if(!ev.readOnly){
      for(const [key] of fields) field(key).value=recipe[key];
      styles[recipe.style].checked=true;
    }
    refresh();
  }
  if(!ev.readOnly){
    for(const [key] of fields){
      const el=field(key);
      el.oninput=()=>{recipe[key]=el.value.trim();refresh();};
    }
    styles.forEach((el,i)=>{
      el.nextElementSibling.querySelector('canvas').getContext('2d').drawImage(recipePlate(i,.5),0,0);
      el.onchange=()=>{if(el.checked){recipe.style=i;refresh();}};
    });
    studio.onkeydown=e=>{
      if(e.key!=='Enter'||e.isComposing||e.target.tagName!=='INPUT')return;
      e.preventDefault();
      const n=fields.findIndex(([key])=>id(key)===e.target.id);
      if(n>=0)field(fields[n+1][0]).focus();
    };
    ev.addEventListener('input',updateDraft);
    fm.querySelector('#discardDraft')?.addEventListener('click',e=>{
      if(e.currentTarget.hidden&&!ev.value&&!link?.value)fill(null);
    });
    cancel.onclick=()=>{updateDraft();insert.focus();};
    insert.onclick=()=>{
      if(ev.disabled||ev.readOnly||insert.disabled)return;
      if(ev.value && replacing!==ev.value){
        replacing=ev.value;cancel.hidden=false;insert.textContent='Yes, replace';
        draft.textContent='Replace your work and saved draft with this recipe? Your link stays as it is.';
        return;
      }
      ev.value=description();
      ev.dispatchEvent(new Event('input',{bubbles:true}));
      ev.focus();
    };
  }
  fill(existing);
  if(!ev.readOnly)watchStudio(ev,'your recipe card',description,linked);

  async function save(button){
    const image=button===png, version=revision;
    button.disabled=true;status.textContent=image?'Preparing your card…':'Preparing your web page…';
    try{
      let file;
      if(image){
        const print=document.createElement('canvas');
        recipePrint(print,recipe,plate,2);
        file=await new Promise(resolve=>print.toBlob(resolve,'image/png'));
        print.width=print.height=0;
      }else file=new Blob([recipePage(recipe,plate)],{type:'text/html;charset=utf-8'});
      if(version!==revision||!studio.isConnected||!dlg.open||S.sample)return;
      await saveStudioImage(file,image?'builder-quest-recipe.png':'index.html');
      if(version===revision)status.textContent=image?'Recipe card ready.':'Open index.html in a browser to cook along.';
    }catch(error){
      if(version===revision)status.textContent=['dismissed','cancelled'].includes(error?.code)?'Save canceled.':'Couldn’t save this file. Please try again.';
    }finally{if(version===revision)button.disabled=false;}
  }
  png.onclick=()=>save(png);
  html.onclick=()=>save(html);
}
