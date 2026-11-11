# Live tweaks cheat sheet (viva)

Quick edits to show during the viva. Run `npm run dev`, edit one value, save. Vite hot-reloads the page in about a second.
Line numbers are for branch `feat/air-and-sky` (wind, pollen and sky rows updated there; the other rows are unchanged since `feat/story-ch1`). Every value also has a comment next to it in the source with a safe range.

**Before you start:** note the original value, and put it back afterwards (`git checkout -- src` undoes everything).
Use `?mode=explore` or `?repaired=111` in the URL to jump straight to a restored garden, and `?mode=story` for the story.

| You might be asked to… | File : line | Current value | Change it to | What you will see |
|---|---|---|---|---|
| Change the restored sky colour | [src/gfx/sky.js:73](../src/gfx/sky.js#L73) | `uTopWarm 0x2f86d6` (blue) | `0xff7a3c` (sunset orange) | After a repair or with `?repaired=111`, the top of the sky turns orange. Bottom colour is the line below (`uBottomWarm`). |
| Change the frozen sky colour | [src/gfx/sky.js:71](../src/gfx/sky.js#L71) | `uTopFrozen 0xa9bac0` | `0x6a5a8a` (dusk purple) | The grey start sky becomes purple. |
| Make the colour wave spread slower / faster | [src/core/actions.js:52](../src/core/actions.js#L52) | `3.5` s | `7` (slower) or `1.5` (faster) | The colour ring from a repaired machine expands at the new speed. Change the glow fade on the next line too to match. |
| Make the colour wave reach further | [src/core/actions.js:7](../src/core/actions.js#L7) | `machineWaveRadius = 9.5` m | `13` | Each repair colours a much larger area. (Smoke test expects 9.5.) |
| Make the finale wave slower | [src/core/actions.js:115](../src/core/actions.js#L115) | `40, 5` (radius, seconds) | `40, 10` | The final whole-island wave takes 10 s. (Also change the sky `restoreTo(1, 5)` two lines below to match.) |
| Change the wave rim glow colour | [src/gfx/gardenMaterial.js:19](../src/gfx/gardenMaterial.js#L19) | `0xffc96d` (gold) | `0x6dd3ff` (cyan) | The bright ring at the edge of the wave front is cyan. |
| Stronger wind on the grass | [src/gfx/gardenMaterial.js:21](../src/gfx/gardenMaterial.js#L21) | `uSway 0.28` | `0.6` (storm) or `0` (still) | Restored grass bends much further along the wind, or not at all. Frozen grass never moves. |
| Stronger or no wind everywhere | [src/gfx/windField.js:34](../src/gfx/windField.js#L34) | `uWindStrength 1` | `2` (gale) or `0` (calm) | Grass, trees, Heart Tree and pollen all speed up or stop. Live in the console: `__cg.wind.uniforms.uWindStrength.value = 2`. |
| Turn the wind | [src/gfx/windField.js:16](../src/gfx/windField.js#L16), [:17](../src/gfx/windField.js#L17) | direction `(1, 0.35)` | `(0, 1)` in both lines | The whole field is recomputed: grass leans the new way and the wakes move to the other side of the machines. Check with `?wind=1`. |
| See the wind field | URL | — | add `?wind=1&repaired=111` | Arrows on a 1 m grid: direction, colour = speed (blue slow, green 1.0, red fast), wobble = turbulence. |
| More pollen | [src/gfx/pollen.js:11](../src/gfx/pollen.js#L11) | `COUNT = 300` | `800` | Denser pollen streams; still one draw call, but each point is moved on the CPU. |
| Faster birds | [src/gfx/sky.js:467](../src/gfx/sky.js#L467) | `BIRD_SPEED = 6` m/s | `12` | After the finale (`?repaired=111`) the flock circles the island twice as fast. |
| Faster ripples in the grass | [src/gfx/gardenMaterial.js:89](../src/gfx/gardenMaterial.js#L89) | `uTime * 2.4` (GLSL) | `uTime * 6.0` | The waves that run down-wind through the grass move faster. This edits the vertex shader, which recompiles on reload. |
| More grass | [src/world/vegetation.js:21](../src/world/vegetation.js#L21), [:27](../src/world/vegetation.js#L27), [:80](../src/world/vegetation.js#L80) | `5000` (in all 3 places) | `10000` (in all 3) | A visibly denser meadow, still one draw call (instancing). Watch fps with `__cg.info()` in the console. |
| Less grass | same 3 lines | `5000` | `1500` | Sparse meadow, so you can see that each blade is an instance. |
| Faster windmill sails and gears | [src/world/machines.js:195](../src/world/machines.js#L195) | `life[0] * 2.2` rad/s | `* 6` | After the windmill repair, the sails and all 3 gears spin faster. The gear ratios still hold. (Smoke checks 2.2.) |
| Tiko walk speed (repairs, chapters II–IV, Interact) | [src/actors/tiko.js:9](../src/actors/tiko.js#L9) | `WALK_SPEED = 2.2` m/s | `1.2` (calm) or `3.5` (hurried) | Tiko walks slower or faster. Above ~1.4 his feet slide. Story chapters get longer or shorter. |
| Tiko walk speed in chapter I | [src/actors/tiko.js:11](../src/actors/tiko.js#L11) | `WALKING_CLIP_SPEED = 1.2` m/s | `0.9` | Slower first walk; chapter I gets longer. |
| Slower camera in chapter I (opening arc) | [src/story/script.js:72](../src/story/script.js#L72) | `dur: 7.5` | `12` | The opening orbit around the island moves more slowly. |
| Slower crane-down in chapter I | [src/story/script.js:76](../src/story/script.js#L76) | `dur: 5` | `8` | The camera descends to Tiko more slowly. |
| Wider / tighter camera lens | [src/main.js:36](../src/main.js#L36) | FOV `42` | `60` (wide) or `30` (telephoto) | Explore view shows more or less of the island. Story shots set their own FOV in `script.js` (`fov: [from, to]`). |
| Slower finale camera | [src/story/script.js:145](../src/story/script.js#L145) | `dur: 10` | `16` | The closing crane up and away takes longer. |
| Sun brightness | [src/main.js:54](../src/main.js#L54) | `2.5` | `1.2` (dim) or `3.5` (bright) | The scene gets darker or brighter, and the shadows get weaker or stronger. |
| Sun colour | [src/main.js:54](../src/main.js#L54) | `0xfff0d2` (warm white) | `0xffa060` (evening) | Everything takes on an orange evening light. |
| Ambient (sky) light brightness | [src/main.js:52](../src/main.js#L52) | `1.35` | `0.5` | Shadows go much darker and the contrast increases. |
| Fewer / more toon light bands | [src/gfx/toonRamp.js:6](../src/gfx/toonRamp.js#L6) | `[64, 116, 178, 255]` | `[90, 255]` (2 bands) | A harder cel-shaded look with only light and shadow. The texture width (`4` on the next line) must match the count. |
| Bigger fountain jet | [src/gfx/particles.js:125](../src/gfx/particles.js#L125) | `56` particles, `gravity: 1.25` | `150`, `gravity: 0.6` | After the fountain repair, a denser and taller water jet. |
| More repair sparks | [src/gfx/particles.js:109](../src/gfx/particles.js#L109) | `24` particles | `80` | A bigger gold burst on each punch. |
| More finale petals | [src/gfx/particles.js:137](../src/gfx/particles.js#L137) | `48` particles, `spread: 3.1` | `150`, `spread: 5` | A larger pink petal burst at the finale (also when you click the flower patch). |
| Faster water ripple (pond, fountain) | [src/gfx/water.js:25](../src/gfx/water.js#L25) | `uTime * 2.0`, amplitude `0.025` | `uTime * 6.0`, `0.05` | Restored water ripples faster and higher (vertex shader). |
| Restored water colour | [src/gfx/water.js:61](../src/gfx/water.js#L61) | `vec3(0.19, 0.48, 0.58)` | `vec3(0.1, 0.6, 0.3)` | Green, lagoon-style water. GLSL colours are 0..1, not hex. |
| Faster waterfall | [src/world/waterfall.js:97](../src/world/waterfall.js#L97) | `1.15` | `3` | The waterfall streaks scroll down faster (after a restore). |
| Explore zoom-out limit | [src/camera/explore.js:12](../src/camera/explore.js#L12) | `maxDistance = 42` | `70` | You can scroll much further out in Explore. (Smoke checks 42.) |

## Where to look in the browser console

- `__cg.info()` shows draw calls, triangles, fps and pixel ratio. Use it after "more grass" to show that instancing keeps draw calls flat.
- `__cg.actions.repair(0)` repairs the windmill without clicking (0 windmill, 1 fountain, 2 greenhouse).
- `__cg.actions.resetWorld()` refreezes everything.

## After the viva

Put the values back (`git checkout -- src`). A few values are also checked by `npm run smoke`, so leaving them changed will fail the smoke test: wave radius 9.5, finale radius 40, gear speed 2.2, low-quality grass 2500 (main.js), orbit limits 42 and 1.45. Changing any Story `dur` or walk speed moves the chapter timing that SPEC and the smoke test check (Story about 97 s, chapter I 17.3 ± 2 s).
