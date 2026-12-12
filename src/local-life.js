import { DAY, minuteOfDay } from './sim-motion.js';
import { guestHash } from './sim-behavior.js';
import { advancePressures, guestNeeds, needsView } from './guest-needs.js';
import { personalityFor } from './human-mind.js';

// Name, wardrobe, usual order, district, work start, work end, morning and afternoon work.
// The usual orders keep opening-day dishes independent of later reservation counts.
const neighbours = [
  ['Sofia Park',0,8,'Old Town',497,989,'Opening the bookshop','Packing customer orders'],
  ['Theo Lake',1,9,'Market Square',520,1010,'Setting up the flower shop','Arranging bouquets'],
  ['Noor Evans',3,11,'Merchant Exchange',578,1056,'Checking invoices','Reviewing supplier accounts'],
  ['Felix Cole',4,12,'Design District',580,1060,'Preparing the photo studio','Editing portraits'],
  ['Mina Bell',0,13,'River Quarter',614,1094,'Opening the gift shop','Helping visitors find gifts'],
  ['Sol Rivera',1,14,'Civic Centre',498,1012,'Sorting planning applications','Meeting residents'],
  ['Iris Shah',2,15,'Civic Centre',506,1014,'Cataloguing library books','Running the library desk'],
  ['Juno Scott',3,16,'Museum Quarter',526,1049,'Checking gallery lighting','Installing an exhibition'],
  ['Owen Hall',4,17,'Harbour Gardens',503,1030,'Tending the glasshouses','Planting garden beds'],
  ['Nia Ellis',0,18,'Old Town',535,1062,'Preparing a walking tour','Guiding a tour group'],
  ['Ezra Lee',1,19,'Convention Hall',537,1068,'Checking the sound system','Running conference sound'],
  ['Ravi Fox',0,23,'River Quarter',505,1028,'Servicing bicycles','Fitting replacement wheels'],
  ['Ines Ford',1,24,'Market Square',535,1049,'Preparing the produce stall','Serving market customers'],
  ['Elena Rios',2,25,'Design District',553,1077,'Sketching interior plans','Meeting design clients'],
  ['Ben Walsh',3,26,'Merchant Exchange',560,1090,'Reviewing contracts','Meeting suppliers'],
  ['Cleo Dunn',4,27,'Museum Quarter',505,1030,'Preparing gallery labels','Leading museum tours'],
  ['Marta Soto',0,28,'Market Square',495,1016,'Receiving fruit deliveries','Checking produce orders'],
  ['Ken Roy',1,29,'Old Harbour',492,1015,'Checking the ferry schedule','Helping ferry passengers'],
  ['Sal Gomez',2,30,'Convention Hall',520,1047,'Preparing meeting rooms','Running the information desk'],
  ['Jo Bellamy',3,31,'Harbour Gardens',492,1002,'Maintaining garden paths','Caring for the nursery'],
];

// One timetable drives both the off-site journeys and actual restaurant arrivals.
// The last column gives the other person's arrival for a shared table.
const appointments = [
  [446,0,'Breakfast'],[468,1,'Breakfast'],[501,2,'Breakfast',528],[528,3,'Breakfast',501],[560,4,'Breakfast'],
  [610,15,'Morning café'],[628,16,'Morning café',636],[636,17,'Morning café',628],[695,18,'Morning café'],
  [725,5,'Lunch',738],[738,6,'Lunch',725],[755,7,'Lunch'],[773,8,'Lunch'],[788,9,'Lunch'],[810,10,'Lunch'],
  [860,4,'Afternoon tea'],[895,7,'Afternoon tea'],[922,8,'Afternoon tea',932],[932,9,'Afternoon tea',922],
  [962,10,'Afternoon tea'],[1015,19,'Afternoon tea'],[1040,11,'Bar'],[1060,12,'Bar'],
  [1090,13,'Dinner',1105],[1105,14,'Dinner',1090],[1125,15,'Dinner'],[1142,16,'Dinner'],[1155,17,'Dinner'],
  [1174,18,'Dinner'],[1193,19,'Dinner'],[1221,0,'Dinner'],[1270,1,'Bar'],[1305,12,'Bar'],
].map(([at,index,kind,friend])=>({at,index,kind,friend}));
const byTime = new Map(appointments.map(a=>[a.at,a]));
export const localAppointment = now => byTime.get(minuteOfDay(now));
const byPurpose = {
  Breakfast:['Eating before opening the shop',8],
  'Morning café':['Stopping in for coffee and a pastry',10],
  Lunch:['Taking a lunch break from work',10],
  'Afternoon tea':['Stopping for afternoon tea and pastry',12],
  Dinner:['Dining in the neighbourhood after work',18],
  Bar:['Stopping for a drink on the way home',11],
};
const dayOff = day => day%7>=5;

export function localVisit(now, kind) {
  const booking=localAppointment(now);
  if (!booking || booking.kind!==kind) throw new Error('No '+kind+' booking at '+minuteOfDay(now));
  const {index,at,friend}=booking;
  const [name,wardrobe,menuPreference]=neighbours[index];
  const [reason,patience]=byPurpose[kind];
  const away=dayOff(Math.floor(now/DAY));
  const companion=friend!=null ? neighbours[byTime.get(friend).index][0] : null;
  return {name,wardrobe,menuPreference,localId:'local-'+index,meeting:companion ? Math.max(at,friend) : null,
    visitReason:companion ? 'Meeting '+companion+' for '+kind.toLowerCase()
      : away ? 'Visiting Juniper House on a day off' : kind==='Bar' && at>1200 ? 'Going out for an evening drink' : reason,
    waitLimit:companion ? 22 : patience+(index%4),
    leaveReason:companion ? 'Leaving to meet the friend elsewhere'
      : kind==='Lunch'||kind==='Breakfast'||kind==='Dinner' ? 'Walking to a nearby café instead' : 'Walking on to another neighbourhood spot'};
}

function neighbour(profile,index) {
  const [name,,order,district,start,end,early,late]=profile;
  const id='local-'+index, preference=guestHash(order,0,112);
  const visits=appointments.filter(a=>a.index===index);
  const wake=Math.min(start-76,visits[0].at-50);
  const sociability=personalityFor({localId:id}).sociability;
  return {id,name,index,district,start,end,early,late,visits,wake,sociability,
    travel:8+(index*3)%5, onSite:false,agentId:null,
    needs:{appetite:.19+.035*preference,hunger:41+9*preference,thirst:27,fatigue:7,hygiene:40,social:19+20*sociability}};
}

const evening = ['Reading a novel','Working on a puzzle','Practising piano','Gardening on the terrace','Sketching in a notebook'];
const homeTasks = ['Sorting household bills','Watering the plants','Doing the laundry','Picking up groceries','Tidying the kitchen'];

// Booked meals replace the corresponding meal at home or work. Leaving a
// full restaurant adds a separate meal stop after the actual departure.
function schedule(local,day) {
  const {index,start,end,district,travel,visits}=local;
  const free=dayOff(day);
  const booked=kind=>visits.some(v=>v.kind===kind);
  const wake=local.wake+(free && !booked('Breakfast') ? 24 : 0);
  const bed=Math.min(1420,local.wake+966+Math.floor(guestHash(index,day,127)*14));
  const lunch=Math.max(730+index%6*9,(visits.find(a=>a.kind==='Morning café')?.at??0)+68);
  const dinner=Math.max(end+42,1110+(index*17+day*7)%48);
  const plans=[];
  const add=(at,phase,location,activity,intent)=>plans.push({at,phase,location,activity,intent});
  const sleep=at=>add(at,'Sleeping','Home','Sleeping at home','Rest until morning');
  sleep(0);
  add(wake,'Washing','Home','Showering and getting dressed','Get ready for the day');
  if (!booked('Breakfast')) add(wake+15,'Eating','Home','Eating breakfast at home','Finish breakfast before leaving');
  else add(wake+15,'At home','Home','Checking messages before leaving','Make it to breakfast');
  add(wake+35,'At home','Home',free?'Planning a day out':'Packing a bag for work',free?'Spend time outdoors':'Get ready to leave');
  if (!booked('Breakfast') && start-travel>wake+50)
    add(wake+48,'At home','Home','Reading the morning news','Check the news before leaving');
  if (!booked('Breakfast')) add(start-travel,'Commuting','In town','Walking to '+district,'Get to '+district);
  const intent=free?'Enjoy the day off':'Finish the shift in '+district;
  add(start,free?'Day off':'At work',district,free?'Browsing the weekend market':local.early,intent);
  if (start+97<lunch) {
    add(start+85,'Break',district,free?'Meeting friends for coffee':'Chatting with colleagues over coffee','Take a short break');
    add(start+97,free?'Day off':'At work',district,free?'Exploring the neighbourhood':index<5?local.late:local.early,intent);
  }
  if (!booked('Lunch')) add(lunch,'Eating',district,free?'Having a picnic in the square':'Eating a packed lunch','Take a lunch break');
  add(lunch+29,free?'Day off':'At work',district,free?'Meeting friends for a walk':local.late,intent);
  // Some people head straight to Juniper House when their shift ends.
  if (!visits.some(a=>a.at>=end && a.at<=end+travel+15))
    add(end,'Commuting','In town','Walking home from '+district,'Get home');
  add(end+travel,'At home','Home','Putting things away and changing clothes','Settle in at home');
  add(end+travel+10,'At home','Home',homeTasks[(index+day)%homeTasks.length],'Catch up on errands');
  if (!booked('Dinner')) {
    add(dinner-22,'At home','Home','Preparing dinner','Make an evening meal');
    add(dinner,'Eating','Home','Eating dinner at home','Finish dinner');
  }
  add(booked('Dinner') ? end+travel+40 : dinner+32,'At home','Home',evening[(index+day)%evening.length],'Enjoy a quiet evening');
  add(bed-28,'Socialising','Home','Catching up with family','Stay in touch');
  add(bed-11,'Washing','Home','Washing up and getting ready for bed','Wind down for sleep');
  sleep(bed);
  local.approaches=visits.map(v=>({
    from:v.at-travel,until:v.at,phase:'Walking to hotel',location:'In town',
    activity:'Walking to Juniper House for '+(v.kind==='Bar'?'a drink':v.kind.toLowerCase()),intent:localVisit(day*DAY+v.at,v.kind).visitReason,
  }));
  return plans.sort((a,b)=>a.at-b.at);
}

function afterVisit(local) {
  const {lastLeft,lastKind,district,travel}=local;
  const at=minuteOfDay(lastLeft);
  const goingHome=at+travel>=local.end;
  const stops=[];
  let elapsed=0;
  const stop=(duration,phase,location,activity,intent)=>{
    elapsed+=duration;
    stops.push({until:lastLeft+elapsed,phase,location,activity,intent});
  };
  const missed=!local.served && ['Breakfast','Lunch','Dinner'].includes(lastKind);
  if (missed) {
    const meal=lastKind.toLowerCase();
    stop(5,'Walking','In town','Walking to the corner café','Find another place for '+meal);
    stop(23,'Eating','Corner café','Having '+meal+' at the corner café','Eat after missing a table');
  }
  const origin=missed?'the corner café':'Juniper House';
  stop(travel,missed?'Walking':'Leaving hotel','In town',
    (goingHome?'Walking home':'Walking to '+district)+' from '+origin,goingHome?'Get home':'Get to '+district);
  if (at+elapsed<local.start) stop(local.start-at-elapsed,'In town',district,
    'Taking a short walk in '+district,'Enjoy a few minutes outside');
  return stops;
}

function offsite(local,now) {
  const t=minuteOfDay(now), day=Math.floor(now/DAY);
  if (local.day!==day) {
    local.day=day;
    local.schedule=schedule(local,day);
    local.returnTrip=null;
  }
  if (local.lastLeft===now) local.returnTrip=afterVisit(local);
  const plan=local.approaches.find(p=>p.from<=t && t<p.until)
    ?? local.returnTrip?.find(p=>now<p.until) ?? local.schedule.findLast(p=>p.at<=t);
  if (['At home','At work','Day off','In town'].includes(plan.phase)) {
    // A long overnight fast can leave a late breakfast party hungry before
    // they set out. Allow a small snack without replacing their booked meal.
    const needsSnack=local.visits.some(v=>
      (v.kind==='Dinner' && v.at-t>60 && local.needs.hunger>=66) ||
      (v.kind==='Breakfast' && v.at-t>local.travel+8 && local.needs.hunger>=78));
    if (needsSnack) local.snackUntil=now+7;
    if (now<local.snackUntil) return {phase:'Snack',location:plan.location,activity:'Having fruit and water',intent:'Have a snack before a late meal'};
    if (local.needs.social>=60 && plan.phase==='At home') local.callUntil=now+12;
    if (now<local.callUntil) return {phase:'Socialising',location:'Home',activity:'Calling a friend',intent:'Stay in touch'};
    if (local.needs.thirst>=48) local.drinkUntil=now+2;
    if (now<local.drinkUntil) return {phase:'Drinking',location:plan.location,activity:'Stopping for a glass of water',intent:'Take a water break'};
  }
  return plan;
}

export function advanceLocals(s) {
  s.locals ??= neighbours.map(neighbour);
  for (const local of s.locals) {
    const g=local.visitor;
    if (!g && s.tick%10!==0 && local.lastLeft!==s.now) continue;
    if (local.updated!=null && !local.onSite) {
      const {phase}=local, eating=phase==='Eating';
      const walking=phase==='Commuting' || phase==='Walking to hotel' || phase==='Leaving hotel' || phase==='Walking';
      advancePressures(local.needs,s.now-local.updated,{asleep:phase==='Sleeping',walking,
        food:eating?5:phase==='Snack'?3:0,water:eating || phase==='Break' || phase==='Snack'?4:phase==='Drinking'?22:0,
        wash:phase==='Washing'?8:0,social:phase==='Socialising'||phase==='Break' ? -2.4 : local.sociability*.065});
    }
    if (g) {
      local.onSite=true;
      local.agentId=g.id;
      local.activity=g.activity;
      local.phase='Visiting';
      local.location='Juniper House';
      local.updated=s.now;
      continue;
    }
    local.onSite=false;
    local.agentId=null;
    const {activity,phase,location,intent}=offsite(local,s.now);
    Object.assign(local,{activity,phase,location,intent,updated:s.now});
  }
}

export function localsSnapshot(s) {
  return s.locals.map(l=>({
    id:l.id,name:l.name,role:'Diner',activity:l.activity,location:l.location,phase:l.phase,
    needs:l.onSite ? guestNeeds(l.visitor,s.now) : needsView(l.needs,l.intent),
    onSite:l.onSite,agentId:l.agentId,
  }));
}
