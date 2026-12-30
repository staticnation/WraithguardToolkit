# r127: shots, fleeing and the choice of a target against Play

Game addresses are in the unpatched Morrowind.Original.exe. H = read in the code, M = inferred. Nothing was run. App lines are in `viewer-shell/ui/src/`.

## 1. Arrows pass through walls in Play

- H. In the game every contact ends a shot: an actor (0x573860), an object (0x573820), the land (0x5737f0), the water (0x573790). At an object, the land or the water its cast-on-strike enchantment goes off (0x573670). The one exception is an object with an AvoidNode collision, which it flies through.
- Wraithguard: `arrowsFrame` (`92_wg_combat.js:1372`) tests the water, `groundZ` and the actors, nothing else. `groundZ` is the land's height. So an arrow flies through walls, doors and rocks, and in an interior through the floor too, until it meets an actor or has flown 32768 units. An archer can hit through a wall once it has begun to draw.
- The spell bolts already have the answer: `wallAhead` (`73_wg_scripts.js:3906`) asks the program for the first solid thing on the way.
- Recommendation: ask the same question for an arrow. Its path bends (22.5 units a second each second, about 11 units in the first second), so ask along the straight line from the launch for one second of flight, then again from where it is. End it there with `shotAt`, as the land does. Outside, keep the land test.

## 2. The choice of a target in a fight (0x549fb0, 0x54a7a0)

- H. Each frame the nearest enemy within 4000 that passes `isTargetAttackable` (0x5588f0) is the target. With none, an actor that the player is fighting takes the player and flees; for anyone else the fight ends.
- Wraithguard: `retarget` (`73_wg_scripts.js:2355`) falls back to the first enemy in the list when none is within 4000 (`:2367`). So two actors that were parted by more than that go on hunting each other over any distance. In the game they stop.
- H. `retarget` runs only when the target is dead, disabled, or there are two enemies or more (`:2450`). With a single enemy the 4000 is never looked at.
- H. The test itself is there (`targetAttackable`, `:2272`) and is not asked here (known, TODO.md 310). What follows from it in the game: an NPC with no path to the player, a walker whose player is swimming, or a fish whose player is on the shore flees instead of standing below. `targetAttackable` also lacks the two swimmer's lines: a creature that only swims needs its target in the water and deep enough to be covered; one that only flies refuses a target near the water's surface or under it.
- Recommendation: in `actorStep`, when the target is over 4000 away or not attackable, choose again; with nothing found use the road that `hiddenPick`'s null already takes (flee when the player hunts it, else `combatEnd`). Ask `canReach` at most a few times a second.

## 3. Fleeing (0x549da0)

- H. It agrees: the random path point, straight away from the foe without one, and standing still once out of the foe's reach (`fleeClear`, `92_wg_combat.js:65`).
- H, low. While it stands there the game does not turn it. Play turns it to face the foe (`73_wg_scripts.js:2502`).

## 4. Small ones

- H. A shot is removed when it is farther from the player than the view distance, and at least 4912 (0x5731c0). Play lets it fly 32768.
- H. The enchantment of the arrow goes off after the blow (0x573860). Play casts it before (`arrowLands`), so an arrow whose spell kills gives no blow.
- H. A biped creature sidesteps (r52_anim §4). Play's `strafe` (`92_wg_combat.js:1131`) says that it cannot know which are, but `biped` has been sent since (`73_wg_scripts.js:1532`).

## What agrees

H: the end of a fight and what it clears (0x558720), StopCombat for both sides (0x5564f0), the side's alert states (0x556e50), the aim and lead (0x572970), the speed (0x5733e0), one arrow used a shot and a thrown weapon gone with the last (0x528200, 0x5590e0), the share of arrows that the victim keeps.

## Ranked

1. **H** `92_wg_combat.js:1372` arrows and thrown weapons pass through walls, objects and interior floors.
2. **H** `73_wg_scripts.js:2367`, `:2450` a fight goes on over any distance; the game ends it past 4000.
3. **H** `73_wg_scripts.js:2272`, `:2355` the attackable test is not asked in a fight: no flight from a player that cannot be reached.
4. **H**, low: `92_wg_combat.js:1131` biped creatures sidestep.
5. **H**, low: section 4's order of the arrow's spell, the shot's range, and `73_wg_scripts.js:2502`.
