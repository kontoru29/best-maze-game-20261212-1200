// Maze generation and route finding. A maze is a grid of cells with walls
// on the right and bottom edge of each cell, plus gates that sit on open
// edges and only yield to a brass key.

import { makeRng } from "./rng.js";

export const DIRS = [
  { dx: 1, dy: 0, name: "east" },
  { dx: -1, dy: 0, name: "west" },
  { dx: 0, dy: 1, name: "south" },
  { dx: 0, dy: -1, name: "north" },
];

export const idx = (m, x, y) => y * m.cols + x;
export const inBounds = (m, x, y) => x >= 0 && y >= 0 && x < m.cols && y < m.rows;

// Canonical name of the edge between two neighbouring cells.
export function edgeKey(x, y, nx, ny) {
  if (nx === x + 1) return `${x},${y},R`;
  if (nx === x - 1) return `${nx},${ny},R`;
  if (ny === y + 1) return `${x},${y},D`;
  return `${nx},${ny},D`;
}

export function wallBetween(m, x, y, nx, ny) {
  if (!inBounds(m, nx, ny)) return true;
  if (nx === x + 1) return m.right[idx(m, x, y)];
  if (nx === x - 1) return m.right[idx(m, nx, ny)];
  if (ny === y + 1) return m.down[idx(m, x, y)];
  return m.down[idx(m, nx, ny)];
}

// Open neighbours. blockedGates is a Set of gate ids treated as shut;
// pass null to walk through every gate (used for par and patrol routes).
export function neighbors(m, x, y, blockedGates) {
  const out = [];
  for (const d of DIRS) {
    const nx = x + d.dx, ny = y + d.dy;
    if (wallBetween(m, x, y, nx, ny)) continue;
    const gate = m.gateByEdge.get(edgeKey(x, y, nx, ny));
    if (gate && blockedGates && blockedGates.has(gate.id)) continue;
    out.push({ x: nx, y: ny, gate: gate || null });
  }
  return out;
}

export function bfs(m, from, blockedGates) {
  const dist = new Int32Array(m.cols * m.rows).fill(-1);
  const prev = new Int32Array(m.cols * m.rows).fill(-1);
  const queue = [idx(m, from.x, from.y)];
  dist[queue[0]] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const cx = cur % m.cols, cy = Math.floor(cur / m.cols);
    for (const n of neighbors(m, cx, cy, blockedGates)) {
      const ni = idx(m, n.x, n.y);
      if (dist[ni] !== -1) continue;
      dist[ni] = dist[cur] + 1;
      prev[ni] = cur;
      queue.push(ni);
    }
  }
  return { dist, prev };
}

export function pathFrom(m, prev, to) {
  const cells = [];
  let cur = idx(m, to.x, to.y);
  if (prev[cur] === -1 && cur !== prev[cur]) {
    // Caller checks reachability through dist; a lone start cell is fine.
  }
  while (cur !== -1) {
    cells.push({ x: cur % m.cols, y: Math.floor(cur / m.cols) });
    cur = prev[cur];
  }
  return cells.reverse();
}

export function findPath(m, from, to, blockedGates) {
  const { dist, prev } = bfs(m, from, blockedGates);
  if (dist[idx(m, to.x, to.y)] < 0) return null;
  return pathFrom(m, prev, to);
}

function carve(m, rng) {
  const seen = new Uint8Array(m.cols * m.rows);
  const stack = [{ x: 0, y: m.rows - 1 }];
  seen[idx(m, 0, m.rows - 1)] = 1;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = DIRS
      .map((d) => ({ x: cur.x + d.dx, y: cur.y + d.dy }))
      .filter((n) => inBounds(m, n.x, n.y) && !seen[idx(m, n.x, n.y)]);
    if (!options.length) { stack.pop(); continue; }
    const next = rng.pick(options);
    if (next.x === cur.x + 1) m.right[idx(m, cur.x, cur.y)] = false;
    if (next.x === cur.x - 1) m.right[idx(m, next.x, next.y)] = false;
    if (next.y === cur.y + 1) m.down[idx(m, cur.x, cur.y)] = false;
    if (next.y === cur.y - 1) m.down[idx(m, next.x, next.y)] = false;
    seen[idx(m, next.x, next.y)] = 1;
    stack.push(next);
  }
}

// Knock extra walls down so later gardens loop back on themselves and a
// wrong turn becomes a choice instead of a certain dead end.
function braid(m, rng, amount) {
  const candidates = [];
  for (let y = 0; y < m.rows; y++) {
    for (let x = 0; x < m.cols; x++) {
      if (x + 1 < m.cols && m.right[idx(m, x, y)]) candidates.push({ x, y, side: "R" });
      if (y + 1 < m.rows && m.down[idx(m, x, y)]) candidates.push({ x, y, side: "D" });
    }
  }
  const count = Math.floor(candidates.length * amount);
  for (const c of rng.shuffle(candidates).slice(0, count)) {
    if (c.side === "R") m.right[idx(m, c.x, c.y)] = false;
    else m.down[idx(m, c.x, c.y)] = false;
  }
}

export function degree(m, x, y) {
  return neighbors(m, x, y, null).length;
}

function farCells(m, dist, taken, want, minGap) {
  const cells = [];
  for (let y = 0; y < m.rows; y++) {
    for (let x = 0; x < m.cols; x++) {
      const d = dist[idx(m, x, y)];
      if (d > 4 && !taken.has(idx(m, x, y))) cells.push({ x, y, d });
    }
  }
  cells.sort((a, b) => b.d - a.d);
  const chosen = [];
  for (const c of cells) {
    if (chosen.length >= want) break;
    if (chosen.some((o) => Math.abs(o.x - c.x) + Math.abs(o.y - c.y) < minGap)) continue;
    chosen.push(c);
  }
  return chosen;
}

export function generateMaze(level, seedText) {
  const rng = makeRng(seedText);
  const m = {
    cols: level.cols, rows: level.rows,
    right: new Array(level.cols * level.rows).fill(true),
    down: new Array(level.cols * level.rows).fill(true),
    gates: [], gateByEdge: new Map(),
    start: { x: 0, y: level.rows - 1 },
    exit: null, shards: [], keys: [], thorns: new Set(),
    patrols: [], par: 0, solution: [],
  };
  carve(m, rng);
  braid(m, rng, level.braid);

  const fromStart = bfs(m, m.start, null);
  let best = m.start, bestDist = -1;
  for (let y = 0; y < m.rows; y++) {
    for (let x = 0; x < m.cols; x++) {
      const d = fromStart.dist[idx(m, x, y)];
      if (d > bestDist) { bestDist = d; best = { x, y }; }
    }
  }
  m.exit = best;
  m.solution = pathFrom(m, fromStart.prev, m.exit);

  const taken = new Set([idx(m, m.start.x, m.start.y), idx(m, m.exit.x, m.exit.y)]);
  const deadEnds = [];
  for (let y = 0; y < m.rows; y++) {
    for (let x = 0; x < m.cols; x++) {
      if (degree(m, x, y) === 1 && !taken.has(idx(m, x, y))) {
        deadEnds.push({ x, y, d: fromStart.dist[idx(m, x, y)] });
      }
    }
  }

  // Gates sit on the true route so they always matter. All gates are
  // placed first, then each key waits in a dead end reachable while its
  // own gate and every later gate stay shut, so no key can hide behind
  // a gate that needs another key first. Always solvable, any seed.
  for (let g = 0; g < level.gates; g++) {
    const at = Math.floor(m.solution.length * (0.45 + 0.25 * g));
    const a = m.solution[Math.min(at, m.solution.length - 2)];
    const b = m.solution[Math.min(at + 1, m.solution.length - 1)];
    const gate = { id: g, x: a.x, y: a.y, nx: b.x, ny: b.y, edge: edgeKey(a.x, a.y, b.x, b.y) };
    if (m.gateByEdge.has(gate.edge)) continue;
    m.gates.push(gate);
    m.gateByEdge.set(gate.edge, gate);
  }
  for (const gate of m.gates) {
    const shut = new Set(m.gates.filter((o) => o.id >= gate.id).map((o) => o.id));
    const reach = bfs(m, m.start, shut);
    const spots = deadEnds
      .filter((c) => reach.dist[idx(m, c.x, c.y)] > 3 && !taken.has(idx(m, c.x, c.y)))
      .sort((p, q) => q.d - p.d);
    const keyCell = spots[0] || farCells(m, reach.dist, taken, 1, 0)[0];
    if (keyCell) {
      m.keys.push({ x: keyCell.x, y: keyCell.y, gateId: gate.id });
      taken.add(idx(m, keyCell.x, keyCell.y));
    }
  }

  // Shards reward the long way round: far dead ends first, spread apart.
  const shardSpots = deadEnds
    .filter((c) => !taken.has(idx(m, c.x, c.y)))
    .sort((p, q) => q.d - p.d);
  for (const c of shardSpots) {
    if (m.shards.length >= level.shards) break;
    if (m.shards.some((o) => Math.abs(o.x - c.x) + Math.abs(o.y - c.y) < 5)) continue;
    m.shards.push({ x: c.x, y: c.y });
    taken.add(idx(m, c.x, c.y));
  }
  if (m.shards.length < level.shards) {
    for (const c of farCells(m, fromStart.dist, taken, level.shards, 5)) {
      if (m.shards.length >= level.shards) break;
      m.shards.push({ x: c.x, y: c.y });
      taken.add(idx(m, c.x, c.y));
    }
  }

  // Thorn dead ends: the sting that makes a wrong turn cost something.
  const thornSpots = rng.shuffle(deadEnds.filter((c) => !taken.has(idx(m, c.x, c.y))));
  for (const c of thornSpots.slice(0, level.thorns)) {
    m.thorns.add(idx(m, c.x, c.y));
    taken.add(idx(m, c.x, c.y));
  }

  // Sentry patrols run between two far cells along real corridors, and
  // never through a gate: a locked gate should read as a wall to everyone.
  const allGateIds = new Set(m.gates.map((g) => g.id));
  for (let s = 0; s < level.sentries; s++) {
    const anchors = farCells(m, fromStart.dist, taken, 6, 6);
    if (anchors.length < 2) break;
    const a = anchors[s % anchors.length];
    const fromA = bfs(m, a, allGateIds);
    const b = farCells(m, fromA.dist, taken, 4, 6)
      .find((c) => fromA.dist[idx(m, c.x, c.y)] >= 8)
      || anchors.find((c) => fromA.dist[idx(m, c.x, c.y)] > 4);
    if (!b) continue;
    const route = pathFrom(m, fromA.prev, b);
    if (route.length > 4) m.patrols.push(route);
  }

  // How far each cell sits from the nearest dead end. Moss and lantern
  // flicker read this, so the warning is honest maze data.
  m.deadEndDist = new Int32Array(m.cols * m.rows).fill(99);
  const queue = [];
  for (let y = 0; y < m.rows; y++) {
    for (let x = 0; x < m.cols; x++) {
      if (degree(m, x, y) === 1 && !(x === m.exit.x && y === m.exit.y)) {
        m.deadEndDist[idx(m, x, y)] = 0;
        queue.push(idx(m, x, y));
      }
    }
  }
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const cx = cur % m.cols, cy = Math.floor(cur / m.cols);
    for (const n of neighbors(m, cx, cy, null)) {
      const ni = idx(m, n.x, n.y);
      if (m.deadEndDist[ni] <= m.deadEndDist[cur] + 1) continue;
      m.deadEndDist[ni] = m.deadEndDist[cur] + 1;
      queue.push(ni);
    }
  }

  // Par: a fair route a keeper could actually walk. Keys are gathered
  // too, and a gate only opens once its key is in hand, so par never
  // promises a shortcut through a locked gate. Nearest goal first, the
  // same greedy walk the auto test plays, so par is always reachable
  // and a cleverer route can beat it.
  let par = 0, at = m.start;
  const shut = new Set(m.gates.map((g) => g.id));
  const goals = [
    ...m.shards.map((s) => ({ x: s.x, y: s.y, gateId: null })),
    ...m.keys.map((k) => ({ x: k.x, y: k.y, gateId: k.gateId })),
  ];
  while (goals.length) {
    const scan = bfs(m, at, shut);
    let bestAt = -1, bestDist = Infinity;
    goals.forEach((goal, i) => {
      const d = scan.dist[idx(m, goal.x, goal.y)];
      if (d >= 0 && d < bestDist) { bestDist = d; bestAt = i; }
    });
    if (bestAt < 0) break;
    const [next] = goals.splice(bestAt, 1);
    par += bestDist;
    at = next;
    if (next.gateId !== null) shut.delete(next.gateId);
  }
  const homeDist = bfs(m, at, shut).dist[idx(m, m.exit.x, m.exit.y)];
  par += homeDist >= 0 ? homeDist : Math.max(0, bfs(m, at, null).dist[idx(m, m.exit.x, m.exit.y)]);
  m.par = par;
  return m;
}
