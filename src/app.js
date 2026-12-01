import '@fontsource-variable/dm-sans';
import '@fontsource-variable/fraunces';
import './style.css';
import { icon } from './icons.js';
import {
  SHIRES, POLICIES, WORKS, SEASON_MS, advanceSeason, catchUp, commission, dateLabel, gameStats,
  newRealm, number, petitionDetails, rule, setPolicy, shireInfo, shireRoutes, shireStatus, weatherName,
} from './realm.js';

const STORAGE_KEY = 'crown-and-shire-v1';
const TABS = [
  ['realm', 'Realm', 'layers'], ['petitions', 'Petitions', 'scroll-text'],
  ['council', 'Council', 'landmark'], ['chronicle', 'Chronicle', 'book-open'],
];

const SEASON_ICONS = ['sprout', 'sun', 'wheat', 'snowflake'];
const WEATHER_ICONS = { mild: 'sun', rain: 'cloud-rain', dry: 'sun', frost: 'snowflake', flood: 'waves' };

const app = document.querySelector('#app');
const announcement = document.querySelector('#announcement');
const fallback = newRealm();
let state = fallback;
let catchUpResult = 0;
try {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
  if (saved?.version === fallback.version && saved.shires?.length === SHIRES.length && Number.isFinite(saved.savedAt)) {
    ({ state, seasons: catchUpResult } = catchUp({ routes: {}, ...saved }, Date.now()));
  }
} catch {
  // An unavailable save store still allows play for the current session.
}
let selectedShire = 'reedmere';
let selectedPetition = state.petitions[0]?.id;
let tab = 'realm';
let mapMode = 'map';
let notice = catchUpResult ? `While you were away, ${catchUpResult} ${catchUpResult === 1 ? 'season passed' : 'seasons passed'}.` : '';
let previousFrame = Date.now();
let previousSave = Date.now();
let storageAvailable = true;

const strip = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]));
const button = (action, label, contents, className = '', attributes = '') =>
  `<button type="button" data-action="${action}" class="${className}" ${label ? `aria-label="${strip(label)}" title="${strip(label)}"` : ''} ${attributes}>${contents}</button>`;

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
          ${button('speed', 'Change season speed', `${state.speed || '–'}×`, 'clock-button speed')}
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
    { name: 'Legitimacy', glyph: 'shield', value: totals.legitimacy, detail: totals.legitimacy >= 70 ? 'Trusted' : totals.legitimacy >= 40 ? 'Wavering' : 'Dues withheld', tint: 'wine', max: '/100', title: 'The Crown’s standing. Below 40, discontented shires withhold part of their dues.' },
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

function realmMap() {
  return `<section class="panel board-panel" aria-labelledby="board-title">
    <div class="panel-header">
      <div class="panel-heading"><span class="heading-icon">${icon('layers')}</span><h2 id="board-title">The Six Shires</h2></div>
      <div class="view-switch" aria-label="Shire display">
        ${button('map-mode', '', 'Map', mapMode === 'map' ? 'chosen' : '', `data-value="map" aria-pressed="${mapMode === 'map'}"`)}
        ${button('map-mode', '', 'Ledger', mapMode === 'ledger' ? 'chosen' : '', `data-value="ledger" aria-pressed="${mapMode === 'ledger'}"`)}
      </div>
    </div>
    ${mapMode === 'map' ? `<div class="realm-map" role="group" aria-label="Map of the six shires">
      <div class="weather-chip">${icon(WEATHER_ICONS[state.weather])} ${weatherName(state.weather)}</div>
      ${SHIRES.map((info) => {
        const shire = state.shires.find(({ id }) => id === info.id);
        const status = shireStatus(shire);
        return button('shire', `${info.name}, ${status}`,
          `<span class="pin-symbol">${icon(info.icon)}</span><span class="pin-label">${info.name}</span>`,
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
    ${shireBar()}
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

function petitionPanel(full = false) {
  const petitions = state.petitions;
  const petition = petitions.find(({ id }) => id === selectedPetition) ?? petitions[0];
  const detail = petition && petitionDetails(state, petition);
  return `<section class="panel petition-panel${full ? ' full-petition' : ''}" aria-labelledby="petition-title">
    <div class="panel-header">
      <div class="panel-heading"><span class="heading-icon">${icon('scroll-text')}</span><h2 id="petition-title">Royal Petitions</h2></div>
      <span class="petition-count">${petitions.length} awaiting</span>
    </div>
    ${petition ? `<div class="petition-paper">
      <div class="petition-intro">
        <div class="seal">${icon(detail.icon)}</div>
        <div><div class="petition-subject">${shireInfo(petition.shire).name} <span>·</span> ${detail.subject}</div>
        <h3>${detail.title}</h3></div>
      </div>
      <div class="petition-cause"><span>What happened</span><p>${strip(petition.cause)}</p></div>
      <div class="directives">
        <h4>Issue a ruling</h4>
        ${detail.options.map((option, index) => {
          const disabled = option.disabled || (option.cost ?? 0) > state.silver;
          return button('rule', '',
            `<span class="directive-icon">${icon(option.icon)}</span><span class="directive-content"><strong>${option.name}</strong><small>${option.cost > state.silver ? 'The treasury is short of silver.' : option.text}</small></span>${option.cost ? `<span class="directive-cost">${icon('coins')} ${option.cost}</span>` : icon('chevron-right')}`,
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

function chronicle(full = false) {
  const entries = full ? state.chronicle : state.chronicle.slice(0, 2);
  return `<section class="panel chronicle-panel" aria-labelledby="chronicle-title">
    <div class="panel-header">
      <div class="panel-heading"><span class="heading-icon">${icon('book-open')}</span><h2 id="chronicle-title">The Chronicle</h2></div>
      ${full ? `<span class="muted">Through ${dateLabel(state.turn)}</span>` : button('tab', '', `Full chronicle ${icon('arrow-right')}`, 'text-button', 'data-value="chronicle"')}
    </div>
    <div class="chronicle-entries">
      ${entries.map((entry) => `<article class="chronicle-entry">
        <span class="entry-icon ${entry.type}">${icon(CHRONICLE_ICONS[entry.type])}</span>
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

function selectedShirePanel() {
  const shire = state.shires.find(({ id }) => id === selectedShire);
  const info = shireInfo(selectedShire);
  const report = shire.report;
  const status = shireStatus(shire);
  const quantities = [['Opening stores', report?.opening], ['Harvest', report?.harvest], ['Traded in', report?.bought], ['Traded out', report?.sent], ['Households ate', report?.eaten], ['Storage loss', report?.loss], ['Closing stores', report?.closing]];
  return `<section class="panel shire-panel">
    <div class="panel-header"><div class="panel-heading"><span class="heading-icon">${icon(info.icon)}</span><h2>${info.name}</h2></div>
      <span class="status ${status.toLowerCase()}"><i></i>${status}</span></div>
    <div class="shire-detail">
      <div class="shire-select" aria-label="Choose a shire">
        ${SHIRES.map((candidate) => button('select-shire', '', candidate.name, candidate.id === selectedShire ? 'chosen' : '', `data-value="${candidate.id}" aria-pressed="${candidate.id === selectedShire}"`)).join('')}
      </div>
      <div class="local-stats"><div><span>Grain on hand</span><strong>${shire.grain}</strong></div><div><span>Households</span><strong>${shire.homes}</strong></div><div><span>Contentment</span><strong>${shire.contentment}<small>/100</small></strong></div><div><span>Trade friction</span><strong>${shire.friction}<small>/12</small></strong></div></div>
      <h3>Grain ledger</h3>
      ${report ? `<div class="grain-ledger">${quantities.map(([label, value]) => `<div><span>${label}</span><strong>${value}</strong></div>`).join('')}</div>
        <p class="muted">${report.shortage ? `${report.shortage} grain short last season.` : 'Local households had enough grain last season.'} ${report.partners.map((partner) => `${partner.name} sent ${partner.grain}.`).join(' ')}</p>` : '<p class="muted">The ledger opens after the first season.</p>'}
      <h3>Trade routes</h3>
      <p class="muted">Regular trade builds trust and lets a road carry more grain. Tolls and disputes reduce its capacity.</p>
      <div class="route-list">${shireRoutes(state, info.id).map((route) => `<div><strong>${route.name}</strong><span>${route.trust ? `Trust ${route.trust}/5` : 'No trading ties yet'} · Up to ${Math.max(0, route.capacity)} grain/season</span></div>`).join('')}</div>
      <h3>Commission local works</h3>
      ${shire.project ? `<p class="work-progress">${icon('wrench')} ${WORKS[shire.project.kind].name} completes in ${shire.project.completes - state.turn} ${shire.project.completes - state.turn === 1 ? 'season' : 'seasons'}.</p>` : ''}
      <div class="works-options">${Object.entries(WORKS).map(([kind, work]) => {
        const built = shire.built.includes(kind);
        const building = shire.project?.kind === kind;
        return button('work', '', `<span class="heading-icon">${icon(work.icon)}</span><span><strong>${work.name}</strong><small>${work.description}</small></span><span class="directive-cost">${built ? 'Built' : building ? 'Building' : work.cost > state.silver ? 'Short of silver' : `${icon('coins')} ${work.cost}`}</span>`, 'directive',
          `data-value="${kind}" ${built || shire.project || work.cost > state.silver ? 'disabled' : ''}`);
      }).join('')}</div>
    </div>
  </section>`;
}

function gameViews() {
  if (tab === 'realm') return `<div class="realm-grid">${realmMap()}${petitionPanel()}</div>${chronicle()}`;
  if (tab === 'council') return `<div class="council-grid">${council()}${selectedShirePanel()}</div>`;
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

function render() {
  const focused = document.activeElement?.closest('button[data-action]');
  const focusKey = focused && [focused.dataset.action, focused.dataset.value, focused.dataset.petition].join('|');
  const headers = {
    realm: ['Your Realm', 'Watch six shires trade, grow, and bring their hardest disputes to the Crown.'],
    petitions: ['Petitions', 'Hear the shires and decide when the Crown should intervene.'],
    council: ['The Council', 'Set realm policy or commission works in a single shire.'],
    chronicle: ['Chronicle', 'Follow the weather, trade, and decisions that shaped the realm.'],
  };
  const [title, subtitle] = headers[tab];
  app.innerHTML = `${header()}
    <main id="main">
      <div class="page-heading"><div><h1>${title}</h1><p>${subtitle}</p></div>
      <span class="save-indicator"><i></i>${storageAvailable ? 'Saved on this device' : 'This session only'}</span></div>
      ${notice ? `<div class="absence-notice">${icon('clock-3')}<span>${strip(notice)}</span>${button('dismiss', 'Dismiss notice', icon('check'), 'small-button')}</div>` : ''}
      ${stats()}
      ${gameViews()}
    </main>
    <footer class="site-footer"><span>${icon('crown')} Crown &amp; Shire</span><span>${state.speed ? 'Seasons advance while you play or are away.' : 'The seasonal clock is paused.'}</span></footer>`;
  if (focusKey) {
    [...app.querySelectorAll('button[data-action]')].find(({ dataset }) =>
      [dataset.action, dataset.value, dataset.petition].join('|') === focusKey)?.focus({ preventScroll: true });
  }
  progress();
}

function progress() {
  const fill = document.querySelector('.clock-progress > div');
  if (fill) fill.style.width = `${(state.elapsed / SEASON_MS) * 100}%`;
}

function step(now) {
  if (document.hidden) return;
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
  if (destination !== tab) {
    tab = destination;
    window.scrollTo(0, 0);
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
    case 'shire':
      selectedShire = value;
      message = `${shireInfo(value).name} selected.`;
      break;
    case 'select-shire': selectedShire = value; break;
    case 'inspect': changeTab('council'); break;
    case 'petition': selectedPetition = value; break;
    case 'dismiss': notice = ''; break;
    case 'pause':
      state.speed = state.speed ? 0 : 1;
      message = state.speed ? 'Seasons resumed.' : 'Seasons paused.';
      break;
    case 'speed':
      state.speed = ({ 0: 1, 1: 4, 4: 10, 10: 1 })[state.speed];
      message = `Season speed ${state.speed} times.`;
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
      if (next !== state) message = 'Ruling recorded in the Chronicle.';
      state = next;
      break;
    }
    case 'work': {
      const next = commission(state, selectedShire, value);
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
  const result = catchUp(state, now);
  state = result.state;
  previousFrame = now;
  if (result.seasons) notice = `While you were away, ${result.seasons} ${result.seasons === 1 ? 'season passed' : 'seasons passed'}.`;
  save(now);
  render();
}

document.addEventListener('visibilitychange', () => {
  const now = Date.now();
  if (document.hidden) {
    state.elapsed = Math.min(SEASON_MS - 1, state.elapsed + Math.max(0, now - previousFrame) * state.speed);
    previousFrame = now;
    save(now);
  } else {
    resume(now);
  }
});
window.addEventListener('pagehide', () => {
  if (!document.hidden) {
    const now = Date.now();
    step(now);
    save(now);
  }
});
window.addEventListener('pageshow', (event) => {
  if (event.persisted) resume(Date.now());
});

save();
render();
window.setInterval(() => step(Date.now()), 200);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
    // The game continues to work with its local save if offline installation fails.
  });
}
