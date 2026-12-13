// Six warden classes and six wraith kinds. Every class: a basic strike,
// two cooldown abilities that combine (mark + focus fire, push into the
// tide, shield the front line), distinct silhouette glyph and palette.
export const WARDEN_CLASSES = [
  { id: 'lantern-knight', name: 'Maren', title: 'Lantern Knight', glyph: '♞', color: '#ffd98a', cloak: '#b8642e',
    hp: 34, move: 4, speed: 6, atk: 9, def: 4, hit: 88, range: [1, 1], crit: 5,
    abilities: [
      { id: 'shield-wall', name: 'Shield Wall', kind: 'shield', range: [0, 0], power: 8, cooldown: 3, desc: 'Gain 8 shield; adjacent allies gain 4.' },
      { id: 'lantern-slam', name: 'Lantern Slam', kind: 'damage', range: [1, 1], power: 13, cooldown: 3, push: 1, desc: '13 dmg and shove the wraith 1 tile — into deep water if you can.' },
    ] },
  { id: 'tidecaller', name: 'Sef', title: 'Tidecaller', glyph: '♜', color: '#9fd8e8', cloak: '#2e6b8a',
    hp: 24, move: 4, speed: 7, atk: 10, def: 1, hit: 82, range: [2, 3], crit: 10,
    abilities: [
      { id: 'riptide', name: 'Riptide', kind: 'damage', range: [2, 3], power: 9, cooldown: 2, status: 'soaked', desc: '9 dmg, Soaks: target takes +3 from every hit for 2 rounds.' },
      { id: 'surge', name: 'Surge', kind: 'aoe', range: [2, 3], power: 8, cooldown: 4, radius: 1, desc: '8 dmg to a 3×3 patch of sea — friendly fire is real.' },
    ] },
  { id: 'reef-ranger', name: 'Ilo', title: 'Reef Ranger', glyph: '♝', color: '#b8e986', cloak: '#4a7a3a',
    hp: 26, move: 5, speed: 9, atk: 9, def: 2, hit: 90, range: [2, 4], crit: 15,
    abilities: [
      { id: 'mark-prey', name: 'Mark Prey', kind: 'mark', range: [2, 5], power: 0, cooldown: 3, status: 'marked', desc: 'Mark: every warden hits it at +20% for 2 rounds.' },
      { id: 'pinning-shot', name: 'Pinning Shot', kind: 'damage', range: [2, 4], power: 8, cooldown: 3, status: 'slowed', desc: '8 dmg and Slows: −2 move next turn.' },
    ] },
  { id: 'bell-alchemist', name: 'Tova', title: 'Bell Alchemist', glyph: '♟', color: '#f0c9d8', cloak: '#8a4a6b',
    hp: 25, move: 4, speed: 5, atk: 7, def: 2, hit: 85, range: [1, 2], crit: 5,
    abilities: [
      { id: 'mend', name: 'Mend', kind: 'heal', range: [0, 3], power: 12, cooldown: 2, desc: 'Restore 12 HP to a warden (or yourself).' },
      { id: 'ember-flask', name: 'Ember Flask', kind: 'damage', range: [1, 3], power: 7, cooldown: 3, status: 'lit', desc: '7 dmg and Lit: burns 4 at each turn start, 2 rounds.' },
    ] },
  { id: 'gale-duelist', name: 'Renn', title: 'Gale Duelist', glyph: '♛', color: '#ffe9bb', cloak: '#7a5a2e',
    hp: 28, move: 6, speed: 11, atk: 8, def: 2, hit: 92, range: [1, 1], crit: 20,
    abilities: [
      { id: 'flurry', name: 'Flurry', kind: 'damage', range: [1, 1], power: 6, cooldown: 3, hits: 2, desc: 'Strike twice for 6 — shreds shields, loves a Mark.' },
      { id: 'wind-step', name: 'Wind Step', kind: 'teleport', range: [1, 3], power: 0, cooldown: 4, desc: 'Blink up to 3 tiles, ignoring water and walls. Still act after.' },
    ] },
  { id: 'stone-herald', name: 'Bram', title: 'Stone Herald', glyph: '♚', color: '#d9c9a8', cloak: '#5e5546',
    hp: 38, move: 3, speed: 4, atk: 11, def: 5, hit: 84, range: [1, 1], crit: 5,
    abilities: [
      { id: 'quake', name: 'Quake', kind: 'aoe-self', range: [0, 0], power: 7, cooldown: 4, radius: 1, status: 'slowed', desc: '7 dmg + Slow to every adjacent wraith.' },
      { id: 'rally', name: 'Rally', kind: 'rally', range: [0, 0], power: 2, cooldown: 4, desc: 'All wardens +2 move this round. The bell tolls.' },
    ] },
];
export const WRAITH_KINDS = {
  'husk': { title: 'Drowned Husk', glyph: '☠', color: '#a8c8b8', cloak: '#33544a', hp: 20, move: 4, speed: 5, atk: 8, def: 1, hit: 80, range: [1, 1], crit: 5, brain: 'brawler' },
  'kelp-lurker': { title: 'Kelp Lurker', glyph: '♆', color: '#7fd08a', cloak: '#2e5a3a', hp: 18, move: 5, speed: 8, atk: 8, def: 1, hit: 86, range: [1, 1], crit: 15, brain: 'flanker' },
  'brine-archer': { title: 'Brine Archer', glyph: '➶', color: '#9fd8e8', cloak: '#2e4a6b', hp: 17, move: 4, speed: 7, atk: 8, def: 0, hit: 84, range: [2, 4], crit: 10, brain: 'sniper' },
  'mist-wraith': { title: 'Mist Wraith', glyph: '☁', color: '#d8d8f0', cloak: '#5a5a8a', hp: 16, move: 6, speed: 10, atk: 9, def: 0, hit: 88, range: [1, 2], crit: 10, brain: 'flanker', evasive: 15 },
  'maw-brute': { title: 'Maw Brute', glyph: '♞', color: '#e89a8a', cloak: '#6b332e', hp: 36, move: 3, speed: 3, atk: 13, def: 3, hit: 78, range: [1, 1], crit: 5, brain: 'brawler' },
  'tide-tyrant': { title: 'TIDE TYRANT', glyph: '♚', color: '#ffb3d8', cloak: '#4a1e3e', hp: 58, move: 4, speed: 6, atk: 14, def: 4, hit: 86, range: [1, 2], crit: 10, brain: 'tyrant', boss: true },
};
export const STATUS_INFO = {
  soaked: { label: 'Soaked +3 dmg taken', icon: '💧' },
  marked: { label: 'Marked +20% to be hit', icon: '◎' },
  slowed: { label: 'Slowed −2 move', icon: '🐌' },
  lit: { label: 'Lit burns 4/turn', icon: '🔥' },
  shielded: { label: 'Shielded', icon: '🛡' },
};
export function makeUnit(template, side, x, y, index, levelBonus = 0) {
  return {
    id: side + '-' + index, side, x, y, name: template.name || template.title,
    title: template.title, glyph: template.glyph, color: template.color, cloak: template.cloak,
    maxHp: template.hp + levelBonus * 3, hp: template.hp + levelBonus * 3,
    move: template.move, speed: template.speed, atk: template.atk + levelBonus,
    def: template.def, hit: template.hit, range: template.range.slice(), crit: template.crit,
    brain: template.brain || 'warden', boss: !!template.boss, evasive: template.evasive || 0,
    abilities: (template.abilities || []).map(a => ({ ...a, readyIn: 0 })),
    shield: 0, statuses: {}, moveLeft: 0, acted: false, alive: true, xp: 0, level: 1 + levelBonus,
  };
}
