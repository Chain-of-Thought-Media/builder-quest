"""Inspect the exported animated stickers using Chromium's own GIF decoder."""
import base64
import os
from pathlib import Path
from playwright.sync_api import expect,sync_playwright

HERE=Path(__file__).resolve().parent
GAME=(HERE.parents[1]/'web/dist/index.html').read_text()
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv('CHROME','/usr/bin/chromium'),
                        chromium_sandbox=os.getenv('CHROME_SANDBOX','1')!='0')
    page=b.new_page(viewport={'width':360,'height':800},reduced_motion='reduce')
    page.set_default_timeout(9000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('**/*',lambda r:r.fulfill(content_type='text/html; charset=utf-8',body=GAME)
               if r.request.resource_type=='document' else r.abort())
    page.goto('https://game.test/practice.html')
    page.click('#wardrobeBtn')
    page.click('[data-slot=member][data-choice="1"]')
    assert page.is_disabled('#emoteBtn')
    page.click('[data-slot=member][data-choice="0"]')
    page.click('#emoteBtn')
    expect(page.locator('#poseGif')).to_be_enabled()
    expect(page.locator('#posePlay')).to_have_text('Play')
    still=page.input_value('#poseFrame')
    page.wait_for_timeout(300)
    assert page.input_value('#poseFrame')==still
    assert page.evaluate('document.getElementById("emotes").scrollWidth<=document.getElementById("emotes").clientWidth')
    for name in ['hello','cheer','love','dance','magic','nap']:
        page.click('[data-pose-pick='+name+']')
        expect(page.locator('#poseSave')).to_be_enabled()
        assert page.evaluate("document.querySelector('#emotes canvas').getContext('2d').getImageData(0,0,72,72).data.some(n=>n)")
        if name=='love':
            page.screenshot(path='/tmp/bq-sticker-phone.png')
    page.click('[data-pose-pick=cheer]')
    expect(page.locator('#poseGif')).to_be_enabled()
    page.select_option('#poseSpeed','5')
    page.locator('#poseFrame').press('Home')
    expect(page.locator('#emotes output')).to_have_text('1 / 24')
    print('PASS six actions, motion preference, keyboard scrubbing, mobile fit, locked outfits')
    with page.expect_download() as dl:
        page.click('#poseGif')
    assert dl.value.suggested_filename=='builder-quest-cheer.gif'
    dl.value.save_as('/tmp/bq-cheer.gif')
    gif=dl.value.path().read_bytes()
    assert gif.startswith(b'GIF89a') and b'NETSCAPE2.0' in gif
    result=page.evaluate("""async b64=>{
      const bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
      const decoder=new ImageDecoder({data:bytes,type:'image/gif'});
      await decoder.tracks.ready;
      const frames=decoder.tracks.selectedTrack.frameCount;
      const ctx=document.createElement('canvas').getContext('2d');
      ctx.canvas.width=72;ctx.canvas.height=72;ctx.imageSmoothingEnabled=false;
      let seen=new Set(), match=false;
      for(let i=0;i<frames;i++){
        const {image}=await decoder.decode({frameIndex:i});
        if(image.displayWidth!==432||image.displayHeight!==432||image.duration!==50000)return [];
        ctx.clearRect(0,0,72,72);ctx.drawImage(image,0,0,72,72);
        image.close();
        const rgba=ctx.getImageData(0,0,72,72).data;
        if(rgba[3])return [];
        if(i===0){
          const preview=document.querySelector('#emotes canvas').getContext('2d').getImageData(0,0,72,72).data;
          match=rgba.every((n,k)=>preview[k]===n);
        }
        seen.add(ctx.canvas.toDataURL());
      }
      decoder.close();
      return [frames,seen.size,match];
    }""",base64.b64encode(gif).decode())
    assert result[0]==24 and result[1]>=8 and result[2],result
    print('PASS transparent GIF, 24 decoded frames, timing, first frame matches preview')
    for button,size in [('#poseSheet',(1728,1152)),('#poseSave',(864,864))]:
        with page.expect_download() as doc:
            page.click(button)
        image=doc.value.path().read_bytes()
        assert tuple(int.from_bytes(image[k:k+4],'big') for k in [16,20])==size
        if button=='#poseSheet':
            doc.value.save_as('/tmp/bq-sprites.png')
    page.click('#emotes .pin-print button')
    expect(page.locator('#emotes .pin-print button')).to_have_text('View gallery')
    page.click('#posePlay')
    page.wait_for_function("document.querySelector('#poseFrame').value!=='1'")
    page.click('#posePlay')
    page.uncheck('#poseBorder')
    expect(page.locator('#emotes .pin-print')).to_have_count(0)
    page.keyboard.press('Escape')
    expect(page.locator('#emoteBtn')).to_be_focused()
    assert page.evaluate('S.subs.length===0')
    assert not errors,errors
    print('PASS gallery pin, sprite dimensions, opt-in playback, close and return focus')
    b.close()
