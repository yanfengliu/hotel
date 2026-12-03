import assert from 'node:assert/strict';
import test from 'node:test';
import { createSimulation } from '../src/sim.js';
import {
  bookingWillingness,
  createEconomics,
  dailyUtilityCost,
  inspectPerishableStock,
  pickReadySuite,
  recordExperience,
  suiteTier,
} from '../src/sim-economics.js';

test('suite tiers reflect physical furnishings and match arriving guest archetypes', () => {
  assert.equal(suiteTier('101').name, 'Classic');
  assert.equal(suiteTier('104').name, 'Classic');
  assert.equal(suiteTier('102').name, 'Deluxe King');
  assert.equal(suiteTier('102').hasMinibar, true);
  assert.equal(suiteTier('106').name, 'Deluxe King');
  assert.equal(suiteTier('103').name, 'Garden Suite');
  assert.equal(suiteTier('105').name, 'Garden Suite');
  assert.equal(suiteTier('108').name, 'Garden Suite');

  const readyAll = ['101', '102', '103', '104', '105', '106', '107', '108'].map(id => ({ id, status: 'ready' }));
  assert.equal(pickReadySuite(readyAll, { model: 'luxury-first-class-guest' }).id, '103');
  assert.equal(pickReadySuite(readyAll, { model: 'business-flyer' }).id, '102');
  assert.equal(pickReadySuite(readyAll, { model: 'backpacker-traveller' }).id, '101');
});

test('reputation responds to service quality and shifts booking willingness smoothly', () => {
  const s = { now: 500, sequence: 0, events: [], economics: createEconomics() };
  const baseWilling = bookingWillingness(s, 0.5);
  for (let i = 0; i < 6; i++) recordExperience(s, 5.0);
  const highRep = s.economics.reputation;
  const highWilling = bookingWillingness(s, 0.5);
  assert.ok(highRep > 4.4 && highWilling > baseWilling, 'Higher reputation should lift willingness to pay');

  for (let i = 0; i < 12; i++) recordExperience(s, 2.0, 'Long wait');
  assert.ok(s.economics.reputation < 4.0);
  assert.ok(bookingWillingness(s, 0.5) < baseWilling, 'Lower reputation should reduce willingness to pay');
});

test('perishable cold-chain expiry discards old chilled stock and preserves exact accounting reconciliation', () => {
  const s = {
    now: 4000,
    sequence: 0,
    events: [],
    ledger: [],
    orders: [],
    stock: { food: 6 },
    finance: { cash: 1000, expenses: 0, roomRevenue: 0, foodRevenue: 0, receivables: 0, supplierPayable: 0 },
    economics: createEconomics(),
    kitchen: {
      lots: [
        { id: 'old-cold', shipment: 'old', store: 'cold', location: 'stored', receivedAt: 400, expiresAt: 3280, items: { fish: 4, berries: 4 } },
        { id: 'fresh-dry', shipment: 'new', store: 'dry', location: 'stored', receivedAt: 3500, expiresAt: 23000, items: { pastry: 16 } },
      ],
      trace: [],
    },
    staff: { chef: { name: 'Leo Park' } },
  };
  inspectPerishableStock(s);
  assert.equal(s.stock.food, 4, '8 expired chilled units equal 2 portions removed');
  assert.equal(s.finance.expenses, 8, 'Spoilage expense equals exact unit cost');
  assert.equal(s.economics.breakdown.spoilage, 8);
  assert.equal(s.kitchen.lots.length, 1);
  assert.equal(s.kitchen.lots[0].id, 'fresh-dry');
});

test('housekeeping room priority, minibar revenue, occupancy-scaled utilities, and full P&L breakdown reconcile', () => {
  const sim = createSimulation(147, { startMinute: 490 });
  assert.equal(sim.prioritizeRoom('101').ok, false, 'Cannot prioritize an occupied room');

  let sawMinibar = false;
  let sawPriority = false;
  for (let day = 0; day < 4; day++) {
    sim.advance(1440);
    const snap = sim.snapshot();
    const f = snap.finance;
    // Check working-capital identity stays exact to $0.02 across 4 full days.
    const workingCapitalIncome =
      (f.cash - f.openingCash) +
      (f.receivables - f.openingReceivables) +
      (snap.stock.food - 19) * 4 -
      f.supplierPayable -
      f.accruedWages;
    assert.ok(Math.abs(f.profit - workingCapitalIncome) < 0.02, 'Profit mismatch: ' + f.profit + ' vs ' + workingCapitalIncome);
    // Expense breakdown plus accrued wages matches total reported operating expenses.
    const b = f.breakdown;
    const summed = b.payroll + b.ingredients + b.utilities + b.laundry + b.amenities + b.spoilage + b.linen + f.accruedWages;
    assert.ok(Math.abs(summed - f.expenses) < 0.05, 'Expense breakdown mismatch: ' + summed + ' vs ' + f.expenses);
    assert.ok(b.amenities > 0, 'Room turnover amenities should accrue');
    assert.ok(b.utilities > 0, 'Occupancy-scaled utilities should accrue');
    assert.ok(f.adr > 0 && f.revpar >= 0 && f.reputation >= 1 && f.reputation <= 5);
    if (snap.events.some(e => e.text.includes('minibar'))) sawMinibar = true;

    const dirty = snap.rooms.find(r => r.status === 'dirty');
    if (dirty && !sawPriority) {
      const res = sim.prioritizeRoom(dirty.id);
      assert.equal(res.ok, true);
      assert.equal(sim.snapshot().rooms.find(r => r.id === dirty.id).priority, true);
      sawPriority = true;
    }
  }
  assert.ok(sawMinibar, 'Expected evening minibar refreshment in Deluxe King rooms');
  // Also verify dailyUtilityCost scales with occupancy.
  const lowUtil = dailyUtilityCost({ rooms: [{ status: 'ready' }, { status: 'ready' }], kitchen: { batches: {} } });
  const highUtil = dailyUtilityCost({ rooms: Array.from({ length: 8 }, () => ({ status: 'occupied' })), kitchen: { batches: { beef: {} } } });
  assert.ok(highUtil > lowUtil + 20);
});
