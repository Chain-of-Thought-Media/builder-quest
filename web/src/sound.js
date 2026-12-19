// The valley music box. All notes and ambience are made here, on demand.
// Never persist playback permission or construct a context before the player opts in.
const {setupSound, soundCue}=(()=>{
  const mix={volume:55, music:true, nature:true, effects:true};
  const storageKey='bq-sound';
  let player=null, button, mute, problem='';
  function readMix(){
    try{
      const saved=JSON.parse(localStorage.getItem(storageKey));
      if(Number.isInteger(saved?.volume) && saved.volume>=0 && saved.volume<=100) mix.volume=saved.volume;
      for(const key of ['music','nature','effects']) if(typeof saved?.[key]==='boolean') mix[key]=saved[key];
    }catch{}
  }
  function writeMix(){
    try{localStorage.setItem(storageKey,JSON.stringify(mix))}catch{}
  }

  // Two original eight-bar phrases in 6/8. Each row gives the harmony and
  // six eighth notes (MIDI, 0 for space). The second starts on the relative minor.
  const chords={
    D:[38,54,57,62], Bm:[35,54,57,62], G:[43,55,59,62],
    A:[45,52,57,61], Em:[40,55,59,64], 'F#m':[42,54,57,61]
  };
  const meadow=[
    ['D',66,0,69,71,0,69], ['G',74,0,0,71,0,0],
    ['Em',67,0,64,66,67,0], ['A',69,0,0,0,0,64],
    ['Bm',66,0,0,69,0,71], ['G',76,0,74,71,0,67],
    ['A',69,0,0,64,0,61], ['D',62,0,0,0,0,0]
  ];
  const lanterns=[
    ['Bm',74,0,0,69,71,0], ['F#m',73,0,0,69,0,66],
    ['G',67,0,71,74,0,0], ['D',69,0,0,0,0,0],
    ['Em',64,0,67,71,0,69], ['G',67,0,0,62,0,0],
    ['A',64,0,0,61,64,0], ['Bm',59,0,0,0,0,0]
  ];
  // Each building has its own little signature, also quoted by the score.
  const districts={
    maker:['mallet',62,69,74], writer:['glass',76,74,71], founder:['reed',57,62,69],
    seller:['lute',64,69,66,62], show:['bell',66,69,71,78]
  };
  const motifs={
    pet:['mallet',76,81,79], quest:['lute',62,69], saved:['mallet',66,74], export:['glass',69,74,78],
    pass:['bell',62,66,69,74,78], growth:['mallet',50,57,62,69], level:['glass',62,66,69,71,74,81],
    // The battle map and the duel: a shield cracks, a foe topples, a whole front is won.
    shield:['glass',88,83], fell:['mallet',69,64,57,50], front:['bell',57,62,69,74,81,86]
  };
  const quiet=()=>document.documentElement.classList.contains('quiet-town');
  const moon=()=>document.documentElement.dataset.valley==='night';
  const sky=()=>document.getElementById('world')?.firstElementChild?.dataset.weather;
  const hz=key=>440*2**((key-69)/12);

  function orchestra(ctx){
    function gain(out,value=1){
      const node=ctx.createGain();
      node.gain.value=value;
      node.connect(out);
      return node;
    }
    function ease(param,value,time=.05){
      param.setTargetAtTime(value,ctx.currentTime,time);
    }
    const master=gain(ctx.destination,0);
    const music=gain(master,0), effects=gain(master,0), nature=gain(master,0);
    // A pair of very quiet reflections gives the dry strings some room.
    const hall=gain(music);
    function stereo(out,pan){
      if(!pan || !ctx.createStereoPanner) return out;
      const node=ctx.createStereoPanner();
      node.pan.value=pan;
      node.connect(out);
      return node;
    }
    for(const [seconds,pan] of [[.125,-.52],[.265,.52]]){
      const tap=ctx.createDelay();
      tap.delayTime.value=seconds;
      hall.connect(tap);
      tap.connect(gain(stereo(music,pan),.105));
    }
    // Additive timbres. Longer attacks on the reed, bass and bowed harmonies.
    const colors={
      reed:[1,.22,.085,.012], pad:[1,.27,.14,.055], bass:[1,.4,.125],
      glass:[1,.03,.16,.022,.045], bell:[1,.5,.08,.26,.03,.07],
      lute:[1,.52,.19,.13,.08,.025], mallet:[1,.07,.02,.28]
    };
    const waves={};
    for(const [name,partials] of Object.entries(colors)){
      waves[name]=ctx.createPeriodicWave(new Float32Array(partials.length+1),new Float32Array([0,...partials]));
    }
    function note(out,voice,key,time,length,level,pan=0,bend=0){
      const osc=ctx.createOscillator(), shape=gain(stereo(out,pan),0);
      if(waves[voice]) osc.setPeriodicWave(waves[voice]);
      osc.frequency.setValueAtTime(hz(key),time);
      if(bend) osc.frequency.exponentialRampToValueAtTime(hz(key+bend),time+length*.75);
      // The reed settles into tune as it speaks, with a slight vibrato.
      if(voice==='reed'){
        osc.detune.setValueAtTime(-13,time);
        for(let t=.07;t<length;t+=.05) osc.detune.linearRampToValueAtTime(4*Math.sin(t*31),time+t);
      }
      const sustain={pad:.44,reed:.085,bass:.07}[voice];
      const attack=Math.min(sustain || .009,length*.22);
      shape.gain.setValueAtTime(0,time);
      shape.gain.linearRampToValueAtTime(level,time+attack);
      if(sustain) shape.gain.exponentialRampToValueAtTime(level*.45,time+length*.64);
      shape.gain.exponentialRampToValueAtTime(.00004,time+length);
      osc.connect(shape);
      osc.start(time);
      osc.stop(time+length+.01);
    }

    // One procedural noise bed, filtered into wind in the canopy and a stream.
    // Rain swells the upper register and replaces birdsong with pitched droplets.
    const air=ctx.createBuffer(1,16000*7,16000);
    const data=air.getChannelData(0);
    for(let i=0;i<data.length;i++) data[i]=Math.random()*2-1;
    function breeze(frequency,pan,rate){
      const loop=ctx.createBufferSource(), band=ctx.createBiquadFilter();
      const level=gain(stereo(nature,pan),0);
      loop.buffer=air; loop.loop=true; loop.playbackRate.value=rate;
      band.type='bandpass'; band.frequency.value=frequency; band.Q.value=.82;
      loop.connect(band); band.connect(level); loop.start();
      return level.gain;
    }
    const wind=breeze(325,-.32,1), water=breeze(1840,.32,.79);
    let nextCall=2.2;
    function wildlife(t,rain,night){
      if(t<nextCall) return;
      nextCall=t+(rain?1.7:10)+Math.random()*(rain?1.9:12);
      const pan=Math.random()-.5;
      if(rain){
        note(nature,'sine',75+Math.random()*7,t,.16,.013,pan,7);
        note(nature,'sine',68+Math.random()*5,t+.31,.18,.009,pan,9);
      }else if(night){
        for(let i=0;i<3;i++) note(nature,'sine',96,t+i*.135,.09,.005,pan,1);
      }else{
        const key=85+Math.random()*4;
        note(nature,'sine',key,t,.21,.014,pan,7);
        note(nature,'sine',key+5,t+.21,.26,.012,pan,-3);
        note(nature,'sine',key+1,t+.67,.22,.009,pan,8);
      }
    }

    let step=0, nextBeat=0, district, lastTravel=-1, lastSaved=-10;
    let phrase=meadow, beat=.366;
    function score(t,night,rain,reading){
      const slot=step%6, bar=Math.floor(step/6), passage=Math.floor(bar/8);
      // Wait for a downbeat before changing harmony or tempo under held notes.
      if(!slot){
        phrase=(passage+(night?1:0))%2 ? lanterns : meadow;
        beat=night ? .436 : rain ? .407 : .366;
      }
      const [name,...line]=phrase[bar%8];
      const harmony=chords[name], sparse=passage%4===3 || reading;
      step++;
      nextBeat=t+beat;
      // Leave a bar for wind and water before each new cycle.
      if(bar%32===31) return;
      if(!slot){
        note(hall,'bass',harmony[0],t,beat*6,.081);
        for(let i=1;i<=3;i++) note(hall,'pad',harmony[i],t+.023*i,beat*7,.028,(i-2)*.28);
      }
      if(slot===1 || slot===4 || (!sparse && slot===3)){
        const degree=[0,1,0,3,2,0][slot];
        note(hall,night?'glass':'lute',harmony[degree],t,beat*4,.051,-.22);
      }
      if(!sparse && district && bar%8===7){
        if(slot<district.length-1) note(hall,district[0],district[slot+1],t,1.36,.066,.18);
      }else if(!sparse && line[slot]){
        const until=line.slice(slot+1).findIndex(Boolean);
        const length=beat*(until===-1?6-slot:until+1);
        const voice=district?.[0] || (rain?'reed':night?'glass':sky()==='petals'?'lute':passage%2?'reed':'mallet');
        note(hall,voice,line[slot],t,Math.min(2,length+.47),.076,.18);
      }
      // Let the backing breathe for a whole phrase before the melody returns.
      if(passage%4===2 && slot===5 && bar%2===0 && !reading){
        note(hall,'glass',harmony[3]+12,t,1.84,.032,.32);
      }
    }
    function tick(){
      if(ctx.state!=='running' || document.hidden) return;
      const now=ctx.currentTime, rain=sky()==='rain', night=moon();
      const visiting=dlg.open && (document.getElementById('tourArt') || document.getElementById('fm'));
      if(!visiting){
        const stop=document.querySelector('#cinemaBar:not([hidden]) output')?.textContent;
        district=stop && districts[TRACKS.find(track=>track.place===stop)?.id];
      }
      const reading=(dlg.open && !document.getElementById('soundMixer') && !document.getElementById('tourArt')) ||
        document.getElementById('v-map').hidden;
      if(mix.music){
        ease(music.gain,reading ? .5 : 1,.29);
        // Schedule on the audio clock so the map can repaint without moving a note.
        nextBeat=Math.max(now+.02,nextBeat);
        while(nextBeat<now+.55) score(nextBeat,night,rain,reading);
      }
      if(mix.nature){
        ease(nature.gain,reading ? .32 : 1,.4);
        ease(wind,.061+.021*Math.sin(now*.47)+(sky()==='petals' ? .025 : 0),.48);
        ease(water,rain ? .115 : night ? .019 : .034,.42);
        if(!reading && !quiet()) wildlife(now+.1,rain,night);
      }
    }
    function update(){
      ease(master.gain,(mix.volume/100)**1.6,.028);
      ease(effects.gain,mix.effects?1:0,.015);
      if(!mix.music) ease(music.gain,0,.018);
      if(!mix.nature) ease(nature.gain,0,.018);
      tick();
    }
    function cue(event,track){
      if(ctx.state!=='running' || document.hidden) return;
      const local=Array.isArray(districts[track])?districts[track]:null;
      if(event==='visit' || event==='quest') district=local;
      if(!mix.effects || !mix.volume) return;
      const t=ctx.currentTime+.012;
      if(event==='saved' && t-lastSaved<8) return;
      if(event==='saved') lastSaved=t;
      // Fast travel skips repeated signatures. Starting a quest from elsewhere
      // plays a short quote of the district's opening and closing notes.
      if(event==='quest' || event==='visit'){
        if(t-lastTravel<.24) return;
        lastTravel=t;
      }
      let motif=motifs[event];
      if(event==='visit') motif=local;
      if(event==='quest' && local) motif=[local[0],local[1],local[local.length-1]];
      if(!Array.isArray(motif)) return;
      const [voice,...keys]=motif;
      const pace=event==='growth' ? .19 : event==='level' ? .145 : event==='shield' ? .045 : event==='fell' ? .12 : .105;
      const soft=event==='saved' || event==='quest' || event==='shield';
      const level=(soft ? .052 : .107)*(quiet() ? .72 : 1);
      // A shield is a short tick: several land 180 ms apart and must not smear into the fanfare.
      const length=event==='shield' ? .14 : soft ? .44 : .99;
      keys.forEach((key,i)=>{
        const time=t+pace*i;
        note(effects,voice,key,time,length,level);
        if(event==='pass' || event==='level' || event==='front') note(effects,'lute',key-12,time,1.22,.055,-.12);
      });
    }
    return {update,tick,cue,fade:()=>ease(master.gain,0,.005)};
  }

  // Desktop browsers may pause Web Audio in the background. Stop scheduling
  // explicitly too. Late promises from a previous graph must not restart it.
  function closeContext(ctx){
    try{ctx.close().catch(()=>{})}catch{}
  }
  function stop(message='',immediate=false){
    const old=player;
    player=null;
    if(old){
      clearInterval(old.interval);
      clearTimeout(old.timeout);
      // A short release prevents an audible click when muting mid-note.
      if(!immediate && !message && !document.hidden && old.ctx.state==='running'){
        old.band.fade();
        setTimeout(()=>closeContext(old.ctx),45);
      }else closeContext(old.ctx);
    }
    problem=message;
    refresh();
  }
  function unavailable(){
    stop('Your browser couldn’t start audio. You can still play in silence.');
  }
  function soundCue(event,track){
    try{player?.band.cue(event,track)}catch{unavailable()}
  }
  function sync(){
    const p=player;
    if(!p) return;
    const active=!document.hidden && mix.volume>0 && (mix.music || mix.nature || mix.effects);
    function attempt(fn){
      if(player!==p) return;
      try{fn()}catch{unavailable()}
    }
    attempt(()=>{
      if(active && (mix.music || mix.nature)){
        if(!p.interval) p.interval=setInterval(()=>attempt(p.band.tick),220);
      }else{
        clearInterval(p.interval);
        p.interval=null;
      }
      if(p.live===active){p.band.update();return}
      p.live=active;
      clearTimeout(p.timeout);
      const change=active ? p.ctx.resume() : p.ctx.suspend();
      if(active){
        p.timeout=setTimeout(()=>{
          if(player===p && p.live && p.ctx.state!=='running') unavailable();
        },2500);
      }
      change.then(()=>{
        if(p.live===active) attempt(p.band.update);
      },()=>attempt(unavailable));
    });
  }
  function start(){
    try{
      const Audio=window.AudioContext || window.webkitAudioContext;
      player={ctx:new Audio()};
      player.band=orchestra(player.ctx);
      problem='';
      sync();
      refresh();
    }catch{unavailable()}
  }

  const speaker=on=>`<svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
    <path d="M1 6h3l4-4v12l-4-4H1z"/><path d="${on?'M10 5q3 3 0 6M12 3q5 5 0 10':'M10 6l5 5m0-5-5 5'}" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>`;
  const gramophone=`<svg aria-hidden="true" viewBox="0 0 72 60" width="76" height="64" shape-rendering="crispEdges">
    <path fill="#34203b" d="M49 2h9v3h4v6h3v12h-3v6h-6v-2H46v3H35v3H23v-3H12V16h11v2h9v-3h6v-4h5V7h6z"/>
    <path fill="#ba552a" d="M47 9h10v15h-9v-3H34v6H20v-5h16v-6h6v-3h5z"/>
    <path fill="#ffb539" d="M51 5h4v4h-3v8h4v8H43v3H33v3H21v-3h-6v-9h6v5h14v-4h6v-5h5v-5h5z"/>
    <path fill="#fff2a5" d="M16 19h5v4h-5zM39 18h4v-4h5v-4h4v6h-4v4h-5v2h-4z"/>
    <path fill="#ffe379" d="M51 5h7v3h3v6h2v9h-3v4h-6v-4h-3v-5h-3V9h3z"/>
    <path fill="#a95032" d="M52 8h5v3h3v6h1v5h-3v2h-3v-4h-2v-4h-3v-6h2z"/>
    <path fill="#682940" d="M53 11h3v3h2v7h-3v-4h-2z"/>
    <path fill="#34203b" d="M13 31h7v4h36v3h6v17h-4v4h-8v-4H22v4h-8v-4H9V38h4z"/>
    <path fill="#f3a64d" d="M11 40h49v3H11zM15 28h3v10h-3zM16 44h39v8H16z"/>
    <path fill="#994234" d="M13 44h45v8H13z"/>
    <path fill="#48243e" d="M17 46h6v4h-6zM48 46h6v4h-6z"/>
    <path fill="#ffe48f" d="M30 46h11v4H30zM22 33h7v3h-7z"/>
    <path fill="#e35849" d="M35 34h9v4h-9z"/>
    <g class="sound-notes" fill="currentColor"><path d="M17 4h10v7h-4V7h-3v7h-6v-4h3zM32 7h3v3h-3zM7 15h3v3H7z"/></g>
  </svg>`;
  function songTitle(){
    if(sky()==='rain') return 'Rain on rooftops';
    if(sky()==='petals') return 'Orchard breeze';
    return moon()?'Lanterns on the river':'Meadow morning';
  }
  function refresh(){
    const enabled=!!player, audible=enabled && player.live;
    button.innerHTML=speaker(audible)+(audible?'Sound on':'Sound off');
    button.dataset.playing=String(audible);
    mute.hidden=!audible;
    const panel=document.getElementById('soundMixer');
    if(!panel) return;
    panel.dataset.playing=String(audible);
    panel.querySelector('#soundPower').textContent=enabled?'Mute sound':'Turn sound on';
    panel.querySelector('output').textContent=mix.volume+'%';
    panel.querySelector('#soundVolume').setAttribute('aria-valuetext',mix.volume+'%');
    const status=panel.querySelector('[role=status]');
    status.textContent=problem || (!enabled?'Sound starts off each time you open the game.':
      !mix.volume?'Raise the volume to hear the town.':
      !mix.music && !mix.effects && !mix.nature?'Choose at least one layer to hear the town.':
      mix.music?'The score changes with the sky and the places you visit.':
      mix.nature?'Wind and water change with the weather.':'You’ll hear quest sounds only.');
  }
  function openMixer(){
    const layer=(id,title,description)=>`<label>
      <span><strong>${title}</strong><span class="note" id="sound-${id}">${description}</span></span>
      <input type="checkbox" name="${id}" aria-label="${title}" aria-describedby="sound-${id}" ${mix[id]?'checked':''}></label>`;
    body.innerHTML=`<div id="soundMixer" class="dlg">
      <div class="dlg-h"><h2 id="dlgTitle">Town sounds</h2><button type="button" id="dlgX" class="x" aria-label="Close">✕</button></div>
      <div class="sound-album">${gramophone}<div><p class="eyebrow">Music box</p><h3>${songTitle()}</h3></div></div>
      <button class="btn cta" type="button" id="soundPower"></button>
      <div class="sound-volume"><label for="soundVolume">Volume</label><output for="soundVolume"></output>
        <input type="range" id="soundVolume" min="0" max="100" value="${mix.volume}"></div>
      <div class="sound-layers">
        ${layer('music','Music','Lute, bells and soft strings')}
        ${layer('nature','Nature','Wind, water and weather')}
        ${layer('effects','Effects','Visits, saves and celebrations')}
      </div>
      <p role="status" class="note"></p></div>`;
    const panel=document.getElementById('soundMixer');
    panel.querySelector('#dlgX').onclick=()=>dlg.close();
    panel.querySelector('#soundPower').onclick=()=>player?stop():start();
    panel.querySelector('#soundVolume').oninput=e=>{
      mix.volume=e.target.valueAsNumber;
      writeMix();sync();refresh();
    };
    panel.querySelectorAll('input[type=checkbox]').forEach(box=>{
      box.onchange=()=>{
        mix[box.name]=box.checked;
        writeMix();sync();refresh();
        if(box.name==='effects' && box.checked) soundCue('quest');
      };
    });
    refresh();
    dlg.showModal();
    dlg.scrollTop=0;
  }
  function setupSound(){
    if(button) return;
    readMix();
    button=document.getElementById('soundBtn');
    button.setAttribute('aria-haspopup','dialog');
    button.title='Sound settings';
    button.onclick=openMixer;
    mute=document.createElement('button');
    mute.type='button';mute.className='btn';mute.id='muteTown';
    mute.setAttribute('aria-label','Mute town sounds');mute.title='Mute town sounds';
    mute.innerHTML=speaker(true);
    mute.onclick=()=>{
      stop();
      document.getElementById('skinBtn').focus({preventScroll:true});
    };
    document.getElementById('skinBtn').before(mute);
    document.addEventListener('visibilitychange',sync);
    window.addEventListener('pagehide',()=>stop('',true));
    refresh();
  }
  return {setupSound,soundCue};
})();
