import { tables } from './layout.js';
import { minuteOfDay } from './sim-motion.js';

export const windows = [
  {name:'Breakfast', start:420, end:600},
  {name:'Morning café', start:600, end:720},
  {name:'Lunch', start:720, end:840},
  {name:'Afternoon tea', start:840, end:1050},
  {name:'Dinner', start:1080, end:1260},
  {name:'Bar', start:1020, end:1380},
];

export const tableOf = seat => seat?.replace(/Opposite$/, '');

// A seat assignment reserves the whole table on approach. Once the last
// diner leaves, the table remains unavailable until the server resets it.
export function availableTable(s, table) {
  return !s.tableClear?.[table] && !s.guests.some(g => !g.left && tableOf(g.seat) === table);
}

export function diningRoomFull(s) {
  return !tables.some(t => availableTable(s, t.id));
}

export function serverStation(s, server) {
  const t = minuteOfDay(s.now);
  const open = windows.some(w => w.name !== 'Bar' && t >= w.start && t < w.end);
  const diners = s.guests.some(g => g.seat?.startsWith('table'));
  const handover = s.now >= server.shiftStart + server.profile.hours - 5 ||
    s.employees.some(e => e !== server && e.post === 'server' && e.state === 'readyStaff');
  // Host from the floor while there are places to offer. With every table in
  // use or awaiting clearing, keep the aisles clear and watch the pass.
  return (open || diners) && !handover && !diningRoomFull(s) ? 'dining' : 'service';
}
