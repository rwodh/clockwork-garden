# Requirement status — SPEC 1.0

Snapshot: milestone m1 work based on `971c05e`; code is locally implemented and m1 acceptance checks have been run in headless Chrome 157 with SwiftShader/WebGL 2. No code commit/tag has been created yet.

| ID | Status | Evidence | Notes |
|---|---|---|---|
| T1-01 | VERIFIED-IN-BROWSER | `npm install`, `npm run build`, `npm run dev`, and `npm run preview` passed; headless browser reported no errors over 30 seconds. | Vite 8.3.7, Three.js 0.187.0. |
| T1-02 | VERIFIED-IN-BROWSER | [m1-01-frozen.png](./screens/m1-01-frozen.png) | Bounded island, underside, sky, clouds, paths, pond and trees are visible. |
| T1-03 | NOT-DONE | Not implemented | Restoration shader/wave and cel-shaded world restoration remain for m2. |
| T1-04 | NOT-DONE | 5,000 instances visible in m1 screenshot | Restoration-gated vertex wind is not implemented. |
| T1-05 | NOT-DONE | Static windmill visible in m1 screenshot | Windmill hierarchy/gear outline exists; derived animated ratios and response are not implemented. |
| T1-06 | NOT-DONE | Static lathe fountain visible in m1 screenshot | Rising water and spray are not implemented. |
| T1-07 | NOT-DONE | Static greenhouse visible in m1 screenshot | Hinged door/vent, responsive lamp and plants are incomplete. |
| T1-08 | NOT-DONE | Smoke confirms GLB height 1.60, Idle running, 19 shadow-casting meshes | Walking, work/cheer/dance actions and cross-fades remain incomplete. |
| T1-09 | NOT-DONE | Not implemented | `repair` and `finale` are placeholders; reset only clears shared state/tweens. |
| T1-10 | NOT-DONE | Not implemented | Story chapters, scripted shots and controls remain incomplete. |
| T1-11 | NOT-DONE | Smoke drag changed camera position | Explore orbit works; story hand-over and bound checks are not fully tested. |
| T1-12 | NOT-DONE | Not implemented | Picking and interaction remain incomplete. |
| T1-13 | VERIFIED-IN-BROWSER | [m1-01-frozen.png](./screens/m1-01-frozen.png) | Sun shadows from the robot, windmill and trees are visible with no obvious acne in the reviewed frame. |
| T1-14 | NOT-DONE | Not implemented | Custom water shader remains incomplete. |
| T1-15 | NOT-DONE | Partial UI in [m1-04-ui-1280.png](./screens/m1-04-ui-1280.png) | Loading screen, mode selector and counter exist; story controls, credits and full UI remain incomplete. |
| T1-16 | NOT-DONE | Chrome SwiftShader screenshots at 1280×720 and 1920×1080 | Firefox and laptop hardware were not tested. |
| T1-17 | VERIFIED-IN-BROWSER | Smoke captured all HTTP requests from dev and preview; all used the local site origin. | No external runtime requests observed. |
| T2-01 | NOT-DONE | Not started | Tier 2 not started. |
| T2-02 | NOT-DONE | Not started | Tier 2 not started. |
| T2-03 | NOT-DONE | Not started | Tier 2 not started. |
| T2-04 | NOT-DONE | Not started | Tier 2 not started. |
| T2-05 | NOT-DONE | Not started | Tier 2 not started. |
| T2-06 | NOT-DONE | Not started | Tier 2 not started. |
| T2-07 | NOT-DONE | Not started | Tier 2 not started. |
| A-01 | BUILDS-ONLY | `npm install` and `npm run build` exited 0. | Started from the seed checkout; package lock was created during install. |
| A-02 | VERIFIED-IN-BROWSER | Preview on `127.0.0.1:4173`; Begin clicked by CDP; `__cg.ready` true and no console errors for 30 seconds. | SwiftShader WebGL 2. |
| A-03 | VERIFIED-IN-BROWSER | [m1-01-frozen.png](./screens/m1-01-frozen.png) | Frozen world is grey; Tiko is colored; grass is static in m1. |
| A-04 | NOT-DONE | Not implemented | Repair action is a placeholder. |
| A-05 | NOT-DONE | Not implemented | Gear animation is not implemented. |
| A-06 | NOT-DONE | Not implemented | Interact-mode picking and repairs are not implemented. |
| A-07 | NOT-DONE | Not implemented | Story mode is not implemented. |
| A-08 | NOT-DONE | Not implemented | Pause/restart story controls are not implemented. |
| A-09 | NOT-DONE | Not implemented | Story hand-over and orbit bounds were not checked. |
| A-10 | NOT-DONE | Not implemented | Interact picking is not implemented. |
| A-11 | VERIFIED-IN-BROWSER | [m1-01-frozen.png](./screens/m1-01-frozen.png) | Robot, windmill and tree shadows are visible in the screenshot. |
| A-12 | VERIFIED-IN-BROWSER | [m1-04-ui-1280.png](./screens/m1-04-ui-1280.png), [m1-05-ui-1920.png](./screens/m1-05-ui-1920.png) | Canvas and UI captured at both specified viewport sizes. |
| A-13 | VERIFIED-IN-BROWSER | Headless network log from dev and preview | All observed page requests stayed on the local origin. |
| A-14 | NOT-DONE | `renderer.info`: 135 calls, 81,758 triangles; headless reading 11 fps at 1366×768 | Restored state does not exist; software FPS is not representative of laptop GPU performance. |
| A-15 | NOT-DONE | No deployment | Deploy after Tier 1 is complete. |
