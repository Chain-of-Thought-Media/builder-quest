// The foes: one per ladder quest, each an obstacle that stops people making things. Never a player, a real person or
// a featured partner, and side and featured quests have none. Rules.campaign() decides their state; this file only
// names and draws them.
// Each sprite is a 32 × 32 grid: `px` holds its rows (joined by /), one letter per pixel, and `pal` maps the foe's own
// letters to colours. Shared letters: . clear, k outline, o pupil, n shadow (all ink), e eye white, w other whites.
// Eyes are e and o only, so a fallen foe can close them. `eyes` anchors the two glowing eyes of a waiting silhouette.
const Foes = (()=>{
  const CAST = {
    m1:{name:'The Blank Page', taunt:'Stare all you like. I’m very good at staying exactly this empty.',
      weakness:'A town name and a welcome sign with personality', fallen:'Ink everywhere! Your town has a name and a sign to greet visitors.',
      pal:'1ffffff Ad8ccae afbf6e6 bbfb293 mf49a9a', eyes:'12 13 19 13',
      px:'................................/................................/........kkkkkkkkkkkk............/.......k11111111111Ak.........../.......k1aaaaaaaaaaAbb........../.......k1aaaaaaaaaaAbbb........./.......k1aaaaaaaaaaAbbbb......../.......k1aaaaaaaaaaAbbbbb......./.......k1aaaaaaaaaaAkkkkkk....../.......k1aaaaaaaaaakkk11Ak....../.......k1akkkkaaaaaaaakaAk....../.......k1aaaaaaaaaaaaaaaAk....../.......k1aakkkkaaakkkkaaAk....../.......k1aaeeooaaaeeooaaAk....../.......k1aaeeooaaaeeooaaAk....../.......k1aaaaaaaaaaaaaaaAkk...../......kk1aaaaaaaaaaaaaaaAk.k..../.....k.k1ammaaaaaaaaammaAk..k.../....k..k1aaaaaaaaaakaaaaAk...k../.....k.k1aaaakkkkkkaaaaaAk..k.../......kk1aaaaaaaaaaaaaaaAk.k..../.......k1aaaaaaaaaaaaaaaAkk...../.......k1aaaaaaaaaaaaaaaAk....../.......k1aaaaaaaaaaaaaaaAk....../.......k1aaaaaaaaaaaaaaaAk....../.......kAAAAAAAAAAAAAAAAAk....../.......kAAAAAAAAAAAAAAAAAk....../........kkkkkkkkkkkkkkkkk......./............k.......k.........../............k.......k.........../..........kkk.......kkk........./................................'},
    m2:{name:'The Someday Swamp', taunt:'Why build it today? Sink in. Someday is lovely this time of year.',
      weakness:'A working idea jar, linked, that draws one idea', fallen:'The jar is live and it drew an idea. Someday just became today.',
      pal:'19cc25a A4b6a2a a6f8f3a b3fae6a mff8fb1', eyes:'10 22 20 22',
      px:'................................/................................/................................/................................/............................k.../...........................kwk../............................k.../................................/.........................kk...../........................kwwk..../........................kwwk..../.......................k.kk...../..........kkkkkk......kwk......./.......kkkbbbbbbmwk....k......../......kbbbbbbkbbmmbk............/.....kbbbbbbbkbbbbbbk.........../......kbbbbbbbbbbbbaAkkk......../......kk1abbbbbbaaaaa11Akk....../.....k11aaaaaaaaaaaaaaaa1Ak...../....k1aaaaaaaaaaaaaaaaaaaaAk..../...k1aaAAAAAAAaaaaAAAAAAAaaAk.../..k1aaaakkkkkaaaaaakkkkkaaaaAk../..k1aaaaeeooeaaaaaaeeooeaaaaAk../.k1aaaaaeeooeaaaaaaeeooeaaaaaAk./.k1aaaaaaaaaaaaaaaaaaaaaaaaaaAk./.kAaaaaaaaaaaaaaaaaaaaaaaaaaaAk./.kAaaaaaaaaaaakkkkaaaaaaaaaaaAk./..kAaaaaaaaaaakmmkaaaaaaaaaaAk../..kAAAAAAAAAAAAAAAAAAA1AAAAAAk../...kAAAAAA1AAAAAAAAAAAAAAAAAk.../....kkkkkkkkkkkkkkkkkkkkkkkk..../................................'},
    m3:{name:'The Busywork Golem', taunt:'So many chores! Do every one by hand, forever. I insist.',
      weakness:'A small tool that fixes a real annoyance, used once', fallen:'Your tool did the chore for you. The golem is out of busywork.',
      pal:'1b9bfd2 A5f6478 Bd9a92a a8d93a8 bffd84a', eyes:'13 5 17 5',
      px:'................................/................................/............kkkkkkkk............/...........k1111111Ak.........../...........k1kkkkkkAk.........../...........k1eeaaeeAk.........../...........k1eoaaoeAk.........../...........k1aaaaaaAk.........../...........kAAAkkAAAk.........../.......kkkkkAAAAAAAAkkkkk......./..kkkkkk111Akkkkkkkk111Akkkkkk../.k1111Ak1aaa11111111aaaAk1111Ak./.k1aaaAk1bbbbbbbaaaaaaAAk1aaaAk./.k1aaaAk1bkbBBBbaaaaaaaAk1aaaAk./.k1aaaAk1bbbbbbbaaaaaaaAk1aaaAk./.k1aaaAk1bkbBBBbbbbbbbbAk1aaaAk./.k1aaaAk1bbbbbbbbkbBBBbAk1aaaAk./.k1aaaAk1bkbBBBbbbbbbbbAk1aaaAk./.k1aaaAk1BBBBBBBbkbBBBbAk1aaaAk./k1aaaaAk1aaaaaaabbbbbbbAk1aaaaAk/k1aaaaAk1aaaaaaabkbBBBbAk1aaaaAk/kAAAAAAk1aAaaaaaBBBBBBBAkAAAAAAk/kAAAAAAkAaaAaaAAAAaaaaaAkAAAAAAk/.kkkkkkkAaaaaaAAAAaaaaaAkkkkkkk./.......kk1aaaAkkkk1aaaAkk......./........k1aaaAk..k1aaaAk......../........k1aaaAk..k1aaaAk......../........k1aaaAk..k1aaaAk......../........kAAAAAk..kAAAAAk......../.......kAAAAAAk..kAAAAAAk......./........kkkkkk....kkkkkk......../................................'},
    m4:{name:'The Empty Room', taunt:'Echo! Echo! Nobody here but me and a very polite cobweb.',
      weakness:'A hundred people using what you made', fallen:'The room is full of people using what you made. Hello, everyone!',
      pal:'1fff6e2 Ac4b08c B9a4434 aefe2c8 bd06a4a d343a5c', eyes:'10 18 21 18',
      px:'................................/...............kk.............../..............kbBk............../.............kbbbBk............./............kbbbbbBk.kkkkk....../...........kbbbbbbbBkkBBBk....../..........kbbbbbbbbbBkBBBk....../.........kbbbbbbbbbbbkBBBk....../........kbbbbbbbbbbbbkBBBk....../.......kbbbbbbbbbbbbbbbBk......./......kbbbbbbbbbbbbbbbbbBk....../.....kbbbbbbbbbbbbbbbbbbbBk...../....kBBBBBBBBBBBBBBBBBBBBBBk..../...kBBAAAABBBBBBBBBBBBBBBBBBk.../....kkAAkkkkkkkkkkkkkkkkkkkk..../.....kA111111111111111111Ak...../.....k1akkkkkaaaaaakkkkkaAk...../.....k1akdddkaaaaaakdddkaAk...../.....k1akdeekaaaaaakdeekaAk...../.....k1akdeokaaaaaakdoekaAk...../.....k1akkkkkaaaaaakkkkkaAk...../.....k1aaaaaaaaaaaaaaaaaaAk...../.....k1aaaaaakkkkkkaaaaaaAk...../.....k1aaaaaakddddkaaaaaaAk...../.....k1aaaaaakddddkaaaaaaAk...../.....k1aaaaaakddddkaaaaaaAk...../.....k1aaaaaakdddbkaaaaaaAk...../.....k1aaaaaakddddkaaaaaaAk...../.....kAAAAAAAkddddkAAAAAAAk...../.....kAAAAAAkkkkkkkkAAAAAAk...../......kkkkkkkkkkkkkkkkkkkk....../................................'},
    w1:{name:'The Monotone Moth', taunt:'Every voice the same flat gray. Shh. Gray is so soothing.',
      weakness:'Five lines from a character with one odd habit', fallen:'A character with a voice all their own. The moth flies off to find color.',
      pal:'1c4c0ca A706b7a Ba8916a a9a96a0 be0cfae', eyes:'12 10 18 10',
      px:'.......kkk............kkk......./.......kkk............kkk......./..........k..........k........../...........k........k.........../....kkkkkkkk..kkkk..kkkkkkkk..../...k1111111AkkbbbBkk1111111Ak.../..k1aaaaaaaaBkbbbBkbaaaaaaaaAk../.k1aaaaaaaabbbbbbbbbbaaaaaaaaAk./k1aaaaaaaaakkkkbbkkkkaaaaaaaaaAk/k1aaaaaaaaaBBBBbbBBBBaaaaaaaaaAk/1aaaaaaaaaaeeoobbooeeaaaaaaaaaaA/1aaaAAAaaaaeeoobbooeeaaaaAAAaaaA/1aaaAAAaaaabbbbbbbbbbaaaaAAAaaaA/1aaaAAAaaaaabbkkkkbbaaaaaAAAaaaA/AaaaaaaaaaaaabbbbbbaaaaaaaaaaaaA/AaaaaaaaaaaaabbbbbbaaaaaaaaaaaaA/kAaaaaaaaaaaabbbbbbaaaaaaaaaaaAk/kAAaaaaaaaaaabBBBBbaaaaaaaaaaAAk/.kAAaaaaaaaaabbbbbbaaaaaaaaaAAk./..kAaaaaaaaaabbbbbbaaaaaaaaaAk../...k1aaaaaaaabBBBBbaaaaaaaaAk.../...k1aaaaaaaabbbbbbaaaaaaaaAk.../...k1aaaaaaaabbbbbbaaaaaaaaAk.../...k1aaaaaaaabBBBBbaaaaaaaaAk.../...k1aaAAaaaabbbbbbaaaaAAaaAk.../...kAaaAAaaaabbbbbbaaaaAAaaAk.../...kAAaaaaaaabBBBBbaaaaaaaAAk.../....kAAAAAAAAbBBBBbAAAAAAAAk..../.....kAAAAAAAAkkkkAAAAAAAAk...../......kkkkkkkk....kkkkkkkk....../................................/................................'},
    w2:{name:'The Inner Critic', taunt:'Publish that? I’d fix line two first. And line one. And the title.',
      weakness:'A poem, published where anyone can read it', fallen:'The poem is out in the world, and the red pen has nothing left to say.',
      pal:'1b8b0f0 A5c539a a8a7fd0 bf2c14e md9374b', eyes:'10 14 16 14',
      px:'................................/................................/................................/................................/.k........................mm..../kAkk....................kkAkkk../.kAAkk................kkAAkkmmk./..kAAAkk............kk1AAk.kmmk./...kAA1Ak.kkkkkkkk.k11AAk..kmmk./....kAAAAk1111111AkAAAAk..kmmmk./.....kAAk1aaaaaaaaAkAAk...wmmk../......kk1aaaaaaaaaaAkk....wmmk../......k1kkaaaaaaaakkAk....wmmk../.....k1aaakkaaabbbbbaAk..wmmmk../.....k1aaeeeaaabeeebaAk..wmmk.../.....k1aaeoeaaabeoebaAk..wmmk.../.....k1aaeeeaaabeeebaAk.wkmmk.../.....k1aaaaaaaabbbbbaAk.wmmmk.../.....k1aaaaaaaaaaaabaAk.wmmk..../.....kAaaaaaaaaaaaaakaaakmmk..../.....kAAaaaaaaaaaaaakaaakmmk..../......kAAaakkkkkaaaAkaaammmk..../.......kAAkaaaaakaAAkkkkmmk...../........kAaaAAAAAaAk...kmmk...../.........k1aAAAAAAkk...kmmk...../........k1aAkkkkk11Ak.kmmmk...../........kAAAk...kAAAk.kmmk....../........kAAAk...kAAAk.kwwk....../.........kkk.....kkk..kkmk....../.......................kk......./................................/................................'},
    w3:{name:'The Unsent Ghost', taunt:'Keep it in the drafts folder with me. It’s ever so cozy in here.',
      weakness:'A newsletter sent to five or more friends', fallen:'Sent! Your letter reached five inboxes, and the ghost is free to go.',
      pal:'1ffffff Aa9b5e2 Bc9a24a ae6ecff bf6d68a md9374b', eyes:'10 10 20 10',
      px:'................................/................................/.............kkkkkk............./...........kk11111Akk.........../.........kk11aaaaaa1Akk........./........k11aaaaaaaaaa1Ak......../.......k1aakkaaaaaakkaaAk......./.......k1kkaaaaaaaaaakkAk......./......k1aaeeeaaaaaaeeeaaAk....../......k1aaeeeaaaaaaeeeaaAk....../.....k1aaaeooaaaaaaooeaaaAk...../.....k1aaaeooaaaaaaooeaaaAk...../.....k1aaaeooaaaaaaooeaaaAk...../.....k1aaaaaaaaaaaaaaaaaaAk...../.....k1aaaaaaaakkaaaaaaaaAk...../..kkkk1aaaaaaaakkaaaaaaaaAkkkk../.k1111aaaaaaaaaaaaaaaaaaaa111Ak./.kAAAAaaaaaaaaaaaaaaaaaaaaAAAAk./.kAAAAaaaakkkkkkkkkkkkkaaaAAAAk./..kkkk1aaakkbbbbbbbbbkkaaakkkk../.....k1aaakbkbbbbbbbkbkaaak...../.....k1aaakbbkkbbbkkbbkaaAk...../.....k1aaakbbbbkbkbbbbkaaAk...../.....k1aaakbbbbmmmbbbbkaaAk...../.....k1aaakbbbbmmmbbbbkaaAk...../.....k1aaAkBBBBBBBBBBBkaAAk...../.....kAAAAkkkkkkkkkkkkkaAAk...../.....kAAAkkAAAkkAAAkkAAAkk....../......kkk.kAAAk.kkk.kAAAk......./...........kkk.......kkk......../................................/................................'},
    w4:{name:'The Crickets', taunt:'Chirp. That’s it. That’s the whole audience so far.',
      weakness:'Ten readers who chose to subscribe', fallen:'Ten readers signed up. The crickets have to share the field now.',
      pal:'1a6e07a A3f8a3a a6cbf4a mf2c14e', eyes:'21 15 25 15',
      px:'................................/.............................kk./.............kk............kk.../.........kkkk..k.........kk...../..mm..mmk.mm....k........k....../..mm..mm..mm.....k.......k....../..................k......k....../..................k.......k...../...................k......k...../......k.............k.....k...../.....kkk.............kkkkkk...../.....kkAk...........kAk11Akk..../......k1Ak.........k1a1aeeeAk.../......k1aAk.......k1aaaeeeeeAk../.....kk1aaAkkkkkkkk1aaaeeeeeAk../.....kk1aAAAAAAAA11aaaaeeooeAk../.....k1AAAAAAAAAAAAaaaaeeooeAk../....kkAAAAAAAAAAAAAAaaaaeeeaAk../...kAkAkkkkkkkkkkkkkaaaaaaaAAk../...kAk1AAAAAAAAAAAAaaaaaAAAAk.../...kk1aaaAAAAAAAAaaaaaaAAAkkk.../...kkAaaaaaaaaaaaaaaaaAAkkk...../....kAAAaaaaaaaaaaaaAAAk......../....kkAAAAAAAAAAAAAAAAk........./....k.kkAAAAAAAAAAAAkk........../....k...kkkkkkkkkkkk..k........./...k........k....k....k........./...k.......k......k....k......../...k......k.......k....k......../.kkkk.....k.......k.....k......./................................/................................'},
    f1:{name:'The Jargon Fog', taunt:'Leverage synergies to empower paradigms! Clear as fog, isn’t it?',
      weakness:'One plain sentence: who, their problem, what you’ll make', fallen:'One clear sentence and the fog lifts. Anyone can see your idea now.',
      pal:'1f1edfb A9a91bd acfc8e4 b3e8fb8 mf2709a', eyes:'11 16 20 16',
      px:'................................/................................/................................/........................bkbbbb../.............kkkk.......bkbbbb../...........kk111Akk............./.bkbbb...kk11aaaa1Akk.........../.bkbbb..k11aaaaaaaa1Akkkk..bbbb./........k1AAAaaaaaaaa111Akkbbbb./.......k1aaaAaaaaaaaaaaaa1Ak..../.......k1aaaaaaaaaaaaaaaAAAAk.../.......k1aaaaaaaaaaaaaaaaAaaAk../.....kkk1aaaaaaaaaaaaaaaaaaaAk../...kk111aaaaaaaaaaaaaaaaaaaaAk../..k11aaaaaaaaaaaaaaaaaaaaaaaAk../..k1aaaaaaoeeeaaaaaoeeeaaaaaAk../.k1aaaaaaaeoeeaaaaaeoeeaaaaaAk../.k1aaaaaaaeooeaaaaaeooeaaaaAkk../.k1aaaaaaaeeeoaaaaaeeeoaaaaa1Ak./.k1aaaaaaaaaaaaaaaaaaaaaaaaaaAk./.k1aaaaaaakaaaaaaaaaaakaaaaaaAk./k1aaaaaaaaakkkkkkkkkkkaaaaaaaAk./k1aaaaaaaaakwwwwwwwwwkaaaaaaaAk./kAaaaaaaaaakmmmmmmmmmkaaaaaaaAk./kAAAaaaaaaaaaaaaaaaaaaaaaaaaAk../.kAAAAAAAAAAAAAAAAAAAAAAAAAAAk../..kkAAAAAAAAAAAAAAAAAAAAAAAAAk../....kkkkkkkkkkkkkkkkkkkkkkkkk.../........kkkkk....kkkkkkk......../................................/.............kkkk.............../................................'},
    f2:{name:'The Mirage', taunt:'Everyone wants it, trust me! No need to go and ask anyone.',
      weakness:'Notes from five real conversations about their problem', fallen:'Five real conversations. You found real water, not a mirage.',
      pal:'193e48a A2d7d4e Ba5693a a4cb36a bd79a55 c7fd8f2', eyes:'14 14 18 14',
      px:'..............kkkk............../.....kk......k111Ak......kk...../...kk1Ak.....k1aaAk.....k1Akk.../..kAAAAAkk...k1aaAk...kkAAAAAk../...kAAAAAAk..k1aaAk..kAAAAAAk.../....kkkkkAAk.k1aAk..kAAkkkkk..../.........kk..k1aaAk..kk........./..kkkkkkk...k1aaaaAk...kkkkkkk../.k11AAAAAk.kAaaaaaaAkkkAAAAA1Ak./k1AAAAAAAAkkAaaaaaaAkAAAAAAAAAk./kAAAkkkkkk..BBaaaaBB.kkkkkkkAAk./kAkk.......kBBaaaaBB........kAAk/Ak.........kbbbbbbBk.........kAk/k.........kBbkkkbkkkk.........k./..........kBbeeebeeek.........../...........kBeoobeooBk........../...........kBeoobeooBk........../............kbbbbbbbbBk........./............kbkbbbbkbBk....ccc../.ccc........kbbkkkkbbBk........./............kbbbbbbbBBk...ccc.../..ccc.......kbbbbbbbBBk........./............kbbbbbbBkk........../............kbBBBBBBk.........../...........kbbbbbbBk............/...........kbbbbbbBk............/.......kkkkkbBBBBBBkkkkkk......./...kkkkcccccccccccccccccckkkk.../..kcccccccccccccccccccccccccck../.kccwwwccccccccccccccccccccccck./..kcccccccwwcccccccccwwwwcccck../...kkkkcccccccccccccccccckkkk...'},
    f3:{name:'The Dread of No', taunt:'What if they say no? Better never ask. Better never ask anything.',
      weakness:'A real ask, a real no, and what it taught you', fallen:'You asked, you heard no, and you learned something. Nothing to dread.',
      pal:'1f59585 A9e3540 ad9534f ba5733e ffff1c9', eyes:'11 11 19 11',
      px:'................................/................................/...............kk.............../.........k....k1Ak....k........./........kAkk..k1Ak..kkAk......../........k11Akk1aaAkk11Ak......../........k1aa11aaaa11aaAk......../........k1aaakaaaakaaaAk......../....kkkkk1kkkaaaaaakkkAkkkkk..../...kA1111kaaaaaaaaaaaak1111Ak.../....kAaaaaeeeeaaaaeeeeaaaaAk..../....kAaaaaeeeeaaaaeeeeaaaaAk..../.....k1aaaeooeaaaaeooeaaaAk...../.....k1aaaeooeaaaaeooeaaaAk...../...kk1aaaaaaaaaaaaaaaaaaaaAkk.../..kAAaaaaaaaaakkkkaaaaaaaaaAAk../..kAAAaaaaaaakaaaakaaaaaaaAAAk../...kkAaaaaaaaaaaaaaaaaaaaaAkk.../.....k1akkkkkkkkkkkkkkkkaAk...../.....kaaaffffffffffffffaaak...../....k1aaafkfffkfffkkkffaaaAk..../....kAaaafkkffkffkfffkfaaaAk..../...kAAAAkfkfkfkffkfffkfkAAAAk.../....kkkkkfkffkkffkfffkfkkkkk..../........kfkfffkfffkkkffk......../........kffffffffffffffk......../........kffffffffffffffk......../........kkkkkkkkkkkkkkkk......../.........k....kbbk....k........./..............kbbk............../..............kbbk............../................................'},
    f4:{name:'The Paper Kraken', taunt:'Fill in form 7B. Then 7C. Oops, I lost 7B. Shall we start again?',
      weakness:'An LLC filed with your state’s business registry', fallen:'Filed! The kraken stamps your papers and swims back to its archive.',
      pal:'1ffffff Acbc1a4 af4efe0 b7fa8de md9374b', eyes:'11 10 19 10',
      px:'................................/............kkkkkkkk............/..........kk1111111Akk........../.........k11aaaaaaaammm........./........k1abbbbbbbbbmmmk......../.......k1aaaaaaaaaaammmAk......./......k1aaabbbbbbbbbbaaaAk....../......k1aaaaaaaaaaaaaaaaAk....../.....k1aaaaaaaaaaaaaaaaaaAk...../.....k1aaaeeeeaaaaeeeeaaaAk...../.....k1aaaeooeaaaaeooeaaaAk...../.....k1aaaeooeaaaaeooeaaaAk...../.....kAaaaeeeeaaaaeeeeaaaAk...../.....kAaaaaaakaaaakaaaaaaAk...../......k1aaaaaakkkkaaaaaaAk....../......k1aaaaaaaaaaaaaaaaAk....../......k1aaaaaaaaaaaaaaAaaAk...../.....k1abbbbbbbbbbbbbbbbbaAk..../.....k1aaAaaaaAaaaAaaAkAaaAk..../.....k1aAk1aaAAaaaAAaaAk1aAk..../....k1aaAk1aaAk1aAkAaaAkAaaAk.../...k1aaAAk1aAkk1aAkk1aAkAAaaAk../...k1aaAkk1aAkk1aAkk1aAkkAaaAk../..kmmmAkk1aaAkk1aAkkAaaAkkAmmmk./.k1aaAAkkmmmAkkmmAkkAmmmkkAAaaAk/k1aaAAk.k1aAk.k1aAk.k1aAk.kAAaaA/k1aaAk.k1aaAk.k1aAk.k1aaAk.kAaaA/k1aAk..k1aaAk.k1aAk.k1aaAk..k1aA/k1aaAk.k1aaAkk1aaAk.k1aaAk.k1aaA/kAAaaAkkAAaaAk1aaAkk1aaAAkk1aaAA/kAAAAAkkAAAAAkAAAk.kAAAAAkkAAAAA/.kkAAAk.kkAAAkAAAk.kAAAkk.kAAAkk'},
    s1:{name:'The Invisible Stall', taunt:'No sign, no button. Nobody will ever find us here. Lovely and quiet.',
      weakness:'A one-page shop with one clear button', fallen:'Your shop has a sign and a button. Customers can find the door!',
      pal:'Ab04a3c B8f5c33 ae8705a bc98d52 d3b3550 ffff1d6', eyes:'12 13 18 13',
      px:'................................/................................/.....kkkkkkkkkkkkkkkkkkkkkk...../....ffaaffaaffaaffaaffaaffakff../...kafaaffaaffaaffaaffaaffaaff../...ffaaffaaffaaffaaffaaffaaff..f/..kafaaffaaffaaffaaffaaffaaffk.f/.kaffaaffaaffaaffaaffaaffaaffakf/.kafaaffaaffaaffaaffaaffaaffaaff/kaffaaffaaffaaffaaffaaffaaffaaff/.kkkkkkkkkkkkkkkkkkkkkkkkkkkkkk./..AAkbAAddAAddAAddAAddAAdbAA..AA/....kbbddddddddddddddddddbBk..../....kbbddddeeeddddeeeddddbBk..../....kbbddddeoeddddeoeddddbBk..../....kbbddddddddddddddddddbBk..../....kBBddddddddddddddddddBBk..../....kBBddddddddddddddddddBBk..../...kkkkkkkkkkkkkkkkkkkkkkkkkk.../...kbbbbbbbbbbbbbbbbbbbbbbbBk.../...kbbbbbkffffffffffffkbbbbBk.../...kbbbbbkffBfffBffBffkbbbbBk.../...kBbbBBkffffffffffffkBBbbBk.../...kBbbBBBBBBBBBBBBBBBBBBbbBk.../....kbbkkkkkkkkkkkkkkkkkkbbk..../....kbbk................kbbk..../....kbbk................kbbk..../....kbbk................kbbk..../....kbbk................kbbk..../....kbbk................kbbk..../.....kk..................kk...../................................'},
    s2:{name:'The Underpricer', taunt:'Charge nothing! Or a penny. Or say sorry and pay them instead.',
      weakness:'A real price, posted in public, with a reason', fallen:'A fair price, posted where people can see it. Your work is worth it.',
      pal:'1fff2b8 Ac99f3c af6d36a bd9374b mf2709a', eyes:'12 12 18 12',
      px:'................................/.....................bbb......../...............kk...b...bbb...../..............k1Ak.b.......b..../.............k1aaAb........b..../............k1aaaabk........b.../...........k1aaaabaAk.........../..........k1aaakbaaaAk........../.........k1aaaakkaaaaAk........./........k1aakkaaaakkaaAk......../........k1kkaaaaaaaakkAk......../........k1aeeeeaaeeeeaAk......../........k1aeooeaaeooeaAk......../........k1aeooeaaeooeaAk......../........k1aeeeeaaeeeeaAk......../........k1aaaaaaaaaaaaAk......../.....kkkk1mmakaaaakammAkkkk...../....k1111aaaaakkkkaaaaa111Ak..../....kAAAAaaaaaaaaaaaaaaAAAAk..../....kAAAAaaaaaaaaaaaaaaAAAAk..../.....kkkk1aaabaaaaaaaaAkkkk...../........k1aabbbaabbbaaAk......../........k1aabbaaababaaAk......../........k1aaabbaababaaAk......../........k1aabbbaababaaAk......../........k1aaabaaabbbaaAk......../........kAAAAAAAAAAAAAAk......../........kAAAAAAAAAAAAAAk......../.........kkkkkkkkkkkkkk........./...........kk......kk.........../...........kk......kk.........../................................'},
    s3:{name:'The Stranger’s Shrug', taunt:'Buy it? I don’t even know what it is. Shrug. Ask someone else?',
      weakness:'A sale to someone you’ve never met', fallen:'A stranger bought what you made. The shrug turned into a yes!',
      pal:'18fabe6 A3f5690 Bc98f2a a5f7fbf bf2c14e d231b38', eyes:'13 10 18 10',
      px:'................................/................................/................................/kkkk........kkkkkkkk........kkkk/bBbBk......k1111111Ak......kbbBB/bbbBk.....k1aaaaaaaaAk.....kbbbB/bbbBb....k1aaaaaaaaaaAk....bbbbB/BbbBb...k1aaaawddaawaaAk...bbbBB/BbbBk...k1aawwdddddawwAk..k1bbBB/kAAaAk..k1aaddddddddaaAk.k1aAAkk/.kAAaAk.k1addeedddeedaAkk1aAAk../..kAAaAkk1addeedddeedaAk1aaAk.../...kAaaAk1addeedddeedaa1aaAk..../....k1aa1aaddddddddddaaaaaAk..../....k1aaaaaaddddddddaaaaaaAk..../....kAaaaaaaaddwwwdaaaaaaaAk..../....kAaaaaaaaaaddaaaaaaaaaAk..../.....k1aaaaaaaaaaaaaaaaaaAk...../.....k1aaaaaAaaaaaaaAaaaaAk...../.....k1aaaaaAaaaAaaaAaaaaAk...../.....k1aaaaaAaaaAaaaAaaaaAk...../.....k1aaaaAaaaaAaaaaAaaaAk...../.....k1aaaaAaaaaAaaaaAaaaAk...../.....kAaaaaAaaaaAaaaaAaaaAk...../.....kAaaaaAaaaaAaaaaAaaaAk...../......k1aaaAaaaaAaaaaAaaAk....../......k1aaAaaaaaAaaaaaAaAk....../......kAAAAAAAAAAAAAAAAAAk....../......kAAAAAAAAAAAAAAAAAAk....../.......kkkkkkkkkkkkkkkkkk......./................................/................................'},
    s4:{name:'The Once-Only Ghost', taunt:'Lovely shop! Bought one thing. Never coming back. Toodle-oo!',
      weakness:'A customer who comes back to buy again', fallen:'They came back for more! The ghost is a regular now.',
      pal:'1effff8 A7cc6a8 Ba84a3c abff2dc be8705a', eyes:'10 10 16 10',
      px:'................................/................................/...........kkkkkk.............../.........kk11111Akk......kkk..../........k11aaaaaa1Ak....k1kAk.../.......k1aaaaaaaaaaAk...k1aAk.../......k1aaaaaaaaaaaaAkkkk1Akk.../.....k1aaaaaaaaaaaaaa1111aAAk.../.....k1aaaaaaaaaaaaaaaaAAAkk..../....k1aaaaeeeaaaeeeaaaaAAAk...../....k1aaaaeeoaaaeeoaaaAkkk....../....k1aaaaeeoaaaeeoaaaAk......../....k1aaaaeeeaaaeeeaaaAk......../....kAaaaaaaaaaaaaaaaaAk......../....kAaaaAAaaaaakaAAaaAk......../.....kkaaaaakkkkaaaaaAk........./....kkAkaaaaaaaaaaaaaAk........./....k.kkaaaaaaaaaaaaaAk........./..kkkkkkkkaaaaaaaaaaAk........../..kbbbbbbaaaaaaaaaaaAk........../..kbbbbbbaaaaaaaaaaaAk........../..kbbbbbbkaaaaaaaaaaAk........../..kbbbbbbkaaaaaaaaaAk.........../..kbbbbbbkAaaaaaaaaAk.........../..kBBBBBBkAAaaaaaaaaAkk.....k.../..kkkkkkkkkAAaaaaaaaa1Akk..kAk../...........kAAAAaaaaaaa1Akk1Ak../............kAAAAAAAaaaaaAAAk.../.............kkkAAAAAAAAAAAAk.../................kkkkAAAAAkkk..../....................kkkkk......./................................'},
    x1:{name:'Stage Fright', taunt:'What if they look at it? With their eyes? Quick, behind the curtain!',
      weakness:'Show one person your work and hear what they say', fallen:'You showed someone and they spoke up. Curtain up, take a bow!',
      pal:'1f2707a A922236 Bc48a1e ad23b4a bf2c14e c8fd6f5', eyes:'12 12 18 12',
      px:'................................/.kkkkkkkkkkkkkkkkkkkkkkkkkkkkkk./kbbbbbbbbbbbbbbbbbbbbbbbbbbbbbBk/kBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBk/kbbbbbbbbbbbbbbbbbbbbbbbbbbbbbBk/kbbbbbbbbbbbbbbbbbbbbbbbbbbbbbBk/kBbbbbBbbbbBBBBBBBBBBBbbbbBbbbBk/kBbbbbBbbbbBbbbBBbbbBBbbbbBbbbBk/.k1aaaaaaaAnnnnnnnnnn1aaaaaaaAk./.k1aAaaaAaAnnnnnnnnnn1aaAaaaAAk./.k1aAaaaAaAneeenneeen1acAaaaAAk./.k1aAaaaAaAneeeeeeeen1accaaaAAk./.k1aAaaaAaAeeeeeeeeee1accaaaAAk./.k1aAaaaAaAeeoeeeeoee1acwaaaAAk./.k1aAaaaAaAneoeeeeoen1aaAaaaAAk./.k1aAaaaAaAneeenneeen1aaAaaaAAk./.k1aAaaaAaAnnnnnnnnnn1aaAaaaAAk./.k1aAaaaAaAnnnnnnnnnn1aaAaaaAAk./kbbbbbbbbbbbnnwnwnwnnbbbbbbbbbb./kbbbbbbbbbbbnwnwnwnnnbbbbbbbbbbk/k1aaAaaaAaAnnnnnnnnnn1aaAaaaAaAk/k1aaAaaaAaAnnnnnnnnnn1aaAaaaAaAk/k1aaAaaaAaAnnnnnnnnnn1aaAaaaAaAk/k1aaAaaaAaAnnnnnnnnnn1aaAaaaAaAk/k1aaAaaaAaAnnnnnnnnnn1aaAaaaAaAk/k1aaAaaaAaAnnnnnnnnnn1aaAaaaAaAk/k1aaAaaaAaAnnnnnnnnnn1aaAaaaAaAk/k1aaAaaaAaAnnnnnnnnnn1aaAaaaAaAk/kAAAAAAAAAAnnnnnnnnnnAAAAAAAAAAk/kAAAAAAAAAAk........kAAAAAAAAAAk/.kkkkkkkkkk..........kkkkkkkkkk./................................'},
    x2:{name:'The Perfectionist', taunt:'Post it? There’s a speck on it. Polish it for another year or two.',
      weakness:'A public post about something you made', fallen:'Posted, speck and all. Shared beats perfect and hidden.',
      pal:'1d6f6ff A3b98bd a7fd6e8 bf2c14e', eyes:'10 13 18 14',
      px:'................................/................................/............................w.../.........kkkkkkkkkkkkkk....www../........k1111111111111Ak....w.../.......k1AaaaaaaaaaaaaaAk......./......k1aaAaa11aaaaaaaAaAk....../.....k1aaaAaaaaaaaaaaaAaAk....../.....k1aaaAaaaaaaaaaaaAaaAk...../....k1aaaaaAaaaaaaaaaAaaaaAk..../...kAaa1aaaaAaaaaaaaAaaaaaaAk.../...kAAAAAAAAAAAAkkkkkkAAAAAAk.../....kAaaaaaaAaaaaaaaAaaaaaAk..../.....kAaakaaaAaaaeeeeaaaaAk...../.....kAAaakkkAaaaeeoeaaaAAk...../......kAAaaaaAaaaeeoeaaAAk....../.......kAaaaaAaaaaaAaaaAkkk...../........kAaaaaAaaaAaaaAkkwwkk.../........kAAaaaAaakAaaAAkwwwwk.../.........kAaakkkkaAaaAkww1wwwk../..........kAaaAaaaAaAkkwwwwwwk../..........kAAaaAaAaAAk.kwwwwk.../...........kAAaAaAAAk..kkwwkk.../............kAaAaAAk...bbkk...../.............kAAaAk...bbb......./.............kAAAAk...bb......../..............kAAk...bbb......../...............kk...bbb........./...........kk......kkb........../...........kk......k............/..........kkk......kkk........../................................'},
    x3:{name:'The Zombie Project', taunt:'Plaaans... You can’t stop me. I’m nearly done, honest!',
      weakness:'Stop one idea on purpose and say why', fallen:'Laid to rest with thanks. You kept the good bits, and it can finally sleep.',
      pal:'1ebc58f A94683a C5e9a48 ac99a5e befe6cc c8fca6a', eyes:'7 16 16 15',
      px:'................................/................................/................................/................................/................................/.k............................../kAkk........kkkkk........k....../Aa1Akk.....k1111Ak......kAk...../AAaa1Akk..k1aaaaAk.....k1AAk..../kAAAAAAAk.kAAAAAk.....kAAAk...../.kAAAAAAAkAAAAAAkkkkkkAAAk....../..kkkkkkkkkkkkkkkkkkkkkkk......./..k11111111bbb1111111Ak.....kkk./..k1aaaaaaabbbaaaaaaaAkkkkkkccCk/..k1aaaaeaabbbaaaaaaaa111111cckk/..k1aaeeeeeAAAkaaakaaaAAAAAACCCk/..k1aaeeeeeaaaakakaaaaAAAAAACCCk/..k1aaeeooeaaaaakaaaaAkkkkkkkkk./..k1aaeeooeaaaakakaaaAkkkkkccCk./..k1aaaaeaaaaakaaakaaa11111cckk./..k1aaaaaaaaaaaaaaaaaaAAAAACCCk./..k1aaakakakakaaaaaaaaAAAAACCCk./..k1aakkkkkkkkaaaaaaaAkkkkkkkk../..k1aaakakakakabbbbaaAk........./..k1aaaaaaaaaaaAAAAaaAk........./..kAAaaaaAAAAAAbbbbAAAk........./..kAAaaaaAAAAAAaaaaAAAk........./...kk1aaAkkkkkk1aaAkkk........../....kAAAAk....kAAAAk............/....kAAAAk....kAAAAk............/.....kkkk......kkkk............./................................'},
    x4:{name:'The Hush', taunt:'Shhh. Make wonderful things, by all means. Just keep them very quiet.',
      weakness:'Your work featured on Chain of Thought', fallen:'Your work is on the show! The hush has never been so loud.',
      pal:'1a7b0f2 A4b5398 a6f7ac8 bd3d7fa cf2c14e', eyes:'10 13 20 13',
      px:'................................/.....k....................k...../....kAk..................kAk..../....k1Ak................k1Ak..../....kAaAk..............k1aAk..../....kAaaAk............k1aaAk..../.....k1aaAk..kkkkkk..k1aaAk...../.....k1AAaAkk11111Akk1aAkkk...../.....kAAAaa11aaaaaa11aaAAAk...../.....kAkkbbbbaaaaaabbbbkAAkkk.../......kkbbbbbbaaaabbbbbbkk....../......kbbAAAAbbaabbAAAAbbkkk..../.....k1bbkkkkbbaabbkkkkbbAk...../.....k1bbeooebbaabbeooebbAk...../....k1abbeooebbaabbeooebbaAk..../....k1aabbbbbbaaaabbbbbbaaAk..../....k1aaabbbbakcckabbbbaaaAk..../....k1aaaaaaaaccccaaaaaaaaAk..../....k1AAaaaabbccccbbaaaaaaAA..../....k1AAaaabbbkkkkbbbaaaaaAA..../....kAAAaabbbbbbbbbbbbaaaaAA..../....kAAAAabbbbbbbbbbbbaaaAAA..../.....kAAAabbbAAbbAAbbbaaaAA...../.....kAAAabbbbbbbbbbbbaaAAA...../......kAAAbbbbbbbbbbbbaAAAA...../.......kAAbbbbbAAbbAAbAAAA....../........AAAbbbbbbbbbbAAkAA....../........AAAAbbbbbbbbAAk.AA....../..........kkk1AAAAAkkk........../...........ccckkkkccc.........../...........ccc....ccc.........../................................'}
  }; // end CAST
  const INK='#2a1d36', WHITE='#fffaf0', GLOW='#ffd75e', SHADE='#5d5478', SEALED='#6b6582', SIZE=32;
  const STATES=['facing','waiting','sealed','fallen'];
  const has = id => typeof id==='string' && Object.prototype.hasOwnProperty.call(CAST, id);
  const VIEW = new Map();
  /** {id, name, taunt, weakness, fallen} for a ladder quest's foe, or null. */
  const of = id => { if(!has(id)) return null;
    if(!VIEW.has(id)){ const {name,taunt,weakness,fallen}=CAST[id]; VIEW.set(id, Object.freeze({id,name,taunt,weakness,fallen})); }
    return VIEW.get(id); };

  // Overlays, in their own little palettes: a padlock for a sealed foe, a white flag for a fallen one.
  const LOCK={x:21,y:20,pal:{k:INK,s:'#c9cbd6',y:'#f2c14e',Y:'#c48a1e'},px:['...kkkk...','..kssssk..','.ksk..ksk.','.ksk..ksk.','.ksk..ksk.','kkkkkkkkkk','kyyyyyyyyk','kyyykkyyyk','kyyykkyyyk','kYYYYYYYYk','kkkkkkkkkk']};
  const FLAG={x:23,y:13,pal:{k:INK,w:'#ffffff',W:'#d8d4e2',g:'#c98d52'},px:['.kkkkkk.','.kwwwwwk','.kwwwwWk','.kwwwWWk','.kgkkkk.','.kgk....','.kgk....','.kgk....','.kgk....','.kgk....','.kgk....','.kgk....','kkgkk...','.kkk....']};

  const GRID=new Map(), SVG=new Map();
  function grid(id){
    if(!GRID.has(id)) GRID.set(id, CAST[id].px.split('/').map(r=>r.split('')));
    return GRID.get(id);
  }
  function palette(f){
    const p={k:INK,o:INK,n:INK,e:WHITE,w:WHITE};
    for(const pair of f.pal.split(' ')) p[pair[0]]='#'+pair.slice(1);
    return p;
  }
  const mix=(a,b,t)=>'#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-t)+parseInt(b.slice(i,i+2),16)*t).toString(16).padStart(2,'0')).join('');

  // A fallen foe shuts its eyes, happily: each eye becomes the colour around it with a little upturned line.
  function closeEyes(g){
    g=g.map(r=>r.slice()); const seen=new Set();
    const isEye=(x,y)=>g[y]&&(g[y][x]==='e'||g[y][x]==='o');
    for(let y=0;y<SIZE;y++) for(let x=0;x<SIZE;x++){
      if(!isEye(x,y)||seen.has(y*SIZE+x)) continue;
      const blob=[], todo=[[x,y]]; seen.add(y*SIZE+x);
      while(todo.length){ const [cx,cy]=todo.pop(); blob.push([cx,cy]);
        for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){ const nx=cx+dx, ny=cy+dy, k=ny*SIZE+nx;
          if(nx>=0&&nx<SIZE&&isEye(nx,ny)&&!seen.has(k)){ seen.add(k); todo.push([nx,ny]); } } }
      const count={};
      for(const [bx,by] of blob) for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){ const v=g[by+dy]?.[bx+dx];
        if(v && !'.eok'.includes(v)) count[v]=(count[v]||0)+1; }
      const fill=Object.keys(count).sort((a,b)=>count[b]-count[a])[0]||'k';
      const xs=blob.map(b=>b[0]), ys=blob.map(b=>b[1]);
      const x0=Math.min(...xs), x1=Math.max(...xs), y0=Math.min(...ys), y1=Math.max(...ys), mid=y0+Math.floor((y1-y0+1)/2);
      for(const [bx,by] of blob) g[by][bx]=fill;
      const line=fill==='n'||fill==='d'?'w':'k'; // on a dark face the shut eye is drawn light
      for(let i=x0;i<=x1;i++) g[mid][i]=line;
      if(x1-x0>=2){ g[mid][x0]=fill; g[mid][x1]=fill; g[mid-1][x0]=line; g[mid-1][x1]=line; }
    }
    return g;
  }

  // Horizontal runs of one colour merge into one path, so a sprite is a handful of <path>s.
  function paths(cells){
    const by=new Map();
    for(const [x,y,c] of cells){ if(!by.has(c)) by.set(c,new Map()); const rows=by.get(c); if(!rows.has(y)) rows.set(y,[]); rows.get(y).push(x); }
    let out='';
    for(const [c,rows] of by){
      let d='';
      for(const [y,xs] of rows){ xs.sort((a,b)=>a-b);
        for(let i=0;i<xs.length;){ let j=i; while(j+1<xs.length&&xs[j+1]===xs[j]+1) j++; d+=`M${xs[i]} ${y}h${j-i+1}v1h-${j-i+1}z`; i=j+1; } }
      out+=`<path fill="${c}" d="${d}"/>`;
    }
    return out;
  }
  const stamp=(o,cells)=>o.px.forEach((r,j)=>[...r].forEach((ch,i)=>{ if(ch!=='.') cells.push([o.x+i,o.y+j,o.pal[ch]]); }));

  function draw(id, state){
    const f=CAST[id], pal=palette(f);
    let g=grid(id);
    if(state==='fallen') g=closeEyes(g);
    // A silhouette keeps only its edge: outline pixels inside the shape take the shadow colour too.
    const edge=(x,y)=>[[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>{ const n=g[y+dy]?.[x+dx]; return !n || n==='.'; });
    const colour={
      facing: ch=>pal[ch],
      waiting: (ch,x,y)=>ch==='n'||ch==='k'&&edge(x,y)?INK:SHADE,
      sealed: (ch,x,y)=>ch==='n'||ch==='k'&&edge(x,y)?INK:SEALED,
      fallen: ch=>'kon'.includes(ch)?INK:mix(pal[ch],'#9a94a8',.3),
    }[state];
    const cells=[], rim=[];
    for(let y=-1;y<=SIZE;y++) for(let x=-1;x<=SIZE;x++){
      const v=g[y]?.[x];
      if(v && v!=='.'){ cells.push([x,y,colour(v,x,y)]); continue; }
      // A rim one pixel outside the outline. Clear on light skins; dark skins tint it so the outline never sinks.
      if([[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>{ const n=g[y+dy]?.[x+dx]; return n && n!=='.'; })) rim.push([x,y,'var(--foe-rim,transparent)']);
    }
    // Overlays go on top, in their own paths: glowing eyes, a padlock, a white flag.
    const top=[];
    if(state==='waiting'){ const e=f.eyes.split(' ').map(Number); for(let i=0;i<e.length;i+=2) stamp({x:e[i],y:e[i+1],pal:{g:GLOW},px:['gg','gg']},top); }
    if(state==='sealed') stamp(LOCK,top);
    if(state==='fallen') stamp(FLAG,top);
    return paths(rim)+paths(cells)+paths(top);
  }

  /** Inline SVG of a foe. state: facing, waiting (a silhouette with two eyes), sealed (a silhouette with a padlock) or
   * fallen (eyes shut, a white flag). '' for anything that isn't a foe. */
  function art(id, {size=48, state='facing'}={}){
    if(!has(id)) return '';
    if(!STATES.includes(state)) state='facing';
    const key=id+'|'+state;
    if(!SVG.has(key)) SVG.set(key, draw(id,state));
    const s=Math.max(8, Math.round(Number(size)||48));
    return `<svg class="foe-art foe-${state}" data-foe="${id}" width="${s}" height="${s}" viewBox="0 0 32 32" aria-hidden="true" focusable="false" shape-rendering="crispEdges">${SVG.get(key)}</svg>`;
  }
  /** The foe's own colours, for effects such as the burst when it falls. */
  const colours = id => has(id) ? CAST[id].pal.split(' ').map(p=>'#'+p.slice(1)) : [];
  const ids = () => Object.keys(CAST);
  return {of, art, colours, ids, STATES};
})();
