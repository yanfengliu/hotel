import * as T from 'three';
import { driveway, drivewayHeight } from './driveway.js';
import { gardenRandom } from './garden-botany.js';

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
  const size=kind==='meadow'||kind==='water'?256:128,data=new Uint8Array(size*size*4);
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const u=(i+.5)/size,v=(j+.5)/size;
    const fine=noise(u,v,64,17),grit=hashCell(i,j,size,91);
    const patch=noise(u,v,4,641)*.6+noise(u,v,9,34)*.4-.5;
    let r,g,b;
    if(kind==='meadow'){
      const blades=noise(u+(j%3)/size,v,109,68);
      const n=patch*36+(fine-.5)*18+(blades-.5)*21+(grit-.5)*48;
      r=179+n+patch*16;g=183+n;b=155+n-patch*18;
    }else if(kind==='water'){
      // Two components of the wave slope and a broader patch of reflected sky.
      const bend=noise(u,v,14,61)*10.5;
      const wave=Math.sin(2*Math.PI*(v*25+u*2)+bend);
      r=128+patch*40+86*(fine-.5)+23*Math.cos(6.28318*(u*16-v*9)+bend);
      g=128+wave*48+65*(fine-.5)+24*Math.sin(6.28318*(v*49-u*6)+bend*1.8);
      b=124+patch*147+(fine-.5)*66;
    }else if(kind==='pavers'){
      const row=Math.floor(v*8),px=u*4+(row%2)*.5,py=v*8;
      const edge=Math.min((px%1)*2,(1-px%1)*2,py%1,1-py%1);
      const tile=noise((Math.floor(px)%4)/4,row/8,8,77);
      const n=patch*15+(fine-.5)*8+(grit-.5)*13+(tile-.5)*34;
      const joint=1-T.MathUtils.smoothstep(edge,.01,.065);
      r=191+n-42*joint;g=183+n-41*joint;b=168+n-39*joint;
    }else if(kind==='gravel'){
      const n=patch*26+(fine-.5)*28+(grit-.5)*50;
      r=163+n;g=150+n;b=126+n;
    }else{
      const n=patch*14+(fine-.5)*7+(grit-.5)*18;
      r=77+n;g=79+n;b=81+n;
    }
    const k=(j*size+i)*4;
    data[k]=Math.max(0,Math.min(255,r));data[k+1]=Math.max(0,Math.min(255,g));
    data[k+2]=Math.max(0,Math.min(255,b));data[k+3]=255;
  }
  const texture=new T.DataTexture(data,size,size,T.RGBAFormat);
  if(kind!=='water')texture.colorSpace=T.SRGBColorSpace;
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.generateMipmaps=true;texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;
  texture.anisotropy=4;texture.needsUpdate=true;texture.name=kind;
  texture.userData.cached = true;
  surfaceCache.set(kind, texture);
  return texture;
}

export function gardenMaterial(kind,vertexColors=false,uniforms=null) {
  const parameters={map:surfaceTexture(kind),vertexColors};
  if (kind==='water') {
    const mat = new T.MeshStandardMaterial({...parameters,roughness:.17,metalness:.26});
    if (uniforms) {
      mat.onBeforeCompile = shader => {
        shader.uniforms.uTime = uniforms.uTime;
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform float uTime;')
          .replace(
            '#include <map_fragment>',
            `vec3 swell = texture2D(map, vMapUv + vec2(uTime * .027, .0)).rgb;
             vec3 ripples = texture2D(map, vMapUv * vec2(1.72, 1.33) + vec2(uTime * .035, -uTime * .012)).rgb;
             vec2 slope = swell.rg + ripples.rg * .72 - .86;
             float sky = smoothstep(.27,.72, swell.b * .66 + ripples.b * .34 + slope.y * .56);
             float glint = smoothstep(.235,.415,slope.y - .44 * slope.x);
             diffuseColor.rgb *= mix(vec3(.78,.73,.61), vec3(1.57,1.49,1.46), sky);
             diffuseColor.rgb += vec3(2.65,2.60,2.47) * glint;`
          )
          .replace(
            '#include <normal_fragment_maps>',
            `normal = normalize(normal + mat3(viewMatrix) * vec3(slope.x,0.,slope.y) * .58);`
          );
      };
      mat.customProgramCacheKey = () => 'juniper-flowing-water-v2';
    }
    return mat;
  }
  const material=new T.MeshLambertMaterial(parameters);
  if(kind==='meadow'){
    material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        // Two rotated scales break up the repeats across the long banks.
        vec3 grass = texture2D(map,vMapUv).rgb;
        vec3 patchTint = texture2D(map,mat2(.39,.27,-.27,.39)*vMapUv).rgb;
        diffuseColor.rgb *= grass * (.54 + .89 * patchTint);
      `);
    };
    material.customProgramCacheKey=()=>'juniper-meadow';
  }
  return material;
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
  cover('Arrival paving',2.49,9.83,driveway.pavement,41.98,3.62,sidewalk,3.15);
  cover('Opposite sidewalk',0,17.58,-.04965,360,1.36,sidewalk,3.15);
  cover('West sidewalk',-101,10.67,driveway.pavement,158.35,1.94,sidewalk,3.15);
  cover('East sidewalk',101.75,10.67,driveway.pavement,156.54,1.94,sidewalk,3.15);
  cover('Front street',0,14.24,-.12565,360,5.30,tarmac,6.1);
  cover('Service lane',-20,.05,-.12515,3.65,23.8,tarmac,6.1);
  cover('Service road',-100,-13.1,-.12365,163.8,3.5,tarmac,6.1);
  cover('Guest parking',20.57,2.17,.01235,5.42,9.92,tarmac,6.1);
  cover('Parking apron',21.20,8.94,.01735,4.16,5.68,tarmac,6.1);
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
  const random=gardenRandom(3441);
  // Transparent pixels keep the leaf color, avoiding black mipmap fringes.
  for(let i=0;i<data.length;i+=4){data[i]=202;data[i+1]=211;data[i+2]=190;}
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
        const c=Math.min(253,Math.round(tone+(j>0?-19:11)+t*10));
        set(Math.round(cx+j*nx),Math.round(cy+j*ny),c,c+2,c-6);
      }
    }
  }
  stroke(65,8,66,112,2);
  for(let row=0;row<6;row++)for(const sign of [-1,1]){
    const base=10+row*14+random()*9,run=34+random()*10-row*2;
    const tx=65+sign*run,ty=base+11+random()*10;
    stroke(65,base,tx,ty,1);
    for(let i=1;i<=4;i++){
      const f=i/4,x=65+(tx-65)*f,y=base+(ty-base)*f;
      leaflet(x,y,sign*(9+random()*7),1+random()*11,2.7+random()*1.9,128+random()*110);
      leaflet(x-2*sign,y,sign*(random()*9-5),8+random()*10,2.6+random()*1.7,148+random()*89);
    }
  }
  leaflet(66,105,2,20,5.3,234);
  const tex=new T.DataTexture(data,size,size,T.RGBAFormat);
  tex.colorSpace=T.SRGBColorSpace;tex.generateMipmaps=true;
  tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;tex.needsUpdate=true;
  tex.name='Leafy branch silhouette';
  tex.userData.cached = true;
  cachedLeafSpray = tex;
  return tex;
}
