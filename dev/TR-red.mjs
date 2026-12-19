// Red = respawn analysis (owner TR). Run: node dev/TR-red.mjs [races=60] [--n=40]
// Races generated tracks with RP's physics and reports, per kind of red piece (pad / bar / spinner),
// how many marbles it sends back, and the marbles that loop (>= 3 respawns in one race) with where.
import { generateTrack, deserializeTrack, serializeTrack } from '../js/tracks.js';
import * as PHY from '../js/physics.js';
import { MARBLE_RADIUS, SEG_RADIUS, SPINNER_RADIUS } from '../js/config.js';
const { World, STEP, EV_FALL, EV_FINISH, EV_RESPAWN } = PHY;
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.split('=')[1] : d; };
const RACES = Number(process.argv[2]) || 60, N = Number(arg('n', 40));
// --rotate: experiment, each repeated respawn of a marble starts at a different spot (what RP may do)
if (process.argv.includes('--rotate')) {
  const orig = World.prototype._placeRespawn;
  World.prototype._placeRespawn = function (i) {
    const k = this.cp[i], cp = k >= 0 ? this.cps[k] : null;
    const rot = (this.respawns[i] + i) | 0;
    if (cp && cp.xs && cp.xs.length > 1) { const xs = cp.xs; const r = rot % xs.length; const save = xs.slice(); cp.xs = save.slice(r).concat(save.slice(0, r)); orig.call(this, i); cp.xs = save; return; }
    if (!cp) { const sp = this.track.spawn, save = { ...sp }; const off = ((rot * 3) % 7 - 3) * 90; sp.x0 += off; sp.x1 += off; orig.call(this, i); Object.assign(sp, save); return; }
    orig.call(this, i);
  };
}

function which(tr, x, y, t) {
  for (const z of tr.zones) if (x >= z.x - 2 && x <= z.x + z.w + 2 && y >= z.y - 2 && y <= z.y + z.h + 2) return 'pad@' + Math.round(z.y);
  let best = null, bd = 1e9;
  for (const s of tr.segments) if (s.danger) {
    const dx = s.x2 - s.x1, dy = s.y2 - s.y1, l2 = dx * dx + dy * dy;
    const u = Math.max(0, Math.min(1, ((x - s.x1) * dx + (y - s.y1) * dy) / l2));
    const d = Math.hypot(s.x1 + dx * u - x, s.y1 + dy * u - y);
    if (d < bd) { bd = d; best = 'bar@' + Math.round(s.y1); }
  }
  for (const s of tr.spinners) if (s.danger) {
    const d = Math.hypot(s.x - x, s.y - y) - s.len / 2;
    if (d < bd) { bd = d; best = 'spin@' + Math.round(s.y) + ' len' + Math.round(s.len); }
  }
  return best;
}
const kinds = {}, loops = [];
let tot = 0;
for (let k = 0; k < RACES; k++) {
  const tr = deserializeTrack(serializeTrack(generateTrack({ seed: 9000 + k * 131, round: k, aliveCount: N })));
  const w = new World(tr, N, 3 + k);
  const sp = tr.spawn, gap = MARBLE_RADIUS * 2 + 6, cols = Math.floor((sp.x1 - sp.x0) / gap);
  for (let i = 0; i < N; i++) w.addMarble(sp.x0 + gap / 2 + (i % cols) * gap + (w.rand() - 0.5) * 6, sp.y1 - gap / 2 - Math.floor(i / cols) * gap);
  const hist = Array.from({ length: N }, () => []);
  let done = 0, steps = 0;
  while (done < N && steps < 60 / STEP) {
    w.step(); steps++;
    for (let e = 0; e < w.evCount; e++) {
      const ty = w.evType[e], i = w.evId[e];
      if (ty === EV_FALL || ty === EV_FINISH) done++;
      else if (ty === EV_RESPAWN) {
        const wh = which(tr, w.x[i], w.y[i]);
        const kind = wh ? wh.split('@')[0] : '?';
        kinds[kind] = (kinds[kind] || 0) + 1; tot++;
        hist[i].push(`${wh} (${Math.round(w.x[i])},${Math.round(w.y[i])}) cp${w.cp[i]}`);
      }
    }
    w.evCount = 0;
  }
  for (let i = 0; i < N; i++) if (hist[i].length >= 3) loops.push({ k, i, cps: tr.checkpoints.map((c) => c.y + ':' + c.xs.join(',')), h: hist[i] });
  if (k < 3 || done < N) console.log(`race ${k}: time ${(steps * STEP).toFixed(1)}s done ${done}/${N} red: pads ${tr.zones.length} bars ${tr.segments.filter((s) => s.danger).length} spins ${tr.spinners.filter((s) => s.danger).length} cps ${tr.checkpoints.map((c) => c.y).join(',')}`);
}
const same = loops.filter((l) => { const c = {}; for (const h of l.h) { const p = h.split(' (')[0]; c[p] = (c[p] || 0) + 1; } return Math.max(...Object.values(c)) >= 3; });
console.log(`respawns per race ${(tot / RACES).toFixed(2)}  by kind`, kinds, `  >=3 in a race: ${loops.length}, at cap (5): ${loops.filter((l) => l.h.length >= 5).length}, same piece >=3x (loop): ${same.length}`);
for (const l of same.slice(0, 6)) console.log(`race ${l.k} marble ${l.i}  cps ${l.cps.join(' | ')}\n   ` + l.h.join('\n   '));
