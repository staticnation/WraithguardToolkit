# r113: combat, magic, sound and animation leftovers (game and CS, read 2026-12-30)

H = read in the code, M = inferred. Read only: nothing in the Ghidra project or in the app was changed, and nothing was run in the game or in Play.

Programs: `/CS-Ghidra/Morrowind.Original.exe` (unpatched; all behaviour below), `/CS-Ghidra/Morrowind.exe` (Code Patch, §3 only), `/CS-Ghidra/TES Construction Set.exe` (§7). App lines are under `viewer-shell/`.

## 1. Loudness: every volume is one byte, and the decibel curve comes last (0x4029f0)

- H. Hundredths of a dB = 13.0706 x byte - 3333, limited to -9999..0; byte 0 is silence. 255 is full, 250 is -0.65 dB.
- H. Sliders, a weather's share, sneaking and the record's volume are all multiplied into the byte first: `Sound::Play` 0x510a40 takes record x byte / 255, `changeVolume` 0x510c30 record x byte / 250.
- App: `soundlist.rs:69` puts the record's volume through nearly this curve (3348 for 3333, OpenMW's: at most 0.15 dB off), but the sliders, shares and script volumes are then multiplied in as plain gain (`73_wg_scripts.js:3509, :3536, :3598`, `63_wg_sound.js:244-247, :547`, `71_wg_walk.js:794`, `91_wg_animsound.js:130`).
- For a record at 255: byte 200 is a gain of 0.44 (app 0.80), 163 (the default footsteps) 0.25 (app 0.65), 127 0.15 (app 0.51). **Anything below full is too loud in Play.** The curve depends on the product, so a gain node per slider cannot give it: the page needs the record's byte.

## 2. Distance, voices and repeats

- H. With "3D sound" on hardware (quality 2) a sound at an object is a DirectSound 3D buffer. Its creation flags include 0x20000, "mute at the maximum distance"; that this silences it on every sound card is M (the documentation limits it to software buffers).
- H. With it on software (0), the drop is linear in dB: distance x r / 100 dB, r by the record's maximum byte: under 10: 6; under 50: 4; up to 99: 3; up to 200: 0.5; above: no drop (0x402b50). A byte of 253 or more skips the drop.
- H. A file whose path has `vo\` (four spellings of the case) gets the voice ranges: 10 x 20 = 200 and 60 x 50 = 3000 units (0x48c2b0). App: `voice` passes 100 and 2000 (`73_wg_scripts.js:3518`).
- App: a one-shot or script loop past its maximum keeps its volume there (`:3541, :3597`; the panner only stops falling); the scene's own loops are stopped.
- H. The same sound started again on the same reference while still listed is restarted from 0, not layered, and at the raw byte: **the record's own volume is left out** (0x48bd40). On another reference a copy plays, at record x byte / 255. App: `playAt` layers.

## 3. Armor hit volume (applyAR 0x54d820)

- H. "Taken" is the damage less what was left BEFORE the floor of 1; it is compared with what is left AFTER it. App subtracts after the floor (`92_wg_combat.js:1423`; `:525` through `absorbed`): only small blows differ.
- H. A projectile hands over its own stored swing (0x573860, 0x556ac2). App matches (`a.s`).
- H. The full byte 250 still goes through the record's volume.
- H. Fix 38: the jump to the full case is removed (two NOPs at 0x54d906), so the volume is always the sliders x (200 + 50 x swing) / 250. App with fix 38 gives the sliders in full instead (`92_wg_combat.js:1205`).

## 4. Animation sound keys (0x46f4e0)

- H. The key's own volume is stored (0x492b20) but not used when it plays; its pitch is. App multiplies by the volume and drops the pitch (`91_wg_animsound.js:73, :130`).
- H. The unknown "interior volume factor" is a pitch: with water in the cell and the eye under it, the pitch is x NearWaterUnderwaterFreq (Morrowind.ini `[Water]`).
- H. A step is skipped for an NPC with mobile flag bit 10, running, with no weapon drawn. The same bit makes 0x4e6220 use the beast set: it is the werewolf bit.
- H. Distance does not silence keys here: only the slot's own "do not animate" bit does. App also cuts past max(500, the maximum) (`:128`).

## 5. Under water (0x440af0, 0x48cdb0): not in the app

- H. With the eye below the water of a cell that has water, the sound record `Underwater` loops at the effects volume, and stops on coming up.
- H. Meanwhile, if 3D sound is on hardware, every listed sound plays at 0.7 of its speed; files under `Vo\` and Say lines keep theirs. Coming up sets all to 1.0, so a sound with its own pitch loses it.

## 6. Combat and magic rows

- H. Thrown weapons: `getAmmoType` 0x4f2810 answers 11 for type 11 and the readied ammunition is the weapon itself (0x52cb70), so 0x556660 adds its chop twice. App matches (`:1322`).
- H. KnockOut is a loop group: Start, Stop, Loop Start, Loop Stop. KnockDown's length is the file's.
- H. Script Cast (0x52f830): the cast animation and the magic are started in the same step, at chance 100, once the caster faces the target within 15 degrees, any drawn weapon is away and magic is readied. The instance then waits; that it goes at the release key is M (r30).
- H. Slow Fall above 200 (0x45f840): the factor goes negative, so each falling frame turns into a rise. App has it.
- The +0xb375 byte is set only while a game is loaded, saved or started (r87 §6), so no fight in play sees it.
- Not answered: effect flag 0x2000; how often the mode buffs fire; other writers of +0x20 / +0x28; a creature's weapon wear; book bytes 0x80-0xFF.

## 7. Animation and NIF rows

- H. Base skeletons are seven fixed files: male and female, each with a first-person one, and three for beasts (0x4c27c0). BODY records have no part. App matches (`models.rs:43-51`).
- H. A Biped creature: its own `.kf`, plus the male third-person base for groups it lacks (0x4e6220). Its model keeps its own bones. Not Biped: its own only. App matches (`models.rs:182`).
- H. The three-way split (0x46bb50) is done only for Biped creatures and people whose model has the expected root bone; any other plays the whole file as one lower part. If one of the three lists finds no bone, all three are dropped with a message: that file animates nothing. Names match whole, ignoring case, every match. App: no all-or-nothing rule in `anim.rs`; rare.
- H. A loop group's Loop Start is set from Start and Loop Stop from Stop as those keys are read, unless already set; a later loop key overwrites it. App: `velocity` matches (`anim.rs:258`).
- H. A NIF that fails to load is not cached and gives no node (0x4ee0a0); an animated object's model load then fails whole (0x4f0400). Nothing is partly loaded. The other callers were not read.
- H. The bounding-box pass (0x472b70) detaches each listed node from its parent, repeating until none is left.
- H. CS NIF header (0x5ae080): an exact current header, or at least 32 characters of it, then a version between a minimum and the current; errors 2, 3 and 4 as in the game.

## Ranked code changes

1. **H** `viewcore/src/soundlist.rs:69-95`, `ui/src/73_wg_scripts.js:3509, :3536, :3598`, `ui/src/63_wg_sound.js:244-247, :547`, `ui/src/71_wg_walk.js:794`, `ui/src/91_wg_animsound.js:130`: send the record's volume byte; multiply sliders and shares into it, then apply §1's curve.
2. **H** `ui/src/63_wg_sound.js` (none now): the `Underwater` loop and the 0.7 speed.
3. **H** `ui/src/73_wg_scripts.js:3518`: voices 200 to 3000 units, from the four GMSTs.
4. **H** `ui/src/73_wg_scripts.js:3528` `playAt`: the same sound on the same thing restarts, without the record's volume.
5. **H** `ui/src/91_wg_animsound.js:73, :130`: ignore a key's volume, use its pitch, and x NearWaterUnderwaterFreq under water.
6. **H** `ui/src/92_wg_combat.js:1205`: fix 38 uses the swing's share in every case.
7. **M** `ui/src/73_wg_scripts.js:3541, :3597`: silent past the maximum distance.
8. **H** `ui/src/92_wg_combat.js:1423, :525`: "taken" before the floor of 1.
9. **H** `ui/src/91_wg_animsound.js` `play`: no step from a running werewolf with no weapon drawn.
