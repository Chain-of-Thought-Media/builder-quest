// Hints are conversations, not completion checks. The next quest comes from
// the live district, even while the player is previewing a later growth stage.
const districtVoices = {
  maker: {
    member:1, story:'I made a bell that rings when I lose my keys. Now I need a bell for the bell.',
    after:['The shop is humming! Bring me the thing you built that still takes two hands to use.',
      'Give someone your tool and keep quiet for a minute. Watch where their finger hesitates. Fix that bit first.']
  },
  writer: {
    member:2, story:'I keep a shelf for books that don’t exist yet. Your name’s on a little brass plate under the third one.',
    after:['A whole shelf of your work! Which line would you like someone to find a hundred years from now?',
      'Read three old pieces aloud. Copy your favorite sentence from each into a letter to your future self.']
  },
  founder: {
    member:3, story:'I used to carry maps of every inlet. Then a fisher taught me to ask where the gulls land.',
    after:['You’ve charted this stretch of coast. What did people keep asking you about on the way?',
      'Pick one person you spoke to earlier. Tell them what you changed because of their advice.']
  },
  seller: {
    member:4, story:'My first customer wanted flowers that would last forever. We pressed a violet between two sheets of glass.',
    after:['Your prices are up. Now watch the stall. Which question do you keep hearing?',
      'Add a line to your shop answering that question. Ask a fresh pair of eyes to find it.']
  },
  show: {
    member:5, story:'I keep every opening-night ticket stub. The first one says “Admit one nervous aunt.” Best crowd I’ve had.',
    after:['The curtain’s down on this act. Which moment got the biggest reaction?',
      'Tell a friend about the idea you put away. Ask what they’d steal for a sequel.']
  }
};

const guideNotes = {
  m1:['A good town name fits on a tiny sign. Say your favorites aloud as if you’re calling the last train home.',
      'Give visitors a welcome, then a peculiar local rule. What might they trip over on the way to the inn?'],
  m2:['My jars start with scraps. Put in a useful idea, a ridiculous one and one you could make before lunch.',
      'Draw once and write down what came out. Open the shared page in another browser to check that the jar works there.'],
  m3:['Which job had you muttering at your screen this week? Start with the bit you had to do twice.',
      'Run yesterday’s task through your tool. Jot down what you put in and what came out. That’s your field test.'],
  w1:['I collect funny turns of phrase. Give your villager a habit I could hear with my eyes shut.',
      'Try five lines about borrowing a ladder. Let the habit interrupt the conversation at the worst possible moment.'],
  w2:['A poem can fit on the back of a library card. Start with one sound you heard on your way here.',
      'Read it aloud and break a line wherever you catch your breath. Once it’s published, check the page opens for a stranger.'],
  w3:['I save letters that tell me one tiny, surprising thing. What could five friends learn from you this week?',
      'Try one headline, a short story and a question. After sending, count the recipients and save any replies you want to mention.'],
  f1:['I can steer for one dock at a time. Pick a specific person and the moment their day goes wrong.',
      'Try “I’m building ___ for ___ who struggle with ___.” Read it in one breath and trim any extra cargo.'],
  f2:['Ask five potential customers about the last time the problem happened. Let them steer before you describe your idea.',
      'Keep a line of notes per person, without names. Mark the detail that took you furthest off your original course.'],
  f3:['Ask for something you really want. A short trial or a meeting can tell you which way the tide is turning.',
      'If someone declines, thank them. Record the request, their response and what you’d change next time. Keep their name private.'],
  s1:['From across the market, I need to see what you sell and what to do next. Make those two things big.',
      'Cover everything except the button. Does it say what happens next? Try “Reserve a bouquet” in place of “Click here.”'],
  s2:['I count the stems, the ribbon and the hour it took to arrange them. What goes into your price?',
      'Put the price and currency right beside the thing you’re selling. Check that visitors can see both without signing in.'],
  x1:['A rehearsal only needs one person in the front row. Show them the part you’re most curious about.',
      'Ask “Where did you want to look next?” Write down one thing they actually said, without their name.'],
  x2:['Open with the scene where something finally worked. A tiny demo can earn its own standing ovation.',
      'Share a before-and-after on a social network. Save the post link and note any reaction that caught you off guard.'],
  x3:['Even a good scene can get cut. Name the project you’re setting aside and the moment you knew it was time.',
      'Write one sentence on what changed and another on the cost of continuing. Which prop would you keep for the next show?']
};

function guideLines(id, next){
  const voice=districtVoices[id];
  const tips=next ? guideNotes[next.id] || [next.make, next.rubric.join(' · ')] : voice.after;
  return [...tips, voice.story];
}

function districtGuide(id, next){
  // Sample towns don't have their own wardrobe. Never borrow the viewer's.
  if(S.sample || !districtVoices[id]) return '';
  const index=districtVoices[id].member;
  const person=Wardrobe.guide(index);
  const companion=Wardrobe.party().find(item=>item.i===index);
  const needs=Rules.wardrobe(S.subs,Q).member[index].map(q=>'“'+qById(q).title+'”');
  const recruitment=companion
    ? `<button class="edit-guide" type="button">Edit ${esc(person.name)}’s look →</button>`
    : `<span>Pass ${esc(needs.join(' + '))}${practice?' on Claude':''} to recruit ${esc(person.name)}.</span>`;
  const tabs=[next?'Hint':'What’s next?', 'Try this', 'My story'];
  return `<section class="district-guide" aria-labelledby="guideName">
    <div class="guide-picture" style="--focus:${TOWN_AT[id][0]/12}%">
      ${Wardrobe.figure(companion?.look || person.look)}
    </div>
    <div class="guide-name"><h3 id="guideName">${esc(person.name)}</h3><span>${esc(person.role)}</span></div>
    <div class="guide-topics" role="group" aria-label="Ask ${esc(person.name)}">
      ${tabs.map((label,i)=>`<button type="button" aria-pressed="${!i}" aria-controls="guideLine">${label}</button>`).join('')}
    </div>
    <p id="guideLine" aria-live="polite">${esc(guideLines(id,next)[0])}</p>
    <div class="guide-party">${recruitment}</div>
  </section>`;
}

function wireGuide(id, next){
  const panel=body.querySelector('.district-guide');
  if(!panel || S.sample) return;
  const lines=guideLines(id,next);
  const buttons=panel.querySelectorAll('.guide-topics button');
  buttons.forEach((button,i)=>{
    button.onclick=()=>{
      if(button.getAttribute('aria-pressed')==='true') return;
      buttons.forEach(b=>b.setAttribute('aria-pressed', String(b===button)));
      panel.querySelector('#guideLine').textContent=lines[i];
      if(!motionOff()) panel.querySelector('.hero-doll').animate(
        [{transform:'translateY(0)'},{transform:'translateY(-4px)'},{transform:'translateY(0)'}],
        {duration:300,easing:'steps(6)'});
    };
  });
  const edit=panel.querySelector('.edit-guide');
  if(edit) edit.onclick=()=>{
    const index=districtVoices[id].member;
    if(!S.sample && Wardrobe.party().some(item=>item.i===index)) Wardrobe.open('member',index);
  };
}
