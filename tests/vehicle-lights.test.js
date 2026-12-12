import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Raycaster, Vector3 } from 'three';
import { loadModels, makeModel } from '../src/assets.js';
import { attachVehicleRig, updateVehicleRig, vehicleWidth } from '../src/living-props.js';
import { createSimulation } from '../src/sim.js';

test('each arriving vehicle keeps one pair of lamps on each end at any heading',async t=>{
  const sim=createSimulation(),fleet=new Map();
  for(let i=0;i<120;i++){
    for(const v of sim.snapshot({renderOnly:true}).vehicles)if(!fleet.has(v.model))fleet.set(v.model,v);
    sim.advance(.25);
  }
  assert.ok(fleet.size>=5 && fleet.has('executive-shuttle-minibus'));
  t.mock.method(globalThis,'fetch',async url=>new Response(await readFile(new URL('../public/'+url.slice(2),import.meta.url))));
  await loadModels([...fleet.keys()]);
  for(const [id,v] of fleet){
    let reference;
    for(const angle of [v.facing,.61,0]){
      const vehicle=makeModel(id,{width:vehicleWidth(id)});
      const body=vehicle.children[0];
      vehicle.rotation.y=angle;
      vehicle.position.set(v.x,-.125,v.z);
      attachVehicleRig(vehicle,id,null);
      vehicle.updateMatrixWorld(true);
      const rig=vehicle.userData.vehicleRig;
      updateVehicleRig(vehicle,0,false,1,false);
      const lamps=[];
      vehicle.traverseVisible(c=>{
        if(c.isMesh && c.material.isMeshBasicMaterial && c.geometry.type==='BoxGeometry')lamps.push(c);
      });
      const current=[...rig.cabDriver.position.toArray()];
      for(const lamp of lamps){
        const s=lamp.material===rig.headMat?1:-1;
        const lens=lamp.getWorldPosition(new Vector3());
        const out=new Vector3(0,0,s).transformDirection(vehicle.matrixWorld);
        const hit=new Raycaster(lens.clone().addScaledVector(out,.30),out.negate(),0,.60).intersectObject(body)[0];
        assert.ok(hit && hit.point.distanceTo(lens)<.016,id+' lamp detached at '+angle);
        const local=vehicle.worldToLocal(lens);
        assert.ok(s*local.z>1.5,id+' light on wrong end');
        current.push(...local.toArray().map(n=>n.toFixed(4)));
      }
      assert.equal(lamps.filter(m=>m.material===rig.headMat).length,2);
      assert.equal(lamps.length,4,'brake and tail light share one lens');
      reference??=current;
      assert.deepEqual(current,reference,id+' mounting changed with heading');
      const stopped=rig.tailMat.opacity;
      updateVehicleRig(vehicle,.10,true,1);
      assert.ok(stopped>rig.tailMat.opacity && rig.tailMat.opacity>0);
      for(const moving of [true,false]){
        updateVehicleRig(vehicle,moving?.1:0,moving,0,true);
        assert.ok(!rig.cabDriver.visible && !rig.nightGroup.visible);
        let lit=0;
        vehicle.traverseVisible(c=>{
          if(c.isMesh && c.material===rig.tailMat && c.material.visible && c.material.opacity>.5)lit++;
        });
        assert.equal(lit,moving?0:2,id+' daytime brake visibility');
      }
    }
  }
});
