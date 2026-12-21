# r48: which Strength a blow reads, and the hit roll's reads (unpatched Morrowind.Original.exe, 2026-12-21)

Read only in Ghidra (`/MW/Morrowind.Original.exe`, MWSE's IDA names; no write call). Facts only, my own words.
Confidence: **H** read directly, **M** one link inferred. Names: 0x556660 `MACT::calcWeaponDamage`, 0x555290
`game_combatHitRoll`, 0x556810 `MACT::attackCheckMeleeHit`.

## 1. The blow's Strength is the current one (H)
`calcWeaponDamage` rolls the swing first: damage = (most - least) x swing + least (the ammo's chop range added to a bow's or
crossbow's when its ammo type matches, most raised to least if lower), with no weapon in hand just that. Then, only with a
weapon: damage x (0.5 + 0.01 x **`strength.getCurrent()`**), then, when the item has item data, x condition / the weapon's
condition maximum. So a Fortify or Drain Strength (ability, worn constant enchantment, spell) changes the blow, and a fist
(no weapon) takes no Strength factor, as `damage` already had. The same function serves the bow shot.
`attackCheckMeleeHit` runs the hit roll first; a miss zeroes the damage and the swing, a hit calls `calcWeaponDamage`, then
the block check (so the block sees the damage it will cut).
Preview: `WgCombat.strengthNow` (sheet Strength + `move.strengthMod`, floored at 0) in the melee blow, the bow shot and the
Code Patch fix 40's fist (H: the patched exe `/CS-Ghidra/Morrowind.exe`, cave 0x736ce0, multiplies by the raw current Strength float at +0x25c, then by 0.25 and 0.1 (0x746bb0, 0x7475f4), then rounds; so the factor is Strength/40, exactly 1.0 at 40; the cave does not floor a negative Strength at 0 as the getCurrent call does, the Preview's floor at 0 only differs there).

## 2. The hit roll's reads (H; r10.md 3 stands, with two corrections)
`game_combatHitRoll`: attacker side = effect slot 0 (Attack Bonus) + fatigue term x (0.1 Luck + 0.2 Agility + the weapon's
current skill, or Marksman skill 0x17 for a projectile), less slot 0x15 (21, Blind). Target side, only when the target's
fatigue is **0 or more** (otherwise all three terms below are 0): if it is not knocked down or out, its Paralysis slot (0x16)
is under 1 and its flag bit 27 (the "unaware" bit the weapon hit sets when the target did not detect the attacker) is clear:
min(100, Sanctuary slot 1) + fatigue term x (0.2 Agility + 0.1 Luck). Then, still only with fatigue 0 or more: + min(100,
fCombatInvisoMult x Chameleon slot 0xb) + min(100, fCombatInvisoMult x Invisibility slot 0x17). Chance = round(attacker side
- target side); a hit needs chance above 0 and above rand%100.
Corrections for the Preview: (1) the Chameleon and Invisibility terms vanish with the evasion when the target's fatigue is
under 0 (the Preview had added them regardless); (2) the slots are the actor's own effect array, and the running Sanctuary,
Chameleon, Invisibility and Paralysis counters 93_wg_magic.js keeps ARE those slots (+0x2f4, +0x31c, +0x34c, +0x348 =
+0x2f0 + 4 x slot, r45_magic.md 2): `WgCombat.resist` now adds them (slots 1, 11, 22, 23, and Water Walking 14, Swift Swim
15, Jump 16, Levitate 17, Silence 20), less what a worn constant enchantment already put in both the counter and its slot
share. Not modeled: flag bit 27 (the unaware-target hit: it also gives the critical strike, r39.md 1).
