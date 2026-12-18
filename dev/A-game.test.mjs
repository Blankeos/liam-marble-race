// Rules tests for js/game.js (owner A). Run: node dev/A-game.test.mjs
import assert from 'node:assert/strict';
import { newGame, resolveRound, teamCounts } from '../js/game.js';

const mk = (n, teams = 0) => Array.from({ length: n }, (_, id) => ({ id, name: 'M' + id, color: '#ff0000', label: '', team: teams ? id % teams : null }));
const solo = () => ({ mode: 'solo', teamCount: 2, soloCount: 20, look: 'colors', theme: 'sky' });
const ids = (n) => Array.from({ length: n }, (_, i) => i);
let pass = 0;
const test = (name, fn) => { fn(); pass++; console.log('ok -', name); };

test('newGame', () => {
  const g = newGame(solo(), mk(6), []);
  assert.deepEqual(g.alive, ids(6)); assert.equal(g.round, 0); assert.deepEqual(g.history, []);
});

test('last finisher out (no quota)', () => {
  const g = newGame(solo(), mk(6), []);
  const r = resolveRound(g, { type: 'done', order: [3, 1, 0, 5, 2, 4], fallen: [], unfinished: [] });
  assert.deepEqual(r.eliminated, [4]); assert.deepEqual(r.last, [4]); assert.deepEqual(r.fallen, []);
  assert.deepEqual(g.alive, [0, 1, 2, 3, 5]); assert.equal(g.round, 1); assert.equal(r.winnerId, null);
  assert.deepEqual(g.history, [{ round: 1, eliminated: [4] }]);
});

test('no quota: 20 alive, nobody falls -> only last place out', () => {
  const g = newGame(solo(), mk(20), []);
  const r = resolveRound(g, { type: 'done', order: ids(20), fallen: [], unfinished: [] });
  assert.deepEqual(r.eliminated, [19]);
});

test('fallen + last place = the real count', () => {
  const g = newGame(solo(), mk(20), []);
  const r = resolveRound(g, { type: 'done', order: ids(18), fallen: [18, 19], unfinished: [] });
  assert.deepEqual(r.fallen, [18, 19]); assert.deepEqual(r.last, [17]); assert.equal(r.eliminated.length, 3);
});

test('more fallen than minimum: all fallen + last finisher out', () => {
  const g = newGame(solo(), mk(20), []);
  const r = resolveRound(g, { type: 'done', order: ids(14), fallen: [14, 15, 16, 17, 18, 19], unfinished: [] });
  assert.deepEqual(r.eliminated, [14, 15, 16, 17, 18, 19, 13]);
  assert.equal(g.alive.length, 13);
});

test('40 alive, nobody falls -> exactly one out (no forced MEGA)', () => {
  const g = newGame(solo(), mk(40), []);
  const r = resolveRound(g, { type: 'done', order: ids(40), fallen: [], unfinished: [] });
  assert.deepEqual(r.eliminated, [39]);
});

test('unfinished rank behind finishers (timeout)', () => {
  const g = newGame(solo(), mk(10), []);
  const r = resolveRound(g, { type: 'done', order: [0, 1, 2, 3, 4, 5, 6, 7], fallen: [], unfinished: [9, 8] });
  assert.deepEqual(r.eliminated, [8]); // the least-progressed unfinished marble is last place
});

test('all fell: the one that fell last survives', () => {
  const g = newGame(solo(), mk(4), []);
  const r = resolveRound(g, { type: 'done', order: [], fallen: [2, 0, 3, 1], unfinished: [] });
  assert.deepEqual(r.eliminated, [2, 0, 3]); assert.deepEqual(r.survivors, [1]); assert.equal(r.winnerId, 1);
});

test('all but one fell: sole finisher survives and wins', () => {
  const g = newGame(solo(), mk(5), []);
  const r = resolveRound(g, { type: 'done', order: [4], fallen: [0, 1, 2, 3], unfinished: [] });
  assert.deepEqual(r.eliminated, [0, 1, 2, 3]); assert.deepEqual(r.last, []); assert.equal(r.winnerId, 4);
});

test('final two: last finisher out, winner set', () => {
  const g = newGame(solo(), mk(2), []);
  const r = resolveRound(g, { type: 'done', order: [1, 0], fallen: [], unfinished: [] });
  assert.deepEqual(r.eliminated, [0]); assert.equal(r.winnerId, 1); assert.deepEqual(g.alive, [1]);
});

test('final two: one falls, other finishes -> no double elimination', () => {
  const g = newGame(solo(), mk(2), []);
  const r = resolveRound(g, { type: 'done', order: [0], fallen: [1], unfinished: [] });
  assert.deepEqual(r.eliminated, [1]); assert.equal(r.winnerId, 0);
});

test('final two: both fall -> last faller wins', () => {
  const g = newGame(solo(), mk(2), []);
  const r = resolveRound(g, { type: 'done', order: [], fallen: [0, 1], unfinished: [] });
  assert.deepEqual(r.eliminated, [0]); assert.equal(r.winnerId, 1);
});

test('ids not alive are ignored, missing alive ids rank last', () => {
  const g = newGame(solo(), mk(5), []);
  resolveRound(g, { type: 'done', order: [0, 1, 2, 3, 4], fallen: [], unfinished: [] }); // 4 out
  const r = resolveRound(g, { type: 'done', order: [0, 4, 1], fallen: [], unfinished: [] }); // 2,3 missing
  assert.deepEqual(r.eliminated, [3]); assert.equal(g.round, 2); assert.equal(g.history.length, 2);
});

test('full game always ends with exactly one winner', () => {
  {
    for (let trial = 0; trial < 600; trial++) {
      const g = newGame(solo(), mk(40), []);
      let winner = null, rounds = 0;
      while (winner === null) {
        const a = g.alive.slice().sort(() => Math.random() - 0.5);
        const nf = Math.floor(Math.random() * Math.min(a.length + 1, 5));
        const r = resolveRound(g, { type: 'done', fallen: a.slice(0, nf), order: a.slice(nf), unfinished: [] });
        assert.ok(r.eliminated.length >= 1); assert.ok(r.survivors.length >= 1);
        // the count is exactly the real falls + last place (unless that would end with nobody)
        if (r.survivors.length > 1) assert.equal(r.eliminated.length, nf + (a.length - nf > 0 ? 1 : 0));
        winner = r.winnerId; rounds++;
        assert.ok(rounds < 100);
      }
      assert.deepEqual(g.alive, [winner]);
    }
  }
});

test('teamCounts', () => {
  const g = newGame({ ...solo(), mode: 'teams', teamCount: 3 }, mk(39, 3), [{ slot: 1, name: 'Liam', team: 0 }]);
  assert.deepEqual(teamCounts(g), [13, 13, 13]);
  resolveRound(g, { type: 'done', order: ids(39).filter((i) => i % 3 !== 0), fallen: ids(39).filter((i) => i % 3 === 0), unfinished: [] });
  assert.equal(teamCounts(g)[0], 0);
  assert.deepEqual(teamCounts(newGame(solo(), mk(6), [])), []);
});

console.log(`\n${pass} passed`);
