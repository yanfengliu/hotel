import { advancePath, STEP, minuteOfDay } from './sim-motion.js';

const firstNames = ['Imani','Ari','Diego','Evelyn','Toby','Mei','Rosa','Dev','Elena','Alfie','Cleo','Hugo','Sana','Leon','Ruth','Kit'];
const surnames = ['Wells','Bell','Palmer','Yu','Byrne','Costa','Frost','Batra','Yang','Lowe','Field','Diaz','Park','Lane','West','Reed'];
const east = ['Station Road','East Market','Merchant Exchange'];
const west = ['River Quarter','West End','Museum Quarter'];

// Through traffic crosses the frontage once per journey. The two regular
// driving jobs have recurring people who return on the next run of their shift.
export function assignDriver(v, minute, tripNumber) {
  const time = minuteOfDay(minute);
  if (v.kind === 'shuttle') {
    const day = time < 850;
    v.driver = {id:day?'shuttle-am':'shuttle-pm', name:day?'Morgan Hale':'Jo Bennett', role:'Shuttle driver',
      origin:'Central station', destination:'Central station', purpose:'Hotel and station passenger loop'};
  } else if (v.kind === 'supplier') {
    const day=time<900;
    v.driver={id:day?'supplier-am':'supplier-pm',name:day?'Nadia Flores':'Oscar Silva',role:'Supplier driver',
      origin:'Valley Food Wholesale',destination:'Next delivery stop',purpose:'Deliver the hotel order and collect a signed manifest'};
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
  if(v.kind==='shuttle')return v.state==='outbound'?'Driving passengers to Central station':'Approaching the hotel shuttle stop';
  if(v.kind==='supplier')return v.state==='outbound'?'Continuing the delivery round':'Bringing the hotel order to the loading dock';
  return v.driver.purpose+' to '+v.driver.destination;
}
