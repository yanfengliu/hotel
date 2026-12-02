import * as T from 'three';
import { rooms, tables } from './layout.js';
import { createLandscape } from './world-landscape.js';

const P = { stone:'#dfceb0', ivory:'#f1e3cb', cap:'#f8e9ce', wood:'#995b3b', oak:'#b78255', dark:'#453b32', pine:'#2d554b', brass:'#a7834e', glass:'#bad4c8' };
function tiledTexture(kind) {
  const c=document.createElement('canvas'); c.width=c.height=256; const g=c.getContext('2d');
  const tile=(x,y,w,h,color)=>{g.fillStyle=color;g.fillRect(x,y,w,h);};
  if(kind==='wood') {
    tile(0,0,256,256,'#a96f4c');
    const colors=['#c69a74','#ca9a70','#b98b65','#c0926d','#c89b74','#bc8e69'];
    for(let j=0;j<8;j++)for(let i=-1;i<3;i++){
      const x=i*128+(j%2)*64,y=j*32;tile(x+1,y+1,126,30,colors[(j*3+i+8)%colors.length]);
      for(let k=0;k<3;k++)tile(x+16+(j*7+k*19)%23,y+6+k*7,46+(j*11+k*3)%46,1,'#b78b67');
    }
  } else if(kind==='tile') {
    tile(0,0,256,256,'#cabc9f'); for(let j=0;j<8;j++)for(let i=0;i<8;i++)tile(i*32+1,j*32+1,30,30,(i+j)%2?'#dfd2b6':'#ece1ca');
  } else if(kind==='service') {
    tile(0,0,256,256,'#9aa99b');for(let j=0;j<8;j++)for(let i=0;i<8;i++)tile(i*32+1,j*32+1,30,30,(j+i)%3?'#c5d0c3':'#bac8b8');
  }
  const tex=new T.CanvasTexture(c);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;return tex;
}

export function createArchitecture(scene) {
  const architecture=new T.Group();scene.add(architecture);architecture.name='Juniper House';
  const geo={
    box:new T.BoxGeometry(), post:new T.CylinderGeometry(.5,.5,1,12),
    leaves:new T.IcosahedronGeometry(.5,1), ball:new T.SphereGeometry(.5,14,9),
    cone:new T.ConeGeometry(.5,1,10)
  };
  const batches=new Map(),d=new T.Object3D();
  function shape(key,x,y,z,w,h,depth,color,rot=0,tilt=0) {
    if(!batches.has(key))batches.set(key,[]);
    d.position.set(x,y,z);d.rotation.set(0,rot,tilt);d.scale.set(w,h,depth);d.updateMatrix();
    batches.get(key).push([d.matrix.clone(),new T.Color(color)]);
  }
  const box=(x,y,z,w,h,depth,color,rot=0)=>shape('box',x,y,z,w,h,depth,color,rot);
  const post=(x,y,z,w,h,color)=>shape('post',x,y,z,w,h,w,color);
  const floor=(x,z,w,l,kind,y=.014)=>{const tex=tiledTexture(kind);tex.repeat.set(w/3.8,l/3.8);const mesh=new T.Mesh(new T.PlaneGeometry(w,l),new T.MeshStandardMaterial({map:tex,roughness:.93}));mesh.rotation.x=-Math.PI/2;mesh.position.set(x,y,z);mesh.receiveShadow=true;architecture.add(mesh);};
  function wall(x1,z1,x2,z2,h=1.8,style=P.ivory){
    const len=Math.hypot(x2-x1,z2-z1),yaw=-Math.atan2(z2-z1,x2-x1),x=(x1+x2)/2,z=(z1+z2)/2;
    box(x,h/2,z,len,h,.18,style,yaw);
    box(x,.13,z,len,.26,.202,P.stone,yaw);
    if(h>.55)box(x,h-.045,z,len+.05,.09,.235,P.cap,yaw);
  }
  function rug(x,z,w,l,col,accent){
    box(x,.035,z,w,.035,l,'#ab875e');box(x,.055,z,w-.08,.02,l-.08,accent);
    box(x,.069,z,w-.22,.012,l-.22,col);
    for(const s of [-1,1]){box(x,.079,z+s*(l/2-.2),w-.38,.012,.035,accent);box(x+s*(w/2-.2),.079,z,.035,.012,l-.38,accent);}
  }
  function windowPanel(x,z,w,h,room=false){
    const bottom=room?.82:.64;box(x,bottom+h/2,z,w,.92*h,.06,P.glass);
    box(x,bottom,z+.035,w+.16,.12,.18,P.cap);
    for(const dx of [-w/2,0,w/2])box(x+dx,bottom+h/2,z+.04,.065,h,.11,P.pine);
    box(x,bottom+h,z+.03,w+.14,.095,.15,P.pine);
    box(x,bottom+h*.55,z+.05,w,.045,.065,P.pine);
  }
  createLandscape(architecture);
  // The town road and sidewalks continue past the porte-cochère. Leave the
  // west sidewalk open where the service lane joins the street.
  box(0,-.152,14.24,360,.052,5.3,'#626e70');
  box(-20,-.151,.05,3.65,.051,23.8,'#738080');
  box(-100.0,-.15,-13.1,163.8,.052,3.5,'#738080');
  box(0,-.12,17.58,360,.14,1.36,'#d4c3a4');
  box(2.49,-.068,9.83,41.98,.19,3.62,'#dfcfb2');
  box(-101.0,-.068,10.67,158.35,.19,1.94,'#d7c9ab');
  box(101.75,-.068,10.67,156.54,.19,1.94,'#d7c9ab');
  for(let i=-76;i<=76;i++){
    const x=i*2;
    box(x,-.111,15.02,.88,.018,.078,'#ddc480');
    box(x,-.044,17.58,.018,.014,1.32,'#bcad94');
    if(x>=-18&&x<=22)box(x,.032,9.86,.016,.009,3.53,'#cec1a8');
    if(x < -22 || x > 23.5)box(x,.032,10.67,.016,.009,1.89,'#c4b69c');
  }
  for(const x of [-19,19])for(let i=0;i<7;i++)box(x,-.125,11.93+i*.73,1.28,.025,.32,'#ddd5bf');
  // Two off-street guest spaces share a reversing apron and a dropped curb.
  box(20.57,-.043,2.17,5.42,.11,9.92,'#84908b');
  box(21.20,-.038,8.94,4.16,.11,5.68,'#98a39b');
  for(const x of [17.99,20.58,23.17])box(x,.02,-.16,.055,.015,4.78,'#e6ddc7');
  for(const x of [19.26,21.87])box(x,.09,-2.27,1.43,.16,.16,'#dbc9aa');
  for(let i=0;i<6;i++)box(19.7+i*.55,.034,10.72,.32,.018,.73,'#e7dfc8');
  // Curbs and planted beds guide traffic around the drop-off.
  for(const x of [-10.2,10.2])box(x,.018,11.58,15.7,.16,.14,'#e8d5ab');
  box(0,-.06,-13.62,34,.21,2.35,'#c7c1a2');box(0,-.1,-15.03,39,.12,.68,'#929e72');
  box(0,-.145,-2.2,32.75,.22,20.4,'#9d907c');box(0,-.09,-2.2,32.48,.18,20.12,'#cfb583');
  // Flooring is continuous through every doorway. The back wall is tall and the
  // street-facing perimeter is cut low to expose the furniture and occupants.
  floor(0,-8.58,32,6.88,'wood');floor(0,-3.87,32,2.7,'tile');
  floor(-10.05,2.52,11.9,10.1,'wood');floor(2.12,2.52,12.45,10.1,'tile');
  floor(12.15,2.52,7.72,10.1,'wood');floor(-13.15,-.98,5.68,3.14,'service',.026);
  floor(12.2,-.87,7.55,3.38,'service',.026);
  // Rear masonry and repeated architraves. Upper sections are open windows.
  wall(-16,-12.05,16,-12.05,.92);for(let i=0;i<9;i++)box(-16+i*4,1.42,-12.05,.31,2.84,.32,P.stone);
  for(const r of rooms){
    box(r.x,2.69,-12.05,3.93,.19,.33,P.stone);box(r.x,2.84,-12.05,4.02,.12,.43,P.cap);
    for(const side of [-1,1])box(r.x+side*1.53,1.72,-12.05,.86,1.62,.19,P.ivory);
    windowPanel(r.x,-12,2.18,1.65,true);
    rug(r.x-.44,-8.8,2.75,3.64,['#a98b66','#ad795e','#809080'][(Number(r.id)-101)%3],'#dec3a0');
    wall(r.x-2,-12,r.x-2,-5.15,iHeight(r));
    wall(r.x-2,-5.15,r.x-1.36,-5.15,.75);wall(r.x-.06,-5.15,r.x+2,-5.15,.75);
    // A bathroom at the side of each suite, with a low tiled divider and an open entry.
    floor(r.x+1.44,-7.18,1.05,3.75,'service',.026);
    wall(r.x+.96,-5.2,r.x+.96,-6.37,1.13,'#c2d0bc');
    wall(r.x+.96,-7.31,r.x+.96,-9.10,1.13,'#c2d0bc');
    // A frosted pocket door separates each en-suite from the room.
    box(r.x+.96,.64,-6.84,.065,1.25,.87,'#bdcfc3');
    box(r.x+.91,.69,-6.48,.048,.09,.13,P.brass);
    wall(r.x+.96,-9.10,r.x+1.98,-9.10,1.06,'#c2d0bc');
    box(r.x+1.08,.53,-5.03,.49,.34,.055,P.pine);
    box(r.x+1.08,.53,-4.995,.23,.045,.015,'#d4b676');
  }
  function iHeight(r){return r.id==='101'?1.95:1.08;}
  wall(16,-12,16,-5.15,1.18);
  for(const [a,b] of [[-16,-12.05],[-10.55,-.78],[.78,8.48],[10.04,16]])wall(a,-2.55,b,-2.55,.97);
  wall(-16,-5.15,-16,-1.94,1.4);wall(-16,-.49,-16,7.55,.72);wall(16,-5.15,16,7.55,.76);
  wall(-16,7.55,-.93,7.55,.43);wall(.93,7.55,16,7.55,.43);
  wall(-16,.58,-12.02,.58,1.06,'#bfd0ba');wall(-10.6,.58,-10.25,.58,1.06,'#bfd0ba');wall(-10.25,-2.55,-10.25,.58,1.2);
  wall(8.4,-2.55,8.4,.81,1.05);wall(8.4,.81,16,.81,1.1);
  for(const [a,b] of [[-2.5,2.9],[4.95,7.55]])wall(-4.1,a,-4.1,b,.57);
  rug(2.7,.66,4.23,2.42,'#5e7868','#c99e67');
  rug(10.4,4.5,7.65,4.85,'#a56c50','#e4bf91');
  // Entry threshold, bronze canopy columns, and pavement awning stripes.
  box(0,.045,7.92,2.5,.105,.74,'#d0b48a');rug(0,8.48,2.63,1.25,'#31564b','#c3aa77');
  for(const x of [-1.62,1.62]){post(x,1.19,8.90,.095,2.46,P.brass);post(x,.13,8.90,.20,.25,P.stone);}
  box(0,2.48,8.19,3.75,.15,1.75,P.pine);box(0,2.37,8.99,3.77,.13,.12,P.brass);
  for(let i=-3;i<=3;i++)box(i*.50,2.567,8.19,.17,.013,1.67,'#78927b');
  function tree(x,z,s,seed) {
    const greens=['#547957','#66885c','#789763','#486e58','#88a773','#7a9a67'];
    post(x,.94*s,z,.24*s,2.2*s,'#776044');
    for(let j=0;j<9;j++){
      const a=j*2.39996+seed*.91,rad=j===8?0:(.55+(j%3)*.16)*s;
      const dx=Math.cos(a)*rad,dz=Math.sin(a)*rad,high=1.98+(j===8?.85:(j%3)*.20);
      shape('leaves',x+dx,high*s,z+dz,(1.02+(j%3)*.17)*s,(1.18+(j%2)*.32)*s,(1.14+(j%2)*.24)*s,greens[(seed+j)%6],a);
      if(j<5)shape('post',x+dx*.48,1.63*s,z+dz*.48,.105*s,1.15*s,.105*s,'#79674e',-a,.48);
    }
    post(x,.015,z,1.45*s,.07,'#8c8763');
  }
  for(const [x,z,s,n] of [[-17.7,6.4,1.08,1],[-18,-7,1.03,3],[17.65,-9.3,1.35,4],[18.4,-4.1,1.13,3],[17.8,6.35,1.14,1],[-11.6,-14,1.10,3],[.5,-14.1,1.15,4],[11.85,-14.12,1.26,0],[-13.5,10.15,.84,4],[12.9,10.15,.89,0]])tree(x,z,s,n);
  function hedge(x,z,l,alongX=true) {
    box(x,.10,z,alongX?l:.95,.37,alongX?.95:l,'#ba9d7e');
    const n=Math.ceil(l/.72);for(let j=0;j<n;j++){const a=(j+.5)*l/n-l/2;
      shape('leaves',x+(alongX?a:0),.57+(j%3)*.035,z+(alongX?0:a),.97,1.08,.96,['#637a52','#75905e','#799260'][j%3],j*.31);}
  }
  hedge(-9.75,8.21,8.2);hedge(10.5,8.23,8.9);hedge(17,-.4,6,false);hedge(6.4,-13.12,6.2);
  function light(x,z) {
    post(x,.12,z,.32,.25,P.dark);post(x,1.39,z,.085,2.72,'#394c46');
    post(x,2.8,z,.39,.39,'#f5d391');shape('cone',x,3.05,z,.60,.30,.60,'#394c46');
  }
  for(const x of [-15,5.5,15])light(x,10.35);
  for(const [k,instances] of batches){
    const mat=new T.MeshStandardMaterial({color:0xffffff,roughness:.86});
    const mesh=new T.InstancedMesh(geo[k],mat,instances.length);mesh.castShadow=mesh.receiveShadow=true;
    instances.forEach(([matrix,c],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,c);});architecture.add(mesh);
  }
  return architecture;
}

export function furnishings(){
  const list=[];
  const add=(id,x,z,width,height,depth,ry=0,y=0)=>list.push({id,x,z,width,height,depth,ry,y});
  for(const [i,r] of rooms.entries()){
    add(i%3===0?'panel-twin-bed':'upholstered-king-bed',r.x-.63,-9.78,1.82,1.15,2.55,0,.08);
    add('fluted-nightstand-lamp',r.x-1.68,-10.58,.50,.91,.53);
    add('open-wardrobe-closet',r.x+1.35,-11.44,.96,1.60,.65,0);
    add('folding-teak-bistro-chair',r.x-1.47,-7.68,.49,.84,.52,0);
    add('travertine-coffee-table',r.x-1.45,-6.93,.74,1.18,.49);
    add('walk-in-rain-shower',r.x+1.5,-8.61,.79,1.72,.83);
    add('modern-bidet-toilet',r.x+1.41,-5.82,.48,.66,.88,Math.PI);
    add('double-marble-vanity',r.x+1.40,-7.59,1.04,.84,.55);
  }
  for(const t of tables){
    // The bistro original includes two chairs at local X ±0.56. This rotation
    // and X scale align their seats with the north and south dining stations.
    add('wrought-iron-bistro-table',t.x,t.z,2.18,.89,.86,Math.PI/2);
  }
  add('chafing-buffet-counter',-15.14,4.1,3,.94,.82,Math.PI/2);
  add('fluted-cocktail-bar-counter',-5.69,-.18,3.6,1.04,.83,-Math.PI/2);
  add('architectural-wine-cabinet',-7.23,-2.12,2.14,1.69,.59);
  for(const z of [-1.05,.02,.99])add('velvet-brass-bar-stool',-6.5,z,.47,.75,.47,Math.PI/2);
  add('cast-iron-gas-range',-13.07,-2.03,2.03,1,.77);
  add('retro-refrigerator',-15.23,-2.03,.94,1.88,.83);
  add('curved-reception-desk',2.69,.78,3.79,1.10,.87);
  add('concierge-key-cabinet',3.52,-2.14,2.46,1.78,.48);
  add('brass-bellman-cart',5.87,1.36,1.1,1.75,.68,-.15);
  add('curved-velvet-sofa',12.38,4.36,2.95,1.02,1.12,-Math.PI/2);
  add('curved-velvet-sofa',8.60,4.36,2.95,1.02,1.12,Math.PI/2);
  add('travertine-coffee-table',10.49,4.34,1.52,.47,1.02,Math.PI/2);
  add('fluted-palm-planter',14.49,6.46,.88,1.58,.88);add('fluted-palm-planter',-2.79,6.47,.77,1.55,.77);
  for(const x of [11.7,13.0,14.3])add('commercial-front-load-washer',x,-1.87,.96,1.14,.97);
  add('hotel-linen-trolley',13.52,.14,1.18,1.32,.59);
  add('rolling-laundry-hamper',15.36,-.47,.92,.98,.71);
  add('room-service-trolley',-9.23,-1.95,1.02,1.02,.64);
  add('vintage-roadster-coupe',21.87,-.19,1.72,undefined,undefined,Math.PI,.023);
  add('slatted-teak-garden-bench',8.50,9.14,2.1,.9,.84,Math.PI);
  add('slatted-teak-garden-bench',-8.9,9.13,2.1,.9,.84,Math.PI);
  add('mediterranean-olive-urn',-2.62,8.4,.89,1.55,.9);
  add('japanese-maple-planter',2.9,8.35,1.38,1.78,1.38);
  return list;
}
