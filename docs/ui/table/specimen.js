import {
  SHIRES,
  SEASONS,
  SEASON_MS,
  WORKS,
  POLICIES,
  REPAIR_AGE,
  advanceSeason,
  claimantRequest,
  commission,
  dateLabel,
  petitionDetails,
  petitionMemory,
  repair,
  repairCost,
  rule,
  setPolicy,
  shireInfo,
  shireRoutes,
  shireStatus,
  weatherName,
  workAge,
  workTerms,
} from '../../../src/realm.js';
import { forecastSeason } from '../../../src/observatory.js';
import { chronicleEntries, reeveRecord } from '../../../src/records.js';
import {
  attentionGroups,
  docketEntries,
  FORECAST_LABELS,
  range,
  rulingForecast,
  seasons,
} from '../../../src/court-presentation.js';
import { REFERENCE } from '../../../src/reference.js';
import { icon } from '../../../src/icons.js';
import opening from '../saves/new.json';
import troubled from '../saves/mid.json';
import stewarded from '../saves/stewarded.json';

const fixture = new URLSearchParams(location.search).get('save');
let state = structuredClone({ new: opening, mid: troubled, stewarded }[fixture] ?? stewarded);
let speed = 0;
let resumeSpeed = 1;
let elapsed = 0;
let lastTick = performance.now();
let selected = 'reedmere';
let hearingId = state.petitions.find((p) => p.other)?.id ?? state.petitions[0]?.id;
let work = 'granary';
let roadTo;
let workOpen = true;
let showOlder = false;
let page = 0;
let leaf = 0;
let section = 'legitimacy';
let place = 'realm';
let attentionKind = '';
let sounds = false;
let audio;
let boardForecast = forecastSeason(state);
let groups = attentionGroups(state, boardForecast);
const places = [
  ['realm', 'Realm', 'layers'],
  ['petitions', 'Petitions', 'scroll-text'],
  ['council', 'Council', 'landmark'],
  ['chronicle', 'Chronicle', 'book-open'],
];
const colors = {
  highfell: '14deg',
  greenholt: '93deg',
  kingsbridge: '314deg',
  barleywick: '38deg',
  reedmere: '151deg',
  thornabbey: '245deg',
};
const glyph = { mild: 'sun', dry: 'sun', rain: 'cloud-rain', flood: 'waves', frost: 'snowflake' };
const safe = (text) =>
  String(text).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const obj = (id) => document.getElementById(id);
const img = (name, cls = '', eager = false) =>
  `<img class="plate ${cls}" src="./assets/${name}.webp" alt="" decoding="async" loading="${eager ? 'eager' : 'lazy'}">`;
const btn = (action, value, text, attrs = '') =>
  `<button type="button" data-act="${action}" data-val="${safe(value)}" ${attrs}>${text}</button>`;
const currentShire = () => state.shires.find((s) => s.id === selected);
const stamp = (id, cls = '') => `<span class="stamp ${cls}" aria-hidden="true">${icon(id)}</span>`;
const wax = (id) => `<span class="wax" style="--wax:${colors[id]}">${stamp(shireInfo(id).icon)}</span>`;
const date = (turn) => `<span class="date">${dateLabel(turn)}</span>`;
const lastRuling = state.chronicle.find((entry) => entry.type === 'ruling');
let receipt = lastRuling && {
  ...lastRuling,
  subject: lastRuling.shire ? shireInfo(lastRuling.shire).name : 'The Crown',
};
const cache = new Map();
function put(id, html) {
  if (cache.get(id) === html) return;
  obj(id).innerHTML = html;
  cache.set(id, html);
}
function seasonControl() {
  const index = state.turn % 4;
  return `<div class="season-face">${img('wheel', 'dial', true)}<span class="pointer" style="--angle:${index * 90}deg" aria-hidden="true"></span>
    </div>
    <div class="calendar-control"><h2>${SEASONS[index]}</h2><p>${1284 + Math.floor(state.turn / 4)}</p>
    <div class="speeds">${[1, 4, 10].map((n) => btn('speed', n, `${n}×`, `aria-pressed="${speed === n}" aria-label="Live speed ${n}×"`)).join('')}</div></div>
    <div class="escapement">${btn('pause', '', stamp(speed ? 'pause' : 'play'), `aria-label="${speed ? 'Pause seasons' : 'Resume seasons'}"`)}
    ${btn('step', '', stamp('skip-forward'), 'aria-label="Advance one season"')}</div>`;
}
function exchequer() {
  const digits = [...String(state.silver).padStart(3, '0')].map(Number);
  // Two files reckon each denomination: a five and up to four units.
  const counters = digits.flatMap((digit, index) => {
    const file = index * 2;
    const marks = Array.from({ length: digit % 5 }, (_, row) => [file + 1, 3 - row]);
    if (digit >= 5) marks.push([file, 3]);
    return marks.map(([column, row]) => `<i style="grid-column:${column + 1};grid-row:${row + 1}"></i>`);
  });
  return `<div class="treasury"><div><span class="inscription">Crown silver</span><strong>${state.silver}</strong></div>
    <div class="counting-cloth" aria-label="${state.silver} silver in counting columns">${img('chequer', '', true)}
    <div class="count-columns" style="--files:${digits.length * 2}">${counters.join('')}</div></div></div>
    <div class="legitimacy"><span class="inscription">Legitimacy</span><strong>${state.legitimacy}<small>/100</small></strong>
      <div class="scale"><i class="scale-counter" style="left:${state.legitimacy}%"></i>${[40, 80, 90].map((n) => `<span style="left:${n}%">${n}</span>`).join('')}</div>
    </div>`;
}
function steward() {
  return `<div class="steward-note vellum"><h2>${stamp('scroll-text')} Needs attention</h2>
    ${
      groups
        .filter((g) => g.count)
        .map((g) => btn('attention', g.id, `${safe(g.label)}<b aria-hidden="true">›</b>`))
        .join('') || '<p>Nothing needs attention this season.</p>'
    }</div>`;
}
function cords() {
  const strokes = [];
  for (const from of SHIRES) {
    for (const route of shireRoutes(state, from.id)) {
      if (route.id < from.id) continue;
      const to = shireInfo(route.id);
      const a = state.shires.find((s) => s.id === from.id),
        b = state.shires.find((s) => s.id === to.id);
      const charges = (s, neighbor) =>
        (s.tollFranchiseUntil ?? -1) >= state.turn + 1
          ? (s.roadAllowances?.[neighbor.id] ?? 0) < 5
          : s.toll > 0;
      const x = (from.x + to.x) / 2,
        y = (from.y + to.y) / 2 + 2;
      const d = `M${from.x} ${from.y} Q${x} ${y + 2} ${to.x} ${to.y}`;
      strokes.push(
        `<path d="${d}" class="cord-under" stroke-width="${2.2 + route.trust * 0.65}"/><path d="${d}" class="cord" stroke-width="${1 + route.trust * 0.65}" ${route.embargo ? 'stroke-dasharray="3 3"' : ''}/>`,
      );
      if (charges(a, b) || charges(b, a))
        strokes.push(`<path class="knot" d="M${x - 1} ${y - 1.3}l2 2.6m0 -2.6l-2 2.6"/>`);
    }
  }
  return `<svg viewBox="0 0 100 100" preserveAspectRatio="none" class="cords" aria-hidden="true">${strokes.join('')}</svg>`;
}
function piece(s, large = false) {
  const strained = shireStatus(s) === 'Strained';
  return `<span class="piece ${large ? 'lifted' : ''} ${s.claimant ? 'on-edge' : ''} ${strained ? 'strained' : ''}">${large ? img('counter') : ''}${stamp(shireInfo(s.id).icon)}</span>`;
}
function board() {
  const affected = groups.find((g) => g.id === attentionKind);
  return `<div class="board-heading"><h2>The Six Shires</h2></div>
    <div class="map-binding"><div class="map-painting"><span class="weather-tile">${stamp(glyph[state.weather])} ${weatherName(state.weather)}</span>${cords()}${state.shires
      .map((s) => {
        const info = shireInfo(s.id);
        const flag =
          boardForecast.shires[s.id].risk !== 'secure' ||
          state.petitions.some((p) => p.shire === s.id || p.other === s.id) ||
          groups.some((g) => g.rows?.some((r) => r.id === s.id));
        const sacks = Math.floor(s.grain / 10);
        return btn(
          'shire',
          s.id,
          `${piece(s)}<span class="place-name">${info.name}</span>
        <span class="stock" data-stock="${s.id}"><span aria-hidden="true">${'<i></i>'.repeat(sacks)}</span>${s.grain}</span>${flag ? '<span class="flag" aria-hidden="true">!</span>' : ''}`,
          `class="map-piece" style="--x:${info.x}%;--y:${info.y}%" aria-label="${info.name}, ${shireStatus(s)}, ${s.grain} grain${s.claimant ? ', backs the claimant' : ''}"`,
        );
      })
      .join('')}</div></div>
    <p class="board-key">${stamp('wheat')} 1 sack = 10 grain <span>·</span> ${stamp('route')} Roads by trust <span>·</span> × Toll</p>
    ${affected?.rows ? `<div class="vellum concern"><h3>${safe(affected.label)}</h3>${affected.rows.map((r) => btn('shire', r.id, `<b>${shireInfo(r.id).name}</b> · ${safe(r.detail)}`)).join('')}</div>` : ''}`;
}
function petitionDocket(docket) {
  return `<h3>The Docket</h3><div class="letters">${
    docket
      .map(({ petition: p, detail, remaining }) =>
        btn(
          'letter',
          p.id,
          `${img('folded')}<span class="letter-label"><strong>${safe(detail.title)}</strong><small>Rule within ${seasons(remaining)}</small></span>${wax(p.shire)}`,
          `class="folded-letter" aria-pressed="${p.id === hearingId}"`,
        ),
      )
      .join('') || '<p>The court is quiet</p>'
  }</div>`;
}
function hearing(entry) {
  if (!entry) return '';
  const { petition: p, detail, remaining, consequence, enforcement } = entry;
  const parties = [p.shire, p.other].filter(Boolean);
  const account = (id, words) =>
    `<div class="letter-page vellum">${wax(id)}<h4>${p.kind === 'appeal' ? 'Traders' : 'Reeve ' + shireInfo(id).reeve}</h4><p>${safe(words)}</p></div>`;
  return `<article class="opened"><div class="table-title"><span class="inscription">${shireInfo(p.shire).name} · ${safe(detail.subject)}</span><h3>${safe(detail.title)}</h3></div>
    <div class="accounts ${p.other ? 'two' : ''}">${account(p.shire, p.cause)}${p.other ? account(p.other, p.reply ?? '') : ''}</div>
    <div class="docket-slip vellum"><strong>Rule within ${seasons(remaining)}</strong><p>Without a ruling · ${safe(consequence)}</p><p>Filed ${date(p.opened)}</p>
    ${parties
      .map((id) => {
        const words = petitionMemory(
          p,
          state.shires.find((shire) => shire.id === id),
        );
        return words
          ? `<p><b>At the hearing, ${shireInfo(id).reeve} of ${shireInfo(id).name}</b> “${safe(words)}”</p>`
          : '';
      })
      .join('')}
    ${parties.map((id) => btn('shire', id, `View ${shireInfo(id).name} ›`)).join('')}</div>
    <h4>Issue a ruling</h4><p>Next season forecast · ${date(boardForecast.turn)}</p>
    <div class="decisions">${detail.options
      .map((o) =>
        btn(
          'rule',
          o.id,
          `<strong>${safe(o.name)}</strong><span>${safe(o.text)}</span>
      ${enforcement && ['claimant', 'settle'].includes(o.id) ? `<span>${safe(enforcement)}</span>` : ''}${rulingForecast(state, p, o, boardForecast)}${o.cost ? `<b>${o.cost} silver</b>` : ''}`,
          `class="decree vellum" ${o.disabled || (o.cost ?? 0) > state.silver ? 'disabled' : ''}`,
        ),
      )
      .join('')}</div></article>`;
}
function completed() {
  if (!receipt) return '';
  return `<article class="sealed vellum">${img('royal-wax', 'seal-print')}<div><span class="inscription">${dateLabel(receipt.turn)} · ${safe(receipt.subject)}</span><h3>${safe(receipt.title)}</h3><p>${safe(receipt.detail)}</p></div></article>`;
}
function localLedger() {
  const s = currentShire(),
    info = shireInfo(s.id),
    forecast = boardForecast.shires[s.id];
  const record = reeveRecord(state, s);
  return `<div class="local-title">${piece(s, true)}<div><span class="inscription">${safe(info.terrain)}</span><h2>${info.name}</h2><p>${shireStatus(s)}</p></div></div>
  <div class="local-ledger vellum"><dl>${[
    ['Grain on hand', s.grain],
    ['Households', s.homes],
    ['Contentment', s.contentment],
  ]
    .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`)
    .join('')}</dl>
    <h3>Next season forecast · ${date(boardForecast.turn)}</h3><p>${FORECAST_LABELS[forecast.risk]}</p>
    <dl>${[
      ['Harvest', range(forecast.harvest)],
      ['Trade in', range(forecast.imports)],
      ['Needed', forecast.need],
    ]
      .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`)
      .join('')}</dl></div>
  <article class="bound-roll vellum"><h3>Reeve ${info.reeve}’s record</h3>
    ${s.claimant ? `<p>Backs the rival claimant · ${safe(claimantRequest(state, s))}</p>` : ''}
    ${
      record
        .slice(0, showOlder ? undefined : 3)
        .map((e) => `<p><b>${dateLabel(e.turn)}</b> · ${safe(e.detail)}</p>`)
        .join('') || '<p>No events recorded yet.</p>'
    }
    ${record.length > 3 ? btn('older', '', showOlder ? 'Hide earlier entries' : `Earlier entries (${record.length - 3})`, `aria-expanded="${showOlder}"`) : ''}
  </article>`;
}
function charter() {
  return `<article class="policy-charter vellum"><span class="inscription">Applies to all six shires</span><h3>Standing Policy</h3>
    ${Object.entries(POLICIES)
      .map(
        ([id, p]) => `<div class="policy-row"><div><strong>${p.name}</strong><p>${p.description}</p></div>
    ${btn('policy', id, id === state.policy ? `${stamp('crown')} In force` : id === state.nextPolicy ? 'Next season' : 'Set policy', id === state.nextPolicy ? 'disabled' : '')}</div>`,
      )
      .join('')}</article>`;
}
function orderSite(kind) {
  const w = WORKS[kind];
  const id = w.sites && !w.sites.includes(selected) ? w.sites[0] : selected;
  return state.shires.find((s) => s.id === id);
}
function orders() {
  const s = orderSite(work),
    def = WORKS[work],
    info = shireInfo(s.id);
  const to =
    work === 'road'
      ? (s.roadTo ?? s.project?.to ?? (info.neighbors.includes(roadTo) ? roadTo : info.neighbors[0]))
      : undefined;
  const terms = workTerms(state, s, work, to);
  const built = s.built.includes(work);
  const repairable = built && workAge(s, work, state.turn) >= REPAIR_AGE;
  const cost = repairable ? repairCost(work, state, s.id) : def.cost;
  const reason = s.project
    ? 'Works slot occupied.'
    : built && !repairable
      ? 'Already built.'
      : !terms.eligible
        ? terms.effect || 'Work unavailable.'
        : state.silver < cost
          ? 'The treasury is short of silver.'
          : '';
  const current = state.shires.filter((shire) => shire.project);
  return `<h3>Realm Commissions</h3><p class="commissions">${current.length ? current.map((shire) => btn('shire', shire.id, `${shireInfo(shire.id).name} · ${WORKS[shire.project.kind].name}`)).join('') : 'No works under commission.'}</p><div class="work-list">${Object.entries(
    WORKS,
  )
    .map(([id, w]) =>
      btn('plan', id, `${stamp(w.icon)} ${w.name}`, `aria-expanded="${id === work && workOpen}"`),
    )
    .join('')}</div>
    ${
      workOpen
        ? `<article class="work-order vellum">${img(work, 'plan-plate')}<div><span class="inscription">${info.name}</span><h3>${def.name}</h3>
    <p>${safe(terms.text ?? def.description)}</p>${reason ? `<p>${safe(reason)}</p>` : ''}
    ${work === 'road' && !built && !s.project ? `<div class="road-sites">${info.neighbors.map((id) => btn('road', id, shireInfo(id).name, `aria-pressed="${id === to}"`)).join('')}</div>` : ''}
    ${btn('build', to ?? work, repairable ? `Repair · ${cost} silver` : `Build · ${cost} silver`, reason ? 'disabled' : '')}</div></article>`
        : ''
    }`;
}
function chronicleBook() {
  const bySeason = new Map([[state.turn, []]]);
  for (const entry of chronicleEntries(state)) {
    if (!bySeason.has(entry.turn)) bySeason.set(entry.turn, []);
    bySeason.get(entry.turn).push(entry);
  }
  const turns = [...bySeason.keys()].sort((a, b) => b - a);
  page = Math.max(0, Math.min(page, turns.length - 1));
  const turn = turns[page],
    entries = bySeason.get(turn);
  leaf = Math.max(0, Math.min(leaf, entries.length - 1));
  const e = entries[leaf];
  return `<article class="book-opening"><header class="verso"><span class="inscription">${date(turn)}</span>
    ${e ? `<h3>${safe(e.title)}</h3>` : ''}</header><div class="book-leaf"><p>${e ? safe(e.detail) : 'No events recorded yet.'}</p></div></article>
    ${
      entries.length > 1
        ? `<div class="leaf-controls">
    ${btn('leaf', 'prev', '‹', 'aria-label="Previous entry" ' + (leaf === 0 ? 'disabled' : ''))}
    <span>Entry ${leaf + 1} of ${entries.length}</span>${btn('leaf', 'next', '›', 'aria-label="Next entry" ' + (leaf === entries.length - 1 ? 'disabled' : ''))}</div>`
        : ''
    }
    <div class="page-controls">${btn('page', 'older', '‹ Earlier season', page === turns.length - 1 ? 'disabled' : '')}
    ${btn('page', 'newer', 'Later season ›', page === 0 ? 'disabled' : '')}</div>`;
}
function customBook() {
  const ruleSection = REFERENCE[section];
  return `<div class="rule-tabs">${Object.entries(REFERENCE)
    .map(([id, r]) => btn('custom', id, r.title, `aria-pressed="${section === id}"`))
    .join('')}</div>
    <article class="custom-leaf vellum"><h3>${ruleSection.title}</h3>${ruleSection.paragraphs.map((p) => `<p>${safe(p)}</p>`).join('')}${section === 'away' ? awayControl() : ''}</article>`;
}
function awayControl() {
  return btn(
    'away',
    '',
    `Away work · ${state.awayEnabled ? 'On' : 'Off'}`,
    `aria-pressed="${state.awayEnabled}"`,
  );
}
function settings() {
  return `<article class="slate"><h2>Settings</h2>${awayControl()}${btn('sound', '', `Sound · ${sounds ? 'On' : 'Off'}`, `aria-pressed="${sounds}"`)}</article>`;
}
function navigate(id) {
  const nav = places.find(([key]) => key === id);
  if (nav) setPlace(id);
  obj(id)?.scrollIntoView({ block: 'start', behavior: 'instant' });
}
function setPlace(id) {
  place = id;
  put(
    'edge',
    places
      .map(
        ([key, name, sign]) =>
          `<a class="ribbon" href="#${key}" data-place="${key}" ${place === key ? 'aria-current="page"' : ''}>${stamp(sign)}<span>${name}</span></a>`,
      )
      .join(''),
  );
}
function render() {
  const active = document.activeElement?.closest('[data-act]');
  const docket = docketEntries(state);
  const entry = docket.find((d) => d.petition.id === hearingId) ?? docket[0];
  hearingId = entry?.petition.id;
  put('season', seasonControl());
  put('exchequer', exchequer());
  put('steward', steward());
  put('board', board());
  put('docket', petitionDocket(docket));
  put('hearing', hearing(entry));
  put('decrees', completed());
  put('local', localLedger());
  put('charter', charter());
  put('orders', orders());
  put('chronicle-book', chronicleBook());
  put('custom-book', customBook());
  put('settings', settings());
  if (active && !active.isConnected) {
    document
      .querySelector(
        `[data-act="${CSS.escape(active.dataset.act)}"][data-val="${CSS.escape(active.dataset.val)}"]`,
      )
      ?.focus({ preventScroll: true });
  }
}
function animate(el, kind, frames, ms) {
  if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  el.dataset.motion = kind;
  return el.animate(frames, { duration: speed >= 4 ? 150 : ms, easing: 'ease-out' });
}
function sound(kind) {
  if (!sounds || !audio) return;
  const ctx = audio,
    duration = kind === 'page' ? 0.19 : 0.12;
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * duration), ctx.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++)
    samples[i] = (Math.random() * 2 - 1) * Math.exp((-6 * i) / samples.length);
  const src = ctx.createBufferSource(),
    filter = ctx.createBiquadFilter(),
    gain = ctx.createGain();
  src.buffer = buffer;
  filter.type = 'lowpass';
  filter.frequency.value = { seal: 480, counters: 1350, paper: 1900, page: 1100 }[kind];
  gain.gain.value = 0.11;
  src.connect(filter).connect(gain).connect(ctx.destination);
  src.start();
  const tap = ctx.createOscillator(),
    amp = ctx.createGain();
  tap.frequency.value = kind === 'counters' ? 180 : 75;
  amp.gain.setValueAtTime(0.045, ctx.currentTime);
  amp.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.055);
  tap.connect(amp).connect(ctx.destination);
  tap.start();
  tap.stop(ctx.currentTime + 0.06);
}
function update(next) {
  const prev = state;
  state = next;
  boardForecast = forecastSeason(next);
  groups = attentionGroups(next, boardForecast);
  if (prev.turn !== next.turn) {
    page = 0;
    leaf = 0;
  }
  render();
  if (prev.turn !== next.turn)
    animate(
      document.querySelector('.pointer'),
      'season',
      [
        { transform: `rotate(${((next.turn % 4) - 1) * 90}deg)` },
        { transform: `rotate(${(next.turn % 4) * 90}deg)` },
      ],
      450,
    );
  if (prev.silver !== next.silver) {
    animate(
      document.querySelector('.count-columns'),
      'counters',
      [
        { transform: 'translateY(-6px)', opacity: 0.55 },
        { transform: 'none', opacity: 1 },
      ],
      270,
    );
    sound('counters');
  }
  if (prev.legitimacy !== next.legitimacy)
    animate(
      document.querySelector('.scale-counter'),
      'legitimacy',
      [{ left: prev.legitimacy + '%' }, { left: next.legitimacy + '%' }],
      400,
    );
  for (const s of next.shires)
    if (prev.shires.find((x) => x.id === s.id).grain !== s.grain) {
      animate(
        document.querySelector(`[data-stock="${s.id}"]`),
        'grain',
        [
          { opacity: 0.25, transform: 'translateY(-4px)' },
          { opacity: 1, transform: 'none' },
        ],
        230,
      );
    }
  const fresh = next.petitions.filter((p) => !prev.petitions.some((q) => q.id === p.id));
  for (const p of speed >= 4 ? fresh.slice(0, 1) : fresh)
    animate(
      document.querySelector(`[data-act="letter"][data-val="${p.id}"]`),
      'paper',
      [
        { transform: 'translateY(-14px) rotate(-3deg)', opacity: 0.4 },
        { transform: 'none', opacity: 1 },
      ],
      330,
    );
  if (fresh.length) sound('paper');
}
function tick() {
  const now = performance.now();
  if (!document.hidden && speed) elapsed += (now - lastTick) * speed;
  lastTick = now;
  if (elapsed >= SEASON_MS) {
    let next = state;
    while (elapsed >= SEASON_MS) {
      next = advanceSeason(next);
      elapsed -= SEASON_MS;
    }
    update(next);
  }
}
document.addEventListener('visibilitychange', () => {
  lastTick = performance.now();
});
document.addEventListener('click', async (e) => {
  const nav = e.target.closest('[data-place]');
  if (nav) {
    e.preventDefault();
    navigate(nav.dataset.place);
    return;
  }
  const button = e.target.closest('[data-act]');
  if (!button || button.disabled) return;
  const a = button.dataset.act,
    v = button.dataset.val;
  tick();
  if (a === 'step') {
    elapsed = 0;
    update(advanceSeason(state));
    return;
  }
  if (a === 'speed' || a === 'pause') {
    speed = a === 'speed' ? Number(v) : speed ? 0 : resumeSpeed;
    if (speed) resumeSpeed = speed;
  } else if (a === 'attention') {
    attentionKind = v;
    render();
    navigate(v === 'petitions' ? 'petitions' : 'board');
    return;
  } else if (a === 'shire') {
    selected = v;
    showOlder = false;
    render();
    navigate('shire');
    return;
  } else if (a === 'letter') {
    hearingId = v;
    render();
    navigate('hearing');
    return;
  } else if (a === 'rule') {
    const p = state.petitions.find((p) => p.id === hearingId);
    if (!p) return;
    const detail = petitionDetails(state, p),
      o = detail.options.find((o) => o.id === v);
    const next = rule(state, p.id, v);
    if (next === state) return;
    receipt = {
      title: o.name,
      subject: detail.title,
      turn: state.turn,
      detail: (next.chronicle.find((e) => e.type === 'ruling') ?? next.chronicle[0]).detail,
    };
    update(next);
    navigate('decrees');
    sound('seal');
    animate(
      document.querySelector('.seal-print'),
      'seal',
      [
        { transform: 'scale(1.35)', opacity: 0.4 },
        { transform: 'scale(.93)', opacity: 1 },
        { transform: 'none' },
      ],
      340,
    );
    obj('announcement').textContent = receipt.detail;
    return;
  } else if (a === 'older') showOlder = !showOlder;
  else if (a === 'policy') {
    update(setPolicy(state, v));
    return;
  } else if (a === 'road') roadTo = v;
  else if (a === 'plan') {
    workOpen = work === v ? !workOpen : true;
    work = v;
  } else if (a === 'build') {
    const s = orderSite(work);
    update(
      s.built.includes(work)
        ? repair(state, s.id, work)
        : commission(state, s.id, work, work === 'road' ? v : undefined),
    );
    return;
  } else if (a === 'page' || a === 'leaf') {
    if (a === 'page') {
      page += v === 'older' ? 1 : -1;
      leaf = 0;
    } else {
      leaf += v === 'next' ? 1 : -1;
    }
    render();
    sound('page');
    animate(
      document.querySelector('.book-leaf'),
      'page',
      [
        { transform: 'translateX(8px)', opacity: 0.45 },
        { transform: 'none', opacity: 1 },
      ],
      240,
    );
    return;
  } else if (a === 'custom') section = v;
  else if (a === 'away') state = { ...state, awayEnabled: !state.awayEnabled };
  else if (a === 'sound') {
    sounds = !sounds;
    if (sounds) {
      audio ??= new AudioContext();
      await audio.resume();
    }
  }
  render();
});
const sectionPlace = {
  realm: 'realm',
  petitions: 'petitions',
  shire: 'realm',
  council: 'council',
  chronicle: 'chronicle',
  custom: 'chronicle',
  'stewards-slate': 'chronicle',
};
const observer = new IntersectionObserver(
  (entries) => {
    for (const e of entries) if (e.isIntersecting) setPlace(sectionPlace[e.target.id]);
  },
  { rootMargin: '-5% 0px -80% 0px' },
);
for (const id of Object.keys(sectionPlace)) observer.observe(obj(id));
const artLoader = new IntersectionObserver(
  (entries) => {
    for (const entry of entries)
      if (entry.isIntersecting) {
        entry.target.classList.add('near-table');
        artLoader.unobserve(entry.target);
      }
  },
  { rootMargin: '300px' },
);
document.querySelectorAll('.table-place').forEach((el) => artLoader.observe(el));
obj('brand-mark').innerHTML = stamp('crown');
setPlace(place);
render();
setInterval(tick, 200);
