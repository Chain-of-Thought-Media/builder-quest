// Miso's poses share a 48-pixel stage. Keep a complete resting frame in the
// markup so a keepsake export or a quiet town never needs animation CSS.
function misoArt(coat='ginger',pose='sit'){
  const coats={
    // coat, sunlit fur, shadow, tabby markings, bib, paw shadow
    ginger: ['#ff9c3a','#ffd16e','#e57132','#b74b32','#fff4cd','#f4c795'],
    tuxedo: ['#464360','#777198','#302c47','#222037','#fff8e8','#c1c3dc'],
    silver: ['#a5bbd5','#daecff','#8192b9','#56668e','#fffaff','#cbd3eb'],
    calico: ['#fff0ca','#fffbe4','#efbe90','#c97b4b','#fffbe2','#f4d8b3']
  };
  if(typeof coat!=='string' || !Object.hasOwn(coats,coat)) coat='ginger';
  if(!['sit','nap','walk','pounce','play'].includes(pose)) pose='sit';
  const [fur,sun,shade,mark,bib,cream]=coats[coat];
  const ink='#221631', black='#161024', white='#fffef6', pink='#ff8b8c', coral='#de4c66';
  const teal='#077176', gold='#ffc938', glint='#fff999', orange='#ff943a', charcoal='#413351';
  const calico=coat==='calico', tux=coat==='tuxedo';
  const nap=pose==='nap', play=pose==='play', leap=pose==='pounce', walk=pose==='walk';
  const looking=walk||play||leap;
  const path=(color,d)=>`<path fill="${color}" d="${d}"/>`;
  const edge=(color,d)=>`<path fill="${color}" stroke="${ink}" stroke-width="2" paint-order="stroke" d="${d}"/>`;
  const r=(color,x,y,w,h)=>path(color,`M${x} ${y}h${w}v${h}h-${w}Z`);
  const group=(attrs,art)=>`<g ${attrs}>${art}</g>`;
  const at=(x,y,art)=>group(`transform="translate(${x} ${y})"`,art);
  const flip=art=>group('transform="scale(-1 1)"',art);
  const pair=art=>art+flip(art);
  const moving=(name,art,hidden=false)=>group(`class="miso-${name}"${hidden?' opacity="0"':''}`,art);
  const shadow=path('#2c1e423b','M5 45h4v-1h29v1h5v2H5Z');

  // Keep the harbor cat’s sea-green collar and gold bell across every coat.
  function collar(x,y,width){
    return at(x,y,edge(teal,`M-${width} 0h${2*width}v3h-${2*width}Z`)+
      r('#26d8b2',1-width,1,width,1)+
      moving('bell',edge(gold,'M-1 1h3v1h1v2H2v1h-3V4h-1V2h1Z')+
        r(glint,-1,1,2,2)+r('#b25a28',0,4,1,1)+r(ink,0,3,1,1)));
  }
  function ear(right){
    const color=calico?(right?charcoal:orange):fur;
    const art=edge(color,'M-11 0h2v1h2v2h2v2h2v4h-8Z')+
      path(coral,'M-10 3h1v1h2v2h2v3h-5Z')+
      path(pink,'M-10 4h1v1h1v1h1v2h-3Z')+r(calico&&right?'#827192':sun,-11,0,2,1);
    const turn=walk?(right?-1:2):0;
    return at(turn,walk&&right?1:0,moving(right?'ear-r':'ear-l',right?flip(art):art));
  }
  function eye(x,y,far){
    const w=far?3:4;
    const closed=path(ink,`M0 1h1V2h${w-1}V1h1v2h-1v1H1V3H0Z`);
    const iris=coat==='silver'?'#359cb3':calico?'#73b44e':tux?'#ffc655':'#cc813d';
    const open=path(black,`M0 1h1V0h${w-1}v1h1v3H${w}v1H1V4H0Z`)+
      r(iris,1,4,w-1,1)+r(white,looking&&!far?2:1,play?2:1,2,2);
    return at(x,y,nap?closed:moving('eyes',open)+moving('lids',closed,true));
  }
  function face(x,y){
    const offset=walk?4:looking?2:0;
    const skull=edge(fur,'M-6 4H6v1h2v1h2v2h1v3h1v5h-2v2H7v1H-7v-1h-3v-2h-2v-5h1V8h1V6h2V5h2Z');
    const forehead=calico?
      path(orange,'M-10 7h2V5h2V4h5v4h-2v3h-2v3h-6V9h1Z')+
      path(charcoal,'M2 4h4v1h2v1h2v2h1v3h1v4H5v-2H3V9H2Z')+r('#ce5b36',-7,6,2,2):
      tux?path(bib,'M-1 6h2v2h1v4h-4V8h1Z')+r(sun,-5,4,7,1)+r(sun,-8,7,2,1):
      r(mark,-1,4,2,4)+pair(r(mark,-5,5,2,2)+r(mark,-12,11,3,1)+r(mark,-12,13,2,1));
    const muzzle=at(offset,0,path(bib,'M-1 9h2v2h2v2h2v1h3v2H6v2H4v1H-5v-1h-2v-1h-2v-2h3v-1h2v-2h3Z')+
      path(ink,'M-2 13h4v1H1v2h2v-1h1v2H1v-1h-2v1h-3v-2h1v1h2v-2h-1Z')+
      ((leap||play)?path(ink,'M-2 16h4v2h-4Z')+r(pink,-1,16,2,2):''));
    const whiskers=pair(r(ink,-14,14,4,1)+r(ink,-13,16,3,1));
    const blush=r(pink,-10+offset,14,3,1)+r(pink,7+Math.min(offset,1),14,3,1);
    const eyes=eye(-8+offset,play?10:9,false)+eye(walk?7:looking?6:3,play?10:9,looking);
    return at(x,y,moving('head',ear(false)+ear(true)+skull+
      path(shade,'M-12 15h24v1h-2v2H7v1H-7v-1h-3v-2h-2Z')+
      forehead+r(sun,-7,6,2,1)+muzzle+eyes+blush+whiskers));
  }

  // Each point is the center of a five-pixel tail segment. Lay one continuous
  // outline underneath, then alternate rings along the bend to a cream tip.
  function tail(points){
    const segments=points.map(([x,y],i)=>i===points.length-1
      ?`M${x-1} ${y-2}h3v1h1v3h-1v1h-3v-1h-1v-3h1Z`
      :`M${x-2} ${y-2}h5v5h-5Z`);
    const colors=calico?[charcoal,orange,charcoal]:[fur,tux?shade:mark,fur];
    const rings=segments.map((segment,i)=>path(i>=points.length-2?bib:colors[i%3],segment)).join('');
    const [x,y]=points[points.length-1];
    return edge(shade,segments.join(''))+rings+r(cream,x-1,y+2,3,1)+r(white,x-1,y-2,2,1);
  }
  function wag(base,[left,middle,right]){
    const between=(a,b)=>a.map(([x,y],i)=>[Math.round((x+b[i][0])/2),Math.round((y+b[i][1])/2)]);
    const frames=[left,between(left,middle),middle,between(middle,right),right];
    return frames.map((tip,i)=>moving('tail-'+i,tail(base.concat(tip)),i!==0)).join('');
  }
  function paw(x,y,back=false){
    return at(x,y,edge(back?cream:bib,'M1 0h4v1h1v2H0V1h1Z')+
      r(back?shade:cream,1,2,1,1)+r(back?shade:cream,4,2,1,1));
  }
  function upright(){
    return edge(fur,'M12 27h13v5h2v4h2v6h-1v2H9v-2H8v-5h1v-3h2v-4h1Z')+
      path(shade,'M23 30h2v2h2v4h2v6h-1v2H10v-2h13Z')+
      (calico?path(charcoal,'M9 36h3v-2h2v6h-2v3H9v-1H8v-5h1Z')+r(orange,24,36,4,6):
        r(mark,9,35,3,2)+r(mark,8,39,4,1)+r(mark,25,36,4,2)+r(mark,25,40,4,1))+
      path(bib,'M14 30h10v5h-1v3h-2v3h-5v-3h-2v-2h-1v-3h1Z');
  }
  function sit(){
    const sweep=wag([[27,42],[30,42],[33,42],[36,41],[38,39]],[
      [[39,36],[39,33],[38,30],[36,29]],[[40,37],[41,34],[41,31],[40,29]],[[41,38],[43,36],[44,33],[44,31]]
    ]);
    return sweep+upright()+paw(8,42,true)+paw(24,42,true)+
      path(fur,'M13 37h4v6h-4ZM20 37h4v6h-4Z')+r(sun,13,38,1,4)+
      r(ink,12,39,1,4)+r(ink,18,40,1,5)+r(ink,24,39,1,4)+
      paw(12,42)+paw(19,42)+collar(18,30,7)+face(18,10);
  }
  function curl(){
    const back=edge(fur,'M17 27h3v-3h4v-2h10v1h4v2h3v3h2v4h1v8h-2v2h-3v2H17Z')+
      path(shade,'M40 27h1v1h2v4h1v8h-2v2h-3v2H18v-9h13v-3h9Z')+
      (calico?path(charcoal,'M23 24h1v-2h8v4h-2v4h-7Z')+r(orange,34,26,6,6):
        r(mark,27,22,3,5)+r(mark,33,23,3,6)+r(mark,38,26,2,5))+
      (tux?path(sun,'M24 22h10v1h4v2h-2v-1h-4v-1h-8Z'):r(sun,25,22,2,1)+r(sun,36,24,2,1));
    const sleepy=path('#597bd1','M0 0h5v2H4v1H3v1H2v1h3v1H0V4h1V3h1V2h1V1H0Z');
    return moving('breath',back)+r(ink,10,38,12,5)+collar(21,36,7)+
      tail([[41,36],[40,39],[38,41],[35,42],[32,42],[29,42],[26,42],[23,42]])+
      paw(9,42)+paw(15,42)+face(16,21)+
      moving('dream',at(6,12,sleepy))+moving('dream-late',at(14,7,sleepy));
  }
  function walking(){
    function leg(x,far,hind){
      const color=far?shade:fur;
      const limb=at(x,34,edge(color,'M0 0h5v8h1v2H1V7H0Z')+
        r(far?mark:calico?orange:shade,0,4,5,1)+r(far?cream:bib,1,7,4,2)+paw(1,8,far));
      return moving('step-'+(hind?'hind':'front')+(far?'-far':''),limb);
    }
    const sweep=wag([[12,34],[9,33],[6,31],[4,28],[4,25]],[
      [[4,22],[5,19],[7,17],[10,17]],[[5,22],[7,20],[9,19],[12,19]],[[6,23],[8,22],[10,22],[13,23]]
    ]);
    const body=edge(fur,'M10 29h3v-2h18v2h5v8h-2v2H11v-1H9v-2H8v-4h2Z')+
      path(cream,'M13 36h15v-2h8v3h-2v2H13Z')+r(sun,14,27,10,1)+
      (calico?r(orange,13,27,7,5)+r(charcoal,20,27,5,6)+r(orange,11,30,4,3):
        r(mark,13,27,3,6)+r(mark,19,27,2,5)+r(mark,24,27,3,4));
    return sweep+leg(15,true,true)+leg(30,true,false)+moving('back',body)+
      leg(9,false,true)+leg(25,false,false)+collar(32,32,6)+face(32,13);
  }
  function spring(){
    const sweep=wag([[11,31],[8,29],[6,27],[5,24],[5,21]],[
      [[5,18],[6,15],[8,13],[11,13]],[[6,18],[8,16],[11,15],[14,15]],[[7,19],[10,18],[12,17],[14,17]]
    ]);
    const hips=edge(fur,'M7 28h2v-3h3v-2h8v2h3v6h3v3h5v7h-3v2H8v-3H6v-7h1Z')+
      path(shade,'M6 36h3v-3h6v3h3v5h10v2H8v-3H6Z')+
      (calico?r(orange,12,25,8,8)+r(charcoal,8,33,6,5):
        r(mark,13,23,2,5)+r(mark,18,23,2,4)+r(mark,7,32,4,2)+r(mark,6,36,4,2))+
      path(sun,'M9 26h2v-2h3v1h-2v2H9Z')+
      path(ink,'M14 35h2v2h1v5h-1v-4h-2Z');
    const arms=edge(fur,'M20 36h13v4h6v4H20Z')+r(bib,25,38,6,6)+r(ink,30,41,1,4)+
      paw(21,42)+paw(34,42);
    return moving('leap',sweep+moving('hips',hips)+paw(10,42)+moving('reach',arms)+
      collar(30,38,6)+face(30,19));
  }
  function yarn(){
    const thread=path('#ff91b4','M27 46v-1h2v-2h2v1h2v-1h4v1h-3v1h-4v1Z');
    const ball=edge('#f54b7f','M35 34h4v1h2v1h1v2h1v3h-1v2h-1v1h-2v1h-4v-1h-2v-1h-1v-2h-1v-3h1v-2h1v-1h2Z')+
      path('#b82c5b','M32 41h1v-2h2v-2h3v-2h2v2h-2v1h-2v2h-2v2h1v1h5v-2h2v-2h1v2h-1v2h-1v1h-2v1h-4v-1h-2v-1h-1Z')+
      path('#ff99ad','M32 37h2v-1h3v1h-2v1h-2v1h-1ZM35 40h2v-2h2v-1h2v2h-2v2h-2v1h-2ZM39 42h1v-2h2v1h-1v2h-2Z')+
      r(white,34,36,2,1)+r('#ffbbac',35,34,4,1);
    const pawUp=edge(fur,'M23 33h4v-2h4v-2h3v5h-3v2h-3v2h-5Z')+
      r(shade,23,36,5,2)+edge(bib,'M30 29h2v-1h3v1h1v1h1v2h-1v1h-6Z')+r(cream,32,31,1,2)+r(cream,35,31,1,2);
    return thread+tail([[10,42],[7,41],[5,39],[4,36],[5,33]])+upright()+
      paw(8,42,true)+paw(22,42,true)+paw(15,42)+r(ink,14,39,1,4)+r(ink,21,39,1,4)+
      moving('tap',at(0,-2,pawUp))+collar(19,31,6)+face(16,11)+moving('roll',ball);
  }
  const art=nap?curl():walk?walking():leap?spring():play?yarn():sit();
  return `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" class="miso-art" data-pose="${pose}" data-coat="${coat}" viewBox="0 0 48 48" shape-rendering="crispEdges">${moving('shadow',shadow)}${art}</svg>`;
}
