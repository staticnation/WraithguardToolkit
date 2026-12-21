# r52_misc: the game-side rows of OPEN.md that no other note covers (2026-12-21)

Not a Ghidra pass: a reading of OpenMW (current master), MWSE (current master: its C++ and docs,
which name Morrowind.exe addresses) and UESP, set against the earlier rN notes. Every finding below is something for
Static to confirm in `/MW/Morrowind.Original.exe`. Rows that a later r52 note already settles are listed in one line.
Facts in my own words; no code copied. GMSTs by name.

Confidence: **H** two independent sources agree on the exact behavior and MWSE ties it to a Morrowind.exe address, or
an earlier rN note read it in the exe; **M** one good source (OpenMW code, MWSE code or UESP) states it; **L**
inferred. "OpenMW differs" marks where OpenMW knowingly departs from vanilla. App files are in `viewer-shell/ui/src`.

## 1. Difficulty scaling and the paralyzed target's fist (r10 4; TODO "Scripts in the scene")

The critical strike part is settled (r39_settle 7). The two open parts:

### 1a. Difficulty
- **M-H** The difficulty lives in the world controller at +0x9C as a float from -1 to 1 (MWSE `WorldController`,
  its docs: "A number in the range [-1, 1]", the Options slider). It is applied inside `applyHealthDamage` 0x557cf0
  (MWSE: `TES3_MobileActor_applyHealthDamage`), whose arguments are (damage, isPlayerAttack, scaleWithDifficulty,
  doNotChangeHealth). r10 3 already saw fDifficultyMult read there (not verified).
- **M** Formula (OpenMW `difficultyscaling.cpp` and its Lua `adjustDamageForDifficulty`, both the same): with d the
  difficulty (-1..1) and k = fDifficultyMult (5, the exe's own default; the load order's value wins):
  - the player is hit: d > 0 gives x (1 + k x d); d <= 0 gives x (1 + d / k);
  - the player strikes: d > 0 gives x (1 - d / k); d <= 0 gives x (1 - k x d);
  - neither or both is the player: unchanged.
  So at +100 the player takes 6x and deals 0.8x; at -100 the player takes 0.8x and deals 6x. A UESP talk page measured
  "6x harder" at 100, which fits.
- **M** It scales **health damage only**. OpenMW applies it after armor (armor, then difficulty), and in the exe the
  armor step is in `applyPhysicalHit` 0x5568f0 before its call to 0x557cf0 (MWSE hook site 0x556ae0), so after armor
  there too. Fatigue from fists (`applyFatigueDamage` 0x5581b0, MWSE hook at 0x5576d4) takes no difficulty in either.
  The UESP talk page's "before armor" is a player's reading, not the code.
- **M** Which callers ask for scaling: MWSE wraps every caller of 0x557cf0 (script damage 0x50b72c/0x50b7ab/
  0x50d138/0x50d1b4, suffocation 0x524884/0x5299cb, falling 0x52978f, elemental shield 0x555789, attack 0x556ae0,
  magic 0x55782c) and forwards the caller's flags, so each call site passes its own. OpenMW scales melee and ranged
  blows and elemental shield damage (attacker and victim swapped), not spells or falls. Which of the exe's sites pass
  scaleWithDifficulty = 1 is not stated anywhere I could find.
- App: `92_wg_combat.js` `damage` (and the header's "Not modeled"): multiply the health part by the factor above when
  the striker or the victim is the player, after armor; Play needs a difficulty value (the INI or Options, -100..100,
  divided by 100). The Preview's NPC-on-NPC fights are unaffected.

### 1b. A fist on a paralyzed target
- **M** UESP (Hand-to-hand): fists hurt only fatigue on a standing opponent; on one knocked out by fatigue loss, or
  **paralyzed**, they hurt health. OpenMW agrees (`getHandToHandDamage`: health when the victim is paralyzed or knocked
  down; a werewolf always to health), then x fHandtoHandHealthPer.
- **L** Whether the x fCombatKODamageMult (2) also applies is the real question, and the notes disagree on one byte.
  r39_backlog S12 (H) reads the two tests in 0x556f40 as the body state byte **+0xdd** being 0xe (knocked down) or 0xf
  (knocked out). r45_magic row 45 says the Paralyze handler 0x461350 puts the actor in "its paralysis state" by writing
  **+0xdc** = 0xe on land, 0xf in water. +0xdc is the AI mode byte elsewhere (combat is 3, r39_settle). If the handler
  really writes +0xdc, a paralyzed actor is not "down" for 0x5275d0/0x5275f0: the fist goes to health by some other
  test (if at all) and the x2 does not apply (OpenMW's rule: x2 only when knocked down). If it writes +0xdd, a paralyzed
  actor is down in every test: x2, fist to health, no evasion, the DeathKnockDown group (r10 3's "knocked
  down/paralyzed" and the app's current rule).
  One hint for +0xdc: the hit roll (r10 3) tests the paralysis counter +0x348 **beside** `CanActorAct` 0x527580, which
  already covers states 0xe and 0xf; that extra test would be needless if paralysis set the body state.
- App: `92_wg_combat.js` `damage`: today the x2 fires on paralysis (slot 22) but the fist stays on fatigue unless the
  target is down or out. One of the two is wrong whichever way the byte goes: with +0xdd both apply; with +0xdc the fist
  goes to health (UESP, OpenMW) and the x2 should be dropped for paralysis.
- Ghidra: the Paralyze handler 0x461350 (not a Ghidra function; r45 read it as assembly): which byte it writes, +0xdc
  or +0xdd. Then in `combatWeaponStrike` 0x556f40, the branch before the fatigue call at 0x5576d4: which test sends a
  fist to health (0x5275d0 / 0x5275f0 only, or the paralysis counter +0x348, or `CanActorAct` 0x527580).

## 2. Bound armor's rating (r40 0; TODO Arena)
- **M** Bound armor items are ordinary ARMO records with weight 0 (their ids are the sMagicBound<X>ID GMSTs, r45_magic
  table rows 127-131). A weightless piece counts its **base armor rating with no skill scaling**: OpenMW
  `getSkillAdjustedArmorRating` returns the record's rating as is when the weight is 0, else rating x skill /
  iBaseArmorSkill. A UESP talk post ("the fixed armor rating is a by-product of weightlessness") and the "Useful Bound
  Armor" mod's readme ("your effective armor skill is 30", that is iBaseArmorSkill) say the same of vanilla.
- **M** Condition still scales it (OpenMW multiplies by the item's normalized health when it has one; r10 3 reads
  baseAR x condition/max in the exe), and a fresh bound piece is at full condition. The slot share is the usual one
  (cuirass 0.3, the others 0.1, gauntlets 0.05).
- **L** Weight 0 falls in the Light class by the weight test (0 <= base x fLightMaxMod), so its equip sounds are the
  light ones and, if the exe has no weight-0 branch, it would scale with Light Armor. The two sources above say it does
  not scale; the exe branch is what to confirm.
- App: `92_wg_combat.js` `armorRating` and `boundPick`: when a Bound Cuirass/Helm/Boots/Shield/Gloves effect is on,
  replace that slot's piece (or the Unarmored term) with the bound record's rating at full condition, unscaled.
- Ghidra: `Armor::calculateArmorRating` 0x4a1120 (MWSE name; actor version) and `calculateArmorRatingForNPC`
  0x4a0fd0: is there a weight-0 test that skips the skill / iBaseArmorSkill factor? `Armor::getWeightClass` 0x4a0f30:
  what it returns for weight 0.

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

## 4. How often the combat target choice asks for the sneak roll (r50_stealth 6)
Answered by putting three earlier reads together; nothing new needed but a check of the cadence.
- **M** The combat loop (`aiCombat` tick 0x559120) calls `selectAttackableHostile` 0x549fb0 **every frame** while the
  actor fights (r39_backlog line on 0x549fb0; r52_anim 4: the AI decision runs for every simulated actor every frame,
  with no tick rate). 0x549fb0 asks `isTargetAttackable` 0x5588f0 for each enemy in its list with the sneak test on
  (r50_stealth 2).
- **H** (r48_crimes 8.1, r50_stealth 1.1) Inside, the roll `detectSneak` 0x570600 runs only when the enemy is the
  player **and** has Invisibility (slot 0x17) or Chameleon (slot 0xb) above 0. Any other enemy, or a plain sneaking
  player, is never rolled for here.
- So: one roll per fighting actor per frame for the hidden player, a fresh d100 each time. A roll that fails makes the
  player unattackable for that frame only; with Chameleon 50 or so the actor keeps finding the player within a few frames.
  This is why a frame-rate-independent model is impossible: the game's odds of losing the player over a second depend
  on the frame rate.
- **M** OpenMW does the same in kind: `canFight` (aicombataction.cpp) rolls `awarenessCheck` without its cache for a
  magically hidden target on every combat update.
- App: `92_wg_combat.js` target choice: for the player target with Invisibility or Chameleon above 0, roll
  `WgAI.sneakNoticed` once per step (the Preview's step stands in for the frame), and on a fail skip the player for that
  step only.
- Ghidra: in 0x559120, the call to 0x549fb0: unconditional each tick, or behind a timer or the 3 s pulse? And the
  argument 0x549fb0 passes to 0x5588f0 (r50_stealth says on).

## 5. Stunted Magicka and Extra Spell (r45_magic 8.3)
The other handlers of that row are in r52_magic.

### Stunted Magicka (136, handler 0x464f20)
- **M-H** The effect sets the actor's flag word (+0x10) bit 18 (0x40000; MWSE `MobileActorFlag::StuntedMagicka`) for
  its run and clears it at the end. MWSE replaces the handler (it writes its own address into the effect table
  0x7884b0 + 136 x 4, which holds 0x464f20) because the original **clears the bit at the end even when another Stunted
  Magicka is still running** (MWSE's patch comment: "losing Stunted Magicka doesn't remove the flag permanently"). So in
  the unpatched game a timed Stunted Magicka cast on an Atronach-sign player ends the birthsign's stunt until reload.
- **M** What the bit does: it stops magicka coming back from **rest and sleep** only (UESP: "prevents the subject from
  regenerating magicka while sleeping"; Restore Magicka and Spell Absorption still work). r52_dialogue 7.3 read the
  same test in the jail code (the others' magicka back "not if Stunted"). MWSE's replacement handler passes the
  non-resistable slot to the updater; whether the original does is part of the check below.
- **M** OpenMW differs: it reads the effect's magnitude, not a flag, and when the stunt runs out partway through a rest
  it gives back magicka for the hours after it ends; the unpatched game tests the bit once.
- App: `93_wg_magic.js`: keep a per-actor stunted flag that the effect's start sets and its end clears (unconditionally,
  to match the unpatched game); the rest code (other note) reads it.
- Ghidra: 0x464f20: confirm bit 18 of +0x10 is set at start and cleared at end with no check for other Stunted sources.

### Extra Spell (126, handler 0x464c90)
- **M** OpenMW's reading of vanilla: on an NPC with an inventory (not the player) it **unequips everything** except the
  weapon, the ammunition and the pants; a shield (armor in the left hand) is unequipped, a torch is kept. When the effect
  ends (magnitude back to 0) the NPC re-equips its best gear (auto-equip). On the player: nothing. The effect is unused
  in the shipped data.
- **M** MWSE wraps 0x464c90 in its "require mobile" guard (the original crashes on a target with no mobile, as for the
  summons and bound items).
- App: `93_wg_magic.js`: low value (no shipped spell has it); if done, strip the NPC's worn kit except the weapon and
  pants at start, and re-run the auto-equip at end.
- Ghidra: 0x464c90 (about 1 KB): which slots it unequips and whether the player is excluded; what runs at the end.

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
- **M** Whether the refusal also hits an NPC that casts Levitate: the handler test r45_magic read has no target check,
  so an NPC's new Levitate would fail too (without the message, which is only shown for the player in OpenMW).
  OpenMW differs here: it removes any actor's Levitate on its next update while disabled, and stops NPC flight.
- **L** Persistence: OpenMW resets both to enabled at a new game and keeps them in its own save (TELE, LEVT). For the
  unpatched game I found no statement either way; if the .ess does not carry them, a load re-enables both.
- App: `73_wg_scripts.js` (DisableLevitation, EnableLevitation, DisableTeleporting, EnableTeleporting set two Play
  flags) and `93_wg_magic.js` (Levitate on the player fails with sLevitateDisabled while set; Mark, Recall,
  Interventions with sTeleportDisabled). Travel services and doors are not affected by either flag.
- Ghidra: 0x45f750: does the +0xe1 test check the target is the player? `WorldController` save and load: are +0xe0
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

## 8. Torch and shield on the off hand (r29; TODO "Ghidra notes still to act on")
Mostly read: r29 2 and r39_backlog S10.
- **H** (r39_backlog S10) The Special slot plays Torch (group 18) when a light is equipped (actor +0x394), spell stance
  is off (flag bit 14) and either no weapon is drawn (bit 13) or +0x388 is set; it plays Shield (144) for a block. Else
  it copies the upper body's group.
- **H** (r29 2, `0x52d5b0`) The carried item shown in the left hand: none with spell stance, a bow, crossbow or
  two-handed weapon drawn; with nothing drawn, the light first and else the shield; with a one-handed or thrown weapon
  drawn, the shield first and else the light. **M** for that order (the two finders 0x496f40 light, 0x496e60 shield
  are named by inference).
- **M** OpenMW differs: one left-hand slot holds either the torch or the shield; NPCs swap to a torch at night or
  indoors in the dark. The game keeps both and shows one by the rule above, by day too.
- App: `viewcore/src/npc.rs` and `anim.rs` (what is drawn in the left hand and the Torch group on Special).
- Ghidra: 0x496f40 and 0x496e60: confirm which returns the equipped light and which the shield (the 8 passed to
  0x496e60); and what +0x388 is in the Torch test at 0x54082e.

## 9. Play: locks set by plugins, load-door sounds, the compass (r50_ui; TODO Play mode)
- **M-H** A reference's lock is an attachment (MWSE `LockAttachmentNode`, 0x10 bytes: lock level +0x0, key +0x4,
  trap spell +0x8, a separate **locked** byte +0xc; the repo's names: `GUESS_GetReferenceLockAttachment` 0x4e5220,
  `GUESS_GetOrCreateReferenceLockAttachment` 0x4e7df0). From a plugin's REFR, OpenMW counts the reference as locked
  when it has a lock level above 0 **or names a key** (KNAM), even at level 0 (its loader's rule for content files; a
  save carries the flag itself).
- **M** Activating a locked door or container (OpenMW `Door::activate`, the same for containers):
  - the actor carries the key: message "<key name> " + sKeyUsed (player only), the lock is cleared and any trap is
    disarmed with the sound "Disarm Trap"; it then opens;
  - otherwise it stays shut and the sound "LockedDoor" plays (no message);
  - an unlocked trapped one fires its trap (sound "Disarm Trap Fail");
  - a load door plays the door record's **open sound** (SNAM) as the player goes through; a swinging door plays open
    or close, offset by how far it has turned (90 degrees a second). NPCs cannot use load doors ("like the vanilla
    game", OpenMW's comment).
- **M** Tooltip for a door: the name; for a load door sTo and the destination's name; sLockLevel: N when locked, or
  sUnlocked when a level remains but it is open; sTrapped when trapped. Containers the same, without the destination.
- **M** The compass: `Textures\compass.tga` turns with the player's heading in the 65 x 65 local map frame, which
  itself stays north-up (OpenMW HUD `setPlayerDir` turns only the arrow; r50_ui 2 read the image's pivot).
- App: `95_wg_play.js` `isLocked` (read the REFR's lock level and key from the load order, not only scripts' locks),
  `activate` (key check, sKeyUsed, LockedDoor, the trap), `goDoor` (play the door's open sound), `tipFor` (sLockLevel,
  sUnlocked, sTrapped lines).
- Ghidra: `Reference_activate` 0x4e9610 (MWSE) for a door: the key test, the message, the two sounds; and the REFR
  loader: does a key with no level set the locked byte +0xc?

## 10. Play: mouse sensitivity, rebound keys, MenuStates, the HUD corner (r50_ui 1, 2, 5)
- **Rebound keys:** already H in r50_ui 5 (registry key, the packed DWORD, `Controls Version` 100). What is open is
  app work: reading the registry (Windows only) or a .reg export.
- **M** Mouse sensitivity: two floats in the world controller, +0xe8 `Mouse Sensitivity` (the **vertical** one) and
  +0xec `Horizontal Sensitivity` (MWSE `WorldController.mouseSensitivity` / `horzSensitivity`; Lua `mouseSensitivityY`
  / `mouseSensitivityX`, "Vertical sensitivity" and "Horizontal sensitivity" in the Options menu). So the registry's
  "Mouse Sensitivity" is the vertical rate, not an overall scale.
- **L** Units: a sensitivity site (mouse-sensitivity.com) models Morrowind's turn as 180 / (pi x 256) degrees per count
  at a sensitivity of 1, which reads as radians = counts x sensitivity / 256. Not confirmed; no default found.
- **L** `[MenuStates]` numbers and the HUD block's corner value (0x5f57b0): no source covers them; OpenMW uses its
  own layouts. Keep bottom-left for the bars.
- App: `95_wg_play.js` mouse look (two rates, vertical from "Mouse Sensitivity"), key map (registry reader later).
- Ghidra: `GUESS_GetMouseDelta` 0x406a50 and the player controller 0x568910: how the DirectInput dx, dy are scaled by
  +0xec and +0xe8 (any 1/256 or frame-time factor); `writeRegistrySettings` 0x4293a0 and its reader: the defaults
  written when the registry has none; the `[MenuStates]` reader (string 0x7b4314) for the 8 numbers.

## 11. Play: notification timers and activate tooltip rows (r50_ui 2-3)
- **M** Message boxes (MenuNotify1, 2, 3: three slots, so at most three at once): each stays for its text length x
  **fMessageTimePerChar** (exe default 0.1, `gmst_names.txt`) seconds (OpenMW `MessageBoxManager`, which also drops
  the oldest past three). MWSE shows the time is a property `MenuNotify_timestamp` on the box made by
  `showMessageBox` 0x5f90c0 (its `duration` option overwrites it). **L** whether vanilla has a minimum.
- **L** The weapon or spell name and the cell name on the HUD (`MenuMulti_weapon_magic_timer`, `MenuMulti_map_timer`):
  OpenMW shows both for **5 seconds**; no source says the game's figure.
- **M** The target's health bar: shown for fNPCHealthBarTime, fading over fNPCHealthBarFade (OpenMW HUD).
- **M** Tooltip rows by type (OpenMW, which follows the game's GMST labels): name with count; weapon: sType, the three
  attacks (sChop, sSlash, sThrust; or sAttack for ranged), condition; armor: sArmorRating, sCondition, the weight
  class (sLight, sMedium, sHeavy); light: sDuration; lockpick, probe, repair: sQuality, sUses; apparatus: sQuality;
  potion and ingredient: their effects; then sWeight and sValue on every item; enchanted items their charge. Doors and
  containers as in section 9.
- App: `95_wg_play.js` `say` (now a fixed 2500 ms: use length x fMessageTimePerChar, three slots), the HUD name timers
  (5 s until read), the tooltip lines for items in P2.
- Ghidra: `showMessageBox` 0x5f90c0: what it writes into `MenuNotify_timestamp` (length x fMessageTimePerChar, any
  floor); `UIId_MenuMulti_weapon_magic_timer` 0x5f2cb0 and `map_timer` 0x5f2cd0: their users, for the seconds.

## 12. Play chargen leftovers (r50_play 3-4 "Unread")
- **M** Race list: only races with the **Playable** flag (RADT flags bit 0), sorted by **name** (OpenMW `RaceDialog`).
  Heads and hairs offered: body parts of that race and sex, of type skin, not flagged not-playable, not first-person.
  **L** that vanilla sorts too rather than keeping record order: the stock races are alphabetical either way.
- **M** Birthsign list: **every** birthsign (there is no playable flag), sorted by name (OpenMW `BirthDialog`). Class
  pick list: classes with the playable flag, sorted by name (OpenMW `PickClassDialog`), which supports r50_play's M
  reading of the flag.
- **L** Recompute from the stat review: OpenMW rebuilds the whole character whenever race, class or birthsign changes
  (`setPlayerRace`, `setPlayerClass`, `setPlayerBirthsign` mark the player for a rebuild). The game's path is known only
  for the birthsign (`ui_MenuBirthSign_onOKWithStatReview` 0x5a9300 recomputes). A changed race or class reached from
  the review might keep the old numbers until the birthsign is confirmed again.
- **M** Custom class guards: `sNotifyMessage10` is the empty-name message (OpenMW shows it for an empty name in the
  spellmaker and enchanting; the class menu's guard is likely the same, OpenMW's class OK just refuses an empty name
  silently). **L** `sNotifyMessage26`: no source; perhaps a skill that is both major and minor, or no specialization.
- **M** Magicka multiplier base: the mobile's `magickaMultiplier` statistic (+0x2e4, MWSE). Its base is
  **fPCbaseMagickaMult** for the player and **fNPCbaseMagickaMult** for others (exe defaults 1 and 2,
  `gmst_names.txt`); the current value is base + 0.1 x Fortify Maximum Magicka (OpenMW `CreatureStats`; matches the
  shipped abilities: magnitude 5 is "0.5x Intelligence", 20 is "2x"). Maximum magicka = Intelligence x current.
- **H** New game global reset: settled by r52_sky 2 (`resetStateOnLoadGame` 0x40e8a0 sets DaysPassed 1; then
  `resetAlteredData` re-reads the plugins' globals, M).
- The release fee is a dialogue result (out of scope here; see the dialogue work).
- App: `95_wg_play.js` chargen (P2): playable races by name, all birthsigns by name, playable classes by name, the
  custom class name guard, magicka = Int x (fPCbaseMagickaMult + 0.1 x Fortify Maximum Magicka), and a full recompute
  after a review edit until Ghidra says otherwise.
- Ghidra: the race list loop of the MenuRaceSex builder (the scroll pane filled before 0x60ad51) and of the birthsign
  builder 0x5a8b10 (filter and sort); the race and class OK handlers when opened from the review (do they call
  `calcActorAutoSpells` 0x4d78f0?); `ui_MenuCreateClass_onOK1` 0x5b9f50: what triggers sNotifyMessage26 and 10;
  `calcDerivedStats` 0x527bc0: where the multiplier's base is set and the 0.1 per point.

## 13. Sky (research only, brief)
Settled by `r52_sky.md` (H): the moon arc, phases and alpha (1); DaysPassed at a new game (2); wind and its jitter (3);
the thunder flash (4: it lights the sun and fog colors); the sounds (5); Transition Delta and Storm Threshold code
defaults (6); Cloud Speed (7); Snow and Blizzard (8, 9). OPEN.md's sky rows can point there. One row is left:

### Sun light direction (r23 3; r20; r39_backlog U2)
- **M-H** The sun's light comes from a different place than the disc. MWSE names weather controller +0xac
  `sgSkyLight`, an **NiDirectionalLight**, and r20 read that +0xac is the node set from (x, 75, -100) in
  `updateSun` 0x43ff80 (MWSE `TES3_WeatherController_updateSun`), while `*this` (+0x0, `sgSunVis`, the disc) gets the
  tent (-x, -75, 400 - |x|). So r20 and r43_sky had the two labels swapped: the tent is the **disc**, (x, 75, -100) is
  the **light**.
- **M** OpenMW agrees and calls it "a hardcoded constant from Morrowind": the light's direction is
  (-400 x orbit, 75, -100), orbit going 1 to -1 from sunrise to night start (mirrored at night), so the light comes
  **from** (400 x orbit, -75, 100): from the east at sunrise, always 75 to the south and 100 up. At noon its elevation is
  atan(100 / 75), about 53 degrees, never overhead; at sunrise and sunset about 14 degrees. OpenMW's "match sunlight to
  sun" setting (off by default) is its knowing departure ("the sun is not always synchronized with the sunlight").
- App: `25_sky.js` `sunDir` / `sunLight`: light from normalize(x, -75, 100) with x = 400 at sunrise to -400 at the
  end of the day; keep the tent for the disc and glare.
- Ghidra: 0x43ff80: confirm the node at +0xac is the directional light and which column of its rotation (r23: indices
  1, 4, 7) Gamebryo takes as the light's direction, and the sign (travels along (x, 75, -100), or comes from it).

## For OPEN.md
Rows this note answers or finds already answered (Settled by column):
- r10 4 difficulty and paralyzed fist: r52_misc 1 (difficulty M-H; paralyzed fist to health M, the x2 L: one byte to read).
- r40 0 bound armor: r52_misc 2 (M). Fix 24 unit: r52_misc 3 (M). r50_stealth 6: r52_misc 4 (M, from H parts).
- r45_magic 8.3 Stunted Magicka, Extra Spell: r52_misc 5 (M-H / M).
- Levitate and teleport switches: r45_magic rows 10, 60-63 and r43_script (H); r52_misc 6 for the rest (M/L).
- r32 Open: StopSound, GetAngle, MoveWorld Z: r34 and r37 (H; torch loops L), r52_misc 7.
- r29 off-hand rule: r29 2 and r39_backlog S10 (H; light/shield order M), r52_misc 8.
- r50_ui locks, door sounds, compass: r52_misc 9 (M). r50_ui 1, 2, 5: r52_misc 10 (keys H in r50_ui 5; sensitivity M/L;
  MenuStates and corner L, open). r50_ui 2-3: r52_misc 11 (M/L).
- r50_play 3-4: r52_misc 12 (M/L; global reset H in r52_sky 2).
- Sky: moon, Storm Threshold / Transition Delta, DaysPassed, rain wind jitter, thunder light, Snow, Blizzard, Cloud
  Speed: r52_sky (H). Sun light direction: r52_misc 13 (M-H).

## For your Ghidra

| Address | Name | What to confirm | Section |
|---|---|---|---|
| 0x557cf0 | `applyHealthDamage` (MWSE) | The difficulty factor: d from world controller +0x9c (-1..1), fDifficultyMult, the four branches (player hit or striking, d above or below 0); that it runs after armor | 1a |
| 0x556ae0, 0x55782c, 0x52978f, 0x50b72c | callers of 0x557cf0 (attack, magic, fall, script) | Which pass scaleWithDifficulty = 1 | 1a |
| 0x461350 | Paralyze handler | Writes +0xdc or +0xdd (0xe land, 0xf water): decides whether paralyzed counts as knocked down | 1b |
| 0x556f40, before 0x5576d4 | `combatWeaponStrike` | What sends a fist to health: 0x5275d0 / 0x5275f0, the paralysis counter +0x348, or 0x527580 | 1b |
| 0x4a1120, 0x4a0fd0 | `Armor::calculateArmorRating`, `calculateArmorRatingForNPC` (MWSE) | A weight-0 branch that skips skill / iBaseArmorSkill | 2 |
| 0x4a0f30 | `Armor::getWeightClass` (MWSE) | What weight 0 returns | 2 |
| 0x736d60, 0x736d88 (patched exe) | fix 24 caves in `ChooseCombatAction` 0x538f00 | The clock byte's source and writer (a seconds counter? stops in menus?); where the stamp lives | 3 |
| 0x559120 to 0x549fb0 | combat tick, `selectAttackableHostile` | Called every tick or behind a timer; the sneak-test argument to 0x5588f0 | 4 |
| 0x464f20 | Stunted Magicka handler | Sets flag +0x10 bit 18 at start, clears it at end with no check for other sources; resist slot passed | 5 |
| 0x464c90 | Extra Spell handler | Slots unequipped, player excluded, what runs at the end | 5 |
| 0x45f750 | Levitate handler | Does the +0xe1 refusal test that the target is the player | 6 |
| 0x40e8a0, world controller save/load | `resetStateOnLoadGame` | Are +0xe0 / +0xe1 reset at a new game and written to the .ess | 6 |
| 0x48c0d0 | StopSound's remover | Which list a carried light's loop sound is in (L, low value) | 7 |
| 0x496f40, 0x496e60, 0x54082e | light and shield finders; Torch test | Which finder returns which item; what +0x388 is | 8 |
| 0x4e9610 | `Reference_activate` (MWSE) | Door: key test, sKeyUsed, LockedDoor and open sounds, trap | 9 |
| REFR loader, lock attachment +0xc | (via 0x4e7df0) | Does a key with level 0 set the locked byte | 9 |
| 0x406a50, 0x568910 | `GUESS_GetMouseDelta`, player controller | Scale of dx, dy by +0xec (horizontal) and +0xe8 (vertical); any 1/256 or dt factor | 10 |
| 0x4293a0 and its reader | `writeRegistrySettings` | Sensitivity defaults when the registry is empty | 10 |
| string 0x7b4314 | `[MenuStates]` reader | The 8 numbers | 10 |
| 0x5f57b0 | HUD bars block | The corner anchor value | 10 |
| 0x5f90c0 | `showMessageBox` (MWSE) | `MenuNotify_timestamp` = length x fMessageTimePerChar; any minimum | 11 |
| 0x5f2cb0, 0x5f2cd0 | `UIId_MenuMulti_weapon_magic_timer`, `map_timer` | Users of the two ids: the seconds shown | 11 |
| before 0x60ad51; 0x5a8b10 | MenuRaceSex list fill; birthsign builder | Filter (playable) and sort (name or record order) | 12 |
| 0x5a9300 and the race/class OK from the review | stat review edits | Whether race or class edits call `calcActorAutoSpells` 0x4d78f0 | 12 |
| 0x5b9f50 | `ui_MenuCreateClass_onOK1` | What triggers sNotifyMessage26 and sNotifyMessage10 | 12 |
| 0x527bc0 | `calcDerivedStats` / capacity | Magicka multiplier (+0x2e4) base from fPC/fNPCbaseMagickaMult; 0.1 per Fortify Maximum Magicka point | 12 |
| 0x43ff80 | `WeatherController::updateSun` (MWSE) | +0xac (`sgSkyLight`, NiDirectionalLight) gets (x, 75, -100); which rotation column is the direction, and its sign | 13 |
