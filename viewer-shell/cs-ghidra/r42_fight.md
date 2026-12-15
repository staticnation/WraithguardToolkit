# r42: NPC/creature fight start, flee, combat flags, the re-decide pulse (unpatched Morrowind.Original.exe, 2026-12-14)

Read only in Ghidra (decompile + disassembly of 0x530a20, 0x549da0, 0x52eaa0; no change made). Facts only, my own words.
Confidence: H = read directly in code, M = one link inferred, L = partial. GMST index = hex the code passes (names from gmst_names.txt).
Actor offsets: +0x228 kind (0 creature, 1 NPC, 2 player), +0x350 Fight, +0x354 Flee, +0x35c Alarm, +0x10 flag word (bit 16 in combat, bit 10 werewolf), +0xdc AI mode (3 combat, 4 avoid, 6 path-travel, 9 pursue/arrest), +0x1c0 combat controller (+0x28 its mode: 1 melee, 2 ranged, 3 unarmed, 4 touch spell, 5 target spell, 6 summon, 7 flee, 8 self spell, 9 potion, 10 enchanted item).

## 0. Corrections to older notes (read first)
1. **NPC vs NPC never starts by proximity.** r8/r38 said the fight score is tried against any actor within 7168. In 0x530a20 the score (Fight + distance + disposition) is only computed when the TARGET is in the PLAYER's ally group (the player himself or his followers/escorted); every other target returns 0 at that point (disassembly 0x530c3c-0x530c4f, H). So spontaneous fights are: hostile actor vs the player or the player's companions, plus the special rules in 1.3 (joining an ally's fight, guards). The Preview's `fightStarts` has no such gate.
2. **fFleeDistance (3000) does not end a flee in the flee-movement routine.** 0x549da0 never reads index 0x502 (H, full disassembly). It is read in exactly one place found: the path-travel state (mode 6) in 0x52eaa0 (see 2.4). r8/r38 "a flee ends at fFleeDistance" is only half right.
3. **The "re-decide" byte has a writer** (section 4): a 3-second pulse. r40 Q2 "nearly unreachable" buff branches (levitate/sanctuary/shield/chameleon/invisibility) are therefore reachable every 3 s in modes 1-5 and 7.
4. The werewolf exception in ChooseCombatAction goes the other way from r8: see 2.2.

## 1. Q1: an unscripted actor starts a fight with another actor

### 1.1 The periodic check (H)
- 0x52eaa0 RunActorStateMachine, once per actor per frame, for actors that have an AI package manager (+0xc8): accumulates frame time in +0xa8; when it reaches (+0xac + 1.0) s it resets and calls the scan 0x558bc0 (then 0x524e40, the NPC light-equip step). So the period is 1.0 s plus a per-actor offset in +0xac (writer of +0xac not traced, L-M; r39_settle wrote the same).
- 0x558bc0 (scan) bails out when: dying/dead state (+0xdd 0x12/0x13), cannot act (0x527580), paralysis counter (+0x348) > 0, or it is already engaged (has a live target and mode is combat with the in-combat bit, mode 9 with bit 20, or modes 5, 6, 0x10). It also (every scan) runs the player-notice test (0x570440 within 2000 units, then 0x570960 which clears flag bits 29-30 and rolls sneak detection, M on purpose).
- Candidates: the player first, then EVERY other actor in the active-actor registry list ([[0x7c67dc]+0x5c]+0x24, list at +4, guarded by the critical section at +0x1c). A candidate must be active/enabled (flag bit 2 set, reference not disabled), not the scanner, and NOT in the scanner's ally group (0x521b50).
- Each candidate goes to 0x530750 (reaction chooser). The last nonzero result wins; the winner becomes +0xec (target) and its score (ftol, byte) is kept in +0x227 as "best so far" (a candidate must score at least the best). A reset of +0x227 to 0 happens at each scan start.

### 1.2 0x530750 (reaction chooser; H)
Range gate: target alive; if target is not the player and the world has a current interior/cell (DAT_007c67e0+0xac) the two must be in the same cell (0x4eb670 compare); 3D distance <= 7168 (constant). Then four scores (each counts only if >= 100, else 0):
- greet (result 1): 0x530df0 (only for the player as target, mode not 0xc/0; Hello stat, iGreetDistanceMultiplier; r8 settled).
- crime/bounty confront (result 3): 0x531870, only target = player, actor NPC, can act, not werewolf, Alarm stat (+0x35c) non-zero, a package condition 0x52d770, player not invisible and Chameleon < 75, the global "bounty" value >= iCrimeThreshold (1176, 100), and a player flag byte +0x668 == 0: score = Alarm + 0.1 x bounty. Result 3 calls 0x531980 with threshold iCrimeThresholdMultiplier x iCrimeThreshold (1177 x 1176 = 1000): bounty >= 1000 -> AddHostilityBetweenGroups (fight); else the actor is put into the player's enemy list one-sidedly and set to mode 9 (walk up to the player = arrest dialogue). Not the player as target: sets the actor's "idle flag" +0xc0 = 1 and nothing else.
- fight (result 2): 0x530a20, section 1.3.
- avoid (result 4): 0x531d70, section 1.4.
Priority order of assignment (later ones overwrite when score >= best): avoid, greet, fight, bounty. Finally the target must pass IsValidEnemy (0x5588f0) and "notices" (0x570960: same cell, line of sight, sneak roll; for a non-player observed actor the roll is automatic, r39_settle 7) or the result is cleared.
What the scan does with the result (0x558bc0): 1 greet 0x52f930; 3 confront 0x531980; 4 avoid 0x531e70;
2 fight: if the new target is neither the player nor in the player's ally group -> AddHostilityBetweenGroups(me, target) and stop (a plain NPC-vs-NPC/creature fight: both groups). If the target is the player or in his group: alert state bookkeeping (my group alert 1 = aggressor, target's group alert 0 = assaulted, unless a member already holds 2 = crime state, in which case the target's group gets 1), set the target's GetAttacked bit (0x20000), then AddEnemy(me, target) (one-sided: the foe is not made hostile in return).

### 1.3 The fight score 0x530a20 against target T (H; GMST names resolved)
Order of tests, first that fires returns:
1. I am in combat (bit 16): enemy list empty -> clear in-combat bit (and mode 3 -> 0xff) and continue; T in my enemy list -> 100.
2. T has Invisibility (+0x34c != 0) or Chameleon (+0x31c) > 74 -> 0. (Hidden targets are not picked up. Note this comes AFTER step 1, so a foe already on the enemy list stays hostile.)
3. Any member of my ally group other than me: if it is T -> 0; if it is in combat and T is in ITS enemy list -> 100 (join an ally's fight; distance-free; works for creatures and NPCs and for NPC-vs-NPC once one side's fight exists).
4. Guard rule: T in combat (bit 16), I am an NPC (+0x228 == 1) whose class id is "guard" (case-insensitive string compare, class of my base record): 100 if T is a creature (kind 0) whose group alert state is 1 (aggressor) and its group size < 2; 100 if T is a werewolf (flag bit 10); 100 if T is the player in werewolf state; 100 if T is the player, my flag bit 20 is clear, the player has a bounty, player byte +0x668 is set and a player float at [[0x7c67dc]+0xc0]+0x34 equals -1.0 (crime-pursuit state, M on the meaning of the float).
5. T must be in the player's ally group (0x521b50 of the player), else 0. (The gate of correction 1.)
6. score = Fight (+0x350) as float; if I am an NPC and T is a werewolf (flag bit 10) or the player in werewolf state: + iWereWolfFightMod (1247, 100).
7. If that is non-zero: + iFightDistanceBase (1182, 20) - fFightDistanceMultiplier (1183, 0.005) x 3D distance (for me flying/swimming - flag bits 11/13 of the movement word - the vertical gap helper 0x53adb0 is subtracted from the distance first).
8. If I am not a creature: + fFightDispMult (1185, 1.0) x (50 - my disposition), where the disposition is vfunc +0x10c = 0x4da330, i.e. THIS NPC's disposition toward the PLAYER (race match, personality, bounty, faction/rank, crime) and not toward T. This term applies even when Fight is 0.
9. >= 100 -> that score, else 0.
So for a companion target the disposition is still taken toward the player. Fight 0 with disposition below ~0 can still reach 100 (50 - disp >= 100 needs disp <= -50).

### 1.4 Avoid (0x531d70, H): the opposite of joining
Score 100 when: I am not in combat, my idle flag (+0xc0) is 0, T has no invisibility and Chameleon <= 74, my package check (0x564df0 on +0xc8) does not forbid it, T IS in combat (bit 16), T is within 640 units of me, T is not in my ally group and I am not in T's enemy list. Result 4 starts mode 4 (ActorStateAvoid): walk away from the nearest fighter within 640 (0x531f20; includes the player), stops with mode 0xff when none within 640 or no line of sight. So bystanders never join; they step away. (Matches r39_settle 3.)

### 1.5 Creatures attacking NPCs; guards attacking criminals
- A creature uses the same 0x530a20 (Fight stat, no disposition term, no werewolf mod since mod applies to NPCs only). It starts on its own only against the player or the player's followers. It attacks any other NPC only after a hit/spell on that NPC (0x556f40, 0x516d90 -> 0x556320 AddHostilityBetweenGroups) or when an ally of it is already fighting that NPC (rule 3).
- Guards: rule 4 above. Guards attack the player for crime through the bounty path (1.2 result 3, 1000 threshold) or rule 4's pursuit state; they attack a creature only if it is in combat and flagged aggressor with its group alone; they do not attack an NPC criminal (crime code is player-only: 0x530fb0 returns unless the offender is the player; r39_settle 3). A guard whose ally is already fighting T joins by rule 3.
- Witness reaction to a crime (0x530fb0, r8): player-only; fAlarmRadius (1170? the 4096 value, index 0x492) is a collection radius: 0x5704b0 gathers all NPCs (kind != 0) within it in the same cell.
Confidence: all H except the exact meaning of the player float in rule 4 (M) and of the +0xac scan offset (L-M).

## 2. Q2: flee

### 2.1 The flee score (0x538d60, H, matches r8)
Needs a target (+0xec) and the controller-side short at actor +0x24 == 0 (else 0). Flee stat = +0x354. If Flee >= 100: score = Flee (no distance term). Else f = fAIFleeFleeMult (1223, 1.0) x Flee + (1 - health/max) x fAIFleeHealthMult (1222, 10); NPC whose foe is a werewolf and whose level < iWereWolfLevelToAttack (1246, 20): f = iWereWolfFleeMod (1248, 100). f == 0 -> 0; else score = iFightDistanceBase - fFightDistanceMultiplier x distance + f. Counts only if >= 100 (ChooseCombatAction nulls it below 100).

### 2.2 When flee is chosen (ChooseCombatAction 0x538f00 tail, H)
Mode 7 (flee) is selected when the flee score (>= 100) is STRICTLY greater than both the best weapon score and the best attack-spell score. In addition, if flee > 100 (strictly) it is chosen even when it does not win, whenever (the player is in werewolf state and I am not a creature) or the player's flag bit 10 is set: an NPC always flees a werewolf player once its score exceeds 100 (r8 had it reversed, M-H: read from the compiled branch, the label for the flee case is reached). Otherwise the pick is the weapon/spell/unarmed mode (3 when there is no weapon).
The decision is taken when the controller mode is 0 or on the 3-second pulse (section 4): so a fighter re-evaluates flee/fight at least every 3 s with its CURRENT health and distance; a mid-fight health drop flips it within 3 s.

### 2.3 Where it flees to (0x549da0, H)
Each combat tick in mode 7: says Flee voice line (index 6) once; threat distance d = 3D centre distance minus half of each body height (0x53add0). If d < T it runs; if d >= T it stops (below).
Run: pick a random node of the cell's path grid (rand % node count; exterior nodes offset by the cell grid), start path travel to it (0x530040: builds the path object in +0x1bc, sets AI mode 6); no path grid or the path fails (0x545100) -> turn directly away from the threat (0x5266d0, 15 degrees) and set run-forward. The node is picked once per flee leg (when mode is not 6); in mode 6 it keeps following the path.
Stop threshold T = (threat's attack reach) scaled: base b = fCombatDistance (1204, 128), x (1 + fCombatDistanceWerewolfMod 0.3) if the threat is a werewolf; reach r = GetAttackReach(threat) (weapon reach, bare hand fHandToHandReach, ranged/spell >= 1000); if r < b then r = r x b; if r >= 1000 then r = infinity. d >= r: movement is stopped (0x530390(0) when in path mode, else 0x561a20) but the actor stays in mode 7 (stands still out of the foe's melee reach). Against a ranged or spell threat T is infinite, so it never stops.

### 2.4 When it stops fleeing (H on each, M-H on their combination)
a. In path mode (+0xdc == 6) with the in-combat bit, controller mode 7 and a target: if distance to the foe > fFleeDistance (1282, 3000) AND there is no line of sight, the controller mode is cleared to 0 and the path dropped (0x52eaa0 case 6). That is the only use of fFleeDistance found.
b. DropStaleCombatMode (0x539410) case 7: if Flee stat (+0x354) is 0 and the foe is a valid enemy, mode 7 is dropped to 0 at once (a fleer with no Flee value cannot stay in flee mode; applies after 0x54a7a0, see c). With Flee != 0 it is kept until a re-decision.
c. 0x54a7a0 (no valid enemy in the list, but the player is in combat and I am in HIS enemy list): the player becomes my target and the mode is forced to 7: a hunted actor with no foe of its own runs from the player.
d. Re-decision (3-s pulse, section 4): flee score < 100 (health recovered, distance term fell: for Flee < 100 the score falls 0.005 per unit) or no longer above weapon/spell scores -> another mode.
e. Fight ends (EndActorCombat 0x558720, r40 4.4): flee stops with it. Flee >= 100 means the score is Flee at any distance and a flee only ends through a, b, c, e.
Confidence: H on the code; M on how a/b/d interact in play.

## 3. Q3: script flags set by combat
(From the readers and writers r39_settle 7 settled; re-checked what could be.)
- **OnPCHitMe**: not an engine flag at all: a local short of the member's script. 0x556320 (AddHostilityBetweenGroups) sets it to 1 for each ACTIVE ally-group member of the victim side when the other party is the player (+0x228 == 2) and that member's script declares the local; those members do NOT get the enemy list or AddEnemy (the script decides). It is called from the weapon hit (0x556f40), the harmful spell hit (0x516d90) and the scan. It is never cleared by the engine in any function I read (the script must clear it; M-H, I did not search every user of the string at 0x7b1cf8). A non-player attacker never sets it (condition is "attacker/other side is the player").
- **OnPCAttack**: there is no such string in the exe (search of the string table: OnPCEquip, OnPCAdd, OnPCDrop, OnPCRepair, OnPCSoulGemUse, OnPCHitMe, OnDeath, OnKnockout, OnMurder only). Not an engine variable (H).
- **OnMurder / OnKnockout / OnDeath**: unchanged from r39_settle 7 (event bits 0x40/0x20/0x10 on the reference, tested then cleared by the reader). OnMurder needs alert byte 3, set in 0x557840's kill branch when the victim is an NPC/player, not a werewolf, its enemy list holds the player or nobody, its group alert state is none/0/2; the killer is not tested.
- **GetAttacked** (0x20000 in +0x10): set by StartCombat on the target, by the hit/spell blocks when the attacker's group holds the player, and by the scan (1.2, fight on the player's group). Nothing clears it (r39_settle).

## 4. Q4: the writer of [[[0x7c67dc]+0x5c]+0x24]+0x19 (H)
That object is the active-actor registry (list at +4, iterator +0x14, critical section +0x1c, actor-pointer array from +0x5c, count +0x58, distance +0x82c = fraction x 6000 + 1000 via 0x571510). Its per-frame head, 0x56f250 (called from the world tick 0x563870 every frame the frame time is > 0), stores at +0x19 the result of a periodic-timer poll: 0x53a460 on timer descriptor 0x7cfb38 of the global timer set at 0x7cfb20.
- The timer set is built by 0x53a200 (constructor, no callers = static init): three timers, intervals 5.0 s, 3.0 s and 1.0 s (the float constants 0x40a00000, 0x40400000, 0x3f800000 stored at +0x14, +0x20, +0x2c). Descriptor 0x7cfb38 is the 3.0 s timer; 0x7cfb44 (the 1.0 s one) is used by the stuck-movement steps in 0x547e30.
- 0x53a460 adds the frame time (+0x2c of the game object) into the timer's accumulator; when it reaches the interval it zeroes it and returns 1, else 0.
So the byte is 1 for exactly one frame every 3.0 seconds (accumulated frame time), else 0. Consequence: RunCombatTick (0x559120, the only reader, at 0x5591cc) calls ChooseCombatAction for EVERY actor in combat once per 3.0 s pulse, in addition to when the controller mode is 0. All actors see the same pulse frame. Chosen target is unaffected (0x549fb0 runs every tick).
Confidence H for the writer and timer; M for "3.0 s" being the whole story (the timer is polled once per frame, so quantised to the frame).

## 5. Q5: unnamed things around the combat loop
See r42_fight_names.tsv. Highlights: 0x558bc0 (the scan), 0x530750 (reaction chooser), 0x531870/0x531980 (bounty confront), 0x53add0/0x53adb0 (distance helpers), 0x530040/0x530390 (start/clear a path leg, mode 6), 0x547e30 (point travel with stuck recovery, uses the 1 s timer), 0x56f250 and the timer trio, 0x5704b0 (witness collection), 0x571190 (registry active-set rebuild), 0x561a20 (stop movement, M), 0x52fa00 (no-LOS combat approach, L).

## 6. Wraithguard changes, ranked
1. **Gate the proximity fight on the player's ally group** (77_wg_ai.js `startsFight`/`fightScore`): an actor only starts a fight by itself against the player or his followers/escorted; add the other triggers instead: enemies of an ally already fighting the target (join, rule 1.3.3), guard rule, werewolf rule. This stops the Preview from making NPC-vs-NPC fights the exe never makes.
2. **Guard rule exact form** (77_wg_ai.js 313 `creatureVsNpc`): target in combat AND a creature with group alert 1 (aggressor) and a group of one; werewolf in combat; the crime-pursuit branch. Then the bounty confront (Alarm + 0.1 x bounty >= 100, bounty >= 100, fight at >= 1000 else walk-up/arrest).
3. **Scan cadence and mode**: run the scan every 1.0 s + per-actor offset, not per frame; skip when already engaged; take the best score; bystander avoid (640 units, in-combat fighter, mode 4).
4. **Flee start and end** (77_wg_ai.js `flees`, FLEE): compare the flee score with the best weapon and spell scores, not the fight score; run to a random pathgrid node else directly away; stop when d >= foe reach x 128 (stand still); end the flee at 3000 only with no line of sight; keep fleeing otherwise; Flee 0 drops at once; re-decide every 3.0 s.
5. **3.0 s re-decision pulse** for every actor in combat (weapon/spell/flee, buffs, heals), global, one frame.
6. `OnPCHitMe`: set only when the player hurts a member of a group whose script has the local; no enemy-add in that case; engine never clears it. No OnPCAttack.
7. Minor: Fight-score disposition term is the actor's disposition toward the PLAYER even for companions as targets; the invisibility/chameleon test comes after the "already my enemy" test.
