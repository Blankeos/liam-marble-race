// Red = respawn tests (owner RP). Run: node dev/RP-respawn.test.mjs [races=20] [n=30]
// Part A: World headless on the RP test track (dev/RP-track.js): respawns happen, land at the right spot
//         (last checkpoint's xs at y+30, else the spawn area), never inside geometry, respect invuln and
//         RESPAWN_CAP, and every race ends without a timeout. Pits and finishing still work.
// Part B: Race headless (DOM shims): standings with RESPAWN marbles, 'done', and a forced early 'done'
//         while marbles are mid-respawn (ranked by respawn point progress, frozen at the respawn point).
import assert from 'node:assert/strict';
import {
  World, STEP, ACTIVE, FINISHED, GONE, FROZEN, RESPAWN, EV_FINISH, EV_FALL, EV_RESPAWN, EV_RESPAWNED,
  RESPAWN_CAP, RESPAWN_DELAY, INVULN_TIME, CP_DROP,
} from '../js/physics.js';
import { MARBLE_RADIUS, SEG_RADIUS, SPINNER_RADIUS } from '../js/config.js';
import { buildRedTrack } from './RP-track.js';

const RACES = Number(process.argv[2]) || 20;
const N = Number(process.argv[3]) || 30;
const TIMEOUT = 60;
let pass = 0;
const test = async (name, fn) => { await fn(); pass++; console.log('ok -', name); };

function mulberry(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function spawnRows(w, track, n, rand) {
  const sp = track.spawn, gap = MARBLE_RADIUS * 2 + 6;
  const cols = Math.max(1, Math.floor((sp.x1 - sp.x0) / gap));
  const slots = Array.from({ length: n }, (_, k) => k);
  for (let k = n - 1; k > 0; k--) { const j = Math.floor(rand() * (k + 1)); [slots[k], slots[j]] = [slots[j], slots[k]]; }
  for (let k = 0; k < n; k++) {
    const s = slots[k], c = s % cols, r = Math.floor(s / cols);
    w.addMarble(sp.x0 + gap / 2 + c * gap + (rand() - 0.5) * 3, sp.y1 - MARBLE_RADIUS - r * gap, MARBLE_RADIUS);
  }
}

/** Smallest clearance from (x, y) to static geometry and spinner sweep circles (negative = inside). */
function clearance(track, x, y, r) {
  let best = 1e9;
  for (const s of track.segments) {
    const dx = s.x2 - s.x1, dy = s.y2 - s.y1, l2 = dx * dx + dy * dy;
    let u = l2 > 0 ? ((x - s.x1) * dx + (y - s.y1) * dy) / l2 : 0; u = Math.max(0, Math.min(1, u));
    best = Math.min(best, Math.hypot(x - (s.x1 + dx * u), y - (s.y1 + dy * u)) - SEG_RADIUS - r);
  }
  for (const p of track.pegs) best = Math.min(best, Math.hypot(x - p.x, y - p.y) - p.r - r);
  for (const s of track.spinners) best = Math.min(best, Math.hypot(x - s.x, y - s.y) - s.len / 2 - SPINNER_RADIUS - r);
  return best;
}

// ---------------- Part A: World ----------------
const agg = { respawns: 0, races: 0, maxPer: 0, timeouts: 0, finished: 0, fell: 0, atCp: [0, 0], atSpawn: 0, nudges: 0, rescues: 0, simT: 0, stepMs: 0, steps: 0 };
await test(`World: ${RACES} races x ${N} marbles on the red test track`, () => {
  for (let k = 0; k < RACES; k++) {
    const track = buildRedTrack();
    const w = new World(track, N, 1000 + k * 7919);
    const rand = mulberry(77 + k);
    spawnRows(w, track, N, rand);
    const cps = w.cps;
    assert.deepEqual(cps.map((c) => c.y), [1000, 1960], 'checkpoints sorted by y');
    const per = new Array(N).fill(0);
    const gone = new Float64Array(N).fill(-1);      // sim time of EV_RESPAWN
    const back = new Float64Array(N).fill(-1e9);    // sim time of EV_RESPAWNED
    let resolved = 0, t0 = performance.now(), steps = 0;
    while (resolved < N && w.t < TIMEOUT) {
      w.step(); steps++;
      for (let e = 0; e < w.evCount; e++) {
        const i = w.evId[e], ty = w.evType[e];
        if (ty === EV_FINISH || ty === EV_FALL) { resolved++; if (ty === EV_FINISH) agg.finished++; else agg.fell++; }
        else if (ty === EV_RESPAWN) {
          assert.equal(w.state[i], RESPAWN);
          assert.ok(w.t - back[i] >= INVULN_TIME - 1e-6, `marble ${i} respawned again while invulnerable (${(w.t - back[i]).toFixed(3)} s)`);
          per[i]++; gone[i] = w.t;
          assert.ok(per[i] <= RESPAWN_CAP, `marble ${i} respawned ${per[i]} times`);
        } else if (ty === EV_RESPAWNED) {
          assert.equal(w.state[i], ACTIVE);
          const dt = w.t - gone[i];
          assert.ok(Math.abs(dt - RESPAWN_DELAY) <= STEP + 1e-6, `respawn delay ${dt}`);
          assert.equal(w.vx[i], 0); assert.equal(w.vy[i], 0);
          assert.ok(w.invuln[i] > INVULN_TIME - 0.01);
          const c = w.cp[i];
          if (c >= 0) {
            assert.ok(Math.abs(w.y[i] - (cps[c].y + CP_DROP)) < 1e-6, 'dropped on the checkpoint line');
            assert.ok(cps[c].xs.some((sx) => Math.abs(sx - w.x[i]) <= 8.01), `x ${w.x[i]} not one of the checkpoint xs`);
            agg.atCp[c]++;
          } else {
            const sp = track.spawn;
            assert.ok(w.x[i] > sp.x0 && w.x[i] < sp.x1 && w.y[i] > sp.y0 && w.y[i] < sp.y1, 'respawned in the spawn rect');
            agg.atSpawn++;
          }
          const cl = clearance(track, w.x[i], w.y[i], w.r[i]);
          assert.ok(cl > 0, `respawned inside geometry (clearance ${cl.toFixed(1)}) at ${w.x[i]},${w.y[i]}`);
          back[i] = w.t;
        }
      }
      w.evCount = 0;
    }
    agg.stepMs += performance.now() - t0; agg.steps += steps;
    if (resolved < N) agg.timeouts++;
    assert.equal(resolved, N, `race ${k} timed out: ${N - resolved} unresolved, states ${Array.from(w.state.slice(0, N))}`);
    for (let i = 0; i < N; i++) assert.ok(w.state[i] === FINISHED || w.state[i] === GONE);
    for (let i = 0; i < N; i++) assert.equal(w.respawns[i], per[i]);
    agg.respawns += per.reduce((a, b) => a + b, 0);
    agg.maxPer = Math.max(agg.maxPer, ...per);
    agg.races++; agg.simT += w.t; agg.nudges += w.nudgeCount; agg.rescues += w.rescueCount;
  }
  console.log(`     respawns ${agg.respawns} (${(agg.respawns / agg.races).toFixed(1)}/race; at spawn ${agg.atSpawn}, cp0 ${agg.atCp[0]}, cp1 ${agg.atCp[1]}), max per marble ${agg.maxPer}/${RESPAWN_CAP}`);
  console.log(`     finished ${agg.finished}, fell ${agg.fell}, timeouts ${agg.timeouts}, avg sim ${(agg.simT / agg.races).toFixed(1)} s, nudges ${agg.nudges}, rescues ${agg.rescues}, ${(agg.stepMs * 1000 / agg.steps).toFixed(1)} µs/step`);
  assert.ok(agg.respawns > RACES * 3, 'respawns happen');
  assert.ok(agg.atSpawn > 0 && agg.atCp[0] > 0 && agg.atCp[1] > 0, 'every respawn point used');
  assert.equal(agg.timeouts, 0);
});

await test('RESPAWN_CAP: after 5 respawns a marble ignores red', () => {
  const track = buildRedTrack();
  // one marble parked on a red bar, forever
  const w = new World(track, 2, 5);
  w.addMarble(500, 400, MARBLE_RADIUS);
  let n = 0, placed = 0;
  for (let s = 0; s < 120 * 30 && w.state[0] !== FINISHED; s++) {
    if (w.state[0] === ACTIVE && w.invuln[0] <= 0 && w.respawns[0] < RESPAWN_CAP) { w.x[0] = 500; w.y[0] = 735 - SEG_RADIUS - MARBLE_RADIUS + 1; w.vx[0] = 0; w.vy[0] = 0; placed++; }
    w.step();
    for (let e = 0; e < w.evCount; e++) if (w.evType[e] === EV_RESPAWN) n++;
    w.evCount = 0;
    if (w.respawns[0] >= RESPAWN_CAP && w.state[0] === ACTIVE && w.invuln[0] <= 0) {
      // now sit it on the bar again: no more respawns
      w.x[0] = 500; w.y[0] = 735 - SEG_RADIUS - MARBLE_RADIUS + 1; w.vx[0] = 0; w.vy[0] = 0;
      for (let q = 0; q < 240; q++) { w.step(); for (let e = 0; e < w.evCount; e++) assert.notEqual(w.evType[e], EV_RESPAWN); w.evCount = 0; }
      break;
    }
  }
  assert.equal(n, RESPAWN_CAP);
  assert.equal(w.respawns[0], RESPAWN_CAP);
});

await test('zones: a centre inside a red zone respawns; red is ignored while the gate is closed', () => {
  const track = buildRedTrack();
  const w = new World(track, 2, 9);
  w.addMarble(500, 1537, MARBLE_RADIUS);       // inside zone 0
  w.setGate(260, 25, 975);
  w.step();
  assert.equal(w.state[0], ACTIVE, 'gate closed: no red');
  w.evCount = 0;
  w.openGate();
  w.x[0] = 500; w.y[0] = 1537; w.vx[0] = 0; w.vy[0] = 0;
  w.step();
  assert.equal(w.state[0], RESPAWN);
  // no checkpoint passed in this teleported setup -> spawn area; but a marble that crossed cp 0 goes there
  w.cp[0] = 0;
  assert.equal(w.respawnY(0), 1000 + CP_DROP);
  for (let s = 0; s < Math.ceil(RESPAWN_DELAY / STEP) + 1; s++) { w.step(); }
  assert.equal(w.state[0], ACTIVE);
  assert.equal(w.y[0] > 1000, true);
});

await test('respawn spots: avoid stacking (rotating start, else the least crowded; ±8 jitter)', () => {
  const track = buildRedTrack();
  const w = new World(track, 8, 3);
  const xs = w.cps[0].xs;
  for (let k = 0; k < 7; k++) w.addMarble(500, 600, MARBLE_RADIUS);
  w.hold = true;   // keep them where we put them
  // marble 0 sits on xs[0]: marble 1 must go to xs[1]
  w.x[0] = xs[0]; w.y[0] = 1000 + CP_DROP;
  w.cp[1] = 0; w._placeRespawn(1);
  assert.ok(Math.abs(w.x[1] - xs[0]) > MARBLE_RADIUS * 2 && xs.some((sx) => Math.abs(sx - w.x[1]) <= 8.01), 'a free spot');
  // all spots taken by marbles 0..5: the 7th goes to the least crowded spot (none within 2 radii is impossible)
  for (let k = 0; k < xs.length; k++) { w.x[k] = xs[k] + (k === 3 ? 9 : 0); w.y[k] = 1000 + CP_DROP; }
  w.cp[6] = 0; w._placeRespawn(6);
  assert.ok(Math.abs(w.x[6] - xs[3]) <= 8.01, 'least crowded spot');
});

// ---------------- Part B: Race (headless, DOM shims) ----------------
const noop = () => {};
globalThis.window = { addEventListener: noop, removeEventListener: noop, devicePixelRatio: 1 };
let rafQ = null;
globalThis.requestAnimationFrame = (fn) => { rafQ = fn; return 1; };
globalThis.cancelAnimationFrame = () => { rafQ = null; };
globalThis.localStorage = { getItem: () => null, setItem: noop };
const store = {};
const ctxStub = new Proxy(function () {}, {
  get: (t, k) => (k in store ? store[k] : k === Symbol.toPrimitive ? () => 0 : ctxStub),
  set: (t, k, v) => { store[k] = v; return true; },
  apply: () => ctxStub,
});
const canvas = { clientWidth: 0, clientHeight: 0, width: 0, height: 0, getContext: () => ctxStub };
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctxStub }) };
const { Race } = await import('../js/race.js');
const mk = (n) => Array.from({ length: n }, (_, id) => ({ id: id + 100, name: 'M' + id, color: '#ff0000', label: '', team: null }));
let now = 0;
const tick = (frames = 1) => { for (let f = 0; f < frames && rafQ; f++) { now += 1000 / 60; const fn = rafQ; rafQ = null; fn(now); } };

/** Unfinished part of standings must be sorted by progress (RESPAWN = respawn point). */
function checkStandings(race) {
  const w = race.world, s = race.standings();
  assert.equal(s.length, race.n); assert.equal(new Set(s).size, s.length);
  for (let j = 0; j < race.order.length; j++) assert.equal(s[j], race.order[j]);
  let prev = Infinity, sawRsp = 0;
  for (let j = race.order.length; j < s.length - race.fallen.length; j++) {
    const i = race.idx.get(s[j]);
    const st = w.state[i];
    assert.ok(st === ACTIVE || st === FROZEN || st === RESPAWN, 'unfinished state ' + st);
    const p = st === RESPAWN ? w.respawnY(i) : w.y[i];
    if (st === RESPAWN) sawRsp++;
    assert.ok(p <= prev + 1e-6, 'standings sorted by progress');
    prev = p;
  }
  return sawRsp;
}

for (let k = 0; k < 3; k++) {
  await test(`[race ${k}] Race with respawns: standings, done, everyone resolved`, () => {
    const events = [];
    const race = new Race({ canvas, track: buildRedTrack(), theme: null, marbles: mk(N), highlight: { marbleId: 100, teams: [] }, onEvent: (e) => events.push(e) });
    tick(30);
    race.start();
    let guard = 0, rspSeen = 0;
    while (!events.some((e) => e.type === 'done') && guard++ < 60 * 80 / 5) { tick(5); rspSeen += checkStandings(race); }
    const done = events.find((e) => e.type === 'done');
    assert.ok(done, 'race finished');
    const w = race.world;
    assert.ok(w.t - race.startT < 60, 'no timeout');
    assert.equal(done.unfinished.length, 0);
    assert.equal(done.order.length + done.fallen.length, N);
    const fin = events.filter((e) => e.type === 'finish');
    assert.deepEqual(fin.map((e) => e.place), fin.map((_, j) => j + 1));
    assert.deepEqual(race.standings().slice(), done.order.concat(done.fallen.slice().reverse()));
    console.log(`     sim ${(w.t - race.startT).toFixed(1)} s, respawns ${w.respawnCount}, standings saw ${rspSeen} RESPAWN entries, finished ${done.order.length}, fell ${done.fallen.length}, director rsp ${race.director.stats.rsp}`);
    assert.ok(w.respawnCount > 0);
    race.destroy();
  });
}

await test('early done while marbles are mid-respawn: ranked by respawn progress, frozen at the respawn point', () => {
  const events = [];
  const race = new Race({ canvas, track: buildRedTrack(), theme: null, marbles: mk(N), highlight: { marbleId: 100, teams: [] }, onEvent: (e) => events.push(e) });
  tick(30); race.start();
  const w = race.world;
  let guard = 0;
  const inRsp = () => { let c = 0; for (let i = 0; i < N; i++) if (w.state[i] === RESPAWN) c++; return c; };
  while (inRsp() < 2 && guard++ < 4000) tick(1);
  assert.ok(inRsp() >= 2, 'some marbles mid-respawn');
  race._interpRestore();   // physics positions (what _done sorts by)
  const expect = race.standings().slice(race.order.length, N - race.fallen.length);
  const rsp = []; for (let i = 0; i < N; i++) if (w.state[i] === RESPAWN) rsp.push(i);
  race._done();
  const done = events.find((e) => e.type === 'done');
  assert.deepEqual(done.unfinished, expect, 'unfinished = progress order (respawn point for RESPAWN marbles)');
  for (const i of rsp) {
    assert.equal(w.state[i], FROZEN);
    assert.ok(Math.abs(w.y[i] - w.respawnY(i)) < 1e-6, 'frozen at its respawn point');
  }
  race.destroy();
});

console.log(`\n${pass} passed`);
