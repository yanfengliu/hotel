import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceLaundry } from '../src/sim-housekeeping.js';
import { person, advancePath, STEP } from '../src/sim-motion.js';

function housekeepingShift() {
  const cleaner = person('cleaner','Emilia Reed','Housekeeper','housekeeping-attendant','laundry',48);
  const s = {now:475, sequence:0, random:()=>.55, staff:{cleaner},
    stock:{linen:1,soiledLinen:1}, rooms:[{id:'107',status:'dirty',dirtySince:475,guestId:null}],
    metrics:{roomsCleaned:0}, ledger:[],events:[],finance:{expenses:0,cash:100}};
  const tick = () => {
    s.now += STEP;
    if (cleaner.moving) advancePath(cleaner,cleaner.speed*STEP);
    advanceLaundry(s);
  };
  return {s, cleaner, tick};
}

test('one housekeeper takes clean linen to a vacated room, finishes each job and passes inspection before release',()=>{
  const {s,cleaner,tick}=housekeepingShift(), observed = [], stations = new Map();
  const room=s.rooms[0];
  for (let n=0;n<650;n++) {
    tick();
    if (room.turnoverStage && observed.at(-1)!==room.turnoverStage) observed.push(room.turnoverStage);
    if (!cleaner.moving && cleaner.pose==='work') stations.set(cleaner.state,cleaner.station);
    if (s.stock.linen===0) assert.ok(cleaner.freshLinen || ['inspectingRoom','toInspectRoom','returnLinen','idle'].includes(cleaner.state));
    if (s.metrics.roomsCleaned) break;
  }
  assert.deepEqual(observed,['Stripping used linen','Cleaning the en-suite','Making the bed','Final inspection']);
  assert.deepEqual(Object.fromEntries(stations),{collectingSheets:'linenCart',strippingBed:'room107Bed',
    cleaningBath:'room107Bath',cleaning:'room107Bed',inspectingRoom:'room107'});
  assert.equal(room.status,'ready');
  assert.equal(s.stock.soiledLinen,1,'used room linen is still in transit');
  assert.equal(cleaner.usedLinen,1);
  for(let n=0;n<100 && s.stock.soiledLinen===1;n++) tick();
  assert.equal(cleaner.station,'linenHamper');
  assert.equal(s.stock.soiledLinen,2);
});

test('finished loads wait for a person, and clean stock increases only after transfer, drying and folding',()=>{
  const {s,cleaner,tick}=housekeepingShift();
  s.rooms[0].status='occupied';s.rooms[0].guestId='g1';s.stock.soiledLinen=3;
  const stages=[],workstations=new Map();
  for (let i=0;i<2000;i++) {
    tick();
    if (!cleaner.moving && cleaner.pose==='work') workstations.set(cleaner.state,cleaner.station);
    if (s.washer && stages.at(-1)!==s.washer.stage) stages.push(s.washer.stage);
    if (s.washer?.stage==='Washing' && cleaner.duty) cleaner.duty=false;
    if (s.washer?.stage==='Awaiting transfer' && !cleaner.duty) {
      for (let n=0;n<200;n++) tick();
      assert.equal(s.washer.stage,'Awaiting transfer');
      assert.equal(s.stock.linen,1);cleaner.duty=true;
    }
    if(s.stock.linen>1) break;
    if(s.washer) assert.equal(s.stock.soiledLinen+s.washer.sets,3);
  }
  assert.deepEqual(stages,['Loading washer','Washing','Awaiting transfer','Drying','Awaiting unload','Folding']);
  assert.deepEqual(Object.fromEntries(workstations),{loadingWasher:'washer',unloadingWasher:'washer',
    switchingDryer:'dryer',unloadingDryer:'dryer',foldingLinen:'linenCart'});
  assert.equal(s.washer,null);
  assert.equal(s.stock.linen,4);
  assert.equal(s.finance.cash,96.25);
  assert.equal(s.metrics.roomsCleaned,0,'the occupied room was never released');
});
