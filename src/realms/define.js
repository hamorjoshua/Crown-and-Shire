// Checks a realm pack as it loads, so a mistake in one shows up as a plain error rather than as odd behaviour
// several seasons into a game. The simulation trusts every rule checked here. See docs/design/adding-a-realm.md.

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
  if (pack.rules && 'routeCapacity' in pack.rules && typeof pack.rules.routeCapacity !== 'function') {
    fail('rules.routeCapacity must be a function');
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
