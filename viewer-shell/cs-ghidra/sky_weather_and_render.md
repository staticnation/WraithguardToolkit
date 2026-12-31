# Sky, weather and rendering

This file covers the game's sky and weather as read in Ghidra: how a weather is chosen and cross-faded, the colours by
time of day, the sun (path, disc, light, glare), stars, moons, clouds, land and underwater fog, wind, rain, snow, storms
and thunder, the water plane, the camera's field of view, and the renderer states that decide how a NIF shape is drawn
(NoSorter, vertex colours, apply mode, UV sets, depth test), plus Chameleon's alpha and the Construction Set's region
weather check.

Each fact ends with [status; sources]. Status: settled (read in the program, high confidence), corrected (a later
round overturned an earlier claim; the fact given is the current one), open (not settled: medium or low confidence,
inferred, or unread). A source like r58_open §7 is section 7 of archive/r58_open.md. Programs: the game means
/Morrowind.Original.exe (unpatched) unless /Morrowind.exe (the Code Patch build) is named; the CS is /TES Construction
Set.exe. Open questions are gathered in OPEN.md.

## 1. Camera field of view and frustum

- The game's camera wrapper object holds: +8 FOV in degrees, +0xc near, +0x10 far, +0x14 width, +0x18 height. FUN_00404960
  (also FUN_00404a30) builds the NiFrustum from it: half = tan(fov x 0.017453292 x 0.5); left = -half, right = +half,
  top = height/width x half, bottom = -top; near = max(near, far / 10000 (`_DAT_007c47fc`), 0.1 (`_DAT_007c47f8`)); far
  kept. So the FOV is horizontal and the vertical extent follows the aspect ratio. [settled; r5 §3]
- The NiCamera frustum fields written are +0x100 left, +0x104 right, +0x108 top, +0x10c bottom, +0x110 near, +0x114 far
  (game 0x404960 and CS 0x40be60 write the same fields); the game's extents are at unit distance. [settled; r39_backlog S13]
- The normal FOV is a hard-coded 75.0 degrees (float 0x42960000), written into both the world camera (global
  DAT_007c67dc + 0x134) and the second camera (+0x2c0) at game start FUN_0041a070 (0x41a220-0x41a23b), in FUN_00542570
  (0x542a26-0x542a3f, the non-werewolf branch, and its tail 0x542c04) and on load FUN_004c54c0 (0x4c5dc8). The camera
  constructor FUN_004046b0 also defaults to 75 (half-angle tan(0.6544984644 rad = 37.5 deg), near 1.0, far 0x45e00000 =
  7168). There is no ini key for the normal FOV. [settled; r5 §3]
- Morrowind.ini [General] "Werewolf FOV", default 120 (0x78), is read at FUN_0040dac0 (0x40dd5b), stored at DAT_007c67dc +
  0xa0 and applied while a werewolf (FUN_00542570, 0x5429ae). [settled; r5 §3]
- The game's extents for 75 degrees are +-tan(37.5 deg) = +-0.7673. The CS's render window (0x40be60) instead writes
  literals +-0.5 (top = h/w x 0.5; near = max(12, far/10000 (0x6cac24)) floored by the constant at 0x6cac20), i.e.
  2 x atan(0.5) = 53.13 degrees horizontal; both compute top/bottom from the aspect ratio. [corrected; r39_backlog S13
  over r5 §3 (r3 had called the CS's 53 degrees medium)]
  App (as of r39): the Editor's render FOV (`06_gl.js`) matches the CS's 53.13 degrees.
- The sky cameras use far planes of 10000 and 3200 (FUN_006567c0). [settled; r23 §1]

Sources: [r5](archive/r5.md), [r39_backlog](archive/r39_backlog.md), [r23](archive/r23.md)

## 2. The weather manager and weather records

### 2.1 Manager
- The weather manager's constructor `ConstructWeatherManager` FUN_00439f60 reads every timing key from the [Weather],
  [Water] and [Moons] sections of Morrowind.ini (strings 0x786040-0x786430: "Sunrise Time" 0x786248, "Stars Fading
  Duration" 0x786040, "UnderwaterColorWeight" 0x7863a4). No GMST is involved in weather timing. [settled; r20 intro,
  r43_sky §1]
- Manager fields: +0xc day counter; +0x14..+0x38 the ten weather record pointers in region index order (0 Clear,
  1 Cloudy, 2 Foggy, 3 Overcast, 4 Rain, 5 Thunder, 6 Ash, 7 Blight, 8 Snow, 9 Blizzard); +0x3c current weather; +0x40
  next weather; +0x9c the renderer's clear/fog colour; +0xdc Sunrise Time; +0xe0 Sunset Time; +0xe4 Sunrise Duration;
  +0xe8 Sunset Duration; +0xec Fog Depth Change Speed; +0xf0..+0x12c the ambient, fog, sky and sun pre/post window
  lengths (+0x128 is Sun Pre-Sunset Time); +0x130 stars on-start; +0x134 stars off-start; +0x138 stars fade; +0x16c Hours
  Between Weather Changes; +0x170 transition blend t; +0x174 next weather-change hour; +0x178 thunder flash level;
  +0x18c..+0x194 the sun transit constants; +0x199 eye-underwater flag; +0x19c Timescale Clouds; +0x1a0..+0x1c0 the
  underwater block. [settled; r20 intro, r43_sky §1, r52_misc §13]
- [Weather] code defaults (used only when the key is absent; the vanilla ini supplies its own numbers): Sunrise Time 6,
  Sunset Time 18, Sunrise/Sunset Duration 2, Fog Depth Change Speed 1.0, Hours Between Weather Changes 12, Sun Glare
  Fader Max 0.8, Sun Glare Fader Angle Max 15.0, Sun Glare Fader Color "255,255,255". Pre/post window defaults: ambient
  pre-sunrise 0, post-sunrise 2, pre-sunset 2, post-sunset 0; fog the same; sky and sun all 0. [settled; r20 §4, r43_sky §2,
  r27 Status]
- [Weather Snow] code defaults (`WeatherSnow::ctor` 0x44f710): Snow Diameter 300 (stored halved), Height Min 150, Height Max
  200, Threshold .6, Entrance Speed 5, Max Snowflakes 200. In [Weather] (0x439f60): Snow Ripples 0, Ripple Radius 1000,
  Ripples Per Flake 3, Ripple Scale and Speed 1.0, Gravity Scale 0.25, High Kill and Low Kill 700. [settled; Play 2026-12-28]
- [Water] code defaults: the four Underwater fogs and the indoor one 5, UnderwaterColor "100,175,250", UnderwaterColorWeight
  0.5 (0x439f60); NearWaterRadius 750, NearWaterPoints 8, NearWaterUnderwaterVolume 0.5, NearWaterUnderwaterFreq 0.75,
  NearWaterIndoorTolerance 256, NearWaterOutdoorTolerance 512, NearWaterIndoorID and OutdoorID the names of the two loops
  (`WaterController::readINIData` 0x51bb30). [settled; Play 2026-12-28] The Preview's reader puts the retail ini's values
  where such a line, or one of the pre/post windows above, is missing (TODO.md).
- The per-frame driver is `UpdateSkyAndWeatherPerFrame` (MWSE `WorldController::updateEnvironmentLightingWeather`)
  0x4100d0. Its exterior path, in order: blend the sky colours, sky colour, light directions (0x43ede0), ambient, sun, sun
  position, glare occlusion (0x440250), moons (0x440920), stars, sky node positions (the sky is camera-centred), then the
  renderer's clear/fog colour from +0x9c. [settled; r43_sky §2]
- An interior that behaves like an exterior (cell flag 0x80) gets sky, weather, sun and region exactly as an exterior:
  weather entry 0x4415e0, wind 0x4420e0, the per-frame steps 0x440c80 and 0x4100d0 and the underwater fog amount 0x444250
  all test it. [settled; r44_cells §3]

### 2.2 Weather record
- Fields: +4 type, +8 Transition Delta, +0xc Glare View, +0x14..+0xd0 ambient, fog, sky and sun colours (sunrise, day,
  sunset, night each), +0xd4 Sun Disc Sunset Color (default 255,255,255), +0xf0 Clouds Maximum Percent (default 1.0),
  +0xf4 Land Fog Day Depth, +0xf8 Land Fog Night Depth, +0xfc Cloud Speed, +0x100 Wind Speed, +0x104 cloud texture.
  Constructors FUN_00446320 and nine siblings. [settled; r43_sky §1, r20 intro, r23 §2]
- Transition Delta code defaults: .030 for Clear, Cloudy, Foggy, Overcast, Rain, Snow and Blizzard; .035 Ashstorm; .040
  Thunderstorm and Blight. [corrected; r52_sky §6 over r23 §3 (which gave a default of 0.1)]
- Storm Threshold code defaults: .7 Ashstorm and Blight, .5 Blizzard. Precip Gravity default 300, stored negated.
  [settled; r52_sky §6, r43_sky §4]

Sources: [r20](archive/r20.md), [r23](archive/r23.md), [r27](archive/r27.md), [r43_sky](archive/r43_sky.md), [r44_cells](archive/r44_cells.md), [r52_misc](archive/r52_misc.md), [r52_sky](archive/r52_sky.md)

## 3. Choosing the weather

### 3.1 Region weather chances
- CS: the region loader FUN_004957d0 (tag REGN) reads WEAT as 10 bytes into region+0x50 and ends by calling FUN_00495b80,
  which sums the ten bytes and returns 100 minus the sum. A nonzero result only logs "Region '%s' Weather Chances do not
  total 100 percent." (0x699cf0); the region is kept as read. The Region dialog (FUN_00495f00; strings 0x699d70,
  0x699d98) shows "Weather Chances - INVALID (+n)" or "(n)" as a label; no refusal was found. [settled; r25 R25-1]
- Game, at load (code 0x4811a0-0x481229, no Ghidra function): sums the ten signed chance bytes (+0x50..+0x59) and logs the
  same string (0x789f84, from 0x4811cf) when the sum is not 100. Only if the region's current-weather field (+0x74) is -1
  does it roll: roll = rand() % 100 (signed IDIV), walk the slots adding each byte, and the first slot where roll <
  running total (unsigned compare) becomes the current weather. If the sum is below 100 and the roll lands past it,
  nothing is set (the field stays -1). Then the region's vtable slot +0x14 is called with 1. A total over 100 makes the
  later slots unreachable. [corrected; r39_backlog S11 over r25 R25-1 (medium, and without the -1 condition)]
- At run time `RollRegionWeatherFromChances` 0x4812a0 makes the same roll against the running sum of region+0x50..0x59
  and writes region+0x74; a total under 100 with the roll past it leaves the region's weather unchanged. It then marks
  the region modified. It runs once per region at game start (0x40e790) and whenever the weather timer fires.
  [settled; r43_sky §1]
  App (as of r39): `verify.rs` reports uneven chances as "only log it and load the region", which is right.

### 3.2 The weather timer
- `GUESS_WeatherTimeStep` 0x441990: a negative day counter is zeroed; it returns false while hour <= target and the
  counter is 0; otherwise target (+0x174) += Hours Between Weather Changes (+0x16c), wrapping at 24 (counter + 1), and
  returns true. On true the per-frame step (0x4100d0, step 2) re-rolls every region and refreshes the last region.
  [settled; r43_sky §1]

### 3.3 Following the player's region
- When the player's cell is exterior (or behaves like one; region = cell+0x90 via 0x4e28d0) and the region's weather
  index differs from the manager's current type (0x4424e0, -1 if none): with no current weather, or with the dialogue
  window open, it calls `SetWeatherImmediate` 0x441c40; otherwise `StartWeatherTransition` 0x441a10. [settled; r43_sky §1]
- `SetWeatherImmediate` 0x441c40: current = table[idx], blend 0, next null, cloud texture set, the ash, blight and
  blizzard nodes hidden; if a transition is half-way it retargets next. Also called on world load, cell-leave cleanup
  and plugin load. [settled; r43_sky §1]
- `EnterCell` 0x4415e0 clears the disabled flag. A pure interior has no weather and uses the cell's fog colour and depth
  (0x48a2d0). [settled; r43_sky §1]

### 3.4 Scripts
- ChangeWeather (opcode 0x1124, handler 0x50c354; setter 0x4812f0): takes a region and an int; an int outside 0..9 does
  nothing; otherwise it only sets region+0x74 = idx and marks the region modified (unless DontSaveObject). The per-frame
  step does the real change, so it fades by Transition Delta (or snaps with a dialogue open), and it affects the player
  only when the player is in that region. [settled; r43_sky §1, r43_script §2.2]
- ModRegion (opcode in 0x505770, near 0x50c373): writes the ten chance bytes (0x481230 each), then re-rolls at once via
  0x4812a0 and marks the region modified. [settled; r43_sky §1]

Sources: [r25](archive/r25.md), [r39_backlog](archive/r39_backlog.md), [r43_sky](archive/r43_sky.md), [r43_script](archive/r43_script.md)

## 4. Weather transition

- `StartWeatherTransition` 0x441a10 acts only if blend == 0: next = table[idx], blend = 0.01, the next weather's cloud
  texture goes into the second cloud layer, and the wind vectors are zeroed. [settled; r43_sky §1]
- Per frame (`GUESS_UpdateWeatherFog` 0x440c80): if blend >= 1 the next weather becomes current (the old one is told to
  stop) and blend = 0; if blend > 0, blend += dt x next.Transition Delta (record +8), clamped to 1. dt is the frame time
  at world +0x2c. [settled; r23 §3, r43_sky §1]
- The unit of dt is seconds. [settled; r120 §5]
- The current weather's update (vtable +4) gets weight 1 - t and the next's gets t. Colours, land fog depth, glare,
  sounds and particles all blend linearly by these weights; t is not scaled any other way. [settled; r23 §3, r43_sky §1]
- Exception: where Glare View is blended (sun disc, moons), it is g0 + (g1 - g0) x blend / next.Clouds Maximum Percent,
  with blend clamped at that value (a quirk; default 1.0). [settled; r23 §2, r52_sky §1]

Sources: [r23](archive/r23.md), [r43_sky](archive/r43_sky.md), [r52_sky](archive/r52_sky.md)

## 5. Colours by time of day

- Functions: `ComputeSkyColor` 0x43e000 (manager 0x110-0x11c), `ComputeAmbientColor` 0x43ef80 (0xf0-0xfc; adds the
  player's light bonus to every channel), `ComputeSunColor` 0x43f5f0 (0x120-0x12c); fog colours follow the same pattern.
  [settled; r20 §4, r43_sky §2]
- Per-weather current/next blenders 0x443350..0x443df0 (named by r43_sky; M) and `lerpSun*` / `lerpFog*`
  0x442bd0..0x443ed0 (r52_sky) do the per-kind blending; 0x443290 blends the disc's sunset color. Which is which: r120 §5. [settled; r120 §5]
- 0x43ec20 is `updateClouds` (MWSE name), not a sky-colour blender. [corrected; r47_mwse_ida §6, r52_sky §7 over r43_sky §2
  (`GUESS_BlendWeatherSkyColors`)]
- Four periods: night, sunrise, day, sunset. Sunrise window = [Sunrise Time - pre, Sunrise Time + Sunrise Duration +
  post], length L = pre + duration + post. First half (to start + L/2): night colour to sunrise colour; second half:
  sunrise colour to day colour. Sunset window [Sunset Time - pre, Sunset Time + Sunset Duration + post]: first half day to
  sunset colour, second half sunset to night. Linear; day colour between the windows, night outside. So the sunrise and
  sunset colours peak at the window midpoint, not at Sunrise/Sunset Time (with vanilla sky numbers pre 0.5, post 1,
  duration 2 the sunrise colour peaks at sunrise + 1.25 h). [settled; r20 §4, r43_sky §2]
  App (as of r43): the Preview splits the windows at the midpoint.
- The thunder flash level (manager +0x178) is added to every channel of the sun colour and the fog colour (all four times
  of day), capped at 1, before the underwater blend. Ambient and sky colours do not read it. [settled; r52_sky §4]

Sources: [r20](archive/r20.md), [r23](archive/r23.md), [r43_sky](archive/r43_sky.md), [r47_mwse_ida](archive/r47_mwse_ida.md), [r52_sky](archive/r52_sky.md)

## 6. The sun

### 6.1 Path
- `UpdateSunPosition` (`updateSun`) 0x43ff80, called with the game hour, uses the transit constants (-400, 75, -100)
  (`sunTransitConstants` +0x18c/+0x190/+0x194, floats 0xc3c80000, 0x42960000, 0xc2c80000, set at 0x43ac3c in the
  constructor). The day runs from Sunrise Time to Sunset Time + Sunset Duration; within it x = (1 - 2f) x -400 with f the
  linear fraction of the day (a straight line, not a circle), so x runs from -400 at sunrise to +400 at the day's end. At
  night x = (2g - 1) x -400, g the fraction of the night (24 - day length), travelling back. [settled; r20 §2, r52_misc §13]
- The -0.268 tilt some code comments call "the game's" has no counterpart in the game; it is OpenMW's. [settled; r20 §2]

### 6.2 Disc
- The disc (`sgSunVis`, the sunVisNode `*this`) sits at (-x, -75, 400 - |x|) in the sky root's frame (Z up; the root
  follows the camera): a tent, east (+400) at sunrise, (0, -75, 400) at noon, -400 at sunset; at night the same tent runs
  back over the top and the disc is invisible (alpha 0). Elevation by time is atan(2f / (1 - 2f)) (e.g. 14 degrees at 10%
  of the day). [corrected; r23 §2, r52_misc §13 over r20 §2 (which took this tent for the light)]
- The disc quad "SunBase" (+-70, `tx_sun_05.tga`) and the glare quad "SunGlare" (+-200, `tx_sun_flash_grey_05.tga`) are
  built in FUN_0043d890 and share one material; both are camera-facing billboards, so only their position matters. The
  sky's sun properties have depth test and depth write off; the sun's alpha property sets NoSorter (bit 13).
  [settled; r23 §2, r27 §3, r27 §1]
- The SunGlare quad is drawn: the start of the game (0x417880) puts it in the first-person camera's scene, so over the whole world, at the sun's
  place, with the disc's color and alpha, its scale the occlusion value. [corrected; r120 §1 over r27 §3 (no attach call found)]
- Disc alpha (end of `ComputeSunColor` 0x43f5f0): 0 before Sunrise Time; rises (h - Sunrise Time) / Sunrise Duration over
  Sunrise Time..+Duration; 1 until Sunset Time; falls 1 - (h - Sunset Time) / Sunset Duration over Sunset Time..+Sunset
  Duration; 0 after. Then alpha = min(alpha, Glare View), Glare View blended across a change as in section 4 (the Clouds
  Maximum Percent quirk). The base and glare quads get the same colour and alpha. [settled; r23 §2, r58_open §20]
- Disc colour: white in the morning and all day until Sunset Time minus Sun Pre-Sunset Time (manager +0x128); then a
  straight lerp to the weather's Sun Disc Sunset Color (record +0xd4), reached exactly at Sunset Time and kept after.
  Sunrise has no tint. [settled; r23 §2, r58_open §20]
  App (as of r58): `sunDiscColor` and the disc alpha follow this.

### 6.3 Light
- The sun light (`sgSkyLight` +0xac, a directional light; `ComputeSunColor` writes its colour at +0xb8) does not get the
  tent. Its rotation's column holds (x, 75, -100) (r23 read it at indices 1, 4, 7 of the 9-float block, the rest
  identity) and the engine takes a directional light's first column, so the light travels (x, 75, -100): it comes from
  (-x, -75, 100), from the east at sunrise, always 75 to the south and 100 up, about 53 degrees high at noon and 14 at
  sunrise, never horizontal. Night uses the same formula, so the light never goes below the horizon. [corrected;
  r52_misc §13 over r23 §2 (medium-low), r39_backlog U2, and r20 §2 (light = tent)]
  App (as of r52): `25_sky.js` `sunLight` should be normalize(lx, -75, 100); `sunDir` is right for the disc. OPEN.md
  records this applied in 5.0.10.

### 6.4 Glare fader
- What is drawn is the full-screen "SunGlare Fader" (FUN_00411400): an untextured quad in the ini's Sun Glare Fader
  Color, blended SRC_ALPHA / INV_SRC_ALPHA, NoSorter. [settled; r27 §3]
- Its strength: FUN_00442570 gives a triangle that is 0 before Sunrise Time and after Sunset Time (not + duration),
  peaking at 1 at the midpoint, times Sun Glare Fader Max (clamped 0-1, default 0.8). `UpdateSunPosition` multiplies it by
  the weather's Glare View (blended), by max(0, 1 - angle / Sun Glare Fader Angle Max) (code default 15 degrees) and by
  the fader colour. [settled; r20 §3, r27 §3, r43_sky §3]
- The angle (FUN_00452f30) is the full 3D angle between the camera's view direction (up and down included) and the line
  from the camera to the sun, not the heading alone. [corrected; r58_open §23 over r27 §3 ("camera's heading")]
- A retail Morrowind.ini sets Sun Glare Fader Angle Max to 30. [settled; Play 2026-12-28]
- Occlusion (0x440250): the land counts (a ray of 8,000 units from the player toward the sun, outdoors), then the player's
  own body and the placed objects, each tested only on every second or third call; skipped underwater. [corrected;
  r58_open §20, r43_sky §3 over r27 §3 (no occlusion test found)]
- The occlusion value goes 4 per second each way; falling, it drops to 0 once it would pass under 0.25; under water it is 0 at once. [settled; r120 §2]
  App (as of r27): `Sky.glareFaderAlpha` draws one full-screen quad after the scene and water, before UI overlays, with no
  occlusion test.

Sources: [r20](archive/r20.md), [r23](archive/r23.md), [r27](archive/r27.md), [r39_backlog](archive/r39_backlog.md), [r43_sky](archive/r43_sky.md), [r52_misc](archive/r52_misc.md), [r58_open](archive/r58_open.md)

## 7. Stars

- The constructor stores on-start = Sunset Time + "Stars Post-Sunset Start", off-start = Sunrise Time - "Stars
  Pre-Sunrise Finish", fade = "Stars Fading Duration" (FUN_00439f60 near 0x43ac00). Code defaults: 1, 2, 2 (strings
  0x78608c, 0x786234). [settled; r20 §1, r43_sky §3]
- Star alpha (`ComputeStarAlpha` 0x440940; hour 0..24, no wrap trick): on-start..on-start + fade rises 0 to 1;
  off-start..off-start + fade falls 1 to 0; at or after on-start + fade, or before off-start, 1; otherwise 0. The result is
  multiplied by Glare View (+0xc, blended linearly with the next weather by t), and the stars hide below 0.001. With
  vanilla numbers: in 19-21, full 21-04, out 04-06. "Pre-Sunrise Finish" marks where the fade-out starts, not ends.
  [settled; r20 §1, r43_sky §3]
- Star vertex alpha (0x43d5f0): the halo vertices (one certain grey) get alpha 0. [settled; r120 §5]
- Star dome rotation (in 0x440c80): about Z by hour/24 x pi/2 plus fmod(daysPassed, 4.0) x 0.25 x 2pi, about 90 degrees
  of extra turn per day over a 4-day cycle. The constant 4.0 (double at 0x746bc0) is confirmed; the multiplier chain is
  confirmed. [settled; r120 §5]

Sources: [r20](archive/r20.md), [r43_sky](archive/r43_sky.md)

## 8. Moons

### 8.1 Settings
- [Moons] keys are loaded by 0x43ce50 (constructor 0x4443b0): per moon Size, Fade In Start/Finish, Fade Out
  Start/Finish, Axis Offset, Speed, Daily Increment, Fade Start Angle, Fade End Angle, Early Fade Angle; plus
  Script Color 255,20,20. Code defaults: Masser size 150, fade in 17..18, fade out 6..8, axis 35, speed 1.02, daily
  increment 1, angles 10/5, early 0.5; Secunda size 50, fade in 14..16, fade out 6..9, axis 50, speed 1.3, daily
  increment 1.2. [settled; r43_sky §3]

### 8.2 Phase
- `Moon::update` 0x444e20. Phase day = (floor(DaysPassed) + 16) % 24, the same clock for both moons. After the first
  update a new phase day (rise time and texture) is taken only once the day has changed and that moon is hidden.
  [settled; r52_sky §1, r43_sky §3]
- Textures by phase day, three days each, from day 0: `one_wan`, `new`, `one_wax`, `half_wax`, `three_wax`, `full`,
  `three_wan`, `half_wan` (jump table 0x4456e0, names 0x786d60..0x786ec4); 8 phases, a 24-day cycle. [corrected; r52_sky §1
  over r43_sky §3 (new, onequarter, half, threequarter, full)]
- `WeatherController::getMoonPhase` 0x442500 (behind GetMasserPhase 0x1146 / GetSecundaPhase 0x1147) reads Secunda's phase
  for either moon and returns 0 (new) to 4 (full): phases 1 and 7 give 1, 2 and 6 give 2, 3 and 5 give 3. [corrected;
  r69_open_rows §3, r52_sky §1 over r43_script §3 ("phase 0..7 of Masser")]
- That phase number is not the phase day / 3: 0 `new`, 1 `one_wax`, 2 `half_wax`, 3 `three_wax`, 4 `full`, 5 `three_wan`, 6
  `half_wan`, 7 `one_wan` (0x4456e0 to the number, 0x445718 to the file). So from phase day 0, three days each, the functions give
  1, 0, 1, 2, 3, 4, 3, 2. [settled; r72_guesses_and_rows §4]
- App (as of r69): `73_wg_scripts.js` `moonPhaseValue` answers Secunda for either function by the same table,
  1, 0, 1, 2, 3, 4, 3, 2.

### 8.3 Arc
- `calcTransitFraction` 0x446050: rise = fmod(phase day x Daily Increment, 24); span = (Sunset Time - Sunrise Time) /
  Speed, at most 23; set = fmod(rise + span, 24). Progress = (hour - rise) / span, or (24 - rise + hour) / span after
  midnight, and 0 outside rise..set. The moon turns progress x 180 degrees about X (negative sense), then Axis Offset
  about Z. [corrected; r52_sky §1 (H) over r43_sky §3 (M, operands not seen)]

### 8.4 Alpha and colour
- Disc alpha (`calcVisibilityFactor` 0x445780) is the minimum of: the hour factor (0 to 1 over Fade In Start..Finish,
  1 to 0 over Fade Out Start..Finish, 0 from Fade Out Finish to Fade In Start, else 1); the angle factor (0 below Fade End
  Angle E, up to 1 at Fade Start Angle S, 1 to 180 - S, down to 0 at 180 - E); and Glare View, blended over a change as
  for the sun. [corrected; r52_sky §1 over r43_sky §3 (hour x angle, a product)]
- S is Fade Start Angle (+0x34) and E Fade End Angle (+0x38). [settled; r81_open_rows §3]
- Shadow alpha (0x445a70) is the same with the angle ramp running from E - Early Fade Angle up to E. [settled; r52_sky §1]
- The third "daylight" term (0x445d40, sunrise/sunset windows x 0.6) has no visible effect: it is capped by the disc
  alpha and only joins the hide test (all under 0.001), which already needs that alpha under 0.001. [corrected; r52_sky §1
  over r43_sky §3 (a live third term)]
- The disc is white (the Script Color when TurnMoonRed sets flag +0x4a) at the disc alpha; the shadow quad takes the
  current sky colour at the shadow alpha. [settled; r52_sky §1, r43_sky §3]
- A moon is a flat square with corners at plus and minus Size, 512 units away (0x4443b0): half its width over the distance is Size / 512.
  [settled; r79_open_rows §1]

### 8.5 DaysPassed at a new game
- `resetStateOnLoadGame` 0x40e8a0 (run by a new game through `resetAlteredData`) writes DaysPassed = 1; 1 is also what
  `initScriptGlobals` 0x40ebf0 gives the global when no plugin defines it. [settled; r52_sky §2]
- `resetAlteredData` then re-reads every global that came from a plugin, so a new game starts at the plugins' GLOB value.
  [open (M); r52_sky §2]

Sources: [r72_guesses_and_rows](archive/r72_guesses_and_rows.md), [r43_sky](archive/r43_sky.md), [r43_script](archive/r43_script.md), [r52_sky](archive/r52_sky.md),
[r69_open_rows](archive/r69_open_rows.md)

## 9. Clouds

- On a weather change the cloud texture is swapped (0x4415e0, 0x441a10); fallback texture `tx_mooncircle_full_M`; a
  missing one logs "Weather %s texture not found" (0x4415e0). [settled; r43_sky §4, r42_game §2]
- Chain: 0x4100d0 -> `WeatherController::updateClouds` 0x43ec20 -> `updateCloudLayer` 0x43ed00, with each weather's +0xfc
  Cloud Speed, for the current and next layers. [corrected; r47_mwse_ida §6, r52_sky §7 over r43_sky §4 (consumers not
  found)]
- Each frame a layer's texture V grows by dt x 0.005 x Cloud Speed x 0.5. With Timescale Clouds (+0x19c) it grows by game
  hours passed x 0.005 x Cloud Speed x 30. When any V reaches 4, 4 is taken from all of them. Each layer uses its own
  weather's speed. [settled; r52_sky §7]
- Outside a change the next layer is hidden. During one its opacity is min(t / its Clouds Maximum Percent, 1) and the
  current layer's is 1 minus that. [settled; r52_sky §7]
- A change swaps the next layer's texture only (0x441a10); its scroll goes on from where the last change left it, and as a change ends it is copied to
  the current layer (0x440c80). App matches (`25_sky.js` `cloudStep`, 5.0.11). [settled; r73_reading_list §6.4]

Sources: [r73_reading_list](archive/r73_reading_list.md), [r42_game](archive/r42_game.md), [r43_sky](archive/r43_sky.md), [r47_mwse_ida](archive/r47_mwse_ida.md), [r52_sky](archive/r52_sky.md)

## 10. Land fog

### 10.1 Depth by time of day
- `ComputeLandFogDepth` 0x443fb0(hour): the ramp length is Fog Depth Change Speed hours (+0xec, default 1.0; not Sunrise
  Duration). Sunrise Time < h <= Sunrise Time + speed: night depth to day depth, linear; up to Sunset Time: day depth;
  Sunset Time < h <= Sunset Time + speed: day to night; otherwise night depth. During a change the two weathers' results
  blend as (1 - t) current + t next. Depths are Land Fog Day Depth (+0xf4) and Land Fog Night Depth (+0xf8). [settled;
  r20 §5, r43_sky §2]
- The depth goes into the fog property at fog+0x18, clamped >= 0: per frame in FUN_00440c80 for exteriors (or
  `ComputeUnderwaterFogAmount` 0x444250 when the eye is underwater, +0x199), and through `GUESS_SetFogDepth` 0x48a2d0 for
  interiors. [settled; r23 §1, r43_sky §2]
- Interiors (`GUESS_ApplyUnderwaterFog` 0x4e2280): a cell with the fog flag uses its density (0x28) times the underwater
  amount; a cell without gets 1.0; the interior colour comes from the cell. [settled; r23 §1]

### 10.2 Depth to distances
- The renderer's render-state function FUN_006b8a00 (called from 006b82a0) turns depth into distances, only for linear fog:
  it sets D3D FOGTABLEMODE linear (state 0x23 = 3) when the fog property's function bits are 0. With near and far from the
  camera frustum (written at 006ac98e by the renderer's camera-set code, no Ghidra function: state+0x140 near, +0x144 far,
  +0x148 far - near): fogStart (state 0x24) = far - depth x (far - near); fogEnd (state 0x25) = far + depth x (far - near) x
  C, with C = 1/maxFog - 1 (state +0x14c, set at 006ac320; maxFog +0x150 defaults 1.0, no other writer found, so C = 0 and
  fogEnd = far). [settled; r23 §1]
- So start = far(1 - depth) + near x depth: OpenMW's view x (1 - depth) up to the small near term. Depth 0 gives start =
  end = far (no fog before the far plane), not an infinite end. Depth above 1 (underwater 2.5) gives a negative start:
  fog already about 60 percent at the eye. [settled; r23 §1]
- The near term is as above, and the far of both cameras is the View Distance slider's, 2500 to 7168 (0x638140). [settled; r120 §5]
  App (as of r23): `openmwFog` uses start = far - depth x (far - near), end = far; `underwaterFog` and the distant-fog path
  were not changed.

Sources: [r20](archive/r20.md), [r23](archive/r23.md), [r43_sky](archive/r43_sky.md)

## 11. Underwater

- Colour (FUN_00442610): while the eye is underwater (+0x199), colour = UnderwaterColor x w + weather colour x (1 - w),
  w = UnderwaterColorWeight clamped 0-1. Code defaults: UnderwaterColor "100,175,250", weight 0.5. [settled; r20 §6,
  r43_sky §2]
- Fog amount (`ComputeUnderwaterFogAmount` 0x444250, used by 0x4e2280): an interior that does not behave like an exterior
  uses UnderwaterIndoorFog. Otherwise a lerp by hour on fixed anchors, not the fog timings: 0 to Sunrise Time, night to
  sunrise value (t = h / Sunrise Time); Sunrise Time to midday (midpoint of sunrise and sunset), sunrise to day; midday
  to Sunset Time, day to sunset; Sunset Time to 24, sunset to night (t = (h - Sunset Time) / (24 - Sunset Time)). The
  anchors are the [Water] keys UnderwaterSunriseFog, UnderwaterDayFog, UnderwaterSunsetFog, UnderwaterNightFog and
  UnderwaterIndoorFog. Clamped >= 0 and written to the fog depth (0x48a2d0), so it becomes distances as in 10.2.
  [corrected; r23 §1, r43_sky §2 over r20 §6 (amount-to-distance low confidence)]

Sources: [r20](archive/r20.md), [r23](archive/r23.md), [r43_sky](archive/r43_sky.md)

## 12. Wind and precipitation

### 12.1 Wind
- Base speed = min(Wind Speed x 8, 70). Each frame the stored speed (the base if it is zero) moves by (rand - 0.5) x k x
  base, and the step is kept only if the result stays strictly between base / 2 and 2 x base: k = 0.5 for rain and
  thunder, 1 for clear (0x446de0), snow, blizzard and ashstorm. So the walk depends on frame rate. [corrected; r52_sky §3
  over r43_sky §4 ("jittered", unspecified)]
- Direction is +Y for clear, rain, thunder, snow and blizzard. Ash and blight blow away from Red Mountain: normalized
  (camera XY - (25000, 70000)). The blended wind is current x (1 - t) + next x t (0x441fe0). [settled; r52_sky §3,
  r43_sky §4]
- Clear's update 0x446de0 is its own; cloudy is 0x447b80, foggy 0x448990, overcast 0x449850. Blight jitters its wind with
  k = 1. [settled; r69_open_rows §6]
- Precipitation tilts about X by atan(speed x 0.02): negative for rain and thunder (the top upwind), positive for snow (r120 §4). [settled; r52_sky §3,
  r43_sky §4]

### 12.2 Rain (0x44ab50)
- Target drops = floor((w - Rain Threshold) x Max Raindrops / (1 - Threshold)). [settled; r52_sky §4, r43_sky §4]
- Each frame, with a chance of (target - active) / target, (target - active) x dt / Entrance Speed drops are added, at
  least one. [settled; r69_open_rows §6]
- Code defaults: diameter 300, height 150..200, Rain Threshold
  0.6, Entrance Speed 5, Max Raindrops 200, Land Fog Depth 1.5. Pools are built by 0x43c030 from Raindrop.nif and
  BM_Snow_01.nif, as many drops as the larger of rain's and thunder's Max Raindrops. Thunder: threshold 0.7, height
  150..200, Entrance Speed 10. [settled; r121 (0x44b4c0, 0x449be0)]
- Sounds: the ambient loop's volume is x w and plays from w >= 0.05; the rain loop's volume is (w - Rain Threshold) /
  (1 - Threshold), clamped 0..1 (x w instead while both sides of a change are rain or thunder). [corrected; r52_sky §5 over
  r43_sky §4 (rain loop "x w from w >= threshold")]
- Ripples: Rain Ripples / Snow Ripples flags (default off), Ripple Radius 1000, 3 per drop, scale and speed 1.0. [settled;
  r43_sky §4]
- Snow Ripple Radius scatters each ring round its flake (0x4525d0), with no test of the eye's distance and only where the land is at or below 0. With the
  pixel shader water a ring is a stamp in the ripple field, without cap, scale or speed; else a pool of MaxNumberRipples sprites (0x51c1e0). [settled; r95_would_attack_music_ripples_drain §3]

### 12.3 Thunder (0x44c760)
- Rain as above with its own fields. A strike needs w >= Thunder Threshold and rand01 <= 0.2 x w x Thunder Frequency x dt
  (code defaults: frequency 0.10, threshold 0.70). [settled; r52_sky §4, r43_sky §4]
- A strike plays one of up to four sounds. With n thunder sounds loaded, picking sound i (from 0) adds (n - i) / n to the
  flash level (1, 3/4, 1/2, 1/4 with four); with none loaded it is set to 1. On frames without a strike it falls by dt x
  Flash Decrement (default 4.0), to 0. The level lights the sun and fog colours (section 5). [corrected; r52_sky §4 over
  r43_sky §4 (flash set to 1; consumer not traced)]

### 12.4 Snow (`WeatherSnow::simulate` 0x4502a0)
- Fields snowRadius, snowHeightMin/Max, snowThreshold, snowEntranceSpeed, snowflakesMax (Max Snowflakes) at
  +0x318..+0x32c; flakes made by `WeatherParticleSnowflake::create` 0x452300 and moved by `::update` 0x4525d0. Code
  defaults Snow Gravity Scale 0.25, Snow High Kill and Low Kill 700. [settled; r47_mwse_ida §6, r43_sky §4, r52_sky §8]
- Target flakes = floor((w - Snow Threshold) x Max Snowflakes / (1 - Threshold)). Per frame, by chance, up to (target -
  active) x dt / Entrance Speed, rounded up, are added, when the roll is at or under (target - active) / target [r115 §1]; after an immediate weather switch or a cell change, all at once. [settled;
  r52_sky §8]
- The snow node's material alpha is (w - Threshold) / (1 - Threshold); hidden below the threshold and underwater.
  [settled; r52_sky §8]
- A flake moves with the blended wind plus Snow Gravity Scale x the stored gravity in Z (-75 per second at the defaults).
  It wraps around the player: sideways in a square of side diameter, vertically between -Low Kill and +High Kill. Below
  the water level it is hidden (and makes ripples when Snow Ripples is on). [settled; r52_sky §8]
- A flake starts at a random x and y across the diameter and a random z between the heights, and lives 7.5 to 30 s.
  While it is under the water it makes Per Flake ripples every frame, each at a random offset within the radius, where
  the land is under the water. [settled; r69_open_rows §6] Each frame flakes are added with chance (target -
  active) / target, at least one, as rain does. [settled; r70_open_rows §10]
- The start is over the player's position, between Snow Height Min and Max, or from Low Kill to High Kill when all come at once. One past Low Kill always wraps;
  a flake (7.5 to 30 s at first, then 15 s more each time [r115 §1]) leaves only by age, and only while snow is the current weather and a change is under way. Flakes are drawn with vertex colors ignored and white
  emissive (0x43c030), so no light touches them, and turned flat to the screen: BM_Snow_01.nif's root is a NiBillboardNode, which
  undoes the wind's tilt. [corrected; r120 §4 over r73_reading_list §6 (not turned to the eye)] The rain's and the snow's
  depth property has both bits clear: always pass, no write (0x6b833b). Both are blended and wait for the far-to-near pass [settled;
  r77_open_rows §7], so they are drawn over nearer walls and roofs too. [open (M: not watched in the game); r77_open_rows §7]
  App (5.0.11): `44_wg_precip.js` `depthAsGame` draws them with no depth test; Play's Options switch "Rain and snow behind walls" tests it.
- A ripple is one flat quad 1 unit under the surface: frames `water\<RippleTexture>NN.tga`, life RippleLifetime, size from RippleScale
  x to y, alpha through the three RippleAlphas at 0, 0.75 and the end of its life. None is made within 10 units of one in its first
  half; the oldest is reused when all are busy. [settled; r70_open_rows §10]
- App (as of r69): `44_wg_precip.js` `_snowStep` makes ripples every frame a flake is under the water, up to the 256 a step of `rainHit`.
- App (as of r73 change 16, 5.0.11): `44_wg_precip.js` `_snowStep` adds flakes by the chance with at least one, starts them over the player
  (`_snowAt`; the Preview's eye stands in), fills Low Kill to High Kill at a snap, always wraps past Low Kill and lets a flake go only by age
  while snow gives way (`25_sky.js` `snowNow` `ending`); `_drawSnow` draws the flake shape unlit (uLit 2, white emissive) with the wind's tilt.
  The details left to read are in TODO.md "Snow". [settled for the change; r73_reading_list §6.3]

### 12.5 Blizzard (`WeatherBlizzard::simulate` 0x451380)
- No particles are spawned. From w >= Storm Threshold the storm node is shown (not underwater), its particle materials at
  alpha (w - T) / (1 - T), turned a fixed 270 degrees about Z. Wind and ambient loop as above. [settled; r52_sky §9,
  r47_mwse_ida §6]

### 12.6 Ash storm and blight (0x44ddb0, 0x44efb0)
- Wind speed Wind Speed x 8, capped 70, with jitter; the cloud node is rotated to face the wind; the storm is shown when
  w >= Storm Threshold with alpha (w - T) / (1 - T). [settled; r69_open_rows §6]
- Blight also rolls disease each frame: a roll of 0..1 at or under w x chance x dt adds a random one of its list to the player's own spells, with no
  resistance and no message. [corrected; r73_reading_list §6 over r69_open_rows §6 ("casts")] Nothing then starts its effects on the player: the one
  starter (0x52c9b0) runs for the player only at the program's starting cell, the birthsign window and a quick start, not at a load. [corrected; r75_play_plan_and_open_rows §6
  over r73_reading_list §6 ("the next load")] The chance is `[Weather Blight] Disease Chance` (0x44ee14, default
  .050); the threshold is a constant 1, no key. The list is every SPEL of type 2 with no Corprus effect (132), in load order (0x4415e0).
  [settled; r73_reading_list §6] So the blight stands in the list with no effect on the numbers, and nothing starts it later: the add
  (0x4ac880) refuses a spell already there, and AddSpell does nothing for one carried; only a RemoveSpell and then an AddSpell does. [settled; r105_blight_heights_placeatme §1]
- App (2026-12-29): Play's `95_wg_play_fight.js` `blightStep` rolls it outdoors and adds the blight unstarted (`_blightIdle`, kept in
  Play's saves): GetSpell, GetBlightDisease and the cures see it, the numbers do not; AddSpell of the same spell starts it (the game: does not, r105 §1).
  `[Weather Blight] Disease Chance` reaches the page as `diseaseChance` (viewcore `weather.rs`). Code Patch fix 72 turns it
  off. [settled; r73_reading_list §6.1, r75_play_plan_and_open_rows §6.1]

Sources: [r75_play_plan_and_open_rows](archive/r75_play_plan_and_open_rows.md), [r73_reading_list](archive/r73_reading_list.md), [r43_sky](archive/r43_sky.md), [r47_mwse_ida](archive/r47_mwse_ida.md), [r52_sky](archive/r52_sky.md),
[r69_open_rows](archive/r69_open_rows.md),
[r70_open_rows](archive/r70_open_rows.md)

## 13. Water plane

- Fixed-function path: constructor FUN_0051bb30, node FUN_0051d790, tiles FUN_0051e240. The node "Water Node" blends
  SRC_ALPHA / INV_SRC_ALPHA, z-test on and z-write off, with a white material (ambient 1,1,1, diffuse 1,1,1, specular and
  emissive 0, material alpha left at the default 1.0, FUN_006db0a0); no per-frame colour or alpha change was found. So
  colour = texture x scene lighting and alpha = the texture's own alpha. Textures\water\waterNN.tga frames, SurfaceFPS
  15, SurfaceTileCount 8, divisor 2; the cell centre is (cx<<13) + 4096. The draw 0x51c550 changes only the NoSorter bit. [settled; r120 §5]
- The pixel-shader "NVWater" path is separate and was not read. [open (unread); r23 §4]

Sources: [r23](archive/r23.md)

## 14. How a shape is drawn

### 14.1 NoSorter and the alpha sort
- `NiAlphaAccumulator::RegisterObject` 0x429b90 (slot 13 of vtable 0x7468d0) queues a shape for the far-to-near sort only
  when its alpha property has blending on (bit 0), and not when bit 13 (NoSorter) is set while the accumulator's
  "observe NoSortHint" byte (+0x48) is on; the main window sets the accumulator to heed it (0x429a8e; both constructors
  FUN_006cf710 and FUN_006cf790 set it). A shape not queued is drawn at once at its place in the walk (NiTriShape display
  FUN_006e4f90). The alpha-test bit (9) plays no part; depth writes come from the NiZBufferProperty. [corrected; r58_open
  §20, r27 §1 over r26 §3 (accumulator code not found)]
  App (as of r58): `06_gl.js` is right.

### 14.2 Vertex colours (NiVertexColorProperty)
- The renderer's light/material state function is FUN_006bb200 ("NiDX8LightManager::SetState" 0x7c3e18; vtable offset
  0xc8 = SetRenderState; D3D8 states 0x89 LIGHTING, 0x91 DIFFUSEMATERIALSOURCE, 0x93 AMBIENTMATERIALSOURCE, 0x94
  EMISSIVEMATERIALSOURCE). Inputs: the property's source mode (+0x18: 0 ignore, 1 emissive, 2 ambient+diffuse) and
  lighting mode (+0x1c: 0 emissive only, 1 emissive+ambient+diffuse). [settled; r26 §4]
- Lighting mode 1 (the usual): lights on (flag this+0x45 = 1, state 0x89 = 1). Source 0: emissive, ambient and diffuse all
  from the material (vertex colours unused); source 1: emissive from the vertex colour, ambient and diffuse from the
  material; source 2: ambient and diffuse from the vertex colour, emissive from the material. [settled; r26 §4]
- Lighting mode 0: lights are not applied (flag 0x45 = 0). With source 1, or any value above 2, lighting is switched off
  (0x89 = 0), so the output is the raw vertex colour (and texture). With source 0 or 2, lighting stays on with no lights
  (the material emissive remains; the vertex colour is not the output). [settled; r58_open §28, r26 §4]
- A shape with no NiVertexColorProperty inherits the world root's: ambient and diffuse from the colours, lit
  (0x418740-0x418780). [corrected; r58_open §28 over r26 §4 (not read; assumed the NetImmerse default)]
- A shape with no vertex colours in its data has nothing to use whatever the property says. [open (not read, expected);
  r26 §4]
  App (as of r58): right on both.

### 14.3 Apply mode REPLACE
- With a base map, apply mode REPLACE turns the lighting off and shows the texture alone, with no light and no vertex
  colour (0x6bb200, 0x6b56b0). [settled; r58_open §28]
  App: `gardenfell-nif` `nif.rs` (gardenfell patch 0045) marks such a shape and draws the texture alone. [App line checked 2026-12-28]

### 14.4 UV sets
- In 0x6b41b0 the base map always takes UV set 0, whatever it names. Dark, detail, glow and decal maps take the set they
  name or, past the end, the shape's last set (0x6b439c-0x6b43a4). [corrected; r58_open §28 over r26 §2 (not settled;
  no clamp found)]
  App (as of r58): `nif.rs` `uv_set_of` and the glow map fall to set 0, which differs only with two or more sets and a map
  naming one past the end.

### 14.5 Depth test
- Depth is less-or-equal (0x6b7d70, 0x6b8321-0x6b833f), so of two surfaces at one depth the later drawn wins; with the
  property's test bit off, always. The world root sets test, write and less-or-equal (0x4180c0). [settled; r58_open §29]

### 14.6 The mesh root's transform
- The mesh root's own placement is thrown away (0x4e81a0, 0x4e8450): the reference's position, rotation and scale (x the
  object's) overwrite it. [corrected; r58_open §29 over r26 §1 (inferred, writer not found)]
  App (as of r58): `node_trafo` is right.

Sources: [r26](archive/r26.md), [r27](archive/r27.md), [r58_open](archive/r58_open.md)

## 15. Chameleon's alpha

- `chameleon` 0x460be0, only while no Invisibility runs: N = the Chameleon sum, at most 75, and for the player at least
  25; alpha = 1 - N / 100. At a sum of 0 or less, 1. So a model never goes below 0.25, and the player shows 0.75 or less
  from the first point. It is set again only when the sum changes, or when the model stands opaque. [settled; r58_open §7]
  App (as of r58): `93_wg_magic.js` `alpha` lacks both limits (100% gives 0); nothing draws it yet.

Sources: [r58_open](archive/r58_open.md)

## 16. Other rows filed here

- TryArchiveFirst: -1 loads no archive at all (0x47a68a). Otherwise a BSA with its name list (Morrowind.bsa has one, and
  the game always reads it) is checked file by file: every entry whose loose twin is newer than the BSA is switched off.
  The value 0 matters only for an archive without names. [settled; r58_open §20]
- Cell ring bits (0x486620): 1 south, 2 north, 4 west, 8 east, 0x10 south-west, 0x20 north-west, 0x40 south-east; 0x80
  north-east by the pattern. [settled for 1..0x40, open (M) for 0x80; r58_open §29]

Sources: [r58_open](archive/r58_open.md)
