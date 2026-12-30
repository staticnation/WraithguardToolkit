# r128: spells landing, Bound items, Command and Soultrap against Play

Game addresses are in the unpatched Morrowind.Original.exe. H = read in the code, M = inferred. Nothing was run. App lines are in `viewer-shell/ui/src/`.

## 1. A foe's bolt flies past those it is not fighting (0x574c20)

- H. When the caster is an NPC or a creature, its bolt only goes off on an actor in the caster's enemy list, or on the one a script's Cast named. At any other actor the contact handler returns at once: no impact, and the bolt is not marked as spent, so it flies on (M: that the flight itself is not held up; the handler does nothing to it).
- H. The player's bolt, and one with no actor as caster, goes off on anyone. The caster itself is always passed.
- This differs from arrows, which vanish at a bystander (r39_ranged §3).
- Wraithguard: `boltsFrame` (`73_wg_scripts.js:3979`) ends every bolt at the first living actor. So a mage's fireball hits its own friend standing in between. The area still reaches everyone near the impact, in both.
- Recommendation: for a caster that is an actor and not the player, skip a candidate that is neither in its `enemies` nor the script's named target.

## 2. Bound weapons and armor (0x465b70, 0x4657b0, 0x465de0, 0x4658f0, 0x465f80)

- H. Start. The bound item is put on by the ordinary equip (0x4958b0), so everything that the slot rules take off comes off: a Bound Longbow, Spear or Battle Axe takes the shield and the torch off, a Bound Shield takes a two-handed weapon and the torch off, a bound weapon a lockpick or probe. Each is remembered.
- H. A Bound weapon on the player also puts the weapon in the hand: the weapon stance is asked for and the casting stance dropped (0x56a100).
- H. End. The old weapon goes back only when nothing is held, or the bound one still was; the shield and the torch only when that place is free; an old piece of armor always, in place of whatever is there. Nothing goes back on a dead or knocked down actor. After the old weapon is back the player is in the weapon stance again.
- Wraithguard, the player: `wearBound` (`92_wg_combat.js:1218`) takes off a weapon for a weapon and the same armor slot for armor, nothing else. So a Bound Longbow is held with the shield on. `endBound` (`:1242`) puts everything back without looking: a sword put on while the Bound Dagger ran leaves two weapons in the equipped set. No stance is set.
- Recommendation: use the menu's own `displaced` rule (`95_wg_play_menus.js:334`) for what comes off, keep the ids, and at the end apply the three tests above. Set the weapon stance at the start, and at the end when a weapon went back.

## 3. Command (0x4651c0, 0x464fb0, 0x4650d0)

- H. A Command that takes clears the target's combat flag, whoever it was fighting, and takes it out of its group. Play ends the fight only when it was with the caster (`93_wg_magic.js:228`).
- H. The package that was running is marked finished, not kept. At the end the follow package is removed, the actor leaves its group again, and only if it had been following somebody before does it get a new Follow, on that one, with no time limit. What an actor with a Wander does next was not read (M: the planner goes on with its list).
- H. A Command too weak for the target's level goes to its ending state after its strength was counted. The next frame therefore runs the same end: the target's current package is removed and it leaves its group, though it was never commanded. Play does nothing then (`:224`).
- Recommendation: stop the fight when a Command takes. The game does not empty the enemy list there; Play picks its next target from `enemies`, so it has to. The rest is low.

## 4. The saving throw of a caster short of magicka (0x517e40, 0x4aa950)

- H. The target's saving throw is divided by the caster's cast chance, asked with "has it enough magicka". The magicka has been paid by then. A caster with less left than the spell's cost has the chance 0, and with 0 the division is skipped: the save stays whole. At a chance of 100 it would be halved.
- This is a chance only for Paralyze and Silence; for the others it moves the result by less than a point.
- Wraithguard: `resistRoll` (`92_wg_combat.js:1678`) asks `castChance`, which does not look at the magicka. With a sure spell (chance 100) its last Paralyze is saved against half as often as in the game; with a chance of 50 there is no difference.
- H, low. A dead caster still counts with its own chance; Play takes 100. A power used today counts 0; Play takes 100.
- Recommendation: `cc=0` when `A.mp < sp.cost` for a spell.

## 5. Small ones

- H. Soultrap ends at once and silently when the caster carries no soul gem as it lands. Play never looks (`93_wg_magic.js` `land`), so a gem picked up before the kill is filled, and the "Invalid target" line shows without a gem.
- H. A bolt that meets the land or the water stops at its first Target effect without an area: the later effects do not go off, even with an area. (The land's contact names no object, 0x560150.) At an object it goes on to the next effect. Play lets every area go off (`92_wg_combat.js` `area`). No spell or enchantment of the three masters mixes the two, so only spells made by the player meet this.
- H. Calm stops the fight even in the frame in which it is wholly resisted. Play returns before that. It takes a resistance of 100.

## What agrees

H: Charm's cap, Paralyze, Frenzy, Rally, Demoralize, Turn Undead, Blind with the player's turned sign, Mark with teleporting off, the cures, Dispel's shared number, the beast race's Bound Helm and Boots, Absorption's pay, the fourth hit on a friend, no fight after a reflected spell.

## Ranked

1. **H** `73_wg_scripts.js:3979` an NPC's or creature's bolt hits bystanders and friends; in the game it flies past them.
2. **H** `92_wg_combat.js:1218`, `:1242` Bound items: shield, torch and two-handed weapon are not taken off, the end can leave two weapons on, no weapon stance.
3. **H** `92_wg_combat.js:1678` the save against a caster now short of magicka is divided by its chance; it should be whole.
4. **H** `93_wg_magic.js:228` a Command does not end a fight with anyone but the caster.
5. **H**, low: Soultrap without a gem, a mixed spell at the land, Calm when resisted, a too weak Command.
