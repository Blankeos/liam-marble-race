#!/bin/zsh
# OG: draw the link preview picture (dev/OG-art.html) into icons/og-1.jpg, 1200x630.
# Chat apps keep old pictures by URL: when the art changes, raise the number here and in index.html.
set -e
cd "$(dirname "$0")/.."
OUT=icons/og-1.jpg
export AGENT_BROWSER_SESSION=OG
PORT=5196
python3 -m http.server $PORT >/dev/null 2>&1 & SERVER=$!
TMP=$(mktemp -d)
trap 'kill $SERVER; agent-browser close >/dev/null 2>&1; rm -r "$TMP"' EXIT
sleep 1
agent-browser set viewport 1200 630 >/dev/null
agent-browser open "http://localhost:$PORT/dev/OG-art.html" >/dev/null
agent-browser wait "body[data-ready]" >/dev/null
agent-browser screenshot "$TMP/og.png" >/dev/null
sips -s format jpeg -s formatOptions 88 "$TMP/og.png" --out "$OUT" >/dev/null
sips -g pixelWidth -g pixelHeight "$OUT"
stat -f '%z bytes' "$OUT"
