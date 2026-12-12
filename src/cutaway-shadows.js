import { BoxGeometry, InstancedMesh, MeshBasicMaterial, Object3D, DoubleSide } from 'three';

// The roof underside meets the cornice already drawn along the suite windows.
const ceiling=2.84;
export const doorHead=2.12;
export const entryHead=doorHead+.09;

export function shadowBoxes(count,name) {
  // Three builds the sun's depth pass from the caster's geometry. In every
  // player camera the same geometry writes neither color nor depth.
  const material=new MeshBasicMaterial({colorWrite:false,depthWrite:false});
  material.shadowSide=DoubleSide;
  const mesh=new InstancedMesh(new BoxGeometry(),material,count);
  mesh.name=name;
  mesh.castShadow=true;
  return mesh;
}

export function cutawayEnvelope() {
  const pieces=[],part=new Object3D();
  function box(x,y,z,w,h,d,yaw=0) {
    part.position.set(x,y,z);part.scale.set(w,h,d);part.rotation.y=yaw;
    part.updateMatrix();pieces.push(part.matrix.clone());
  }
  function wallTop(x1,z1,x2,z2,bottom,top=ceiling){
    if(top<=bottom)return;
    box((x1+x2)/2,(bottom+top)/2,(z1+z2)/2,Math.hypot(x2-x1,z2-z1)+.018,top-bottom,.18,
      -Math.atan2(z2-z1,x2-x1));
  }
  // A low street sill is all that remains in the drawing of the dining room,
  // lobby and lounge facade. The windows between its piers still admit sun.
  function streetWall(a,b,windows){
    const z=7.55,sill=.92,head=2.36;
    wallTop(a,z,b,z,.43,sill);
    wallTop(a,z,b,z,head);
    let start=a;
    for(const [left,right] of windows){wallTop(start,z,left,z,sill,head);start=right;}
    wallTop(start,z,b,z,sill,head);
  }
  function build(){
    // The canopy and paths begin beyond the front wall and retain their own light.
    box(0,ceiling+.08,(-12.05+7.55)/2,32.24,.16,19.84);
    const mesh=shadowBoxes(pieces.length,'Cutaway roof and upper walls');
    pieces.forEach((m,i)=>mesh.setMatrixAt(i,m));return mesh;
  }
  return {wallTop,streetWall,build};
}
