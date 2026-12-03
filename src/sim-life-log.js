import { driverActivity } from './sim-drivers.js';
import { offsiteLife } from './staff-roster.js';

export function createLifeLog() {
  const histories=new Map();
  function observe(id,minute,activity) {
    if(!activity)return;
    let history=histories.get(id);
    if(!history){history=[];histories.set(id,history);}
    if(history[0]?.activity===activity)return;
    history.unshift({minute,activity});
    if(history.length>6)history.pop();
  }
  function update(s) {
    for(const a of s.employees){
      if(a.onSite)observe(a.id,s.now,a.activity);
      else if(s.tick%10===0 || !histories.has(a.id) || a.lastLeft===s.now)
        observe(a.id,s.now,offsiteLife(a.profile,s.now,a.lastLeft).activity);
    }
    for(const g of s.guests)observe(g.localId??g.id,s.now,g.activity);
    for(const v of s.vehicles)observe(v.driver.id,s.now,driverActivity(v));
    if(s.tick%600===0){
      const present=new Set([...s.employees.map(a=>a.id),...s.guests.map(g=>g.localId??g.id),...s.vehicles.map(v=>v.driver.id)]);
      for(const [id,entries] of histories)
        if(!present.has(id) && s.now-entries[0].minute>1440)histories.delete(id);
    }
  }
  return {update,read:id=>(histories.get(id)??[]).map(entry=>({...entry}))};
}
