// Boot, screens, mouse walking, screenshot staging and the auto test.
// Staging walks real routes through the real rules, so every number in
// a screenshot was earned the same way a player earns it.

import { LEVELS } from "./levels.js";
import { findPath, idx } from "./maze.js";
import {
  createRun, updateRun, walkCells, dropChalk, useFlare, elapsed, finishRun, setBuffered,
} from "./state.js";
import { drawScene, cellGeometry } from "./render.js";
import { createInput } from "./input.js";
import { unlockAudio, setMuted, isMuted } from "./audio.js";

const canvas = document.getElementById("stage");
const ctx = canvas.getContext("2d");
const params = new URLSearchParams(location.search);
const seedOverride = params.get("seed") || null;

const ui = {
  screen: "playing",
  unlocked: 1,
  totals: { time: 0, moves: 0, score: 0 },
  counted: false,
  countedGardens: new Set(),
};
try {
  ui.unlocked = Math.min(5, Math.max(1, Number(localStorage.getItem("lanternAtlasUnlocked")) || 1));
} catch { /* private mode: unlocks simply do not persist */ }

let state = createRun(Math.min(4, Math.max(0, Number(params.get("level")) || 0)), seedOverride);

function startLevel(index) {
  state = createRun(index, seedOverride);
  ui.screen = "playing";
  ui.counted = false;
}

function blockedGates() {
  const blocked = new Set();
  for (const gate of state.maze.gates) {
    if (!state.gatesOpen.has(gate.id) && !state.keysHeld.has(gate.id)) blocked.add(gate.id);
  }
  return blocked;
}

// Walk to one cell along a real route. Returns false when unreachable.
function keeperCell() {
  return { x: state.keeper.cx, y: state.keeper.cy };
}

function walkTo(target) {
  const path = findPath(state.maze, keeperCell(), target, blockedGates());
  if (!path) return false;
  walkCells(state, path.slice(1));
  return true;
}

// Gather keys and shards in nearest reachable order, then optionally
// head for the beacon. Used by staging and the auto test alike.
function gatherAll(thenExit) {
  for (let guard = 0; guard < 24 && !state.finished; guard++) {
    const goals = [];
    state.maze.shards.forEach((shard, i) => {
      if (!state.shardsTaken.has(i)) goals.push(shard);
    });
    for (const key of state.maze.keys) {
      if (!state.keysHeld.has(key.gateId)) goals.push(key);
    }
    if (!goals.length) break;
    let best = null, bestLen = Infinity;
    for (const goal of goals) {
      const path = findPath(state.maze, keeperCell(), goal, blockedGates());
      if (path && path.length < bestLen) { best = goal; bestLen = path.length; }
    }
    if (!best || !walkTo(best)) break;
  }
  if (thenExit && !state.finished) walkTo(state.maze.exit);
}

// Honest staging clock: steps taken at a thoughtful walking pace.
function settleClock() {
  state.time = state.moves * 0.42;
  state.started = true;
}

function stageShot(name) {
  if (name === "cover") {
    startLevel(0);
    const shard = state.maze.shards[0];
    walkTo(shard);
    const nextShard = state.maze.shards[1] || state.maze.exit;
    const path = findPath(state.maze, keeperCell(), nextShard, blockedGates());
    if (path) walkCells(state, path.slice(1, Math.max(2, Math.floor(path.length * 0.55))));
    dropChalk(state);
    settleClock();
    state.message = { text: "One shard held. The atlas remembers the way back.", t: 99 };
  } else if (name === "gate") {
    startLevel(1);
    const key = state.maze.keys[0];
    if (key) walkTo(key);
    const gate = state.maze.gates[0];
    if (gate) {
      // Approach the shut gate itself, key in hand, without opening it.
      const path = findPath(state.maze, keeperCell(), { x: gate.x, y: gate.y }, new Set([gate.id]));
      if (path) walkCells(state, path.slice(1));
    }
    dropChalk(state);
    useFlare(state);
    settleClock();
    state.message = { text: "Brass key in hand, flare burning, gate ahead.", t: 99 };
  } else if (name === "sentry") {
    startLevel(3);
    const route = state.maze.patrols[0];
    if (route) {
      // Stand on the patrol ground nearest the garden heart.
      const midX = state.maze.cols / 2, midY = state.maze.rows / 2;
      const near = route.reduce((best, cell) =>
        Math.hypot(cell.x - midX, cell.y - midY) < Math.hypot(best.x - midX, best.y - midY) ? cell : best,
        route[0]);
      // Reach the patrol ground honestly: key first if the way is gated.
      gatherKeysOnly();
      walkTo(near);
      const sentry = state.sentries[0];
      if (sentry) {
        let bestAt = 0, bestDist = Infinity;
        sentry.route.forEach((cell, i) => {
          const d = Math.hypot(cell.x - state.keeper.cx, cell.y - state.keeper.cy);
          if (d < bestDist) { bestDist = d; bestAt = i; }
        });
        // Three cells out and closing, so both figures read clearly and
        // the wisp arrives as a threat, not a teleport to the start.
        sentry.at = bestAt + 3 < sentry.route.length ? bestAt + 3 : Math.max(0, bestAt - 3);
        sentry.sign = sentry.at > bestAt ? -1 : 1;
        const cell = sentry.route[Math.floor(sentry.at)];
        sentry.px = cell.x; sentry.py = cell.y;
      }
    }
    dropChalk(state);
    settleClock();
    // The staged moment holds still: the clock shows the walk that got
    // here, and the sentry cannot catch the keeper mid portrait.
    state.started = false;
    state.message = { text: "A sentry walks this hall. Chalk is your way home.", t: 99 };
  } else if (name === "win") {
    startLevel(0);
    gatherAll(true);
    settleClock();
    if (state.finished) {
      // Retally through the same finish path so the card score
      // includes the settled clock, exactly as a played run would.
      finishRun(state);
      ui.screen = "levelWin";
    }
  }
}

function gatherKeysOnly() {
  for (const key of state.maze.keys) {
    if (!state.keysHeld.has(key.gateId)) walkTo(key);
  }
}

function runAutoTest() {
  startLevel(0);
  gatherAll(true);
  settleClock();
  if (state.finished) finishRun(state);
  const ok = state.finished && state.moves > 0;
  document.title = ok
    ? `TEST PASS moves=${state.moves} par=${state.maze.par} shards=${state.shardsTaken.size} score=${state.score}`
    : `TEST FAIL moves=${state.moves} shards=${state.shardsTaken.size} finished=${state.finished}`;
  if (state.finished) ui.screen = "levelWin";
}

const input = createInput(canvas, {
  onAnyKey: unlockAudio,
  onDirection(dir) {
    if (ui.screen !== "playing") return;
    // A hand on the keys outranks a mouse stroll already under way.
    state.pathQueue = [];
    setBuffered(state, dir);
  },
  onFlare() { if (ui.screen === "playing") useFlare(state); },
  onChalk() { if (ui.screen === "playing") dropChalk(state); },
  onRestart() { if (ui.screen === "playing" || ui.screen === "paused") startLevel(state.levelIndex); },
  onPause() {
    if (ui.screen === "playing") ui.screen = "paused";
    else if (ui.screen === "paused") ui.screen = "playing";
  },
  onMute() { setMuted(!isMuted()); },
  onConfirm() {
    if (ui.screen === "levelWin") {
      if (state.levelIndex < LEVELS.length - 1) startLevel(state.levelIndex + 1);
      else ui.screen = "campaignWin";
    } else if (ui.screen === "campaignWin") {
      ui.totals = { time: 0, moves: 0, score: 0 };
      ui.countedGardens = new Set();
      startLevel(0);
    }
  },
  onLevel(index) {
    if (index < ui.unlocked) startLevel(index);
  },
  onTap(x, y, shift) {
    if (ui.screen !== "playing") return;
    if (shift) { dropChalk(state); return; }
    const { cell, ox, oy } = cellGeometry(state);
    const cx = Math.floor((x - ox) / cell);
    const cy = Math.floor((y - oy) / cell);
    const m = state.maze;
    if (cx < 0 || cy < 0 || cx >= m.cols || cy >= m.rows) return;
    const hint = (text) => { state.message = { text, t: 2.6 }; };
    if (!state.explored.has(idx(m, cx, cy))) {
      hint("That stone is still dark. Click a tile the atlas has drawn.");
      return;
    }
    // Route from the cell the keeper is stepping into, not the one being
    // left, so a click mid step still chains neighbouring cells.
    const from = state.keeper.tx !== null
      ? { x: state.keeper.tx, y: state.keeper.ty }
      : keeperCell();
    const path = findPath(m, from, { x: cx, y: cy }, blockedGates());
    if (!path) {
      hint("No drawn route reaches there yet. A gate may bar the way.");
      return;
    }
    if (path.length > 1) {
      const drawn = path.slice(1).filter((c) => state.explored.has(idx(m, c.x, c.y)));
      if (drawn.length !== path.length - 1) {
        hint("The way there crosses dark stone. Draw more of the atlas first.");
        state.pathQueue = [];
      } else {
        state.pathQueue = drawn;
      }
    }
  },
});

if (params.get("shot")) stageShot(params.get("shot"));
if (params.get("test") === "auto") runAutoTest();
window.__lantern = { get state() { return state; }, ui };

let last = performance.now();
function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - last) / 1000);
  last = nowMs;
  if (ui.screen === "playing") {
    updateRun(state, dt, input.heldDir());
    if (state.finished && !ui.counted) {
      ui.counted = true;
      // Each garden feeds the campaign totals once. Replaying a garden
      // for a better card must not inflate the night.
      if (!ui.countedGardens.has(state.levelIndex)) {
        ui.countedGardens.add(state.levelIndex);
        ui.totals.time += elapsed(state);
        ui.totals.moves += state.moves;
        ui.totals.score += state.score;
      }
      ui.unlocked = Math.max(ui.unlocked, Math.min(5, state.levelIndex + 2));
      try { localStorage.setItem("lanternAtlasUnlocked", String(ui.unlocked)); } catch { /* ignore */ }
      ui.screen = "levelWin";
    }
  }
  drawScene(ctx, state, ui, nowMs / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
