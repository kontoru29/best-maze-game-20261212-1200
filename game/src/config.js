// Shared layout and palette for Lantern Atlas. One canvas, one dusk garden.

export const VIEW = {
  width: 1280,
  height: 720,
  mazeX: 28,
  mazeY: 84,
  mazeW: 856,
  mazeH: 608,
  panelX: 908,
  panelW: 344,
};

export const COLORS = {
  night: "#07131c",
  deepTeal: "#0b2231",
  floorA: "#17384a",
  floorB: "#14303f",
  floorLitA: "#1e4552",
  floorLitB: "#1b3e4a",
  hedge: "#123c33",
  hedgeTop: "#1d5c46",
  hedgeEdge: "#2e7d5b",
  moss: "#57a773",
  stone: "#8fb8ad",
  parchment: "#e8d9b0",
  parchmentDark: "#c9b078",
  ink: "#2c2416",
  gold: "#ffc857",
  goldBright: "#ffe9a8",
  ember: "#ff9a3c",
  shard: "#9be7ff",
  sentry: "#b388ff",
  danger: "#ff6b5e",
  chalk: "#f4f1e6",
  text: "#f2e8cf",
  dimText: "#a8bfb4",
};

export const TIMING = {
  keeperCellsPerSecond: 6.4,
  sentryCellsPerSecond: 2.1,
  flareSeconds: 3.2,
  thornPenaltySeconds: 5,
  sentryPenaltySeconds: 10,
};
