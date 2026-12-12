import * as T from 'three';
import { rooms } from './layout.js';
import { suiteDesigns } from './suite-design.js';

export const receptionLights = [1.76,5.28].map(x => ({x,y:1.33,z:-2.345}));
export const suiteLight = room => ({x:room.x-suiteDesigns[room.id].side*1.70,y:2.01,z:-11.80});
export const suitePlaque = room => ({x:room.x+.26,y:1.29,z:-5.012});
export const hallLights = rooms.map(r=>({x:suitePlaque(r).x,y:1.835,z:-4.935}));

// The strips and the spill on the plaster share the room's light switch.
// Their housings stay visible when the guest turns in or leaves.
export function fitWallLights(group,{box}) {
  const lights = [...rooms.map(suiteLight),...receptionLights,...hallLights];
  const panel = new T.InstancedMesh(new T.BoxGeometry(.107,.329,.058),
    new T.MeshBasicMaterial({color:new T.Color(3.2,1.93,.85)}),lights.length);
  const size = 64, pixels = new Uint8Array(size*size*4);
  for (let i=0; i<size*size; i++) {
    const x=(i%size+.5)/size*2-1,y=(Math.floor(i/size)+.5)/size*2-1;
    const intensity=Math.max(0,1-x*x-y*y)**3;
    pixels.set([255,255,255,Math.round(255*intensity)],4*i);
  }
  const map=new T.DataTexture(pixels,size,size);
  map.magFilter=map.minFilter=T.LinearFilter;map.needsUpdate=true;
  const spill = new T.InstancedMesh(new T.PlaneGeometry(.82,1.21),
    new T.MeshBasicMaterial({map,color:'#ffaf51',transparent:true,blending:T.AdditiveBlending,
      opacity:.45,depthWrite:false}),lights.length);
  panel.name='Illuminated wall panels';spill.name='Reflected wall light';
  spill.raycast=()=>{};
  const matrices=lights.map(({x,y,z},i)=>{
    box(x,y,z-.068,.168,.435,.099,'#a7834e');
    box(x,y,z-.019,.123,.35,.048,'#ebd7af');
    for(const side of [-1,1]){
      box(x,y+side*.188,z-.002,.157,.048,.084,'#d4b676');
      box(x+side*.067,y,z-.002,.018,.351,.068,'#d4b676');
    }
    const emitter=new T.Matrix4().makeTranslation(x,y,z);
    const glow=new T.Matrix4().makeTranslation(x,y,z-(i<rooms.length?.132:.112));
    panel.setMatrixAt(i,emitter);spill.setMatrixAt(i,glow);
    return {emitter,glow,on:true};
  });
  group.add(panel,spill);
  const off=new T.Matrix4().makeScale(0,0,0);
  return ids=>{
    for(let i=0;i<rooms.length;i++){
      const entry=matrices[i],on=ids.has(rooms[i].id);
      if(on===entry.on)continue;
      entry.on=on;
      panel.setMatrixAt(i,on?entry.emitter:off);
      spill.setMatrixAt(i,on?entry.glow:off);
      panel.instanceMatrix.needsUpdate=spill.instanceMatrix.needsUpdate=true;
    }
  };
}
