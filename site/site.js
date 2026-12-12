// The catalog and all the quest pages are ordinary links, including without JS.
const board = document.querySelector('#quests');
const note = document.querySelector('.notice');
let noteTimer;
function announce(message) {
  clearTimeout(noteTimer);
  note.textContent = message;
  noteTimer = setTimeout(() => { note.textContent = ''; }, 4000);
}

// Search terms and self-review ticks belong to this history entry. They never
// go into a URL, a share link, or the game's submission and XP records.
function keepHere(state) {
  try { history.replaceState({...history.state, ...state}, ''); } catch {}
}

function navigation() {
  const toggle = document.querySelector('.menu');
  const bar = document.querySelector('#nav');
  const narrow = matchMedia('(max-width:800px)');
  function setOpen(open) {
    toggle.hidden = !narrow.matches;
    toggle.setAttribute('aria-expanded', open);
    bar.hidden = narrow.matches && !open;
  }
  setOpen(false);
  narrow.addEventListener('change', () => setOpen(false));
  toggle.onclick = () => setOpen(bar.hidden);
  bar.onclick = () => setOpen(false);
  document.addEventListener('click', event => {
    if (!bar.hidden && !event.target.closest('header')) setOpen(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !bar.hidden && narrow.matches) {
      setOpen(false);
      toggle.focus();
    }
  });
}
navigation();

// Only practice bookmarks are shared with the game. Never enumerate storage or
// load a player's work, signed-in account keys or locally saved gallery.
const saveKey = 'bq-saved:local';
const bookmarks = [...document.querySelectorAll('[data-save]')];
function readBookmarks() {
  try {
    const ids = JSON.parse(localStorage.getItem(saveKey) ?? '[]');
    if (Array.isArray(ids) && ids.every(id => typeof id === 'string')) return new Set(ids);
  } catch {}
  // Never overwrite unreadable data with an empty collection.
  return null;
}
function refreshBookmarks() {
  const saved = readBookmarks() ?? new Set();
  for (const button of bookmarks) {
    const active = saved.has(button.dataset.save);
    button.hidden = false;
    button.setAttribute('aria-pressed', active);
    button.title = active ? 'Remove from saved quests' : 'Save in this browser';
    const label = button.querySelector('span');
    if (label) label.textContent = active ? 'Saved' : 'Save quest';
  }
  if (board) board.dispatchEvent(new Event('bookmarks'));
}
for (const button of bookmarks) {
  button.onclick = () => {
    const saved = readBookmarks();
    if (!saved) {
      announce('Couldn’t read saved quests. Check your browser storage.');
      return;
    }
    const add = button.getAttribute('aria-pressed') !== 'true';
    if (add) saved.add(button.dataset.save);
    else saved.delete(button.dataset.save);
    try {
      localStorage.setItem(saveKey, JSON.stringify([...saved]));
    } catch {
      announce('Couldn’t save this change. Check your browser storage.');
      return;
    }
    refreshBookmarks();
    announce(add ? 'Quest saved in this browser.' : 'Quest removed from Saved.');
    // Removing a saved result should leave keyboard focus on the board.
    if (button.closest('.card')?.hidden) board.querySelector('.saved').focus();
  };
}
window.addEventListener('storage', e => {
  if (e.key === saveKey || e.key === null) refreshBookmarks();
});
window.addEventListener('pageshow', refreshBookmarks);
refreshBookmarks();

if (board) {
  const cards = [...board.querySelectorAll('.card')];
  const search = board.querySelector('input');
  const type = board.querySelector('select');
  const tabs = [...board.querySelectorAll('.filters button')];
  const empty = board.querySelector('.empty');
  const status = board.querySelector('#results');
  const saved = board.querySelector('.saved');
  const clear = board.querySelector('.clear');
  const random = document.querySelector('.random');
  const first = cards.filter(card => card.hasAttribute('data-start'));
  const normalize = text => text.toLowerCase().replace(/[’']/g, '').replace(/[-–—]/g, ' ');
  const index = cards.map(card => normalize(card.textContent + ' ' + card.dataset.extra));
  let track = '';
  let onlySaved = false;

  function filter() {
    const words = normalize(search.value).trim().split(/\s+/);
    const count = bookmarks.filter(b => b.getAttribute('aria-pressed') === 'true').length;
    let total = 0;
    for (const tab of tabs) tab.setAttribute('aria-pressed', tab.dataset.track === track);
    cards.forEach((card, i) => {
      const kind = type.value === 'start' ? card.hasAttribute('data-start') :
                   type.value === 'studio' ? card.hasAttribute('data-studio') :
                   !type.value || card.dataset.kind === type.value;
      const picked = !onlySaved || card.querySelector('[data-save][aria-pressed=true]');
      card.hidden = !(picked && kind && (!track || card.dataset.track === track) &&
                      words.every(word => index[i].includes(word)));
      if (!card.hidden) total++;
    });
    saved.setAttribute('aria-pressed', onlySaved);
    saved.querySelector('span').textContent = '(' + count + ')';
    clear.hidden = !(track || onlySaved || search.value || type.value);
    empty.hidden = total > 0;
    const noSaves = onlySaved && count === 0;
    empty.querySelector('h3').textContent = noSaves ? 'No saved quests yet' : 'No matching quests';
    empty.querySelector('p').textContent = noSaves
      ? 'Use the bookmark on a starter quest to keep it in this browser.'
      : 'Try a different track or search term.';
    status.textContent = total + (total === 1 ? ' quest' : ' quests');
    keepHere({track, kind:type.value, search:search.value, onlySaved});
  }

  function restore() {
    const state = history.state;
    if (state) {
      track = state.track || '';
      type.value = state.kind || '';
      search.value = state.search || '';
      onlySaved = !!state.onlySaved;
    }
    filter();
  }

  for (const tab of tabs) tab.onclick = () => { track = tab.dataset.track; filter(); };
  saved.onclick = () => { onlySaved = !onlySaved; filter(); };
  search.oninput = type.onchange = filter;
  search.onkeydown = event => {
    if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault();
      board.querySelector('.card:not([hidden]) a')?.focus();
    }
  };
  clear.onclick = () => {
    search.value = type.value = track = '';
    onlySaved = false;
    filter();
    search.focus();
  };
  random.onclick = () => first[Math.floor(Math.random() * first.length)].querySelector('a').click();
  random.hidden = !first.length;
  board.querySelectorAll('.controls,.filters,.result-row').forEach(row => { row.hidden = false; });
  board.addEventListener('bookmarks', filter);
  restore();
}

const link = document.querySelector('.copy-link');
if (link) {
  link.hidden = false;
  link.onclick = async () => {
    // Share the public quest URL on the active deployment. Drop queries and
    // fragments. A copied staging link should still work for that deployment.
    const url = new URL(location.href);
    url.search = url.hash = '';
    try {
      await navigator.clipboard.writeText(url.href);
      announce('Quest link copied.');
    } catch {
      const field = link.nextElementSibling;
      field.value = url.href;
      field.hidden = false;
      field.select();
      announce('Use your device’s Copy command to copy the selected link.');
    }
  };
}

const checklist = [...document.querySelectorAll('.rubric input')];
if (checklist.length) {
  function review() {
    const ticks = checklist.map(item => item.checked);
    document.querySelector('.check-heading span').textContent =
      ticks.filter(Boolean).length + ' of ' + ticks.length + ' reviewed';
    keepHere({ticks});
  }
  checklist.forEach((item, i) => {
    item.checked = history.state?.ticks?.[i] === true;
    item.addEventListener('change', review);
  });
  review();
}

const copy = document.querySelector('.copy');
if (copy) {
  const prompt = document.querySelector('blockquote');
  const status = copy.nextElementSibling;
  copy.hidden = false;
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(prompt.textContent);
      status.textContent = 'Prompt copied!';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(prompt);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      status.textContent = 'Prompt selected. Use your device’s Copy command.';
    }
  };
}

// Build a tiny transparent sprite sheet at the painting's aspect ratio. Nothing
// samples or transforms the landscape, so the catalog still works as a file.
function harbor(scene) {
  const painting = scene.querySelector('.town');
  const sky = scene.querySelector('.clock');
  const motion = scene.querySelector('.motion');
  const cat = scene.querySelector('.cat');
  const note = scene.querySelector('#cat-note');
  const ideas = [...note.querySelectorAll('.cat-idea')];
  const weather = scene.querySelector('.weather').getContext('2d');
  const kitten = cat.querySelector('canvas').getContext('2d');
  if (!weather || !kitten) return;

  const read = key => { try { return localStorage.getItem(key); } catch { return null; } };
  const remember = (key, value) => { try { localStorage.setItem(key, value); } catch {} };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const day = painting.getAttribute('src');
  let night = false;
  const savedMotion = read('bq-motion');
  let paused = reduced.matches || savedMotion === 'paused';
  let visible = true;
  let time = 0;
  let timer;
  let index = -1;

  function label(button, text) {
    button.title = text;
    button.setAttribute('aria-label', text);
  }

  function draw() {
    drawHarbor(weather, time, night);
    drawMiso(kitten, time, cat.matches(':hover,:focus-visible') || !note.hidden);
  }

  function animate() {
    clearInterval(timer);
    scene.classList.toggle('still', paused);
    label(motion, paused ? 'Play animation' : 'Pause animation');
    if (document.hidden || !visible) return;
    draw();
    if (!paused) timer = setInterval(() => { time += .08; draw(); }, 80);
  }

  motion.onclick = () => {
    paused = !paused;
    remember('bq-motion', paused ? 'paused' : 'playing');
    animate();
  };
  reduced.onchange = () => { paused = reduced.matches || read('bq-motion') === 'paused'; animate(); };
  document.addEventListener('visibilitychange', animate);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      animate();
    }).observe(scene);
  }

  function switchSky(value) {
    if (!scene.dataset.night) return;
    night = value;
    const src = night ? scene.dataset.night : day;
    if (painting.getAttribute('src') !== src) painting.src = src;
    document.documentElement.dataset.sky = night ? 'night' : 'day';
    scene.classList.toggle('night', night);
    label(sky, night ? 'Show town by day' : 'Show town at night');
    draw();
  }
  sky.onclick = () => {
    switchSky(!night);
    remember('bq-sky', night ? 'night' : 'day');
  };
  // A failed optional image mustn't lose the daylight view.
  painting.onerror = () => { if (night) { switchSky(false); sky.hidden = true; } };
  dark.onchange = () => { if (!read('bq-sky')) switchSky(dark.matches); };
  const savedSky = read('bq-sky');
  switchSky(savedSky ? savedSky === 'night' : dark.matches);
  scene.querySelector('.sky-tools').hidden = false;
  sky.hidden = !scene.dataset.night;

  function nextIdea() {
    if (index >= 0) ideas[index].hidden = true;
    index = index < 0 && night ? Math.floor(ideas.length / 2) : (index + 1) % ideas.length;
    ideas[index].hidden = false;
  }
  function reveal(open) {
    cat.setAttribute('aria-expanded', open);
    note.hidden = !open;
    if (open) {
      nextIdea();
      note.focus({preventScroll:true});
    } else cat.focus({preventScroll:true});
    draw();
  }
  cat.hidden = !ideas.length;
  cat.onclick = () => reveal(note.hidden);
  note.querySelector('.dismiss').onclick = () => reveal(false);
  const another = note.querySelector('.another');
  another.hidden = ideas.length < 2;
  another.onclick = nextIdea;
  document.addEventListener('pointerdown', event => {
    if (!note.hidden && !note.contains(event.target) && !cat.contains(event.target)) {
      note.hidden = true;
      cat.setAttribute('aria-expanded', 'false');
      draw();
    }
  });
  scene.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !note.hidden) reveal(false);
  });
  animate();
}

// Each row is one pixel high. Tail and eyelids have independent animation cycles.
const tabby = [
  '..##.......##..',
  '..#o#.....#o#..',
  '..#pp#####pp#..',
  '..#pooboboo#...',
  '.#oooobobooo#..',
  '.#oo#owwo#oo#..',
  '.#oo#wwww#oo#..',
  '.#pwww#wwwpp#..',
  '..#wwwwwwww#...',
  '...#tttttt#....',
  '...#ootgtoo#...',
  '..#ooowwwoo#...',
  '..#boowwwob#...',
  '..#booowwoo#...',
  '..#oww#o#ww#...',
  '..##########...'
];
function drawMiso(ctx, t, happy) {
  const palette = {'#':'#221631',o:'#ff9c3a',b:'#bf5037',w:'#fff4cd',p:'#ff8b8c',t:'#077176',g:'#ffc938'};
  const pixel = (x,y,w,h,c) => { ctx.fillStyle = palette[c]; ctx.fillRect(x,y,w,h); };
  ctx.clearRect(0,0,26,30);
  ctx.fillStyle = '#24193c73';
  ctx.fillRect(3,28,20,2);
  for (let outline=1; outline>=0; outline--) for (let i=0; i<9; i++) {
    const x = 13 + Math.min(5,i) + Math.round(Math.sin(t*3) * Math.max(0,i-5) / 2);
    const y = 26 - Math.max(0,i-3);
    if (outline) pixel(x,y,5,4,'#');
    else pixel(x+1,y+1,3,2,i>6 ? 'w' : i%3 ? 'o' : 'b');
  }
  const blink = happy || t%4.2 > 4;
  tabby.forEach((row,y) => [...row].forEach((c,x) => {
    if (blink && y===5 && (x===4 || x===9)) c = 'o';
    if (c!=='.') pixel(x+3,y+13,1,1,c);
  }));
  if (!happy) return;
  const mark = ['.##.##.','#pp#pp#','#ppppp#','#ppppp#','.#ppp#.','..#p#..','...#...'];
  const lift = Math.round(Math.sin(t*3));
  mark.forEach((row,y) => [...row].forEach((c,x) => {
    if (c!=='.') pixel(x+18,y+11+lift,1,1,c);
  }));
}

function drawHarbor(ctx, t, night) {
  const {sin, cos, floor, round} = Math;
  function box(x,y,w,h,color,opacity=1) {
    ctx.fillStyle = color;
    ctx.globalAlpha = opacity;
    ctx.fillRect(round(x),round(y),w,h);
  }
  function twinkle(x,y,phase,color) {
    const bright = Math.max(0,sin(phase));
    box(x-1,y-1,3,3,color,.24*bright);
    box(x-2,y,5,1,color,bright);
    box(x,y-2,1,5,color,bright);
  }
  ctx.clearRect(0,0,480,270);
  // Sparkles slide across the harbor, behind the bridge and along the river.
  for (let i=0; i<36; i++) {
    const [left,y,span] = [[44,95,72],[70,147,46],[110,166,55],[114,207,28],[85,235,44],[31,262,114]][i%6];
    const x = left + (i*17 + t*4)%span;
    const row = y + (i*13)%10;
    const color = night && i%2 ? '#ffd66e' : '#ecffff';
    box(x,row,2+i%5,1,color,.4+.35*sin(t*3+i));
    if (i%3) twinkle(x,row,t*2+i*5,color);
  }
  // Smoke, fountain droplets and rising embers from the workshop.
  for (let i=0; i<10; i++) {
    const u = (t/5+i/10)%1;
    const x = 405 + u*42 + sin(t+u*8)*3;
    const y = 70 - u*55;
    const size = 3+floor(u*8);
    const tone = night ? '#e7a9df' : '#fcfcfc';
    box(x-size,y,size*2,size,tone,.4*(1-u));
    box(x-size/2,y-3,size,4,tone,.35*(1-u));
    const jump = (t*1.3+i/10)%1;
    box(242+(i%2?1:-1)*jump*10,117-9*jump+14*jump*jump,1,2,'#edffff',1-jump*.6);
    const rise = (t*.65+i/10)%1;
    box(420+i+sin(t*4+i),184-16*rise,1,2,'#ffff89',1-rise);
  }
  if (night) {
    for (let i=0; i<17; i++) {
      twinkle(52+(i*41)%370,4+(i*11)%19,t*1.6+i,'#eaf3ff');
      const x = (i*137)%470+4*sin(t+i);
      const y = 153+(i*23)%110+5*cos(t*.8+i);
      twinkle(x,y,t*2+i,'#fff177');
    }
    const meteor = t%13;
    if (meteor<1) {
      for (let i=0; i<32; i++) box(245-meteor*70+i,meteor*32-i*.45,2,1,'#ddfaff',(1-i/32)*(1-meteor));
    }
  } else {
    // A flock of gulls with staggered wing beats.
    for (let i=0; i<5; i++) {
      const x = (135+t*19)%600-60-i*10;
      const y = 33+sin(t+i)*4+(i%2?5:-5)*i/2;
      const dy = round(sin(t*5+i)*1.4);
      box(x-1,y,4,2,'#173251');
      box(x,y,3,1,'#ffffff');
      box(x+3,y,1,1,'#ffab2b');
      for (const side of [-1,1]) {
        box(x+side*3-1,y+dy,3,1,'#173251');
        box(x+side*5-1,y+2*dy,2,1,'#173251');
      }
    }
    for (let i=0; i<4; i++) {
      const x = 44+i*125+sin(t*1.5+i)*8;
      const y = 212+(i%2)*39+sin(t*2+i)*4;
      const wing = 1+round(1+sin(t*12+i));
      box(x-wing,y,wing,3,'#ffbd31');
      box(x+1,y,wing,3,'#fe7f36');
      box(x,y,1,4,'#5e322e');
    }
  }
}
const scene = document.querySelector('.village');
if (scene) harbor(scene);
