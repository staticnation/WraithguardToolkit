# r39: knockdown, knockout, fatigue return, the unaware (critical) hit, death threshold (unpatched game)

Read 2026-12-14 in `/Morrowind.Original.exe` over Ghidra HTTP (own tab), facts only. Notation: actor +0xdd = body state byte,
+0xdc = a second mode byte, +0xe1/+0xe2 = the slot / group a state-1 ("playing a group") actor waits on, +0xdf = a pending
reaction request, +0x10 = actor flag dword, +8 = movement flag word, +0x2d8 fatigue stat, +0x2b4 health, +0x290 Endurance,
+0x278 Agility, +0x2a8 Luck, +0x344 blind. A stat object holds max at +4 and current at +8; its first vfunc returns current.
GMST ids are decimal index = hex id in `editcore/data/gmst_names.txt` (table 0x794800 + id*0x14, default at entry +8 int / +12 float).
States seen: 0 idle, 1 playing a named group, 0xe knocked down, 0xf knocked out, 0x11, 0x12 dying, 0x13 dead.
Groups: 0x22 KnockDown, 0x23 KnockOut, 0x29 SwimKnockOut, 0x2a SwimKnockDown (0x78a970 names; kinds at 0x78b0a8: 0x22 kind 0 = plays once,
0x23 and 0x29 kind 1 = the looping kind like Idle).
"Unpatched game" = what the exe does; the ESM's GMST values override the exe defaults quoted here.

## 1. Knockdown and knockout

### 1a. What sets them
- **Knockdown** (TryKnockDownTarget 0x557840, args: victim, damage before armor, died flag; callers 0x5568f0 ProcessWeaponHitResult and 0x5577f0 direct
  damage). Only runs its test when the died flag is 0 (a second branch handles the died case: bookkeeping, not a knockdown). Test, in order: damage > 0.0;
  the victim "can act" (0x527580: fatigue >= 0, not already state 0xe/0xf, not state 1 playing group 0x22/0x23); the victim record byte +0x38 not in 0x13..0x1a
  (unidentified); then `fKnockDownMult(0x457, 0.5) x Agility <= damage` AND `rand()%100 >= iKnockDownOddsBase(0x458, 25) + Agility x iKnockDownOddsMult(0x459, 25) x 0.01`
  -> state := 0xe (and 0x455610 on the actor's ref, which marks other AI packages that point at it). Otherwise stagger (pending request 0x22 -> Hit1..Hit5 pick; r38). **High** (decompile + both call sites read).
- **Knockout**: two places, both state := 0xf, then script flag OnKnockout (0x20) is raised (0x4e55a0).
  - 0x527680 (ClampActorFatigue; every fatigue change goes through it): after `fatigue += delta`, if the caller's flag is 0 (hand-to-hand damage 0x5581b0 passes 0;
    swing, block, run, sneak and swim costs pass 1, which clamps at 0 and skips the test) and `fatigue <= 0.0` (disassembled: TEST AH,0x41, so zero counts), the actor
    is knocked out unless already in state 0x13, 0x12, 0xf, or state 1 playing group 0x23.
  - The actor tick (0x524070 for NPCs and creatures, 0x567cb0 for the player; both disassembled): every tick, `fatigue < 0.0` strictly (TEST AH,1) with the same exclusions -> state 0xf.
    This catches drains, Damage Fatigue and anything that writes the stat directly. It also fires from state 0xe (a downed actor can be knocked out).
  - Side effect: when the actor's +8 bit 11 is set (the swim flag the animation code uses to pick Swim groups) the +0xdc byte is set to 0xe and a short at +0x36c is set to
    iGreetDuration (id 0x4a8, 3) - purpose unknown (low); for the player also flag 0x8000 on the player actor.
  **High** for the thresholds.

### 1b. What lets it stand
- **Knocked down (0xe)**: no fatigue test at all. The animation pass (0x53fba0, case 0xe) converts the state to state 1 on the lower slot with group KnockDown (0x22; SwimKnockDown 0x2a
  when the swim flag is set), clears the pending reaction, and drops a held spell effect object. State 1 then waits on that group: when the lower slot is no longer playing it (the
  non-looping group finished; the animation code writes group -1 when a once-group ends, as the death check at the end of 0x540a90 relies on) the state goes back to 0 and the AI resumes.
  So the time down = the KnockDown group's length in the creature/NPC animation file (not in the exe). **High** for the mechanism; the length is data (unknown here).
- **Knocked out (0xf)**, 0x53fba0 case 0xf: each tick requests group 0x23 on all three slots with request mode 1 (SwimKnockOut 0x29 when the swim flag is set or +0xdc = 0xe), clears the
  pending reaction, then tests **current fatigue > 0.0** (strict; disassembled FCOMP vs 0.0, TEST AH,0x41, JNZ skip). Not a GMST, not a fraction of max, not a timer.
  While fatigue <= 0 it stays in 0xf (the group is held in its loop, being a kind-1 group). When fatigue > 0: slot fields +0x48/+0x4c/+0x50 of the anim record := 1, state := 1,
  slot 0, group 0x23: the request switches to "keep playing" (mode 8 in state 1), the hold ends and the clip plays out to its end; at the end state := 0. The player is the same (0x567cb0
  also clears flag 0x8000 and mode 0xe when fatigue > 0 in the swim case).
  Static's "stays down until some fatigue is back" = fatigue must climb from <= 0 to above 0; with the regen below that is a fraction of a second to a few seconds. **High** for the threshold.
- Which keys the KnockOut group uses: the group is kind 1, whose play modes (0x470ae0/0x470df0) use key slots 0..3; the key-name table at 0x78abc8 has "Loop Start", "Loop Stop", "Stop"
  among its names, so the group is Start -> loop (Loop Start..Loop Stop) -> Stop, loop held while down, the rest is the get-up. **Medium-high**: I did not read the animation files'
  keys, only the exe's table; the key index to name mapping (0 Start, 1 Loop Start, 2 Loop Stop, 3 Stop) is inferred from the mode code (index 3 is the "done" time, mode 2 starts at index 2).
- Hits while down or out: `fCombatKODamageMult` (0x407, 2.0) multiplies the blow in ApplyHitFrameDamage 0x556f40 when 0x5275d0 (state 0xe, or state 1 on group 0x22) OR 0x5275f0
  (state 0xf, or state 1 on group 0x23) is true: both knocked down and knocked out take x2. The victim cannot evade (ComputeHitChance E term is 0 when it cannot act, and when fatigue < 0),
  cannot be knocked down again, is not staggered, and the AI treats it as unavailable (0x527580). Hand-to-hand on a downed target goes to health at fHandtoHandHealthPer (0x405, 0.1)
  instead of to fatigue; DeathKnockDown / DeathKnockOut groups are chosen for a death while down/out (r38). **High**. Nothing else (no timer, no extra damage type).

## 2. Fatigue return (exact)

- **In the world** (0x5272c0, called every actor tick from 0x524070 and 0x567cb0; skips states 0x12/0x13 only; the tick itself returns early for an actor whose flag +0x10 bit 2 is clear):
  `if fatigue < max: fatigue += dt x (fFatigueReturnBase(0x3f0, exe 1.5) + fFatigueReturnMult(0x3f1, exe 1.0) x Endurance)`, clamped to max. dt = the frame time (global +0x2c).
  Disassembled to be sure of the operand order (mult x End + base). No dependence on: encumbrance, running or standing, combat, the actor's kind (same code for creatures, NPCs, the player),
  or the fraction of max. Endurance is the current (fortified/drained) value. fEndFatigueMult is NOT used here. Running (+8 bit 9), sneaking (+8 bit 10), swimming and jumping subtract their
  own per-second costs in the same tick (fFatigueRunBase/Mult 0x3f9/0x3fa 1.5/1.5, sneak 0x401/0x402 1.5/1.5, swim 0x3fd..0x400 in 0x527870) through 0x527680 with the clamp flag, so
  fatigue never drops below 0 by movement. **High**.
  Consequence for the Preview: a fight does not slow it; the exe has no OpenMW-style burden term (r38's draft with (1 - burden/capacity) x fEndFatigueMult is not the game's).
  With the exe's own 1.5/1.0 the return is (1.5 + Endurance)/s, which no real game uses: the ESM sets both. I could not read the ESM defaults here (the only Morrowind.esm on this
  machine is a 324-byte stub); from memory of the CS the shipped values are about 2.5 and 0.02 (so about 3 per second at Endurance 25) - unverified.
- **Time passing** (0x52b610, called by the player's hourly update 0x56a620 and by the rest/wait screen code 0x6350b0, and the rest UI estimate 0x60f900):
  `fatigue += fEndFatigueMult(0x3f2, exe 0.01) x Endurance x (fFatigueReturnBase + fFatigueReturnMult x (1 - encumbrance/capacity)) x 3600`, clamped to max (corrected, R53: the operand is the actor's encumbrance statistic, +0x2cc; 0x56a620 is the jail sentence, not an hourly update). This is the only user of
  fEndFatigueMult. With param 0 it also restores health (+0.1 x Endurance per call, only above 0 health) and magicka. Medium-high on the call frequency (the x3600 suggests the per-hour use); the formula itself is **high**.

## 3. The unaware (critical) hit and the werewolf fists

- **The flag** is actor flag +0x10 bit 27 of the VICTIM. Set only in ApplyHitFrameDamage (0x556f40, at the engaged-hit block; also set by two minor writers at 0x5174e4 and 0x573b55 not read), cleared at the end of the same
  function (0x5577ce) after the damage is computed. Conditions to set it (all must hold): the attacker is the player; the victim is not the player; this hit is an "engaged" one (not a tolerated
  hit by the player on one of his own followers: the victim being in the attacker's second list at +0x94 absorbs the first three hits using a counter byte at the victim's +0x36e, a friendly-fire
  tolerance); none of the first-listed active actors in that list carries a +0x224 state (the block runs only when the scan yields -1), and the victim's +0x10 bit 10 is clear
  (the same bit marks a werewolf in 0x5568f0/0x54d160; it reads as "is a werewolf form" there, so a werewolf victim is never "unaware") -> then `FUN_00570c60` (DetectAttack, named by its own profiling string) is run
  for witnesses, and **the flag is set if `0x570960(victim, player)` returns 0**.
  0x570960: clears the victim's flag bits 29-30 and returns "noticed" only when the victim is active, not dead, can see the player (0x53b200: within the view distance global and a clear
  line of sight probe from 5 units above each origin), AND the sneak roll below returns 1. So the victim is "unaware" when it cannot see the player, or when it fails the sneak roll.
  Facing matters through the roll; being "in combat" does not by itself (a victim already in the player's follower list never gets here). Nothing about the attacker sneaking is required: the sneak
  term is simply 0 when the player is not sneaking, so a standing player is almost always noticed by a victim that can see him; a victim that cannot see him (behind a wall, out of range, asleep
  outside the view distance) is unaware. **Medium-high** on the gates (the follower list and +0x224 scan are decompile-level; I read the branch structure in assembly but not what +0x224 and +0x10 bit 10 name), **high** on the final test.
- **The sneak roll** (0x570600; only when the sneaker is the player, else returns noticed): `view = fSneakNoViewMult(0x4b1, 0.5)`, replaced by `fSneakViewMult(0x4b0, 1.5)` when the observer's facing angle to the
  sneaker (0x5264c0) is below 90 degrees or above 270 degrees. Sneaker side (zero unless sneaking, +8 bit 10): S = Sneak skill x fSneakSkillMult(0x4b2, 1.0) + 0.2 x Agility + 0.1 x Luck, plus
  fSneakBootMult(0x4b3, -0.5) x boot weight (0x526f30); x = fatigueTerm(sneaker) x S x (fSneakDistanceBase(0x4ad, 0.5) + fSneakDistanceMultiplier(0x4ae, 0.0005) x distance) + Chameleon(+0x31c) (+100 if Invisible +0x34c != 0).
  Observer side: y = ((Sneak skill + 0.2 Agility + 0.1 Luck of the observer) - Blind(+0x344)) x fatigueTerm(observer) x view. Success (unnoticed) iff `rand()%100 < x - y`. Success sets the observer's
  flag bit 29 and clears bit 30; failure the reverse. The groupings of the multiplications in the middle were reconstructed from the x87 order, so the exact product shape is **medium-high**; the constants and GMST ids are high.
- **fCombatCriticalStrikeMult** (0x408, exe 4.0): multiplies the blow in 0x556f40 when the victim's bit 27 is set, after the KO/knockdown x2 (so x8 on a downed unaware victim), and prints
  the message sTargetCriticalStrike (id 1215). Not applied in the hand-to-hand fatigue path? It is applied to the blow before the hand-to-hand branch, so fists to fatigue are also x4. **High** (decompile).
- **Werewolf fists**: minimum/maximum (0x54d160 / 0x54d250) = ftol(Hand to Hand skill x fMinHandToHandMult(0x403, 0.5)) / ftol(... x fMaxHandToHandMult(0x404, 1.0)); when the attacker's +0x10 bit 10 is
  set (werewolf form) the product is also multiplied by the float of the global variable **WereWolfClawMult** (the player's +0x5ac points at it; created with 1.0 if the plugin has none: 0x565b80; PCKnownWerewolf is created
  with 0 beside it). The skill is the actor's own Hand-to-Hand stat (+0x550); the werewolf form sets it from fWereWolfHandtoHand (id 1244, 100) - not re-read here. The min path skips the factor when the global is 0; the
  max path only when the pointer is null. A werewolf's blow never goes to fatigue; it takes x fHandtoHandHealthPer (0.1) into health (0x556f40) - r38_hit. The ESM's value of WereWolfClawMult is unverified (memory says a large
  number such as 25; not checked). **High** for the mechanism, **unverified** for the shipped value.

## 4. Death threshold

- ApplyFinalHealthDamage (0x557cf0): health -= damage (clamped at 0: 0x401150 with its clamp flag), then dead iff **health <= 1.0** (disassembled: FCOMP against the float at 0x746470 = 1.0, TEST AH,0x41, JZ not-dead:
  equal counts). Sets state 0x12, resets health stat via 0x401250(0,1), voice/sound; returns 1.
- The actor tick (0x524070 and the player's 0x567cb0, disassembled at 0x5241b3 / 0x567ef7): dead iff **health < 1.0** (TEST AH,1: strictly below). So an actor sitting at exactly 1.0 from
  a non-hit source (Set/Mod health, drain landing on 1.0) lives, while a hit that leaves it at 1.0 or less kills. The player at <= 1.0 after a hit is dead too (same function). The Preview's
  "keeps 0" differs: use <= 1.0 for hits, < 1.0 for ticks. **High**.

## Remaining below high

- Length of the KnockDown group and the exact key names/positions of KnockOut: animation data, not in the exe (medium-high for the names).
- Record byte +0x38 in 0x13..0x1a excluded from knockdown and stagger: not identified (low; it affects only some record kinds).
- ESM shipped values of fFatigueReturnBase/Mult, fEndFatigueMult and WereWolfClawMult: not readable here (unverified).
- The gate chain before the unaware flag (+0x224 scan, +0x10 bit 10): structure read, meaning of the two fields not named (medium-high).
- The +0x36c short set to iGreetDuration on a swim-state knockout: purpose not found (low, no effect on the questions).

## Ranked changes for the Preview (92_wg_combat.js)

1. Fatigue return: replace the OpenMW formula with dt x (fFatigueReturnBase + fFatigueReturnMult x Endurance) every tick for any actor with fatigue < max (no combat/burden term; fEndFatigueMult only in rest).
2. Knockout: KO when fatigue <= 0 after a hand-to-hand fatigue hit, or < 0 on any tick; stand when fatigue > 0 (play KnockOut's get-up after that); knockdown stands when the KnockDown clip ends (no fatigue test).
3. Death: <= 1.0 after a hit, < 1.0 on ticks.
4. Down/out victims: x fCombatKODamageMult for both states; unaware x fCombatCriticalStrikeMult stacking; the sneak roll above if the Preview models sneaking.

## Addendum 2026-12-23: running, swimming, sneaking (read in 0x567cb0, 0x524070, 0x527800, 0x527870, 0x565b80)  [H]

- Run (movement bit 9), each tick after the return: dt x (fFatigueRunBase + fFatigueRunMult x burden / capacity), clamped at 0.
  The player (0x567cb0) and everyone else (0x524070) alike.
- Swim: both callers test the swim bit (11) first, and the routine (0x527870) returns at once when that bit is set (0x5278b1). So the
  four fFatigueSwim* settings do nothing in the unpatched game. Swimming with Run costs the run's fatigue.
- Sneak (bit 10): charged in 0x524070 only. The player's tick has no such step: sneaking costs the player nothing.
- Always Run starts from `Morrowind.ini` `[General] Always Run`, 0 when missing (0x565eab).
