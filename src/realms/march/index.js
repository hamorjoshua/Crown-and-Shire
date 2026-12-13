// The Rook March, the third posting. Preview at ?realm=march.
import { defineRealm } from '../define.js';
import { placeholderCopy, placeholderShires } from '../placeholder.js';

const shires = placeholderShires([
  { id: 'march-a', name: 'Chalkford', reeve: 'Wat', terrain: 'The chalk crossing', x: 53, y: 77 },
  { id: 'march-b', name: 'Westlea', reeve: 'Giles', terrain: 'Scorched water meadows', x: 13, y: 59 },
  { id: 'march-keep', name: 'Rook Keep', reeve: 'Maud', terrain: 'The walled rock spur', x: 70, y: 27, yield: 18, income: 9, capacity: 120 },
  { id: 'march-c', name: 'Gatewick', reeve: 'Piers', terrain: 'Market at the gate', x: 38, y: 49 },
  { id: 'march-d', name: 'Kilnfield', reeve: 'Emme', terrain: 'The clay pits', x: 25, y: 86 },
  { id: 'march-e', name: 'Peargarth', reeve: 'Cecily', terrain: 'The abbey orchard', x: 74, y: 55 },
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
  name: 'The Rook March',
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
