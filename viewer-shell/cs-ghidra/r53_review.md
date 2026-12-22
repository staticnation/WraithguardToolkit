# r53: correctness review of the Play, research and r52 commits (ee1be46..898af5f, 2026-12-21)

The recent commits read against the notes they follow. Fixes came with tests. Where a note looked wrong it was read
again in Ghidra (read only).

## Fixed

| Where | Rule | Note |
|---|---|---|
| `95_wg_play_talk.js` `talkTo`, `setGlobals` | the guard's crime fine globals reach the running game (its pay script took 0 gold) | r52_dialogue 7.1 |
| `95_wg_play_talk.js` `stateFor` | GameHour, Day, Month and Year conditions read the running values, not the records' | r52_dialogue 1 |
| `dialogue_game.rs`, `dialogue_graph.rs`, `stateFor` | a Weather condition takes the sky's weather and fails indoors | r52_dialogue 1.2 |
| `95_wg_play_talk.js` `halt` | a walking key held when a window opens does not stick | |
| `95_wg_play.js` `activate` | nothing is activated behind the dialogue window | r52_dialogue |
| `95_wg_play_talk.js` `talkTo` | the topic list is made again after the greeting's result | r52_dialogue 2 |
| `95_wg_play_talk.js` `serve` | jail counts DaysPassed and restores the player | r52_dialogue (arrest) |
| `95_wg_play_talk.js` `services` | the services keep one order | r52_services |
| `95_wg_play.js` `saveStats`, `spawn`; `71_wg_walk.js` | a start from a save takes all eight attributes and 27 skills, and a new character drops the last one's | |
| `95_wg_play_talk.js` `runResult` | PlayBink in a result plays and the result goes on after it | r50_play_research 1.2 |
| `r52_followups.md` 7 | the note had the head's two angles swapped; the code (`77_wg_ai.js`) was right | Ghidra 0x46f910 |

## Checked, no fault found

- 898af5f: worn enchantments, StopCombat's groups, Invisibility's end, Calm to Turn Undead (the creature type is sent),
  Lock and Open, Remove Curse, weapon rate, the walk animation's scale, SkipAnim, the third-person camera, jump fatigue,
  Slow Fall's fall speed, the moons, thunder, wind and storm defaults, leveled list drops, a dropped mesh's model, the
  RaiseRank note, the video player.
- bbb84ff: the disposition and fine arithmetic, the services mask, the creature rule, the voice pick, the sentence.
- c507119: the save's inventory, equipped items, place and stats.
- af1a5e9, 56f56ff: the sneak roll's arithmetic, `canReach`, the arrest walk, the potion pick.

## Looks off, not confirmed (not changed)

- Slow Fall, horizontal: the game scales the kept velocity each airborne frame and adds no input velocity while falling
  (0x45f840, 0x55e7a0); the Preview still steers toward the input.
- The walk slow-down scales the animation only; whether the game also slows the movement was not read.
- A `Choice` condition is compared for equality only, whatever its operator.
- `ModDisposition` before the record's disposition has been read starts from 50.
- The hit voice line comes only with health damage, and the voice odds GMSTs are known only after the first dialogue ask.
- A start from a save does not take current health and magicka, level, race or sex.
- Several `Choice` commands in one result replace each other here; whether the game appends was not read.
- Jail does not lose progress toward a level or confiscate stolen goods; leaving Play drops a pending sentence.
- The sneak roll in Play counts no boot weight from the inventory, and a script's changes to the player's Sneak do not
  reach it.
