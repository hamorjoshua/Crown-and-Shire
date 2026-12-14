import { REALM } from './current-realm.js';
import {
  FRANCHISE_REVENUE, FRANCHISE_TOLL, HIGH_AUTHORITY, LOW_AUTHORITY, SAFE_PASSAGE_CAPACITY,
  SEED_RESERVE_GRAIN, SHIRES, WEATHER, WORKS, addEntry, allowsWork, clamp, getShire, grainCapacity,
  householdCapacity, inForce, inService, needs, reeveTitle, remember, ruleTools,
  shireInfo, siteOf,
} from './realm-state.js';
import {
  choose, disputeSubject, growthAccount, homeOf, households, movingAccount,
  seasonOf, shortageAccount, upper, voice, when,
} from './prose.js';
import { dampStores, describeHarvest, fieldCrop, finishSeason, settleTrade, shireRoutes } from './trade.js';
import {
  activeClaim, benchDocket, carryOutJudgments, grievanceAccount, recordRemedy,
  grantCommission, updatePetitions,
} from './court.js';
import {
  claimantHistory, grievanceKind, matchingAnswer, pledgeCause, reconciliation,
  reconciliationDelay, waitingWords,
} from './allegiance.js';

export {
  HIGH_AUTHORITY, LOW_AUTHORITY, SEASONS, SHIRES, WORKS, dateLabel, grainCapacity,
  householdCapacity, shireInfo,
} from './realm-state.js';
export { goodCommons, remainingCommons, shireRoutes } from './trade.js';
export {
  benchDocket, crownHistory, neighborVerdict, petitionDetails, petitionMemory,
  reeveMemory, rule,
} from './court.js';

export const SEASON_MS = 24_000;
export const AWAY_BLOCK_MS = 5 * 60 * 1000;
export const OFFLINE_LIMIT = 8 * 60 * 60 * 1000;

export const POLICIES = {
  customary: { name: 'Customary dues', icon: 'scale', description: 'Keep ordinary shire dues and local tolls in place.' },
  light: { name: 'Lighten the dues', icon: 'hand-coins', description: 'Each shire gains 2 contentment. The Crown collects 2 less silver per shire.' },
  roads: { name: 'Open the roads', icon: 'route', description: 'Each trade route can carry 5 more grain. The Crown collects 1 less silver per shire.' },
  levy: { name: 'Raise a levy', icon: 'coins', description: 'Collect 3 extra silver per shire. Each shire loses 3 contentment.' },
};

const WEATHER_BY_SEASON = REALM.weatherBySeason;
const AWAY_SILVER_PER_BLOCK = 3;
const AWAY_SILVER_PER_SEASON = 36;

export const weatherName = (weather) => WEATHER[weather].name;
export const number = (value) => value.toLocaleString('en-US');
export const nextSeasonWeather = (state) => [...WEATHER_BY_SEASON[(state.turn + 1) % 4]];

export const REPAIR_AGE = 24;
export const WORN_AGE = 32;

export function workAge(shire, kind, turn) {
  const service = shire.serviced?.[kind] ?? shire.record?.findLast(e => e.kind === 'completed' && e.work === kind)?.turn;
  return service == null ? 0 : Math.max(0, turn - service);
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
  const forest = getShire(state, siteOf('timber'));
  if (!forest) return base;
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
  addEntry(state, 'works', `${shireInfo(id).name} repairs its ${WORKS[kind].name.toLowerCase()}`, `The Crown paid ${price} silver to mend the ${WORKS[kind].name.toLowerCase()} in ${shireInfo(id).name}.${price < repairCost(kind) ? ` ${shireInfo(siteOf('timber')).name} supplied the repair timber.` : ''}`, id);
  return state;
}

export function shireEffects(state, id) {
  const shire = getShire(state, id);
  const effects = [];
  if (id === siteOf('court') && inService(shire, 'court') && state.benchCircuitUntil > state.turn) {
    effects.push({ label: `Royal circuit at ${shireInfo(id).name}`, detail: 'The Crown saves up to 18 silver each season while the bench remains in service.', expires: state.benchCircuitUntil });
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

// `terms` is what the Crown carried in from the previous realm ({ silver, legitimacy }), or nothing for the first.
export function newRealm(now = Date.now(), seed = 614831, terms = null) {
  const { opening } = REALM;
  return {
    version: 1, realm: REALM.id, savedAt: now, turn: 0, seed,
    silver: terms?.silver ?? opening.silver, legitimacy: terms?.legitimacy ?? opening.legitimacy,
    weather: opening.weather, routes: {}, embargoes: {}, policy: 'customary', nextPolicy: 'customary', speed: 0, resumeSpeed: 1, elapsed: 0,
    awayEnabled: true, awayElapsed: 0,
    shires: SHIRES.map(({ id, start: { homes, grain, contentment, friction } }) => (
      { id, homes, grain, contentment, friction, toll: opening.tolls?.[id] ?? 0, record: [], project: null, built: [], cooldowns: {}, report: null })),
    petitions: structuredClone(opening.petitions ?? []),
    chronicle: structuredClone(opening.chronicle ?? []),
  };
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

function draw(state) {
  state.seed = (Math.imul(1664525, state.seed) + 1013904223) >>> 0;
  return state.seed / 4294967296;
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
    if (event.kind === 'fairDue' && event.amount) return `${shireInfo(event.to ?? siteOf('fair')).name}’s grain fair kept ${event.amount} grain from our shipment`;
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
  REALM.rules?.afterHarvest?.(state, ruleTools(state));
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
  const seatedCircuit = inForce(state.benchCircuitUntil, state.turn) && Boolean(siteOf('court')) && inService(getShire(state, siteOf('court')), 'court');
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
  REALM.rules?.afterSeason?.(state, ruleTools(state));
  state.legitimacy = clamp(state.legitimacy, 0, 100);
  // A season that closes with no legitimacy deposes the Crown (see reignEnding in campaign.js). Marked here, at the
  // close, so a save already at zero when it loads gets the warning and one more season, not an instant fall.
  if (state.legitimacy <= 0) state.deposed ??= state.turn;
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

export function workTerms(state, shire, kind, to) {
  const work = WORKS[kind];
  if (!allowsWork(shire, work)) return { eligible: false };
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
  return grantCommission(previous, shireId, kind, to);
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
