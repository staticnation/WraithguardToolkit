# r52_misc: the game-side rows of OPEN.md that no other note covers (2026-12-21)

Not a Ghidra pass: a reading of OpenMW (current master), MWSE (current master: its C++ and docs,
which name Morrowind.exe addresses) and UESP, set against the earlier rN notes. Every finding below is something for
Static to confirm in `/MW/Morrowind.Original.exe`. Rows that a later r52 note already settles are listed in one line.
Facts in my own words; no code copied. GMSTs by name.

**Read in `/MW/Morrowind.Original.exe` since (R53): sections 1, 2, 4, 5, 8, 9, 13, part of 6 and 10, most of 11 and 12,
rewritten below; the rest is as first written.**

Confidence: **H** read in the exe (R53), or two independent sources agree on the exact behavior and MWSE ties it to a Morrowind.exe address, or
an earlier rN note read it in the exe; **M** one good source (OpenMW code, MWSE code or UESP) states it; **L**
inferred. "OpenMW differs" marks where OpenMW knowingly departs from vanilla. App files are in `viewer-shell/ui/src`.

## 1. Difficulty scaling and the paralyzed target's fist (r10 4)

The critical strike part is settled (r39_settle 7). Both other parts are read now.

### 1a. Difficulty (H, `applyHealthDamage` 0x557cf0)
- Arguments: (damage, isPlayerAttack, scaleWithDifficulty, doNotChangeHealth). With d the world controller's
  difficulty (+0x9c, -1..1) and k = fDifficultyMult, and only when scaling is asked for and health is changed:
  - the player is hit: d > 0 gives x (1 + k x d); d <= 0 gives x (1 + d / k);
  - else the player strikes: d > 0 gives x (1 - d / k); d <= 0 gives x (1 - k x d);
  - otherwise unchanged.
- Scaled: blows, melee and ranged (`applyPhysicalHit` 0x556ae0, after armor) and the elemental shields' damage
  (`combatHitRoll` 0x555789). Not scaled: spells (0x55782c passes the flag but with doNotChangeHealth), suffocation
  (0x524884, 0x5299cb), falls (0x52978f), script damage (0x50b72c, 0x50b7ab, 0x50d138, 0x50d1b4), and fatigue.
- After the blow an actor dies when its current health is 1.0 or less (0x557fe0).

### 1b. A fist on a paralyzed target (H)
- The Paralyze handler 0x461350 writes the AI behavior byte +0xdc, not the body state +0xdd, and only for a swimmer
  (0xe) or a flyer near water (0xf, or 0xff if it can swim up); on land it writes neither. So a paralyzed actor is
  **not** knocked down: the tests 0x5275d0 / 0x5275f0 read +0xdd alone.
- `combatWeaponStrike` 0x556f40: fCombatKODamageMult only for a target knocked down or out. No paralysis. An unaware
  target (flag bit 27) takes fCombatCriticalStrikeMult there.
- Hand-to-hand (no weapon; an NPC, or a creature with flag bit 0): the blow goes to **fatigue** only when the attacker
  is no werewolf, the target is not knocked down or out, and the target's paralysis (+0x348, effect slot 22) is below
  1. Else it goes to health, x fHandtoHandHealthPer. So a paralyzed target takes fists to health, without the x2.
- Projectiles (`onActorCollision`, 0x573bfa to 0x573c30): x fCombatKODamageMult when the victim is unaware (bit 27)
  or knocked down or out. Not for paralysis.
- App, both wrong today (TODO "Scripts in the scene"): `92_wg_combat.js` `damage` doubles for paralysis and keeps the
  fist on fatigue; `arrowLands` doubles for paralysis and not for an unaware victim.

## 2. Bound armor's rating (H; r40 0)
- `Armor::calcItemARWithNPCBase` 0x4a0fd0 and `calcActorARWithMACT` 0x4a1120 return the record's rating unscaled when
  the weight is 0, whatever the skill. `getWeightClass` 0x4a0f30 gives light for weight 0. (Any condition scaling is
  the caller's: r10 3, M; a fresh bound piece is whole.)
- Heavier pieces: rating x skill (light 0x15, medium 2, heavy 3) / iBaseArmorSkill.
- App: `92_wg_combat.js` `armorRating` and `boundPick`: a bound effect's piece counts its record's rating, unscaled,
  in its slot (the usual slot share).

## 3. Code Patch fix 24: the unit of the potion gap clock (TODO Code Patch switches)
- **M** The Code Patch's own feature list (Nexus page, "NPC potion use AI"): potions used to be drunk without waiting for
  their effects to finish; "potion drinking is now limited to once every 5-6 seconds game time". A spread of 5 to 6
  rather than an exact figure fits r40_mcp_b's read of the caves (0x736d60 ready test, 0x736d88 stamp: clock minus the
  last use >= 6, a **byte** compare): a clock that counts **whole seconds**, stamped at use, so the real gap is between
  5 and 6 seconds depending on where in the second the potion was drunk. "Game time" in the patch's wording means the
  running simulation (not paused in menus), not the 30x game clock.
- **L** Which clock: a byte that ticks once a second is most likely the low byte of a seconds counter, compared with
  wrap-around (a byte subtraction). If it were game hours or days the gap would be far longer than the patch states.
- App: `92_wg_combat.js` `POTION_GAP` (6, seconds) is right in kind; to match the spread, keep the stamp as
  floor(simulation seconds) and allow a drink when floor(now) - stamp >= 6. Unpatched, no gap at all (as now).
- Ghidra (patched exe `/CS-Ghidra/Morrowind.exe`): the two caves 0x736d60 and 0x736d88 called from
  `ChooseCombatAction` 0x538f00: the address the clock byte is read from, and its writer (is it a seconds counter in the
  world controller, and does it stop in menus?). Where the per-actor stamp byte lives.

## 4. How often the combat target choice asks for the sneak roll (H; r50_stealth 6)
- `aiActorCombat` 0x559120 returns early when the actor is not in combat, cannot act, is paralyzed or is dead; else it
  calls `selectAttackableHostile` 0x549fb0 on **every** call, with no timer (and the AI runs every frame, r52_anim 4).
- 0x549fb0 goes through the hostiles keeping the nearest (the player's distance less the preferred combat distance),
  starting from 4000.0, and asks `isTargetAttackable` (sneak test on) only of one nearer than the best so far.
- The roll itself (`detectSneak` 0x570600) runs only for the player with Invisibility or Chameleon above 0
  (r48_crimes 8.1, r50_stealth 1.1). So: a fresh d100 per fighting actor per frame for the hidden player; a failed
  one hides the player for that frame only, and the odds over a second depend on the frame rate.
- App: `92_wg_combat.js` / `73_wg_scripts.js` `retarget`: roll `WgAI.sneakNoticed` once per step for the hidden
  player and skip it for that step on a failure.

## 5. Stunted Magicka and Extra Spell (H; r45_magic 8.3)
- Stunted Magicka (136, 0x464f20): sets the actor's flag (+0x10) bit 18 on a positive change and clears it on a
  negative one, **with no check for other sources**: a timed one ending on an Atronach ends the birthsign's too. The bit
  stops magicka returning on rest (r52_rest_level).
- Extra Spell (126, 0x464c90): an NPC only, never the player. It takes off the worn armor and clothing whose type is
  not 0, so the **helmet and the pants stay** (up to seven items come off), with the sound "item clothes down"; when the
  effect ends the NPC puts exactly those back. Weapons and lights are not touched. (OpenMW's "all but the pants" is
  wrong about the helmet.) No shipped spell has it.
- App: `93_wg_magic.js`: a plain per-actor stunted flag, set and cleared by any source's start and end.

## 6. Levitate refused while levitation is disabled; DisableTeleporting and friends
Mostly read already: r45_magic table rows 10 and 60-63, and r43_script 3 (opcodes 0x10ee/0x10ef, 0x1193/0x1194).
- **H** (r45_magic row 10, r43_script; MWSE `WorldController` names the bytes) Two world-controller bytes:
  +0xe0 teleporting disabled, +0xe1 levitation disabled. The Levitate handler 0x45f750 refuses when +0xe1 is set:
  message sLevitateDisabled and the spell goes to state 7 (failed). Mark, Recall and both Interventions check +0xe0
  and show sTeleportDisabled; they are player-only.
- **H** DisableLevitation (0x1194) also ends the player's running Levitate at once: removes Levitate sources from the
  player, zeroes the Levitate slot, clears the flying state and, when not flying or swimming otherwise, starts a fall
  (MWSE `setLevitationDisabled` says its steps are "copied from mwscript DisableLevitation"). It does this for the
  **player only**; an NPC that is already levitating keeps flying (r43_script: "player-wide").
- **H** (0x45f750) The refusal has **no target check**: while +0xe1 is set every actor's Levitate fails (state 7), and
  message 0x242 (sLevitateDisabled) shows whoever cast it. OpenMW differs: it also removes a running Levitate from any
  actor and stops an NPC's flight.
- **H** The world controller's constructor (0x40dc7a) starts both bytes at 0 (enabled).
- **L** Persistence: OpenMW resets both to enabled at a new game and keeps them in its own save (TELE, LEVT). For the
  unpatched game I found no statement either way; if the .ess does not carry them, a load re-enables both.
- App: `73_wg_scripts.js` (DisableLevitation, EnableLevitation, DisableTeleporting, EnableTeleporting set two Play
  flags) and `93_wg_magic.js` (Levitate on the player fails with sLevitateDisabled while set; Mark, Recall,
  Interventions with sTeleportDisabled). Travel services and doors are not affected by either flag.
- Ghidra, still open: `WorldController` save and load: are +0xe0
  and +0xe1 written to the .ess, and reset by new game (`resetStateOnLoadGame` 0x40e8a0)?

## 7. StopSound scope, GetAngle on an actor, MoveWorld Z (r32 "Open"; SayDone settled)
Already read in the unpatched exe; OPEN.md's "unread" is stale.
- **H** GetAngle 0x506dd2 and MoveWorld Z 0x506826: r34 (both exes compared) and r43_script 3: GetAngle reads the
  reference's stored rotation, so an actor gives its placed (or last SetAngle) angle, not its AI turning; MoveWorld
  adds speed **plus** the frame time on Z each frame, X and Y are speed x dt. The Code Patch's notes (fixes 143, 175)
  describe the same bugs. The app already does both (`73_wg_scripts.js` `getangle`, `moveworld`).
- **H** StopSound 0x505f6b, `0x48c0d0`: r37 read three lists; the third (one-shot and voice sounds) matches the
  reference alone, so every voice and one-shot on it stops. The Code Patch (fix 95) says the unpatched command
  "always mutes actor voices and torch noise". **L** for the torch: a carried torch's loop on an NPC would have to be in
  the reference-only list for that; r37 did not see it. The app stops the named loop and all one-shots (matches the
  H part).
- Ghidra (low value): in 0x48c0d0, which list a held light's loop sound is added to (the light's sound attach on an
  actor).

## 8. Torch and shield on the off hand (r29)
- **H** (0x540802 to 0x54082e) The Special slot plays Torch (18) when a light is equipped (+0x394), the spell stance is
  off (flag bit 14) and either no weapon is drawn (bit 13) or a weapon is readied (+0x388). Drawn bare fists: no Torch.
  Shield (144) for a block; else the upper body's group (r39_backlog S10).
- **H** 0x496f40 returns the equipped light, 0x496e60 the worn armor of a slot (8, the shield): so r29 2's order is
  right. Nothing in hand: the light, else the shield; a one-handed or thrown weapon drawn: the shield, else the light;
  spell stance, bow, crossbow or two-handed: neither.
- **M** OpenMW differs: one left-hand slot holds either the torch or the shield; NPCs swap to a torch at night or
  indoors in the dark. The game keeps both and shows one by the rule above, by day too.
- App: `viewcore/src/npc.rs` and `anim.rs` (what is drawn in the left hand and the Torch group on Special).

## 9. Play: locks set by plugins, load-door sounds, the compass (r50_ui)

### A reference's lock (H, loader `loadReference` 0x4de380, FLTV at 0x4e0509, KNAM at 0x4df673)
- The lock node: level +0x0, key +0x4, trap +0x8, flags +0xc (bit 0 = locked).
- FLTV above 0: locked at that level. FLTV 0 or less: not locked, the level kept as its size.
- KNAM: a key that resolves also sets the locked bit, whatever the level (skipped by one loader flag, M: loading a
  save, which carries the state itself).

### Activating (H, `Reference::activate` 0x4e9610)
- Nothing happens for a dead, dying or paralyzed activator. Activating anything ends Invisibility (r52_followups 4).
- Door, in this order:
  1. locked, a key is named, the activator has it: unlocked; the player sees "<key name> " + sKeyUsed. The key does
     nothing for an unlocked door.
  2. still locked: the sound "LockedDoor", no message, stop.
  3. trapped: if the key was just used the trap is removed with the sound "Disarm Trap" and the door goes on; else the
     trap fires on the activator, is removed, plays the sound **"Open Lock Fail"** (not "Disarm Trap Fail") and the door
     does **not** open this time.
  4. a load door: plays the door record's open sound (at the player), then moves the player (with companions) to the
     destination. **A non-player activator is moved too** (`cellChangeNonPlayerMobile`); OpenMW's "NPCs cannot use load
     doors" is not what this function does (whether the AI ever asks is unread).
  5. a swinging door: open sound when it starts opening from closed or turns back, close sound when it starts closing;
     the other sound is stopped first.
- A werewolf player opens doors; other things answer sWerewolfRefusal (containers and others: M, not read in full).

### Tooltip and compass (M, not read in the exe)
- Door tooltip: the name; a load door sTo and the destination; sLockLevel: N when locked, sUnlocked when a level
  remains; sTrapped. Containers the same without the destination.
- `Textures\compass.tga` turns with the heading inside the north-up 65 x 65 local map frame.
- App: `95_wg_play.js` `isLocked` (the REFR's lock from the load order too), `activate` (the order above), `goDoor`
  (the open sound), `tipFor`.

## 10. Play: mouse sensitivity, rebound keys, MenuStates, the HUD corner (r50_ui 1, 2, 5)
- **Rebound keys:** already H in r50_ui 5 (registry key, the packed DWORD, `Controls Version` 100). What is open is
  app work: reading the registry (Windows only) or a .reg export.
- **H** Mouse sensitivity: the world controller's +0xec (horizontal, registry "Horizontal Sensitivity") and +0xe8
  (vertical, registry "Mouse Sensitivity"). Both start at **0.002** (constructor 0x40dcbc; a horizontal 0 from the
  registry becomes 0.002, 0x428e68). The player controller (0x568910) takes the DirectInput counts as they are
  (0x406a50) and turns by **radians = counts x sensitivity**, with no frame time and no other factor on the mouse path
  (flip Y negates the vertical counts). The turn keys add counts of frame time x vertical sensitivity x 50000.
- **L** `[MenuStates]` numbers and the HUD block's corner value (0x5f57b0): no source covers them; OpenMW uses its
  own layouts. Keep bottom-left for the bars.
- App: `95_wg_play.js` mouse look (two rates, vertical from "Mouse Sensitivity"), key map (registry reader later).
- Ghidra, still open: the `[MenuStates]` reader (string 0x7b4314) for the 8 numbers.

## 11. Play: notification timers and activate tooltip rows (r50_ui 2-3)
- **H** Message boxes (`ui_messagePlayer` 0x5f90c0): a box lasts its text length x **fMessageTimePerChar** seconds
  (exe default 0.1), counting down by frame time (`MenuNotify_onTick` 0x5f9750), with **no minimum**. Three slots; a
  fourth message drops the oldest. A message asked for while the dialogue menu is on top (and the caller allows it)
  goes into the dialogue text instead.
- **H** The HUD's weapon or spell name shows for **4 seconds** (0x5f4cde, 0x5f51eb; tick 0x5f5602); the cell name for
  4 seconds when it changes (0x5f536b).
- **M** The target's health bar: fNPCHealthBarTime, fading over fNPCHealthBarFade (OpenMW HUD).
- **M** Tooltip rows by type (OpenMW, following the game's GMST labels): name with count; weapon: sType, the three
  attacks (sChop, sSlash, sThrust; sAttack for ranged), condition; armor: sArmorRating, sCondition, weight class; light:
  sDuration; lockpick, probe, repair: sQuality, sUses; apparatus: sQuality; potion and ingredient: effects; then
  sWeight and sValue; enchanted items their charge.
- App: `95_wg_play.js` `say` (now a fixed 2500 ms, one box), the HUD name timers, item tooltip lines in P2.

## 12. Play chargen leftovers (r50_play 3-4 "Unread")
- **H** Race list (`ui_buildRaceSexMenu`, loop near 0x60a156): playable races only (flag bit 0), sorted by name.
- **H** Birthsign list (0x5a8b10, sort 0x5a8a60): **every** birthsign, sorted by name without case; with none chosen
  yet, the first is taken.
- **M** Class pick list: playable classes by name (OpenMW `PickClassDialog`). Heads and hairs: body parts of the race
  and sex, type skin, playable, not first-person (OpenMW).
- **H** Recompute from the stat review (read 2026-12-22): a change of race (`ui_MenuRaceSex_onClickNext` 0x60b940), of
  class (`ui_MenuChooseClass_onNext` 0x5aee90, `ui_MenuCreateClass_onOK2` 0x5ba260) or of name (0x5f8260) with the
  review open closes it, runs `ui_MenuBirthSign_onOKWithStatReview` 0x5a9300 (the birthsign's OK, which calls
  `calcActorAutoSpells` 0x4d78f0) and opens the review again: the whole character is computed anew.
- **H** Custom class OK (`MenuCreateClass_onOK1` 0x5b9f50), after its validation: sNotifyMessage26 when the
  specialization label still reads sSpecialization (none chosen); sNotifyMessage10 when the name is empty. No
  description gets sUserDefinedClass.
- **H** The magicka multiplier (+0x2e4) is set when the actor is made: **fPCbaseMagickaMult** for the player (0x565c2a),
  **fNPCbaseMagickaMult** for an NPC (0x51f851); maximum magicka = multiplier x Intelligence
  (`calcDerivedStats` 0x527bc0). **M** Fortify Maximum Magicka adds 0.1 per point to the multiplier.
- **H** New game global reset: settled by r52_sky 2 (`resetStateOnLoadGame` 0x40e8a0 sets DaysPassed 1; then
  `resetAlteredData` re-reads the plugins' globals, M).
- The release fee is a dialogue result (out of scope here; see the dialogue work).
- App: `95_wg_play.js` chargen (P2): playable races by name, all birthsigns by name, playable classes by name, the
  custom class guards, magicka = Int x (fPCbaseMagickaMult + 0.1 x Fortify Maximum Magicka), and a full recompute
  after a review edit until Ghidra says otherwise.
- Ghidra, still open: the 0.1 per point of Fortify Maximum Magicka.

## 13. Sky (research only, brief)
Settled by `r52_sky.md` (H): the moon arc, phases and alpha (1); DaysPassed at a new game (2); wind and its jitter (3);
the thunder flash (4: it lights the sun and fog colors); the sounds (5); Transition Delta and Storm Threshold code
defaults (6); Cloud Speed (7); Snow and Blizzard (8, 9). OPEN.md's sky rows can point there. One row is left:

### Sun light direction (H; r23 3, r20, r39_backlog U2)
- The constants are (-400, 75, -100) (`sunTransitConstants` +0x18c, set at 0x43ac3c). `updateSun` 0x43ff80 makes x run
  from -400 at sunrise to +400 at sunrise-to-sunset's end (and back again over the night).
- The **light** (`sgSkyLight` +0xac, a directional light) gets a rotation whose first column is (x, 75, -100): it
  travels that way (the engine takes a directional light's first column), so it comes **from (-x, -75, 100)**: the
  east at sunrise, always 75 to the south and 100 up, about 53 degrees high at noon.
- The **disc** (`sgSunVis`) sits at (-x, -75, 400 - |x|).
- App: `25_sky.js` `sunLight` should be normalize(lx, -75, 100) (`lx` as in `sunDir`); today it is the disc's direction
  mirrored above the horizon. `sunDir` is right for the disc.

## For OPEN.md
Rows this note answers or finds already answered (Settled by column):
- r10 4 difficulty and paralyzed fist: r52_misc 1 (H: to health, no x2).
- r40 0 bound armor: r52_misc 2 (H). Fix 24 unit: r52_misc 3 (M). r50_stealth 6: r52_misc 4 (H: every frame).
- r45_magic 8.3 Stunted Magicka, Extra Spell: r52_misc 5 (H).
- Levitate and teleport switches: r45_magic rows 10, 60-63 and r43_script (H); r52_misc 6 for the rest (the NPC refusal H; saving the switches L, open).
- r32 Open: StopSound, GetAngle, MoveWorld Z: r34 and r37 (H; torch loops L), r52_misc 7.
- r29 off-hand rule: r29 2 and r39_backlog S10 (H; light/shield order M), r52_misc 8 (H).
- r50_ui locks, door sounds, compass: r52_misc 9 (locks and doors H; compass M). r50_ui 1, 2, 5: r52_misc 10 (keys H in r50_ui 5; sensitivity H;
  MenuStates and corner L, open). r50_ui 2-3: r52_misc 11 (timers H; rows M).
- r50_play 3-4: r52_misc 12 (lists, guards, multiplier H; review recompute L; global reset H in r52_sky 2).
- Sky: moon, Storm Threshold / Transition Delta, DaysPassed, rain wind jitter, thunder light, Snow, Blizzard, Cloud
  Speed: r52_sky (H). Sun light direction: r52_misc 13 (H).

## For your Ghidra

| Address | Name | What to confirm | Section |
|---|---|---|---|
| 0x736d60, 0x736d88 (patched exe) | fix 24 caves in `ChooseCombatAction` 0x538f00 | The clock byte's source and writer (a seconds counter? stops in menus?); where the stamp lives | 3 |
| 0x40e8a0, world controller save/load | `resetStateOnLoadGame` | Are +0xe0 / +0xe1 reset at a new game and written to the .ess | 6 |
| 0x48c0d0 | StopSound's remover | Which list a carried light's loop sound is in (L, low value) | 7 |
| string 0x7b4314 | `[MenuStates]` reader | The 8 numbers | 10 |
| 0x5f57b0 | HUD bars block | The corner anchor value | 10 |
| 0x5a9300 and the race/class OK from the review | stat review edits | Whether race or class edits call `calcActorAutoSpells` 0x4d78f0 | 12 |

## 14. A swinging door's turn (H, `updateDoorMovement` 0x4e7210, `Reference::activate` 0x4e9610)
- Called from `executeReferenceScripts` 0x48ac30; it does nothing in menu mode.
- Activation flags: 0x100 opening, 0x200 closing. Opening turns the z angle toward the placed angle + 90 degrees,
  closing back to the placed angle, both at 90 degrees a second (frame time x pi/2), and each stops within 0.01 rad.
- Activated: closing, or at rest at the placed angle, starts opening with the open sound; opening, or at rest open,
  starts closing with the close sound. The other sound is stopped first.
- Flags 0x400 and 0x800 hold the turn for a frame and put 0x100 or 0x200 back; what sets them (likely a collision
  with an actor) is not read.
