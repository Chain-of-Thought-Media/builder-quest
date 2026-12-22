// Builder Quest paper doll. All coordinates share a 48 × 56 pixel grid. This
// fragment can be stamped into a portrait, tiny town or exported SVG as-is.
function characterArt(look={}){
  const ink='#261c35', cream='#fff2c9', white='#fffdf2', gold='#ffbd43', shine='#fff495';
  const rose='#de4852', boot='#754238', leather='#b06a3e', belt='#543343', pants='#443954', navy='#2d3257';
  const hex=(value,fallback)=>{
    if(typeof value!=='string') return fallback;
    if(/^#[0-9a-f]{3}$/i.test(value)) return value.replace(/[0-9a-f]/ig,c=>c+c);
    return /^#[0-9a-f]{6}$/i.test(value)?value:fallback;
  };
  const index=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max?n:0;
  const skin=hex(look.skin,'#f2b588'), hair=hex(look.hair,'#683748'), dye=hex(look.dye,'#47bcb4');
  const style=index(look.style,9), outfit=index(look.outfit,15), hat=index(look.hat,16);
  const detail=index(look.detail,9), mood=index(look.mood,5);
  const mix=(a,b,k)=>'#'+[1,3,5].map(i=>{
    const component=c=>parseInt(c.slice(i,i+2),16);
    return Math.round(component(a)*(1-k)+component(b)*k).toString(16).padStart(2,'0');
  }).join('');
  const low=mix(dye,ink,.42), dark=mix(dye,ink,.67), bright=mix(dye,white,.37);
  const root=mix(hair,ink,.46), gloss=mix(hair,cream,.28), tip=mix(hair,cream,.47);
  const tans=mix(skin,'#712738',.31), blush=mix(skin,'#ef5866',.43), sun=mix(skin,cream,.36);
  const p=(color,d)=>`<path fill="${color}" d="${d}"/>`;
  const edge=(color,d)=>`<path stroke="${ink}" stroke-width="2" paint-order="stroke" fill="${color}" d="${d}"/>`;
  const r=(color,x,y,w,h)=>p(color,`M${x} ${y}h${w}v${h}h-${w}Z`);
  const mirror=art=>`<g transform="translate(48 0) scale(-1 1)">${art}</g>`;
  const pair=art=>art+mirror(art);
  const at=(x,y,art)=>`<g transform="translate(${x} ${y})">${art}</g>`;
  const glint=(x,y,c=shine)=>at(x,y,p(c,'M0 -2h1v2h2v1h-2v2h-1v-2h-2v-1h2Z'));
  const jewel=(x,y,c)=>at(x,y,p(gold,'M-1 -2h3v1h1v3H2v1h-3v-1h-1v-3h1Z')+r(c,-1,-1,3,3)+r(white,-1,-1,1,1));
  const flower=(x,y)=>at(x,y,edge('#ff7083','M-1 -4h3v2h2v1h1v3H3v2H0V3h-1v1h-2V2h-1v-3h2v-1h1Z')+
    p('#ffac92','M-1 -4h3v2h-3zM-4 -1h2v2h-2z')+r(gold,-1,-1,3,3)+r(shine,-1,-1,2,1));

  // Optional sticker rig in screen coordinates. Keep the unposed avatar free
  // of extra groups, so static cards and town scenes stay small.
  const pose=look.pose||{};
  const limit=(n,min,max)=>Number.isFinite(n)?Math.round(Math.min(max,Math.max(min,n))*10)/10:0;
  const left=limit(pose.left,0,135), right=limit(pose.right,0,135);
  const step=limit(pose.step,-3,3), tilt=limit(pose.tilt,-8,8);
  const turn=(angle,x,y,a)=>angle?`<g transform="rotate(${angle} ${x} ${y})">${a}</g>`:a;
  // Extend raised arms past the hair. Allow room for props in a 72px sticker.
  const reach=angle=>Math.max(0,Math.round((angle-45)/23));
  const extend=(x,a)=>x?at(x,0,a):a;
  const armL=a=>extend(-reach(left),turn(left,14,34,a));
  const armR=a=>extend(reach(right),turn(-right,34,34,a));
  const arms=a=>armL(a)+armR(mirror(a));
  // Pivot hand-held props back around the wrist to keep them upright.
  const holdL=a=>armL(turn(-left,13,45,a)), holdR=a=>armR(turn(right,35,45,a));
  const boots=a=>(step>0?at(-1,-step,a):a)+(step<0?at(1,step,mirror(a)):mirror(a));

  // Boots and sleeves share seams so all costumes fit the same silhouette.
  const legs=boots(edge(pants,'M17 43h6v9h-6V49h-1v-4h1Z')+r('#6b5d7e',17,45,3,4)+
    edge(boot,'M16 49h7v5H14v-3h2Z')+r(leather,16,49,7,1)+r(leather,15,51,4,2)+r(gold,20,50,2,1));
  const armColor=[dye,cream,skin,low,navy,dye,cream,dark,cream,low,cream,navy,dark,cream,dark,cream][outfit];
  // Fill the shoulder seam when the arm reaches away from the body.
  const shoulder=angle=>{
    const offset=reach(angle);
    return offset?edge(armColor,`M${14-offset} 33H18v6H${14-offset}Z`):'';
  };
  const seams=shoulder(left)+(reach(right)?mirror(shoulder(right)):'');
  const sleeves=seams+arms(edge(armColor,'M15 33h4v8h-2v3h-6v-7h2v-2h2Z')+
    r(outfit===2?sun:mix(armColor,white,.36),13,36,2,5)+r(low,11,40,6,3)+r(bright,11,40,4,1)+
    edge(skin,'M11 43h5v4h-4v-1h-1Z')+r(tans,14,43,2,4)+r(sun,11,43,2,2));
  const coat=edge(dye,'M17 31h14v2h2v6h-1v4h2v4H14v-4h2v-4h-1v-6h2Z')+
    p(low,'M29 33h4v6h-1v4h2v4h-6V36h1ZM14 45h14v2H14Z')+r(bright,16,34,2,7)+r(tans,21,31,6,3);
  const waist=r(belt,16,41,16,3)+r(leather,16,41,16,1)+r(gold,21,41,6,3)+r(boot,23,42,2,1);
  const collar=pair(p(cream,'M17 32h5v2h2v4h-2v-2h-2v-2h-3Z'));
  const pouch=(x,y)=>at(x,y,edge(boot,'M0 0h7v6H0Z')+r(leather,0,0,7,3)+r(gold,3,2,2,2));
  let back='', clothes='';
  switch(outfit){
    case 0: // A little travel satchel and a windblown scarf.
      back=edge(boot,'M9 30h8v11H8v-9h1Z')+r(leather,8,33,5,4)+r(gold,9,34,2,2)+
        edge(rose,'M31 33h7v1h4v4h-6v-1h-5Z');
      clothes=waist+p(boot,'M15 33h4v2h3v2h3v2h3v2h3v3h-4v-2h-3v-2h-3v-2h-3v-2h-3Z')+
        edge(rose,'M16 31h16v3h-4v2h-8v-1h-4Z')+r('#ffae5d',17,32,13,1)+pouch(28,40);
      break;
    case 1: // Garden overalls with a leaf in the pocket.
      clothes=r(cream,16,32,16,6)+pair(r(low,18,32,3,7)+r(gold,18,36,2,2))+
        r(low,20,40,8,5)+r(bright,20,40,8,1)+p('#2a7346','M24 40v-4h2v-2h3v3h-2v1h-2v2Z')+
        p('#a8de57','M24 39h-2v-1h-2v-3h3v1h1Z')+r(cream,16,45,16,1)+flower(31,40);
      break;
    case 2: // Smith's leather apron and brass fittings.
      clothes=pair(r(boot,17,32,3,7)+r(gold,17,34,2,2))+
        edge(boot,'M17 37h14v7h1v4H16v-4h1Z')+r(leather,18,38,11,8)+r(boot,20,40,8,4)+
        r('#bde5ee',22,39,2,4)+r('#bde5ee',25,38,2,5)+r(gold,20,43,8,1)+pair(r(gold,17,46,2,1))+
        arms(r(boot,11,41,6,4)+r(gold,11,42,6,1));
      break;
    case 3: // A bound notebook with gilded corners.
      clothes=collar+waist+r(cream,22,34,4,7)+r(gold,22,35,4,1)+
        holdL(edge('#844056','M10 38h8v10h-8Z')+r(cream,11,39,7,2)+r(gold,11,42,1,5)+r(gold,14,43,2,2)+
        p(white,'M16 39v-4h1v-2h2v-1h3v3h-1v2h-2v1h-2v1Z')+r(leather,16,38,1,3));
      break;
    case 4: {
      const lapel=p(navy,'M16 33h4v2h2v2h2v3h-2v5h-6Z')+r(gold,18,38,2,2)+r(gold,18,42,2,2)+
        r(gold,13,34,5,2)+r(gold,13,36,1,2)+r(gold,15,36,1,2);
      const cuff=r(gold,11,41,6,1);
      clothes=lapel+armL(cuff)+mirror(lapel+extend(-reach(right),turn(right,14,34,cuff)))+
        collar+r(cream,22,35,4,4)+jewel(23,36,rose)+waist;
      break;
    }
    case 5:
      clothes=pair(r('#662e50',16,33,5,13)+r(gold,20,34,1,12))+collar+
        r(cream,22,36,4,6)+r(rose,16,40,16,3)+r(gold,16,41,16,1)+pouch(12,41)+jewel(30,41,"#48cf9a");
      break;
    case 6:
      back=pair(edge(low,'M15 36h4v11h-2v2h-3v2H8v-5h2v-3h3v-4h2Z'));
      clothes=pair(r(gold,14,33,5,3)+p(cream,'M17 34h3v2h2v2h2v3h-2v-2h-2v-2h-3Z'))+
        r(ink,16,41,16,2)+jewel(24,41,dye)+glint(23,35)+r(gold,16,46,16,1)+glint(39,39)+glint(6,31,white);
      break;
    case 7:
      back=pair(edge('#402962','M15 32h8v18h-7v2H9v-1H5v-3h2v-4h2v-5h2v-4h4Z')+
        p(dye,'M15 33h4v4h-4v5h-3v5H9v2H6v-2h2v-4h2v-5h2v-3h3Z')+r(gold,6,49,8,1)+glint(10,46));
      clothes=pair(p('#382253','M16 32h5v4h2v3h-2v4h-2v4h-5v-4h2Z')+r(gold,16,34,4,2)+
        r(gold,18,36,4,2)+glint(18,42,white))+jewel(24,36,'#61f2ed')+glint(24,43)+glint(40,29);
      break;
    case 8: { // Cartographer. A chart in hand and a brass compass on a leather strap.
      const sea='#54bfc1', land='#65a553', paper='#ffda8f';
      back=edge(boot,'M33 31h3v-3h3v-4h5v8h-2v4h-2v5h-8Z')+
        p(leather,'M39 27h3v4h-2v4h-2v4h-3v-5h2v-4h2Z')+
        edge(paper,'M38 24h1v-2h5v1h1v4h-1v1h-5v-1h-1Z')+
        r(cream,39,23,5,3)+r(boot,41,24,2,1)+r(gold,38,29,5,2)+r(shine,39,29,2,1);
      const compass=at(27,40,
        edge(gold,'M-2 -5h5v1h1v1h1v6H4v1H3v1h-5V4h-1V3h-1v-6h1v-1h1Z')+
        p(navy,'M-2 -3h5v1h1v4H3v1h-5V2h-1v-4h1Z')+
        p('#ff5953','M2 -3h1v3H0v-2h2Z')+p(white,'M-2 0h2v-1h1v3h-2v1h-1Z')+
        r(shine,-2,-5,3,1)+r(shine,-3,-4,2,1)+r(shine,-4,-3,1,2)+
        r(leather,-2,4,5,1)+r(gold,0,-1,1,2));
      const roll=x=>at(x,34,edge(paper,'M0 0h3v14H0v-1h-1V1h1Z')+
        r(cream,-1,1,3,2)+r(boot,0,1,2,1)+r('#d5924d',1,3,2,10)+
        r(cream,0,4,1,9)+r(leather,-1,11,4,1)+r(cream,-1,12,3,1));
      const chart=edge(paper,'M5 35h14v13H5Z')+r(cream,5,36,14,9)+
        p(sea,'M5 37h3v3h1v2h1v2h4v2H5Z')+p(land,'M5 41h3v2h1v1h2v2H5ZM9 38h1v-1h2v1h1v1H9Z')+
        p(rose,'M14 37h1v1h1v-1h1v1h-1v1h1v1h-1v-1h-1v1h-1v-1h1v-1h-1Z')+
        r(boot,14,41,1,1)+r(boot,12,40,1,1)+r(boot,10,41,1,1)+r(boot,9,42,1,1)+
        roll(4)+roll(18)+edge(skin,'M12 45h4v1h1v3h-1v1h-4v-1h-1v-3h1Z')+
        r(sun,12,45,3,1)+r(tans,15,46,2,3)+r(tans,12,49,4,1)+r(skin,15,46,1,1);
      clothes=waist+edge(dye,'M15 31h18v3h-4v1h-3v2h-5v-2h-4v-1h-2Z')+
        r(bright,16,31,15,1)+r(low,18,34,11,1)+
        p(boot,'M29 32h4v2h-2v2h-4v-2h2Z')+r(gold,30,32,2,2)+compass+holdL(chart);
      break;
    }
    case 9: { // Four Seasons. A spring blossom fastens a mantle of leaves and frost.
      const pine='#195949', leaf='#399955', lime='#a1d94f', rust='#be4737', maple='#ff9736';
      const ice='#89e0ff', frost='#e9fbff', lake='#396ba3';
      back=edge(pine,'M14 32h10v17h-5v2h-3v2h-4v-3H8v1H4v-4H2v-3h3v-4h3v-5h3v-2h3Z')+
        p(leaf,'M10 34h7v8h-5v3H8v-2H6v-3h2v-3h2Z')+
        p(rust,'M3 44h3v-3h4v2h3v3h4v4h-2v2h-3v-3H7v1H4v-3H3Z')+
        p(maple,'M3 44h4v-2h2v2h2v3h2v2h-3v-1H8v-2H6v3H4v-2H3Z')+r(shine,5,45,3,1)+
        edge(navy,'M24 32h11v2h3v2h2v4h2v4h3v5h-4v-1h-2v4h-3v-2h-6v-1h-6Z')+
        p(lake,'M33 34h4v3h2v4h2v4h3v2h-3v2h-6v1h-5v-6h3Z')+
        p(ice,'M39 42h2v2h3v4h-3v-2h-2v5h-3v-3h-2v-1h4v-3h1Z')+glint(41,45,white)+r(frost,36,49,2,2);
      const summer=edge(pine,'M10 32h7v-1h4v2h3v5h-4v2h-5v-3h-4v-2H8v-2h2Z')+
        p(leaf,'M10 32h8v1h3v2h2v2h-4v2h-4v-3h-4v-1H9v-2h1Z')+
        p(lime,'M9 33h7v1h4v1h2v1h-5v-1h-5v-1H9Z')+r(shine,10,32,4,1);
      const winter=edge(lake,'M24 33h3v-2h7v1h5v3h-2v3h-5v2h-5v-2h-3Z')+
        p(ice,'M25 33h3v-1h10v2h-3v2h-4v2h-6Z')+
        p(frost,'M27 32h9v2h-5v1h-3v1h-3v-2h2Z')+glint(34,35,white);
      clothes=pair(p(dark,'M15 41h3v3h3v2h3v2h-5v-1h-4Z')+
        p(bright,'M16 42h2v2h3v2h3v1h-4v-2h-3v-1h-1Z'))+
        p(rust,'M22 36h3v5h-2v2h-2v1h-4v-4h2v-2h3Z')+
        p(maple,'M21 38h2v2h-2v2h-2v1h-1v-3h1v-1h2Z')+r(shine,18,41,2,1)+
        p(ice,'M24 36h3v3h2v4h-2v-2h-3Z')+
        summer+winter+flower(24,36)+glint(29,42,frost)+
        p(ice,'M27 40h1v1h-1ZM31 40h1v1h-1ZM27 44h1v1h-1ZM31 44h1v1h-1Z')+
        glint(4,32,shine)+glint(43,34,white);
      break;
    }
    case 10: { // Sign painter. A freshly lettered shop sign and a dipped brush.
      const blue='#264f77', paint='#44f1d8', rim='#d5843f';
      const board=edge(boot,'M3 35h14v1h1v11H2V36h1Z')+
        r(rim,2,36,16,10)+r(gold,3,35,14,1)+r(shine,4,35,4,1)+
        r(blue,4,37,12,8)+r(ink,4,37,12,1)+r(shine,3,40,1,2)+r(shine,16,40,1,2)+
        p(cream,'M6 45v-4h1v-2h2v-1h2v1h2v2h1v4h-2v-2H8v2Z M9 40v2h2v-2Z')+
        r(white,9,38,2,1)+r(shine,3,46,9,1);
      const brush=edge(boot,'M34 40h2v-5h1v-3h6v3h-2v4h-1v4h-2v4h-5v-3h1Z')+
        p(rim,'M35 41h1v-4h2v-3h3v4h-2v4h-1v3h-3Z')+
        edge(cream,'M37 34v-5h1v-2h2v-2h2v-2h1v4h2v8h-2v1h-5v-2Z')+
        p(blue,'M37 32v-3h1v-2h2v-2h2v-2h1v4h2v6h-2v-1h-2v2h-2v-2Z')+
        p(paint,'M37 31v-2h1v-2h2v-2h2v-2h1v4h2v3h-2v-1h-2v2h-2v-1h-1v1Z')+
        r(white,39,28,2,1)+r(blue,37,37,6,2)+r(gold,37,36,6,2)+r(shine,38,36,3,1);
      clothes=collar+pair(r(boot,18,32,2,7)+r(gold,18,36,2,2))+
        r(low,20,40,8,5)+r(bright,20,40,8,1)+r(rose,21,42,2,2)+r(gold,24,43,1,1)+
        p(paint,'M27 37h4v2h-2v3h-1v-3h-1ZM25 40h1v1h-1ZM29 44h3v2h-3Z')+
        holdL(board)+holdR(brush)+arms(edge(skin,'M11 44h4v1h1v3h-1v1h-4v-1h-1v-3h1Z')+
          r(sun,11,44,3,2)+r(tans,10,47,2,1)+r(tans,11,48,4,1));
      break;
    }
    case 11: { // Postmaster. A sunset postcard, striped mail satchel and winged badge.
      const blue='#399fc4', sky='#79deef', orange='#ff8639';
      back=edge(boot,'M7 33h9v8H7Z')+r(leather,7,33,4,7)+r(gold,8,36,2,2);
      const card=edge(cream,'M3 35h15v11H3Z')+r(orange,4,36,13,8)+
        r('#ffc854',4,38,13,2)+r(shine,10,37,4,5)+r(shine,9,38,6,3)+r(white,10,37,4,1)+
        p(navy,'M4 37h1v1h1v1h1v1h1v1h2v2H4Z M14 40h2v-1h1v4h-4v-2h1Z')+
        r(blue,4,42,13,3)+r(sky,5,42,6,1)+r(cream,11,42,3,1)+r(sky,12,44,5,1)+
        r(cream,5,37,3,1)+r(cream,15,36,2,2)+r(rose,16,36,1,1);
      const mail=edge(cream,'M28 36h12v7H28Z')+r(white,29,37,10,5)+
        p(boot,'M28 37h2v1h2v1h4v-1h2v-1h2v1h-2v1h-2v1h-4v-1h-2v-1h-2Z')+
        r(rose,33,39,2,2)+edge(boot,'M26 41h15v8H26Z')+r(leather,26,41,15,5)+
        r(cream,26,41,15,2)+r(rose,27,41,2,2)+r(rose,32,41,2,2)+r(rose,37,41,2,2)+
        edge(gold,'M32 44h3v3h-3Z')+r(shine,32,44,3,1)+r(boot,33,45,1,1);
      clothes=waist+collar+r(rose,23,35,2,6)+pair(r(navy,17,35,3,6)+r(gold,18,38,2,2))+
        p(boot,'M15 32h4v2h3v2h3v2h3v2h2v3h-4v-2h-3v-2h-3v-2h-3v-2h-2Z')+
        p(white,'M27 34h7v1h-2v1h-2v1h-3Z')+r(gold,26,35,3,3)+r(shine,26,35,2,1)+
        mail+holdL(card)+armL(edge(skin,'M10 44h5v1h1v3h-1v1h-4v-1h-1Z')+
        r(sun,10,44,4,1)+r(tans,11,48,4,1)+r(tans,15,46,1,2));
      break;
    }
    case 12: { // Alchemist. Compare two brews, one in a round flask and one in a conical flask.
      const glass='#c6f4ff', shadow='#789bcf';
      const flask=(x,c,light,round)=>at(x,34,
        edge(shadow,round?'M-2 0h5v4h2v1h1v2h1v5H6v2H4v1h-7v-1h-2v-2h-1V7h1V5h1V4h2Z':
          'M-2 0h5v5h1v2h1v2h1v2h1v3H6v1H-5v-1h-1v-3h1V9h1V7h1V5h1Z')+
        r(glass,-2,1,4,6)+r(cream,-3,1,7,1)+r(boot,-2,-1,5,2)+r(leather,-2,-1,4,1)+
        (round?p(glass,'M-2 4h5v1h2v2h1v4H-5V7h1V5h2Z')+
          p(c,'M-5 8H6v4H5v1H3v1h-5v-1h-2v-1h-1Z')+r(light,-5,8,11,2)+r(white,-4,6,2,4):
          p(glass,'M-2 4h4v2h1v2h1v2h1v2H-4v-2h1V8h1Z')+
          p(c,'M-3 8h7v2h1v2h1v2H-5v-2h1v-2h1Z')+r(light,-3,8,7,2)+r(white,-3,9,1,4))+
        r(light,0,11,2,2)+r(white,1,6,1,1)+r(white,-1,10,1,1)+r(gold,-2,2,5,1)+r(shine,-2,2,3,1));
      back=pair(edge(dark,'M13 31h6v19H8v-8h1v-8h4Z')+r(gold,11,49,7,1));
      clothes=pair(p(navy,'M13 33h4v1h3v1h2v2h2v4h-2v-1h-2v-2h-4v-2h-3Z')+
        p(gold,'M14 35h3v1h3v1h2v1h-3v-1h-3v-1h-2Z')+r(low,16,42,3,5)+r(gold,16,46,7,1))+
        waist+jewel(23,37,'#dc80fa')+r(shine,23,42,2,1)+
        holdL(flask(10,'#129d93','#53ffc2',true)+glint(5,35,shine))+
        holdR(flask(37,'#cb2485','#ff83c5',false)+glint(43,38,white));
      break;
    }
    case 13: { // Auctioneer. A numbered bidding paddle and a gavel ready to fall.
      const wine='#7c2747', velvet='#b03c61';
      const paddle=edge(boot,'M8 44h4v7H8Z')+r(leather,8,44,2,7)+
        edge(gold,'M4 32h12v1h2v10h-2v2H4v-2H2V33h2Z')+r(cream,4,34,12,9)+r(white,4,34,11,2)+
        p(wine,'M6 36h1v-1h2v6h1v1H6v-1h1v-4H6Z M11 35h4v4h-2v2h2v1h-4v-4h2v-2h-2Z');
      const gavel=edge(boot,'M36 38h3v13h-3Z')+r(leather,36,38,2,13)+
        edge(boot,'M30 30h15v9H30Z')+r(leather,30,30,15,6)+r('#d58c55',31,31,13,2)+
        r(gold,33,30,2,9)+r(gold,40,30,2,9)+r(shine,33,31,2,2)+r(shine,40,31,2,2);
      clothes=pair(p(wine,'M16 32h4v3h2v3h2v8h-8Z')+r(velvet,17,34,2,11)+r(gold,16,45,8,1))+
        r(cream,22,33,4,5)+pair(p(rose,'M20 32h3v1h1v2h-1v1h-3Z'))+r(shine,23,33,2,2)+
        r(gold,23,39,2,1)+r(gold,23,42,2,1)+holdL(paddle)+holdR(gavel);
      break;
    }
    case 14: { // Time traveler. A clock worn as a breastplate, and an hourglass still running.
      const teal='#16646f', aqua='#79f0e2', sand='#ffce6b';
      back=pair(edge(dark,'M13 32h6v18H9v-7h2v-7h2Z')+r(gold,10,49,8,1));
      const glass=edge(boot,'M4 33h13v3h-1v4h-2v2h2v4h1v3H4v-3h1v-4h2v-2H5v-4H4Z')+
        r(gold,4,33,13,2)+r(gold,4,47,13,2)+r(shine,5,33,6,1)+r(shine,5,47,6,1)+
        p('#d3f8ff','M6 35h9v4h-2v2h-1v1h1v1h2v4H6v-4h2v-1h1v-1H8v-2H6Z')+
        p(sand,'M7 37h7v2h-2v2h-1v4h2v1h1v1H7v-1h1v-1h2v-4H9v-2H7Z')+r(white,6,35,1,3);
      clothes=waist+pair(p(teal,'M16 32h4v4h-1v9h-4v-6h1Z')+r(gold,19,32,1,4))+
        edge(gold,'M20 31h8v2h2v8h-2v2h-8v-2h-2v-8h2Z')+p(cream,'M20 33h8v8h-8Z')+
        r(white,20,33,7,2)+r(navy,24,34,1,4)+r(navy,24,37,3,1)+r(rose,23,37,2,1)+
        r(boot,20,37,1,1)+r(boot,24,40,1,1)+r(shine,20,32,5,1)+
        holdL(glass)+glint(39,38,aqua)+glint(35,31,shine);
      break;
    }
    case 15: { // Whittler. A pine bird half out of its block, and the knife that found it.
      const pine='#d9995a', grain='#a8683d', pale='#f6cc8c', steel='#cfe6f2';
      const bird=edge(boot,'M3 45h14v5H3Z')+r(grain,3,45,14,5)+r(pine,3,45,14,2)+
        edge(pine,'M5 34h5v2h2v3h3v-2h3v4h-2v3h-2v2H6v-2H4v-5h1v-1H2v-2h3Z')+
        p(pale,'M5 35h4v2h2v3h2v1H8v-2H6v-2H5Z')+r(ink,6,36,1,1)+p(grain,'M9 41h5v1h-1v1H9Z');
      const knife=edge(boot,'M36 41h4v9h-4Z')+r(rose,36,42,3,7)+r(gold,36,41,4,1)+
        edge(steel,'M36 41v-8h1v-2h2v-2h1v12Z')+r(white,37,33,1,7);
      clothes=r(cream,16,32,16,7)+pair(r(rose,17,32,1,7)+r('#ffae8c',20,32,1,6))+
        r(rose,16,35,16,1)+pair(r(boot,18,32,2,7)+r(gold,18,37,2,1))+
        edge(boot,'M18 38h12v8H18Z')+r(leather,18,38,12,7)+r(boot,21,41,6,4)+r(steel,22,39,1,3)+r(pale,25,39,1,3)+
        r(gold,21,44,6,1)+holdL(bird)+holdR(knife)+r(pale,29,49,3,1)+r(pale,32,48,1,1);
      break;
    }
  }
  // Preserve the original default sprite down to its pixels. New expressions
  // stay inside the two spectacle rims (x 14–22 and 25–33).
  const skinBase=pair(edge(tans,'M9 22h5v5h-4v-1H9Z')+r(skin,9,23,3,2))+
    edge(tans,'M16 10h16v2h3v3h1v12h-2v2h-3v2H17v-2h-3v-2h-2V15h1v-3h3Z')+
    p(skin,'M16 11h16v3h2v12h-2v2h-3v2H17v-2h-2v-2h-2V14h3Z');
  const darkSkin=parseInt(skin.slice(3,5),16)<90;
  const lit=darkSkin&&(mood!==0||detail!==0);
  const openEye=(lit?r(sun,16,22,5,3):'')+r(ink,17,21,3,5)+r(ink,16,21,1,1)+r(white,17,21,2,2)+r('#815771',18,25,1,1);
  const cheek=r(blush,14,25,3,2)+r(sun,15,25,1,1);
  const smile=p(ink,'M21 26h2v1h2v-1h2v2h-1v1h-4v-1h-1Z')+r('#ff8980',23,28,2,1);
  const happy=(lit?r(sun,17,23,3,1)+r(sun,16,24,1,1)+r(sun,20,24,1,1):'')+p(ink,'M16 22h1v-1h3v1h1v2h-1v-1h-3v1h-1Z')+r(ink,15,23,1,1);
  const brow=lit?mix(root,cream,.48):root;
  let eyes=pair(openEye+cheek+r(brow,17,18,4,1)), mouth=smile;
  switch(mood){
    case 1: // Joy
      eyes=pair(happy+cheek+r(brow,17,18,3,1));
      mouth=p(ink,'M21 26h6v3h-1v1h-4v-1h-1Z')+r(white,22,26,4,1)+r('#ff7771',22,28,4,1);
      break;
    case 2: // Wink
      eyes=pair(cheek)+openEye+(lit?r(sun,28,23,3,1)+r(sun,27,24,1,1)+r(sun,31,24,1,1):'')+r(brow,17,18,4,1)+r(brow,28,18,3,1)+
        p(ink,'M27 22h1v-1h3v1h1v1h1v1h-2v-1h-3v1h-1Z');
      mouth=p(ink,'M21 27h4v-1h2v2h-1v1h-4v-1h-1Z')+r('#ff7771',23,28,2,1);
      break;
    case 3: // Surprise
      eyes=pair(cheek+r(brow,17,17,3,1)+p(white,'M17 20h3v1h1v4h-1v1h-3v-1h-1v-4h1Z')+
        r(ink,17,21,3,4)+r(white,17,21,1,1));
      mouth=p(ink,'M23 26h2v1h1v2h-1v1h-2v-1h-1v-2h1Z')+r('#ff8980',23,28,2,1);
      break;
    case 4: // Determined
      eyes=pair(cheek+(lit?r(sun,16,22,5,3)+r(brow,16,18,3,1)+r(brow,19,19,2,1):'')+p(ink,'M15 18h2v1h2v1h2v1h1v1h-3v-1h-2v-1h-2Z')+
        r(ink,17,21,3,5)+r(white,17,22,1,2)+r('#815771',18,25,1,1));
      mouth=p(ink,'M21 27h5v-1h1v2h-1v1h-5Z')+r(cream,22,27,3,1);
      break;
    case 5: // Sleepy
      eyes=pair(cheek+r(brow,17,18,4,1)+(lit?r(sun,17,22,3,1)+r(sun,16,21,1,1)+r(sun,20,21,1,1):'')+p(ink,'M16 22h1v1h3v-1h1v2h-1v1h-3v-1h-2v-1h1Z'));
      mouth=r(ink,22,27,4,1)+r(lit?sun:blush,23,28,2,1);
      break;
  }
  if(detail===2||detail===3){
    eyes=pair(r(mix(skin,'#adf1ff',darkSkin ? .33 : .23),15,20,7,6))+eyes;
  }
  let features='';
  switch(detail){
    case 1:
      features=pair(p(darkSkin?'#ffcb87':'#944332','M14 24h1v1h-1ZM17 26h1v1h-1ZM19 27h1v1h-1ZM21 24h1v1h-1ZM23 25h1v1h-1Z'));
      break;
    case 2: // Round brass rims
      features=r(ink,22,22,4,2)+r(gold,22,22,4,1)+
        pair(p(ink,'M11 21h3v2h-3Z M16 19h5v1h1v1h1v4h-1v1h-1v1h-5v-1h-1v-1h-1v-4h1v-1h1Z'+
          'M16 20v1h-1v4h1v1h5v-1h1v-4h-1v-1Z')+
          p(gold,'M16 19h5v1h-5Z M15 20h1v1h-1ZM14 21h1v4h-1ZM22 22h1v3h-1ZM16 26h5v1h-5Z')+
          r(white,15,20,2,1)+r(shine,21,25,1,1));
      break;
    case 3: // Square acetate frames
      features=r(ink,22,21,4,2)+pair(p(ink,'M11 20h2v-1h10v7h-1v1h-8v-1h-1v-4h-2Z M15 21v5h7v-5Z')+
        r('#6894b8',13,19,8,1)+r(white,14,19,3,1)+r('#6894b8',14,26,6,1));
      break;
    case 4:
      features=r(ink,11,20,26,3)+pair(p(ink,'M13 21h10v4h-1v1h-1v1h-6v-1h-1v-1h-1Z')+
        p('#414787','M14 21h8v3h-1v1h-6v-1h-1Z')+
        p('#94e6ec','M14 24h1v-1h1v-1h1v-1h2v1h-1v1h-1v1h-1v1h-1v-1Z M18 25h1v-1h1v-1h1v1h-1v1h-1v1h-1Z')+
        r(white,15,21,2,1)+r(gold,12,21,2,1));
      if(mood===2)features+=glint(32,21,white);
      break;
    case 5:
      features=pair(p(mix(skin,'#fc3856',.65),'M14 25h3v1h2v1h-1v1h-3v-1h-1Z')+
        r('#ffb8a7',15,25,1,2)+r('#ffb8a7',17,26,1,1))+r(blush,23,25,2,1);
      break;
    case 6:
      features=pair(p(ink,'M24 25h-4v1h-2v1h-1v-1h-2v3h1v1h4v-1h2v-1h2Z')+
        p(hair,'M24 25h-4v1h-2v2h-2v1h4v-1h2v-1h2Z')+r(gloss,18,27,2,1)+r(tip,20,25,3,1))+
        r(mood===1?white:'#ff8b7c',23,28,2,1);
      break;
    case 7:
    case 8: {
      const long=detail===8;
      const chin=long?'M17 30h14v3h-2v2h-2v2h-6v-2h-2v-2h-2Z':'M18 30h12v2h-2v1h-8v-1h-2Z';
      features=edge(root,chin)+pair(p(ink,'M12 24h3v2h2v1h2v1h1v1h2v2h-5v-1h-2v-2h-2v-2h-1Z')+
        p(hair,'M13 24h2v2h2v1h2v1h1v1h2v1h2v1h-6v-2h-2v-1h-2v-2h-1Z')+
        r(gloss,16,27,1,2)+r(gloss,18,28,2,1))+r(hair,21,30,6,2)+
        (long?p(hair,'M19 31h10v2h-2v2h-2v1h-2v-1h-2v-2h-2Z')+
          r(gloss,21,31,2,3)+r(gloss,25,32,1,3)+r(tip,21,31,1,1):r(gloss,21,31,3,1));
      break;
    }
    case 9:
      features=pair(p('#148c9a','M13 24h3v1h1v1h1v1h-2v-1h-2v-1h-1Z M17 27h2v1h1v1h-2v-1h-1Z')+
        p('#76fff5','M13 24h3v1h-3ZM17 27h2v1h-2Z')+r(cream,15,27,2,1))+
        p('#188589','M23 17h2v2h1v1h-1v2h-2v-2h-1v-1h1Z')+r('#98ffff',23,18,2,2);
      break;
  }
  const face=skinBase+eyes+mouth+features;
  const cap=edge(hair,'M17 8h14v1h3v2h2v3h2v7h-3v2h-2v-6h-2v-2h-4v2h-6v-1h-5v3h-2v4h-2v-2h-2v-7h2v-3h2V9h3Z');
  const lock=p(gloss,'M14 12h2v-2h6v2h-4v1h-4Z M24 10h3v1h-3Z')+r(tip,16,11,2,1);
  const curl=(x,y)=>at(x,y,edge(hair,'M-2 -3h4v1h1v4H2v1h-4V2h-1v-4h1Z')+
    r(gloss,-2,-2,3,1)+r(root,-2,2,4,1));
  let rear='', bangs='', braid='';
  switch(style){
    case 0:
      bangs=cap+lock+p(root,'M24 14h5v-2h3v3h-5v2h-3Z M35 14h3v7h-3Z');
      break;
    case 1:
      rear=pair(edge(root,'M12 13h8v19h-3v2h-5v-1H9v-3H7v-5h2v-7h3Z')+
        p(hair,'M10 17h3v11h3v3h-4v-1H9v-4h1Z')+r(gloss,9,27,2,2));
      bangs=cap+lock+pair(p(hair,'M10 16h4v5h-2v4h-2v-1H9v-4h1Z')+r(gloss,10,20,1,3))+
        p(hair,'M15 18v-4h10v2h-5v1h-3v1Z');
      break;
    case 2:
      rear=pair(curl(11,17)+curl(10,21)+curl(11,25));
      bangs=cap+[[12,14],[15,10],[20,8],[25,8],[30,9],[35,11],[37,16],[35,19],[31,15],[25,14],[19,13],[13,18]].map(([x,y])=>curl(x,y)).join('');
      break;
    case 3:
      bangs=cap+lock+pair(p(root,'M11 15h2v2h2v3h-2v2h-2Z'));
      braid=curl(35,27)+curl(37,31)+curl(36,35)+curl(38,39)+r(gold,36,41,5,2)+r(hair,37,43,4,3);
      break;
    case 4:
      // Tuck the bun inside a full-coverage cap or hood.
      if(hat<6) rear=edge(hair,'M18 3h2V2h8v1h3v2h1v5H16V5h2Z')+r(gloss,19,4,5,2)+r(dye,17,7,14,2);
      bangs=cap+lock+pair(r(root,11,17,2,5));
      break;
    case 5:
      bangs=edge(root,'M17 9h14v1h3v2h2v3h1v6h-2v-4h-2v-3H15v3h-2v4h-2v-6h1v-3h2v-2h3Z')+
        r(hair,15,11,17,2)+r(hair,18,9,12,2)+r(gloss,18,10,4,1);
      break;
    case 6: // Straight bob, square-cut fringe and turned-in ends.
      rear=pair(edge(root,'M10 13h8v16h-2v1H7v-2h1V16h2Z')+
        r(hair,8,17,4,12)+r(gloss,9,19,2,7)+r(gloss,8,27,2,1));
      bangs=edge(hair,'M16 8h16v2h3v2h2v3h1v11h1v3h-5v-2h-1V17h-5v-2h-1v2h-8v-1h-1v1h-3v10h-1v2H9v-3h1V15h1v-3h2v-2h3Z')+
        pair(r(gloss,11,16,2,7)+r(tip,11,17,1,2)+r(root,11,27,3,2)+r(root,15,15,3,2))+
        p(gloss,'M13 12h4v-1h8v1h-3v1h-6v1h-3ZM27 12h4v1h-4Z')+
        r(tip,17,11,4,1)+r(root,21,15,1,2)+r(root,30,13,1,4);
      break;
    case 7: // Twin puffs
      rear=pair(edge(root,'M5 7h6v1h3v3h2v8h-2v3h-3v2H5v-2H3v-2H1v-8h1V9h3Z')+
        p(hair,'M5 7h6v1h3v4h-2v4h-2v4H6v1H3v-2H1v-7h1V9h3Z')+
        p(gloss,'M5 8h5v1H7v2H4v3H2v-4h3ZM6 13h2v2H6ZM3 17h2v2H3Z')+
        r(tip,4,10,2,1)+r(root,8,17,2,1)+r(root,11,10,2,2)+
        edge(dye,'M10 10h3v3h-1v3h-2v-2H9v-2h1Z')+r(bright,10,11,2,2));
      bangs=cap+pair(p(root,'M18 13h2v-2h3V9h1v4h-3v1h-3Z M10 17h3v4h-3Z')+
        p(gloss,'M13 12h2v-2h5v1h-3v2h-4Z')+r(tip,15,11,2,1));
      break;
    case 8: { // Locs with brass cuffs
      const loc=(x,y,h,c)=>at(x,y,edge(hair,'M0 0h3v'+h+'H0Z')+
        r(root,2,0,1,h)+r(root,0,h-2,3,2)+r(gloss,0,3,1,h-8)+r(root,0,7,2,1)+r(gloss,1,8,1,2)+
        (c?r(gold,0,h-6,3,2)+r(shine,0,h-6,1,1):r(gloss,1,h-4,1,1)));
      rear=pair(loc(6,16,17,true)+loc(10,13,23,false)+loc(14,15,18,true));
      bangs=cap+pair(loc(9,13,14,false)+
        p(root,'M13 10h2v5h-2ZM17 9h1v5h-1ZM21 9h1v4h-1Z')+
        r(gloss,15,10,1,4)+r(gloss,19,10,1,3)+r(tip,15,11,1,1))+
        p(hair,'M14 11h3v6h-1v2h-3v-5h1ZM22 9h4v7h-4Z')+
        r(gloss,14,13,1,5)+r(gloss,22,10,1,4)+r(gold,22,14,4,2)+r(shine,22,14,2,1);
      break;
    }
    case 9: { // Mohawk with a shaved stripe on each side
      const crest=hat<=2;
      bangs=edge(root,'M17 9h14v1h3v2h2v3h1v6h-2v-4h-2v-3H15v3h-2v4h-2v-6h1v-3h2v-2h3Z')+
        pair(p(hair,'M11 16h2v-2h2v-2h3v2h-3v2h-2v3h-2Z')+r(skin,11,18,2,1))+
        edge(hair,crest?'M18 11V6h2V3h4V1h6v2h-2v3h3v2h-2v4h-1v3h-2v2h-6v-3h-2Z':
          'M18 10h11v3h-1v2h-2v2h-6v-3h-2Z')+
        (crest?p(gloss,'M19 7h2V4h4V2h4v1h-2v2h-3v2h-2v3h-3Z')+
          r(tip,21,4,2,2)+r(gloss,25,7,2,3):'')+
        p(root,'M27 10h2v3h-1v2h-2v2h-6v-2h4v-1h2v-2h1Z')+r(gloss,20,11,2,3);
      break;
    }
  }
  let headwear='';
  switch(hat){
    case 1: headwear=r('#66be60',33,13,6,2)+r('#4a9245',30,9,3,6)+flower(34,12);break;
    case 2:
      headwear=edge(boot,'M10 11h28v4H10Z')+pair(edge(leather,'M15 9h7v1h1v5h-1v1h-7v-1h-1v-5h1Z')+
        r('#3688af',15,10,7,5)+r('#85eaff',16,10,3,4)+r(white,17,10,3,2)+r(gold,15,15,6,1));break;
    case 3:
      headwear=edge(dye,'M10 7h3V5h5V3h12v1h4v2h3v5h-2v2h-9v-1H12v-1h-2Z')+
        r(bright,14,6,9,2)+r(low,13,10,21,2)+edge(cream,'M31 11V6h2V4h2V2h6v3h-2v2h-3v2h-3v2Z')+jewel(31,11,dye);break;
    case 4:
      headwear=edge(cream,'M9 5h4V3h22v2h4v5h-3v3H12v-3H9Z')+
        r(navy,11,9,26,4)+r(gold,12,9,24,1)+r(ink,16,13,16,1)+jewel(23,7,navy);break;
    case 5:
      headwear=edge(gold,'M12 4h2v2h2v2h3V6h2V4h2V2h2v2h2v2h2v2h3V6h2V4h2v9H12Z')+
        r(shine,13,9,22,2)+r(leather,13,12,22,1)+jewel(23,9,dye)+pair(r(rose,15,9,2,2))+glint(35,4);
      break;
    case 6: { // Sprout cap. Two new leaves growing through the knitted crown.
      const stem='#276b3c', leaf='#65ba3e', bud='#bced57';
      headwear=edge(dye,'M10 11h2V9h3V7h5V6h8v1h5v2h3v2h2v4H10Z')+
        p(bright,'M13 10h3V8h4V7h3v2h-4v1h-3v2h-3Z')+
        p(low,'M30 7h3v2h3v2h2v3h-7v-3h-2V9h1Z')+
        edge(low,'M9 12h30v4H9Z')+r(dye,10,12,27,3)+r(bright,10,12,23,1)+
        pair(r(low,12,13,1,2)+r(low,16,13,1,2)+r(low,20,13,1,2))+
        edge(stem,'M22 6h4v3h-1v2h-3Z')+
        edge(leaf,'M13 4h6v1h2v1h2v2h-5V7h-3V6h-2Z')+
        p(bud,'M13 4h6v1h2v1h-4V5h-4Z')+r(shine,13,4,3,1)+
        edge(leaf,'M25 5h2V4h2V3h2V2h5v3h-2v2h-4v1h-5Z')+
        p(bud,'M25 6h2V4h2V3h2V2h5v1h-3v1h-2v1h-2v1h-2v1h-2Z')+r(shine,33,2,3,1)+
        r(stem,22,7,4,2)+r(bud,23,8,1,3)+r(bud,24,7,2,1)+
        r(gold,30,13,5,3)+r(boot,32,14,1,1);
      break;
    }
    case 7: { // Chef's toque with a piped band and pleats.
      const linen='#e1e9f7', shadow='#99a8d3';
      headwear=edge(white,'M6 7h1V5h3V4h6v1h2V3h3V2h7v1h3v2h2V4h5v1h2v2h2v4h-2v2h-4v3H12v-3H9v-2H6Z')+
        p(linen,'M7 9h3v2h4V8h2v3h3v-1h3V8h1v3h4V7h2v4h2V9h4V7h3V5h2v2h2v4h-2v2h-4v2H12v-2H9v-2H7Z')+
        p(shadow,'M9 11h3v1h4v1h-4v-1H9ZM33 11h4v-1h3V8h2v3h-2v2h-7Z')+
        p(linen,'M15 5h3v2h-1v2h-1V7h-1ZM31 5h2v1h-1v3h-1V7h-1V6h1Z')+
        r(white,13,10,21,3)+pair(r(linen,17,9,2,4)+r(linen,21,8,1,5))+r(linen,31,10,4,3)+
        r(dye,12,13,24,3)+r(bright,12,13,21,1)+r(low,31,14,5,2)+
        r(gold,14,14,3,2)+r(shine,14,14,2,1);
      break;
    }
    case 8: // Mail carrier. A wax-sealed letter and brass trim above the visor.
      headwear=edge(dye,'M7 7h2V5h4V4h5V3h12v1h5v1h4v2h2v4h-3v2h-3v2H13v-2h-3v-2H7Z')+
        p(bright,'M9 7h3V6h4V5h7v1h-5v1h-4v1H9Z')+
        p(low,'M33 5h5v2h3v4h-3v2h-4V9h-3V7h2Z')+
        r(navy,11,10,26,4)+r(gold,11,11,26,1)+pair(r(gold,10,10,3,3)+r(shine,10,10,2,1))+
        edge(navy,'M13 13h22v2h-2v1h-4v1H16v-1h-5v-2h2Z')+
        r('#5365a6',13,14,19,1)+r('#869dea',14,14,5,1)+
        edge(cream,'M19 5h10v7H19Z')+r(white,19,5,10,3)+
        pair(p(leather,'M19 6h2v1h2v1h1v1h-2V8h-2V7h-1Z'))+
        pair(p('#d6a769','M19 11h1v-1h2v1h-1v1h-2Z'))+r(rose,23,8,2,2)+r('#ffad7f',23,8,1,1);
      break;
    case 9: { // The harbor cat's striped hood, with two little collar bells.
      const orange='#ff9c3a', stripe='#bf5037', fur='#fff4cd', pink='#ff8b8c', teal='#077176';
      const flaps=pair(edge(orange,'M8 10h4v7h-1v6h-1v3H6v-3H5v-8h1v-3h2Z')+
        p(fur,'M10 17h1v6h-1v2H7v-3h1v-3h2Z')+r(stripe,5,17,3,2)+r(stripe,5,21,2,1)+
        edge(teal,'M6 25h5v3H6Z')+r(dye,6,25,5,1)+jewel(8,29,shine)+r(boot,8,30,1,1));
      headwear=flaps+edge(orange,'M7 3h1V2h4v2h2v1h2v2h2V6h3V5h6v1h3v1h2V5h2V4h2V2h4v1h1v13h-4v1h-3v-2H14v2h-3v-1H7Z')+
        pair(p(stripe,'M9 5h2v1h2v2h2v2h-4v1H9Z M18 7h2V6h1v3h-3Z')+
          p(pink,'M10 6h1v1h1v2h2v1h-3v1h-1Z')+r(shine,8,2,3,1)+
          r(ink,16,10,3,3)+r(white,16,10,1,1)+r(pink,13,13,3,2)+r(stripe,7,12,4,1)+r(stripe,7,14,5,1)+
          p(fur,'M18 13h2v-2h2v-1h2v5h-6Z')+r(ink,21,13,2,1))+
        r(stripe,23,5,2,4)+r(ink,23,12,2,1)+r(ink,22,11,4,1);
      break;
    }
    case 10: { // Melody cans. Enameled cups and a pair of musical notes.
      const violet='#653273', aqua='#5effe3', pink='#f778b9';
      const note=(x,y,c)=>at(x,y,edge(c,'M0 0h4v2H2v5H1v1h-3V5h2Z')+r(white,-1,5,1,1));
      headwear=pair(edge(violet,'M8 19v-8h2V8h3V6h4V4h7v4h-6v2h-3v2h-2v7Z')+
        p(dye,'M9 16v-5h2V8h3V6h4V4h6v2h-5v2h-4v2h-2v2h-2v4Z')+
        r(bright,17,5,7,1)+r(pink,10,11,2,4)+
        edge(navy,'M7 15h4v1h1v9h-1v2H6v-2H4v-8h3Z')+
        r(low,5,17,4,8)+r(dye,5,17,4,6)+r(bright,6,17,3,2)+
        r(violet,9,16,2,10)+r(pink,10,17,1,7)+r(gold,7,15,3,2)+
        r(aqua,6,20,1,3)+r(white,8,19,1,5)+r(aqua,4,21,1,1))+
        r(violet,23,4,2,4)+r(dye,23,4,2,2)+r(bright,23,5,2,1)+
        note(4,4,aqua)+note(41,2,pink);
      break;
    }
    case 11: { // Newsboy cap. A folded front page tucked into the hatband.
      const wool='#9a5542', check='#633643', tweed='#edac62';
      headwear=edge(wool,'M6 8h2V6h4V4h6V3h11v1h7v2h3v2h3v5h-4v2H10v-2H6Z')+
        p(tweed,'M8 7h5V5h5V4h9v1h-7v2h-4v2h-4v2H7V8h1Z')+
        p(check,'M6 12h9v-2h9V9h6V7h5V6h3v2h-5v2h-5v2h-8v2H9v-1H6Z M14 4h2v3h2v2h2v2h-3V9h-2V7h-1Z')+
        r(cream,10,7,4,1)+r(gold,15,5,4,1)+r(gold,21,4,6,1)+
        r(low,10,11,28,4)+r(dye,10,11,27,2)+r(bright,11,11,17,1)+r(gold,13,12,2,2)+
        edge(check,'M10 14h24v2h-4v1H15v-1H9v-1h1Z')+
        r(wool,11,14,19,1)+r(tweed,13,14,6,1)+
        edge(cream,'M30 3h11v9h-2v2H30Z')+r(white,30,3,9,9)+
        r('#e7ac77',39,3,2,9)+r(boot,31,4,7,2)+r(rose,31,7,3,3)+
        r(navy,35,7,3,1)+r(navy,35,9,3,1)+r(wool,31,11,7,1)+r(gold,31,12,8,1);
      break;
    }
    case 12: { // Studio headset with a flexible boom, foam tip and recording lamp.
      const steel='#60779e', silver='#b0d4ee', signal='#73fff9';
      headwear=pair(edge(navy,'M9 19V11h2V8h3V6h3V5h7v3h-6v1h-3v2h-2v8Z')+
        p(steel,'M10 17v-6h2V8h3V6h3V5h6v1h-5v2h-3v2h-3v2h-2v5Z')+
        r(silver,16,6,6,1)+r(dye,10,12,2,4)+
        edge(navy,'M7 15h4v2h1v8H7v-2H6v-6h1Z')+
        r(steel,7,16,3,7)+r(silver,7,17,1,5)+r(low,10,17,1,7)+r(signal,8,18,1,3))+
        r(navy,23,5,2,3)+r(steel,23,5,2,1)+edge(dark,'M38 16h4v1h1v6h-1v2h-4Z')+r(dye,38,17,4,6)+r(bright,38,17,3,3)+
        r(ink,38,18,3,4)+r(rose,39,19,2,2)+r(shine,39,19,1,1)+
        edge(steel,'M40 23h2v4h-2v2h-7v-2h6v-1h1Z')+r(silver,35,27,5,1)+
        edge(navy,'M29 26h5v1h1v3h-1v1h-5v-1h-1v-3h1Z')+r(steel,29,26,5,2)+
        r(silver,29,26,3,1)+r(signal,30,29,3,1);
      break;
    }
    case 13: { // Storm hat. An oilskin sou'wester with rain still running off the brim.
      const oil='#f6b91f', fold='#b96d18', drop='#79deef';
      headwear=pair(edge(boot,'M10 15h2v9h-2Z')+r(fold,10,15,1,8))+
        edge(oil,'M12 10h1V7h2V5h3V3h12v2h3v2h2v3h1v2h5v4h-3v2h-7v-2H17v2h-7v-2H7v-4h5Z')+
        p(shine,'M16 7h3V5h6v1h-4v2h-3v2h-3V8h1Z')+p(fold,'M30 5h2v2h2v5h-4V9h1V7h-1Z')+
        r(fold,23,4,2,8)+r(shine,8,12,23,1)+r(fold,12,14,24,1)+r(fold,8,15,4,1)+r(fold,36,15,4,1)+
        r(drop,4,14,2,3)+r(white,4,14,1,1)+r(drop,42,8,2,3)+r(white,42,8,1,1)+r(drop,42,18,2,3);
      break;
    }
    case 14: { // Bellhop cap. Gold braid, a chin strap and a brass bell on top.
      headwear=pair(r(gold,11,16,1,8)+r(gold,12,23,1,2))+
        edge(dye,'M13 4h22v3h1v9H12V7h1Z')+r(bright,14,5,9,2)+r(low,31,5,4,8)+
        r(gold,12,7,24,1)+r(boot,12,12,24,1)+r(gold,12,13,24,2)+r(shine,12,13,17,1)+
        pair(r(gold,15,9,1,3)+r(gold,18,9,1,3))+
        edge(gold,'M22 1h4v1h2v2h-8V2h2Z')+r(shine,21,2,3,1)+jewel(23,10,rose);
      break;
    }
    case 15: { // Answer cap. A knitted beanie, and the next question already on its way up.
      const aqua='#79f0e2';
      headwear=edge(dye,'M12 13V9h2V7h3V5h14v2h3v2h2v4Z')+p(bright,'M15 9h2V7h5v1h-3v2h-4Z')+
        p(low,'M31 6h2v2h2v5h-4Z')+pair(r(low,20,6,1,6)+r(low,16,8,1,4))+
        edge(low,'M11 12h26v5H11Z')+r(dye,11,12,26,3)+r(bright,11,12,20,1)+pair(r(low,14,13,1,3)+r(low,18,13,1,3)+r(low,22,13,1,3))+
        edge(cream,'M31 1h13v1h1v9h-1v1h-6v2h-2v-2h-5v-1h-1V2h1Z')+r(white,32,2,10,1)+
        p(navy,'M35 3h5v1h1v3h-2v1h-2V6h2V5h-2v1h-2Z')+r(navy,37,9,2,2)+
        edge(aqua,'M7 5h4v4H7Z')+r(white,7,5,2,1);
      break;
    }
    case 16: { // Showrunner's top hat. A dyed band, a tucked ticket and one stage spark.
      const silk='#39335c', sheen='#6f69a5';
      headwear=edge(silk,'M14 1h20v11h6v4h-3v1H11v-1H8v-4h6Z')+r(sheen,14,1,20,1)+
        r(sheen,16,3,2,6)+r(sheen,19,3,1,4)+r('#292343',31,2,3,10)+
        r(dye,14,8,20,4)+r(bright,14,8,14,1)+r(low,14,11,20,1)+r(sheen,8,12,20,1)+r('#292343',11,15,26,1)+
        edge(cream,'M29 3h7v8h-7Z')+r(white,29,3,6,2)+r(rose,30,5,5,1)+r(rose,30,7,3,1)+r(gold,30,9,5,1)+
        glint(8,5,shine);
      break;
    }
  }
  return `<g shape-rendering="crispEdges">${back}${legs}${sleeves}${coat}${clothes}${turn(tilt,24,31,rear+face+bangs+braid+headwear)}</g>`;
}
