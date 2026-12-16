// Ada's amber compass, quill and double braid are also legible on the tiny badge
// stamp. Keep a complete static SVG frame for the game's PNG export.
function adaFace(size=40, mood='welcome'){
  const thinking = mood==='thinking', warm = mood==='encourage', happy = mood==='delight';
  const pose = thinking ? 'thinking' : warm ? 'encourage' : happy ? 'delight' : 'welcome';
  const eyes = happy
    ? '<path d="M11 23v-2h1v-1h2v1h1v2h-1v-1h-2v1zm10 0v-2h1v-1h2v1h1v2h-1v-1h-2v1z"/>'
    : `<g class="ada-eyes" transform="translate(${thinking?1:0} ${thinking?1:0})">
        <path d="M12 20h2v3h-2zm10 0h2v3h-2z"/>
        <path fill="#fff9db" d="M12 20h1v1h-1zm10 0h1v1h-1z"/>
      </g><path class="ada-blink" opacity="0" d="M11 22h4v1h-4zm10 0h4v1h-4z"/>`;
  const smile = thinking ? 'M17 26h3v1h-3z' : happy ? 'M15 25h6v2h-1v1h-4v-1h-1z' :
    warm ? 'M16 26h3v-1h1v2h-4z' : 'M15 25h1v1h4v-1h1v2h-6z';
  return `<svg class="ada-face" data-mood="${pose}" width="${Number(size)}" height="${Number(size)}" viewBox="0 0 36 36" shape-rendering="crispEdges" fill="#211630" aria-hidden="true">
    <path d="M6 16h24v5h1v4h-1v3h2v4h-1v4H5v-4H4v-4h2v-3H5v-4h1z"/>
    <path fill="#7d3743" d="M7 16h22v9h-1v3h2v3h-7v-2H13v2H6v-3h2v-3H7z"/>
    <path fill="#c85c42" d="M8 17h8v1h-3v1h-2v2H8zm15 0h5v4h-2v-2h-3zM8 24h2v2H8zm18 0h2v2h-2zM7 28h3v2H7zm19 0h3v2h-3z"/>
    <path fill="#e58c66" d="M14 17h8v1h2v1h2v4h2v2h-2v2h-2v2h-3v2h-6v-2h-3v-2h-2v-2H8v-2h2v-4h2v-1h2z"/>
    <path fill="#ffcf98" d="M14 18h8v1h3v7h-2v2h-2v1h-6v-1h-2v-2h-2v-7h3z"/>
    <path fill="#f28d7d" d="M10 24h4v1h-4zm12 0h4v1h-4zM17 23h2v1h-2z"/>
    <path fill="#7b3341" d="${smile}"/>
    ${happy?'<path fill="#ff8e86" d="M16 27h4v1h-4z"/>':''}
    <path fill="#72293a" d="${warm?'M11 18h2v-1h2v1h-2v1h-2zm10-1h2v1h2v1h-2v-1h-2z':'M11 18h4v1h-4zm10 0h4v1h-4z'}"/>
    ${eyes}
    <path fill="#5d2838" d="M8 20h1v-1h7v1h4v-1h7v1h1v1h-1v2h-1v1h-6v-1h-1v-2h-2v2h-1v1h-6v-1H9v-2H8zm2 0v3h6v-3zm10 0v3h6v-3z" fill-rule="evenodd"/>
    <path fill="#ffeda5" d="M10 19h3v1h-3zm10 0h3v1h-3zM8 26h2v2H8zm18 0h2v2h-2z"/>
    <path d="M11 29h3v1h8v-1h3v1h3v2h2v4H6v-4h2v-2h3z"/>
    <path fill="#7242a3" d="M10 31h16v1h2v1h1v3H7v-3h1v-1h2z"/>
    <path fill="#ac77df" d="M9 32h3v2h-2v2H8v-3h1zm15 0h3v1h1v3h-2v-2h-2z"/>
    <path fill="#46326c" d="M12 31h12v1h-2v2h-2v2h-4v-2h-2v-2h-2z"/>
    <path fill="#ffcb53" d="M13 30h2v1h6v-1h2v2h-2v1h-2v2h-2v-2h-2v-1h-2z"/>
    <path fill="#fffabb" d="M17 31h2v2h-2z"/>
    <path d="M2 14h3v-1h3v-2h2V9h2V7h2V5h2V3h3V2h6v1h2v2h-4v2h1v2h2v2h1v2h4v1h3v3h-5v1H7v-1H2z"/>
    <path fill="#135368" d="M9 13h2V9h2V7h2V5h2V4h3V3h5v1h-3v3h1v2h2v2h1v2h3v2H9z"/>
    <path fill="#208e89" d="M11 12V9h2V7h2V5h2V4h3V3h3v1h-2v3h1v3H18v2z"/>
    <path fill="#55c8a3" d="M13 9V7h2V5h2V4h3v1h-2v2h-2v2z"/>
    <path fill="#ed9837" d="M9 12h17v2H9z"/>
    <path fill="#ffd365" d="M10 12h10v1H10z"/>
    <path fill="#23998b" d="M3 15h3v-1h24v1h3v1H3z"/>
    <path fill="#70cf9c" d="M6 14h10v1H6z"/>
    <path d="M19 10h2v1h1v1h1v2h-1v1h-1v1h-2v-1h-1v-1h-1v-2h1v-1h1z"/>
    <path fill="#ffc445" d="M19 11h2v1h1v2h-1v1h-2v-1h-1v-2h1z"/>
    <path fill="#da4142" d="M19 12h2v2h-2z"/>
    <path class="ada-glint" fill="#fff9c8" d="M19 12h1v1h-1z"/>
    <g class="ada-quill">
      <path d="M6 4h3v1h2v2h1v5H8v-1H6V9H5V5h1z"/>
      <path fill="#ee704f" d="M6 5h3v1h1v1h1v4H9v-1H7V9H6z"/>
      <path fill="#fff0a9" d="M6 5h1v2h1v1h1v1h1v2h1v2h-1v-2H9v-1H8V9H7V7H6z"/>
    </g>
  </svg>`;
}

function adaReact(mood, container=document){
  const portrait=container.querySelector('.ada-study .ada-face');
  if (portrait) portrait.outerHTML=adaFace(54,mood);
}

// A warm reading room overlooking the harbor. All geometry uses whole-pixel
// coordinates. Only the sky, distant lights and water change after dark.
function adaStudy(mood='welcome'){
  const night=isMoonlit();
  const ink='#251934', dark='#472441', oak='#8d4537', honey='#d67d42', gold='#ffbb48', ivory='#fff3be';
  const rect=(x,y,w,h,c)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;
  const path=(d,c)=>`<path fill="${c}" d="${d}"/>`;
  const group=(x,y,art,cls='')=>`<g class="${cls}" transform="translate(${x} ${y})">${art}</g>`;
  const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
  const sparkle=(x,y)=>group(x,y,path('M-1 -3h2v2h2v2h-2v2h-2v-2h-2v-2h2z',ivory),'ada-star');
  const bookColors=['#258f80','#df6052','#4c7391','#794c9a','#dd8d34','#be4657'];
  function books(x,offset){
    return group(x,0,rect(0,0,60,60,ink)+repeat(3,row=>{
      const shelf=16+row*18;
      return repeat(11,i=>{
        const n=i*7+row*13+offset;
        const height=8+(n*3)%8;
        return group(3+i*5,shelf-height,
          rect(0,0,4,height,bookColors[n%6])+rect(0,0,1,height,'#ffffff35')+
          rect(0,2,4,1,'#ffc970')+rect(0,height-2,4,1,dark)+
          (n%3===2 ? rect(1,4,2,3,ivory):''));
      })+rect(0,shelf,60,4,oak)+rect(0,shelf,60,1,honey);
    })+rect(0,0,3,60,oak)+rect(58,0,2,60,oak));
  }
  function windowPane(x){
    const top=night?'#392f72':'#67bcdd';
    return group(x,0,
      path('M0 54V16h3v-5h5V8h6V5h16v3h6v3h5v5h3v38z',ink)+
      path('M3 51V17h3v-4h5v-3h5V8h12v2h5v3h5v4h3v34z',top)+
      rect(3,23,38,15,night?'#7867ac':'#f3c98b')+
      path('M3 37v-7h4v-3h6v-3h4v3h5v4h4v-3h3v-3h5v3h3v3h4v6z',night?'#423e80':'#74ad9b')+
      path('M3 39v-4h5v-2h6v2h5v-3h6v-2h4v3h8v-1h4v7z',night?'#243568':'#317973')+
      rect(3,39,38,12,night?'#244f76':'#32a0b7')+
      repeat(7,i=>rect(4+(i*9)%32,40+i,4,1,i%2?'#eec790':'#a4e9ef'))+
      (night? sparkle(12,17)+sparkle(33,21)+rect(26,13,1,1,ivory) :
        path('M7 17h4v-2h4v2h3v2H7zm19 3h3v-2h5v2h3v1H26z',ivory))+
      (x===176?path('M27 38h10v1H27zM29 29h6v9h-6z',ivory)+rect(30,31,4,3,night?gold:ink)+
        path('M28 29v-2h2v-2h1v-2h2v2h1v2h2v2z','#bd5450'): '')+
      rect(4,19,36,2,oak)+rect(21,7,2,44,oak)+rect(0,50,44,3,honey)+rect(-2,53,48,3,dark));
  }
  const lamp=group(94,39,
    rect(-2,-40,4,29,ink)+rect(-4,-12,8,4,honey)+rect(-6,-9,12,14,ink)+
    rect(-5,-8,10,11,gold)+rect(-3,-6,6,8,ivory)+rect(-7,-9,14,2,dark)+
    rect(-7,3,14,2,oak)+rect(-2,5,4,3,gold)+
    '<g class="ada-light" opacity=".17"><circle r="21" cy="-3" fill="#ffb52d"/><circle r="13" cy="-3" fill="#fff684"/></g>');
  const tea=group(104,64,
    rect(-8,0,16,2,ink)+rect(-5,-8,10,8,ink)+rect(5,-7,3,5,ink)+
    rect(-4,-7,8,6,'#e86f47')+rect(-4,-7,8,1,ivory)+rect(-3,-5,1,3,'#ffbf7e')+rect(5,-6,2,3,honey)+
    '<g class="ada-steam">'+path('M-2 -10v-3h-2v-3h2v-3h1v3h-1v2h1v4zm4-1v-3h1v-3h1v4H3v2z',ivory)+'</g>');
  const journal=group(144,65,rect(-25,-4,50,10,ink)+rect(-23,-5,46,9,'#df9b57')+
    path('M-21 2v-9h15v1h5v9h-5V2zM1 3v-9h5v-1h15v9H6v1z',ivory)+
    repeat(3,i=>rect(-18,-5+i*2,14-i*2,1,'#bc8151')+rect(5,-5+i*2,12-i,1,'#bc8151'))+
    rect(1,1,2,6,'#d4484d'));
  const pen=group(175,67,rect(-4,-6,9,7,ink)+rect(-3,-5,7,5,'#554279')+rect(-2,-8,5,3,ink)+
    rect(-2,-5,3,1,ivory)+path('M0 -7v-4h2v-4h2v-4h2v-3h4v-2h4v6h-2v4H8v2H5v2H2v3z','#1e626e')+
    path('M4 -13v-5h2v-3h4v-2h3v2h-2v3H9v2H7v3z','#76ddbe')+
    path('M1 -7v-4h2v-4h2v-2h2v-2h1v3H6v2H4v4H2v3z',gold));
  const cat=group(209,66,rect(-14,0,30,2,ink)+
    '<g class="ada-nap">'+path('M-13 0v-6h3v-3h5v-2H7v4h4v-4h2v3h2v8z',ink)+
    path('M-12 0v-5h3v-3h5v-2h7v9zM5 -9h1v3h6v-2h1v2h1v5H5z','#ed8839')+
    path('M-5 -10h2v4h-2zm5 0h2v4H0zM6 -5h2v1H6zm5 0h2v1h-2z',dark)+
    rect(6,-3,7,2,ivory)+rect(9,-3,1,1,ink)+'</g>'+
    rect(-14,-3,17,3,'#e47837')+rect(-14,-3,5,3,ivory));
  const vine=group(5,0,
    rect(0,0,2,41,'#307264')+repeat(8,i=>group(0,3+i*5,
      path(i%2?'M2 0h6v2H6v2H4v1H2z':'M0 0h-4v4h2v1h2z',i%3?'#51b170':'#a6d77c'))));
  const stack=repeat(4,i=>group(48+i%2*4,62-5*i,rect(0,0,26,5,ink)+rect(1,1,24,3,bookColors[i])+rect(4,1,19,2,'#eed088')));
  return `<svg class="ada-study" viewBox="0 0 288 81" preserveAspectRatio="xMidYMid slice" shape-rendering="crispEdges" aria-hidden="true">
    ${rect(0,0,288,81,dark)+repeat(24,i=>rect(i*12,0,10,60,'#603047'))}
    ${books(0,0)+books(228,3)+vine+group(217,0,vine)+windowPane(68)+windowPane(176)}
    ${rect(115,0,58,57,ink)+rect(117,0,54,53,honey)+rect(119,0,50,52,'#15445b')+rect(121,0,46,50,'#19626c')}
    ${repeat(6,i=>sparkle(124+(i%2)*40,6+Math.floor(i/2)*17))}
    ${lamp+group(117,4,adaFace(54,mood),'ada-host')}
    ${rect(0,57,288,24,ink)+rect(0,58,288,16,oak)+rect(0,58,288,2,honey)+rect(0,74,288,2,'#efab5e')+rect(0,76,288,4,dark)}
    ${repeat(21,i=>rect((i*53)%275,61+(i*3)%12,5+i%8,1,'#b85e39'))}
    ${stack+tea+journal+pen+cat}
    ${sparkle(67,24)+sparkle(192,38)+sparkle(220,19)}
  </svg>`;
}
