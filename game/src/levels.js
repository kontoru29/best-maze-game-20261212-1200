// The five gardens of the campaign. Each one grows for a reason:
// wider stone, more loops to tempt you, then gates, darkness and sentries.

export const LEVELS = [
  {
    name: "First Dusk",
    cols: 17, rows: 13, braid: 0.06, shards: 2, gates: 0,
    thorns: 2, sentries: 0, lantern: 4.6, darkness: 0.48,
    chalk: 5, flares: 2, seed: "atlas-one",
    lesson: "Gather every star shard, then reach the golden beacon.",
  },
  {
    name: "Hedge Court",
    cols: 21, rows: 15, braid: 0.12, shards: 3, gates: 1,
    thorns: 4, sentries: 0, lantern: 4.2, darkness: 0.55,
    chalk: 6, flares: 2, seed: "atlas-two",
    lesson: "A brass key opens the gate. Chalk marks the way back.",
  },
  {
    name: "Thorn Gallery",
    cols: 25, rows: 17, braid: 0.16, shards: 3, gates: 1,
    thorns: 8, sentries: 1, lantern: 3.9, darkness: 0.62,
    chalk: 7, flares: 3, seed: "atlas-three",
    lesson: "Moss thickens near dead ends. A sentry walks these halls.",
  },
  {
    name: "Sentry Deep",
    cols: 27, rows: 19, braid: 0.2, shards: 4, gates: 2,
    thorns: 10, sentries: 2, lantern: 3.6, darkness: 0.68,
    chalk: 8, flares: 3, seed: "atlas-four",
    lesson: "Two gates, two keys. Spend a flare before you commit.",
  },
  {
    name: "The Long Night",
    cols: 31, rows: 21, braid: 0.24, shards: 5, gates: 2,
    thorns: 14, sentries: 3, lantern: 3.3, darkness: 0.75,
    chalk: 10, flares: 4, seed: "atlas-five",
    lesson: "The last beacon. Trust the atlas you have drawn.",
  },
];
