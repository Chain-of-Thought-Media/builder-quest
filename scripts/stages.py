"""Rebuild the public studio banners from the game's own characters and stages.

Run python3 scripts/stages.py with Chromium and Playwright after changing their
art. The ordinary site build copies the two small pre-rendered files.
"""
import base64
import os
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright

from build import build, ROOT


def main():
    with TemporaryDirectory() as tmp, sync_playwright() as p:
        game = build(out=Path(tmp) / "practice.html")
        browser = p.chromium.launch(
            executable_path=os.getenv("CHROME", "/usr/bin/chromium"),
            chromium_sandbox=os.getenv("CHROME_SANDBOX", "1") != "0",
        )
        page = browser.new_page(reduced_motion="reduce")
        url = "https://art.test/practice.html"
        page.route("**/*", lambda route: route.fulfill(path=game, content_type="text/html; charset=utf-8")
                   if route.request.url == url else route.abort())
        page.goto(url)
        for place in ("market", "forest"):
            uri = page.evaluate("""async place=>{
              const canvas=document.createElement('canvas');
              canvas.width=768;canvas.height=296;
              const c=canvas.getContext('2d');c.imageSmoothingEnabled=false;
              async function layer(art,x,y,w,h){
                const image=new Image();
                const svg=new DOMParser().parseFromString(art,'image/svg+xml').documentElement;
                svg.setAttribute('width',w*2);svg.setAttribute('height',h*2);
                image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg.outerHTML);
                await image.decode();c.drawImage(image,x*2,y*2);
              }
              await layer(stageArt(place),0,-44,384,192);
              const hero={style:place==='market'?4:3,dye:'#ed6140',hat:place==='market'?5:6};
              const actors='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 56" shape-rendering="crispEdges">'+characterArt(hero)+'</svg>';
              await layer(actors,232,49,72,84);
              await layer(misoArt(place==='market'?'tuxedo':'ginger','sit'),310,78,56,56);
              return canvas.toDataURL('image/webp',.97);
            }""", place)
            assert uri.startswith('data:image/webp;')
            (ROOT / 'site' / f'stage-{place}.webp').write_bytes(base64.b64decode(uri.split(',')[1]))
        browser.close()


if __name__ == '__main__':
    main()
