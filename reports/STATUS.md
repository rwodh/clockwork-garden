# Requirement status — SPEC 1.0

Snapshot: Tier 2 implementation commit `159b49f` on `main`; verification run 2026-11-10 with Chrome 157, SwiftShader and WebGL 2. Build target is Vite `dist/` with relative base `./`. `m3` is not tagged because T1-16's Firefox/laptop check remains outstanding. Cloudflare deployment is user-managed and deployment acceptance A-15 is `CUT` by user instruction.

| ID | Status | Evidence | Notes |
|---|---|---|---|
| T1-01 | VERIFIED-IN-BROWSER | `npm.cmd run build`; preview smoke. | Vite 8.3.7, Three.js 0.187.0. |
| T1-02 | VERIFIED-IN-BROWSER | `m3-01-frozen.png`, `m3-02-frozen-1280.png`, `m3-03-frozen-1920.png`. | Island underside, sky, clouds, paths, pond and trees visible. |
| T1-03 | VERIFIED-IN-BROWSER | `m2-06-windmill-wave.png`, `m2-07-windmill-restored.png`. | Grey-to-colour change and bright expanding front observed. |
| T1-04 | VERIFIED-IN-BROWSER | Repair wave and restored browser captures. | 5,000 instanced blades; shader masks swaying by restored wave. |
| T1-05 | VERIFIED-IN-BROWSER | Repair smoke: gear speeds `[2.2,-1.1,3.3]`, hub rotation changed. | Correct opposite direction and ratios. |
| T1-06 | VERIFIED-IN-BROWSER | Repair sequence smoke; fountain spray emitter life reached 1. | GPU spray is driven by fountain restoration. |
| T1-07 | VERIFIED-IN-BROWSER | Ordered repair sequence and finale. | Greenhouse life response runs with its repair wave. |
| T1-08 | VERIFIED-IN-BROWSER | Repair and Story browser runs. | Tiko height 1.6; Walking, Punch, ThumbsUp and story/finale animations observed. |
| T1-09 | VERIFIED-IN-BROWSER | Interact smoke; Reset restored all repairs, radii, life and finale flags. | Reset also clears active effect emitters. |
| T1-10 | VERIFIED-IN-BROWSER | `m3-story-ending.png`; 95.55 s Story run. | Four chapters, finale, closing card and Explore completion. |
| T1-11 | VERIFIED-IN-BROWSER | Story smoke. | Explore target/distance/polar bounds passed; Story-to-Explore hand-over delta ~0. |
| T1-12 | VERIFIED-IN-BROWSER | `m3-interact-finale.png`; click sequence `[2,0,1]`. | Hover labels, drag threshold and click dispatch checked. |
| T1-13 | VERIFIED-IN-BROWSER | Frozen browser capture. | Tiko, windmill and trees cast visible shadows without obvious striping. |
| T1-14 | VERIFIED-IN-BROWSER | Repair/finale smoke and no WebGL errors. | Water and restoration shaders compiled and ran. |
| T1-15 | VERIFIED-IN-BROWSER | `m3-00-loading.png`, `m3-04-ui-1280.png`, `m3-05-ui-1920.png`. | Begin/progress, mode/story controls, credits, chapter cards and reset are present and usable. |
| T1-16 | NOT-DONE | Chrome tested at 1280×720, 1366×768 and 1920×1080. | Firefox and demonstration laptop were unavailable. |
| T1-17 | VERIFIED-IN-BROWSER | Preview network log. | Requests stayed on the local preview origin; runtime uses the bundled model. |
| T2-01 | VERIFIED-IN-BROWSER | Repair smoke: 2 sparks; sequence smoke: spray life 1 and one finale petal burst. | GPU point effects use shader-driven particles. |
| T2-02 | VERIFIED-IN-BROWSER | Story opening checks Sad morph; repair checks Surprised during wave; sequence checks neutral after finale. | Morph targets are applied to Tiko's face. |
| T2-03 | VERIFIED-IN-BROWSER | Interact smoke: flower click emitted petals/bounced, bird flew and returned, lantern toggled. | All three small interactables responded to mouse clicks. |
| T2-04 | VERIFIED-IN-BROWSER | Flower patch response smoke and bloom flag read. | `GARDEN_BLOOM` driven by restoration state. |
| T2-05 | VERIFIED-IN-BROWSER | Story chapter dot test. | Jump to chapter 3 reset state, pre-applied chapter 1 repair, then began chapter 3. |
| T2-06 | VERIFIED-IN-BROWSER | Quality smoke under SwiftShader. | >24 ms average triggered 2500 grass blades and pixel ratio 1. Software FPS is not representative of target hardware. |
| T2-07 | VERIFIED-IN-BROWSER | `m3-story-establishing.png`. | Scrolling waterfall strip visible in the establishing frame. |
| A-01 | VERIFIED-IN-BROWSER | `npm.cmd run build` exited 0. | Output to `dist/`; relative asset base `./`; bundle <1.2 MB before gzip. |
| A-02 | VERIFIED-IN-BROWSER | Preview smoke waited 30 seconds; no runtime/browser errors. | Chrome 157, SwiftShader, WebGL 2. |
| A-03 | VERIFIED-IN-BROWSER | Frozen screenshots. | Island grey, Tiko coloured, grass still before restoration. |
| A-04 | VERIFIED-IN-BROWSER | `CG_M2_ACTION=0 npm.cmd run smoke`. | Tiko walks/punches twice; 2 sparks; wave radius 9.5; Surprise morph observed during wave; gears turn. |
| A-05 | VERIFIED-IN-BROWSER | Same A-04 run. | Speeds `[2.2,-1.1,3.3]`; ratios and directions correct. |
| A-06 | VERIFIED-IN-BROWSER | `CG_M2_ACTION=sequence npm.cmd run smoke`; Interact click smoke. | Click order `[2,0,1]`; each repairs once; finale once; radius 40; sky restore 1. |
| A-07 | VERIFIED-IN-BROWSER | Full Story smoke and ending capture. | 95.55 simulated seconds, all repaired, finale and closing card, ends in Explore. |
| A-08 | VERIFIED-IN-BROWSER | Story pause/restart smoke. | Pause froze story clock and animation mixer; Restart restored frozen world. |
| A-09 | VERIFIED-IN-BROWSER | Story hand-over and orbit bounds smoke. | Camera delta ~0; target xz radius ≤10, y≤6, distance≤42. |
| A-10 | VERIFIED-IN-BROWSER | Interact drag smoke. | Drag moved orbit with zero repairs. |
| A-11 | VERIFIED-IN-BROWSER | Frozen screenshots. | Visible shadows from Tiko, windmill and trees. |
| A-12 | VERIFIED-IN-BROWSER | UI screenshots at 1280×720 and 1920×1080. | Responsive layout and aspect ratio observed. |
| A-13 | VERIFIED-IN-BROWSER | Preview request log. | No off-origin runtime requests. |
| A-14 | VERIFIED-IN-BROWSER | Restored renderer sample. | 145 draw calls, 58,384 triangles, 9 FPS at 1366×768 in Chrome 157 SwiftShader. FPS is software-rendered and hardware target remains untested. |
| A-15 | CUT | Deployment step skipped per user instruction. | Cloudflare is already connected to GitHub and rebuilds on push to `main`; no deployment was performed or inspected. |
