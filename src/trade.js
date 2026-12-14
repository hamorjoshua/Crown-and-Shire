import { REALM } from './current-realm.js';
import {
  FRANCHISE_REVENUE, FRANCHISE_TOLL, ORDINARY_STORAGE, SAFE_PASSAGE_CAPACITY,
  POLICIES, SEED_RESERVE_GRAIN, WEATHER, WORKS, addEntry, clamp, getShire, grainCapacity,
  householdCapacity, inForce, inService, needs, reeveTitle, remember, ruleTools, shireInfo,
  siteOf,
} from './realm-state.js';
import { choose, households, seasonOf, when } from './prose.js';
import { claimantHistory } from './allegiance.js';

const HARVEST = REALM.harvest;

export function dampStores(state) {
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

export function routeKey(first, second) {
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
  const clearCapacity = Math.max(0, (paved ? 6 + markets * 2 : 0) + 8 + trust + (trust >= 3 ? markets * 4 : 0) + safePassage + (state.policy === 'roads' ? 5 : 0)
    - (!paved && inForce(state.lastRoadFailure?.until, turn) ? Math.max(buyer.roadLoss ?? 0, seller.roadLoss ?? 0) : 0)
    - toll - Math.floor(Math.max(buyer.friction, seller.friction) / 3));
  const capacity = Math.max(0, clearCapacity - winterPenalty);
  if (!REALM.rules?.routeCapacity) return capacity;
  const route = { from: buyer.id, to: seller.id, key, turn, season: turn % 4, weather: state.weather, capacity, paved };
  if (capacity < clearCapacity) route.clearCapacity = clearCapacity;
  const result = REALM.rules.routeCapacity(state, route, ruleTools(state, turn));
  return Number.isFinite(result) ? Math.max(0, Math.floor(result)) : capacity;
}

export function roadToll(shire, turn) {
  return inForce(shire.tollFranchiseUntil, turn) ? FRANCHISE_TOLL : shire.toll * 2;
}

export function workedFarmland(shire, plots) {
  // Existing households can start farming new land before new homes are occupied.
  return Math.min(plots, Math.max(0, shire.homes - Math.floor(shireInfo(shire.id).capacity * 0.8)));
}

export function remainingCommons(shire) {
  return Math.max(0, Math.floor(shireInfo(shire.id).capacity * 0.4) - (shire.extraPlots ?? 0));
}

export function fertilePlots(shire) {
  const good = shire.fertilePlots ?? Math.floor(shireInfo(shire.id).capacity / 10);
  return Math.max(0, good - (inService(shire, 'timber') ? 2 : 0));
}

export function goodCommons(shire) {
  return Math.max(0, fertilePlots(shire) - (shire.extraPlots ?? 0));
}

export const winterFodder = plots => Math.ceil(plots / 6);

export function fieldCrop(shire, plots, season, weather) {
  const soil = shireInfo(shire.id);
  const worked = workedFarmland(shire, plots);
  const fertile = Math.min(worked, fertilePlots(shire));
  const marginal = worked - fertile;
  const wet = weather === 'rain' || weather === 'flood';
  const marginalYield = inService(shire, 'terraces') ? (wet ? 3 : 2) : wet && !inService(shire, 'drainage') ? 0.28 : 0.62;
  const care = shire.contentment >= 75 ? 1.08 : shire.contentment < 35 ? 0.88 : 1;
  return Math.round((fertile + marginal * marginalYield) * 2.05 * soil.yield / soil.capacity *
    // Weather a realm lacks (the vale's rain or flood, quoted in land-claim and drainage notes) counts as mild.
    HARVEST[season] * care * (WEATHER[weather]?.factor ?? 1));
}

export function describeHarvest(state, shire) {
  const info = shireInfo(shire.id);
  const drainBonus = REALM.drainageBonus?.[shire.id];
  const [ordinaryLoss = 0, shelteredLoss = ordinaryLoss, shelter = 'drainage'] =
    REALM.weatherLosses?.[shire.id]?.[state.weather] ?? [];
  const losses = inService(shire, shelter) ? shelteredLoss : ordinaryLoss;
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
  const drained = inService(shire, 'drainage') && drainBonus != null && ['rain', 'flood'].includes(state.weather) ? drainBonus : 0;
  const standingCrop = Math.max(0, Math.round(yieldBeforeWeather * WEATHER[state.weather].factor) + drained - losses - fodder) + fieldHarvest;
  const wetHarvest = state.weather === 'rain' || state.weather === 'flood';
  const dried = wetHarvest && inService(shire, 'kiln') && inService(shire, 'granary') ? Math.floor(standingCrop / 2) : 0;
  const harvest = standingCrop + seedReserve + dried;
  const weatherLoss = Math.max(0, Math.round(yieldBeforeWeather) + seedReserve + fieldCrop(shire, plots, season, 'mild') - fodder - harvest);
  return { harvest, dried, drained, localWeatherLoss: losses, fieldHarvest, fodder, workedPlots, weatherLoss, seedReserve };
}

// Loads a season's weather takes off every road (the vale's hard frost: 3).
const roadPenalty = state => WEATHER[state.weather].roadPenalty ?? 0;

const tradeTarget = shire => Math.ceil(needs(shire) * 1.08);
const tradeReserve = (state, shire) => Math.ceil(needs(shire) * 1.38) +
  (inForce(shire.keeperUntil, state.turn) ? 8 : 0) + (POLICIES[state.policy]?.reserveExtra ?? 0);

export function settleTrade(state) {
  const used = new Map();
  for (const order of state.pendingJudgments ?? []) {
    if (order.kind !== 'shipment') continue;
    const seller = getShire(state, order.from);
    const buyer = getShire(state, order.to);
    const key = routeKey(buyer.id, seller.id);
    const capacity = routeCapacity(state, buyer, seller, key, state.turn, roadPenalty(state));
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
    shire.report.tradeBalance = deficit ? -deficit : Math.max(0, shire.grain - tradeReserve(state, shire));
  }
  for (const buyer of [...state.shires].sort((a, b) => a.grain / needs(a) - b.grain / needs(b))) {
    const target = tradeTarget(buyer);
    const neighbors = shireInfo(buyer.id).neighbors.map((id) => getShire(state, id));
    neighbors.sort((a, b) => (b.grain - needs(b)) - (a.grain - needs(a)));
    for (const seller of neighbors) {
      if (buyer.grain >= target) break;
      const reserve = tradeReserve(state, seller);
      const key = routeKey(buyer.id, seller.id);
      const winter = roadPenalty(state);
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

export function finishSeason(state, shire) {
  const info = shireInfo(shire.id);
  const demand = needs(shire);
  const shortage = Math.max(0, demand - shire.grain);
  if (shortage && shire.report.fairDue) {
    const last = shire.record?.findLast(e => e.kind === 'fairDue');
    if (!last || state.turn - last.turn >= 8) {
      const amount = shire.report.fairDue;
      const detail = `${shireInfo(siteOf('fair')).name}’s grain fair kept ${amount} grain from ${info.name}’s shipment. Its households ended the season ${shortage} short.`;
      remember(state, shire, 'fairDue', detail, { amount, to: siteOf('fair') });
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

  const policy = POLICIES[state.policy];
  const dues = policy?.contentmentDelta ?? 0;
  const conditions = shortage ? -Math.min(9, 2 + shortage) : shire.grain > demand * 0.55 ? 2 : 1;
  const hasToll = roadToll(shire, state.turn) > 0;
  shire.contentment = clamp(shire.contentment + conditions + dues - Number(hasToll), 0, 100);
  shire.friction = clamp(shire.friction + (shortage > 3 ? 2 : -1) + Number(hasToll), 0, 12);
  shire.toll = Math.max(0, shire.toll - 1);

  const traded = shire.report.bought + shire.report.sent;
  shire.report.marketDues = inService(shire, 'market') ? Math.min(8, Math.floor(traded / 2)) : 0;
  let tax = info.income + shire.report.marketDues;
  tax += policy?.taxDelta ?? 0;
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
