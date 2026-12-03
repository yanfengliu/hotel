import assert from 'node:assert/strict';
import test from 'node:test';
import { Raycaster, Scene, Vector3 } from 'three';
import { rooms } from '../src/layout.js';
import { createArchitecture } from '../src/world-architecture.js';
import { makeGuestDoors } from '../src/world-doors.js';
import { createHotelLighting } from '../src/world-lighting.js';
import { suiteDesigns } from '../src/suite-design.js';

test('roofs, exterior walls and partitions enclose the cutaway while real openings transmit light',t=>{
  globalThis.document={createElement:()=>({getContext:()=>({})})};
  t.after(()=>{delete globalThis.document;});
  const scene=new Scene(),house=createArchitecture(scene),lighting=createHotelLighting(scene,{});
  t.after(lighting.dispose);
  const updateDoors=makeGuestDoors(house);house.updateMatrixWorld(true);
  const solar=scene.getObjectByName('Directional daylight');
  const envelope=house.getObjectByName('Cutaway roof and upper walls');
  const tops=house.getObjectByName('Cutaway door tops');
  for(const mesh of [envelope,tops]){
    assert.ok(mesh.visible && mesh.castShadow);assert.equal(mesh.material.colorWrite,false);
    assert.equal(mesh.material.depthWrite,false);
  }
  function hits(object,origin,direction,distance){
    return new Raycaster(new Vector3(...origin),new Vector3(...direction).normalize(),.001,distance)
      .intersectObject(object).filter(hit=>hit.object.castShadow);
  }
  const up=[0,1,0],roomsAndBaths=rooms.flatMap(r=>[[r.x,.15,-8.9],[r.x+1.45,.15,-6.1]]);
  const covered=[...roomsAndBaths,[3,.02,-3.8],[-13,.2,-1],[13,.2,-1],[0,.1,2],[-10,.1,3],[11,.1,4]];
  for(const p of covered)assert.ok(hits(envelope,p,up,4).length,'ceiling over '+p);
  for(const p of [[0,.1,10],[-19,.15,-2],[19,.15,1],[0,.15,-13],[21,.15,12]])
    assert.equal(hits(envelope,p,up,8).length,0,'open sky over '+p);
  for(const minute of [490,750,1125]){
    lighting.setTime(minute);
    const sun=solar.position.clone().normalize().toArray();
    for(const p of [[-13,.2,-9],[0,.2,-3.8],[12,.2,-.7]])
      assert.ok(hits(house,p,sun,45).length,'sheltered from sun at '+minute+' '+p);
  }
  assert.ok(hits(envelope,[-15.3,2,-8],[-1,.04,0],2).length,'low sun at west wall');
  assert.ok(hits(envelope,[-10.5,2,-8],[1,.04,0],2).length,'upper wall between suites');
  for(const room of rooms){
    const d=suiteDesigns[room.id],center=room.x+d.side*(d.window==='arched'?.64:.41);
    assert.equal(hits(house,[center+.19,1.88,-11.59],[0,0,-1],.9).length,0,room.id+' rear window');
    assert.ok(hits(house,[room.x+1.79,1.88,-11.59],[0,0,-1],.9).length,room.id+' solid rear wall');
  }
  assert.equal(hits(envelope,[-13.5,1.6,7.1],[0,0,1],1).length,0,'dining window');
  assert.ok(hits(envelope,[-11.4,1.6,7.1],[0,0,1],1).length,'pier beside dining window');
  assert.equal(hits(envelope,[0,1.7,7],[0,0,1],1).length,0,'front entrance');
  assert.ok(hits(envelope,[0,2.5,7],[0,0,1],1).length,'entrance lintel');
  const x=rooms[0].x-.72;
  assert.ok(hits(tops,[x,1.68,-4.75],[0,0,-1],.8).length,'closed guest door');
  updateDoors([{x,z:-5.15}],0,true);
  assert.equal(hits(tops,[x,1.68,-4.75],[0,0,-1],.8).length,0,'open guest door');
  assert.ok(hits(tops,[rooms[1].x-.72,1.68,-4.75],[0,0,-1],.8).length,'adjacent door stays shut');
});
