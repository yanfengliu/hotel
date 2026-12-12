import { stations } from './layout.js';

// Spatial realism & interpersonal physics:
// 1. Designated waiting slots so guests & staff never stack at identical coordinates.
// 2. Smooth right-hand passing lanes when moving agents cross in corridors, lobbies, or sidewalks.
// 3. Social gaze targets for face-to-face interactions (check-in, handoffs, shift briefings, shared tables).

export const diningWaitSlots = ['diningWait1', 'diningWait2', 'diningWait3'];
export const deskOverflowSlots = ['deskOverflow1', 'deskOverflow2'];

// Usable half-width after allowing for a shoulder and jamb. Unlike a forced
// centre line, these limits let people pass in the wider glazed openings.
const openings = [
  [0,7.55,.57], [0,-2.55,.41], [-11.3,-2.55,.39], [9.28,-2.55,.40],
  [-11.3,.58,.35], [-16,-1.2,.35,true], [-4.1,3.88,.60,true],
];
for (let i=0;i<8;i++){
  const rx=-14+i*4;
  openings.push([rx-.72,-5.15,.28],[rx+.96,-6.85,.105,true]);
}

const smootherstep = (x, a, b) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * t * (t * (t * 6 - 15) + 10);
};

export function claimWaitSlot(guests, actor, slots, field) {
  if (actor[field] && slots.includes(actor[field])) return actor[field];
  const taken = new Set(guests.filter(g => g !== actor && !g.left && g[field]).map(g => g[field]));
  const slot = slots.find(id => !taken.has(id)) ?? slots[0];
  actor[field] = slot;
  return slot;
}

export function releaseWaitSlot(actor, field) {
  if (actor) actor[field] = null;
}

export function stationClaimed(s,worker,station){
  return s.employees?.some(other=>other!==worker && other.onSite &&
    (other.station===station || (other.moving && other.dest===station)));
}

const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
function limitStep(a,dx,dz){
  // Respect the line of each opening through the full depth of the frame.
  for(const [x,z,half,vertical] of openings){
    const across=vertical ? a.z-z : a.x-x;
    const through=Math.abs(vertical ? a.x-x : a.z-z);
    if(through>.82 || Math.abs(across)>.91)continue;
    const shift=vertical ? dz : dx;
    const allowed=clamp(shift,Math.min(0,-half-across),Math.max(0,half-across));
    const eased=allowed+(shift-allowed)*smootherstep(through,.35,.82);
    if(vertical)dz=eased;else dx=eased;
  }
  if(a.z<-17.8 && a.z>-26 && Math.abs(a.x-9.5)<.6)dx=clamp(dx,-.27,.27);
  if(Math.abs(a.z+3.9)<.7)dz=clamp(dz,-4.62-a.z,-3.18-a.z);
  // The hot line and the prep bench flank the through aisle. Leave room for
  // shoulders against both counters, including when passing the refrigerator.
  if(a.x>-15.65 && a.x<-11.67 && a.z>=-1.21 && a.z<=-.47)dz=clamp(dz,-1.28-a.z,-.43-a.z);
  if(a.z>10.35 && a.z<11.11)dz=Math.min(dz,11.12-a.z);
  a.x+=dx;a.z+=dz;
}

// Solve for a sideways step perpendicular to the relative direction of travel.
// Two walkers share the deflection. Someone walking past a working cook must
// instead provide all of the clearance. Seated and working contacts stay fixed.
export function applyPersonalSpace(agents) {
  const offsets=[];
  // The porter keeps the loaded trolley lined up with the opening. Passers
  // need to yield to the entire wheelbase, including the trailing end.
  const carts=[];
  for(const a of agents)if(a.cart){
    for(const s of [-.29,.29])carts.push({
      x:a.cart.x+s*Math.cos(a.cart.ry),z:a.cart.z-s*Math.sin(a.cart.ry),
    });
  }
  const neighbors=carts.length?agents.concat(carts):agents;
  for(let i=0;i<agents.length;i++){
    const a=agents[i];
    if(!a.moving || a.cart || a.pose==='sleep' || a.pose==='sit')continue;
    const fx=Math.sin(a.facing||0),fz=Math.cos(a.facing||0);
    let ox=0,oz=0;
    for(const b of neighbors){
      if(b===a || b.pose==='sleep')continue;
      const x=b.x-a.x,z=b.z-a.z;
      if(x*x+z*z>=2.56)continue;
      let vx=fx, vz=fz;
      if(b.moving){
        vx-=Math.sin(b.facing||0);vz-=Math.cos(b.facing||0);
        if(vx*vx+vz*vz<.12){
          // Travelling in the same direction. Split around the centre line
          // consistently even when a faster follower overtakes.
          const sign=a.id<b.id?1:-1;
          vx=fx*sign;vz=fz*sign;
        }
      }
      const length=Math.hypot(vx,vz);
      const rx=-vz/length,rz=vx/length;
      const across=x*rx+z*rz;
      const clearance=(b.pose==='sit'?.55:.6)-Math.abs(across);
      if(clearance<=0)continue;
      const along=Math.abs(x*rz-z*rx);
      const weight=1-smootherstep(along,.36,1.58);
      const share=b.moving && !b.cart ? .5 : 1;
      let shift=(across>.025?-1:1)*weight*share*clearance;
      // At a handover, two colleagues may flank a turn. Take the open
      // side of the person straight ahead instead of stepping into the other.
      if(!b.moving && Math.abs(across)<.08 && neighbors.some(c=>c!==a && c!==b &&
        Math.hypot(c.x-a.x-rx*shift,c.z-a.z-rz*shift)<.5))shift=-shift;
      // A fridge door and a hot range leave no gap behind the worker.
      if(!b.moving && (b.station==='coldStore' || b.station==='kitchen') && Math.abs(rz)>.8){
        const gap=(b.z-a.z+.58)/rz;
        shift=weight*clamp(rz>0?Math.max(0,gap):Math.min(0,gap),-.60,.60);
      }
      ox+=rx*shift;oz+=rz*shift;
    }
    const size=Math.hypot(ox,oz);
    if(size>.001){
      // Loaded hands stay on the actual handoff mark. Walk into a passing
      // lane over the first stride and return to the route on approach.
      const start=stations[a.fromStation],end=stations[a.destination];
      const distance=p=>p?Math.hypot(a.x-p.x,a.z-p.z):Infinity;
      const scale=Math.min(1,.60/size)*smootherstep(Math.min(distance(start),distance(end)),0,.50);
      offsets.push([a,ox*scale,oz*scale]);
    }
  }
  for(const [a,x,z] of offsets)limitStep(a,x,z);
}

// A person in a private room, the laundry or the service kitchen doesn't
// catch someone's eye through a wall. Deliberate doorway handoffs are separate.
function space({x,z}){
  if(x < -16 || x>16 || z>7.55 || z<-12)return 'outside';
  if(z<-5.15)return Math.floor((x+16)/4);
  if(z<-2.55)return 'hall';
  if(x>8.4 && z<.81)return 'laundry';
  if(x<-10.25 && z<.58)return 'kitchen';
  if(x<-4.1)return 'dining';
  return 'lobby';
}

// Determine a natural face-to-face gaze target during real social interactions.
export function computeSocialGaze(agents) {
  const byStation = new Map();
  const byId = new Map();
  for (const a of agents) {
    byId.set(a.id, a);
    if (a.station) {
      if (!byStation.has(a.station)) byStation.set(a.station, []);
      byStation.get(a.station).push(a);
    }
  }
  const lookAt = (subject, target) => {
    if (!target || target === subject) return;
    subject.gazeAt = { x: target.x, z: target.z, y: (target.y || 0) + (target.pose === 'sit' ? 1.16 : 1.52) };
  };

  for (const a of agents) {
    if (a.moving || a.pose === 'sleep') continue;
    // 1. Reception check-in / check-out conversation.
    if (a.state === 'desk') {
      const clerk = byStation.get('reception')?.[0];
      if (clerk) { lookAt(a, clerk); lookAt(clerk, a); }
    }
    // 2. Room-service doorway handoff.
    if (a.state === 'handoff' && a.station?.endsWith('Door')) {
      const roomStationId = a.station.slice(0, -4);
      const guest = byStation.get(roomStationId)?.find(g => g.state === 'receivingTray');
      if (guest) { lookAt(a, guest); lookAt(guest, a); }
    }
    // 3. Table service handoff, order taking, table check-ins, and check settlement.
    if (['handoff', 'takeOrder', 'checkTable', 'collectCheck'].includes(a.state) && a.station?.endsWith('Serve')) {
      const seat = a.station.slice(0, -5);
      const diner = byStation.get(seat)?.[0];
      if (diner) {
        const progress = a.actionProgress ?? .5;
        diner.tableVisit = { state: a.state, attention: smootherstep(Math.min(progress, 1-progress), 0, .18) };
        lookAt(a, diner);
        lookAt(diner, a);
      }
    }
    // 4. Shift handover briefing.
    if (a.state === 'handingOver') {
      const relief = agents.find(b => b !== a && b.state === 'takingOver' && b.role === a.role);
      if (relief) { lookAt(a, relief); lookAt(relief, a); }
    }
    // 5. Loading dock manifest check (porter <-> supplier driver).
    if (a.state === 'unloading' && a.station === 'loading') {
      const driver = agents.find(b => b.state === 'atHatch');
      if (driver) { lookAt(a, driver); lookAt(driver, a); }
    }
    // 6. Dining companions across the same bistro table.
    if (a.companion && !a.tableVisit && a.station?.startsWith('table')) {
      const opp = a.station.endsWith('Opposite') ? a.station.slice(0, -8) : a.station + 'Opposite';
      const partner = byStation.get(opp)?.[0];
      if (partner) lookAt(a, partner);
    }
    // 7. Bartender conversing with a seated bar patron.
    if (a.workMethod === 'barChat') {
      const seat = a.station === 'barNorth' ? 'barSeatNorth' : a.station === 'barSouth' ? 'barSeatSouth' : 'barSeat';
      const patron = byStation.get(seat)?.[0];
      if (patron) { lookAt(a, patron); lookAt(patron, a); }
    }
    // 8. Coworker conversation (e.g. Reception <-> Porter, Chef <-> Server).
    if (a.workMethod === 'chat') {
      let best = null, bestD = 4.6;
      for (const b of agents) {
        if (b === a || b.pose === 'sleep' || b.role === 'Guest' || b.role === 'Diner') continue;
        const d = Math.hypot(b.x - a.x, b.z - a.z);
        if (d < bestD && (space(a)===space(b) || a.station==='kitchenPass' || b.station==='kitchenPass')) { bestD = d; best = b; }
      }
      if (best) { lookAt(a, best); if (!best.moving && !best.gazeAt) lookAt(best, a); }
    }
  }

  // 9. Ambient human awareness: stationary idle people notice nearby moving or seated people
  // instead of staring blankly into space while someone walks right past them.
  for (const a of agents) {
    if (a.moving || a.pose === 'sleep' || a.gazeAt) continue;
    if (a.pose === 'sit' && (a.state === 'inRoom' || a.state === 'outing')) continue;
    if (a.state !== 'idle' && a.state !== 'greetShuttle' && a.state !== 'coverDesk') continue;
    let nearest = null, bestScore = 4.4;
    for (const b of agents) {
      if (b === a || b.pose === 'sleep') continue;
      const d = Math.hypot(b.x - a.x, b.z - a.z);
      if (d >= 4.4 || d < 0.25 || space(a)!==space(b)) continue;
      // Prefer watching moving people or guests in front of us.
      const score = d - (b.moving ? 0.9 : 0) - (b.role === 'Guest' || b.role === 'Diner' ? 0.4 : 0);
      if (score < bestScore) { bestScore = score; nearest = b; }
    }
    if (nearest) lookAt(a, nearest);
  }
}

export function isReceivingBusyForChef(s) {
  const chef = s.staff?.chef;
  if (!chef) return false;
  return Boolean(
    chef.dest === 'receiving' ||
    chef.station === 'receiving' ||
    s.kitchen?.lots?.some(l => l.location === 'receiving' || l.location === 'assigned'),
  );
}

// Helper for checking whether a porter should yield the receiving bench to the chef.
export function shouldPorterYieldReceiving(s, porter) {
  if (!porter || porter.moving || porter.state !== 'idle' || porter.station !== 'receiving') return false;
  if (s.supply?.stage === 'At loading dock' || s.supply?.stage === 'Receiving') return false;
  return Boolean(isReceivingBusyForChef(s) && stations.receivingLedger);
}
