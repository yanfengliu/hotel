import * as T from 'three';
import { rooms, tables } from './layout.js';
import { makeFloorTexture, makeWeave } from './interior-materials.js';
import { suiteDesigns, getSuiteLayout, bathHasTub } from './suite-design.js';
import { addSuiteArchitecture } from './suite-architecture.js';
import { cutawayEnvelope, doorHead } from './cutaway-shadows.js';
import { fitDiningRoom } from './dining-room.js';
import { createLandscape, creekBridge } from './world-landscape.js';

const P = { stone:'#dfceb0', ivory:'#f1e3cb', cap:'#f8e9ce', wood:'#995b3b', oak:'#b78255', dark:'#453b32', pine:'#2d554b', brass:'#a7834e', glass:'#bad4c8' };
export function createArchitecture(scene) {
  const architecture=new T.Group();scene.add(architecture);architecture.name='Juniper House';
  const envelope=cutawayEnvelope();
  const geo={
    box:new T.BoxGeometry(), post:new T.CylinderGeometry(.5,.5,1,12)
  };
  const batches=new Map(),d=new T.Object3D();
  function shape(key,x,y,z,w,h,depth,color,rot=0,tilt=0) {
    if(!batches.has(key))batches.set(key,[]);
    d.position.set(x,y,z);d.rotation.set(0,rot,tilt);d.scale.set(w,h,depth);d.updateMatrix();
    batches.get(key).push([d.matrix.clone(),new T.Color(color)]);
  }
  const box=(x,y,z,w,h,depth,color,rot=0)=>shape('box',x,y,z,w,h,depth,color,rot);
  const post=(x,y,z,w,h,color)=>shape('post',x,y,z,w,h,w,color);
  const floors=new Map();
  function floor(x,z,w,l,kind,y=.014) {
    if(!floors.has(kind))floors.set(kind,new T.MeshStandardMaterial({map:makeFloorTexture(kind),roughness:.89}));
    const geometry=new T.PlaneGeometry(w,l),uv=geometry.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*w/2.9,uv.getY(i)*l/2.9);
    const mesh=new T.Mesh(geometry,floors.get(kind));mesh.rotation.x=-Math.PI/2;mesh.position.set(x,y,z);
    mesh.receiveShadow=true;architecture.add(mesh);
  }
  function wall(x1,z1,x2,z2,h=1.8,style=P.ivory,windows){
    if(windows)envelope.streetWall(x1,x2,windows);
    else envelope.wallTop(x1,z1,x2,z2,h);
    const len=Math.hypot(x2-x1,z2-z1),yaw=-Math.atan2(z2-z1,x2-x1),x=(x1+x2)/2,z=(z1+z2)/2;
    box(x,h/2,z,len,h,.18,style,yaw);
    box(x,.13,z,len,.26,.202,P.stone,yaw);
    if(h>.55)box(x,h-.045,z,len+.05,.09,.235,P.cap,yaw);
  }
  function rug(x,z,w,l,col,accent,motif='lozenge'){
    box(x,.035,z,w,.035,l,'#ab875e');box(x,.055,z,w-.08,.02,l-.08,accent);
    box(x,.069,z,w-.22,.012,l-.22,col);
    const face=new T.Mesh(new T.PlaneGeometry(w-.22,l-.22),new T.MeshStandardMaterial({color:col,map:makeWeave(motif,true),roughness:.98}));
    face.rotation.x=-Math.PI/2;face.position.set(x,.0752,z);face.receiveShadow=true;architecture.add(face);
    for(const s of [-1,1]){box(x,.079,z+s*(l/2-.2),w-.38,.012,.035,accent);box(x+s*(w/2-.2),.079,z,.035,.012,l-.38,accent);}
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
  floor(0,-8.58,32,6.88,'wood');floor(0,-3.87,32,2.7,'stone');
  floor(-10.05,2.52,11.9,10.1,'wood');floor(2.12,2.52,12.45,10.1,'tile');
  floor(12.15,2.52,7.72,10.1,'wood');floor(-13.15,-.98,5.68,3.14,'service',.026);
  floor(12.2,-.87,7.55,3.38,'service',.026);
  const runnerMap=makeWeave('kilim',true);runnerMap.repeat.set(17,1);
  const runner=new T.Mesh(new T.PlaneGeometry(31.4,1.08),new T.MeshStandardMaterial({map:runnerMap,color:'#8e725f',roughness:1}));
  runner.rotation.x=-Math.PI/2;runner.position.set(0,.0145,-3.85);runner.receiveShadow=true;architecture.add(runner);
  for(let i=0;i<9;i++)box(-16+i*4,1.42,-12.05,.22,2.84,.30,P.stone);
  for(const r of rooms){
    addSuiteArchitecture(architecture,r,{box,shape,wall,rug});
    wall(r.x-2,-5.15,r.x-1.36,-5.15,.75);wall(r.x-.06,-5.15,r.x+2,-5.15,.75);
    envelope.wallTop(r.x-1.36,-5.15,r.x-.06,-5.15,doorHead);
    envelope.wallTop(r.x+.96,-6.37,r.x+.96,-7.31,doorHead);
    // A bathroom at the side of each suite, with a low tiled divider and an open entry.
    const bathTone=suiteDesigns[r.id].plaster;
    floor(r.x+1.44,-7.18,1.05,3.75,'service',.026);
    wall(r.x+.96,-5.2,r.x+.96,-6.37,1.13,bathTone);
    wall(r.x+.96,-7.31,r.x+.96,-9.10,1.13,bathTone);
    // Retract the frosted leaf into its pocket, leaving the basin route open.
    box(r.x+.96,.64,-5.91,.065,1.25,.87,'#bdcfc3');
    box(r.x+.91,.69,-5.55,.048,.09,.13,P.brass);
    for(const z of [-7.29,-9.08])box(r.x+1.06,.56,z,.042,1.02,.04,'#a48f72');
    box(r.x+1.076,.88,-7.88,.055,.038,.56,P.brass);
    box(r.x+1.108,.72,-7.88,.045,.34,.42,'#eadfc9');
    box(r.x+1.134,.62,-7.88,.008,.017,.41,suiteDesigns[r.id].millwork);
    wall(r.x+.96,-9.10,r.x+1.98,-9.10,1.06,bathTone);
    box(r.x+1.08,.53,-5.03,.49,.34,.055,P.pine);
    box(r.x+1.08,.53,-4.995,.23,.045,.015,'#d4b676');
  }
  wall(16,-12,16,-5.15,1.18);
  for(const [a,b] of [[-16,-12.05],[-10.55,-.78],[.78,8.48],[10.04,16]])wall(a,-2.55,b,-2.55,.97);
  wall(-16,-5.15,-16,-1.94,1.4);wall(-16,-.49,-16,7.55,.72);wall(16,-5.15,16,7.55,.76);
  wall(-16,7.55,-.93,7.55,.43,P.ivory,[[-14.9,-12.3],[-10.2,-7.6],[-5.1,-2.55]]);
  wall(.93,7.55,16,7.55,.43,P.ivory,[[2.55,5.1],[7.6,10.2],[12.3,14.9]]);
  envelope.wallTop(-.93,7.55,.93,7.55,doorHead);
  envelope.wallTop(-16,-1.94,-16,-.49,doorHead);
  wall(-16,.58,-12.02,.58,1.06,'#bfd0ba');wall(-10.6,.58,-10.25,.58,1.06,'#bfd0ba');wall(-10.25,-2.55,-10.25,.58,1.2);
  for(const [a,b] of [[-12.05,-10.55],[-.78,.78],[8.48,10.04]])envelope.wallTop(a,-2.55,b,-2.55,doorHead);
  envelope.wallTop(-12.02,.58,-10.6,.58,doorHead);
  architecture.userData.writeMenu=fitDiningRoom(architecture,{box,post});
  wall(8.4,-2.55,8.4,.81,1.05);wall(8.4,.81,16,.81,1.1);
  for(const [a,b] of [[-2.5,2.9],[4.95,7.55]])wall(-4.1,a,-4.1,b,.57);
  rug(2.7,.66,4.23,2.42,'#5e7868','#c99e67');
  rug(10.4,4.5,7.65,4.85,'#a56c50','#e4bf91');
  // Entry threshold, bronze canopy columns, and pavement awning stripes.
  box(0,.045,7.92,2.5,.105,.74,'#d0b48a');rug(0,8.48,2.63,1.25,'#31564b','#c3aa77');
  for(const x of [-1.62,1.62]){post(x,1.19,8.90,.095,2.46,P.brass);post(x,.13,8.90,.20,.25,P.stone);}
  box(0,2.48,8.19,3.75,.15,1.75,P.pine);box(0,2.37,8.99,3.77,.13,.12,P.brass);
  for(let i=-3;i<=3;i++)box(i*.50,2.567,8.19,.17,.013,1.67,'#78927b');
  for(const [k,instances] of batches){
    const mat=new T.MeshStandardMaterial({color:0xffffff,roughness:.86});
    const mesh=new T.InstancedMesh(geo[k],mat,instances.length);mesh.castShadow=mesh.receiveShadow=true;
    instances.forEach(([matrix,c],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,c);});architecture.add(mesh);
  }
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
  add('fluted-palm-planter',-5.13,6.93,.75,1.33,.75);
  add('chafing-buffet-counter',-15.14,4.1,3,.94,.82,Math.PI/2);
  add('fluted-cocktail-bar-counter',-5.69,-.18,3.6,1.04,.83,-Math.PI/2);
  add('architectural-wine-cabinet',-7.23,-2.12,2.14,1.69,.59);
  for(const z of [-1.05,.02,.99])add('velvet-brass-bar-stool',-6.5,z,.47,.75,.47,Math.PI/2);
  add('cast-iron-gas-range',-13.07,-2.03,2.03,1,.77);
  add('stainless-prep-table-5254d2',-14.86,.25,1.04,1.08,.43,Math.PI);
  add('stainless-prep-table-5254d2',-12.52,.18,1.68,1.08,.48,Math.PI);
  add('espresso-machine-a2db84',-13.16,.18,.33,.31,.25,Math.PI,.888);
  add('coffee-grinder-6f962a',-12.93,.18,.12,.24,.17,Math.PI,.888);
  add('wire-shelving-rack-799aec',-13.83,.18,.90,1.42,.46,Math.PI);
  add('retro-refrigerator',-15.23,-2.03,.94,1.88,.83);
  add('curved-reception-desk',2.69,.78,3.79,1.10,.87);
  add('concierge-key-cabinet',3.52,-2.14,2.46,1.78,.48);
  add('brass-bellman-cart',5.87,1.36,1.1,1.75,.68,-.15);
  add('curved-velvet-sofa',12.38,4.36,2.95,1.02,1.12,-Math.PI/2);
  add('curved-velvet-sofa',8.60,4.36,2.95,1.02,1.12,Math.PI/2);
  add('travertine-coffee-table',10.49,4.34,1.52,.47,1.02,Math.PI/2);
  add('brass-arc-floor-lamp',14.06,3.75,.88,1.83,.73,-1.13);
  add('tufted-foot-bench',6.83,-1.72,1.54,.47,.54,.04);
  add('fluted-palm-planter',14.49,6.46,.88,1.58,.88);add('fluted-palm-planter',-2.79,6.47,.77,1.55,.77);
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
  return list;
}
