// Checks a realm pack as it loads, so a mistake in one shows up as a plain error rather than as odd behaviour
// several seasons into a game. The simulation trusts every rule checked here. See docs/design/adding-a-realm.md.

import { BASE_POLICIES, BASE_ROYAL_ACTIONS } from '../base-council.js';
import { BASE_WORKS } from '../base-works.js';

const VOICE_KINDS = ['home', 'hearing', 'grain', 'granary', 'toll', 'compensation', 'leave', 'back'];
const SITE_WORKS = ['timber', 'court', 'fair', 'terraces', 'kiln'];

const BUILT_IN_PETITIONS = new Set(['grain', 'toll', 'land', 'appeal', 'compensation', 'granary', 'migration', 'shipment', 'repayment', 'roadClaim']);

export function defineRealm(pack) {
  const fail = message => { throw new Error(`Realm ${pack.id ?? '(no id)'}: ${message}`); };
  for (const field of ['id', 'name', 'saveKey', 'startYear', 'opening', 'shires', 'seat', 'weather', 'harvest', 'weatherBySeason', 'districts', 'traits', 'voices']) {
    if (pack[field] == null) fail(`missing ${field}`);
  }
  const ids = pack.shires.map(shire => shire.id);
  if (new Set(ids).size !== ids.length) fail('shire ids repeat');
  for (const shire of pack.shires) {
    for (const field of ['reeve', 'name', 'terrain', 'icon', 'x', 'y', 'yield', 'income', 'capacity', 'neighbors', 'start']) {
      if (shire[field] == null) fail(`${shire.id} is missing ${field}`);
    }
    if (!shire.neighbors.length || shire.neighbors.length > 5) fail(`${shire.id} needs one to five neighbors (the route band shows at most five)`);
    for (const other of shire.neighbors) {
      const partner = pack.shires.find(({ id }) => id === other);
      if (!partner) fail(`${shire.id} names an unknown neighbor ${other}`);
      if (!partner.neighbors.includes(shire.id)) fail(`${shire.id} borders ${other}, but not the other way round`);
    }
    const voice = pack.voices[shire.id];
    if (!voice) fail(`no voice for ${shire.id}`);
    for (const kind of VOICE_KINDS) {
      if (kind === 'home' ? typeof voice.home !== 'string' : !voice[kind]?.length) fail(`${shire.id}'s voice has no ${kind}`);
    }
    if (!pack.districts[shire.id]) fail(`no district name for ${shire.id}`);
    if (!pack.traits[shire.id]) fail(`no land traits for ${shire.id}`);
  }
  if (!ids.includes(pack.seat)) fail(`the seat ${pack.seat} is not one of its shires`);
  if (pack.harvest.length !== 4 || pack.weatherBySeason.length !== 4) fail('harvest and weatherBySeason need one entry per season');
  for (const season of pack.weatherBySeason) {
    for (const weather of season) if (!pack.weather[weather]) fail(`weatherBySeason names unknown weather ${weather}`);
  }
  for (const [name, weather] of Object.entries(pack.weather)) {
    for (const key of ['plea', 'trouble']) {
      if (key in weather && (typeof weather[key] !== 'string' || !weather[key].trim())) {
        fail(`weather ${name}.${key} must be a non-empty string`);
      }
    }
    if (typeof weather.factor !== 'number') fail(`weather ${name} needs a harvest factor`);
  }
  if ('reliefLegitimacy' in pack && (!Number.isInteger(pack.reliefLegitimacy) || pack.reliefLegitimacy < 0)) fail('reliefLegitimacy must be a nonnegative whole number');
  if ('reliefCost' in pack && (!Number.isInteger(pack.reliefCost) || pack.reliefCost <= 0)) fail('reliefCost must be a positive whole number of silver');
  if (pack.rules && 'routeCapacity' in pack.rules && typeof pack.rules.routeCapacity !== 'function') {
    fail('rules.routeCapacity must be a function');
  }
  for (const [group, base, required] of [
    ['policies', BASE_POLICIES, ['name', 'description', 'chronicle', 'effect', 'silver', 'art']],
    ['royalActions', BASE_ROYAL_ACTIONS, ['name', 'icon', 'text', 'deed']],
  ]) {
    if (!(group in pack)) continue;
    const registry = pack[group];
    if (!registry || ![Object.prototype, null].includes(Object.getPrototypeOf(registry))) fail(`${group} must be a map`);
    for (const [kind, item] of Object.entries(registry)) {
      const path = `${group}.${kind}`;
      if (Object.hasOwn(base, kind)) fail(`${path} is built-in`);
      for (const field of required) {
        if (typeof item?.[field] !== 'string' || !item[field].trim()) fail(`${path} needs ${field}`);
      }
      if (group === 'policies') {
        for (const field of ['taxDelta', 'contentmentDelta', 'reserveExtra']) {
          if (field in item && !Number.isFinite(item[field])) fail(`${path} needs a finite ${field}`);
        }
      } else {
        if (!Number.isFinite(item.cost) || item.cost <= 0) fail(`${path} needs a positive cost`);
        if (typeof item.execute !== 'function') fail(`${path} needs an execute function`);
        if ('delayed' in item && typeof item.delayed !== 'boolean') fail(`${path}.delayed must be boolean`);
      }
    }
  }
  if ('petitions' in pack) {
    const registry = pack.petitions;
    if (!registry || ![Object.prototype, null].includes(Object.getPrototypeOf(registry))) {
      fail('petitions must be a map of petition kinds to handlers');
    }
    for (const [kind, handler] of Object.entries(registry)) {
      if (BUILT_IN_PETITIONS.has(kind)) fail(`petitions.${kind} is a built-in petition kind`);
      if (!handler || typeof handler !== 'object') fail(`petitions.${kind} needs a handler object`);
      if ('refusalGrievance' in handler && !['road', 'hunger'].includes(handler.refusalGrievance)) {
        fail(`petitions.${kind}.refusalGrievance must be road or hunger`);
      }
      for (const method of ['details', 'resolve', 'expire']) {
        if (method === 'expire' && !(method in handler)) continue;
        if (typeof handler[method] !== 'function') fail(`petitions.${kind}.${method} must be a function`);
      }
    }
  }
  // Crop losses are measured against a mild season, so every realm has one (named however suits it).
  if (!pack.weather.mild) fail('needs a mild weather');
  if (!pack.weather[pack.opening.weather]) fail(`opening weather ${pack.opening.weather} is not in its weather table`);
  for (const [kind, work] of Object.entries(pack.works ?? {})) {
    if (!work || typeof work !== 'object') fail(`works.${kind} needs a work definition`);
    if (!Object.hasOwn(BASE_WORKS, kind)) {
      for (const field of ['name', 'icon', 'description']) {
        if (typeof work[field] !== 'string' || !work[field].trim()) fail(`${kind} needs ${field}`);
      }
      for (const field of ['cost', 'duration']) {
        if (!Number.isFinite(work[field]) || work[field] <= 0) fail(`${kind} needs a positive ${field}`);
      }
      if (!Number.isFinite(work.upkeep) || work.upkeep < 0) fail(`${kind} needs nonnegative upkeep`);
      if (!Array.isArray(work.sites)) fail(`${kind} needs sites`);
    }
    for (const field of ['shortName', 'art']) {
      if (field in work && (typeof work[field] !== 'string' || !work[field].trim())) fail(`${kind} needs a non-empty ${field}`);
    }
    if ('housing' in work && (!Number.isInteger(work.housing) || work.housing < 0)) fail(`${kind} needs nonnegative integer housing`);
    for (const site of work.sites ?? []) if (!ids.includes(site)) fail(`${kind} is sited at unknown shire ${site}`);
  }
  // Works whose rules belong to one place must say where they are, or be switched off with sites: [].
  for (const kind of SITE_WORKS) if (!Array.isArray(pack.works?.[kind]?.sites)) fail(`${kind} needs sites (use [] if the realm has none)`);
  for (const table of [pack.weatherLosses ?? {}, pack.drainageBonus ?? {}]) {
    for (const id of Object.keys(table)) if (!ids.includes(id)) fail(`weather table names unknown shire ${id}`);
  }
  for (const id of [pack.opening.selected, ...Object.keys(pack.opening.tolls ?? {}), ...(pack.opening.petitions ?? []).map(p => p.shire)]) {
    if (id != null && !ids.includes(id)) fail(`opening names unknown shire ${id}`);
  }
  return Object.freeze(pack);
}
