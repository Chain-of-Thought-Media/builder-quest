// The loft is a 480 × 240 stage. Two 48 × 48 picture openings at (101,36)
// and (165,36) accept prints. Leave x=78…402 clear in front for the party.
// All colors, gradients and shapes are local, including in the exported SVG.
function homesteadArt({theme=0,light=0,windowView=0,decor=0,items=[]}={}){
  const choose=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max?n:0;
  theme=choose(theme,3); light=choose(light,2); windowView=choose(windowView,2); decor=choose(decor,2);
  const show=new Set(items), night=light===2, late=light===1;
  const clock=(morning,evening,moon)=>[morning,evening,moon][light];
  const color=s=>s.split(' ').map(hex=>'#'+hex);
  // Paper, stencil, timber shades, fabric shades, contrasting cloth.
  const [paper,print,deep,wood,oak,edge,linen,fold,cloth,silk,trim,accent]=color([
    'f7c47c e9a263 693238 9f4e35 ca7041 f8a54f ffdf88 762745 c6364c fa6a53 ffb35e 277679',
    'aad697 85b783 453a43 735140 ab783f e4a85a ffe197 174b58 167568 43ab7a a5df8d cb5657',
    'ffbec3 e997aa 542743 854055 b45b62 dc8871 ffe1ba 6a2a68 ad4380 e976a3 ffacad 4c7597',
    '899bd5 7172b7 352951 554065 825474 bd7e78 fac291 302457 514399 756cd2 b5a7ff c96a48'
  ][theme]);
  const ink='#251831', dark='#41213a', brown='#7b3934';
  const gold='#ffbc42', gleam='#ffea79', ivory='#fff4ce', white='#fffbdc', ruby='#dc3952';
  const jade='#236964', moss='#40a867', leaf='#9bd65c', sea='#49c1bb', lake='#3560a1';
  const id='loft'+theme+light+windowView+decor;
  let seed=987;
  const rand=n=>{seed=seed*16807%2147483647;return Math.floor(seed*n/2147483647)};
  const rep=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
  const p=(c,d)=>`<path fill="${c}" d="${d}"/>`;
  const box=(x,y,w,h)=>`M${x} ${y}h${w}v${h}h-${w}Z`;
  const r=(c,...a)=>p(c,box(...a));
  const at=(x,y,a,k=1)=>`<g transform="translate(${x} ${y}) scale(${k})">${a}</g>`;
  const flip=(a,w=480)=>`<g transform="translate(${w} 0) scale(-1 1)">${a}</g>`;
  const pair=(a,w=480)=>a+flip(a,w);
  const fade=(o,a)=>`<g opacity="${o}">${a}</g>`;
  const motion=(cls,a)=>`<g class="home-${cls}">${a}</g>`;
  const oval=(c,x,y,w,h)=>`<ellipse fill="${c}" cx="${x}" cy="${y}" rx="${w}" ry="${h}"/>`;
  const glint=(x,y,c=gleam)=>at(x,y,p(c,'M0 -3h1v2h1v1h2v1H2v1H1v2H0V2h-1V1h-2V0h2v-1h1Z'));
  const star=(x,y,c,k=1)=>at(x,y,p(c,'M-1 -6H1V-3H3V-2H6V1H4V2H3V5H1V4H-1V5H-3V2H-4V1H-6V-2H-3V-3H-1Z'),k);
  const blossom=(x,y,c)=>at(x,y,r(c,-1,-3,3,7)+r(c,-3,-1,7,3)+r(gold,-1,-1,3,3)+r(gleam,-1,-1,2,2));
  const url=s=>'url(#'+id+s+')';
  const stop=(k,c,o=1)=>`<stop offset="${k}" stop-color="${c}" stop-opacity="${o}"/>`;
  const glow=(x,y,w,h=w)=>oval(url('lamp'),x,y,w,h);
  const warmth=(x,y,w,h=w)=>oval(url('sun'),x,y,w,h);
  const defs=`<defs>
    <radialGradient id="${id}lamp">${stop(0,white)+stop(.23,'#ffe978',.73)+stop(1,'#ff7327',0)}</radialGradient>
    <radialGradient id="${id}edge" r=".72">${stop(.46,ink,0)+stop(1,ink,.74)}</radialGradient>
    <radialGradient id="${id}moon" cx=".62" cy=".29" r=".66">${stop(.16,'#3e2c77',0)+stop(.74,'#1f1556',.5)+stop(1,'#151245',.72)}</radialGradient>
    <radialGradient id="${id}sun">${stop(0,'#fffb97',.58)+stop(1,'#f77325',0)}</radialGradient>
    <linearGradient id="${id}pane" x2="0" y2="1">${stop(0,clock('#4daeed','#c36799','#191b52'))+stop(.55,clock('#9ce7ff','#ffa269','#635cac'))+stop(1,clock('#fff7cf','#fff29c','#df8eaf'))}</linearGradient>
    <linearGradient id="${id}light" x2=".24" y2="1">${stop(0,'#fff6bf',.46)+stop(1,'#ffe78b',0)}</linearGradient>
    <linearGradient id="${id}shade" x2="0" y2="1">${stop(0,dark,.3)+stop(.5,ink,0)+stop(1,ink,.25)}</linearGradient>
    <clipPath id="${id}view"><path d="M238 28H362V116H238Z"/></clipPath>
  </defs>`;

  // Timber, wallpaper and hand-woven patterns are shared across the apartment.
  const board=(x,y,w,h)=>r(ink,x,y,w,h)+r(wood,x+1,y+1,w-2,h-3)+
    r(oak,x+2,y+1,w-4,Math.max(2,h-5))+r(edge,x+2,y+1,w-4,1)+r(deep,x+2,y+h-3,w-4,1);
  const post=(x,y,w,h)=>r(ink,x,y,w,h)+r(wood,x+1,y,w-2,h)+r(oak,x+2,y,w-4,h)+r(edge,x+2,y,1,h);
  const knob=(x,y)=>at(x,y,r(ink,-3,-2,7,5)+r(ink,-2,-3,5,7)+r(brown,-2,-2,5,5)+
    r(gold,-2,-2,5,4)+r(gleam,-1,-2,3,3)+r(white,-1,-2,2,1));
  const carving=(x,y,c,a,k=1)=>at(x,y,[
    p(c,'M-6 0L0 -6L6 0L0 6Z')+p(a,'M-3 0L0 -3L3 0L0 3Z'),
    p(c,'M-6 0H-2V-2H0V2H-2V4H-6ZM1 0V-4H6V-1H4V1Z')+r(a,0,0,1,6)+r(a,-1,-6,2,4),
    star(0,0,c)+r(a,-1,-1,2,2)
  ][decor],k);
  function shell(){
    const motif=rep(6,j=>rep(23,i=>{
      const x=i*20+j%2*10+10,y=20+j*16;
      if(x>232 && x<368 || y>45 && (x<86 || x>382) || y>31 && y<90 && x>100 && x<213) return '';
      return carving(x,y,print,paper,.72);
    }));
    const panels=r(deep,0,112,480,52)+rep(19,i=>at(i*26,115,r(wood,0,0,24,41)+r(deep,2,2,20,36)+
      r(oak,4,4,17,35)+r(edge,20,5,1,34)));
    const braces=post(0,0,13,165)+p(deep,'M7 0H53L10 50Z')+p(wood,'M7 0H43L10 42Z')+
      p(edge,'M7 4H36L10 30Z')+r(wood,0,30,8,108)+r(ink,5,58,1,43)+r(edge,8,108,1,34);
    const ceiling=board(0,-4,480,17)+r(deep,0,12,480,3)+r(oak,0,12,480,1)+
      rep(8,i=>at(i*64,0,r(wood,0,5,20,2)+r(wood,32,3,15,1)+r(edge,17,8,32,1)+knob(25,5)));
    return r(paper,0,0,480,164)+fade(.27,p(print,rep(24,i=>box(i*20+8,10,4,101))))+
      motif+panels+board(0,107,480,10)+board(0,152,480,12)+
      r(url('shade'),0,0,480,164)+pair(braces)+ceiling+fade(.21,r(dark,0,15,480,7));
  }
  function floor(){
    const planks=[162,170,180,192,206,222,240];
    let s=r(deep,0,162,480,78);
    for(let row=0;row<6;row++){
      const y=planks[row],h=planks[row+1]-y;
      s+=r(row%2?oak:wood,0,y+1,480,h-1)+r(edge,0,y+1,480,1)+
        fade(.4,p(wood,rep(38,()=>box(rand(480),y+2+rand(h-3),rand(31)+4,1))))+
        fade(.66,p(edge,rep(12,()=>box(rand(480),y+3+rand(h-4),rand(19)+7,1))))+
        rep(9,i=>{
          const x=240+(i-4+row%2*.5)*(66+row*10);
          return p(deep,`M${x} ${y}h2l${(i-4)*5} ${h}h-2Z`)+r(deep,x+4,y+2,2,1);
        });
    }
    return s+fade(.32,p(ink,'M0 162H480V177H393L372 169H299L275 176H158L127 172H78L36 181H0Z'))+
      fade(.19,p(ink,'M0 177H80L60 192H0Z M392 174H480V196H449Z'));
  }
  function rug(){
    // The rug narrows toward the back wall. Keep its center quiet underfoot.
    const strip=(d,c)=>{
      const a=Math.round(113+d*.58), b=Math.round(67+d*1.42);
      return p(c,`M${a} ${180+d/2}H${480-a}L${480-b} ${234-d/2}H${b}Z`);
    };
    const runner=[
      p(silk,rep(9,i=>box(135+i*25,196,7,23)))+r(silk,124,202,232,6)+
        p(gleam,rep(9,i=>box(138+i*25,202,3,5))),
      rep(12,i=>carving(133+i*19,201+(i%2)*11,silk,trim,.95))+
        p(trim,'M126 201L150 211L177 205L206 212L235 204L263 211L301 205L340 212L353 211L340 215L301 208L262 214L234 207L206 215L177 208L150 214Z'),
      rep(8,i=>star(130+i*31,200+i%2*14,silk,.75)+glint(145+i*28,212-i%2*12,trim))
    ][decor];
    return fade(.6,p(ink,'M113 182H367L418 237H62Z'))+
      pair(rep(12,i=>r(linen,103-i*4,182+i*4,12,2)))+
      strip(0,ink)+strip(3,fold)+strip(7,silk)+strip(10,fold)+strip(21,trim)+strip(24,cloth)+strip(27,fold)+
      pair(rep(6,i=>carving(118-i*5,192+i*6,trim,fold,.57)))+
      rep(13,i=>carving(132+i*18,186,linen,cloth,.62)+carving(99+i*23.5,226,linen,cloth,.69))+
      fade(.38,runner)+
      fade(.6,p(cloth,'M141 207L239 195L339 207L239 220Z'))+
      p(fold,'M166 207L239 198L314 207L239 217Z')+
      rep(5,i=>carving(193+i*23,207,silk,fold,.77));
  }
  // A framed view of the same world at three times of day.
  function beyond(){
    const cloud=clock(white,'#ffe4ac','#977ab4');
    const ridge=clock('#6296b3','#bc628a','#55599f'), shade=clock('#386da0','#914e82','#32386f');
    const rock=clock('#63516c','#664263','#333460'), forest=clock('#27666c','#573c61','#17274b');
    const grass=clock('#92d554','#d58c46','#275a72'), green=clock('#51a865','#936048','#1e465d');
    const water=clock('#389ece','#b45986','#364899'), spray=clock('#9cf9ed','#ffb26d','#798ada');
    const sun=night?at(84,12,fade(.44,glow(0,0,19))+oval(ivory,0,0,8,8)+
      p(cloud,'M-6 -3h3v3h-3z M0 1h4v3H0Z')):at(84,late?34:12,glow(0,0,26)+oval(white,0,0,8,8));
    const puff=(x,y,k)=>at(x,y,p(cloud,'M0 0v-2h5v-3h4v-3h9v3h3v2h6v3Z M29 -2h5v2h-5Z'),k);
    const clouds=night?motion('spark',p(ivory,rep(28,()=>box(rand(120),rand(37),1,1)))+
      glint(29,17,white)+glint(66,26,white)+glint(99,9,white)):
      puff(5,22,.8)+puff(46,16,.62)+puff(80,34,.95)+puff(20,42,1);
    const sky=r(url('pane'),0,0,124,57)+sun+clouds;
    const peak=(x,y,k)=>at(x,y,p(ridge,'M-46 42L-27 20L-16 14L-3 0H1L12 12L19 17L41 42Z')+
      p(shade,'M1 0L12 12L19 17L41 42H9L6 30L13 34L2 15L7 17Z')+
      p(cloud,'M-23 20L-16 14L-3 0H1L11 11L3 8L1 5L-5 13L-5 8Z'),k);
    const cottage=(x,y,k,c)=>at(x,y,r(shade,-9,-10,18,11)+r(night?'#735c8b':linen,-8,-10,14,10)+
      p(dark,'M-11 -9L-2 -17H3L11 -9V-7H-11Z')+p(c,'M-9 -9L-2 -16H2L9 -9Z')+r(brown,-1,-5,3,5)+
      r(night?gleam:shade,-6,-6,3,3)+r(night?gleam:shade,3,-6,3,3),k);
    const valley=peak(23,29,1)+peak(71,27,1)+peak(105,40,.71)+
      p(forest,'M0 55L39 44L61 53L85 50L123 45V90H0Z')+
      p(green,'M0 62L27 54L60 61L100 54L124 63V88H0Z')+
      p(grass,'M0 76L26 65L71 73L102 61L124 70V90H0Z')+
      p(night?'#776493':linen,'M37 91L65 75L57 69L68 64L76 76L61 91Z')+
      cottage(27,69,1,ruby)+cottage(43,67,.7,shade)+cottage(80,63,.84,ruby)+cottage(97,68,1,accent)+
      motion('float',at(47,34,r(ink,-2,8,4,4)+r(gold,-2,9,4,2)+p(ruby,'M-5 -4H-3V-6H3V-4H5V3H3V7H-3V3H-5Z')+
        r(ivory,-1,-5,2,11)+r(gold,-4,-1,1,3)));
    const seaView=p(ridge,'M0 42L34 38L59 49L98 47L124 39V54H0Z')+r(water,0,50,124,38)+
      p(spray,rep(55,()=>box(rand(120),51+rand(37),rand(10)+2,1)))+
      motion('spark',p(late?gleam:cloud,rep(17,()=>box(77+rand(15),51+rand(36),rand(7)+3,1))))+
      p(forest,'M0 46L17 44L32 48L45 55L53 57V60H0Z')+
      at(37,51,p(ink,'M-7 0L-4 -29H4L7 0Z')+p(ivory,'M-5 -1L-3 -26H3L5 -1Z')+
        r(ruby,-4,-19,8,5)+r(ruby,-5,-8,10,4)+r(ink,-6,-31,12,8)+r(gleam,-3,-30,6,5)+
        p(ruby,'M-7 -31L0 -37L7 -31Z')+(night?glow(0,-27,10):''))+
      motion('float',at(70,69,p(dark,'M-13 0H13L9 5H-8Z')+r(ruby,-10,1,19,2)+r(ink,-1,-20,2,20)+
        p(ivory,'M-2 -19L-11 -2H-2Z M2 -15V-2H10Z')+r(ruby,0,-21,7,3)))+
      p(ink,'M52 27l4 1l4 -1l-4 3Z M61 24l3 1l3 -1l-3 3Z');
    const cascade=peak(57,25,1)+r(forest,0,49,125,33)+
      p(rock,'M0 30H27V39H50V45H89V42H99V27H125V83H0Z')+
      p(green,'M0 30H26V39H51V45H90V41H100V25H125V33H101V47H83V50H47V46H19V39H0Z')+
      p(grass,'M9 28H27V35H37V38H26V37H14Z M42 40H61V43H77V46H48Z M93 36H112V42H89V40H93Z')+
      p(shade,'M27 41H42V58H40V65H37V52H27Z M80 53H98V65H87V72H80Z')+
      r(green,37,37,5,17)+r(grass,39,39,2,13)+r(green,88,45,4,14)+r(grass,85,46,3,8)+
      r(water,0,73,124,16)+r(spray,0,75,124,2)+r(water,47,45,30,31)+r(spray,48,45,15,29)+
      p(cloud,'M49 45h4v23h-4Z M54 45h5v13h-5Z M68 45h4v28h-4Z M73 45h3v12h-3Z')+
      r(cloud,47,45,30,1)+r(spray,65,45,2,24)+r(cloud,80,44,8,2)+
      motion('spark',p(white,'M56 60h1v7h-1zM73 56h1v7h-1zM64 49h1v4h-1zM45 67h2v3h-2zM76 69h2v2h-2z'))+
      motion('float',oval(spray,60,74,23,4)+oval(cloud,54,73,11,4)+oval(cloud,70,74,9,3)+r(cloud,66,62,2,6))+
      p(forest,'M0 53L17 50L35 61L46 79H0Z M124 40L107 50L99 64L83 73V81H124Z')+
      motion('spark',p(cloud,rep(20,()=>box(12+rand(90),78+rand(8),rand(4)+1,1))));
    return `<g clip-path="${url('view')}">${at(238,28,sky+[valley,seaView,cascade][windowView])}</g>`;
  }

  function windowWall(){
    const curtain=r(ink,224,23,3,92)+
      p(ink,'M226 21H260V31H257V42H253V52H249V65H244V77H242V84H245V97H248V116H224V23Z')+
      p(fold,'M226 23H258V31H255V42H251V52H247V65H242V79H239V84H243V98H246V114H226Z')+
      p(cloth,'M227 23H254L237 79L242 113H227Z')+
      p(silk,'M230 23H237L232 76L236 109H230Z M245 24H251L239 61Z M240 88L244 110H241Z')+
      fade(.58,p(ink,'M240 32H243L237 67Z M228 89H231L228 109Z'))+
      r(trim,230,25,2,32)+r(trim,243,28,2,9)+r(gold,226,110,19,2)+
      r(ink,224,75,19,7)+r(gold,224,76,19,4)+r(gleam,225,76,18,1)+knob(240,78)+
      motion('sway',at(237,78,r(brown,0,0,2,8)+r(gold,1,0,1,8)+p(gold,'M-2 7H4L6 14H-4Z')+r(gleam,-2,9,2,5)));
    return fade(.4,r(dark,228,24,146,102))+board(230,22,140,99)+r(ink,235,25,130,94)+beyond()+
      fade(.17,p(white,'M261 28H278L239 90V62Z M292 28H299L244 115H237Z M350 28H358L303 116H295Z'))+
      pair(r(wood,264,28,5,87)+r(edge,264,28,1,87)+r(deep,268,28,1,87),600)+
      r(deep,238,48,124,4)+r(oak,238,48,124,2)+r(linen,238,48,124,1)+
      board(229,114,142,8)+r(edge,229,114,142,2)+
      r(ink,224,17,152,5)+r(gold,224,18,152,1)+knob(224,19)+knob(376,19)+
      pair(curtain+rep(5,i=>r(gold,227+7*i,18,3,7)+r(gleam,227+7*i,18,1,5)),600);
  }

  // Miniatures sit exactly behind the optional gallery photos.
  function pictures(){
    const landscape=r('#72baf6',0,0,48,48)+r('#fbeeb9',0,21,48,17)+oval(gleam,33,11,7,7)+
      p('#47869d','M0 25L13 10L26 23L34 14L48 29V38H0Z')+
      p(white,'M6 18L13 10L21 19L14 17L11 20L10 16Z')+
      p(jade,'M0 21L29 33L48 22V48H0Z')+p(leaf,'M0 32L17 29L39 41L48 36V48H0Z')+
      p(ivory,'M7 48L30 37L25 33L37 37L18 48Z');
    const coast=r('#534e9b',0,0,48,48)+r('#ff8b85',0,19,48,16)+oval(gleam,17,21,8,8)+
      r(lake,0,27,48,21)+r(sea,0,30,48,3)+r(gold,11,29,10,2)+r(trim,6,32,8,1)+
      p(ivory,'M29 16V36H17Z M31 23L39 36H31Z')+
      p(ink,'M14 37H41L36 42H19Z')+glint(35,9)+r(white,8,6,2,2);
    const frame=(x,art)=>at(x,31,fade(.35,r(dark,2,4,59,58))+r(ink,0,0,58,58)+r(wood,1,1,56,55)+r(edge,1,1,56,2)+
      r(gold,3,3,52,52)+r(ink,4,4,50,50)+at(5,5,art)+
      pair(r(gleam,1,1,3,3)+r(gold,1,54,3,3),58));
    const chart=at(157,93,r(dark,-26,0,52,22)+r(gold,-28,1,56,3)+r(ivory,-24,2,48,18)+r(wood,-27,19,54,2)+
      p('#62b7b0','M-21 3H-6V6H1V10H-10V15H-17V9H-21Z M8 8H17V10H22V17H12V14H8Z')+
      p(moss,'M-19 3H-10V7H-13V11H-17Z M12 11H20V15H14Z')+
      r(ruby,-14,13,3,2)+r(ruby,-8,14,3,2)+r(ruby,-3,12,3,2)+r(ruby,2,8,3,2)+
      p(ruby,'M7 5L9 3L15 9L13 11Z M7 9L13 3L15 5L9 11Z'));
    const garland=rep(10,i=>{
      const y=[13,16,20,22,24][i<5?i:9-i];
      return at(91+i*14,y,r(wood,0,0,15,2)+[
        p(i%2?accent:cloth,'M1 1H12L7 8Z')+r(linen,3,2,7,1),
        p(jade,'M0 2H8V6H6V8H2V5H0Z')+r(moss,3,3,4,3)+(i%3?'':blossom(11,4,ivory)),
        r(gold,6,1,1,3)+star(6,5,i%2?linen:gleam,.76)
      ][decor]);
    });
    return garland+frame(96,landscape)+frame(160,coast)+(show.has('map')?chart:'');
  }

  const drawer=(x,y,w,h)=>at(x,y,r(ink,0,0,w,h)+r(deep,1,1,w-2,h-2)+r(oak,2,2,w-4,h-5)+
    r(wood,2,3,w-5,1)+r(edge,2,2,1,h-6)+r(wood,w-5,3,2,h-6)+r(edge,3,h-5,w-8,1)+
    r(edge,2,1,w-4,1)+r(wood,4,h-6,w-9,1)+knob(Math.floor(w/2),Math.floor(h/2)));
  const foot=(x,y)=>at(x,y,r(ink,-4,-13,9,14)+r(wood,-2,-11,5,10)+r(edge,-2,-7,1,5)+r(gold,-2,-3,5,1));
  const cast=(x,y,w,h=6)=>fade(.55,oval(ink,x,y,w,h));
  // Trailing vines edge the furniture. They never obscure the picture slots.
  function ivy(x,y,n){
    const sprout=p(jade,'M0 1H-9V7H-6V9H-3V6H0Z')+
      p(moss,'M-2 2H-8V5H-6V7H-4V4H-2Z')+r(leaf,-8,2,4,2);
    return at(x,y,r(jade,0,0,2,n*6+3)+rep(n,i=>at(0,i*6,i%2?flip(sprout,1):sprout)));
  }
  function wardrobe(){
    // Arched silvered glass, reflected window, gleam and a separate coat bay.
    const arch='M0 77V11H3V6H7V2H11V0H22V2H26V6H30V11H33V77Z';
    const mirror=at(19,60,p(ink,arch)+at(1,2,p(gold,arch),.94)+at(3,5,p(wood,arch),.83)+
      p('#37588a','M4 73V16H6V11H10V8H14V6H20V8H24V11H27V16H29V73Z')+
      p('#669cc5','M5 72V18H7V13H11V10H24V12H27V18H29V72Z')+
      p('#a7dce0','M6 55V17H10V13H27V17H29V43H20V55Z')+
      p('#457398','M6 66V56H19V49H26V52H29V71H6Z')+
      fade(.6,p(white,'M5 40L24 10H26V14L5 50Z M5 55L29 17V21L5 59Z M13 72L29 47V56L19 72Z'))+
      r(gold,4,74,25,1)+r(gold,13,2,8,8)+carving(17,6,ruby,gleam,.72)+
      motion('spark',glint(10,23,white)+glint(25,54,white)));
    const side=p(ink,'M86 47L94 58V164L84 172Z')+
      p(deep,'M86 50L92 60V162L84 166Z')+r(wood,87,60,2,101)+r(edge,88,65,1,73);
    const foliage=at(21,41,r(ink,-8,-7,16,10)+r(accent,-6,-5,12,7)+r(gold,-7,-5,14,2)+
      p(jade,'M-7 -5H-11V-11H-14V-16H-7V-14H-4V-10H-2V-18H4V-12H7V-15H14V-9H10V-7H4V-5Z')+
      r(moss,-11,-14,4,3)+r(leaf,6,-11,5,2)+blossom(2,-13,ivory))+
      ivy(11,32,6);
    const scarf=at(59,78,p(ink,'M0 -4H8V10H11V31H0Z')+
      r(silk,1,-3,6,32)+r(gleam,3,-2,2,30)+r(ruby,6,2,4,28)+r(trim,1,21,9,3)+rep(4,i=>r(linen,i*2+1,30,1,3)));
    const hangers=at(68,65,r(gold,-12,0,24,2)+rep(2,i=>at(i*7-4,2,
      p(oak,'M-2 0V-3H2V4L9 9V11H-10V9L0 4V0ZM-5 9H5L0 6Z'))));
    const cloak=at(67,68,r(gold,-1,-4,3,8)+
      p(ink,'M-5 2H6L11 12L14 52H-14L-10 13Z')+
      p('#543187','M-4 4H5L9 12L11 49H-11L-9 13Z')+
      p('#9161c7','M-4 7H2L-2 48H-10L-6 14Z')+p('#40205d','M2 9H5L9 47H4Z')+
      p('#b59be8','M-2 15L-4 41H-7L-5 21Z')+
      p(gold,'M-6 8L0 13L6 8L1 17H-1Z')+knob(0,15)+
      r(gold,-11,46,22,2)+r(gleam,-8,46,6,1)+glint(-5,33)+glint(6,26)+glint(3,41));
    const folds=rep(3,i=>at(58,133-i*5,r(ink,0,0,20,5)+r([cloth,accent,silk][i],1,0,18,4)+r(linen,2,0,12,1)));
    const crest=p(ink,'M20 46V40H29V36H36V33H62V36H70V40H78V46Z')+
      p(oak,'M22 45V41H31V37H38V35H60V37H68V41H76V45Z')+r(edge,38,35,22,2)+carving(49,40,gleam,fold,.8);
    return cast(47,174,46)+fade(.4,r(dark,18,48,74,117))+side+foot(21,176)+foot(78,176)+
      r(ink,13,45,73,124)+r(deep,15,52,69,110)+board(16,53,39,89)+mirror+
      post(12,50,7,115)+post(51,52,6,91)+post(79,49,8,117)+
      board(12,138,75,7)+drawer(17,145,31,17)+drawer(49,145,32,17)+board(11,162,76,8)+
      r(ink,57,54,22,9)+hangers+folds+(show.has('cloak')?cloak:scarf)+
      crest+board(10,44,79,10)+r(linen,13,45,73,1)+
      knob(16,50)+knob(82,50)+knob(52,102)+
      r(gold,14,74,5,4)+r(gold,14,122,5,4)+r(edge,83,69,2,22)+foliage;
  }
  function daybed(){
    const pillow=(x,y,c,b,tilt)=>at(x,y,`<g transform="skewX(${tilt})">`+
      p(ink,'M0 0H22V2H25V17H22V20H1V18H-2V3H0Z')+
      p(c,'M1 2H21V4H23V15H21V18H2V16H0V4H1Z')+r(b,2,3,16,2)+
      r(b,1,6,2,7)+carving(11,10,b,fold,.92)+'</g>');
    const seat=at(94,113,
      pair(foot(10,62)+post(1,9,9,47)+knob(5,9),125)+
      p(ink,'M5 45V12H11V7H16V4H108V7H114V12H120V45Z')+
      p(oak,'M7 39V13H13V8H18V6H106V8H112V13H118V39Z')+
      r(edge,17,6,91,2)+r(ink,11,11,102,26)+r(fold,13,13,98,21)+r(cloth,16,15,91,18)+
      rep(8,i=>r(silk,18+i*12,16,8,1)+r(fold,23+i*12,19,2,2))+
      board(2,43,121,10)+board(5,51,115,5));
    const pillows=fade(.43,p(ink,'M105 133H208V148H105Z'))+pillow(115,123,accent,ivory,-13)+pillow(172,123,trim,ivory,13)+pillow(141,129,silk,gleam,-5);
    const stitching=rep(8,i=>r(linen,6+7*i,5,4,1)+r(fold,7+7*i,9,4,1));
    const quilt=at(102,143,p(ink,'M0 4L5 -2H105L110 4V15H0Z')+r(fold,1,5,108,9)+
      r(cloth,3,1,104,10)+r(silk,5,0,100,3)+r(trim,4,3,101,1)+stitching+fade(.28,r(dark,59,5,36,10))+
      p(trim,'M66 1H97V20H95V22H64V7Z')+r(white,68,1,2,20)+r(fold,73,1,16,21)+r(white,92,1,2,19)+
      carving(81,10,trim,silk,1.2)+rep(7,i=>r(ivory,66+i*4,21,2,4)));
    const arms=pair(at(95,136,r(ink,0,0,13,26)+r(wood,2,3,9,21)+board(-1,-2,15,9)+r(edge,3,7,2,14)+knob(6,13)),313);
    const footboard=at(110,162,r(wood,0,0,94,4)+r(edge,0,0,94,1)+r(deep,4,2,32,1)+
      r(wood,10,4,19,2)+r(edge,10,4,10,1));
    return cast(156,173,70)+fade(.35,r(dark,95,120,123,49))+seat+footboard+pillows+quilt+arms;
  }

  function bookcase(){
    const books=(x,y,n)=>at(x,y,rep(n,i=>{
      const h=[20,18,24,22,17,20,23][i%7];
      const c=[cloth,accent,lake,ruby,jade,trim,silk][i%7];
      return at(i*6,-h,r(ink,0,0,6,h)+r(c,0,1,5,h-1)+r(gold,0,3,5,1)+r(gold,0,h-4,5,1)+
        r(linen,1,6,2,4)+fade(.3,r(white,0,1,1,h-1)));
    }));
    const journal=at(393,87,r(ink,-1,-2,21,27)+r('#ab294b',1,0,17,23)+r(ruby,4,0,14,22)+
      r(gold,3,0,1,23)+r(gleam,7,2,10,1)+r(gleam,7,20,10,1)+star(11,11,gleam,.94)+r(white,10,10,2,2));
    const model=at(405,74,r(gold,-9,1,21,2)+r(brown,-6,-1,13,3)+
      p(ink,'M-15 -7H16L11 -1H-9Z')+p(oak,'M-12 -6H13L10 -3H-8Z')+r(gold,-12,-7,25,1)+
      r(wood,0,-24,2,18)+p(ivory,'M-1 -22V-9H-13ZM3 -20L13 -9H3Z')+
      p('#ffd67c','M-1 -22V-9H-4Z M3 -20L8 -9H3Z')+r(ruby,0,-24,9,3));
    const calendar=at(437,86,r(ink,0,0,20,25)+r(ivory,1,3,18,21)+r('#423472',1,1,18,14)+
      oval(gleam,10,8,5,5)+oval('#423472',12,6,4,4)+
      rep(4,i=>r(ruby,3+i*4,17,2,2)+r(lake,3+i*4,20,2,2))+r(gold,4,0,2,4)+r(gold,14,0,2,4));
    const theatre=at(396,13,r(ink,0,3,53,24)+r(fold,2,5,49,20)+r('#392964',6,8,42,17)+
      pair(p(ruby,'M2 5H16L8 18L12 25H2Z')+r('#ff7775',4,7,2,16)+r(gold,1,16,8,2),53)+
      r(gold,0,2,53,3)+r(edge,1,5,51,2)+r(ink,-2,25,57,3)+r(gold,0,25,53,1)+
      star(26,3,gleam)+glint(17,12,white)+glint(36,11,white)+
      r(oak,22,8,1,8)+r(oak,32,8,1,10)+
      r('#ff844a',20,20,5,5)+r(linen,19,16,7,6)+r(ink,23,18,1,2)+r(gold,19,14,6,3)+
      r(sea,30,21,5,4)+r(linen,29,18,7,5)+r(ink,30,19,1,2)+r(jade,29,16,7,2));
    const scrolls=rep(3,i=>at(395+i*7,76-i*2,r(dark,-3,-20,7,24)+r(linen,-2,-18,5,20)+
      r(ivory,-1,-18,2,19)+r(brown,-2,-19,5,2)+r(ruby,-2,-11,5,4)+r(gold,0,-9,2,2)));
    const vase=at(457,38,r(ink,-6,-14,12,16)+r(ink,-8,-10,16,9)+r(jade,-6,-10,12,9)+r(sea,-4,-11,7,8)+
      r(gleam,-5,-12,10,2)+r(moss,-1,-19,2,7)+r(leaf,-5,-15,5,2)+blossom(-3,-18,'#ff856f')+blossom(3,-17,ivory));
    const spare=at(419,39,
      rep(3,i=>at(-10+i*2,-5*i,r(dark,-10,-5,26,6)+r([ruby,lake,accent][i],-9,-4,24,4)+r(linen,-7,-4,18,3)))+
      r(ink,9,-8,16,9)+r(wood,10,-7,14,6)+r(gold,12,-6,3,4)+r(gold,20,-6,3,4));
    const side=p(ink,'M378 43L372 52V166L383 174Z')+
      p(wood,'M379 49L374 54V164L383 169Z')+r(oak,376,51,2,112)+r(edge,374,71,1,37);
    const stacks=rep(3,i=>at(413+i*2,136-i*5,r(ink,0,0,18,5)+r([cloth,jade,lake][i],1,0,16,4)+r(linen,2,1,13,2)));
    const box=at(437,123,r(ink,0,0,21,18)+r(wood,2,1,17,16)+r(oak,2,1,17,5)+r(gold,2,6,17,1)+knob(10,10));
    return cast(424,174,52)+side+foot(388,176)+foot(459,176)+r(ink,380,41,88,129)+r(deep,385,44,78,101)+
      r(dark,384,48,79,8)+r(dark,384,81,79,11)+r(dark,384,114,79,10)+
      post(380,45,8,117)+post(460,45,8,117)+board(378,40,92,10)+board(381,77,85,7)+board(381,111,85,7)+
      board(381,141,85,6)+drawer(385,147,38,16)+drawer(424,147,38,16)+board(379,162,90,8)+
      books(427,77,5)+books(416,111,3)+journal+books(391,141,3)+stacks+box+
      (show.has('sailboat')?model:scrolls)+(show.has('almanac')?calendar:books(441,111,3))+
      (show.has('theatre')?theatre:spare)+vase+ivy(467,36,7)+
      r(gold,382,80,4,2)+r(gold,462,80,4,2)+r(gold,382,114,4,2)+r(gold,462,114,4,2);
  }

  function desk(){
    const base=at(228,122,
      pair(foot(11,53)+post(5,3,12,44),145)+r(ink,9,5,121,13)+r(deep,11,6,118,10)+
      board(3,5,39,38)+drawer(7,8,31,16)+drawer(7,24,31,16)+
      drawer(43,9,57,10)+drawer(101,9,37,14)+
      p(ink,'M0 0L6 -7H139L145 0V8H0Z')+p(edge,'M2 0L7 -5H138L143 0Z')+
      r(wood,1,0,143,6)+r(oak,1,0,143,3)+r(linen,1,0,143,1));
    const stool=at(302,175,cast(0,1,25,4)+pair(foot(14,3)+post(10,-13,7,14),0)+
      board(-20,-14,40,7)+board(-12,-6,24,4)+r(ink,-19,-20,38,10)+r(fold,-17,-19,34,7)+
      r(cloth,-17,-19,34,4)+r(trim,-14,-19,28,1)+r(silk,-13,-18,20,1)+
      rep(6,i=>r(gold,-14+i*5,-14,2,1)));
    const letter=at(296,118,p(dark,'M-14 0L-9 -7H16L12 2H-14Z')+
      p(linen,'M-12 0L-8 -6H14L11 1H-12Z')+p(white,'M-8 -6H14L1 -1Z')+r(ruby,-1,-4,5,4)+r(gold,0,-3,2,1));
    const lamp=at(247,118,oval(ink,0,0,11,2)+r(brown,-8,-3,16,3)+r(gold,-7,-3,14,1)+
      r(ink,-2,-20,5,17)+r(gold,-1,-19,2,16)+r(gleam,0,-18,1,11)+
      p(ink,'M-12 -13L-7 -29H7L12 -13Z')+p(accent,'M-10 -15L-6 -27H6L10 -15Z')+
      r(trim,-4,-26,2,11)+r(gold,-9,-16,18,1)+r(white,-4,-13,8,2)+knob(0,-28));
    const jar=at(269,119,r(ink,-7,-15,14,16)+r(ink,-5,-20,10,6)+r(oak,-4,-19,8,3)+r(gold,-6,-16,12,2)+
      r(jade,-6,-13,12,12)+r(sea,-5,-12,10,9)+r(white,-5,-11,2,5)+r(leaf,-5,-4,10,2)+
      motion('spark',glow(1,-7,12)+glint(1,-7)+r(gleam,4,-11,2,2)));
    const book=at(302,119,p(ink,'M-19 -1L-16 -13H-3L0 -11L3 -13H16L19 -1V2H-19Z')+
      r(ruby,-18,-1,36,2)+pair(p(ivory,'M-17 -1L-15 -12H-4L-1 -10V-1Z')+rep(3,i=>r(wood,-13,-9+i*3,9,1)),0)+
      r(gold,-1,-9,2,10)+r(ruby,6,-6,2,10)+
      at(28,0,r(ink,-4,-8,9,9)+r(lake,-3,-6,7,5)+r(gold,-3,-8,7,2)+
        p(dark,'M-3 -7V-18H0V-22H4V-26H12V-17H8V-13H5V-9Z')+
        p(ivory,'M-2 -8V-17H1V-21H5V-25H11V-18H7V-14H4V-10Z')+
        p('#cf8e50','M-1 -6L9 -24L0 -7Z')));
    const mat=at(299,119,p(wood,'M-22 -5H37L38 3H-25Z')+p(jade,'M-21 -4H36L37 2H-23Z')+
      r(leaf,-18,0,46,1)+p(gold,'M-21 -3H-16L-21 0ZM32 -3H35V0Z'));
    const cup=at(352,119,oval(wood,0,0,10,2)+r(ink,-6,-10,12,11)+r(ivory,-5,-9,10,9)+
      p(ivory,'M5 -9H10V-3H5V-5H8V-7H5Z')+r(brown,-4,-9,8,2)+r(accent,-5,-3,10,2)+
      motion('float',fade(.72,p(white,'M-2 -12V-16H-4V-21H-2V-23H0V-20H-2V-17H0V-12Z'))));
    return cast(300,172,80)+base+mat+lamp+cup+stool+
      (show.has('book')?book:letter)+(show.has('jar')?jar:'');
  }

  function corners(){
    // A wicker blanket basket at the edge of the loft, a travel trunk and
    // a stack of floor cushions. The plant grows above the basket.
    const frond=(x,y,tilt,k)=>`<g transform="translate(${x} ${y}) rotate(${tilt}) scale(${k})">`+
      p(jade,'M-1 21V1H-7V-4H-11V-18H-8V-24H-4V-28H4V-24H8V-19H11V-7H8V-3H4V0H1V21Z')+
      p(moss,'M-8 -6V-17H-6V-23H-2V-27H3V-23H7V-17H10V-11H4V-8H8V-4H2V-3H-3V-7Z')+
      p(leaf,'M-7 -18V-22H-3V-26H0V-7H-2V-15Z M1 -13L8 -18L1 -10Z M-1 -5H1V21H-1Z')+
      p(jade,'M-9 -13L-3 -10H-7L-9 -11Z M6 -21H10V-18H3Z M4 -7H9V-4Z')+
      r('#b6ea75',-2,-24,2,6)+'</g>';
    const plant=at(29,195,frond(-8,-22,-69,1)+frond(6,-20,52,.96)+frond(0,-25,-9,1.1)+
      frond(5,-12,62,.75)+frond(-6,-13,-50,.8)+p(ink,'M-17 -13H17L11 12H-11Z')+
      p(ruby,'M-15 -12H15L9 11H-9Z')+r(wood,-16,-12,32,6)+r(linen,-13,-9,26,2)+
      p('#ff834a','M-12 -6H-9L-6 8H-9Z')+r(edge,6,-6,2,12)+r(gold,-8,1,16,2)+
      rep(4,i=>r(linen,-9+5*i,-4,3,3)));
    const basket=at(38,227,cast(-2,2,36)+
      r(ink,-27,-23,55,21)+r(accent,-25,-22,49,20)+r(linen,-20,-25,24,14)+r(fold,-2,-28,24,15)+
      r(silk,0,-26,19,11)+r(trim,6,-24,14,3)+
      p(ink,'M-32 -20H32L26 1H-26Z')+
      rep(4,i=>at(-29+i,-18+4*i,r(wood,0,0,58-i*2,4)+rep(7,j=>r(edge,j*7+i%2*3,0,5,3))))+
      board(-31,-21,62,6)+r(fold,-16,-23,20,21)+r(cloth,-15,-22,17,18)+r(silk,-14,-20,3,13)+
      r(trim,-15,-8,17,2)+rep(5,i=>r(linen,-15+i*4,-4,2,5)));
    const trunk=at(450,207,cast(0,1,45)+foot(-22,0)+foot(22,0)+board(-28,-33,56,29)+board(-30,-36,60,13)+
      pair(r(dark,14,-35,7,30)+r(gold,16,-34,3,28)+r(gleam,16,-32,1,16),0)+
      r(ink,-5,-26,10,12)+r(gold,-4,-25,8,9)+r(ink,-1,-23,2,6)+r(ink,-2,-23,4,3));
    const cushions=at(440,233,cast(0,2,36)+rep(3,i=>at(i*4,-11*i,
      p(ink,'M-31 -10H21V-7H24V-2H22V1H-30V-1H-33V-8H-31Z')+
      r([fold,jade,cloth][i],-30,-9,51,9)+r([cloth,sea,silk][i],-29,-9,49,4)+
      r([linen,ivory,trim][i],-28,-6,47,1)+r(gold,22,-3,3,6)+
      r(fold,16,-6,3,5)+r(ink,-29,-2,4,2)+r(gold,-32,-2,2,4)+fade(.3,r(ink,-15,-3,27,2))+
      r([linen,ivory,trim][i],-26,-3,2,2)+r([linen,ivory,trim][i],-21,-3,2,2)+r([linen,ivory,trim][i],-16,-3,2,2))));
    const badges=at(449,180,p(ivory,'M9 6L15 3L20 11L13 14Z')+star(14,9,ruby,.78)+
      r(gleam,-21,-2,6,3)+r(edge,-21,1,4,1)+r(wood,-16,7,4,1)+
      r(brown,-20,2,42,1)+r(gleam,-22,-7,5,1)+r(edge,-10,-5,20,1)+
      r(gold,-24,8,5,4)+r(gold,23,8,5,4)+r(gold,-20,14,3,2)+r(gold,19,14,3,2));
    return (show.has('plant')?plant:'')+basket+trunk+badges+cushions;
  }

  function lighting(){
    const pendant=(x,y,k)=>at(x,10,motion('sway',r(ink,-1,0,3,y)+r(gold,0,0,1,y)+at(0,y,
      p(ink,'M-3 0H3V3L10 10H8V24H-8V10H-10L-3 3Z')+
      p(wood,'M-7 9L0 3L7 9Z')+r(gold,-6,10,12,12)+r(white,-4,11,8,9)+r(edge,-6,21,12,2)+r(gold,-2,24,4,3)+
      motion('glow',fade(night ? .88 : .5,glow(0,16,21))),k)));
    const lamps=pendant(86,7,.81)+pendant(375,33,.94);
    const glare=p(url('light'),'M250 63H273L123 225H49Z M283 63H350L252 221H131Z');
    const floorLight=p(gleam,'M194 181H277L246 195H158Z M287 181H316L293 195H260Z M139 201H231L188 220H89Z M248 201H285L252 220H203Z');
    const over=night?fade(.54,r(url('moon'),0,0,480,240)):
      (late?fade(.19,r('#ed4744',0,0,480,240)):'')+fade(late ? .7 : .42,glare)+fade(late ? .41 : .17,floorLight);
    const warm=fade(clock(.16,.54,.86),warmth(242,113,84,66)+warmth(373,63,67,69)+warmth(83,30,69,79)+
      fade(.53,warmth(233,179,87,21)+warmth(379,132,51,77)));
    const shine=fade(clock(.1,.22,.3),p(gold,'M238 109L215 123H278L250 109Z M238 123H267V126H238Z'));
    const dust=motion('spark',fade(.72,p(white,rep(16,()=>box(166+rand(176),100+rand(97),1,1)))));
    return over+warm+shine+lamps+fade(.8,glow(247,108,15))+dust+fade(.55,r(url('edge'),0,0,480,240));
  }

  const room=shell()+floor()+rug()+pictures()+windowWall()+wardrobe()+daybed()+bookcase()+desk()+corners()+lighting();
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="960" viewBox="0 0 480 240" shape-rendering="crispEdges">${defs+room}</svg>`;
}
