// The north: the second realm, the Alderwater. A skeleton: its mechanics are set, and its shire names and layout
// come from the concept map (docs/design/realm-maps.md). Reeves, numbers and copy are placeholders until the naming
// sheet is written. Preview it at ?realm=north. See docs/design/realms.md (what the north is for) and
// docs/design/adding-a-realm.md (how to finish it).
import { defineRealm } from '../define.js';
import { placeholderCopy, placeholderShires } from '../placeholder.js';

// A lake with the seat on a peninsula in the middle (docs/design/maps/north.png). Bellness reaches the other
// shores only across the water; the rest are joined by a shore road, and Rimegate by a pass to Tarnfoot alone.
const shires = placeholderShires([
  { id: 'rimegate', name: 'Rimegate', x: 10, y: 17, label: { x: 26, y: 15 }, neighbors: ['tarnfoot'] },
  { id: 'tarnfoot', name: 'Tarnfoot', x: 17, y: 47, label: { x: 32, y: 48 }, neighbors: ['rimegate', 'larchbank', 'bellness'] },
  { id: 'larchbank', name: 'Larchbank', x: 14, y: 75, label: { x: 30, y: 85 }, neighbors: ['tarnfoot', 'bellness', 'sillwick'] },
  { id: 'bellness', name: 'Bellness', x: 55, y: 46, label: { x: 55, y: 73 }, neighbors: ['tarnfoot', 'larchbank', 'birchfold', 'sillwick'], yield: 26, income: 8, capacity: 110 },
  { id: 'birchfold', name: 'Birchfold', x: 83, y: 23, label: { x: 80, y: 40 }, neighbors: ['bellness', 'sillwick'] },
  { id: 'sillwick', name: 'Sillwick', x: 88, y: 79, label: { x: 78, y: 72 }, neighbors: ['larchbank', 'bellness', 'birchfold'] },
]);

// Borders that cross the lake: frozen in a deep freeze (an ice road), open water in summer (boats), and impassable
// in the thaw. For the north's rules to come; nothing reads it yet.
export const LAKE_CROSSINGS = [['bellness', 'tarnfoot'], ['bellness', 'larchbank'], ['bellness', 'birchfold'], ['bellness', 'sillwick']];
// The pass: the first border to close in a blizzard. Also for the rules to come.
export const PASS = ['rimegate', 'tarnfoot'];

export default defineRealm({
  id: 'north',
  name: 'The north',
  saveKey: 'crown-and-shire-north-v1',
  startYear: 1309,
  opening: { silver: 110, legitimacy: 65, weather: 'snow', selected: 'bellness', tolls: {}, petitions: [], chronicle: [] },
  shires,
  seat: 'bellness',
  // No site works until the naming sheet decides where (or whether) they stand. Drainage stays generic.
  works: {
    timber: { sites: [] }, court: { sites: ['bellness'] }, fair: { sites: [] }, terraces: { sites: [] }, kiln: { sites: [] },
  },
  // Every season is snowy. Starting values to balance: a shorter, summer-heavy growing year (3.1 against the vale's
  // 4.1 over four seasons, nothing in winter), and weather that closes the roads rather than spoiling the bins.
  // There is no rain here, so damp never rots the stores (see dampStores): storage is the north's strength.
  weather: {
    mild: { name: 'Clear cold', factor: 1, icon: 'sun' },
    snow: { name: 'Heavy snow', factor: 0.9, roadPenalty: 3, icon: 'snowflake' },
    thaw: { name: 'Spring thaw', factor: 0.92, roadPenalty: 2, icon: 'waves' },
    freeze: { name: 'Deep freeze', factor: 0.8, roadPenalty: 6, icon: 'snowflake' },
    blizzard: { name: 'Blizzard', factor: 0.75, roadPenalty: 99, icon: 'snowflake' },
  },
  harvest: [0.35, 1.75, 1, 0],
  weatherBySeason: [
    ['thaw', 'snow', 'mild', 'thaw', 'snow'],
    ['mild', 'mild', 'snow', 'mild', 'mild'],
    ['snow', 'mild', 'freeze', 'snow', 'mild'],
    ['blizzard', 'freeze', 'snow', 'blizzard', 'freeze'],
  ],
  weatherLosses: {},
  drainageBonus: {},
  apart: [],
  ...placeholderCopy(shires),
});
