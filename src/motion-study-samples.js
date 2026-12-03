import { createSimulation } from './sim.js';
import { furnishings } from './world-architecture.js';

const stations = {
  kitchen: [
    { id: 'chef', station:'kitchen', pose: 'idle', title: 'Between orders' },
    { id: 'chef', state:'cooking', pose: 'work', title: 'Preparing breakfast' },
  ],
  bar: [
    { id: 'bar', station:'bar', pose: 'idle', title: 'Between orders' },
    { id: 'bar', state:'cooking', workMethod:'shake', pose: 'work', title: 'Mixing a drink' },
  ],
  reception: [
    { id: 'front', station:'reception', pose: 'idle', title: 'At the desk' },
    { id: 'front', pose: 'work', title: 'Settling a folio' },
  ],
  housekeeping: [
    { id: 'cleaner', station:'laundry', pose: 'idle', title: 'At the laundry' },
    { id: 'cleaner', state: 'cleaning', pose: 'work', title: 'Making the bed' },
  ],
  dinner: [
    { id:'g21',state:'eating',minute:1128,title:'Roast and sparkling wine' },
    { id:'g26',state:'eating',minute:1128,title:'Market greens at a shared table' },
  ],
  breakfast: [
    { id:'g4',state:'eating',minute:493,title:'Berry tart and juice' },
    { id:'g9',state:'eating',minute:493,title:'Croissant and coffee' },
  ],
  guests: [
    { id: 'g1', state: 'waitShuttle', title: 'Waiting for the shuttle' },
    { id: 'g1', state: 'inRoom', title: 'Reading in the room' },
  ],
};

function closest(props, person, predicate) {
  return props.filter(predicate).sort((a, b) =>
    Math.hypot(a.x - person.x, a.z - person.z) - Math.hypot(b.x - person.x, b.z - person.z))[0];
}

function stationFurniture(props, person) {
  const near = predicate => closest(props, person, predicate);
  const one = id => near(p => p.id === id);
  switch (person.station) {
    case 'kitchen': return [one('cast-iron-gas-range')];
    case 'bar': return [one('fluted-cocktail-bar-counter')];
    case 'reception': return [one('curved-reception-desk')];
    case 'laundry': return [one('commercial-front-load-washer')];
  }
  if (person.station?.startsWith('table')) return [one('wrought-iron-bistro-table')];
  if (person.state === 'cleaning') return [near(p => p.id.endsWith('-bed'))];
  if (person.state === 'inRoom') return [one('folding-teak-bistro-chair'), near(p => p.suite && (p.id==='travertine-coffee-table' || p.id==='modern-writing-desk'))];
  return [];
}

function roomServiceSamples() {
  const simulation=createSimulation();
  simulation.requestRoomService();
  const samples=[];
  for (let step=0; step<300 && samples.length<2; step++) {
    const {agents,minute}=simulation.snapshot({details:false});
    const person=samples.length===0 ? agents.find(a=>a.role==='Server' && a.state==='handoff')
      : agents.find(a=>a.moving && a.state==='toRoomMeal');
    if (person) samples.push({person, minute, props:[], title:samples.length?'Taking the tray inside':'Offering the tray'});
    simulation.advance(.1);
  }
  if (samples.length!==2) throw new Error('Missing room-service tray handoff');
  return samples;
}

// Keep the shown pose, heading, floor height and furniture alignment tied to the actual first shift.
export function collectMotionSamples() {
  const props = furnishings();
  const result = Object.fromEntries(Object.keys(stations).map(key => [key, []]));
  const pending = Object.entries(stations).flatMap(([key, pair]) =>
    pair.map((sample, index) => ({ ...sample, key, index })));
  const simulation = createSimulation(undefined, { startMinute: 427 });
  for (let tick = 4270; pending.length && tick < 14400; tick++) {
    const minute=tick/10;
    const { agents } = simulation.snapshot({details:false});
    for (let i = pending.length - 1; i >= 0; i--) {
      const request = pending[i];
      if(request.minute && minute<request.minute)continue;
      const person = agents.find(a => a.id === request.id && !a.moving &&
        (!request.workMethod || request.workMethod===a.workMethod) && (!request.station || a.station===request.station) && (!request.pose || a.pose === request.pose) && (!request.state || a.state === request.state));
      if (!person) continue;
      result[request.key][request.index] = {
        person, title: request.title, minute, props: stationFurniture(props, person),
      };
      pending.splice(i, 1);
    }
    simulation.advance(.1);
  }
  if (pending.length) throw new Error('Missing hotel motion sample for ' + pending[0].key);
  result.trays=roomServiceSamples();
  return result;
}
