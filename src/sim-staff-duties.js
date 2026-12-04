import { DAY, STEP, hold, minuteOfDay, send } from './sim-motion.js';
import { posts } from './staff-roster.js';
import { barSeats, guestHash } from './sim-behavior.js';
import { stations } from './layout.js';

// Purposeful, interruptible ambient duties that keep hotel staff naturally active
// during quiet stretches without ever delaying guest service, meals, breaks, or handovers.

function servicePending(s, a) {
  const post = a.post;
  if (post === 'front') return Boolean(s.deskQueue?.length);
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
    const clearDue = Object.entries(s.tableClear || {}).some(([seat, v]) => !barSeats.includes(seat) && v.start != null);
    return Boolean(clearDue || s.orders?.some(o => o.kind !== 'Bar' && ['Seated', 'Taking order', 'Ordered', 'Preparing', 'Ready at pass', 'Collecting', 'Out for service'].includes(o.status)));
  }
  if (post === 'bar') {
    const clearDue = Object.entries(s.tableClear || {}).some(([seat, v]) => barSeats.includes(seat) && v.start != null && v.start + 0.65 <= s.now);
    return Boolean(clearDue || s.orders?.some(o => o.status === 'Ordered' && o.kind === 'Bar'));
  }
  if (post === 'porter') {
    const supplyNear = s.supply && (['At loading dock', 'Receiving', 'Moving to pantry', 'Moving to laundry', 'In transit'].includes(s.supply.stage) || (s.supply.eta != null && s.supply.eta <= s.now + 13));
    const shuttleActive = s.vehicles?.some(v => v.kind === 'shuttle' && (v.state === 'inbound' || v.state === 'boarding'));
    return Boolean(supplyNear || s.bellQueue?.length || a.bellJob || shuttleActive);
  }
  return false;
}

function shouldPreempt(s, a) {
  if (!a.duty || a.task != null || s.deskCover === a) return true;
  if (servicePending(s, a)) return true;
  if (a.breaks?.[0] && s.now >= a.breaks[0].due) return true;
  if (s.now >= a.shiftStart + a.profile.hours - 4) return true;
  if (s.employees?.some(e => e !== a && e.post === a.post && e.state === 'readyStaff')) return true;
  // Never stay in an occupied suite if its guest is heading back or inside.
  if (a.dutyTask?.turndownRoom) {
    const room = s.rooms?.find(r => r.id === a.dutyTask.turndownRoom);
    const guest = room?.guestId && s.guests?.find(g => g.id === room.guestId);
    if (!room || room.status !== 'occupied' || !guest) return true;
    if (['inRoom', 'sleep', 'washingUp', 'organizingBag', 'toBag', 'toBasin', 'toBed', 'toRoom', 'fromGarden', 'toPack', 'packing', 'toPackWardrobe', 'packWardrobe', 'toSuiteHabit', 'suiteHabit', 'toSuiteRest', 'suiteRest'].includes(guest.state)) return true;
  }
  // Never crowd the north bar stool if a patron sits down or approaches it.
  if (a.dutyTask?.station === 'wineCabinet') {
    if (s.guests?.some(g => !g.left && (g.station === 'barSeatNorth' || g.dest === 'barSeatNorth'))) return true;
  }
  // Maintenance never stays inside a room if it is no longer vacant & ready, or in another worker's station.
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
    // Safe only when guest is clearly out of the suite (town, lounge, garden, bar, or restaurant).
    if (['inTown', 'outing', 'atGarden', 'toGarden', 'eating', 'atMeal'].includes(g.state)) return r;
  }
  return null;
}

function freeCleanTable(s) {
  for (const id of ['table1', 'table2', 'table3', 'table4']) {
    if (s.tableClear?.[id]) continue;
    const busy = s.guests?.some(g => !g.left && (g.station?.startsWith(id) || g.dest?.startsWith(id)));
    if (!busy && stations[id + 'Serve']) return id;
  }
  return null;
}

function pickAmbientDuty(s, a) {
  const day = Math.floor(s.now / DAY);
  const t = minuteOfDay(s.now);
  const seq = a.dutySeq ?? 0;

  if (a.post === 'front') {
    // Visible Midnight Night Audit sequence for the overnight clerk (00:00-00:18).
    if (a.id === 'front-night' && t < 18 && a.nightAuditDay !== day) {
      const step = a.nightAuditStep ?? 0;
      const steps = [
        { station: 'reception', minutes: 3.6, walk: 'Opening the night audit ledger', work: 'Running night audit · reconciling room folios' },
        { station: 'receptionKeys', minutes: 2.6, walk: 'Checking physical keys at the cabinet', work: 'Running night audit · verifying room keys and mail slots' },
        { station: 'reception', minutes: 3.4, walk: 'Returning to finalize the night audit', work: 'Running night audit · printing morning arrival sheets', completeAudit: true },
      ];
      return steps[step] ?? null;
    }
    const rotation = [
      { station: 'reception', minutes: 3.0, walk: 'Opening the reservation register', work: 'Reviewing arrival folios and room assignments' },
      { station: 'receptionKeys', minutes: 2.4, walk: 'Stepping back to the key cabinet', work: 'Organizing room keys and messages at the cabinet' },
      { station: 'reception', minutes: 2.8, walk: 'Checking the front-desk register', work: 'Updating the guest register and house status' },
    ];
    return rotation[seq % rotation.length];
  }

  if (a.post === 'chef') {
    const rotation = [
      { station: 'prepBench', minutes: 2.8, walk: 'Moving to the prep bench for mise en place', work: 'Wiping down the prep bench and setting mise en place' },
      { station: 'coldStore', minutes: 1.8, walk: 'Checking the cold store', work: 'Checking fridge temperature and rotating chilled stock' },
      { station: 'dryStore', minutes: 1.8, walk: 'Checking the dry pantry', work: 'Checking dry pantry par levels and ingredient labels' },
      { station: 'prepBench', minutes: 2.6, walk: 'Organizing tools at the prep bench', work: 'Arranging tasting spoons and prepping service garnishes' },
    ];
    return rotation[seq % rotation.length];
  }

  if (a.post === 'server') {
    const table = freeCleanTable(s);
    const rotation = [
      { station: 'buffetStation', minutes: 2.6, walk: 'Walking to tend the buffet counter', work: 'Checking chafing dishes and replenishing the buffet counter' },
      table
        ? { station: table + 'Serve', minutes: 2.4, walk: 'Checking place settings at ' + table, work: 'Straightening linens and cutlery at dining table ' + table.slice(5) }
        : { station: 'diningCross', minutes: 2.2, walk: 'Walking the dining floor', work: 'Inspecting dining room tables and glassware' },
      { station: 'buffetStation', minutes: 2.4, walk: 'Inspecting the chafing buffet', work: 'Polishing serving tongs and arranging breakfast trays' },
    ];
    return rotation[seq % rotation.length];
  }

  if (a.post === 'bar') {
    const northFree = !s.guests?.some(g => !g.left && (g.station === 'barSeatNorth' || g.dest === 'barSeatNorth'));
    const rotation = [
      { station: 'bar', minutes: 3.2, walk: 'Stepping to the glassware rack', work: 'Polishing stemmed wine glasses behind the bar', workMethod: 'polishGlass' },
      northFree
        ? { station: 'wineCabinet', minutes: 2.2, walk: 'Walking to the wine cabinet', work: 'Checking cellar vintages in the wine cabinet' }
        : { station: 'bar', minutes: 2.8, walk: 'Checking bar garnishes', work: 'Polishing cocktail glassware and wiping the counter', workMethod: 'polishGlass' },
      { station: 'bar', minutes: 2.8, walk: 'Tidying the bar station', work: 'Polishing glasses and restocking citrus garnishes', workMethod: 'polishGlass' },
    ];
    return rotation[seq % rotation.length];
  }

  if (a.post === 'cleaner') {
    const turndown = findTurndownRoom(s);
    if (turndown) {
      return {
        station: 'room' + turndown.id + 'Bed',
        minutes: 3.2,
        walk: 'Going to room ' + turndown.id + ' for afternoon turndown',
        work: 'Turning down bedding and refreshing amenities in room ' + turndown.id,
        turndownRoom: turndown.id,
      };
    }
    const rotation = [
      { station: 'loungeAisle', minutes: 2.6, walk: 'Walking to tidy the reading lounge', work: 'Straightening sofa cushions and tidying the lounge table' },
      { station: 'linenCart', minutes: 2.4, walk: 'Checking the linen trolley', work: 'Restocking folded towels and toiletries on the linen cart' },
      { station: 'lobbyFront', minutes: 2.4, walk: 'Walking to tidy the lobby entrance', work: 'Tidying the lobby entrance and straightening seating' },
    ];
    return rotation[seq % rotation.length];
  }

  if (a.post === 'porter') {
    const rotation = [
      { station: 'bellCart', minutes: 2.4, walk: 'Walking to check the brass bellman cart', work: 'Polishing the brass bellman cart and checking luggage tags' },
      { station: 'lobbyGreet', minutes: 2.2, walk: 'Checking the hotel entrance', work: 'Tidying the entrance mat and greeting passing guests' },
      { station: 'receiving', minutes: 2.6, walk: 'Reviewing the receiving manifest', work: 'Auditing delivery receipts in the receiving ledger' },
    ];
    return rotation[seq % rotation.length];
  }

  if (a.post === 'maint') {
    const readyRoom = (s.rooms || []).find(r => r.status === 'ready');
    const cleanerBusyWasher = s.staff?.cleaner && ['washer', 'dryer'].includes(s.staff.cleaner.station || s.staff.cleaner.dest);
    const chefBusyCold = s.staff?.chef && (s.staff.chef.station === 'coldStore' || s.staff.chef.dest === 'coldStore');
    const rotation = [
      { station: 'bridgeApex', minutes: 2.8, walk: 'Walking out to inspect the garden creek bridge', work: 'Inspecting garden bollards and wooden creek bridge railings', workMethod: 'wrench' },
      readyRoom
        ? { station: 'room' + readyRoom.id + 'Bath', minutes: 2.8, walk: 'Going to room ' + readyRoom.id + ' for preventive maintenance', work: 'Checking plumbing fixtures and HVAC thermostat in room ' + readyRoom.id, workMethod: 'wrench', maintRoom: readyRoom.id }
        : { station: 'lobbyFront', minutes: 2.4, walk: 'Inspecting the lobby entrance doors', work: 'Checking entrance door hinges and canopy lighting', workMethod: 'clipboard' },
      { station: 'lobbyFront', minutes: 2.5, walk: 'Inspecting lobby lighting and fixtures', work: 'Testing entrance brass lamps and door closers', workMethod: 'clipboard' },
      !cleanerBusyWasher
        ? { station: 'washer', minutes: 2.4, walk: 'Inspecting commercial laundry machines', work: 'Checking commercial washer hoses and dryer lint traps', workMethod: 'wrench' }
        : { station: 'utilityBench', minutes: 2.6, walk: 'Returning to the utility bench', work: 'Logging maintenance checklists and organizing tools', workMethod: 'clipboard' },
      !chefBusyCold
        ? { station: 'coldStore', minutes: 2.2, walk: 'Checking the kitchen cold store seals', work: 'Checking cold-store compressor gauges and door gaskets', workMethod: 'wrench' }
        : { station: 'utilityBench', minutes: 2.5, walk: 'Updating the maintenance log', work: 'Logging utility meter readings and inspection schedule', workMethod: 'clipboard' },
      { station: 'utilityBench', minutes: 2.6, walk: 'Returning to log maintenance notes', work: 'Logging preventive maintenance report and tool check', workMethod: 'clipboard' },
    ];
    return rotation[seq % rotation.length];
  }

  return null;
}

function cooldownFor(s, a) {
  const day = Math.floor(s.now / DAY);
  const h = guestHash((a.dutySeq ?? 0) + a.profile.start, day, 37);
  if (a.post === 'maint') return 6 + h * 5;
  if (a.id === 'cleaner-late') return 9 + h * 6;
  if (a.post === 'bar') return 12 + h * 8;
  if (a.post === 'server') return 13 + h * 8;
  if (a.post === 'front') return 16 + h * 10;
  return 15 + h * 9;
}

export function abortStaffDuty(s, a) {
  if (a.state !== 'toDuty' && a.state !== 'onDutyTask') return;
  a.dutyTask = null;
  a.workMethod = null;
  const home = posts[a.post].home;
  // When preempted by real work, non-desk staff switch to idle immediately from their current position
  // only if a task is immediately dispatchable (not a still-cooking order for the server).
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

  // Track continuous idle time so staff never dart away 1 second after a task.
  if (a.state === 'idle' && !a.moving) {
    if (a.idleSince == null) a.idleSince = s.now;
  } else if (a.state !== 'toDuty' && a.state !== 'onDutyTask') {
    a.idleSince = null;
  }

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
      hold(a, 'onDutyTask', duty.work, duty.minutes, 'work');
      return;
    }
    a.remaining -= STEP;
    if (a.remaining > 1e-6) return;

    const day = Math.floor(s.now / DAY);
    if (duty.turndownRoom) {
      const room = s.rooms?.find(r => r.id === duty.turndownRoom);
      if (room) room.turndownDay = day;
    }
    if (a.id === 'front-night' && minuteOfDay(s.now) < 22 && a.nightAuditDay !== day) {
      if (duty.completeAudit) {
        a.nightAuditDay = day;
        a.nightAuditStep = 0;
        a.nextDutyAt = s.now + cooldownFor(s, a);
      } else {
        a.nightAuditStep = (a.nightAuditStep ?? 0) + 1;
        a.nextDutyAt = s.now + 0.4;
      }
    } else {
      a.dutySeq = (a.dutySeq ?? 0) + 1;
      a.nextDutyAt = s.now + cooldownFor(s, a);
    }

    a.dutyTask = null;
    a.workMethod = null;
    a.idleSince = null;
    const home = posts[a.post].home;
    if (a.station === home) hold(a, 'idle', 'On duty', 0);
    else send(a, home, 'returnStaff', 'Returning to the ' + a.role.toLowerCase() + ' station');
    return;
  }

  if (a.state !== 'idle' || a.moving || a.task != null || s.deskCover === a) return;
  if (servicePending(s, a)) return;
  if (s.now >= a.shiftStart + a.profile.hours - 10) return;
  if (a.breaks?.[0] && s.now >= a.breaks[0].due - 5) return;
  if (s.employees?.some(e => e !== a && e.post === a.post && e.state === 'readyStaff')) return;

  const isNightAuditWindow = a.id === 'front-night' && minuteOfDay(s.now) < 18 && a.nightAuditDay !== Math.floor(s.now / DAY);
  if (!isNightAuditWindow) {
    // Allow opening morning rush and breakfast departure study (08:10-08:25) to run uninterrupted.
    if (s.now < 506) return;
    if (a.idleSince == null || s.now - a.idleSince < 5.0) return;
    if (a.nextDutyAt != null && s.now < a.nextDutyAt) return;
  } else if (a.nextDutyAt != null && s.now < a.nextDutyAt) {
    return;
  }

  const duty = pickAmbientDuty(s, a);
  if (!duty || !stations[duty.station]) return;
  a.dutyTask = duty;
  if (a.station === duty.station) {
    a.workMethod = duty.workMethod ?? null;
    hold(a, 'onDutyTask', duty.work, duty.minutes, 'work');
  } else {
    send(a, duty.station, 'toDuty', duty.walk);
  }
}
