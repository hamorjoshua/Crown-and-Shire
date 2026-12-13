// The north: the second realm. A skeleton: its mechanics are set, its shires and copy are placeholders until the
// naming sheet is written. Preview it at ?realm=north. See docs/design/realms.md (what the north is for) and
// docs/design/adding-a-realm.md (how to finish it).
import { defineRealm } from '../define.js';
import { placeholderCopy, placeholderShires } from '../placeholder.js';

const shires = placeholderShires([
  { id: 'north-a', name: 'North A' },
  { id: 'north-b', name: 'North B' },
  { id: 'north-seat', name: 'North Seat', yield: 26, income: 8, capacity: 110 },
  { id: 'north-c', name: 'North C' },
  { id: 'north-d', name: 'North D' },
  { id: 'north-e', name: 'North E' },
]);

export default defineRealm({
  id: 'north',
  name: 'The north',
  saveKey: 'crown-and-shire-north-v1',
  startYear: 1309,
  opening: { silver: 110, legitimacy: 65, weather: 'snow', selected: 'north-a', tolls: {}, petitions: [], chronicle: [] },
  shires,
  seat: 'north-seat',
  // No site works until the naming sheet decides where (or whether) they stand. Drainage stays generic.
  works: {
    timber: { sites: [] }, court: { sites: ['north-seat'] }, fair: { sites: [] }, terraces: { sites: [] }, kiln: { sites: [] },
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
