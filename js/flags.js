// Country flags drawn with canvas shapes (owner: E). No images, no emoji, works offline.
//
// export COUNTRIES: [{ code, name, trail }]          // ≥ 56, trail = the flag's main color
// export paintFlag(ctx, code, x, y, w, h)              // draw the flag into a rect (caller clips to a circle)
// Extras: countryByCode(code), flagEmoji(code), hasFlag(code), drawFlagVector(ctx, code, x, y, w, h)
//
// Flags are simplified but recognizable, and designed to read well inside a circle (marbles):
// emblems sit a bit closer to the middle than on the real flag. paintFlag caches each flag per
// pixel size in an offscreen canvas, so after the first call it is a single drawImage.
//
// Month marbles (months.js, codes 'M01'..'M12') are registered in the same table, so anything that
// paints a flag (juice marbles, race labels, UI flag balls) paints a month design for those codes.

import { MONTH_PAINTERS } from './months.js';
import { STATE_PAINTERS, onStatesLoaded, loadStateFlags } from './states.js';

export { loadStateFlags };

export const COUNTRIES = [
  { code: 'JP', name: 'Japan', trail: '#e60026' },
  { code: 'PH', name: 'Philippines', trail: '#0038a8' },
  { code: 'BR', name: 'Brazil', trail: '#009c3b' },
  { code: 'US', name: 'USA', trail: '#b22234' },
  { code: 'CN', name: 'China', trail: '#de2910' },
  { code: 'SE', name: 'Sweden', trail: '#006aa7' },
  { code: 'DE', name: 'Germany', trail: '#dd0000' },
  { code: 'FR', name: 'France', trail: '#0055a4' },
  { code: 'IT', name: 'Italy', trail: '#009246' },
  { code: 'GB', name: 'United Kingdom', trail: '#012169' },
  { code: 'KR', name: 'South Korea', trail: '#cd2e3a' },
  { code: 'IN', name: 'India', trail: '#ff9933' },
  { code: 'CA', name: 'Canada', trail: '#d52b1e' },
  { code: 'MX', name: 'Mexico', trail: '#006847' },
  { code: 'AR', name: 'Argentina', trail: '#74acdf' },
  { code: 'ES', name: 'Spain', trail: '#f1bf00' },
  { code: 'PT', name: 'Portugal', trail: '#da291c' },
  { code: 'NL', name: 'Netherlands', trail: '#ff7f00' },
  { code: 'BE', name: 'Belgium', trail: '#fdda24' },
  { code: 'CH', name: 'Switzerland', trail: '#da291c' },
  { code: 'AT', name: 'Austria', trail: '#ed2939' },
  { code: 'PL', name: 'Poland', trail: '#dc143c' },
  { code: 'UA', name: 'Ukraine', trail: '#0057b7' },
  { code: 'RU', name: 'Russia', trail: '#0039a6' },
  { code: 'NO', name: 'Norway', trail: '#ba0c2f' },
  { code: 'DK', name: 'Denmark', trail: '#c8102e' },
  { code: 'FI', name: 'Finland', trail: '#002f6c' },
  { code: 'IS', name: 'Iceland', trail: '#02529c' },
  { code: 'IE', name: 'Ireland', trail: '#169b62' },
  { code: 'GR', name: 'Greece', trail: '#0d5eaf' },
  { code: 'TR', name: 'Turkey', trail: '#e30a17' },
  { code: 'EG', name: 'Egypt', trail: '#ce1126' },
  { code: 'ZA', name: 'South Africa', trail: '#007749' },
  { code: 'NG', name: 'Nigeria', trail: '#008751' },
  { code: 'KE', name: 'Kenya', trail: '#006600' },
  { code: 'GH', name: 'Ghana', trail: '#fcd116' },
  { code: 'MA', name: 'Morocco', trail: '#c1272d' },
  { code: 'SA', name: 'Saudi Arabia', trail: '#006c35' },
  { code: 'IL', name: 'Israel', trail: '#0038b8' },
  { code: 'AU', name: 'Australia', trail: '#00247d' },
  { code: 'NZ', name: 'New Zealand', trail: '#1a3a8f' },
  { code: 'ID', name: 'Indonesia', trail: '#ce1126' },
  { code: 'TH', name: 'Thailand', trail: '#2d2a8a' },
  { code: 'VN', name: 'Vietnam', trail: '#da251d' },
  { code: 'MY', name: 'Malaysia', trail: '#cc0001' },
  { code: 'SG', name: 'Singapore', trail: '#ef3340' },
  { code: 'PK', name: 'Pakistan', trail: '#01411c' },
  { code: 'BD', name: 'Bangladesh', trail: '#006a4e' },
  { code: 'CL', name: 'Chile', trail: '#d52b1e' },
  { code: 'CO', name: 'Colombia', trail: '#fcd116' },
  { code: 'PE', name: 'Peru', trail: '#d91023' },
  { code: 'UY', name: 'Uruguay', trail: '#5b8fd8' },
  { code: 'JM', name: 'Jamaica', trail: '#009b3a' },
  { code: 'CU', name: 'Cuba', trail: '#002a8f' },
  { code: 'HR', name: 'Croatia', trail: '#171796' },
  { code: 'CZ', name: 'Czechia', trail: '#11457e' },
  { code: 'HU', name: 'Hungary', trail: '#436f4d' },
  { code: 'RO', name: 'Romania', trail: '#002b7f' },
  { code: 'QA', name: 'Qatar', trail: '#8a1538' },
  { code: 'AE', name: 'UAE', trail: '#00732f' },
  { code: 'CR', name: 'Costa Rica', trail: '#002b7f' },
  { code: 'ET', name: 'Ethiopia', trail: '#078930' },
  { code: 'SN', name: 'Senegal', trail: '#00853f' },
  { code: 'CM', name: 'Cameroon', trail: '#007a5e' },
  { code: 'CI', name: 'Ivory Coast', trail: '#f77f00' },
  { code: 'EE', name: 'Estonia', trail: '#0072ce' },
  { code: 'LT', name: 'Lithuania', trail: '#fdb913' },
  { code: 'TN', name: 'Tunisia', trail: '#e70013' },
  { code: 'DZ', name: 'Algeria', trail: '#006233' },
  { code: 'BG', name: 'Bulgaria', trail: '#00966e' },
  { code: 'KZ', name: 'Kazakhstan', trail: '#00afca' },
  { code: 'GE', name: 'Georgia', trail: '#ff0000' },
  { code: 'TT', name: 'Trinidad & Tobago', trail: '#da1a35' },
  { code: 'PA', name: 'Panama', trail: '#005293' },
];

const BY_CODE = new Map(COUNTRIES.map((c) => [c.code, c]));
export function countryByCode(code) { return BY_CODE.get(String(code || '').toUpperCase()) || null; }
export function hasFlag(code) { return FLAGS[String(code || '').toUpperCase()] !== undefined; }

/** Regional-indicator flag emoji for a 2-letter code ('JP' -> 🇯🇵). */
export function flagEmoji(code) {
  const c = String(code || '').toUpperCase();
  if (!/^[A-Z]{2}$/.test(c)) return '🏳️';
  return String.fromCodePoint(0x1f1e6 + c.charCodeAt(0) - 65, 0x1f1e6 + c.charCodeAt(1) - 65);
}

// ------------------------------------------------------------------------------------ helpers
const TAU = Math.PI * 2;

function rect(g, c, x, y, w, h) { g.fillStyle = c; g.fillRect(x, y, w, h); }
function hs(g, w, h, cols, wts) {
  const tot = wts ? wts.reduce((a, b) => a + b, 0) : cols.length;
  let y = 0;
  for (let i = 0; i < cols.length; i++) {
    const hh = (h * (wts ? wts[i] : 1)) / tot;
    rect(g, cols[i], 0, y, w, hh + 0.6);
    y += hh;
  }
}
function vs(g, w, h, cols, wts) {
  const tot = wts ? wts.reduce((a, b) => a + b, 0) : cols.length;
  let x = 0;
  for (let i = 0; i < cols.length; i++) {
    const ww = (w * (wts ? wts[i] : 1)) / tot;
    rect(g, cols[i], x, 0, ww + 0.6, h);
    x += ww;
  }
}
function circ(g, cx, cy, r, c) { g.fillStyle = c; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill(); }
function ring(g, cx, cy, r, lw, c) { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.stroke(); }
function poly(g, pts, c) {
  g.fillStyle = c; g.beginPath();
  g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.closePath(); g.fill();
}
function starPath(g, cx, cy, r, rot = -Math.PI / 2, n = 5, inner = 0.382) {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const rr = i % 2 ? r * inner : r;
    const a = rot + (i * Math.PI) / n;
    const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
    if (i) g.lineTo(x, y); else g.moveTo(x, y);
  }
  g.closePath();
}
function star(g, cx, cy, r, c, rot, n, inner) { g.fillStyle = c; starPath(g, cx, cy, r, rot, n, inner); g.fill(); }
/** Crescent: disc (cx,cy,r) minus disc (ix,iy,ir). */
function crescent(g, cx, cy, r, ix, iy, ir, c) {
  g.save();
  g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.clip();
  g.beginPath(); g.arc(cx, cy, r + 1, 0, TAU); g.arc(ix, iy, ir, 0, TAU, true);
  g.fillStyle = c; g.fill('evenodd');
  g.restore();
}
function line(g, x1, y1, x2, y2, lw, c, cap = 'butt') {
  g.strokeStyle = c; g.lineWidth = lw; g.lineCap = cap;
  g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
}
/** Nordic cross. cx = center of the vertical bar as a fraction of the width. */
function nordic(g, w, h, bg, cross, inner, cx = 0.38) {
  rect(g, bg, 0, 0, w, h);
  const m = Math.min(w, h);
  const t = m * (inner ? 0.26 : 0.2);
  rect(g, cross, w * cx - t / 2, 0, t, h);
  rect(g, cross, 0, h / 2 - t / 2, w, t);
  if (inner) {
    const t2 = m * 0.13;
    rect(g, inner, w * cx - t2 / 2, 0, t2, h);
    rect(g, inner, 0, h / 2 - t2 / 2, w, t2);
  }
}
function sun(g, cx, cy, r, c, rays = 8, len = 1.9) {
  g.fillStyle = c;
  for (let i = 0; i < rays; i++) {
    const a = (i * TAU) / rays;
    const s = (Math.PI / rays) * 0.55;
    g.beginPath();
    g.moveTo(cx + Math.cos(a - s) * r * 0.8, cy + Math.sin(a - s) * r * 0.8);
    g.lineTo(cx + Math.cos(a) * r * len, cy + Math.sin(a) * r * len);
    g.lineTo(cx + Math.cos(a + s) * r * 0.8, cy + Math.sin(a + s) * r * 0.8);
    g.closePath(); g.fill();
  }
  circ(g, cx, cy, r, c);
}
function unionJack(g, x, y, w, h) {
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  rect(g, '#012169', x, y, w, h);
  const m = Math.min(w, h);
  line(g, x, y, x + w, y + h, m * 0.2, '#fff');
  line(g, x + w, y, x, y + h, m * 0.2, '#fff');
  line(g, x, y, x + w, y + h, m * 0.07, '#c8102e');
  line(g, x + w, y, x, y + h, m * 0.07, '#c8102e');
  rect(g, '#fff', x + w / 2 - m * 0.17, y, m * 0.34, h);
  rect(g, '#fff', x, y + h / 2 - m * 0.17, w, m * 0.34);
  rect(g, '#c8102e', x + w / 2 - m * 0.1, y, m * 0.2, h);
  rect(g, '#c8102e', x, y + h / 2 - m * 0.1, w, m * 0.2);
  g.restore();
}
const MAPLE = [0, -1, 0.17, -0.66, 0.38, -0.76, 0.3, -0.3, 0.62, -0.6, 0.68, -0.42, 0.95, -0.48, 0.82, -0.12, 0.98, -0.02,
  0.55, 0.3, 0.6, 0.48, 0.08, 0.4, 0.08, 0.9, -0.08, 0.9, -0.08, 0.4, -0.6, 0.48, -0.55, 0.3, -0.98, -0.02, -0.82, -0.12,
  -0.95, -0.48, -0.68, -0.42, -0.62, -0.6, -0.3, -0.3, -0.38, -0.76, -0.17, -0.66];

// ------------------------------------------------------------------------------------ flags
// Each draws at (0,0)-(w,h). m = min(w,h) is used for round things so circles stay round.
const FLAGS = {
  JP(g, w, h) { rect(g, '#ffffff', 0, 0, w, h); circ(g, w / 2, h / 2, Math.min(w, h) * 0.3, '#bc002d'); },
  PH(g, w, h) {
    const m = Math.min(w, h);
    hs(g, w, h, ['#0038a8', '#ce1126']);
    poly(g, [0, 0, w * 0.5, h / 2, 0, h], '#ffffff');
    sun(g, w * 0.17, h / 2, m * 0.07, '#fcd116', 8, 1.9);
    star(g, w * 0.06, h * 0.13, m * 0.045, '#fcd116');
    star(g, w * 0.06, h * 0.87, m * 0.045, '#fcd116');
    star(g, w * 0.41, h / 2, m * 0.045, '#fcd116');
  },
  BR(g, w, h) {
    const m = Math.min(w, h);
    rect(g, '#009c3b', 0, 0, w, h);
    poly(g, [w * 0.07, h / 2, w / 2, h * 0.1, w * 0.93, h / 2, w / 2, h * 0.9], '#ffdf00');
    circ(g, w / 2, h / 2, m * 0.22, '#002776');
    g.save(); g.beginPath(); g.arc(w / 2, h / 2, m * 0.22, 0, TAU); g.clip();
    g.strokeStyle = '#ffffff'; g.lineWidth = m * 0.045;
    g.beginPath(); g.arc(w / 2 - m * 0.05, h / 2 + m * 0.42, m * 0.46, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
    g.restore();
    circ(g, w * 0.46, h * 0.6, m * 0.018, '#fff'); circ(g, w * 0.54, h * 0.58, m * 0.018, '#fff'); circ(g, w * 0.5, h * 0.64, m * 0.018, '#fff');
  },
  US(g, w, h) {
    for (let i = 0; i < 13; i++) rect(g, i % 2 ? '#ffffff' : '#b22234', 0, (h * i) / 13, w, h / 13 + 0.6);
    const cw = w * 0.46, ch = (h * 7) / 13;
    rect(g, '#3c3b6e', 0, 0, cw, ch);
    const m = Math.min(w, h);
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 5; c++) {
        const off = r % 2 ? 0.5 : 0;
        if (off && c === 4) continue;
        star(g, cw * ((c + 0.6 + off) / 5.2), ch * ((r + 0.6) / 4.2), m * 0.03, '#ffffff');
      }
    }
  },
  CN(g, w, h) {
    const m = Math.min(w, h);
    rect(g, '#de2910', 0, 0, w, h);
    star(g, w * 0.26, h * 0.32, m * 0.15, '#ffde00');
    const sm = [[0.44, 0.14, 0.3], [0.52, 0.25, 0.7], [0.52, 0.4, 1.4], [0.44, 0.51, 1.9]];
    for (const [x, y, rot] of sm) star(g, w * x, h * y, m * 0.05, '#ffde00', rot);
  },
  SE(g, w, h) { nordic(g, w, h, '#006aa7', '#fecc00'); },
  DE(g, w, h) { hs(g, w, h, ['#000000', '#dd0000', '#ffce00']); },
  FR(g, w, h) { vs(g, w, h, ['#0055a4', '#ffffff', '#ef4135']); },
  IT(g, w, h) { vs(g, w, h, ['#009246', '#ffffff', '#ce2b37']); },
  GB(g, w, h) { unionJack(g, 0, 0, w, h); },
  KR(g, w, h) {
    const m = Math.min(w, h);
    rect(g, '#ffffff', 0, 0, w, h);
    const r = m * 0.24, cx = w / 2, cy = h / 2;
    g.save(); g.translate(cx, cy); g.rotate(Math.atan2(2, 3));
    g.fillStyle = '#cd2e3a'; g.beginPath(); g.arc(0, 0, r, Math.PI, TAU); g.fill();
    g.fillStyle = '#0047a0'; g.beginPath(); g.arc(0, 0, r, 0, Math.PI); g.fill();
    circ(g, -r / 2, 0, r / 2, '#cd2e3a');
    circ(g, r / 2, 0, r / 2, '#0047a0');
    g.restore();
    // trigrams (simplified: 3 bars each), on the diagonals
    const tri = (x, y, ang, broken) => {
      g.save(); g.translate(x, y); g.rotate(ang);
      for (let i = 0; i < 3; i++) {
        const yy = (i - 1) * m * 0.055;
        if (broken[i]) {
          rect(g, '#000', -m * 0.09, yy - m * 0.018, m * 0.08, m * 0.036);
          rect(g, '#000', m * 0.01, yy - m * 0.018, m * 0.08, m * 0.036);
        } else rect(g, '#000', -m * 0.09, yy - m * 0.018, m * 0.18, m * 0.036);
      }
      g.restore();
    };
    const d = m * 0.37, a = Math.atan2(2, 3);
    tri(cx - Math.cos(a) * d, cy - Math.sin(a) * d, a + Math.PI / 2, [0, 0, 0]);
    tri(cx + Math.cos(a) * d, cy + Math.sin(a) * d, a + Math.PI / 2, [1, 1, 1]);
    tri(cx + Math.cos(a) * d, cy - Math.sin(a) * d, -a + Math.PI / 2, [1, 0, 1]);
    tri(cx - Math.cos(a) * d, cy + Math.sin(a) * d, -a + Math.PI / 2, [0, 1, 0]);
  },
  IN(g, w, h) {
    const m = Math.min(w, h);
    hs(g, w, h, ['#ff9933', '#ffffff', '#138808']);
    const r = m * 0.13;
    ring(g, w / 2, h / 2, r, m * 0.025, '#000080');
    g.strokeStyle = '#000080'; g.lineWidth = m * 0.012; g.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 12;
      g.moveTo(w / 2 - Math.cos(a) * r, h / 2 - Math.sin(a) * r);
      g.lineTo(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r);
    }
    g.stroke();
    circ(g, w / 2, h / 2, m * 0.03, '#000080');
  },
  CA(g, w, h) {
    const m = Math.min(w, h);
    vs(g, w, h, ['#d52b1e', '#ffffff', '#d52b1e'], [1, 2, 1]);
    const s = m * 0.24, pts = MAPLE.map((v, i) => (i % 2 ? h / 2 + v * s : w / 2 + v * s));
    poly(g, pts, '#d52b1e');
  },
  MX(g, w, h) {
    const m = Math.min(w, h);
    vs(g, w, h, ['#006847', '#ffffff', '#ce1126']);
    g.strokeStyle = '#3f8f3a'; g.lineWidth = m * 0.03;
    g.beginPath(); g.arc(w / 2, h / 2, m * 0.13, Math.PI * 0.15, Math.PI * 0.85); g.stroke();
    g.fillStyle = '#8c5a2b'; g.beginPath(); g.ellipse(w / 2, h * 0.48, m * 0.08, m * 0.1, 0, 0, TAU); g.fill();
    circ(g, w / 2 + m * 0.04, h * 0.4, m * 0.035, '#6b4220');
  },
  AR(g, w, h) {
    const m = Math.min(w, h);
    hs(g, w, h, ['#74acdf', '#ffffff', '#74acdf']);
    sun(g, w / 2, h / 2, m * 0.07, '#f6b40e', 16, 1.6);
    circ(g, w / 2, h / 2, m * 0.07, '#f6b40e');
  },
  ES(g, w, h) {
    const m = Math.min(w, h);
    hs(g, w, h, ['#aa151b', '#f1bf00', '#aa151b'], [1, 2, 1]);
    // little coat of arms
    const x = w * 0.3, y = h / 2;
    rect(g, '#aa151b', x - m * 0.07, y - m * 0.11, m * 0.14, m * 0.2);
    rect(g, '#c8b100', x - m * 0.04, y - m * 0.06, m * 0.08, m * 0.1);
    rect(g, '#c8b100', x - m * 0.07, y - m * 0.16, m * 0.14, m * 0.04);
  },
  PT(g, w, h) {
    const m = Math.min(w, h);
    vs(g, w, h, ['#046a38', '#da291c'], [2, 3]);
    ring(g, w * 0.4, h / 2, m * 0.15, m * 0.05, '#ffe900');
    rect(g, '#ffffff', w * 0.4 - m * 0.075, h / 2 - m * 0.09, m * 0.15, m * 0.18);
    rect(g, '#da291c', w * 0.4 - m * 0.06, h / 2 - m * 0.075, m * 0.12, m * 0.15);
    rect(g, '#ffffff', w * 0.4 - m * 0.03, h / 2 - m * 0.045, m * 0.06, m * 0.08);
  },
  NL(g, w, h) { hs(g, w, h, ['#ae1c28', '#ffffff', '#21468b']); },
  BE(g, w, h) { vs(g, w, h, ['#000000', '#fdda24', '#ef3340']); },
  CH(g, w, h) {
    const m = Math.min(w, h);
    rect(g, '#da291c', 0, 0, w, h);
    const t = m * 0.19, l = m * 0.6;
    rect(g, '#ffffff', w / 2 - t / 2, h / 2 - l / 2, t, l);
    rect(g, '#ffffff', w / 2 - l / 2, h / 2 - t / 2, l, t);
  },
  AT(g, w, h) { hs(g, w, h, ['#ed2939', '#ffffff', '#ed2939']); },
  PL(g, w, h) { hs(g, w, h, ['#ffffff', '#dc143c']); },
  UA(g, w, h) { hs(g, w, h, ['#0057b7', '#ffd700']); },
  RU(g, w, h) { hs(g, w, h, ['#ffffff', '#0039a6', '#d52b1e']); },
  NO(g, w, h) { nordic(g, w, h, '#ba0c2f', '#ffffff', '#00205b'); },
  DK(g, w, h) { nordic(g, w, h, '#c8102e', '#ffffff'); },
  FI(g, w, h) { nordic(g, w, h, '#ffffff', '#002f6c'); },
  IS(g, w, h) { nordic(g, w, h, '#02529c', '#ffffff', '#dc1e35'); },
  IE(g, w, h) { vs(g, w, h, ['#169b62', '#ffffff', '#ff883e']); },
  GR(g, w, h) {
    for (let i = 0; i < 9; i++) rect(g, i % 2 ? '#ffffff' : '#0d5eaf', 0, (h * i) / 9, w, h / 9 + 0.6);
    const cw = w * 0.42, ch = (h * 5) / 9;
    rect(g, '#0d5eaf', 0, 0, cw, ch);
    rect(g, '#ffffff', cw / 2 - h / 18, 0, h / 9, ch);
    rect(g, '#ffffff', 0, ch / 2 - h / 18, cw, h / 9);
  },
  TR(g, w, h) {
    const m = Math.min(w, h);
    rect(g, '#e30a17', 0, 0, w, h);
    crescent(g, w * 0.42, h / 2, m * 0.25, w * 0.42 + m * 0.065, h / 2, m * 0.2, '#ffffff');
    star(g, w * 0.62, h / 2, m * 0.1, '#ffffff', Math.PI);
  },
  EG(g, w, h) {
    const m = Math.min(w, h);
    hs(g, w, h, ['#ce1126', '#ffffff', '#000000']);
    g.fillStyle = '#c09300';
    g.beginPath(); g.ellipse(w / 2, h / 2, m * 0.06, m * 0.11, 0, 0, TAU); g.fill();
    poly(g, [w / 2 - m * 0.16, h * 0.45, w / 2, h * 0.5, w / 2 + m * 0.16, h * 0.45, w / 2, h * 0.58], '#c09300');
  },
  ZA(g, w, h) {
    const m = Math.min(w, h);
    hs(g, w, h, ['#e03c31', '#001489']);
    g.lineJoin = 'miter';
    const path = () => { g.beginPath(); g.moveTo(-w * 0.05, -h * 0.05); g.lineTo(w * 0.42, h / 2); g.lineTo(-w * 0.05, h * 1.05); g.moveTo(w * 0.42, h / 2); g.lineTo(w * 1.1, h / 2); };
    g.strokeStyle = '#ffffff'; g.lineWidth = h * 0.34; path(); g.stroke();
    g.strokeStyle = '#007749'; g.lineWidth = h * 0.2; path(); g.stroke();
    poly(g, [0, h * 0.2, w * 0.3, h / 2, 0, h * 0.8], '#ffb81c');
    poly(g, [0, h * 0.28, w * 0.22, h / 2, 0, h * 0.72], '#000000');
    void m;
  },
  NG(g, w, h) { vs(g, w, h, ['#008751', '#ffffff', '#008751']); },
  KE(g, w, h) {
    const m = Math.min(w, h);
    hs(g, w, h, ['#000000', '#ffffff', '#bb0000', '#ffffff', '#006600'], [6, 1, 6, 1, 6]);
    line(g, w / 2 - m * 0.12, h * 0.2, w / 2 + m * 0.12, h * 0.8, m * 0.02, '#ffffff');
    line(g, w / 2 + m * 0.12, h * 0.2, w / 2 - m * 0.12, h * 0.8, m * 0.02, '#ffffff');
    g.fillStyle = '#000000'; g.beginPath(); g.ellipse(w / 2, h / 2, m * 0.1, m * 0.22, 0, 0, TAU); g.fill();
    g.fillStyle = '#bb0000'; g.beginPath(); g.ellipse(w / 2, h / 2, m * 0.055, m * 0.2, 0, 0, TAU); g.fill();
    rect(g, '#ffffff', w / 2 - m * 0.012, h / 2 - m * 0.12, m * 0.024, m * 0.24);
  },
  GH(g, w, h) {
    hs(g, w, h, ['#ce1126', '#fcd116', '#006b3f']);
    star(g, w / 2, h / 2, Math.min(w, h) * 0.15, '#000000');
  },
  MA(g, w, h) {
    const m = Math.min(w, h);
    rect(g, '#c1272d', 0, 0, w, h);
    g.strokeStyle = '#006233'; g.lineWidth = m * 0.035; g.lineJoin = 'miter';
    // pentagram drawn as a single 5-point path
    g.beginPath();
    for (let i = 0; i <= 5; i++) {
      const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5;
      const x = w / 2 + Math.cos(a) * m * 0.22, y = h / 2 + Math.sin(a) * m * 0.22;
      if (i) g.lineTo(x, y); else g.moveTo(x, y);
    }
    g.closePath(); g.stroke();
  },
  SA(g, w, h) {
    const m = Math.min(w, h);
    rect(g, '#006c35', 0, 0, w, h);
    // calligraphy, simplified: wavy white strokes
    g.strokeStyle = '#ffffff'; g.lineWidth = m * 0.035; g.lineCap = 'round';
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const x = w * 0.22 + i * w * 0.11;
      g.moveTo(x, h * 0.3); g.lineTo(x, h * 0.46);
    }
    g.moveTo(w * 0.2, h * 0.46); g.quadraticCurveTo(w / 2, h * 0.54, w * 0.8, h * 0.46);
    g.stroke();
    line(g, w * 0.24, h * 0.66, w * 0.76, h * 0.66, m * 0.04, '#ffffff', 'round');
    rect(g, '#ffffff', w * 0.7, h * 0.61, m * 0.035, m * 0.1);
  },
  IL(g, w, h) {
    const m = Math.min(w, h);
    rect(g, '#ffffff', 0, 0, w, h);
    rect(g, '#0038b8', 0, h * 0.1, w, h * 0.12);
    rect(g, '#0038b8', 0, h * 0.78, w, h * 0.12);
    g.strokeStyle = '#0038b8'; g.lineWidth = m * 0.035; g.lineJoin = 'miter';
    const r = m * 0.2;
    for (const rot of [-Math.PI / 2, Math.PI / 2]) {
      g.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = rot + (i * TAU) / 3;
        const x = w / 2 + Math.cos(a) * r, y = h / 2 + Math.sin(a) * r;
        if (i) g.lineTo(x, y); else g.moveTo(x, y);
      }
      g.closePath(); g.stroke();
    }
  },
  AU(g, w, h) {
    const m = Math.min(w, h);
    rect(g, '#00247d', 0, 0, w, h);
    unionJack(g, 0, 0, w / 2, h / 2);
    star(g, w * 0.25, h * 0.76, m * 0.1, '#ffffff', -Math.PI / 2, 7, 0.45);
    const s = [[0.76, 0.2, 0.055], [0.62, 0.45, 0.055], [0.88, 0.4, 0.055], [0.76, 0.8, 0.06], [0.8, 0.56, 0.03]];
    for (const [x, y, r] of s) star(g, w * x, h * y, m * r, '#ffffff', -Math.PI / 2, 7, 0.45);
  },
  NZ(g, w, h) {
    const m = Math.min(w, h);
    rect(g, '#00247d', 0, 0, w, h);
    unionJack(g, 0, 0, w / 2, h / 2);
    const s = [[0.76, 0.2, 0.06], [0.64, 0.46, 0.065], [0.88, 0.42, 0.06], [0.76, 0.8, 0.07]];
    for (const [x, y, r] of s) { star(g, w * x, h * y, m * r * 1.35, '#ffffff'); star(g, w * x, h * y, m * r, '#cc142b'); }
  },
  ID(g, w, h) { hs(g, w, h, ['#ce1126', '#ffffff']); },
  TH(g, w, h) { hs(g, w, h, ['#a51931', '#f4f5f8', '#2d2a4a', '#f4f5f8', '#a51931'], [1, 1, 2, 1, 1]); },
  VN(g, w, h) { rect(g, '#da251d', 0, 0, w, h); star(g, w / 2, h / 2, Math.min(w, h) * 0.3, '#ffff00'); },
  MY(g, w, h) {
    const m = Math.min(w, h);
    for (let i = 0; i < 14; i++) rect(g, i % 2 ? '#ffffff' : '#cc0001', 0, (h * i) / 14, w, h / 14 + 0.6);
    const cw = w * 0.5, ch = (h * 8) / 14;
    rect(g, '#010066', 0, 0, cw, ch);
    crescent(g, cw * 0.4, ch / 2, m * 0.2, cw * 0.4 + m * 0.06, ch / 2, m * 0.17, '#ffcc00');
    star(g, cw * 0.72, ch / 2, m * 0.11, '#ffcc00', -Math.PI / 2, 14, 0.45);
  },
  SG(g, w, h) {
    const m = Math.min(w, h);
    hs(g, w, h, ['#ef3340', '#ffffff']);
    crescent(g, w * 0.28, h * 0.25, m * 0.15, w * 0.28 + m * 0.055, h * 0.25, m * 0.14, '#ffffff');
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i * TAU) / 5;
      star(g, w * 0.42 + Math.cos(a) * m * 0.075, h * 0.25 + Math.sin(a) * m * 0.075, m * 0.03, '#ffffff');
    }
  },
  PK(g, w, h) {
    const m = Math.min(w, h);
    vs(g, w, h, ['#ffffff', '#01411c'], [1, 3]);
    g.save(); g.translate(w * 0.6, h / 2); g.rotate(-Math.PI / 4);
    crescent(g, 0, 0, m * 0.26, m * 0.08, 0, m * 0.22, '#ffffff');
    star(g, m * 0.12, 0, m * 0.08, '#ffffff', 0);
    g.restore();
  },
  BD(g, w, h) { rect(g, '#006a4e', 0, 0, w, h); circ(g, w * 0.46, h / 2, Math.min(w, h) * 0.3, '#f42a41'); },
  CL(g, w, h) {
    const m = Math.min(w, h);
    hs(g, w, h, ['#ffffff', '#d52b1e']);
    rect(g, '#0039a6', 0, 0, w * 0.4, h / 2);
    star(g, w * 0.2, h * 0.25, m * 0.11, '#ffffff');
  },
  CO(g, w, h) { hs(g, w, h, ['#fcd116', '#003893', '#ce1126'], [2, 1, 1]); },
  PE(g, w, h) { vs(g, w, h, ['#d91023', '#ffffff', '#d91023']); },
  UY(g, w, h) {
    const m = Math.min(w, h);
    for (let i = 0; i < 9; i++) rect(g, i % 2 ? '#0038a8' : '#ffffff', 0, (h * i) / 9, w, h / 9 + 0.6);
    rect(g, '#ffffff', 0, 0, w * 0.42, (h * 5) / 9);
    sun(g, w * 0.21, (h * 5) / 18, m * 0.08, '#fcd116', 16, 1.7);
  },
  JM(g, w, h) {
    const m = Math.min(w, h);
    rect(g, '#009b3a', 0, 0, w, h);
    poly(g, [0, 0, w / 2, h / 2, 0, h], '#000000');
    poly(g, [w, 0, w / 2, h / 2, w, h], '#000000');
    line(g, 0, 0, w, h, m * 0.16, '#fed100');
    line(g, w, 0, 0, h, m * 0.16, '#fed100');
  },
  CU(g, w, h) {
    for (let i = 0; i < 5; i++) rect(g, i % 2 ? '#ffffff' : '#002a8f', 0, (h * i) / 5, w, h / 5 + 0.6);
    poly(g, [0, 0, w * 0.48, h / 2, 0, h], '#cb1515');
    star(g, w * 0.16, h / 2, Math.min(w, h) * 0.11, '#ffffff');
  },
  HR(g, w, h) {
    const m = Math.min(w, h);
    hs(g, w, h, ['#ff0000', '#ffffff', '#171796']);
    const s = m * 0.06, x0 = w / 2 - s * 2.5, y0 = h / 2 - s * 2.4;
    rect(g, '#ffffff', x0 - s * 0.2, y0 - s * 0.2, s * 5.4, s * 5.6);
    for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) if ((r + c) % 2 === 0) rect(g, '#ff0000', x0 + c * s, y0 + r * s, s, s);
    g.strokeStyle = '#171796'; g.lineWidth = m * 0.02; g.strokeRect(x0 - s * 0.2, y0 - s * 0.2, s * 5.4, s * 5.4);
  },
  CZ(g, w, h) { hs(g, w, h, ['#ffffff', '#d7141a']); poly(g, [0, 0, w / 2, h / 2, 0, h], '#11457e'); },
  HU(g, w, h) { hs(g, w, h, ['#cd2a3e', '#ffffff', '#436f4d']); },
  RO(g, w, h) { vs(g, w, h, ['#002b7f', '#fcd116', '#ce1126']); },
  QA(g, w, h) {
    rect(g, '#8a1538', 0, 0, w, h);
    const n = 9, pts = [0, 0, w * 0.32, 0];
    for (let i = 0; i < n; i++) {
      pts.push(w * 0.42, (h * (i + 0.5)) / n, w * 0.32, (h * (i + 1)) / n);
    }
    pts.push(0, h);
    poly(g, pts, '#ffffff');
  },
  AE(g, w, h) { hs(g, w, h, ['#00732f', '#ffffff', '#000000']); rect(g, '#ff0000', 0, 0, w * 0.27, h); },
  CR(g, w, h) { hs(g, w, h, ['#002b7f', '#ffffff', '#ce1126', '#ffffff', '#002b7f'], [1, 1, 2, 1, 1]); },
  ET(g, w, h) {
    const m = Math.min(w, h);
    hs(g, w, h, ['#078930', '#fcdd09', '#da121a']);
    circ(g, w / 2, h / 2, m * 0.2, '#0f47af');
    g.strokeStyle = '#fcdd09'; g.lineWidth = m * 0.025;
    g.beginPath();
    for (let i = 0; i <= 5; i++) {
      const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5;
      const x = w / 2 + Math.cos(a) * m * 0.13, y = h / 2 + Math.sin(a) * m * 0.13;
      if (i) g.lineTo(x, y); else g.moveTo(x, y);
    }
    g.stroke();
  },
  SN(g, w, h) { vs(g, w, h, ['#00853f', '#fdef42', '#e31b23']); star(g, w / 2, h / 2, Math.min(w, h) * 0.12, '#00853f'); },
  CM(g, w, h) { vs(g, w, h, ['#007a5e', '#ce1126', '#fcd116']); star(g, w / 2, h / 2, Math.min(w, h) * 0.12, '#fcd116'); },
  CI(g, w, h) { vs(g, w, h, ['#f77f00', '#ffffff', '#009e60']); },
  EE(g, w, h) { hs(g, w, h, ['#0072ce', '#000000', '#ffffff']); },
  LT(g, w, h) { hs(g, w, h, ['#fdb913', '#006a44', '#c1272d']); },
  TN(g, w, h) {
    const m = Math.min(w, h);
    rect(g, '#e70013', 0, 0, w, h);
    circ(g, w / 2, h / 2, m * 0.25, '#ffffff');
    crescent(g, w / 2 - m * 0.02, h / 2, m * 0.19, w / 2 + m * 0.03, h / 2, m * 0.15, '#e70013');
    star(g, w / 2 + m * 0.06, h / 2, m * 0.085, '#e70013', Math.PI);
  },
  DZ(g, w, h) {
    const m = Math.min(w, h);
    vs(g, w, h, ['#006233', '#ffffff']);
    crescent(g, w / 2, h / 2, m * 0.25, w / 2 + m * 0.07, h / 2, m * 0.2, '#d21034');
    star(g, w / 2 + m * 0.1, h / 2, m * 0.1, '#d21034', Math.PI);
  },
  BG(g, w, h) { hs(g, w, h, ['#ffffff', '#00966e', '#d62612']); },
  KZ(g, w, h) {
    const m = Math.min(w, h);
    rect(g, '#00afca', 0, 0, w, h);
    sun(g, w / 2, h * 0.42, m * 0.12, '#fec50c', 24, 1.45);
    g.strokeStyle = '#fec50c'; g.lineWidth = m * 0.035;
    g.beginPath(); g.moveTo(w / 2 - m * 0.28, h * 0.62); g.quadraticCurveTo(w / 2, h * 0.76, w / 2 + m * 0.28, h * 0.62); g.stroke();
    rect(g, '#fec50c', w * 0.06, 0, m * 0.04, h);
  },
  GE(g, w, h) {
    const m = Math.min(w, h);
    rect(g, '#ffffff', 0, 0, w, h);
    const t = m * 0.17;
    rect(g, '#ff0000', w / 2 - t / 2, 0, t, h);
    rect(g, '#ff0000', 0, h / 2 - t / 2, w, t);
    const sc = (x, y) => {
      const a = m * 0.11, b = m * 0.04;
      rect(g, '#ff0000', x - b / 2, y - a / 2, b, a);
      rect(g, '#ff0000', x - a / 2, y - b / 2, a, b);
    };
    sc(w * 0.25, h * 0.25); sc(w * 0.75, h * 0.25); sc(w * 0.25, h * 0.75); sc(w * 0.75, h * 0.75);
  },
  TT(g, w, h) {
    const m = Math.min(w, h);
    rect(g, '#da1a35', 0, 0, w, h);
    line(g, -w * 0.05, -h * 0.05, w * 1.05, h * 1.05, m * 0.34, '#ffffff');
    line(g, -w * 0.05, -h * 0.05, w * 1.05, h * 1.05, m * 0.24, '#000000');
  },
  PA(g, w, h) {
    const m = Math.min(w, h);
    rect(g, '#ffffff', 0, 0, w, h);
    rect(g, '#d21034', w / 2, 0, w / 2, h / 2);
    rect(g, '#005293', 0, h / 2, w / 2, h / 2);
    star(g, w * 0.25, h * 0.25, m * 0.1, '#005293');
    star(g, w * 0.75, h * 0.75, m * 0.1, '#d21034');
  },
};
Object.assign(FLAGS, MONTH_PAINTERS, STATE_PAINTERS);

function hashHue(code) {
  let hsh = 0;
  for (let i = 0; i < code.length; i++) hsh = (hsh * 31 + code.charCodeAt(i)) >>> 0;
  return hsh % 360;
}
/** Unknown code: two diagonal halves in hashed colors + a white star. */
function fallback(g, w, h, code) {
  const hue = hashHue(code || '?');
  rect(g, `hsl(${hue},75%,45%)`, 0, 0, w, h);
  poly(g, [w, 0, w, h, 0, h], `hsl(${(hue + 140) % 360},80%,55%)`);
  star(g, w / 2, h / 2, Math.min(w, h) * 0.22, '#ffffff');
}

/** Draw the flag with vector shapes (no cache). */
export function drawFlagVector(ctx, code, x, y, w, h) {
  const c = String(code || '').toUpperCase();
  const fn = FLAGS[c];
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
  try {
    if (fn) fn(ctx, w, h); else fallback(ctx, w, h, c);
  } catch (e) {
    fallback(ctx, w, h, c);
  }
  ctx.restore();
}

// ------------------------------------------------------------------------------------ cache
const cache = new Map();
const MAX_CACHE = 300;
// Bumps when US state flag images finish loading: cached bitmaps painted before that used the fallback.
let rev = 0;
export function flagsRev() { return rev; }
onStatesLoaded(() => { cache.clear(); rev++; });
const hasDOM = typeof document !== 'undefined' || typeof OffscreenCanvas !== 'undefined';
function bucket(px) {
  px = Math.max(8, Math.min(512, px));
  if (px <= 64) return Math.ceil(px / 8) * 8;
  if (px <= 160) return Math.ceil(px / 16) * 16;
  return Math.ceil(px / 32) * 32;
}
function makeCanvas(w, h) {
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    return cv;
  }
  return new OffscreenCanvas(w, h);
}
/** Cached offscreen canvas of the flag at a pixel size (extra export). */
export function flagCanvas(code, pw, ph) {
  const c = String(code || '').toUpperCase();
  const key = c + ':' + pw + 'x' + ph;
  let cv = cache.get(key);
  if (cv) return cv;
  if (!hasDOM) return null;
  if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value);
  cv = makeCanvas(pw, ph);
  const g = cv.getContext('2d');
  drawFlagVector(g, c, 0, 0, pw, ph);
  cache.set(key, cv);
  return cv;
}

/**
 * paintFlag(ctx, code, x, y, w, h): draw the flag into the rect (caller clips to a circle).
 * Uses a cached bitmap sized to the current transform, so repeated calls are one drawImage.
 */
export function paintFlag(ctx, code, x, y, w, h) {
  if (!(w > 0 && h > 0)) return;
  let s = 1;
  try {
    const m = ctx.getTransform();
    s = Math.hypot(m.a, m.b) || 1;
  } catch (e) { /* old browsers: no getTransform */ }
  const pw = bucket(w * s), ph = bucket(h * s);
  const cv = flagCanvas(code, pw, ph);
  if (cv) ctx.drawImage(cv, x, y, w, h);
  else drawFlagVector(ctx, code, x, y, w, h);
}
