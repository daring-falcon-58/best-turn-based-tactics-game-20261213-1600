// Canvas renderer: beveled terrain tiles with painted detail, translucent
// move/range overlays that never hide the board, distinct unit silhouettes
// with HP bars and status pips, projectiles, damage numbers, screen shake.
export const TILE_W = 64, TILE_H = 62;
const TERRAIN_PAINT = {
  '.': ['#b39468', '#967950'], ',': ['#3f7f8f', '#2c6474'], '~': ['#123d5c', '#0a2c48'],
  'K': ['#35603f', '#26492e'], 'R': ['#5f6f73', '#46545a'], '^': ['#7d6c4f', '#5f5138'],
  'L': ['#9a7a4c', '#7d6238'], '=': ['#7d5c38', '#5f4527'], '#': ['#423830', '#302922'],
};
function tileHash(x, y) { let h = (x * 374761393 + y * 668265263) >>> 0; h = Math.imul(h ^ (h >> 13), 1274126177); return ((h ^ (h >> 16)) >>> 0) / 4294967296; }
function drawTerrainTile(ctx, ch, x, y, flooded, time, lit) {
  const px = x * TILE_W, py = y * TILE_H;
  const [light, dark] = flooded ? TERRAIN_PAINT['~'] : TERRAIN_PAINT[ch];
  const grad = ctx.createLinearGradient(px, py, px, py + TILE_H);
  grad.addColorStop(0, light); grad.addColorStop(1, dark);
  ctx.fillStyle = grad;
  ctx.fillRect(px, py, TILE_W, TILE_H);
  const r = tileHash(x, y);
  ctx.save();
  ctx.beginPath(); ctx.rect(px, py, TILE_W, TILE_H); ctx.clip();
  if (ch === '~' || ch === ',' || flooded) {
    ctx.strokeStyle = 'rgba(190,235,245,0.5)'; ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) {
      const wy = py + 12 + i * 18 + Math.sin(time / 700 + x + i) * 2;
      ctx.beginPath();
      for (let s = 0; s <= 4; s++) ctx.lineTo(px + 6 + s * 13, wy + Math.sin(s * 1.7 + r * 9) * 2.4);
      ctx.stroke();
    }
  }
  if (ch === 'K') {
    for (let i = 0; i < 6; i++) {
      const kx = px + 8 + tileHash(x * 7 + i, y) * 48, kh = 20 + tileHash(x, y * 5 + i) * 22;
      ctx.strokeStyle = i % 2 ? '#5a9a63' : '#79b877'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(kx, py + TILE_H - 4);
      ctx.quadraticCurveTo(kx + Math.sin(time / 900 + i) * 4, py + TILE_H - kh * 0.6, kx + 3, py + TILE_H - kh);
      ctx.stroke();
    }
  }
  if (ch === 'R' || ch === '#') {
    ctx.fillStyle = ch === 'R' ? '#7d8f93' : '#5a4f43';
    for (let i = 0; i < 4; i++) {
      const rx = px + 6 + tileHash(x + i * 3, y) * 40, ry = py + 22 + tileHash(x, y + i * 4) * 26;
      ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx + 9, ry - 15 - r * 8); ctx.lineTo(rx + 19, ry); ctx.closePath(); ctx.fill();
    }
  }
  if (ch === '^') {
    ctx.fillStyle = 'rgba(255,240,200,0.35)';
    ctx.beginPath(); ctx.moveTo(px + 10, py + TILE_H - 8); ctx.lineTo(px + 32, py + 10); ctx.lineTo(px + 54, py + TILE_H - 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8dcc0'; ctx.beginPath(); ctx.moveTo(px + 25, py + 22); ctx.lineTo(px + 32, py + 10); ctx.lineTo(px + 39, py + 22); ctx.closePath(); ctx.fill();
  }
  if (ch === '=') {
    ctx.strokeStyle = 'rgba(40,26,14,0.65)'; ctx.lineWidth = 2;
    for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(px + i * 16, py + 3); ctx.lineTo(px + i * 16, py + TILE_H - 3); ctx.stroke(); }
    ctx.fillStyle = 'rgba(255,230,180,0.25)'; ctx.fillRect(px, py + 4, TILE_W, 4); ctx.fillRect(px, py + TILE_H - 8, TILE_W, 4);
  }
  if (ch === '.') {
    ctx.fillStyle = 'rgba(90,70,40,0.35)';
    for (let i = 0; i < 5; i++) ctx.fillRect(px + 6 + tileHash(x * 3 + i, y) * 50, py + 8 + tileHash(x, y * 3 + i) * 44, 3, 2);
  }
  if (ch === 'L') {
    const glow = ctx.createRadialGradient(px + 32, py + 30, 2, px + 32, py + 30, 34);
    glow.addColorStop(0, lit ? 'rgba(255,205,110,0.95)' : 'rgba(255,180,90,0.45)');
    glow.addColorStop(1, 'rgba(255,180,90,0)');
    ctx.fillStyle = glow; ctx.fillRect(px, py, TILE_W, TILE_H);
    ctx.fillStyle = '#3a2c18'; ctx.fillRect(px + 29, py + 16, 6, 34);
    ctx.fillStyle = lit ? '#ffe2a0' : '#c9a86a';
    ctx.beginPath(); ctx.arc(px + 32, py + 14, 8 + Math.sin(time / 300) * 0.8, 0, 7); ctx.fill();
    ctx.strokeStyle = '#3a2c18'; ctx.lineWidth = 2; ctx.strokeRect(px + 24, py + 5, 16, 18);
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(8,26,36,0.55)'; ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE_W - 1, TILE_H - 1);
  ctx.strokeStyle = 'rgba(255,244,214,0.13)';
  ctx.beginPath(); ctx.moveTo(px + 1, py + 1); ctx.lineTo(px + TILE_W - 1, py + 1); ctx.stroke();
}
function drawUnitSilhouette(ctx, unit, cx, cy, time, active) {
  const bob = Math.sin(time / 480 + unit.x * 2 + unit.y) * 1.6;
  const s = unit.boss ? 1.45 : 1.14;
  ctx.save(); ctx.translate(cx, cy + bob); ctx.scale(s, s);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(0, 20 - bob, 17, 5.5, 0, 0, 7); ctx.fill();
  if (active) {
    ctx.strokeStyle = 'rgba(255,205,110,' + (0.75 + Math.sin(time / 220) * 0.25) + ')'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(0, 19 - bob, 21, 7.5, 0, 0, 7); ctx.stroke();
  }
  // cloak body — a distinct bell silhouette per side
  ctx.fillStyle = unit.cloak;
  ctx.beginPath();
  ctx.moveTo(-13, 19); ctx.quadraticCurveTo(-14, -4, -6, -12); ctx.lineTo(6, -12);
  ctx.quadraticCurveTo(14, -4, 13, 19); ctx.quadraticCurveTo(0, 14, -13, 19); ctx.fill();
  ctx.fillStyle = unit.color;
  ctx.beginPath(); ctx.arc(0, -16, 8.5, 0, 7); ctx.fill();           // head / hood glow
  ctx.fillStyle = 'rgba(20,30,36,0.85)';
  ctx.beginPath(); ctx.arc(-3, -16, 1.7, 0, 7); ctx.arc(3, -16, 1.7, 0, 7); ctx.fill();
  ctx.strokeStyle = unit.color; ctx.lineWidth = 3; ctx.lineCap = 'round';
  const t = unit.title;
  if (t.includes('Knight') || t.includes('Brute')) {                 // shield + blade
    ctx.fillStyle = '#c9d4d8'; ctx.beginPath(); ctx.moveTo(-19, -8); ctx.lineTo(-9, -11); ctx.lineTo(-9, 8); ctx.lineTo(-19, 12); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(11, 2); ctx.lineTo(22, -16); ctx.stroke();
  } else if (t.includes('Ranger') || t.includes('Archer')) {          // bow
    ctx.beginPath(); ctx.arc(14, -4, 13, -1.2, 1.2); ctx.stroke();
    ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(18.5, -16); ctx.lineTo(18.5, 8); ctx.stroke();
  } else if (t.includes('Tidecaller') || t.includes('Wraith') || t.includes('TYRANT')) { // staff + orb
    ctx.beginPath(); ctx.moveTo(13, 16); ctx.lineTo(16, -20); ctx.stroke();
    ctx.fillStyle = unit.side === 'warden' ? '#bdeffc' : '#ffb3d8';
    ctx.beginPath(); ctx.arc(16, -23, 5.5, 0, 7); ctx.fill();
  } else if (t.includes('Alchemist')) {                               // bell + flask
    ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(14, -2, 7, 3.4, 6.0); ctx.lineTo(21, 6); ctx.lineTo(7, 6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#b8e986'; ctx.beginPath(); ctx.arc(-14, 6, 5.5, 0, 7); ctx.fill();
  } else if (t.includes('Duelist') || t.includes('Lurker')) {         // twin blades
    ctx.beginPath(); ctx.moveTo(-11, 4); ctx.lineTo(-22, -12); ctx.moveTo(11, 4); ctx.lineTo(22, -12); ctx.stroke();
  } else if (t.includes('Herald')) {                                  // hammer
    ctx.beginPath(); ctx.moveTo(10, 12); ctx.lineTo(18, -10); ctx.stroke();
    ctx.fillStyle = '#c9d4d8'; ctx.fillRect(11, -20, 16, 11);
  } else {                                                            // husk claws
    ctx.beginPath(); ctx.moveTo(-11, 6); ctx.lineTo(-20, 14); ctx.moveTo(11, 6); ctx.lineTo(20, 14); ctx.stroke();
  }
  if (unit.side === 'warden') {                                       // lantern at the hip
    const glow = ctx.createRadialGradient(-15, 12, 1, -15, 12, 13);
    glow.addColorStop(0, 'rgba(255,210,120,0.9)'); glow.addColorStop(1, 'rgba(255,210,120,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(-15, 12, 13, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffe2a0'; ctx.fillRect(-18, 8, 6, 8);
  }
  ctx.restore();
}
function drawUnitBars(ctx, unit, cx, cy) {
  const w = unit.boss ? 52 : 42, x = cx - w / 2, y = cy + 24;
  ctx.fillStyle = 'rgba(6,18,26,0.85)'; ctx.fillRect(x - 1, y - 1, w + 2, 8);
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = unit.side === 'warden' ? (frac > 0.35 ? '#8fd07a' : '#e8a13e') : '#d86a9a';
  ctx.fillRect(x, y, w * frac, 6);
  if (unit.shield > 0) { ctx.fillStyle = '#9fd8e8'; ctx.fillRect(x, y - 4, Math.min(w, unit.shield * 3), 3); }
  ctx.fillStyle = '#fff6dd'; ctx.font = 'bold 10px Georgia'; ctx.textAlign = 'center';
  ctx.fillText(unit.hp + '/' + unit.maxHp, cx, y + 6);
  const icons = { soaked: '💧', marked: '◎', slowed: '🐌', lit: '🔥' };
  const active = Object.keys(unit.statuses).filter(k => icons[k]);
  ctx.font = '11px Georgia';
  active.forEach((k, i) => ctx.fillText(icons[k], cx - (active.length - 1) * 8 + i * 16, cy - 30));
  ctx.font = 'bold 10.5px Georgia';
  ctx.fillStyle = unit.side === 'warden' ? '#ffe9bb' : '#f0c9d8';
  ctx.fillText(unit.name, cx, cy - 38 - (active.length ? 11 : 0));
}
export function drawBoard(ctx, view) {
  const { map, units, flooded, time } = view;
  ctx.save();
  if (view.shake > 0) ctx.translate((Math.random() - 0.5) * view.shake, (Math.random() - 0.5) * view.shake);
  for (let y = 0; y < map.rows.length; y++)
    for (let x = 0; x < map.rows[0].length; x++)
      drawTerrainTile(ctx, map.rows[y][x], x, y, flooded.has(x + ',' + y), time, view.litShrines.has(x + ',' + y));
  const overlay = (tiles, fill, stroke) => {
    for (const t of tiles) {
      ctx.fillStyle = fill; ctx.fillRect(t.x * TILE_W + 2, t.y * TILE_H + 2, TILE_W - 4, TILE_H - 4);
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.6; ctx.strokeRect(t.x * TILE_W + 2.5, t.y * TILE_H + 2.5, TILE_W - 5, TILE_H - 5); }
    }
  };
  overlay(view.moveTiles || [], 'rgba(70,170,255,0.45)', 'rgba(170,230,255,0.9)');
  for (const t of view.moveTiles || []) {
    ctx.fillStyle = 'rgba(220,245,255,0.85)';
    ctx.beginPath(); ctx.arc(t.x * TILE_W + 32, t.y * TILE_H + 31, 3.2, 0, 7); ctx.fill();
  }
  overlay(view.rangeTiles || [], 'rgba(255,70,70,0.42)', 'rgba(255,150,150,0.95)');
  overlay(view.aoeTiles || [], 'rgba(255,170,60,0.42)', 'rgba(255,205,110,0.9)');
  if (view.pathPreview && view.pathPreview.length > 1) {
    ctx.strokeStyle = 'rgba(255,240,200,0.95)'; ctx.lineWidth = 3.4; ctx.setLineDash([7, 5]);
    ctx.beginPath();
    view.pathPreview.forEach((p, i) => {
      const cx = p.x * TILE_W + 32, cy = p.y * TILE_H + 31;
      i ? ctx.lineTo(cx, cy) : ctx.moveTo(cx, cy);
    });
    ctx.stroke(); ctx.setLineDash([]);
  }
  if (view.hover) {
    ctx.strokeStyle = '#ffe9bb'; ctx.lineWidth = 2.6;
    ctx.strokeRect(view.hover.x * TILE_W + 1.5, view.hover.y * TILE_H + 1.5, TILE_W - 3, TILE_H - 3);
  }
  const sorted = units.filter(u => u.alive).slice().sort((a, b) => a.y - b.y);
  for (const unit of sorted) {
    const cx = unit.x * TILE_W + 32 + (unit.renderDx || 0);
    const cy = unit.y * TILE_H + 31 + (unit.renderDy || 0);
    drawUnitSilhouette(ctx, unit, cx, cy, time, unit.id === view.activeId);
    drawUnitBars(ctx, unit, cx, cy);
    if (unit.acted && unit.side === 'warden') {
      ctx.fillStyle = 'rgba(8,24,34,0.45)';
      ctx.beginPath(); ctx.arc(cx, cy, 24, 0, 7); ctx.fill();
    }
  }
  for (const p of view.projectiles || []) {
    ctx.strokeStyle = p.color; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(p.x - p.vx * 26, p.y - p.vy * 26); ctx.lineTo(p.x, p.y); ctx.stroke();
    ctx.fillStyle = '#fff6dd'; ctx.beginPath(); ctx.arc(p.x, p.y, 3.4, 0, 7); ctx.fill();
  }
  for (const particle of view.particles || []) {
    ctx.globalAlpha = Math.max(0, particle.life);
    ctx.fillStyle = particle.color;
    ctx.beginPath(); ctx.arc(particle.x, particle.y, particle.size, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  for (const floater of view.floaters || []) {
    ctx.globalAlpha = Math.max(0, Math.min(1, floater.life));
    ctx.font = 'bold ' + (floater.big ? 27 : 19) + 'px Georgia';
    ctx.strokeStyle = 'rgba(6,18,26,0.9)'; ctx.lineWidth = 4;
    ctx.strokeText(floater.text, floater.x, floater.y);
    ctx.fillStyle = floater.color;
    ctx.fillText(floater.text, floater.x, floater.y);
  }
  ctx.globalAlpha = 1;
  const vignette = ctx.createRadialGradient(384, 279, 300, 384, 279, 560);
  vignette.addColorStop(0, 'rgba(0,0,0,0)'); vignette.addColorStop(1, 'rgba(2,10,16,0.42)');
  ctx.fillStyle = vignette; ctx.fillRect(0, 0, 768, 558);
  ctx.restore();
}
