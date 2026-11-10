SPEC version: 1.0   Base commit: 8d56637   Date/time: 2026-11-10   Agent: Codex

# The Clockwork Garden — Codex report

## Environment

Node v24.22.0 and npm 11.19.1 are available. `npm install` succeeded with approved network access. `npm.cmd run build` works and emits `dist/` with Vite `base: './'`; `package.json` requires Node `>=20.19`, and `.nvmrc` is `22`. Vite preview works. Chrome 157 runs headless with SwiftShader and WebGL 2; the CDP smoke script drives the app, captures PNG screenshots and reads runtime/browser errors. Local DevTools access needed approved sandbox escalation. Git fetch/commit/push to `origin/main` succeeded for prior milestones; this turn's push is pending. Firefox and the demonstration laptop are unavailable, so their checks cannot be claimed. Deployment is Cloudflare, already connected by the owner to `main`; no deployment action or live URL check was performed.

## Implementation status

The seed-only repository was situation B. `m1` and `m2` are pushed and tagged. Story, Interact, responsive UI and performance work from Tier 1 is on `main` at `8d56637`. Tier 2 is implemented in order: GPU sparks/spray/petals, Tiko facial morphs, flower/bird/lantern interactables, restoration bloom, Story chapter dots, automatic low-quality fallback, and a scrolling waterfall. Final Tier 2 browser checks and the production build pass. The Tier 2 implementation is at `159b49f`. `m3` is not tagged because T1-16 (Firefox and laptop GPU) is incomplete. User directed us to continue through Tier 2 despite that gap. The `m4` tag denotes the verified Tier 2 work; the T1-16 and deployment caveats remain explicit.

Renderer evidence in Chrome 157 / SwiftShader / WebGL 2 at 1366×768: 145 draw calls, 58,384 triangles, and 9–10 FPS. Draw-call and triangle limits pass; software-rendered FPS does not establish target laptop performance. Built JS is 738.83 kB before gzip (191.56 kB gzip), below the 1.2 MB budget. Vite prints its advisory that the chunk exceeds 500 kB. The restored terrain/vegetation palette remains muted in the final screenshot and is worth tuning on the target screen.

## Issues and limitations

| Severity | Issue | Reproduction / evidence | File |
|---|---|---|---|
| Medium | Target hardware performance is unknown. | A-14 passes call/triangle limits in SwiftShader at 9 FPS; repeat on the demonstration laptop to assess the 50 FPS target. | `reports/STATUS.md` |
| Medium | Firefox compatibility is unverified. | Firefox is not installed in this environment; open the preview in Firefox and exercise load, Story, Interact, resize and reset. | `reports/STATUS.md` |
| Low | Bundle advisory from Vite. | `npm.cmd run build` reports a ~739 kB JS chunk (>500 kB advisory) though it is below SPEC's 1.2 MB cap. | `vite.config.js` |
| Low | Restored terrain palette reads as muted. | Compare `m3-story-establishing.png` with `m3-story-ending.png`; sky and waterfall change clearly, ground and trees change subtly. | `src/config.js`, `src/gfx/gardenMaterial.js` |
| Informational | Live Cloudflare deployment not inspected. | Deployment is expressly skipped per owner. A push to `main` is expected to trigger the already-connected Cloudflare build. | `DECISIONS.md` |

## Verification

- `npm.cmd run build` — passed; Vite writes to `dist/`, uses `base: './'`, and emits relative asset URLs.
- `npm.cmd run preview -- --host 127.0.0.1 --port 4175 --strictPort` — served the built application.
- `$env:CG_URL='http://127.0.0.1:4175/?ui=0'; $env:CG_M2_ACTION='0'; npm.cmd run smoke` — passed after correcting the smoke harness's browser-scope variable reference. Windmill repaired, two sparks emitted, wave reached radius 9.5, gear ratios were correct, Surprise morph reached 0.5775 during wave, and browser/runtime error arrays were empty.
- `$env:CG_URL='http://127.0.0.1:4175/?ui=0'; $env:CG_M2_ACTION='sequence'; npm.cmd run smoke` — passed. Repairs `[2,0,1]`, all state completed, finale once at radius 40, sky restore 1, one petal burst, spray life 1 and neutral face.
- `$env:CG_URL='http://127.0.0.1:4175/?ui=0'; $env:CG_M3_INTERACT='1'; $env:CG_M3_STORY='1'; $env:CG_T2_03='1'; $env:CG_T2_06='1'; npm.cmd run smoke` — passed. Full Story 95.55 simulated seconds; opening Sad morph 0.70; jump/pause/restart/handover/bounds passed; Interact order `[2,0,1]` and Reset passed; flower bounced to 1.24 and emitted petals, bird returned, lantern toggled; quality fallback selected 2,500 grass blades and pixel ratio 1; no browser errors.
- Earlier browser run passed loading/credits/resize checks at the sizes noted in `reports/STATUS.md`.
- All browser runs used Chrome 157, headless Chromium, SwiftShader, WebGL 2; screenshots are stored in `reports/screens/`.

## Deployment

Cloudflare is already connected to GitHub repository `rwodh/clockwork-garden` and rebuilds on each push to `main`, per owner. This task skips deployment entirely: no Vercel, deploy command, promotion, or live URL verification. The owner can inspect Cloudflare's automatic build after the authorized push. Build settings are `npm run build`, output directory `dist`, Node 22 via `.nvmrc`, minimum Node `20.19` via package engines.

## Changed files

- `src/gfx/particles.js` — shader-driven particle emitters for repair sparks, fountain spray and finale petals.
- `src/actors/tiko.js`, `src/core/actions.js` — facial expressions, Surprise timing and effect lifecycle.
- `src/world/critters.js`, `src/interact/picking.js` — flower patch, bird, lantern and click responses.
- `src/world/waterfall.js` — scrolling waterfall curtain.
- `src/world/machines.js`, `src/world/vegetation.js`, `src/gfx/sky.js` — reduce draw calls by merging/instancing repeated geometry.
- `src/story/script.js`, `src/ui/ui.js`, `src/ui/ui.css` — chapter jump dots and chapter-aware Story reset/jump behavior.
- `src/core/loop.js`, `src/main.js` — animation timing, effects integration, critter/waterfall creation and quality fallback hooks.
- `package.json`, `.nvmrc` — Node engine floor `>=20.19` and preferred Node 22 runtime.
- `scripts/smoke.mjs` — Tier 2 and Story verification hooks, browser exception detail, and screenshot capture.
- `reports/STATUS.md`, `reports/CODEX_REPORT.md`, `DECISIONS.md` — acceptance evidence, environment, limitations and Cloudflare instruction.
- `reports/screens/*.png` — current milestone browser evidence.

## For the final reviewer

1. Test the built app on the 8 GB demonstration laptop and confirm whether it meets 50 FPS.
2. Run Story, Interact, resize and reset flows in Firefox.
3. Inspect the Cloudflare automatic build and deployed URL after the owner-authorized push.
4. Recheck the closing Story frame and restored palette on target hardware.
5. Consider splitting the ~739 kB JavaScript chunk if startup performance on the target machine warrants it.
