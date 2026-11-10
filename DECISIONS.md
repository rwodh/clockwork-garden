# Decisions log

Record every deviation from SPEC.md here. One entry per decision. Newest at the bottom.

| Date/time | Who (person or agent) | SPEC section | What changed | Why |
|---|---|---|---|---|
| 2026-11-10 | Owner | — | SPEC v1.0 adopted | Starting point |
| 2026-11-10 | Codex | 7.6 | Use `THREE.PCFShadowMap` instead of `PCFSoftShadowMap` | Three.js 0.187.0 logs that `PCFSoftShadowMap` has been removed and silently substitutes `PCFShadowMap`; selecting the supported type directly avoids a runtime warning. |
| 2026-11-10 | Owner | 14 / 13 | Cloudflare deployment is already connected to `main`; skip deployment actions and mark A-15 `CUT` for this run | The owner explicitly requested no Vercel use and no deployment step. Pushing to `main` triggers the owner's Cloudflare build independently. |
| 2026-11-10 | Codex | 13 | Do not tag `m3` while T1-16 is outstanding | Firefox and the demonstration laptop are unavailable in this environment, so Tier 1 is not fully verified. Continue Tier 2 per owner's instruction, but retain the evidence gap. |
| 2026-11-11 | Claude Code | 7.1 / 7.3 | Material source colours are now the real restored colours (green meadow, red roof, teal frame…); frozen grey is still derived in-shader from luminance | Previous grey source colours meant machines could never look restored; SPEC maths unchanged |
| 2026-11-11 | Claude Code | 7.6 | Hemisphere light 2.1→1.35, sun 3.1→2.5 | Lit faces were clipping to near-white (washed-out look) |
| 2026-11-11 | Claude Code | 7.3 | Waterfall rewritten as streaked curtain with foam and mist sprites, placed outside the rim | Old version looked unfinished; still procedural, no assets |
| 2026-11-11 | Claude Code | 10 | Start screen shows the garden orbiting with a looping colour-wave preview (shader uniforms only, no state change); HUD hidden until Begin | First impression was flat; preview does not touch `state` or actions |
| 2026-11-11 | Claude Code | 11 | Smoke harness fails on console.error/warning and WebGL/THREE log warnings | Shader compile failure went unnoticed |
| 2026-11-11 | Claude Code | 7.2 / 7.3 / 7.7 | Recorded as not implemented: island noise displacement, water foam ring, per-instance grass colour, instanced flower field | Documented as limitations rather than added late |
