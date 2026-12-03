import { chooseDish, dishes } from './dining-menu.js';
import { tables } from './layout.js';
import { dropIn } from './sim-stays.js';
import { STEP, DAY, minuteOfDay, send, hold, restInRoom, roomStation, charge, note, post } from './sim-motion.js';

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
  return !s.guests.some(g=>tableOf(g.seat)===table) && (s.tableClear[table]??0)<=s.now;
}
function seatFor(s,kind,meeting) {
  if(kind==='Room service')return null;
  if(kind==='Bar')return availableTable(s,'barSeat')?'barSeat':null;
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
  const reserved=s.orders.filter(o=>!o.consumed).length;
  if(s.stock.food<=reserved)return false;
  const order={id:++s.orderId,guestId:a.id,guest:a.name,room:a.room,kind,seat,meeting,
    dish:chooseDish(kind,a.number,Math.floor(s.now/DAY)),minute:s.now,status:kind==='Room service'?'Ordered':'Taking seat',consumed:false,amount:menu[kind].price};
  s.orders.push(order);a.order=order.id;a.seat=seat??null;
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
    if(w.name==='Bar' && a.number%3!==1) continue;
    const key=w.name+day;
    if(a.meals.has(key))continue;
    const kind=a.state==='inRoom' && w.name!=='Bar' && w.name!=='Breakfast' && (a.number+day+(w.name==='Dinner'?1:0))%4===0 ? 'Room service' : w.name;
    if(begin(s,a,kind)) {a.meals.add(key);return true;}
  }
  return false;
}

function serve(s,o,g) {
  o.servedAt=s.now;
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
  note(s,o.kind==='Bar'?'bar':'restaurant',o.kind+' served · '+(roomDelivery?'room '+g.room:g.name)+' · $'+o.amount);
}

function cookOne(s,worker,isBar) {
  if(!worker.duty || worker.moving)return;
  if(worker.state==='cooking') {
    worker.remaining-=STEP;
    if(worker.remaining>1e-6)return;
    const o=s.orders.find(x=>x.id===worker.task);
    if(!o)throw new Error('Cooking order disappeared');
    if(isBar)serve(s,o,s.guests.find(g=>g.id===o.guestId)); else o.status='Ready at pass';
    worker.task=null;hold(worker,'idle',isBar?'Tending the bar':'Kitchen · awaiting tickets',0);
  }
  if(worker.state!=='idle')return;
  const o=s.orders.find(o=>o.status==='Ordered' && (o.kind==='Bar')===isBar);
  if(!o)return;
  const home=isBar?'bar':'kitchen';
  if(worker.station!==home) {send(worker,home,'returnStaff','Returning to station');return;}
  if(s.stock.food<1)throw new Error('Reserved stock unavailable');
  o.consumed=true; s.stock.food--;o.status=isBar?'Mixing':'Preparing';worker.task=o.id;
  post(s,'ingredients',o.kind+' · ingredients',-menu[o.kind].cost);
  hold(worker,'cooking',isBar?'Mixing a drink':'Preparing '+o.kind.toLowerCase(),menu[o.kind].prep,'work');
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
      if(!begin(s,g,g.visitKind) && s.now-g.waitAt>12)send(g,'streetExit','leftOnFoot','Leaving the busy restaurant');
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
      if(g.remaining>1e-6)continue;
      const table=tableOf(g.seat);
      if(table && !s.guests.some(other=>other!==g && tableOf(other.seat)===table))s.tableClear[table]=s.now+3;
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
  cookOne(s,s.staff.chef,false);cookOne(s,s.staff.bar,true);
  const server=s.staff.server;
  if(!server.duty || server.moving)return;
  if(server.state==='pickup') {
    const o=s.orders.find(x=>x.id===server.task);o.status='Out for service';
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
    if(o){o.status='Collecting';server.task=o.id;send(server,'service','pickup','Collecting the kitchen ticket');}
  }
}

export function serviceSnapshot(s) {
  const clean=o=>({id:o.id,guest:o.guest,kind:o.kind,dishName:dishes[o.dish].name,room:o.room,status:o.status,minute:o.minute,amount:o.amount});
  return {period:period(s.now),windows:windows.map(w=>({...w})), roomService:{start:420,end:1290},
    orders:s.orders.map(clean),recent:s.completedOrders.slice(0,9).map(clean),
    tables:tables.length,freeTables:tables.filter(t=>availableTable(s,t.id)).length};
}
