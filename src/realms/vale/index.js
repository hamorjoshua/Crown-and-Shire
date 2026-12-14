// The vale: the first realm of the campaign, and the game as it was before there were realms. Every rule and line
// of copy that names one of its shires lives here, so the simulation in src/realm.js can run any realm's pack.
// See docs/design/adding-a-realm.md for what each field does.
import { defineRealm } from '../define.js';

export default defineRealm({
  id: 'vale',
  name: 'The vale',
  // The first realm keeps the save key the game had before realms existed, so existing saves carry on.
  saveKey: 'crown-and-shire-v1',
  startYear: 1284,
  opening: {
    silver: 124, legitimacy: 72, weather: 'rain', selected: 'reedmere',
    tolls: { greenholt: 3 },
    petitions: [
      { id: 'reedmere-grain-0', shire: 'reedmere', kind: 'grain', opened: 0, cause: 'Floodwater got into our winter grain. Our neighbors need their seed for spring. Send a load down to the mere.' },
      { id: 'greenholt-toll-0', shire: 'greenholt', kind: 'toll', opened: 0, cause: 'Since we raised the bridge toll, the abbey traders have taken the long way round. Set a toll we can both accept.' },
    ],
    chronicle: [
      { turn: 0, type: 'weather', title: 'Spring rains flood Reedmere', detail: 'Low fields are waterlogged and the shire’s winter grain stores have fallen to 8.' },
      { turn: 0, type: 'trade', title: 'Barleywick opens its granaries', detail: 'A strong harvest left the west with 72 grain. Its surplus could cover a neighbor’s shortfall.' },
    ],
  },
  shires: [
    { id: 'highfell', reeve: 'Edith', name: 'Highfell', terrain: 'Upland pastures', icon: 'mountain', x: 14, y: 19, label: { x: 15, y: 36 }, yield: 20, income: 3, capacity: 73, neighbors: ['greenholt', 'kingsbridge', 'barleywick'], start: { homes: 51, grain: 23, contentment: 64, friction: 1 } },
    { id: 'greenholt', reeve: 'Oswin', name: 'Greenholt', terrain: 'The royal forest', icon: 'trees', x: 80, y: 24, label: { x: 62, y: 15 }, yield: 25, income: 4, capacity: 82, neighbors: ['highfell', 'kingsbridge', 'thornabbey'], start: { homes: 57, grain: 26, contentment: 61, friction: 2 } },
    { id: 'kingsbridge', reeve: 'Alys', name: 'Kingsbridge', terrain: 'Seat of the Crown', icon: 'castle', x: 47, y: 47, label: { x: 42, y: 60 }, yield: 31, income: 9, capacity: 126, neighbors: ['highfell', 'greenholt', 'barleywick', 'reedmere', 'thornabbey'], start: { homes: 86, grain: 42, contentment: 76, friction: 0 } },
    { id: 'barleywick', reeve: 'Martin', name: 'Barleywick', terrain: 'Open fields', icon: 'wheat', x: 17, y: 66, label: { x: 16, y: 91 }, yield: 43, income: 5, capacity: 114, neighbors: ['highfell', 'kingsbridge', 'reedmere'], start: { homes: 78, grain: 72, contentment: 74, friction: 0 } },
    { id: 'reedmere', reeve: 'Agnes', name: 'Reedmere', terrain: 'Lowland marshes', icon: 'waves', x: 82, y: 78, label: { x: 69, y: 91 }, yield: 24, income: 3, capacity: 78, neighbors: ['barleywick', 'kingsbridge', 'thornabbey'], start: { homes: 49, grain: 8, contentment: 44, friction: 3 } },
    { id: 'thornabbey', reeve: 'Hugh', name: 'Thorn Abbey', terrain: 'Abbey and market', icon: 'church', x: 90, y: 48, label: { x: 73, y: 58 }, yield: 33, income: 5, capacity: 97, neighbors: ['greenholt', 'kingsbridge', 'reedmere'], start: { homes: 61, grain: 43, contentment: 70, friction: 0 } },
  ],
  // The seat of the Crown: where the royal courthouse sits and the circuit is held.
  seat: 'kingsbridge',
  works: {
    timber: { name: 'Royal timber yard', icon: 'trees', sites: ['greenholt'], description: 'Supply Greenholt and its neighbors with repair timber for up to 18 silver off each repair (at least 2 silver for labor). Neighboring carts need an open road. Timber growing makes two good farming plots marginal while the yard is working.' },
    court: { name: 'Royal courthouse', icon: 'scale', sites: ['kingsbridge'], description: 'Clerks cover joint mediation fees of 6 silver, or 12 after a cited loss. Settle a repayment claim or hear a reeve returning for another mediation within four seasons and the circuit sits at Kingsbridge for a year, saving up to 18 silver per season. At restored authority, a claimant supporter seeking a fair hearing will sit at the bench.' },
    fair: { name: 'Abbey grain fair', icon: 'store', sites: ['thornabbey'], description: 'On ordinary outbound shipments the abbey keeps one grain in four, up to 3 per neighbor, and earns 6 silver per grain retained. A shorted shire can seek compensation and take the abbey to court.' },
    terraces: { name: 'Hillside terraces', icon: 'mountain', sites: ['highfell'], description: 'Retaining walls hold topsoil on worked marginal plots: each yields two prime plots’ crop, three in wet seasons.' },
    kiln: { name: 'Grain drying kiln', icon: 'wheat', sites: ['barleywick', 'reedmere'], description: 'Dry grain from the fields before storage. With a working granary, salvage one grain per two brought in from a wet harvest, and halve wet-harvest rot.' },
    drainage: { name: 'Drainage works', icon: 'waves', description: 'Drains worked marginal fields in wet seasons. In the Reedmere marshes, saves 14 grain in rain or flood, prevents flood losses and saves 5 grain when waterlogged ground freezes.' },
  },
  weather: {
    mild: { name: 'Mild weather', factor: 1 },
    rain: { name: 'Steady rain', factor: 1.1 },
    dry: { name: 'Dry skies', factor: 0.77, plea: 'Our crop suffered in the dry weather', trouble: 'the fields dried out' },
    frost: { name: 'Hard frost', factor: 0.71, roadPenalty: 3, plea: 'The frost bit into our harvest', trouble: 'frost cut the crop' },
    flood: { name: 'River flooding', factor: 0.94, plea: 'The river took part of our crop', trouble: 'floodwater covered the fields' },
  },
  harvest: [0.89, 1.05, 1.53, 0.65],
  weatherBySeason: [
    ['mild', 'rain', 'mild', 'flood', 'rain'],
    ['mild', 'dry', 'mild', 'dry', 'rain'],
    ['rain', 'mild', 'mild', 'flood', 'mild'],
    ['mild', 'frost', 'mild', 'frost', 'mild'],
  ],
  // Grain a shire loses in a given weather: [without drainage works, with them]. Drainage only answers where
  // drainageBonus names the shire, and there it also saves that much grain in rain or flood.
  weatherLosses: {
    reedmere: { flood: [20, 0], frost: [7, 2] },
    highfell: { frost: [6, 6] },
    barleywick: { dry: [9, 9] },
  },
  drainageBonus: { reedmere: 14 },
  // Route ribbons for these pairs are never placed side by side (their names are both long).
  apart: [['kingsbridge', 'reedmere']],
  districts: { highfell: 'the uplands', greenholt: 'the forest', barleywick: 'the open fields',
    reedmere: 'the marsh', kingsbridge: 'the town by the bridge', thornabbey: 'the abbey market' },
  traits: {
    highfell: ['A small harvest', 'Frost costs 6 grain', 'Can build hillside terraces'],
    greenholt: ['Can build the royal timber yard'],
    kingsbridge: ['The richest shire in silver', 'Borders all five other shires', 'Can build the royal courthouse'],
    barleywick: ['The largest harvest in the realm', 'Dry seasons cost 9 grain', 'Can build a drying kiln'],
    reedmere: ['Floods cost 20 grain', 'Frost costs 7 grain', 'Drainage ends flood losses and cuts frost to 2', 'Can build a drying kiln'],
    thornabbey: ['Can build the abbey grain fair, which keeps a share of grain shipped out'],
  },
  voices: {
    highfell: {
      home: "our hill farms",
      hearing: ["I came down from the fell", "I spoke for the hill farms"],
      grain: ['send the grain up to our hill farms', 'give our people grain to carry home', 'send a load for the families on the fell'],
      granary: ['build us a store up on the fell', 'let us keep a granary close to our hill farms'],
      toll: ['give our carriers free passage up the hill', 'let grain reach the fell free of toll'],
      compensation: ['pay us for the sacks we carried down', 'make good the grain taken from the fell'],
      leave: ['I speak for the fell when I give the claimant my word', 'the hill farms will stand with the claimant'],
      back: ['I bring the fell back under your rule', 'you have my word again for the hill farms'],
    },
    greenholt: {
      home: "the households in the wood",
      hearing: ["I came from the forest gate", "I spoke for the foresters"],
      grain: ['send grain along the forest road', 'put grain on a cart bound for the wood', 'give our foresters a load to take home'],
      granary: ['grant us timber and leave to build a granary', 'let us put a grain store inside the wood'],
      toll: ['let the carts through the forest gate', 'give the carriers a free road through our wood'],
      compensation: ['pay for what left the wood in those sacks', 'settle what you owe our foresters for that grain'],
      leave: ['the claimant has my word for the wood', 'I will answer to the claimant at our forest gate'],
      back: ['I hold the forest gate for you again', 'the wood comes back under your rule'],
    },
    kingsbridge: {
      home: "the households by the bridge",
      hearing: ["I brought the town’s claim before the court", "I spoke on behalf of Kingsbridge"],
      grain: ['set aside grain for the households here at court', 'order grain for the people by the bridge', 'send the missing grain to the town'],
      granary: ['grant the town a granary of its own', 'authorize a grain store here by the bridge'],
      toll: ['rule that our carts may cross free of toll', 'give the town a warrant for free passage'],
      compensation: ['order payment of what is due to the town', 'settle the town’s claim for the grain'],
      leave: ['I give the claimant the town’s allegiance', 'I shall speak for the claimant here at court'],
      back: ['I can answer for the Crown in town again', 'I give you my word here before the court'],
    },
    barleywick: {
      home: "the farms on the open fields",
      hearing: ["I came in from the fields", "I spoke for our growers"],
      grain: ['send bread grain to the open fields', 'fill the gap before we must eat our seed', 'give our growers their share of grain'],
      granary: ['give us a granary for the grain our fields yield', 'let us put the next crop under a granary roof'],
      toll: ['keep the road free for our grain wagons', 'let us haul the harvest without a toll'],
      compensation: ['pay the growers whose grain you took', 'make good the grain that left our fields'],
      leave: ['I stand with the claimant on behalf of our growers', 'our fields will answer to the claimant'],
      back: ['our growers will answer to the Crown again', 'I pledge the open fields to you again'],
    },
    reedmere: {
      home: "our farms by the mere",
      hearing: ["I came up from the marsh", "I spoke for the low farms"],
      grain: ['bring the sacks to the marsh edge', 'send a cart of grain down to the mere', 'send grain for the low farms'],
      granary: ['build a dry grain store here by the mere', 'give us a granary where we can keep the sacks dry'],
      toll: ['give us a clear road out of the marsh', 'lift the toll on carts bound for the mere'],
      compensation: ['pay us for the sacks taken from the marsh', 'make good what our low farms supplied'],
      leave: ['I take the claimant’s side here in the marsh', 'the mere will answer to the claimant'],
      back: ['I stand for you again here by the mere', 'you have my word for the low farms again'],
    },
    thornabbey: {
      home: "the households at the abbey gate",
      hearing: ["I came from the abbey market", "I spoke for the people at our table"],
      grain: ['send grain for those who eat at our table', 'give us bread grain to share at the abbey gate', 'send a load for the abbey kitchens'],
      granary: ['grant a store for the grain we share at table', 'give us a granary beside the abbey market'],
      toll: ['give the carts a free road to our market', 'let the carriers reach the abbey free of toll'],
      compensation: ['restore the price of that grain to our common table', 'pay for the grain our households supplied'],
      leave: ['I give the claimant my word at the abbey gate', 'I shall speak for the claimant at our market'],
      back: ['I pledge the abbey households to you again', 'I can speak for you at our gate once more'],
    },
  },
});
