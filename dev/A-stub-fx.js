// Dev stub (owner A): silent fx for A's harness when js/fx.js is missing (?stub=fx).
export const counts = {};
export const sfx = { muted: true, unlock() {}, play(name) { counts[name] = (counts[name] || 0) + 1; }, setMuted(b) { this.muted = b; } };
export function initFx() {}
export function callout() { return Promise.resolve(); }
export function countdown() { return new Promise((r) => setTimeout(r, 600)); }
export function banner() { return Promise.resolve(); }
export function confetti() {}
export function flash() {}
export function shake() {}
