import * as T from 'three';
import { rooms, tables, serviceFloors } from './layout.js';
import { parkedCart } from './bell-cart.js';
import { makeFloorPbr, makeWeave } from './interior-materials.js';
import { fitWallLights, suitePlaque } from './interior-lights.js';
import { suiteDesigns, getSuiteLayout, bathHasTub } from './suite-design.js';
import { addSuiteArchitecture } from './suite-architecture.js';
import { cutawayEnvelope, doorHead, entryHead } from './cutaway-shadows.js';
import { fitDiningRoom } from './dining-room.js';
import { createLandscape, creekBridge } from './world-landscape.js';

const P = { stone:'#aa9176', ivory:'#eedfca', cap:'#f8ebd5', pine:'#164a3f', brass:'#d4b676' };
export function createArchitecture(scene) {
  const architecture=new T.Group();scene.add(architecture);architecture.name='Juniper House';
  const envelope=cutawayEnvelope();
  const geo={
    box:new T.BoxGeometry(), post:new T.CylinderGeometry(.5,.5,1,12)
  };
  const batches=new Map(),d=new T.Object3D();
  const colorCache=new Map();
  const cachedColor=hex=>{let c=colorCache.get(hex);if(!c){c=new T.Color(hex);colorCache.set(hex,c);}return c;};
  const BRASS_HEX = new Set(['#a7834e', '#a48552', '#967843', '#a78c5d', '#d4b676', '#b89565']);
  function shape(key,x,y,z,w,h,depth,color,rot=0,tilt=0) {
    const isBrass = BRASS_HEX.has(String(color).toLowerCase());
    const isGround = !isBrass && key === 'box' && h <= 0.22 && y <= 0.14;
    const bucket = isBrass ? key + ':brass' : isGround ? 'box:ground' : key;
    if(!batches.has(bucket))batches.set(bucket,[]);
    d.position.set(x,y,z);d.rotation.set(0,rot,tilt);d.scale.set(w,h,depth);d.updateMatrix();
    batches.get(bucket).push([d.matrix.clone(),cachedColor(color)]);
  }
  const box=(x,y,z,w,h,depth,color,rot=0)=>shape('box',x,y,z,w,h,depth,color,rot);
  const post=(x,y,z,w,h,color)=>shape('post',x,y,z,w,h,w,color);
  const floorQuads=new Map();
  function floor(x,z,w,l,kind,y=.014) {
    let bucket=floorQuads.get(kind);
    if(!bucket){bucket={positions:[],normals:[],uvs:[],indices:[]};floorQuads.set(kind,bucket);}
    const base=bucket.positions.length/3, hw=w/2, hl=l/2, u1=w/2.9, v1=l/2.9;
    bucket.positions.push(
      x-hw, y, z-hl,
      x+hw, y, z-hl,
      x-hw, y, z+hl,
      x+hw, y, z+hl,
    );
    bucket.normals.push(0,1,0, 0,1,0, 0,1,0, 0,1,0);
    bucket.uvs.push(0,v1, u1,v1, 0,0, u1,0);
    bucket.indices.push(base, base+2, base+1, base+2, base+3, base+1);
  }
  const windowPanes=[];
  const addWindowPane=(cx,cy,cz,w,h)=>windowPanes.push([cx,cy,cz,w,h]);
  function wall(x1,z1,x2,z2,h=1.8,style=P.ivory,{windows,start,end}={}){
    if(windows)envelope.streetWall(x1,x2,windows);
    else envelope.wallTop(x1,z1,x2,z2,h);
    const len=Math.hypot(x2-x1,z2-z1),yaw=-Math.atan2(z2-z1,x2-x1),x=(x1+x2)/2,z=(z1+z2)/2;
    // The wall ends are exposed in a cutaway. Each course owns one vertical
    // interval, including at the jamb, instead of sharing a face with plaster.
    // Butt joints finish at the adjacent course. Through pieces run out
    // to its far edge. Leave freestanding jambs at the specified coordinate.
    const offset=(joint,depth)=>joint==='butt'?depth/2:joint==='through'?-depth/2:0;
    function band(low,high,depth,paint){
      const a=offset(start,depth),b=offset(end,depth),shift=(a-b)/(2*len);
      box(x+shift*(x2-x1),(low+high)/2,z+shift*(z2-z1),len-a-b,high-low,depth,paint,yaw);
    }
    band(0,.067,.202,P.stone);
    band(.067,.163,.221,'#73513f');
    band(.163,.2355,.202,P.stone);
    band(.2355,.26,.228,'#c9ad87');
    band(.26,h>.55?h-.126:h,.18,style);
    if(h>.55){
      band(h-.126,h-.09,.212,'#c6a77d');
      band(h-.09,h,.235,P.cap);
    }
  }
  function rug(x,z,w,l,col,accent,motif='lozenge'){
    box(x,.035,z,w,.035,l,'#ab875e');box(x,.055,z,w-.08,.02,l-.08,accent);
    box(x,.069,z,w-.22,.012,l-.22,col);
    const face=new T.Mesh(new T.PlaneGeometry(w-.22,l-.22),new T.MeshStandardMaterial({color:col,map:makeWeave(motif,true),roughness:.98}));
    face.rotation.x=-Math.PI/2;face.position.set(x,.0752,z);face.receiveShadow=true;architecture.add(face);
    for(const s of [-1,1]){box(x,.079,z+s*(l/2-.2),w-.365,.012,.035,accent);box(x+s*(w/2-.2),.079,z,.035,.012,l-.435,accent);}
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
  box(21.20,-.038,9.455,4.16,.11,4.65,'#98a39b');
  for(const x of [17.99,20.58,23.17])box(x,.02,-.16,.055,.015,4.78,'#e6ddc7');
  for(const x of [19.26,21.87])box(x,.09,-2.27,1.43,.16,.16,'#dbc9aa');
  for(let i=0;i<6;i++)box(19.7+i*.55,.034,10.72,.32,.018,.73,'#e7dfc8');
  // Curbs and planted beds guide traffic around the drop-off.
  for(const x of [-10.2,10.2])box(x,.018,11.58,15.7,.16,.14,'#e8d5ab');
  box(0,-.06,-13.62,34,.21,2.35,'#c7c1a2');box(0,-.1,-15.03,39,.12,.68,'#929e72');
  box(0,-.145,-2.2,32.75,.22,20.4,'#9d907c');box(0,-.09,-2.2,32.48,.18,20.12,'#cfb583');
  // Flooring is continuous through every doorway. The back wall is tall and the
  // street-facing perimeter is cut low to expose the furniture and occupants.
  const span=(west,east,back,front,kind)=>floor((west+east)/2,(back+front)/2,east-west,front-back,kind);
  span(-16,16,-12.02,-5.15,'wood');
  span(-16,16,-5.15,-2.55,'stone');
  span(-16,-4.1,-2.55,7.55,'wood');
  span(-4.1,8.4,-2.55,7.55,'tile');
  span(8.4,16,-2.55,7.55,'wood');
  for(const surface of serviceFloors)floor(...surface,'service',.026);
  const runnerMap=makeWeave('kilim',true);
  const runner=new T.Mesh(new T.PlaneGeometry(31.4,1.08),new T.MeshStandardMaterial({map:runnerMap,color:'#8e725f',roughness:1}));
  const runnerUV=runner.geometry.attributes.uv;
  for(let i=0;i<runnerUV.count;i++)runnerUV.setX(i,runnerUV.getX(i)*17);
  runner.rotation.x=-Math.PI/2;runner.position.set(0,.0145,-3.85);runner.receiveShadow=true;architecture.add(runner);
  for(let i=0;i<9;i++)box(-16+i*4,1.42,-12.05,.22,2.84,.30,P.stone);
  for(const r of rooms){
    addSuiteArchitecture(architecture,r,{box,shape,wall,rug,addWindowPane});
    // Keep a short part of the real corridor wall around the casing.
    // Only the adjoining runs are cut down to show the furniture.
    wall(r.x-2,-5.15,r.x-1.61,-5.15,1.06,P.ivory,{start:r.id==='101'?'butt':null});
    wall(r.x-1.61,-5.15,r.x-1.36,-5.15,doorHead+.126);
    wall(r.x-.06,-5.15,r.x+.58,-5.15,doorHead+.126);
    wall(r.x+.58,-5.15,r.x+2,-5.15,1.06,P.ivory,{end:r.id==='108'?'butt':null});
    envelope.wallTop(r.x-1.36,-5.15,r.x-.06,-5.15,doorHead);
    envelope.wallTop(r.x+.96,-6.37,r.x+.96,-7.31,doorHead);
    // A bathroom at the side of each suite with a pocket in the near divider.
    const bathTone=suiteDesigns[r.id].plaster;
    wall(r.x+.96,-5.15,r.x+.96,-6.37,1.13,bathTone,{start:'butt'});
    wall(r.x+.96,-7.31,r.x+.96,-9.10,1.13,bathTone,{end:'through'});
    // Frosted en-suite pocket doors are animated by world-doors.js for real privacy.
    for(const z of [-7.36,-8.95])box(r.x+1.06,.56,z,.042,1.02,.04,'#a48f72');
    box(r.x+1.076,.88,-7.88,.055,.038,.56,P.brass);
    box(r.x+1.108,.72,-7.88,.045,.34,.42,'#eadfc9');
    box(r.x+1.134,.62,-7.88,.008,.017,.41,suiteDesigns[r.id].millwork);
    wall(r.x+.96,-9.10,r.x+2,-9.10,1.06,bathTone,{start:'butt',end:'butt'});
    const plaque=suitePlaque(r);
    box(plaque.x,plaque.y,-5.046,.485,.273,.028,P.brass);
    box(plaque.x,plaque.y,-5.023,.46,.248,.018,P.pine);
  }
  wall(16,-11.9,16,-5.15,1.18);
  for(const [a,b] of [[-16,-12.05],[-10.55,-.78],[.78,8.48],[10.04,16]]){
    const left=a===-16?a:a+.17,right=b===16?b:b-.17;
    if(left>a)wall(a,-2.55,left,-2.55,doorHead+.126);
    wall(left,-2.55,right,-2.55,a===.78?1.89:.97,P.ivory,{start:a===-16?'butt':null,end:b===16?'butt':null});
    if(right<b)wall(right,-2.55,b,-2.55,doorHead+.126);
  }
  // Raised plaster returns frame the key cabinet and the two flanking lights.
  for(const [left,right] of [[.83,2.24],[4.78,5.81],[5.91,8.33]]){
    const x=(left+right)/2,w=right-left;
    for(const y of [.37,1.73])box(x,y,-2.444,w,.039,.042,'#d4bc9b');
    for(const edge of [left,right])box(edge,1.05,-2.444,.036,1.321,.042,'#d4bc9b');
  }
  architecture.userData.lightRooms=fitWallLights(architecture,{box});
  wall(-16,-5.15,-16,-2.11,1.4);
  wall(-16,-2.11,-16,-1.94,doorHead+.126);
  wall(-16,-.49,-16,-.32,doorHead+.126);
  wall(-16,-.32,-16,7.55,.72,P.ivory,{end:'through'});
  wall(16,-5.15,16,7.55,.76,P.ivory,{end:'through'});
  wall(-16,7.55,-.93,7.55,.43,P.ivory,{start:'butt',windows:[[-14.9,-12.3],[-10.2,-7.6],[-5.1,-2.55]]});
  wall(.93,7.55,16,7.55,.43,P.ivory,{end:'butt',windows:[[2.55,5.1],[7.6,10.2],[12.3,14.9]]});
  envelope.wallTop(-.93,7.55,.93,7.55,entryHead);
  envelope.wallTop(-16,-1.94,-16,-.49,doorHead);
  wall(-16,.58,-12.02,.58,1.06,'#bfd0ba',{start:'butt'});
  wall(-10.6,.58,-10.25,.58,1.06,'#bfd0ba',{end:'butt'});
  wall(-10.25,-2.55,-10.25,.58,1.2,P.ivory,{start:'butt',end:'through'});
  for(const [a,b] of [[-12.05,-10.55],[-.78,.78],[8.48,10.04]])envelope.wallTop(a,-2.55,b,-2.55,doorHead);
  envelope.wallTop(-12.02,.58,-10.6,.58,doorHead);
  architecture.userData.writeMenu=fitDiningRoom(architecture,{box,post});
  wall(8.4,-2.55,8.4,.81,1.05,P.ivory,{start:'butt',end:'through'});
  wall(8.4,.81,16,.81,1.1,P.ivory,{start:'butt',end:'butt'});
  wall(-4.1,-2.55,-4.1,2.9,.57,P.ivory,{start:'butt'});
  wall(-4.1,4.95,-4.1,7.55,.57,P.ivory,{end:'butt'});
  rug(2.7,.66,4.23,2.42,'#526d5c','#c99e67');
  rug(10.4,4.5,7.65,4.85,'#ffffff','#c19f73','medallion');
  // Entry threshold, bronze canopy columns, and pavement awning stripes.
  box(0,.045,7.92,2.5,.105,.74,'#d0b48a');rug(0,8.48,2.63,1.25,'#31564b','#c3aa77');
  for(const x of [-1.62,1.62]){post(x,1.19,8.90,.095,2.46,P.brass);post(x,.13,8.90,.20,.25,P.stone);}
  box(0,2.48,8.19,3.75,.15,1.75,P.pine);box(0,2.37,8.99,3.77,.13,.12,P.brass);
  for(let i=-3;i<=3;i++){
    box(i*.50,2.561,8.19,.069,.014,1.72,'#e5d3a2');
    box(i*.50,2.44,9.062,.067,.27,.014,'#c7ad75');
  }
  for(const [kind,b] of floorQuads){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(b.positions,3));
    geometry.setAttribute('normal',new T.Float32BufferAttribute(b.normals,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(b.uvs,2));
    geometry.setIndex(b.indices);
    const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial(makeFloorPbr(kind)));
    mesh.name='Floor · '+kind;mesh.receiveShadow=true;architecture.add(mesh);
  }
  if(windowPanes.length){
    const paneGeo=new T.PlaneGeometry(1,1);
    const paneMat=new T.MeshStandardMaterial({
      color:'#d6e7e3',roughness:.08,metalness:.16,transparent:true,opacity:.22,
      depthWrite:false,side:T.DoubleSide,
    });
    const panes=new T.InstancedMesh(paneGeo,paneMat,windowPanes.length);
    panes.name='Rear window glazing';panes.castShadow=false;panes.receiveShadow=false;
    panes.raycast=()=>{};
    windowPanes.forEach(([cx,cy,cz,pw,ph],i)=>{
      d.position.set(cx,cy,cz);d.rotation.set(0,0,0);d.scale.set(pw,ph,1);d.updateMatrix();
      panes.setMatrixAt(i,d.matrix);
    });
    panes.instanceMatrix.needsUpdate=true;
    architecture.add(panes);
  }
  for(const [k,instances] of batches){
    const [geoKey, finish] = k.split(':');
    const isBrass = finish === 'brass';
    const isGround = finish === 'ground';
    const mat=new T.MeshStandardMaterial({
      color:0xffffff,
      roughness: isBrass ? 0.30 : 0.86,
      metalness: isBrass ? 0.76 : 0.0,
    });
    const mesh=new T.InstancedMesh(geo[geoKey],mat,instances.length);
    mesh.castShadow=!isGround;mesh.receiveShadow=true;
    instances.forEach(([matrix,c],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,c);});architecture.add(mesh);
  }
  // Subtle feathered contact AO decals ground major lobby/lounge/dining focal furniture.
  const aoSize = 64, aoPix = new Uint8Array(aoSize * aoSize * 4);
  for (let y = 0; y < aoSize; y++) for (let x = 0; x < aoSize; x++) {
    const r = Math.hypot((2 * x + 1) / aoSize - 1, (2 * y + 1) / aoSize - 1);
    const a = Math.exp(-3.4 * r * r) * (1 - T.MathUtils.smoothstep(r, 0.55, 1));
    const idx = (y * aoSize + x) * 4;
    aoPix[idx] = 28; aoPix[idx + 1] = 24; aoPix[idx + 2] = 20;
    aoPix[idx + 3] = Math.round(255 * Math.max(0, Math.min(1, a)));
  }
  const aoMap = new T.DataTexture(aoPix, aoSize, aoSize);
  aoMap.minFilter = aoMap.magFilter = T.LinearFilter; aoMap.needsUpdate = true;
  const aoMat = new T.MeshBasicMaterial({ map: aoMap, transparent: true, opacity: 0.24, depthWrite: false });
  const aoPlane = new T.PlaneGeometry();
  const aoDecals = [
    [2.69, 0.077, 0.78, 4.3, 1.55],
    [8.60, 0.077, 4.36, 1.65, 3.3],
    [12.38, 0.077, 4.36, 1.65, 3.3],
    [10.49, 0.077, 4.34, 1.9, 1.35],
    [-5.69, 0.017, -0.18, 1.5, 4.0],
    [-13.45, 0.029, -2.03, 2.75, 1.05],
    [13.0, 0.029, -1.87, 4.2, 1.35],
  ];
  const aoMesh = new T.InstancedMesh(aoPlane, aoMat, aoDecals.length);
  aoMesh.name = 'Furniture contact AO';
  aoDecals.forEach(([ax, ay, az, aw, al], i) => {
    d.position.set(ax, ay, az);
    d.rotation.set(-Math.PI / 2, 0, 0);
    d.scale.set(aw, al, 1);
    d.updateMatrix();
    aoMesh.setMatrixAt(i, d.matrix);
  });
  aoMesh.instanceMatrix.needsUpdate = true;
  architecture.add(aoMesh);
  architecture.add(envelope.build());
  return architecture;
}

export function furnishings(){
  const list=[creekBridge];
  const add=(id,x,z,width,height,depth,ry=0,y=0)=>list.push({id,x,z,width,height,depth,ry,y});
  for(const r of rooms){
    const d=suiteDesigns[r.id],{bed,lamp,chair,table,storage,height}=getSuiteLayout(r);
    const start=list.length;
    add(d.bed,bed.x,bed.z,1.82,height,2.55,0,.08);
    add('fluted-nightstand-lamp',lamp.x,lamp.z,.50,.91,.53);
    if(d.storage==='slatted-bookcase' || d.storage==='alcove-bookcase-83894d'){
      add(d.storage,storage.x,storage.z+.20,1.10,1.81,.49);
    } else {
      const minibar=d.storage==='compact-minibar-fridge';
      add(d.storage,storage.x,storage.z,minibar?.72:.96,minibar?.85:1.58,minibar?.57:.65);
    }
    add('folding-teak-bistro-chair',chair.x,chair.z,.49,.84,.52,chair.ry);
    if(d.chair==='desk')add('modern-writing-desk',table.x,table.z,1.07,.936,.62,table.ry+Math.PI);
    else add('travertine-coffee-table',table.x,table.z,.86,1.18,.60,table.ry);
    const alcoveX=r.x-d.side*1.31;
    if(d.accent==='folding-luggage-rack')add(d.accent,alcoveX,-10.12,.68,.53,.44,Math.PI/2);
    if(d.accent==='arched-floor-mirror')add(d.accent,alcoveX,-10.24,.61,1.62,.30,-d.side*.44);
    if(d.accent==='brass-arc-floor-lamp')add(d.accent,alcoveX,-10.20,.72,1.57,.49,-.52);
    if(d.accent==='tufted-foot-bench')add(d.accent,bed.x,bed.z+1.56,1.17,.38,.37,0,.076);
    if(d.accent==='fern' || d.accent==='olive')add('fluted-palm-planter',alcoveX,-10.25,.53,d.accent==='fern'?1.05:.82,.54);
    if(bathHasTub(r.id)){
      add('freestanding-soaking-tub',r.x+1.48,-8.17,1.52,.67,.77,Math.PI/2);
      add('double-marble-vanity',r.x+1.70,-6.69,.85,.84,.41,-Math.PI/2);
    } else {
      add('walk-in-rain-shower',r.x+1.5,-8.61,.79,1.72,.83);
      add('double-marble-vanity',r.x+1.68,-7.57,.87,.84,.45,-Math.PI/2);
    }
    add('modern-bidet-toilet',r.x+1.41,-5.82,.48,.66,.88,Math.PI);
    for(let i=start;i<list.length;i++)list[i].suite=r.id;
  }
  for(const t of tables){
    // The bistro original includes two chairs at local X ±0.56. This rotation
    // puts each pair on the axis used for its seating and service routes.
    add('wrought-iron-bistro-table',t.x,t.z,2.18,.89,.86,t.angle+Math.PI/2);
    list.at(-1).table=t.id;
  }
  add('mediterranean-olive-urn',-15.46,1.37,.68,1.30,.68,.64);
  add('fluted-palm-planter',-5.13,6.93,1.05,1.60,1.05);
  add('chafing-buffet-counter',-15.14,4.1,3,.94,.82,Math.PI/2);
  add('fluted-cocktail-bar-counter',-5.69,-.18,3.6,1.04,.83,-Math.PI/2);
  add('architectural-wine-cabinet',-7.23,-2.12,2.14,1.69,.59);
  for(const z of [-1.05,.02,.99])add('velvet-brass-bar-stool',-6.5,z,.47,.75,.47,Math.PI/2);
  // Uniform 1:1:1 commercial 6-burner gas range (cooktop 0.88 m, grates 0.914 m)
  // paired with a flush stainless prep counter between the refrigerator and range.
  add('cast-iron-gas-range',-12.82,-2.01,undefined,1.305,undefined);
  add('stainless-prep-table-5254d2',-14.07,-2.06,undefined,1.08,undefined);
  add('stainless-prep-table-5254d2',-14.86,.25,1.04,1.08,.43,Math.PI);
  add('stainless-prep-table-5254d2',-12.52,.18,1.68,1.08,.48,Math.PI);
  add('espresso-machine-a2db84',-13.16,.18,.33,.31,.25,Math.PI,.888);
  add('coffee-grinder-6f962a',-12.93,.18,.12,.24,.17,Math.PI,.888);
  add('wire-shelving-rack-799aec',-13.83,.18,.90,1.42,.46,Math.PI);
  add('retro-refrigerator',-15.23,-2.03,.94,1.88,.83);
  add('curved-reception-desk',2.69,.78,3.79,1.10,.87);
  add('concierge-key-cabinet',3.52,-2.14,2.46,1.78,.48);
  add('fluted-palm-planter',-2.84,-1.73,1.67,2.11,1.67);
  add('fluted-palm-planter',7.68,-.48,1.53,2.04,1.53);
  add('brass-bellman-cart',parkedCart.x,parkedCart.z,1.1,1.75,.68,parkedCart.ry,.014);
  add('curved-velvet-sofa',12.38,4.36,2.95,1.02,1.12,-Math.PI/2);
  add('curved-velvet-sofa',8.60,4.36,2.95,1.02,1.12,Math.PI/2);
  add('travertine-coffee-table',10.49,4.34,1.52,.47,1.02,Math.PI/2);
  add('brass-arc-floor-lamp',14.06,3.75,.88,1.83,.73,-1.13);
  add('tufted-foot-bench',6.83,-1.72,1.54,.47,.54,.04);
  add('fluted-palm-planter',14.49,6.46,1.13,1.74,1.13);add('fluted-palm-planter',-2.79,6.47,1.09,1.69,1.09);
  for(const x of [11.7,13.0,14.3])add('commercial-front-load-washer',x,-1.87,.96,1.14,.97);
  add('hotel-linen-trolley',13.52,.14,1.18,1.32,.59);
  add('rolling-laundry-hamper',15.36,-.47,.92,.98,.71);
  add('room-service-trolley',-9.23,-1.95,1.02,1.02,.64);
  add('vintage-roadster-coupe',21.87,-.19,1.72,undefined,undefined,Math.PI,.023);
  for(const x of [-15,5.5,15])add('harbour-lamp-post-3d8032',x,9.95,undefined,3.18,undefined,Math.PI/2);
  add('slatted-teak-garden-bench',8.50,9.14,2.1,.9,.84,Math.PI);
  add('slatted-teak-garden-bench',-8.9,9.13,2.1,.9,.84,Math.PI);
  add('mediterranean-olive-urn',-2.62,8.4,.89,1.55,.9);
  add('japanese-maple-planter',2.9,8.35,1.38,1.78,1.38);
  // Staff cycle parking beside the west service strip and low garden bollards along the creek walk.
  add('bicycle-parking-rack-282058',-17.12,2.40,2.0,.48,.68,Math.PI/2,-.19);
  for(const [bx,bz] of [[23.58,7.85],[23.52,-3.50],[19.75,-11.40],[16.05,-14.25],[10.75,-17.15],[11.30,-28.40]]) {
    add('illuminated-bollard-9af752',bx,bz,.28,.72,.28,0,-.19);
  }
  return list;
}
