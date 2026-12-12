import { rooms, serviceFloors, entryStones, entryLevel, entryMat, rugLevels } from './layout.js';
import { drivewayHeight, driveway } from './driveway.js';
import { getSuiteLayout } from './suite-design.js';

const rugs = [
  ...rooms.map(room=>{
    const {x,z,width,length}=getSuiteLayout(room).rug;
    return [x,z,width,length];
  }),
  [2.7,.66,4.23,2.42], [10.4,4.5,7.65,4.85], [...entryMat.bounds,entryMat.levels],
];

const inside = (x,z,cx,cz,w,d) => Math.abs(x-cx)<=w/2 && Math.abs(z-cz)<=d/2;

// Exact measured tread arch of moat-bridge-4fbcd9 centered at (9.5, -21.9339), half-span 3.848 m.
const BRIDGE_X = 9.5;
const BRIDGE_Z = -21.933936455965288;
const BRIDGE_DECK = [
  [0.0, 0.1788], [0.5, 0.1649], [1.0, 0.0868], [1.5, 0.0509],
  [2.0, -0.0504], [2.5, -0.1767], [3.0, -0.1841], [3.85, -0.1750],
];

function smoothstep(x, a, b) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function streamCenter(x) {
  return -26.2 + 3.9 * Math.sin(x * 0.063 + 0.48) + 0.83 * Math.sin(x * 0.17);
}

function meadowHeight(x, z) {
  const pastStream = smoothstep(streamCenter(x) - z, 3, 24);
  const pasture = smoothstep(z, 19, 43);
  const waves = 1.5 + Math.sin(0.087 * x + 0.12 * z) * 0.83 + Math.cos(0.14 * x - 0.08 * z) * 0.62;
  return -0.19 + pastStream * waves * 1.4 + pasture * waves * 0.43;
}

export function bridgeDeckHeight(x, z) {
  if (Math.abs(x - BRIDGE_X) > 1.05) return null;
  const dz = Math.abs(z - BRIDGE_Z);
  if (dz > 3.85) return null;
  for (let i = 1; i < BRIDGE_DECK.length; i++) {
    const [d0, y0] = BRIDGE_DECK[i - 1], [d1, y1] = BRIDGE_DECK[i];
    if (dz <= d1) {
      const f = (dz - d0) / (d1 - d0);
      return y0 + (y1 - y0) * f;
    }
  }
  return -0.175;
}

// Walkable tops of the architectural floor, including its three-layer rugs,
// garden paths and the arched wooden creek bridge.
// Seat and mattress markers already specify their own supported height.
export function groundHeight(x,z) {
  for (const [cx,cz,w,d,levels=rugLevels] of rugs) {
    if (!inside(x,z,cx,cz,w,d)) continue;
    if (inside(x,z,cx,cz,w-.22,d-.22)) return levels[3];
    return inside(x,z,cx,cz,w-.08,d-.08) ? levels[2] : levels[1];
  }
  for(const stone of entryStones)if(inside(x,z,...stone))return entryLevel;
  for(const [cx,cz,w,d] of serviceFloors)if(inside(x,z,cx,cz,w,d))return .026;
  if (inside(x,z,0,-2.25,32,19.6)) return .014;
  if (z>=8.02 && z<=11.64 && x>=-18.5 && x<=23.48) return driveway.pavement;
  if (z>=9.70 && z<=11.64) {
    if (x>=-180 && x<=driveway.westEdge || x>=23.48 && x<=180) return driveway.pavement;
    if (z>=driveway.back && z<=driveway.front && x>driveway.westEdge && x<driveway.eastEdge)
      return drivewayHeight(x);
  }
  if (inside(x,z,-20,.05,3.65,23.8)) return -.1255;
  if (inside(x,z,0,-13.62,34,2.35)) return .045;
  if (inside(x,z,0,-2.2,32.48,20.12)) return 0;
  if (inside(x,z,0,-2.2,32.75,20.4)) return -.035;
  const bridge = bridgeDeckHeight(x, z);
  if (bridge !== null) return bridge;
  if (z < -13.5 || x > 23.3) return meadowHeight(x, z) + .014;
  return -.19;
}

export function actorElevation(a) {
  return a.pose==='sit' || a.pose==='sleep' ? (a.y||0)+.04 : groundHeight(a.x,a.z);
}
