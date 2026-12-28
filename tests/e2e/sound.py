"""Exercise opt-in audio on a real Web Audio graph, with no media requests."""
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
GAME = (HERE.parents[1] / 'web/dist/index.html').read_text(encoding='utf-8')
STUB = (HERE / 'stub.js').read_text(encoding='utf-8')
SHOTS = HERE / 'shots'
SHOTS.mkdir(exist_ok=True)
URL = 'https://game.test/'

# Monitor the live output without changing routing. Record pitches, not the
# generated audio, so district motifs can change while staying distinguishable.
PROBE = """
window.probe = {
  contexts: [], pitches: [],
  peak(){
    const samples = new Float32Array(this.meter.fftSize);
    this.meter.getFloatTimeDomainData(samples);
    return Math.max(...samples.map(Math.abs));
  },
  visible(value){
    Object.defineProperty(document, 'hidden', {configurable:true, value:!value});
    document.dispatchEvent(new Event('visibilitychange'));
  }
};
const connect = AudioNode.prototype.connect;
AudioNode.prototype.connect = function(target,...rest){
  if(target===this.context.destination){
    probe.meter=this.context.createAnalyser();
    connect.call(this,probe.meter);
  }
  return connect.call(this,target,...rest);
};
window.AudioContext = class extends AudioContext {
  constructor(){ super(); probe.contexts.push(this); }
  createOscillator(){
    const source=super.createOscillator();
    const pitch=source.frequency.setValueAtTime.bind(source.frequency);
    source.frequency.setValueAtTime=(f,time)=>{ probe.pitches.push(Math.round(f)); return pitch(f,time); };
    return source;
  }
};
"""

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROME', '/usr/bin/chromium'),
                                chromium_sandbox=os.getenv('CHROME_SANDBOX', '1') != '0')
    errors, media = [], []

    def route(request):
        if request.request.resource_type == 'document':
            request.fulfill(content_type='text/html', body=GAME)
        else:
            if request.request.resource_type == 'media':
                media.append(request.request.url)
            request.abort()

    def open_game(init, width=1280):
        page = browser.new_page(viewport={'width': width, 'height': 780}, color_scheme='light')
        page.set_default_timeout(15000)
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.route('**/*', route)
        page.add_init_script(init)
        page.goto(URL)
        page.wait_for_selector('#world .lm')
        return page

    page = open_game(PROBE + '\nwindow.__SEED={};\n' + STUB)
    page.press('#soundBtn', 'Enter')
    assert page.evaluate('probe.contexts.length') == 0
    page.click('#soundPower')
    page.wait_for_function('probe.contexts[0].state==="running" && probe.peak()>.001')
    page.wait_for_function('probe.pitches.length>=5')
    assert page.evaluate('probe.contexts.length') == 1
    page.press('#soundVolume', 'Home')
    page.wait_for_function('probe.contexts[0].state==="suspended"')
    page.press('#soundVolume', 'End')
    page.wait_for_function('probe.contexts[0].state==="running"')
    page.uncheck('#soundMixer input[name=music]')
    page.wait_for_timeout(600)
    assert 0.0001 < page.evaluate('probe.peak()') < 1  # nature only
    page.uncheck('#soundMixer input[name=nature]')
    page.wait_for_function('probe.peak()<.0001')
    page.keyboard.press('Escape')
    page.evaluate('probe.pitches.length=0')
    motifs = set()
    for track in ('maker', 'writer', 'founder', 'seller', 'show'):
        page.wait_for_timeout(300)
        page.click(f'#world [data-go={track}]')
        pitches = page.evaluate('probe.pitches.splice(0)')
        assert pitches, track
        motifs.add(tuple(pitches))
        page.keyboard.press('Escape')
    assert len(motifs) == 5

    # The first save sounds once. Later keystrokes stay quiet. Only a recorded
    # pass plays a fanfare, followed by a separate build sound back on the map.
    page.wait_for_timeout(300)
    page.click('#nextCard [data-q=m1]')
    assert page.evaluate('probe.pitches.splice(0)')
    page.wait_for_timeout(300)
    page.fill('#ev', 'My town is Pondhill. We give visitors a hot pie and an extra fork.')
    assert page.evaluate('probe.pitches.splice(0)')
    page.press('#ev', 'End')
    page.press('#ev', '!')
    assert not page.evaluate('probe.pitches.length')
    page.click('#go')
    page.wait_for_selector('#dlg .verdict.pass')
    page.wait_for_function('probe.pitches.length>0')
    page.evaluate('probe.pitches.length=0')
    page.keyboard.press('Escape')
    page.wait_for_selector('#world .district.rise')
    assert page.evaluate('probe.pitches.splice(0)')

    page.evaluate('probe.visible(false)')
    page.wait_for_function('probe.contexts[0].state==="suspended"')
    page.evaluate("soundCue('level')")
    assert not page.evaluate('probe.pitches.length')
    page.evaluate('probe.visible(true)')
    page.wait_for_function('probe.contexts[0].state==="running"')
    page.click('#muteTown')
    page.wait_for_function('probe.contexts[0].state==="closed"')
    page.reload()
    page.click('#skyBtn')
    page.click('#soundBtn')
    assert page.input_value('#soundVolume') == '100'
    assert not page.is_checked('#soundMixer input[name=music]')
    assert not page.is_checked('#soundMixer input[name=nature]')
    assert 'Lanterns' in page.inner_text('#soundMixer h3')
    assert page.evaluate('probe.contexts.length') == 0

    page.emulate_media(reduced_motion='reduce')
    page.set_viewport_size({'width': 320, 'height': 760})
    page.click('#soundPower')
    page.wait_for_function('probe.contexts[0].state==="running"')
    assert page.evaluate("getComputedStyle(document.querySelector('.sound-notes')).animationName==='none'")
    page.locator('#dlg').screenshot(path=SHOTS / 'sound-mobile.png')
    page.uncheck('#soundMixer input[name=effects]')
    page.wait_for_function('probe.contexts[0].state==="suspended"')
    page.check('#soundMixer input[name=music]')
    page.wait_for_function('probe.contexts[0].state==="running"')
    page.keyboard.press('Escape')
    # The hosted game adds a 38px account button above the navigation.
    page.evaluate("""
      const slot = document.getElementById('accountSlot');
      slot.hidden=false;
      slot.innerHTML='<button style="width:38px;height:38px">A</button>';
    """)
    for width in (320, 360, 400, 440):
        page.set_viewport_size({'width': width, 'height': 760})
        assert page.evaluate("""()=>{
          const [xp,mute,skin,account,nav]=['#hdrXp','#muteTown','#skinBtn','#accountSlot','nav.tabs']
            .map(sel=>document.querySelector(sel).getBoundingClientRect());
          return document.documentElement.scrollWidth===innerWidth &&
            xp.right < mute.left && mute.right < skin.left && skin.right < account.left &&
            account.right <= innerWidth && account.bottom <= nav.top && nav.right>=account.right;
        }"""), width
    page.evaluate("window.dispatchEvent(new Event('pagehide'))")
    page.wait_for_function('probe.contexts[0].state==="closed"')
    page.close()

    # Browser refusal should clean up the graph and return the UI to off.
    page = open_game(PROBE + """
      AudioContext.prototype.resume=()=>Promise.reject(new Error('blocked'));
    """)
    page.click('#soundBtn')
    page.click('#soundPower')
    page.wait_for_function('probe.contexts[0].state==="closed"')
    assert page.inner_text('#soundPower') == 'Turn sound on'
    page.close()

    # A missing audio device or disabled storage must never prevent play.
    page = open_game("""
      window.AudioContext=window.webkitAudioContext=undefined;
      Storage.prototype.getItem=Storage.prototype.setItem=()=>{throw Error('unavailable')};
    """, 390)
    page.click('#soundBtn')
    page.click('#soundPower')
    assert 'couldn’t start audio' in page.inner_text('#soundMixer [role=status]')
    page.keyboard.press('Escape')
    page.click('#nextCard [data-q=m1]')
    page.wait_for_selector('#ev')
    assert not errors, errors
    assert not media, media
    browser.close()
    print('PASS silent start, score, ambience, district motifs, saves, growth, audio lifecycle and fallback')
