# Requirement status — SPEC 1.0

**Final review (Claude Code, 2026-11-11, branch `feat/final-polish`, tag `v1.0`).** Independently re-verified with Chrome 157 headless + SwiftShader on Windows 11. `npm run build` exits 0; the hardened smoke (A-04, sequence, Interact, Story 95.6 s, quality fallback, URL params) passes with no console, shader or WebGL errors. **Correction to the table further down:** T1-14 and T2-07 claimed the water shaders compiled; they did not (GLSL reserved word `active`), so the pond and fountain water never rendered until fix `1fc4cb6`. The smoke harness was blind to `console.error` and now fails on it. Fresh screenshots: `reports/screens/final-*.png`. Details: `reports/CLAUDE_REPORT.md`.

## Known issues (every issue found, fixed or not)

| # | Issue | Status |
|---|---|---|
| 1 | Water (pond, fountain) shader failed to compile (`active` is reserved), so water was invisible | FIXED `1fc4cb6` |
| 2 | Sky, water and waterfall `ShaderMaterial`s lacked sRGB output conversion: neon orange sky, neon cyan fall | FIXED `1fc4cb6`, `9d6506f` |
| 3 | Restored world looked flat: machines, ground and trees were authored as grey colours; lights over-exposed | FIXED `872c2fa` |
| 4 | Waterfall was a flat zigzag sheet inside the island rim | FIXED `9d6506f` (curtain, foam, mist) |
| 5 | Start screen flat blue-grey, no garden visible | FIXED `2c2e108` |
| 6 | Empty dark pill at screen centre in every frame (hover label never hidden) | FIXED `02d4501` |
| 7 | Stale "Explore · Take a moment…" hint shown during Story | FIXED `02d4501` |
| 8 | Smoke harness ignored console.error and WebGL warnings (this hid #1) | FIXED `02d4501` |
| 9 | Target-laptop fps never measured (only software rendering, 5–9 fps) | PARTLY MEASURED (branch `docs/final-report`): headless Chrome on the development laptop's integrated Radeon GPU (D3D11) holds the 60 fps vsync cap at 1366×768 (91–94 fps uncapped); at 1920×1080 the overview runs 59–75 fps and a Heart Tree close-up 57–61 fps uncapped. Presentation laptop still not measured |
| 10 | Firefox and other browsers untested (T1-16) | OPEN |
| 11 | Draw calls 149 of the 150 budget (restored state) | SUPERSEDED on `feat/air-and-sky`: budget raised to 165 by the owner (see `DECISIONS.md`); measured 159 restored, 158 frozen. `main` (v1.2) already measured 153 |
| 12 | Story chapter 4 "through the glass" shot: camera ends up above the greenhouse roof for part of the move | FIXED `e32abf8` (branch `feat/story-polish`), verified: v1.0 had 28 samples (every 0.1 s) over the roof footprint at y ≥ 2.8 (max 8.35); `e32abf8` 0 (max 2.53); after `0bac688` the camera never crosses the footprint. Smoke now fails on it |
| 13 | Shadow edges on thin objects (sails, tower) are slightly jagged (2048 PCF map) | OPEN: cosmetic |
| 14 | Camera FOV is not reset to 42° when Story hands over to Explore (director leaves the last shot's FOV) | OPEN: read from code, not measured |
| 15 | Waterfall hangs slightly outside the underside cone and has no visible source stream | OPEN: cosmetic |
| 16 | Start-screen preview animates colour only; windmill and waterfall stay still behind the title | OPEN: by design |
| 17 | Island top/underside are plain geometry (SPEC 7.2 asked for noise displacement); no water foam ring (7.3); no per-blade grass colour variation (7.7); no instanced flower field | OPEN: spec deviations, see `DECISIONS.md` |
| 18 | Tiko walk speed is constant while the Walking clip plays; foot sliding not measured | OPEN: unverified |
| 19 | Vite warns the JS chunk is over 500 kB (744.5 kB, 193 kB gzip; 785.4 kB, 208.0 kB gzip on `feat/air-and-sky`) | OPEN: under the SPEC cap of 1.2 MB |
| 20 | `scripts/smoke.mjs` assumes the Windows Chrome path unless `CHROME_PATH` is set | OPEN |
| 21 | Space outside Story starts Story (existing behaviour) | OPEN: quirk |
| 22 | On slow GPUs Story takes longer in wall-clock time (frame dt capped at 0.05 s) | OPEN: by design |
| 23 | Untracked `.claude/` folder in the repo root (editor tooling) | OPEN: deliberately not committed |
| 24 | Story walks were off-screen: the walk to each machine runs inside `repair(id)` while the camera did machine close-ups, so Tiko was fully in frame for 35 % of walking frames (m4 identical: same camera code) | FIXED `0bac688` (branch): follow shots, 100 % of walking frames in frame, smoke checks ≥ 95 % |
| 25 | Fountain spray invisible since the water shader fix: the water disc (alpha 0.9, y 1.02, above the 0.72 rim) was drawn over the jet, whose origin was under the surface | FIXED `5c792d6` (branch): emitter raised to 0.72 and drawn after the water; water stays inside the rim |
| 26 | Story pause did not stop repair/finale tweens (waves kept spreading while paused) | FIXED `5c792d6` (branch): scene clock stops for tweens and spray while Story is paused |
| 27 | Smoke hand-over check read the camera and clicked Explore in two CDP calls; under load a Story frame slipped in (false 0.2 m jump) | FIXED `0bac688` (branch): read, switch and re-read in one page task, compared after two Explore frames |
| 28 | Smoke `CG_M2_ACTION=sequence` waits 150 s of wall time; SwiftShader with other Chrome instances running exceeded it | FIXED `5c792d6` (branch): 300 s. Run smoke modes one at a time on slow machines |
| 29 | Chapter 4 "through the glass" is now filmed from outside over Tiko's shoulder during the repair, not from inside before it (SPEC 9 order) | OPEN: deliberate, see `DECISIONS.md` |
| 30 | Story chapter I: arc sped up mid-move; Sitting (0.42 s clip) looped as a repeated sit-down and Standing was skipped (Sitting→No in < 0.5 s); Tiko spun 0°→−119° while already walking; feet slid (2.2 m/s vs ~1.2 m/s Walking clip); camera parked 4.5 s at (1, 4.5, 8) incl. the walk; ~29° view snap into chapter II | FIXED (branch `feat/story-ch1`), see the Story chapter I table |
| 31 | Repair walks (chapters II–IV, Interact) still run at 2.2 m/s with the 1.2 m/s Walking clip, so feet slide there | OPEN: out of scope for chapter I; fix would lengthen chapters II–IV (or speed the clip up) |
| 32 | Smoke Explore-bounds check waited a fixed 500 ms; under load the distance clamp (applied a frame after the target clamp) had not run yet | FIXED (branch `feat/story-ch1`): waits for 4 animation frames as well |
| 33 | Credits panel showed CREDITS.md as raw Markdown (# headings, table pipes, backticks, bare URLs); Esc did not close it | FIXED (branch `feat/story-ch1`): rendered to HTML from CREDITS.md, Esc and backdrop click close it |
| 34 | Real-GPU frame rate of the wind, pollen and sky work is not measured. In software rendering the branch is slower than `main` in the Story opening wide shot at 1920×1080 (2.7 vs 3.3 fps) and equal in the close-up (1.8 vs 1.4–1.9 fps); the three cloud layers cost about 89 ms of a 353 ms frame at 1366×768, full quality | OPEN: dry run on the presentation machine; `?quality=low` halves clouds and pollen |
| 35 | Motion quality (grass lean and ripple, crown and Heart Tree sway, leaf flutter, pollen swirl, cloud drift, wing beat) was checked with still frames, frame differencing and path plots, not watched in real time (the headless renderer runs at 3–6 fps) | OPEN: watch it on a real GPU |
| 36 | `CG_M3_STORY=1` on its own runs Story at 1920×1080 and no longer finishes inside the harness wait loop on this machine in software rendering (reached 45 s of 97 s); `main` measured the same speed class in the same test | OPEN (harness): run the combined variant (Story at 1366×768) and/or `CG_SMOKE_PATIENCE=4` |
| 37 | Smoke runs die if the laptop enters Modern Standby mid-run (two Story runs lost this way; system log confirms). The harness had no timeout, so the first hung for 20 min | FIXED for the hang (3 min command timeout, socket-close handling); OPEN for the cause: keep the machine awake during long runs |
| 38 | One combined smoke run failed with "Interact click did not complete repair 2" (first click). Not reproduced in the three Interact runs after it; `repair(2)` called directly completes. Suspected harness race between computing the click point and clicking | OPEN: unexplained; the failure now prints the page state |
| 39 | The Heart Tree stands in the windmill wake of the wind field (sample speed 0.53, turbulence 0.28), so its sway is about half the nominal 4 cm trunk / 12 cm branch values quoted for wind speed 1 | OPEN: by design of the field; raise `uWindStrength` or move the sample point if more movement is wanted |
| 40 | SPEC text is unchanged although this branch departs from it in 6.4 (pause now freezes ambient motion), 7.1 (swaying crowns and Heart Tree cast shadows), 7.3 (cloud type and count), 7.4 (CPU-advected pollen) and 12 (draw calls 165) | OPEN: recorded in `DECISIONS.md`; owner to confirm or amend SPEC |
| 41 | **Nobody has listened to the audio yet.** Musicality, mix balance, timbre, loudness on real speakers and whether anything is harsh or tiring are unverified. Headless runs use `--mute-audio`; only levels and event counts were measured | OPEN: listen on the presentation laptop (speakers and headphones) before presenting |
| 42 | Sound starts on Begin (mute toggle), while SPEC T3-04 says "off by default with a toggle" | OPEN: owner decision recorded in `DECISIONS.md`; SPEC not changed |
| 43 | The Story smoke page only gets synthetic clicks, so audio never starts there; audio during Story is covered by the separate pause/resume check, not by a full Story run with sound | OPEN |
| 44 | Audio CPU cost (3 HRTF panners, about 15-30 short-lived oscillators per second, two noise loops, convolver) not measured on a real device; Firefox and Safari audio untested | OPEN |
| 45 | Footstep and clank stereo nodes are disconnected by a 3 s wall-clock timer; pausing Story within the 0.6 s clank ring could cut its tail after resume | OPEN: cosmetic |
| 46 | Real-GPU cost of the waterfall not measured. Main risk: fill rate of the mist puffs (24 soft points up to 256 px) and the two transparent sheets when the camera is close | OPEN: dry run on the presentation laptop; low quality halves the spray and mist |
| 47 | Rainbow: the window is now artistically offset to 52–60° (physical 40–42°), so a faint bow shows in the mist from wide Explore views on the waterfall side (`waterfall-07-rainbow-explore.png`: camera (26, 18, 37), distance 40.1, mist 53–60°). Steeper or closer views (mist 39–48°) still show none, and the fall's mist is out of frame in many close views | OPEN: by design; band visibility depends on the viewpoint |
| 48 | Fall width tuned to 1.4 → 1.05 m and stream to 1.3 m (was 1.15 → 0.85 and 0.9). Still narrower than the old 4.2 m curtain | OPEN: `WIDTH_TOP` / `STREAM_WIDTH` are the knobs |
| 49 | Motion (flow, spray drift, mist) checked with still frames and counters only; the waterfall sound was measured but not listened to | OPEN: watch and listen on real hardware |
| 50 | The pasted brief for this task was cut off at "Verify: npm run build; default smoke (zero"; verification followed the previous tasks' pattern | OPEN: tell me if more checks were intended |
| 51 | Hover label in Interact is always drawn at the screen centre (+14 px), not at the pointer: `interact/picking.js` calls `onHover(label, root)` and never passes the event that `main.js` (`(label, root, event) => ui.setHover(label, event)`) forwards, so `ui.setHover` never sets `left/top` | OPEN: found while taking the report screenshots; not fixed (code freeze on `src/`). Fix: pass the pointer event from `move()` through `setHover` |
| 52 | `window.__cg.jump` is still the milestone-1 stub that rejects ("not implemented in milestone m1"); SPEC 11 lists it. Chapter jumps work through `__cg.story.jumpTo(i)` and the chapter dots | OPEN: found while writing the report; not fixed (code freeze) |


## Final report (branch `docs/final-report`, Claude Code, 2026-11-12, from `v1.5` / `5b644e7`)

Code freeze: no change to `src/`. Deliverables: `docs/report/The_Clockwork_Garden_Report.pdf` (19 A4 pages, 3.99 MB),
its source `docs/report/report.html` + `report.css` + `img/` (23 JPEGs, 1600 px, quality 0.85), `scripts/report-pdf.mjs`,
23 screenshots at 2560×1440 in `reports/screens/final/`, `docs/REPORT.md` rewritten as a summary that links to the PDF.

| Check | Result |
|---|---|
| Build | VERIFIED: `npm run build` exit 0; JS 818.07 kB (219.08 kB gzip), CSS 7.79 kB (2.52 kB gzip); `dist/` 1,290,671 B |
| Default smoke (`CG_URL=…?ui=0&audio=0`) | VERIFIED: exit 0, no console, shader or WebGL errors |
| `CG_M2_ACTION=0` and `CG_M2_ACTION=sequence` (`CG_SMOKE_PATIENCE=4`) | VERIFIED: both exit 0 (first runs of these variants since `v1.1`). The m1/m2 screenshots they overwrite were restored from Git |
| Screenshots | VERIFIED: 23 frames at 2560×1440, `?quality=high&audio=0`, all with 0 errors in `shot.mjs`; each opened and checked, five retaken (Chapter II, finale, fountain jet framing, plus new wave and shadow shots) |
| Draw calls / triangles (start camera, 1366×768) | Full quality: frozen 158 / restored 159 calls, 98,996 triangles; low quality restored 159 calls, 68,966 triangles (budget 165 / 400k) |
| Frame rate, software (SwiftShader, 1366×768) | 1–3 fps full quality, 2–4 fps low quality |
| Frame rate, hardware (new) | Headless Chrome with `--use-angle=d3d11` on the integrated "AMD Radeon(TM) Graphics" (device 0x1681, Ryzen 5 7535HS; the RX 6550M was not used), restored, full quality, pixel ratio 1, static camera: vsync on 60 fps (cap) at 1366×768 frozen and restored. Vsync off (`--disable-gpu-vsync --disable-frame-rate-limit`, 10 one-second samples): 1366×768 overview 91–94; 1920×1080 overview 59–75; 1080p waterfall view 92–97; 1080p cloud-sea view 85–87; 1080p Heart Tree close-up 57–61 |
| PDF | VERIFIED: 19 pages (limit 25), 4,184,375 B; every page rendered in Chrome's PDF viewer and checked (no blank pages, no cut tables, figures readable); page numbers, figure and table numbers present |
| Not verified | Presentation laptop, visible browser window, high-DPI screens, frame rate during a full Story; Firefox/Safari; the Story smoke was not re-run (its last run was on `02211d1`, the same `src/` as `v1.5`) |

## Waterfall (branch `feat/waterfall`, Claude Code, 2026-11-12, from `d1cb824` / v1.4)

Verified with Chrome headless + SwiftShader against `vite preview`. Screenshots: `reports/screens/waterfall-*.png`.

| Check | Result |
|---|---|
| Build | VERIFIED: exit 0. JS 810.2 → 818.0 kB, gzip 216.2 → 219.0 kB (+2.8 kB) |
| Default smoke (`CG_URL=…?ui=0&audio=0`) | VERIFIED: exit 0, no console, shader or WebGL errors |
| Interact + critters + quality + Story smoke (`CG_M3_INTERACT=1 CG_M3_STORY=1 CG_T2_03=1 CG_T2_06=1 CG_SMOKE_PATIENCE=4`) | VERIFIED: exit 0, no errors, no off-origin requests. Story 96.67 s; chapters 0.05 / 18.45 / 36.45 / 59.00 s (unchanged); Tiko in frame 100 %; roof check 0 |
| Draw calls / triangles (start camera, 1366×768, full quality) | Restored 159 calls, 98,996 triangles; frozen 158 calls (budget 165). Low quality restored 159 / 68,966 |
| Stream | VERIFIED visually: `waterfall-02-stream.png` (water with flowing highlights, bed, bank rocks, no grass in the channel), `waterfall-01-restored-wide.png` (visible from the overview), frozen pale ice in `waterfall-06-frozen-wide.png` |
| Fall | VERIFIED visually: `waterfall-05-side.png` (arc, streaks, foam at the lip, frays and fades out), frozen ice with 7 icicles in `waterfall-03-frozen-icicles.png` |
| Spray, mist, rainbow | VERIFIED: spray hidden when frozen (`particles.visible` false), shown when restored; faint rainbow arc in `waterfall-04-rainbow-mist.png` (test camera below the rim). Not visible from the start camera (issue 47) |
| Story pause | VERIFIED (`?mode=story`, thaw forced to 1): flow clock advanced 0.15 in 1 s while playing, 0 while paused (`uTime` delta 0), 0.15 in 1 s after resume |
| Sound | VERIFIED by measurement (headless, `--mute-audio`): waterfall `PositionalAudio` (ref 6, rolloff 1.2) on the fall; effects-bus peak 0.30 at 5 m, 0.022 at 45 m; 0 when frozen. Mute and Story pause act on the master it feeds (verified for the engine on `feat/audio`, not re-run here). Nobody has listened to it |
| Tune `02211d1` (fall 1.4 m, stream 1.3 m, rainbow 52–60°) | VERIFIED: build exit 0 (219.1 kB gzip); default smoke (`?audio=0`) exit 0; Story smoke (`CG_M3_STORY=1 CG_SMOKE_PATIENCE=4`) exit 0 in 1760 s, no errors, Story 96.62 s, chapters 0.05 / 18.45 / 36.42 / 58.95 s, Tiko in frame 100 %, roof check 0; 159 calls restored. New `waterfall-07-rainbow-explore.png` (Explore camera (26, 18, 37), target (3, 0, 9.5): faint bow in the mist), retaken `waterfall-01-restored-wide.png`. One earlier Story run died at launch after the laptop went into standby (not a test failure) |
| Not verified | Real-GPU frame rate; motion in real time; listening; Firefox; `CG_M2_ACTION` smoke variants |

## Audio (branch `feat/audio`, Claude Code, 2026-11-11, from `58d6c0f` / v1.3)

**Nobody has listened to it.** All checks ran in headless Chrome with `--mute-audio` (the audio graph runs and
is measured; nothing reaches a speaker). What is verified is that the graph runs, events fire and levels are as
designed, not that it sounds good.

| Check | Result |
|---|---|
| Build | VERIFIED: `npm run build` exit 0. JS 785.4 → 810.2 kB, gzip 208.0 → 216.2 kB (+8.2 kB, including three's audio classes) |
| Default smoke, `CG_URL=…?ui=0&audio=0` | VERIFIED: exit 0, no console, shader or WebGL errors |
| `?audio=0` | VERIFIED: `__cg.audio.state` = `disabled`, `levels()` = null, no sound button, no listener on the camera |
| Audio on, real click on Begin (`CG_SHOT_CLICK`) | VERIFIED: AudioContext `running` right after Begin, no console errors. A synthetic `.click()` does not start it (no autoplay warning) |
| Events through frozen → windmill → fountain → greenhouse + finale → 20 s → Reset (`?mode=interact`, `repair()` calls) | VERIFIED by counters: footsteps 11 / 22 / 18 per repair walk, 2 clanks per repair, a chime at each wave start plus one at the finale, droplets only after the fountain starts (40, then 88), gear ticks only after the windmill (19 / 59 / 70), one door creak, finale swell once, 3 bird chirps in the 20 s after the finale and none before. Music mode frozen → waking → finale → frozen after Reset |
| Levels (peak, linear, overview camera) | Music max 0.105, effects max 0.257, ambience max 0.153, master max 0.42 (music about 8 dB under the effects). Frozen: music ≤ 0.04, wind 0.013 (thin); restored wind 0.15 |
| Mute | VERIFIED: button and M key each set master to 0 ("Sound off") and back to 0.9 ("Sound on") |
| Story pause / resume | VERIFIED (`?mode=story`, real Begin click): pause → master 0.0001, context `suspended`, audio clock stopped (0 s advance in 1.5 s); resume → `running`, master 0.9 |
| Positional audio | VERIFIED by inspection of the live objects: `AudioListener` on the camera; windmill, fountain and greenhouse each have a `PositionalAudio` child (ref 4, rolloff 1.5, inverse, HRTF). Not verified by ear that the sound pans or gets louder near the machines |
| Interact + critters + quality + Story smoke (`CG_M3_INTERACT=1 CG_M3_STORY=1 CG_T2_03=1 CG_T2_06=1 CG_SMOKE_PATIENCE=4`) | VERIFIED: exit 0, no errors, no off-origin requests. Interact ran with audio on (the smoke uses real mouse events). Story 96.68 s, chapter starts unchanged (0.05 / 18.45 / 36.45 / 59.02 s), Tiko in frame 100 %, roof check 0 |
| Draw calls | 158–159 (unchanged; audio adds no geometry) |
| Not verified | Listening (issue 41); Firefox/Safari; CPU cost on a real device; `CG_M2_ACTION` smoke variants (not run) |

## Air and sky (branch `feat/air-and-sky`, Claude Code, 2026-11-11, from `d5c121d` / v1.2)

Verified with Chrome headless + SwiftShader (software rendering, WebGL 2) against `vite preview` of each build.
Screenshots: `reports/screens/air-*.png`. Full quality was captured with the new `?quality=high` lock, because the
software renderer otherwise drops to low quality within seconds.

| Check | Result |
|---|---|
| Build | VERIFIED: `npm run build` exit 0 after each of the four parts. JS 757.5 → 785.4 kB, gzip 198.5 → 208.0 kB (+9.5 kB) |
| Default smoke after every part | VERIFIED: exit 0, no console, shader or WebGL errors, after wind field (`d913c04`), vegetation (`77d1f1c`), pollen (`7749c23`) and sky (`74f6424`) |
| Interact + critters + quality + Story smoke (`CG_M3_INTERACT=1 CG_M3_STORY=1 CG_T2_03=1 CG_T2_06=1 CG_SMOKE_PATIENCE=4`) | VERIFIED on `74f6424`: exit 0 in 911 s, no errors, no off-origin requests. Three earlier attempts did not finish: two lost to Modern Standby, one wall-clock timeout (issues 36–38) |
| Interact | VERIFIED: clicks in order greenhouse, windmill, fountain; each repaired once; one finale; finale wave radius 40; fountain spray → fill → complete → done; click during fill ignored; flower, bird and lantern react; Reset restores the frozen state. Also passed as `CG_M3_INTERACT=1` alone |
| Story | VERIFIED: 96.69 s; chapters start 0.05 / 18.45 / 36.45 / 59.02 s (unchanged from `feat/story-ch1`: 0.05 / 18.45 / 36.45 / 59.00); hand-over delta 1.8e-15; Tiko in frame 100 % of chapter I (368 frames) and of walking frames (280); 0 camera samples over the greenhouse roof; closing card seen. `air-07-story-ending.png` |
| Restoration waves | VERIFIED: machine waves reach 9.5 m and the finale 40 m in the smoke runs; `repair(2)` called directly completes (wave 9.5, life 1) |
| Story pause freezes the air | VERIFIED: while paused, `uTime` delta 0, pollen positions identical, cloud positions identical, story clock delta 0; all advance again after resume |
| Wind field | VERIFIED (`air-01-wind-debug.png`, `?wind=1`): flow bends round all four obstacles. Sampled speeds: open meadow 0.75, greenhouse side 1.51, greenhouse wake 0.37 (turbulence 0.83), windmill wake 0.39, rim 1.29; island mean 1.00, maximum 1.60 |
| Vegetation moves only where restored | VERIFIED by frame differencing over 1.5 s in one view: 8.1 % of pixels change when restored, 0.25 % when frozen (the old drifting clouds). Crown shading identical with wind on and off (no self-shadow artefact) |
| Heart Tree shadow | VERIFIED visually: leaf-shaped shadow present with the custom depth material. Not verified: that the shadow moves in step with the leaves (needs real-time viewing) |
| Pollen | VERIFIED (`air-05-pollen-paths.png`, 40 simulated seconds, 300 points): paths bend round every obstacle and loop in the wakes; mean down-wind speed 0.51 m/s in wakes against 1.24 m/s in free air; 0.017 % of samples inside the greenhouse rectangle (corners); height stays 0.3–6 m. Shown only in restored areas (checked at `?repaired=100`) |
| Sky | VERIFIED visually: `air-02-restored-wide.png` (white clouds, grey-blue undersides, 3 mini-islands, birds), `air-03-frozen-wide.png` (grey clouds, no birds), `air-04-cloud-sea.png` (looking down past the rim). Sun disc and glow seen when looking at the sun; birds fade in after the finale (alpha 0 → 1) |
| Draw calls / triangles (`__cg.info()`, start camera, 1366×768) | Full quality: restored 159 calls, 97,018 triangles; frozen 158 calls, 96,934 triangles; with `?wind=1` 160 calls. Low quality: restored 159 calls, 66,988 triangles. Budget 165 (`DECISIONS.md`). `main` before this branch: 153 calls, 70,312 triangles (low quality) |
| Low-quality mode | VERIFIED: 2,500 blades, 150 pollen points, 17 of 32 clouds |
| Not verified | Frame rate on any real GPU (target: 60 fps on an integrated-GPU laptop); motion quality in real time; Firefox; the Cloudflare preview deploy of this branch; `CG_M2_ACTION=0` and `CG_M2_ACTION=sequence` smoke variants (not run on this branch) |

## Story chapter I (branch `feat/story-ch1`, Claude Code, 2026-11-11, from `d9c9bc8`)

| Check | Result |
|---|---|
| Build | VERIFIED: `npm run build` exit 0 |
| Story smoke (`CG_M3_STORY=1` only) | VERIFIED: exit 0, no console, shader or WebGL errors |
| Story length / chapter starts | VERIFIED: 96.70 s; chapters start 0.05 / 18.45 / 36.45 / 59.00 s (were 0.05 / 17.35 / 35.35 / 57.90). Chapter I 18.4 s (target 17.3 ± 2); II and III lengths unchanged |
| Tiko in frame, chapter I | VERIFIED: 100 % of 368 frames (smoke check ≥ 95 %) |
| Clips | VERIFIED (0.1 s sampling): Sitting held (pose), Standing visible 12.5–13.3 s at half speed, No, turn −122° in ~1.3 s standing still, then Walking at 1.2 m/s; root stays at (0, 0, 1) until the walk |
| Chapter I → II | VERIFIED: view direction changes < 1° per 0.1 s sample across the chapter change (was a ~29° snap) |
| Credits panel | VERIFIED at 1366×768 and 1920×1080: CREDITS.md rendered (2 tables, the 5-column asset table as a card), 2 links `target=_blank rel=noopener` with short labels, sha256 wraps, no horizontal overflow, scrolls inside the card; close button, Esc and backdrop close it. Smoke `CG_M3_UI=1` checks content, tables, links, no raw Markdown, Esc and close button |
| Not verified | Foot sliding measured from the clip's stance-foot speed, not frame-by-frame; real GPU fps; Firefox |
| Source comments + `docs/TWEAKS.md` (comments only) | VERIFIED: 253 whole `//` comment lines inserted in 23 `src/` files, 0 existing lines changed or removed (`git diff -U0`). Build output byte-identical before and after (sha256 of `index-CgAqCDNd.js`, `index-UxzDrYuf.css`, `index.html`), so no smoke run. TWEAKS.md line numbers checked against the commented source; the tweaks themselves were not run |

## Story polish (branch `feat/story-polish`, Claude Code, 2026-11-11, from `2709557`/v1.0)

Verified with Chrome 157 headless + SwiftShader, `vite preview` of each build; screenshots in `reports/screens/story-polish/`.

| Check | Result |
|---|---|
| Build | VERIFIED: `npm run build` exit 0 after each commit; JS gzip 190,347 → 191,463 B (gzip -9), +1.1 kB |
| Smoke (full: `CG_M3_INTERACT=1 CG_M3_STORY=1 CG_T2_03=1 CG_T2_06=1`), `CG_M2_ACTION=0`, `CG_M2_ACTION=sequence` | VERIFIED: exit 0, no console, shader or WebGL errors, no off-origin requests |
| Story length | VERIFIED: 95.58 s in the final smoke (95.37–95.60 s across runs) (v1.0: 95.37–95.6 s; runs differ by frame steps) |
| Chapter start times | VERIFIED unchanged: v1.0 17.33 / 35.28 / 57.73 s, branch 17.27 / 35.23 / 57.78 s (same harness) |
| A-09 hand-over | VERIFIED: delta 7e-15 |
| #12 greenhouse roof | VERIFIED: chapter 4 sampled every 0.1 s, 0 samples over the footprint (smoke check) |
| Tiko in frame while walking | VERIFIED: 100 % of walking frames (v1.0 35.2 %), mean camera distance 8.1 m; screens `walk-t40-{m4,v1.0,branch}.png` |
| Fountain phases | VERIFIED: spray → fill → complete → done in Story, Interact clicks and `repair()` calls; `window.__cg.fountain` |
| Fountain clicks during sequence | VERIFIED: real click during FILL ignored (repairs stay 1); duplicate `repair(1)` returns false; one wave, one finale |
| Fountain Reset / `?repaired=` / chapter jump / pause | VERIFIED: Reset and `?repaired=101` frozen, level 0; jump to IV finished, no animation; pause freezes FILL level |
| Water inside rim | VERIFIED: full surface y 0.68 (rim 0.72), radius 1.41 (wall 1.45) |
| A-14 restored state | 149 draw calls, 58,392 triangles (unchanged; no new meshes) |
| Not verified | Hardware GPU fps, Firefox, presentation laptop; visual taste of the new shots beyond the screenshots |

## Final-review results

| Check | Result |
|---|---|
| A-01 build | VERIFIED (build exit 0) |
| A-02, A-13 errors, off-origin | VERIFIED: 0 errors, 0 off-origin requests, now including console and shader errors |
| A-03, A-11 frozen look, shadows | VERIFIED: `final-01-frozen.png` |
| A-04, A-05 repair(0), gears | VERIFIED: smoke `CG_M2_ACTION=0` and `final-05-windmill-wave.png` |
| A-06 click order and finale | VERIFIED: smoke sequence and Interact |
| A-07, A-08, A-09, A-10 | VERIFIED: Story smoke (95.58 s), handover delta about 5e-15, bounds, drag |
| A-12 UI sizes | VERIFIED at 1366×768 and a 390×800 start screen; earlier 1280/1920 runs retained |
| A-14 | 149 calls, 58,392 triangles (SwiftShader); fps on target not measured |
| A-15 live URL | A-02 and A-04 VERIFIED on https://clockwork-garden.pages.dev/ (headless); A-07 not run end-to-end on live (same bundle verified locally) |

---

## Previous status (Codex, 2026-11-10)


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
