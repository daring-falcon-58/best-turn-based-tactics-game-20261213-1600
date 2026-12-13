// Terrain rules and the three campaign maps of the drowning archipelago.
// Legend: . sand   , shallows   ~ deep water   K kelp forest   R reef
//         ^ high ground   L lantern shrine   = bridge   # wreck wall
export const TERRAIN = {
  '.': { name: 'Wet sand', moveCost: 1, cover: 0, height: 0, passable: true },
  ',': { name: 'Shallows', moveCost: 2, cover: 0, height: 0, passable: true, floods: true },
  '~': { name: 'Deep water', moveCost: 99, cover: 0, height: 0, passable: false },
  'K': { name: 'Kelp forest', moveCost: 2, cover: 20, height: 0, passable: true },
  'R': { name: 'Reef', moveCost: 99, cover: 0, height: 1, passable: false, blocksSight: true },
  '^': { name: 'High ground', moveCost: 2, cover: 10, height: 1, passable: true },
  'L': { name: 'Lantern shrine', moveCost: 1, cover: 10, height: 0, passable: true, heals: 3 },
  '=': { name: 'Bridge', moveCost: 1, cover: 0, height: 0, passable: true },
  '#': { name: 'Wreck wall', moveCost: 99, cover: 0, height: 1, passable: false, blocksSight: true },
};
export const MAPS = [
  {
    id: 'first-lantern', name: 'Map 1 · The First Lantern',
    objective: 'Objective: defeat every tide-wraith before the light drowns',
    objectiveKind: 'defeat-all', parRounds: 7,
    rows: [
      '~~,,......K^',
      '~,,,..KK...^',
      ',,...K..R..^',
      '..L.....R.K.',
      '....,,.....K',
      '.KK.,,,,..R.',
      '....,,..#...',
      '^...,,..#..L',
      '^^..,....,,~',
    ],
    wardens: [[1, 4], [2, 6], [1, 2], [3, 4], [2, 3]],
    wraiths: ['husk', 'kelp-lurker', 'brine-archer', 'husk', 'mist-wraith', 'maw-brute'],
    wraithAt: [[10, 2], [8, 4], [11, 5], [9, 7], [10, 0], [11, 3]],
  },
  {
    id: 'twin-shrines', name: 'Map 2 · Twin Shrines',
    objective: 'Objective: light both lantern shrines — stand on L and Channel (2/2 wins)',
    objectiveKind: 'capture', parRounds: 9,
    rows: [
      '^^..K....K.^',
      '^..L..~~..L.',
      '....K.~~.K..',
      '.KK...==....',
      '......==..R.',
      ',,,...==....',
      '.K....~~..KK',
      '....K.~~....',
      ',,,...~~.,,,',
    ],
    wardens: [[1, 7], [2, 8], [0, 6], [3, 7], [1, 5]],
    wraiths: ['kelp-lurker', 'brine-archer', 'husk', 'mist-wraith', 'maw-brute', 'brine-archer', 'husk'],
    wraithAt: [[5, 1], [10, 2], [7, 4], [9, 6], [11, 4], [6, 7], [4, 3]],
  },
  {
    id: 'tyrants-reef', name: 'Map 3 · The Tyrant\u2019s Reef',
    objective: 'Objective: slay the Tide Tyrant on the reef throne',
    objectiveKind: 'boss', parRounds: 10,
    rows: [
      '~~....^^....',
      '~..K..^^..K.',
      '....R....R..',
      '.L..R.^^.R.L',
      '....,,^^....',
      '.KK.,,,,..KK',
      '....,,..#...',
      '^...,,..#..^',
      '^^..,....,,~',
    ],
    wardens: [[1, 5], [2, 7], [0, 4], [3, 5], [2, 3]],
    wraiths: ['brine-archer', 'mist-wraith', 'maw-brute', 'tide-tyrant', 'kelp-lurker', 'husk', 'brine-archer'],
    wraithAt: [[9, 1], [8, 4], [10, 5], [8, 2], [6, 6], [11, 6], [5, 0]],
  },
];
export function terrainAt(map, x, y) {
  if (x < 0 || y < 0 || y >= map.rows.length || x >= map.rows[0].length) return null;
  return TERRAIN[map.rows[y][x]];
}
export function tileChar(map, x, y) { return map.rows[y][x]; }
// The tide: each round, shallows on one checker parity flood to deep water
// (impassable, anyone standing there is pushed to the nearest dry tile),
// then drain the next round. Announced one round ahead in the banner.
export function floodedTiles(map, round) {
  const flooded = new Set();
  if (round % 2 === 0) return flooded;
  for (let y = 0; y < map.rows.length; y++)
    for (let x = 0; x < map.rows[0].length; x++)
      if (map.rows[y][x] === ',' && (x + y) % 2 === 0) flooded.add(x + ',' + y);
  return flooded;
}
export function tideLabel(round) {
  return round % 2 === 1 ? 'Tide FLOODS the shallows this round' : 'Tide drains — shallows passable';
}
