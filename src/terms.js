// How much of a ruling's terms the court shows. A ruling's text is a list of effects joined by ' · ', main effect
// first. Brief terms (the default) keep that main effect and the ruling's effect on legitimacy, or its next effect
// when it has none; full terms keep everything. The choice is a device preference, like sound.
const preference = 'crown-and-shire-terms';
let full = false;

try {
  full = localStorage.getItem(preference) === 'full';
} catch {
  // Preferences can still be changed for this session.
}

export const fullTerms = () => full;

export function setFullTerms(value) {
  full = value;
  try {
    localStorage.setItem(preference, value ? 'full' : 'brief');
  } catch {
    // Storage may be unavailable on this device.
  }
}

export function briefTerms(text) {
  const [main, ...rest] = text.split(' · ');
  if (/legitimacy/.test(main)) return { shown: [main], hidden: rest.length };
  const standing = rest.find(effect => /legitimacy/.test(effect));
  const second = standing ?? rest[0];
  return { shown: second ? [main, second] : [main], hidden: rest.length - (second ? 1 : 0) };
}
