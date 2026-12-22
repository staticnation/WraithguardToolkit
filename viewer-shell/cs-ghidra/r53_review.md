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

## The unconfirmed list, settled (2026-12-22)

| Item | Found | Change |
|---|---|---|
| Slow Fall and air control | The first note was partly wrong. The game does steer in the air: `movementPhysics` 0x53e270 adds the held keys' move, scaled by min(1, fJumpMoveBase + fJumpMoveMult x Acrobatics / 100), to the kept momentum, and the input handler 0x568910 sets the direction bits airborne too. The keys cannot brake or turn the momentum itself. Slow Fall (0x45f840) scales the momentum only. | `06_gl.js` `_walkStep` keeps momentum and adds the scaled move |
| Walk slow-down | It slows the movement too: `movementPhysics` multiplies the speed by the scale (controller +0x34). | `73_wg_scripts.js` `go` |
| `Choice` conditions | Compared by the condition's operator (`DialogueInfo::filter` 0x4b0190, case 0x32). | `dialogue_graph.rs` |
| Several `Choice` commands | They append (0x5bff00, 0x5c00d0). | `95_wg_play_talk.js` |
| `ModDisposition` before the record is read | The Preview's own gap, no game rule involved. | the change waits for the record's byte; a conversation reads it first |
| Hit voice and odds | r52_dialogue 4: a damaging blow or fatigue damage. | fatigue blows ask too; the GMSTs are read by one voice query |
| Start from a save | Current and maximum health, magicka and fatigue are in the player's REFR ACDT; level, race, class and sex in the NPC_ record "player". | read and applied |
| Jail and level progress | A Security or Sneak point of a major or minor skill adds 1 to the level progress and 1 to the attribute count, and skills stop at 100 (`crimePrisonTime` 0x56a620, `modSkillCapped` 0x401060). Losses undo nothing. | `jailGains` |
| Jail confiscation, leaving Play | Left: Play does not mark stolen goods (in TODO.md), so there is nothing to confiscate. Leaving Play has no counterpart in the game; it ends the session and drops the sentence with it. | none |
| Sneak roll | Boot weight is counted (`stealthTerms`). A script's Set or Mod of a player skill was lost only before the first frame's sheet. | `spawned` makes the sheet at once |
