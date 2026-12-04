import { STEP } from './sim-motion.js';
import { guestHash } from './sim-behavior.js';

// Human personality, likes/dislikes, attention spans, and restlessness model.
// Every person has distinct preferences that steer what they choose to do whenever
// they have a quiet moment—nobody stands staring blankly into the abyss.

const STAFF_MINDS = {
  front: {
    attentionSpan: 2.0, sociability: 0.85,
    likes: ['orderly counters', 'warm guest welcomes', 'morning walks'],
    dislikes: ['standing idle', 'cluttered desks'],
    weights: { hospitality: 1.5, organizing: 1.4, tidying: 1.2, social: 1.3 },
  },
  'front-late': {
    attentionSpan: 1.9, sociability: 0.88,
    likes: ['lively evenings', 'acoustic guitar', 'helping travelers'],
    dislikes: ['empty lobbies', 'standing around'],
    weights: { hospitality: 1.6, social: 1.5, organizing: 1.2, tidying: 1.1 },
  },
  'front-night': {
    attentionSpan: 2.6, sociability: 0.50,
    likes: ['tending indoor plants', 'balanced ledgers', 'calm night shifts'],
    dislikes: ['sloppy records', 'staring at walls'],
    weights: { organizing: 1.6, greenery: 1.7, tidying: 1.2, hospitality: 1.0 },
  },
  cleaner: {
    attentionSpan: 1.8, sociability: 0.55,
    likes: ['crisp folded linens', 'spotless suites', 'morning rhythm'],
    dislikes: ['wrinkled cushions', 'waiting around'],
    weights: { tidying: 1.6, organizing: 1.4, craft: 1.2, social: 0.8 },
  },
  'cleaner-late': {
    attentionSpan: 1.6, sociability: 0.72,
    likes: ['evening turndown touches', 'tidy lounges', 'family dinners'],
    dislikes: ['idle afternoons', 'dusty tables'],
    weights: { tidying: 1.6, hospitality: 1.4, organizing: 1.3, social: 1.0 },
  },
  chef: {
    attentionSpan: 2.6, sociability: 0.68,
    likes: ['fresh market produce', 'sharp knives', 'clean stainless counters'],
    dislikes: ['stale stock', 'standing idle at the range'],
    weights: { craft: 1.6, organizing: 1.4, tidying: 1.3, social: 1.1 },
  },
  'chef-late': {
    attentionSpan: 2.6, sociability: 0.64,
    likes: ['slow roasting', 'recipe prep', 'tidy plating stations'],
    dislikes: ['messy benches', 'doing nothing between rushes'],
    weights: { craft: 1.5, tidying: 1.5, organizing: 1.3, social: 1.0 },
  },
  server: {
    attentionSpan: 1.5, sociability: 0.86,
    likes: ['attentive table service', 'river walks', 'aligned bistro chairs'],
    dislikes: ['crooked tables', 'hiding in the back pass'],
    weights: { hospitality: 1.6, tidying: 1.5, social: 1.4, organizing: 1.1 },
  },
  'server-late': {
    attentionSpan: 1.6, sociability: 0.84,
    likes: ['candlelit dining', 'practising piano', 'chatting with regulars'],
    dislikes: ['empty hands', 'unpolished cutlery'],
    weights: { hospitality: 1.6, social: 1.5, tidying: 1.4, organizing: 1.1 },
  },
  bar: {
    attentionSpan: 1.6, sociability: 0.92,
    likes: ['sparkling glassware', 'bar banter', 'fresh citrus garnishes'],
    dislikes: ['spotted glasses', 'silent bar counters'],
    weights: { social: 1.9, craft: 1.6, organizing: 1.3, tidying: 1.2 },
  },
  porter: {
    attentionSpan: 1.6, sociability: 0.88,
    likes: ['greeting arrivals', 'gleaming brass', 'fresh outdoor air'],
    dislikes: ['being cooped up in back-of-house', 'waiting around'],
    weights: { hospitality: 1.7, social: 1.5, outdoors: 1.4, organizing: 1.1 },
  },
  'porter-late': {
    attentionSpan: 1.7, sociability: 0.86,
    likes: ['meeting travelers', 'smooth lobby flow', 'catching up with friends'],
    dislikes: ['standing alone in receiving', 'unattended entrances'],
    weights: { hospitality: 1.6, social: 1.6, tidying: 1.2, organizing: 1.1 },
  },
  maint: {
    attentionSpan: 1.6, sociability: 0.60,
    likes: ['fine woodwork', 'preventive checks', 'meticulous maintenance logs'],
    dislikes: ['squeaky hinges', 'sitting idle'],
    weights: { craft: 1.6, outdoors: 1.5, organizing: 1.55, tidying: 1.1 },
  },
};

const GUEST_ARCHETYPES = [
  {
    label: 'Outdoorsy explorer',
    attentionSpan: 14, sociability: 0.72,
    likes: ['creek walks', 'morning espresso', 'fresh air'],
    dislikes: ['sitting indoors too long', 'stuffy rooms'],
    weights: { outdoors: 1.7, window: 1.5, lounge: 1.3, cafe: 1.4, rest: 0.7 },
  },
  {
    label: 'Sociable traveler',
    attentionSpan: 16, sociability: 0.90,
    likes: ['lively lounges', 'evening cocktails', 'afternoon tea'],
    dislikes: ['quiet isolation', 'waiting alone'],
    weights: { lounge: 1.7, bar: 1.7, cafe: 1.5, window: 1.1, rest: 0.8 },
  },
  {
    label: 'Reflective reader',
    attentionSpan: 24, sociability: 0.45,
    likes: ['quiet books', 'hot tea', 'garden views'],
    dislikes: ['rushed schedules', 'loud crowds'],
    weights: { nook: 1.6, window: 1.5, lounge: 1.3, rest: 1.4, cafe: 1.1 },
  },
  {
    label: 'Crisp organizer',
    attentionSpan: 18, sociability: 0.62,
    likes: ['neat wardrobes', 'punctual coffee', 'calm workspaces'],
    dislikes: ['clutter', 'wasted afternoons'],
    weights: { nook: 1.6, cafe: 1.5, lounge: 1.2, outdoors: 1.2, rest: 0.9 },
  },
];

export function personalityFor(actor) {
  if (!actor) return GUEST_ARCHETYPES[0];
  if (STAFF_MINDS[actor.id]) return STAFF_MINDS[actor.id];
  const seed = actor.number ?? (actor.localId ? Number(actor.localId.split('-')[1]) + 17 : 1);
  return GUEST_ARCHETYPES[Math.abs(seed) % GUEST_ARCHETYPES.length];
}

export function updateMind(actor, isIdle) {
  const mind = personalityFor(actor);
  if (actor.restlessness == null) actor.restlessness = 0.25;
  if (isIdle) {
    actor.restlessness = Math.min(1.5, actor.restlessness + STEP / mind.attentionSpan);
  } else {
    actor.restlessness = Math.max(0, actor.restlessness - STEP * 0.65);
  }
}

export function moodOf(actor) {
  const s = actor.state;
  if (s === 'sleep' || s === 'suiteRest') return 'Resting';
  if (s === 'onBreak' || s === 'deskMeal' || s === 'atGarden' || s === 'outing') return 'Unwinding';
  if (actor.workMethod === 'barChat' || actor.workMethod === 'chat' || actor.companion) return 'Sociable';
  if (['takeOrder', 'checkTable', 'collectCheck', 'greetShuttle', 'pushBellCart', 'deliverLuggage', 'handingOver', 'takingOver'].includes(s)) return 'Warm & attentive';
  if (['cooking', 'portionDish', 'portionBatch', 'dressPlate', 'cleaning', 'cleaningBath', 'makingBed', 'strippingBed', 'unloading'].includes(s)) return 'Focused';
  if (s === 'onDutyTask' || s === 'suiteHabit' || s === 'washingUp' || s === 'organizingBag') return 'Engaged';
  if ((actor.restlessness ?? 0) > 0.72) return 'Restless';
  return 'Attentive';
}

// Pick the highest-utility candidate action using this person's likes/weights,
// penalizing recently repeated activities so behavior feels organically varied.
export function chooseWeightedAction(actor, candidates, day, seq) {
  if (!candidates.length) return null;
  const mind = personalityFor(actor);
  const recent = actor.recentDuties || [];
  let best = null;
  let bestScore = -Infinity;
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    const base = c.priority ?? 1.0;
    const affinity = mind.weights?.[c.tag] ?? 1.0;
    const repeatPenalty = recent[0] === c.key ? 0.22 : recent[1] === c.key ? 0.55 : 1.0;
    const jitter = 0.86 + guestHash((seq + 1) * 19 + i * 7 + (actor.profile?.start ?? actor.number ?? 3), day, 89) * 0.28;
    const score = base * affinity * repeatPenalty * jitter;
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}

export function recordChosenDuty(actor, key) {
  if (!key) return;
  const prev = actor.recentDuties || [];
  actor.recentDuties = [key, prev[0]].filter(Boolean);
}
