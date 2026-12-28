const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const {stickerGif}=require('../web/src/sticker-gif.js');

// Read the subset of GIF89a we write. Decode from the transmitted palette
// and LZW bitstream, without relying on encoder state or native image APIs.
function decode(bytes){
  assert.ok(bytes instanceof Uint8Array);
  const buf=Buffer.from(bytes);
  let p=0;
  const word=()=>{const v=buf.readUInt16LE(p);p+=2;return v};
  const read=n=>buf.subarray(p,p+=n);
  const expect=(...values)=>assert.deepEqual([...read(values.length)],values);
  assert.equal(read(6).toString(),'GIF89a');
  const width=word(),height=word(),flags=buf[p++];
  assert.ok(flags&128);
  expect(0,0);
  const palette=Array.from({length:2<<(flags&7)},()=>[...read(3),255]);
  palette[0]=[0,0,0,0];
  expect(0x21,0xff,11);
  assert.equal(read(11).toString(),'NETSCAPE2.0');
  expect(3,1,0,0,0);
  const frames=[];
  let resets=0;
  while(buf[p]!==0x3b){
    expect(0x21,0xf9,4,9); // Restore background, transparency enabled.
    const delay=word();
    expect(0,0,0x2c,0,0,0,0);
    assert.equal(word(),width);
    assert.equal(word(),height);
    expect(0);
    const minimum=buf[p++],clear=1<<minimum;
    assert.ok(minimum>=2 && minimum<=8);
    const chunks=[];
    while(buf[p]) chunks.push(read(buf[p++]));
    expect(0);
    const data=Buffer.concat(chunks);
    let pos=0,bits=minimum+1,previous,table;
    const rgba=[];
    for(;;){
      let code=0;
      assert.ok(pos+bits<=data.length*8,'truncated code');
      for(let i=0;i<bits;i++,pos++) code|=((data[pos>>3]>>(pos&7))&1)<<i;
      if(code===clear){
        resets++;
        bits=minimum+1;
        table=Array.from({length:clear},(_,index)=>[index]);
        table.length+=2;
        previous=null;
      }else if(code===clear+1){
        break;
      }else{
        const phrase=code===table.length?[...previous,previous[0]]:table[code];
        for(const index of phrase) rgba.push(...palette[index]);
        if(previous && table.length<4096){
          table.push([...previous,phrase[0]]);
          if(table.length===(1<<bits) && bits<12) bits++;
        }
        previous=phrase;
      }
    }
    assert.equal(rgba.length,width*height*4);
    frames.push({delay,rgba:Uint8ClampedArray.from(rgba)});
  }
  expect(0x3b);
  assert.equal(p,bytes.length);
  return {width,height,frames,resets};
}
const pixel=(r,g,b,a=255)=>[r,g,b,a];
const clear=pixel(0,0,0,0),black=pixel(0,0,0),gold=pixel(255,219,12);
const row=(...pixels)=>Uint8ClampedArray.from(pixels.flat());

test('transparent moving sticker, binary alpha, fixed delay, packing and nearest-neighbor scale',()=>{
  const a=row(black,pixel(25,160,23,127),pixel(255,219,12,128),clear);
  const b=row(clear,gold,clear,black);
  const gif=decode(stickerGif([a,b],2,2,2,13));
  assert.deepEqual([gif.width,gif.height],[4,4]);
  const top=[black,black,clear,clear],bottom=[gold,gold,clear,clear];
  const next=[clear,clear,gold,gold],last=[clear,clear,black,black];
  assert.deepEqual(gif.frames,[
    {delay:13,rgba:row(...top,...top,...bottom,...bottom)},
    {delay:13,rgba:row(...next,...next,...last,...last)}
  ]);
});

test('all transparent pixels and repeated single-color runs have a valid small palette',()=>{
  const source=new Uint8ClampedArray(72*72*4);
  const gif=decode(stickerGif([source],72,72,6,8));
  assert.deepEqual(gif.frames[0].rgba,new Uint8ClampedArray(432*432*4));
  const one=row(gold);
  assert.deepEqual(decode(stickerGif([one],1,1,1,65535)).frames,[{delay:65535,rgba:one}]);
});

test('255 distinct opaque colors survive 12-bit dictionary resets and block boundaries',()=>{
  let seed=23;
  const colors=Array.from({length:255},(_,i)=>pixel(i,(i*23)%256,250-i%251));
  const input=Uint8ClampedArray.from(Array.from({length:256*128},(_,i)=>
    i<255?colors[i]:colors[(seed=seed*16807%2147483647)%255]).flat());
  const gif=decode(stickerGif([input],256,128,1,10));
  assert.ok(gif.resets>1);
  assert.deepEqual(gif.frames[0].rgba,input);
});

test('high-color art is quantized deterministically, with no dithering or alpha loss',()=>{
  const pixels=Array.from({length:72*72},(_,i)=>pixel(i%64*4,(i>>6)%64*4,(i*53+(i>>12))%256));
  const input=Uint8ClampedArray.from(pixels.flat());
  const encoded=stickerGif([input,input],72,72,1,3);
  assert.deepEqual(encoded,stickerGif([input,input],72,72,1,3));
  const {frames}=decode(encoded);
  assert.deepEqual(frames[0],frames[1]);
  const rgba=frames[0].rgba;
  let totalError=0;
  for(let i=0;i<rgba.length;i++){
    if(i%4===3) assert.equal(rgba[i],255);
    else totalError+=Math.abs(rgba[i]-input[i]);
  }
  assert.ok(totalError/(72*72*3)<15);
});

test('inline script works without a module loader, invalid frame dimensions fail early',()=>{
  const browser={};
  vm.runInNewContext(readFileSync(require.resolve('../web/src/sticker-gif.js'),'utf8'),browser);
  assert.deepEqual([...browser.stickerGif([row(gold)],1,1,1,3)],[...stickerGif([row(gold)],1,1,1,3)]);
  assert.throws(()=>stickerGif([],1,1,1,3),TypeError);
  assert.throws(()=>stickerGif([row(gold)],2,2,1,3),TypeError);
  for(const bad of [0,1.2,7]) assert.throws(()=>stickerGif([row(gold)],1,1,bad,3),RangeError);
  assert.throws(()=>stickerGif([row(gold)],1,1,1,65536),RangeError);
});
