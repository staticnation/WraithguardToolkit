# R58: the game-side open questions, read in the exe (2026-12-22)

Answers for `OPEN.md`'s game rows, read in `/CS-Ghidra/Morrowind.Original.exe` with Astra's names and types, checked in the
disassembly where a number or a branch matters. The Code Patch part (1) is from `/CS-Ghidra/Morrowind.exe`. Facts in my own
words; GMSTs by name. **H** = read in the exe. "App" says what Preview or Play does today, compared in the source.

## 1. Fix 24: the potion gap's clock (H)

- The clock is the float at 0x7c6708: seconds the world has been simulated. `mainLoopBeforeInput` adds the frame time to
  it (0x40f6bb) just before it runs the frame's magic. It is not the game clock (TimeScale plays no part), and an hour of
  rest does not move it (0x6350b0 never touches it).
- The patch rounds it to the nearest whole second and keeps 16 bits (stamp 0x736d88, on the fight session +6). The ready
  test 0x736d60 allows a drink when the two rounded values differ by 6 or more, unsigned. `r40_mcp_b.md`'s "byte compare"
  is wrong: both sides are 16-bit.
- So a gap is more than 5 and up to 6 seconds, by where in the second the first potion fell.
- App: `92_wg_combat.js` `POTION_GAP` is right in unit, and 6 exact is the longest case. To match: stamp and compare
  `Math.round(clock)`.

## 2. Where a summon appears (H)

`game_summonCreature` 0x4664c0 calls `game_placeAtActor` 0x45d490 with **132.6** units, direction 0 (in front).

- For each direction (`game_placeAtActor_pickLogic` 0x45d7a0): a ray from the caster's position raised by the player's
  camera height (4), level, as long as the distance plus the creature's wider horizontal extent. Anything hit: the next
  direction. Then the ground: outdoors, the spot passes at once when the land there is less than
  `fFallDamageDistanceMin` below the caster's feet; otherwise (always indoors) a ray that long straight down from the
  raised height must hit something.
- Order tried: front, left (270 degrees), right (90), behind. None passes: the caster's own position.
- A found spot is then dropped onto what is below it (a ray from 132.6 above it, twice that long).
- It takes the caster's whole orientation, the player's current cell, and a Follow package on the caster.
- App: `93_wg_magic.js` `spawn` uses 128 ahead with no test of walls or ground. Change to 132.6, try the four sides, set it
  on the ground, else put it on the caster.

## 3. Reflect and Spell Absorption (H; missing in the app)

`MagicSourceInstance::spellHit` 0x516d90 runs once per effect and target, only when the target is an actor other than the
caster. It walks the target's running effects in order:

- **Spell Absorption** (67): rand % 100 <= that effect's magnitude (so magnitude + 1 in 100). Success: this effect of the
  incoming spell does not land, and the walk goes on. The caller then gives the target **magicka equal to the whole
  spell's cost**, or an enchantment's charge cost, up to its maximum (`onAbsorbMagicka` 0x519900); a potion gives none.
  Each absorbed effect of a spell pays the whole cost again. The callers pay it whenever `spellHit` says no, so an effect
  refused for the flags below, or a Bound effect cast again, gives the target magicka too.
- **Reflect** (68): the same roll, not for a script's targeted `Cast` (+0x14 set) nor a caster that is no actor. Success:
  the effect lands on the caster and the walk ends. The caster's own Reflect or Absorption is not asked.
- Several Reflect or Absorption effects each roll; they do not add up. It covers enchantments and bolts as well as spells.
- Effect flag 0x10000 (Lock, Open, Calm to Rally 49-56, Soultrap, Turn Undead): the player's own are never reflected, and
  none of them can land on the player. Flag 0x20000 (the five Absorbs): nothing lands without an actor as caster.
- App: `92_wg_combat.js` `effects` has neither. Add both before the landing, per effect; no Calm, Frenzy, Demoralize,
  Rally or Turn Undead on the player.

## 4. A recast ends the old one, even when resisted (H; wrong in the app)

- Same function, before any resistance is rolled: a running instance with the same source record, the same caster and the
  same item copy is ended on that target, **all its effects** (0x512940), unless the incoming effect is NonRecastable
  (then that effect does not land). An absorbed effect stops earlier, so it leaves the old instance alone.
- The resistance roll comes later (`spellEffectEvent` 0x518460), so a recast that is fully resisted still ends the old one.
- Potions follow the same rule: the same potion drunk again replaces its first dose.
- App: `92_wg_combat.js` `effects` pushes health, magicka, fatigue, Resist, Weakness and Absorb entries on `dots` without
  taking out the same spell's older ones, so two casts of one fire spell burn twice. `73_wg_scripts.js` `castSpell` leaves
  the old one when the recast is resisted. `93_wg_magic.js` `land` replaces only the same effect.

## 5. Abilities, diseases and curses never time out (H)

- The duration is compared only for a spell of type 0 (spell) or 5 (power), a potion, and an enchantment that is not
  constant (0x518e40-0x518eb8). An ability, blight, disease or curse, however started (a script's `Cast` too), runs until
  something ends it or its actor dies.
- The end test is time >= duration within 0.001 second.
- App: matches where a disease or ability is worn; a script's `Cast` of one is not given a special case.

## 6. An area on a Self effect does nothing (H)

`process` 0x514380 gives a Self effect to the caster alone (0x5145c6) and never reads its area. Only Touch (0x517b40) and
Target (0x5175c0) gather actors within area x 22.1.
- App: `castSpell` and `areaActors` already do this. Right.

## 7. Chameleon's alpha (H)

`chameleon` 0x460be0, only while no Invisibility runs: N = the Chameleon sum, at most **75**; for the player at least
**25**; alpha = 1 - N / 100. At a sum of 0 or less, 1. So a model never goes below 0.25, and the player shows 0.75 or
less from the first point. It is set again only when the sum changes, or when the model stands opaque.
- App: `93_wg_magic.js` `alpha` lacks both limits (100% gives 0). Nothing draws it yet.

## 8. The third person's pivot (H)

- The pivot is the player's position plus race height (by sex) x **124** (`setupCameras` 0x566500, the global 0x7d1558).
  It is worked out once, when the player's cameras are made. Sneaking does not lower it: `i1stPersonSneakDelta` is taken
  off in first person only (0x542e60).
- Holding the view key for more than 0.25 s swings the camera round the player: distance 140 at first, 75 to 500 by the
  wheel; height by the mouse, from -0.5 to 1 x (race height x 100); the camera looks at race height x 100.
- App: pivots at 116 whatever the race. Needs race height x 124 (`r52_followups.md` 6 had it from the same code).

## 9. Hello (H)

`aiActionGreetWeighting` 0x530df0 and the voice bit:
- An NPC only, toward the player only; the player standing, not flagged (bit 16), not invisible, Chameleon under 75; the
  NPC in no lasting AI state and not greeting already; Hello not 0; and its package none, Wander or Travel (Escort, Follow
  and Activate do not greet).
- Starts nearer than Hello x `iGreetDistanceMultiplier` (3D); armed again past twice that. The bit is one per actor.
- App: `77_wg_ai.js` `greet` has all of it. Right.

## 10. Wander's destinations (H; wrong in the app)

`AIPackageWander` (start 0x533750, choice 0x533d00, walk 0x5333b0). Only a wander with a distance walks.

- **With a path grid** (humanlike walkers): if the actor is nearer its start than the distance, a **random node of the whole
  cell's grid**, rand % node count, with no test of range or height; else back to its start. It walks the grid's path to
  that node, and the walk **stops as soon as it is the distance or more from its start** (height left out for a flyer),
  unless it is on its way home. So it drifts to the edge of its circle, stops, idles, goes home, and leaves again.
- Six path failures in a row drop the grid; from then on it goes as without one.
- **With none**: start plus an offset of 128 + rand % (distance - 128) on x and on y, one of four sign pairs at 25% each.
  At the distance or more from its start: home.
- App: `77_wg_ai.js` `wanderPoint` keeps only nodes inside the range and within 512 in height, and without a grid takes a
  random spot in the circle.

## 11. The owned bed's crime (H; r52_rest_level 2.2)

- **Yes, `ShowRestMenu` files its own Trespass** (0x5096a0-0x5097b3): the scripted reference is another's, and some NPC
  (no creature) outside the player's group sees the player: line of sight and the sneak roll, the same cell indoors, **no
  distance limit** (`detectPresence` 0x570a60). The witnesses are the NPCs within `fAlarmRadius`; with none of them no
  crime is filed. Either way `sNotifyMessage64` shows and no menu opens. Unseen: the menu opens and nothing is filed.
- The activation before it files nothing: with `OnActivate` in the script, `Reference::activate` 0x4e9610 only notes the
  activation (0x4e9743) and leaves. Its own Trespass is for an owned activator that goes through the default activation.
- App: the reverse. `95_wg_play_fight.js` `activateHook` files a Trespass for every owned scripted activator, seen or not
  by the game's rule, and `95_wg_play_rest.js` `fromScript` files none. Move it to `fromScript`, after `seen()`; `seen()`
  also stops at 4096 units, which the game does not. `commitCrime` lets creatures notice a Trespass; the game does not.

## 12. Lava underfoot (H)

- Only the Rest key asks (0x41aca8): the reference the player stands on has a script whose name is `lava`, compared by the
  whole name (case ignored). It counts as bad footing, `sNotifyMessage1`. `ShowRestMenu` does not ask.
- It is asked once. During the hours nothing looks at the footing again.
- App: missing in `95_wg_play_rest.js` `key`, as its fidelity line says.

## 13. Containers fill again (H)

- When the month turns (`advanceDay` 0x40ff50, so in play and in rest alike) `MonthsToRespawn` drops by one; at 0
  `respawnContainers` 0x4c3b00 runs and the count goes back to `iMonthsToRespawn`.
- It takes every container **with the Respawns flag** (0x2) that was changed since its record: the changed copy is thrown
  away and the reference goes back to the record's contents, so what was put in is lost, leveled lists roll again when it
  is next opened, and taken things return. It covers every cell, loaded or not. The Organic flag is not asked.
- Corpses are separate (`checkCorpseDecay` 0x4e28f0): dead, no persistent record (flag 0x400), and dead for more than
  `fCorpseRespawnDelay` hours with the Respawn flag, else more than `fCorpseClearDelay`.
- App: missing. In Play: keep the count, and on the month's turn drop the changed contents of containers with the flag.

## 14. Enchanted items recharge (H)

- `rechargeMagicItems` 0x4107f0: every item on the recharge list gains `fMagicItemRechargePerSecond` x seconds, up to its
  enchantment's charge, then leaves the list (and stacks again if nothing else sets it apart). Fractions are kept.
- Every simulated frame with the frame time, and each hour of rest, wait, travel or jail with 3600 / TimeScale seconds
  (120 at 30: 0.33 points an hour with the exe's 0.00277777).
- On the list: an item the **player** used (cast when used), and any actor's weapon that struck with a cast-on-strike
  enchantment (0x55560f).
  A save's part-used items are put on it at load.
- App: Play has no charges yet. When it does: this rate, on real seconds plus 120 a rested hour.

## 15. After a fight an NPC goes back to its post (H; missing in the app)

`aiAfterCombatEnds` 0x52f010 runs on the lasting state (+0xc0, 0 to 4) the fight's end leaves at 1:
- **1**: waits until the weapon or spell stance is put away. A Travel, Escort or Follow package just goes on (state 0). For
  Wander, Activate or no package: if it already stands where it stood when the fight began, 4, else 2.
- **2**: turns toward that spot, 15 degrees a frame. **3**: **walks** there (the run bit cleared), turning as it goes.
- **4**: turns to the heading it had, takes back the state it was in before the fight, state 0.
- The spot and heading are kept when it starts to greet or fight from state 0; without one, its start position.
- App: `73_wg_scripts.js` `combatEnd` clears the fight and the actor stays where it is. Add the walk back.

## 16. Projectiles and water (H; missing in the app)

The water surface stops both kinds with a ripple. An arrow, bolt or thrown weapon is gone (`onWaterCollision` 0x573790), and
an on-strike enchantment on it goes off there, area and all (0x573670). A spell's bolt goes off where it meets the water
(0x574da0), as it does on land.
- App: neither `92_wg_combat.js`'s arrows nor `launchBolt`'s bolts look at the water.

## 17. Small combat rows (H)

- **Guard rule 4's float** (r42_fight 1.4) is `CharGenState` = -1: a guard starts on a wanted player only once character
  creation is over, with the bounty-suspended byte (+0x668) set (0x530c07-0x530c26).
- **The scan's offset** (+0xac): 0.1 s x the number of actors the process manager held when this one was made
  (0x51f92a), so that scans are spread out. Period 1.0 s plus that.
- **Drain and Damage Attribute** (17, 22) use Resist Magicka, slot 2 (0x460087).
- **The byte that forces a new decision** is the process manager's +0x19, written every frame by `calculateMovement`
  0x56f250 from a global timer list (0x7cfb20: 5, 3 and 1 seconds): true for one frame every **3 s**, for every actor in the
  same frame. That list is what 0x53a200 builds; no object owns it. `aiMovement`'s path checks use its 1 s timer.
- **The group reason values** are 0 responding to an attack, 1 began the attack, 2 arresting the player, 3 a friend was
  killed, 255 none.
- **Actor flag bit 20** is set by `crimeWitnessed` (0x53111a) and by the arrest's own step 0x531a00, not by the arrest's
  start 0x531980; `aiCancelArrest` clears it. **Bit 27** is set by a weapon hit, a projectile hit and a harmful spell
  when the victim has not detected the attacker (0x5572fc, 0x573b55, 0x5174e4).
- **Attack fatigue** (vtable +0xc8, 0x54d0d0): the readied weapon's weight x the swing. The ammunition's weight is not in it.
- **Heading**: a turn is 15 degrees a frame and the last step snaps (0x5266d0). App `turnTo`: right.
- App: the 3 s pulse and the slot are already so.

## 18. Script and dialogue rows (H)

- **CenterOnCell, CenterOnExterior** (`game_centerOnCell` 0x45d2d0): an interior at its `DoorMarker`, else at its first
  reference; an exterior at the cell's middle, on the land but not under 0. No app use.
- **A greeting's pick** (`MACT::greeting` 0x529260): Greeting 0 to 9 in turn, the first topic with an entry whose
  filters pass. None: no window. Not for a dead, unconscious or knocked-down speaker, nor a werewolf (flag bit 10).

## 19. Character creation's review (H)

Any edit from the review (race, class or birthsign, by its Next or OK) ends in the birthsign's OK routine (0x5a9300 to
0x5a9150): level 1, the auto-calculated spells picked again, attributes, skills and derived values set from the record
again, abilities started again; then the review opens anew. So a full recompute each time.
- App: what `r52_misc.md` 12 already advised.

## 20. Rendering and sky rows

- **NoSorter (H)**: `NiAlphaAccumulator::RegisterObject` 0x429b90 queues a shape for the far-to-near sort only with the
  blend bit on, and not when bit 13 is set, since the main window sets the accumulator to heed the hint (0x429a8e). A
  shape not queued is drawn at once. App `06_gl.js`: right.
- **Sun disc (H)**: white until Sunset Time minus Sun Pre-Sunset Time, a straight blend to Sun Disc Sunset Color at Sunset
  Time, that color after it (0x43f5f0). App `sunDiscColor`: right. The disc's alpha fades in over the sunrise and out over
  the sunset and never passes the weather's Glare View.
- **Glare's occlusion (H, 0x440250)**: the land counts (a ray of 8,000 units, outdoors), then the player's own body and the
  placed objects, each looked at on every second or third call only.
- **TryArchiveFirst (H)**: -1 loads no archive at all (0x47a68a). Otherwise a BSA with its name list (Morrowind.bsa has one,
  and the exe always reads it) goes file by file: every entry whose loose twin is newer than the BSA is switched off. The
  value 0 matters only for an archive without names. App `viewcore` `vfs.rs`: says the same.

## 21. HUD and load screens

- **0x5f57b0 (H)** is not a corner anchor: it is the fill bars' click handler, which opens the stats menu. It sat beside a
  layout property in `ui_buildMultiMenu2`. The bars' place comes from their rows' layout.
- **`saveGame2` (H)** opens no splash of its own: only when one is already up (state 2) does it change the picture every 5
  seconds, as loading does.
- **Bink's sound (H for the call)**: it is given DirectSound (0x424cb0) and no volume call was found among its imports, so
  a movie does not follow the volume settings (M).

## 22. Suspected mislabels in `r57_names.md`: does the evidence hold?

Renamed since, in our two programs (Static, 2026-12-22; `r57_names.md`, `names.tsv`).

- **The seven `GetRTTI` names: yes, all seven wrong (H).** Each is one instruction returning a static class object, and the
  constructor call that fills that object is given the class's name. 0x5be770 NiClusterAccumulator, 0x5c0960 NiSkinData,
  0x5c7330 NiBSPNode, 0x5ceb20 NiRotatingParticles, 0x60efa0 NiMorphData, 0x613180 NiMaterialColorController; 0x5b32e0's
  object is the parent handed to NiAVObject and NiProperty, so NiObjectNET.
- **The three multiple-monitor stubs: yes (H).** 0x443170 looks up six user32 functions by name and touches no registry.
  0x4433b0 calls MonitorFromRect, or tests the rectangle against the screen size; 0x443500 calls GetMonitorInfo, or fills
  the structure from the work area for the header's fake monitor handle.
- **The eleven destructors: yes (H).** Each writes its own class's vtable; only that class's constructor writes the same one,
  and the loaders in it are already named for that class. So none is a body shared by several classes: 0x4d6430 Class,
  0x4d72d0 Skill, 0x4f9b90 GameSetting, 0x4e4670 Faction, 0x4ee510 DialogueInfo, 0x4e1a80 Alchemy, 0x4f2a60 Dialogue,
  0x4ceeb0 Lockpick, 0x4d19a0 Probe, 0x4d3010 RepairTool, 0x610c50 NiLightColorController.
- **`global_soulGemData` 0x6a3410: yes (H)** it is a field of the first entry; the table starts at 0x6a33f8.
- **The game's 27 `bink_*`: yes, a JPEG decoder (H), the Independent JPEG Group's library.** Signs: the state numbers 202 to
  207 checked at each step, an error number stored before a call through the first field, the memory manager in the second
  field, the 8x8 transform's 13-bit constants, and the setup order of that library's decompressor. Nothing reads audio,
  frames or alpha. `bink_process_frame` 0x6777ab, below the listed range, is the same library.
  Astra's `JPEG_fillBitBuffer` 0x68aad0 is right.

| Address | Name now | What it is |
|---|---|---|
| 0x6777ab | bink_process_frame | jpeg_start_decompress |
| 0x67dbb3, 0x67dbc3 | bink_div_shift, bink_mul_shift | jdiv_round_up, jround_up |
| 0x67ec48 | bink_check_fast_path | use_merged_upsample |
| 0x67ecb9 | bink_setup_frame_params | jpeg_calc_output_dimensions |
| 0x67eea8 | bink_init_quant_tables | prepare_range_limit_table |
| 0x67ef17, 0x67f212 | bink_decode_frame, bink_init_decoder | master_selection, jinit_master_decompress |
| 0x67f0c4, 0x67f1f1 | bink_close_decoder, bink_free_decoder | prepare_for_output_pass, finish_output_pass |
| 0x689bef | bink_init_plane_decode | jinit_d_main_controller |
| 0x68a82e | bink_init_block_decode | jinit_d_coef_controller |
| 0x68be0d, 0x68bfc4 | bink_select_idct_method, bink_init_idct_context | start_pass and jinit_inverse_dct |
| 0x68c25f | bink_init_output_buffer | jinit_d_post_controller |
| 0x68ceaa | bink_init_video_decode | jinit_color_deconverter |
| 0x68d4a3 | bink_init_fast_path_decode | jinit_merged_upsampler |
| 0x68e418, 0x68eeaa | bink_init_alpha_decode, bink_init_audio_decode | jinit_2pass_quantizer, jinit_1pass_quantizer |
| 0x690a38, 0x690d4d, 0x690f0b | bink_idct_4x4_highprec, _2x4_simple, _dc_only | jpeg_idct_4x4, 2x2, 1x1 |
| 0x690f48, 0x691fb5, 0x692417 | bink_idct_8x8_dispatch, _scalar, _mmx | jpeg_idct_islow: choice, C, MMX |
| 0x690f94, 0x692acf, 0x692e2a | bink_idct_4x8_dispatch, _scalar, _mmx | jpeg_idct_ifast: choice, C, MMX (8x8 too) |

## 23. Shooting, head tracking and glare (H)

- **A ranged weapon wears on every shot** (0x556f72-0x556f9f): as it lets go, by the same rule as a blow (`fWeaponDamageMult` x
  the damage kept for that swing, cut to a whole number, at least 1), hit or miss. A thrown weapon does not. App: right.
- **The lead** (0x572970) reads the target's last displacement x frame rate x 1.25, and the line from the target to its walk
  goal. A straight aim when the target is within 512 units, slower than 1, or has no way to go. App `aim`: the same.
- **Head tracking's range** (0x46f910): `fMaxHeadTrackDistance` x the target's scale / the looker's, 3D, outdoors and in
  interiors that behave so; other interiors also x `fInteriorHeadTrackMult`. The nearest target wins. App: right.
- **The glare's angle** (0x452f30) is between the camera's full view direction, up and down included, and the line from
  the camera to the sun, not the heading alone.

## 24. A script's bolt, and Touch (H)

- **No bolt falls.** Launching a spell's projectile turns its gravity off (0x516afd, 0x561630 clears mobile flag bit 4, the one
  0x55edd0 needs), whoever casts it. It keeps one speed: the average MGEF speed of all the spell's effects (1 if that is 0)
  x `fTargetSpellMaxSpeed` (1000 if that is 0 or less). App `launchBolt`, `bolt_speed`: right. Water: section 16.
- **Whom Touch finds** (0x554c30, 0x554ba0): the nearest actor the melee test (0x554f20) accepts, so within the reach x
  `fCombatDistance`, body to body, and anywhere in the front half circle (the angle setting is compared with a sine, r10).
  For any actor the game also checks a line of sight, from the player. The weapon's part in the reach: M.
- **Then a second limit** (0x5147d5-0x51485f): the two positions at most the larger of `iMaxActivateDist` and the caster's
  width apart. +0x364 is that width, in units x 32. Farther: nothing is hit.
- **Nobody found**: the player's Touch goes to the reference under the crosshair (0x5148b1-0x514907), such as a door or a
  chest, with no distance test there.
- The failure sound is that of the school of the spell's **first** effect (0x515210, 0x5155b1, 0x51570c).
- App `95_wg_play_fight.js` `castStep`: `fCombatDistance` is right. Missing: the second limit, the crosshair's reference.
  `aimed` also narrows the front to 60 degrees each way, for blows and Touch; the game takes the whole front half.

## 25. StopSound's scope (H)

0x505f6b, 0x48c0d0 go through three lists: lights' sounds (same reference and same sound), loops and record sounds (same
reference and same sound, lip sync reset), voices and one-shots (same reference, **whatever sound is named**). With no
reference it stops only sounds that have none, not the sound everywhere as r43_script says. App: right with a reference;
without one it does nothing (`73_wg_scripts.js`), which leaves a script's own `PlaySound` one-shots playing.

## 26. No blending between animation groups (H)

The engine blends two sequences only in states 2 and 4 (0x711470). Starting one writes state 1 (0x711360), and no write of 2
or 4 was found in the game's animation code or the manager's. 0x710230 only detaches the old sequence's controllers as a body
part changes source (0x470df0). So the game snaps from group to group; `78_wg_animblend.js` is OpenMW's behavior.

## 27. Swim footsteps and SoundGen keys (H)

- **A key's sound is chosen as the animation file loads** (0x4c30f0, 0x4c37cf-0x4c3838): from the first creature record using
  that model, else the default sound generator of that type, the one with no creature (0x4c7e60).
- **As it plays** (0x46f4e0) an NPC or the player gets its boots' sound for Left and Right (the water ones with the feet below
  the surface, none flying). Moan, Roar, Scream and Land are silent. **SwimLeft and SwimRight play the default generator's
  sound.**
- Volume: a step x 0.95 when sneaking (0x74761c); the player's also x the INI's PC Footstep Volume.
- App: **wrong.** `91_wg_animsound.js` `sound()` drops the swim keys for NPCs and `71_wg_walk.js` `step` is silent in water.
  Both need the creature-less generators of types 2 and 3, which `world.rs` `creature_sound_gens` does not send. A creature
  without a type should fall to the default too. Which sounds those are is data, not read here.

## 28. UV sets, vertex color, and the REPLACE mode (H)

- **UV sets** (0x6b41b0): the base map always takes set 0, whatever it names. Dark, detail, glow and decal maps take the set
  they name or, past the end, the shape's **last** set (0x6b439c-0x6b43a4). `nif.rs` `uv_set_of` and the glow map fall to
  set 0: it differs only with two or more sets and a map naming one past the end.
- **Vertex color**: r26's reading of lighting mode 0 holds (0x6bb200). With no property a mesh inherits the world root's:
  ambient and diffuse from the colors, lit (0x418740-0x418780). App: right on both.
- **Apply mode REPLACE** (0x6bb200, 0x6b56b0): with a base map it turns the lighting off and shows the texture alone, with no
  light and no vertex color. App: **missing**, `nif.rs` never reads the apply mode.

## 29. The root's transform, and the depth test (H)

- **The mesh root's own placement is thrown away** (0x4e81a0, 0x4e8450): the reference's position, rotation and scale (x the
  object's) overwrite it. App `node_trafo`: right.
- **Depth is less-or-equal** (0x6b7d70, 0x6b8321-0x6b833f), so of two surfaces at one depth the later drawn wins; with the
  property's test bit off, always. The world root sets test, write and less-or-equal (0x4180c0). App's main pass: the same.
- **Cell ring bits** (0x486620): 1 south, 2 north, 4 west, 8 east, 0x10 south-west, 0x20 north-west, 0x40 south-east,
  0x80 north-east (the last by the pattern, M).

## 30. Random under 256, and tag letters

- The CS writes Random's maximum in two bytes (CS 0x55ff50). A condition's reader (0x4ffcc0; tables 0x500298, 0x5002f4,
  0x50034c) copies one as a number and takes the other as text. Under 256 that byte is 0 and **ends the expression** (H).
- So in `if` and `while`, what follows `Random N` is lost, the comparison included, and the test is true when the roll is not
  0. With Random last (`if ( 50 > Random 100 )`) the comparison is kept (M: the closing parentheses).
- `set` reads the number whole (0x479903) but also stops at the first zero byte (0x47912b-0x479164), so an operator after it
  is likely lost too (M). A maximum that is a multiple of 256 reads as 0 in a condition (M: a division by zero).
- Letters that start a tag, with a short length byte after them: A B C D F G L M O R S T. X starts a function; s, l, f a local.
- r32 30, where a script's value is lost: r33 and r40_mcp_a settled it; `script.var` reads the reading script's own local.
- App: `check.rs` `game_bugs` could warn when anything follows a Random under 256 in a condition.

## 31. Movies, and the retail INI

- **Movies ignore the volume settings** (H): the game imports no volume call from Bink, and 0x424cb0 only hands it
  DirectSound. App `96_wg_video.js` uses the Preview's master volume; keeping that is Static's choice.
- **Retail `[Movies]`** names another file for the company logo than the exe's default, and keeps the default logo and intro.
  Its Loading and Options Menu entries are never read. It has no Credits entry, so the exe's default plays.
- **Retail `[PreLoad]`** lists two cells, the prison ship and then Seyda Neen; the intro plays after the first. App: right.
- The retail INI also keeps 32 exterior and 10 interior cells cached (the exe's defaults are 25 and 5: 0x48377c, 0x48378f)
  and sets PC Footstep Volume to 0.7.

## Still open

- `[MenuStates]`: `r58_menus.md`.
- Data, not code: the default swim sounds' names, and how many Tribunal and Bloodmoon land tiles change.
- M above: the weapon's part in Touch's reach, Random before closing parentheses and in `set`.
