// RP test track (owner RP): red = respawn pieces, built on tracks.js's buildFrame (side walls, spawn,
// finish funnel, chute, basin). Used by dev/RP-race.html and dev/RP-respawn.test.mjs until the generator
// emits red pieces. Pure data, no DOM.
//
//   y  400..625  peg field
//   y  ~720      3 short RED bars (gaps between them)          -> respawn at the spawn area (no checkpoint yet)
//   y  820..895  peg field
//   y  1000      CHECKPOINT 0 (drop line 1030)
//   y  1150      spinner row, the middle one RED
//   y 1300..1450 peg field, RED zone pads (centre + left wall), a small pit at the right wall
//   y 1600..1880 zig-zag ramps
//   y  1960      CHECKPOINT 1 (drop line 1990)
//   y 2060..2285 peg field, a RED bar in the middle at 2380
//   finish funnel / chute / basin (buildFrame) at finishY 2750
import { buildFrame } from '../js/tracks.js';

export const RED_FINISH_Y = 2750;

export function buildRedTrack(themeId = 'sky') {
  const t = buildFrame(RED_FINISH_Y, themeId);
  const segs = t.segments, pegs = t.pegs, spinners = t.spinners;
  const seg = (x1, y1, x2, y2, kind = 'ramp', danger = false) => { const s = { x1, y1, x2, y2, kind }; if (danger) s.danger = true; segs.push(s); return s; };
  const peg = (x, y, r = 10) => pegs.push({ x, y, r, kind: 'peg', hitT: -1 });
  const field = (y0, rows, dy = 75, step = 105) => {
    for (let r = 0; r < rows; r++) {
      const off = r % 2 ? step / 2 : 0;
      for (let x = 75 + off; x < 935; x += step) peg(x, y0 + r * dy);
    }
  };
  // 1) peg field + 3 short red bars
  field(400, 4);
  const bar = (cx, cy, len, ang) => { const ux = Math.cos(ang) * len / 2, uy = Math.sin(ang) * len / 2; seg(cx - ux, cy - uy, cx + ux, cy + uy, 'ramp', true); };
  bar(230, 720, 100, 0.26); bar(500, 735, 100, -0.26); bar(770, 720, 100, 0.26);
  // 2) peg field
  field(820, 2);
  // 3) spinner row, middle red
  spinners.push({ x: 220, y: 1150, len: 170, speed: 2.6, angle0: 0 });
  spinners.push({ x: 500, y: 1180, len: 170, speed: -2.6, angle0: 1.1, danger: true });
  spinners.push({ x: 780, y: 1150, len: 170, speed: 2.6, angle0: 2.2 });
  // 4) peg field, red pads, a small pit at the right wall
  field(1300, 3);
  const zones = [{ x: 440, y: 1520, w: 120, h: 34 }, { x: 25, y: 1395, w: 55, h: 40 }];
  t.pits.push({ x: 905, y: 1520, w: 70, h: 30 });
  t.pitCap = 3;
  // 5) zig-zag ramps
  seg(25, 1600, 600, 1700);
  seg(975, 1780, 400, 1880);
  // 6) peg field + a red bar in the middle
  field(2060, 4);
  seg(430, 2380, 570, 2395, 'ramp', true);
  // checkpoints (deliberately NOT sorted: physics sorts them by y); xs clear at y + 30
  t.checkpoints = [
    { y: 1960, xs: [150, 300, 450, 600, 750, 880] },
    { y: 1000, xs: [120, 280, 440, 560, 720, 880] },
  ];
  t.zones = zones;
  t.signature = 'rp-red';
  return t;
}
