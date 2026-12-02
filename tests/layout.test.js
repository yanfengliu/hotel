import test from 'node:test';
import assert from 'node:assert/strict';
import { rooms, route, stations, tables, vehicleRoutes } from '../src/layout.js';
import { furnishings } from '../src/world-architecture.js';

const publicPath = (from,to) => route(from,to,{publicOnly:true});
const coordinates = p => ({x:p.x,z:p.z});
function crossings(start,path,z) {
  let previous = start;
  const xs = [];
  for (const p of path) {
    if ((previous.z < z && p.z >= z) || (previous.z > z && p.z <= z)) {
      xs.push(previous.x + (p.x-previous.x)*(z-previous.z)/(p.z-previous.z));
    }
    previous=p;
  }
  return xs;
}

test('every stopping point is connected and accepts replanning from partway along its route',()=>{
  for(const [id,station] of Object.entries(stations)) {
    const trip=route('lobby',id);
    if(id==='lobby') { assert.deepEqual(trip,[]);continue; }
    assert.deepEqual(trip.at(-1),coordinates(station));
    const last = trip.at(-1), previous=trip.at(-2) ?? stations.lobby;
    const middle={x:(previous.x+last.x)/2,z:(previous.z+last.z)/2};
    assert.deepEqual(route(middle,id),[last]);
    assert.deepEqual(route(station,id),[]);
  }
});

test('public routes to guest rooms pass through the public lobby and the correct suite door',()=>{
  for(const r of rooms) {
    const prefix='room'+r.id;
    for(const origin of ['streetExit','table1','table2','table3','barSeat','desk','lounge','lounge2']) {
      const path=publicPath(origin,prefix+'Bed');
      assert.deepEqual(crossings(stations[origin],path,-2.55),[0],origin+' to '+r.id);
      assert.deepEqual(crossings(stations[origin],path,-5.13),[r.x-.72]);
      assert(path.some(p=>p.x===stations[prefix+'Bedside'].x && p.z===stations[prefix+'Bedside'].z));
    }
  }
  assert.throws(()=>publicPath('table1','service'),/Staff-only/);
  assert.deepEqual(crossings(stations.service,route('service','room101'),-2.55),[-11.3]);
  assert.deepEqual(crossings(stations.laundry,route('laundry','room108'),-2.55),[9.28]);
});

test('beds, writing nooks and bistro seat markers coincide with the furnished suite geometry',()=>{
  const props=furnishings();
  for(const r of rooms) {
    const id='room'+r.id;
    const bed=props.find(p=>p.id.endsWith('-bed')&&Math.abs(p.x-r.x)<2);
    const chair=props.find(p=>p.id==='folding-teak-bistro-chair'&&Math.abs(p.x-r.x)<2);
    const nearby=publicPath(id,id+'Bed');
    const foot=stations[id+'Bed'];
    assert(Math.abs(foot.x-bed.x)>bed.width/2+.20);
    assert(Math.abs(foot.sleepAt.x-bed.x)<=bed.width/4 && Math.abs(foot.sleepAt.z-bed.z)<.12);
    for(const p of nearby) {
      assert(Math.abs(p.x-bed.x)>bed.width/2+.20 || Math.abs(p.z-bed.z)>bed.depth/2+.20);
    }
    assert.deepEqual(coordinates(stations[id+'Chair']),coordinates(chair));
    assert.equal(stations[id+'Chair'].facing,chair.ry);
  }
  for(const t of tables) {
    const furniture=props.find(p=>p.id==='wrought-iron-bistro-table'&&p.x===t.x&&p.z===t.z);
    assert(furniture);
    const seat=stations[t.id], dx=seat.x-t.x,dz=seat.z-t.z;
    assert(Math.abs(Math.hypot(dx,dz)-.78)<1e-5);
    assert(Math.abs(dx+.78*Math.sin(seat.facing))<1e-5 && Math.abs(dz+.78*Math.cos(seat.facing))<1e-5);
    assert(Math.abs(dx*Math.sin(furniture.ry)+dz*Math.cos(furniture.ry))<1e-5);
    assert(Math.abs(stations[t.id+'Serve'].x-t.x)>.85);
  }
});

test('passenger and service vehicles dwell beside their own pedestrian station and merge into a separate through lane',()=>{
  for(const kind of ['shuttle','supplier']) {
    assert.deepEqual(vehicleRoutes[kind+'In'].at(-1),vehicleRoutes[kind+'Out'][0]);
  }
  const bus=vehicleRoutes.shuttleIn.at(-1),truck=vehicleRoutes.supplierIn.at(-1);
  assert(Math.abs(bus.x-stations.curb.x)<1);
  assert(bus.z-stations.curb.z>1 && bus.z-stations.curb.z<1.6);
  assert(Math.abs(truck.z-stations.loading.z)<1);
  assert(stations.loading.x-truck.x>1 && stations.loading.x-truck.x<2.5);
  const east=vehicleRoutes.trafficEast[0],west=vehicleRoutes.trafficWest[0];
  assert(east.z-bus.z>1.85);
  assert(west.z-east.z>1.85);
  assert(east.x<0 && west.x>0);
});
