// The town's five growing districts. Each scene occupies a 300 × 210 sprite,
// centred at x=150 with its feet at y=190. Keep the animated world overlays
// (builders, fire, chimney, lantern and flags) aligned with the anchors below.
const {districtArt, landmark, cottage} = (()=>{
  const ink='#382a40', beam='#7c4539', cedar='#ae643b', oak='#dd9350', honey='#ffc470';
  const mortar='#918099', stone='#c9b0a4', plaster='#ffdc9f', ivory='#fff2c3';
  const light='#ffdf61', glow='#fff69c', orange='#f89933', grass='#297158';
  // Roof tiles, from sunlit ridge to the shadow under the eaves.
  const roofs={
    maker:   ['#8be7ff','#448fdb','#3554a4','#293064'],
    writer:  ['#e8abff','#a267ce','#7840ab','#482969'],
    founder: ['#7ffff2','#2fb7ab','#157b82','#194158'],
    seller:  ['#ffdc70','#fe993b','#d5502b','#802d32'],
    show:    ['#ffa5a0','#f7546b','#bd305e','#69244f']
  };
  const path=(color,d)=>`<path fill="${color}" d="${d}"/>`;
  const box=(x,y,w,h,color)=>path(color,`M${x} ${y}h${w}v${h}h-${w}z`);
  const group=(x,y,s,art)=>`<g transform="translate(${x} ${y}) scale(${s})">${art}</g>`;
  const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
  const pair=art=>art+`<g transform="translate(300 0) scale(-1 1)">${art}</g>`;
  const shade=(x,y,w)=>`<ellipse cx="${x}" cy="${y}" rx="${w}" ry="8" fill="#182d42" opacity=".42"/>`;
  const bar=(x,y,w)=>box(x,y,w,9,ink)+box(x+2,y+2,w-4,5,cedar)+box(x+2,y+2,w-4,2,honey);
  const post=(x,y,h)=>box(x,y,8,h,ink)+box(x+2,y+1,4,h-2,cedar)+box(x+2,y+1,2,h-2,oak);
  const star=(x,y,s)=>group(x,y,s,path(ink,'M-3 -16H3L6 -7H16V-2L9 4L11 15L0 10L-11 15L-9 4L-16 -2V-7H-6Z')+
    path(light,'M0 -13L4 -4H13L6 2L8 11L0 6L-8 11L-6 2L-13 -4H-4Z')+path(glow,'M0 -12V2L-10 -3H-3Z'));
  const flag=(x,y,c)=>{ c=flagPaint(c); return post(x,y+3,36)+box(x,y,8,6,light)+path(ink,`M${x+6} ${y+4}h31l-6 10 6 9h-31z`)+
    path(c[1],`M${x+8} ${y+6}h25l-5 8 5 6h-25z`)+box(x+8,y+6,23,3,c[0])+box(x+12,y+11,5,6,ivory); };
  const pane=(x,y,w,h)=>box(x-2,y-2,w+4,h+4,ink)+box(x,y,w,h,orange)+box(x+1,y+1,w-3,h-4,light)+
    box(x+1,y+1,4,h-4,glow)+box(x+w/2-1,y,2,h,beam)+box(x,y+h/2-1,w,2,beam)+box(x-3,y+h+2,w+6,3,oak);
  const door=(x,y)=>group(x,y,1,
    path(ink,'M-14 0v-24h4v-5h5v-3H5v3h5v5h4V0Z')+
    path(beam,'M-10 -2v-21h4v-4H6v4h4v21Z')+box(-8,-20,3,18,cedar)+box(-3,-20,3,18,cedar)+
    box(3,-12,4,4,light)+box(-6,-26,12,6,orange)+box(-5,-26,9,3,glow)+box(-16,-2,32,4,mortar)+box(-14,-2,28,2,stone));
  function crate(x,y){
    return group(x,y,1,box(0,0,23,21,ink)+box(2,2,19,17,oak)+box(5,5,13,11,beam)+
      path(cedar,'M3 3h4l13 13v2h-4L3 5z M20 3h-4L3 16v2h4L20 5z')+box(2,2,19,3,honey));
  }
  function chimney(x,y){
    return group(x,y,1,box(-9,4,18,31,ink)+box(-6,4,12,28,beam)+box(-6,4,8,28,cedar)+
      path(oak,'M-6 11h7v4h-7z M-3 19h7v4h-7z')+bar(-12,0,24));
  }

  // Shingle courses widen towards the gutter. The alternating tiles catch
  // sunlight along the left edge, the right flank falls into blue shadow.
  function roof(x,y,w,h,c){
    const courses=Math.floor(h/6);
    let tiles='';
    for(let i=0;i<courses;i++){
      const r=Math.round(w*(i+1)/courses/2), top=y-h+i*6;
      tiles+=box(x-r-3,top-2,2*r+6,10,ink)+box(x-r,top,2*r,6,c[2])+box(x-r,top,Math.round(r*1.35),5,c[1])+
        box(x-r,top,Math.min(7,r),5,c[0])+box(x+r-4,top,4,6,c[3]);
      for(let u=x-r+11;u<x+r-6;u+=13) tiles+=box(u,top+2,3,4,u<x+r*.35?c[2]:c[3]);
    }
    return tiles+box(x-w/2-5,y-2,w+10,7,ink)+box(x-w/2-3,y-2,w+6,3,c[3]);
  }
  function cottage(x,c,flip){
    const palette=roofPaint(c,roofs[c]);
    return group(x,0,1,shade(19,188,29)+chimney(flip?12:28,138)+box(-1,151,42,39,ink)+
      box(2,154,36,32,plaster)+box(29,154,9,32,oak)+box(2,163,36,5,cedar)+pane(flip?23:5,171,10,10)+
      box(flip?5:22,170,13,18,ink)+box(flip?8:25,173,7,13,beam)+roof(20,160,50,24,palette));
  }
  function workshop(c){
    // The chimney flue is behind the long slate roof, directly below the smoke.
    return box(89,134,126,54,ink)+box(93,139,118,45,plaster)+box(179,139,31,45,oak)+
      box(92,140,118,9,cedar)+post(92,143,45)+post(171,143,45)+post(204,143,45)+
      pane(106,154,16,20)+pane(183,154,15,20)+door(147,188)+
      path(ink,'M77 147L113 95H191L226 147Z')+path(c[2],'M83 143L115 98H190L220 143Z')+
      repeat(6,i=>box(116-5*i,99+i*7,72+10*i,4,c[1])+box(174+i*5,99+i*7,10,4,c[0]))+
      chimney(180,112)+bar(80,140,145)+roof(136,142,85,48,c)+
      path(ink,'M100 144L136 108L171 144Z')+path(plaster,'M109 141L136 114L163 141Z')+
      // Brass cog over the entrance.
      group(136,132,1,repeat(8,i=>`<g transform="rotate(${45*i})">${box(-3,-13,6,7,beam)}</g>`)+
        '<circle r="10" fill="#824330"/><circle r="8" fill="#ffcc52"/><circle r="4" fill="#492c40"/>')+
      crate(78,169)+crate(207,169);
  }
  function library(c){
    const wing=box(83,134,42,54,ink)+box(87,137,35,48,plaster)+box(87,142,35,6,oak)+
      pane(91,154,15,20)+roof(104,136,50,36,c);
    return pair(wing)+box(117,101,66,88,ink)+box(121,106,58,79,ivory)+box(165,106,14,79,oak)+
      box(121,105,58,12,cedar)+bar(113,145,74)+pane(128,122,15,18)+pane(155,122,15,18)+
      pair(box(124,159,6,24,stone)+box(123,178,8,7,mortar))+door(150,188)+
      roof(150,107,77,66,c)+box(147,33,6,11,ink)+
      // Crescent finial and a small open book across the facade.
      path(light,'M153 19h-9v3h-5v12h5v4h14v-5h4v-6h-4v4h-9v-3h-3v-5h7z')+
      group(150,98,1,path(ink,'M-18 -10L0 -7L18 -10V11L0 14L-18 11Z')+
        path(ivory,'M-15 -7L-2 -4V10L-15 7ZM15 -7L2 -4V10L15 7Z')+
        box(-12,-2,7,2,oak)+box(5,-2,7,2,oak)+box(-12,3,7,2,oak)+box(5,3,7,2,oak));
  }
  function harbor(c){
    // A low boathouse and a copper lantern room. The beacon is centred at (160,123).
    return box(86,152,65,36,ink)+box(89,155,59,30,plaster)+roof(116,155,70,36,c)+pane(97,163,17,14)+
      path(ink,'M122 189L137 129H182L196 189Z')+path(ivory,'M127 186L140 132H179L191 186Z')+
      path(stone,'M171 132H179L191 186H178Z')+path(c[2],'M136 144H181L184 157H132Z M129 172H188L191 185H127Z')+
      box(137,106,46,30,ink)+box(141,110,38,23,orange)+box(144,112,32,19,light)+box(153,110,14,22,glow)+
      box(148,108,3,26,ink)+box(169,108,3,26,ink)+box(128,130,64,8,ink)+box(130,131,60,3,c[0])+
      roof(160,103,57,36,c)+box(158,58,4,10,ink)+box(156,53,8,8,light)+door(159,190)+
      crate(76,168)+crate(186,168)+bar(77,185,144);
  }
  function market(c){
    return box(86,110,128,77,ink)+box(91,115,118,69,beam)+box(91,115,118,23,plaster)+
      post(86,129,58)+post(205,129,58)+pane(102,144,16,19)+pane(179,144,16,19)+
      roof(150,114,140,42,c)+flag(146,42,c)+
      // Striped canvas and a counter piled high with fruit.
      path(ink,'M93 110H207L225 140V148H75V140Z')+
      repeat(9,i=>{
        const x=78+i*16, a=96+i*12;
        return path(i%2?ivory:c[1],`M${a} 113h12L${x+16} 137h-16Z`)+
          path(i%2?plaster:c[2],`M${x} 137h16v7h-3v4h-10v-4h-3z`)+box(x,135,16,3,i%2?ivory:c[0]);
      })+box(80,165,140,23,ink)+box(84,171,132,14,cedar)+repeat(11,i=>box(84+12*i,171,8,13,oak))+
      repeat(13,i=>{
        const x=88+i*10, top=157+i%3*2;
        return box(x,top,9,10,ink)+box(x+1,top,7,8,['#f0563e','#b3d948','#ffb22e'][Math.floor(i/5)])+
          box(x+2,top+1,3,3,ivory)+box(x+4,top-3,4,3,grass);
      })+bar(79,165,142);
  }
  function theater(c){
    const curtain=path(ink,'M76 117H133L114 153L122 184H76Z')+
      path(c[2],'M80 121H127L109 152L117 182H80Z')+
      path(c[1],'M84 121H106L94 154L100 181H84Z M113 121H120L105 151L109 181H104L99 151Z')+
      box(79,149,33,8,orange)+box(79,150,33,4,light)+post(72,119,67);
    return box(76,111,148,74,ink)+path('#74507c','M146 122H154L185 182H115Z')+
      pair(curtain)+star(150,150,.95)+roof(150,116,148,54,c)+flag(146,36,c)+
      box(66,113,168,13,ink)+repeat(13,i=>box(71+12*i,117,6,5,glow))+
      star(150,108,1.25)+bar(67,180,166)+box(115,188,70,4,beam);
  }
  function landmark(track){
    return {maker:workshop,writer:library,founder:harbor,seller:market,show:theater}[track](roofPaint(track,roofs[track]));
  }
  function bunting(y,c){
    return '<g transform="translate(0 '+y+')">'+
      '<path d="M66 0Q150 31 234 0" fill="none" stroke="#462d44" stroke-width="3"/>'+
      repeat(11,i=>{
        const x=75+15*i, top=Math.round(15.5*(1-((x-150)/84)**2));
        return path([c[1],light,ivory,'#ff6572'][i%4],`M${x-6} ${top}h12l-6 12Z`);
      })+'</g>';
  }
  function lantern(x,y){
    return group(x,y,1,post(-4,15,38)+box(-8,49,16,5,ink)+
      '<g style="opacity:var(--stars)"><circle r="24" cy="8" fill="#ffae32" opacity=".2"/></g>'+
      box(-8,0,16,19,ink)+box(-5,3,10,13,orange)+box(-4,4,7,9,glow)+
      box(-11,-2,22,4,ink)+box(-5,-6,10,4,ink)+box(-2,-9,4,4,light));
  }
  function flowerbed(x,y,c){
    return group(x,y,1,box(0,0,38,8,'#21474b')+box(4,-5,31,9,grass)+
      repeat(4,i=>box(i*8+5,i%2?-9:-5,5,6,[light,c[0],'#ff7280',ivory][i])));
  }
  function supplies(track,c){
    // The residents have started moving in before the doors are open.
    if(track==='maker'){
      const log=(x,y)=>group(x,y,1,box(0,0,33,13,ink)+box(2,2,22,9,cedar)+
        box(2,2,22,3,oak)+box(22,2,9,9,honey)+box(25,5,4,4,beam));
      return log(210,177)+log(220,166)+log(209,155)+box(214,160,3,29,beam);
    }
    if(track==='writer'){
      return repeat(5,i=>group(214+(i%2)*6,182-i*7,1,box(0,0,27,8,ink)+
        box(2,1,23,5,[c[1],cedar,'#307983'][i%3])+box(7,2,16,3,ivory)+box(3,2,2,3,light)));
    }
    if(track==='founder'){
      return crate(208,169)+group(224,157,1,path(ink,'M3 0h19v4h3v25h-3v4H3v-4H0V4h3Z')+
        box(3,3,19,27,cedar)+box(5,3,5,27,oak)+box(14,3,3,27,beam)+
        repeat(2,i=>box(1,6+i*16,23,5,ink)+box(2,6+i*16,17,3,mortar)));
    }
    if(track==='seller'){
      return crate(208,169)+crate(226,169)+repeat(6,i=>group(210+i*6,158+i%2*5,1,
        box(0,0,9,8,ink)+box(1,0,7,6,i%2?'#f8452c':'#b5d94d')+box(4,-4,4,4,grass)));
    }
    return group(213,158,1,box(0,0,32,31,ink)+box(3,4,26,22,c[2])+
      path(honey,'M2 5h4l6 15L18 5h3l5 14 4 -14v9l-4 11h-2l-5 -14 -6 14h-3z')+
      box(2,1,28,4,ivory)+box(2,25,28,4,orange)+path(ink,'M7 0L23 -16L26 -13L11 0Z M7 -14L23 0H19L5 -11Z'));
  }
  // On a new plot, a piece of the future landmark is already taking shape.
  function site(track,c){
    const frame=pair(post(88,110,78)+post(117,121,57)+
      path(beam,'M91 147L123 119H131L99 151Z M91 153L118 179H108L91 162Z')+
      path(oak,'M91 147L123 119H127L95 147Z M91 153L118 179H114L91 157Z'))+bar(78,119,144)+bar(78,146,144);
    let top;
    if(track==='maker'){
      top=post(138,76,47)+path(ink,'M79 120L139 71L200 120H185L139 85L93 120Z')+
        path(oak,'M83 120L139 74L196 120H189L139 82L89 120Z')+
        roof(127,119,67,24,c)+flag(203,86,c);
    }else if(track==='writer'){
      top=box(129,97,42,26,ink)+box(133,99,34,24,plaster)+pane(143,100,14,13)+
        roof(150,95,58,54,c)+flag(82,87,c);
    }else if(track==='founder'){
      // A timber hoist swings a crate over the pier.
      top=post(173,64,90)+post(186,68,84)+path(beam,'M129 76H140L180 102V113Z')+bar(92,67,118)+
        box(108,75,3,25,ink)+crate(98,98)+flag(181,37,c)+
        box(135,106,31,17,c[2])+box(135,110,31,6,c[0]);
    }else if(track==='seller'){
      top=post(143,87,36)+flag(143,65,c)+path(ink,'M84 119L103 92H197L216 119Z')+
        repeat(7,i=>path(i%2?ivory:c[1],`M${104+i*13} 95h13L${89+(i+1)*17} 119h-17Z`));
    }else{
      top=pair(post(85,78,49))+bunting(87,c)+star(150,101,1.1)+flag(85,51,c)+flag(207,51,c);
    }
    const tent=path(ink,'M41 188L69 144H91L115 188Z')+path(c[1],'M46 185L70 147H89L109 185Z')+
      path(c[0],'M46 185L70 147L91 185Z')+path(c[3],'M55 185L70 157L82 185Z')+box(64,144,12,4,honey);
    const ladder=group(190,124,1,'<g transform="skewX(-12)">'+
      repeat(7,i=>box(0,4+9*i,22,5,beam)+box(0,4+9*i,20,3,honey))+
      box(-2,0,5,66,beam)+box(20,0,5,66,beam)+box(-2,0,2,66,honey)+box(20,0,2,66,honey)+'</g>');
    return top+box(96,157,112,32,mortar)+repeat(3,row=>repeat(5,i=>
      box(96+i*22+row%2*6,158+10*row,20,8,row===0?stone:plaster)))+
      frame+pair(box(90,121,4,4,ivory)+box(90,148,4,4,ivory))+ladder+
      tent+crate(27,168)+supplies(track,c)+
      box(106,186,24,5,beam)+box(110,183,16,5,orange)+box(113,179,10,7,light)+
      // A stack of boards and a painted site marker.
      post(259,153,37)+box(246,143,35,21,ink)+box(248,145,31,17,c[2])+
      path(ivory,'M253 151H265V148L275 154L265 160V157H253Z')+
      bar(247,183,32)+bar(251,176,32);
  }

  // In night skins, cool the plaster and tiles while leaving the lamps lit.
  const dusk = new Map();
  function nighttime(color){
    if(!dusk.has(color)){
      const rgb=[1,3,5].map((offset,i)=>Math.round(parseInt(color.slice(offset,offset+2),16)*[.58,.62,.78][i]+[13,12,37][i]));
      dusk.set(color,[light,glow,orange].includes(color)?color:'rgb('+rgb.join(',')+')');
    }
    return dusk.get(color);
  }
  function districtArt(track,stage){
    const c=roofPaint(track,roofs[track]);
    let s=shade(150,191,119)+pair(flowerbed(41,182,c));
    if(stage===0) s+=site(track,c);
    else{
      if(stage>=2) s+=cottage(31,track,false)+cottage(229,track,true);
      s+=landmark(track);
      if(stage>=3) s+=bunting(132,c)+lantern(66,138)+lantern(234,138)+pair(flowerbed(89,185,c));
      if(stage>=4){
        // The fluttering banners themselves live in townLife's animation layer.
        s+=pair(post(14,110,78)+box(12,180,12,9,ink)+star(18,105,.62));
        s+=pair(post(75,99,83)+lantern(79,48)+star(79,34,.6))+bunting(59,c);
      }
    }
    if(isMoonlit()) s=s.replace(/#[a-f0-9]{6}/g,nighttime);
    return '<g shape-rendering="crispEdges">'+s+'</g>';
  }
  return {districtArt,landmark,cottage};
})();
