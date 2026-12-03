import assert from 'node:assert/strict';
import test from 'node:test';
import { createSimulation } from '../src/sim.js';

test('residents use their own en-suite and bedside to prepare around sleep, check-in and their trip purpose',()=>{
  const sim=createSimulation(147,{startMinute:390});
  const habits=new Set(), departures=new Map(), packing=new Map();
  for(let i=0;i<1000;i++){
    const s=sim.snapshot();
    for (const a of s.agents.filter(a=>a.role==='Guest' && a.room)){
      const room=s.rooms.find(r=>r.id===a.room);
      assert.equal(room.guestId,a.id);
      if(a.state==='washingUp'){
        assert.equal(a.station,'room'+room.id+'Bath');
        assert.equal(a.pose,'work');
        habits.add(a.activity.includes('breakfast')?'morning wash':'evening wash');
      }
      if(a.state==='organizingBag'){
        assert.equal(a.station,'room'+room.id+'Bed');
        assert.equal(a.pose,'work');
        if(a.activity.startsWith('Packing')){
          assert.equal(a.activity,room.routine.purpose==='Business'?'Packing meeting notes and a notebook':'Packing water and a city guide');
          packing.set(a.id,s.minute);
          habits.add(room.routine.purpose+' preparation');
        }else habits.add('unpacking');
      }
      if(a.state==='toTown' && !departures.has(a.id)) departures.set(a.id,s.minute);
    }
    sim.advance(1);
  }
  assert.deepEqual(habits,new Set(['morning wash','evening wash','unpacking','Business preparation','Leisure preparation']));
  for(const [id,packed] of packing) assert.ok(departures.has(id) && departures.get(id)>packed,'Guest leaves with their day bag');
});

test('local residents keep their identity and wardrobe across visits and have individual reasons and finite waits',()=>{
  const sim=createSimulation(147,{startMinute:390});
  const sofia=new Map(),waits=new Set();
  let metFriend=false;
  for(let i=0;i<1440;i++){
    const s=sim.snapshot();
    for(const a of s.agents.filter(a=>a.role==='Diner')){
      assert.ok(a.visitReason);
      if(a.state==='walkIn')waits.add(Math.round(a.visitDeadline-s.minute));
      if(a.name==='Sofia Park')sofia.set(a.id,{reason:a.visitReason,model:a.model});
      if(a.name==='Noor Evans' && a.visitReason.includes('Felix Cole'))metFriend=true;
      assert.ok(!s.rooms.some(r=>r.guest===a.name),'Local visitors have their own identity apart from resident guests');
    }
    sim.advance(1);
  }
  assert.equal(sofia.size,2);
  assert.equal(new Set([...sofia.values()].map(a=>a.model)).size,1);
  assert.equal(new Set([...sofia.values()].map(a=>a.reason)).size,2);
  assert.ok(waits.size>3);
  assert.ok(metFriend);
});
