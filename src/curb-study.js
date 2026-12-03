import { createSimulation, DEFAULT_SEED } from './sim.js';
import { curbPlaces, stations, vehicleRoutes } from './layout.js';

const names=['Luca Reyes','Clara Singh'];
const start=1440+608;
const end=1440+613.25;
const delta=.025;

export function recordCurbReplay() {
  const sim=createSimulation(DEFAULT_SEED,{startMinute:start});
  const frames=[];
  const passengers=names.map(name=>sim.snapshot({details:false}).agents.find(a=>a.name===name && a.state==='waitShuttle')?.id);
  if(passengers.some(id=>!id))throw new Error('Both checked-out guests must be waiting at the curb.');
  for (let i=0;i<=Math.round((end-start)/delta);i++) {
    const s=sim.snapshot({details:false});
    const people=passengers.map((id,n)=>{
      const p=s.agents.find(a=>a.id===id);
      if(p)return {name:p.name,x:p.x,z:p.z,state:p.state,place:p.station};
      const boarded=s.events.some(e=>e.minute>=start && e.text===names[n]+' boarded the departure shuttle');
      return {name:names[n],state:boarded?'aboard':'left'};
    });
    frames.push({minute:s.minute,people,shuttle:s.vehicles.find(v=>v.kind==='shuttle')??null});
    sim.advance(delta);
  }
  return frames;
}

function openStudy() {
  const frames=recordCurbReplay();
  const byId=id=>document.getElementById(id);
  const map=byId('curb-map');
  function draw(tag,attrs,content,parent=map) {
    const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
    Object.entries(attrs).forEach(([k,v])=>el.setAttribute(k,v));
    if(content)el.textContent=content;
    parent.appendChild(el);
    return el;
  }
  function rect(x,z,w,h,fill,attrs={},parent=map) {
    return draw('rect',{x,y:z,width:w,height:h,fill,...attrs},'',parent);
  }
  const label=(x,z,text)=>draw('text',{x,y:z,class:'map-label'},text);
  const path=(d,stroke,width,attrs={})=>draw('path',{d,fill:'none',stroke,'stroke-width':width,...attrs});
  // The map is wider in a panoramic viewport. Carry the street through the
  // frame and retain the entry canopy, curb breaks and planting of the hotel.
  rect(-180,7.55,360,4.1,'#e2d2ad');
  rect(-180,11.65,360,5.25,'#798786');
  rect(-180,16.90,360,1.36,'#d4c3a4');
  for(let x=-20;x<=24;x+=2)path('M'+x+' 8.02v3.53','#c6b899',.022);
  path('M-18.05 11.58H-2.35M2.35 11.58H18.05','#f8e6bd',.12);
  path('M-180 15.02H180','#e6cf87',.07,{'stroke-dasharray':'.85 1.15'});
  path('M-16 7.55H-.93M.93 7.55H16','#586958',.12);
  for(const x of [-19,19])for(let i=0;i<7;i++)rect(x-.64,11.77+i*.73,1.28,.32,'#ddd5bf');
  for(const [x,z,w] of [[-9.75,8.21,8.2],[10.5,8.23,8.9]]){
    rect(x-w/2,z-.46,w,.92,'#ac9674',{rx:.12});
    rect(x-w/2+.07,z-.39,w-.14,.78,'#7e906c',{rx:.15,stroke:'#637957','stroke-width':.035});
  }
  rect(-1.87,7.31,3.75,1.75,'#476656',{rx:.06,stroke:'#334e40','stroke-width':.055});
  for(let i=-3;i<=3;i++)rect(i*.5-.085,7.35,.17,1.63,'#78927b');
  path('M-1.87 9H1.87','#b69a63',.10);
  label(-1.51,7.03,'HOTEL ENTRANCE');
  for(const place of curbPlaces) {
    const p=stations[place];
    draw('circle',{cx:p.x,cy:p.z,r:.27,fill:'#e9ddbb',stroke:'#af9f78','stroke-width':.038});
  }
  const bay=vehicleRoutes.shuttleIn.at(-1);
  rect(bay.x-3,bay.z-.98,6,1.96,'none',{rx:.3,stroke:'#cbd5c9','stroke-width':.045,'stroke-dasharray':'.22 .16'});
  label(-8.4,9.7,'PASSENGER WAITING AREA');
  const original=draw('g',{'aria-label':'Original shared curb point'});
  const old=stations.curb;
  draw('circle',{cx:old.x,cy:old.z,r:.24,fill:'none',stroke:'#906550','stroke-width':.052},'',original);
  draw('path',{d:'M-.36 10.85h.72 M0 10.49v.72',stroke:'#906550','stroke-width':.047},'',original);
  const bus=draw('g',{});
  rect(-.98,-2.73,1.96,5.46,'#d9e2d5',{rx:.28,stroke:'#476459','stroke-width':.075},bus);
  rect(-.81,1.73,1.62,.65,'#729995',{rx:.12},bus);rect(-.76,-2.53,1.52,.3,'#839993',{rx:.06},bus);
  for(const side of [-.91,.77])for(const z of [-1.82,-.82,.18])rect(side,z,.14,.74,'#718b86',{rx:.03},bus);
  rect(-.42,-.91,.84,1.5,'#c3cdc0',{rx:.12},bus);
  const markers=['#a94f35','#496c83'].map((color,i)=>{
    const g=draw('g',{});
    draw('circle',{r:.295,fill:color,stroke:'#fffbec','stroke-width':.045},'',g);
    draw('text',{class:'initial',y:.106,'font-size':.32},names[i][0],g);
    return g;
  });
  let position=0,running=false,previous=null,request=0;
  const scrub=byId('curb-scrub'),play=byId('curb-play');
  function show() {
    const frame=frames[Math.round(position*(frames.length-1))];
    frame.people.forEach((p,i)=>{
      markers[i].style.display=p.x===undefined?'none':'';
      if(p.x!==undefined)markers[i].setAttribute('transform','translate('+p.x+' '+p.z+')');
      const status={waitShuttle:'Waiting',toShuttleDoor:'At the door',boardingShuttle:'Boarding',aboard:'Aboard'};
      byId(i?'curb-clara':'curb-luca').textContent=status[p.state]??p.state;
    });
    if(frame.shuttle) {
      const {x,z,facing}=frame.shuttle;
      bus.setAttribute('transform','translate('+x+' '+z+') rotate('+(-facing*180/Math.PI)+')');
    }
    bus.style.display=frame.shuttle?'':'none';
    const count=frame.people.filter(p=>p.state==='aboard').length;
    byId('curb-status').textContent=({inbound:'Approaching',boarding:'At the curb',outbound:'Departing'})[frame.shuttle?.state]??(count===2?'Departed':'Due at 10:09');
    byId('curb-count').textContent=String(count);
    const [a,b]=frame.people;
    byId('curb-gap').textContent=a.state==='waitShuttle' && b.state==='waitShuttle'?Math.hypot(a.x-b.x,a.z-b.z).toFixed(2)+' m':'—';
    const seconds=Math.round((frame.minute%1440)*60);
    const time=[Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
    byId('curb-clock').textContent=time;
    scrub.setAttribute('aria-valuetext',time);
    scrub.value=String(position);
    play.textContent=running?'Pause':position===1?'Replay':'Play';
    play.setAttribute('aria-pressed',String(running));
  }
  function tick(now) {
    if(!running)return;
    if(previous!==null)position=Math.min(1,position+(now-previous)*12/((end-start)*60000));
    previous=now;if(position===1)running=false;show();
    if(running)request=requestAnimationFrame(tick);
  }
  function pause(){running=false;previous=null;cancelAnimationFrame(request);}
  play.onclick=()=>{if(running)pause();else{if(position===1)position=0;running=true;previous=null;request=requestAnimationFrame(tick);}show();};
  byId('curb-restart').onclick=()=>{pause();position=0;show();};
  scrub.oninput=()=>{pause();position=Number(scrub.value);show();};
  byId('curb-original').onchange=e=>{original.style.display=e.target.checked?'':'none';};
  show();window.__curbStudyReady=true;
}

if(typeof document!=='undefined')openStudy();
