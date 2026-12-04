// Vite emits each plate with a content hash and includes it in the offline build.
const plates = import.meta.glob('./art/*/*.webp', { eager: true, query: '?url', import: 'default' });

export function woodcut(subject) {
  return `<img class="woodcut" src="${plates[`./art/${subject}.webp`]}" alt="" draggable="false" decoding="async">`;
}
