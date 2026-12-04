// Keep the detailed scene plates separate from the small, limited-colour prints.
const scenes = import.meta.glob('./art/{reeves,shires,trade}/*.webp', { eager: true, query: '?url', import: 'default' });
const prints = import.meta.glob('./art/{commissions,seasons,works}/*.svg', { eager: true, query: '?url', import: 'default' });

export function woodcut(subject) {
  return `<img class="woodcut" src="${scenes[`./art/${subject}.webp`]}" alt="" draggable="false" decoding="async">`;
}

export function print(subject) {
  return `<img class="block-print" src="${prints[`./art/${subject}.svg`]}" alt="" draggable="false" decoding="async">`;
}
