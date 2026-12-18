// Headless hit-event recorder (owner H). Run: node dev/H-hitlog.mjs [--n=40] [--seed=4242] [--secs=15] [--out=dev/H-hitlog.json] [--stats]
// Runs physics.js on a real generated track (gate start, like race.js), emulates race.js's camera for an
// iPad-portrait viewport, and records every contact per physics step: { t, i, kind, speed, x, y, other, vis, hl, v }.
// --stats prints the impact-speed distribution per kind (to tune hits.js's soft-contact threshold).
// The JSON log feeds dev/H-hits.html (offline render of the collision sounds for the preview clip).
import { writeFileSync } from 'node:fs';
import { World, STEP, ACTIVE, HIT_STATIC, HIT_BUMPER, HIT_MARBLE, HIT_SPINNER, HIT_WALL, HIT_PEG } from '../js/physics.js';
import { generateTrack } from '../js/tracks.js';
import { MARBLE_RADIUS, minEliminations, SEG_RADIUS, WORLD_WIDTH } from '../js/config.js';

const arg = (k, d) => { const a = process.argv.find((s) => s.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
const N = Number(arg('n', 40)), SEED = Number(arg('seed', 4242)), SECS = Number(arg('secs', 15));
const OUT = arg('out', ''), STATS = process.argv.includes('--stats');
const KIND = { [HIT_STATIC]: 'ramp', [HIT_BUMPER]: 'bumper', [HIT_MARBLE]: 'marble', [HIT_SPINNER]: 'spinner', [HIT_WALL]: 'wall', [HIT_PEG]: 'peg' };

const track = generateTrack({ seed: SEED, round: 1, themeId: 'sky', aliveCount: N, minElims: minEliminations(N, 'normal'), prevSignature: '' });
const w = new World(track, N, SEED);
// spawn like race.js: rows resting on the gate bar under the spawn rect
const sp = track.spawn, R = MARBLE_RADIUS, gy = sp.y1 + SEG_RADIUS + 2;
w.setGate(gy, sp.x0 - 60, sp.x1 + 60);
const gap = R * 2 + 1, cols = Math.max(1, Math.floor((sp.x1 - sp.x0 - 6) / gap));
for (let k = 0; k < N; k++) w.addMarble(sp.x0 + R + 3 + (k % cols) * gap + (Math.floor(k / cols) % 2) * R, gy - SEG_RADIUS - R - 0.5 - Math.floor(k / cols) * (gap - 3), R);
for (let s = 0; s < 120; s++) { w.step(); w.evCount = 0; }
for (let i = 0; i < N; i++) { w.hit[i] = 0; w.vx[i] = 0; w.vy[i] = 0; }
w.openGate();
for (let i = 0; i < N; i++) { w.vx[i] += (w.rand() - 0.5) * 50; w.vy[i] += 20 + w.rand() * 30; }

// camera (race.js _updateCamera, simplified): iPad portrait 820x1180 → base = 0.82
const tw = track.width || WORLD_WIDTH, visH = 1180 / (820 / tw), visW = tw;
const HL = 0;                    // highlighted (player) marble
let camY = sp.y0 + visH / 2 - 90, camX = tw / 2;
const events = [];
const hist = {};
let t = 0, frame = 0;
const steps = Math.round(SECS / STEP);
for (let s = 0; s < steps; s++) {
  w.step(); w.evCount = 0; t += STEP;
  if (s % 2 === 1) {             // 60 Hz camera update
    let sumW = 0, sumY = 0, y1 = -1e9;
    for (let i = 0; i < N; i++) {
      if (w.state[i] !== ACTIVE) continue;
      const wt = i === HL ? 4 : 1; sumW += wt; sumY += w.y[i] * wt; if (w.y[i] > y1) y1 = w.y[i];
    }
    if (sumW) {
      const mean = sumY / sumW;
      let ty = mean + (y1 - mean) * 0.45;
      if (ty < y1 - visH * 0.36) ty = y1 - visH * 0.36;
      if (w.state[HL] === ACTIVE) { const m = visH * 0.34; ty = Math.max(w.y[HL] - m, Math.min(w.y[HL] + m, ty)); }
      camY += (ty - camY) * (1 - Math.exp(-3 / 60));
    }
    frame++;
  }
  for (let i = 0; i < N; i++) {
    const h = w.hit[i];
    if (h <= 0) continue;
    w.hit[i] = 0;
    const kind = KIND[w.hitKind[i]] || 'ramp';
    const v = Math.hypot(w.vx[i], w.vy[i]);
    const hy = w.hitY[i];
    const vis = hy > camY - visH / 2 - 40 && hy < camY + visH / 2 + 40 ? 1 : 0;
    if (STATS) {
      const H = hist[kind] || (hist[kind] = { n: 0, b: new Array(8).fill(0), roll: 0 });
      H.n++;
      const edges = [10, 30, 60, 100, 150, 250, 400, 1e9];
      for (let b = 0; b < edges.length; b++) if (h < edges[b]) { H.b[b]++; break; }
      if (h < 60 && v > 300 && (kind === 'ramp' || kind === 'wall')) H.roll++;
    }
    if (h < 20 && !(v > 250 && (kind === 'ramp' || kind === 'wall'))) continue;   // keep rolling contacts for the rumble
    events.push({
      t: +t.toFixed(4), i, kind, speed: +h.toFixed(1), x: +((w.hitX[i] - camX) / visW + 0.5).toFixed(3), y: +hy.toFixed(0),
      other: kind === 'marble' ? w.hitOther[i] : -1, vis, hl: i === HL ? 1 : 0, v: +v.toFixed(0),
    });
  }
}
if (STATS) {
  console.log(`n=${N} seed=${SEED} ${SECS}s: contacts per kind by impact speed  [<10, <30, <60, <100, <150, <250, <400, 400+]  (per second)`);
  for (const [k, H] of Object.entries(hist)) console.log(k.padEnd(8), String(H.n).padStart(7), H.b.map((x) => (x / SECS).toFixed(1).padStart(7)).join(''), ' rolling-fast/s', (H.roll / SECS).toFixed(1));
}
console.log(`${events.length} events (>= 20 units/s or fast rolling) in ${SECS}s, ${events.filter((e) => e.speed >= 80).length} >= 80`);
if (OUT) { writeFileSync(OUT, JSON.stringify({ n: N, seed: SEED, secs: SECS, events })); console.log('wrote', OUT); }
