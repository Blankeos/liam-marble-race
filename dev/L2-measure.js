// L2 dev helper: layout-shift + element-movement probe for the tournament screens.
// Paste into the page (agent-browser eval "$(cat dev/L2-measure.js)"), then use window.__L2.
(() => {
  if (window.__L2) return 'already';
  const L = { entries: [] };
  try {
    new PerformanceObserver((list) => { for (const e of list.getEntries()) L.entries.push(e); })
      .observe({ type: 'layout-shift', buffered: true });
  } catch (e) { L.err = String(e); }
  const SEL = ['.tny-intro-head', '.tny-trophy', '.tny-field', '.tny-field-btn', '.tny-title', '.tny-tag', '.tny-format', '.tny-pick-lbl',
    '.tny-intro-body', '.tny-intro-grid', '.tny-bottom', '.tny-go', '.tny-exit'];
  // layout box (ignores CSS transforms/animations like the bobbing trophy and the pulsing START)
  const box = (el) => {
    let x = 0, y = 0, e = el;
    while (e) { x += e.offsetLeft; y += e.offsetTop; e = e.offsetParent; }
    return [x, y, el.offsetWidth, el.offsetHeight];
  };
  L.box = box;
  L.rects = () => {
    const out = {};
    for (const s of SEL) {
      document.querySelectorAll(s).forEach((el, i) => {
        out[s + '#' + i] = box(el);
      });
    }
    // first 6 grid cells (the cells themselves are new after a field switch; compare their slots)
    document.querySelectorAll('.tny-flagcell').forEach((el, i) => {
      if (i > 5 && i !== 20) return;
      out['cell#' + i] = box(el);
    });
    return out;
  };
  L.diff = (a, b, skip = []) => {
    const moved = [];
    for (const k in a) {
      if (!b[k] || skip.some((s) => k.startsWith(s))) continue;
      const d = Math.max(...a[k].map((v, i) => Math.abs(v - b[k][i])));
      if (d > 1) moved.push(k + ' Δ' + d.toFixed(1) + ' ' + JSON.stringify(a[k]) + '→' + JSON.stringify(b[k]));
    }
    return moved;
  };
  L.mark = () => { L.t0 = performance.now(); L.before = L.rects(); };
  L.since = () => {
    const es = L.entries.filter((e) => e.startTime >= L.t0);
    const raw = es.reduce((s, e) => s + e.value, 0);
    const cls = es.filter((e) => !e.hadRecentInput).reduce((s, e) => s + e.value, 0);
    const srcs = [];
    for (const e of es) for (const s of e.sources || []) {
      const n = s.node; srcs.push((n && n.className ? (n.className.baseVal ?? n.className) : (n && n.nodeName)) + ' ' + Math.round(e.value * 1e4) / 1e4);
    }
    return { raw: +raw.toFixed(4), cls: +cls.toFixed(4), n: es.length, srcs: srcs.slice(0, 8), moved: L.diff(L.before, L.rects()) };
  };
  L.total = () => {
    const raw = L.entries.reduce((s, e) => s + e.value, 0);
    return { raw: +raw.toFixed(4), cls: +L.entries.filter((e) => !e.hadRecentInput).reduce((s, e) => s + e.value, 0).toFixed(4), n: L.entries.length };
  };
  L.overflow = () => {
    const de = document.documentElement;
    const bad = [];
    // any visible element whose text is cut off or that pokes past the viewport
    document.querySelectorAll('.tny *').forEach((el) => {
      const r = el.getBoundingClientRect();
      if (!r.width || getComputedStyle(el).visibility === 'hidden') return;
      if (r.right > innerWidth + 1 || r.left < -1) {
        if (el.closest('.tny-rays')) return;
        bad.push('offscreen ' + (el.className.baseVal ?? el.className) + ' ' + Math.round(r.left) + '..' + Math.round(r.right));
      }
    });
    return { sw: de.scrollWidth, iw: innerWidth, bodySW: document.body.scrollWidth, bad: bad.slice(0, 10), nBad: bad.length };
  };
  window.__L2 = L;
  return 'installed ' + (L.err || '');
})();
