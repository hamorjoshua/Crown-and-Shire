import { grievanceKind } from './allegiance.js';
import { shireInfo } from './realm.js';

const courtEvents = new Set([
  'response', 'judgment', 'refused', 'offerRefused', 'disobedience', 'allegiance',
  'passedOver', 'rivalRemedy', 'relief', 'grainDelivery', 'repayment',
  'land', 'grantHarvest', 'uphold', 'arbitrate', 'buyout', 'confirm', 'royalResponse',
]);

// Sources and answers point into the original record. Keep that order intact.
function courtRecord(shire, petitions) {
  const cited = new Set(petitions.filter(p => p.shire === shire.id).map(p => p.source));
  for (const event of shire.record) {
    cited.add(event.source);
    cited.add(event.cause);
    cited.add(event.answer);
  }
  return shire.record.filter((event, index) => cited.has(index) || event.heard || event.disputed ||
    grievanceKind(event) || courtEvents.has(event.kind));
}

function mergeEntries(primary, supplementary) {
  const key = entry => entry.turn + '|' + entry.detail;
  const seen = new Set(primary.map(key));
  const entries = [...primary];
  for (const entry of supplementary) {
    if (!entry.detail || seen.has(key(entry))) continue;
    seen.add(key(entry));
    entries.push(entry);
  }
  return entries.sort((a, b) => b.turn - a.turn);
}

export function reeveRecord(state, shire) {
  const filed = state.petitions.flatMap(p => {
    const detail = p.shire === shire.id ? p.cause : p.other === shire.id ? p.reply : '';
    return detail ? [{ turn: p.opened, detail }] : [];
  }).reverse();
  const hearings = state.chronicle.filter(e => e.shire === shire.id && e.type === 'petition');
  return mergeEntries(filed, [...courtRecord(shire, state.petitions).reverse(), ...hearings]);
}

export function chronicleEntries(state) {
  const local = state.shires.flatMap(shire => {
    const court = new Set(courtRecord(shire, state.petitions));
    return shire.record.filter(e => !court.has(e)).reverse().map(e => ({
      turn: e.turn, detail: e.detail, title: shireInfo(shire.id).name,
      type: ['commission', 'completed', 'repaired', 'roadOpening'].includes(e.kind) ? 'works' : 'people',
    }));
  });
  return mergeEntries(state.chronicle, local);
}
