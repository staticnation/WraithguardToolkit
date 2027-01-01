# Sound

This file covers the game's sounds and music as read in Ghidra: sound and sound-generator records and how sound files are
found, the volume settings, the playing-sound lists, footsteps and animation sound keys, fight and magic sounds, voice
lines and lip sync, the script sound commands, door, item and menu sounds, weather and water loops, and music (with
movies' sound). Animation timing, the dialogue filter, weather maths and the compiler are only touched where they decide a
sound; their own files are named where they do.
Each fact ends with [status; sources]. Status: settled (read in the program, high confidence), corrected (a later
round overturned an earlier claim; the fact given is the current one), open (not settled: medium or low confidence,
inferred, or unread). A source like r58_open §7 is section 7 of archive/r58_open.md. Programs: the game means
/Morrowind.Original.exe (unpatched) unless /Morrowind.exe (the Code Patch build) is named; the CS is /TES Construction
Set.exe. Open questions are gathered in OPEN.md.

## 1. Sound records and sound files

### 1.1 Record classes
- Game: `Sound` (SOUN) vtable 0x74a9c0, about 11 slots, size 0x58, ctor 0x510490, dtor body 0x510500 (MWSE `Sound_dtor`);
  `SoundGen` (SNDG) vtable 0x74a9ec, about 10 slots, size 0x3c, ctor 0x511450, dtor body 0x5114a0. [settled; r45_classes,
  r46_mwse]
- A sound generator (SNDG) names a creature (CNAM), a type (DATA) and a sound (SNAM). The eight types, in order, are Left,
  Right, Swim Left, Swim Right, Moan, Roar, Scream, Land (0 to 7; name table 0x7b064c). An SNDG with no creature is the
  default generator of its type. [settled; r44_anim §1f, r58_open §27, r24]
- The CS saves the sound list inside its "races and sounds" step (RACE list, then the sound list after a mode toggle at
  0x573890/0x5738a0), and the SNDG records in their own "sound gens" step, after the cells and before dialogue.
  [settled; q1_save]
- CS Sound dialog FUN_0056da30: the ID is limited to 31 characters. The NIF, Sound, Image and Texture import dialogs
  refuse a file name of 32 characters or more ("Filename must contain less than 32 characters", 0x692cc4). The CS's
  import filters list "WAV Sound Files" and "MP3 Sound Files" (0x693dfc, 0x693e24). [settled; q2_q7_limits, r19 §2]
- Region sounds (REGN SNAM, CS load 0x4957d0, save 0x495bd0): one 33-byte entry per sound in list order, a 32-byte sound
  id (padded; the buffer is not cleared, only copied up to the NUL) then a 1-byte chance. A missing sound logs "Could not
  find sound '%s' in load for region '%s'." The script command ModRegion sets up to ten of these chance bytes and marks
  the region modified. [settled; r41_cs, r42_cs, r43_script]
- Playing them (`updateEnvironmentSFX` 0x48a9e0, `chooseEnvironmentalSFX` 0x481250): outdoors and in behave-like-exterior
  cells, after a random wait between the minimum and maximum of `[Weather]` (a maximum under the minimum + 1 becomes that),
  the list is walked in order and the first with rand % 100 < chance plays, or none. The wait starts again when the sound
  has ended. [settled; r69_open_rows §6] A roll that picks none restarts the wait; a new region resets nothing; going indoors stops the sound.
  [settled; r74_todo_guesses §8] App: `63_wg_sound.js` `worldSound` does all of this (r74 change 9).
- Dialogue export and the text tables write the INFO's sound file (SNAM, INFO +0xa0, the voice) as a column of its own
  after the PC faction; an import into an existing response changes only its text and result, not the sound.
  [settled; r59_text_tables, r49_cs_compare] (Detail in the CS editor file.)

### 1.2 Finding a sound file (game)
- `AudioController::LoadSoundFile` 0x401db0 (callers FUN_005107e0, FUN_0048c2b0; path format "data files\sound\%s"
  0x78a584) opens loose files on disk only, NOT through the archive resolver. [settled; r19 §2]
- Voice rewrite: when the path contains "\VO\", "\vo\" or "\Vo\" (exactly these three casings, 0x774bd0..0x774be0) and
  ends in ".wav" (any case), the extension becomes ".mp3" unconditionally and that file is tried; if missing it logs
  "MP3 Voice file not found: %s", goes back to ".wav" and tries that; if that is missing too, "Sound file not found: %s"
  and the sound is skipped. Other paths are never rewritten. A ".mp3" named in the record is opened as it is, with no
  .wav fallback. [settled; r19 §2]
- The CS has no such rewrite ("MP3 Voice" is absent). [settled; r19 §2]
- App (as of r19): Verify's `.mp3` twin applies only to a path with a `vo` folder, tried before the `.wav`; it still counts
  archived files, which the game would not find. [settled; r19]
- The game needs the combat sounds by id: a missing one logs "Missing Combat Sound" with its name (DefaultLandWater,
  DefaultLand, Critical Damage, Miss, Hand to Hand Hit 2, Hand To Hand Hit, Drowning Damage, Drown, Health Damage,
  Heavy/Medium/Light Armor Hit, Weapon Swish; strings 0x7763f8-0x7765bc) and goes on. [settled; r18, r16 §5d]

Sources: [r74_todo_guesses](archive/r74_todo_guesses.md), [r45_classes](archive/r45_classes.md), [r46_mwse](archive/r46_mwse.md), [r44_anim](archive/r44_anim.md), [r58_open](archive/r58_open.md), [r24](archive/r24.md), [q1_save](archive/q1_save.md), [q2_q7_limits](archive/q2_q7_limits.md), [r19](archive/r19.md), [r41_cs](archive/r41_cs.md), [r42_cs](archive/r42_cs.md), [r43_script](archive/r43_script.md), [r59_text_tables](archive/r59_text_tables.md), [r49_cs_compare](archive/r49_cs_compare.md), [r18](archive/r18.md), [r16](archive/r16.md),
[r69_open_rows](archive/r69_open_rows.md)

## 2. Volume settings

- The audio settings are bytes in the settings block (world+0x34): +0x290 master, +0x298 effects, +0x29a footsteps.
  A volume is the product of two bytes divided by 250: effects sounds (master x effects)/250, footsteps (master x
  footsteps)/250, voices (master x voice)/250. [settled; r43_script §2.3, r44_anim §1f (M there), r9 §2, r45_magic]
- Loudness (`SetSoundBufferVolume` 0x4029f0): a volume is one byte to the end: record, sliders, a weather's share and
  sneaking are multiplied into it, and only then hundredths of a dB = 13.0706 x byte - 3333, limited to -9999..0; byte 0 is
  silence. `Sound::Play` 0x510a40 takes record x byte / 255, `changeVolume` 0x510c30 record x byte / 250. App (5.0.11): in,
  `63_wg_sound.js` `loud`, `level` (the record's byte from `sound_records`' `volume`, x a share or script volume, x the
  sliders, then the curve; the buses at 1, the loops made again on a slider change, `regain`) and viewcore `soundlist::loud`
  (a record's gain, a script loop's emitter). [settled; r113 §1]
- 3D Sound Quality: the menu sets 2 (hardware) or 0 (software), 0x5a2170. Hardware: a DirectSound 3D buffer at the object, flags with
  0x20000 (mute at the maximum distance; its effect on every card is open). Software (0x402b50): the drop is distance x r /
  100 dB, r by the record's maximum byte: under 10: 6, under 50: 4, up to 99: 3, up to 200: 0.5, above: none; a volume byte of 253
  or more skips it. [settled; r113 §2]
- A file with `vo\` in its path has the voice ranges, fAudioVoiceDefaultMin / MaxDistance x the two multipliers: 200 and
  3000 units (0x48c2b0). [settled; r113 §2] App (5.0.11): in, `73_wg_scripts.js` `voiceRange`, `isVoiceFile` (Say and any sound whose file is under `Vo\`).
- Lips and blinks (0x470780): after a voice the mouth keeps its last pose until the next blink, and a blink ends at Talk Start. App: Blink Start both times. [settled; r115 §3]
- Getters 0x50e410, 0x50e450, 0x50e490 return the effects, footsteps and voice-class bytes; the music volume is a float.
- Music volume v (0 to 1) is -40 x (1 - v) dB, silent under 0.001 (0x403a10); the fade before the next track moves v down that same line
  (0x403650). So 0.5 is a gain of 0.10. App (5.0.11): in, `63_wg_sound.js` `musicGain` for the music bus and `musicFade` as a decibel ramp. [settled; r114 §2]
  [settled; r50_play_research §1.2]
- They are saved in the registry key `HKEY_LOCAL_MACHINE\Software\Bethesda Softworks\<name>` by `writeRegistrySettings`
  0x4293a0 as Master / Voice / Effect / Footsteps / Media Volume, with 3D Sound Quality and Subtitles. [settled; r50_ui]
- Subtitles (voice lines and Say) show only when the game option flag world+0x344 is on (0x5f90c0). [settled; r43_script
  §2.3, r52_dialogue §4]
- Morrowind.ini [General] "PC Footstep Volume" (global 0x788a20) scales the player's steps; the exe's default is 1.0,
  the retail INI sets 0.7. [settled; r16 §5d, r58_open §27, r58_open §31]
- Unpatched, `initialize` 0x417880 does not take the saved master volume (+0x290) over; the Code Patch's fix 7 does (its
  other store there, +0x30, is fix 267's, the interface). [settled; Play 2026-12-28 over r40_mcp_a §D]

Sources: [r43_script](archive/r43_script.md), [r44_anim](archive/r44_anim.md), [r9](archive/r9.md), [r45_magic](archive/r45_magic.md), [r50_play_research](archive/r50_play_research.md), [r50_ui](archive/r50_ui.md), [r52_dialogue](archive/r52_dialogue.md), [r16](archive/r16.md), [r58_open](archive/r58_open.md), [r40_mcp_a](archive/r40_mcp_a.md)

## 3. The playing-sound lists

- The sound manager is the object at 0x7c67e0. A plain record sound plays through `Sound_play` 0x510a40 (2D, no
  reference needed). A sound on a reference goes in through `DataHandler_addSound` 0x48bd40; a temporary sound (voices,
  Say) through AddTmpSound 0x48c2b0. [settled; r43_script §2.3, r46_mwse]
- There are three lists: lights' sounds, loops and record sounds, voices and one-shots (temporary sounds). The active
  sound list is at world+0xb4d4. [settled; r58_open §25, r37, r9 §2]
- The same sound started again on the same reference while still in the loops/record list restarts from 0 at the raw volume
  byte, without the record's volume; on another reference a copy plays at record x byte / 255 (0x48bd40). App (5.0.11): in, `73_wg_scripts.js` `playAt` (by the thing and the file).
  [settled; r113 §2]
- `DataHandler_getSoundPlaying` 0x48bbd0 answers whether the lists hold a given sound on a given reference.
  [settled; r43_script §2.3, r46_mwse]
- `DataHandler_removeSound` 0x48c0d0 (sound, reference): in the lights' list it removes entries with the same reference
  and same sound; in the loops/record list the same reference and same sound, resetting the lip sync; in the voices and
  one-shots list every entry with the same reference, whatever sound is named. With no reference it removes only sounds
  that have no reference. [corrected; r58_open §25 over r43_script §2.3, which said a null reference removes the sound
  everywhere]
- A carried torch's loop has the actor as its reference (0x4eb7b0, 0x484c10). It goes to the loops' list when no loop of that sound plays yet; otherwise
  to the voices' and one-shots' list (0x48bd40, 0x48c2b0), where StopSound on the actor stops it whatever sound is named. It starts again
  at the light's next update. [settled; r81_open_rows §1]
- Changing the active cell (0x489050) tears down the old cell's sounds with its 3D. Looping sounds are stopped at a change
  of cell (0x48c720 with its loops-only switch); a script starts its own again. [settled; r44_cells, r67_teleports §4] Not at a
  walk into the next square, and not the player's own (world_and_cells 4). [settled; Play 2026-12-28]
- Distance does not silence an animation's sound keys (0x46c860, 0x46f4e0): only the slot's own skip bit does. [corrected; r113 §4 over r44_anim §1f] App (5.0.11): in, `91_wg_animsound.js` `play` (it cut them past 500 units or the record's maximum).
- 0x48c720 is fix 116 (the near-water loop's pointer stays set after the sound is deleted). 0x60ee80 and 0x5620d0 are no
  sound picks: a soul gem's recharge (`game_rechargeWithSoulgem`) and an actor meeting the water (`waterImpact`, which
  plays the world controller's sound +0x31c when it was falling or jumping). [corrected; Play 2026-12-28 over r40_mcp_a
  §D, r40_mcp_b]

Sources: [r43_script](archive/r43_script.md), [r46_mwse](archive/r46_mwse.md), [r58_open](archive/r58_open.md), [r37](archive/r37.md), [r9](archive/r9.md), [r52_misc](archive/r52_misc.md), [r39_settle](archive/r39_settle.md), [r44_cells](archive/r44_cells.md), [r67_teleports](archive/r67_teleports.md), [r44_anim](archive/r44_anim.md), [r40_mcp_a](archive/r40_mcp_a.md), [r40_mcp_b](archive/r40_mcp_b.md)

## 4. Footsteps and animation sound keys

### 4.1 Sound keys in an animation
- Sound keys are NIF text keys, parsed by `ParseAnimationTextKeys` 0x4c30f0: "Sound: <id>[, volume[, pitch]]" plays that
  SOUN record; "SoundGen: <type>" names one of the eight SNDG types. Steps are driven by the walk animation's own keys,
  not by distance. [settled; r44_anim §1f, r16 §5d]
- Each group's keys sit in a time-sorted list (anim+0x584+4*group); a per-slot cursor (anim+0x4e0+4*slot) fires every key
  whose time is at or before the slot clock. At a Loop Stop wrap the cursor is reset. A key holds a sound record or a
  SoundGen type and a volume (key +0xc, default 1). [settled; r44_anim §1f]
- Slots 1 and 2 fire only when their group differs from slot 0's (no double footsteps) and only when the slot's "sound
  enabled" bit is set (anim+0x54 mask: a slot copying slot 0 is neither advanced nor sounded on its own). The game has
  three slots (Lower, Upper, Special). [settled; r44_anim §1f]
- A SoundGen key's sound is chosen when the animation file loads (0x4c30f0, 0x4c37cf-0x4c3838): from the first creature
  record that uses that model, else the default generator of that type, the one with no creature (0x4c7e60).
  [corrected; r58_open §27 over r44_anim §1f, which had the creature's sound-gen list looked up at play time with a base
  creature fallback]
- A key's volume is stored (0x492b20) but not used when the key plays; its pitch is, x NearWaterUnderwaterFreq (Morrowind.ini
  `[Water]`) when the cell has water and the eye is under it. App (5.0.11): in, `91_wg_animsound.js` `sound`, `play` and `95_wg_play_fight.js` `hear` (the setting read through `sound_fallbacks`, 0.3 without one). [corrected; r113 §4
  over r44_anim §1f, which had an "interior volume mult"]
- Code Patch (fix 163, bow sound glitch): unpatched, on a group change the "last sound played" index in
  `PlayAnimationSoundEvent` 0x46f4e0 is compared with a byte, so a sound plays again after the movement animation ends;
  patched, it compares with the previous group's stored index and copies the previous slot when equal (0x46f4ff-0x46f51a,
  stub 0x46f908). [open (M); r40_mcp_a §D]
- App (as of r24): `91_wg_animsound.js` fires the keys per play on the page's own clock and four bone-group slots
  (the game: three slots, each on its own clock); `Sound:` pitch is parsed but not applied; keys before a loop's start are
  not fired; actors with no `.kf` keys stay silent. [settled; r24]

### 4.2 Who makes which step (`PlayAnimationSoundEvent` 0x46f4e0)
- A creature plays the generator sound chosen at load for every SoundGen type. [settled; r58_open §27]
- An NPC or the player: Left and Right play a footstep by the boots; Swim Left and Swim Right play the default generator's
  sound; Moan, Roar, Scream and Land are silent. [corrected; r58_open §27 over r16 §5d (swim steps not handled, L) and
  r44_anim §1f (only Left/Right make a sound)]
- The ten footstep ids, in table 0x7889f8, resolved by FUN_0046c710 into DAT_007c86e0..7c8704 as sound records looked up
  case-insensitively: FootBareLeft, FootBareRight, FootLightLeft, FootLightRight, FootMedLeft, FootMedRight,
  FootHeavyLeft, FootHeavyRight, FootWaterLeft, FootWaterRight. A missing one logs "Need to add a foot sound called ...".
  "Swim Left"/"Swim Right" are not footstep ids in the exe's strings. [settled; r16 §5d]
- Choice: a flying actor (bit 0x2000) makes no step; with its feet below the water surface (FUN_00529540: the cell's water
  flag set and the water level above the actor's feet) the Water pair; else by the boots in equipment slot 5
  (FindEquippedArmorForSlot), weight class from `Armor::getWeightClass` 0x4a0f30: weight <= base x fLightMaxMod Light,
  <= base x fMedMaxMod Medium, else Heavy; no boots, the Bare pair. A weightless piece counts as Light.
  [settled; r16 §5d, r44_anim §1f, r58_open §27, r55_weapon_sounds] (The water test was M in r16, H in r58_open.)
- A foot sound is skipped when the actor has actor+0x10 bit 10 (the werewolf flag), is running and has no weapon drawn.
  The same bit gives the actor the beast animations (0x4e6220), so it is the werewolf's. App (5.0.11): in, `91_wg_animsound.js` `wolfRun` (the player's steps in `71_wg_walk.js` `step` too).
  [settled; r113 §4, r44_anim §1f over r16 §5d]
- Volume: a step is (master x footsteps)/250; x 0.95 when sneaking (0x74761c); the player's also x PC Footstep Volume.
  Other key sounds use the effects volume; a creature's SoundGen sound is scaled by the actor. [settled; r58_open §27,
  r16 §5d, r44_anim §1f]
- The default swim generators name `Swim Left` and `Swim Right` (Morrowind.esm). [settled; r124 §6]
- App (as of r58_open): wrong for swimming: `91_wg_animsound.js` `sound()` drops the swim keys for NPCs, `71_wg_walk.js`
  `step` is silent in water, and `world.rs` `creature_sound_gens` does not send the creature-less generators of types 2
  and 3 (a creature without a type should fall to the default too). The first-person body's steps use the Preview's own
  stride timing. NPC boots come from the first Boots in the inventory. [settled; r58_open §27, r24]

### 4.3 Landing
- DefaultLand and DefaultLandWater are the Game object's sounds at +0x318 and +0x31c (names from the "Missing Combat
  Sound" strings at 0x776420 and 0x7763f8). [settled; r16 §5d]
- Every actor but a creature coming down from a jump or a fall plays DefaultLand at the full footsteps volume, whatever its speed;
  DefaultLandWater with its feet under the cell's water, or on falling into deep water (0x5259f0, 0x5620d0). [settled; r75_play_plan_and_open_rows §6]

Sources: [r75_play_plan_and_open_rows](archive/r75_play_plan_and_open_rows.md), [r44_anim](archive/r44_anim.md), [r16](archive/r16.md), [r58_open](archive/r58_open.md), [r40_mcp_a](archive/r40_mcp_a.md), [r24](archive/r24.md), [r55_weapon_sounds](archive/r55_weapon_sounds.md), [r45_magic](archive/r45_magic.md)

## 5. Fight sounds

All read in the game's bytes (r55). `loadVFXSFX` 0x40eec0 looks each name up and keeps it on the world controller
(0x7c67dc): +0x2ec `Weapon Swish`, +0x2f0 / +0x2f4 / +0x2f8 `Light` / `Medium` / `Heavy Armor Hit`, +0x2fc `Health
Damage`, +0x300 `Drown`, +0x304 `Drowning Damage`, +0x308 `Hand To Hand Hit`, +0x30c `Hand to Hand Hit 2`, +0x310 `Miss`,
+0x314 `Critical Damage`. [settled; r55_weapon_sounds]

| When | Sound | Where |
|---|---|---|
| A swing reaches Min Attack on the way down (fists and thrown weapons too) | `Weapon Swish`, pitch = attack swing x 0.4 (float 0x746ab8) + 0.75 (0x746920) | `swingAnimationStateMachine` 0x5415f0 |
| A weapon, lockpick or probe comes to hand | the thing's own sound + ` Up` | `onWeaponEquip` 0x527eb0, `playItemUpDownSound` 0x411050 |
| The player's Ready Weapon key puts it away | the same + ` Down` | `playerGameInputHandler` 0x568910 |
| The player's blow does no damage on a target in reach | `Miss` | `combatWeaponStrike` 0x5573c5 |
| A shield block | `Light` / `Medium` / `Heavy Armor Hit` by the shield's weight class, at the striker's place, 10 + up to 10 less loud | 0x5575e3 |
| Any hit on an NPC or the player (not a creature), armor or none: the slot rolled holds a piece | the same three by that piece's class, at the one hit, pitch 1; full (250, past the sliders) when the armor took at least twice what was left, else (200 + floor(50 x swing)) / 250 of the sliders (section 9) | `applyAR` 0x54da50, 0x54d8e0 |
| A blow that takes fatigue | `Hand To Hand Hit` or `Hand to Hand Hit 2`, one of two at random | `applyFatigueDamage` 0x5581b0 |
| Health lost | `Health Damage` (not restarted while it plays on that actor); `Critical Damage` when the victim had not noticed the attacker; `Drowning Damage` out of breath (asked each frame, not restarted while it plays: r87 §5), and `Drown` when that kills | `applyHealthDamage` 0x557cf0 |

[settled; r55_weapon_sounds, r39_settle, r39_wear]

- A bow or crossbow makes no swish: its pull sounds are stopped at Min Attack; the pull and the shot are the groups'
  `Sound:` keys (the pull between Shoot Start and Min Attack, the shot on Shoot Release, as read in a real install's
  first-person animation). [corrected; r55_weapon_sounds over r39_ranged, which had 0x5415f0 itself play bowPull /
  crossbowPull for types 9/10 and "pitch/volume" 0.75 + 0.4 x s for the swish]
- A werewolf swings with one of three files of its own in place of the swish (0x5416ae). [settled; r55_weapon_sounds]
- The hit-slot roll that picks the armor piece also picks the hit sound's class; the swing strength sets the hit sound's
  volume. [settled; r39_wear]
- A miss for the player also calls FUN_005f73d0 (shows the enemy health bar). A projectile miss by the player plays
  the miss sound. [settled; r124 §7, r10, r39_ranged]
- `playItemUpDownSound` 0x411050 by weapon type: 0 `Item Weapon Shortblade`, 1-2 `Longblade`, 6 `Spear`, 7-9 `Bow` (the
  axes share the bow's case), 10 `Crossbow`, the rest `Blunt`; a lockpick `Item Lockpick`, a probe `Item Probe`.
  [settled; r55_weapon_sounds]
- Code Patch (fix 113, /Morrowind.exe): 0x411050's item-type table (names 0x7768xx, jump table moved to 0x411214) is
  rewritten: unpatched, axes use bow sounds, thrown weapons blunt, potions share the swallow sound. [settled
  for the fix; open (M) for the table; Play 2026-12-28, r40_mcp_a §D]
- The swing's timing (Start, Min Attack, Max Attack, Min Hit, Hit; follow-through stretches) is in the combat file.

Sources: [r55_weapon_sounds](archive/r55_weapon_sounds.md), [r39_ranged](archive/r39_ranged.md), [r39_settle](archive/r39_settle.md), [r39_wear](archive/r39_wear.md), [r10](archive/r10.md), [r40_mcp_a](archive/r40_mcp_a.md)

## 6. Magic sounds

- Cast sound: at the active spell's first update each of the 8 effect slots plays its MGEF cast sound (MGEF +0x5c) or the
  school default "Alteration Cast", "Conjuration Cast", "Destruction Cast", "Illusion Cast", "Mysticism Cast",
  "Restoration Cast" (table 0x79259c), at (master x effects)/250. [settled; r39_spells §2.2, r45_magic]
- Failure (0x514380 state 0): a failed roll, a fizzle when the cast is interrupted (state 6), and too little magicka
  (state 7) play "Spell Failure <School>" (fallback "Spell Failure") on the caster at the same volume. The school is that of
  the spell's first effect (0x515210, 0x5155b1, 0x51570c). [corrected; r58_open §24 over r39_spells §2.2, which left which
  effect's school open (M)]
- An enchanted item short of charge also plays its first effect's school failure sound. [settled; r60_enchanted_items]
- Soultrap: a captured soul plays the hit effect and the Conjuration hit sound. [settled; r52_magic]
- Extra Spell (126) takes off the NPC's worn pieces with the sound "item clothes down". [settled; r52_misc]
- A werewolf player running gets a looping sound (and speed x fWereWolfRunMult). [settled; r45_magic]
- The Sound magic effect (48) is no audio: see the magic file.

Sources: [r39_spells](archive/r39_spells.md), [r45_magic](archive/r45_magic.md), [r58_open](archive/r58_open.md), [r60_enchanted_items](archive/r60_enchanted_items.md), [r52_magic](archive/r52_magic.md), [r52_misc](archive/r52_misc.md)

## 7. Voices

### 7.1 Voice lines (`MACT::sayDialogueVoice` 0x528f80)
- The voice topics, table 0x79332c: 0 Hello, 1 Idle, 2 Intruder, 3 Thief, 4 Hit, 5 Attack, 6 Flee. The ten "Greeting 0..9"
  topics are a separate table for the dialogue window. [settled; r8 §1, r52_dialogue §4]
- A line is refused when the actor's health is below 0, it is knocked down or out, its fatigue is below 0, its head is under
  water (cells with water, flag +0x18 bit 1, using fSwimHeightScale 0.9), or any of its own temporary sounds is still
  playing on it. There is no clock of its own. [settled; r52_dialogue §4, r40_mcp_d, r9 §2]
- The response is the first matching INFO of the topic (FUN_004b29e0, filter FUN_004b0190, disposition tested), no random
  roll. It plays the INFO's sound file at (master x voice)/250, shows the subtitle when the option is on, runs the result
  script (FUN_004b1e40) and sets bit n (the voice index) in actor+0x374. [settled; r9 §2, r52_dialogue §4]
- When each voice is said (Hello's greet distance, Idle odds `fVoiceIdleOdds`, `iVoiceAttackOdds`, `iVoiceHitOdds`, Flee
  once, Thief from the witness code) is in the dialogue file. Intruder's caller was not found. [open (L) for Intruder;
  r52_dialogue §4, §6]
- The class quiz's `[Question n]` `Sound` key in Morrowind.ini is played on the player at voice x master volume
  (`ui_showQuestionAnswerMenu` 0x6049c0). [settled; r50_play_research §3.4]

### 7.2 Lip sync
- When an MP3 voice is loaded it is decoded whole (0x401db0) and one level is kept per MP3 frame (1152 samples, 0x900 bytes
  of 16-bit mono): the sample of largest magnitude. [settled; r52_dialogue §5]
- Each sound update, for a voice on an actor with a head (`GetSoundBufferLipSyncLevel` 0x402ec0): level = |that value| /
  32768 for frame = play position / 0x900; not playing, 0; a WAV (no table), a constant 0.5. [settled; r52_dialogue §5]
- `setLipsyncLevel` 0x4706a0 clamps to 0..1 and leaves -1 alone; when the sound ends (or is removed) the level is set to -1.
  `animateLipsync` 0x470780 shows the head at (talk stop - talk start) x level while the level is above 0, else the blink.
  The level sits at animation data +0x2ec. [settled; r52_dialogue §5, r48_harmful §3, r47_mwse_ida]
- The levels are read as mono, so a stereo voice file would index at half speed. [open (M); r52_dialogue §5]

Sources: [r8](archive/r8.md), [r9](archive/r9.md), [r52_dialogue](archive/r52_dialogue.md), [r40_mcp_d](archive/r40_mcp_d.md), [r50_play_research](archive/r50_play_research.md), [r48_harmful](archive/r48_harmful.md), [r47_mwse_ida](archive/r47_mwse_ida.md)

## 8. Script sound commands

At run time (dispatch cases in the game; the sound record is operand 0x7ce6f8, a null operand does nothing):
- **PlaySound** (0x1002, case 0x505f00): plays the record at volume 1.0, pitch 1.0 (flag 1) through 0x510a40, 2D, no
  reference needed. [settled; r43_script §2.3]
- **PlaySoundVP** (0x112B, 0x50605c): the same call with the pitch operand (second float, 0x7cea4c) and the settings
  volume; the volume operand is never read (the Code Patch's fix 103). [settled; r43_script §2.3, r37, r32]
- **PlaySound3D / PlaySound3DVP** (0x112C 0x505f23 / 0x112D 0x5060af): the sound plays at the executing reference when
  its node exists, else in a dialogue result (flag 0x7cec18) at the speaker 0x7cebf0, else nothing (so a global script
  plays nothing). The VP form passes the pitch and ignores the volume operand. [settled; r43_script §2.3]
- **PlayLoopSound3D / PlayLoopSound3DVP** (0x112E 0x505f8a / 0x112F 0x50612d): same reference choice; the loop starts
  only when the player is closer than 2048 units to that reference, checked on every call (so a script calling it each
  frame starts it when the player walks into range). The VP form honours the volume operand (scaling the settings
  volume) and passes the pitch. [settled; r43_script §2.3]
- **StopSound** (0x1151, 0x505f6b): calls 0x48c0d0 (sound, reference): with a reference it stops that sound and every
  voice and one-shot on the reference; with none, only sounds that have no reference (section 3). [corrected;
  r58_open §25 over r43_script §2.3]
- **GetSoundPlaying** (0x1188, 0x505e82): needs the reference with a node (or the dialogue speaker); 1.0 when the
  playing lists hold that sound on it (0x48bbd0), else 0. [settled; r43_script §2.3]
- **Say** (0x50b94a): a voice file (string) and subtitle text; the voice is queued as a temporary sound on the executing
  reference (AddTmpSound 0x48c2b0, volume 1.0); the subtitle follows the option flag world+0x344. [settled; r43_script
  §2.3]
- **SayDone** (0x111C, 0x50b9a1): needs a reference (else 0) and its animation controller (0x4e4ce0 walks the
  attachment list +0x44 for the kind 0 node); 1.0 exactly when the lip sync level (+0x2ec, read by 0x50f560) is -1.0.
  Without a controller (statics, lights, containers) the script is killed with `SayDone needs to have animation on
  "<id>"` (0x7b045c, via 0x4fd9c0). Since any sound on the actor ending or being removed resets the level, a footstep or a
  StopSound can make SayDone true. [settled; r46_todo §7, r43_script §2.3, r37]
- **StreamMusic** (0x1003, 0x50621a): passes the file to 0x45c930 (section 11). [settled; r43_script §2.3]
- App (as of r58_open): StopSound with a reference matches; without one the Preview does nothing, which leaves a
  script's own `PlaySound` one-shots playing. [settled; r58_open §25]

Compile time (CS): the sound commands need an existing SOUN id (0x6c7190; "Well what sound do you want me to play"
0x6c71e8); the VP forms need a volume 0.0 to 1.0 and a pitch; Say's file and StreamMusic's file are not looked up; a `;`
inside the quoted text cuts it; a local named like a sound shadows it in an expression (`GetSoundPlaying "Drink"`). See
the script compiler file. [settled; r1_compiler, q4_q5_script_runtime, r11]

Sources: [r43_script](archive/r43_script.md), [r37](archive/r37.md), [r32](archive/r32.md), [r58_open](archive/r58_open.md), [r46_todo](archive/r46_todo.md), [r1_compiler](archive/r1_compiler.md), [q4_q5_script_runtime](archive/q4_q5_script_runtime.md), [r11](archive/r11.md)

## 9. Doors, locks, items and menus

- Activating a door (`Reference::activate` 0x4e9610): still locked, the sound "LockedDoor" and no message; a locked
  container "LockedChest". A trap removed by the key just used plays "Disarm Trap"; a trap that fires plays "Open Lock
  Fail" (not "Disarm Trap Fail") and the door does not open. [settled; r52_misc §9, r61_stolen_goods §5]
- A load door plays the door record's open sound at the player, then moves the player. [settled; r52_misc §9]
- A swinging door (`updateDoorMovement` 0x4e7210): the open sound when it starts opening from closed or turns back, the
  close sound when it starts closing; the other sound is stopped first. A door jammed by someone in its way goes back one
  frame's turn and its sounds stop. [settled; r52_misc §9, §14, r67_teleports §3]
- `playItemUpDownSound` 0x411050 (item, 0 Up / 1 Down, reference or none) plays `Item <kind> Up|Down`. Up: taken in the world, a stack
  onto the cursor (inventory, container, barter), worn or readied, a worn item off the figure; Take All once, for the first item. Down:
  dropped (at the dropper), a stack back into the inventory or a container, a thing chosen in a pick list. A potion is always
  `Item Potion Up`; gold is a gold record or an id beginning with `Gold`; lights and the rest `Misc`. App (as of r129): only weapons and
  tools drawn and put away. [corrected; r129 §1 over r63_paper_doll (Down off the figure)]
- Books and the journal play `book open`, `book page`, `scroll`. [settled; r66_books]
- A skill raise plays `skillraise` with no owner reference (0x56bbe0); the Code Patch's change there is
  fix 113's and 110's. [settled; r52_rest_level, Play 2026-12-28 over r40_mcp_c]
- An armor hit's volume (`applyAR` 0x54d8e0-0x54d970): 250 (full, whatever the sliders) when what the armor took is at
  least twice what was left, else the sliders' product x (200 + the whole part of 50 x the swing) / 250, so 80 to 100 percent of it [settled; r73_reading_list §6.2, r111]
  (Play: `92_wg_combat.js` `armorHitVolume`, the full case played past both sliders). "Took" is the damage less what was left before the floor of 1, compared with what is left after it; a projectile hands over its own swing; the byte then goes through the record's volume; with fix 38 the swing's share is used in every case [settled; r113 §3] (App 5.0.11: in, `armorHitVolume`). A blocked blow's
  (0x557502): the sliders' product less a part by the swing, less 10, as a byte that wraps round under 0. The Code
  Patch's fix 38 changes the three. [settled; Play 2026-12-28]

Sources: [r73_reading_list](archive/r73_reading_list.md), [r52_misc](archive/r52_misc.md), [r61_stolen_goods](archive/r61_stolen_goods.md), [r67_teleports](archive/r67_teleports.md), [r63_paper_doll](archive/r63_paper_doll.md), [r66_books](archive/r66_books.md), [r52_rest_level](archive/r52_rest_level.md), [r40_mcp_c](archive/r40_mcp_c.md)

## 10. Weather and water sounds

- Each weather's sounds are blended by its weight w (current 1 - blend, next blend). [settled; r43_sky §1]
- Ambient loop: volume x w (`Weather::transition` 0x446170); starts at w >= 0.05 and stops below. [settled; r52_sky §5,
  r43_sky §4]
- Rain loop: volume x (w - Rain Threshold) / (1 - Threshold), clamped to 0..1; x w instead while both sides of a change
  are rain or thunder (0x44a840, 0x44c360). [corrected; r52_sky §5 over r43_sky §4, which had "sound volume x w" and the
  rain loop from w >= threshold]
- Under water (0x440af0, 0x48cdb0): with the eye below the water of a cell that has some, the record `Underwater` loops at
  the effects volume until it comes up; on hardware 3D sound every listed sound plays at 0.7 of its speed meanwhile, but files under
  `Vo\` and Say lines, and all go to 1.0 on coming up. [settled; r113 §5] App (5.0.11): the loop is in (`63_wg_sound.js` `underwaterStep`); the 0.7 speed is not, as Play plays as the software path (TODO.md "Music, region sounds and snow ripples").
- Thunder (0x44c760): a strike needs w >= Thunder Threshold and rand01 <= 0.2 x w x Thunder Frequency x dt; it plays one of
  up to four thunder sounds at full effects volume; picking sound i (from 0) of n adds (n - i) / n to the flash level (set
  to 1 with none loaded). [settled; r52_sky §4, §5, r43_sky §4]
- The near-water loop (0x48a560), flat: outdoors 2 x (points of a NearWaterPoints square grid, +-NearWaterRadius round the player, whose
  land is under the water) / points^2, x (T - d) / T, d the player's height from the water and T NearWaterOutdoorTolerance; indoors
  (T - d) / T with the indoor one; eye under water, NearWaterUnderwaterVolume at the speed NearWaterUnderwaterFreq; at most 1. The rain,
  ambient and thunder loops take that speed under water too (0x44a840, 0x44c360). App (as of r129): none. [settled; r129 §2]
- A near-water ambient sound (0x48a560) follows the same "behave like exterior" cell flag 0x80 as weather. [settled;
  r44_cells]
- Code Patch (fixes 183/116, sea water sound): unpatched, 0x48a560 takes a linear volume from two byte volumes and the INI's
  NearWaterRadius and NearWaterPoints as given; patched, the volume is in dB (a log2 term via stub 0x402b42; GMST offset
  +0x90 -> +0x70 at 0x48a63c), the INI values are raised to at least 2000 and 10 (0x51bb30), and the water sound pointer is
  cleared after delete (0x48c720). The +0x90 / +0x70 and the pointer are fix 116's. [settled; Play 2026-12-28,
  r40_mcp_a §D]
- Weather sounds' wind, particles and flash lighting are in the sky file.

Sources: [r43_sky](archive/r43_sky.md), [r52_sky](archive/r52_sky.md), [r44_cells](archive/r44_cells.md), [r40_mcp_a](archive/r40_mcp_a.md)

## 11. Music, and sound during movies

- StreamMusic and the game's music go through 0x45c930. Unpatched, StreamMusic sets the music to full volume and cuts the
  old track; the Code Patch (fix 87) fades over 1000 ms (stub 0x403b14) and sets a music state byte
  (+0x350) to 2. [settled for the fix; open (M) for the byte's meaning; Play 2026-12-28 over r40_mcp_a §D]
- Which music: `updateMusic` 0x40f7c0 plays Battle while any actor fights, else Explore. It picks a new track when that changes
  or the old one ends, with a 1 s fade: a file at random (rand % the count, 0x410ea0) from `Data Files/Music/Explore` or
  `Battle`, each draw on its own, so a track can repeat. [settled; r69_open_rows §6]
- App (as of r69): `63_wg_sound.js` `musicPick` draws the same way; Play's Options have "Shuffled music" (off at first), not the game's rule.
- The player's death (0x56a120) starts `Special/MW_Death.mp3` with the 1 s fade. App (as of r129): not done. [settled; r129 §3]
- Level-up: after the last hour of a rest (0x634d40) with enough progress, the music `Data Files/Music/Special/
  MW_Triumph.MP3` plays (call to the music change 0x410fa0 at 0x634e92) with the level-up menu. [settled; r52_rest_level]
- Title music: while a movie plays without pause-music, `decodeFrame` 0x4252e0 gives the music system a turn each frame
  (`MusicEvent`); if no music plays, the music volume is above 0.001 and `CharGenState` is 0, it starts `Data Files/Music/
  Special/morrowind title.mp3`. That is how the main-menu logo gets its music. [settled; r50_play_research §1.4]
- Pause: `PlayBink`, the new-game intro and the startup logo pause the music at open (`MediaPause`) and unpause it at
  close (`MediaUnpause`); the main-menu logo and the credits do not. [settled; r50_play_research §1.4]
- The pick (0x410ea0): `rand() %` the number of tracks, in the folder's order; the one just played can come again. [settled; r95_would_attack_music_ripples_drain §2]
- `PlayBink` alone saves the effects, footsteps and voice bytes and the music volume, sets all four to 0 for the movie and
  restores them after. [settled; r50_play_research §1.2]
- A movie's own sound is Bink's: it is given DirectSound (0x424cb0) and no Bink volume call is imported, so movies ignore
  the volume settings. [corrected; r58_open §31 (H) over r58_open §21 and r50_play_research (M / not traced)]
- App (as of r58_open): `96_wg_video.js` plays movies at the Preview's master volume, by Static's choice. [settled;
  r58_open §31]
- Where movies start and how they are skipped is in the UI and video file.

Sources: [r40_mcp_a](archive/r40_mcp_a.md), [r52_rest_level](archive/r52_rest_level.md), [r50_play_research](archive/r50_play_research.md), [r58_open](archive/r58_open.md),
[r69_open_rows](archive/r69_open_rows.md)

- The swim generators with no creature name the sounds `Swim Left` and `Swim Right`. [settled; [r85_data_rows](archive/r85_data_rows.md) §7]
