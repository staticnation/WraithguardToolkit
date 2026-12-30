# r125: the effect handlers against Play

Game addresses are in the unpatched Morrowind.Original.exe. H = read in the code or the data files, M = inferred. The game and Play were not run. Play's own `effects` was run alone in Node (the setup of `resist.test.js`, one cast of each effect below on an NPC, for 10 seconds and for 0).

## 1. Effects that do nothing in Play

- H (run). `WgCombat.effects` (`92_wg_combat.js:1693`) is where every fight spell, player spell, potion, ingredient, trap and enchantment lands. It has no branch for the effects below, so it passes over them: health, magicka, fatigue, attributes, skills, slots, burden and lists stay as they were.

| Effect | Game (H) | In the three masters: castable spells, potions, ingredients (first effect), enchantments used or on strike |
|---|---|---|
| 74 Restore Attribute | 0x461f40: the attribute up each frame, no higher than its base, then the derived values again | 16, 40, 8, 3 |
| 22 Damage Attribute | 0x460040: the attribute down each frame, not under 0, stays; Resist Magicka | 26, 1, 0, 49 |
| 78 Restore Skill | 0x462250: as 74 on a skill | 8, 0, 0, 0 |
| 26 Damage Skill | 0x460240: as 22 on a skill | 0, 0, 0, 1 |
| 7 Burden | 0x45f490: carried weight up while it lasts; Resist Magicka | 18, 5, 1, 6 |
| 8 Feather | 0x45f5c0: carried weight down while it lasts | 5, 4, 0, 5 |
| 48 Sound | 0x461690: see 2 | 7, 0, 0, 2 |
| 59 Telekinesis | 0x4634d0: the player's reach up by 22 units a point | 1, 2, 0, 3 |
| 41 Light, 43 Night Eye | 0x460ed0, 0x4610f0 | 3, 11, 0, 5 |

- Burden and Feather do land from a script's `Cast` (`castSpell`, `73_wg_scripts.js:3745`) and as constant effects. Damage Attribute and Skill do as part of a disease (`95_wg_play_fight.js` `wearing`). Light and Night Eye are known gaps (TODO.md); the others are not listed there, and its line "Effects not modeled, by value: Cure Corprus" reads as if they worked.
- So a Restore Strength potion is drunk and gone with nothing restored, a Feather potion frees no weight, and a weapon that damages Strength does not.
- Recommendation:
  - 22, 26, 74, 78 as rows of `dots` rolled each frame like 23 and 75, on `S.statsOf(D).attr` or `.skill`. Damage stops at 0 and a value already under 0 stays (r73, r95). Restore stops at the base.
  - 7 and 8 as `once` rows on `D.move.burdenMod`, taken back at the end.
  - 48 as a counter (2). 59 added to the reach (`95_wg_play.js:335`), for the player.

## 2. Sound (0x461690, 0x4aa950)

- H. Sound takes its magnitude, less Resist Magicka, off the slot at +0x33c. The cast chance adds that slot in, before the fatigue term: fatigue term x (0.1 Luck + 2 x skill - cost + slot + 0.2 Willpower). So Sound 40 takes 40 points off at a fatigue term of 1. Spells that always succeed and powers are not touched.
- H. On the player it also plays the `magic sound` for as long as it lasts, louder with the magnitude.
- Wraithguard: `castChance` (`92_wg_combat.js`) has no such term, so a constant Sound does nothing there either. An NPC's choice of spell goes by the same chance.

## 3. Potions are not "in force" for scripts and Detect

- H. In the game every source puts its effects on the actor's list, so `GetEffect` and the map's Detect marks work from a potion as from a spell.
- Wraithguard: a spell fills that list (`castLands`, `inForceAdd` at `92_wg_combat.js:1527`); `drink` (`:1023`) and `eat` (`95_wg_play_items.js:75`) do not. The map reads Detect from it (`95_wg_play_map.js:312`). So the Detect spells show marks and the three Detect potions do not. `GetEffect` (`73_wg_scripts.js:775`) also looks at the effects `effects` keeps, so after a potion it misses only those of section 1 and Detect.

## 4. What agrees

- H. For all 102 effects from 0 to 101 the resistance each handler names is the one `resistSlot` gives. (Disintegrate Weapon and Armor name none.)
- H. Shield, the elemental shields, every Resist and every Weakness add to the same slot with the same sign (`resistOf`).
- H. Water Breathing, Swift Swim, Water Walking, Jump, Levitate, Invisibility, Chameleon, Sanctuary, Paralyze, Silence and Blind count in the same slots (`COUNTER`).
- Not compared here: what those counters then do, and the summons and later effects (102 to 142).

## Ranked

1. **H** `92_wg_combat.js:1693` Restore and Damage Attribute and Skill (74, 22, 78, 26) from spells, potions, ingredients and enchantments do nothing.
2. **H** same place: Burden and Feather (7, 8) do nothing unless a script casts them or they are constant.
3. **H** `92_wg_combat.js:1455` `castChance`: Sound (48) does not lower the cast chance.
4. **H** `92_wg_combat.js:1023`: a Detect potion shows nothing on the map.
5. **H**, low: `95_wg_play.js:335` Telekinesis does not lengthen the reach.
