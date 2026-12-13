// The march: the third realm, a keep and its shires under invasion. A skeleton: the raid rule below is a working
// example of a realm hook, and the shires and copy are placeholders until the naming sheet is written. Preview it at
// ?realm=march. See docs/design/realms.md (what the march is for) and docs/design/adding-a-realm.md.
import { defineRealm } from '../define.js';
import { placeholderCopy, placeholderShires } from '../placeholder.js';

// The keep sits in the middle of the map (index 2 borders every other shire). Which shires lie inside its walls
// and which outside is the realm's own data, read by its rules.
const shires = placeholderShires([
  { id: 'march-a', name: 'March A' },
  { id: 'march-b', name: 'March B' },
  { id: 'march-keep', name: 'The Keep', yield: 18, income: 9, capacity: 120 },
  { id: 'march-c', name: 'March C' },
  { id: 'march-d', name: 'March D' },
  { id: 'march-e', name: 'March E' },
]);
const OUTER = ['march-a', 'march-b', 'march-d'];

// Example rule, to be balanced: from the second year, each outer shire has a one-in-five chance each season of a
// raid that carries off a quarter of the grain just gathered. `tools` is documented in adding-a-realm.md.
function raids(state, tools) {
  if (state.turn < 4) return;
  for (const id of OUTER) {
    if (tools.roll(`raid-${id}`) >= 0.2) continue;
    const shire = tools.getShire(state, id);
    const taken = Math.floor(shire.grain / 4);
    if (!taken) continue;
    shire.grain -= taken;
    shire.report.raided = taken;
    const name = tools.shireInfo(id).name;
    tools.addEntry(state, 'weather', `Raiders strike ${name}`,
      `In ${tools.when(state.turn)} raiders carried off ${taken} grain from ${name}.`, id);
    tools.remember(state, shire, 'raid', `Raiders took ${taken} grain from us in ${tools.when(state.turn)}.`, { amount: taken });
  }
}

export default defineRealm({
  id: 'march',
  name: 'The march',
  saveKey: 'crown-and-shire-march-v1',
  startYear: 1334,
  opening: { silver: 100, legitimacy: 62, weather: 'mild', selected: 'march-keep', tolls: {}, petitions: [], chronicle: [] },
  shires,
  seat: 'march-keep',
  works: {
    timber: { sites: [] }, court: { sites: ['march-keep'] }, fair: { sites: [] }, terraces: { sites: [] }, kiln: { sites: [] },
  },
  // Burned fields yield less in every weather; 'smoke' stands for a season of fighting nearby.
  weather: {
    mild: { name: 'Mild weather', factor: 0.9 },
    rain: { name: 'Steady rain', factor: 0.95 },
    dry: { name: 'Dry skies', factor: 0.72 },
    frost: { name: 'Hard frost', factor: 0.68, roadPenalty: 3 },
    smoke: { name: 'Smoke on the horizon', factor: 0.8, roadPenalty: 4, icon: 'shield' },
  },
  harvest: [0.85, 1, 1.4, 0.6],
  weatherBySeason: [
    ['mild', 'rain', 'smoke', 'mild', 'rain'],
    ['dry', 'smoke', 'mild', 'dry', 'smoke'],
    ['rain', 'smoke', 'mild', 'mild', 'smoke'],
    ['frost', 'mild', 'frost', 'smoke', 'frost'],
  ],
  weatherLosses: {},
  drainageBonus: {},
  apart: [],
  rules: { afterHarvest: raids },
  ...placeholderCopy(shires),
});
