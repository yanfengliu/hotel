import test from 'node:test';
import assert from 'node:assert/strict';
import { createSimulation } from '../src/sim.js';
import { advanceTraffic } from '../src/sim-operations.js';
import { advanceBellhop, expireBellJobs } from '../src/sim-bellhop.js';
import { advanceStaffDuties } from '../src/sim-staff-duties.js';
import { person, DAY, STEP } from '../src/sim-motion.js';
import { roster } from '../src/staff-roster.js';

test('staff and regular drivers keep one day of work, meals and recovery between visits',()=>{
  const sim=createSimulation(147,{startMinute:390});
  const regular=['shuttle-am','shuttle-pm','supplier-am','supplier-pm'];
  const ids=[...regular,...roster.map(p=>p.id)];
  const stats=new Map(ids.map(id=>[id,{phases:new Set(),meals:[],drinks:[],sleep:[]}]));
  for(let minute=390;minute<390+DAY;minute+=2) {
    const snap=sim.snapshot();
    const everyone=[...snap.staff,...snap.drivers];
    assert.equal(new Set(everyone.map(a=>a.id)).size,everyone.length);
    const mealTeam=snap.staff.filter(a=>['chef','server'].includes(a.post) && a.phase.endsWith('break'));
    assert.ok(mealTeam.length<=1,'simultaneous food service breaks at '+minute);
    for(const a of everyone) {
      const n=a.needs;
      assert.ok(n.intent);
      for(const key of ['hunger','thirst','fatigue'])assert.ok(n[key]>=0 && n[key]<=100);
      const record=stats.get(a.id);
      if (!record)continue;
      record.phases.add(a.phase);
      if(a.phase==='Meal break')record.meals.push(n.hunger);
      if(a.phase==='Rest break')record.drinks.push(n.thirst);
      if(a.phase==='Sleeping')record.sleep.push(n.fatigue);
    }
    for(const d of snap.drivers){
      const v=snap.vehicles.find(v=>v.driver.id===d.id);
      assert.equal(d.onSite,Boolean(v));
      if(v) {
        assert.equal(d.activity,v.driver.activity);
        assert.equal(d.onFoot,v.driver.onFoot);
        assert.equal(d.onFoot,snap.agents.some(a=>a.id===d.id));
      }
    }
    sim.advance(2);
  }
  for(const [id,record] of stats){
    for(const phase of ['Commuting','Sleeping','Rest break']) assert.ok(record.phases.has(phase),id+' missed '+phase);
    const drops=values=>Math.max(...values)>Math.min(...values);
    assert.ok(drops(record.drinks),id+' never recovered on a water break');
    assert.ok(drops(record.sleep),id+' did not recover during sleep');
    if(id!=='cleaner-late')assert.ok(drops(record.meals),id+' did not eat on break');
    const events=sim.life(id,400);
    assert.ok(events.length>6 && events.length<=400);
    assert.ok(events.every(e=>e.minute>=390));
    assert.deepEqual(sim.life(id),events.slice(0,6));
  }
  const palms=sim.life('front-night',400).filter(e=>e.activity.includes('misting'));
  assert.equal(palms.length,1);
  const bridge=sim.life('maint',400).filter(e=>e.activity.includes('Inspecting garden bollards'));
  assert.ok(bridge.length>=1 && bridge.length<=2);
  sim.advance(120);
  assert.ok(sim.life('shuttle-am',400).every(e=>e.minute>=510));
});

test('a luggage promise expires while the porter is covering reception or diverted to a delivery',()=>{
  const porter=person('porter','Finn','Porter','hotel-bellhop-porter','bellCart');
  porter.profile={hours:480};porter.shiftStart=400;
  const guest={id:'g1',luggage:'waiting'};
  const job={guestId:'g1',roomId:'101',createdAt:480};
  const s={now:491,staff:{porter},deskCover:porter,bellQueue:[job],guests:[guest],rooms:[{id:'101',status:'occupied',guestId:'g1'}]};
  expireBellJobs(s);
  assert.equal(guest.luggage,'waiting');
  s.now=492;expireBellJobs(s);
  assert.equal(guest.luggage,'self');
  assert.equal(s.bellQueue.length,0);
  s.deskCover=null;guest.luggage='waiting';s.bellQueue.push({...job,createdAt:s.now});
  advanceBellhop(s,porter);
  assert.equal(guest.luggage,'delivery');
  s.supply={stage:'In transit'};
  advanceBellhop(s,porter);
  assert.equal(guest.luggage,'self');
  assert.equal(porter.bellJob,null);
});

test('the shuttle brakes for a full stop and gains speed only after closing the doors',()=>{
  const s={vehicles:[],nextThrough:Infinity,nextShuttle:409,guests:[],staff:{porter:{duty:false}}};
  const inbound=[],stopped=[],outbound=[];
  for(let tick=0;tick<50;tick++){
    s.now=409+tick*STEP;
    advanceTraffic(s);
    const v=s.vehicles[0];
    if(!v)continue;
    if(v.state==='inbound')inbound.push(v.speed);
    if(v.state==='boarding')stopped.push([v.x,v.z]);
    if(v.state==='outbound')outbound.push(v.speed);
  }
  assert.ok(inbound.at(-1)<inbound[0] && outbound.at(-1)>outbound[0]);
  assert.ok(stopped.length>=29 && stopped.every(([x,z])=>x===stopped[0][0] && z===stopped[0][1]));
});

test('porter paperwork and returns keep the crate bench clear while the chef is inspecting a case',()=>{
  const profile=roster.find(p=>p.id==='porter');
  const porter=person('porter',profile.name,'Porter','hotel-bellhop-porter','receivingLedger');
  Object.assign(porter,{profile,post:'porter',shiftStart:390,restlessness:1.2,completedDuties:{
    'polish-bellcart':730,'lobby-welcome':730,'west-strip':730,'receiving-audit':730,
  }});
  const chef=person('chef','Leo','Chef','artisan-chef','receiving');
  chef.state='sortCrate';
  const s={now:736,staff:{porter,chef},employees:[porter,chef]};
  advanceStaffDuties(s,porter);
  assert.equal(porter.state,'onDutyTask');
  assert.equal(porter.station,'receivingLedger');
  porter.remaining=STEP;
  advanceStaffDuties(s,porter);
  assert.equal(porter.dest,'receivingLedger');
});
