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
| 2026-11-11 | Claude Code | 9 | Chapter 4 greenhouse shots re-pathed so the camera never rises through the roof (STATUS #12) | Camera passed through/above the roof; durations and look targets unchanged |
| 2026-11-11 | Claude Code | 9 | Story walks are covered by follow (tracking) shots during `repair(id)`: 6.2 m behind, 4.2 m up, FOV 46, ending on arrival; close-ups only briefly at the punches; chapter openers re-aimed; follow-on shots blend in | SPEC 9 asks for tracking shots; v1.0 (and m4, same code) filmed machines while Tiko walked off-screen |
| 2026-11-11 | Claude Code | 9 | Chapter 4 "through the glass" shot is filmed from outside over Tiko's shoulder during the repair instead of from inside before it | Keeps Tiko and the lamp in one frame and avoids flying through the greenhouse |
| 2026-11-11 | Claude Code | 7.2 / 7.4 | Fountain repair has three phases inside `repair(1)`: spray (first hit), fill (water rises inside the rim, 1.1 s), complete (overflow ring + glow as water-shader uniforms, then the shared wave). Water disc now stops at y 0.68 inside the rim instead of 1.02 above it | Owner request; one path for Story and Interact |
| 2026-11-11 | Claude Code | 7.4 | Spray emitter origin 0.58 → 0.72 and `renderOrder` 1 | The water disc hid the spray once the water shader compiled |
| 2026-11-11 | Claude Code | 9 | Chapter III closing high shot 6 s → 4.5 s | `repair(1)` is 1.5 s longer; keeps chapter IV start and Story length unchanged |
| 2026-11-11 | Claude Code | 8 (T2-05/A-08) | Story pause stops the scene clock for tweens (waves, fountain phases, finale) and the spray, not only Tiko and the story clock | Pause must freeze every phase |
| 2026-11-11 | Claude Code | 11 | `window.__cg.fountain` (phase, level, spray, ring, glow, history); smoke checks fountain phase order, ignored clicks, pause, jump, Reset, roof clearance and Tiko-in-frame; hand-over check made race-free; sequence wait 300 s | Test hooks for the new behaviour |
| 2026-11-11 | Claude Code | 9 (ch. I) | Chapter I re-shot: 7.5 s sine-eased 60° arc at 24 m, 5 s crane to a 7.8 m medium shot with the windmill behind Tiko, slow drift while he stands, follow shot for the walk (was 8 s arc + 5 s crane to a front close-up, then a parked camera) | Owner feedback after the preview: odd movement and camera in chapter I |
| 2026-11-11 | Claude Code | 7.5 | Sitting held as a clamped pose; Standing played at half speed (0.84 s); Tiko turns toward the windmill (≈1.3 s) before walking; the 1 s idle wait removed | The 0.42 s Sitting/Standing clips looped or vanished; he turned while already walking |
| 2026-11-11 | Claude Code | 7.5 | Chapter I walk at 1.2 m/s (Walking clip's measured stance-foot speed); repair walks keep 2.2 m/s | Stops foot sliding in chapter I without changing chapters II–IV or Interact timing |
| 2026-11-11 | Claude Code | 9 (ch. II) | Chapter II opening shot starts where the chapter I follow ends and blends in (blend 1 s) | Removes the hard cut into chapter II (approved plan step 6); shot length unchanged |
| 2026-11-11 | Claude Code | 9 | Chapter I is 18.4 s (was 17.3 s); later chapter starts move by +1.1 s; Story 96.7 s | Within the owner's 17.3 ± 2 s and 90–130 s limits |
| 2026-11-11 | Claude Code | 10 / T1-15 | Credits panel renders CREDITS.md (still the single source) to HTML with a small hand-written converter (`src/ui/markdown.js`: headings, paragraphs, lists, pipe tables, inline code, links; all text HTML-escaped); tables with more than three columns are shown as cards; links open in a new tab with `rel="noopener"` | The panel showed raw Markdown; no new dependency |
| 2026-11-11 | Claude Code | 10 | Esc and a click on the backdrop close the Credits panel; focus moves to the close button on open and back to the Credits button on close | Esc did not work before; keyboard use |
