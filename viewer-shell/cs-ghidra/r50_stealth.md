# r50: the sneak roll, canReachPosition, the crime numbers, witnesses and the potion twin (unpatched Morrowind.Original.exe, 2026-12-21)

Read only in Ghidra, `/MW/Morrowind.Original.exe`. Facts only, in my own words; MWSE's and OpenMW's sources were not used.
No write call was made. Confidence: **H** read directly, **M** one link inferred, **L** not read.

## 1. The sneak roll (`ProcessManager::detectSneak` 0x570600, formerly `sneakDetection`)

### 1.1 Who is rolled for (H)
Only the player: any other target is noticed at once. Callers: `checkIfDetectedByActor` 0x570960, `detectAttack` 0x570c60,
`detectPresence` 0x570a60 and `isTargetAttackable` 0x5588f0.

### 1.2 The formula (H, disassembled; the decompiler drops the arithmetic)
- ft(x) = max(0, fFatigueBase - fFatigueMult x (1 - x's fatigue / its most)) (0x527610).
- **Player's term** P = ft(player) x K x (fSneakDistanceBase + distance x fSneakDistanceMultiplier) + Chameleon (slot 0xb,
  an integer) + 100 when the Invisibility field (+0x34c) is not 0.
  K = (only while sneaking, movement bit 10: Sneak (skill 19, current) x fSneakSkillMult + 0.2 x Agility + 0.1 x Luck)
  + boots' weight (0x526f30) x fSneakBootMult. The boots' part applies whether or not the player sneaks.
  The distance is the 3D distance between the two positions.
- **Observer's term** O = (its Sneak + 0.2 x Agility + 0.1 x Luck - its Blind, slot 0x15) x V x ft(observer).
  V = fSneakViewMult when the absolute facing difference (`getFacingDifferenceInDegrees` 0x5264c0) is under 90 or over 270,
  else fSneakNoViewMult.
- Noticed (true) when rand % 100 >= P - O; unnoticed (false) when the roll is under P - O. The observer's flag bit 29
  (0x20000000) is set and bit 30 cleared when unnoticed, the reverse when noticed (readers of the two bits: L).
- A multiplier fSneakDistanceMultiplier of 1 or more logs an error. A console toggle prints the terms.

Constants: 0.2 (0x749544), 0.1 (0x7475f4), 90 (0x74b2a4), 270 (0x74b2a8), 100 (0x74646c).

### 1.3 The GMSTs (H: the exe's own defaults; Morrowind.esm sets its own, which the load order supplies)
fSneakDistanceBase 0.5, fSneakDistanceMultiplier 0.0005, fSneakViewMult 1.5, fSneakNoViewMult 0.5, fSneakSkillMult 1.0,
fSneakBootMult -0.5, fSneakSpeedMultiplier 0.5 (ids 0x4ad-0x4b3 in the GMST table, rows of 0x14 bytes, row =
0x79a364 + (id - 0x492) x 0x14); fFatigueBase 1.0, fFatigueMult 1.0.

### 1.4 Where it is called
- **The look** (H). `aiScanForTargets` 0x558bc0 first calls `checkIfDetectedByActor` for the player when within 2000 units
  and drops the answer (it only sets the two flag bits). `aiSelectActionByWeight` 0x530750 then, once an action is chosen
  for a candidate, asks `isTargetAttackable(candidate, false)` and then `checkIfDetectedByActor`: either false drops the
  whole choice (no fallback to another candidate from that call).
- `checkIfDetectedByActor`: observer and target active, neither disabled, the observer not the target, the target not dead
  or dying, the same cell when indoors; clears bits 29 and 30; line of sight; then the roll.
- **A crime** (H): `detectAttack` (the player as the attacker) asks each eligible actor for line of sight and then the roll,
  true at the first that notices. So a sneaking player can strike or kill unseen (r48_crimes.md 1, 2).
- `detectPresence` (H, the same shape, may skip creatures): theft, lock and activation checks, menus closing.
- `isTargetAttackable` with its sneak test (the arrest walk): only for a target with Invisibility or Chameleon above 0.

## 2. `canReachPosition` 0x528630 and `canStandAtPosition` 0x528440 (H on the structure, M on the unnamed bits)
`canReachPosition(position)`:
1. True for the zero vector and for the actor's own position. False when actor flag bit 1 (+0x10) is set (M: what it is).
2. False for an actor whose base fails the predicate at vfunc [10] (M: cannot swim) when the point is under water deeper
   than a quarter of the actor's height.
3. An actor neither flying (movement bit 13) nor swimming (bit 11) is answered true early for movement bit 14, for
   behavior state 6, and, outside states 3, 5 and 9, for an unfinished package that uses the path planner.
4. Else `canStandAtPosition`: a ray from the point, raised by the actor's height, downward for fFallDamageDistanceMin,
   finds collision the actor can stand on; or, in an exterior, the land is within fFallDamageDistanceMin of the point's
   height and its normal is a stable slope (under water: only for an actor that swims or water walks).

It is **not** a path search: no path grid, no distance limit.

**Where it decides.** `isTargetAttackable` 0x5588f0 is its caller (with `canMoveToProjectedPosition` 0x53b6e4), last in its
chain (r48_crimes.md 8.1). `isTargetAttackable` is asked by: the arrest walk (0x531b31, sneak test on: false means state 3,
fight), the look (0x5309d2, off), the combat's target choice `selectAttackableHostile` 0x549fb0 (sneak test on, the
nearest attackable hostile within 4000), `checkActionPossible` 0x539410, `aiCancelPathingInCombat` 0x5303f9,
`cancelPathingMovement` 0x52fbe7, `isAnyTargetAttackable` 0x558b7b and the pursuit update 0x576c39.

## 3. Bounty per crime: `updateBounty` 0x55be50, `reportBounty` 0x55ba50 (H)
Killing iCrimeKilling (1000), Attack iCrimeAttack (40), Pickpocket iCrimePickPocket (25), Trespass iCrimeTresspass (5),
Theft trunc(fCrimeStealing (1.0) x value) (0 for a value of 0), Werewolf iWereWolfBounty (10000). `reportBounty` adds one to
a count kept under the crime's name and the amount goes on "bounty", never below 0. **There is no multiplier for repeated
crimes.** A witness's disposition and faction do not change the amount: disposition and Fight change per witness
(r48_crimes.md 4, re-checked here instruction by instruction: the arithmetic of steps 4 and 5, the Alarm 100 report once a
crime, the guard's fight-or-arrest at iCrimeThreshold), and the victim's faction is expelled, not charged.

## 4. Witnesses who flee (H for the crime code; M for "no other path")
No crime-specific flight exists. `processCrimes` 0x522040 calls nothing that flees (its callees: list handling, the
werewolf known flag, a message, `mutualCombatAggroWhenHit`, `crimeWitnessed`), and `crimeWitnessed` ends every
non-guard witness in one of two ways: Fight under 100 takes its changes back, Fight at 100 or more fights. A witness who
runs does so through the ordinary combat flee score once it fights (r40_combat.md, r42_fight.md 2). The report is not
carried anywhere: the event is sent on the criminal's or victim's next decision (`crimeReport`, r48_crimes.md 3) and an
Alarm 100 witness adds the bounty at once, wherever it is.

## 5. The potion twin of the situational buffs: `selectAlchDefensive` 0x538850 (H)
The same switch on the controller mode as `selectSpellDefensive` 0x538240 with `selectAlchWithEffect` for the finder: modes
1, 3, 4: Levitate (10), then Sanctuary (42), then Shield (3); 2, 5: Chameleon (40); 7: Invisibility (39), Chameleon; then,
against a target with a spell ready, Silence (46), Reflect (68), Resist Magicka (93). One difference: Levitate is wanted
when the target flies (movement bit 13), or when the actor's base predicate (+0x170) is false and the target stands more than
128 above it. The spell's asks for neither when the predicate is true. With no target, nothing.

**The pick holds one best across the whole potion block** (H: `selectAlchWithEffect` 0x538330, `selectCounterAlchemy`
0x538400; the running value is cleared once, before the Bound items'): every search, from the Bound items to these buffs,
takes a potion only when its value is above the best so far, so the dearest potion any step finds is drunk (a tie: the
earlier search; a value of 0 never). This corrects r40_combat.md 2.6, read as "the first step that finds one".

## 6. The Preview now, and what is not modeled
In: `WgAI.sneakNoticed` (1.2) in the look and in `commitCrime`'s sight test; the sneak test of `targetAttackable` in the
arrest walk; the potion block's one best and its situational buffs (at a fight's first choice and on the pulse); `canReach`'s standing test (a floor within fFallDamageDistanceMin; the player's point only in the walking
body); the GMSTs forwarded (commands.rs `AI_GMSTS`). The player has no sheet: the Scripts panel's "Player stealth" gives
sneaking, Sneak, Agility, Luck, boots' weight and fatigue (Ctrl sneaks in the walking body).
Not modeled: the roll in the combat's target choice (how often the game asks is not read, and a roll each frame would not
match it); detectPresence (no theft or activation layer); a creature observer's Sneak (the Preview has none of a
creature's stealth value); an auto-calculated NPC's skills (0, as `GetSneak` answers); canReachPosition's swim test and
shortcuts; the flag bits 29 and 30.
