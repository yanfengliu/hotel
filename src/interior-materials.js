import * as T from 'three';

const fract = n => n - Math.floor(n);
function noise(x, y) {
  let n = Math.imul(x + 1789, 1836311903) ^ Math.imul(y + 3691, 2971215073);
  n = Math.imul(n ^ (n >>> 16), 2246822507);
  return (n >>> 0) / 4294967296;
}

function wrapTexture(pixels, size, srgb = true) {
  const texture = new T.DataTexture(pixels, size, size);
  texture.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  texture.userData.cached = true;
  return texture;
}

const clamp255 = v => (v < 0 ? 0 : v > 255 ? 255 : v);

const pbrCache = new Map();
const weaveCache = new Map();

// The red channel supplies relief and green the microfacet roughness. Sampling the
// same joints for both keeps grout recessed while the cut stone catches sunlight.
function finish(pixels, relief, index, r, g, b, height, roughness) {
  pixels[index] = clamp255(r);
  pixels[index+1] = clamp255(g);
  pixels[index+2] = clamp255(b);
  pixels[index+3] = 255;
  relief[index] = clamp255(height);
  relief[index+1] = clamp255(roughness);
  relief[index+3] = 255;
}

function walnut(pixels, relief, k, u, v) {
  // A 45-degree lattice. Each alternating diagonal band holds four cells of
  // a stave. The seed at its heel follows the grain around the texture seam.
  const a = (u+v)*16+16, b = (v-u)*16+16;
  const i = Math.floor(a), j = Math.floor(b);
  const strip = (i+j)%8, vertical = strip>=4, cell = strip%4;
  const t = cell + fract(vertical ? b : a), s = fract(vertical ? a : b);
  const board = noise((vertical ? i : i-cell)&15, (vertical ? j-cell : j)&15);
  const wave = s*26 + Math.sin(t*1.6+board*19)*.65 + Math.sin(t*4+board*7)*.12;
  const grain = Math.sin(wave*2.4)*.027 + Math.sin(wave*.76)*.035 + Math.sin(wave*5.3)*.012;
  const edge = Math.min(t,4-t,s,1-s);
  const bevel = Math.max(0,1-edge*29);
  const tone = .9 + .19*board + (vertical ? -.029 : .029) + grain - .23*bevel;
  finish(pixels,relief,k,146*tone,103*tone+board*4,68*tone+board*5,
    203-95*bevel+40*grain,90+board*36+85*bevel);
}

function marble(pixels, relief, k, u, v, inlay) {
  const x = u*4, y = v*4;
  const a = fract(x), b = fract(y);
  const dx = Math.min(a,1-a), dy = Math.min(b,1-b);
  const stone = noise(Math.floor(x),Math.floor(y));
  const distance = dx+dy-.135;
  const black = inlay && distance<0;
  const grout = inlay && Math.min(Math.abs(distance), black ? 1 : Math.min(dx,dy)) < .005;
  const bend = Math.sin(a*8.5+b*3+stone*23)*.085 + Math.sin(b*32+a*18)*.019
    + .007*Math.sin(b*119+a*50);
  const cut = a+stone*5 + (.65-stone*1.53)*b + bend;
  const vein = Math.abs(Math.sin(cut*5.2));
  const cloud = Math.sin(cut*8.3+b*4) + Math.cos(b*9+cut*5);
  const tone = .955 + .06*stone + .014*cloud - .12/(1+vein*24) - .04/(1+vein*4);
  if (grout) finish(pixels,relief,k,145,130,116,80,226);
  else if (black) finish(pixels,relief,k,35*tone,39*tone,36*tone,200,61);
  else finish(pixels,relief,k,237*tone,230*tone,217*tone,203+cloud,55+18*stone+cloud*5);
}

export function makeFloorPbr(kind) {
  if (pbrCache.has(kind)) return pbrCache.get(kind);
  const polished = kind==='tile' || kind==='marble';
  const size = polished || kind==='wood' ? 512 : 256;
  const pixels = new Uint8Array(size*size*4), relief = new Uint8Array(size*size*4);
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const k = (x+y*size)*4, u = (x+.5)/size, v = (y+.5)/size;
    if (kind==='wood') walnut(pixels,relief,k,u,v);
    else if (polished) marble(pixels,relief,k,u,v,kind==='tile');
    else {
      const service = kind==='service';
      const row = y>>6, xs = x+((row&1)<<5);
      const joint = (xs&63)===0 || (y&63)===0;
      const n = noise(x,y);
      const tone = (joint ? .74 : .94) + noise(xs>>6,row)*.07 + n*.039;
      finish(pixels,relief,k,(service?177:209)*tone,(service?181:196)*tone,(service?169:177)*tone,
        joint ? 80 : 205+n*24, joint ? 248 : 144+n*28);
    }
  }
  const detail = wrapTexture(relief,size,false);
  const material = {
    map:wrapTexture(pixels,size),
    bumpMap:detail, roughnessMap:detail, bumpScale:polished ? .006 : .012,
    roughness:1, metalness:polished ? .065 : .02,
  };
  pbrCache.set(kind,material);
  return material;
}

export function makeFloorTexture(kind) {
  return makeFloorPbr(kind).map;
}

function weave(pattern, x, y) {
  const u = fract(x / 32), v = fract(y / 32), dx = Math.abs(u - 0.5), dy = Math.abs(v - 0.5);
  switch (pattern) {
    case 'ticking': return x % 24 < 2 || x % 24 === 5;
    case 'lozenge': return Math.abs(dx + dy - 0.46) < 0.048;
    case 'sprig': return (Math.abs(dx - 0.17 * Math.sin(v * 6.28)) < 0.035 && dy < 0.39) || ((dx - 0.11) ** 2 * 2.6 + (dy - 0.15) ** 2 < 0.009);
    case 'plaid': return x % 37 < 5 || y % 36 < 3 || x % 37 === 9;
    case 'kilim': return Math.abs(dy - Math.floor(dx * 6) / 6) < 0.09 || (y & 31) === 0;
    case 'check': return (x % 24 < 4) !== (y % 24 < 4);
    case 'flower': return Math.hypot(dx, dy) < 0.15 + 0.08 * Math.cos(5 * Math.atan2(v - 0.5, u - 0.5));
    case 'block': return Math.max(dx, dy) < 0.25 && Math.min(dx, dy) < 0.09;
  }
  return false;
}

// Tile the motifs, keeping the border and central medallion unique to the
// lounge rug. A narrower vertical repeat follows the rug's longer warp.
function medallion() {
  const size=384,pixels=new Uint8Array(size*size*4);
  const madder=0x994c36, ink=0x354441, straw=0xd6a66a, wool=0xf1d6a6, wine=0x713b32;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=Math.abs((x+.5)/size-.5),v=Math.abs((y+.5)/size-.5);
    const edge=Math.min((.5-u)*1.6,.5-v);
    const dx=Math.abs(fract(u*16)-.5),dy=Math.abs(fract(v*10)-.5);
    const rosette=Math.hypot(dx,dy)+.086*Math.cos(8*Math.atan2(dy,dx));
    const radius=Math.hypot(u*1.6,v)+.017*Math.cos(12*Math.atan2(v,u*1.6));
    let color=madder;
    if(edge<.102){
      if(edge<.011||edge>.097||Math.abs(edge-.027)<.005)color=straw;
      else if(edge<.021)color=wine;
      else color=rosette<.16?wool:rosette<.32?madder:ink;
    }else if(radius<.213){
      color=radius<.06?wine:radius<.072?straw:radius<.149?ink:radius<.166?wool:radius<.19?wine:straw;
      if(rosette<.10)color=straw;
    }else if(rosette<.09)color=wool;
    else if(rosette<.18)color=ink;
    else if(Math.abs(dx+dy-.42)<.055)color=straw;
    else if(rosette>.54)color=wine;
    const k=(y*size+x)*4;
    const thread=.84+noise(x,y)*.24+(x%3===0?.05:0);
    pixels[k]=clamp255((color>>16)*thread);
    pixels[k+1]=clamp255(((color>>8)&255)*thread);
    pixels[k+2]=clamp255((color&255)*thread);
    pixels[k+3]=255;
  }
  return wrapTexture(pixels,size);
}

export function makeWeave(pattern, rug = false) {
  const key = pattern + ':' + (rug ? '1' : '0');
  let tex = weaveCache.get(key);
  if(!tex && pattern==='medallion'){
    tex=medallion();
    weaveCache.set(key,tex);
  }
  if (!tex) {
    const size = 128, pixels = new Uint8Array(size * size * 4);
    const motifVal = rug ? 0.865 : 0.920;
    for (let y = 0; y < size; y++) {
      const sy = y << 1, yThread = sy % 3 === 0 ? 0.024 : 0;
      const edgeY = sy < 255 - sy ? sy : 255 - sy;
      for (let x = 0; x < size; x++) {
        const sx = x << 1;
        const thread = ((sx & 1) === 0 ? 0.018 : 0) + yThread;
        let motif = weave(pattern, sx, sy);
        if (rug) {
          const edgeX = sx < 255 - sx ? sx : 255 - sx;
          const edge = edgeX < edgeY ? edgeX : edgeY;
          if (edge < 11) motif = edge < 3 || (edge >= 6 && edge < 8);
          else if (edge < 22) motif = (sx + sy) % 10 < 4;
          else if (edge < 27) motif = true;
        }
        const shade = (motif ? motifVal : 0.97) + thread + (noise(sx, sy) - 0.5) * 0.045;
        const k = (x + (y << 7)) << 2;
        pixels[k] = clamp255(245 * shade);
        pixels[k + 1] = clamp255(241 * shade);
        pixels[k + 2] = clamp255(229 * shade);
        pixels[k + 3] = 255;
      }
    }
    tex = wrapTexture(pixels, size, true);
    weaveCache.set(key, tex);
  }
  return tex;
}
