# Sky Marble Race — build contract

A 2D marble elimination race for a kid (Liam), played in Safari on an **iPad** (also iPhone). It must be **FLASHY** and **smooth** (60fps on an iPad with 40 marbles).
Static site: plain ES modules, **no build step, no npm, no CDN, no external fonts or assets** (it must work offline as a PWA). Every file listed below has ONE owner. Only edit your own files. If you need something from another module, code against this contract, and if the contract is missing something, add a small, clearly marked fallback inside YOUR file and mention it in your final report.

Serve locally with `python3 -m http.server <port>` from the project root (`~/Desktop/Projects/liam-marble-race`). Ports: integrator 5170, A 5171, B 5172, C 5173, D 5174.

## Game rules (from Liam — follow exactly)
- Sky background on EVERY screen.
- Start screen: animated title, **Play** (instant start with `DEFAULT_CONFIG`) and **Make your own** (setup).
- Setup: mode **Solo** / **Teams** (2 or 3 teams), solo marble count, marble look (🎨 colors / 😀 emojis / 🌍 country flags), **where to play** (theme: Sky / Space / Candy). There is NO game-speed setting: one way to play.
  - Teams: 2 teams → 40 marbles (20 each), 3 teams → 39 marbles (13 each).
  - There is NO elimination cap and NO "most marbles wins". The game **always ends with exactly ONE winning marble**.
- Get ready: optional. Solo: tap a marble to cheer for. Teams: local head-to-head, up to **3 players** each claim a different team (tap "Player 1/2/3", then tap a team; optional name entry, default "Player 1" etc.; big badge on each claimed team). A big **Play** button always skips straight to the race.
- Each round is a race down a vertical obstacle course. A NEW layout every round (never the same as the previous round).
  - Marbles that fall into a **pit** (gap in the course) are eliminated.
  - The marble that finishes **LAST** is eliminated.
  - That's ALL: no quota, no topping-up. Callout counts are the real eliminations that round.
  - Games don't drag because the TRACKS scale danger with how many marbles are alive (`tracks.js` `pitBudget(alive)` / `DANGER`): many marbles → more and wider pits spread over several rows; few → fewer and smaller; 2–3 left → no pits (clean 1v1). Pits "fill up": after `track.pitCap` falls in one race they close (physics `world.pitsClosed`, green lids drawn) so one clump can't wipe the field. A few "wild" rounds allow a bigger cap, so a MEGA can still happen rarely. Custom courses get the same fill-up cap on Liam's holes. Tuned with `node dev/R-games.mjs`: 40 marbles ≈ 10–14 rounds (avg ~12), MEGA ≈ 0.6 per game.
  - Never eliminate everyone: at least one survives (if all fell, the one that fell last survives).
  - Callout by count of eliminated marbles: 1 "ELIMINATED!", 2 "DOUBLE ELIMINATION!", 3 "TRIPLE ELIMINATION!", 4 "QUADRUPLE ELIMINATION!", 5 "QUINTUPLE ELIMINATION!", 6+ "MEGA ELIMINATION! ×N". The bigger the number, the bigger the show.
- Between rounds: who got eliminated + standings (marbles left; per team in teams mode, with player names next to claimed teams).
- End: last marble standing wins. Winner screen shows that ONE marble big; in teams mode, its team underneath, and if a player claimed it: "LIAM'S TEAM WINS!". Spotlight rays, trophy, confetti rain, fanfare. Play again / Exit.
- Exit button always visible during a race. 2× fast-forward button and a mute toggle too.

## Files and owners
| File | Owner | What |
|---|---|---|
| `js/config.js` | integrator | defaults, enums, constants (already written — read it) |
| `index.html`, `css/style.css`, `js/main.js`, `js/ui.js` | **B (screens)** | DOM, screens, flow, HUD, round results, winner screen |
| `js/physics.js`, `js/race.js`, `js/game.js` | **A (race)** | 2D physics, race sim + canvas render + camera, pure round rules |
| `js/tracks.js`, `js/looks.js` | **C (tracks)** | track generation, track drawing, themes, marble identities |
| `js/fx.js`, `js/sky.js`, `js/juice.js` | **D (juice)** | overlay callouts/confetti/shake/flash, sound, sky, marble rendering + particles |
| `manifest.webmanifest`, `sw.js`, `icons/*` | integrator | PWA |
| `dev/<owner>-*.html` | each owner | standalone harness page(s) to try your piece in isolation |

## DOM (B builds it; others rely on these ids)
```
<canvas id="sky">        fixed, full screen, z-index 0   — sky.js draws here
<div id="app">           z-index 1, holds .screen sections (#screen-start, #screen-setup, #screen-ready, #screen-race, #screen-round, #screen-winner)
  #screen-race contains <canvas id="race"> filling the screen (transparent background so the sky shows) + HUD
<div id="fx">            fixed, full screen, z-index 10, pointer-events:none — fx.js draws overlays here
```
Use `100dvh`, `env(safe-area-inset-*)`, `touch-action: manipulation`, no hover-only UI. Works in portrait and landscape.

## Shared data types
```js
// MarbleInfo — identity of a marble (looks.js makes these)
{ id: number /*0..n-1*/, name: string /*"Japan", "Rocket", "Red 7"*/, color: '#rrggbb', label: string /*'' for plain colors, else ONE emoji or flag emoji*/, team: number|null }

// TeamInfo
{ index: number, name: string /*"Red Team"*/, color: '#rrggbb', label: string /*emoji/flag or ''*/ }

// Player (teams mode, from Get ready)
{ slot: 1|2|3, name: string, team: number }

// Highlight — who the viewer cares about
{ marbleId: number|null, teams: number[] /* claimed team indices */ }
```

## js/looks.js (C)
```js
export function makeMarbles(cfg): MarbleInfo[]   // length = marbleCountFor(cfg)
export function teamInfo(cfg): TeamInfo[]        // [] in solo
```
Teams: each team has ONE strong color; every marble of a team shares the team color and the team label (team flag / team emoji / '' for colors), named e.g. "Red 7". Solo: every marble unique (distinct colors; distinct emojis; distinct country flags with country names). Colors must look good glossy and be distinguishable.

## js/tracks.js (C)
```js
export const THEMES: { sky: Theme, space: Theme, candy: Theme }
// Theme: { id, name, emoji, wall, wallEdge, peg, bumper, spinner, pit, finish, accent, skyMood /*'day'|'night'|'candy' for sky.js*/ }

export function generateTrack({ seed, round, themeId, aliveCount, prevSignature }): Track
export function drawTrack(ctx, track, theme, t)   // world coordinates (caller already applied camera transform); t = sim time (s)
```
```js
Track = {
  width: 1000, height: number,                 // world units, y grows DOWN
  spawn: { x0, x1, y0, y1 },                    // rectangle where marbles start (above all obstacles)
  finishY: number,                              // marble is finished when its center y > finishY
  basin: { x0, x1, y0, y1 },                    // collection area under the finish line (walls included in segments) where finished marbles pile up
  segments: [{ x1, y1, x2, y2, kind: 'wall'|'ramp'|'funnel' }],  // static capsules, half-thickness SEG_RADIUS
  pegs:     [{ x, y, r, kind: 'peg'|'bumper', hitT: -1 }],        // static circles; bumpers kick harder; physics sets hitT = sim time on hit (for flash/squash)
  spinners: [{ x, y, len, speed /*rad/s*/, angle0 }],              // bar through its center; angle(t) = angle0 + speed*t; half-thickness SPINNER_RADIUS
  pits:     [{ x, y, w, h }],                   // rects; a marble whose CENTER enters a pit is eliminated (falls out)
  signature: string,                            // layout fingerprint, must differ from prevSignature
}
```
- Course is a tall vertical side view, walls on both sides, roughly 3000–5000 units tall, a race lasting ~15–30 s at 1×.
- Mix obstacle "sections" randomly (peg fields, zig-zag ramps, funnels, spinner rows, bumper clusters, split paths with pits beside them, …). Seeded random so a seed reproduces the layout.
- Pits must be avoidable but hungry, scaled by `pitBudget(aliveCount)` (more pits when there are many marbles, none when 2–3 are left), with `pitCap` closing them after a few falls. A track must NEVER trap marbles forever (no flat ledges/cups marbles can rest in); everything slopes.
- The final 2 marbles still need a real race.
- `drawTrack`: bright, chunky obstacles with dark outlines, glossy highlights, spinners visibly spinning, bumpers that flash and squash briefly when `t - hitT < 0.25`, pits drawn as holes into the clouds below, checkered finish line. Cache static parts (e.g. pre-render static geometry to offscreen canvases in chunks) so it stays fast.

## js/physics.js, js/race.js, js/game.js (A)
```js
// race.js
export class Race {
  constructor({ canvas, track, theme, marbles /*MarbleInfo[] alive this round*/, highlight /*Highlight*/, onEvent })
  // Renders the starting scene immediately (marbles in spawn) so a countdown can play over it.
  start()                 // begin simulation
  setSpeed(mult)          // 1 or 2
  eliminate(ids): Promise // after 'done': camera goes to those marbles, they POP (juice.pop) one by one; resolves when finished
  destroy()               // stop loop, remove listeners
}
// onEvent(e):
//   { type: 'finish', id, place }      place is 1-based
//   { type: 'fall', id }                fell into a pit (race plays pop/fall effect + sfx)
//   { type: 'done', order: [ids by finish], fallen: [ids in fall order], unfinished: [ids, most progress first] }
```
- Hand-rolled 2D physics in `physics.js`: circles vs circles, capsules (segments), static circles, rotating spinner bars (with surface velocity), gravity, restitution, friction/rolling, fixed timestep with substeps, spatial hash for 40 marbles. Marbles must never tunnel through walls. Detect stuck marbles (nudge them) and end the race after a timeout (~60 s sim time) using progress for the ranking.
- Camera: fits the course width to the screen (in landscape, show a centered column with a bit of zoom), smoothly follows the pack, biases toward the highlighted marble/teams, slight zoom on dramatic moments (photo finish, last-place battle), and **slow-motion** for the final stretch when only 2 marbles are racing.
- Uses `juice.js` to draw marbles, trails, particles; calls `juice.impact` on hard hits, `juice.pop` on falls; `sfx.play('bounce'|'fall'|'finish')` throttled.
- Highlighted marble/teams get a glow (juice handles the drawing; race passes `highlighted: true`).
```js
// game.js — pure, no DOM
export function newGame(cfg, marbles /*MarbleInfo[]*/, players /*Player[]*/): GameState
// GameState = { cfg, marbles, players, alive: number[] /*ids*/, round: number /*0 before the first*/, history: [{ round, eliminated: number[] }] }
export function resolveRound(state, doneEvent): { eliminated: number[], fallen: number[], last: number[], survivors: number[], winnerId: number|null }
// mutates state (alive, round, history). Rules exactly as in "Game rules" above.
export function teamCounts(state): number[]   // alive marbles per team
```

## js/juice.js, js/fx.js, js/sky.js (D)
```js
// juice.js — world-space visuals the race draws with
export class Juice {
  drawMarble(ctx, info /*MarbleInfo*/, s /*{ x, y, r, vx, vy, rot, highlighted, alpha=1, scale=1 }*/)
  // glossy sphere: base color, specular highlight, soft shadow, rim; label (emoji/flag) drawn ON the sphere rotating with rot;
  // speed streak/trail when fast; pulsing glow when highlighted. Cache sprites per marble id+radius.
  impact(x, y, strength, color)   // sparks
  pop(x, y, color)                // elimination burst: flash + particles + ring
  update(dt)
  drawEffects(ctx)                // particles/flashes in world space (call after marbles)
  clear()
}
// fx.js — screen-space overlays in #fx, and sound
export function initFx(el)                       // el = #fx
export function callout(count, names /*string[]*/): Promise    // slam-in outlined text + flash + shake + confetti, escalating by count
export function countdown(): Promise              // 3, 2, 1, GO!
export function banner(text, sub): Promise        // e.g. "ROUND 3" / "12 marbles left"
export function confetti(ms = 2500, intensity = 1)
export function flash(color = '#fff', ms = 150)
export function shake(strength = 1)               // shakes #app
export const sfx = { unlock(), play(name), muted /*bool*/, setMuted(bool) }
// names: 'click','bounce','finish','fall','pop','eliminate','multi','countdown','go','win'. Synthesized with WebAudio (no files). Mute persists in localStorage.
// sky.js
export function initSky(canvas)
export function setSkyMood(mood /*'day'|'night'|'candy'*/, round /*number: shifts the gradient slightly each round*/)
```
`prefers-reduced-motion: reduce` → no shake, softer/fewer flashes, less confetti. Everything else still works.

## Look and feel (everyone)
- FLASHY, joyful, kid-friendly. Chunky game-style UI: big rounded buttons with thick bottom "3D" edge and a press-down animation, bold outlined text, bright saturated colors, smooth screen transitions.
- Font stack: `ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", system-ui, sans-serif`, weight 800–900.
- Palette: sky blues `#4fc3ff`→`#bfe9ff`, sun yellow `#ffd23f`, hot pink `#ff4f9a`, lime `#7ce35b`, purple `#8a5cff`, outline/ink `#1d2b53`, white.
- Performance: cap devicePixelRatio at 2, reuse objects, no per-frame allocations in hot loops, cache sprites. Must stay smooth with 40 marbles on an iPad.

## 🏆 Countries Tournament (added later — everyone read)
Style reference: Liam's favorite "56 Countries Marbles Tournament" videos (Algodoo, by Honey's Marble). Reference only; nothing in the app links to it. In that look, **the flag fills the WHOLE marble** (not an emoji on a colored ball). Each marble leaves a long, thick, soft motion trail in its flag's main color. Shapes are clean, flat, physics-sandbox style: solid gray blocks, a bright green wall, a red line. The background is black there, but ours stays SKY.
- Start screen (B): a third big button **"Countries Tournament"** that calls `startTournament(ctx)` from `js/tournament.js`. (No video link: the video was only a style reference; Carlo removed the link.)
- **E (tournament)** owns `js/flags.js`, `js/tournament.js`, `css/tournament.css`, and `dev/E-*.html`.
```js
// flags.js
export const COUNTRIES: [{ code /*'JP'*/, name /*'Japan'*/, trail /*'#rrggbb' main flag color*/ }]  // ≥ 56
export function paintFlag(ctx, code, x, y, w, h)   // draw the flag (canvas shapes, no images/emoji) into a rect; caller clips to a circle
// tournament.js
export function startTournament(ctx /*{ app: #app element, onExit(): void }*/)   // runs the whole tournament with its own screens inside #app, then calls onExit
```
- `MarbleInfo` gets optional fields: `flag?: string` (country code) and `trail?: '#rrggbb'`. When `flag` is set, **Juice.drawMarble fills the sphere with `paintFlag` clipped to the circle** (plus a light gloss), and trails use `trail` (long, thick, soft, Algodoo-style). looks.js should also set `flag`/`trail` for the 🌍 Countries look in normal games, using `COUNTRIES` from flags.js.
- Tracks (C): add a theme `algodoo` ("Classic", emoji 🧪): flat solid shapes, gray blocks, bright green and red accents, thin dark outlines, no gloss; still drawn over the sky.
- Race (A): add `standings(): number[]` (ids: finished ones in finish order, then unfinished by progress), cheap enough to call a few times per second, so the tournament can show a live big leaderboard.
- Format (E decides details): 56 country marbles. If 56 in one race isn't smooth on an iPad, use heats, e.g. 4 heats × 14 → top 5 advance → 2 semis × 10 → top 4 advance → **GRAND FINALE** with 8 marbles, played as elimination rounds (same rules and callouts as the main game) until ONE champion country. Show a simple bracket/progress screen between stages, a big live leaderboard during races, and a dramatic champion screen.

## 🎵 Music + announcer SFX (added later)
**F (audio)** owns `js/audio.js` and `dev/F-*.html`. ORIGINAL music generated in code with Web Audio (a tiny step sequencer: synth lead, bass, drums from oscillators + noise). No audio files, no copying any real track. Works offline.
```js
export const audio = {
  unlock(),                               // create/resume the shared AudioContext; call on the first Play tap (iOS)
  ctx,                                    // getter: the shared AudioContext (fx.js sfx should use it too)
  playMusic(name /*'menu'|'race'|'finale'|null*/),   // crossfades; null = stop
  setIntensity(x /*0..1*/),               // race theme speeds up/gets busier as fewer marbles are left
  fanfare(),                              // victory fanfare (ducks music)
  stinger(name /*'womp'|'airhorn'|'bassdrop'|'riser'|'fill'*/),
  callout(count),                         // announcer layer for an elimination callout: 1 = punchy hit, 2+ = air horn, 3+ = riser + drum fill, 5+ = air horn + BASS DROP
  musicOn, sfxOn,                         // getters
  setMusicOn(bool), setSfxOn(bool),       // persisted in localStorage ('mr.music', 'mr.sfx')
  onChange(fn),                           // notify toggles changed
};
```
- Menu theme (bouncy, catchy loop), Race theme (fast eurobeat/chiptune-EDM, tempo rises with intensity, a fill/riser on multi-eliminations), Finale theme (dramatic, epic: last 2–3 marbles and the tournament FINALE), Victory fanfare, a silly "womp womp" when a PLAYER's marble/team gets eliminated.
- The HUD shows two toggles, 🎵 Music and 🔊 SFX (replacing the single mute). `fx.sfx` respects `audio.sfxOn`.

## 🎛️ Sound controls + pause (added later)
- A small corner control that is ALWAYS visible on EVERY screen (menus, race, tournament screens, winner): 🎵 Music on/off and 🔊 SFX on/off (`audio.setMusicOn/setSfxOn`). During a race it also shows ⏸ Pause → overlay with Resume / Restart / Exit. Buttons ≥ 44px, with a crossed-out icon when off, and choices persisted (audio.js does the persisting).
- ⚙️ Settings panel on the start screen: Music volume and SFX volume sliders → `audio.setMusicVolume(0..1)`, `audio.setSfxVolume(0..1)` (persisted).
- Race: `pause()` / `resume()` freeze and continue the sim and rAF (and `audio` music pauses/resumes).

## 🚦 "GET READY!" before every race (added later)
- Before EVERY race (every round, and every tournament heat/semi/finale race): the marbles sit lined up behind a visible **start gate** (a bar under the spawn area). A big pulsing **"GET READY!"** button shows; the race does NOT auto-start. When pressed: `fx.countdown()` (3… 2… 1… GO! slam-ins, a beep per number, a horn on GO), then the gate DROPS (animated) and `race.start()`.
- Race: draws the gate while not started and animates it dropping/sliding away in `start()`. Marbles rest on it in the meantime (the sim may run "settle" physics before start so they line up).

## 👥 Team count 2–8 (added later)
- Teams mode uses a big kid-friendly −/+ stepper for the number of teams, from `TEAM_MIN` (2) to `TEAM_MAX` (8), with a live split label ("4 teams × 10 marbles"). Sizes are in `config.TEAM_SIZES`: 2→20, 3→13, 4→10, 5→8, 6→7, 7→6, 8→5 each. Use `marbleCountFor(cfg)` and `teamSize(n)`.
- looks.js: up to 8 clearly different team colors, flags and emojis. Player claiming stays at up to 3 players.

## 🛠 Later: track editor (NOT in this build)
- "Make your own" is renamed **"Custom race"** (the setup flow). The start screen leaves room for a future **"🛠 Create"** button (track editor, built by a later task).
- Track objects must stay plain JSON-serializable data (no class instances or functions inside), so an editor can save and load courses.

## 🎨 UI rules (added later, everyone)
- **No emojis as UI icons.** Every button, toggle, label or heading icon (play, pause, settings, exit, music, SFX, Custom race, Create, tournament trophy, bracket, mode/look/theme choices, back/next, restart…) uses `icon(name)` from `js/icons.js`: Phosphor fill-weight SVGs inlined for offline use, `currentColor`, 1em. Style them to match the chunky outlined buttons. Emojis are allowed ONLY as game content: the "Emojis" marble look and country flags on marbles. No emojis in callout text, banners or headings.
- **3D button bevel:** the darker bevel must be EXACTLY the same width and corner radius as the button face and only show at the BOTTOM. Use `box-shadow: 0 6px 0 <darker shade>` (no spread, no blur, no separate wider layer or extra border sticking out at the sides), or a `::before/::after` with `inset: 0` + `translateY`. On press: `translateY(4–6px)` and shrink the shadow by the same amount so the button pushes down. Check it with a zoomed-in screenshot.

## 🔤 Fonts (added later, everyone)
- Self-hosted in `/fonts`, declared in `css/fonts.css` (link it before style.css; it defines `--font-display` and `--font-ui`). No CDN.
- **Lilita One** (`var(--font-display)`) for display text: title, callouts, countdown, banners, winner text, big button labels. Keep thick outlines and shadows.
- **Nunito** 700–900 (`var(--font-ui)`) for UI/body: setup labels, standings, names, settings.
- Canvas text uses the same families (`'Lilita One'` / `'Nunito'`). Await `document.fonts.ready` (plus `document.fonts.load(...)` for both) before drawing or caching any canvas text or sprites.

## 🔊 UI sounds + collision sounds (added later)
- `js/uisfx.js`: synthesized UI sounds (press/release clicks by button kind, toggle/stepper blips, screen whoosh/back-whoosh, select ding, claim jingle, progress ticks/chimes, counter blips). Routed through `audio.sfxBus` (SFX toggle + volume + limiter), rate-limited and deduped. Each function must also accept an explicit `(ctx, dest)` so it can be rendered offline.
- `js/hits.js`: collision sounds driven by physics hit events (marble–marble clack/tink, wall/peg/ramp tok, bumper boing, spinner ting, optional rolling rumble). Voice cap of ~10 with stealing, a per-marble ~50 ms cooldown, a soft-contact threshold, ducking under heavy activity, priority for on-camera and highlighted marbles, stereo pan by x. Reuses buffers and nodes. Through `audio.sfxBus`.

## 🎥 Winner focus (added later)
- Race: `focusWinner(id, { zoom = 2.2, hold = 1.7, slowmo = 0.6, label = true, big = false }): Promise`. Eases the camera over ~0.6 s onto the marble (zoom 1.8–2.5×, or bigger with `big`), keeps it centered while it rolls, applies slight slow-mo, draws a spotlight or glow ring plus a label (flag and name) next to it, holds, then resolves. prefers-reduced-motion means a gentler, faster zoom.
- Tournament: when a heat, semi or finale race is decided, `await race.focusWinner(winnerId)` before the "<COUNTRY> WINS" banner, then go back to the bracket. The champion uses `big: true` plus confetti.

## 🛠 Create mode: track editor (added later)
Liam: "press create to create your own blocks, circles, and etc." The start screen's `#slot-create` gets a big **Create** button (icon `create`), which opens a touch-first track editor. You build a course, test it, save it, and race the full game on it.

**Owners:** **X (editor UI)** owns `js/editor.js`, `css/editor.css` and `dev/X-*`. **Y (compile, storage, integration)** owns `js/custom.js` and the wiring in `js/tracks.js`, `js/main.js`, `js/ui.js`, `index.html`, `css/style.css` and `sw.js`, plus `dev/Y-*`.

**CustomDoc** (plain JSON, what the editor edits and saves):
```js
{ v: 1, id: 'c_<base36>', name: string, created: ms, updated: ms,
  themeId: 'sky'|'space'|'candy'|'algodoo',
  finishY: number,          // where the finish line sits (world units, y down). 1400..5000. Course area is y 330..finishY
  pieces: Piece[],
  thumb?: string }          // small JPEG data URL (~96x160), made by the editor on save
Piece = { id: string, type, x, y, rot /*radians*/, ...size }
  'block'   { w, h }           // solid rectangle (w 40..400, h 24..200) → collides on its 4 edges; drawn as a filled chunky block
  'ramp'    { len }            // a bar (len 80..700) → segment kind 'ramp'
  'peg'     { r }              // circle (r 10..70) → peg kind 'peg'
  'bumper'  { r }              // bouncy circle (r 18..50) → peg kind 'bumper'
  'spinner' { len, speed }     // rotating bar (len 80..360, speed -4..4 rad/s; the sign is the direction), angle0 = rot
  'funnel'  { w, gap, depth }  // V of two segments (w 200..900 top width, gap 70..200 bottom opening, depth 80..400) → kind 'funnel', rotation ignored
  'hole'    { w, h }           // pit rect centered at x,y (w 60..300, h 40..160); marbles that fall in are OUT; rotation ignored
```
- World is 1000 wide. Inner side walls sit at x=18 and x=982, so pieces stay within about x 25..975. Spawn and the start gate are at the top (y 30..300) and are added automatically. Pieces must stay below y 330 and above finishY − 40.
- **js/custom.js (Y):**
  - `compileCustom(doc): Track` returns a NEW Track every call, ready for Race and drawTrack. It adds the side walls, spawn, gate area and bunting, then the same finish funnel, chute and basin as generated tracks, built at doc.finishY, and passes `themeId`. Blocks become 4 wall segments tagged `tag: 'block'` plus a draw-only `track.blocks: [{x, y, w, h, rot}]` that drawTrack fills (theme colors, outline, gloss like other obstacles). Signature: `'custom:' + doc.id + ':' + doc.updated`.
  - `listCustom(): CustomDoc[]` (newest first), `getCustom(id)`, `saveCustom(doc)` (sets `updated`, returns the doc), `deleteCustom(id)`, `newDoc(templateId?)`, `TEMPLATES: [{ id, name, doc }]`. There are 4 kid-friendly starter courses, e.g. "Peg Party", "Zig Zag", "Spinner Storm" and "Danger Holes".
  - localStorage key `mr.customTracks`, guarded so quota errors show a toast and never crash.
- **Theme id for custom courses:** cfg.theme = `'custom:<id>'`. The setup's "Where to play" shows a **My tracks** row (thumbnail and name) after the 4 themes, only when some exist. When cfg.theme is custom, every round uses `compileCustom(doc)` (same course each round) and draws with `THEMES[doc.themeId]`.
- **js/editor.js (X):** `openEditor({ app, docId?, onExit(), onRace(doc) })`. Its own screen inside #app (hide the other screens; restore them on exit) with the sky behind it and the corner sound controls still visible. Includes:
  - A palette of the 7 piece types plus a finish line handle (drag it to set finishY).
  - Tap a piece type, then tap or drag on the course to place it. Drag to move, a resize handle and a rotate handle on the selected piece, pinch to resize, a delete button, undo/redo, Clear all (with confirm), duplicate, and snap-to-grid (on by default, 25 units).
  - Pan by dragging empty space with 2 fingers, or a scroll bar. Zoom in/out buttons.
  - Name the track. Save, then a list of My tracks where you load, delete or start new from a template.
  - **Test** drops 6 marbles on the course right now, using a real `Race` on an editor canvas with GET READY skipped, and you can go back to editing. **Race it!** saves, then calls `onRace(doc)`.
  - Main wires `onRace(doc)` to setup with `cfg.theme = 'custom:'+doc.id` preselected, then the normal flow (setup, pick, GET READY, race, eliminations, winner).
- Same look as the rest of the game: Phosphor icons through `icon()` (new editor aliases: block, peg, ramp, spinner, bumper, hole, funnel, finish, trash, undo, redo, grid, move, save, open, duplicate, snap, zoom-in, zoom-out, length, template), NO emojis as UI, Lilita One / Nunito, the bevel rule, and buttons ≥ 44px. Touch-first: pointer events, `touch-action: none` on the editor canvas.

## 🟥 Red = respawn (added 2026-12-19, Liam's rule)
**Green surfaces are safe, red surfaces respawn the marble.** Touching red is NOT elimination: the marble pops in a small red flash with a "zap" sound, disappears, and **respawns** a moment later at the start, or at the last checkpoint it passed, with a short invulnerable blink. It only costs time, so it often decides last place.

**Track data (plain JSON, additive):**
```js
segments[k].danger = true          // a red bar (any segment kind may be dangerous; rendering: red + hazard stripe + pulsing glow)
spinners[k].danger = true          // red spinner arms
zones: [{ x, y, w, h }]            // red pads / zones (axis-aligned rects): a marble whose CENTER enters is "touched"
checkpoints: [{ y, xs: [x, ...] }] // horizontal checkpoint line at y (drawn as a dashed green line with a small flag);
                                   // xs = 3..6 clear x positions just BELOW y (y + 30) where a respawned marble can be dropped safely
```
- Normal pieces stay as they are (neutral theme colors); red reads clearly against them. Checkpoint lines are green.
- **Physics** (`physics.js`): touching red, meaning a collision with a `danger` segment or spinner or the centre inside a zone, sets the marble to the new state `RESPAWN = 4` and emits a new event `EV_RESPAWN = 3`. Its position stays in place for the pop, and it leaves the sim (no collisions). After `RESPAWN_DELAY` (0.6 s sim) it is placed at the respawn point (the last checkpoint passed, else the spawn area) with zero velocity. It becomes ACTIVE again with `invuln[i]` set for 1.2 s of sim time (red is ignored while invulnerable). Emit `EV_RESPAWNED = 4` when it reappears. Crossing a checkpoint line (centre y > cp.y) records `cp[i] = index`.
  - Respawn-loop guard: after `RESPAWN_CAP` (5) respawns in one race, that marble ignores red for the rest of the race.
  - Respawn points: pick among `xs` (or spread across the spawn rect) and avoid stacking on another marble (try the spots in order).
- **Race** (`race.js`): on EV_RESPAWN: a small red flash pop at the marble (juice), `sfx.play('zap')`, and hide the marble. On EV_RESPAWNED: the marble blinks (alpha flicker) while invulnerable, with a small "RESPAWN!" tag near it for about 1 s. Standings and progress keep working: a respawned marble simply has less progress. The finish order is event-based, so it stays correct. Render interpolation must not smear the teleport (it already skips jumps > 60 units).
- **Director:** a respawn of the player's (highlighted) marble is interesting. Respawns of others never get a replay.
- **Generated tracks** (`tracks.js`): a few red pieces per course, scaling with marbles alive like pits do (`DANGER.red*` knobs). Some ramps become red, some spinners get red arms, and a few small red pads sit in places marbles may hit. Never make a section impossible: there must always be a non-red path (e.g. never more than one of a pair of split lanes red, never the final funnel or chute, never side walls, never all spinners in a row). Add 1–3 checkpoints on longer tracks, in the clear gaps between sections. The last-place fight (2–3 marbles left) has fewer or no red pieces.
- **Create mode:** new piece types `'redbar' {len}`, `'redpad' {w 40..300, h 30..160}`, `'redspinner' {len, speed}`, and `'checkpoint'` (y only; spans the course; the compiler computes `xs`). The editor palette gets "Red bar", "Red pad", "Red spinner" and "Checkpoint" tiles (red tiles visibly red; Phosphor icons).
- **Balance:** `node dev/R-games.mjs` must still give 40 marbles ≈ 8–14 rounds, and no respawn loops (each race ends normally, few timeouts).

## Flow (B implements in main.js)
start → (Play | setup) → ready → loop { generateTrack → new Race → countdown → start → 'done' → resolveRound → race.eliminate(eliminated) + callout(count) → round screen (auto-continue after ~3 s, or tap Next) } → winner.

## 📅 Months look + Countries default (added later)
- **Countries (`look: 'flags'`) is the default look** everywhere (quick Play, Custom race). `loadCfg` moves settings saved before this (no `cfgV: 2`) to Countries once.
- **Months** (`look: 'months'`): always **12 marbles**, one per month (`js/months.js`: `MONTHS`, `MONTH_PAINTERS`, `monthTeams`). Each month is a festive design drawn with canvas shapes (Jan fireworks, Feb heart, Mar shamrock, Apr Easter egg, May flower, Jun sun, Jul beach ball, Aug watermelon, Sep maple leaf, Oct jack-o'-lantern, Nov acorn, Dec Christmas tree).
- Month marbles reuse the flag pipeline: their codes `'M01'..'M12'` are registered in `flags.js`'s table, so `MarbleInfo.flag = 'M12'` paints the design over the whole sphere everywhere flags are painted (juice, race labels, UI). `MarbleInfo.month` = month index 0..11. `label` is ''.
- Solo: the 12 months race (the marble-count row is hidden). Teams: 12 split evenly, so only 2, 3, 4 or 6 teams (`config.validTeamCount`, `teamSizeFor`, `MONTH_TEAM_COUNTS`). Picking Months defaults to **4 seasons** (Winter Dec–Feb, Spring, Summer, Autumn); 2 = Cold/Warm months, 3 = thirds, 6 = pairs. In teams, trails use the team color.
- Winner screen for a month: "DECEMBER WINS!".

## 🇺🇸 US States look (added later)
- `look: 'states'`: always **50 marbles**, one per state, each wearing its real (public-domain) flag. `js/states.js` has `STATES` ({ code 'US-XX', abbr, name, trail, region }), `STATE_PAINTERS`, `loadStateFlags()` and `stateTeams()`.
- Flags are bundled as small WebP files in `/flags/us/<abbr>.webp` (640 px tall at true proportions, ~1.3 MB total, rasterized from Wikimedia Commons SVGs via flagcdn.com) and precached in `sw.js`. Every state marble gets its 2-letter code (CA, TX…) as a bold badge, because many "seal on blue" flags read as a blue blob at marble size.
- Codes `'US-XX'` are registered in `flags.js`'s table like the month codes, so every flag painter paints them. The images load async: **await `loadStateFlags()` before drawing state marbles** (main.js `goReady` and the tournament field picker do). When they arrive, `flags.js` clears its bitmap cache and bumps `flagsRev()`; juice.js includes it in its sprite cache key.
- `MarbleInfo.state` = the 2-letter code (used for "TEXAS WINS!" and the tournament's short codes). Solo races all 50 (the marble-count row is hidden). Teams: `FIXED_LOOKS.states.teams` = 2 (East = Northeast+South / West = Midwest+West, 25 each), **4 = census regions (default, uneven 9/12/16/13)**, 5 (×10) or 10 (×5). `config.FIXED_LOOKS` generalizes Months and States (count, team counts, default); `teamCountRange(cfg)` gives the stepper's bounds.
- Tournament: the intro has a **Countries | US States** field picker (Countries is the default). Same format; heats split evenly (56 → 14 each, 50 → 13/13/12/12); text says "states" instead of "nations".

## 🏳️ Accurate flags (added later)
- Source of truth: the CURRENT official flag on Wikimedia Commons ("Flag of <name>.svg") for every country and US state. Countries: svgo-optimized SVGs in `/flags/world/<code>.svg` (true proportions, explicit width/height so Safari decodes them). States: the same hand-verified set as the liam-states game (its `dev/flags-check/` notes, Commons titles and timestamps), rendered by Wikimedia at 640 px tall, true proportions, WebP in `/flags/us/<abbr>.webp`. When liam-states re-checks its flags, re-render the same titles at 640 px for the marble race. Both precached in `sw.js`. (lipis/flag-icons was tried and dropped: it normalizes every flag to 4:3 and some colors differ from the official ones.)
- Names are current: Czechia, Türkiye, Côte d'Ivoire.
- `flags.js` country painter: the flag's height fills the marble; `FRAME[code]` = { fx (which point of the width to center, clamped so the marble stays covered), zoom (<1 shrinks so a wide emblem fits), bg (field color for the bands above/below, or 'stretch' for vertical-band flags) }. E.g. US/CL/MY/GR hoist, SA/KZ/AU/NZ shrink, IE/NG stretch. `states.js` has the same idea as `FOCUS` (TX, NC, GA, AK, NV).
- `loadCountryFlags()` / `loadStateFlags()` decode the images (retrying failed loads); **await them before drawing flags into DOM canvases** drawn once (main.js `goReady`, tournament `run()` do). On arrival the bitmap cache clears and `flagsRev()` bumps so juice sprites rebuild. `paintFlag` caches per (code, size bucket up to 1024 px).
- Audit: `dev/F-flags.html?set=countries|states&from=&to=` (official file at true proportions + marble crop + name + code) and `dev/F-zoom.html?c=BR,MX,SA,KZ,US`.
