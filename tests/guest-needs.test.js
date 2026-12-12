import assert from 'node:assert/strict';
import test from 'node:test';
import { createSimulation } from '../src/sim.js';
import { advanceGuestNeeds, guestNeeds, prefersRoomService, rememberVisit, startGuestNeeds, wantsService } from '../src/guest-needs.js';
import { localVisit } from '../src/guest-habits.js';
import { advanceLocals } from '../src/local-life.js';
import { personalityFor } from '../src/human-mind.js';

test('an order does not feed a guest, drinks do not replace meals and pressure changes the next decision', () => {
  const g={number:2,role:'Guest',state:'atMeal',order:12,meals:new Set()};
  const s={now:1130,guests:[g]};
  startGuestNeeds(s,g);
  const pressure=()=>guestNeeds(g,s.now);
  const before=pressure();
  function spend(minutes) {
    for(let i=0;i<minutes*10;i++) {
      s.now+=.1;
      advanceGuestNeeds(s,g);
    }
  }
  spend(8);
  assert(pressure().hunger>before.hunger);
  g.state='eating';
  g.meal={kind:'Bar',duration:16};
  spend(16);
  assert(pressure().hunger>before.hunger);
  assert(pressure().thirst<before.thirst);
  assert(wantsService(g,'Dinner',s.now));
  g.state='inRoom';
  g.needs.social=20;
  g.needs.fatigue=10;
  assert(!prefersRoomService(g,'Dinner',s.now));
  g.needs.fatigue=80;
  assert(prefersRoomService(g,'Dinner',s.now));
  g.state='eating';
  g.meal={kind:'Room service',duration:24};
  spend(12);
  const half=pressure();
  assert(half.hunger>0 && half.hunger<before.hunger);
  spend(12);
  assert(!wantsService(g,'Dinner',s.now));
  assert(pressure().hunger<half.hunger);
  const copy=pressure();
  copy.hunger=100;
  assert.notEqual(pressure().hunger,100);
});

test('a returning neighbour keeps their personality, appetite and memory of being turned away',()=>{
  const s={now:755,tick:7550};
  advanceLocals(s);
  const first={...localVisit(s.now,'Lunch'),number:18,waitAt:s.now,lastServed:-1000,visitKind:'Lunch'};
  startGuestNeeds(s,first);
  advanceLocals(s);
  first.needs.hunger=63;
  s.now+=12;s.tick+=120;
  rememberVisit(s,first);
  advanceLocals(s);
  const through=minute=>{while(s.now<minute){s.now++;s.tick+=10;advanceLocals(s);}};
  through(798);
  const afterLunch=first.needs.hunger;
  assert(afterLunch<25,'A missing lunch was made up at the corner café');
  through(895);
  const second={...localVisit(s.now,'Afternoon tea'),number:506};
  const wait=second.waitLimit;
  startGuestNeeds(s,second);
  assert.equal(first.localId,second.localId);
  assert.equal(personalityFor(first),personalityFor(second));
  assert.equal(second.needs,first.needs);
  assert(second.needs.hunger>afterLunch);
  assert(second.waitLimit<wait);
  assert.equal(s.locals.filter(l=>l.id===second.localId).length,1);
});

test('early checkout, luggage, drinks, room habits and the next morning in town follow the actual stay',()=>{
  const sim=createSimulation(147,{startMinute:390});
  const observed=new Set(), meals=new Map(), windows=new Map(), luggage=new Set(), washed=new Set();
  let lastNight, dawn;
  for(let minute=390;minute<=2220;minute+=2) {
    const snap=sim.snapshot();
    for (const a of snap.agents.filter(a=>a.role==='Guest'||a.role==='Diner')) {
      assert(a.needs.intent?.length,a.name);
      for (const key of ['hunger','thirst','fatigue','hygiene','social']) {
        const n=a.needs[key];
        assert(Number.isInteger(n)&&n>=0&&n<=100,a.name+' '+key);
      }
      if (/packed breakfast/.test(a.activity)) observed.add('travel food');
      if (/refilling a bottle/.test(a.activity)) {
        assert.equal(a.station,'room'+a.room+'Bath');
        observed.add('water');
      }
      if (/chilled drink/.test(a.activity)) {
        assert.equal(a.station,'room'+a.room+'Nook');
        assert(snap.ledger.some(l=>l.label===a.name+' · Room '+a.room+' · minibar refreshment'));
        observed.add('minibar');
      }
      if (/waiting for luggage/.test(a.activity)) luggage.add(a.id);
      if (a.state==='washingUp' && minute<580) washed.add(a.id);
      if (minute<600 && a.role==='Guest' && a.meal?.kind==='Breakfast') {
        assert(washed.has(a.id),a.name+' should freshen up before breakfast, even after delayed luggage');
      }
      if (/Unpacking/.test(a.activity) && luggage.has(a.id)) {
        assert(snap.events.some(e=>e.text.includes('delivered luggage to room '+a.room)) ||
          sim.life(a.id).some(e=>e.activity.includes('Carrying luggage to the room')));
        observed.add('bags');
      }
      if (a.state==='suiteHabit' && /rear window/.test(a.activity)) {
        const last=windows.get(a.id);
        if (last && minute-last>6) assert(minute-last>140,'repeating the same window visit');
        windows.set(a.id,minute);
      }
    }
    const walkers=snap.agents.filter(a=>['atGarden','toGarden','fromGarden'].includes(a.state));
    assert(walkers.length<=1,'one standing place at the creek');
    if(walkers.length) observed.add('garden');
    const room=snap.rooms.find(r=>r.guest==='Isla Grant');
    if(minute===1438)lastNight=room.needs;
    if(minute===1800)dawn=room.needs;
    if (minute>1440 && room.routine.phase==='away' && /breakfast|lunch/.test(room.activity)) {
      const meal=room.activity.includes('breakfast')?'breakfast':'lunch';
      const history=meals.get(meal)??[];
      history.push(room.needs.hunger);
      meals.set(meal,history);
    }
    sim.advance(2);
  }
  assert(dawn.hunger>lastNight.hunger && dawn.fatigue<lastNight.fatigue);
  assert.deepEqual(observed,new Set(['travel food','water','minibar','bags','garden']));
  assert(windows.size>=2);
  for (const meal of ['breakfast','lunch']) {
    const history=meals.get(meal);
    assert(history?.length>=6 && history.at(-1)<history[0]-25,meal+' in town');
  }
});
