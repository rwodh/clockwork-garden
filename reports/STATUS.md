# Requirement status — SPEC 1.0

Snapshot: m2 implementation at code commit `fe23794`; m2 verification ran on 2026-11-10 using Chrome 157, SwiftShader and WebGL 2. Screenshots are in `reports/screens/`.

| ID | Status | Evidence | Notes |
|---|---|---|---|
| T1-01 | VERIFIED-IN-BROWSER | `npm.cmd run build` passed; preview smoke passed with zero browser errors. | Vite 8.3.7, Three.js 0.187.0. |
| T1-02 | VERIFIED-IN-BROWSER | [m2-01-frozen.png](./screens/m2-01-frozen.png) | Island, underside, sky, clouds, paths, pond and trees visible. |
| T1-03 | VERIFIED-IN-BROWSER | [m2-06-windmill-wave.png](./screens/m2-06-windmill-wave.png), [m2-07-windmill-restored.png](./screens/m2-07-windmill-restored.png) | Toon ramp, frozen grey surfaces, restored colour and moving bright wave front observed; Tiko remains coloured. |
| T1-04 | VERIFIED-IN-BROWSER | m2 repair smoke and wave/restored screenshots | 5,000 instanced blades; sway is masked by the restoration wave in the shader. Detailed outside/inside blade motion comparison remains a visual follow-up. |
| T1-05 | VERIFIED-IN-BROWSER | A-04 smoke: gear speeds `[2.2,-1.1,3.3]`; hub rotated. | Derived ratios are -1/2 and -3 relative to preceding gears. |
| T1-06 | NOT-DONE | Water shader and rising fountain disc are implemented; no life-driven spray emitter exists. | Missing spray prevents claiming T1-06. |
| T1-07 | VERIFIED-IN-BROWSER | A-06 sequence restored greenhouse and finale; m2 finale screenshot. | Door, vent, lamp and planter response are driven by `life[2]`. |
| T1-08 | VERIFIED-IN-BROWSER | A-04/A-06 smoke: model height 1.6, Walking/Punch/ThumbsUp/Dance observed; 19 shadow-casting meshes. | Walk, work, cheer and finale cross-fades observed. |
| T1-09 | NOT-DONE | `repair` and finale ran through `__cg.actions`; reset was not yet browser-verified. | Verify reset and repeated sequence during m3. |
| T1-10 | NOT-DONE | Not implemented. | Story chapters and scripted camera are pending. |
| T1-11 | NOT-DONE | Explore drag works; story hand-over not implemented. | Explore bounds and jump-free hand-over need verification. |
| T1-12 | NOT-DONE | Not implemented. | Interact picking and click dispatch are pending. |
| T1-13 | VERIFIED-IN-BROWSER | [m2-01-frozen.png](./screens/m2-01-frozen.png) | Tiko, windmill and tree shadows visible without obvious striping. |
| T1-14 | VERIFIED-IN-BROWSER | A-04 wave and A-06 finale browser runs; water shader attached to pond/fountain geometry. | Ice/water restoration shader ran without WebGL compile or link errors. |
| T1-15 | NOT-DONE | [m2-04-ui-1280.png](./screens/m2-04-ui-1280.png) and [m2-05-ui-1920.png](./screens/m2-05-ui-1920.png) | Begin/mode/counter UI exists; full controls, credits and loading progress remain incomplete. |
| T1-16 | NOT-DONE | Chrome captures at 1280×720, 1366×768 and 1920×1080. | Firefox and laptop hardware were not tested. |
| T1-17 | VERIFIED-IN-BROWSER | Preview network log contained only same-origin requests. | No external runtime requests observed. |
| T2-01 | NOT-DONE | Not started. | Tier 2 begins after Tier 1. |
| T2-02 | NOT-DONE | Not started. | Tier 2 begins after Tier 1. |
| T2-03 | NOT-DONE | Not started. | Tier 2 begins after Tier 1. |
| T2-04 | NOT-DONE | Not started. | Tier 2 begins after Tier 1. |
| T2-05 | NOT-DONE | Not started. | Tier 2 begins after Tier 1. |
| T2-06 | NOT-DONE | Not started. | Tier 2 begins after Tier 1. |
| T2-07 | NOT-DONE | Not started. | Tier 2 begins after Tier 1. |
| A-01 | VERIFIED-IN-BROWSER | `npm.cmd run build` exited 0. | Build output: 27 modules; JS 717.13 kB (183.56 kB gzip); advisory over 500 kB. |
| A-02 | VERIFIED-IN-BROWSER | `npm.cmd run preview -- --host 127.0.0.1 --port 4174`; smoke observed ready and no errors. | Chrome 157 / SwiftShader / WebGL 2. |
| A-03 | VERIFIED-IN-BROWSER | [m2-01-frozen.png](./screens/m2-01-frozen.png) | Initial surfaces grey; Tiko coloured; grass static before a wave. |
| A-04 | VERIFIED-IN-BROWSER | `CG_M2_ACTION=0 npm.cmd run smoke`; state ended repaired, life 1, radius 9.5, glow 0; Tiko at work spot; two Punches and two sparks. | Wave shot plus fully restored shot saved. |
| A-05 | VERIFIED-IN-BROWSER | Same A-04 smoke; gear speeds `[2.2,-1.1,3.3]`. | B is opposite at half speed; C opposite B at triple speed. |
| A-06 | VERIFIED-IN-BROWSER | `CG_M2_ACTION=sequence npm.cmd run smoke`; action order `[2,0,1]`; all repairs once, finale once, radius 40, sky restore 1. | Driven through `__cg.actions.repair`; Interact click path awaits picking implementation. |
| A-07 | NOT-DONE | Not implemented. | Story mode pending. |
| A-08 | NOT-DONE | Not implemented. | Story pause/restart pending. |
| A-09 | NOT-DONE | Not implemented. | Camera hand-over pending. |
| A-10 | NOT-DONE | Not implemented. | Picking/drag distinction pending. |
| A-11 | VERIFIED-IN-BROWSER | [m2-01-frozen.png](./screens/m2-01-frozen.png) | Shadows from Tiko, windmill and trees visible in reviewed screenshot. |
| A-12 | VERIFIED-IN-BROWSER | UI captures at 1280×720 and 1920×1080. | Chrome / SwiftShader. |
| A-13 | VERIFIED-IN-BROWSER | m2 preview request log. | All requests stayed on `127.0.0.1:4174`. |
| A-14 | NOT-DONE | Fully restored renderer sample: 170 calls, 83,238 triangles, 7 FPS at 1366×768 in SwiftShader. | Calls exceed 150; software FPS is not a target laptop measurement. Optimization and real hardware check remain. |
| A-15 | NOT-DONE | No deployed URL. | Deploy and verify after Tier 1. |
