# r39: wear, strafing, drawing and sheathing in the unpatched game (2026-12-14)

Read in /Morrowind.Original.exe over Ghidra HTTP (own tab-2; read only; names from /Morrowind.exe). Facts only, in my own words.
GMST index = decimal of the hex the code passes to the getter (0x455 = 1109); defaults = exe table (editcore/data/gmst_names.txt, r36); an ESM overrides.
Actor fields: +0x10 flags (bit 13 = weapon drawn, bit 14 = spell ready, bit 16 = in combat), +0xdd animation/AI state byte (8 draw, 9 sheathe, 0xd spell unready, 0xc spell ready, 1 waiting for a one-shot group), +0xd8 stored swing damage, +0xd0 swing strength,
+0x228 kind (0 creature, 1 NPC, 2 player), +0x388 equipped weapon entry {item, data}, +0x390 shield entry, +0x8 movement flags this tick (0x1 fwd, 0x2 back, 0x4 left, 0x8 right, 0x10/0x20 turn, 0x100 walk, 0x200 run, 0x400 sneak, 0x800 swim, 0x2000 fly),
+0xa the same word one AI update earlier. An entry's data +0xc is the condition (int); the weapon record's max condition is the ushort at +0x5e; armor/shield max via vfunc 0xa8.
Project names are used where they exist; one correction: the project calls 0x53fba0 GUESS_RollIdleVoiceLine, but it is the per-actor animation slot and state composer (r38_anim).

## 1. Wear

### 1.1 Weapon condition loss (0x5583d0 ApplyWeaponWear, high)
- Called at the very end of the hit frame (0x556f40 ApplyHitFrameDamage), after every outcome that gets that far: a landed hit, a MISS, a BLOCKED blow, a fist blow is not (no weapon). It is reached only when the hit frame finds a target (+0xec/+0xf0 field) and the target is still in reach and front arc (0x554e50): a swing whose hit frame finds nobody in reach causes no wear.
- Loss = max(1, trunc(fWeaponDamageMult (0x455, 0.1) x stored swing damage at +0xd8)). The stored damage is what 0x556660 left: min + (max-min) x strength, x (0.5 + Strength/100), x condition/max (so a worn weapon wears less), NOT the later x2 knocked-down, x4 unaware, resist, silver, armor or difficulty factors (those are local copies).
  - Miss: +0xd8 was zeroed at the release (0x556810) -> loss 1 (the floor).
  - Blocked: the damage was computed before the block test and is kept -> the full max(1, trunc(0.1 x damage)).
  - Examples: damage 9 -> 1; 25 -> 2; 100 -> 10.
- Preconditions (all must hold): the weapon entry +0x388 exists AND has condition data (entry[1] non-null) AND the actor's weapon-drawn flag (bit 13) is set AND (not the player, or the god-mode debug flag (game +0x2e4 -> +0x24 bit 2... tested as `& 4`) is clear). A fist blow (+0x388 = 0) never wears. A creature's natural attack never wears (no weapon entry): matches Static's assumption (high). A creature carrying a weapon entry would wear it (not seen; low).
- Ranged (attack type 4): the hit-frame start branch fires the projectile and then calls the same wear, except for a thrown weapon (type 11 returns first) -> a bow/crossbow loses max(1, trunc(0.1 x its stored damage)) per shot (medium); thrown weapons: none (high).
- At condition <= 0 (high): condition set to 0; the item is unequipped by 0x496710 (see 1.5), the drawn flag and the hand model cleared (0x528000), the weapon slot +0x388 = 0; the player's screen refreshed. The item STAYS in the inventory (medium-high, 1.5). The AI's mode check (0x539410) sees the empty slot or condition < 1 and drops the combat mode to 0, so the next tick the chooser (0x538f00) re-picks (another weapon, else hand to hand).

### 1.2 Condition scales weapon damage (0x556660 ComputeSwingDamage, high)
- Only for an actor with a weapon entry and condition data: damage x current/max (float division, max = record ushort +0x5e). Linear, applies to slash, chop, thrust and bows. No other effect of condition (hit chance, reach, speed unchanged: high, nothing reads it there).
- A weapon at 0 condition could only be held if something equips it: the formula would give damage 0; the wear code removes it from the hand at the first following hit frame anyway. Not traced: whether the equip path (0x4958b0) refuses a 0-condition weapon (low).

### 1.3 Armor (0x54d820 armor-reduced damage, no Ghidra function in the original; actor vfunc 0xe0; 0x54d3b0 = total rating, vfunc 0xe4; 0x4a1120 = one piece's rating)
- Call (from 0x5568f0): args = the damage d after resist/silver, the swing strength (only for the hit sound volume), and a third word that is the ATTACKER pointer read as a byte flag "wear": so wear is on whenever the byte is non-zero, i.e. practically always for a blow with an attacker (a 1-in-256 low-byte quirk: low confidence, ignore). The caller then passes the result to the health routine and the knockdown test uses the pre-armor d.
- Pieces worn count: 0x54d3b0 also returns how many of the 11 slots hold a piece. IF NONE IS WORN the routine returns d UNCHANGED (no 0.25 floor, no 1 minimum, no Unarmored or Shield-effect protection, no wear). (high on the code; it contradicts r10/r38 "empty slot = Unarmored" only for the all-naked case.)
- Rating: per slot weight x piece rating; piece rating = record armor rating x armor skill (Light/Medium/Heavy class by weight: iBaseArmorSkill 30 as divisor, class from fLightMaxMod 0.6 / fMedMaxMod 0.9 thresholds) / 30 (0x4a1120), x CONDITION / MAX condition (data +0xc over vfunc 0xa8): linear; a piece at 0 would add 0. Slot weights cuirass 0.3 (0x749940), helmet, greaves, boots, pauldrons, shield 0.1 (0x74993c), gauntlets and bracers 0.05 (0x746bf4); an empty slot adds Unarmored skill^2 x fUnarmoredBase1 0.05 x fUnarmoredBase2 0.1 x its weight; plus the Shield effect (+0x338). (high; r10 agrees)
- Reduction: x = d / (d + AR); reduced = x x d; if x < fCombatArmorMinMult (0x45a, 0.25) then reduced = 0.25 x d; absorbed = d - reduced is taken BEFORE the final clamp; then reduced is raised to at least 1.0 (high).
- Wear on the HIT SLOT (not the rating's shares): roll rand%100: 0-29 cuirass(1); 30-39 shield(8); 40-49 pauldron L(2); 50-59 pauldron R(3); 60-69 greaves(4); 70-79 helmet(0); 80-89 boots(5); 90-94 gauntlet L(6), if empty bracer L(9); 95-99 gauntlet R(7), if empty bracer R(10) (high, original table). The slot's entry is looked up (0x496e60); an empty slot: no wear (player gets Unarmored XP).
- Condition loss at that slot = trunc(absorbed) (the part of d the armor soaked up, fraction dropped; so d near 1 or AR tiny gives 0). At <= 0: condition 0, the piece is unequipped by 0x496710 (the actor's body-parts get refreshed). The piece stays in the inventory (medium-high). Total rating from then on lacks it.
- The same hit-slot roll also names which piece gives the Armor skill XP and the hit sound class (r38).
- Creatures: the stub 0x558660 returns max(d, 1): no armor, no wear (r38; not re-read).

### 1.4 Shield wear on a block (0x558690 GUESS_DamageShieldCondition, high)
- In the hit frame's blocked branch (flag +0xfc set by the block test 0x5557f0): if the blocker has a shield entry (+0x390): fatigue cost on the blocker (0x5279e0), then 0x558690(damage) where damage = the swing's stored damage with the knocked-down x2 / unaware x4 factors applied (the local copy), before any armor.
- Condition loss = trunc(damage) (NO 0.1 factor: a blocked blow of 20 costs the shield 20), only when damage > 0.001. At <= 0: condition 0, shield unequipped (0x496710), slot +0x390 = 0. A second check in 0x540a90 does the same when the Shield (Block Hit) animation ends with the shield at < 1.
- A blocked blow does no health damage and calls no armor routine, so a block never wears armor pieces (the shield only through this).

### 1.5 Evidence for "broken = unequipped, kept in inventory" (0x496710, high on unequip, medium-high on kept)
- 0x496710 is the unequip/remove-from-worn-list routine: it looks the entry up in the actor's equipped list (this+0x58), clears the actor's weapon/shield/light/armor slot if it points to that entry, resets the OnPCEquip local, marks body parts for refresh, unlinks the entry from that list and frees the list wrapper. The equip routine 0x4958b0 uses it to remove the worn piece of the same slot before wearing a new one (a swap does not destroy the old piece), and 0x496680 loops it over every worn entry. So +0x58 is the WORN list, and wear's call only unequips. (Not read: the inventory itself; hence medium-high.)

## 2. Strafing (0x549b80, high on structure)
- Where: a step of the combat loop (0x559120 modes 1 weapon, 2/5 ranged and spell, 3 unarmed, 4, 6, 8; not flee 7, not 9/10), AFTER the approach step. Per AI update (the actor's state machine 0x52eaa0 saves +8 into +0xa then clears the movement flags every update; so per frame, medium on "every frame").
- Who: creatures only when biped (record flags +0x34 bit 0, via 0x5217e0); NPCs and the player-as-AI always. Only when the target is in reach (0x554e50 true).
- Sides: movement flag 0x4 = LEFT, 0x8 = RIGHT of the actor's own facing. Evidence: the animation chooser (0x53f2d0) plays group 55 WalkLeft for 0x4 and 56 WalkRight for 0x8 (Run 61/62, Sneak 65/66, with the stance suffix groups); the player's controls (0x568910) set 0x4 from key action index 2 (ActionSlideLeft) and 0x8 from 3 (ActionSlideRight) (actions table 0x775b6c: Forward, Back, SlideLeft, SlideRight); the integrator (0x53e270) subtracts the actor's right axis for 0x4 and adds it for 0x8. (high)
- Per-update rolls, r = rand%100 (CRT rand):
  - stop flag +0x226 set (path-stuck counter): clear the movement flags if one side was set, no strafe;
  - r <= 20 (21 %): do nothing, i.e. a strafe in progress ENDS;
  - r > 20 and last update's flags had 0x4: keep going left (flags |= 0x104); else had 0x8: keep going right (|= 0x108);
  - else if r > 96: start; walk flag 0x100 set; r = 99 -> LEFT (1 %), r = 97 or 98 -> RIGHT (2 %). So 3 % to start, right twice as likely as left; r 21..96 with no strafe: nothing.
- Duration: a run lasts while r > 20: geometric, mean 1/0.21 = 4.8 updates (min 1). Frame dependence: the start chance and the stop chance are per update, so at 60 fps a strafe averages 80 ms and at 30 fps 160 ms, but the FRACTION of time spent strafing (3 % x 4.8 / (1 + 0.14)) ~ 12.6 % is the same at any frame rate; only the burst length and count scale. Strafes happen only in reach and stop the moment the target leaves it (they are re-rolled each update).
- Speed: the walk flag 0x100 selects the WALK speed W (r9: fMinWalk 150 + (fMaxWalk 300 - fMinWalk) x Speed/100, x encumbrance (1 - 0.75 x burden/capacity), x0.5 sneaking); the integrator (0x53e270) scales the side axis by 0.75 (forward axis by 1; backward also 0.75): so sideways speed = 0.75 x W (e.g. 169 units/s at W 225), x the global time scale. Medium-high (the scale is on the vectors read from the controller's axes; one factor mapping not fully disentangled). The animation playing is WalkLeft/WalkRight (1h/2c/2w/hh suffix by the drawn weapon).
- Facing: the turn step (0x549c70) runs EVERY update before the strafe, always returns 1, and when in reach zeroes the no-turn timer (+0xc4) and sets the heading to the bearing of the target (0x53efa0 absolute angle -> 0x524c50 sets the heading outright, no turn-rate limit seen: medium). So the actor keeps facing the target and the sideways steps carry it round the target in a small arc. Strafing does not interrupt an attack: the Upper slot swings while Lower plays WalkLeft/WalkRight.
- Not strafing: when out of reach (the approach step moves instead), when the weapon is mid-draw? No: the strafe step is not gated by the draw (see 3.4).

## 3. Drawing and sheathing a weapon

### 3.1 When an actor draws (0x54a0b0, high)
- Melee-weapon mode (1): every combat update, after the turn step: if the spell-ready flag is set -> state 0xd (unready the spell) and no attack this update; if the state is already 0xd or 8 (draw running) -> no attack; if the actor can draw (0x528050: its attack class is not "creature natural attack", i.e. NPCs and player) and the drawn flag (bit 13) is clear and a weapon entry exists -> state = 8 (DRAW), no attack this update; else (drawn already, nothing to draw, or a creature) -> allowed to attack (0x54a290).
- So an NPC draws at the FIRST combat update that gets past the line-of-sight test in the loop (0x559120 does that test before the mode handler; blocked sight goes to the pathing branch and nothing is drawn). No reach condition and no distance condition: it draws as soon as it sees the target, wherever it is.
- Hand to hand / natural mode (3): if a weapon entry exists the actor first SHEATHES it (0x54a1e0: drawn -> state 9, wait; also drops the shield slot +0x390 = 0), then clears the weapon slot and enters state 8 to "draw" the fists (0x54a240: group HandToHand). An NPC without a weapon entry draws its fists the same way (state 8) once, unless its attack class is a creature's. A creature never draws (0x528050).
- Spell modes (4,5,6,8,10; 0x54a180): drawn weapon -> state 9 first; then state 0xc (spell ready) with SpellCast group Equip keys (r38_anim 3).

### 3.2 The draw animation (0x53fba0 case 8 + 0x470a70 key times; high)
- State 8: the group = the actor's weapon attack group (vfunc 0xec: WeaponOneHand 141 / TwoHand 142 / TwoWide 143 / BowAndArrow 139 / Crossbow 138 / ThrowWeapon 140; none readied -> HandToHand 137), requested on the UPPER slot only (slot 1), start mode 3 = text key "Equip Start". Lower keeps the movement or stance idle; Special copies Upper (Torch/Shield exceptions, r38_anim 1). 
- Weapon groups: Equip Start (row 0), Equip Attach (row 1), Equip Stop (row 2). HandToHand (137) has Equip Start/Stop and Unequip Start/Stop only (no Attach/Detach).
- The Equip Attach moment: the Upper clock reaching the Equip Attach key time. At that moment the actor's "drawn" flag (bit 13) is set and the held weapon model is created on Weapon Bone (vfunc 0xf0); state becomes 1 (wait for the one-shot group to finish, i.e. Equip Stop); when the group ends the state is 0 and the actor can attack. HandToHand: no Attach key -> the fists count as drawn at once (the code skips the wait for group 137) and the group still plays to its Stop.
- Time taken: the key times come from the NIF (not in the exe), so the duration is the model's Equip Start -> Equip Stop. The playback rate is the animation rate set by 0x540a90 for the actor's movement group (x1 standing, speed/native speed while moving, x the global scale): whether the Upper slot's equip clip uses that rate or the plain clock was NOT traced (low). The weapon's Speed field does not appear in the draw code (high); it scales attacks only (r38).
- Can it move while drawing: YES. State 8/9 live on the Upper slot; the combat loop's approach step (0x549940) and strafe step run after the draw step in the same update (mode 1 path joins them whether or not 0x54a0b0 allowed the attack). So an NPC that is out of reach draws WHILE RUNNING at the target; an attack waits until the state returns to 0.

### 3.3 Sheathing (high)
- End of combat (0x558720, called when no valid enemy remains or the fight ends; r38 said "sheathing not seen": it is here): for any actor that is NOT the player, if the drawn flag is set -> state 9; if spell-ready is set -> state 0xd. (the player is never made to sheathe.)
- Also: state 9 from the chooser 0x538f00 when it switches to a spell, from 0x54a1e0/0x54a180 as above, from 0x52f830 (a package state that sheathes when the actor is not fighting), and from the player controls (0x568910).
- Animation (0x53fba0 case 9): the weapon group on Upper, start mode 4 = "Unequip Start"; at the Unequip Detach key time (row 4) the drawn flag is cleared and the held weapon model deleted (0x528000), and for NON-players the weapon slot +0x388 is emptied (0x52cb70(0)); then state 1 until the group ends at "Unequip Stop" (row 5). Keys: Unequip Start 3, Unequip Detach 4, Unequip Stop 5. HandToHand has Unequip Start and Stop only (the Detach step falls back to the clip's start: effectively at once).
- So after a fight an NPC puts its weapon away and holds nothing; the next fight's chooser (0x538f00) equips the best weapon again and the draw of 3.1 follows. Movement during sheathing is free (Lower slot).

### 3.4 Out-of-reach order (question 4, high)
In one combat update, in this order (melee weapon mode): (1) sight test, (2) 0x549ce0 swim/fly gate, (3) turn to the target (always), (4) draw check: draws on the first update, afterwards passes, (5) attack attempt only if the draw check passed AND in reach AND the cadence timer allows, (6) approach: run (flags 0x201) when the horizontal gap exceeds fCombatDistance 128, else walk (0x101); nothing when in reach, (7) strafe only if in reach. So the NPC draws at once and runs at the same time; it does not run first and draw on arrival, and it does not wait for the draw before moving. A spell-ready actor spends its first updates unreadying (state 0xd) the same way. Melee never backs away (r38).

## 4. Concrete model (unpatched, exe defaults)
```
-- wear, at the hit frame (a target in reach; the weapon drawn; player not god-mode)
raw   = (min + (max-min)*strength) * (0.5 + Strength*0.01) * (cond/maxcond)      -- stored at +0xd8; miss -> 0
wearW = max(1, trunc(fWeaponDamageMult(0.1) * raw))                                -- hit, miss and blocked alike; bow too; thrown / fists / creatures: none
weapon.cond -= wearW ; if cond <= 0 { cond = 0; unequip; clear drawn; mode -> re-choose }
-- armor, on an unblocked hit that reaches health, NPC/player victims only
if no piece worn: dmg = d
else  AR = sum slotWeight * (rating*skill/30 * cond/max  |  empty: unarmoredSkill^2*0.05*0.1)  + shieldEffect
      x = d/(d+AR); red = x*d; if x < 0.25 { red = 0.25*d }; absorbed = d - red; dmg = max(red, 1)
      slot = roll rand%100 -> {0-29 cuirass, 30-39 shield, 40-49 Lpauldron, 50-59 Rpauldron, 60-69 greaves, 70-79 helmet, 80-89 boots, 90-94 Lgauntlet(else Lbracer), 95-99 Rgauntlet(else Rbracer)}
      if slot filled: piece.cond -= trunc(absorbed); if <= 0 { 0, unequip }
-- block (hit roll succeeded, shield, front arc, block chance roll succeeded): no health damage, no armor routine
shield.cond -= trunc(damageWithKOandCritFactors) ; if <= 0 { 0, unequip }
-- strafing, each AI update, only when in reach (biped creature or NPC)
r = rand%100
if r <= 20: none (an ongoing strafe ends)
elif lastFlags has LEFT: LEFT ; elif lastFlags has RIGHT: RIGHT
elif r >= 97: (r == 99 ? LEFT : RIGHT) with the walk flag
move = 0.75 * walkSpeed * dt along the actor's own right axis (RIGHT +, LEFT -); heading snapped to the target every update; plays WalkLeft/WalkRight (+suffix)
-- draw/sheathe
combat update with sight and a weapon not drawn (NPC): state=draw, Upper plays [weaponGroup Equip Start .. Equip Stop]; drawn flag + hand model at Equip Attach; keeps running; attack allowed once the state returns to 0
fists: group HandToHand, no Attach key, drawn at once
end of combat (non-player): if drawn -> Unequip Start .. Detach (model removed, weapon slot emptied) .. Unequip Stop
```
GMSTs (exe default): fWeaponDamageMult 1109 = 0.1; fCombatArmorMinMult 1114 = 0.25; iBaseArmorSkill 1000 = 30; fLightMaxMod 996 = 0.6; fMedMaxMod 997 = 0.9; fUnarmoredBase1 998 = 0.05; fUnarmoredBase2 999 = 0.1;
fCombatKODamageMult 1031 = 2; fCombatCriticalStrikeMult 1032 = 4; fCombatDistance 1204 = 128; fHandToHandReach 1115... (see r38); fFatigueBlockBase/Mult/WeaponFatigueBlockMult 1014/1015/1016 = 1/1/0.2 (blocker's cost); fCombatDelayNPC/Creature 1214/1213 = 0.1.
Hard-coded (no GMST): the strafe odds (21 / 3 % / 1:2 left:right), the walk x0.75 sideways factor, the armor slot odds, the shield wear = full damage.

## 5. Confidence and what stays open
- High: weapon wear formula and its call site and preconditions; miss = 1; blocked = full; creatures/fists none; armor reduction, floor and absorbed-amount wear; the slot table; shield wear = trunc(damage); broken = unequipped; strafe odds and sides; draw trigger and the "draws while moving" order; sheathe at combat end; the equip/unequip key rows.
- Medium-high: the broken item staying in the inventory; the 0.75 strafe speed; the all-naked "no armor reduction at all".
- Medium: ranged wear; per-frame AI cadence; instant heading snap.
- Low / open: whether the equip clip's playback rate follows the movement rate; the actual Equip duration (NIF data); armor wear flag being the attacker pointer's low byte; a creature holding a weapon entry.
- Differences from r38/r10: weapon wear happens at the hit frame only when a target is in reach and the weapon is drawn (not "after every swing resolution"); shield wear has no 0.1 factor; no worn piece = no armor math; NPCs sheathe at the end of combat.
