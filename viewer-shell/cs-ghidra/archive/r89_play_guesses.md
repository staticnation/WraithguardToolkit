# r89: TODO guesses: the body's floor and edge, passing actors, sight, Dispel, the weapon pick, the map picture and tooltips (game, read 2026-12-29)

H = read in the code or in the file, M = inferred. Read only: nothing in the Ghidra project or in the app was changed, and nothing was run in the game or in Play.

Program: `/CS-Ghidra/Morrowind.Original.exe` (unpatched). App lines are those of the working tree on 2026-12-29 (commit f41fb39 with patches 115 to 117); `.js` files are in `viewer-shell/ui/src`.
Data: `base_anim.nif`, `xbase_anim.nif`, `base_animkna.nif` and `r\guar.nif` from Morrowind.bsa as shipped.

## 1. The body's box (0x52b9d0)

- H. x is across and y along the heading: people are 29.28 across and 28.48 along (half), 133 tall. App matches (`71_wg_walk.js:611`).
- H. **A creature has its own box**, its model's "Bounding Box", x and y apart: the guar's is 49.36 by 119.79. With no such box the bounding radius is used. The box is centered on the actor, whatever
  the model's own center is. App gives every creature the people's box.
- H. The corners are the box turned with the actor's own drawn body, the player's too. M: the reference's scale is in it (it is the world box), the race's is taken out.

## 2. The floor (0x553180, 0x525ee0, 0x552290)

- H. The corners are asked of objects only; **the land is always asked once, under the middle**.
- H. The slope test (46 degrees) is on the normal of whichever ray won, a corner's too. Rising less than 64 on a good slope lifts; rising on a steep one does nothing that frame. Dropping less than 64 keeps
  the actor on the ground whatever the slope; 64 or more starts a fall. The actor is put 2 over the floor.
- H. The edge stop: the drop is measured from that new height (floor + 2) to the middle's floor, against max(64, the larger of the box's x and y sizes). It needs the winning floor to be an object, not land.
- H. **No floor at all under the middle is not an edge stop**: the actor is simply placed. App treats it as one (`71_wg_walk.js:643`).
- H. Exempt: the player; AI state 6; and an active, unfinished package that is Follow, or uses the path planner and is not Wander, unless the actor is both in combat and making an arrest. So an **escort is exempt only
  while it uses the path planner**. A stop gives the actor a collision away from the edge, which its walk then meets like a wall.

## 3. Actors in the way (0x5511d0)

- H. The dot is of the collision's own velocity with the contact normal, both unit. Under -0.7, never for the player, a quarter of (-ny, nx) is added to the normal. The normal is then made level, 0.99 of the way to the
  contact is kept, and all of the rest is slid along it. App matches; M that the collision's velocity is the mover's relative to the other.

## 4. Line of sight (0x53b200, 0x53af90, 0x48e7a0)

- H. **Both faces of a wall block**: the pick's front-only flag is off and nothing turns it on. App matches.
- H. The land is sampled every **128** units from the observer, then at the target, not tested as a surface; a sample with no land ends the land test. App uses 64 (`73_wg_scripts.js:1518`), so it can see a ridge the game misses.
- H. What blocks: statics, activators, doors, containers and lights that cannot be carried. Never people, creatures or anything that can be picked up.
- H. The collision shape is used when the model has one, else the drawn model.

## 5. Dispel and Remove Curse (0x518460, 0x461cc0, 0x461d40, 0x4556c0)

- H. With no duration: the magnitude is added whole in its first frame, and the effect is run once more in the next frame to end it. The add is not repeated but **the roll is**: a duration of 0 rolls in two frames.
- H. With a duration: nothing is added in the first frame (it still rolls if the number is over 0), then each frame adds magnitude x the whole frame's time; the last frame is not cut short.
- H. A magnitude that rolls 0 adds nothing and still rolls.
- H. The remover walks the magic running on the actor only, not its spell list; taking a disease or curse off the spell list restarts the walk as well.

## 6. The weapon pick (0x5375a0, 0x52c770)

- H. The height in the water test is the actor's own (133 for people). ThrowWeapon is asked of the actor's loaded animation, not of a file. App matches.
- H. Of the best weapon's copies the one in the **best condition** is taken; copies at 0 are passed over. A stack with no copy data is taken as it is.
- H. A weapon whose damage is 0 is never picked.
- H. The equip step puts on the one item and chooses no shield (0x4958b0). **A two-hander, bow or crossbow takes off a carried light only: a worn shield stays on.** The other way round, a shield or a light
  takes off a two-hander, bow or crossbow, and a shield and a light take each other off. Code Patch fix 142 (0x496105) is what makes a two-hander take the shield off too. App always takes it off
  (`95_wg_play_menus.js:289`). The inventory's own path (0x5ce130) goes through the same function; it was only searched for shield tests, not read whole.

## 7. The map picture (0x420fb0)

- H. The test is the record's type alone: activators, containers and statics stay, everything else is hidden. So **every light is hidden**, carriable or not. App matches (`95_wg_play_map.js:98`).

## 8. Item tooltips (0x590d90)

- H. The rows, in order, after the name:
  - Weapon: sType with the skill's name, and for melee ", " with one or two hands; then sAttack alone (bow, crossbow, thrown) or chop, slash and thrust; sCondition (not for thrown weapons or ammunition).
  - Armor: sArmorRating, sCondition, then the weight row with its class in brackets: "Weight: 30.0 (Heavy)".
  - Lockpick, probe, repair hammer: sUses, then sQuality. Apparatus: sQuality.
  - All: sWeight only when over 0 (a potion always), sValue only when both value and weight are over 0. So **gold has neither row**. A light has no row for its duration.
  - Potions' and ingredients' effects come after these. Then the enchantment: how it is cast, its effects, and a bar of charges (not for cast once or constant).
- H. A filled soul gem has the soul's name in brackets **in its name**, no row of its own, and its value is multiplied by the soul's.
- H. Gold: a pile of gold_005, 010, 025 or 100 with no data of its own shows 5, 10, 25 or 100. With data and a count of 2 or more it shows **the count, not multiplied**. A single gold_001 shows no number.
- H. Taking a stack is a theft of **one item's value**, whatever the count, and gold is never marked as stolen (0x52c010). The count a gold pile gives is the one its tooltip shows. App's theft value matches.
- H. The world's item uses the reference's own condition, uses, charge and soul when it has them.
- H. Lock: the row shows when the level is not 0, locked or not, then sTrapped whenever there is a trap; for a door both come after sTo and the place. App matches (`95_wg_play.js:323`).

## 9. The breath over a door or a save

- H. The breath is the actor's own number and is saved (ACDT) and brought back. Going into or out of the water sets it full; so does making the actor's animation anew when not swimming. No door test was seen.

## Not settled

- The wall sweep in `movementPhysics` and what "no progress" is.
- The patched Dispel (fix 21).

## Proposed names (`names.tsv` unchanged)

None; the names used are the project's.

## Recommended changes, ranked

1. H. Creatures' own boxes for the floor's corners and the edge stop (`71_wg_walk.js:611`): half of the model's "Bounding Box" in x and y, else its radius.
2. H. No floor under the middle is no edge stop (`71_wg_walk.js:643`); measure the drop from the floor + 2, against the larger side of the box, and only when an object holds the actor. An escort is exempt only on a path.
3. H. Tooltip rows (`95_wg_play_menus.js:553-580`): the weapon's type row first; the armor class inside the weight row; quality for tools and apparatus after uses; no weight row at 0, no value row without weight; the
   soul in the gem's name, and the value times the soul.
4. H. Gold in the world (`95_wg_play_menus.js:929-933`): no "(1)" for a single coin; no weight and value rows; a counted pile shows its count.
5. H. A weapon's best copy is used, a broken copy passed over: conditions kept per copy, not per id (`92_wg_combat.js:804-806`).
6. H. The land is asked once under the middle, not at the corners (`71_wg_walk.js` `bodyFloor`).
7. H. A worn shield stays on under a two-hander, bow or crossbow unless fix 142 is on (`95_wg_play_menus.js:289`); it only takes off a light.
8. H. The sight's land step is 128 (`73_wg_scripts.js:1518`). Low.
9. H. A Dispel or Remove Curse with no duration rolls again in the next frame (`93_wg_magic.js:192`). Low.

No change needed: people's box, passing actors, two-sided walls, the map's lights, the water and ThrowWeapon tests, the lock row. Their TODO guesses can go.
