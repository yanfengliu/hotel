import { createSimulation, DEFAULT_SEED } from './sim.js';
import { rooms, tables, route, stations } from './layout.js';
import { drawClearanceWalks } from './route-clearance.js';

import { getSuiteLayout } from './suite-design.js';

const separation = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const checkpoints = [
  ['Table 2','table2'], ['Dining room exit','diningEntry'], ['Lobby','lobby'],
  ['Guest corridor','hall'], ['Room 104','room104Chair'],
];

// Find the real transition first so changes to the breakfast schedule also move the replay.
export function recordDiningTrip() {
  const sim = createSimulation(DEFAULT_SEED, {startMinute: 490});
  let atTable = false;
  let start = null;
  for (let step=0; step<500; step++) {
    const s = sim.snapshot({details:false});
    const guest = s.agents.find(a=>a.name==='Maya Brooks' && a.room==='104');
    if (guest?.state==='eating' && guest.station==='table2') atTable = true;
    if (atTable && guest?.state==='toRoom' && guest.destination==='room104Chair') {
      start = Math.round(s.minute*10)/10;
      break;
    }
    sim.advance(.1);
  }
  if (start===null) throw new Error('The seeded breakfast trip never left table 2.');

  // A quarter-second capture includes corners that the six-second operation tick spans.
  const replay = createSimulation(DEFAULT_SEED,{startMinute:start});
  const frames = [];
  for (let i=0; i<360; i++) {
    const s = replay.snapshot({details:false});
    const guest = s.agents.find(a=>a.name==='Maya Brooks' && a.room==='104');
    const server = s.agents.find(a=>a.role==='Server');
    frames.push({minute:s.minute,start,guest,server});
    if (!guest.moving && guest.station==='room104Chair') break;
    replay.advance(1/240);
  }
  if (frames.at(-1).guest.station!=='room104Chair') throw new Error('Breakfast route never reached room 104.');
  const fullPath = [stations.table2,...route('table2','room104Chair',{publicOnly:true})];
  const length = fullPath.slice(1).reduce((sum,p,i)=>sum+separation(fullPath[i],p),0);
  const stops = checkpoints.map(([name,id])=>{
    const station = stations[id];
    let index=0;
    frames.forEach((f,i)=>{ if (separation(f.guest,station)<separation(frames[index].guest,station)) index=i; });
    return {name,index};
  });
  return {frames,fullPath,length,stops,start,end:frames.at(-1).minute};
}

const svgNS = 'http://www.w3.org/2000/svg';
function draw(root,tag,attributes={},label) {
  const node = document.createElementNS(svgNS,tag);
  for (const [key,value] of Object.entries(attributes)) node.setAttribute(key,String(value));
  if (label!==undefined) node.textContent=label;
  root.appendChild(node);
  return node;
}

function decoratePlan(svg,trip) {
  const defs=draw(svg,'defs');
  const hatch=draw(defs,'pattern',{id:'staff-hatch',width:.35,height:.35,patternUnits:'userSpaceOnUse',patternTransform:'rotate(38)'});
  draw(hatch,'rect',{width:.35,height:.35,fill:'#ecdcc9'});
  draw(hatch,'path',{d:'M0 0V.35',stroke:'#cbb397','stroke-width':.055});
  const wood=draw(defs,'pattern',{id:'wood-floor',width:2.7,height:1.2,patternUnits:'userSpaceOnUse'});
  draw(wood,'rect',{width:2.7,height:1.2,fill:'#eee2cd'});
  draw(wood,'path',{d:'M0 0 H2.7 M0 .6H2.7 M.8 0V.6 M2 .6V1.2',stroke:'#dfcfb2','stroke-width':.022});
  const floor=draw(svg,'g');
  const rect=(x,z,w,h,fill,extra={})=>draw(floor,'rect',{x,y:z,width:w,height:h,fill,...extra});
  const wall=(x1,z1,x2,z2,thickness=.12)=>draw(floor,'line',{x1,y1:z1,x2,y2:z2,stroke:'#586455','stroke-width':thickness,'stroke-linecap':'square'});
  const label=(x,z,v,size=.32,extra={})=>draw(svg,'text',{x,y:z,'font-size':size,...extra},v);
  const roundRect=(x,z,w,h,color,extra={})=>rect(x,z,w,h,color,{rx:.1,...extra});
  rect(-16,-12.05,24,19.6,'#f7f2df');
  rect(-16,-2.55,11.95,10.1,'url(#wood-floor)');
  rect(-16,-2.55,5.75,3.13,'url(#staff-hatch)');
  rect(-16,-5.15,24,2.6,'#e7e7d9');
  // The six rooms in this west-wing crop share dimensions and furnishings with the scene.
  for (const r of rooms.filter(r=>r.x<8)) {
    const active=r.id==='104';
    const {bed,chair,storage,table}=getSuiteLayout(r);
    rect(r.x-2,-12.04,4,6.89,active?'#e6eccc':'#efeddf');
    roundRect(bed.x-.9,bed.z-1.26,1.8,2.48,active?'#afc19f':'#d0d6c4',{stroke:'#a3b09b','stroke-width':.052});
    roundRect(bed.x-.78,bed.z-1.15,1.55,.49,'#fcfaef');
    rect(bed.x-.89,bed.z-.31,1.78,.09,'#f3f0da');
    roundRect(storage.x-.39,storage.z-.28,.78,.56,'#c8bba4');
    rect(r.x+.77,-8.02,1.23,2.86,'#dce3db');
    wall(r.x+.77,-8.02,r.x+1.94,-8.02,.06);
    wall(r.x+.77,-5.2,r.x+.77,-6.36,.06);
    roundRect(table.x-.34,table.z-.26,.68,.52,'#c6ab8b');
    roundRect(chair.x-.17,chair.z-.19,.34,.37,'#b6906a');
    wall(r.x-2,-12.04,r.x-2,-5.15);
    wall(r.x-2,-5.15,r.x-1.36,-5.15);
    wall(r.x-.06,-5.15,r.x+2,-5.15);
    label(r.x-.11,-11.38,(active?'Room ':'')+r.id,active?.43:.35,{'text-anchor':'middle'});
  }
  wall(-16,-12.04,8,-12.04);wall(8,-12.04,8,-5.15);
  for (const [a,b] of [[-16,-12.05],[-10.55,-.78],[.78,8]])wall(a,-2.55,b,-2.55);
  wall(-16,-5.15,-16,-1.94);wall(-16,-.49,-16,7.55);
  wall(-16,.58,-12.02,.58);wall(-10.6,.58,-10.25,.58);wall(-10.25,-2.55,-10.25,.58);
  wall(-16,7.55,-.93,7.55);wall(.93,7.55,8,7.55);
  for(const t of tables) {
    for(const side of [-1,1]) {
      const x=t.x+Math.sin(t.angle)*side*.78,z=t.z+Math.cos(t.angle)*side*.78;
      draw(floor,'rect',{x:x-.33,y:z-.24,width:.66,height:.48,rx:.07,fill:'#aa8663',transform:'rotate('+(-t.angle*180/Math.PI)+' '+x+' '+z+')'});
    }
    draw(floor,'circle',{cx:t.x,cy:t.z,r:.53,fill:'#faf6e6',stroke:'#b89970','stroke-width':.075});
    draw(floor,'circle',{cx:t.x-.13,cy:t.z-.05,r:.12,fill:'#cfb587'});
  }
  roundRect(-15.36,2.75,.66,2.84,'#b89e7a');
  roundRect(-6.03,-1.72,.61,3.1,'#b79570');
  roundRect(.82,.43,3.68,.72,'#c6ad8a');
  rect(-3.1,2.53,2.32,2.65,'#e2daca');
  roundRect(5.62,3.12,1.53,2.48,'#d0dac7');
  label(-15.58,-1.81,'KITCHEN',.38,{'letter-spacing':.055});
  label(-15.56,-1.19,'Staff only',.33);
  label(-14.97,.11,'Kitchen pass',.34);
  draw(svg,'path',{d:'M-12.48 .02H-11.88L-11.32 .56',fill:'none',stroke:'#907d63','stroke-width':.055});
  label(-14.94,7.13,'DINING ROOM',.37,{'letter-spacing':.055});
  label(3.52,5.56,'LOBBY',.42,{'letter-spacing':.08});
  label(-11.38,-4.1,'GUEST CORRIDOR',.35,{'letter-spacing':.07});
  label(-8.34,2.75,'Table 2',.38);
  const line=trip.fullPath.map(p=>p.x+','+p.z).join(' ');
  draw(svg,'polyline',{points:line,fill:'none',stroke:'#fffdf0','stroke-width':.23,'stroke-linejoin':'round'});
  draw(svg,'polyline',{points:line,fill:'none',stroke:'#5a795d','stroke-width':.11,'stroke-dasharray':'.22 .18','stroke-linecap':'round','stroke-linejoin':'round'});
  const end=trip.fullPath.at(-1);
  draw(svg,'circle',{cx:end.x,cy:end.z,r:.24,fill:'#f6f7e5',stroke:'#436747','stroke-width':.08});
  const trail=draw(svg,'polyline',{fill:'none',stroke:'#2d694e','stroke-width':.115,'stroke-linecap':'round','stroke-linejoin':'round'});
  const worker=draw(svg,'g');
  draw(worker,'circle',{r:.18,fill:'#446c65',stroke:'white','stroke-width':.06});
  label(-12.25,-1.86,'Server',.32);
  const guest=draw(svg,'g');
  draw(guest,'circle',{r:.39,fill:'#a74b33',stroke:'#fffdf2','stroke-width':.085});
  draw(guest,'text',{class:'pin-text',y:.14,'font-size':.4,'text-anchor':'middle'},'M');
  return {guest,worker,trail};
}

function timeString(minute) {
  const seconds=Math.round(minute*60);
  return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
}

function openStudy() {
  const trip=recordDiningTrip();
  const byId=id=>document.getElementById(id);
  const markers=decoratePlan(byId('route-map'),trip);
  const last=trip.frames.length-1;
  const duration=(trip.end-trip.start)*60;
  const list=byId('route-stops');
  for(const stop of trip.stops) {
    const item=document.createElement('li');item.textContent=stop.name;list.appendChild(item);
  }
  byId('route-distance').textContent=trip.length.toFixed(1)+' m';
  byId('route-duration').textContent=Math.round(duration)+' seconds';
  const scrub=byId('route-scrub');
  const play=byId('route-play');
  let elapsed=0;
  let playing=false;
  let previous=null;
  let animation=0;
  function show() {
    const index=Math.min(last,Math.round(elapsed/duration*last));
    const frame=trip.frames[index];
    markers.guest.setAttribute('transform','translate('+frame.guest.x+' '+frame.guest.z+')');
    markers.worker.setAttribute('transform','translate('+frame.server.x+' '+frame.server.z+')');
    markers.trail.setAttribute('points',trip.frames.slice(0,index+1).map(f=>f.guest.x+','+f.guest.z).join(' '));
    byId('route-clock').textContent=timeString(frame.minute);
    byId('route-progress').textContent=Math.round(elapsed)+' / '+Math.round(duration)+' s';
    scrub.value=String(elapsed/duration);
    scrub.setAttribute('aria-valuetext',Math.round(elapsed)+' of '+Math.round(duration)+' seconds');
    const where=trip.stops.findLastIndex(stop=>stop.index<=index);
    Array.from(list.children).forEach((li,i)=>{
      li.classList.toggle('passed',i<=where);
      if(i===where)li.setAttribute('aria-current','step');else li.removeAttribute('aria-current');
    });
    const lines = [
      ['Leaving table 2','Maya follows the dining aisle to the public exit.'],
      ['Crossing the dining threshold','Maya continues east across the lobby.'],
      ['Heading to the guest floor','The lobby entrance leads directly to the guest corridor.'],
      ['Returning to room 104','Maya turns into her room and approaches the writing chair.'],
      ['Arrived at room 104','The guest reaches her writing chair.'],
    ];
    const [status,location]=lines[Math.max(0,where)];
    byId('route-status').textContent=status;byId('route-location').textContent=location;
    play.textContent=playing?'Pause':elapsed>=duration?'Replay':'Play';
    play.setAttribute('aria-pressed',String(playing));
  }
  function tick(now) {
    if(!playing)return;
    if(previous!==null)elapsed=Math.min(duration,elapsed+(now-previous)/1000);
    previous=now;
    if(elapsed>=duration)playing=false;
    show();
    if(playing)animation=requestAnimationFrame(tick);
  }
  function stop() {
    playing=false;previous=null;cancelAnimationFrame(animation);
  }
  play.addEventListener('click',()=>{
    if(playing)stop();
    else {if(elapsed>=duration)elapsed=0;previous=null;playing=true;animation=requestAnimationFrame(tick);}
    show();
  });
  byId('route-restart').addEventListener('click',()=>{stop();elapsed=0;show();});
  scrub.addEventListener('input',()=>{stop();elapsed=Number(scrub.value)*duration;show();});
  drawClearanceWalks(draw);
  show();
  window.__routeStudyReady=true;
}

if(typeof document!=='undefined')openStudy();
