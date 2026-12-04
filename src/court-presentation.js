import { REPAIR_AGE, SHIRES, WORKS, claimantRequest, dateLabel, number, petitionDetails, rule, shireInfo, workAge } from './realm.js';
import { forecastSeason } from './observatory.js';

export const range = ({ low, high }) => low === high ? number(low) : `${number(low)}–${number(high)}`;
export const seasons = count => `${count} ${count === 1 ? 'season' : 'seasons'}`;

export const FORECAST_LABELS = { secure: 'Enough grain expected', 'at-risk': 'Could run short', short: 'Shortfall expected' };

function hearingTerms(state, petition, detail) {
  // Use the deadline and costs supplied by the simulation's hearing terms.
  const boundary = detail.hearing.indexOf('. ');
  const deadline = detail.hearing.slice(0, boundary);
  const normal = Number(deadline.match(/\d+/)[0]);
  const charter = petition.kind === 'roadClaim' ? petition.until - state.turn : Infinity;
  const remaining = Math.min(normal, charter);
  const consequence = charter <= normal
    ? 'The charter expires and the dispute is withdrawn.'
    : detail.hearing.slice(boundary + 2).split(' A judgment')[0]
      .replace(/^Without a ruling, /, '').replace(/^Leaving it unheard costs /, 'Lose ');
  const enforcement = detail.hearing.includes('An aggrieved reeve may refuse to enforce the order.')
    ? 'An aggrieved reeve may refuse to enforce the order.' : '';
  return { remaining, consequence: consequence.charAt(0).toUpperCase() + consequence.slice(1), enforcement };
}

export function docketEntries(state) {
  return state.petitions.map(petition => {
    const detail = petitionDetails(state, petition);
    return { petition, detail, ...hearingTerms(state, petition, detail) };
  }).sort((a, b) => a.remaining - b.remaining);
}

export function rulingForecast(state, petition, option, baseline) {
  const ruled = rule(state, petition.id, option.id);
  if (ruled === state) return '<small class="directive-outlook">Forecast unavailable for this ruling.</small>';
  const outcome = forecastSeason(ruled);
  const parties = new Set([petition.shire, petition.other, option.donor, ...SHIRES.map(s => s.id)].filter(Boolean));
  const fields = [['shortage', 'shortfall'], ['closing', 'in store'], ['exports', 'shipped out']];
  const lines = [];
  for (const id of parties) {
    const changes = [];
    for (const [field, label] of fields) {
      const before = baseline.shires[id][field];
      const after = outcome.shires[id][field];
      if (before.low !== after.low || before.high !== after.high) {
        changes.push(`${label} ${range(before)} → ${range(after)}`);
      }
    }
    if (changes.length) lines.push(`<b>${shireInfo(id).name}</b> · ${changes.join(' · ')}`);
  }
  if (!lines.length) lines.push('No change in the grain forecast.');
  return lines.map(line => `<small class="directive-outlook">${line}</small>`).join('');
}

export function attentionGroups(state, forecast) {
  const docket = docketEntries(state);
  const due = docket.filter(entry => entry.remaining <= 1).length;
  const nextDeadline = due ? `${due} must be ruled on this season`
    : docket.length ? `next ruling due in ${seasons(docket[0].remaining)}` : '';
  const risks = state.shires.filter(s => forecast.shires[s.id].risk !== 'secure')
    .sort((a, b) => forecast.shires[b.id].shortage.low - forecast.shires[a.id].shortage.low ||
      forecast.shires[b.id].shortage.high - forecast.shires[a.id].shortage.high);
  const works = state.shires.flatMap(shire => shire.built.map(kind => ({
    id: shire.id, kind, age: workAge(shire, kind, state.turn), worn: shire.worn?.includes(kind),
  }))).filter(work => work.age >= REPAIR_AGE).sort((a, b) => b.age - a.age);
  const reeves = state.shires.filter(s => s.claimant);
  const count = (n, singular, plural) => `${n} ${n === 1 ? singular : plural}`;
  return [
    { id: 'petitions', count: docket.length, label: `${count(docket.length, 'petition', 'petitions')} · ${nextDeadline}` },
    { id: 'forecast', count: risks.length,
      label: `${count(risks.length, 'shire', 'shires')} ${risks.every(s => forecast.shires[s.id].risk === 'short') ? 'forecast short' : 'at risk of shortage'} · ${dateLabel(forecast.turn)}`,
      rows: risks.map(({ id }) => ({ id, detail: `${FORECAST_LABELS[forecast.shires[id].risk]} · ${range(forecast.shires[id].shortage)} grain` })) },
    { id: 'works', count: works.length, label: `${count(works.length, 'work', 'works')} worn or ageing`,
      rows: works.map(w => ({ id: w.id, detail: `${WORKS[w.kind].name} · ${w.worn ? 'Out of service' : 'Ageing'} (${seasons(w.age)})` })) },
    { id: 'reeve', count: reeves.length, label: `${count(reeves.length, 'reeve', 'reeves')} backing the claimant`,
      rows: reeves.map(shire => ({ id: shire.id, detail: claimantRequest(state, shire) })) },
  ];
}
