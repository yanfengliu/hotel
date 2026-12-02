import { createSimulation, DEFAULT_SEED } from './sim.js';
import { furnishings } from './world-architecture.js';

export const bodyRadius=.30;

// Project onto the local axes of the same bounding footprint used to place each GLB.
export function fixtureGap(point,f) {
  const dx=point.x-f.x,dz=point.z-f.z;
  const x=dx*Math.cos(f.ry)-dz*Math.sin(f.ry);
  const z=dx*Math.sin(f.ry)+dz*Math.cos(f.ry);
  return Math.hypot(Math.max(0,Math.abs(x)-f.width/2),Math.max(0,Math.abs(z)-f.depth/2));
}

function recordApproach(start,name,state,arrived) {
  const sim=createSimulation(DEFAULT_SEED,{startMinute:start});
  const frames=[];
  for(let i=0;i<1000;i++) {
    const s=sim.snapshot();
    const guest=s.agents.find(a=>a.name===name);
    if(guest && (frames.length || guest.state===state)){
      frames.push({x:guest.x,z:guest.z,pose:guest.pose,station:guest.station,minute:s.minute});
      if(arrived(guest))return frames;
    }
    sim.advance(.002);
  }
  throw new Error(name+' did not finish the recorded approach.');
}

export function recordClearanceWalks() {
  const props=furnishings();
  const desk=recordApproach(493.4,'Amara James','toRoom',p=>p.z< -3);
  const bar=recordApproach(1040.5,'Ravi Fox','toMeal',p=>p.station==='barSeat' && p.pose==='sit');
  return [
    {id:'desk',frames:desk,fixtures:props.filter(f=>f.id==='curved-reception-desk')},
    {id:'bar',frames:bar,fixtures:props.filter(f=>f.id==='fluted-cocktail-bar-counter'||f.id==='velvet-brass-bar-stool')},
  ].map(v=>{
    const walk=v.frames.filter(p=>p.pose!=='sit');
    const gap=Math.min(...walk.flatMap(p=>v.fixtures.map(f=>fixtureGap(p,f))));
    return {...v,walk,gap};
  });
}

export function drawClearanceWalks(draw) {
  for(const sample of recordClearanceWalks()){
    const svg=document.getElementById(sample.id+'-clearance');
    const label=(x,z,content,attrs={})=>draw(svg,'text',{x,y:z,'font-size':.27,fill:'#415446',...attrs},content);
    const line=(d,stroke,width)=>draw(svg,'path',{d,fill:'none',stroke,'stroke-width':width});
    if(sample.id==='desk') {
      draw(svg,'rect',{x:-3,y:-3.7,width:11,height:1.15,fill:'#dfe3d3'});
      line('M-3 -2.55H-.78 M.78 -2.55H8','#687565',.095);
    }
    for(const f of sample.fixtures) {
      const transform='translate('+f.x+' '+f.z+') rotate('+(-f.ry*180/Math.PI)+')';
      if(f.id.endsWith('stool'))draw(svg,'circle',{cx:f.x,cy:f.z,r:f.width/2,fill:'#c7a27d',stroke:'#856d53','stroke-width':.04});
      else draw(svg,'rect',{x:-f.width/2,y:-f.depth/2,width:f.width,height:f.depth,rx:.1,transform,fill:'#ceb79a',stroke:'#a68e71','stroke-width':.055});
    }
    const points=sample.walk.map(p=>p.x+','+p.z).join(' ');
    draw(svg,'polyline',{points,fill:'none',stroke:'#a4bf9e','stroke-opacity':.55,'stroke-linecap':'round','stroke-linejoin':'round','stroke-width':bodyRadius*2});
    draw(svg,'polyline',{points,fill:'none',stroke:'#3b6b4d','stroke-width':.06,'stroke-linejoin':'round'});
    for(const p of [sample.walk[0],sample.walk.at(-1)])
      draw(svg,'circle',{cx:p.x,cy:p.z,r:.11,fill:'#a34d37',stroke:'#fff9ee','stroke-width':.035});
    if(sample.id==='desk') {
      label(1.37,.87,'Reception counter');
      label(.38,-2.96,'Guest corridor');
      label(2.94,1.89,'Guest side');
    } else {
      const seated=sample.frames.at(-1);
      draw(svg,'circle',{cx:seated.x,cy:seated.z,r:.11,fill:'#a34d37'});
      label(-5.14,-.24,'Bar counter');
      label(-8.94,-.37,'Middle stool');
      label(-3.77,3.9,'Dining room');
    }
    document.getElementById(sample.id+'-gap').textContent=sample.gap.toFixed(2)+' m';
  }
}
