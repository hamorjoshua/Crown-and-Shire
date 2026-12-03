import { advanceSeason, commission, LOW_AUTHORITY, newRealm, petitionDetails, repair, repairCost, setPolicy, ROYAL_ACTIONS, rule, takeRoyalAction, WORKS } from '../src/realm.js';
import { claimantHistory, debtSource, reconciliation, reconciliationDelay, repeatedGrievance } from '../src/allegiance.js';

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
  if (!history) return;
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
    if (o.refusal) return { refusal: true, cost, value: -20, act: () => rule(state, p.id, o.id) };
    const side = o.id === 'respondent' ? theirs : ours;
    const debtor = ours?.kind === 'debt' && p.kind === 'repayment' &&
      p.debt === debtSource(shire.record, ours.waiting ?? ours.cause);
    let value = 0;
    switch (o.id) {
      case 'relief':
      case 'requisition':
        value = 16 + Math.min(10, shire.report.shortage);
        if (o.donor) {
          const donor = local(state, o.donor);
          const lean = donor.grain - o.amount < donor.report.demand;
          value += lean || donor.claimant ? -18 : state.silver < 100 ? 7 : -4;
        }
        break;
      case 'grant':
        value = 17;
        break;
      case 'allot':
      case 'town':
        value = (shire.report.shortage ? 16 : 9) + (o.id === 'town' ? 3 : 0);
        break;
      case 'arbitrate':
      case 'buyout':
        value = 16 + Math.min(5, shire.friction);
        break;
      case 'claimant':
      case 'respondent':
        value = 7;
        if (side?.kind === 'justice' && side.waiting) value += 14;
        if (debtor && o.id === 'claimant') value += 10;
        if ((o.id === 'claimant' ? theirs : ours)?.kind === 'justice') value -= 17;
        break;
      case 'settle':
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
    const recipients = o.redress ?? [];
    const remedy = recipients.length > 0;
    if (o.adverse?.length) {
      const rival = claim(local(state, o.adverse[0]));
      value -= rival?.answer ? 26 : 10;
    }
    return { remedy, recipients, helpful, deadline: p.kind !== 'appeal' && state.turn - p.opened >= 2, cost,
      value: value + (remedy ? 18 : 0) + 3 * (state.turn - p.opened),
      act: () => rule(state, p.id, o.id) };
  }).filter(o => (!o.refusal || policy === 'Cheap first') && (policy !== 'Authority only' || !o.remedy));
}

function investments(state) {
  const offers = [];
  for (const s of state.shires) {
    const c = claim(s);
    if (!c?.waiting) continue;
    function offer(cost, value, act) {
      if (cost <= state.silver) offers.push({ cost, value, act, remedy: true, recipients: [s.id] });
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

function priority(state, id) {
  const shire = local(state, id);
  const c = claim(shire);
  if (!c?.waiting) return 0;
  const last = shire.remedyOfferedAt ?? shire.record[c.start].turn - 4;
  const waiting = Math.min(10, state.turn - last);
  const known = reconciliationDelay(shire, c);
  const finish = c.need ? 10 : 0;
  return (waiting > 3 ? 26 : -16) + 2 * waiting + 2 * known.priorities + finish;
}

function govern(state, policy, observe) {
  // All rulers use the same fiscal policy. A levy finances a thin treasury at a cost to contentment.
  state = setPolicy(state, state.silver < 140 ? 'levy' : 'customary');
  // Reprice the docket after every choice: rulings can cancel another hearing,
  // a works slot can fill and a neighbor can become a different grain donor.
  for (;;) {
    const score = o => o.value - o.cost / 8;
    const attentiveScore = o => score(o) + Math.max(0, ...(o.recipients ?? []).map(id => priority(state, id))) +
      (o.deadline ? 34 : 0) + (o.helpful && state.legitimacy < LOW_AUTHORITY && state.helpfulRuling !== state.turn ? 54 : 0);
    const available = [];
    const offers = state.petitions.flatMap(p => {
      const options = courtOffers(state, p, policy);
      available.push(...options);
      if (state.helpfulRuling === state.turn && state.legitimacy < 50 && p.opened === state.turn &&
          state.petitions.length > 1) return [];
      return ['Attentive', 'Cheap order'].includes(policy) ? options.sort((a, b) => score(b) - score(a)).slice(0, 1) : options;
    });
    if (['Attentive', 'Cheap first', 'Cheap order'].includes(policy)) {
      const works = investments(state);
      available.push(...works);
      offers.push(...works);
    }
    observe(state, available);
    const cheap = policy.startsWith('Cheap');
    offers.sort((a, b) => {
      const remedyA = a.remedy || a.refusal;
      const remedyB = b.remedy || b.refusal;
      if (cheap && remedyA !== remedyB) return Number(!!remedyB) - Number(!!remedyA);
      if (cheap && remedyA && a.cost !== b.cost) return a.cost - b.cost;
      if (policy === 'Attentive') return attentiveScore(b) - attentiveScore(a);
      return score(b) - score(a);
    });
    let next;
    const chosen = offers.find(o => { next = o.act(); return next !== state; });
    if (!chosen) return state;
    observe(state, [], chosen);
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
  const repeats = [], pressure = {};
  const delays = { priorities: 0, rivalry: 0 };
  let refusals = 0;
  const diagnosis = new Map(party.map(p => [p.id, { offered: new Set(), tried: new Set(), authority: false }]));
  const missing = c => c?.waiting && (c.need ?? (c.waiting === c.cause ? 'original remedy' : `${c.waiting.kind} #${c.waiting.turn}`));
  function observe(state, offers = [], chosen) {
    for (const [id, d] of diagnosis) {
      const c = claim(local(state, id));
      if (!c) continue;
      d.authority ||= state.legitimacy >= LOW_AUTHORITY;
      const need = missing(c);
      if (!need) continue;
      if (offers.some(o => o.recipients?.includes(id))) d.offered.add(need);
      if (chosen?.recipients?.includes(id)) d.tried.add(need);
    }
  }
  let afterReturn = false;
  for (let t = 0; t < 40; t++) {
    const governed = govern(state, policy, observe);
    const next = advanceSeason(governed);
    observe(next);
    if (afterReturn) {
      const a = next.summary.authority;
      increment(pressure, 'rulings', governed.legitimacy - state.legitimacy);
      increment(pressure, 'helpful', a.helpful);
      increment(pressure, 'reeves returning', a.returns);
      increment(pressure, 'repayment objections', -a.repaymentCost);
      increment(pressure, a.harvest < 0 ? 'short harvests' : 'harvest gains', a.harvest);
      increment(pressure, 'hearing deadlines', -a.hearingCost);
      for (const cause of a.setbacks) increment(pressure, cause.replace(/ in (Highfell|Barleywick|Reedmere|Kingsbridge|Thorn Abbey|Greenholt)$/, ''), -1);
      increment(pressure, 'cap or floor', next.summary.legitimacy - a.harvest - a.helpful - a.returns + a.hearingCost + a.repaymentCost + a.setbacks.length);
    }
    for (const s of next.shires) {
      const current = claim(s);
      if (current?.answer && s.answerSince != null && next.legitimacy >= LOW_AUTHORITY) {
        const { ordinary, priorities, rivalry } = reconciliationDelay(s, current);
        const waited = next.turn - s.answerSince;
        if (waited >= ordinary + rivalry && waited < ordinary + rivalry + priorities) delays.priorities++;
        if (waited >= ordinary + priorities && waited < ordinary + priorities + rivalry) delays.rivalry++;
      }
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
  for (const p of party) {
    p.loyal = !local(state, p.id).claimant;
    if (p.returned != null) continue;
    const d = diagnosis.get(p.id);
    const c = claim(local(state, p.id));
    const need = missing(c);
    const reason = !d.authority ? 'Authority never recovered' : c?.answer ?
      (state.legitimacy < LOW_AUTHORITY ? 'Authority fell again' : 'Wait or return queue unfinished') :
      !d.offered.has(need) ? 'No affordable remedy surfaced' :
        !d.tried.has(need) ? 'Available remedy passed over' : 'Remedy attempted, grievance unresolved';
    p.blocker = { reason, need, cause: (c?.waiting ?? c?.cause)?.detail };
  }
  const conflicts = [];
  for (const s of state.shires) {
    const events = s.record.slice(local(opening, s.id).record.length);
    refusals += events.filter(e => e.kind === 'offerRefused').length;
    conflicts.push(...events.filter(e => e.kind === 'rivalRemedy').map(e => ({ turn: e.turn, hearing: e.hearing, winner: e.beneficiary, loser: s.id })));
  }
  return { seedIndex, party, conflicts, repeats, pressure, delays, refusals, legitimacy: state.legitimacy };
}

function summary(runs) {
  const cohort = runs.flatMap(r => r.party);
  const returned = cohort.filter(p => p.returned != null);
  return { defectors: cohort.length, returned: returned.length,
    meanSeasons: returned.length ? +(returned.reduce((n, p) => n + p.returned, 0) / returned.length).toFixed(1) : null,
    loyal: cohort.filter(p => p.loyal).length };
}

const meanLegitimacy = runs => runs.reduce((sum, r) => sum + r.legitimacy, 0) / runs.length;

export function compareReeves() {
  const crises = Array.from({ length: 25 }, (_, i) => crisis(i + 1));
  const results = policies.map(policy => crises.map((state, i) => reign(state, i + 1, policy)));
  console.table(results.map((runs, i) => ({ ruler: policies[i], ...summary(runs),
    reDefections: runs.reduce((n, r) => n + r.repeats.length, 0),
    competingRulings: runs.reduce((n, r) => n + r.conflicts.length, 0),
    priorityDelay: runs.reduce((n, r) => n + r.delays.priorities, 0),
    rivalryDelay: runs.reduce((n, r) => n + r.delays.rivalry, 0),
    refusedOffers: runs.reduce((n, r) => n + r.refusals, 0),
    endAt40: runs.filter(r => r.legitimacy >= LOW_AUTHORITY).length,
    meanFinalLegitimacy: +meanLegitimacy(runs).toFixed(1) })));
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
  const outstanding = attentive.flatMap(r => r.party.filter(p => p.blocker).map(p => ({ ...p.blocker, kind: p.kind, seed: r.seedIndex, shire: p.id })));
  const blockers = [...new Set(outstanding.map(p => p.reason))];
  console.table(kinds.map(kind => ({ kind, ...Object.fromEntries(blockers.map(reason => [reason, outstanding.filter(p => p.kind === kind && p.reason === reason).length])) })));
  for (const p of outstanding) console.log(`  seed #${p.seed}, ${p.shire} (${p.kind}): ${p.reason}${p.need ? ` (${p.need})` : ''}. ${p.cause ?? ''}`);
  console.log('First 20 matched realms');
  console.table(results.map((runs, i) => ({ ruler: policies[i], ...summary(runs.slice(0, 20)),
    meanFinalLegitimacy: +meanLegitimacy(runs.slice(0, 20)).toFixed(1) })));
  const example = attentive.find(r => r.conflicts.length);
  if (example) console.log('A remedy that added a recorded wait for another defector', {
    seedIndex: example.seedIndex, ...example.conflicts[0] });
  const cohort = attentive.flatMap(r => r.party);
  if (!kinds.every(k => cohort.some(p => p.kind === k)) || !cohort.some(p => p.famine) || !cohort.some(p => p.pattern) ||
      !attentive.some(r => r.conflicts.length) || !results.some(runs => runs.some(r => r.repeats.length))) {
    throw new Error('The comparison missed a required grievance, conflict or re-defection.');
  }
  if (summary(results[3]).returned || !results[3].some(r => r.legitimacy >= LOW_AUTHORITY) ||
      !attentive.some(r => r.delays.priorities && r.delays.rivalry) || !results[1].some(r => r.refusals)) {
    throw new Error('The control, political delays or refused-offer checks did not exercise the intended rules.');
  }
  for (const size of [20, crises.length]) {
    const focused = attentive.slice(0, size);
    for (const alternative of results.slice(1, 3)) {
      const comparison = alternative.slice(0, size);
      if (summary(focused).returned - summary(comparison).returned < 6 || meanLegitimacy(focused) - meanLegitimacy(comparison) < 5) {
        throw new Error(`Attentive order did not beat both cheap policies by six returns and five legitimacy over ${size} realms.`);
      }
    }
  }
}
