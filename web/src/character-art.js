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
  const style=index(look.style,5), outfit=index(look.outfit,7), hat=index(look.hat,5);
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
  const pair=art=>art+`<g transform="translate(48 0) scale(-1 1)">${art}</g>`;
  const at=(x,y,art)=>`<g transform="translate(${x} ${y})">${art}</g>`;
  const glint=(x,y,c=shine)=>at(x,y,p(c,'M0 -2h1v2h2v1h-2v2h-1v-2h-2v-1h2Z'));
  const jewel=(x,y,c)=>at(x,y,p(gold,'M-1 -2h3v1h1v3H2v1h-3v-1h-1v-3h1Z')+r(c,-1,-1,3,3)+r(white,-1,-1,1,1));
  const flower=(x,y)=>at(x,y,edge('#ff7083','M-1 -4h3v2h2v1h1v3H3v2H0V3h-1v1h-2V2h-1v-3h2v-1h1Z')+
    p('#ffac92','M-1 -4h3v2h-3zM-4 -1h2v2h-2z')+r(gold,-1,-1,3,3)+r(shine,-1,-1,2,1));

  // Boots and sleeves share seams so all costumes fit the same silhouette.
  const legs=pair(edge(pants,'M17 43h6v9h-6V49h-1v-4h1Z')+r('#6b5d7e',17,45,3,4)+
    edge(boot,'M16 49h7v5H14v-3h2Z')+r(leather,16,49,7,1)+r(leather,15,51,4,2)+r(gold,20,50,2,1));
  const armColor=[dye,cream,skin,low,navy,dye,cream,dark][outfit];
  const sleeves=pair(edge(armColor,'M15 33h4v8h-2v3h-6v-7h2v-2h2Z')+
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
        pair(r(boot,11,41,6,4)+r(gold,11,42,6,1));
      break;
    case 3: // A bound notebook with gilded corners.
      clothes=collar+waist+r(cream,22,34,4,7)+r(gold,22,35,4,1)+
        edge('#844056','M10 38h8v10h-8Z')+r(cream,11,39,7,2)+r(gold,11,42,1,5)+r(gold,14,43,2,2)+
        p(white,'M16 39v-4h1v-2h2v-1h3v3h-1v2h-2v1h-2v1Z')+r(leather,16,38,1,3);
      break;
    case 4:
      clothes=pair(p(navy,'M16 33h4v2h2v2h2v3h-2v5h-6Z')+r(gold,18,38,2,2)+r(gold,18,42,2,2)+
        r(gold,13,34,5,2)+r(gold,13,36,1,2)+r(gold,15,36,1,2)+r(gold,11,41,6,1))+
        collar+r(cream,22,35,4,4)+jewel(23,36,rose)+waist;
      break;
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
  }
  const face=pair(edge(tans,'M9 22h5v5h-4v-1H9Z')+r(skin,9,23,3,2))+
    edge(tans,'M16 10h16v2h3v3h1v12h-2v2h-3v2H17v-2h-3v-2h-2V15h1v-3h3Z')+
    p(skin,'M16 11h16v3h2v12h-2v2h-3v2H17v-2h-2v-2h-2V14h3Z')+
    pair(r(ink,17,21,3,5)+r(ink,16,21,1,1)+r(white,17,21,2,2)+r('#815771',18,25,1,1)+
      r(blush,14,25,3,2)+r(sun,15,25,1,1)+r(root,17,18,4,1))+
    p(ink,'M21 26h2v1h2v-1h2v2h-1v1h-4v-1h-1Z')+r('#ff8980',23,28,2,1);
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
      rear=edge(hair,'M18 3h2V2h8v1h3v2h1v5H16V5h2Z')+r(gloss,19,4,5,2)+r(dye,17,7,14,2);
      bangs=cap+lock+pair(r(root,11,17,2,5));
      break;
    case 5:
      bangs=edge(root,'M17 9h14v1h3v2h2v3h1v6h-2v-4h-2v-3H15v3h-2v4h-2v-6h1v-3h2v-2h3Z')+
        r(hair,15,11,17,2)+r(hair,18,9,12,2)+r(gloss,18,10,4,1);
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
  }
  return `<g shape-rendering="crispEdges">${back}${legs}${sleeves}${coat}${clothes}${rear}${face}${bangs}${braid}${headwear}</g>`;
}
