# r120: sky and weather (game, read 2026-12-30)

H = read in the code, M = inferred. Read only: nothing in the Ghidra project or in the app was changed, and nothing was run.

Program: `/CS-Ghidra/Morrowind.Original.exe`.

## 1. The sun flash is drawn (0x43d890, 0x417880, 0x43b8e0, 0x43f5f0, 0x440250)

r27 found no call that attaches the "SunGlare" quad. There is one: the start of the game (0x417880, by 0x418873) puts it under a node "Glare root", in **the first-person camera's scene**, not the sky's.

- H. So it is drawn after the whole world and the water, once the depth has been cleared (0x41c400), with no depth test: over hills, walls and people. M: whether before or after the player's own arms.
- H. A square 200 units each way, `tx_sun_flash_grey_05.tga`, flat to the screen, at the sun's own place (the camera plus the sunVisNode's place, about 300 to 400 units away; the disc's square is 70 each way).
- H. Color and alpha are the disc's. Blended by its alpha, SRC_ALPHA / INV_SRC_ALPHA, unsorted.
- H. **Its size is the occlusion value**, 0 to 1. Behind something it shrinks away, and is gone under 0.25.
- App: the sky shader (`06_gl.js:2179`) has a soft glare of its own round the disc, in the sky, so behind hills and at one size. No flash.

## 2. The occlusion value (0x440250)

- H. Three tests: the land by a ray of 8000 units (every frame, outdoors only), the player's first-person body (every 2nd frame), the placed things, both kinds (every 3rd). Any hit counts. All start at the camera.
- H. The value goes 4 x dt a frame, up or down. **Going down, it drops to 0 as soon as it would pass under 0.25.** It goes up from 0.
- H. Under water, or with the sun's node hidden, it is 0 at once and the fader is turned off; it grows again from 0 after.
- App: `glareOcclusion` (`25_sky.js`) keeps the old value under water, has no 0.25 cut, and its ray does not meet the land (known, TODO.md).

## 3. A change of weather and the sun (0x43f5f0, 0x43ff80)

- H. In both the disc's alpha and the fader, Glare View goes over by min(blend / the next weather's Clouds Maximum Percent, 1); the disc's alpha is then the lower of that and the hour's own. The stars use the plain blend (0x440940).
- App: `at` (`25_sky.js`) takes the lower for each weather first, then blends by the plain blend, for `sunVis` and `sunGlare`. The two agree only when Clouds Maximum Percent is 1.

## 4. Snowflakes face the eye (0x43c030, 0x6d3c00)

Corrects r73 §6.3 ("not turned to the eye"), and settles what r115 §1 left.

- H. Each flake is a clone of the whole `BM_Snow_01.nif`, and that file's root is a **NiBillboardNode** (flags 0x4A, read in Bloodmoon.bsa). Mode 2, bits 5 and 6: at every draw the engine sets its world rotation to the camera's own axes, whatever its own rotation.
- H. The flags are read from the file (0x6ebd40) and copied to each clone (0x6ebc80). So **the wind's tilt does nothing on the retail flake**: it is a flat square facing the screen.
- H. The matrix's sign: the engine turns the other way from the usual right hand. A positive angle about X leans the top toward +Y, downwind; rain's negative one leans the top upwind, so a drop lies along its fall. A mod's flake with a plain root would lean downwind. App `_snowTilt` leans it upwind.
- H. The node's alpha is written over the material's, so (w - T) / (1 - T) alone. App matches.
- H. As snow gives way more flakes fall than are wanted; the difference is taken without a sign, so **one more comes in every frame** until the pool is used up (0x4502a0). App adds none. They fade with the node.
- H. Under the threshold every flake is put away (0x440c80, 0x452ae0). App matches.

## 5. Smaller answers

- H. dt is the frame's seconds: it runs the flakes' lives and falls too.
- H. The blenders: 0x442b40 to 0x4430c0 sun, 0x443350 to 0x443750 sky, 0x4438b0 to 0x443df0 fog, 0x443290 the disc's sunset color; four each, by time of day. The flash is added to sun and fog, the under-water color mixed into sun, sky and fog, neither into the disc's.
- H. The stars turn by hour / 24 x 90 degrees + fmod(days, 4) x 90 degrees. In their mesh only points of one certain gray get alpha 0, and a color of 0.96; the rest take the fade.
- H. Fog: start = far - depth x (far - near), end = far. The far of both cameras is the View Distance slider's, 2500 to 7168 (0x638140). App matches.
- H. The water's draw (0x51c550) changes no color: only its NoSorter bit, set while the camera is above it. With the pixel shader the water is drawn by the "NVLake" pass, which is still unread.
- H. Ring mask 0x80 is north-east, 0x40 south-east, 0x20 north-west, 0x10 south-west (0x486620).

## Ranked code changes

1. **H** `ui/src/06_gl.js:2179`: draw the flash as the game does: over the world, sized by the occlusion value (§1).
2. **H** `ui/src/25_sky.js` `glareOcclusion`: 0 under water, and straight to 0 once under 0.25 on the way down.
3. **H** `ui/src/44_wg_precip.js` `_snowTilt`, `_drawSnow`: a flake with a billboard root faces the camera, without the tilt; any other leans downwind.
4. **H**, low. `ui/src/25_sky.js` `at`: `sunVis` and `sunGlare` by Clouds Maximum Percent (§3).
5. **H**, low. `ui/src/44_wg_precip.js` `_snowStep`: one flake a frame while more fall than are wanted.
