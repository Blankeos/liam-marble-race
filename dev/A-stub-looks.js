// Dev stub (owner A): marble identities for A's harness when js/looks.js is missing (?stub=looks).
export function makeMarbles(cfg) {
  const n = cfg.mode === 'teams' ? (cfg.teamCount === 3 ? 39 : 40) : cfg.soloCount;
  const tc = ['#ff3b3b', '#2f7bff', '#2fd16b'];
  return Array.from({ length: n }, (_, id) => {
    const team = cfg.mode === 'teams' ? id % cfg.teamCount : null;
    return { id, name: team != null ? 'T' + team + ' ' + id : 'M' + id, color: team != null ? tc[team] : hex((id * 137.5) % 360), label: '', team };
  });
}
export function teamInfo(cfg) {
  if (cfg.mode !== 'teams') return [];
  return Array.from({ length: cfg.teamCount }, (_, index) => ({ index, name: ['Red', 'Blue', 'Green'][index] + ' Team', color: ['#ff3b3b', '#2f7bff', '#2fd16b'][index], label: '' }));
}

function hex(h) {
  const f = (n) => { const k = (n + h / 30) % 12; const v = 0.55 - 0.45 * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return Math.round(v * 255).toString(16).padStart(2, '0'); };
  return '#' + f(0) + f(8) + f(4);
}
