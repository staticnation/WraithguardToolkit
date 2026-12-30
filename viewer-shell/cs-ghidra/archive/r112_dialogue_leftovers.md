# r112: dialogue: the response filter, result scripts and leftovers (game and CS, read 2026-12-30)

H = read in the code, M = inferred. Read only: nothing in the Ghidra project or in the app was changed, and nothing was run in the game or in Play.

Programs: `/CS-Ghidra/Morrowind.Original.exe` (unpatched), `/CS-Ghidra/TES Construction Set.exe`. Questions: OPEN.md "Dialogue, the journal and books". Counts are from the 571 plugins under 260 MB in `D:\Morrowind\Data Files`, read only
(180375 responses, 89784 with a result), each plugin checked against itself and its own masters.

## 1. The Not conditions ignore their operator and number (filter 0x4b0190, cases at 0x4b0840 to 0x4b0976)

- H. Not ID, Not Faction, Not Class, Not Race and Not Cell fail when the speaker is that (or the player's cell name starts with it), and pass otherwise. Neither the operator nor the number is looked at.
- H, seen: they are nearly always written `= 1`: 8338 of 9298.
- App: `describe_filter` (`dialogue_graph.rs:159-164`) reads `= 1` as "NPC is X"; `speaker_ok` (:1293-1311) then asks for exactly that, and Not Cell (:1281) is compared with the number. **For `= 1` Play and the rehearsal do the reverse of the game**, and the
  condition's words in the Editor are reversed too. `who_can_say` (:1600) is right.

## 2. Not Local compares, reversed (0x4b04c8)

- H. No script or no such local: passes. With one, the comparison is made and must be FALSE: `Not Local x = 0` passes when x is not 0. The kind letter in the condition, not the variable's, picks the short, long or float array.
- App: any speaker with the local fails (:1272-1276).

## 3. Service Refusal with disposition 0 (0x4b1624)

- H. The reversed test is made only when the response's disposition is not 0. With 0 there is no test. **Corrects dialogue_and_journal.md 6.3.**
- H, seen: 4387 of 4410 Service Refusal responses have 0.
- App: `Disposition::Reversed` skips 0 too (:1170), so nearly every refusal is skipped and the service opens (`95_wg_play_services.js:916` `refused`).

## 4. "FFFF" as the speaker's faction (0x4af490, 0x4b0190)

- H. FFFF means no faction: only a speaker without one passes. Seen in Morrowind.esm (52 responses in 2 plugins).
- App: compared as a faction's name in `quick` (:1343), `speaker_ok` (:1140) and `who_can_say` (:1635), so nobody can say them.

## 5. A condition that names something missing is dropped (loader 0x4af490, addFilter 0x4aed30)

- H. The names are looked up as the response loads. A speaker, race, class, faction, PC faction or cell that is not found is logged, and the response is kept **without that condition**: open to everybody it otherwise fits.
- H. The same for the six conditions: a missing global, journal, object, faction, class, race or cell, or a Local or Not Local name no script declares, clears the slot, which then passes.
- H. A cell must be a cell's whole name, though the test is by its beginning: a prefix that is no cell's name is dropped. An unnamed exterior's id is its region's name, or with no region a setting's text (0x4e2590; "Wilderness", M which setting).
- H, seen: a speaker in 95 responses of 6 plugins, a class in 532 of 3, a race in 282 of 2; a global in 12 plugins, a quest in 7.
- App: such a response is said by nobody (:1141). Verify reports the id as missing (`verify.rs:328`) but not what the game does. Play sends no cell name in an unnamed exterior (M: `95_wg_play_talk.js:159` takes the cell's own name), so a response for "Ashlands Region" is never said.

## 6. A mistake in a result (0x4f7350, 0x50e5a0, 0x4f73e0, 0x4fcd10; CS 0x559e70)

- H. A line whose first word is no function: compiling ends there, **the lines before it run, it and the rest do not**. On the first line, nothing runs.
- H. A line with a known function and a bad argument (an item, topic, sound or spell that does not exist), or an unknown word inside an `if` or `while`: the whole result is refused, **not one line runs**, not even those before it.
- H. Both show an error. No function is refused for being in a result.
- H, seen: 10 results in 7 plugins have a line that starts with no function; 5 lose later lines: Uvirith's Legacy 3.53 a StartScript, twice (`Uvi_AshF_flw to 0`), LGNPC_PaxRedoran everything after `CLEAN?`.
- App: `check_result` (`mwscript/mod.rs:142`) reports the error, not the consequence. The Runner (`95_wg_play_talk.js:468`) runs what comes before a bad line, and the lines after an unknown word are not cut (M).

## 7. PC Clothing Modifier (0x4b105a) and conditions Play does not answer

- H. The sum of the record values (+0xa0 is getValue in both) of the armor and clothing the player wears. Settles the open row.
- H. Play sends no value for it, so it is 0 (`stateFor`, `95_wg_play_talk.js:119-150`; `dialogue_game.rs:120`). The same for Reputation, PC Reputation, PC common and blight disease, Alarmed, Corprus, Vampire, Creature Target, Friend Hit, Should Attack and Werewolf.
  Bethesda's files have 206 clothing conditions, 205 vampire, 116 target, 107 disease.

## 8. An id shared with a spell or enchantment (CS 0x503e70, game 0x4bd670)

- H. The CS's id table holds every placeable and carried object, and ENCH and SPEL. Enchantments get the Matching IDs question.
- H. A spell loaded onto an id that another kind has is not asked about: it is copied into that object as if it were a spell, in both programs. M: broken data or a crash.
- None in the plugins read. App: `object_tags` (`verify.rs:166`) has neither.

## 9. Rows settled by reading

- H. Deleted responses: a later version is copied in and the copy only ever sets the mark (0x4aff10). A deletion stays.
- H. The dialogue list is in load order: each new topic goes at the end (0x4bd670, 0x4a42d0), after the fixed Voice, Greeting and Persuasion topics, which are made first (0x4b2aa0).
- H. A link is live only with a passing response, disposition not tested, and, when the text is shown for the player, a known topic (0x40b500).
- H. The Global condition cuts a short to 16 bits and a long to a whole number (0x4b0623): Play's guess (TODO.md, r107's changes) is right.
- H. The voice table: 0x793328 + 4 x kind, so 0x79332c holds kind 1. r8 and r9 were both right.
- H. An MP3 voice is always played and measured as one channel, 0x900 bytes a frame (0x401db0): sound and lips stay together, stereo or not. The decoder was not read.
- H. A new response in the CS starts with rank, sex and PC rank at -1 (0x4ee370).

## Not settled

Which setting names a cell with neither name nor region. What a spell copied into another object does.

## Proposed names (`names.tsv` unchanged)

None.

## Recommended changes, ranked

1. H. `dialogue_graph.rs` :159-164, :1281, :1293-1311, `dialogue_game.rs:111`: the five Not conditions fail on a match and pass otherwise, whatever the operator and number; the words always "NPC is not ...".
2. H. `dialogue_graph.rs:1170`: no reversed test when the response's disposition is 0.
3. H. `dialogue_graph.rs` :1140, :1343, :1635: FFFF passes only a speaker with no faction.
4. H. `95_wg_play_talk.js` `stateFor`: send the missing values, first clothing, vampire, target, disease and the reputations.
5. H. `dialogue_graph.rs:1272`: Not Local is the comparison reversed.
6. H. `mwscript/mod.rs:142` `check_result`: say which of the two happens (the rest is lost, or nothing runs). `runResult` (`95_wg_play_talk.js:468`): cut or refuse alike.
7. H. `verify.rs:328`: for a response, say that the game drops the condition and who can then say it; `speaker_ok`: drop it in Play. Needs the lookup of the ids.
8. M. `95_wg_play_talk.js:159` `cellName`: the region's name in an unnamed exterior.
9. H. `verify.rs:166`: ENCH and SPEL for the Matching IDs warning only (`object_tags` is also used for what can be placed).
