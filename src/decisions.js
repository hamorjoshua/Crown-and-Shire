// Keep one starting position for overlapping receipts. Replaying the remaining
// orders lets a player retract one ruling without rolling back another shire.
import { catchUp, commission, petitionDetails, repair, rule, setPolicy, takeRoyalAction } from './realm.js';

export const UNDO_MS = 8000;

export function carryOut(state, order) {
  switch (order.action) {
    case 'rule': return rule(state, order.petition, order.value);
    case 'policy': return setPolicy(state, order.value);
    case 'work': return commission(state, order.shire, order.value, order.to);
    case 'repair': return repair(state, order.shire, order.value);
    case 'royal-action': return takeRoyalAction(state, order.shire, order.value);
    case 'away-income': {
      const { savedAt, awayElapsed, at } = order;
      return catchUp({ ...state, savedAt, awayElapsed, awayEnabled: true }, at).state;
    }
    default: return state;
  }
}

export function liveReceipts(journal, turn, now) {
  if (journal?.base?.turn !== turn || !Array.isArray(journal.orders)) return [];
  return journal.orders.filter(order => order.id && now >= order.at && now < order.at + UNDO_MS);
}

// In particular, removing relief must not silently make a later requisition
// take a different quantity of grain or take it from a different neighbor.
function rulingTerms(state, order) {
  const petition = state.petitions.find(item => item.id === order.petition);
  const choice = petition && petitionDetails(state, petition).options.find(option => option.id === order.value);
  if (!choice || choice.disabled) return null;
  const { cost, donor, amount, plots, refusal, redress, adverse, bench } = choice;
  return JSON.stringify({ cost, donor, amount, plots, refusal, redress, adverse, bench });
}

export function recordOrder(journal, before, order) {
  if (!liveReceipts(journal, before.turn, order.at).length) {
    if (!order.id) return null;
    journal = { base: structuredClone(before), orders: [] };
  }
  const entry = order.action === 'rule' ? { ...order, terms: rulingTerms(before, order) } : order;
  return { base: journal.base, orders: [...journal.orders, entry] };
}

export function retractOrder(state, journal, id, now) {
  const receipt = liveReceipts(journal, state.turn, now).find(order => order.id === id);
  if (!receipt) return null;
  let restored = journal.base;
  const orders = journal.orders.filter(order => order !== receipt);
  for (const order of orders) {
    if (order.action === 'rule' && rulingTerms(restored, order) !== order.terms) {
      return { blocked: true, dependentReceipt: order.id };
    }
    const next = carryOut(restored, order);
    // A later order may have spent money from this ruling. Keep both intact
    // until the dependent order is withdrawn. Re-selecting a policy is harmless.
    if (next === restored && order.action !== 'policy') return { blocked: true, dependentReceipt: order.id };
    restored = next;
  }
  const remaining = { base: journal.base, orders };
  return {
    state: { ...restored, speed: state.speed, resumeSpeed: state.resumeSpeed,
      elapsed: state.elapsed, savedAt: state.savedAt, awayEnabled: state.awayEnabled, awayElapsed: state.awayElapsed },
    journal: liveReceipts(remaining, state.turn, now).length ? remaining : null,
    receipt,
  };
}
