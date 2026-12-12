import { dishes } from './dining-menu.js';
import { advanceBatch } from './sim-kitchen-batches.js';
import { STEP, send, hold, post } from './sim-motion.js';
import { storeDetails, pickIngredients, recordKitchen, replaceExpiredParts } from './sim-kitchen.js';
import { barSeats, barServeStation } from './sim-behavior.js';
import { stationClaimed } from './sim-spatial.js';

const preparation = {
  croissant:['Grinding coffee and setting out the croissant','Warming the croissant'],
  muffin:['Brewing tea and setting out the muffin','Warming the muffin'],
  tart:['Filling the tart shell with berries',''],
  sandwich:['Slicing the bread and layering deli meat',''],
  greens:['Washing, trimming and dressing market greens',''],
  nigiri:['Portioning chilled fish and shaping the rice',''],
  roast:['Carving a portion from the slow-roasted joint','Finishing the roast and its jus'],
  fizz:['Measuring pressed juice and adding soda','Mixing a citrus fizz'],
  wine:['Choosing a glass and opening the house white','Pouring the house white'],
};

function crateWork(s,worker) {
  if (worker.state==='idle') {
    const lot=s.kitchen.lots.find(l=>l.location==='receiving');
    if(!lot)return false;
    lot.location='assigned';worker.crate=lot.id;
    send(worker,'receiving','collectCrate','Going to inspect the '+lot.store+' case');
    return true;
  }
  if(!worker.crate)return false;
  const lot=s.kitchen.lots.find(l=>l.id===worker.crate);
  const info=storeDetails[lot.store];
  if(worker.state==='collectCrate') {
    recordKitchen(s,worker,'inspecting','Inspecting the '+lot.store+' case at receiving',{lot});
    hold(worker,'sortCrate',lot.store==='cold'?'Checking chilled ingredients and use-first dates':'Opening the dry case and checking labels',.8,'work');
  } else if(worker.state==='sortCrate') {
    worker.remaining-=STEP;
    if(worker.remaining>1e-6 || stationClaimed(s,worker,info.station))return true;
    lot.location='carried';
    send(worker,info.station,'shelveCrate','Carrying ingredients to the '+info.name.toLowerCase(),'carry');
  } else if(worker.state==='shelveCrate') {
    hold(worker,'stockShelves','Dating the case and rotating older stock forward',.6,'work');
  } else if(worker.state==='stockShelves') {
    worker.remaining-=STEP;
    if(worker.remaining>1e-6)return true;
    lot.location='stored';worker.crate=null;
    s.kitchen.nextExpiry=Math.min(s.kitchen.nextExpiry,lot.expiresAt);
    recordKitchen(s,worker,'stored','Stored dated ingredients in the '+info.name.toLowerCase(),{lot});
    hold(worker,'idle','Checking the kitchen ticket rail',0);
  }
  return true;
}
// These two landing places are shared by the chef and the server. A server
// walking up to collect a ticket still needs its plate to stay at the pass.
export function nextPassPlace(orders) {
  const inUse=new Set(orders.filter(o=>['Preparing','Ready at pass','Collecting'].includes(o.status)).map(o=>o.passPlace));
  return [0,1].find(i=>!inUse.has(i));
}

function fetchNext(s,worker,order,isBar) {
  const next=order.reservation.find(part=>!part.picked);
  if(next) {
    const info=storeDetails[next.store];
    if(stationClaimed(s,worker,info.station)){
      // Wait at our own bench, releasing any previous shelf. Otherwise
      // two recipes with opposite picking orders can block one another.
      const wait='Waiting for space at the '+info.name.toLowerCase();
      if(worker.state!=='waitForStore')send(worker,isBar?'bar':'prepBench','waitForStore',wait,order.reservation.some(p=>p.picked)?'carry':'walk');
      return;
    }
    send(worker,info.station,'fetchIngredient','Collecting ingredients from the '+info.name.toLowerCase(),order.reservation.some(p=>p.picked)?'carry':'walk');
  } else {
    send(worker,isBar?'bar':'prepBench','prepareDish','Taking ingredients to the '+(isBar?'bar':'prep bench'),'carry');
  }
}

export function advanceCook(s,worker,isBar,menu,serve) {
  if(!worker.duty || worker.moving)return;
  if(worker.state==='returnStaff') hold(worker,'idle',isBar?'Tending the bar':'Checking the kitchen tickets',0);
  if(!isBar && crateWork(s,worker))return;
  // Only a ticket we can actually fill takes priority over starting a batch.
  // A spoiled roast or rice reservation may need that batch to proceed.
  const ticket=worker.state==='idle' && s.orders.find(o=>
    o.status==='Ordered' && (o.kind==='Bar')===isBar && replaceExpiredParts(s,o));
  if(!isBar && advanceBatch(s,worker,Boolean(ticket)))return;
  if(worker.state==='idle') {
    const order=ticket;
    if(!order) {
      if(!isBar && worker.station!=='kitchen') send(worker,'kitchen','returnStaff',worker.station==='passShelf'?'Returning from the plating pass':'Returning to the kitchen range');
      return;
    }
    if(!isBar){
      const place=nextPassPlace(s.orders);
      if(place===undefined) {
        if(worker.station!=='kitchen') send(worker,'kitchen','returnStaff','Returning to the kitchen range');
        return;
      }
      order.passPlace=place;
    }
    worker.task=order.id;
    order.status=isBar?'Mixing':'Preparing';
    order.readyAt=Math.max(s.now+1.4, (order.seatedAt ?? s.now)+menu[order.kind].prep);
    fetchNext(s,worker,order,isBar);
    return;
  }
  if(!worker.task)return;
  const order=s.orders.find(o=>o.id===worker.task);
  if(!order)return;
  const [prep,finish]=preparation[order.dish];
  switch(worker.state) {
    case 'waitForStore':
      fetchNext(s,worker,order,isBar);
      break;
    case 'fetchIngredient': {
      const store=order.reservation.find(p=>!p.picked).store;
      if(!replaceExpiredParts(s,order)){
        order.status='Ordered';worker.task=null;
        hold(worker,'idle','Awaiting fresh stock for the ticket',0);
        break;
      }
      pickIngredients(s,worker,order,store);
      hold(worker,'gatherIngredient','Measuring ingredients for '+dishes[order.dish].name,.25,'work');
      break;
    }
    case 'gatherIngredient':
      worker.remaining-=STEP;
      if(worker.remaining<=1e-6)fetchNext(s,worker,order,isBar);
      break;
    case 'prepareDish': {
      if(order.reservation.some(r=>!r.picked) || order.consumed)throw new Error('Incomplete or duplicated recipe');
      s.stock.food--;order.consumed=true;
      post(s,'ingredients',dishes[order.dish].name+' · ingredients',-menu[order.kind].cost);
      recordKitchen(s,worker,'prepping',prep,{order});
      worker.workMethod=isBar?(order.dish==='wine'?'winePrep':'measure'):null;
      const remaining=Math.max(.4,order.readyAt-s.now-.7);
      hold(worker,'portionDish',prep,finish?remaining*.35:remaining,'work');
      break;
    }
    case 'portionDish':
      worker.remaining-=STEP;
      if(worker.remaining>1e-6)break;
      worker.workMethod=null;
      if(finish)send(worker,isBar?barServeStation(order.seat):'kitchen','finishDish',isBar?'Setting the drink on the bar':'Taking the portion to the range','carry');
      else send(worker,'passShelf','plateDish','Taking the prepared dish to the pass','carry');
      break;
    case 'finishDish':
      worker.workMethod=isBar?(order.dish==='wine'?'pour':'shake'):(order.dish==='roast'?'skillet':'oven');
      recordKitchen(s,worker,isBar?'mixing':'cooking',finish,{order});
      hold(worker,'cooking',finish,Math.max(.3,order.readyAt-s.now-(isBar?0:.6)),'work');
      break;
    case 'cooking':
      worker.remaining-=STEP;
      if(worker.remaining>1e-6)break;
      worker.workMethod=null;
      if(isBar) {
        serve(s,order,s.guests.find(g=>g.id===order.guestId));
        worker.task=null;hold(worker,'idle','Checking glassware at the bar',0);
      }else send(worker,'passShelf','plateDish','Taking the finished dish to the pass','carry');
      break;
    case 'plateDish':
      hold(worker,'dressPlate','Plating '+dishes[order.dish].name,.4,'work');
      break;
    case 'dressPlate':
      worker.remaining-=STEP;
      if(worker.remaining>1e-6)break;
      order.status='Ready at pass';
      recordKitchen(s,worker,'plated','Plated '+dishes[order.dish].name+' at the pass',{order});
      worker.task=null;hold(worker,'idle','Checking the kitchen ticket rail',0);
      break;
  }
}

export function advanceClearing(s,worker,isBar) {
  if (worker.state==='idle') {
    const due=Object.entries(s.tableClear).find(([seat,v])=>barSeats.includes(seat)===isBar && v.start!=null && v.start+.65<=s.now);
    if(!due)return;
    const [seat]=due;
    worker.clearSeat=seat;
    send(worker,isBar?barServeStation(seat):seat+'Serve','busTable',isBar?'Collecting the empty glass':'Collecting the used place settings');
  } else if(worker.state==='busTable') {
    // Give diners time to leave the aisle, clear and wipe it before offering the seat again.
    const job=s.tableClear[worker.clearSeat];
    hold(worker,'wipeTable',isBar?'Washing the glass and wiping the bar':'Clearing plates and resetting the table',Math.max(1.3,job.start+3-s.now),'work');
  } else if(worker.state==='wipeTable') {
    worker.remaining-=STEP;
    if(worker.remaining>1e-6)return;
    const job=s.tableClear[worker.clearSeat];
    recordKitchen(s,worker,'cleared','Cleared and reset '+(isBar?'the bar seat':worker.clearSeat),{order:job.order});
    delete s.tableClear[worker.clearSeat];worker.clearSeat=null;
    if(isBar)hold(worker,'idle','Checking glassware at the bar',0);
    else {
      worker.usedDishes=job.settings.map(setting=>setting.dish);
      send(worker,'service','returnStaff','Returning the used dishes to the wash-up area','carry');
    }
  }
}
