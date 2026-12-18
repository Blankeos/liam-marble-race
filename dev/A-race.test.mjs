// Headless Race tests (owner A): start gate settle/release, standings(), pause/resume.
// Run: node dev/A-race.test.mjs [n=56] [races=3]
import assert from 'node:assert/strict';

// --- minimal DOM shims (no rendering: canvas reports 0x0 so Race never draws) ---
const noop = () => {};
globalThis.window = { addEventListener: noop, removeEventListener: noop, devicePixelRatio: 1 };
let rafQ = null;
globalThis.requestAnimationFrame = (fn) => { rafQ = fn; return 1; };
globalThis.cancelAnimationFrame = () => { rafQ = null; };
globalThis.localStorage = { getItem: () => null, setItem: noop };
// anything-goes stub: every property is callable and every call returns the stub again
const store = {};
const ctxStub = new Proxy(function () {}, {
  get: (t, k) => (k in store ? store[k] : k === Symbol.toPrimitive ? () => 0 : ctxStub),
  set: (t, k, v) => { store[k] = v; return true; },
  apply: () => ctxStub,
});
const canvas = { clientWidth: 0, clientHeight: 0, width: 0, height: 0, getContext: () => ctxStub };
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctxStub }) };

const { Race } = await import('../js/race.js');
const { ACTIVE, FINISHED, GONE } = await import('../js/physics.js');
const { generateTrack } = await import('../js/tracks.js');
const { minEliminations, MARBLE_RADIUS, SEG_RADIUS } = await import('../js/config.js');

const N = Number(process.argv[2]) || 56;
const RACES = Number(process.argv[3]) || 3;
let pass = 0;
const test = async (name, fn) => { await fn(); pass++; console.log('ok -', name); };
const mk = (n) => Array.from({ length: n }, (_, id) => ({ id: id + 100, name: 'M' + id, color: '#ff0000', label: '', team: null, flag: 'JP', trail: '#ff0000' }));

let now = 0;
const tick = (race, frames = 1) => { for (let f = 0; f < frames && rafQ; f++) { now += 1000 / 60; const fn = rafQ; rafQ = null; fn(now); } };

for (let k = 0; k < RACES; k++) {
  const track = generateTrack({ seed: 4242 + k * 31, round: k, themeId: 'sky', aliveCount: N, minElims: minEliminations(N, 'normal'), prevSignature: '' });
  const events = [];
  const race = new Race({ canvas, track, theme: null, marbles: mk(N), highlight: { marbleId: 100, teams: [] }, onEvent: (e) => events.push(e) });
  const w = race.world;
  const gateTop = race.gate.y - SEG_RADIUS;

  await test(`[${k}] marbles rest on the gate after settle (n=${N})`, () => {
    tick(race, 60); // a second of waiting
    let maxV = 0, minGap = 1e9;
    for (let i = 0; i < N; i++) {
      assert.equal(w.state[i], ACTIVE);
      assert.ok(w.y[i] + MARBLE_RADIUS <= gateTop + 1.5, `marble ${i} below gate: ${w.y[i]}`);
      assert.ok(w.x[i] >= race.gate.x0 - 1 && w.x[i] <= race.gate.x1 + 1, `marble ${i} outside gate span x=${w.x[i]}`);
      maxV = Math.max(maxV, Math.hypot(w.vx[i], w.vy[i]));
      for (let j = i + 1; j < N; j++) minGap = Math.min(minGap, Math.hypot(w.x[i] - w.x[j], w.y[i] - w.y[j]) - 2 * MARBLE_RADIUS);
    }
    assert.ok(maxV < 30, 'still moving: ' + maxV.toFixed(1));
    assert.ok(minGap > -3, 'overlap ' + minGap.toFixed(2));
    assert.equal(events.length, 0);
    assert.equal(w.nudgeCount, 0);
    console.log(`     rows: ${new Set(Array.from(w.y.slice(0, N), (y) => Math.round(y / 5))).size}, maxV ${maxV.toFixed(1)}, minGap ${minGap.toFixed(2)}`);
  });

  await test(`[${k}] standings before start lists everyone once`, () => {
    const s = race.standings();
    assert.equal(s.length, N); assert.equal(new Set(s).size, N);
    assert.equal(race.standings(), s, 'same array reused');
  });

  await test(`[${k}] start releases the gate; pause freezes; race completes`, () => {
    race.start();
    assert.equal(w.gateOn, false);
    tick(race, 180);
    // (bumpers right under the gate can bounce a marble back up for a moment, so give it 3 s)
    let fallen = 0;
    for (let i = 0; i < N; i++) if (w.y[i] > race.gate.y + 40 || Math.hypot(w.vx[i], w.vy[i]) > 60 || w.state[i] !== ACTIVE) fallen++;
    if (fallen !== N) for (let i = 0; i < N; i++) if (w.y[i] <= race.gate.y + 40) console.log("     at gate:", w.x[i].toFixed(0), w.y[i].toFixed(0), w.vx[i].toFixed(0), w.vy[i].toFixed(0));
    assert.ok(fallen === N, `${N - fallen} marbles resting at the gate after 3 s`);
    race.pause();
    assert.equal(race.paused, true);
    const t0 = w.t;
    tick(race, 30); // no rAF queued -> nothing happens
    assert.equal(w.t, t0);
    race.resume();
    assert.equal(race.paused, false);
    let guard = 0, checks = 0;
    while (!events.some((e) => e.type === 'done') && guard++ < 60 * 70) {
      tick(race, 15);
      const s = race.standings();
      assert.equal(s.length, N - 0, 'standings length'); assert.equal(new Set(s).size, s.length);
      // finished prefix matches finish order
      for (let j = 0; j < race.order.length; j++) assert.equal(s[j], race.order[j]);
      checks++;
    }
    const done = events.find((e) => e.type === 'done');
    assert.ok(done, 'race finished');
    const s = race.standings();
    assert.deepEqual(s.slice(), done.order.concat(done.unfinished, done.fallen.slice().reverse()));
    console.log(`     sim ${(w.t - race.startT).toFixed(1)}s, finished ${done.order.length}, fell ${done.fallen.length}, unfinished ${done.unfinished.length}, nudges ${w.nudgeCount}`);
  });

  // standings allocation check: timing of 10k calls
  if (k === 0) await test('standings is cheap', () => {
    const t = performance.now();
    for (let j = 0; j < 10000; j++) race.standings();
    const us = (performance.now() - t) / 10; // ms total / 10k calls -> µs per call
    console.log(`     ${us.toFixed(2)} µs per call`);
    assert.ok(us < 50);
  });
  race.destroy();
}
console.log(`\n${pass} passed`);
