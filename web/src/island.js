// Only the nine 384 × 240 base maps are shared across dialogs (~3.2 MiB of
// RGBA). Pins, labels, the grid and player text are painted on separate canvases.
const islandMaps = Array(9);
// Cells span exactly 24 × 24 pixels, from A1 in the northwest to P10 in the southeast.
function islandTerrain(style,shape=0){
  if(!Number.isInteger(style) || style<0 || style>2 || !Number.isInteger(shape) || shape<0 || shape>2){
    throw new RangeError('Unknown island terrain');
  }
  const key=3*shape+style;
  if(islandMaps[key]) return islandMaps[key];
  const canvas=document.createElement('canvas');
  const W=canvas.width=384, H=canvas.height=240, ctx=canvas.getContext('2d');
  const cells=Array(160);
  let seed=58801+137*shape;
  const random=()=> (seed=seed*16807%2147483647)/2147483647;
  const pick=values=>values[Math.floor(random()*values.length)];
  const sin=Math.sin, cos=Math.cos, round=Math.round;
  const palette=hex=>hex.split(' ').map(n=>'#'+n);
  const ice=style===1, fire=style===2;
  const channel=shape===1, lagoon=shape===2;
  const ink='#26304a', cream='#fff2c7', white='#fffce0', red='#f44648', amber='#ffb543';
  const water=palette([
    '15649f 1774ae 1289bd 129cbe 1cb6c9 45d1c6 7ce7ca cefff0',
    '343a84 384e9b 436ab8 4287c3 51a8d4 6fd1ea 9bebf3 e8ffff',
    '382969 493773 644c88 865c96 ab77a1 d596a6 ffb097 ffeaa7'
  ][style]);
  const land=palette([
    'bc7746 deb564 fcf399 d0e06d b6d858 98cc56 76b54f 53924a 397452',
    '436597 7299c2 b4e9ff e3ffff d5f3fc c2eafa 9edcea 76b7d9 5579ab',
    '764053 a45551 ed8555 ffb95b f49a4d d96941 a24946 783b47 582a48'
  ][style]);
  const leaf=palette([
    '174a49 21634e 258355 54ad49 9eda51',
    '23395a 285475 418999 89c8d8 f4feff',
    '4d2647 872f50 bd4043 f55235 ffad38'
  ][style]);
  const stone=palette([
    '394064 525982 736d91 998895 c0a399 f0c490 a5bad0 fff7d5',
    '2b3e72 415494 5778b6 6ba7ce a9d8e4 d0f0fc a5d5fc f8ffff',
    '37223f 4d2845 643244 7f4249 ac5350 d87844 ff602d ffd45c'
  ][style]);
  function r(x,y,w,h,color){
    ctx.fillStyle=color; ctx.fillRect(round(x),round(y),w,h);
  }
  function oval(x,y,a,b,color){
    for(let j=-b;j<=b;j++){
      const width=round(a*Math.sqrt(1-(j/b)**2));
      r(x-width,y+j,2*width+1,1,color);
    }
  }
  const shadow=(x,y,w)=>oval(x+2,y,w,2,'#24324436');
  function mark(x,y,value){
    cells[Math.floor(y/24)*16+Math.floor(x/24)]=value;
  }

  // Signed distance from several overlapping headlands. Warping the coordinates
  // breaks straight shores into tiny coves, then distance bands add sand and surf.
  const image=ctx.createImageData(W,H), pixels=image.data;
  const rgb=[...water,...land].map(hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)));
  const elevation=new Float32Array(W*H);
  const lobes=[[149,106,102,69],[209,85,89,58],[258,122,77,60],[120,155,52,46],
    [292,157,32,35],[62,105,30,21],[314,88,33,21],[57,58,13,9],[335,193,20,12]];
  if(ice) lobes.push([116,56,40,28],[81,179,19,19],[307,53,18,12]);
  if(fire) lobes.push([261,60,50,34],[156,188,15,15],[318,160,27,19]);
  if(channel) lobes.push([105,53,27,31],[264,112,41,81],[285,50,23,25]);
  if(lagoon) lobes.push([171,161,84,38],[106,76,28,51],[290,91,45,50]);
  const stream=y=>channel?177+7*sin(y*.082)+2*sin(y*.19):178+12*sin(y*.082)+6*sin(y*.19)+.23*(145-y);
  // Store x, y and both radii together. This loop visits each headland for
  // every pixel, so avoid unpacking nested arrays with an iterator.
  const heads=new Float64Array(lobes.flat());
  function landHeight(u,v){
    let level=-999;
    for(let j=0;j<heads.length;j+=4){
      const b=heads[j+3], dy=v-heads[j+1];
      // Vertical distance alone bounds how much this headland can contribute.
      if(b-Math.abs(dy)<=level) continue;
      const sx=(u-heads[j])/heads[j+2], sy=dy/b;
      const d=Math.sqrt(sx*sx+sy*sy);
      level=Math.max(level,(1-d)*b);
    }
    return level;
  }
  function paintRow(y){
    const flow=stream(y), offset=3*sin(y*.18), width=Math.max(0,104-y)*.2;
    const bend=1.15*sin(y*.29), riverRow=!channel && y>=84 && y<(lagoon?108:184);
    for(let x=0;x<W;x++){
      const i=y*W+x;
      const u=x+offset+5*sin(y*.09+x*.06)+1.8*cos(x*.31-y*.35)+sin(y*.9+x*.4);
      const v=y+2.5*sin(x*.15)+3*cos(y*.08+x*.07)+1.7*sin(x*.33+y*.37)+sin(x*.6+y*.8);
      let level=landHeight(u,v);
      // Scallop a harbor into the south. A river runs down from the high ridge.
      const bay=Math.sqrt(((u-211)/1.32)**2+(v-197)**2)-(lagoon?17:39);
      level=Math.min(level,bay);
      const delta=Math.abs(x-flow);
      if(channel) level=Math.min(level,delta-10-width-bend);
      if(lagoon){
        const lake=Math.sqrt(((u-173)/1.35)**2+(v-125)**2)-31;
        level=Math.min(level,lake);
      }
      const river=riverRow && delta<6+Math.max(0,y-148)*.3;
      if(river) level=Math.min(level,delta-5.1-Math.max(0,y-148)*.28);
      elevation[i]=level;
      const texture=sin(x*.27+y*.34)+sin(y*.33-x*.11)+random()*.9;
      const ripple=texture+sin(y*2+x*.1)*1.4;
      let tone;
      if(level<0){
        const depth=level+ripple;
        tone=river? (level>-1.1?6:level>-2.1?5:3)
          :level>-1.35?7:depth>-4?6:depth>-8?5:depth>-13?4:depth>-22?3:depth>-30?2:depth>-41?1:0;
      }else{
        const h=level+.5*texture;
        tone=8+(level<1.2?0:h<2?1:h<5?2:h<7?3:h<10?4:h<16?5:
          Math.min(7,Math.max(4,Math.floor(5.45+texture*.33+sin(x*.104+y*.12)*.48+cos(y*.22-x*.08)*.48))));
      }
      const color=rgb[tone];
      pixels[i*4]=color[0];pixels[i*4+1]=color[1];pixels[i*4+2]=color[2];pixels[i*4+3]=255;
      if(x%24===12 && y%24===12){
        mark(x,y,river?'river':lagoon && level<0 && y>=100 && y<157 && x>130 && x<214?'lagoon':
          channel && level<0 && delta<16 && y>46 && y<157?'channel':
          level<-15?'open sea':level<0?'shallows':level<6?'coast':ice?'snowfield':fire?'foothills':'meadow');
      }
    }
  }
  for(let y=0;y<H;y++) paintRow(y);
  ctx.putImageData(image,0,0);
  for(let i=0;i<2000;i++){
    const x=Math.floor(random()*W), y=Math.floor(random()*H);
    const h=elevation[y*W+x];
    if(h<-2){
      r(x,y,1+Math.floor(random()*7),1,random()<.5?'#f6ffff42':'#192c691f');
      if(random()<.095) r(x+2,y-1,3,1,white);
    }else if(h>7){
      r(x,y,2,1,pick([land[7],land[3],land[5]]));
      if(i%18===0){r(x,y-1,1,2,cream);r(x+2,y,1,1,red);}
    }
  }
  function star(x,y,c){r(x-2,y,5,1,c);r(x,y-2,1,5,c);}
  for(const [x,y] of [[53,36],[349,143],[355,147],[175,208],[177,22],[76,212],[30,174],[265,213],[14,79],[227,185]]) star(x,y,white);

  // A winding trail connects both settlements and crosses the river.
  function trail(points){
    for(let i=1;i<points.length;i++){
      const [a,b]=points[i-1], [x,y]=points[i];
      const length=Math.ceil(Math.hypot(x-a,y-b));
      for(let j=0;j<=length;j++){
        const u=round(a+(x-a)*j/length), v=round(b+(y-b)*j/length+1.3*sin(j*.23));
        if(elevation[v*W+u]<3) continue;
        oval(u,v,3,2,'#a76a4a'); oval(u,v,2,1,ice?'#fff8de':'#ffdb8a');
        if(random()<.3) r(u,v,1,1,'#dc964e');
      }
    }
  }
  trail([[73,106],[104,101],[127,118],[150,128],[184,129],[225,133],[242,146],[277,149],[298,168]]);
  trail([[116,175],[105,151],[127,118]]);
  trail([[242,146],[263,117],[303,99],[319,86]]);
  if(lagoon) trail([[116,175],[142,178],[172,162],[215,165],[242,146]]);
  function bridge(x,y){
    r(x-15,y-5,31,13,ink);
    for(let i=-14;i<15;i+=3){
      r(x+i,y-4,2,10,'#cc7846');r(x+i,y-4,2,7,'#ffbe67');r(x+i,y-4,2,2,cream);
    }
    for(const a of [-14,-5,4,13]) for(const b of [-8,3]){
      r(x+a-1,y+b,3,6,ink);r(x+a,y+b,1,4,amber);r(x+a-1,y+b,3,1,cream);
    }
    mark(x,y,'bridge');
  }
  function tree(x,y,kind){
    shadow(x,y,4);
    r(x-1,y-6,3,7,ink);r(x,y-6,1,6,'#bd7942');
    if(kind){
      for(let j=0;j<3;j++){
        const w=5-j;
        for(let k=0;k<=w;k++){
          const row=y-3-j*4-k;
          r(x-w+k,row,(w-k)*2+1,1,leaf[0]);
          if(k<w){
            r(x-w+k+1,row-1,w-k+1,1,leaf[3]);
            r(x,row-1,w-k,1,leaf[1]);
          }
        }
        r(x-w+1,y-5-j*4,2,1,leaf[4]);
      }
    }else{
      oval(x,y-8,6,6,leaf[0]);oval(x,y-9,5,5,leaf[1]);
      oval(x-1,y-10,5,4,leaf[2]);oval(x-2,y-12,4,3,leaf[3]);
      r(x-4,y-13,4,2,leaf[4]);r(x+1,y-11,2,1,leaf[4]);r(x-3,y-8,2,1,leaf[4]);
    }
  }
  function grove(cx,cy,w,h,n){
    const trees=Array.from({length:n},()=>[round(cx+(random()-.5)*w),round(cy+(random()-.5)*h)]);
    for(const [x,y] of trees.sort((a,b)=>a[1]-b[1])){
      if(elevation[y*W+x]<6) continue;
      tree(x,y,ice || y<102 || random()<.4);
      if(Math.abs(x%24-12)<7 && Math.abs(y%24-12)<8) mark(x,y,'woods');
    }
  }
  for(const place of [[104,75,58,28,42],[83,130,26,28,15],[141,153,32,29,17],[207,111,29,31,18],
    [262,74,37,17,12],[295,122,36,21,17],[243,98,32,16,10],[308,150,17,21,8]]) grove(...place);
  tree(55,59,false);tree(63,61,true);mark(55,59,'wooded islet');

  // Faceted peaks with a broken snow line or streams of lava, depending on the climate.
  function peak(cx,y,w,h){
    oval(cx+5,y,w,5,'#2a33513b');
    for(let i=0;i<h;i++){
      const width=round(w*(i+1)/h)+round(1.2*sin(i*.82));
      const ridge=round(i*.09+sin(i*.53)*1.5);
      for(let j=-width;j<=width;j++){
        const face=(j-ridge)/(width+1);
        const slope=sin(face*19+i*.07)+cos(face*7)+random()*.9;
        const line=h*(ice?.54:fire?.16:.31)+4*sin(j*.57)+2*cos(j*.9)+random()*1.5;
        let color=j===-width||j===width?0:face>0?(slope>.32?2:1):slope>1?5:slope>0?4:3;
        if(i<line && color) color=face>0?6:7;
        if(fire && (Math.abs(j-i*.34+2*sin(i*.45))<2 || Math.abs(j+i*.44+sin(i*.58))<1.3)) color=6;
        r(cx+j,y-h+i,1,1,stone[color]);
      }
    }
    if(fire){oval(cx,y-h+5,6,2,stone[0]);r(cx-4,y-h+4,9,2,amber);}
    mark(cx,y-h*.5,fire?'volcano':'summit');
  }
  const peaks=channel?[[97,74,25,39],[224,83,32,63],[135,86,30,51],[254,75,24,39],[139,92,21,25]]:
    [[132,82,27,40],[208,77,30,46],[167,86,38,66],[230,86,20,35],[144,94,21,33]];
  for(const args of peaks) peak(...args);
  for(let i=0;i<23;i++){
    const x=130+round(random()*108),y=83+round(random()*11);
    if(Math.abs(x-stream(y))>11 && elevation[y*W+x]>4) tree(x,y,true);
  }
  if(!channel){
    const falls=round(stream(87));
    r(falls-9,81,19,15,stone[0]); r(falls-7,80,15,14,water[4]);
    for(let i=-7;i<8;i+=3) r(falls+i,80,2,11+round(random()*4),pick([white,water[6],water[2]]));
    for(let i=0;i<12;i++) oval(falls+round(random()*16)-8,95-round(random()*3),2,1,white);
    mark(falls,88,'falls');
  }
  if(!lagoon) bridge(round(stream(129)),129);
  // Hand-built settlements. All sprites share the same light direction.
  function banner(x,y,color){
    r(x,y,1,11,ink);r(x,y-1,2,2,amber);
    r(x+1,y+1,8,4,color);r(x+7,y+3,5,4,color);r(x+1,y+1,6,1,cream);
  }
  function roof(x,y,w,color){
    for(let i=w;i>=0;i--){
      const row=y+i-w;
      r(x-i-1,row,2*i+3,1,ink);
      if(i){r(x-i,row,2*i+1,1,color); r(x-i,row,2,1,cream);
        r(x+1,row,i,1,'#50243e5e');
        if(i%3===0) r(x-1,row,2,1,amber);
      }
    }
    r(x-w-1,y+1,2*w+3,1,ink);
  }
  function house(x,y,color){
    shadow(x,y,9);
    r(x-7,y-10,15,11,ink);r(x-6,y-9,13,9,'#ffc16d');r(x+3,y-9,3,9,'#bf704b');
    r(x-4,y-5,4,5,ink);r(x-3,y-4,2,4,'#84543c');
    r(x+1,y-6,4,4,ink);r(x+2,y-5,2,2,cream);
    r(x+3,y-17,4,7,ink);r(x+4,y-16,2,4,'#e36e41');
    roof(x,y-9,8,color);mark(x,y-6,'village');
  }
  function tower(x,y,lamp){
    shadow(x,y,11);
    for(let i=0;i<24;i++){
      const w=i>15?7:i>6?6:5;
      r(x-w,y-23+i,2*w+1,1,ink);
      const band=lamp && (i%10)<5;
      r(x-w+1,y-23+i,2*w-1,1,band?red:cream);
      r(x+2,y-23+i,w-2,1,band?'#a53346':'#c39877');
    }
    r(x-2,y-7,5,7,ink);r(x-1,y-6,3,6,'#844637');
    r(x-2,y-15,3,5,ink);r(x-1,y-14,1,3,amber);
    r(x-8,y-24,17,3,ink);r(x-6,y-31,13,8,ink);
    for(const p of [-4,0,4]){
      r(x+p-1,y-29,3,5,lamp?amber:water[4]);r(x+p-1,y-29,2,3,white);
    }
    roof(x,y-32,7,lamp?red:'#4074ac');
    banner(x,y-47,lamp?'#ffca52':red);
    mark(x,y-12,lamp?'lighthouse':'keep');
  }
  for(let j=0;j<4;j++){
    r(119,93+j*4,23,4,'#95613e');
    for(let i=0;i<11;i++) r(120+i*2,93+j*4,1,3,(i+j)%2?amber:cream);
  }
  house(103,97,red);house(84,101,'#3892af');house(112,116,'#e87a30');
  mark(130,100,'fields');
  house(252,130,red);house(274,136,'#4179a7');house(260,147,red);house(281,151,'#ec833b');
  tower(307,96,false);
  tower(122,181,true);
  function pier(x,y){
    for(let i=0;i<9;i++){
      r(x-5,y+i*3,11,3,ink);r(x-4,y+i*3,9,2,i%3?'#df9149':'#f5bb67');
      if(i%3===0) for(const dir of [-1,1]){
        r(x+dir*5-1,y+i*3-2,3,5,ink);r(x+dir*5,y+i*3-2,1,2,cream);
      }
    }
    mark(x,y+10,'pier');
  }
  pier(lagoon?220:232,lagoon?171:151);
  function ship(x,y){
    oval(x,y+3,17,2,'#1a254e68');r(x-18,y+3,13,1,white);r(x+4,y+4,12,1,white);
    for(let i=0;i<6;i++){
      r(x-15+i,y-5+i,31-2*i,1,ink);
      if(i<4) r(x-13+i,y-5+i,27-2*i,1,i===0?amber:'#ad5e39');
    }
    banner(x-3,y-32,red);r(x-3,y-27,2,22,ink);
    for(let j=0;j<16;j++){
      const w=round(j*.75);
      r(x,y-24+j,w+1,1,ink);
      if(w>0) r(x,y-24+j,w,1,j>12?'#f9c677':cream);
      if(j>4) r(x-4-w,y-24+j,w,1,j%5===0?'#fc6d51':white);
    }
    mark(x,y-10,'anchorage');
  }
  ship(204,205);ship(39,157);
  if(channel) ship(171,49);
  if(lagoon) ship(171,139);
  function ruins(x,y){
    for(let i=0;i<3;i++){
      const a=x+i*7;
      shadow(a,y,4);
      const h=i===0?14:i===1?9:18;
      r(a-2,y-h,6,h,stone[0]);r(a-1,y-h,3,h-1,stone[3]);
      r(a-2,y-h,2,h-2,stone[5]);r(a-3,y-h-1,8,2,ink);
      r(a-3,y-h-2,8,2,cream);r(a-3,y-1,8,2,stone[1]);
    }
    mark(x+7,y,'ruins');
  }
  ruins(327,194);
  // The weather changes more than the palette. Ice floes, reefs and fumaroles
  // give the uncharted corners a few little discoveries of their own.
  function rock(x,y,size){
    oval(x,y,size+2,1,water[6]);
    const h=ice?size+3:size;
    for(let j=0;j<h;j++){
      const w=round((h-j)*size/h);
      r(x-w,y-j,w*2+1,1,stone[1]);
      r(x-w,y-j,w+1,1,ice?stone[6]:stone[3]);
      r(x-w,y-j,Math.max(1,w-1),1,ice?white:stone[5]);
    }
  }
  for(const [x,y,s] of [[40,69,3],[45,67,2],[86,202,5],[94,204,2],[355,168,4],[350,171,2],[321,22,3]]) rock(x,y,s);
  if(ice){
    for(const [x,y,s] of [[294,206,9],[283,209,5],[305,211,3],[39,177,5],[230,21,5]]) rock(x,y,s);
    mark(294,206,'ice floes');
  }else if(fire){
    for(const [x,base,,h] of peaks.slice(0,3)){
      const y=base-h;
      for(let i=0;i<7;i++){
        const u=x+i*1.8, v=y-i*2.6-2;
        oval(u,v,3+i,2+Math.floor(i/2),'#37243b72');
        r(u-3,v,2,1,amber);
      }
    }
  }else{
    for(const [x,y] of [[293,208],[286,212],[305,211],[226,26],[30,106]]){
      oval(x,y,4,1,water[5]);
      for(let i=0;i<4;i++) r(x-3+2*i,y-(i%3)-2,1,2+i%3,'#ff8872');
    }
    mark(293,208,'reef');
  }
  // A ring of tents and a signal fire above the southern cove.
  for(const [x,y] of [[291,174],[300,168]]){
    shadow(x,y,5);
    for(let i=0;i<7;i++){
      r(x-i,y-6+i,2*i+1,1,ink);
      if(i>0) r(x-i+1,y-6+i,2*i-1,1,i%3?cream:red);
      if(i>3) r(x-1,y-6+i,3,1,ink);
    }
  }
  r(300,175,6,1,ink); r(301,172,4,3,red);r(302,171,2,3,amber);
  mark(300,174,'camp');
  // A tiny compass and seabirds out over the water.
  for(const [x,y] of [[85,33],[72,28],[78,40],[268,27],[278,23],[278,30],[320,40],[64,186]]){
    r(x-4,y,3,1,ink);r(x+2,y,3,1,ink);r(x-1,y+1,3,1,ink);
    r(x-3,y-1,2,1,white);r(x+2,y-1,2,1,white);
  }
  const cx=352,cy=32;
  for(const radius of [16,14,13,11]) oval(cx,cy,radius,radius,({16:ink,14:amber,13:cream,11:water[1]})[radius]);
  for(const [dx,dy] of [[1,0],[0,1],[-1,0],[0,-1]]){
    for(let k=0;k<21;k++){
      const w=round((20-k)*.25);
      for(let j=-w;j<=w;j++) r(cx+k*dx+j*dy,cy+k*dy+j*dx,1,1,
        Math.abs(j)===w?ink:dy===-1?j<0?red:'#ff9171':j<0?cream:'#d48f55');
    }
  }
  oval(cx,cy,4,4,ink);oval(cx,cy,2,2,amber);
  for(const j of [0,4]) r(cx-2+j,3,1,6,white);
  for(let i=0;i<5;i++) r(cx-2+i,3+i,1,1,white);
  return islandMaps[key]={canvas,cells};
}


// Capture the map in readable work, with no opaque state or separate storage.
// Reopen only an exact chart. Free-form submissions stay in the evidence field.
function wireIsland(ev){
  const fm=ev.closest('#fm');
  if(!fm || S.sample) return;
  const climates=['Highlands','Frost','Ember'];
  const coasts=['Crescent','Channel','Lagoon'];
  const outlines=[
    'M3 6H6V3H10V4H15V2H19V4H23V6H26V10H24V14H19V12H16V10H12V14H10V16H5V13H3V10H1V7H3Z',
    'M2 7H4V4H7V2H10V3H12V6H14V9H12V13H10V16H5V13H3V10H1V7ZM16 4H18V2H22V4H24V6H27V10H24V14H19V12H15V10H17V7H16Z',
    'M3 6H6V3H10V4H15V2H19V4H23V6H26V10H24V14H18V15H12V14H10V16H5V13H3V10H1V7H3ZM10 7V9H8V11H12V12H16V10H18V8H15V7Z'
  ];
  const letters='ABCDEFGHIJKLMNOP';
  const ref=at=>letters[at%16]+(Math.floor(at/16)+1);
  const grid='Grid: A–P from west to east, 1–10 from north to south.';
  const terrain=chart=>islandTerrain(chart.style,chart.shape);
  const blank=()=>({title:'',style:0,shape:0,storyAt:0,story:'',pins:Array.from({length:8},()=>({at:-1,name:''}))});
  const mapHeading=m=>climates[m.style]+' island map · '+coasts[m.shape];
  function describe(map){
    const rows=[mapHeading(map),grid];
    if(map.title.trim()) rows.push('Name: '+map.title.trim());
    map.pins.forEach(({at,name},i)=>{
      if(at<0 && !name.trim()) return;
      const position=at<0?'Unplaced':ref(at)+' ('+terrain(map).cells[at]+')';
      rows.push((i+1)+'. '+position+(name.trim()?': '+name.trim():''));
    });
    if(map.story.trim()) rows.push('Story for place '+(map.storyAt+1)+': '+map.story.trim());
    return rows.length>2?rows.join('\n'):'';
  }
  function parse(text){
    if(!text || text.length>2400) return;
    const result=blank();
    const rows=text.split('\n');
    result.style=climates.findIndex(c=>rows[0].startsWith(c+' island map'));
    result.shape=coasts.findIndex(c=>rows[0].endsWith(' · '+c));
    if(result.style<0 || result.shape<0 || rows[1]!==grid) return;
    for(let i=2;i<rows.length;i++){
      if(rows[i].startsWith('Name: ')){
        result.title=rows[i].slice(6);
        if(result.title.length>42) return;
        continue;
      }
      const story=/^Story for place ([1-8]): (.*)$/.exec(rows[i]);
      if(story){
        result.storyAt=Number(story[1])-1;
        result.story=[story[2],...rows.slice(i+1)].join('\n');
        if(result.story.length>480) return;
        break;
      }
      const place=/^([1-8])\. (?:Unplaced|([A-P])(10|[1-9]) \([a-z ]+\))(?:: (.+))?$/.exec(rows[i]);
      if(!place) return;
      const [,number,letter,row,name='']=place;
      const at=letter?letters.indexOf(letter)+(Number(row)-1)*16:-1;
      if(name.length>32 || (at>=0 && result.pins.some(p=>p.at===at))) return;
      result.pins[Number(number)-1]={at,name};
    }
    if(describe(result)===text) return result;
  }

  const restored=parse(ev.value);
  let map=restored || blank();
  const host=document.createElement('details');
  host.id='islandStudio';
  host.open=!!restored || !ev.value;
  host.innerHTML=`<summary>Island atlas</summary>
    <div class="isle-body">
      <div class="isle-pair">
        <label class="f">Island name<input id="islandTitle" type="text" maxlength="42" placeholder="Your island" autocomplete="off"></label>
        <label class="f">Landscape<select id="islandStyle">${climates.map((c,i)=>'<option value="'+i+'">'+c+'</option>').join('')}</select></label>
      </div>
      <div class="isle-shapes" role="group" aria-label="Coastline">
        ${coasts.map((coast,i)=>`<button type="button" data-coast="${i}">
          <svg viewBox="0 0 28 18" width="35" height="23" aria-hidden="true" shape-rendering="crispEdges">
            <rect width="28" height="18" fill="var(--isle-water)"/>
            <path d="${outlines[i]}" fill="var(--isle-land)" stroke="#fff3d0" fill-rule="evenodd"/>
          </svg>${coast}</button>`).join('')}
      </div>
      <div class="isle-nav">
        <p id="islandGuide">Tap to place or move a pin. On a keyboard, use the arrow keys and Enter.</p>
        <label class="isle-check"><input id="islandGrid" type="checkbox"> Grid</label>
        <label class="isle-check"><input id="islandZoom" type="checkbox"> Zoom</label>
      </div>
      <div class="isle-board">
        <div id="islandWindow">
          <div class="isle-chart">
            <div class="isle-cols" aria-hidden="true">${[...letters].map(c=>'<span>'+c+'</span>').join('')}</div>
            <div class="isle-rows" aria-hidden="true">${Array.from({length:10},(_,i)=>'<span>'+(i+1)+'</span>').join('')}</div>
            <button id="islandPlot" type="button" aria-describedby="islandGuide">
              <canvas id="islandMap" width="1536" height="960" aria-hidden="true"></canvas>
              <i hidden aria-hidden="true"></i>
            </button>
          </div>
        </div>
        <div class="isle-strip">
          <span role="status" id="islandSpot"></span>
          <button type="button" id="islandUndo" disabled>↶ Undo move</button>
        </div>
      </div>
      <div class="isle-pair">
        <label class="f"><span id="islandActive">Name pin 1</span><input id="islandName" type="text" maxlength="32" autocomplete="off" placeholder="A place you invent"></label>
        <label class="f">Position<select id="islandCell"><option value="-1">No pin</option></select></label>
      </div>
      <div class="isle-key-title">
        <strong>Map key</strong> <span class="note" id="islandCount" role="status"></span>
        <button type="button" class="btn link" id="islandNext">Next pin →</button>
      </div>
      <div class="isle-key" role="group" aria-label="Choose a place to edit">
        ${map.pins.map((_,i)=>'<button type="button" data-pin="'+i+'"><b>'+(i+1)+'</b><span></span><small></small></button>').join('')}
        <button type="button" id="islandAdd">+ Add place</button>
      </div>
      <label class="f">Which place has a story?<select id="islandSubject"></select></label>
      <label class="f">Tell its story in a sentence or two
        <textarea id="islandStory" maxlength="480" rows="3" placeholder="What happened there that people still talk about?"></textarea>
      </label>
      <details class="isle-transcript">
        <summary>Map description</summary>
        <p id="islandDescription"></p>
      </details>
      <div class="isle-print">
        <label class="isle-check"><input type="checkbox" id="islandInclude"> Include the story in the PNG</label>
        <p class="note">The PNG shows your island name and map key. Only pins with both a name and a position appear.</p>
        <div class="row">
          <button class="btn" type="button" data-export id="islandSave">Save map PNG</button>
          <button class="btn tc" type="button" id="islandInsert">Insert into my draft</button>
          <button class="btn link" type="button" id="islandCancel" hidden>Keep my work</button>
        </div>
        <p class="note" role="status" id="islandStatus"></p>
      </div>
    </div>`;
  const find=id=>host.querySelector('#island'+id);
  const title=find('Title'), style=find('Style'), name=find('Name'), cell=find('Cell');
  const subject=find('Subject'), story=find('Story'), description=find('Description');
  const plot=find('Plot'), canvas=find('Map'), gridToggle=find('Grid'), target=plot.querySelector('i');
  const zoom=find('Zoom'), viewport=find('Window'), shapes=host.querySelectorAll('[data-coast]');
  const key=[...host.querySelectorAll('[data-pin]')], next=find('Next'), add=find('Add'), undo=find('Undo');
  const activeLabel=find('Active'), spot=find('Spot'), count=find('Count');
  const include=find('Include'), save=find('Save'), insert=find('Insert'), cancel=find('Cancel'), status=find('Status');
  const located=p=>p.at!==-1 && !!p.name.trim();
  const indexAt=at=>map.pins.findIndex(p=>p.at===at);
  let current=0, shown=5, cursor=71, replacing=null, printing=false, revision=0;
  const history=[];
  for(let i=0;i<8;i++) subject.add(new Option('',i));

  const navy='#17273e', cream='#fff3ce', red='#ba3345', gold='#f5c052';
  function marker(ctx,x,y,n,active=false){
    ctx.save();
    ctx.translate(x,y);
    function circle(radius,color){
      ctx.fillStyle=color; ctx.beginPath(); ctx.arc(0,0,radius,0,2*Math.PI); ctx.fill();
    }
    circle(43,navy);circle(37,active?gold:cream);circle(30,active?red:navy);
    ctx.textAlign='center';
    ctx.font='700 49px Inter,sans-serif';
    ctx.fillStyle='#fff9e5';ctx.fillText(n,0,18);
    ctx.restore();
  }
  function paint(ctx,preview){
    ctx.save();
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(terrain(map).canvas,0,0,1536,960);
    if(gridToggle.checked){
      ctx.fillStyle='#112c515c';
      for(let x=96;x<1536;x+=96) ctx.fillRect(x-1,0,3,960);
      for(let y=96;y<960;y+=96) ctx.fillRect(0,y-1,1536,3);
    }
    map.pins.forEach((pin,i)=>{
      if(pin.at===-1 || (!preview && !located(pin))) return;
      marker(ctx,pin.at%16*96+48,Math.floor(pin.at/16)*96+48,i+1,preview && current===i);
    });
    ctx.restore();
  }

  // The exported sheet is rendered from the visible map and its key. No draft
  // text, player identity or story is copied into it implicitly.
  function sheet(){
    const print=document.createElement('canvas'), ctx=print.getContext('2d');
    const display=size=>'700 '+size+'px "Pixelify Sans",monospace';
    const textFont='500 39px Inter,sans-serif';
    const upper=map.title.trim() || climates[map.style]+' Island';
    ctx.font=display(86);
    const heading=comicLines(ctx,upper,1410);
    const top=192+heading.length*88;
    const entries=map.pins.map((p,i)=>({...p,i})).filter(located);
    ctx.font=display(45);
    let y=top+1096;
    const rows=[];
    for(let i=0;i<entries.length;i+=2){
      const pair=entries.slice(i,i+2).map(p=>({...p,lines:comicLines(ctx,p.name.trim(),578)}));
      rows.push({y,pair});
      y+=Math.max(...pair.map(p=>p.lines.length))*50+88;
    }
    const lines=[];
    if(include.checked && map.story.trim() && located(map.pins[map.storyAt])){
      ctx.font=textFont;
      lines.push(...comicLines(ctx,map.story.trim().replace(/\s+/gu,' '),1440));
    }
    const h=print.height=y+72+(lines.length?150+lines.length*56:0);
    print.width=1728;
    function rect(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h);}
    function write(text,x,y,font,color=navy,align='left',width=1500){
      ctx.font=font;ctx.fillStyle=color;ctx.textAlign=align;ctx.fillText(text,x,y,width);
    }
    const parchment='#ffefca', brass='#bc8245';
    rect(0,0,1728,h,navy);rect(14,14,1700,h-28,gold);rect(22,22,1684,h-44,navy);
    rect(34,34,1660,h-68,parchment);rect(34,34,1660,top-96,navy);
    for(const x of [36,1692]) for(const row of [36,h-36]){
      rect(x-20,row-6,40,12,gold); rect(x-6,row-20,12,40,gold); rect(x-6,row-6,12,12,red);
    }
    const banner='ISLAND ATLAS   ◆   '+climates[map.style].toUpperCase()+'   /   '+coasts[map.shape].toUpperCase();
    write(banner,864,94,display(38),gold,'center',816);
    for(const x of [96,1300]){
      rect(x,73,332,4,brass);
      for(let i=0;i<3;i++){rect(x+150+i*16,69,10,12,gold);}
    }
    heading.forEach((line,i)=>write(line,864,176+i*88,display(86),cream,'center'));
    rect(86,top-10,1556,980,navy);rect(92,top-4,1544,968,brass);
    ctx.save();ctx.translate(96,top);paint(ctx,false);ctx.restore();
    for(let i=0;i<16;i++) write(letters[i],144+96*i,top-23,display(36),navy,'center');
    for(let i=0;i<10;i++) write(i+1,60,top+61+i*96,display(33),navy,'center');
    write('MAP KEY',96,top+1044,display(48));
    rect(330,top+1026,1302,4,brass);
    for(const row of rows) row.pair.forEach((place,i)=>{
      const x=100+782*i;
      marker(ctx,x+40,row.y+26,place.i+1,false);
      write(ref(place.at)+'  /  '+terrain(map).cells[place.at].toUpperCase(),x+108,row.y+6,'700 29px Inter,sans-serif',red);
      place.lines.forEach((line,j)=>write(line,x+108,row.y+57+j*50,display(45),navy,'left',590));
    });
    if(lines.length){
      rect(96,y,1536,126+lines.length*56,'#f6daaa');
      rect(96,y,12,126+lines.length*56,red);
      write('The story of '+map.pins[map.storyAt].name.trim(),144,y+66,display(46),red,'left',1440);
      lines.forEach((line,i)=>write(line,144,y+128+i*56,textFont,navy,'left',1440));
    }
    return print;
  }
  const cellName=at=>ref(at)+' · '+terrain(map).cells[at];
  const registered=()=>ev.readOnly || ev.disabled;
  function actions(){
    const work=describe(map);
    const blocked=!!Handoff.decode(work);
    const named=map.pins.filter(located).length;
    description.textContent=work || 'Your island name, numbered places and story will appear here.';
    count.textContent=named===1?'1 labeled place':named+' labeled places';
    include.disabled=!map.story.trim() || !located(map.pins[map.storyAt]);
    if(include.disabled) include.checked=false;
    save.disabled=printing || !named;
    insert.hidden=registered();
    insert.disabled=blocked || !work || work===ev.value;
    cancel.hidden=true; replacing=null;
    insert.textContent='Insert into my draft';
    status.textContent=registered()?'Your completed work stays as it was. You can still edit and download this map.':
      blocked?'Remove the handoff code before inserting this map.':
      work && work===ev.value?'This map matches your work below.':
      !work?'Place and name a pin to download a map.':
      'Insert your description to keep the map in your draft, even if it’s unfinished.';
  }
  function changed(){
    revision++;
    host.querySelector('.pin-print')?.remove();
    actions();
  }
  function updateKey(){
    key.forEach((button,i)=>{
      const pin=map.pins[i];
      button.hidden=i>=shown;
      button.setAttribute('aria-pressed',String(i===current));
      button.querySelector('span').textContent=pin.name.trim() || (pin.at===-1?'New place':'Name this pin');
      button.querySelector('small').textContent=pin.at===-1?'—':ref(pin.at);
      const option=subject.options[i];
      option.hidden=i>=shown;
      option.textContent=(i+1)+' · '+(pin.name.trim() || (pin.at<0?'Unnamed place':cellName(pin.at)));
    });
    add.hidden=shown===8;
    subject.value=map.storyAt;
  }
  function showCursor(at,visible){
    cursor=at;
    target.style.left=at%16*6.25+'%';
    target.style.top=Math.floor(at/16)*10+'%';
    target.hidden=!visible;
    const existing=indexAt(at);
    const choose=existing>=0 && existing!==current;
    const action=choose?'Select pin '+(existing+1):'Place pin '+(current+1);
    plot.setAttribute('aria-label',action+' at '+cellName(at));
    const pin=map.pins[current];
    const label=visible?(choose?'Pin '+(existing+1)+' · ':'')+cellName(at):
      pin.at<0?'Place pin '+(current+1)+' on the map':'Pin '+(current+1)+' · '+cellName(pin.at);
    if(spot.textContent!==label) spot.textContent=label;
  }
  function select(i){
    current=i;
    const pin=map.pins[i];
    activeLabel.textContent='Name pin '+(i+1);
    name.value=pin.name;
    cell.value=pin.at;
    for(let j=0;j<160;j++){
      const other=indexAt(j);
      const option=cell.options[j+1], taken=other!==-1 && other!==i;
      if(option.disabled!==taken) option.disabled=taken;
    }
    updateKey();
    undo.disabled=history.length===0;
    showCursor(pin.at<0?cursor:pin.at,plot.matches(':focus-visible'));
    paint(canvas.getContext('2d'),true);
  }
  function landscape(){
    host.style.setProperty('--isle-water',['#176da8','#404c97','#643f80'][map.style]);
    host.style.setProperty('--isle-land',['#b0dc64','#afe9fc','#f08143'][map.style]);
    shapes.forEach((button,i)=>button.setAttribute('aria-pressed',String(map.shape===i)));
    // Generate labels from the base map once per landscape, off the live select.
    const positions=terrain(map).cells.map((label,j)=>new Option(ref(j)+' · '+label,j));
    cell.replaceChildren(new Option('No pin',-1),...positions);
    select(current);
  }
  function place(at){
    const other=at>=0?indexAt(at):-1;
    if(other!==-1){ select(other); return; }
    const pin=map.pins[current];
    if(pin.at===at) return;
    history.push({i:current,at:pin.at});
    if(history.length>60) history.shift();
    pin.at=at;
    select(current); changed();
  }
  function start(){
    title.value=map.title;
    style.value=map.style;
    story.value=map.story;
    current=0; shown=5; cursor=71;
    history.length=0;
    map.pins.forEach((p,i)=>{ if(p.at>=0 || p.name || map.storyAt===i) shown=Math.max(shown,i+1); });
    const first=map.pins.findIndex(p=>!located(p));
    if(first>0 && first<shown) current=first;
    include.checked=false;
    landscape(); changed();
  }
  const pointerCell=e=>{
    const rect=canvas.getBoundingClientRect();
    const x=Math.min(15,Math.max(0,Math.floor(16*(e.clientX-rect.left)/rect.width)));
    const y=Math.min(9,Math.max(0,Math.floor(10*(e.clientY-rect.top)/rect.height)));
    return y*16+x;
  };
  function center(at){
    if(!zoom.checked) return;
    const gutter=gridToggle.checked?20:0;
    viewport.scrollLeft=gutter+canvas.clientWidth*(at%16+.5)/16-viewport.clientWidth/2;
    viewport.scrollTop=gutter+canvas.clientHeight*(Math.floor(at/16)+.5)/10-viewport.clientHeight/2;
  }
  zoom.onchange=()=>{
    viewport.classList.toggle('magnified',zoom.checked);
    center(map.pins[current].at<0?cursor:map.pins[current].at);
  };
  shapes.forEach((button,i)=>button.onclick=()=>{map.shape=i;landscape();changed();});
  plot.onpointermove=e=>{ if(e.pointerType==='mouse') showCursor(pointerCell(e),true); };
  plot.onpointerleave=()=>showCursor(cursor,plot.matches(':focus-visible'));
  plot.onfocus=()=>showCursor(cursor,plot.matches(':focus-visible'));
  plot.onblur=()=>showCursor(cursor,false);
  plot.onclick=e=>place(e.detail?pointerCell(e):cursor);
  plot.onkeydown=e=>{
    const x=cursor%16, y=Math.floor(cursor/16);
    const moves={ArrowLeft:cursor-(x>0?1:0),ArrowRight:cursor+(x<15?1:0),
      ArrowUp:cursor-(y>0?16:0),ArrowDown:cursor+(y<9?16:0),Home:0,End:159};
    if(!Object.hasOwn(moves,e.key)) return;
    e.preventDefault();
    showCursor(moves[e.key],true);
    center(cursor);
  };
  title.oninput=()=>{map.title=title.value;changed();};
  style.onchange=()=>{map.style=Number(style.value);landscape();changed();};
  gridToggle.onchange=()=>{
    viewport.classList.toggle('gridded',gridToggle.checked);
    paint(canvas.getContext('2d'),true); changed();
  };
  undo.onclick=()=>{
    const last=history.pop();
    if(!last) return;
    map.pins[last.i].at=last.at;
    select(last.i); changed();
  };
  key.forEach((button,i)=>button.onclick=()=>{select(i);center(cursor);name.focus();name.select();});
  cell.onchange=()=>{place(Number(cell.value));center(cursor);};
  name.oninput=()=>{map.pins[current].name=name.value;updateKey();changed();};
  add.onclick=()=>{shown++;select(shown-1);plot.focus();};
  next.onclick=()=>{select((current+1)%shown);plot.focus();};
  name.onkeydown=e=>{
    if(e.key!=='Enter' || e.isComposing) return;
    e.preventDefault();
    if(located(map.pins[current])) next.click(); else plot.focus();
  };
  subject.onchange=()=>{map.storyAt=Number(subject.value);changed();};
  story.oninput=()=>{map.story=story.value;changed();};
  include.onchange=changed;
  save.onclick=async ()=>{
    const id=revision;
    printing=true; save.disabled=true;
    status.textContent='Drawing your chart…';
    try{
      const image=sheet();
      const png=await new Promise(resolve=>image.toBlob(resolve,'image/png'));
      if(!host.isConnected || !dlg.open || S.sample || id!==revision) return;
      await saveStudioImage(png,'builder-quest-island.png');
      if(id===revision) status.textContent='Map ready. '+(insert.disabled || registered()?'':'Insert your description to keep a draft.');
    }catch(error){
      if(id===revision) status.textContent=['cancelled','dismissed'].includes(error?.code)?'Download cancelled.':'Couldn’t save your map. Try again.';
    }finally{ printing=false; save.disabled=!map.pins.some(located); }
  };
  cancel.onclick=()=>{actions();insert.focus();};
  insert.onclick=()=>{
    if(registered() || !describe(map)) return;
    if(ev.value && ev.value!==replacing){
      replacing=ev.value;
      cancel.hidden=false;
      status.textContent='Replace your current work and saved draft with this map description?';
      insert.textContent='Yes, replace';
      return;
    }
    ev.value=describe(map);
    ev.dispatchEvent(new Event('input',{bubbles:true}));
    ev.focus();
  };
  ev.addEventListener('input',actions);
  fm.querySelector('#discardDraft')?.addEventListener('click',()=>{
    if(!ev.value){map=blank();start();}
  });
  // An inline pass disables the judge's form; keep the private map available for export.
  if(!ev.readOnly){
    const observer=new MutationObserver(()=>{if(ev.disabled){actions();observer.disconnect();}});
    observer.observe(ev,{attributes:true,attributeFilter:['disabled']});
    dlg.addEventListener('close',()=>{if(!dlg.open || !host.isConnected) observer.disconnect();},{once:true});
  }
  start();
  fm.before(host);
  watchStudio(ev,'your island map',()=>map,()=>describe(map)===ev.value && !!ev.value);
}
