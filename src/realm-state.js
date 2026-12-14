import { BASE_POLICIES } from './base-council.js';
import { BASE_WORKS } from './base-works.js';
import { REALM } from './current-realm.js';
import { choose, seasonOf, when } from './prose.js';

export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];

// The shires, works, weather and opening of the realm this page runs: see src/current-realm.js and src/realms/.
export const SHIRES = REALM.shires;
export const POLICIES = { ...BASE_POLICIES, ...REALM.policies };

// Keep the base order for the picker, then append this realm's own commissions.
export const WORKS = { ...BASE_WORKS };
for (const [kind, work] of Object.entries(REALM.works ?? {})) {
  WORKS[kind] = { ...BASE_WORKS[kind], ...work };
}

export const siteOf = kind => WORKS[kind].sites?.[0];
export const allowsWork = (shire, work) => !work.sites || work.sites.includes(shire.id);

export const WEATHER = REALM.weather;
export const LOW_AUTHORITY = 40;
export const HIGH_AUTHORITY = 80;
export const SEED_RESERVE_GRAIN = 4;
export const SAFE_PASSAGE_CAPACITY = 4;
export const FRANCHISE_TOLL = 5;
export const FRANCHISE_REVENUE = 2;
export const ORDINARY_STORAGE = 125;

export const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
export const needs = (shire) => Math.ceil(shire.homes * 0.46);
export const grainCapacity = (shire) => ORDINARY_STORAGE + (inService(shire, 'granary') ? 80 : 0);
export const getShire = (state, id) => state.shires.find((shire) => shire.id === id);
export const inForce = (until, turn) => (until ?? -1) >= turn;
export const shireInfo = (id) => SHIRES.find((shire) => shire.id === id);
export const dateLabel = (turn) => `${SEASONS[turn % 4]}, ${REALM.startYear + Math.floor(turn / 4)}`;

export function householdCapacity(shire) {
  const housing = (shire.built ?? []).reduce((sum, kind) =>
    sum + (inService(shire, kind) ? WORKS[kind]?.housing ?? 0 : 0), 0);
  return shireInfo(shire.id).capacity + (shire.extraPlots ?? 0) + housing;
}

export function inService(shire, kind) {
  return shire.built.includes(kind) && !shire.worn?.includes(kind);
}

export const REPAIR_AGE = 24;
export const WORN_AGE = 32;

export function workAge(shire, kind, turn) {
  const service = shire.serviced?.[kind] ?? shire.record?.findLast(e => e.kind === 'completed' && e.work === kind)?.turn;
  return Math.max(0, turn - (service ?? turn)) + (shire.extraWear?.[kind] ?? 0);
}

export function ageWork(state, shire, kind, damage = 0) {
  shire.serviced ??= {};
  shire.serviced[kind] ??= shire.record?.findLast(e => e.kind === 'completed' && e.work === kind)?.turn ?? state.turn;
  const before = workAge(shire, kind, state.turn);
  if (damage) {
    shire.extraWear ??= {};
    shire.extraWear[kind] = (shire.extraWear[kind] ?? 0) + damage;
  }
  const age = before + damage;
  const work = WORKS[kind].name.toLowerCase();
  const place = shireInfo(shire.id).name;
  if (damage ? before < REPAIR_AGE && age >= REPAIR_AGE : age === REPAIR_AGE) addEntry(state, 'works', `${WORKS[kind].name} upkeep in ${shireInfo(shire.id).name}`,
    choose(state.turn + shire.built.indexOf(kind), [
      `The ${work} at ${place} has served since ${when(shire.serviced[kind])} and now needs mending.`,
      `In ${when(state.turn)} ${place} called for a crew to mend its ${work}.`,
    ]), shire.id);
  if (age >= WORN_AGE && !shire.worn?.includes(kind)) {
    (shire.worn ??= []).push(kind);
    remember(state, shire, 'failure', `In ${when(state.turn)} the ${WORKS[kind].name.toLowerCase()} in ${shireInfo(shire.id).name} fell out of service.`, { work: kind });
    addEntry(state, 'works', `${shireInfo(shire.id).name}’s ${WORKS[kind].name.toLowerCase()} needs repair`,
      `By ${when(state.turn)} the ${WORKS[kind].name.toLowerCase()} at ${shireInfo(shire.id).name} could no longer serve the shire.`, shire.id);
  }
}

export function addEntry(state, type, title, detail, shire) {
  const entry = { turn: state.turn, type, title, detail };
  if (shire) entry.shire = shire;
  state.chronicle.unshift(entry);
  state.chronicle.length = Math.min(state.chronicle.length, 48);
}

export function remember(state, shire, kind, detail, facts = {}) {
  (shire.record ??= []).push({ turn: state.turn, kind, detail, ...facts });
}

export const reeveTitle = id => {
  const { reeve, name } = shireInfo(id);
  return `Reeve ${reeve} of ${name}`;
};

// Hooks and petition handlers share the same state accessors and seeded rolls.
// `roll(label)` is a number in [0, 1) fixed by the realm's seed, the season and the label, so a rule's chances are
// repeatable and never disturb the weather draw. See docs/design/adding-a-realm.md.
export function ruleTools(state, turn = state.turn) {
  return {
    getShire, shireInfo, addEntry, remember, inService, ageWork, needs, clamp, when, seasonOf, choose, grainCapacity, householdCapacity,
    roll(label) {
      let hash = (2166136261 ^ state.seed ^ Math.imul(turn, 2654435761)) >>> 0;
      for (const char of label) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
      return hash / 4294967296;
    },
  };
}
