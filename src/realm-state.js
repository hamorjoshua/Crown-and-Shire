import { REALM } from './current-realm.js';
import { choose, seasonOf, when } from './prose.js';

export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];

// The shires, works, weather and opening of the realm this page runs: see src/current-realm.js and src/realms/.
export const SHIRES = REALM.shires;

const BASE_WORKS = {
  timber: { name: 'Royal timber yard', icon: 'trees', cost: 20, duration: 2, upkeep: 1, description: 'Supply this shire and its neighbors with repair timber for up to 18 silver off each repair (at least 2 silver for labor). Neighboring carts need an open road. Timber growing makes two good farming plots marginal while the yard is working.' },
  court: { name: 'Royal courthouse', icon: 'scale', cost: 28, duration: 2, upkeep: 1, description: 'Clerks cover joint mediation fees of 6 silver, or 12 after a cited loss. Settle a repayment claim or hear a reeve returning for another mediation within four seasons and the circuit sits here for a year, saving up to 18 silver per season. At restored authority, a claimant supporter seeking a fair hearing will sit at the bench.' },
  fair: { name: 'Grain fair', icon: 'store', cost: 22, duration: 2, upkeep: 1, description: 'On ordinary outbound shipments the fair keeps one grain in four, up to 3 per neighbor, and earns 6 silver per grain retained. A shorted shire can seek compensation and take the fair to court.' },
  road: { upkeep: 1, name: 'Royal road', icon: 'route', cost: 26, duration: 4, description: 'Paving adds 6 loads plus 2 per working market at either end. The route keeps its capacity during road failure. The sponsor collects 1 silver per grain carried on it, up to 12 per season.' },
  terraces: { upkeep: 1, name: 'Hillside terraces', icon: 'mountain', cost: 22, duration: 2, description: 'Retaining walls hold topsoil on worked marginal plots: each yields two prime plots’ crop, three in wet seasons.' },
  kiln: { upkeep: 1, name: 'Grain drying kiln', icon: 'wheat', cost: 20, duration: 2, description: 'Dry grain from the fields before storage. With a working granary, salvage one grain per two brought in from a wet harvest, and halve wet-harvest rot.' },
  granary: { upkeep: 1, name: 'Granary', icon: 'wheat', cost: 30, duration: 2, description: 'Adds room for 80 grain and reduces spoilage and wet-harvest rot. A half-season of working stocks stays in ordinary bins. Keep the first 5 grain saved from storage losses or kiln drying. Remit up to 4 more at 2 silver each while retaining a half-season’s reserve.' },
  market: { upkeep: 1, name: 'Market hall', icon: 'store', cost: 32, duration: 3, description: 'Adds 4 loads on established routes (trust 3). Stall dues bring in 1 silver per 2 grain traded, up to 8 a season.' },
  drainage: { upkeep: 1, name: 'Drainage works', icon: 'waves', cost: 30, duration: 2, description: 'Drains worked marginal fields in wet seasons.' },
};

// A realm places its site works (timber, court, fair, terraces, kiln) and may rename or redescribe any work.
export const WORKS = Object.fromEntries(Object.entries(BASE_WORKS).map(([kind, work]) => [kind, { ...work, ...REALM.works?.[kind] }]));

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
  return shireInfo(shire.id).capacity + (shire.extraPlots ?? 0);
}

export function inService(shire, kind) {
  return shire.built.includes(kind) && !shire.worn?.includes(kind);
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
    getShire, shireInfo, addEntry, remember, inService, needs, clamp, when, seasonOf, choose, grainCapacity, householdCapacity,
    roll(label) {
      let hash = (2166136261 ^ state.seed ^ Math.imul(turn, 2654435761)) >>> 0;
      for (const char of label) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
      return hash / 4294967296;
    },
  };
}
