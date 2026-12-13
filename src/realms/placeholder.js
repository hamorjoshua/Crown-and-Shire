// Stand-in shires, voices and copy for a realm whose naming sheet is not written yet. They keep a skeleton realm
// playable in preview (?realm=<id>) while its mechanics are built. Every value here is meant to be replaced:
// a finished realm imports nothing from this file. See docs/design/adding-a-realm.md.

// The vale's map, reused: positions and borders for six shires, the fourth (index 2) bordering all the others.
const LAYOUT = [
  { x: 19, y: 22, neighbors: [1, 2, 3] },
  { x: 73, y: 20, neighbors: [0, 2, 5] },
  { x: 49, y: 44, neighbors: [0, 1, 3, 4, 5] },
  { x: 21, y: 72, neighbors: [0, 2, 4] },
  { x: 76, y: 75, neighbors: [3, 2, 5] },
  { x: 85, y: 46, neighbors: [1, 2, 4] },
];

// `shires` lists six partial shires in map order ({ id, name, ...numbers }); reeves, and positions and borders
// the shire doesn't give (x, y, neighbors), are filled in from the layout. Numbers default to an ordinary vale shire.
export function placeholderShires(shires) {
  const ids = shires.map(shire => shire.id);
  return shires.map((shire, index) => ({
    reeve: `Reeve ${index + 1}`, terrain: 'Placeholder terrain', icon: 'landmark',
    yield: 28, income: 4, capacity: 90, start: { homes: 60, grain: 30, contentment: 62, friction: 1 },
    x: LAYOUT[index].x, y: LAYOUT[index].y, neighbors: LAYOUT[index].neighbors.map(i => ids[i]),
    ...shire,
  }));
}

const VOICE = {
  home: 'the households here',
  hearing: ['I came to speak for my shire', 'I spoke for my people'],
  grain: ['send grain to us', 'give our households grain to carry home'],
  granary: ['build us a store for our grain', 'grant us a granary of our own'],
  toll: ['let the carts through free of toll', 'give our carriers a free road'],
  compensation: ['pay us for the grain we gave', 'make good the grain that was taken'],
  leave: ['I give the claimant my word', 'my shire will stand with the claimant'],
  back: ['I stand for you again', 'you have my word once more'],
};

export function placeholderCopy(shires) {
  const each = value => Object.fromEntries(shires.map(({ id }) => [id, value]));
  return { voices: each(VOICE), districts: each('the placeholder district'), traits: each(['Placeholder trait']) };
}
