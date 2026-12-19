"""A failed save cannot award a badge. Retry writes the same review without a second judge call. The quest duel shows the foe's shields."""
from pathlib import Path
import os, re
from playwright.sync_api import expect,sync_playwright

HERE=Path(__file__).resolve().parent
GAME=(HERE.parents[1]/'web/dist/index.html').read_text(encoding='utf-8')
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROME','/usr/bin/chromium'),
                              chromium_sandbox=os.getenv('CHROME_SANDBOX','1') != '0')
    page=browser.new_page(viewport={'width':360,'height':760},reduced_motion='reduce')
    page.set_default_timeout(12000)
    page.add_init_script(path=HERE/'stub.js')
    page.route('**/*',lambda r:r.fulfill(content_type='text/html;charset=utf-8',body=GAME))
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.goto('https://game.test/')
    page.wait_for_function('S.live')
    page.evaluate("""() => {
      const first=judge, persist=saveSub;
      window.attempts=0; window.records=[];
      judge=async(...args)=>{attempts++;return first(...args)};
      saveSub=async(sub)=>{records.push(sub.id);if(records.length===1) throw Error('disconnected'); return persist(sub)};
      openQuest('m1',{agent:'practice mode',work:'Welcome to Lantern Vale. We make our own starlight.'});
    }""")
    page.click('#go')
    expect(page.locator('#retryReview')).to_be_visible()
    assert not page.locator('.verdict.pass,.new-thread,.next-step').count()
    assert page.evaluate('S.grew.length===0 && S.subs.length===0 && questDrafts().length===1')
    page.click('#retryReview')
    expect(page.locator('#backToTown')).to_be_visible()
    assert page.evaluate('attempts===1 && records.length===2 && records[0]===records[1]')
    assert page.evaluate('S.grew.length===1 && questDrafts().length===0')
    notes = page.text_content('.agent-notes')  # inside the closed "Share or save this" disclosure
    assert 'Copy Ada' in notes and 'practice mode' not in notes
    assert page.locator('.next-step button').bounding_box()['y'] < 720
    expect(page.locator('.new-thread canvas')).to_be_hidden()
    expect(page.locator('.new-thread')).to_contain_text('Dress Pip')
    page.screenshot(path='/tmp/bq-review.png')
    # Every district's first quest comes before a second one: the harder quest this pass opened gets one line.
    expect(page.locator('.next-step .also')).to_have_text('Also unlocked: Idea Jar')
    page.click('.next-step button')
    expect(page.locator('#dlgTitle')).to_have_text('Villager Hello')
    page.emulate_media(reduced_motion='no-preference')
    page.evaluate("openQuest('w1')")
    page.fill('#ev','“Good morning! Did you bring the books?” “Only the ones that can fly.”')
    page.click('#go')
    expect(page.locator('.new-thread')).to_contain_text('Dress Nell')
    expect(page.locator('.new-thread canvas')).to_be_visible()
    expect(page.locator('.room-prize')).to_contain_text('Open tome')
    page.screenshot(path='/tmp/bq-greet.png')
    page.emulate_media(reduced_motion='reduce')
    expect(page.locator('.new-thread canvas')).to_be_hidden()
    page.click('.room-prize')
    expect(page.locator('#homeRoom')).to_be_visible()
    page.evaluate("openQuest('s1')")
    page.fill('#ev','The finest seeds in town. Visit our market every Sunday.')
    page.click('#go')
    expect(page.locator('.new-thread')).to_have_count(2)
    expect(page.locator('.new-thread').last).to_contain_text('Daisy')
    assert page.evaluate('dlg.scrollWidth<=dlg.clientWidth')
    page.screenshot(path='/tmp/bq-gifts.png')
    page.locator('.new-thread').last.click()
    expect(page.locator('[data-slot=hat][data-choice="1"]')).to_have_attribute('aria-pressed','true')
    assert not errors,errors
    print('PASS retry, draft preservation, reward timing, mobile next quest and practice language')
    browser.close()

# The duel: Ada's checklist as the foe's shields. A not-yet shows how close the work came, a reopened quest shows the
# last reading, unreadable checks change nothing, late timers never touch another quest, and a pass fells the foe.
# Records every pitch the game asks for, so a cue is checked by its notes and silence by no audio context at all.
PROBE="""window.probe={contexts:[],pitches:[]};
window.AudioContext=class extends AudioContext{constructor(){super();probe.contexts.push(this)}
  createOscillator(){const o=super.createOscillator(),set=o.frequency.setValueAtTime.bind(o.frequency);
    o.frequency.setValueAtTime=(f,t)=>{probe.pitches.push(Math.round(f));return set(f,t)};return o}};"""
MISS="judge=async()=>({verdict:'needs_more',checks:[true,false,null],feedback:'The sign is there. Which town is it for?'})"
PASS="judge=async()=>({verdict:'pass',checks:[true,true,true],feedback:'A sign with a voice.',quote:''})"
CONTRAST="""() => {
  const rgb = s => s.match(/[\\d.]+/g).slice(0,3).map(Number);
  const lum = c => { const [r,g,b] = c.map(v => { v/=255; return v<=.03928 ? v/12.92 : ((v+.055)/1.055)**2.4; }); return .2126*r+.7152*g+.0722*b; };
  const bg = rgb(getComputedStyle(document.querySelector('#duel')).backgroundColor);
  return [...document.querySelectorAll('#duel .duel-name,#duel .duel-line,#duel .duel-status')].map(el => {
    const cs = getComputedStyle(el), a = lum(rgb(cs.color)), b = lum(bg);
    return [el.className, (Math.max(a,b)+.05)/(Math.min(a,b)+.05), parseFloat(cs.fontSize)];
  });
}"""
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROME','/usr/bin/chromium'),
                              chromium_sandbox=os.getenv('CHROME_SANDBOX','1') != '0')
    page=browser.new_page(viewport={'width':390,'height':844})
    page.set_default_timeout(12000)
    page.add_init_script(PROBE)
    page.add_init_script(path=HERE/'stub.js')
    page.route('**/*',lambda r:r.fulfill(content_type='text/html;charset=utf-8',body=GAME))
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.goto('https://game.test/')
    page.wait_for_function('S.live')
    assert page.evaluate("['sq-map','p-suno'].every(id=>Duel.header(qById(id),{})==='') && Duel.header(qById('m1'),{})!==''")
    # Every openable foe fits above the checklist: 84px on a phone, 96px on a desktop, even with a last reading.
    def tallest():
        return page.evaluate("""() => { const keep=S.subs, d=document.querySelector('#dlg'); if(!d.open) d.showModal(); let top=0;
          for(const q of Q.filter(q=>!q.side&&!q.partner&&!q.future)){
            S.subs=[...keep,...Q.filter(o=>o.track===q.track&&o.tier<q.tier&&!o.side&&!o.partner).map(o=>({questId:o.id,verdict:'pass',tier:'judged',at:1})),
              {questId:q.id,verdict:'needs_more',tier:'judged',at:2,checks:q.rubric.map((_,i)=>i?i===1?null:false:true)}];
            document.querySelector('#dlgBody').innerHTML='<div class=dlg>'+Duel.header(q,{})+'</div>';
            if(!document.querySelector('#duelStatus').textContent.startsWith('Last try')) throw Error('no last reading for '+q.id);
            top=Math.max(top,document.querySelector('#duel').getBoundingClientRect().height); }
          S.subs=keep; d.close(); return top; }""")
    for skin in ['parchment','night','neon','classical']:
        page.evaluate(f"document.documentElement.dataset.skin='{skin}'")
        assert tallest() <= 84, (skin, tallest())
    page.set_viewport_size({'width':1280,'height':900})
    assert tallest() <= 96, tallest()
    page.set_viewport_size({'width':390,'height':844})
    page.evaluate("delete document.documentElement.dataset.skin")
    page.evaluate("openQuest('m1')")
    duel=page.locator('#duel')
    expect(duel).to_have_attribute('role','group')
    expect(duel).to_have_attribute('aria-label','Foe: The Blank Page')
    assert page.evaluate("document.querySelector('.duel-pips').getAttribute('aria-hidden')==='true' && !document.querySelector('#duel [aria-live],#duel [role=status]')")
    expect(page.locator('#duelStatus')).to_have_text('Each checklist line breaks a shield.')
    for name,ratio,size in page.evaluate(CONTRAST):
        assert ratio>=4.5 and size>=12, ('open',name,ratio,size)
    # Not yet: one shield down, one standing, one Ada wasn't sure about.
    page.evaluate(MISS)
    page.fill('#ev','Welcome! Our river sings at dawn and the bakery never closes.')
    page.click('#go')
    expect(page.locator('#out .verdict.more')).to_be_visible()
    expect(page.locator('#duelStatus')).to_have_text('1 of 3 shields down. Still standing: Includes a welcome sign of at least two sentences. Ada wasn’t sure about one more.')
    expect(duel).to_have_class(re.compile('duel-stagger'))
    assert page.evaluate("[...document.querySelectorAll('.duel-pip')].map(p=>p.classList.contains('down')?'down':p.classList.contains('unsure')?'unsure':'up').join()")=='down,up,unsure'
    expect(duel).to_have_attribute('data-state','facing')
    page.wait_for_timeout(400)
    assert page.evaluate('probe.contexts.length')==0  # sound is off: a breaking shield makes no audio at all
    page.screenshot(path='/tmp/bq-duel-notyet.png')
    # Unreadable checks leave the header as it was.
    before=page.inner_html('#duel')
    page.evaluate("Duel.verdict(qById('m1'),{checks:null,passed:false}); Duel.verdict(qById('m1'),{checks:[],passed:false}); Duel.verdict(qById('m1'),{checks:'yes',passed:false})")
    assert page.inner_html('#duel')==before
    # So does a reading of the wrong length, short or long, as Rules.campaign treats it.
    page.evaluate("Duel.verdict(qById('m1'),{checks:[true],passed:false}); Duel.verdict(qById('m1'),{checks:[true,true,true,false],passed:false})")
    assert page.inner_html('#duel')==before
    # Reopened, the dialog shows the last reading without claiming the damage stays.
    page.keyboard.press('Escape')
    page.evaluate("openQuest('m1')")
    expect(page.locator('#duelStatus')).to_have_text('Last try: 1 of 3 shields down, 1 unsure.')
    expect(duel).to_have_class(re.compile('duel-last'))
    assert page.locator('#ev').bounding_box()['y'] < 844
    # A timer from a dialog that has moved on never touches the next quest.
    page.evaluate(PASS)
    page.fill('#ev','Welcome to Lantern Vale. Our river sings at dawn and the bakery never closes.')
    page.evaluate("Duel.verdict(qById('m1'),{checks:[true,true,true],passed:true}); openQuest('w1')")
    page.wait_for_timeout(1600)
    expect(duel).to_have_attribute('data-foe','w1')
    assert page.evaluate("document.querySelector('#duel').dataset.state==='facing' && !document.querySelector('#duel .duel-burst,#duel .foe-fallen,#duel .duel-pip.down') && document.querySelector('#duel').className==='duel'")
    page.evaluate("Duel.verdict(qById('w1'),{checks:[true,true,true],passed:true}); dlg.close()")
    page.wait_for_timeout(1600)
    assert page.evaluate("document.querySelector('#duel').dataset.state==='facing' && !document.querySelector('#duel .duel-pip.down')")
    # A pass: every shield breaks and the foe falls, with its fallen line; the verdict panel still shows.
    page.keyboard.press('Escape')
    page.evaluate("openQuest('m1')")
    page.fill('#ev','Welcome to Lantern Vale. Our river sings at dawn and the bakery never closes.')
    page.click('#go')
    expect(page.locator('#out .verdict.pass')).to_be_visible()
    expect(page.locator('#duel .duel-burst i').first).to_be_attached()
    expect(duel).to_have_attribute('data-state','fallen')
    expect(page.locator('#duel .foe-art')).to_have_class(re.compile('foe-fallen'))
    expect(page.locator('#duelLine')).to_have_text('Ink everywhere! Your town has a name and a sign to greet visitors.')
    expect(page.locator('#duelStatus')).to_have_text('Beaten! All 3 shields down.')
    assert page.locator('#duel .duel-pip.down').count()==3
    page.wait_for_timeout(1300)
    assert not page.locator('#duel .duel-burst').count()
    page.screenshot(path='/tmp/bq-duel-beaten.png')
    # Reopened after the win, the foe stays down.
    page.keyboard.press('Escape')
    page.evaluate("openQuest('m1')")
    expect(duel).to_have_attribute('data-state','fallen')
    expect(page.locator('#duelStatus')).to_have_text('Beaten. All 3 shields down.')
    # Reduced motion: the final state lands at once, with nothing animating.
    page.emulate_media(reduced_motion='reduce')
    page.evaluate("openQuest('m2')")
    page.evaluate("judge=async()=>({verdict:'needs_more',checks:[true,true,false],feedback:'Where is the link?'})")
    page.fill('#ev','My jar holds ten ideas about soup, and it drew the one about cold soup.')
    page.click('#go')
    expect(page.locator('#out .verdict.more')).to_be_visible()
    assert page.evaluate("[...document.querySelectorAll('.duel-pip')].map(p=>p.classList.contains('down')).join()")=='true,true,false'
    assert page.evaluate("[...document.querySelectorAll('#duel,#duel *')].every(el=>['','::before','::after'].every(p=>getComputedStyle(el,p||null).animationName==='none'))")
    assert page.evaluate("!document.querySelector('.duel-pip.glint')")
    expect(page.locator('#duelStatus')).to_have_text('2 of 3 shields down. Still standing: Says which idea it drew.')
    # Text reads clearly in every skin, and nothing is under 12px.
    for skin in ['parchment','night','neon','classical']:
        page.evaluate(f"document.documentElement.dataset.skin='{skin}'")
        for name,ratio,size in page.evaluate(CONTRAST):
            assert ratio>=4.5 and size>=12, (skin,name,ratio,size)
    page.emulate_media(color_scheme='dark')
    page.evaluate("delete document.documentElement.dataset.skin")
    for name,ratio,size in page.evaluate(CONTRAST):
        assert ratio>=4.5 and size>=12, ('dark',name,ratio,size)
    # With sound on (effects only), each shield that breaks ticks once: two shields, two ticks, no other cue.
    page.emulate_media(reduced_motion='no-preference')
    page.evaluate("delete document.documentElement.dataset.skin")
    page.keyboard.press('Escape')
    page.click('#soundBtn')
    page.click('#soundPower')
    page.wait_for_function('probe.contexts[0]?.state==="running"')
    page.uncheck('#soundMixer input[name=music]')
    page.uncheck('#soundMixer input[name=nature]')
    page.keyboard.press('Escape')
    page.evaluate("openQuest('m2')")
    page.fill('#ev','My jar holds ten ideas about soup, and it drew the one about hot soup.')
    page.wait_for_timeout(500)
    page.evaluate("probe.pitches.length=0; judge=async()=>({verdict:'needs_more',checks:[true,true,false],feedback:'Where is the link?'})")
    page.click('#go')
    expect(page.locator('#out .verdict.more')).to_be_visible()
    page.wait_for_timeout(900)
    ticks=page.evaluate('probe.pitches.splice(0)')
    assert ticks==[1319,988,1319,988],ticks
    # Motion off: the shields land at once, with one tick.
    page.emulate_media(reduced_motion='reduce')
    page.evaluate("probe.pitches.length=0")
    page.fill('#ev','My jar holds ten ideas about soup, and it drew the one about cold soup.')
    page.wait_for_timeout(300)
    page.evaluate("probe.pitches.length=0")
    page.click('#go')
    expect(page.locator('#out .verdict.more')).to_be_visible()
    page.wait_for_timeout(600)
    ticks=page.evaluate('probe.pitches.splice(0)')
    assert ticks==[1319,988],ticks
    assert not errors,errors
    # Practice mode has no judge: the foe stands, with no shields, until a checked pass.
    practice=browser.new_page(viewport={'width':390,'height':844})
    practice.route('**/*',lambda r:r.fulfill(content_type='text/html;charset=utf-8',body=GAME))
    practice.goto('https://game.test/practice.html')
    practice.evaluate("openQuest('m1')")
    expect(practice.locator('#duelStatus')).to_have_text('Falls only when Ada checks your work.')
    assert not practice.locator('#duel .duel-pip').count()
    print('PASS duel shields, last reading, unreadable checks, stale timers, the fall, reduced motion and contrast')
    browser.close()
