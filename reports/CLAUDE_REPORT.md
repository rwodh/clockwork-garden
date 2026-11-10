SPEC version: 1.0   Start: `e1b7b60` (code identical to tag `m4` / `2f46dad`; the only difference is the docs-only CLAUDE.md commit)   Date: 2026-11-11   Agent: Claude Code (Claude Sonnet 5.5)

# The Clockwork Garden — final review report

## Environment

Windows 11, Node v24.22.0, Chrome 157.0.8103.39 headless with SwiftShader (software WebGL 2). `npm ci` + `npm run build` for every check, preview served by `vite preview` on 127.0.0.1:4173. Headless capture used a small CDP script (kept outside the repo) plus the repository's `scripts/smoke.mjs`. No hardware GPU, no Firefox, and not the presentation laptop. Mode A (finish): the build passed and Tier 1 worked, so no rescue was needed.

## What I verified independently, and how

- Build exits 0 (744.5 kB JS, 193 kB gzip).
- Smoke, full run (`CG_M3_INTERACT=1 CG_M3_STORY=1 CG_T2_03=1 CG_T2_06=1`): exit 0. Story 95.58 s ends in Explore; pause/restart/chapter jump/hand-over delta ≈ 5e-15/orbit bounds; Interact click order [2,0,1] and Reset; flower, bird, lantern; quality fallback; URL parameters; no browser errors; no off-origin requests.
- Smoke `CG_M2_ACTION=0` (A-04/A-05) and `CG_M2_ACTION=sequence` (A-06): exit 0.
- Own screenshots of the start screen (1366×768 and 390×800), frozen, partly restored (windmill wave mid-flight), fully restored, and Story at about 9, 16, 28, 37, 45, 53, 61, 69 and 76 s of story time (chapter and repair state logged). I looked at them as an audience would.
- Console review: **found** a shader compile error that previous reports missed (see Fix 1). After the fixes, 0 console errors/warnings across all my runs.
- `dist/` check: only `RobotExpressive.glb` (sha256 identical to the upstream file), built JS/CSS, `index.html`, `favicon.svg`; no `http` fetch targets in the bundle other than text in the credits.

## Findings that differ from earlier reports

- STATUS/CODEX claimed water shaders "compiled and ran". They did not: `float active` is a reserved word in GLSL, so the pond and fountain water never rendered. The smoke harness only recorded exceptions and `Log` errors, not `console.error`.
- STATUS said Story/Interact fully verified; true, but two visible UI bugs were not noticed: an empty dark pill at screen centre in every frame, and a stale Explore hint during Story.

## Fixes made (branch `feat/final-polish`, merged to `main`)

| # | Commit | Fix |
|---|---|---|
| 1 | `1fc4cb6` | Water shader compile error; sRGB output (`colorspace_fragment`) for sky and water, which also fixed the neon orange sky |
| 2 | `872c2fa` | Real restored palette (meadow green, red roof, cream plaster, teal greenhouse, brass gears, brown trunks), calmer lights (hemisphere 2.1→1.35, sun 3.1→2.5), wider sky gradient. Frozen grey is still derived in-shader |
| 3 | `9d6506f` | Waterfall: streaked noise curtain, foam crest and base, mist sprites, ice until restored, placed outside the rim |
| 4 | `2c2e108` | Start screen: gradient overlay over the live, orbiting garden with a looping colour-wave preview (shader uniforms only), clearer title, amber Begin button; HUD hidden until Begin |
| 5 | `02d4501` | Hover pill hidden; Story hint hidden; smoke harness fails on console.error/warnings |
| 6 | `4823d88` | README, `docs/REPORT.md`, `docs/CG_CONCEPTS.md`, `docs/PRESENTATION.md`, STATUS (Known issues), DECISIONS, fresh screenshots |

## Not fixed (listed under "Known issues" in `reports/STATUS.md`)

Target-laptop fps unmeasured; Firefox untested; draw calls 149/150; chapter-4 shot shows the roof; jagged thin-object shadow edges; FOV not reset after Story (from code only); waterfall slightly detached from the cone; spec deviations (no terrain displacement, foam ring, grass colour variation, flower field); constant walk speed vs animation (unmeasured).
I did not try the optional T3-01 "How it's made" overlay: draw calls are at the budget limit and the demo is the priority.

## Not verified

- Frame rate on any real GPU, including the presentation laptop.
- Firefox, Safari, Edge, touch devices.
- Visual quality of Story shots between the sampled times (I sampled about every 8 s of story time, not every frame).
- Cloudflare deployment result: see the final message of this session for the live-URL check.

## Deployment

Pushed `feat/final-polish` (preview build) and fast-forwarded `main` (production) as the task and CLAUDE.md allow. Cloudflare Pages served the new bundle (`index-35EW6-x3.js`, identical hash to my local build) within about 1–2 minutes. On https://clockwork-garden.pages.dev/ I ran: A-02 (no errors, no console/shader warnings, requests only to the site origin) and A-04 (`repair(0)` repaired the windmill, wave radius 9.5). **A-07 on the live URL was not run to the end** (software rendering is too slow for a 95 s story in my time budget; Story was running correctly at chapter 2 after 17 s of story time). The same bundle passed the full 95.58 s Story locally. Tag `v1.0` was created on the final commit and pushed.

## Open risks

1. The presentation laptop's real fps (budget ≥ 50 fps) is unknown; do a dry run.
2. Draw calls at 149/150: any added feature needs merging elsewhere.
3. The start-screen preview and waterfall use extra shader work; SwiftShader cannot show their GPU cost.
