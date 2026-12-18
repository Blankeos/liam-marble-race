// Shared settings and rules. Owned by the integrator; every module may import it.

export const DEFAULT_CONFIG = Object.freeze({
  mode: 'solo',        // 'solo' | 'teams'
  teamCount: 2,        // 2 | 3 (teams only)
  soloCount: 20,       // 6..40 (solo only)
  look: 'flags',       // 'colors' | 'emojis' | 'flags' | 'months'  (Countries is the default)
  theme: 'sky',        // 'sky' | 'space' | 'candy'
  speed: 'normal',     // 'short' | 'normal' | 'long'
});

export const SOLO_COUNTS = [6, 10, 15, 20, 30, 40];

export const LOOKS = [
  { id: 'colors', label: 'Colors', emoji: '🎨' },
  { id: 'emojis', label: 'Emojis', emoji: '😀' },
  { id: 'flags', label: 'Countries', emoji: '🌍' },
  { id: 'months', label: 'Months', emoji: '📅' },
];

// Months look: always 12 marbles (one per month). Teams split the 12 evenly, so only these counts.
export const MONTH_COUNT = 12;
export const MONTH_TEAM_COUNTS = [2, 3, 4, 6];
export const MONTH_TEAM_DEFAULT = 4;   // the 4 seasons

// Game speed: how many marbles must go out each round (fallen + last places).
// The game ALWAYS continues until exactly one marble is left.
export const SPEEDS = [
  { id: 'short', label: 'Short', emoji: '⚡', frac: 0.3 },
  { id: 'normal', label: 'Normal', emoji: '🏁', frac: 0.15 },
  { id: 'long', label: 'Long', emoji: '🐢', frac: 0 },
];

// Teams: 2..8 teams, split evenly with a total close to 40.
export const TEAM_MIN = 2;
export const TEAM_MAX = 8;
export const TEAM_SIZES = { 2: 20, 3: 13, 4: 10, 5: 8, 6: 7, 7: 6, 8: 5 };

export function teamSize(teamCount) {
  return TEAM_SIZES[teamCount] || TEAM_SIZES[2];
}

/** Marbles per team for this config (Months splits its 12 marbles). */
export function teamSizeFor(cfg, teamCount = cfg.teamCount) {
  if (cfg.look === 'months') return MONTH_COUNT / (MONTH_TEAM_COUNTS.includes(teamCount) ? teamCount : MONTH_TEAM_DEFAULT);
  return teamSize(teamCount);
}

/** Nearest valid team count for the look (Months: 2, 3, 4 or 6). dir = -1/+1 when stepping. */
export function validTeamCount(cfg, n, dir = 0) {
  n = Math.max(TEAM_MIN, Math.min(TEAM_MAX, Math.round(Number(n)) || TEAM_MIN));
  if (cfg.look !== 'months') return n;
  if (MONTH_TEAM_COUNTS.includes(n)) return n;
  if (dir > 0) return MONTH_TEAM_COUNTS.find((k) => k > n) || MONTH_TEAM_COUNTS[MONTH_TEAM_COUNTS.length - 1];
  if (dir < 0) return [...MONTH_TEAM_COUNTS].reverse().find((k) => k < n) || MONTH_TEAM_COUNTS[0];
  return MONTH_TEAM_DEFAULT;
}

export function marbleCountFor(cfg) {
  if (cfg.look === 'months') return MONTH_COUNT;
  if (cfg.mode === 'teams') return cfg.teamCount * teamSize(cfg.teamCount);
  return cfg.soloCount;
}

/** Minimum marbles eliminated this round. Always >= 1 and <= aliveCount - 1. */
export function minEliminations(aliveCount, speedId) {
  const s = SPEEDS.find((x) => x.id === speedId) || SPEEDS[1];
  const n = Math.max(1, Math.ceil(aliveCount * s.frac));
  return Math.min(n, Math.max(1, aliveCount - 1));
}

export const MARBLE_RADIUS = 14;   // world units
export const WORLD_WIDTH = 1000;   // world units; y grows downward
export const SEG_RADIUS = 7;       // half-thickness of static segments
export const SPINNER_RADIUS = 8;   // half-thickness of spinner bars
