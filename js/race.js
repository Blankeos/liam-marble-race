// Race: simulation loop + canvas render + camera (owner: A).
import { World, STEP, ACTIVE, FINISHED, GONE, FROZEN, EV_FINISH, EV_FALL, HIT_BUMPER, HIT_MARBLE } from './physics.js';
import { drawTrack } from './tracks.js';
import { Juice } from './juice.js';
import { sfx } from './fx.js';
import { MARBLE_RADIUS, WORLD_WIDTH, SEG_RADIUS } from './config.js';

const TIMEOUT = 60;          // sim seconds before the race is called
const FALL_TIME = 0.7;       // sim seconds of shrink/fade before the pop
const DONE_DELAY = 0.9;      // sim seconds between the last marble resolving and 'done'
const MAX_STEPS_PER_FRAME = 10;
const GATE_OPEN_TIME = 0.32;  // seconds for the gate halves to swing away
const GATE_BAR = 24;          // drawn bar height (world units); its top face is the collision surface
const PRESETTLE_STEPS = 50;   // physics steps run in the constructor so marbles already rest on the gate
const GATE_INK = '#1d2b53', GATE_YELLOW = '#ffd23f';

const noop = () => {};

// Collision sounds (js/hits.js, owner H), loaded on the side: if it fails, impacts fall back to the old
// throttled sfx 'bounce'.
let HITS = null;
import('./hits.js').then((m) => { HITS = m.hits || null; }).catch((err) => { console.warn('[race] hits.js unavailable, using bounce sfx', err); });

export class Race {
  constructor({ canvas, track, theme, marbles, highlight, onEvent }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.track = track;
    this.theme = theme;
    this.infos = marbles || [];
    this.onEvent = onEvent || noop;
    const n = (this.n = this.infos.length);

    this.world = new World(track, Math.max(1, n), (Math.random() * 0xffffffff) >>> 0 || 7);
    this.idx = new Map();
    this.hl = new Uint8Array(n);
    this.vis = new Uint8Array(n);           // 0 normal, 1 falling, 2 popped/hidden
    this.fallT = new Float32Array(n);
    this.fx = new Float32Array(n); this.fy = new Float32Array(n);
    this.fvx = new Float32Array(n); this.fvy = new Float32Array(n);
    this.lastImpact = new Float32Array(n).fill(-1);

    const hlt = highlight || { marbleId: null, teams: [] };
    const teams = hlt.teams || [];
    this.hlIdx = -1;
    for (let i = 0; i < n; i++) {
      const m = this.infos[i];
      this.idx.set(m.id, i);
      const isHl = (hlt.marbleId != null && m.id === hlt.marbleId) || (m.team != null && teams.indexOf(m.team) >= 0);
      this.hl[i] = isHl ? 1 : 0;
      if (hlt.marbleId != null && m.id === hlt.marbleId) this.hlIdx = i;
    }
    this._paused = false;
    this._unfinished = [];
    this.gateAnim = -1;                     // -1: closed (or no gate); 0..1 while opening; >1 gone
    this._stand = [];                       // reused by standings()
    this._standIdx = new Int32Array(n);
    this._spawn();

    this.juice = new Juice();
    this.speed = 1;
    this.timeScale = 1;
    this.running = false;
    this.destroyed = false;
    this.acc = 0;
    this.startT = 0;
    this.order = [];
    this.fallen = [];
    this.resolved = 0;
    this.doneAt = -1;
    this.doneEmitted = false;
    this.lastBounceSfx = -1;
    this.lastFinishSfx = -1;
    this._trackErr = false;
    this._elim = null;
    this._hitsOn = false;                   // hits.begin() done for this race
    this._invVisW = 1 / (track.width || WORLD_WIDTH);
    this.viewLeft = 0;
    this._hitsBegin();

    // camera
    this.W = 0; this.H = 0; this.dpr = 1; this.base = 1;
    this.zoom = 1; this.camX = (track.width || WORLD_WIDTH) / 2; this.camY = 0;
    this.viewTop = 0; this.viewBottom = 0;
    this._s = { x: 0, y: 0, r: MARBLE_RADIUS, vx: 0, vy: 0, rot: 0, highlighted: false, alpha: 1, scale: 1 };

    this._onResize = () => { this._resize(); if (this._paused && !this.destroyed && this.W && this.H) this._render(); };
    window.addEventListener('resize', this._onResize);
    window.addEventListener('orientationchange', this._onResize);
    this._limits();
    this._resize();
    this._initCamera();
    this._last = 0;
    this._frame = this._frame.bind(this);
    if (this.W && this.H) this._render();
    this._raf = requestAnimationFrame(this._frame);
  }

  // ---------- public API ----------
  start() {
    if (this.running || this.destroyed) return;
    this.running = true;
    const w = this.world;
    // drop the gate: collision goes away now, the drawing swings away over GATE_OPEN_TIME
    if (w.gateOn) {
      w.openGate();
      this.gateAnim = 0;
      for (let i = 0; i < w.n; i++) { w.vx[i] += (w.rand() - 0.5) * 50; w.vy[i] += 20 + w.rand() * 30; }
      try { sfx.play('bounce'); } catch (e) { /* ignore */ }
    }
    this.startT = w.t;
    this.acc = 0;
    this._last = 0;
  }

  /** Freeze the sim, effects and camera (stops the rAF; the frozen frame stays on the canvas). */
  pause() {
    if (this._paused || this.destroyed) return;
    this._paused = true;
    if (this._hitsOn) { try { HITS.stop(); } catch (e) { /* ignore */ } }
    cancelAnimationFrame(this._raf);
    this._raf = 0;
  }

  resume() {
    if (!this._paused || this.destroyed) return;
    this._paused = false;
    this._last = 0;
    this._raf = requestAnimationFrame(this._frame);
  }

  get paused() { return this._paused; }

  /**
   * Live ranking: ids of finished marbles in finish order, then still-racing (or timed-out) marbles by
   * progress (furthest down first), then fallen marbles (the most recent fall first).
   * Returns ONE shared array that is overwritten on every call: copy it if you need to keep it.
   */
  standings() {
    const out = this._stand, w = this.world, n = this.n, idx = this._standIdx, y = w.y;
    let k = 0;
    const order = this.order;
    for (let j = 0; j < order.length; j++) out[k++] = order[j];
    if (this.doneEmitted) {
      // race called: the ranking is fixed (unfinished in the order 'done' reported)
      const u = this._unfinished;
      for (let j = 0; j < u.length; j++) out[k++] = u[j];
    } else {
      // unfinished: insertion sort by y (furthest down first) into the scratch index array
      let m = 0;
      for (let i = 0; i < n; i++) {
        const st = w.state[i];
        if ((st !== ACTIVE && st !== FROZEN) || this.vis[i] !== 0) continue;
        const yi = y[i];
        let p = m++;
        while (p > 0 && y[idx[p - 1]] < yi) { idx[p] = idx[p - 1]; p--; }
        idx[p] = i;
      }
      for (let j = 0; j < m; j++) out[k++] = this.infos[idx[j]].id;
    }
    const fallen = this.fallen;
    for (let j = fallen.length - 1; j >= 0; j--) out[k++] = fallen[j];
    out.length = k;
    return out;
  }

  /** Optional: re-measure the canvas now (also done automatically every frame). */
  resize() { this.W = -1; this._resize(); if (this.W > 0 && this.H > 0) this._render(); }

  setSpeed(mult) { this.speed = mult === 2 ? 2 : 1; }

  eliminate(ids) {
    return new Promise((resolve) => {
      if (this.destroyed) { resolve(); return; }
      const list = [];
      for (const id of ids || []) {
        const i = this.idx.get(id);
        if (i === undefined || this.vis[i] !== 0 || this.world.state[i] === GONE) continue; // fallen: already popped
        list.push(i);
      }
      if (!list.length) { resolve(); return; }
      const many = list.length >= 6;
      if (this._elim) this._elim.resolve();
      this._elim = { list, k: 0, phase: 0, t: 0, pan: 0, resolve, fast: many ? 0.6 : 1 };
      this._elimBegin();
    });
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.running = false;
    cancelAnimationFrame(this._raf);
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('orientationchange', this._onResize);
    if (this._elim) { const r = this._elim.resolve; this._elim = null; r(); }
    if (this._hitsOn) { this._hitsOn = false; try { HITS.stop(); } catch (e) { /* ignore */ } }
    try { this.juice.clear(); } catch (e) { /* ignore */ }
    const c = this.canvas;
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.clearRect(0, 0, c.width, c.height);
    this.onEvent = noop;
  }

  // ---------- setup ----------
  _spawn() {
    const w = this.world, sp = this.track.spawn, n = this.n;
    const R = MARBLE_RADIUS;
    // gate: a horizontal bar just under the spawn rect, spanning the inner faces of the side walls
    const gy = sp.y1 + SEG_RADIUS + 2;
    const span = this._gateSpan(gy);
    this.gate = { y: gy, x0: span[0], x1: span[1] };
    w.setGate(gy, span[0] - SEG_RADIUS - 4, span[1] + SEG_RADIUS + 4);

    // neat rows resting on the bar: one evenly spread row if they fit, else tightly packed rows
    // where each upper row sits centred in the grooves of the row below
    const px = new Float64Array(n), py = new Float64Array(n);
    const x0 = span[0] + R + 3, x1 = span[1] - R - 3, usable = Math.max(0, x1 - x0); // centre range
    const tight = R * 2 + 1;
    const cap = Math.max(1, Math.floor(usable / tight) + 1);
    const touch = R * 2 + 0.3;               // upper marbles sit exactly in the grooves
    const rowH = Math.sqrt(touch * touch - tight * tight / 4);
    const yBase = gy - SEG_RADIUS - R - 0.5;
    let k = 0, row = 0, count = Math.min(n, cap), gap;
    let left;
    if (n < cap) { gap = n > 1 ? Math.min(usable / (n - 1), R * 2 * 1.75) : 0; left = (x0 + x1) / 2 - gap * (n - 1) / 2; }
    else { gap = tight; left = (x0 + x1) / 2 - gap * (count - 1) / 2; }
    while (k < n) {
      for (let c = 0; c < count && k < n; c++, k++) { px[k] = left + c * gap; py[k] = yBase - row * rowH; }
      const next = Math.min(n - k, Math.max(1, count - 1));
      const skip = Math.floor((count - 1 - next) / 2);
      left = left + gap / 2 + Math.max(0, skip) * gap;
      count = next; row++;
    }
    // random seat for every marble
    const seat = new Array(n);
    for (let j = 0; j < n; j++) seat[j] = j;
    for (let j = n - 1; j > 0; j--) { const r = Math.floor(w.rand() * (j + 1)); const t = seat[j]; seat[j] = seat[r]; seat[r] = t; }
    for (let i = 0; i < n; i++) w.addMarble(px[seat[i]], py[seat[i]], R);
    // settle briefly so they sit snugly, then hold them still until start() (spinners keep turning)
    for (let s = 0; s < PRESETTLE_STEPS; s++) { w.step(); w.evCount = 0; }
    for (let i = 0; i < n; i++) { w.hit[i] = 0; w.vx[i] = 0; w.vy[i] = 0; }
    w.hold = true;
  }

  /** Inner faces of the side walls at height y (falls back to the spawn rect). */
  _gateSpan(y) {
    const tr = this.track, tw = tr.width || WORLD_WIDTH, mid = tw / 2;
    let l = -1e9, r = 1e9;
    for (const s of tr.segments || []) {
      if (Math.min(s.y1, s.y2) > y || Math.max(s.y1, s.y2) < y) continue;
      const dy = s.y2 - s.y1;
      const x = Math.abs(dy) < 1e-6 ? null : s.x1 + (s.x2 - s.x1) * (y - s.y1) / dy;
      if (x === null) continue;
      if (x < mid && x + SEG_RADIUS > l) l = x + SEG_RADIUS;
      else if (x >= mid && x - SEG_RADIUS < r) r = x - SEG_RADIUS;
    }
    const sp = tr.spawn;
    if (l < 0 || l > sp.x0) l = Math.max(0, sp.x0 - 45);
    if (r > tw || r < sp.x1) r = Math.min(tw, sp.x1 + 45);
    return [l, r];
  }

  _resize() {
    const c = this.canvas;
    const W = c.clientWidth, H = c.clientHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (W === this.W && H === this.H && dpr === this.dpr) return;
    this.W = W; this.H = H; this.dpr = dpr;
    if (!W || !H) return;
    const pw = Math.round(W * dpr), ph = Math.round(H * dpr);
    if (c.width !== pw) c.width = pw;
    if (c.height !== ph) c.height = ph;
    const tw = this.track.width || WORLD_WIDTH;
    // Portrait: fit course width. Landscape: centred column, a bit zoomed in.
    this.base = W > H ? Math.min(W / tw, H / 900) : W / tw;
    this._clampCam();
  }

  _initCamera() {
    this.zoom = 1;
    this.camX = (this.track.width || WORLD_WIDTH) / 2;
    this.camY = -1e9; // clamp puts the spawn at the top
    this._clampCam();
  }

  _limits() {
    const tr = this.track;
    this.limTop = Math.min(tr.spawn.y0 - 90, 0);
    this.limBottom = Math.max(tr.height || 0, tr.basin ? tr.basin.y1 : 0) + 30;
  }

  _clampCam() {
    if (!this.W) return;
    const s = this.base * this.zoom;
    const visW = this.W / s, visH = this.H / s;
    const tw = this.track.width || WORLD_WIDTH;
    const top = this.limTop, bottom = this.limBottom;
    if (bottom - top <= visH) this.camY = (top + bottom) / 2;
    else this.camY = Math.max(top + visH / 2, Math.min(bottom - visH / 2, this.camY));
    if (visW >= tw) this.camX = tw / 2;
    else this.camX = Math.max(visW / 2, Math.min(tw - visW / 2, this.camX));
  }

  // ---------- loop ----------
  _frame(now) {
    if (this.destroyed || this._paused) return;
    this._raf = requestAnimationFrame(this._frame);
    let dt = this._last ? (now - this._last) / 1000 : 1 / 60;
    this._last = now;
    if (dt > 0.1) dt = 0.1; else if (dt < 0) dt = 0;
    if (this.canvas.clientWidth !== this.W || this.canvas.clientHeight !== this.H) this._resize();

    this.timeScale += (this._targetTimeScale() - this.timeScale) * Math.min(1, dt * 5);
    // before start() the sim keeps ticking at 1x so spinners turn and the marbles rest on the gate
    const simOn = this.running || this.world.gateOn;
    const sdt = simOn ? dt * (this.running ? this.speed * this.timeScale : 1) : 0;
    if (simOn) {
      this.acc += sdt;
      let steps = 0;
      while (this.acc >= STEP && steps < MAX_STEPS_PER_FRAME) {
        this.world.step();
        this.acc -= STEP;
        steps++;
        this._afterStep();
        if (this.destroyed || this._paused) break;
      }
      if (steps === MAX_STEPS_PER_FRAME) this.acc = 0;
      if (this.destroyed) return;
    }
    if (this.gateAnim >= 0 && this.gateAnim <= 1) this.gateAnim += (dt * this.speed) / GATE_OPEN_TIME;
    if (this._hitsOn || this._hitsBegin()) {
      try { HITS.frame(this.running && !this.doneEmitted); } catch (e) { this._hitsFail(e); }
    }
    this._updateFalls(sdt);
    this.juice.update(dt * this.timeScale * (this.speed > 1 ? 1.3 : 1));
    this._updateElim(dt * this.speed);
    this._updateCamera(dt);
    if (this.W && this.H) this._render();
  }

  _hitsBegin() {
    if (!HITS || this._hitsOn) return this._hitsOn;
    try { HITS.begin(this.n); this._hitsOn = true; } catch (e) { this._hitsFail(e); }
    return this._hitsOn;
  }

  _hitsFail(e) {
    console.warn('[race] hits.js failed, using bounce sfx', e);
    HITS = null; this._hitsOn = false;
  }

  _emit(e) {
    try { this.onEvent(e); } catch (err) { console.error('[race] onEvent error', err); }
  }

  _afterStep() {
    const w = this.world;
    const t = w.t;
    // events
    for (let e = 0; e < w.evCount; e++) {
      const i = w.evId[e];
      const info = this.infos[i];
      if (w.evType[e] === EV_FINISH) {
        if (!this.doneEmitted) {
          this.order.push(info.id);
          this.resolved++;
          const place = this.order.length;
          if (place === 1) this.juice.impact(w.x[i], this.track.finishY, 1.6, '#ffd23f');
          if (place <= 3 || t - this.lastFinishSfx > 0.12) { sfx.play('finish'); this.lastFinishSfx = t; }
          this._emit({ type: 'finish', id: info.id, place });
        }
      } else if (w.evType[e] === EV_FALL) {
        this.vis[i] = 1; this.fallT[i] = 0;
        this.fx[i] = w.x[i]; this.fy[i] = w.y[i]; this.fvx[i] = w.vx[i]; this.fvy[i] = w.vy[i];
        sfx.play('fall');
        if (!this.doneEmitted) {
          this.fallen.push(info.id);
          this.resolved++;
          this._emit({ type: 'fall', id: info.id });
        }
      }
      if (this.destroyed) return;
    }
    w.evCount = 0;

    // impacts -> sparks + collision sounds (hits.js; else a throttled bounce). Silent while waiting on the gate.
    const n = this.n;
    if (!this.running) { for (let i = 0; i < n; i++) w.hit[i] = 0; return; }
    const hs = this._hitsOn ? HITS : null;
    const vl = this.viewLeft, ivw = this._invVisW;
    for (let i = 0; i < n; i++) {
      const h = w.hit[i];
      if (h <= 0) continue;
      w.hit[i] = 0;
      const kind = w.hitKind[i];
      const bumper = kind === HIT_BUMPER;
      const hy = w.hitY[i];
      const onScreen = hy > this.viewTop - 40 && hy < this.viewBottom + 40;
      if (hs) hs.hit(i, kind, h, (w.hitX[i] - vl) * ivw, onScreen, this.hl[i] === 1, kind === HIT_MARBLE ? w.hitOther[i] : -1, w.vx[i] * w.vx[i] + w.vy[i] * w.vy[i]);
      if ((h > 300 || bumper) && t - this.lastImpact[i] > 0.12 && onScreen) {
        this.lastImpact[i] = t;
        let s = h / 800; if (s < 0.25) s = 0.25; else if (s > 1.5) s = 1.5;
        const col = bumper && this.theme && this.theme.bumper ? this.theme.bumper : this.infos[i].color;
        this.juice.impact(w.hitX[i], hy, s, col);
        if (!hs && t - this.lastBounceSfx > (bumper ? 0.05 : 0.08) && (h > 380 || bumper)) {
          this.lastBounceSfx = t;
          sfx.play('bounce');
        }
      }
    }

    // race end
    if (!this.doneEmitted && this.running) {
      if (this.resolved >= n && this.doneAt < 0) this.doneAt = t + DONE_DELAY;
      if ((this.doneAt >= 0 && t >= this.doneAt) || t - this.startT >= TIMEOUT) this._done();
    }
  }

  _done() {
    const w = this.world;
    this.doneEmitted = true;
    const left = [];
    for (let i = 0; i < this.n; i++) if (w.state[i] === ACTIVE) left.push(i);
    left.sort((a, b) => w.y[b] - w.y[a]);
    const unfinished = left.map((i) => { w.freeze(i); return this.infos[i].id; });
    this._unfinished = unfinished;
    this._emit({ type: 'done', order: this.order.slice(), fallen: this.fallen.slice(), unfinished: unfinished.slice() });
  }

  _updateFalls(sdt) {
    if (sdt <= 0) return;
    for (let i = 0; i < this.n; i++) {
      if (this.vis[i] !== 1) continue;
      this.fallT[i] += sdt;
      const damp = Math.exp(-sdt * 4);
      this.fvx[i] *= damp;
      this.fvy[i] = this.fvy[i] * damp + 260 * sdt;
      this.fx[i] += this.fvx[i] * sdt;
      this.fy[i] += this.fvy[i] * sdt;
      if (this.fallT[i] >= FALL_TIME) {
        this.vis[i] = 2;
        this.juice.pop(this.fx[i], this.fy[i], this.infos[i].color);
        sfx.play('pop');
      }
    }
  }

  // ---------- eliminations ----------
  _elimBegin() {
    const e = this._elim;
    const i = e.list[e.k];
    const w = this.world;
    const dist = Math.abs(w.y[i] - this.camY) + Math.abs(w.x[i] - this.camX);
    e.pan = Math.max(0.3, Math.min(0.95, 0.3 + dist / 1800)) * e.fast;
    e.phase = 0; e.t = 0;
  }

  _updateElim(dt) {
    const e = this._elim;
    if (!e) return;
    e.t += dt;
    const i = e.list[e.k];
    const w = this.world;
    if (e.phase === 0 && e.t >= e.pan) {
      const x = w.x[i], y = w.y[i];
      w.remove(i);
      this.vis[i] = 2;
      this.juice.pop(x, y, this.infos[i].color);
      sfx.play('pop');
      e.phase = 1; e.t = 0;
    } else if (e.phase === 1 && e.t >= 0.28 * e.fast) {
      e.k++;
      if (e.k >= e.list.length) {
        this._elim = null;
        e.resolve();
      } else this._elimBegin();
    }
  }

  // ---------- camera ----------
  _targetTimeScale() {
    if (!this.running || this.doneEmitted) return 1;
    return this._slowmo ? 0.4 : this._photo ? 0.6 : 1;
  }

  _updateCamera(dt) {
    if (!this.W) return;
    const w = this.world, tr = this.track, n = this.n;
    const tw = tr.width || WORLD_WIDTH;
    const visH0 = this.H / this.base; // at zoom 1
    let tx = tw / 2, ty = this.camY, tz = 1, k = 3;
    this._slowmo = false; this._photo = false;

    if (this._elim) {
      const i = this._elim.list[this._elim.k];
      tx = w.x[i]; ty = w.y[i]; tz = 1.35; k = 5;
    } else {
      let racing = 0, sumW = 0, sumY = 0, sumX = 0;
      let y1 = -1e9, y2 = -1e9, i1 = -1, i2 = -1, finished = 0, yLast = 1e9;
      for (let i = 0; i < n; i++) {
        const st = w.state[i];
        if (st === FINISHED) { finished++; continue; }
        if (st !== ACTIVE || this.vis[i] !== 0) continue;
        racing++;
        const yy = w.y[i];
        const wt = this.hl[i] ? 4 : 1;
        sumW += wt; sumY += yy * wt; sumX += w.x[i] * wt;
        if (yy < yLast) yLast = yy;
        if (yy > y1) { y2 = y1; i2 = i1; y1 = yy; i1 = i; } else if (yy > y2) { y2 = yy; i2 = i; }
      }
      if (racing === 0) {
        if (finished > 0 && tr.basin) ty = (tr.finishY + tr.basin.y1) / 2;
      } else {
        const mean = sumY / sumW;
        ty = mean + (y1 - mean) * 0.45;
        const ahead = y1 - visH0 * 0.36;
        if (ty < ahead) ty = ahead;
        if (this.hlIdx >= 0 && w.state[this.hlIdx] === ACTIVE && this.vis[this.hlIdx] === 0) {
          const hy = w.y[this.hlIdx], m = visH0 * 0.34;
          if (ty < hy - m) ty = hy - m; else if (ty > hy + m) ty = hy + m;
        }
        if (this.running && !this.doneEmitted) {
          const nearFinish = tr.finishY - y1;
          // photo finish only matters for 1st place or for the last-place battle
          if (racing >= 2 && (finished === 0 || racing <= 3) && nearFinish < 260 && nearFinish > -20 && y1 - y2 < 50) {
            // photo finish
            this._photo = true;
            tz = 1.3; ty = (y1 + y2) / 2; tx = (w.x[i1] + w.x[i2]) / 2;
          } else if (racing <= 3 && (finished > 0 || n <= 3) && y1 - yLast < visH0 * 0.4) {
            // last-place battle (only while they're close together)
            tz = 1.15; ty = sumY / sumW; tx = sumX / sumW;
          }
          if (racing === 2 && nearFinish < 450 && y1 - yLast < 400) {
            // final stretch with just two left: slow-mo
            this._slowmo = true;
            if (tz < 1.22) { tz = 1.22; ty = (y1 + y2) / 2; tx = (w.x[i1] + w.x[i2]) / 2; }
          }
        }
      }
    }

    const a = 1 - Math.exp(-dt * k);
    this.zoom += (tz - this.zoom) * (1 - Math.exp(-dt * 2.5));
    this.camY += (ty - this.camY) * a;
    this.camX += (tx - this.camX) * a;
    this._clampCam();
  }

  // ---------- render ----------
  _render() {
    const ctx = this.ctx, c = this.canvas, w = this.world;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, c.width, c.height);
    const S = this.base * this.zoom * this.dpr;
    const ox = this.dpr * this.W / 2 - this.camX * S, oy = this.dpr * this.H / 2 - this.camY * S;
    const visH = this.H / (this.base * this.zoom);
    this.viewTop = this.camY - visH / 2;
    this.viewBottom = this.camY + visH / 2;
    const visW = this.W / (this.base * this.zoom);
    this.viewLeft = this.camX - visW / 2;
    this._invVisW = 1 / visW;

    ctx.setTransform(S, 0, 0, S, ox, oy);
    try {
      drawTrack(ctx, this.track, this.theme, w.t);
    } catch (err) {
      if (!this._trackErr) { this._trackErr = true; console.error('[race] drawTrack failed', err); }
    }
    ctx.setTransform(S, 0, 0, S, ox, oy);
    ctx.globalAlpha = 1;
    if (this.gate && this.gateAnim <= 1 && this.gate.y > this.viewTop - 80 && this.gate.y < this.viewBottom + 80) this._drawGate(ctx);

    const s = this._s;
    const top = this.viewTop - 60, bot = this.viewBottom + 60;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < this.n; i++) {
        if (this.hl[i] !== pass) continue;
        const v = this.vis[i];
        if (v === 2) continue;
        if (v === 1) {
          const p = Math.min(1, this.fallT[i] / FALL_TIME);
          s.x = this.fx[i]; s.y = this.fy[i]; s.vx = 0; s.vy = 0;
          s.scale = 1 - 0.7 * p; s.alpha = 1 - p * p;
        } else {
          if (w.state[i] === GONE) continue;
          s.x = w.x[i]; s.y = w.y[i]; s.vx = w.vx[i]; s.vy = w.vy[i];
          s.scale = 1; s.alpha = 1;
          if (w.state[i] === FROZEN) { s.vx = 0; s.vy = 0; }
        }
        if (s.y < top || s.y > bot) continue;
        s.r = w.r[i]; s.rot = w.rot[i]; s.highlighted = pass === 1;
        this.juice.drawMarble(ctx, this.infos[i], s);
      }
    }
    ctx.globalAlpha = 1;
    this.juice.drawEffects(ctx);
  }

  // ---------- start gate ----------
  _drawGate(ctx) {
    const g = this.gate;
    const top = g.y - SEG_RADIUS;           // collision surface: marbles rest here
    const p = this.gateAnim < 0 ? 0 : Math.min(1, this.gateAnim);
    // open: the bar splits in the middle and both halves swing down on hinges at the walls
    const mid = (g.x0 + g.x1) / 2;
    const a = p * p * 1.75;                  // ease-in, ~100 degrees
    const alpha = p < 0.6 ? 1 : 1 - (p - 0.6) / 0.4;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(g.x0, top); ctx.rotate(a);
    this._gateHalf(ctx, 0, mid - g.x0 - 2, 0, 1);
    this._bolt(ctx, 12, GATE_BAR / 2);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(g.x1, top); ctx.rotate(-a);
    this._gateHalf(ctx, -(g.x1 - mid - 2), 0, 0, 1);
    this._bolt(ctx, -12, GATE_BAR / 2);
    ctx.restore();
  }

  /** One chunky striped bar from x0 to x1 whose top face is at y. */
  _gateHalf(ctx, x0, x1, y, k) {
    const h = GATE_BAR * k, rad = 7, w = x1 - x0;
    if (w <= 0) return;
    ctx.save();
    // soft drop shadow
    ctx.fillStyle = 'rgba(29,43,83,0.28)';
    this._rrect(ctx, x0 + 2, y + 5, w, h, rad); ctx.fill();
    // body: yellow with diagonal ink stripes
    this._rrect(ctx, x0, y, w, h, rad);
    ctx.fillStyle = GATE_YELLOW; ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = GATE_INK;
    ctx.beginPath();
    const sw = 22;
    for (let x = x0 - h; x < x1 + h; x += sw * 2) {
      ctx.moveTo(x, y + h); ctx.lineTo(x + h, y); ctx.lineTo(x + h + sw, y); ctx.lineTo(x + sw, y + h);
    }
    ctx.fill();
    // glossy top highlight + darker bottom lip
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillRect(x0, y + 2, w, h * 0.2);
    ctx.fillStyle = 'rgba(29,43,83,0.25)';
    ctx.fillRect(x0, y + h * 0.78, w, h * 0.22);
    ctx.restore();
    ctx.lineWidth = 4; ctx.strokeStyle = GATE_INK; ctx.lineJoin = 'round';
    this._rrect(ctx, x0, y, w, h, rad); ctx.stroke();
    ctx.restore();
  }

  _bolt(ctx, x, y) {
    ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = GATE_INK; ctx.stroke();
  }

  _rrect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
}
