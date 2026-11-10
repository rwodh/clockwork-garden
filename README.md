# The Clockwork Garden

A browser 3D animated story world built for a Computer Graphics course (Three.js, plain JavaScript, custom GLSL).
Tiko, a small robot, wakes a frozen floating garden: he repairs a windmill, a fountain and a greenhouse, and a wave
of colour spreads across the grey island. One world, three modes: **Story** (scripted camera and timeline),
**Explore** (free orbit) and **Interact** (click the machines yourself).

**Live:** https://clockwork-garden.pages.dev/

## Run locally

Requires Node.js `>=20.19` (`.nvmrc` pins 22).

```sh
npm install
npm run dev        # development server
npm run build      # production build into dist/
npm run preview    # serve dist/ (works offline, no network requests)
```

Optional headless check (Chrome with SwiftShader WebGL): start `npm run preview`, then `npm run smoke`.
It fails on runtime errors, shader-compile errors (`console.error`), WebGL warnings and off-origin requests.
Set `CHROME_PATH` if Chrome is not in the default Windows location.

## Controls

| Input | Action |
|---|---|
| Begin button | Leave the start screen |
| Story / Explore / Interact buttons, keys `1` `2` `3` | Switch mode |
| Space | Story: pause/resume (outside Story: start Story) |
| Drag / wheel | Orbit / zoom (Explore and Interact) |
| Click a machine (Interact) | Windmill, Fountain, Greenhouse: Tiko walks over and repairs it |
| Click flower, bird, lantern (Interact) | Small reactions |
| `R` or Reset button | Return the world to the frozen start |
| Chapter dots (Story) | Jump to a chapter |

URL options for testing: `?mode=story|explore|interact`, `?repaired=101` (pre-repair machines 0-1-2),
`?autostart=1` (skip Begin), `?ui=0` (hide HUD), `?cam=x,y,z`. Test hooks live on `window.__cg`.

## Documentation

- [docs/REPORT.md](docs/REPORT.md) — the academic project report
- [docs/CG_CONCEPTS.md](docs/CG_CONCEPTS.md) — the examiner's map: concept to code, plus likely questions
- [docs/PRESENTATION.md](docs/PRESENTATION.md) — demo plan, timings and fallbacks
- [SPEC.md](SPEC.md) — locked design; [DECISIONS.md](DECISIONS.md) — every deviation
- [reports/STATUS.md](reports/STATUS.md) — what is verified and known issues; [reports/CLAUDE_REPORT.md](reports/CLAUDE_REPORT.md) — final review
- [CREDITS.md](CREDITS.md) — assets and licences (only `RobotExpressive.glb` is third-party, CC0)

## Deployment

Cloudflare Pages, connected to the GitHub repository. Push to `main` is a production deploy; other branches
get preview deploys. Build command `npm run build`, output directory `dist`.
