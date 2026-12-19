// Track sanity checker (owner C). Used by dev/C-tracks.html and dev/C-sim.mjs.
// Reports: gaps narrower than 3 marble diameters (except inside pits), flat surfaces,
// upward-opening cups where two segments join, pegs touching walls, out-of-range sizes.
import { MARBLE_RADIUS, SEG_RADIUS, SPINNER_RADIUS } from '../js/config.js';
import { shapeClearance, TRACK_TUNING } from '../js/tracks.js';

const lowEnd = (s) => (s.y1 >= s.y2 ? [s.x1, s.y1] : [s.x2, s.y2]);
const vertical = (s) => Math.abs(s.x2 - s.x1) < 0.5;

export function checkTrack(track, { minGap = 6 * MARBLE_RADIUS, minSlope = 12 } = {}) {
  const issues = [];
  const shapes = [];
  for (const s of track.segments) shapes.push({ c: 0, s, r: SEG_RADIUS, tag: s.tag, ref: s });
  for (const p of track.pegs) shapes.push({ c: 1, x: p.x, y: p.y, r: p.r, ref: p, kind: p.kind });
  for (const s of track.spinners) shapes.push({ c: 1, x: s.x, y: s.y, r: s.len / 2 + SPINNER_RADIUS, ref: s, spin: true });

  // flat surfaces
  for (const s of track.segments) {
    if (s.tag === 'basin' || vertical(s)) continue;
    const deg = Math.atan2(Math.abs(s.y2 - s.y1), Math.abs(s.x2 - s.x1)) * 180 / Math.PI;
    if (deg < minSlope) issues.push({ type: 'flat', msg: `segment slope ${deg.toFixed(1)}°`, x: (s.x1 + s.x2) / 2, y: (s.y1 + s.y2) / 2 });
  }
  // pairwise gaps
  for (let i = 0; i < shapes.length; i++) {
    for (let j = i + 1; j < shapes.length; j++) {
      const A = shapes[i], B = shapes[j];
      // quick vertical reject
      const ay0 = A.c ? A.y - A.r : Math.min(A.s.y1, A.s.y2) - A.r, ay1 = A.c ? A.y + A.r : Math.max(A.s.y1, A.s.y2) + A.r;
      const by0 = B.c ? B.y - B.r : Math.min(B.s.y1, B.s.y2) - B.r, by1 = B.c ? B.y + B.r : Math.max(B.s.y1, B.s.y2) + B.r;
      if (ay0 > by1 + minGap || by0 > ay1 + minGap) continue;
      if (A.spin && B.spin && A.x === B.x && A.y === B.y) continue; // "+" spinner = two bars, one hub
      const c = shapeClearance(A, B);
      if (c >= minGap) continue;
      if (A.tag === 'pit' && B.tag === 'pit' && Math.abs(A.s.y1 - B.s.y1) < 1) {
        // the two pillars of one well (the gap between them IS the pit); wells side by side must still be apart
        const pit = track.pits.find((p) => p.x > Math.min(A.s.x1, B.s.x1) && p.x < Math.max(A.s.x1, B.s.x1) && Math.abs(p.y - A.s.y1) < 10);
        if (pit) continue;
      }
      const mx = A.c ? A.x : (A.s.x1 + A.s.x2) / 2, my = A.c ? A.y : (A.s.y1 + A.s.y2) / 2;
      if (c > 0.5) { issues.push({ type: 'narrow', msg: `gap ${c.toFixed(0)} < ${minGap}`, x: mx, y: my }); continue; }
      // touching / joined
      if (A.c || B.c) { issues.push({ type: 'touch', msg: 'circle touches something (pocket risk)', x: mx, y: my }); continue; }
      if (A.tag === 'basin' || B.tag === 'basin') continue;
      // segments joined: is the joint a cup (both run upward away from it)?
      const cup = jointIsCup(A.s, B.s) || jointIsCup(B.s, A.s);
      if (cup) issues.push({ type: 'cup', msg: 'segments form an upward cup', x: mx, y: my });
    }
  }
  // 🟥 red = respawn rules: never on side walls / funnels / the finish, <= half of a spinner row,
  // never both roof arms of a split; pads inside the course and clear of obstacles; checkpoint spots clear
  for (const s of track.segments) if (s.danger && (s.tag === 'side' || s.tag === 'basin' || s.tag === 'pit' || s.kind === 'funnel' || Math.max(s.y1, s.y2) > track.finishY - 300))
    issues.push({ type: 'red', msg: `red on a ${s.tag || s.kind} segment`, x: (s.x1 + s.x2) / 2, y: (s.y1 + s.y2) / 2 });
  const rows = new Map();
  for (const sp of track.spinners) { const k = Math.round(sp.y); const r = rows.get(k) || new Map(); r.set(sp.x, (r.get(sp.x) || false) || !!sp.danger); rows.set(k, r); }
  for (const [y, hubs] of rows) { const red = [...hubs.values()].filter(Boolean).length; if (red && red > Math.floor(hubs.size / 2)) issues.push({ type: 'red', msg: `${red}/${hubs.size} spinners red in a row`, x: 500, y }); }
  for (const z of track.zones || []) {
    if (z.x < 25 || z.x + z.w > 975 || z.y < 330 || z.y + z.h > track.finishY) issues.push({ type: 'red', msg: 'red pad outside the course', x: z.x, y: z.y });
    const C = { c: 0, s: { x1: z.x + z.h / 2, y1: z.y + z.h / 2, x2: z.x + z.w - z.h / 2, y2: z.y + z.h / 2 }, r: z.h / 2 };
    for (const sh of shapes) if (shapeClearance(C, sh) < 2 * MARBLE_RADIUS) { issues.push({ type: 'red', msg: 'red pad too close to an obstacle', x: z.x + z.w / 2, y: z.y }); break; }
  }
  for (const cp of track.checkpoints || []) {
    if (!cp.xs || cp.xs.length < 3) issues.push({ type: 'cp', msg: `checkpoint has ${cp.xs ? cp.xs.length : 0} drop spots`, x: 500, y: cp.y });
    for (const x of cp.xs || []) {
      const C = { c: 1, x, y: cp.y + 30, r: MARBLE_RADIUS };
      if (shapes.some((sh) => shapeClearance(C, sh) < 2 * MARBLE_RADIUS - 0.5)) issues.push({ type: 'cp', msg: `drop spot x ${x} not clear`, x, y: cp.y + 30 });
    }
  }
  // pits sanity
  for (const p of track.pits) if (p.w < 2 * MARBLE_RADIUS + 2) issues.push({ type: 'pit', msg: `pit too narrow to fall in (${p.w})`, x: p.x, y: p.y });
  if (track.height < 3000 || track.height > 5200) issues.push({ type: 'size', msg: `height ${track.height}`, x: 500, y: 0 });
  // estimated pit catch: rows grouped by y
  const pitRows = new Map();
  for (const p of track.pits) pitRows.set(Math.round(p.y), (pitRows.get(Math.round(p.y)) || 0) + p.w);
  let survive = 1;
  for (const w of pitRows.values()) survive *= 1 - Math.min(0.9, (w * TRACK_TUNING.pitCatch) / 950);
  return {
    issues,
    stats: {
      height: track.height, segments: track.segments.length, pegs: track.pegs.filter((p) => p.kind !== 'bumper').length,
      bumpers: track.pegs.filter((p) => p.kind === 'bumper').length, spinners: track.spinners.length,
      pits: track.pits.length, pitRows: pitRows.size, estCatch: 1 - survive,
      redPads: (track.zones || []).length, redBars: track.segments.filter((s) => s.danger).length, redSpinners: track.spinners.filter((s) => s.danger).length, checkpoints: (track.checkpoints || []).length,
    },
  };
}

// A's end that touches B is A's lowest point, and B rises away from the joint too -> marbles can rest there.
function jointIsCup(A, B) {
  const [lx, ly] = lowEnd(A);
  const d = distPtSeg(lx, ly, B);
  if (d > 2 * SEG_RADIUS + 1) return false;        // A's low end isn't the joint
  if (vertical(A)) return false;
  const hx = B.y1 < B.y2 ? B.x1 : B.x2, hy = Math.min(B.y1, B.y2);
  if (Math.hypot(hx - lx, hy - ly) <= 2 * SEG_RADIUS + 1) return false; // B carries on downward from the joint
  return true; // V (both low ends meet) or A ends into the middle of B: a wedge marbles can sit in
}
function distPtSeg(px, py, s) {
  const dx = s.x2 - s.x1, dy = s.y2 - s.y1, l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - s.x1) * dx + (py - s.y1) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(s.x1 + dx * t - px, s.y1 + dy * t - py);
}
