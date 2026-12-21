# R47 review: the Ghidra findings checked against MWSE's IDA names and source (2026-12-21)

Static's rule: MWSE's names and types take priority, because they map to MWSE's understanding. This note re-checks the
r30 to r46 findings that name a function, a struct offset, a field, a flag or a value against three things: the
`/MW/Morrowind.Original.exe` and `/MW/TES Construction Set.original.exe` programs (MWSE's IDA import: names and typed
signatures, no behavior), MWSE's source (read for facts only: field offsets, enum values, patch addresses) and, where
the two disagree with a note, the bytes in `/Morrowind.Original.exe` (read only; nothing in Ghidra was changed).
The files are `r47_review.tsv` (one row per checked address: note, address, our name at the time, IDA name, IDA
signature, verdict, confidence) and this note. The rows here are the findings the app relies on first (combat, AI,
scripts, cells and the disabled flag); the rest follow in later pieces.

Verdicts: CONFIRMED (IDA and MWSE agree), REFINED (they agree and add a real type, field name or a better function
name), CONTRADICTED (they disagree; I re-read the code and say who is right), NO DATA (the export does not cover it).
Most IDA entries are names and signatures only, so a name match confirms what a function is, not what it computes.
"Our name at the time" is the last row for the address in `names.tsv` and the pass files, not the live Ghidra name:
another agent is renaming functions while this runs.

Counts so far: 79 CONFIRMED, 17 REFINED, 23 CONTRADICTED, 5 NO DATA (124 rows).

Two facts about the sources. The /MW programs carry the Code Patch's cave labels at 0x736200 and 0x745900 on zero
bytes, so those names describe a code patch build's layout and cannot be checked against our /Morrowind.exe bytes
directly. And the IDA signature for 0x4a6b70 says Lockpick where our name says Probe; the IDA entry looks copied, ours
stands.

## Summary

| Note | Address | Verdict | Confidence | Finding |
|---|---|---|---|---|
| r40_combat | 0x50f7b0 | CONFIRMED | H | The 24 effect slots start at actor +0x2f0, 4 bytes each, indexed by MWSE's effect-attribute enum (1 Sanctuary, 2 Resist Magicka, 3-5 Fire/Frost/Shock, 6-10 the rest of the Resists, 11 Chameleon, 12 Resist Normal Weapons, 22 Paralyze, 23 Invisibility, 24-27 Fight/Flee/Hello/Alarm). Every slot number in r40 1.1 and r42 matches. |
| r40_combat | 0x50f7c0 | CONFIRMED | H | Raw dword store at the same slot. |
| r40_combat | 0x519110 | CONTRADICTED | H | r40 1.2 calls the resist slots a float accumulator. The Resist handlers (checked 0x462f20) pass the integer type tag, and the integer branch adds the float delta truncated toward zero. MWSE and the IDA getter type the slots as int. So each Resist or Weakness contribution is truncated before it is added, and removal subtracts the same stored value. |
| r40_combat | 0x517e40 | CONFIRMED | H | Name matches the roll in r40 1.4 (name only; the formula is not in the export). |
| r40_combat | 0x518460 | CONFIRMED | H | Per-effect updater, as r40 1.1 reads it. |
| r40_combat | 0x519850 | CONFIRMED | H | Stat change helper (r40 1.6). |
| r40_combat | 0x5568f0 | CONFIRMED | H | Weapon hit path. MWSE's own damage code scales by (100 - slot 12) / 100 with a floor at 0, the same as r40 1.5. |
| r40_combat | 0x538f00 | CONFIRMED | H | CombatSession fields match r40/r42: +0x1c item, +0x20 spell, +0x28 next action, +0x2c spell score, +0x30 potion score, +0x40/+0x44 cast cadence timer and threshold, +0x48/+0x49/+0x4a has-potions/spells/enchanted flags. MWSE's documented action values 1-10 are exactly r42's list. r40's "+0x3c spell list" is the deque that starts at +0x34. |
| r40_combat | 0x537d40 | CONFIRMED | H | FindSpellWithEffect. |
| r40_combat | 0x537e50 | CONFIRMED | H | Counter table lookup. |
| r40_combat | 0x538140 | CONTRADICTED | M-H | r40 2.3 says the active-effect node byte +0x10 marks visible damage over time (from effect-table bit 0x20). MWSE types that byte isHarmful and its own load patch fills it from the effect's Harmful flag (0x10); bit 0x20 is ContinuousVFX. Then every harmful effect with a row in the counter table is a candidate, not only 14, 15, 16, 18, 23, 27. Still to check: the cast-time writer of the byte. |
| r40_combat | 0x537fc0 | REFINED | M-H | Node byte +0x11 is MWSE's isIllegalSummon, filled from the IllegalDaedra flag (0x8000) that the summon effects carry. Test is "no node has it set", as r40 reads. |
| r40_combat | 0x537c50 | CONFIRMED | H | Name only. The "dead wiring" claim (r40 0.1) is not covered by the export; it stays on r40's own byte read. |
| r40_combat | 0x5380f0 | CONFIRMED | H | Name only. |
| r40_combat | 0x538240 | CONFIRMED | H | The situational buffs. |
| r40_combat | 0x538330 | CONFIRMED | H | Potion pick. MWSE records that the Code Patch added a potion cooldown stamp at CombatSession +0x6, which the unpatched game does not have. |
| r40_combat | 0x538940 | CONFIRMED | H | Enchanted-item block. |
| r40_combat | 0x538b80 | CONFIRMED | H | Attack-spell score. |
| r40_combat | 0x538d60 | CONFIRMED | H | Re-read: the werewolf term tests the foe's flag bit 10 only, for an NPC below the level limit. 77_wg_ai.js wolfFlee does the same. |
| r40_combat | 0x539410 | REFINED | H | Our name DropStaleCombatMode describes the behavior; MWSE names it by purpose. |
| r40_combat | 0x54a120 | CONTRADICTED | H | names.tsv has IsWeaponAttackClass. Decompile and r40 2.5 agree with MWSE: it equips the readied potion or enchanted item (mode 9). The note is right, the stored name is wrong. |
| r40_combat | 0x54a670 | CONFIRMED | H | TryCastSelfSpell. |
| r40_combat | 0x572970 | REFINED | H | This is MobileProjectile vtable slot +0x98, which MWSE names initializeStats, so r40 3's lead formula lives in the projectile's stat setup. Our name Launch is loose. |
| r40_combat | 0x561020 | CONFIRMED | H | The +0x64 field r40 3 reads is thisFrameDistanceMoved (length of the last frame's movement); the +0x12c triple is the actor's walk destination (action data +0x60), a point, as r40 corrected. |
| r40_combat | 0x52c9b0 | CONFIRMED | H | Abilities, diseases and curses start as running effects. |
| r40_combat | 0x52cf40 | CONFIRMED | H | Applied at combat start (startCombat 0x530470), removed by stopCombat 0x558720; the names agree with r40 1.2. |
| r40_combat | 0x52d010 | CONFIRMED | H | See above. |
| r40_combat | 0x52d0e0 | CONFIRMED | H | In-force test. |
| r40_combat | 0x4aa950 | CONFIRMED | H | Cast chance with the magicka check flag, as r40 1.4 passes. |
| r40_combat | 0x7884b0 | CONFIRMED | H | All 143 table entries resolve to handlers whose IDA names fit the effect ids in r40 and r45 (for example 90-99 Resist, 49-56 Calm to Rally pairs, 102-116 summons, 120-131 Bound with 126 = extra spell skipped, 117 fortify attack bonus). Ids 17-21 and 22-26 share handlers. |
| r40_combat | 0x747d88 | CONTRADICTED | H | Bits 0x8 NoMagnitude and 0x1000 AppliedOnce match r40. Bit 0x20 is ContinuousVFX, not a damage-over-time marker; Harmful is 0x10. |
| r40_combat | 0x563240 | CONFIRMED | H | MobManager +4 gravity (-627.2 as r39 S3 and r47_mwse_ida), terminal velocity -4005.5, climbable slope 46 degrees and its cosine, +0x24 ProcessManager. r39 S3's "role of 46 medium" is now high. |
| r42_fight | 0x52eaa0 | CONFIRMED | H | Actor fields +0xa8 scanTimer and +0xac scanInterval (MWSE: the interval between hostile checks and light equips). The "+1.0" in r42 1.1 is from the bytes; MWSE does not say. |
| r42_fight | 0x558bc0 | CONFIRMED | H | The scan. |
| r42_fight | 0x530750 | REFINED | H | Our name CheckOtherActorAwareness hides that it picks among the weighted reactions (greet, fight, alarm, avoid-or-look). |
| r42_fight | 0x530a20 | CONFIRMED | H | Fight score; the Fight, Flee, Hello, Alarm slots are +0x350/+0x354/+0x358/+0x35c. |
| r42_fight | 0x530df0 | CONFIRMED | H | Greet score. |
| r42_fight | 0x531870 | CONFIRMED | H | Reads the Alarm stat, as r42 1.2 says. |
| r42_fight | 0x531980 | CONFIRMED | H | The bounty confrontation. |
| r42_fight | 0x531d70 | CONTRADICTED | H | MWSE's name says look-at. The bytes (re-read) match r42 1.4 exactly: score 100 for a fighter within 640 that is not an ally, and the result leads to aiBeginStateAvoid. Behavior stands; only the name differs. |
| r42_fight | 0x531e70 | CONFIRMED | H | Mode 4. |
| r42_fight | 0x52d770 | REFINED | H | r42 1.2 calls this "a package condition" in the bounty branch. It is the guard test (class id guard), so only guards confront for a bounty. |
| r42_fight | 0x531c30 | REFINED | M | It clears flag bit 20, so bit 20 is the arrest-in-progress bit r42 1.3 rule 4 tests. MWSE's flag list has no name for it. |
| r42_fight | 0x56dd20 | REFINED | H | Reads the player's KnownWerewolf global (MACP +0x690), not the transformed flag. 77_wg_ai.js already uses PCKnownWerewolf for the guard and fight rules; the flee rule correctly uses the flag. |
| r42_fight | 0x5588f0 | REFINED | H | Our IsValidEnemy. |
| r42_fight | 0x556320 | REFINED | H | AddHostilityBetweenGroups, as r42 reads it. |
| r42_fight | 0x556de0 | REFINED | M-H | The "group alert state" (1 aggressor, 0 assaulted, 2 crime, 3 murder) is MWSE's start-combat reason of the friends group. |
| r42_fight | 0x530470 | CONFIRMED | H | Our AddEnemy. |
| r42_fight | 0x558720 | CONFIRMED | H | EndActorCombat. |
| r42_fight | 0x549da0 | CONFIRMED | H | MWSE patches the random path-grid node pick at 0x549e76 (and the wander twin at 0x5339d8) because the unpatched game crashes on a grid with no nodes. r42 2.3 covers only "no path grid". |
| r42_fight | 0x53a460 | CONFIRMED | H | The timer poll; ProcessManager +0x19 is the byte r42 4 traced (MWSE only guesses "force new actions"). |
| r42_fight | 0x53a200 | CONTRADICTED | M | MWSE names this constructor for a path planner. r42 4 reads it as the constructor of the 5 s / 3 s / 1 s timer set. The 53a460 poll is a ProcessManager method, so the timer set is probably a ProcessManager member; the constructor's class is unsettled. |
| r42_fight | 0x56f250 | REFINED | H | Per-frame head that polls the timer; ProcessManager fields +4 planner list, +0x1c critical section, +0x58 count, +0x5c planners, +0x82c AI distance all match r42 4. |
| r42_fight | 0x571510 | CONFIRMED | H | The AI distance (fraction x 6000 + 1000). |
| r42_fight | 0x5330a0 | CONFIRMED | H | Writes the destination at actor +0x12c (action data walkDestination). |
| r42_fight | 0x54a7a0 | CONFIRMED | H | r42 2.4 c. |
| r42_fight | 0x5704b0 | CONFIRMED | H | Witness collection. |
| r42_fight | 0x559120 | CONFIRMED | H | RunCombatTick. |
| r42_fight | - | REFINED | H | MWSE's values: 0 hello, 2 idle, 3 attack, 4 avoid, 6 flee, 8 walk, 9 alarmed, 12 greet, 0x10 scripted cast, -1 undecided. r42 calls 6 "path travel" (it is the state a flee leg runs in) and 9 "pursue or arrest" (alarmed). |
| r42_fight | - | CONFIRMED | H | Bit 2 active, 10 werewolf, 14 spell readied, 16 in combat, 17 attacked, 29/30 PC hidden/detected; movement word bits 11 swimming and 13 flying. All as r42 and r40 read them. |
| r30 | 0x52f830 | CONFIRMED | H | r30 reads it as the script Cast's action (AI state 0x10, turn, cast animation, release). names.tsv has GUESS_SheatheWhenNotFighting; the note and MWSE agree and the stored name is wrong. |
| r30 | 0x454a60 | CONFIRMED | H | CreateActiveSpell. |
| r39_backlog | 0x5272c0 | CONFIRMED | H | S4 name; rest routine 0x52b610 is restRecoverStats. |
| r39_backlog | 0x4012b0 | CONFIRMED | H | S4 said the role of 0x4012b0 was medium; it is current over base. |
| r39_backlog | 0x50e040 | CONTRADICTED | H | S3 reads it as setting velocity on the physics object (right). names.tsv has GUESS_SetNodeAnimationOffset; rename. |
| r39_ranged | 0x5280f0 | CONFIRMED | H | AttachNextArrow. |
| r39_ranged | 0x575100 | REFINED | H | Our CreateHeldProjectile. |
| r41_cs | 0x538f00 | CONFIRMED | H | Slot +0x10 writer (r41 1): the IDA names for the two vtable slots are save and saveRecordSpecific (0x537e40). |
| r41_cs | 0x5369f0 | CONFIRMED | H | CS loader; the game twin 0x4de380 has the same name. |
| r41_cs | 0x547bb0 | CONFIRMED | H | The game twin 0x4eee10 is setDisabled. MWSE's form flags: 0x2 modified, 0x20 deleted, 0x400 persistent, 0x800 disabled, 0x2000 blocked. r41's header mask 0x2420 is deleted, persistent and blocked. |
| r41_cs | 0x4eee10 | CONFIRMED | H | ZNAM sets the disabled flag in both loaders. |
| r41_cs | 0x5386e0 | CONFIRMED | H | Reference block writer. |
| r43_script | 0x505770 | CONFIRMED | H | The dispatcher. 443 of the 445 opcode names in r43's table equal MWSE's opcode list at the same numbers. |
| r43_script | - | NO DATA | H | MWSE's list has no entry for these two; r43's names stand on the function table. |
| r43_script | 0x4ffcc0 | REFINED | H | Our EvaluateScriptCondition; it is the general expression evaluator. |
| r43_script | 0x50f590 | REFINED | H | Reads +0x2c. r43 says the same getter also serves actor heights (MobileObject +0x2c); both are consistent with MWSE. |
| r43_script | 0x4e5460 | CONTRADICTED | H | Decompile: finds attachment type 6 and returns its pointer. names.tsv calls it a script attachment value; r43 lists it only as a reference accessor. |
| r43_sky | 0x43ec20 | CONFIRMED | H | r43_sky's cloud chain; r46 already applied the name. |
| r43_sky | 0x4415e0 | REFINED | M | Decompile hides the sky nodes, then picks the current weather from the cell's region (r43's cell-entry reading). MWSE's name covers only the first half. |
| r43_sky | 0x440820 | CONTRADICTED | M | IDA's On/Off pair is the reverse of ours (enableSky 0x440820 shows the sky and clears the hidden flag by the bytes). The script command's sense may explain it. Name only. |
| r43_sky | 0x442610 | CONTRADICTED | H | Decompile blends two weather colors; names.tsv has ComputeUnderwaterColor. |
| r43_sky | 0x444250 | CONTRADICTED | H | Decompile blends fog density by hour; names.tsv has ComputeUnderwaterFogAmount. |
| r43_sky | 0x440c80 | CONFIRMED | H | Whole weather tick. |
| r43_sky | 0x441990 | CONFIRMED | H | The hourly re-roll. |
| r44_anim | - | CONFIRMED | H | Reference travel distances at +0x3AA and the movement and weapon rates at +0x4D8 and +0x4DC match MWSE's struct. |
| r44_anim | - | CONFIRMED | H | Slot arrays and offsets match r44 1a. |
| r44_anim | - | CONFIRMED | H | Offsets and roles match. |
| r44_anim | - | REFINED | M | It is the second idle group byte, not a wander flag. Medium: the readers were not re-read. |
| r44_anim | - | CONFIRMED | M | Head look target fields match r44. |
| r44_anim | - | CONTRADICTED | M | r44 1g calls +0x2E8 a controller. MWSE types it as the head geometry. Needs a re-read of the readers. |
| r44_anim | - | CONTRADICTED | M | r44 1g calls +0x2EC a mode. MWSE and IDA (get/setLipsyncLevel at 0x50f560 and 0x4706a0) say lipsync level. |
| r44_anim | - | CONFIRMED | M | Blink countdown matches. |
| r44_anim | - | CONTRADICTED | M | r44 1g calls +0x2F8 the blink return. MWSE puts the blink morph start and end at +0x300 and +0x304. |
| r44_anim | 0x540a90 | CONFIRMED | M | Name agrees with r44's role for this function. |
| r44_cells | 0x4872a0 | CONFIRMED | H | Matches r44_cells. |
| r44_cells | 0x48eb70 | CONFIRMED | H | Matches r44_cells. |
| r44_cells | 0x489050 | CONFIRMED | H | Matches r44_cells. |
| r44_cells | 0x48fc90 | CONFIRMED | M | Matches r44_cells. |
| r44_cells | - | CONFIRMED | M | Offsets match. |
| r45_ltex | - | CONFIRMED | H | Both offsets match MWSE. |
| r45_ltex | - | CONFIRMED | H | Offsets match MWSE. |
| r45_ltex | 0x4cac10 | CONFIRMED | M | Name fits r45's role. |
| r45_ltex | 0x4c97c0 | CONFIRMED | M | Name fits r45's role. |
| r45_ltex | 0x4cec60 | CONFIRMED | M | Name fits r45's role. |
| r45_ltex | 0x4caf40 | CONFIRMED | M | Name fits r45's role. |
| r45_ltex | - | NO DATA | M | MWSE and the export do not say. Stays on r45's own byte reads. |
| r45_classes | 0x51f970 | CONTRADICTED | H | names.tsv and r45 say Construct MACT. The decompile shows teardown, and IDA says dtor. |
| r45_classes | 0x54ca50 | CONTRADICTED | H | Same as 0x51f970: teardown, not construction. |
| r45_classes | 0x5217e0 | CONTRADICTED | M | IDA says isFemale. Bytes return the creature biped bit for creatures and 0 for NPCs, so our name is right and IDA's looks wrong. |
| r45_classes | 0x4a6b70 | CONTRADICTED | L | IDA name looks like a mislabel against our Probe_Save. Needs a re-read. |
| r46_names | 0x4083d0 | CONTRADICTED | M | Ours: LoadNifMeshRoot. IDA name is more specific. Take IDA's. |
| r46_names | 0x4f0ff0 | CONTRADICTED | M | Ours: FindLoadedReferenceById. Needs a re-read of the body before renaming. |
| r46_names | 0x50f560 | CONTRADICTED | M | Ours: GetActorVoicePosition. Take IDA's. |
| r46_names | 0x4ca9e0 | CONTRADICTED | M | Ours: QueryTerrainHeightAtPosition. Needs a re-read; role may be the same call site. |
| r46_names | 0x4706a0 | CONTRADICTED | M | Ours: SetEyeBlinkAmount. Take IDA's. |
| r46_mwse | 0x736370 | CONFIRMED | L | About ten labels agree with ours (736370, 7365e0, 736680, 7366d0, 736ae0, 736ba8, 736ce0, 736d60, 745b78, 745fc0). Bytes in /MW at these addresses are zero, so this is by name only. |
| r46_mwse | 0x736200 | NO DATA | L | Labels differ at 736200, 736a20, 736a70, 736d00, 736d14, 736f80, 745e30, 745990, 7362e0, 736be0, 736ed4. Check against /Morrowind.exe bytes. |
| r48_combat | 0x555290 | CONFIRMED | M | Slots 0 AttackBonus, 1 Sanctuary, 11 Chameleon, 21 Blind, 22 Paralysis, 23 Invisibility match MWSE's effect array enum. r48 was written from the same IDA export, so this is not an independent byte check. |
| r48_combat | 0x556660 | CONFIRMED | M | Name and role agree. Current Strength use rests on r48's read. |
| r48_combat | - | NO DATA | L | MWSE's flag list has no bit 27. Needs the writer in the weapon hit path. |
| r48_guards | 0x531870 | CONFIRMED | M | Name matches r42's confront scan. |
| r48_guards | 0x531980 | CONFIRMED | M | Behavior state 9 is alarmed in MWSE's enum, which fits r48's arrest walk. |
| r48_guards | - | CONFIRMED | H | MWSE names the same offset. |
| r48_guards | - | NO DATA | M | MWSE names do not list +0xC0 in my notes. Rests on r48's own read. |

## CONTRADICTED, with app impact

1. **The resist slots are integers (r40 1.2, 0x519110).** Evidence: MWSE types `effectAttributes` as 24 ints and the IDA
   getter and setter return and take int; the Resist Magicka handler (0x462f20) passes the integer type tag to the
   updater, and that branch adds the float delta after truncating it toward zero. Removal subtracts the stored value,
   so a running total still returns to zero. Impact: `92_wg_combat.js` line 1058 adds the float `v` to `D._rs[slot]`;
   it should add `Math.trunc(v)` (and line 1101 then subtracts the same stored value). `resist()` and the
   `D._ss` script writes already treat slots as plain numbers. Confidence high; the cast-time magnitude is still
   `rolled x (1 - r / 100)` as r40 says, only the store is integer.
2. **The active-effect node byte +0x10 is "harmful", not "visible damage over time" (r40 2.3).** Evidence: MWSE names it
   isHarmful and fills it, when it loads a save, from the effect's Harmful flag (0x10); bit 0x20 is ContinuousVFX. The
   decompile of 0x538140 tests that byte and nothing else before calling the counter lookup. Impact:
   `92_wg_combat.js` `hurts()` and `COUNTERS` (lines 498-518) only look at Fire, Shock, Frost, Drain and Damage Health
   and Poison. The game also counters Burden, the other Drain and Damage effects, Weakness, Disintegrate and Paralyze
   when the table (0x787950, rows in r40 2.3) has a counter, with the same 25 percent roll below magnitude x duration
   26. The table needs those rows, and `A.dots` has to hold every harmful running effect. Confidence medium-high until
   the cast-time writer of the byte is read.
3. **The effect-table bit 0x20 is ContinuousVFX (r40 2.3).** Same cause as item 2; fix the comment at
   `92_wg_combat.js:506-508`.
4. **Names that are wrong in names.tsv (no behavior change):** 0x54a120 is magicEquipItem (the note is right),
   0x52f830 is aiScriptedCasting (r30 is right), 0x50e040 is setLocalVelocity (r39 S3 is right), 0x4e5460 gets the
   item-data attachment, 0x442610 blends weather colors and 0x444250 blends fog density by hour. 0x531d70 is the avoid
   score (MWSE's LookAt name is the odd one out; the bytes match r42 1.4). The Ghidra agent should rename these by
   address.
5. **0x53a200 (r42 4):** MWSE calls it a path planner constructor. Nothing the app uses depends on the class.


### From r44 to r48 (patch 2)

6. **Animation data layout (r44 1g).** MWSE puts +0x2E8 as the head geometry, +0x2EC as the lipsync level, +0x2F0 as the
   blink countdown, +0x2F8 as the talk morph start and +0x300/+0x304 as the blink morph start and end. r44 called
   +0x2E8 a controller, +0x2EC a mode and +0x2F8 the blink return. Impact: any app code that reads these as r44
   described should follow MWSE's roles. No app file reads them directly in my search; check
   `viewer-shell/ui/src` for "blink" and "lipsync" before the next animation change. Confidence medium.
7. **Constructor and destructor names (r45_classes).** 0x51f970 and 0x54ca50 are destructors. The Ghidra names
   "Construct MACT" and "Construct MACH" are wrong. No app impact. The other ctor and dtor names in r45/r46 should be
   audited the same way.
8. **0x5217e0 (IDA isFemale).** Decompile says it returns the creature biped bit and 0 for NPCs. Ours is right, IDA's name
   looks wrong. Keep ours, and tell the Ghidra agent not to apply IDA's name there.
9. **Name differences (names only):** 0x4083d0, 0x4f0ff0, 0x50f560, 0x4ca9e0, 0x4706a0 and 0x4a6b70. Take IDA's where the
   body supports it. 0x4f0ff0, 0x4ca9e0 and 0x4a6b70 need a re-read first.

## Still needing research (below high)

- Cast-time writer of active-effect node byte +0x10 (item 2): read the node constructor reached from 0x454a60 and see
  whether it stores effect flag 0x10 or 0x20.
- The timer set built at 0x53a200: which object owns it (ProcessManager or a planner).
- Bit 20 of the actor flag word: aiCancelArrest clears it; confirm it is set by the arrest start (0x531980).
- The group alert state values (r42 1.2): MWSE's start-combat reason enum is not in the export; map 0 to 3 from
  0x556de0's callers.
- r40 0.1 and 0.2 (restore-stat finder never fires, summon potions dead): not covered by the export; they stay on
  r40's own byte reads. The Code Patch's potion cooldown at CombatSession +0x6 is new and unpatched-game irrelevant.
- The unpatched game crashes on a path grid with zero nodes in flee and wander (MWSE patches 0x549e76 and 0x5339d8);
  r42 2.3 does not cover that case.
- r43 CenterOnCell and CenterOnExterior (0x10D6, 0x112A): absent from MWSE's list.
- Code Patch stub labels at 0x736xxx and 0x745xxx: /MW has zero bytes there. Compare IDA's labels against
  /Morrowind.exe bytes for the eleven conflicting addresses (see the NO DATA row).
- r45 VTEX rule (same plugin only, 0 is default): not in MWSE. Keep r45's byte reads.
- Actor flag bit 27 ("unaware") and +0xC0 persistedAIState: not in MWSE's list. Find the writers.
- r44 1g offsets +0x2E8, +0x2EC, +0x2F8: re-read the readers to settle roles, then fix r44_anim.md.
- r48 notes were written from the same IDA export, so they confirm names but are not an independent check of MWSE.
