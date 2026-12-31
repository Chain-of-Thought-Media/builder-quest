"""Builds dist/index.html from template.html and the game's own art in web/src/ (read, never copied).

If a replacement below no longer matches because the game's art changed, the build stops and names the text it looked for.
"""
import pathlib
HERE=pathlib.Path(__file__).resolve().parent
ART=HERE.parents[1]/'web'/'src'
rd=lambda p:p.read_text(encoding='utf-8')
a=rd(ART/'homestead.js')
def sub(s,old,new):
    if s.count(old)!=1: raise SystemExit(f'expected exactly one match, found {s.count(old)}: {old}')
    return s.replace(old,new)
a=sub(a,'function homesteadArt({theme=0,light=0,windowView=0,decor=0,items=[]}={}){','function loftArt({theme=0,light=0,windowView=0,decor=0,items=[]}={},put={}){')
# Same drawing order as the game, but each big piece is its own group: absent, ghost, done or new.
a=sub(a,'const room=shell()+floor()+rug()+pictures()+windowWall()+wardrobe()+daybed()+bookcase()+desk()+corners()+lighting();',
 "const slot=(k,art)=>put[k]?`<g class=\"${put[k]}\">${art}</g>`:'';\n  const room=shell()+floor()+rug()+slot('pictures',pictures())+windowWall()+slot('wardrobe',wardrobe())+slot('daybed',daybed())+slot('bookcase',bookcase())+slot('desk',desk())+corners()+lighting();")
a=sub(a,'fade(.8,glow(247,108,15))',"(put.desk&&put.desk!=='ghost'?fade(.8,glow(247,108,15)):'')")
a=sub(a,'width="1920" height="960" viewBox','width="480" height="240" viewBox')
t=rd(HERE/'template.html')
for k,v in {'@MISOCSS@':rd(ART/'miso.css'),'@MISO@':rd(ART/'miso.js'),'@LOFT@':a}.items(): t=sub(t,k,v)
out=HERE/'dist'/'index.html'
out.parent.mkdir(exist_ok=True)
out.write_text(t,encoding='utf-8',newline='\n')
print('built prototypes/loft/dist/index.html')
