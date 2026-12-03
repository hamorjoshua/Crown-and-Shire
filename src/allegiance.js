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
    case 'work':
      if (!shire.worn?.includes(cause.work)) return later.findLast(e => e.kind === 'repaired' && e.work === cause.work);
      break;
    case 'justice':
      return later.findLast(e => e.kind === 'judgment' && (e.outcome === 'won' || (e.outcome === 'settle' && e.bench)));
    case 'land':
      return later.findLast(isGrant);
    case 'road':
      return later.findLast(e => ['arbitrate', 'buyout'].includes(e.kind) ||
        (e.kind === 'royalResponse' && e.action === 'visit' && e.surcharge < 0));
    case 'hunger':
      if (!shire.report?.shortage) return later.findLast(e => e.kind === 'relief' || (e.kind === 'grantHarvest' && e.grant > since) ||
        (['completed', 'repaired'].includes(e.kind) && e.work === 'granary' && !shire.worn?.includes('granary')));
  }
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
  return { answer, first };
}

export function waitingWords(shire, history, willing, works) {
  if (!history) return 'Tell the Crown to hear our grievance.';
  const { answer, waiting } = reconciliation(shire, history);
  if (answer) return willing ? 'The Crown has acted. Give us time to see whether its word holds.' :
    'You have answered our grievance. Restore the Crown’s standing so I can return.';
  const { kind } = history;
  const cause = waiting ?? history.cause;
  if (kind === 'debt') {
    const amount = outstandingGrain(shire.record, debtSource(shire.record, cause));
    return `We are still owed ${amount} grain. Pay for it, or see it returned. Visit us to hear the claim again.`;
  }
  return {
    hunger: 'Send relief, give us a sound granary or grant us fields. We need to see our households fed.',
    work: `Put our ${works[cause.work]?.name.toLowerCase() ?? cause.work} back into service. The promise of repairs has worn thin.`,
    justice: 'Find for us in court, or hear both shires settle at the royal bench.',
    land: 'Give our households the plots they came to court for.',
    road: 'Restore safe passage, or come to our shire and hear what the road has cost us.',
  }[kind];
}
