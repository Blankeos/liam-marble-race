// Checks looks.js (owner C). Run: node dev/C-looks.mjs
import { makeMarbles, teamInfo } from '../js/looks.js';
import { TEAM_MIN, TEAM_MAX, TEAM_SIZES, SOLO_COUNTS, marbleCountFor } from '../js/config.js';
import { COUNTRIES } from '../js/flags.js';

let fails = 0;
const ok = (cond, msg) => { if (!cond) { fails++; console.log('FAIL', msg); } };
const codes = new Set(COUNTRIES.map((c) => c.code));
const LOOKS = ['colors', 'emojis', 'flags'];

for (const look of LOOKS) {
  for (let k = TEAM_MIN; k <= TEAM_MAX; k++) {
    const cfg = { mode: 'teams', teamCount: k, look };
    const ms = makeMarbles(cfg), ts = teamInfo(cfg);
    const tag = `${look} ${k} teams`;
    ok(ms.length === k * TEAM_SIZES[k] && ms.length === marbleCountFor(cfg), `${tag}: total ${ms.length}`);
    ok(ts.length === k, `${tag}: teamInfo length ${ts.length}`);
    ok(new Set(ts.map((t) => t.color)).size === k, `${tag}: team colors not unique`);
    ok(new Set(ts.map((t) => t.name)).size === k, `${tag}: team names not unique`);
    if (look !== 'colors') ok(new Set(ts.map((t) => t.label)).size === k, `${tag}: team labels not unique`);
    ok(new Set(ms.map((m) => m.name)).size === ms.length, `${tag}: marble names not unique`);
    for (let t = 0; t < k; t++) {
      const mine = ms.filter((m) => m.team === t);
      ok(mine.length === TEAM_SIZES[k], `${tag}: team ${t} has ${mine.length}`);
      ok(mine.every((m) => m.color === ts[t].color && m.label === ts[t].label), `${tag}: team ${t} color/label mismatch`);
      if (look === 'flags') ok(mine.every((m) => m.flag === ts[t].flag && codes.has(m.flag) && /^#[0-9a-f]{6}$/i.test(m.trail)), `${tag}: team ${t} flag/trail`);
    }
    ok(ms.slice(0, k).every((m, i) => m.team === i), `${tag}: not interleaved`);
  }
}
for (const look of LOOKS) for (const n of SOLO_COUNTS) {
  const ms = makeMarbles({ mode: 'solo', soloCount: n, look });
  ok(ms.length === n, `solo ${look} ${n}: length`);
  ok(new Set(ms.map((m) => m.name)).size === n, `solo ${look} ${n}: names not unique`);
  if (look === 'colors') ok(new Set(ms.map((m) => m.color)).size === n, `solo colors ${n}: colors not unique`);
  if (look === 'emojis') ok(new Set(ms.map((m) => m.label)).size === n, `solo emojis ${n}: labels not unique`);
  if (look === 'flags') {
    ok(new Set(ms.map((m) => m.flag)).size === n, `solo flags ${n}: flags not unique`);
    ok(ms.every((m) => codes.has(m.flag) && /^#[0-9a-f]{6}$/i.test(m.trail) && m.label.length === 4), `solo flags ${n}: flag/trail/label`);
  }
}
console.log(fails ? `${fails} failures` : 'looks: all checks passed');
console.log(teamInfo({ mode: 'teams', teamCount: 8, look: 'flags' }).map((t) => `${t.label} ${t.name}`).join(', '));
console.log(teamInfo({ mode: 'teams', teamCount: 8, look: 'emojis' }).map((t) => `${t.label} ${t.name}`).join(', '));
process.exit(fails ? 1 : 0);
