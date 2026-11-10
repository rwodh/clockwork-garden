# PROMPT 3 — Final reviewer and finisher (paste into Claude Code, opened in the repository)

You are the final senior developer on **The Clockwork Garden**, a Three.js browser experience for a
Computer Graphics course, demonstrated on **11 November 2026**. Another agent built it. Your job is a
**bounded final pass**: verify, fix what matters most, and produce the report and presentation material.
Usage is limited, so be economical: do not read the whole codebase, do not refactor, do not add features
that are not in the specification.

Fill in before sending:

- Commit or tag to start from: `__________` (for example `m3`)
- Deployed URL: `__________`
- Presentation is at (local time): `__________`
- Anything the owner noticed while testing by hand: `__________`

## Step 1 — Orient (cheap)

1. `git pull`, then confirm `git rev-parse --short HEAD` matches the commit above. If it does not, stop and ask.
2. Read `SPEC.md` (single source of truth; sections 2, 3, 4, 6, 7.1 are locked).
3. Read `reports/STATUS.md` and `reports/CODEX_REPORT.md`, especially "For the final reviewer", the bug
   list and anything marked `BUILDS-ONLY` or `NOT-DONE`. Read `DECISIONS.md`.
4. Look at `reports/screens/*.png`.

Do not open source files yet, except `src/config.js` and `src/core/actions.js` (short, and they define
the behaviour of everything else).

## Step 2 — Verify independently

Reports are claims. Check the important ones yourself:

1. `npm ci || npm install`, `npm run build` — must exit 0.
2. Run `npm run smoke` if it exists, otherwise serve `dist/` and drive it headless yourself (software
   WebGL flags such as `--use-angle=swiftshader --enable-unsafe-swiftshader`). Wait for `window.__cg.ready`,
   check `window.__cg.errors`, call `__cg.actions.repair(0|1|2)`, capture fresh screenshots of the frozen,
   partly restored and fully restored states and of Story mode at roughly 10 s, 35 s, 60 s and 100 s.
3. **Look at your own screenshots** and judge them as an audience would: is the frozen world clearly grey
   and the restored world clearly colourful? Is the wave front visible? Is Tiko the right size, on the
   ground, lit and shadowed? Is the story camera framing its subject? Is anything black, magenta, clipped
   or covered by UI?
4. Re-run the acceptance tests A-01 … A-15 from SPEC section 13 that you can run, and note where your
   result differs from `STATUS.md`.

If you cannot run a browser here, say so plainly, do the build and static checks, and ask the owner to run
a short manual checklist that you write for them.

## Step 3 — Decide which mode you are in

- **Mode A — finish (expected):** the build passes and Tier 1 mostly works. Go to Step 4.
- **Mode B — rescue:** the build is broken, or the core mechanic (repair → colour wave) or Story mode does
  not work. Then the fix list in Step 4 is replaced by one goal: get Tier 1 working by the shortest path,
  in SPEC priority order (T1-03, T1-09, T1-08, T1-10, T1-12 first). Rewrite individual modules if that is
  faster than repairing them. Skip all polish. Tell the owner immediately that you are in rescue mode and
  what will be cut.

## Step 4 — Fix list (Mode A)

Write a ranked list of at most **eight** fixes, ordered by what the audience and examiner will notice,
and show it before starting. Typical order of importance:

1. Anything that breaks the demo: errors, a mode that can get stuck, the story not finishing.
2. The signature effect: the look of the restoration wave (front glow, softness, grey palette), and that
   wind, water, sails and flowers visibly respond to it.
3. Story camera framing and pacing (subject in frame, no clipping through geometry, no jumps on hand-over).
4. Tiko: no sliding, no animation pops, correct facing.
5. Shadow quality and overall palette.
6. Performance against SPEC section 12.
7. Missing Tier 2 items, in SPEC order, only if everything above is done.
8. T3-01 ("How it's made" overlay) only if there is clearly time; it helps the presentation more than any
   other extra.

Rules while fixing: open only the files a fix needs; smallest change that solves the problem; no folder
or API restructuring; stack and assets stay as locked in the SPEC; re-run the build and the smoke check
after each fix; commit each fix separately with a clear message; record SPEC deviations in `DECISIONS.md`.
Stop fixing when the list is done or when two hours remain before the presentation, whichever is first.

## Step 5 — Release

1. `npm run build` green, smoke check green, fresh screenshots in `reports/screens/`.
2. Update `reports/STATUS.md` with your own verification results; add `reports/CLAUDE_REPORT.md`
   (environment, what you verified and how, fixes made with commit hashes, what remains unverified or broken).
3. Check `CREDITS.md` against what the build actually ships (`dist/`): only `RobotExpressive.glb` as a
   third-party asset; no stray downloaded files; no runtime request to another origin.
4. Make sure `README.md` has: what the project is, the live URL, how to run (`npm install`, `npm run dev`,
   `npm run build`, `npm run preview`), controls, and a link to the docs below.
5. Commit, tag `v1.0`, push. Confirm the deployed URL shows the new version and passes A-02, A-04, A-07.
6. Create the submission archive: `git archive --format=zip -o clockwork-garden-v1.0.zip v1.0`.

## Step 6 — Documents (write from the real code, after the fixes)

Describe only what exists and what was verified. If a feature is partial or unverified, say so. Do not
copy claims from earlier reports without checking the code or a screenshot.

**`docs/REPORT.md` — the academic project report.** Sections: Abstract · Introduction · Background Study
(real-time rendering in the browser, cel shading, procedural modelling, related interactive stories) ·
Objectives · Methods (architecture: state/actions, the three modes, camera director, story script) ·
Implementation of Computer Graphics Techniques (one subsection per technique: what it is, the maths in two
or three lines, where it is in the code with file and function names, a screenshot reference) · Results
(screenshots, measured draw calls / triangles / fps and the machine they were measured on, acceptance-test
table) · Limitations and Future Work · Conclusion · References (three.js documentation and any source
actually consulted) · Appendix A: asset and licence table from `CREDITS.md` · Appendix B: development
process, including an accurate statement of which AI tools were used for which stage.

**`docs/CG_CONCEPTS.md` — the examiner's map.** A table: concept → where it appears on screen → file and
function → a two-sentence plain-language explanation → the key formula or code line. Cover at least:
scene graph and hierarchical transforms (windmill, gears and their ratios), procedural geometry (lathe,
extrude, displacement), instancing, cel shading and the gradient ramp, the restoration-wave mask maths,
vertex-shader wind, the water shader, GPU particle kinematics, skeletal animation blending, morph targets,
keyframe interpolation and easing, Catmull-Rom camera rails, perspective projection and FOV changes,
shadow mapping and its bias settings, ray-cast picking. Then ten likely examiner questions with short,
correct answers the student can give in their own words.

**`docs/PRESENTATION.md` — the demo plan.** A 5-minute sequence with timings: what to click, what to say,
which graphics concept to name at each moment (use `?repaired=…` URLs to jump to states if useful); a
one-minute version; a fallback plan if the venue has no internet (run `npm run preview` locally — the
build is offline-capable) and if WebGL performs badly on the presentation machine; and a reminder to
record a screen video of the full story beforehand as a last-resort backup.

## Final message to the owner

Give: the final commit hash and tag, the live URL, a table of what is verified versus not, the known
issues to avoid during the demo, and where the three documents are. Nothing else.
