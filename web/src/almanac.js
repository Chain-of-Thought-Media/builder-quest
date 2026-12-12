// One cove through the year. All positions are integer design pixels. The
// interactive view and the print use the same artwork at different scales.
function almanacScene(season, landmark, light, visitor, layers){
  const canvas=document.createElement('canvas');
  canvas.width=216; canvas.height=148;
  let ctx=canvas.getContext('2d');
  // Animated parts share the scene's pixel grid. For prints we simply paint
  // each part at rest into the same canvas, without scaling or animation.
  function sprite(name,paint){
    if(!layers){ paint(); return; }
    const layer=canvas.cloneNode();
    layer.className='alm-'+name;
    const base=ctx;
    ctx=layer.getContext('2d');
    paint();
    ctx=base;
    layers.push(layer);
  }
  let seed=147;
  const random=()=> (seed=seed*16807%2147483647)/2147483647;
  const int=n=>Math.floor(random()*n);
  const pick=items=>items[int(items.length)];
  const palette=text=>text.split(' ').map(c=>'#'+c);
  function box(x,y,w,h,color){
    ctx.fillStyle=color;
    ctx.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));
  }
  function oval(x,y,w,h,color){
    for(let j=-h;j<=h;j++){
      const d=Math.round(w*Math.sqrt(1-(j/h)**2));
      box(x-d,y+j,2*d+1,1,color);
    }
  }
  function line(x,y,x2,y2,color,width=1){
    const n=Math.max(1,Math.abs(x2-x),Math.abs(y2-y));
    for(let i=0;i<=n;i++) box(x+(x2-x)*i/n,y+(y2-y)*i/n,width,width,color);
  }
  function fill(points,color){
    const ys=points.map(p=>p[1]);
    for(let y=Math.floor(Math.min(...ys));y<=Math.ceil(Math.max(...ys));y++){
      const crosses=[];
      for(let k=0;k<points.length;k++){
        const [x1,y1]=points[k], [x2,y2]=points[(k+1)%points.length];
        if((y1<=y && y2>y)||(y2<=y && y1>y)) crosses.push(Math.round(x1+(x2-x1)*(y-y1)/(y2-y1)));
      }
      crosses.sort((a,b)=>a-b);
      for(let j=0;j<crosses.length;j+=2) box(crosses[j],y,1+crosses[j+1]-crosses[j],1,color);
    }
  }
  function glow(x,y,r,color){
    const g=ctx.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,color); g.addColorStop(1,color.slice(0,7)+'00');
    box(x-r,y-r,r*2,r*2,g);
  }
  function gradient(y,h,colors){
    const g=ctx.createLinearGradient(0,y,0,y+h);
    colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c));
    box(0,y,216,h,g);
  }
  function spark(x,y,color){
    box(x-1,y,3,1,color); box(x,y-2,1,5,color);
  }

  const winter=season===3;
  const hour=light===0?season:light===1?1:3;
  const night=hour===3;
  const ink='#291f39', white='#fff9da', gold='#ffcf59';
  const sky=palette([
    '6484de f9b2bb ffe4b8 f79594 ffc8ab fffad6',
    '2c86d4 78d8f4 ffefb9 74bfeb d6f5ff fffff3',
    '643986 ef6872 ffcc75 c14d71 ff8a65 ffe589',
    '090e3d 223781 a363b5 263273 44428d 7854ae'
  ][hour]);
  const crag=palette([
    '6668a8 8684c8 eba3bb cae0f1 fff8ea 945d93 614978 40385d',
    '4583b7 5fa8cf 88c9d7 bde8fb fffdf4 42839a 286677 1b5660',
    '704279 8b4670 e37861 f29376 ffd798 944163 653457 472847',
    '191e56 2e3687 5153a6 6975c3 aecbf6 332b71 242055 141a46'
  ][hour]);
  const river=palette([
    'e18599 9b74b2 455594 353870 ffdc95',
    '3d9ebf 168fb4 12728c 10476f fff89b',
    'dd5a62 9d365a 72335e 422459 ffb664',
    '42468f 2c2d76 162259 15143b 96d7ff'
  ][hour]);

  // Sky, cloud banks and layered alpine horizon.
  gradient(0,83,sky.slice(0,3));
  if(night){
    for(let i=0;i<102;i++){
      const x=int(216),y=int(52);
      if(i%11) box(x,y,1,1,pick([white,'#8291ee','#ffbbce']));
      else spark(x,y,'#e8e6fa');
    }
    for(let x=0;x<216;x++){
      const y=17+Math.cos(x*.076)*6+Math.sin(x*.14)*3,h=14+int(8);
      const g=ctx.createLinearGradient(0,y-h,0,y+5);
      g.addColorStop(0,'#27e1ee00');g.addColorStop(.71,'#21dfcf77');g.addColorStop(1,'#48e1d500');
      box(x,y-h,1,h+5,g);
    }
  }
  const sunY=[37,21,41,27][hour];
  glow(145,sunY,night?30:62,night?'#8cdbff80':'#fff596cf');
  oval(145,sunY,16,16,'#ffedba35');oval(145,sunY,11,11,night?'#fcfff1':'#fffbb3');
  if(night) oval(141,sunY-4,9,10,'#273784');
  seed=66;
  for(const [left,bottom,width] of [[-10,26,54],[27,18,21],[62,11,23],[72,24,21],[116,46,61],[165,20,54],[4,44,56]]){
    const scale=.6+random()*.65;
    for(let x=0;x<width;x++){
      const h=Math.round(Math.sin(x/width*Math.PI)*(3+Math.sin(x*.28)*2+int(2))*scale);
      box(x+left,bottom-h,1,h+1,sky[5]);
      if(h>1) box(x+left,bottom-h+1,1,h,sky[4]);
      if(h>3) box(x+left,bottom-1,1,2,sky[3]);
    }
    box(left+3,bottom+2,width*.45,1,sky[4]);
    box(left+width*.76,bottom+3,5,1,sky[4]);
  }
  seed=302;
  for(const [cx,top,w] of [[38,34,50],[75,40,41],[116,43,40],[102,19,60],[174,36,48],[212,27,42]]){
    let jitter=0;
    for(let x=-w;x<=w;x++){
      jitter=.64*jitter+random()*2-1;
      const peak=Math.max(0,Math.round(Math.abs(x)*(79-top)/w+Math.cos(x*.51)*1.5+jitter));
      for(let y=peak;y<=79-top;y++){
        const face=x/(y+1)+Math.sin(y*.84)*.04+Math.sin(y*2.19)*.05;
        const bright=face*(cx<145?1:-1)>.05;
        const ridge=Math.cos(face*18)+Math.sin(face*24+y*.1);
        const cap=y<9+season%2+ridge*4+(winter?11:0);
        const color=cap ? (bright?4:3) : bright ? (ridge<-.4?1:2) : (ridge>1?1:0);
        box(cx+x,y+top,1,1,crag[color]);
      }
    }
  }
  gradient(36,45,[sky[2]+'00',sky[2]+'93']);
  for(let row=0;row<3;row++){
    const c=crag[5+row];
    for(let x=0;x<216;x++){
      const y=59+row*8+Math.sin(x*.062+row*2)*6+Math.sin(x*.13)*1.3+int(2);
      box(x,y,1,87-y,c);
      const tip=2+int(9);
      if(int(2)) for(let k=0;k<tip;k++) box(x-k*.21,y-tip+k,1+k*.4,1,c);
    }
  }
  for(let i=0;i<12;i++){
    const x=83+int(91), y=79-int(5);
    if(x>119 && x<146) continue;
    box(x,y,6,4,night?'#59528d':'#ffd5a3');
    for(let j=0;j<4;j++) box(x-1+j,y-j,8-2*j,1,night?'#151833':'#aa4d40');
    box(x+2,y+1,2,2,night?gold:crag[6]);
  }
  // The water borrows broken strips of color from the sky and mountains.
  const reflection=document.createElement('canvas');
  reflection.width=216; reflection.height=83;
  reflection.getContext('2d').drawImage(canvas,0,0);
  gradient(83,65,river.slice(0,4));
  for(let y=83;y<148;y++){
    const r=y-83;
    ctx.globalAlpha=.36-r*.003;
    ctx.drawImage(reflection,int(7)-3,82-r,216,1,0,y,216,1);
    ctx.globalAlpha=1;
    for(let j=0;j<14;j++) box(int(216),y,1+int(8),1,pick(river.slice(0,4))+'a4');
    for(let j=0;j<3;j++) box(145+(random()-.5)*(6+r*.74),y,1+int(6),1,river[4]+(int(2)?'ee':'7e'));
  }
  for(let j=0;j<16;j++) box(123+int(33),120+int(28),1+int(3),1,river[4]);
  if(winter){
    gradient(114,34,['#c0e8ff00','#97d7ffba']);
    for(let i=0;i<24;i++){
      const x=112+int(100),y=119+int(30);
      line(x,y,x+int(15),y-2,'#e5faff99');
    }
  }
  if(!night){
    for(const [x,y] of [[157,28],[117,20],[123,16],[125,24]]){
      box(x,y,1,1,ink);box(x-2,y-1,2,1,ink);box(x+1,y-1,2,1,ink);
    }
  }
  // The foliage changes while the tree silhouettes and shoreline stay put.
  seed=243;
  const leaves=palette([
    '4c2848 942e58 cd4a74 f98099 ffadbb ffe3d4',
    '14433b 236044 3a8844 7ab33c afcc43 f8ed74',
    '521c37 942235 d63e26 ed6c25 ffa933 ffee7e',
    '1b2756 244284 4d64a4 7fabe2 bfdfff f5ffff'
  ][season]);
  const grass=palette([
    '27445a 116254 3e9967 79c653 afe75b',
    '143040 134d38 25743a 79ae2b c1d642',
    '442539 813733 a74c24 d67b2e f3b544',
    '2d396c 5262aa 98b8fe cfe3ff f4faff'
  ][season]);
  const wood=palette('41243b 783743 ac5533 d4803e f6af61');
  function fir(x,y,h){
    const needle=winter?leaves:palette('112c40 153944 19534a 22734e 549e5d a6c85c');
    box(x-1,y-h,3,h,wood[0]);
    for(let j=3;j>=0;j--){
      const size=h*(.24+j*.07),top=y-h+j*h*.17;
      for(let k=0;k<size;k++){
        const d=Math.round(k*(.31+j*.09)+random());
        box(x-d,top+k,1+2*d,1,needle[0]);
        if(k<size-2) box(x-d,top+k,1+d+int(2),1,needle[2]);
        if(k<size*.8) box(x-d,top+k,d+int(2),1,needle[winter?5:4]);
      }
    }
  }
  for(let x=0;x<110;x+=4+int(6)) fir(x,87+int(5),15+int(31));
  for(let x=167;x<230;x+=5+int(7)) fir(x,84+int(6),18+int(26));
  function bank(y,right){
    const a=y-84;
    return right ? 175+Math.sin(a*.11)*4+Math.sin(a*.23)*3+22*Math.sin(a*.052)+int(2)
      : 91+a*.97+Math.sin(a*.14)*8+int(2);
  }
  const banks=[];
  for(let y=84;y<148;y++){
    const left=bank(y,false),right=bank(y,true);
    banks.push(left);
    box(0,y,left+5,1,ink); box(right-5,y,221-right,1,ink);
    box(0,y,left+3,1,grass[1]); box(right-3,y,219-right,1,grass[1]);
    box(0,y,left,1,grass[3]); box(right,y,216-right,1,grass[3]);
    for(let k=0;k<22;k++){
      const x=int(216);
      if(x<left-5 || x>right+4) box(x,y,1+int(4),1,grass[1+int(4)]);
    }
  }
  // A meandering footpath down to the water.
  const trail=winter?palette('6c7fa8 9cb8d9 c4e5ed f3fdff'):palette('92533a d98341 fabd67 ffee9e');
  for(let y=95;y<148;y++){
    const d=y-95, x=56+Math.sin(d*.097)*7+d*.55, w=5+d*.32;
    box(x-w-2,y,w*2+4,1,trail[0]);
    box(x-w,y,w*2,1,trail[1]);box(x-w+2,y,w*2-4,1,trail[2]);
    for(let j=0;j<2;j++) box(x+int(w*1.7)-w*.9,y,2+int(4),1,trail[1+int(3)]);
  }
  function fence(x,y,n){
    box(x,y-7,n*9,3,wood[1]);box(x,y-7,n*9,1,winter?white:wood[4]);
    for(let i=0;i<=n;i++){
      box(x+9*i,y-10,3,12,wood[0]);box(x+9*i,y-10,2,11,wood[2]);
      box(x+9*i-1,y-11,5,2,winter?white:wood[4]);
    }
  }
  fence(2,105,4);fence(79,101,3);
  // A rough-board fishing jetty. The visitor perches on its last planks.
  for(let x=90;x<161;x++){
    const y=113+Math.floor((x-90)/10);
    if(x%13===0){
      box(x,y-8,4,15,wood[0]);box(x,y-8,2,14,wood[2]);box(x-1,y-9,6,2,wood[4]);
    }
    box(x,y-9,1,10,wood[0]);
    if(x%5) box(x,y-9,1,7,winter?pick(leaves.slice(3)):pick(wood.slice(2)));
    box(x,y-3,1,1,winter?white:wood[4]);
  }
  // Dappled branches. Clusters build outward from the trunk toward the sun.
  function crown(cx,cy,size){
    for(let j=0;j<12;j++){
      const x=cx+int(size*1.7)-size*.8,y=cy+int(size*1.4)-size*.9;
      const rad=Math.round(size*(.35+random()*.4));
      for(let dy=-rad;dy<=rad;dy++){
        const span=Math.round(Math.sqrt(rad*rad-dy*dy));
        box(x-span,y+dy,span*2+1,1,leaves[0]);
        for(let dx=-span;dx<span;dx+=2){
          const shade=Math.max(1,Math.min(5,Math.floor(2.9+random()*1.8-(dx*.6+dy*2.6)/rad)));
          box(x+dx,y+dy,2,1,leaves[shade]);
        }
      }
    }
  }
  function tree(x,base,height,dir){
    const branches=[[0,.94],[.25,.85],[-.16,.76],[.31,.66],[.14,.57]];
    const bark=wood[0];
    for(let j=0;j<height;j++){
      const left=x+Math.sin(j*.11)*3;
      const w=Math.round(3+(height-j)*.06);
      box(left-w,base-j,2*w+1,1,bark);
      box(left-w+1,base-j,w*.64,1,wood[1]);
      if(int(4)) box(left-w+1,base-j,2,1,wood[2]);
    }
    for(const [dx,dy] of branches){
      const ux=x+height*dir*dx,vy=base-height*dy;
      line(x,base-height*(dy-.28),ux,vy,bark,4);
      line(x-2,base-height*(dy-.28),ux-1,vy,wood[2],2);
      line(ux,vy,ux+dir*9,vy-14,bark,2);
      line(ux,vy,ux-dir*8,vy-10,bark,2);
    }
    for(const [dx,dy] of branches) crown(x+height*dir*dx,base-height*dy-8,Math.round(height*(winter ? .105 : .174)));
    for(let i=0;i<220;i++){
      const [dx,dy]=pick(branches);
      const lx=x+height*dir*dx+(random()-.5)*height*.36;
      const ly=base-height*dy-14+(random()-.5)*height*.36;
      box(lx,ly,1+int(2),1,pick(leaves.slice(1)));
    }
    for(const sign of [-1,1]) line(x,base-6,x+10*sign,base+2,bark,3);
  }
  tree(5,96,74,1);
  tree(208,112,106,-1);
  const roof=palette(['462036 932842 ce3740 f77343 ffcc65','312141 1d4367 197b81 3cb997 beec87','35214f 403276 6052aa 867fd9 ccceff'][landmark]);
  const stone=palette('433453 806171 b98165 e7b184 fff1b9');
  const lamps=[];
  function windowPane(x,y,w,h){
    box(x-2,y-1,w+4,h+3,ink); box(x-1,y,w+2,h,wood[1]);
    box(x,y,w,h,night?'#ff921f':'#367590');
    box(x+1,y+1,w-2,h-3,night?'#ffc43f':'#72c9d2');
    box(x+1,y+1,2,h-3,night?white:'#acf3eb');
    box(x+w*.5,y,1,h,ink);box(x,y+h*.45,w,1,ink);
    box(x-2,y+h+1,w+4,1,wood[4]);
    lamps.push([x+w*.5,y+h*.5]);
  }
  function door(x,y){
    box(x-6,y-17,13,17,ink); box(x-5,y-16,11,16,wood[1]);
    for(let i=0;i<3;i++) box(x-4+i*3,y-15,2,14,wood[3]);
    box(x+1,y-8,4,3,ink);box(x+2,y-8,2,2,gold);
    box(x-8,y,17,3,stone[0]);box(x-8,y,17,1,stone[4]);
    box(x-10,y+3,21,2,stone[1]);box(x-10,y+3,21,1,stone[3]);
    oval(x,y-12,3,3,wood[0]);oval(x,y-12,2,2,gold);
  }
  function shingles(cx,y,w,h){
    for(let i=0;i<=h;i++){
      const width=Math.round(w*(i/h)**1.32);
      box(cx-width-2,y+i,2*width+5,1,ink);
      if(i===h || !width) continue;
      box(cx-width,y+i,width,1,roof[i%5?3:1]);
      box(cx,y+i,width+1,1,roof[i%5?2:1]);
      for(let k=0;k<width/2;k++) box(cx-width+int(width*2),y+i,1,1,pick(roof.slice(1,4)));
      if(winter && i%7<3) box(cx-width,y+i,width*2+1,1,i%7===2?'#a4c4ee':'#f4faff');
    }
    box(cx-w,y+h-1,w*2+1,2,wood[0]);
    box(cx-w,y+h-2,w*2+1,1,winter?white:wood[4]);
    if(winter) for(let i=0;i<2*w;i+=3) box(cx-w+i,y+h-2,2,1+int(4),'#deedff');
  }
  function bricks(x,y,w,h){
    box(x,y,w,h,ink);
    for(let j=1;j<h-1;j+=4) for(let k=1;k<w-1;k+=6){
      box(x+k,y+j,Math.min(5,w-1-k),Math.min(3,h-1-j),stone[int(2)+1]);
    }
  }
  seed=420;
  oval(57,99,40,5,'#31203785');
  if(landmark===0){
    // A split-gabled cottage with a smoking chimney and flower boxes.
    sprite('smoke',()=>{
      for(let i=0;i<7;i++){
        const x=76+Math.sin(i*.97)*3+i,y=33-i*4;
        oval(x,y,3+int(3),3+int(3),'#fff1e44a');
      }
    });
    bricks(71,34,10,31);
    box(69,33,14,5,ink);box(70,34,12,2,winter?white:wood[3]);
    box(27,58,62,41,ink);box(29,60,58,36,stone[3]);
    bricks(27,92,62,7);
    for(let i=0;i<25;i++){
      const x=35-Math.floor(i*.64),w=44+2*Math.floor(i*.64);
      box(x,43+i,w,1,ink);
      if(i) box(x+2,43+i,w-4,1,roof[i%5===4?1:2]);
      if(i%5===1) box(x+2,43+i,w-4,1,roof[3]);
      if(winter && i%6<2) box(x+1,43+i,w-2,1,white);
      for(let k=0;k<w;k+=6) if(k<w-2) box(x+2+k,43+i,1,1,roof[1]);
    }
    box(19,67,75,3,ink);box(20,67,73,1,winter?white:wood[3]);
    for(let j=0;j<24;j++) box(43-j*.95,49+j,1+j*1.9,1,stone[4]);
    box(25,71,36,21,stone[4]);
    for(const x of [26,59,85]) box(x,69,3,29,wood[1]);
    box(25,76,37,2,wood[1]);box(42,52,3,25,wood[1]);
    for(const dir of [-1,1]){
      line(43,44,43+23*dir,71,ink,5);
      line(44,45,44+23*dir,72,wood[3],3);
      line(44,45,44+23*dir,72,winter?white:wood[4]);
    }
    box(65,54,17,12,ink);box(66,55,15,10,stone[4]);
    for(let i=0;i<3;i++) line(64+i,54,73,46+i,i===1?wood[4]:ink);
    for(let i=0;i<3;i++) line(73,46+i,82-i,54,i===1?wood[4]:ink);
    windowPane(69,55,8,8);
    windowPane(40,61,8,10);windowPane(31,80,8,9);windowPane(68,75,11,13);
    for(const x of [36,73]){
      box(x-8,88,16,5,wood[1]);box(x-8,88,16,1,wood[4]);
      for(let j=-6;j<8;j++){
        box(x+j,87-int(2),1,2,winter?white:grass[1]);
        if(!winter && int(2)) box(x+j,86-int(3),2,2,pick([white,leaves[4],'#ee4052']));
      }
    }
    door(50,97);
    if(!winter){
      for(let j=0;j<41;j++){
        const x=25+int(7),y=71+int(16);
        box(x,y,1+int(2),2,grass[1+int(3)]);
        if(j%5===0) box(x,y,2,2,season===1?'#ff5a4d':white);
      }
    }
  }else if(landmark===1){
    // A flour mill with weathered masonry and four cloth sails.
    for(let j=0;j<58;j++){
      const w=11+Math.floor(j*.19);
      box(57-w,42+j,2*w+1,1,ink);
      box(59-w,42+j,w,1,stone[4]);box(59,42+j,w-3,1,stone[3]);
      if(j%4===1) for(let k=0;k<4;k++) box(60-w+int(2*w-7),42+j,2+int(3),1,stone[2]);
    }
    shingles(57,23,19,23);
    windowPane(53,61,8,10);
    box(35,76,45,4,wood[0]);box(36,76,43,2,wood[3]);
    for(let j=-1;j<=1;j+=2) line(57+20*j,77,57+14*j,84,wood[1],2);
    door(57,97);
    sprite('sails',()=>{
      for(let i=0;i<4;i++){
        const a=i*Math.PI/2-.61,cs=Math.cos(a),sn=Math.sin(a);
        const blade=(r,d)=>[58+cs*r-sn*d,48+sn*r+cs*d];
        fill([blade(8,0),blade(39,0),blade(39,9),blade(8,9)],ink);
        fill([blade(10,1),blade(37,1),blade(37,7),blade(10,7)],white);
        for(let j=12;j<37;j+=6) line(...blade(j,1),...blade(j,7),wood[3]);
        line(57,47,57+39*cs,47+39*sn,ink,3);
        line(57,47,57+39*cs,47+39*sn,wood[3]);
      }
      oval(58,48,5,5,ink);oval(58,48,3,3,gold);
    });
  }else{
    // A brass observatory. Its telescope follows the bright sky over the lake.
    bricks(26,70,62,30);
    windowPane(30,78,8,12);windowPane(75,78,8,12);
    bricks(39,49,36,51);
    box(41,52,32,39,stone[3]);
    for(const x of [44,55,66]) windowPane(x,59,5,12);
    box(35,74,44,4,ink);box(36,74,42,2,wood[4]);
    for(let i=24;i>=0;i--){
      const w=Math.round(Math.sqrt(24*24-i*i));
      box(56-w,52-i,2*w+3,1,ink);
      box(58-w,52-i,Math.max(0,2*w-1),1,roof[2]);
      for(let j=-1;j<=1;j++) box(57+Math.round(w*j*.63),52-i,2,1,wood[4]);
      if(winter && i>18) box(57-w,52-i,2*w+1,1,white);
    }
    box(31,51,53,4,ink);box(32,52,51,1,gold);
    line(63,37,89,12,ink,10);line(64,38,90,13,wood[3],7);
    line(64,38,90,13,gold,3);
    for(let i=0;i<3;i++) line(69+i*10,32-i*10,76+i*10,39-i*10,ink,3);
    line(87,12,98,23,ink,4);line(90,13,99,22,'#6ee9e4',2);
    sprite('lens',()=>spark(94,14,white));
    door(57,97);
  }
  // Ground the landmark in climbing greens and tiny garden stones.
  seed=383;
  for(const [x,y] of [[20,101],[26,99],[33,101],[81,98],[87,101],[94,99]]){
    oval(x,y,5,4,grass[0]);
    oval(x-1,y-1,4,3,grass[1]);
    for(let i=0;i<15;i++) box(x-3+int(7),y-int(5),2,1,grass[1+int(4)]);
    if(winter) box(x-3,y-4,7,2,white);
    else box(x-1,y-3,2,2,pick([gold,white,'#fb3b48']));
  }
  // The foreground garden and its distinct seasonal keepsakes.
  function bloom(x,y,color,size){
    box(x,y-2*size,1,2*size+3,grass[0]);
    box(x-size,y-size,2*size+1,Math.max(1,size),color);
    box(x,y-2*size,1,2*size+1,color);
    box(x,y-size,1,1,gold);
  }
  seed=456;
  for(let i=0;i<160;i++){
    const x=int(216),y=115+int(34);
    if(!(x<49 || x>187 || (x>100 && x<banks[y-84]-6 && y>125))) continue;
    const h=2+int(8);
    if(winter){
      oval(x,y,4,2,pick(grass.slice(2)));
    }else{
      line(x,y,x-2+int(5),y-h,grass[int(3)]);
      if(!int(3)) bloom(x,y-h,pick([white,leaves[4],gold]),1+int(2));
    }
  }
  for(const [x,y] of [[11,128],[33,116],[28,142],[201,145],[192,123]]){
    if(winter){
      if(x===33){
        oval(x,y+5,8,8,ink);oval(x,y+5,7,7,white);oval(x,y-5,5,5,white);
        box(x-2,y-6,1,2,ink);box(x+2,y-6,1,2,ink);
        box(x,y-3,5,1,'#f66725');box(x-6,y,12,2,'#f03d47');
        box(x-6,y-11,13,2,ink);box(x-4,y-17,9,6,ink);
      }else fir(x,y+14,25+int(10));
    }else if(season===2){
      oval(x,y+3,10,5,wood[1]);
      oval(x,y,9,6,ink);oval(x,y,8,5,'#b32616');
      for(let k=-1;k<2;k++) oval(x+4*k,y-1,2,5,'#ff9419');
      box(x-5,y-3,2,1,gold);box(x-1,y-4,2,1,gold);box(x+3,y-3,2,1,gold);
      box(x-1,y-8,2,4,grass[0]);box(x+1,y-9,3,2,grass[1]);
    }else if(season===1){
      box(x,y-14,2,21,grass[0]);oval(x-2,y-6,3,2,grass[1]);
      oval(x,y-14,6,6,'#f09724');oval(x,y-15,5,5,'#ffdc32');
      oval(x,y-14,3,3,wood[0]);box(x-2,y-16,2,2,wood[3]);
    }else{
      for(let j=0;j<4;j++) bloom(x-5+int(10),y+int(9),pick([white,'#ff7ea0','#ff4c73']),2);
    }
  }
  // Color grade the hillside, then light the windows and hanging lanterns.
  if(night || hour===2){
    gradient(28,120,night?['#22216400','#160b524c','#10134a3e']:['#f9584100','#ff76261f','#58185445']);
  }
  if(night){
    for(const [x,y] of lamps) glow(x,y,15,'#ff9c3a7a');
    for(const [x,y] of [[181,60],[197,72],[18,70],[101,88],[156,102]]){
      if(x===156) line(x,y,x,113,ink,2);
      else line(x,y-12,x,y,ink);
      box(x-3,y-2,7,9,ink);
      box(x-2,y,5,5,'#ff7c2b');box(x-1,y,3,4,white);
      glow(x,y+2,15,'#ffbc5270');
    }
  }
  // A little companion sits above the lake. The three silhouettes read even
  // at phone widths, where each design pixel is just one CSS pixel.
  const fur=['#ee6427','#e7dcbe','#494054'][visitor],highlight=['#ffbc65',white,'#907692'][visitor];
  ctx.save(); ctx.translate(-6,0);
  oval(137,112,15,3,'#24172f93');
  if(visitor===1){
    for(const x of [134,141]){
      oval(x,87,3,8,ink);oval(x,87,2,7,fur);box(x,82,1,8,'#ec858f');
    }
  }else{
    for(const x of [132,142]) for(let j=0;j<9;j++){
      const left=x-Math.floor(j*.45);
      box(left,83+j,j+1,1,ink);
      if(j>1) box(left+1,83+j,j-1,1,fur);
      if(j>3) box(left+2,83+j,j-3,1,'#f39a95');
    }
  }
  oval(136,105,7,8,ink);oval(136,105,6,7,fur);
  oval(139,105,3,6,white);
  if(visitor===0){
    oval(126,108,10,5,ink);oval(126,108,9,4,fur);
    box(121,105,6,1,highlight);
    box(117,106,4,4,white);box(120,105,2,6,white);
  }else if(visitor===1){
    oval(129,110,4,4,ink);oval(129,110,3,3,white);
  }else{
    line(131,110,123,109,ink,4);line(123,109,119,103,ink,4);
    line(131,111,124,110,fur,2);line(124,110,120,104,fur,2);
    box(119,102,4,4,white);
  }
  oval(138,95,9,7,ink);oval(138,95,8,6,fur);
  box(135,90,6,1,highlight);
  oval(142,98,5,2,white);box(144,96,3,2,ink);
  if(visitor===2){
    box(130,96,5,1,white);box(131,98,4,1,white);
    box(136,89,1,3,'#302635');box(138,89,1,2,'#302635');
  }
  for(const x of [136,142]) box(x,93,2,3,visitor===2?gold:ink);
  box(132,101,11,2,visitor===0?'#176478':'#e84253');
  box(141,103,3,4,visitor===0?'#1f8794':'#e84253');

  ctx.restore();
  if(night) glow(146,107,14,'#ffbb4a42');
  if(season===0){
    sprite('butterflies',()=>{
      for(const [x,y] of [[114,65],[104,55],[38,122],[186,88]]){
        box(x-3,y-2,3,3,'#f93867');box(x+1,y-2,3,3,'#ffb0af');
        box(x,y,1,3,ink); box(x-1,y-1,1,1,white);
      }
    });
  }
  if(season===1){
    // A paper kite and three bows on its tail.
    sprite('kite',()=>{
      line(130,52,123,60,white); line(123,60,125,68,white); line(125,68,121,73,white);
      fill([[128,39],[134,44],[130,53],[124,45]],ink);
      fill([[128,40],[133,44],[130,51],[125,45]],'#ff5737');
      fill([[128,40],[129,45],[133,44]],gold);
      line(128,40,130,51,white);line(125,45,133,44,white);
      for(const [x,y] of [[126,56],[123,62],[125,68]]) box(x-1,y,4,2,'#ff4548');
    });
  }
  const speck=['#ffd2ec','#fff896','#ffb728','#f0faff'][season];
  for(let i=0;i<(winter?93:42);i++){
    const x=int(216),y=int(148);
    if(x>105 && x<150 && y>81 && y<114) continue;
    if(night && !winter && i%6===0) glow(x,y,5,'#ffbd5b85');
    box(x,y,winter || season===1?1:2,1,speck);
    if(season===2) box(x+1,y+1,1,1,'#ff6a20');
  }
  if(winter){
    for(let i=0;i<60;i++) box(int(216),int(145),1,1,white);
  }
  if(layers){
    sprite('blink',()=>{
      for(const x of [130,136]){
        box(x,93,2,3,fur);box(x,95,2,1,ink);
      }
    });
    sprite('glints',()=>{
      for(const [x,y] of [[146,89],[164,102],[155,132],[180,114],[149,126]]){
        box(x-3,y,7,1,river[4]);spark(x,y,white);
      }
    });
  }
  return canvas;
}

// A single 8 × 10 inch page at 300 pixels/inch. Only the user's title and
// eight favorites are set in type. Their proof and game identity stay off paper.
const almanacSeasons=['Spring','Summer','Autumn','Winter'];
const almanacTitleDefault='A year of little joys';
function paintAlmanac(page,design,views,preview=false){
  const scale=preview ? .4 : 1;
  page.width=2400*scale; page.height=3000*scale;
  const ctx=page.getContext('2d');
  ctx.scale(scale,scale);
  ctx.imageSmoothingEnabled=false;
  ctx.textBaseline='middle'; ctx.textAlign='center';
  const paper='#fff9e9',ink='#27213a',ochre='#b67639';
  const colors=[
    ['#863051','#ffe7e9','#ef688e'], ['#15584c','#e2f6da','#55ae68'],
    ['#8a381d','#ffebce','#e9782b'], ['#353980','#e4ecff','#748dde']
  ];
  function rect(x,y,w,h,c){
    ctx.fillStyle=c; ctx.fillRect(x,y,w,h);
  }
  function jewel(x,y,r,c){
    rect(x-r,y-r*.28,r*2,r*.56,c); rect(x-r*.28,y-r,r*.56,r*2,c);
    rect(x-r*.6,y-r*.6,r*1.2,r*1.2,c);
  }
  function title(text,x,y,max,size,color){
    ctx.fillStyle=color;
    for(let s=size;s>=48;s-=4){
      ctx.font='700 '+s+'px "Pixelify Sans", monospace';
      if(ctx.measureText(text).width<=max) break;
    }
    ctx.fillText(text,x,y,max);
  }
  // Balance long lines at a word boundary. For long unbroken words or CJK
  // script, fall back to grapheme clusters, preserving emoji where supported.
  function favorite(text,x,y,c){
    if(!text){
      for(let i=-420;i<420;i+=20) rect(x+i,y+22,8,4,c+'80');
      return;
    }
    ctx.fillStyle=ink;
    ctx.font='550 48px Inter, sans-serif';
    if(ctx.measureText(text).width<=940){ctx.fillText(text,x,y);return}
    const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter(undefined,{granularity:'grapheme'}):null;
    const chars=segmenter ? Array.from(segmenter.segment(text),s=>s.segment) : Array.from(text);
    let lines=[text], best=Infinity;
    for(let i=1;i<chars.length;i++){
      const a=chars.slice(0,i).join('').trim(), b=chars.slice(i).join('').trim();
      const size=Math.max(ctx.measureText(a).width,ctx.measureText(b).width);
      const cost=size+(chars[i]===' ' || chars[i-1]===' ' ? 0 : 320);
      if(cost<best){lines=[a,b];best=cost}
    }
    const widest=Math.max(...lines.map(s=>ctx.measureText(s).width));
    const size=Math.min(48,Math.floor(48*940/widest));
    ctx.font='550 '+size+'px Inter, sans-serif';
    lines.forEach((s,i)=>ctx.fillText(s,x,y+(i-.5)*size*1.22,940));
  }
  rect(0,0,2400,3000,paper);
  for(let edge=0;edge<2;edge++){
    const inset=42+edge*15,w=2400-inset*2,h=3000-inset*2;
    const weight=edge?3:7, c=edge?ochre:ink;
    rect(inset,inset,w,weight,c);rect(inset,inset+h,w,weight,c);
    rect(inset,inset,weight,h,c);rect(inset+w,inset,weight,h,c);
  }
  const ornaments=(x,y)=>{
    jewel(x,y,34,ink);jewel(x,y,26,ochre);jewel(x,y,12,paper);
  };
  for(const x of [48,2352]) for(const y of [48,2952]) ornaments(x,y);
  rect(118,144,670,4,ochre);rect(1612,144,670,4,ochre);
  for(let i=0;i<4;i++){
    jewel(682+i*40,146,17,colors[i][2]); jewel(1598+i*40,146,17,colors[i][2]);
  }
  ctx.font='700 38px Inter, sans-serif';
  ctx.fillStyle=ink;ctx.fillText('S E A S O N A L    A L M A N A C',1200,146);
  title(design.title || almanacTitleDefault,1200,233,2080,124,ink);
  for(let i=0;i<4;i++){
    const [accent,tint,petal]=colors[i];
    const x=96+i%2*1128,y=336+Math.floor(i/2)*1290,cx=x+540;
    rect(x-9,y-9,1098,1254,ink);
    rect(x,y,1080,1236,tint);
    ctx.drawImage(views[i],x,y,1080,740);
    rect(x,y+740,1080,8,ink);
    title(almanacSeasons[i],cx,y+828,630,98,accent);
    for(const dir of [-1,1]){
      const u=cx+dir*288;
      rect(dir===1?u+44:u-175,y+827,131,5,accent);
      jewel(u,y+830,30,accent);jewel(u,y+830,18,petal);jewel(u,y+830,8,paper);
    }
    rect(x+68,y+904,944,4,accent);
    for(let u=x+85;u<x+1000;u+=18) rect(u,y+1068,8,3,accent+'85');
    favorite(design.favorites[i*2],cx,y+986,accent);
    favorite(design.favorites[i*2+1],cx,y+1149,accent);
  }
  rect(111,2905,1004,3,ochre);rect(1285,2905,1004,3,ochre);
  jewel(1144,2907,11,ochre);ornaments(1200,2907);jewel(1256,2907,11,ochre);
}

// The only link to evidence is the explicit Add to my work action. The
// printable page can also be saved blank, to be filled in with a pen.
function wireAlmanac(ev){
  if(S.sample) return;
  const settings=[
    ['landmark','Landmark',['Cottage','Windmill','Observatory']],
    ['light','Light',['Seasonal','Daylight','Moonlight']],
    ['visitor','Companion',['Fox','Rabbit','Cat']]
  ];
  const hints=[
    'The first crocus','Walking after rain','Peaches from the market','Reading on the dock',
    'Baking pumpkin bread','Crunchy leaves','My favorite scarf','Watching the first snow'
  ];
  const clean=s=>s.trim().replace(/\s+/g,' ');
  const blank=()=>({title:'',favorites:Array(8).fill(''),landmark:0,light:0,visitor:0});
  const full=d=>d.favorites.every(s=>s && s.length<=48) && d.title.length<=40;
  function describe(d){
    const lines=['Seasonal almanac'+(d.title?' — '+d.title:'')];
    almanacSeasons.forEach((season,i)=>lines.push('',season,'• '+d.favorites[i*2],'• '+d.favorites[i*2+1]));
    lines.push('','Illustration — '+settings.map(([key,,options])=>options[d[key]]).join(' · '));
    return lines.join('\n');
  }
  // Recognize only this exact format. If the player has added a note about
  // sharing or printing underneath, preserve it separately from the artwork.
  function restore(text){
    const rows=text.split('\n');
    if(rows.length<19) return null;
    const d=blank(), style=rows[18].slice('Illustration — '.length).split(' · ');
    d.title=clean(rows[0].slice('Seasonal almanac — '.length));
    for(const [i,[key,,values]] of settings.entries()){
      d[key]=values.indexOf(style[i]);
      if(d[key]===-1) return null;
    }
    d.favorites=d.favorites.map((_,i)=>clean(rows[3+Math.floor(i/2)*4+i%2].slice(2)));
    if(!full(d)) return null;
    const header=describe(d);
    if(text!==header && !text.startsWith(header+'\n')) return null;
    return {design:d,suffix:text.slice(header.length)};
  }
  const original=restore(ev.value);
  if(ev.readOnly && !original) return;
  const studio=document.createElement('details');
  studio.id='almanacStudio';
  studio.open=!!original || !ev.value.trim();
  function choices([key,name,options]){
    return `<fieldset><legend>${name}</legend><div>${options.map((label,i)=>`
      <label><input type="radio" name="almanac-${key}" value="${i}"><span>${label}</span></label>`).join('')}</div></fieldset>`;
  }
  const controls=ev.readOnly?'':`
    <div class="alm-head">
      <span id="almanacCount" class="note" role="status"></span>
      <button type="button" class="btn link" id="almanacPreview" aria-controls="almanacSheet" aria-expanded="false">Preview page</button>
    </div>
    <div id="almanacEditor">
      <div class="alm-seasons" role="group" aria-label="Choose a season">
        ${almanacSeasons.map((s,i)=>`<button type="button" data-season="${i}">${s}<span aria-hidden="true"><i></i><i></i></span></button>`).join('')}
      </div>
      <div class="alm-spread">
        <div class="alm-window">
          <div id="almanacScene"></div>
          <div class="alm-layers" aria-hidden="true"></div>
          <div class="alm-motes" aria-hidden="true">${Array.from({length:12},(_,i)=>`<i style="left:${(i*37+5)%97}%;animation-delay:-${(i*.78).toFixed(2)}s;animation-duration:${6+i%5}s"></i>`).join('')}</div>
        </div>
        <div class="alm-entry">
          ${almanacSeasons.map((s,i)=>`<div class="alm-pair">${[0,1].map(k=>`
            <label class="f">${s} favorite ${k+1}
              <input type="text" dir="auto" id="almanac${s}${k+1}" maxlength="48" placeholder="${hints[i*2+k]}" autocomplete="off">
            </label>`).join('')}</div>`).join('')}
          <button class="pick" type="button" id="almanacNext"></button>
        </div>
      </div>
      <div class="alm-style">${settings.map(choices).join('')}</div>
      <label class="f">Print title (optional)
        <input type="text" dir="auto" id="almanacTitle" autocomplete="off" maxlength="40" placeholder="${almanacTitleDefault}">
      </label>
    </div>`;
  studio.innerHTML=`<summary>${ev.readOnly?'Your four seasons':'Illustrate your year'}</summary>
    <div class="alm-content">
      ${controls}
      <canvas id="almanacSheet" role="img"></canvas>
      <div class="row alm-exports">
        <button type="button" id="almanacSave" class="btn tc" data-export>Save print PNG</button>
        <p class="note">2400 × 3000 px · Fits 8 × 10 in</p>
      </div>
      <p class="note" id="almanacStatus" role="status"></p>
      ${ev.readOnly?'':`<div class="alm-insert">
        <p class="note" id="almanacDraft" role="status"></p>
        <div class="row">
          <button type="button" class="btn" id="insertAlmanac">Add to my work</button>
          <button type="button" class="btn link" id="keepAlmanac" hidden>Keep my work</button>
        </div>
      </div>`}
    </div>`;
  ev.closest('label').before(studio);
  const find=q=>studio.querySelector(q);
  const sheet=find('#almanacSheet'), save=find('#almanacSave'), status=find('#almanacStatus');
  const preview=find('#almanacPreview'), editor=find('#almanacEditor'), next=find('#almanacNext');
  const insert=find('#insertAlmanac'), keep=find('#keepAlmanac'), draft=find('#almanacDraft');
  const inputs=[...studio.querySelectorAll('.alm-pair input')], pairs=studio.querySelectorAll('.alm-pair');
  const tabs=studio.querySelectorAll('[data-season]'), heading=find('#almanacTitle');
  let design=original?.design || blank(), active=0, views=[], revision=0, replacing=null;
  let sheetRevision=-1;
  function scene(i,layers){
    if(!layers && views[i]) return views[i];
    const {landmark,light,visitor}=design;
    const image=almanacScene(i,landmark,light,visitor,layers);
    const time=light===0?['sunrise','midday','sunset','night'][i]:light===1?'midday':'night';
    const animal=settings[2][2][visitor].toLowerCase(), house=settings[0][2][landmark].toLowerCase();
    image.setAttribute('role','img');
    image.setAttribute('aria-label',almanacSeasons[i]+' at '+time+', a '+animal+' on the dock beside '+(landmark===2?'an ':'a ')+house+'.');
    if(!layers) views[i]=image;
    return image;
  }
  function drawSheet(){
    if(sheetRevision===revision) return;
    const images=almanacSeasons.map((_,i)=>scene(i));
    paintAlmanac(sheet,design,images,true);
    const alt=images.map((image,i)=>[image.getAttribute('aria-label'),...design.favorites.slice(i*2,i*2+2)].join(' '));
    sheet.setAttribute('aria-label',[design.title || almanacTitleDefault,...alt].join(' '));
    sheetRevision=revision;
  }
  function choose(i){
    active=i;
    tabs.forEach((tab,k)=>{
      tab.setAttribute('aria-pressed',String(i===k));
      pairs[k].hidden=i!==k;
    });
    const sky=find('.alm-window');
    sky.dataset.season=i;
    const layers=[];
    find('#almanacScene').replaceChildren(scene(i,layers));
    find('.alm-layers').replaceChildren(...layers);
    next.textContent=i<3?almanacSeasons[i+1]+' →':'Preview year →';
  }
  function flip(){
    if(!editor.hidden) drawSheet();
    editor.hidden=!editor.hidden;
    studio.toggleAttribute('data-preview',editor.hidden);
    preview.textContent=editor.hidden?'Edit seasons':'Preview page';
    preview.setAttribute('aria-expanded',String(editor.hidden));
    preview.focus({preventScroll:true});
    studio.scrollIntoView({behavior:'instant',block:'start'});
  }
  function linkState(){
    if(!insert) return;
    replacing=null;
    keep.hidden=true;
    const text=full(design)?describe(design):'';
    const linked=!!text && (ev.value.trimEnd()===text || ev.value.startsWith(text+'\n'));
    studio.toggleAttribute('data-linked',linked);
    if(linked) drawSheet();
    insert.disabled=!text || linked;
    insert.textContent=linked?'Added to my work':'Add to my work';
    const hint=linked?'After you print or share your page, add where it went below. That note stays off the print.':
      !text?'Finish all eight favorites to add them to your work. Until then, these fields are temporary.':
      'Add your almanac to the work below to keep editing later. Printing or sharing is a separate step.';
    if(draft.textContent!==hint) draft.textContent=hint;
  }
  function update(){
    revision++;
    find('.pin-print')?.remove();
    const tip=full(design)?'Only your title, artwork and favorites go on the print.':'Empty lines on the print are for writing by hand.';
    if(status.textContent!==tip) status.textContent=tip;
    const count=design.favorites.filter(Boolean).length;
    const label=count+' of 8 favorites';
    if(find('#almanacCount').textContent!==label) find('#almanacCount').textContent=label;
    tabs.forEach((tab,i)=>{
      tab.querySelectorAll('i').forEach((pip,j)=>pip.classList.toggle('filled',!!design.favorites[2*i+j]));
    });
    linkState();
  }
  function populate(){
    inputs.forEach((input,i)=>input.value=design.favorites[i]);
    heading.value=design.title;
    for(const [key] of settings) find(`[name=almanac-${key}][value="${design[key]}"]`).checked=true;
    views=[];
    choose(0); update();
  }
  if(ev.readOnly){
    studio.setAttribute('data-preview','');
    drawSheet();
    status.textContent='Only your title, artwork and favorites go on the print.';
  }else{
    populate();
    watchStudio(ev,'your almanac',()=>design,()=>studio.hasAttribute('data-linked'));
    function advance(){
      if(active===3){ flip(); return; }
      choose(active+1);
      inputs[active*2].focus();
    }
    tabs.forEach((tab,i)=>{
      tab.onclick=()=>choose(i);
      tab.onkeydown=e=>{
        const k={ArrowLeft:(i+3)%4,ArrowRight:(i+1)%4,Home:0,End:3}[e.key];
        if(k===undefined) return;
        e.preventDefault();
        choose(k);tabs[k].focus();
      };
    });
    next.onclick=advance;
    preview.onclick=flip;
    editor.oninput=e=>{
      if(e.target.type==='radio'){
        const key=e.target.name.slice('almanac-'.length);
        design[key]=Number(e.target.value);
        views=[];
        choose(active);
      }else{
        design.title=clean(heading.value);
        design.favorites=inputs.map(input=>clean(input.value));
      }
      update();
    };
    // Enter advances the editor and can never submit an unrelated draft.
    editor.onkeydown=e=>{
      if(e.isComposing || e.key!=='Enter' || e.target.tagName!=='INPUT') return;
      e.preventDefault();
      if(e.target===heading){ preview.focus();return; }
      const i=inputs.indexOf(e.target);
      if(i<0) return;
      if(i===7) heading.focus();
      else if(i%2===0) inputs[i+1].focus();
      else advance();
    };
    ev.addEventListener('input',linkState);
    ev.form.querySelector('#discardDraft')?.addEventListener('click',e=>{
      if(!e.currentTarget.hidden || ev.value) return;
      design=blank();
      if(editor.hidden) flip();
      populate();
    });
    keep.onclick=()=>{linkState();insert.focus()};
    insert.onclick=()=>{
      if(!full(design) || ev.disabled || ev.readOnly) return;
      const suffix=restore(ev.value)?.suffix || '';
      if(ev.value && replacing!==ev.value){
        replacing=ev.value;
        draft.textContent=suffix.trim()?'Replace the almanac below and keep the note beneath it?':
          'Replace the work below and its saved draft with this almanac?';
        insert.textContent='Yes, replace';
        keep.hidden=false;
        return;
      }
      ev.value=describe(design)+(suffix || '\n\n');
      ev.dispatchEvent(new Event('input',{bubbles:true}));
      ev.focus();
      ev.setSelectionRange(ev.value.length,ev.value.length);
    };
  }

  save.onclick=async()=>{
    const version=revision;
    const current=()=>studio.isConnected && dlg.open && revision===version && !S.sample;
    save.disabled=true;
    status.textContent='Preparing your print…';
    try{
      // The theme may use different fonts. Request the two embedded print faces.
      if(document.fonts) await Promise.allSettled([
        document.fonts.load('700 96px "Pixelify Sans"'), document.fonts.load('550 48px Inter')
      ]);
      if(!current()) return;
      const page=document.createElement('canvas');
      paintAlmanac(page,design,almanacSeasons.map((_,i)=>scene(i)));
      const png=await new Promise(resolve=>page.toBlob(resolve,'image/png'));
      if(!current()) return;
      await saveStudioImage(png,'builder-quest-almanac.png');
      if(current()) status.textContent='PNG ready. Choose Fit to page when printing.';
      else find('.pin-print')?.remove();
    }catch(e){
      if(current()) status.textContent=['cancelled','dismissed'].includes(e?.code)?'Save canceled.':'Couldn’t save your print. Please try again.';
    }finally{ save.disabled=false; }
  };
}
