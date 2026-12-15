import { defineRealm } from '../define.js';

export const OUTER = ['chalkford', 'westlea', 'kilnfield'];
export const CROSSINGS = [['chalkford', 'bellmarket'], ['kilnfield', 'peargarth']];

const crossings = CROSSINGS.map(([outer, inner]) => ({
  outer, inner, key: [outer, inner].sort().join('-'),
  name: outer === 'chalkford' ? 'upstream ford' : 'postern ferry',
}));
const hosts = crossings.map(c => c.inner);

function routeCapacity(state, route) {
  if (!crossings.some(c => c.key === route.key)) return route.capacity;
  if (state.garrisonedCrossings?.[route.key] >= route.turn) {
    return (route.weather === 'smoke' ? (route.clearCapacity ?? route.capacity) : route.capacity) + 3;
  }
  return state.cutCrossings?.[route.key] >= route.turn ? 0 : route.capacity;
}

// Raids grow bolder as the reign goes on, up to a cap, and every raid that meets no palisade costs the Crown standing.
export const RAID_ESCALATION = { perYear: 0.005, cap: 0.1 };
export const RAID_LEGITIMACY = 1;
export const raidEscalation = turn => Math.min(RAID_ESCALATION.cap, RAID_ESCALATION.perYear * Math.floor(turn / 4));

function raids(state, tools) {
  for (const id of OUTER) {
    const crossing = crossings.find(c => c.outer === id);
    if (crossing && state.garrisonedCrossings?.[crossing.key] >= state.turn) continue;
    // The war escalates: each year of the reign adds to the chance of a raid (see RAID_ESCALATION).
    const risk = (state.weather === 'smoke' ? 0.32 : 0.12) + (id === 'westlea' ? 0.12 : 0) + raidEscalation(state.turn);
    if (id === 'westlea' && state.westleaGuardUntil >= state.turn) continue;
    const raidRisk = state.policy === 'borderWatch' ? risk / 2 : risk;
    if (tools.roll(`raid-${id}`) >= raidRisk) continue;
    const shire = tools.getShire(state, id);
    const defended = tools.inService(shire, 'palisade');
    const taken = Math.floor(shire.grain / (defended ? 10 : 5));
    if (!taken && !defended) continue;
    shire.grain -= taken;
    shire.report.raided = taken;
    const name = tools.shireInfo(id).name;
    let detail = taken ? `Raiders took ${taken} grain from the stores at ${name}.` : `The grain stayed safe at ${name}.`;
    if (defended) {
      tools.ageWork(state, shire, 'palisade', 2);
      detail += ' The watch held the raiders back at the palisade. The timbers took the blows.';
    } else {
      state.legitimacy -= RAID_LEGITIMACY;
      detail += ` The Crown could not keep them out (−${RAID_LEGITIMACY} legitimacy).`;
    }
    if (crossing && tools.roll(`cut-${id}`) < (defended ? 0.3 : 0.65)) {
      (state.cutCrossings ??= {})[crossing.key] = state.turn;
      detail += ` They held the ${crossing.name} and turned back the carts.`;
    }
    tools.addEntry(state, 'weather', `Raid at ${name}`, detail, id);
    tools.remember(state, shire, 'raid', detail, { amount: taken });
  }
}

const hearing = 'Leaving this plea unheard costs 4 legitimacy.';

function judgment(state, p, tools, title, detail, kind, facts = {}) {
  tools.remember(state, tools.getShire(state, p.shire), kind, detail, { request: p.kind, hearing: p.id, ...facts });
  tools.addEntry(state, 'ruling', title, detail, p.shire);
  const seat = tools.getShire(state, 'rookkeep');
  seat.cooldowns[p.kind] = state.turn + 5;
}

function expire(state, p, tools) {
  const place = tools.shireInfo(p.shire).name;
  const plea = p.kind === 'crossingWatch' ? 'guards for the crossing' : 'quarters for the families at the wall';
  state.legitimacy -= 4;
  judgment(state, p, tools, `${place} leaves court unheard`,
    `The reeve of ${place} asked for ${plea}. Court closed before the reeve had an answer.`, 'refused');
}

const crossingWatch = {
  refusalGrievance: 'road',
  details(state, p) {
    const crossing = crossings.find(c => c.outer === p.shire);
    return { title: `A watch for the ${crossing.name}`, subject: 'Defense of the River Rook', icon: 'shield', hearing, options: [
      { id: 'arbitrate', name: 'Post a Crown garrison', cost: 18, icon: 'shield', text: '3 seasons of protection from raids · 3 extra loads across the river · No smoke penalty there' },
      { id: 'relief', name: 'Escort a grain cart', cost: 9, icon: 'cart', text: '12 grain to the outer shire now' },
      { id: 'decline', name: 'Leave the local watch on duty', text: '−2 legitimacy · Road grievance' },
    ] };
  },
  resolve(state, p, option, tools) {
    const crossing = crossings.find(c => c.outer === p.shire);
    const place = tools.shireInfo(p.shire).name;
    if (option === 'arbitrate') {
      (state.garrisonedCrossings ??= {})[crossing.key] = state.turn + 3;
      judgment(state, p, tools, `Guards take the ${crossing.name}`,
        `The Crown posted guards at the ${crossing.name} for three seasons. They will watch the stores at ${place} and see carts across.`, p.kind, { grantsPassage: true });
    } else if (option === 'relief') {
      tools.getShire(state, p.shire).grain += 12;
      judgment(state, p, tools, `A grain cart reaches ${place}`, `Armed carriers delivered twelve grain to ${place} and returned to the walls.`, 'grainDelivery');
    } else {
      state.legitimacy -= 2;
      judgment(state, p, tools, `${place} must keep watch`, `The Crown left the people of ${place} to guard the ${crossing.name} themselves.`, 'refused');
    }
  },
  expire,
};

const wallRefugees = {
  details(state, p, tools) {
    return { title: 'Room inside the walls', subject: tools.shireInfo(p.shire).name, icon: 'users-round', hearing, options: [
      { id: 'arbitrate', name: 'Pay for bread and beds', cost: 14, text: '12 grain and −3 friction at the host gate · +1 legitimacy' },
      { id: 'levy', name: 'Levy emergency quarters', text: '5 grain at the host gate · +2 friction in each gate ward, or +1 with a working billet hall' },
      { id: 'decline', name: 'Turn the families back', text: '−2 legitimacy · The host reeve remembers the refusal' },
    ] };
  },
  resolve(state, p, option, tools) {
    const host = tools.getShire(state, p.shire);
    const place = tools.shireInfo(p.shire).name;
    if (option === 'arbitrate') {
      host.grain += 12;
      host.friction = Math.max(0, host.friction - 3);
      state.legitimacy++;
      judgment(state, p, tools, `${place} opens its granary`, `The Crown bought twelve grain for ${place} and paid for beds inside the wall.`, 'grainDelivery');
    } else if (option === 'levy') {
      host.grain += 5;
      for (const id of hosts) {
        const ward = tools.getShire(state, id);
        ward.friction = Math.min(12, ward.friction + (tools.inService(ward, 'gatehouse') ? 1 : 2));
      }
      judgment(state, p, tools, 'The gate wards share their rooms', `Gatewick and Peargarth had to find beds at their own expense. The levy brought five grain to ${place}.`, 'grainDelivery');
    } else {
      state.legitimacy -= 2;
      judgment(state, p, tools, `Families turned back at ${place}`, `The Crown refused the reeve’s request for shelter. The families had to look for beds outside ${place}.`, 'refused');
    }
  },
  expire,
};

function openPlea(state, tools, kind, shire, title, cause) {
  if (state.petitions.some(p => p.kind === kind) || tools.getShire(state, 'rookkeep').cooldowns[kind] > state.turn) return;
  if (tools.roll(kind) >= 0.7) return;
  state.petitions.push({ id: `${shire}-${kind}-${state.turn}`, kind, shire, opened: state.turn, cause });
  tools.addEntry(state, 'petition', title, cause, shire);
}

function afterSeason(state, tools) {
  for (const id of hosts) {
    const ward = tools.getShire(state, id);
    if (ward.friction > 0 && tools.inService(ward, 'gatehouse')) ward.friction--;
  }
  const outer = OUTER.map(id => tools.getShire(state, id));
  const available = crossings.filter(c => !(state.garrisonedCrossings?.[c.key] >= state.turn));
  const short = outer.find(s => s.report.shortage && (s.id === 'westlea' || available.some(c => c.outer === s.id)));
  const cut = available.find(c => state.cutCrossings?.[c.key] === state.turn);
  const crossing = cut ?? (state.weather === 'smoke' && short && available.find(c => c.outer === short.id || short.id === 'westlea'));
  if (crossing) {
    const evidence = cut ? `Raiders stopped the carts at the ${cut.name}.` : `${tools.shireInfo(short.id).name} ran short with smoke over the river.`;
    openPlea(state, tools, 'crossingWatch', crossing.outer, `A plea for the ${crossing.name}`,
      `${evidence} Send guards so our carters can reach the walls.`);
  }
  const source = outer.find(s => s.report.raided || s.report.shortage || s.record.some(e => e.turn === state.turn && e.kind === 'lost'));
  const host = hosts.map(id => tools.getShire(state, id)).find(s => s.report.shortage || s.homes >= 0.9 * tools.householdCapacity(s));
  if (source && host) {
    const place = tools.shireInfo(source.id).name;
    const cause = source.report.raided ? `Raiders took grain from ${place}.` : `There was too little bread in ${place}.`;
    const pressure = host.report.shortage ? 'Our own households went short.' : 'Most of our rooms are taken.';
    openPlea(state, tools, 'wallRefugees', host.id, `Families at ${tools.shireInfo(host.id).name}`,
      `${cause} ${pressure} Help us feed and house the families asking to come inside.`);
  }
}

export default defineRealm({
  id: 'march', name: 'The march', saveKey: 'crown-and-shire-march-v1', startYear: 1334, seat: 'rookkeep',
  // War makes grain dear, and the people expect bread from a Crown at war: relief costs more and earns little standing.
  reliefCost: 28,
  reliefLegitimacy: 1,
  opening: {
    silver: 118, legitimacy: 55, weather: 'smoke', selected: 'chalkford', tolls: { bellmarket: 1 },
    petitions: [{ id: 'chalkford-crossingWatch-0', kind: 'crossingWatch', shire: 'chalkford', opened: 0,
      cause: 'From the ford I can see smoke beyond our fields. Every man I put on the bank leaves a cart without a driver. Send guards to see the loads across.' }],
    chronicle: [
      { turn: 0, type: 'trade', shire: 'bellmarket', title: 'The grain behind the gate', detail: 'Gatewick has thirty grain in the siege store. The keep draws on the same carts that bring flour to the market.' },
      { turn: 0, type: 'people', shire: 'westlea', title: 'The road from Westlea', detail: 'Westlea’s growers can see the walls across the water. To bring in a load they must go north to the ford or south to the ferry.' },
    ],
  },
  shires: [
    { id: 'chalkford', name: 'Chalkford', reeve: 'Walter', terrain: 'Chalk fields above the ford', icon: 'route',
      x: 26, y: 24, label: { x: 20, y: 11 }, neighbors: ['westlea', 'bellmarket'], yield: 35, income: 5, capacity: 74,
      start: { homes: 51, grain: 32, contentment: 62, friction: 1 } },
    { id: 'westlea', name: 'Westlea', reeve: 'Cecily', terrain: 'Wet meadows and oat strips', icon: 'wheat',
      x: 13, y: 49, label: { x: 16, y: 62 }, neighbors: ['chalkford', 'kilnfield'], yield: 44, income: 4, capacity: 83,
      start: { homes: 60, grain: 46, contentment: 64, friction: 2 } },
    { id: 'kilnfield', name: 'Kilnfield', reeve: 'Simon', terrain: 'Brick pits and riverside fields', icon: 'layers',
      x: 24, y: 78, label: { x: 38, y: 88 }, neighbors: ['westlea', 'peargarth'], yield: 33, income: 6, capacity: 76,
      start: { homes: 52, grain: 37, contentment: 63, friction: 1 } },
    { id: 'bellmarket', name: 'Gatewick', reeve: 'Matilda', terrain: 'Market yards inside the gate', icon: 'store',
      x: 55, y: 32, label: { x: 54, y: 51 }, neighbors: ['chalkford', 'rookkeep', 'peargarth'], yield: 27, income: 8, capacity: 76,
      start: { homes: 68, grain: 30, contentment: 60, friction: 3 } },
    { id: 'peargarth', name: 'Peargarth', reeve: 'Joan', terrain: 'Walled orchards above the landing', icon: 'trees',
      x: 83, y: 60, label: { x: 78, y: 82 }, neighbors: ['kilnfield', 'bellmarket', 'rookkeep'], yield: 29, income: 5, capacity: 65,
      start: { homes: 60, grain: 27, contentment: 64, friction: 2 } },
    { id: 'rookkeep', name: 'Rook Keep', reeve: 'Robert', terrain: 'Citadel and garrison gardens', icon: 'castle',
      x: 86, y: 21, label: { x: 81, y: 38 }, neighbors: ['bellmarket', 'peargarth'], yield: 18, income: 11, capacity: 69,
      start: { homes: 60, grain: 23, contentment: 62, friction: 1 } },
  ],
  policies: {
    borderWatch: { name: 'Frontier watch', icon: 'shield', art: 'shield', effect: 'Halves raid risk',
      silver: '−2 silver', taxDelta: -2, description: 'Each shire pays two silver from its dues to watch the outer fields. Raids are half as likely.',
      chronicle: 'the shires will pay for a watch along the outer fields' },
  },
  royalActions: {
    musterGuard: { name: 'Muster a river guard', cost: 14, icon: 'shield', plate: 'orders/muster-guard', deed: 'mustered a river guard at',
      text: 'Guard the local crossing or Westlea’s fields for two seasons. Inside the walls, issue 6 grain from the siege stores and ease friction by 3.',
      execute(state, shire) {
        const crossing = crossings.find(c => c.outer === shire.id);
        if (crossing) {
          const guards = state.garrisonedCrossings ??= {};
          guards[crossing.key] = Math.max(guards[crossing.key] ?? 0, state.turn + 2);
          return `The guard will hold the ${crossing.name} and watch the grain stores on the outer bank.`;
        }
        if (shire.id === 'westlea') {
          state.westleaGuardUntil = state.turn + 2;
          return 'The guard will watch the meadow farms for two seasons.';
        }
        shire.friction = Math.max(0, shire.friction - 3);
        shire.grain += 6;
        return 'The guard issued six grain from the siege stores to the households inside the walls.';
      } },
  },
  works: {
    palisade: { name: 'Timber palisade', shortName: 'Palisade', icon: 'shield',
      cost: 24, duration: 2, upkeep: 1, sites: OUTER,
      description: 'The watch shelters half the grain raiders would take and reduces the chance of losing the crossing. A raid on an outer shire without one costs 1 legitimacy, and raids grow bolder each year. Each raid adds two seasons of wear to the timbers.' },
    gatehouse: { name: 'Billeting hall', shortName: 'Billet hall', icon: 'users-round',
      cost: 26, duration: 2, upkeep: 1, sites: hosts, housing: 10,
      description: 'Rooms for 10 more households. Levying quarters adds only 1 friction here. The ward loses 1 friction each season while the hall serves.' },
    timber: { sites: [] }, court: { sites: ['rookkeep'] }, fair: { sites: [] }, terraces: { sites: [] }, kiln: { sites: ['kilnfield'] },
  },
  petitions: { crossingWatch, wallRefugees },
  rules: { afterHarvest: raids, afterSeason, routeCapacity },
  weather: {
    mild: { name: 'Clear skies', factor: 1, icon: 'sun' },
    rain: { name: 'Steady rain', factor: 0.94, icon: 'cloud-rain', plea: 'Rain soaked our standing grain', trouble: 'rain spoiled grain on the stalk' },
    dry: { name: 'Dry skies', factor: 0.85, icon: 'sun', plea: 'Our barley heads came up light in the dry fields', trouble: 'the barley heads held little grain' },
    frost: { name: 'Hard frost', factor: 0.78, roadPenalty: 3, icon: 'snowflake', plea: 'Frost caught our crop before we could bring it in', trouble: 'frost cut the crop along the Rook' },
    smoke: { name: 'Smoke on the horizon', factor: 0.85, roadPenalty: 4, icon: 'shield', plea: 'We called our field hands in when the smoke rose', trouble: 'smoke drove the field hands home early' },
  },
  // Autumn fills the outer barns. The small winter crop leaves the crowded gates dependent
  // on those stores. The opening purse covers guards and early grain relief until taxes arrive.
  // The hardest realm: dear relief, and raids that escalate and cost legitimacy where no palisade stands
  // (RAID_ESCALATION, RAID_LEGITIMACY). Compare realms with npm run balance:campaign.
  harvest: [0.67, 0.90, 1.13, 0.45],
  weatherBySeason: [
    ['mild', 'rain', 'smoke', 'mild', 'rain'],
    ['dry', 'smoke', 'mild', 'dry', 'smoke'],
    ['rain', 'smoke', 'mild', 'mild', 'smoke'],
    ['frost', 'mild', 'frost', 'smoke', 'frost'],
  ],
  weatherLosses: { westlea: { rain: [4, 1] }, chalkford: { dry: [3, 3] }, peargarth: { frost: [2, 2] } },
  drainageBonus: {}, apart: [],
  districts: {
    chalkford: 'the ford', westlea: 'the wet meadows', kilnfield: 'the brick yards',
    bellmarket: 'the market yards', peargarth: 'the postern', rookkeep: 'the citadel',
  },
  traits: {
    chalkford: ['The ford carries grain to Gatewick', 'Dry chalk costs 3 grain in dry weather', 'A palisade guards the ford stores'],
    westlea: ['The largest crop and the greatest risk of raids', 'Every load bound for the walls goes through another outer shire', 'A palisade shelters the oat stores'],
    kilnfield: ['The ferry takes grain to Peargarth', 'Clay pits supply the royal kiln', 'A palisade protects grain at the ferry'],
    bellmarket: ['The siege stores stand inside the market gate', 'Ford carts supply the road up to Rook Keep', 'A billeting hall gives families rooms inside the gate'],
    peargarth: ['The postern admits ferry traffic', 'Frost costs the orchard district 2 grain', 'A billeting hall can house families from the landing'],
    rookkeep: ['The richest shire in silver and the smallest crop', 'The garrison draws grain from both gates', 'Site of the royal courthouse'],
  },
  voices: {
    chalkford: {
      home: 'the households at the ford', hearing: ['I walked up from the ford', 'I spoke for the carters on the chalk bank'],
      grain: ['load our carts before they cross back', 'set aside bread grain for the watch'],
      granary: ['give us a store above the ford', 'let us stack the sacks clear of the water'],
      toll: ['let our carts cross without paying twice', 'lift the toll at the ford'],
      compensation: ['pay the drivers for the grain they gave up', 'settle the account for those cartloads'],
      leave: ['I will hold the ford for the claimant'], back: ['I bring the ford back under your rule'],
    },
    westlea: {
      home: 'the meadow farms', hearing: ['I came in along the meadow road', 'I brought the oat growers’ account'],
      grain: ['leave us oats enough to sow the wet strips', 'send a cart all the way to the meadows'],
      granary: ['let us put a barn on the dry ridge', 'give us a dry floor for the oats'],
      toll: ['let the oat carts reach the river free of toll', 'waive the charge on the meadow road'],
      compensation: ['pay for the oats taken from our barns', 'settle with the growers who filled those sacks'],
      leave: ['the meadow farms will stand with the claimant'], back: ['the oat growers answer to you again'],
    },
    kilnfield: {
      home: 'the families by the brick pits', hearing: ['I came over on the ferry', 'I left the brick crews at the landing'],
      grain: ['put grain on the ferry for the brick hands', 'send sacks the crews can carry back to the pits'],
      granary: ['give us a grain shed above the pits', 'let us keep the flour clear of the clay'],
      toll: ['let the ferry land our carts free of toll', 'waive the toll on the brick road'],
      compensation: ['pay the hands who loaded that grain', 'pay for the sacks we put aboard'],
      leave: ['I pledge the brick yards to the claimant'], back: ['the brick crews answer to you again'],
    },
    bellmarket: {
      home: 'the families in the market yards', hearing: ['I brought the tally from the gatehouse', 'I came from the siege store'],
      grain: ['fill the bins we draw the market ration from', 'set aside grain that the bakers can draw today'],
      granary: ['give me another bin inside the gate', 'let us store the market grain under lock'],
      toll: ['let the flour carts into the market free of toll', 'lift the charge at the market gate'],
      compensation: ['settle the missing load in the gate book', 'pay the bakers for their share'],
      leave: ['I hold the gatehouse keys for the claimant'], back: ['I will keep the market gate for you again'],
    },
    peargarth: {
      home: 'the households above the landing', hearing: ['I came through the orchard postern', 'I spoke for the houses beside the landing'],
      grain: ['send bread grain for the tables by the postern', 'put sacks ashore beside the orchard steps'],
      granary: ['give us a store beside the pear loft', 'grant a dry shed for the ferry loads'],
      toll: ['let loads through the postern free of toll', 'lift the fee on the landing steps'],
      compensation: ['pay the hosts who shared their bread', 'replace the sacks taken from the landing'],
      leave: ['I will open the postern to the claimant'], back: ['I will keep the postern for you again'],
    },
    rookkeep: {
      home: 'the households in the citadel', hearing: ['I brought the kitchen rolls', 'I came down from the barracks'],
      grain: ['send flour up the hill for the barrack ovens', 'leave the cooks enough for the next watch'],
      granary: ['give the garrison a store beside the ovens', 'let the cooks keep a reserve in the keep'],
      toll: ['let the provision carts climb the hill free of toll', 'lift the fee on flour for the keep'],
      compensation: ['pay back the garrison kitchens', 'settle what the cooks are owed for bread'],
      leave: ['I will keep the barracks for the claimant'], back: ['the keep answers to you again'],
    },
  },
});
