import { STEP, hold, send, note, post } from './sim-motion.js';
import { advanceStayover, findStayoverRoom } from './sim-behavior.js';
import { refillMinibar } from './sim-economics.js';

const finish = worker => hold(worker, 'idle', 'Checking the housekeeping board', 0);
const move = (worker, station, state, activity, carrying = false) =>
  send(worker, station, state, activity, carrying ? 'carry' : 'walk');

function work(worker, state, activity, minutes) {
  hold(worker, state, activity, minutes, 'work');
}

function timer(worker) {
  worker.remaining -= STEP;
  return worker.remaining <= 1e-6;
}

function cleanRoom(s, worker, room) {
  const base = 'room' + room.id;
  switch (worker.state) {
    case 'fetchSheets':
      work(worker, 'collectingSheets', 'Picking fresh sheets and towels from the linen cart', 1.2);
      break;
    case 'collectingSheets':
      if (!timer(worker)) break;
      s.stock.linen--;
      worker.freshLinen = 1;
      move(worker, base+'Bed', worker.stayoverRoom ? 'toStayoverBed' : 'cleanRoom', 'Carrying clean linen to room '+room.id, true);
      break;
    case 'cleanRoom':
      if (room.status !== 'dirty' || room.guestId) throw new Error('Turnover requires a vacated room');
      room.status = 'cleaning';
      room.turnoverStage = 'Stripping used linen';
      work(worker, 'strippingBed', 'Bagging the used sheets in room '+room.id, 3.6);
      // Condition of the vacated room determines the extra time at the basin.
      worker.bathMinutes = 6 + s.random()*9;
      note(s, 'housekeeping', 'Turnover started · room '+room.id);
      break;
    case 'strippingBed':
      if (!timer(worker)) break;
      worker.usedLinen = 1;
      room.turnoverStage = 'Cleaning the en-suite';
      move(worker, base+'Bath', 'toCleanBath', 'Going to the en-suite in room '+room.id);
      break;
    case 'toCleanBath':
      work(worker, 'cleaningBath', 'Cleaning the basin and replacing bathroom towels', worker.bathMinutes);
      break;
    case 'cleaningBath':
      if (!timer(worker)) break;
      room.turnoverStage = 'Making the bed';
      move(worker, base+'Bed', 'toMakeBed', 'Returning to the bed with fresh sheets');
      break;
    case 'toMakeBed':
      work(worker, 'cleaning', 'Making the bed in room '+room.id, 9.4);
      break;
    case 'cleaning':
      if (!timer(worker)) break;
      worker.freshLinen = 0;
      room.turnoverStage = 'Final inspection';
      move(worker, base, 'toInspectRoom', 'Checking the room from its entrance');
      break;
    case 'toInspectRoom':
      work(worker, 'inspectingRoom', 'Checking towels, bedding and the door in room '+room.id, 3.2);
      break;
    case 'inspectingRoom':
      if (!timer(worker)) break;
      room.status = 'ready';
      room.turnoverStage = null;
      room.dirtySince = null;
      worker.task = null;
      if (s.economics?.priorityRoom === room.id) s.economics.priorityRoom = null;
      s.metrics.roomsCleaned++;
      refillMinibar(s,room);
      if (s.finance) post(s, 'amenities', 'Room ' + room.id + ' · housekeeping amenities & toiletries', -2.5, -2.5);
      note(s, 'housekeeping', 'Room '+room.id+' inspected and ready');
      move(worker, 'linenHamper', 'returnLinen', 'Taking the sealed linen bag back to the hamper', true);
      break;
  }
}

function runLaundry(s, worker) {
  const batch = s.washer;
  switch (worker.state) {
    case 'collectSoiled': {
      const sets = Math.min(4,s.stock.soiledLinen);
      s.stock.soiledLinen -= sets;
      s.washer = {sets, stage:'Loading washer', done:null};
      move(worker, 'washer', 'atWasher', 'Carrying '+sets+' soiled sets to the washer', true);
      break;
    }
    case 'atWasher':
      work(worker, 'loadingWasher', 'Sorting linen and loading the washer', 2.5);
      break;
    case 'loadingWasher':
      if (!timer(worker)) break;
      batch.stage = 'Washing';
      batch.done = s.now+25;
      note(s, 'housekeeping', 'Laundry started · '+batch.sets+' linen sets');
      finish(worker);
      break;
    case 'drainWasher':
      work(worker, 'unloadingWasher', 'Taking washed linen out of the machine', 1.2);
      break;
    case 'unloadingWasher':
      if (!timer(worker)) break;
      move(worker, 'dryer', 'atDryer', 'Transferring damp linen to the dryer', true);
      break;
    case 'atDryer':
      work(worker, 'switchingDryer', 'Loading the dryer and selecting a cycle', 1.2);
      break;
    case 'switchingDryer':
      if (!timer(worker)) break;
      batch.stage = 'Drying';
      batch.done = s.now+22;
      finish(worker);
      break;
    case 'openDryer':
      work(worker, 'unloadingDryer', 'Checking and unloading dry linen', 1.5);
      break;
    case 'unloadingDryer':
      if (!timer(worker)) break;
      batch.stage = 'Folding';
      move(worker, 'linenCart', 'atCart', 'Carrying dry sheets to the linen cart', true);
      break;
    case 'atCart':
      work(worker, 'foldingLinen', 'Folding clean sheets and shelving matching sets', batch.sets*1.2);
      break;
    case 'foldingLinen':
      if (!timer(worker)) break;
      s.stock.linen += batch.sets;
      const cycleCost = Math.round((0.75 + batch.sets * 1.0) * 100) / 100;
      post(s, 'laundry', 'Laundry · wash, dry and fold '+batch.sets+' sets', -cycleCost, -cycleCost);
      note(s, 'housekeeping', batch.sets+' folded linen sets returned to stock');
      s.washer = null;
      finish(worker);
      break;
    case 'returnLinen':
      s.stock.soiledLinen += worker.usedLinen;
      worker.usedLinen = 0;
      finish(worker);
      break;
  }
}

export function advanceLaundry(s) {
  const batch = s.washer;
  if (batch?.done != null && s.now >= batch.done) {
    batch.stage = batch.stage === 'Washing' ? 'Awaiting transfer' : 'Awaiting unload';
    batch.done = null;
  }
  const worker = s.staff.cleaner;
  if (!worker.duty || worker.moving) return;
  if (worker.state === 'returnStaff') finish(worker);
  const room = worker.task && s.rooms.find(r=>r.id===worker.task);
  if (room) { cleanRoom(s, worker, room); return; }
  if (worker.stayoverRoom) {
    const stay = s.rooms.find(r=>r.id===worker.stayoverRoom);
    if (stay && stay.status==='occupied') {
      if (worker.state==='fetchSheets' || worker.state==='collectingSheets') {
        cleanRoom(s,worker,stay);
        return;
      }
      if (advanceStayover(s, worker, stay)) {
        if (!worker.stayoverRoom) {
          worker.freshLinen=0;
          worker.usedLinen=1;
          refillMinibar(s,stay);
        }
        return;
      }
    }
    if (worker.freshLinen) {
      s.stock.linen+=worker.freshLinen;
      worker.freshLinen=0;
    }
    worker.stayoverRoom = null;
    finish(worker);
    return;
  }
  if (worker.state !== 'idle') { runLaundry(s, worker); return; }

  // Wet linen should leave the washer promptly. Other machine time is free
  // for cleaning, and a dry load can wait until the current room is finished.
  if (batch?.stage === 'Awaiting transfer') {
    move(worker, 'washer', 'drainWasher', 'Collecting the finished wash');
  } else if (batch?.stage === 'Awaiting unload') {
    move(worker, 'dryer', 'openDryer', 'Collecting dry sheets');
  } else {
    const prio = s.economics?.priorityRoom;
    const dirty = s.rooms.filter(r=>r.status==='dirty').sort((a,b)=>
      (b.id===prio ? 1 : 0) - (a.id===prio ? 1 : 0) || a.dirtySince-b.dirtySince
    )[0];
    if (dirty && s.stock.linen > 0) {
      worker.task = dirty.id;
      move(worker, 'linenCart', 'fetchSheets', 'Fetching a clean set for room '+dirty.id);
    } else if (!batch && (s.stock.soiledLinen >= 2 || (s.stock.linen === 0 && s.stock.soiledLinen > 0))) {
      move(worker, 'linenHamper', 'collectSoiled', 'Collecting soiled linen from the hamper');
    } else {
      const stayover = findStayoverRoom(s);
      if (stayover && s.stock.linen>0) {
        worker.stayoverRoom = stayover.id;
        move(worker, 'linenCart', 'fetchSheets', 'Collecting linen for stayover room '+stayover.id);
      } else if (worker.station !== 'laundry') {
        move(worker, 'laundry', 'returnStaff', 'Returning to the laundry station');
      }
    }
  }
}
