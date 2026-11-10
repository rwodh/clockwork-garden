SPEC version: 1.0   Code commit: fe23794   Date/time: 2026-11-10   Agent: Codex

# The Clockwork Garden — Codex report

## Environment

Node v24.22.0 and npm 11.19.1 are available. `npm install` succeeded with approved network access; the pinned Three.js 0.187.0 and Vite 8.3.7 dependencies are installed. `npm run build`, Vite dev and preview servers work. Chrome 157 launches headless with SwiftShader and WebGL 2; the CDP smoke script can drive the app, capture PNG screenshots and read console/runtime errors. Git pull, commit, tag and push work with approved Git access. The m1 code and tag were pushed to `origin/main`; m2 is ready for its tag and push. No public deployment is configured or verified yet.

## Implementation status

The seed-only repository was situation B. Milestone m1 established the frozen island scene, Tiko, Explore camera, URL hooks and base UI. Code commit `fe23794` implements the m2 restoration shader, shared wave state, actor walking and repair animations, machine life responses, custom water shader, and repair/finale/reset actions. Browser verification passed A-04, A-05 and A-06 using `window.__cg.actions`; see [STATUS.md](./STATUS.md) for requirement-level evidence.

Tier 1 is not complete. Story mode, scripted cameras, interactable picking, complete UI, life-driven fountain spray, reset verification, and optimization to the 150 draw-call budget are still open. No Tier 2 or Tier 3 work has started.

## Test report — actual commands and results

- `npm.cmd install --fetch-retries=0 --fetch-timeout=12000` — installed locked packages after network access was approved.
- `npm.cmd run build` — exit 0; Vite 8.3.7 transformed 27 modules. JS bundle: 717.13 kB (183.56 kB gzip); Vite emitted its advisory for chunks over 500 kB.
- `CG_URL=http://127.0.0.1:4174/?ui=0 CG_M2_ACTION=sequence npm.cmd run smoke` — exit 0 in headless Chrome 157 / SwiftShader / WebGL 2. Repair order `[2,0,1]`; every repair completed once; finale started once, radius reached 40, sky restore reached 1; Tiko Dance running; no browser errors or external requests.
- `CG_URL=http://127.0.0.1:4174/?ui=0 CG_M2_ACTION=0 npm.cmd run smoke` — verified the windmill wave, actor work spot, two Punches, two sparks, life 1, wave radius 9.5, gear ratios and spinning hub. Wave and restored screenshots are saved in `reports/screens/`.
- Renderer sample in the restored sequence at 1366×768: 170 calls, 83,238 triangles, 7 FPS, pixel ratio 1. This exceeds the draw-call budget; SwiftShader FPS is not a representative laptop hardware measurement.
- The smoke request log contained only `127.0.0.1:4174` page/assets/GLB requests. No shader compile/link errors were observed.

## Screenshots

- [M2 frozen scene](./screens/m2-01-frozen.png)
- [M2 windmill wave](./screens/m2-06-windmill-wave.png)
- [M2 windmill restored](./screens/m2-07-windmill-restored.png)
- [M2 finale](./screens/m2-08-finale.png)
- [M2 UI at 1280×720](./screens/m2-04-ui-1280.png) and [1920×1080](./screens/m2-05-ui-1920.png)
- The original verified [m1 screenshot set](./screens/m1-01-frozen.png) through `m1-05-ui-1920.png` was restored from tag `m1`.

## Changed files

- `scripts/smoke.mjs` — added m2 repair/sequence browser checks and finale-aware actor assertions.
- `src/actors/tiko.js` — walking, facing, reset and cross-faded repair/celebration animations.
- `src/core/actions.js`, `src/core/tween.js` — repair/finale/reset state transitions, cancellation and tween behavior.
- `src/gfx/gardenMaterial.js`, `src/gfx/water.js`, `src/gfx/sky.js` — restoration mask, wave rim, grass sway, water shader and sky restoration.
- `src/world/machines.js`, `src/world/island.js`, `src/world/vegetation.js` — responsive gears, fountain, greenhouse, materials and scene integration.
- `src/main.js` — shared uniforms, actor/machine/effect updates and debug handles.
- `reports/STATUS.md`, `reports/CODEX_REPORT.md`, `reports/screens/*.png` — m2 evidence and requirement statuses.

## Bugs and known limitations

- **High — Tier 1 incomplete:** Story mode, chapter script/camera, interact picking and the complete UI are not implemented. Reproduce by choosing Story or Interact; controls are not yet wired to those flows.
- **Medium — fountain spray absent:** the fountain's water rises and animates, but no life-driven spray particles are implemented.
- **Medium — render budget exceeded:** restored scene reports 170 calls against the ≤150 target. Optimize and remeasure before claiming A-14.
- **Medium — reset not verified in browser:** action code resets state/tweens/Tiko/sky, but a smoke assertion remains required.
- **Environment limitation:** only headless Chrome/SwiftShader has been tested. Firefox and the demo laptop GPU remain untested.
- **Known SPEC deviation:** Three.js 0.187.0 removed `PCFSoftShadowMap`; renderer uses supported `PCFShadowMap`. Rationale is recorded in `DECISIONS.md`.

## Deployment and Git

The app is not deployed. The m1 tag is pushed. After Tier 1 is complete, deploy from `main` with build command `npm run build` and output directory `dist` (Vercel or Netlify), then verify the deployed URL against A-02, A-04 and A-07. No deployment credentials/configuration have been supplied in this checkout.

## For the final reviewer

1. Complete and verify all four Story chapters, scripted camera shots, pause/restart and jump-free Explore hand-over.
2. Implement Interact picking, hover feedback, drag threshold and click-to-repair; verify repairs in non-sequential order through clicks.
3. Add fountain spray, verify `resetWorld()`, and bring draw calls to ≤150.
4. Complete the UI, credits panel, chapter cards, repair counter and keyboard controls.
5. Test the deployed app and, if available, the demonstration laptop and Firefox.
