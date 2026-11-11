# CLAUDE.md — The Clockwork Garden

Claude Code reads this file automatically. Keep it short and current.

## What this is
A browser 3D animated story world for a Computer Graphics course (owner: Anu).
Tiko, a small robot (RobotExpressive.glb, CC0), restores a frozen clockwork garden:
windmill, fountain, greenhouse, then a finale. Three modes share one world:
Story (scripted camera + timeline), Explore (bounded OrbitControls), Interact (click machines).
Story and Interact both call the same repair(id) action. Do not fork that logic.

## Stack (pinned, do not change without a DECISIONS.md entry)
- three 0.187.0, WebGLRenderer only (no WebGPU, no TSL, no node materials)
- vite 8.3.7, base './', Node >= 20.19 (.nvmrc = 22)
- Plain JavaScript (ES modules) and GLSL injected via onBeforeCompile
- No other runtime dependencies. No physics engine. No post-processing unless DECISIONS.md allows it.

## Commands
- npm install
- npm run dev        (local dev server)
- npm run build      (must pass before every push; output dist/)
- npm run preview    (serve dist/)
- Smoke/headless checks: see scripts/ and reports/STATUS.md for what exists.
- Debug URL params: ?mode=story|explore|interact, ?repaired=..., ?autostart, ?ui=0, ?cam=, ?tree=0, ?wind=1 (wind arrows), ?quality=high|low, ?audio=0 (no sound)
- Screenshots: node scripts/shot.mjs <url> <out.png> [waitMs] [js]
- Test hooks live on window.__cg

## Source of truth
1. SPEC.md — locked design (world positions, story beats, acceptance tests)
2. DECISIONS.md — every change to the spec, one row each
3. reports/STATUS.md — what is verified, what is not
4. EXPANSION.md (when present) — the approved roadmap for new stages and features

If code and SPEC disagree, report it; do not silently change SPEC.

## Deployment
Cloudflare Pages, connected to GitHub rwodh/clockwork-garden.
Push to main = production deploy. Push to any other branch = preview deploy.
Never use Vercel or Netlify. Never add server functions.

## Working rules
- main must always build and run. It is what gets presented.
- Tags: v1.0 = presentation build. Never move or delete existing tags.
- New work goes on a branch named feat/<short-name>, one feature per branch.
- One AI writes at a time. Commit small, with clear messages.
- Never claim something works unless you built it and saw it run
  (headless screenshot, smoke script, or explicit statement that only the build was checked).
- Assets: only CC0 or self-made/procedural. Every new asset gets a CREDITS.md row with source URL and licence.
  Prefer procedural geometry and shaders; that is also what earns Computer Graphics marks.
- Performance budget: 60 fps target on an integrated-GPU laptop. Bundle now about 810 kB (216 kB gzip);
  do not add more than about 150 kB gzip per feature without saying why.
- Keep window.__cg hooks and URL params working; extend them for new features.

## When finishing a task
Update reports/STATUS.md and DECISIONS.md, push the branch, and end with:
branch, commits, what was verified and how, what was not verified, preview URL if known, open risks.
