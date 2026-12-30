# r126: a blow, step by step, against Play

Game addresses are in the unpatched Morrowind.Original.exe. H = read in the code or the data files, M = inferred. Nothing was run. App lines are in `viewer-shell/ui/src/92_wg_combat.js` unless named.

## 1. Resist Normal Weapons (0x5568f0)

- H. The victim's resistance is skipped when the weapon is enchanted or has its "ignores normal weapon resistance" flag (WPDT flags bit 0). For a shot, both the bow and the ammunition are asked: the resistance counts only when neither is enchanted or flagged.
- H (data). 127 weapons in the three masters have the flag and no enchantment: silver, dwarven, glass, ebony and daedric ones. 75 creatures have an ability with 30 to 100 of the resistance: ghosts, atronachs, scamps, dremora, golden saints and others.
- Wraithguard: the program sends only whether the weapon is enchanted (`commands.rs:4139`), and `damage` (`:205`) asks only that. So a silver or daedric longsword does nothing to an ancestor ghost. `arrowLands` (`:1402`) has no such step: any iron arrow does full damage to it.
- H. When the player strikes a victim at exactly 100 the game says sMagicTargetResistsWeapons. Play says nothing.
- Recommendation: send WPDT's flags; test bit 0 beside `enchant`; the same step in `arrowLands` with the bow and the arrow.

## 2. When the first blow comes (0x54a290)

- H. The delay timer runs in every update in which the actor sees its target, has its weapon out and is not busy swinging, in reach or not. Past its threshold a new one is drawn, but the swing itself waits for the reach. An actor that has run for a second or more is past any threshold (0.1 to 1.0 with the masters' settings), so it swings in the first update that it is in reach.
- Wraithguard: `step` sets the timer to 0 in each step out of reach (`:713`), so an enemy that runs up waits up to a second before its first swing. An enemy that is kept at the edge of its reach hardly swings at all.
- Recommendation: count the timer while drawn and in sight, and drop that reset.

## 3. Knockdown and stagger (0x5581b0, 0x557840, 0x5577f0)

- H. A fist's blow that goes to fatigue never rolls the knockdown. It makes the victim stagger. Only health damage rolls it.
- H. Neither happens while the victim is playing a hit animation already (Hit1 to Hit5, SwimHit1 to 3).
- H. A creature in the middle of its own swing, cast or pick does not stagger. An NPC does.
- H. Health lost to a spell goes the same way (0x519110 to 0x5577f0): the knockdown is rolled on that frame's loss, else it staggers. Sun Damage too.
- Wraithguard: `resolve` (`:522`, `:542`) rolls the knockdown for a fist on fatigue, and staggers only on health lost. It asks neither the running hit animation nor a creature's swing. `statChange` (`:1844`) does neither for a spell.
- Recommendation: roll only when `x.health>0`; stagger on fatigue as well; one helper with the two exceptions, used by `resolve`, `arrowLands` and `statChange`.

## 4. The fatigue of a swing (0x527960, 0x5279e0, 0x54d0d0)

- H. The weapon's part is its weight times the swing's strength, times fWeaponFatigueMult (0.25 in the data). A miss has set the swing to 0 by then (0x556810), so it costs no weapon part. The blocker pays for the attacker's weight times the swing as well, times fWeaponFatigueBlockMult (1.0).
- Wraithguard: `swingCost` (`:235`) and the block (`:507`) take the whole weight. A miss with a 30 weight weapon costs 7.5 too much; blocking a half swing of it costs the blocker 15 too much.

## 5. Who can block (0x5557f0)

- H. The defender must be able to act (not down, not out, fatigue not under 0), not paralyzed, and idle, winding up or standing ready. In its own down swing, its follow-through or a cast it cannot block.
- Wraithguard: the two block rolls (`:375`, `95_wg_play_fight.js:551`) ask only for a shield and the angle. One lying knocked out can block.

## 6. Small ones

- H. The weapon wears by the damage as it was computed at the release, before the critical strike and before the resistance (0x5583f0 reads the stored value). Play's `raw` has both in it (`:500`), so a critical strike wears a weapon four times as much.
- H. A creature that is hit loses at least 1 (0x558660), as an armored NPC does. In Play a fist for 0.4 takes 0.4 (`:224`).
- H. A fist on a downed target trains Hand to Hand only above 1 after the 0.1 share. Play asks before it (`:526`).

## What agrees

H: the choice of the swing (0x5373b0), its strength and release (0x541530), the damage from the weapon, Strength and condition (0x556660), the reach (0x5584c0), the draw (0x54a0b0), what counts as down or out (0x5275d0, 0x5275f0), the floor and the knockout from fatigue (0x527680), and the sidestep's odds (0x549b80).

## Ranked

1. **H** `commands.rs:4139`, `92_wg_combat.js:205`, `:1402` silver, dwarven, glass, ebony and daedric weapons must pass Resist Normal Weapons; arrows must meet it.
2. **H** `92_wg_combat.js:713` the delay runs on out of reach, so the first blow comes at once.
3. **H** `92_wg_combat.js:375`, `95_wg_play_fight.js:551` no block when down, out, paralyzed, or in a swing or cast.
4. **H** `92_wg_combat.js:522` a fist on fatigue staggers and never knocks down.
5. **H** `92_wg_combat.js:1844` health lost to a spell staggers or knocks down.
6. **H** `92_wg_combat.js:235`, `:507` the weapon's weight times the swing; none on a miss.
7. **H**, low: section 6; no stagger during a hit animation or a creature's swing.
