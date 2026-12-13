const plates = import.meta.glob(['./art/reeve-vignettes/*-*.webp', './art/{landscapes,reeve-scenes,reeves,shires,shire-index,shire-miniatures,trade,commissions,seasons,rulings,charges,works,ornaments}/*.webp'], { eager: true, query: '?url', import: 'default' });

function illustration(subject, className) {
  const url = plates[`./art/${subject}.webp`];
  return `<img class="${className}" src="${url}" alt="" draggable="false" decoding="async">`;
}

export function woodcut(subject) {
  return illustration(subject, 'woodcut');
}

export function print(subject) {
  return illustration(subject, 'block-print');
}

export function charge(subject) {
  return illustration(`charges/${subject}`, 'charge');
}
