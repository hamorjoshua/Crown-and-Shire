import { PREVIEW, REALM } from './current-realm.js';
import { POLICIES, SHIRES } from './realm.js';

// Each realm keeps its own save. A preview (?realm=) saves apart, so it never stands in for the campaign's game.
export const STORAGE_KEY = REALM.saveKey + (PREVIEW ? '-preview' : '');

export function restoreSave(raw, version) {
  if (raw === null) return null;
  const saved = JSON.parse(raw);
  if (saved?.version !== version || !Number.isFinite(saved.savedAt) ||
      !Number.isInteger(saved.turn) || !Object.hasOwn(POLICIES, saved.policy) ||
      !Array.isArray(saved.petitions) || !Array.isArray(saved.chronicle) ||
      !Array.isArray(saved.shires) || saved.shires.length !== SHIRES.length ||
      // Saves from before realms existed belong to the first realm, the vale.
      (saved.realm ?? 'vale') !== REALM.id) {
    throw new Error('Unrecognized realm save');
  }
  return {
    routes: {},
    ...saved,
    shires: SHIRES.map(info => {
      const shire = saved.shires.find(({ id }) => id === info.id);
      if (!shire || !Array.isArray(shire.built)) throw new Error('Unrecognized shire');
      const { report } = shire;
      return {
        ...shire,
        record: shire.record ?? [],
        report: report && {
          ...report,
          partners: (report.partners ?? []).map(partner => {
            // The first release saved supplier names, before joint disputes used their IDs.
            const supplier = SHIRES.find(({ id, name }) => partner.id ? id === partner.id : name === partner.name);
            if (!supplier) throw new Error('Unrecognized grain supplier');
            return { ...partner, id: supplier.id };
          }),
        },
      };
    }),
  };
}
