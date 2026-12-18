#!/bin/zsh
# L2: measure layout shifts on the tournament intro at the 4 target sizes.
# usage: dev/L2-intro.sh [url-path]   (server on :5191, AGENT_BROWSER_SESSION=L2)
cd "$(dirname "$0")/.."
export AGENT_BROWSER_SESSION=L2
URL="http://localhost:5191/${1:-dev/E-tournament.html?hold}"
ab() { agent-browser "$@" 2>&1 | grep -v "Chrome 159\|agent-browser install"; }
step() {
  ab eval "__L2.mark()" >/dev/null
  ab click "$1" >/dev/null
  ab wait ${2:-600} >/dev/null
  echo "  -- click $1"
  ab eval "(() => { const r = __L2.since(); return 'raw=' + r.raw + ' cls=' + r.cls + ' n=' + r.n + (r.srcs.length ? ' srcs=' + r.srcs.join(',') : '') + (r.moved.length ? '\n     moved: ' + r.moved.join('\n     moved: ') : ''); })()" | sed 's/^"//; s/"$//; s/\\n/\n/g'
}
for size in "820 1180" "1180 820" "390 844" "844 390"; do
  echo "== $size"
  ab set viewport ${=size} >/dev/null
  ab open "$URL" >/dev/null
  ab wait 2500 >/dev/null
  if [[ "$URL" == *index.html* ]]; then
    ab eval "document.body.innerText.includes('could not load') ? location.reload() : 1" >/dev/null; ab wait 2500 >/dev/null
    ab click "[data-action=tournament]" >/dev/null; ab wait 2500 >/dev/null
  fi
  ab eval "document.querySelector('.tny-intro') ? 1 : location.reload()" >/dev/null
  ab wait 1500 >/dev/null
  ab eval "document.querySelector('.tny-swap') ? 'new code' : 'OLD CODE (cache)'"
  ab eval "$(cat dev/L2-measure.js)" >/dev/null
  ab eval "(() => { const t = __L2.total(); return 'load: raw=' + t.raw + ' n=' + t.n; })()"
  step ".tny-field-btn:nth-child(2)" 1500
  step ".tny-flagcell:nth-child(3)"
  step ".tny-flagcell:nth-child(41)"
  step ".tny-flagcell:nth-child(41)"
  step ".tny-field-btn:nth-child(1)" 1200
  step ".tny-flagcell:nth-child(50)"
  step ".tny-flagcell:nth-child(9)"
  ab eval "(() => { const t = __L2.total(), o = __L2.overflow(); return 'TOTAL raw=' + t.raw + ' n=' + t.n + ' | scrollW=' + o.sw + '/' + o.iw + ' offscreen=' + o.nBad + ' ' + o.bad.join(';'); })()"
done
