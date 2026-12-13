// Wraith AI: every legal move+attack is scored, not scripted. Brains differ:
// brawlers take the best trade, flankers hunt flank bonuses and the wounded,
// snipers keep their distance band, the Tyrant focuses whoever can hurt it.
import { reachableTiles, manhattan, hasLineOfSight } from './pathfinding-astar.js';
import { forecastAttack, flankCount } from './combat-forecast.js';
import { terrainAt } from './terrain-and-maps.js';
export function scoreTarget(map, units, wraith, target, fromX, fromY) {
  const ghost = { ...wraith, x: fromX, y: fromY };
  const f = forecastAttack(map, units, ghost, target, wraith.atk, wraith.range);
  if (!f.inRange || !f.sight) return null;
  const expected = (f.hit / 100) * f.damage + (f.crit / 100) * (f.critDamage - f.damage);
  let score = expected * 2;
  if (f.damage >= target.hp + target.shield) score += 60;               // secure the kill
  score += (1 - target.hp / target.maxHp) * 18;                          // finish the wounded
  if (target.title.includes('Alchemist')) score += 10;                   // kill the healer
  if (target.title.includes('Ranger')) score += 6;
  if (f.counter) score -= f.counterDamage * 0.7;                         // respect the counter
  const ground = terrainAt(map, fromX, fromY);
  if (ground.height) score += 5;
  if (ground.cover) score += 4;
  if (wraith.brain === 'flanker') score += flankCount(units, ghost, target) * 9;
  if (wraith.brain === 'sniper') score -= Math.max(0, 3 - f.dist) * 7;   // stay at range
  if (wraith.brain === 'tyrant') score += target.atk * 1.2;
  return { score, forecast: f, target };
}
export function planWraithTurn(map, flooded, units, wraith) {
  const wardens = units.filter(u => u.alive && u.side === 'warden');
  const reachable = reachableTiles(map, flooded, units, wraith, wraith.moveLeft);
  let best = null;
  for (const node of reachable.values()) {
    for (const target of wardens) {
      const scored = scoreTarget(map, units, wraith, target, node.x, node.y);
      if (!scored) continue;
      const total = scored.score - node.cost * 0.4;
      if (!best || total > best.total) best = { total, moveTo: { x: node.x, y: node.y }, target, forecast: scored.forecast };
    }
  }
  if (best) return best;
  // No attack reachable: advance on the nearest warden, preferring cover.
  let advance = null;
  for (const node of reachable.values()) {
    const nearest = Math.min(...wardens.map(w => manhattan(node.x, node.y, w.x, w.y)));
    const ground = terrainAt(map, node.x, node.y);
    const value = -nearest * 3 + (ground.cover ? 2 : 0) + (ground.height ? 2 : 0) - node.cost * 0.2;
    if (!advance || value > advance.value) advance = { value, moveTo: { x: node.x, y: node.y }, target: null };
  }
  return advance || { moveTo: { x: wraith.x, y: wraith.y }, target: null };
}
export function wraithCanSee(map, wraith, target) {
  return manhattan(wraith.x, wraith.y, target.x, target.y) <= wraith.range[1] &&
    hasLineOfSight(map, wraith.x, wraith.y, target.x, target.y);
}
