// Compare land rulings while keeping the rest of the player's decisions identical.
import { advanceSeason, newRealm, petitionDetails, rule } from '../src/realm.js';

function choices(state, petition, policy) {
  if (petition.other) return ['respondent'];
  if (petition.kind === 'land') {
    const owner = state.shires.find(s => s.id === petition.shire);
    const grantCount = owner.record.filter(e => e.kind === 'land' && e.result.endsWith('new plots')).length;
    if (policy === 'once' || policy === 'twice') {
      const limit = policy === 'once' ? 1 : 2;
      return [grantCount < limit ? 'allot' : 'decline', 'decline'];
    }
    const preferred = policy === 'selective' ? (!owner.extraPlots && state.silver >= 50 ? 'allot' : 'decline') : policy;
    return [preferred, 'decline'];
  }
  return {
    grain: ['relief', 'decline'], toll: ['arbitrate', 'uphold'], granary: ['grant', 'relief', 'decline'],
    compensation: ['grant', 'decline'], appeal: ['buyout', 'confirm'],
  }[petition.kind] ?? [];
}

function run(seed, policy) {
  let state = newRealm(0);
  state.seed = seed;
  let grants = 0;
  let shortfalls = 0;
  for (let turn = 0; turn < 120; turn++) {
    for (const petition of [...state.petitions]) {
      if (!state.petitions.some(p => p.id === petition.id)) continue;
      const options = petitionDetails(state, petition).options;
      const affordable = choices(state, petition, policy).find(id =>
        options.some(o => o.id === id && !o.disabled && (o.cost ?? 0) <= state.silver));
      if (!affordable) continue;
      if (petition.kind === 'land' && affordable !== 'decline') grants++;
      state = rule(state, petition.id, affordable);
    }
    state = advanceSeason(state);
    shortfalls += state.shires.filter(s => s.report.shortage > 0).length;
  }
  const households = state.shires.reduce((sum, s) => sum + s.homes, 0);
  return { seed, policy, grants, households, shortfalls, legitimacy: state.legitimacy, silver: state.silver };
}

console.table([614831, 42, 2026, 7, 99].flatMap(seed =>
  ['decline', 'allot', 'town', 'selective', 'once', 'twice'].map(policy => run(seed, policy))));
