import * as T from 'three';
import { driveway, drivewayHeight } from './driveway.js';

const fade = t => t*t*(3-2*t);
function hashCell(a, b, cells, seed) {
  let n = Math.imul((a % cells + cells) % cells + seed, 1597334677) ^ Math.imul((b % cells + cells) % cells, 3812015801);
  n = Math.imul(n ^ (n >>> 16), 2246822507);
  return ((n ^ (n >>> 13)) >>> 0) / 4294967296;
}
function noise(x,y,cells,seed) {
  const px=x*cells,py=y*cells,ix=Math.floor(px),iy=Math.floor(py);
  const u=fade(px-ix),v=fade(py-iy);
  const s00=hashCell(ix,iy,cells,seed), s10=hashCell(ix+1,iy,cells,seed);
  const s01=hashCell(ix,iy+1,cells,seed), s11=hashCell(ix+1,iy+1,cells,seed);
  return T.MathUtils.lerp(T.MathUtils.lerp(s00,s10,u),T.MathUtils.lerp(s01,s11,u),v);
}
const surfaceCache = new Map();
function surfaceTexture(kind) {
  if (surfaceCache.has(kind)) return surfaceCache.get(kind);
  const size=128,data=new Uint8Array(size*size*4);
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const u=(i+.5)/size,v=(j+.5)/size;
    const fine=noise(u,v,64,17),grit=noise(u,v,127,91);
    const patch=noise(u,v,4,641)*.6+noise(u,v,9,34)*.4-.5;
    let r,g,b;
    if(kind==='meadow'){
      const blades=noise(u+(j%3)/size,v,48,68);
      const n=patch*30+(fine-.5)*14+(blades-.5)*11+(grit-.5)*5;
      r=232+n;g=235+n;b=222+n-patch*9;
    }else if(kind==='water'){
      // Sunlight breaks across long ripples; their spacing broadens in the pools.
      const bend=noise(u,v,5,61)*7.7;
      const glint=Math.max(0,Math.sin(2*Math.PI*(v*19+u*2)+bend)-.74)/.26;
      const n=patch*34+glint*(6+fine*22);
      r=206+n;g=226+n;b=217+n;
    }else if(kind==='pavers'){
      const row=Math.floor(v*8),px=u*4+(row%2)*.5,py=v*8;
      const edge=Math.min((px%1)*2,(1-px%1)*2,py%1,1-py%1);
      const tile=noise((Math.floor(px)%4)/4,row/8,8,77);
      const n=patch*12+(fine-.5)*12+(grit-.5)*10+(tile-.5)*22;
      const joint=1-T.MathUtils.smoothstep(edge,.007,.033);
      r=202+n-30*joint;g=188+n-28*joint;b=165+n-26*joint;
    }else if(kind==='gravel'){
      const n=patch*22+(fine-.5)*32+(grit-.5)*24;
      r=193+n;g=176+n;b=147+n;
    }else{
      const n=patch*12+(fine-.5)*20+(grit-.5)*15;
      r=92+n;g=96+n;b=91+n;
    }
    const k=(j*size+i)*4;
    data[k]=Math.max(0,Math.min(255,r));data[k+1]=Math.max(0,Math.min(255,g));
    data[k+2]=Math.max(0,Math.min(255,b));data[k+3]=255;
  }
  const texture=new T.DataTexture(data,size,size,T.RGBAFormat);
  texture.colorSpace=T.SRGBColorSpace;texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.generateMipmaps=true;texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;
  texture.anisotropy=4;texture.needsUpdate=true;texture.name=kind;
  texture.userData.cached = true;
  surfaceCache.set(kind, texture);
  return texture;
}

export function gardenMaterial(kind,vertexColors=false,uniforms=null) {
  const parameters={map:surfaceTexture(kind),vertexColors};
  if (kind==='water') {
    const mat = new T.MeshStandardMaterial({...parameters,roughness:.16,metalness:.20});
    if (uniforms) {
      mat.onBeforeCompile = shader => {
        shader.uniforms.uTime = uniforms.uTime;
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform float uTime;')
          .replace(
            '#include <map_fragment>',
            `#ifdef USE_MAP
              vec2 flowA = vMapUv + vec2(uTime * 0.042, sin(vMapUv.x * 3.5 + uTime * 0.45) * 0.015);
              vec2 flowB = vMapUv * 1.45 + vec2(uTime * 0.028, -uTime * 0.016);
              vec4 sampleA = texture2D(map, flowA);
              vec4 sampleB = texture2D(map, flowB);
              vec4 sampledDiffuseColor = mix(sampleA, sampleB, 0.42);
              float shimmer = pow(max(0.0, sin(vMapUv.x * 16.0 - uTime * 1.8 + sin(vMapUv.y * 11.0)) * cos(vMapUv.y * 13.0 + uTime * 1.2)), 6.0);
              sampledDiffuseColor.rgb += vec3(0.08, 0.11, 0.10) * shimmer;
              diffuseColor *= sampledDiffuseColor;
            #endif`
          );
      };
      mat.customProgramCacheKey = () => 'juniper-flowing-water-v1';
    }
    return mat;
  }
  return new T.MeshLambertMaterial(parameters);
}

export function landscapePaving(group) {
  function cover(name,x,z,y,w,d,material,repeat){
    const geometry=new T.PlaneGeometry(w,d),uv=geometry.getAttribute('uv');
    for(let i=0;i<uv.count;i++)uv.setXY(i,(x+(uv.getX(i)-.5)*w)/repeat,(z+(uv.getY(i)-.5)*d)/repeat);
    const mesh=new T.Mesh(geometry,material);
    mesh.name=name;mesh.rotation.x=-Math.PI/2;mesh.position.set(x,y,z);mesh.receiveShadow=true;
    group.add(mesh);
  }
  const sidewalk=gardenMaterial('pavers'),tarmac=gardenMaterial('road');
  cover('Arrival paving',2.49,9.83,.02735,41.98,3.62,sidewalk,3.15);
  cover('Opposite sidewalk',0,17.58,-.04965,360,1.36,sidewalk,3.15);
  cover('West sidewalk',-101,10.67,.02735,158.35,1.94,sidewalk,3.15);
  cover('East sidewalk',101.75,10.67,.02735,156.54,1.94,sidewalk,3.15);
  cover('Front street',0,14.24,-.12565,360,5.30,tarmac,6.1);
  cover('Service lane',-20,.05,-.12515,3.65,23.8,tarmac,6.1);
  const {westEdge,eastEdge,slope,back,front}=driveway;
  for (const start of [westEdge,eastEdge-slope]) {
    const x1=start, x2=start+slope, y1=drivewayHeight(x1), y2=drivewayHeight(x2);
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute([x1,y1,back,x1,y1,front,x2,y2,front,x2,y2,back],3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute([x1/3.15,back/3.15,x1/3.15,front/3.15,x2/3.15,front/3.15,x2/3.15,back/3.15],2));
    geometry.setIndex([0,1,2,0,2,3]); geometry.computeVertexNormals();
    const ramp=new T.Mesh(geometry,sidewalk);ramp.name='Dropped driveway kerb';ramp.receiveShadow=true;group.add(ramp);
  }
}

// A small atlas of one leafy twig. The opaque corner lets each canopy share a
// material with its trunk, while cutout sprays soften the silhouette in close-up.
let cachedLeafSpray = null;
export function leafSprayTexture() {
  if (cachedLeafSpray) return cachedLeafSpray;
  const size=128,data=new Uint8Array(size*size*4);
  function set(x,y,v,g=v,b=v) {
    if(x<0||x>=size||y<0||y>=size)return;
    const i=(y*size+x)*4;data[i]=v;data[i+1]=g;data[i+2]=b;data[i+3]=255;
  }
  for(let y=0;y<8;y++)for(let x=0;x<8;x++)set(x,y,255);
  function stroke(x0,y0,x1,y1,thickness) {
    const count=Math.ceil(Math.hypot(x1-x0,y1-y0)*1.3);
    for(let i=0;i<=count;i++){
      const t=i/count,xx=Math.round(x0+(x1-x0)*t),yy=Math.round(y0+(y1-y0)*t);
      set(xx,yy,128,140,113);
      if(thickness>1)set(xx+1,yy,139,150,120);
    }
  }
  function leaflet(x,y,dx,dy,width,tone) {
    const len=Math.hypot(dx,dy), nx=-dy/len,ny=dx/len;
    for(let k=0;k<=Math.ceil(len);k++){
      const t=k/Math.ceil(len),half=Math.sin(Math.PI*t)**.78*width;
      const cx=x+t*dx+nx*width*Math.sin(Math.PI*t)*.12,cy=y+t*dy+ny*width*Math.sin(Math.PI*t)*.12;
      for(let j=-half;j<=half;j+=.55){
        const c=Math.round(tone+(j>0?-9:5)+t*6);
        set(Math.round(cx+j*nx),Math.round(cy+j*ny),c,c+2,c-6);
      }
    }
  }
  stroke(65,8,66,112,2);
  for(let row=0;row<5;row++)for(const sign of [-1,1]){
    const base=18+row*18+(sign===1?5:0),run=39-row*5;
    const tx=65+sign*run,ty=base+21;
    stroke(65,base,tx,ty,1);
    for(let i=1;i<=4;i++){
      const f=i/4,x=65+(tx-65)*f,y=base+(ty-base)*f;
      leaflet(x,y,sign*(9+4*f),7+7*f,2.8+1.3*f,196+row*5+i*3);
      if(i<4)leaflet(x-2*sign,y,sign*2,12+3*i,3.7,205+row*4);
    }
  }
  leaflet(66,105,2,16,4.3,234);
  const tex=new T.DataTexture(data,size,size,T.RGBAFormat);
  tex.colorSpace=T.SRGBColorSpace;tex.generateMipmaps=true;
  tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;tex.needsUpdate=true;
  tex.name='Leafy branch silhouette';
  tex.userData.cached = true;
  cachedLeafSpray = tex;
  return tex;
}
