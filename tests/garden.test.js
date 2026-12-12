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

test('broadleaf crowns filter sun through leafy sprays while trunks stay solid',()=>{
  const group=new T.Group();
  createLandscape(group);
  for(const species of ['oak','birch','maple']){
    const tree=group.getObjectByName('Grounds · '+species);
    const {uv,position}=tree.geometry.attributes;
    const {map,alphaTest}=tree.material;
    const {data,width,height}=map.image;
    assert.ok(tree.castShadow && alphaTest>0 && alphaTest<1);
    let twigs=0,leafArea=0;
    for(let i=0;i<position.count;i+=3){
      const span=Math.abs(uv.getX(i)-uv.getX(i+2));
      if(span>.5)leafArea++;
      if(position.getY(i)<.12){
        const x=Math.floor(uv.getX(i)*width),y=Math.floor(uv.getY(i)*height);
        assert.equal(data[4*(x+y*width)+3],255,species+' trunk samples an opaque texel');
        twigs++;
      }
    }
    const coverage=data.filter((value,i)=>i%4===3&&value>alphaTest*255).length/(width*height);
    assert.ok(twigs>0 && leafArea>100,species+' needs bark and leafy tips');
    assert.ok(coverage>.2 && coverage<.65,species+' foliage must have both leaves and openings');
  }
});
