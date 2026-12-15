// The Alderwater. Border pairs follow the landings in docs/design/realm-maps.md.
import { defineRealm } from '../define.js';

export const LAKE_CROSSINGS = [['bellness', 'tarnfoot'], ['bellness', 'larchbank'], ['bellness', 'birchfold'], ['bellness', 'sillwick']];
export const PASS = ['rimegate', 'tarnfoot'];

const borderKey = ends => [...ends].sort().join('-');
const crossings = new Set(LAKE_CROSSINGS.map(borderKey));
const pass = borderKey(PASS);
const landings = [...new Set(LAKE_CROSSINGS.flat())];

function routeCapacity(state, route, tools) {
  const hasWork = kind => [route.from, route.to].some(id => tools.inService(tools.getShire(state, id), kind));
  const { key, weather, capacity, turn } = route;
  if (crossings.has(key)) {
    if (weather === 'blizzard') return 0;
    if (weather === 'thaw') {
      if (state.thawSkiffs || state.iceCrews?.[route.from] || state.iceCrews?.[route.to]) return capacity;
      return hasWork('boathouse') ? Math.min(4, capacity) : 0;
    }
    if (weather === 'freeze') return capacity + 4;
    if (weather === 'snow') return capacity - 2;
  }
  if (key === pass) {
    const escorted = turn <= (state.passEscortUntil ?? -1);
    const sheltered = hasWork('waystation');
    if (weather === 'blizzard') return escorted ? 6 : sheltered ? 3 : 0;
    if (weather === 'snow' || weather === 'freeze') {
      if (escorted) return Math.max(6, capacity);
      return sheltered ? Math.max(3, capacity - 1) : capacity - 3;
    }
  }
  return capacity;
}

const unheardCost = 4;
const hearing = `Leaving this plea unheard costs ${unheardCost} legitimacy.`;

function recordRuling(state, petition, tools, title, detail, kind = petition.kind, facts = {}) {
  const sponsor = tools.getShire(state, petition.kind === 'passEscort' ? 'rimegate' : 'bellness');
  sponsor.cooldowns[petition.kind] = petition.opened + 6;
  tools.remember(state, tools.getShire(state, petition.shire), kind, detail, { request: petition.kind, hearing: petition.id, ...facts });
  tools.addEntry(state, 'ruling', title, detail, petition.shire);
}

function expire(state, petition, tools) {
  state.legitimacy -= unheardCost;
  const place = tools.shireInfo(petition.shire).name;
  const request = petition.kind === 'passEscort' ? 'sled teams for the pass' : 'boats for the thaw';
  recordRuling(state, petition, tools, `${place} leaves court unheard`,
    `The reeve of ${place} asked for ${request}. The court closed without an answer.`, 'refused');
}

const passEscort = {
  refusalGrievance: 'road',
  details() {
    return { title: 'Sled teams for Rimegate', subject: 'The pass above Tarnfoot', icon: 'mountain', hearing, options: [
      { id: 'arbitrate', name: 'Hire sled teams', cost: 18, icon: 'cart', text: '8 grain now · Crews keep the pass clear for the next 2 seasons, carrying at least 6 loads in snow, freeze or blizzard' },
      { id: 'relief', name: 'Buy grain at the gate', cost: 12, icon: 'wheat', text: '14 grain for Rimegate now · The pass still depends on the weather' },
      { id: 'decline', name: 'Leave the pass to Rimegate', icon: 'mountain', text: '−2 legitimacy · The reeve remembers the refusal' },
    ] };
  },
  resolve(state, petition, option, tools) {
    const gate = tools.getShire(state, petition.shire);
    if (option === 'arbitrate') {
      gate.grain += 8;
      state.passEscortUntil = state.turn + 2;
      recordRuling(state, petition, tools, 'Sled teams take the pass',
        'Rimegate received eight grain. The Crown hired crews at Tarnfoot to clear the way up for two seasons.', 'grainDelivery', { grantsPassage: true });
    } else if (option === 'relief') {
      gate.grain += 14;
      recordRuling(state, petition, tools, 'The Crown buys grain at Rimegate',
        'The Crown bought fourteen grain for the households above the falls. The pass wardens still have to clear their own road.', 'grainDelivery');
    } else {
      state.legitimacy -= 2;
      recordRuling(state, petition, tools, 'Rimegate must clear its own pass',
        'The Crown turned down the pass warden’s plea. Rimegate must find its own sled teams.', 'refused');
    }
  },
  expire,
};

// The shore road is the cheap answer to the ice, not a free one: otherwise waiting for open water is never worth its
// legitimacy.
export const SHORE_CARRIERS = 6;

const lakePassage = {
  refusalGrievance: 'road',
  details() {
    return { title: 'Passage through the lake ice', subject: 'The Alderwater landings', icon: 'waves', hearing, options: [
      { id: 'arbitrate', name: 'Hire skiffs for the thaw', cost: 14, icon: 'waves', text: 'All four lake crossings carry grain in the next thaw trading season' },
      { id: 'shore', name: 'Pay carriers around the shore', cost: SHORE_CARRIERS, icon: 'cart', text: '−3 friction at the four shore landings · Boat capacity stays the same' },
      { id: 'decline', name: 'Wait for open water', icon: 'snowflake', text: '−2 legitimacy' },
    ] };
  },
  resolve(state, petition, option, tools) {
    if (option === 'arbitrate') {
      state.thawSkiffs = true;
      recordRuling(state, petition, tools, 'Boatmen take the Crown’s silver',
        'The boatmen agreed to work all four Bellness crossings for one season in the broken ice.', petition.kind, { grantsPassage: true });
    } else if (option === 'shore') {
      for (const [, shore] of LAKE_CROSSINGS) {
        const landing = tools.getShire(state, shore);
        landing.friction = Math.max(0, landing.friction - 3);
      }
      recordRuling(state, petition, tools, 'The carriers take the shore road',
        'The Crown sent carriers around the lake. The four shore reeves agreed to let the loads pass with fewer delays.', petition.kind,
        { grantsPassage: petition.shire !== 'bellness' });
    } else {
      state.legitimacy -= 2;
      recordRuling(state, petition, tools, 'The landings must wait',
        'The Crown declined to hire boats. The landing crews must make their own arrangements.', 'refused');
    }
  },
  expire,
};

function openPlea(state, tools, kind, shire, cause, title) {
  const sponsor = tools.getShire(state, kind === 'passEscort' ? 'rimegate' : 'bellness');
  if (state.turn < (sponsor.cooldowns[kind] ?? 0) || state.petitions.some(p => p.kind === kind)) return;
  if (tools.roll(kind) >= 0.8) return;
  state.petitions.push({ id: `${shire}-${kind}-${state.turn}`, shire, kind, opened: state.turn, cause });
  tools.addEntry(state, 'petition', title, cause, shire);
}

// A waystation at either end of the pass lets its crews keep the pass through a blizzard without a plea to court
// (a winter shortage still brings one). One at Rimegate also has barns that keep the pass farms' seed and hay dry,
// adding WAYSTATION_BARNS grain to each harvest outside winter. Rimegate grows about 60 grain a year against 80
// needed, and the pass rarely limits what Tarnfoot can spare, so the barns are what make the work pay.
export const WAYSTATION_BARNS = 3;
const passSheltered = (state, tools) => PASS.some(id => tools.inService(tools.getShire(state, id), 'waystation'));

function afterHarvest(state, tools) {
  const gate = tools.getShire(state, 'rimegate');
  if (state.turn % 4 === 3 || !tools.inService(gate, 'waystation')) return;
  gate.grain += WAYSTATION_BARNS;
  gate.report.harvest += WAYSTATION_BARNS;
  gate.report.barns = WAYSTATION_BARNS;
}

function afterSeason(state, tools) {
  const gate = tools.getShire(state, 'rimegate');
  const closed = state.weather === 'blizzard' && !passSheltered(state, tools);
  const pleads = closed || (state.turn % 4 === 3 && gate.report.shortage);
  if (state.turn > (state.passEscortUntil ?? -1) && pleads) {
    const evidence = closed ? 'Snow has closed our only road down to Tarnfoot.' : `We came up ${gate.report.shortage} grain short above the falls.`;
    const request = tools.choose(state.turn + gate.record.length, [
      'Pay the sled crews to keep a way through for us.',
      'Hire teams at both ends so the men from Tarnfoot can hand the loads on.',
      'Give the crews wages to dig out the road and bring grain up.',
      'Set a team to work below the gate. We can haul the sacks from there.',
    ]);
    openPlea(state, tools, 'passEscort', gate.id, `${evidence} ${request}`, 'Rimegate asks for sled teams');
  }
  if (state.weather !== 'thaw') return;
  // A landing crew's hire ends after the first thaw trade, even if lake-wide skiffs worked too.
  if (state.iceCrews) {
    for (const id of Object.keys(state.iceCrews)) {
      tools.addEntry(state, 'trade', 'Ice crews finish their hire',
        `The ice crews at ${tools.shireInfo(id).name} have finished their work for the thaw.`, id);
    }
    delete state.iceCrews;
  }
  // Court sits after trade. A paid crew serves one actual thaw, even if open water comes first.
  if (state.thawSkiffs) {
    delete state.thawSkiffs;
    tools.addEntry(state, 'trade', 'The boatmen finish their hire', 'The crews kept the Bellness landings open for the thaw.', 'bellness');
    return;
  }
  const ports = landings.map(id => tools.getShire(state, id));
  const buyer = ports.find(port => port.report.shortage);
  // The trade report counts grain offered above the seller's reserve before households eat.
  const seller = ports.find(port => port.grain > 0 && port.report.tradeBalance > port.report.sent);
  if (!buyer || !seller) return;
  const from = tools.shireInfo(seller.id).name;
  openPlea(state, tools, 'lakePassage', buyer.id,
    `We lacked ${buyer.report.shortage} grain. There is grain to spare at ${from}, but the lake ice is breaking up. Hire the shallow boats to work the Bellness crossings.`,
    `${tools.shireInfo(buyer.id).name} asks for boats`);
}

export default defineRealm({
  id: 'north', name: 'The north', saveKey: 'crown-and-shire-north-v1', startYear: 1309,
  seat: 'bellness',
  // Grain is scarce, so relief costs more than in the vale (24), and northern households expect the Crown to see them
  // through a hard year: relief earns 1 legitimacy here, not 4.
  reliefCost: 26,
  reliefLegitimacy: 1,
  opening: {
    silver: 126, legitimacy: 66, weather: 'thaw', selected: 'bellness', tolls: { tarnfoot: 2 },
    petitions: [
      { id: 'bellness-lakePassage-0', kind: 'lakePassage', shire: 'bellness', opened: 0,
        cause: 'Birchfold still has barley from last summer. We have twelve sacks left on the quay and broken ice between us and their barns. Hire the skiffs to work the crossing.' },
    ],
    chronicle: [
      { turn: 0, type: 'trade', shire: 'bellness', title: 'Broken ice at Bellness', detail: 'The sled road has broken up around the peninsula. Across the water, Birchfold still holds grain from last summer.' },
      { turn: 0, type: 'people', shire: 'rimegate', title: 'The pass warden counts the stores', detail: 'Rimegate has sixteen grain left from winter. Until summer brings another crop, its only way to fetch more leads down to Tarnfoot.' },
    ],
  },
  shires: [
    { id: 'rimegate', name: 'Rimegate', reeve: 'Hilda', terrain: 'The pass above the falls', icon: 'mountain',
      x: 10, y: 17, label: { x: 26, y: 15 }, neighbors: ['tarnfoot'], yield: 16, income: 3, capacity: 60,
      start: { homes: 43, grain: 16, contentment: 59, friction: 2 } },
    { id: 'tarnfoot', name: 'Tarnfoot', reeve: 'Alan', terrain: 'Mill and western landing', icon: 'route',
      x: 17, y: 47, label: { x: 32, y: 48 }, neighbors: ['rimegate', 'larchbank', 'bellness'], yield: 28, income: 6, capacity: 79,
      start: { homes: 54, grain: 38, contentment: 65, friction: 2 } },
    { id: 'larchbank', name: 'Larchbank', reeve: 'Emma', terrain: 'Timber lots on the western shore', icon: 'trees',
      x: 14, y: 75, label: { x: 30, y: 85 }, neighbors: ['tarnfoot', 'bellness', 'sillwick'], yield: 25, income: 5, capacity: 69,
      start: { homes: 48, grain: 33, contentment: 68, friction: 0 } },
    { id: 'bellness', name: 'Bellness', reeve: 'Osbert', terrain: 'Harbour on the peninsula', icon: 'castle',
      x: 55, y: 46, label: { x: 55, y: 73 }, neighbors: ['tarnfoot', 'larchbank', 'birchfold', 'sillwick'], yield: 29, income: 10, capacity: 99,
      start: { homes: 73, grain: 12, contentment: 61, friction: 1 } },
    { id: 'birchfold', name: 'Birchfold', reeve: 'Margery', terrain: 'Sheltered barley slopes', icon: 'wheat',
      x: 83, y: 23, label: { x: 80, y: 40 }, neighbors: ['bellness', 'sillwick'], yield: 41, income: 5, capacity: 93,
      start: { homes: 63, grain: 59, contentment: 74, friction: 0 } },
    { id: 'sillwick', name: 'Sillwick', reeve: 'Gilbert', terrain: 'Fishery at the southern landing', icon: 'waves',
      x: 88, y: 79, label: { x: 78, y: 72 }, neighbors: ['larchbank', 'bellness', 'birchfold'], yield: 26, income: 5, capacity: 76,
      start: { homes: 51, grain: 30, contentment: 65, friction: 1 } },
  ],
  policies: {
    winterReserve: { name: 'Winter reserves', icon: 'wheat', art: 'winter-reserve', effect: 'Hold +8 grain from export',
      silver: '−1 silver', taxDelta: -1, reserveExtra: 8,
      description: 'Each shire keeps eight more grain in store before offering any for sale. The Crown takes one less silver per shire.',
      chronicle: 'the shires will hold back grain for winter before loading the carts' },
  },
  royalActions: {
    breakIce: { name: 'Dispatch ice crews', cost: 12, icon: 'waves', plate: 'orders/break-ice', deed: 'sent ice crews to',
      text: 'At Rimegate or Tarnfoot, crews clear the pass for two seasons. At another landing, crews open its lake crossings for the next thaw. Embargoes still apply.',
      execute(state, shire) {
        if (PASS.includes(shire.id)) {
          state.passEscortUntil = Math.max(state.passEscortUntil ?? 0, state.turn + 2);
          return 'The crews will clear the pass between Rimegate and Tarnfoot for two seasons.';
        }
        (state.iceCrews ??= {})[shire.id] = true;
        return 'The crews will cut a channel for the boats at this landing when the ice breaks.';
      } },
  },
  works: {
    drainage: { sites: [] },
    waystation: { name: 'Pass waystation', shortName: 'Waystation', icon: 'mountain',
      cost: 24, duration: 2, upkeep: 0, sites: PASS,
      description: 'Crews carry 3 loads through a blizzard and cut the extra pass penalty in snow or freeze to 1 load. A blizzard alone no longer brings Rimegate to court for sled teams. At Rimegate, barns add 3 grain to each harvest outside winter, and shelter saves up to 2 grain from the crop in snow or freeze.' },
    boathouse: { name: 'Thaw boathouse', shortName: 'Boathouse', icon: 'waves',
      cost: 26, duration: 2, upkeep: 1, sites: landings,
      description: 'Boats carry up to 4 loads on each lake crossing at this landing during thaw. Hired skiffs can carry the full road allowance.' },
    timber: { sites: ['larchbank'] }, court: { sites: ['bellness'] },
    fair: { sites: [] }, terraces: { sites: [] }, kiln: { sites: [] },
  },
  rules: { routeCapacity, afterHarvest, afterSeason },
  petitions: { passEscort, lakePassage },
  weather: {
    mild: { name: 'Clear cold', factor: 1, icon: 'sun' },
    snow: { name: 'Heavy snow', factor: 0.9, roadPenalty: 3, icon: 'snowflake',
      plea: 'Snow laid our barley flat', trouble: 'snow flattened the barley' },
    thaw: { name: 'Spring thaw', factor: 0.92, roadPenalty: 2, icon: 'waves',
      plea: 'Meltwater stood in our furrows', trouble: 'meltwater soaked the fields' },
    freeze: { name: 'Deep freeze', factor: 0.8, roadPenalty: 6, icon: 'snowflake',
      plea: 'The ground froze before we could lift the whole crop', trouble: 'the ground froze around the crop' },
    blizzard: { name: 'Blizzard', factor: 0.75, roadPenalty: 99, icon: 'snowflake',
      plea: 'Drifts buried part of our crop', trouble: 'drifts buried the crop' },
  },
  // Summer supplies just over half the annual crop. No winter harvest or damp rot: a full
  // store can carry a shire through winter, but the small pass crop still needs outside grain.
  // Harder than the vale through dear relief (reliefCost, reliefLegitimacy above). Compare realms with
  // npm run balance:campaign, which plays the whole campaign on carried terms.
  harvest: [0.55, 1.95, 1.15, 0],
  weatherBySeason: [
    ['thaw', 'snow', 'mild', 'thaw', 'snow'],
    ['mild', 'mild', 'snow', 'thaw', 'mild'],
    ['snow', 'snow', 'mild', 'mild', 'freeze', 'blizzard', 'snow', 'snow', 'mild', 'mild'],
    ['blizzard', 'freeze', 'snow', 'blizzard', 'freeze'],
  ],
  weatherLosses: { rimegate: { snow: [3, 1, 'waystation'], freeze: [5, 3, 'waystation'] }, tarnfoot: { thaw: [3, 3] } },
  drainageBonus: {}, apart: [],
  districts: {
    rimegate: 'the pass', tarnfoot: 'the mill yards', larchbank: 'the timber lots',
    bellness: 'the harbour', birchfold: 'the barley slopes', sillwick: 'the fishing grounds',
  },
  traits: {
    rimegate: ['The smallest harvest', 'One road down to Tarnfoot', 'A waystation adds 3 grain to each harvest outside winter and keeps the pass open in a blizzard'],
    tarnfoot: ['Mill at the foot of the pass', 'Joins the pass to the western shore road', 'Meltwater costs 3 grain in thaw', 'A waystation serves the pass and a boathouse serves the lake'],
    larchbank: ['Small fields beside the timber lots', 'Can build the royal timber yard and a thaw boathouse'],
    bellness: ['The richest shire in silver', 'Four lake crossings', 'Can build the royal courthouse', 'A boathouse serves all four crossings here'],
    birchfold: ['The largest summer harvest', 'Grain goes by boat to Bellness or by road to Sillwick', 'A thaw boathouse can send grain to Bellness'],
    sillwick: ['Fishing boats share the southern landing with grain carriers', 'The shore road joins Larchbank to Birchfold', 'A boathouse keeps the Bellness crossing open in thaw'],
  },
  voices: {
    rimegate: {
      home: 'the families above the falls',
      hearing: ['I came down from the pass', 'I spoke for the families at the gate'],
      grain: ['send sacks light enough for our sleds', 'put grain aside for the climb home'],
      granary: ['give us a grain store above the falls', 'let us keep winter grain at the gate'],
      toll: ['let our teams through Tarnfoot free of toll', 'waive the charge on the climb home'],
      compensation: ['pay for the sacks we hauled down', 'settle the bill with the pass wardens'],
      leave: ['I will hold the gate for the claimant', 'the pass wardens have given the claimant their word'],
      back: ['I hold the gate for you again', 'the pass wardens answer to you again'],
    },
    tarnfoot: {
      home: 'the mill hands and their families',
      hearing: ['I brought the mill account', 'I came from the foot of the falls'],
      grain: ['give me grain to put through the stones', 'send a load to our mill'],
      granary: ['let us store grain beside the mill', 'give us a bin for the next grinding'],
      toll: ['let the wagons reach the mill without a fee', 'waive the toll on grain for grinding'],
      compensation: ['pay for the grain that left our mill', 'settle the miller’s account'],
      leave: ['I will answer to the claimant for the mill', 'the mill hands stand with the claimant'],
      back: ['you have the mill hands with you again', 'I bring the mill back under your rule'],
    },
    larchbank: {
      home: 'the families in the timber lots',
      hearing: ['I came in from the timber lots', 'I spoke for the cutters'],
      grain: ['send bread grain for the cutting crews', 'put a sack on each timber cart going home'],
      granary: ['give us leave to frame a grain barn', 'grant a store near the cutting ground'],
      toll: ['let the timber carts bring grain back toll free', 'lift the charge on our wood road'],
      compensation: ['pay the cutters for the grain they gave', 'replace the sacks taken from our wood camp'],
      leave: ['the cutters will answer to the claimant', 'I give the claimant my word for the timber lots'],
      back: ['the timber lots answer to you again', 'I speak for the cutters when I pledge to you again'],
    },
    bellness: {
      home: 'the households on the peninsula',
      hearing: ['I came up from the quay', 'I brought the landing book to court'],
      grain: ['put grain on the quay for our households', 'send a load to the harbour steps'],
      granary: ['give us covered bins by the quay', 'let us store grain above the landing steps'],
      toll: ['lift the charge on loads bound for the peninsula', 'let the crews land grain free of toll'],
      compensation: ['pay for the grain counted out on our quay', 'settle the bill in the landing book'],
      leave: ['I give the claimant my word for the harbour', 'our landing crews will answer to the claimant'],
      back: ['I pledge the harbour to you again', 'the landing crews answer to you once more'],
    },
    birchfold: {
      home: 'the farms on the eastern slopes',
      hearing: ['I came from the barley slopes', 'I brought the growers’ case'],
      grain: ['send bread grain so we can keep our seed', 'leave enough grain to sow the east fields'],
      granary: ['grant us a barn for the summer barley', 'let us store the seed apart from the winter grain'],
      toll: ['let our barley through without a toll', 'lift the charge on carts from the east fields'],
      compensation: ['pay the growers for the barley they sent', 'make good the seed taken from our bins'],
      leave: ['the barley growers stand with the claimant', 'I pledge the east fields to the claimant'],
      back: ['the east fields are yours to govern again', 'I give you my word again for the growers'],
    },
    sillwick: {
      home: 'the fishing households',
      hearing: ['I came in from the net sheds', 'I spoke for the crews at the south landing'],
      grain: ['put our grain on the fish carts going home', 'send bread grain to the net sheds'],
      granary: ['give the fishing crews a grain loft', 'let us keep winter sacks above the boat sheds'],
      toll: ['let our fish carts bring flour back toll free', 'lift the charge at the south landing'],
      compensation: ['pay for the grain we took off our carts', 'pay back the crews who gave up their sacks'],
      leave: ['our boat crews will stand with the claimant', 'I give the claimant my word for the south landing'],
      back: ['the boat crews stand with you again', 'I pledge the south landing to you once more'],
    },
  },
});
