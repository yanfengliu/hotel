import * as T from 'three';
import { suiteDesigns } from './suite-design.js';
import { makeWeave } from './interior-materials.js';
import { finishLounge } from './lounge-finishes.js';

const finished = new WeakMap();

// Ranges are in the native coordinates of the three pinned catalog beds.
// Leave the solid frame, posts, brass hardware, pillows and mattress piping in
// their original finish. Only the woven duvet and its folded runner are dressed.
const textiles = {
  'panel-twin-bed': {x:.542,y:[.477,.663],z:[-.47,.95],runner:[.444,.835]},
  'upholstered-king-bed': {x:1.035,y:[.344,.647],z:[-.447,1.027],runner:[.433,.945]},
  'modern-canopy-bed': {x:.905,y:[.526,.711],z:[-.495,.90],runner:[.361,.795]},
};

export function applyRoomFinish(object,placement) {
  const design=suiteDesigns[placement.suite], region=textiles[object.name];
  if(!design || !region)return finishLounge(object);
  object.traverse(mesh=>{
    if(!mesh.isMesh)return;
    let choices=finished.get(mesh.geometry);
    if(!choices){choices=new Map();finished.set(mesh.geometry,choices);}
    let finish=choices.get(placement.suite);
    if(!finish){
      // Reuse all catalog buffers except colors/UVs. All clones of a given
      // suite share its finish across the hotel and the room-turnover study.
      const source=mesh.geometry,g=new T.BufferGeometry();
      g.setIndex(source.index);
      for(const [key,attr] of Object.entries(source.attributes))g.setAttribute(key,attr);
      g.boundingBox=source.boundingBox;g.boundingSphere=source.boundingSphere;
      const p=g.attributes.position,c=g.attributes.color,colors=new Float32Array(p.count*3);
      const uv=new Float32Array(p.count*2), linen=new T.Color(design.cloth).lerp(new T.Color('#fffefa'),.85), wool=new T.Color(design.throw);
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
        const fabric=Math.abs(x)<=region.x && y>=region.y[0] && y<=region.y[1] && z>=region.z[0] && z<=region.z[1];
        const j=i*3;
        if(fabric){
          const runner=z>=region.runner[0] && z<=region.runner[1];
          const dye=runner?wool:linen, tone=y<region.y[0]+.10 ? .83 : 1;
          colors[j]=dye.r*tone;colors[j+1]=dye.g*tone;colors[j+2]=dye.b*tone;
          uv[i*2]=(x+region.x)/(2*region.x);uv[i*2+1]=(z-region.z[0])/(region.z[1]-region.z[0]);
        } else {
          colors[j]=c.getX(i);colors[j+1]=c.getY(i);colors[j+2]=c.getZ(i);
          uv[i*2]=.57;uv[i*2+1]=.67;
        }
      }
      g.setAttribute('color',new T.BufferAttribute(colors,3));g.setAttribute('uv',new T.BufferAttribute(uv,2));
      const material=mesh.material.clone();material.map=makeWeave(design.pattern);material.roughness=.92;material.metalness=0;
      finish={geometry:g,material};choices.set(placement.suite,finish);
    }
    mesh.geometry=finish.geometry;mesh.material=finish.material;
  });
}
