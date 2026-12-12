import { minuteOfDay } from './sim-motion.js';
import { offsiteLife } from './staff-roster.js';

const bound = value => Math.max(4, Math.min(100, value));

// The simulation opens during the night shift. Seed from time awake and
// the most recent meal, then integrate the actual day, interruptions included.
export function initialNeeds(profile, now) {
  const awake = minuteOfDay(now - profile.sleepAt - 450);
  const elapsed = minuteOfDay(now - profile.start);
  const sinceMeal = elapsed < profile.hours
    ? elapsed - (elapsed > profile.mealAfter + 22 ? profile.mealAfter + 22 : 0)
    : awake % 300;
  return {
    hunger: bound(12 + sinceMeal * .17), thirst: bound(12 + (awake % 145) * .31),
    fatigue: bound(8 + (awake < 990 ? awake * .082 : (1440 - awake) * .18)),
    intent: 'Get ready for work',
  };
}

export function advanceNeeds(needs, minutes, { asleep, meal, water, rest, active, intent }) {
  const effort = active ? 1.34 : 1;
  needs.hunger = bound(needs.hunger + minutes * (meal ? -3.6 : asleep ? .045 : .17 * effort));
  needs.thirst = bound(needs.thirst + minutes * (water ? -10 : meal ? -3.4 : asleep ? .055 : .30 * effort));
  needs.fatigue = bound(needs.fatigue + minutes * (asleep ? -.20 : rest ? -.42 : .092 * effort));
  needs.intent = intent;
}

export function advanceHomeLife(a, now, minutes) {
  const life = offsiteLife(a.profile, now, a.lastLeft);
  advanceNeeds(a.needs, minutes, life);
  return life;
}

export function needsSnapshot({hunger, thirst, fatigue, intent}) {
  return {hunger: Math.round(hunger), thirst: Math.round(thirst), fatigue: Math.round(fatigue), intent};
}
