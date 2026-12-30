# r123: creatures with weapons, summoners who run, movement bits, skins

Game addresses are in the unpatched Morrowind.Original.exe. H = read in the code, M = inferred. The game and Play were not run.

## 1. Creatures use the weapons they carry (0x5375a0, 0x538f00, 0x52c770)

- H. The weapon score is asked for creatures too. It ends at once only for a creature whose FLAG lacks 0x4 (Weapon and Shield). With it, the choice is the NPC's: every weapon carried, skill x its best attack, the skill being the creature's own (combat, magic or stealth by the skill's specialization, 0x55a880). The pick is put on and readied (0x5392a3, 0x52c770), and a carried shield with it (0x5392d6).
- H. With a weapon in hand the attack is the weapon's: its group (WeaponOneHand and so on, 0x55aa70), its chop, slash or thrust least and most, x (0.5 + 0.01 x Strength), x condition (0x55a8c0, 0x55a9e0, 0x556660). The record's three attacks count only for swings of the kinds Attack1 to 3.
- H. With no weapon a Biped creature (FLAG 0x1) fights with HandToHand: combat x fMinHandToHandMult to x fMaxHandToHandMult. Only others use Attack1 to 3, or the swimming ones 3 groups on.
- H (data). Creatures with the flag and a weapon, or a leveled list with one, in their inventory: 24 in Morrowind.esm (skeletons, dremora, golden saints, their summoned kinds), 5 in Tribunal (goblins, Almalexia), 13 in Bloodmoon (rieklings, skeletons). Twelve more carry one without the flag and never use it, among them `scamp_creeper` and `dagoth vemyn`.
- Wraithguard: `actor_gear` has rows for NPCs only (`viewer-shell/src/cellviewer/commands.rs:4110`), and `weaponPick` returns at once for a creature (`92_wg_combat.js:779`). The flag reaches the page as `fighter.weaponShield` (`73_wg_scripts.js:4198`) and nothing reads it. `pickSwing` (`:157`) and `stance` (`:143`) already take a creature's weapon when it has one, but give every unarmed creature Attack1 to 3. So a skeleton with a sword hits with its record's attacks.
- Recommendation: gear rows for creatures with 0x4; let `weaponPick` run for them with the creature's skill; HandToHand for an unarmed Biped.
- Not read: which weapon such a creature shows before its first fight. Its clone code puts on shields only (r122 §8), so nothing is expected in its hand until it chooses (M).

## 2. A summoner with nothing better than its fists runs (0x5393b1-0x5393f9)

- H. When a decision ends in mode 3 (no weapon chosen, no attack spell worth it, no flight) and the actor has a summon of its own running (an active effect with the byte +0x11, effects 102 to 116), the mode becomes 7: it flees. It needs no Flee score.
- H. A weapon or attack spell in hand prevents it, as those are other modes. A creature without the Weapon and Shield flag counts as having no weapon, so a creature that summons runs once its summon is out and it has no attack spell to cast.
- H. The flight ends as any other: out of sight past fFleeDistance (0x52eeec), at once with Flee 0 while the foe can be attacked (0x539410), or at the next decision. With Flee 0 it is dropped and chosen again, so it may do little then (M).
- Wraithguard: `fleeWins` (`77_wg_ai.js:843`) goes by the score alone; `decide` (`92_wg_combat.js:1068`) gives melee.
- Recommendation: in the choice, no weapon + no spell + `_mg` with a summon -> flee.

## 3. Repeated casts (r40_combat §2.5, 6)

- H. The mode has two more writers than the earlier search had: 0x5591a5 (flee, when only the player is left as a target) and 0x52eeec (undecided, when a flight ends). Play has both (`73_wg_scripts.js:2461`, `:2499`). Neither ends mode 6 or 8. So the actor goes on casting its summon or buff until magicka 0, the fight's end or a new decision. The 49 functions that load the controller from an actor were searched by a script that follows the register, so a write by a less direct way could be missed.

## 4. The movement word (0x561e80, 0x562000, 0x561ee0, 0x561f50, 0x53f2d0)

- H. 0x1000 is a jump: `setJumping` sets it and then 0x4000. 0x4000 is off the ground, by a jump or a fall. 0x8000 is sliding down a slope. Which counts first when moving: flying 0x2000, swimming 0x800, jump, fall, slide, then walk or run (0x300).
- H. For the group: 0x4000 and 0x1000 give Jump. The plain walk groups are taken for walk (0x100), and as the last resort for swimming and flying. So a levitating actor uses walk groups.
- H. The stance offset (0x527ac0) is 0 unless the weapon is drawn; then HandToHand 15, one-handed, bow, crossbow, thrown, lockpick and probe 30, two-handed 45, two-handed wide 60. Play's `stance` agrees.

## 5. Models

- H. Skins: NiSkinData is a transform, a bone count, a partition link only from version 4.0.0.1, then per bone a transform, a bound, a 2-byte count and that many pairs of index and weight (0x6d0c90). NiSkinInstance is data, root and bones by link (0x6d19a0, 0x6d1a20). Bones are linked by number in the file, never by name, so there is no bone-name lookup.
- H. 0x410b00 is the enchantment shine, not a bone lookup as an open row had it.
- H. The general mesh loaders (0x4f0400, 0x4f1850) do nothing with stencil properties or property flags.

## Ranked

1. **H** `commands.rs:4110`, `92_wg_combat.js:779` creatures flagged Weapon and Shield never fight with the weapon they carry (skeletons, dremora, golden saints, goblins, rieklings).
2. **H** `77_wg_ai.js:843`, `92_wg_combat.js:1068` a summoner left with its fists should run while its summon is out.
3. **H**, low: `92_wg_combat.js:143`, `:157` an unarmed Biped creature should fight hand to hand.
