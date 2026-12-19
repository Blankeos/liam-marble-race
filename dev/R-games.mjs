// Full-game simulator: plays whole elimination games headless (real tracks + physics + game rules)
// and reports rounds per game and the callout distribution (eliminations per round).
// Run: node dev/R-games.mjs [games=20] [--n=40] [--custom=<templateId>] [--slope=..] [--offset=..] [--cap=..] [--redBase=..] [--noRed]
// 🟥 Red = respawn: uses RP's physics respawns (EV_RESPAWN) when physics.js has them; reports respawns per race,
// marbles that hit RESPAWN_CAP (loops), and how often red decided last place.
import { generateTrack, deserializeTrack, serializeTrack, DANGER } from '../js/tracks.js';
import { newGame, resolveRound } from '../js/game.js';
import { MARBLE_RADIUS } from '../js/config.js';
import * as PHY from '../js/physics.js';
const { World, STEP, EV_FALL, EV_FINISH } = PHY;
const EV_RESPAWN = PHY.EV_RESPAWN ?? -1, RESPAWN_CAP = PHY.RESPAWN_CAP ?? 5;
const NO_RED = process.argv.includes('--noRed');

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.split('=')[1] : d; };
const GAMES = Number(process.argv[2]) || 20;
const N = Number(arg('n', 40));
const CUSTOM = arg('custom', null);
for (const k of ['slope', 'offset', 'cap', 'perStage', 'maxStages', 'fill', 'capMax', 'skew', 'wild', 'wildCap', 'redBase', 'redSlope', 'redMax', 'redFew', 'redSpin']) if (arg(k)) DANGER[k] = Number(arg(k));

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
  const order = [], fallen = [], resp = new Map();
  let done = 0, steps = 0;
  while (done < n && steps < 60 / STEP) {
    w.step(); steps++;
    for (let e = 0; e < w.evCount; e++) {
      const ty = w.evType[e], id = ids[w.evId[e]];
      if (ty === EV_FALL) { fallen.push(id); done++; }
      else if (ty === EV_FINISH) { order.push(id); done++; }
      else if (ty === EV_RESPAWN) resp.set(id, (resp.get(id) || 0) + 1);
    }
    w.evCount = 0;
  }
  const left = ids.filter((id) => !order.includes(id) && !fallen.includes(id));
  return { done: { order, fallen, unfinished: left }, time: steps * STEP, timeout: done < n, resp };
}

const rounds = [], hist = {}, megaPerGame = [], times = [];
let timeouts = 0, zeroSurvivor = 0, races = 0, respTot = 0, respMarbles = 0, capHits = 0, lastByRed = 0, lastRaces = 0, maxRaceT = 0;
const respByN = {}; // alive bucket -> [respawns, races]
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
    if (NO_RED) { tr.zones = []; for (const s of [...tr.segments, ...tr.spinners]) delete s.danger; }
    const r = runRace(tr, ids, 17 + g * 31 + st.round);
    if (r.timeout) timeouts++;
    gt += r.time; races++; maxRaceT = Math.max(maxRaceT, r.time);
    let rs = 0; for (const v of r.resp.values()) { rs += v; if (v >= RESPAWN_CAP) capHits++; }
    respTot += rs; respMarbles += ids.length;
    const bucket = ids.length >= 30 ? '30+' : ids.length >= 15 ? '15-29' : ids.length >= 6 ? '6-14' : ids.length >= 4 ? '4-5' : '2-3';
    const bk = respByN[bucket] || (respByN[bucket] = [0, 0]); bk[0] += rs; bk[1]++;
    const res = resolveRound(st, r.done);
    for (const id of res.last) { lastRaces++; if (r.resp.get(id)) lastByRed++; }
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
console.log(`timeouts ${timeouts}  zero-survivor rounds ${zeroSurvivor}  longest race ${maxRaceT.toFixed(1)}s`);
console.log(`respawns: ${(respTot / races).toFixed(2)} per race, ${(respTot / respMarbles).toFixed(3)} per marble per race, cap (${RESPAWN_CAP}) hits ${capHits}` +
  ` | by alive: ${Object.entries(respByN).map(([k, [a, b]]) => `${k}: ${(a / b).toFixed(2)}`).join('  ')}` +
  ` | last place had respawned: ${lastByRed}/${lastRaces} (${(100 * lastByRed / Math.max(1, lastRaces)).toFixed(0)}%)`);
const rh = {}; for (const x of rounds) rh[x] = (rh[x] || 0) + 1;
console.log('rounds distribution: ' + Object.keys(rh).sort((a, b) => a - b).map((k) => `${k}:${rh[k]}`).join('  '));
