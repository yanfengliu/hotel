import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import {createLandscape} from '../src/world-landscape.js';

test('the creek has continuous water, front-facing banks and an unbroken gravel walk',()=>{
  const group=new T.Group();
  createLandscape(group);
  const near=group.getObjectByName('Hotel meadow and near bank');
  const far=group.getObjectByName('Far wooded bank');
  const water=group.getObjectByName('Creek pools and shallows');
  const walks=group.children.filter(o=>o.name==='Gravel creek walk');
  const up=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
  for(const mesh of [near,far,water,...walks]){
    const {geometry:g}=mesh,positions=g.getAttribute('position');
    for(let i=0;i<g.index.count;i+=3){
      a.fromBufferAttribute(positions,g.index.getX(i));
      b.fromBufferAttribute(positions,g.index.getX(i+1));
      c.fromBufferAttribute(positions,g.index.getX(i+2));
      assert.ok(up.crossVectors(b.sub(a),c.sub(a)).y>0,mesh.name+' folds back or loses a top face');
    }
  }
  // At each river cross-section the bed overlaps the water by a small margin.
  // A space between separate strips shows the background through the shoreline.
  const edges=mesh=>{
    const p=mesh.geometry.getAttribute('position'),columns=new Map();
    for(let i=0;i<p.count;i++){
      const x=p.getX(i);let v=columns.get(x);
      if(!v){v={near:-Infinity,far:Infinity};columns.set(x,v);}
      v.near=Math.max(v.near,p.getZ(i));v.far=Math.min(v.far,p.getZ(i));
    }
    return columns;
  };
  const nearBank=edges(near),farBank=edges(far);
  for(const [x,w] of edges(water)){
    assert.ok(nearBank.get(x).far<=w.near && farBank.get(x).near>=w.far,'open shoreline at x='+x);
    assert.ok(farBank.get(x).near<nearBank.get(x).far,'banks obscure the pool at x='+x);
  }
});
