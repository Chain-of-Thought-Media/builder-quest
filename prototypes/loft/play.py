"""Plays the loft prototype start to finish in Chrome with a fake clock. Build first: python3 prototypes/loft/build.py

Not part of check.sh or CI: run it by hand after changing the prototype.
Set CHROME to a browser path if Playwright can't find Chrome. Screenshots go to tests/e2e/shots/.
"""
import os
import pathlib
from playwright.sync_api import sync_playwright as P
HERE=pathlib.Path(__file__).resolve().parent
SHOTS=HERE.parents[1]/'tests'/'e2e'/'shots'
SHOTS.mkdir(parents=True,exist_ok=True)
U=(HERE/'dist'/'index.html').as_uri()
with P() as p:
    b=p.chromium.launch(timeout=20000,**({'executable_path':os.environ['CHROME']} if os.environ.get('CHROME') else {'channel':'chrome'}))
    g=b.new_page(viewport={'width':390,'height':844},device_scale_factor=2);g.set_default_timeout(6000)
    errs=[];g.on('pageerror',lambda e:errs.append(str(e)))
    g.clock.install(time='2026-12-28T10:00:00');g.goto(U)
    n=[0]
    def snap(k): g.clock.run_for(2500);g.wait_for_timeout(500);g.screenshot(path=SHOTS/f'loft-{k}.png')
    st=lambda:g.evaluate("JSON.parse(localStorage.getItem('miso-loft-1'))")
    T=lambda:g.inner_text('#title')
    snap('1setup')
    g.click('#setup .main');assert g.is_visible('#goalErr')
    g.fill('#goal','Landing page <b>x</b>');g.click('#setup .main')
    g.clock.run_for(12000);g.wait_for_timeout(300);g.screenshot(path=SHOTS/'loft-2run.png');assert st()['view']=='run'
    g.reload();assert g.is_visible('#run'),'resumes after reload'
    g.clock.run_for(14000);assert g.is_visible('#show') and st()['planks']==5,st()
    snap('3show');g.click('#show .main');assert g.is_visible('#proofErr')
    g.fill('#proof','https://example.com');g.click('#show .main')
    s=st();assert s['view']=='built' and s['planks']==3 and s['built']=={'pictures':'Landing page <b>x</b>'} and s['want']=='desk',s
    snap('4built');assert '<b>x</b>' in g.inner_text('#list')
    # showing without enough planks waits, then builds itself when the planks arrive
    g.click('#again');g.click('#haveIt');g.fill('#proof','a poem');g.click('#show .main')
    s=st();assert s['view']=='setup' and s['credit']=='a poem' and 'desk' not in s['built'],s
    assert '2 planks more' in g.inner_text('#line'),g.inner_text('#line')
    g.fill('#goal','Verse two');g.click('#lens [value="15"]');g.click('#setup .main');g.clock.run_for(16000)
    s=st();assert s['view']=='built' and s['built']['desk']=='a poem' and s['planks']==1,s
    snap('5desk')
    # that session's own work isn't lost to the earlier build: it can still be shown, and is recorded as itself
    assert s['goal']=='Verse two' and 'Verse two' in g.inner_text('#line'),s
    g.click('#showNow');assert 'Verse two' in g.inner_text('#line')
    g.fill('#proof','https://example.com/verse');g.click('#show .main')
    s=st();assert s['credit']=='Verse two' and s['goal']=='',s
    g.evaluate("()=>{const s=JSON.parse(localStorage.getItem('miso-loft-1'));s.credit=null;s.view='built';s.last='desk';localStorage.setItem('miso-loft-1',JSON.stringify(s))}");g.reload()
    assert g.is_hidden('#showNow')
    # planks alone never build; real speed; stopping early keeps whole planks
    g.click('#again');g.uncheck('#fast');g.fill('#goal','Long haul');g.click('#lens [value="50"]');g.click('#setup .main')
    g.clock.fast_forward(26*60*1000);g.clock.run_for(500);g.click('#stop')
    s=st();assert s['planks']==6 and s['view']=='show',s
    g.click('#later');s=st();assert len(s['built'])==2 and s['goal']=='Long haul',s
    # finishing something else records that, not the unfinished goal, which stays put
    g.click('#haveIt');assert 'Long haul' not in g.inner_text('#line')
    g.fill('#proof','a limerick');g.click('#show .main')
    s=st();assert s['credit']=='a limerick' and s['goal']=='Long haul',s
    g.evaluate("()=>{const s=JSON.parse(localStorage.getItem('miso-loft-1'));s.credit=null;localStorage.setItem('miso-loft-1',JSON.stringify(s))}")
    # all five
    for k in ['daybed','bookcase','wardrobe']:
        g.evaluate("k=>{const s=JSON.parse(localStorage.getItem('miso-loft-1'));s.planks=12;s.view='setup';localStorage.setItem('miso-loft-1',JSON.stringify(s))}",k)
        g.reload();g.click('#haveIt');g.fill('#proof','made '+k);g.click('#show .main');assert st()['built'][k]=='made '+k;snap('6'+k)
    g.click('#again');assert 'finished' in T();assert g.is_hidden('#haveIt')
    g.fill('#goal','More');g.check('#fast');g.click('#lens [value="15"]');g.click('#setup .main');g.clock.run_for(16000);assert st()['view']=='setup',st()
    for w in (320,390,720): 
        g.set_viewport_size({'width':w,'height':760});assert g.evaluate('document.documentElement.scrollWidth')<=w,w
    snap('7full')
    d=b.new_page(viewport={'width':390,'height':844},color_scheme='dark',device_scale_factor=2);d.clock.install(time='2026-12-28T22:00:00');d.goto(U);d.fill('#goal','Night poem');d.click('#setup .main');d.clock.run_for(9000);d.wait_for_timeout(300);d.screenshot(path=SHOTS/'loft-8night.png')
    assert not errs,errs;print('ok');b.close()
