# r47: open questions checked against MWSE's IDA names (2026-12-20)

Source: the IDA export of MWSE's Morrowind.exe database that Static sent (functions.tsv, names.tsv, comments.tsv,
structs.tsv, types.h). Its comments are mostly argument and type labels at call sites, and it has no cross-references,
so it answers names and field layouts well and formulas poorly. Confidence: **H** a field or function name read
directly, **M** one link inferred from the order of labels, **L** a guess. Nothing here was run.

## 1. Animation playback rate (TODO "Animation against the game")
- `ActorAnimationData` (0x7e4 bytes): +0x3aa `int16[150] approxRootMovementSpeed` (one entry per animation group),
  +0x4d8 `float movementSpeed`, +0x4dc `float weaponSpeed`; `ActorAnimController` +0x34 `float speedMultiplier`. **H**
- r44's separate walk/run (+0x414..0x41a) and swim (+0x400..0x406) shorts are entries of the same +0x3aa table:
  0x3aa + 2 x 0x35 (WalkForward) = 0x414, 0x3aa + 2 x 0x2b (SwimWalkForward) = 0x400. **H**
- The writer of +0x3aa is `ActorAnimationData::calcRootMovement(animGroup)` 0x46fd80 (the CS's twin 0x4794b0): it takes
  the group's timing for two actions (`getTimingForGroupAndAction` 0x470a70), runs the group, reads the movement root
  node (`sgMRTNode`) at each time and takes a square root: the reference speed is the root's straight-line travel between
  two of the group's text-key times over the time between them, from the NIF itself. **M** (which two keys: **L**). Run
  groups take a branch of their own in its 84-case switch, which the Code Patch's fix 101 merges. **M**
- +0x4d8 is written in `ActorAnimController::movementAnimAndUpdate` 0x540a90 (r44's 0x540a90). **H**
- +0x4dc: the source is likely `MACT::getWeaponSpeed` 0x556580; its writer is not labelled (`startAttackAnimation`
  0x5411c0 or `actionDataStateMachine` 0x53fba0). **L**
- +0x34: likely the slow-down near a destination, `ActorAnimController::slowMovementNearTarget` 0x53ec70, called from
  `onWalkToTarget` 0x53ed30 unless the package asks not to (`AIPackageWander::Movement` 0x5333b0 does). **L-M**

## 2. The AI tick rate
Not in the export. 0x533f10 is `AIPackageWander::updateMovement`, 0x533be0 `AIPackageWander::selectIdleAnimation`
(reads fIdleChanceMultiplier, reseeds rand); the scheduler is `AIPlanner::simulatePackages` 0x565090. The wander
package has no timer field, which fits r44's "no fixed interval" (**M**). The only AI timers found are `MACT+0xa8
scanTimer` / `+0xac scanInterval` (`aiScanForTargets` 0x558bc0), not shown to gate wander. **L**

## 3. The blink and talk times
+0x2ec `lipsyncLevel`, +0x2f0 `timeToNextBlink`, +0x2f4 `headMorphTiming`, +0x2f8 `talkMorphStartTime`, +0x2fc
`talkMorphEndTime`, +0x300 `blinkMorphStartTime`, +0x304 `blinkMorphEndTime`. **H** They come from the head mesh's
text keys "Talk Start"/"Talk Stop" and "Blink Start"/"Blink Stop" (`ActorAnimationData::setHead` 0x4704b0). **M-H**
Corrections to r44 1g: +0x2f8 is the talk start, not a blink time; +0x2ec is the lip-sync level (`setLipsyncLevel`
0x4706a0), not an expression mode. 0x470780 is `animateLipsync`.

## 4. Head tracking
Targets +0x24 `headLookTargetAngleX`, +0x28 `headLookTargetAngleZ` (written by `headTracking` 0x46f910), current
+0x2c / +0x30: the game eases. The easing is likely in `proceduralAnimation` 0x46e970, at the four constants the Code
Patch's fix 30 replaces (0.75 / 0.25 / 0.5 / 0.5 in the unpatched game, r40_mcp_a): a per-frame blend, so tied to the
frame rate. **L-M** (Wrong: those constants are the ranged aim over the spine, `r52_anim.md` 5.) MACT+0x34c and +0x31c are `effectAttributes[Invisibility]` and `[Chameleon]`, +0x348 Paralyze. **H**

## 5. Effects r45 left unread
- Light 0x460ed0: `MobileObject::setLightEffectFalloff(radius)` 0x562490, colors by 0x5623c0 / 0x562350; formula not
  exported. **M**
- Night Eye 0x4610f0: `MACP::setVisionModifier` 0x56b830, `MACP+0x5c8 visionModifier`, the field Get/Set/ModPCVisionBonus
  use. **M-H**
- Calm, Frenzy, Demoralize, Rally: thin wrappers writing `fight` (MACT+0x350) and `flee` (+0x354); Calm also calls
  `MACT::stopCombat` 0x558720 (the Code Patch's fix 8 patches that call). Which sign each takes is not shown. **M**
- Turn Undead 0x4631c0: not in the export.
- Soultrap 0x463270: the gem is filled in the handler itself (`Inventory::fillSoulGemForActor` 0x49ac30). **M**
- Corprus 0x464490: worsening timer `MagicSourceInstance+0xac corprusHoursSinceLastWorsen`. **L-M**
- Vampirism 0x464280: `MACH::setVampire` 0x54e840, `MACH+0x564 isVampire`, body parts swapped. **M-H**
- Sun Damage 0x464bb0: scale from `WeatherController::calcSunDamage` 0x440630 (Clouds Maximum Percent, Glare View, a
  GMST); formula not exported. **M**

## 6. Weather r43 left unread
- Snow `WeatherSnow::simulate` 0x4502a0: snowRadius, snowHeightMin/Max, snowThreshold, snowEntranceSpeed, snowflakesMax
  (+0x318..+0x32c), the rain's scheme; flakes by `WeatherParticleSnowflake::create` 0x452300 and `::update` 0x4525d0
  (snowGravityScale, snowHigh/LowKill on the controller). **M-H** on the structure.
- Blizzard `WeatherBlizzard::simulate` 0x451380: only stormThreshold; a storm-cloud node shown past it, like ash and
  blight, no particles. **M**
- Cloud Speed: `WorldController::updateEnvironmentLightingWeather` 0x4100d0 -> `WeatherController::updateClouds`
  0x43ec20 -> `updateCloudLayer` 0x43ed00 with each weather's +0xfc `cloudsSpeed`, for the current and next cloud
  layers; `bTimescaleClouds` +0x19c likely feeds the base speed. **H** on the chain.

## 7. The jump's G
`[[world+0x5c]+0xc]` is `WorldController+0x5c MobManager*` -> `MobManager+0x4 vec3 gravity`, +0xc its Z; +0x10
`terminalVelocity`. **H** The constants `f_units_per_metre` and `f_gravity_acceleration` are named, not valued; -627.2
(9.8 x 64) fits. **M**

## 8. Names that differ from the cs-ghidra notes
- r43_sky: 0x43ec20 `updateClouds` (not GUESS_BlendWeatherSkyColors), 0x43ede0 `updateCloudVertexCols`, 0x4415e0
  `inactivateWeather` (not EnterCell), 0x440c80 the whole `updateTick`; controller +0xc `daysRemaining`, +0x174
  `hoursRemaining`.
- r44_anim: the state +0x9a is `animGroupIdle2` (`selectActorAnimIdle` 0x53ded0), not a wander flag; 0x53fba0 is
  `actionDataStateMachine`; 0x745b78 (r44's PlayGroup path) is `patchPlayGroup`, Code Patch code, so the PlayGroup flag
  reading there may be the patch's.
- r45_magic: 0x5295d0 `MACT::jumpingFalling`, 0x527a60 `fatigueUseJump`, 0x526f70 `calcNPCWalkSpeed` exist as functions.
- MACT+0x228 is `actorType` (0 creature, 1 NPC, 2 player). ForceSneak and its siblings are MACH+0x565..0x568.
