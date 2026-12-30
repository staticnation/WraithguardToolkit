# r91: PC rank with a speaker of no faction, double faction reactions, PlayGroup asked again, the class and race menus (game, read 2026-12-29)

H = read in the code or in the file, M = inferred. Read only: nothing in the Ghidra project or in the app was changed, and nothing was run in the game or in Play.

Program: `/CS-Ghidra/Morrowind.Original.exe` (unpatched). App lines are those of the working tree on 2026-12-29 (commit f41fb39 with patches 115 to 117).
Data: the INFO, FACT and BODY records of Morrowind.esm, Tribunal.esm and Bloodmoon.esm as shipped, counted with a reader of our own.

## 1. PC rank with no PC faction (0x4b0190)

- H. With no PC faction and a rank byte other than -1, an NPC speaker with **no faction fails the line** (0x4b032d). A creature is not tested and passes. r52_dialogue §1 was right on this point.
- H. The shipped masters have 6 such lines, all in Tribunal's "Hello", all with rank 0: four of Fedris Hler, who has no faction, and two of a ghost that is a creature.
  So by the code **the game never says those four lines** ("The Lady is gone...", "The ashstorms are a nuisance...", "Our city is under attack!...", "Hmm...you again...") and the app does.
  Not tried in the game.

## 2. Two reactions toward one faction (0x4ad5e0, 0x4ad650, 0x4ad6c0, 0x4da330)

- H. The loader (0x4aceb0) adds every entry; it does not merge doubles.
- H. The lowest and highest reaction (disposition, Reaction Low and High) look at every entry. App matches (`dialogue_game.rs:171`).
- H. The disposition of a member of the speaker's own faction takes the **last** entry of that faction for itself. App takes the first (`dialogue_game.rs:184`).
- H. The script function's reaction (0x50b4ab) takes the first entry.
- H. Three factions in Morrowind.esm have doubles: Temple and Clan Berne (the same value twice), and Census and Excise (itself 0, 0, 0, -1, and the Ashlanders -3 and -1). Only the last differs by which is taken.

## 3. PlayGroup and LoopGroup asked again (0x470ae0, 0x470df0)

- H. There is **one waiting group for the whole actor**, not one for each body part, so "the waiting request is dropped" is that one, whatever group it is.
- H. A looping group asked for again before its Loop Stop: the waiting one is dropped and nothing else happens, in every mode. **Past its Loop Stop it is a new request**: flag 0 waits, 1 starts at
  Start, 2 at Loop Start.
- H. A play-once group has no such test: flag 1 **starts it again at every call**, flag 0 makes it wait and play once more. The same holds for kinds 2 to 4, which start again at every call whatever the flag.
- H. Flag 1 (and 2, for a looping group) also drops the waiting one for kinds 0 and 1; kinds 2 to 7 leave it.
- H. Kinds 6 and 7 with flag 3 start at the group's first key and with 4 at its fourth (equip and unequip); 7 also takes 5 to 7 and 6 takes 9 to 11, other starts in the group.

## 4. The create-class window (0x5b8d40, 0x4a7ee0, 0x61dc90, 0x59f730)

- H. The name is the GMST sCustomClassName; the major skills are 0 to 4 and the minor 5 to 9; Strength and Intelligence. App matches.
- H. A skill picked that is in any of the ten slots swaps with it, within a column too; the two attributes swap as well. App matches.
- H. The window works on one class object, made only when there is none, so it keeps its choices. What clears it on a load was not read.

## 5. Heads and hairs a plugin deletes (0x4bd670, 0x60aeb0)

- H. A deleted record is marked, filled from the deleting record and **left in its place in the list**; coming back it is unmarked, in the same place. App's second guess is right.
- H. The race menu does not test the mark. M: a deletion that holds only the name leaves the part with no race, so it is not offered; one that keeps all its fields and only sets the mark still is. No
  shipped master deletes a body part.

## Not settled

- What clears the custom class on a load or with Back.
- Whether the actor's own movement takes over from a script's group (`selectMovementAnimAndUpdate`).

## Proposed names (`names.tsv` unchanged)

None.

## Recommended changes, ranked

1. H. A PC rank with no PC faction fails an NPC with no faction, and passes a creature (`viewer-shell/editcore/src/dialogue_graph.rs:1206`; the test at 1956 has the `loner` case the other way round).
2. H. PlayGroup of a play-once group with flag 1, or of kinds 2 to 4 with any, starts it again although it already plays (`viewer-shell/ui/src/73_wg_scripts.js`, the `playgroup` case, `animPlaying`).
3. H. A looping group asked for again past its last Loop Stop is a new request (`73_wg_scripts.js`, `sameBeforeLoopStop`); dropping what waits drops it for the whole actor. Low.
4. H. A member's disposition takes the last of the faction's entries for itself (`viewer-shell/editcore/src/dialogue_game.rs:184`). Low: only Census and Excise.

No change needed: both reactions, the create-class defaults and swaps, a returning body part's place. Their TODO guesses can go.
