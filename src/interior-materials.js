import * as T from 'three';

const fract = n => n-Math.floor(n);
function noise(x,y) {
  let n=Math.imul(x+1789,1836311903)^Math.imul(y+3691,2971215073);
  n=Math.imul(n^(n>>>16),2246822507);
  return (n>>>0)/4294967296;
}

function paintTile(size,pixel) {
  const pixels=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const [r,g,b,shade=1]=pixel(x,y,size);
    const k=(x+y*size)*4;
    pixels[k]=Math.max(0,Math.min(255,r*shade));pixels[k+1]=Math.max(0,Math.min(255,g*shade));pixels[k+2]=Math.max(0,Math.min(255,b*shade));pixels[k+3]=255;
  }
  const texture=new T.DataTexture(pixels,size,size);
  texture.colorSpace=T.SRGBColorSpace;texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;texture.anisotropy=8;texture.needsUpdate=true;
  return texture;
}

const oak=(x,y)=>{
  const row=y>>5;
  const grain=Math.sin(y*1.85+.55*Math.sin(x*.047+row)+.24*Math.sin(x*.091-row));
  const joint=(x+row*61)%128;
  const board=noise(Math.floor((x+row*61)/128),row);
  const seam=y%32===0 || joint===0;
  const pores=noise(x,y)*.034;
  return [174,129+board*5,91+board*6,(seam?.80:.97)+board*.08+grain*.019+pores];
};
const stone=(x,y)=>{
  const stagger=(y>>6)%2*32, dx=(x+stagger)%64,dy=y%64;
  const chip=Math.min(dx,dy)===0;
  const mottling=.026*Math.sin(x*.21+Math.sin(y*.22))*Math.cos(y*.16)+noise(x,y)*.038;
  const block=noise(Math.floor((x+stagger)/64),y>>6);
  return [190,174,147,(chip?.80:.95)+block*.065+mottling];
};
const tile=(x,y)=>{
  const dx=x%64,dy=y%64;
  const stud=Math.min(dx,64-dx)+Math.min(dy,64-dy);
  const fine=noise(x,y)*.035+Math.sin((x+y)*.19)*.006;
  if(stud<8)return [104,100,82,.98+fine];
  if(dx===0||dy===0||stud===8)return [174,159,135,.97+fine];
  return [207,193,169,.96+fine+.02*noise(x>>6,y>>6)];
};

export function makeFloorTexture(kind) {
  const pixel=kind==='wood' ? oak : kind==='tile' ? tile : kind==='service'
    ? (x,y)=>{const a=stone(x,y);return [162,167,148,a[3]];} : stone;
  return paintTile(256,pixel);
}

function weave(pattern,x,y) {
  const u=fract(x/32), v=fract(y/32), dx=Math.abs(u-.5),dy=Math.abs(v-.5);
  switch(pattern) {
    case 'ticking': return x%24<2 || x%24===5;
    case 'lozenge': return Math.abs(dx+dy-.46)<.048;
    case 'sprig': return (Math.abs(dx-.17*Math.sin(v*6.28))<.035 && dy<.39) || ((dx-.11)**2*2.6+(dy-.15)**2<.009);
    case 'plaid': return x%37<5 || y%36<3 || x%37===9;
    case 'kilim': return Math.abs(dy-Math.floor(dx*6)/6)<.09 || y%32===0;
    case 'check': return (x%24<4)!==(y%24<4);
    case 'flower': return Math.hypot(dx,dy)<.15+.08*Math.cos(5*Math.atan2(v-.5,u-.5));
    case 'block': return Math.max(dx,dy)<.25 && Math.min(dx,dy)<.09;
  }
  return false;
}

// A palette-driven woven repeat serves both the runner and the rug. Alternating
// warp and weft remain visible in room view; mipmaps soften them at map scale.
export function makeWeave(pattern,rug=false) {
  return paintTile(256,(x,y)=>{
    const thread=(x%2===0?.018:0)+(y%3===0?.024:0);
    let motif=weave(pattern,x,y);
    if(rug) {
      const edge=Math.min(x,255-x,y,255-y);
      if(edge<11)motif=edge<3 || (edge>=6 && edge<8);
      else if(edge<22)motif=(x+y)%10<4;
      else if(edge<27)motif=true;
    }
    const amount=motif ? (rug?.865:.920) : .97;
    const k=amount+thread+(noise(x,y)-.5)*.045;
    return [245,241,229,k];
  });
}
