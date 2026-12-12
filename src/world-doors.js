import { MathUtils } from 'three';
import { rooms } from './layout.js';
import { doorBatches, pocketDoors } from './door-batches.js';

const suites=rooms.map(r=>({
  id:'room'+r.id+'Door',kind:'suite',x:r.x-.71,z:-5.15,width:1.30,jamb:.121,
}));
const baths=rooms.map(r=>({
  id:'room'+r.id+'Bath',kind:'pocket',x:r.x+.96,z:-6.84,width:.94,jamb:.041,vertical:true,
}));
const entrance={id:'entry',kind:'entry',x:0,z:7.55,width:1.86,jamb:.072};
const interior=[
  {id:'hallDoor',kind:'hall',x:0,z:-2.55,width:1.56,jamb:.064},
  {id:'serviceDoor',kind:'service',x:-11.3,z:-2.55,width:1.5,jamb:.062},
  {id:'laundryDoor',kind:'laundry',x:9.26,z:-2.55,width:1.56,jamb:.062},
  {id:'loadingDoor',station:'kitchenExit',kind:'loading',x:-16,z:-1.215,width:1.45,jamb:.064,vertical:true},
];

function needsAccess(door,a){
  if(a.pose==='sleep' || a.pose==='sit')return false;
  const mark=door.station??door.id;
  if(door.kind==='suite'){
    const room=mark.slice(0,-4);
    if(a.role==='Server' && a.state==='serve' && a.fromStation!==room+'Knock')return false;
    if(a.station===room && (a.state==='answerDoor'||a.state==='receivingTray'))return true;
  }
  if(a.doorwayAhead===mark || a.station===mark)return true;
  if(a.cart && door.kind==='hall' && Math.abs(a.cart.x-door.x)<.76 && Math.abs(a.cart.z-door.z)<1.52)return true;
  // After the pivot falls behind the next waypoint, keep clear of shoulders
  // and carried loads until the person has left the entire sweep.
  const across=door.vertical?a.z-door.z:a.x-door.x;
  if(Math.abs(across)>door.width/2)return false;
  const along=door.vertical?a.x-door.x:a.z-door.z;
  if(Math.abs(along)<.35)return true;
  return a.lastDoor===mark && Math.abs(along)<(door.kind==='suite'?1.36:1.12);
}

function ease(value,target,dt,snap){
  if(snap)return target;
  const next=MathUtils.damp(value,target,target>value?5.5:3.8,dt);
  return Math.abs(next-target)<.0005?target:next;
}

export function makeGuestDoors(architecture){
  const joinery=doorBatches(architecture);
  const swings=[...suites,entrance,...interior].map(spec=>({spec,move:joinery.fit(spec),angle:0}));
  for(const spec of baths)joinery.fit(spec);
  const slide=pocketDoors(architecture,baths);
  const pockets=baths.map(()=>0);
  joinery.build();

  function updateDoors(agents=[],dt=0,snap=false){
    for(const door of swings){
      const open=agents.some(a=>needsAccess(door.spec,a));
      const angle=ease(door.angle,open?Math.PI/2:0,dt,snap);
      if(snap || angle!==door.angle){
        door.angle=angle;
        door.move(angle);
      }
    }
    joinery.flush();
    let changed=snap;
    for(const [i,bath] of baths.entries()){
      const occupied=agents.some(a=>a.station===bath.id && !a.moving && a.state==='washingUp' && !a.leavingBath);
      const next=ease(pockets[i],occupied?1:0,dt,snap);
      if(next!==pockets[i]){
        pockets[i]=next;changed=true;
      }
    }
    if(changed)slide(pockets);
  }

  updateDoors([],0,true);
  updateDoors.state=()=>({
    guest:swings.slice(0,suites.length).map(d=>d.angle),
    pocket:[...pockets],
    lobby:swings[suites.length].angle,
    interior:Object.fromEntries(swings.slice(suites.length+1).map(d=>[d.spec.id,d.angle])),
  });
  return updateDoors;
}
