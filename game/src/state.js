// Run state and rules. Rendering reads this; input nudges it; nothing
// here touches the canvas, so the auto test can play a whole garden
// through the same code paths a player uses.

import { LEVELS } from "./levels.js";
import { generateMaze, neighbors, wallBetween, edgeKey, idx } from "./maze.js";
import { TIMING } from "./config.js";
import { sfx } from "./audio.js";

export function createRun(levelIndex, seedOverride) {
  const level = LEVELS[levelIndex];
  const seedText = seedOverride || level.seed;
  const maze = generateMaze(level, seedText);
  const state = {
    level, levelIndex, seedText, maze,
    keeper: { cx: maze.start.x, cy: maze.start.y, px: maze.start.x, py: maze.start.y,
              tx: null, ty: null, face: { dx: 1, dy: 0 }, bob: 0 },
    bufferedDir: null, bufferedT: 0, pathQueue: [],
    visited: new Map(), explored: new Set(),
    shardsTaken: new Set(), keysHeld: new Set(), gatesOpen: new Set(),
    chalkMarks: [], chalkLeft: level.chalk, flares: level.flares, flareT: 0,
    time: 0, penalty: 0, started: false, finished: false,
    moves: 0, backtracks: 0, thornHits: 0, sentryHits: 0,
    trail: [], message: { text: level.lesson, t: 6 },
    flash: { color: null, t: 0 }, shake: 0, invulnT: 0,
    bumpT: 0, score: 0, rank: "",
    sentries: maze.patrols.map((route, i) => ({
      route, at: (i * 3) % route.length, sign: 1,
      px: route[(i * 3) % route.length].x, py: route[(i * 3) % route.length].y,
    })),
  };
  markExplored(state, maze.start.x, maze.start.y, 2.6);
  state.visited.set(idx(maze, maze.start.x, maze.start.y), 1);
  state.trail.push({ x: maze.start.x, y: maze.start.y });
  return state;
}

export function shardsHeld(state) { return state.shardsTaken.size; }
export function exitUnlocked(state) { return state.shardsTaken.size >= state.maze.shards.length; }
export function mapPercent(state) {
  return Math.round((state.explored.size / (state.maze.cols * state.maze.rows)) * 100);
}
export function elapsed(state) { return state.time + state.penalty; }

export function markExplored(state, cx, cy, radius) {
  const m = state.maze;
  const r = Math.ceil(radius);
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      if (x < 0 || y < 0 || x >= m.cols || y >= m.rows) continue;
      if (Math.hypot(x - cx, y - cy) <= radius) state.explored.add(idx(m, x, y));
    }
  }
}

function say(state, text, seconds = 3.2) {
  state.message = { text, t: seconds };
}

function flash(state, color) {
  state.flash = { color, t: 0.45 };
}

// A tapped direction is remembered just long enough to round one corner.
// It is spent the moment it moves the keeper, so a single tap walks a
// single cell and a stale tap can never outvote a held key.
export function setBuffered(state, dir) {
  state.bufferedDir = dir;
  state.bufferedT = 0.35;
}

// One real step into a cell: counting, pickups, stings, the beacon.
// Movement, mouse walking, staging and the auto test all land here.
export function enterCell(state, x, y) {
  const m = state.maze;
  const k = state.keeper;
  k.cx = x; k.cy = y;
  state.started = true;
  state.moves++;
  const id = idx(m, x, y);
  const seen = state.visited.get(id) || 0;
  const twoBack = state.trail[state.trail.length - 2];
  if (seen > 0 && twoBack && twoBack.x === x && twoBack.y === y) state.backtracks++;
  else if (seen >= 2) state.backtracks++;
  state.visited.set(id, seen + 1);
  state.trail.push({ x, y });
  if (state.trail.length > 400) state.trail.shift();
  markExplored(state, x, y, 2.6);
  sfx.step();

  m.shards.forEach((shard, i) => {
    if (shard.x === x && shard.y === y && !state.shardsTaken.has(i)) {
      state.shardsTaken.add(i);
      state.flares = Math.min(state.flares + 1, 6);
      flash(state, "rgba(155,231,255,0.20)");
      sfx.shard();
      say(state, exitUnlocked(state)
        ? "Every shard held. The beacon is lit and waiting."
        : `Star shard gathered. ${state.maze.shards.length - state.shardsTaken.size} still shine in the dark.`);
    }
  });
  for (const key of m.keys) {
    if (key.x === x && key.y === y && !state.keysHeld.has(key.gateId)) {
      state.keysHeld.add(key.gateId);
      sfx.key();
      say(state, "A brass key. Somewhere, a gate just became a shortcut.");
    }
  }
  if (m.thorns.has(id) && seen === 0) {
    state.thornHits++;
    state.penalty += TIMING.thornPenaltySeconds;
    state.shake = 0.35;
    flash(state, "rgba(255,107,94,0.28)");
    sfx.thorn();
    say(state, `Thorns. This dead end costs ${TIMING.thornPenaltySeconds} seconds.`);
  }
  if (x === m.exit.x && y === m.exit.y) {
    if (exitUnlocked(state)) finishRun(state);
    else {
      sfx.locked();
      say(state, "The beacon is dark. It wakes only for a keeper holding every shard.");
    }
  }
}

export function finishRun(state) {
  state.finished = true;
  const secs = elapsed(state);
  const moveScore = Math.max(0, 600 - Math.max(0, state.moves - state.maze.par) * 4);
  const timeScore = Math.max(0, 600 - Math.floor(secs) * 2);
  state.score = 400 + moveScore + timeScore + state.shardsTaken.size * 120
    - state.backtracks * 6 - state.thornHits * 40 - state.sentryHits * 80;
  state.score = Math.max(50, state.score);
  state.rank = state.score >= 1600 ? "Beacon Keeper"
    : state.score >= 1250 ? "Atlas Scribe"
    : state.score >= 900 ? "Lantern Bearer" : "Dusk Walker";
  sfx.win();
}

// Try to start a step in one direction. Returns true when moving.
export function tryStep(state, dir) {
  const m = state.maze;
  const k = state.keeper;
  if (state.finished || k.tx !== null) return false;
  k.face = dir;
  const nx = k.cx + dir.dx, ny = k.cy + dir.dy;
  if (wallBetween(m, k.cx, k.cy, nx, ny)) {
    if (state.bumpT <= 0) { sfx.bump(); state.bumpT = 0.25; }
    return false;
  }
  const gate = m.gateByEdge.get(edgeKey(k.cx, k.cy, nx, ny));
  if (gate && !state.gatesOpen.has(gate.id)) {
    if (state.keysHeld.has(gate.id)) {
      state.gatesOpen.add(gate.id);
      sfx.gate();
      say(state, "The brass key turns. The gate swings wide.");
    } else {
      if (state.bumpT <= 0) {
        sfx.locked();
        state.bumpT = 0.4;
        say(state, "A locked gate. Its brass key waits somewhere behind you.");
      }
      return false;
    }
  }
  k.tx = nx; k.ty = ny;
  return true;
}

export function dropChalk(state) {
  const k = state.keeper;
  const here = state.chalkMarks.some((c) => c.x === k.cx && c.y === k.cy);
  if (here || state.chalkLeft <= 0) {
    if (state.chalkLeft <= 0) say(state, "No chalk left. The atlas must carry you now.");
    else say(state, "Chalk already marks this stone.", 2.2);
    return false;
  }
  state.chalkMarks.push({ x: k.cx, y: k.cy });
  state.chalkLeft--;
  sfx.chalk();
  say(state, "Chalk mark dropped. A sentry would return you here.", 2.2);
  return true;
}

export function useFlare(state) {
  if (state.flares <= 0 || state.flareT > 0) {
    if (state.flares <= 0) say(state, "No flare charges. Star shards refill the lantern.");
    else say(state, "The flare still burns. Let it fade first.", 2.2);
    return false;
  }
  state.flares--;
  state.flareT = TIMING.flareSeconds;
  markExplored(state, state.keeper.cx, state.keeper.cy, 6.5);
  sfx.flare();
  say(state, "Flare. The atlas drinks in everything the light touches.", 2.4);
  return true;
}

function sentryCatch(state) {
  const last = state.chalkMarks[state.chalkMarks.length - 1] || state.maze.start;
  state.sentryHits++;
  state.penalty += TIMING.sentryPenaltySeconds;
  state.invulnT = 2.5;
  state.shake = 0.5;
  flash(state, "rgba(179,136,255,0.32)");
  sfx.sentry();
  const k = state.keeper;
  k.cx = last.x; k.cy = last.y; k.px = last.x; k.py = last.y; k.tx = null; k.ty = null;
  state.pathQueue = [];
  state.bufferedDir = null;
  state.bufferedT = 0;
  markExplored(state, last.x, last.y, 2.6);
  say(state, `Caught. Back to your last chalk mark, plus ${TIMING.sentryPenaltySeconds} seconds.`);
  // A chalk mark can sit on the beacon itself. Landing there with every
  // shard held relights it, same as stepping in.
  if (last.x === state.maze.exit.x && last.y === state.maze.exit.y && exitUnlocked(state)) {
    finishRun(state);
  }
}

// Advance the world. heldDir is the direction the player is holding, or null.
export function updateRun(state, dt, heldDir) {
  const frameDt = dt;
  if (state.message.t > 0) state.message.t -= dt;
  if (state.flash.t > 0) state.flash.t -= dt;
  if (state.shake > 0) state.shake -= dt;
  if (state.bumpT > 0) state.bumpT -= dt;
  if (state.invulnT > 0) state.invulnT -= dt;
  if (state.flareT > 0) state.flareT -= dt;
  if (state.bufferedT > 0) {
    state.bufferedT -= dt;
    if (state.bufferedT <= 0) state.bufferedDir = null;
  }
  if (state.finished) return;
  if (state.started) state.time += dt;

  const k = state.keeper;
  let guard = 0;
  while (guard++ < 4) {
    if (k.tx === null) {
      let moved = false;
      if (state.pathQueue.length) {
        const next = state.pathQueue[0];
        // A stroll is a chain of neighbouring cells. Anything else means
        // the keeper was moved since the click, so drop the route rather
        // than cut a corner through a hedge.
        if (Math.abs(next.x - k.cx) + Math.abs(next.y - k.cy) !== 1) {
          state.pathQueue = [];
        } else {
          const dir = { dx: Math.sign(next.x - k.cx), dy: Math.sign(next.y - k.cy) };
          if (tryStep(state, dir)) { state.pathQueue.shift(); moved = true; }
          else state.pathQueue = [];
        }
      }
      if (!moved && state.bufferedDir && tryStep(state, state.bufferedDir)) {
        moved = true;
        state.bufferedDir = null;
        state.bufferedT = 0;
      }
      if (!moved && heldDir) tryStep(state, heldDir);
      if (k.tx === null) break;
    }
    const dx = k.tx - k.px, dy = k.ty - k.py;
    const dist = Math.hypot(dx, dy);
    const step = TIMING.keeperCellsPerSecond * dt;
    k.bob += dt * 10;
    if (step >= dist) {
      k.px = k.tx; k.py = k.ty;
      const arrivedX = k.tx, arrivedY = k.ty;
      k.tx = null; k.ty = null;
      enterCell(state, arrivedX, arrivedY);
      dt = Math.max(0, dt - dist / TIMING.keeperCellsPerSecond);
      if (state.finished || dt <= 0) break;
    } else {
      k.px += (dx / dist) * step;
      k.py += (dy / dist) * step;
      break;
    }
  }

  for (const sentry of state.sentries) {
    // Sentries keep the full frame time. The keeper loop above spends dt
    // as it crosses cells, and patrol speed must not depend on that.
    sentry.at += sentry.sign * TIMING.sentryCellsPerSecond * frameDt;
    if (sentry.at >= sentry.route.length - 1) { sentry.at = sentry.route.length - 1; sentry.sign = -1; }
    if (sentry.at <= 0) { sentry.at = 0; sentry.sign = 1; }
    const lo = Math.floor(sentry.at);
    const hi = Math.min(lo + 1, sentry.route.length - 1);
    const frac = sentry.at - lo;
    sentry.px = sentry.route[lo].x + (sentry.route[hi].x - sentry.route[lo].x) * frac;
    sentry.py = sentry.route[lo].y + (sentry.route[hi].y - sentry.route[lo].y) * frac;
    if (state.invulnT <= 0 && state.started
        && Math.hypot(sentry.px - k.px, sentry.py - k.py) < 0.45) {
      sentryCatch(state);
    }
  }
}

// Walk a list of cells instantly through the real rules. Staging and the
// auto test use this so every number on screen was honestly earned.
export function walkCells(state, cells) {
  for (const cell of cells) {
    if (cell.x === state.keeper.cx && cell.y === state.keeper.cy) continue;
    const gate = state.maze.gateByEdge.get(
      edgeKey(state.keeper.cx, state.keeper.cy, cell.x, cell.y));
    if (gate && !state.gatesOpen.has(gate.id) && state.keysHeld.has(gate.id)) {
      state.gatesOpen.add(gate.id);
    }
    state.keeper.px = cell.x;
    state.keeper.py = cell.y;
    enterCell(state, cell.x, cell.y);
    if (state.finished) break;
  }
}

// Neighbours the keeper may enter right now, for mouse route finding.
export function openNeighbors(state, x, y) {
  const blocked = new Set();
  for (const gate of state.maze.gates) {
    if (!state.gatesOpen.has(gate.id) && !state.keysHeld.has(gate.id)) blocked.add(gate.id);
  }
  return neighbors(state.maze, x, y, blocked);
}
