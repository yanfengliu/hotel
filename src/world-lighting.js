import * as T from 'three';
import { rooms } from './layout.js';

export function createHotelLighting(scene,renderer,backdrop) {
  const sky=new T.HemisphereLight('#e8f1ff','#a19c83',1.38);
  const sunlight=new T.DirectionalLight('#fff0ce',2.5);
  sunlight.position.set(-24,44,23);
  sunlight.castShadow=true;
  sunlight.shadow.mapSize.set(2048,2048);
  Object.assign(sunlight.shadow.camera,{left:-32,right:32,top:30,bottom:-30,near:.2,far:120});
  sunlight.shadow.bias=-.0002;
  sunlight.shadow.normalBias=.025;
  sunlight.shadow.radius=2.2;
  scene.add(sky,sunlight);

  const fixtures=[];
  function light(x,y,z,power,range,color='#ffd092') {
    const lamp=new T.PointLight(color,0,range,2);
    lamp.position.set(x,y,z);
    scene.add(lamp);
    fixtures.push({lamp,power});
  }
  for(const x of [-12,-4,4,12]) light(x,3.65,-8.25,26,11.5);
  light(-11.6,3.9,3,48,13);
  light(1.9,4,2.2,49,13.5);
  light(10.4,3.9,4.1,35,11);
  light(0,2.35,8.4,8,6);
  for(const x of [-15,5.5,15]) light(x,2.74,10.35,8,6,'#ffbd6f');

  const c=document.createElement('canvas');
  c.width=c.height=64;
  const ctx=c.getContext('2d');
  const halo=ctx.createRadialGradient(32,32,0,32,32,32);
  halo.addColorStop(0,'rgba(255,237,186,1)');
  halo.addColorStop(.14,'rgba(255,218,131,.90)');
  halo.addColorStop(.38,'rgba(255,194,104,.32)');
  halo.addColorStop(1,'rgba(255,146,66,0)');
  ctx.fillStyle=halo;ctx.fillRect(0,0,64,64);
  const map=new T.CanvasTexture(c);
  const glow=new T.SpriteMaterial({map,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false});
  const glows=[];
  function bulb(x,y,z,size) {
    const s=new T.Sprite(glow);
    s.position.set(x,y,z);s.scale.set(size,size,1);glows.push(s);scene.add(s);
  }
  for(const x of [-15,5.5,15])bulb(x,2.84,10.35,1.32);
  for(const r of rooms)bulb(r.x-1.68,.77,-10.58,.74);
  const daylightColor = new T.Color('#e8f1ff'), nightSky = new T.Color('#7398c3');
  const warmGround = new T.Color('#a19c83'), nightGround = new T.Color('#5d6379');
  const dayBackdrop = new T.Color('#e2ded2'), nightBackdrop = new T.Color('#8999b2');
  const daySun = new T.Color('#fff0ce'), nightSun = new T.Color('#90b6ef');
  let previous=null;
  function setTime(minute) {
    if(minute===previous)return;
    previous=minute;
    const hour=T.MathUtils.euclideanModulo(minute,1440)/60;
    const angle=(hour-5.65)*Math.PI/13.8;
    const height=Math.sin(angle);
    const day=T.MathUtils.smoothstep(height,-.10,.21);
    const midday=Math.max(0,height);
    sunlight.intensity=.29+day*(.85+1.58*midday);
    sunlight.color.copy(nightSun).lerp(daySun,day);
    sky.intensity=.45+day*.68+midday*.32;
    sky.color.copy(nightSky).lerp(daylightColor,day);
    sky.groundColor.copy(nightGround).lerp(warmGround,day);
    backdrop.material.color.copy(nightBackdrop).lerp(dayBackdrop,day);
    renderer.toneMappingExposure=.99+.055*midday;
    const lamps=1-T.MathUtils.smoothstep(height,.015,.29);
    for(const {lamp,power} of fixtures){lamp.intensity=power*lamps;lamp.visible=lamps>.01;}
    glow.opacity=lamps*.88;
    for(const s of glows)s.visible=lamps>.01;
  }
  setTime(490);
  return {setTime,dispose(){map.dispose();glow.dispose();sunlight.shadow.dispose();}};
}
