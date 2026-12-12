import { route, stations } from './layout.js';

// Each trip follows the public hall. A shortest staff path to a west suite
// would take a loaded luggage cart across the kitchen plating line.
const paths=new Map();
const gap=.99;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export const parkedCart={x:stations.bellCart.x,z:stations.bellCart.z-gap,ry:Math.PI/2};

const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t});
function roundCorners(stops){
  const path=[stops[0]];
  for(let i=1;i<stops.length-1;i++){
    const a=stops[i-1],b=stops[i],c=stops[i+1];
    const u=distance(a,b),v=distance(b,c);
    // Retain the straight runs, including the exact doorway marks.
    if((b.x-a.x)*(c.x-b.x)+(b.z-a.z)*(c.z-b.z)>.95*u*v){
      path.push(b);continue;
    }
    const radius=Math.min(.75,u*.47,v*.47);
    const start=mix(b,a,radius/u),end=mix(b,c,radius/v);
    for(let j=0;j<=6;j++){
      const t=j/6;
      path.push(mix(mix(start,b,t),mix(b,end,t),t));
    }
  }
  path.push(stops.at(-1));
  return path;
}

function deliveryPath(room){
  if(paths.has(room))return paths.get(room);
  const stops=roundCorners([
    stations.bellCart,...route('bellCart','lobbyFront'),
    ...route('lobbyFront','room'+room+'Door',{publicOnly:true}),
  ]);
  let d=0;
  const line=stops.map(({x,z},i)=>{
    if(i)d+=distance(stops[i-1],stops[i]);
    return {x,z,d};
  });
  paths.set(room,line);
  return line;
}

export function cartRoute(room,returning){
  const line=deliveryPath(room);
  return returning?line.slice(0,-1).reverse():line.slice(1);
}

function at(line,d){
  // Continue the first segment back to the parking bay.
  if(d<=0)return {x:line[0].x,z:line[0].z+d};
  const i=line.findIndex(stop=>stop.d>=d);
  if(i===-1)return line.at(-1);
  const a=line[i-1],b=line[i];
  return mix(a,b,(d-a.d)/(b.d-a.d));
}

// Pull the load to the door, then push the empty cart back down the same
// line. Steer toward the porter. In a bend the chord is shorter than the
// walked distance, so preserve clearance for the bumper and the next stride.
export function cartPose(p){
  const line=deliveryPath(p.bellJob.roomId),back=p.bellCart==='empty';
  const next=p.path[0];
  const d=next?next.d+(back?1:-1)*distance(p,next):back?0:line.at(-1).d;
  const guide=at(line,d-gap),heading=Math.atan2(p.x-guide.x,p.z-guide.z);
  const span=Math.max(.89,distance(p,guide));
  return {x:p.x-span*Math.sin(heading),z:p.z-span*Math.cos(heading),ry:heading+Math.PI/2};
}
