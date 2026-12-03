import { createSimulation } from './sim.js';
export const START = 640, END = 700;
export const seats = ['lounge','lounge2'];
export const clock = value => String(Math.floor(value/60)).padStart(2,'0')+':'+String(Math.floor(value+1e-7)%60).padStart(2,'0');

// Sample the production simulation at its operational tick. Keep only the slice
// of each snapshot visible in the lounge and the changes needed for its register.
export function loungeReplay() {
  const sim=createSimulation(undefined,{startMinute:START}), frames=[],history=[];
  let previous=[];
  for(let tick=0;tick<=(END-START)*10;tick++) {
    if(tick)sim.advance(.1);
    const snap=sim.snapshot({details:false}),minute=START+tick/10;
    const claims=seats.map(id=>snap.agents.filter(a=>a.destination===id));
    const register=claims.map(people=>people.map(p=>({name:p.name,id:p.id,state:p.moving?'Approaching':p.pose==='sit'?'Seated':'Arriving'})));
    register.forEach((entries,i)=>{
      const current=entries.map(e=>e.id+e.state).join('|');
      if(current===previous[i])return;
      if(entries.length)history.push({minute,seat:i,text:entries.map(e=>e.name+' · '+e.state).join(', ')});
      else if(previous[i])history.push({minute,seat:i,text:'Seat released'});
      previous[i]=current;
    });
    const people=snap.agents.filter(a=>a.x>6.3&&a.x<14.5&&a.z>2.5&&a.z<7.55);
    frames.push({people,register,historyEnd:history.length});
  }
  return {frames,history};
}
