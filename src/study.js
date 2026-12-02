import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { actorPose, loadModels, makeModel, poseModel } from './assets.js';
import { actorElevation } from './actor-floor.js';
import { configureCameraControls } from './camera-controls.js';
import { furnishings } from './world-architecture.js';
import { stations } from './layout.js';
import { loungeReplay, clock, seats, START, END } from './lounge-replay.js';

const id=name=>document.getElementById(name);
const minutesPerSecond=2;
async function open(){
  const {frames,history}=loungeReplay();
  const props=furnishings().filter(p=>['curved-velvet-sofa','travertine-coffee-table'].includes(p.id)||p.id==='fluted-palm-planter'&&p.x>10);
  const models=new Set([...props.map(p=>p.id),...frames.flatMap(f=>f.people.map(a=>a.model))]);await loadModels(models);
  const wrap=id('study-wrap');
  const scene=new T.Scene();scene.background=new T.Color('#e2ded2');
  const renderer=new T.WebGLRenderer({canvas:id('study-world'),antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;renderer.toneMapping=T.ACESFilmicToneMapping;
  scene.add(new T.HemisphereLight('#e9f0ff','#b2a18b',1.6));
  const sun=new T.DirectionalLight('#fff2cd',2.6);sun.position.set(5,13,12);sun.target.position.set(10,0,4);
  sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.normalBias=.018;scene.add(sun,sun.target);
  function slab(x,y,z,w,h,d,color){
    const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color,roughness:.92}));
    m.receiveShadow=true;m.position.set(x,y,z);scene.add(m);
  }
  slab(10.5,-.49,4.9,100,.13,100,'#d3d0c2');
  slab(10.5,-.146,4.85,9,.32,6.35,'#b09a7c');
  slab(10.4,.035,4.5,7.65,.035,4.85,'#ab875e');
  slab(10.4,.055,4.5,7.57,.02,4.77,'#e4bf91');
  slab(10.4,.069,4.5,7.43,.012,4.63,'#a56c50');
  for(const p of props){const obj=makeModel(p.id,p);obj.position.set(p.x,.032,p.z);obj.rotation.y=p.ry;scene.add(obj);}
  const camera=new T.OrthographicCamera(-5,5,4,-4,.05,90);camera.position.set(13.5,6.9,15.5);
  const orbit=new OrbitControls(camera,renderer.domElement);orbit.target.set(10.45,.48,4.6);orbit.enableDamping=true;orbit.cursor.copy(orbit.target);orbit.maxTargetRadius=5;
  configureCameraControls(orbit,renderer.domElement);
  orbit.maxPolarAngle=Math.PI*.47;orbit.minPolarAngle=.2;orbit.minZoom=.7;orbit.maxZoom=1.8;orbit.update();
  const actors=new Map(),n=frames.length;
  let position=668,playing=false,stamp='',last=performance.now();
  function play(v){
    playing=v;
    id('study-play').textContent=v?'Pause replay':'Play replay';
    id('study-play').setAttribute('aria-pressed',String(v));
  }
  id('study-play').onclick=()=>{if(position>=END)position=START;play(!playing);};
  id('study-reset').onclick=()=>{position=START;play(false);draw();};
  id('scrub').oninput=e=>{position=Number(e.target.value);play(false);draw();};
  function draw(){
    const tick=Math.max(0,Math.min(n-1,(position-START)*10)),i=Math.floor(tick);
    const frame=frames[i],after=frames[Math.min(n-1,i+1)],seen=new Set();
    for(const person of frame.people){
      const next=after.people.find(a=>a.id===person.id);
      let obj=actors.get(person.id);
      if(!obj){obj=makeModel(person.model,{height:1.72});scene.add(obj);actors.set(person.id,obj);}
      const frac=tick-i,x=person.x+(next?next.x-person.x:0)*frac,z=person.z+(next?next.z-person.z:0)*frac;
      obj.position.set(x,actorElevation({...person,x,z}),z);
      obj.rotation.y=person.facing;
      const poseTime=person.moving?position*8:(position-START)/minutesPerSecond;
      poseModel(obj,actorPose(person),poseTime,person);obj.visible=true;seen.add(person.id);
    }
    for(const [key,obj] of actors)if(!seen.has(key))obj.visible=false;
    id('study-clock').textContent=clock(position);id('scrub').value=position;
    id('scrub').setAttribute('aria-valuetext',clock(position));
    const newStamp=JSON.stringify(frame.register)+frame.historyEnd;
    if(stamp!==newStamp){
      stamp=newStamp;
      id('study-seats').replaceChildren(...frame.register.map((people,index)=>{
        const row=document.createElement('div');row.className='study-seat';
        const badge=document.createElement('b');badge.textContent='AB'[index];
        const who=document.createElement('strong');who.textContent=people.map(p=>p.name).join(', ')||'Available';
        const state=document.createElement('small');state.textContent=people.map(p=>p.state).join(', ')||'Open for the next reader';
        row.append(badge,who,state);return row;
      }));
      id('handoffs').replaceChildren(...history.slice(Math.max(0,frame.historyEnd-5),frame.historyEnd).reverse().map(h=>{
        const row=document.createElement('li');row.textContent=clock(h.minute)+' · '+('AB'[h.seat])+' · '+h.text;return row;
      }));
      id('exclusive').textContent=frame.register.some(a=>a.length>1)?'Conflict · more than one guest holds a seat.':'Each seat has at most one claimant.';
    }
    const w=wrap.clientWidth,h=wrap.clientHeight,aspect=w/h,span=Math.max(3,5.35/aspect);
    if(renderer.domElement.width!==Math.floor(w*renderer.getPixelRatio())||renderer.domElement.height!==Math.floor(h*renderer.getPixelRatio()))renderer.setSize(w,h,false);
    camera.left=-span*aspect;camera.right=span*aspect;camera.top=span;camera.bottom=-span;camera.updateProjectionMatrix();orbit.update();
    seats.forEach((name,index)=>{
      const seat=stations[name],p=new T.Vector3(seat.x,1.88,seat.z).project(camera);
      const marker=id('marker-'+('ab'[index]));marker.style.left=((p.x+1)*50)+'%';marker.style.top=((1-p.y)*50)+'%';
    });
    renderer.render(scene,camera);
  }
  draw();id('study-loading').hidden=true;window.__studyReady=true;
  function frame(now){if(playing&&!document.hidden){position=Math.min(END,position+Math.max(0,Math.min((now-last)/1000,.3))*minutesPerSecond);if(position>=END)play(false);}
    last=now;draw();requestAnimationFrame(frame);}
  requestAnimationFrame(frame);
}
open().catch(error=>{id('study-loading').textContent='The lounge could not open. Check WebGL and reload.';console.error(error);});
