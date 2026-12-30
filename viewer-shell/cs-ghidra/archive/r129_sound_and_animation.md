# r129: the sounds the game's own code plays, against Play

Game addresses are in the unpatched Morrowind.Original.exe. H = read in the code, M = inferred. Nothing was run. App lines are in `viewer-shell/ui/src/`. The animation rows are left for the next round.

## 1. Taking, wearing and putting down an item is silent in Play (0x411050)

- H. One routine plays an item's own sound, `Item <kind> Up` or `Item <kind> Down`. Where it is called:

| When | Sound | Call |
|---|---|---|
| the player takes a thing in the world | Up | 0x4ea632 |
| a thing is dropped into the world | Down, at the one who drops it | 0x49b2c3 |
| the inventory: a stack onto the cursor / back | Up / Down | 0x5cb61d, 0x5cb703 |
| something is worn, wielded or readied by a click | Up | 0x5ce498 to 0x5d0282 |
| a worn item taken off the figure | Up | 0x5cb94a |
| a container or corpse: a stack out / in | Up / Down | 0x5b4ef4, 0x5b5f48 |
| Take All | Up once, for the first item only | 0x5b7131 |
| barter: a stack chosen | Up | 0x5a4450 |
| a pick list (soul gem, item to enchant, ingredient) | Down | 0x5d3a03, 0x5d3b43, 0x5d3bc8 |

- H. The kinds: `Armor Light`, `Medium`, `Heavy` by weight class; the weapon types of sound.md 5; `Ammo`, `Clothes`, `Ring`, `Book`, `Ingredient`, `Apparatus`, `Repair`, `Probe`, `Lockpick`, `Bodypart`; everything else `Misc`, lights too. A misc item is `Gold` when it is one of the game's gold records or its id begins with `Gold` (upper case G, as written). A potion plays `Item Potion Up` both ways. None has a place in the world, except the drop and the player's readied things. The effects volume; pitch 1.
- Wraithguard: only a weapon or tool drawn and put away in a fight (`92_wg_combat.js:339`, `95_wg_play_fight.js:366`), and `item gold up` in barter (`95_wg_play_services.js:736`). `take`, `equip`, `drop` and the container moves in `95_wg_play_menus.js` (`:121`, `:347`, `:435`, `:1333`) make no sound.
- Recommendation: one function `itemSound(record, down)` in `95_wg_play_menus.js` with the table of kinds, called at those places. `handled` (`92_wg_combat.js:339`) can use it. The masters have all the records.
- Corrects r63 §7: the figure's click plays Up, not Down.

## 2. No water is heard near the shore (0x48a560)

- H. Every frame, in a cell with water, one loop (`Water Layer` in the retail ini) plays flat, without a place, at a volume worked out from the player:
  - Outdoors, and in a room that behaves as outdoors: a grid of NearWaterPoints x NearWaterPoints, from -NearWaterRadius to +NearWaterRadius round the player, asks the land's height. `share = 2 x (points whose land is under the water) / points²`. Then x (T - d) / T with d the height between the player and the water and T NearWaterOutdoorTolerance; 0 when d is T or more.
  - Indoors: (T - d) / T with NearWaterIndoorTolerance, nothing else.
  - With the eye under water: NearWaterUnderwaterVolume, at the speed NearWaterUnderwaterFreq.
  - At most 1, times the effects and the master volume and the record's own.
- H. It starts when the volume is over 0 and stops at 0, or in a cell without water.
- The retail ini (`[Water]`): radius 1000, points 8, tolerances 512 inside and 1024 outside, under water 0.9 and 0.3. The exe's own defaults are other numbers (sky file).
- H. The rain, ambient and thunder loops of the weather take the same NearWaterUnderwaterFreq while the eye is under water, and 1 again above (0x44a840, 0x44c360).
- Wraithguard: `63_wg_sound.js` has the lights' loops, the regions, the weather and the music; nothing of this.
- Recommendation: add it to `worldSound`, ten times a second, with `R.groundZ` for the 64 points and `loopGains`' way of fading. The Code Patch's fix 183 changes the formula (sound.md 10) and can wait.

## 3. No music when the player dies (0x56a120)

- H. The death of the player starts `Music/Special/MW_Death.mp3` with the one second fade, before the question for the last save. Play's `died` (`95_wg_play_fight.js:1166`) does not. The level-up music is there (`95_wg_play_rest.js:346`), the title music too.
- M. After such music a state byte is 2 (H); that battle or explore music then waits for its end is inferred.
- Recommendation: `S.music('Special/MW_Death.mp3')` in `died`, once (the load list's Cancel calls it again).

## What agrees

H: the rain and ambient loops' shares (`25_sky.js` `loopGains`), the default sound generators (0x4c7e60; `world.rs` `creature_sound_gens`), StreamMusic without a fade (0x45c930), GetSoundPlaying's two lists (0x48bbd0), the weapon types' sounds.

## Ranked

1. **H** `95_wg_play_menus.js:121`, `:347`, `:435`, `:1333` taking, wearing, dropping and moving an item is silent.
2. **H** `63_wg_sound.js:425` no near-water loop at the coast, in wet caves or under water.
3. **H** `95_wg_play_fight.js:1166` no death music.
4. **H**, low: `63_wg_sound.js` rain, ambient and thunder keep their pitch under water.
