import { driverActivity, motoristNeeds } from './sim-drivers.js';
import { journeyAfter } from './onward-travel.js';
import { DAY } from './sim-motion.js';
import { offsiteLife } from './staff-roster.js';

export function createLifeLog() {
  const histories=new Map();
  const visitors=new Map(),journeys=new Map();
  let now=0;
  function observe(id,minute,activity) {
    if(!activity)return;
    let history=histories.get(id);
    if(!history){history=[];histories.set(id,history);}
    if(history[0]?.activity===activity)return;
    history.unshift({minute,activity});
  }
  function update(s) {
    now=s.now;
    for(const a of s.employees){
      if(a.onSite)observe(a.id,s.now,a.activity);
      else if(s.tick%10===0 || !histories.has(a.id) || a.lastLeft===s.now)
        observe(a.id,s.now,offsiteLife(a.profile,s.now,a.lastLeft).activity);
    }
    for(const g of s.guests){
      if(g.role==='Guest' && !g.left){
        if(!visitors.has(g.id) && g.state==='fromCurb'){
          observe(g.id,now-24,'Collecting bags at Central station');
          observe(g.id,now-13,'Taking the shuttle to Juniper House');
        }
        visitors.set(g.id,g);
      }
      observe(g.localId??g.id,s.now,g.activity);
    }
    for(const a of s.locals)if(!a.onSite && a.updated===s.now)observe(a.id,s.now,a.activity);
    for(const d of s.drivers) if(d.updated===s.now) observe(d.profile.id,s.now,d.life.activity);
    for(const v of s.vehicles) if(v.kind.startsWith('traffic')){
      if(!visitors.has(v.driver.id))observe(v.driver.id,now-8,'Setting out from '+v.driver.origin);
      visitors.set(v.driver.id,v);
      observe(v.driver.id,s.now,driverActivity(v));
    }
    for(const [id,a] of visitors)if(a.left){
      visitors.delete(id);
      journeys.set(id,journeyAfter(a.driver?{...a.driver,needs:motoristNeeds(a.driver,now)}:a,now));
    }
    // A busy kitchen can have over 400 transitions in one shift.
    // Retain by elapsed time so the morning is still there at closing.
    if(s.tick%600===0){
      for(const [id,trip] of journeys)if(now-trip.start>=DAY)journeys.delete(id);
      for(const [id,entries] of histories) {
        while(entries.length && now-entries.at(-1).minute>1440)entries.pop();
        if(!entries.length)histories.delete(id);
      }
    }
  }
  function read(id,limit=6) {
    const trip=journeys.get(id);
    const away=trip && now-trip.start<DAY ? trip.stops.filter(e=>e.minute<=now).reverse() : [];
    return away.concat(histories.get(id)??[]).slice(0,Math.max(0,limit))
      .filter(e=>now-e.minute<=DAY).map(({minute,activity})=>({minute,activity}));
  }
  const away=id=>{
    const trip=journeys.get(id);
    return trip && now-trip.start<DAY ? trip.current(now) : null;
  };
  function departedGuests(){
    const people=[];
    for(const [id,trip] of journeys)if(trip.role==='Guest' && now-trip.start<DAY)people.push(trip.current(now));
    return people;
  }
  return {update,read,away,departedGuests};
}
