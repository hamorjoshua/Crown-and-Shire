import '@fontsource-variable/dm-sans';
import '@fontsource-variable/fraunces';
import './style.css';
import { courtSound, setSound, soundEnabled } from './sound.js';
import { icon } from './icons.js';
import { briefTerms, fullTerms, setFullTerms } from './terms.js';
import royalArms from './art/ornaments/royal-arms.webp?url';
import { charge, print, woodcut } from './illustrations.js';
import {
  LOW_AUTHORITY, REPAIR_AGE, workTerms, goodCommons, remainingCommons, grainCapacity, householdCapacity, workAge, repairCost, ROYAL_ACTIONS, SHIRES, POLICIES, SEASONS, WORKS, SEASON_MS, advanceSeason, catchUp, closingFacts, dateLabel, gameStats,
  claimantRequest, petitionMemory, newRealm, number, petitionDetails, rule, shireEffects, shireInfo, shireRoutes, shireStatus, weatherName,
} from './realm.js';
import { allowsWork, siteOf } from './realm-state.js';
import { forecastSeason, summarizeAbsence } from './observatory.js';
import { chronicleEntries, reeveRecord } from './records.js';
import { REFERENCE } from './reference.js';
import { carryOut, liveReceipts, recordOrder, retractOrder, UNDO_MS } from './decisions.js';
import { restoreSave, STORAGE_KEY } from './save.js';
import { REALM, PREVIEW } from './current-realm.js';
import { CAMPAIGN_KEY, campaignVerdict, closingReport, depose, finish, newCampaign, openingTerms, REIGN, reignEnding, restoreCampaign, succeed, unattendedLoss } from './campaign.js';
import { nextRealm, REALMS, realmById } from './realms/index.js';

const LIVE_SPEEDS = [1, 4, 10];
const TABS = [
  ['realm', 'Realm', 'castle'], ['petitions', 'Court', 'scale'],
  ['council', 'Council', 'landmark'], ['chronicle', 'Chronicle', 'book-open'],
];

const WEATHER_ICONS = { mild: 'sun', rain: 'cloud-rain', dry: 'sun', frost: 'snowflake', flood: 'waves' };
// A realm's own weather can name its icon in its weather table; anything unnamed falls back to a cloud.
const weatherIcon = weather => REALM.weather[weather]?.icon ?? WEATHER_ICONS[weather] ?? 'cloud-rain';

const app = document.querySelector('#app');
const announcement = document.querySelector('#announcement');
// The campaign record (src/campaign.js) says which realm this is and what the Crown brought into it. A preview
// (?realm=) has none: it never writes the record, and a reign that ends there simply starts again.
let campaign = null;
if (!PREVIEW) {
  try {
    campaign = restoreCampaign(localStorage.getItem(CAMPAIGN_KEY));
  } catch {
    campaign = newCampaign();
  }
}
// Set while the page reloads into another realm (or a fresh start of this one), so nothing saves on the way out.
let leaving = false;

function freshRealm() {
  return newRealm(Date.now(), crypto.getRandomValues(new Uint32Array(1))[0], campaign && openingTerms(campaign));
}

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
    // The game always opens paused; Resume returns to the speed it was left at.
    if (state.speed) state = { ...state, resumeSpeed: state.speed, speed: 0 };
    // Check the restored realm can take the same simulation path the opening view uses.
    forecastSeason(state);
  }
} catch {
  state = fallback;
  journal = null;
  storageAvailable = false;
  saveReadFailed = rawSave != null;
}

let selectedShire = REALM.opening.selected;
let mapShire = selectedShire;
let selectedPetition;
// The debug menu opens at #debug, from Settings, or by tapping the wordmark five times in quick succession.
let tab = location.hash === '#debug' ? 'debug' : 'realm';
let wordmarkTaps = [];
let watching = false;
let previousFrame = Date.now();
let previousSave = Date.now();
let awayStartedAt = document.hidden ? state.savedAt : null;
// The last season in which the player did anything (opening the game counts). See unattendedLoss.
let attendedTurn = state.turn;
// A season the calendar stopped at because the court sat unattended: { turn, loss }.
let held = null;
const SUBVIEWS = new Set(['shire', 'settings', 'reference', 'debug']);
const returnViews = new Map();
let returnPosition;
let activePopover;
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
  if (!storageAvailable || leaving) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(journal ? { ...state, decisionJournal: journal } : state));
  } catch {
    storageAvailable = false;
  }
}

const policyPrints = {
  customary: { art: 'scales', effect: 'Usual dues and tolls', silver: 'Standard' },
  light: { art: 'remitted-penny', effect: '+2 contentment per shire', silver: '−2 silver' },
  roads: { art: 'fingerpost', effect: 'Route capacity +5 grain', silver: '−1 silver' },
  levy: { art: 'purse', effect: '−3 contentment per shire', silver: '+3 silver' },
};

const shireMarks = import.meta.glob('./art/shire-marks/*.svg', { eager: true, query: '?raw', import: 'default' });

function shireMiniature(id) {
  return print(`shire-miniatures/${id}`);
}

function shireRibbon(id) {
  // A realm whose crests are not drawn yet shows a plain ribbon (see adding-a-realm.md).
  const mark = shireMarks[`./art/shire-marks/${id}.svg`] ?? '<svg viewBox="0 0 32 36"><path d="M2 2h28v32l-14-7-14 7z" fill="#8a7a5c"/></svg>';
  return `<span class="shire-mark" data-shire="${id}" aria-hidden="true">${mark}</span>`;
}

function header() {
  const activeTab = tab === 'shire' ? 'realm' : tab;
  return `<header class="site-header"><div class="header-inner">
    <button class="wordmark" type="button" data-action="tab" data-value="realm">
      <img class="royal-arms" src="${royalArms}" alt=""><span>Crown <i>&amp;</i> Shire</span>
    </button>
    <nav class="main-nav" aria-label="Game views">
      ${TABS.map(([id, name, glyph]) => button('tab', '', `${icon(glyph)}<span>${name}</span>${id === 'petitions' && state.petitions.length ? `<span class="nav-count" aria-label="${state.petitions.length} pending petitions">${state.petitions.length}</span>` : ''}`,
        `nav-button${activeTab === id ? ' active' : ''}`, `data-value="${id}" ${activeTab === id ? 'aria-current="page"' : ''}`)).join('')}
    </nav>
    <div class="header-tools">
      ${button('reference', 'Rules', icon('book-open'), 'tool', tab === 'reference' ? 'aria-current="page"' : '')}
      ${button('tab', 'Settings', icon('settings'), 'tool', `data-value="settings" ${tab === 'settings' ? 'aria-current="page"' : ''}`)}
    </div>
  </div></header>`;
}

function masthead() {
  const { silver, legitimacy } = gameStats(state);
  const net = state.turn > 0 && state.summary ? state.summary.tax - state.summary.upkeep : null;
  const delta = net == null ? '' : `${net < 0 ? '−' : '+'}${number(Math.abs(net))}`;
  const titles = { realm: 'The Realm', petitions: 'Royal Court', council: 'The Council', chronicle: 'The Chronicle',
    shire: shireInfo(selectedShire).name, settings: 'Settings', debug: 'Debug', reference: 'Rules<span> of the Realm</span>' };
  return `<section class="masthead" aria-label="Realm status">
    <div class="page-title"><span class="season-frame">${print(`seasons/${SEASONS[state.turn % 4].toLowerCase()}`)}</span>
      <div><p class="dateline">${dateLabel(state.turn)}</p><h1>${titles[tab]}</h1></div></div>
    <dl class="crown-accounts"><div><dt>Treasury</dt><dd><span class="account-figure">${number(silver)} <small>silver</small></span>${delta ? ` <div class="treasury-change">
        ${button('popover', `${delta} silver last season`, delta, 'treasury-delta', popoverControl('treasury'))}
        ${popover('treasury', 'Treasury change', 'Net silver after upkeep last season')}
      </div>` : ''}</dd></div>
      <div><dt>Legitimacy</dt><dd><span class="account-figure">${legitimacy}</span><small> / 100</small></dd></div></dl>
    <div class="clock">
      ${button('return', 'Back', `${icon('chevron-left')}<span>Back</span>`, 'back-button', SUBVIEWS.has(tab) ? '' : 'disabled')}
      <div class="clock-controls" role="group" aria-label="Season controls">
        ${button('pause', state.speed ? 'Pause seasons' : 'Resume seasons',
          `${icon(state.speed ? 'pause' : 'play')}<span class="pace-label">${state.speed ? 'Pause' : 'Resume'}</span>`, 'clock-button clock-toggle')}
        <div class="clock-speeds">
          ${LIVE_SPEEDS.map(speed => button('speed', `Live speed ${speed}×`, `${speed}×`, 'clock-button speed',
            `data-value="${speed}" aria-pressed="${state.speed === speed}"`)).join('')}
        </div>
        ${button('advance', 'Advance one season', `${icon('skip-forward')}<span>Season</span>`, 'clock-button clock-advance')}
      </div><div class="clock-progress" aria-hidden="true"><div></div></div>
    </div>
  </section>`;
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

function mapEnvironment(movements, royalRoads) {
  return `<div class="map-environment" data-turn="${state.turn}" data-weather="${state.weather}" aria-hidden="true">
    <div class="map-weather weather-${state.weather}"></div>
    ${movements.map(({ from, to, grain }, index) => {
      const hasRoad = royalRoads.some(road =>
        (road.id === from.id && road.roadTo === to.id) || (road.id === to.id && road.roadTo === from.id));
      const style = routeStyle(from, to);
      const trail = hasRoad ? '' : `<div class="map-trail past-trade" style="${style}"></div>`;
      return `${trail}<span class="caravan" style="${style};--stagger:${index % 4}">${grain}</span>`;
    }).join('')}
  </div>`;
}

function forecastPaths(forecast, shireId) {
  const shire = forecast.shires[shireId];
  return shire.partners.map((partner) => {
    const from = shireInfo(partner.id) ?? SHIRES.find(({ name }) => name === partner.name);
    return from ? `<div class="map-trail future-trade" aria-hidden="true" style="${routeStyle(from, shireInfo(shireId))}"></div>` : '';
  }).join('');
}

function verticalFill(value, capacity) {
  return `<span class="vertical-fill" aria-hidden="true" style="--fill:${Math.min(100, value / capacity * 100)}%"></span>`;
}

function popoverControl(key) {
  return `data-value="${key}" aria-expanded="${activePopover === key}" aria-controls="popover-${key}"`;
}

function popover(key, label, content, column = 0, columns = 1) {
  return `<div class="popover" id="popover-${key}" role="group" aria-label="${strip(label)}"
    style="--pointer:${(column + 0.5) / columns * 100}%"${activePopover === key ? '' : ' hidden'}>
    <div class="popover-content">${content}</div></div>`;
}

function forecastChip(key, mark, label, explanation, style) {
  return `<div class="forecast-chip-anchor">
    ${button('popover', label, `<span class="chip-face ${style}">${mark}</span>`, 'forecast-chip', popoverControl(key))}
    ${popover(key, label, strip(explanation))}
  </div>`;
}

function harvestChips(outlook) {
  const chips = outlook.localWeatherRisks.map(({ weather, loss }) => {
    const condition = { flood: 'Flooding', frost: 'Frost', dry: 'Dry weather' }[weather] ?? weatherName(weather);
    return forecastChip(`harvest-${weather}`, `−${loss} ${icon(weatherIcon(weather))}`, `${condition} risk, minus ${loss} grain`,
      `${condition} would cut this shire’s harvest by ${loss} grain.`, 'risk-chip');
  });
  for (const [key, amount, glyph, label, detail] of [
    ['seed', outlook.seedReserve, 'crown', 'Royal seed reserve', 'Protected seed adds this grain to the next harvest.'],
    ['drainage', outlook.drained, 'waves', 'Drainage works', 'Working drains save this grain in rain or flood.'],
    ['kiln', outlook.dried.high && range(outlook.dried), 'wheat', 'Grain drying kiln', 'A working kiln and granary recover grain in wet weather.'],
  ]) {
    if (amount) chips.push(forecastChip(`harvest-${key}`, `+${amount} ${icon(glyph)}`, `${label}, plus ${amount} grain`, detail, 'buff-chip'));
  }
  return chips.join('');
}

function tradeChip(outlook) {
  const demand = outlook.tradeDemand;
  const surplus = outlook.tradeSurplus;
  if (!demand.high && !surplus.high) return '';
  const label = demand.high ? 'Trade demand' : 'Exportable surplus';
  const amount = range(demand.high ? demand : surplus);
  return forecastChip('trade-balance', `${demand.high ? 'Δ' : 'S̸'} ${amount}`, `${label}, ${amount} grain`,
    demand.high ? 'Demand' : 'Surplus', demand.high ? 'demand-chip' : 'surplus-chip');
}

// Every forecast arrow shares one drawing: a flare out of the box it leaves, a straight shaft and a head,
// all at fixed pixel sizes. Only the length changes, so arrows of any length look alike.
// dir names the way the arrow points; CSS places each one from its source box's edge to its tip.
function flowArrow(dir, className = '') {
  return `<svg class="flow-arrow ${className}" data-dir="${dir}" aria-hidden="true"><path class="fill"/><path class="line"/></svg>`;
}

const ARROW = { shaft: 3.5, flare: 9, head: 8, headLength: 9 };

// The fill runs this far back into the source box, past the svg's edge, so the box's border cannot show
// through the joint when the browser puts the box and the arrow on different device pixels.
const SEAM = 1.5;
function drawArrow(svg) {
  const { width, height } = svg.getBoundingClientRect();
  if (!width || !height) return;
  if (svg.dataset.dir === 'left-elbow') return drawElbow(svg, width, height);
  const across = svg.dataset.dir === 'right' ? height : width;
  const along = svg.dataset.dir === 'right' ? width : height;
  const mid = across / 2;
  const flare = Math.min(ARROW.flare, mid - ARROW.shaft, along / 3);
  const headLength = Math.min(ARROW.headLength, along - flare);
  const point = (a, x) => {
    const [px, py] = svg.dataset.dir === 'right' ? [a, x] : [x, svg.dataset.dir === 'up' ? height - a : a];
    return `${+px.toFixed(2)} ${+py.toFixed(2)}`;
  };
  const left = mid - ARROW.shaft;
  const right = mid + ARROW.shaft;
  // The outline meets the source box's border along its middle (half a pixel in); the fill also covers
  // that border inside the flare, so the box opens into the arrow.
  const line = `M${point(.5, left - flare)} Q${point(.5, left)} ${point(flare, left)} L${point(along - headLength, left)}`
    + ` L${point(along - headLength, mid - ARROW.head)} L${point(along, mid)} L${point(along - headLength, mid + ARROW.head)}`
    + ` L${point(along - headLength, right)} L${point(flare, right)} Q${point(.5, right)} ${point(.5, right + flare)}`;
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.querySelector('.line').setAttribute('d', line);
  svg.querySelector('.fill').setAttribute('d', `${line} L${point(-SEAM, right + flare)} L${point(-SEAM, left - flare)} Z`);
}

// Down out of the box above, splitting at a curve: one branch turns left into the box beside, level with
// the middle of its ribbons, and the other runs on down to the figure below. The shaft runs down the right edge of the
// drawing, centred an arrow's width in.
function drawElbow(svg, width, height) {
  const { shaft, head, headLength } = ARROW;
  const top = svg.getBoundingClientRect().top;
  const flow = svg.closest('.forecast-flow');
  const ribbon = flow.querySelector('.route-ribbon .trust-trigger').getBoundingClientRect();
  // With spoilage on the arrow, the branch leaves halfway between the surplus box above and the spoilage below,
  // kept inside the routes box it points into; the bend and flare tighten to fit a short gap.
  const surplus = flow.querySelector('.surplus-chip')?.getBoundingClientRect();
  const spoilage = flow.querySelector('.forecast-spoilage .spoilage-chip')?.getBoundingClientRect();
  const routes = flow.querySelector('.forecast-routes').getBoundingClientRect();
  const middle = surplus && spoilage
    ? Math.min(Math.max((surplus.bottom + spoilage.top) / 2, routes.top + ARROW.flare + 4), routes.bottom - ARROW.flare - 4)
    : (ribbon.top + ribbon.bottom) / 2;
  const curve = 6;
  const x = width - 13;
  const y = Math.min(Math.max(middle - top, (spoilage ? shaft + curve + 3 : ARROW.flare + shaft + curve + 2)), height - headLength - shaft - curve - 4);
  const flare = Math.min(ARROW.flare, (y - shaft) / 3);
  const n = v => +v.toFixed(2);
  const line = `M${n(x - shaft - flare)} .5 Q${n(x - shaft)} .5 ${n(x - shaft)} ${n(flare)} L${n(x - shaft)} ${n(y - shaft - curve)}`
    + ` A${curve} ${curve} 0 0 1 ${n(x - shaft - curve)} ${n(y - shaft)} L${headLength} ${n(y - shaft)} L${headLength} ${n(y - head)} L0 ${n(y)} L${headLength} ${n(y + head)}`
    + ` L${headLength} ${n(y + shaft)} L${n(x - shaft - curve)} ${n(y + shaft)}`
    + ` A${curve} ${curve} 0 0 1 ${n(x - shaft)} ${n(y + shaft + curve)} L${n(x - shaft)} ${n(height - headLength)}`
    + ` L${n(x - head)} ${n(height - headLength)} L${n(x)} ${n(height)} L${n(x + head)} ${n(height - headLength)}`
    + ` L${n(x + shaft)} ${n(height - headLength)} L${n(x + shaft)} ${n(flare)} Q${n(x + shaft)} .5 ${n(x + shaft + flare)} .5`;
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.querySelector('.line').setAttribute('d', line);
  svg.querySelector('.fill').setAttribute('d', `${line} L${n(x + shaft + flare)} ${-SEAM} L${n(x - shaft - flare)} ${-SEAM} Z`);
}

// The export arrow and the spoilage on it hang from the surplus box, which is itself placed by anchoring to the
// need box. Safari can place the arrow before it has placed that box, from the box's unanchored spot, so the
// arrow lands over the need box. Instead the box's actual place is measured here and handed to the CSS.
function placeExport(flow) {
  const chip = flow.querySelector('.surplus-chip');
  if (!chip || !flow.querySelector('.export-arrow')) return;
  // The short arrow from the need box down into the surplus box ends on that box's top edge, so it is measured too.
  const equation = flow.querySelector('.forecast-equation');
  const bottom = equation.getBoundingClientRect().bottom - parseFloat(getComputedStyle(equation).borderBottomWidth);
  equation.style.setProperty('--surplus-bottom', `${+(bottom - chip.getBoundingClientRect().top).toFixed(2)}px`);
  const box = flow.getBoundingClientRect();
  const face = chip.getBoundingClientRect();
  const style = getComputedStyle(flow);
  const left = box.left + parseFloat(style.borderLeftWidth);
  const right = box.right - parseFloat(style.borderRightWidth);
  const centre = (face.left + face.right) / 2;
  const set = (name, value) => flow.style.setProperty(name, `${+value.toFixed(2)}px`);
  set('--export-top', face.bottom - (box.top + parseFloat(style.borderTopWidth)));
  set('--export-left', centre - left);
  set('--export-right', right - centre);
}

// The stat boxes fit their contents, so on a narrow screen Grain and Contentment can meet. They are then nudged
// apart to leave a small gap, Grain no further left than the panel's edge, and each arrow is moved back by the
// same amount so it still drops onto the middle of the figure below, off the middle of its own box.
const STAT_GAP = 8;
function separateStats(row) {
  const [grain, content] = row.children;
  if (!content) return;
  for (const box of [grain, content]) box.style.removeProperty('--shift');
  const a = grain.getBoundingClientRect();
  const b = content.getBoundingClientRect();
  const need = STAT_GAP - (b.left - a.right);
  if (need <= 0) return;
  const room = Math.max(0, a.left - row.closest('.shire-forecast').getBoundingClientRect().left);
  const left = Math.min(need / 2, room);
  grain.style.setProperty('--shift', `${-left.toFixed(1)}px`);
  content.style.setProperty('--shift', `${(need - left).toFixed(1)}px`);
}

const arrowObserver = new ResizeObserver(entries => entries.forEach(({ target }) => drawArrow(target)));
const routesObserver = new ResizeObserver(entries => entries.forEach(({ target }) => centreRoutes(target)));
const exportObserver = new ResizeObserver(entries => entries.forEach(({ target }) => placeExport(target.closest('.forecast-flow'))));
const statsObserver = new ResizeObserver(entries => entries.forEach(({ target }) => separateStats(target.closest('.local-stats'))));
function observeArrows() {
  statsObserver.disconnect();
  app.querySelectorAll('.local-stats').forEach(row => {
    separateStats(row);
    statsObserver.observe(row);
    [...row.children].forEach(box => statsObserver.observe(box));
  });
  app.querySelectorAll('.forecast-flow').forEach(placeExport);
  arrowObserver.disconnect();
  app.querySelectorAll('svg.flow-arrow').forEach(svg => arrowObserver.observe(svg));
  routesObserver.disconnect();
  app.querySelectorAll('.forecast-routes').forEach(box => routesObserver.observe(box));
  exportObserver.disconnect();
  app.querySelectorAll('.forecast-flow:has(.export-arrow)').forEach(flow => {
    exportObserver.observe(flow);
    exportObserver.observe(flow.querySelector('.forecast-equation'));
  });
  // Once more after the frame is laid out, in case the surplus box was moved without anything changing size.
  requestAnimationFrame(() => app.querySelectorAll('.forecast-flow').forEach(placeExport));
}
window.addEventListener('load', () => app.querySelectorAll('.forecast-flow').forEach(placeExport));
document.fonts?.ready.then(() => {
  app.querySelectorAll('.local-stats').forEach(separateStats);
  app.querySelectorAll('.forecast-routes').forEach(centreRoutes);
  app.querySelectorAll('.forecast-flow').forEach(placeExport);
});

// Centres a routes box's pills, ribbons, trust bars and names as one group. Each bar hangs to the right of its
// ribbon and a long name spreads past both sides of it, so centring the columns alone leaves the group off
// centre; the row is shifted by what is left over (relative positioning, which starts no stacking context).
function centreRoutes(box) {
  const row = box.querySelector('.route-ribbons');
  if (!row) return;
  row.style.left = '';
  const parts = [...row.querySelectorAll('.route-import b, .trust-trigger, .route-name')]
    .map(part => part.getBoundingClientRect()).filter(rect => rect.width);
  if (!parts.length) return;
  const outer = box.getBoundingClientRect();
  const style = getComputedStyle(box);
  const middle = (outer.left + parseFloat(style.borderLeftWidth) + outer.right - parseFloat(style.borderRightWidth)) / 2;
  const shift = middle - (Math.min(...parts.map(rect => rect.left)) + Math.max(...parts.map(rect => rect.right))) / 2;
  row.style.left = `${shift.toFixed(1)}px`;
}

// Whether supply meets need in every outcome (a check), in none (a cross), or only in some (a question).
const NEED_MARKS = { secure: ['✓', 'Will meet needs'], short: ['✗', 'Will not meet needs'], 'at-risk': ['?', 'Might not meet needs'] };
function needMark(risk) {
  return `<span class="need-mark need-${risk}" aria-hidden="true">${NEED_MARKS[risk][0]}\uFE0E</span>`;
}

// The need figure and its mark open a note on whether supply meets need; the button covers the whole need line.
function needFigure(need, risk) {
  const label = NEED_MARKS[risk][1];
  return `${button('popover', `Need ${need}, ${label.toLowerCase()}`, `<span class="need-figure">${need}${needMark(risk)}</span>`, 'need-trigger', popoverControl('need'))}
    ${popover('need', label, label)}`;
}

// A route's import or export as a pill that names itself.
function routePill(key, mark, label, style) {
  return `<span class="route-pill-anchor">${button('popover', label, `<b class="${style}">${mark}</b>`, 'route-pill', popoverControl(key))}${popover(key, label, label)}</span>`;
}

// Spoilage reads as the loss alone, negated outside its parentheses; its note names it.
function spoilageChip(spoilage) {
  const amount = range(spoilage);
  return forecastChip('spoilage', `−(${amount})`, `Spoilage, ${amount} grain`, 'Spoilage', 'spoilage-chip');
}

// Orders a shire's route ribbons so their names have the most room. Kingsbridge and Reedmere never sit side by
// side (no shire has only those two neighbours, so it is always possible). Then the widest pair of neighbouring
// names is as narrow as it can be, and the widest names go to the ends, where they have the box's edge to spare.
// Ties keep the map's order. A shire has at most five routes, so every order is tried.
const nameWidths = new Map();
function nameWidth(name) {
  if (!nameWidths.has(name)) {
    const context = (nameWidth.canvas ??= document.createElement('canvas')).getContext('2d');
    context.font = `16px ${getComputedStyle(document.body).fontFamily}`;
    nameWidths.set(name, context.measureText(name).width);
  }
  return nameWidths.get(name);
}
function arrangeRoutes(routes) {
  const orders = list => list.length < 2 ? [list]
    : list.flatMap((item, i) => orders([...list.slice(0, i), ...list.slice(i + 1)]).map(rest => [item, ...rest]));
  const cost = order => {
    const ids = order.map(({ id }) => id);
    const apart = ids.some((id, i) => i && (REALM.apart ?? []).some(pair => [...pair].sort().join() === [id, ids[i - 1]].sort().join())) ? 1 : 0;
    const widths = order.map(({ name }) => nameWidth(name));
    const crowding = Math.max(0, ...widths.slice(1).map((width, i) => width + widths[i]));
    return [apart, Math.round(crowding), -Math.round(widths[0] + widths.at(-1)), ...order.map(route => routes.indexOf(route))];
  };
  const better = (a, b) => { const i = a.findIndex((v, k) => v !== b[k]); return i >= 0 && a[i] < b[i]; };
  return orders(routes).reduce((best, order) => better(cost(order), cost(best)) ? order : best);
}

function forecastPanel(forecast, shire) {
  const outlook = forecast.shires[shire.id];
  const hasTrade = outlook.imports.high > 0;
  // A surplus with no trade demand is offered down an arrow into the routes and on to the season's close.
  const exporting = !outlook.tradeDemand.high && outlook.tradeSurplus.high > 0;
  const routes = arrangeRoutes(shireRoutes(state, shire.id));
  // Five routes are too many for one row on a phone, so they stand three over two.
  const twoRows = routes.length > 4;
  // Soft hyphens let these labels break, hyphenated, only on screens too narrow for the whole word.
  const stats = [
    ['Grain <span class="nowrap">on-hand</span>', shire.grain, grainCapacity(shire)],
    ['Content&shy;ment', shire.contentment, 100],
    ['House&shy;holds', shire.homes, householdCapacity(shire)],
  ];
  return `<section class="shire-forecast" id="forecast" tabindex="-1" aria-label="${shireInfo(shire.id).name} next season grain forecast">
    <dl class="local-stats">${stats.map(([label, value, capacity]) => `<div>
      <dt>${label}</dt><dd>${verticalFill(value, capacity)}<strong>${number(value)}<small>/${number(capacity)}</small></strong></dd>${flowArrow('down')}
    </div>`).join('')}</dl>
    <div class="forecast-flow">
      <div class="forecast-equation">
        <dl class="supply-opening"><dt>On-hand</dt><dd>${number(outlook.opening)}</dd></dl>
        <span class="supply-operator" aria-hidden="true">+</span>
        <dl class="supply-harvest"><dt>Harvest ${forecast.wetPossible ? `<span class="wet-anchor">${button('popover', 'A wet season', icon('cloud-rain'), 'wet-trigger', popoverControl('wet-season'))}${popover('wet-season', 'A wet season', '<p>A wet season</p>')}</span>` : ''}</dt><dd>${range(outlook.harvest)}</dd></dl>
        ${hasTrade ? `<span class="trade-operator" aria-hidden="true">+</span>
          <dl class="supply-trade"><dt>Trade</dt><dd>${range(outlook.imports)}</dd></dl>
          <div class="trade-funnel">${flowArrow('up')}</div>` : ''}
        <div class="harvest-modifiers">${harvestChips(outlook)}</div>
        <div class="trade-balance">${tradeChip(outlook)}</div>
        ${exporting ? `<div class="surplus-arrow">${flowArrow('down')}</div>` : ''}
        <span class="demand-arrow" aria-hidden="true">${flowArrow('right')}</span>
        <div class="forecast-demand"><dl><dt>Need</dt><dd>${needFigure(number(outlook.need), outlook.supplyRisk)}</dd></dl>
          <div class="supply-subtotal">${button('popover', `On-hand subtotal, ${range(outlook.supply)}`, range(outlook.supply), 'subtotal-trigger', popoverControl('subtotal'))}${popover('subtotal', 'On-hand subtotal', 'On-hand subtotal')}</div>
        </div>
      </div>
      <div class="route-band" style="--columns:${twoRows ? 3 : routes.length}"><section class="forecast-routes" aria-label="Trade routes">
        <div class="route-ribbons${twoRows ? ' two-rows' : ''}">
          ${routes.map(({ id, name, trust }, column) => {
            const imports = outlook.partners.find(partner => partner.id === id)?.imports;
            const key = `trust-${id}`;
            return `<div class="route-ribbon">
              <span class="route-import">${imports?.high ? routePill(`import-${id}`, `+${range(imports)}`, 'Import', 'route-imported') : outlook.exportsTo[id] ? routePill(`export-${id}`, range(outlook.exportsTo[id]), 'Export', 'route-export') : ''}</span>
              ${button('popover', `${name} route trust`, `${shireRibbon(id)}${verticalFill(trust, 5)}`, 'trust-trigger', popoverControl(key))}
              <span class="route-name">${name}</span>
              ${popover(key, `${name} route trust`, `<p>${trust}/5 trust</p>`, twoRows ? 0 : column, twoRows ? 1 : routes.length)}
            </div>`;
          }).join('')}
        </div>
      </section></div>
      ${exporting ? `<div class="export-arrow">${flowArrow('left-elbow')}</div>` : ''}
      ${outlook.spoilage.high && exporting ? `<div class="forecast-spoilage">${spoilageChip(outlook.spoilage)}</div>` : ''}
      <div class="forecast-ending">${outlook.spoilage.high && !exporting ? `<span class="forecast-spoilage">${spoilageChip(outlook.spoilage)}</span>` : ''}<span class="ending-date">End of ${dateLabel(forecast.turn)}</span>
        <span class="ending-figure">${forecastChip('ending', `${range(outlook.closing)}<span class="ending-capacity">/${range(outlook.closingCapacity)}</span>`, 'Expected On-hand', 'Expected On-hand', 'ending-chip')}</span>
      </div>
      <span class="forecast-label" aria-hidden="true">Forecast</span>
    </div>
  </section>`;
}

function realmMap(forecast, movements) {
  const hasRisk = SHIRES.some(({ id }) => forecast.shires[id].risk !== 'secure');
  const royalRoads = state.shires.filter(s => s.roadTo || s.project?.to);
  const blocked = mapShire ? shireRoutes(state, mapShire).filter((route) => route.embargo) : [];
  const latest = state.chronicle[0];
  return `<div class="panel board-panel">
    <div class="realm-map realm-${REALM.id} season-${SEASONS[state.turn % 4].toLowerCase()}${state.speed ? '' : ' clock-paused'}" role="group" aria-label="Realm map">
      ${mapEnvironment(movements, royalRoads)}
      ${royalRoads.map(s => {
        const to = shireInfo(s.roadTo ?? s.project.to);
        const status = s.worn?.includes('road') ? 'worn' : s.roadTo ? 'open' : 'building';
        const style = routeStyle(shireInfo(s.id), to);
        const label = `Royal road from ${shireInfo(s.id).name} to ${to.name}, ${status}`;
        return `<div class="map-trail royal-road ${status}" style="${style}" role="img" aria-label="${label}"></div>`;
      }).join('')}
      ${mapShire ? forecastPaths(forecast, mapShire) : ''}
      ${blocked.map((route) => {
        const style = routeStyle(shireInfo(route.id), shireInfo(mapShire));
        return `<div class="map-trail blocked-trade" aria-hidden="true" style="${style}"></div><span class="map-closure" aria-hidden="true" style="${style}">${icon('minus')}</span>`;
      }).join('')}

      <svg class="map-leaders" aria-hidden="true" focusable="false">
        ${SHIRES.filter(info => info.label).map(({ x, y, label }) => `
          <line x1="${label.x}%" y1="${label.y}%" x2="${x}%" y2="${y}%"/>
          <circle cx="${x}%" cy="${y}%" r="2.5"/>`).join('')}
      </svg>
      ${SHIRES.map((info) => {
        const label = info.label ?? info;
        const shire = state.shires.find(({ id }) => id === info.id);
        const status = shireStatus(shire);
        const works = shire.built.map((kind) => WORKS[kind].name);
        if (shire.project) works.push(`${WORKS[shire.project.kind].name} under construction`);
        const risk = forecast.shires[info.id].risk;
        return button('map-shire', [info.name, status, FORECAST_LABELS[risk], ...works].join(', '),
          `<span class="pin-label">${info.name}${watching && risk !== 'secure' ? `<b class="pin-risk ${risk}" aria-hidden="true">!</b>` : ''}</span>
            ${shire.project && shire.project.kind !== 'road' ? `<span class="pin-works${label.y > 75 ? ' above' : ''}" aria-hidden="true">${icon('wrench')}</span>` : ''}`,
          `map-pin ${status.toLowerCase()}${info.id === mapShire ? ' chosen' : ''}`,
          `data-value="${info.id}" aria-pressed="${info.id === mapShire}" style="--x:${label.x}%;--y:${label.y}%" `);
      }).join('')}
    </div>
    <div class="map-key"><span class="map-weather-label">${icon(weatherIcon(state.weather))} ${weatherName(state.weather)}</span>
      ${watching && hasRisk ? '<span><b class="risk-key">!</b> Grain at risk</span>' : ''}
      ${royalRoads.length ? `<span><i class="royal-road open"></i>Royal road</span><span><i class="royal-road building"></i>Road under construction</span><span><i class="royal-road worn"></i>Worn road</span>` : ''}
      ${movements.length ? '<span><i class="key-trade"></i> Grain moved</span>' : ''}
      ${forecast.shires[mapShire]?.partners.length ? '<span><i class="key-forecast"></i> Possible route</span>' : ''}
      ${blocked.map(({ name, embargo }) => `<span><i class="key-blocked"></i> ${name} road closed for ${embargo} ${embargo === 1 ? 'season' : 'seasons'}</span>`).join('')}
    </div>
    ${watching ? '' : realmLedger(forecast)}
    ${!watching && hasRisk ? `<div class="risk-note"><strong>Next season</strong>
      <span>${grainWarning('short')} Expected shortage</span>
      <span>${grainWarning('at-risk')} Possible shortage</span>
    </div>` : ''}
    ${watching && latest ? `<div class="map-event">${icon(CHRONICLE_ICONS[latest.type] ?? 'book-open')} <strong>${strip(latest.title)}</strong></div>` : ''}
  </div>`;
}

function hearingTerms(petition, detail) {
  if (detail.remaining != null) return { remaining: detail.remaining, consequence: detail.hearing, enforcement: '' };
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
    for (const [field, label] of fields) {
      const before = baseline.shires[id][field];
      const after = outcome.shires[id][field];
      if (before.low !== after.low || before.high !== after.high) {
        lines.push(`<span><b>${shireInfo(id).name}</b> · ${label}</span>
          <span class="outlook-range">${range(before)} → <b>${range(after)}</b></span>`);
      }
    }
  }
  if (!lines.length) lines.push('No change in the grain forecast.');
  return lines.map(line => `<small class="directive-outlook">${line}</small>`).join('');
}

function petitionPanel(forecast) {
  const docket = docketEntries();
  const active = docket.find(entry => entry.petition.id === selectedPetition) ?? docket[0];
  if (!active) return `<section class="panel petition-panel court-idle" id="hearing" tabindex="-1" aria-label="Royal hearing">
    <div class="petition-empty">${print('ornaments/royal-arms')}<h3>The court is quiet</h3>
      <p>No petitions await a ruling.</p>
      ${button('advance', '', `Advance a season ${icon('arrow-right')}`, 'text-button')}</div>
  </section>`;

  const index = docket.indexOf(active);
  const neighbor = (offset, direction, label) => {
    const entry = docket[index + offset];
    return button('petition', label, icon(direction), 'case-step',
      entry ? `data-value="${strip(entry.petition.id)}"` : 'disabled');
  };
  const open = expanded.get('docket') ?? false;
  return `<div class="petition-grid">
    <section class="panel docket-panel" aria-label="The docket">
      <div class="docket-bar">
        ${button('expand', 'The docket', `${print('rulings/scales')}<span>The Docket</span>${icon('chevron-right')}`,
          'docket-toggle', `id="docket-title" data-value="docket" aria-expanded="${open}" aria-controls="docket-list"`)}
        <span class="docket-label" tabindex="-1">${print('rulings/scales')} The Docket</span>
        <div class="case-steps">
          ${neighbor(-1, 'chevron-left', 'Previous petition')}
          <span>${index + 1} of ${docket.length}</span>
          ${neighbor(1, 'chevron-right', 'Next petition')}
        </div>
      </div>
      <div id="docket-list" class="docket-list">${docket.map(({ petition, detail, remaining }) =>
        button('petition', '', `${shireMiniature(petition.shire)}<span><strong>${strip(detail.title)}</strong>
          <small>${petition.other ? `${shireInfo(petition.shire).name} · ${shireInfo(petition.other).name}` : petitioner(petition).speaker}</small></span>
          <span class="case-due${remaining === 1 ? ' urgent' : ''}">${seasons(remaining)} left</span>${icon('chevron-right')}`,
          'docket-item', `data-value="${strip(petition.id)}" aria-controls="hearing" aria-pressed="${active.petition === petition}"`)).join('')}
      </div>
    </section>
    <section class="panel petition-panel" id="hearing" tabindex="-1" aria-label="Royal hearing">
      ${hearing(active, forecast)}
    </section>
  </div>`;
}

function petitioner(petition) {
  const shire = shireInfo(petition.shire);
  const traders = petition.kind === 'appeal';
  return {
    portrait: woodcut(traders ? 'trade/merchants' : `reeves/${shire.id}`),
    speaker: traders ? 'The traders' : `Reeve ${shire.reeve}`,
    place: shire.name,
  };
}

function testimony(petition, detail) {
  const subject = detail.subject.startsWith('Reeve ') ? 'Local petition' : detail.subject;
  const parties = [petition.shire, petition.other].filter(Boolean);
  return `<header class="hearing-heading">
    <div><span class="petition-subject">${strip(subject)}</span><span>Filed ${dateLabel(petition.opened)}</span></div>
    <h2>${strip(detail.title)}</h2>
  </header>
  ${parties.map(id => {
    const info = shireInfo(id);
    const memory = petitionMemory(petition, state.shires.find(shire => shire.id === id));
    const { portrait, speaker } = id === petition.shire ? petitioner(petition)
      : { portrait: woodcut(`reeves/${id}`), speaker: `Reeve ${info.reeve}` };
    const quotes = [id === petition.shire && petition.cause, memory].filter(Boolean);
    return `<div class="court-speaker">
      ${button('shire', `View ${info.name}`, portrait, 'speaker-portrait', `data-value="${id}"`)}
      <div><div class="speaker-line">${speaker} of ${info.name} ${icon('chevron-right')}</div>
        ${quotes.map(words => `<blockquote>“${strip(words)}”</blockquote>`).join('')}
      </div>
    </div>`;
  }).join('')}`;
}

const rulingShields = { relief: 'sheaf', requisition: 'cart', allot: 'plough', town: 'key',
  uphold: 'gate', buyout: 'purse', confirm: 'charter', settle: 'settlement', decline: 'oak-sprig' };

function rulingMark(petition, option) {
  let subject = rulingShields[option.id];
  if (option.id === 'claimant') subject = petition.shire;
  if (option.id === 'respondent') subject = petition.other;
  if (option.id === 'arbitrate') subject = option.icon === 'route' ? 'milestone' : 'scales';
  if (option.id === 'grant') subject = petition.kind === 'granary' ? 'granary' : 'purse';
  return subject ? print(`rulings/${subject}`) : icon(option.icon ?? 'scroll-text');
}

function hearing({ petition, detail, remaining, consequence, enforcement }, forecast) {
  return `<div class="petition-paper">
    ${testimony(petition, detail)}
    <div class="court-deadline${remaining === 1 ? ' urgent' : ''}">
      <div>${icon('clock-3')}<strong>${seasons(remaining)} left</strong></div>
      <p><b>Without a ruling</b> · ${strip(consequence)}</p>
    </div>
    ${detail.brief && fullTerms() ? `<p class="hearing-brief">${detail.brief.split(' · ').map(fact => `<span>${strip(fact)}</span>`).join('')}</p>` : ''}
  </div>
  <div class="ruling-panel">
    <div class="directives">
      <h4>Issue a ruling</h4>
      ${button('terms', fullTerms() ? 'Show brief terms' : 'Show the full terms of each ruling', fullTerms() ? 'Brief terms' : 'Full terms', 'text-button terms-toggle', `aria-pressed="${fullTerms()}"`)}
      ${detail.options.map(option => {
        const short = (option.cost ?? 0) > state.silver;
        const disabled = option.disabled || short;
        return button('rule', '',
          `${rulingMark(petition, option)}<span class="directive-content">
            <span class="ruling-line"><strong>${strip(option.name)}</strong>
              ${option.cost ? `<span class="directive-cost"><b>${option.cost}</b> silver</span>` : ''}</span>
            <small class="ruling-effects">${(fullTerms() ? option.text.split(' · ') : briefTerms(option.text).shown).map(effect => `<span>${strip(effect)}</span>`).join(' ')}</small>
            ${enforcement && ['claimant', 'settle'].includes(option.id) ? `<small class="caveat">${enforcement}</small>` : ''}
            ${disabled ? `<small class="caveat">${short ? 'The treasury is short of silver.' : 'Ruling unavailable.'}</small>` : ''}
          </span>`, 'directive', `data-value="${strip(option.id)}" data-petition="${strip(petition.id)}" ${disabled ? 'disabled' : ''}`);
      }).join('')}
    </div>
    ${expandable(`outlook-${petition.id}`, 'Compare grain forecasts', () => `<p class="muted">${horizon(forecast)}<br>Current → after ruling</p>
      ${detail.options.map(option => `<div class="outlook-option"><strong>${strip(option.name)}</strong>${rulingForecast(petition, option, forecast)}</div>`).join('')}`)}
  </div>`;
}

const CHRONICLE_ICONS = { weather: 'waves', trade: 'route', people: 'users-round', petition: 'scroll-text', ruling: 'scale', works: 'wrench' };

function watchActivity(movements) {
  const entries = state.summary?.events?.length ? state.summary.events : state.chronicle.filter(({ turn }) => turn === state.turn);
  return `<section class="panel watch-activity" aria-labelledby="activity-title">
    <div class="panel-header"><div class="panel-heading"><span class="heading-icon">${icon('eye')}</span><h2 id="activity-title">Across the Realm</h2></div>
      ${button('watch', 'Exit watch mode', 'Exit watch', 'watch-button chosen')}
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
      <ul>${movements.map(({ from, to, grain }) => `<li><span>${shireRibbon(from.id)} ${from.name} to ${shireRibbon(to.id)} ${to.name}</span><strong>${grain} grain</strong></li>`).join('')}</ul>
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
  const starts = dateLabel(state.turn + 1);
  return `<section class="panel council-panel" aria-labelledby="council-title">
    <h2 id="council-title">Standing policy</h2>
    <p class="council-note">Changes apply to all six shires from <strong>${starts}</strong>.</p>
    <div class="policy-list">
      ${Object.entries(POLICIES).map(([id, policy]) => {
        const { art = 'scales', effect = '', silver = 'Standard' } = policyPrints[id] ?? policy;
        const active = id === state.policy;
        const chosen = id === state.nextPolicy;
        const status = active ? 'In force' : chosen ? 'Next season' : '';
        const action = chosen ? '' : active ? 'Keep in force' : `Set for ${starts}`;
        return button('policy', '', `${charge(art, () => icon(policy.icon ?? 'scale'))}
          <span class="policy-copy"><strong>${policy.name}</strong><small>${effect}</small></span>
          <span class="policy-dues">${silver}<small>${id === 'customary' ? 'dues' : 'per shire'}</small></span>
          <span class="policy-status"><span class="policy-mark">${chosen ? icon(active ? 'check' : 'clock-3') : ''}</span>${status}</span>
          ${action ? `<span class="sr-only">${action}</span>` : ''}`, 'policy-choice',
          `data-value="${id}" aria-pressed="${chosen}" ${active ? 'aria-current="true"' : ''} ${chosen ? 'disabled' : ''}`);
      }).join('')}
    </div>
  </section>`;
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

const royalOrders = {
  visit: { label: 'Royal visit', plate: 'ornaments/royal-arms' },
  keeper: { label: 'Grain keeper', plate: 'rulings/sheaf' },
  inquiry: { label: 'Storage inquiry', plate: 'rulings/charter' },
};

function orderPrice(cost, repair = false) {
  const price = `<b>${cost}</b> silver`;
  return repair
    ? `<span class="order-face repair">Repair<span>${price}</span></span>`
    : `<span class="order-face">${price}</span>`;
}

function shireOrder({ key, label, fullName, art, control, details }, column, columns) {
  return `<div class="shire-order">
    ${button('popover', `${fullName} details`, `${art}<span>${strip(label)}</span>`, 'order-icon', popoverControl(key))}
    ${control}
    ${popover(key, fullName, details, column, columns)}
  </div>`;
}

function initiativePanel() {
  const remaining = Math.max(0, (state.nextRoyalAction ?? 0) - state.turn);
  const actions = Object.entries(ROYAL_ACTIONS);
  return `<section class="shire-orders royal-orders" aria-labelledby="royal-orders-title">
    <h3 id="royal-orders-title">Royal actions</h3>
    ${remaining ? `<p class="order-cooldown">Next order in ${seasons(remaining)}</p>` : ''}
    <div class="order-row" style="--columns:${actions.length}">${actions.map(([kind, action], column) => {
      const reason = remaining ? `Next order in ${seasons(remaining)}.` : action.cost > state.silver ? 'The treasury is short of silver.' : '';
      const { label = action.name, plate = action.plate } = royalOrders[kind] ?? {};
      return shireOrder({
        key: `royal-${kind}`, label, fullName: label, art: plate ? print(plate) : icon(action.icon),
        control: button('royal-action', `${label}, ${action.cost} silver`, orderPrice(action.cost), 'order-price',
          `data-value="${kind}" data-shire="${selectedShire}" ${reason ? 'disabled' : ''}`),
        details: `<p>${strip(action.text)}</p>${reason ? `<p class="muted">${reason}</p>` : ''}`,
      }, column, actions.length);
    }).join('')}</div>
  </section>`;
}

function selectedShirePanel(forecast) {
  const shire = state.shires.find(({ id }) => id === selectedShire);
  const info = shireInfo(selectedShire);
  const status = shireStatus(shire);
  const effects = shireEffects(state, shire.id);
  const season = SEASONS[state.turn % SEASONS.length].toLowerCase();
  return `<section class="panel shire-panel">
    <header id="shire-heading" tabindex="-1">
      <h2 class="sr-only">${info.name}</h2>
      <div class="shire-scene">${woodcut(`shires/${info.id}-${season}`)}<div class="reeve-vignette">${woodcut(`reeve-vignettes/${info.id}-${status.toLowerCase()}`)}</div>
        <span class="status ${status.toLowerCase()}"><i></i>${status}</span></div>
    </header>
    <div class="shire-detail">
      ${forecastPanel(forecast, shire)}
      ${shireFacts(shire, info)}
      ${localWorks(shire, info)}
      ${initiativePanel()}
      ${reevePanel(shire)}
      ${effects.length ? `<h3>Agreements and disputes</h3>
        <ul class="shire-effects">${effects.map(({ label, detail, expires }) =>
          `<li><strong>${strip(label)}</strong>${expires != null ? `<span>Through ${dateLabel(expires)}</span>` : ''}<p>${strip(detail)}</p></li>`).join('')}</ul>` : ''}
    </div>
  </section>`;
}

const LAND_TRAITS = REALM.traits;

function reeveDisposition(shire, name) {
  if (shire.claimant) return {
    tone: 'opposed', label: 'Backs the rival claimant',
    detail: `${name} refuses court orders while legitimacy is below ${LOW_AUTHORITY}.`,
  };
  if (shire.friction >= 7) return {
    tone: 'opposed', label: 'Aggrieved',
    detail: `${name} may bring a dispute over road tolls before the Crown.`,
  };
  if (shire.friction >= 6) return {
    tone: 'opposed', label: 'Hostile',
    detail: `Below ${LOW_AUTHORITY} legitimacy, a grievance can lead ${name} to defy the court.`,
  };
  if (shire.friction >= 3) return {
    tone: 'wary', label: 'Wary',
    detail: `${name} still honors court rulings, but friction limits grain shipments.`,
  };
  return {
    tone: 'friendly', label: 'Cooperative',
    detail: `${name} upholds court rulings even when the Crown’s authority is weak.`,
  };
}

function roadNotes(shire) {
  const loss = Math.floor(shire.friction / 3);
  const notes = [];
  if (loss) notes.push(`Friction −${loss} grain`);
  if (shire.tollFranchiseUntil > state.turn) notes.push('Chartered toll');
  else if (shire.toll) notes.push(`Toll −${shire.toll * 2} grain`);
  return notes.length ? notes.join(' · ') : 'No local penalty';
}

function shireFacts(shire, info) {
  const { tone, label, detail } = reeveDisposition(shire, info.reeve);
  return `<div class="shire-facts">
    <section class="land-entry">
      <span class="almanac-print">${woodcut(`landscapes/${info.id}`)}</span>
      <div><h3>Land</h3><strong>${info.terrain}</strong>
        <ul>${LAND_TRAITS[info.id].map(trait => `<li>${trait}</li>`).join('')}</ul>
      </div>
    </section>
    <section class="reeve-entry">
      <span class="almanac-print">${woodcut(`reeve-scenes/${info.id}`)}</span>
      <div><h3>Shire reeve</h3><strong>${info.reeve} of ${info.name}</strong>
        <dl class="reeve-disposition">
          <dt class="${tone}">${label}</dt>
          <dd>${detail}</dd>
        </dl>
      </div>
    </section>
    <section class="road-entry"><h3>Road capacity</h3><p>${roadNotes(shire)}</p></section>
  </div>`;
}

const WORK_LABELS = { timber: 'Timber yard', court: 'Court', fair: 'Grain fair', terraces: 'Terraces',
  kiln: 'Drying kiln', granary: 'Granary', market: 'Market', drainage: 'Drainage', road: 'Road' };

function localWorks(shire, info) {
  const project = shire.project;
  const eligibleWorks = Object.keys(WORKS).filter(kind => allowsWork(shire, WORKS[kind]));
  return `<section class="shire-orders" id="works" tabindex="-1" aria-labelledby="works-title">
    <h3 id="works-title">Commission local works</h3>
    <div class="order-row" style="--columns:${eligibleWorks.length}">${eligibleWorks.map((kind, column) => {
      const work = WORKS[kind];
      const key = `work-${kind}`;
      const built = shire.built.includes(kind);
      const building = project?.kind === kind;
      const destination = kind === 'road' ? shire.roadTo ?? (building ? project.to : null) : null;
      const terms = workTerms(state, shire, kind, destination);
      const age = built ? workAge(shire, kind, state.turn) : 0;
      const repairable = !building && age >= REPAIR_AGE;
      const cost = repairable ? repairCost(kind, state, shire.id) : work.cost;
      const roadChoices = kind === 'road' && !destination;
      const routes = roadChoices ? info.neighbors.map(to => ({ to, ...workTerms(state, shire, kind, to) })) : [];
      const unavailable = project ? 'Works slot occupied.' : cost > state.silver ? 'The treasury is short of silver.' : '';
      const reason = building || built && !repairable ? '' : unavailable ||
        (roadChoices && routes.every(route => !route.eligible) ? 'All routes already have a sponsor.'
          : kind === 'kiln' && !repairable && !terms.eligible ? 'Needs a working granary.' : '');
      const name = destination ? `Road to ${shireInfo(destination).name}` : work.name;
      const left = building ? project.completes - state.turn : 0;
      const status = building
        ? `<span class="order-progress">${project.repair ? 'Repairing' : 'Building'}<br>${seasons(left)}</span>`
        : built && !repairable ? '<span class="order-built">✓ Built</span>' : orderPrice(cost, repairable);
      const controlLabel = building ? `${name}, ${seasons(left)} left` : repairable ? `Repair ${name}, ${cost} silver`
        : built ? `${name}, built` : roadChoices ? `Choose a road destination, ${cost} silver` : `Build ${name}, ${cost} silver`;
      const description = terms.text ?? `${work.description} ${seasons(work.duration)} to build. Costs ${work.upkeep} silver in local dues each season in service.`;
      const detail = `<p>${strip(description)}</p>
        ${built && age >= REPAIR_AGE ? `<p class="muted">${shire.worn?.includes(kind) ? 'Out of service' : 'Ageing'} · ${seasons(age)} old.${cost < repairCost(kind) ? ` Includes ${shireInfo(siteOf('timber')).name}’s timber discount.` : ''}</p>` : ''}
        ${reason ? `<p class="muted">${reason}</p>` : ''}
        ${roadChoices ? `<div class="road-choices">${routes.map(({ to, eligible, effect }) =>
          button('work', '', `<strong>${shireRibbon(to)} Road to ${shireInfo(to).name}</strong>
            <small>${eligible ? strip(effect) : 'This neighbor already sponsors this route.'}</small>`, 'road-choice',
          `data-value="road" data-to="${to}" ${!eligible || unavailable ? 'disabled' : ''}`)).join('')}</div>` : ''}`;
      return shireOrder({
        key, label: work.shortName ?? WORK_LABELS[kind] ?? work.name, fullName: name, art: print(`works/${work.art ?? kind}`),
        control: button(roadChoices ? 'popover' : repairable ? 'repair' : 'work', controlLabel, status, 'order-price',
          `${roadChoices ? popoverControl(key) : `data-value="${kind}"`} ${building || built && !repairable || reason ? 'disabled' : ''}`),
        details: detail,
      }, column, eligibleWorks.length);
    }).join('')}</div>
  </section>`;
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
  const { portrait, speaker, place } = petitioner(petition);
  const byline = detail.title.includes(place) ? speaker : `${speaker} of ${place}`;
  return `<article class="dispatch">
    <h3>${strip(detail.title)}</h3>
    <div class="dispatch-speaker">
      ${portrait}
      <div class="petition-subject">${byline}</div>
      <blockquote class="petition-cause"><p>“${strip(request)}”</p></blockquote>
    </div>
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
    ${next ? button('docket', '', `${shireMiniature(next.petition.shire)}<span><small><b>Next</b> &nbsp;·&nbsp; ${strip(next.detail.subject)}</small><strong>${strip(next.detail.title)}</strong></span>${icon('chevron-right')}`,
      'next-case', `data-value="${strip(next.petition.id)}"`) : ''}
  </section>`;
}

function attention(groups) {
  const items = groups.filter(g => g.count).map(({ id, label, rows }) => {
    if (rows.length > 1) {
      return `<li>${expandable(`attention-${id}`, label, () => rows.map(({ id: shire, detail }) =>
        button('shire', '', `<strong>${shireInfo(shire).name}</strong><span>${strip(detail)}</span>`, 'attention-link',
          `data-value="${shire}" data-section="${id}"`)).join(''))}</li>`;
    }
    const glyph = { forecast: 'wheat', works: 'wrench', reeve: 'shield' }[id];
    return `<li>${button('shire', '', `${icon(glyph)}<strong>${label}</strong>${icon('chevron-right')}`,
      'attention-link', `data-value="${rows[0].id}" data-section="${id}"`)}</li>`;
  });
  const latest = state.chronicle[0];
  if (!items.length && !latest) return '';
  return `<section class="panel attention-panel" aria-labelledby="attention-title">
    <div class="panel-header"><h2 id="attention-title">${items.length ? 'Steward’s report' : 'From the chronicle'}</h2></div>
    ${items.length ? `<ul class="attention-list">${items.join('')}</ul>` :
      button('tab', '', `<span><strong>${strip(latest.title)}</strong><small>${strip(latest.detail)}</small></span>${icon('chevron-right')}`, 'chronicle-link', 'data-value="chronicle"')}
  </section>`;
}

function grainWarning(risk) {
  if (risk === 'secure') return '';
  return `<svg class="caution ${risk}" viewBox="0 0 18 18" aria-hidden="true">
    <path d="M8 2.36Q9 .6 10 2.36L17.04 15Q17.64 16.4 16.1 16.4H1.9Q.36 16.4 .96 15Z"
      stroke="currentColor" stroke-linejoin="round" stroke-width="1.4"/>
    <path class="warning-mark" d="M7.6 5.55h2.8l-.36 5.42H7.96Z"/>
    <circle class="warning-mark" cx="9" cy="13.48" r="1.27"/>
  </svg>`;
}

// Styled like the grain forecast's warning (amber outline when a shire is near its housing capacity, solid red when
// it is full) on a rounded square, with a solid arrow up to the ceiling where the grain warning has its exclamation mark.
function capacityMark(homes, capacity) {
  if (homes < capacity * 0.9) return '';
  const full = homes >= capacity;
  const label = full ? 'At capacity' : 'Near capacity';
  return `<svg class="caution capacity-mark ${full ? 'short' : 'at-risk'}" viewBox="0 0 18 18" role="img" aria-label="${label}">
    <title>${label}</title>
    <rect x="1.2" y="1.2" width="15.6" height="15.6" rx="3.2" stroke="currentColor" stroke-width="1.4"/>
    <rect class="warning-mark" x="4.6" y="4.1" width="8.8" height="2" rx="1"/>
    <path class="warning-mark" d="M9 7.1 13.1 11.2H10.25V14.1Q10.25 14.9 9.45 14.9H8.55Q7.75 14.9 7.75 14.1V11.2H4.9Z"/>
  </svg>`;
}

function commonsCell(id, name, plots, good, display = plots) {
  const key = `commons-${id}`;
  const detail = `${plots} common ${plots === 1 ? 'plot' : 'plots'} left, ${good} with good soil.`;
  return `<td class="commons"><div class="commons-anchor">
    ${button('popover', `${name}, ${plots} common plots left. Show soil quality`, display, 'commons-trigger', popoverControl(key))}
    ${popover(key, `${name} commons`, detail)}
  </div></td>`;
}

function realmLedger(forecast) {
  const { grain, homes } = gameStats(state);
  let totalCapacity = 0;
  let totalCommons = 0;
  let totalGood = 0;
  const rows = state.shires.map(shire => {
    const capacity = householdCapacity(shire);
    const commons = remainingCommons(shire);
    totalCapacity += capacity;
    totalCommons += commons;
    const good = goodCommons(shire);
    totalGood += good;
    const { risk } = forecast.shires[shire.id];
    const classes = [commons === 0 && 'strained', shire.id === mapShire && 'map-chosen'].filter(Boolean).join(' ');
    return `<tr${classes ? ` class="${classes}"` : ''}>
      <th scope="row">${button('shire', '', `${shireMiniature(shire.id)}<span>${shireInfo(shire.id).name}</span>`,
        'register-name', `data-value="${shire.id}"`)}</th>
      ${commonsCell(shire.id, shireInfo(shire.id).name, commons, good, commons === 0 ? 'Strained' : commons)}
      <td>${shire.homes}<span class="of">/${capacity}</span><span class="capacity-slot">${capacityMark(shire.homes, capacity)}</span></td>
      <td class="stock" aria-label="${shire.grain} grain on hand. ${FORECAST_LABELS[risk]} next season."><span class="grain-count">${shire.grain}${grainWarning(risk)}</span></td>
    </tr>`;
  });
  return `<table class="land-table" aria-label="Realm ledger">
    <thead><tr><th scope="col">Shire</th><th scope="col" class="commons">Commons left</th><th scope="col">Homes<span class="capacity-slot" aria-hidden="true"></span></th><th scope="col">Grain</th></tr></thead>
    <tbody>${rows.join('')}</tbody>
    <tfoot><tr><th scope="row">Realm</th>${commonsCell('realm', 'Realm', totalCommons, totalGood)}<td>${homes}<span class="of">/${totalCapacity}</span><span class="capacity-slot">${capacityMark(homes, totalCapacity)}</span></td><td>${number(grain)}</td></tr></tfoot>
  </table>`;
}

function realmCommissions() {
  const building = state.shires.filter(shire => shire.project)
    .sort((a, b) => a.project.completes - b.project.completes);
  const available = state.shires.filter(shire => !shire.project);
  const works = building.map(({ id, project }) => {
    const name = project.to ? `Road to ${shireInfo(project.to).name}` : WORKS[project.kind].name;
    return button('shire', '', `${print(`works/${WORKS[project.kind].art ?? project.kind}`)}
      <span><strong>${name}${project.repair ? ' repairs' : ''}</strong><small>${shireInfo(id).name}</small></span>
      <span class="time-left">${seasons(project.completes - state.turn)} left</span>${icon('chevron-right')}`,
      'work-entry', `data-value="${id}" data-section="works"`);
  }).join('');
  const columns = available.length === 4 ? 2 : Math.min(available.length, 3);
  const choose = () => `<div class="shire-picker" data-columns="${columns}">${available.map(({ id }) =>
    button('shire', '', `${print(`commissions/${id}`)}<strong>${shireInfo(id).name}</strong>`,
      'commission-link', `data-value="${id}" data-section="works"`)).join('')}</div>`;
  return `<section class="panel works-register" aria-label="Realm commissions">
    ${works ? `<h2>Works in progress</h2>${works}` : ''}
    ${available.length ? expandable('commission', 'Commission local works', choose) : ''}
  </section>`;
}

function referenceView() {
  return `<section class="panel reference-panel" aria-labelledby="reference-title">
    <div class="panel-header"><div class="panel-heading"><h2 id="reference-title">Contents</h2></div></div>
    <nav class="reference-index" aria-label="Reference sections">
      ${Object.entries(REFERENCE).map(([id, { title }]) => button('reference', '', title, 'text-button', `data-value="${id}"`)).join('')}
    </nav>
    ${Object.entries(REFERENCE).map(([id, { title, paragraphs }]) => `<section class="reference-section" id="reference-${id}" tabindex="-1">
      <h3>${title}</h3>${paragraphs.map(text => `<p data-rule>${strip(text)}</p>`).join('')}
      ${id === 'away' ? awayToggle() : ''}
    </section>`).join('')}
  </section>`;
}

function shireStrip() {
  return `<nav class="shire-strip" aria-label="Shires">${SHIRES.map(({ id, name }) =>
    button('shire', name, `${print(`shire-index/${id}`)}<span>${name}</span>`, 'shire-strip-button',
      `data-value="${id}"${tab === 'shire' && id === selectedShire ? ' aria-current="page"' : ''}`)).join('')}</nav>`;
}

function gameViews() {
  if (tab === 'realm') {
    const forecast = forecastSeason(state);
    const movements = tradeMovements();
    if (!watching) {
      return `<div class="realm-overview"><div class="realm-main">${realmMap(forecast, movements)}</div>
        <aside class="realm-business">
          ${courtDispatch()}
          ${attention(attentionGroups(forecast))}
          ${state.lastRoadFailure ? expandable('road-failure', `Last road failure · ${dateLabel(state.lastRoadFailure.turn)}`, `<p>${strip(state.lastRoadFailure.detail)}</p>`) : ''}
          ${state.lastRot ? expandable('grain-rot', `Last grain rot · ${dateLabel(state.lastRot.turn)}`, `<p>${strip(state.lastRot.detail)}</p>`) : ''}
        </aside></div>`;
    }
    return `<div class="realm-grid watch-grid">${realmMap(forecast, movements)}${watchActivity(movements)}</div>`;
  }
  if (tab === 'shire') return selectedShirePanel(forecastSeason(state));
  if (tab === 'council') return `<div class="council-grid">${council()}${realmCommissions()}</div>`;
  if (tab === 'chronicle') return chronicle();
  if (tab === 'reference') return referenceView();
  if (tab === 'settings') return settings();
  if (tab === 'debug') return debugMenu();
  return petitionPanel(forecastSeason(state));
}

// How this realm's reign has ended, if it has (see reignEnding). A served term whose successor is not open yet, or
// the last realm's, is carried on past its end once the player has read the report (state.extended). If the
// successor opens later (a new release), the report returns so the reign can move on.
function currentEnding() {
  const ending = reignEnding(state);
  if (ending !== 'served' || !state.extended) return ending;
  return campaign && succeed(campaign, reignReport('served')).moved ? ending : null;
}

function reignReport(ending) {
  return closingReport(state, { ...gameStats(state), ...closingFacts(state) }, REALM.id, ending);
}

// The end of a reign: the closing chronicle, over the page like the absence report and in its place. It reads the
// same closing report that the campaign keeps (campaign.closed, or campaign.depositions), so the campaign's ending
// can tell each realm again. See docs/design/realms.md.
function reignNotice() {
  const ending = currentEnding();
  if (!ending) return '';
  const report = reignReport(ending);
  const served = ending === 'served';
  const next = served && campaign ? succeed(campaign, report) : null;
  const ends = served && campaign && !next?.next;
  const action = ends ? 'The end of the reign' : served ? (next?.moved ? `Go to ${next.next.pack.name.toLowerCase()}` : 'Continue the reign') : 'Begin again';
  const outcome = served
    ? (next?.moved ? `The Crown brings ${report.carried.silver} silver and ${report.carried.legitimacy} legitimacy to ${next.next.pack.name.toLowerCase()}.`
      : next?.next ? `${next.next.pack.name} is not open yet. The reign continues here until it is.` : 'There is no realm beyond this one. The Crown’s term is complete.')
    : `${REALM.name} begins again from its opening, with what the Crown first brought to it.`;
  return `<div class="away-layer reign-layer">
    <section class="away-dialog reign-dialog" role="dialog" aria-modal="true" aria-labelledby="away-title" aria-describedby="away-details">
      ${closingChronicle(report)}
      <p class="reign-outcome">${strip(outcome)}</p>
      ${button(ends ? 'finish' : served ? 'succeed' : 'depose', '', action, 'primary away-continue')}
    </section>
  </div>`;
}

// The end of the campaign, after the last realm's term: every realm's closing report, and how the whole reign is
// remembered. The player can rule on in the last realm or begin a new campaign. See docs/design/realms.md.
function campaignNotice() {
  const verdict = campaignVerdict(campaign);
  const first = realmById(campaign.closed[0]?.realmId)?.pack;
  const last = campaign.closed.at(-1);
  const lastPack = realmById(last.realmId)?.pack ?? REALM;
  const years = campaign.closed.reduce((sum, report) => sum + Math.floor(report.turns / 4), 0);
  const realms = campaign.closed.map(report => {
    const pack = realmById(report.realmId)?.pack;
    if (!pack) return '';
    const falls = campaign.depositions.filter(fall => fall.realmId === report.realmId).length;
    const loyal = report.shires ? report.shires.filter(shire => !shire.claimant).length : null;
    const works = report.shires ? report.shires.reduce((sum, shire) => sum + shire.built.length, 0) : null;
    const hardest = report.hardest?.[0];
    const facts = [
      `${number(report.homes)} households`, `${report.legitimacy} legitimacy at the close`,
      works == null ? '' : `${works} royal ${works === 1 ? 'work' : 'works'}`,
      loyal == null ? '' : `${loyal} of ${report.shires.length} reeves loyal`,
    ].filter(Boolean);
    return `<li class="campaign-realm">
      <div class="campaign-marks">${pack.shires.map(shire => shireRibbon(shire.id)).join('')}</div>
      <p><strong>${strip(pack.name)}</strong> <span class="muted">${pack.startYear} to ${pack.startYear + Math.floor(report.turns / 4)}</span></p>
      <p>${strip(facts.join(' · '))}.</p>
      ${hardest ? `<p class="muted">Hardest season: ${SEASONS[hardest.turn % 4]}, ${pack.startYear + Math.floor(hardest.turn / 4)}${hardest.headline ? `. ${strip(hardest.headline)}` : ''}.</p>` : ''}
      ${falls ? `<p class="campaign-falls">Deposed ${falls === 1 ? 'once' : falls === 2 ? 'twice' : `${falls} times`} before the reign held.</p>` : ''}
    </li>`;
  }).join('');
  return `<div class="away-layer reign-layer">
    <section class="away-dialog reign-dialog campaign-dialog" role="dialog" aria-modal="true" aria-labelledby="away-title" aria-describedby="away-details">
      <header class="reign-header">
        <p class="reign-span">${first ? `${first.startYear} to ${lastPack.startYear + Math.floor(last.turns / 4)}` : ''} · ${years} years</p>
        <h2 id="away-title">${icon('crown')} ${strip(verdict.title)}</h2>
      </header>
      <div id="away-details">
        <p>${strip(verdict.detail)} The chronicle of the Crown closes in ${strip(lastPack.name.toLowerCase())}.</p>
        <ul class="campaign-realms">${realms}</ul>
      </div>
      ${button('rule-on', '', `Rule on in ${strip(lastPack.name.toLowerCase())}`, 'primary away-continue')}
      ${button('new-campaign', '', 'Begin a new campaign', 'text-button campaign-again')}
    </section>
  </div>`;
}

// A realm's closing report as a page of the chronicle: the reign in brief, each shire as it was left, and the
// hardest seasons. Reports kept from before the chronicle existed carry only the totals, and show only those.
function closingChronicle(report) {
  const realm = realmById(report.realmId)?.pack ?? REALM;
  const served = report.ending === 'served';
  const last = report.turns;
  const span = `${dateLabel(report.begun?.turn ?? 0)} to ${dateLabel(last)}`;
  const lead = served
    ? `${realm.name} is left with ${report.legitimacy} legitimacy, ${number(report.silver)} silver and ${number(report.homes)} households.`
    : `Legitimacy fell to nothing in ${dateLabel(last)}. ${realm.name} had ${number(report.homes)} households.`;
  const figure = (label, before, after, unit = '') => `<div><dt>${label}</dt><dd>${before == null ? '' : `<span class="reign-before">${number(before)}${unit} → </span>`}<strong>${number(after)}${unit}</strong></dd></div>`;
  const shires = (report.shires ?? []).map(shire => {
    const info = realm.shires.find(item => item.id === shire.id);
    if (!info) return '';
    const works = shire.built.map(kind => realm.works?.[kind]?.name ?? WORKS[kind]?.name ?? kind);
    const reeve = shire.claimant ? `Reeve ${info.reeve} backs the rival claimant.` : `Reeve ${info.reeve} keeps faith with the Crown.`;
    return `<li class="reign-shire${shire.claimant ? ' is-claimant' : ''}">
      ${shireRibbon(shire.id)}
      <div><p><strong>${strip(info.name)}</strong> <span class="reign-status">${strip(shire.status)}</span></p>
        <p>${number(shire.homes)} households, ${number(shire.grain)} grain in store. ${works.length ? `Built: ${strip(works.join(', '))}.` : 'No royal works.'}</p>
        <p class="muted">${strip(reeve)}</p></div>
    </li>`;
  }).join('');
  const hardest = (report.hardest ?? []).map(season => `<li><strong>${dateLabel(season.turn)}</strong>
    <span class="muted">${strip(realm.weather?.[season.weather]?.name ?? '')}</span>
    <p>${[season.headline, season.shortage ? `${number(season.shortage)} grain short across the realm` : '',
      season.change < 0 ? `−${-season.change} legitimacy` : ''].filter(Boolean).map(strip).join(' · ')}</p></li>`).join('');
  return `<header class="reign-header">
      <p class="reign-span">${strip(span)}</p>
      <h2 id="away-title">${icon('crown')} ${strip(realm.name)}: ${served ? 'the reign is complete' : 'the Crown is deposed'}</h2>
    </header>
    <div id="away-details">
      <p>${strip(lead)}${report.low && report.low.legitimacy < report.legitimacy ? ` Its lowest point was ${report.low.legitimacy} legitimacy, in ${dateLabel(report.low.turn)}.` : ''}</p>
      <dl class="reign-figures">
        ${figure('Legitimacy', report.begun?.legitimacy, report.legitimacy)}
        ${figure('Silver', report.begun?.silver, report.silver)}
        ${figure('Households', report.begun?.homes, report.homes)}
        ${figure('Grain', report.begun?.grain, report.grain)}
      </dl>
      ${shires ? `<h3>The shires</h3><ul class="reign-shires">${shires}</ul>` : ''}
      ${hardest ? `<h3>The hardest seasons</h3><ul class="reign-seasons">${hardest}</ul>` : ''}
    </div>`;
}

// Testing shortcuts, used by the debug menu and, in development builds, from the console as crownDebug.lastSeason()
// and crownDebug.lowLegitimacy().
const DEBUG_SHORTCUTS = {
  lastSeason() { state = { ...state, turn: Math.max(state.turn, REIGN.seasons - 1), extended: false }; },
  lowLegitimacy() { state = { ...state, legitimacy: 1 }; },
};
if (import.meta.env?.DEV) {
  globalThis.crownDebug = Object.fromEntries(Object.entries(DEBUG_SHORTCUTS).map(([name, run]) => [name, () => { run(); save(); render(); }]));
}

// Testing only. Moving to another realm rewrites the campaign record and reloads into it, resuming that realm's
// save if it has one. A realm that is not open yet is visited as a preview of the campaign (campaign.preview).
function debugMenu() {
  const here = campaign?.realmId ?? REALM.id;
  return `<section class="panel settings-panel debug-panel">
    <div class="panel-header"><div class="panel-heading"><h2>Debug menu</h2></div></div>
    <div class="settings-list">
      <p class="muted">For testing. Each realm keeps its own save, so you can move between them and come back.</p>
      <h3>Realm</h3>
      <p>Now in <strong>${REALM.name.toLowerCase()}</strong>, ${dateLabel(state.turn)}${PREVIEW ? ' (address preview)' : ''}.</p>
      ${REALMS.map(({ pack, open }) => `<div class="setting-row">${button('debug-realm', '', `Go to ${pack.name.toLowerCase()}${pack.id === here && !PREVIEW ? ' <small>(you are here)</small>' : open ? '' : ' <small>(not open yet)</small>'}`, 'watch-button', pack.id === here && !PREVIEW ? 'disabled' : `data-value="${pack.id}"`)}</div>`).join('')}
      <h3>Reign</h3>
      <div class="setting-row">${button('debug-shortcut', '', 'Jump to the last season of the reign', 'watch-button', 'data-value="lastSeason"')}</div>
      <div class="setting-row">${button('debug-shortcut', '', 'Set legitimacy to 1', 'watch-button', 'data-value="lowLegitimacy"')}</div>
      <p class="muted">After either, advance a season to reach the end of the reign or a deposition.${nextRealm(REALM.id) ? ` Succession from here leads to ${nextRealm(REALM.id).pack.name.toLowerCase()}${nextRealm(REALM.id).open || campaign?.preview ? '' : ', which is not open yet, so the reign will continue in place'}.` : ''}</p>
    </div>
  </section>`;
}


function saveCampaign() {
  if (!campaign || !storageAvailable) return;
  try {
    localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(campaign));
  } catch { /* the ending still shows for this session */ }
}

// Leave this page's realm: the campaign record is saved and the page reloads into whatever it now names.
function reloadInto(record, dropKeys = []) {
  leaving = true;
  try {
    localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(record));
    for (const key of dropKeys) localStorage.removeItem(key);
  } catch { /* the reload below still starts the realm afresh */ }
  // Leave any preview address (?realm=) and the debug hash, so the campaign record decides the realm.
  location.assign(location.pathname);
}

// What happened while the player was away, as a popup over the page: closed by its button, Escape, or a tap
// outside it.
function absenceNotice() {
  if (!notice) return '';
  return `<div class="away-layer">
    <button type="button" class="away-backdrop" data-action="dismiss" tabindex="-1" aria-hidden="true"></button>
    <section class="away-dialog" role="dialog" aria-modal="true" aria-labelledby="away-title" aria-describedby="away-details">
      <h2 id="away-title">${icon('clock-3')} ${strip(notice.headline)}</h2>
      ${notice.details.length ? `<ul id="away-details">${notice.details.map((detail) => `<li>${strip(detail)}</li>`).join('')}</ul>` : ''}
      ${button('dismiss', '', 'Continue', 'primary away-continue')}
    </section>
  </div>`;
}

function awayToggle() {
  return button('away', 'Away work', `Away work <strong>${state.awayEnabled ? 'On' : 'Off'}</strong>`, 'away-toggle',
    `aria-pressed="${Boolean(state.awayEnabled)}"`);
}

function settings() {
  return `<section class="panel settings-panel">
    <div class="panel-header"><div class="panel-heading"><h2>Game preferences</h2></div></div>
    <div class="settings-list">
      <div class="setting-row">${awayToggle()}</div>
      <div class="setting-row">${button('sound', 'Court sounds', `Court sounds <strong>${soundEnabled() ? 'On' : 'Off'}</strong>`, 'away-toggle', `aria-pressed="${soundEnabled()}"`)}</div>
      <div class="setting-row">${button('watch', '', `${icon('eye')} Watch the realm`, 'watch-button')}</div>
      <div class="setting-row">${button('new-game', '', 'New Game', 'watch-button')}</div>
      ${campaign?.finished ? `<div class="setting-row">${button('new-campaign', '', 'Begin a new campaign', 'watch-button')}</div>
      <p class="muted">The Crown’s term is complete. A new campaign starts again in the vale.</p>` : ''}
      <div class="setting-row">${button('tab', '', 'Debug menu', 'watch-button', 'data-value="debug"')}</div>
      <p class="save-indicator"><i></i>${storageAvailable ? 'Saved on this device' : 'This session only'}</p>
    </div>
  </section>`;
}

const focusKey = control => control && [control.tagName, ...['action', 'value', 'petition', 'to', 'section']
  .map(key => control.dataset[key]), control.classList.contains('order-price'), control.classList.contains('register-name')].join('|');

function render() {
  const focused = focusKey(document.activeElement?.closest('[data-action]'));
  const previousStrip = app.querySelector('.shire-strip');
  const stripScroll = previousStrip?.scrollLeft ?? 0;
  const oldEnvironment = app.querySelector('.map-environment');
  app.innerHTML = `${header()}
    <main id="main">
      ${masthead()}
      ${tab === 'petitions' || tab === 'council' ? '' : shireStrip()}
      ${held?.turn === state.turn && attendedTurn < state.turn ? `<p class="absence-notice" role="status">The calendar stopped at the close of ${dateLabel(state.turn)}: nobody has attended court this season, and closing it now would cost ${held.loss} legitimacy. Answer the petitions waiting, or resume to let the season close.</p>` : ''}
      ${state.legitimacy < REIGN.warnBelow ? `<p class="absence-notice" role="alert">Legitimacy is ${state.legitimacy}. If a season ends with none, the Crown is deposed and ${REALM.name.toLowerCase()} begins again.</p>` : ''}
      ${saveReadFailed ? '<p class="absence-notice" role="alert">Your previous save could not be loaded. It is still stored on this device. This new realm is for this session only.</p>' : ''}
      ${gameViews()}
    </main>
    ${campaign?.finished && !state.extended ? campaignNotice() : currentEnding() ? reignNotice() : absenceNotice()}`;
  // Preserve a narrow screen's scroll position across seasons. Reveal a newly opened shire
  // even when the player reached it from a link elsewhere on the page.
  const stripNav = app.querySelector('.shire-strip');
  const current = stripNav?.querySelector('[aria-current]');
  if (current && current.dataset.value !== previousStrip?.querySelector('[aria-current]')?.dataset.value) {
    const left = current.offsetLeft;
    stripNav.scrollLeft = Math.min(left, Math.max(stripScroll, left + current.offsetWidth - stripNav.clientWidth));
  } else if (stripNav && stripScroll) {
    stripNav.scrollLeft = stripScroll;
  }
  // While the away report is open, the rest of the page is out of reach, and focus starts on its button.
  const report = app.querySelector('.away-layer');
  for (const part of app.children) if (part !== report) part.inert = Boolean(report);
  if (report && !report.contains(document.activeElement)) report.querySelector('.away-continue')?.focus({ preventScroll: true });
  observeArrows();
  if (activePopover && !document.getElementById(`popover-${activePopover}`)) activePopover = undefined;
  const newEnvironment = app.querySelector('.map-environment');
  if (oldEnvironment && newEnvironment && oldEnvironment.dataset.turn === newEnvironment.dataset.turn
    && oldEnvironment.dataset.weather === newEnvironment.dataset.weather) newEnvironment.replaceWith(oldEnvironment);
  const restoreFocus = key => [...app.querySelectorAll('[data-action]')].find(control => focusKey(control) === key)
    ?.focus({ preventScroll: true });
  if (returnPosition) {
    window.scrollTo(0, returnPosition.scroll);
    restoreFocus(returnPosition.focus);
    returnPosition = undefined;
  } else if (panelFocus) {
    const panel = panelFocus === 'docket-title' && !document.getElementById(panelFocus)?.getClientRects().length
      ? app.querySelector('.docket-label') : document.getElementById(panelFocus);
    panel?.focus({ preventScroll: true });
    if (panelFocus === 'shire-heading' || panelFocus === 'hearing' || panelFocus === 'docket-title') window.scrollTo(0, 0);
    else panel?.scrollIntoView({ block: 'start' });
    panelFocus = '';
  } else if (focused) {
    restoreFocus(focused);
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
    while (state.elapsed >= SEASON_MS && !currentEnding()) {
      const next = advanceSeason({ ...state, elapsed: state.elapsed - SEASON_MS });
      const loss = unattendedLoss(state, next, attendedTurn);
      if (loss) {
        held = { turn: state.turn, loss };
        state = { ...state, elapsed: SEASON_MS, resumeSpeed: state.speed, speed: 0 };
        break;
      }
      state = next;
    }
    if (currentEnding()) state = { ...state, elapsed: 0, resumeSpeed: state.speed || state.resumeSpeed, speed: 0 };
    save(now);
    render();
  } else {
    if (now - previousSave >= 2000) save(now);
    progress();
  }
}

function changeTab(destination, opener) {
  if (watching) {
    watching = false;
    syncWatchLock();
  }
  if (destination !== tab) {
    if (opener && SUBVIEWS.has(destination)) {
      returnViews.set(destination, { tab, scroll: window.scrollY, focus: focusKey(opener) });
    }
    if (opener && !SUBVIEWS.has(destination)) returnViews.clear();
    tab = destination;
    activePopover = undefined;
    window.scrollTo(0, 0);
  }
}

function dismissPopover(restoreFocus = false) {
  if (!activePopover) return;
  const id = `popover-${activePopover}`;
  document.getElementById(id).hidden = true;
  const controls = app.querySelectorAll(`[aria-controls="${id}"]`);
  for (const control of controls) control.setAttribute('aria-expanded', 'false');
  if (restoreFocus) {
    const focused = [...controls].find(control => focusKey(control) === popoverOpener);
    (focused?.disabled ? controls[0] : focused ?? controls[0])?.focus();
  }
  activePopover = undefined;
}

let popoverOpener;
document.addEventListener('click', event => {
  if (!event.target.closest('.popover, [data-action="popover"]')) dismissPopover();
}, true);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && notice && !activePopover) {
    event.preventDefault();
    notice = null;
    render();
    return;
  }
  if (event.key === 'Escape' && activePopover) {
    event.preventDefault();
    dismissPopover(true);
  }
});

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

// Only the native click places an order. Keep the feedback visible on touch
// screens even when the browser clears :active during a long press.
let heldOrder;
function releaseOrder() {
  heldOrder?.classList.remove('is-held');
  heldOrder = null;
}
app.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0) return;
  releaseOrder();
  heldOrder = event.target.closest('.shire-orders button:enabled, .petition-panel .directive:enabled, .council-grid button:enabled');
  heldOrder?.classList.add('is-held');
});
window.addEventListener('pointermove', event => {
  if (!heldOrder || !event.isPrimary) return;
  if (!(event.buttons & 1)) return releaseOrder();
  const inside = heldOrder.contains(document.elementFromPoint(event.clientX, event.clientY));
  heldOrder.classList.toggle('is-held', inside);
});
for (const type of ['pointerup', 'pointercancel']) {
  window.addEventListener(type, event => { if (event.isPrimary) releaseOrder(); });
}
window.addEventListener('blur', releaseOrder);
window.addEventListener('pointerout', event => {
  if (event.isPrimary && !event.relatedTarget) releaseOrder();
});

let receiptTimer;
app.addEventListener('click', (event) => {
  const target = event.target.closest('button[data-action]');
  if (!target || target.disabled) return;
  step(Date.now());
  attendedTurn = state.turn;
  const { action, value, petition } = target.dataset;
  const order = { action, value, petition, shire: target.dataset.shire ?? selectedShire, to: target.dataset.to };
  const before = state;
  let message = '';
  let receiptLabel = '';
  switch (action) {
    case 'new-game': {
      if (!window.confirm('Start a new game? This will replace your current realm and its saved progress.')) return;
      state = { ...freshRealm(), awayEnabled: state.awayEnabled };
      attendedTurn = state.turn;
      held = null;
      previousFrame = state.savedAt;
      storageAvailable = true;
      saveReadFailed = false;
      journal = null;
      updateReceipts();
      notice = null;
      selectedShire = REALM.opening.selected;
      mapShire = selectedShire;
      selectedPetition = undefined;
      expanded.clear();
      changeTab('realm', target);
      message = 'A new realm has begun.';
      break;
    }
    case 'tab':
      if (target.classList.contains('wordmark')) {
        const now = Date.now();
        wordmarkTaps = [...wordmarkTaps.filter(time => now - time < 2000), now];
        if (wordmarkTaps.length >= 5) {
          wordmarkTaps = [];
          changeTab('debug', target);
          break;
        }
      }
      changeTab(value, target);
      break;
    case 'debug-realm': {
      const realm = realmById(value);
      if (!realm) return;
      return reloadInto({ ...(campaign ?? newCampaign()), realmId: value, preview: !realm.open });
    }
    case 'debug-shortcut':
      DEBUG_SHORTCUTS[value]?.();
      message = value === 'lastSeason' ? 'Moved to the last season of the reign.' : 'Legitimacy set to 1.';
      break;
    case 'watch':
      if (!watching) changeTab('realm', target);
      watching = !watching;
      syncWatchLock();
      window.scrollTo(0, 0);
      break;
    case 'map-shire':
      // On the map a shire is only picked out: its routes are drawn and its ledger row marked.
      mapShire = mapShire === value ? null : value;
      if (mapShire) selectedShire = mapShire;
      message = mapShire ? `${shireInfo(value).name} shown on the map.` : `${shireInfo(value).name} deselected.`;
      break;
    case 'shire':
      mapShire = value;
      selectedShire = value;
      changeTab('shire', target);
      panelFocus = target.dataset.section || 'shire-heading';
      message = `${shireInfo(value).name} selected.`;
      break;
    case 'case-list':
      changeTab('petitions');
      expanded.set('docket', true);
      panelFocus = 'docket-title';
      break;
    case 'docket':
      changeTab('petitions');
      expanded.set('docket', false);
      selectedPetition = value;
      panelFocus = 'hearing';
      break;
    case 'petition':
      expanded.set('docket', false);
      selectedPetition = value;
      panelFocus = 'hearing';
      break;
    case 'reference':
      changeTab('reference', target);
      if (value) panelFocus = `reference-${value}`;
      break;
    case 'return':
      returnPosition = returnViews.get(tab);
      returnViews.delete(tab);
      changeTab(returnPosition?.tab ?? 'realm');
      break;
    case 'popover': {
      if (activePopover === value) {
        dismissPopover();
      } else {
        activePopover = value;
        popoverOpener = focusKey(target);
        render();
        document.getElementById(`popover-${value}`)?.scrollIntoView({ block: 'nearest' });
      }
      return;
    }
    case 'expand':
      expanded.set(value, target.getAttribute('aria-expanded') !== 'true');
      render();
      if ((value === 'commission' || value.startsWith('outlook-')) && expanded.get(value)) {
        document.getElementById(`body-${value}`)?.parentElement.scrollIntoView({ block: 'nearest' });
      }
      return;
    case 'dismiss': notice = null; break;
    case 'succeed': {
      const outcome = campaign && succeed(campaign, reignReport('served'));
      // A realm is entered fresh on succession, even if a debug visit left a save there.
      if (outcome?.moved) return reloadInto(outcome.campaign, [outcome.next.pack.saveKey]);
      // No open realm follows (or this is a preview): the reign carries on here.
      state.extended = true;
      notice = null;
      message = 'The reign continues.';
      break;
    }
    case 'finish':
      campaign = finish(campaign, reignReport('served'));
      saveCampaign();
      break;
    case 'rule-on':
      // The campaign stays finished; the last realm's reign carries on as an extended reign.
      state.extended = true;
      message = 'The reign continues.';
      break;
    case 'new-campaign':
      if (!window.confirm('Begin a new campaign? Every realm starts again from the vale, and the record of this reign is cleared.')) return;
      return reloadInto(newCampaign(), REALMS.map(({ pack }) => pack.saveKey));
    case 'depose':
      if (campaign) return reloadInto(depose(campaign, reignReport('deposed')), [STORAGE_KEY]);
      state = freshRealm();
      journal = null;
      attendedTurn = state.turn;
      held = null;
      updateReceipts();
      message = `${REALM.name} begins again.`;
      break;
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
    case 'terms':
      setFullTerms(!fullTerms());
      message = fullTerms() ? 'Showing the full terms of each ruling.' : 'Showing brief terms.';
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
      if (currentEnding()) return;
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
        expanded.set('docket', false);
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
        activePopover = undefined;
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
  if ((action === 'work' || action === 'repair') && state !== before) expanded.set('commission', false);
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

window.addEventListener('hashchange', () => {
  if (location.hash !== '#debug') return;
  changeTab('debug');
  render();
});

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
window.setInterval(() => {
  // A season redraw replaces the button under the finger. The next step
  // accounts for all elapsed time when the press ends.
  if (!heldOrder?.isConnected) step(Date.now());
}, 200);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
    // The game continues to work with its local save if offline installation fails.
  });
}
