// Lanternfall Wardens — main game loop: initiative turn order, move + act
// per unit, ability targeting with live forecast, wraith AI turns, tide
// rounds, a 3-map campaign with roster levels saved between visits.
import { makeRng, rollPercent, seedFromText } from './seeded-rng.js';
import { MAPS, terrainAt, tileChar, floodedTiles, tideLabel } from './terrain-and-maps.js';
import { WARDEN_CLASSES, WRAITH_KINDS, STATUS_INFO, makeUnit } from './classes-and-abilities.js';
import { reachableTiles, pathTo, manhattan, tilesInRange } from './pathfinding-astar.js';
import { forecastAttack, explainMiss, applyDamage } from './combat-forecast.js';
import { planWraithTurn } from './enemy-ai.js';
import { drawBoard, TILE_W, TILE_H } from './render-board.js';
import { sfx, ensureAudio, toggleMute, startLanternPad } from './audio-synth.js';

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const el = id => document.getElementById(id);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const G = {
  screen: 'title', mapIndex: 0, map: MAPS[0], units: [], round: 1,
  order: [], turnIndex: 0, active: null, flooded: new Set(), litShrines: new Set(),
  selected: 'move', hover: null, cursor: { x: 1, y: 4 }, busy: false,
  floaters: [], particles: [], projectiles: [], shake: 0, log: [],
  rng: makeRng(20261214), difficulty: 'normal', kills: 0, losses: 0,
  rosterLevels: [0, 0, 0, 0, 0], shotMode: false, forcedPath: null,
};
const DIFFICULTY = { story: { hp: 0.8, atk: -1 }, normal: { hp: 1, atk: 0 }, hard: { hp: 1.25, atk: 2 } };
function unitAt(x, y) { return G.units.find(u => u.alive && u.x === x && u.y === y); }
function wardens() { return G.units.filter(u => u.alive && u.side === 'warden'); }
function wraiths() { return G.units.filter(u => u.alive && u.side === 'wraith'); }
function logLine(text, cls = '') {
  G.log.unshift({ text, cls });
  G.log = G.log.slice(0, 9);
  el('battle-log').innerHTML = '<div class="log-title">BATTLE LOG</div>' +
    G.log.map(l => '<div class="' + l.cls + '">' + l.text + '</div>').join('');
}
function floater(unit, text, color, big = false) {
  G.floaters.push({ x: unit.x * TILE_W + 32, y: unit.y * TILE_H + 6, text, color, big, life: 1.6 });
}
function burst(unit, color, count = 16) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2, speed = 0.6 + Math.random() * 2.2;
    G.particles.push({ x: unit.x * TILE_W + 32, y: unit.y * TILE_H + 31,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 0.7,
      size: 2 + Math.random() * 3, color, life: 1 });
  }
}
async function animateMove(unit, path) {
  sfx.move();
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1], to = path[i];
    const steps = 7;
    for (let s = 1; s <= steps; s++) {
      unit.renderDx = (from.x - to.x) * TILE_W * (1 - s / steps);
      unit.renderDy = (from.y - to.y) * TILE_H * (1 - s / steps);
      unit.x = to.x; unit.y = to.y;
      await sleep(26);
    }
    unit.renderDx = 0; unit.renderDy = 0;
  }
}
async function animateProjectile(attacker, defender, color) {
  const startX = attacker.x * TILE_W + 32, startY = attacker.y * TILE_H + 24;
  const endX = defender.x * TILE_W + 32, endY = defender.y * TILE_H + 24;
  const dx = endX - startX, dy = endY - startY, len = Math.hypot(dx, dy) || 1;
  const shot = { x: startX, y: startY, vx: dx / len, vy: dy / len, color };
  G.projectiles.push(shot);
  const steps = Math.max(6, Math.floor(len / 34));
  for (let s = 1; s <= steps; s++) {
    shot.x = startX + dx * s / steps;
    shot.y = startY + dy * s / steps - Math.sin(s / steps * Math.PI) * 16;
    await sleep(30);
  }
  G.projectiles = G.projectiles.filter(p => p !== shot);
}
function saveCampaign() {
  try { localStorage.setItem('lanternfall', JSON.stringify({ map: G.mapIndex, levels: G.rosterLevels })); } catch { /* private mode */ }
}
function loadCampaign() {
  try {
    const saved = JSON.parse(localStorage.getItem('lanternfall') || 'null');
    if (saved && Array.isArray(saved.levels)) G.rosterLevels = saved.levels.slice(0, 5);
  } catch { /* fresh roster */ }
}
function startMap(index, seedText) {
  G.mapIndex = index;
  G.map = MAPS[index];
  G.rng = makeRng(seedFromText(seedText || (G.map.id + '-' + G.difficulty)));
  G.round = 1; G.kills = 0; G.losses = 0; G.litShrines = new Set(); G.log = [];
  G.floaters = []; G.particles = []; G.projectiles = [];
  const party = WARDEN_CLASSES.slice(0, 5);
  G.units = party.map((cls, i) => makeUnit(cls, 'warden', G.map.wardens[i][0], G.map.wardens[i][1], i, G.rosterLevels[i] || 0));
  const diff = DIFFICULTY[G.difficulty];
  G.map.wraiths.forEach((kind, i) => {
    const template = { ...WRAITH_KINDS[kind] };
    template.hp = Math.round(template.hp * diff.hp);
    template.atk += diff.atk;
    const unit = makeUnit(template, 'wraith', G.map.wraithAt[i][0], G.map.wraithAt[i][1], i);
    unit.name = template.title.replace('Drowned ', '').replace('Kelp ', '').replace('Brine ', '').replace('Mist ', '').replace('Maw ', '');
    G.units.push(unit);
  });
  G.flooded = floodedTiles(G.map, G.round);
  el('objective-banner').textContent = G.map.name + ' — ' + G.map.objective.replace('Objective: ', '');
  logLine('✦ ' + G.map.name + '. ' + tideLabel(G.round) + '.', 'gold');
  logLine('Wardens: move (blue) + one action. Flank, take high ground, mind the kelp cover.');
  beginRound();
}
function beginRound() {
  G.flooded = floodedTiles(G.map, G.round);
  if (G.round > 1) { sfx.tide(); logLine('🌊 Round ' + G.round + ' — ' + tideLabel(G.round) + '.', 'gold'); }
  for (const unit of G.units.filter(u => u.alive && G.flooded.has(u.x + ',' + u.y))) {
    const dry = nearestDryTile(unit);
    if (dry) { logLine('🌊 The tide shoves ' + unit.name + ' to dry ground!', 'bad'); unit.x = dry.x; unit.y = dry.y; }
  }
  const initiative = G.units.filter(u => u.alive)
    .map(u => ({ unit: u, score: u.speed * 10 + G.rng() * 9 }))
    .sort((a, b) => b.score - a.score);
  G.order = initiative.map(entry => entry.unit.id);
  G.turnIndex = 0;
  updateRoundBanner();
  startTurn();
}
function nearestDryTile(unit) {
  for (let radius = 1; radius < 5; radius++)
    for (let y = unit.y - radius; y <= unit.y + radius; y++)
      for (let x = unit.x - radius; x <= unit.x + radius; x++) {
        const t = terrainAt(G.map, x, y);
        if (t && t.passable && !G.flooded.has(x + ',' + y) && !unitAt(x, y)) return { x, y };
      }
  return null;
}
function updateRoundBanner() {
  el('round-banner').textContent = 'Round ' + G.round + ' / par ' + G.map.parRounds + ' · ' +
    (G.round % 2 === 1 ? '🌊 tide FLOODS shallows' : '🏖 tide drains');
}
async function startTurn() {
  while (G.turnIndex < G.order.length) {
    const unit = G.units.find(u => u.id === G.order[G.turnIndex]);
    if (unit && unit.alive) { G.active = unit; break; }
    G.turnIndex++;
  }
  if (G.turnIndex >= G.order.length) { G.round++; beginRound(); return; }
  const unit = G.active;
  unit.acted = false;
  unit.moveLeft = Math.max(0, unit.move - (unit.statuses.slowed ? 2 : 0) + (unit.rallyBonus || 0));
  unit.rallyBonus = 0;
  for (const ability of unit.abilities) ability.readyIn = Math.max(0, ability.readyIn - 1);
  if (unit.statuses.lit) {
    const burn = applyDamage(unit, 4);
    floater(unit, '🔥 −4', '#ffb347');
    logLine('🔥 ' + unit.name + ' burns for 4' + (burn.killed ? ' and gutters out!' : '.'), unit.side === 'warden' ? 'bad' : 'good');
    if (burn.killed) { onDeath(unit, null); if (checkBattleEnd()) return; await sleep(450); advanceTurn(); return; }
  }
  if (tileChar(G.map, unit.x, unit.y) === 'L' && unit.side === 'warden' && unit.hp < unit.maxHp) {
    unit.hp = Math.min(unit.maxHp, unit.hp + 3);
    floater(unit, '+3 lantern', '#b8e986');
  }
  for (const status of Object.keys(unit.statuses)) {
    unit.statuses[status]--;
    if (unit.statuses[status] <= 0) delete unit.statuses[status];
  }
  G.selected = 'move';
  G.cursor = { x: unit.x, y: unit.y };
  refreshPanels();
  if (unit.side === 'wraith' && !G.shotMode && G.screen === 'battle') {
    G.busy = true;
    await sleep(620);
    await runWraithTurn(unit);
    G.busy = false;
    if (!checkBattleEnd()) advanceTurn();
  }
}
function advanceTurn() {
  if (G.screen !== 'battle') return;
  G.turnIndex++;
  startTurn();
}
function onDeath(unit, killer) {
  burst(unit, unit.side === 'warden' ? '#ffd98a' : '#b06a8a', 26);
  floater(unit, unit.side === 'warden' ? '✝ ' + unit.name + ' falls' : '☠ slain', unit.side === 'warden' ? '#e89a8a' : '#b8e986', true);
  sfx.death();
  if (unit.side === 'wraith') { G.kills++; if (killer && killer.side === 'warden') gainXp(killer, unit.boss ? 3 : 1); }
  else G.losses++;
}
function gainXp(unit, amount) {
  unit.xp += amount;
  if (unit.xp >= 2) {
    unit.xp = 0; unit.level++;
    unit.maxHp += 3; unit.hp = Math.min(unit.maxHp, unit.hp + 6); unit.atk += 1;
    floater(unit, '★ LEVEL ' + unit.level, '#ffd98a', true);
    logLine('★ ' + unit.name + ' reaches level ' + unit.level + ' (+3 HP, +1 ATK).', 'gold');
    const idx = G.units.filter(u => u.side === 'warden').indexOf(unit);
    if (idx >= 0) G.rosterLevels[idx] = unit.level - 1;
    saveCampaign();
  }
}
function checkBattleEnd() {
  if (G.screen !== 'battle') return true;
  const bossDown = G.map.objectiveKind === 'boss' && !wraiths().some(u => u.boss);
  const routed = wraiths().length === 0;
  const captured = G.map.objectiveKind === 'capture' && G.litShrines.size >= 2;
  if (bossDown || routed || captured) { showVictory(captured ? 'Both shrines burn bright.' : bossDown ? 'The Tyrant dissolves into foam.' : 'The shore is quiet again.'); return true; }
  if (wardens().length === 0) { showDefeat(); return true; }
  return false;
}
async function resolveStrike(attacker, defender, power, range, options = {}) {
  const forecast = forecastAttack(G.map, G.units, attacker, defender, power, range);
  if (range[1] > 1) { sfx.shoot(); await animateProjectile(attacker, defender, attacker.side === 'warden' ? '#ffd98a' : '#f0a8c8'); }
  else sfx.strike();
  const roll = rollPercent(G.rng);
  if (roll >= forecast.hit) {
    floater(defender, 'MISS', '#cfe8dd');
    sfx.miss();
    logLine(attacker.name + ' misses ' + defender.name + ' — ' + explainMiss(forecast, roll) + '.', attacker.side === 'warden' ? 'bad' : 'good');
    return { hit: false, forecast };
  }
  const crit = rollPercent(G.rng) < forecast.crit;
  const amount = crit ? forecast.critDamage : forecast.damage;
  const result = applyDamage(defender, amount);
  G.shake = crit ? 9 : 5;
  burst(defender, crit ? '#ffb347' : '#e89a8a', crit ? 24 : 14);
  floater(defender, (crit ? 'CRIT ' : '') + '−' + result.dealt + (result.absorbed ? ' (🛡' + result.absorbed + ')' : ''), crit ? '#ffb347' : '#ff9a8a', crit);
  if (crit) sfx.crit();
  logLine(attacker.name + (crit ? ' CRITS ' : ' hits ') + defender.name + ' for ' + result.dealt +
    (forecast.dmgNotes.length ? ' (' + forecast.dmgNotes.join(', ') + ')' : '') + '.', attacker.side === 'warden' ? 'good' : 'bad');
  if (options.status && defender.alive) {
    defender.statuses[options.status] = 2;
    floater(defender, STATUS_INFO[options.status].icon + ' ' + options.status, '#f0c9d8');
  }
  if (options.push && defender.alive) pushUnit(attacker, defender, options.push);
  if (result.killed) onDeath(defender, attacker);
  refreshPanels();
  return { hit: true, killed: result.killed, forecast };
}
function pushUnit(attacker, defender, distance) {
  const dx = Math.sign(defender.x - attacker.x), dy = Math.sign(defender.y - attacker.y);
  for (let i = 0; i < distance; i++) {
    const nx = defender.x + dx, ny = defender.y + dy;
    const t = terrainAt(G.map, nx, ny);
    if (!t || !t.passable || G.flooded.has(nx + ',' + ny)) {
      if (t && !t.passable) {
        const splash = applyDamage(defender, 5);
        floater(defender, '🌊 −5 reef slam', '#9fd8e8');
        logLine(defender.name + ' slams into the reef for 5!', 'good');
        if (splash.killed) onDeath(defender, attacker);
      }
      return;
    }
    if (unitAt(nx, ny)) return;
    defender.x = nx; defender.y = ny;
  }
}
async function maybeCounter(attacker, defender) {
  if (!defender.alive || !attacker.alive) return;
  const dist = manhattan(attacker.x, attacker.y, defender.x, defender.y);
  if (dist < defender.range[0] || dist > defender.range[1]) return;
  await sleep(380);
  logLine('↩ ' + defender.name + ' counterattacks!');
  await resolveStrike(defender, attacker, defender.atk, defender.range);
}
async function runWraithTurn(wraith) {
  const plan = planWraithTurn(G.map, G.flooded, G.units, wraith);
  if (plan.moveTo && (plan.moveTo.x !== wraith.x || plan.moveTo.y !== wraith.y)) {
    const reachable = reachableTiles(G.map, G.flooded, G.units, wraith, wraith.moveLeft);
    const path = pathTo(reachable, plan.moveTo.x, plan.moveTo.y);
    if (path.length > 1) await animateMove(wraith, path);
    wraith.moveLeft = 0;
  }
  refreshPanels();
  if (plan.target && plan.target.alive) {
    await sleep(320);
    await resolveStrike(wraith, plan.target, wraith.atk, wraith.range);
    await maybeCounter(wraith, plan.target);
  } else {
    logLine('☁ ' + wraith.title + ' drifts closer…');
  }
  wraith.acted = true;
  refreshPanels();
}
function activeReachable() {
  if (!G.active || G.active.side !== 'warden') return new Map();
  return reachableTiles(G.map, G.flooded, G.units, G.active, G.active.moveLeft);
}
function selectedAbility() {
  if (!G.active) return null;
  return G.active.abilities.find(a => a.id === G.selected) || null;
}
async function playerMoveTo(x, y) {
  const unit = G.active;
  const reachable = activeReachable();
  const node = reachable.get(x + ',' + y);
  if (!node || (x === unit.x && y === unit.y)) return;
  G.busy = true;
  await animateMove(unit, pathTo(reachable, x, y));
  unit.moveLeft -= node.cost;
  G.busy = false;
  logLine(unit.name + ' moves to ' + terrainAt(G.map, x, y).name.toLowerCase() + ' (' + unit.moveLeft + ' move left).');
  refreshPanels();
}
async function playerBasicAttack(target) {
  const unit = G.active;
  if (unit.acted) return;
  const forecast = forecastAttack(G.map, G.units, unit, target, unit.atk, unit.range);
  if (!forecast.inRange || !forecast.sight) { logLine('⚠ ' + target.name + ' is out of range or sight.', 'bad'); return; }
  G.busy = true;
  unit.acted = true;
  await resolveStrike(unit, target, unit.atk, unit.range);
  await maybeCounter(unit, target);
  G.busy = false;
  if (!checkBattleEnd()) refreshPanels();
}
async function playerUseAbility(ability, targetTile, targetUnit) {
  const unit = G.active;
  if (unit.acted || ability.readyIn > 0) return;
  G.busy = true;
  if (ability.kind === 'shield') {
    unit.shield += ability.power;
    for (const ally of wardens()) if (ally.id !== unit.id && manhattan(ally.x, ally.y, unit.x, unit.y) === 1) ally.shield += 4;
    floater(unit, '🛡 +' + ability.power, '#9fd8e8', true); sfx.shield();
    logLine('🛡 ' + unit.name + ' raises the Shield Wall.', 'good');
  } else if (ability.kind === 'rally') {
    for (const ally of wardens()) { ally.moveLeft += ability.power; ally.rallyBonus = (ally.rallyBonus || 0) + ability.power; }
    sfx.bell(); floater(unit, '🔔 RALLY +2 move', '#ffd98a', true);
    logLine('🔔 Bram tolls the bell — every warden +2 move.', 'gold');
  } else if (ability.kind === 'heal' && targetUnit) {
    targetUnit.hp = Math.min(targetUnit.maxHp, targetUnit.hp + ability.power);
    floater(targetUnit, '✚ +' + ability.power, '#b8e986', true); sfx.heal(); burst(targetUnit, '#b8e986', 14);
    logLine('✚ ' + unit.name + ' mends ' + targetUnit.name + ' for ' + ability.power + '.', 'good');
  } else if (ability.kind === 'mark' && targetUnit) {
    targetUnit.statuses.marked = 2;
    floater(targetUnit, '◎ MARKED', '#ffd98a', true); sfx.select();
    logLine('◎ ' + targetUnit.name + ' is Marked — focus fire at +20%!', 'gold');
  } else if (ability.kind === 'teleport' && targetTile) {
    burst(unit, '#ffe9bb', 18);
    unit.x = targetTile.x; unit.y = targetTile.y;
    burst(unit, '#ffe9bb', 18); sfx.bell();
    logLine('💨 ' + unit.name + ' wind-steps across the water.');
    unit.acted = false; // blink is free of the action, cooldown is the price
    ability.readyIn = ability.cooldown;
    G.selected = 'move'; G.busy = false; refreshPanels(); return;
  } else if (ability.kind === 'aoe' && targetTile) {
    sfx.shoot(); G.shake = 8;
    const victims = G.units.filter(u => u.alive && Math.abs(u.x - targetTile.x) <= 1 && Math.abs(u.y - targetTile.y) <= 1);
    for (const victim of victims) {
      const result = applyDamage(victim, Math.max(1, ability.power - victim.def));
      floater(victim, '🌊 −' + result.dealt, '#9fd8e8'); burst(victim, '#9fd8e8', 12);
      if (result.killed) onDeath(victim, unit);
    }
    logLine('🌊 ' + unit.name + '\u2019s Surge crashes over ' + victims.length + ' units!', 'good');
  } else if (ability.kind === 'aoe-self') {
    sfx.strike(); G.shake = 10;
    const victims = wraiths().filter(u => manhattan(u.x, u.y, unit.x, unit.y) === 1);
    for (const victim of victims) {
      const result = applyDamage(victim, Math.max(1, ability.power - victim.def));
      victim.statuses.slowed = 2;
      floater(victim, '💥 −' + result.dealt + ' slowed', '#ffb347'); burst(victim, '#d9c9a8', 14);
      if (result.killed) onDeath(victim, unit);
    }
    logLine('💥 Quake! ' + victims.length + ' wraiths staggered and slowed.', 'good');
  } else if (ability.kind === 'damage' && targetUnit) {
    const hits = ability.hits || 1;
    for (let h = 0; h < hits && targetUnit.alive; h++) {
      await resolveStrike(unit, targetUnit, ability.power, ability.range, { status: ability.status, push: ability.push });
      if (h + 1 < hits) await sleep(300);
    }
    await maybeCounter(unit, targetUnit);
  } else { G.busy = false; return; }
  unit.acted = true;
  ability.readyIn = ability.cooldown;
  G.selected = 'move';
  G.busy = false;
  if (!checkBattleEnd()) refreshPanels();
}
function playerChannel() {
  const unit = G.active;
  const key = unit.x + ',' + unit.y;
  if (tileChar(G.map, unit.x, unit.y) !== 'L' || G.litShrines.has(key) || unit.acted) return;
  G.litShrines.add(key);
  unit.acted = true;
  sfx.bell(); burst(unit, '#ffd98a', 30);
  floater(unit, '✦ SHRINE LIT ' + G.litShrines.size + '/2', '#ffd98a', true);
  logLine('✦ ' + unit.name + ' lights the shrine! (' + G.litShrines.size + '/2)', 'gold');
  if (!checkBattleEnd()) refreshPanels();
}
function endPlayerTurn() {
  if (!G.active || G.active.side !== 'warden' || G.busy) return;
  G.active.acted = true;
  advanceTurn();
}
// ---------- panels ----------
function ribbonHtml() {
  const chips = G.order.map((id, i) => {
    const unit = G.units.find(u => u.id === id);
    if (!unit || !unit.alive) return '';
    const cls = 'ribbon-chip ' + (unit.side === 'warden' ? 'ally' : 'enemy') +
      (i === G.turnIndex ? ' active' : i < G.turnIndex ? ' done' : '');
    return '<span class="' + cls + '"><span class="dot">' + unit.glyph + '</span>' + unit.name + ' ' + unit.hp + '♥</span>';
  }).filter(Boolean);
  return '<span class="ribbon-label">TURN<br>ORDER</span>' + chips.join('<span class="ribbon-arrow">›</span>');
}
function unitCardHtml(unit) {
  if (!unit) return '<h3>—</h3>';
  const statuses = Object.keys(unit.statuses).map(k => STATUS_INFO[k].icon + ' ' + STATUS_INFO[k].label).join(' · ');
  const frac = Math.max(0, unit.hp / unit.maxHp * 100);
  return '<h3>' + unit.glyph + ' ' + unit.name + ' <span style="font-size:14px;color:#9fd8e8">Lv ' + unit.level + '</span></h3>' +
    '<div class="class-line">' + unit.title + ' · ' + terrainAt(G.map, unit.x, unit.y).name +
    (terrainAt(G.map, unit.x, unit.y).height ? ' (height +10% hit, +2 dmg)' : '') +
    (terrainAt(G.map, unit.x, unit.y).cover ? ' (cover −' + terrainAt(G.map, unit.x, unit.y).cover + '% to be shot)' : '') + '</div>' +
    '<div class="hpbar"><div class="hpfill' + (frac < 35 ? ' low' : '') + '" style="width:' + frac + '%"></div></div>' +
    '<div class="hptext"><span>HP ' + unit.hp + '/' + unit.maxHp + (unit.shield ? ' · 🛡 ' + unit.shield : '') + '</span>' +
    '<span>' + (unit.side === 'warden' ? 'Move ' + unit.moveLeft + '/' + unit.move + ' · ' + (unit.acted ? 'acted ✓' : 'action ready') : 'enemy') + '</span></div>' +
    '<div class="stat-grid"><div><b>' + unit.atk + '</b>ATK</div><div><b>' + unit.def + '</b>ARMOUR</div>' +
    '<div><b>' + unit.range[0] + '–' + unit.range[1] + '</b>RANGE</div><div><b>' + unit.crit + '%</b>CRIT</div></div>' +
    '<div class="status-row">' + (statuses || '&nbsp;') + '</div>';
}
function actionBarHtml() {
  const unit = G.active;
  if (!unit || unit.side !== 'warden') return '<button class="action-btn" disabled><span class="ab-name">☁ Wraith turn…</span><div class="ab-desc">Watch the ribbon: your next warden is coming.</div></button>';
  const buttons = [];
  buttons.push('<button class="action-btn' + (G.selected === 'move' ? ' selected' : '') + '" data-action="move">' +
    '<span class="ab-name">👣 Move / Strike</span> <span class="ab-meta">blue = move · red = in range</span>' +
    '<div class="ab-desc">Click blue to move, click a wraith in range to strike (' + unit.atk + ' dmg, ' + unit.hit + '% base).</div></button>');
  unit.abilities.forEach((ability, i) => {
    const ready = ability.readyIn <= 0 && !unit.acted;
    buttons.push('<button class="action-btn' + (G.selected === ability.id ? ' selected' : '') + '" data-action="' + ability.id + '"' + (ready ? '' : ' disabled') + '>' +
      '<span class="ab-name">' + (i + 2) + ' · ' + ability.name + '</span> <span class="ab-meta">range ' + ability.range[0] + '–' + ability.range[1] +
      (ability.readyIn > 0 ? ' · ⏳ ' + ability.readyIn : ' · ready') + '</span>' +
      '<div class="ab-desc">' + ability.desc + '</div></button>');
  });
  const onShrine = tileChar(G.map, unit.x, unit.y) === 'L' && !G.litShrines.has(unit.x + ',' + unit.y);
  if (G.map.objectiveKind === 'capture')
    buttons.push('<button class="action-btn" data-action="channel"' + (onShrine && !unit.acted ? '' : ' disabled') + '>' +
      '<span class="ab-name">✦ Channel Shrine</span> <span class="ab-meta">' + G.litShrines.size + '/2 lit</span>' +
      '<div class="ab-desc">Stand on a lantern shrine (L) and spend your action to light it.</div></button>');
  buttons.push('<button class="action-btn" data-action="wait"><span class="ab-name">⏭ End Turn</span> <span class="ab-meta">Space</span>' +
    '<div class="ab-desc">Done? The next unit in the ribbon acts.</div></button>');
  return buttons.join('');
}
function forecastHtml() {
  const unit = G.active;
  if (!unit || !G.hover) return '<h4>FORECAST</h4><div class="forecast-why">Hover a wraith to preview hit %, damage, crit and counterattack — with every modifier named, before you commit.</div>';
  const target = unitAt(G.hover.x, G.hover.y);
  const ability = selectedAbility();
  if (ability && ability.kind === 'aoe') {
    const victims = G.units.filter(u => u.alive && Math.abs(u.x - G.hover.x) <= 1 && Math.abs(u.y - G.hover.y) <= 1);
    return '<h4>FORECAST · ' + ability.name.toUpperCase() + '</h4><div class="forecast-main">🌊 <b class="dmg">' + ability.power + ' dmg</b> to ' + victims.length + ' units</div>' +
      '<div class="forecast-why">' + victims.map(v => (v.side === 'warden' ? '⚠ ' : '☠ ') + v.name + ' ' + v.hp + '♥').join(' · ') + '<br>Armour reduces each hit. No miss roll — the sea does not miss.</div>';
  }
  if (ability && ability.kind === 'heal' && target && target.side === 'warden')
    return '<h4>FORECAST · MEND</h4><div class="forecast-main">✚ <b class="hit">+' + ability.power + ' HP</b> → ' + target.name + '</div><div class="forecast-why">' + target.hp + '♥ → ' + Math.min(target.maxHp, target.hp + ability.power) + '♥. Cooldown ' + ability.cooldown + '.</div>';
  if (ability && ability.kind === 'mark' && target && target.side === 'wraith')
    return '<h4>FORECAST · MARK PREY</h4><div class="forecast-main">◎ <b class="hit">+20% hit</b> for every warden</div><div class="forecast-why">' + target.name + ' is marked for 2 rounds. Combine with Flurry or a high-ground shot.</div>';
  if (target && target.side === 'wraith' && unit.side === 'warden') {
    const power = ability && ability.kind === 'damage' ? ability.power : unit.atk;
    const range = ability && ability.kind === 'damage' ? ability.range : unit.range;
    const f = forecastAttack(G.map, G.units, unit, target, power, range);
    if (!f.inRange) return '<h4>FORECAST</h4><div class="forecast-main">⚠ Out of range</div><div class="forecast-why">' + target.name + ' is ' + f.dist + ' tiles away; ' + unit.name + ' reaches ' + range[0] + '–' + range[1] + '. Move first — blue tiles.</div>';
    if (!f.sight) return '<h4>FORECAST</h4><div class="forecast-main">⚠ No line of sight</div><div class="forecast-why">Reef or wreck blocks the shot. Reposition for a clear lane.</div>';
    const why = f.reasons.map(r => r.sign === 0 ? 'base ' + r.value + '%' :
      '<span class="' + (r.sign > 0 ? 'plus' : 'minus') + '">' + (r.value > 0 ? '+' : '') + r.value + ' ' + r.label + '</span>').join(' · ');
    return '<h4>FORECAST · ' + unit.name + ' → ' + target.name + '</h4>' +
      '<div class="forecast-main"><b class="hit">' + f.hit + '% hit</b> · <b class="dmg">' + f.damage + ' dmg</b> · ' + f.crit + '% crit (' + f.critDamage + ')</div>' +
      '<div class="forecast-why">' + why + (f.dmgNotes.length ? '<br>Damage: ' + f.dmgNotes.join(', ') : '') +
      '<br>' + target.name + ' ' + target.hp + '♥' + (target.shield ? ' 🛡' + target.shield : '') +
      (f.damage >= target.hp + target.shield ? ' — <span class="plus">LETHAL on hit</span>' : '') +
      (f.counter ? '<br>↩ Counterattack: ' + f.counterDamage + ' dmg back if it survives.' : '<br>No counterattack from this range.') + '</div>';
  }
  const t = terrainAt(G.map, G.hover.x, G.hover.y);
  const flooded = G.flooded.has(G.hover.x + ',' + G.hover.y);
  return '<h4>TILE</h4><div class="forecast-main">' + (flooded ? '🌊 Flooded shallows' : t.name) + '</div>' +
    '<div class="forecast-why">' + (flooded ? 'Deep water this round — impassable until the tide drains.' :
      'Move cost ' + (t.passable ? t.moveCost : '— impassable') +
      (t.cover ? ' · cover −' + t.cover + '% to be shot' : '') +
      (t.height ? ' · high ground +10% hit, +2 dmg' : '') +
      (t.heals ? ' · heals wardens 3/turn' : '') +
      (target ? '<br>' + target.glyph + ' ' + target.name + ', ' + target.title + ' — ' + target.hp + '/' + target.maxHp + '♥' : '')) + '</div>';
}
function refreshPanels() {
  el('turn-ribbon').innerHTML = ribbonHtml();
  const focus = (G.hover && unitAt(G.hover.x, G.hover.y)) || G.active;
  el('unit-card').innerHTML = unitCardHtml(focus);
  el('action-bar').innerHTML = actionBarHtml();
  el('forecast-card').innerHTML = forecastHtml();
  updateRoundBanner();
  document.querySelectorAll('#action-bar .action-btn').forEach(btn => {
    btn.addEventListener('click', () => onActionButton(btn.dataset.action));
  });
}
function onActionButton(action) {
  ensureAudio(); startLanternPad();
  if (G.busy || !G.active || G.active.side !== 'warden') return;
  if (action === 'wait') { endPlayerTurn(); return; }
  if (action === 'channel') { playerChannel(); return; }
  if (action === 'move') { G.selected = 'move'; sfx.select(); refreshPanels(); return; }
  const ability = G.active.abilities.find(a => a.id === action);
  if (!ability) return;
  if (['shield', 'rally', 'aoe-self'].includes(ability.kind)) { playerUseAbility(ability, null, null); return; }
  G.selected = ability.id;
  sfx.select();
  logLine('◎ ' + ability.name + ' — click a target in range ' + ability.range[0] + '–' + ability.range[1] + '.');
  refreshPanels();
}
// ---------- input ----------
function tileFromEvent(event) {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor((event.clientX - rect.left) / TILE_W);
  const y = Math.floor((event.clientY - rect.top) / TILE_H);
  if (x < 0 || y < 0 || x >= 12 || y >= 9) return null;
  return { x, y };
}
canvas.addEventListener('mousemove', event => {
  const tile = tileFromEvent(event);
  if (tile && (!G.hover || tile.x !== G.hover.x || tile.y !== G.hover.y)) {
    G.hover = tile; G.cursor = tile;
    if (!G.shotMode) refreshPanels();
  }
});
canvas.addEventListener('click', async event => {
  ensureAudio(); startLanternPad();
  if (G.busy || G.screen !== 'battle' || !G.active || G.active.side !== 'warden') return;
  const tile = tileFromEvent(event);
  if (!tile) return;
  const unit = G.active;
  const target = unitAt(tile.x, tile.y);
  const ability = selectedAbility();
  if (ability) {
    const dist = manhattan(unit.x, unit.y, tile.x, tile.y);
    if (dist < ability.range[0] || dist > ability.range[1]) { logLine('⚠ Target outside ' + ability.name + ' range ' + ability.range[0] + '–' + ability.range[1] + '.', 'bad'); return; }
    if (ability.kind === 'teleport') {
      const t = terrainAt(G.map, tile.x, tile.y);
      if (!t.passable || G.flooded.has(tile.x + ',' + tile.y) || target) { logLine('⚠ Wind Step needs an empty, dry tile.', 'bad'); return; }
      await playerUseAbility(ability, tile, null); return;
    }
    if (ability.kind === 'aoe') { await playerUseAbility(ability, tile, null); return; }
    if (ability.kind === 'heal' && target && target.side === 'warden') { await playerUseAbility(ability, tile, target); return; }
    if ((ability.kind === 'damage' || ability.kind === 'mark') && target && target.side === 'wraith') { await playerUseAbility(ability, tile, target); return; }
    logLine('⚠ Pick a valid target for ' + ability.name + '.', 'bad');
    return;
  }
  if (target && target.side === 'wraith') { await playerBasicAttack(target); return; }
  if (target && target.side === 'warden' && target.id !== unit.id) {
    const idx = G.order.indexOf(target.id);
    if (idx > G.turnIndex) logLine(target.name + ' acts later in the ribbon — finish ' + unit.name + '\u2019s turn first (Space).');
    return;
  }
  await playerMoveTo(tile.x, tile.y);
});
document.addEventListener('keydown', event => {
  const key = event.key.toLowerCase();
  if (key === 'm') { logLine(toggleMute() ? '🔇 Sound off.' : '🔊 Sound on.'); return; }
  if (key === 'h') { showHelp(); return; }
  if (G.screen !== 'battle' || G.busy || !G.active || G.active.side !== 'warden') return;
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (moves[key]) {
    event.preventDefault();
    G.cursor = { x: Math.max(0, Math.min(11, G.cursor.x + moves[key][0])), y: Math.max(0, Math.min(8, G.cursor.y + moves[key][1])) };
    G.hover = G.cursor;
    refreshPanels();
  } else if (key === 'enter') {
    canvas.dispatchEvent(new MouseEvent('click', { clientX: canvas.getBoundingClientRect().left + G.cursor.x * TILE_W + 32, clientY: canvas.getBoundingClientRect().top + G.cursor.y * TILE_H + 31 }));
  } else if (key === ' ' || key === 'tab') {
    event.preventDefault();
    endPlayerTurn();
  } else if (key === 'escape') {
    G.selected = 'move'; refreshPanels();
  } else if (['1', '2', '3', '4'].includes(key)) {
    const actions = ['move', ...G.active.abilities.map(a => a.id)];
    const action = actions[Number(key) - 1];
    if (action) onActionButton(action);
  }
});
// ---------- overlays ----------
function showOverlay(html) {
  const overlay = el('overlay');
  overlay.innerHTML = '<div class="overlay-card">' + html + '</div>';
  overlay.classList.add('show');
}
function hideOverlay() { el('overlay').classList.remove('show'); el('overlay').innerHTML = ''; }
function showTitle() {
  G.screen = 'title';
  showOverlay('<h1>✦ LANTERNFALL<br>WARDENS</h1>' +
    '<p>The tide is eating the archipelago, one lantern at a time. Command five wardens on a grid of shallows, kelp and reef — flank the wraiths, take the high ground, read the forecast, and keep the light burning through 3 maps.</p>' +
    '<p style="font-size:14px">👣 blue = move · 🔴 red = strike range · the ribbon is the turn order<br>🌊 every other round the tide floods the shallows</p>' +
    '<button data-start="story">Story</button><button data-start="normal">▶ Campaign</button><button data-start="hard">Hard</button>' +
    '<br><button class="menu-btn ghost" data-help="1">How to play (H)</button>');
  document.querySelectorAll('[data-start]').forEach(btn => btn.addEventListener('click', () => {
    ensureAudio(); startLanternPad();
    G.difficulty = btn.dataset.start;
    G.screen = 'battle';
    hideOverlay();
    startMap(0);
  }));
  document.querySelector('[data-help]').addEventListener('click', showHelp);
}
function showHelp() {
  showOverlay('<h2>How to play</h2><p style="text-align:left;font-size:15px">' +
    '• Units act in <b>ribbon order</b> (speed). Each turn: <b>move</b> (blue tiles, terrain costs) + <b>one action</b>.<br>' +
    '• Hover any wraith: the <b>forecast</b> shows hit %, damage, crit, counter — and why. Kelp cover −20, high ground +10/+2, flanking +10 per ally, Marked +20.<br>' +
    '• Abilities combine: <b>Mark → Flurry</b>, <b>Soak → focus fire</b>, <b>Lantern Slam</b> shoves wraiths into reef and floodwater.<br>' +
    '• 🌊 Odd rounds flood the shallows — don\u2019t end your turn standing in them.<br>' +
    '• Keys: WASD/arrows + Enter, 1–4 actions, Space end turn, M mute, H help.</p>' +
    '<button data-close="1">Back to the light</button>');
  document.querySelector('[data-close]').addEventListener('click', () => {
    if (G.screen === 'title') showTitle(); else hideOverlay();
  });
}
function battleStats() {
  return 'Rounds ' + G.round + ' (par ' + G.map.parRounds + ') · wraiths slain ' + G.kills + ' · wardens fallen ' + G.losses +
    ' · survivors ' + wardens().map(u => u.name + ' ' + u.hp + '♥').join(', ');
}
function showVictory(flavour) {
  G.screen = 'victory';
  sfx.victory();
  const last = G.mapIndex >= MAPS.length - 1;
  showOverlay('<h2>✦ VICTORY — ' + G.map.name + '</h2><p>' + flavour + '</p><p style="font-size:14.5px">' + battleStats() + '</p>' +
    (last ? '<p><b>The archipelago burns bright again. Campaign complete!</b></p><button data-next="restart">↻ New campaign</button>'
          : '<button data-next="next">▶ Next map: ' + MAPS[G.mapIndex + 1].name + '</button>') +
    '<button class="menu-btn ghost" data-next="replay">Replay map</button>');
  document.querySelectorAll('[data-next]').forEach(btn => btn.addEventListener('click', () => {
    const choice = btn.dataset.next;
    G.screen = 'battle';
    hideOverlay();
    startMap(choice === 'next' ? G.mapIndex + 1 : choice === 'restart' ? 0 : G.mapIndex);
    saveCampaign();
  }));
}
function showDefeat() {
  G.screen = 'defeat';
  sfx.defeat();
  showOverlay('<h2>🌊 THE LIGHT DROWNS</h2><p>Every warden has fallen on ' + G.map.name + '. The tide keeps what it takes — but lanterns can be relit.</p>' +
    '<p style="font-size:14.5px">' + battleStats() + '</p><button data-retry="1">↻ Retry ' + G.map.name + '</button>');
  document.querySelector('[data-retry]').addEventListener('click', () => {
    G.screen = 'battle'; hideOverlay(); startMap(G.mapIndex);
  });
}
// ---------- render loop ----------
function currentView(time) {
  const unit = G.active;
  let moveTiles = [], rangeTiles = [], aoeTiles = [], pathPreview = G.forcedPath;
  if (unit && unit.side === 'warden' && G.screen === 'battle') {
    const ability = selectedAbility();
    if (!ability) {
      moveTiles = [...activeReachable().values()].filter(n => !(n.x === unit.x && n.y === unit.y));
      rangeTiles = wraiths().filter(w => {
        const f = forecastAttack(G.map, G.units, unit, w, unit.atk, unit.range);
        return f.inRange && f.sight;
      }).map(w => ({ x: w.x, y: w.y }));
      if (!pathPreview && G.hover && !unitAt(G.hover.x, G.hover.y)) {
        const reachable = activeReachable();
        if (reachable.has(G.hover.x + ',' + G.hover.y)) pathPreview = pathTo(reachable, G.hover.x, G.hover.y);
      }
    } else if (ability.kind === 'aoe' && G.hover) {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++)
        aoeTiles.push({ x: G.hover.x + dx, y: G.hover.y + dy });
      rangeTiles = [];
    } else {
      rangeTiles = tilesInRange(G.map, unit.x, unit.y, ability.range[0], ability.range[1])
        .filter(t => { const occ = unitAt(t.x, t.y); return ability.kind === 'heal' ? occ && occ.side === 'warden' : ability.kind === 'teleport' ? !occ : occ && occ.side === 'wraith'; });
      if (ability.kind === 'teleport') moveTiles = rangeTiles, rangeTiles = [];
    }
  }
  return { map: G.map, units: G.units, flooded: G.flooded, litShrines: G.litShrines, time,
    moveTiles, rangeTiles, aoeTiles, hover: G.hover, activeId: unit && unit.id,
    pathPreview, floaters: G.floaters, particles: G.particles, projectiles: G.projectiles, shake: G.shake };
}
let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(50, now - lastFrame) / 1000;
  lastFrame = now;
  G.shake = Math.max(0, G.shake - dt * 26);
  for (const f of G.floaters) { f.y -= dt * 34; f.life -= dt; }
  G.floaters = G.floaters.filter(f => f.life > 0);
  for (const p of G.particles) { p.x += p.vx; p.y += p.vy; p.vy += dt * 2.4; p.life -= dt * 1.1; }
  G.particles = G.particles.filter(p => p.life > 0);
  drawBoard(ctx, currentView(now));
  requestAnimationFrame(frame);
}
// ---------- screenshot staging: deterministic mid-battle states ----------
// #shot1 move+range+forecast · #shot2 Surge AoE · #shot3 shrines+tide · #shot4 victory
function stageShot(which) {
  G.shotMode = true;
  G.screen = 'battle';
  hideOverlay();
  if (which === 'shot3') {
    startMap(1, 'shot3');
    G.round = 3; G.flooded = floodedTiles(G.map, 3);
    G.litShrines.add('3,1');
    const place = (name, x, y, hp) => { const u = G.units.find(v => v.name === name); u.x = x; u.y = y; if (hp) u.hp = hp; return u; };
    place('Maren', 10, 1, 29); place('Ilo', 6, 3, 26); place('Sef', 4, 4, 21);
    place('Tova', 5, 6, 25); place('Renn', 7, 5, 24);
    place('Lurker', 8, 3, 13); place('Archer', 11, 2, 17); place('Husk', 7, 4, 15);
    place('Wraith', 9, 6, 16); place('Brute', 11, 4, 30);
    G.units.find(u => u.name === 'Lurker').statuses.marked = 2;
    setActive('Maren');
    G.hover = { x: 10, y: 1 };
    G.log = [];
    logLine('🌊 Round 3: the tide floods the shallows. One shrine lit, one to go.');
    logLine('◎ Kelp Lurker is Marked — Ilo has the shot next.');
    logLine('✦ Maren stands on the second shrine — Channel to win!', 'gold');
  } else if (which === 'shot4') {
    startMap(2, 'shot4');
    G.round = 8; G.kills = 7; G.losses = 0;
    for (const w of wraiths()) { w.alive = false; w.hp = 0; }
    const place = (name, x, y, hp) => { const u = G.units.find(v => v.name === name); u.x = x; u.y = y; u.hp = hp; return u; };
    place('Maren', 7, 3, 22); place('Renn', 8, 3, 19); place('Ilo', 5, 2, 26);
    place('Sef', 6, 5, 17); place('Tova', 4, 4, 25);
    setActive('Renn');
    G.hover = { x: 8, y: 2 };
    G.log = [];
    logLine('✦ Every lantern on the reef burns again.', 'gold');
    logLine('☠ Renn\u2019s Flurry ends the Tide Tyrant — CRIT −21!', 'good');
    showVictory('The Tyrant dissolves into foam. Every lantern on the reef burns again.');
  } else {
    startMap(0, which);
    G.round = 4; G.flooded = floodedTiles(G.map, 4);
    const place = (name, x, y, hp) => { const u = G.units.find(v => v.name === name); u.x = x; u.y = y; if (hp) u.hp = hp; return u; };
    place('Maren', 6, 4, 27); place('Sef', 4, 5, 24); place('Ilo', 7, 3, 26);
    place('Tova', 3, 5, 20); place('Renn', 6, 6, 23);
    place('Husk', 8, 4, 14); place('Lurker', 8, 6, 18); place('Archer', 9, 3, 17);
    place('Wraith', 9, 5, 11); place('Brute', 10, 4, 31);
    const husks = G.units.filter(u => u.name === 'Husk');
    if (husks[1]) { husks[1].x = 9; husks[1].y = 7; husks[1].hp = 20; }
    G.units.find(u => u.name === 'Brute').statuses.soaked = 2;
    G.units.find(u => u.name === 'Wraith').statuses.marked = 2;
    G.units.find(u => u.name === 'Maren').shield = 8;
    if (which === 'shot2') {
      const sef = G.units.find(u => u.name === 'Sef');
      sef.x = 7; sef.y = 5;
      setActive('Sef');
      G.selected = 'surge';
      G.hover = { x: 9, y: 4 };
      G.log = [];
      logLine('◎ Mist Wraith is Marked; Maw Brute is Soaked (+3 per hit).');
      logLine('🛡 Maren holds the line behind an 8-point Shield Wall.');
      logLine('🌊 Surge preview: 4 wraiths in the patch — no warden in the splash.', 'gold');
    } else {
      setActive('Ilo');
      G.hover = { x: 9, y: 5 };
      const reachable = activeReachable();
      G.forcedPath = pathTo(reachable, 6, 1);
      G.log = [];
      logLine('🌊 Round 4: tide drained — shallows are passable again.');
      logLine('🛡 Maren holds the shallows behind an 8-point Shield Wall.');
      logLine('◎ Ilo marked the Mist Wraith — Mark +20 beats its mist evasive −15.', 'gold');
    }
  }
  refreshPanels();
}
function setActive(name) {
  const unit = G.units.find(u => u.name === name);
  G.order = [unit.id, ...G.order.filter(id => id !== unit.id)];
  G.turnIndex = 0;
  G.active = unit;
  unit.moveLeft = unit.move;
  unit.acted = false;
}
loadCampaign();
const shot = location.hash.replace('#', '');
if (['shot1', 'shot2', 'shot3', 'shot4'].includes(shot)) stageShot(shot);
else { startMap(0); showTitle(); }
requestAnimationFrame(frame);
