// A* pathfinding + Dijkstra reachable-set over terrain move costs.
// Occupied tiles block passage for enemies, are pass-through for allies,
// and are never a legal destination. Flooded shallows are deep water.
import { terrainAt } from './terrain-and-maps.js';
const key = (x, y) => x + ',' + y;
export function manhattan(ax, ay, bx, by) { return Math.abs(ax - bx) + Math.abs(ay - by); }
export function tilePassable(map, flooded, x, y) {
  const t = terrainAt(map, x, y);
  if (!t || !t.passable) return false;
  if (flooded.has(key(x, y))) return false;
  return true;
}
export function reachableTiles(map, flooded, units, unit, budget) {
  const occupied = new Map(units.filter(u => u.alive).map(u => [key(u.x, u.y), u]));
  const best = new Map([[key(unit.x, unit.y), { x: unit.x, y: unit.y, cost: 0, from: null }]]);
  const queue = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (cur.cost > best.get(key(cur.x, cur.y)).cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!tilePassable(map, flooded, nx, ny)) continue;
      const blocker = occupied.get(key(nx, ny));
      if (blocker && blocker.side !== unit.side) continue;
      const cost = cur.cost + terrainAt(map, nx, ny).moveCost;
      if (cost > budget) continue;
      const known = best.get(key(nx, ny));
      if (!known || cost < known.cost) {
        best.set(key(nx, ny), { x: nx, y: ny, cost, from: key(cur.x, cur.y) });
        queue.push({ x: nx, y: ny, cost });
      }
    }
  }
  for (const [k, node] of best) {
    const occ = occupied.get(k);
    if (occ && occ.id !== unit.id) best.delete(k);
  }
  return best;
}
export function pathTo(reachable, x, y) {
  const path = [];
  let node = reachable.get(key(x, y));
  while (node) { path.unshift({ x: node.x, y: node.y }); node = node.from ? reachable.get(node.from) : null; }
  return path;
}
export function astarPath(map, flooded, units, unit, goalX, goalY) {
  const occupied = new Set(units.filter(u => u.alive && u.id !== unit.id).map(u => key(u.x, u.y)));
  const open = [{ x: unit.x, y: unit.y, g: 0, f: manhattan(unit.x, unit.y, goalX, goalY), from: null }];
  const seen = new Map([[key(unit.x, unit.y), open[0]]]);
  while (open.length) {
    open.sort((a, b) => a.f - b.f);
    const cur = open.shift();
    if (cur.x === goalX && cur.y === goalY) {
      const path = [];
      let node = cur;
      while (node) { path.unshift({ x: node.x, y: node.y }); node = node.from; }
      return path;
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!tilePassable(map, flooded, nx, ny) || occupied.has(key(nx, ny))) continue;
      const g = cur.g + terrainAt(map, nx, ny).moveCost;
      const known = seen.get(key(nx, ny));
      if (known && known.g <= g) continue;
      const node = { x: nx, y: ny, g, f: g + manhattan(nx, ny, goalX, goalY), from: cur };
      seen.set(key(nx, ny), node);
      open.push(node);
    }
  }
  return null;
}
export function hasLineOfSight(map, ax, ay, bx, by) {
  let x = ax, y = ay;
  const dx = Math.abs(bx - ax), dy = Math.abs(by - ay);
  const sx = ax < bx ? 1 : -1, sy = ay < by ? 1 : -1;
  let err = dx - dy, guard = 0;
  while ((x !== bx || y !== by) && guard++ < 64) {
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
    if (x === bx && y === by) break;
    const t = terrainAt(map, x, y);
    if (t && t.blocksSight) return false;
  }
  return true;
}
export function tilesInRange(map, x, y, minR, maxR) {
  const tiles = [];
  for (let ty = 0; ty < map.rows.length; ty++)
    for (let tx = 0; tx < map.rows[0].length; tx++) {
      const d = manhattan(x, y, tx, ty);
      if (d >= minR && d <= maxR) tiles.push({ x: tx, y: ty });
    }
  return tiles;
}
