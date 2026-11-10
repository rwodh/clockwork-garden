# PROMPT 2 — Build owner (paste into Codex, with the repository attached)

You are the senior engineer who **owns this repository until Tier 1 is verified and deployed**.
The project is **The Clockwork Garden**, a small Three.js browser experience for a Computer Graphics
course. It will be demonstrated on **11 November 2026**, so a working, good-looking Tier 1 matters far
more than a long feature list.

## Read first, in this order

1. `SPEC.md` at the repository root — the single source of truth. Its sections 2, 3, 4, 6 and 7.1 are
   locked. Requirement IDs (`T1-xx`, `T2-xx`, `A-xx`) come from it.
2. `reports/CHATGPT_REPORT.md`, if it exists — a self-report from the model that wrote the first draft.
   Treat it as a list of leads, **not** as evidence. Its "Risk list" tells you where to look first.
3. `git log --oneline -15` and the file tree.

Then, before changing anything, write the first lines of `reports/CODEX_REPORT.md`:
SPEC version, current commit hash, and an **Environment** paragraph stating precisely what you can do
here: install npm packages? run `vite build`? start a preview server? launch a headless browser with
WebGL? save screenshots? push to GitHub or only propose a patch/PR? Be exact; later claims depend on it.

## Which situation are you in?

- **A — a draft exists** (`src/` has code; there may be a tag `v0-draft`): you are taking over an
  unverified codebase. Inspect the whole of it before editing. Keep what works. Fix in place.
  You may replace a single module outright only when repairing it would clearly take longer than rewriting
  it; note each such replacement in `DECISIONS.md`. Never restructure folders or rename the public
  functions defined in SPEC section 6.
- **B — no draft** (`src/` is missing or nearly empty): build the project from `SPEC.md` yourself, following
  the same milestones.

## Milestones (work in this order; commit and tag at each one)

Do not begin a milestone until the previous one is verified. At each milestone: `npm run build` must exit
0, the acceptance checks named below must pass, screenshots go to `reports/screens/`, `reports/STATUS.md`
is updated, then commit, tag and push.

| Tag | Goal | Must be verified |
|---|---|---|
| `m1` | It runs. Install, build, preview with zero console errors. Island, sky, clouds, grass, trees, three machines standing (static), Tiko loaded, scaled, lit, shadowed and idling. Explore camera works. `window.__cg` and URL parameters work. | A-01, A-02, A-03, A-11, A-12 |
| `m2` | The core mechanic. Garden material with restoration wave and glowing front; `repair(id)`, `finale()`, `resetWorld()`; Tiko walks and cross-fades animations; windmill + gears, fountain and greenhouse respond to `state.life`; grass sways only where restored; water shader. | A-04, A-05, A-06 (via `__cg.actions`) |
| `m3` | **Tier 1 complete.** Story mode with all four chapters and scripted cameras; Interact mode with picking, hover and click; mode hand-overs; full UI; performance pass. | A-07 … A-15, and every `T1-xx` |
| `m4` | Tier 2, strictly in the order T2-01 → T2-07. Stop wherever time runs out; never leave `main` in a half-finished state. | each T2 item you claim |

Tier 3 is not yours. Do not start it.

## How to verify (this is not optional)

Source code is not proof. For every requirement you mark as done you need to have seen it run.

- Build: `npm ci || npm install`, then `npm run build`. Paste the tail of the output into the report.
- Browser: serve `dist/` (`npm run preview`) and drive it headless. Chromium needs software WebGL in most
  sandboxes; try flags such as `--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`.
  Implement or repair `scripts/smoke.mjs` as described in SPEC section 11 and use it at every milestone.
- Use the hooks: wait for `window.__cg.ready`; fail on any entry in `window.__cg.errors`; call
  `__cg.actions.repair(0)` etc.; read `__cg.state` and `__cg.info()`; use `?repaired=110&autostart=1&ui=0`
  to capture specific states without playing the story.
- **Look at the screenshots.** Check them for the failures a build cannot catch: black or blank canvas,
  everything still grey after a repair, Tiko missing / huge / tiny / sunk into the ground, magenta or
  unlit materials, shadow striping, grass floating or inside machines, UI covering the scene, the wave
  showing as a hard square edge. Compare `01-frozen` against `04-restored`: they must look clearly different.
- Shader checks: confirm in the browser console that no program failed to compile or link, and that the
  `onBeforeCompile` replacements actually changed the shader source.
- If you cannot run a browser at all, say so at the top of the report, mark everything visual as
  `BUILDS-ONLY`, and list the exact manual checks the owner must do. Do not write "works" for anything
  you did not observe.

## Engineering rules

- Stack is locked: `three@0.187.0`, `vite@8.3.7`, plain JavaScript, `WebGLRenderer` only, no other runtime
  dependency, no network requests at runtime, no assets beyond `public/models/RobotExpressive.glb`.
- All state changes go through `src/core/actions.js`. Story mode and Interact mode share `repair(id)`.
- All tunable numbers stay in `src/config.js`.
- Small commits with clear messages (`feat:`, `fix:`, `perf:`, `docs:`, `chore:`). Push only green builds.
  If you cannot push, say so and leave the work as a branch/patch/PR with instructions for the owner.
- Record any deviation from the SPEC in `DECISIONS.md`.
- Keep the graphics code readable and commented: the student will be examined on the shaders, the gear
  hierarchy, the camera curves and the particle maths.
- Visual quality counts. After `m3`, spend remaining effort on what an audience sees in the first 30
  seconds: palette, the look of the wave front, shadow quality, camera framing in the story, and Tiko never
  sliding (foot speed roughly matches walk speed) or popping between animations.
- Performance: meet SPEC section 12. Report `renderer.info` numbers.

## What to hand back

1. The repository at the highest verified milestone, pushed (or a clear patch/PR), with the tag(s) created.
2. `reports/STATUS.md` — one row per requirement ID (`T1-xx`, `T2-xx`) and per acceptance test (`A-xx`):
   status (`VERIFIED-IN-BROWSER` / `BUILDS-ONLY` / `NOT-DONE` / `CUT`), evidence, notes.
3. `reports/CODEX_REPORT.md` containing: environment; implementation status summary; bug and issue list
   (severity, reproduction steps, suspected cause, file); completed vs incomplete requirements; testing
   report with **actual** commands and results; changed files with one-line reasons; known limitations;
   deployment status and the exact steps to deploy; and a short section **"For the final reviewer"**
   listing, in priority order, the five things most worth another engineer's time.
4. `reports/screens/*.png` from the last smoke run.
5. In your final message: the commit hash, the tag reached, and a three-line summary of what is and is not
   verified.

If you get stuck on one problem for a long time, stop, write down what you tried in the report, mark the
item `NOT-DONE`, and move to the next requirement. A complete Tier 1 with one known flaw beats a perfect
windmill and no story.
