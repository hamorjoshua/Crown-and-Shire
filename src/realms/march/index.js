// The march: the third realm, the Rook March: a keep and its shires under invasion. A skeleton: the raid rule below is
// a working example of a realm hook. Shire names and layout come from the concept map (docs/design/realm-maps.md);
// reeves, numbers and copy are placeholders until the naming sheet is written. Preview it at ?realm=march. See
// docs/design/realms.md (what the march is for) and docs/design/adding-a-realm.md.
import { defineRealm } from '../define.js';
import { placeholderCopy, placeholderShires } from '../placeholder.js';

// A ring broken by the river (docs/design/maps/march.png). Rook Keep, Gatewick and Peargarth stand inside the
// walls and border each other. Chalkford, Westlea and Kilnfield lie across the river, joined by road, and reach the
// walls only by the two crossings below.
const shires = placeholderShires([
  { id: 'chalkford', name: 'Chalkford', x: 26, y: 24, label: { x: 20, y: 11 }, neighbors: ['westlea', 'bellmarket'] },
  { id: 'westlea', name: 'Westlea', x: 13, y: 49, label: { x: 16, y: 62 }, neighbors: ['chalkford', 'kilnfield'] },
  { id: 'kilnfield', name: 'Kilnfield', x: 24, y: 78, label: { x: 38, y: 88 }, neighbors: ['westlea', 'peargarth'] },
  { id: 'bellmarket', name: 'Gatewick', x: 55, y: 32, label: { x: 54, y: 51 }, neighbors: ['chalkford', 'rookkeep', 'peargarth'] },
  { id: 'peargarth', name: 'Peargarth', x: 83, y: 60, label: { x: 78, y: 82 }, neighbors: ['kilnfield', 'bellmarket', 'rookkeep'] },
  { id: 'rookkeep', name: 'Rook Keep', x: 86, y: 21, label: { x: 81, y: 38 }, neighbors: ['bellmarket', 'peargarth'], yield: 18, income: 9, capacity: 120 },
]);
const OUTER = ['chalkford', 'westlea', 'kilnfield'];
// The two river crossings, the ford and the ferry to the postern, which raiders can cut. For the march's rules to
// come; nothing reads it yet.
export const CROSSINGS = [['chalkford', 'bellmarket'], ['kilnfield', 'peargarth']];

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
  opening: { silver: 100, legitimacy: 62, weather: 'mild', selected: 'rookkeep', tolls: {}, petitions: [], chronicle: [] },
  shires,
  seat: 'rookkeep',
  works: {
    timber: { sites: [] }, court: { sites: ['rookkeep'] }, fair: { sites: [] }, terraces: { sites: [] }, kiln: { sites: [] },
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
