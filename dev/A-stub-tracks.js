// Dev stub (owner A): hand-built test track + simple drawTrack, used by A's harness
// when js/tracks.js is missing or forced off (?stub=tracks). Not used by the game.
import { SEG_RADIUS, SPINNER_RADIUS } from '../js/config.js';

const T = { id: 'sky', name: 'Sky', emoji: '☁️', wall: '#5b6cff', wallEdge: '#1d2b53', peg: '#ffd23f', bumper: '#ff4f9a', spinner: '#7ce35b', pit: '#0b1640', finish: '#fff', accent: '#ffd23f', skyMood: 'day' };
export const THEMES = { sky: T, space: { ...T, id: 'space', skyMood: 'night' }, candy: { ...T, id: 'candy', skyMood: 'candy' } };

export function buildTestTrack(variant = 0) {
  const segs = [], pegs = [], spinners = [], pits = [];
  const seg = (x1, y1, x2, y2, kind = 'ramp') => segs.push({ x1, y1, x2, y2, kind });
  const H = 3900;
  // side walls
  seg(20, -400, 20, H, 'wall'); seg(980, -400, 980, H, 'wall');
  // 1) funnel under spawn
  seg(20, 300, 410, 430, 'funnel'); seg(980, 300, 590, 430, 'funnel');
  // 2) peg field
  for (let r = 0; r < 6; r++) {
    const off = r % 2 ? 45 : 0;
    for (let x = 80 + off; x < 940; x += 95) pegs.push({ x, y: 560 + r * 80, r: 10, kind: 'peg', hitT: -1 });
  }
  // 3) zig-zag ramps
  seg(20, 1080, 790, 1240); seg(980, 1360, 210, 1520);
  // 4) bumper cluster
  for (const [x, y] of [[300, 1700], [500, 1640], [700, 1700], [400, 1820], [600, 1820]]) pegs.push({ x, y, r: 26, kind: 'bumper', hitT: -1 });
  // 5) spinner row
  spinners.push({ x: 250, y: 2000, len: 190, speed: 2.6, angle0: 0 });
  spinners.push({ x: 500, y: 2060, len: 190, speed: -2.6, angle0: 1 });
  spinners.push({ x: 750, y: 2000, len: 190, speed: 2.6, angle0: 2 });
  // 6) split path with pits beside: centre wedge sends marbles outward, slopes lead back in with pits at the walls
  seg(500, 2180, 250, 2290); seg(500, 2180, 750, 2290);
  seg(20, 2380, 330, 2500); seg(980, 2380, 670, 2500);
  pits.push({ x: 28, y: 2340, w: 44 + variant * 8, h: 30 });
  pits.push({ x: 928 - variant * 8, y: 2340, w: 44 + variant * 8, h: 30 });
  pits.push({ x: 470, y: 2640, w: 60, h: 30 });
  pegs.push({ x: 500, y: 2590, r: 12, kind: 'peg', hitT: -1 });
  // 7) peg field 2
  for (let r = 0; r < 5; r++) {
    const off = r % 2 ? 50 : 0;
    for (let x = 90 + off; x < 930; x += 100) pegs.push({ x, y: 2760 + r * 85, r: 11, kind: 'peg', hitT: -1 });
  }
  // 8) final funnel, finish, basin
  seg(20, 3200, 420, 3360, 'funnel'); seg(980, 3200, 580, 3360, 'funnel');
  const finishY = 3440;
  seg(20, 3760, 500, 3860, 'wall'); seg(500, 3860, 980, 3760, 'wall');
  return {
    width: 1000, height: H,
    spawn: { x0: 90, x1: 910, y0: 40, y1: 240 },
    finishY,
    basin: { x0: 20, x1: 980, y0: finishY, y1: 3880 },
    segments: segs, pegs, spinners, pits,
    signature: 'stub-' + variant,
  };
}

export function generateTrack(opts) { return buildTestTrack((opts && opts.round) || 0); }

export function drawTrack(ctx, track, theme, t) {
  theme = theme || T;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(20, -400, 960, track.height + 400);
  for (const p of track.pits) { ctx.fillStyle = theme.pit; ctx.fillRect(p.x, p.y, p.w, p.h); }
  // finish line
  const fy = track.finishY;
  for (let i = 0; i < 48; i++) { ctx.fillStyle = (i % 2) ? '#111' : '#fff'; ctx.fillRect(20 + i * 20, fy - 10, 20, 10); ctx.fillStyle = (i % 2) ? '#fff' : '#111'; ctx.fillRect(20 + i * 20, fy, 20, 10); }
  ctx.strokeStyle = theme.wallEdge; ctx.lineWidth = SEG_RADIUS * 2 + 4;
  ctx.beginPath();
  for (const s of track.segments) { ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); }
  ctx.stroke();
  ctx.strokeStyle = theme.wall; ctx.lineWidth = SEG_RADIUS * 2;
  ctx.stroke();
  for (const p of track.pegs) {
    const flash = p.kind === 'bumper' && t - p.hitT < 0.25;
    ctx.fillStyle = flash ? '#fff' : (p.kind === 'bumper' ? theme.bumper : theme.peg);
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (flash ? 1.15 : 1), 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = theme.wallEdge; ctx.stroke();
  }
  for (const s of track.spinners) {
    const a = s.angle0 + s.speed * t, ux = Math.cos(a) * s.len / 2, uy = Math.sin(a) * s.len / 2;
    ctx.strokeStyle = theme.wallEdge; ctx.lineWidth = SPINNER_RADIUS * 2 + 4;
    ctx.beginPath(); ctx.moveTo(s.x - ux, s.y - uy); ctx.lineTo(s.x + ux, s.y + uy); ctx.stroke();
    ctx.strokeStyle = theme.spinner; ctx.lineWidth = SPINNER_RADIUS * 2; ctx.stroke();
  }
  ctx.restore();
}
