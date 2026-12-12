// All drawing: the dusk garden, lantern light over fog, the keeper,
// the beacon pillar that keeps the exit findable, HUD and end cards.

import { VIEW, COLORS } from "./config.js";
import { idx, wallBetween } from "./maze.js";
import { cellNoise } from "./rng.js";
import { drawAtlas, roundRect } from "./atlas.js";
import { elapsed, exitUnlocked, mapPercent, shardsHeld } from "./state.js";

export function cellGeometry(state) {
  const m = state.maze;
  const cell = Math.min(VIEW.mazeW / m.cols, VIEW.mazeH / m.rows);
  return {
    cell,
    ox: VIEW.mazeX + (VIEW.mazeW - cell * m.cols) / 2,
    oy: VIEW.mazeY + (VIEW.mazeH - cell * m.rows) / 2,
  };
}

export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const mm = String(Math.floor(total / 60)).padStart(2, "0");
  const ss = String(total % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

const fogCanvas = typeof document !== "undefined" ? document.createElement("canvas") : null;
if (fogCanvas) { fogCanvas.width = VIEW.width; fogCanvas.height = VIEW.height; }

function star(ctx, x, y, r, fill) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const rad = i % 2 === 0 ? r : r * 0.42;
    const px = x + Math.cos(angle) * rad, py = y + Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function drawGarden(ctx, state, now) {
  const m = state.maze;
  const { cell, ox, oy } = cellGeometry(state);
  const k = state.keeper;
  const shakeX = state.shake > 0 ? Math.sin(now * 70) * 4 * state.shake : 0;
  const shakeY = state.shake > 0 ? Math.cos(now * 63) * 3 * state.shake : 0;
  ctx.save();
  ctx.translate(shakeX, shakeY);

  // Stone floor. Explored stone holds a little lantern warmth.
  for (let y = 0; y < m.rows; y++) {
    for (let x = 0; x < m.cols; x++) {
      const seen = state.explored.has(idx(m, x, y));
      const checker = (x + y) % 2 === 0;
      ctx.fillStyle = seen
        ? (checker ? COLORS.floorLitA : COLORS.floorLitB)
        : (checker ? COLORS.floorA : COLORS.floorB);
      ctx.fillRect(ox + x * cell, oy + y * cell, cell + 0.5, cell + 0.5);
      if (seen && cellNoise(x, y, 3) > 0.72) {
        ctx.fillStyle = "rgba(255,220,150,0.07)";
        ctx.fillRect(ox + x * cell + cell * 0.2, oy + y * cell + cell * 0.2, cell * 0.6, cell * 0.6);
      }
    }
  }

  // Chalk crosses on the stone.
  ctx.strokeStyle = COLORS.chalk;
  ctx.lineWidth = Math.max(2, cell * 0.09);
  ctx.lineCap = "round";
  for (const mark of state.chalkMarks) {
    const px = ox + (mark.x + 0.5) * cell, py = oy + (mark.y + 0.5) * cell;
    const r = cell * 0.26;
    ctx.beginPath();
    ctx.moveTo(px - r, py - r); ctx.lineTo(px + r, py + r);
    ctx.moveTo(px + r, py - r); ctx.lineTo(px - r, py + r);
    ctx.stroke();
  }

  // Thorn beds in dead ends the keeper has seen.
  for (const id of m.thorns) {
    const x = id % m.cols, y = Math.floor(id / m.cols);
    if (!state.explored.has(id)) continue;
    const px = ox + (x + 0.5) * cell, py = oy + (y + 0.5) * cell;
    ctx.strokeStyle = "#3f7d4e";
    ctx.lineWidth = Math.max(1.6, cell * 0.07);
    for (let i = 0; i < 7; i++) {
      const a = cellNoise(x, y, i) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.quadraticCurveTo(
        px + Math.cos(a) * cell * 0.3, py + Math.sin(a) * cell * 0.3 - cell * 0.12,
        px + Math.cos(a) * cell * 0.42, py + Math.sin(a) * cell * 0.42);
      ctx.stroke();
    }
    ctx.fillStyle = COLORS.danger;
    ctx.beginPath();
    ctx.arc(px, py, cell * 0.09, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hedge walls: thick, rounded, mossy near dead ends.
  const wallW = Math.max(5, cell * 0.3);
  const segments = [];
  for (let y = 0; y < m.rows; y++) {
    for (let x = 0; x < m.cols; x++) {
      if (wallBetween(m, x, y, x + 1, y)) segments.push([ox + (x + 1) * cell, oy + y * cell, ox + (x + 1) * cell, oy + (y + 1) * cell, x, y]);
      if (wallBetween(m, x, y, x, y + 1)) segments.push([ox + x * cell, oy + (y + 1) * cell, ox + (x + 1) * cell, oy + (y + 1) * cell, x, y]);
      if (x === 0) segments.push([ox, oy + y * cell, ox, oy + (y + 1) * cell, x, y]);
      if (y === 0) segments.push([ox + x * cell, oy, ox + (x + 1) * cell, oy, x, y]);
    }
  }
  ctx.lineCap = "round";
  for (const pass of [0, 1]) {
    ctx.strokeStyle = pass === 0 ? COLORS.hedge : COLORS.hedgeTop;
    ctx.lineWidth = pass === 0 ? wallW : wallW * 0.55;
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of segments) { ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); }
    ctx.stroke();
  }
  // Moss and pale flowers thicken where corridors die. Honest warning.
  for (const [x1, y1, x2, y2, cx, cy] of segments) {
    const near = m.deadEndDist[idx(m, cx, cy)] <= 1;
    const n = cellNoise(cx, cy, 11);
    if (!near && n < 0.55) continue;
    const t = 0.25 + n * 0.5;
    const px = x1 + (x2 - x1) * t, py = y1 + (y2 - y1) * t;
    ctx.fillStyle = near ? COLORS.moss : "rgba(87,167,115,0.55)";
    ctx.beginPath();
    ctx.arc(px, py, wallW * (near ? 0.34 : 0.22), 0, Math.PI * 2);
    ctx.fill();
    if (n > 0.86) {
      ctx.fillStyle = "#e8b4d8";
      ctx.beginPath();
      ctx.arc(px + 3, py - 3, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Gates: brass bars across an open edge until a key turns.
  for (const gate of m.gates) {
    const open = state.gatesOpen.has(gate.id);
    const ax = ox + (gate.x + 0.5) * cell, ay = oy + (gate.y + 0.5) * cell;
    const bx = ox + (gate.nx + 0.5) * cell, by = oy + (gate.ny + 0.5) * cell;
    const mx = (ax + bx) / 2, my = (ay + by) / 2;
    const vertical = gate.nx !== gate.x;
    ctx.save();
    ctx.translate(mx, my);
    if (!vertical) ctx.rotate(Math.PI / 2);
    ctx.globalAlpha = open ? 0.25 : 1;
    if (!open) {
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, cell * 0.8);
      glow.addColorStop(0, "rgba(255,200,87,0.4)");
      glow.addColorStop(1, "rgba(255,200,87,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(-cell * 0.8, -cell * 0.8, cell * 1.6, cell * 1.6);
    }
    ctx.fillStyle = "#8a5f24";
    ctx.fillRect(-cell * 0.15, -cell * 0.54, cell * 0.3, cell * 1.08);
    ctx.fillStyle = COLORS.gold;
    for (let i = -2; i <= 2; i++) ctx.fillRect(-cell * 0.09, i * cell * 0.2 - 2.5, cell * 0.18, 5);
    if (!open) {
      ctx.beginPath();
      ctx.arc(0, 0, cell * 0.17, 0, Math.PI * 2);
      ctx.fillStyle = COLORS.goldBright;
      ctx.fill();
      ctx.fillStyle = COLORS.ink;
      ctx.beginPath();
      ctx.arc(0, -cell * 0.03, cell * 0.055, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-cell * 0.03, 0, cell * 0.06, cell * 0.1);
    }
    ctx.restore();
  }

  // Star shards and brass keys.
  m.shards.forEach((shard, i) => {
    if (state.shardsTaken.has(i)) return;
    const px = ox + (shard.x + 0.5) * cell;
    const py = oy + (shard.y + 0.5) * cell + Math.sin(now * 3 + i * 1.7) * cell * 0.06;
    const glow = ctx.createRadialGradient(px, py, 0, px, py, cell * 0.85);
    glow.addColorStop(0, "rgba(155,231,255,0.5)");
    glow.addColorStop(1, "rgba(155,231,255,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(px - cell, py - cell, cell * 2, cell * 2);
    star(ctx, px, py, cell * 0.3, COLORS.shard);
    star(ctx, px, py, cell * 0.16, "#ffffff");
  });
  for (const key of m.keys) {
    if (state.keysHeld.has(key.gateId)) continue;
    const px = ox + (key.x + 0.5) * cell, py = oy + (key.y + 0.5) * cell;
    ctx.strokeStyle = COLORS.gold;
    ctx.lineWidth = Math.max(2.4, cell * 0.1);
    ctx.beginPath();
    ctx.arc(px - cell * 0.14, py, cell * 0.15, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + cell * 0.34, py);
    ctx.moveTo(px + cell * 0.24, py);
    ctx.lineTo(px + cell * 0.24, py + cell * 0.16);
    ctx.moveTo(px + cell * 0.34, py);
    ctx.lineTo(px + cell * 0.34, py + cell * 0.2);
    ctx.stroke();
  }

  // Sentry wisps.
  for (const sentry of state.sentries) {
    const px = ox + (sentry.px + 0.5) * cell;
    const py = oy + (sentry.py + 0.5) * cell + Math.sin(now * 4 + sentry.px) * 2;
    const glow = ctx.createRadialGradient(px, py, 0, px, py, cell * 0.9);
    glow.addColorStop(0, "rgba(179,136,255,0.55)");
    glow.addColorStop(1, "rgba(179,136,255,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(px - cell, py - cell, cell * 2, cell * 2);
    ctx.fillStyle = "#4a2d7a";
    ctx.beginPath();
    ctx.arc(px, py - cell * 0.08, cell * 0.3, Math.PI, 0);
    ctx.quadraticCurveTo(px + cell * 0.3, py + cell * 0.34, px + cell * 0.12, py + cell * 0.22);
    ctx.quadraticCurveTo(px, py + cell * 0.42, px - cell * 0.12, py + cell * 0.22);
    ctx.quadraticCurveTo(px - cell * 0.3, py + cell * 0.34, px - cell * 0.3, py - cell * 0.08);
    ctx.fill();
    ctx.fillStyle = "#e6dcff";
    ctx.beginPath();
    ctx.arc(px - cell * 0.11, py - cell * 0.08, cell * 0.055, 0, Math.PI * 2);
    ctx.arc(px + cell * 0.11, py - cell * 0.08, cell * 0.055, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Light and figures stay inside the garden frame.
  ctx.save();
  roundRect(ctx, VIEW.mazeX - 14, VIEW.mazeY - 14, VIEW.mazeW + 28, VIEW.mazeH + 28, 14);
  ctx.clip();
  drawFog(ctx, state, now, cell, ox, oy);
  drawBeacon(ctx, state, now, cell, ox, oy);
  drawKeeper(ctx, state, now, cell, ox, oy);
  ctx.restore();
}

function drawFog(ctx, state, now, cell, ox, oy) {
  if (!fogCanvas) return;
  const f = fogCanvas.getContext("2d");
  const k = state.keeper;
  const kx = ox + (k.px + 0.5) * cell, ky = oy + (k.py + 0.5) * cell;
  // The lantern stutters near dead ends. Real maze data, felt in the hand.
  const deadDist = state.maze.deadEndDist[idx(state.maze, k.cx, k.cy)];
  const unease = deadDist <= 1 ? 0.16 : deadDist === 2 ? 0.07 : 0.02;
  const flicker = 1 + Math.sin(now * 13) * unease + Math.sin(now * 29) * unease * 0.5;
  let radius = state.level.lantern * cell * flicker;
  if (state.flareT > 0) radius = Math.max(radius, 7.2 * cell);
  f.clearRect(0, 0, VIEW.width, VIEW.height);
  f.fillStyle = `rgba(4,12,20,${state.level.darkness})`;
  f.fillRect(VIEW.mazeX - 14, VIEW.mazeY - 14, VIEW.mazeW + 28, VIEW.mazeH + 28);
  f.globalCompositeOperation = "destination-out";
  const hole = f.createRadialGradient(kx, ky, radius * 0.25, kx, ky, radius);
  hole.addColorStop(0, "rgba(0,0,0,1)");
  hole.addColorStop(0.62, "rgba(0,0,0,0.92)");
  hole.addColorStop(1, "rgba(0,0,0,0)");
  f.fillStyle = hole;
  f.fillRect(kx - radius, ky - radius, radius * 2, radius * 2);
  // A small clear pool around the beacon, so the goal always reads.
  const ex = ox + (state.maze.exit.x + 0.5) * cell;
  const ey = oy + (state.maze.exit.y + 0.5) * cell;
  const pool = f.createRadialGradient(ex, ey, 0, ex, ey, cell * 1.7);
  pool.addColorStop(0, "rgba(0,0,0,0.95)");
  pool.addColorStop(1, "rgba(0,0,0,0)");
  f.fillStyle = pool;
  f.fillRect(ex - cell * 2, ey - cell * 2, cell * 4, cell * 4);
  f.globalCompositeOperation = "source-over";
  ctx.drawImage(fogCanvas, 0, 0);

  // Warm lantern wash over the cleared circle.
  const wash = ctx.createRadialGradient(kx, ky, 0, kx, ky, radius);
  wash.addColorStop(0, "rgba(255,183,92,0.20)");
  wash.addColorStop(0.6, "rgba(255,150,60,0.08)");
  wash.addColorStop(1, "rgba(255,140,50,0)");
  ctx.fillStyle = wash;
  ctx.fillRect(kx - radius, ky - radius, radius * 2, radius * 2);
}

function drawBeacon(ctx, state, now, cell, ox, oy) {
  const m = state.maze;
  const px = ox + (m.exit.x + 0.5) * cell, py = oy + (m.exit.y + 0.5) * cell;
  const lit = exitUnlocked(state);
  const pulse = 0.85 + Math.sin(now * 2.6) * 0.15;
  // The light pillar: soft, tall, impossible to lose.
  const pillar = ctx.createLinearGradient(0, py - cell * 4.4, 0, py);
  pillar.addColorStop(0, "rgba(255,200,87,0)");
  pillar.addColorStop(1, lit ? "rgba(255,200,87,0.42)" : "rgba(255,200,87,0.2)");
  ctx.fillStyle = pillar;
  ctx.beginPath();
  ctx.moveTo(px - cell * 0.16, py);
  ctx.lineTo(px - cell * 0.5, py - cell * 4.4);
  ctx.lineTo(px + cell * 0.5, py - cell * 4.4);
  ctx.lineTo(px + cell * 0.16, py);
  ctx.closePath();
  ctx.fill();
  const glow = ctx.createRadialGradient(px, py, 0, px, py, cell * 1.5 * pulse);
  glow.addColorStop(0, lit ? "rgba(255,220,130,0.85)" : "rgba(255,200,87,0.45)");
  glow.addColorStop(1, "rgba(255,200,87,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(px - cell * 1.6, py - cell * 1.6, cell * 3.2, cell * 3.2);
  // Stone plinth and flame.
  ctx.fillStyle = "#5d7268";
  ctx.fillRect(px - cell * 0.3, py + cell * 0.12, cell * 0.6, cell * 0.24);
  ctx.fillStyle = "#7d968a";
  ctx.fillRect(px - cell * 0.22, py - cell * 0.02, cell * 0.44, cell * 0.16);
  const flameH = cell * (lit ? 0.62 : 0.34) * pulse;
  ctx.beginPath();
  ctx.moveTo(px, py - flameH);
  ctx.quadraticCurveTo(px + cell * 0.2, py - flameH * 0.3, px + cell * 0.13, py);
  ctx.quadraticCurveTo(px, py + cell * 0.08, px - cell * 0.13, py);
  ctx.quadraticCurveTo(px - cell * 0.2, py - flameH * 0.3, px, py - flameH);
  ctx.fillStyle = lit ? COLORS.goldBright : "#c9a24d";
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(px, py + cell * 0.3, cell * 0.46 * pulse, cell * 0.16 * pulse, 0, 0, Math.PI * 2);
  ctx.strokeStyle = lit ? COLORS.gold : "rgba(201,162,77,0.7)";
  ctx.lineWidth = 2.4;
  ctx.stroke();
  if (!lit) {
    // Shards still owed, readable at a glance over the gold glow.
    ctx.font = `700 ${Math.max(14, cell * 0.44)}px Georgia, serif`;
    ctx.textAlign = "center";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(44,36,22,0.9)";
    const owed = String(state.maze.shards.length - shardsHeld(state));
    ctx.strokeText(owed, px, py - cell * 0.56);
    ctx.fillStyle = COLORS.goldBright;
    ctx.fillText(owed, px, py - cell * 0.56);
  }
}

function drawKeeper(ctx, state, now, cell, ox, oy) {
  const k = state.keeper;
  const px = ox + (k.px + 0.5) * cell;
  const moving = k.tx !== null;
  const py = oy + (k.py + 0.5) * cell + (moving ? Math.abs(Math.sin(k.bob)) * -cell * 0.05 : Math.sin(now * 2) * 1.2);
  ctx.save();
  // Later gardens shrink the cell. The cloak grows a touch to match, so
  // the keeper never gets lost in his own maze.
  const grow = cell < 34 ? 1.18 : 1.05;
  ctx.translate(px, py);
  ctx.scale(grow, grow);
  ctx.translate(-px, -py);
  if (state.invulnT > 0 && Math.floor(now * 8) % 2 === 0) ctx.globalAlpha = 0.45;
  // Shadow, cloak, hood, face.
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.beginPath();
  ctx.ellipse(px, py + cell * 0.36, cell * 0.3, cell * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#7a3b2e";
  ctx.beginPath();
  ctx.moveTo(px, py - cell * 0.42);
  ctx.quadraticCurveTo(px + cell * 0.34, py - cell * 0.1, px + cell * 0.3, py + cell * 0.36);
  ctx.quadraticCurveTo(px, py + cell * 0.46, px - cell * 0.3, py + cell * 0.36);
  ctx.quadraticCurveTo(px - cell * 0.34, py - cell * 0.1, px, py - cell * 0.42);
  ctx.fill();
  ctx.fillStyle = "#96503c";
  ctx.beginPath();
  ctx.arc(px, py - cell * 0.24, cell * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f0c8a0";
  ctx.beginPath();
  ctx.arc(px + k.face.dx * cell * 0.05, py - cell * 0.2 + k.face.dy * cell * 0.03, cell * 0.155, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#33241c";
  ctx.beginPath();
  ctx.arc(px + k.face.dx * cell * 0.1 - cell * 0.06, py - cell * 0.22, cell * 0.028, 0, Math.PI * 2);
  ctx.arc(px + k.face.dx * cell * 0.1 + cell * 0.06, py - cell * 0.22, cell * 0.028, 0, Math.PI * 2);
  ctx.fill();
  // The lantern, held toward the facing side.
  const lx = px + (k.face.dx !== 0 ? k.face.dx : 1) * cell * 0.38;
  const ly = py + cell * 0.08 + Math.sin(now * 3.4) * 1.6;
  const glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, cell * 0.75);
  glow.addColorStop(0, "rgba(255,205,110,0.9)");
  glow.addColorStop(1, "rgba(255,180,80,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(lx - cell * 0.8, ly - cell * 0.8, cell * 1.6, cell * 1.6);
  ctx.strokeStyle = "#a8742c";
  ctx.lineWidth = 2.6;
  ctx.strokeRect(lx - cell * 0.11, ly - cell * 0.14, cell * 0.22, cell * 0.28);
  ctx.beginPath();
  ctx.arc(lx, ly - cell * 0.19, cell * 0.07, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = COLORS.goldBright;
  ctx.fillRect(lx - cell * 0.07, ly - cell * 0.09, cell * 0.14, cell * 0.18);
  ctx.restore();
}

function drawPanel(ctx, state, ui) {
  const x = VIEW.panelX, w = VIEW.panelW;
  ctx.fillStyle = "rgba(10,32,44,0.92)";
  roundRect(ctx, x, 24, w, VIEW.height - 48, 14);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,200,87,0.35)";
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.fillStyle = COLORS.goldBright;
  ctx.font = "700 30px Georgia, serif";
  ctx.fillText("Lantern Atlas", x + 22, 66);
  ctx.fillStyle = COLORS.dimText;
  ctx.font = "italic 15px Georgia, serif";
  ctx.fillText(`Garden ${state.levelIndex + 1} of 5 · ${state.level.name}`, x + 22, 90);
  ctx.font = "13px Georgia, serif";
  ctx.fillText(`seed ${state.seedText} · par ${state.maze.par} steps`, x + 22, 110);

  // Counted run: time, moves, backtracks, map.
  const stats = [
    ["TIME", formatTime(elapsed(state))],
    ["MOVES", `${state.moves}`],
    ["BACKTRACKS", `${state.backtracks}`],
    ["MAP DRAWN", `${mapPercent(state)}%`],
  ];
  stats.forEach(([label, value], i) => {
    const sx = x + 22 + (i % 2) * 158;
    const sy = 128 + Math.floor(i / 2) * 54;
    ctx.fillStyle = "rgba(255,255,255,0.05)";
    roundRect(ctx, sx, sy, 144, 46, 8);
    ctx.fill();
    ctx.fillStyle = COLORS.dimText;
    ctx.font = "600 11px Georgia, serif";
    ctx.fillText(label, sx + 12, sy + 17);
    ctx.fillStyle = COLORS.text;
    ctx.font = "700 22px Georgia, serif";
    ctx.fillText(value, sx + 12, sy + 40);
  });

  // Tools row: shards, keys, flares, chalk.
  let ty = 248;
  ctx.font = "600 13px Georgia, serif";
  ctx.fillStyle = COLORS.dimText;
  ctx.fillText("SHARDS", x + 22, ty);
  state.maze.shards.forEach((_, i) => {
    const px = x + 96 + i * 26;
    star(ctx, px, ty - 5, 9, state.shardsTaken.has(i) ? COLORS.shard : "rgba(155,231,255,0.22)");
  });
  ctx.fillStyle = exitUnlocked(state) ? COLORS.gold : COLORS.dimText;
  ctx.font = "italic 13px Georgia, serif";
  ctx.fillText(exitUnlocked(state) ? "beacon lit" : "beacon dark", x + 96 + state.maze.shards.length * 26 + 6, ty);
  ty += 26;
  ctx.fillStyle = COLORS.dimText;
  ctx.font = "600 13px Georgia, serif";
  ctx.fillText(`KEYS ${state.keysHeld.size}   FLARES ${state.flares}   CHALK ${state.chalkLeft}`, x + 22, ty);

  drawAtlas(ctx, state, x + 18, 288, w - 36, 252);

  ctx.fillStyle = COLORS.dimText;
  ctx.font = "13.5px Georgia, serif";
  const lines = [
    "WASD or arrows · walk",
    "Click a drawn tile · stroll there",
    "Space flare · C chalk · R restart",
    "P pause · M sound · 1 to 5 gardens",
  ];
  lines.forEach((line, i) => ctx.fillText(line, x + 22, 568 + i * 21));
  if (ui.unlocked > 1) {
    ctx.fillStyle = COLORS.gold;
    ctx.fillText(`Gardens open: ${ui.unlocked} of 5`, x + 22, 568 + lines.length * 21);
  }
}

function drawHeader(ctx, state) {
  ctx.textAlign = "left";
  ctx.fillStyle = COLORS.text;
  ctx.font = "700 26px Georgia, serif";
  ctx.fillText(state.level.name, VIEW.mazeX + 2, 44);
  ctx.fillStyle = COLORS.dimText;
  ctx.font = "italic 15.5px Georgia, serif";
  const goal = exitUnlocked(state)
    ? "Every shard held. Follow the gold pillar home."
    : `Gather ${state.maze.shards.length} star shards, then relight the beacon.`;
  ctx.fillText(goal, VIEW.mazeX + 2, 68);
  ctx.textAlign = "right";
  ctx.fillStyle = COLORS.goldBright;
  ctx.font = "700 24px Georgia, serif";
  ctx.fillText(formatTime(elapsed(state)), VIEW.mazeX + VIEW.mazeW, 46);
  ctx.fillStyle = COLORS.dimText;
  ctx.font = "13px Georgia, serif";
  ctx.fillText(`${state.moves} moves · ${shardsHeld(state)} of ${state.maze.shards.length} shards`,
    VIEW.mazeX + VIEW.mazeW, 68);
}

function drawMessage(ctx, state) {
  if (state.message.t <= 0 || !state.message.text) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, state.message.t / 0.6);
  ctx.font = "italic 16.5px Georgia, serif";
  const w = ctx.measureText(state.message.text).width + 36;
  const x = VIEW.mazeX + (VIEW.mazeW - w) / 2;
  const y = VIEW.height - 52;
  ctx.fillStyle = "rgba(6,20,28,0.88)";
  roundRect(ctx, x, y, w, 36, 18);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,200,87,0.4)";
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = COLORS.text;
  ctx.textAlign = "center";
  ctx.fillText(state.message.text, x + w / 2, y + 23);
  ctx.restore();
}

function drawCard(ctx, title, rows, footer) {
  ctx.fillStyle = "rgba(4,12,18,0.62)";
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const w = 520, h = 150 + rows.length * 34;
  const x = (VIEW.width - w) / 2, y = (VIEW.height - h) / 2;
  ctx.fillStyle = COLORS.parchment;
  roundRect(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = COLORS.parchmentDark;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = COLORS.ink;
  ctx.font = "700 34px Georgia, serif";
  ctx.fillText(title, x + w / 2, y + 58);
  ctx.font = "17px Georgia, serif";
  rows.forEach(([label, value], i) => {
    const ry = y + 102 + i * 34;
    ctx.textAlign = "left";
    ctx.fillStyle = "#6b5a38";
    ctx.fillText(label, x + 70, ry);
    ctx.textAlign = "right";
    ctx.fillStyle = COLORS.ink;
    ctx.font = "700 18px Georgia, serif";
    ctx.fillText(value, x + w - 70, ry);
    ctx.font = "17px Georgia, serif";
  });
  ctx.textAlign = "center";
  ctx.fillStyle = "#6b5a38";
  ctx.font = "italic 15.5px Georgia, serif";
  ctx.fillText(footer, x + w / 2, y + h - 26);
}

export function drawScene(ctx, state, ui, now) {
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  sky.addColorStop(0, "#0a1f30");
  sky.addColorStop(1, COLORS.night);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Early stars over the garden wall.
  ctx.fillStyle = "rgba(255,244,214,0.7)";
  for (let i = 0; i < 60; i++) {
    const sx = (i * 197) % VIEW.width;
    const sy = (i * 89) % 90;
    ctx.globalAlpha = 0.25 + cellNoise(i, 4, 2) * 0.6;
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;

  drawHeader(ctx, state);
  // Garden frame.
  ctx.fillStyle = "#0d2a38";
  roundRect(ctx, VIEW.mazeX - 14, VIEW.mazeY - 14, VIEW.mazeW + 28, VIEW.mazeH + 28, 14);
  ctx.fill();
  ctx.strokeStyle = "rgba(143,184,173,0.35)";
  ctx.lineWidth = 1.6;
  ctx.stroke();

  drawGarden(ctx, state, now);
  drawPanel(ctx, state, ui);
  // The message pill belongs to the walk, not to the end cards.
  if (ui.screen === "playing") drawMessage(ctx, state);

  if (state.flash.t > 0 && state.flash.color) {
    ctx.fillStyle = state.flash.color;
    ctx.globalAlpha = Math.min(1, state.flash.t / 0.45);
    ctx.fillRect(VIEW.mazeX - 14, VIEW.mazeY - 14, VIEW.mazeW + 28, VIEW.mazeH + 28);
    ctx.globalAlpha = 1;
  }

  if (ui.screen === "paused") {
    drawCard(ctx, "Paused", [
      ["Garden", state.level.name],
      ["Time so far", formatTime(elapsed(state))],
      ["Moves", `${state.moves}`],
    ], "Press P to keep walking");
  } else if (ui.screen === "levelWin") {
    drawCard(ctx, "Beacon Relit", [
      ["Garden", state.level.name],
      ["Time", formatTime(elapsed(state))],
      ["Moves", `${state.moves} · par ${state.maze.par}`],
      ["Backtracks", `${state.backtracks}`],
      ["Map drawn", `${mapPercent(state)}%`],
      ["Score", `${state.score} · ${state.rank}`],
    ], state.levelIndex < 4 ? "Press Enter for the next garden" : "Press Enter to finish the night");
  } else if (ui.screen === "campaignWin") {
    drawCard(ctx, "The Long Night Ends", [
      ["Gardens relit", "5 of 5"],
      ["Total time", formatTime(ui.totals.time)],
      ["Total moves", `${ui.totals.moves}`],
      ["Total score", `${ui.totals.score}`],
      ["Final rank", state.rank],
    ], "Press Enter to walk the gardens again");
  }
}
