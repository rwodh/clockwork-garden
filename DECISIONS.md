# Decisions log

Record every deviation from SPEC.md here. One entry per decision. Newest at the bottom.

| Date/time | Who (person or agent) | SPEC section | What changed | Why |
|---|---|---|---|---|
| 2026-11-10 | Owner | — | SPEC v1.0 adopted | Starting point |
| 2026-11-10 | Codex | 7.6 | Use `THREE.PCFShadowMap` instead of `PCFSoftShadowMap` | Three.js 0.187.0 logs that `PCFSoftShadowMap` has been removed and silently substitutes `PCFShadowMap`; selecting the supported type directly avoids a runtime warning. |
| 2026-11-10 | Owner | 14 / 13 | Cloudflare deployment is already connected to `main`; skip deployment actions and mark A-15 `CUT` for this run | The owner explicitly requested no Vercel use and no deployment step. Pushing to `main` triggers the owner's Cloudflare build independently. |
| 2026-11-10 | Codex | 13 | Do not tag `m3` while T1-16 is outstanding | Firefox and the demonstration laptop are unavailable in this environment, so Tier 1 is not fully verified. Continue Tier 2 per owner's instruction, but retain the evidence gap. |
