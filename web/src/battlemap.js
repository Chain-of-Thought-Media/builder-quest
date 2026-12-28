// The battle map: Rules.campaign() drawn as a holographic war table. Each district is a front, each ladder quest a foe
// along it. It shows progress and opens quests. It never grants anything: no XP, badge or unlock comes from here.
const BattleMap = (()=>{
  const campaign = subs => Rules.campaign(subs, Q, TRACKS.map(t=>t.id));
  const KEY = 'bq-world-view';
  /* ---------- layouts: one wide table for desktops, one tall table for phones ----------
     Ground is (u,v) in 0..1, v=0 far and v=1 near. proj() is an oblique projection with a little perspective, so the
     hills have real relief. Foe paths run from tier 1 to tier 4 (the sealed fortress); the camp sits by tier 1. */
  const LAY = {
    wide: {W:1000, H:530, A:.55, grid:[128,72], sigma:.062,
      proj:(u,v,h)=>[500 + (u-.5)*(760 + 230*v), 108 + 380*v - h*66*(.8 + .2*v)],
      gate:[.5,.955],
      fronts:{
        maker:  {path:[[.15,.78],[.128,.61],[.155,.44],[.132,.235]], camp:[.245,.83]},
        writer: {path:[[.335,.62],[.358,.46],[.332,.3],[.352,.1]], camp:[.43,.68]},
        founder:{path:[[.52,.78],[.498,.61],[.525,.44],[.502,.235]], camp:[.425,.87], label:[.6,.83]},
        seller: {path:[[.7,.62],[.722,.46],[.698,.3],[.718,.1]], camp:[.79,.68]},
        show:   {path:[[.87,.78],[.892,.61],[.868,.44],[.888,.235]], camp:[.78,.84]},
      }},
    tall: {W:600, H:1080, A:1.8, grid:[72,130], sigma:.07,
      proj:(u,v,h)=>[300 + (u-.5)*(470 + 120*v), 100 + 910*v - h*34*(.85 + .15*v)],
      gate:[.5,.965],
      fronts:Object.fromEntries(['maker','writer','founder','seller','show'].map((id,i)=>{ const v = .13 + .18*i;
        return [id, {path:[[.36,v],[.535,v-.012],[.71,v-.024],[.885,v-.036]], camp:[.1,v+.014], label:[.015,v-.062]}]; })),
    },
  };
  const narrow = () => matchMedia('(max-width: 999px)').matches;

  /* ---------- the heightfield: deterministic, so the same campaign draws the same valley ---------- */
  const hash = (x,y)=>{ let h = Math.imul(x|0, 374761393) ^ Math.imul(y|0, 668265263); h = Math.imul(h ^ (h>>>13), 1274126177); return ((h ^ (h>>>16))>>>0)/4294967296; };
  function noise(x,y){ const xi = Math.floor(x), yi = Math.floor(y), s = t=>t*t*(3-2*t), u = s(x-xi), v = s(y-yi);
    const a = hash(xi,yi), b = hash(xi+1,yi), c = hash(xi,yi+1), d = hash(xi+1,yi+1); return a + (b-a)*u + (c-a)*v + (a-b-c+d)*u*v; }
  const entryOf = p => [p[0][0] + (p[0][0]-p[1][0])*.7, p[0][1] + (p[0][1]-p[1][1])*.7];
  const smooth = (e0,e1,x)=>{ const t = Math.max(0, Math.min(1, (x-e0)/(e1-e0))); return t*t*(3-2*t); };
  // How much of a point is sea, 0..1: a bay in the near right corner, like the harbour in the town.
  function seaAt(L, u, v){
    if(L===LAY.wide) return smooth(.0, .05, v - (.885 - .3*(u-.575) + .012*Math.sin(u*47))) * smooth(.55, .62, u);
    return smooth(0, .04, v - (.93 - .2*(u-.64) + .01*Math.sin(u*40))) * smooth(.62, .68, u);
  }
  function riverAt(L, u, v){ if(L!==LAY.wide) return 0; const ur = .612 + .022*Math.sin(v*10.5); const d = (u-ur)/.028; return Math.exp(-d*d)*smooth(.05, .25, v); }
  function height(L, u, v){
    let h = .1 + .11*noise(u*9, v*9*L.A) + .05*noise(u*25+7, v*25*L.A+3);
    for(const t of TRACKS){ const P = L.fronts[t.id].path, pts = [entryOf(P), ...P];
      let best = 0;
      for(let i=0;i<pts.length-1;i++){ const [ax,ay] = pts[i], [bx,by] = pts[i+1];
        const dx = bx-ax, dy = (by-ay)*L.A, px = u-ax, py = (v-ay)*L.A, len = dx*dx + dy*dy;
        const k = Math.max(0, Math.min(1, (px*dx + py*dy)/len)), ex = px - k*dx, ey = py - k*dy;
        const along = (i + k)/(pts.length-1), d2 = (ex*ex + ey*ey)/(L.sigma*L.sigma);
        best = Math.max(best, (.28 + .8*along)*Math.exp(-d2)); }
      h += best; }
    const r = riverAt(L, u, v), s = seaAt(L, u, v);
    h = h*(1 - .85*r) - .06*r;
    return h*(1-s) - .06*s;
  }
  const at = (L, [u,v]) => L.proj(u, v, Math.max(0, height(L, u, v)));

  /* ---------- the terrain canvas: drawn once per layout, size and skin ---------- */
  let TERRAIN = '';
  function drawTerrain(cv, L, cssW){
    const dpr = Math.min(2, window.devicePixelRatio || 1), cssH = cssW*L.H/L.W;
    cv.width = Math.round(cssW*dpr); cv.height = Math.round(cssH*dpr);
    const g = cv.getContext('2d'); if(!g) return;
    g.setTransform(cv.width/L.W, 0, 0, cv.height/L.H, 0, 0);
    paintTerrain(g, L);
  }
  // The valley in table units (L.W x L.H), on whatever transform the caller has set: the live canvas and the print.
  function paintTerrain(g, L){
    const neon = document.documentElement.dataset.skin==='neon';
    const base = neon ? [40,230,255] : [52,236,180], line = neon ? 'rgba(170,250,255,' : 'rgba(170,255,220,';
    const [NU,NV] = L.grid, H = [], P = [];
    for(let j=0;j<=NV;j++){ H[j] = []; P[j] = []; for(let i=0;i<=NU;i++){ const u = i/NU, v = j/NV, h = height(L,u,v); H[j][i] = h; P[j][i] = L.proj(u, v, Math.max(0,h)); } }
    // The table: a dark slab with a lit rim, the ground floating just above it.
    const c = (u,v,dy=0)=>{ const [x,y] = L.proj(u,v,0); return [x, y+dy]; };
    g.fillStyle = '#020806'; g.beginPath(); [c(0,0),c(1,0),c(1,1,22),c(0,1,22)].forEach(([x,y],k)=>k?g.lineTo(x,y):g.moveTo(x,y)); g.fill();
    g.fillStyle = 'rgba(52,236,180,.10)'; g.beginPath(); [c(0,1),c(1,1),c(1,1,22),c(0,1,22)].forEach(([x,y],k)=>k?g.lineTo(x,y):g.moveTo(x,y)); g.fill();
    const LV = 9, lerp = (p,q,t)=>[p[0]+(q[0]-p[0])*t, p[1]+(q[1]-p[1])*t];
    for(let j=0;j<NV;j++){
      for(let i=0;i<NU;i++){
        const h = (H[j][i]+H[j][i+1]+H[j+1][i]+H[j+1][i+1])/4, q = [P[j][i],P[j][i+1],P[j+1][i+1],P[j+1][i]];
        let r, gg, b;
        if(h <= .01){ const s = .3 + .12*((j%3)===0) + .06*noise(i*.4, j*.4); r = 20*s; gg = 120*s; b = 175*s; }
        else { const sx = (H[j][Math.min(NU,i+1)] - H[j][Math.max(0,i-1)])*NU*.06, sy = (H[Math.max(0,j-1)][i] - H[Math.min(NV,j+1)][i])*NV*.03;
          const lit = Math.max(.1, Math.min(1, .45 + sx + sy*.6)), k = .1 + .38*lit + .32*Math.min(1,h);
          r = base[0]*k*.55; gg = base[1]*k; b = base[2]*k*.9; }
        g.fillStyle = `rgb(${r|0},${gg|0},${b|0})`; g.strokeStyle = g.fillStyle; g.lineWidth = .6;
        g.beginPath(); g.moveTo(q[0][0],q[0][1]); g.lineTo(q[1][0],q[1][1]); g.lineTo(q[2][0],q[2][1]); g.lineTo(q[3][0],q[3][1]); g.closePath(); g.fill(); g.stroke();
      }
      // Contour lines (marching squares), painted with their row so nearer hills hide them.
      g.lineWidth = 1;
      for(let i=0;i<NU;i++){
        const hv = [H[j][i],H[j][i+1],H[j+1][i+1],H[j+1][i]], q = [P[j][i],P[j][i+1],P[j+1][i+1],P[j+1][i]];
        const lo = Math.min(...hv), hi = Math.max(...hv);
        for(let l=Math.ceil(Math.max(.02,lo)*LV); l/LV < hi; l++){ const z = l/LV, cut = [];
          for(let e=0;e<4;e++){ const a0 = hv[e], a1 = hv[(e+1)%4]; if((a0<z) !== (a1<z)) cut.push(lerp(q[e], q[(e+1)%4], (z-a0)/(a1-a0))); }
          if(cut.length < 2) continue;
          g.strokeStyle = line + (l%3===0 ? .75 : .32) + ')';
          g.beginPath(); g.moveTo(cut[0][0],cut[0][1]); g.lineTo(cut[1][0],cut[1][1]); if(cut.length===4){ g.moveTo(cut[2][0],cut[2][1]); g.lineTo(cut[3][0],cut[3][1]); } g.stroke(); }
      }
      if(j % 8 === 0){ g.strokeStyle = line + '.16)'; g.lineWidth = .8; g.beginPath(); P[j].forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y)); g.stroke(); }
    }
    // The rim: a lit edge all the way round.
    g.strokeStyle = line + '.75)'; g.lineWidth = 1.6; g.beginPath();
    for(let i=0;i<=NU;i++) i?g.lineTo(...P[NV][i]):g.moveTo(...P[NV][i]);
    for(let j=NV;j>=0;j--) g.lineTo(...P[j][NU]);
    for(let i=NU;i>=0;i--) g.lineTo(...P[0][i]);
    for(let j=0;j<=NV;j++) g.lineTo(...P[j][0]);
    g.stroke();
  }

  /* ---------- names and art: the foes lane may not have landed, so everything falls back ---------- */
  const qOf = id => Q.find(q=>q.id===id);
  const trk = id => TRACKS.find(t=>t.id===id);
  function foeOf(id){ try{ const f = typeof Foes!=='undefined' && Foes.of(id); return f && f.name ? f : null; }catch{ return null; } }
  function artOf(id, size, state){ try{ const s = typeof Foes!=='undefined' && Foes.art(id, {size, state}); return typeof s==='string' && /^\s*<svg[\s>]/.test(s) ? s : ''; }catch{ return ''; } }
  // A waiting foe's quest stays in the clouds: its name is fine, its title never shows.
  const nameOf = (id, state) => foeOf(id)?.name || (state==='waiting' ? 'A foe in the fog' : qOf(id)?.title || 'A foe');
  const lower = n => n.replace(/^The /, 'the ').replace(/^A /, 'a ');
  function px(rows, pal, size){ const w = rows[0].length, h = rows.length, out = [];
    rows.forEach((r,y)=>{ for(let x=0;x<w;x++){ const f = pal[r[x]]; if(f) out.push(`<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${f}"/>`); } });
    return `<svg width="${size}" height="${Math.round(size*h/w)}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" aria-hidden="true">${out.join('')}</svg>`; }
  const LIGHT = c => `color-mix(in srgb, var(${c}) 55%, white)`;
  const BLOB = ['....xxxx....','..xxxxxxxx..','.xxxxxxxxxx.','.xxwwxxwwxx.','xxxwkxxwkxxx','xxxxxxxxxxxx','xxxxxmmmxxxx','xxxxxxxxxxxx','.xxxxxxxxxx.','.xx.xx.xx.x.'];
  const FORT = ['x.x.x..x.x.x','xxxxx..xxxxx','.xxx....xxx.','.xxxxxxxxxx.','.xxxxkkxxxx.','.xxxkyykxxx.','.xxxkyykxxx.','.xxxxkkxxxx.','.xxxxxxxxxx.','xxxxxxxxxxxx'];
  const FLAG = ['.p.........','.pffffff...','.pfffffffff','.pfffffff..','.pffffff...','.p.........','.p.........','.p.........','.p.........','ggggg......'];
  const TENT = ['.....x......','....xyx.....','...xyyyx....','..xyyyyyx...','.xyyykyyyx..','xyyyykkyyyx.','xxxxxkkxxxxx'];
  const BANNER = ['pp.......','pfffffff.','pfffffff.','pffwwfff.','pfffffff.','pfffffff.','pfff.fff.','pff...ff.','p........','p........','p........','p........'];
  function foeArt(id, state, size){
    const a = artOf(id, size, state); if(a) return a;
    const c = trk(qOf(id)?.track)?.c || '--accent';
    if(state==='sealed') return px(FORT, {x:'#4E6B63', k:'#0B1714', y:'#FFD84A'}, size);
    if(state==='waiting') return px(BLOB, {x:'#0B1714', w:'#29453E', k:'#29453E', m:'#29453E'}, size);
    return px(BLOB, {x:LIGHT(c), w:'#FFFFFF', k:'#0B1714', m:'#0B1714'}, size);
  }
  const flagArt = (c, size) => px(FLAG, {p:'#E8FFF6', f:LIGHT(c), g:'#2D5A4D'}, size);
  const tentArt = (lit, size) => px(TENT, {x: lit ? '#FFD84A' : '#5E8478', y: lit ? '#FFB43A' : '#1D3A33', k: lit ? '#FFF6C8' : '#0B1714'}, size);

  /* ---------- state ---------- */
  let fromDisp = false, mode = null, last = null, sel = null, returnTo = null, playing = null, layName = '';
  let SIG = '', MARKS = Object.create(null), els = null;
  const queue = [];

  function stored(){ try{ return localStorage.getItem(KEY)==='battle' ? 'battle' : 'town'; }catch{ return 'town'; } }
  function apply(m, save){
    mode = m==='battle' ? 'battle' : 'town';
    if(save){ try{ localStorage.setItem(KEY, mode); }catch{} }
    const world = document.getElementById('world'), bm = document.getElementById('battleMap'), vm = document.getElementById('v-map');
    if(world) world.hidden = mode==='battle';
    if(bm) bm.hidden = mode!=='battle';
    vm?.classList.toggle('bm-on', mode==='battle');
    document.querySelectorAll('[data-world]').forEach(b=>b.setAttribute('aria-pressed', String(b.dataset.world===mode)));
    tab();
  }
  function show(m){ apply(m, true); if(typeof render==='function') render(); }
  // A foe that fell while you were in town waits for you here.
  function tab(){
    const b = document.querySelector('[data-world="battle"]'); if(!b) return;
    const n = mode==='town' ? queue.length : 0;
    const want = n ? `${n} ${n===1 ? 'foe' : 'foes'} fell` : '';
    let tag = b.querySelector('.bm-new');
    if(!want){ tag?.remove(); return; }
    if(!tag){ tag = document.createElement('span'); tag.className = 'bm-new'; b.append(' ', tag); }
    if(tag.textContent !== want) tag.textContent = want;
  }

  /* ---------- the skeleton: built once, then updated in place ---------- */
  function skeleton(host){
    host.innerHTML = `<div class="bm-bar"><p class="bm-status"></p><button type="button" class="btn bm-save" data-bm-save>Save as image</button></div>
      <div class="bm-stage"><div class="bm-table"><canvas class="bm-terrain" aria-hidden="true"></canvas><div class="bm-sweep" aria-hidden="true"></div><svg class="bm-over" aria-hidden="true" focusable="false"></svg><svg class="bm-over bm-roadlayer" aria-hidden="true" focusable="false"></svg><div class="bm-marks"></div></div>
      <section class="bm-dispatch" role="dialog" aria-modal="false" aria-labelledby="bmDispatchName" hidden></section></div>
      <p class="bm-live" role="status" aria-live="polite"></p>`;
    els = {host, status:host.querySelector('.bm-status'), save:host.querySelector('.bm-save'), stage:host.querySelector('.bm-stage'), table:host.querySelector('.bm-table'), cv:host.querySelector('canvas'),
      over:host.querySelector('.bm-over'), roadsvg:host.querySelector('.bm-roadlayer'), marks:host.querySelector('.bm-marks'), disp:host.querySelector('.bm-dispatch'), live:host.querySelector('.bm-live')};
    host.addEventListener('click', e=>{
      if(e.target.closest('[data-bm-x]')) return close(true);
      if(e.target.closest('[data-bm-save]')) return picture();
      const s = e.target.closest('[data-bm-sel]'); if(s) return select(s.dataset.bmSel, {focusMarker:true});
      const m = e.target.closest('[data-bm]'); if(m) return sel===m.dataset.bm ? close(true) : select(m.dataset.bm);
      if(e.target.closest('.bm-dispatch [data-q]')) fromDisp = true;
    });
    // A pass rewrites the dispatch behind the quest dialog, so the button that opened it is gone: put focus back on the
    // dispatch's own button when the dialog closes.
    dlg.addEventListener('close', ()=>{ if(!fromDisp) return; fromDisp = false;
      setTimeout(()=>{ if(document.activeElement && document.activeElement !== document.body) return;
        const t = (sel && !els.disp.hidden && els.disp.querySelector('.bm-act .btn, [data-q]')) || (returnTo && MARKS[returnTo]);
        t?.focus({preventScroll:true}); }, 0); });
    host.addEventListener('keydown', e=>{ if(e.key==='Escape' && sel && !els.disp.hidden){ e.stopPropagation(); close(true); } });
    // Nothing on the table moves while nobody can see it: a hidden tab, or the table scrolled off screen.
    onScreen = true;
    document.addEventListener('visibilitychange', pauseSync);
    try{ new IntersectionObserver(es=>{ onScreen = es[es.length-1].isIntersecting; pauseSync(); }).observe(els.table); }catch{}
  }
  let onScreen = true;
  function pauseSync(){ els?.host.classList.toggle('bm-paused', document.hidden || !onScreen); }

  function geometry(L){
    const g = {L, gate:at(L, L.gate), fronts:{}};
    for(const t of TRACKS){ const F = L.fronts[t.id];
      g.fronts[t.id] = {entry:at(L, entryOf(F.path)), foes:F.path.map(p=>at(L,p)), camp:at(L, F.camp), label:at(L, F.label || entryOf(F.path))}; }
    return g;
  }
  const pct = ([x,y], L) => `left:${(x/L.W*100).toFixed(3)}%;top:${(y/L.H*100).toFixed(3)}%`;

  /* ---------- markers ---------- */
  function foeMarker(f, t, front, next){
    const q = qOf(f.id), name = nameOf(f.id, f.state), you = next===f.id;
    let label, inner, cls = 'bm-mk bm-foe ' + f.state + (f.state==='facing' ? ' foe-idle' : '');
    if(f.state==='facing'){
      const broken = (f.checks || []).filter(x=>x===true).length;
      label = `${t.place}. Facing ${foeOf(f.id) ? name + ': ' : ''}${q.title}. ${f.shields} ${f.shields===1?'shield':'shields'}${broken ? ', ' + broken + ' broken' : ''}.${f.tries ? ' ' + f.tries + (f.tries===1?' try':' tries') + ' so far.' : ''}`;
      const pips = Array.from({length:f.shields}, (_,i)=>`<i class="${f.checks && f.checks[i]===true ? 'broke' : ''}"></i>`).join('');
      inner = `<span class="bm-ring"></span><span class="bm-art">${foeArt(f.id,'facing',layName==='wide' ? 64 : 48)}</span><span class="bm-pips" aria-hidden="true">${pips}</span>`;
    } else if(f.state==='fallen'){
      label = `${t.place}. ${foeOf(f.id) ? name + ' fell' : 'Won'}: ${q.title}.`;
      inner = `<span class="bm-art">${flagArt(t.c, 30)}</span>`;
    } else if(f.state==='sealed'){
      label = `${t.place}. Sealed fortress: ${q.title}. Season 1.`;
      inner = `<span class="bm-art">${foeArt(f.id,'sealed',layName==='wide' ? 48 : 44)}</span>${front.foes[front.foes.length-1]===f ? '<span class="bm-seal" aria-hidden="true">Season 1</span>' : ''}`;
    } else {
      label = `${t.place}. ${foeOf(f.id) ? name : 'A foe'} waits in the fog.`;
      inner = `<span class="bm-art">${foeArt(f.id,'waiting',layName==='wide' ? 52 : 44)}</span>`;
    }
    if(you){ label += ' You are here.'; cls += ' you'; inner += youHTML(f.state==='facing' ? name : ''); }
    return {cls, label, inner};
  }
  function campMarker(t, camps, next){
    const done = camps.filter(c=>c.done).length, you = camps.some(c=>c.id===next);
    let label = `${t.place} camp. ${done} of ${camps.length} side ${camps.length===1?'quest':'quests'} done.`, cls = 'bm-mk bm-camp' + (done ? ' lit' : '');
    let inner = `<span class="bm-art">${tentArt(done>0, 30)}</span><span class="bm-count" aria-hidden="true">${done}/${camps.length}</span>`;
    if(you){ label += ' You are here.'; cls += ' you'; inner += youHTML(''); }
    return {cls, label, inner};
  }
  function youHTML(name){
    let party = [];
    try{ party = (Wardrobe.party() || []).slice(0,3); }catch{}
    const figs = party.map(p=>{ try{ return Wardrobe.figure(p.look); }catch{ return ''; } }).join('');
    return `<span class="bm-you" aria-hidden="true">YOU</span>${figs ? `<span class="bm-party" aria-hidden="true">${figs}</span>` : ''}${name ? `<span class="bm-tag" aria-hidden="true">${esc(name)}</span>` : ''}`;
  }

  /* ---------- the overlay: liberated ground, roads, fog, banners and the HUD ---------- */
  /* Marching dashes toward the foe you face. They move by transform, never stroke-dashoffset, so the compositor runs
     them without repainting the table: each straight stretch is a dashed line sliding one dash along itself inside a
     clip the length of the stretch, its dashes phased to carry on from the stretch before. */
  const DASH = 13;
  function march(pts){
    let acc = 0, out = '';
    for(let i=0;i<pts.length-1;i++){
      const [ax,ay] = pts[i], [bx,by] = pts[i+1], len = Math.hypot(bx-ax, by-ay); if(len < .5) continue;
      const id = 'bmc' + (CLIPS++), deg = Math.atan2(by-ay, bx-ax)*180/Math.PI;
      out += `<g transform="translate(${ax.toFixed(1)} ${ay.toFixed(1)}) rotate(${deg.toFixed(2)})"><clipPath id="${id}"><rect x="0" y="-4" width="${len.toFixed(1)}" height="8"/></clipPath><g clip-path="url(#${id})"><line class="bm-dash" x1="${-DASH}" y1="0" x2="${len.toFixed(1)}" y2="0" stroke-dashoffset="${(acc % DASH).toFixed(1)}"/></g></g>`;
      acc += len;
    }
    return `<g class="bm-road march">${out}</g>`;
  }
  let CLIPS = 0;
  function overlay(c, G, next){
    const L = G.L, out = [], fog = [], lit = [], roads = [], flags = [];
    CLIPS = 0;
    const P = ([x,y]) => `${x.toFixed(1)} ${y.toFixed(1)}`;
    const wide = L===LAY.wide, sw = wide ? 54 : 46;
    out.push(`<defs>${TRACKS.map(t=>`<radialGradient id="bmg-${t.id}"><stop offset="0" style="stop-color:${LIGHT(t.c)};stop-opacity:.9"/><stop offset=".55" style="stop-color:var(${t.c});stop-opacity:.4"/><stop offset="1" style="stop-color:var(${t.c});stop-opacity:0"/></radialGradient>`).join('')}<radialGradient id="bmfog"><stop offset="0" stop-color="#9FB8B0" stop-opacity=".62"/><stop offset=".6" stop-color="#6F8A83" stop-opacity=".34"/><stop offset="1" stop-color="#6F8A83" stop-opacity="0"/></radialGradient></defs>`);
    // The HUD: a ring laid on the table, and a reticle over where you're headed.
    const [cx,cy] = L.proj(.5, .5, 0), R = wide ? 430 : 270;
    out.push(`<g class="bm-hud" transform="translate(${cx} ${cy}) scale(1 ${wide ? .42 : .7})"><circle class="bm-spin" r="${R}" fill="none" stroke="#FFD84A" stroke-opacity=".28" stroke-width="2" stroke-dasharray="4 14"/><circle class="bm-spin rev" r="${R-16}" fill="none" stroke="#FFD84A" stroke-opacity=".16" stroke-width="1" stroke-dasharray="40 10 4 10"/></g>`);
    for(const t of TRACKS){
      const F = c.fronts[t.id], g = G.fronts[t.id], pts = [g.entry, ...g.foes], frac = F.total ? F.fallen/F.total : 0;
      // The front's whole region glows in proportion to the foes that have fallen.
      const [mx,my] = g.foes[1];
      lit.push(`<ellipse class="bm-region" cx="${mx}" cy="${my}" rx="${wide?95:240}" ry="${wide?130:60}" fill="url(#bmg-${t.id})" opacity="${(.05 + .5*frac).toFixed(2)}"/>`);
      // Liberated ground: one stroke per stretch of the front, lit up to the last foe that fell.
      F.foes.forEach((f,k)=>{ if(f.state!=='fallen') return;
        lit.push(`<path data-seg="${t.id}:${k}" class="bm-land" d="M${P(pts[k])} L${P(pts[k+1])}" pathLength="1" stroke="var(${t.c})" stroke-width="${sw}" stroke-linecap="round" fill="none"/><path data-seg="${t.id}:${k}" class="bm-land core" d="M${P(pts[k])} L${P(pts[k+1])}" pathLength="1" stroke="${LIGHT(t.c)}" stroke-width="3" stroke-linecap="round" fill="none"/>`);
        lit.push(`<ellipse data-disc="${esc(f.id)}" class="bm-disc" cx="${pts[k+1][0]}" cy="${pts[k+1][1]}" rx="${sw*.95}" ry="${sw*.55}" fill="url(#bmg-${t.id})"/>`); });
      // Supply lines: from the town gate to the front, then foe to foe. Dashes march toward the foe you face.
      const fi = F.foes.findIndex(f=>f.state==='facing');
      const [gx,gy] = G.gate, [ex,ey] = g.entry, bend = [ (gx+ex)/2, Math.max(gy,ey) - (wide ? 10 : 30) ];
      const trunk = wide ? Array.from({length:9}, (_,i)=>{ const s = i/8, r = 1-s; return [r*r*gx + 2*r*s*bend[0] + s*s*ex, r*r*gy + 2*r*s*bend[1] + s*s*ey]; })
        : [G.gate, L.proj(.24, L.gate[1], 0), L.proj(.24, L.fronts[t.id].path[0][1] + .03, 0), g.entry];
      const line = q => 'M' + q.map(P).join(' L');
      roads.push(fi>=0 ? march(trunk) : `<path class="bm-road done" d="${line(trunk)}" style="--rc:${LIGHT(t.c)}"/>`);
      for(let k=0;k<F.foes.length;k++){ const st = F.foes[k].state;
        roads.push(k===fi && st!=='fallen' ? march([pts[k], pts[k+1]]) : `<path class="bm-road ${st==='fallen' ? 'done' : 'far'}" d="${line([pts[k], pts[k+1]])}" style="--rc:${LIGHT(t.c)}"/>`); }
      // Fog lies over every foe that hasn't been reached.
      F.foes.forEach((f,k)=>{ if(f.state!=='waiting' && f.state!=='sealed') return; const [x,y] = pts[k+1];
        fog.push(`<g class="bm-fog" data-fog="${esc(f.id)}" style="animation-delay:${-(k*2.3 + TRACKS.indexOf(t)*1.1).toFixed(1)}s"><ellipse cx="${x-14}" cy="${y-16}" rx="${wide?46:40}" ry="${wide?24:20}" fill="url(#bmfog)"/><ellipse cx="${x+16}" cy="${y-6}" rx="${wide?40:34}" ry="${wide?20:16}" fill="url(#bmfog)"/></g>`); });
      // A won front flies its banner on the highest ground it holds.
      if(F.won){ const k = F.foes.map(f=>f.state).lastIndexOf('fallen'), [x,y] = pts[k+1];
        // The position sits on an outer group: a CSS transform on the animated inner one would replace an SVG transform attribute.
        flags.push(`<g transform="translate(${x + (wide?22:20)} ${y-6})"><g class="bm-banner" data-banner="${esc(t.id)}">${px(BANNER, {p:'#E8FFF6', f:LIGHT(t.c), w:'#FFFFFF'}, 28).replace('<svg','<svg x="0" y="-40"')}</g></g>`); }
    }
    // The town: where every supply line starts.
    const [gx,gy] = G.gate;
    const town = `<g transform="translate(${gx-32} ${gy-34})">${px(['....y.....y....','...yyy...yyy...','..xxxxx.xxxxx..','..xkxkx.xkxkx..','xxxxxxxxxxxxxxx','xkxxkxxyxxkxxkx','xxxxxxxyxxxxxxx'], {x:'#2E5E52', k:'#FFD84A', y:'#FFE98A'}, 64).replace('<svg','<svg x="0" y="0"')}</g>`;
    return [`<g class="bm-roads">${roads.join('')}</g>`, out.join('') + `<g class="bm-lit">${lit.join('')}</g>${town}<g class="bm-fogs">${fog.join('')}</g>${flags.join('')}`];
  }

  /* ---------- the status line ---------- */
  function statusHTML(c, a){
    const facing = TRACKS.map(t=>c.fronts[t.id].facing).filter(Boolean);
    const nq = a.next && qOf(a.next), who = a.sample ? esc(a.sample.name) + '’s campaign: ' : '';
    const count = `<span class="bm-count-chip"><b>${c.fallen}</b> of <i>${c.total}</i> foes fallen</span>`;
    if(c.won) return `${count}<span class="bm-obj">${who}${a.sample ? 'every foe has fallen.' : 'Every foe has fallen. The whole valley is yours.'}</span>${a.sample ? '' : '<span class="bm-after">New foes come next season. Until then, try a side quest or visit <a href="#profile">My room</a>.</span> <button class="btn link" type="button" data-finder="all">Find a side quest</button>'}`;
    let obj;
    if(nq && !nq.side && !nq.partner){ const f = c.fronts[nq.track].foes.find(x=>x.id===nq.id);
      obj = f && f.state==='facing' && foeOf(nq.id) ? `Next: face ${esc(lower(nameOf(nq.id,'facing')))} at ${esc(trk(nq.track).place)}.` : `Next: ${esc(nq.title)} at ${esc(trk(nq.track).place)}.`; }
    else if(nq) obj = `Next: ${esc(nq.title)}, a side quest at the ${esc(trk(nq.track).place.replace(/^The /,''))} camp.`;
    else if(facing.length) obj = foeOf(facing[0]) ? `Next: face ${esc(lower(nameOf(facing[0],'facing')))}.` : `Next: ${esc(nameOf(facing[0],'facing'))}.`;
    else obj = 'Every foe you can reach has fallen.';
    if(!c.fallen && !a.sample) obj += ' Press a foe to see what beats it.';
    return `${count}<span class="bm-obj">${who}${obj}</span>`;
  }

  /* ---------- the dispatch: what a marker is, and the one thing to press ---------- */
  function dispatchHTML(key, c, a){
    const x = `<button type="button" class="bm-x" data-bm-x aria-label="Close">✕</button>`;
    if(key.startsWith('camp:')){
      const t = trk(key.slice(5)), camps = c.camps.filter(k=>k.track===t.id);
      return `<div class="bm-dh"><span class="bm-dart">${tentArt(camps.some(k=>k.done), 56)}</span><div><p class="bm-eye">${esc(t.place)} · supplies</p><h3 id="bmDispatchName" tabindex="-1">${esc(t.place.replace(/^The /,''))} camp</h3></div>${x}</div>
        <p>Side quests and featured quests. None of them stand in your way, and each one you finish grows ${esc(t.place)}.</p>
        <ul class="bm-camps">${camps.map(k=>{ const q = qOf(k.id); return `<li class="${k.done?'done':''}"><span><b>${esc(q.title)}</b>${q.partner ? `<small> · with ${esc(q.partner)}</small>` : ''}${k.done ? '<small> · done</small>' : ''}</span><button type="button" class="btn${k.done?'':' cta'}" data-q="${esc(q.id)}">${k.done ? 'View' : 'Start'}</button></li>`; }).join('')}</ul>`;
    }
    const q = qOf(key); if(!q) return '';
    const t = trk(q.track), F = c.fronts[q.track], i = F.foes.findIndex(f=>f.id===key), f = F.foes[i], fo = foeOf(key), name = nameOf(key, f.state);
    const eye = `<p class="bm-eye">${esc(t.place)} · foe ${i+1} of ${F.foes.length}</p>`;
    const head = (art) => `<div class="bm-dh"><span class="bm-dart">${art}</span><div>${eye}<h3 id="bmDispatchName" tabindex="-1">${esc(name)}</h3></div>${x}</div>`;
    if(f.state==='waiting'){
      const block = F.facing;
      return head(foeArt(key,'waiting',64)) + `<p>Hidden in the fog. Its quest shows once the foe before it falls.</p>`
        + (block ? `<p>First, ${esc(lower(nameOf(block,'facing')))} must fall.</p><div class="bm-act"><button type="button" class="btn cta" data-bm-sel="${esc(block)}">Go to ${esc(lower(nameOf(block,'facing')))}</button></div>` : '');
    }
    if(f.state==='sealed') return head(foeArt(key,'sealed',64)) + `<p class="bm-q">${esc(q.title)}</p><p>${esc(q.future || 'Opens next season.')}</p><p class="bm-note">A sealed fortress. It never blocks a victory this season.</p>`;
    const rub = (q.rubric || []).map((r,k)=>{ const b = f.checks && f.checks[k]===true; return `<li class="${b?'broke':''}"><span class="bm-sh" aria-hidden="true"></span><span>${esc(r)}${f.checks ? `<small> · ${b ? 'broken' : f.checks[k]===false ? 'standing' : 'not read'}</small>` : ''}</span></li>`; }).join('');
    if(f.state==='fallen') return head(flagArt(t.c, 52)) + `<p class="bm-q">${fo ? 'Fell to your ' : 'Your '}${esc(q.title)}${fo ? '' : ' is done'}.</p>${q.badge ? `<p>You hold the ${esc(q.badge)} badge.</p>` : ''}<div class="bm-act"><button type="button" class="btn cta" data-q="${esc(q.id)}">View your win</button></div>`;
    const taunt = fo?.taunt ? `<p class="bm-taunt">“${esc(fo.taunt)}”</p>` : '';
    const btn = f.tries ? 'Try again' : fo ? `Face ${lower(fo.name)}` : 'Start quest';
    return head(foeArt(key,'facing',64)) + taunt + `${fo ? `<p class="bm-q">Quest: ${esc(q.title)}</p>` : ''}
      <h4>Its weakness</h4><p>${esc(q.make)}</p>
      <h4>Shields${f.checks ? ' <small>· Ada’s last reading</small>' : ''}</h4><ul class="bm-shields">${rub}</ul>
      ${f.tries ? `<p class="bm-note">Tries so far: ${f.tries}. Each try is read fresh.</p>` : ''}
      <div class="bm-act"><button type="button" class="btn cta" data-q="${esc(q.id)}">${esc(btn)}</button></div>`;
  }

  function select(key, {focusMarker=false}={}){
    if(!els || !last) return;
    if(!MARKS[key]) return;
    sel = key; returnTo = key;
    fillDispatch(true);
    if(focusMarker) MARKS[key].focus({preventScroll:true});
  }
  let DSIG = '';
  function fillDispatch(focus){
    const d = els.disp, c = campaign(last.subs);
    if(!sel || !MARKS[sel]){ d.hidden = true; DSIG = ''; return; }
    const html = dispatchHTML(sel, c, last);
    const side = parseFloat(MARKS[sel].style.left) > 50 ? 'bm-l' : 'bm-r';
    d.classList.toggle('bm-l', side==='bm-l'); d.classList.toggle('bm-r', side==='bm-r');
    Object.values(MARKS).forEach(m=>m.setAttribute('aria-expanded', String(m.dataset.bm===sel)));
    if(html !== DSIG){
      // A live update rewrites the panel, so put focus back on the same control.
      const a = d.contains(document.activeElement) ? document.activeElement : null;
      const how = a && (a.dataset.q ? `[data-q="${a.dataset.q}"]` : a.dataset.bmSel ? `[data-bm-sel="${a.dataset.bmSel}"]` : a.hasAttribute('data-bm-x') ? '[data-bm-x]' : '#bmDispatchName');
      d.innerHTML = html; DSIG = html;
      if(how) (d.querySelector(how) || d.querySelector('#bmDispatchName'))?.focus({preventScroll:true});
    }
    d.hidden = false;
    if(focus){ d.querySelector('#bmDispatchName')?.focus({preventScroll:true}); if(!narrow()) return; d.scrollIntoView({block:'nearest', behavior:motionOff() ? 'auto' : 'smooth'}); }
  }
  function close(refocus){
    if(!els) return;
    const back = returnTo && MARKS[returnTo];
    sel = null; els.disp.hidden = true; DSIG = '';
    Object.values(MARKS).forEach(m=>m.setAttribute('aria-expanded','false'));
    if(refocus && back) back.focus({preventScroll:true});
  }

  /* ---------- render ---------- */
  function update(a){
    last = a;
    if(mode===null) apply(stored(), false);
    tab();
    if(mode!=='battle') return;
    paint();
    drain();
  }
  function paint(){
    const host = document.getElementById('battleMap'); if(!host || !last) return;
    if(!els || els.host !== host || !host.contains(els.stage)){ skeleton(host); SIG = ''; MARKS = Object.create(null); layName = ''; }
    const a = last, c = campaign(a.subs), ln = narrow() ? 'tall' : 'wide', L = LAY[ln], root = document.documentElement;
    let party = ''; try{ party = JSON.stringify(Wardrobe.party()); }catch{}
    const sig = JSON.stringify([ln, c, a.next, a.sample?.key || '', a.name, party, root.dataset.skin||'', root.dataset.theme||'', motionOff(), !!foeOf('m1')]);
    els.host.classList.toggle('bm-still', motionOff());
    pauseSync();
    // The terrain: only when the layout, size or skin changed.
    const w = els.table.clientWidth;
    const tkey = [ln, Math.round(w/40), Math.min(2, window.devicePixelRatio||1), root.dataset.skin==='neon'].join('|');
    if(w && tkey !== TERRAIN){ TERRAIN = tkey; drawTerrain(els.cv, L, w); }
    if(sig === SIG) return;
    SIG = sig;
    const G = geometry(L);
    els.table.classList.toggle('tall', ln==='tall');
    els.host.classList.toggle('bm-won', c.won);
    els.host.classList.toggle('bm-sample', !!a.sample);
    els.save.hidden = !!a.sample;
    els.over.setAttribute('viewBox', `0 0 ${L.W} ${L.H}`);
    const [rd, ov] = overlay(c, G, a.next);
    els.roadsvg.setAttribute('viewBox', `0 0 ${L.W} ${L.H}`);
    els.over.innerHTML = ov; els.roadsvg.innerHTML = rd;
    const st = statusHTML(c, a); if(els.status.innerHTML !== st) els.status.innerHTML = st;
    els.host.setAttribute('aria-label', `${a.sample ? a.sample.name + '’s battle map' : a.name ? a.name + ': battle map' : 'Battle map'}. ${c.fallen} of ${c.total} foes fallen.`);
    // Markers: one button per foe and per camp, in front order, updated in place so focus survives.
    const focusKey = els.marks.contains(document.activeElement) ? document.activeElement.dataset.bm : null;
    if(layName !== ln){ els.marks.innerHTML = ''; MARKS = Object.create(null); layName = ln; }
    const want = [];
    for(const t of TRACKS){ const F = c.fronts[t.id], g = G.fronts[t.id];
      // On a phone the label ends just before the first foe: a won front's full count says it's won, with no room for more.
      want.push({key:'label:'+t.id, isLabel:true, t, pos:g.label, html:`${esc(t.place.replace(/^The /,''))} <b>${F.fallen}/${F.total}</b>${F.won && ln!=='tall' ? ' · won' : ''}`});
      F.foes.forEach((f,k)=>want.push({key:f.id, t, pos:g.foes[k], ...foeMarker(f, t, F, a.next)}));
      const camps = c.camps.filter(k=>k.track===t.id);
      if(camps.length) want.push({key:'camp:'+t.id, t, pos:g.camp, ...campMarker(t, camps, a.next)});
    }
    want.push({key:'gate', isLabel:true, labelCls:'bm-front bm-gate', t:{c:'--accent'}, pos:G.gate, html:esc(a.sample ? (a.sample.town || a.sample.name + '’s town') : a.name || 'Your town')});
    let prev = null;
    for(const m of want){
      let el = MARKS[m.key];
      if(!el){ el = document.createElement(m.isLabel ? 'span' : 'button'); MARKS[m.key] = el;
        if(m.isLabel){ el.className = m.labelCls || 'bm-front'; el.setAttribute('aria-hidden','true'); }
        else { el.type = 'button'; el.dataset.bm = m.key; el.setAttribute('aria-expanded','false'); el.setAttribute('aria-controls','bmDispatch'); } }
      if(prev ? prev.nextSibling !== el : els.marks.firstChild !== el) (prev ? prev.after(el) : els.marks.prepend(el));
      prev = el;
      const style = `${pct(m.pos, L)};--tc:var(${m.t.c})`;
      if(el.getAttribute('style') !== style) el.setAttribute('style', style);
      if(m.isLabel){ if(el.innerHTML !== m.html) el.innerHTML = m.html; continue; }
      if(el.className !== m.cls) el.className = m.cls;
      if(el.getAttribute('aria-label') !== m.label) el.setAttribute('aria-label', m.label);
      if(el.dataset.inner !== m.inner){ el.dataset.inner = m.inner; el.innerHTML = m.inner; }
    }
    if(focusKey && MARKS[focusKey] && document.activeElement !== MARKS[focusKey]) MARKS[focusKey].focus({preventScroll:true});
    els.disp.id = 'bmDispatch';
    if(sel) fillDispatch(false);
  }

  /* ---------- the print: the campaign as a picture to share ----------
     Drawn from Rules.campaign and the wide table's geometry, never from the page: terrain, roads, liberated ground,
     fallen flags, foes in their states, camps and district counts. No quest title, player work, feedback, shield
     reading, XP or badge goes in, and a waiting foe stays a silhouette in the fog. The town name is optional and off. */
  const PW = 1200, PH = 630, PK = 1.04, PX = (PW - LAY.wide.W*PK)/2, PY = 6; // logical units, drawn at 2x
  const PRINT_CSS = `.bm-road{fill:none;stroke:var(--rc);stroke-width:2;stroke-linecap:round}.bm-road.done{stroke-opacity:.7}
    .bm-road.far{stroke:#7FA79B;stroke-opacity:.35;stroke-dasharray:2 8}.bm-road.march{stroke:#FFD84A;stroke-width:2.6}.bm-dash{stroke-dasharray:6 7}
    .bm-lit{mix-blend-mode:screen}.bm-land{opacity:.3}.bm-land.core{opacity:.9}.bm-disc{opacity:.75}.won .bm-region{opacity:.6}`;
  // An SVG drawn as an image sees no page styles: every page token becomes the colour the page shows right now. A token
  // the page doesn't define (a road's own --rc, set inline on it) is left for the image to resolve.
  function settle(svg){
    const cs = getComputedStyle(els.host), probe = document.createElement('canvas').getContext('2d');
    const val = n => cs.getPropertyValue(n).trim() || 'transparent';
    const rgb = v => { probe.fillStyle = '#000'; probe.fillStyle = v; const h = probe.fillStyle;
      return h[0]==='#' ? [1,3,5].map(i=>parseInt(h.slice(i,i+2),16)) : (h.match(/[\d.]+/g) || [0,0,0]).slice(0,3).map(Number); };
    return svg.replace(/color-mix\(in srgb,\s*var\((--[\w-]+)\)\s*(\d+)%,\s*white\)/g, (_,n,p)=>'#' + rgb(val(n)).map(x=>Math.round(x*p/100 + 255*(1-p/100)).toString(16).padStart(2,'0')).join(''))
      .replace(/var\((--[\w-]+)(?:,([^()]+))?\)/g, (all,n,fb)=>cs.getPropertyValue(n).trim() || fb?.trim() || all);
  }
  const at2 = (svg, x, y) => svg.replace('<svg', `<svg x="${x.toFixed(1)}" y="${y.toFixed(1)}"`);
  // Sprites stand on their ground point, centred, as the markers do on the live table.
  const stand = (svg, [x,y]) => { const w = +svg.match(/width="([\d.]+)"/)[1], h = +svg.match(/height="([\d.]+)"/)[1]; return at2(svg, x - w/2, y - h); };
  function printArt(c){
    const L = LAY.wide, G = geometry(L), [roads, over] = overlay(c, G, null), marks = [];
    for(const t of TRACKS){ const F = c.fronts[t.id], g = G.fronts[t.id];
      F.foes.forEach((f,k)=>{ const p = g.foes[k];
        if(f.state==='facing') marks.push(`<ellipse cx="${p[0]}" cy="${p[1]+4}" rx="36" ry="13" fill="none" stroke="${LIGHT(t.c)}" stroke-width="2" stroke-dasharray="5 4"/>`, stand(foeArt(f.id,'facing',64), p));
        else if(f.state==='fallen') marks.push(stand(flagArt(t.c, 30), p));
        else if(f.state==='sealed') marks.push(stand(foeArt(f.id,'sealed',48), p));
        else marks.push(stand(foeArt(f.id,'waiting',52), p)); });
      const camps = c.camps.filter(k=>k.track===t.id);
      if(camps.length) marks.push(stand(tentArt(camps.some(k=>k.done), 30), g.camp));
    }
    const s = PK*2, xml = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(L.W*s)}" height="${Math.round(L.H*s)}" viewBox="0 0 ${L.W} ${L.H}"><style>${PRINT_CSS}</style><g class="${c.won ? 'won' : ''}">${over}${roads}<g shape-rendering="crispEdges">${marks.join('')}</g></g></svg>`;
    return new Promise((ok, no)=>{ const img = new Image(); img.onload = ()=>ok(img); img.onerror = no; img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(settle(xml)); });
  }
  const FACE = '"Pixelify Sans", sans-serif', NUM = 'system-ui, sans-serif';
  function tag(g, x, y, parts, edge, top){ // a label box, centred on x, its top at y; parts are [text, colour, font]
    const w = parts.reduce((n,[s,,f])=>{ g.font = f; return n + g.measureText(s).width; }, 0) + 12, h = 17, left = x - w/2;
    g.fillStyle = 'rgba(2,10,8,.86)'; g.fillRect(left, y, w, h);
    g.strokeStyle = edge; g.lineWidth = 1; g.strokeRect(left+.5, y+.5, w-1, h-1);
    let cx = left + 6; g.textBaseline = 'middle'; g.textAlign = 'left';
    for(const [s,col,f] of parts){ g.font = f; g.fillStyle = col; g.fillText(s, cx, y + h/2 + (top||0)); cx += g.measureText(s).width; }
  }
  function drawPrint(canvas, c, art, town){
    canvas.width = PW*2; canvas.height = PH*2;
    const g = canvas.getContext('2d'); if(!g) throw new Error('No canvas');
    g.scale(2, 2);
    const bg = g.createRadialGradient(PW/2, PH*.5, 20, PW/2, PH*.5, PW*.62);
    bg.addColorStop(0, '#0B2A22'); bg.addColorStop(.55, '#04120E'); bg.addColorStop(1, '#010605');
    g.fillStyle = bg; g.fillRect(0, 0, PW, PH);
    const L = LAY.wide, G = geometry(L), cs = getComputedStyle(els.host), hud = '#FFD84A', ink = '#E8FFF6', dim = '#A9D8C8';
    const tcol = t => settle(LIGHT(t.c));
    g.save(); g.translate(PX, PY); g.scale(PK, PK);
    paintTerrain(g, L);
    g.imageSmoothingEnabled = false; g.drawImage(art, 0, 0, L.W, L.H);
    // District labels with their counts, the camps' counts and the town at the gate.
    for(const t of TRACKS){ const F = c.fronts[t.id], gf = G.fronts[t.id], [x,y] = gf.label;
      tag(g, x, y + 10, [[t.place.replace(/^The /,'').toUpperCase() + ' ', ink, `700 11px ${FACE}`], [`${F.fallen}/${F.total}`, hud, `700 11px ${NUM}`], ...(F.won ? [[' · won', hud, `700 11px ${FACE}`]] : [])], F.won ? hud : tcol(t));
      const camps = c.camps.filter(k=>k.track===t.id);
      if(camps.length) tag(g, gf.camp[0], gf.camp[1] + 2, [[`${camps.filter(k=>k.done).length}/${camps.length}`, ink, `700 10px ${NUM}`]], 'rgba(2,10,8,.86)');
      const last = F.foes[F.foes.length-1];
      if(last?.state==='sealed'){ const [sx,sy] = gf.foes[F.foes.length-1]; g.font = `11px ${NUM}`; g.textAlign = 'center'; g.textBaseline = 'bottom'; g.fillStyle = dim; g.fillText('Season 1', sx, sy - 50); }
    }
    tag(g, G.gate[0], G.gate[1] + 6, [[town || 'Your town', hud, `700 11px ${FACE}`]], hud);
    g.restore();
    // Faint scan lines over the table, as on screen.
    g.fillStyle = 'rgba(120,255,210,.045)'; for(let y=0; y<PH; y+=4) g.fillRect(0, y, PW, 1);
    // The caption: the town (only when chosen) or the game, and the count.
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.fillStyle = dim; g.font = `700 13px ${NUM}`; g.fillText('BUILDER QUEST · CAMPAIGN MAP', 30, 578);
    g.fillStyle = ink; g.font = `700 34px ${FACE}`; g.fillText(town || 'Builder Quest', 30, 614, 640);
    const n = String(c.fallen), rest = ` of ${c.total} foes fallen`;
    g.font = `700 30px ${NUM}`; const nw = g.measureText(n).width; g.font = `700 20px ${NUM}`; const rw = g.measureText(rest).width;
    const bw = nw + rw + 32, bx = PW - 30 - bw;
    g.fillStyle = '#03100D'; g.fillRect(bx, 568, bw, 46); g.strokeStyle = cs.getPropertyValue('--hard').trim() || '#000'; g.lineWidth = 2; g.strokeRect(bx, 568, bw, 46);
    g.fillStyle = hud; g.font = `700 30px ${NUM}`; g.fillText(n, bx + 16, 602);
    g.fillStyle = ink; g.font = `700 20px ${NUM}`; g.fillText(rest, bx + 16 + nw, 601);
    if(c.won){ g.fillStyle = hud; g.font = `700 15px ${NUM}`; g.textAlign = 'right'; g.fillText('Every foe has fallen.', PW - 30, 558); }
  }
  async function picture(){
    if(!last || last.sample || !els || dlg.open) return;
    let canName = false; try{ canName = !!(S.live || (!window.claude?.use && !window.BQHost)); }catch{}
    const town = canName && last.name || '';
    body.innerHTML = `<div class="dlg portrait bm-print">
      <div class="dlg-h"><div><p class="eyebrow">Builder Quest · Print shop</p>
        <h2 id="dlgTitle">Battle map picture</h2></div><button class="x" id="dlgX" aria-label="Close">✕</button></div>
      <canvas width="${PW*2}" height="${PH*2}" role="img" aria-label="Preview of your battle map" hidden></canvas>
      <fieldset disabled><legend class="vh">Picture options</legend>
        ${town ? `<label class="portrait-check"><input type="checkbox" id="bmPrintName"> Include town name</label><p class="note">${esc(town)}</p>` : ''}
      </fieldset>
      <div class="row"><button type="button" class="btn cta" id="bmPrintSave" disabled>Download PNG</button>
        <span class="note" role="status">Drawing your map…</span></div>
      <p class="note">Only the picture above goes into your file: no quest work, notes or points. Nothing is posted.</p>
    </div>`;
    const canvas = body.querySelector('canvas'), save = body.querySelector('#bmPrintSave'), options = body.querySelector('fieldset');
    const names = body.querySelector('#bmPrintName'), note = body.querySelector('[role=status]');
    body.querySelector('#dlgX').onclick = ()=>dlg.close();
    dlg.showModal(); dlg.scrollTop = 0;
    dlg.addEventListener('close', ()=>{ if(!dlg.open && canvas.isConnected) body.replaceChildren(); }, {once:true});
    try{
      const c = campaign(last.subs);
      const [art] = await Promise.all([printArt(c), document.fonts.load(`700 34px ${FACE}`).catch(()=>{})]);
      if(!dlg.open || !canvas.isConnected) return;
      // A redraw can fail too (a lost canvas): then say so and offer no download of a half-drawn picture.
      let drawn = false;
      const refresh = ()=>{
        const name = names?.checked && town || '';
        try{
          drawPrint(canvas, c, art, name);
          canvas.setAttribute('aria-label', `Battle map of ${name || 'your town'}: ${c.fallen} of ${c.total} foes fallen`);
          note.textContent = `${canvas.width} × ${canvas.height} px`; drawn = true;
        }catch{ drawn = false; note.textContent = 'Couldn’t draw the map. Close this and try again.'; }
        save.disabled = !drawn;
      };
      refresh(); if(!drawn) return;
      canvas.hidden = false; options.disabled = false;
      options.onchange = refresh;
      save.onclick = async ()=>{
        options.disabled = save.disabled = true;
        note.textContent = 'Preparing PNG…';
        try{
          const file = await new Promise(resolve=>canvas.toBlob(resolve, 'image/png'));
          if(!dlg.open || !canvas.isConnected || last.sample) return;
          if(!file) throw new Error('Image unavailable');
          await saveStudioImage(file, 'builder-quest-battle-map.png');
          note.textContent = 'PNG ready. Share it with a friend!';
        }catch(e){ note.textContent = ['cancelled','dismissed'].includes(e?.code) ? 'Download cancelled.' : 'Couldn’t save this image. Try again.'; }
        finally{ options.disabled = false; save.disabled = !drawn; }
      };
    }catch{ if(canvas.isConnected) note.textContent = 'Couldn’t draw the map. Close this and try again.'; }
  }

  /* ---------- victory ---------- */
  function fell(id){
    const q = qOf(id); if(!q || q.side || q.partner || q.future) return;
    if(!queue.includes(id)) queue.push(id);
    tab();
    setTimeout(drain, 60);
  }
  function drain(){
    if(playing || !queue.length || !last || !els) return;
    if(mode!=='battle' || view()!=='map' || dlg.open || last.sample || document.hidden) return;
    const c = campaign(last.subs);
    const state = id => (c.fronts[qOf(id).track].foes.find(f=>f.id===id) || {}).state;
    const ready = queue.filter(id=>state(id)==='fallen'); if(!ready.length) return;
    paint(); // the DOM must show the fallen state before the victory plays over it
    for(const id of ready) queue.splice(queue.indexOf(id), 1);
    tab();
    play(ready, c);
  }
  function announce(m){ if(!els) return; els.live.textContent = ''; setTimeout(()=>{ els.live.textContent = m; }, 30); }
  function play(ids, c){
    const id = ids[0], q = qOf(id), t = trk(q.track), F = c.fronts[q.track], k = F.foes.findIndex(f=>f.id===id);
    const nx = F.foes.find(f=>f.state==='facing');
    announce(`${nameOf(id,'fallen')} fell. ${t.place}: ${F.fallen} of ${F.total} foes fallen.${F.won ? ' ' + t.place + ' is won.' : nx ? ' Next: ' + nameOf(nx.id,'facing') + '.' : ''}`);
    // Sound follows the sound setting, not motion: a foe topples, and a won front gets its fanfare.
    const cue = e => { try{ soundCue(e, q.track); }catch{} };
    cue('fell');
    if(F.won && !ids.slice(1).some(o=>qOf(o).track===q.track)) setTimeout(()=>cue('front'), 700);
    const rest = ()=>{ if(ids.length > 1) setTimeout(()=>play(ids.slice(1), c), 200); else drain(); };
    if(motionOff()) return rest();
    const mk = MARKS[id]; if(!mk) return rest();
    const r = els.table.getBoundingClientRect(); if(r.bottom < 0 || r.top > innerHeight) els.table.scrollIntoView({block:'center'});
    els.host.classList.add('bm-playing');
    const burst = document.createElement('span'); burst.className = 'bm-burst'; burst.setAttribute('aria-hidden','true');
    burst.style.cssText = mk.getAttribute('style');
    let pal = []; try{ pal = (typeof Foes!=='undefined' && Foes.colours && Foes.colours(id)) || []; }catch{}
    burst.innerHTML = `<span class="bm-art">${foeArt(id,'facing',layName==='wide' ? 64 : 48)}</span>` + Array.from({length:18}, (_,n)=>{ const ang = n/18*Math.PI*2 + (n%3)*.2, d = 34 + (n%4)*12;
      return `<i style="${pal.length ? 'background:' + pal[n % pal.length] + ';' : ''}--dx:${(Math.cos(ang)*d).toFixed(0)}px;--dy:${(Math.sin(ang)*d*.7 - 10).toFixed(0)}px;animation-delay:${(.45 + (n%5)*.03).toFixed(2)}s"></i>`; }).join('');
    els.marks.append(burst);
    const parts = [mk, ...els.over.querySelectorAll(`[data-seg="${q.track}:${k}"],[data-disc="${id}"],[data-banner="${q.track}"]`)];
    if(nx && MARKS[nx.id]){ parts.push(MARKS[nx.id]);
      const lift = document.createElement('span'); lift.className = 'bm-lift'; lift.setAttribute('aria-hidden','true'); lift.style.cssText = MARKS[nx.id].getAttribute('style'); els.marks.append(lift); parts.push(lift); }
    parts.forEach(p=>p.classList.add('bm-v'));
    let over = false;
    const end = ()=>{ if(over) return; over = true; clearTimeout(timer); document.removeEventListener('pointerdown', end, true); document.removeEventListener('keydown', end, true);
      burst.remove(); els.marks.querySelector('.bm-lift')?.remove(); parts.forEach(p=>p.classList?.remove('bm-v')); els.host.classList.remove('bm-playing'); playing = null; rest(); };
    playing = id;
    const timer = setTimeout(end, 2600);
    document.addEventListener('pointerdown', end, true); document.addEventListener('keydown', end, true);
  }

  return {campaign, render:update, show, fell};
})();
