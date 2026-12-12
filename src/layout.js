// Coordinates are metres, +Y up, +Z towards the street. Each public station is a
// stopping point; the graph threads door openings and the aisles between furnishings.
import { bathHasTub, getSuiteLayout } from './suite-design.js';

const graph = new Map();
const links = new Map();
export const stations = {};
function point(id, x, z, extra = {}) {
  const p = { x, z, ...extra };
  graph.set(id, p);
  links.set(id, []);
  stations[id] = p;
  return id;
}
function connect(...ids) {
  for (let i = 1; i < ids.length; i++) {
    links.get(ids[i - 1]).push(ids[i]);
    links.get(ids[i]).push(ids[i - 1]);
  }
}
export const rooms = Array.from({ length: 8 }, (_, i) => ({ id: String(101+i), x: -14 + i*4, z: -8.6 }));
// The tiled wet areas have a 12 mm build-up over the main floor.
export const serviceFloors = [
  [-13.125,-.985,5.75,3.13],
  [12.2,-.87,7.6,3.36],
  ...rooms.map(r=>[r.x+1.48,-7.125,1.04,3.95]),
];
// One continuous slab under both jambs and the full walking line. Side
// pieces widen it beyond the outside wall to carry the welcome mat.
export const entryLevel=.027;
export const entryStones=[
  [0,7.725,1.86,.59],
  ...[-1,1].map(side=>[side*1.1675,7.855,.475,.33]),
];
export const entryMat={bounds:[0,8.48,2.63,1.25],levels:[entryLevel,.032,.036,.042]};
export const rugLevels=[.014,.0525,.065,.075];
export const tables = [
  { id: 'table1', x: -13.66, z: 2.66, angle: 2.26 }, { id: 'table2', x: -9.05, z: 2.65, angle: 0 },
  { id: 'table3', x: -13.71, z: 5.77, angle: .94 }, { id: 'table4', x: -9.05, z: 5.83, angle: -1.92 },
];

for (const r of rooms) {
  const pre = 'room'+r.id;
  const {bed,chair,bedside,mattressTop,sleepAt}=getSuiteLayout(r);
  point(pre+'Hall',r.x-.72,-3.9);
  // Wait with a loaded tray clear of the closed leaf. The Door mark is
  // reached only after the resident has walked up to accept the tray.
  point(pre+'Knock',r.x-.72,-4.37,{facing:Math.PI});
  // Keep the resident behind the inward swing, facing the hall. The server
  // takes a short step over the sill so the tray is still within reach.
  point(pre+'Door',r.x-.72,-5.31,{facing:Math.PI});
  point(pre,r.x-.72,-6.50,{facing:0});
  point(pre+'Aisle',r.x-.72,-7.43);
  point(pre+'Chair',chair.x,chair.z,{facing:chair.ry});
  connect(pre+'Aisle',pre+'Chair');
  // Cross the pocket-door threshold straight on before turning toward the basin.
  point(pre+'BathDoor',r.x+.72,-6.85);
  point(pre+'Bath',r.x+(bathHasTub(r.id)?1.18:1.39),bathHasTub(r.id)?-6.85:-6.98,
    {facing:bathHasTub(r.id)?Math.PI/2:Math.PI-.30});
  connect(pre,pre+'BathDoor',pre+'Bath');
  point(pre+'Bedside',bedside.x,bed.z+1.60);
  point(pre+'Bed',bedside.x,bedside.z,{ y:mattressTop-.04, facing:bedside.facing, sleepAt });
  point(pre+'Nook',bedside.x,-10.75,{ facing: Math.PI });
  connect(pre+'Hall',pre+'Knock',pre+'Door',pre,pre+'Aisle',pre+'Bedside',pre+'Bed',pre+'Nook');
}
point('streetExit',23.4,10.7); point('sidewalkPass',15.9,10.7);
point('entry',0,7.58); point('curb',0,10.85); point('lobby',0,3.88);
point('desk',2.6,1.67,{facing:Math.PI}); point('reception',2.6,-.12,{facing:0});
point('receptionKeys',3.52,-1.42,{facing:Math.PI});
point('deskCorner',.36,1.67); point('deskSide',.36,.8); point('receptionBack',.36,-.12);
point('queue1',2.55,2.75,{facing:Math.PI}); point('queue2',2.55,3.8,{facing:Math.PI}); point('queue3',2.55,4.85,{facing:Math.PI});
point('hallDoor',0,-2.55); point('hall',0,-3.9);
point('laundryHall',9.28,-3.9); point('laundryDoor',9.28,-2.55);
point('laundry',10.6,-.85,{facing:Math.PI/2});
point('laundryBriefing',9.02,-.90,{facing:Math.PI/2});
connect('laundryDoor','laundryBriefing');
point('utilityBench',9.55,.10,{facing:Math.PI});
point('service',-11.3,-1.2); point('kitchen',-12.6,-1.2,{facing:Math.PI}); point('kitchenAisle',-14.9,-1.2);
// The through aisle runs between the cook and the prep bench. Staff should
// never have to cross the chef's mark or the plating line to reach the dock.
point('kitchenLane',-12.76,-1.02);
point('passTurn',-11.3,-.88);
point('receiving',-14.88,-.26,{facing:0}); point('receivingLedger',-15.56,-.26,{facing:Math.PI/2}); point('kitchenExit',-16,-1.2); point('loading',-18.1,-1.2,{facing:-Math.PI/2});
point('coldStore',-15.23,-1.18,{facing:Math.PI}); point('dryStore',-13.75,-.48,{facing:0});
point('prepBench',-12.78,-.48,{facing:0}); point('passShelf',-12.07,-.48,{facing:0});
point('passPickup',-11.53,-.30,{facing:-Math.PI/2});
point('serviceHall',-11.3,-3.9); point('serviceDoor',-11.3,-2.55);
point('kitchenPass',-11.3,.56); point('dining',-11.3,1.56,{facing:0});
point('serverBriefing',-10.52,1.36,{facing:-Math.PI/2});
point('porterBriefing',-15.58,-.55,{facing:Math.PI/2});
connect('dining','serverBriefing');connect('kitchenExit','porterBriefing');
point('bar',-4.9,.02,{facing:-Math.PI/2}); point('barNorth',-4.9,-1.05,{facing:-Math.PI/2}); point('barSouth',-4.9,.99,{facing:-Math.PI/2});
point('barSeat',-7.09,.02,{facing:Math.PI/2,sitAt:{x:-6.5,z:.02,y:.29}});
point('barSeatNorth',-7.09,-1.05,{facing:Math.PI/2,sitAt:{x:-6.5,z:-1.05,y:.29}});
point('barSeatSouth',-7.09,.99,{facing:Math.PI/2,sitAt:{x:-6.5,z:.99,y:.29}});
point('barServe',-4.9,2.20); point('barEnd',-5.7,2.20);
point('barFront',-7.42,2.20); point('barSeatAisle',-7.42,.02);
point('barSeatAisleNorth',-7.42,-1.05); point('barSeatAisleSouth',-7.42,.99);
point('diningEntry',-4.05,3.88); point('diningCross',-11.3,3.88); point('diningFront',-11.3,6.95);
point('buffetStation',-14.15,4.10,{facing:-Math.PI/2});
point('wineCabinet',-7.55,-1.42,{facing:Math.PI});
point('diningWait1',-5.15,3.88,{facing:-Math.PI/2});
point('diningWait2',-5.15,4.68,{facing:-Math.PI/2});
point('diningWait3',-5.15,3.08,{facing:-Math.PI/2});
point('deskOverflow1',1.20,4.95,{facing:Math.atan2(1.4,-3.28)});
point('deskOverflow2',1.20,3.88,{facing:Math.atan2(1.4,-2.21)});
point('deskWest',-2.2,3.88); point('lounge',8.62,4.36,{facing:Math.PI/2}); point('lounge2',12.38,4.36,{facing:-Math.PI/2}); point('loungeAisle',10.49,6.4); point('loungeTurn',12.38,6.4);
point('curbJunction',0,9.56);
point('shuttleDoor',.70,11.10,{facing:0});
connect('curb','curbJunction','entry');
connect('curb','shuttleDoor');
export const curbPlaces=[];
for(const [i,x] of [-1.2,-2.4,-3.6,-4.8,1.2,2.4].entries()) {
  const wait='curbWait'+(i+1), aisle='curbAisle'+(i+1);
  point(wait,x,10.40,{facing:0});
  point(aisle,x,9.56);
  connect(i===0||i===4?'curbJunction':'curbAisle'+i,aisle,wait);
  curbPlaces.push(wait);
}
connect('lobby','deskSide','hallDoor','hall');
connect('deskSide','receptionBack','reception','receptionKeys'); connect('lobby','queue3','queue2','queue1','desk');
connect('lobby','queue2'); connect('desk','deskCorner','deskSide');
connect('lobby','deskOverflow2','deskOverflow1','queue3');
connect('lobby','deskWest','diningEntry','diningCross');
connect('diningEntry','diningWait1','diningCross');
connect('diningWait1','diningWait2'); connect('diningWait1','diningWait3');
point('loungeWest',9.43,6.4);point('loungeWestSeat',9.43,4.36);point('loungeEastSeat',11.55,4.36);point('lobbyFront',0,6.3);
point('lobbyEast',5.87,6.35); point('bellCart',5.87,2.35,{facing:Math.PI}); point('lobbyGreet',1.55,6.30,{facing:0});
point('lobbyPalm',-1.96,6.47,{facing:-Math.PI/2});
connect('lobby','lobbyFront','entry');connect('lobbyFront','loungeWest','loungeAisle','loungeTurn');
connect('lobbyFront','lobbyGreet','lobbyEast','bellCart');
connect('lobbyFront','lobbyPalm');
connect('loungeWest','loungeWestSeat','lounge');connect('loungeAisle','loungeEastSeat','lounge2');
connect('curb','sidewalkPass','streetExit');

// Scenic garden walk connecting the front promenade around the east clearing
// to the rear creek path and across the arched wooden footbridge.
point('gardenEntry',24.15,8.8); point('gardenEast',24.15,1.2); point('gardenBend',23.8,-4.5);
point('gardenCorner',20.9,-7.8); point('gardenRearEast',20.5,-12.0); point('gardenRearMid',17.6,-13.6);
point('gardenCreekEast',15.2,-15.3); point('gardenCreekMid',11.6,-16.8); point('creekLanding',8.65,-17.8);
point('bridgeSouth',9.5,-18.15); point('bridgeApex',9.5,-21.934); point('bridgeNorth',9.5,-25.75);
point('creekFarBend',10.0,-27.5); point('creekOverlook',12.7,-30.0,{facing:Math.PI*.78});
connect('streetExit','gardenEntry','gardenEast','gardenBend','gardenCorner','gardenRearEast','gardenRearMid','gardenCreekEast','gardenCreekMid','creekLanding','bridgeSouth','bridgeApex','bridgeNorth','creekFarBend','creekOverlook');

// Residents use the pedestrian aisle behind the shuttle queue, then follow
// the near pavement. Their trips remain visible beyond the hotel frontage.
point('eastPavementTurn',3.42,9.56); point('eastPromenade',4.44,10.66);
point('eastTreeWalk',7.2,10.97);
point('townEast',154,10.67);
connect('curbAisle6','eastPavementTurn','eastPromenade','eastTreeWalk','townEast');
point('westPavementTurn',-5.72,9.56); point('westPromenade',-6.64,10.97);
point('drivewayCrossing',-20.14,10.75); point('townWest',-154,10.67);
connect('curbAisle4','westPavementTurn','westPromenade','drivewayCrossing','townWest');
// Staff cycle parking strip along the west exterior wall, clear of the parked bikes and service lane.
point('bikeRack',-18.25,2.40,{facing:Math.PI/2});
point('westCycleCorner',-18.25,10.75);
connect('loading','bikeRack','westCycleCorner','drivewayCrossing');
// The outdoor teak benches face the hedge. Approach around the end of each bench.
for (const [id,x,aisle,side] of [['staffEastBench',8.5,'eastTreeWalk',-1],['staffWestBench',-8.9,'westPromenade',1]]) {
  point(id+'End',x+side*1.39,9.05);
  point(id+'Front',x+side*1.39,8.55);
  point(id,x,8.55,{facing:Math.PI,sitAt:{x,z:9.06,y:0}});
  connect(aisle,id+'End',id+'Front',id);
}
connect('dining','kitchenPass','passTurn','kitchenLane','kitchenAisle','kitchenExit','loading');
connect('service','passTurn');connect('service','kitchenLane');
connect('kitchenLane','kitchen');
connect('kitchenAisle','coldStore'); connect('kitchen','dryStore'); connect('kitchen','prepBench','passShelf');
connect('passShelf','passPickup','service'); connect('passPickup','kitchenPass');
connect('kitchenAisle','receiving','receivingLedger'); connect('kitchenAisle','receivingLedger');
connect('service','serviceDoor','serviceHall');
connect('diningEntry','barEnd','barServe','barSouth','bar','barNorth');
connect('barEnd','barFront','barSeatAisleSouth','barSeatAisle','barSeatAisleNorth');
connect('barSeatAisle','barSeat'); connect('barSeatAisleNorth','barSeatNorth'); connect('barSeatAisleSouth','barSeatSouth');
connect('barSeatAisleNorth','wineCabinet');
connect('diningCross','buffetStation');
connect('laundryHall','laundryDoor','laundry');
connect('laundry','utilityBench');
point('linenCart',13.52,-.48,{facing:0});
point('washer',11.70,-.97,{facing:Math.PI}); point('dryer',13,-.97,{facing:Math.PI});
point('linenHamper',14.64,-.52,{facing:Math.PI/2});
point('laundryAisle',13.52,-.78);
connect('laundry','washer','dryer','laundryAisle','linenHamper');
connect('laundryAisle','linenCart');
const hallNodes = [...rooms.map(r=>'room'+r.id+'Hall'),'serviceHall','hall','laundryHall'].sort((a,b)=>stations[a].x-stations[b].x);
connect(...hallNodes);
point('diningBackAisle',-11.3,tables[0].z+.78);
point('diningFrontAisle',-11.3,tables[2].z+.78);
connect('dining','diningBackAisle','diningCross','diningFrontAisle','diningFront');
for(const [i,t] of tables.entries()){
  const aisle=i<2?'diningBackAisle':'diningFrontAisle';
  const dx=Math.sin(t.angle),dz=Math.cos(t.angle);
  const x=t.x+dx*.78, z=t.z+dz*.78;
  const direction=i%2===0?1:-1;
  // Stand beside the chair, including at angled tables. Face the place
  // setting so an extended tray clears the diner at both seats.
  const side=Math.sign(direction*dz)||1;
  const serveX=x+side*dz*.90, serveZ=z-side*dx*.90;
  point(t.id+'Serve',serveX,serveZ,{facing:Math.atan2(t.x-serveX,t.z-serveZ)});
  point(t.id,x,z,{facing:Math.atan2(t.x-x,t.z-z)});
  connect(aisle,t.id+'Serve',t.id);
  const opposite=t.id+'Opposite';
  const ox=t.x-dx*.78,oz=t.z-dz*.78;
  const sx=ox+side*dz*.69,sz=oz-side*dx*.69;
  // Approach each companion from the clear side of the chair. The outer turn
  // keeps the route around the tabletop even for the diagonally placed tables.
  const turnZ=t.z+(Math.sign(sz-t.z)||1)*1.34;
  const companionAisle=['diningCross','dining','diningCross','diningFront'][i];
  point(opposite+'Turn',sx,turnZ);
  point(opposite+'Serve',sx,sz,{facing:Math.atan2(t.x-sx,t.z-sz)});
  point(opposite,ox,oz,{facing:Math.atan2(t.x-ox,t.z-oz)});
  connect(companionAisle,opposite+'Turn',opposite+'Serve',opposite);
}

const streets = (rows)=>rows.map(([x,z])=>({x,z}));
export const vehicleRoutes = {
  trafficEast: streets([[-38,14.06],[38,14.06]]),
  trafficWest: streets([[38,15.97],[-38,15.97]]),
  shuttleIn: streets([[-24.8,14.06],[-11,14.06],[-5.5,13.5],[-2.6,12.15],[.25,12.15]]),
  shuttleOut: streets([[.25,12.15],[2.65,12.15],[5.5,13.46],[8.7,14.06],[29.5,14.06]]),
  supplierIn: streets([[-24.8,14.06],[-22.35,14.06],[-21.03,13.75],[-20.28,13.01],[-20.02,11.75],[-20.02,4],[-20.02,-1.24]]),
  supplierOut: streets([[-20.02,-1.24],[-20.02,-6.65],[-20.02,-11.5],[-20.6,-12.7],[-22,-13.15],[-38,-13.15]]),
};

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const edges=[];
for(const [id,adj] of links) for(const next of adj) if(id<next) edges.push([id,next]);
const staffStations = new Set(['coldStore','dryStore','prepBench','passShelf','passPickup','kitchenPass','service','kitchen','kitchenAisle','receiving','receivingLedger','kitchenExit','loading','serviceDoor','laundryDoor','laundry','bar','barNorth','barSouth','barServe','reception','receptionBack']);
for(const id of ['washer','dryer','linenCart','linenHamper','laundryAisle','bikeRack','westCycleCorner','receptionKeys','buffetStation','wineCabinet','lobbyEast','bellCart','lobbyGreet','utilityBench'])staffStations.add(id);
staffStations.add('kitchenLane');staffStations.add('passTurn');
for(const id of ['laundryBriefing','serverBriefing','porterBriefing'])staffStations.add(id);
const publicEdges = edges.filter(([a,b]) => !staffStations.has(a) && !staffStations.has(b));

function project(p,a,b) {
  const dx=b.x-a.x,dz=b.z-a.z;
  const length=dx*dx+dz*dz;
  const f=length?Math.min(1,Math.max(0,((p.x-a.x)*dx+(p.z-a.z)*dz)/length)):0;
  return {x:a.x+f*dx,z:a.z+f*dz};
}
export function route(position, destination, { publicOnly = false } = {}) {
  if (!graph.has(destination)) throw new RangeError('Unknown hotel station '+destination);
  if (publicOnly && staffStations.has(destination)) throw new RangeError('Staff-only hotel station '+destination);
  const p=typeof position==='string'?stations[position]:position;
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) throw new TypeError('Hotel route needs finite coordinates');
  let match,closest=Infinity;
  for(const [start,end] of publicOnly ? publicEdges : edges) {
    const projected=project(p,graph.get(start),graph.get(end));
    const d=distance(p,projected);
    if(d<closest) {closest=d;match={start,end,projected};}
  }
  const { start,end,projected }=match;
  const pending=new Map([[start,distance(projected,graph.get(start))],[end,distance(projected,graph.get(end))]]);
  const parent=new Map(); const visited=new Set();
  while(pending.size){
    let current; let best=Infinity;
    for(const [id,cost] of pending) if(cost<best){current=id;best=cost;}
    pending.delete(current);
    if(current===destination) break;
    visited.add(current);
    for(const next of links.get(current)){
      if(visited.has(next) || (publicOnly && staffStations.has(next)))continue;
      const cost=best+distance(graph.get(current),graph.get(next));
      if(cost<(pending.get(next)??Infinity)){pending.set(next,cost);parent.set(next,current);}
    }
  }
  const path=[graph.get(destination)];let node=destination;
  while(parent.has(node)){node=parent.get(node);path.push(graph.get(node));}
  path.reverse();path.unshift(projected);
  return path.filter((v,i)=>distance(v,i?path[i-1]:p)>1e-5).map(({x,z})=>({x,z}));
}
