# Decisions log

Record every deviation from SPEC.md here. One entry per decision. Newest at the bottom.

| Date/time | Who (person or agent) | SPEC section | What changed | Why |
|---|---|---|---|---|
| 2026-11-10 | Owner | — | SPEC v1.0 adopted | Starting point |
| 2026-11-10 | Codex | 7.6 | Use `THREE.PCFShadowMap` instead of `PCFSoftShadowMap` | Three.js 0.187.0 logs that `PCFSoftShadowMap` has been removed and silently substitutes `PCFShadowMap`; selecting the supported type directly avoids a runtime warning. |
