// Record positions identify a particular debt, failed work or hearing across saves.
export function grievanceKind(event) {
  if (!event) return;
  if (event.kind === 'failure') return 'work';
  if (event.kind === 'requisition' || event.kind === 'fairDue') return 'debt';
  if (event.kind === 'famine') return 'hunger';
  if (event.kind === 'judgment' && ['lost', 'decline', 'unheard'].includes(event.outcome)) return 'justice';
  if (event.kind === 'land' && ['the commons intact', 'no ruling'].includes(event.result)) return 'land';
  if (event.objection || (event.kind === 'charter' && event.unheard)) return 'road';
  if (event.kind === 'refused' || (event.kind === 'response' &&
      ['delegated', 'unheard', 'refused in favor of a toll charter'].includes(event.answer))) {
    if (event.request === 'compensation') return 'debt';
    if (event.request === 'toll' || (!event.request && event.detail?.includes('toll request'))) return 'road';
    return 'hunger';
  }
}

export function pledgeCause(shire, pledge) {
  const record = shire.record ?? [];
  if (pledge?.cause != null) return record[pledge.cause];
  // Old allegiance entries quote the originating grievance verbatim.
  const before = pledge ? record.slice(0, record.indexOf(pledge)) : record;
  return before.findLast(e => grievanceKind(e) && pledge?.detail.endsWith(e.detail))
    ?? before.findLast(e => grievanceKind(e));
}

export function debtSource(record, cause) {
  return cause.kind === 'response' ? cause.source : record.indexOf(cause);
}

export function outstandingGrain(record, source) {
  const taking = record[source];
  if (!taking) return 0;
  let balance = taking.amount;
  for (const e of record.slice(source + 1)) {
    if (e.source !== source) continue;
    if (e.kind === 'response' && e.request === 'compensation' && e.answer === 'granted') return 0;
    if (e.kind === 'repayment') balance -= e.amount;
  }
  return Math.max(0, balance);
}

export function matchingAnswer(shire, cause, since) {
  const record = shire.record;
  const later = record.slice(since + 1);
  switch (grievanceKind(cause)) {
    case 'debt': {
      const source = debtSource(record, cause);
      if (outstandingGrain(record, source) > 0) return;
      return later.findLast(e => e.source === source && (e.kind === 'repayment' ||
        (e.kind === 'response' && e.request === 'compensation' && e.answer === 'granted')));
    }
    case 'work': {
      const repaired = !shire.worn?.includes(cause.work) && later.findLast(e => e.kind === 'repaired' && e.work === cause.work);
      if (repaired) return repaired;
      // A reeve heard in person can accept a different completed work in the shire.
      if (later.some(localVisit)) {
        return later.findLast(e => e.kind === 'completed' && e.work !== cause.work && !shire.worn?.includes(e.work));
      }
      break;
    }
    case 'justice':
      return later.findLast(e => e.kind === 'judgment' && (e.outcome === 'won' || (e.outcome === 'settle' && e.bench)));
    case 'land': {
      const grant = later.findLast(isGrant);
      if (grant) return grant;
      // The reeve actually opened plots under local terms. A subsequent visit
      // recognizes that settlement while the shire retains its dues.
      const opened = later.findIndex(e => e.kind === 'land' && e.plots > 0);
      if (opened >= 0) return later.slice(opened + 1).find(localVisit);
      break;
    }
    case 'road':
      return later.findLast(e => ['arbitrate', 'buyout'].includes(e.kind) || localVisit(e));
    case 'hunger':
      if (!shire.report?.shortage) return later.findLast(e => immediateFood(e) || (e.kind === 'grantHarvest' && e.grant > since) ||
        (['completed', 'repaired'].includes(e.kind) && e.work === 'granary' && !shire.worn?.includes('granary')));
  }
}

const localVisit = e => e.kind === 'royalResponse' && e.action === 'visit' && e.surcharge < 0;
const immediateFood = e => ['relief', 'grainDelivery'].includes(e.kind);
const fairHearing = e => e.kind === 'judgment' && (e.outcome === 'won' || e.bench);
function keepsFood(shire, e) {
  return (['completed', 'repaired'].includes(e.kind) && e.work === 'granary' && !shire.worn?.includes('granary')) ||
    e.kind === 'grantHarvest' || (e.kind === 'audit' && e.saved > 0);
}

function isGrant(e) {
  return e.kind === 'land' && /^\d+ new plots$/.test(e.result);
}

export function claimantHistory(shire) {
  const record = shire.record ?? [];
  const pledge = record.findLast(e => e.kind === 'allegiance');
  if (!pledge) return;
  const cause = pledgeCause(shire, pledge);
  if (!cause) return;
  const start = record.indexOf(pledge);
  // Earlier versions could recruit a reeve over a debt already paid or work
  // already repaired. Honor the dated receipt even if it predates that pledge.
  const remedyStart = pledge.cause == null ? record.indexOf(cause) : start;
  return { cause, start, remedyStart, kind: grievanceKind(cause) };
}

export function repeatedGrievance(shire, { cause, start, kind }) {
  const lastReturn = shire.record.slice(0, start).findLastIndex(e => e.kind === 'allegiance');
  return shire.record.slice(lastReturn + 1).filter(e => e.turn >= cause.turn - 12 && grievanceKind(e) === kind).length > 1;
}

export function reconciliationDelay(shire, { cause, start, kind }) {
  const record = shire.record;
  const earlier = record.slice(0, start);
  const fresh = record.slice(start + 1);
  const priorReturn = earlier.findLastIndex(e => e.kind === 'allegiance');
  const pattern = earlier.slice(priorReturn + 1).filter(e => e.turn >= cause.turn - 12 && grievanceKind(e) === kind).length;
  const injuries = fresh.filter(grievanceKind);
  const rivalry = fresh.filter(e => e.kind === 'rivalRemedy');
  const priorityDebt = fresh
    .reduce((total, e) => total + (e.kind === 'passedOver' ? (e.hearingWaiting ? 3 : 1) : 0), 0);
  return {
    latestWrong: Math.max(injuries.at(-1)?.turn ?? -1, rivalry.at(-1)?.turn ?? -1),
    ordinary: Math.min(3, Number(cause.kind === 'famine') + Number(pattern > 1) + injuries.length),
    priorities: Math.min(9, priorityDebt),
    rivalry: Math.min(6, 3 * rivalry.length),
  };
}

// A new taking or a second failed work has its own receipt. A fresh refusal
// or adverse judgment reopens that grievance even if an earlier one was answered.
export function reconciliation(shire, history) {
  const { cause, kind, start } = history;
  const first = matchingAnswer(shire, cause, history.remedyStart);
  if (!first) return { waiting: cause };
  let answer = first;
  for (let i = start + 1; i < shire.record.length; i++) {
    const event = shire.record[i];
    if (grievanceKind(event) !== kind || event.kind === 'famine') continue;
    const remedy = matchingAnswer(shire, event, i);
    if (!remedy) return { waiting: event };
    if (remedy.turn >= answer.turn) answer = remedy;
  }
  const later = shire.record.slice(start + 1);
  const hard = cause.kind === 'famine' || repeatedGrievance(shire, history);
  if (hard && kind === 'hunger') {
    const food = later.findLast(immediateFood);
    const stores = later.findLast(e => keepsFood(shire, e));
    if (!food || !stores) return { waiting: cause, need: food ? 'stores' : 'food' };
    return datedPair(food, stores);
  }
  if (kind === 'land' && localVisit(answer)) {
    const plots = later.findLast(e => e.kind === 'land' && e.plots > 0 && e.turn <= answer.turn);
    if (plots) return datedPair(plots, answer);
  }
  if (hard || (kind === 'work' && answer.kind === 'completed')) {
    const hearing = later.findLast(e => {
      if (localVisit(answer)) return fairHearing(e) || ['arbitrate', 'buyout'].includes(e.kind);
      if (localVisit(e)) return true;
      return fairHearing(e) && e.hearing !== answer.hearing && (!fairHearing(answer) || e.outcome !== answer.outcome);
    });
    if (!hearing) return { waiting: cause, need: localVisit(answer) ? 'passage' : 'hearing' };
    return datedPair(hearing, answer);
  }
  return { answer, first };
}

function datedPair(a, b) {
  return a.turn <= b.turn ? { first: a, answer: b } : { first: b, answer: a };
}

export function waitingWords(shire, history, willing, works) {
  if (!history) return 'Tell the Crown to hear our grievance.';
  const { answer, waiting, need } = reconciliation(shire, history);
  if (need === 'stores') return 'We have eaten. Give us sound storage, save grain from spoiling, or let us work fields that can feed us.';
  if (need === 'food') return 'Our households need grain at table as well as a harvest we can keep.';
  if (need === 'passage') return 'You heard us here. Now help our carriers on the road or speak for us in court.';
  if (need === 'hearing') return 'You have acted on our claim. Come hear us yourself, or let us be heard in court.';
  if (answer) return willing ? 'The Crown has acted. Give us time to see whether its word holds.' :
    'You have answered our grievance. Restore the Crown’s standing so I can return.';
  const { kind } = history;
  const cause = waiting ?? history.cause;
  if (kind === 'hunger' && (cause.kind === 'famine' || repeatedGrievance(shire, history))) {
    return 'We need grain for our tables and a way to keep the next harvest. If you take grain from our neighbors, they too will have a claim.';
  }
  if (kind === 'debt') {
    const amount = outstandingGrain(shire.record, debtSource(shire.record, cause));
    return `We are still owed ${amount} grain. Pay for it, or see it returned. Visit us to hear the claim again.`;
  }
  return {
    hunger: 'Send relief, give us a sound granary or grant us fields. We need to see our households fed.',
    work: `Put our ${works[cause.work]?.name.toLowerCase() ?? cause.work} back into service. Or hear us here and finish another work our households can use.`,
    justice: 'Find for us in court, or hear both shires settle at the royal bench.',
    land: 'Grant our households plots, or come recognize the plots we open on our own terms.',
    road: 'Restore safe passage, or come to our shire and hear what the road has cost us.',
  }[kind];
}
