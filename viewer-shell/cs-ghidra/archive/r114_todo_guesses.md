# r114: remaining TODO.md guesses, part 1 (game, read 2026-12-30)

H = read in the code, M = inferred. Read only: nothing in the Ghidra project or in the app was changed, and nothing was run in the game or in Play.

Program: `/CS-Ghidra/Morrowind.Original.exe` (unpatched). App lines are under `viewer-shell/`. TODO.md itself was not edited; §8 lists what can go from it.

## 1. Every crime carries a faction, so theft, pickpocketing and trespass expel too

- H. The witness code (0x530fb0) tests no crime type: the first witness with Alarm 100 expels the player from the event's faction when joined and not expelled.
- H. Who the faction is:
  - Pickpocket (0x5b7330, as the window closes): the victim NPC's own.
  - Theft from the world (0x52c010) and from a container (0x5b7c50): the owner's: the faction itself when a faction owns it, the owning NPC's faction when an NPC does; from a person's body or pockets, that person's.
  - Trespass (0x4e9610 on a thing, 0x45fb40 by an Open spell, 0x568910 from the player's input): the same rule on the owner of the lock or bed.
- App: only Attack and Killing carry one (`73_wg_scripts.js:2120`). `theft` (`95_wg_play_menus.js:1238`) and the trespass calls (`95_wg_play_fight.js:1037, :1056`, `95_wg_play_rest.js:112`) do not pass the owner. **Stealing from your own guild never expels you in Play.**
- H. `setExpelled` 0x4ad2e0 itself shows sExpelledMessage with the faction, so a crime shows it as PCExpell does. App matches.

## 2. Music volume is a decibel scale of its own (0x403a10, 0x403650)

- H. With v from 0 to 1: dB = -40 x (1 - v); under 0.001 it is silent. The fade before the next track moves v down the same line, so it is even in dB.
- So 0.5 is a gain of 0.10 (app 0.50), 0.75 is 0.32.
- App: a plain gain (`63_wg_sound.js:248, :264`), and a straight fade (`:603`).
- H. Only `*.mp3` files are listed (0x410ea0). App also takes WAV, OGG and FLAC (`soundlist.rs:134`), as OpenMW does.

## 3. AI turns past the AI distance (0x571190)

- H. Those that go by turns: past the distance with a Wander package, or none, and not in combat or an arrest. Each frame at most half of them, rounded up, go; the pick is those that did NOT run last frame, in list order; one that ran last frame waits. The rest keep their time.
- App: `byTurns` has the same exemptions; every other one swapping gives the same steady result (`73_wg_scripts.js:1706-1716`). Matches.
- Not answered: whether the stored distance is 3D (its writer was not read).

## 4. Preferences sliders

- H. Menu Transparency (0x602030): alpha = slider / 100. It is set on the menu root and on the help layer's root and all below them that use the background color, so the tooltip gets it. App matches.
- H. Help Delay (0x595f30): slider x 0.02 seconds, so 0 to 2. App matches. What resets the wait is still unread: that function is only the slider's.

## 5. NPCs at load doors and other locks (0x4e9610, door branch)

- H. The order for anyone who activates a door: with the door's key in their own inventory a locked door is unlocked for good; still locked: the `LockedDoor` sound at the door, and nothing more. Then a trap goes off on whoever activated it and the door does not open that time; the key disarms it instead. Only then does an NPC pass.
- App: `npcThroughDoor` (`95_wg_play.js`) stops at a lock with no key test and no sound, and walks through a trap.

## 6. Companion Share, disposition, the actor in combat

- H. No `minimumProfit` float in the script: no warning and nothing written (0x5b7330). App matches (`95_wg_play_menus.js:1486`).
- H. A joined faction missing from the speaker's faction's list is skipped; with none in the list the reaction is 0; an expelled one is skipped (0x4ad5e0). App matches (`dialogue_game.rs:151`).
- H, confirmed: `getActionWeightFight` 0x530a20 has no flee test, no sight test and no sneak test (r90 §3). App still vetoes by fleeing (`77_wg_ai.js` `fightFor`, used by `95_wg_play_items.js:123`).

## 7. Weather loops under water (0x44efb0)

- H. For the blight's ambient loop: with the eye under water it plays at NearWaterUnderwaterFreq (its pitch), beside the 0.7 of the listed sounds (r113 §5). The other weathers' loops were not checked (M: the same).
- H. The blight draw is floor(count x rand / 32767), so the top roll of rand gives none at all. App: `blightStep` never misses; no visible difference.

## 8. TODO.md entries that this and earlier rounds answer

- "Expelled for a crime": first two (§1). "Companion Share": the guess (§6). "Play's faction conditions": the missing entry (§6). "Options sliders": transparency, tooltip and turns (§3, §4).
- "Music": the pick is rand % count with no exclusion (r69 §6, r95 §2). "Armor hit volume": both (r113 §3). "r107's changes": the Global filter cuts a short to 16 bits and a long to a whole number (r112).
- "Blight storm disease": the add refuses a spell already there and starts nothing (r105 §1); AddSpell of one already carried does nothing (r105 §1).
- "Items and pickpocketing": the refusal (§6). "r77's changes": the door (§5).

## Ranked code changes

1. **H** `ui/src/73_wg_scripts.js:2116-2120` `commitCrime`, with the owner passed from `95_wg_play_menus.js:1222, :1238, :1490`, `95_wg_play_items.js:166, :194`, `95_wg_play_fight.js:1037, :1056`, `95_wg_play_rest.js:112`: give Pickpocket, Theft and Trespass their faction.
2. **H** `ui/src/63_wg_sound.js:248, :264, :603`: music gain = 10^(-2 x (1 - v)), silent under 0.001; fade v, not the gain.
3. **H** `ui/src/95_wg_play_items.js:123` `wouldAttack`: score without the flee veto.
4. **H** `ui/src/95_wg_play.js` `npcThroughDoor`: the NPC's own key, the `LockedDoor` sound, and the trap first.
5. **M** `ui/src/63_wg_sound.js:547`: weather loops at NearWaterUnderwaterFreq under water.
