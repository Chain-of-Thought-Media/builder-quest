// A pair of decorative plates for a poetry broadside. The HTML page receives
// only these two drawings, never a flattened screenshot of the player's text.
function poemPlates(scene,scale=3){
  const colors=[
    ['#121e3b','#fff3d5','#f2ce89','#7994ad'],
    ['#fff1d1','#163951','#963d20','#bf7742'],
    ['#fcf5dd','#1f4036','#8a3428','#658750']
  ][scene];
  const [paper,ink,accent,line]=colors;
  let seed=495871;
  const random=()=>(seed=seed*16807%2147483647)/2147483647;
  const tau=Math.PI*2;
  function plate(height){
    const canvas=document.createElement('canvas');
    canvas.width=800*scale;canvas.height=Math.ceil(height*scale);
    const ctx=canvas.getContext('2d');
    ctx.scale(scale,scale);
    ctx.fillStyle=paper;ctx.fillRect(0,0,800,height);
    ctx.lineJoin='round';ctx.lineCap='round';
    return canvas;
  }
  const head=plate(134), foot=plate(338);
  let c=head.getContext('2d');
  function rect(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h);}
  function oval(x,y,rx,ry,color,angle=0){
    c.beginPath();c.ellipse(x,y,rx,ry,angle,0,tau);
    c.fillStyle=color;c.fill();
  }
  function shape(d,color){c.fillStyle=color;c.fill(new Path2D(d));}
  function stroke(d,color,w=1){
    c.strokeStyle=color;c.lineWidth=w;c.stroke(new Path2D(d));
  }
  function at(x,y,angle,size,fn){
    c.save();c.translate(x,y);c.rotate(angle);c.scale(size,size);fn();c.restore();
  }
  function gradient(y,end,...stops){
    const g=c.createLinearGradient(0,y,0,end);
    stops.forEach((color,i)=>g.addColorStop(i/(stops.length-1),color));return g;
  }
  function spark(x,y,s,color){
    at(x,y,0,s,()=>shape('M0-8Q1-1 6 0Q1 1 0 8Q-1 1-6 0Q-1-1 0-8Z',color));
  }
  function branch(x,y,a,size,color){
    at(x,y,a,size,()=>{
      stroke('M0 0Q31 -19 76 -12',color,1.65);
      for(let i=0;i<6;i++){
        const v=i*10;
        const u=.004*v*v-.45*v;
        oval(v+12,u-8,10-i*.47,2.4,color,-1.05+i*.11);
        oval(v+15,u+2,9-i*.35,2.7,color,.31+i*.05);
      }
      oval(72,-12,9,2,color,.09);
    });
  }
  function butterfly(x,y,size,a){
    at(x,y,a,size,()=>{
      for(const sign of [1,-1]){
        c.save();c.scale(sign,1);
        shape('M0 1Q-3-17-20-21Q-27-16-19-6L-12-1Q-21 3-15 13Q-9 20 0 5Z',ink);
        shape('M-2-2Q-5-14-17-18Q-19-8-2-2M-3 1Q-15-1-13 10Q-8 15-3 1','#f17738');
        stroke('M-2-1L-12-12M-3 2L-10 8M0-4Q-2-12-6-13',ink,.9);
        for(const [u,v] of [[-19,-16],[-19,-12],[-16,-8],[-14,3],[-13,7]]) oval(u,v,.9,.9,paper);
        c.restore();
      }
      oval(0,1,1.7,9,ink);
    });
  }

  // Engraved title ornaments.
  for(let i=0;i<2;i++){
    c.save();if(i){c.translate(800,0);c.scale(-1,1);}
    stroke('M91 83H265M309 83H335',line,1.1);
    for(const x of [90,275,302,337]) oval(x,83,2.2,2.2,line);
    spark(288,83,1.15,accent);
    if(scene===2) branch(46,96,-.54,.87,line);
    c.restore();
  }
  at(400,83,0,1,()=>{
    if(scene===0){
      for(let i=0;i<32;i++) at(0,0,i*tau/32,1,()=>stroke('M0-35V-'+(i%4?39:45),line,1.1));
      oval(0,0,29,29,accent);oval(10,-7,26,26,paper);
      spark(10,-5,1.1,accent);spark(22,6,.5,accent);
    }else if(scene===1){
      for(let i=-8;i<=8;i++) at(0,0,i*Math.PI/16,1,()=>stroke('M0-27V-'+(i%2?34:42),line,1.7));
      shape('M-22 0A22 22 0 0 1 22 0Z',accent);
      for(let i=0;i<4;i++) stroke('M'+(-36+i*7)+' '+(6+i*6)+'h'+(72-i*14),line,2);
    }else{
      branch(-39,15,.18,.56,line);branch(38,15,Math.PI-.18,.56,line);
      butterfly(0,-4,1.23,-.12);
    }
  });

  c=foot.getContext('2d');
  function sky(...stops){rect(0,0,800,338,gradient(0,245,paper,...stops));}
  function bird(x,y,size,a){
    at(x,y,a,size,()=>shape('M-19-5Q-8-9 0 0Q3-8 19-7Q5-4 0 5Q-8-4-19-5',ink));
  }
  function reflection(cx,y,range,color,n){
    for(let i=0;i<n;i++){
      const u=random(), x=cx+(random()-.5)*(40+u*range);
      const w=1+random()*21;
      rect(x-w/2,y+u*86,w,.7+random()*1.5,color);
    }
  }
  if(scene===0){
    sky('#243b68','#765a81','#ffb677');
    for(let i=0;i<105;i++){
      const size=.3+random()*1.25;
      oval(random()*800,random()*138,size,size,'#ffebbfbb');
    }
    for(const [x,y,s] of [[125,72,1],[206,33,.6],[580,69,1],[670,49,.66],[359,108,.7],[469,12,.7]]) spark(x,y,s,accent);
    const moon=c.createRadialGradient(400,151,22,400,151,118);
    moon.addColorStop(0,'#ffcc87a0');moon.addColorStop(1,'#ffb46c00');
    rect(280,31,240,240,moon);
    oval(400,151,43,43,'#ffde9c');
    for(const [x,y,w] of [[285,147,98],[424,157,68],[303,163,53],[469,142,67]]) oval(x+w/2,y,w,1.2,'#ffd6af90');
    function ridge(points,shadow,lit){
      c.beginPath();c.moveTo(0,228);
      for(let j=1;j<points.length;j++){
        const [x,y]=points[j-1],[u,v]=points[j];
        for(let i=x;i<u;i+=3) c.lineTo(i,y+(i-x)*(v-y)/(u-x)+random()*5);
        if(j%2===1) c.lineTo(u,v);
      }
      c.lineTo(800,228);c.closePath();c.fillStyle=shadow;c.fill();
      for(let i=1;i<points.length-1;i+=2){
        const [x,y]=points[i], [u,v]=points[i+(x<400?1:-1)];
        const d=(u-x), h=v-y;
        shape(`M${x} ${y}l${d} ${h}l${-d*.51} ${-h*.24}l${-d*.32} ${-h*.39}l${d*.13} ${h*.37}Z`,lit);
      }
    }
    ridge([[0,195],[179,96],[230,136],[272,101],[355,158],[368,139],[419,163],[521,99],[559,121],[607,81],[800,150]],'#664e75','#eda897');
    ridge([[0,194],[96,83],[154,116],[196,103],[370,189],[464,138],[502,151],[678,79],[800,148]],'#353d66','#997690');
    function pine(x,y,h,color){
      at(x,y,0,h/100,()=>{
        rect(-1.7,-77,3.4,78,color);
        for(let i=0;i<10;i++){
          const y=-100+i*8;
          const w=5+i*1.65;
          shape(`M0 ${y}l${w} 24l${-w*.47} -4l5 6l${-w*.53-5} -5l${-w} 5l6 -7l-6 3Z`,color);
        }
      });
    }
    for(let i=0;i<145;i++){
      const x=random()*800;
      pine(x,208,7+Math.abs(x-400)*.18+random()*12,'#212e53');
    }
    rect(0,204,800,134,gradient(204,338,'#e99887','#686293','#283c6a','#121e3b'));
    for(let i=0;i<210;i++) rect(random()*800,205+random()*118,random()*38,random()*2,'#151e4533');
    reflection(400,204,158,'#ffdc98c9',110);
    for(const side of [1,-1]){
      c.save();if(side===-1){c.translate(800,0);c.scale(-1,1);}
      if(side===-1){c.translate(-24,-14);c.scale(.85,1.08);}
      shape('M0 146Q124 181 299 218Q123 214 242 233L0 250Z','#182646');
      for(let i=0;i<35;i++) pine(i*8,216,12+(34-i)*(1+random()*1.7),'#182646');
      shape('M0 225Q191 246 268 284Q109 285 311 311Q423 329 620 330V350H0Z','#0d182e');
      for(let i=0;i<18;i++){
        const x=i*14;
        pine(x,251+x*.17,(19-i)*(6+random()*6),'#0d182e');
      }
      for(let i=0;i<24;i++) branch(random()*260,276+random()*62,-2+random(),.4+random()*.57,'#172749');
      c.restore();
    }
    for(let i=0;i<26;i++) spark(random()<.5?random()*186:614+random()*186,160+random()*154,.17+random()*.25,accent);
  }else if(scene===1){
    sky('#ffdfa9','#ffb369','#f78460');
    oval(468,156,87,87,'#fff49150');oval(468,156,71,71,'#fffaad');
    for(const [x,y,w] of [[38,80,163],[164,92,133],[40,134,247],[522,116,292],[396,139,285],[604,64,206]]){
      at(x,y,0,w/200,()=>shape('M0 6Q45 3 63-2Q95-2 104-8Q140-6 172 2L202 4Q155 9 0 6','#fff3c2b0'));
    }
    bird(281,55,1.02,.2);bird(312,74,.55,-.14);bird(236,84,.7,-.18);
    shape('M0 70L69 102L133 99L140 132L195 138L216 159L328 170H0Z','#ae6d5b');
    shape('M0 109L47 114L101 148L170 160L222 180H0Z','#744657');
    shape('M800 78L746 89L669 148L576 169H800Z','#bb6459');
    rect(0,167,800,171,gradient(167,338,'#ffbb7f','#4ca6ae','#126382','#0d3549'));
    for(let i=0;i<250;i++){
      const x=random()*800, y=168+random()*148;
      oval(x,y,1+random()*32,.4+random()*1.2,i%2?'#ffecbe88':'#1252733d');
    }
    reflection(468,167,204,'#fffac6cb',150);
    // A lateen-rigged boat, with a warm reflection and carved lines of foam.
    at(333,225,0,1,()=>{
      shape('M-40-5Q10 1 45-8L32 6H-26Z',ink);stroke('M-7-90V-4',ink,2.7);
      shape('M-4-85Q17-65 30-14L-4-10Z','#c84732');
      shape('M-12-69L-41-15L-11-11Q-16-47-12-69','#fff4ca');
      shape('M-4-90L19-85L-4-81Z',accent);
      stroke('M-48 7H38M-36 10H17M-6 14H24','#fff3c1',1.8);
    });
    for(const [y,offset,base,shine] of [[278,-90,'#167991','#87dbcb'],[307,-198,'#0e5676','#53acae'],[339,-32,'#10374b','#228198']]){
      for(let j=0;j<6;j++) at(j*196+offset,y,0,1,()=>{
        shape('M0 9Q55 1 71-17Q122-72 176-32Q112-46 127-9Q140 8 196 9V72H0Z',base);
        stroke('M0 9Q58 1 72-17Q121-68 171-34Q99-35 133-5Q145 7 196 9',shine,3);
        stroke('M36 10Q62 6 96-18M103-24Q111-31 119-30M-20 15Q3 20 51 6',shine,1.8);
        for(let i=0;i<6;i++) oval(97+random()*49,-41-random()*12,1.4,1.2,shine);
      });
    }
  }else{
    sky('#f4efcc','#ffdf96','#f6c069');
    oval(295,136,72,72,'#ffe17b');oval(295,136,60,60,'#ffcb58');
    for(const [x,y,w] of [[320,101,111],[114,132,104],[467,98,83]]) oval(x,y,w,2,'#fff7d4c7');
    bird(444,69,.73,-.22);bird(479,57,.56,.09);
    shape('M0 129Q98 112 188 156Q289 185 388 145T596 117Q728 89 800 104V338H0Z','#b3bc73');
    shape('M0 165Q84 125 236 177T516 164Q738 120 800 159V338H0Z','#779557');
    shape('M0 169Q141 130 282 194T566 196Q696 138 800 175V338H0Z','#a4ae42');
    shape('M0 248Q262 170 424 218Q633 280 800 198V338H0Z','#657f3e');
    shape('M458 179Q339 193 431 219Q540 248 391 286L390 335H232Q274 283 350 265Q488 247 415 220Q327 189 458 179','#ffe39a');
    for(let i=0;i<36;i++){
      const x=468+random()*128,y=179-(x-469)*.24;
      oval(x,y-9,4+random()*3,11+random()*12,i%2?'#345938':'#496e42');
    }
    rect(431,154,36,23,'#fff0c5');rect(452,151,15,26,'#cd8052');
    shape('M426 157L436 143H459L472 157Z','#b6452d');rect(438,164,7,13,ink);rect(456,162,5,6,ink);
    for(let i=0;i<340;i++){
      const x=random()*800,y=175+random()*143;
      if(x<365 || x>446) oval(x,y,1+random()*2,1.4,i%4===0?'#ec683e':'#ffec99');
    }
    shape('M0 231Q143 242 205 280Q329 314 473 282T800 212V338H0Z','#254e37');
    function flower(x,y,size,type){
      at(x,y,0,size,()=>{
        const a=random()*44-22;
        stroke(`M0 0Q${a} 38 ${-a} 96`,'#214735',2);
        for(let i=0;i<3;i++) oval(i%2?-9:9,37+i*12,14,4,i===1?'#41774a':'#7a984d',i%2?.85:-.85);
        const colors=['#d84626','#fffbe4','#ffbb30','#4b67ac'];
        const n=type===0?5:type===1?10:7;
        const spin=random()*tau;
        for(let i=0;i<n;i++) at(0,0,spin+i*tau/n,1,()=>{
          oval(0,-9,type===0?11:type===1?3:5,10,colors[type]);
          if(type===0) stroke('M0-12L1-4','#ff8246',1.5);
        });
        oval(0,0,5,5,type===1?'#ffa81d':'#403328');
        for(let i=0;i<7;i++) oval(6*Math.cos(i),6*Math.sin(i),.9,.9,'#ffcd58');
      });
    }
    for(const sign of [1,-1]){
      c.save();if(sign<0){c.translate(800,0);c.scale(-1,1);}
      for(let i=0;i<13;i++) branch(random()*164,257+random()*85,-2+random(),1.7,i%2?'#355e39':'#5a834a');
      for(let i=0;i<42;i++){
        const x=random()*366,y=146+random()*130+Math.min(149,x*.6);
        flower(x,y,.42+random()*.69,i%4);
      }
      flower(67,140,1.38,0);flower(120,204,1.16,1);flower(181,247,1.29,0);
      c.restore();
    }
    butterfly(648,102,.78,.41);butterfly(153,91,.61,-.21);
  }
  return {head,foot,paper,ink,accent,line};
}

// Typeset the same lines at preview and print resolutions. Blank lines and
// intentional indents survive. Long lines wrap only after reducing the type.
function poemPrint(canvas,print,art,scale){
  const ctx=canvas.getContext('2d');
  const serif=size=>size+'px Georgia, "Times New Roman", serif';
  const heading=size=>'italic '+serif(size);
  const words=print.verse.replace(/\t/g,'    ').split('\n');
  let size=39, titleSize=61;
  function tooWide(text){return ctx.measureText(text).width>652;}
  function wrap(line){
    if(!tooWide(line)) return [line];
    const out=[];
    let row='';
    for(const piece of line.split(/(\s+)/u)){
      if(!tooWide(row+piece)){row+=piece;continue;}
      if(row.trim()){out.push(row.trimEnd());row='';}
      if(!piece.trim()) continue;
      if(!tooWide(piece)){row=piece;continue;}
      const letters=typeof Intl.Segmenter==='function'?
        [...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(piece)].map(s=>s.segment):[...piece];
      for(const letter of letters){
        if(row && tooWide(row+letter)){out.push(row);row='';}
        row+=letter;
      }
    }
    if(row || !out.length) out.push(row);
    return out;
  }
  ctx.font=heading(titleSize);
  while(titleSize>43 && tooWide(print.title)){titleSize-=3;ctx.font=heading(titleSize);}
  const title=print.title?wrap(print.title):[];
  const titleHeight=title.length?title.length*titleSize*1.14+36:0;
  const signature=print.byline?64:0;
  ctx.font=serif(size);
  const step=text=>size*(text.trim()?1.38:.77);
  const textHeight=rows=>rows.reduce((h,line)=>h+step(line),0);
  while(size>27 && (words.some(tooWide) || titleHeight+textHeight(words)+signature>510)){
    size-=2;ctx.font=serif(size);
  }
  const lines=words.flatMap(wrap);
  const content=titleHeight+textHeight(lines)+signature;
  const h=Math.ceil(Math.max(1000,content+490));
  // Keep inside mobile canvas limits even for a print with a very long verse.
  scale=Math.min(scale,Math.sqrt(14800000/(800*h)),7600/h);
  canvas.width=Math.floor(800*scale);canvas.height=Math.floor(h*scale);
  ctx.scale(canvas.width/800,canvas.height/h);
  ctx.fillStyle=art.paper;ctx.fillRect(0,0,800,h);
  ctx.drawImage(art.head,0,0,800,134);
  ctx.drawImage(art.foot,0,h-338,800,338);
  ctx.strokeStyle=art.line;ctx.lineWidth=2.5;ctx.strokeRect(18,18,764,h-36);
  ctx.strokeStyle=art.line;ctx.lineWidth=1;ctx.strokeRect(25,25,750,h-50);
  for(const x of [25,775]) for(const y of [25,h-25]){
    ctx.fillStyle=art.paper;ctx.strokeStyle=art.line;ctx.lineWidth=1.7;
    ctx.beginPath();ctx.arc(x,y,9,0,Math.PI*2);ctx.fill();ctx.stroke();
    ctx.fillStyle=art.accent;
    ctx.beginPath();ctx.arc(x,y,4,0,Math.PI*2);ctx.fill();
  }
  let y=138+(h-490-content)/2;
  ctx.textAlign='center';ctx.fillStyle=art.accent;
  ctx.font=heading(titleSize);
  for(const row of title){
    ctx.fillText(row,400,y+titleSize*.84,662);y+=titleSize*1.14;
  }
  if(title.length){
    ctx.fillStyle=art.line;ctx.fillRect(342,y+8,48,1.8);ctx.fillRect(410,y+8,48,1.8);
    ctx.save();ctx.translate(400,y+9);ctx.rotate(Math.PI/4);ctx.fillRect(-4,-4,8,8);ctx.restore();
    y+=36;
  }
  ctx.font=serif(size);
  ctx.fillStyle=art.ink;
  ctx.textAlign=print.left?'left':'center';
  const width=Math.min(652,Math.max(...lines.map(line=>ctx.measureText(line).width)));
  const x=print.left?400-width/2:400;
  for(const line of lines){
    ctx.fillText(line,x,y+size,652);y+=step(line);
  }
  if(print.byline){
    ctx.textAlign='center';ctx.fillStyle=art.accent;
    ctx.font='italic '+serif(30);
    ctx.fillText('— '+print.byline,400,y+48,652);
  }
  return {wrapped:lines.length>words.length,tall:h>1000};
}

function poemPage(print,art){
  // Export artwork as embedded decorative PNGs. The actual poem is selectable
  // HTML, reflows at high zoom, and stays readable with all images turned off.
  const {title,verse,byline,left}=print;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'">
<title>${esc(title || 'A poem')}</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#e8dfcf;color:${art.ink};font-family:Georgia,"Times New Roman",serif;line-height:1.5}
main{max-width:47rem;margin:clamp(0px,3vw,2rem) auto}
article{position:relative;background:${art.paper};box-shadow:0 5px 20px #1e223027;overflow-wrap:anywhere;text-align:center}
article::after{content:"";position:absolute;inset:clamp(5px,1.5vw,1.1rem);border:4px double ${art.line};pointer-events:none}
img{width:100%;height:auto;display:block}
section{padding:4% 8%}
h1,footer{font-weight:400;font-style:italic;color:${art.accent}}
h1{font-size:clamp(1.8rem,6vw,3.6rem);line-height:1.16;margin:0 0 .8em}
p{font-size:clamp(1.18rem,3.6vw,1.85rem);text-align:${left?'left':'center'};white-space:pre-wrap;tab-size:4;max-width:100%;width:fit-content;margin:0 auto}
footer{font-size:clamp(1.1rem,3vw,1.6rem);margin-top:1.2em}
@media print{body,main,article{background:white;color:black;margin:0;box-shadow:none}footer,h1{color:black}img{break-inside:avoid}article::after{display:none}}
</style>
</head>
<body>
<main>
<article aria-label="Poem">
<img alt="" width="800" height="134" src="${art.head.toDataURL()}">
<section>
${title?'<h1 dir="auto">'+esc(title)+'</h1>':''}
<p dir="auto">${esc(verse)}</p>
${byline?'<footer dir="auto">— '+esc(byline)+'</footer>':''}
</section>
<img alt="" width="800" height="338" src="${art.foot.toDataURL()}">
</article>
</main>
</body>
</html>`;
}

function wirePoem(ev){
  const fm=ev.closest('#fm');
  if(!fm || S.sample) return;
  const scenes=['Night lake','Sunrise','Wildflowers'];
  const alt=[
    'A full moon reflects in an alpine lake framed by pine trees.',
    'A red sail crosses the sunlit sea under a flight of gulls.',
    'Wildflowers and butterflies line a path to a cottage in the hills.'
  ];
  const prompts=[
    'Remember a door you used to walk through. What sound did it make?',
    'Write a few lines to someone without using their name. What detail gives them away?',
    'Describe the last five minutes of daylight without naming a color.',
    'Follow a sound from one room into another. Where does it change?',
    'Let a place remember a visitor. What small thing did they leave behind?',
    'Start with a smell from childhood. What do you find when you follow it?'
  ];
  const blank=()=>({title:'',byline:'',verse:'',scene:0,left:false});
  const publicText=p=>[p.title,p.verse,p.byline?'— '+p.byline:''].filter(Boolean).join('\n\n');
  // Put publication details before a bounded poem. A handwritten note after
  // the terminator must never become an extra line on the next public print.
  function describe(p,place){
    const lines=['Poetry print · '+scenes[p.scene]+(p.left?' · Left':' · Center')];
    if(p.title) lines.push('Title: '+p.title);
    if(p.byline) lines.push('Signature: '+p.byline);
    if(place) lines.push('Publication: '+place);
    if(lines.length===1 && !p.verse.trim()) return '';
    const count=p.verse.split('\n').length;
    lines.push('Poem ('+count+(count===1?' line):':' lines):'),p.verse,'— End of poem —');
    return lines.join('\n');
  }
  function restore(text){
    if(!text || text.length>2000) return;
    const lines=text.split('\n');
    const p=blank(), first=lines.shift();
    p.scene=scenes.findIndex(label=>first.startsWith('Poetry print · '+label+' · '));
    if(p.scene<0) return;
    p.left=first.endsWith(' · Left');
    function field(label){return lines[0]?.startsWith(label)?lines.shift().slice(label.length).trim():'';}
    p.title=field('Title: '); p.byline=field('Signature: ');
    const where=field('Publication: ');
    if(!lines.shift()?.startsWith('Poem (') || lines.pop()!=='— End of poem —') return;
    p.verse=lines.join('\n');
    if(p.title.length>64 || p.byline.length>48 || p.verse.length>1000 || where.length>200) return;
    if(describe(p,where)===text) return {p,where};
  }
  const existing=restore(ev.value);
  if(ev.readOnly && !existing) return;
  const link=fm.querySelector('#lnk');
  const studio=document.createElement('details');
  studio.id='poemStudio';
  studio.open=!!existing || !ev.value;
  const fields=`<div class="poem-write">
    <label class="f" for="poemTitle">Title · optional
      <input id="poemTitle" type="text" maxlength="64" dir="auto" autocomplete="off">
    </label>
    <label class="f" for="poemByline">Signature · optional
      <input id="poemByline" type="text" maxlength="48" dir="auto" placeholder="A public pen name" autocomplete="off">
    </label>
    <label class="f" for="poemVerse">Your poem
      <textarea id="poemVerse" dir="auto" maxlength="1000" rows="7" autocomplete="off"
        aria-describedby="poemMoveHint" aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
        placeholder="Write in your own words. Leave a blank line between stanzas."></textarea>
    </label>
    <div class="poem-move">
      <span id="poemSelection"></span>
      <button type="button" id="poemUp" aria-label="Move selected lines up">↑ Up</button>
      <button type="button" id="poemDown" aria-label="Move selected lines down">↓ Down</button>
    </div>
    <p class="note" id="poemMoveHint">Choose a line or select several. Move them with the buttons or Alt + ↑ / ↓.</p>
    <span id="poemMoved" class="vh" role="status"></span>
    <details class="poem-help">
      <summary>Need a starting point?</summary>
      <p id="poemPrompt" aria-live="polite">${prompts[0]}</p>
      <button type="button" class="btn link" id="poemShuffle">Another prompt ↻</button>
    </details>
  </div>`;
  const design=`<fieldset class="poem-themes">
    <legend>Illustration</legend>
    ${scenes.map((label,i)=>`<label><input type="radio" name="poemTheme" value="${i}"><span>
      <canvas aria-hidden="true" width="160" height="68"></canvas>${label}</span></label>`).join('')}
    </fieldset>
    <fieldset class="poem-align">
      <legend>Line alignment</legend>
      <label><input type="radio" name="poemAlign" value="center"><span>Center</span></label>
      <label><input type="radio" name="poemAlign" value="left"><span>Left</span></label>
    </fieldset>`;
  studio.innerHTML=`<summary>${ev.readOnly?'Your illustrated poem':'The poetry press'}</summary>
    <div class="poem-body">
      <div class="poem-layout">
        ${ev.readOnly?'':fields}
        <div class="poem-proof">
          <canvas id="poemPreview" role="img" width="800" height="1000"></canvas>
          <article id="poemReader" hidden tabindex="0" aria-label="Poem in large type">
            <canvas width="640" height="107" aria-hidden="true"></canvas>
            <h3 dir="auto"></h3><p dir="auto"></p><div dir="auto"></div>
            <canvas width="640" height="270" aria-hidden="true"></canvas>
          </article>
          <div class="poem-caption">
            <p class="note" id="poemSizing" role="status"></p>
            <button id="poemRead" type="button" class="btn link" aria-controls="poemReader" aria-expanded="false" data-export>Large type</button>
          </div>
          ${ev.readOnly?'':design}
        </div>
      </div>
      <div class="row poem-exports">
        <button class="btn tc" type="button" id="poemSave" data-export>Save print PNG</button>
        <button class="btn" type="button" id="poemHTML" data-export>Save HTML</button>
        <button class="btn" type="button" id="poemCopy" data-export>Copy poem</button>
      </div>
      <p id="poemStatus" role="status" class="note"></p>
      <label class="f" id="poemManual" hidden>Poem to copy<textarea readonly dir="auto"></textarea></label>
      <p class="note">Only the poem, title and signature go on the print and web page. Saving a file doesn’t publish it.</p>
      ${ev.readOnly?'':`<div class="poem-publish">
        <details class="poem-help">
          <summary>How do I publish it?</summary>
          <p>Post the poem on a public blog or share a public note. If you post the image, include the poem as text so more people can read it.</p>
          <p>For a standalone page, save the HTML, check it in a browser, then upload <code>index.html</code> to a website you control. Check that the link opens when you’re signed out.</p>
        </details>
        <label class="f" for="poemWhere">Where can people read it?
          <input id="poemWhere" type="text" maxlength="200" autocomplete="off" placeholder="Leave blank until you publish">
        </label>
        <p class="note">This goes in your work for Ada. Add the public link below when it’s live.</p>
        <div class="row">
          <button class="btn" id="poemInsert" type="button">Insert into my draft</button>
          <button class="btn link" id="poemCancel" type="button" hidden>Keep my work</button>
        </div>
        <p id="poemDraft" class="note" role="status"></p>
      </div>`}
    </div>`;
  (link||ev).closest('label').before(studio);

  const find=id=>studio.querySelector('#poem'+id);
  const title=find('Title'), byline=find('Byline'), verse=find('Verse'), where=find('Where');
  const canvas=find('Preview'), sizing=find('Sizing'), notice=find('Status'), manual=find('Manual');
  const reader=find('Reader'), toggle=find('Read');
  const png=find('Save'), html=find('HTML'), copy=find('Copy');
  const insert=find('Insert'), cancel=find('Cancel'), draft=find('Draft');
  const up=find('Up'), down=find('Down'), selection=find('Selection');
  const themes=[...studio.querySelectorAll('[name=poemTheme]')];
  const aligns=[...studio.querySelectorAll('[name=poemAlign]')];
  let print, art, scene=-1, revision=0, replacing=null, prompt=0;
  const description=()=>describe(print,where?.value.trim() || '');
  const linked=()=>!!ev.value && description()===ev.value;
  function updateDraft(){
    if(!insert) return;
    const work=description(), exact=linked();
    const handoff=Handoff.decode(work);
    studio.toggleAttribute('data-linked',exact);
    replacing=null;cancel.hidden=true;
    insert.disabled=!work || exact || !!handoff;
    insert.textContent=exact?'In my draft':'Insert into my draft';
    draft.textContent=exact?'This version matches your work below.':
      handoff?'Leave the handoff code out of your poem. Paste it directly into the work box.':
      'Insert the poem to keep a draft before leaving. You can add publication details later.';
  }
  function range(){
    const start=verse.selectionStart, end=verse.selectionEnd;
    const first=verse.value.slice(0,start).split('\n').length-1;
    const last=verse.value.slice(0,end>start && verse.value[end-1]==='\n'?end-1:end).split('\n').length-1;
    return {start,end,first,last};
  }
  function track(){
    if(!verse || verse.disabled) return;
    const {first,last}=range();
    const count=verse.value.split('\n').length;
    selection.textContent=first===last?'Line '+(first+1)+' of '+count:'Lines '+(first+1)+'–'+(last+1);
    up.disabled=first===0;down.disabled=last===count-1;
  }
  function display(){
    const ready=!!print.verse.trim();
    const long=print.verse.split('\n').length>24;
    const large=long || (ready && toggle.getAttribute('aria-expanded')==='true');
    toggle.hidden=long || !ready;
    toggle.textContent=large?'See print':'Large type';
    reader.hidden=!large;
    canvas.hidden=large;
    if(large){
      // Text stays selectable and can reflow independently of the print.
      reader.style.background=art.paper;
      reader.style.color=art.ink;
      reader.style.setProperty('--poem-accent',art.accent);
      const [top,h,lines,signature,bottom]=reader.children;
      h.hidden=!print.title;h.textContent=print.title;
      lines.textContent=print.verse;lines.style.textAlign=print.left?'left':'center';
      signature.hidden=!print.byline;signature.textContent='— '+print.byline;
      for(const [target,source] of [[top,art.head],[bottom,art.foot]]){
        target.getContext('2d').drawImage(source,0,0,target.width,target.height);
      }
      sizing.textContent=long?'Over 24 lines. Save the full poem as HTML or copy the text.':'Large type';
    }else{
      reader.querySelectorAll('h3,p,div').forEach(el=>{el.textContent='';});
      const proof=ready?print:{...print,title:print.title || 'Your poem',verse:''};
      const {wrapped,tall}=poemPrint(canvas,proof,art,1);
      canvas.setAttribute('aria-label',alt[scene]+' '+(ready?publicText(print):'Poem preview'));
      sizing.textContent=!ready?'Write a line to begin.':(tall?'Extended print':'8 × 10 in print')+
        (wrapped?' · Long lines wrap on the page.':'');
    }
  }
  toggle.onclick=()=>{
    toggle.setAttribute('aria-expanded',String(reader.hidden));
    display();
    if(!reader.hidden){reader.scrollTop=0;reader.focus();}
  };
  function refresh(){
    revision++;
    manual.hidden=true;manual.querySelector('textarea').value='';
    notice.textContent='';
    studio.querySelector('.pin-print')?.remove();
    if(print.scene!==scene){
      scene=print.scene;
      art=poemPlates(scene);
    }
    const ready=!!print.verse.trim();
    const long=print.verse.split('\n').length>24;
    display();
    png.disabled=!ready || long;
    copy.disabled=html.disabled=!ready;
    track();updateDraft();
  }
  function read(){
    print={title:title.value.trim(),byline:byline.value.trim(),verse:verse.value,
      left:aligns[1].checked,scene:themes.findIndex(el=>el.checked)};
    refresh();
  }
  function fill(saved){
    toggle.setAttribute('aria-expanded','false');
    print=saved?.p || blank();
    if(!ev.readOnly){
      title.value=print.title;byline.value=print.byline;verse.value=print.verse;where.value=saved?.where || '';
      themes[print.scene].checked=true;
      aligns[print.left?1:0].checked=true;
    }
    refresh();
  }
  function move(delta){
    if(verse.disabled) return;
    const {first,last,start,end}=range();
    const rows=verse.value.split('\n');
    if(first+delta<0 || last+delta>=rows.length) return;
    const shift=delta*(rows[delta<0?first-1:last+1].length+1);
    const group=rows.splice(first,last-first+1);
    rows.splice(first+delta,0,...group);
    verse.value=rows.join('\n');
    verse.focus();verse.setSelectionRange(start+shift,end+shift);
    read();
    find('Moved').textContent='Moved. '+selection.textContent;
  }

  if(!ev.readOnly){
    themes.forEach((el,i)=>{
      const thumb=el.nextElementSibling.querySelector('canvas');
      thumb.getContext('2d').drawImage(poemPlates(i,.2).foot,0,0);
    });
    for(const el of [title,byline,verse,...themes,...aligns]) el.addEventListener('input',read);
    where.oninput=updateDraft;
    for(const event of ['focus','select','keyup','pointerup','selectionchange']) verse.addEventListener(event,track);
    verse.onkeydown=e=>{
      if(!e.altKey || e.isComposing || !['ArrowUp','ArrowDown'].includes(e.key)) return;
      e.preventDefault();move(e.key==='ArrowUp'?-1:1);
    };
    up.onclick=()=>move(-1);down.onclick=()=>move(1);
    find('Shuffle').onclick=()=>{
      prompt=(prompt+1)%prompts.length;
      find('Prompt').textContent=prompts[prompt];
    };
    studio.addEventListener('keydown',e=>{
      if(e.key!=='Enter' || e.isComposing || e.target.tagName!=='INPUT') return;
      e.preventDefault();
      if(e.target===title) byline.focus();
      else if(e.target===where) insert.focus();
      else verse.focus();
    });
    ev.addEventListener('input',updateDraft);
    fm.querySelector('#discardDraft')?.addEventListener('click',e=>{
      if(e.currentTarget.hidden && !ev.value && !link?.value) fill(null);
    });
    cancel.onclick=()=>{updateDraft();insert.focus();};
    insert.onclick=()=>{
      if(ev.disabled || ev.readOnly || insert.disabled) return;
      if(ev.value && ev.value!==replacing){
        replacing=ev.value;
        draft.textContent='Replace your current work and its saved draft with this version? Your link stays as it is.';
        cancel.hidden=false;insert.textContent='Yes, replace';return;
      }
      ev.value=description();
      ev.dispatchEvent(new Event('input',{bubbles:true}));
      ev.focus();
    };
  }
  fill(existing);
  if(!ev.readOnly) watchStudio(ev,'your poem',description,linked);

  async function save(button){
    const id=revision, poster=button===png;
    button.disabled=true;
    notice.textContent=poster?'Preparing your print…':'Preparing your page…';
    try{
      let file;
      if(poster){
        const page=document.createElement('canvas');
        poemPrint(page,print,art,3);
        file=await new Promise(resolve=>page.toBlob(resolve,'image/png'));
        page.width=page.height=0;
      }else{
        file=new Blob([poemPage(print,art)],{type:'text/html;charset=utf-8'});
      }
      if(id!==revision || !studio.isConnected || !dlg.open || S.sample) return;
      await saveStudioImage(file,poster?'builder-quest-poem.png':'index.html');
      if(id===revision) notice.textContent=poster?'Print ready.':'Open index.html in a browser to check the page before publishing.';
    }catch(error){
      if(id===revision) notice.textContent=['dismissed','cancelled'].includes(error?.code)?'Save canceled.':'Couldn’t save the file. Try again or copy the poem.';
    }finally{ if(id===revision) button.disabled=false; }
  }
  png.onclick=()=>save(png);html.onclick=()=>save(html);
  copy.onclick=async ()=>{
    const id=revision, text=publicText(print);
    try{
      await navigator.clipboard.writeText(text);
      if(id!==revision) return;
      manual.hidden=true;notice.textContent='Poem copied.';
    }catch{
      if(id!==revision || !studio.isConnected || !dlg.open || S.sample) return;
      manual.hidden=false;
      const box=manual.querySelector('textarea');
      box.disabled=false;box.value=text;box.focus();box.select();
      notice.textContent='Copy the selected text.';
    }
  };
}
