#!/usr/bin/env bash
# Deploy to Carlo's PERSONAL Cloudflare account (Pages, direct upload). Never a Bilby account.
set -euo pipefail
cd "$(dirname "$0")"
rm -rf dist && mkdir dist
rsync -a --exclude dev --exclude dist --exclude '.*' --exclude CONTRACT.md --exclude README.md --exclude deploy.sh --exclude icons/icon.svg ./ dist/
WRANGLER_HIDE_BANNER=true npx -y wrangler@latest pages deploy dist --project-name liam-marble-race --branch main --profile personal
