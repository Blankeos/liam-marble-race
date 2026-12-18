// Headless camera-director check (C3): runs real races at an iPad portrait size with rendering stubbed
// and counts every finish / pit fall that happened on screen vs. off screen (toast + replay fallback).
// Run: node dev/C3-director.test.mjs [races=8] [n=40]
// Compares the director (look-ahead on) with look-ahead off, with and without a sprinter
// (one marble slips through obstacles for ~1 s right after the start, like ?sprint=1 in dev/C3-director.html).
import assert from 'node:assert/strict';

const noop = () => {};
globalThis.window = { addEventListener: noop, removeEventListener: noop, devicePixelRatio: 2 };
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
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctxStub }) };

const { Race } = await import('../js/race.js');
const { generateTrack } = await import('../js/tracks.js');
const { minEliminations } = await import('../js/config.js');
// no drawing in node: keep the view bookkeeping only
Race.prototype._render = function () { this._updateView(); };

const RACES = Number(process.argv[2]) || 8;
const N = Number(process.argv[3]) || 40;
const mk = (n) => Array.from({ length: n }, (_, id) => ({ id, name: 'M' + id, color: '#ff0000', label: '', team: null }));

let now = 0;
function runRace(seed, { look, sprint }) {
  const canvas = { clientWidth: 820, clientHeight: 1180, width: 0, height: 0, getContext: () => ctxStub };
  const track = generateTrack({ seed, round: 1, themeId: 'sky', aliveCount: N, minElims: minEliminations(N, 'normal'), prevSignature: '' });
  let done = null;
  const race = new Race({ canvas, track, theme: null, marbles: mk(N), highlight: { marbleId: 3, teams: [] }, onEvent: (e) => { if (e.type === 'done') done = e; } });
  race.director.lookAhead = look;
  if (process.env.RM) race.director.rm = true;   // prefers-reduced-motion path
  race.start();
  const w = race.world;
  const sp = 7;
  let upd = 0, frames = 0, worst = 0;
  const orig = race.director.update.bind(race.director);
  race.director.update = (dt) => { const t = performance.now(); orig(dt); const d = performance.now() - t; upd += d; frames++; if (d > worst) worst = d; };
  let guard = 0, rev = 0, lastV = 0;
  while (!done && guard++ < 60 * 80) {
    if (sprint && w.t - race.startT < 1.0 && w.state[sp] === 0) { w.ghostUntil[sp] = w.t + 0.2; if (w.vy[sp] < 900) w.vy[sp] = 900; }
    const py = race.camY; now += 1000 / 60; const fn = rafQ; rafQ = null; fn(now);
    const v = (race.camY - py) * 60 / (race.H / (race.base * race.zoom));
    if (Math.abs(v) > 0.25) { if (lastV && Math.sign(v) !== Math.sign(lastV)) rev++; lastV = v; }
  }
  // let the replay queue drain (a few seconds after 'done')
  for (let f = 0; f < 240 && rafQ; f++) { now += 1000 / 60; const fn = rafQ; rafQ = null; fn(now); }
  const st = { ...race.director.stats, rev, us: (upd / frames) * 1000, worstUs: worst * 1000 };
  race.destroy();
  return st;
}

for (const sprint of [false, true]) {
  for (const look of [false, true]) {
    const tot = { finOn: 0, finOff: 0, fallOn: 0, fallOff: 0, replays: 0, replayDrop: 0, whips: 0, cuts: 0, switches: 0, us: 0, worstUs: 0, p1On: 0, p1Off: 0, travel: 0, rev: 0 };
    for (let k = 0; k < RACES; k++) {
      const s = runRace(9001 + k * 17, { look, sprint });
      for (const key in tot) tot[key] = key === 'worstUs' ? Math.max(tot[key], s[key]) : tot[key] + s[key];
      // every off-screen event got a toast (and a replay, or was dropped behind a more important one)
      assert.ok(s.replays + s.replayDrop >= s.finOff + s.fallOff, 'off-screen events without fallback');
    }
    const fin = tot.finOn + tot.finOff, fall = tot.fallOn + tot.fallOff;
    console.log(`${sprint ? 'sprint ' : 'normal '} look-ahead ${look ? 'ON ' : 'off'}: finishes on screen ${tot.finOn}/${fin} (${(100 * tot.finOn / Math.max(1, fin)).toFixed(0)}%), ` +
      `falls on screen ${tot.fallOn}/${fall} (${(100 * tot.fallOn / Math.max(1, fall)).toFixed(0)}%), replays ${tot.replays} (+${tot.replayDrop} dropped), ` +
      `1st place on screen ${tot.p1On}/${tot.p1On + tot.p1Off}, camera travel ${(tot.travel / RACES).toFixed(1)} screens/race, reversals ${(tot.rev / RACES).toFixed(1)}/race, whips ${tot.whips}, cuts ${tot.cuts}, switches ${(tot.switches / RACES).toFixed(1)}/race, update ${(tot.us / RACES).toFixed(0)}µs avg, worst ${tot.worstUs.toFixed(0)}µs`);
  }
}
