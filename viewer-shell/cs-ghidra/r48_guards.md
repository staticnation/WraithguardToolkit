# r48: guards, the arrest, the bounty byte and the idle flag (unpatched Morrowind.Original.exe, 2026-12-21)

Read only in Ghidra, in `/MW/Morrowind.Original.exe` (MWSE's IDA names and typed signatures; decompile checked against
the disassembly of 0x531d70). No write call was made. Facts only, in my own words; MWSE's source was not used.
Confidence: **H** read directly, **M** one link inferred from a name or a type, **L** partial.
Actor flag word = `mobileFlags` (+0x10). MWSE's names: 0x530a20 `aiActionFightWeighting`, 0x531870 `aiActionAlarmWeighting`,
0x531980 `aiBeginStateArrest`, 0x531a00 `aiStopInTheNameOfTheLaw`, 0x531b60 `stopCombatAfterArrest`, 0x531c30
`aiCancelArrest`, 0x530fb0 `crimeWitnessed`, 0x558bc0 `aiScanForTargets`, 0x531d70 `aiActionLookAtWeighting`, 0x531e70
`aiBeginStateAvoid`, 0x531f20 `aiActorAvoid`, 0x52d770 `MACT::isGuard`, 0x556320 `mutualCombatAggroWhenHit`.

## 0. Corrections to r42_fight.md
1. **0x52d770 is `MACT::isGuard`, not a package condition** (H): it asks the reference's base NPC whether its class is the
   one named "guard" (case-insensitive; the class record is looked up once and kept). So the bounty confront (r42 1.2,
   result 3) belongs to guards only. A non-guard NPC with Alarm never confronts for a bounty.
2. **The player float of the guard rule (r42 1.3 rule 4 d) is the Global `CharGenState` read as -1.0** (M-H: MWSE names
   the global's pointer `gvarCharGenState`; -1 is the value once character generation is done). It is not a "crime pursuit"
   value. The Preview has no chargen, so the term is always true there.
3. **The player byte +0x668 is `bountySuspendedFlag`** (H on the name, the readers and the writers: every writer is listed in r48_crimes 8.3; the meaning "the arrest
   was settled or refused for this crime" follows from them: a new crime clears it, the arrest greeting or a bounty of 0 sets it). It is saved in the player's flag word of a save (bit 0x400, read and written
   by `MACP::load` / `save`); a new player has it 0.
4. **Flag bit 20 (0x100000) of an NPC is "arresting the player"** (M-H): `crimeWitnessed` and the arrest greeting set it;
   `aiCancelArrest` and the Arrest cleanup clear it.
5. **+0xc0, r42's "idle flag", is `persistedAIState`** (H on the writers; the enum's values 0 and 1 matter here, 2 to 4
   are written by `aiAfterCombatEnds`, not read). See 3.

## 1. The confront: `aiActionAlarmWeighting` 0x531870 (H on the conditions, M-H on the return)
Counts only when all of: the actor is not a creature, not knocked down or out, not a werewolf (flag bit 10), its Alarm is
not 0, **it is a guard**, the target is the player and not knocked down or out, the target's Invisibility is 0 and its
Chameleon under 75, the player's bounty (the "bounty" entry of the player's crime dictionary) is not 0, the
**bounty-suspended byte is 0**, and the bounty is at least iCrimeThreshold. Weight = Alarm + 0.1 x bounty (the caller
takes it at 100 or more; r42 1.2).
The scan's result "arrest" calls `aiBeginStateArrest(target, iCrimeThresholdMultiplier x iCrimeThreshold, false)` (the
call site at 0x5590b8 passes false; `forceAlarmed` is false in this exe's one caller). `aiBeginStateArrest` (H):
- target the player: `persistedAIState` := 0. If forceAlarmed, or the bounty is not 0 and under the level argument (1000):
  the guard is added to the player's hostile set and its behavior state becomes 9 (the arrest walk). Otherwise
  (bounty at 1000 or more): `mutualCombatAggroWhenHit(guard, player)`: a fight, both groups.
- any other target: `persistedAIState` := 1 and nothing else.

## 2. The arrest walk and the crime rule
### 2.1 `aiStopInTheNameOfTheLaw` 0x531a00, run each frame in state 9 (H; called from `aiGeneralBehaviour` 0x52ef79)
Not a guard: behavior state := 3 (combat), nothing else. For a guard, in order:
1. bounty-suspended byte set and bounty > 0 and CharGenState == -1: `mutualCombatAggroWhenHit(guard, player)`, return (it
   attacks).
2. bounty == 0: byte := 1; `stopCombatAfterArrest`; behavior state := none (-1); return.
3. movement flag bit 12 set: return (it waits).
4. Stores the player's position as its target position. If the guard and the player are within 128 and in sight
   (`game_aiAreActorsWithinDistanceAndLOS(guard, player, 128)`): turn toward the player at 15 degrees a frame (the
   function's own result says when it faces it); once facing: if the byte is set, return; if the bounty > 0 and the player
   is not a werewolf (flag bit 10): flag bit 20 := 1, run the global scripts, and the guard **greets the player** (the
   arrest dialogue opens). Then the byte := 1. (The byte is set even when the dialogue did not open.)
5. Not close: if the target is attackable (`isTargetAttackable`, true): begin pursuing it (walk to it); else state := 3.
`game_aiAreActorsWithinDistanceAndLOS` 0x53b830 (H, for an actor not in combat): within when (the 3D distance between the
two positions) less half of each one's bound height is under the limit (128 here), in the same cell for an interior, and a
line of sight between the two (heights as given); for an actor in combat it asks for reach instead.
So the arrest dialogue is what ends the walk: its choices (pay the fine, go to jail, resist) are not read here; paying and
jail zero the bounty (branch 2 on the next frame), "resist" leaves the bounty (branch 1: the guard attacks).
### 2.2 `stopCombatAfterArrest` 0x531b60 (H) and `aiCancelArrest` 0x531c30 (H)
`stopCombatAfterArrest`: ends the player's combat on both sides; clears the player's flag bit 20; for every actor in the
player's ally group, `aiCancelArrest` and empties its hostile list; then for every actor in the processed list (a list
on `worldController`, M on which) whose flag bit 20 is set or whose Fight change from the arrest is not 0: both sides
stop, hostile list emptied, `aiCancelArrest`.
`aiCancelArrest`: flag bit 20 := 0; movement stopped; its destination := where it stands; path and planner objects
freed; behavior state := none; **Fight changed back by -(fightAttrCombatChange) and, for an NPC, its disposition by
the absolute value of its combat disposition change** (the amounts `crimeWitnessed` added); an open dialogue with this
actor has its disposition refreshed; the alert reason of its whole group := invalid; the two "combat change" fields
:= 0 (also in the saved pre-combat copy); and `persistedAIState` := 1 if it was 0.
### 2.3 The guard rule's fourth branch, `aiActionFightWeighting` 0x530a20 (H)
Inside rule 4 (the actor is an NPC whose class is "guard", the target is in combat, flag bit 16): after the creature
(group alert 1, group under 2), the werewolf flag and the known-werewolf player branches: **100 when my flag bit 20 is
clear, the target is the player, the player's bounty is not 0, the bounty-suspended byte is set and CharGenState is -1.0**.
So once an arrest was settled or refused (the byte stays set until a new crime), a guard attacks a player who is in
combat and still has a bounty, at once and at any distance (the 100 is returned before the distance term). The guard
that is itself arresting (bit 20) does not take it.
### 2.4 `crimeWitnessed` 0x530fb0 (H on the part read; the rest M)
Per witness (the actor is an NPC, flag bit 15 clear, not knocked down or out; the victim is the player; the witness not in
the player's ally group): a new crime event (by its timestamp) first sets a global "once" byte to 0 and **clears the
player's bounty-suspended byte**; one witness acts once per timestamp. If its flag bit 20 is clear: when its persisted
state is 0 and it is not dead, dying, in behavior state 5, 3, 9, 6 or 0x10, its position and facing are stored as "before
combat"; flag bit 20 := 1; the group's alert reason := 2 ("arrest the player"). Then by crime type (Attack, Theft,
Pickpocket, Trespass, Killing; an Attack by a vampire and a Theft of value 0 are skipped) it adds to its Fight and
disposition from GMSTs (fDispAttacking / iFightAttack, iDispAttackMod / iFightAttacking, fDispStealing / fFightStealing,
fDispPickPocketMod / iFightPickpocket, iDispTresspass / iFightTrespass, iDispKilling / iFightKilling) with the distance
term of the fight score and a guard bonus; the amounts stay in the two "combat change" fields so `aiCancelArrest` can
take them back. The disposition and Fight amounts' arithmetic, `crimeReport` / `processCrimes` and the witness collection
(`checkAlarmRadius` 0x5704b0, `detectAttack`) are read in `r48_crimes.md` (H); note there that this paragraph's "victim is
the player" is the event's second field, the first being the wronged actor.
`combatWeaponStrike` 0x556f40 builds the Attack crime event (type Attack, the attacker's position, the victim) when the
player strikes a non-player not in its friendly list, once the friendly-fire counter passes (3 tolerated blows), after
making both groups hostile and marking the victim's alert/GetAttacked state (r40_combat 4.3). A victim not noticing the
attacker (`checkIfDetectedByActor` false) gets flag bit 27 (the unaware-target critical strike, `fCombatCriticalStrikeMult`).

## 3. The idle flag `persistedAIState` (+0xc0): writers (H, from every write of the byte in the exe)
- **Set to 0** by: the constructor; `startCombat` 0x530470 (after it stores the position and facing from before the combat;
  1 instead when the target is already dead and nothing was started); **the scan 0x558bc0 whenever its choice was not
  Idle** (greet, fight, arrest or avoid; done before it acts); `aiBeginStateArrest` (player target); `crimeWitnessed`;
  `aiAfterCombatEnds` (several values 0 to 4, not read).
- **Set to 1** by: `stopCombat` / EndActorCombat 0x558720 (only if it was 0, alive); **the end of a step away
  (`aiActorAvoid` 0x531f20, when no fighter is left)**; `aiCancelArrest` (if 0); `aiBeginStateArrest` (not the player);
  `aiScriptedCasting`; `aiCancelPathingInCombat`.
- **Read** by the step-away weighting 0x531d70 (H, disassembled): the weight is 0 when the actor is in combat, or its
  `persistedAIState` is not 0, or the target's Invisibility is not 0, or its Chameleon is 75 or more; or the actor's
  **active AI package** (`AIPlanner::getActivePackage` 0x564df0: none when the planner has no packages or no current one)
  is not done and either is not a Wander, or is a Wander of distance 0 while the planner holds exactly one package. Past
  those: the target must be in combat (bit 16), the distance (0x53ad70) under 640, the actor not in the target's ally
  group and not in its hostile list; then the weight is 100.
So "what clears the idle flag" is: any scan that finds something to do, a started fight, a crime witnessed, an arrest of
the player. After one step away the actor does not step away again until one of those.

## 4. The Preview now (viewer-shell/ui/src)
- `WgAI.alarmScore`: guards only, not knocked down, byte clear (`WgScripts.state.pcBountySuspended`).
- Guard rule 4 d (`WgAI.fightExtras` `pursuit`, `fightScore`, `fightFor`).
- `WgScripts.arrestStep` is the mode-9 walk (branches 1 to 5), `arrestEnd` the cancel; the bounty field of the panel
  counts as a new crime (clears the byte). **Until Play has a dialogue window the arrest dialogue counts as dismissed
  without a choice** (Static, 2026-12-21): step 4 sets the byte, so branch 1 makes the guard attack on the next frame.
  The choices can only be taken while the guard is walking up: the panel's "Resist arrest" (the byte set at once) and a
  bounty of 0.
- `WgScripts.react` clears the idle flag for any scan result; a step away's end sets it; `WgAI.avoidScore` has the
  active-package veto (`packageHolds`) and the ally-group test; its distance is "under 640".
- Crimes are in since `r48_crimes.md` (the player's Attack and Killing: witnesses, alert reason 2, the Fight and
  disposition changes and their undo, the bounty). Not modeled: theft, pickpocket and trespass, `isTargetAttackable` (it always walks), the movement-flag-12 wait, the byte read from a save's player flags
  (bit 0x400: `fromSave` does not read the save's player flags).
