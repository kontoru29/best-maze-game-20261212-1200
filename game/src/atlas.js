// The atlas: a parchment map that only fills where lantern light has
// actually been. Explored corridors, chalk, shards and the beacon once
// seen or once every shard is held.

import { COLORS } from "./config.js";
import { idx, wallBetween } from "./maze.js";
import { exitUnlocked } from "./state.js";

export function drawAtlas(ctx, state, x, y, w, h) {
  const m = state.maze;
  ctx.save();
  ctx.fillStyle = COLORS.parchment;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = COLORS.parchmentDark;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Parchment grain, fixed specks so the page feels still.
  ctx.fillStyle = "rgba(160,128,72,0.18)";
  for (let i = 0; i < 46; i++) {
    const gx = x + ((i * 73) % Math.max(1, w - 16)) + 8;
    const gy = y + ((i * 41) % Math.max(1, h - 16)) + 8;
    ctx.fillRect(gx, gy, 2, 2);
  }

  const pad = 14;
  const cell = Math.min((w - pad * 2) / m.cols, (h - pad * 2 - 22) / m.rows);
  const ox = x + (w - cell * m.cols) / 2;
  const oy = y + 26 + (h - 26 - cell * m.rows) / 2;

  ctx.fillStyle = COLORS.ink;
  ctx.font = "600 15px Georgia, serif";
  ctx.textAlign = "left";
  ctx.fillText("THE ATLAS", x + 14, y + 20);
  ctx.textAlign = "right";
  const pct = Math.round((state.explored.size / (m.cols * m.rows)) * 100);
  ctx.fillText(`${pct}% drawn`, x + w - 14, y + 20);

  // Explored floor first, then the walls the keeper has truly seen.
  for (let cy = 0; cy < m.rows; cy++) {
    for (let cx = 0; cx < m.cols; cx++) {
      if (!state.explored.has(idx(m, cx, cy))) continue;
      ctx.fillStyle = "rgba(255,251,235,0.85)";
      ctx.fillRect(ox + cx * cell, oy + cy * cell, cell, cell);
    }
  }
  ctx.strokeStyle = "rgba(44,36,22,0.75)";
  ctx.lineWidth = Math.max(1.4, cell * 0.14);
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let cy = 0; cy < m.rows; cy++) {
    for (let cx = 0; cx < m.cols; cx++) {
      if (!state.explored.has(idx(m, cx, cy))) continue;
      const px = ox + cx * cell, py = oy + cy * cell;
      if (wallBetween(m, cx, cy, cx, cy - 1)) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
      if (wallBetween(m, cx, cy, cx - 1, cy)) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
      if (wallBetween(m, cx, cy, cx + 1, cy)) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
      if (wallBetween(m, cx, cy, cx, cy + 1)) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
    }
  }
  ctx.stroke();

  const dot = (cx, cy, r, fill) => {
    ctx.beginPath();
    ctx.arc(ox + (cx + 0.5) * cell, oy + (cy + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  };

  for (const mark of state.chalkMarks) {
    const px = ox + (mark.x + 0.5) * cell, py = oy + (mark.y + 0.5) * cell;
    ctx.strokeStyle = "#7a5c2e";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(px - 3, py - 3); ctx.lineTo(px + 3, py + 3);
    ctx.moveTo(px + 3, py - 3); ctx.lineTo(px - 3, py + 3);
    ctx.stroke();
  }
  m.shards.forEach((shard, i) => {
    if (state.shardsTaken.has(i)) return;
    if (state.explored.has(idx(m, shard.x, shard.y))) dot(shard.x, shard.y, Math.max(2.4, cell * 0.2), "#1d7fa8");
  });
  for (const key of m.keys) {
    if (!state.keysHeld.has(key.gateId) && state.explored.has(idx(m, key.x, key.y))) {
      dot(key.x, key.y, Math.max(2.2, cell * 0.18), "#b8860b");
    }
  }
  const exitSeen = state.explored.has(idx(m, m.exit.x, m.exit.y)) || exitUnlocked(state);
  if (exitSeen) {
    const px = ox + (m.exit.x + 0.5) * cell, py = oy + (m.exit.y + 0.5) * cell;
    ctx.beginPath();
    ctx.arc(px, py, Math.max(4, cell * 0.34), 0, Math.PI * 2);
    ctx.fillStyle = COLORS.gold;
    ctx.fill();
    ctx.strokeStyle = "#8a5a00";
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  // The keeper, ringed so the eye lands here first.
  const kx = ox + (state.keeper.px + 0.5) * cell;
  const ky = oy + (state.keeper.py + 0.5) * cell;
  ctx.beginPath();
  ctx.arc(kx, ky, Math.max(4.5, cell * 0.36), 0, Math.PI * 2);
  ctx.strokeStyle = "#c0392b";
  ctx.lineWidth = 2;
  ctx.stroke();
  dot(state.keeper.px, state.keeper.py, Math.max(2.6, cell * 0.2), "#c0392b");
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
