import { advanceSeason, commission, LOW_AUTHORITY, newRealm, petitionDetails, repair, rule, takeRoyalAction } from '../src/realm.js';
import { claimantHistory, reconciliation } from '../src/allegiance.js';

const local = (state, id) => state.shires.find(s => s.id === id);

// Inherited weak realm. The opening rulings and the worn market produce the
// grievances through normal play before all three rulers inherit the same save.
function crisis(seed) {
  let state = newRealm(0, seed);
  state.turn = 31;
  state.legitimacy = 28;
  state.silver = 180;
  for (const p of state.petitions) p.opened = state.turn;
  const hill = local(state, 'highfell');
  hill.built.push('market');
  hill.serviced = { market: 0 };
  state = rule(state, 'reedmere-grain-0', 'requisition');
  state = rule(state, 'greenholt-toll-0', 'decline');
  for (let i = 0; i < 3; i++) state = advanceSeason(state);
  return state;
}

function govern(state, policy) {
  const attentive = policy === 'Answer grievances';
  if (attentive) {
    for (const shire of state.shires.filter(s => s.claimant)) {
      const history = claimantHistory(shire);
      const { kind } = history;
      const { waiting: cause } = reconciliation(shire, history);
      if (!cause) continue;
      if (kind === 'work') state = repair(state, shire.id, cause.work);
      if (kind === 'road' || kind === 'debt') state = takeRoyalAction(state, shire.id, 'visit');
      if (kind === 'hunger') state = commission(state, shire.id, 'granary');
    }
  }
  for (const p of [...state.petitions]) {
    if (!state.petitions.some(open => open.id === p.id)) continue;
    const parties = [local(state, p.shire), ...(p.other ? [local(state, p.other)] : [])];
    if (policy === 'Ignore defectors' && parties.some(s => s.claimant)) continue;
    const history = parties.map(s => s.claimant ? claimantHistory(s)?.kind : null);
    const preferences = ['settle', 'allot', 'grant', 'relief', 'arbitrate', 'buyout', 'confirm', 'uphold', 'respondent'];
    if (attentive && p.other) {
      if (history[0] === 'debt' && p.kind === 'repayment') preferences.unshift('claimant');
      else if (history.includes('justice')) preferences.unshift(history[0] === 'justice' ? 'claimant' : 'respondent');
    }
    const options = petitionDetails(state, p).options;
    const answer = preferences.find(id => options.some(o => o.id === id && !o.disabled && (o.cost ?? 0) <= state.silver)
      && (attentive || !targetsGrievance(p, id, history)));
    if (answer) state = rule(state, p.id, answer);
  }
  return state;
}

// The authority-only ruler buys helpful rulings elsewhere and also hears
// defectors on unrelated matters. Both active rulers use the same budget.
function targetsGrievance(p, id, [first, other]) {
  if (p.other) return (first === 'debt' && p.kind === 'repayment' && ['claimant', 'settle'].includes(id))
    || (first === 'justice' && ['claimant', 'settle'].includes(id))
    || (other === 'justice' && ['respondent', 'settle'].includes(id));
  if (p.kind === 'compensation') return first === 'debt' && id === 'grant';
  if (['grain', 'granary'].includes(p.kind)) return first === 'hunger' && ['relief', 'grant'].includes(id);
  if (p.kind === 'land') return ['land', 'hunger'].includes(first) && ['allot', 'town'].includes(id);
  return first === 'road' && ['arbitrate', 'buyout'].includes(id);
}

export function compareReeves() {
  const policies = ['Answer grievances', 'Restore authority only', 'Ignore defectors'];
  const rows = policies.map(policy => {
    let defectors = 0, returned = 0, elapsed = 0, restored = 0, legitimacy = 0, loyal = 0;
    for (let i = 1; i <= 20; i++) {
      let state = crisis(Math.imul(i, 2654435761) >>> 0);
      const cohort = state.shires.filter(s => s.claimant).map(s => ({ id: s.id, joined: s.record.findLast(e => e.side === 'claimant').turn }));
      defectors += cohort.length;
      let regained = false;
      for (let t = 0; t < 40; t++) {
        state = advanceSeason(govern(state, policy));
        regained ||= state.legitimacy >= LOW_AUTHORITY;
      }
      for (const { id, joined } of cohort) {
        const s = local(state, id);
        const back = s.record.find(e => e.side === 'crown' && e.turn >= joined);
        if (back) { returned++; elapsed += back.turn - joined; }
        if (!s.claimant) loyal++;
      }
      restored += Number(regained);
      legitimacy += state.legitimacy;
    }
    return { policy, defectors, returned, meanSeasonsToReturn: returned ? +(elapsed / returned).toFixed(1) : null,
      loyalAtEnd: loyal, restoredRealms: restored, meanFinalLegitimacy: +(legitimacy / 20).toFixed(1) };
  });
  console.table(rows);
  const [attentive, authority, ignore] = rows;
  if (!attentive.defectors || attentive.returned <= attentive.defectors / 2 ||
      authority.restoredRealms <= 10 || authority.returned >= attentive.returned / 2 ||
      ignore.returned >= attentive.returned / 2) {
    throw new Error('The matched crisis no longer distinguishes targeted remedies from restored authority and neglect.');
  }
}
