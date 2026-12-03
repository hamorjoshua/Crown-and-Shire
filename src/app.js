import '@fontsource-variable/dm-sans';
import '@fontsource-variable/fraunces';
import './style.css';
import { icon } from './icons.js';
import {
  LOW_AUTHORITY, HIGH_AUTHORITY, REPAIR_AGE, WORN_AGE, workTerms, remainingCommons, goodCommons, householdCapacity, workAge, repair, repairCost, ROYAL_ACTIONS, takeRoyalAction, SHIRES, POLICIES, SEASONS, WORKS, SEASON_MS, advanceSeason, catchUp, commission, dateLabel, gameStats,
  claimantRequest, crownHistory, neighborVerdict, petitionMemory, newRealm, number, petitionDetails, rule, setPolicy, shireEffects, shireInfo, shireRoutes, shireStatus, weatherName,
} from './realm.js';
import { choiceOutlook, forecastSeason, summarizeAbsence } from './observatory.js';

const STORAGE_KEY = 'crown-and-shire-v1';
const LIVE_SPEEDS = [1, 4, 10];
const TABS = [
  ['realm', 'Realm', 'layers'], ['petitions', 'Petitions', 'scroll-text'],
  ['council', 'Council', 'landmark'], ['chronicle', 'Chronicle', 'book-open'],
];

const SEASON_ICONS = ['sprout', 'sun', 'wheat', 'snowflake'];
const WEATHER_ICONS = { mild: 'sun', rain: 'cloud-rain', dry: 'sun', frost: 'snowflake', flood: 'waves' };

const app = document.querySelector('#app');
const announcement = document.querySelector('#announcement');
const fallback = newRealm(Date.now(), crypto.getRandomValues(new Uint32Array(1))[0]);
let state = fallback;
let notice = null;
try {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
  if (saved?.version === fallback.version && saved.shires?.length === SHIRES.length && Number.isFinite(saved.savedAt)) {
    state = { routes: {}, ...saved };
    for (const shire of state.shires) shire.record ??= [];
    if (!document.hidden) applyAway(Date.now());
  }
} catch {
  // An unavailable save store still allows play for the current session.
}
let selectedShire = 'reedmere';
let selectedPetition = state.petitions[0]?.id;
let tab = 'realm';
let mapMode = 'map';
let watching = false;
let previousFrame = Date.now();
let previousSave = Date.now();
let awayStartedAt = document.hidden ? state.savedAt : null;
let storageAvailable = true;
let watchLock;
let lockPending = false;

const strip = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]));
const button = (action, label, contents, className = '', attributes = '') =>
  `<button type="button" data-action="${action}" class="${className}" ${label ? `aria-label="${strip(label)}" title="${strip(label)}"` : ''} ${attributes}>${contents}</button>`;

function applyAway(now) {
  const { state: updated, gains } = catchUp(state, now);
  state = updated;
  notice = gains.blocks ? summarizeAbsence(state, gains) : null;
}

function save(now = Date.now()) {
  state.savedAt = now;
  previousSave = now;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    storageAvailable = false;
  }
}

function header() {
  return `<header class="site-header">
    <div class="header-inner">
      <button class="wordmark" type="button" data-action="tab" data-value="realm">
        <span class="wordmark-icon">${icon('crown')}</span>
        <span>Crown <i>&amp;</i> Shire</span>
      </button>
      <nav class="main-nav" aria-label="Game views">
        ${TABS.map(([id, name, glyph]) => button('tab', '', `${icon(glyph)}<span>${name}</span>${id === 'petitions' && state.petitions.length ? `<span class="nav-count">${state.petitions.length}</span>` : ''}`,
          `nav-button${tab === id ? ' active' : ''}`, `data-value="${id}" ${tab === id ? 'aria-current="page"' : ''}`)).join('')}
      </nav>
      <div class="clock">
        <div class="clock-label">${icon(SEASON_ICONS[state.turn % 4])}<strong>${dateLabel(state.turn)}</strong></div>
        <div class="clock-controls" aria-label="Season controls">
          ${button('pause', state.speed ? 'Pause seasons' : 'Resume seasons', icon(state.speed ? 'pause' : 'play'), 'clock-button')}
          ${LIVE_SPEEDS.map((speed) => button('speed', `Live speed ${speed}×`, `${speed}×`, 'clock-button speed',
            `data-value="${speed}" aria-pressed="${state.speed === speed}"`)).join('')}
          ${button('advance', 'Advance one season', icon('skip-forward'), 'clock-button')}
        </div>
        <div class="clock-progress" aria-hidden="true"><div></div></div>
      </div>
    </div>
  </header>`;
}

function stats() {
  const totals = gameStats(state);
  const largestChange = state.summary ? state.summary.tax - state.summary.upkeep : null;
  const metrics = [
    { name: 'Crown silver', glyph: 'coins', value: totals.silver, detail: largestChange === null ? 'Treasury' : `${largestChange >= 0 ? '+' : '−'}${Math.abs(largestChange)} last season`, tint: 'gold' },
    { name: 'Grain stores', glyph: 'wheat', value: totals.grain, detail: 'Across all shires', tint: 'wheat' },
    { name: 'Legitimacy', glyph: 'shield', value: totals.legitimacy, detail: totals.legitimacy >= HIGH_AUTHORITY ? 'Town charters' : totals.legitimacy >= LOW_AUTHORITY ? 'Crown hearings' : 'Local settlements', tint: 'wine', max: '/100', title: 'The Crown’s standing. Below 40, discontented shires withhold part of their dues.' },
    { name: 'Households', glyph: 'users-round', value: totals.homes, detail: 'Across six shires', tint: 'green' },
  ];
  return `<section class="resources" aria-label="Realm resources">
    ${metrics.map(({ name, glyph, value, detail, tint, max, title }) => `<div class="resource"${title ? ` title="${title}"` : ''}>
      <span class="resource-icon tint-${tint}">${icon(glyph)}</span>
      <div><div class="resource-label">${name}</div><div class="resource-value">${number(value)}${max ? `<span>${max}</span>` : ''}</div></div>
      <div class="resource-detail">${detail}</div>
    </div>`).join('')}
  </section>`;
}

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
      `<div class="map-trail past-trade" style="${routeStyle(from, to)}"></div><span class="caravan" style="${routeStyle(from, to)};--stagger:${index % 4}">${icon('wheat')}${grain}</span>`).join('')}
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
  const range = ({ low, high }) => low === high ? number(low) : `${number(low)}–${number(high)}`;
  const amounts = [
    ['Already stored', number(shire.opening)], ['Harvest', range(shire.harvest)],
    ['Trade in', range(shire.imports)], ['Needed', number(shire.need)],
  ];
  const suppliers = shire.partners.map(({ name }) => name);
  return `<section class="forecast-strip" aria-label="${shireInfo(id).name} grain forecast">
    <div class="forecast-top"><h3>${icon(SEASON_ICONS[forecast.turn % 4])} Forecast <span>${dateLabel(forecast.turn)}</span></h3>
      <span class="forecast-risk ${shire.risk}">${FORECAST_LABELS[shire.risk]}</span>
    </div>
    <dl class="forecast-numbers">${amounts.map(([label, amount]) => `<div><dt>${label}</dt><dd>${amount}</dd></div>`).join('')}</dl>
    ${shire.shortage.high ? `<p class="forecast-consequence">Projected shortage of ${range(shire.shortage)} grain.</p>` : ''}
    ${suppliers.length ? `<p class="forecast-sources">Potential imports from ${strip(suppliers.join(', '))}</p>` : ''}
  </section>`;
}

function realmMap(forecast, movements) {
  const showingMap = watching || mapMode === 'map';
  const royalRoads = state.shires.filter(s => s.roadTo || s.project?.to);
  const blocked = shireRoutes(state, selectedShire).filter((route) => route.embargo);
  const latest = state.chronicle[0];
  return `<section class="panel board-panel" aria-labelledby="board-title">
    <div class="panel-header">
      <div class="panel-heading"><span class="heading-icon">${icon('layers')}</span><h2 id="board-title">The Six Shires</h2></div>
      <div class="board-controls">
      ${!watching ? `<div class="view-switch" aria-label="Shire display">
        ${button('map-mode', '', 'Map', mapMode === 'map' ? 'chosen' : '', `data-value="map" aria-pressed="${mapMode === 'map'}"`)}
        ${button('map-mode', '', 'Ledger', mapMode === 'ledger' ? 'chosen' : '', `data-value="ledger" aria-pressed="${mapMode === 'ledger'}"`)}
      </div>` : ''}
      ${button('watch', watching ? 'Exit watch mode' : 'Watch the realm', `${icon('eye')} <span>${watching ? 'Exit watch' : 'Watch'}</span>`, watching ? 'watch-button chosen' : 'watch-button', `aria-pressed="${watching}"`)}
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
      <div class="weather-chip">${icon(WEATHER_ICONS[state.weather])} ${weatherName(state.weather)}</div>
      ${SHIRES.map((info) => {
        const shire = state.shires.find(({ id }) => id === info.id);
        const status = shireStatus(shire);
        const works = shire.built.map((kind) => WORKS[kind].name);
        if (shire.project) works.push(`${WORKS[shire.project.kind].name} under construction`);
        const risk = forecast.shires[info.id].risk;
        return button('shire', [info.name, status, FORECAST_LABELS[risk], ...works].join(', '),
          `<span class="pin-symbol">${icon(info.icon)}${risk !== 'secure' ? `<span class="pin-risk ${risk}" aria-hidden="true">!</span>` : ''}</span>
            <span class="pin-label">${info.name}</span>
            ${works.length ? `<span class="pin-works" aria-hidden="true">${shire.built.map((kind) => icon(WORKS[kind].icon)).join('')}${shire.project ? icon('wrench') : ''}</span>` : ''}`,
          `map-pin ${status.toLowerCase()}${info.id === selectedShire ? ' chosen' : ''}`,
          `data-value="${info.id}" style="--x:${info.x}%;--y:${info.y}%" aria-pressed="${info.id === selectedShire}"`);
      }).join('')}
      <div class="map-compass" aria-hidden="true"><b>N</b><span>✦</span></div>
    </div>` : `<div class="shire-ledger">
      ${SHIRES.map((info) => {
        const shire = state.shires.find(({ id }) => id === info.id);
        const status = shireStatus(shire);
        return button('shire', '',
          `<span class="ledger-icon">${icon(info.icon)}</span><strong>${info.name}</strong><span>${shire.grain} grain</span><span class="status ${status.toLowerCase()}"><i></i>${status}</span>`,
          `ledger-line${selectedShire === info.id ? ' chosen' : ''}`,
          `data-value="${info.id}" aria-pressed="${selectedShire === info.id}"`);
      }).join('')}
    </div>`}
    ${showingMap && (royalRoads.length || movements.length || forecast.shires[selectedShire].partners.length || blocked.length) ? `<div class="map-key">
      ${royalRoads.length ? `<span>${icon('route')} Royal road · ${icon('wrench')} Building or worn</span>` : ''}
      ${movements.length ? '<span><i class="key-trade"></i> Grain moved this season</span>' : ''}
      ${forecast.shires[selectedShire].partners.length ? '<span><i class="key-forecast"></i> Possible grain supply next season</span>' : ''}
      ${blocked.map(({ name, embargo }) => `<span class="blocked-key"><i class="key-blocked"></i> ${name} road closed for ${embargo} ${embargo === 1 ? 'season' : 'seasons'}</span>`).join('')}
    </div>` : ''}
    ${watching && latest ? `<div class="map-event">${icon(CHRONICLE_ICONS[latest.type] ?? 'book-open')} <strong>${strip(latest.title)}</strong></div>` : ''}
    ${shireBar()}
    ${watching ? '' : initiativePanel()}
    ${forecastPanel(forecast)}
  </section>`;
}

function shireBar() {
  const shire = state.shires.find(({ id }) => id === selectedShire);
  const info = shireInfo(selectedShire);
  const status = shireStatus(shire);
  return `<div class="shire-bar">
    <div class="shire-name">
      <span class="shire-symbol">${icon(info.icon)}</span>
      <div><h3>${info.name}</h3><span>${info.terrain}</span></div>
    </div>
    <div class="shire-bar-stats">
      <span class="status ${status.toLowerCase()}"><i></i>${status}</span>
      <span title="Grain in local stores">${icon('wheat')} ${shire.grain}</span>
      <span title="Households">${icon('users-round')} ${shire.homes}</span>
    </div>
    ${button('inspect', `Inspect ${info.name}`, icon('arrow-up-right'), 'inspect-button')}
  </div>`;
}

function petitionPanel(full = false, forecast) {
  const petitions = state.petitions;
  const petition = petitions.find(({ id }) => id === selectedPetition) ?? petitions[0];
  const detail = petition && petitionDetails(state, petition);
  const speaker = petition && state.shires.find(shire => shire.id === petition.shire);
  const parties = petition?.other ? [speaker, state.shires.find(s => s.id === petition.other)] : [speaker];
  const histories = petition ? parties.map(s => ({ speaker: shireInfo(s.id), words: petitionMemory(petition, s) })).filter(account => account.words) : [];
  const outlook = petition ? choiceOutlook(state, petition, forecast) : {};
  return `<section class="panel petition-panel${full ? ' full-petition' : ''}" aria-labelledby="petition-title">
    <div class="panel-header">
      <div class="panel-heading"><span class="heading-icon">${icon('scroll-text')}</span><h2 id="petition-title">Royal Petitions</h2></div>
      <span class="petition-count">${petitions.length} awaiting</span>
    </div>
    ${petition ? `<div class="petition-paper">
      <div class="petition-intro">
        <div class="seal">${icon(detail.icon)}</div>
        <div><div class="petition-subject">${shireInfo(petition.shire).name} <span>·</span> ${detail.subject}${petition.source == null && !petition.other ? ` · Reeve ${shireInfo(speaker.id).reeve}` : ''}</div>
        <h3>${detail.title}</h3></div>
      </div>
      <div class="petition-cause"><span>The petition</span><p>${strip(petition.cause)}</p>${histories.map(history => `<p><strong>At the hearing, ${strip(history.speaker.reeve)} of ${strip(history.speaker.name)}</strong> “${strip(history.words)}”</p>`).join('')}<p>${detail.hearing}</p></div>
      <div class="directives">
        <h4>Issue a ruling</h4>
        ${detail.options.map((option, index) => {
          const disabled = option.disabled || (option.cost ?? 0) > state.silver;
          return button('rule', '',
            `<span class="directive-icon">${icon(option.icon)}</span><span class="directive-content"><strong>${option.name}</strong><small>${option.cost > state.silver ? 'The treasury is short of silver.' : strip(option.text)}</small>${!disabled && !option.refusal && outlook[option.id] ? `<small class="directive-outlook">${strip(outlook[option.id])}</small>` : ''}</span>${option.cost ? `<span class="directive-cost">${icon('coins')} ${option.cost}</span>` : icon('chevron-right')}`,
            `directive${index === 0 ? ' primary' : ''}`, `data-value="${option.id}" data-petition="${petition.id}" ${disabled ? 'disabled' : ''}`);
        }).join('')}
      </div>
    </div><div class="petition-footer">
      <span>${icon('clock-3')} Filed ${dateLabel(petition.opened)}</span>
      <div class="petition-pages">
        ${button('pet-prev', 'Previous petition', icon('chevron-left'), 'small-button', petitions.length < 2 ? 'disabled' : '')}
        <span>${petitions.indexOf(petition) + 1} of ${petitions.length}</span>
        ${button('pet-next', 'Next petition', icon('chevron-right'), 'small-button', petitions.length < 2 ? 'disabled' : '')}
      </div>
    </div>` : `<div class="petition-empty"><div class="seal">${icon('check')}</div><h3>The court is quiet</h3><p>Shires petition the Crown when local trade and agreements cannot settle a problem. Watch the next season unfold.</p>
      ${button('advance', '', `Advance a season ${icon('arrow-right')}`, 'text-button')}
    </div>`}
  </section>`;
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

function chronicle(full = false) {
  const entries = full ? state.chronicle : state.chronicle.slice(0, 2);
  return `<section class="panel chronicle-panel" aria-labelledby="chronicle-title">
    <div class="panel-header">
      <div class="panel-heading"><span class="heading-icon">${icon('book-open')}</span><h2 id="chronicle-title">The Chronicle</h2></div>
      ${full ? `<span class="muted">Through ${dateLabel(state.turn)}</span>` : button('tab', '', `Full chronicle ${icon('arrow-right')}`, 'text-button', 'data-value="chronicle"')}
    </div>
    <div class="chronicle-entries">
      ${entries.map((entry) => `<article class="chronicle-entry">
        <span class="entry-icon ${entry.type}">${icon(CHRONICLE_ICONS[entry.type] ?? 'book-open')}</span>
        <div class="entry-copy"><h3>${strip(entry.title)}</h3><p>${strip(entry.detail)}</p></div>
        <time>${dateLabel(entry.turn)}</time>
      </article>`).join('')}
    </div>
  </section>`;
}

function council() {
  return `<section class="panel council-panel" aria-labelledby="council-title">
    <div class="panel-header"><div class="panel-heading"><span class="heading-icon">${icon('landmark')}</span><h2 id="council-title">Standing Policy</h2></div>
    <span class="muted">Applies to all six shires</span></div>
    <div class="settings-list">
      ${Object.entries(POLICIES).map(([id, policy]) => {
        const queued = id === state.nextPolicy && state.nextPolicy !== state.policy;
        const active = id === state.policy;
        return `<article class="setting-row"><span class="heading-icon">${icon(policy.icon)}</span>
          <div><h3>${policy.name}</h3><p>${policy.description}</p></div>
          ${button('policy', '', queued ? 'Next season' : active ? 'In force' : 'Set policy', 'setting-button', `data-value="${id}" ${id === state.nextPolicy ? 'disabled' : ''}`)}
        </article>`;
      }).join('')}
    </div>
  </section>`;
}

function initiativePanel() {
  const remaining = Math.max(0, (state.nextRoyalAction ?? 0) - state.turn);
  return `<details class="royal-actions" data-actions="${selectedShire}"><summary>Royal actions · ${shireInfo(selectedShire).name}</summary>
    <p class="muted">The Crown can issue one order every three seasons.${remaining ? ` Next order in ${remaining} ${remaining === 1 ? 'season' : 'seasons'}.` : ''}</p>
    ${Object.entries(ROYAL_ACTIONS).map(([key, action]) => button('royal-action', '',
      `<span class="heading-icon">${icon(action.icon)}</span><span><strong>${action.name}</strong><small>${action.text}</small></span><span class="directive-cost">${action.cost} silver</span>`,
      'directive', `data-value="${key}" data-shire="${selectedShire}" ${remaining || action.cost > state.silver ? 'disabled' : ''}`)).join('')}
  </details>`;
}

function selectedShirePanel(forecast) {
  const shire = state.shires.find(({ id }) => id === selectedShire);
  const info = shireInfo(selectedShire);
  const report = shire.report;
  const status = shireStatus(shire);
  const effects = shireEffects(state, shire.id);
  const quantities = [['Opening stores', report?.opening], ['Harvest', report?.harvest], ['Traded in', report?.bought], ['Traded out', report?.sent], ...(report?.recovered ? [['Court repayment received', report.recovered]] : []), ...(report?.repaid ? [['Court repayment sent', report.repaid]] : []), ['Households ate', report?.eaten], ['Storage loss', report?.loss], ...(report?.grainDues ? [['Surplus remitted as dues', report.grainDues]] : []), ['Closing stores', report?.closing]];
  return `<section class="panel shire-panel">
    <div class="panel-header"><div class="panel-heading"><span class="heading-icon">${icon(info.icon)}</span><h2>${info.name}</h2></div>
      <span class="status ${status.toLowerCase()}"><i></i>${status}</span></div>
    <div class="shire-detail">
      <div class="shire-select" aria-label="Choose a shire">
        ${SHIRES.map((candidate) => button('select-shire', '', candidate.name, candidate.id === selectedShire ? 'chosen' : '', `data-value="${candidate.id}" aria-pressed="${candidate.id === selectedShire}"`)).join('')}
      </div>
      <div class="local-stats"><div><span>Grain on hand</span><strong>${shire.grain}</strong></div><div><span>Households</span><strong>${shire.homes}</strong></div><div><span>Contentment</span><strong>${shire.contentment}<small>/100</small></strong></div><div><span>Trade friction</span><strong>${shire.friction}<small>/12</small></strong></div></div>
      ${initiativePanel()}
      ${forecastPanel(forecast, shire.id)}
      <details data-reeve="${shire.id}"><summary>Reeve ${info.reeve}’s record (${shire.record.length})</summary>
        <p>${strip(crownHistory(state, shire))}</p>
        ${shire.claimant ? `<p>Reeve ${info.reeve}: “${strip(claimantRequest(state, shire))}”</p>` : ''}
        ${shire.record.length ? `<ul class="shire-effects">${shire.record.slice().reverse().map(event =>
          `<li><strong>${dateLabel(event.turn)}</strong><p>${strip(event.detail)}</p></li>`).join('')}</ul>` : '<p class="muted">No events recorded yet.</p>'}
      </details>
      <h3>Grain ledger</h3>
      ${report ? `<div class="grain-ledger">${quantities.map(([label, value]) => `<div><span>${label}</span><strong>${value}</strong></div>`).join('')}</div>
        <p class="muted">${shire.extraPlots ? `The harvest includes ${report.fieldHarvest ?? 0} grain from ${report.workedPlots ?? 0} worked expansion plots. ${report.fodder ? `Winter fodder claimed ${report.fodder} grain. ` : ''}` : ''}${report.shortage ? `${report.shortage} grain short this season.` : 'Local households had enough grain this season.'} ${report.fairDue ? `The abbey retained ${report.fairDue} grain in fair dues before delivery. ` : ''}${report.fairRevenue ? `Fair receipts added ${report.fairRevenue} silver to the abbey’s dues. ` : ''}${report.marketDues ? `Stall dues added ${report.marketDues} silver before local tax reductions. ` : ''}${report.dried ? `The kiln recovered ${report.dried} grain from the wet harvest. ` : ''}${report.roadRevenue ? `Royal road receipts added ${report.roadRevenue} silver. ` : ''}${report.partners.map((partner) => `${strip(partner.name)} sent ${partner.grain}.`).join(' ')}</p>` : '<p class="muted">The ledger opens after the first season.</p>'}
      ${effects.length ? `<h3>Agreements and disputes</h3>
        <ul class="shire-effects">${effects.map(({ label, detail, expires }) =>
          `<li><strong>${strip(label)}</strong>${expires != null ? `<span>Through ${dateLabel(expires)}</span>` : ''}<p>${strip(detail)}</p></li>`).join('')}</ul>` : ''}
      <h3>Trade routes</h3>
      <p class="muted">Regular trade builds trust and lets a road carry more grain. Tolls and disputes reduce its capacity.</p>
      <div class="route-list">${shireRoutes(state, info.id).map(route => {
        const verdict = neighborVerdict(shire, route.id);
        const standing = verdict ? ` · Last judgment ${strip(verdict.outcome)} (${dateLabel(verdict.turn)})` : '';
        const road = route.embargo ? `Closed · ${route.embargo} seasons` :
          `${route.safePassage ? 'Safe passage · ' : ''}Trust ${route.trust}/5 · Up to ${route.capacity} grain/season`;
        return `<div><strong>${route.name}</strong><span>${shire.roadTo === route.id || state.shires.find(s => s.id === route.id)?.roadTo === shire.id ? 'Royal road · ' : ''}${road}${standing}</span></div>`;
      }).join('')}</div>
      <h3>Commission local works</h3>
      ${shire.project ? `<p class="work-progress">${icon('wrench')} ${WORKS[shire.project.kind].name} completes in ${shire.project.completes - state.turn} ${shire.project.completes - state.turn === 1 ? 'season' : 'seasons'}.</p>` : ''}
      <div class="works-options">${Object.entries(WORKS).map(([kind, work]) => {
        if (work.sites && !work.sites.includes(shire.id)) return '';
        const built = shire.built.includes(kind);
        if (kind === 'road' && !built && shire.project?.kind !== 'road') {
          return `<details data-roads="${shire.id}"><summary>Royal road · Choose a neighbor</summary><p>${work.description} Each shire can sponsor one road. Construction uses its works slot for ${work.duration} seasons. Maintenance takes 1 silver from its seasonal dues.</p>${info.neighbors.map(to => {
            const terms = workTerms(state, shire, kind, to);
            return button('work', '', `<span class="heading-icon">${icon('route')}</span><span><strong>Road to ${shireInfo(to).name}</strong><small>${terms.eligible ? terms.effect : 'This neighbor already sponsors this route.'}</small></span><span class="directive-cost">${work.cost} silver</span>`, 'directive',
              `data-value="road" data-to="${to}" ${!terms.eligible || shire.project || work.cost > state.silver ? 'disabled' : ''}`);
          }).join('')}</details>`;
        }
        if (built && workAge(shire, kind, state.turn) >= REPAIR_AGE) {
          const cost = repairCost(kind, state, shire.id);
          return button('repair', '', `<span class="heading-icon">${icon('wrench')}</span><span><strong>Repair ${work.name.toLowerCase()}</strong><small>Age ${workAge(shire, kind, state.turn)} seasons. Benefits stop at ${WORN_AGE}. Repairs occupy the works slot for two seasons.${cost < repairCost(kind) ? ' Includes Greenholt’s timber discount.' : ''}</small></span><span class="directive-cost">${cost} silver</span>`,
            'directive', `data-value="${kind}" ${shire.project || cost > state.silver ? 'disabled' : ''}`);
        }
        const building = shire.project?.kind === kind;
        const terms = workTerms(state, shire, kind, shire.roadTo ?? shire.project?.to);
        const name = kind === 'road' ? `Road to ${shireInfo(shire.roadTo ?? shire.project.to).name}` : work.name;
        return button('work', '', `<span class="heading-icon">${icon(work.icon)}</span><span><strong>${name}</strong><small>${terms.text}</small></span><span class="directive-cost">${built ? 'Built' : building ? 'Building' : work.cost > state.silver ? 'Short of silver' : `${icon('coins')} ${work.cost}`}</span>`, 'directive',
          `data-value="${kind}" ${built || !terms.eligible || shire.project || work.cost > state.silver ? 'disabled' : ''}`);
      }).join('')}</div>
    </div>
  </section>`;
}

function realmConditions() {
  const rows = state.shires.map(s => {
    const capacity = householdCapacity(s);
    const condition = s.homes >= capacity * 0.9 ? ' · Near capacity' : '';
    const works = s.built.filter(kind => workAge(s, kind, state.turn) >= REPAIR_AGE).map(kind =>
      `${WORKS[kind].name} · ${s.worn?.includes(kind) ? 'Out of service' : 'Ageing'} (${workAge(s, kind, state.turn)} seasons)`);
    return `<li><strong>${shireInfo(s.id).name}</strong><span>${s.homes}/${capacity} households${condition} · ${remainingCommons(s)} commons plots left${s.fertilePlots != null ? ` (${goodCommons(s)} good)` : ''}${s.claimant ? ' · Backs the rival claimant' : ''}</span>
      ${works.length ? `<p>${works.join(' · ')}</p>` : ''}</li>`;
  });
  return `<section class="panel"><div class="shire-detail"><h2>Land and works</h2>
    <p>Legitimacy ${state.legitimacy}/100. Below ${LOW_AUTHORITY}, crowded shires settle land claims locally and aggrieved reeves can refuse court orders. Three seasons of weak authority can draw them to a rival claimant. From ${HIGH_AUTHORITY}, they can petition for town charters. At that standing, feeding all six shires earns 1 legitimacy. Serious shortages, harvest damage where reserves run thin, waiting disputes, failed roads and newly worn works each put that standing at risk. At 90, three shires with less than half a season in reserve also cost a point. The Chronicle records these losses.</p>
    <ul class="shire-effects">${rows.join('')}</ul>
    ${state.shires.some(s => s.claimant) ? `<p>Each reeve’s record names the grievance they want answered. Restored authority lets them hear the Crown again.</p>` : ''}
    ${state.lastRoadFailure ? `<details><summary>Last road failure · ${dateLabel(state.lastRoadFailure.turn)}</summary><p>${strip(state.lastRoadFailure.detail)}</p></details>` : ''}
    ${state.lastRot ? `<details><summary>Last grain rot · ${dateLabel(state.lastRot.turn)}</summary><p>${strip(state.lastRot.detail)}</p></details>` : ''}
    </div></section>`;
}

function gameViews() {
  if (tab === 'realm') {
    const forecast = forecastSeason(state);
    const movements = tradeMovements();
    return watching
      ? `<div class="realm-grid watch-grid">${realmMap(forecast, movements)}${watchActivity(movements)}</div>`
      : `<div class="realm-grid">${realmMap(forecast, movements)}${petitionPanel(false, forecast)}</div>${realmConditions()}${chronicle()}`;
  }
  if (tab === 'council') return `<div class="council-grid">${council()}${selectedShirePanel(forecastSeason(state))}</div>`;
  if (tab === 'chronicle') return chronicle(true);
  return `<div class="petition-grid">${petitionPanel(true)}<section class="panel docket-panel" aria-label="Petition docket">
    <div class="panel-header"><div class="panel-heading"><span class="heading-icon">${icon('scale')}</span><h2>The Docket</h2></div></div>
    <div class="settings-list">${state.petitions.length ? state.petitions.map((petition) => {
      const details = petitionDetails(state, petition);
      return button('petition', '', `<span class="heading-icon">${icon(details.icon)}</span><span><strong>${details.title}</strong><small>${dateLabel(petition.opened)}</small></span>${icon('chevron-right')}`,
        'docket-item', `data-value="${petition.id}" aria-pressed="${(state.petitions.find(({ id }) => id === selectedPetition) ?? state.petitions[0]) === petition}"`);
    }).join('') : '<p class="muted empty-docket">New petitions will appear here.</p>'}</div>
  </section></div>`;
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

function awaySettings() {
  return `<section class="away-settings" aria-label="Passive stewardship">
    <p id="away-work-description">Stewards add silver and grain every five minutes while the game is closed or in the background.</p>
    ${button('away', 'Away work', `Away work <strong>${state.awayEnabled ? 'On' : 'Off'}</strong>`, 'away-toggle',
      `aria-pressed="${Boolean(state.awayEnabled)}" aria-describedby="away-work-description"`)}
  </section>`;
}

function render() {
  const focused = document.activeElement?.closest('button[data-action]');
  const focusKey = focused && [focused.dataset.action, focused.dataset.value, focused.dataset.petition, focused.dataset.to].join('|');
  const openActions = app.querySelector('details[data-actions][open]')?.dataset.actions;
  const openRoads = app.querySelector('details[data-roads][open]')?.dataset.roads;
  const openRecord = app.querySelector('details[data-reeve][open]')?.dataset.reeve;
  const oldEnvironment = app.querySelector('.map-environment');
  const headers = {
    realm: ['Your Realm', 'Watch six shires trade, grow, and bring their hardest disputes to the Crown.'],
    petitions: ['Petitions', 'Hear the shires and decide when the Crown should intervene.'],
    council: ['The Council', 'Set realm policy or commission works on the land and roads.'],
    chronicle: ['Chronicle', 'Follow the weather, trade, and decisions that shaped the realm.'],
  };
  const [title, subtitle] = headers[tab];
  app.innerHTML = `${header()}
    <main id="main"${watching ? ' class="watch-view"' : ''}>
      ${watching ? '<h1 class="sr-only">Watch the Realm</h1>' : `<div class="page-heading"><div><h1>${title}</h1><p>${subtitle}</p></div>
      <span class="save-indicator"><i></i>${storageAvailable ? 'Saved on this device' : 'This session only'}</span></div>`}
      ${awaySettings()}
      ${absenceNotice()}
      ${watching ? '' : stats()}
      ${gameViews()}
    </main>
    <footer class="site-footer"><span>${icon('crown')} Crown &amp; Shire</span><span>${state.speed ? 'Seasons advance while the game is visible.' : 'The seasonal clock is paused.'}</span></footer>`;
  const actions = app.querySelector('details[data-actions]');
  if (actions && actions.dataset.actions === openActions) actions.open = true;
  const record = app.querySelector('details[data-reeve]');
  const roads = app.querySelector('details[data-roads]');
  if (roads && roads.dataset.roads === openRoads) roads.open = true;
  if (record && record.dataset.reeve === openRecord) record.open = true;
  const newEnvironment = app.querySelector('.map-environment');
  if (oldEnvironment && newEnvironment && oldEnvironment.dataset.turn === newEnvironment.dataset.turn
    && oldEnvironment.dataset.weather === newEnvironment.dataset.weather) newEnvironment.replaceWith(oldEnvironment);
  if (focusKey) {
    [...app.querySelectorAll('button[data-action]')].find(({ dataset }) =>
      [dataset.action, dataset.value, dataset.petition, dataset.to].join('|') === focusKey)?.focus({ preventScroll: true });
  }
  progress();
}

function progress() {
  const fill = document.querySelector('.clock-progress > div');
  if (fill) fill.style.width = `${(state.elapsed / SEASON_MS) * 100}%`;
}

function step(now) {
  if (document.hidden || awayStartedAt !== null) return;
  state.elapsed += Math.max(0, now - previousFrame) * state.speed;
  previousFrame = now;
  if (state.elapsed >= SEASON_MS) {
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

function changeTab(destination) {
  if (watching) {
    watching = false;
    syncWatchLock();
  }
  if (destination !== tab) {
    tab = destination;
    window.scrollTo(0, 0);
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

app.addEventListener('click', (event) => {
  const target = event.target.closest('button[data-action]');
  if (!target || target.disabled) return;
  step(Date.now());
  const { action, value, petition } = target.dataset;
  let message = '';
  switch (action) {
    case 'tab': changeTab(value); break;
    case 'map-mode': mapMode = value; break;
    case 'watch':
      watching = !watching;
      syncWatchLock();
      if (watching) window.scrollTo(0, 0);
      break;
    case 'shire':
      selectedShire = value;
      message = `${shireInfo(value).name} selected.`;
      break;
    case 'select-shire': selectedShire = value; break;
    case 'inspect': changeTab('council'); break;
    case 'petition': selectedPetition = value; break;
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
    case 'away':
      state.awayEnabled = !state.awayEnabled;
      message = state.awayEnabled ? 'Away work enabled.' : 'Away work disabled.';
      break;
    case 'advance':
      state = advanceSeason({ ...state, elapsed: 0 });
      message = dateLabel(state.turn);
      break;
    case 'pet-prev':
    case 'pet-next': {
      const index = Math.max(0, state.petitions.findIndex(({ id }) => id === selectedPetition));
      const delta = action === 'pet-prev' ? -1 : 1;
      selectedPetition = state.petitions[(index + delta + state.petitions.length) % state.petitions.length]?.id;
      break;
    }
    case 'rule': {
      const next = rule(state, petition, value);
      if (next !== state) message = next.petitions.find(p => p.id === petition)?.refusedOffers?.includes(value) ?
        'The reeve refused the offer.' : 'Ruling recorded in the Chronicle.';
      state = next;
      break;
    }
    case 'royal-action': {
      const next = takeRoyalAction(state, target.dataset.shire, value);
      if (next !== state) message = `${ROYAL_ACTIONS[value].name} ordered for ${shireInfo(target.dataset.shire).name}.`;
      state = next;
      break;
    }
    case 'repair': {
      const next = repair(state, selectedShire, value);
      if (next !== state) message = `${WORKS[value].name} repairs begun.`;
      state = next;
      break;
    }
    case 'work': {
      const next = commission(state, selectedShire, value, target.dataset.to);
      if (next !== state) message = `${WORKS[value].name} commissioned.`;
      state = next;
      break;
    }
    case 'policy':
      state = setPolicy(state, value);
      message = `${POLICIES[value].name} is scheduled for next season.`;
      break;
  }
  save();
  render();
  if (message) announcement.textContent = message;
});

function resume(now) {
  if (awayStartedAt === null || document.hidden) return;
  awayStartedAt = null;
  applyAway(now);
  previousFrame = now;
  save(now);
  render();
}

function suspend(now) {
  if (awayStartedAt !== null) return;
  state.elapsed = Math.min(SEASON_MS - 1, state.elapsed + Math.max(0, now - previousFrame) * state.speed);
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

if (awayStartedAt === null) save();
render();
window.setInterval(() => step(Date.now()), 200);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
    // The game continues to work with its local save if offline installation fails.
  });
}
