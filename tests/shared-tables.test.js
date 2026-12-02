import test from 'node:test';
import assert from 'node:assert/strict';
import { createSimulation } from '../src/sim.js';
import { route, stations, tables } from '../src/layout.js';

function advanceTo(sim, minute) {
  sim.advance(minute - sim.snapshot().minute);
  return sim.snapshot();
}

function distanceToSegment(point, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const fraction = ((point.x - a.x) * dx + (point.z - a.z) * dz) / (dx * dx + dz * dz);
  const t = Math.min(1, Math.max(0, fraction));
  return Math.hypot(point.x - a.x - t * dx, point.z - a.z - t * dz);
}

test('companion chairs face their own table and leave a clear path for each handoff', () => {
  for (const table of tables) {
    const seat = stations[table.id], companion = table.id + 'Opposite', opposite = stations[companion];
    assert(Math.hypot((seat.x + opposite.x) / 2 - table.x, (seat.z + opposite.z) / 2 - table.z) < 1e-6);
    const dx = table.x - opposite.x, dz = table.z - opposite.z;
    assert(Math.abs(Math.sin(opposite.facing) * dx + Math.cos(opposite.facing) * dz - .78) < 1e-6);
    const serve = stations[companion + 'Serve'];
    assert(Math.abs(Math.hypot(serve.x - opposite.x, serve.z - opposite.z) - .69) < 1e-6);
    for (const [from, to] of [['diningEntry', companion], ['service', companion + 'Serve']]) {
      const path = [stations[from], ...route(from, to, {publicOnly: from === 'diningEntry'})];
      for (const [i, end] of path.slice(1).entries()) {
        for (const other of tables) assert(distanceToSegment(other, path[i], end) > .74, from + ' to ' + to);
        if (from === 'service') {
          assert(distanceToSegment(seat, path[i], end) > .66, 'Server clears first diner at ' + table.id);
          assert(distanceToSegment(opposite, path[i], end) > .66, 'Server clears companion at ' + table.id);
        }
      }
    }
  }
});

test('scheduled companions share real seats, receive separate dishes and settle each check once', () => {
  const sim = createSimulation(147, {startMinute: 493});
  const opening = sim.snapshot().agents.filter(a => a.station?.startsWith('table') && a.pose === 'sit');
  assert.equal(opening.length, 4);
  assert.equal(opening.filter(a => a.state === 'eating').length, 3);
  assert(opening.some(a => a.name === 'Maya Brooks' && a.station === 'table2' && a.state === 'eating'));

  const waiting = advanceTo(sim, 510).service.orders.find(o => o.guest === 'Noor Evans');
  assert.equal(waiting.status, 'Waiting for companion');
  for (const [at, done, names, kind, price] of [
    [540, 559, ['Noor Evans', 'Felix Cole'], 'Breakfast', 17],
    [762, 785, ['Sol Rivera', 'Iris Shah'], 'Lunch', 25],
    [1135, 1168, ['Ada Hill', 'Remy Chen'], 'Dinner', 39],
  ]) {
    const eating = advanceTo(sim, at);
    const pair = names.map(name => eating.agents.find(a => a.name === name));
    assert.equal(pair[1].station, pair[0].station + 'Opposite');
    assert(pair.every(a => a.role === 'Diner' && a.state === 'eating' && a.meal.kind === kind));
    const tickets = names.map(name => eating.service.orders.find(o => o.guest === name && o.kind === kind));
    assert.equal(new Set(tickets.map(o => o.id)).size, 2);
    assert(tickets.every(o => o.status === 'Eating' && o.amount === price));
    const settled = advanceTo(sim, done);
    for (const name of names) {
      const charges = settled.ledger.filter(e => e.kind === 'food' && e.label.startsWith(name + ' · ') && e.minute >= tickets[0].minute);
      const payments = settled.ledger.filter(e => e.kind === 'payment' && e.label === name + ' · restaurant check' && e.minute >= tickets[0].minute);
      assert.deepEqual(charges.map(e => [e.amount, e.cashChange]), [[price, 0]]);
      assert.deepEqual(payments.map(e => [e.amount, e.cashChange]), [[0, price]]);
      assert(payments[0].minute > charges[0].minute);
    }
  }
});

test('turnover starts when the last companion departs', () => {
  const sim = createSimulation(147, {startMinute: 554});
  const occupied = sim.snapshot();
  assert.equal(occupied.service.freeTables, 3);
  assert(occupied.agents.some(a => a.name === 'Felix Cole' && a.station === 'table2Opposite'));
  assert(occupied.ledger.some(e => e.label === 'Noor Evans · restaurant check'));
  const paid = advanceTo(sim, 559).ledger.find(e => e.label === 'Felix Cole · restaurant check');
  assert(paid);
  function tablesReceivingGuests(snapshot) {
    return new Set(snapshot.agents.filter(a => a.destination?.startsWith('table') &&
      ['eating','atMeal','toMeal'].includes(a.state)).map(a => a.destination.replace(/Opposite$/, ''))).size;
  }
  for (const [elapsed, resetting] of [[2.9, 1], [3, 0]]) {
    const s = advanceTo(sim, paid.minute + elapsed);
    assert.equal(s.service.tables - tablesReceivingGuests(s) - s.service.freeTables, resetting);
  }
});
