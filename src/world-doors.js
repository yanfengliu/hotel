import * as T from 'three';
import { doorHead, shadowBoxes } from './cutaway-shadows.js';
import { rooms } from './layout.js';

// In the street-side cutaway the door panels are cut at the same level as
// their jambs. Each leaf swings into the room, away from the circulation hall.
export function makeGuestDoors(architecture) {
  const mesh = new T.InstancedMesh(
    new T.BoxGeometry(), new T.MeshStandardMaterial({ roughness: .68 }),
    rooms.length * 4,
  );
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const upper=shadowBoxes(rooms.length,'Cutaway door tops');
  upper.instanceMatrix.setUsage(T.DynamicDrawUsage);
  architecture.add(mesh,upper);
  const hinge = new T.Object3D();
  const part = new T.Object3D();
  const swing = rooms.map(() => 0);
  const parts = [
    [.643,.50,0,1.265,.99,.073,'#8e6247'],
    [.641,.34,.038,1.10,.48,.019,'#a57953'],
    [.643,.97,0,1.28,.062,.103,'#bd9770'],
    [1.12,.725,.068,.142,.045,.066,'#d1a753'],
  ];
  function write(index) {
    const r=rooms[index];
    hinge.position.set(r.x-1.36,0,-5.15);
    hinge.rotation.y=swing[index];
    hinge.updateMatrix();
    part.position.set(.643,(1+doorHead)/2,0);part.scale.set(1.265,doorHead-1,.073);
    part.updateMatrix();upper.setMatrixAt(index,new T.Matrix4().multiplyMatrices(hinge.matrix,part.matrix));
    for (const [j,[x,y,z,w,h,l,color]] of parts.entries()) {
      part.position.set(x,y,z);
      part.scale.set(w,h,l);
      part.updateMatrix();
      const slot=index*parts.length+j;
      mesh.setMatrixAt(slot,new T.Matrix4().multiplyMatrices(hinge.matrix,part.matrix));
      mesh.setColorAt(slot,new T.Color(color));
    }
  }
  rooms.forEach((_,index)=>write(index));
  mesh.computeBoundingSphere();
  return function updateDoors(agents,dt,firstFrame) {
    for(const [i,r] of rooms.entries()) {
      const open=agents.some(a=>a.pose!=='sleep' &&
        Math.abs(a.x-(r.x-.72)) < .76 && Math.abs(a.z+5.15)<1.07);
      const target=open?1.46:0;
      const next=firstFrame?target:T.MathUtils.damp(swing[i],target,11,dt);
      if(Math.abs(next-swing[i])<.0004)continue;
      swing[i]=next;
      write(i);
      mesh.instanceMatrix.needsUpdate=true;upper.instanceMatrix.needsUpdate=true;
    }
  };
}
