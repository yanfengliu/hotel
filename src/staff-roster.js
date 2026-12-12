import { DAY, minuteOfDay } from './sim-motion.js';
import { isReceivingBusyForChef } from './sim-spatial.js';

export const posts = {
  front: {role:'Receptionist',model:'front-desk-receptionist',home:'reception',handover:'receptionBack',wage:24},
  cleaner: {role:'Housekeeper',model:'housekeeping-attendant',home:'laundry',handover:'laundryBriefing',wage:21},
  chef: {role:'Chef',model:'artisan-chef',home:'kitchen',handover:'kitchenAisle',wage:28},
  server: {role:'Server',model:'formal-dining-waiter',home:'service',handover:'serverBriefing',wage:21},
  bar: {role:'Bartender',model:'lounge-mixologist-bartender',home:'bar',handover:'barServe',wage:23},
  porter: {role:'Porter',model:'hotel-bellhop-porter',home:'receiving',handover:'porterBriefing',wage:20},
  maint: {role:'Maintenance',model:'facility-maintenance-tech',home:'utilityBench',handover:'laundryBriefing',wage:25},
};

export function homeStation(s,post) {
  if (post==='porter' && isReceivingBusyForChef(s)) return 'receivingLedger';
  return posts[post].home;
}

// Times from shift start place the meal between normal service peaks.
// Employees bring food from home; their lunch does not consume a guest ticket.
const schedules = [
  ['front','Avery Stone','front',420,900,235,'a rice and greens salad','Waterfront','walking the dog','Walk'],
  ['front-late','Blair Stone','front',900,1380,202,'a nigiri lunch','Old Market','playing guitar','Bus'],
  ['front-night','Noel Ward','front',1380,420,225,'a market salad','Station Row','gardening','Bus'],
  ['cleaner','Emilia Reed','cleaner',420,900,240,'a nigiri lunch','Station Row','shopping for groceries','Walk'],
  ['cleaner-late','Leah Cole','cleaner',900,1020,null,null,'Old Market','visiting family','Walk'],
  ['chef','Leo Park','chef',385,870,253,'a market salad','Waterfront','buying produce at the market','Cycle'],
  ['chef-late','Priya Shah','chef',870,1300,153,'a lentil salad','Mill Lane','reading at home','Bus'],
  ['server','Mina Moss','server',410,880,255,'a pasta salad','Old Market','walking along the river','Walk'],
  ['server-late','Sage Tran','server',880,1330,162,'a noodle salad','Mill Lane','practising piano','Cycle'],
  ['bar','Rafael Grey','bar',1005,1395,243,'a market salad','Waterfront','shopping at the market','Walk'],
  ['porter','Finn West','porter',390,875,293,'a nigiri lunch','Mill Lane','running errands','Cycle'],
  ['porter-late','Kai Webb','porter',875,1320,276,'a nigiri lunch','Station Row','meeting a friend','Bus'],
  ['maint','Nolan Cruz','maint',450,930,248,'a lentil salad','Mill Lane','restoring woodwork','Walk'],
];

export const roster = schedules.map(([id,name,post,start,end,mealAfter,meal,neighborhood,leisure,commute],index)=>({
  id, name, post, start, end, mealAfter, meal, neighborhood, leisure, commute,
  packedDish: meal?.includes('nigiri') ? 'nigiri' : 'salad',
  pastry: ['croissant','muffin','tart'][index%3],
  travelMinutes: {Walk:17, Cycle:22, Bus:34}[commute] + index%4,
  hours: (end-start+DAY)%DAY,
  early: 5+index%4,
  sleepAt: id==='front-night' ? 495 : end>=1300 ? 65+(index%3)*12 : 1310+(index%5)*12,
}));

export function shiftAt(date, profile) {
  const day = Math.floor((date-profile.start)/DAY);
  return profile.start + day*DAY;
}

export function prepareBreaks(profile, start) {
  const day = Math.floor(start/DAY);
  const offset = ((day+profile.start)%9+9)%9-4;
  const pauses = [{kind:'rest',due:start+Math.min(112,profile.hours*.5)+offset,minutes:7}];
  if (profile.mealAfter!==null) pauses.push({kind:'meal',due:start+profile.mealAfter+offset,minutes:22});
  return pauses.sort((a,b)=>a.due-b.due);
}

export function offsiteLife(profile, now, lastLeft) {
  const start = shiftAt(now,profile) + DAY;
  const commuteStart=start-profile.early-profile.travelMinutes;
  const travel = {Walk:'Walking', Cycle:'Cycling', Bus:'Riding the bus'}[profile.commute];
  const location=profile.neighborhood;
  const trip=profile.workplace ?? 'Juniper House';
  if (now>=commuteStart) return {phase:'Commuting',location,activity:travel+' to '+trip,active:profile.commute!=='Bus',intent:'Reach work before the handover'};
  const arrived=(lastLeft ?? start-DAY+profile.hours)+profile.travelMinutes;
  if (now<arrived && now>=arrived-profile.travelMinutes) {
    return {phase:'Commuting',location,activity:travel+' home to '+location,active:profile.commute!=='Bus',intent:'Get home and unwind'};
  }
  const home={phase:'At home',location};
  const local=minuteOfDay(now);
  const mealStart=commuteStart-50;
  const sinceBed=minuteOfDay(local-profile.sleepAt);
  if (now>=mealStart+25) return {...home,activity:profile.meal?'Packing food and changing for work':'Changing and packing a work bag',intent:'Leave on time'};
  if (now>=mealStart) return {...home,activity:local<600?'Having breakfast and coffee':'Having a light meal before work',meal:true,intent:'Eat before the commute'};
  if (sinceBed<450) return {phase:'Sleeping',location,activity:'Sleeping at home',asleep:true,intent:'Rest before work'};
  if (now>=arrived && now<arrived+22) {
    const late=profile.end>=1260 || profile.id==='front-night';
    return {...home,activity:late?'Having a light meal after work':'Changing and having a cold drink after work',
      water:true,meal:late,rest:true,intent:'Recover after the shift'};
  }
  if (local>=1090 && local<1120) return {...home,activity:'Having dinner at home',meal:true,intent:'Eat dinner'};
  if (local>=725 && local<755 && minuteOfDay(mealStart)>=850) return {...home,activity:'Having lunch at home',meal:true,intent:'Eat lunch'};
  if (sinceBed<478 && profile.start>=600) return {...home,activity:'Having breakfast and tea',meal:true,intent:'Start the day'};
  // One personal outing or hobby per day, placed in the longer free period.
  const freeStart=profile.start<600 ? arrived+32 : profile.sleepAt+495;
  const free=minuteOfDay(now-freeStart);
  if (free<85) return {phase:'Off duty',location,activity:profile.leisure[0].toUpperCase()+profile.leisure.slice(1),intent:'Make time for '+profile.leisure};
  const tea=(free>95 && free<110) || (free>235 && free<250) || (local>=1245 && local<1260);
  return {...home,activity:tea?'Taking a tea break':'Spending time at home',water:tea,intent:'Relax at home'};
}
