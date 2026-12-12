// A cutaway of the district at the selected growth stage. The display shelf
// previews one souvenir per stage, without changing game progress.
function interiorArt(trackId,stage){
  const themes={
    maker: ['#516586','#334563','#52bcff','#28509d','Workshop','Turning brass gears and a robot on the workbench','gear'],
    writer:['#87526d','#5d3659','#dc8dff','#813fa5','Library','A floating storybook between tall bookcases','book'],
    founder:['#3f8086','#255765','#5ceada','#127a85','Harbor','A ship passing the chart room window','sailboat'],
    seller:['#bd7055','#813b42','#ffad43','#da4b31','Market','An apple balance above a fruit stall','apple'],
    show: ['#583365','#392249','#ff5d80','#ae244c','Stage','A musician in the spotlight','star']
  };
  const [wall,shade,accent,deep,place,activity,prize]=themes[trackId];
  const ink='#261c36', shadow='#432538', wood='#834437', board='#b86b42', edge='#ec9e59', sand='#ffca7c';
  const gold='#ffb536', glow='#fff37c', white='#fff7db', rose='#f05159', green='#6dcc71', darkGreen='#268169';
  const night=isMoonlit();
  const path=(d,c)=>`<path d="${d}" fill="${c}"/>`;
  const rect=(x,y,w,h,c)=>path(`M${x} ${y}h${w}v${h}h-${w}Z`,c);
  const round=(x,y,r,c)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
  const at=(x,y,art,k=1)=>`<g transform="translate(${x} ${y}) scale(${k})">${art}</g>`;
  const motion=(kind,art,i=0)=>`<g class="room-${kind}" style="animation-delay:-${i}s">${art}</g>`;
  const times=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
  const mirror=art=>art+`<g transform="translate(240 0) scale(-1 1)">${art}</g>`;
  const spark=(x,y,c=glow)=>at(x,y,path('M-1 -3h2v2h2v2h-2v2h-2v-2h-2v-2h2z',c));
  const aura=(x,y,r)=>`<g opacity=".1">${round(x,y,r,gold)+round(x,y,r*.68,gold)+round(x,y,r*.38,glow)}</g>`;
  const beam=(x,y,w)=>rect(x,y,w,6,ink)+rect(x+1,y+1,w-2,3,board)+rect(x+1,y+1,w-2,1,sand);
  const jar=(x,y,c)=>at(x,y,rect(-4,-8,8,9,ink)+rect(-3,-7,6,7,c)+rect(-2,-6,2,4,white)+rect(-3,-10,6,2,edge));
  const box=(x,y)=>at(x,y,rect(0,0,18,16,ink)+rect(1,1,16,14,board)+rect(3,3,12,10,wood)+
    path('M2 2h3l11 10v2h-3L2 4z M16 2h-3L2 12v2h3L16 4z',edge)+rect(1,1,16,1,sand));
  const star=path('M0 -6L2 -2H6L3 1L4 5L0 3L-4 5L-3 1L-6 -2H-2Z',glow)+path('M0 -6V0L-5 -2H-2Z',white);
  const apple=c=>round(0,0,4,ink)+round(0,0,3,c)+rect(-2,-2,2,1,white)+rect(0,-5,1,3,shadow)+rect(1,-5,3,2,green);
  const ship=path('M-6 1H7L4 5H-3Z',wood)+rect(-6,1,13,1,edge)+rect(0,-6,1,7,ink)+path('M-1 -6L-5 0H-1Z M2 -4V0H6Z',white);
  const book=path('M-6 -4L0 -3L6 -4V4L0 5L-6 4Z',accent)+path('M-5 -5L0 -3L5 -5V2L0 4L-5 2Z',white)+rect(-1,-3,1,7,sand);
  const cog=times(8,i=>`<g transform="rotate(${45*i})">${rect(-1,-6,2,4,gold)}</g>`)+round(0,0,4,gold)+round(0,0,2,wood);
  const lamp=(x,h)=>at(x,0,motion('swing',rect(-1,0,2,h,ink)+at(0,h,
    aura(0,4,17)+rect(-5,-1,10,11,ink)+rect(-4,0,8,9,gold)+motion('pulse',rect(-2,1,4,7,glow))+
    path('M-7 1L-3 -4H3L7 1Z',ink)+rect(-6,9,12,2,ink)+rect(-3,11,6,1,edge)),x/13));
  const trophy={maker:cog,writer:book,founder:ship,seller:apple(rose),show:star}[trackId];
  const enamel=[accent,'#67e9c8','#ff8e92',gold];
  const keepsake=i=>trophy.replaceAll({maker:gold,writer:accent,founder:white,seller:rose,show:glow}[trackId],enamel[i]);
  const shelf=at(157,11,rect(-2,-2,70,21,ink)+rect(0,0,66,18,board)+rect(1,1,64,16,shadow)+
    times(4,i=>at(9+i*16,9,rect(-7,-7,14,14,ink)+(i<stage? keepsake(i)+rect(-5,6,10,1,enamel[i]):rect(-2,4,4,1,wood))))+
    beam(-4,17,74));

  // Warm plank floor, woven rug, timber joints and beams.
  const floor=rect(0,82,240,38,wood)+times(5,i=>rect(0,83+i*8,240,1,shadow)+
    times(6,j=>rect((i%2)*20+j*42,83+i*8,1,8,shadow)+rect((i%2)*20+j*42+3,85+i*8,16,1,board)))+
    path('M59 89H181L211 116H29Z',ink)+path('M59 90H181L206 114H34Z',deep)+
    path('M61 92H179L201 112H39Z',accent)+path('M63 94H177L195 110H45Z',deep)+
    times(11,i=>at(60+i*12,105,path('M0 -2L3 0L0 2L-3 0Z',accent)));
  const room=rect(0,0,240,84,wall)+times(7,i=>rect(0,i*12,240,1,shade)+
    times(7,j=>rect(34*j+i%2*17,i*12,1,12,shade)))+
    rect(0,70,240,15,wood)+beam(0,68,240)+floor+
    mirror(rect(0,0,10,87,ink)+rect(1,0,7,85,wood)+rect(7,0,1,85,edge)+
      path('M7 8H37L7 35Z',shadow)+path('M7 8H30L7 28Z',wood)+rect(4,79,10,8,shadow))+
    rect(0,0,240,7,ink)+rect(0,1,240,3,wood)+rect(0,3,240,1,board);

  function windowView(){
    const sea=trackId==='founder';
    return rect(75,8,76,62,ink)+rect(77,10,72,58,board)+rect(79,12,68,54,night?'#293264':'#81d5f1')+
      rect(79,37,68,26,night?'#62528b':'#ffceb0')+round(127,27,8,night?white:glow)+
      (night?round(124,24,7,'#293264')+spark(91,20)+spark(140,30)+spark(112,26):path('M84 31v-4h6v-4h10v3h7v5z',white))+
      path('M79 48L88 37L94 41L111 25L128 44L140 36L147 40V64H79Z',night?'#344573':'#659ec0')+
      path('M101 35L111 25L119 34L111 31L108 34L106 33Z',night?'#909bd5':white)+
      rect(79,48,68,17,sea?(night?'#265488':'#2497bc'):(night?'#28565b':'#409368'))+
      (sea?motion('float',at(124,49,ship,1.65))+times(5,i=>rect(83+i*12,53+i%2*5,7,1,'#95e9ed')):
        times(6,i=>at(85+i*11,58,path('M0 -19L-6 -8H-3L-7 0H7L3 -8H6Z',night?'#233852':'#1f695e'))))+
      (sea?'':rect(110,11,4,52,ink)+rect(79,35,68,3,ink))+beam(72,62,82);
  }
  const table='<ellipse cx="119" cy="96" rx="54" ry="4" fill="#281630" opacity=".3"/>'+rect(66,75,96,10,shadow)+mirror(rect(76,81,7,17,ink)+rect(78,81,3,16,board))+
    beam(62,74,108)+rect(69,80,93,4,wood)+rect(97,80,35,4,board)+rect(112,81,4,2,gold);
  const foliage=(x,y)=>at(x,y,rect(-1,-20,2,15,darkGreen)+
    path('M0 -13H-7V-17H-11V-21H-4L0 -15L4 -24H10V-18H6V-14H1V-9H-1Z',darkGreen)+
    path('M-1 -16L-9 -22H-3L1 -17L4 -24H10L3 -19L6 -16H11V-12H2Z',green)+
    rect(-7,-10,14,4,ink)+rect(-5,-6,10,6,rose)+rect(-6,-9,12,2,edge));
  const casework=(x,y,w)=>at(x,y,rect(0,0,w,90-y,ink)+rect(2,2,w-4,86-y,wood)+rect(4,4,w-8,84-y,shadow)+beam(-2,-2,w+4));
  function workshop(){
    // Main drive, smaller pinion, glowing eyes and an unfinished blueprint.
    const gears=casework(12,16,50)+round(33,42,17,ink)+at(33,42,motion('spin',cog),2.55)+
      at(48,57,motion('spin',cog),1.3)+beam(13,66,48)+jar(24,65,accent)+jar(34,65,rose)+
      rect(167,36,50,31,ink)+rect(169,38,46,27,deep)+
      times(6,i=>rect(170+i*8,38,1,27,'#4174ae'))+times(4,i=>rect(169,39+i*8,46,1,'#4174ae'))+
      path('M177 58V46H185V43H199V47H205V58H196V48H185V58Z',accent)+rect(188,48,6,5,white);
    const robot=at(117,74,rect(-11,-3,8,3,ink)+rect(3,-3,8,3,ink)+rect(-10,-14,20,12,ink)+
      rect(-8,-13,16,9,deep)+at(0,-8,cog,.65)+motion('float',
        rect(-1,-34,2,10,ink)+round(0,-34,3,rose)+rect(-14,-27,28,15,ink)+
        rect(-12,-26,24,12,accent)+rect(-10,-24,20,8,ink)+motion('pulse',rect(-7,-22,4,4,glow)+rect(3,-22,4,4,glow)))+
      rect(-16,-12,6,9,ink)+rect(-15,-11,4,6,board)+at(13,-12,motion('swing',rect(-2,0,5,11,ink)+rect(-1,1,3,7,gold))));
    return gears+table+robot+at(84,68,cog)+jar(151,74,green)+at(38,80,cog,.85)+at(24,80,cog,.7)+rect(17,84,40,2,board)+box(175,76)+box(194,77)+box(184,60)+
      lamp(66,20)+lamp(149,24);
  }
  function library(){
    const bindings=[rose,accent,darkGreen,edge,'#58a7cd',gold,'#c95f77'];
    const stacks=(x,y,n)=>casework(x,y,49)+times(n,row=>{
      const bottom=84-row*17;
      return times(9,i=>{
        const h=8+(row*5+i*7)%6, start=x+5+i*4.5;
        return rect(start,bottom-h,3.5,h,bindings[(row*3+i)%7])+rect(start,bottom-h+2,3.5,1,sand);
      })+beam(x+2,bottom,45);
    });
    const scroll=at(114,56,motion('float',aura(0,-1,20)+at(0,0,book,3)+
      times(3,i=>rect(-12,-6+i*3,8,1,wood)+rect(4,-6+i*3,8,1,wood))));
    const candle=(x,y)=>at(x,y,rect(-4,-1,8,1,ink)+rect(-2,-10,4,9,white)+motion('pulse',aura(0,-11,10)+rect(-1,-15,3,5,gold)+rect(0,-14,1,4,glow)));
    return stacks(15,13,4)+stacks(171,36,3)+windowView()+table+scroll+
      motion('rise',spark(91,51)+spark(129,46)+spark(120,37))+candle(81,74)+candle(150,74)+
      at(37,84,'<g transform="skewX(-14)">'+rect(0,-49,3,62,ink)+rect(19,-49,3,62,ink)+
      times(8,i=>rect(1,i*8-46,20,2,edge))+'</g>')+lamp(68,18)+lamp(149,23);
  }
  function harbor(){
    const wheel=at(41,46,motion('spin',round(0,0,19,ink)+round(0,0,17,edge)+round(0,0,14,shade)+
      times(8,i=>`<g transform="rotate(${i*45})">${rect(-2,-23,4,24,wood)+rect(-1,-23,1,22,sand)}</g>`)+round(0,0,5,ink)+round(0,0,4,gold)));
    const chart=at(175,38,rect(-2,-2,43,30,ink)+rect(0,0,39,26,sand)+
      path('M0 2h11v4h6v8h-6v4H6v7H0ZM39 14H34V18H23V26H39Z',darkGreen)+
      times(6,i=>rect(9+i*4,21-i*2,2,2,rose))+path('M29 4l3 3 3 -3 1 2 -3 3 3 3 -1 2 -3 -3 -3 3 -1 -2 3 -3 -3 -3z',rose));
    return chart+wheel+table+jar(134,74,accent)+
      at(85,73,'<g transform="rotate(-20)">'+rect(-7,-8,35,8,ink)+rect(-5,-7,31,4,gold)+rect(16,-10,11,11,edge)+rect(25,-11,4,13,ink)+'</g>')+
      box(37,77)+box(180,77)+box(199,77)+at(197,71,ship,1.5)+lamp(154,27);
  }
  function market(){
    const stall=rect(17,35,6,52,ink)+rect(212,35,6,52,ink)+
      rect(22,35,43,37,wood)+times(3,row=>times(4,i=>jar(29+i*10,62-row*11,[gold,accent,green,rose][(i+row)%4])))+
      rect(15,72,208,23,ink)+rect(17,74,204,18,wood)+times(17,i=>rect(19+i*12,75,10,16,board)+rect(19+i*12,76,2,12,edge))+
      times(3,i=>at(25+i*30,68,times(5,k=>at(5*k,(k%2)*3,apple([rose,green,gold][i])))))+
      times(3,i=>jar(178+i*14,73,[rose,green,gold][i]))+beam(13,72,212);
    const scale=at(138,49,rect(-2,-5,4,29,ink)+beam(-11,18,22)+motion('swing',
      rect(-19,0,38,3,gold)+round(0,0,3,ink)+round(0,0,2,gold)+
      [-17,17].map((x,i)=>at(x,0,rect(0,0,1,14,ink)+rect(-7,14,14,3,gold)+(i?rect(-3,9,7,5,wood):at(0,10,apple(rose))))).join('')));
    return stall+scale+rect(9,11,141,14,ink)+times(10,i=>at(11+i*14,12,
      rect(0,0,14,15,i%2?white:rose)+rect(0,13,14,4,i%2?sand:deep)+rect(2,17,10,3,i%2?sand:deep)))+
      lamp(32,34)+lamp(192,40);
  }
  function theater(){
    const curtain=path('M0 0H61L53 18L41 47L27 60L48 94H0Z',ink)+
      path('M0 0H56L31 57L41 91H0Z',deep)+path('M7 0H31L15 57L27 91H8Z M41 0H50L24 58L34 91H30L19 57Z',accent)+
      rect(0,55,34,6,gold)+rect(2,56,29,2,glow);
    const musician=at(119,88,
      rect(-9,-9,5,9,ink)+rect(3,-9,5,9,ink)+motion('dance',
      rect(-9,-22,18,16,deep)+rect(-6,-22,12,16,accent)+rect(-7,-34,15,12,sand)+
      rect(-9,-35,18,4,ink)+rect(-11,-38,22,5,deep)+rect(-5,-44,10,6,deep)+rect(-5,-40,10,2,gold)+
      rect(-4,-30,2,3,ink)+rect(3,-30,2,3,ink)+
      '<g transform="rotate(-25 0 -13)">'+round(-6,-12,8,wood)+round(-6,-12,7,edge)+round(-4,-12,3,ink)+rect(0,-14,20,4,wood)+rect(6,-14,5,4,sand)+'</g>'));
    const note=path('M-3 -1H0V-10L8 -12V0H3V-3H6V-8L2 -7V2H-3Z',glow);
    return rect(0,0,240,84,'#38234c')+mirror(curtain)+rect(35,84,170,8,ink)+beam(31,88,178)+
      '<g opacity=".16">'+path('M70 0H88L155 86H84Z M142 0H159L155 86H84Z',white)+'</g>'+
      motion('pulse',times(9,i=>at(48+i*17,40+i%2*14,star,.55)))+
      at(80,22,star,1.45)+at(98,64,motion('rise',note))+at(140,55,motion('rise',note,1.4))+
      musician+times(14,i=>round(42+i*12,91,2,glow));
  }
  const extra=stage>=2?foliage(49,106)+foliage(31,101):'';
  const cat=at(127,108,rect(-11,-3,24,4,shadow)+rect(-10,-9,17,7,ink)+
    motion('float',path('M-3 -6V-17L1 -13H5L10 -17V-6Z',ink)+rect(0,-11,2,2,glow)+rect(6,-11,2,2,glow),1.5)+
    rect(-14,-6,5,3,ink)+rect(-15,-9,3,5,ink));
  const festival=times(12,i=>at(20+i*11,4+Math.round(6*Math.sin(i/3.5)),
    path('M-5 0H5L0 9Z',[accent,gold,rose][i%3])+rect(-6,-1,12,1,sand)))+
    times(12,i=>at(18+i*18,40+i%5*13,motion('pulse',spark(0,0,i%2?glow:white),i*.5)));
  // A visitor brings in the district flag when the room gets busy.
  const guest=at(77,106,rect(-8,-1,19,2,shadow)+rect(-5,-6,4,6,ink)+rect(2,-6,4,6,ink)+
    rect(-6,-15,13,10,ink)+rect(-5,-14,11,8,deep)+rect(-4,-14,9,6,accent)+
    rect(-8,-14,5,7,wood)+rect(-8,-14,5,3,sand)+
    motion('float',rect(-5,-23,11,10,board)+rect(-3,-22,9,8,edge)+rect(3,-20,2,2,ink)+
      path('M-7 -26H5V-24H8V-22H-1V-18H-4V-15H-7Z',ink)+rect(-7,-25,13,2,deep))+
    rect(9,-28,2,22,ink)+rect(5,-12,6,4,sand)+rect(10,-28,9,6,accent)+rect(10,-28,9,1,white));
  const scene={maker:workshop,writer:library,founder:harbor,seller:market,show:theater}[trackId];
  const details=(stage===0?'Supplies are still being unpacked. ': '')+stage+' '+prize+(stage===1?'':'s')+' on the display shelf.'+
    (stage>=2?' New plants by the rug.':'')+(stage>=3?' A visitor carries a flag and a cat watches nearby.':'')+(stage===4?' Festival pennants overhead.':'');
  const sceneLight = night ? '<g opacity=".14">'+rect(0,0,240,120,'#15124f')+'</g>' :
    '<g opacity=".06">'+path('M79 14H125L82 102H26Z',white)+'</g>';
  return `<svg class="room-art" viewBox="0 0 240 120" shape-rendering="crispEdges" role="img" aria-label="${place}. ${activity}. ${details}">${room}${trackId==='writer'||trackId==='show'?'':windowView()}${scene()}${trackId==='show'?'':sceneLight}${shelf}${stage===0?box(19,89)+box(29,99)+box(194,96):''}${extra}${stage>=3?guest+cat:''}${stage===4?festival:''}</svg>`;
}
