// Dev stub (owner A): minimal Juice for A's harness when js/juice.js is missing (?stub=juice).
export class Juice {
  constructor() { this.parts = []; }
  drawMarble(ctx, info, s) {
    const r = s.r * (s.scale ?? 1);
    ctx.globalAlpha = s.alpha ?? 1;
    if (s.highlighted) { ctx.fillStyle = 'rgba(255,230,80,0.5)'; ctx.beginPath(); ctx.arc(s.x, s.y, r * 1.6, 0, 7); ctx.fill(); }
    ctx.fillStyle = info.color; ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, 7); ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = '#1d2b53'; ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x + Math.cos(s.rot) * r, s.y + Math.sin(s.rot) * r); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  impact(x, y, strength, color) { for (let k = 0; k < 4; k++) this.parts.push({ x, y, vx: (Math.random() - 0.5) * 300 * strength, vy: (Math.random() - 0.5) * 300 * strength, life: 0.3, color, r: 3 }); }
  pop(x, y, color) { this.parts.push({ x, y, vx: 0, vy: 0, life: 0.5, color: '#fff', r: 40, ring: true }); for (let k = 0; k < 16; k++) { const a = k / 16 * 6.28; this.parts.push({ x, y, vx: Math.cos(a) * 400, vy: Math.sin(a) * 400, life: 0.5, color, r: 5 }); } }
  update(dt) { for (const p of this.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; } this.parts = this.parts.filter((p) => p.life > 0); }
  drawEffects(ctx) {
    for (const p of this.parts) {
      ctx.globalAlpha = Math.min(1, p.life * 3);
      if (p.ring) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(p.x, p.y, 60 - p.life * 80, 0, 7); ctx.stroke(); }
      else { ctx.fillStyle = p.color; ctx.fillRect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2); }
    }
    ctx.globalAlpha = 1;
  }
  clear() { this.parts = []; }
}
