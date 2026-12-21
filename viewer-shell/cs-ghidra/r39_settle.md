# r39_settle: pushing the r37 / r38 medium and low items to high (2026-12-14)

Read in `/Morrowind.Original.exe` over Ghidra HTTP, own tab (tab-1; `preview_start` handed back the id "seed" for the
tab it opened, so I never ran scripts there and drove a second, blank tab instead). Read only, nothing renamed.
Facts in my own words. Evidence is addresses; stack and register reasoning was done on the disassembly where the
decompiler drops the `this` register. GMST names come from the index table (`editcore/data/gmst_names.txt`, index =
decimal of the hex the code passes). Defaults quoted are the exe's table: `/Morrowind.esm` is NOT on this machine (the
only copies are 324-byte test stubs), so every "the ESM may override" is still open for the Preview to read at run time.

Corrections to older notes are marked **CORRECTION**. Overall confidence per item at the end of each section.

---

## 1. Which rule picks the target: HIGH, and r38's own two readings were both partly wrong

**Verdict.** The nearest-valid rule (0x549fb0) decides the target every frame of a fight. The first-in-list rule
(0x558b40) only runs inside the end-of-combat routine when it is called "unforced" (the "do I still have anyone to
fight?" check), and what it picks there is overwritten by 0x549fb0 on the actor's next combat frame.

When each runs:
- 0x52eaa0 (the per-actor state machine, one call per actor per frame): the combat mode (+0xdc == 3) calls the combat
  loop 0x559120 every frame. Separately, every (+0xac + 1.0) seconds of accumulated frame time it calls the scan
  0x558bc0, whatever the mode. The scan returns early in a fight that has a live target (it only drops a dead or
  disabled target), and can only choose a target when +0xec is empty.
- 0x559120, in this order: dead states 0x12/0x13 end the fight (forced); then 0x549fb0; if that finds nobody, 0x54a7a0;
  if that also fails, forced end (0x558720 with force 1, so 0x558b40 is NOT consulted). Then 0x539410 / 0x538f00
  (mode choice), the line-of-sight test, the mode handler.
- 0x549fb0 clears the target, then walks the whole enemy list (+0x80): for each entry the 3D distance (0x53ad70); the
  PLAYER, if he is in the list, has the combat-distance setting taken off his distance (the controller's first float,
  copied from GMST 1204 = fCombatDistance, 128, in its constructor 0x537120); an entry qualifies if its distance is
  at most the running best (starts at 4000.0) AND the validity test 0x5588f0 passes; a later entry with an equal
  distance wins (the compare is "at most"). So: nearest valid within 4000 units, ties to the later list entry.
- **CORRECTION (r38_ai, and r39_backlog S7 repeated it).** The 128 bonus is for the PLAYER as a candidate, not for
  "the current target". Evidence: at 0x549fde the code stores the player (0x40ff20) in a stack slot; at 0x54a038 the
  compare loads that slot and compares the candidate against it (I resolved the slot offsets across the pushes between
  0x549fbb and 0x54a03f). There is no stickiness for the current target at all: two non-player enemies at similar
  distances can swap every frame.
- 0x54a7a0 (fallback when no valid enemy is within reach): if the player is in combat, alive, and the actor is in the
  PLAYER's enemy list, the target becomes the player, and the combat mode is forced to 7 (flee: 0x559120 stores 7 at
  controller+0x28). Otherwise the fight ends.
- 0x558b40: clears the target, walks the list in insertion order, sets the target to the first entry that passes
  0x5588f0 and returns whether a target exists. Its only caller is 0x558720. 0x558720 with force 0 returns at once when
  0x558b40 found someone. The unforced callers (from disassembly of each push): 0x568794 (in 0x568780, when actor flag
  bit 15 is set), 0x557cbc (the kill branch of 0x557840, for the PLAYER, after the dead victim is struck from the
  player's list and it became empty) and 0x54e04d (0x54dd10, werewolf change, for every in-combat actor). Forced
  callers (push 1): StopCombat's loops, 0x559120 (twice), the death routine 0x523aa0, 0x565090 (package event for mode
  3), 0x461881 / 0x461a61.
- Validity 0x5588f0 (shared by both): other is not null, not state 0x12/0x13, active and not disabled, not the actor
  itself; if the other has invisibility (+0x34c > 0) or chameleon (+0x31c > 0) it must pass the detection test
  0x570600; then in-reach-and-visible (0x53b830) is valid at once; otherwise a non-flyer is valid only if the actor can
  path to it (0x528630) and the distance is positive; flyers and swimmers have a height test using fCombatDistance and
  the reach (0x5584c0).
- First enemy becomes the target at all only through AddEnemy 0x530470 ("if +0xec is empty, take this one") and the
  scan; both only fire when the target slot is empty.

**Wraithguard.** In a fight use "nearest valid within 4000, player enemy 128 nearer, equal distance: later list entry"
each combat tick; list order only matters when the target slot is empty (AddEnemy, first enemy). One-on-one is
identical either way. Confidence: **HIGH** (decompiled, stack slots resolved on the disassembly, callers enumerated).

---

## 2. StopCombat (0x5564f0): HIGH, neither "only the script's actor" nor "every actor"

The script case (0x5073c6, call at 0x5073df) loads the script's actor into ECX (0x5073dd). 0x5564f0 reads the actor's
target (+0xec), then walks the actor's SECOND list (+0x94, see 3; helper 0x521b50 returns this+0x94, 0x521b60 returns
this+0x80) and ends combat (0x558720, force 1) for every member that has the in-combat bit (+0x10 bit 16). If the actor
had a target, it does the same loop on the TARGET's second list. Evidence: disassembly 0x5564f9-0x55657d (two
loops, both push 1).

So StopCombat ends the fight of the script's actor (every actor is in its own second list, see 3), everyone allied to
it (followers, escorted), and, when it had a target, that target and the target's allies. It does not touch the other
actors in the cell. Note: it ends combat for the members of both groups, but does not remove the target from enemy
lists the way a death does; each ended actor clears its own enemy list and target (0x558720), so the other side stops
too. Argument: none (the case reads no argument; the player as script actor works the same way). The script's actor
must have an AI (0x50f710 test at 0x5073d0; that is the in-combat bit, checked as "may be ended").
**CORRECTION** to r38_start ("EVERY actor with bit 16 in the active list"): that came from the loop over a list whose
owner the decompiler had lost; the owner is the actor / target, and the list is the +0x94 group.
Wraithguard: `StopCombat` should end A, A's allies, and A's target plus its allies (today: A only). In a
one-on-one fight with no followers this is the pair of A and its target. Confidence: **HIGH** (disassembled).

---

## 3. The +0x94 second list and who joins a fight: HIGH on the list, HIGH on joining

**What the list is.** An actor's ALLY GROUP: the set of actors that stand together, always including the actor itself.
- Reset to "just me": 0x521c80 removes the actor from each other member's group, empties its own list and adds itself
  back. Called from the base actor constructor (0x51f970, call at 0x51fa40), from 0x556320 (friendly fire breaks the
  alliance) and from 0x464fb0 / 0x4650d0 (escort-via-script setup).
- Merge: 0x521b70 joins a new actor into the group (it also removes every mutual enemy entry between the newcomer and
  the members, and clears targets that pointed at each other). Called from the package setters of Follow (0x534d70,
  package kind 2) and Escort (0x535730, package kind 3): when a follow/escort package is given its target, the
  two actors' groups merge. 0x5648e0 rebuilds the player's group from the active packages (kinds 2 and 3) when a
  package changes (called from the package event 0x565090).
- The player's group is the list of his followers: the travel-service price (0x619170) multiplies the fare by the number
  of his group members (excluding himself) that are within a distance, which is the companions-go-with-you rule.
Confidence: HIGH (all of the above read; the kinds 2/3 are the package type numbers of the setters).

**Who joins.**
- 0x556320(a, b) (the hit reaction; GUESS_StartGuardResponse is the wrong name, it is not about guards): if b is in a's
  group, a leaves the group first; then every ACTIVE, ENABLED member of a's group gets b's whole group added to its
  enemy list (set union, 0x47e3c0) and b added by AddEnemy (so it becomes a combat target if it had none); then the
  same for b's group against a's group. Exception: when the other side is the player (+0x228 == 2) and the member's
  script has a local short named OnPCHitMe, the member's variable is set to 1 INSTEAD of fighting (the script decides).
  Evidence: full disassembly 0x556320-0x5564e2.
- It is called from the weapon hit (0x556f40, when either fighter is not yet in combat, victim in the attacker's
  enemies or the attacker is the player hitting a non-ally), the harmful-spell hit (0x516d90) and the scan
  (0x558bc0, "fight" result when the target is not yet in my group).
- **The player hitting an ally** (a member of the attacker's group): the victim's counter at +0x36e takes the first
  three hits without turning hostile (hits 1-3: counter 0,1,2 -> not hostile; the fourth: hostile). Reset by 0x558720
  and 0x556ed0 (0x556ed0 is the "is this blow hostile" gate: for a player attacker and a non-player victim it is the
  group test plus this counter; for anyone else it is "is the attacker in the victim's enemy list").
- Bystanders do NOT join: 0x531d70 (the "join" score, 100 when a different actor within 640 units is in combat, I am
  not in combat, not idle-flagged, and the pair are not allied or enemies) leads to 0x531e70, which puts the bystander
  in mode 4. Mode 4 is 0x531f20 whose profiling string is "ActorState::Avoid": it walks AWAY from the nearest fighter
  within 640 units (it is a flee-from-the-fight reaction). **CORRECTION** to r38_start 1c/1d ("pulls a bystander
  toward a mode-4 reaction (not into the fight)": right that it is not a fight, but the reaction is to avoid).
- Guards and faction help: crime path only (0x530fb0 returns unless the offender is the player). No faction call
  for NPC-vs-NPC. fAlarmRadius is only the witness range.
Confidence: **HIGH**.

---

## 4. Attack type numbering and the 0x5373b0 pick: HIGH

- Numbering: 1 = slash, 2 = chop, 3 = thrust, 4 = shot (bow, crossbow, thrown), 5 / 6 / 7 = a creature's three attacks.
  Three independent proofs: (a) 0x5565a0 (the minimum-damage getter by type) reads +0x6c for type 1, +0x6a for 2,
  +0x6e for 3, +0x6a for 4 (the in-memory weapon record order is chop 0x6a/0x6b, slash 0x6c/0x6d, thrust 0x6e/0x6f);
  (b) 0x5373b0's ids (1, 3, 2) sit beside the byte pairs (0x6c+0x6d, 0x6e+0x6f, 0x6a+0x6b), so id 1 is slash, id 3
  thrust, id 2 chop; (c) the swing start 0x5411c0 takes its animation key block from the type: type 1 keys 6-10, type 2
  keys 0x11-0x15, type 3 keys 0x1c-0x20, and the key-name table (0x78abc8, rows of eight) lists Slash first, then
  Chop, then Thrust.
- 0x5373b0: r = random % 100. Weapon in the weapon slot (+0x388): ratings are (min + max) of slash (0x6c+0x6d), thrust
  (0x6e+0x6f), chop (0x6a+0x6b), paired with ids 1, 3, 2; sorted ascending by rating (swap only on strictly-less, so
  equal ratings keep the order slash, thrust, chop); r > 90 returns the WORST (9%), r 81-90 the MIDDLE (10%), r 0-80 the
  BEST (81%). No weapon: r < 33 slash, r 33-65 chop, r 66-99 thrust. Slash/chop/thrust letters and the 81/10/9
  split: confirmed, r38_hit/r38_anim's "10/10/80, which end not settled" is settled: 81% best.
- Who calls it: 0x54a290 maps the actor's weapon class (0x54d330: group 137 HandToHand if no weapon, 145 for lockpick /
  probe, else the weapon-type table 0x7a8c44) through the class table 0x78b0a8 (static data, readable): groups
  131-136 (creature Attack1-3) = class 2 -> type 5/6/7 by r < 33, < 66, else; groups 138-140 (crossbow, bow, thrown) =
  class 3 -> type 4 unless swimming (flag +8 bit 11); groups 137, 141-143 = class 7 -> 0x5373b0; 144 (Shield) = 4;
  145 (pick/probe) = 5 (no attack). Weapon type -> group: types 0,1,3,7 (short, long 1H, blunt 1H, axe 1H) -> 141
  WeaponOneHand; 2,4,8 -> 142 WeaponTwoHand; 5,6 -> 143 WeaponTwoWide; 9 bow -> 139; 10 crossbow -> 138; 11 thrown -> 140.
- The swing strength is rand%100 x 0.01 + 0.1, capped at 1.0 (0x54a290 at the same place). **A newly found detail:** the
  attack-voice roll at the start of the swing (0x5411c0) fires for an NPC attacker whose target is any NPC or the
  player (target kind byte != 0), with chance iVoiceAttackOdds (index 0x45d = 1117, 30). r38_ai said "NPC attacking the
  player"; creatures as targets are excluded, not NPCs. AddEnemy (0x530470) separately has an NPC say Attack with no roll.
Confidence: **HIGH**.

---

## 5. Death threshold: HIGH, and the answer depends on which path

Two thresholds exist, so r38 ("at or below 1.0") and r39_backlog S5 ("strictly below 1.0") were each right for one path:
- **The direct damage path** (0x557cf0, ApplyFinalHealthDamage; used by weapon hits 0x5568f0 and by 0x5577f0):
  after subtracting the damage from the health stat (+0x2b4, helper 0x401150) it reads health and kills when
  health <= 1.0 (disassembly 0x557fe0: compare with 1.0, test the "less or equal" bits; the constant at 0x746470 is 1.0).
- **The per-frame update** (0x524070 for NPCs and creatures, 0x567cb0 for the player): kills when health < 1.0 strictly
  (0x5241b3 tests only the "less" bit). This catches drain, poison, fall damage and other health loss that does not go
  through 0x557cf0.
- Both set the dying state 0x12 (immediately counted as dead by every validity test), choose the death animation
  (0x53f120: random % 100: 0-19 Death5 (group 0x1f), 20-39 Death4, 40-59 Death3, 60-79 Death2, 80-99 Death1; knocked
  down -> DeathKnockDown 0x20, knocked out -> DeathKnockOut 0x21; swimming uses random % 99 over SwimDeath
  0x24-0x26 plus the swim knock-down/out pair), play the Say line type 4, and clear the health stat to 0.
- The death routine 0x523aa0 (vtable slot +0xb8, creature 0x74ac04, NPC 0x74af24, player 0x74b05c) runs LATER: when the
  animation update (0x523961) sees state 0x13, which the animation system sets when the death group ends. So OnDeath
  fires after the death animation completes, not at the moment of the blow.
- Fatigue < 0 (stat +0x2d8) in the same two per-frame functions: state 0xf, flag OnKnockout (0x20); also flag set at
  0x508521 (script) and 0x527740 (0x527680, fatigue clamp). Knocked-down state is 0xe (damage knockdown 0x557840).
Wraithguard: damage path `health <= 1`, per-frame path `health < 1`. Confidence: **HIGH**.

---

## 6. Block: HIGH on the code, the ESM values stay unread

The call chain: attacker's Hit key -> 0x556f40; the block roll happens at the release in 0x5557f0 (TryBlockAttack),
setting the attacker's flag at +0xfc; at the Hit key 0x556f40 sees the flag and takes the block path.
- Gate (0x5557f0, all must hold): defender exists, can act (0x527580), paralysis counter (+0x348) < 1, an EQUIPPED
  shield in the defender's slot +0x390 (see below), defender state byte (+0xdd) is 0 (idle), 2 (winding up) or 0x11
  (the ready state); if either actor has no scene node, the block is simply true (0x5557d0 path: "return 1").
- Angle: the two unit vectors are the defender's facing and the direction defender-to-attacker; dot > 0 (attacker in
  the front half-plane) AND the cross value (a sine in [-1, 1]) lies in [fCombatBlockLeftAngle (index 0x4bb = 1211,
  -90), fCombatBlockRightAngle (0x4bc = 1212, 30)]. At the exe values the second test never rejects. The attack-side
  test (0x554f20) is the same kind (fCombatAngleXY 1205 = 60, fCombatAngleZ 1206 = 60 against a sine).
- Chance = round(F(def) x (fSwingBlockBase 0.5 + fSwingBlockMult 0.5 x s) x (Block + 0.2 Agility + 0.1 Luck) [x 1.25 when
  the defender's flag +8 bit 0 is clear = not moving forward = fBlockStillBonus 1.25] - F(att) x (the attacker's weapon
  skill + 0.2 Agility + 0.1 Luck)), clamped (min first, then max) to iBlockMinChance (1033; exe 5) .. iBlockMaxChance
  (1034; exe 50); blocked when chance > 0 and random % 100 < chance. The agility and luck getters (stat slots 0x9e and
  0xaa) are the same ones the hit chance uses.
- Block skill is skill 0 (vfunc +0xd4 with 0). The shield-pick threshold in 0x5379e0 uses skill 0x11 = Unarmored times
  GMSTs 998 and 999 (fUnarmoredBase1, fUnarmoredBase2): the shield must beat the unarmored floor. **CORRECTION** to
  r37 3 ("terms read, names not mapped"): they are fUnarmoredBase1 and fUnarmoredBase2.
- The shield slot: +0x390 holds the actor's equipped SHIELD (armor type 8; 0x52d5b0 and 0x496e60(8) fill it, 0x496710
  clears it when the item is unequipped or removed; +0x388 weapon, +0x38c ammo-side slot, +0x394 light). The shield is
  kept equipped only while a one-handed weapon, a thrown weapon (groups 0x8c, 0x8d) or no weapon is drawn; with a
  two-handed weapon, bow or crossbow it is cleared (0x52d5b0). **CORRECTION** to r38_ai 3 ("the slot 0x538f00 fills
  with the best shield, 0x5379e0"): 0x5379e0 only chooses the best shield in the inventory for the controller
  (+0x18); the actor's block slot is the equipped one. A carried but unequipped shield never blocks.
- On a block: the blow does no damage; the shield sound by weight class (0x4a0f30 -> sounds), the shield loses
  condition by the blow's damage (0x558690: condition at entry +0xc minus trunc(damage); at zero the shield is
  unequipped and +0x390 cleared), fatigue is spent. For projectiles there is no block (r39_ranged).
- ESM values: not readable here (stub files only). The tooling's GMST list (UESP, stored copy; not an ESM read) shows
  the same -90 / 30 / 60 / 60 as the exe but iBlockMinChance 10 and fHandToHandReach 1.0 against the exe's 5 and 0.7:
  the ESM may carry different values for some of these. The Preview should read all of them from the loaded ESM.
Confidence: **HIGH** (code), the ESM values **open** (file not available; why: no real Morrowind.esm on this machine).

---

## 7. GetAttacked / OnDeath / OnKnockout / OnMurder: who sets and clears: HIGH

Two different stores.

**Script event flags** (OnDeath 0x10, OnKnockout 0x20, OnMurder 0x40; also 1 = activated, 2 = another event): bits in
a small data node of kind 9 on the REFERENCE (0x4e55a0 sets, 0x4e55e0 clears, 0x4e5520 tests; r39_backlog's
GUESS names "ActivationFlag" are too narrow). The readers (script cases 0x50a2ec OnDeath, 0x50a316 OnKnockout,
0x50a340 OnMurder) test the bit, store it as the result, then CLEAR it unconditionally: one shot per event.
- OnDeath 0x10: set once, by the death routine 0x523aa0 (0x523d41). It runs when the death animation ends (5).
- OnKnockout 0x20: set when fatigue < 0 puts the actor in state 0xf (0x524070 at 0x524172 for NPCs/creatures, 0x567cb0 at
  0x567eaf for the player, 0x527680 fatigue clamp at 0x527740) and by a script path at 0x508521.
- OnMurder 0x40: set by the death routine only when the dying actor's alert byte (+0x224) is 3 (0x523af8), and it then
  resets the byte to 0xff. The byte becomes 3 only in 0x557840 (kill branch, at 0x557b61): victim is an NPC or the
  player (+0x228 != 0), not a werewolf (flag +0x10 bit 10 clear), its enemy list contains the player or is empty, and
  its group's alert state is "none/0/2" (not 1, not 3). **CORRECTION** to r38_start ("set when the killer is the
  player or the witnessed-murder path"): the killer is never tested. A peaceful NPC killed by anything (an NPC, a spell,
  a trap, a fall) while its list holds nobody or only the player is a murder; an NPC attacked by an NPC has that NPC
  in its list (0x556320 adds it first) and is not.
- Note +0x224 = the "alert" byte of the actor's group: 0xff none; 0 = the assaulted side, 1 = the aggressor side (set in
  the weapon-hit and spell-hit blocks, and by the scan and StartCombat), 2 = crime/guard state (0x531125), 3 = marked
  victim. 0x556e50(state) writes it for every active member of the owner's group not already at 3; 0x556de0 reads the
  first active member's value.

**GetAttacked** (case 0x50c82a) returns bit 17 (0x20000) of the ACTOR's own flags (0x50f660). It is set by:
- StartCombat (0x5073b4 via 0x50f670 on the TARGET), when the target's group has no alert state yet (state -1 or 0);
  **CORRECTION** to r38_start 1 ("Nothing is set on the foe"): the target gets GetAttacked and its group state is set
  to 0 (and the starter's group to 1).
- A weapon hit (0x556f40 at 0x557178) and a harmful spell hit (0x516d90 at 0x5173df), on a non-creature victim whose
  group has no alert state and whose bit 10 is clear, when the attacker's group contains the player (the player or his
  followers/escorts hit it).
- the scan (0x558bc0 at 0x558fde: marks the target of a "fight" result).
It is CLEARED by nothing I could find: the clear form 0x50f670(0) has no caller, and a search of the whole program for
the mask finds only that function. So it stays true until the actor object is rebuilt (cell unload / reload). Confidence: HIGH
for the setters, MEDIUM-HIGH that nothing else clears it (a whole-flag overwrite by a loader is possible; I did not
check the save loader).
The "unaware" bit (+0x10 bit 27, critical hit) is set in 0x556f40 and cleared at its end (r39_down 3 has it).
Critical hits are only possible against the PLAYER's blows: the detection roll 0x570600 returns "detected" at once for
any observed actor that is not the player (first test at 0x570604), so only the player can be unnoticed.

---

## 8. Constant-enchantment removal at end of combat: HIGH

- The test is `+0x228 != 2`. +0x228 is the actor kind byte: 0 creature (0x65d68c), 1 NPC (0x54cabf), 2 player (set in
  the player class constructors 0x565c0b and 0x5662f0; the player class derives from the NPC class). Confirmed by the
  constructors and by the identity use (0x40ff20 is "the player" everywhere this byte is 2). So the removal and the
  clear of +0x36e (the friendly-fire counter) run for every actor except the player, once per end of combat
  (0x558720 at 0x55888c; also the dying actor's own forced end).
- What it does: 0x52d010 walks the entry list on the actor's record (reference +0x28, list at +0x58: the same
  inventory entries the equipment slots +0x388..+0x394 point into) and, for every item whose enchantment type is 3
  (constant effect), asks the active-effect manager (0x454df0 on the world's +0x70) to drop that entry's effects. It does
  not test "equipped". (MEDIUM on whether non-equipped items matter: I did not read 0x454a60's own filter. An unequipped
  constant-effect item has no effect anyway in normal play.)
- **Re-applied later: yes, at the start of the next fight.** 0x52cf40 is the mirror: the same walk, for every
  constant-effect item it ADDS the effects again (0x454a60); it is called from AddEnemy (0x530656) when an actor is
  added as a new enemy / enters combat, after the combat object is made. For the player it also shows a message.
  Equip (0x4958b0) and unequip (0x496710, 0x4968a1) handle the same effects item by item.
  So: NPCs and creatures carry their constant effects while peaceful, lose them when a fight ends, and get them back at
  the next AddEnemy. The Code Patch drops the removal call.
Confidence: **HIGH** (kind byte and both walks read; one detail MEDIUM as above).

---

## 9. Everything else below high

| # | Item (source) | Was | Now | Evidence / why it stays |
|---|---|---|---|---|
| a | Bolt speed setting index 0x463 (r37 1) | medium | **HIGH** | Index 0x463 = 1123 = fTargetSpellMaxSpeed (default 1000) in the index table. |
| b | NPC auto-equip armor floor terms (r37 3) | partly named | **HIGH** | 0x3e6/0x3e7 = 998/999 = fUnarmoredBase1/2 (6). Clothing "by value, strictly greater" and the beast part tests: confirmed in r39_backlog S6 (HIGH). |
| c | GetWeaponType with a lockpick or probe (r37 1) | "a field not read" | **HIGH** | The weapon record keeps its data at +0x54 (type at +0x5c); lockpick/probe records keep an embedded 32-byte name at +0x44, model at +0x68, icon +0x88, data from +0xa8 (loaders 0x4a60b0, 0x4a6b70 vs 0x4f2490). So the byte read is the 25th character of the item's name: 0 for any name of 24 characters or fewer, otherwise that character's code (signed). Vanilla names are all shorter: answer 0 in practice. |
| d | Death threshold (r38) | medium-high | **HIGH** | Section 5. |
| e | Block / angle formulas (r38) | high code | **HIGH** | Section 6; ESM values open. |
| f | StopSound torch loops (r37 1) | low | **low, cannot be settled statically** | Torch loops are light-reference entries with no sound record; to show them stop I need the code that creates the torch sound entry and the remove-sound routine's test against it, which sits behind a virtual call I could not resolve without a running game. |
| g | RaiseRank / LowerRank saved or not (r37 1) | medium | **medium** | The case marks the REFERENCE modified (a virtual call) before changing the byte in the actor's data block. Whether the NPC reference's save record includes that data block needs the reference save writer for NPCs (not located in the budget). I now lean that it IS saved if that block is part of the reference record; r37's "likely not saved" is unverified. Do not tell modders either way. Settled: not saved (`r52_followups.md` 5). |
| h | GetSpellEffects: Preview counts known spells (r37 1) | open | **settled as a Preview gap** | The game only counts an effect that is IN FORCE from a spell source. Narrow `getspelleffects` to abilities and active effects. |
| i | Combat: strafing, turn rate, creature attack classes (r38_ai) | medium/low | strafing HIGH, turn rate open | 0x549b80 read in r38_ai (high); turn rate not traced (needs the movement object's turn call 0x524c50). |
| j | "Sheathing: not seen" at end of combat (r38 1) | medium-low | **MEDIUM** | 0x558720 does not sheathe; the no-path and target-dead branches of 0x559120 call 0x561a20 / 0x55eba0 (movement stop). The weapon-draw state is driven by the stance logic. Not settled. |
| k | A death's lists (r38 1) | high | **HIGH** | 0x523aa0 empties the dead actor from every list in +0x84/+0x98 and runs 0x558720(1). |
| l | Game compiler: tag letters 0x41-0x54, Random under 256 in a condition (r37 2) | medium / medium-low | **unchanged** | The scan is a ~3 KB state machine; proving the exact trigger set needs executing it with crafted inputs, which static reading cannot do exhaustively. |
| m | Render sort: depth function (r37 4) | medium | **unchanged** | Needs the D3D state setup in the renderer; not a combat topic, not in this pass. |
| n | Fatigue regen in fights (r38 4) | "exe's not read" | read by r39_down | formula there; not repeated. |
| o | Critical hit rule (r38 3) | medium-low | **HIGH** | Section 7 last paragraph (flag set in 0x556f40, only the player can be unnoticed). |
| p | Knockdown X (r38_anim) | low | **HIGH** | The stat slot 0x9e is Agility: 0x5557f0 and 0x570600 use it with the 0.2 weight beside Luck (slot 0xaa, 0.1). The `+0x38` byte tested in 0x557840 is the CURRENT animation group (the byte at +0x38 of the object at +0xcc), excluded for groups 0x13-0x1a = Hit1-5 and SwimHit1-3. |
| q | OnPCHitMe (r38) | - | **HIGH** | A local short on the member's script, set to 1 by 0x556320 instead of the member fighting when the other side is the player. |

## What to change in Wraithguard (ranked)

1. Fight target: nearest valid enemy within 4000, player 128 nearer, ties to the later entry, every combat frame (1).
2. StopCombat ends the actor, its group, its target and the target's group (2).
3. Add ally groups (self + Follow/Escort partners); a hit makes each member of each side the enemy of the other side's whole group;
   the player's tolerance for three hits on a follower (3).
4. Death: `<= 1` on a direct blow, `< 1` per frame; OnDeath after the death animation; OnKnockout when fatigue < 0 (5, 7).
5. OnMurder: not keyed to the killer: set when the victim (NPC/player, not werewolf) dies with only the player or nobody
   in its enemy list and its group not in the aggressor state (7). GetAttacked: set, never cleared (7).
6. Shield: equipped only; block only with an equipped shield; angle tests never reject at -90/30/60/60 (6).
7. Constant enchantments: drop at end of combat for non-players, restore at the next AddEnemy (8).
8. Bystanders avoid (mode 4), they do not join (3).
