#!/bin/zsh
# L2: screenshots of every tournament screen with worst-case names at the 4 target sizes,
# plus a horizontal-overflow check on each. usage: dev/L2-shots.sh before|after [sizes...]
cd "$(dirname "$0")/.."
export AGENT_BROWSER_SESSION=L2
TAG=${1:-after}; shift
if (( $# )); then SIZES=("$@"); else SIZES=("820x1180:ipad-p" "1180x820:ipad-l" "390x844:iphone-p" "844x390:iphone-l"); fi
BASE="http://localhost:5191/dev/L2-tournament.html"
OUT="$PWD/dev/shots"
ab() { agent-browser "$@" 2>&1 | grep -v "Chrome 159\|agent-browser install"; }
waitfor() { # selector, max seconds
  for i in $(seq 1 $(( ${2:-60} * 2 ))); do
    [[ "$(ab eval "!!document.querySelector('$1')")" == "true" ]] && return 0
    sleep 0.5
  done; echo "  !! timeout waiting for $1"; return 1
}
check() { # name
  ab eval "(() => { const de = document.documentElement; const bad = []; document.querySelectorAll('.tny *').forEach((el) => { if (el.closest('.tny-rays')) return; const r = el.getBoundingClientRect(); if (r.width && (r.right > innerWidth + 1 || r.left < -1)) bad.push((el.className.baseVal ?? el.className) + '@' + Math.round(r.left) + '..' + Math.round(r.right)); }); const cut = []; document.querySelectorAll('.tny-fit').forEach((el) => { if (el.offsetParent && el.scrollWidth > el.clientWidth + 1) cut.push(el.textContent); }); return '$1: scrollW ' + de.scrollWidth + '/' + innerWidth + ' offscreen=' + bad.length + (bad.length ? ' [' + bad.slice(0, 4).join(' ') + ']' : '') + ' clipped-names=' + cut.length + (cut.length ? ' [' + cut.slice(0, 4).join('|') + ']' : ''); })()"
}
shot() { ab screenshot "$OUT/L2-$TAG-$1-$NM.png" >/dev/null; check "$1"; }
open_() { ab open "$BASE?$1" >/dev/null; waitfor ".tny-intro" 15 || { ab reload >/dev/null; waitfor ".tny-intro" 15; }; sleep 0.8; }
for S in $SIZES; do
  VP=${S%%:*}; NM=${S##*:}; W=${VP%%x*}; H=${VP##*x}
  echo "== $NM $W x $H"
  ab set viewport $W $H >/dev/null
  # 1. intro: countries with long names, cheering for one
  open_ "hold&long"
  ab eval "document.querySelector('.tny-flagcell').click()" >/dev/null; sleep 0.6
  shot intro-countries
  # 2. intro: US States, cheering for South Carolina, scrolled to the end of the grid
  ab click ".tny-field-btn:nth-child(2)" >/dev/null; sleep 1.2
  ab eval "[...document.querySelectorAll('.tny-flagcell')].find((c) => c.getAttribute('aria-label') === 'South Carolina').click()" >/dev/null; sleep 0.6
  shot intro-states
  # 3. bracket (states, heat 1) → race leaderboard → heat results
  ab eval "(() => { const c=[...document.querySelectorAll('.tny-flagcell')]; c[0].click(); })()" >/dev/null
  ab eval "document.querySelector('.tny-intro .tny-go').click()" >/dev/null
  waitfor ".tny-bracket" 10 && sleep 0.8 && shot bracket-states
  # 4. countries: bracket → race → results (fast)
  ab open "$BASE?hold&long&fast" >/dev/null; waitfor ".tny-intro" 15 || { ab reload >/dev/null; waitfor ".tny-intro" 15; }; sleep 0.5
  ab eval "document.querySelector('.tny-flagcell').click(); document.querySelector('.tny-intro .tny-go').click()" >/dev/null
  waitfor ".tny-bracket" 10 && sleep 0.8 && shot bracket-heat1
  ab eval "document.querySelector('.tny-bracket .tny-go').click()" >/dev/null
  waitfor ".tny-race" 10 && sleep 6 && shot race
  waitfor ".tny-resscr" 120 && sleep 1.2 && shot results
  # 5. bracket before the finale + finale intro
  open_ "hold&long&fast&skip=finale"
  ab eval "document.querySelector('.tny-intro .tny-go').click()" >/dev/null
  waitfor ".tny-bracket" 10 && sleep 0.8 && shot bracket-final
  ab eval "document.querySelector('.tny-bracket .tny-go').click()" >/dev/null
  waitfor ".tny-finintro" 10 && sleep 1.5 && shot finale-intro
  ab eval "document.querySelector('.tny-finintro .tny-go').click()" >/dev/null
  waitfor ".tny-finround" 120 && sleep 1.5 && shot finale-round
  # 6. champion (long name)
  open_ "hold&long&skip=champion"
  ab eval "document.querySelector('.tny-intro .tny-go').click()" >/dev/null
  waitfor ".tny-champ" 10 && sleep 2.5 && shot champion
done
