# r52: sky and weather arithmetic (2026-12-21)

Read in `/MW/Morrowind.Original.exe` (Ghidra, read only; Astra's names), disassembly checked where x87 matters.
Confidence: H read in the code, M part inferred. Settles the unread items of `r43_sky.md`.
w below is a weather's weight: 1 - t for the current one, t for the next.

## 1. Moons (`Moon::update` 0x444e20)
- **H** Arc (`calcTransitFraction` 0x446050): rise = fmod(phase day x Daily Increment, 24); span = (Sunset - Sunrise) /
  Speed, at most 23; set = fmod(rise + span, 24). Progress is (hour - rise) / span, or (24 - rise + hour) / span after
  midnight, and 0 outside rise..set. The moon turns progress x 180 degrees about X (negative sense), then Axis Offset
  about Z.
- **H** Phase day = (floor(DaysPassed) + 16) % 24. After the first update, a new phase day (rise time and texture) is
  taken only once the day has changed and that moon is hidden.
- **H** Textures by phase day, three days each, from 0: `one_wan`, `new`, `one_wax`, `half_wax`, `three_wax`, `full`,
  `three_wan`, `half_wan` (jump table 0x4456e0, names 0x786d60..0x786ec4). This **differs from the Preview's list**.
- **M** `WeatherController::getMoonPhase` 0x442500 returns 0 (new) to 4 (full) and reads Secunda's phase for either
  index. Its callers were not read.
- **H** Disc alpha (`calcVisibilityFactor` 0x445780) is the **minimum** (not the product) of:
  - hour factor: 0 to 1 over Fade In Start..Finish, 1 to 0 over Fade Out Start..Finish, 0 from Out Finish to In Start,
    else 1;
  - angle factor (E = Fade End Angle, S = Fade Start Angle): 0 below E, up to 1 at S, 1 to 180 - S, down to 0 at
    180 - E (**M** for which key is which field);
  - Glare View, blended over a weather change as for the sun (Clouds Maximum Percent).
- **H** Shadow alpha (0x445a70) is the same with the angle ramp from E - Early Fade Angle up to E.
- **H** The third "daylight" term (0x445d40, x 0.6) has **no visible effect**: it is capped by the disc alpha and only
  joins the hide test, which already needs that alpha under 0.001.
- **H** The disc is white (the Script Color when turned red) at the disc alpha; the shadow quad takes the current sky
  colour at the shadow alpha.

## 2. DaysPassed at a new game
- **H** `resetStateOnLoadGame` 0x40e8a0 (run by new game through `resetAlteredData`) writes DaysPassed = 1.
- **M** `resetAlteredData` then re-reads every global that came from a plugin, so a new game starts at the plugins'
  GLOB value. 1 is also what `initScriptGlobals` 0x40ebf0 gives the global when no plugin defines it.

## 3. Wind
- **H** Base speed = min(Wind Speed x 8, 70). Each frame the stored speed (the base if it is zero) moves by
  (rand - 0.5) x k x base, and the step is kept only if the result stays strictly between base / 2 and 2 x base.
  k = 0.5 for rain and thunder; 1 for clear (0x446de0), snow, blizzard and ashstorm. So the walk depends on frame rate.
- **H** Direction is +Y for clear, rain, thunder, snow and blizzard (ash and blight: `r43_sky.md` 4). The blended wind
  is current x (1 - t) + next x t (0x441fe0).
- **H** Precipitation tilts about X by atan(speed x 0.02): negative for rain and thunder, positive for snow.

## 4. Thunder flash (0x44c760)
- **H** A strike needs w >= Thunder Threshold and rand01 <= 0.2 x w x Thunder Frequency x dt.
- **H** With n thunder sounds loaded, picking sound i (from 0) **adds** (n - i) / n to the flash level (1, 3/4, 1/2,
  1/4 with four); with none it is set to 1. On frames without a strike it falls by dt x Flash Decrement, to 0.
- **H** The level is added to every channel of the **sun colour and the fog colour** (`lerpSun*`, `lerpFog*`
  0x442bd0..0x443ed0, all four times of day), capped at 1, before the underwater blend. Ambient and sky do not read it.
- **H** Rain drop target: floor((w - Rain Threshold) x Max Raindrops / (1 - Threshold)).

## 5. Weather sounds
- **H** Ambient loop: volume x w (`Weather::transition` 0x446170); starts at w >= 0.05 and stops below.
- **H** Rain loop: volume x (w - Rain Threshold) / (1 - Threshold), clamped to 0..1; x w instead while both sides of a
  change are rain or thunder (0x44a840, 0x44c360).
- **H** Thunder claps play at full effects volume.

## 6. Code defaults (the INI normally overrides)
- **H** Transition Delta: .030 clear, cloudy, foggy, overcast, rain, snow, blizzard; .035 ashstorm; .040 thunderstorm,
  blight.
- **H** Storm Threshold: .7 ashstorm and blight, .5 blizzard.
- **H** Precip Gravity: 300, stored negated.

## 7. Cloud Speed (`updateClouds` 0x43ec20, `updateCloudLayer` 0x43ed00)
- **H** Each frame the layer's texture V grows by dt x 0.005 x Cloud Speed x 0.5. With Timescale Clouds it grows by
  game hours passed x 0.005 x Cloud Speed x 30. When any V reaches 4, 4 is taken from all of them.
- **H** Each layer uses its own weather's speed. Outside a change the next layer is hidden. In one, its opacity is
  min(t / its Clouds Maximum Percent, 1) and the current layer's is 1 minus that.

## 8. Snow (0x4502a0, flakes 0x4525d0)
- **H** Target flakes = floor((w - Snow Threshold) x Max Snowflakes / (1 - Threshold)). Per frame, by chance, up to
  (target - active) x dt / Entrance Speed are added; after an immediate weather switch or a cell change all at once.
- **H** The snow node's material alpha is (w - Threshold) / (1 - Threshold); it is hidden below the threshold and
  underwater.
- **H** A flake moves with the blended wind, plus Snow Gravity Scale x the stored gravity in Z (-75 per second at the
  defaults). It wraps around the player: sideways in a square of side diameter, vertically between -Low Kill and
  +High Kill. Below the water level it is hidden (and makes ripples when Snow Ripples is on).

## 9. Blizzard (0x451380)
- **H** No particles are spawned here. From w >= Storm Threshold the storm node is shown (not underwater), its particle
  materials at alpha (w - T) / (1 - T), turned a fixed 270 degrees about Z. Wind and ambient loop as above.

## Still unread
- Script functions for the moon phase; the moon quad's size on screen.
- Which weathers besides Clear share 0x446de0, and whether blight jitters its wind (0x44efb0).
