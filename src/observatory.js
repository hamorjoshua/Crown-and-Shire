import { advanceSeason, gameStats, nextSeasonWeather, number, petitionDetails, rule, shireInfo, WORKS } from './realm.js';

function spread(values) {
  return { low: Math.min(...values), high: Math.max(...values) };
}

function labelRange({ low, high }) {
  return low === high ? String(low) : `${low}–${high}`;
}

export function forecastSeason(state) {
  const outcomes = [...new Set(nextSeasonWeather(state))].map((weather) => advanceSeason(state, { weather }));

  const shires = Object.fromEntries(state.shires.map((shire, index) => {
    const reports = outcomes.map((outcome) => outcome.shires[index].report);
    const { eaten, demand, shortage: sampleShortage } = reports[0];
    const shortage = spread(reports.map((report) => report.shortage));
    const possiblePartners = new Map();
    for (const report of reports) {
      for (const partner of report.partners) {
        const previous = possiblePartners.get(partner.id);
        if (!previous || previous.grain < partner.grain) possiblePartners.set(partner.id, partner);
      }
    }
    return [shire.id, {
      opening: shire.grain,
      harvest: spread(reports.map((report) => report.harvest)),
      imports: spread(reports.map((report) => report.bought)),
      exports: spread(reports.map((report) => report.sent)),
      closing: spread(reports.map((report) => report.closing)),
      partners: [...possiblePartners.values()].sort((a, b) => b.grain - a.grain),
      need: demand ?? eaten + sampleShortage,
      shortage,
      risk: shortage.low > 0 ? 'short' : shortage.high > 0 ? 'at-risk' : 'secure',
    }];
  }));

  return { turn: state.turn + 1, shires };
}

function changedRange(before, after) {
  return before.low !== after.low || before.high !== after.high;
}

function winterShortfall(state, shireId, seasons) {
  let scenarios = [state];
  for (let season = 0; season < seasons; season++) {
    scenarios = scenarios.flatMap((realm) => [...new Set(nextSeasonWeather(realm))]
      .map((weather) => advanceSeason(realm, { weather })));
  }
  return spread(scenarios.map((realm) => realm.shires.find(({ id }) => id === shireId).report.shortage));
}

export function choiceOutlook(state, petition, current = forecastSeason(state)) {
  const { options } = petitionDetails(state, petition);
  const name = shireInfo(petition.shire).name;
  const untilWinter = 3 - (state.turn % 4);
  let baselineWinter;
  const forecasts = {};
  for (const option of options) {
    const ruled = rule(state, petition.id, option.id);
    if (ruled === state) continue;
    const future = forecastSeason(ruled);
    const affected = [...new Set([petition.shire, option.donor, ...Object.keys(current.shires)].filter(Boolean))];
    const atRisk = affected.find((id) => changedRange(current.shires[id].shortage, future.shires[id].shortage));
    if (atRisk) {
      forecasts[option.id] = `Next season’s projected grain shortfall in ${shireInfo(atRisk).name} goes from ${labelRange(current.shires[atRisk].shortage)} to ${labelRange(future.shires[atRisk].shortage)}.`;
      continue;
    }
    const before = current.shires[petition.shire];
    const after = future.shires[petition.shire];
    if (petition.kind === 'grain' && option.id !== 'decline' && untilWinter >= 2 && before.shortage.high === 0) {
      baselineWinter ??= winterShortfall(state, petition.shire, untilWinter);
      const projectedWinter = winterShortfall(ruled, petition.shire, untilWinter);
      if (changedRange(baselineWinter, projectedWinter)) {
        forecasts[option.id] = `In winter, ${name}’s projected grain shortfall changes from ${labelRange(baselineWinter)} to ${labelRange(projectedWinter)}. `
          + 'This assumes no further rulings.';
        continue;
      }
    }
    const change = petition.kind === 'toll'
      ? [before.exports, after.exports, 'grain shipped to neighbors']
      : [before.closing, after.closing, 'grain left in store'];
    if (changedRange(change[0], change[1])) {
      forecasts[option.id] = `Next season, ${name} is projected to have ${labelRange(change[1])} ${change[2]}, compared with ${labelRange(change[0])} under current conditions.`;
    }
  }
  return forecasts;
}

export function summarizeAbsence(before, after, seasons) {
  const headline = `${number(seasons)} ${seasons === 1 ? 'season passed' : 'seasons passed'} while you were away`;
  const details = [];
  const shortages = after.shires.filter((shire) => shire.report?.shortage > 0)
    .sort((a, b) => b.report.shortage - a.report.shortage);

  if (shortages.length) {
    const hardest = shortages[0];
    details.push(`${shireInfo(hardest.id).name} was ${hardest.report.shortage} grain short last season${shortages.length > 1 ? `, and ${shortages.length - 1} other ${shortages.length === 2 ? 'shire ran' : 'shires ran'} short` : ''}.`);
  } else if (after.summary) {
    details.push(`All six shires met their grain needs last season${after.summary.imported ? `, helped by ${after.summary.imported} grain traded between neighbors` : ''}.`);
  }

  const completed = after.shires.flatMap((shire) => {
    const alreadyBuilt = before.shires.find(({ id }) => id === shire.id)?.built ?? [];
    return shire.built.filter((id) => !alreadyBuilt.includes(id)).map((id) => ({ shire, work: WORKS[id] }));
  });
  if (completed.length) {
    const [{ shire, work }] = completed;
    const suffix = completed.length > 1 ? `. ${completed.length - 1} other ${completed.length === 2 ? 'project finished' : 'projects finished'}` : '';
    details.push(`${shireInfo(shire.id).name} finished its ${work.name.toLowerCase()}${suffix}.`);
  }

  const localNews = after.chronicle.find((entry) => entry.turn > before.turn && ['people', 'petition', 'ruling'].includes(entry.type));
  if (localNews) details.push(`${localNews.title}. ${localNews.detail}`);

  if (details.length < 3) {
    const oldTotals = gameStats(before);
    const newTotals = gameStats(after);
    const silver = newTotals.silver - oldTotals.silver;
    const homes = newTotals.homes - oldTotals.homes;
    const changes = [
      homes ? `${number(Math.abs(homes))} ${homes > 0 ? 'more' : 'fewer'} households` : '',
      silver ? `${number(Math.abs(silver))} ${silver > 0 ? 'more' : 'less'} silver in the treasury` : '',
    ].filter(Boolean);
    if (changes.length) details.push(`The realm has ${changes.join(' and ')}.`);
  }

  const petition = shortages.map((shire) =>
    after.petitions.find((item) => item.shire === shire.id && item.kind === 'grain')).find(Boolean)
    ?? after.petitions.find((item) => item.opened > before.turn)
    ?? after.petitions[0];
  return { headline, details, petitionId: petition?.id };
}
