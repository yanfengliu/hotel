import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { actorPose, loadModels, makeInstancedProps, makeModel, poseModel, releaseModel } from './assets.js';
import { dishModels } from './dining-menu.js';
import { usedSettingDisplay } from './used-settings.js';
import { carriedLoad, carriedLoadOffset, kitchenDisplay } from './work-props.js';
import { actorElevation } from './actor-floor.js';
import { configureCameraControls, onCanvasTap } from './camera-controls.js';
import { rooms, tables } from './layout.js';
import { createArchitecture, furnishings } from './world-architecture.js';
import { suitePlaque } from './interior-lights.js';
import { makeGuestDoors } from './world-doors.js';
import { createHotelLighting } from './world-lighting.js';
import { createHotelFinish } from './hotel-finish.js';
import { softwareWebGL } from './render-profile.js';
import { attachVehicleRig, createLivingProps, updateVehicleRig } from './living-props.js';
import { landscapeUniforms } from './world-landscape.js';

const focus = {
  overview: { x:0,z:1.1,w:40.4,l:27.9,h:3.65,angle:.43,elevation:.68 },
  rooms: { x:0,z:-8.1,w:32.6,l:8.1,h:2.4,angle:.24,elevation:.79 },
  lobby: { x:2.8,z:3.2,w:12.4,l:11.1,h:2,angle:.43,elevation:.69 },
  restaurant: { x:-9.9,z:2.7,w:13.6,l:11.1,h:2.35,angle:.34,elevation:.72 },
  service: { x:-15.1,z:-1.9,w:12.7,l:8.2,h:2.1,angle:-.5,elevation:.77 },
  dock: {x:-18.75,z:-1.18,w:6.1,l:5.3,h:2.4,angle:.32,elevation:.65},
  pantry: {x:-13.48,z:-.85,w:6.2,l:4.4,h:2.0,angle:.88,elevation:.89},
  laundry: {x:11.6,z:-1.0,w:10,l:6.8,h:2,angle:.37,elevation:.76}
};
for(const table of tables)focus[table.id]={x:table.x,z:table.z,w:5.1,l:4.3,h:1.7,angle:-.81,elevation:.72};
for(const r of rooms) {
  focus['room'+r.id]={x:r.x,z:-7.8,w:5.8,l:9.15,h:2.2,angle:.30,elevation:.86};
}
const actorModels=['front-desk-receptionist','housekeeping-attendant','hotel-bellhop-porter','formal-dining-waiter','lounge-mixologist-bartender','artisan-chef','facility-maintenance-tech','summer-resort-vacationer','formal-evening-gala-guest','business-flyer','backpacker-traveller','luxury-first-class-guest','executive-shuttle-minibus','parcel-delivery-van'];
// Discrete shift jumps place guests and vehicles directly at their destination pose.
export function renderedHeading(current, target, seconds, snap) {
  if (snap) return target;
  if (seconds === 0) return current;
  const turn = Math.atan2(Math.sin(target-current), Math.cos(target-current));
  return current + turn * (1 - Math.exp(-14 * seconds));
}
const temp=new T.Vector3();
function lettering(scene, text, at, width, height, background='#344c3e', ink='#ffebba') {
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=96;
  const ctx=canvas.getContext('2d');ctx.fillStyle=background;ctx.fillRect(0,0,512,96);
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=ink;
  ctx.font='600 '+(text.length<5?60:52)+'px system-ui, sans-serif';ctx.fillText(text,256,49,485);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const p=new T.Mesh(new T.PlaneGeometry(width,height),new T.MeshStandardMaterial({map,roughness:.44,metalness:.14,emissive:'#4a3f29',emissiveIntensity:.32}));p.position.set(...at);scene.add(p);
}

// Pack all 8 suite door plaques into one shared atlas texture & merged geometry
// (8 draw calls & 8 canvas textures -> 1 draw call & 1 texture).
function roomPlaques(scene, list, width=.45, height=.23, background='#344c3e', ink='#ffebba') {
  const n=list.length, cellW=96, cellH=48;
  const canvas=document.createElement('canvas');canvas.width=cellW*n;canvas.height=cellH;
  const ctx=canvas.getContext('2d');ctx.fillStyle=background;ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=ink;ctx.font='600 30px system-ui, sans-serif';
  const pos=[], norm=[], uv=[], idx=[];
  const hw=width/2, hh=height/2;
  for(let i=0;i<n;i++){
    const {x:cx,y:cy,z:cz}=suitePlaque(list[i]);
    ctx.fillText(list[i].id,i*cellW+cellW/2,cellH/2+1,cellW-8);
    const u0=i/n, u1=(i+1)/n, b=i*4;
    pos.push(cx-hw,cy-hh,cz, cx+hw,cy-hh,cz, cx-hw,cy+hh,cz, cx+hw,cy+hh,cz);
    norm.push(0,0,1, 0,0,1, 0,0,1, 0,0,1);
    uv.push(u0,0, u1,0, u0,1, u1,1);
    idx.push(b,b+1,b+2, b+1,b+3,b+2);
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('normal',new T.Float32BufferAttribute(norm,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(idx);
  const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({map,roughness:.44,metalness:.14,emissive:'#4a3f29',emissiveIntensity:.32}));
  mesh.name='Suite door numbers';scene.add(mesh);
}

// Small or recessed interior furnishings sit beneath the cutaway roof and never
// cast exterior sun shadows; skipping their shadow-map passes saves >120K tris/frame.
const NO_CAST_SHADOW = new Set([
  'modern-bidet-toilet', 'double-marble-vanity', 'walk-in-rain-shower', 'freestanding-soaking-tub',
  'folding-luggage-rack', 'compact-minibar-fridge', 'fluted-nightstand-lamp', 'arched-floor-mirror',
  'tufted-foot-bench', 'commercial-front-load-washer', 'hotel-linen-trolley', 'rolling-laundry-hamper',
  'room-service-trolley', 'concierge-key-cabinet', 'architectural-wine-cabinet', 'brass-bellman-cart',
  'stainless-prep-table-5254d2', 'wire-shelving-rack-799aec', 'espresso-machine-a2db84', 'coffee-grinder-6f962a',
  'velvet-brass-bar-stool', 'fluted-palm-planter', 'travertine-coffee-table', 'modern-writing-desk',
  'slatted-bookcase', 'alcove-bookcase-83894d', 'open-wardrobe-closet', 'brass-arc-floor-lamp',
  'chafing-buffet-counter', 'fluted-cocktail-bar-counter', 'cast-iron-gas-range', 'retro-refrigerator',
  'bicycle-parking-rack-282058',
]);
const CUSTOM_STATIC_IDS = new Set([
  'curved-velvet-sofa', 'fluted-palm-planter',
  'panel-twin-bed', 'upholstered-king-bed', 'modern-canopy-bed',
  'wrought-iron-bistro-table', 'harbour-lamp-post-3d8032',
]);
const OPENING_ACTORS = [
  'front-desk-receptionist', 'housekeeping-attendant', 'hotel-bellhop-porter', 'formal-dining-waiter',
  'artisan-chef', 'facility-maintenance-tech', 'summer-resort-vacationer', 'formal-evening-gala-guest',
  'business-flyer', 'backpacker-traveller', 'luxury-first-class-guest',
  'executive-shuttle-minibus', 'parcel-delivery-van',
];

const OPENING_DISH_MODELS = [
  'side-plate', 'butter-croissant', 'berry-tart', 'chocolate-muffin',
  'breakfast-cup', 'orange-juice', 'silver-room-service-cloche',
];

function freezeStatic(obj) {
  obj.updateMatrixWorld(true);
  obj.traverse(c => { c.matrixAutoUpdate = false; });
}

export async function createWorld(canvas, {onSelect, onProgress, initialSnapshot} = {}) {
  const props = furnishings();
  const criticalIds = new Set([
    ...props.map(p => p.id), ...OPENING_DISH_MODELS, ...OPENING_ACTORS,
    'folded-linen-bundle', 'detachable-supply-crate',
    'spinner-suitcase-1a55f1', 'suitcase-6c392f', 'table-candle-lantern-a7b5af', 'city-bicycle-5b67d1',
  ]);
  const deferredIds = [
    ...dishModels,
    'lounge-mixologist-bartender', 'compact-hatchback-386417', 'city-taxi-eefa91', 'camp-dutch-oven-843dda',
  ].filter(id => !criticalIds.has(id));

  // Kick off network fetching & decompression BEFORE building architecture/lighting
  // so asset I/O overlaps with synchronous scene construction.
  const criticalLoad = loadModels(criticalIds, onProgress);

  const scene=new T.Scene();scene.background=new T.Color('#92a376');
  const renderer=new T.WebGLRenderer({canvas,alpha:false,powerPreference:'high-performance'});
  const finish=createHotelFinish(renderer);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1,1.5));
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=softwareWebGL(renderer)?T.BasicShadowMap:T.PCFShadowMap;
  renderer.shadowMap.autoUpdate=false;
  renderer.shadowMap.needsUpdate=true;
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.01;
  const lighting=createHotelLighting(scene,renderer);
  const architecture=createArchitecture(scene);
  roomPlaques(architecture,rooms);
  lettering(architecture,'JUNIPER  HOUSE',[0,2.453,9.073],3.40,.28);
  // Freeze static architectural geometry before adding animated doors so Three.js
  // skips per-frame matrix composition across ~90 stationary meshes.
  freezeStatic(architecture);
  architecture.matrixAutoUpdate = true;
  const updateDoors=makeGuestDoors(architecture);
  const camera=new T.OrthographicCamera(-20,20,15,-15,.05,240);
  const orbit=new OrbitControls(camera,canvas);
  const releaseControls=configureCameraControls(orbit,canvas);
  orbit.enableDamping=true;orbit.dampingFactor=.14;orbit.maxPolarAngle=Math.PI*.43;orbit.minPolarAngle=.18;
  orbit.minZoom=.52;orbit.maxZoom=6;orbit.panSpeed=.8;orbit.rotateSpeed=.56;orbit.zoomSpeed=.9;
  orbit.zoomToCursor=false;orbit.screenSpacePanning=false;
  orbit.maxTargetRadius=51;orbit.listenToKeyEvents(canvas);
  let needsRender=true;
  orbit.addEventListener('change',()=>{needsRender=true;});
  const sceneHost=canvas.parentElement;
  if(getComputedStyle(sceneHost).position==='static')sceneHost.style.position='relative';
  const overlay=document.createElement('div');overlay.className='world-annotations';
  overlay.setAttribute('aria-hidden','true');overlay.style.cssText='position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:1';
  sceneHost.append(overlay);let showLabels=true;
  const labelData=[
    ['Guest wing',-2.1,2.95,-12.1,'rooms'],
    ['Dining room',-14.66,1.23,1.08,'restaurant'],
    ['Reception',2.40,2.15,.8,'lobby'],
    ['Housekeeping',12.15,1.83,-1.95,'laundry']
  ];
  const labels=labelData.map(([name,x,y,z,zone])=>{
    const el=document.createElement('div');el.textContent=name;el.className='world-zone-label';
    overlay.append(el);return {el,p:new T.Vector3(x,y,z),zone};
  });
  const selection=new T.Mesh(new T.RingGeometry(.47,.55,40),new T.MeshBasicMaterial({color:'#e68841',side:T.DoubleSide,depthTest:true,depthWrite:false,transparent:true,opacity:.87}));
  selection.rotation.x=-Math.PI/2;selection.renderOrder=5;selection.visible=false;scene.add(selection);
  let chosen=null,lastSnapshot=null,view='overview',span=15,width=1,height=1,clock=0,lastMinute=null,closed=false;
  let previousView=null,tracking=null,trackingPosition=null;
  orbit.addEventListener('start',()=>{tracking=null;trackingPosition=null;});
  function viewSpec(id) {
    const spec=focus[id];
    return id==='overview' && width/height>2.0 ? {...spec,angle:.34,elevation:.59} : spec;
  }
  function fit(spec){
    // Consume the previous gesture's inertia before setting the new preset.
    // Otherwise the next animation frame pulls the camera away from Reset.
    orbit.enableDamping=false;orbit.update();orbit.enableDamping=true;
    const aspect=width/height, ca=Math.cos(spec.angle),sa=Math.sin(spec.angle),ce=Math.cos(spec.elevation),se=Math.sin(spec.elevation);
    orbit.target.set(spec.x,view==='overview'?0:spec.h*.36,spec.z);
    camera.position.set(spec.x+sa*ce*80,orbit.target.y+se*80,spec.z+ca*ce*80);
    camera.lookAt(orbit.target);orbit.update();
    const w=spec.w*Math.abs(ca)+spec.l*Math.abs(sa);
    const h=(spec.w*Math.abs(sa)+spec.l*Math.abs(ca))*se+spec.h*ce;
    span=Math.max(w/aspect,h)*.535;
    needsRender=true;camera.zoom=1;camera.left=-span*aspect;camera.right=span*aspect;camera.top=span;camera.bottom=-span;camera.updateProjectionMatrix();
  }
  function resize(){
    const rect=canvas.getBoundingClientRect();
    const w=Math.max(1,Math.round(rect.width)),h=Math.max(1,Math.round(rect.height));
    if(w===width && h===height)return;
    const hadSize=width>1;const zoom=camera.zoom;const wasWide=width/height>2.0;
    needsRender=true;width=w;height=h;renderer.setSize(w,h,false);
    if(!hadSize||previousView!==view||wasWide!==(w/h>2.0)){fit(viewSpec(view));}
    else{
      const aspect=w/h;
      const spec=viewSpec(view),sa=Math.abs(Math.sin(spec.angle)),ca=Math.abs(Math.cos(spec.angle));
      span=Math.max((spec.w*ca+spec.l*sa)/aspect,(spec.w*sa+spec.l*ca)*Math.sin(spec.elevation)+spec.h*Math.cos(spec.elevation))*.535;
      camera.left=-span*aspect;camera.right=span*aspect;camera.top=span;camera.bottom=-span;
      camera.zoom=zoom;camera.updateProjectionMatrix();
    }
    previousView=view;
  }
  function setView(id){if(!focus[id])return;tracking=null;trackingPosition=null;view=id;previousView=id;fit(viewSpec(id));}
  resize();setView('overview');
  // Begin parallel shader compilation of architecture/landscape while models finish downloading.
  const archCompile = typeof renderer.compileAsync === 'function'
    ? finish.compile(scene, camera).catch(() => {})
    : Promise.resolve();
  const loadedIds = new Set(criticalIds);
  await criticalLoad;
  if(closed)return;
  const streetLamps=[];
  const fixed=new T.Scene();
  const instancedGroups=[];
  const dynamicRefs={};
  const groupedProps=new Map();
  for(const p of props){
    if(!CUSTOM_STATIC_IDS.has(p.id) && !p.table){
      if(!groupedProps.has(p.id))groupedProps.set(p.id,[]);
      groupedProps.get(p.id).push(p);
    } else {
      const m=makeModel(p.id,p);m.position.set(p.x,p.y||.032,p.z);m.rotation.y=p.ry;
      if(NO_CAST_SHADOW.has(p.id))m.traverse(c=>{if(c.isMesh)c.castShadow=false;});
      fixed.add(m);
      if(p.id==='harbour-lamp-post-3d8032')streetLamps.push(m);
      freezeStatic(m);
    }
  }
  for(const [id,list] of groupedProps){
    const cast=!NO_CAST_SHADOW.has(id);
    if(list.length>=2){
      const g=makeInstancedProps(id,list,cast);
      instancedGroups.push(g);
      fixed.add(g);
      freezeStatic(g);
    } else {
      const p=list[0];
      const m=makeModel(p.id,p);m.position.set(p.x,p.y||.032,p.z);m.rotation.y=p.ry;
      if(!cast)m.traverse(c=>{if(c.isMesh)c.castShadow=false;});
      if(id==='brass-bellman-cart') {
        scene.add(m);
        dynamicRefs.bellmanCart=m;
      } else {
        fixed.add(m);
        freezeStatic(m);
      }
    }
  }
  finish.bake(fixed);
  scene.add(...fixed.children.slice());
  lighting.fitStreetLamps(streetLamps);
  const livingProps=createLivingProps(scene,makeModel,props,dynamicRefs);
  // Preload deferred afternoon/evening/traffic models after the opening frame paints
  // so they never contend with startup fetching or shader compilation.
  let deferredTimer = null, deferredStarted = false;
  function startDeferredLoad() {
    if (deferredStarted || !deferredIds.length || closed) return;
    deferredStarted = true;
    if (deferredTimer) { clearTimeout(deferredTimer); deferredTimer = null; }
    loadModels(deferredIds).then(()=>{
      if(closed)return;
      for(const id of deferredIds)loadedIds.add(id);
      renderer.shadowMap.needsUpdate=true;
      needsRender=true;
    }).catch(console.error);
  }
  const people=new Map(),cars=new Map(), pending=new Map(), failures=new Map();
  const updateKitchen=kitchenDisplay(scene);
  const updateUsedSettings=usedSettingDisplay(scene,makeModel);
  function ensure(id){
    if(loadedIds.has(id))return true;
    if(!pending.has(id)&&!failures.has(id)){
      pending.set(id,loadModels([id]).then(()=>{loadedIds.add(id);pending.delete(id);needsRender=true;renderer.shadowMap.needsUpdate=true;}).catch(e=>{pending.delete(id);failures.set(id,e);console.error(e);}));
    }
    return false;
  }
  const seen = new Set();
  const orderById = new Map();
  function drawAgents(items,meshes,vehicle,dt,snap,nightFactor=0,orders=null){
    seen.clear();
    for(const a of items){
      if(!a.model||!ensure(a.model))continue;
      seen.add(a.id);let obj=meshes.get(a.id);
      if(obj && obj.userData.sourceId!==a.model){releaseModel(obj);meshes.delete(a.id);obj=null;}
      if(!obj){
        const size=vehicle?{width:a.model==='parcel-delivery-van'?2.02:a.model==='executive-shuttle-minibus'?1.96:a.model==='compact-hatchback-386417'?1.82:a.model==='city-taxi-eefa91'?1.80:1.66}:{height:1.66+(String(a.id).length%4)*.023};
        obj=makeModel(a.model,size);obj.userData.sourceId=a.model;meshes.set(a.id,obj);scene.add(obj);
        obj.userData.phase=String(a.id).split('').reduce((n,c)=>n+c.charCodeAt(0),0)%27;
        obj.userData.lastX=a.x;obj.userData.lastZ=a.z;obj.rotation.y=a.facing||0;
        if(vehicle)attachVehicleRig(obj,a.model,livingProps.discTex);
      }
      obj.position.set(a.x,vehicle?-.125:actorElevation(a),a.z);
      const desired=a.pose==='sleep'?0:(a.facing||0);
      obj.rotation.y=renderedHeading(obj.rotation.y,desired,dt,snap);
      const moved=Math.hypot(a.x-obj.userData.lastX,a.z-obj.userData.lastZ);
      if(vehicle){
        updateVehicleRig(obj,moved,a.moving,nightFactor,Boolean(a.driver?.onFoot));
      } else {
        obj.userData.phase+=Math.min(4,moved)*.74;
        const pose=actorPose(a);
        const order=a.ticket ? orders?.get(a.ticket) : null;
        const context=a.role==='Server' && order ? {...a,serviceOrder:order}
          : a.role==='Chef' && order ? {...a,passPlace:order.passPlace} : a;
        poseModel(obj,pose,a.moving?obj.userData.phase:clock,context,snap?undefined:clock);
        livingProps.syncAgentLuggage(obj,a);
        const load=carriedLoad(a,order);
        const payload=obj.userData.payload;
        if(payload && (!load || payload.name!==load.id || payload.userData.width!==load.width)){
          payload.removeFromParent();obj.userData.payload=null;
        }
        if(load && !obj.userData.payload && ensure(load.id)){
          const model=makeModel(load.id,{width:load.width});model.userData.width=load.width;
          model.traverse(c=>{if(c.isMesh)c.castShadow=false;});
          obj.add(model);obj.userData.payload=model;
        }
        if(obj.userData.payload){
          const bob = a.moving ? Math.abs(Math.sin(obj.userData.phase * Math.PI)) * 0.018 : 0;
          const off = carriedLoadOffset(a, bob);
          obj.userData.payload.position.set(0, off.y, off.z);
        }
      }
      obj.userData.lastX=a.x;obj.userData.lastZ=a.z;
    }
    for(const [id,m] of meshes)if(!seen.has(id)){releaseModel(m);meshes.delete(id);}
  }
  function setSelection(hit){
    chosen=hit;selection.visible=false;needsRender=true;
    if(hit?.id!==tracking){tracking=null;trackingPosition=null;}
  }
  function trackPerson(id){
    if(id!==tracking && !people.has(id))fit(viewSpec(view));
    tracking=id;trackingPosition=null;needsRender=true;
  }
  function moveWithPerson(s) {
    if(!tracking)return;
    const subject=s.agents.find(a=>a.id===tracking || a.localId===tracking)??s.vehicles.find(v=>v.driver?.id===tracking);
    if(!subject){if(trackingPosition)fit(viewSpec(view));trackingPosition=null;return;}
    if(!trackingPosition){
      fit({x:subject.x,z:subject.z,w:8.2,l:6.8,h:2.1,angle:.42,elevation:.70});
    }else{
      const dx=subject.x-trackingPosition.x,dz=subject.z-trackingPosition.z;
      orbit.target.x+=dx;orbit.target.z+=dz;camera.position.x+=dx;camera.position.z+=dz;orbit.update();
    }
    trackingPosition={x:subject.x,z:subject.z};
  }
  function syncScene(snapshot,dtSeconds=1/60){
    const snapMotion=!lastSnapshot || (dtSeconds===0 && snapshot?.minute!==lastMinute);
    lastSnapshot=snapshot;
    const dt=Number.isFinite(dtSeconds)?Math.max(0,Math.min(dtSeconds,.2)):0;
    if(snapshot){
      moveWithPerson(snapshot);
      if(snapMotion)clock=snapshot.minute*12;
      else if(lastMinute!==snapshot.minute)clock+=dt;
      if(snapshot.minute>=600 && !deferredStarted)startDeferredLoad();
      landscapeUniforms.uTime.value=clock;
      const doorSeconds=snapMotion?0:Math.max(0,(snapshot.minute-lastMinute)*60);
      lastMinute=snapshot.minute;
      lighting.setTime(snapshot.minute,snapshot);
      architecture.userData.lightRooms(lighting.litRooms);
      const nightFactor=lighting.eveningFactor?.()??0;
      orderById.clear();
      for(const o of snapshot.service?.orders||[])orderById.set(o.id,o);
      drawAgents(snapshot.agents||[],people,false,dt,snapMotion,nightFactor,orderById);
      drawAgents(snapshot.vehicles||[],cars,true,dt,snapMotion,nightFactor);
      updateKitchen(snapshot);
      updateUsedSettings(snapshot.service.usedSettings);
      updateDoors(snapshot.agents||[],doorSeconds,snapMotion);
      livingProps.update(snapshot,clock,nightFactor,people);
      architecture.userData.writeMenu(snapshot.service.period);
      const chosenId=chosen?.type==='agent' && (snapshot.agents.find(a=>a.localId===chosen.id)?.id??chosen.id);
      if(chosenId && people.has(chosenId)){
        const p=people.get(chosenId).position;selection.position.set(p.x,.09,p.z);selection.scale.setScalar(1);selection.visible=true;
      }else if(chosen?.type==='agent' && snapshot.vehicles?.some(v=>v.driver?.id===chosen.id)){
        const v=snapshot.vehicles.find(v=>v.driver?.id===chosen.id);
        selection.position.set(v.x,.06,v.z);selection.scale.setScalar(2.5);selection.visible=true;
      }else if(chosen?.type==='room'){
        const r=rooms.find(r=>r.id===chosen.id);if(r){selection.position.set(r.x+.07,.11,-7.42);selection.scale.setScalar(1.15);selection.visible=true;}
      }else selection.visible=false;
    }
  }
  function update(snapshot,dtSeconds=1/60){
    if(closed)return;
    resize();
    orbit.update();
    // While paused the same immutable snapshot is submitted on every frame.
    // Orbit damping, late assets, resizes and view controls explicitly invalidate it.
    if(!needsRender && snapshot===lastSnapshot && dtSeconds===0)return;
    needsRender=false;
    // While orbiting a paused hotel only the eye moves. Light-space depth
    // stays valid until another snapshot, a model load or a resumed frame.
    if(snapshot!==lastSnapshot || dtSeconds>0)renderer.shadowMap.needsUpdate=true;
    syncScene(snapshot,dtSeconds);
    if(showLabels){
      for(const {el,p,zone}of labels){
        const allowed=view==='overview'||zone===view;
        if(!allowed){el.style.display='none';continue;}
        const s=temp.copy(p).project(camera);
        el.style.display=Math.abs(s.x)>.94 || Math.abs(s.y)>.92?'none':'';
        el.style.transform='translate('+((s.x+1)*width/2).toFixed(1)+'px,'+((1-s.y)*height/2).toFixed(1)+'px) translate(-50%,-100%)';
      }
    }
    finish.render(scene,camera,1-lighting.eveningFactor());
  }
  if(initialSnapshot){
    syncScene(initialSnapshot,0);
    needsRender=true;
  }
  // Compile all static prop, character, and vehicle shaders in parallel via
  // KHR_parallel_shader_compile before the first draw call.
  if(typeof renderer.compileAsync === 'function'){
    await Promise.all([archCompile, finish.compile(scene, camera).catch(()=>{})]);
  } else {
    await archCompile;
  }
  if(closed)return;
  if(deferredIds.length && !deferredStarted){
    deferredTimer = setTimeout(startDeferredLoad, 250);
  }
  const ray=new T.Raycaster(),ground=new T.Plane(new T.Vector3(0,1,0),0);
  const releaseTap=onCanvasTap(canvas,e=>{
    const r=canvas.getBoundingClientRect();const px=e.clientX-r.left,py=e.clientY-r.top;
    let hit=null,best=Infinity;
    for(const a of lastSnapshot?.agents||[]){
      const s=temp.set(a.x,(a.y||0)+.88,a.z).project(camera);const dist=Math.hypot((s.x+1)*width/2-px,(1-s.y)*height/2-py);
      const radius=Math.max(8,Math.min(24,height*.73/(span*2)*camera.zoom));
      if(dist<radius&&dist<best){best=dist;hit={type:'agent',id:a.localId??a.id};}
    }
    if(!hit)for(const v of lastSnapshot?.vehicles||[]){
      if(!v.driver)continue;
      const screen=temp.set(v.x,.72,v.z).project(camera);
      const dist=Math.hypot((screen.x+1)*width/2-px,(1-screen.y)*height/2-py);
      if(dist<Math.max(10,height*.96/(span*2)*camera.zoom) && dist<best){
        best=dist;hit={type:'agent',id:v.driver.id};
      }
    }
    if(!hit){
      ray.setFromCamera({x:px/width*2-1,y:1-py/height*2},camera);
      const p=ray.ray.intersectPlane(ground,temp);const i=p?Math.floor((p.x+16)/4):-1;
      if(p&&p.z>=-12&&p.z<=-5.14&&rooms[i])hit={type:'room',id:rooms[i].id};
    }
    setSelection(hit);onSelect?.(hit);
  });
  const observer=new ResizeObserver(()=>{if(!closed)update(lastSnapshot,0);});observer.observe(canvas);
  return {update,setView,setSelection,trackPerson,resize,
    zoom(factor){if(Number.isFinite(factor)&&factor>0){needsRender=true;camera.zoom=T.MathUtils.clamp(camera.zoom*factor,.52,6);camera.updateProjectionMatrix();}},
    setLabels(on){needsRender=true;showLabels=!!on;overlay.style.visibility=on?'visible':'hidden';},
    get view(){return view;},
    dispose(){
      if(deferredTimer)clearTimeout(deferredTimer);
      for(const actor of people.values())releaseModel(actor);
      for(const car of cars.values())releaseModel(car);
      for(const g of instancedGroups)g.traverse(c=>{if(c.isInstancedMesh)c.dispose();});
      livingProps.dispose();
      closed=true;observer.disconnect();releaseTap();releaseControls();orbit.dispose();overlay.remove();
      architecture.traverse(o=>{
        if(o.isMesh){
          if(o.isInstancedMesh)o.dispose();
          o.geometry.dispose();
          if(o.material.map && !o.material.map.userData?.cached)o.material.map.dispose();
          if(o.material.bumpMap && !o.material.bumpMap.userData?.cached)o.material.bumpMap.dispose();
          if(o.material.roughnessMap && !o.material.roughnessMap.userData?.cached)o.material.roughnessMap.dispose();
          o.material.dispose();
        }
      });
      selection.geometry.dispose();selection.material.dispose();
      finish.dispose();lighting.dispose();renderer.dispose();scene.clear();
    }
  };
}
