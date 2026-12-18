// Headless check of the Create-mode templates (owner Y). Run: node dev/Y-templates.mjs [races=6] [marbles=20]
// Compiles every template, checks it is plain JSON (serialize/deserialize round trip), runs C's static
// checker, then races N marbles with A's physics: falls, time, timeouts, nudges, rescues.
import { compileCustom, TEMPLATES, newDoc, saveCustom, listCustom, getCustom, deleteCustom } from '../js/custom.js';
import { serializeTrack, deserializeTrack } from '../js/tracks.js';
import { World, STEP, EV_FALL } from '../js/physics.js';
import { MARBLE_RADIUS } from '../js/config.js';
import { checkTrack } from './C-check.js';
import assert from 'node:assert/strict';

const RACES = Number(process.argv[2]) || 6;
const N = Number(process.argv[3]) || 20;

// storage round trip with an in-memory localStorage
const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const d1 = saveCustom(newDoc('zigzag'));
await new Promise((r) => setTimeout(r, 5));
const d2 = saveCustom(newDoc());
assert.equal(listCustom()[0].id, d2.id);
assert.equal(getCustom(d1.id).name, 'Zig Zag');
const u = d1.updated; saveCustom(d1); assert.ok(getCustom(d1.id).updated > u);
assert.ok(deleteCustom(d2.id)); assert.equal(getCustom(d2.id), null); assert.equal(listCustom().length, 1);
const a = compileCustom(d1), b = compileCustom(d1);
assert.notEqual(a, b); assert.equal(a.signature, 'custom:' + d1.id + ':' + d1.updated);
// garbage never throws
for (const junk of [null, {}, { pieces: 'x' }, { finishY: NaN, pieces: [null, { type: 'nope' }, { type: 'block', x: 'a', w: 1e9 }, { type: 'spinner', y: -500, len: 9999 }] }]) compileCustom(junk);
console.log('storage + compile robustness ok');

for (const t of TEMPLATES) {
  const tr = compileCustom(t.doc);
  const back = deserializeTrack(serializeTrack(tr));
  if (JSON.stringify(back) !== JSON.stringify(tr)) console.log('  !! not a clean JSON round trip');
  const chk = checkTrack(tr);
  const kinds = {};
  for (const i of chk.issues) kinds[i.type] = (kinds[i.type] || 0) + 1;
  let fell = 0, time = 0, to = 0, nudges = 0, rescues = 0, maxT = 0;
  for (let k = 0; k < RACES; k++) {
    const track = deserializeTrack(serializeTrack(tr));
    const w = new World(track, N, 11 + k * 7);
    const sp = track.spawn, gap = MARBLE_RADIUS * 2 + 6, cols = Math.floor((sp.x1 - sp.x0) / gap);
    for (let i = 0; i < N; i++) w.addMarble(sp.x0 + gap / 2 + (i % cols) * gap + (w.rand() - 0.5) * 6, sp.y1 - gap / 2 - Math.floor(i / cols) * gap);
    let done = 0, steps = 0;
    while (done < N && steps < 60 / STEP) {
      w.step(); steps++;
      for (let e = 0; e < w.evCount; e++) { done++; if (w.evType[e] === EV_FALL) fell++; }
      w.evCount = 0;
    }
    time += steps * STEP; maxT = Math.max(maxT, steps * STEP); if (done < N) to++; nudges += w.nudgeCount; rescues += w.rescueCount;
  }
  console.log(`${t.name.padEnd(14)} finishY ${tr.finishY} h ${tr.height} pieces ${t.doc.pieces.length} | static issues ${JSON.stringify(kinds)} | ` +
    `fell/race ${(fell / RACES).toFixed(1)}  time ${(time / RACES).toFixed(1)}s (max ${maxT.toFixed(1)})  timeouts ${to}  nudges/race ${(nudges / RACES).toFixed(1)}  rescues ${rescues}`);
}
