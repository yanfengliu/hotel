import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { createHotelLighting } from '../src/world-lighting.js';
import { furnishings } from '../src/world-architecture.js';
import { rooms } from '../src/layout.js';

test('evening wall lights follow the actual suite occupants and housekeeper',t=>{
  const lighting=createHotelLighting(new Scene(),{});
  t.after(lighting.dispose);
  const stay={
    rooms:rooms.map((r,i)=>({...r,status:i===0?'cleaning':i===1?'ready':'occupied',guestId:r.id})),
    agents:rooms.slice(2,-1).map((r,i)=>({id:r.id,station:'room'+r.id+'Bed',pose:i===0?'sleep':'idle'})),
  };
  lighting.setTime(1280,stay);
  assert.deepEqual([...lighting.litRooms],['101','104','105','106','107']);
  stay.agents[0].pose='idle';
  lighting.setTime(1280,stay);
  assert.ok(lighting.litRooms.has('103'));
  lighting.setTime(490,stay);
  assert.deepEqual([...lighting.litRooms],rooms.map(r=>r.id));
});

test('morning and evening cast opposite shadows, with shorter shadows at noon and a cool night sky',t=>{
  const scene=new Scene(),lighting=createHotelLighting(scene,{});
  t.after(lighting.dispose);
  const sun=scene.getObjectByProperty('isDirectionalLight',true),sky=scene.getObjectByProperty('isHemisphereLight',true);
  function sample(minute){
    lighting.setTime(minute);
    assert.ok(scene.fog.color.equals(scene.background));
    return {position:sun.position.clone(),color:sun.color.clone(),power:sun.intensity,
      sky:sky.color.clone(),fill:sky.intensity,ground:sky.groundColor.clone()};
  }
  const dawn=sample(365),breakfast=sample(490),noon=sample(750),dinner=sample(1125),night=sample(1280);
  assert.ok(dawn.position.x<0 && breakfast.position.x<0 && dinner.position.x>0);
  assert.ok(noon.position.y>breakfast.position.y && breakfast.position.y>dawn.position.y);
  assert.ok(noon.position.y>2*dinner.position.y);
  assert.ok(dinner.color.r/dinner.color.b>noon.color.r/noon.color.b);
  assert.ok(night.color.b>night.color.r && night.sky.b>night.sky.r);
  assert.ok(noon.ground.r>noon.ground.b && noon.power>night.power && noon.fill>night.fill);
  assert.deepEqual(sample(490+1440),breakfast);
  assert.ok(scene.fog.near>90 && scene.fog.far>scene.fog.near);
});

test('every furnished nightstand has light in its shade and daylight turns off the evening fixtures',t=>{
  const scene=new Scene(),lighting=createHotelLighting(scene,{});
  t.after(lighting.dispose);
  lighting.setTime(1280);
  const points=[],shadowLights=[];
  scene.traverseVisible(o=>{if(o.isPointLight)points.push(o);if(o.isLight && o.castShadow)shadowLights.push(o);});
  assert.ok(points.length<=11);assert.equal(shadowLights.length,1);
  const bedside=furnishings().filter(p=>p.id==='fluted-nightstand-lamp');
  assert.equal(bedside.length,8);
  for(const prop of bedside){
    const lamp=points.find(o=>o.name==='Bedside '+prop.suite);
    assert.ok(lamp?.intensity>0 && lamp.distance<6);
    assert.ok(Math.abs(lamp.position.x-prop.x)<.04 && Math.abs(lamp.position.z-prop.z)<.05);
    assert.ok(lamp.position.y>.80 && lamp.position.y<prop.height);
  }
  lighting.setTime(750);
  assert.ok(points.every(lamp=>lamp.intensity===0));
  const visible=[];scene.traverseVisible(o=>{if(o.isPointLight)visible.push(o);});
  assert.equal(visible.length,0);
});
