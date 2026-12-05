import '@fontsource-variable/dm-sans';
import '@fontsource-variable/fraunces';
import './style.css';
import { courtSound, setSound, soundEnabled } from './sound.js';
import { icon } from './icons.js';
import royalArms from './art/ornaments/royal-arms.svg?url';
import { charge, print, woodcut } from './illustrations.js';
import {
  HIGH_AUTHORITY, REPAIR_AGE, workTerms, remainingCommons, goodCommons, householdCapacity, workAge, repairCost, ROYAL_ACTIONS, SHIRES, POLICIES, SEASONS, WORKS, SEASON_MS, advanceSeason, catchUp, dateLabel, gameStats,
  claimantRequest, neighborVerdict, petitionMemory, newRealm, number, petitionDetails, rule, shireEffects, shireInfo, shireRoutes, shireStatus, weatherName,
} from './realm.js';
import { forecastSeason, summarizeAbsence } from './observatory.js';
import { chronicleEntries, reeveRecord } from './records.js';
import { REFERENCE } from './reference.js';
import { carryOut, liveReceipts, recordOrder, retractOrder, UNDO_MS } from './decisions.js';
import { restoreSave, STORAGE_KEY } from './save.js';

const LIVE_SPEEDS = [1, 4, 10];
const TABS = [
  ['realm', 'Realm', 'castle'], ['petitions', 'Court', 'scale'],
  ['council', 'Council', 'landmark'], ['chronicle', 'Chronicle', 'book-open'],
];

const SEASON_ICONS = ['sprout', 'sun', 'wheat', 'snowflake'];
const WEATHER_ICONS = { mild: 'sun', rain: 'cloud-rain', dry: 'sun', frost: 'snowflake', flood: 'waves' };

const app = document.querySelector('#app');
const announcement = document.querySelector('#announcement');
const standalone = matchMedia('(display-mode: standalone)');
const newRealmDialog = document.querySelector('#new-realm');
const freshRealm = () => newRealm(Date.now(), crypto.getRandomValues(new Uint32Array(1))[0]);
const fallback = freshRealm();
let state = fallback;
let journal = null;
let notice = null;
let storageAvailable = true;
let saveReadFailed = false;
let rawSave;
try {
  rawSave = localStorage.getItem(STORAGE_KEY);
  const saved = restoreSave(rawSave, fallback.version);
  if (saved) {
    const { decisionJournal, ...realm } = saved;
    state = realm;
    journal = liveReceipts(decisionJournal, realm.turn, Date.now()).length ? decisionJournal : null;
    if (!document.hidden) applyAway(Date.now());
    // Check the restored realm can take the same simulation path the opening view uses.
    forecastSeason(state);
  }
} catch {
  state = fallback;
  journal = null;
  storageAvailable = false;
  saveReadFailed = rawSave != null;
}

let selectedShire = 'reedmere';
let selectedPetition;
let tab = 'realm';
let mapMode = 'map';
let watching = false;
let previousFrame = Date.now();
let previousSave = Date.now();
let awayStartedAt = document.hidden ? state.savedAt : null;
let previousView = 'realm';
let panelFocus = '';
const expanded = new Map();
let watchLock;
let lockPending = false;

const strip = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]));
const button = (action, label, contents, className = '', attributes = '') =>
  `<button type="button" data-action="${action}" class="${className}" ${label ? `aria-label="${strip(label)}" title="${strip(label)}"` : ''} ${attributes}>${contents}</button>`;

function applyAway(now) {
  const { state: updated, gains } = catchUp(state, now);
  if (gains.blocks && journal) {
    journal = recordOrder(journal, state, { action: 'away-income', at: now,
      savedAt: state.savedAt, awayElapsed: state.awayElapsed ?? 0 });
  }
  state = updated;
  notice = gains.blocks ? summarizeAbsence(state, gains) : null;
}

function save(now = Date.now()) {
  state.savedAt = now;
  previousSave = now;
  if (!storageAvailable) return;
  try {
    // An older window can still autosave after another window replaces the realm.
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored !== rawSave && stored && JSON.parse(stored).realmId !== state.realmId) {
      storageAvailable = false;
      location.reload();
      return;
    }
    const next = JSON.stringify(journal ? { ...state, decisionJournal: journal } : state);
    localStorage.setItem(STORAGE_KEY, next);
    rawSave = next;
  } catch {
    storageAvailable = false;
  }
}

const shireCharges = { highfell: 'ram', greenholt: 'oak', kingsbridge: 'bridge',
  barleywick: 'sheaf', reedmere: 'reeds', thornabbey: 'abbey' };
const policyCharges = { customary: 'scales', light: 'remitted-penny', roads: 'fingerpost', levy: 'purse' };

function arms(id) {
  return `<span class="arms arms-${id}" aria-hidden="true">${charge(shireCharges[id])}</span>`;
}

function mapArms(id) {
  return `<span class="arms arms-${id}" aria-hidden="true">${icon(shireInfo(id)?.icon ?? 'crown')}</span>`;
}

function navigation() {
  const activeTab = tab === 'shire' ? 'realm' : tab;
  return `<nav class="main-nav" aria-label="Game views">
      ${TABS.map(([id, name, glyph]) => button('tab', '', `${icon(glyph)}<span>${name}</span>${id === 'petitions' && state.petitions.length ? `<span class="nav-count" aria-label="${state.petitions.length} pending petitions">${state.petitions.length}</span>` : ''}`,
        `nav-button${activeTab === id ? ' active' : ''}`, `data-value="${id}" ${activeTab === id ? 'aria-current="page"' : ''}`)).join('')}
    </nav>`;
}

function header() {
  return `<header class="site-header"><div class="header-inner">
    <button class="wordmark" type="button" data-action="tab" data-value="realm">
      <img class="royal-arms" src="${royalArms}" alt=""><span>Crown <i>&amp;</i> Shire</span>
    </button>
    ${standalone.matches ? '' : navigation()}
    <div class="header-tools">
      ${button('reference', 'Rules', icon('book-open'), 'tool', tab === 'reference' ? 'aria-current="page"' : '')}
      ${button('tab', 'Settings', icon('settings'), 'tool', `data-value="settings" ${tab === 'settings' ? 'aria-current="page"' : ''}`)}
    </div>
  </div></header>`;
}

function masthead() {
  const { silver, legitimacy } = gameStats(state);
  const titles = { realm: 'The Realm', petitions: 'Royal Court', council: 'The Council', chronicle: 'The Chronicle',
    shire: shireInfo(selectedShire).name, settings: 'Settings', reference: 'Rules of the Realm' };
  return `<section class="masthead" aria-label="Realm status">
    <div class="page-title"><span class="season-frame">${print(`seasons/${SEASONS[state.turn % 4].toLowerCase()}`)}</span>
      <div><p class="dateline">${dateLabel(state.turn)}</p><h1>${titles[tab]}</h1></div></div>
    <dl class="crown-accounts"><div><dt>${icon('coins')} Treasury</dt><dd>${number(silver)} <small>silver</small></dd></div>
      <div><dt>${icon('shield')} Legitimacy</dt><dd>${legitimacy}<small> / 100</small></dd></div></dl>
    <div class="clock"><span class="pace-label">${state.speed ? 'Season pace' : 'Paused'}</span>
      <div class="clock-controls" role="group" aria-label="Season controls">
        ${button('pause', state.speed ? 'Pause seasons' : 'Resume seasons', icon(state.speed ? 'pause' : 'play'), 'clock-button')}
        ${LIVE_SPEEDS.map(speed => button('speed', `Live speed ${speed}×`, `${speed}×`, 'clock-button speed',
          `data-value="${speed}" aria-pressed="${state.speed === speed}"`)).join('')}
        ${button('advance', 'Advance one season', icon('skip-forward'), 'clock-button')}
      </div><div class="clock-progress" aria-hidden="true"><div></div></div>
    </div>
  </section>`;
}

function how(section = '') {
  return button('reference', '', 'How this works', 'text-button', `data-value="${section}"`);
}

function expandable(key, label, content, openByDefault = false, heading = false) {
  const open = expanded.get(key) ?? openByDefault;
  const body = typeof content === 'function' ? (open ? content() : '') : content;
  const escapedKey = strip(key);
  return `<div class="disclosure">${heading ? '<h3>' : ''}${button('expand', '', `${icon('chevron-right')} <span>${label}</span>`, 'disclosure-button',
    `data-value="${escapedKey}" aria-expanded="${open}" aria-controls="body-${escapedKey}"`)}${heading ? '</h3>' : ''}
    <div id="body-${escapedKey}" class="disclosure-body"${open ? '' : ' hidden'}>${body}</div></div>`;
}

const range = ({ low, high }) => low === high ? number(low) : `${number(low)}–${number(high)}`;
const seasons = count => `${count} ${count === 1 ? 'season' : 'seasons'}`;
const horizon = forecast => `Next season forecast · ${dateLabel(forecast.turn)}`;

const FORECAST_LABELS = { secure: 'Enough grain expected', 'at-risk': 'Could run short', short: 'Shortfall expected' };

function tradeMovements() {
  return state.shires.flatMap((receiver) => (receiver.report?.partners ?? []).flatMap((partner) => {
    const from = shireInfo(partner.id) ?? SHIRES.find(({ name }) => name === partner.name);
    return from ? [{ from, to: shireInfo(receiver.id), grain: partner.grain }] : [];
  }));
}

function routeStyle(from, to) {
  return `--sx:${from.x};--sy:${from.y};--dx:${to.x - from.x};--dy:${to.y - from.y};--ex:${to.x};--ey:${to.y}`;
}

function mapEnvironment(movements) {
  return `<div class="map-environment" data-turn="${state.turn}" data-weather="${state.weather}" aria-hidden="true">
    <div class="map-weather weather-${state.weather}"></div>
    ${movements.map(({ from, to, grain }, index) =>
      `<div class="map-trail past-trade" style="${routeStyle(from, to)}"></div><span class="caravan" style="${routeStyle(from, to)};--stagger:${index % 4};--direction:${to.x >= from.x ? 1 : -1}">${icon('cart')}<b>${grain}</b></span>`).join('')}
  </div>`;
}

function forecastPaths(forecast) {
  const shire = forecast.shires[selectedShire];
  return shire.partners.map((partner) => {
    const from = shireInfo(partner.id) ?? SHIRES.find(({ name }) => name === partner.name);
    return from ? `<div class="map-trail future-trade" aria-hidden="true" style="${routeStyle(from, shireInfo(selectedShire))}"></div>` : '';
  }).join('');
}

function forecastPanel(forecast, id = selectedShire) {
  const shire = forecast.shires[id];
  const amounts = [
    ['Already stored', number(shire.opening)], ['Harvest', range(shire.harvest)],
    ['Trade in', range(shire.imports)], ['Needed', number(shire.need)],
  ];
  const suppliers = shire.partners.map(({ name }) => name);
  return `<section class="forecast-strip" id="forecast" tabindex="-1" aria-label="${shireInfo(id).name} grain forecast">
    <div class="forecast-top"><h3>${icon(SEASON_ICONS[forecast.turn % 4])} ${horizon(forecast)}</h3>
      <span class="forecast-risk ${shire.risk}">${FORECAST_LABELS[shire.risk]}</span>
    </div>
    <dl class="forecast-numbers">${amounts.map(([label, amount]) => `<div><dt>${label}</dt><dd>${amount}</dd></div>`).join('')}</dl>
    ${shire.shortage.high ? `<p class="forecast-consequence">Projected shortage of ${range(shire.shortage)} grain.</p>` : ''}
    ${suppliers.length ? `<p class="forecast-sources">Potential imports from ${strip(suppliers.join(', '))}</p>` : ''}
  </section>`;
}

function realmMap(forecast, movements, group) {
  const showingMap = watching || mapMode === 'map';
  const royalRoads = state.shires.filter(s => s.roadTo || s.project?.to);
  const blocked = shireRoutes(state, selectedShire).filter((route) => route.embargo);
  const latest = state.chronicle[0];
  return `<section class="panel board-panel" aria-labelledby="board-title">
    <div class="panel-header">
      <div class="panel-heading"><h2 id="board-title" tabindex="-1">${group ? group.label : 'The Six Shires'}</h2></div>
      <div class="board-controls">
      ${!watching ? `<div class="view-switch" aria-label="Shire display">
        ${button('map-mode', '', 'Map', mapMode === 'map' ? 'chosen' : '', `data-value="map" aria-pressed="${mapMode === 'map'}"`)}
        ${button('map-mode', '', 'Ledger', mapMode !== 'map' ? 'chosen' : '', `data-value="ledger" aria-pressed="${mapMode !== 'map'}"`)}
      </div>` : ''}
      ${button('watch', watching ? 'Exit watch mode' : 'Watch the realm', `${icon('eye')}<span>${watching ? 'Exit watch' : 'Watch'}</span>`, watching ? 'watch-button chosen' : 'watch-button', `aria-pressed="${watching}"`)}
      </div>
    </div>
    ${showingMap ? `<div class="realm-map season-${SEASONS[state.turn % 4].toLowerCase()}${state.speed ? '' : ' clock-paused'}" role="group" aria-label="Map of the six shires">
      ${mapEnvironment(movements)}
      ${royalRoads.map(s => {
        const to = shireInfo(s.roadTo ?? s.project.to);
        const status = s.worn?.includes('road') ? 'worn' : s.roadTo ? 'open' : 'building';
        const style = routeStyle(shireInfo(s.id), to);
        const label = `Royal road from ${shireInfo(s.id).name} to ${to.name}, ${status}`;
        return `<div class="map-trail royal-road ${status}" style="${style}"></div><span class="map-closure road-marker" role="img" aria-label="${label}" title="${label}" style="${style}">${icon(status === 'open' ? 'route' : 'wrench')}</span>`;
      }).join('')}
      ${forecastPaths(forecast)}
      ${blocked.map((route) => {
        const style = routeStyle(shireInfo(route.id), shireInfo(selectedShire));
        return `<div class="map-trail blocked-trade" aria-hidden="true" style="${style}"></div><span class="map-closure" aria-hidden="true" style="${style}">${icon('minus')}</span>`;
      }).join('')}

      ${SHIRES.map((info) => {
        const shire = state.shires.find(({ id }) => id === info.id);
        const status = shireStatus(shire);
        const works = shire.built.map((kind) => WORKS[kind].name);
        if (shire.project) works.push(`${WORKS[shire.project.kind].name} under construction`);
        const risk = forecast.shires[info.id].risk;
        return button('shire', [info.name, status, FORECAST_LABELS[risk], ...works].join(', '),
          `<span class="pin-label">${mapArms(info.id)}<span>${info.name}</span>${risk !== 'secure' ? `<b class="pin-risk ${risk}" aria-hidden="true">!</b>` : ''}</span>
            ${works.length ? `<span class="pin-works" aria-hidden="true">${shire.built.map((kind) => icon(WORKS[kind].icon)).join('')}${shire.project ? icon('wrench') : ''}</span>` : ''}`,
          `map-pin ${status.toLowerCase()}${info.id === selectedShire ? ' chosen' : ''}`,
          `data-value="${info.id}" style="--x:${info.x}%;--y:${info.y}%" `);
      }).join('')}
    </div>` : group ? `<div class="shire-ledger">
      ${group.rows.map(({ id, detail }) => button('shire', '',
        `<strong>${shireInfo(id).name}</strong><span>${strip(detail)}</span>`, 'attention-link',
        `data-value="${id}" data-section="${group.id}"`)).join('') || '<p class="muted">Nothing needs attention this season.</p>'}
    </div>` : `<div class="shire-ledger">
      ${SHIRES.map((info) => {
        const shire = state.shires.find(({ id }) => id === info.id);
        const status = shireStatus(shire);
        return button('shire', '',
          `${arms(info.id)}<strong>${info.name}</strong><span>${shire.grain} grain</span><span class="status ${status.toLowerCase()}"><i></i>${status}</span>`,
          `ledger-line${selectedShire === info.id ? ' chosen' : ''}`,
          `data-value="${info.id}" `);
      }).join('')}
    </div>`}
    ${showingMap ? `<div class="map-key"><span class="map-weather-label">${icon(WEATHER_ICONS[state.weather])} ${weatherName(state.weather)}</span>
      ${SHIRES.some(({ id }) => forecast.shires[id].risk !== 'secure') ? '<span><b class="risk-key">!</b> Grain at risk</span>' : ''}
      ${royalRoads.length ? `<span>${icon('route')} Royal road · ${icon('wrench')} Building or worn</span>` : ''}
      ${movements.length ? '<span><i class="key-trade"></i> Grain moved this season</span>' : ''}
      ${forecast.shires[selectedShire].partners.length ? '<span><i class="key-forecast"></i> Possible grain route</span>' : ''}
      ${blocked.map(({ name, embargo }) => `<span class="blocked-key"><i class="key-blocked"></i> ${name} road closed for ${embargo} ${embargo === 1 ? 'season' : 'seasons'}</span>`).join('')}
    </div>` : ''}
    ${watching && latest ? `<div class="map-event">${icon(CHRONICLE_ICONS[latest.type] ?? 'book-open')} <strong>${strip(latest.title)}</strong></div>` : ''}
  </section>`;
}

function hearingTerms(petition, detail) {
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

function docketEntries() {
  return state.petitions.map(petition => {
    const detail = petitionDetails(state, petition);
    return { petition, detail, ...hearingTerms(petition, detail) };
  }).sort((a, b) => a.remaining - b.remaining);
}

function rulingForecast(petition, option, baseline) {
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

function petitionPanel(forecast) {
  const docket = docketEntries();
  const active = docket.find(entry => entry.petition.id === selectedPetition) ?? docket[0];
  return `<div class="petition-grid">
    <section class="panel docket-panel" aria-labelledby="docket-title">
      <div class="panel-header"><div class="panel-heading"><h2 id="docket-title" tabindex="-1">The Docket</h2></div>${how('petitions')}</div>
      <div class="settings-list">${docket.length ? docket.map(({ petition, detail, remaining }) =>
        button('petition', '', `${arms(petition.shire)}<span><strong>${strip(detail.title)}</strong><small>Rule within ${seasons(remaining)}</small></span>${icon('chevron-right')}`,
          'docket-item', `data-value="${strip(petition.id)}" aria-controls="hearing" aria-pressed="${active.petition === petition}"`)).join('')
        : '<p class="muted empty-docket">New petitions will appear here.</p>'}
      </div>
    </section>
    <section class="panel petition-panel" id="hearing" tabindex="-1" aria-label="Royal hearing">
      ${active ? hearing(active, forecast) : `<div class="petition-empty"><h3>The court is quiet</h3><p>Watch the next season unfold.</p>
      ${button('advance', '', `Advance a season ${icon('arrow-right')}`, 'text-button')}</div>`}
    </section>
  </div>`;
}

function testimony(petition, detail, words) {
  const shire = shireInfo(petition.shire);
  const traders = petition.kind === 'appeal';
  return `<div class="testimony">
    ${woodcut(traders ? 'trade/merchants' : `reeves/${shire.id}`)}
    <div class="petition-subject">${strip(detail.subject)}</div><h3>${strip(detail.title)}</h3>
    <blockquote class="petition-cause"><p>“${strip(words)}”</p>
      <cite>${traders ? 'The traders' : `Reeve ${shire.reeve}`} of ${shire.name}</cite></blockquote>
  </div>`;
}

function actionMark(glyph) {
  return `<span class="directive-icon" aria-hidden="true">${icon(glyph)}</span>`;
}

const rulingShields = { relief: 'sheaf', requisition: 'cart', allot: 'plough', town: 'key',
  uphold: 'gate', buyout: 'purse', confirm: 'charter', settle: 'settlement', decline: 'oak-sprig' };

function rulingMark(petition, option) {
  let subject = rulingShields[option.id];
  if (option.id === 'claimant') subject = petition.shire;
  if (option.id === 'respondent') subject = petition.other;
  if (option.id === 'arbitrate') subject = option.icon === 'route' ? 'milestone' : 'scales';
  if (option.id === 'grant') subject = petition.kind === 'granary' ? 'granary' : 'purse';
  return print(`rulings/${subject}`);
}

function hearing({ petition, detail, remaining, consequence, enforcement }, forecast) {
  const parties = [petition.shire, petition.other].filter(Boolean);
  const history = parties.map(id => {
    const words = petitionMemory(petition, state.shires.find(shire => shire.id === id));
    return words ? `<p>${arms(id)}<span><strong>${shireInfo(id).reeve} of ${shireInfo(id).name}</strong>“${strip(words)}”</span></p>` : '';
  }).join('');
  return `<div class="petition-paper">
    ${testimony(petition, detail, petition.cause)}
    <p class="hearing-deadline"><strong>Rule within ${seasons(remaining)}</strong><br><b>Without a ruling</b> · ${strip(consequence)}</p>
    ${history ? `<div class="hearing-history">${history}</div>` : ''}
    <div class="hearing-links">${parties.map(id => button('shire', '', `View ${shireInfo(id).name}`, 'text-button', `data-value="${id}"`)).join('')}
      ${state.petitions.length > 1 ? button('case-list', '', `Docket (${state.petitions.length}) ${icon('chevron-right')}`, 'text-button docket-jump') : ''}
      <span class="muted">Filed ${dateLabel(petition.opened)}</span>
    </div>
  </div>
  <div class="ruling-panel">
    <div class="directives">
      <h4>Issue a ruling</h4>
      ${detail.options.map(option => {
        const short = (option.cost ?? 0) > state.silver;
        const disabled = option.disabled || short;
        return button('rule', '',
          `${rulingMark(petition, option)}<span class="directive-content"><strong>${strip(option.name)}</strong><small>${strip(option.text)}</small>
          ${enforcement && ['claimant', 'settle'].includes(option.id) ? `<small>${enforcement}</small>` : ''}
          ${disabled ? `<small>${short ? 'The treasury is short of silver.' : 'Ruling unavailable.'}</small>` : ''}
          </span>${option.cost ? `<span class="directive-cost">${icon('coins')} ${option.cost}<span class="sr-only"> silver</span></span>` : ''}`,
          'directive', `data-value="${strip(option.id)}" data-petition="${strip(petition.id)}" ${disabled ? 'disabled' : ''}`);
      }).join('')}
    </div>
    ${expandable(`outlook-${petition.id}`, 'Compare grain forecasts', () => `<p class="muted">${horizon(forecast)} · Current → after ruling</p>
      ${detail.options.map(option => `<div class="outlook-option"><strong>${strip(option.name)}</strong>${rulingForecast(petition, option, forecast)}</div>`).join('')}`)}
  </div>`;
}

const CHRONICLE_ICONS = { weather: 'waves', trade: 'route', people: 'users-round', petition: 'scroll-text', ruling: 'scale', works: 'wrench' };

function watchActivity(movements) {
  const entries = state.summary?.events?.length ? state.summary.events : state.chronicle.filter(({ turn }) => turn === state.turn);
  return `<section class="panel watch-activity" aria-labelledby="activity-title">
    <div class="panel-header"><div class="panel-heading"><span class="heading-icon">${icon('eye')}</span><h2 id="activity-title">Across the Realm</h2></div>
    </div>
    ${state.summary ? `<div class="watch-totals">
      <span>${icon('wheat')} <strong>${state.summary.imported}</strong> grain traded</span>
      <span>${icon('layers')} <strong>${state.summary.shortages}</strong> shires short of grain</span>
    </div>` : ''}
    <div class="chronicle-entries">
      ${entries.slice(0, 5).map((entry) => `<article class="chronicle-entry">
        <span class="entry-icon ${entry.type}">${icon(CHRONICLE_ICONS[entry.type] ?? 'book-open')}</span>
        <div class="entry-copy"><h3>${strip(entry.title)}</h3><p>${strip(entry.detail)}</p></div>
      </article>`).join('')}
    </div>
    ${movements.length ? `<div class="watch-trade">
      <h3>Grain on the roads</h3>
      <ul>${movements.map(({ from, to, grain }) => `<li><span>${from.name} to ${to.name}</span><strong>${grain} grain</strong></li>`).join('')}</ul>
    </div>` : ''}
  </section>`;
}

function chronicle() {
  const groups = new Map();
  for (const entry of chronicleEntries(state)) {
    if (!groups.has(entry.turn)) groups.set(entry.turn, []);
    groups.get(entry.turn).push(entry);
  }
  return `<section class="panel chronicle-panel" aria-labelledby="chronicle-title">
    <div class="panel-header">
      <div class="panel-heading"><h2 id="chronicle-title">Seasonal record</h2></div>
      <span class="muted">Through ${dateLabel(state.turn)}</span>
    </div>
    ${[...groups].sort(([a], [b]) => b - a).map(([turn, entries], index) =>
      expandable(`chronicle-${turn}`, dateLabel(turn), `<div class="chronicle-entries">
        ${entries.map(entry => `<article class="chronicle-entry">
          <span class="entry-icon ${entry.type}">${icon(CHRONICLE_ICONS[entry.type] ?? 'book-open')}</span>
          <div class="entry-copy"><h3>${strip(entry.title)}</h3><p>${strip(entry.detail)}</p></div>
        </article>`).join('')}
      </div>`, index === 0, true)).join('')}
  </section>`;
}

function council() {
  return `<section class="panel council-panel" aria-labelledby="council-title">
    <div class="panel-header"><div class="panel-heading"><h2 id="council-title">Standing Policy</h2></div>
    <span class="muted">Applies to all six shires</span></div>
    <div class="settings-list">
      ${Object.entries(POLICIES).map(([id, policy]) => {
        const queued = id === state.nextPolicy && state.nextPolicy !== state.policy;
        const active = id === state.policy;
        const label = queued ? 'Next season' : active ? (state.nextPolicy === id ? 'In force' : 'Keep in force') : 'Set policy';
        return button('policy', '', `<span class="directive-icon">${charge(policyCharges[id])}</span>
          <span class="policy-copy"><strong>${policy.name}</strong><small>${policy.description}</small></span>
          <span class="policy-status">${queued ? icon('clock-3') : active ? icon('check') : ''}${label}</span>`, 'setting-row policy-choice',
          `data-value="${id}" ${id === state.nextPolicy ? 'disabled' : ''}`);
      }).join('')}
    </div>
  </section>`;
}

function shirePicker() {
  return expandable('shire-picker', 'Choose a shire', `<div class="shire-picker" role="group" aria-label="Choose a shire">
    ${SHIRES.map(({ id, name }) => button('shire', '', name, 'setting-button',
      `data-value="${id}" ${tab === 'shire' && id === selectedShire ? 'aria-current="true"' : ''}`)).join('')}
  </div>`);
}

function reevePanel(shire) {
  const info = shireInfo(shire.id);
  const entries = reeveRecord(state, shire);
  const list = items => `<ul class="shire-effects">${items.map(event =>
    `<li><strong>${dateLabel(event.turn)}</strong><p>${strip(event.detail)}</p></li>`).join('')}</ul>`;
  return `<section id="reeve" tabindex="-1"><h3>Reeve ${info.reeve}’s record</h3>
    ${shire.claimant ? `<p class="claimant-note"><strong>Backs the rival claimant</strong><br>“${strip(claimantRequest(state, shire))}”</p>` : ''}
    ${entries.length ? list(entries.slice(0, 3)) : '<p class="muted">No events recorded yet.</p>'}
    ${entries.length > 3 ? expandable(`older-${shire.id}`, `Earlier entries (${entries.length - 3})`, list(entries.slice(3))) : ''}
  </section>`;
}

function initiativePanel() {
  const remaining = Math.max(0, (state.nextRoyalAction ?? 0) - state.turn);
  return expandable(`actions-${selectedShire}`, 'Royal actions', `
    ${remaining ? `<p class="muted">Next order in ${seasons(remaining)}.</p>` : ''}
    ${Object.entries(ROYAL_ACTIONS).map(([key, action]) => {
      const reason = remaining ? `Next order in ${seasons(remaining)}.` : action.cost > state.silver ? 'The treasury is short of silver.' : '';
      return button('royal-action', '',
        `${actionMark(action.icon)}<span class="directive-content"><strong>${action.name}</strong><small>${action.text}</small>${reason ? `<small>${reason}</small>` : ''}</span><span class="directive-cost">${action.cost} silver</span>`,
        'directive', `data-value="${key}" data-shire="${selectedShire}" ${reason ? 'disabled' : ''}`);
    }).join('')}`);
}

function selectedShirePanel(forecast) {
  const shire = state.shires.find(({ id }) => id === selectedShire);
  const info = shireInfo(selectedShire);
  const report = shire.report;
  const status = shireStatus(shire);
  const effects = shireEffects(state, shire.id);
  const quantities = [['Opening stores', report?.opening], ['Harvest', report?.harvest], ['Traded in', report?.bought], ['Traded out', report?.sent], ...(report?.recovered ? [['Court repayment received', report.recovered]] : []), ...(report?.repaid ? [['Court repayment sent', report.repaid]] : []), ['Households ate', report?.eaten], ['Storage loss', report?.loss], ...(report?.grainDues ? [['Surplus remitted as dues', report.grainDues]] : []), ['Closing stores', report?.closing]];
  return `<section class="panel shire-panel">
    <div id="shire-heading" class="panel-header" tabindex="-1">
      <div class="shire-scene">${woodcut(`shires/${info.id}`)}${woodcut(`reeves/${info.id}`)}</div>
      <div class="shire-caption"><span class="status ${status.toLowerCase()}"><i></i>${status}</span><h2>${info.terrain}</h2>
        <p class="reeve-byline"><small>Shire reeve</small><strong>${info.reeve} of ${info.name}</strong></p></div>${how()}
    </div>
    <div class="shire-detail">
      ${shirePicker()}
      <div class="local-stats"><div><span>Grain on hand</span><strong>${shire.grain}</strong></div><div><span>Households</span><strong>${shire.homes}</strong></div><div><span>Contentment</span><strong>${shire.contentment}<small>/100</small></strong></div></div>
      ${forecastPanel(forecast, shire.id)}
      <section id="works" tabindex="-1">${expandable(`works-${shire.id}`, 'Commission local works', localWorks(shire, info))}</section>
      ${initiativePanel()}
      ${reevePanel(shire)}
      ${expandable(`ledger-${shire.id}`, 'Grain ledger', `
      ${report ? `<div class="grain-ledger">${quantities.map(([label, value]) => `<div><span>${label}</span><strong>${value}</strong></div>`).join('')}</div>
        <p class="muted">${shire.extraPlots ? `The harvest includes ${report.fieldHarvest ?? 0} grain from ${report.workedPlots ?? 0} worked expansion plots. ${report.fodder ? `Winter fodder claimed ${report.fodder} grain. ` : ''}` : ''}${report.shortage ? `${report.shortage} grain short this season.` : 'Local households had enough grain this season.'} ${report.fairDue ? `The abbey retained ${report.fairDue} grain in fair dues before delivery. ` : ''}${report.fairRevenue ? `Fair receipts added ${report.fairRevenue} silver to the abbey’s dues. ` : ''}${report.marketDues ? `Stall dues added ${report.marketDues} silver before local tax reductions. ` : ''}${report.dried ? `The kiln recovered ${report.dried} grain from the wet harvest. ` : ''}${report.roadRevenue ? `Royal road receipts added ${report.roadRevenue} silver. ` : ''}${report.partners.map((partner) => `${strip(partner.name)} sent ${partner.grain}.`).join(' ')}</p>` : '<p class="muted">The ledger opens after the first season.</p>'}`)}
      ${effects.length ? `<h3>Agreements and disputes</h3>
        <ul class="shire-effects">${effects.map(({ label, detail, expires }) =>
          `<li><strong>${strip(label)}</strong>${expires != null ? `<span>Through ${dateLabel(expires)}</span>` : ''}<p>${strip(detail)}</p></li>`).join('')}</ul>` : ''}
      ${expandable(`routes-${shire.id}`, 'Trade routes', `<p class="muted">Trade friction ${shire.friction}/12</p>
      <div class="route-list">${shireRoutes(state, info.id).map(route => {
        const verdict = neighborVerdict(shire, route.id);
        const standing = verdict ? ` · Last judgment ${strip(verdict.outcome)} (${dateLabel(verdict.turn)})` : '';
        const road = route.embargo ? `Closed · ${route.embargo} seasons` :
          `${route.safePassage ? 'Safe passage · ' : ''}Trust ${route.trust}/5 · Up to ${route.capacity} grain/season`;
        return `<div><strong>${route.name}</strong><span>${shire.roadTo === route.id || state.shires.find(s => s.id === route.id)?.roadTo === shire.id ? 'Royal road · ' : ''}${road}${standing}</span></div>`;
      }).join('')}</div>`)}
    </div>
  </section>`;
}

const WORK_SUMMARIES = {
  timber: 'Supplies repair timber.',
  court: 'Covers eligible mediation fees.',
  fair: 'Collects grain and silver from ordinary exports.',
  road: 'Increases capacity and earns road receipts.',
  terraces: 'Improves marginal fields.',
  kiln: 'Recovers grain from wet harvests.',
  granary: 'Increases storage and reduces spoilage.',
  market: 'Adds capacity on established routes and collects stall dues.',
  drainage: 'Protects worked fields in wet seasons.',
};

function localWorks(shire, info) {
  const project = shire.project;
  return `
    ${project ? `<p class="work-progress">${icon('wrench')} ${WORKS[project.kind].name} completes in ${seasons(project.completes - state.turn)}.</p>` : ''}
    <div class="works-options">${Object.entries(WORKS).filter(([, work]) => !work.sites || work.sites.includes(shire.id)).map(([kind, work]) => {
      const built = shire.built.includes(kind);
      const building = project?.kind === kind;
      const destination = shire.roadTo ?? (building ? project.to : null);
      const terms = workTerms(state, shire, kind, destination);
      const age = built ? workAge(shire, kind, state.turn) : 0;
      const repairable = age >= REPAIR_AGE;
      const cost = repairable ? repairCost(kind, state, shire.id) : work.cost;
      const projectReason = project ? 'Works slot occupied.' : '';
      const silverReason = cost > state.silver ? 'The treasury is short of silver.' : '';
      const roadChoices = kind === 'road' && !destination;
      const reason = repairable ? projectReason || silverReason
        : built ? 'Already built.' : building ? 'Under construction.' : projectReason ||
          (!terms.eligible && kind === 'kiln' ? 'Needs a working granary.' : '') || silverReason;
      const name = kind === 'road' && destination ? `Road to ${shireInfo(destination).name}` : work.name;
      const workDetails = [work.description, roadChoices ? '' : terms.effect].filter(Boolean).join(' ');
      return `<article class="work-item">
        <div class="work-main">${print(`works/${kind}`)}<div><strong>${name}</strong>
          <p>${WORK_SUMMARIES[kind]}${built || building ? '' : ` ${seasons(work.duration)} to build.`}</p>
          ${repairable ? `<p>${shire.worn?.includes(kind) ? 'Out of service' : 'Ageing'} · ${seasons(age)} old.${cost < repairCost(kind) ? ' Includes Greenholt’s timber discount.' : ''}</p>` : ''}
          ${reason ? `<p class="work-reason">${reason}</p>` : ''}
        </div>
        ${roadChoices ? '' : button(repairable ? 'repair' : 'work', '',
          repairable ? `Repair · ${cost} silver` : built ? 'Built' : building ? 'Building' : `Build · ${cost} silver`,
          'setting-button', `data-value="${kind}" aria-label="${repairable ? 'Repair' : built ? 'Built' : building ? 'Building' : 'Build'} ${name}${built && !repairable || building ? '' : `, ${cost} silver`}" ${reason ? 'disabled' : ''}`)}
        </div>
        ${expandable(`work-${shire.id}-${kind}`, roadChoices ? 'Choose a road destination' : `Details · ${name}`, `<p>${strip(workDetails)}</p>
          ${roadChoices ? info.neighbors.map(to => {
            const route = workTerms(state, shire, kind, to);
            const blocked = !route.eligible ? 'This neighbor already sponsors this route.' : projectReason || silverReason;
            return button('work', '', `<span class="directive-icon">${charge('bridge')}</span><span class="directive-content"><strong>Road to ${shireInfo(to).name}</strong>
              ${route.eligible ? `<small>${strip(route.effect)}</small>` : ''}${blocked ? `<small>${blocked}</small>` : ''}</span><span class="directive-cost">${work.cost} silver</span>`, 'directive',
              `data-value="road" data-to="${to}" ${blocked ? 'disabled' : ''}`);
          }).join('') : ''}`)}
      </article>`;
    }).join('')}</div>`;
}

function attentionGroups(forecast) {
  const risks = state.shires.filter(s => forecast.shires[s.id].risk !== 'secure')
    .sort((a, b) => forecast.shires[b.id].shortage.low - forecast.shires[a.id].shortage.low ||
      forecast.shires[b.id].shortage.high - forecast.shires[a.id].shortage.high);
  const works = state.shires.flatMap(shire => shire.built.map(kind => ({
    id: shire.id, kind, age: workAge(shire, kind, state.turn), worn: shire.worn?.includes(kind),
  }))).filter(work => work.age >= REPAIR_AGE).sort((a, b) => b.age - a.age);
  const reeves = state.shires.filter(s => s.claimant);
  const count = (n, singular, plural) => `${n} ${n === 1 ? singular : plural}`;
  return [
    { id: 'forecast', count: risks.length,
      label: `${count(risks.length, 'shire', 'shires')} ${risks.every(s => forecast.shires[s.id].risk === 'short') ? 'forecast short' : 'at risk of shortage'} · ${dateLabel(forecast.turn)}`,
      rows: risks.map(({ id }) => ({ id, detail: `${FORECAST_LABELS[forecast.shires[id].risk]} · ${range(forecast.shires[id].shortage)} grain` })) },
    { id: 'works', count: works.length, label: `${count(works.length, 'work', 'works')} worn or ageing`,
      rows: works.map(w => ({ id: w.id, detail: `${WORKS[w.kind].name} · ${w.worn ? 'Out of service' : 'Ageing'} (${seasons(w.age)})` })) },
    { id: 'reeve', count: reeves.length, label: `${count(reeves.length, 'reeve', 'reeves')} backing the claimant`,
      rows: reeves.map(shire => ({ id: shire.id, detail: claimantRequest(state, shire) })) },
  ];
}

function featuredPetition({ petition, detail, remaining }) {
  const request = petition.cause.match(/[^.!?]+[.!?]*$/)?.[0].trim() || petition.cause;
  return `<article class="dispatch">
    ${testimony(petition, detail, request)}
    <div class="dispatch-order"><span class="deadline">${icon('clock-3')} ${seasons(remaining)} left</span>
      ${button('docket', '', `Hear petition ${icon('arrow-right')}`, 'primary', `data-value="${strip(petition.id)}"`)}</div>
  </article>`;
}

function courtDispatch() {
  const docket = docketEntries();
  const next = docket[1];
  return `<section class="panel dispatch-panel" aria-labelledby="dispatch-title">
    <div class="panel-header"><h2 id="dispatch-title">Before the Crown</h2>
      ${docket.length ? button('case-list', `View docket, ${docket.length} pending`, `${docket.length} pending ${icon('chevron-right')}`, 'docket-count') : ''}</div>
    ${docket.length ? featuredPetition(docket[0]) : `<div class="quiet-court"><h3>The court is quiet</h3><p>All petitions have been heard.</p></div>`}
    ${next ? button('docket', '', `${arms(next.petition.shire)}<span><small>${strip(next.detail.subject)}</small><strong>${strip(next.detail.title)}</strong></span>${icon('chevron-right')}`,
      'next-case', `data-value="${strip(next.petition.id)}"`) : ''}
  </section>`;
}

function attention(groups) {
  const items = groups.filter(g => g.count).map(({ id, label, rows }) => {
    const direct = rows.length === 1;
    const glyph = { forecast: 'wheat', works: 'wrench', reeve: 'shield' }[id];
    return `<li>${button(direct ? 'shire' : 'attention-group', '', `${icon(glyph)}<strong>${label}</strong>${icon('chevron-right')}`,
      'attention-link', direct ? `data-value="${rows[0].id}" data-section="${id}"` : `data-value="${id}"`)}</li>`;
  });
  const latest = state.chronicle[0];
  if (!items.length && !latest) return '';
  return `<section class="panel attention-panel" aria-labelledby="attention-title">
    <div class="panel-header"><h2 id="attention-title">${items.length ? 'Steward’s report' : 'From the chronicle'}</h2></div>
    ${items.length ? `<ul class="attention-list">${items.join('')}</ul>` :
      button('tab', '', `<span><strong>${strip(latest.title)}</strong><small>${strip(latest.detail)}</small></span>${icon('chevron-right')}`, 'chronicle-link', 'data-value="chronicle"')}
  </section>`;
}

function realmConditions() {
  const { grain, homes } = gameStats(state);
  const netDues = state.summary && state.summary.tax - state.summary.upkeep;
  return `<section class="panel land-panel" aria-labelledby="land-title">
    <div class="panel-header"><div class="panel-heading"><h2 id="land-title">The land register</h2></div>${how('land')}</div>
    <div class="shire-detail land-conditions">
      <p class="land-totals"><span>${icon('users-round')} <strong>${number(homes)}</strong> households</span>
        <span>${icon('wheat')} <strong>${number(grain)}</strong> grain in store</span>
        ${netDues != null ? `<span>${icon('coins')} <strong>${netDues >= 0 ? '+' : '−'}${number(Math.abs(netDues))}</strong> silver after upkeep last season</span>` : ''}</p>
      <table class="land-table"><thead><tr><th scope="col">Shire</th><th scope="col">Households</th><th scope="col">Commons left</th></tr></thead>
        <tbody>${state.shires.map(shire => {
          const capacity = householdCapacity(shire);
          return `<tr><th scope="row">${button('shire', '', `${arms(shire.id)} <span>${shireInfo(shire.id).name}</span>`, 'register-name', `data-value="${shire.id}"`)}</th>
            <td>${shire.homes}/${capacity}${shire.homes >= capacity * 0.9 ? '<small>Near capacity</small>' : ''}</td>
            <td>${remainingCommons(shire)} plots${shire.fertilePlots != null ? ` <small>(${goodCommons(shire)} good)</small>` : ''}</td></tr>`;
        }).join('')}</tbody>
      </table>
      <p class="charter-note">${icon('scroll-text')} Town charters require ${HIGH_AUTHORITY} legitimacy.</p>
      ${state.lastRoadFailure ? expandable('road-failure', `Last road failure · ${dateLabel(state.lastRoadFailure.turn)}`, `<p>${strip(state.lastRoadFailure.detail)}</p>`) : ''}
      ${state.lastRot ? expandable('grain-rot', `Last grain rot · ${dateLabel(state.lastRot.turn)}`, `<p>${strip(state.lastRot.detail)}</p>`) : ''}
    </div>
  </section>`;
}

function realmCommissions() {
  const projects = state.shires.filter(({ project }) => project);
  return `<section class="panel" aria-labelledby="commissions-title">
    <div class="panel-header"><div class="panel-heading"><h2 id="commissions-title">Realm Commissions</h2></div>${how('works')}</div>
    <div class="settings-list">
      ${projects.length ? `<ul class="attention-list">${projects.map(({ id, project }) => `<li>${button('shire', '',
        `${print(`works/${project.kind}`)}<strong>${shireInfo(id).name} · ${WORKS[project.kind].name}</strong><span>Completes in ${seasons(project.completes - state.turn)}</span>`,
        'attention-link', `data-value="${id}" data-section="works"`)}</li>`).join('')}</ul>` : '<p class="muted">No works under commission.</p>'}
      <div class="commission-picker"><h3>Commission in a shire</h3><div class="shire-picker">
        ${SHIRES.map(({ id, name }) => button('shire', '', `${print(`commissions/${id}`)}<span>${name}</span>`, 'setting-button', `data-value="${id}" data-section="works"`)).join('')}
      </div></div>
    </div>
  </section>`;
}

function referenceView() {
  return `<section class="panel reference-panel" aria-labelledby="reference-title">
    <div class="panel-header"><div class="panel-heading"><h2 id="reference-title">Contents</h2></div>
      ${button('return', '', 'Back to game', 'text-button')}</div>
    <nav class="reference-index" aria-label="Reference sections">
      ${Object.entries(REFERENCE).map(([id, { title }]) => button('reference', '', title, 'text-button', `data-value="${id}"`)).join('')}
    </nav>
    ${Object.entries(REFERENCE).map(([id, { title, paragraphs }]) => `<section class="reference-section" id="reference-${id}" tabindex="-1">
      <h3>${title}</h3>${paragraphs.map(text => `<p data-rule>${strip(text)}</p>`).join('')}
      ${id === 'away' ? awayToggle() : ''}
    </section>`).join('')}
  </section>`;
}

function gameViews() {
  if (tab === 'realm') {
    const forecast = forecastSeason(state);
    const movements = tradeMovements();
    if (!watching) {
      const groups = attentionGroups(forecast);
      const group = groups.find(g => g.id === mapMode);
      return `<div class="realm-overview">${realmMap(forecast, movements, group)}
        <aside class="realm-business">${courtDispatch()}${attention(groups)}</aside>${realmConditions()}</div>`;
    }
    return `<div class="realm-grid watch-grid">${realmMap(forecast, movements)}${watchActivity(movements)}</div>`;
  }
  if (tab === 'shire') return selectedShirePanel(forecastSeason(state));
  if (tab === 'council') return `<div class="council-grid">${council()}${realmCommissions()}</div>`;
  if (tab === 'chronicle') return chronicle();
  if (tab === 'reference') return referenceView();
  if (tab === 'settings') return settings();
  return petitionPanel(forecastSeason(state));
}

function absenceNotice() {
  if (!notice) return '';
  return `<section class="absence-notice" aria-label="While you were away">
    <span class="heading-icon">${icon('clock-3')}</span>
    <div class="absence-copy"><h2>${strip(notice.headline)}</h2>
      ${notice.details.length ? `<ul>${notice.details.map((detail) => `<li>${strip(detail)}</li>`).join('')}</ul>` : ''}
    </div>
    ${button('dismiss', 'Dismiss return report', icon('check'), 'small-button')}
  </section>`;
}

function awayToggle() {
  return button('away', 'Away work', `Away work <strong>${state.awayEnabled ? 'On' : 'Off'}</strong>`, 'away-toggle',
    `aria-pressed="${Boolean(state.awayEnabled)}"`);
}

function settings() {
  return `<section class="panel settings-panel">
    <div class="panel-header"><div class="panel-heading"><h2>Game preferences</h2></div>${how('away')}</div>
    <div class="settings-list">
      <div class="setting-row">${awayToggle()}</div>
      <div class="setting-row">${button('sound', 'Court sounds', `Court sounds <strong>${soundEnabled() ? 'On' : 'Off'}</strong>`, 'away-toggle', `aria-pressed="${soundEnabled()}"`)}</div>
      <div class="setting-row">${button('new-realm', '', 'Begin a new realm', 'setting-button')}</div>
      <p class="save-indicator"><i></i>${storageAvailable ? 'Saved on this device' : 'This session only'}</p>
    </div>
  </section>`;
}

const focusKey = control => control && [control.tagName, ...['action', 'value', 'petition', 'to', 'section']
  .map(key => control.dataset[key])].join('|');

function render() {
  const scrollTop = app.querySelector('main')?.scrollTop ?? 0;
  const focused = focusKey(document.activeElement?.closest('[data-action]'));
  const oldEnvironment = app.querySelector('.map-environment');
  app.innerHTML = `${header()}
    <main id="main"${watching ? ' class="watch-view"' : ''}>
      ${masthead()}
      ${saveReadFailed ? '<p class="absence-notice" role="alert">Your previous save could not be loaded. It is still stored on this device. This new realm is for this session only.</p>' : ''}
      ${absenceNotice()}
      ${gameViews()}
    </main>${standalone.matches ? navigation() : ''}`;
  if (scrollTop) app.querySelector('main').scrollTop = scrollTop;
  const newEnvironment = app.querySelector('.map-environment');
  if (oldEnvironment && newEnvironment && oldEnvironment.dataset.turn === newEnvironment.dataset.turn
    && oldEnvironment.dataset.weather === newEnvironment.dataset.weather) newEnvironment.replaceWith(oldEnvironment);
  if (panelFocus) {
    const panel = document.getElementById(panelFocus);
    panel?.focus({ preventScroll: true });
    if (panelFocus === 'shire-heading') scrollToTop();
    else panel?.scrollIntoView({ block: 'start' });
    panelFocus = '';
  } else if (focused) {
    [...app.querySelectorAll('[data-action]')].find(control => focusKey(control) === focused)?.focus({ preventScroll: true });
  }
  progress();
}

function progress() {
  const fill = document.querySelector('.clock-progress > div');
  if (fill) fill.style.width = `${Math.min(100, state.elapsed / SEASON_MS * 100)}%`;
}

function step(now) {
  if (document.hidden || awayStartedAt !== null) return;
  state.elapsed += Math.max(0, now - previousFrame) * state.speed;
  previousFrame = now;
  if (state.elapsed >= SEASON_MS && !liveReceipts(journal, state.turn, now).length) {
    journal = null;
    while (state.elapsed >= SEASON_MS) {
      state = advanceSeason({ ...state, elapsed: state.elapsed - SEASON_MS });
    }
    save(now);
    render();
  } else {
    if (now - previousSave >= 2000) save(now);
    progress();
  }
}

function scrollToTop() {
  (standalone.matches ? app.querySelector('main') : window).scrollTo(0, 0);
}

function changeTab(destination) {
  if (watching) {
    watching = false;
    syncWatchLock();
  }
  if (destination !== tab) {
    tab = destination;
    scrollToTop();
  }
}

async function syncWatchLock() {
  if (!watching || document.hidden) {
    const lock = watchLock;
    watchLock = undefined;
    await lock?.release().catch(() => {});
    return;
  }
  if (!navigator.wakeLock || watchLock || lockPending) return;
  lockPending = true;
  try {
    const lock = await navigator.wakeLock.request('screen');
    if (!watching || document.hidden) {
      await lock.release();
      return;
    }
    watchLock = lock;
    lock.addEventListener('release', () => { if (watchLock === lock) watchLock = undefined; });
  } catch {
    // The realm can still be watched when the browser declines a screen wake lock.
  } finally {
    lockPending = false;
  }
}

const receipts = document.getElementById('receipts');
let expiryTimer;

function updateReceipts() {
  clearTimeout(expiryTimer);
  const now = Date.now();
  const active = liveReceipts(journal, state.turn, now);
  const focused = receipts.contains(document.activeElement) ? document.activeElement.dataset.id : null;
  receipts.hidden = !active.length;
  receipts.replaceChildren();
  if (active.length) {
    receipts.innerHTML = active.reverse().map(order =>
      `<div class="decision-receipt"><span>${strip(order.label)}</span>
        <button type="button" data-id="${strip(order.id)}" aria-label="Undo ${strip(order.label)}"
          style="--window:${UNDO_MS}ms;--offset:${order.at - now}ms">Undo</button></div>`).join('');
    const remaining = Math.min(...active.map(order => order.at + UNDO_MS - now));
    expiryTimer = setTimeout(() => {
      updateReceipts();
      if (!document.hidden) save();
    }, remaining);
  } else {
    journal = null;
  }
  if (focused) {
    const target = [...receipts.querySelectorAll('button')].find(control => control.dataset.id === focused)
      ?? receipts.querySelector('button') ?? app.querySelector('.nav-button.active');
    target?.focus({ preventScroll: true });
  }
}

receipts.addEventListener('click', event => {
  const control = event.target.closest('button[data-id]');
  if (!control) return;
  const now = Date.now();
  step(now);
  const result = retractOrder(state, journal, control.dataset.id, now);
  if (!result) { updateReceipts(); return; }
  if (result.blocked) {
    const message = result.dependentReceipt ? 'Undo the later order that relies on this decision first.'
      : 'A later royal order has already used this grant.';
    control.previousElementSibling.textContent = message;
    announcement.textContent = message;
    return;
  }
  state = result.state;
  journal = result.journal;
  if (tab === 'petitions' && result.receipt.action === 'rule') {
    selectedPetition = result.receipt.petition;
    panelFocus = 'hearing';
  }
  updateReceipts();
  save(now);
  render();
  announcement.textContent = `Undone. ${result.receipt.label}`;
});

newRealmDialog.querySelector('form').addEventListener('submit', event => {
  if (event.submitter?.value !== 'replace') return;
  event.preventDefault();
  const realm = freshRealm();
  realm.realmId = crypto.getRandomValues(new Uint32Array(2)).join('-');
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(realm));
  } catch {
    newRealmDialog.querySelector('[role="alert"]').hidden = false;
    return;
  }
  storageAvailable = false; // The outgoing realm's pagehide handler also calls save().
  location.reload();
});
newRealmDialog.addEventListener('close', () => app.querySelector('[data-action="new-realm"]')?.focus());
standalone.addEventListener('change', render);

let receiptTimer;
app.addEventListener('click', (event) => {
  const target = event.target.closest('button[data-action]');
  if (!target || target.disabled) return;
  step(Date.now());
  const { action, value, petition } = target.dataset;
  const order = { action, value, petition, shire: target.dataset.shire ?? selectedShire, to: target.dataset.to };
  const before = state;
  let message = '';
  let receiptLabel = '';
  switch (action) {
    case 'new-realm':
      newRealmDialog.querySelector('[role="alert"]').hidden = true;
      newRealmDialog.showModal();
      return;
    case 'tab': changeTab(value); break;
    case 'map-mode': mapMode = value; break;
    case 'watch':
      watching = !watching;
      syncWatchLock();
      if (watching) scrollToTop();
      break;
    case 'shire':
      selectedShire = value;
      changeTab('shire');
      panelFocus = target.dataset.section || 'shire-heading';
      if (panelFocus === 'works') expanded.set(`works-${value}`, true);
      expanded.delete('shire-picker');
      message = `${shireInfo(value).name} selected.`;
      break;
    case 'case-list':
      changeTab('petitions');
      panelFocus = 'docket-title';
      break;
    case 'docket':
      changeTab('petitions');
      selectedPetition = value;
      panelFocus = 'hearing';
      break;
    case 'attention-group':
      mapMode = value;
      panelFocus = 'board-title';
      break;
    case 'petition':
      selectedPetition = value;
      panelFocus = 'hearing';
      break;
    case 'reference':
      if (tab !== 'reference') previousView = tab;
      changeTab('reference');
      if (value) panelFocus = `reference-${value}`;
      break;
    case 'return':
      changeTab(previousView);
      break;
    case 'expand':
      expanded.set(value, target.getAttribute('aria-expanded') !== 'true');
      render();
      return;
    case 'dismiss': notice = null; break;
    case 'pause':
      if (state.speed) {
        state.resumeSpeed = state.speed;
        state.speed = 0;
      } else {
        state.speed = state.resumeSpeed ?? 1;
      }
      message = state.speed ? 'Seasons resumed.' : 'Seasons paused.';
      break;
    case 'speed':
      state.speed = Number(value);
      message = `Season speed ${state.speed} times.`;
      break;
    case 'sound':
      setSound(!soundEnabled());
      courtSound('seal');
      break;
    case 'away':
      state.awayEnabled = !state.awayEnabled;
      message = state.awayEnabled ? 'Away work enabled.' : 'Away work disabled.';
      break;
    case 'advance':
      journal = null;
      updateReceipts();
      state = advanceSeason({ ...state, elapsed: 0 });
      message = dateLabel(state.turn);
      break;
    case 'rule': {
      const next = carryOut(state, order);
      if (next !== state) {
        const heard = state.petitions.find(p => p.id === petition);
        const option = petitionDetails(state, heard).options.find(o => o.id === value);
        receiptLabel = `${shireInfo(heard.shire).name} · ${option.name}`;
        message = next.petitions.find(p => p.id === petition)?.refusedOffers?.includes(value)
          ? `${receiptLabel}. The reeve refused the offer.` : `${receiptLabel}. Ruling recorded.`;
        if (next.petitions.some(p => p.id === petition)) receiptLabel = message;
        panelFocus = 'hearing';
      }
      state = next;
      break;
    }
    case 'royal-action': {
      const next = carryOut(state, order);
      if (next !== state) message = `${ROYAL_ACTIONS[value].name} ordered for ${shireInfo(target.dataset.shire).name}.`;
      state = next;
      break;
    }
    case 'repair': {
      const next = carryOut(state, order);
      if (next !== state) message = `${shireInfo(selectedShire).name} · ${WORKS[value].name} repairs begun.`;
      state = next;
      break;
    }
    case 'work': {
      const next = carryOut(state, order);
      if (next !== state) {
        const work = value === 'road' ? `Road to ${shireInfo(order.to).name}` : WORKS[value].name;
        message = `${shireInfo(selectedShire).name} · ${work} commissioned.`;
      }
      state = next;
      break;
    }
    case 'policy':
      state = carryOut(state, order);
      if (state !== before) message = `${POLICIES[value].name} is scheduled for next season.`;
      break;
  }
  const retractable = ['rule', 'policy', 'work', 'repair'].includes(action) && state !== before;
  if (retractable || (action === 'royal-action' && state !== before)) {
    journal = recordOrder(journal, before, { ...order, at: Date.now(), label: receiptLabel || message,
      id: retractable ? crypto.getRandomValues(new Uint32Array(2)).join('-') : null });
    updateReceipts();
  }
  save();
  render();
  if (message) {
    const decision = ['rule', 'work', 'repair', 'policy', 'royal-action'].includes(action);
    announcement.textContent = retractable ? `${message} Undo is available for eight seconds.` : message;
    announcement.classList.toggle('receipt', decision && !journal);
    if (decision || action === 'advance') courtSound(decision ? 'seal' : 'season');
    clearTimeout(receiptTimer);
    if (decision) receiptTimer = setTimeout(() => announcement.classList.remove('receipt'), 3500);
  }
});



function resume(now) {
  if (awayStartedAt === null || document.hidden) return;
  awayStartedAt = null;
  applyAway(now);
  updateReceipts();
  previousFrame = now;
  save(now);
  render();
}

function suspend(now) {
  if (awayStartedAt !== null) return;
  state.elapsed += Math.max(0, now - previousFrame) * state.speed;
  awayStartedAt = now;
  save(now);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) suspend(Date.now());
  else resume(Date.now());
  syncWatchLock();
});
window.addEventListener('pagehide', () => suspend(Date.now()));
window.addEventListener('pageshow', (event) => {
  if (event.persisted) resume(Date.now());
});

updateReceipts();
if (awayStartedAt === null) save();
render();
window.setInterval(() => step(Date.now()), 200);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
    // The game continues to work with its local save if offline installation fails.
  });
}
