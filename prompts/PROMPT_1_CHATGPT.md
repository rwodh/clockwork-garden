# PROMPT 1 — First-draft generator (paste into ChatGPT)

You are a senior graphics engineer who writes production Three.js and GLSL. You are writing the **first
draft** of a small browser project called **The Clockwork Garden**. Your output will be unzipped into an
existing git repository and then handed to a second engineer (an agent with a real build environment) who
will run it, fix it and finish it. Your job is to give that engineer the most complete, most correct,
least surprising codebase you can in **one delivery**.

The complete technical specification is included below, after the line `=== SPEC.md ===`. It is the single
source of truth. Read all of it before writing anything. Follow its locked sections exactly: stack and
versions (section 2), repository layout (3), world layout (4), architecture (6) and the garden-material
design (7.1). Do not substitute libraries, do not restructure folders, do not rename things.

## What to deliver

A single ZIP file named `clockwork-garden-draft.zip` containing real, complete project files:

- `package.json`, `vite.config.js`, `index.html`, `README.md`
- everything under `src/` listed in SPEC section 3 that is needed for **Tier 1** (section 8)
- `reports/CHATGPT_REPORT.md` (format below)

Do **not** include: `SPEC.md`, `CREDITS.md`, `DECISIONS.md`, `.gitignore`, `node_modules`, `dist`, or the
robot model. `public/models/RobotExpressive.glb` already exists in the repository; just load it from
`./models/RobotExpressive.glb` (relative URL, because `base` is `'./'`).

If you can create files and a ZIP in your environment, do that and give me the download link.
If you cannot create a ZIP, say so in your first sentence, then output every file in full, one fenced code
block per file, each preceded by a line `### FILE: <path>`, in the order of the manifest. Do not summarise,
shorten or skip any file in either case.

## Scope and order of work

1. Implement **all of Tier 1 (T1-01 … T1-17)**. This is the whole job.
2. Only if Tier 1 is completely written, add Tier 2 items in the listed order. Do not touch Tier 3.
3. If you are running out of output budget, finish and deliver a smaller number of **complete** modules
   rather than many partial ones, and say exactly what is missing in the report.

Priority inside Tier 1 if you must choose: garden material and restoration wave (T1-03) → state/actions
(T1-09) → Tiko (T1-08) → island and vegetation (T1-02, T1-04) → machines (T1-05…07) → story and camera
(T1-10, T1-11) → picking (T1-12) → water, UI and the rest.

## Hard rules

- **No placeholders.** No `// TODO`, no `/* implement later */`, no empty function bodies, no "left as an
  exercise", no pseudo-code. If something is not implemented, leave it out entirely and list it in the report.
- Every `import` must resolve to a file you deliver or to `three` / `three/addons/...` as shipped in
  `three@0.187.0`. Before finishing, list every import in every file and confirm its target exists and
  exports that name.
- Use only `THREE.WebGLRenderer` and classic materials. No `three/webgpu`, no TSL, no node materials.
- Only one runtime dependency: `three` at exactly `0.187.0`. `vite` at exactly `8.3.7` as a devDependency.
- All tunable numbers live in `src/config.js`, using the values of SPEC section 4.
- Shaders: write GLSL for WebGL2 as Three.js expects it inside `ShaderMaterial` / `onBeforeCompile`
  (`varying`/`attribute` keywords and `gl_FragColor` are correct there; do not add `#version`).
  Declare every uniform, varying and attribute you use. Array uniforms of length 4 exactly as in section 7.1.
- In `onBeforeCompile`, verify that every string you `.replace()` actually occurs in the `meshtoon` shader
  (`#include <common>`, `#include <begin_vertex>`, `#include <opaque_fragment>`), and make the code throw a
  clear `console.error` if a replacement did not change the shader source.
- Implement the verification hooks of section 11 (`window.__cg` and the URL parameters) — the next
  engineer's testing depends on them.
- Story mode and Interact mode must both go through `actions.repair(id)` (section 6.1). No second code path.
- Plain DOM/CSS UI. No external fonts, no CDN, no network requests at runtime.
- Comment the graphics code for a reader who will be examined on it: each shader and each geometry
  generator gets a short header comment saying which Computer Graphics concept it demonstrates and how.

## Honesty requirements

You almost certainly cannot run a browser with WebGL, and you may not be able to run `npm install`.
Do not claim the project runs unless you actually ran it. State in the report exactly what you executed
(for example a syntax check) and what you did not.

`reports/CHATGPT_REPORT.md` must contain:

1. `SPEC version: 1.0` and the date/time.
2. **Environment:** what you could and could not execute.
3. **Manifest:** every file delivered, with its line count.
4. **Requirement table:** every Tier 1 ID with `WRITTEN-UNVERIFIED`, `PARTIAL` or `NOT-WRITTEN`, plus one
   line pointing to the file and function that implements it.
5. **Risk list:** the 10 places most likely to be wrong at runtime (shader compile errors, wrong chunk
   names, animation clip handling, hand-over between camera modes…), each with the file and what to check.
6. **Deviations** from the SPEC, if any, with reasons.

## Before you answer, self-review

Walk through this start-up path in your head and fix anything that breaks it: `index.html` loads
`src/main.js` → renderer and scene are created → GLB loads through `GLTFLoader` with a `LoadingManager`
→ world is built → `window.__cg.ready = true` → Begin → Story mode runs Chapter 1 → `repair(0)` →
wave uniforms change → the material shows colour. Then check: no circular import that reads a value at
module-evaluation time; no use of a variable before it is assigned; every `update(dt, t)` is registered
with the loop; every event listener is attached once.

Now write the project.

=== SPEC.md ===

# The Clockwork Garden — Technical Specification

**SPEC version: 1.0 (2026-11-10)** · Deadline: demo on 2026-11-11 · Owner: Anuruddha Saha

This file is the **single source of truth** for every person and AI agent working on this project.

- If a prompt, a report or existing code disagrees with this file, **this file wins**.
- Nobody changes the locked sections (2, 3, 4, 6, 7.1) silently. If a locked decision must change because it
  is technically impossible, make the smallest change and record it in `DECISIONS.md` (date, what, why).
- Every report must state the SPEC version it was written against and the git commit it describes.
- Requirement IDs (`T1-03`, `A-07`…) are stable. Reports refer to requirements by ID.

---

## 1. Product summary

A browser-based, wordless, cartoon-styled 3D experience on one small floating garden island.
The garden starts **grey, frozen and still**. A small robot, **Tiko**, repairs three machines — the
**windmill**, the **fountain** and the **greenhouse**. Each repair sends a visible **wave of colour and
motion** outward from that machine. After the third repair a final wave restores the whole island.

Three modes over **one shared world state**:

| Mode | Camera | Input | What happens |
|---|---|---|---|
| **Story** | scripted, cinematic | play / pause / restart only | the ~110 s story plays by itself |
| **Explore** | free orbit / pan / zoom (bounded) | hover shows labels; clicks do not change the world | look around the world in whatever state it is in |
| **Interact** | free orbit / pan / zoom (bounded) | hover highlight + click | clicking a machine makes Tiko walk over and repair it; small objects react |

This is a **Computer Graphics course project**. The graphics techniques in section 7 must be implemented
in this codebase (not hidden inside a library) and must be easy to point to during the presentation.

## 2. Stack and versions (LOCKED)

| Item | Decision |
|---|---|
| Language | JavaScript, ES modules. No TypeScript. No framework (no React/Vue). |
| 3D library | `three` **exactly `0.187.0`** (npm). Import core from `'three'`, add-ons from `'three/addons/...'`. |
| Renderer | **`THREE.WebGLRenderer` only.** Do NOT use `three/webgpu`, `three/tsl`, node materials or WebGPURenderer. |
| Shaders | GLSL, as JS template strings or `.glsl` files imported with Vite's `?raw`. |
| Build tool | `vite` **exactly `8.3.7`** (devDependency). Node `^20.19.0 || >=22.12.0`. |
| Runtime dependencies | `three` only. |
| Forbidden | GSAP, physics engines, state libraries, UI kits, CSS frameworks, CDN scripts/fonts, any network request at runtime. The built site must work **offline** from `dist/`. |
| Dev-only (optional) | One browser-automation package for the smoke test (`playwright` or `puppeteer`) is allowed as a devDependency if the environment can install it. Not required. |
| `vite.config.js` | `base: './'` (so the build works on Vercel, Netlify, GitHub Pages and from a local preview). |
| npm scripts | `dev` → `vite`, `build` → `vite build`, `preview` → `vite preview`, `smoke` → `node scripts/smoke.mjs` (optional). |

## 3. Repository layout (LOCKED)

```
SPEC.md  CREDITS.md  DECISIONS.md  README.md  package.json  vite.config.js  index.html  .gitignore
public/models/RobotExpressive.glb        (already in the repo — do not replace, do not re-download)
src/
  main.js                 bootstrap: renderer, scene, loop, resize, wiring. Keep under ~150 lines.
  config.js               ALL tunable numbers: layout positions, radii, durations, colours, counts.
  core/
    state.js              world state object + tiny event emitter (on/emit).
    actions.js            repair(id), finale(), resetWorld(), setMode(mode). The ONLY place that mutates state.
    tween.js              tween(target, key, to, seconds, ease) + easing functions; advanced by the main loop.
    loop.js               clock, delta clamp, update list.
  gfx/
    gardenMaterial.js     makeGardenMaterial() + shared uniforms + GLSL injection (section 7.1).
    toonRamp.js           generated gradient-map DataTexture for cel shading.
    water.js              water ShaderMaterial (section 7.3).
    sky.js                sky dome ShaderMaterial + clouds.
    particles.js          GPU particle systems: sparks, fountain spray, petals (section 7.4).
    lights.js             sun (shadow-casting), hemisphere fill, greenhouse lamp.
  world/
    island.js             terrain top, rock underside, rocks, paths, pond.
    vegetation.js         instanced grass, instanced flowers, procedural trees.
    windmill.js           tower, cap, hub, sails, gear train (hierarchy).
    fountain.js           lathe-profile basins, water discs, spray emitter.
    greenhouse.js         frame, glass, door/vent hinges, planters, lamp.
    critters.js           (T2/T3) bird, butterflies on Catmull-Rom paths.
    layout.js             builds everything, registers interactables, returns handles.
  actors/
    tiko.js               load GLB, material conversion, animation state machine, walkTo(), expressions.
  camera/
    director.js           scripted shots (curves, look-at, FOV, eases, blends).
    explore.js            OrbitControls setup + bounds; hand-over to/from the director.
  story/
    script.js             the chapter/cue list (section 9) written as data + one async runner.
  interact/
    picking.js            Raycaster, hover, click dispatch, highlight.
  ui/
    ui.js  ui.css         DOM overlay: loading screen, mode switch, story controls, chapter card, labels, credits.
    debug.js              (T3) "How it's made" overlay; also owns window.__cg (section 11).
scripts/smoke.mjs         (optional) headless smoke test + screenshots.
reports/                  STATUS.md, per-agent reports, screens/*.png
docs/                     (final stage) REPORT.md, CG_CONCEPTS.md, PRESENTATION.md
```

Naming: files `camelCase.js`; classes `PascalCase`; functions/variables `camelCase`; constants in
`config.js` `UPPER_SNAKE`; GLSL uniforms `uName`, varyings `vName`, custom attributes `aName`.
Each `world/*.js` exports `create<Thing>(ctx)` returning `{ group, update(dt, t), ...handles }`.

## 4. World layout and units (LOCKED — values live in `config.js`)

Right-handed, **Y up**, 1 unit ≈ 1 metre. Island top surface is the plane **y = 0**, centred on the origin.

| Thing | Value |
|---|---|
| Island radius | 14 (walkable/planted radius 13) |
| Tiko height | scale the loaded model uniformly so its bounding-box height = **1.6** |
| Tiko start / hub point | `S = (0, 0, 1)` |
| Machine 0 — Windmill | base at `W = (-7.5, 0, -3.0)`, work spot `(-5.6, 0, -1.6)`, tower height 6 |
| Machine 1 — Fountain | centre `F = (6.5, 0, -4.0)`, work spot `(4.6, 0, -2.9)`, outer basin radius 1.8 |
| Machine 2 — Greenhouse | centre `G = (0.5, 0, 7.5)`, footprint 5 × 3.6, work spot `(0.5, 0, 5.0)` |
| Pond | centre `(3.5, 0, 3.0)`, radius 2.4 |
| Wave sources | index 0,1,2 = the machines' positions; index 3 = finale at `(0, 0, 0)` |
| Wave end radius | machines: **9.5**; finale: **40** |
| Wave duration | machines: 3.5 s; finale: 5 s; wave edge softness 1.5 |
| Tiko walk speed | 2.2 units/s; turn by slerp toward heading |

Tiko walks in straight segments: current position → hub `S` → target work spot (skip the hub if the
straight line does not pass within 2.5 of another machine). No pathfinding, no physics, no collisions.

## 5. Asset inventory

| Asset | Path | Source | Licence | Notes (verified 2026-11-10) |
|---|---|---|---|---|
| Tiko | `public/models/RobotExpressive.glb` | three.js repo `examples/models/gltf/RobotExpressive/` | **CC0 1.0** — model by Tomás Laulhé (Quaternius), modifications by Don McCurdy | 463,988 bytes; sha256 `047f5e5f…f6f319`; no textures; 3 materials (`Grey`, `Main`, `Black`); skinned |

Verified animation clip names (exact strings): `Idle`, `Walking`, `Running`, `Dance`, `Death`, `Sitting`,
`Standing`, `Jump`, `Yes`, `No`, `Wave`, `Punch`, `ThumbsUp`, `WalkJump`.
Verified morph targets on the `Head` meshes: `Angry`, `Surprised`, `Sad`.

**Everything else is built procedurally in code** (geometry from Three.js primitives, `LatheGeometry`,
`ExtrudeGeometry`, merged geometries; colours from `config.js`; textures, if any, generated at runtime on a
canvas or `DataTexture`). **Do not add any other downloaded model, texture, font, image or audio file.**
If an agent believes another third-party asset is essential, it must stop and ask the owner, and the asset
must be CC0 with its source recorded in `CREDITS.md`.

## 6. Architecture (LOCKED)

### 6.1 State and actions

```js
// core/state.js
state = {
  mode: 'story' | 'explore' | 'interact',
  repaired: [false, false, false],     // windmill, fountain, greenhouse
  busy: false,                         // a repair/finale sequence is running
  finaleDone: false,
  waveRadius: [0, 0, 0, 0],            // mirrors the shader uniform
  waveGlow:   [0, 0, 0, 0],            // 1 while a wave front is travelling, tweened to 0 after
  life: [0, 0, 0],                     // 0..1 per machine: drives sail speed, water flow, lamp/flowers
  storyPlaying: false, chapter: 0,
}
```

`core/actions.js` is the only module allowed to mutate `state`:

- `repair(id)` → `Promise`. No-op if `repaired[id]` or `busy`. Sequence: `busy = true` → Tiko `walkTo(workSpot[id])`
  → faces the machine → plays `Punch` twice with a spark burst on each hit → `repaired[id] = true` →
  tween `waveRadius[id]` 0 → 9.5 (3.5 s, ease-out) with `waveGlow[id] = 1`, and tween `life[id]` 0 → 1 (2.5 s)
  → Tiko plays `ThumbsUp` → `busy = false` → if all three repaired and not `finaleDone`, `await finale()`.
- `finale()` → tween `waveRadius[3]` 0 → 40 (5 s), Tiko plays `Dance`, sky reaches full colour, `finaleDone = true`.
- `resetWorld()` → everything back to the frozen start, Tiko at `S`, all tweens cancelled.
- `setMode(mode)` → switches camera ownership and input (6.2). Does not change `repaired`.

**Story mode and Interact mode both call the same `repair(id)`.** The story script never animates a machine
or a wave directly. This is what keeps the three modes consistent.

### 6.2 Modes

- `story`: the camera director owns the camera; OrbitControls disabled; picking disabled.
  Starting Story always calls `resetWorld()` first, then runs the script from Chapter 1.
- `explore`: OrbitControls own the camera; picking shows hover labels only.
- `interact`: OrbitControls own the camera; picking with highlight; clicks call `repair(id)` or a small reaction.
- Leaving Story mid-way: the script runner stops issuing cues (use a run-token checked after every `await`);
  an in-flight `repair` is allowed to finish. OrbitControls start from the current camera pose
  (`controls.target` = the director's current look-at point) — **no camera jump**.
- When the story ends, hold the final shot 3 s, then switch to `explore` and show a hint.

### 6.3 Camera

- Director shots are data: `{ dur, pos: [p0, p1, …] | { from, to }, look: Vector3 | 'tiko' | objectName, fov: [a, b], ease, blend }`.
  Positions with 3+ points go through `THREE.CatmullRomCurve3`; orientation follows a smoothed look-at
  point (lerp the target, then `camera.lookAt`). `blend` seconds (default 0.8) cross-fades from the previous
  shot's pose; `blend: 0` is a hard cut.
- Explore bounds: `enableDamping`; `minDistance 6`, `maxDistance 42`; `maxPolarAngle 1.45` (never under the
  island); after every controls update clamp `controls.target` to radius ≤ 10 and y in [0, 6].
- Perspective camera, base FOV 42°, near 0.1, far 500. Story push-ins may animate FOV between 30° and 50°.

### 6.4 Main loop

One `requestAnimationFrame` loop. `dt` clamped to 0.05 s. Order per frame: tweens → story runner → Tiko →
world updates → camera (director or controls) → picking → copy `state.waveRadius/waveGlow` and time into the
shared uniforms → render. Pausing Story freezes the story clock and Tiko's mixer but not ambient motion.

## 7. Graphics requirements

### 7.1 Garden material — cel shading + restoration wave + wind (LOCKED design)

All opaque world surfaces use **one material factory**, `makeGardenMaterial(opts)`, built on
`THREE.MeshToonMaterial` with a shared, generated 4-step `gradientMap` (`DataTexture`, `NearestFilter`), and
extended with our own GLSL through `material.onBeforeCompile`. Variants are selected with
`material.defines` (`GARDEN_SWAY`, `GARDEN_EXEMPT`, `GARDEN_BLOOM`) so the program cache stays correct —
**do not** build different shader source per material without also setting `customProgramCacheKey`.

Shared uniforms (one JS object, the same references assigned to every compiled shader):
`uTime` (float), `uWaveCenter[4]` (vec3), `uWaveRadius[4]` (float), `uWaveGlow[4]` (float),
`uRimColor` (vec3), `uSway` (float), `uDebugMask` (float, T3).

Injection points, checked against the `meshtoon` shader of three `0.187.0`:

- Vertex: add declarations after `#include <common>`. Replace `#include <begin_vertex>` with itself plus:
  compute the world position `gwp = modelMatrix * (USE_INSTANCING ? instanceMatrix : I) * vec4(transformed, 1.0)`
  (use `#ifdef USE_INSTANCING`), pass it on as `varying vec3 vGardenWorldPos`, and — under `GARDEN_SWAY` —
  displace `transformed.xz` by a sine wind function of `uTime` and `gwp.xz`, scaled by height² above the
  blade base **and by the restoration mask at that point** (grass in a grey zone does not move).
  Under `GARDEN_BLOOM`, scale `transformed` by the mask (flowers grow as the wave passes).
- Fragment: add declarations after `#include <common>`. Immediately after `#include <opaque_fragment>`
  (where `gl_FragColor` is first assigned; it is followed by `tonemapping_fragment` and
  `colorspace_fragment`) insert the restoration code, skipped under `GARDEN_EXEMPT`.

Restoration maths (per fragment, not interpolated from vertices, so the front stays crisp on big triangles):

```glsl
float mask = 0.0, rim = 0.0;
for (int i = 0; i < 4; i++) {
  float d = distance(vGardenWorldPos.xz, uWaveCenter[i].xz);
  mask = max(mask, 1.0 - smoothstep(uWaveRadius[i] - 1.5, uWaveRadius[i], d));
  rim  = max(rim, uWaveGlow[i] * (1.0 - smoothstep(0.0, 0.55, abs(d - uWaveRadius[i]))));
}
float lum   = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
vec3 frozen = mix(vec3(lum), lum * vec3(0.78, 0.84, 0.95), 0.6);   // cool, slightly blue grey
gl_FragColor.rgb = mix(frozen, gl_FragColor.rgb, mask) + uRimColor * rim;
```

Rules: Tiko is `GARDEN_EXEMPT` (he is the only colour in the frozen world) and his three GLB materials are
converted to garden materials keeping their base colours. Grass uses `GARDEN_SWAY`; flowers use
`GARDEN_SWAY` + `GARDEN_BLOOM`. Swaying meshes have `castShadow = false`. `renderer.toneMapping =
THREE.NoToneMapping`; output colour space sRGB (default).

### 7.2 Hierarchical modelling and procedural geometry

- **Windmill:** `windmill → cap → hub → sail[0..3]`; the hub spins about its own axis. A visible **gear
  train** on the tower base: gear A (12 teeth) on the drive shaft, gear B (24 teeth), gear C (8 teeth), each
  generated from a 2D gear outline with `THREE.ExtrudeGeometry`. Angular velocities are derived, not
  hand-set: `ωB = -ωA · 12/24`, `ωC = -ωB · 24/8`. `ωA` is proportional to `state.life[0]`.
  Teeth must visibly mesh (place by pitch radius; phase-offset by half a tooth).
- **Fountain:** basins are surfaces of revolution (`THREE.LatheGeometry` from a profile curve). Water
  discs rise with `state.life[1]`.
- **Greenhouse:** frame from thin boxes; translucent glass panes; a door and a roof vent on hinges
  (pivot groups) that open with `state.life[2]`; planters with blooming flowers; a warm lamp.
- **Island:** a displaced top disc (flat inside radius 12, gentle noise at the rim), an inverted, noisy
  rock cone underneath, flat-shaded rocks, a dirt path linking the three machines and `S`.
- **Trees:** 6–8 procedural trees (tapered trunk + 2–3 icosphere crowns with a little vertex noise).

### 7.3 Water and sky (full custom `ShaderMaterial`s)

- **Water** (pond, fountain basins): vertex ripples (sum of 2–3 sines); fragment = stylised two-tone colour,
  moving highlight bands from interfering sines, a foam ring near the edge from the UV radius, view-angle
  (fresnel-like) brightening, alpha ≈ 0.85. It includes the same restoration mask: where the mask is 0 the
  water is flat, pale and still (ice).
- **Sky:** a large inside-out sphere with a vertical gradient that goes from overcast grey to warm blue as
  `uRestore` (the average of `life[0..2]`, pushed to 1 by the finale) rises. 10–14 procedural clouds
  (merged icospheres) drift slowly around and below the island.

### 7.4 Particles (GPU, stateless)

`THREE.Points` + `ShaderMaterial`. Each particle has static attributes (`aSeed`, `aVelocity`); its
position is computed **in the vertex shader** from time: `p = origin + v·t + ½·g·t²`, with
`t = fract(uTime / life + aSeed) · life` for continuous emitters (fountain spray, rate scaled by
`state.life[1]`), or `t = uTime − uBurstTime` for bursts (repair sparks, petals). Size attenuates with
distance; soft round sprite drawn in the fragment shader; additive blending for sparks.

### 7.5 Animation

- **Skeletal:** one `AnimationMixer` for Tiko. States: `idle → Idle`, `walk → Walking`, `work → Punch`,
  `cheer → ThumbsUp`, `celebrate → Dance`, plus one-shots `Wave`, `Jump`, `Yes`, `No`, `Sitting`, `Standing`.
  All changes cross-fade (0.3 s). One-shots use `LoopOnce` + `clampWhenFinished` and return to `idle`.
- **Morph targets:** Tiko's face: `Sad` ≈ 0.7 in the frozen garden, a `Surprised` pulse when a wave starts,
  neutral after the finale. (T2)
- **Keyframe / interpolation:** `core/tween.js` with at least `linear`, `easeInOutCubic`, `easeOutCubic`,
  `easeOutBack`. Camera orientation and all state changes go through it.
- **Curves:** `CatmullRomCurve3` for camera rails and (T2/T3) bird and butterfly flight.

### 7.6 Lighting and shadows

One `DirectionalLight` sun casting shadows (`PCFSoftShadowMap`, map 2048², orthographic shadow frustum
fitted to ±18 around the island, tuned `bias`/`normalBias` so there is no acne and no detached shadows) +
one `HemisphereLight`. One non-shadow `PointLight` inside the greenhouse with intensity ∝ `life[2]`.

### 7.7 Instancing

Grass: one `InstancedMesh`, **5,000** blades by default (3-segment tapered blade, base at y = 0, height
≈ 0.45), random position/rotation/scale, per-instance colour variation, kept off paths, pond and machine
footprints. Flowers: one or two `InstancedMesh`es, ~300 total.

### 7.8 Picking

`THREE.Raycaster` from pointer coordinates against a registered `interactables` list; resolve the hit
object up its parent chain to the registered root. Hover: cursor `pointer`, a DOM label near the pointer,
and a highlight (emissive lift or gentle scale pulse on the root). Distinguish click from drag
(pointer moved < 5 px between down and up) so orbiting never triggers a click.

## 8. Requirements by tier

Work strictly in tier order. **Do not start a tier until every item of the previous tier is verified.**

### Tier 1 — the minimum impressive submission (must ship)

| ID | Requirement |
|---|---|
| T1-01 | Project builds (`npm run build`) with zero errors; `npm run dev` and `npm run preview` show the scene; no console errors. |
| T1-02 | Floating island with rock underside, sky dome, clouds, paths, pond, trees — clearly a bounded miniature world. |
| T1-03 | Garden material (7.1): cel shading with generated ramp + restoration wave with glowing front; world starts grey; Tiko stays coloured. |
| T1-04 | Instanced grass (≥ 4,000 blades) with wind-sway vertex shader that is still in grey zones and moves in restored zones. |
| T1-05 | Windmill with hub/sail hierarchy and a 3-gear train with derived ratios; spins up from `life[0]`. |
| T1-06 | Fountain with lathe basins; water rises and (at least a simple) spray starts from `life[1]`. |
| T1-07 | Greenhouse with frame, glass, hinged door/vent, lamp and plants responding to `life[2]`. |
| T1-08 | Tiko loads from the GLB, is scaled to 1.6, casts a shadow, walks between points facing his heading, and cross-fades between `Idle`, `Walking`, `Punch`, `ThumbsUp`, `Dance`. |
| T1-09 | `repair(id)` and `finale()` work exactly as in 6.1; `resetWorld()` restores the frozen start. |
| T1-10 | Story mode: all four chapters of section 9 play start to finish with scripted camera shots (curves, look-at, at least one FOV push-in), 90–130 s total, with chapter title cards, pause and restart. |
| T1-11 | Explore mode with bounded orbit/pan/zoom and a jump-free hand-over from the story camera. |
| T1-12 | Interact mode: hover highlight + label on the three machines; click → Tiko walks over and repairs; any order works; third repair triggers the finale. |
| T1-13 | Sun shadows on the island from Tiko, machines and trees, without obvious acne or peter-panning. |
| T1-14 | Custom water shader on pond and fountain (7.3), frozen until restored. |
| T1-15 | UI: loading screen with progress and a Begin button; mode switch; story controls; repairs counter; credits panel listing CREDITS.md content. |
| T1-16 | Resizes correctly; pixel ratio capped at 1.5; works in current Chrome and Firefox on a laptop. |
| T1-17 | No runtime network requests; no assets beyond section 5; `CREDITS.md` accurate. |

### Tier 2 — polish (in this order)

| ID | Requirement |
|---|---|
| T2-01 | GPU particles (7.4): repair sparks, proper fountain spray, petal burst in the finale. |
| T2-02 | Tiko's facial morph targets (7.5). |
| T2-03 | Small interactables: a flower patch (petal burst + bounce), a bird on a perch (flies a Catmull-Rom loop and returns), a lantern (toggles). |
| T2-04 | Flowers bloom with the wave (`GARDEN_BLOOM`). |
| T2-05 | Chapter dots in Story mode: jump to a chapter (reset, instantly apply earlier repairs, start that chapter). |
| T2-06 | Automatic quality drop: if average frame time > 24 ms for 3 s, pixel ratio → 1 and grass count halves. |
| T2-07 | A waterfall strip off the island edge (scrolling-UV shader), visible from the story's establishing shot. |

### Tier 3 — extras (only when Tier 1 and 2 are verified and deployed)

| ID | Requirement |
|---|---|
| T3-01 | "How it's made" overlay (key `H`): wireframe toggle, restoration mask in false colour (`uDebugMask`), camera rails drawn as lines, shadow-camera helper, `renderer.info` draw calls/triangles, FPS. |
| T3-02 | Butterflies on curved paths that appear only in restored zones. |
| T3-03 | Lighting shift from cold dawn to golden hour as the story progresses. |
| T3-04 | Sound effects synthesised with the Web Audio API (no audio files), off by default with a toggle. |

### Out of scope (do not build)

Dialogue or text narration beyond chapter titles; physics; collision or pathfinding; post-processing
passes (bloom, outline) unless every tier above is done; mobile-specific UI; save/load; multiple worlds;
additional characters with skeletons; any downloaded asset.

## 9. Story script (Story mode, target 110 s)

Times are targets; because repairs are awaited, the script is a list of awaited cues, not a fixed clock.

| Ch | Title card | Cues |
|---|---|---|
| 1 | **I · The Frozen Garden** (0–22 s) | Hard cut to a wide, slow arc around the grey island (8 s). Crane down toward Tiko, who is in `Sitting`, face `Sad` (5 s). Tiko plays `Standing`, then `No` while looking around (5 s). He turns toward the windmill and starts walking (4 s). |
| 2 | **II · The Windmill** (22–48 s) | Tracking shot beside Tiko to the windmill work spot. Low angle looking up at the dead sails (3 s). `await repair(0)` — during the punches, cut to a close push-in (FOV 42 → 32) on the gear train as it starts to turn. As the wave expands, pull back and up to show colour spreading and the sails turning (6 s). Tiko `ThumbsUp`. |
| 3 | **III · The Fountain** (48–74 s) | Tracking shot to the fountain. Close shot across the dry basin (3 s). `await repair(1)`. Water rises and sprays; cut to a high, near-top-down shot showing the colour ring crossing the pond (6 s). Tiko `Jump`. |
| 4 | **IV · The Greenhouse** (74–112 s) | Tracking shot to the greenhouse. Shot through the glass at the dark interior (3 s). `await repair(2)` — lamp warms, door and vent open, flowers rise. The finale starts automatically: slow rising orbit pulling back to the widest shot while the last wave crosses the island, clouds and sky turn (10 s). Tiko `Dance`, then `Wave` toward the camera. Closing card: **"The garden remembers."** Hold 3 s → Explore mode. |

## 10. UI

Plain HTML/CSS overlay above the canvas (no canvas-drawn UI). System font stack. One accent colour.
Rounded, friendly, minimal. Elements: loading screen (title, progress bar, **Begin**); top-left title;
bottom-centre mode switch **Story · Explore · Interact**; Story controls (play/pause, restart, chapter
dots when T2-05 exists); top-right repairs counter `0 / 3` and a **Reset** button; one-line hint per mode;
hover label; chapter title card (fade in 0.6 s, hold 2.2 s, fade out); credits button and panel.
Keyboard: `Space` play/pause, `1/2/3` modes, `R` reset, `H` debug overlay (T3). All controls reachable by
mouse; buttons have visible focus styles. Adding `?ui=0` to the URL hides the overlay (for screenshots).

## 11. Verification hooks (required — they make testing cheap for every agent)

`ui/debug.js` always installs `window.__cg`:

```js
window.__cg = {
  ready: false,                 // true after the first rendered frame with all assets loaded
  errors: [],                   // window 'error' and 'unhandledrejection' messages
  state,                        // the live state object
  actions,                      // repair, finale, resetWorld, setMode
  info: () => ({ calls, triangles, fps, pixelRatio }),
  jump: (chapter) => {…},       // same as the chapter dots
}
```

URL parameters: `?mode=story|explore|interact`, `?repaired=101` (pre-apply repairs instantly, digits for
machines 0-1-2), `?autostart=1` (skip the Begin button), `?ui=0`, `?cam=x,y,z` (explore camera position).

`scripts/smoke.mjs` (optional): serve `dist/`, open it headless (WebGL via SwiftShader flags such as
`--use-angle=swiftshader --enable-unsafe-swiftshader`), wait for `__cg.ready`, fail on any `__cg.errors`,
then save screenshots to `reports/screens/`: `01-frozen.png`, `02-windmill.png` (`repaired=100`),
`03-fountain.png` (`110`), `04-restored.png` (`111`), `05-interact-hover.png`.

## 12. Performance budget

Target ≥ 50 fps at 1366×768 on an 8 GB laptop with integrated graphics. Draw calls ≤ 150; triangles
≤ 400k; one shadow map; no real-time reflections/refractions; no post-processing in Tier 1. Merge static
geometry per machine where it does not need to move. JS bundle ≤ 1.2 MB before gzip. First load ≤ 3 MB total.

## 13. Acceptance tests

Each test is run in a real browser (or headless with screenshots). Report each as
`VERIFIED-IN-BROWSER` (say how), `BUILDS-ONLY` (compiles but nobody saw it run), `NOT-DONE` or `CUT`.

| ID | Test |
|---|---|
| A-01 | Fresh clone → `npm ci` (or `npm install`) → `npm run build` exits 0. |
| A-02 | `npm run preview`: scene appears after Begin; `window.__cg.errors.length === 0` after 30 s. |
| A-03 | Initial frame: island visibly grey; Tiko visibly coloured; grass not moving. |
| A-04 | `__cg.actions.repair(0)`: Tiko walks to the windmill, punches twice, colour ring expands from the windmill with a bright front, sails and gears turn, grass inside the ring sways, grass outside does not. |
| A-05 | Gear B turns opposite to gear A at half its speed; gear C opposite to B at three times B's speed. |
| A-06 | Repairs in the order 2, 0, 1 through clicks in Interact mode all work; the finale runs once, after the third. |
| A-07 | Story mode plays all four chapters without input, 90–130 s, and ends in Explore mode. |
| A-08 | Pause freezes Tiko and the story; resume continues; Restart returns to the frozen garden. |
| A-09 | Switching Story → Explore mid-shot produces no visible camera jump; the orbit cannot go below the island or beyond distance 42. |
| A-10 | Dragging to orbit in Interact mode never triggers a repair. |
| A-11 | Shadows from Tiko, windmill and trees are visible on the ground with no striping. |
| A-12 | Window resize keeps aspect ratio correct; UI stays usable at 1280×720 and 1920×1080. |
| A-13 | Browser network panel shows no request outside the site's own origin. |
| A-14 | `renderer.info.render.calls` ≤ 150 in the fully restored state; fps noted with the test machine named. |
| A-15 | The deployed URL passes A-02, A-04 and A-07. |

## 14. Git and hand-off workflow

- One GitHub repository, **one branch: `main`**, **one writer at a time** (never two agents at once).
- Deployment: the repository is imported into Vercel (or Netlify); every push to `main` deploys.
  Build command `npm run build`, output directory `dist`.
- Every agent, before touching anything: `git pull`, then record `git rev-parse --short HEAD` and the SPEC
  version at the top of its report. If the commit is not the one the owner named, stop and ask.
- Commits are small and prefixed: `feat:`, `fix:`, `perf:`, `docs:`, `chore:`. Never commit `node_modules` or `dist`.
- Push only when `npm run build` passes. Tags mark hand-offs and safe rollback points:
  `v0-draft` (unverified first draft), `m1` (world + Tiko), `m2` (repairs + waves), `m3` (**Tier 1 complete**),
  `m4` (Tier 2), `v1.0` (final submission).
- ZIP files are used exactly twice: (1) to carry a chat-generated draft into the repository, and (2) the final
  submission archive, created with `git archive --format=zip -o clockwork-garden-v1.0.zip v1.0`.
  Agents that can read the repository are never given a ZIP.

## 15. Reporting format

Each agent writes `reports/<AGENT>_REPORT.md` and updates the shared `reports/STATUS.md`:

```
SPEC version: 1.0   Commit: <short hash>   Date/time:   Agent:
Environment: what I could actually run (npm? build? browser? WebGL? screenshots?) — and what I could not.
| ID | Status | Evidence (command output, screenshot path, or "not run") | Notes |
```

Rules: generated code is not evidence. A feature is `VERIFIED-IN-BROWSER` only if this agent saw it run
(screenshot or scripted check). Anything else is `BUILDS-ONLY` at best. List every deviation from this
SPEC, every known bug with reproduction steps, and every file changed with one line of why.
