# r43 sky and weather in Morrowind.exe (Morrowind.Original.exe, base 0x400000)

Read-only research. Facts in my own words; H/M/L = high/medium/low confidence.
Key sources: ConstructWeatherManager 0x439f60 (reads the INI), UpdateSkyAndWeatherPerFrame 0x4100d0.

## 1. Weather choice and transition

Manager layout (H): weather record pointers at +0x14..+0x38 in region index order (0 Clear, 1 Cloudy, 2 Foggy, 3 Overcast,
4 Rain, 5 Thunder, 6 Ash, 7 Blight, 8 Snow, 9 Blizzard). +0x3c current weather, +0x40 next weather, +0x170 blend t,
+0x174 next-change hour target, +0xc day counter, +0x16c Hours Between Weather Changes.

- Region roll, RollRegionWeatherFromChances 0x4812a0 (H): rand()%100 against the running sum of the ten signed chance bytes at
  region+0x50..0x59. The first index whose cumulative sum exceeds the roll goes into region+0x74 (current weather index).
  If the chances total under 100 and the roll lands past the total, the region keeps its weather. Then marks the region modified.
  Run once per region at game start (0x40e790) and whenever the timer fires. Loader warning "Weather Chances do not total 100 percent" at 0x789f84.
- Timer, GUESS_WeatherTimeStep 0x441990 (H): if the day counter is negative it is zeroed; returns false while hour <= target and counter == 0;
  otherwise target += Hours Between Weather Changes (+0x16c, [Weather] key, code default 12), wraps at 24 (counter++), returns true.
  Per frame (0x4100d0 step 2) a true result rolls every region and refreshes the last region. No GMST is involved; all timing is Morrowind.ini [Weather].
- Following the player's region (H): if the player's cell is exterior (or behaves like one; region = cell+0x90 via 0x4e28d0) and the region's index differs from
  the manager's current type (0x4424e0, -1 if none): with no current weather or the dialogue window open it calls SetWeatherImmediate 0x441c40, else StartWeatherTransition 0x441a10.
- StartWeatherTransition 0x441a10 (H): only if blend == 0. Sets next = table[idx], blend = 0.01, loads next cloud texture into the second cloud layer, zeroes wind vectors.
- SetWeatherImmediate 0x441c40 (H): current = table[idx], blend 0, next null, cloud texture set, hides ash/blight/blizzard nodes; if a transition is half-way it retargets next.
  Also called on world load, cell-leave cleanup and plugin load.
- Per-frame transition, GUESS_UpdateWeatherFog 0x440c80 (H): if blend >= 1, next becomes current (old one told to stop). If blend > 0: blend += dt x next.TransitionDelta (record +8), clamp 1.
  Current weather Update gets weight (1-blend), next gets (blend); all colours/fog/sounds/particles are linear blends by these weights.
- Interiors (H): EnterCell 0x4415e0 clears the disabled flag; weather is null in a pure interior; interiors use cell fog colour/depth (0x48a2d0).
- Script ChangeWeather (H): 0x4812f0 only sets region+0x74 = idx (0..9) and marks modified; the per-frame step does the real change (so it fades with Transition Delta, or snaps if a dialogue is open).
- Script ModRegion (H): opcode in 0x505770 (near 0x50c373): writes the 10 chance bytes (0x481230 each), then immediately re-rolls via 0x4812a0, marks modified.
- Weather record fields (H): +4 type, +8 Transition Delta, +0xc Glare View, +0x14..+0xd0 ambient/fog/sky/sun colours (sunrise, day, sunset, night each),
  +0xd4 sun disc sunset colour, +0xf0 Clouds Maximum Percent, +0xf4/+0xf8 Land Fog Day/Night Depth, +0xfc Cloud Speed, +0x100 Wind Speed, +0x104 cloud texture.

## 2. Per-frame colours (all H unless noted)

- Keys ([Weather], defaults from the constructor): Sunrise Time 6, Sunset Time 18, Sunrise/Sunset Duration 2, Fog Depth Change Speed 1.0. Pre/post windows
  (code defaults, ini overrides): ambient pre-sunrise 0, post-sunrise 2, pre-sunset 2, post-sunset 0; fog same; sky and sun 0. (The Preview's per-kind defaults differ, but the ini supplies real values.)
- Four periods: night, sunrise, day, sunset. Sunrise window = [Sunrise - pre, Sunrise + Duration + post]; first half night->sunrise colour, second half sunrise->day, so the sunrise colour peaks
  at the window midpoint. Sunset likewise. Functions: ComputeSkyColor 0x43e000, ComputeAmbientColor 0x43ef80 (adds player light bonus to all channels), ComputeSunColor 0x43f5f0,
  GUESS_BlendWeatherSkyColors 0x43ec20; per-kind current/next blenders 0x443350..0x443df0 (M).
- Order of work (0x4100d0 exterior path): blend sky colours, sky colour, light directions (0x43ede0), ambient, sun, sun position, glare occlusion (0x440250), moons (0x440920), stars, sky node positions (camera-centred), renderer clear/fog colour from +0x9c.
- Land fog depth, ComputeLandFogDepth 0x443fb0: ramps between day and night depth over Fog Depth Change Speed hours, blended by weather weights. Result clamped >= 0 into fog+0x18. Depth to distance: start = far - depth x (far - near), end = far (from earlier r20).
- Underwater, 0x444250/0x442610: [Water] UnderwaterSunrise/Day/Sunset/Night/IndoorFog (5 each) are fog anchors by time; UnderwaterColor "100,175,250", weight 0.5; colour = UnderwaterColor x w + weather colour x (1-w).
- Interior: cell fog colour/depth, no weather (see section 1).

## 3. Sun and moons

- Sun path, UpdateSunPosition 0x43ff80 (H): constants (-400, 75, -100) set in the constructor; straight tent line, light at (-x, -75, 400-|x|) across Sunrise to Sunset+Duration; a mirrored pass at night.
- Sun disc alpha (H): ramps over Sunrise/Sunset Duration, min with Glare View (blended across a transition with a Clouds Maximum Percent quirk). Disc colour white until Sunset - Sun Pre-Sunset, then lerps to Sun Disc Sunset Color.
- Glare fader, 0x442570: triangle between sunrise and sunset x Sun Glare Fader Max (0.8, clamp 0..1) x Glare View x (1 - angle/Angle Max 15 degrees). Occlusion tests (0x440250, M): every third frame a ray from the player toward the sun (8000 units); fader fades about 4 per second; skipped underwater.
- Stars, ComputeStarAlpha 0x440940 (H): fade-in start = Sunset + Stars Post-Sunset Start (1), fade-out start = Sunrise - Stars Pre-Sunrise Finish (2), duration Stars Fading Duration (2). Vertex alpha 0x43d5f0 (M): halo vertices (245 grey) alpha 0. Glare View multiplies, blended linearly by t.
- Star dome rotation (M-H, 0x440c80): rotation about Z of hour/24 x pi/2 plus fmod(daysPassed, 4.0) x 0.25 x 2pi, i.e. about 90 degrees of extra turn per day over a 4-day cycle. The fmod constant 4.0 (double at 0x746bc0) is confirmed; the multiplier chain is read from disassembly, not an explicit decompile.
- Moons ([Moons] INI, loaded by 0x43ce50, constructor 0x4443b0): per-moon keys size, fade in start/finish, fade out start/finish, axis offset, Speed, Daily Increment, Fade Start/End Angle, Early Fade Angle; plus Script Color 255,20,20.
  Code defaults (ini overrides), H for values read: Masser size 150, fade in 17..18, out 6..8, axis 35, speed 1.02, daily 1, angles 10/5, early 0.5; Secunda size 50, fade in 14..16, out 6..9, axis 50, speed 1.3, daily 1.2.
- Phases (H): stage = (daysPassed + 16) % 24, 3 days per phase, 8 phases, 24-day cycle for both moons, textures *_new/_onequarter/_half/_threequarter/_full. Both moons use the same phase clock; they differ only in position and fade.
- Arc (M): progress = (hour - rise)/span, span = (Sunset - Sunrise)/Speed capped at 23 h, rise = fmod(stage x DailyIncrement, 24) (the FPU operands were not directly visible); angle = progress x 180 degrees.
- Alpha (M): hour fade (in/out start/finish) x horizon angle fade, min with Glare View; shadow alpha uses angles shifted by Early Fade Angle; a third daylight term uses sunrise/sunset windows x 0.6; hidden when all three < 0.001. TurnMoonRed uses the Script Color via flag +0x4a.

## 4. Clouds, precipitation, storms

- Cloud texture swap on weather change (H, 0x4415e0, 0x441a10); fallback texture tx_mooncircle_full_M. Cloud scrolling: the consumers of Cloud Speed (+0xfc) and Timescale Clouds (manager +0x19c) were NOT found in the updates I read (L, unresolved).
- Rain (0x44ab50, M-H): wind = Wind Speed x 8 capped 70, jittered; target drops = floor((w - Rain Threshold) x Max Raindrops / (1 - Threshold)), spawn rate (target - active) x dt / Entrance Speed; sound volume x w, ambient loop from w >= 0.05, rain loop from w >= threshold; root tilt = atan(wind x 0.02). Code defaults: diameter 300, height 150..200, threshold 0.6, entrance 5, max 200, land fog depth 1.5. Precip Gravity default 300; pools built by 0x43c030 from Raindrop.nif / BM_Snow_01.nif.
- Ripples (H): Rain Ripples / Snow Ripples flags (default off) with Ripple Radius 1000, 3 per drop, scale/speed 1.0.
- Thunder (0x44c760, M-H): rain as above with its own fields; per-frame strike if rand01 <= w x Thunder Frequency x dt x 0.2 and w >= Thunder Threshold (defaults 0.10 and 0.70). Strike plays one of up to four sounds, flash level +0x178 = 1; flash decays dt x Flash Decrement (4.0). Consumer of the flash level (lighting) not traced.
- Ash/Blight (0x44ddb0, 0x44efb0, M-H): wind direction = normalized (camera XY - (25000, 70000)), i.e. blowing away from Red Mountain; speed Wind Speed x 8 cap 70 with jitter; cloud node rotated to face; shown when w >= Storm Threshold with alpha (w - T)/(1 - T). Blight additionally rolls disease per frame vs w x frequency x dt and casts a random disease from its list on the player (L-M on key names).
- Snow (0x4502a0) and Blizzard (0x451380) updates not read; only: Max Snowflakes (+0x32c), Snow Gravity Scale 0.25, Snow High/Low Kill 700.

## 5. Differences from the Wraithguard Preview (ranked)

Preview checked: ui/src/25_sky.js (colour windows, sun path, stars, glare already follow r20/r23), 43_wg_rain.js, 44_wg_precip.js, 06_gl.js cloud speed.
Already matching the game: colour window midpoint peak, sun tent path and constants, glare fader maths, disc colour/alpha, star fade (fade-out starts at Sunrise - pre, already corrected), land fog depth.

1. No weather simulation: the Preview shows one chosen weather; the game rolls region chances, re-rolls every Hours Between Weather Changes (12), follows the player's region and cross-fades by Transition Delta (blend += dt x delta, linear). H.
2. No moons at all (24-day cycle, 3 days per phase, arcs, fade windows, axis offsets). H.
3. Precipitation uses OpenMW constants (650/1350 drops, gravity 575, box 600, heights 200..700) instead of the game's per-weather record values and the threshold-scaled drop count with Entrance Speed. M-H.
4. No thunder: strike roll, sounds, flash level and decay absent. H.
5. Ash/blight storm: wind direction from (25000, 70000) matches; the game's storm alpha ramp (w - threshold)/(1 - threshold), wind speed jitter and blight disease roll are not modelled. M.
6. Star dome daily rotation (about 90 degrees per day, 4-day cycle) not present. M.
7. Cloud speed formula and Timescale Clouds: unresolved in the game binary here. L.
8. Sun glare occlusion rays (every third frame, ~4/s fade) not modelled; sunGlare comment says nothing reads it. M.
9. Underwater fog four-anchor values and underwater colour blend: check against 35_underwater.js (not re-verified this run). L.
