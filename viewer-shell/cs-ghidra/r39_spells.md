# r39: an NPC casting spells in a fight, unpatched (2026-12-14)

Read in `/Morrowind.Original.exe` (own tab, read only; names from the project's `/Morrowind.exe`). Facts only, in my own words.
GMST index = decimal of the hex the code passes to the float/int getters (0x40f950 / 0x40f930); defaults are the exe table
(`editcore/data/gmst_names.txt`); the ESM may override (not checked from here). Controller = the per-actor combat object
at actor +0x1c0 (r38). Spell record: +0x30 type (0 spell, 1 ability, 2 disease, 3 curse?, 4 blight?, 5 power), +0x32 magicka
cost (ushort), +0x34 eight 24-byte effect entries (id short; range byte at +4: 0 self, 1 touch, 2 target; area +8; duration
+0xc; min +0x10; max +0x14), +0xf4 flags (bit 2 "always succeeds"). Effect flag table at 0x747d88 is 4 bytes per effect
id (r30 stride confirmed): 0x10 harmful, 0x10000 "never an attack spell", 0x1000 applied-once, 0x8 no-magnitude,
0x2 used only for enchanted items' target test.

## 0. Corrections to r38 and earlier notes
- r38 4: `fAIMeleeArmorMult` (1220) IS used, in the weapon score (0x5375a0): W = best weapon rating + fAIMeleeArmorMult x the
  actor's armor rating (vtable +0xe4 of the NPC actor class (vtable 0x74ae6c) = 0x54d3b0, the armor rating over all slots,
  unarmored base included). So armor makes a melee choice stronger. High (the multiply and add read in the epilogue; the
  GMST stored at 0x53763a; 0x54d3b0 reads fUnarmoredBase and the slots).
- r10 "fatigue of casting not traced": traced (r16 5, r35 had it): section 4 below.
- r30: "magicka cost is checked/paid ... script Cast pays 0": confirmed, and sharpened below (paid at the START of the cast).

## 1. The spell score (0x538b80) and the choice (0x538f00)

### 1.1 The candidate list (high)
- The controller's spell list (+0x38 list, +0x3c count; built by the constructor 0x537120 through 0x538ae0, duplicates
  dropped): the actor's own spell list (0x52b3c0, which holds what AddSpell / its race, class, birthsign etc. put there) and, for an NPC
  (+0x228 == 1), also the spells of its NPC_ record (+0xdc list). A creature has the first only.
- Controller byte +0x49 = "has usable spells": starts 0xff (unknown), set 1 when the scan meets any spell of type 0 or 5,
  to 0 when it meets none. Two exceptions: if the actor already has a weapon/spell drawn (actor flag bit 13) when the fight
  starts, and the (unnamed) option byte `[*0x7c67e0 + 0xb375]` is set, the constructor presets the mode (4 no weapon, 1 melee, 2 ranged) and zeroes the
  three scan bytes (+0x48 potions, +0x49 spells, +0x4a enchanted items): such an actor never scans (low: what that option is).

### 1.2 What the attack-spell scan accepts (0x538b80; high)
It runs every decision (not gated by a roll), needs a target (actor +0xec), a non-empty list and current magicka non-zero. A spell
is scored only when ALL hold:
1. type 0 (spell) or 5 (power) to pass the first test, but a power (5) is then skipped from the score: only type 0 is scored;
2. at least one of its eight effects is harmful (flag 0x10): Burden, Fire/Frost/Shock Damage, Drain and Damage of
   Attribute/Health/Magicka/Fatigue/Skill, Poison, every Weakness (28-35), Weakness to Normal Weapons, Disintegrate Weapon/Armor,
   Paralyze, Silence, Blind, Sound, Soultrap, Absorb Attribute/Health/Magicka/Fatigue/Skill, Turn Undead (ids 7, 14-38, 45-48, 58, 85-89, 101);
3. none of its effects carries flag 0x10000: Lock, Open, Calm Humanoid/Creature, Frenzy x2, Demoralize x2, Rally x2, Soultrap,
   Turn Undead (12, 13, 49-56, 58, 101): a spell holding even one of these is dropped whole;
4. it is not already in force on the actor itself (0x52d0e0: the actor's active-effect list holds an instance of this spell;
   medium-high: the ECX of the call is the caster, not shown in the decompile);
5. cost <= current magicka (the ushort cost, compared as floats, magicka read once at the start, not reduced as the scan goes).
Curative or buff-only spells (Restore, Fortify, Shield...) never enter this scan; they are chosen by the utility branch (1.4).
So Damage Health is not special: any harmful spell scores by cost alone.

### 1.3 The score (high)
score = mult x cost x castChance, castChance = 0x4aa950(actor, check magicka = 1) in percent (section 2.1; 0 when silenced or
when magicka is short; not clamped, can pass 100 or go negative).
- mult = fAIMagicSpellMult (1218, exe 3.0); fAIRangeMagicSpellMult (1219, exe 5.0) instead when the spell has a Target-range
  effect (range byte 2 on any non-empty slot) and the target is NOT swimming/underwater (target flag word +8, bit 11);
  a spell with a Target effect against a swimming target scores 0 (mult 0).
- The spell kept is the highest score; on a tie the LATER one in list order (the test is "best <= this"). Initial best 0, so a
  negative or zero score is never kept. The best sits in controller +0x20; the score is the function's result.
- This is the cost the SPEL record stores (ushort +0x32), not a recomputed one.

### 1.4 The rest of the spell side of the choice (0x538f00; medium-high on the ids, high on the order)
Order inside the `+0x49 != 0` block (spells are scanned only if the actor has some):
1. With probability 33% (rand%100 < 33) AND spells present AND magicka non-zero ("utility roll"):
   a. health ratio below 0.5 (stat object +0x2b4, 0x4012b0 = current/base): best spell with effect Absorb Health (86), Fortify
      Health (80) or Restore Health (75) (0x537d40, one call per id);
   b. fatigue ratio (+0x2d8) below 0.5: Absorb Fatigue (88), Fortify Fatigue (82), Restore Fatigue (77);
   c. the most damaged attribute or skill below half of base: a restoring spell for it (0x5380f0, 0x537c50, 0x537e50, table 0x787950);
   d. each harmful active effect on itself (0x538140): a spell that undoes it; effects with magnitude x duration below 26 only
      pass 25% (rand%100 < 25);
   e. situational buffs (0x538240) by the current mode: melee/unarmed/self (1, 3, 4): Levitate (10) if the target is more than
      128 above or flying (target flag bit 13), then Sanctuary (42), then Shield (3); ranged / target-spell (2, 5) and flee (7): Chameleon
      (40) (flee also Invisibility 39 first); and, when the target is itself readying a spell (target flag bit 14): Silence (46),
      Reflect (68), Resist Magicka (93).
   If any of these found something (controller +0x2c non-zero): ready it (0x52b390 writes the readied spell at actor +0x378) and mode 8; return.
2. Always (no roll): summons (0x537fc0: Summon effects 102-116) when the actor has no summon active (no active-effect
   entry with byte +0x11 set): mode 6; return if found.
3. Always: Bound Dagger/Longsword/Mace/Battle Axe/Spear/Longbow (120-125) and Bound Cuirass/Helm/Boots/Shield/Gloves (127-131)
   (0x537d40 per id): mode 8.
4. Then the attack scan 1.2: S = 0x538b80().
5. Enchanted items (0x538940, controller +0x4a): checked BEFORE the spells, right after the potion block: an item with a "cast when
   used" enchantment (not a Constant or Once enchantment: type byte not 1 or 3), enough charge, a harmful effect, no 0x10000 effect: score 5.0 x charge
   cost if it has a flag-0x2 effect else 3.0 x charge cost; any non-zero result sets mode 10 and returns. (medium: the
   source-type bytes were not matched to a name.)
Utility spells use the same cost-times-chance rule for picking among candidates (a spell must be affordable, not already in force,
and the highest cost x chance with later-wins ties; powers allowed there, with chance 100 or 0).
- **Spell versus weapon versus flee** (high): W (0x5375a0) = max over weapons of skill/100 x max damage of its best of the three
  attacks x fAIMeleeWeaponMult (1216, 2.0), or x fAIRangeMeleeWeaponMult (1217, 5.0) for a bow/crossbow with ammo when the
  target is not swimming and a line to it exists (+ armor term above); F = flee score, 0 unless >= 100. Then:
  spell wins when S > W and S > F (strict); weapon wins when W > S and W > F; flee when F > both and > 100 (plus 0x56dd20 checks);
  otherwise unarmed/natural (mode 3). Ties give neither the spell nor the weapon.
  Mode: spell with a Target-range effect = 5, else 4 (self/touch).
  Scale: a weapon rating is about 20-120 and armor adds the rating (tens to 200); a spell is 3 x cost x chance, for example
  cost 10 x chance 60 x 3 = 1800. So any affordable attack spell with cost x chance above roughly 100 beats the weapon: caster NPCs use spells until
  magicka is gone (or the spell stops being affordable, see 1.5).
- When it decides: `ChooseCombatAction` runs when the mode is 0 (start of a fight, or reset), or when the byte at
  `*(*(*0x7c67dc + 0x5c) + 0x24) + 0x19` is non-zero (a global "re-decide every tick" flag; low: what it is). 0x539410 resets the mode to 0 when it
  goes stale: mode 1: no weapon in the slot or its count < 1; 2: the ammo test fails; 4, 8 (and 5, 6 by fallthrough): current magicka
  exactly 0 or the readied spell pointer cleared; 5 and 6 also run the active-effect cleanup; 5 resets when 0x5293b0(50.0) is true
  (looks like a caster-submerged test: height against the water level + 50; medium-low); 7: not while
  paralyzed, ends when the target is valid again; 9 and 10 reset at once. There is NO periodic re-decision and NO check that magicka >= cost
  once in mode 4/5: an actor with a little magicka left stays in the mode and its casts fail at the start (1.5, section 2.3).

### 1.5 Cadence of the casts (high on structure; r38's average, medium)
Mode 4/5 per tick (0x559120): turn to face (0x549ce0, 0x549c70); 0x54a180 stance: if actor flag bit 13 (something drawn)
set: sub-state +0xdd = 9 (put it away) and wait; sub-state 9 waits; if flag bit 14 (spell stance) clear: +0xdd = 0xc (draw the spell)
and wait until bit 14 is set; then 0x54a500 (target spell / touch) or, for modes 6, 8, 10, 0x54a670 (no range test). Then 0x549a40 (mode 5) or
0x549940 (approach, mode 4) and strafing 0x549b80 as for melee (r38 1).
0x54a500 conditions: stance bit 14; +0xdd == 0 (0x11 is reset to 0) and +0xde == 0; a readied spell (+0x378); then timer +0x40 += frame time;
at timer >= threshold +0x44 a new threshold = delay + min(rand%100 x 0.01, 0.9) (delay fCombatDelayNPC 1214 for +0x228 == 1,
fCombatDelayCreature 1213 otherwise; both exe 0.1); if in range (below) and the new threshold <= timer: timer = 0, start the cast.
The timer runs only while idle, so the gap between casts = the cast animation + ~0.8 s of readiness (r38's simulation; same rule).
Starting a cast: 0x541a90 plays the SpellCast animation group (group 0x80; if the model lacks it, group 0x83 = Attack1) with keys chosen by the FIRST
effect slot's range (spell +0x38): Self (0) start key 6 "Self Start", release key 7 "Self Release", Touch (1) 9/10 "Touch
Start/Release", Target (2) 12/13 "Target Start/Release" (the Stop keys are 8, 11, 14), sets +0xdd = 10 (casting), and then
`0x454a60(actor ref, {readied spell, type 1})` creates the active spell at once. For a Target spell cast by an NPC against another NPC or the player's side (+0x228
of the target non-zero) the actor says voice line 5 (Attack) with chance iVoiceAttackOdds (1117, exe 30%; medium-high).
- **Range for a Target spell** (0x5584c0 in mode 5 gives the reach; 0x554e50 tests it; high): reach R = max(fTargetSpellMaxSpeed
  (1123, exe 1000), 1000) x the MGEF speed (+0x108) of the first Target-range effect with non-zero speed (1.0 when none), floored to 1.0.
  In range = |dz| < R and centre distance minus half of each body's extent < R (the 3D flag). So a Target spell is cast from up to
  1000 x speed units (not a fixed 128): a speed-1 bolt from 1000 units, a speed-0.5 bolt from 500. A caster outside R approaches
  (0x549940: run if more than 128 away across the ground, else walk), as r38. When R < 1000 (speed below 1) and the target is
  within R (or within 0.8 R when actor flag bit 9 is set) it backs off by running backward (flags 0x202); at R >= 1000 it never backs off.
- **Line of sight first** (0x559120): a head-to-head ray (0x53b200; heights: for modes 5 and 2 the target's +0x2c x 0.05 and the actor's +0x2c x 0.7, else the
  full values); blocked and not mode 6/7: it paths toward the target (0x52fa00) and does not cast that tick.
- **Touch** (mode 4, melee-style): reach is the weapon's when one is in the weapon slot (0x388) else R = 1.0 -> 128 (fCombatDistance 1204
  scaling, as r38 1); cast starts only in reach.
  At the release (state 1 of the active spell) the touch effect lands on the target found by the combat sweep `WouldHitActor` (0x554c30: for an actor caster the
  first living actor its attack would hit), else on the AI target when the 3D distance caster-to-target <= max(iMaxActivateDist (984, exe 128; ESM says
  192 in play), the actor's +0x364 x 1/32) (medium: the +0x364 field and both GMST reads unverified by name).
- Self effects land on the caster; Target effects start a projectile per Target slot (0x5165b0); r30 1 stands.

## 2. Casting

### 2.1 Cast chance (0x4aa950; high)
Called with (caster, check-magicka flag, out school). Returns 0 when the caster's silence counter (+0x340, set by effect 46) is
non-zero; 0 when the flag is set and magicka < cost.
- Spell type 0, flag bit 2 (always succeeds) clear:
  for each effect slot: v = 2 x skill(school of the effect's MGEF, +0xec; school 0..5 -> skill 11, 13, 10, 12, 14, 15
  Alteration, Conjuration, Destruction, Illusion, Mysticism, Restoration) - effectCost (0x4aa700: base x 0.05 x area + base x 0.1 x
  (min+max)/2 x max(1, duration) [duration read as 1 if below 2 and not applied-once], x 1.5 for Target, x fEffectCostMult (1037, 0x40d)); take the slot with the smallest v;
  skill s = that slot's skill (truncated to an integer), school out = its school; default 2s = 100 if every slot is empty.
  chance = fatigueTerm x (0.1 x Luck + (2s - spellCost) + soundValue + 0.2 x Willpower), spellCost the record's ushort, soundValue
  the Sound-effect accumulator (+0x33c; sign of its handler not read, medium), Willpower = vfunc +0x26c, Luck +0x2a8, fatigueTerm = max(0, fFatigueBase - fFatigueMult x (1 -
  fatigue/max)) (r10; exe 1 and 1, the usual ESM 1.25 and 0.5).
  Player with the (unnamed) test flag `[0x7c67dc+0x2e4]+0x24 & 4`: 100. Result not clamped.
- Spell flag "always succeeds" or an ability-like type other than 5: 100. Power: 100, or 0 when this actor already used it (the
  per-actor used-power list). Skill read through vfunc +0xd4 (includes fortify/drain), not the base.
### 2.2 The roll and the sounds (0x514380 state 0; high)
At the release key (actor +0xdd = 0xb; the active spell waits in state 0 while +0xdd is 0xa): roll = rand() x 0.003051851 (0..100
inclusive-ish, = 100 / 32767); success when roll <= chance (or <= the override +0x10, which is 0 for an AI cast). Spell type 5 (power) has no roll: it always
succeeds and records itself as used. On success: state 1 (the effects are released), and for the player only the school's skill use
is exercised. On failure: the "Spell Failure <School>" Sound (Alteration, Conjuration, Destruction, Illusion, Mysticism, Restoration; fallback
"Spell Failure"; which effect's school: not matched, medium), played on the caster at volume (byte 0x298 x byte 0x290 of the
audio settings) / 250, the player sees sMagicSkillFail (1445), and the spell goes to state 7. If at the release the caster is not in
sub-state 0xa/0xb (interrupted: hit, knocked down...), the spell goes to state 6 (fizzles) with the same failure sound.
Cast sound: at the first update, for each of the 8 slots the effect's cast sound (MGEF +0x5c) or the school default "Alteration Cast",
"Conjuration Cast", "Destruction Cast", "Illusion Cast", "Mysticism Cast", "Restoration Cast" (0x79259c table), at the same volume. High.
### 2.3 When the magicka and fatigue are paid (high)
On the FIRST update of the active spell (the same frame the cast starts, before the roll; a flag in +0xb0 marks it done), for a
caster that is an actor and a spell of type 0 or 5 when the override +0x10 is not above 0.001 (script Cast sets 100, so it pays nothing): if
current magicka (the integer part) < cost: state 7, the failure sound, sMagicInsufficientSP (1446) for the player, and NOTHING is paid;
otherwise magicka -= cost (0x401150), then the fatigue cost (section 4). A failed ROLL does not refund either. So an NPC that keeps its mode with
less magicka than the cost fizzles in a loop, each attempt one cadence apart. For enchanted items (source type 2) the item's charge is taken instead (cost as read from the enchantment, scaled
for the player by (110 - the Enchant skill) x 0.01, min 1 for non-constant), and for the player the failure message sMagicInsufficientCharge (1447).

## 3. Which effects land and how
All numbers: per target entry (r30 1, r31, r33 stand; re-read here in 0x518460 and 0x519110).
- **Start of an effect on a target** (state 4/8, `GUESS_ApplyActorStatEffect` 0x518460): a dead target drops it; the resist roll
  0x517e40 (r31: resist percent = min(the target's resist for the slot + the saving-throw term, 100)); resist 100 (within 0.001): "target
  resisted" message (GMST 0x5d8 when the player is the target, 0x5d9 when the player is the caster), state 7, nothing lands. Else state 5
  (running) when the effect's duration is 1 or more, or 6 (ends at once) when its duration is 0; a non-spell, non-power source (ability, disease...) always runs.
- **Magnitude** (high; r33): AppliedOnce effects (flag 0x1000: Burden, Feather, Drain and Fortify of Attribute, Skill, Health,
  Magicka, Fatigue (17-21, 79-83, 84), Resist/Weakness, Invisibility, Chameleon, Shield...) and every effect of duration 0: ONE roll at the start,
  min + trunc(rand/32767 x (max - min)), the delta applied once at the full value and undone at the end with the stored value.
  Continuous effects without the flag (Fire/Frost/Shock Damage, Poison, Damage Health/Magicka/Fatigue/Skill/Attribute (22-26), Restore
  (74-78), Cure...; Absorb (85-89) has its own handler, e.g. 0x462940, not read: how it moves the caster's stat is open, medium-low): the roll is made AGAIN every frame and the delta is that rolled magnitude x frame seconds, with
  duration counted in seconds of frame time: elapsed += dt, and the last frame's dt is cut to what remains, so a Damage Health of M for D seconds deals
  about M x D in total (a sum of random per-frame magnitudes, mean (min+max)/2 minus the truncation). Spells/powers/enchantments only; abilities do not clip.
- **The delta** (0x519110): magnitude x (1 - resist/100) x sign x dt scale; sign - for the Damage and Drain handlers and + for Restore and Fortify
  (the handler passes the flag: 0x460120 Damage/Drain Health on the +0x2b4 object; 0x460180 Magicka on +0x2c0, 0x460300 Fatigue on +0x2d8; Restore Health 0x462030, Fortify Health
  0x462410); NoMagnitude effects use +-1. A delta under 0.001 does nothing.
- **Damage Health / Magicka / Fatigue (23, 24, 25)**: the stat's CURRENT value drops each frame (not the max; 0x401150); on health a negative
  delta also runs the health-damage reaction `0x5577f0` (death, knock-out, hostility toward the caster; the exact steps not read, medium), and
  Damage Magicka/Fatigue refresh the player's bars. The melee armor formula does NOT apply to a spell. A 0-duration Damage Health is one hit of the rolled value.
- **Drain (17-21)**: applied-once: lowers the stat's modifier by the rolled value (current rescaled by the ratio, 0x401100) for the duration, restored at
  the end; magnitude x (1 - resist). **Fortify (79-84)**: the opposite sign, same applied-once rule; not resisted (r31: slot 0x1c).
- **Restore Health/Magicka/Fatigue (75-77)**: continuous, + current, then 0x527bc0 on health; a caster NPC picks it for itself only at the utility roll (1.4); a Restore
  that heals above max is limited by the stat setter (0x519850, not read to its clamp: medium-low).
- Resist slots (r31 table), Spell Absorption/Reflect (r30 1), area (r30 3, 22.1 units per foot), stacking (r30 2) all stand.
- A harmful effect from an actor on another actor starts the target's hostile response (0x556ed0, r30; medium).

## 4. The fatigue cost of casting (high)
At the first update (2.3), for an actor caster, source type 1 (a spell record, not an enchantment) of record type 0 or 5, cost c > 0:
fatigue change = -(fFatigueSpellBase x fFatigueSpellMult x R) x c, where R = 0x4012b0 of the object at actor +0x2cc (r16: burden/capacity,
NOT fatigue) and the two GMSTs 0x40f (1039) and 0x410 (1040) are MULTIPLIED (the asm has no add; r35). Exe defaults 1 x 1: so loss = c x R.
fFatigueSpellCostMult (0x411) has no reader in this exe (searched every instruction form). Clamped through 0x527680. Unburdened casters
(R = 0) lose nothing. The ESM's values for the two settings were not available here: read them in the Preview (the unpatched game with the
shipped ESM may well be 0, i.e. no fatigue cost at all).

## 5. Model for the Preview (castSpell / launchBolt exist; no NPC casting in fights yet)
At a decision (mode 0 or stale) for an actor with spells and a target:
1. Utility (33% roll for the heal/buff branch) as 1.4; summons and Bound items on every decision; (enchanted items first).
2. Attack: for each spell of type 0 with a harmful effect, no 0x10000 effect, affordable (cost <= magicka), not already in force on itself:
   s = (target-range effect and target not swimming ? 5 : target-range effect ? 0 : 3) x cost x chance(2.1); keep the highest, later wins ties.
3. W = max weapon rating (skill/100 x best max damage x 2; bows x 5) + armorRating x 1.0; F = flee score (>= 100 else 0).
   Spell when S > W and S > F: mode 5 if any Target-range effect, else 4; weapon when W > S, F; else unarmed/natural.
4. Keep the mode until magicka == 0, the spell is cleared, the weapon is gone, or (5) the water test fires.
Cast loop per tick when in mode 4/5: draw the spell stance (sheathe first), idle, readied spell; cadence timer as r38 (0.1 + min(rand%100 x 0.01, 0.9));
in range: Target R = 1000 x MGEF speed (back off only if R < 1000), Touch R = 128 and the touch lands on the target within max(iMaxActivateDist, ...);
start: play SpellCast (keys Self/Touch/Target by the FIRST slot's range), pay magicka (0 if short -> fizzle with the Spell Failure sound), pay fatigue c x R x GMST-product,
play the school's cast sound; at the Release key roll chance (2.1): success -> Self on the caster, Touch on the target, Target as bolts at 1000-based speed;
failure -> "Spell Failure <school>". Effects as section 3: AppliedOnce one roll; continuous re-rolled per frame x dt; resist at the start only.

## 6. Confidence summary
- High: 1.2 filters, 1.3 formula, 1.4 order, weapon/spell/flee comparison, 2.1 chance (exact), 2.2 roll/sounds, 2.3 timing of payment, 3 magnitude and
  duration, 4 fatigue formula, Target range R, key indices by first slot.
- Medium (not pushed to high): the Sound accumulator's sign; which school's failure sound; Touch landing rule's +0x364 field; the
  controller bit meanings (+0x48/+0x49/+0x4a presets, global re-decide byte); 0x5293b0's meaning; the health-damage reaction 0x5577f0; the
  ESM overrides of the GMSTs (not read here: fFatigueSpellBase/Mult, fAIMagic*, fCombatDelay*, iMaxActivateDist).
