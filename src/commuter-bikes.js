import { groundHeight } from './actor-floor.js';
import { reach } from './character-pose.js';
import { roster } from './staff-roster.js';

// Measured near grip of city-bicycle-5b67d1 at 1.02 m high. The bicycle
// faces local +Z and travels on the commuter's right, just ahead of the foot.
const offset=.56, gripX=.282, gripZ=.265;
export function placeBicycle(bike, slot, a, heading=a.facing) {
  bike.visible=Boolean(a.walkingBike || a.bikeParked);
  if(!bike.visible)return;
  if(!a.walkingBike){
    bike.position.set(-17.12,-.175,1.78+slot*.62);
    bike.rotation.y=Math.PI/2;
    return;
  }
  const x=a.x-offset*Math.cos(heading),z=a.z+offset*Math.sin(heading);
  bike.position.set(x,groundHeight(x,z),z);
  bike.rotation.y=heading;
}

export function holdHandlebar(actor, person) {
  const heading=actor.object.rotation.y;
  const x=person.x-offset*Math.cos(heading),z=person.z+offset*Math.sin(heading);
  const h=groundHeight(x,z)-groundHeight(person.x,person.z);
  reach(actor,'Right',gripX-offset,.994+h,gripZ,-1.1,.06,.1);
}

export function commuterBikes(root,makeModel){
  const bikes=roster.filter(profile=>profile.commute==='Cycle').map(({id})=>{
    const bike=makeModel('city-bicycle-5b67d1',{height:1.02});
    root.add(bike);
    return {id,bike};
  });
  return (agents,people)=>{
    bikes.forEach(({id,bike},slot)=>{
      const a=agents.find(person=>person.id===id);
      if(a)placeBicycle(bike,slot,a,people?.get(id)?.rotation.y);
      else bike.visible=false;
    });
  };
}
