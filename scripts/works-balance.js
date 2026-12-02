// Compare investments under the same court policy and budget over 80 live seasons.
import {
  advanceSeason, commission, goodCommons, newRealm, petitionDetails, repair,
  rule, shireInfo, shireRoutes, workAge,
} from '../src/realm.js';

function hearPetitions(state) {
  for (const petition of [...state.petitions]) {
    if (!state.petitions.some(p => p.id === petition.id)) continue;
    const options = petitionDetails(state, petition).options;
    const preferences = petition.other ? ['settle', 'respondent'] :
      ['allot', 'relief', 'arbitrate', 'buyout', 'grant', 'confirm', 'requisition', 'uphold', 'decline'];
    const answer = preferences.find(id => options.some(o => o.id === id && !o.disabled && (o.cost ?? 0) <= state.silver));
    if (answer) state = rule(state, petition.id, answer);
  }
  return state;
}

function investment(state, shire) {
  const { id, report } = shire;
  if (id === 'thornabbey' && report?.sent >= 8 && shireRoutes(state, id).some(r => r.trust >= 3)) return ['fair'];
  if (id === 'kingsbridge' && state.shires.some(s => s.record.filter(e => e.kind === 'judgment').length >= 2)) return ['court'];
  if (id === 'greenholt' && state.shires.some(s => shireInfo(id).neighbors.includes(s.id)
    && s.built.some(kind => workAge(s, kind, state.turn) >= 20))) return ['timber'];
  if (id === 'highfell' && shire.extraPlots && goodCommons(shire) < 6) return ['terraces'];
  if (['reedmere', 'barleywick'].includes(id) && shire.grain > 50 && state.lastRot) {
    return [shire.built.includes('granary') ? 'kiln' : 'granary'];
  }
  if (report?.shortage && report.bought) {
    const bottleneck = shireRoutes(state, id).find(r => report.partners.some(p => p.id === r.id && p.grain >= r.capacity));
    if (bottleneck) return ['road', bottleneck.id];
  }
}

function run(seed) {
  let state = newRealm(0, seed);
  for (let season = 0; season < 80; season++) {
    state = hearPetitions(state);
    for (const shire of state.shires) {
      if (state.silver < 65) break;
      for (const kind of shire.built) {
        if (workAge(shire, kind, state.turn) >= 24) state = repair(state, shire.id, kind);
      }
      const next = investment(state, shire);
      if (next && state.silver >= 65) state = commission(state, shire.id, ...next);
    }
    state = advanceSeason(state);
  }
  const works = state.shires.filter(s => s.built.length).map(s => `${s.id} (${s.built.join(', ')})`);
  return { seed, legitimacy: state.legitimacy, households: state.shires.reduce((sum, s) => sum + s.homes, 0), works: works.join(' / ') };
}

console.table([614831, 42, 2026, 7, 99].map(run));
