# r39: ranged weapons in an NPC fight, unpatched game (2026-12-14)

Read in `/Morrowind.Original.exe` (Ghidra HTTP, own tab-1, read only; names from `/Morrowind.exe`). Facts only, own words.
GMST index = decimal of the hex id the code passes to the float/int getters (0x45f = 1119). Defaults = exe table
(`/tmp/gh/defaults.txt`; the ESM may override). Actor kind byte +0x228: 0 creature, 1 NPC, 2 player.
Confidence tags: [H] read directly, [M] read with one link inferred, [L] partial.
Changed by the Code Patch among what I read: 0x5584c0 (49 bytes), 0x538f00, 0x572970 (3), 0x5590e0 (1), 0x5568f0 (1),
0x556f40 (15), 0x556660 (14), 0x5411c0 (2), 0x54a120/0x54a180/0x54a670, 0x52c770/0x52cb70 (2): all read in the ORIGINAL.

## 0. GMSTs (index, name, exe default) and what reads them
| idx | name | default | role |
|---|---|---|---|
| 1119 (0x45f) | fProjectileMinSpeed | 400 | arrow/bolt speed at zero draw [H] |
| 1120 (0x460) | fProjectileMaxSpeed | 1000 | arrow/bolt speed at full draw; also the AI's ranged reach (floored at 1000) [H] |
| 1121 (0x461) | fThrownWeaponMinSpeed | 100 | thrown speed at zero strength [H] |
| 1122 (0x462) | fThrownWeaponMaxSpeed | 500 | thrown speed at full strength [H] |
| 1124 (0x464) | fProjectileThrownStoreChance | 75 | percent chance a non-enchanted hit projectile goes into the victim's inventory [H] |
| 1217 (0x4c1) | fAIRangeMeleeWeaponMult | 5.0 | AI weapon-score multiplier for a loaded bow/crossbow/thrown [H] |
| 1216 (0x4c0) | fAIMeleeWeaponMult | 2.0 | same for melee weapons [H] |
| 1204 (0x4b4) | fCombatDistance | 128 | approach run/walk split; reach scale for reach < 128 [H] |
| 1213/1214 (0x4bd/0x4be) | fCombatDelayCreature / NPC | 0.1 / 0.1 | shot cadence (r38_ai section 2) [H] |
| 1031 (0x407) | fCombatKODamageMult | 2 | projectile damage x on an unaware or downed victim [H] |
| 1109 (0x455) | fWeaponDamageMult | 0.1 | bow wear per shot = max(1, trunc(0.1 x damage)) [H] |
| 1011/1012/1013 (0x3f3-5) | fFatigueAttackBase / Mult, fWeaponFatigueMult | 1 / 1 / 0.2 | fatigue cost of a shot, as a swing [H] |
| 1117 (0x45d) | iVoiceAttackOdds | 30 | Attack voice line when a shot starts (NPC vs player) [M] |
| 1123 (0x463) | fTargetSpellMaxSpeed | 1000 | the spell bolt's counterpart (r37) |
Not used by the ranged path: fDamageStrengthBase/Mult (the 0.5 + 0.01 x Strength factor is hard-coded), any gravity or lifetime
GMST (gravity 22.5 is a literal in code).

## 1. The AI's ranged mode
**Choice** (ChooseCombatAction 0x538f00, weapon score 0x5375a0; [H]). Once at the start of a fight and again whenever the mode went
stale (0x539410). Score of each weapon in the inventory = skill/100 x (a damage byte) x multiplier, the best of the three attack
bytes: chop max +0x6b (plus the ammo bonus), slash max +0x6d, thrust max +0x6f. Skill by weapon type (tables 0x7a8c0c / 0x7a8bf4):
short blade 22, long blade 5, blunt 4, spear 7, axe 6, bow / crossbow / thrown **Marksman 23**.
- Melee (type < 9): multiplier fAIMeleeWeaponMult 2, no condition.
- Bow (9) / crossbow (10) need ammo of the right class in the inventory (arrow 12 for a bow, bolt 13 for a crossbow; 0x5374d0 takes
  the FIRST matching AMMO entry found and adds that ammo's chop max to the weapon's chop max in the score; the actor does not
  need that ammo equipped yet). Thrown (11) needs nothing in the inventory check (the weapon is its own ammo) but is skipped
  unless the actor's model has the ThrowWeapon group (group 140; 0x470a50 test, [M]). If the NPC is flagged swimming (movement
  bit 0x800), or is under water with the surface above 0.7 of its height, a ranged weapon scores 0. Otherwise multiplier
  fAIRangeMeleeWeaponMult 5. No ammo: 0. Note: the water test is on the SHOOTER (r38_ai said the target: correct) [M-H].
- A stack with condition data whose condition is under 0.001 is skipped. The returned score is the best product (the final
  extra factor the decompiler shows is a lost x87 return; only the comparison matters) [M].
- The weapon score is compared with the spell score (S) and the flee score (F, 100 or more): W > S and W > F -> mode 1 if the
  best weapon type <= 8, **mode 2 if type > 8** (any of bow, crossbow, thrown). So a loaded bow with Marksman 50 and total chop
  max 40 scores 100 against a sword's 2 x 0.5 x its max. The weapon is equipped through 0x52c770 and, for NPCs, the best
  shield too if its shield slot is empty (the shield is hidden while a bow, crossbow or two-hander is drawn).
- Ties: the later weapon in inventory order wins (comparison is >=) [H].

**Staying in the mode** (0x539410, [H]): mode 2 goes stale (0, then re-chosen the same tick) when the inventory has no ammo of the
class any more (0x5374d0 fails; for a thrown weapon when it is no longer equipped), or the weapon's stack condition is under 1,
or the weapon slot is empty. There is no distance rule and no melee switch when the target is close: an archer shoots point
blank and only goes to melee (or another weapon) after the ammo is gone and the re-choice finds nothing better.

**Reach and distance** ([H], 0x5584c0 read in the original; 0x554e50 in-reach; 0x549a40 the mode-2/5 move):
- Reach R of a ranged weapon = max(fProjectileMaxSpeed, 1000) x the equipped ammo record's speed (+0x60; a thrown weapon's ammo
  is itself, so its own speed). Normal arrows have speed 1.0 -> R = 1000 units; R is 1.0 if the product is not positive.
- In reach = both alive and active, |dz| < R and the 3D distance (centre to centre minus half each body, 0x53add0) < R.
- Mode 2 tick (0x559120 case 2): face the target (0x549ce0/0x549c70); if the weapon is drawn (0x54a0b0) try to shoot (0x54a290);
  then 0x549a40; then the strafe roll 0x549b80 (same 3% per tick start, r38_ai section 1).
- 0x549a40: not in reach -> the generic approach 0x549940 (run when the horizontal gap > 128, else walk, as melee).
  In reach and the actor is not under water: stand still, EXCEPT back away at run speed (backward flag 0x202) when R < 1000 and
  the distance < R (or < 0.8 x R when the actor has movement bit 9 set). With ammo speed >= 1 R is >= 1000, so **an NPC archer
  never backs off**; it backs off only with slow ammo (speed under 1.0). Under water: the controller's blocked flag is set and
  the movement stops (no shot approach).
- Same function serves spell mode 5 (reach = max(fTargetSpellMaxSpeed 1000) x the first effect's speed): a slow spell makes
  the caster keep back.

**Line of sight** (0x559120 before the mode switch, 0x53b200, [H]): a ray from the shooter's feet + 0.7 x its height (+5) to the
target's feet + 0.05 x its height (+5) for modes 2 and 5 (melee modes use full heights both ends); also limited by the view
distance (the renderer far value at DAT_007c6cdc+0x4c; beyond it "not visible"). Blocked, and mode is not 6/7: the blocked flag
cleared, the actor goes to the search/path routine 0x52fa00 and does NOT shoot this tick. A fleeing mode is exempt.

## 2. Firing sequence
Attack kind: NPC with a BowAndArrow (139), Crossbow (138) or ThrowWeapon (140) group = kind 3 in table 0x78b0a8 -> attack type 4
(unless the swimming flag 0x800: then the type stays unset) [H]. The shot starts (0x54a290) when: weapon drawn (flag 0x2000,
else the attack is refused), state 0 (or 1 with the animation outside the swing frames), in reach, and the cadence timer (r38_ai
2: threshold fCombatDelayNPC 0.1 + min(rand%100 x 0.01, 0.9), average about 0.8 s ready time). Draw strength
**s = min(1, 0.1 + rand%100 x 0.01)** picked at the start (same as a melee swing).
Keys of kinds 3 (rows): 6 Shoot Start, 7 Shoot Attach, 8 Shoot Min Attack, 9 Shoot Max Attack, 10 Shoot Min Hit, 11 Shoot Release,
12 Shoot Follow Start, 13 Shoot Follow Attach (crossbow and throw only), 14 Shoot Follow Stop. 0x5411c0 stores: Start (+0x18), Min
Attack (+0x1c), Max Attack (+0x20), Min Hit (+0x24), Release (+0x28), Attach (+0x30; Follow Attach if Attach is absent) [H].
1. Wind-up (state 2): the upper body plays from Shoot Start toward Max Attack and holds there. Hold time accumulates in seconds.
   The AI releases (0x541460 -> 0x541530) when hold / weapon speed (the bow's +0x60) >= s, or when the clock reaches Max Attack,
   whichever first. At release the strength is fixed to s itself (not to the time held) [H].
2. Released (state 3, 0x5415f0): waits until the clock >= Min Attack, then state 4. Draw sound: bowPull / crossbowPull for
   types 9/10, otherwise the swing sound (pitch/volume 0.75 + 0.4 x s). If released before Max Attack the clock jumps
   (MaxAttack + (MinHit - MaxAttack) x (MaxAttack - t)/(MaxAttack - MinAttack)); a full hold plays the whole stretch [H].
3. At the Release key (clock >= +0x28): state 5, the next end time = Follow Stop (row 14, no strength-sized follow-through), the
   swing fatigue is paid (0x527960: fFatigueAttackBase + fFatigueAttackMult x burden ratio + fWeaponFatigueMult x the
   weapon's weight, hit or miss) and ApplyHitFrameDamage 0x556f40 runs. For attack type 4 it does only this: actor vfunc +0xf4
   (0x5590e0 = **fire**), then (bow/crossbow only; not thrown) weapon wear 0x5583d0, and returns: no hit roll, no block, no
   damage at this point [H].
4. 0x5590e0 (fire): if the actor holds an arrow object (actor +0x100) compute the damage (vfunc +0xc4 = 0x556660, stored at
   +0xd8) and call the held projectile's launch (vtable slot +0x98 = 0x572970) with the strength (+0xd0) and the damage;
   then always 0x528200 (ammo consumption). No arrow object (e.g. not attached) = nothing flies but the ammo is still spent [H].
5. Shoot Attach / Follow Attach: the next arrow object is attached to the ArrowBone node (0x5280f0 creates it from the equipped
   ammo with 0x575100 if the actor has no arrow object and some ammo remains); when the Follow Stop ends the sequence, the
   attach is also done if still missing and ammo is left (0x5415f0 case 5-7) [H-M].

## 3. The projectile
- **Type**: an arrow, bolt or thrown weapon is a MobileProjectile object, vtable **0x74b2b4**, tag "MPRJ" (0x4a52504d), 0xac
  bytes; constructor 0x572340 (this, base object = the ammo/thrown record, shooter), copy constructor 0x572420 (the flying copy
  made at launch), held arrow made by 0x575100. The spell bolt is the subclass "MPSP" (vtable 0x74b360, 0xb4 bytes, r37 section 1)
  with its own contact handlers; same manager (ProjectileManager::AddProjectile / CalculateMovement / ResolveCollisions /
  Update at 0x5733e0 / 0x575350 / 0x5753a0 / 0x575410). Fields: +0x80 shooter, +0x84 the shooter's weapon record, +0x8c
  speed x strength product, +0x90 speed, +0x98..+0xa0 velocity, +0xa4 damage, +0x88 finished flag [H].
- **Start**: the world position of the arrow object in the hand (ArrowBone) at the moment of release. If that position is the
  zero vector (not attached): shooter position + 0.9 x its height (the ushort at +0x366 / 32) up and 0.7 x its width (ushort
  +0x364 / 32) forward along the aim direction [M-H].
- **Aim (NPC, 0x572970)**: no random spread anywhere. The yaw/pitch aim at the target's position; vertical aim point = target z + 0.7 x its
  height (1.0 x height when a lead point lies beyond the weapon's reach R). The pitch is the plain angle from the (0.9 x height)
  shooter point; **no gravity compensation**. If the target is more than 512 units away and is moving (its movement vector is
  non-zero), the aim point leads: the horizontal step = (distance / (R)) x targetSpeed(+0x64) x time scale x 1.25 along the
  target's horizontal movement, then re-pitched [M]. No target (dead, none): along the shooter's facing. Player: along the view.
- **Speed** (0x5733e0, [H]): speed = Min + (Max - Min) x (s x ammo speed) where for an AMMO base object Min/Max = fProjectileMin/
  MaxSpeed (400 / 1000), for a WEAPON base object (thrown) fThrownWeaponMin/MaxSpeed (100 / 500); "ammo speed" = the record's
  +0x60 speed (the weapon's own for thrown; 1.0 for normal arrows, so full draw = 1000, s = 0.1 gives 460). Units per second
  (velocity x frame time). The velocity vector = aim direction x speed.
- **Gravity** (0x5731c0, only objects with flag bit 4, set for arrows/bolts/thrown, cleared on spell bolts): every frame the
  stored vertical velocity (+0xa0) falls by 22.5 x frame time (units/s per second) and the model pitches down by 0.2138 x frame
  time radians; the velocity is re-applied each frame (0x55e960, with a terminal floor from the game's fall limit). Tiny for a
  full-draw arrow (about 11 units of drop in the first second), visible for slow shots and thrown ones [M-H].
- **Lifetime**: none. It flies until contact (finished flag) or its cell is unloaded; beyond max(view distance, 4912) from the
  player the model is hidden but still simulated. The manager removes the object once finished and faded (0x575410) [M-H].
- **Contact** (resolver 0x561020 calling vtable +0x80..+0x90; each contact ends the projectile; no ricochet, no stuck arrow
  object):
  - **Actor** (0x573860; NPC_ or CREA base): ignores the shooter (and the player's own proxy). A shooter that is not the player
    hits only actors in ITS enemy list (+0x80 list, 0x47e7d0); any other actor just makes the arrow vanish. If both were
    not already fighting, the fight starts (0x556320); crime/victim bookkeeping (0x556e50 x2, [L]).
    Then (see 4) the hit roll, damage and effects at the impact.
  - **World objects, terrain, weapons/ammo lying around** (0x573820, 0x5737f0, 0x573790, 0x573670): the arrow ends. If its record
    has a cast-on-strike enchantment (type byte +0x2c = 1, with an effect) the spell is cast at the contact point (0x5175c0);
    otherwise nothing, and it is not recoverable.
  - Water: not read.
- **After a hit on an actor**: an ENCHANTED arrow/bolt/thrown weapon (cast-on-strike) casts its enchantment on the victim (0x5175c0) and
  is not stored. A non-enchanted one: if the victim is neither the player nor the shooter, with chance fProjectileThrownStoreChance
  % (rand x 100/32767 <= 75; uniform, so about 75%) it is added to the victim's inventory (0x497bc0, count 1 or the stack's count
  field) - **never to the player** [H]. A miss (hit roll failed): the arrow disappears.

## 4. Damage and the hit roll
- **When**: the hit roll is at IMPACT on an actor (0x573860 calls ComputeHitChance 0x555290 with the projectile as 2nd argument),
  not at release; the swing's own release (0x556810) skips the roll for weapon types >= 9. The damage number is fixed at RELEASE
  (+0xd8 -> projectile +0xa4); the shooter's weapon condition at that moment is used.
- **Hit chance** (0x555290, [H]): same formula as melee (r38_hit 1: AttackBonus + ft(att) x (skill + 0.2 Agility + 0.1 Luck) - target
  evasion terms), with skill = **Marksman (23)** for any projectile (the weapon skill otherwise); hit iff chance > 0 and
  rand%100 < chance. No block: the shield is not consulted for projectiles. A miss for the player plays the miss sound.
- **Damage** (ComputeSwingDamage 0x556660, attack type 4, [H]): low = bow's (or crossbow's) chop min (+0x6a) + the loaded ammo's
  chop min; high = bow's chop max (+0x6b) + ammo's chop max; the ammo is added only if its record type equals the weapon's ammo
  class (0x4f2810: bow 9 -> arrow 12, crossbow 10 -> bolt 13, thrown 11 -> itself 11). raw = low + (high - low) x s
  (high floored at low), x (0.5 + Strength x 0.01) (the shooter's Strength attribute), x condition / max condition of the BOW
  (stack +0xc over record +0x5e; the ammo's condition is irrelevant), when the weapon stack has condition data.
  **Thrown weapons**: the equipped ammo slot is the weapon itself (0x52cb70), so its own chop min/max is added to itself:
  the thrown damage range is **doubled** (2 x chop min .. 2 x chop max) [H-M: the doubling follows from both reads; not run].
- **At impact** (0x573860): x fCombatKODamageMult (2) when the victim is unaware of the shooter (flag bit 27 set just before, from
  0x570960), knocked down or knocked out; no x4 sneak multiplier for projectiles [H]. Then ProcessWeaponHitResult 0x5568f0 with
  the projectile: Resist Normal Weapons (the victim's +0x320 percent) reduces the damage unless the bow or the ammo is
  enchanted or flagged ignore-normal-weapons; silver flag x on a werewolf; armor (r38_hit 2: d x d / (d + AR), floor
  fCombatArmorMinMult 0.25, armor slot by the hit location); health and knockdown (0x557840) as melee; the player exercises
  Marksman on a blow of more than 1 damage [H-M]. The difficulty scaling is as r38_hit.
- **Wear**: the bow/crossbow only, per shot, at the release: max(1, trunc(fWeaponDamageMult 0.1 x damage)) when the stack has
  condition data and the weapon is drawn; destroyed at 0. Thrown weapons are consumed instead [H].

## 5. Ammo, equipping
- **Auto-equip** (0x52cb70, for non-player actors, [H]): equipping a bow or crossbow also equips ammo: the AMMO entry of the right class
  with the HIGHEST chop max (+0x6b; the first of equals) via 0x49b570; the actor's ammo slot (+0x38c) and count (+0x368 = the
  stack's count) are set. When the stack runs out, 0x528200 takes the next best stack the same way. Equipping a thrown weapon
  sets the ammo slot to the weapon's own entry and the count to its stack. The player equips ammo by hand.
- **Consumption** (0x528200, once per shot at the Release key, [H]): count -1 on the actor, one removed from the inventory (0x499550);
  at zero a bow actor unequips that ammo and picks the next stack; a thrown weapon at zero is unequipped and the mode goes stale.
  The shot is spent even when no arrow object flew.

## 6. Concrete model for the Preview (NPC ranged)
1. Choice: score = skill/100 x (weapon chop max + ammo chop max) x 5 for a bow/crossbow with ammo of its class and a shooter not swimming;
   thrown x5 if the model has ThrowWeapon; melee x2 on the max of chop/slash/thrust max; ranged mode 2 when the best is type > 8.
   Equip the weapon and, for bow/crossbow, the ammo with the highest chop max.
2. R = 1000 x ammo speed (thrown: weapon speed). In reach = |dz| < R and body-adjusted 3D distance < R. Out of reach: approach as melee.
   In reach: stand, face, strafe rolls; back off (run backward) only if R < 1000 and distance < R. No melee switch until the
   ammo is gone.
3. Needs LOS from 0.7 height to 0.05 height of the target (blocked: do not shoot, path toward it).
4. Cadence as melee; s = min(1, 0.1 + rand%100/100); wind-up to Max Attack, release at hold/speed >= s; at the Release key pay fatigue,
   spend one ammo, wear the bow by max(1, trunc(0.1 x damage)), launch.
5. Launch: from the hand position; aim at target z + 0.7 height (lead when > 512 away and moving); speed = Min + (Max - Min) x s x ammoSpeed
   (arrows 400..1000, thrown 100..500); gravity 22.5 u/s^2 on z; no spread, no lifetime.
6. Contact: actor in the shooter's enemy list (or any, for the player): Marksman hit roll; hit: damage = (bow chop + ammo chop) lerp s x
   (0.5 + Strength/100) x bow condition ratio, x2 if unaware/down, then resist normal weapons, armor, health, knockdown;
   enchanted ammo casts on the victim; plain ammo goes to the victim's inventory with 75% (not the player). Miss or world: gone.

## 7. Open / not high
- The lead formula (0x572970): structure read, constants (1.25, 512, 0.7/1.0) read; exact use of the target movement vector fields
  (+0x12c..0x134) and speed (+0x64) medium. A fixed-point lead model is within the doubt of the decompile [M].
- Gravity: the literal 22.5 and 0.2138 are certain; that the unit is units/s^2 follows from the frame time being seconds in the
  cadence code [M-H]. Not run in the engine.
- The flag bookkeeping after a hit (0x4e5460 / 0x4fd7f0, bits 0x10/0x20 on a per-object record) was not identified [L] (looks like
  a "used/hit" mark for item records; no gameplay effect found).
- Water contact of projectiles: not read. Actor vfunc +0xc8 (weapon weight for fatigue; ammo weight included or not): not read [M].
- Thrown damage doubling and the thrown reach (1000 x weapon speed) rest on one read each; consistent with the equip code.
