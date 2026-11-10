SPEC version: 1.0   Commit: 6cfabeb   Date/time: 2026-11-10   Agent: Codex

# The Clockwork Garden — Codex report

## Environment

Node v24.22.0 and npm 11.19.1 are installed. npm could not resolve the public registry in the restricted shell; the requested packages were installed successfully with approved network escalation (`three@0.187.0`, `vite@8.3.7`, 17 packages audited, zero vulnerabilities). Chrome 157 is installed at `C:\Program Files\Google\Chrome\Application\chrome.exe`. Headless Chrome with SwiftShader and WebGL 2 works, and PNG screenshots can be saved. The local dev and preview servers run; the complete m1 browser smoke script passes when run with the same approved localhost access. A normal `git pull` first failed because `.git` is read-only in the restricted shell; the approved Git operation succeeded and reported the branch already up to date. Push has not yet been attempted. No deployment has been created.

## Implementation status

This was situation B: the checkout contained the seed commit only. The implementation now reaches milestone m1 in source commit `6cfabeb`: Vite app bootstrap; frozen miniature island and rock underside; sky dome and procedural clouds; paths, pond, 5,000 instanced grass blades, trees; static windmill, fountain and greenhouse; Tiko GLB loading, scale, shadow and Idle animation; bounded Explore OrbitControls; a first loading/mode/counter UI; debug hooks; URL parameters; and headless CDP smoke screenshots.

The m1 acceptance set is satisfied: A-01 (build) and browser checks A-02, A-03, A-11 and A-12. The app is not Tier 1 complete. Repair/finale, restoration shader, responsive machines, story, picking, water shader and complete UI remain unimplemented. See [STATUS.md](./STATUS.md) for every `T1-xx`, `T2-xx` and `A-xx` status.

## Test report — actual commands and results

- `npm.cmd install --fetch-retries=0 --fetch-timeout=12000` (approved network access) — success; installed the pinned versions; npm reported 17 packages audited and zero vulnerabilities.
- `npm run build` — exit 0 with Vite 8.3.7; 26 modules transformed. Final output: `dist/assets/index-CLccpJ1L.js 705.78 kB │ gzip: 179.42 kB`; Vite emitted its advisory that the uncompressed JS chunk exceeds 500 kB.
- `npm.cmd run dev -- --host 127.0.0.1` plus `CG_URL=http://127.0.0.1:5173/?ui=0 npm.cmd run smoke` — headless Chrome loaded the dev scene, Tiko, UI and hooks; zero browser errors; all observed HTTP requests stayed on the local origin.
- `npm.cmd run preview -- --host 127.0.0.1` plus `npm.cmd run smoke` — headless Chrome 157 / SwiftShader / WebGL 2 loaded the built preview, clicked Begin, observed no browser errors for 30 seconds, verified URL parameters and Explore drag, and saved the five screenshots under `reports/screens/`.
- Final preview renderer sample at 1366×768: 135 calls, 81,758 triangles, pixel ratio 1, 11 FPS in headless SwiftShader. Tiko measured 1.600000000000001 units tall; Idle was running; 19 meshes cast shadows.
- Network log: page, Vite bundle/CSS, `RobotExpressive.glb`, and favicon requests all used the local origin. No external runtime request was observed.

The headless FPS is low and is not a measurement of an integrated laptop GPU. No Firefox or physical laptop GPU test has been run. A fully restored scene does not yet exist, so A-14 remains `NOT-DONE` despite the current draw-call/triangle sample.

## Screenshots

- [Frozen scene, 1366×768](./screens/m1-01-frozen.png)
- [Frozen scene, 1280×720](./screens/m1-02-frozen-1280.png)
- [Frozen scene, 1920×1080](./screens/m1-03-frozen-1920.png)
- [Scene and UI, 1280×720](./screens/m1-04-ui-1280.png)
- [Scene and UI, 1920×1080](./screens/m1-05-ui-1920.png)

## Changed files

- `package.json`, `package-lock.json`, `vite.config.js`, `index.html` — locked dependencies, scripts and browser entry point.
- `public/favicon.svg` — original local icon; avoids the browser's default missing-favicon request.
- `src/config.js`, `src/core/state.js`, `src/core/actions.js`, `src/core/tween.js`, `src/core/loop.js` — shared state, initial actions, tween utilities and frame loop.
- `src/gfx/gardenMaterial.js`, `src/gfx/toonRamp.js`, `src/gfx/sky.js` — generated toon ramp, base toon material and sky/clouds.
- `src/world/island.js`, `src/world/vegetation.js`, `src/world/machines.js` — procedural island and static m1 world models.
- `src/actors/tiko.js`, `src/camera/explore.js` — local GLB loading, animation and Explore controls.
- `src/ui/ui.js`, `src/ui/ui.css`, `src/ui/debug.js`, `src/main.js` — UI, verification hooks and scene startup.
- `scripts/smoke.mjs` — headless Chrome DevTools Protocol smoke checks, URL checks and screenshots.
- `DECISIONS.md` — records the supported shadow-map type for Three.js 0.187.0.
- `reports/STATUS.md`, `reports/CODEX_REPORT.md`, `reports/screens/*.png` — requirement status, evidence and this hand-off report.

## Known issues and incomplete requirements

- `repair()` and `finale()` are placeholders. `resetWorld()` clears state/tweens; no actor reset callback exists yet.
- The scene is intentionally frozen/static at m1. Garden wave shader, grey-to-color restoration, grass sway, animated gear ratios, flowing fountain water, responsive greenhouse, picking and Story are not implemented.
- The initial UI has a Begin overlay, Explore/Story/Interact buttons, title, hint and repair counter. Story controls, credits panel, labels, repair interactions and chapter cards are still missing.
- Headless SwiftShader measured 11 FPS at 1366×768. Validate performance on target laptop hardware before claiming the SPEC performance target.
- `PCFSoftShadowMap` has been removed in Three.js 0.187.0; the renderer now selects the supported `PCFShadowMap`. This deviation is recorded in `DECISIONS.md`.

## Deployment and Git

No deployment has been made. For the final Tier 1 hand-off, import `rwodh/clockwork-garden` into Vercel or Netlify, set build command to `npm run build`, and output directory to `dist`. Deployment should wait until m3 is verified. The source branch is `main`; `git pull --ff-only` succeeded through approved Git access and found no remote changes. Source commit `6cfabeb` is created; the m1 tag and push are the remaining Git hand-off operations after the report update is committed.

## For the final reviewer

1. Implement `repair`, `finale` and `resetWorld` around the shared state before beginning the restoration shader.
2. Finish and verify `makeGardenMaterial` with the locked per-fragment wave maths, then add restored grass sway.
3. Animate the three machines from `state.life`, including true pitch-meshed gears and custom water.
4. Build the shared Story/Interact flows and finish the mode hand-over, UI and credits panel.
5. Recheck frame rate on the target laptop; headless SwiftShader is only a software-rendering reference.
