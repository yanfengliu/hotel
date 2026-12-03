import { rooms } from './layout.js';
import { drivewayHeight, driveway } from './driveway.js';
import { getSuiteLayout } from './suite-design.js';

const rugs = [
  ...rooms.map(room=>{
    const {x,z,width,length}=getSuiteLayout(room).rug;
    return [x,z,width,length];
  }),
  [2.7,.66,4.23,2.42], [10.4,4.5,7.65,4.85], [0,8.48,2.63,1.25],
];

const inside = (x,z,cx,cz,w,d) => Math.abs(x-cx)<=w/2 && Math.abs(z-cz)<=d/2;

// Walkable tops of the architectural floor, including its three-layer rugs.
// Seat and mattress markers already specify their own supported height.
export function groundHeight(x,z) {
  for (const [cx,cz,w,d] of rugs) {
    if (!inside(x,z,cx,cz,w,d)) continue;
    if (inside(x,z,cx,cz,w-.22,d-.22)) return .075;
    return inside(x,z,cx,cz,w-.08,d-.08) ? .065 : .0525;
  }
  if (inside(x,z,0,7.92,2.5,.74)) return .0975;
  if (inside(x,z,-13.15,-.98,5.68,3.14) || inside(x,z,12.2,-.87,7.55,3.38)) return .026;
  if (inside(x,z,0,-2.25,32,19.6)) return .014;
  if (z>=8.02 && z<=11.64 && x>=-18.5 && x<=23.48) return .027;
  if (z>=9.70 && z<=11.64) {
    if (x>=-180 && x<=driveway.westEdge || x>=23.48 && x<=180) return .027;
    if (z>=driveway.back && z<=driveway.front && x>driveway.westEdge && x<driveway.eastEdge)
      return drivewayHeight(x);
  }
  if (inside(x,z,-20,.05,3.65,23.8)) return -.1255;
  if (inside(x,z,0,-2.2,32.48,20.12)) return 0;
  if (inside(x,z,0,-2.2,32.75,20.4)) return -.035;
  return -.19;
}

export function actorElevation(a) {
  return a.pose==='sit' || a.pose==='sleep' ? (a.y||0)+.04 : groundHeight(a.x,a.z);
}
