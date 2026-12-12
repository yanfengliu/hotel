import * as T from 'three';
import { makeWeave, makeFloorTexture } from './interior-materials.js';

// Keep the iron bases and paired chairs. Two stone-faced timber tops and two
// hemmed linen toppers give the four settings their own character.
const finishes={
  table1:{wood:'#c39d77',linen:'#f5efdc',pattern:'ticking'},
  table2:{wood:'#e5bd91'},
  table3:{wood:'#f5f1e5'},
  table4:{wood:'#ab7b57',linen:'#e4dcc7',pattern:'check'},
};
const templates=new Map();
function topper(d) {
  const group=new T.Group();
  const timber=new T.MeshStandardMaterial({color:d.wood,map:makeFloorTexture('marble'),roughness:.27});
  const slab=new T.Mesh(new T.CylinderGeometry(1,1,.011,40),timber);
  slab.name='Timber tabletop';slab.scale.set(.539,1,.439);slab.position.y=.764;slab.castShadow=slab.receiveShadow=true;group.add(slab);
  if(d.linen){
    const radii=[[.001,.772],[.72,.773],[1,.771],[1.045,.741],[1.065,.695]];
    const positions=[],uv=[],indices=[];
    for(const [ring,[r,y]] of radii.entries()){
      for(let j=0;j<=64;j++){
        const a=2*Math.PI*j/64,fall=ring>2?(ring-2)/2:0;
        const fold=fall*(.012*Math.cos(12*a)+.006*Math.sin(5*a));
        const x=(.555*r+fold)*Math.cos(a),z=(.458*r+fold)*Math.sin(a);
        positions.push(x,y+fall*(.014*Math.sin(7*a)+.008*Math.cos(3*a)),z);
        uv.push(x+.5,z+.5);
        if(ring>0 && j>0){const i=ring*65+j;indices.push(i-66,i-65,i,i-66,i,i-1);}
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();
    const fabric=new T.Mesh(g,new T.MeshStandardMaterial({map:makeWeave(d.pattern),color:d.linen,side:T.DoubleSide,roughness:1}));
    fabric.name='Linen topper';fabric.castShadow=fabric.receiveShadow=true;group.add(fabric);
  }
  return group;
}
export function finishDiningTable(object,table) {
  if(!finishes[table])return;
  if(!templates.has(table))templates.set(table,topper(finishes[table]));
  object.add(templates.get(table).clone(true));
}
