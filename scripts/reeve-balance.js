import { advanceSeason, commission, LOW_AUTHORITY, newRealm, petitionDetails, repair, repairCost, setPolicy, ROYAL_ACTIONS, rule, takeRoyalAction, WORKS } from '../src/realm.js';
import { claimantHistory, debtSource, reconciliation, repeatedGrievance } from '../src/allegiance.js';

const local = (state, id) => state.shires.find(s => s.id === id);
const kinds = ['hunger', 'justice', 'land', 'road', 'work', 'debt'];
const policies = ['Attentive', 'Cheap first', 'Cheap order', 'Authority only', 'Ignore defectors'];
const openings = [
  ['requisition', 'uphold', 'highfell', 'market'],
  ['decline', 'decline', 'reedmere', 'drainage'],
  ['relief', 'arbitrate', 'barleywick', 'granary'],
  ['requisition', 'decline', 'greenholt', 'timber'],
  ['decline', 'uphold', 'kingsbridge', 'court'],
];

// Play from the ordinary opening. Freeze the first season with at least two defectors,
// before any comparison policy has acted. No shire records or resources are seeded.
function crisis(i) {
  const mode = (i - 1) % openings.length;
  const [grain, toll, site, work] = openings[mode];
  let state = newRealm(0, Math.imul(i, 2654435761) >>> 0);
  state = rule(state, 'reedmere-grain-0', grain);
  state = rule(state, 'greenholt-toll-0', toll);
  state = commission(state, site, work);
  while (state.turn < 135) {
    for (const p of state.petitions) {
      let choice;
      switch (mode) {
        case 0: choice = p.kind === 'compensation' ? 'decline' : p.other ? 'claimant' : 'uphold'; break;
        case 1: choice = 'decline'; break;
        case 2: if (state.turn < 26) choice = p.other ? 'settle' : p.kind === 'land' ? 'decline' : 'arbitrate'; break;
        case 3: choice = p.other ? 'respondent' : p.kind === 'grain' ? 'requisition' : undefined; break;
        case 4: if (state.turn < 24) choice = p.kind === 'land' ? 'decline' : p.other ? 'claimant' : 'uphold'; break;
      }
      if (choice) state = rule(state, p.id, choice);
    }
    state = advanceSeason(state);
    if (state.shires.filter(s => s.claimant).length >= 2) return state;
  }
  throw new Error('No succession crisis on seed index ' + i);
}

function claim(shire) {
  if (!shire?.claimant) return;
  const history = claimantHistory(shire);
  return { ...history, ...reconciliation(shire, history) };
}

function courtOffers(state, p, policy) {
  const shire = local(state, p.shire);
  const other = local(state, p.other);
  const ours = claim(shire);
  const theirs = claim(other);
  if (policy === 'Ignore defectors' && (ours || theirs)) return [];
  return petitionDetails(state, p).options.filter(o => !o.disabled && (o.cost ?? 0) <= state.silver).map(o => {
    const cost = o.cost ?? 0;
    const side = o.id === 'respondent' ? theirs : ours;
    const debtor = ours?.kind === 'debt' && p.kind === 'repayment' &&
      p.debt === debtSource(shire.record, ours.waiting ?? ours.cause);
    let remedy = false;
    let value = 0;
    switch (o.id) {
      case 'relief':
      case 'requisition':
        remedy = ours?.kind === 'hunger';
        value = 16 + Math.min(10, shire.report.shortage);
        if (o.donor) {
          const donor = local(state, o.donor);
          const lean = donor.grain - o.amount < donor.report.demand;
          value += lean || donor.claimant ? -18 : state.silver < 100 ? 7 : -4;
        }
        break;
      case 'grant':
        remedy = ours?.kind === (p.kind === 'compensation' ? 'debt' : 'hunger');
        value = 17;
        break;
      case 'allot':
      case 'town':
        remedy = ['land', 'hunger'].includes(ours?.kind);
        value = (shire.report.shortage ? 16 : 9) + (o.id === 'town' ? 3 : 0);
        break;
      case 'arbitrate':
      case 'buyout':
        remedy = ours?.kind === 'road';
        value = 16 + Math.min(5, shire.friction);
        break;
      case 'claimant':
      case 'respondent':
        remedy = side?.kind === 'justice' || (o.id === 'claimant' &&
          (debtor || (ours?.kind === 'hunger' && p.kind === 'shipment')));
        value = 7;
        if (side?.kind === 'justice' && side.waiting) value += 14;
        if (debtor && o.id === 'claimant') value += 10;
        if ((o.id === 'claimant' ? theirs : ours)?.kind === 'justice') value -= 17;
        break;
      case 'settle':
        remedy = debtor ||
          (p.kind === 'shipment' && ours?.kind === 'hunger') ||
          (o.bench && [ours, theirs].some(c => c?.kind === 'justice' || c?.need === 'hearing'));
        value = 20;
        break;
      case 'uphold': value = state.silver < 45 ? 21 : 3; break;
      case 'confirm': value = 9; break;
      case 'decline': value = -4; break;
    }
    // Keep a helpful hearing for the next season if today's ruling already counted.
    const helpful = ['settle', 'allot', 'town', 'arbitrate', 'buyout', 'relief', 'grant'].includes(o.id);
    if (helpful && state.helpfulRuling !== state.turn && state.legitimacy < 48) value += 30;
    if (o.id === 'settle' && !o.bench &&
        [ours, theirs].some(c => c?.kind === 'justice')) value -= 18;
    if (o.id === 'uphold' && state.silver < 75 && state.helpfulRuling === state.turn) value += 16;
    return { remedy, cost, value: value + (remedy ? 18 : 0) + 3 * (state.turn - p.opened),
      act: () => rule(state, p.id, o.id), petition: p, choice: o.id };
  }).filter(o => policy !== 'Authority only' || !o.remedy);
}

function investments(state) {
  const offers = [];
  for (const s of state.shires) {
    const c = claim(s);
    if (!c?.waiting) continue;
    function offer(cost, value, act) {
      if (cost <= state.silver) offers.push({ cost, value, act, remedy: true });
    }
    function build(site, kind, value) {
      if (!site.project && !site.built.includes(kind)) {
        offer(WORKS[kind].cost, value, () => commission(state, site.id, kind));
      }
    }
    function order(action, value) {
      if (state.turn >= (state.nextRoyalAction ?? 0)) {
        offer(ROYAL_ACTIONS[action].cost, value, () => takeRoyalAction(state, s.id, action));
      }
    }
    if (c.kind === 'work' && s.report.shortage) build(s, 'granary', 27 + Math.min(8, s.report.shortage));
    const localPlots = c.kind === 'land' && s.record.slice(c.start + 1).some(e => e.kind === 'land' && e.plots > 0);
    const substitute = c.kind === 'work' && s.record.slice(c.start + 1).some(e => e.kind === 'completed' && !s.worn?.includes(e.work));
    if (c.kind === 'work' && !s.project && s.worn?.includes(c.waiting.work)) {
      const kind = c.waiting.work;
      offer(repairCost(kind, state, s.id), 27, () => repair(state, s.id, kind));
    }
    if (c.kind === 'hunger' && c.need !== 'food') {
      if (!s.project && s.worn?.includes('granary')) offer(repairCost('granary', state, s.id), 33, () => repair(state, s.id, 'granary'));
      build(s, 'granary', c.need === 'stores' ? 35 : 21);
      if (c.need === 'stores' && s.report.loss > 0) order('inquiry', 29);
    }
    if (c.kind === 'justice') build(local(state, 'kingsbridge'), 'court', 29);
    if (localPlots || substitute || c.need === 'hearing' || (c.kind === 'road' && c.need !== 'passage') || (c.kind === 'debt' &&
        state.legitimacy >= LOW_AUTHORITY && !state.petitions.some(p => p.shire === s.id && ['repayment', 'compensation'].includes(p.kind)))) {
      order('visit', c.need === 'hearing' ? 33 : 24);
    }
  }
  return offers;
}

function govern(state, policy, conflicts) {
  // All rulers use the same fiscal policy. A levy finances a thin treasury at a cost to contentment.
  state = setPolicy(state, state.silver < 140 ? 'levy' : 'customary');
  // Reprice the docket after every choice: rulings can cancel another hearing,
  // a works slot can fill and a neighbor can become a different grain donor.
  for (;;) {
    const score = o => o.value - o.cost / 8;
    const offers = state.petitions.flatMap(p => {
      if (state.helpfulRuling === state.turn && state.legitimacy < 50 && p.opened === state.turn &&
          state.petitions.length > 1) return [];
      const options = courtOffers(state, p, policy);
      return policy === 'Cheap order' ? options.sort((a, b) => score(b) - score(a)).slice(0, 1) : options;
    });
    if (['Attentive', 'Cheap first', 'Cheap order'].includes(policy)) offers.push(...investments(state));
    const cheap = policy.startsWith('Cheap');
    offers.sort((a, b) => {
      if (cheap && a.remedy !== b.remedy) return Number(b.remedy) - Number(a.remedy);
      if (cheap && a.remedy && a.cost !== b.cost) return a.cost - b.cost;
      return score(b) - score(a);
    });
    let next;
    const chosen = offers.find(o => { next = o.act(); return next !== state; });
    if (!chosen) return state;
    const p = chosen.petition;
    if (p?.other && chosen.remedy && ['claimant', 'respondent'].includes(chosen.choice)) {
      const loser = chosen.choice === 'claimant' ? p.other : p.shire;
      const winner = loser === p.other ? p.shire : p.other;
      const beneficiary = claim(local(state, winner));
      if (beneficiary && local(state, loser).claimant) {
        conflicts.push({ turn: state.turn, hearing: p.id, winner, loser, kind: beneficiary.kind });
      }
    }
    state = next;
  }
}

function increment(counts, key, by = 1) {
  counts[key] = (counts[key] ?? 0) + by;
}

function reign(opening, seedIndex, policy) {
  let state = opening;
  const party = opening.shires.filter(s => s.claimant).map(s => {
    const history = claimantHistory(s);
    return { id: s.id, kind: history.kind, joined: s.record[history.start].turn,
      famine: history.cause.kind === 'famine', pattern: repeatedGrievance(s, history) };
  });
  const conflicts = [], repeats = [], pressure = {};
  let afterReturn = false;
  for (let t = 0; t < 40; t++) {
    const governed = govern(state, policy, conflicts);
    const next = advanceSeason(governed);
    if (afterReturn) {
      const a = next.summary.authority;
      increment(pressure, 'rulings', governed.legitimacy - state.legitimacy);
      increment(pressure, 'helpful', a.helpful);
      increment(pressure, a.harvest < 0 ? 'short harvests' : 'harvest gains', a.harvest);
      increment(pressure, 'hearing deadlines', -a.hearingCost);
      for (const cause of a.setbacks) increment(pressure, cause.replace(/ in (Highfell|Barleywick|Reedmere|Kingsbridge|Thorn Abbey|Greenholt)$/, ''), -1);
      increment(pressure, 'cap or floor', next.summary.legitimacy - a.harvest - a.helpful + a.hearingCost + a.setbacks.length);
    }
    for (const s of next.shires) {
      const oath = s.record.findLast(e => e.side);
      if (oath?.turn !== next.turn) continue;
      const original = party.find(p => p.id === s.id);
      if (oath.side === 'crown' && original && original.returned == null) {
        original.returned = next.turn - original.joined;
        afterReturn = true;
      }
      if (oath.side === 'claimant' && s.record.some(e => e.side === 'crown')) {
        const cause = s.record[oath.cause];
        repeats.push({ seedIndex, turn: next.turn, shire: s.id, original: !!original, kind: oath.grievance,
          event: cause.kind, reason: cause.detail });
      }
    }
    state = next;
  }
  for (const p of party) p.loyal = !local(state, p.id).claimant;
  // A favorable verdict answers justice immediately. For a material award,
  // count the conflict only if a receipt proves that the grain actually moved.
  const executed = conflicts.filter(c => local(state, c.winner).record.some(e => e.hearing === c.hearing &&
    (c.kind === 'justice' ? e.outcome === 'won' : ['repayment', 'grainDelivery'].includes(e.kind) && e.amount > 0)));
  return { seedIndex, policy, party, conflicts: executed, repeats, pressure, legitimacy: state.legitimacy };
}

function summary(runs) {
  const cohort = runs.flatMap(r => r.party);
  const returned = cohort.filter(p => p.returned != null);
  return { defectors: cohort.length, returned: returned.length,
    meanSeasons: returned.length ? +(returned.reduce((n, p) => n + p.returned, 0) / returned.length).toFixed(1) : null,
    loyal: cohort.filter(p => p.loyal).length };
}

export function compareReeves() {
  const crises = Array.from({ length: 25 }, (_, i) => crisis(i + 1));
  const results = policies.map(policy => crises.map((state, i) => reign(state, i + 1, policy)));
  console.table(results.map((runs, i) => ({ ruler: policies[i], ...summary(runs),
    reDefections: runs.reduce((n, r) => n + r.repeats.length, 0),
    competingRulings: runs.reduce((n, r) => n + r.conflicts.length, 0),
    endAt40: runs.filter(r => r.legitimacy >= LOW_AUTHORITY).length,
    meanFinalLegitimacy: +(runs.reduce((n, r) => n + r.legitimacy, 0) / runs.length).toFixed(1) })));
  const byKind = [];
  for (const [i, runs] of results.entries()) {
    for (const kind of [...kinds, 'famine', 'pattern']) {
      const group = runs.map(r => ({ party: r.party.filter(p => p.kind === kind || p[kind] === true) }));
      byKind.push({ ruler: policies[i], kind, ...summary(group) });
    }
    const repeats = runs.flatMap(r => r.repeats);
    const reasons = {};
    for (const e of repeats) increment(reasons, e.kind + ' / ' + e.event);
    console.log(policies[i], 're-defections by recorded cause', reasons);
    for (const e of repeats) console.log(`  seed #${e.seedIndex}, season ${e.turn}, ${e.shire} (${e.kind}): ${e.reason}`);
    const pressure = {};
    for (const r of runs) for (const [k, n] of Object.entries(r.pressure)) increment(pressure, k, n);
    console.log(policies[i], 'legitimacy points after the first original reeve returned', pressure);
  }
  console.table(byKind);
  const attentive = results[0];
  const example = attentive.find(r => r.conflicts.length);
  if (example) console.log('An answered claim with an adverse judgment for another defector', {
    seedIndex: example.seedIndex, ...example.conflicts[0] });
  const cohort = attentive.flatMap(r => r.party);
  if (!kinds.every(k => cohort.some(p => p.kind === k)) || !cohort.some(p => p.famine) || !cohort.some(p => p.pattern) ||
      !attentive.some(r => r.conflicts.length) || !results.some(runs => runs.some(r => r.repeats.length))) {
    throw new Error('The comparison missed a required grievance, conflict or re-defection.');
  }
  if (summary(attentive).returned <= summary(results[3]).returned || !results[3].some(r => r.legitimacy >= LOW_AUTHORITY) ||
      !attentive.some((r, i) => summary([r]).returned !== summary([results[1][i]]).returned) ||
      !attentive.some((r, i) => summary([r]).returned !== summary([results[2][i]]).returned)) {
    throw new Error('Remedy choice and docket order did not distinguish the matched rulers.');
  }
}
