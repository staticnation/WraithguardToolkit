# r115: remaining TODO.md guesses, part 2 (game, read 2026-12-30)

H = read in the code, M = inferred. Read only: nothing in the Ghidra project or in the app was changed, and nothing was run in the game or in Play.

Program: `/CS-Ghidra/Morrowind.Original.exe` (unpatched). App lines are under `viewer-shell/`. Many of TODO.md's guesses were already answered by r85 to r109 and never taken out: §8 has the index. The functions below are the ones no round had read for the question.

## 1. Snowflakes (0x4502a0, 0x4525d0, 0x452300)

- H. A frame lets flakes in when its roll is at or under (wanted - falling) / wanted. How many: (wanted - falling) x dt / Entrance Speed, **rounded up**. App rounds down, at least 1 (`44_wg_precip.js:312`), so it fills more slowly once that passes 1.
- H. Life: 15 x (0.5 + 1.5 x roll), so 7.5 to 30 s, even. App matches. At its end, unless the snow is leaving, the flake gets **15 s more**. App rolls a new life (`:366`).
- H. Leaving: snow is the current weather and the transition is over 0. App matches.
- H. The wrap is round the player. App matches. Below the threshold, and with the eye under water, the snow node is hidden.
- H. The tilt is +atan(wind x 0.02) about X, set on each flake, not on the snow node. The visible way it leans is not answered: the matrix's sign was not read.
- H. The snow's ambient loop also gets NearWaterUnderwaterFreq under water. With the blight's (r114 §7) two weathers are read (M: all of them).

## 2. The jail's chest (0x48ee30, 0x56a620, 0x4dbbc0)

- H. One marker is looked for. With no destination on it the search ends: no chest. App matches.
- H. The chest is the first `stolen_goods` not deleted in the marker's cell; nothing tests for disabled. App matches.
- H. Going to jail, marker and chest are found **before** the player is moved. App looks after the move (`95_wg_play_talk.js:599`), so from the prison: another marker only when two are near.

## 3. Talking and blinking (0x470780)

- H. While speaking the clock is (Talk Stop - Talk Start) x level; Talk Start is not added. App matches (`18_cellpreview.js`, `WgBlink.time`).
- H. When the voice ends the mouth keeps its last pose until the next blink starts. App goes to Blink Start at once.
- H. After a blink the clock goes to Talk Start, not Blink Start. App: Blink Start.

## 4. The joystick (0x406dc0, 0x4061d0)

- H. A hat code is 0x20 + angle / 45 degrees, clockwise from up. A diagonal also holds its two neighbors; a straight push holds only its own code. App matches (`95_wg_play.js` `hatHolds`).
- H. The code's high 16 bits name the hat, so codes from 0x28 up are not a second hat: they hold nothing.
- H. `Use Joystick` is 0 without a line, and then no pad is looked for. App: any pad drives Play.

## 5. Breath, removal, commands

- H. `canBreathe` 0x5299f0: someone **knocked out** with the feet under water drowns, however shallow. App tests only the head (`06_gl.js:8610`). The rule was in `player_and_progress.md`; the app difference was not.
- H. Removing one of a thing (0x4965d0) takes off the first worn entry of that object, whichever copy, then removes the stack's copy 0. With two of one ring worn, the first in the worn list goes.
- H. Guild commands with no faction named (0x5089f3): the script's own faction operand, else the faction of the executing reference's NPC record. No test for the player, so a `player` record with a faction would use it. App: always none (`73_wg_scripts.js:1999`).
- H. `tcl` on again (0x118, 0x570ea0) asks the ground reset of the player and of every active actor, with no test for fliers or swimmers. App matches in who. What the reset does for each was not read.
- H. `tm` (0x11e) hides the cursor and closes the dialogue window for good. The console opens the same way with menus off (0x5b2d90), and opening it clears the "menus off" flag, so everything comes back.

## 6. Hidden werewolf (0x522040)

- H. An Attack or a Killing by the player in werewolf form and not known as one is dropped before any witness reacts, so there is no expulsion. Theft, pickpocketing and trespass have no such test here. App matches.

## 7. Actors sliding past each other (0x5511d0)

- H. The dot is the collision's own velocity with the contact normal, both unit length. Under -0.7, and never for the player, the normal gains a quarter of (-ny, nx). The normal is then laid flat and the rest of the move is put onto the plane through the contact; 0.99 of the way to it is kept. App matches (`77_wg_ai.js:1088`).
- H. A follower that starts the frame already touching also gets a side step (`WalkingVsActorWhileFollowing`), a limited number a frame. App has none (M: that this is why followers stick less in the game).

## 8. TODO.md groups already answered

By the rounds' headings, and by their text for r87 and r95; read the section before taking a group out.

| TODO.md group | Answered in |
|---|---|
| Storm idle, Storm walk, Breath (window, sound) | r87 §4, §5 |
| Would attack, Music, Snow ripples, Drain below 0 | r95 §1 to §4; r114 §2, §6 |
| Crime witnesses, same cell, Detect, GetDetected | r83 §4, r86 §2 to §4, r97 §4, r109 §7 |
| Expelled for a crime | r85 §1, r114 §1, §6 here |
| Floor from the corners, Line of sight, Map picture, Dispel, Weapon choice, Tooltips | r89 §1 to §8 |
| Walls and steps, "no progress", Companion Share | r93 §1 to §4 |
| PC rank, Faction reactions, PlayGroup, Create class, Race menu | r91 §1 to §5, r86 §1, §5 |
| New NPCs, Toggle POV, r104's to r107's changes | r99, r103 §5, their own rounds |

Still unread: 0x4dd80b (r106), 0x4ddde0's changed flag, mobile flag bit 9, the .ess export's field questions.

## Ranked code changes

1. **H** `ui/src/06_gl.js:8610` and `71_wg_walk.js` `breathe`: knocked out with the feet under water drowns.
2. **H** `ui/src/44_wg_precip.js:311-312, :366`: round up, roll at or under, 15 s more.
3. **H** `ui/src/95_wg_play_talk.js:599`: find the chest before the move.
4. **H** `ui/src/18_cellpreview.js` `WgBlink.time`: hold the mouth until the next blink; Talk Start after it.
5. **H** `ui/src/73_wg_scripts.js:1999`: the `player` record's faction.
6. **H** `ui/src/95_wg_play.js` `joyHeld`: honor `Use Joystick` (or keep as a chosen difference).
7. **M** `ui/src/77_wg_ai.js:1088`: a follower's side step (0x5511d0's callee is not read yet).
