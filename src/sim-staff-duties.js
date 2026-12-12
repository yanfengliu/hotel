import { DAY, STEP, hold, minuteOfDay, send } from './sim-motion.js';
import { homeStation } from './staff-roster.js';
import { barSeats, barServeStation } from './sim-behavior.js';
import { stations, tables } from './layout.js';
import { stationClaimed } from './sim-spatial.js';
import { availableTable, diningRoomFull, serverStation } from './sim-dining-room.js';
import { chooseWeightedAction, recordChosenDuty, updateMind } from './human-mind.js';

// Human-paced proactive agency driven by each employee's attention span, likes,
// dislikes, and live social context—nobody stands staring into the abyss.

function servicePending(s, a) {
  const post = a.post;
  if (post === 'front') {
    return Boolean(s.deskQueue?.length || s.guests?.some(g => !g.left && (g.state === 'fromCurb' || g.state === 'toDesk')));
  }
  if (post === 'cleaner') {
    return Boolean(
      s.rooms?.some(r => r.status === 'dirty') ||
      ['Awaiting transfer', 'Awaiting unload'].includes(s.washer?.stage) ||
      a.stayoverRoom,
    );
  }
  if (post === 'chef') {
    return Boolean(
      s.orders?.some(o => o.status === 'Ordered' && o.kind !== 'Bar') ||
      s.kitchen?.lots?.some(l => l.location === 'receiving') ||
      Object.values(s.kitchen?.batches || {}).some(b => b.stage === 'Cooking' && b.readyAt <= s.now),
    );
  }
  if (post === 'server') {
    const clearDue = Object.entries(s.tableClear || {}).some(([seat, v]) => !barSeats.includes(seat) && v.start != null && v.start + 0.65 <= s.now);
    return Boolean(clearDue || diningRoomFull(s) || s.orders?.some(o => o.kind !== 'Bar' && ['Seated', 'Taking order', 'Ready at pass', 'Collecting', 'Out for service'].includes(o.status)));
  }
  if (post === 'bar') {
    const clearDue = Object.entries(s.tableClear || {}).some(([seat, v]) => barSeats.includes(seat) && v.start != null && v.start + 0.65 <= s.now);
    return Boolean(clearDue || s.orders?.some(o => o.status === 'Ordered' && o.kind === 'Bar'));
  }
  if (post === 'porter') {
    const supplyNear = s.supply && (['At loading dock', 'Receiving', 'Moving to pantry', 'Moving to laundry', 'In transit'].includes(s.supply.stage) || (s.supply.eta != null && s.supply.eta <= s.now + 2.5));
    const shuttleActive = s.vehicles?.some(v => v.kind === 'shuttle' && (v.drop>0 || v.boardingId));
    return Boolean(supplyNear || s.bellQueue?.length || a.bellJob || shuttleActive);
  }
  return false;
}

function shouldPreempt(s, a) {
  if (!a.duty || a.task != null || s.deskCover === a) return true;
  if (servicePending(s, a)) return true;
  const benchFree = ['staffEastBench', 'staffWestBench'].some(seat => !s.employees?.some(e => e.breakSeat === seat));
  if (a.breaks?.[0] && s.now >= a.breaks[0].due && (a.id === 'front-night' || benchFree)) return true;
  if (s.now >= a.shiftStart + a.profile.hours - 4) return true;
  if (s.employees?.some(e => e !== a && e.post === a.post && e.state === 'readyStaff')) return true;
  if (a.dutyTask?.table && !availableTable(s, a.dutyTask.table)) return true;
  const partner=a.dutyTask?.partner;
  if (partner && (partner.moving || !partner.duty || partner.task!=null ||
      !['idle','onDutyTask','greetShuttle'].includes(partner.state) ||
      (a.state==='onDutyTask' && Math.hypot(partner.x-a.x,partner.z-a.z)>3.8))) return true;
  if (a.dutyTask?.turndownRoom) {
    const room = s.rooms?.find(r => r.id === a.dutyTask.turndownRoom);
    const guest = room?.guestId && s.guests?.find(g => g.id === room.guestId);
    if (!room || room.status !== 'occupied' || !guest) return true;
    if (['inRoom', 'sleep', 'washingUp', 'organizingBag', 'toBag', 'toBasin', 'toBed', 'toRoom', 'fromGarden', 'toPack', 'packing', 'toPackWardrobe', 'packWardrobe', 'toSuiteHabit', 'suiteHabit', 'toSuiteRest', 'suiteRest'].includes(guest.state)) return true;
  }
  if (a.dutyTask?.station === 'wineCabinet') {
    if (s.guests?.some(g => !g.left && (g.station === 'barSeatNorth' || g.dest === 'barSeatNorth'))) return true;
  }
  if (a.dutyTask?.barGuestId) {
    const patron = s.guests?.find(g => g.id === a.dutyTask.barGuestId);
    if (!patron || patron.left || patron.state !== 'eating' || !barSeats.includes(patron.station)) return true;
  }
  if (a.dutyTask?.maintRoom) {
    const room = s.rooms?.find(r => r.id === a.dutyTask.maintRoom);
    if (!room || room.status !== 'ready') return true;
  }
  if (a.post === 'maint' && a.dutyTask?.station === 'coldStore') {
    const chef = s.staff?.chef;
    if (chef && (chef.station === 'coldStore' || chef.dest === 'coldStore')) return true;
  }
  if (a.post === 'maint' && ['washer', 'dryer'].includes(a.dutyTask?.station)) {
    const cleaner = s.staff?.cleaner;
    if (cleaner && (cleaner.station === a.dutyTask.station || cleaner.dest === a.dutyTask.station)) return true;
  }
  if (a.post === 'cleaner' && ['washer', 'dryer'].includes(a.dutyTask?.station)) {
    if (s.washer?.stage) return true;
  }
  if (a.post === 'front' && ['lobbyFront', 'lobbyPalm', 'loungeAisle'].includes(a.dutyTask?.station)) {
    if (s.vehicles?.some(v => v.kind === 'shuttle')) return true;
  }
  return false;
}

function findTurndownRoom(s) {
  const day = Math.floor(s.now / DAY);
  const t = minuteOfDay(s.now);
  if (t < 900 || t > 1010) return null;
  for (const r of s.rooms || []) {
    if (r.status !== 'occupied' || r.turndownDay === day) continue;
    const g = s.guests?.find(a => a.id === r.guestId);
    if (!g) continue;
    if (['inTown', 'outing', 'atGarden', 'toGarden', 'eating', 'atMeal'].includes(g.state)) return r;
  }
  return null;
}

function buildCandidates(s, a) {
  const day = Math.floor(s.now / DAY);
  const t = minuteOfDay(s.now);
  const candidates = [];

  if (a.post === 'front') {
    if (a.id === 'front-night' && t < 18 && a.nightAuditDay !== day) {
      const step = a.nightAuditStep ?? 0;
      const steps = [
        { key: 'audit1', tag: 'organizing', station: 'reception', minutes: 3.6, walk: 'Opening the night audit ledger', work: 'Running night audit · reconciling room folios' },
        { key: 'audit2', tag: 'organizing', station: 'receptionKeys', minutes: 2.6, walk: 'Checking physical keys at the cabinet', work: 'Running night audit · verifying room keys and mail slots' },
        { key: 'audit3', tag: 'organizing', station: 'reception', minutes: 3.4, walk: 'Returning to finalize the night audit', work: 'Running night audit · printing morning arrival sheets', completeAudit: true },
      ];
      return steps[step] ? [steps[step]] : [];
    }
    candidates.push(
      { key: 'desk-register', tag: 'organizing', station: 'reception', minutes: 3.2, walk: 'Checking the reservation register', work: 'Reviewing arrival folios and guest preferences at the desk' },
      { key: 'desk-email', tag: 'hospitality', station: 'reception', minutes: 2.9, walk: 'Answering guest inquiries at the desk', work: 'Updating room assignments and replying to booking inquiries' },
      { key: 'key-cabinet', tag: 'organizing', station: 'receptionKeys', minutes: 2.6, walk: 'Stepping back to the key cabinet', work: 'Organizing room keys and guest messages at the cabinet' },
    );
    const shuttleNear = s.vehicles?.some(v => v.kind === 'shuttle');
    if (!shuttleNear) {
      candidates.push(
        a.id === 'front-night'
          ? { key: 'lobby-plants', tag: 'greenery', station: 'lobbyPalm', minutes: 2.6, walk: 'Walking over to tend the lobby palm planters', work: 'Checking soil and misting the lobby palm planters' }
          : { key: 'lobby-mat', tag: 'tidying', station: 'lobbyFront', minutes: 2.2, walk: 'Checking the front entrance', work: 'Straightening the entrance rug and checking the lobby' },
        { key: 'lounge-tidy', tag: 'tidying', station: 'loungeAisle', minutes: 2.4, walk: 'Checking the reading lounge', work: 'Tidying magazines and cushions in the reading lounge' },
      );
    }
    const porter = s.staff?.porter;
    if (porter?.duty && !porter.moving && ['lobbyGreet', 'bellCart', 'deskSide'].includes(porter.station)) {
      candidates.push({
        key: 'chat-porter', partner:porter, tag: 'social', priority: 1.35, station: 'reception', minutes: 1.8,
        walk: 'Chatting with ' + porter.name, work: 'Chatting with ' + porter.name + ' about incoming arrivals',
        workMethod: 'chat', pose: 'idle',
      });
    }
    return candidates;
  }

  if (a.post === 'chef') {
    candidates.push(
      { key: 'prep-mise', tag: 'craft', station: 'prepBench', minutes: 3.8, walk: 'Moving to the prep bench for mise en place', work: 'Prepping herb garnishes and arranging tasting spoons' },
      { key: 'prep-wipe', tag: 'tidying', station: 'prepBench', minutes: 3.4, walk: 'Wiping down the prep bench', work: 'Sanitizing stainless prep surfaces and organizing boards' },
      { key: 'cold-check', tag: 'organizing', station: 'coldStore', minutes: 2.8, walk: 'Checking the cold store', work: 'Checking produce freshness and chilled stock rotation' },
      { key: 'dry-check', tag: 'organizing', station: 'dryStore', minutes: 2.8, walk: 'Checking the dry pantry', work: 'Checking spice jars, dry pantry par levels, and labels' },
      { key: 'pass-polish', tag: 'tidying', station: 'passShelf', minutes: 3.0, walk: 'Checking the plating pass', work: 'Wiping the pass counter and warming service plates' },
    );
    const server = s.staff?.server;
    if (server?.duty && !server.moving && ['dining', 'service', 'kitchenPass'].includes(server.station)) {
      candidates.push({
        key: 'chat-server', partner:server, tag: 'social', priority: 1.25, station: 'passShelf', minutes: 1.6,
        walk: 'Stepping to the pass to chat with ' + server.name, work: 'Discussing today’s menu specials with ' + server.name,
        workMethod: 'chat', pose: 'idle',
      });
    }
    return candidates;
  }

  if (a.post === 'server') {
    const free = tables.filter(t => availableTable(s, t.id));
    candidates.push(
      { key: 'buffet-tend', tag: 'tidying', station: 'buffetStation', minutes: 2.8, walk: 'Walking to tend the buffet counter', work: 'Folding cloth napkins and replenishing the buffet counter' },
      { key: 'buffet-tongs', tag: 'hospitality', station: 'buffetStation', minutes: 2.4, walk: 'Polishing buffet serviceware', work: 'Polishing serving tongs and arranging café trays' },
      { key: 'dining-notes', tag: 'organizing', station: 'dining', minutes: 2.4, walk: 'Checking table reservations', work: 'Reviewing table reservations and daily specials on notepad', workMethod: 'orderPad' },
      { key: 'dining-entry', tag: 'hospitality', station: 'diningEntry', minutes: 2.0, walk: 'Stepping to the dining entrance', work: 'Watching the dining room entrance for walk-ins', pose: 'idle' },
    );
    if (free.length) {
      const tbl = free[(a.dutySeq ?? 0) % free.length].id;
      candidates.push({
        key: 'table-align-' + tbl, tag: 'tidying', priority: 1.2, table: tbl, station: tbl + 'Serve', minutes: 2.5,
        walk: 'Checking place settings at ' + tbl,
        work: 'Aligning chairs, polishing cutlery, and checking table ' + tbl.slice(5) + ' lantern',
      });
    }
    const chef = s.staff?.chef;
    if (chef?.duty && !chef.moving && ['kitchen', 'prepBench', 'passShelf'].includes(chef.station)) {
      candidates.push({
        key: 'chat-chef', partner:chef, tag: 'social', priority: 1.25, station: 'kitchenPass', minutes: 1.6,
        walk: 'Checking in with ' + chef.name + ' at the pass', work: 'Chatting with ' + chef.name + ' about today’s kitchen specials',
        workMethod: 'chat', pose: 'idle',
      });
    }
    return candidates;
  }

  if (a.post === 'bar') {
    // Highest priority when idle: actually converse with seated patrons drinking at the bar!
    const seatedPatron = s.guests?.find(g => !g.left && g.state === 'eating' && barSeats.includes(g.station));
    if (seatedPatron) {
      candidates.push({
        key: 'bar-chat-' + seatedPatron.id, tag: 'social', priority: 2.1,
        station: barServeStation(seatedPatron.station), minutes: 2.4,
        walk: 'Stepping over to chat with ' + seatedPatron.name,
        work: 'Chatting with ' + seatedPatron.name + ' over their drink at the bar',
        workMethod: 'barChat', pose: 'idle', barGuestId: seatedPatron.id,
      });
    }
    candidates.push(
      { key: 'polish-crystal', tag: 'craft', station: 'bar', minutes: 3.0, walk: 'Polishing crystal glassware', work: 'Polishing stemmed wine glasses behind the bar', workMethod: 'polishGlass' },
      { key: 'prep-citrus', tag: 'craft', station: 'bar', minutes: 2.6, walk: 'Prepping bar garnishes', work: 'Slicing fresh citrus garnishes and wiping the bar top', workMethod: 'polishGlass' },
      { key: 'bar-rail', tag: 'tidying', station: 'barSouth', minutes: 2.2, walk: 'Tidying the south bar wing', work: 'Arranging coasters and polishing the brass rail', workMethod: 'polishGlass' },
    );
    const northFree = !s.guests?.some(g => !g.left && (g.station === 'barSeatNorth' || g.dest === 'barSeatNorth'));
    if (northFree) {
      candidates.push({
        key: 'wine-cabinet', tag: 'organizing', station: 'wineCabinet', minutes: 2.4,
        walk: 'Walking to the wine cabinet', work: 'Checking cellar vintages and straightening wine bottles',
      });
    }
    return candidates;
  }

  if (a.post === 'cleaner') {
    const turndown = findTurndownRoom(s);
    if (turndown) {
      candidates.push({
        key: 'turndown-' + turndown.id, tag: 'hospitality', priority: 2.4,
        station: 'room' + turndown.id + 'Bed', minutes: 3.2,
        walk: 'Going to room ' + turndown.id + ' for afternoon turndown',
        work: 'Turning down bedding and refreshing amenities in room ' + turndown.id,
        turndownRoom: turndown.id,
      });
    }
    candidates.push(
      { key: 'lounge-cushions', tag: 'tidying', station: 'loungeAisle', minutes: 2.8, walk: 'Walking to tidy the reading lounge', work: 'Fluffing sofa cushions and wiping the travertine coffee table' },
      { key: 'linen-restock', tag: 'organizing', station: 'linenCart', minutes: 2.6, walk: 'Organizing the linen trolley', work: 'Folding crisp towels and restocking amenity trays on the linen cart' },
      { key: 'lobby-polish', tag: 'tidying', station: 'lobbyPalm', minutes: 2.4, walk: 'Tidying the front lobby', work: 'Dusting lobby planters and straightening entrance seating' },
      { key: 'hall-check', tag: 'tidying', station: 'hall', minutes: 2.2, walk: 'Inspecting the suite corridor', work: 'Checking hallway runner alignment and brass wall sconces' },
    );
    if (!s.washer?.stage) {
      candidates.push({
        key: 'washer-wipe', tag: 'organizing', station: 'washer', minutes: 2.2,
        walk: 'Checking the laundry machines', work: 'Wiping washer door seals and sorting spare bath towels',
      });
    }
    return candidates;
  }

  if (a.post === 'porter') {
    candidates.push(
      { key: 'lobby-welcome', tag: 'hospitality', priority: 1.3, station: 'lobbyGreet', minutes: 2.8, walk: 'Heading to the front entrance', work: 'Standing by at the entrance for luggage requests', pose: 'idle' },
      { key: 'polish-bellcart', tag: 'tidying', priority: 1.15, station: 'bellCart', minutes: 2.6, walk: 'Walking to polish the bellman cart', work: 'Polishing the brass bellman cart and checking luggage tags' },
      { key: 'receiving-audit', tag: 'organizing', station: 'receivingLedger', minutes: 2.4, walk: 'Reviewing the receiving manifest', work: 'Auditing delivery receipts in the receiving ledger' },
      { key: 'west-strip', tag: 'outdoors', station: 'bikeRack', minutes: 2.2, walk: 'Stepping outside to check the west service path', work: 'Checking the west cycle rack and keeping the service strip tidy' },
    );
    const front = s.staff?.front;
    if (front?.duty && !front.moving && front.station === 'reception' && !s.deskQueue?.length) {
      candidates.push({
        key: 'chat-front', partner:front, tag: 'social', priority: 1.35, station: 'deskSide', minutes: 1.8,
        walk: 'Checking in with ' + front.name + ' at reception',
        work: 'Chatting with ' + front.name + ' about afternoon shuttle arrivals',
        workMethod: 'chat', pose: 'idle',
      });
    }
    return candidates;
  }

  if (a.post === 'maint') {
    const readyRoom = (s.rooms || []).find(r => r.status === 'ready' && !a.completedDuties?.['room-maint-'+r.id]);
    const cleanerBusyWasher = s.staff?.cleaner && ['washer', 'dryer'].includes(s.staff.cleaner.station || s.staff.cleaner.dest);
    const chefBusyCold = s.staff?.chef && (s.staff.chef.station === 'coldStore' || s.staff.chef.dest === 'coldStore');
    candidates.push(
      { key: 'bridge-check', tag: 'outdoors', priority: 1.25, station: 'bridgeApex', minutes: 3.0, walk: 'Walking out to inspect the garden creek bridge', work: 'Inspecting garden bollards and wooden creek bridge railings', workMethod: 'wrench' },
      { key: 'lobby-lamps', tag: 'craft', station: 'lobbyFront', minutes: 2.6, walk: 'Inspecting lobby lighting and entrance doors', work: 'Testing entrance brass lamps and adjusting door closers', workMethod: 'clipboard' },
      { key: 'utility-log', tag: 'organizing', priority: 1.25, station: 'utilityBench', minutes: 2.8, walk: 'Returning to log maintenance notes', work: 'Logging preventive maintenance checklists and checking tools', workMethod: 'clipboard' },
      { key: 'bike-bolts', tag: 'outdoors', station: 'bikeRack', minutes: 2.4, walk: 'Checking west exterior fixtures', work: 'Tightening bike-rack anchors and testing loading dock lighting', workMethod: 'wrench' },
    );
    if (readyRoom) {
      candidates.push({
        key: 'room-maint-' + readyRoom.id, tag: 'craft', priority: 1.3,
        station: 'room' + readyRoom.id + 'Bath', minutes: 2.8,
        walk: 'Going to room ' + readyRoom.id + ' for preventive maintenance',
        work: 'Checking plumbing fixtures and HVAC thermostat in room ' + readyRoom.id,
        workMethod: 'wrench', maintRoom: readyRoom.id,
      });
    }
    if (!cleanerBusyWasher) {
      candidates.push({
        key: 'laundry-mech', tag: 'craft', station: 'washer', minutes: 2.6,
        walk: 'Inspecting commercial laundry machines', work: 'Checking commercial washer hoses and dryer lint traps',
        workMethod: 'wrench',
      });
    }
    if (!chefBusyCold) {
      candidates.push({
        key: 'cold-seals', tag: 'craft', station: 'coldStore', minutes: 2.4,
        walk: 'Checking kitchen cold store seals', work: 'Checking cold-store compressor gauges and door gaskets',
        workMethod: 'wrench',
      });
    }
    return candidates;
  }

  return candidates;
}

function preferredHome(s, a) {
  return a.post === 'server' ? serverStation(s, a) : homeStation(s,a.post);
}

// Quiet work can occupy a long lull, while checks and conversations have a
// finite frequency. A completed inspection stays done for the rest of a shift.
const interval = {
  'lobby-plants':DAY, 'lounge-tidy':130, 'lobby-mat':155, 'key-cabinet':80,
  'bridge-check':250, 'bike-bolts':DAY, 'cold-seals':DAY, 'laundry-mech':DAY, 'lobby-lamps':230,
  'utility-log':42, 'polish-bellcart':130, 'west-strip':160, 'receiving-audit':65,
  'cold-check':65, 'dry-check':100, 'wine-cabinet':90, 'prep-citrus':55,
  'lounge-cushions':80,'hall-check':60,'lobby-polish':105,'washer-wipe':120,
};

const quietWork = {
  front:['Checking future bookings against room availability','Following up on reservation requests','Updating the desk log and preparing guest folios'],
  porter:['Sorting parcels and labeling stored luggage','Checking upcoming transfers and guest requests','Reconciling inventory with delivery paperwork'],
  maint:['Refurbishing spare door hardware at the bench','Servicing tools and replacing worn fittings','Testing spare thermostats at the workbench'],
  chef:['Reviewing recipes and the next service plan','Arranging the range and cleaning cookware'],
  cleaner:['Sorting linen by size and setting aside worn sheets','Preparing towel bundles for the next rooms'],
  bar:['Checking the bar stock sheet and tallying sales','Polishing clean glassware and stocking the shelves'],
  server:['Preparing cutlery rolls for the next service','Organizing trays and side plates'],
};

function availableDuties(s,a) {
  const options=buildCandidates(s,a).filter(c=>{
    if (!stations[c.station] || c.partner?.task!=null) return false;
    // A colleague heading there already has first use of the workspace.
    if (stationClaimed(s,a,c.station)) return false;
    const target=stations[c.station];
    if (c.partner && Math.hypot(c.partner.x-target.x,c.partner.z-target.z)>3.8) return false;
    const last=a.completedDuties?.[c.key];
    const minimum=interval[c.key] ?? (c.tag==='social'?80:22);
    return last==null || s.now-last>=minimum;
  });
  if(options.some(c=>c.key.startsWith('audit'))) return options;
  const work=quietWork[a.post];
  const index=(a.dutySeq??0)%work.length;
  const station=a.post==='porter'?'receivingLedger':preferredHome(s,a);
  options.push({key:'station-'+index,tag:'organizing',priority:a.needs?.fatigue>=65?1.15:.7,
    station,minutes:a.post==='maint'?17:7,walk:'Returning to the '+a.role.toLowerCase()+' station',
    work:work[index],workMethod:a.post==='maint'?'wrench':null});
  return options;
}

export function abortStaffDuty(s, a) {
  if (a.state !== 'toDuty' && a.state !== 'onDutyTask') return;
  a.dutyTask = null;
  a.workMethod = null;
  const home = preferredHome(s, a);
  const serverImmediate = a.post === 'server' && (
    s.orders?.some(o => ['Seated', 'Taking order', 'Ready at pass', 'Collecting', 'Out for service'].includes(o.status)) ||
    Object.entries(s.tableClear || {}).some(([seat, v]) => !barSeats.includes(seat) && v.start != null && v.start + 0.65 <= s.now)
  );
  if (a.post !== 'front' && (a.post !== 'server' ? servicePending(s, a) : serverImmediate)) {
    a.moving = false;
    a.path = [];
    hold(a, 'idle', 'On duty', 0);
    return;
  }
  if (a.station === home && !a.moving) {
    hold(a, 'idle', 'On duty', 0);
  } else {
    send(a, home, 'returnStaff', 'Returning to ' + a.role.toLowerCase() + ' station');
  }
}

export function advanceStaffDuties(s, a) {
  if (!a.duty || !['front', 'chef', 'server', 'bar', 'cleaner', 'porter', 'maint'].includes(a.post)) return;

  updateMind(a, a.state === 'idle' && !a.moving);

  if (a.state === 'toDuty' || a.state === 'onDutyTask') {
    if (shouldPreempt(s, a)) {
      abortStaffDuty(s, a);
      return;
    }
    if (a.moving) return;
    const duty = a.dutyTask;
    if (!duty) { abortStaffDuty(s, a); return; }
    if (a.state === 'toDuty') {
      a.workMethod = duty.workMethod ?? null;
      hold(a, 'onDutyTask', duty.work, duty.minutes, duty.pose ?? 'work');
      return;
    }
    a.remaining -= STEP;
    if (a.remaining > 1e-6) return;

    const day = Math.floor(s.now / DAY);
    (a.completedDuties??={})[duty.key]=s.now;
    if (duty.turndownRoom) {
      const room = s.rooms?.find(r => r.id === duty.turndownRoom);
      if (room) room.turndownDay = day;
    }
    if (duty.key.startsWith('audit')) {
      if (duty.completeAudit) {
        a.nightAuditDay = day;
        a.nightAuditStep = 0;
        a.restlessness = 0.25;
      } else {
        a.nightAuditStep = (a.nightAuditStep ?? 0) + 1;
        a.restlessness = 0.95;
      }
    } else {
      a.dutySeq = (a.dutySeq ?? 0) + 1;
      // Leave a natural 0.8–1.8 min breather before attention-span restlessness picks the next task.
      a.restlessness = 0.15;
    }

    a.dutyTask = null;
    a.workMethod = null;
    const home = preferredHome(s, a);
    if (a.station === home) hold(a, 'idle', 'On duty', 0);
    else send(a, home, 'returnStaff', 'Returning to the ' + a.role.toLowerCase() + ' station');
    return;
  }

  if (a.state !== 'idle' || a.moving || a.task != null || s.deskCover === a) return;
  if (servicePending(s, a)) return;
  if (s.now >= a.shiftStart + a.profile.hours - 6) return;
  const benchFree = ['staffEastBench', 'staffWestBench'].some(seat => !s.employees?.some(e => e.breakSeat === seat));
  if (a.breaks?.[0] && s.now >= a.breaks[0].due - 3 && (a.id === 'front-night' || benchFree)) return;
  if (s.employees?.some(e => e !== a && e.post === a.post && e.state === 'readyStaff')) return;

  const isNightAuditWindow = a.id === 'front-night' && minuteOfDay(s.now) < 18 && a.nightAuditDay !== Math.floor(s.now / DAY);
  if (!isNightAuditWindow && (a.restlessness ?? 0) < 1.0) return;

  const day = Math.floor(s.now / DAY);
  const candidates = availableDuties(s,a);
  const duty = chooseWeightedAction(a, candidates, day, a.dutySeq ?? 0);
  if (!duty) return;
  recordChosenDuty(a, duty.key);
  // Even a short conversation interrupted by a customer counts as a visit.
  if (duty.partner) (a.completedDuties??={})[duty.key]=s.now;
  a.dutyTask = duty;
  if (a.station === duty.station) {
    a.workMethod = duty.workMethod ?? null;
    hold(a, 'onDutyTask', duty.work, duty.minutes, duty.pose ?? 'work');
  } else {
    send(a, duty.station, 'toDuty', duty.walk);
  }
}
