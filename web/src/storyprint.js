// Story Walk print. Only the finished story and the selected artwork go onto
// the page. Render all words directly on canvas, never as part of an SVG.
async function drawStoryPrint(canvas,{title,story,items,crew,night}){
  const ink=night?'#272341':'#382532', edge=night?'#272657':'#174345';
  const foil=night?'#cd9e62':'#b87b37', gold='#ffdc85', pale='#fff4c3';
  const paper=night?'#f8f3e9':'#fff3d7', tea=night?'#e9dcc8':'#f4dcaf';
  const accent=night?'#66417d':'#953a37';
  const pick=(day,eve)=>night?eve:day;
  const many=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
  let seed=411;
  const random=n=>{ seed=seed*16807%2147483647; return Math.floor(n*seed/2147483647); };

  // A storybook view from the old bridge. Each layer shares a 320 × 164 grid.
  function landscape(){
    const dark=pick('#422843','#201933'), shade=pick('#915473','#453462');
    const wall=pick('#ffdf9a','#bc94a0'), sun=pick('#fff7ca','#ffcf84'), wood=pick('#a65a3c','#5f4058');
    const roof=pick('#e94e46','#b53d5f'), slate=pick('#287184','#453979'), copper=pick('#ff9e40','#f16945');
    const glass=pick('#2c475e','#ffba50'), pane=pick('#66d2d0','#fff3a0');
    const chalk=pick('#fffce3','#cab5eb'), rock=pick('#6983b7','#42437e'), snow=pick('#d7e4fa','#867bc1');
    const mint=pick('#427f72','#274470'), pine=pick('#1f5e55','#162d54');
    const moss=pick('#469f55','#286174'), leaf=pick('#a4d952','#4ca697'), lime=pick('#e9f576','#88debd');
    const path=(c,d)=>`<path fill="${c}" d="${d}"/>`;
    const box=(x,y,w,h)=>`M${x} ${y}h${w}v${h}h-${w}Z`;
    const r=(c,...a)=>path(c,box(...a));
    const at=(x,y,a,k=1)=>`<g transform="translate(${x} ${y}) scale(${k})">${a}</g>`;
    const mirror=a=>`<g transform="translate(320 0) scale(-1 1)">${a}</g>`;
    const fade=(opacity,a)=>`<g opacity="${opacity}">${a}</g>`;
    const oval=(c,x,y,rx,ry)=>`<ellipse fill="${c}" cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"/>`;
    const glow=(x,y,k)=>oval('url(#glow)',x,y,k,k);
    const shine=(x,y,c)=>at(x,y,path(c,'M0 -4H1V-1H2V0H4V1H2V2H1V5H0V2H-1V1H-3V0H-1V-1H0Z'));
    const defs=`<defs>
      <linearGradient id="sky" x2="0" y2="1"><stop stop-color="${pick('#499de0','#171544')}"/><stop offset=".55" stop-color="${pick('#8fe3ef','#4a489d')}"/><stop offset="1" stop-color="${pick('#fff1bd','#ff93a0')}"/></linearGradient>
      <radialGradient id="glow"><stop stop-color="#fffac5"/><stop offset=".28" stop-color="#ffdd75" stop-opacity=".85"/><stop offset="1" stop-color="#ffb033" stop-opacity="0"/></radialGradient>
    </defs>`;
    const cloud=(x,y,k)=>at(x,y,path(pick('#ffe7b6','#ae75ae'),'M0 0V-2H8V-6H18V-11H25V-15H36V-12H40V-7H50V-4H58V-2H68V0Z')+
      path(pick('#fffdec','#6c5eb5'),'M8 -3V-6H18V-11H25V-15H36V-12H40V-7H50V-4H58V-3Z')+
      path(chalk,'M-9 0H4V1H-9ZM32 2H64V3H32Z'),k);
    const sky=r('url(#sky)',0,0,320,85)+
      (night?path(chalk,many(108,()=>box(random(320),random(50),1,1)))+
        [[45,8],[114,17],[207,9],[129,31],[70,15],[186,23],[266,35]].map(([x,y])=>shine(x,y,pale)).join(''):'')+
      fade(.48,glow(239,22,42))+fade(.22,oval(pale,239,22,18,18))+
      at(239,22,path('#fffbb1',night?'M0 -13H4V-11H0V-8H-3V-1H0V2H4V4H11V2H13V7H10V11H5V13H-4V11H-9V7H-12V4H-13V-4H-11V-8H-8V-11H-4V-13Z':
        'M-5 -13H5V-11H9V-9H11V-5H13V5H11V9H9V11H5V13H-5V11H-9V9H-11V5H-13V-5H-11V-9H-9V-11H-5Z'))+
      cloud(12,33,.8)+cloud(70,46,.72)+cloud(109,26,.52)+cloud(181,43,.8)+cloud(245,32,.71)+
      fade(.51,path(chalk,many(17,()=>box(random(310),31+random(36),random(26)+5,1))));
    const peak=(x,y,k)=>at(x,y,
      path(rock,'M-73 65L-39 32L-32 30L-12 8L-9 8L-2 0H2L10 11L18 15L35 37L44 40L70 72H-73Z')+
      path(pick('#526598','#38316f'),'M0 0L10 11L18 15L35 37L44 40L70 72H12L2 42L12 49L3 21L9 28L0 8Z')+
      path(snow,'M-44 39L-32 30L-12 8L-9 8L-2 0H2L10 11L18 15L32 33L19 23L17 25L9 15L5 14L5 20L-3 14L-18 30L-16 21Z')+
      path(chalk,'M-36 36L-12 8L-9 8L-2 0H2L6 8L-1 4L-6 16L-7 12L-15 20V17L-23 27Z M-18 40L-6 22L-12 38Z'),k);
    const mountains=peak(110,44,.78)+peak(203,31,1)+peak(52,26,1.1)+peak(279,18,1.18)+
      path(mint,'M0 49L37 65L62 55L123 77L230 71L272 60L298 61L320 43V92H0Z')+
      path(pine,many(80,i=>`M${4*i-5} 88l5 -${random(12)+11}L${4*i+6} 88Z`))+r(pine,0,87,320,24);
    const balloon=at(90,19,
      path(dark,'M-6 -12H6V-10H10V-6H12V3H9V7H6V10H4V19H-4V10H-6V7H-9V3H-12V-6H-10V-10H-6Z')+
      path(roof,'M-5 -11H5V-9H9V-5H11V2H8V6H5V9H-5V6H-8V2H-11V-5H-9V-9H-5Z')+
      path(pale,'M-4 -11H3L7 -5V2L3 9H-3L-6 3V-6Z')+
      path(copper,'M-1 -11H2L3 -5V2L1 9H-1L-2 3V-6Z')+r(gold,-8,-7,2,5)+r(wood,-3,15,6,3)+r(gold,-3,15,6,1)+
      r(night?'#ef9f3b':'#8fdaea',-3,11,6,3)+(night?fade(.45,glow(0,3,16)):''));
    // Clustered half-timbered houses, two turrets and the town's clock tower.
    const windowAt=(x,y)=>at(x,y,r(dark,0,0,6,8)+r(glass,1,1,4,6)+r(pane,1,1,2,4)+
      r(shade,0,4,6,1)+r(wood,-1,8,8,2)+r(wall,-1,8,8,1)+(night?fade(.36,glow(3,4,8)):''));
    const house=(x,y,k,c)=>at(x,y,
      r(dark,-15,-20,31,21)+r(wall,-13,-19,27,18)+r(wood,6,-18,8,17)+
      r(dark,7,-30,6,13)+r(shade,8,-29,4,5)+r(copper,8,-30,4,2)+
      path(dark,'M-19 -16L-7 -32H10L19 -16V-14H-19Z')+
      path(c,'M-17 -16L-6 -30H9L16 -16Z')+r(copper,-5,-30,15,2)+r(shade,4,-21,9,1)+r(shade,1,-25,9,1)+
      path(wood,'M-16 -15L-6 -29L6 -15ZM-13 -16H-11V-1H-13ZM3 -16H5V-1H3Z')+
      path(sun,'M-12 -16L-6 -25L2 -16Z')+r(dark,-7,-21,3,4)+r(glass,-6,-20,1,3)+
      windowAt(-9,-13)+windowAt(-1,-13)+r(dark,7,-13,6,12)+r(wall,8,-11,3,3)+r(wood,-15,-3,30,2),k);
    const pennant=(x,y)=>at(x,y,r(dark,0,-10,1,11)+r(gold,-1,-11,3,2)+
      path(roof,'M1 -9H14L11 -6L14 -3H1Z')+r(gold,3,-7,4,2));
    const turret=(x,y,k)=>at(x,y,r(dark,-9,-32,18,33)+r(wall,-8,-31,16,30)+r(shade,4,-31,4,30)+
      windowAt(-3,-26)+windowAt(-3,-12)+r(wood,-9,-30,18,3)+
      path(dark,'M-12 -29L-4 -46L-1 -55H1L4 -46L12 -29V-27H-12Z')+
      path(slate,'M-9 -29L0 -51L9 -29Z')+path('#62b0b9','M-9 -29L0 -51L-4 -29Z')+
      r(copper,-10,-29,20,1)+r(gold,-3,-47,6,2)+pennant(0,-54),k);
    const clock=at(162,86,
      r(dark,-14,-42,28,44)+r(wall,-12,-41,24,41)+r(wood,7,-40,5,40)+
      r(wood,-14,-19,28,2)+windowAt(-8,-14)+windowAt(2,-14)+
      path(dark,'M-18 -38L-8 -52L-3 -63H3L8 -52L18 -38V-35H-18Z')+
      path(roof,'M-15 -38L-6 -51L0 -63L6 -51L15 -38Z')+path(copper,'M-15 -38L-6 -51L0 -63L-1 -52L-10 -38Z')+
      r(copper,-16,-38,32,2)+r(gold,-7,-51,14,2)+r(wall,-2,-56,4,5)+pennant(0,-63)+
      oval(dark,0,-29,10,10)+oval(copper,0,-29,9,9)+oval(pale,0,-29,7,7)+
      path(dark,'M-1 -35H1V-30L5 -27L4 -25L-1 -28Z')+r(roof,-1,-30,2,2));
    const village=turret(124,83,.72)+turret(195,83,.85)+house(143,81,.85,slate)+house(181,80,.91,roof)+clock+
      house(246,76,.72,roof)+house(267,74,.8,copper)+house(289,73,.92,slate)+
      house(62,87,.74,roof)+house(85,83,.86,copper)+house(107,89,1.15,slate)+
      house(133,94,1.07,roof)+house(164,96,.87,copper)+house(191,92,1,slate)+house(214,88,1.21,roof)+
      house(234,96,.83,slate)+house(257,98,.93,copper)+house(279,99,1.17,roof)+house(306,90,1.1,slate);
    // The river curls past the hill and under the village viaduct.
    const river=path(pick('#2ca5b4','#3d66a2'),'M66 88H125L69 150H0V122Z')+
      path(pick('#76eedb','#67accf'),many(43,()=>box(random(94),103+random(38),random(11)+2,1)));
    const arch=x=>at(x,88,
      path(dark,'M-17 0H17V32H10V16H8V12H5V9H-5V12H-8V16H-10V32H-17Z')+
      path(shade,'M-16 0H16V29H12V14H10V10H6V8H-7V10H-10V14H-12V29H-16Z')+
      path(wall,'M-16 0H16V9H13V7H8V6H-9V7H-12V10H-16Z M-15 11H-12V14H-14V26H-15Z')+r(wood,-16,4,10,1));
    const arches=arch(54)+arch(85)+r(dark,31,85,73,5)+r(wall,32,85,72,2)+
      many(10,i=>r(wood,34+i*7,82,3,4)+r(sun,34+i*7,82,3,1));
    const hill=path(moss,'M70 120L93 97L141 91L188 93L227 86L264 96L320 91V164H0V144Z')+
      path(leaf,'M81 119L98 98L125 96L110 104L118 106L99 121Z M209 101L227 87L272 99L259 103L222 98L235 106Z')+
      path(pine,'M0 95L26 86L48 99L43 113L29 117L12 130H0Z M242 125L261 101L291 91L320 94V137Z');
    const poplar=(x,y,k)=>at(x,y,r(wood,-2,-11,3,12)+
      path(pine,'M-3 -5V-9H-6V-21H-4V-31H-2V-37H2V-31H4V-21H6V-8H3V-5Z')+
      path(moss,'M-5 -11V-21H-4V-30H-2V-36H1V-22H-1V-13Z')+r(leaf,-3,-26,2,6)+r(leaf,-4,-17,2,3),k);
    const groves=poplar(104,104,.86)+poplar(97,109,.64)+poplar(51,90,.89)+poplar(43,95,.68)+
      poplar(245,101,.9)+poplar(254,104,.65)+poplar(280,111,1.1)+poplar(272,108,.66);
    const road=path(pick('#bf7352','#6c4d7c'),'M148 95H172L299 164H21Z')+
      path(pick('#f9ca80','#aa7782'),'M148 95H172L281 164H39Z')+
      path(wall,'M151 95H160L80 164H56Z M168 95L243 154L194 117Z')+
      path(pick('#dc935d','#806087'),many(52,()=>{
        const y=random(60)+1;
        return box(155+random(y*3)-Math.round(y*1.5),104+y,random(10)+4,random(2)+1);
      }));
    const rail=path(dark,'M0 101L112 111V117L0 109ZM0 115L109 122V125L0 121Z')+
      path(wood,'M0 103L112 112V115L0 107ZM0 116L109 123V124L0 119Z')+
      many(5,i=>at(8+i*25,137-i*2,r(dark,-4,-32+i*2,8,33-i*2)+r(wood,-2,-29+i*2,4,29-i*2)+r(wall,-3,-31+i*2,6,2)));
    const lantern=at(77,132,
      r(dark,-3,-40,6,40)+r(wood,-1,-40,2,40)+r(wall,-1,-32,1,18)+r(dark,-6,-8,12,7)+r(wall,-6,-7,12,2)+
      r(dark,-7,-50,14,16)+r(copper,-5,-48,10,12)+r(pale,-4,-46,8,8)+r(wood,-1,-48,2,12)+
      path(dark,'M-10 -48L0 -58L10 -48ZM-9 -36H9V-34H-9Z')+
      path(slate,'M-7 -49L0 -56L7 -49Z')+r(gold,-2,-58,4,3)+r(copper,-7,-35,14,1)+
      (night?glow(0,-42,22):''));
    const shadow=pick('#a25e46','#574166');
    const walkers=crew.map(({look,coat},i)=>{
      const x=crew.length===1?160:i===0?132:188;
      if(coat)return at(x-21,107,'<g transform="scale(.9)">'+misoArt(coat,'sit').replace(/^<svg[^>]*>|<\/svg>$/g,'')+'</g>');
      return at(x,148,oval(shadow,0,0,24,4)+
        `<g transform="scale(1.25) translate(-24 -54)">${Wardrobe.art(look)}</g>`);
    }).join('');
    // Leafy branches frame the sky. Lanterns and flowers flank the path.
    const cluster=(x,y,k)=>at(x,y,
      path(pine,'M-15 -4H-11V-8H-6V-13H5V-10H12V-6H16V6H10V11H3V15H-6V11H-11V5H-15Z')+
      path(moss,'M-15 -4H-11V-8H-6V-13H5V-10H11V-6H14V1H8V5H-1V8H-8V2H-15Z')+
      path(leaf,'M-12 -5H-10V-8H-6V-13H5V-10H10V-7H3V-4H-5V1H-12Z M6 -3H11V0H6Z')+
      r(lime,-5,-11,5,3)+r(lime,-9,-7,4,3)+r(moss,5,6,3,2),k);
    const oak=path(dark,'M0 0H14L9 42L33 22L41 19L20 42L11 56L20 107L31 122H0Z')+
      path(wood,'M1 32L7 18L5 66L16 103L8 95L10 117H0Z M8 48L22 34L11 50Z')+
      cluster(8,20,1.65)+cluster(0,53,1.05)+cluster(21,39,.86)+cluster(37,22,1)+cluster(52,3,.77)+cluster(20,-4,1.45)+
      cluster(20,99,1.42)+cluster(4,119,1.8)+cluster(34,115,1.16);
    const flower=(x,y,k,color)=>at(x,y,
      path(pine,'M-1 1H1V7L7 2L5 8H1V12H-1V8H-6V3L-1 6Z')+
      path(lime,'M1 7L7 2L5 6ZM-6 3L-2 5V7Z')+
      r(color,-5,-2,11,5)+r(color,-2,-5,5,11)+r(copper,-2,-2,5,5)+r(gold,-1,-2,3,2),k);
    const verge=cluster(4,144,2)+cluster(36,133,1.45)+cluster(66,139,1.28)+cluster(95,143,.87)+
      path(pine,'M0 149L37 137L66 149L98 145L118 164H0Z')+
      many(28,i=>r(i%3?leaf:lime,random(100),143+random(20),random(4)+1,2))+
      flower(15,126,1.3,pale)+flower(29,145,1.24,'#fc786c')+flower(42,130,.9,'#ffac47')+
      flower(58,146,1.33,pale)+flower(75,136,.8,'#ff7763')+flower(93,150,1,pale)+flower(109,158,.8,'#ffae58');
    const sides=rail+lantern+oak+verge;
    const glints=many(17,i=>{
      const x=(i%2?216:0)+random(104),y=80+random(81);
      return (night?fade(.6,glow(x,y,5)):'')+r(pale,x,y,2,2);
    });
    return defs+sky+mountains+balloon+village+river+arches+hill+groves+road+sides+mirror(sides)+walkers+glints;
  }

  async function sprite(art,width,height,scale){
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${width*scale}" height="${height*scale}" viewBox="0 0 ${width} ${height}" shape-rendering="crispEdges" color="${ink}">${art}</svg>`;
    const img=new Image();
    img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
    await img.decode();
    return img;
  }
  const [scene,...tokens]=await Promise.all([sprite(landscape(),320,164,4), ...items.map(it=>sprite(it.icon,24,24,5))]);

  // Measure with the actual browser fallback fonts. Preserve paragraphs in
  // ordinary prose, and let very long words or scripts without spaces wrap at
  // grapheme boundaries. A paste with hundreds of line breaks still fits.
  const ctx=canvas.getContext('2d');
  const family='Georgia,"Times New Roman","Noto Serif",serif';
  const segments=typeof Intl.Segmenter==='function'?new Intl.Segmenter(undefined,{granularity:'grapheme'}):null;
  const characters=text=>segments?Array.from(segments.segment(text),g=>g.segment):Array.from(text);
  const measure=text=>ctx.measureText(text).width;
  const plain=text=>text.trim().replace(/\s+/g,' ');
  function wrap(text,width){
    const lines=[];
    let line='';
    for(const word of plain(text).split(' ')){
      const joined=line?line+' '+word:word;
      if(measure(joined)<=width){ line=joined; continue; }
      if(line) lines.push(line);
      if(measure(word)<=width){ line=word; continue; }
      line='';
      let previous='';
      for(const letter of characters(word)){
        if(line && measure(line+letter)>width){
          // Keep an opening mark with the next character and punctuation
          // such as 、 and 。 with the character that comes before it.
          const cling=/^[、。，．？！：；…\p{Pe}\p{Pf}]/u.test(letter) || /^[\p{Ps}\p{Pi}]/u.test(previous);
          const carry=cling && line!==previous?previous:'';
          lines.push(line.slice(0,line.length-carry.length));
          line=carry;
        }
        line+=letter;previous=letter;
      }
    }
    lines.push(line);
    return lines;
  }
  // Try one large line first, then balance two shorter lines.
  function fit(text,width,max,min){
    const clean=plain(text);
    ctx.font='bold '+max+'px '+family;
    const single=Math.floor(max*width/Math.max(measure(clean),1));
    if(single>=min) return {lines:[clean],size:Math.min(max,single)};
    let size=max;
    for(;size>min;size-=2){
      ctx.font='bold '+size+'px '+family;
      if(wrap(clean,width).length<=2) break;
    }
    ctx.font='bold '+size+'px '+family;
    const count=wrap(clean,width).length;
    let low=clean.includes(' ')?Math.min(width,Math.max(...clean.split(' ').map(measure))):0;
    let high=width;
    for(let i=0;i<8;i++){
      const mid=(high+low)/2;
      if(wrap(clean,mid).length>count) low=mid;
      else high=mid;
    }
    return {lines:wrap(clean,high),size};
  }
  const heading=fit(title,1192,104,72);
  const labels=items.map(it=>fit(it.name,374,40,32));
  const font='54px '+family, leading=76;
  ctx.font=font;
  const rightToLeft=text=>/[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/u.test(text.match(/\p{L}/u)?.[0] || '');
  const linesOf=text=>text.split('\n').flatMap(p=>{
    const rtl=rightToLeft(p), rows=wrap(p,1192);
    // Avoid a lone word on the last line of a paragraph.
    const last=rows.length-1;
    while(last && measure(rows[last])<420){
      const split=rows[last-1].lastIndexOf(' ');
      if(split<0) break;
      const left=rows[last-1].slice(0,split),right=rows[last-1].slice(split+1)+' '+rows[last];
      if(measure(left)<measure(right)) break;
      rows[last-1]=left;rows[last]=right;
    }
    return rows.map(line=>({line,rtl,height:line?leading:34}));
  });
  let lines=linesOf(story.trim().replace(/\r\n?/g,'\n').replace(/\n{3,}/g,'\n\n'));
  if(lines.length>24) lines=linesOf(plain(story));
  const sceneTop=144+heading.lines.length*(heading.size+6)+30;
  const bodyTop=sceneTop+714;
  const sealY=bodyTop+lines.reduce((sum,row)=>sum+row.height,0)+164;
  const placeY=sealY+130+Math.max(...labels.map(label=>label.lines.length))*46;
  const H=canvas.height=placeY+112;
  canvas.width=1440;
  const fill=(c,x,y,w,h)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h)};
  const dot=(c,x,y,r)=>{
    ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fill();
  };
  const tile=(x,y,k,c)=>{
    fill(c,x-k,y-3*k,2*k,6*k);fill(c,x-2*k,y-2*k,4*k,4*k);fill(c,x-3*k,y-k,6*k,2*k);
  };
  const frame=(x,y,w,h,c,d)=>{
    fill(c,x,y,w,d);fill(c,x,y+h-d,w,d);fill(c,x,y,d,h);fill(c,x+w-d,y,d,h);
  };
  // Align each line on an optical baseline, adjusting unusually tall fallback
  // glyphs (for example, emoji or stacked marks) inside their own line box.
  function write(text,x,y,width,height,style,color,align='center',rtl=rightToLeft(text)){
    ctx.save();
    ctx.font=style;ctx.fillStyle=color;ctx.textAlign=align;ctx.direction=rtl?'rtl':'ltr';
    const metrics=ctx.measureText(text);
    const up=metrics.actualBoundingBoxAscent,down=metrics.actualBoundingBoxDescent;
    const scale=Math.min(1,(height-2)/Math.max(up+down,1));
    const baseline=Math.max(up*scale-height/2,Math.min(height/2-down*scale,height*.24));
    ctx.translate(x,y+baseline);ctx.scale(1,scale);
    ctx.fillText(text,0,0,width);
    ctx.restore();
  }
  // Gilt corner pieces and a faint stipple in the paper.
  fill(edge,0,0,1440,H);
  frame(14,14,1412,H-28,foil,4);
  frame(26,26,1388,H-52,gold,2);
  fill(foil,38,38,1364,H-76);
  fill(paper,44,44,1352,H-88);
  const wash=ctx.createLinearGradient(44,0,1396,0);
  wash.addColorStop(0,tea);wash.addColorStop(.1,paper);wash.addColorStop(.9,paper);wash.addColorStop(1,tea);
  fill(wash,44,44,1352,H-88);
  ctx.globalAlpha=.1;
  for(let i=0;i<H*3;i++) fill(foil,44+random(1350),44+random(H-88),random(3)+1,2);
  ctx.globalAlpha=1;
  for(const x of [0,1440]) for(const y of [0,H]){
    ctx.save();ctx.translate(x,y);ctx.scale(x?-1:1,y?-1:1);
    fill(foil,38,38,72,16);fill(foil,38,38,16,72);
    fill(edge,15,15,56,56);frame(18,18,54,54,gold,4);
    tile(44,44,6,gold);tile(44,44,3,accent);
    fill(foil,80,57,10,10);fill(foil,57,80,10,10);tile(88,88,3,foil);
    ctx.restore();
  }
  // The leaf ornaments above and below the picture follow the same pixel grid.
  function flourish(x,y,side){
    ctx.save();ctx.translate(x,y);ctx.scale(side,1);
    fill(foil,0,-2,149,4);
    for(let i=0;i<3;i++){
      const dx=17+i*30;
      for(const k of [-1,1]){
        fill(foil,dx,3*k-3,8,6);
        fill(foil,dx+6,9*k-5,12,10);fill(foil,dx+16,14*k-3,6,6);
      }
    }
    tile(156,0,3,foil);ctx.restore();
  }
  flourish(460,102,-1);flourish(980,102,1);
  ctx.letterSpacing='5px';
  write('A BUILDER QUEST TALE',720,102,470,41,'bold 30px '+family,accent);
  ctx.letterSpacing='0px';
  const lineH=heading.size+6;
  heading.lines.forEach((text,i)=>write(text,720,144+(i+.5)*lineH,1200,lineH,'bold '+heading.size+'px '+family,ink));

  fill(edge,72,sceneTop-8,1296,672);
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(scene,80,sceneTop,1280,656);
  for(const x of [80,1360]) for(const y of [sceneTop,sceneTop+656]){
    ctx.save();ctx.translate(x,y);ctx.scale(x===80?1:-1,y===sceneTop?1:-1);
    fill(gold,-4,-4,48,8);fill(gold,-4,-4,8,48);
    fill(gold,4,4,16,16);fill(gold,20,4,10,8);fill(gold,4,20,8,10);
    fill(edge,6,6,8,8);ctx.restore();
  }
  const centered=lines.length<=3;
  let y=bodyTop;
  for(const row of lines){
    if(row.line) write(row.line,centered?720:row.rtl?1316:124,y+leading/2,1192,leading,
      font,ink,centered?'center':row.rtl?'right':'left',row.rtl);
    y+=row.height;
  }

  // Three illustrated seals joined by a dotted trail across the bottom.
  const xs=[312,720,1128];
  for(let i=0;i<2;i++){
    for(let j=0;j<=12;j++){
      const x=xs[i]+108+j*16;
      if(j===6) tile(x,sealY,4,foil);
      else fill(foil,x-3,sealY-3,6,6);
    }
  }
  for(const [i,x] of xs.entries()){
    const label=labels[i];
    dot(edge,x,sealY+5,94);dot(foil,x,sealY,92);dot(gold,x,sealY,86);
    dot(edge,x,sealY,80);dot(pale,x,sealY,74);
    for(const dx of [-88,88]) tile(x+dx,sealY,4,gold);
    ctx.drawImage(tokens[i],x-60,sealY-60,120,120);
    label.lines.forEach((text,j)=>write(text,x,sealY+135+j*46,378,46,'bold '+label.size+'px '+family,ink));
    write(items[i].place,x,placeY,374,46,'italic 36px '+family,accent);
  }
  return canvas;
}
