// L1: layout-shift harness for the Custom race setup and Get ready screens.
// Load inside index.html?dev (agent-browser eval):
//   await import('/dev/L1-cls.js'); L1.run('setup')   // or 'ready-teams', 'ready-solo', 'ready-many', 'all'
//   then poll L1.result (JSON-able): per click the CLS sum (PerformanceObserver 'layout-shift', buffered)
//   and every tracked element whose rect moved/resized > 1px or appeared/disappeared.
// Clicks are synthetic (el.click()), so the browser does NOT mark them as recent input: every shift counts.
// Also: L1.seedTracks(n) saves n custom tracks (js/custom.js) so the My tracks row shows; L1.overflow()
// lists elements that spill out of their box plus the page's horizontal overflow.

const TRACK = [
  '.screen-title', '.hint', '.setup-row', '.row-label', '.seg', '.opt', '.stepper', '.step-btn', '.step-mid',
  '.step-split', '.step-dots', '.step-big', '.row-note', '.players', '.player-btn', '.name-row', '.name-input',
  '.team-cards', '.team-card', '.team-name', '.free-tag', '.chip', '.chip-grid', '.bottom-bar .btn', '.panel',
].join(',');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
const settle = async (ms = 650) => { await wait(ms); await frames(); };

let shifts = [];
const po = new PerformanceObserver((list) => { for (const e of list.getEntries()) shifts.push(e); });
try { po.observe({ type: 'layout-shift', buffered: true }); } catch (e) { console.warn('no layout-shift support', e); }
const takeShifts = () => { const out = shifts.concat(po.takeRecords()); shifts = []; return out; };

function keyOf(el, root) {
  const parts = [];
  for (let n = el; n && n !== root; n = n.parentElement) {
    const i = n.parentElement ? [...n.parentElement.children].indexOf(n) : 0;
    const cls = (n.className && typeof n.className === 'string' ? n.className.split(' ')[0] : '');
    parts.unshift(n.tagName.toLowerCase() + (cls ? '.' + cls : '') + ':' + i);
  }
  return parts.join('>');
}
function labelOf(el) {
  const t = (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim();
  const cn = typeof el.className === 'string' ? el.className : '';
  return (cn.split(' ')[0] || el.tagName.toLowerCase()) + (t ? ' "' + t.slice(0, 28) + '"' : '');
}
function snap(root) {
  const m = new Map();
  for (const el of root.querySelectorAll(TRACK)) {
    const r = el.getBoundingClientRect();
    if (r.width < 1 && r.height < 1) continue;   // hidden
    // skip elements that never stop moving on purpose (the pulsing PLAY! button)
    if (el.getAnimations().some((a) => a.effect && a.effect.getComputedTiming().iterations === Infinity)) continue;
    m.set(keyOf(el, root), { el, x: r.x, y: r.y, w: r.width, h: r.height });
  }
  return m;
}
function diff(a, b, clicked) {
  const moved = [];
  for (const [k, ra] of a) {
    const rb = b.get(k);
    if (!rb) { moved.push({ what: labelOf(ra.el), gone: true }); continue; }
    const d = { dx: rb.x - ra.x, dy: rb.y - ra.y, dw: rb.w - ra.w, dh: rb.h - ra.h };
    if (Object.values(d).some((v) => Math.abs(v) > 1)) {
      const self = clicked && (rb.el === clicked || ra.el === clicked || rb.el.contains(clicked) || clicked.contains(rb.el));
      moved.push({ what: labelOf(rb.el), self: !!self, ...Object.fromEntries(Object.entries(d).map(([q, v]) => [q, Math.round(v)])) });
    }
  }
  for (const [k, rb] of b) if (!a.has(k)) moved.push({ what: labelOf(rb.el), appeared: true });
  return moved;
}

async function act(root, name, fn) {
  await settle(120);
  takeShifts();
  const before = snap(root);
  const clicked = fn();
  if (clicked === false) return null;
  await settle();
  const after = snap(root);
  const entries = takeShifts();
  const cls = entries.reduce((s, e) => s + e.value, 0);
  const moved = diff(before, after, clicked instanceof Element ? clicked : null);
  const sources = [];
  for (const e of entries) for (const src of e.sources || []) if (src.node && src.node.nodeType === 1) sources.push(labelOf(src.node));
  return { name, cls: Math.round(cls * 10000) / 10000, moved, sources: [...new Set(sources)].slice(0, 6) };
}

const scr = (id) => document.getElementById('screen-' + id);
function clickVal(root, val) {
  const b = [...root.querySelectorAll('[data-val]')].find((x) => x.dataset.val === String(val) && x.offsetParent);
  if (!b || b.disabled) return false;
  b.click();
  return b;
}
function clickSel(root, sel, i = 0) {
  const b = root.querySelectorAll(sel)[i];
  if (!b || b.disabled) return false;
  b.click();
  return b;
}

async function setupSeq() {
  const root = scr('setup');
  const out = [];
  const step = async (name, fn) => { const r = await act(root, name, fn); if (r) out.push(r); };
  const v = (val) => () => clickVal(root, val);
  const plus = () => clickSel(root, '.step-btn[aria-label="More teams"]');
  const minus = () => clickSel(root, '.step-btn[aria-label="Fewer teams"]');
  // known start state
  clickVal(root, 'solo'); clickVal(root, 'flags'); clickVal(root, 'sky'); clickVal(root, 20);
  await settle();
  for (const n of [6, 10, 15, 40, 20]) await step('count ' + n, v(n));
  for (const l of ['colors', 'emojis', 'months', 'states', 'flags']) await step('solo look ' + l, v(l));
  const themes = [...root.querySelectorAll('[data-val]')].map((b) => b.dataset.val).filter((x) => ['space', 'candy', 'algodoo'].includes(x) || x.startsWith('custom:')).slice(0, 6);
  for (const t of themes) await step('theme ' + t, v(t));
  await step('theme sky', v('sky'));
  await step('mode teams', v('teams'));
  for (let i = 0; i < 6; i++) await step('teams +', plus);
  for (let i = 0; i < 6; i++) await step('teams -', minus);
  await step('teams look months', v('months'));
  await step('teams +', plus); await step('teams +', plus); await step('teams -', minus);
  await step('teams look states', v('states'));
  await step('teams +', plus); await step('teams +', plus); await step('teams -', minus); await step('teams -', minus); await step('teams -', minus);
  await step('teams look colors', v('colors'));
  await step('teams look flags', v('flags'));
  await step('mode solo', v('solo'));
  await step('solo look months', v('months'));
  await step('mode teams (months)', v('teams'));
  await step('mode solo (months)', v('solo'));
  await step('solo look states', v('states'));
  await step('mode teams (states)', v('teams'));
  await step('mode solo (states)', v('solo'));
  await step('solo look flags', v('flags'));
  return out;
}

/** Sets the setup screen to a config by clicking, then presses Next and waits for Get ready. */
async function toReady(conf) {
  const root = scr('setup');
  if (!root.classList.contains('active')) { window.__smr.goSetup(); await settle(700); }
  clickVal(root, conf.mode);
  clickVal(root, conf.look);
  await settle(100);
  if (conf.mode === 'teams' && conf.teams) {
    for (let i = 0; i < 12; i++) clickSel(root, '.step-btn[aria-label="Fewer teams"]');
    for (let i = 0; i < 12; i++) {
      const n = Number((root.querySelector('.stepper .step-num') || {}).textContent);
      if (n >= conf.teams) break;
      clickSel(root, '.step-btn[aria-label="More teams"]');
    }
  }
  if (conf.mode === 'solo' && conf.count) clickVal(root, conf.count);
  await settle(100);
  root.querySelector('[data-action="next"]').click();
  for (let i = 0; i < 40 && !scr('ready').classList.contains('active'); i++) await wait(100);
  await settle(800);
}

function typeName(text) {
  const inp = scr('ready').querySelector('.name-input');
  inp.value = text;
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  return inp;
}

async function readyTeamsSeq(teams = 4, look = 'flags') {
  await toReady({ mode: 'teams', look, teams });
  const root = scr('ready');
  const out = [];
  const step = async (name, fn) => { const r = await act(root, name, fn); if (r) out.push(r); };
  const player = (i) => () => clickSel(root, '.player-btn', i);
  const card = (i) => () => clickSel(root, '.team-card', i);
  await step('player 2', player(1));
  await step('player 3', player(2));
  await step('player 1', player(0));
  await step('claim card 1', card(0));
  await step('claim card 2', card(1));
  await step('name "Maximilian the Great"', () => typeName('Maximilian the Great'));
  await step('claim card 3', card(2));
  await step('player 3', player(2));
  await step('name "Bo"', () => typeName('Bo'));
  await step('steal card 1', card(0));
  await step('unclaim card 1', card(0));
  await step('player 1', player(0));
  await step('name ""', () => typeName(''));
  return { teams, look, steps: out };
}

async function readySoloSeq(look = 'flags', count = 20) {
  await toReady({ mode: 'solo', look, count });
  const root = scr('ready');
  const out = [];
  const step = async (name, fn) => { const r = await act(root, name, fn); if (r) out.push(r); };
  const chip = (i) => () => clickSel(root, '.chip', i);
  await step('cheer chip 1', chip(0));
  await step('cheer chip 6', chip(5));
  await step('uncheer chip 6', chip(5));
  await step('cheer chip 3', chip(2));
  return { look, steps: out };
}

function summarize(steps) {
  let cls = 0, worst = 0, movedClicks = 0, movedEls = 0, selfResize = 0;
  const bad = [];
  for (const s of steps) {
    cls += s.cls;
    const unrelated = s.moved.filter((m) => !m.self);
    selfResize += s.moved.filter((m) => m.self).length;
    if (unrelated.length) { movedClicks++; movedEls += unrelated.length; bad.push({ step: s.name, cls: s.cls, n: unrelated.length, sample: unrelated.slice(0, 4) }); }
    for (const m of unrelated) worst = Math.max(worst, Math.abs(m.dx || 0), Math.abs(m.dy || 0), Math.abs(m.dw || 0), Math.abs(m.dh || 0), m.gone || m.appeared ? 999 : 0);
  }
  const clsSteps = steps.filter((s) => s.cls > 0).map((s) => s.name + ' ' + s.cls + ' [' + s.sources.join(' | ') + ']');
  return { names: steps.map((s) => s.name), clsSteps, clicks: steps.length, cls: Math.round(cls * 10000) / 10000, clicksWithMoves: movedClicks, movedElements: movedEls, selfResized: selfResize, worstPx: worst, bad };
}

async function run(which = 'all') {
  const res = { size: innerWidth + 'x' + innerHeight };
  window.L1.result = null;
  try {
    if (which === 'all' || which === 'setup') {
      window.__smr.goSetup();
      await settle(800);
      const steps = await setupSeq();
      res.setup = summarize(steps);
    }
    if (which === 'all' || which === 'ready-teams') {
      const r = await readyTeamsSeq(4, 'flags');
      res.readyTeams4 = summarize(r.steps);
      window.__smr.goSetup(); await settle(700);
    }
    if (which === 'all' || which === 'ready-many') {
      const r = await readyTeamsSeq(8, 'colors');
      res.readyTeams8 = summarize(r.steps);
      window.__smr.goSetup(); await settle(700);
    }
    if (which === 'all' || which === 'ready-solo') {
      const r = await readySoloSeq('states');
      res.readySolo = summarize(r.steps);
      window.__smr.goSetup(); await settle(700);
    }
  } catch (e) {
    res.error = String(e && e.stack || e);
  }
  window.L1.result = res;
  return res;
}

/** Elements whose content spills out of their own box, or out of the viewport, on the current screen. */
function overflow(rootSel = '.screen.active') {
  const root = document.querySelector(rootSel) || document.body;
  const vw = innerWidth;
  const out = [];
  const els = root.querySelectorAll('*');
  for (const el of els) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    const label = labelOf(el);
    // spills horizontally out of its own box (text too long for a nowrap button, etc.)
    if (el.closest('.marble')) continue;   // marble canvases bleed on purpose (glow padding)
    if (el.scrollWidth > el.clientWidth + 1 && cs.overflowX === 'visible' && el.children.length < 6 && el.clientWidth > 0 && !el.matches('.seg-tracks, .setup-row.row-wide')) {
      out.push({ el: label, kind: 'content wider than box', by: el.scrollWidth - el.clientWidth });
    }
    // sticks out of a clipping-free parent button/card/pill
    const box = el.parentElement && el.parentElement.closest('.opt, .chip, .player-btn, .team-card, .pill, .count-card, .stepper, .panel');
    if (box && box !== el) {
      const br = box.getBoundingClientRect();
      if (r.left < br.left - 2 || r.right > br.right + 2) out.push({ el: label, kind: 'sticks out of ' + labelOf(box).slice(0, 30), by: Math.round(Math.max(br.left - r.left, r.right - br.right)) });
    }
    // sticks out of the viewport (not inside a horizontal scroller)
    const scroller = el.closest('.seg-tracks');
    if (!scroller && (r.right > vw + 1 || r.left < -1)) out.push({ el: label, kind: 'outside viewport', left: Math.round(r.left), right: Math.round(r.right) });
  }
  return {
    size: innerWidth + 'x' + innerHeight,
    pageScrollW: document.documentElement.scrollWidth,
    innerWidth: vw,
    pageOk: document.documentElement.scrollWidth <= vw,
    items: out.slice(0, 40),
    count: out.length,
  };
}

async function seedTracks(n = 10) {
  const c = await import('/js/custom.js');
  const names = ['Peg Party', 'Super Duper Mega Loop Track', 'Zig Zag', 'Spinner Storm', 'Danger Holes', 'Liam\'s Crazy Course of Doom', 'Bumper Bash', 'Funnel Fun', 'Holey Moley', 'The Very Long Track Name Number Ten'];
  const ids = (c.TEMPLATES || []).map((t) => t.id);
  const have = c.listCustom().length;
  for (let i = have; i < n; i++) {
    const d = c.newDoc(ids.length ? ids[i % ids.length] : undefined);
    d.name = names[i % names.length];
    c.saveCustom(d);
  }
  return c.listCustom().map((d) => d.id);
}

window.L1 = { run, overflow, seedTracks, toReady, settle, result: null, snap, diff };
export default window.L1;
