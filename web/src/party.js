// One illustrated keepsake. Work at 384 × 240, then render at 5× for the PNG.
// Keep the export independent of app fonts, animation and network access.
function partyScene(crew, sky){
  const dusk=sky===0, polar=sky===2;
  const tone=[
    ['#221953','#433383','#9c5393','#f58481','#ffbe77','#fdc2a3','#db7d95','#ab698e','#824e92','#483e83','#36326c','#232858','#9c6998','#fc9f8f'],
    ['#0c133e','#182465','#354da4','#587adb','#94bce6','#d4e9ff','#879bdb','#687bbc','#475dab','#343f88','#252c71','#162254','#41529e','#7aafea'],
    ['#0e1547','#1f305e','#305690','#4aafb4','#beeecc','#dcf9ec','#61caba','#619aba','#4966a0','#374077','#262c5f','#18214b','#4876a2','#85e4c9']
  ][sky];
  const [top,blue,violet,rose,gold,snow,cloud,ridge,rock,shade,hill,far,lake,wave]=tone;
  const ink='#181633', dark='#251937', coal='#4d2942', bark='#843f39', ember='#f46b35';
  const fire='#ffa841', honey='#ffd568', light='#fffaaf', white='#fff7d8';
  let seed=318;
  const rand=max=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return Math.floor(seed*max/4294967296)};
  const many=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
  const path=(c,d)=>`<path fill="${c}" d="${d}"/>`;
  const box=(x,y,w,h)=>`M${x} ${y}h${w}v${h}h-${w}Z`;
  const r=(c,...size)=>path(c,box(...size));
  const group=(cls,a)=>`<g class="party-${cls}">${a}</g>`;
  const at=(x,y,a,k=1)=>`<g transform="translate(${x} ${y}) scale(${k})">${a}</g>`;
  const fade=(opacity,a)=>`<g opacity="${opacity}">${a}</g>`;
  const mirror=a=>`<g transform="translate(384 0) scale(-1 1)">${a}</g>`;
  const pool=(c,x,y,rx,ry)=>`<ellipse fill="${c}" cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"/>`;
  const halo=(x,y,rx,ry=rx)=>pool('url(#campGlow)',x,y,rx,ry);
  const spark=(x,y,c=white,k=1)=>at(x,y,path(c,'M0 -4H1V-1H2V0H4V1H2V2H1V5H0V2H-1V1H-3V0H-1V-1H0Z'),k);
  const defs=`<defs>
    <linearGradient id="campSky" x2="0" y2="1">${[top,blue,violet,rose,gold].map((c,i)=>`<stop offset="${i*.25}" stop-color="${c}"/>`).join('')}</linearGradient>
    <radialGradient id="campGlow"><stop stop-color="#fffad3"/><stop offset=".25" stop-color="#ffcb51" stop-opacity=".82"/><stop offset="1" stop-color="#ff7c40" stop-opacity="0"/></radialGradient>
    <radialGradient id="campPool"><stop stop-color="#ffbe52"/><stop offset=".36" stop-color="#d86a38"/><stop offset=".75" stop-color="#874042"/><stop offset="1" stop-color="#413054" stop-opacity=".1"/></radialGradient>
    <linearGradient id="campLights" x2="0" y2="1"><stop stop-color="#4feebb" stop-opacity="0"/><stop offset=".55" stop-color="#4feebb" stop-opacity=".32"/><stop offset="1" stop-color="#86ffcf"/></linearGradient>
  </defs>`;
  // A calm band of light across the valley. Vary the length of the curtains
  // with a fixed wave so that the aurora is identical in the saved picture.
  const lights=y=>path('url(#campLights)',many(174,i=>{
    const bottom=Math.round(y+12*Math.sin(i*.06)+4*Math.sin(i*.14));
    return box(16+2*i,bottom-34,2,34+rand(4));
  }));
  const stars=many(3,i=>group('twinkle'+i,path([snow,white,light][i],many(42,()=>box(rand(384),rand(70),1,1)))+
    [[50,32],[113,21],[207,42],[311,8],[249,19],[191,10],[85,44],[163,35],[297,48]].slice(i*3,i*3+3)
      .map(([x,y])=>spark(x,y,white,i===0?1:.67)+fade(.23,halo(x,y,6))).join('')));
  const moon=at(277,34,fade(.37,halo(0,0,48))+fade(.12,pool(white,0,0,24,24))+
    fade(.2,pool(white,0,0,19,19))+path(light,'M-6 -15H6V-13H10V-10H13V-6H15V6H13V10H10V13H6V15H-6V13H-10V10H-13V6H-15V-6H-13V-10H-10V-13H-6Z')+
    path(white,'M-6 -15H6V-13H10V-10H13V-6H15V4H10V7H5V9H-4V7H-8V3H-11V-7H-10V-11H-6Z')+
    fade(.55,path(honey,'M-9 -7h4v3h-4zM-3 -9h2v2h-2zM4 4h5v4H4zM8 1h3v3H8zM-7 10h3v2h-3Z')));
  const mist=(x,y,k)=>at(x,y,path(cloud,'M0 0v-2h9v-3h14v-4h5v-2h12v3h6v4h11v2h8V0Z')+
    path(snow,'M9 -2h51v1H9zM22 2h11v1H22zM44 2h31v1H44z'),k);
  const skyArt=r('url(#campSky)',0,0,384,104)+(polar?lights(42)+fade(.38,lights(27)):'')+
    stars+moon+group('comet',at(229,12,fade(.3,path(white,'M0 0l27 -11L3 1Z'))+spark(0,0)))+
    fade(.72,mist(24,55,1)+mist(137,62,.8)+mist(224,59,.7)+mist(275,78,1.3)+mist(66,80,1.6))+
    fade(.42,path(snow,many(30,()=>box(rand(384),64+rand(33),rand(34)+8,1))));
  // Cut the lit faces and the shadows out of the same mountain profile.
  const peak=(x,y,k,c,shadow,summit)=>at(x,y,
    path(c,'M-69 64L-47 40L-40 37L-24 17L-19 16L-6 2L0 0L9 12L14 14L26 27L35 31L60 62H-69Z')+
    path(shadow,'M0 0L9 12L14 14L26 27L35 31L60 62H0L12 47L1 32L8 36L-4 18L2 22L-2 12Z')+
    path(shadow,'M-45 57L-28 28L-34 46L-16 29L-11 23L-19 44L-9 40L-30 60Z')+
    path(summit,'M-42 39L-24 17L-19 16L-6 2L0 0L5 7L0 5L-6 15L-6 10L-16 21L-22 22Z')+
    path(cloud,'M1 3L9 12L14 14L26 27L15 20L15 24L6 14L3 15Z'),k);
  const forest=(c,y,h)=>path(c,many(96,i=>{
    const x=i*4, n=rand(h)+6;
    return `M${x-6} ${y}l6 -${n}l6 ${n}Z`;
  }));
  const cabin=(x,y)=>at(x,y,r(far,0,-6,11,7)+path(ink,'M-2 -5L4 -11H8L14 -5Z')+r(honey,2,-4,2,2)+r(fire,8,-4,1,3));
  const alpine=peak(40,63,.9,ridge,rock,cloud)+peak(182,70,.78,ridge,rock,snow)+
    peak(310,60,1,ridge,rock,snow)+peak(132,46,1.1,rock,shade,snow)+peak(216,66,.8,rock,shade,snow)+
    path(hill,'M0 63L47 76L59 72L87 85L99 84L160 104L237 93L271 79L285 81L337 62L384 56V116H0Z')+
    forest(hill,111,10)+forest(far,115,8)+cabin(240,113)+cabin(257,113)+cabin(275,112)+
    r(far,226,103,8,10)+path(ink,'M225 104L230 91L235 104Z')+r(light,229,105,2,4)+
    path(honey,many(36,()=>box(67+rand(240),110+rand(4),rand(2)+1,1)));
  const reflection=r(lake,0,115,384,40)+fade(.6,r(wave,0,115,384,1))+
    fade(.46,path(shade,many(125,()=>box(rand(384),116+rand(29),rand(20)+4,rand(2)+1))))+
    fade(.68,path(wave,many(86,()=>box(rand(384),116+rand(27),rand(14)+2,1))))+
    group('water',path(snow,many(25,i=>box(274-rand(i+5),116+i,rand(i+4)+2,1)))+
      path(honey,many(15,i=>box([240,257,228][i%3]-rand(6),117+rand(10),rand(6)+1,1))))+
    r(ink,0,143,384,12);
  // Tree lines at three distances frame the lake. Leave the middle clear so
  // even the tallest hat doesn't compete with the lanterns.
  const pine=(x,y,k,main,rim,shadow)=>at(x,y,
    r(shadow,-3,-75,6,78)+
    path(main,'M0 -95L-10 -76L-5 -77L-16 -62L-7 -64L-20 -48L-12 -49L-25 -32L-12 -34L-31 -14L-15 -16L-19 -11L0 -16L25 -11L20 -16L31 -15L14 -36L23 -33L9 -51L20 -48L8 -65L14 -63L4 -77L8 -76Z')+
    path(shadow,'M-13 -62L-3 -65L-10 -64L3 -67L-6 -58L-3 -62Z M-18 -49L1 -54L-3 -50L7 -49L-7 -45L-6 -49L-11 -46L-10 -50Z M-22 -33L-5 -40L-7 -36L10 -37L-4 -30L-4 -33L-14 -29L-10 -34Z M-21 -16L-4 -24L-6 -19L9 -21L-4 -15L-12 -13L-8 -17Z')+
    path(rim,'M0 -95L8 -76L3 -78Z M6 -72L14 -63H10L7 -68H4Z M8 -64L20 -48L16 -50L9 -56L11 -56Z M12 -48L23 -33L17 -36L10 -42L13 -42L8 -48Z M15 -33L31 -15L23 -19L15 -26L18 -26L10 -32Z'),k);
  const bank=pine(64,140,.56,hill,shade,far)+pine(88,139,.36,hill,shade,far)+
    pine(105,143,.23,far,hill,ink)+path(far,'M0 115L45 120L87 132L100 132L106 136L131 139L131 141H0Z')+
    r(ink,0,139,122,2)+fade(.52,path(far,'M62 141H115V142H99V143H113V145H59Z'));
  const trees=bank+mirror(bank)+pine(45,151,1.06,far,hill,ink)+
    pine(12,154,1.63,ink,far,'#121430')+
    mirror(pine(49,157,1.17,far,hill,ink)+pine(9,146,1.48,ink,far,'#121430'));
  const meadow=path('#31315a','M0 123L79 136L99 140L161 144L260 144L317 137L384 123V240H0Z')+
    path('#432c4e','M0 149L81 148L114 154L224 150L280 152L384 138V240H0Z')+
    pool('url(#campPool)',192,200,178,57)+
    fade(.5,path(dark,many(150,()=>box(rand(384),152+rand(88),rand(8)+2,rand(2)+1))))+
    fade(.55,path('#f19a58',many(90,()=>box(75+rand(233),157+rand(79),rand(8)+1,1))))+
    path('#edaa5c',many(40,()=>box(123+rand(135),181+rand(55),rand(5)+1,2)));
  const lamp=(x,y,k)=>at(x,y,halo(0,0,22)+r(dark,-1,-19,3,14)+r(ink,-6,-6,12,14)+
    path(ink,'M-8 -5L-3 -10H3L8 -5ZM-7 5H7V9H-7Z')+
    r(bark,-6,-6,12,2)+r(honey,-4,-4,8,9)+r(white,-2,-3,4,6)+r(ember,-4,4,8,2)+r(fire,-4,8,8,1)+
    group('glow',fade(.6,halo(0,0,17))),k);
  const branch=path(ink,'M0 0H50L45 7H50L36 13H40L20 19L3 40V54L32 52L57 44L45 50H58L38 54L8 65V170H0Z')+
    path('#563550','M1 75L7 63L6 80L2 79L1 118Z M26 57L43 51L37 54Z');
  const lanterns=branch+mirror(branch)+lamp(42,71,1)+lamp(340,67,.84);
  const tent=at(64,169,
    pool(dark,0,0,55,5)+path(ink,'M-53 0L-21 -55H14L51 2Z')+
    path('#aa4746','M-48 -2L-20 -52H11L-16 -2Z')+
    path('#f47842','M-47 -5L-19 -52H11L-10 -5Z')+
    path(honey,'M-19 -52H14L46 -2H-14L11 -49H-21Z')+
    path('#ff9a3d','M14 -49L42 -5H-12Z')+
    path(ink,'M13 -44L22 -21L36 -1H-7L5 -16Z')+
    path('#4c2337','M14 -39L30 -3H2Z')+
    path(bark,'M-14 -6L13 -50L6 -23L0 -10Z')+
    path(light,'M13 -49L43 -4L30 -13L22 -22Z')+
    r(ink,-14,-5,14,2)+r(ink,29,-7,14,2)+r(white,-20,-52,34,1)+
    path('#b54844','M-40 -8L-21 -45L-35 -6H-48Z M-18 -10L2 -46L-14 -11Z')+
    path(light,'M-16 -37L-14 -32L-9 -30L-14 -28L-16 -23L-18 -28L-23 -30L-18 -32Z')+
    r(ink,-22,-61,3,11)+path('#fc5751','M-20 -61H-5L-9 -57L-5 -54H-20Z')+
    r(ink,12,-56,3,10)+lamp(14,-26,.7));
  const timber=(x,y)=>at(x,y,path(ink,'M-22 -3H18V-5H24V-2H26V4H23V6H-22Z')+
    r(bark,-20,-2,38,6)+r(ember,-20,-2,36,2)+r(coal,-17,1,19,1)+
    r(fire,18,-2,6,6)+r(honey,18,-2,5,2)+r(bark,20,0,2,2));
  const woodpile=timber(332,172)+timber(328,164)+timber(336,157);
  const bunting=at(293,143,r(ink,0,-51,3,52)+r(bark,2,-49,1,49)+path(ink,'M-2 -48L30 -41L60 -45V-44L31 -39L-2 -46Z')+
    [ember,light,'#5ee2bb','#f27776',honey].map((c,i)=>at(5+i*11,-45+[0,2,5,4,2][i],path(c,'M0 0H8L4 10Z'))).join('')+
    path(ink,'M-3 -48H6V-51H-3Z'));
  const campsite=trees+meadow+lanterns+tent+bunting+woodpile;
  // Arrange by number of earned companions. The builder is always in the
  // first slot. On larger trips the party curves around the campfire.
  const slots=[
    [[147,204]],
    [[146,201],[238,201]],
    [[192,163],[127,201],[257,201]],
    [[155,184],[229,184],[96,204],[288,204]],
    [[192,164],[139,186],[245,186],[86,205],[298,205]],
    [[164,177],[220,177],[113,188],[271,188],[64,207],[320,207]]
  ][crew.length-1];
  const k=crew.length<3?1.5:crew.length<5?1.3:1.18;
  const people=crew.map(({look,i},n)=>{
    const [x,y]=slots[n];
    return at(x,y,fade(.75,pool(dark,x<192?-6:6,0,22,4))+
      `<g data-party-member="${i}" transform="scale(${k}) translate(-24 -54)">${Wardrobe.art(look)}</g>`);
  }).join('');
  const stone=(x,y)=>at(x,y,path(dark,'M-5 -2H-3V-4H4V-2H6V4H-6V0H-5Z')+
    r('#785064',-4,-1,8,4)+r('#d88263',-4,-2,7,3)+r(honey,-2,-3,6,2));
  const bonfire=at(192,207,
    fade(.7,pool(coal,0,2,36,9))+group('glow',fade(.72,halo(0,-6,54,30)))+
    stone(-23,-4)+stone(23,-4)+r(ink,-21,-5,42,10)+r(bark,-18,-4,36,7)+r(ember,-14,0,28,2)+
    path(ink,'M-19 -8L22 1L19 9L-23 0Z M19 -8L-22 1L-19 9L23 0Z')+
    path(bark,'M-19 -7L20 2L18 7L-21 -1Z M19 -7L-20 2L-18 7L21 -1Z')+
    path(fire,'M-18 -7L16 1L15 3L-20 -5Z M18 -7L-16 1L-15 3L20 -5Z')+
    stone(-28,1)+stone(28,1)+stone(-20,6)+stone(20,6)+stone(-10,9)+stone(10,9)+stone(0,10)+
    group('flame',path('#ef4f36','M-15 -4V-12H-18V-22L-10 -16V-25L-2 -36L-1 -28L6 -20L13 -28V-18H16V-9L10 -2H-11Z')+
      path(fire,'M-12 -4L-14 -16L-9 -13L-5 -22L-6 -26L-2 -32L1 -22L6 -16L10 -21L13 -15L10 -6L4 -2H-6Z')+
      path(light,'M-9 -6L-9 -11L-6 -9L-3 -15L0 -22L4 -13L7 -13L6 -6L2 -2H-5Z')+
      path(white,'M-4 -5L0 -13L4 -5L2 -3H-3Z'))+
    fade(.42,halo(0,-13,32))+
    group('heat',path(light,'M-17 -28h2v3h-2ZM9 -30h2v2H9ZM-10 -34h2v3h-2Z'))+
    group('heat2',path(fire,'M21 -16h2v2h-2ZM-20 -20h2v2h-2Z M4 -31h2v3H4Z')));
  // A kettle, an enamel mug and a rolled sleeping mat in the foreground.
  const kettle=at(crew.length===3?306:crew.length<=2?288:252,221,pool(coal,-5,1,24,3)+
    path(ink,'M-16 -4V-12H-12V-22H-9V-25H6V-22H9V-12H14V-4H10V0H-12V-4Z M-9 -14H6V-22H-9Z')+
    path(ink,'M-14 -14H-21V-11L-12 -6Z M-3 -17H2V-13H-3Z')+
    r('#4c4661',-11,-10,20,8)+r('#2d2749',4,-8,6,6)+r('#d46f43',-12,-11,21,2)+
    r(honey,-11,-8,3,4)+r(ember,-7,-8,2,5)+r(honey,-10,-22,1,5)+
    group('steam',fade(.7,path(snow,'M-20 -16v-4h-2v-4h2v-3h2v4h-2v2h2v5Z'))));
  const mug=at(119,221,pool(coal,0,1,11,2)+r(dark,-7,-11,14,12)+r('#eb6850',-5,-9,10,9)+
    r('#ac3542',-5,-8,4,8)+r(white,-6,-10,12,2)+r(honey,3,-7,2,4)+
    path(ink,'M-7 -8h-5v7h5v-2h-3v-3h3Z'));
  const bedroll=at(49,191,pool(dark,10,1,33,4)+r(ink,-12,-20,49,21)+r('#367677',-10,-18,45,17)+
    r('#79b694',-10,-17,45,4)+r(dark,5,-19,5,18)+r(dark,25,-19,5,18)+r(honey,5,-13,5,4)+r(honey,25,-13,5,4)+
    r(ink,-13,-17,15,15)+r('#759fac',-11,-15,11,11)+r('#255665',-9,-13,7,7));
  const sprig=(x,y,k)=>at(x,y,path('#14213b','M0 0L-10 -10L-4 -9L-6 -16L2 -11L8 -15L6 -5L14 -7L8 0Z')+
    path('#225166','M1 -4L-6 -16L1 -10L7 -14L4 -6L12 -7L6 -4Z')+
    path('#45a08d','M-6 -16L-1 -11L-5 -13Z M7 -14L3 -8L3 -11Z M9 -7H14L8 -5Z'),k);
  const cap=(x,y,k)=>at(x,y,r('#f7be8d',-3,-9,6,9)+r('#a36b73',-2,-7,2,5)+
    path('#d94a50','M-10 -7V-12H-7V-16H-4V-18H5V-16H8V-12H10V-7Z')+
    r('#fe8155',-4,-17,9,3)+r(white,-6,-14,4,3)+r(white,4,-12,3,3),k);
  const edge=path('#151732','M0 170L16 187L14 198L58 206L60 216L100 225L91 229L153 240H0Z')+
    sprig(8,206,2.1)+sprig(59,225,1.03)+sprig(27,222,1.2)+sprig(99,240,.9)+
    cap(41,222,1.25)+cap(25,232,.75)+sprig(6,234,1.25)+sprig(77,238,.85);
  const flora=path(ink,'M0 240L10 223L68 228L121 235L171 231L198 236L242 233L252 237L359 217L384 223V240Z')+
    edge+mirror(edge)+sprig(141,241,.65)+sprig(242,242,.7);
  const motes=many(2,i=>group('motes'+i,many(14,()=>{
      const x=rand(384), y=146+rand(92);
      return fade(.72,halo(x,y,5))+r(light,x,y,1,1);
    })));
  // On the first trip, a sleeping camp cat keeps the solo builder company.
  const cat=at(249,198,
    pool(coal,0,1,28,6)+pool(ink,0,-2,24,6)+pool('#a84458',0,-3,23,5)+
    r('#f08965',-17,-2,33,2)+
    path(ink,'M-13 -5V-15H-7V-20H-2V-24H12V-21H17V-17H20V-6H14V-4Z')+
    path(ember,'M-10 -6V-14H-6V-18H0V-22H11V-19H15V-16H18V-7H12V-6Z')+
    path(honey,'M0 -22H11V-19H15V-16H-2Z')+
    r(bark,4,-22,3,6)+r(bark,10,-21,2,4)+
    path(ink,'M-21 -7V-19H-20V-25H-17V-23H-15V-21H-8V-23H-6V-25H-3V-17H-1V-7H-5V-4H-17V-7Z')+
    path(fire,'M-19 -8V-16H-18V-22L-15 -19H-8L-5 -22V-16H-3V-8H-6V-6H-16V-8Z')+
    r(bark,-15,-19,2,4)+r(bark,-10,-19,2,3)+
    path(white,'M-17 -10H-6V-6H-17Z')+
    path(ink,'M-18 -13H-17V-12H-14V-13H-13V-11H-18Z M-10 -13H-9V-12H-6V-13H-5V-11H-10Z')+
    r(coal,-13,-10,3,2)+r(white,-4,-8,7,3)+
    path(bark,'M18 -15H22V-5H18V-3H3V-9H14Z')+r(fire,4,-8,15,4)+r(white,4,-8,6,4)+r(bark,13,-8,2,4));
  const props=(crew.length<5?bedroll:'')+(crew.length===1?cat:'');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1200" viewBox="0 0 384 240" shape-rendering="crispEdges" aria-hidden="true">${defs+skyArt+alpine+reflection+campsite+props+motes+people+bonfire+kettle+mug+flora}</svg>`;
}

function openParty(){
  const crew=Wardrobe.party(), owner=S.uid;
  if(!crew.length || S.sample || document.getElementById('partyDialog')) return;
  const panel=document.createElement('dialog');
  panel.id='partyDialog';
  panel.setAttribute('aria-labelledby','partyTitle');
  const names=crew.map(({i})=>Wardrobe.names[i]).join(' · ');
  const skies=['Dusk','Moonlight','Aurora'];
  panel.innerHTML=`<div class="dlg">
    <div class="dlg-h"><div><p class="eyebrow">A night at camp</p><h2 id="partyTitle">Party portrait</h2></div>
      <button class="btn link" type="button" id="partyMotion">Pause</button>
      <button class="x" type="button" id="partyClose" aria-label="Close party portrait" autofocus>✕</button>
    </div>
    <div id="partyArt" role="img"></div>
    <div class="party-controls" role="group" aria-label="Choose a sky">
      ${skies.map((name,i)=>`<button type="button" data-sky="${i}"><i aria-hidden="true"></i>${name}</button>`).join('')}
    </div>
    <div class="row party-actions">
      <div><b>${names}</b><p class="note" id="partyNotice" role="status">Saved looks only · 1920 × 1200 PNG</p></div>
      <button type="button" class="btn cta" id="partySave">Save portrait PNG</button>
    </div>
  </div>`;
  document.body.append(panel);
  const find=s=>panel.querySelector(s), picture=find('#partyArt'), motion=find('#partyMotion');
  const save=find('#partySave'), note=find('#partyNotice'), buttons=panel.querySelectorAll('[data-sky]');
  const current=()=>panel.open && !S.sample && owner===S.uid && JSON.stringify(crew)===JSON.stringify(Wardrobe.party());
  let scene;
  function show(i){
    scene=partyScene(crew,i);
    picture.innerHTML=scene;
    picture.setAttribute('aria-label',skies[i]+' over a mountain lake. Gathered at the campfire: '+names);
    buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
    panel.querySelector('.pin-print')?.remove();
    note.textContent='Saved looks only · 1920 × 1200 PNG';
  }
  buttons.forEach((button,i)=>button.onclick=()=>{if(button.getAttribute('aria-pressed')!=='true') show(i)});
  motion.onclick=()=>{
    motion.textContent=picture.classList.toggle('paused')?'Resume':'Pause';
  };
  find('#partyClose').onclick=()=>panel.close();
  const close=()=>panel.close();
  dlg.addEventListener('close',close);
  panel.onclose=()=>{
    dlg.removeEventListener('close',close);
    panel.remove();
  };
  save.onclick=async()=>{
    const changed='Your party changed. Reopen this portrait to refresh it.';
    if(!current()){ note.textContent=changed; return; }
    save.disabled=true;
    buttons.forEach(b=>b.disabled=true);
    note.textContent='Drawing your portrait…';
    try{
      const image=new Image();
      image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(scene);
      await image.decode();
      const canvas=document.createElement('canvas');
      canvas.width=image.naturalWidth; canvas.height=image.naturalHeight;
      canvas.getContext('2d').drawImage(image,0,0);
      const data=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if(!current()){ note.textContent=changed; return; }
      await saveStudioImage(data,'builder-quest-party.png');
      note.textContent='Portrait ready · 1920 × 1200 PNG';
    }catch(e){
      note.textContent=['dismissed','cancelled'].includes(e?.code)?'Save canceled.':'Couldn’t save your portrait. Please try again.';
    }finally{
      save.disabled=false;
      buttons.forEach(b=>b.disabled=false);
    }
  };
  show(0);
  panel.showModal();
}
