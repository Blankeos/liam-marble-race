// Full-game simulator: plays whole elimination games headless (real tracks + physics + game rules)
// and reports rounds per game and the callout distribution (eliminations per round).
// Run: node dev/R-games.mjs [games=20] [--n=40] [--custom=<templateId>] [--slope=..] [--offset=..] [--cap=..]
import { generateTrack, deserializeTrack, serializeTrack, DANGER } from '../js/tracks.js';
import { newGame, resolveRound } from '../js/game.js';
import { MARBLE_RADIUS } from '../js/config.js';
import { World, STEP, EV_FALL } from '../js/physics.js';

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.split('=')[1] : d; };
const GAMES = Number(process.argv[2]) || 20;
const N = Number(arg('n', 40));
const CUSTOM = arg('custom', null);
for (const k of ['slope', 'offset', 'cap', 'perStage', 'maxStages', 'fill', 'capMax', 'skew', 'wild', 'wildCap']) if (arg(k)) DANGER[k] = Number(arg(k));

let compileCustom = null, TEMPLATES = null;
if (CUSTOM) {
  globalThis.localStorage = globalThis.localStorage || { getItem: () => null, setItem() {}, removeItem() {} };
  ({ compileCustom, TEMPLATES } = await import('../js/custom.js'));
}

function runRace(track, ids, seed) {
  const n = ids.length;
  const w = new World(track, n, seed);
  const sp = track.spawn, gap = MARBLE_RADIUS * 2 + 6, cols = Math.max(1, Math.floor((sp.x1 - sp.x0) / gap));
  for (let i = 0; i < n; i++) w.addMarble(sp.x0 + gap / 2 + (i % cols) * gap + (w.rand() - 0.5) * 6, sp.y1 - gap / 2 - Math.floor(i / cols) * gap);
  const order = [], fallen = [];
  let done = 0, steps = 0;
  while (done < n && steps < 60 / STEP) {
    w.step(); steps++;
    for (let e = 0; e < w.evCount; e++) {
      done++;
      const idx = w.evId[e];
      (w.evType[e] === EV_FALL ? fallen : order).push(ids[idx]);
    }
    w.evCount = 0;
  }
  const left = ids.filter((id) => !order.includes(id) && !fallen.includes(id));
  return { done: { order, fallen, unfinished: left }, time: steps * STEP, timeout: done < n };
}

const rounds = [], hist = {}, megaPerGame = [], times = [];
let timeouts = 0, zeroSurvivor = 0;
for (let g = 0; g < GAMES; g++) {
  const marbles = Array.from({ length: N }, (_, i) => ({ id: i, name: 'm' + i }));
  const st = newGame({ mode: 'solo' }, marbles, []);
  let prev = '', mega = 0, gt = 0;
  while (st.alive.length > 1 && st.round < 80) {
    const ids = st.alive.slice();
    let tr;
    if (CUSTOM) {
      const t = TEMPLATES.find((x) => x.id === CUSTOM || x.name === CUSTOM) || TEMPLATES[0];
      tr = compileCustom(t.doc, { aliveCount: ids.length, seed: 1000 + g * 7919 + st.round * 131 });
    } else {
      tr = generateTrack({ seed: 1000 + g * 7919 + st.round * 131, round: st.round, themeId: 'sky', aliveCount: ids.length, prevSignature: prev });
      prev = tr.signature;
    }
    tr = deserializeTrack(serializeTrack(tr));
    const r = runRace(tr, ids, 17 + g * 31 + st.round);
    if (r.timeout) timeouts++;
    gt += r.time;
    const res = resolveRound(st, r.done);
    const k = res.eliminated.length;
    hist[k] = (hist[k] || 0) + 1;
    if (k >= 6) mega++;
    if (st.alive.length === 0) zeroSurvivor++;
  }
  rounds.push(st.round); megaPerGame.push(mega); times.push(gt);
}
const avg = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const sorted = rounds.slice().sort((a, b) => a - b);
console.log(`${CUSTOM ? 'custom ' + CUSTOM : 'generated'}  n=${N} games=${GAMES}  DANGER=${JSON.stringify(DANGER)}`);
console.log(`rounds: avg ${avg(rounds).toFixed(1)}  min ${sorted[0]}  median ${sorted[Math.floor(sorted.length / 2)]}  max ${sorted[sorted.length - 1]}`);
console.log(`race time per game: avg ${avg(times).toFixed(0)}s sim  | MEGA(6+) per game avg ${avg(megaPerGame).toFixed(2)} (max ${Math.max(...megaPerGame)})`);
const tot = Object.values(hist).reduce((s, x) => s + x, 0);
console.log('eliminated per round: ' + Object.keys(hist).sort((a, b) => a - b).map((k) => `${k}:${hist[k]} (${(100 * hist[k] / tot).toFixed(0)}%)`).join('  '));
console.log(`timeouts ${timeouts}  zero-survivor rounds ${zeroSurvivor}`);
