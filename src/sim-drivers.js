import { advancePath, STEP, minuteOfDay } from './sim-motion.js';

import { advanceNeeds, initialNeeds, needsSnapshot } from './workday-needs.js';
import { offsiteLife, shiftAt } from './staff-roster.js';

const regulars = [
  ['shuttle-am','Morgan Hale',389,869,'River Quarter','taking photographs along the river'],
  ['shuttle-pm','Jo Bennett',869,1349,'Station Row','practising guitar'],
  ['supplier-am','Nadia Flores',375,900,'West End','visiting family'],
  ['supplier-pm','Oscar Silva',900,1320,'Old Market','walking the dog'],
].map(([id,name,start,end,neighborhood,leisure])=>{
  const shuttle=id.startsWith('shuttle');
  return {id,name,start,end,neighborhood,leisure,shuttle,hours:end-start,
    early:0,commute:shuttle?'Walk':'Bus',travelMinutes:shuttle?13:26,
    mealAfter:235,meal:'a packed lunch',sleepAt:start<600?1290:45,
    role:shuttle?'Shuttle driver':'Supplier driver',workplace:shuttle?'Central station':'Valley Food Wholesale'};
});

const firstNames = ['Imani','Ari','Diego','Evelyn','Toby','Mei','Rosa','Dev','Elena','Alfie','Cleo','Hugo','Sana','Leon','Ruth','Kit'];
const surnames = ['Wells','Bell','Palmer','Yu','Byrne','Costa','Frost','Batra','Yang','Lowe','Field','Diaz','Park','Lane','West','Reed'];
const east = ['Station Road','East Market','Merchant Exchange'];
const west = ['River Quarter','West End','Museum Quarter'];

// Through traffic crosses the frontage once per journey. The two regular
// driving jobs have recurring people who return on the next run of their shift.
export function assignDriver(v, minute, tripNumber) {
  const time = minuteOfDay(minute);
  if (v.kind==='shuttle' || v.kind==='supplier') {
    const shuttle=v.kind==='shuttle';
    const id=v.kind+(time<(shuttle?869:900)?'-am':'-pm');
    const {name,role,workplace}=regulars.find(p=>p.id===id);
    v.driver={id,name,role,origin:workplace,destination:shuttle?workplace:'Next delivery stop',
      purpose:shuttle?'Hotel and station passenger loop':'Deliver the hotel order and collect a signed manifest'};
  } else {
    const eastbound=v.kind==='trafficEast', index=tripNumber%3;
    v.driver={id:'motorist-'+tripNumber, name:firstNames[tripNumber%firstNames.length]+' '+surnames[Math.floor(tripNumber/firstNames.length)%surnames.length],
      role:'Motorist', origin:(eastbound?west:east)[index],destination:(eastbound?east:west)[(index+1)%3],
      purpose:time<585?'Morning commute':time<965?'Daytime errands':time<1150?'Heading home from work':'Evening visit'};
  }
  v.driverStage='driving';
}

// Once parked, the driver can step out on the loading side. The hotel worker
// meets the driver at the hatch. Only the driver can take the empty van away.
export function startUnloading(v) {
  const cab = {x:v.x+1.15, z:v.z-.94};
  const hatch = {x:v.x+1.22, z:v.z+.19};
  v.driverCab=cab;
  v.driverStage='toHatch';
  v.driverOnFoot={...v.driver, ...cab, model:'facility-maintenance-tech', speed:7, path:[hatch], moving:true,
    state:'toHatch', dest:'vanHatch', station:null, pose:'walk', facing:0, activity:'Opening the delivery hatch'};
}
export function releaseSupplier(v) {
  if(v.driverStage!=='atHatch')return;
  v.driverStage='toCab';
  const a=v.driverOnFoot;
  Object.assign(a,{path:[v.driverCab], moving:true, station:null, dest:'vanCab', state:'toCab',pose:'walk',activity:'Returning the signed manifest to the cab'});
}
export function advanceSupplierDriver(v) {
  const a=v.driverOnFoot;
  if(!a || !a.moving)return false;
  advancePath(a,a.speed*STEP);
  if(a.moving)return false;
  if(v.driverStage==='toHatch'){
    v.driverStage='atHatch';Object.assign(a,{state:'atHatch',pose:'work',facing:Math.PI/2,activity:'Checking cases with the hotel porter'});
    return false;
  }
  v.driverOnFoot=null;v.driverStage='driving';
  return true;
}
export function driverActivity(v) {
  if(v.driverOnFoot)return v.driverOnFoot.activity;
  if(v.kind==='shuttle' && v.state==='boarding') {
    if(v.drop>0)return 'Letting arriving travelers off before boarding';
    if(v.boardingId)return 'Holding the door while a passenger boards';
    return 'Checking the curb before returning to the station';
  }
  if(v.kind==='shuttle') {
    if (v.state==='inbound') return 'Approaching the hotel shuttle stop';
    return v.boarded?'Driving passengers to Central station':'Returning the empty shuttle to Central station';
  }
  if(v.kind==='supplier')return v.state==='outbound'?'Continuing the delivery round':'Bringing the hotel order to the loading dock';
  return v.driver.purpose+' to '+v.driver.destination;
}

// Preserve the same person between hotel calls. Route time, depot checks,
// relief and meals fit inside each driver's shift. An actual trip always wins.
function routeActivity(s,d,elapsed) {
  const p=d.profile;
  const location=p.workplace;
  const atBase=(activity,phase='On shift')=>({phase,location,activity,intent:activity});
  if (elapsed<8) return atBase('Checking tires, lights and the route sheet');
  if (elapsed>p.hours-7) return atBase('Recording mileage and handing back the keys','Handover');
  if (!p.shuttle) {
    const until=(s.supply?.eta??Infinity)-s.now;
    if (until<=21 && elapsed+until<p.hours) {
      if(until>10) return atBase('Loading the hotel cases and checking the manifest');
      return {phase:'Driving',location:'West End',activity:'Taking the hotel order to Juniper House',intent:'Make the delivery on time'};
    }
    if (s.now-d.departed<12) return {phase:'Driving',location:'Delivery route',activity:'Continuing the delivery round',intent:'Reach the next stop'};
  }
  // Off the public road, water stops and lunch can be deferred until a safe
  // stop. A shuttle loop calls at the hotel 20 minutes into each 40-minute run.
  const loop=elapsed%40;
  const atStation=loop>=35 || loop<11;
  if ((!p.shuttle || atStation) && d.mealRemaining>0 && elapsed>=p.mealAfter) {
    return {...atBase('Eating a packed meal in the drivers’ room','Meal break'),meal:true,rest:true};
  }
  if ((!p.shuttle || atStation) && (d.needs.thirst>=42 || d.drinking)) {
    return {...atBase('Refilling a bottle and taking a water break','Rest break'),water:true,rest:true};
  }
  if(p.shuttle) {
    if (loop>=11 && loop<20) return {phase:'Driving',location:'Station Road',activity:'Driving the hotel loop from Central station',intent:'Reach the curb on schedule'};
    if (loop>=20 && loop<35) return {phase:'Driving',location:'Station Road',activity:'Driving back to Central station',intent:'Finish the station run'};
    if (loop>=35) return atBase('Checking the cabin for lost belongings');
    return atBase('Checking the timetable and helping travelers board');
  }
  if (elapsed%75<24) return atBase('Sorting cases by delivery stop');
  if (elapsed%75<48) return {phase:'Driving',location:'Delivery route',activity:'Driving the wholesale route',intent:'Keep the delivery round on time'};
  return {phase:'On shift',location:'Delivery route',activity:'Unloading cases at a neighborhood stop',active:true,intent:'Finish the delivery round'};
}

export function advanceDriverLives(s) {
  s.drivers ??= regulars.map(profile=>({profile,needs:initialNeeds(profile,s.now),departed:-Infinity}));
  for (const d of s.drivers) {
    const p=d.profile;
    const v=s.vehicles.find(v=>v.driver.id===p.id);
    if (!v && !d.vehicle && d.updated!=null && s.now-d.updated<1) continue;
    if (!v && d.vehicle) d.departed=s.now;
    d.vehicle=v;
    const start=shiftAt(s.now,p);
    if (d.start!==start) {d.start=start;d.mealRemaining=16;}
    const elapsed=s.now-start;
    if (v) {
      const activity=driverActivity(v);
      d.life={phase:v.driverOnFoot?'Unloading':v.state==='boarding'?'Boarding':'Driving',
        location:p.shuttle?'Hotel shuttle stop':'Hotel delivery route',activity,active:!!v.driverOnFoot,intent:v.driver.purpose};
    } else if (elapsed>=p.hours) {
      d.life=offsiteLife(p,s.now,Math.max(d.departed,start+p.hours));
    } else d.life=routeActivity(s,d,elapsed);
    const minutes=s.now-(d.updated??s.now);
    advanceNeeds(d.needs,minutes,d.life);
    if (d.life.phase==='Meal break') d.mealRemaining-=minutes;
    d.drinking=d.life.phase==='Rest break' && d.needs.thirst>6;
    d.updated=s.now;
  }
}

export function motoristNeeds(driver,now){
  const t=minuteOfDay(now), lastMeal=t<735?390:t<1110?735:1110;
  return {appetite:.18,hunger:12+Math.max(0,t-lastMeal)*.16,thirst:9+(t%145)*.3,
    fatigue:8+Math.max(0,t-350)*.08,hygiene:14+Math.max(0,t-390)*.05,social:30,
    intent:driver.purpose+' to '+driver.destination};
}

export function driverSnapshot(s) {
  const result=s.drivers.map(d=>{
    const {id,name,role,hours}=d.profile;
    const {activity,phase,location}=d.life;
    const shiftStart=d.start+(s.now>=d.start+hours && !d.vehicle ? 1440:0);
    return {id,name,role,activity,phase,location,shiftStart,shiftEnd:shiftStart+hours,
      onSite:!!d.vehicle,onFoot:!!d.vehicle?.driverOnFoot,needs:needsSnapshot(d.needs)};
  });
  for(const v of s.vehicles) {
    if (!v.kind.startsWith('traffic')) continue;
    const needs=motoristNeeds(v.driver,s.now);
    result.push({...v.driver,activity:driverActivity(v),phase:'Driving',location:'Hotel frontage',onSite:true,onFoot:false,needs:needsSnapshot(needs)});
  }
  return result;
}
