const plates = import.meta.glob(['./art/reeve-vignettes/*-*.webp', './art/{landscapes,reeve-scenes,reeves,shires,shire-index,shire-miniatures,trade,commissions,seasons,rulings,charges,works,orders,ornaments}/*.webp'], { eager: true, query: '?url', import: 'default' });

function illustration(subject, className) {
  const url = plates[`./art/${subject}.webp`];
  // Art a realm has not supplied yet shows as a labelled blank, so a skeleton realm stays playable.
  if (!url) return `<span class="${className} art-missing" data-art="${subject}" aria-hidden="true"></span>`;
  return `<img class="${className}" src="${url}" alt="" draggable="false" decoding="async">`;
}

export function woodcut(subject) {
  return illustration(subject, 'woodcut');
}

export function print(subject) {
  return illustration(subject, 'block-print');
}

export function charge(subject, fallback) {
  if (!plates[`./art/charges/${subject}.webp`] && fallback) return `<span class="charge">${fallback()}</span>`;
  return illustration(`charges/${subject}`, 'charge');
}
