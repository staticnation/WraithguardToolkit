# NPC and creature AI

This file covers how the game runs its NPCs and creatures: the actor fields the AI reads, the per-frame AI tick and its timers, the AI planner and its packages (wander, travel, escort, follow, activate), wander destinations and idles, the greeting, the target scan and what starts, joins or avoids a fight, ally groups and enemy lists, fleeing, the 3-second re-decision pulse, going back to a post after a fight, how far an actor can reach, actor movement speed, encumbrance and race weight, and the numbers of an auto-calculated NPC. The fight itself (hit chance, damage, combat target choice) is in the combat file; crimes, witnesses and arrest in crime_and_stealth; the Hello line's INFO choice and the disposition window in dialogue_and_journal; head tracking and animation playback in animation_and_nif.

Each fact ends with [status; sources]. Status: settled (read in the program, high confidence), corrected (a later round overturned an earlier claim; the fact given is the current one), open (not settled: medium or low confidence, inferred, or unread). A source like r58_open §7 is section 7 of archive/r58_open.md. Programs: the game means /Morrowind.Original.exe (unpatched) unless /Morrowind.exe (the Code Patch build) is named; the CS is /TES Construction Set.exe. Open questions are gathered in OPEN.md.

## 1. Actor fields, flags and GMST access

### 1.1 How the AI code reads GMSTs
- The exe holds a defaults table of 20-byte entries {name pointer, "NONE" pointer, int value, float value, type}, ending at 0x79ac28 (fFleeDistance, the last, index 0x502). Code reads a GMST by its index: float through FUN_0040f950(idx), int through FUN_0040f930(idx); the GMST object pointer global (the "this" of FUN_0040f950) is 0x7c67dc. Index = 0x502 - (0x79ac28 - entry) / 0x14 (anchored: fFatigueBase = 0x3ee, as the game's fatigue code uses it). [settled; r8 intro, r9 intro, r16 intro]
- The values given in this file are the exe defaults; Morrowind.esm overrides many of them (fAIFleeHealthMult 7 and fAIFleeFleeMult 0.3 there). [settled; r124 §6, r8 intro]

### 1.2 The actor object (MACT) offsets the AI uses
- +0x228 `actorType`: 2 player, 1 NPC, 0 creature (r8 read it as +0x8a*4). [settled; r8 intro, r16 intro, r42_fight intro, r47_mwse_ida §8]
- Attributes as 12-byte stat objects: +0x254 Strength, +0x260 Intelligence, +0x26c Willpower, +0x278 Agility, +0x284 Speed, +0x290 Endurance, +0x29c Personality, +0x2a8 Luck; vfunc 0 of a stat returns its current value. Health object at +0x2b4. Skills are read through vfunc +0xd4(skill), e.g. Athletics = 8. [settled; r9 §"GMST defaults", r16 intro, r8 §2]
- +0x2cc encumbrance object: +4 capacity (max), +8 current burden. FUN_004012b0 returns current / max (1.0 when max is 0); FUN_00401030 returns max. [settled; r9 §"GMST defaults", r16 intro, r16 §4]
- AI stats: +0x350 Fight, +0x354 Flee, +0x358 Hello, +0x35c Alarm (ints). [settled; r8 intro, r16 intro, r42_fight intro, r47_review]
- Effect magnitudes the AI reads: +0x31c Chameleon, +0x34c Invisibility, +0x32c swim-speed magnitude (Swift Swim), +0x334 levitate magnitude, +0x348 paralysis counter. [settled; r8 §1, r9 §"Formulas", r16 §1b, r42_fight §1.1]
- +0x374 bitfield of "voice line already said" (bit n = Voice type n; bit 0 = Hello armed/said, bit 6 = Flee said). [settled; r8 intro, r8 §1, r8 §2]
- +0xdc AI mode (behavior state): 1 (set by Wander's Finish), 2 idling in wander, 3 combat, 4 avoid, 6 path travel, 9 pursue/arrest, 0xc greeting, 0xe knocked down (also set on a swim knockout), 0xff none. +0xdd sub-state: 0 greeting (state machine case), 0x11 idling in wander, 0x12 / 0x13 dying / dead. [settled; r8 intro, r8 §1, r8 §4, r42_fight intro, r44_anim §2, r46_classes §2.2, r39_down §1]
- +0xc0 `persistedAIState` (called the "idle flag" in older notes): a lasting state, 0 to 4; its writers and readers are in 5.6 and section 10. [settled; r48_guards §3, r58_open §15]
- +0xc8 AI planner (section 2.3); +0xa8 scan timer, +0xac scan interval; +0xdb greet timer (short); +0x24 a controller-side short read by the flee score; +0x36c a short (section 4); +0x36e friendly-fire counter. [settled; r8 §1, r42_fight §1.1, §2.1, r40_combat §4.1, r46_classes §2.2, r47_review]
- Combat links: +0x80 enemy (hostile) list (0x521b60), +0x94 ally group list (0x521b50), +0xec current target, +0x224 alert byte, +0x227 best scan score (byte), +0x1bc path object, +0x1c0 combat controller (its +0x28 mode: 1 melee, 2 ranged, 3 unarmed, 4 touch spell, 5 target spell, 6 summon, 7 flee, 8 self spell, 9 potion, 10 enchanted item). [settled; r40_combat §4.1, r42_fight intro, r42_fight §1.1, §2.3]
- +8 movement flag word (ushort): bits 0 and 1 forward and back, bits 2 and 3 left and right step, 0x100 walk, 0x200 run, 0x400 sneak, 0x800 swim, 0x2000 fly, bit 14 (0x4000) also tested by `canReachPosition`. [settled; r9 §"Formulas", r16 intro, r50_stealth §2]

### 1.3 The actor flag word +0x10
- bit 1: `canReachPosition` answers false when set (meaning unknown). [open (M); r50_stealth §2]
- bit 2: the actor is in the processed set (its per-frame tick 0x524070 and its collision step return at once when clear). What sets it was not located; it behaves as "actor in a loaded, active cell". [open (M) on the origin, settled on the test; r40_combat §4.1]
- bit 10: werewolf. [settled; r9 §"Formulas", r16 intro, r42_fight intro]
- bit 16: in combat. [corrected; r40_combat §4.1, r42_fight intro over r16 intro, which called bit 16 "has an enemy list" and bit 20 "in combat"]
- bit 20: arrest / crime pursuit in progress: set by `crimeWitnessed` (0x53111a) and by the arrest's own step 0x531a00, not by the arrest's start 0x531980; cleared by `aiCancelArrest` 0x531c30 and by `stopCombatAfterArrest` 0x531b60 for the player. [corrected; r58_open §17, r47_review, r48_guards §2.2 over r16 intro]
- bit 27: set by a weapon hit, a projectile hit and a harmful spell when the victim has not detected the attacker (0x5572fc, 0x573b55, 0x5174e4). [settled; r58_open §17] A strike or projectile clears it when done, a spell does not. [settled; r87_storm_breath_witnesses §3]
- The player's flag bit 16 is tested by the greeting ("player not flagged"); bit 13 is "weapon drawn" (disposition). [settled; r8 §1, r16 §1a]

Sources: [r8](archive/r8.md), [r9](archive/r9.md), [r16](archive/r16.md), [r39_down](archive/r39_down.md), [r40_combat](archive/r40_combat.md), [r42_fight](archive/r42_fight.md), [r44_anim](archive/r44_anim.md), [r46_classes](archive/r46_classes.md), [r47_mwse_ida](archive/r47_mwse_ida.md), [r47_review](archive/r47_review.md), [r48_guards](archive/r48_guards.md), [r50_stealth](archive/r50_stealth.md), [r58_open](archive/r58_open.md)

## 2. The AI tick, timers, the planner and packages

### 2.1 The per-frame tick
- There is no AI tick rate: `ProcessManager::calculateMovement` 0x56f250 (called from the world tick 0x563870 every frame the frame time is > 0) runs `aiDecideAction` (0x564ef0 -> `decideActionAI` -> `aiGeneralBehaviour` / RunActorStateMachine 0x52eaa0) for every simulated actor every frame. So the wander idle roll (`selectIdleAnimation` 0x533be0) runs every frame the actor stands with no idle playing. [corrected; r52_anim §4 over r8 §4 (per-tick frequency not found, low) and r47_mwse_ida §2 (M/L)]
- Frame time is capped at 0.2 s (`updateDeltaTime` 0x453630). [settled; r52_anim §4]
- The wander package has no timer field. [settled; r47_mwse_ida §2, r52_anim §4]
- App (as of r58): the AI tick is already per frame. [settled; OPEN.md]

### 2.2 What is timed
- The target scan (and the night torch / light-equip step 0x524e40): 0x52eaa0 adds the frame time into +0xa8; when it reaches +0xac + 1.0 s it resets and calls the scan 0x558bc0, then 0x524e40. [settled; r42_fight §1.1, r47_review, r52_anim §4]
- The scan offset +0xac = 0.1 s x the number of actors the process manager held when this actor was made (0x51f92a), so scans are spread out; the period is 1.0 s plus that. [corrected; r58_open §17 over r42_fight §1.1 (writer of +0xac not traced, L-M)]
- A global timer list at 0x7cfb20, built by 0x53a200 (a static constructor with no callers), holds three timers of 5.0 s, 3.0 s and 1.0 s (floats stored at +0x14, +0x20, +0x2c). No object owns it. 0x53a460 adds the frame time (+0x2c of the game object) to a timer's accumulator and returns 1 (zeroing it) when it reaches the interval. Descriptor 0x7cfb38 is the 3.0 s timer (the re-decision pulse, section 9); 0x7cfb44, the 1.0 s one, is used by the stuck-movement / path checks in `aiMovement` 0x547e30. [corrected; r58_open §17, r42_fight §4, r52_anim §4 over r47_review (MWSE names 0x53a200 a path-planner constructor; owner unsettled)]

### 2.3 The AI planner (one per actor, at actor +0xc8)
- Size 0x98, constructor 0x564ab0. Fields: +0 pending script-level package pointer (kind 1-5 in its first word, from the base record or a script AI command), +4 actor, +8 assign count (`AIPlanner_assignMobileActor` 0x564e40 increments it and calls actor vfunc +0x3c), +0xc 32 package pointers, +0x8c package count, +0x90 active index (-1 none), +0x94 float time offset. [settled; r46_classes §2.2]
- Methods: AddPackage 0x564d10 (max 32, active index = lowest), PushActivePackage 0x564d60 (finishes the current one, resets actor short +0x36c (seconds of its busy state: a greeting, a knockout, a corpse floating up; r75_play_plan_and_open_rows §6), appends, activates), RemovePackageAt 0x564bd0, RemoveActivePackage 0x564c50, CompactPackages 0x564cb0, ClearPackages 0x564b30, `getActivePackage` 0x564df0 (count and index test; none when the planner has no packages or no current one), IsActivePackageDone 0x564e10, DetachActor 0x564e70 (also removes the actor from the player's enemy list and clears the player's in-combat bit 16 when it was the last). [settled; r46_classes §2.2, r48_guards §3]
- RunPackageEvent / `AIPlanner::simulatePackages` 0x565090, per tick: finishes a package whose done byte is set, deletes it unless its repeat byte (+0x32) is set, cycles the active index; when the pending script package at +0 is set it is converted by the factory 0x56ebf0, the old packages cleared and the follower groups rebuilt by 0x5648e0. [settled; r46_classes §2.2, r47_mwse_ida §2]

### 2.4 Package objects and their kinds
- Runtime wrapper (base vtable 0x74ad58, 5 slots): +0x10 kind, +0x30 done byte, +0x31 forced-done byte, +0x32 repeat byte, +0x33 started byte, +0x34 actor, +0x24/+0x28/+0x2c destination xyz (0x7f7fffff = none), +0x50 path/target object, +0x14 owned buffer, +5 byte "needs path", +8 dword. Fields H/M. [settled; r46_classes §2.2]
- Vtable: slot 0 deleting destructor, slot 1 per-tick Update, slot 2 Navigate (default 0x5331b0 steers to the destination through `onWalkToTarget` 0x53ed30), slot 3 Process/check (true while it may run), slot 4 Finish (the planner sets +0x30, then calls it; Wander's 0x534080 frees the path object, resets the idle and sets actor mode +0xdc = 1). The names GUESS_AiActivateBegin/Update are Activate's slot 4 (a Finish, not a begin) and slot 1. [settled for slot 4; open (L) for the meaning of slots 1-3; r46_classes §2.2]
- Classes (vtable, constructor, destructor): Wander 0x74ad6c, 0x533270, 0x533320; Travel 0x74ad80, 0x5341e0, 0x5342a0; Escort 0x74ad98, 0x534a40, 0x534ab0; Follow 0x74adb0, 0x535420, 0x535520; Activate 0x74adc4, 0x5361c0, 0x536200. [settled; r46_classes §2.2, r46_todo §1]
- Kind numbers: for a loaded actor, Wander 0, Travel 1, Escort 2, Follow 3, Activate 4, none -1 (the destructor chain sets -1). The script-level numbering is Travel 1, Wander 2, Escort 3, Follow 4, Activate 5, and that is what an unloaded actor reports; the game is inconsistent with itself between the two states. [corrected; r46_todo §1 over r39_settle §3 and r40_combat §4.2, which had runtime kind 2 = Follow and kind 3 = Escort]
- App (as of r46): the Preview's AI table (wander 0, travel 1, escort 2, follow 3, activate 4) is the loaded-actor numbering, right for every actor it shows. [settled; r46_todo §1]

### 2.5 The process manager and the active-actor registry
- ProcessManager (constructor 0x56e880): list of planners at +4, iterator +0x14, critical section +0x1c, an active-planner / actor-pointer array (max 500) from +0x5c counted at +0x58, and a float at +0x82c, the activation distance = [world+0x98] x 6000 + 1000 (set through 0x571510). It is reached as [[0x7c67dc]+0x5c]+0x24. Methods: AddPlanner 0x56ef60, RemoveAllPlanners 0x56e910, CreatePlayerPlanner 0x56eae0, RemovePlannerForReference 0x56f040, LoadPackagesFromBase 0x56eeb0, and the registry head 0x56f250. [settled; r42_fight §1.1, r42_fight §4, r46_classes §2.2]
- "Active" = `IsActorActiveAndEnabled` 0x50f5f0: flag +0x10 bit 2 set AND NOT (the actor has a reference whose flag word +8 bit 11 is set, i.e. the reference is disabled). It does not test alive or dead. `MobileObject_ResolveCollisions` uses the same bit-2 test. [settled; r40_combat §4.1]
- What sets bit 2: `enterLeaveSimulationByDistance` 0x55ffc0. The player always has it. Another actor has it when, with the player indoors, its cell is the player's, and it is
  within max(4912, the view distance) of the player (3D). Asked for every planner's actor when the player has moved over 64 units, on a cell change, on SetPosition and at the start, and for one
  actor when a script moves or enables it. Leaving deletes the animation controller, the AI packages and the actor's magic and ends its fight. [settled; r86_r74_leftovers §2]
- The view distance there is the registry's Render Distance (game object +0x4c, 2500 to 7168), written again only when the settings are saved. [settled; r87_storm_breath_witnesses §1]
- The player is not on the planner list; `calculateMovement` 0x56f250 runs its planner apart. Past the AI distance (+0x82c) an actor wandering or without a package, not in combat or an arrest, is run by turns, half of them each frame, with the time it missed kept for it. [settled; r87_storm_breath_witnesses §1, §2] The half (rounded up) is taken in list order from those that did not run last frame (0x571190). [settled; r114 §3] The distance is 1000 + 6000 x the Preferences slider, 2000 at its default 1/6. [settled; r73_reading_list §5] App (5.0.11): `73_wg_scripts.js` `aiTurns`, `byTurns`.

Sources: [r75_play_plan_and_open_rows](archive/r75_play_plan_and_open_rows.md), [r39_settle](archive/r39_settle.md), [r40_combat](archive/r40_combat.md), [r42_fight](archive/r42_fight.md), [r46_classes](archive/r46_classes.md), [r46_todo](archive/r46_todo.md), [r47_mwse_ida](archive/r47_mwse_ida.md), [r47_review](archive/r47_review.md), [r48_guards](archive/r48_guards.md), [r52_anim](archive/r52_anim.md), [r58_open](archive/r58_open.md), [r8](archive/r8.md)

## 3. Wander: destinations and idles

### 3.1 Where a wanderer walks
- `AIPackageWander`: start 0x533750, destination choice 0x533d00, walk 0x5333b0; `UpdateWanderTick` / `AIPackageWander::updateMovement` 0x533f10 runs every AI tick of a wander package with no pending waypoint. Only a wander with a distance walks. [settled; r58_open §10, r44_anim §2, r47_mwse_ida §2]
- Stuck (0x547e30, count +0x226): blocked means a counted contact, an AvoidNode or an unreachable point a second ahead, never a lack of progress. In turn: a
  path to the goal, turning along the wall (1 to 7), turning away (8, 9), then put on a path grid node in sight, else the leg ends. [settled; r93_stuck_actors_and_walls §1, §2]
- With a path grid (humanlike walkers): if the actor is nearer its start than the distance, it picks a random node of the whole cell's grid (rand % node count), with no test of range or height; otherwise it goes back to its start. It walks the grid's path to that node, and the walk stops as soon as it is the distance or more from its start (height left out for a flyer), unless it is on its way home. So it drifts to the edge of its circle, stops, idles, goes home, and leaves again. [corrected; r58_open §10 over r8 (pathgrid node choice unsure)]
- Path failures: choosing a point and finding no path to it (`findPath` 0x545100: no grid node near the start or the point,
  the point outside the cell, or the two not joined) is one, a path found sets the count to 0, and the seventh in a row
  (the count above 5 before it is raised) deletes the planner; from then on it wanders as without a grid. A walk given up
  against something is no failure. After a failure there is no walk: the next tick rolls an idle and picks again
  (`selectNextWanderPoint` 0x533d00). [corrected; Play 2026-12-28 over r58_open §10 ("six")]
- With no grid: start plus an offset of 128 + rand % (distance - 128) on x and on y, with one of four sign pairs at 25% each. At the distance or more from its start: home. [settled; r58_open §10]
- Flee (0x549e76) takes rand % the node count and tests only for a missing grid, so a path grid with no nodes divides by zero and crashes. Wander's 0x5339d8, which MWSE also patches, is no node pick, and its start (0x533750) tests the count. [corrected; r69_open_rows §7 over r47_review (both, from the MWSE patch)]
- App (as of r58): `77_wg_ai.js` `wanderPoint` keeps only nodes inside the range and within 512 in height, and without a grid takes a random spot in the circle: differs. [settled; r58_open §10]

### 3.2 Picking an idle
- `PickWanderIdle` / `AIPackageWander::selectIdleAnimation` 0x533be0 is called from 0x533f10; when no idle is playing (+0x4e == 0) the walk is continued. It is skipped when package+5 is set. [settled; r44_anim §2, r47_mwse_ida §2]
- If the idle flag (+0x4e) is set but slot 0's group has returned to Idle (group 0), or the actor sub-state (+0xdd) is 0, the flag clears. [settled; r44_anim §2]
- With the flag clear: for each slot i = 1..8 (the package's eight idle chances at package +0x5c, 8 bytes apart: the Idle2..Idle9 percentages) roll = rand % 100 (the function reseeds rand) and threshold = (int)(fIdleChanceMultiplier (0x4aa, default 1.0) x chance_i). A slot is a candidate when threshold > roll; among candidates the HIGHEST ROLL wins (not the highest chance); a roll of 0 never wins (the best starts at 0). [settled; r8 §4, r44_anim §2, r47_mwse_ida §2]
- A winner: +0xdc = 2, +0xdd = 0x11 ("idling in wander"), `ChooseIdleGroup(i, 1)` -> Idle(i+1), +0x4e = 1. None: if +0xdd was 0x11 it clears to 0, the idle group is reset to the plain Idle (FUN_0053e020), +0x4e = 0, and the actor walks on. [settled; r8 §4, r44_anim §2]
- One roll per tick, no fixed interval and no "plays N times" count. Idle2..Idle9 (groups 1..8) are loop groups (kind 1); a loop group with loop counter 0 does not wrap at Loop Stop, so it runs to Stop and ends; the idle ends when slot 0 returns to group 0 (the animation controller's +0x38 == 0). The plain Idle (0) loops forever and is the fallback of every group end. [settled; r8 §4, r44_anim §2]
- A wander idle's loop count is 0, so it plays once: 0x53fba0 writes it to the legs' request (0x53fcfe) when the state is 0x11 and the group 1 to 8.
  [settled; r77_open_rows §4]
- The actor state +0x9a is `animGroupIdle2` (`selectActorAnimIdle` 0x53ded0), not a wander flag. [settled; r47_mwse_ida §8]

### 3.3 The idle voice line
- fVoiceIdleOdds (0x45c, default 100) is rolled in `actionDataStateMachine` 0x53fba0 (called from 0x53e070; older name GUESS_SelectActorAnimationGroups). Rule: NPCs (not the player) with Hello above 0, not in a special idle, each frame `rand % 10000 < fVoiceIdleOdds x frame seconds`, within 3000 units with line of sight, say a Voice "Idle" line. [settled; r8 §4, r44_anim §2, r47_mwse_ida §8, r52_dialogue §4]

Sources: [r8](archive/r8.md), [r44_anim](archive/r44_anim.md), [r47_mwse_ida](archive/r47_mwse_ida.md), [r47_review](archive/r47_review.md), [r52_dialogue](archive/r52_dialogue.md), [r58_open](archive/r58_open.md),
[r69_open_rows](archive/r69_open_rows.md)

### 3.4 Follow, Escort and how long a package lasts
- "Body distance" is `game_getEffectiveMeleeDistance` 0x53add0 (3D, less half of each bound along Y).
- Follow (start 0x5357f0, step 0x536030, movement 0x535b30): begins once the leader is within D + 384 and in sight. D is 0 with two or fewer in the leader's group, else the follower's index there x 128. The leader's way is kept as points D + 128 apart and walked in order. It stops and faces the leader at D + 128 or less, runs over D + 384 (on until 0.8 x that), else walks. With a destination and no cell it goes to that itself once within 384 and is then done; with a cell only when the trail brings it there. [settled; r132 §1]
- Escort (start 0x534da0, step 0x535330, movement 0x534b40): begins within 384 and in sight; done at once when a named cell is not its own, or no grid path is found. The one it leads over 384 behind: it stops and plays Idle3 (offset 2); on again under 192 (M). It never runs. [settled; r132 §2]
- Duration (Wander 0x5340f0, Escort, Follow): done when GameHour now - GameHour at the start >= the hours (a byte, 0 for ever). The day is not counted, so one that passes midnight does not end by time. [settled; r132 §3]
- App (as of r132): runs over 600, stops at 180, no trail or line; an escort runs ahead; hours by a fixed 30 to 1. [settled; r132]

Sources: [r132](archive/r132_follow_and_escort.md)

## 4. Greeting (the Hello voice line)
- Functions: FUN_00530750 (the reaction chooser, section 5.2), `aiActionGreetWeighting` 0x530df0 (greet score), 0x52eaa0 (state machine; state 0 = greeting), 0x528f80 `MACT::sayDialogueVoice` (say a Voice line), 0x4b2c00 (fetch the Voice topic by table), 0x5268f0 (turn toward a point). [settled; r8 §1, r9 §"For Wraithguard's Preview", r58_open §9]
- Only an NPC greets, and only the player. Preconditions: the NPC's `persistedAIState` (+0xc0) is 0 and it is not greeting already; the player is not flagged (bit 16), can act (FUN_00527580: alive, not in a few states), not invisible (+0x34c == 0) and Chameleon (+0x31c) under 75; the NPC's short +0x36c == 0; Hello != 0; the NPC's active package is none, Wander or Travel (Escort, Follow and Activate do not greet). The greet is only tried when the NPC's mode is not 0xc or 0. [settled; r8 §1, r16 §1b, r42_fight §1.2, r58_open §9]
- The +0x36c short: reset by PushActivePackage, and set to iGreetDuration (3) when an actor is knocked out while swimming; its meaning is not known. [open (L); r8 §1, r39_down §1, r46_classes §2.2]
- Distance: greetDist = Hello x iGreetDistanceMultiplier (0x4a7, default 10), plain 3D distance (FUN_0053ad70). Flag clear and distance < greetDist: target = player, score 100 (which wins in 0x530750 only if >= the current best). If the greeted bit (bit 0 of +0x374, one per actor) is set and the distance > 2 x greetDist, the bit is cleared (re-armed) and the target forgotten. Disposition is NOT consulted by this check. [settled; r8 §1, r58_open §9]
- State 0 in 0x52eaa0: the greet timer (+0xdb) is set when the greeting starts (state 0xc) and counts up by frame time to iGreetDuration (0x4a8, default 3) seconds; while it runs, if the distance to the player > fGreetDistanceReset (0x4a9, default 512) the greeting is cancelled, else the NPC turns to face the player (0x5268f0, 45 degree tolerance; snaps the heading when the error is <= 15 degrees close by, else 15 degrees per call; sets turn flags). fGreetDistanceReset is not a repeat timer: a new Hello needs the player beyond 2 x Hello x iGreetDistanceMultiplier. [settled; r8 §1, r52_dialogue §4]
- The line: 0x528f80(npc, 0) = Voice table (0x79332c) index 0, topic "Hello". The Voice table is 0 Hello, 1 Idle, 2 Intruder, 3 Thief, 4 Hit, 5 Attack, 6 Flee. The ten "Greeting 0..9" topics are the dialogue window's and are not used here. The INFO is chosen by FUN_004b29e0(topic, base actor, ref, 1) with the normal filters (disposition conditions on an INFO do apply); volume from master and voice settings; subtitle when the option is on. [settled; r8 §1, r52_dialogue §4]
- The speaker check before a line: health >= 0, not in a few states, and a height gate using fSwimHeightScale (0.9); r52_dialogue reads the refusals as the head under water, knocked down or out or fatigue below 0, or a sound already playing on that speaker. [settled; r8 §1, r52_dialogue §4]
- Which Hello INFO: the FIRST in the Hello topic whose filters pass, in stored order (speaker, cell prefix, race, class, faction (+rank, -1 = none), PC faction/rank, sex, disposition >= the INFO's value, then the conditions); no randomness. Detail in the dialogue file. [settled; r9 §"For Wraithguard's Preview"]
- Head turn, idle lines and spacing ask for no cell: the first two go through the active list, the last through the sweep's contacts. No idle line in a weapon stance. [settled; r101_who_is_near] App (5.0.11, `95_wg_play_talk.js` `idleBody`): in.
- fNPCHeadTurn does not exist in this exe. Head tracking is a separate system (`UpdateHeadTracking` 0x46f910, caller 0x56f4d0): range fMaxHeadTrackDistance (0x3db, 400) x the target's scale / the looker's, 3D, outdoors and in interiors that behave like exteriors; other interiors (cell bit test 0x4e2320) also x fInteriorHeadTrackMult (0x3dc, 0.5); nearest target wins; front half-plane only; yaw cap 0.6 and pitch cap 0.8 (sine units); targets with Invisibility or Chameleon >= 75 are skipped, both directions. Unchanged by the Code Patch. [corrected; r58_open §23, r34 §"The rest of the list" over r8 §1 and r9 §"For Wraithguard's Preview" (exterior range assumed 400, which cell gets 0.5 unknown)]
- App (as of r58): `77_wg_ai.js` `greet` has all the greeting conditions; Invisibility and Chameleon come from two Scripts-panel test switches (r27). [settled; r58_open §9, r27 §"Status"]

Sources: [r8](archive/r8.md), [r9](archive/r9.md), [r16](archive/r16.md), [r27](archive/r27.md), [r34](archive/r34.md), [r39_down](archive/r39_down.md), [r42_fight](archive/r42_fight.md), [r46_classes](archive/r46_classes.md), [r52_dialogue](archive/r52_dialogue.md), [r58_open](archive/r58_open.md)

## 5. The target scan and the reactions it picks

### 5.1 The scan (`aiScanForTargets` 0x558bc0)
- Run from 0x52eaa0 every 1.0 s + offset (2.2) for actors that have an AI planner (+0xc8). [settled; r42_fight §1.1, r58_open §17]
- Bails out when: dying or dead (+0xdd 0x12 / 0x13), cannot act (0x527580), paralysis counter (+0x348) > 0, or already engaged (a live target and mode combat with the in-combat bit, mode 9 with bit 20, or modes 5, 6, 0x10). [settled; r42_fight §1.1]
- Every scan also runs the player-notice test: 0x570440 within 2000 units, then `checkIfDetectedByActor` 0x570960 (MWSE `ProcessManager_detectByActor`), which clears flag bits 29-30 and calls the sneak roll `detectSneak` 0x570600 (rolled only for the player; any other target is noticed at once; formula in the crime file). [settled; r42_fight §1.1, r46_mwse, r50_stealth §1.1]
- Candidates: the player first, then every other actor in the active-actor registry; each must be active and enabled (2.5), not the scanner, and NOT in the scanner's ally group (0x521b50). Each goes to the reaction chooser 0x530750. The best score is kept in +0x227 (reset to 0 at each scan start); a candidate's result counts when it scores at least the best, so the last nonzero one wins; the winner becomes the target +0xec. [settled; r42_fight §1.1]

### 5.2 The reaction chooser 0x530750 (H)
- Range gate: the target alive; if the target is not the player and the world has a current interior/cell (DAT_007c67e0+0xac), both must be in the same cell (0x4eb670); 3D distance <= 7168 (a constant). [settled; r8 §3, r42_fight §1.2]
- Four scores, each counting only when >= 100: greet (result 1, 0x530df0, section 4); fight (result 2, 0x530a20, section 6); crime/bounty confront (result 3, 0x531870); avoid (result 4, 0x531d70). Assignment order (a later one overwrites when its score >= the best): avoid, greet, fight, bounty. Last, the target must pass `isTargetAttackable` / IsValidEnemy 0x5588f0 and "notices" 0x570960 (same cell, line of sight, sneak roll; automatic for a non-player observed actor) or the result is cleared. [settled; r42_fight §1.2, r47_review]
- The MWSE name for 0x530750 hides that it picks among the weighted reactions (greet, fight, alarm, avoid-or-look). [settled; r47_review]

### 5.3 What the scan does with the result
- 1 greet -> 0x52f930; 3 confront -> 0x531980 `aiBeginStateArrest`; 4 avoid -> 0x531e70 (mode 4). [settled; r42_fight §1.2, r47_review]
- 2 fight: if the new target is neither the player nor in the player's ally group -> `AddHostilityBetweenGroups`(me, target) and stop (both groups fight; reached only through the special rules of 6.1). If the target is the player or in his group: alert bookkeeping (my group's reason 1 = began the attack, the target's group 0 = responding, unless a member already holds 2, in which case the target's group gets 1), the target's GetAttacked bit (0x20000) is set, then `AddEnemy`(me, target), one-sided (the foe is not made hostile in return). [settled; r42_fight §1.2]
- Whenever the choice was not Idle (greet, fight, arrest or avoid), the scan sets `persistedAIState` (+0xc0) to 0 before it acts. [settled; r48_guards §3]

### 5.4 The bounty confront (result 3)
- 0x531870: only target = player, actor an NPC that can act, not a werewolf, Alarm (+0x35c) non-zero, the guard test 0x52d770 (class id "guard": only guards confront for a bounty), player not invisible and Chameleon < 75, the bounty >= iCrimeThreshold (1176, default 100), and the player byte +0x668 (bounty-suspended) == 0. Score = Alarm + 0.1 x bounty. [corrected; r47_review over r42_fight §1.2, which read 0x52d770 as "a package condition"]
- 0x531980 with threshold iCrimeThresholdMultiplier x iCrimeThreshold (1177 x 1176 = 1000): bounty >= 1000 -> `AddHostilityBetweenGroups` (fight); else the actor is put into the player's enemy list one-sidedly and set to mode 9 (walk up to the player: the arrest dialogue). With a non-player target it only sets the actor's +0xc0 = 1. [settled; r42_fight §1.2, r48_guards §3]

### 5.5 Avoid: bystanders step away (0x531d70, mode 4)
- The weight is 100 when: I am not in combat; my `persistedAIState` (+0xc0) is 0; the target has no Invisibility and Chameleon under 75; my active package (`getActivePackage` 0x564df0) is none, done, or a Wander that is not (distance 0 while the planner holds exactly one package); the target IS in combat (bit 16); the distance (0x53ad70) is under 640; I am not in the target's ally group and not in its enemy list. Otherwise 0. [settled; r42_fight §1.4, r48_guards §3]
- Result 4 -> 0x531e70 -> mode 4 = 0x531f20 "ActorState::Avoid" / `aiActorAvoid`: walks AWAY from the nearest fighter within 640 (the player included); stops with mode 0xff when none is within 640 or there is no line of sight, and then sets +0xc0 = 1. [settled; r39_settle §3, r42_fight §1.4, r48_guards §3]
- So bystanders never join a fight; they step away. [corrected; r39_settle §3, r42_fight §1.4 over r38 (start 1c/1d: "pulls a bystander toward a mode-4 reaction", right that it is no fight, wrong on what mode 4 does)]
- MWSE names 0x531d70 a look-at weighting; the bytes, re-read, match the avoid reading; only the name differs. [settled; r47_review]

### 5.6 The lasting AI state `persistedAIState` (+0xc0): who writes it
- Set to 0 by: the constructor; `startCombat` / AddEnemy 0x530470 (after it stores the position and facing from before the fight; 1 instead when the target is already dead and nothing started); the scan when its choice was not Idle; `aiBeginStateArrest` (player target); `crimeWitnessed`; `aiAfterCombatEnds` (values 0 to 4, section 10). [settled; r48_guards §3, r58_open §15]
- Set to 1 by: `stopCombat` / EndActorCombat 0x558720 (only if it was 0, alive); the end of a step away (`aiActorAvoid` 0x531f20, no fighter left); `aiCancelArrest` (if 0); `aiBeginStateArrest` (not the player); `aiScriptedCasting`; `aiCancelPathingInCombat`. [settled; r48_guards §3]
- Read by the avoid weighting and the greeting. So after one step away an actor does not step away again until a scan finds something to do, it starts a fight, witnesses a crime or arrests the player. [settled; r48_guards §3, r58_open §9]

Sources: [r8](archive/r8.md), [r38](archive/r38.md), [r39_settle](archive/r39_settle.md), [r42_fight](archive/r42_fight.md), [r46_mwse](archive/r46_mwse.md), [r47_review](archive/r47_review.md), [r48_guards](archive/r48_guards.md), [r50_stealth](archive/r50_stealth.md), [r58_open](archive/r58_open.md)

## 6. What starts a fight

### 6.1 The fight score `aiActionFightWeighting` / ComputeFightScoreAgainstTarget 0x530a20 against target T
Tests in order; the first that fires returns:
1. I am in combat (bit 16): if my enemy list is empty, clear the in-combat bit (mode 3 -> 0xff) and go on; if T is in my enemy list -> 100. [settled; r42_fight §1.3]
2. T has Invisibility (+0x34c != 0) or Chameleon (+0x31c) > 74 -> 0. This applies to every target, the player included, and comes AFTER step 1, so a foe already on the enemy list stays hostile. [settled; r8 §3, r16 §1b, r27 §6, r42_fight §1.3]
3. Any member of my ally group other than me: if it is T -> 0; if it is in combat and T is in ITS enemy list -> 100 (join an ally's fight; no distance; works for creatures and NPCs, and NPC-vs-NPC once one side's fight exists). [settled; r42_fight §1.3]
4. Guard rule: T in combat (bit 16) and I am an NPC (+0x228 == 1) whose class id is "guard" (case-insensitive compare, class of my base record): 100 if T is a creature (kind 0) whose group reason is 1 (began the attack) and whose group size is < 2; 100 if T is a werewolf (flag bit 10); 100 if T is the player and the player is a known werewolf (0x56dd20 reads the PCKnownWerewolf global, MACP +0x690, not the transformed flag); 100 if T is the player, my flag bit 20 is clear, the player's bounty is not 0, the bounty-suspended byte +0x668 is set and `CharGenState` ([[0x7c67dc]+0xc0]+0x34) is -1.0, i.e. character creation is over (0x530c07-0x530c26). [corrected; r58_open §17, r48_guards §2.3, r47_review over r42_fight §1.3 (the float's meaning M; "player in werewolf state")]
5. T must be in the player's ally group (the player himself or his followers / escorted, 0x521b50 of the player), else 0 (disassembly 0x530c3c-0x530c4f). [corrected; r42_fight §0, §1.3 over r8 §3 (the score tried against any actor within 7168)]
6. score = Fight (+0x350) as a float; if I am an NPC and T is a werewolf (flag bit 10) or the player is a known werewolf: + iWereWolfFightMod (0x4df / 1247, 100). [settled; r8 §3, r42_fight §1.3, r47_review]
7. If that is non-zero: + iFightDistanceBase (0x49e / 1182, 20) - fFightDistanceMultiplier (0x49f / 1183, 0.005) x 3D distance; when I am flying or swimming (movement bits 13 / 11) the vertical gap (0x53adb0) is subtracted from the distance first. [settled; r8 §3, r42_fight §1.3]
8. If I am not a creature: + fFightDispMult (0x4a1 / 1185, 1.0) x (50 - my disposition), applied even when Fight is 0. The disposition is vfunc +0x10c = 0x4da330, this NPC's disposition toward the PLAYER, even when T is a companion. [settled; r8 §3, r42_fight §1.3]
9. >= 100 -> that score, else 0. [settled; r8 §3, r42_fight §1.3]
- So a spontaneous fight is only an actor against the player or his companions, plus joining an ally's fight (rule 3) and the guard rules (rule 4). Fight 0 with disposition at or below -50 can still reach 100. [settled; r42_fight §0, §1.3]
- The formula and the guard rules are the same in the Code Patch build; the patch's change (0x530ab9) is in the loop over the actor's allies. [settled; r34 §"The rest of the list"]
- App (as of r42): `fightStarts` had no player-group gate (makes NPC-vs-NPC fights the exe never makes); the guard input is the NPC's class id "guard", the werewolf input PCKnownWerewolf (r27, r47_review). The "already my enemy" early 100 is not modeled. [settled; r42_fight §0, r27 §"Status", r47_review]

### 6.2 The disposition the AI uses (`NPC::getDisposition` 0x4da330)
- Used by the fight score, the witness code, the INFO filter, the dialogue window's bar and the services (NPC vfunc +0x10c; `MACH::getNPCDisposition` 0x54dc80). [settled; r16 §1a, r52_dialogue §2]
- computed = the stored disposition (record +0xa8, or the reference's own, plus the actor's running modifier short at +0xcc) + fDispRaceMod (0x467, 5) when the player is the NPC's race + fDispPersonalityMult (0x468, 0.5) x (player Personality - fDispPersonalityBase (0x469, 50)) + fDispFactionMod (0x46a, 5) x reaction x (fDispFactionRankMult (0x46c, 0.5) x rank + fDispFactionRankBase (0x46b, 0.5)), only when the NPC has a faction - fDispCrimeMod (0x46d, 0.01) x the player's bounty (FUN_005688b0) + fDispDiseaseMod (0x46e, -10) when the player has a disease (FUN_0054db80: effect id 0x84 or a source of spell type 2..3) + fDispWeaponDrawn (0x470, -5) when the player's weapon is drawn; then cut to a whole number and clamped to 0..100. [corrected; r52_dialogue §2 over r16 §1a (faction-rank arithmetic unclear, final clamp not seen)]
- Faction reaction and rank: if the player is in the NPC's faction and not expelled, that faction's reaction to itself and the player's rank in it; otherwise the lowest reaction toward a joined faction and the player's rank there; ranks count from 0. [settled; r52_dialogue §2] A joined faction with no entry in the NPC's faction's list is skipped, and on a tie the first in that list wins. [settled; r73_reading_list §1]
- The stored byte: the NPC loader FUN_004d6350 reads NPDT in four sizes (12, 0x14, 0x34, 0xac; other sizes log "Unrecognized NPC data struct"). In the 12-byte (auto-calculated) form the disposition is the byte at offset 2; in the 52-byte form the byte after health / magicka / fatigue; either is clamped 0..100 into record +0xa8. A record with no NPDT holds the constructor's 50 (0x4d5a00; also level 1, Hello, Fight and Flee 30, Alarm 0). [settled; r16 §1a, r88_ai_and_combat §4]
- App (as of r16): the Preview has no player stats, so only the base byte is used; "unknown = 50" is the neutral value of the fight term (50 - disp), not a game default. [settled; r16 §1a]

### 6.3 Creatures, guards and NPCs
- A creature uses the same 0x530a20 (Fight stat, no disposition term, no werewolf mod). It starts on its own only against the player or the player's followers; it attacks another NPC only after a hit or spell on it (0x556f40, 0x516d90 -> 0x556320) or when an ally of it is already fighting that NPC (rule 3). [settled; r42_fight §1.5]
- Guards attack the player for crime through the bounty confront (5.4, fight at bounty >= 1000) or rule 4's pursuit branch; a creature only when it is in combat, began the attack and is alone in its group; they never attack an NPC criminal: the crime code is player-only (0x530fb0 returns unless the offender is the player). A guard whose ally already fights T joins by rule 3. There is no faction call for NPC-vs-NPC. [settled; r39_settle §3, r42_fight §1.5]
- The witness reaction to a crime (0x530fb0, player only): fAlarmRadius (index 0x492, 4096) is only a collection radius (0x5704b0 gathers all NPCs, kind != 0, within it in the same cell). It adds to the witness's Fight a crime value (iFightAttack 0x49c 100, theft value x fFightStealing 0x4a2 0.1, iFightPickpocket 0x4a3 25, iFightTrespass 0x4a4 25, iFightKilling 0x4a5 50; also iFightAttacking 0x49d 50) plus the same distance / disposition expression; at >= 100 the witness starts combat, else the added Fight is rolled back. iFightAlarmMult (0x4a0, 1) has no code xref found. These are Fight and disposition changes, the witness path, not the proximity path. Details in the crime file. [settled; r8 §3, r16 §"Ranked differences", r42_fight §1.5]

Sources: [r8](archive/r8.md), [r16](archive/r16.md), [r27](archive/r27.md), [r34](archive/r34.md), [r39_settle](archive/r39_settle.md), [r42_fight](archive/r42_fight.md), [r47_review](archive/r47_review.md), [r48_guards](archive/r48_guards.md), [r52_dialogue](archive/r52_dialogue.md), [r58_open](archive/r58_open.md)

## 7. Allies and enemies

### 7.1 The ally group (+0x94)
- An actor's ally group is the set of actors that stand together, always including the actor itself (base actor constructor 0x51f970, call at 0x51fa40 -> `ResetAllyGroupToSelf` 0x521c80). [settled; r39_settle §3, r40_combat §4.1]
- `ResetAllyGroupToSelf`(x) 0x521c80: removes x from each other member's list, empties x's list, adds x back. Called from the constructor, from 0x556320 (friendly fire breaks the alliance) and from 0x464fb0 / 0x4650d0 (escort-via-script setup). [settled; r39_settle §3, r40_combat §4.2]
- `MergeAllyGroups`(a, b) 0x521b70: for every member m of a's group, b is added to m's group and m to b's; if b is in m's enemy list it is removed (and m's target cleared if it was b), and the same for m in b's list; at the end b's enemies get a's enemies added (union). b's own other members are NOT pulled in. If the player is in a's group, b also gets `aiCancelArrest` 0x531c30 (clears flag bit 20). Called from the two package target setters 0x534d70 (`AIPackage_setTargetActorAsFriend`) and 0x535730 (`setTargetActorAsFriendIfActive`): when an Escort or Follow package is given its target, the two groups merge. [settled; r39_settle §3, r40_combat §4.2, r46_mwse §"Earlier GUESS_ names", r47_review]
- 0x5648e0 rebuilds the player's group from the active Escort and Follow packages (runtime kinds 2 and 3) when a package changes (from the package event 0x565090). [settled; r39_settle §3, r46_todo §1]
- The player's group is his followers: the travel price (0x619170) multiplies the fare by the number of his group members (not himself) within a distance (companions travel with you). [settled; r39_settle §3]

### 7.2 Joining a fight: `AddHostilityBetweenGroups`(a, b) 0x556320
- Steps: (1) if b is in a's group, a leaves its group (reset to itself). (2) For every ACTIVE member m (2.5) of a's group, the player counted like anyone: m.enemies = m.enemies UNION b's whole ally group (0x47e3c0), then `AddEnemy`(m, b). Exception: when b is the player (+0x228 == 2) and m's script has a local short `OnPCHitMe`, that variable is set to 1 INSTEAD (no enemies, no AddEnemy; the script decides). (3) If a is in b's group, b leaves its group. (4) The same for every active member of b's group against a, with the `OnPCHitMe` exception when a is the player. Steps 3-4 use the groups as left by step 1. [settled; r39_settle §3, r40_combat §4.3]
- The name GUESS_StartGuardResponse was wrong: it is not about guards. [settled; r39_settle §3, r47_review]
- `OnPCHitMe` is only set here; the engine never clears it; there is no OnPCAttack. [settled; r42_fight §6]
- Callers: the weapon hit 0x556f40, the harmful spell hit 0x516d90, and the scan 0x558bc0 (a fight result against a target not in the player's group). [settled; r39_settle §3, r40_combat §4.3, r42_fight §1.2]

### 7.3 `AddEnemy` / `startCombat`(m, e) 0x530470
- A dead m only clears its target when it was e. Otherwise: flags in-combat (+0x10 bit 16), appends e to m's enemy list if absent, creates the combat controller (+0x1c0) if missing, applies constant-enchantment effects, says the NPC attack voice line (0x528f80(5) for an NPC), sets the target to e only if m had none, and (with sight) records the position and facing from before the fight. Members only unioned in 7.2 are put on lists, not made in-combat. [settled; r40_combat §4.3, r48_guards §3]

### 7.4 When a hit is hostile
- 0x556ed0 is the "is this blow hostile" gate. Player attacker, non-player victim: victim in the attacker's group -> hostile only from the fourth blow (friendly-fire counter +0x36e: counts 0, 1, 2 tolerated; above that hostile at once); not in the group -> hostile. Anyone else (NPC attacker, or the victim is the player): hostile iff the victim is already in the attacker's enemy list. The counter is reset by 0x558720 and 0x556ed0. [settled; r39_settle §3, r40_combat §4.3]
- When hostile and (attacker not in combat OR victim not in combat), 0x556f40 calls `AddHostilityBetweenGroups`(attacker, victim). [settled; r40_combat §4.3]

### 7.5 The group's start-combat reason
- 0x556de0 stores a reason per ally group (the "group alert state"): 0 responding to an attack, 1 began the attack, 2 arresting the player, 3 a friend was killed, 255 none. [corrected; r58_open §17 over r47_review (2 crime, 3 murder) and r42_fight §1.2 (2 = crime state)]
- `aiCancelArrest` sets the reason of its whole group to invalid. [settled; r48_guards §2.2]

Sources: [r39_settle](archive/r39_settle.md), [r40_combat](archive/r40_combat.md), [r42_fight](archive/r42_fight.md), [r46_mwse](archive/r46_mwse.md), [r46_todo](archive/r46_todo.md), [r47_review](archive/r47_review.md), [r48_guards](archive/r48_guards.md), [r58_open](archive/r58_open.md)

## 8. Fleeing

### 8.1 The flee score (0x538d60)
- Needs a target (+0xec) and the controller-side short at actor +0x24 == 0, else 0. Flee = +0x354. If Flee >= 100: score = Flee (no distance term). Else f = fAIFleeFleeMult (0x4c7 / 1223, 1.0) x Flee + (1 - health / max health) x fAIFleeHealthMult (0x4c6 / 1222, 10.0) (health fraction by FUN_004012b0 on +0x2b4). Special case: an NPC whose foe is a werewolf (flag bit 10) and whose level < iWereWolfLevelToAttack (0x4de / 1246, 20) uses f = iWereWolfFleeMod (0x4e0 / 1248, 100). f == 0 -> 0; else score = iFightDistanceBase - fFightDistanceMultiplier x 3D distance + f. [settled; r8 §2, r42_fight §2.1]
- iFlee (0x4a6, default 0) has no code xref. [settled; r8 §2]

### 8.2 When flee is chosen (ChooseCombatAction 0x538f00)
- The flee score counts only when >= 100. Mode 7 (flee) is chosen when it is STRICTLY greater than both the best weapon score and the best attack-spell score (not the fight-start score). [settled; r8 §2, r42_fight §2.2]
- Werewolf: if the flee score is > 100 (strictly) it is chosen even when it does not win, whenever the player is in werewolf state and I am not a creature, or the player's flag bit 10 is set: an NPC always flees a werewolf player once its score exceeds 100 (the flee rule uses the werewolf flag). [corrected; r42_fight §2.2, r47_review over r8 §2 (which had it falling to fight instead)]
- Otherwise the weapon / spell / unarmed mode is picked (3 when there is no weapon). The decision is taken when the controller mode is 0 or on the 3-second pulse (section 9), so a fighter re-weighs flee against fight at least every 3 s with its current health and distance. [settled; r42_fight §2.2, §4]

### 8.3 Where it flees to (0x549da0)
- Each combat tick in mode 7: says Voice line 6 "Flee" once (bit 6 of +0x374; the first time it flees). [settled; r8 §2, r42_fight §2.3, r52_dialogue §4]
- Threat distance d = 3D centre distance minus half of each body's size (0x53add0). [settled; r8 §2, r42_fight §2.3]
- Run: pick a random node of the cell's path grid (rand % node count; exterior nodes offset by the cell grid) and start path travel to it (0x530040: builds the path object in +0x1bc, sets mode 6); no grid, or the path fails (0x545100) -> turn directly away (0x5266d0 with the "away" flag: vector self - threat, 15 degrees) and set run-forward (0x201): it runs, at normal run speed. The node is picked once per flee leg (when mode is not 6); in mode 6 it keeps following the path. [settled; r8 §2, r42_fight §2.3]
- Stop threshold T: base b = fCombatDistance (1204, 128), x (1 + fCombatDistanceWerewolfMod 0.3) when the threat is a werewolf; reach r = GetAttackReach(threat) (weapon reach, bare hand fHandToHandReach, ranged or spell >= 1000); if r < b then r = r x b; if r >= 1000, infinite. At d >= T movement stops (0x530390(0) in path mode, else 0x561a20) but the actor stays in mode 7, standing out of the foe's melee reach. Against a ranged or spell threat it never stops. [settled; r42_fight §2.3]
- 0x549da0 does not read fFleeDistance. [corrected; r42_fight §0, §2.3 over r8 §2 (flee stops at fFleeDistance 3000 in the movement routine)]

### 8.4 When it stops fleeing
- a. In path mode (+0xdc == 6) with the in-combat bit, controller mode 7 and a target: if the distance to the foe > fFleeDistance (0x502 / 1282, 3000) AND there is no line of sight, the controller mode is cleared to 0 and the path dropped (0x52eaa0 case 6). That is the only use of fFleeDistance found. [corrected; r42_fight §0, §2.4 over r8 §2]
- b. DropStaleCombatMode / `checkActionPossible` 0x539410 case 7: Flee 0 with a valid foe -> mode 7 drops to 0 at once; with Flee != 0 it is kept until a re-decision. [settled; r42_fight §2.4, r50_stealth §2]
- c. 0x54a7a0: no valid enemy in my list, but the player is in combat and I am in HIS enemy list -> the player becomes my target and the mode is forced to 7 (a hunted actor with no foe of its own runs from the player). [settled; r42_fight §2.4]
- d. Re-decision on the 3 s pulse: flee score < 100 (health back, or the distance term fell: below Flee 100 the score falls 0.005 per unit) or no longer above the weapon and spell scores -> another mode. [settled; r42_fight §2.4]
- e. The fight ends (EndActorCombat 0x558720): the flee stops with it. With Flee >= 100 the score is Flee at any distance, so such a flee ends only through a, b, c or e. [settled; r42_fight §2.4]
- How a, b and d combine in play was not checked. [open (M); r42_fight §2.4]

Sources: [r8](archive/r8.md), [r42_fight](archive/r42_fight.md), [r47_review](archive/r47_review.md), [r50_stealth](archive/r50_stealth.md), [r52_dialogue](archive/r52_dialogue.md)

## 9. The 3-second re-decision pulse
- The process manager's byte +0x19 ([[[0x7c67dc]+0x5c]+0x24]+0x19) is written every frame by `calculateMovement` 0x56f250 from the poll of the 3.0 s timer (0x53a460 on 0x7cfb38): 1 for exactly one frame every 3.0 s of summed frame time, else 0; the same frame for every actor. [settled; r42_fight §4, r58_open §17]
- Its only reader, RunCombatTick 0x559120 (at 0x5591cc), then calls ChooseCombatAction for EVERY actor in combat, besides when the controller mode is 0. So weapon / spell / flee, buffs and heals are re-chosen every 3 s; the buff branches (levitate, sanctuary, shield, chameleon, invisibility) r40 called nearly unreachable are reachable every 3 s in modes 1-5 and 7. The target choice is unaffected (`selectAttackableHostile` 0x549fb0 runs every tick). [corrected; r42_fight §0, §4 over r40 (Q2: "nearly unreachable")]
- App (as of r58): the 3 s pulse is already modeled. [settled; r58_open §17]

Sources: [r42_fight](archive/r42_fight.md), [r58_open](archive/r58_open.md)

## 10. After a fight: back to the post
- `aiAfterCombatEnds` 0x52f010 runs on the lasting state (+0xc0, 0 to 4), which the end of a fight leaves at 1:
  - 1: waits until the weapon or spell stance is put away. A Travel, Escort or Follow package just goes on (state 0). For Wander, Activate or no package: if it already stands where it stood when the fight began, 4, else 2.
  - 2: turns toward that spot, 15 degrees a frame. 3: walks there (the run bit cleared), turning as it goes.
  - 4: turns to the heading it had, takes back the state it was in before the fight, state 0.
  [settled; r58_open §15, r48_guards §3]
- The spot and heading are those stored when it started to greet or fight from state 0 (by `startCombat` 0x530470); without one, its start position. [settled; r58_open §15, r48_guards §3]
- Turns: 15 degrees a frame, and the last step snaps (0x5266d0). [settled; r58_open §17]
- App (as of r58): `73_wg_scripts.js` `combatEnd` clears the fight and the actor stays where it is: the walk back is missing (OPEN.md later lists it as in the Preview, `backToPost`). [settled; r58_open §15, OPEN.md]

Sources: [r48_guards](archive/r48_guards.md), [r58_open](archive/r58_open.md)

## 11. Can an actor reach a point (`canReachPosition` 0x528630)
- True for the zero vector and for the actor's own position. False when actor flag bit 1 (+0x10) is set: a non-player that ran into a static this frame. [settled; r50_stealth §2, r88_ai_and_combat §2]
- False for an actor whose base fails the predicate at vfunc [10] (M: cannot swim) when the point is under water deeper than a quarter of the actor's height. [open (M) on the predicate; r50_stealth §2]
- An actor neither flying (bit 13) nor swimming (bit 11) is answered true early for movement bit 14, for behavior state 6, and, outside states 3, 5 and 9, for an unfinished package that uses the path planner. [settled; r50_stealth §2]
- Else `canStandAtPosition` 0x528440: a ray from the point raised by the actor's height, downward for fFallDamageDistanceMin, finds collision the actor can stand on; or, in an exterior, the land is within fFallDamageDistanceMin of the point's height and its normal is a stable slope (under water only for an actor that swims or water-walks). It is not a path search: no path grid, no distance limit. [settled; r50_stealth §2]
- Caller: `isTargetAttackable` 0x5588f0 (with `canMoveToProjectedPosition` 0x53b6e4), last in its chain. `isTargetAttackable` is asked by the arrest walk (0x531b31, sneak test on: false means state 3, fight), the look (0x5309d2, off), the combat target choice `selectAttackableHostile` 0x549fb0 (sneak test on, the nearest attackable hostile within 4000), `checkActionPossible` 0x539410, `aiCancelPathingInCombat` 0x5303f9, `cancelPathingMovement` 0x52fbe7, `isAnyTargetAttackable` 0x558b7b and the pursuit update 0x576c39. [settled; r50_stealth §2]

Sources: [r50_stealth](archive/r50_stealth.md)

## 12. Actor movement speed

### 12.1 GMST defaults (exe table)
| GMST | idx | default |
|---|---|---|
| fMinWalkSpeed / fMaxWalkSpeed | 0x3b9 / 0x3ba | 150 / 300 |
| fMinWalkSpeedCreature / fMaxWalkSpeedCreature | 0x3bb / 0x3bc | 5 / 300 |
| fEncumberedMoveEffect | 0x3bd | 0.75 |
| fBaseRunMultiplier | 0x3be | 1.5 |
| fAthleticsRunBonus | 0x3bf | 1.5 |
| fSwimWalkBase / fSwimWalkAthleticsMult | 0x3c7 / 0x3c9 | 0.5 / 0.02 (r9: no code reads them; see 12.3) |
| fSwimRunBase / fSwimRunAthleticsMult | 0x3c8 / 0x3ca | 0.5 / 0.1 |
| fMinFlySpeed / fMaxFlySpeed | 0x3cf / 0x3d0 | 5 / 300 |
| fSneakSpeedMultiplier | 0x4af | 0.5 |
| fWereWolfRunMult | 0x4d5 | 1.5 (see 12.5) |

All "x 0.01" constants are 0.01 (0x746918, 0x746608). [settled; r9 §"GMST defaults (exe table)"]

### 12.2 Walk
- NPC and player walk W (vfunc +0xb4; `calcNPCWalkSpeed` 0x526f70, also in three vtables 0x74ac00, 0x74af20, 0x74b228): base = fMinWalkSpeed + (fMaxWalkSpeed - fMinWalkSpeed) x Speed x 0.01; W = base x (1 - fEncumberedMoveEffect x burden / capacity) (the constant at 0x746470 is 1.0), then x fSneakSpeedMultiplier if the sneak flag is set, clamped >= 0. The unpatched game has no race term (0x526f70-0x527044). [corrected; r33 over r16 §2 and r9 §"Formulas" (a race-weight divisor read in the patched exe)]
- The divisor is Code Patch fix 73, in /Morrowind.exe only: the walk is divided (FDIVP at 0x527009, call 0x527004 -> 0x745900 -> FUN_004a7ec0) by the race float at race +0xd0 + sex x 4 (1.0 for any other index). The RACE loader FUN_004a7920 copies the 0x8c-byte RADT to race +0x50: 7 skill pairs (56 bytes), 8 attributes x 2 sexes (64 bytes), then Height M (+0xc8, FUN_004a7ea0, used by head tracking), Height F (+0xcc), Weight M (+0xd0), Weight F (+0xd4), flags. So the patch divides by RACE WEIGHT. [settled; r16 §2, r32 §"Checked in Ghidra", r33, r40_mcp_a §C]
- Why the patch divides: in both builds the actor's scene matrix is scaled by race weight and height (0x4e8450), and the step code takes its directions, and the root motion, through that matrix: every pace, fly and swim too, is x race weight. (0x524033, named here before, sizes a water ripple.) The Code Patch says the net in the unpatched game is that heavier races move faster (Bosmer about 95%, Orcs up to 135%); the patch cancels it. [settled; r88_ai_and_combat §1 over r32 §"Checked in Ghidra", r33, r40_mcp_a §C]
- App (as of r33): `77_wg_ai.js` `speeds` multiplies walk by the race weight (the unpatched net: heavier races faster); `scene_scripts` feeds the RADT weights per sex (`races`, `actor_race`). Vanilla weights are about 0.7 to 1.3. [settled; r33, r16 §"Status"]
- Creature walk (0x55aaf0): W = fMinWalkSpeedCreature + (fMaxWalkSpeedCreature - fMinWalkSpeedCreature) x Speed x 0.01, clamped >= 0, but 0 if burden > capacity. No encumbrance scaling, no sneak factor, no race divisor. [settled; r9 §"Formulas", r16 §1e, r16 §2]

### 12.3 Run, swim, fly
- Run (FUN_00527050): R = (fBaseRunMultiplier + fAthleticsRunBonus x Athletics x 0.01) x W (W already holds the encumbrance and sneak factors). [settled; r9 §"Formulas"]
- Swim, not running (FUN_005270b0): (fSwimRunBase + fSwimRunAthleticsMult x Athletics x 0.01) x W x (1 + S x 0.01), S = the swim magnitude at +0x32c. Swim, running (FUN_00527130): the same swim factor x (1 + S x 0.01) x R. So fSwimWalkBase / fSwimWalkAthleticsMult are dead; the "Run" pair serves both swim cases. [settled; r9 §"Formulas"]
- r45_magic §5.1 had given swim-walk the Walk pair; nothing pushes 0x3c7 or 0x3c9. [corrected; r69_open_rows §7 over r45_magic §5.1]
- Fly / levitate (FUN_005271f0): f = Speed x 0.01 (+ levitate magnitude at +0x334 x 0.01 when > 0); speed = (1 - fEncumberedMoveEffect x burden / capacity) x ((fMaxFlySpeed - fMinFlySpeed) x f + fMinFlySpeed), clamped >= 0. Flying creatures use the same function. [settled; r9 §"Formulas", r16 §1f]
- Worked example (defaults, no burden, Speed 50, Athletics 50, no race term): W = 225; run = (1.5 + 0.75) x 225 = 506.25; swim factor 0.55; swim-walk = 0.55 x 225 x (1 + S / 100). [settled; r9 §"Formulas"]
- App (as of r16): the body (`71_wg_walk.js`) matches the fly formula; its fallback fMaxFlySpeed 50 (OpenMW's) differs from the exe's 300 (the load order's value is read when present). [settled; r16 §1f]

### 12.4 The speed dispatcher and the over-encumbered stop
- FUN_0053e1a0 (AI / controller; FUN_00548d20 is a near copy, cdecl): 0 if no actor or capacity < burden (strictly: equal still moves; NPCs and creatures alike). Then on the movement word (+8): bit 13 fly -> 0x5271f0; else bit 11 swim -> run bit ? 0x527130 : 0x5270b0; else bit 9 run -> 0x527050; else bit 8 walk -> W; else 0. Sneak (bit 10) is used only inside the NPC walk. FUN_00548d20 calls the fly function but ignores its result (a bug or unused path). [settled; r9 §"Formulas", r16 §1e]
- App (as of r16 Status): `speeds` returns all-1 paces with `stopped:true` when burden is strictly above capacity, NPC and creature. [settled; r16 §"Status"]

### 12.5 Animation rate
- `movementAnimAndUpdate` 0x540a90 (older name ApplyActorAnimationSlotRequests): rate (anim +0x4d8) = actor speed / the group's reference speed x scale, clamped 0..10; x 0.75 first when neither the forward nor the back flag is set (strafing); x fWereWolfRunMult when the werewolf bit (+0x10 bit 10) is set, running and not flying. Details in the animation file. [settled; r9 §"Formulas", r52_anim §2]
- fWereWolfRunMult is read twice: in this animation rate (0x540d19), and in the move itself (0x53e373) for the player only (actor kind 2), in werewolf form, running, neither swimming nor flying. [corrected; r69_open_rows §7 over r9 §"Formulas" (the rate alone)]

### 12.6 No keep-room radius
- There is no GMST or constant for actor-to-actor separation in the AI: flee measures centre distance minus half of each actor's bounding size, and the movement integrator FUN_0053e270 collides against the actors' own bounds. A fixed 56 radius is not the game's. [settled; r16 §1d, r71_theft_and_stairs §4]
- Actor against actor (0x5511d0) is a slide along the other's box; nobody is pushed. An NPC meeting another nearly head on has the normal turned a
  little sideways, so it goes round. After hitting a wall an NPC turns along it for 0.25 s + 50 / its speed (0x548af0). [settled; r71_theft_and_stairs §4]
- A follower that meets another actor at once gets a side step (0x5536a0) along the contact's normal, flat, as long as the way from its box's nearest face centre to the plane
  of contact (within 1 unit of each other: 0.75 x its flat distance to that centre). A counter allows them: up 2 for each companion brought through a door (0x45c9b0), down 1
  for each. [corrected; r116 §4 over r115 §7 (a number a frame)]
- App (as of r16): `ROOM:56` in `77_wg_ai.js` is the Preview's own constant. [settled; r16 §1d]

Sources: [r9](archive/r9.md), [r16](archive/r16.md), [r32](archive/r32.md), [r33](archive/r33.md), [r40_mcp_a](archive/r40_mcp_a.md), [r45_magic](archive/r45_magic.md), [r52_anim](archive/r52_anim.md),
[r69_open_rows](archive/r69_open_rows.md), [r71_theft_and_stairs](archive/r71_theft_and_stairs.md)

## 13. Encumbrance
- Capacity: `RecomputeActorCapacity` 0x527bc0 (the actor's stat-changed recompute) sets the encumbrance object's max (+4) to fEncumbranceStrMult (0x438, default 5) x CURRENT Strength (+0x254, fortify and drain counted), whenever Strength changes. The NPC init FUN_0054ccc0 does the same from the record's base Strength. The same in the Code Patch build (its changes there are to maximum magicka and a creature's fatigue, fix 124). [settled; r16 §4, r27 §5, r34 §"The rest of the list"]
- Burden (the object's current value, +8): FUN_0049a080 sums, over the inventory, each entry not flagged deleted (bit 5 of the item flags), the item's weight (vfunc +0x9c) x |count|. The NPC init stores it as the starting burden. [settled; r16 §4]
- Feather (effect 8, handler 0x45f5c0) lowers and Burden (effect 7, handler 0x45f490) raises the current burden by the magnitude, on top of the inventory sum, once, undone at expiry; Burden can push it past capacity. [corrected; r45_magic §2, §5.1 over r27 §5 (Burden assumed to mirror Feather)]
- The fraction used everywhere (speed, jump, a swing's fatigue, block): FUN_004012b0 = current / capacity, 1.0 when capacity is 0. [settled; r16 §4]
- App (as of r27): burden = inventory sum + Burden - Feather (not below 0), capacity = fEncumbranceStrMult x (Strength + change, not below 0), from abilities, race abilities, worn constant enchantments, runtime AddSpell / RemoveSpell and Cast / ExplodeSpell spells; an auto-calculated NPC with no stats is never stopped. [settled; r27 §"Status", r16 §"Status"]

Sources: [r16](archive/r16.md), [r27](archive/r27.md), [r34](archive/r34.md), [r45_magic](archive/r45_magic.md)

## 14. Auto-calculated NPCs
- `NPCBase::calcActorAutoSpells` 0x4d78f0 works out the numbers, then picks the spells; `resolveInternalIDs` 0x4d7120 calls it (from 0x4d7d52) for a record with the auto-calculate flag. L = level - 1. [settled; r52_services §11]
- Attributes: the race's for the sex, +10 if the class favors it, plus for each skill it governs L (major), L x 0.5 (minor) or L x 0.2. At most 100, halves rounded to even, stored as a byte. [settled; r52_services §11]
- Skills: L + 30 (major), L + 15 (minor) or L x 0.1 + 5; in the class's specialization a further L x 0.5 + 5; plus the race's bonus. At most 100, rounded the same way. [settled; r52_services §11]
- Health: (Strength + Endurance) >> 1 plus L x (4, or 5 with Endurance favored; +1 for a combat class, -1 for a magic one). Magicka: trunc(Intelligence x fNPCbaseMagickaMult) (fPCbaseMagickaMult for the player). Fatigue: Strength + Willpower + Agility + Endurance. [settled; r52_services §11]
- Reputation: 0 without a faction, else iAutoRepFacMod x (rank + 1) + iAutoRepLevMod x L in a byte; it replaces the record's. Services: the class's. [settled; open (M) on the two GMST names, by their place in the table; r52_services §11]
- Spells (0x4aa850, 0x4aa910, 0x4aac00, 0x4acb90): the record's own list is emptied; then every SPEL in load order (not deleted, type 0) qualifies for an NPC when: auto-calculated (SPDT flag 1); cost x iAutoSpellTimesCanCast at most its magicka; not among the race's spells; each attribute or skill effect (effect table flags 2 and 1, 0x747d88) has that value at least iAutoSpellAttSkillMin. Its school: that of the effect with the least 2 x skill - effect cost (0x4aa700), the first of equals. Chance = 2 x that school's skill - the spell's cost + Willpower / 5 + Luck / 10, at least fAutoSpellChance; 100 for "always succeeds". Up to iAutoSpell<School>Max per school; past that only one dearer than the school's cheapest is taken and that cheapest goes, and the new cheapest is searched for in the whole list, not the school's. The player's branch differs (start spells, fAutoPCSpellChance, one count iAutoPCSpellMax). [settled; r52_services §11]
- App (as of r52): `ordercore::autocalc` (and `::spells`) feeds the services windows and the viewer's scene (fight, AI, auto-equip). [settled; r52_services §11]

Sources: [r52_services](archive/r52_services.md)
