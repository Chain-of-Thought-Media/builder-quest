// GIF89a for pixel stickers. Build one palette for the entire loop so that
// a stationary color stays put when the rest of the scene moves.
function stickerGif(frames,width,height,scale,delay){
  const w=width*scale, h=height*scale;
  if(!Number.isInteger(scale) || scale<1 || scale>6 ||
     !Number.isInteger(width) || !Number.isInteger(height) || w<1 || h<1 || w>65535 || h>65535 ||
     !Number.isInteger(delay) || delay<0 || delay>65535) throw new RangeError('Invalid GIF dimensions, scale or delay');
  if(!Array.isArray(frames) || !frames.length) throw new TypeError('Expected RGBA frames');

  const colors=new Map(), palette=[0]; // Transparent index zero, even if the drawing contains opaque black.
  for(const frame of frames){
    if(!ArrayBuffer.isView(frame) || frame.BYTES_PER_ELEMENT!==1 || frame.length!==width*height*4){
      throw new TypeError('Expected one RGBA byte array per frame');
    }
  }
  // Bound histogram work for gradients and noise. Only if there are more
  // than 4096 distinct colors, bin by the top four bits of each channel.
  let coarse=false;
  function rgb(frame,p){
    const color=(frame[p]<<16)|(frame[p+1]<<8)|frame[p+2];
    if(!coarse) return color;
    const high=color&0xf0f0f0;
    return high|(high>>4);
  }
  function histogram(){
    for(const frame of frames) for(let p=0;p<frame.length;p+=4) if(frame[p+3]>=128){
      const color=rgb(frame,p);
      colors.set(color,(colors.get(color)||0)+1);
      if(colors.size>4096) return;
    }
  }
  histogram();
  if(colors.size>4096){
    colors.clear();
    coarse=true;
    histogram();
  }

  // Only high-color drawings need approximation. Split the widest color
  // ranges, favoring frequently used colors, then take the weighted means.
  function box(keys){
    let count=0, r=0, g=0, b=0;
    let r0=255, g0=255, b0=255, r1=0, g1=0, b1=0;
    for(const key of keys){
      const n=colors.get(key), red=key>>16, green=(key>>8)&255, blue=key&255;
      r0=Math.min(r0,red); r1=Math.max(r1,red);
      g0=Math.min(g0,green); g1=Math.max(g1,green);
      b0=Math.min(b0,blue); b1=Math.max(b1,blue);
      count+=n; r+=red*n; g+=green*n; b+=blue*n;
    }
    const range=Math.max(r1-r0,g1-g0,b1-b0);
    const shift=range===r1-r0?16:range===g1-g0?8:0;
    const middle=(shift===16?r0+r1:shift===8?g0+g1:b0+b1)/2;
    const color=(Math.round(r/count)<<16)|(Math.round(g/count)<<8)|Math.round(b/count);
    return {keys,shift,middle,color,score:range*Math.sqrt(count)};
  }
  // Once the palette is ready, repurpose the histogram as an index lookup.
  if(colors.size<=255){
    for(const color of colors.keys()){
      colors.set(color,palette.length);
      palette.push(color);
    }
  }else{
    const boxes=[box([...colors.keys()])];
    while(boxes.length<255){
      let best=0;
      for(let i=1;i<boxes.length;i++) if(boxes[i].score>boxes[best].score) best=i;
      const {keys,shift,middle}=boxes[best], low=[], high=[];
      for(const key of keys) (((key>>shift)&255)<=middle?low:high).push(key);
      boxes[best]=box(low);
      boxes.push(box(high));
    }
    for(const group of boxes){
      for(const key of group.keys) colors.set(key,palette.length);
      palette.push(group.color);
    }
  }

  const bytes=[];
  const word=n=>bytes.push(n&255,n>>8);
  const text=s=>{for(const ch of s) bytes.push(ch.charCodeAt(0))};
  const depth=Math.max(1,Math.ceil(Math.log2(palette.length)));
  text('GIF89a');
  word(w);word(h);
  bytes.push(0xf0|(depth-1),0,0);
  for(let i=0;i<(1<<depth);i++){
    const color=palette[i]||0;
    bytes.push(color>>16,(color>>8)&255,color&255);
  }
  bytes.push(0x21,0xff,11);
  text('NETSCAPE2.0');
  bytes.push(3,1,0,0,0); // Repeat forever.

  const pixels=new Uint8Array(w*h);
  const minBits=Math.max(2,depth), clear=1<<minBits;
  const dictionary=new Uint16Array(4096<<depth);
  function compress(){
    const data=[];
    let bits=minBits+1, next=clear+2, buffer=0, used=0;
    function emit(code){
      buffer|=code<<used;
      used+=bits;
      while(used>=8){
        data.push(buffer&255);
        buffer>>>=8;
        used-=8;
      }
      // The decoder adds the previous phrase when it reads this code.
      if(next===(1<<bits) && bits<12) bits++;
    }
    dictionary.fill(0);
    emit(clear);
    let prefix=pixels[0];
    for(let i=1;i<pixels.length;i++){
      const symbol=pixels[i], pair=(prefix<<depth)|symbol;
      if(dictionary[pair]){
        prefix=dictionary[pair];
        continue;
      }
      emit(prefix);
      if(next<4096) dictionary[pair]=next++;
      else{
        emit(clear);
        dictionary.fill(0);
        bits=minBits+1;
        next=clear+2;
      }
      prefix=symbol;
    }
    emit(prefix);
    emit(clear+1);
    if(used) data.push(buffer&255);
    bytes.push(minBits);
    for(let i=0;i<data.length;i+=255){
      const block=data.slice(i,i+255);
      bytes.push(block.length,...block);
    }
    bytes.push(0);
  }

  for(const frame of frames){
    // Expand each original pixel to a solid square, preserving crisp edges.
    let p=0;
    for(let y=0;y<h;y+=scale){
      const start=y*w;
      for(let x=0;x<w;x+=scale,p+=4){
        const index=frame[p+3]<128?0:colors.get(rgb(frame,p));
        pixels.fill(index,start+x,start+x+scale);
      }
      for(let i=1;i<scale;i++) pixels.copyWithin(start+i*w,start,start+w);
    }
    bytes.push(0x21,0xf9,4,9); // Clear to transparent background between frames.
    word(delay);
    bytes.push(0,0,0x2c);
    word(0);word(0);word(w);word(h);
    bytes.push(0);
    compress();
  }
  bytes.push(0x3b);
  return Uint8Array.from(bytes);
}
if(typeof module!=='undefined' && module.exports) module.exports={stickerGif};
