import { suiteDesigns, bathHasTub } from './suite-design.js';
import { DAY, charge, minuteOfDay, note, post, roundMoney } from './sim-motion.js';
import { recordKitchen } from './sim-kitchen.js';

// Realistic hospitality economics for Juniper House:
// - Three physical suite tiers derived from each room's actual furnishings.
// - Live guest satisfaction & 1.0-5.0 star reputation feeding back into demand & ADR.
// - Smooth willingness-to-pay curve by traveler archetype and reputation.
// - Perishable cold-chain shelf life (chilled lots expire after 48 hours if unrotated).
// - Minibar evening consumption in minibar-equipped Deluxe King suites (102, 106).
// - Occupancy-scaled daily utilities, room-turnover amenity cost, and transparent P&L breakdown.

export function suiteTier(roomId) {
  const d = suiteDesigns[roomId];
  if (!d) return { name: 'Classic', premium: 0, hasMinibar: false, hasDesk: false };
  const hasMinibar = d.storage === 'compact-minibar-fridge';
  const hasDesk = d.chair === 'desk';
  if (bathHasTub(roomId) || d.bed === 'modern-canopy-bed') {
    return { name: 'Garden Suite', premium: 30, hasMinibar, hasDesk };
  }
  if (d.bed === 'upholstered-king-bed' || hasMinibar) {
    return { name: 'Deluxe King', premium: 16, hasMinibar, hasDesk };
  }
  return { name: 'Classic', premium: 0, hasMinibar, hasDesk };
}

export function suiteRate(baseRate, roomId) {
  return Math.round(baseRate + suiteTier(roomId).premium);
}

// Match an arriving guest to their best available ready suite based on wardrobe/archetype.
export function pickReadySuite(rooms, guest) {
  const ready = rooms.filter(r => r.status === 'ready');
  if (!ready.length) return null;
  const model = guest?.model;
  if (model === 'luxury-first-class-guest' || model === 'formal-evening-gala-guest') {
    return ready.find(r => suiteTier(r.id).name === 'Garden Suite') ??
      ready.find(r => suiteTier(r.id).name === 'Deluxe King') ?? ready[0];
  }
  if (model === 'business-flyer') {
    return ready.find(r => suiteTier(r.id).hasDesk) ??
      ready.find(r => suiteTier(r.id).name === 'Deluxe King') ?? ready[0];
  }
  return ready.find(r => suiteTier(r.id).name === 'Classic') ?? ready[0];
}

export function createEconomics() {
  return {
    reputation: 4.5,
    reviews: 14,
    scoreSum: 4.5 * 14,
    priorityRoom: null,
    breakdown: {
      payroll: 0,
      ingredients: 0,
      utilities: 0,
      laundry: 0,
      amenities: 0,
      spoilage: 0,
      linen: 0,
    },
  };
}

export function recordExperience(s, stars, reason = null) {
  const econ = s.economics;
  if (!econ) return;
  const clamped = Math.max(1.0, Math.min(5.0, stars));
  // Exponentially weighted moving average keeps ratings responsive to recent management.
  const weight = Math.min(28, econ.reviews);
  econ.scoreSum = econ.reputation * weight + clamped;
  econ.reviews++;
  econ.reputation = Math.round((econ.scoreSum / (weight + 1)) * 100) / 100;
  if (reason && clamped <= 3.0) {
    note(s, 'frontdesk', 'Guest feedback (' + clamped.toFixed(1) + '★) · ' + reason);
  }
}

// Smooth reputation-sensitive willingness to pay. At Juniper House's baseline 4.5★
// reputation it preserves the opening day's curated arrival schedule, while superior
// service lifts achievable ADR and poor operations erode demand.
export function bookingWillingness(s, draw) {
  const rep = s.economics?.reputation ?? 4.5;
  const delta = rep - 4.5;
  const repAdj = Math.abs(delta) < 0.14 ? 0 : Math.round(delta * 26);
  return 164 + Math.round(draw * 102) + repAdj;
}

// Occupancy-scaled nightly utility & operating overhead posted at midnight audit.
export function dailyUtilityCost(s) {
  const occupied = s.rooms.filter(r => r.status === 'occupied').length;
  const base = 42;
  const perOccupied = 3.0 * occupied;
  const batchKitchen = Object.keys(s.kitchen?.batches || {}).length > 0 ? 3 : 0;
  return roundMoney(base + perOccupied + batchKitchen);
}

// Track expense breakdown cleanly whenever an expense posts to the ledger.
export function trackExpenseCategory(s, kind, amount) {
  const b = s.economics?.breakdown;
  if (!b || amount >= 0) return;
  const abs = Math.abs(amount);
  if (kind === 'payroll') b.payroll = roundMoney(b.payroll + abs);
  else if (kind === 'ingredients') b.ingredients = roundMoney(b.ingredients + abs);
  else if (kind === 'utilities') b.utilities = roundMoney(b.utilities + abs);
  else if (kind === 'laundry') b.laundry = roundMoney(b.laundry + abs);
  else if (kind === 'amenities') b.amenities = roundMoney(b.amenities + abs);
  else if (kind === 'spoilage') b.spoilage = roundMoney(b.spoilage + abs);
  else if (kind === 'supplier') b.linen = roundMoney(b.linen + abs);
}

// Evening minibar consumption in Deluxe King suites (102, 106).
export function maybeMinibarRefreshment(s, guest) {
  if (!guest.room || guest.state !== 'inRoom' || guest.moving) return;
  const tier = suiteTier(guest.room);
  if (!tier.hasMinibar) return;
  const t = minuteOfDay(s.now);
  const day = Math.floor(s.now / DAY);
  const key = 'minibar' + day;
  if (guest.meals.has(key) || t < 1185 || t > 1295) return;
  if ((guest.number + day) % 2 !== 0) return;
  guest.meals.add(key);
  charge(s, guest, 'food', 'Room ' + guest.room + ' · minibar refreshment', 9);
  note(s, 'bar', guest.name + ' enjoyed a minibar refreshment in room ' + guest.room + ' · $9');
}

// Daily 06:00 chilled-stock freshness audit: FIFO cold lots older than 48 hours expire.
// Removes expired units from inventory and posts a matching spoilage expense so
// the hotel's working-capital identity remains exact to $0.00.
export function inspectPerishableStock(s) {
  if (!s.kitchen?.lots) return;
  const held = new Set();
  for (const o of s.orders) for (const r of o.reservation ?? []) {
    if (!r.picked) held.add(r.lot);
  }
  let expiredUnits = 0;
  for (const lot of s.kitchen.lots) {
    if (lot.store !== 'cold' || lot.location !== 'stored' || held.has(lot.id)) continue;
    if (lot.expiresAt == null || s.now < lot.expiresAt) continue;
    const units = Object.values(lot.items).reduce((sum, n) => sum + n, 0);
    if (units <= 0) continue;
    expiredUnits += units;
    for (const k of Object.keys(lot.items)) lot.items[k] = 0;
    recordKitchen(s, { name: s.staff?.chef?.name ?? 'Kitchen', role: 'Chef', station: 'coldStore' },
      'expired', 'Discarded expired chilled stock from ' + lot.id, { lot });
  }
  if (expiredUnits > 0) {
    s.kitchen.lots = s.kitchen.lots.filter(l => Object.values(l.items).reduce((sum, n) => sum + n, 0) > 0);
    s.stock.food = roundMoney(s.stock.food - expiredUnits / 4);
    post(s, 'spoilage', 'Expired chilled pantry stock · ' + (expiredUnits / 4) + ' portions', -expiredUnits, 0);
    note(s, 'delivery', 'Discarded ' + (expiredUnits / 4) + ' expired chilled portions ($' + expiredUnits + ' spoilage)');
  }
}

export function economicsSnapshot(s) {
  const occupiedRooms = s.rooms.filter(r => r.status === 'occupied');
  const occupiedCount = occupiedRooms.length;
  const adr = occupiedCount
    ? roundMoney(occupiedRooms.reduce((sum, r) => {
        const g = s.guests.find(a => a.id === r.guestId);
        return sum + (g?.quotedRate ?? s.rate);
      }, 0) / occupiedCount)
    : s.rate;
  const occupancy = occupiedCount / s.rooms.length;
  const revpar = roundMoney(adr * occupancy);
  return {
    reputation: s.economics.reputation,
    reviews: s.economics.reviews,
    priorityRoom: s.economics.priorityRoom,
    adr,
    revpar,
    tiers: {
      classic: s.rate,
      deluxe: s.rate + 16,
      suite: s.rate + 30,
    },
    breakdown: { ...s.economics.breakdown },
  };
}
