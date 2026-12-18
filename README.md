# Sky Marble Race

A 2D marble elimination race in the sky, designed by Liam. Static web app (plain ES modules, no build step), installable on iPad/iPhone with Add to Home Screen, works offline.

- **Play**: instant race. **Custom race**: solo or 2–8 teams, marble look (colors / emojis / countries), where to play (Sky, Space, Candy, Classic), game speed.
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
