import test from 'node:test';
import assert from 'node:assert/strict';
import { createSimulation } from '../src/sim.js';
import { stations } from '../src/layout.js';
import { advancePath } from '../src/sim-motion.js';
import { advanceStaff, deskAvailable, initializeStaff, staffSnapshot } from '../src/sim-staff-life.js';
import { posts, roster } from '../src/staff-roster.js';

test('each named employee travels, works and rests under one identity over successive days', () => {
  const sim=createSimulation(147,{startMinute:390});
  const track=new Map(roster.map(p=>[p.id,{phases:new Set(),last:null}]));
  for (let minute=0;minute<2880;minute++) {
    const snap=sim.snapshot();
    assert.equal(snap.staff.length,roster.length);
    assert.equal(new Set(snap.staff.map(a=>a.id)).size,roster.length);
    const occupiedBenches=new Set();
    for (const a of snap.staff) {
      const entry=track.get(a.id),past=entry.last,actor=snap.agents.find(v=>v.id===a.id);
      assert.equal(a.name,roster.find(r=>r.id===a.id).name);
      assert.equal(Boolean(actor),a.onSite);
      entry.phases.add(a.phase);
      if (!a.onSite) {
        assert.ok(!a.paid && a.location && a.activity);
        if(past && !past.onSite) assert.equal(a.paidMinutes,past.paidMinutes);
      } else {
        assert.equal(actor.name,a.name);
        if(past && !past.onSite) assert.ok(Math.abs(actor.x)>70,'clock-ins start at the edge of town');
        if(actor.state==='onBreak') {
          assert.equal(actor.pose,'sit');
          assert.equal(actor.station.startsWith('staff'),true);
          assert.equal(actor.x,stations[actor.station].sitAt.x);
          assert.ok(!occupiedBenches.has(actor.station),'one employee per seat');
          occupiedBenches.add(actor.station);
          assert.equal(a.paid,a.phase==='Rest break');
        }
      }
      entry.last=a;
    }
    sim.advance(1);
  }
  for(const p of roster) {
    const phases=track.get(p.id).phases;
    for(const phase of ['On shift','Commuting','Arriving','Rest break','Sleeping'])
      assert.ok(phases.has(phase),p.name+' missed '+phase);
    if(p.mealAfter!==null) assert.ok(phases.has('Meal break'),p.name+' missed their meal');
  }
});

function testShift(minute) {
  const s={now:minute,staff:{},guests:[],orders:[],rooms:[],deskQueue:[],wages:0,events:[],sequence:0};
  initializeStaff(s);
  return s;
}
function tick(s,count=1) {
  for(let i=0;i<count;i++) {
    s.now=Math.round((s.now+.1)*10)/10;
    for(const a of s.employees) if(a.moving) advancePath(a,a.speed*.1);
    advanceStaff(s);
  }
}

test('a chef finishes their ticket, meets their named relief and physically leaves',()=>{
  const s=testShift(850);
  const leo=s.staff.chef,priya=s.employees.find(a=>a.id==='chef-late');
  leo.state='cooking';leo.task=95;
  tick(s,235);
  assert.equal(s.staff.chef,leo);assert.equal(leo.task,95);
  assert.equal(priya.state,'readyStaff');
  assert.equal(priya.station,'kitchenAisle');
  assert.ok(priya.onSite && leo.onSite);
  leo.state='idle';leo.task=null;
  tick(s);assert.equal(leo.state,'handingOver');assert.equal(priya.state,'takingOver');
  assert(Math.cos(leo.facing-priya.facing)<-.999);
  assert.equal(leo.pose,'idle');
  tick(s,13);assert.equal(s.staff.chef,priya);
  assert.equal(leo.state,'offShift');assert.equal(leo.paid,false);
  assert.ok(leo.onSite && leo.moving);
  tick(s,60);
  assert.ok(!leo.onSite && !staffSnapshot(s).find(a=>a.id===leo.id).paid);
});

test('a porter covers the seated receptionist and the night meal pauses for customers',()=>{
  const sim=createSimulation(147,{startMinute:490});
  let covered=0;
  for(let i=0;i<270;i++) {
    const snap=sim.snapshot();
    const front=snap.agents.find(a=>a.id==='front');
    if(front?.state==='onBreak') {
      const cover=snap.agents.find(a=>a.role==='Porter' && a.state==='coverDesk');
      assert.ok(cover,'relief is physically present before a receptionist sits');
      assert.equal(cover.station,'reception');covered++;
    }
    sim.advance(1);
  }
  assert.ok(covered>20,'daytime rest and meal both receive cover');
  const s=testShift(1390);
  const night=s.staff.front;
  assert.equal(night.name,'Noel Ward');
  night.breaks=[{kind:'meal',due:s.now,minutes:20}];
  tick(s);assert.equal(night.state,'deskMeal');
  assert.ok(deskAvailable(s));assert.ok(night.paid);
  s.deskQueue.push('guest');
  tick(s,100);assert.equal(night.remaining,20,'paused while dealing with customers');
  s.deskQueue.length=0;
  tick(s,204);
  assert.equal(night.state,'idle');
});

test('payroll accrues actual paid time including overlap, excluding unsupervised lunch and travel home',()=>{
  const s=testShift(390);
  for(let i=0;i<15500;i++) tick(s);
  const rosterTotal=staffSnapshot(s).reduce((sum,p)=>sum+p.paidMinutes*posts[p.post].wage/60,0);
  assert.ok(Math.abs(s.wages-rosterTotal)<.01);
  assert.ok(staffSnapshot(s).every(a=>a.breakMinutes>=6));
  assert.ok(s.events.some(e=>e.text.includes('handover')));
});
