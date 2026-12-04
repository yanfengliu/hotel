import { dishes } from './dining-menu.js';
import { tables } from './layout.js';
import { dropIn } from './sim-stays.js';
import { reservation, recordKitchen } from './sim-kitchen.js';
import { advanceCook, advanceClearing } from './sim-kitchen-work.js';
import { STEP, DAY, minuteOfDay, send, hold, restInRoom, roomStation, charge, note, post } from './sim-motion.js';
import { barSeats } from './sim-behavior.js';
import { releaseWaitSlot } from './sim-spatial.js';
import { recordExperience } from './sim-economics.js';

export const windows = [
  {name:'Breakfast', start:420, end:600}, {name:'Lunch',start:720,end:840},
  {name:'Dinner',start:1080,end:1260}, {name:'Bar',start:1020,end:1380},
];
const menu = {
  Breakfast:{price:17,cost:4,prep:4,eat:21},Lunch:{price:25,cost:4,prep:7,eat:29},
  Dinner:{price:39,cost:4,prep:9,eat:38},Bar:{price:12,cost:4,prep:2,eat:16},
  'Room service':{price:31,cost:4,prep:7,eat:24},
};

export function period(now) {
  const t=minuteOfDay(now);
  return windows.find(w=>t>=w.start && t<w.end)?.name ?? 'Between services';
}

// These returning neighbors meet at the later booking time. Each arrives on
// their existing schedule and has a separate ticket and check.
const meetings=new Map([[501,528],[528,528],[725,738],[738,738],[1090,1105],[1105,1105]]);
const tableOf=seat=>seat?.replace(/Opposite$/,'');
function availableTable(s,table) {
  return !s.guests.some(g=>tableOf(g.seat)===table) && !s.tableClear[table];
}
function seatFor(s,kind,meeting) {
  if(kind==='Room service')return null;
  if(kind==='Bar')return barSeats.find(seat=>availableTable(s,seat))??null;
  if(meeting!=null){
    const friend=s.orders.find(o=>o.meeting===meeting && o.kind===kind);
    if(friend){
      const seat=tableOf(friend.seat)+'Opposite';
      return s.guests.some(g=>g.seat===seat)?null:seat;
    }
  }
  return tables.find(t=>availableTable(s,t.id))?.id;
}

function begin(s,a,kind) {
  if(a.order || !['inRoom','walkIn','fromTown'].includes(a.state) || a.moving)return false;
  if(kind==='Room service' && a.state!=='inRoom')return false;
  const scheduled=a.role==='Diner'?meetings.get(minuteOfDay(a.waitAt)):null;
  const meeting=scheduled!=null?Math.floor(a.waitAt/DAY)*DAY+scheduled:null;
  const seat=seatFor(s,kind,meeting);
  if(kind!=='Room service' && !seat)return false;
  const recipe=reservation(s,kind,a.menuPreference??a.number,Math.floor(s.now/DAY));
  if(!recipe){s.kitchen.shortage=true;return false;}
  const order={id:++s.orderId,guestId:a.id,guest:a.name,room:a.room,kind,seat,meeting,
    ...recipe,minute:s.now,status:kind==='Room service'?'Ordered':'Taking seat',consumed:false,amount:menu[kind].price};
  s.orders.push(order);a.order=order.id;a.seat=seat??null;
  releaseWaitSlot(a,'diningWaitSlot');
  if(seat)send(a,seat,'toMeal',kind==='Bar'?'Walking to the bar':'Walking to '+kind.toLowerCase());
  else hold(a,'waitingRoom','Awaiting room service',0,'sit');
  if(kind==='Room service')note(s,'restaurant','Room '+a.room+' ordered room service');
  return true;
}

export function requestRoomMeal(s) {
  const t=minuteOfDay(s.now);
  if(t<420 || t>=1290)return {ok:false,message:'Room service operates from 07:00 to 21:30.'};
  const a=s.guests.find(g=>g.room && g.state==='inRoom' && !g.order && !g.moving && g.departAt-s.now>35);
  if(!a)return {ok:false,message:'No guest is currently available in their room.'};
  if(!begin(s,a,'Room service'))return {ok:false,message:'No unreserved kitchen portions remain.'};
  return {ok:true,message:'Room '+a.room+' ordered room service.'};
}

export function offerMeal(s,a) {
  const t=minuteOfDay(s.now);
  const day=Math.floor(s.now/DAY);
  for(const w of windows) {
    const offset = w.name==='Bar' ? 112+(a.number%4)*17 : 10+(a.number%7)*(w.name==='Breakfast'?10:9);
    if(t<w.start+offset || t>w.end-12 || s.now-a.lastServed<42) continue;
    if(w.name==='Bar' && a.number%2!==0) continue;
    const key=w.name+day;
    if(a.meals.has(key))continue;
    const kind=a.state==='inRoom' && w.name!=='Bar' && w.name!=='Breakfast' && (a.number+day+(w.name==='Dinner'?1:0))%4===0 ? 'Room service' : w.name;
    if(begin(s,a,kind)) {a.meals.add(key);return true;}
  }
  return false;
}

function serve(s,o,g) {
  o.servedAt=s.now;
  recordKitchen(s,o.kind==='Bar'?s.staff.bar:s.staff.server,'served','Served '+dishes[o.dish].name+' to '+g.name,{order:o});
  const roomDelivery=o.kind==='Room service';
  g.meal={dish:o.dish,kind:o.kind,duration:menu[o.kind].eat};
  charge(s,g,'food',o.kind,o.amount);
  if(roomDelivery) {
    o.status='Delivered';
    send(g,roomStation(g)+'Chair','toRoomMeal','Taking the tray to the writing table','carry');
  } else {
    o.status='Eating';
    hold(g,'eating',o.kind==='Bar'?'Enjoying a drink':'Having '+o.kind.toLowerCase(),menu[o.kind].eat,'sit');
  }
  s.metrics.meals++;
  if(roomDelivery)s.metrics.roomDeliveries++;
  if(o.kind==='Bar')s.metrics.drinks++;
  s.metrics.covers[o.kind]++;
  const wait = s.now - o.minute;
  if (wait <= 15) recordExperience(s, 4.7);
  else if (wait > 24) recordExperience(s, 3.5, o.kind + ' service took ' + Math.round(wait) + ' minutes');
  note(s,o.kind==='Bar'?'bar':'restaurant',o.kind+' served · '+(roomDelivery?'room '+g.room:g.name)+' · $'+o.amount);
}

const walkIns = new Map([
  [446,'Breakfast'],[468,'Breakfast'],[501,'Breakfast'],[528,'Breakfast'],[560,'Breakfast'],
  [725,'Lunch'],[738,'Lunch'],[755,'Lunch'],[773,'Lunch'],[788,'Lunch'],[810,'Lunch'],
  [1040,'Bar'],[1060,'Bar'],[1090,'Dinner'],[1105,'Dinner'],[1125,'Dinner'],[1142,'Dinner'],
  [1155,'Dinner'],[1174,'Dinner'],[1193,'Dinner'],[1221,'Dinner'],[1270,'Bar'],[1305,'Bar'],
]);

export function advanceMeals(s) {
  const visit=walkIns.get(minuteOfDay(s.now));
  if(visit)dropIn(s,visit);
  for(const g of s.guests) {
    if(!g.moving && g.state==='walkIn') {
      if(!begin(s,g,g.visitKind) && s.now-g.waitAt>(g.waitLimit??12)) {
        releaseWaitSlot(g,'diningWaitSlot');
        if (s.metrics.walkInDeclined != null) s.metrics.walkInDeclined++;
        recordExperience(s, 2.9, g.name + ' left the full ' + g.visitKind.toLowerCase() + ' service');
        send(g,'streetExit','leftOnFoot',g.leaveReason??'Leaving the busy restaurant');
      }
    }
    if(g.moving || !g.order)continue;
    const o=s.orders.find(x=>x.id===g.order);
    if(g.state==='toMeal') {
      if(o.meeting!=null && s.now<o.meeting){
        o.status='Waiting for companion';hold(g,'atMeal','Waiting for a friend',0,'sit');
      } else {
        o.status='Ordered';hold(g,'atMeal','Waiting for '+o.kind.toLowerCase(),0,'sit');
      }
    } else if(g.state==='atMeal' && o.status==='Waiting for companion' && s.now>=o.meeting){
      o.status='Ordered';hold(g,'atMeal','Waiting for '+o.kind.toLowerCase(),0,'sit');
    } else if(g.state==='toRoomMeal') {
      o.status='Eating';
      hold(g,'eating','Dining in room '+g.room,menu[o.kind].eat,'sit');
    } else if(g.state==='eating') {
      g.remaining-=STEP;
      if(g.role==='Diner' && g.remaining<=1.2 && g.remaining>1e-6) {
        g.activity='Settling the restaurant check';
      }
      if(g.remaining>1e-6)continue;
      const table=tableOf(g.seat);
      if(table) {
        const used=s.tableClear[table]??={start:null,settings:[]};
        used.settings.push({id:o.id,seat:g.seat,dish:o.dish,kind:o.kind,guestId:g.id});
        if(!s.guests.some(other=>other!==g && tableOf(other.seat)===table)) {
          used.start=s.now;used.order={id:o.id,dish:o.dish,guest:o.guest};
        }
      }
      g.seat=null;g.order=null;g.meal=null;g.lastServed=s.now;o.status='Complete';
      s.completedOrders.unshift({...o,completedAt:s.now});if(s.completedOrders.length>25)s.completedOrders.pop();
      s.orders=s.orders.filter(x=>x!==o);
      if(g.role==='Diner') {
        post(s,'payment',g.name+' · restaurant check',0,g.folio);
        s.finance.receivables-=g.folio;g.folio=0;s.metrics.walkInCovers++;
        send(g,'streetExit','leftOnFoot','Leaving after the meal');
      } else restInRoom(g);
    }
  }
  advanceCook(s,s.staff.chef,false,menu,serve);
  const bartender=s.staff.bar;
  advanceCook(s,bartender,true,menu,serve);
  if(bartender.duty && !bartender.moving)advanceClearing(s,bartender,true);
  if(bartender.duty && !bartender.moving && bartender.state==='idle' && bartender.station!=='bar') {
    send(bartender,'bar','returnStaff','Returning to the centre of the bar');
  }
  const server=s.staff.server;
  if(!server.duty || server.moving)return;
  if(server.state==='pickup') {
    const o=s.orders.find(x=>x.id===server.task);o.status='Out for service';
    recordKitchen(s,server,'collected','Collected '+dishes[o.dish].name+' at the pass',{order:o});
    const target=o.kind==='Room service'?'room'+o.room+'Door':o.seat+'Serve';
    send(server,target,'serve','Carrying '+o.kind.toLowerCase()+' to '+o.guest,'carry');
  } else if(server.state==='serve') {
    const o=s.orders.find(x=>x.id===server.task);
    const g=s.guests.find(x=>x.id===o.guestId);
    if(o.kind==='Room service' && g.state==='waitingRoom') {
      send(g,roomStation(g),'answerDoor','Answering the room-service knock');
      return;
    }
    if(g.moving || (g.station!==(o.seat??roomStation(g))))return;
    if(o.kind==='Room service') {
      g.facing=Math.atan2(server.x-g.x,server.z-g.z);
      server.facing=Math.atan2(g.x-server.x,g.z-server.z);
      hold(g,'receivingTray','Accepting the room-service tray',0);
    }
    hold(server,'handoff',o.kind==='Room service'?'Handing over room service':'Serving the table',0.7,'work');
  } else if(server.state==='handoff') {
    server.remaining-=STEP;
    if(server.remaining>1e-6)return;
    const o=s.orders.find(x=>x.id===server.task); serve(s,o,s.guests.find(x=>x.id===o.guestId));
    server.task=null;send(server,'service','returnStaff','Returning to the kitchen pass');
  } else if(server.state==='idle') {
    const o=s.orders.find(o=>o.status==='Ready at pass');
    if(o){o.status='Collecting';server.task=o.id;send(server,'passPickup','pickup','Collecting the plated meal at the pass');}
    else advanceClearing(s,server,false);
  } else if(server.clearSeat)advanceClearing(s,server,false);
}

export function serviceSnapshot(s) {
  const clean=o=>({id:o.id,guest:o.guest,kind:o.kind,passPlace:o.passPlace,dish:o.dish,dishName:dishes[o.dish].name,room:o.room,status:o.status,minute:o.minute,amount:o.amount});
  return {period:period(s.now),windows:windows.map(w=>({...w})), roomService:{start:420,end:1290},
    usedSettings:Object.values(s.tableClear).flatMap(job=>job.settings.map(setting=>({...setting}))),
    orders:s.orders.map(clean),recent:s.completedOrders.slice(0,9).map(clean),
    tables:tables.length,freeTables:tables.filter(t=>availableTable(s,t.id)).length};
}
