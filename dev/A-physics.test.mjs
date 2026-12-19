// Headless physics soak test (owner A). Run: node dev/A-physics.test.mjs [races] [--real] [--n=56]
// Simulates full races and reports duration, falls, timeouts, nudges, escapes/tunnels.
import { World, STEP, ACTIVE, FINISHED, GONE, EV_FINISH, EV_FALL } from '../js/physics.js';
import { MARBLE_RADIUS } from '../js/config.js';
import { buildTestTrack } from './A-stub-tracks.js';
const minEliminations = () => 1; // game speed was removed (pits scale with aliveCount)

const races = Number(process.argv[2]) || 20;
const useReal = process.argv.includes('--real');
const nArg = process.argv.find((a) => a.startsWith('--n='));
const N = nArg ? Number(nArg.slice(4)) : 40;
let gen = null;
if (useReal) gen = (await import('../js/tracks.js')).generateTrack;

function spawn(world, track, n, rand) {
  const sp = track.spawn, gap = MARBLE_RADIUS * 2 + 6;
  const cols = Math.max(1, Math.floor((sp.x1 - sp.x0) / gap));
  const slots = [];
  for (let k = 0; k < n; k++) slots.push(k);
  for (let k = n - 1; k > 0; k--) { const j = Math.floor(rand() * (k + 1)); [slots[k], slots[j]] = [slots[j], slots[k]]; }
  for (let k = 0; k < n; k++) {
    const s = slots[k], c = s % cols, r = Math.floor(s / cols);
    world.addMarble(sp.x0 + gap / 2 + c * gap + (rand() - 0.5) * 4, sp.y1 - gap / 2 - r * gap);
  }
}

let stepMs = 0, stepTotal = 0;
const tot = { time: 0, fell: 0, timeouts: 0, nudges: 0, rescues: 0, escapes: 0, tunnels: 0 };
let prevSig = '';
for (let k = 0; k < races; k++) {
  const n = N;
  const track = gen ? gen({ seed: 1000 + k * 7, round: k, themeId: 'sky', aliveCount: n, minElims: minEliminations(n, 'normal'), prevSignature: prevSig }) : buildTestTrack(k % 3);
  prevSig = track.signature;
  const w = new World(track, n, 99 + k);
  spawn(w, track, n, () => w.rand());
  let done = 0, fell = 0, steps = 0;
  const maxSteps = 60 / STEP;
  let escapes = 0, tunnels = 0;
  while (done < n && steps < maxSteps) {
    const ts = performance.now();
    w.step(); steps++;
    stepMs += performance.now() - ts;
    for (let e = 0; e < w.evCount; e++) { done++; if (w.evType[e] === EV_FALL) fell++; }
    w.evCount = 0;
    for (let i = 0; i < n; i++) {
      if (w.state[i] === GONE) continue;
      if (w.x[i] < 0 || w.x[i] > track.width || w.y[i] > track.height + 1 || !Number.isFinite(w.x[i])) escapes++;
      // tunnel check: centre too deep inside any segment capsule
      for (const s of track.segments) {
        const dx = s.x2 - s.x1, dy = s.y2 - s.y1, L2 = dx * dx + dy * dy;
        let t = L2 ? ((w.x[i] - s.x1) * dx + (w.y[i] - s.y1) * dy) / L2 : 0; t = Math.max(0, Math.min(1, t));
        const d = Math.hypot(w.x[i] - s.x1 - dx * t, w.y[i] - s.y1 - dy * t);
        if (d < 7 + 14 - 8) tunnels++;
      }
    }
  }
  const time = steps * STEP;
  const to = done < n;
  let maxStuckY = 0;
  if (to) for (let i = 0; i < n; i++) if (w.state[i] === ACTIVE) maxStuckY = Math.max(maxStuckY, w.y[i]);
  console.log(`race ${k}: ${time.toFixed(1)}s fell=${fell} timeout=${to}${to ? ' (left ' + (n - done) + ', e.g. y=' + maxStuckY.toFixed(0) + ')' : ''} nudges=${w.nudgeCount} rescues=${w.rescueCount} escapes=${escapes} deepPen=${tunnels}`);
  stepTotal += steps;
  tot.time += time; tot.fell += fell; tot.timeouts += to; tot.nudges += w.nudgeCount; tot.rescues += w.rescueCount; tot.escapes += escapes; tot.tunnels += tunnels;
}
console.log(`n=${N}: physics ${(stepMs / stepTotal * 1000).toFixed(1)} µs per step (${(stepMs / stepTotal * 2).toFixed(2)} ms per 60 Hz frame at 1x, ${(stepMs / stepTotal * 4).toFixed(2)} ms at 2x)`);
console.log(`AVG time ${(tot.time / races).toFixed(1)}s, fell ${(tot.fell / races).toFixed(1)}, timeouts ${tot.timeouts}, nudges ${(tot.nudges / races).toFixed(1)}, rescues ${tot.rescues}, escapes ${tot.escapes}, deepPen ${tot.tunnels}`);
