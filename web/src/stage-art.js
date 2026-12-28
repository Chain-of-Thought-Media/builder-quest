// Five miniature stages for Adventure. Work at 384 × 192. Keep a calm area
// behind each actor at (124,171) and (260,171) and leave the path open.
function stageArt(place){
  const stages={forest,harbor,summit,market,library};
  if(typeof place!=='string'||!Object.hasOwn(stages,place)) place='forest';
  const ink='#1c1736', deep='#322042', shade='#552b48', clay='#963f45', brown='#7b403e';
  const fire='#fb7246', red='#d63753', gold='#ffae3f', honey='#ffdb74', gleam='#fff6a4', cream='#ffefca', white='#ffffe9';
  const green='#165868', jade='#26977f', leaf='#87dc78', ice='#b6fcff', sea='#68d7dc';
  let seed=800813, defs='';
  const rand=n=>{seed=seed*16807%2147483647;return Math.floor(seed*n/2147483647)};
  const rep=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
  const p=(c,d)=>`<path fill="${c}" d="${d}"/>`;
  const box=(x,y,w,h)=>`M${x} ${y}h${w}v${h}h-${w}Z`;
  const r=(c,...a)=>p(c,box(...a));
  const at=(x,y,a,k=1)=>`<g transform="translate(${x} ${y}) scale(${k})">${a}</g>`;
  const flip=(a,w=384)=>`<g transform="translate(${w} 0) scale(-1 1)">${a}</g>`;
  const both=(a,w)=>a+flip(a,w);
  const fade=(o,a)=>`<g opacity="${o}">${a}</g>`;
  const oval=(c,x,y,rx,ry=rx)=>`<ellipse fill="${c}" cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"/>`;
  const motion=(type,a)=>`<g class="stage-${type}">${a}</g>`;
  const glint=a=>motion('glint',a);
  const drift=a=>motion('drift',a);
  const float=a=>motion('float',a);
  function gradient(id,colors,radial=false){
    const name=place+'-'+id, tag=radial?'radialGradient':'linearGradient';
    const stops=colors.map(([c,o=1],i)=>`<stop offset="${i/(colors.length-1)}" stop-color="${c}" stop-opacity="${o}"/>`).join('');
    defs+=`<${tag} id="${name}"${radial?'':' x2="0" y2="1"'}>${stops}</${tag}>`;
    return 'url(#'+name+')';
  }
  const sky=(...colors)=>r(gradient('sky',colors.map(c=>[c])),0,0,384,192);
  const amber=gradient('amber',[[white],[gold,.48],[fire,0]],true);
  const glow=(x,y,k,c=amber)=>oval(c,x,y,k);
  const spark=(x,y,c=white,k=1)=>at(x,y,p(c,'M0 -4H1V-1H2V0H4V1H2V2H1V5H0V2H-1V1H-3V0H-1V-1H0Z'),k);
  const motes=(n,c,y,h)=>glint(p(c,rep(n,()=>box(rand(384),y+rand(h),1,1))));
  const stars=(c,n)=>motes(n,c,0,100)+glint(rep(10,()=>spark(rand(374)+5,6+rand(70),c,.8)));
  const cloud=(x,y,c,k=1)=>at(x,y,p(c,'M-8 0v-2h10v-3h9v-4h9v-6h6v-3h14v5h5v5h9v4h5v2h13V0Z M16 2h10v1H16z M37 2h23v1H37z'),k);
  const light=(x,y,k=1)=>at(x,0,motion('swing',r(ink,0,0,2,y)+r(gold,0,0,1,y)+at(1,y,
    fade(.72,glow(0,8,28))+p(ink,'M-9 2L-2 -5H2L9 2V5H7V18H10V21H-10V18H-7V5H-9Z')+
    r(fire,-6,4,12,13)+r(honey,-5,5,10,11)+r(white,-3,5,6,9)+r(brown,-8,1,16,2)+
    r(gold,-7,18,14,2)+r(gold,-1,21,2,5)+glint(fade(.56,glow(0,9,18))),k)));
  const flower=(x,y,c)=>at(x,y,r(c,-1,-3,3,7)+r(c,-3,-1,7,3)+r(gold,-1,-1,3,3)+r(gleam,0,0,1,1));
  const fluff=(x,y,k,a,b,c)=>at(x,y,
    p(a,'M-15 -3V8H-10V12H5V10H12V6H16V-5H12V-9H5V-13H-6V-9H-11V-5H-15Z')+
    p(b,'M-15 -3H-11V-9H-6V-13H5V-9H11V-5H14V0H8V4H-1V8H-8V3H-15Z')+
    p(c,'M-12 -3V-6H-10V-9H-6V-12H5V-9H9V-6H3V-4H-4V-1H-10Z M4 1H9V4H4Z M-5 3H-2V6H-5Z'),k);
  const peak=(x,y,k,a,b,c)=>at(x,y,p(a,'M-66 53L-34 25L-26 23L-3 0H2L13 13L23 17L41 40L67 57H-66Z')+
    p(b,'M0 0L13 13L23 17L41 40L67 57H10L2 28L14 36L5 17L10 20Z M-27 47L-9 20L-15 41Z')+
    p(c,'M-34 31L-3 0H2L14 14L1 7L-5 16L-6 10L-20 25V19Z M17 16L23 17L35 34Z'),k);

  function forest(){
    // A door in the oldest tree, at the end of a sunlit clearing.
    const fir='#174253', teal='#2a7c74', fern='#54b973', lime='#cdf06a', bark='#453054';
    const mist=gradient('mist',[[gleam],[leaf,.45],[sea,0]],true);
    const rays=gradient('rays',[[white,.8],[gleam,0]]);
    const woods=sky('#153558','#46bc9c','#bded83','#478975')+
      rep(2,j=>fade(j ? .36 : .2,rep(13,i=>at(i*33+rand(11),134,
        p(fir,'M-7 0L-2 -88L-16 -114L-3 -103L-7 -139H3L1 -75L16 -95L1 -62L6 0Z'),1+j*.4))))+
      rep(12,i=>fluff(i*36,82+rand(30),1.6,teal,fern,'#98d778'))+
      r(teal,0,111,384,46)+p(fern,'M0 96L72 105L133 134L260 126L384 100V154H0Z')+
      fade(.42,p(lime,rep(50,()=>box(rand(384),115+rand(28),rand(18)+5,1))))+
      glow(189,91,115,mist);
    const greatOak=at(192,120,
      p(fir,'M-79 7L-56 -5L-35 -8L-23 -31L-28 -70L-74 -93L-83 -110L-46 -95L-35 -102L-40 -121H35L29 -78L56 -92L70 -117L80 -92L61 -77L31 -62L25 -35L33 -13L66 6H41L24 0L36 10H-28L-18 -2L-56 8Z')+
      p(teal,'M-64 -95L-42 -86L-21 -86L-28 -113L-9 -97L6 -116L12 -82L36 -84L19 -60L-7 -50L-16 -67Z M-55 3L-31 -8L-20 -34L-22 -16L-16 -10Z M21 -42L35 -10L52 1L27 -6Z')+
      p('#44335a','M-22 5V-34L-18 -54L-9 -65L0 -69L10 -65L19 -52L22 -31V5Z')+
      p(lime,'M-18 5V-37H-15V-49H-10V-55H-5V-59H5V-55H10V-49H15V-37H18V5Z')+
      p(gleam,'M-13 5V-37H-10V-48H-5V-53H5V-48H10V-37H13V5Z')+
      glow(0,-23,46,mist)+p(white,'M-8 4V-36H-4V-42H4V-36H8V4Z')+
      both(p(fir,'M-26 -24H-19V-15H-24Z M-21 -40H-17V-27H-22Z')+
        p(leaf,'M-23 -31L-19 -29L-20 -37Z M-25 -14L-27 -22L-20 -18Z'),0)+glint(spark(-14,-30)+spark(11,-9)+spark(-8,-41))+
      both(at(-25,-38,p(leaf,'M-5 -11L0 -5L5 -11V-8L0 0L-5 -8Z')+flower(0,-12,honey)),0));
    const tree=p(ink,'M0 0H61L50 38L66 48L101 39L120 10L110 45L87 57L55 65L48 98L61 130L93 143L64 142L79 159H0Z')+
      p(bark,'M0 1H52L40 38L48 58L75 53L61 60L42 66L36 103L54 131L43 130L28 111L31 61L13 84L17 45L0 56Z')+
      p('#885064','M15 30L21 46L17 69L26 52L17 97L9 83Z M45 51L51 57L67 54L43 61L32 90L38 60Z M41 100L54 127L46 121Z')+
      p(teal,'M35 30L45 48L62 51L83 44L72 54L42 58L32 80L26 65Z');
    const vines=rep(11,i=>at(22+i*34,0,r(fir,0,0,2,30+rand(28))+
      rep(3,j=>at(0,j*7+21,p(jade,'M0 2L-5 -2V3L0 6L5 2V-3Z')+r(leaf,2,0,2,2)))));
    const canopy=rep(12,i=>fluff(i*35,13+rand(20),1.55,fir,teal,fern))+
      rep(9,i=>fluff(i*46,rand(11)-4,2.1,ink,fir,teal));
    const fronds=rep(5,i=>at(57+i*21,17+i%2*4,r(fir,0,0,1,39-i*2)+
      rep(4,j=>at(0,18+j*5,p(jade,'M-4 -4L0 -1L4 -2L1 3L-3 1Z')+r(leaf,-3,-2,2,2)))));
    const rim=p(jade,'M38 82L48 62L78 56L53 65L44 91L45 75Z M60 119L56 115L59 124L72 136L60 130Z')+
      fluff(21,94,1.1,fir,jade,leaf)+fluff(58,128,1.35,fir,teal,fern)+fluff(14,66,.91,fir,teal,fern);
    const buds=rep(7,i=>at(27+27*i,i%2?18:11,
      p(green,'M-1 -16H1V6H-1ZM0 0L-7 -8H-2L1 -2L6 -5L2 1Z')+
      r(jade,0,-6,2,7)+(i%3===0?flower(0,6,'#ff919c'):r(leaf,-2,4,5,3))));
    const arch=both(tree+rim+fronds)+vines+fade(.51,p(rays,'M133 0H167L79 139H29Z M172 0H181L115 134H91Z M293 0H311L249 126H184Z'))+canopy+both(buds);
    const trail=p('#bc8654','M175 119H209L249 143H321L384 164V192H0V157L82 144H129Z')+
      p('#ecc379','M184 120H200L238 146H313L342 170L303 184H63L41 167L93 148H149Z')+
      p('#d39d5d',rep(52,()=>box(66+rand(242),150+rand(33),rand(13)+3,rand(2)+1)))+
      r(teal,0,183,384,9)+p(fern,'M0 177H60L123 185L226 182L326 185L384 176V192H0Z');
    const steps=rep(3,i=>at(192,121+i*5,r('#7b6553',-20-i*5,0,40+i*10,4)+
      r(cream,-20-i*5,0,40+i*10,2)+r(fern,-18-i*5,0,6,3)+r(lime,12+i*5,1,8,2)))+
      both(at(160,132,p(fern,'M-28 4L-11 0L-24 -14L-9 -9L-3 -20L0 -8L9 -14L7 -2L16 2Z')+
        flower(-4,-6,white)+flower(4,-3,honey)))+
      fade(.42,p(gleam,'M171 137H213L232 153H154Z'));
    const wings=(x,y)=>at(x,y,float(p(ice,'M0 0L-9 -5V0H-6V3H-2V6H2V3H6V0H8V-6Z')+
      p('#41a7e6','M-1 3L-6 -1L-5 6H-2Z M1 3L6 -1L5 6H2Z')+r(ink,-1,0,2,4)));
    const cap=(x,y,k)=>at(x,y,r(ink,-4,-13,9,14)+r(cream,-2,-12,5,12)+
      p(ink,'M-14 -9V-15H-10V-21H-6V-24H6V-21H10V-15H14V-9Z')+
      p(red,'M-12 -11V-15H-8V-20H-5V-22H5V-20H8V-15H12V-11Z')+
      r(fire,-6,-19,11,4)+r(white,-7,-17,4,4)+r(white,4,-14,4,3)+r(white,-1,-21,3,3),k);
    const close=fluff(21,137,2.7,fir,jade,leaf)+fluff(67,152,1.61,green,fern,lime)+
      p(ink,'M0 149H21V160H45V164H59V175H88V181H136V192H0Z')+
      fluff(17,169,1.9,ink,fir,teal)+fluff(86,188,1.4,ink,green,teal)+cap(40,175,1.4)+cap(61,184,.8)+
      flower(9,152,gleam)+flower(22,162,white)+flower(83,164,gleam)+flower(117,187,sea);
    const flies=glint(rep(28,()=>{
      const x=rand(384), y=36+rand(110);
      return glow(x,y,6,mist)+r(gleam,x,y,1,2);
    }));
    const fringe=p(jade,'M25 189L5 165L27 180L32 155L37 183L49 173L43 188L57 181L51 192H32Z')+
      p(leaf,'M8 168L24 182L20 181Z M27 181L31 159V178Z M47 187L52 183L51 186Z')+
      p(green,'M69 191L54 178L69 181L67 171L78 181L89 169L84 189Z')+flower(74,180,'#ff8099');
    return woods+greatOak+arch+trail+steps+both(close+fringe)+wings(107,88)+wings(288,81)+light(79,57,1.12)+light(312,62)+light(267,32,.72)+flies;
  }

  function harbor(){
    // Floating gardens drain into the sea beyond the sunset docks.
    const dusk='#723c70', plum='#472e61', rose='#ee6590', peach='#ffb766';
    const horizon=sky('#603683','#de5888','#ff9761','#ffe981')+
      r(gradient('haze',[[rose,0],[fire,.58],[honey,1]]),0,0,384,109)+
      fade(.35,p(rose,rep(26,()=>box(rand(375),rand(74),rand(41)+4,2))))+
      drift(fade(.73,cloud(1,44,'#ef7895',1.4)+cloud(133,33,'#ff9e89')+cloud(285,25,rose,1.5)))+
      glow(182,79,91)+oval(gleam,182,78,28)+oval(white,182,78,24)+
      fade(.8,cloud(109,81,peach)+cloud(195,70,cream,.83)+cloud(245,87,peach,1.2));
    const rain=gradient('falls',[[ice],[sea,.74],[ice,0]]);
    const garden=(x,y,k)=>at(x,y,
      p(rain,'M-12 0H-3L-5 91H-11Z')+fade(.52,r(rain,-11,4,3,82))+
      glint(p(ice,'M-10 34h1v9h-1z M-5 22h1v11h-1z M-10 57h2v4h-2z M-2 44h1v3h-1z'))+
      float(p(plum,'M-35 -4H35L22 9L13 10L6 27L2 20L-4 15L-9 8L-15 14L-23 5L-29 6Z')+
        p(dusk,'M-33 -3H30L22 6L14 4L7 19L-2 12L-12 4L-17 9Z')+
        p(green,'M-36 -7L-13 -13H14L36 -5L31 1H-28Z')+
        fluff(-20,-16,.8,green,jade,leaf)+fluff(20,-12,.7,green,jade,leaf)+
        p(ice,'M-14 -6H-2V6H-5V14H-12V4H-14Z')+
        r(ink,-5,-19,20,15)+r(cream,-3,-18,16,13)+p(clay,'M-10 -18L5 -30L20 -18Z')+
        p(red,'M-9 -20L5 -31L18 -20Z')+r(gold,-1,-15,4,6)+r(brown,6,-14,5,9)+
        r(ink,12,-32,2,13)+r(gleam,14,-32,9,4)+
        r(leaf,-3,-5,24,2)+r(fire,4,-5,3,3)+r(honey,9,-3,3,2)+r(green,12,-3,2,7)),k);
    const hills=p('#b05b76','M0 79L24 89L36 86L61 94L71 92L123 104L181 101L216 108L280 84L299 88L384 54V112H0Z')+
      p(plum,'M0 66L42 91L74 96L95 106H113V109H0Z');
    const ocean=r(gradient('water',[['#ff9967'],['#c56584'],['#514685']]),0,108,384,53)+
      p('#ad5376',rep(95,()=>box(rand(384),110+rand(38),rand(20)+4,1)))+
      fade(.66,p(peach,rep(44,()=>box(rand(384),111+rand(35),rand(20)+6,1))))+
      p(honey,rep(37,i=>box(176-rand(11+i),108+i,rand(3+i)+14,1)))+
      glint(p(gleam,rep(16,()=>box(150+rand(50),110+rand(34),rand(11)+4,1)))+spark(170,120)+spark(188,135));
    const cape=p(plum,'M246 118L268 112L279 103L291 101L298 93L334 91L384 73V128L340 122Z')+
      p(dusk,'M271 112L293 101L307 98L320 103L369 92L323 110Z')+
      p(rose,'M273 112L295 99L320 93L358 90L315 98Z')+
      p(dusk,'M323 120L327 109H341L356 100L370 107L350 119Z')+r(fire,266,118,18,1);
    const beacon=at(305,97,
      p(ink,'M-17 0L-9 -56H9L17 0Z')+p('#de8590','M-14 -1L-7 -55H7L14 -1Z')+
      p(cream,'M-14 -1L-7 -55H1L2 -1Z')+p(red,'M-11 -33H11L12 -22H-12Z M-14 -8H14V-1H-14Z')+
      r(clay,6,-33,4,11)+r(fire,-10,-32,5,10)+r(fire,-13,-7,8,4)+
      r(ink,-2,-45,5,8)+r(gleam,-1,-44,2,4)+r(ink,-3,-20,7,8)+r(fire,-1,-19,3,6)+r(ink,-16,-56,32,5)+r(fire,-15,-56,30,2)+
      r(ink,-10,-70,20,16)+r(gold,-8,-69,16,12)+r(white,-4,-68,8,10)+
      p(ink,'M-14 -68L-2 -79H2L14 -68Z')+p(red,'M-10 -69L-1 -77L6 -69Z')+
      r(ink,0,-86,2,9)+r(gold,-1,-87,4,4)+
      glint(fade(.8,glow(0,-63,40))+fade(.2,p(gleam,'M-7 -66L-106 -35L-110 -9L-7 -59Z'))));
    const cabins=at(350,101,r(ink,-15,-17,30,17)+r(dusk,-12,-13,24,13)+
      p(plum,'M-18 -16L-6 -28H8L19 -16Z')+p(clay,'M-15 -16L-6 -25H5L12 -16Z')+
      rep(3,i=>r(honey,i*8-11,-11,4,5))+r(ink,6,-34,4,13));
    const sails=float(at(51,126,p(ink,'M-26 -4H27L21 4H-15Z')+r(fire,-19,-3,40,2)+r(brown,-1,-44,3,42)+
      p(cream,'M-3 -42L-24 -7H-3Z M4 -35V-8H18Z')+p(peach,'M-3 -42L-12 -7H-3Z M4 -35V-8H10Z')+
      p(red,'M1 -46H17L13 -43L17 -40H1Z')+r(brown,-21,-3,33,3)+rep(4,i=>r(gold,-17+i*7,0,3,2))));
    const gulls=drift(p(ink,'M119 60L125 62L130 58L125 65ZM137 55L142 56L148 53L142 59ZM103 65L109 67L113 65L109 69Z'));
    const boards=r(ink,0,147,384,45)+rep(4,i=>at(0,[148,157,167,179][i],
      r(i%2?'#a94f4f':'#bd6049',0,0,384,[8,9,11,13][i])+r(peach,0,0,384,1)+
      p(brown,rep(21,()=>box(rand(380),2+rand(5),rand(15)+2,1)))+
      rep(5,j=>r(ink,j*86+i%2*43,0,2,9)+r(clay,j*86+i%2*43+5,3,3,1))));
    const post=(x,y,k)=>at(x,y,r(ink,-9,-35,18,36)+r(brown,-6,-33,12,33)+r(fire,-4,-30,2,27)+
      r(peach,-7,-35,14,3)+rep(3,i=>r(ink,-11,-26+i*4,22,5)+r(honey,-10,-25+i*4,20,2)),k);
    const rope=both(p(ink,'M0 101L28 129L71 122L103 143L172 135V138L101 147L71 126L24 135L0 111Z')+
      post(75,154,1)+post(171,154,.72));
    const crate=at(36,178,r(ink,-30,-28,59,33)+r(brown,-27,-26,54,28)+
      p('#de8055','M-25 -26H25V1H-25Z')+r(shade,-22,-22,44,20)+
      p(brown,'M-22 -22H-13L22 -7V-2H13L-22 -17Z M22 -22H13L-22 -7V-2H-13L22 -17Z')+
      r(peach,-26,-26,52,2)+r(gold,-3,-17,6,7));
    const gear=at(362,101,r(fire,-12,0,18,2)+r(brown,5,4,4,18)+r(fire,-7,5,2,14)+
      r(gold,10,1,4,3)+r(shade,-20,8,5,14))+
      p(ink,'M0 182L24 177L52 186H76V192H0Z M309 192L325 178L380 170H384V192Z')+
      fade(.8,p(fire,rep(12,()=>box(rand(309)+22,180+rand(10),rand(18)+4,1))));
    return horizon+garden(79,44,1.1)+garden(238,32,.67)+hills+ocean+cape+beacon+cabins+sails+gulls+
      boards+rope+crate+post(361,190,2.6)+post(333,176,1.54)+gear+r(ink,0,0,7,167)+
      p(ink,'M0 8L38 0H44L0 15Z M0 21L23 8L5 31Z')+light(31,6,1.45);
  }

  function summit(){
    // An ivory observatory looking out over the clouds.
    const dusk='#4b428f', space='#241f53', mist='#897fd7', snow='#d4deff', blue='#4e78be', aqua='#6efad1';
    const aurora=gradient('lights',[[sea,0],['#19dfd4',.28],[aqua,.93]]);
    const ribbon=y=>p(aurora,rep(192,i=>{
      const h=Math.round(y+10*Math.cos(i*.077)+6*Math.sin(i*.048));
      return box(2*i,h-37,2,37+rand(4));
    }));
    const heavens=sky('#100c3c','#313589','#9359bd','#ff8db9')+ribbon(45)+fade(.36,ribbon(28))+
      stars(ice,112)+stars(white,25);
    const planet=at(75,52,
      fade(.22,oval(ice,0,0,32))+fade(.22,oval(ice,0,0,27))+
      p('#e584d0','M-41 17L-35 10L35 -19L41 -18L43 -12L33 -9L36 -14L-34 13Z')+
      oval('#bd80da',0,0,23)+oval('#ed87c6',-2,-2,21)+
      p('#f9b0d7','M-22 -7L14 -18L18 -13L-21 1Z M-18 11L22 -1L20 6L-12 18Z')+
      p(cream,'M-18 -14L2 -23H-7L-16 -18Z M-20 -3L15 -15L16 -12L-21 0Z')+
      p(honey,'M-41 17L-36 19L-13 12L32 -7L42 -14L41 -9L28 -1L-11 15L-38 23H-42Z')+
      p(white,'M-33 18L-14 11L23 -4L-8 11Z')+spark(-29,-22)+spark(29,0,gleam));
    const mountains=peak(11,78,1.3,dusk,space,mist)+peak(141,58,1.37,blue,dusk,snow)+
      peak(209,81,1.1,blue,dusk,snow)+peak(367,59,1.46,dusk,space,mist);
    const dome=at(284,104,
      p(space,'M-60 39V-10L-36 -24H36L62 -13V40Z')+
      p(mist,'M-54 -5H54V32H-54Z')+r(blue,-40,-16,80,36)+
      r(ink,-35,-38,70,46)+r(snow,-32,-34,64,40)+r(mist,9,-34,23,40)+
      rep(5,i=>at(-28+i*12,-25,r(space,0,0,7,19)+r(gold,1,2,5,15)+r(white,1,3,2,9)+r(clay,0,8,7,2)))+
      r(space,-44,0,88,7)+r(honey,-44,1,88,2)+
      p(ink,'M-40 -33V-48H-37V-57H-32V-64H-24V-70H-14V-74H14V-70H24V-64H32V-57H37V-48H40V-33Z')+
      p(dusk,'M-37 -34V-47H-34V-56H-29V-63H-21V-68H-12V-71H12V-68H21V-63H29V-56H34V-47H37V-34Z')+
      p(blue,'M-37 -36V-47H-34V-56H-29V-63H-21V-68H-12V-71H4L17 -36Z')+
      p(sea,'M-35 -48H-31V-55H-26V-61H-19V-65H-9L-23 -54L-28 -42H-35Z')+
      p(gold,'M-11 -72L-19 -60L-24 -38H-21L-15 -59L-5 -72Z M10 -72L20 -58L25 -38H22L17 -58L6 -72Z')+
      r(ink,-42,-39,84,8)+r(gold,-42,-38,84,4)+r(gleam,-42,-38,84,1)+
      p(ink,'M-6 -51L-53 -90L-66 -74L-20 -40Z')+
      p('#8961a3','M-10 -51L-53 -86L-62 -75L-20 -44Z')+
      p(honey,'M-48 -81L-44 -78L-52 -67L-56 -70Z M-24 -60L-20 -58L-28 -49L-32 -52Z')+
      r(honey,0,-80,2,9)+spark(1,-84,gleam,1.4)+
      p(ice,'M-48 -83L-28 -67L-31 -66L-52 -80Z')+
      r(gold,-25,-58,5,5)+r(honey,-25,-58,3,3)+r(gold,2,-66,2,6)+
      oval(ink,-59,-82,10,11)+oval(gold,-59,-82,8,9)+oval('#386899',-60,-82,6,7)+
      r(ice,-63,-86,5,4)+glint(spark(-63,-86)+fade(.45,glow(-61,-83,15))));
    const chapel=at(241,112,r(ink,-13,-28,25,36)+r(snow,-10,-24,20,26)+
      r(mist,2,-24,8,26)+p(space,'M-16 -22L0 -46L16 -22Z')+
      p(blue,'M-12 -24L0 -41L6 -24Z')+r(honey,-13,-24,26,2)+r(gleam,-4,-18,5,9)+
      r(gold,0,-51,1,9)+spark(0,-52,white,.8));
    const vapor=r(mist,0,119,384,39)+
      rep(8,i=>cloud(i*55-17,119+rand(10),mist,1.38))+
      drift(rep(8,i=>cloud(i*58-26,131+rand(9),snow,1.6)))+
      r('#abb3ec',0,130,384,22)+p(snow,rep(35,()=>box(rand(380),131+rand(16),rand(20)+5,1)))+
      drift(rep(7,i=>cloud(i*62-13,142+rand(9),'#9699e6',1.38)))+
      fade(.55,p(white,rep(38,()=>box(rand(380),136+rand(14),rand(12)+3,1))));
    const terrace=r(ink,0,150,384,42)+r('#67548f',0,153,384,39)+r('#b999d3',0,153,384,2)+
      rep(2,i=>r(space,0,161+15*i,384,2)+r(mist,0,163+15*i,384,1))+
      p(space,rep(8,i=>`M${24+i*48} 153h2l${(i*2-7)*4} 39h-2Z`))+
      oval(space,192,171,62,13)+oval(gold,192,171,58,11)+oval(dusk,192,171,54,10)+
      p(gleam,'M141 171L181 169L192 162L202 169L243 171L202 173L192 180L181 173Z')+
      p(blue,'M184 171L192 165L200 171L192 177Z');
    const pillar=at(47,177,r(ink,-18,-53,36,55)+r(dusk,-15,-51,30,48)+r(blue,-12,-48,20,43)+
      r(mist,-10,-48,5,43)+r(gold,-17,-50,34,2)+r(space,-21,-5,42,6)+
      p(ink,'M-22 -52V-60H22V-52Z')+r(honey,-20,-59,40,3)+
      oval(ink,0,-74,18)+oval(gold,0,-74,16)+oval(space,0,-74,13)+
      r(honey,-14,-5,28,1)+r(space,2,-45,5,31)+r(snow,-12,-47,2,26)+
      p(honey,'M-1 -49V-6H1V-49Z M-7 -31L0 -39L7 -31L0 -22Z')+
      p(dusk,'M-4 -31L0 -36L4 -31L0 -26Z')+
      p(gold,'M-10 -65L0 -83L10 -65L0 -69Z')+glint(glow(0,-74,18))+spark(0,-74,white,2)+r(gold,-2,-97,4,9)+glint(spark(0,-100,gleam)));
    const lilies=both(at(0,192,p(space,'M0 -34L13 -13L28 -22L25 -11L52 -3L87 -8L96 0H0Z')+
      p(blue,'M2 -26L12 -19V-6L17 -14L20 -7V-4H9Z')+
      flower(13,-17,ice)+flower(34,-9,'#ffa3c8')+flower(54,-4,white)));
    return heavens+planet+mountains+dome+chapel+vapor+terrace+
      both(r(ink,0,137,89,7)+r(honey,0,138,89,2)+rep(4,i=>r(space,i*21+10,142,7,9))+pillar)+
      lilies+motes(33,white,134,50);
  }

  function market(){
    // Festival night. Perspective brings the street from the clock gate down
    // to the flower stand on the left and the fruit seller on the right.
    const plum='#593365', tile='#b13d55', cape='#335579', apricot='#ffac70', dust='#ad5869';
    const evening=sky('#403785','#dd6695','#ffb66a','#ffe586')+stars(cream,38)+
      fade(.65,drift(cloud(84,53,'#f991a5')+cloud(203,50,'#e18fa7',1.15)+cloud(116,72,apricot,1.35)));
    const windowAt=(x,y)=>at(x,y,r(ink,-7,-16,14,17)+r(gold,-5,-14,10,13)+r(gleam,-5,-14,7,10)+
      r(brown,-1,-14,2,14)+r(brown,-6,-10,12,2)+r(clay,-8,0,16,3)+r(fire,-8,0,16,1)+
      fade(.4,glow(0,-8,16)));
    const house=(x,y,k,c)=>at(x,y,r(ink,-25,-55,50,56)+r('#d5775e',-22,-54,44,54)+r(apricot,-20,-51,37,32)+
      r(plum,10,-78,9,18)+r(ink,9,-81,12,5)+p(ink,'M-30 -48L-4 -83H4L30 -48V-44H-30Z')+
      p(c,'M-26 -47L-2 -80H2L26 -47Z')+
      p(fire,'M-25 -48L0 -80L-15 -54L-17 -55Z M-13 -59h4v2h-5z')+
      p(brown,'M15 -60h3v3h-5zM20 -51h3v2h-7z')+p(shade,'M-19 -46L0 -72L19 -46Z')+
      p(apricot,'M-14 -46L0 -65L14 -46Z')+r(brown,-3,-58,6,12)+r(gleam,-2,-56,4,9)+
      r(ink,-26,-46,52,4)+r(shade,-2,-44,4,44)+r(ink,-25,-20,50,4)+r(fire,-25,-20,50,1)+
      p(brown,'M-22 -42H-18L-8 -30Z M22 -42H18L8 -30Z')+
      windowAt(-11,-23)+windowAt(11,-23)+r(ink,-9,-14,18,14)+r(brown,-7,-12,14,12)+
      r(honey,-5,-11,10,4)+r(gold,3,-4,2,2)+
      r(green,-22,-23,18,4)+flower(-17,-25,red)+flower(-9,-24,gleam),k);
    const gate=at(192,115,
      r(ink,-19,-46,38,47)+r('#ee9567',-17,-44,34,45)+r(clay,11,-43,6,44)+
      p(ink,'M-21 -44L-11 -56L0 -78L11 -56L21 -44Z')+
      p(cape,'M-16 -47L-9 -55L0 -72L9 -55L16 -47Z')+r(gold,-18,-47,36,2)+
      r(ink,0,-81,2,8)+p(red,'M2 -81H17L14 -78L17 -75H2Z')+
      oval(brown,0,-31,13)+oval(gold,0,-31,11)+oval(cream,0,-31,9)+
      r(ink,-1,-38,2,8)+r(ink,-1,-32,7,2)+r(red,-2,-33,4,4)+
      p(ink,'M-10 1V-11H-7V-15H7V-11H10V1Z')+
      p(gleam,'M-8 1V-10H-5V-13H5V-10H8V1Z')+fade(.7,glow(0,-7,24)));
    const street=both(house(153,113,.65,cape)+house(125,121,.86,tile)+house(91,127,1.12,cape)+
      house(46,129,1.41,tile)+house(0,143,1.98,cape))+gate;
    const trim=at(302,89,p(ink,'M-8 -45H8V-9L0 -3L-8 -9Z')+
      p(jade,'M-6 -44H6V-10L0 -6L-6 -10Z')+r(gold,-7,-43,14,2)+spark(0,-24,cream,1.26))+
      at(61,107,r(ink,0,-59,3,14)+r(brown,0,-55,16,2)+r(ink,10,-53,2,9)+
      r(ink,5,-47,16,13)+r(brown,6,-46,14,11)+flower(12,-40,gleam));
    const brickwork=p(dust,'M174 111H210L302 132H384V192H0V132H82Z')+
      p('#e68260','M181 111H203L307 149L384 184V192H0V183L84 147Z')+
      p(apricot,'M183 112H201L301 192H87Z')+
      p(dust,rep(4,i=>box(158-i*14,136+11*i,65+i*28,1)))+
      fade(.65,p(clay,rep(100,()=>{
        const y=rand(74),x=181+rand(20+y*5)-Math.round(y*2.5);
        return box(x,116+y,rand(8)+4,2);
      })))+fade(.65,p(honey,rep(42,()=>box(88+rand(190),144+rand(44),rand(12)+2,1))))+
      rep(3,i=>r(clay,173-i*6,112+i*4,38+i*12,3)+r(cream,173-i*6,112+i*4,38+i*12,1));
    const string=(k,y)=>{
      const bend=x=>Math.round(y+k*Math.sin(x/384*Math.PI));
      const rope=p(ink,rep(48,i=>`M${i*8} ${bend(i*8)}L${i*8+8} ${bend(i*8+8)}v2L${i*8} ${bend(i*8)+2}Z`));
      return rope+rep(21,i=>at(i*18+10,bend(i*18+10),motion('swing',i%2?
        p([sea,red,gold,jade,cream][i%5],'M-7 1H7L0 12Z')+r(cream,-5,2,10,1):
        r(ink,-1,1,2,6)+fade(.86,glow(0,11,16))+r(red,-5,6,10,10)+r(gold,-4,5,8,12)+
        r(gleam,-2,7,4,8)+r(brown,-3,16,6,2)+r(gold,0,17,1,3))));
    };
    const awning=(c,d)=>p(ink,'M-8 63H74L93 97V106H0Z')+
      rep(7,i=>at(13*i,0,p(i%2?cream:c,`M${-i*3} 66h10L13 96H0Z`)+
        p(i%2?gold:d,'M0 95H13V102H10V104H3V102H0Z')+r(i%2?cream:c,0,94,13,4)));
    const stall=(c,d)=>r(ink,0,91,85,70)+r(shade,0,94,82,54)+r(brown,72,96,10,54)+r(apricot,73,95,2,54)+
      r(ink,0,131,91,44)+r(brown,0,134,88,38)+rep(7,i=>r(clay,i*13,139,9,27)+r(fire,i*13,139,2,22))+
      r(apricot,0,133,89,3)+r(ink,0,142,90,2)+r(brown,1,165,87,4)+
      rep(6,i=>r(gold,7+13*i,139,2,2)+r(clay,8+13*i,145,2,8))+awning(c,d);
    const bouquet=(x,y,c)=>at(x,y,p(ink,'M-10 -10H10L7 0H-7Z')+r(cape,-7,-9,14,8)+r(sea,-7,-9,14,2)+
      p(jade,'M-5 -10L-11 -20L-4 -18L1 -26L5 -17L11 -21L6 -10Z')+
      flower(-6,-13,c)+flower(1,-19,cream)+flower(5,-13,c));
    const flowers=stall(red,clay)+bouquet(12,131,red)+bouquet(35,131,sea)+bouquet(57,131,fire)+
      at(59,182,bouquet(0,0,'#ff7091'),1.35)+bouquet(33,185,gleam);
    const fruit=flip(stall(jade,green)+rep(3,i=>at(5+i*23,130,
      rep(5,j=>at((j%3)*7,-Math.floor(j/3)*7,r(ink,0,-7,8,8)+r([red,leaf,gold][i],1,-7,6,7)+
        r(white,1,-6,2,2)+r(jade,4,-9,3,2)))+r(gold,-1,0,22,2))))+
      at(317,183,r(ink,-18,-18,38,21)+r(brown,-16,-16,34,16)+r(gold,-16,-13,34,2)+
        rep(4,i=>oval(fire,i*8-12,-20,5)+r(gleam,i*8-14,-23,3,2)));
    const wheel=at(362,167,oval(ink,0,0,19)+oval(brown,0,0,17)+oval(apricot,0,0,14)+oval(shade,0,0,12)+
      p(brown,'M-13 -1H13V1H-13Z M-1 -13H1V13H-1Z M-10 -8L8 10L10 8L-8 -10Z M10 -8L-8 10L-10 8L8 -10Z')+
      oval(ink,0,0,5)+r(gold,-2,-2,4,4));
    return evening+street+trim+brickwork+string(13,0)+flowers+fruit+wheel+
      at(76,95,light(0,0,1.17))+at(307,95,light(0,0,1.17))+
      fade(.6,p(honey,rep(25,()=>box(rand(384),173+rand(19),4,2))))+
      motes(32,gleam,94,68);
  }

  function library(){
    // A lunar reading room. The centerpiece is an open, levitating book.
    const violet='#633779', lilac='#ab68bb', violetBlue='#464798', blue='#5565b0', rose='#ee6896';
    const spell=gradient('spell',[[ice],[sea,.46],[violetBlue,0]],true);
    const skyLight=gradient('beam',[[ice,.41],[sea,0]]);
    const room=sky('#28163e','#693569','#c97364','#f89a63');
    const tracery=both(p(ink,'M192 2L165 14L151 31L142 50V132H132V45L145 20L166 7L184 0Z')+
      p(gold,'M192 2L166 12L148 32L140 53V132H136V51L144 30L165 10L189 0Z')+
      r(ink,162,21,4,104)+r(gold,162,21,1,104)+p(ink,'M140 54L166 73V78L140 59Z M164 35L192 54V59L164 40Z'));
    const glass=p(ink,'M129 135V46L142 19L168 4L192 -8L222 6L245 23L255 51V135Z')+
      p(violetBlue,'M138 128V51L151 27L176 9L192 3L216 13L237 31L246 57V128Z')+
      p(blue,'M138 81L161 59L190 73L221 54L246 84V128H138Z')+
      p(lilac,'M140 75L168 101L193 88L222 101L244 77V128H140Z')+
      tracery+r(ink,140,57,104,4)+r(ink,142,101,100,4)+r(gold,140,58,104,1)+
      oval(ink,192,38,23)+oval(honey,192,38,21)+oval('#241f53',192,38,19)+
      oval(gleam,191,38,13)+oval('#241f53',196,34,11)+spark(198,34,cream)+
      glint(spark(152,47)+spark(176,78)+spark(209,64)+spark(228,85))+
      fade(.6,glow(192,52,87,spell));
    const ledge=(x,y,w)=>r(ink,x,y,w,8)+r(brown,x+1,y+1,w-2,4)+r(fire,x+1,y+1,w-2,1);
    // Batch the spines and gilt details by color, so the exported game
    // doesn't need four separate nodes per book.
    const shelf=(x,y,k,n=3)=>at(x,y,r(ink,-1,-32*n,60,32*n+2)+r(deep,1,1-31*n,56,31*n)+
      rep(n,j=>{
        let bands='', type='';
        const covers=rep(9,i=>{
          const h=13+rand(10), x=2+i*6, y=-h-30*j;
          bands+=box(x,y+2,5,1)+box(x,-4-30*j,5,1);
          type+=box(x+1,y+4,1,4);
          return r([red,brown,green,violet,fire,jade,'#bd4858',violetBlue][rand(8)],x,y,5,h);
        });
        return covers+p(gold,bands)+fade(.7,p(cream,type))+ledge(0,-30*j,58);
      }),k);
    const stacks=shelf(-8,128,1.41)+shelf(78,118,.94)+shelf(78,31,.94,1);
    const column=(x,k)=>at(x,143,
      r(ink,-10,-152,21,152)+r('#7a4262',-8,-150,17,147)+r('#bd4858',-4,-149,13,145)+
      r(rose,-1,-150,4,145)+r(gold,5,-150,2,145)+
      rep(3,i=>at(0,-125+i*52,ledge(-13,0,26)+r(honey,-10,1,20,2)))+
      rep(2,i=>at(0,-102+i*52,p(gold,'M-5 0L0 -8L5 0L0 8Z')+p(violet,'M-3 0L0 -5L3 0L0 5Z')))+
      r(ink,-15,-13,30,16)+r(brown,-12,-10,24,9)+r(gold,-12,-10,24,2),k);
    const balcony=ledge(0,70,125)+r(ink,0,54,127,4)+r(gold,0,54,127,1)+
      rep(12,i=>r(brown,i*10+6,57,4,13)+r(ink,i*10+6,59,1,10));
    const stairs=rep(3,i=>at(0,124+i*8,r(ink,116-i*10,0,152+i*20,10)+
      r(violet,117-i*10,0,150+i*20,7)+r(rose,118-i*10,0,148+i*20,2)))+
      p(lilac,'M143 110H241L301 149H83Z')+
      rep(3,i=>r(violet,129-i*13,124+i*8,126+i*26,4)+r(honey,130-i*13,127+i*8,124+i*26,1));
    const floor=r('#883d5c',0,148,384,44)+r(fire,0,148,384,2)+
      p(shade,rep(10,i=>`M${12+i*40} 149h2l${(i-5)*12} 43h-2Z`))+
      r(shade,0,166,384,2)+p(ink,'M103 147H281L364 192H20Z')+
      p(gold,'M105 147H279L354 192H30Z')+p('#377189','M110 147H274L342 192H42Z')+
      p('#414981','M114 147H270L328 192H56Z')+r(gold,69,186,246,2)+
      rep(14,i=>spark(74+i*18,186,gleam,.72));
    const rays=p(skyLight,'M152 75L211 84L242 150H66Z M222 40H238L282 145H215Z');
    const book=(x,y,c,k)=>at(x,y,p(ink,'M-19 -9L-4 -7L0 -5L4 -7L19 -9V6L3 8L0 10L-3 8L-19 6Z')+
      p(c,'M-18 -7L0 -4L18 -7V4L0 8L-18 4Z')+
      both(p(cream,'M-16 -11L-4 -9L-1 -7V6L-5 3L-16 2Z')+p(white,'M-16 -11L-4 -9L-1 -7V-3L-16 -5Z')+
        p(clay,'M-13 -7L-4 -5V-4L-13 -6Z M-13 -4L-4 -2V-1L-13 -3Z M-13 -1L-4 1V2L-13 0Z'),0)+
      r(red,6,2,2,10),k);
    const magic=oval(ink,192,145,30,3)+r(brown,177,112,30,31)+r(gold,179,114,5,29)+r(gold,200,114,5,29)+
      ledge(171,110,42)+ledge(172,138,40)+spark(192,127,gleam,1.4)+
      glow(192,95,50,spell)+glint(spark(180,73)+spark(212,81,gleam)+spark(168,92)+spark(223,102,ice))+
      float(book(192,93,red,1.35));
    const flying=(x,y,c,k,a)=>at(x,y,float(`<g transform="rotate(${a})">${fade(.6,glow(0,0,31,spell))+book(0,0,c,k)}</g>`));
    const ladder=`<g transform="translate(21 164) skewX(-13)">${r(ink,-3,-100,6,101)+r(ink,20,-100,6,101)+
      r(fire,-1,-100,2,98)+r(fire,21,-100,2,98)+rep(10,i=>r(brown,0,-96+i*10,21,4)+r(honey,0,-96+i*10,21,1))}</g>`;
    const pile=(x,y,k)=>at(x,y,rep(5,i=>at(i%2*5,-8*i,r(ink,-23,-9,46,10)+r([red,jade,violet,brown,blue][i],-21,-8,42,7)+
      r(cream,-17,-7,36,4)+r(gold,-22,-7,2,6)+r(gold,-11,-7,20,1)+
      (i%2?r(red,11,-6,3,7):r(honey,4,-6,5,4)))),k);
    const candles=(x,y,k)=>at(x,y,r(ink,-18,-3,36,5)+r(gold,-15,-3,30,2)+
      rep(3,i=>at(-9+i*9,i%2?-10:0,
        r(brown,-3,-16,7,14)+r(cream,-2,-15,5,13)+r(gold,-2,-8,2,6)+
        glint(p(white,'M-2 -15V-20L1 -24L3 -16Z')+glow(0,-18,16)))),k);
    const pen=at(64,150,r(ink,-6,-9,12,10)+r(blue,-4,-7,8,6)+r(sea,-4,-7,2,4)+r(gold,-5,-9,10,2)+
      p(ink,'M-2 -7V-21H2V-26H6V-30H18V-23H14V-19H9V-15Z')+
      p(ice,'M0 -10V-20H4V-25H8V-28H16V-24H12V-20H7V-16Z')+p(blue,'M0 -8L3 -11L11 -25Z'));
    const trim=both(r(gold,154,57,2,42)+p(honey,'M150 79L155 71L160 79L155 87Z')+r(sea,153,77,4,4)+
      rep(4,i=>spark(81+i*11,61,gleam,.7)));
    return room+glass+both(stacks+balcony)+trim+stairs+both(column(70,1.1)+column(132,1))+floor+rays+magic+
      flying(104,41,red,.86,-15)+flying(271,67,jade,.9,18)+flying(312,26,red,.7,-12)+
      ladder+pile(60,184,.82)+pile(350,178,1.25)+pen+candles(350,126,.91)+light(49,11,1.5)+light(347,9,1.5)+motes(52,gleam,56,100);
  }

  const vignette=gradient('edge',[[ink,0],[ink,0],[ink,.28]],true);
  const scene=stages[place]();
  return `<svg xmlns="http://www.w3.org/2000/svg" width="384" height="192" viewBox="0 0 384 192" shape-rendering="crispEdges" aria-hidden="true"><defs>${defs}</defs>${scene+r(vignette,0,0,384,192)}</svg>`;
}
