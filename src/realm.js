import { choose, delegatedGrain, disputeSubject, grainPlea, growthAccount, homeOf, households, judgment, movingAccount, seasonOf, shortageAccount, upper, voice, when } from './prose.js';
import { claimantHistory, debtSource, grievanceKind, matchingAnswer, outstandingGrain, pledgeCause, reconciliation, reconciliationDelay, waitingWords } from './allegiance.js';

export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
export const SEASON_MS = 24_000;
export const AWAY_BLOCK_MS = 5 * 60 * 1000;
export const OFFLINE_LIMIT = 8 * 60 * 60 * 1000;

export const SHIRES = [
  { id: 'highfell', reeve: 'Edith', name: 'Highfell', terrain: 'Upland pastures', icon: 'mountain', x: 19, y: 22, yield: 20, income: 3, capacity: 73, neighbors: ['greenholt', 'kingsbridge', 'barleywick'] },
  { id: 'greenholt', reeve: 'Oswin', name: 'Greenholt', terrain: 'The royal forest', icon: 'trees', x: 73, y: 20, yield: 25, income: 4, capacity: 82, neighbors: ['highfell', 'kingsbridge', 'thornabbey'] },
  { id: 'kingsbridge', reeve: 'Alys', name: 'Kingsbridge', terrain: 'Seat of the Crown', icon: 'castle', x: 49, y: 44, yield: 31, income: 9, capacity: 126, neighbors: ['highfell', 'greenholt', 'barleywick', 'reedmere', 'thornabbey'] },
  { id: 'barleywick', reeve: 'Martin', name: 'Barleywick', terrain: 'Open fields', icon: 'wheat', x: 21, y: 72, yield: 43, income: 5, capacity: 114, neighbors: ['highfell', 'kingsbridge', 'reedmere'] },
  { id: 'reedmere', reeve: 'Agnes', name: 'Reedmere', terrain: 'Lowland marshes', icon: 'waves', x: 76, y: 75, yield: 24, income: 3, capacity: 78, neighbors: ['barleywick', 'kingsbridge', 'thornabbey'] },
  { id: 'thornabbey', reeve: 'Hugh', name: 'Thorn Abbey', terrain: 'Abbey and market', icon: 'church', x: 85, y: 46, yield: 33, income: 5, capacity: 97, neighbors: ['greenholt', 'kingsbridge', 'reedmere'] },
];

export const POLICIES = {
  customary: { name: 'Customary dues', icon: 'scale', description: 'Keep ordinary shire dues and local tolls in place.' },
  light: { name: 'Lighten the dues', icon: 'hand-coins', description: 'Each shire gains 2 contentment. The Crown collects 2 less silver per shire.' },
  roads: { name: 'Open the roads', icon: 'route', description: 'Each trade route can carry 5 more grain. The Crown collects 1 less silver per shire.' },
  levy: { name: 'Raise a levy', icon: 'coins', description: 'Collect 3 extra silver per shire. Each shire loses 3 contentment.' },
};

export const WORKS = {
  timber: { name: 'Royal timber yard', icon: 'trees', sites: ['greenholt'], cost: 20, duration: 2, upkeep: 1, description: 'Supply Greenholt and its neighbors with repair timber for up to 18 silver off each repair (at least 2 silver for labor). Neighboring carts need an open road. Timber growing makes two good farming plots marginal while the yard is working.' },
  court: { name: 'Royal courthouse', icon: 'scale', sites: ['kingsbridge'], cost: 28, duration: 2, upkeep: 1, description: 'Clerks cover joint mediation fees of 6 silver, or 12 after a cited loss. Settle a repayment claim or hear a reeve returning for another mediation within four seasons and the circuit sits at Kingsbridge for a year, saving up to 18 silver per season. At restored authority, a claimant supporter seeking a fair hearing will sit at the bench.' },
  fair: { name: 'Abbey grain fair', icon: 'store', sites: ['thornabbey'], cost: 22, duration: 2, upkeep: 1, description: 'On ordinary outbound shipments the abbey keeps one grain in four, up to 3 per neighbor, and earns 6 silver per grain retained. A shorted shire can seek compensation and take the abbey to court.' },
  road: { upkeep: 1, name: 'Royal road', icon: 'route', cost: 26, duration: 4, description: 'Paving adds 6 loads plus 2 per working market at either end. The route keeps its capacity during road failure. The sponsor collects 1 silver per grain carried on it, up to 12 per season.' },
  terraces: { upkeep: 1, name: 'Hillside terraces', icon: 'mountain', cost: 22, duration: 2, sites: ['highfell'], description: 'Retaining walls hold topsoil on worked marginal plots: each yields two prime plots’ crop, three in wet seasons.' },
  kiln: { upkeep: 1, name: 'Grain drying kiln', icon: 'wheat', cost: 20, duration: 2, sites: ['barleywick', 'reedmere'], description: 'Dry grain from the fields before storage. With a working granary, salvage one grain per two brought in from a wet harvest, and halve wet-harvest rot.' },
  granary: { upkeep: 1, name: 'Granary', icon: 'wheat', cost: 30, duration: 2, description: 'Adds room for 80 grain and reduces spoilage and wet-harvest rot. A half-season of working stocks stays in ordinary bins. Keep the first 5 grain saved from storage losses or kiln drying. Remit up to 4 more at 2 silver each while retaining a half-season’s reserve.' },
  market: { upkeep: 1, name: 'Market hall', icon: 'store', cost: 32, duration: 3, description: 'Adds 4 loads on established routes (trust 3). Stall dues bring in 1 silver per 2 grain traded, up to 8 a season.' },
  drainage: { upkeep: 1, name: 'Drainage works', icon: 'waves', cost: 30, duration: 2, description: 'Drains worked marginal fields in wet seasons. In the Reedmere marshes, saves 14 grain in rain or flood, prevents flood losses and saves 5 grain when waterlogged ground freezes.' },
};

const INITIAL = [
  [51, 23, 64, 1], [57, 26, 61, 2], [86, 42, 76, 0],
  [78, 72, 74, 0], [49, 8, 44, 3], [61, 43, 70, 0],
];
const WEATHER = {
  mild: { name: 'Mild weather', factor: 1 },
  rain: { name: 'Steady rain', factor: 1.1 },
  dry: { name: 'Dry skies', factor: 0.77 },
  frost: { name: 'Hard frost', factor: 0.71 },
  flood: { name: 'River flooding', factor: 0.94 },
};
const HARVEST = [0.89, 1.05, 1.53, 0.65];
const WEATHER_BY_SEASON = [
  ['mild', 'rain', 'mild', 'flood', 'rain'],
  ['mild', 'dry', 'mild', 'dry', 'rain'],
  ['rain', 'mild', 'mild', 'flood', 'mild'],
  ['mild', 'frost', 'mild', 'frost', 'mild'],
];
const PETITION_SEASONS = 3;
const UNHEARD_COST = 4;
const DELEGATION_COST = 1;
const SEED_RESERVE_SEASONS = 4;
const SEED_RESERVE_GRAIN = 4;
const EMBARGO_SEASONS = 3;
const SAFE_PASSAGE_SEASONS = 4;
const SAFE_PASSAGE_CAPACITY = 4;
const TOLL_SEASONS = 6;
const FRANCHISE_TOLL = 5;
const FRANCHISE_REVENUE = 2;
const CHARTER_BUYOUT = 12;
const AWAY_SILVER_PER_BLOCK = 3;
const AWAY_SILVER_PER_SEASON = 36;
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const needs = (shire) => Math.ceil(shire.homes * 0.46);
const ORDINARY_STORAGE = 125;
export const grainCapacity = (shire) => ORDINARY_STORAGE + (inService(shire, 'granary') ? 80 : 0);
const getShire = (state, id) => state.shires.find((shire) => shire.id === id);
const inForce = (until, turn) => (until ?? -1) >= turn;
export const shireInfo = (id) => SHIRES.find((shire) => shire.id === id);
export const dateLabel = (turn) => `${SEASONS[turn % 4]}, ${1284 + Math.floor(turn / 4)}`;
export const weatherName = (weather) => WEATHER[weather].name;
export const number = (value) => value.toLocaleString('en-US');
export const nextSeasonWeather = (state) => [...WEATHER_BY_SEASON[(state.turn + 1) % 4]];

export const LOW_AUTHORITY = 40;
export const HIGH_AUTHORITY = 80;
export const REPAIR_AGE = 24;
export const WORN_AGE = 32;

export function householdCapacity(shire) {
  return shireInfo(shire.id).capacity + (shire.extraPlots ?? 0);
}

export function workAge(shire, kind, turn) {
  const service = shire.serviced?.[kind] ?? shire.record?.findLast(e => e.kind === 'completed' && e.work === kind)?.turn;
  return service == null ? 0 : Math.max(0, turn - service);
}

function inService(shire, kind) {
  return shire.built.includes(kind) && !shire.worn?.includes(kind);
}

function ageWorks(state, shire) {
  for (const kind of shire.built) {
    shire.serviced ??= {};
    shire.serviced[kind] ??= state.turn - workAge(shire, kind, state.turn);
    const age = workAge(shire, kind, state.turn);
    const work = WORKS[kind].name.toLowerCase();
    const place = shireInfo(shire.id).name;
    if (age === REPAIR_AGE) addEntry(state, 'works', `${WORKS[kind].name} upkeep in ${shireInfo(shire.id).name}`,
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
}

export function repairCost(kind, state, id) {
  const base = Math.ceil(WORKS[kind].cost / 2);
  if (!state) return base;
  const forest = getShire(state, 'greenholt');
  const supplied = id === forest.id || shireRoutes(state, forest.id).some(r => r.id === id && r.capacity > 0);
  return inService(forest, 'timber') && supplied ? Math.max(2, base - 18) : base;
}

export function repair(previous, id, kind) {
  const shire = getShire(previous, id);
  if (!shire?.built.includes(kind) || shire.project || workAge(shire, kind, previous.turn) < REPAIR_AGE ||
      previous.silver < repairCost(kind, previous, id)) return previous;
  const state = structuredClone(previous);
  const price = repairCost(kind, previous, id);
  state.silver -= price;
  getShire(state, id).project = { kind, repair: true, completes: state.turn + 2 };
  const claim = activeClaim(shire);
  if (claim?.waiting && ((claim.kind === 'work' && claim.waiting.work === kind) || (claim.kind === 'hunger' && kind === 'granary'))) {
    recordRemedy(state, [id], { before: previous });
  }
  addEntry(state, 'works', `${shireInfo(id).name} repairs its ${WORKS[kind].name.toLowerCase()}`, `The Crown paid ${price} silver to mend the ${WORKS[kind].name.toLowerCase()} in ${shireInfo(id).name}.${price < repairCost(kind) ? ' Greenholt supplied the repair timber.' : ''}`, id);
  return state;
}

function landClaimChange(shire, turn) {
  const last = shire.lastLandClaim;
  if (!last) return '';
  const capacity = householdCapacity(shire);
  if (shire.report.shortage >= last.shortage + 3) return ` The shortfall at ${shireInfo(shire.id).name} has grown ${last.shortage ? `from ${last.shortage} to ${shire.report.shortage} grain` : `to ${shire.report.shortage} grain this ${seasonOf(turn)}`}.`;
  if (shire.homes >= last.homes + Math.ceil(capacity / 10)) return ` Households have risen from ${last.homes} to ${shire.homes} since the last claim.`;
  if (capacity > last.capacity && shire.homes === capacity && shire.grain >= needs(shire)) return ` Every new plot in ${shireInfo(shire.id).name} is occupied and our bins still hold ${shire.grain} grain.`;
  if (shire.report.settled && shire.grain >= last.grain + needs(shire) / 2) return ` New households settled as our stores grew.`;
  return null;
}

function pressForLand(state) {
  for (const s of state.shires) {
    s.landPressure = s.homes >= householdCapacity(s) * 0.9 ? (s.landPressure ?? 0) + 1 : 0;
  }
  if (state.petitions.some(p => p.kind === 'land')) return;
  const shire = state.shires.filter(s => s.landPressure >= 8 && remainingCommons(s) > 0)
    .sort((a, b) => b.landPressure - a.landPressure).find(s => landClaimChange(s, state.turn) !== null);
  if (!shire) return;
  const capacity = householdCapacity(shire);
  const prior = shire.record?.findLast(e => e.kind === 'land');
  const name = shireInfo(shire.id).name;
  const home = homeOf(shire);
  const spare = capacity - shire.homes;
  const detail = choose(state.turn + shire.homes, [
    `I have counted ${shire.homes} households in ${name}.${spare > 0 ? ' There are few plots left for another family.' : ' Every plot has a household on it.'}`,
    spare > 0 ? `Our families in ${name} have all but filled the land already open to them.` : `We have settled the last of the open plots in ${name}.`,
    `Among ${home} there is little room left for new homes.`,
    `We have land for ${capacity} households in ${name}, and ${shire.homes} already live here.`,
  ]) + landClaimChange(shire, state.turn);
  const plots = Math.min(remainingCommons(shire), Math.ceil(shire.homes / 12));
  shire.lastLandClaim = { capacity, homes: shire.homes, shortage: shire.report.shortage, grain: shire.grain };
  if (state.legitimacy < LOW_AUTHORITY) {
    const localPlots = shire.grain >= needs(shire) ? Math.ceil(plots / 2) : 0;
    shire.extraPlots = (shire.extraPlots ?? 0) + localPlots;
    shire.localDuesUntil = state.turn + 6;
    shire.landPressure = 0;
    const decision = localPlots ? `opens ${localPlots} ${localPlots === 1 ? 'plot' : 'plots'} locally` : 'protects the existing commons because stores are below a season’s demand';
    const cause = `${detail} This ${seasonOf(state.turn)} our reeve ${decision} and keeps the local dues.`;
    remember(state, shire, 'land', cause, { result: 'a local settlement', plots: localPlots });
    addEntry(state, 'ruling', 'The shire settles its own land claim', cause, shire.id);
    return;
  }
  const ask = choose(plots + state.turn, [
    `Grant us ${plots} ${plots === 1 ? 'plot' : 'plots'} on the commons.`,
    'Give our families leave to break new ground.',
    `Let us take up enough common land for another ${households(plots)}.`,
    prior ? `Hear our land claim again and give us leave to work the commons.` : 'Send a surveyor to lay out new plots for us.',
  ]);
  const cause = detail + ' ' + ask;
  state.petitions.push({ id: `land-${shire.id}-${state.turn}`, kind: 'land', opened: state.turn,
    shire: shire.id, plots, cause, charter: state.legitimacy >= HIGH_AUTHORITY && !shire.charteredPlots });
  const headline = prior ? `${name} renews its land claim` : choose(state.turn + shire.homes, [
    `${name} asks for common land`, `New ground for ${name}`, `The commons come before the court`,
  ]);
  addEntry(state, 'petition', headline, cause, shire.id);
}

function dampStores(state) {
  const crowded = state.shires.filter(s => s.homes >= householdCapacity(s) * 0.9).length;
  const stocked = state.shires.filter(s => s.grain >= Math.ceil(needs(s) / 2)).length;
  if (crowded < 3 || stocked < 2 || !['rain', 'flood'].includes(state.weather)) return;
  state.dampHarvests = (state.dampHarvests ?? 0) + 1;
  if (state.dampHarvests < 3) return;
  state.dampHarvests = 0;
  const accounts = [];
  for (const s of state.shires) {
    const opening = s.grain;
    const protectedStores = inService(s, 'granary');
    const answer = s.record?.findLast(e => ['judgment', 'response'].includes(e.kind));
    const helped = answer && (['won', 'settle'].includes(answer.outcome) || ['granted', 'answered with relief'].includes(answer.answer));
    const drying = protectedStores && inService(s, 'kiln');
    const loss = Math.floor(opening / (drying ? 2 : 1) / ((protectedStores ? 10 : 4) + (helped ? 4 : 0)));
    s.grain -= loss;
    s.report.loss += loss;
    s.report.rot = loss;
    s.report.closing = s.grain;
    if (loss) {
      const place = shireInfo(s.id).name;
      const account = drying || protectedStores ? `${place} lost ${loss} grain to damp${drying ? ' despite the drying kiln' : ' under its granary roof'}.` :
        choose(state.turn + loss, [
          `The damp spoiled ${loss} grain in the bins at ${place}.`,
          `${place} had to throw out ${loss} grain after water got into its stores.`,
          `In the bins at ${place}, ${loss} grain was already rotten.`,
        ]);
      accounts.push(account);
    }
  }
  const detail = accounts.length ? `By ${when(state.turn)}, damp had worked its way into the realm’s stores. ${accounts.join(' ')}`
    : `The stored grain came through the wet ${seasonOf(state.turn)} sound.`;
  state.lastRot = { turn: state.turn, detail };
  if (accounts.length) addEntry(state, 'weather', 'Grain rot spreads through the realm’s stores', detail);
}

function routeKey(first, second) {
  return [first, second].sort().join('-');
}

export function shireRoutes(state, id) {
  const shire = getShire(state, id);
  return shireInfo(id).neighbors.map((neighbor) => {
    const partner = getShire(state, neighbor);
    const key = routeKey(id, neighbor);
    const trust = state.routes?.[key] ?? 0;
    const embargo = Math.max(0, (state.embargoes?.[key] ?? 0) - state.turn);
    const safePassage = Math.max(0, Math.max(shire.safePassageUntil ?? 0, partner.safePassageUntil ?? 0) - state.turn);
    return { id: neighbor, name: shireInfo(neighbor).name, trust, capacity: routeCapacity(state, shire, partner, key, state.turn + 1), embargo, safePassage };
  });
}

function hasRoyalRoad(first, second) {
  return (first.roadTo === second.id && inService(first, 'road')) ||
    (second.roadTo === first.id && inService(second, 'road'));
}

function routeCapacity(state, buyer, seller, key, turn, winterPenalty = 0, exemptShire) {
  if (inForce(state.embargoes?.[key], turn)) return 0;
  const markets = [buyer, seller].filter((shire) => inService(shire, 'market')).length;
  const trust = state.routes?.[key] ?? 0;
  const safePassage = inForce(buyer.safePassageUntil, turn) || inForce(seller.safePassageUntil, turn) ? SAFE_PASSAGE_CAPACITY : 0;
  const effectiveToll = (shire, neighbor) => shire.id === exemptShire ? 0 : roadToll(shire, turn) -
    (inForce(shire.tollFranchiseUntil, turn) ? shire.roadAllowances?.[neighbor.id] ?? 0 : 0);
  const toll = Math.max(effectiveToll(buyer, seller), effectiveToll(seller, buyer));
  const paved = hasRoyalRoad(buyer, seller);
  return Math.max(0, (paved ? 6 + markets * 2 : 0) + 8 + trust + (trust >= 3 ? markets * 4 : 0) + safePassage + (state.policy === 'roads' ? 5 : 0)
    - (!paved && inForce(state.lastRoadFailure?.until, turn) ? Math.max(buyer.roadLoss ?? 0, seller.roadLoss ?? 0) : 0)
    - toll - winterPenalty - Math.floor(Math.max(buyer.friction, seller.friction) / 3));
}

function roadToll(shire, turn) {
  return inForce(shire.tollFranchiseUntil, turn) ? FRANCHISE_TOLL : shire.toll * 2;
}

export function shireEffects(state, id) {
  const shire = getShire(state, id);
  const effects = [];
  if (id === 'kingsbridge' && inService(shire, 'court') && state.benchCircuitUntil > state.turn) {
    effects.push({ label: 'Royal circuit at Kingsbridge', detail: 'The Crown saves up to 18 silver each season while the bench remains in service.', expires: state.benchCircuitUntil });
  }
  if (shire.keeperUntil > state.turn) effects.push({ label: 'Royal grain keeper', detail: 'Holds 8 more grain in reserve before ordinary exports.', expires: shire.keeperUntil });
  if (shire.seedReserveUntil > state.turn) effects.push({ label: 'Royal seed reserve', detail: `Protected seed adds ${SEED_RESERVE_GRAIN} grain each harvest.`, expires: shire.seedReserveUntil });
  if (shire.safePassageUntil > state.turn) effects.push({ label: 'Royal safe passage', detail: `The roads carry up to ${SAFE_PASSAGE_CAPACITY} more grain each season.`, expires: shire.safePassageUntil });
  if (shire.tollFranchiseUntil > state.turn) effects.push({ label: 'Toll charter', detail: `Each road can carry ${FRANCHISE_TOLL} less grain. The Crown receives ${FRANCHISE_REVENUE} silver each season.`, expires: shire.tollFranchiseUntil });
  for (const route of shireRoutes(state, id)) {
    if (route.embargo) effects.push({ label: `${route.name} road closed`, detail: 'The shires stopped trading grain on this road after a royal requisition.', expires: state.turn + route.embargo });
  }
  return effects;
}

export function newRealm(now = Date.now(), seed = 614831) {
  return {
    version: 1, savedAt: now, turn: 0, seed, silver: 124, legitimacy: 72,
    weather: 'rain', routes: {}, embargoes: {}, policy: 'customary', nextPolicy: 'customary', speed: 0, resumeSpeed: 1, elapsed: 0,
    awayEnabled: true, awayElapsed: 0,
    shires: SHIRES.map(({ id }, index) => {
      const [homes, grain, contentment, friction] = INITIAL[index];
      return { id, homes, grain, contentment, friction, toll: id === 'greenholt' ? 3 : 0, record: [], project: null, built: [], cooldowns: {}, report: null };
    }),
    petitions: [
      { id: 'reedmere-grain-0', shire: 'reedmere', kind: 'grain', opened: 0, cause: 'Floodwater got into our winter grain. Our neighbors need their seed for spring. Send a load down to the mere.' },
      { id: 'greenholt-toll-0', shire: 'greenholt', kind: 'toll', opened: 0, cause: 'Since we raised the bridge toll, the abbey traders have taken the long way round. Set a toll we can both accept.' },
    ],
    chronicle: [
      { turn: 0, type: 'weather', title: 'Spring rains flood Reedmere', detail: 'Low fields are waterlogged and the shire’s winter grain stores have fallen to 8.' },
      { turn: 0, type: 'trade', title: 'Barleywick opens its granaries', detail: 'A strong harvest left the west with 72 grain. Its surplus could cover a neighbor’s shortfall.' },
    ],
  };
}

function addEntry(state, type, title, detail, shire) {
  const entry = { turn: state.turn, type, title, detail };
  if (shire) entry.shire = shire;
  state.chronicle.unshift(entry);
  state.chronicle.length = Math.min(state.chronicle.length, 48);
}

function remember(state, shire, kind, detail, facts = {}) {
  (shire.record ??= []).push({ turn: state.turn, kind, detail, ...facts });
}

function activeClaim(shire) {
  const history = shire.claimant && claimantHistory(shire);
  return history ? { ...history, ...reconciliation(shire, history) } : null;
}

function recordRivalRemedy(state, shire, beneficiary, hearing, current) {
  if (hearing && current.some(e => e.kind === 'rivalRemedy' && e.hearing === hearing)) return;
  const subject = disputeSubject(hearing?.split('-')[0]);
  const detail = subject ? `The Crown answered ${shireInfo(beneficiary).name} at our expense over ${subject} in ${when(state.turn)}. We had to yield while our own claim still waited.`
    : `In ${when(state.turn)} the Crown answered ${shireInfo(beneficiary).name} at our expense while we still waited for redress.`;
  state.legitimacy = Math.max(0, state.legitimacy - 1);
  remember(state, shire, 'rivalRemedy', detail, { beneficiary, hearing });
  addEntry(state, 'people', `${shireInfo(shire.id).name} holds back from the Crown`, detail, shire.id);
}

function recordRemedy(state, beneficiaries, { adverse = [], hearing, before = state } = {}) {
  if (!beneficiaries.length) return;
  const first = shireInfo(beneficiaries[0]).name;
  for (const shire of state.shires) {
    const history = shire.claimant && claimantHistory(shire);
    if (!history) continue;
    const current = shire.record.slice(history.start + 1);
    if (beneficiaries.includes(shire.id)) {
      shire.remedyOfferedAt = state.turn;
    } else if (adverse.includes(shire.id)) {
      recordRivalRemedy(state, shire, beneficiaries[0], hearing, current);
    } else if (state.turn - (shire.remedyOfferedAt ?? -Infinity) > 2 && !reconciliation(shire, history).answer) {
      const prior = current.findLast(e => e.kind === 'passedOver');
      if (prior?.turn === state.turn) continue;
      const due = before.petitions.some(p => (p.shire === shire.id || p.other === shire.id) &&
        petitionDetails(before, p).options.some(o => o.redress?.includes(shire.id) && !o.disabled && (o.cost ?? 0) <= before.silver));
      if (due || !prior || state.turn - prior.turn >= 4) {
        const subject = { hunger: 'bread for our households', land: 'a grant of land', justice: 'another hearing',
          work: 'a working ' + (WORKS[history.cause.work]?.name.toLowerCase() ?? 'building'), road: 'passage for our carts', debt: 'repayment of our grain' }[history.kind];
        const detail = choose(state.turn + current.length, [
          `You heard ${first} before us in ${when(state.turn)}, and we are still waiting for ${subject}.`,
          `While you dealt with ${first}, who was to answer ${homeOf(shire)} about ${subject}?`,
          `I brought our claim for ${subject} to court, but it was ${first} that received an answer.`,
          `${first} has had a hearing. I am still asking for ${subject}.`,
        ]);
        if (due && !prior) {
          state.legitimacy = Math.max(0, state.legitimacy - 1);
          addEntry(state, 'people', `${shireInfo(shire.id).name} objects to being passed over`, detail, shire.id);
        }
        remember(state, shire, 'passedOver', detail, { beneficiary: beneficiaries[0], hearingWaiting: due });
      }
    }
  }
}

export const ROYAL_ACTIONS = {
  visit: { name: 'Visit the shire', cost: 14, icon: 'crown',
    text: 'Next season this shire gains 6 contentment and each neighboring shire loses 2. For four seasons the host contributes 3 silver to mediation. Neighboring reeves ask 2 extra.' },
  keeper: { name: 'Appoint a grain keeper', cost: 18, icon: 'wheat',
    text: 'For the next four seasons the shire holds another 8 grain back from ordinary exports. The reeve resents the appointment and asks 3 extra silver for mediation.' },
  inquiry: { name: 'Inquire into storage losses', cost: 9, icon: 'scroll-text',
    text: 'Inspect the next harvest. Salvage up to 4 grain from storage losses. Evidence of spoilage can prompt a granary hearing.' },
};

export function takeRoyalAction(previous, id, kind) {
  if (!Object.hasOwn(ROYAL_ACTIONS, kind) || !getShire(previous, id)) return previous;
  const action = ROYAL_ACTIONS[kind];
  if (previous.silver < action.cost || previous.turn < (previous.nextRoyalAction ?? 0)) return previous;
  const state = structuredClone(previous);
  const shire = getShire(state, id);
  state.silver -= action.cost;
  state.nextRoyalAction = state.turn + 3;
  const deed = { visit: 'set out to visit', inquiry: 'ordered an inspection of the grain bins in', keeper: 'appointed a grain keeper for' }[kind];
  const detail = `In ${when(state.turn)} the Crown ${deed} ${shireInfo(id).name}.`;
  remember(state, shire, 'initiative', detail, { action: kind });
  const claim = activeClaim(shire);
  if (claim?.waiting && ((kind === 'inquiry' && claim.kind === 'hunger' && claim.need !== 'food' && shire.report?.loss > 0) ||
      (kind === 'visit' && (claim.need === 'hearing' || ['work', 'land', 'debt'].includes(claim.kind) ||
        (claim.kind === 'road' && claim.need !== 'passage'))))) recordRemedy(state, [id], { before: previous });
  addEntry(state, 'ruling', action.name, detail, id);
  return state;
}

function receiveInitiative(state, shire) {
  const order = shire.record?.findLast(e => e.kind === 'initiative' && e.turn === state.turn - 1);
  if (!order) return;
  const act = ROYAL_ACTIONS[order.action];
  function respond(party, words, surcharge) {
    const detail = `${reeveTitle(party.id)} recalls the Crown’s order of ${when(order.turn)} in ${shireInfo(shire.id).name}. ${words}`;
    remember(state, party, 'royalResponse', detail, { action: order.action, surcharge, until: state.turn + 3 });
    addEntry(state, 'people', act.name, detail, party.id);
  }
  if (order.action === 'visit') {
    shire.contentment = clamp(shire.contentment + 6, 0, 100);
    respond(shire, 'The royal visit won us a hearing. We will help pay for mediation.', -3);
    for (const neighbor of shireInfo(shire.id).neighbors) {
      const passedOver = getShire(state, neighbor);
      const loss = Math.min(2, passedOver.contentment);
      passedOver.contentment -= loss;
      respond(passedOver, `The royal party passed us by. Let the Crown pay more when we next come to court.`, 2);
    }
  } else if (order.action === 'keeper') {
    shire.keeperUntil = state.turn + 3;
    respond(shire, 'The keeper holds back grain we used to sell. Our reeve objects to giving up the store keys.', 3);
  }
}

function granaryProvided(shire) {
  return shire.built.includes('granary') || shire.project?.kind === 'granary';
}

const requestNames = { granary: 'Granary grant', compensation: 'Grain compensation', toll: 'Safe passage' };

// Use the original hearing's evidence even when the shire has since recovered.
function hearingEvidence(event) {
  if (!event) return null;
  if (event.kind === 'received' && event.from && event.households) {
    const arrivals = `${households(event.households)} from ${shireInfo(event.from).name}`;
    return choose(event.turn, [`we took in ${arrivals}`, `we found homes for ${arrivals}`, `we shared our stores with ${arrivals}`]);
  }
  if (event.kind === 'lost' && event.households) return event.to
    ? `${households(event.households)} left us for ${shireInfo(event.to).name}`
    : `hunger drove ${households(event.households)} beyond the realm`;
  if (event.kind === 'requisition' && event.amount && event.to) {
    const road = event.road?.split('-').map(id => shireInfo(id).name).join('–');
    return `you took ${event.amount} grain for ${shireInfo(event.to).name}${road ? ` and closed the ${road} road` : ''}`;
  }
  if (event.kind === 'audit' && event.saved) return `your inquiry salvaged ${event.saved} grain from the bins`;
  if (event.kind === 'fairDue' && event.amount) return `Thorn Abbey’s grain fair kept ${event.amount} grain from our shipment`;
  if (event.kind === 'relief') return 'you bought us relief grain and set aside seed';
  if (event.kind === 'completed' && WORKS[event.work]) return `we finished the ${WORKS[event.work].name.toLowerCase()}`;
  if (event.kind === 'arbitrate') return 'you opened the road for our carriers';
  if (event.kind === 'charter') return 'we came to the end of our toll charter';
  return null;
}

function openReeveHearing(state, shire) {
  if (state.petitions.some(p => p.shire === shire.id && p.source != null)) return;
  // A royal visit can bring an old, still unpaid taking back to the existing compensation hearing.
  if (shire.claimant && state.legitimacy >= LOW_AUTHORITY && shire.record?.some(e =>
      e.kind === 'royalResponse' && e.turn === state.turn && e.action === 'visit' && e.surcharge < 0)) {
    const history = claimantHistory(shire);
    if (history?.kind === 'debt') {
      const waiting = reconciliation(shire, history).waiting;
      const source = debtSource(shire.record, waiting ?? history.cause);
      if (outstandingGrain(shire.record, source) && !state.petitions.some(p => p.shire === shire.id && p.debt === source)) {
        shire.record[source].heard = true;
        const cause = `I raised our unpaid claim when you visited. In ${when(shire.record[source].turn)} ${hearingEvidence(shire.record[source]) ?? 'we supplied grain for which we are still owed payment'}. ${upper(voice(shire, 'compensation', state.turn))}.`;
        state.petitions.push({ kind: 'compensation', shire: shire.id, id: `compensation-${shire.id}-${state.turn}`, source, opened: state.turn, cause });
        addEntry(state, 'petition', 'The reeve renews the compensation claim', cause, shire.id);
        return;
      }
    }
  }
  const trade = shire.report.bought + shire.report.sent;
  const answers = shire.record?.filter(e => e.kind === 'response') ?? [];
  const lossHearings = answers.filter(e => shire.record[e.source]?.kind === 'lost');
  const lostGranary = lossHearings.findLast(e => (e.request ?? 'granary') === 'granary');
  const seekRoad = lostGranary && lostGranary.answer !== 'granted';
  const roadAvailable = !inForce(shire.safePassageUntil, state.turn) && !inForce(shire.tollFranchiseUntil, state.turn)
    && !state.petitions.some(p => p.shire === shire.id && p.kind === 'toll');
  const granaryHarvest = shire.record?.findLast(e => e.kind === 'completed' && e.work === 'granary');
  const reliefRoad = granaryHarvest && !answers.some(e => e.request === 'toll' && shire.record[e.source]?.kind === 'relief');
  const lastGranary = answers.findLast(e => (e.request == null || e.request === 'granary') &&
    ['received', 'lost', 'relief', 'completed'].includes(shire.record[e.source]?.kind));
  const source = shire.record?.findLastIndex(event => {
    const age = state.turn - event.turn;
    const roadRuling = event.kind === 'arbitrate' || event.kind === 'charter';
    if (event.heard || age < 1 || age > (roadRuling ? 12 : 8)) return false;
    if (['requisition', 'fairDue'].includes(event.kind)) return true;
    if (roadRuling) {
      const expired = event.kind === 'arbitrate'
        ? event.turn + SAFE_PASSAGE_SEASONS === shire.safePassageUntil && age > SAFE_PASSAGE_SEASONS
        : event.turn === shire.tollFranchiseUntil && age >= 4;
      // A renewal settles this agreement. A fresh toll dispute can create another.
      const renewal = answers.some(e => e.turn === event.turn && e.answer === 'granted' &&
        (e.request === 'toll' || ['arbitrate', 'charter'].includes(shire.record[e.source]?.kind)));
      return expired && roadAvailable && trade > 0 && !renewal;
    }
    if (event.kind === 'relief' && reliefRoad && event.turn >= granaryHarvest.turn) {
      return roadAvailable && shire.report.bought > 0;
    }
    if (event.kind === 'lost' && seekRoad) {
      return roadAvailable && event.turn > lostGranary.turn && shire.report.bought > 0 &&
        !lossHearings.some(e => e.request === 'toll');
    }
    if (shire.project || granaryProvided(shire)) return false;
    if (lastGranary && (event.turn <= lastGranary.turn || state.turn - lastGranary.turn < 8)) return false;
    if (event.kind === 'audit') return event.loss > 0 && age <= 3;
    if (event.kind === 'received') return age <= 4;
    return age >= 2 && (shire.report.loss > 0 || state.turn % 4 === 2 || shire.report.shortage > 0) && (event.kind === 'lost' || event.kind === 'relief' ||
      (event.kind === 'completed' && shire.report.loss > 0));
  });
  if (source == null || source < 0) return;
  const event = shire.record[source];
  event.heard = true;
  const lossRoad = event.kind === 'lost' && seekRoad;
  const afterGranary = event.kind === 'relief' && reliefRoad && event.turn >= granaryHarvest.turn;
  let kind = 'granary';
  if (['requisition', 'fairDue'].includes(event.kind)) kind = 'compensation';
  if (lossRoad || afterGranary || ['arbitrate', 'charter'].includes(event.kind)) kind = 'toll';
  const evidence = hearingEvidence(event);
  const background = afterGranary ? `Our granary was finished in ${when(granaryHarvest.turn)}, yet we needed relief again.` :
    lossRoad ? `Our granary plea went ${lostGranary.answer} in ${when(lostGranary.turn)}.` :
    evidence ? `In ${when(event.turn)} ${evidence}.` : `I brought our claim before you in ${when(event.turn)}.`;
  const appeal = voice(shire, kind, state.turn);
  const cause = choose(state.turn + source, [
    `${background} This ${seasonOf(state.turn)}, ${appeal}.`,
    `${background} For the people I represent in ${shireInfo(shire.id).name}, ${appeal}.`,
    `${background} When you hear our claim this ${seasonOf(state.turn)}, ${appeal}.`,
  ]);
  const reeve = shireInfo(shire.id).reeve;
  state.petitions.push({ id: `${shire.id}-${kind}-${state.turn}`, shire: shire.id, opened: state.turn, kind, source, cause });
  const headline = kind === 'granary' ? choose(state.turn + source, [
    `Reeve ${reeve} asks for a granary`, `A storehouse for ${shireInfo(shire.id).name}`, `Keeping the harvest at ${shireInfo(shire.id).name}`,
  ]) : `Reeve ${reeve} requests ${requestNames[kind].toLowerCase()}`;
  addEntry(state, 'petition', headline, cause, shire.id);
}

const requestSubject = { granary: 'a granary', compensation: 'payment for our grain', toll: 'free passage' };

function grievanceAccount(shire, response) {
  const source = shire.record?.[response.source];
  const taking = source && ['fairDue', 'requisition'].includes(source.kind);
  const request = response.request ?? (taking ? 'compensation' : ['charter', 'arbitrate'].includes(source?.kind) ? 'toll' : 'granary');
  const at = when(response.turn);
  const ruling = response.answer === 'unheard' ? 'the court closed without hearing us' :
    response.answer === 'refused in favor of a toll charter' ? 'you granted a toll charter instead of free passage' : 'you left the matter to us';
  const loss = {
    compensation: source?.amount ? `we must still bear the cost of the ${source.amount} grain taken from us` : 'we still carry the cost of the grain taken from us',
    toll: 'our carriers came away without the passage they asked for',
    granary: source?.kind === 'received' ? `we have no new store for the grain we share with the newcomers from ${shireInfo(source.from)?.name ?? 'the neighboring shire'}` :
      'we must keep the harvest in the same bins',
  }[request];
  return `In ${at} we asked for ${requestSubject[request]}, but ${ruling}, so ${loss}.`;
}

function answerReeve(state, shire, petition, answer) {
  const source = shire.record[petition.source];
  const subject = requestSubject[petition.kind];
  const verdict = {
    delegated: `you left us to secure ${subject} ourselves`, unheard: `you closed court without hearing our plea for ${subject}`,
    granted: `you granted us ${subject}`, 'settled locally': 'we provided our own granary',
    'answered with relief': 'you sent grain in answer to our granary plea',
    'refused in favor of a toll charter': 'you granted a toll charter when we asked for free passage',
  }[answer];
  const injury = hearingEvidence(source);
  const grounds = injury ? ` after ${injury}` : '';
  const account = voice(shire, 'hearing', state.turn);
  const detail = choose(state.turn + petition.source, [
    `In ${when(state.turn)} ${account} to ask for ${subject}, and ${verdict}${grounds}.`,
    `${account} in ${when(state.turn)}${grounds}, and ${verdict}.`,
  ]);
  remember(state, shire, 'response', detail, { answer, source: petition.source, request: petition.kind });
  addEntry(state, 'ruling', `Reeve ${shireInfo(shire.id).reeve} returns ${answer === 'granted' ? 'with a grant' : answer === 'answered with relief' ? 'with grain' : 'from the ' + (petition.kind === 'toll' ? 'road' : petition.kind) + ' hearing'}`, detail, shire.id);
}

export function reeveMemory(state, shire) {
  const last = shire.record?.findLast(e => ['response', 'judgment'].includes(e.kind) && e.turn < state.turn);
  if (last?.kind === 'judgment' && !last.detail && last.neighbor) {
    return `We last faced ${shireInfo(last.neighbor).name} at court in ${when(last.turn)}.`;
  }
  return last?.detail ?? '';
}

// At a hearing, recall the earlier decision that bears on this particular claim.
export function petitionMemory(petition, shire) {
  if (petition.other) {
    const other = petition.other === shire.id ? petition.shire : petition.other;
    const verdict = neighborVerdict(shire, other, petition.opened);
    // Attribute the respondent’s own words in the hearing record, outside the plea.
    if (shire.id === petition.other && petition.reply) return petition.reply;
    if (!verdict) return '';
    const outcome = { won: 'heard us and found for us', lost: 'heard us and found against us', settle: 'heard us reach a settlement',
      decline: 'left us to settle the claim ourselves', unheard: 'closed before we could speak', withdrawn: 'set the expired charter aside' };
    return `When we last faced ${shireInfo(other).name} in ${when(verdict.turn)}, the court ${outcome[verdict.outcome]}.`;
  }
  // The petition already recounts its source. Cite a previous answer only when
  // the same request returns.
  const prior = petition.source != null && shire.record?.findLast(e => e.kind === 'response' && e.turn < petition.opened && e.request === petition.kind);
  if (!prior) return '';
  const last = { granted: 'heard us and granted our plea', unheard: 'closed without hearing us', delegated: 'left the matter in our hands',
    'answered with relief': 'sent relief instead', 'settled locally': 'left us with our own granary', 'refused in favor of a toll charter': 'gave us a toll charter instead' };
  return `We last asked for ${requestSubject[petition.kind]} in ${when(prior.turn)}, when the court ${last[prior.answer] ?? 'heard the claim'}.`;
}

export function crownHistory(state, shire) {
  const verdict = reeveMemory(state, shire);
  if (verdict) return verdict;
  const act = shire.record?.findLast(e => ['commission', 'uphold', 'arbitrate', 'relief', 'confirm', 'buyout', 'requisition'].includes(e.kind));
  return act?.detail ?? `${reeveTitle(shire.id)} has no earlier Crown ruling on record.`;
}

function draw(state) {
  state.seed = (Math.imul(1664525, state.seed) + 1013904223) >>> 0;
  return state.seed / 4294967296;
}

function workedFarmland(shire, plots) {
  // Existing households can start farming new land before new homes are occupied.
  return Math.min(plots, Math.max(0, shire.homes - Math.floor(shireInfo(shire.id).capacity * 0.8)));
}

export function remainingCommons(shire) {
  return Math.max(0, Math.floor(shireInfo(shire.id).capacity * 0.4) - (shire.extraPlots ?? 0));
}

function fertilePlots(shire) {
  const good = shire.fertilePlots ?? Math.floor(shireInfo(shire.id).capacity / 10);
  return Math.max(0, good - (inService(shire, 'timber') ? 2 : 0));
}

export function goodCommons(shire) {
  return Math.max(0, fertilePlots(shire) - (shire.extraPlots ?? 0));
}
const winterFodder = plots => Math.ceil(plots / 6);

function fieldCrop(shire, plots, season, weather) {
  const soil = shireInfo(shire.id);
  const worked = workedFarmland(shire, plots);
  const fertile = Math.min(worked, fertilePlots(shire));
  const marginal = worked - fertile;
  const wet = weather === 'rain' || weather === 'flood';
  const marginalYield = inService(shire, 'terraces') ? (wet ? 3 : 2) : wet && !inService(shire, 'drainage') ? 0.28 : 0.62;
  const care = shire.contentment >= 75 ? 1.08 : shire.contentment < 35 ? 0.88 : 1;
  return Math.round((fertile + marginal * marginalYield) * 2.05 * soil.yield / soil.capacity *
    HARVEST[season] * care * WEATHER[weather].factor);
}

function describeHarvest(state, shire) {
  const info = shireInfo(shire.id);
  const drainage = inService(shire, 'drainage') && shire.id === 'reedmere';
  let losses = 0;
  if (state.weather === 'flood' && shire.id === 'reedmere') losses = drainage ? 0 : 20;
  if (state.weather === 'frost' && shire.id === 'highfell') losses = 6;
  if (state.weather === 'frost' && shire.id === 'reedmere') losses = drainage ? 2 : 7;
  if (state.weather === 'dry' && shire.id === 'barleywick') losses = 9;
  const labor = clamp(shire.homes / info.capacity + 0.34, 0.55, 1.32);
  const care = shire.contentment >= 75 ? 1.08 : shire.contentment < 35 ? 0.88 : 1;
  const yieldBeforeWeather = info.yield * HARVEST[state.turn % 4] * labor * care;
  const seedReserve = inForce(shire.seedReserveUntil, state.turn) ? SEED_RESERVE_GRAIN : 0;
  const plots = shire.extraPlots ?? 0;
  const workedPlots = workedFarmland(shire, plots);
  const season = state.turn % 4;
  const fieldHarvest = fieldCrop(shire, plots, season, state.weather);
  // Converted common pasture no longer supplies winter fodder. Grain replaces it.
  const fodder = season === 3 ? winterFodder(plots) : 0;
  const drained = drainage && ['rain', 'flood'].includes(state.weather) ? 14 : 0;
  const standingCrop = Math.max(0, Math.round(yieldBeforeWeather * WEATHER[state.weather].factor) + drained - losses - fodder) + fieldHarvest;
  const wetHarvest = state.weather === 'rain' || state.weather === 'flood';
  const dried = wetHarvest && inService(shire, 'kiln') && inService(shire, 'granary') ? Math.floor(standingCrop / 2) : 0;
  const harvest = standingCrop + seedReserve + dried;
  const weatherLoss = Math.max(0, Math.round(yieldBeforeWeather) + seedReserve + fieldCrop(shire, plots, season, 'mild') - fodder - harvest);
  return { harvest, dried, drained, localWeatherLoss: losses, fieldHarvest, fodder, workedPlots, weatherLoss, seedReserve };
}

const tradeTarget = shire => Math.ceil(needs(shire) * 1.08);
const tradeReserve = (shire, turn) => Math.ceil(needs(shire) * 1.38) + (inForce(shire.keeperUntil, turn) ? 8 : 0);

function settleTrade(state) {
  const used = new Map();
  for (const order of state.pendingJudgments ?? []) {
    if (order.kind !== 'shipment') continue;
    const seller = getShire(state, order.from);
    const buyer = getShire(state, order.to);
    const key = routeKey(buyer.id, seller.id);
    const capacity = routeCapacity(state, buyer, seller, key, state.turn, state.weather === 'frost' ? 3 : 0);
    const moved = Math.max(0, Math.min(order.amount, capacity, seller.grain - needs(seller),
      tradeTarget(buyer) - buyer.grain));
    if (moved) {
      moveGrain(buyer, seller, moved);
      remember(state, buyer, 'grainDelivery', `Under the Crown’s order, ${shireInfo(seller.id).name} sent us ${moved} grain.`, { amount: moved, from: seller.id, hearing: order.hearing });
      used.set(key, moved);
    }
    addEntry(state, 'trade', 'The court’s shipment comes due',
      moved ? `${reeveTitle(seller.id)} supplies ${moved} of the ${order.amount} grain awarded to ${reeveTitle(buyer.id)}.` : `No grain reached ${shireInfo(buyer.id).name} under the order against ${shireInfo(seller.id).name}.`, buyer.id);
  }
  delete state.pendingJudgments;
  for (const shire of state.shires) {
    const deficit = Math.max(0, tradeTarget(shire) - shire.grain);
    shire.report.tradeBalance = deficit ? -deficit : Math.max(0, shire.grain - tradeReserve(shire, state.turn));
  }
  for (const buyer of [...state.shires].sort((a, b) => a.grain / needs(a) - b.grain / needs(b))) {
    const target = tradeTarget(buyer);
    const neighbors = shireInfo(buyer.id).neighbors.map((id) => getShire(state, id));
    neighbors.sort((a, b) => (b.grain - needs(b)) - (a.grain - needs(a)));
    for (const seller of neighbors) {
      if (buyer.grain >= target) break;
      const reserve = tradeReserve(seller, state.turn);
      const key = routeKey(buyer.id, seller.id);
      const winter = state.weather === 'frost' ? 3 : 0;
      const reserved = used.get(key) ?? 0;
      const capacity = Math.max(0, routeCapacity(state, buyer, seller, key, state.turn, winter) - reserved);
      const wanted = Math.max(0, Math.min(seller.grain - reserve, target - buyer.grain));
      const moved = Math.min(capacity, wanted);
      if (wanted > moved) {
        for (const holder of [buyer, seller]) {
          if (!inForce(holder.tollFranchiseUntil, state.turn)) continue;
          const exempt = routeCapacity(state, buyer, seller, key, state.turn, winter, holder.id) - reserved;
          const blocked = Math.min(exempt, wanted) - moved;
          if (blocked > 0) (buyer.report.tollLosses ??= []).push({ holder: holder.id, seller: seller.id, blocked });
        }
      }
      if (moved === 0) continue;
      const due = inService(seller, 'fair') ? Math.min(3, Math.floor(moved / 4)) : 0;
      moveGrain(buyer, seller, moved - due);
      if (due) {
        buyer.report.fairDue = due;
        seller.report.fairRevenue = (seller.report.fairRevenue ?? 0) + 6 * due;
      }
    }
  }
  for (const buyer of state.shires) {
    for (const shipment of buyer.report.partners) {
      if (shipment.grain < 3) continue;
      const key = routeKey(buyer.id, shipment.id);
      state.routes[key] = Math.min(5, (state.routes[key] ?? 0) + 1);
    }
  }
}

function moveGrain(buyer, seller, moved) {
  if (hasRoyalRoad(buyer, seller)) {
    const sponsor = buyer.roadTo === seller.id && inService(buyer, 'road') ? buyer : seller;
    sponsor.report.roadLoads = (sponsor.report.roadLoads ?? 0) + moved;
    sponsor.report.roadRevenue = Math.min(12, sponsor.report.roadLoads);
  }
  seller.grain -= moved;
  buyer.grain += moved;
  seller.report.sent += moved;
  buyer.report.bought += moved;
  const partner = buyer.report.partners.find(p => p.id === seller.id);
  if (partner) partner.grain += moved;
  else buyer.report.partners.push({ id: seller.id, name: shireInfo(seller.id).name, grain: moved });
}

function recordGrantHarvest(state, shire, demand) {
  if (!shire.claimant || shire.grain < demand) return;
  const history = claimantHistory(shire);
  if (history?.kind !== 'hunger') return;
  const grant = shire.record.findLastIndex(e => e.kind === 'land' && e.beforePlots != null);
  if (grant <= history.start || shire.record.some(e => e.kind === 'grantHarvest' && e.grant === grant)) return;
  const fieldsBefore = { ...shire, extraPlots: shire.record[grant].beforePlots };
  const extra = shire.report.harvest - describeHarvest(state, fieldsBefore).harvest;
  if (shire.grain - extra >= demand) return;
  remember(state, shire, 'grantHarvest',
    `The fields granted in ${when(shire.record[grant].turn)} added ${extra} grain. With that crop our households met their demand for ${demand}.`, { grant });
}

function finishSeason(state, shire) {
  const info = shireInfo(shire.id);
  const demand = needs(shire);
  const shortage = Math.max(0, demand - shire.grain);
  if (shortage && shire.report.fairDue) {
    const last = shire.record?.findLast(e => e.kind === 'fairDue');
    if (!last || state.turn - last.turn >= 8) {
      const amount = shire.report.fairDue;
      const detail = `Thorn Abbey’s grain fair kept ${amount} grain from ${info.name}’s shipment. Its households ended the season ${shortage} short.`;
      remember(state, shire, 'fairDue', detail, { amount, to: 'thornabbey' });
      addEntry(state, 'trade', `${info.name} challenges the abbey’s fair dues`, detail, shire.id);
    }
  }
  shire.report.demand = demand;
  recordGrantHarvest(state, shire, demand);
  shire.report.eaten = Math.min(demand, shire.grain);
  shire.report.shortage = shortage;
  const arrivals = (shire.record ?? []).filter(e => e.kind === 'received' && e.turn === state.turn - 1 && e.shortage != null);
  // Reserve the newcomers’ share first, rounding once across the arriving groups.
  let housed = 0;
  for (const arrival of arrivals) {
    const before = Math.min(shire.report.eaten, needs({ homes: housed }));
    housed += arrival.households;
    const amount = Math.min(shire.report.eaten, needs({ homes: housed })) - before;
    if (amount <= 0) continue;
    const from = shireInfo(arrival.from).name;
    const detail = choose(state.turn + housed + amount, [
      `We drew ${amount} grain for the ${households(arrival.households)} who came from ${from}.`,
      `The people we took in from ${from} have eaten at our expense this ${seasonOf(state.turn)}. Their share came to ${amount} grain.`,
      `Of the grain we shared at ${info.name}, ${amount} went to our new neighbors from ${from}.`,
      `I set aside ${amount} grain for the arrivals from ${from} before we divided the rest.`,
    ]);
    remember(state, shire, 'boarding', detail, { from: arrival.from, amount, shortage: arrival.shortage });
  }
  shire.grain -= shire.report.eaten;
  const granary = inService(shire, 'granary');
  const capacity = grainCapacity(shire);
  const ordinaryLoss = Math.max(0, shire.grain - ORDINARY_STORAGE) + Math.floor(Math.min(shire.grain, ORDINARY_STORAGE) * 0.065);
  const reserveFloor = Math.ceil(demand / 2);
  const workingStock = Math.min(shire.grain, reserveFloor, capacity);
  const reserveStock = Math.min(shire.grain, capacity) - workingStock;
  shire.report.loss = granary ? Math.max(0, shire.grain - capacity) + Math.floor(workingStock * 0.065 + reserveStock * 0.015) : ordinaryLoss;
  const inquiry = shire.record?.findLast(e => e.kind === 'initiative' && e.action === 'inquiry' && e.turn === state.turn - 1);
  if (inquiry) {
    const loss = shire.report.loss;
    const saved = Math.min(4, loss);
    shire.report.loss -= saved;
    const detail = `${reeveTitle(shire.id)} reports on the inquiry ordered in ${when(inquiry.turn)}. ${saved ? `At harvest, ${loss} grain faced storage loss and we salvaged ${saved}.` : 'The keeper found the grain sound.'}`;
    remember(state, shire, 'audit', detail, { loss, saved });
    addEntry(state, 'works', 'The grain inquiry reports', detail, shire.id);
  }
  shire.grain -= shire.report.loss;
  const ordinaryLossAfterInquiry = inquiry ? Math.max(0, ordinaryLoss - 4) : ordinaryLoss;
  const savedGrain = ordinaryLossAfterInquiry - shire.report.loss + (shire.report.dried ?? 0);
  const grainDues = granary ? Math.min(4, Math.max(0, savedGrain - 5), Math.max(0, shire.grain - reserveFloor)) : 0;
  shire.grain -= grainDues;
  shire.report.grainDues = grainDues;
  shire.report.closing = shire.grain;

  const dues = state.policy === 'light' ? 2 : state.policy === 'levy' ? -3 : 0;
  const conditions = shortage ? -Math.min(9, 2 + shortage) : shire.grain > demand * 0.55 ? 2 : 1;
  const hasToll = roadToll(shire, state.turn) > 0;
  shire.contentment = clamp(shire.contentment + conditions + dues - Number(hasToll), 0, 100);
  shire.friction = clamp(shire.friction + (shortage > 3 ? 2 : -1) + Number(hasToll), 0, 12);
  shire.toll = Math.max(0, shire.toll - 1);

  const traded = shire.report.bought + shire.report.sent;
  shire.report.marketDues = inService(shire, 'market') ? Math.min(8, Math.floor(traded / 2)) : 0;
  let tax = info.income + shire.report.marketDues;
  tax += state.policy === 'light' ? -2 : state.policy === 'levy' ? 3 : state.policy === 'roads' ? -1 : 0;
  if (shortage || shire.contentment < 35) tax = Math.floor(tax / 2);
  if (state.legitimacy < 40 && shire.contentment < 65) tax = Math.floor(tax / 2);
  if (inForce(shire.localDuesUntil, state.turn)) tax -= 2;
  if (shire.charteredPlots) tax -= 1;
  tax -= shire.built.reduce((sum, kind) => sum + (inService(shire, kind) ? WORKS[kind].upkeep ?? 0 : 0), 0);
  const charterPayment = inForce(shire.tollFranchiseUntil, state.turn) ? FRANCHISE_REVENUE : 0;
  shire.report.silver = Math.max(0, tax) + charterPayment + (shire.report.fairRevenue ?? 0) + 2 * grainDues + (shire.report.roadRevenue ?? 0);
  state.silver += shire.report.silver;

  const homesBefore = shire.homes;
  if (!shortage && shire.contentment > 62 && shire.homes < householdCapacity(shire)) {
    shire.homes = Math.min(householdCapacity(shire), shire.homes + (shire.grain >= demand ? 2 : 1));
  }
  shire.report.settled = shire.homes - homesBefore;
}

function completeWorks(state, shire) {
  if (!shire.project || shire.project.completes > state.turn) return;
  const info = shireInfo(shire.id);
  const work = WORKS[shire.project.kind];
  (shire.serviced ??= {})[shire.project.kind] = state.turn;
  if (shire.project.repair) {
    shire.worn = (shire.worn ?? []).filter(k => k !== shire.project.kind);
    remember(state, shire, 'repaired', `${work.name} restored to service.`, { work: shire.project.kind });
    addEntry(state, 'works', `${info.name} completes repairs`, work.name + ' returns to full service.', shire.id);
    shire.project = null;
    return;
  }
  if (shire.project.kind === 'road') {
    shire.roadTo = shire.project.to;
    const other = getShire(state, shire.roadTo);
    const lean = other.report.opening < other.report.demand;
    const detail = `${reeveTitle(other.id)} ${lean ? 'objects to sending crews with less than a season of grain in store' : 'welcomes the new market access'} when the royal road from ${info.name} opens.`;
    other.friction = clamp(other.friction + (lean ? 2 : -2), 0, 12);
    remember(state, other, 'roadOpening', detail, { objection: lean });
    remember(state, shire, 'roadOpening', `${reeveTitle(shire.id)} opens the road to ${shireInfo(other.id).name}. ${detail}`);
    addEntry(state, 'works', 'The reeves open a royal road', detail, other.id);
  }
  shire.built.push(shire.project.kind);
  remember(state, shire, 'completed', `In ${when(state.turn)} we finished the ${work.name.toLowerCase()} at ${info.name}.`, { work: shire.project.kind });
  shire.project = null;
  addEntry(state, 'works', `${info.name} completes its ${work.name.toLowerCase()}`, `The ${work.name.toLowerCase()} came into service in ${when(state.turn)}.`, shire.id);
}

function migrate(state) {
  const departures = new Set();
  for (const origin of state.shires) {
    const severe = origin.report.shortage >= Math.max(4, Math.ceil(origin.report.demand / 10));
    if (origin.homes <= 20 || (!severe && origin.contentment >= 48) || origin.report.shortage < 3) continue;
    const neighbors = shireInfo(origin.id).neighbors.map(id => getShire(state, id))
      .filter(s => s.homes < householdCapacity(s))
      .sort((a, b) => b.contentment - a.contentment);
    const destination = neighbors.find(s => s.contentment > origin.contentment + 18 && s.grain >= needs(s) * 0.55)
      ?? (severe && neighbors.find(s => !s.report.shortage && s.grain >= 2));
    if (!destination) {
      if (origin.contentment < 30 && origin.report.shortage >= 5) {
        const moving = Math.min(origin.homes - 20, Math.ceil(origin.report.shortage / 5), 3);
        const gone = households(moving);
        const detail = movingAccount(state, origin, shireInfo(origin.id).name, null, moving);
        departures.add(origin.id);
        remember(state, origin, 'lost', detail, { households: moving, to: null });
        origin.homes -= moving;
        const name = shireInfo(origin.id).name;
        const headline = choose(state.turn + origin.record.length, [
          `Families cross the border from ${name}`, `Hunger empties homes in ${name}`,
          `${name} loses ${gone}`, `The road out of ${name}`,
        ]);
        addEntry(state, 'people', headline, detail, origin.id);
      }
      continue;
    }
    const crowded = origin.homes >= householdCapacity(origin) * 0.9;
    const moving = Math.min(origin.homes - 20, householdCapacity(destination) - destination.homes,
      Math.ceil(origin.report.shortage / (crowded ? 3 : 5)), crowded ? Math.ceil(origin.homes / 12) : 4);
    origin.homes -= moving;
    destination.homes += moving;
    const from = shireInfo(origin.id).name;
    const to = shireInfo(destination.id).name;
    const move = movingAccount(state, origin, from, to, moving);
    departures.add(origin.id);
    remember(state, origin, 'lost', move, { households: moving, to: destination.id });
    remember(state, destination, 'received', move, { households: moving, from: origin.id, shortage: origin.report.shortage });
    const headline = choose(state.turn + moving, [
      `${to} finds room for its neighbors`, `Households leave ${from}`, `New arrivals at ${to}`, `From ${from} to ${to} in search of bread`,
    ]);
    addEntry(state, 'people', headline, move, origin.id);
  }
  return departures;
}

function activeIssue(state, shire, kind) {
  if (kind === 'grain') return shire.report.shortage >= 4 && shire.grain < needs(shire) / 2;
  if (shire.tollFranchiseUntil > state.turn) return false;
  return shire.friction >= 7 && (shire.report.bought > 0 || roadToll(shire, state.turn) > 0 || shire.report.shortage === 0);
}

function reviewCharter(state, shire) {
  // The six-season charter has one midterm hearing, on its third harvest.
  if (shire.tollFranchiseUntil !== state.turn + TOLL_SEASONS / 2) return;
  const nearby = [shire, ...shireInfo(shire.id).neighbors.map((id) => getShire(state, id))];
  const claimant = nearby.sort((a, b) => b.report.shortage - a.report.shortage)[0];
  if (!claimant.report.shortage) return;
  const holder = shireInfo(shire.id).name;
  const witness = claimant.id === shire.id ? `We finished ${claimant.report.shortage} grain short`
    : `Our neighbors at ${shireInfo(claimant.id).name} finished ${claimant.report.shortage} grain short`;
  const cause = `${witness} while the toll stood at ${holder}. Lift the toll on our grain road before the next harvest.`;
  state.petitions.push({ id: `${shire.id}-appeal-${state.turn}`, shire: shire.id, kind: 'appeal', opened: state.turn, cause });
  addEntry(state, 'petition', `Traders appeal the ${holder} charter`, cause, shire.id);
}

const reeveTitle = id => {
  const { reeve, name } = shireInfo(id);
  return `Reeve ${reeve} of ${name}`;
};

export function neighborVerdict(shire, neighbor, before = Infinity) {
  return shire.record?.findLast(e => e.kind === 'judgment' && e.neighbor === neighbor && e.turn < before);
}

function openDispute(state, previous) {
  if (state.petitions.some(p => p.other)) return;
  const roadCaseResting = recentCase('roadClaim', 12);
  for (const holder of state.shires) {
    const claim = holder.record?.findLast(e => e.kind === 'response' && !e.disputed && state.turn - e.turn <= 6 &&
      e.turn < state.turn && ['delegated', 'unheard'].includes(e.answer) && ['requisition', 'fairDue'].includes(holder.record[e.source]?.kind));
    if (claim) {
      const taking = holder.record[claim.source];
      const recipient = getShire(state, taking.to);
      if (recipient.report.harvest > 0 && outstandingGrain(holder.record, claim.source) > 0 &&
          !state.petitions.some(p => p.shire === holder.id && p.source === claim.source && p.kind === 'compensation')) {
        const cause = `In ${when(taking.turn)} ${hearingEvidence(taking) ?? 'we supplied grain for the other shire'}. Our claim for payment ${claim.answer === 'delegated' ? 'was left to us' : 'went unheard'}. Order ${shireInfo(recipient.id).name} to repay us.`;
        claim.disputed = true;
        file('repayment', holder, recipient, cause, { reply: 'We ask to keep this harvest to feed our own households.', debt: claim.source, amount: outstandingGrain(holder.record, claim.source), ...(taking.kind === 'fairDue' ? { title: 'Repayment of abbey fair dues' } : {}) });
        return;
      }
    }
    const charter = holder.record?.findLast(e => e.kind === 'uphold');
    if (roadCaseResting) continue;
    if (!charter || charter.disputed || holder.tollFranchiseUntil !== charter.turn + TOLL_SEASONS ||
        holder.tollFranchiseUntil <= state.turn + 1) continue;
    for (const id of shireInfo(holder.id).neighbors) {
      const trader = getShire(state, id);
      const buyer = [holder, trader].find(s => s.report.tollLosses?.some(loss =>
        loss.holder === holder.id && loss.seller === (s === holder ? trader.id : holder.id) && loss.blocked >= 3) && s.grain < needs(s) / 2);
      if (!buyer || recentlyJudged(trader, holder.id)) continue;
      const seller = buyer === holder ? trader : holder;
      const loss = buyer.report.tollLosses.find(e => e.holder === holder.id && e.seller === seller.id);
      const shipped = buyer.report.partners.find(p => p.id === seller.id)?.grain ?? 0;
      const grain = shipped ? `${shipped} grain passed between us` : 'no grain passed between us';
      const cause = `We share a grain road with ${shireInfo(holder.id).name}. This ${seasonOf(state.turn)} ${grain}, and the charter toll kept ${loss.blocked} grain off that road. Give our carriers free passage.`;
      charter.disputed = true;
      file('roadClaim', trader, holder, cause, { until: holder.tollFranchiseUntil, reply: `We hold the toll by the charter you granted in ${when(charter.turn)}. Honor its term.` });
      return;
    }
  }

  if (!recentCase('migration', 12)) {
    for (const host of state.shires) {
      const bill = host.record?.findLast(e => e.kind === 'boarding' && !e.disputed && state.turn - e.turn <= 4 &&
        !recentlyJudged(host, e.from));
      if (!bill) continue;
      const origin = getShire(state, bill.from);
      const cause = `We fed the newcomers from ${shireInfo(origin.id).name} with ${bill.amount} grain from our stores. Order their home shire to share the cost with us.`;
      bill.disputed = true;
      file('migration', host, origin, cause, { amount: bill.amount, reply: `Our shortfall of ${bill.shortage} grain sent those households away. Let us keep the next harvest.` });
      return;
    }
  }
  if (recentCase('shipment', 6)) return;
  for (const buyer of state.shires) {
    if (buyer.report.shortage < 3) continue;
    const lastShipmentCase = buyer.record?.findLast(e => e.kind === 'judgment' && e.hearing.startsWith('shipment-'));
    if (lastShipmentCase && state.turn - lastShipmentCase.turn < 12) continue;
    const earlier = getShire(previous, buyer.id).report?.partners ?? [];
    for (const prior of earlier) {
      const seller = getShire(state, prior.id);
      const now = buyer.report.partners.find(p => p.id === seller.id)?.grain ?? 0;
      const drop = prior.grain - now;
      if (prior.grain < 3 || drop < 3 || now > prior.grain / 2 || recentlyJudged(buyer, seller.id) ||
          inForce(state.embargoes?.[routeKey(buyer.id, seller.id)], state.turn)) continue;
      const cause = `We received ${prior.grain} grain from ${shireInfo(seller.id).name} in ${when(previous.turn)}, but ${now ? 'only ' + now : 'none'} in ${when(state.turn)}. Our households still lack ${buyer.report.shortage} grain.`;
      const reply = `We gathered ${seller.report.harvest} grain and our households need ${seller.report.demand}. Leave the next shipment in our hands.`;
      const reserve = buyer.homes >= householdCapacity(buyer) * 0.9 && state.legitimacy >= HIGH_AUTHORITY ?
        Math.ceil(buyer.homes / 12) : 0;
      const demand = reserve ? `Give us first claim on the next load and set aside up to ${reserve} grain against another lean season.` : 'Give us first claim on the next load of grain.';
      file('shipment', buyer, seller, cause + ' ' + demand, { amount: Math.min(drop, buyer.report.shortage + reserve), reserve, reply });
      return;
    }
  }

  function recentCase(kind, seasons) {
    return state.shires.some(s => s.record?.some(e => e.turn > state.turn - seasons &&
      e.kind === 'judgment' && e.hearing.startsWith(kind + '-')));
  }

  function recentlyJudged(party, other) {
    const last = neighborVerdict(party, other);
    return last && state.turn - last.turn < 16;
  }

  function file(kind, claimant, respondent, cause, facts) {
    const title = { repayment: 'Repayment of requisitioned grain', roadClaim: 'Passage under a toll charter',
      migration: 'Provisions for arriving households', shipment: 'A short shipment of grain' }[kind];
    state.petitions.push({ id: `${kind}-${state.turn}`, kind, title, opened: state.turn,
      shire: claimant.id, other: respondent.id, cause, ...facts });
    addEntry(state, 'petition', facts.title ?? title, cause, claimant.id);
  }
}

export function benchDocket(state) {
  const hearings = new Set();
  for (const shire of state.shires) {
    if (!willingAtBench(state, shire)) continue;
    for (const e of shire.record ?? []) {
      if (e.kind === 'judgment' && e.outcome === 'settle' && state.turn - e.turn < 8 &&
          willingAtBench(state, getShire(state, e.neighbor))) hearings.add(e.hearing);
    }
  }
  for (const p of state.petitions) {
    if (p.other && willingAtBench(state, getShire(state, p.shire)) && willingAtBench(state, getShire(state, p.other))) hearings.add(p.id);
  }
  return hearings.size;
}

function acceptsBench(state, ...parties) {
  return inService(getShire(state, 'kingsbridge'), 'court') && parties.every(s => willingAtBench(state, s));
}

function willingAtBench(state, shire) {
  return !shire.claimant || (state.legitimacy >= LOW_AUTHORITY && claimantHistory(shire)?.kind === 'justice');
}

function keepsCircuitAtBench(state, petition) {
  if (petition.kind === 'repayment') return true;
  return [petition.shire, petition.other].some(id => getShire(state, id).record?.some(e =>
    e.kind === 'judgment' && e.outcome === 'settle' && e.hearing !== petition.id && state.turn - e.turn < 4));
}

function disputeDetails(state, p) {
  const claimant = getShire(state, p.shire);
  const respondent = getShire(state, p.other);
  const old = [neighborVerdict(claimant, p.other, state.turn), neighborVerdict(respondent, p.shire, state.turn)];
  const loser = old.findIndex(e => e?.outcome === 'lost');
  const reactions = [claimant, respondent].flatMap(s => ['visit', 'keeper'].map(action =>
    s.record?.findLast(e => e.kind === 'royalResponse' && e.action === action && e.until >= state.turn))).filter(Boolean);
  const court = acceptsBench(state, claimant, respondent);
  const mediationFee = loser >= 0 ? 12 : 6;
  const saving = court ? mediationFee : 0;
  const fee = Math.max(0, mediationFee - saving + reactions.reduce((sum, e) => sum + e.surcharge, 0));
  const terms = loser < 0 ? 'The ordinary mediation fee is 6 silver.' :
    `${reeveTitle(loser === 0 ? p.shire : p.other)} cites the loss of ${dateLabel(old[loser].turn)} and insists on Crown-funded mediation at the higher fee.`;
  const awards = {
    migration: [
      `Reimburse the host up to ${p.amount} grain from the origin shire’s next harvest and stores.`,
      'Let the origin keep its grain. The host bears the full cost.',
      `Share the cost. Send the host up to ${Math.ceil(p.amount / 2)} grain next harvest.`,
    ],
    shipment: [
      `Give the buyer first claim on up to ${p.amount} surplus grain next harvest, within road capacity.`,
      'Keep the supplier’s reserve and let ordinary trade decide next season’s shipments.',
      `Reserve up to ${Math.ceil(p.amount / 2)} surplus grain for the buyer next harvest within road capacity.`,
    ],
    repayment: [
      `Return up to ${p.amount} grain from the recipient’s stores and next harvest.`,
      'Release the recipient from repayment so its households keep the grain.',
      `Return up to ${Math.ceil(p.amount / 2)} grain next harvest.`,
    ],
    roadClaim: [
      'Waive the charter toll on this road next season through the end of its term.',
      'Preserve the full toll on this road.',
      `Cut this road’s charter toll from ${FRANCHISE_TOLL} to ${Math.floor(FRANCHISE_TOLL / 2)} next season through the end of its term.`,
    ],
  };
  const [favorClaimant, favorRespondent, compromise] = awards[p.kind];
  const options = [
    { id: 'claimant', name: `Find for ${shireInfo(p.shire).name}`, icon: 'scale', text: favorClaimant },
    { id: 'respondent', name: `Find for ${shireInfo(p.other).name}`, icon: 'landmark', text: favorRespondent },
    { id: 'settle', bench: court, name: 'Broker a settlement', icon: 'hand-coins', cost: fee, text: [compromise, terms, ...(court ? [`Kingsbridge’s courthouse covers up to ${saving} silver.${keepsCircuitAtBench(state, p) ? " The circuit will sit here for four seasons." : ""}`] : []), ...reactions.map(e => e.detail)].join(' ') },
    { id: 'decline', name: 'Leave it to both shires', icon: 'minus', text: `Lose ${DELEGATION_COST} legitimacy. Both reeves record the delegation.` },
  ];
  const remaining = PETITION_SEASONS + p.opened - state.turn;
  return { title: p.title, subject: 'Dispute between shires', icon: 'scale', options,
    hearing: `Hearing closes in ${remaining} ${remaining === 1 ? 'season' : 'seasons'}. An unanswered dispute costs ${UNHEARD_COST} legitimacy. A judgment eases friction for the winner and raises it for the loser next season. Settlement eases friction for both.${state.legitimacy < LOW_AUTHORITY ? ' An aggrieved reeve may refuse to enforce the order.' : ''}` };
}

function judgeDispute(state, p, ruling) {
  const claimant = getShire(state, p.shire);
  const respondent = getShire(state, p.other);
  const bench = ruling === 'settle' && acceptsBench(state, claimant, respondent);
  const detail = judgment(p, ruling, shireInfo(p.shire).name, shireInfo(p.other).name, bench);
  const decision = { claimant: shireInfo(p.shire).name + ' prevailed', respondent: shireInfo(p.other).name + ' prevailed',
    settle: bench ? 'Settlement at the Kingsbridge bench' : 'Settlement brokered', decline: 'Delegated', unheard: 'Left unheard', withdrawn: 'Charter ended' }[ruling];
  for (const [party, other, side] of [[claimant, respondent, 'claimant'], [respondent, claimant, 'respondent']]) {
    const outcome = ['claimant', 'respondent'].includes(ruling) ? (ruling === side ? 'won' : 'lost') : ruling;
    const verdict = {
      won: 'the Crown found for us', lost: 'the Crown found against us', settle: bench ? 'we settled at the Kingsbridge bench' : 'we came to terms',
      decline: 'the Crown sent us home to settle it ourselves', unheard: 'we went home without a hearing', withdrawn: 'the charter ran out before we could be heard',
    }[outcome];
    const memory = `${voice(party, 'hearing', state.turn)} in ${when(state.turn)} over ${disputeSubject(p.kind)} with ${shireInfo(other.id).name}, and ${verdict}.`;
    remember(state, party, 'judgment', memory, { neighbor: other.id, outcome, hearing: p.id, ...(bench && { bench }) });
  }
  if (bench) {
    state.lastBenchSession = state.turn;
    if (keepsCircuitAtBench(state, p)) state.benchCircuitUntil = state.turn + 4;

  }
  if (ruling === 'claimant' || ruling === 'settle') {
    const debt = p.kind === 'repayment' ? p.debt ?? citedTaking(claimant, p.other, p.cause) : undefined;
    (state.pendingJudgments ??= []).push({ kind: p.kind, hearing: p.id, from: p.other, to: p.shire, until: p.until, ...(debt != null && { debt }),
      amount: ruling === 'settle' ? Math.ceil((p.amount ?? FRANCHISE_TOLL) / 2) : p.amount ?? FRANCHISE_TOLL });
  }
  addEntry(state, 'ruling', `${p.title} — ${decision}`, detail, p.shire);
}

function grievance(shire) {
  return shire.record?.findLast(e => grievanceKind(e));
}

function authoritySetbacks(state, shortages) {
  const setbacks = [];
  if (shortages.some(s => s.report.shortage >= 4)) setbacks.push('serious grain shortages');
  for (const shire of state.shires) {
    if (shire.report.weatherLoss >= 12 && shire.grain < needs(shire)) setbacks.push('a damaged harvest and thin stores in ' + shireInfo(shire.id).name);
  }
  if (state.legitimacy >= 90 && state.shires.filter(s => s.grain < needs(s) / 2).length >= 3) setbacks.push('thin reserves in at least three shires');
  if (state.petitions.some(p => p.other && p.opened < state.turn)) setbacks.push('a waiting dispute between shires');
  if (inForce(state.lastRoadFailure?.until, state.turn)) setbacks.push('road failure');
  if (state.shires.some(s => s.record?.some(e => e.turn === state.turn && e.kind === 'failure'))) setbacks.push('works falling out of service');
  return setbacks;
}

// Several reports describe incidents already in this season’s chronicle. Only
// add news the court can put a name to, using the actual harvest or hearing.
function reportToCourt(state, shortages, departures) {
  const dispute = state.petitions.find(p => p.other && p.opened < state.turn);
  if (dispute && state.turn === dispute.opened + 1) {
    addEntry(state, 'ruling', 'Two reeves await judgment',
      `${shireInfo(dispute.shire).name} and ${shireInfo(dispute.other).name} are still waiting to be heard over ${disputeSubject(dispute.kind)}.`, dispute.shire);
  }
  const thin = state.shires.filter(s => s.grain < needs(s) / 2);
  if (shortages.length) {
    // The worst shortfall and each departure already have their own account.
    const worst = shortages.reduce((a, b) => a.report.shortage >= b.report.shortage ? a : b);
    const others = shortages.filter(s => s !== worst && !departures.has(s.id));
    if (others.length) {
      const shire = others.reduce((a, b) => a.report.shortage >= b.report.shortage ? a : b);
      addEntry(state, 'people', `The reeve brings word from ${shireInfo(shire.id).name}`,
        shortageAccount(state, shire, shireInfo(shire.id).name), shire.id);
    }
  } else if (thin.length) {
    const shire = thin.reduce((a, b) => a.grain / needs(a) < b.grain / needs(b) ? a : b);
    const name = shireInfo(shire.id).name;
    if (shire.report.weatherLoss || (state.legitimacy >= 90 && thin.length >= 3)) {
      const detail = shire.report.weatherLoss
        ? `The harvest at ${name} fed its households, but the weather took ${shire.report.weatherLoss} grain that might have gone into store.`
        : choose(state.turn + shire.grain, shire.grain ? [
          `${name} fed its households and put just ${shire.grain} grain by for the coming season.`,
          `With ${shire.grain} grain between ${name} and an empty store, the next crop must feed the shire.`,
          `Of all the grain brought in at ${name}, only ${shire.grain} remained after the families had eaten.`,
        ] : [
          `The households of ${name} ate the last of their grain this ${seasonOf(state.turn)}.`,
          `The store at ${name} stands empty after feeding the shire.`,
        ]);
      addEntry(state, 'people', `Little grain remains in ${name}`, detail, shire.id);
    }
  }
}

export function claimantRequest(state, shire) {
  if (!shire.claimant) return '';
  const history = claimantHistory(shire);
  const words = waitingWords(shire, history, state.legitimacy >= LOW_AUTHORITY, WORKS);
  const priority = history && shire.record.slice(history.start + 1).findLast(e => ['passedOver', 'rivalRemedy'].includes(e.kind));
  if (!priority?.beneficiary) return priority ? `${words} ${priority.detail}` : words;
  const other = shireInfo(priority.beneficiary).name;
  const wrong = priority.kind === 'passedOver' ? choose(shire.record.indexOf(priority) + history.start, [
    `Since you heard ${other} before us in ${when(priority.turn)}`,
    `For the families left waiting while you heard ${other}`,
    `Since you attended to ${other} in ${when(priority.turn)}`,
    `Now that the people of ${other} have had their hearing`,
  ]) : `Since you answered ${other} at our expense in ${when(priority.turn)}`;
  return `${wrong}, ${words[0].toLowerCase() + words.slice(1)}`;
}

function crownAuthority(state) {
  const weak = state.legitimacy < LOW_AUTHORITY;
  state.weakSeasons = weak ? (state.weakSeasons ?? 0) + 1 : 0;
  const ready = [];
  for (const shire of state.shires) {
    const record = shire.record ?? [];
    if (!shire.claimant) {
      if (!weak) continue;
      const lastReturn = record.findLastIndex(e => e.kind === 'allegiance');
      const prior = record[lastReturn];
      const formerPledge = prior && record.slice(0, lastReturn).findLast(e => e.kind === 'allegiance');
      const previousKind = prior?.grievance ?? (formerPledge && grievanceKind(pledgeCause(shire, formerPledge)));
      const index = record.findLastIndex((event, i) => {
        if (i <= lastReturn) return false;
        const kind = grievanceKind(event);
        return kind && (kind === previousKind || state.weakSeasons >= 3) && !matchingAnswer(shire, event, i);
      });
      if (index < 0) continue;
      const cause = record[index];
      const kind = grievanceKind(cause);
      const repeated = kind === previousKind;
      const detail = `${cause.detail} In ${when(state.turn)} ${voice(shire, 'leave', state.turn)}${repeated ? ' because we have been wronged this way before' : ''}.`;
      shire.claimant = true;
      remember(state, shire, 'allegiance', detail, { side: 'claimant', cause: index, grievance: kind });
      addEntry(state, 'people', `${reeveTitle(shire.id)} backs the rival claimant`, detail, shire.id);
      continue;
    }
    const history = claimantHistory(shire);
    if (!history) continue;
    const { cause, kind } = history;
    const { answer, first } = reconciliation(shire, history);
    if (weak || !answer) {
      delete shire.answerSince;
      continue;
    }
    const delay = reconciliationDelay(shire, history);
    // Count quiet, authoritative harvests after an answer. A fresh injury restarts the wait.
    shire.answerSince = Math.max(shire.answerSince ?? state.turn, delay.latestWrong + 1);
    if (state.turn - shire.answerSince >= delay.ordinary + delay.priorities + delay.rivalry) ready.push({ shire, cause, answer, first, kind });
  }
  // The reeve whose remedy has held longest gets the next public hearing.
  ready.sort((a, b) => a.shire.answerSince - b.shire.answerSince || a.answer.turn - b.answer.turn);
  if (!ready.length) return;
  const { shire, cause, answer, first, kind } = ready[0];
  shire.claimant = false;
  shire.reconciledAt = state.turn;
  delete shire.answerSince;
  delete shire.remedyOfferedAt;
  const gained = Math.min(5, 100 - state.legitimacy);
  state.legitimacy += gained;
  const remedies = first === answer ? [answer] : [first, answer];
  const remedy = event => {
    if (event.kind === 'fairDue' && event.amount) return `Thorn Abbey’s grain fair kept ${event.amount} grain from our shipment`;
  if (event.kind === 'relief') return event.amount ? `you bought ${event.amount} grain for us and set seed aside` : null;
    if (event.kind === 'completed' && WORKS[event.work]) return `we finished the ${WORKS[event.work].name.toLowerCase()}`;
    return null;
  };
  const deeds = remedies.map(remedy);
  const pledge = voice(shire, 'back', state.turn);
  const answerWords = deeds.every(Boolean)
    ? `Since then ${deeds.join(' and ')}. ${upper(pledge)}.`
    : `${remedies.map(e => e.detail).join(' ')} ${upper(pledge)}.`;
  const detail = `${cause.detail} ${answerWords}`;
  remember(state, shire, 'allegiance', detail, { side: 'crown', grievance: kind, cause: shire.record.indexOf(cause), answer: shire.record.indexOf(answer) });
  addEntry(state, 'people', `${reeveTitle(shire.id)} returns to the Crown`, detail, shire.id);
}

function strainedRoads(state) {
  const strained = state.shires.filter(s => s.homes >= householdCapacity(s) * 0.9 && s.grain < needs(s));
  state.roadStrain = strained.length >= 3 ? (state.roadStrain ?? 0) + 1 : 0;
  if (state.roadStrain < 4 || state.lastRoadFailure?.until >= state.turn) return;
  state.roadStrain = 0;
  const accounts = [];
  for (const s of state.shires) {
    const market = inService(s, 'market');
    const stocked = s.grain >= needs(s);
    const hostile = s.claimant || s.friction >= 6;
    s.roadLoss = Math.max(0, 3 - (market ? 2 : 0) - (stocked ? 1 : 0) + (hostile ? 1 : 0));
    if (s.roadLoss) accounts.push(shireInfo(s.id).name);
  }
  const affected = new Intl.ListFormat('en').format(accounts);
  const detail = choose(state.turn + accounts.length + strained.length, [
    `The ruts grew so deep that even a sound cart had to carry less grain to ${affected}.`,
    `Carts serving ${affected} must travel with lighter loads until the worn roads recover.`,
    `By ${when(state.turn)} the grain carts had worn deep ruts on the roads serving ${affected}.`,
    `Carriers had to lighten their loads this ${seasonOf(state.turn)} on the rutted roads of ${affected}.`,
  ]);
  const roads = state.shires.filter(s => s.roadTo && inService(s, 'road')).map(s =>
    `The royal road from ${shireInfo(s.id).name} to ${shireInfo(s.roadTo).name} still takes a full load.`);
  const account = [detail, ...roads].join(' ');
  state.lastRoadFailure = { turn: state.turn, until: state.turn + 2, detail: account };
  addEntry(state, 'trade', 'Grain carts break the realm’s roads', account);
}

function citedTaking(creditor, debtor, account) {
  const index = creditor.record?.findLastIndex(e => ['requisition', 'fairDue'].includes(e.kind) &&
    e.to === debtor && (account?.includes(dateLabel(e.turn)) || account?.includes(when(e.turn))) && account.includes(e.detail));
  return index >= 0 ? index : undefined;
}

function carryOutJudgments(state) {
  for (const order of state.pendingJudgments ?? []) {
    const from = getShire(state, order.from);
    const to = getShire(state, order.to);
    if (order.kind === 'repayment' || order.kind === 'migration') {
      let debt = order.debt;
      if (order.kind === 'repayment' && debt == null) {
        const verdict = to.record?.findLast(e => e.kind === 'judgment' && e.turn === state.turn - 1 &&
          e.neighbor === from.id && e.hearing?.startsWith('repayment-'));
        debt = citedTaking(to, from.id, verdict?.detail);
      }
      const due = debt == null ? order.amount : outstandingGrain(to.record, debt);
      const amount = Math.min(from.grain, order.amount, due);
      from.grain -= amount;
      to.grain += amount;
      from.report.repaid = (from.report.repaid ?? 0) + amount;
      to.report.recovered = (to.report.recovered ?? 0) + amount;
      if (order.kind === 'repayment' && amount && debt != null) {
        remember(state, to, 'repayment', `${reeveTitle(from.id)} returned ${amount} grain under the Crown’s repayment order.`, { source: debt, amount, hearing: order.hearing });
        const payer = from.claimant && claimantHistory(from);
        if (payer && activeClaim(to)?.kind === 'debt') {
          recordRivalRemedy(state, from, to.id, order.hearing, from.record.slice(payer.start + 1));
        }
      }
      const title = order.kind === 'migration' ? 'The shires share the cost of provisions' : 'Grain repayment falls due';
      addEntry(state, 'ruling', title, amount ? `${reeveTitle(from.id)} delivers ${amount} grain to ${reeveTitle(to.id)} under the court’s order.` : `The stores at ${shireInfo(from.id).name} could not meet the judgment for ${shireInfo(to.id).name}.`, to.id);
    } else if (order.kind === 'roadClaim' && order.until === from.tollFranchiseUntil && order.until >= state.turn) {
      (from.roadAllowances ??= {})[to.id] = order.amount;
      addEntry(state, 'trade', 'The court’s road terms take effect',
        `${reeveTitle(to.id)} secures a reduction of ${order.amount} in the toll on the road to ${shireInfo(from.id).name}.`, to.id);
    }
  }
}

function updatePetitions(state, previous) {
  let hearingCost = 0;
  state.petitions = state.petitions.filter((petition) => {
    if (petition.kind === 'roadClaim' && (getShire(state, petition.other).tollFranchiseUntil !== petition.until || state.turn >= petition.until)) {
      judgeDispute(state, petition, 'withdrawn');
      return false;
    }
    if (state.turn - petition.opened < PETITION_SEASONS) return true;
    const shire = getShire(state, petition.shire);
    if (petition.kind === 'land') {
      shire.landPressure = 0;
      shire.friction = clamp(shire.friction + 3, 0, 12);
      const cause = `In ${when(state.turn)} the families of ${shireInfo(shire.id).name} left court without new plots.`;
      remember(state, shire, 'land', cause, { result: 'no ruling' });
      addEntry(state, 'petition', 'Households leave the land hearing unheard', cause, shire.id);
      hearingCost += UNHEARD_COST;
      return false;
    }
    if (petition.other) {
      judgeDispute(state, petition, 'unheard');
      hearingCost += UNHEARD_COST;
      return false;
    }
    if (petition.source != null) {
      const settled = petition.kind === 'granary' && granaryProvided(shire);
      const cost = settled ? DELEGATION_COST : UNHEARD_COST;
      hearingCost += cost;
      answerReeve(state, shire, petition, settled ? 'settled locally' : 'unheard');
      return false;
    }
    if (petition.kind === 'appeal') {
      remember(state, shire, 'charter', `We paid the charter toll to the end of its term because our appeal went unheard in ${when(state.turn)}.`, { unheard: true });
      hearingCost += DELEGATION_COST;
      addEntry(state, 'petition', `The ${shireInfo(shire.id).name} charter expires`,
        `The traders of ${shireInfo(shire.id).name} paid the toll to the end of its term without a hearing.`, shire.id);
      return false;
    }
    if (activeIssue(state, shire, petition.kind)) {
      hearingCost += UNHEARD_COST;
      shire.cooldowns[petition.kind] = state.turn + 3;
      const issue = petition.kind === 'grain' ? 'grain shortage' : 'toll dispute';
      const cost = petition.kind === 'grain' ? `we still lacked ${shire.report.shortage} grain` : 'our carriers still had no agreement on the toll';
      remember(state, shire, 'refused', `In ${when(state.turn)} our ${issue} went unheard at court and ${cost}.`, { request: petition.kind });
      addEntry(state, 'petition', `${shireInfo(shire.id).name} leaves court unheard`,
        `The court closed in ${when(state.turn)} with the ${issue} in ${shireInfo(shire.id).name} still unsettled.`, shire.id);
      return false;
    }
    hearingCost += DELEGATION_COST;
    shire.cooldowns[petition.kind] = state.turn + 2;
    const settlement = petition.kind === 'grain' ? 'fed its households' : 'settled its tolls';
    addEntry(state, 'petition', `${shireInfo(shire.id).name} withdraws its petition`,
      `${shireInfo(shire.id).name} ${settlement} in ${when(state.turn)} before the Crown ruled.`, shire.id);
    return false;
  });
  for (const shire of state.shires) {
    openReeveHearing(state, shire);
    reviewCharter(state, shire);
    for (const kind of ['grain', 'toll']) {
      if (!activeIssue(state, shire, kind) || state.turn < (shire.cooldowns[kind] ?? 0)
        || state.petitions.some((petition) => petition.shire === shire.id && petition.kind === kind)) continue;
      const name = shireInfo(shire.id).name;
      const cause = kind === 'grain'
        ? grainPlea(state, shire, getShire(previous, shire.id).report, shire.homes >= householdCapacity(shire) * 0.9)
        : `Our carriers in ${name} are at odds with the neighbors this ${seasonOf(state.turn)}, so ${voice(shire, 'toll', state.turn)}.`;
      state.petitions.push({ id: `${shire.id}-${kind}-${state.turn}`, shire: shire.id, kind, opened: state.turn, cause });
      const headline = kind === 'grain' ? choose(state.turn + shire.homes + shire.report.shortage, [
        `${name} asks for grain`, `Bread for ${name}`, `A shortage brings ${shireInfo(shire.id).reeve} to court`,
        `The last of ${name}’s stores`, `A grain plea from the ${seasonOf(state.turn)} court`,
      ]) : choose(state.turn + shire.homes, [`${name} disputes its tolls`, `The carriers of ${name} ask for passage`, `Tolls bring ${name} to court`]);
      addEntry(state, 'petition', headline, cause, shire.id);
    }
  }
  pressForLand(state);
  openDispute(state, previous);
  return hearingCost;
}

export function advanceSeason(previous, { weather } = {}) {
  const state = structuredClone(previous);
  const legitimacyBefore = state.legitimacy;
  state.routes ??= {};
  state.embargoes ??= {};
  state.turn++;
  state.policy = state.nextPolicy;
  // Survey once per shire, independently of the weather draw sequence.
  for (const [index, shire] of state.shires.entries()) {
    if (shire.fertilePlots != null) continue;
    const info = shireInfo(shire.id);
    const survey = (Math.imul(state.seed ^ (index * 7919), 2654435761) >>> 0) / 4294967296;
    shire.fertilePlots = Math.floor(info.yield * (0.25 + 0.65 * survey));
  }
  const climates = WEATHER_BY_SEASON[state.turn % 4];
  const drawnWeather = climates[Math.floor(draw(state) * climates.length)];
  state.weather = climates.includes(weather) ? weather : drawnWeather;
  for (const shire of state.shires) receiveInitiative(state, shire);
  for (const shire of state.shires) {
    for (const response of (shire.record ?? []).filter(e => e.kind === 'response' && e.turn === state.turn - 1)) {
      const change = ['granted', 'answered with relief'].includes(response.answer) ? -2 : response.answer === 'settled locally' ? 0 : 2;
      shire.friction = clamp(shire.friction + change, 0, 12);
      if (change) {
        const reeve = shireInfo(shire.id).reeve;
        const headline = change < 0 ? `Reeve ${reeve} helps settle disputes` : choose(state.turn + (response.source ?? 0), [
          `Reeve ${reeve} voices a grievance`, `${reeve} brings home word of the ruling`, `A hearing leaves ${shireInfo(shire.id).name} aggrieved`,
        ]);
        addEntry(state, 'people', headline, change < 0 ? response.detail : grievanceAccount(shire, response), shire.id);
      }
    }
    for (const verdict of (shire.record ?? []).filter(e => e.kind === 'judgment' && e.turn === state.turn - 1)) {
      const change = verdict.outcome === 'lost' ? 2 : ['won', 'settle'].includes(verdict.outcome) ? -2 : 0;
      shire.friction = clamp(shire.friction + change, 0, 12);
    }
    if (shire.tollFranchiseUntil === state.turn) remember(state, shire, 'charter', `The toll charter at ${shireInfo(shire.id).name} ran out in ${when(state.turn)}.`);
    ageWorks(state, shire);
    const crop = describeHarvest(state, shire);
    shire.report = { opening: shire.grain, ...crop, bought: 0, sent: 0, eaten: 0, loss: 0, shortage: 0, silver: 0, partners: [] };
    shire.grain += crop.harvest;
  }
  if (state.legitimacy < LOW_AUTHORITY && state.pendingJudgments) {
    state.pendingJudgments = state.pendingJudgments.filter(order => {
      const reeve = getShire(state, order.from);
      if (!reeve.claimant && !(reeve.friction >= 6 && grievance(reeve))) return true;
      const detail = `${reeveTitle(reeve.id)} refuses the court’s order on ${{ repayment: 'repayment', migration: 'the newcomers’ board', shipment: 'the grain shipment', roadClaim: 'the charter toll' }[order.kind]} for ${shireInfo(order.to).name}.`;
      remember(state, reeve, 'disobedience', detail);
      addEntry(state, 'ruling', 'A reeve refuses the Crown’s order', detail, reeve.id);
      return false;
    });
  }
  const beforeJudgments = state.legitimacy;
  carryOutJudgments(state);
  const repaymentCost = beforeJudgments - state.legitimacy;
  settleTrade(state);
  for (const shire of state.shires) {
    finishSeason(state, shire);
    const threshold = Math.ceil(shire.report.demand / 3);
    const last = getShire(previous, shire.id).report;
    if (shire.report.shortage >= threshold && !(last && last.shortage >= Math.ceil(last.demand / 3))) {
      remember(state, shire, 'famine', choose(state.turn + shire.record.length, [
        `We went ${shire.report.shortage} short in ${when(state.turn)}, even after sharing the stores among ${homeOf(shire)}.`,
        `In ${when(state.turn)} there was no more grain to divide, though we still lacked ${shire.report.shortage}.`,
        `I could account for every sack in ${shireInfo(shire.id).name} that ${seasonOf(state.turn)}. It would have taken another ${shire.report.shortage} grain to feed us all.`,
        `Our harvest ${shire.report.bought ? 'and the grain our neighbors sent' : 'and stores'} left ${homeOf(shire)} ${shire.report.shortage} grain short.`,
        `We lacked ${shire.report.shortage} grain for ${homeOf(shire)} when hunger came in ${when(state.turn)}.`,
      ]));
    }
  }
  for (const shire of state.shires) completeWorks(state, shire);
  dampStores(state);
  strainedRoads(state);
  const departures = migrate(state);
  const hearingCost = updatePetitions(state, previous);
  const shortages = state.shires.filter((shire) => shire.report.shortage > 0);
  const tax = state.shires.reduce((sum, shire) => sum + shire.report.silver, 0);
  const imported = state.shires.reduce((sum, shire) => sum + shire.report.bought, 0);
  const seatedCircuit = inForce(state.benchCircuitUntil, state.turn) && inService(getShire(state, 'kingsbridge'), 'court');
  const circuitBudget = seatedCircuit ? 0 : 18;
  const upkeep = Math.min(state.silver, circuitBudget);
  const circuitSaving = Math.min(state.silver, 18) - upkeep;
  state.silver -= upkeep;
  const highAuthority = state.legitimacy >= HIGH_AUTHORITY;
  const harvestGain = shortages.length ? Math.max(-2, 1 - shortages.length) : highAuthority ? 1 : 2;
  const setbacks = highAuthority ? authoritySetbacks(state, shortages) : [];
  if (setbacks.length) reportToCourt(state, shortages, departures);
  const helpful = state.helpfulRuling === state.turn - 1 && !hearingCost;
  const contested = state.shires.some(s => s.claimant);
  const authority = { harvest: contested ? Math.min(harvestGain, 0) : harvestGain,
    helpful: contested && helpful ? 3 : 0, hearingCost, repaymentCost, setbacks };
  state.legitimacy = clamp(state.legitimacy + authority.harvest + authority.helpful - hearingCost - setbacks.length, 0, 100);
  const beforeReturn = state.legitimacy;
  crownAuthority(state);
  authority.returns = state.legitimacy - beforeReturn;

  for (const [route, until] of Object.entries(state.embargoes)) {
    if (until > state.turn) continue;
    delete state.embargoes[route];
    const [first, second] = route.split('-').map(shireInfo);
    addEntry(state, 'trade', `The ${first.name}–${second.name} road reopens`, `In ${when(state.turn)} grain carts could travel again between ${first.name} and ${second.name}.`, first.id);
  }
  const largestShipment = state.shires.flatMap((shire) => shire.report.partners.map((partner) => ({ ...partner, buyer: shire.id })))
    .sort((a, b) => b.grain - a.grain)[0];
  if (largestShipment?.grain >= 10) {
    const buyer = shireInfo(largestShipment.buyer);
    const report = getShire(state, buyer.id).report;
    const headline = choose(state.turn + report.bought, [
      `${largestShipment.name} sends grain to ${buyer.name}`, `Grain carts arrive in ${buyer.name}`,
      `Surplus grain leaves ${largestShipment.name}`, `A shipment on the ${largestShipment.name} road`,
    ]);
    addEntry(state, 'trade', headline,
      choose(state.turn + largestShipment.grain + report.harvest, [
        report.shortage ? `Even the ${largestShipment.grain} grain that came from ${largestShipment.name} fell short of what ${buyer.name} needed.` :
          `There was enough for every table in ${buyer.name} after ${largestShipment.name} sent ${largestShipment.grain} grain.`,
        `Merchants out of ${largestShipment.name} carried ${largestShipment.grain} grain to the households of ${buyer.name}.`,
        `${buyer.name} took delivery of ${largestShipment.grain} grain from ${largestShipment.name}’s surplus.`,
        `In ${when(state.turn)}, ${largestShipment.name} sent ${largestShipment.grain} grain to ${buyer.name}.`,
        `A load of ${largestShipment.grain} grain reached ${buyer.name} from ${largestShipment.name} in ${when(state.turn)}.`,
        `${buyer.name} drew ${largestShipment.grain} grain from the stores at ${largestShipment.name} this ${seasonOf(state.turn)}.`,
      ]), buyer.id);
  }
  const hardest = shortages.sort((a, b) => b.report.shortage - a.report.shortage)[0];
  const worstCropLoss = [...state.shires].sort((a, b) => b.report.weatherLoss - a.report.weatherLoss)[0];
  if (worstCropLoss.report.weatherLoss >= 10 && worstCropLoss !== hardest) {
    const field = shireInfo(worstCropLoss.id).name;
    const damage = worstCropLoss.report.weatherLoss;
    const weather = { dry: 'dry spell', flood: 'flood', frost: 'frost' }[state.weather] ?? state.weather;
    addEntry(state, 'weather', `${weatherName(state.weather)} ${state.weather === 'dry' ? 'cut' : 'cuts'} ${shireInfo(worstCropLoss.id).name}’s harvest`,
      choose(Math.floor(state.turn / 4) + damage, [
        `The ${weather} cost ${field} ${damage} grain this ${seasonOf(state.turn)}.`,
        `The fields of ${field} yielded ${worstCropLoss.report.harvest} grain after the ${weather}.`,
        `In ${when(state.turn)} the ${weather} took ${damage} grain from the crop at ${field}.`,
        `${field} brought in its crop ${damage} grain lighter after the ${weather}.`,
      ]), worstCropLoss.id);
  }
  const newHouseholds = state.shires.reduce((sum, shire) => sum + shire.report.settled, 0);
  if (newHouseholds >= 4 && !largestShipment) {
    const settled = state.shires.filter(s => s.report.settled).map(s => ({ name: shireInfo(s.id).name, count: s.report.settled }));
    const headline = choose(state.turn + settled.length, [`${upper(households(newHouseholds))} establish new homes`, 'Land for new households', `Settlement spreads in ${seasonOf(state.turn)}`]);
    addEntry(state, 'people', headline, growthAccount(state, settled, newHouseholds));
  }
  if (hardest && !departures.has(hardest.id)) {
    const name = shireInfo(hardest.id).name;
    const headline = choose(state.turn + hardest.report.shortage, [
      `${name} falls short of grain`, `Empty bins at ${name}`, `Too little bread in ${name}`, `${name} counts the cost of a lean season`,
    ]);
    addEntry(state, 'weather', headline,
      shortageAccount(state, hardest, shireInfo(hardest.id).name, getShire(previous, hardest.id).report), hardest.id);
  } else if (!state.chronicle.some(e => e.turn === state.turn)) {
    addEntry(state, 'trade', `A quiet ${seasonOf(state.turn)}`, `In ${when(state.turn)} every shire had enough grain for its households.`);
  }
  const events = state.chronicle.filter((entry) => entry.turn === state.turn);
  state.summary = { tax, upkeep, circuitSaving, imported, shortages: shortages.length, authority, legitimacy: state.legitimacy - legitimacyBefore, events };
  return state;
}

export function gameStats(state) {
  return {
    silver: state.silver, legitimacy: state.legitimacy,
    grain: state.shires.reduce((sum, shire) => sum + shire.grain, 0),
    homes: state.shires.reduce((sum, shire) => sum + shire.homes, 0),
  };
}

export function shireStatus(shire) {
  if (shire.report?.shortage >= 4 || shire.grain < needs(shire) * 0.4 || shire.contentment < 35) return 'Strained';
  if (shire.grain >= needs(shire) && shire.contentment >= 60) return 'Thriving';
  return 'Steady';
}

const tollCharterOption = { id: 'uphold', name: 'Uphold the local toll', icon: 'landmark', text: `+12 silver now and +${FRANCHISE_REVENUE} each season · −${FRANCHISE_TOLL} grain capacity per road for ${TOLL_SEASONS} seasons · −4 contentment · A midterm grain shortage can bring a charter appeal` };

function petitionTerms(state, petition) {
  if (petition.other) return disputeDetails(state, petition);
  const shire = getShire(state, petition.shire);
  const name = shireInfo(shire.id).name;
  const remaining = Math.max(1, petition.opened + PETITION_SEASONS - state.turn);
  const hearing = `Hearing closes in ${remaining} ${remaining === 1 ? 'season' : 'seasons'}. Without a ruling, lose ${UNHEARD_COST} legitimacy if the issue persists or ${DELEGATION_COST} if it settles locally.`;
  if (petition.kind === 'land') {
    const plots = Math.min(petition.plots, remainingCommons(shire));
    const townPlots = Math.min(plots * 2, remainingCommons(shire));
    const farmland = count => {
      const existing = shire.extraPlots ?? 0;
      const workable = workedFarmland(shire, existing + count) - workedFarmland(shire, existing);
      const gain = weather => fieldCrop(shire, existing + count, 2, weather) - fieldCrop(shire, existing, 2, weather);
      const fodder = winterFodder(existing + count) - winterFodder(existing);
      const marginal = count - Math.min(count, Math.max(0, fertilePlots(shire) - existing));
      return `Open ${count} of ${remainingCommons(shire)} remaining plots (${goodCommons(shire)} good plots left). Realm stores hold ${state.shires.reduce((sum, s) => sum + s.grain, 0)} grain against ${state.shires.reduce((sum, s) => sum + needs(s), 0)} needed per season. ${marginal} have marginal soil. Today’s workforce can tend ${workable} more for +${gain('mild')} grain in a mild autumn, +${gain('flood')} in a flooded one. Drainage protects marginal fields in wet seasons. Winter fodder takes ${fodder} additional grain. At full settlement, new households need about ${needs({ homes: count })} grain each season.`;
    };
    return { title: `Common land for ${name}`, subject: 'Crowded shire', icon: 'users-round',
      hearing: `Hearing closes in ${remaining} seasons. Leaving it unheard costs ${UNHEARD_COST} legitimacy and raises local friction by 3.`,
      options: [
        { id: 'allot', name: 'Survey new plots', plots, disabled: !plots, cost: plots * 3, icon: 'coins', text: farmland(plots) },
        ...(petition.charter ? [{ id: 'town', name: 'Grant a town charter', plots: townPlots, disabled: !townPlots, cost: townPlots, icon: 'scroll-text', text: farmland(townPlots) + ' The town retains 1 silver of seasonal dues permanently.' }] : []),
        { id: 'decline', name: 'Keep the commons intact', icon: 'minus', text: 'Preserve the tax base and existing capacity. Lose 1 legitimacy.' },
      ] };
  }
  if (petition.kind === 'appeal') {
    const term = shire.tollFranchiseUntil - state.turn;
    return {
      title: `Appeal of the ${name} charter`, subject: 'Toll charter appeal', icon: 'scroll-text',
      hearing: `The charter ends in ${term} ${term === 1 ? 'season' : 'seasons'}. An unanswered appeal costs ${DELEGATION_COST} legitimacy when the toll expires.`,
      options: [
        { id: 'buyout', name: 'Buy out the charter', icon: 'coins', cost: CHARTER_BUYOUT,
          text: `Lift the toll now · Restore up to ${FRANCHISE_TOLL} grain capacity per road · Forgo ${term * FRANCHISE_REVENUE} silver in remaining payments` },
        { id: 'confirm', name: 'Confirm the remaining term', icon: 'landmark',
          text: `Keep the toll through ${dateLabel(shire.tollFranchiseUntil)} · Collect the remaining ${term * FRANCHISE_REVENUE} silver` },
      ],
    };
  }
  const delegate = { id: 'decline', name: 'Leave it to the shire', icon: 'minus', text: `−${DELEGATION_COST} legitimacy · Local trade continues` };
  if (petition.kind === 'toll' && petition.source != null) {
    const priorAnswers = shire.record.filter(e => e.kind === 'response' && e.turn < state.turn);
    const last = priorAnswers.findLast(e => ['arbitrate', 'charter'].includes(shire.record[e.source]?.kind))
      ?? priorAnswers.at(-1);
    const cooperative = last?.answer === 'granted';
    const terms = cooperative ? `After the grant of ${dateLabel(last.turn)}, the reeve offers half the arbiter’s fee.` : 'The Crown pays the arbiter’s fee.';
    return { title: `Safe passage in ${name}`, subject: `Reeve ${shireInfo(shire.id).reeve}`, icon: 'route', hearing,
      options: [{ id: 'arbitrate', name: 'Secure safe passage', icon: 'route', cost: cooperative ? 8 : 16,
        text: `${terms} Safe passage for ${SAFE_PASSAGE_SEASONS} seasons.` }, { ...tollCharterOption, name: 'Issue a toll charter instead' }, delegate] };
  }
  if (petition.source != null) {
    const granary = petition.kind === 'granary';
    const cost = granary ? WORKS.granary.cost : outstandingGrain(shire.record, petition.source);
    const disabled = granary && Boolean(shire.project || granaryProvided(shire));
    return {
      title: `${requestNames[petition.kind]} for ${name}`, subject: `Reeve ${shireInfo(shire.id).reeve}`, icon: granary ? 'wheat' : 'coins', hearing,
      options: [
        { id: 'grant', name: granary ? 'Commission the granary' : 'Pay compensation', cost, disabled,
          icon: granary ? 'wrench' : 'coins', text: disabled ? 'The works slot is occupied or a granary already stands.' :
            `${granary ? 'Begin construction' : 'Pay one silver per grain taken'} · The reeve helps ease friction next season` },
        ...(granary ? [{ id: 'relief', name: 'Send relief grain instead', cost: 24, icon: 'wheat',
          text: 'Deliver 22 grain and a four-season seed reserve. Keep the works slot free.' }] : []),
        { ...delegate, text: `−${DELEGATION_COST} legitimacy · The reeve raises the grievance next season` },
      ],
    };
  }
  if (petition.kind === 'grain') {
    const offers = shireInfo(shire.id).neighbors.map(id => {
      const donor = getShire(state, id);
      const pastClaim = donor.record?.findLast(e => e.kind === 'response' && e.turn < state.turn &&
        donor.record[e.source]?.kind === 'requisition');
      const verdict = neighborVerdict(donor, shire.id, state.turn);
      const redressed = pastClaim && verdict?.outcome === 'won' && verdict.turn > pastClaim.turn;
      const objects = !redressed && pastClaim && state.turn - pastClaim.turn <= 12 && ['delegated', 'unheard'].includes(pastClaim.answer);
      return { donor, pastClaim, objects, surplus: donor.grain - needs(donor) };
    }).sort((a, b) => b.surplus - a.surplus);
    const { donor, pastClaim, objects } = offers.find(offer => !offer.objects && offer.surplus > 0) ?? offers[0];
    const available = Math.max(0, donor.grain - needs(donor));
    const verdict = neighborVerdict(donor, shire.id, state.turn);
    const wary = verdict?.outcome === 'lost';
    const amount = Math.min(wary ? 9 : 18, available);
    const caution = wary ? ` Reeve ${shireInfo(donor.id).reeve} cites the loss to ${name} in ${dateLabel(verdict.turn)} and limits supply to 9 grain.` : '';
    const donorName = shireInfo(donor.id).name;
    return {
      hearing, title: `Grain for ${name}`, subject: 'Food relief', icon: 'wheat',
      options: [
        { id: 'relief', name: 'Buy relief grain', icon: 'coins', text: `+22 grain now · +4 each harvest for ${SEED_RESERVE_SEASONS} seasons · +8 contentment and ${state.shires.some(s => s.claimant) ? 'a helpful ruling toward restoring authority' : '+4 legitimacy'}`, cost: 24 },
        { id: 'requisition', name: 'Requisition from a neighbor', icon: 'arrow-right-left',
          text: objects ? `Reeve ${shireInfo(donor.id).reeve} objects. The compensation claim of ${dateLabel(pastClaim.turn)} was ${pastClaim.answer}.` : amount ? `Move ${amount} grain from ${donorName} · Their road closes for ${EMBARGO_SEASONS} seasons · −7 contentment there.${caution}` : 'Neighbors have no surplus to requisition.',
          donor: donor.id, amount, disabled: amount === 0 || Boolean(objects) },
        delegate,
      ],
    };
  }
  return {
    hearing, title: `The tolls of ${name}`, subject: 'Trade dispute', icon: 'scale',
    options: [
      { id: 'arbitrate', name: 'Send a royal arbiter', icon: 'scale', text: `Remove the toll · Up to +${SAFE_PASSAGE_CAPACITY} grain per road for ${SAFE_PASSAGE_SEASONS} seasons · −6 friction and ${state.shires.some(s => s.claimant) ? 'a helpful ruling toward restoring authority' : '+3 legitimacy'}`, cost: 16 },
      tollCharterOption,
      delegate,
    ],
  };
}

const localConcessions = {
  relief: ['hunger'], requisition: ['hunger'], grant: ['debt', 'hunger', 'work'],
  allot: ['land', 'hunger'], town: ['land', 'hunger'], arbitrate: ['road'], buyout: ['road'],
};

export function petitionDetails(state, petition) {
  const details = petitionTerms(state, petition);
  const shire = getShire(state, petition.shire);
  const ours = activeClaim(shire);
  const other = petition.other && getShire(state, petition.other);
  const theirs = other && activeClaim(other);
  if (!ours && !theirs) return details;
  return { ...details, options: details.options.map(option => {
    if (option.disabled) return option;
    const { id } = option;
    let redress = [];
    let adverse = [];
    if (other) {
      const debt = ours?.waiting && ours.kind === 'debt' && petition.kind === 'repayment' &&
        petition.debt === debtSource(shire.record, ours.waiting);
      const grain = ours?.waiting && ours.kind === 'hunger' && petition.kind === 'shipment';
      const seeksHearing = claim => claim?.waiting && (claim.kind === 'justice' || claim.need === 'hearing');
      if (id === 'settle') {
        if (debt || grain || (option.bench && seeksHearing(ours))) redress.push(shire.id);
        if (option.bench && seeksHearing(theirs)) redress.push(other.id);
      } else if (id === 'claimant' || id === 'respondent') {
        const wins = id === 'claimant' ? shire : other;
        const loses = id === 'claimant' ? other : shire;
        if (id === 'claimant' ? seeksHearing(ours) || debt || grain : seeksHearing(theirs)) {
          redress = [wins.id];
          if (loses.claimant) adverse = [loses.id];
        }
      }
    } else if (ours?.waiting && localConcessions[id]) {
      const compatible = id === 'grant' ? (petition.kind === 'compensation' ? ours.kind === 'debt' : ['work', 'hunger'].includes(ours.kind)) :
        localConcessions[id].includes(ours.kind);
      const requested = petition.source != null && ['grant', 'arbitrate'].includes(id);
      if (!compatible && !requested && (ours.kind === 'justice' || state.legitimacy >= LOW_AUTHORITY)) {
        const cost = Math.min(2, option.cost ?? 0);
        const alreadyRefused = petition.refusedOffers?.includes(id) || shire.record.some(e => e.kind === 'offerRefused' && e.turn === state.turn);
        return { ...option, cost, refusal: true, disabled: option.disabled || alreadyRefused,
          text: alreadyRefused ? 'The reeve has already refused this offer.' :
            `The reeve will refuse this offer while their grievance stands. Lose 1 legitimacy${cost ? ` and ${cost} silver` : ''}.` };
      }
      if (compatible && (petition.kind !== 'compensation' || petition.source === debtSource(shire.record, ours.waiting))) redress = [shire.id];
      if (redress.length && id === 'requisition' && getShire(state, option.donor)?.claimant) adverse = [option.donor];
    }
    const warning = adverse.length ? ` ${shireInfo(adverse[0]).name}’s reeve will remember being made to yield while their own grievance stands.` : '';
    return redress.length ? { ...option, redress, adverse, text: option.text + warning } : option;
  }) };
}

export function rule(previous, petitionId, optionId) {
  const petition = previous.petitions.find((item) => item.id === petitionId);
  if (!petition) return previous;
  const details = petitionDetails(previous, petition);
  const option = details.options.find((item) => item.id === optionId);
  if (!option || option.disabled || (option.cost ?? 0) > previous.silver) return previous;
  if (option.refusal) {
    const state = structuredClone(previous);
    const pending = state.petitions.find(p => p.id === petitionId);
    (pending.refusedOffers ??= []).push(optionId);
    state.silver -= option.cost;
    state.legitimacy = Math.max(0, state.legitimacy - 1);
    const shire = getShire(state, petition.shire);
    const claim = activeClaim(shire);
    const injury = claim.waiting ?? claim.cause;
    const offer = { relief: 'a delivery of relief grain', requisition: 'grain taken from a neighbor',
      grant: petition.kind === 'compensation' ? 'payment for grain' : 'a new granary', allot: 'an allotment of common land',
      town: 'a town charter', arbitrate: 'safe passage for the carts', buyout: 'an end to the charter toll' }[optionId];
    const grounds = {
      justice: injury.neighbor ? `a new hearing of the case with ${shireInfo(injury.neighbor).name}` : 'a fair hearing before the bench',
      debt: 'repayment for the grain taken from the shire', road: 'a hearing over passage on the road',
      work: `repairs to the ${WORKS[injury.work]?.name.toLowerCase() ?? 'work that had failed'}`,
      land: 'land for the families who had asked for plots', hunger: 'food for the households who went hungry',
    }[claim.kind];
    const detail = `${reeveTitle(shire.id)} turned down ${offer}. The reeve had come for ${grounds}.`;
    remember(state, shire, 'offerRefused', detail, { offer: optionId });
    addEntry(state, 'people', 'A reeve refuses the Crown’s offer', detail, shire.id);
    return state;
  }
  const build = petition.kind === 'granary' && optionId === 'grant';
  const state = build ? commission(previous, petition.shire, 'granary') : structuredClone(previous);
  const shire = getShire(state, petition.shire);
  const recordOffer = () => recordRemedy(state, option.redress ?? [], { adverse: option.adverse, hearing: petition.id, before: previous });
  if (['settle', 'grant', 'relief', 'arbitrate', 'buyout', 'allot', 'town'].includes(optionId)) state.helpfulRuling = state.turn;
  if (!build) state.silver -= option.cost ?? 0;

  if (petition.other) {
    judgeDispute(state, petition, optionId);
    if (optionId === 'decline') state.legitimacy = Math.max(0, state.legitimacy - DELEGATION_COST);
    state.petitions = state.petitions.filter(p => p.id !== petition.id);
    recordOffer();
    return state;
  }
  if (petition.kind === 'land') {
    const plots = option.plots ?? 0;
    shire.extraPlots = (shire.extraPlots ?? 0) + plots;
    if (optionId === 'town') shire.charteredPlots = (shire.charteredPlots ?? 0) + plots;
    if (!plots) state.legitimacy = Math.max(0, state.legitimacy - DELEGATION_COST);
    shire.landPressure = 0;
    state.petitions = state.petitions.filter(p => p.id !== petitionId);
    const detail = plots ? `In ${when(state.turn)} the Crown opened ${plots} new farming plots in ${shireInfo(shire.id).name}.` : `In ${when(state.turn)} the Crown kept the commons of ${shireInfo(shire.id).name} intact.`;
    remember(state, shire, 'land', detail, { result: plots ? plots + ' new plots' : 'the commons intact', ...(plots && { beforePlots: shire.extraPlots - plots }) });
    const name = shireInfo(shire.id).name;
    const headline = !plots ? `The commons at ${name} stay intact` :
      optionId === 'town' ? `A town charter for ${name}` : `New plots at ${name}`;
    addEntry(state, 'ruling', headline, detail, shire.id);
    recordOffer();
    return state;
  }
  const delegation = optionId === 'decline' && petition.kind === 'grain'
    ? delegatedGrain(state, shire, shireInfo(shire.id).name) : null;
  switch (optionId) {
    case 'relief':
      remember(state, shire, 'relief', choose(state.turn + shire.record.length, [
        `We received 22 grain for ${homeOf(shire)} and a reserve for sowing.`,
        `In ${when(state.turn)} you bought 22 grain for us and kept seed back for sowing.`,
        `The Crown’s purchase fed ${homeOf(shire)} and gave us seed for the fields.`,
      ]), { amount: 22 });
      shire.grain += 22;
      shire.contentment = clamp(shire.contentment + 8, 0, 100);
      shire.seedReserveUntil = state.turn + SEED_RESERVE_SEASONS;
      if (!state.shires.some(s => s.claimant)) state.legitimacy += 4;
      break;
    case 'requisition': {
      const donor = getShire(state, option.donor);
      shire.grain += option.amount;
      donor.grain -= option.amount;
      remember(state, shire, 'grainDelivery', `The Crown sent us ${option.amount} grain from ${shireInfo(donor.id).name}.`, { amount: option.amount, from: donor.id });
      donor.contentment = clamp(donor.contentment - 7, 0, 100);
      const route = routeKey(shire.id, donor.id);
      remember(state, donor, 'requisition', `The Crown took ${option.amount} grain for ${shireInfo(shire.id).name} and closed the ${shireInfo(donor.id).name}–${shireInfo(shire.id).name} road.`, { amount: option.amount, to: shire.id, road: route });
      state.embargoes ??= {};
      state.embargoes[route] = state.turn + EMBARGO_SEASONS;
      state.routes ??= {};
      state.routes[route] = Math.max(0, (state.routes[route] ?? 0) - 2);
      break;
    }
    case 'arbitrate':
      shire.toll = 0;
      shire.tollFranchiseUntil = 0;
      shire.safePassageUntil = state.turn + SAFE_PASSAGE_SEASONS;
      shire.friction = Math.max(0, shire.friction - 6);
      if (!state.shires.some(s => s.claimant)) state.legitimacy += 3;
      break;
    case 'uphold':
      delete shire.roadAllowances;
      state.silver += 12;
      shire.toll = 0;
      shire.safePassageUntil = 0;
      shire.tollFranchiseUntil = state.turn + TOLL_SEASONS;
      shire.contentment = clamp(shire.contentment - 4, 0, 100);
      break;
    case 'buyout':
      delete shire.tollFranchiseUntil;
      delete shire.roadAllowances;
      break;
    case 'decline':
      if (petition.source == null) remember(state, shire, 'refused', delegation?.[1] ?? `I brought the toll on our road before the court in ${when(state.turn)} and the Crown left it to us.`, { request: petition.kind });
      state.legitimacy -= DELEGATION_COST;
      break;
  }

  state.legitimacy = clamp(state.legitimacy, 0, 100);
  shire.cooldowns[petition.kind] = state.turn + 3;
  state.petitions = state.petitions.filter((item) => item.id !== petitionId);
  if (optionId === 'arbitrate' || optionId === 'uphold') {
    state.petitions = state.petitions.filter((item) => item.kind !== 'appeal' || item.shire !== shire.id);
  }
  if (['arbitrate', 'uphold', 'buyout'].includes(optionId)) {
    state.petitions = state.petitions.filter(p => {
      if (p.kind !== 'roadClaim' || p.other !== shire.id) return true;
      judgeDispute(state, p, 'withdrawn');
      return false;
    });
  }
  if (['arbitrate', 'uphold', 'buyout', 'confirm'].includes(optionId)) {
    const terms = { arbitrate: 'secured free passage', uphold: 'granted a toll charter', buyout: 'bought out the toll', confirm: 'confirmed the charter' };
    const right = { arbitrate: 'our grain carts may pass without a toll', uphold: 'we may collect tolls under a royal charter',
      buyout: 'our road is free of the charter toll', confirm: 'our charter stands until its term runs out' }[optionId];
    remember(state, shire, optionId, choose(state.turn + shire.record.length, [
      `In ${when(state.turn)} the Crown ${terms[optionId]} for ${shireInfo(shire.id).name}.`,
      `We came back to ${homeOf(shire)} with word that ${right}.`,
      `The ruling on our road means ${right}.`,
    ]));
  }
  if (petition.source != null) answerReeve(state, shire, petition, optionId === 'relief' ? 'answered with relief' : ['grant', 'arbitrate'].includes(optionId) ? 'granted' : optionId === 'uphold' ? 'refused in favor of a toll charter' : 'delegated');
  else {
    const name = shireInfo(shire.id).name;
    const account = {
      relief: choose(state.turn + shire.homes, [
        `Royal grain reached the households of ${name}. The grant covered both bread and seed.`,
        `The Crown bought relief for ${name} and made provision for its next sowing.`,
        `For ${name}, the ruling meant a delivery of grain now and seed for the coming harvests.`,
      ]),
      requisition: option.donor && `The Crown took ${option.amount} grain from ${shireInfo(option.donor).name} for ${name}. Trade on the ${shireInfo(option.donor).name} road must wait.`,
      arbitrate: `A royal arbiter secured free passage for the carriers of ${name}.`,
      uphold: `In ${when(state.turn)} the Crown gave ${name} a charter to collect the toll.`,
      buyout: `The Crown bought out the charter and opened the road through ${name}.`,
      confirm: `The toll at ${name} will stand to the end of its charter.`,
      decline: delegation?.[0] ?? `The Crown left ${name} and its neighbors to agree the road toll.`,
    };
    const headline = {
      relief: choose(state.turn + shire.homes, [`Relief for ${name}`, `Royal grain reaches ${name}`, `Bread and seed for ${name}`]), requisition: `A neighbor supplies ${name}`, arbitrate: `Free passage at ${name}`,
      uphold: `A toll charter for ${name}`, buyout: `The Crown lifts the toll at ${name}`, confirm: `The toll at ${name} stands`,
      decline: delegation ? choose(state.turn + shire.record.length, [`${name} goes without relief`, `The grain plea comes back to ${name}`, `No royal grain for ${name}`, `${name} must find its own bread`]) : `The toll goes back to ${name}`,
    }[optionId];
    addEntry(state, 'ruling', headline, account[optionId], shire.id);
  }
  if (!build) recordOffer();
  return state;
}

export function workTerms(state, shire, kind, to) {
  const work = WORKS[kind];
  if (work.sites && !work.sites.includes(shire.id)) return { eligible: false };
  let eligible = true;
  let effect = '';
  if (kind === 'road') {
    if (!shireInfo(shire.id).neighbors.includes(to)) return { eligible: false };
    const other = getShire(state, to);
    eligible = other.roadTo !== shire.id && !(other.project?.kind === 'road' && other.project.to === shire.id);
    const markets = [shire, other].filter(s => inService(s, 'market')).length;
    effect = `+${6 + 2 * markets} loads with today’s markets. ${reeveTitle(to)} holds ${other.grain} grain against ${needs(other)} needed. Below a season’s reserves at opening, the reeve objects (+2 friction). Otherwise friction falls by 2.`;
  } else if (kind === 'kiln') {
    eligible = inService(shire, 'granary');
    effect = eligible ? 'The granary is in service.' : 'Build or repair the granary first.';
  } else if (kind === 'timber') {
    const reachable = shireRoutes(state, shire.id).filter(r => r.capacity > 0).map(r => r.name);
    effect = `Timber can currently reach ${[shireInfo(shire.id).name, ...reachable].join(', ')}.`;
  } else if (kind === 'court') {
    effect = `Eligible joint hearings, counting open disputes and settlements from the past eight seasons: ${benchDocket(state)}.`;
  } else if (kind === 'granary' && shire.report) {
    effect = `Last season this shire lost ${shire.report.loss} grain in storage.`;
  } else if (kind === 'fair') {
    const exports = shire.report?.sent ?? 0;
    effect = `The abbey exported ${exports} grain last season. Court-ordered shipments are exempt.`;
  } else if (kind === 'terraces') {
    const plots = shire.extraPlots ?? 0;
    const improved = { ...shire, built: [...shire.built, kind] };
    const plain = { ...shire, built: shire.built.filter(k => k !== kind) };
    effect = `At current settlement, +${fieldCrop(improved, plots, 2, 'flood') - fieldCrop(plain, plots, 2, 'flood')} grain in a flooded autumn. Further marginal grants can also benefit.`;
  }
  return { eligible, effect, text: `${work.description}${effect ? ' ' + effect : ''} ${work.duration} seasons to build. Costs 1 silver in local dues each season in service.` };
}

export function commission(previous, shireId, kind, to) {
  const work = WORKS[kind];
  const shire = getShire(previous, shireId);
  if (!work || !shire || !workTerms(previous, shire, kind, to).eligible || shire.project || shire.built.includes(kind) || previous.silver < work.cost) return previous;
  const state = structuredClone(previous);
  state.silver -= work.cost;
  const name = kind === 'road' ? `Royal road to ${shireInfo(to).name}` : work.name;
  remember(state, getShire(state, shireId), 'commission', `In ${when(state.turn)} the Crown granted ${shireInfo(shireId).name} a ${name.toLowerCase()}.`, { work: kind });
  getShire(state, shireId).project = { kind, ...(kind === 'road' ? { to } : {}), completes: state.turn + work.duration };
  const claim = activeClaim(shire);
  if (claim?.waiting && (claim.kind === 'work' || (claim.kind === 'hunger' && kind === 'granary'))) {
    recordRemedy(state, [shireId], { before: previous });
  }
  addEntry(state, 'works', `${shireInfo(shireId).name} begins local works`, `The Crown gave the builders in ${shireInfo(shireId).name} until ${when(state.turn + work.duration)} to finish the ${name.toLowerCase()}.`, shireId);
  return state;
}

export function setPolicy(previous, policy) {
  if (!Object.hasOwn(POLICIES, policy) || previous.nextPolicy === policy) return previous;
  const state = { ...previous, nextPolicy: policy, chronicle: [...previous.chronicle] };
  addEntry(state, 'ruling', `The Crown sets ${POLICIES[policy].name.toLowerCase()}`, `From ${when(state.turn + 1)} ${{ customary: 'the shires will pay their customary dues', light: 'the shires will owe less in dues', levy: 'the Crown will collect a heavier levy', roads: 'the Crown will open the roads to more grain carts' }[policy]}.`);
  return state;
}

export function catchUp(previous, now) {
  const awayEnabled = previous.awayEnabled ?? (previous.speed !== 0);
  const awayElapsed = previous.awayElapsed ?? 0;
  const state = { ...previous, savedAt: now, awayEnabled, awayElapsed };
  const gains = { blocks: 0, silver: 0, grain: 0 };
  if (!awayEnabled) return { state, gains };

  const gap = clamp(now - previous.savedAt, 0, OFFLINE_LIMIT);
  const elapsed = awayElapsed + gap;
  gains.blocks = Math.floor(elapsed / AWAY_BLOCK_MS);
  state.awayElapsed = elapsed % AWAY_BLOCK_MS;
  if (!gains.blocks) return { state, gains };

  const previousYield = previous.awayYield?.turn === state.turn ? previous.awayYield : null;
  const storedGrain = { ...previousYield?.grain };
  const silver = previousYield?.silver ?? 0;
  gains.silver = Math.max(0, Math.min(AWAY_SILVER_PER_SEASON - silver, AWAY_SILVER_PER_BLOCK * gains.blocks));
  state.silver += gains.silver;
  state.shires = state.shires.map((shire) => {
    const stored = storedGrain[shire.id] ?? 0;
    const allowance = inService(shire, 'granary') ? 6 : 2;
    const added = Math.max(0, Math.min(gains.blocks, allowance - stored, grainCapacity(shire) - shire.grain));
    if (!added) return shire;
    storedGrain[shire.id] = stored + added;
    gains.grain += added;
    return { ...shire, grain: shire.grain + added };
  });
  state.awayYield = { turn: state.turn, silver: silver + gains.silver, grain: storedGrain };
  return { state, gains };
}
