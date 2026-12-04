// The map and large court scenes keep their original woodcuts. Small prints
// and shield paintings have their own compositions at their display sizes.
const plates = import.meta.glob('./art/{reeves,shires,trade,commissions,seasons,rulings,charges}/*.webp', { eager: true, query: '?url', import: 'default' });
const works = import.meta.glob('./art/works/*.svg', { eager: true, query: '?url', import: 'default' });

export function woodcut(subject) {
  return `<img class="woodcut" src="${plates[`./art/${subject}.webp`]}" alt="" draggable="false" decoding="async">`;
}

export function print(subject) {
  const url = plates[`./art/${subject}.webp`] ?? works[`./art/${subject}.svg`];
  return `<img class="block-print" src="${url}" alt="" draggable="false" decoding="async">`;
}

export function charge(subject) {
  return `<i class="charge" aria-hidden="true" style="--charge:url('${plates[`./art/charges/${subject}.webp`]}')"></i>`;
}
