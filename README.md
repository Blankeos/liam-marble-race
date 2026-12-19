# Sky Marble Race

A 2D marble elimination race in the sky, designed by Liam. Static web app (plain ES modules, no build step), installable on iPad/iPhone with Add to Home Screen, works offline.

- **Play**: instant race. **Custom race**: solo or 2–8 teams, marble look (colors / emojis / countries / months / US states), where to play (Sky, Space, Candy, Classic), game speed.
- Last place and pit-fallers are eliminated each round until ONE marble wins. DOUBLE / TRIPLE / QUINTUPLE ELIMINATION callouts.
- **Countries Tournament**: 56 flag marbles, heats → semis → Grand Finale → one champion.
- Original Web Audio soundtrack and SFX, generated in code.

## Run locally
```sh
python3 -m http.server 5170   # then open http://localhost:5170
```
`?dev` exposes debug hooks; dev harnesses live in `dev/`. Architecture and module contracts: `CONTRACT.md`.

## Deploy
`./deploy.sh` uploads to Cloudflare Pages (project `liam-marble-race`) on the **personal** wrangler profile.

Credits: Phosphor Icons (MIT), Lilita One and Nunito (SIL OFL).

Flags:
- Country flags: [lipis/flag-icons](https://github.com/lipis/flag-icons) v7.9.0, MIT License, Copyright (c) 2013 Panayiotis Lipiridis. Bundled as SVGs in `flags/world/` (1x1 variant).
- US state flags: public-domain state flags from Wikimedia Commons (via flagcdn.com), rasterized to WebP in `flags/us/`.
