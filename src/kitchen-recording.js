import { createSimulation, DEFAULT_SEED } from './sim.js';
import { dishes } from './dining-menu.js';

const chapters = {
  checking:'dock', carrying:'dock', received:'dock', inspecting:'store', stored:'store',
  picked:'ticket', prepping:'prep', cooking:'prep', plated:'pass', collected:'pass', served:'table',
};

// Trace custody by case until the ingredients are picked, then by the ticket.
// Opening stock and other tickets being cooked alongside the featured dish are excluded.
export function kitchenRecording() {
  const sim=createSimulation(DEFAULT_SEED,{startMinute:390});
  const shipment=sim.snapshot().kitchen.shipment;
  const cases=new Set(shipment.crates.map(c=>c.id));
  const history=[];
  let readThrough=-1;
  for(let tick=0;tick<=120;tick++) {
    const snap=sim.snapshot();
    history.push(...snap.kitchen.trace.filter(e=>e.minute>readThrough).reverse());
    readThrough=snap.minute;
    const pickups=history.filter(e=>e.stage==='picked' && cases.has(e.lot));
    const served=history.find(e=>e.stage==='served' && /^table/.test(e.station) && pickups.some(p=>p.order===e.order));
    if(served) {
      const pick=pickups.find(e=>e.order===served.order);
      const crate=shipment.crates.find(c=>c.id===pick.lot);
      const events=history.filter(e=>e.minute<=served.minute && Object.hasOwn(chapters,e.stage) &&
        (e.order===null ? e.lot===pick.lot : e.order===pick.order && (e.stage!=='picked' || e.lot===pick.lot)));
      // One visit to a shelf can collect several ingredients for the same plate.
      const moments=[];
      for(const e of events) {
        let moment=moments.at(-1);
        if(moment?.stage!==e.stage || moment.minute!==e.minute || moment.station!==e.station) {
          moment={...e,chapter:chapters[e.stage],ingredients:[]};
          moments.push(moment);
        }
        if(e.ingredient)moment.ingredients.push({name:e.ingredient,units:e.units});
      }
      const diner=snap.agents.find(a=>a.name===pick.guest && a.meal?.dish===pick.dish);
      const servedSeat=served.station.replace(/Serve$/,'');
      return {shipment:shipment.id, supplier:shipment.supplier, lot:pick.lot, store:crate.store,
        order:pick.order, guest:pick.guest, guestId:diner?.id, seat:servedSeat, dish:pick.dish,
        dishName:dishes[pick.dish].name, moments, start:moments[0].minute, end:served.minute+1.2};
    }
    sim.advance(5);
  }
  throw new Error('The opening shipment did not reach a dining table.');
}

export function kitchenMoment(recording,minute) {
  return recording.moments.findLast(e=>e.minute<=minute+1e-7)??recording.moments[0];
}

export function nextKitchenMinute(recording,minute,seconds,moving) {
  const next=recording.moments.find(e=>e.minute>minute+1e-7)?.minute??recording.end;
  const event=kitchenMoment(recording,minute);
  const rate=event.stage==='stored' ? 15 : moving ? .12 : .65;
  return Math.min(next,minute+seconds*rate);
}
