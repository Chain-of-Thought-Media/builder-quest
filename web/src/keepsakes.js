// Story Walk keepsakes share a 24 × 24 grid. Every color and shape travels
// with its drawing so it renders the same in a choice button and a printed page.
function keepsakeIcon(id){
  const ink='#241934', white='#fffdf3', cream='#fff1c1', honey='#ffd370', light='#fff798';
  const amber='#f8a42d', copper='#bc5731', brown='#78374a', red='#d72850', coral='#ff624b';
  const sea='#12a3a5', mint='#67eee0', blue='#34599b', night='#242d63';
  const purple='#7034af', lilac='#b17bff', pink='#ff95ad', green='#379342', lime='#9dde39';
  const p=(fill,d)=>`<path fill="${fill}" d="${d}"/>`;
  const box=(c,x,y,w,h)=>p(c,`M${x} ${y}h${w}v${h}h-${w}Z`);
  const rim=(fill,d)=>`<path stroke="${ink}" stroke-width="2" paint-order="stroke" fill="${fill}" d="${d}"/>`;
  const pair=art=>art+`<g transform="translate(24 0) scale(-1 1)">${art}</g>`;
  const glint=(x,y,c=light)=>p(c,`M${x} ${y-2}h1v2h2v1h-2v2h-1v-2h-2v-1h2Z`);
  let icon;
  switch(id){
    // Workshop
    case 'clock':
      icon=pair(rim(blue,'M6 17h3v3H7v2H4v-2h2Z')+
          rim(amber,'M2 5h1V3h2V2h4v2h1v2H7v2H5v1H2Z')+
          p(light,'M3 5h1V4h1V3h3v1H6v1H5v1H3Z'))+
        box(ink,11,2,2,4)+box(ink,10,2,4,1)+
        rim(sea,'M9 4h6v1h3v2h2v3h1v5h-1v3h-2v2h-3v1H9v-1H6v-2H4v-3H3v-5h1V7h2V5h3Z')+
        p(mint,'M4 10h1V8h2V6h3V5h5v2h-5v1H8v2H6v4H4Z')+
        p(blue,'M8 19h7v-1h2v-2h2v-5h2v4h-1v3h-2v2h-3v1H9v-1H8Z')+
        rim(cream,'M9 7h6v1h2v2h1v5h-1v2h-2v1H9v-1H7v-2H6v-5h1V8h2Z')+
        p(white,'M9 7h5v2h-3v2H9v2H6v-3h1V8h2Z')+
        pair(box(copper,7,12,1,1))+box(copper,11,16,2,1)+
        p(ink,'M11 8h2v6H9v-2h2Z')+box(red,11,12,2,2);
      break;
    case 'lantern':
      icon=rim(blue,'M8 4h1V3h1V2h4v1h1v1h1v4H8Z')+box(ink,10,4,4,3)+box('#5b94ff',10,2,3,1)+
        rim(night,'M5 8h14v12H5Z')+box(blue,7,9,10,10)+
        box('#549afc',7,10,10,5)+box(mint,8,10,1,4)+
        p('#17e4ff','M9 17v-3h1v-2h2v-2h1v3h2v2h1v3H9Z')+
        p('#beffff','M10 18v-3h2v-2h1v2h1v3Z')+box(white,11,16,2,2)+
        rim(blue,'M5 8h1V7h2V6h8v1h2v1h1v1H5Z')+box(mint,8,7,4,1)+box('#5b94ff',5,8,13,1)+
        rim(blue,'M4 20h2v-2h12v2h2v2H4Z')+box('#5b94ff',6,19,11,2)+box(mint,5,20,4,1)+
        box(honey,11,19,2,2)+glint(3,13,mint)+glint(20,11,'#65dcff');
      break;
    case 'key':
      icon=rim('#eb8243','M2 19h2v-2h2v-2h2v-2h2v-2h2V9h3v3h-1v1h-2v2h2v3h-3v-2H9v2H8v1h2v3H7v-2H5v2H2Z')+
        p(copper,'M2 21h2v-2h2v-2h2v-2h2v-2h2v-2h2v3h-2v1h-1v1H9v2H8v1H6v1H5v2H2Z')+
        p(honey,'M2 19h2v-2h2v-2h2v-2h2v-2h2v2h-2v2H8v2H6v2H4v2H2Z')+
        rim('#eb8243','M11 6h2V4h2V2h5v1h1v1h1v5h-2v2h-2v2h-5v-2h-2Z')+
        p(honey,'M11 6h2V4h2V2h5v2h-4v2h-2v4h-3Z')+
        p(copper,'M13 11h5V9h2V6h2v3h-2v2h-2v2h-5Z')+
        rim(red,'M15 6h1V5h3v3h-1v1h-3Z')+box(pink,16,5,2,2)+box(white,16,5,1,1)+
        box(honey,11,15,2,1)+box(honey,7,19,2,1)+box(white,13,5,2,1)+glint(20,17,amber);
      break;
    // Library
    case 'book':
      icon=rim(night,'M4 3h2V2h13v2h1v17H6v-1H4Z')+
        p(cream,'M5 17h13v3H6v-1H5Z')+box(honey,6,19,11,1)+box(white,6,17,11,1)+
        rim(purple,'M4 4h1V3h14v13H6v1H4Z')+
        box(lilac,5,3,13,1)+box('#543082',4,5,3,11)+box(lilac,5,5,1,10)+
        box(ink,7,4,1,12)+box(honey,4,6,3,2)+box(amber,4,13,3,2)+
        p(amber,'M16 3h3v3h-1V5h-2ZM16 15h2v-2h1v3h-3Z')+
        p(honey,'M12 6h2v2h2v2h-2v2h-2v-2h-2V8h2Z')+box(white,12,8,2,2)+
        rim(red,'M10 17h4v5h-1v-1h-2v1h-1Z')+box(coral,10,17,2,3);
      break;
    case 'quill':
      icon=rim(lilac,'M7 15v-5h2V8h2V6h2V4h3V3h2V2h4v6h-2v2h-2v2h-3v2h-4v2H7Z')+
        p(purple,'M8 14h3v-2h2v-2h3V8h3V6h3v2h-2v2h-2v2h-3v2h-4v2H8Z')+
        p('#ebd4ff','M7 12v-2h2V8h2V6h2V4h3V3h2V2h4v1h-3v1h-3v2h-2v2h-2v2h-2v2Z')+
        p(ink,'M16 9h5v1h-5ZM12 12h3v1h-3Z')+
        p(white,'M7 16h1v-2h2v-2h2v-2h2V8h2V6h2V5h1v2h-2v2h-2v2h-2v2h-2v2H9v2H7Z')+
        rim(blue,'M2 18h2v-3h6v3h2v3h-1v1H3v-1H2Z')+
        box(night,4,18,8,3)+box(amber,4,15,6,2)+box(light,4,15,3,1)+box(mint,3,18,2,2)+
        p('#9560d9','M18 14h2v1h2v2h-2v-1h-1v4h-1v1h-3v-2h1v-1h2Z')+box(lilac,15,19,2,1);
      break;
    case 'envelope':
      icon=rim(honey,'M2 5h20v14H2Z')+
        p(cream,'M2 6h20v10h-3v-2h-3v-2H8v2H5v2H2Z')+
        pair(p(copper,'M2 17h2v-2h3v-2h2v1H8v2H5v2H2Z'))+
        p(cream,'M4 18h2v-2h3v-2h6v2h3v2h2v1H4Z')+
        rim(cream,'M2 5h20v2h-2v2h-3v2h-3v2h-4v-2H7V9H4V7H2Z')+
        p(white,'M2 5h20v1H4v1H2Z')+
        rim(red,'M10 11h4v1h1v4h-1v1h-4v-1H9v-4h1Z')+
        box(coral,10,11,4,4)+box(pink,10,12,2,1)+p(honey,'M10 13h1v1h2v-1h1v2h-1v1h-2v-1h-1Z');
      break;
    // Harbor
    case 'conch':
      icon=rim(pink,'M2 4h4v1h3V4h4V3h2v2h2v2h2v2h2v5h1v4h-2v1h-3v1h-3v1h-3v-1H9v-2H7v-3H5v-3H3V8H2Z')+
        p('#ef5b73','M3 8h2v2h2v2h2v3h3v2h4v2h-2v2h-3v-1H9v-2H7v-3H5v-3H3Z')+
        p(cream,'M2 4h4v1H4v2H2ZM5 10V7h2V5h2v2H8v3ZM8 13V9h2V7h2V5h3v2h-2v1h-2v2h-1v3Z')+
        p(red,'M5 10h1V8h2V6h1v3H7v2H5ZM9 14h1v-3h2V9h2V8h2v2h-2v1h-2v4H9Z')+
        rim(cream,'M11 14h2v-3h2V9h2V8h2v2h2v4h1v4h-2v1h-3v1h-4v-2h-2Z')+
        p(brown,'M14 14h1v-2h2v-1h1v2h2v4h-3v1h-3Z')+
        p(coral,'M14 16h2v-2h2v1h2v2h-3v1h-3Z')+
        box(pink,15,17,2,1)+box(white,14,11,1,2)+glint(20,4,amber);
      break;
    case 'compass':
      icon=rim(amber,'M9 2h6v5H9Z')+box(ink,11,3,2,2)+
        rim(amber,'M8 5h8v1h2v2h2v2h1v7h-1v2h-2v2h-2v1H8v-1H6v-2H4v-2H3v-7h1V8h2V6h2Z')+
        p(copper,'M8 20h7v-1h2v-2h2v-5h2v5h-1v2h-2v2h-2v1H8Z')+
        p(light,'M3 10h1V8h2V6h2V5h7v1H9v1H7v2H5v4H3Z')+
        rim(night,'M9 7h6v1h2v2h1v1h1v5h-1v1h-1v2h-2v1H9v-1H7v-2H6v-1H5v-5h1v-1h1V8h2Z')+
        pair(box(mint,5,13,2,1))+box(mint,11,7,2,2)+box(mint,11,18,2,2)+
        p(white,'M7 18v-2h1v-2h2v-2h2v1h2v2h-2v1h-2v1H9v1Z')+
        p(coral,'M10 12h2v-2h2V9h3v2h-1v2h-2v2h-2v-1h-2Z')+
        box(ink,10,12,4,3)+box(honey,11,12,2,2)+box(white,11,12,1,1)+glint(3,4,amber);
      break;
    case 'bottle':
      icon=rim(copper,'M9 2h6v4H9Z')+box(amber,9,2,4,3)+box(brown,11,3,3,2)+box(cream,13,4,1,1)+
        rim(sea,'M8 6h8v2h-1v2h2v2h2v8h-1v2H6v-2H5v-8h2v-2h2V8H8Z')+
        p(mint,'M8 6h8v1H8ZM9 8h4v3h3v2h1v6h-1v1H7v-7h1v-2h1Z')+
        box(blue,9,8,6,1)+box(blue,6,13,12,8)+box(night,7,16,10,4)+
        p(lilac,'M6 14h1v-2h2v-1h5v1h2v1h2v2H6Z')+
        p('#e0dbff','M7 13h1v-2h2v-1h3v1h2v2h-3v1H7Z')+
        p(honey,'M12 12h3v1h-1v1h-1v1h2v1h-1v1h-1v1h-1v1h-2v-1h1v-2H9v-1h1v-1h1v-1h1Z')+
        box(light,10,15,3,1)+box(light,12,13,1,2)+box(white,6,13,1,4)+box(white,7,12,1,2)+
        box(mint,8,20,6,1)+glint(19,8,white)+glint(4,8,mint);
      break;
    // Market
    case 'apple':
      icon=rim(copper,'M8 3h2v2h2v5h-2V6H8Z')+
        rim(green,'M12 6h1V4h2V3h6v2h-1v2h-3v1h-5Z')+
        p(lime,'M13 6V5h2V4h2V3h4v1h-2v1h-3v1Z')+box(light,17,3,2,1)+
        rim(red,'M3 11h1V9h2V8h4v1h4V8h4v1h2v2h1v6h-1v2h-2v2h-2v1h-3v-1h-2v1H8v-1H6v-2H4v-2H3Z')+
        p('#99214a','M19 12h2v5h-1v2h-2v2h-2v1h-3v-1h-2v1H8v-1H6v-2h4v1h5v-2h2v-2h2Z')+
        p(coral,'M3 11h1V9h2V8h4v1h4v1h-3v2H9v3H7v2H3Z')+
        p('#ffac77','M4 11h1V9h4v2H7v2H6v2H4Z')+
        box(white,6,10,2,2)+box(white,5,12,1,2)+box(pink,16,9,2,1)+box(brown,10,9,4,1)+
        glint(13,14)+box(cream,10,16,1,1)+box(cream,11,12,1,1)+box(pink,17,15,1,2);
      break;
    case 'seed':
      icon=rim(green,'M11 7h2v9h-2Z')+
        rim(green,'M2 4h5v1h2v1h2v2h1v3H7v-1H5V9H4V7H2Z')+
        p(lime,'M2 4h5v1h2v1h1v2H7V7H5V6H2Z')+box(light,3,4,3,1)+
        rim(green,'M12 6h2V4h2V3h2V2h4v4h-2v2h-2v1h-6Z')+
        p(lime,'M13 7V6h1V4h2V3h2V2h4v1h-2v2h-3v1h-2v1Z')+box(light,18,2,3,1)+
        box(lime,11,9,1,5)+
        rim(blue,'M6 17h1v-2h2v-1h2v-1h5v1h2v2h1v3h-2v2h-3v1H8v-1H6Z')+
        p(night,'M6 19h4v1h3v-1h3v-2h3v2h-2v2h-3v1H8v-1H6Z')+
        p('#6e7ae2','M6 17h1v-2h2v-1h2v-1h5v1h-3v1h-2v2H9v2H6Z')+
        box(mint,8,15,2,1)+box(cream,7,16,1,2)+
        p(light,'M12 14h3v1h-2v2h1v1h2v-1h1v2h-1v1h-4v-1h-1v-4h1Z')+glint(19,12,amber);
      break;
    case 'bell':
      icon=rim(copper,'M10 18h4v3h-1v1h-2v-1h-1Z')+box(honey,10,19,2,2)+
        rim(amber,'M3 18v-2h2v-2h1V9h1V7h2V5h6v2h2v2h1v5h1v2h2v2Z')+
        p(copper,'M15 7h2v2h1v5h1v2h2v2H3v-1h14v-2h-2Z')+
        p(honey,'M5 14h1V9h1V7h2V6h4v2h-2v2H9v4H8v2H5Z')+
        box(light,7,10,1,4)+box(light,4,16,12,1)+box(white,7,11,1,2)+
        pair(rim(red,'M5 2h3v1h2v1h2v2H9v1H5Z')+box(coral,5,2,3,2)+box(pink,5,2,2,1))+
        rim(coral,'M11 3h2v3h-2Z')+box(honey,11,3,1,1)+glint(16,12);
      break;
    // Stage
    case 'mask':
      icon=rim('#ed6035','M2 3h2v1h2v2h2v1h2V6h4v1h2V6h2V4h2V3h2v9h-1v3h-2v2h-3v2h-2v2h-4v-2H8v-2H5v-2H3v-3H2Z')+
        pair(p(copper,'M2 11h2v3h3v2h2v2h2v2h-1v-1H8v-2H5v-2H3v-3H2Z')+
          p(brown,'M3 5h1v1h1v1h2v2H3Z')+box(pink,3,7,2,2)+
          p(cream,'M3 11h3v1h3v2h2v1h1v5h-2v-2H8v-2H5v-2H3Z')+
          p(white,'M4 12h1v2h2v1H5v-1H4Z')+
          p(ink,'M5 10h2v1h2v1h1v2H7v-1H6v-1H5Z')+
          box(red,6,15,2,1)+box(white,7,11,1,1))+
        box(ink,10,17,4,2)+box(ink,11,19,2,1)+glint(11,9);
      break;
    case 'ticket':
      icon=rim(amber,'M2 5h20v5h-2v4h2v5H2v-5h2v-4H2Z')+
        box(copper,4,17,16,2)+box(light,3,5,17,1)+box(honey,5,7,9,10)+box(white,6,7,8,1)+
        p(ink,'M15 5h1v2h-1ZM15 8h1v2h-1ZM15 11h1v2h-1ZM15 14h1v2h-1ZM15 17h1v2h-1Z')+
        box(honey,17,7,2,10)+box(white,17,8,2,2)+box(copper,17,13,2,2)+
        p(red,'M9 8h1v2h3v2h-1v1h-1v1h1v2h-2v-1H9v1H7v-2h1v-1H7v-1H6v-2h3Z')+
        box(coral,8,10,2,2)+glint(19,5,light);
      break;
    case 'star':
      icon=rim(amber,'M2 9h6V7h1V5h1V3h1V2h2v1h1v2h1v2h1v2h6v3h-2v2h-2v2h1v5h-3v-1h-2v-1h-4v1H8v1H5v-5h1v-2H4v-2H2Z')+
        p(honey,'M2 9h6V7h1V5h1V3h1V2h1v10H8v2H6v-2H4v-1H2ZM12 12h8v1h-2v2h-2v2h-2v-3h-2Z')+
        p(copper,'M20 12h2v-2h-1v1h-1ZM18 14h-2v2h1v3h-3v1h2v1h3v-5h-1ZM5 19h3v-2h2v-2h2v4h-2v1H8v1H5Z')+
        p(light,'M4 9h4V7h1V5h1V3h1v5h-1v2H4ZM7 18v-3h2v-2h2v2H9v2H8v1Z')+
        box(white,5,9,3,1)+glint(12,11,white)+glint(20,5,honey)+glint(3,17,amber);
      break;
    default:
      icon=rim(red,'M4 10h16v11H4Z')+rim(coral,'M3 7h18v4H3Z')+
        pair(rim(amber,'M6 3h3v1h2v1h1v2H6Z')+box(light,6,3,2,1))+
        box(honey,10,7,4,14)+box(light,10,7,1,14)+box(amber,10,11,4,2);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" viewBox="0 0 24 24" shape-rendering="crispEdges">${icon}</svg>`;
}
