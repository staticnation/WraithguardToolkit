# r40: resistances, the AI heal/buff branch, the arrow lead, ally groups, Absorb (unpatched, 2026-12-14)

Read in `/Morrowind.Original.exe` (own tab "tab-8", read only; only GET endpoints and POST get_assembly_context were used).
Facts only, in my own words. Effect ids are Morrowind's (14 Fire, 15 Shock, 16 Frost damage; 90-99 the Resist effects, etc.).
GMST index = decimal of the hex the code passes to the getters. Actor kind byte +0x228: 0 creature, 1 NPC, 2 player.
Confidence: **H** read directly in code (decompile checked against disassembly where a stack slot was in doubt),
**M** one link inferred, **L** partial. Names in the project change while I read (another agent is renaming); I give address + role.

## 0. Corrections to earlier notes (found while reading)
1. **r39_spells 1.4: the "restore the most damaged attribute/skill" step (0x5380f0 -> 0x537c50/0x537e50) can never fire** (H).
   The finder 0x537c50 returns a 16-byte result whose "effect/row" word is initialised to 0xffff and never written (only a float
   and an index byte on its own stack are, and the index byte is not part of what is copied out); the caller 0x5380f0 skips when
   that word is 0xffff. The same dead wiring exists in the potion twin (0x538700 -> 0x538400). Besides, the finder only accepts a
   stat whose current/base is <= 0.0 (best starts at 0.0 and a candidate must be <= best and < 0.5) and its skill loop starts at
   index 8 (skills 0-7 never examined). Moot, since the result is dropped.
2. **Summon potions are dead** (H): 0x538540 (potion summons) is followed by a test of +0x2c, which is still 0 (it only sets +0x30 and
   +0x1c), and then +0x30 is zeroed, wiping the pick. Summon SPELLS (0x537fc0) are fine.
3. **r39_spells 1.4 e (Levitate, Sanctuary, Shield, Chameleon, Invisibility) is nearly unreachable** (H): section 2.3.
4. **Resist Magicka does NOT reduce Fire/Frost/Shock Damage, Poison or Paralyze** (H): those use their own slot only (1.2).
5. r39_ranged section 3 "the lead uses the target's movement vector": the three fields are the target's DESTINATION point,
   not a velocity (3.2).

## 1. Resistances (Q1)

### 1.1 Where the numbers live (H)
Actor float array at +0x2f0, 4 bytes per slot (getter 0x50f7b0 `GetActorResist(slot)`, setter 0x50f7c0). A plain percent
(100 = immune, 0 = none, negative = weakness; no clamp on the stored sum). Slots:

| slot | offset | Resist effect (adds) | Weakness effect (subtracts) | also read by |
|---|---|---|---|---|
| 2 | +0x2f8 | 93 Resist Magicka | 31 Weakness to Magicka | slot used by most harmful effects (1.2) |
| 3 | +0x2fc | 90 Resist Fire | 28 | Fire Damage (14) |
| 4 | +0x300 | 91 Resist Frost | 29 | Frost Damage (16) |
| 5 | +0x304 | 92 Resist Shock | 30 | Shock Damage (15) |
| 6 | +0x308 | 94 Resist Common Disease | 32 | disease contraction |
| 7 | +0x30c | 95 Resist Blight | 33 | |
| 8 | +0x310 | 96 Resist Corprus | 34 | |
| 9 | +0x314 | 97 Resist Poison | 35 | Poison (27) |
| 10 | +0x318 | 99 Resist Paralysis | (none) | Paralyze (45) |
| 12 | +0x320 | 98 Resist Normal Weapons | 36 | weapon hits (1.5) |

Not resists, same array: +0x2f0 (slot 0) effect 117, +0x2f4 Sanctuary (42), +0x31c Chameleon (40), +0x324.. Water/Swift/Walk etc.
Handler table (effect id -> handler, 4 bytes each) is at 0x7884b0 (id 14 -> 0x45ff20 ... 98 -> 0x463100); each of these handlers is a
thin wrapper that calls the per-target effect updater 0x518460 with: the stat/accumulator pointer, a type tag, the resist slot to consult,
a sign (+ for Resist, - for Weakness/Damage/Drain/Absorb target side) and the "applied once" flag from the effect table 0x747d88 bit 0x1000.

### 1.2 How the sum is built (H)
No recomputation: it is an accumulator. An effect of type Resist/Weakness is an AppliedOnce effect (table bit 0x1000): when it
STARTS on the actor (state 4), its magnitude is rolled once (min + trunc(rand/32767 x (max - min))), multiplied by (1 - r/100)
where r is that effect's own resist (below), signed (+ for Resist X, - for Weakness to X), and ADDED to the slot's float
(0x519110, the float-type branch). When it ENDS (state 6) the same stored values are applied with the opposite sign
(stored magnitude param_3[2], stored r param_3[1]), so a running total returns exactly. So the actor's resist for a slot is:

    resist[slot] = sum over effects now running on the actor of  +/- rolledMagnitude x (1 - r_effect/100)

with these sources entering as running effects:
- **Spells/powers/potions/enchantments cast on it**: while the active effect runs (duration expiry ends it).
- **Abilities, diseases, blights, curses** (SPEL types 1, 2, 3, 4; everything except type 0 spell and 5 power) in the actor's spell list:
  at load 0x52c9b0 walks the spell list, then for an NPC or the player the race/class/birthsign spells its base record yields
  (vfunc +0x60 of the base), and for the player the extra player list, and starts each one as an active spell. They have no duration
  clip (the duration cut-off in 0x518460 applies only to spell/power/enchant-cast/alchemy sources), so they persist until removed.
  They are not resisted at all (0.2).
- **Constant-effect enchantments worn** (enchant type 3): applied by 0x52cf40 when an NPC/creature ENTERS combat (AddEnemy 0x530470 calls it)
  and removed by 0x558720 when it LEAVES combat (non-player only). So an NPC's worn Resist Fire ring counts only while it is in a fight
  (r39_settle 8). The player's stay always.
  Corrected (`r52_followups.md` 1): they are also on from load; only the end of a fight takes them off.
- A Resist/Weakness effect is NOT scaled by the target's own resist roll for itself in the Resist case (slot 0x1c = none); the
  Weakness effects ARE resisted by Resist Magicka (slot 2), so a target with Resist Magicka takes less of a Weakness to Fire.
The resist used for an effect is a SNAPSHOT: it is rolled at the effect's start (state 4/8, once per target entry) and stored
(entry +4); a later change of the actor's array does not alter an effect already running (a long Fire Damage keeps the r it started with).

### 1.3 Which slot each effect consults (H, from the handlers' push of the slot number; 0x1c = none)
- Slot 3: 14 Fire Damage. Slot 4: 16 Frost Damage. Slot 5: 15 Shock Damage. Slot 9: 27 Poison. Slot 10: 45 Paralyze.
  (Only that slot: Resist Magicka is NOT added for these.)
- Slot 2 (Resist Magicka): 7 Burden; 17-21 Drain Attribute/Health/Magicka/Fatigue/Skill; 22-26 Damage of the same (17/22 as r31);
  28-36 all Weakness; 44 Charm; 46 Silence; 47 Blind; 48 Sound; 49-56 Calm/Frenzy/Demoralize/Rally (humanoid, creature);
  85-89 Absorb Attribute/Health/Magicka/Fatigue/Skill; 101 Turn Undead.
- Slot 0x1c (never resisted): 0-6, 8-13 (Water Breathing ... Open, Feather), 39-43, 57 Dispel, 58 Soultrap, 59-66, 67/68 Absorption/Reflect,
  69-73 Cures, 74-78 Restore, 79-84 Fortify, 90-99 Resist effects, 100, 102-116 Summons, 117-129 Bound/others.
- 37/38 Disintegrate Weapon/Armor: their handlers do not go through 0x518460 at all (no roll, no resist) (M-H).

### 1.4 The formula for one effect on one target, and the Willpower/Luck "saving throw" (H; 0x517e40, 0x518460, 0x519110)
Done once, at the start (state 4/8):
1. r = 0 outright (no roll) when: slot is 0x1c; the active-spell "no resist" byte (+0x18) is set (nothing writes it; script Cast does not);
   the source is an ability (source type 1 and SPEL type 1); or the target is not the player and the source is a disease or blight spell.
   Dead target: effect dropped.
2. base = actor.resist[slot] (0 for slot 0x1c).
3. save = (Willpower + 0.1 x Luck) x fatigueTerm (0x527610: the fFatigueBase/Mult term, r10).
   cc = the CASTER's cast chance for this spell (0x4aa950 with check-magicka = 1) when the source is a spell with a living caster, else 100.
   If cc != 0: save = save / cc x 50. (So an enchantment/potion source halves it; a spell source with chance 50 leaves it; a silenced
   caster or one now short of magicka gives cc = 0 and the division is skipped.)
4. roll = rand x 100/32767 (0..100). If the effect has the NoMagnitude flag (table bit 0x8: Water Breathing, Water Walking, Invisibility,
   Paralyze 45, Silence 46, Soultrap 58 ...) roll = roll - base.
5. If save <= roll: extra = 0. Else if NoMagnitude: extra = 100 (fully resisted). Else extra = roll/save if save < 100, else roll x 0.01
   (a fraction of ONE percent point at most).
6. r = min(base + extra, 100). No lower bound (a weakness stays negative).
7. r within 0.001 of 100: the target "resisted": message (GMST 0x5d8 if the target is the player, 0x5d9 if the caster is), state 7, nothing lands.
8. else the effect lands; applied magnitude each time = rolledMagnitude x (1 - r/100) x sign x scale (scale = 1 for AppliedOnce; frame seconds for the
   continuous ones; r39_spells 3 stands: continuous effects re-roll the magnitude every frame but keep r from the start). A product below 0.001 in
   absolute value changes nothing.
Net for magnitude effects: base resist is the whole story (the saving throw adds < 1 point). For NoMagnitude effects (Paralyze etc.) it is a chance:
resisted when roll - base < save, i.e. probability min(1, (save + base)/100); a non-resisted Paralyze with base < 100 lands at full strength.

### 1.5 Resist Normal Weapons on a weapon blow (H; 0x5568f0, projectiles r39_ranged)
- Reads actor +0x320 (slot 12) of the VICTIM. dmg' = dmg x (1 - R/100) (negative R raises it; R >= 100 makes it <= 0, which skips the
  health/knockdown step, since it needs dmg' > 0.001). Applied only when the attacker's WEAPON exists and is not enchanted (vfunc +0xd0 == 0) and
  its flag byte +0x70 bit 0 (ignore normal weapon resistance) is clear; for a projectile the ammo's record must pass the same two tests as well.
  Attacks with NO weapon (creature natural attacks, bare hands) are not reduced (piVar9 null).
- When the attacker is the player and the victim's value is exactly 100: sMagicTargetResistsWeapons (GMST 1452, 0x5ac) is shown.
- Then the werewolf rule: victim flag +0x10 bit 10 (werewolf) and the weapon flag +0x70 bit 1 (silver): dmg x GMST 1238 (0x4d6, fWereWolfSilverWeaponDamageMult).
- Then hit-reaction/knockdown (0x557840), armor happens earlier (r38_hit). This path is not used by spells.

### 1.6 Per-stat changes by an effect (H on structure, M-H on the clamp flags)
0x519850 changes either the stat's CURRENT (+8; normal for spells, via 0x401150: add, with optional floor at 0 and optional cap at +4) or, for ability sources of non-drain
effects, its +4 modifier and rescales current by the ratio (0x401100). Flags: Damage-type effects floor at 0 (no cap); Drain/Restore effects (17-21, 74-78) cap and do
not floor; Fortify no cap. (The last two flags were traced through stack slots; M-H.)

Wraithguard: keep an accumulator per slot as above; resist applied to an effect = clamp(base + extra, <=100); only Fire/Frost/Shock/Poison/Paralyze consult their own slot, and
the rest consult Resist Magicka; snapshot r at effect start; Weakness effects themselves take Resist Magicka; NPC constant-enchant resists only during a fight (wrong before the first fight: `r52_followups.md` 1).
Resist Normal Weapons: dmg x (1 - R/100) for weapons only (never fists/claws), skip if weapon/ammo enchanted or flagged.

## 2. The AI heal and buff branch (Q2). H on structure; M-L on what two bytes are named
All in ChooseCombatAction 0x538f00 (patched by the Code Patch; this is the unpatched one). It runs only when the controller mode (+0x28) is 0
(fight start or stale mode) or the global byte `[[[0x7c67dc]+0x5c]+0x24]+0x19` is non-zero (single reader at 0x5591cc; I found no writer by byte-pattern
search of the exe and cannot say what it is: **M-L**; treat as 0 in normal play).

### 2.1 Order (H)
0. werewolf (flag +0x10 bit 10): mode 3, nothing else.
1. **Potion block** (controller byte +0x48, "has potions"; no roll, no magicka): see 2.5.
2. **Enchanted-item block** (+0x4a): 0x538940 (r39_spells 1.4 point 5).
3. **Spell block** (+0x49 = has usable spells): `rand % 100 < 33` (33 values of 100 = 33%) AND spell list non-empty (+0x3c) AND current magicka
   (+0x2c0 object) non-zero -> the **utility roll**, in this order, all sharing ONE running best (+0x2c score, +0x20 spell; never reset between calls):
   a. health ratio (+0x2b4 object, current/base) < 0.5 (constant at 0x746498 = 0.5): FindSpellWithEffect(86 Absorb Health), (80 Fortify Health), (75 Restore Health).
   b. fatigue ratio (+0x2d8) < 0.5: (88 Absorb Fatigue), (82 Fortify Fatigue), (77 Restore Fatigue).
   c. most damaged stat restore: dead (0.1).
   d. harmful active effects on itself (0x538140): see 2.3.
   e. situational buffs (0x538240): see 2.4.
   If +0x2c is non-zero afterwards (a score above 0): ready the spell (0x52b390 -> actor +0x378), mode 8, return.
   Then, with NO roll (every decision): **summons** 0x537fc0 (effects 102-116 when the actor has no active effect node with byte +0x11 set) -> mode 6;
   **bound items**: effects 120-125 and 127-131 (Bound Dagger/Longsword/Mace/Battle Axe/Spear/Longbow, Cuirass/Helm/Boots/Shield/Gloves; 126 skipped) -> mode 8;
   then the attack scan 0x538b80 (r39_spells 1.2-1.3) and spell vs weapon vs flee (r39_spells 1.4).

### 2.2 Which spell it picks (H; 0x537d40 FindSpellWithEffect)
For one effect id: loop the controller's spell list (actor spells + the NPC record's spells); only SPEL type 0 (spell) or 5 (power). Any of the eight slots equal to the id
(first match counts, its range and other effects are ignored: a spell holding Restore Health plus Fire Damage qualifies). Rejected if already in force on the actor
(0x52d0e0: the actor's active list holds an instance of THIS spell record, source type 1). Score = cost (ushort +0x32) x castChance (0x4aa950, check magicka = 1; powers 100 or 0).
Accepted only if cost <= current magicka (compared as floats) and `best <= score`; so a later candidate with an equal score wins, a score of 0 is "accepted" but 0 means no action.
Across the calls of 3a, 3b, 3d, 3e the best is shared, so the highest cost x chance among ALL categories wins; a tie goes to the later call.
Cost x chance favours the costliest affordable spell with the best chance (not the one that heals the most).

### 2.3 Cures for harmful active effects (0x538140 -> 0x537e50; H on structure, M on the byte +0x10)
For each node of the actor's active-effect list (+0x1c8, node: +8 spell handle, +0xc effect slot, +0xe effect id, +0x10 byte, +0x11 summon byte, +0x12 duration, +0x14 magnitude):
only nodes whose byte +0x10 is non-zero (M: set from the effect-table bit 0x20, which marks Fire/Shock/Frost Damage 14-16, Drain Health 18, Damage Health 23, Poison 27 -
effects with a visible DoT; not proven). If magnitude x duration < 26 (0x1a) it passes only with `rand%100 < 25` (25%). Then 0x537e50 looks for a spell of type 0/5 with an effect that
counters that effect id, from the table at 0x787950 (20 bytes per effect id, up to 5 counters, 0x8f = none; 57 Dispel is first in nearly every row): Fire 14: 57, 90 Resist Fire, 4 Fire Shield;
Shock 15: 57, 92, 5; Frost 16: 57, 91, 6; Drain/Damage 17-26: 57, Restore, Fortify, Absorb of the same stat; Poison 27: 72 Cure Poison, 97 Resist Poison, 57; Weakness 28-30: shield, resist, 57;
31-36: Resist of it, 57; Disintegrate 37/38: 57, 3 Shield, 4, 5, 6; Paralyze 45: 73, 57; Burden 7: 57, 8 Feather. The candidate's slot MAX magnitude (+0x14) must be >= the active effect's
magnitude (when that magnitude is non-zero). Same affordability/in-force/score rules.

### 2.4 Situational buffs (0x538240; H) - and why they hardly ever run
They read the CURRENT mode, and the call happens while the mode is still 0 (the decision runs only at mode 0), so the first switch takes its default and only the last block runs:
- mode 0 (normal case): only if the TARGET is holding a spell ready (target's flag +0x10 bit 14): Silence (46), Reflect (68), Resist Magicka (93).
- Only when the global re-decide byte forces a decision while in a mode: melee/unarmed/touch-spell modes (1, 3, 4): Levitate (10) if the base record's predicate (+0x170) is false and either
  own z + 128 < target z or the target's movement flag bit 13 (flying/levitating) is set; then Sanctuary (42), then Shield (3). Ranged/target-spell modes (2, 5): Chameleon (40). Flee (7): Invisibility (39), Chameleon (40).
(r48: the last block, Silence, Reflect and Resist Magicka against a target with a spell ready, is the switch's tail at 0x5382da and runs
after the mode's own buffs in every mode, not only mode 0; the three calls share the one roll and the one best of 2.1. Re-read in the
decompile of 0x538240, 2026-12-21.)
So at a fight start an NPC will normally only heal (health/fatigue < 50% - it just arrived, so rarely), cure a DoT, or counter-buff against a casting target. **M** on the
vfunc +0x170 predicate (probably "creature can fly"; both orders agree with the potion twin 0x538850, which differs in one respect: it still tests the flag bit when the predicate is true).

### 2.5 When it casts (H)
Mode 8 (utility spell or bound item) is handled by the combat tick (0x559120 case 8): face the target, ready/draw the spell stance (SheatheOrReadySpell), then TryCastSelfSpell
(0x54a670), then the strafe roll. It has NO range test and NO approach/back-off: it casts at ANY distance, once there is line of sight (the LOS check at the top of 0x559120
only exempts modes 6 and 7; a blocked ray sends the actor path-finding instead). TryCastSelfSpell needs: spell stance up (flag +0x10 bit 14), sub-state +0xdd == 0 and +0xde == 0, a readied spell
(+0x378), and the cadence timer (+0x40 += frame time; threshold +0x44 = fCombatDelayNPC/Creature + min(rand%100 x 0.01, 0.9)); then it plays the cast animation by the FIRST slot's range and creates
the active spell at once (0x454a60). Mode 6 (summons): if the target is farther than 1024 it approaches (generic approach) and strafes; within 1024 it readies and casts.
**It does not stop after one cast** (H on the code, M-H on the consequence): mode 8/6 is dropped only by 0x539410 when current magicka is exactly 0 or controller +0x20 is zero, and the only writers of
+0x20/+0x28 are the constructor and 0x538f00 itself (byte-pattern search of the controller code: 0x5371a4/0x5371aa, 0x538f27/0x538f39 and the ChooseCombatAction stores). So the
actor keeps re-casting the same buff/heal/summon every cadence (the in-force test is only applied when choosing) until magicka is exactly 0, the fight ends, or the actor is re-decided
(global byte). Magicka and fatigue are paid at each cast start (r39_spells 2.3); a failed pay fizzles.
Mode 9 = potion drunk via 0x54a120.

### 2.6 Potion twin (the +0x48 block; H)
Order: (summon potions: dead, 0.2); bound-item potions (0x538620, ids 120-125, 127-131); health ratio < 0.5: potions with 86, 80, 75; fatigue < 0.5: 88, 82, 77 (0x5386b0); damaged-stat (dead);
active-effect counters (0x538750 using 0x538400); situational buffs (0x538850, same as 2.4). The pick (0x538330) is the ALCH item in the inventory with the highest potion value (ushort +0x58,
first wins ties) holding the effect in any of its slots (slot array at +0x5c) and not already in force. No roll, no magicka; found -> mode 9. Runs BEFORE the spell roll on every decision.

(r50_stealth.md 5: the pick keeps one best by value across all of these steps, so the order only settles ties.)

Confidence: structure and order H; the 33% H; the repeat-casting consequence M-H; byte +0x10 M; vfunc +0x170 M; the global byte L-M.

## 3. The arrow/bolt lead (Q3). H on the formula, M on the unit of one factor
0x572970 (MobileProjectile vtable +0x98). For a non-player shooter whose target exists and is alive (else the arrow flies along the shooter's facing; player: along the view).
Definitions (all floats):
- S = launch origin: shooter node position (x, y, z) with z += 0.9 x (ushort +0x366 / 32) (shooter height).
- T = target position (0x55fe60 of the target), Ht = (ushort target +0x366)/32.
- R = max(speed, 1.0) x G, speed = record +0x60 of the ammo (bow/crossbow: the equipped ammo; thrown: the weapon itself), G = fProjectileMaxSpeed (1120) for weapon types 9/10, fThrownWeaponMaxSpeed (1122,
  default 500) otherwise; if G < 1 then 1000. (So a thrown weapon's R is 500 x speed, NOT 1000: differs from the AI's reach, which floors at 1000.)
- v = Game(+0x14) x target(+0x64) x 1.25. target +0x64 = length of the object's last-frame displacement (written in MobileObject_ResolveCollisions 0x56151e as the length of position - previous
  position; zero when its short +0x24 is non-zero). Game +0x14: factor I could not resolve statically (likely 1/frame time, i.e. makes v units per second) **M-L**.
- D = (target +0x12c, +0x130, +0x134) - T when that triple is not the all-zero vector, else T itself (a quirk: with no destination v is ~0 anyway). The triple is the actor's current movement
  destination / path goal point (writers 0x5330a0, 0x5331b0, 0x535a20, 0x5464e0 all store a goal position into it; 0x535a20 stores the target position for a chase). H that it is a point, not a velocity.
- d3 = |T - S|.
Plain aim (no lead) when ANY of: distance(T, shooter feet position) <= 512 (constant at 0x7475e4); v <= 1.0; |D|^2 <= 1.0.
  yaw = the shooter's current facing (it already faces the target); pitch = -atan2((T.z + 0.7 x Ht) - S.z, sqrt(dx^2 + dy^2)) with dx, dy = T - S in x,y. No gravity compensation, no spread.
Lead otherwise:
  n = D's horizontal part normalised ((Dx, Dy)/|(Dx, Dy)|; zero vector if that length <= 1e-6); vertical lead 0.
  L1 = (d3 / R) x v;  P1 = T + L1 x n (x,y), z = T.z;  d1 = |P1 - S| (3D).
  hf = 0.7 if d1 < R else 1.0 (aim at 0.7 x height when the lead point is inside reach, at the full height when beyond).
  L2 = (d1 / R) x v  (this is the written form (d1/d3) x (d3/R) x v);  P2 = T + L2 x n (x,y), z = T.z.
  yaw = atan2(P2.x - S.x, P2.y - S.y) (heading about Z); pitch = -atan2((T.z + hf x Ht) - S.z, sqrt((P2.x-S.x)^2 + (P2.y-S.y)^2 + (T.z - S.z)^2)).
Two iterations of a time-of-flight guess (flight time t = distance / R, arrow speed taken as R, not the drawn speed), horizontal only, target's displacement direction toward its goal, magnitude = its recent speed x 1.25.
Then the direction (yaw, pitch) gives the velocity (speed from r39_ranged 3), start = the held arrow's world position, or S-ish fallback (shooter pos + 0.9 x height up... actually + 0.7 x width forward) when that is zero.
Wraithguard: use the target's actual destination (current route goal) and its per-second speed; skip the lead for <= 512 units. Confidence: formula H; v's unit M-L.

## 4. Ally groups (Q4). H
### 4.1 The structure
Every actor has: enemy list (+0x80, 0x521b60), ally group list (+0x94, 0x521b50), target +0xec, in-combat bit (+0x10 bit 16), alert byte +0x224, friendly-fire counter +0x36e.
A group is a list of actor pointers that always contains the actor itself (constructor 0x51f970 -> ResetAllyGroupToSelf 0x521c80).
**"Active"** = IsActorActiveAndEnabled 0x50f5f0: flag word +0x10 bit 2 set (the actor is in the processed set: its per-frame tick 0x524070 and collision step return immediately when it is clear;
MobileObject_ResolveCollisions has the same test) AND NOT (its reference exists and the reference's flag word +8 bit 11 is set, i.e. the reference is disabled). It does NOT test alive/dead state.
(What sets bit 2: not located; behaves as "actor in a loaded, active cell and enabled".) **M** on the origin of bit 2, H on the test.
### 4.2 Joining and leaving
- **MergeAllyGroups(a, b)** 0x521b70 (package setters Follow 0x534d70 kind 2 and Escort 0x535730 kind 3; r39_settle 3): for every member m of a's group: add b to m's group and m to b's group;
  if b is in m's enemy list remove it (and clear m's target if it was b); if m is in b's enemy list remove it (clear b's target if m); at the end b.enemies gets a.enemies added (union). b's own other members are NOT
  pulled in (only a's members are added to b's group and b to theirs). If the player is in a's group, b also gets 0x531c30 (a movement/package reset; M-L).
- **ResetAllyGroupToSelf(x)** 0x521c80: remove x from each other member's list, empty x's list, add x back.
### 4.3 When allies join a fight (AddHostilityBetweenGroups(a, b) 0x556320; H)
1. If b is in a's group, a leaves its group first (reset to itself). 2. For every member m of a's (now possibly reduced) group that is ACTIVE (4.1) [the player counts like anyone]:
   m.enemies = m.enemies UNION b's whole ally group, then m.AddEnemy(b) (0x530470). Exception: when b is the player (+0x228 == 2) and m's script has a local short `OnPCHitMe`, that variable is set to 1 INSTEAD (m neither gets the enemies nor AddEnemy).
3. If a is in b's group, b leaves its group (reset). 4. Same for every active member n of b's group against a: n.enemies UNION a's group, n.AddEnemy(a), `OnPCHitMe` exception when a is the player.
Steps 3-4 use the groups as left by step 1 (if a left b's group in step 1, b's group is already without a).
AddEnemy(m, e) (0x530470): dead m: only clears its target when it was e. Otherwise it flags in-combat (+0x10 bit 16), appends e to m's enemy list if absent, creates the controller (+0x1c0) if missing, applies constant-enchant effects, draws the NPC attack voice line (0x528f80(5) for an NPC), sets the target to e only if m had none, and (with sight) records the position. Only the unioned group members are put on the list, not made in-combat.
Callers (r39_settle 3; one check re-read here): the weapon hit 0x556f40: if the attacker is the player and the victim not: victim in the attacker's group -> hostile only on the 4th blow (counter +0x36e: counts 0,1,2 tolerated; counter > 3 hostile at once), not in group -> hostile; otherwise (NPC attacker or victim is the player) hostile iff the victim is already in the attacker's enemy list. When hostile and (attacker not in combat OR victim not in combat) call AddHostilityBetweenGroups(attacker, victim); also from the harmful spell hit 0x516d90 and the scan 0x558bc0.
### 4.4 StopCombat on groups (H; 0x5564f0 = EndCombatForActorGroupAndTargetGroup, script case 0x5073c6, needs the in-combat bit of the script actor)
target0 = A's target (+0xec) read FIRST. For each member of A's group whose in-combat bit is set (active/enabled NOT tested): EndActorCombat(member, force=1) (0x558720). Then, if target0 was non-null, the same loop over TARGET0's group.
EndActorCombat (force=1): non-player: weapon drawn -> state +0xdd = 9 (sheathe), spell stance -> 0xd (lower); clear target and swing target; alert byte +0x224 := 0xff unless the first active member of its group has alert 2 (crime state), then it stays; clear its enemy list; free its three combat objects (+0x1b8, +0x1bc, +0x1c0 controller); non-player: remove constant-enchant effects and clear +0x36e; clear the in-combat bit; +0xdc := 0xff unless 0xe/0xf; +0xc0 := 1 when alive and 0. force=0 instead first tries PickFirstValidEnemyAsTarget and keeps fighting if one exists.
Not touched: members not in combat, other enemies of the target's group's members; nobody else in the cell. The enemy lists of the two sides are cleared member by member, so a pair stops completely; a third party that fights A's target's ally ends too.
Wraithguard (`stopcombat` in 73_wg_scripts.js ends EVERY actor with a combat/enemies today): end A, A's group members that are in combat, A's target and its group's members that are in combat; build groups from AiFollow/AiEscort with the merge in 4.2; `hurt`/`enemyAdd` as 4.3.
Confidence: H (all disassembled/decompiled); M on the origin of bit 2 only.

## 5. Absorb Health/Magicka/Fatigue/Attribute/Skill (Q5). H
Handlers 0x462940 (86), 0x462a00 (87), 0x462b60 (88), 0x4627f0 (85), 0x462cc0 (89): these addresses are in no Ghidra function (get_assembly_context reads them); they are thin wrappers around 0x518460:
each builds a PAIR of stat pointers on its stack - {target's stat, caster's stat or 0} - and passes it with the type tag 0x788790, the resist slot 2 (Resist Magicka), sign "-" (param 0) and the
AppliedOnce flag from the table: Health/Magicka/Fatigue stats +0x2b4 / +0x2c0 / +0x2d8 (flag clear: continuous), Attribute: actor +0x254 + 12 x (effect byte +3), Skill: actor vfunc +0xd0(effect byte +2) (flag set: applied once).
The caster's half is present only when the active spell has a caster reference that is an actor (vfunc +0x24 true); otherwise only the target loses.
0x519110 (the pair branch, tag 0x788790): t = rolledMagnitude x (1 - r/100) x (-1) x scale (scale 1, or frame seconds for continuous), r from section 1.4 (slot 2). |t| < 0.001: nothing.
- Target side: stat += t, i.e. the target LOSES |t| of its CURRENT (floored at 0; no cap), by 0x519850 (mode: ability flag only for ability sources).
- Caster side: stat += |t| (= -t), the caster GAINS the same amount, capped at that stat's max (+4) for the continuous kinds (Health/Magicka/Fatigue); the applied-once kinds (Attribute/Skill) have no cap and a floor at 0.
- Health: when the target's changed stat is its health object, the health-damage reaction 0x5577f0 (death, knockout, hostility toward the caster) runs for a negative change; when it is the caster's own health object
  and the change is positive nothing else; for the player (target or caster) the HUD bar is refreshed (0x6262d0 for health, 0x626410 for attributes/skills).
- Timing: continuous kinds (86-88): magnitude re-rolled EVERY frame and applied x frame seconds (so Absorb Health 10 for 5 s drains/gains about 50 in total); r rolled once at the start; the drain on the target and the gain on the caster are the same number each frame.
  Attribute/Skill (85, 89): ONE roll at the start; at the end (state 6) the same stored magnitude and r are applied with the sign flipped: target regains it (capped at its max only if it would exceed), caster loses it (floor 0).
- A spell holding an Absorb is also a harmful attack spell for the AI (flag 0x10), so an NPC scores it in ScoreAttackSpells as any damage spell (r39_spells 1.2).
Wraithguard: Absorb Health 86-88: per frame m = roll(min,max); t = m x (1 - r/100) x dt; target.cur = max(0, target.cur - t); caster.cur = min(caster.max, caster.cur + t) (when the caster is an actor); r from 1.4 (Resist Magicka slot).

## 6. What is not high and exactly why
- Q1: slot of 17/22 Drain/Damage Attribute taken from r31 (their handler's push sits past the 40 instructions I read; 21/26, 18-20, 23-25 read directly). Disintegrate 37/38 "no roll" is M-H (their handlers contain no call to 0x518460; their own path not read). The two clamp flags of 0x519850 per effect kind are M-H (stack-slot tracing, no live run).
- Q2: the global re-decide byte `[[[0x7c67dc]+0x5c]+0x24]+0x19` (reader known, writer not found: the byte-pattern search can only find the encodings I guessed); byte +0x10 of the active-effect node (set at node creation, a path I did not trace); vfunc +0x170 of the base record. The repeat-casting consequence follows from "no other writer of +0x20/+0x28 in the controller code" found by pattern search over 0x537000-0x55d000.
- Q3: Game(+0x14): a field of the global object, writers not located; the formula multiplies it into the target's per-frame displacement length; treat it as a conversion to units per second. 
- Q4: the origin of actor flag +0x10 bit 2 (only its tests were read).
- Q5: none beyond the clamp-flag note in 1.6.

## 7. Ranked changes for Wraithguard
1. Resist model (1.1-1.5): accumulator per slot, snapshot r at effect start, per-effect slot table (1.3), Weakness resisted by Resist Magicka, NoMagnitude chance rule, weapon resist formula (weapons only).
2. AI heal/buff (2): 33% utility roll only at a decision (mode 0); health/fatigue < 0.5 with Absorb/Fortify/Restore picks by cost x chance, shared best; counters for DoTs; at mode 0 only Silence/Reflect/Resist Magicka vs a casting target; cast from any distance with LOS; keep casting until magicka 0.
3. StopCombat and groups (4); AddHostilityBetweenGroups on a hit.
4. Absorb (5); 5. the arrow lead (3).
