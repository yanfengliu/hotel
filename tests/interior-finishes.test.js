import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { Group, Matrix4, Vector3 } from 'three';
import { loadModels, makeModel } from '../src/assets.js';
import { makeFloorPbr } from '../src/interior-materials.js';
import { fitWallLights, hallLights, receptionLights, suiteLight, suitePlaque } from '../src/interior-lights.js';
import { rooms } from '../src/layout.js';

test('polished marble and parquet use matched color, relief and roughness at every joint',()=>{
  for(const kind of ['wood','tile']){
    const finish=makeFloorPbr(kind), {map,bumpMap,roughnessMap}=finish;
    assert.equal(finish,makeFloorPbr(kind));
    assert.equal(map.image.width,bumpMap.image.width);
    assert.equal(map.image.width,roughnessMap.image.width);
    const albedo=map.image.data, relief=bumpMap.image.data, polish=roughnessMap.image.data;
    let dark=0,light=0,seams=0;
    for(let k=0;k<albedo.length;k+=4){
      if(relief[k]<130){
        seams++;
        assert.ok(polish[k+1]>155);
      }
      if(albedo[k]<48)dark++;
      if(albedo[k]>185)light++;
    }
    assert.ok(seams>0 && seams<map.image.width**2*.12,kind);
    if(kind==='tile')assert.ok(dark>1000 && light>dark,'dark inlays in a field of white marble');
  }
});

test('each suite switch controls its diffuser and spill while reception and room numbers stay lit',()=>{
  const group=new Group(), switchLights=fitWallLights(group,{box:()=>{}});
  assert.equal(group.children.length,2);
  assert.equal(hallLights.length,rooms.length);
  for(const [i,room] of rooms.entries()){
    const plaque=suitePlaque(room),fixture=hallLights[i];
    assert.equal(fixture.x,plaque.x);
    assert.ok(fixture.y>plaque.y+.35 && fixture.y<2.1 && fixture.z>plaque.z);
  }
  const check=new Matrix4(), point=new Vector3();
  for(const room of rooms){
    switchLights(new Set([room.id]));
    for(const mesh of group.children){
      assert.equal(mesh.count,rooms.length+receptionLights.length+hallLights.length);
      const lights=[...rooms.map(suiteLight),...receptionLights,...hallLights];
      for(const [i,light] of lights.entries()){
        mesh.getMatrixAt(i,check);
        if(i<rooms.length && rooms[i]!==room)assert.equal(check.determinant(),0);
        else {
          assert.ok(check.determinant()>0);
          point.setFromMatrixPosition(check);
          assert.ok(Math.abs(point.x-light.x)<.001 && Math.abs(point.y-light.y)<.001);
        }
      }
    }
  }
});

test('the lobby retains complete, shared material assignments on the loaded catalog furniture',async t=>{
  t.mock.method(globalThis,'fetch',async path=>new Response(await readFile(new URL('../public/'+path.slice(2),import.meta.url))));
  const ids=['curved-reception-desk','curved-velvet-sofa','fluted-palm-planter'];
  await loadModels(ids);
  for(const id of ids){
    const mesh=makeModel(id).getObjectByProperty('isMesh',true);
    const {geometry,material}=mesh, {uv,position}=geometry.attributes;
    assert.equal(geometry,makeModel(id).getObjectByProperty('isMesh',true).geometry);
    assert.equal(uv.count,position.count);
    const response=material.metalnessMap.image, metals=new Set();
    for(let i=0;i<uv.count;i++){
      const u=uv.getX(i);
      assert.ok(u>0 && u<1);
      metals.add(response.data[Math.floor(u*response.width)*4+2]);
    }
    assert.ok(Math.max(...metals)>160 && Math.min(...metals)<40,id);
  }
});
