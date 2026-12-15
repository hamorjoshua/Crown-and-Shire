import { REALM } from './current-realm.js';
import {
  FRANCHISE_REVENUE, FRANCHISE_TOLL, HIGH_AUTHORITY, LOW_AUTHORITY, SAFE_PASSAGE_CAPACITY,
  WORKS, addEntry, allowsWork, clamp, dateLabel, getShire, householdCapacity,
  inForce, inService, needs, reeveTitle, remember, ruleTools, shireInfo, siteOf,
} from './realm-state.js';
import {
  choose, delegatedGrain, disputeSubject, grainPlea, homeOf, households, judgment,
  seasonOf, upper, voice, when,
} from './prose.js';
import {
  fertilePlots, fieldCrop, goodCommons, remainingCommons, roadToll, routeKey,
  winterFodder, workedFarmland,
} from './trade.js';
import { claimantHistory, debtSource, outstandingGrain, reconciliation } from './allegiance.js';

const benchName = () => shireInfo(siteOf('court'))?.name;

const PETITION_SEASONS = 3;
const UNHEARD_COST = 4;
const DELEGATION_COST = 1;
const SEED_RESERVE_SEASONS = 4;
const EMBARGO_SEASONS = 3;
const SAFE_PASSAGE_SEASONS = 4;
const TOLL_SEASONS = 6;
const CHARTER_BUYOUT = 12;
// What the Crown pays for relief grain. A realm where grain is dear sets its own price (reliefCost in its pack).
const RELIEF_COST = REALM.reliefCost ?? 24;
// The standing relief earns when no reeve backs the claimant. A harsh realm can grant less (reliefLegitimacy).
const RELIEF_LEGITIMACY = REALM.reliefLegitimacy ?? 4;

function landClaimChange(shire, turn) {
  const last = shire.lastLandClaim;
  if (!last) return '';
  const capacity = householdCapacity(shire);
  if (shire.report.shortage >= last.shortage + 3) return ` The shortfall at ${shireInfo(shire.id).name} has grown ${last.shortage ? `from ${last.shortage} to ${shire.report.shortage} grain` : `to ${shire.report.shortage} grain this ${seasonOf(turn)}`}.`;
  if (shire.homes >= last.homes + Math.ceil(capacity / 10)) return ` Households have risen from ${last.homes} to ${shire.homes} since the last claim.`;
  if (capacity > last.capacity && shire.homes === capacity && shire.grain >= needs(shire)) return ` Every new plot in ${shireInfo(shire.id).name} is occupied and our bins still hold ${shire.grain} grain.`;
  if (shire.report.settled && shire.grain >= last.grain + needs(shire) / 2) return ` New households settled as our stores grew.`;
  return null;
}

function pressForLand(state) {
  for (const s of state.shires) {
    s.landPressure = s.homes >= householdCapacity(s) * 0.9 ? (s.landPressure ?? 0) + 1 : 0;
  }
  if (state.petitions.some(p => p.kind === 'land')) return;
  const shire = state.shires.filter(s => s.landPressure >= 8 && remainingCommons(s) > 0)
    .sort((a, b) => b.landPressure - a.landPressure).find(s => landClaimChange(s, state.turn) !== null);
  if (!shire) return;
  const capacity = householdCapacity(shire);
  const prior = shire.record?.findLast(e => e.kind === 'land');
  const name = shireInfo(shire.id).name;
  const home = homeOf(shire);
  const spare = capacity - shire.homes;
  const detail = choose(state.turn + shire.homes, [
    `I have counted ${shire.homes} households in ${name}.${spare > 0 ? ' There are few plots left for another family.' : ' Every plot has a household on it.'}`,
    spare > 0 ? `Our families in ${name} have all but filled the land already open to them.` : `We have settled the last of the open plots in ${name}.`,
    `Among ${home} there is little room left for new homes.`,
    `We have land for ${capacity} households in ${name}, and ${shire.homes} already live here.`,
  ]) + landClaimChange(shire, state.turn);
  const plots = Math.min(remainingCommons(shire), Math.ceil(shire.homes / 12));
  shire.lastLandClaim = { capacity, homes: shire.homes, shortage: shire.report.shortage, grain: shire.grain };
  if (state.legitimacy < LOW_AUTHORITY) {
    const localPlots = shire.grain >= needs(shire) ? Math.ceil(plots / 2) : 0;
    shire.extraPlots = (shire.extraPlots ?? 0) + localPlots;
    shire.localDuesUntil = state.turn + 6;
    shire.landPressure = 0;
    const decision = localPlots ? `opens ${localPlots} ${localPlots === 1 ? 'plot' : 'plots'} locally` : 'protects the existing commons because stores are below a season’s demand';
    const cause = `${detail} This ${seasonOf(state.turn)} our reeve ${decision} and keeps the local dues.`;
    remember(state, shire, 'land', cause, { result: 'a local settlement', plots: localPlots });
    addEntry(state, 'ruling', 'The shire settles its own land claim', cause, shire.id);
    return;
  }
  const ask = choose(plots + state.turn, [
    `Grant us ${plots} ${plots === 1 ? 'plot' : 'plots'} on the commons.`,
    'Give our families leave to break new ground.',
    `Let us take up enough common land for another ${households(plots)}.`,
    prior ? `Hear our land claim again and give us leave to work the commons.` : 'Send a surveyor to lay out new plots for us.',
  ]);
  const cause = detail + ' ' + ask;
  state.petitions.push({ id: `land-${shire.id}-${state.turn}`, kind: 'land', opened: state.turn,
    shire: shire.id, plots, cause, charter: state.legitimacy >= HIGH_AUTHORITY && !shire.charteredPlots });
  const headline = prior ? `${name} renews its land claim` : choose(state.turn + shire.homes, [
    `${name} asks for common land`, `New ground for ${name}`, `The commons come before the court`,
  ]);
  addEntry(state, 'petition', headline, cause, shire.id);
}

export function activeClaim(shire) {
  const history = shire.claimant && claimantHistory(shire);
  return history ? { ...history, ...reconciliation(shire, history) } : null;
}

function recordRivalRemedy(state, shire, beneficiary, hearing, current) {
  if (hearing && current.some(e => e.kind === 'rivalRemedy' && e.hearing === hearing)) return;
  const subject = disputeSubject(hearing?.split('-')[0]);
  const detail = subject ? `The Crown answered ${shireInfo(beneficiary).name} at our expense over ${subject} in ${when(state.turn)}. We had to yield while our own claim still waited.`
    : `In ${when(state.turn)} the Crown answered ${shireInfo(beneficiary).name} at our expense while we still waited for redress.`;
  state.legitimacy = Math.max(0, state.legitimacy - 1);
  remember(state, shire, 'rivalRemedy', detail, { beneficiary, hearing });
  addEntry(state, 'people', `${shireInfo(shire.id).name} holds back from the Crown`, detail, shire.id);
}

export function recordRemedy(state, beneficiaries, { adverse = [], hearing, before = state } = {}) {
  if (!beneficiaries.length) return;
  const first = shireInfo(beneficiaries[0]).name;
  for (const shire of state.shires) {
    const history = shire.claimant && claimantHistory(shire);
    if (!history) continue;
    const current = shire.record.slice(history.start + 1);
    if (beneficiaries.includes(shire.id)) {
      shire.remedyOfferedAt = state.turn;
    } else if (adverse.includes(shire.id)) {
      recordRivalRemedy(state, shire, beneficiaries[0], hearing, current);
    } else if (state.turn - (shire.remedyOfferedAt ?? -Infinity) > 2 && !reconciliation(shire, history).answer) {
      const prior = current.findLast(e => e.kind === 'passedOver');
      if (prior?.turn === state.turn) continue;
      const due = before.petitions.some(p => (p.shire === shire.id || p.other === shire.id) &&
        petitionDetails(before, p).options.some(o => o.redress?.includes(shire.id) && !o.disabled && (o.cost ?? 0) <= before.silver));
      if (due || !prior || state.turn - prior.turn >= 4) {
        const subject = { hunger: 'bread for our households', land: 'a grant of land', justice: 'another hearing',
          work: 'a working ' + (WORKS[history.cause.work]?.name.toLowerCase() ?? 'building'), road: 'passage for our carts', debt: 'repayment of our grain' }[history.kind];
        const detail = choose(state.turn + current.length, [
          `You heard ${first} before us in ${when(state.turn)}, and we are still waiting for ${subject}.`,
          `While you dealt with ${first}, who was to answer ${homeOf(shire)} about ${subject}?`,
          `I brought our claim for ${subject} to court, but it was ${first} that received an answer.`,
          `${first} has had a hearing. I am still asking for ${subject}.`,
        ]);
        if (due && !prior) {
          state.legitimacy = Math.max(0, state.legitimacy - 1);
          addEntry(state, 'people', `${shireInfo(shire.id).name} objects to being passed over`, detail, shire.id);
        }
        remember(state, shire, 'passedOver', detail, { beneficiary: beneficiaries[0], hearingWaiting: due });
      }
    }
  }
}

function granaryProvided(shire) {
  return shire.built.includes('granary') || shire.project?.kind === 'granary';
}

const requestNames = { granary: 'Granary grant', compensation: 'Grain compensation', toll: 'Safe passage' };

// Use the original hearing's evidence even when the shire has since recovered.
function hearingEvidence(event) {
  if (!event) return null;
  if (event.kind === 'received' && event.from && event.households) {
    const arrivals = `${households(event.households)} from ${shireInfo(event.from).name}`;
    return choose(event.turn, [`we took in ${arrivals}`, `we found homes for ${arrivals}`, `we shared our stores with ${arrivals}`]);
  }
  if (event.kind === 'lost' && event.households) return event.to
    ? `${households(event.households)} left us for ${shireInfo(event.to).name}`
    : `hunger drove ${households(event.households)} beyond the realm`;
  if (event.kind === 'requisition' && event.amount && event.to) {
    const road = event.road?.split('-').map(id => shireInfo(id).name).join('–');
    return `you took ${event.amount} grain for ${shireInfo(event.to).name}${road ? ` and closed the ${road} road` : ''}`;
  }
  if (event.kind === 'audit' && event.saved) return `your inquiry salvaged ${event.saved} grain from the bins`;
  if (event.kind === 'fairDue' && event.amount) return `${shireInfo(event.to ?? siteOf('fair')).name}’s grain fair kept ${event.amount} grain from our shipment`;
  if (event.kind === 'relief') return 'you bought us relief grain and set aside seed';
  if (event.kind === 'completed' && WORKS[event.work]) return `we finished the ${WORKS[event.work].name.toLowerCase()}`;
  if (event.kind === 'arbitrate') return 'you opened the road for our carriers';
  if (event.kind === 'charter') return 'we came to the end of our toll charter';
  return null;
}

function openReeveHearing(state, shire) {
  if (state.petitions.some(p => p.shire === shire.id && p.source != null)) return;
  // A royal visit can bring an old, still unpaid taking back to the existing compensation hearing.
  if (shire.claimant && state.legitimacy >= LOW_AUTHORITY && shire.record?.some(e =>
      e.kind === 'royalResponse' && e.turn === state.turn && e.action === 'visit' && e.surcharge < 0)) {
    const history = claimantHistory(shire);
    if (history?.kind === 'debt') {
      const waiting = reconciliation(shire, history).waiting;
      const source = debtSource(shire.record, waiting ?? history.cause);
      if (outstandingGrain(shire.record, source) && !state.petitions.some(p => p.shire === shire.id && p.debt === source)) {
        shire.record[source].heard = true;
        const cause = `I raised our unpaid claim when you visited. In ${when(shire.record[source].turn)} ${hearingEvidence(shire.record[source]) ?? 'we supplied grain for which we are still owed payment'}. ${upper(voice(shire, 'compensation', state.turn))}.`;
        state.petitions.push({ kind: 'compensation', shire: shire.id, id: `compensation-${shire.id}-${state.turn}`, source, opened: state.turn, cause });
        addEntry(state, 'petition', 'The reeve renews the compensation claim', cause, shire.id);
        return;
      }
    }
  }
  const trade = shire.report.bought + shire.report.sent;
  const answers = shire.record?.filter(e => e.kind === 'response') ?? [];
  const lossHearings = answers.filter(e => shire.record[e.source]?.kind === 'lost');
  const lostGranary = lossHearings.findLast(e => (e.request ?? 'granary') === 'granary');
  const seekRoad = lostGranary && lostGranary.answer !== 'granted';
  const roadAvailable = !inForce(shire.safePassageUntil, state.turn) && !inForce(shire.tollFranchiseUntil, state.turn)
    && !state.petitions.some(p => p.shire === shire.id && p.kind === 'toll');
  const granaryHarvest = shire.record?.findLast(e => e.kind === 'completed' && e.work === 'granary');
  const reliefRoad = granaryHarvest && !answers.some(e => e.request === 'toll' && shire.record[e.source]?.kind === 'relief');
  const lastGranary = answers.findLast(e => (e.request == null || e.request === 'granary') &&
    ['received', 'lost', 'relief', 'completed'].includes(shire.record[e.source]?.kind));
  const source = shire.record?.findLastIndex(event => {
    const age = state.turn - event.turn;
    const roadRuling = event.kind === 'arbitrate' || event.kind === 'charter';
    if (event.heard || age < 1 || age > (roadRuling ? 12 : 8)) return false;
    if (['requisition', 'fairDue'].includes(event.kind)) return true;
    if (roadRuling) {
      const expired = event.kind === 'arbitrate'
        ? event.turn + SAFE_PASSAGE_SEASONS === shire.safePassageUntil && age > SAFE_PASSAGE_SEASONS
        : event.turn === shire.tollFranchiseUntil && age >= 4;
      // A renewal settles this agreement. A fresh toll dispute can create another.
      const renewal = answers.some(e => e.turn === event.turn && e.answer === 'granted' &&
        (e.request === 'toll' || ['arbitrate', 'charter'].includes(shire.record[e.source]?.kind)));
      return expired && roadAvailable && trade > 0 && !renewal;
    }
    if (event.kind === 'relief' && reliefRoad && event.turn >= granaryHarvest.turn) {
      return roadAvailable && shire.report.bought > 0;
    }
    if (event.kind === 'lost' && seekRoad) {
      return roadAvailable && event.turn > lostGranary.turn && shire.report.bought > 0 &&
        !lossHearings.some(e => e.request === 'toll');
    }
    if (shire.project || granaryProvided(shire)) return false;
    if (lastGranary && (event.turn <= lastGranary.turn || state.turn - lastGranary.turn < 8)) return false;
    if (event.kind === 'audit') return event.loss > 0 && age <= 3;
    if (event.kind === 'received') return age <= 4;
    return age >= 2 && (shire.report.loss > 0 || state.turn % 4 === 2 || shire.report.shortage > 0) && (event.kind === 'lost' || event.kind === 'relief' ||
      (event.kind === 'completed' && shire.report.loss > 0));
  });
  if (source == null || source < 0) return;
  const event = shire.record[source];
  event.heard = true;
  const lossRoad = event.kind === 'lost' && seekRoad;
  const afterGranary = event.kind === 'relief' && reliefRoad && event.turn >= granaryHarvest.turn;
  let kind = 'granary';
  if (['requisition', 'fairDue'].includes(event.kind)) kind = 'compensation';
  if (lossRoad || afterGranary || ['arbitrate', 'charter'].includes(event.kind)) kind = 'toll';
  const evidence = hearingEvidence(event);
  const background = afterGranary ? `Our granary was finished in ${when(granaryHarvest.turn)}, yet we needed relief again.` :
    lossRoad ? `Our granary plea went ${lostGranary.answer} in ${when(lostGranary.turn)}.` :
    evidence ? `In ${when(event.turn)} ${evidence}.` : `I brought our claim before you in ${when(event.turn)}.`;
  const appeal = voice(shire, kind, state.turn);
  const cause = choose(state.turn + source, [
    `${background} This ${seasonOf(state.turn)}, ${appeal}.`,
    `${background} For the people I represent in ${shireInfo(shire.id).name}, ${appeal}.`,
    `${background} When you hear our claim this ${seasonOf(state.turn)}, ${appeal}.`,
  ]);
  const reeve = shireInfo(shire.id).reeve;
  state.petitions.push({ id: `${shire.id}-${kind}-${state.turn}`, shire: shire.id, opened: state.turn, kind, source, cause });
  const headline = kind === 'granary' ? choose(state.turn + source, [
    `Reeve ${reeve} asks for a granary`, `A storehouse for ${shireInfo(shire.id).name}`, `Keeping the harvest at ${shireInfo(shire.id).name}`,
  ]) : `Reeve ${reeve} requests ${requestNames[kind].toLowerCase()}`;
  addEntry(state, 'petition', headline, cause, shire.id);
}

const requestSubject = { granary: 'a granary', compensation: 'payment for our grain', toll: 'free passage' };

export function grievanceAccount(shire, response) {
  const source = shire.record?.[response.source];
  const taking = source && ['fairDue', 'requisition'].includes(source.kind);
  const request = response.request ?? (taking ? 'compensation' : ['charter', 'arbitrate'].includes(source?.kind) ? 'toll' : 'granary');
  const at = when(response.turn);
  const ruling = response.answer === 'unheard' ? 'the court closed without hearing us' :
    response.answer === 'refused in favor of a toll charter' ? 'you granted a toll charter instead of free passage' : 'you left the matter to us';
  const loss = {
    compensation: source?.amount ? `we must still bear the cost of the ${source.amount} grain taken from us` : 'we still carry the cost of the grain taken from us',
    toll: 'our carriers came away without the passage they asked for',
    granary: source?.kind === 'received' ? `we have no new store for the grain we share with the newcomers from ${shireInfo(source.from)?.name ?? 'the neighboring shire'}` :
      'we must keep the harvest in the same bins',
  }[request];
  return `In ${at} we asked for ${requestSubject[request]}, but ${ruling}, so ${loss}.`;
}

function answerReeve(state, shire, petition, answer) {
  const source = shire.record[petition.source];
  const subject = requestSubject[petition.kind];
  const verdict = {
    delegated: `you left us to secure ${subject} ourselves`, unheard: `you closed court without hearing our plea for ${subject}`,
    granted: `you granted us ${subject}`, 'settled locally': 'we provided our own granary',
    'answered with relief': 'you sent grain in answer to our granary plea',
    'refused in favor of a toll charter': 'you granted a toll charter when we asked for free passage',
  }[answer];
  const injury = hearingEvidence(source);
  const grounds = injury ? ` after ${injury}` : '';
  const account = voice(shire, 'hearing', state.turn);
  const detail = choose(state.turn + petition.source, [
    `In ${when(state.turn)} ${account} to ask for ${subject}, and ${verdict}${grounds}.`,
    `${account} in ${when(state.turn)}${grounds}, and ${verdict}.`,
  ]);
  remember(state, shire, 'response', detail, { answer, source: petition.source, request: petition.kind });
  addEntry(state, 'ruling', `Reeve ${shireInfo(shire.id).reeve} returns ${answer === 'granted' ? 'with a grant' : answer === 'answered with relief' ? 'with grain' : 'from the ' + (petition.kind === 'toll' ? 'road' : petition.kind) + ' hearing'}`, detail, shire.id);
}

export function reeveMemory(state, shire) {
  const last = shire.record?.findLast(e => ['response', 'judgment'].includes(e.kind) && e.turn < state.turn);
  if (last?.kind === 'judgment' && !last.detail && last.neighbor) {
    return `We last faced ${shireInfo(last.neighbor).name} at court in ${when(last.turn)}.`;
  }
  return last?.detail ?? '';
}

// At a hearing, recall the earlier decision that bears on this particular claim.
export function petitionMemory(petition, shire) {
  if (petition.other) {
    const other = petition.other === shire.id ? petition.shire : petition.other;
    const verdict = neighborVerdict(shire, other, petition.opened);
    // Attribute the respondent’s own words in the hearing record, outside the plea.
    if (shire.id === petition.other && petition.reply) return petition.reply;
    if (!verdict) return '';
    const outcome = { won: 'heard us and found for us', lost: 'heard us and found against us', settle: 'heard us reach a settlement',
      decline: 'left us to settle the claim ourselves', unheard: 'closed before we could speak', withdrawn: 'set the expired charter aside' };
    return `When we last faced ${shireInfo(other).name} in ${when(verdict.turn)}, the court ${outcome[verdict.outcome]}.`;
  }
  // The petition already recounts its source. Cite a previous answer only when
  // the same request returns.
  const prior = petition.source != null && shire.record?.findLast(e => e.kind === 'response' && e.turn < petition.opened && e.request === petition.kind);
  if (!prior) return '';
  const last = { granted: 'heard us and granted our plea', unheard: 'closed without hearing us', delegated: 'left the matter in our hands',
    'answered with relief': 'sent relief instead', 'settled locally': 'left us with our own granary', 'refused in favor of a toll charter': 'gave us a toll charter instead' };
  return `We last asked for ${requestSubject[petition.kind]} in ${when(prior.turn)}, when the court ${last[prior.answer] ?? 'heard the claim'}.`;
}

export function crownHistory(state, shire) {
  const verdict = reeveMemory(state, shire);
  if (verdict) return verdict;
  const act = shire.record?.findLast(e => ['commission', 'uphold', 'arbitrate', 'relief', 'confirm', 'buyout', 'requisition'].includes(e.kind));
  return act?.detail ?? `${reeveTitle(shire.id)} has no earlier Crown ruling on record.`;
}

function activeIssue(state, shire, kind) {
  if (kind === 'grain') return shire.report.shortage >= 4 && shire.grain < needs(shire) / 2;
  if (shire.tollFranchiseUntil > state.turn) return false;
  return shire.friction >= 7 && (shire.report.bought > 0 || roadToll(shire, state.turn) > 0 || shire.report.shortage === 0);
}

function reviewCharter(state, shire) {
  // The six-season charter has one midterm hearing, on its third harvest.
  if (shire.tollFranchiseUntil !== state.turn + TOLL_SEASONS / 2) return;
  const nearby = [shire, ...shireInfo(shire.id).neighbors.map((id) => getShire(state, id))];
  const claimant = nearby.sort((a, b) => b.report.shortage - a.report.shortage)[0];
  if (!claimant.report.shortage) return;
  const holder = shireInfo(shire.id).name;
  const witness = claimant.id === shire.id ? `We finished ${claimant.report.shortage} grain short`
    : `Our neighbors at ${shireInfo(claimant.id).name} finished ${claimant.report.shortage} grain short`;
  const cause = `${witness} while the toll stood at ${holder}. Lift the toll on our grain road before the next harvest.`;
  state.petitions.push({ id: `${shire.id}-appeal-${state.turn}`, shire: shire.id, kind: 'appeal', opened: state.turn, cause });
  addEntry(state, 'petition', `Traders appeal the ${holder} charter`, cause, shire.id);
}

export function neighborVerdict(shire, neighbor, before = Infinity) {
  return shire.record?.findLast(e => e.kind === 'judgment' && e.neighbor === neighbor && e.turn < before);
}

function openDispute(state, previous) {
  if (state.petitions.some(p => p.other)) return;
  const roadCaseResting = recentCase('roadClaim', 12);
  for (const holder of state.shires) {
    const claim = holder.record?.findLast(e => e.kind === 'response' && !e.disputed && state.turn - e.turn <= 6 &&
      e.turn < state.turn && ['delegated', 'unheard'].includes(e.answer) && ['requisition', 'fairDue'].includes(holder.record[e.source]?.kind));
    if (claim) {
      const taking = holder.record[claim.source];
      const recipient = getShire(state, taking.to);
      if (recipient.report.harvest > 0 && outstandingGrain(holder.record, claim.source) > 0 &&
          !state.petitions.some(p => p.shire === holder.id && p.source === claim.source && p.kind === 'compensation')) {
        const cause = `In ${when(taking.turn)} ${hearingEvidence(taking) ?? 'we supplied grain for the other shire'}. Our claim for payment ${claim.answer === 'delegated' ? 'was left to us' : 'went unheard'}. Order ${shireInfo(recipient.id).name} to repay us.`;
        claim.disputed = true;
        file('repayment', holder, recipient, cause, { reply: 'We ask to keep this harvest to feed our own households.', debt: claim.source, amount: outstandingGrain(holder.record, claim.source), ...(taking.kind === 'fairDue' ? { title: 'Repayment of abbey fair dues' } : {}) });
        return;
      }
    }
    const charter = holder.record?.findLast(e => e.kind === 'uphold');
    if (roadCaseResting) continue;
    if (!charter || charter.disputed || holder.tollFranchiseUntil !== charter.turn + TOLL_SEASONS ||
        holder.tollFranchiseUntil <= state.turn + 1) continue;
    for (const id of shireInfo(holder.id).neighbors) {
      const trader = getShire(state, id);
      const buyer = [holder, trader].find(s => s.report.tollLosses?.some(loss =>
        loss.holder === holder.id && loss.seller === (s === holder ? trader.id : holder.id) && loss.blocked >= 3) && s.grain < needs(s) / 2);
      if (!buyer || recentlyJudged(trader, holder.id)) continue;
      const seller = buyer === holder ? trader : holder;
      const loss = buyer.report.tollLosses.find(e => e.holder === holder.id && e.seller === seller.id);
      const shipped = buyer.report.partners.find(p => p.id === seller.id)?.grain ?? 0;
      const grain = shipped ? `${shipped} grain passed between us` : 'no grain passed between us';
      const cause = `We share a grain road with ${shireInfo(holder.id).name}. This ${seasonOf(state.turn)} ${grain}, and the charter toll kept ${loss.blocked} grain off that road. Give our carriers free passage.`;
      charter.disputed = true;
      file('roadClaim', trader, holder, cause, { until: holder.tollFranchiseUntil, reply: `We hold the toll by the charter you granted in ${when(charter.turn)}. Honor its term.` });
      return;
    }
  }

  if (!recentCase('migration', 12)) {
    for (const host of state.shires) {
      const bill = host.record?.findLast(e => e.kind === 'boarding' && !e.disputed && state.turn - e.turn <= 4 &&
        !recentlyJudged(host, e.from));
      if (!bill) continue;
      const origin = getShire(state, bill.from);
      const cause = `We fed the newcomers from ${shireInfo(origin.id).name} with ${bill.amount} grain from our stores. Order their home shire to share the cost with us.`;
      bill.disputed = true;
      file('migration', host, origin, cause, { amount: bill.amount, reply: `Our shortfall of ${bill.shortage} grain sent those households away. Let us keep the next harvest.` });
      return;
    }
  }
  if (recentCase('shipment', 6)) return;
  for (const buyer of state.shires) {
    if (buyer.report.shortage < 3) continue;
    const lastShipmentCase = buyer.record?.findLast(e => e.kind === 'judgment' && e.hearing.startsWith('shipment-'));
    if (lastShipmentCase && state.turn - lastShipmentCase.turn < 12) continue;
    const earlier = getShire(previous, buyer.id).report?.partners ?? [];
    for (const prior of earlier) {
      const seller = getShire(state, prior.id);
      const now = buyer.report.partners.find(p => p.id === seller.id)?.grain ?? 0;
      const drop = prior.grain - now;
      if (prior.grain < 3 || drop < 3 || now > prior.grain / 2 || recentlyJudged(buyer, seller.id) ||
          inForce(state.embargoes?.[routeKey(buyer.id, seller.id)], state.turn)) continue;
      const cause = `We received ${prior.grain} grain from ${shireInfo(seller.id).name} in ${when(previous.turn)}, but ${now ? 'only ' + now : 'none'} in ${when(state.turn)}. Our households still lack ${buyer.report.shortage} grain.`;
      const reply = `We gathered ${seller.report.harvest} grain and our households need ${seller.report.demand}. Leave the next shipment in our hands.`;
      const reserve = buyer.homes >= householdCapacity(buyer) * 0.9 && state.legitimacy >= HIGH_AUTHORITY ?
        Math.ceil(buyer.homes / 12) : 0;
      const demand = reserve ? `Give us first claim on the next load and set aside up to ${reserve} grain against another lean season.` : 'Give us first claim on the next load of grain.';
      file('shipment', buyer, seller, cause + ' ' + demand, { amount: Math.min(drop, buyer.report.shortage + reserve), reserve, reply });
      return;
    }
  }

  function recentCase(kind, seasons) {
    return state.shires.some(s => s.record?.some(e => e.turn > state.turn - seasons &&
      e.kind === 'judgment' && e.hearing.startsWith(kind + '-')));
  }

  function recentlyJudged(party, other) {
    const last = neighborVerdict(party, other);
    return last && state.turn - last.turn < 16;
  }

  function file(kind, claimant, respondent, cause, facts) {
    const title = { repayment: 'Repayment of requisitioned grain', roadClaim: 'Passage under a toll charter',
      migration: 'Provisions for arriving households', shipment: 'A short shipment of grain' }[kind];
    state.petitions.push({ id: `${kind}-${state.turn}`, kind, title, opened: state.turn,
      shire: claimant.id, other: respondent.id, cause, ...facts });
    addEntry(state, 'petition', facts.title ?? title, cause, claimant.id);
  }
}

export function benchDocket(state) {
  const hearings = new Set();
  for (const shire of state.shires) {
    if (!willingAtBench(state, shire)) continue;
    for (const e of shire.record ?? []) {
      if (e.kind === 'judgment' && e.outcome === 'settle' && state.turn - e.turn < 8 &&
          willingAtBench(state, getShire(state, e.neighbor))) hearings.add(e.hearing);
    }
  }
  for (const p of state.petitions) {
    if (p.other && willingAtBench(state, getShire(state, p.shire)) && willingAtBench(state, getShire(state, p.other))) hearings.add(p.id);
  }
  return hearings.size;
}

function acceptsBench(state, ...parties) {
  return Boolean(siteOf('court')) && inService(getShire(state, siteOf('court')), 'court') && parties.every(s => willingAtBench(state, s));
}

function willingAtBench(state, shire) {
  return !shire.claimant || (state.legitimacy >= LOW_AUTHORITY && claimantHistory(shire)?.kind === 'justice');
}

function keepsCircuitAtBench(state, petition) {
  if (petition.kind === 'repayment') return true;
  return [petition.shire, petition.other].some(id => getShire(state, id).record?.some(e =>
    e.kind === 'judgment' && e.outcome === 'settle' && e.hearing !== petition.id && state.turn - e.turn < 4));
}

function disputeDetails(state, p) {
  const claimant = getShire(state, p.shire);
  const respondent = getShire(state, p.other);
  const old = [neighborVerdict(claimant, p.other, state.turn), neighborVerdict(respondent, p.shire, state.turn)];
  const loser = old.findIndex(e => e?.outcome === 'lost');
  const reactions = [claimant, respondent].flatMap(s => ['visit', 'keeper'].map(action =>
    s.record?.findLast(e => e.kind === 'royalResponse' && e.action === action && e.until >= state.turn))).filter(Boolean);
  const court = acceptsBench(state, claimant, respondent);
  const mediationFee = loser >= 0 ? 12 : 6;
  const saving = court ? mediationFee : 0;
  const fee = Math.max(0, mediationFee - saving + reactions.reduce((sum, e) => sum + e.surcharge, 0));
  const higherFee = loser < 0 ? '' :
    `${reeveTitle(loser === 0 ? p.shire : p.other)} insists on the higher fee after losing in ${dateLabel(old[loser].turn)}`;
  const here = shireInfo(p.shire).name;
  const there = shireInfo(p.other).name;
  const half = Math.ceil(p.amount / 2);
  // Effects only, as short lines: the price is shown beside each ruling.
  const awards = {
    migration: [
      `${there} repays up to ${p.amount} grain from its stores and next harvest`,
      `${there} keeps its grain · ${here} bears the cost`,
      `${there} sends up to ${half} grain next harvest`,
    ],
    shipment: [
      `${here} has first claim on up to ${p.amount} of ${there}’s surplus next harvest`,
      `${there} keeps its reserve · Ordinary trade decides next season`,
      `Up to ${half} of ${there}’s surplus is held for ${here} next harvest`,
    ],
    repayment: [
      `${there} returns up to ${p.amount} grain from its stores and next harvest`,
      `${there} keeps the grain for its households`,
      `${there} returns up to ${half} grain next harvest`,
    ],
    roadClaim: [
      'No charter toll on this road from next season to the end of the term',
      'The full toll stands on this road',
      `This road’s toll falls from ${FRANCHISE_TOLL} to ${Math.floor(FRANCHISE_TOLL / 2)} from next season to the end of the term`,
    ],
  };
  const [favorClaimant, favorRespondent, compromise] = awards[p.kind];
  const limit = p.kind === 'shipment' ? ['Only as much as the road can carry'] : [];
  const friction = (winner, loser) => `Friction eases in ${winner} and rises in ${loser}`;
  const bench = court ? [`${shireInfo(siteOf('court')).name}’s courthouse covers ${saving} silver${keepsCircuitAtBench(state, p) ? ' and keeps the circuit there for a year' : ''}`] : [];
  const options = [
    { id: 'claimant', name: `Find for ${here}`, icon: 'scale', text: [favorClaimant, friction(here, there), ...limit].join(' · ') },
    { id: 'respondent', name: `Find for ${there}`, icon: 'landmark', text: [favorRespondent, friction(there, here)].join(' · ') },
    { id: 'settle', bench: court, name: 'Broker a settlement', icon: 'hand-coins', cost: fee,
      text: [compromise, 'Friction eases in both', ...limit, higherFee, ...bench, ...reactions.map(e => e.detail)].filter(Boolean).join(' · ') },
    { id: 'decline', name: 'Leave it to both shires', icon: 'minus', text: `−${DELEGATION_COST} legitimacy · Both reeves remember it` },
  ];
  const remaining = PETITION_SEASONS + p.opened - state.turn;
  return { title: p.title, subject: 'Dispute between shires', icon: 'scale', options,
    hearing: `Hearing closes in ${remaining} ${remaining === 1 ? 'season' : 'seasons'}. Without a ruling, lose ${UNHEARD_COST} legitimacy. A judgment eases friction for the winner and raises it for the loser next season. Settlement eases friction for both.${state.legitimacy < LOW_AUTHORITY ? ' An aggrieved reeve may refuse to enforce the order.' : ''}` };
}

function judgeDispute(state, p, ruling) {
  const claimant = getShire(state, p.shire);
  const respondent = getShire(state, p.other);
  const bench = ruling === 'settle' && acceptsBench(state, claimant, respondent);
  const detail = judgment(p, ruling, shireInfo(p.shire).name, shireInfo(p.other).name, bench);
  const decision = { claimant: shireInfo(p.shire).name + ' prevailed', respondent: shireInfo(p.other).name + ' prevailed',
    settle: bench ? `Settlement at the ${benchName()} bench` : 'Settlement brokered', decline: 'Delegated', unheard: 'Left unheard', withdrawn: 'Charter ended' }[ruling];
  for (const [party, other, side] of [[claimant, respondent, 'claimant'], [respondent, claimant, 'respondent']]) {
    const outcome = ['claimant', 'respondent'].includes(ruling) ? (ruling === side ? 'won' : 'lost') : ruling;
    const verdict = {
      won: 'the Crown found for us', lost: 'the Crown found against us', settle: bench ? `we settled at the ${benchName()} bench` : 'we came to terms',
      decline: 'the Crown sent us home to settle it ourselves', unheard: 'we went home without a hearing', withdrawn: 'the charter ran out before we could be heard',
    }[outcome];
    const memory = `${voice(party, 'hearing', state.turn)} in ${when(state.turn)} over ${disputeSubject(p.kind)} with ${shireInfo(other.id).name}, and ${verdict}.`;
    remember(state, party, 'judgment', memory, { neighbor: other.id, outcome, hearing: p.id, ...(bench && { bench }) });
  }
  if (bench) {
    state.lastBenchSession = state.turn;
    if (keepsCircuitAtBench(state, p)) state.benchCircuitUntil = state.turn + 4;

  }
  if (ruling === 'claimant' || ruling === 'settle') {
    const debt = p.kind === 'repayment' ? p.debt ?? citedTaking(claimant, p.other, p.cause) : undefined;
    (state.pendingJudgments ??= []).push({ kind: p.kind, hearing: p.id, from: p.other, to: p.shire, until: p.until, ...(debt != null && { debt }),
      amount: ruling === 'settle' ? Math.ceil((p.amount ?? FRANCHISE_TOLL) / 2) : p.amount ?? FRANCHISE_TOLL });
  }
  addEntry(state, 'ruling', `${p.title} — ${decision}`, detail, p.shire);
}

function citedTaking(creditor, debtor, account) {
  const index = creditor.record?.findLastIndex(e => ['requisition', 'fairDue'].includes(e.kind) &&
    e.to === debtor && (account?.includes(dateLabel(e.turn)) || account?.includes(when(e.turn))) && account.includes(e.detail));
  return index >= 0 ? index : undefined;
}

export function carryOutJudgments(state) {
  for (const order of state.pendingJudgments ?? []) {
    const from = getShire(state, order.from);
    const to = getShire(state, order.to);
    if (order.kind === 'repayment' || order.kind === 'migration') {
      let debt = order.debt;
      if (order.kind === 'repayment' && debt == null) {
        const verdict = to.record?.findLast(e => e.kind === 'judgment' && e.turn === state.turn - 1 &&
          e.neighbor === from.id && e.hearing?.startsWith('repayment-'));
        debt = citedTaking(to, from.id, verdict?.detail);
      }
      const due = debt == null ? order.amount : outstandingGrain(to.record, debt);
      const amount = Math.min(from.grain, order.amount, due);
      from.grain -= amount;
      to.grain += amount;
      from.report.repaid = (from.report.repaid ?? 0) + amount;
      to.report.recovered = (to.report.recovered ?? 0) + amount;
      if (order.kind === 'repayment' && amount && debt != null) {
        remember(state, to, 'repayment', `${reeveTitle(from.id)} returned ${amount} grain under the Crown’s repayment order.`, { source: debt, amount, hearing: order.hearing });
        const payer = from.claimant && claimantHistory(from);
        if (payer && activeClaim(to)?.kind === 'debt') {
          recordRivalRemedy(state, from, to.id, order.hearing, from.record.slice(payer.start + 1));
        }
      }
      const title = order.kind === 'migration' ? 'The shires share the cost of provisions' : 'Grain repayment falls due';
      addEntry(state, 'ruling', title, amount ? `${reeveTitle(from.id)} delivers ${amount} grain to ${reeveTitle(to.id)} under the court’s order.` : `The stores at ${shireInfo(from.id).name} could not meet the judgment for ${shireInfo(to.id).name}.`, to.id);
    } else if (order.kind === 'roadClaim' && order.until === from.tollFranchiseUntil && order.until >= state.turn) {
      (from.roadAllowances ??= {})[to.id] = order.amount;
      addEntry(state, 'trade', 'The court’s road terms take effect',
        `${reeveTitle(to.id)} secures a reduction of ${order.amount} in the toll on the road to ${shireInfo(from.id).name}.`, to.id);
    }
  }
}

function customPetition(kind) {
  return REALM.petitions && Object.hasOwn(REALM.petitions, kind) ? REALM.petitions[kind] : undefined;
}

export function updatePetitions(state, previous) {
  const customExpiries = [];
  let hearingCost = 0;
  state.petitions = state.petitions.filter((petition) => {
    if (petition.kind === 'roadClaim' && (getShire(state, petition.other).tollFranchiseUntil !== petition.until || state.turn >= petition.until)) {
      judgeDispute(state, petition, 'withdrawn');
      return false;
    }
    if (state.turn - petition.opened < PETITION_SEASONS) return true;
    const custom = customPetition(petition.kind);
    if (custom) {
      if (custom.expire) customExpiries.push(petition);
      else hearingCost += UNHEARD_COST;
      return false;
    }
    const shire = getShire(state, petition.shire);
    if (petition.kind === 'land') {
      shire.landPressure = 0;
      shire.friction = clamp(shire.friction + 3, 0, 12);
      const cause = `In ${when(state.turn)} the families of ${shireInfo(shire.id).name} left court without new plots.`;
      remember(state, shire, 'land', cause, { result: 'no ruling' });
      addEntry(state, 'petition', 'Households leave the land hearing unheard', cause, shire.id);
      hearingCost += UNHEARD_COST;
      return false;
    }
    if (petition.other) {
      judgeDispute(state, petition, 'unheard');
      hearingCost += UNHEARD_COST;
      return false;
    }
    if (petition.source != null) {
      const settled = petition.kind === 'granary' && granaryProvided(shire);
      const cost = settled ? DELEGATION_COST : UNHEARD_COST;
      hearingCost += cost;
      answerReeve(state, shire, petition, settled ? 'settled locally' : 'unheard');
      return false;
    }
    if (petition.kind === 'appeal') {
      remember(state, shire, 'charter', `We paid the charter toll to the end of its term because our appeal went unheard in ${when(state.turn)}.`, { unheard: true });
      hearingCost += DELEGATION_COST;
      addEntry(state, 'petition', `The ${shireInfo(shire.id).name} charter expires`,
        `The traders of ${shireInfo(shire.id).name} paid the toll to the end of its term without a hearing.`, shire.id);
      return false;
    }
    if (activeIssue(state, shire, petition.kind)) {
      hearingCost += UNHEARD_COST;
      shire.cooldowns[petition.kind] = state.turn + 3;
      const issue = petition.kind === 'grain' ? 'grain shortage' : 'toll dispute';
      const cost = petition.kind === 'grain' ? `we still lacked ${shire.report.shortage} grain` : 'our carriers still had no agreement on the toll';
      remember(state, shire, 'refused', `In ${when(state.turn)} our ${issue} went unheard at court and ${cost}.`, { request: petition.kind });
      addEntry(state, 'petition', `${shireInfo(shire.id).name} leaves court unheard`,
        `The court closed in ${when(state.turn)} with the ${issue} in ${shireInfo(shire.id).name} still unsettled.`, shire.id);
      return false;
    }
    hearingCost += DELEGATION_COST;
    shire.cooldowns[petition.kind] = state.turn + 2;
    const settlement = petition.kind === 'grain' ? 'fed its households' : 'settled its tolls';
    addEntry(state, 'petition', `${shireInfo(shire.id).name} withdraws its petition`,
      `${shireInfo(shire.id).name} ${settlement} in ${when(state.turn)} before the Crown ruled.`, shire.id);
    return false;
  });
  // Remove closed hearings first so an expiry handler can file a follow-up.
  for (const petition of customExpiries) {
    customPetition(petition.kind).expire(state, petition, ruleTools(state));
  }
  for (const shire of state.shires) {
    openReeveHearing(state, shire);
    reviewCharter(state, shire);
    for (const kind of ['grain', 'toll']) {
      if (!activeIssue(state, shire, kind) || state.turn < (shire.cooldowns[kind] ?? 0)
        || state.petitions.some((petition) => petition.shire === shire.id && petition.kind === kind)) continue;
      const name = shireInfo(shire.id).name;
      const cause = kind === 'grain'
        ? grainPlea(state, shire, getShire(previous, shire.id).report, shire.homes >= householdCapacity(shire) * 0.9)
        : `Our carriers in ${name} are at odds with the neighbors this ${seasonOf(state.turn)}, so ${voice(shire, 'toll', state.turn)}.`;
      state.petitions.push({ id: `${shire.id}-${kind}-${state.turn}`, shire: shire.id, kind, opened: state.turn, cause });
      const headline = kind === 'grain' ? choose(state.turn + shire.homes + shire.report.shortage, [
        `${name} asks for grain`, `Bread for ${name}`, `A shortage brings ${shireInfo(shire.id).reeve} to court`,
        `The last of ${name}’s stores`, `A grain plea from the ${seasonOf(state.turn)} court`,
      ]) : choose(state.turn + shire.homes, [`${name} disputes its tolls`, `The carriers of ${name} ask for passage`, `Tolls bring ${name} to court`]);
      addEntry(state, 'petition', headline, cause, shire.id);
    }
  }
  pressForLand(state);
  openDispute(state, previous);
  return hearingCost;
}

const tollCharterOption = { id: 'uphold', name: 'Uphold the local toll', icon: 'landmark', text: `+12 silver now and +${FRANCHISE_REVENUE} each season · −${FRANCHISE_TOLL} grain capacity per road for ${TOLL_SEASONS} seasons · −4 contentment · A midterm grain shortage can bring a charter appeal` };

function petitionTerms(state, petition) {
  const custom = customPetition(petition.kind);
  if (custom) return custom.details(state, petition, ruleTools(state));
  if (petition.other) return disputeDetails(state, petition);
  const shire = getShire(state, petition.shire);
  const name = shireInfo(shire.id).name;
  const remaining = Math.max(1, petition.opened + PETITION_SEASONS - state.turn);
  const hearing = `Hearing closes in ${remaining} ${remaining === 1 ? 'season' : 'seasons'}. Without a ruling, lose ${UNHEARD_COST} legitimacy if the issue persists or ${DELEGATION_COST} if it settles locally.`;
  if (petition.kind === 'land') {
    const plots = Math.min(petition.plots, remainingCommons(shire));
    const townPlots = Math.min(plots * 2, remainingCommons(shire));
    // Each ruling lists only its own effects; what they share (the commons left, the realm's grain) is the brief.
    const farmland = count => {
      const existing = shire.extraPlots ?? 0;
      const workable = workedFarmland(shire, existing + count) - workedFarmland(shire, existing);
      const gain = weather => fieldCrop(shire, existing + count, 2, weather) - fieldCrop(shire, existing, 2, weather);
      const fodder = winterFodder(existing + count) - winterFodder(existing);
      const marginal = count - Math.min(count, Math.max(0, fertilePlots(shire) - existing));
      return [
        `+${gain('mild')} grain a mild harvest, +${gain('flood')} in floods${workable < count ? ` (${workable} plots workable now)` : ''}`,
        `${count} plots${marginal ? `, ${marginal} marginal` : ''}`,
        `New households eat about ${needs({ homes: count })} grain a season`,
        `Winter fodder costs ${fodder} grain`,
      ].join(' · ');
    };
    const stores = state.shires.reduce((sum, s) => sum + s.grain, 0);
    const need = state.shires.reduce((sum, s) => sum + needs(s), 0);
    return { title: `Common land for ${name}`, subject: 'Crowded shire', icon: 'users-round',
      brief: `${remainingCommons(shire)} common plots left, ${goodCommons(shire)} of them good · The realm holds ${stores} grain against ${need} needed a season`,
      hearing: `Hearing closes in ${remaining} seasons. Without a ruling, lose ${UNHEARD_COST} legitimacy and local friction rises by 3.`,
      options: [
        { id: 'allot', name: 'Survey new plots', plots, disabled: !plots, cost: plots * 3, icon: 'coins', text: farmland(plots) },
        ...(petition.charter ? [{ id: 'town', name: 'Grant a town charter', plots: townPlots, disabled: !townPlots, cost: townPlots, icon: 'scroll-text', text: farmland(townPlots) + ' · The town keeps 1 silver of dues a season' }] : []),
        { id: 'decline', name: 'Keep the commons intact', icon: 'minus', text: '−1 legitimacy · The commons and their dues stay as they are' },
      ] };
  }
  if (petition.kind === 'appeal') {
    const term = shire.tollFranchiseUntil - state.turn;
    return {
      title: `Appeal of the ${name} charter`, subject: 'Toll charter appeal', icon: 'scroll-text',
      hearing: `The charter ends in ${term} ${term === 1 ? 'season' : 'seasons'}. An unanswered appeal costs ${DELEGATION_COST} legitimacy when the toll expires.`,
      options: [
        { id: 'buyout', name: 'Buy out the charter', icon: 'coins', cost: CHARTER_BUYOUT,
          text: `Lift the toll now · Restore up to ${FRANCHISE_TOLL} grain capacity per road · Forgo ${term * FRANCHISE_REVENUE} silver in remaining payments` },
        { id: 'confirm', name: 'Confirm the remaining term', icon: 'landmark',
          text: `Keep the toll through ${dateLabel(shire.tollFranchiseUntil)} · Collect the remaining ${term * FRANCHISE_REVENUE} silver` },
      ],
    };
  }
  const delegate = { id: 'decline', name: 'Leave it to the shire', icon: 'minus', text: `−${DELEGATION_COST} legitimacy · Local trade continues` };
  if (petition.kind === 'toll' && petition.source != null) {
    const priorAnswers = shire.record.filter(e => e.kind === 'response' && e.turn < state.turn);
    const last = priorAnswers.findLast(e => ['arbitrate', 'charter'].includes(shire.record[e.source]?.kind))
      ?? priorAnswers.at(-1);
    const cooperative = last?.answer === 'granted';
    const terms = cooperative ? `After the grant of ${dateLabel(last.turn)}, the reeve offers half the arbiter’s fee.` : 'The Crown pays the arbiter’s fee.';
    return { title: `Safe passage in ${name}`, subject: `Reeve ${shireInfo(shire.id).reeve}`, icon: 'route', hearing,
      options: [{ id: 'arbitrate', name: 'Secure safe passage', icon: 'route', cost: cooperative ? 8 : 16,
        text: `${terms} Safe passage for ${SAFE_PASSAGE_SEASONS} seasons.` }, { ...tollCharterOption, name: 'Issue a toll charter instead' }, delegate] };
  }
  if (petition.source != null) {
    const granary = petition.kind === 'granary';
    const cost = granary ? WORKS.granary.cost : outstandingGrain(shire.record, petition.source);
    const disabled = granary && Boolean(shire.project || granaryProvided(shire) || !allowsWork(shire, WORKS.granary));
    return {
      title: `${requestNames[petition.kind]} for ${name}`, subject: `Reeve ${shireInfo(shire.id).reeve}`, icon: granary ? 'wheat' : 'coins', hearing,
      options: [
        { id: 'grant', name: granary ? 'Commission the granary' : 'Pay compensation', cost, disabled,
          icon: granary ? 'wrench' : 'coins', text: disabled ? 'The works slot is occupied or a granary already stands.' :
            `${granary ? 'Begin construction' : 'Pay one silver per grain taken'} · The reeve helps ease friction next season` },
        ...(granary ? [{ id: 'relief', name: 'Send relief grain instead', cost: RELIEF_COST, icon: 'wheat',
          text: `+22 grain now · +4 each harvest for ${SEED_RESERVE_SEASONS} seasons · +8 contentment and ${state.shires.some(s => s.claimant) ? 'a helpful ruling toward restoring authority' : `+${RELIEF_LEGITIMACY} legitimacy`} · Keep the works slot free.` }] : []),
        { ...delegate, text: `−${DELEGATION_COST} legitimacy · The reeve raises the grievance next season` },
      ],
    };
  }
  if (petition.kind === 'grain') {
    const offers = shireInfo(shire.id).neighbors.map(id => {
      const donor = getShire(state, id);
      const pastClaim = donor.record?.findLast(e => e.kind === 'response' && e.turn < state.turn &&
        donor.record[e.source]?.kind === 'requisition');
      const verdict = neighborVerdict(donor, shire.id, state.turn);
      const redressed = pastClaim && verdict?.outcome === 'won' && verdict.turn > pastClaim.turn;
      const objects = !redressed && pastClaim && state.turn - pastClaim.turn <= 12 && ['delegated', 'unheard'].includes(pastClaim.answer);
      return { donor, pastClaim, objects, surplus: donor.grain - needs(donor) };
    }).sort((a, b) => b.surplus - a.surplus);
    const { donor, pastClaim, objects } = offers.find(offer => !offer.objects && offer.surplus > 0) ?? offers[0];
    const available = Math.max(0, donor.grain - needs(donor));
    const verdict = neighborVerdict(donor, shire.id, state.turn);
    const wary = verdict?.outcome === 'lost';
    const amount = Math.min(wary ? 9 : 18, available);
    const caution = wary ? ` · Capped at 9: Reeve ${shireInfo(donor.id).reeve} lost to ${name} in ${dateLabel(verdict.turn)}` : '';
    const donorName = shireInfo(donor.id).name;
    return {
      hearing, title: `Grain for ${name}`, subject: 'Food relief', icon: 'wheat',
      options: [
        { id: 'relief', name: 'Buy relief grain', icon: 'coins', text: `+22 grain now · +4 each harvest for ${SEED_RESERVE_SEASONS} seasons · +8 contentment and ${state.shires.some(s => s.claimant) ? 'a helpful ruling toward restoring authority' : `+${RELIEF_LEGITIMACY} legitimacy`}`, cost: RELIEF_COST },
        { id: 'requisition', name: 'Requisition from a neighbor', icon: 'arrow-right-left',
          text: objects ? `Reeve ${shireInfo(donor.id).reeve} objects: the compensation claim of ${dateLabel(pastClaim.turn)} was ${pastClaim.answer}` : amount ? `Move ${amount} grain from ${donorName} · Their road closes for ${EMBARGO_SEASONS} seasons · −7 contentment there${caution}` : 'Neighbors have no surplus to requisition.',
          donor: donor.id, amount, disabled: amount === 0 || Boolean(objects) },
        delegate,
      ],
    };
  }
  return {
    hearing, title: `The tolls of ${name}`, subject: 'Trade dispute', icon: 'scale',
    options: [
      { id: 'arbitrate', name: 'Send a royal arbiter', icon: 'scale', text: `Remove the toll · Up to +${SAFE_PASSAGE_CAPACITY} grain per road for ${SAFE_PASSAGE_SEASONS} seasons · −6 friction and ${state.shires.some(s => s.claimant) ? 'a helpful ruling toward restoring authority' : '+3 legitimacy'}`, cost: 16 },
      tollCharterOption,
      delegate,
    ],
  };
}

const localConcessions = {
  relief: ['hunger'], requisition: ['hunger'], grant: ['debt', 'hunger', 'work'],
  allot: ['land', 'hunger'], town: ['land', 'hunger'], arbitrate: ['road'], buyout: ['road'],
};

export function petitionDetails(state, petition) {
  const details = petitionTerms(state, petition);
  if (customPetition(petition.kind)) {
    return { ...details, remaining: Math.max(0, petition.opened + PETITION_SEASONS - state.turn) };
  }
  const shire = getShire(state, petition.shire);
  const ours = activeClaim(shire);
  const other = petition.other && getShire(state, petition.other);
  const theirs = other && activeClaim(other);
  if (!ours && !theirs) return details;
  return { ...details, options: details.options.map(option => {
    if (option.disabled) return option;
    const { id } = option;
    let redress = [];
    let adverse = [];
    if (other) {
      const debt = ours?.waiting && ours.kind === 'debt' && petition.kind === 'repayment' &&
        petition.debt === debtSource(shire.record, ours.waiting);
      const grain = ours?.waiting && ours.kind === 'hunger' && petition.kind === 'shipment';
      const seeksHearing = claim => claim?.waiting && (claim.kind === 'justice' || claim.need === 'hearing');
      if (id === 'settle') {
        if (debt || grain || (option.bench && seeksHearing(ours))) redress.push(shire.id);
        if (option.bench && seeksHearing(theirs)) redress.push(other.id);
      } else if (id === 'claimant' || id === 'respondent') {
        const wins = id === 'claimant' ? shire : other;
        const loses = id === 'claimant' ? other : shire;
        if (id === 'claimant' ? seeksHearing(ours) || debt || grain : seeksHearing(theirs)) {
          redress = [wins.id];
          if (loses.claimant) adverse = [loses.id];
        }
      }
    } else if (ours?.waiting && localConcessions[id]) {
      const compatible = id === 'grant' ? (petition.kind === 'compensation' ? ours.kind === 'debt' : ['work', 'hunger'].includes(ours.kind)) :
        localConcessions[id].includes(ours.kind);
      const requested = petition.source != null && ['grant', 'arbitrate'].includes(id);
      if (!compatible && !requested && (ours.kind === 'justice' || state.legitimacy >= LOW_AUTHORITY)) {
        const cost = Math.min(2, option.cost ?? 0);
        const alreadyRefused = petition.refusedOffers?.includes(id) || shire.record.some(e => e.kind === 'offerRefused' && e.turn === state.turn);
        return { ...option, cost, refusal: true, disabled: option.disabled || alreadyRefused,
          text: alreadyRefused ? 'The reeve has already refused this offer.' :
            `The reeve will refuse this while their grievance stands · −1 legitimacy${cost ? ` and ${cost} silver` : ''}` };
      }
      if (compatible && (petition.kind !== 'compensation' || petition.source === debtSource(shire.record, ours.waiting))) redress = [shire.id];
      if (redress.length && id === 'requisition' && getShire(state, option.donor)?.claimant) adverse = [option.donor];
    }
    const warning = adverse.length ? ` · ${shireInfo(adverse[0]).name}’s reeve resents yielding with a grievance unanswered` : '';
    return redress.length ? { ...option, redress, adverse, text: option.text + warning } : option;
  }) };
}

export function rule(previous, petitionId, optionId) {
  const petition = previous.petitions.find((item) => item.id === petitionId);
  if (!petition) return previous;
  const details = petitionDetails(previous, petition);
  const option = details.options.find((item) => item.id === optionId);
  if (!option || option.disabled || (option.cost ?? 0) > previous.silver) return previous;
  const custom = customPetition(petition.kind);
  if (custom) {
    const state = structuredClone(previous);
    const pending = state.petitions.find(p => p.id === petitionId);
    state.silver -= option.cost ?? 0;
    custom.resolve(state, pending, optionId, ruleTools(state));
    state.petitions = state.petitions.filter(p => p.id !== petitionId);
    state.legitimacy = clamp(state.legitimacy, 0, 100);
    return state;
  }
  if (option.refusal) {
    const state = structuredClone(previous);
    const pending = state.petitions.find(p => p.id === petitionId);
    (pending.refusedOffers ??= []).push(optionId);
    state.silver -= option.cost;
    state.legitimacy = Math.max(0, state.legitimacy - 1);
    const shire = getShire(state, petition.shire);
    const claim = activeClaim(shire);
    const injury = claim.waiting ?? claim.cause;
    const offer = { relief: 'a delivery of relief grain', requisition: 'grain taken from a neighbor',
      grant: petition.kind === 'compensation' ? 'payment for grain' : 'a new granary', allot: 'an allotment of common land',
      town: 'a town charter', arbitrate: 'safe passage for the carts', buyout: 'an end to the charter toll' }[optionId];
    const grounds = {
      justice: injury.neighbor ? `a new hearing of the case with ${shireInfo(injury.neighbor).name}` : 'a fair hearing before the bench',
      debt: 'repayment for the grain taken from the shire', road: 'a hearing over passage on the road',
      work: `repairs to the ${WORKS[injury.work]?.name.toLowerCase() ?? 'work that had failed'}`,
      land: 'land for the families who had asked for plots', hunger: 'food for the households who went hungry',
    }[claim.kind];
    const detail = `${reeveTitle(shire.id)} turned down ${offer}. The reeve had come for ${grounds}.`;
    remember(state, shire, 'offerRefused', detail, { offer: optionId });
    addEntry(state, 'people', 'A reeve refuses the Crown’s offer', detail, shire.id);
    return state;
  }
  const build = petition.kind === 'granary' && optionId === 'grant';
  const state = build ? grantCommission(previous, petition.shire, 'granary') : structuredClone(previous);
  const shire = getShire(state, petition.shire);
  const recordOffer = () => recordRemedy(state, option.redress ?? [], { adverse: option.adverse, hearing: petition.id, before: previous });
  if (['settle', 'grant', 'relief', 'arbitrate', 'buyout', 'allot', 'town'].includes(optionId)) state.helpfulRuling = state.turn;
  if (!build) state.silver -= option.cost ?? 0;

  if (petition.other) {
    judgeDispute(state, petition, optionId);
    if (optionId === 'decline') state.legitimacy = Math.max(0, state.legitimacy - DELEGATION_COST);
    state.petitions = state.petitions.filter(p => p.id !== petition.id);
    recordOffer();
    return state;
  }
  if (petition.kind === 'land') {
    const plots = option.plots ?? 0;
    shire.extraPlots = (shire.extraPlots ?? 0) + plots;
    if (optionId === 'town') shire.charteredPlots = (shire.charteredPlots ?? 0) + plots;
    if (!plots) state.legitimacy = Math.max(0, state.legitimacy - DELEGATION_COST);
    shire.landPressure = 0;
    state.petitions = state.petitions.filter(p => p.id !== petitionId);
    const detail = plots ? `In ${when(state.turn)} the Crown opened ${plots} new farming plots in ${shireInfo(shire.id).name}.` : `In ${when(state.turn)} the Crown kept the commons of ${shireInfo(shire.id).name} intact.`;
    remember(state, shire, 'land', detail, { result: plots ? plots + ' new plots' : 'the commons intact', ...(plots && { beforePlots: shire.extraPlots - plots }) });
    const name = shireInfo(shire.id).name;
    const headline = !plots ? `The commons at ${name} stay intact` :
      optionId === 'town' ? `A town charter for ${name}` : `New plots at ${name}`;
    addEntry(state, 'ruling', headline, detail, shire.id);
    recordOffer();
    return state;
  }
  const delegation = optionId === 'decline' && petition.kind === 'grain'
    ? delegatedGrain(state, shire, shireInfo(shire.id).name) : null;
  switch (optionId) {
    case 'relief':
      remember(state, shire, 'relief', choose(state.turn + shire.record.length, [
        `We received 22 grain for ${homeOf(shire)} and a reserve for sowing.`,
        `In ${when(state.turn)} you bought 22 grain for us and kept seed back for sowing.`,
        `The Crown’s purchase fed ${homeOf(shire)} and gave us seed for the fields.`,
      ]), { amount: 22 });
      shire.grain += 22;
      shire.contentment = clamp(shire.contentment + 8, 0, 100);
      shire.seedReserveUntil = state.turn + SEED_RESERVE_SEASONS;
      if (!state.shires.some(s => s.claimant)) state.legitimacy += RELIEF_LEGITIMACY;
      break;
    case 'requisition': {
      const donor = getShire(state, option.donor);
      shire.grain += option.amount;
      donor.grain -= option.amount;
      remember(state, shire, 'grainDelivery', `The Crown sent us ${option.amount} grain from ${shireInfo(donor.id).name}.`, { amount: option.amount, from: donor.id });
      donor.contentment = clamp(donor.contentment - 7, 0, 100);
      const route = routeKey(shire.id, donor.id);
      remember(state, donor, 'requisition', `The Crown took ${option.amount} grain for ${shireInfo(shire.id).name} and closed the ${shireInfo(donor.id).name}–${shireInfo(shire.id).name} road.`, { amount: option.amount, to: shire.id, road: route });
      state.embargoes ??= {};
      state.embargoes[route] = state.turn + EMBARGO_SEASONS;
      state.routes ??= {};
      state.routes[route] = Math.max(0, (state.routes[route] ?? 0) - 2);
      break;
    }
    case 'arbitrate':
      shire.toll = 0;
      shire.tollFranchiseUntil = 0;
      shire.safePassageUntil = state.turn + SAFE_PASSAGE_SEASONS;
      shire.friction = Math.max(0, shire.friction - 6);
      if (!state.shires.some(s => s.claimant)) state.legitimacy += 3;
      break;
    case 'uphold':
      delete shire.roadAllowances;
      state.silver += 12;
      shire.toll = 0;
      shire.safePassageUntil = 0;
      shire.tollFranchiseUntil = state.turn + TOLL_SEASONS;
      shire.contentment = clamp(shire.contentment - 4, 0, 100);
      break;
    case 'buyout':
      delete shire.tollFranchiseUntil;
      delete shire.roadAllowances;
      break;
    case 'decline':
      if (petition.source == null) remember(state, shire, 'refused', delegation?.[1] ?? `I brought the toll on our road before the court in ${when(state.turn)} and the Crown left it to us.`, { request: petition.kind });
      state.legitimacy -= DELEGATION_COST;
      break;
  }

  state.legitimacy = clamp(state.legitimacy, 0, 100);
  shire.cooldowns[petition.kind] = state.turn + 3;
  state.petitions = state.petitions.filter((item) => item.id !== petitionId);
  if (optionId === 'arbitrate' || optionId === 'uphold') {
    state.petitions = state.petitions.filter((item) => item.kind !== 'appeal' || item.shire !== shire.id);
  }
  if (['arbitrate', 'uphold', 'buyout'].includes(optionId)) {
    state.petitions = state.petitions.filter(p => {
      if (p.kind !== 'roadClaim' || p.other !== shire.id) return true;
      judgeDispute(state, p, 'withdrawn');
      return false;
    });
  }
  if (['arbitrate', 'uphold', 'buyout', 'confirm'].includes(optionId)) {
    const terms = { arbitrate: 'secured free passage', uphold: 'granted a toll charter', buyout: 'bought out the toll', confirm: 'confirmed the charter' };
    const right = { arbitrate: 'our grain carts may pass without a toll', uphold: 'we may collect tolls under a royal charter',
      buyout: 'our road is free of the charter toll', confirm: 'our charter stands until its term runs out' }[optionId];
    remember(state, shire, optionId, choose(state.turn + shire.record.length, [
      `In ${when(state.turn)} the Crown ${terms[optionId]} for ${shireInfo(shire.id).name}.`,
      `We came back to ${homeOf(shire)} with word that ${right}.`,
      `The ruling on our road means ${right}.`,
    ]));
  }
  if (petition.source != null) answerReeve(state, shire, petition, optionId === 'relief' ? 'answered with relief' : ['grant', 'arbitrate'].includes(optionId) ? 'granted' : optionId === 'uphold' ? 'refused in favor of a toll charter' : 'delegated');
  else {
    const name = shireInfo(shire.id).name;
    const account = {
      relief: choose(state.turn + shire.homes, [
        `Royal grain reached the households of ${name}. The grant covered both bread and seed.`,
        `The Crown bought relief for ${name} and made provision for its next sowing.`,
        `For ${name}, the ruling meant a delivery of grain now and seed for the coming harvests.`,
      ]),
      requisition: option.donor && `The Crown took ${option.amount} grain from ${shireInfo(option.donor).name} for ${name}. Trade on the ${shireInfo(option.donor).name} road must wait.`,
      arbitrate: `A royal arbiter secured free passage for the carriers of ${name}.`,
      uphold: `In ${when(state.turn)} the Crown gave ${name} a charter to collect the toll.`,
      buyout: `The Crown bought out the charter and opened the road through ${name}.`,
      confirm: `The toll at ${name} will stand to the end of its charter.`,
      decline: delegation?.[0] ?? `The Crown left ${name} and its neighbors to agree the road toll.`,
    };
    const headline = {
      relief: choose(state.turn + shire.homes, [`Relief for ${name}`, `Royal grain reaches ${name}`, `Bread and seed for ${name}`]), requisition: `A neighbor supplies ${name}`, arbitrate: `Free passage at ${name}`,
      uphold: `A toll charter for ${name}`, buyout: `The Crown lifts the toll at ${name}`, confirm: `The toll at ${name} stands`,
      decline: delegation ? choose(state.turn + shire.record.length, [`${name} goes without relief`, `The grain plea comes back to ${name}`, `No royal grain for ${name}`, `${name} must find its own bread`]) : `The toll goes back to ${name}`,
    }[optionId];
    addEntry(state, 'ruling', headline, account[optionId], shire.id);
  }
  if (!build) recordOffer();
  return state;
}

// Court grants and Council commissions share the project, payment and reeve record.
export function grantCommission(previous, shireId, kind, to) {
  const shire = getShire(previous, shireId);
  const work = WORKS[kind];
  const state = structuredClone(previous);
  state.silver -= work.cost;
  const name = kind === 'road' ? `Royal road to ${shireInfo(to).name}` : work.name;
  remember(state, getShire(state, shireId), 'commission', `In ${when(state.turn)} the Crown granted ${shireInfo(shireId).name} a ${name.toLowerCase()}.`, { work: kind });
  getShire(state, shireId).project = { kind, ...(kind === 'road' ? { to } : {}), completes: state.turn + work.duration };
  const claim = activeClaim(shire);
  if (claim?.waiting && (claim.kind === 'work' || (claim.kind === 'hunger' && kind === 'granary'))) {
    recordRemedy(state, [shireId], { before: previous });
  }
  addEntry(state, 'works', `${shireInfo(shireId).name} begins local works`, `The Crown gave the builders in ${shireInfo(shireId).name} until ${when(state.turn + work.duration)} to finish the ${name.toLowerCase()}.`, shireId);
  return state;
}
