// Combat forecast: the exact hit/damage math, shown to the player BEFORE
// committing, with every modifier named — so a miss always has a reason
// the log can quote back ("missed: kelp cover −20, height −10").
import { terrainAt } from './terrain-and-maps.js';
import { manhattan, hasLineOfSight } from './pathfinding-astar.js';
export function flankCount(units, attacker, defender) {
  return units.filter(u => u.alive && u.side === attacker.side && u.id !== attacker.id &&
    manhattan(u.x, u.y, defender.x, defender.y) === 1).length;
}
export function forecastAttack(map, units, attacker, defender, power, range) {
  const dist = manhattan(attacker.x, attacker.y, defender.x, defender.y);
  const inRange = dist >= range[0] && dist <= range[1];
  const sight = range[1] <= 1 || hasLineOfSight(map, attacker.x, attacker.y, defender.x, defender.y);
  const reasons = [];
  let hit = attacker.hit;
  reasons.push({ label: 'base accuracy', value: attacker.hit, sign: 0 });
  const atkGround = terrainAt(map, attacker.x, attacker.y);
  const defGround = terrainAt(map, defender.x, defender.y);
  if (atkGround.height > defGround.height) { hit += 10; reasons.push({ label: 'high ground', value: 10, sign: 1 }); }
  if (atkGround.height < defGround.height) { hit -= 10; reasons.push({ label: 'shooting uphill', value: -10, sign: -1 }); }
  if (defGround.cover && dist > 1) { hit -= defGround.cover; reasons.push({ label: defGround.name + ' cover', value: -defGround.cover, sign: -1 }); }
  const flanks = flankCount(units, attacker, defender);
  if (flanks > 0) { hit += flanks * 10; reasons.push({ label: 'flanked ×' + flanks, value: flanks * 10, sign: 1 }); }
  if (defender.statuses.marked) { hit += 20; reasons.push({ label: 'Marked', value: 20, sign: 1 }); }
  if (defender.evasive) { hit -= defender.evasive; reasons.push({ label: 'mist evasive', value: -defender.evasive, sign: -1 }); }
  hit = Math.max(5, Math.min(100, hit));
  let damage = Math.max(1, power - defender.def);
  const dmgNotes = [];
  if (atkGround.height > defGround.height) { damage += 2; dmgNotes.push('+2 high ground'); }
  if (defender.statuses.soaked) { damage += 3; dmgNotes.push('+3 Soaked'); }
  if (defender.def) dmgNotes.push('−' + defender.def + ' armour');
  const critDamage = Math.floor(damage * 1.6);
  const counter = defender.alive && dist >= defender.range[0] && dist <= defender.range[1] &&
    (defender.range[1] <= 1 || hasLineOfSight(map, defender.x, defender.y, attacker.x, attacker.y));
  return { inRange, sight, dist, hit, damage, crit: attacker.crit, critDamage, reasons, dmgNotes, counter,
    counterDamage: counter ? Math.max(1, defender.atk - attacker.def) : 0 };
}
export function explainMiss(forecast, roll) {
  const negatives = forecast.reasons.filter(r => r.sign < 0).map(r => r.label + ' ' + r.value);
  const base = 'rolled ' + roll + ' vs ' + forecast.hit + '%';
  return negatives.length ? base + ' — ' + negatives.join(', ') : base;
}
export function applyDamage(defender, amount) {
  let remaining = amount, absorbed = 0;
  if (defender.shield > 0) {
    absorbed = Math.min(defender.shield, remaining);
    defender.shield -= absorbed;
    remaining -= absorbed;
  }
  defender.hp -= remaining;
  if (defender.hp <= 0) { defender.hp = 0; defender.alive = false; }
  return { dealt: remaining, absorbed, killed: !defender.alive };
}
