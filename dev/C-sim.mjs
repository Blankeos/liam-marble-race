// Headless check of C's tracks (owner C). Run: node dev/C-sim.mjs [tracks] [--sim]
// 1) static sanity over many generated tracks; 2) with --sim, races with A's physics to measure
//    pit falls vs the wanted budget, race time, timeouts.
import { generateTrack, pitBudget, TRACK_TUNING, THEMES, serializeTrack, deserializeTrack } from '../js/tracks.js';
import { MARBLE_RADIUS } from '../js/config.js';
const minEliminations = () => 1; // game speed was removed; pits now scale with aliveCount only
import { checkTrack } from './C-check.js';

const N = Number(process.argv[2]) || 300;
const doSim = process.argv.includes('--sim');
const tune = process.argv.find((a) => a.startsWith('--tune='));
if (tune) TRACK_TUNING.pitCatch = Number(tune.split('=')[1]);

let prev = '', issues = {}, bad = 0, hmin = 1e9, hmax = 0, dup = 0, notJson = 0;
// Track must be plain JSON data (future editor saves/loads it): only plain objects/arrays, strings, finite numbers, booleans
function plainIssue(v, path) {
  if (v === null || typeof v === 'string' || typeof v === 'boolean') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? null : `${path} = ${v}`;
  if (typeof v !== 'object') return `${path} is ${typeof v}`;
  const proto = Object.getPrototypeOf(v);
  if (proto !== Object.prototype && proto !== Array.prototype) return `${path} is a ${v.constructor && v.constructor.name}`;
  for (const k of Object.keys(v)) { if (v[k] === undefined) continue; const e = plainIssue(v[k], path + '.' + k); if (e) return e; }
  return null;
}
const seen = new Set();
for (let k = 0; k < N; k++) {
  const alive = [40, 39, 30, 20, 12, 6, 4, 3, 2][k % 9];
  const speed = ['short', 'normal', 'long'][k % 3];
  const tr = generateTrack({ seed: 777 + k * 31, round: k % 7, themeId: 'sky', aliveCount: alive, minElims: minEliminations(alive, speed), prevSignature: prev });
  if (tr.signature === prev) dup++;
  prev = tr.signature;
  const themeId = Object.keys(THEMES)[k % Object.keys(THEMES).length];
  tr.themeId = themeId;
  const pe = plainIssue(tr, 'track');
  const back = deserializeTrack(serializeTrack(tr));
  if (pe || JSON.stringify(back) !== JSON.stringify(tr)) { notJson++; if (notJson <= 3) console.log('not plain JSON:', pe || 'round-trip differs'); }
  const r = checkTrack(tr);
  hmin = Math.min(hmin, tr.height); hmax = Math.max(hmax, tr.height);
  if (r.issues.length) { bad++; if (bad <= 6) console.log('seed', 777 + k * 31, r.issues.slice(0, 4)); }
  for (const i of r.issues) issues[i.type] = (issues[i.type] || 0) + 1;
  seen.add(tr.signature);
}
console.log(`static: ${N} tracks, ${bad} with issues`, issues, `height ${hmin}..${hmax}, same-as-prev ${dup}, unique ${seen.size}, not-plain-JSON ${notJson}`);

if (doSim) {
  const { World, STEP, ACTIVE, EV_FALL } = await import('../js/physics.js');
  const cases = [[40, 'short'], [40, 'normal'], [40, 'long'], [20, 'normal'], [20, 'short'], [10, 'normal'], [6, 'short'], [4, 'normal'], [2, 'normal']];
  const races = Number(process.argv.find((a) => a.startsWith('--races='))?.split('=')[1]) || 8;
  for (const [n, speed] of cases) {
    let fell = 0, want = 0, time = 0, to = 0, nudges = 0, rescues = 0;
    for (let k = 0; k < races; k++) {
      const minE = minEliminations(n, speed);
      const tr = deserializeTrack(serializeTrack(generateTrack({ seed: 5000 + k * 97 + n, round: k, themeId: 'sky', aliveCount: n, minElims: minE, prevSignature: '' })));
      want += pitBudget(n, minE).expected;
      const w = new World(tr, n, 11 + k);
      const sp = tr.spawn, gap = MARBLE_RADIUS * 2 + 6, cols = Math.floor((sp.x1 - sp.x0) / gap);
      for (let i = 0; i < n; i++) w.addMarble(sp.x0 + gap / 2 + (i % cols) * gap + (w.rand() - 0.5) * 6, sp.y1 - gap / 2 - Math.floor(i / cols) * gap);
      let done = 0, steps = 0;
      while (done < n && steps < 60 / STEP) {
        w.step(); steps++;
        for (let e = 0; e < w.evCount; e++) { done++; if (w.evType[e] === EV_FALL) fell++; }
        w.evCount = 0;
      }
      time += steps * STEP; if (done < n) to++; nudges += w.nudgeCount; rescues += w.rescueCount;
    }
    console.log(`${String(n).padStart(2)} ${speed.padEnd(6)} fell/race ${(fell / races).toFixed(2)} (want ${(want / races).toFixed(2)})  time ${(time / races).toFixed(1)}s  timeouts ${to}  nudges ${(nudges / races).toFixed(0)}  rescues ${rescues}`);
  }
}
