# r48: crimes, witnesses and the bounty (unpatched Morrowind.Original.exe, 2026-12-21)

Read only in Ghidra, `/MW/Morrowind.Original.exe` (MWSE's IDA names and typed signatures); `crimeWitnessed` was read in
the disassembly (the decompiler drops its floating-point arithmetic), the rest in the decompile with the bytes behind every
number checked. No write call was made. Facts only, in my own words; MWSE's source was not used.
Confidence: **H** read directly, **M** one link inferred, **L** not read. Actor flag word = `mobileFlags` (+0x10); an
actor's `startCombatReason` (+0x224) is the alert state of r39_settle.md 7 (0 attacked, 1 struck first, 2 the crime state,
3 marked victim, -1 none).

## 0. The event, and the two names that read the wrong way round
A crime event (MWSE's `CrimeEvent`) holds: type (Attack, Killing, Pickpocket, Theft, Trespass, Werewolf, WitnessReaction),
a timestamp (a float of `timeGetTime`), the bounty key text, a position, the stolen value, a witness list (planners),
"criminal" (+0x84 in the witness call's frame), "victim" (+0x88), the victim's faction and the actor stolen from.
**In the event the first witness sees ("WitnessReaction") the field named `criminal` is the wronged actor and `victim` is
the player** (H: `crimeWitnessed` insists the second is the player and compares the first with the witness to ask "is
this the victim?"; `processCrimes` builds that event from the original with `criminal` := the original `victim` and
`victim` := the player). For an Attack, Pickpocket, Theft, Trespass and Werewolf the original event has criminal = the
player or one of its group and victim = the wronged actor, so the witness event's first field is the wronged actor. For
a **Killing** the witness event keeps `criminal` = the killer, so its first field is the killer, never the witness.
r48_guards.md 2.4's "the victim is the player" is this second field.

## 1. Where the player's crimes are made
### 1.1 The weapon hit, `combatWeaponStrike` 0x556f40 (H)
Only when the striker is the player and the target is not the player (friendly-fire counter and the hostility gate as
r40_combat.md 4.3, r39_settle.md). After the gate (a blow on a member of its own group is a crime and a fight only from the
fourth), when either side is not in a fight both are made hostile; then, whether or not both were already fighting:
- the first living member of the **target's group** is read: its alert state must be -1 (and the target not a werewolf,
  flag bit 10); and the first living member of the **player's group** must not hold state 2. Otherwise nothing below runs.
- the target (not a creature) takes flag bit 17 (0x20000), if the player is in the striker's friendly list (always);
  every living member of the target's group not at 3 takes the state 0; every living member of the player's group not at 3
  takes state 1 (the Preview's alert writes; r39_settle.md 7).
- the event: type Attack, empty key, time `timeGetTime`, position of the player, criminal = player, victim = target,
  the victim's faction when the target is an NPC (a virtual call; M which one).
- **Witnesses**: `detectAttack` (the player as the attacker; below): when it answers true, `checkAlarmRadius` fills the
  list with the NPCs around the player. Then, if the target did **not** notice the player (`checkIfDetectedByActor` false),
  it takes flag bit 27 (the unaware bit, r48_combat_stats.md 2). Then the target's own planner is added to the list
  **whatever detectAttack said**. A non-empty list files the event in the player's list of committed crimes.
### 1.2 The kill branch, `knockdownTestAndReportCrime` 0x557840 with `wasKillingBlow` (H)
Called by `applyPhysicalHit` 0x556ae9 (every blow that lands, any attacker) and `combatSpellHit` 0x557835 (every instant
health damage), with the result of `applyHealthDamage` 0x557cf0: **true whenever that damage brings the victim's health to
1 or below**, whoever struck. So the player is blamed for the death of a peaceful NPC killed by anyone.
Gate (first living member of the victim's group, three reads in turn): its state is 0, or else 2, or else -1 (none)
passes; 1 (the aggressor's) and 3 do not. Then: the victim is not a creature; its hostile list holds the player or is
empty; it is not a werewolf (flag bit 10); a player victim who is a known werewolf is no crime. Effects: the victim's
`startCombatReason` := 3 (the victim only, not its group); the event Killing, empty key, position of the **victim**,
**criminal = the player always**, victim = the dead actor, faction; `detectAttack(player)` then `checkAlarmRadius(player)`:
**only those**, the victim is not added; a non-empty list files the event in the **victim's** own committed list; the
victim leaves the player's hostile list, and the player's combat stops when the list is empty.
### 1.3 Others (M, callers read, bodies not)
`ProcessManager::checkAlarmRadius` is also called from `checkTheft` 0x52c206, `game_checkForTheftWitnesses` 0x5b7e5f, the
Contents menu's pick and close (0x5b5869, 0x5b75c5), the barter and enchantment menus' theft reports (0x5a697e,
0x5c71be), `activateObject` 0x4e9af3, `open` 0x45fdd1, `playerGameInputHandler` 0x569bf1, `onActorCollision` 0x573b35
(which also calls `detectAttack` 0x573b17), `changeWerewolf` 0x56dbf5, `ui_onLeaveMenuMode` 0x5957c2, and `spellHit` 0x516d90
(0x5174af, 0x5174c9: a harmful spell's crime, as the weapon's). The Preview has no menus, locks or werewolf form: only 1.1
and 1.2 are driven; Theft, Pickpocket and Trespass are ready for a layer that has them (`commitCrime`).

## 2. Who sees: `detectAttack` 0x570c60 and `checkAlarmRadius` 0x5704b0 (H)
`detectAttack(attacker)`: true when **any** active (flag bit 2, not disabled) actor other than the attacker, **not in the
attacker's friendly list** (creatures count), within fAlarmRadius (in the same cell when the data handler's interior flag
at +0xac is set), with the attacker neither dead nor dying, passes: the observer's flags 0x60000000 cleared, a line of
sight between the two (`game_getLineOfSight`, the two heights) and `sneakDetection(observer, attacker, 0)` (not read: the
Preview takes every line of sight as noticed, as TODO.md already says of its notice test).
`checkAlarmRadius(center, list)`: adds every active actor's planner that is **not a creature**, not the center, within
fAlarmRadius **of the center** (the player), in the same cell when the interior flag is set. No sight, no knocked-down or
dead test. fAlarmRadius 4096 by default.

## 3. The report: `crimeReport` 0x521eb0 and `processCrimes` 0x522040 (H)
`crimeReport` (run by `aiDecideAction` 0x564f17 for each actor, and `onDeath` 0x523aa7): takes each committed event of the
actor, for Attack, Killing, Pickpocket, Theft, Trespass and Werewolf `multicastCrimeEvent` 0x56fbf0 (each active, enabled
planner on the event's witness list receives it), for WitnessReaction `singlecastCrimeEvent` 0x56fb20 (the first planner of
its list); the event is then dropped. So the report is on the criminal's (a Killing: the victim's) next decision, a frame
later at most; each witness's `processCrimes` (from `decideActionAI` 0x521db2) takes its received events newest first:
- an event with a victim that is a **creature not in the witness's own friendly list** is dropped (no one's business);
- **Attack**: when the event's criminal is in the player's friendly list (the player or a follower) and the witness is not
  a creature, and either the criminal is not a werewolf (flag bit 10) or it is the player and a known werewolf: a
  WitnessReaction event (first field the attacked actor, key "Attack", the witness's position) goes into the witness's own
  list and is processed next. Then, apart from that: if the witness **is** the victim and (the criminal was not of the
  player's group, or the witness is a creature) and its `startCombatReason` is 0: it fights the criminal
  (`mutualCombatAggroWhenHit`). So an attacked NPC reacts through the witness path; an attacked creature fights back directly.
- **Killing**: the same test and werewolf rule; the reaction's first field is the killer, no direct fight.
- **Pickpocket, Theft, Trespass**: the criminal in the player's list and the witness no creature: the reaction (no werewolf
  test; the theft's value and the actor stolen from are carried).
- **Werewolf** (a transformation seen, 0x56dbf5): every non-creature witness gets a reaction with key "Werewolf" and the
  player becomes a known werewolf (a message from sWerewolfAlarmMessage). It matches no crime in 4 below: no Fight or
  disposition change, but the bounty (iWereWolfBounty 10000) is reported by an Alarm 100 witness. Not in the Preview.

## 4. `crimeWitnessed` 0x530fb0 (H, disassembled; the Preview's `crimeSeen`)
Skipped when: the witness is a creature (type byte +0x228 = 0), has flag bit 15, is knocked down or out
(`isNotKnockedDownOrOut` 0x527580 false), the event's second field is not the player, or the witness is in the player's
friendly list. Then:
1. A new event timestamp (compared with the global one at 0x7cfda8, float equality) stores it, clears the global "once"
   byte (0x7cfdac) and **the player's bounty-suspended byte +0x668**. A witness acts once a timestamp (its +0x138).
2. With flag bit 20 clear: if its `persistedAIState` is 0, it is not dead or dying (attack states 0x12, 0x13) and its
   behavior state is none of 5, 3, 9, 6, 0x10, it stores position and facing as "before combat" and copies its action
   data; then flag bit 20 := 1 and `setStartCombatReasonAllFriends(2)` (0x556e50): the group's state 2.
3. By the event's key, `a` (disposition change) and `b` (Fight change); a witness that "is the victim" means first field =
   the witness. GMSTs (defaults in 6):
   - Attack: victim: a = fDispAttacking, b = iFightAttack; any other witness: a = iDispAttackMod, b = iFightAttacking.
     (An Attack whose first field is a vampire is skipped, as is a Killing whose killer is a vampire: a virtual `getVampire`
     0xd8 on the first field. The Preview has no vampires.)
   - Theft: a value of 0 ends it; a = fDispStealing x value, b = fFightStealing x value.
   - Pickpocket: a = fDispPickPocketMod, b = iFightPickpocket; for the victim b = iFightPickpocket x 4.0 and an Alarm
     factor (below) of 0 or less becomes 1.0.
   - Trespass: a = iDispTresspass, b = iFightTrespass. Killing: a = iDispKilling, b = iFightKilling.
4. Alarm factor m = Alarm x 0.01. d = the 3D distance between witness and player; for a witness whose movement flag has
   bit 13 or bit 11 (flying or swimming; r9.md 1) the vertical difference is taken off. If the witness is not the victim,
   **or is a guard** (`isGuard` 0x52d770), a := a x m. Then b := (iFightDistanceBase - fFightDistanceMultiplier x d
   + b + fFightDispMult x (50 - a)) x m. With the witness's current Fight F: F + b over 100 gives b := 100 - F; b under 0
   gives 0.
5. `fightAttrCombatChange` (+0xcc, a short) += trunc(b); the disposition is changed by trunc(a) (`MACH::modDisposition`
   0x54dc90: the NPC's disposition clamped to 0..100, answering the change that really happened); that real change is
   added to `dispositionCombatChange` (+0xce) **only if the witness is not the victim or is a guard**; the Fight by trunc(b)
   (`modFight` 0x54dcb0: clamped to 0..100). A Fight change is therefore recorded even when the clamp cut it.
6. A witness whose disposition is under 100, in sight of the player, to a Theft or Pickpocket, calls out (the thief voice).
   Voice only; not in the Preview.
7. **Alarm 100 or more** (`alarm` +0x35c): the first such witness of the event (the "once" byte) reports: if the crime's
   victim faction is one the player has joined and is not expelled from, the faction is expelled (`setExpelled`; the Preview
   has no membership); then, unless the player is in werewolf form and not a known werewolf, `PlayerBounty::reportBounty`
   0x55ba50 counts the crime by key and `updateBounty` 0x55be50 adds its amount to "bounty": iCrimeKilling 1000,
   iCrimeAttack 40, iCrimePickPocket 25, iCrimeTresspass 5, a theft trunc(fCrimeStealing x value) (0 for a value of 0),
   iWereWolfBounty 10000 for the Werewolf key; the bounty never goes under 0; a message (sCrimeMessage) shows when the
   amount is over 0. Then, if the witness is a **guard**: already in behavior state 9, nothing more; else it stops its
   idle animation, its attack state := idle, greeting length 0, its target := the player, itself in the player's hostile
   list, `persistedAIState` := 0 (1 when the target is not the player) and with the player's bounty read from its "bounty"
   entry: a bounty of 0 or **iCrimeThreshold (100) or more** is a fight (`mutualCombatAggroWhenHit`), else behavior state 9
   (the arrest walk, r48_guards.md 2). (The scan's bounty confront uses iCrimeThresholdMultiplier x iCrimeThreshold; this
   path uses the threshold alone.)
8. Any other witness, and a guard with Alarm under 100: when its current Fight is **under 100** it takes back both changes
   (Fight by -`fightAttrCombatChange`; unless it is the victim, the disposition by the absolute value of
   `dispositionCombatChange`) and the two fields := 0; else its greeting length := 0, `persistedAIState` := 0 and it fights
   the player (`mutualCombatAggroWhenHit`).

## 5. The rest of the arrest, as r48_guards.md has it
The two change fields stay for a guard that walks up, so `aiCancelArrest` takes them back (r48_guards 2.2); the Preview
does the same (`WgScripts.arrestEnd`).

## 6. The GMSTs, from the exe's GMST table (the defaults a plugin may change) (H)
Table of 0x14-byte rows from 0x79a364 (fAlarmRadius = id 0x492; the int at +0xc, the float at +0x10). Ids used above:
0x46f iDispAttackMod -20; 0x473 fDispPickPocketMod -25.0; 0x475 fDispAttacking -10.0; 0x476 fDispStealing -0.1; 0x477
iDispTresspass -20; 0x478 iDispKilling -50; 0x492 fAlarmRadius 4096.0; 0x493 iCrimeKilling 1000; 0x494 iCrimeAttack 40;
0x495 fCrimeStealing 1.0; 0x496 iCrimePickPocket 25; 0x497 iCrimeTresspass 5; 0x498 iCrimeThreshold 100; 0x49c iFightAttack
100; 0x49d iFightAttacking 50; 0x49e iFightDistanceBase 20; 0x49f fFightDistanceMultiplier 0.005; 0x4a1 fFightDispMult
1.0; 0x4a2 fFightStealing 0.1; 0x4a3 iFightPickpocket 25; 0x4a4 iFightTrespass 25; 0x4a5 iFightKilling 50; 0x4d7
iWereWolfBounty 10000. Constants in `crimeWitnessed`: 0.01 (0x746608), 4.0 (0x74648c), 50.0 (0x746490), 100.0 (0x74646c).
The load order's Morrowind.esm may set other values (r8.md did not check which).

## 7. The Preview now, and what is not modeled
In (77_wg_ai.js `CRIME_GMSTS` the defaults; 73_wg_scripts.js `commitCrime`, `crimeSeen`, the hooks in `struck` and `hurt`):
1.1's crime block for the player's blow (alert gate, the writes, the victim always a witness, the others only when
something sees); 1.2's gate, blame and witnesses for any kill by a blow or spell (`by` set); 2; 3's drops and the
werewolf rule (the Preview's werewolf switch); 4 whole but the faction expulsion, the thief voice, the vampire skips and
the before-combat state; 5. The same exact gate now also sets OnMurder (it had been "not 1").
Not modeled: 1.3 (theft, pickpocket, trespass, werewolf, harmful spells' own crime: a layer for them can call
`commitCrime`), the sneak roll of `detectAttack`, the report's delay (a frame; the Preview acts at once),
and flag bit 17 of the victim. (A follower's blow is no Attack crime: 1.1 is the player's alone; its kill is blamed on the
player by 1.2.) **The crime GMSTs are not forwarded from the load order** (commands.rs `AI_GMSTS` lists
none of them; sending them is Static's call, and `WgAI.gs.crime` takes any that the engine sends in `ai`).

## 8. `isTargetAttackable` 0x5588f0, the sneak roll and the player's flag word
### 8.1 `isTargetAttackable(this, target, useSneakTest)` (H; the arrest walk's call passes true: 0x531b2c)
False for: no target; the target dead or dying; the target not active (flag bit 2 clear) or disabled; the target is the
actor. With `useSneakTest`, a target whose Invisibility (slot 0x17) or Chameleon (slot 0xb) is above 0 is false unless it
fails `sneakDetection` (8.2). An actor that can only swim needs the target's feet in water and itself fully submerged
there. Then **true** when `game_aiAreActorsWithinDistanceAndLOS(this, target, 0.0)` (r48_guards.md 2.1's test, limit 0).
Past that: an actor that can only fly is false when the target can move up 64 to the water surface; an actor that can
only walk (an NPC) is **false when the target is swimming** (movement bit 11); an actor that cannot fly facing a target
that is flying or levitating (bit 13) is false when the target is higher above the ground than its attack reach allows
(exteriors only, the reach read from the actor and fCombatDistance; the exact arithmetic is not read: M); then true when
the actor cannot walk or is itself swimming or flying, else true when its melee reach (`game_getEffectiveMeleeDistance`) is
over 0 and `canReachPosition` (a path to the target's position; not read) holds; else false. On false the arrest walk
sets the guard's behavior state to 3 (combat) and does not walk.
### 8.2 `sneakDetection(observer, target, 0)` 0x570600 (H on what it reads, L on the arithmetic)
True at once when the target is not the player. For the player it takes: fSneakNoViewMult (0x4b1) and, when the observer
faces the player (the angle between its facing and the direction to the player under 90 or over 270 degrees)
fSneakViewMult (0x4b0); with the player sneaking (movement bit 10) its Sneak skill (0x13) x fSneakSkillMult (0x4b2) +
0.2 x Agility + 0.1 x Luck (current values); its boots' weight x fSneakBootMult (0x4b3); fSneakDistanceBase (0x4ad) and
fSneakDistanceMultiplier (0x4ae) with the distance (a multiplier of 1 or more is logged as an error); the fatigue terms of
both; the observer's Sneak skill, Agility, Luck and Blind (slot 0x15), the player's Chameleon (slot 0xb, +100 with a nonzero
+0x34c: Invisibility); a roll rand % 100 against the difference. A success writes the observer's flag bits 29 / 30 (0x20000000
set, 0x40000000 cleared) and answers false (not seen); a failure sets bit 30 and answers true. The Preview has no player
stats, so every look is "noticed" (TODO.md's sneak roll).
### 8.3 The bounty-suspended byte and a save (H)
The byte is +0x668 of the player (`MACP`). Its writers are all of them: the constructor (0x565d09, to the value of a register
set to 0), `crimeWitnessed` (0x531065, to 0), `aiStopInTheNameOfTheLaw` (0x531a67 and 0x531b23, to 1), and `MACP::load`
0x56754d, which sets it to 1 when bit 0x400 of the player's saved flag word is set (and never clears it). Readers: the
guard rule 0x530c07, the confront 0x53192c, the arrest walk 0x531a1e and 0x531ae5, and `MACP::save` 0x56693a, which sets bit
0x400 of the word when it is not 0 (0x800 is the next byte, +0x669: not read). So the byte lives in a **Morrowind** save's
player flag word. The Preview's "From a save" reads **OpenMW** saves (`toolscore::save::game_state`: no such word) and now
**Morrowind `.ess`** saves too (`toolscore::save_ess`, on the fork's `tes3::esp::save`): the word is the first four bytes
of the `PCDT` record's `PNAM` subrecord (212 bytes; `MACP::save` is `FUN_00566770`, 0x566770), and `dialogue_state_from_save`
sends it as the optional `pcflags` row (one int) when the save has one, which the page's `readSave` reads, `suspendedOf` reads
bit 0x400 and `fromSave` applies. The same record's `CNAM` is the bounty (written when not 0). Read against the exe only: no real
`.ess` was available to check it.
