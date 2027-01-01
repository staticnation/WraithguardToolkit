# Dialogue, the journal and books

This file covers dialogue at run time and the dialogue records' rules that shape it: condition codes as the CS stores them, the CS's "Matching IDs" check, the order of responses in a topic, the response filter and every condition function, the disposition formula, greetings and the dialogue window (topic list, clicks, Info Refusal, Service Refusal, result scripts, Choice and Goodbye), hyperlinked words, voice lines and lip sync, the journal and its entries, text macros and book markup. It ends with game facts that the r53 review settled on other subjects. Each fact ends with [status; sources]. Status: settled (read in the program, high confidence), corrected (a later round overturned an earlier claim; the fact given is the current one), open (not settled: medium or low confidence, inferred, or unread). A source like r58_open §7 is section 7 of archive/r58_open.md. Programs: the game means /Morrowind.Original.exe (unpatched) unless /Morrowind.exe (the Code Patch build) is named; the CS is /TES Construction Set.exe. Open questions are gathered in OPEN.md.

## 1. Conditions as stored (SCVR), the CS's view

### 1.1 Slots, types and operators
- An INFO has at most 6 condition slots. The CS saver loops while slot < 6 over 16-byte records; the loader indexes the slot by the SCVR's first character. The game reads slots 0..5 by that same first digit. [settled; q3_q6_dialogue_load §"Condition function names", r14 §5]
- Condition type is SCVR char 1 (a digit, or a letter minus 0x37 when >= 'A'): 1 Function, 2 Global, 3 Local, 4 Journal, 5 Item, 6 Dead, 7 Not ID, 8 Not Faction, 9 Not Class, 10 (A) Not Race, 11 (B) Not Cell, 12 (C) Not Local. [settled; q3_q6_dialogue_load §"Condition function names"]
- Comparison operators (CS strings 0x6a6104-0x6a6118): `=`, `!=`, `>`, `>=`, `<`, `<=`, stored as SCVR chars '0'..'5'; the loader stores char[4]-'0'. [settled; q3_q6_dialogue_load §"Condition function names"]
- CS saver (FUN_004ee6c0): functions are written `%d%d%02d%d` (slot, type, function, comparison). Other types are written as slot, type, a letter, 'X' and the comparison; the letters are J, I, D, X, F, C, R, L, and the global/local letter is stored with the condition. INTV (int) is written for functions and non-'f' variables, FLTV (float) when the variable letter is 'f'. [settled; q3_q6_dialogue_load §"Condition function names"]
- CS loader (FUN_004eeee0, SCVR case): a condition whose referenced object is not found has its type cleared to 0 (None) with a warning; this applies to global, local, journal, item, dead, Not ID, Not Faction and similar. [settled; q3_q6_dialogue_load §"Condition function names"]

### 1.2 Function codes (CS table 0x6a5a38)
- The table holds 74 name pointers (the 75th dword is not a pointer), so codes run 0..73; the index is the two-digit decimal SCVR function code (chars 2-3). The CS loader resets a code that is negative or above 0x49 (73) to 0 (Reaction Low), so only 00-73 survive a CS load. The game's filter also has cases 0..0x49. [settled; q3_q6_dialogue_load §"Condition function names", r9 §2, r14 §2]
- Order: 00 Reaction Low, 01 Reaction High, 02 Rank Requirement, 03 Reputation, 04 Health Percent, 05 PC Reputation, 06 PC Level, 07 PC Health Percent, 08 PC Magicka, 09 PC Fatigue, 10 PC Strength, 11 PC Block, 12 PC Armorer, 13 PC Medium Armor, 14 PC Heavy Armor, 15 PC Blunt Weapon, 16 PC Long Blade, 17 PC Axe, 18 PC Spear, 19 PC Athletics, 20 PC Enchant, 21 Destruction, 22 Alteration, 23 Illusion, 24 Conjuration, 25 Mysticism, 26 Restoration, 27 Alchemy, 28 Unarmored, 29 Security, 30 Sneak, 31 Acrobatics, 32 PC Light Aarmor (the CS spells it "Aarmor"), 33 Short Blade, 34 Marksman, 35 Mercantile, 36 Speechcraft, 37 Hand To Hand, 38 PC Sex, 39 PC Expelled, 40 PC Common Disease, 41 PC Blight Disease, 42 PC Clothing Modifier, 43 PC Crime Level, 44 Same Sex, 45 Same Race, 46 Same Faction, 47 Faction Rank Difference, 48 Detected, 49 Alarmed, 50 Choice, 51 PC Intelligence, 52 Willpower, 53 Agility, 54 Speed, 55 Endurance, 56 Personality, 57 Luck, 58 PC Corprus, 59 Weather, 60 PC Vampire, 61 Level, 62 Attacked, 63 Talked To PC, 64 PC Health, 65 Creature Target, 66 Friend Hit, 67 Fight, 68 Hello, 69 Alarm, 70 Flee, 71 Should Attack, 72 Werewolf, 73 PC Werewolf Kills. [settled; q3_q6_dialogue_load §"Condition function names"]
- App (as of q3_q6): the 13 types and 6 operators and the first 74 functions match the CS. The Function dropdown also offers 13 codes found in files (NotClass, DeadType, NotFaction, ItemType, JournalType, NotCell, NotRace, NotIdType, Global, PcGold, CompareGlobal, CompareLocal, VariableCompare) that the CS resets to 0 on load; the 6-row cap was UI-only. [settled; q3_q6_dialogue_load §"Wraithguard"]

Sources: [q3_q6_dialogue_load](archive/q3_q6_dialogue_load.md), [r9](archive/r9.md), [r14](archive/r14.md)

## 2. "Matching IDs" (CS, load-time cross-type id collision)
- String 0x6bde50, used by FUN_00503e70 at 0x505f69. FUN_00503e70 is the CS's ConstructObject, run for every record loaded from a plugin; it looks up the new record's id, case-insensitive, in the global object table (FUN_0049a390). [settled; q3_q6_dialogue_load §"Matching IDs"]
- If a record with the same id and a different type tag exists (AMMO and WEAP count as the same type), the existing one is not exempt (FUN_00507990) and the "silent" flag at +0xb0c8 is clear, it shows the message naming both ids and types. Same-type duplicates get no warning (a normal override or merge). [settled; q3_q6_dialogue_load §"Matching IDs"]
- It then shows a rename dialog (dialog 0xae, 31-character limit, `DAT_00692c58 = 0x1f`) and loops until the new id is unused. It renames the record being loaded, not the existing one. Cancel reports "You didn't rename the object %s". It is a load-time check, not a rename-time one. [settled; q3_q6_dialogue_load §"Matching IDs"]
- The CS's id table holds every object that can be placed or carried, and ENCH and SPEL (0x503e70). An enchantment gets the question; a spell loaded onto another kind's id does not: it is copied into that object as if it were a spell, in the game too (0x4bd670). [settled; r112 §8] App (5.0.11): Verify's Matching IDs warning covers ENCH and SPEL (`verify.rs` `matching_tags`). What that does. [open (M: broken data or a crash); r112 §8]
- App (as of q3_q6): `new_id` enforces 31 characters and refuses an id used by another type; Verify and the Use Report flag twins as "Matching IDs". Matches. [settled; q3_q6_dialogue_load §"Matching IDs"]

Sources: [q3_q6_dialogue_load](archive/q3_q6_dialogue_load.md)

## 3. The order of responses in a topic (the "chain", game load)
- Loader: INFO case in FUN_004bd670 (tag 0x4f464e49); a new INFO is read by FUN_004ae7a0 / vtable +4 (0x4af490). Each INFO keeps three strings: id (INAM), prev (PNAM), next (NNAM). The game first looks for a response with the same id (case-insensitive) in that topic (FUN_004b2920). [settled; r14 §1]
- New id (FUN_004b2840): empty prev puts it at the top; otherwise the list is walked for a response whose id equals prev (stricmp) and it goes right after it; prev not found (an orphan) appends it at the END. [settled; r14 §1, r14 §5]
- Id already in the topic (a later plugin): the old node is updated in place (FUN_004aff10 copies id, prev, next, data, conditions, flags). If the new prev differs from the stored one (byte-exact, case-sensitive), the node is removed and re-inserted: empty or not-found prev puts it at index 0, the TOP; a found prev puts it right after that one; a prev naming the response itself leaves it where it is. [settled; r14 §1, r14 §5]
- NNAM is stored but no ordering code reads it; only PNAM places a response. High on the code read; not every reader of the field was listed. [settled; r14 §1, r14 §5]
- The CS rewrites PNAM/NNAM from list order at every save (q1_save); the game reads only PNAM. [settled; r14 §1, r14 §5]
- Deletion does not remove the node: DELE (0x454c4544 case at 0x4af540) or the header flag sets bit 5 (0x20), and a DATA type byte >= 5 also sets it (0x4af5b7). The node stays in the list, so a later response whose prev is the deleted id still lands after it. [settled; r14 §1, r14 §2]
- Nothing clears bit 5 on an INFO: a later plugin's version is copied into the old one (0x4aff10), and the copy only ever sets the bit. So a deleted id redefined without DELE stays deleted and in place. [settled; r14 §1, r112 §9]
- App (as of r14 changes, 2026-12-07): `resolve`/`slot_for` follow all of this (deleted responses kept as anchors, a later re-add stays deleted, first-read unknown prev at the end, a later change to empty/unknown prev at the top); a bare deletion record is not given a new place. [settled; r14 §"Wraithguard column, after the changes"]

Sources: [r14](archive/r14.md)

## 4. Picking a response: the filter
### 4.1 The picker
- One picker for every use (`Dialogue::getFilteredInfo` 0x4b29e0): it walks the topic's INFO list (topic+0x18) in stored order and returns the first response that passes `DialogueInfo::filter` 0x4b0190. FIRST MATCH, no random roll anywhere; variety comes only from order and conditions. A deleted topic (topic bit 5) returns nothing. [settled; r9 §2, r14 §1, r14 §2, r52_dialogue §1]
- The six condition slots are copied from the INFO into globals at test time (FUN_004aebb0 -> DAT_007ca458, 16 bytes per slot). [settled; r14 §2]
- The picker takes a flag: 1 tests disposition (topic click FUN_005c0960, greetings FUN_00529260, choice, voice lines), 0 switches it off (the topic list). The Service Refusal caller (FUN_005beffa) passes 0x11. [settled; r14 §2, r52_dialogue §1]
- Special case: when the speaker ref is the player, a topic whose type byte != 1 returns the first INFO with +0x28 set, unfiltered. [settled; r9 §2]
- Topic tables fetched by FUN_004b2c00(table, index): table 1 the voice topics (r9: base 0x793328, 8-byte entries, index 0 "Hello"; r8 gives the Voice table as 0x79332c), table 2 Greeting 0..9, table 3 the persuasion topics (0x7932d0). The table is read at 0x793328 + 4 x kind, so kind 1's entry is 0x79332c: both were right. [settled; r9 §2, r8, r14 §2, r112 §9]

### 4.2 Order of the tests in one response
- deleted (bit 5) fails; speaker id (the base actor must equal it if set); cell (the player's current cell name starts with the response's cell name, any case; fails with no cell); PC faction and rank, or, with no PC faction and a rank byte not -1, the player's rank in the speaker's faction (r73); the six conditions; a creature speaker stops here; disposition; race (actor vfunc +0x60); class (+0x64); speaker faction (+0x68); speaker rank (+0x1c); sex (+0x1d, -1 any, else equal to vfunc +0x6c). Only the first pass is observable, so the order matters only when reading the code. [settled; r9 §2, r14 §2, r52_dialogue §1]
- PC faction and rank (byte +0x1e): if the response names a PC faction, the player must be a member (flag 1 at faction +0x29c) and, when the byte is not -1, have rank >= it (signed); there is no "rank 0 means not a member" rule. [corrected; r14 §2, r52_dialogue §1 over r9 §2]
- PC rank with no PC faction: if the response names no PC faction and the byte is not -1, the player's rank in the speaker's faction must be >= the byte; not a member counts as -1. [corrected; r73 over r52_dialogue §1 (which read it as the NPC's own rank), agreeing with r9 §2]
- In that branch an NPC with no faction fails and a creature is not tested (Tribunal: four greetings of Fedris Hler). Wraithguard passes both (as of r91). [settled; r91_dialogue_rank_and_playgroup §1]
- A creature only gets responses that name it: after the conditions a CREA speaker passes only when the response's speaker id is that creature; generic lines never reach creatures. [settled; r52_dialogue §1]
- Disposition: NPC speakers only, only when the caller asks; the speaker's computed disposition (section 5, vfunc +0x10c) must be >= the response's disposition (INFO +0x18). [settled; r9 §2, r52_dialogue §1]
- Speaker faction -1 (FFFF in the file) means the speaker must have no faction; seen in Morrowind.esm (52 responses in 2 plugins) [settled; r112 §4]. App (5.0.11): in, `editcore/src/dialogue_graph.rs` `speaker_is` (the quick look, `speaker_ok`, `who_can_say`), where it was compared as a faction's name. Speaker rank: the actor's rank in its own faction >= the byte whenever the byte is not -1; an NPC with no faction fails. [settled; r9 §2, r14 §2, r52_dialogue §1]
- Conditions pass (are skipped) when there is no reference to test against. [settled; r52_dialogue §1]
- A DATA type byte >= 5 means deleted (section 3). [settled; r14 §2]
- Names are looked up as the response loads (0x4af490). A speaker, race, class, faction, PC faction or cell that is not found is logged and the response kept WITHOUT that condition, so it is open to everybody it otherwise fits (0x4aed30, 0x4b0190). A creature still needs its id. A missing target of one of the six conditions (a Local or Not Local name no script declares included) clears the slot, which passes. [settled; r112 §5] App (5.0.11): Play drops a missing speaker, race, class, faction, PC faction and a missing global, journal, object, faction, class or race condition (`editcore/src/dialogue_graph.rs` `KnownIds`, `play_known`); Verify's Missing ID says what the game does with it. Cells and locals are not dropped yet (TODO.md "Dropped dialogue conditions").
- A cell condition must be some cell's whole id, though the test compares beginnings. An unnamed exterior's id is its region's name (0x4e2590). [settled; r112 §5] With no region, the setting `sDefaultCellname` ("Wilderness"). [settled; r116 §7]

### 4.3 Non-function conditions
| Type | Value compared | Fails outright when |
|---|---|---|
| Global | the global (float, or the value cut to long / short) | |
| Local | the speaker's script local | the speaker has no script, or no such local |
| Journal | the quest's current index | |
| Item | the count in the player's inventory (absolute value) | |
| Dead | the kill count of that actor id | |
| Not ID / Faction / Class / Race | none: operator and number are ignored | the speaker is that id / faction / class / race |
| Not Cell | none: operator and number are ignored | the player's cell name starts with it |
| Not Local | the comparison must be false | (no script, or no such local: passes) |

[settled; r52_dialogue §1.1, r112 §1 and §2] App (5.0.11): Not Local in, `speaker_ok` (with the speaker's locals). The five Not conditions are mostly written `= 1`; that means "is not", as `= 0` does. App (5.0.11, `editcore/src/dialogue_graph.rs` `describe_filter`, `speaker_ok`; `dialogue_game.rs` `answer`): in, the five always read "NPC is not ..." and the rehearsal fails them on a match and passes them otherwise, whatever the operator and number. A Global short is cut to 16 bits, a long to a whole number. [settled; r112 §1, §9]

### 4.4 Function conditions, what each reads
"Speaker" is the NPC, "PC" the player; current values include fortify and drain. [settled; r52_dialogue §1.2]
- 0 / 1 Reaction Low / High: the lowest / highest reaction of the speaker's faction toward a faction the PC has joined and is not expelled from; 0 with no speaker faction or no such faction. The walk is over the speaker's faction's own reaction list (0x4ad5e0, 0x4ad650), so a joined faction with no entry there is skipped, not counted as 0. [settled; r52_dialogue §1.2, r73_reading_list §1]
- An INFO's PC rank with no PC faction tests the PC's rank in the speaker's faction (-1 when not in it), for NPC speakers; its PC faction tests the joined bit only, not the expelled one (0x4b0190). [corrected; r73_reading_list §1 over r52_dialogue §1]
- 2 Rank Requirement, of the speaker's faction, for the PC's next rank (rank 0 when not joined): 0 neither met, 1 skills and attributes only, 2 reputation only, 3 both; also 0 at rank 10, when expelled, or when that rank has no name. Base values: both favored attributes at their minimums, one favored skill at or above the first skill value, and either three favored skills at or above the second value or every listed one when fewer than three (none listed is never met). The base counts an ability's Fortify, not a spell's, potion's or worn item's. [settled; r52_dialogue §1.2, r73_reading_list §1]
- 3 Reputation (speaker), 5 PC Reputation, 6 PC Level, 61 Level (speaker). [settled; r52_dialogue §1.2]
- 4 / 7 Health Percent (speaker / PC): current over base, times 100. 64 PC Health, 8 PC Magicka, 9 PC Fatigue: current. [settled; r52_dialogue §1.2]
- 10 and 51 to 57: the PC's attributes, current; 11 to 37: the PC's skills, current. [settled; r52_dialogue §1.2]
- 38 PC Sex. 39 PC Expelled: from the speaker's faction. 40 / 41: the PC has an active disease / blight. [settled; r52_dialogue §1.2]
- 42 PC Clothing Modifier: the summed record value of worn armor and clothing (0x4b105a). [settled; r52_dialogue §1.2, r112 §7] App (5.0.11): Play now sends it, PC Reputation, PC Common and Blight Disease, PC Corprus, PC Vampire and Creature Target (`95_wg_play_talk.js` `stateFor`), and the speaker's Reputation is its record's (`editcore` `dialogue_play`); Alarmed, Friend Hit, Should Attack and Werewolf are still 0 (TODO.md "Dialogue conditions Play does not answer").
- 43 PC Crime Level: the bounty. 44 / 45 Same Sex / Race. 46 Same Faction: the PC has joined the speaker's faction. [settled; r52_dialogue §1.2]
- 47 Faction Rank Difference: the PC's rank in the speaker's faction (-1 when not joined) minus the speaker's rank. [settled; r52_dialogue §1.2]
- 48 Detected: the speaker's detection check on the PC (r50_stealth 1). 49 Alarmed: the speaker's AI state is 9. [settled; r52_dialogue §1.2]
- 50 Choice: the response belongs to the topic whose choices are on screen and the clicked number is compared by the condition's operator (filter case 0x32); with no choice clicked the response fails. [settled; r52_dialogue §1.2, r53_review §"The unconfirmed list, settled"]
- 58 PC Corprus, 60 PC Vampire: the PC has that effect. 59 Weather: the current weather index; fails indoors. [settled; r52_dialogue §1.2]
- 62 Attacked: the speaker's "attacked" flag. 63 Talked To PC: the flag a greeting sets on the speaker. [settled; r52_dialogue §1.2, r9 §2]
- 65 Creature Target: 1 when the speaker's target is a creature, 2 when it is a werewolf, else 0. 66 Friend Hit: the friendly-fire hit count. 67 to 70: Fight, Hello, Alarm, Flee. 71 Should Attack: the fight weight toward the PC is at least 100. 72 Werewolf. 73 PC Werewolf Kills. [settled; r52_dialogue §1.2]
- App (as of r53): GameHour, Day, Month and Year conditions read the running values, and Weather takes the sky's weather and fails indoors (fixed in r53); the creature rule was checked. [settled; r53_review §"Fixed", r53_review §"Checked, no fault found"]

Sources: [r73_reading_list](archive/r73_reading_list.md), [r8](archive/r8.md), [r9](archive/r9.md), [r14](archive/r14.md), [r52_dialogue](archive/r52_dialogue.md), [r53_review](archive/r53_review.md)

## 5. Disposition (`NPC::getDisposition` 0x4da330)
- computed = the record's byte (record +0xa8; or the reference's own, with the actor's running modifier short at +0xcc) + `fDispRaceMod` when the PC is the NPC's race + `fDispPersonalityMult` x (PC Personality - `fDispPersonalityBase`) + `fDispFactionMod` x reaction x (`fDispFactionRankMult` x rank + `fDispFactionRankBase`), only when the NPC has a faction, - `fDispCrimeMod` x bounty (FUN_005688b0) + `fDispDiseaseMod` when the PC has a disease (FUN_0054db80: effect id 0x84 or a source of spell type 2..3) + `fDispWeaponDrawn` when the PC has a weapon out (player flag bit 13); then cut to a whole number and clamped to 0..100. [corrected; r52_dialogue §2 over r16 §1a (which had the faction term only for a faction the player belongs to, its arithmetic M, and the clamp not visible)]
- GMST indices and defaults: fDispRaceMod 0x467 (5), fDispPersonalityMult 0x468 (0.5), fDispPersonalityBase 0x469 (50), fDispFactionMod 0x46a (5), fDispFactionRankBase 0x46b (0.5), fDispFactionRankMult 0x46c (0.5), fDispCrimeMod 0x46d (0.01), fDispDiseaseMod 0x46e (-10), fDispWeaponDrawn 0x470 (-5). [settled; r16 §1a]
- Faction reaction and rank: if the PC is in the NPC's faction and not expelled, that faction's reaction to itself and the PC's rank in it; otherwise the lowest reaction toward a joined faction and the PC's rank there. Ranks count from 0. [settled; r52_dialogue §2] The fallback skips factions the PC is expelled from and those with no entry in the list; of equal reactions the first in the list wins; with none, reaction and rank are 0. [settled; r73_reading_list §1]
- In the speaker's own faction and not expelled: that faction's entry for itself, 0 without one, and the rank there (not skipped to the other joined factions). [settled; r73_reading_list §1.5]
- Two entries for one faction: the lowest and highest look at all, the own faction's takes the last, the script function the first (0x4ad5e0, 0x4da330, 0x4ad6c0). [settled; r91_dialogue_rank_and_playgroup §2]
- The same value drives the filter, the window's bar and the services (NPC virtual slot 0x10c, `MACH::getNPCDisposition` 0x54dc80), and also the fight test and the witness code. [settled; r52_dialogue §2, r16 §1a]
- A conversation's temporary change is dropped at Goodbye: the window stores the raw byte on opening; Goodbye writes it back and then adds only the permanent delta (persuasion, r52_services). `ModDisposition` run on the speaker while the window is open updates the stored byte too, so it is kept. [settled; r52_dialogue §2]
- `ModDisposition` (`modDisposition` 0x4d5d20) changes the byte, holding the computed value within 0..100. [settled; r52_dialogue §2]
- App (as of r53): the disposition arithmetic was checked; a `ModDisposition` before the record is read was the Preview's own gap, no game rule. [settled; r53_review §"Checked, no fault found", r53_review §"The unconfirmed list, settled"]

Sources: [r73_reading_list](archive/r73_reading_list.md), [r52_dialogue](archive/r52_dialogue.md), [r16](archive/r16.md), [r53_review](archive/r53_review.md)

## 6. Greetings and the dialogue window (`ui_showDialogMenu` 0x5be3d0)
### 6.1 Opening: the greeting
- `MACT::greeting` 0x529260 (callers: activate, the arrest, the AI's turn-then-greet state used by ForceGreeting) tries "Greeting 0" through "Greeting 9" only (table 2), in turn, and stops at the first whose picker returns a response, even if its text is empty (no fall-through to the next greeting). None: no window. [settled; r14 §2, r52_dialogue §3, r58_open §18]
- It refuses a dead, dying, knocked down or knocked out speaker, a werewolf (flag bit 10), or one with fatigue below 0. [corrected; r52_dialogue §3, r58_open §18 over r14 §2 (which listed AI states 0x12, 0x13, 0x0e, 0x0f and health below 0, M on the list)]
- On success it opens the menu (menu mode: time stops), shows the text, then runs the result script. [settled; r52_dialogue §3]
- ForceGreeting's pick uses the same greeting rules. [settled; r58_open §18]

### 6.2 The left pane (`ui_MenuDialog_updateDialogueTopics` 0x5be6c0)
- Order: Persuasion (not for creatures), the services the speaker offers, a divider, then the topics. [settled; r52_dialogue §3]
- Services come from the AI data's service flags: Barter any item bit (mask 0x27ff), Spells 0x800, Training 0x4000, Spellmaking 0x8000, Enchanting 0x10000, Repair 0x20000; Travel when the record has destinations; Companion Share when the speaker's script has a short `companion` above 0. [settled; r52_dialogue §3]
- Companion Share: giving the companion an item adds its value to the profit and taking one subtracts it; the profit starts from the companion script's `minimumProfit` local and is written back to it; the game warns when it goes below 0; opening the share hides the dialogue window instead of closing it. The value is the item's value x the count (gold by count); the profit shows only when the script has `minimumProfit`; the warning comes on closing below 0, its first answer writes the profit back, closes and ends the talk, the second stays; worn gear is offered, and taking it takes it off and the companion dresses again (0x5b67e0). [settled; r73_reading_list §2.3] With no `minimumProfit`, whether closing below 0 still warns. [open (M); TODO.md "Companion Share"]
- Topics (FUN_004b2f00, called from FUN_005be6c0) are those in the player's known list (player +0x674) for which the speaker has a passing response with disposition NOT tested, so a topic shows even when disposition would refuse it on click. [settled; r14 §2, r52_dialogue §3]
- The list is kept sorted by name, case ignored, accented letters beside their base letter (`dialogueAddTopic` 0x56a470, comparator 0x4ae5c0). [settled; r52_dialogue §3]
- New and already heard topics look the same: every row gets the normal color (0x5be6c0, 0x5bed90), and the list is made again after each click
  (0x5c0960), which sets no color either. When a topic leaves the list, its links in the text above turn plain and stop answering clicks.
  [settled; r75_play_plan_and_open_rows §2]
- Topics are learned from links in displayed text, `AddTopic`, and a save. [settled; r52_dialogue §3] A new game starts with none: the list (player +0x674) is written only by `dialogueAddTopic` 0x56a470. [settled; r73_reading_list §1]
- Companion Share (0x5bf6f0) hides the dialogue while the companion's things are open; it comes back as they close. [settled; r73_reading_list §2]

### 6.3 Topic click, Info Refusal and Service Refusal (`game_clickDialogueTopic` 0x5c0960)
- A click is ignored while unanswered choices are on screen. Otherwise pick with disposition tested; with no passing response fall back to persuasion-table entry 0, "Info Refusal" (FUN_004b2c00(3,0)), same picker with flag 1. If the text is not empty: the topic name as a header, the text, then the result script, then the topic list is rebuilt. Empty text shows nothing. [settled; r14 §2, r52_dialogue §3]
- Persuasion table at 0x7932d0: Info Refusal, Admire Success/Fail, Intimidate Success/Fail, Taunt Success/Fail, Service Refusal, Bribe Success/Fail. [settled; r14 §2]
- Service Refusal (held at 0x793308, entry 7) has the disposition test reversed in FUN_004b0190: a response is skipped when the INFO disposition is <= the NPC's disposition, but one with disposition 0 is not tested at all (0x4b1624), and nearly all have 0. Every other topic skips when the NPC's disposition < the INFO's. [corrected; r112 §3 over r14 §2] App (5.0.11): in, `editcore/src/dialogue_graph.rs` `speaker_ok` (`Disposition::Reversed` tests only a response's disposition that is not 0).
- /Morrowind.exe: Code Patch fix 84 changes the Service Refusal test at one site (0x4b1242), taking the service type choice into it. [settled; Play 2026-12-28, r40_mcp_a]

### 6.4 Result scripts
- INFO result text (BNAM) runs through `DialogueInfo::runScript` 0x4b1e40 -> FUN_0050e588/0050e5a0 as "Dialogue CompileAndRun" (compiler mode 2; name table 0x7a91c8: Default / SysWindow / Dialogue CompileAndRun), compiled from source each time (FUN_004f7350) and executed (FUN_005028a0), at once after the text is on screen, with the speaker as the reference and the speaker's script locals. The speaker is also stored on the response (the journal's "who said it"). A compile failure prints "...CompileAndRun problem was found in topic ..." and nothing runs. [settled; r10 §4, r52_dialogue §3]
- A line whose first word is no function ends the compile: the lines before it run, it and the rest do not. A bad argument to a known function, or an unknown word inside an `if` or `while`, refuses the whole result: not one line runs. Both show an error. The CS compiles the same way (0x559e70). [corrected; r112 §6 over r10 §4] App (5.0.11): in. Script Edit's result check (`editcore/src/mwscript/mod.rs` `check_result_fate`, `result_fate`) ends each error with which of the two the game does (and the editor's result box says it first); words after a known function's last argument are not counted as a mistake, as nothing checks a line's end (script_compiler.md 6.1), and a line that starts with an extended function the game does not know is a cut. Play's answer carries the same reading on the line (`dialogue_play`, `fate`), and `runResult` (`ui/src/95_wg_play_talk.js`) cuts the result there or runs none of it, with a Log line saying which. [settled; r112_dialogue_leftovers §6] A reference's line is judged by its function after the arrow, a `set` with an unknown word refuses, and each of the compiler's other errors stands for a refusal at its line (TODO.md "A result's mistake in the game"). [open (M); r112_dialogue_leftovers §6]
- No per-function "not allowed in dialogue" list was found: the function table has no flags and the interpreter has no mode-2 deny list beyond a few mode==1 tests (xrefs to the mode global 0x7cec0c: FUN_004f7350, FUN_004f72e0, FUN_004fd9c0, FUN_005028a0 at 0x5046c8, 0x507dc1). Opcode 0x125 (toggles script debug) acts only in mode 1; 0x126 and similar are console only; SetHealth and similar skip a "mark changed" part in console mode (0x507dc1). No statement's compile looks at the mode (0x4f73e0, 0x4fcd10). [settled; r10 §4, r112 §6]
- /Morrowind.exe: Code Patch fix 188 gives a result script that starts voice dialogue its own scratch script object (0x50e588 picks the second of two while flag 0x7cec14 says a result script is running); unpatched, one 0x70-byte object (world+0x54) is shared by all CompileAndRun compiles. [settled; r40_mcp_a]

### 6.5 Choice and Goodbye
- `Choice` (opcode 0x10c9, body 0x508814) takes the rest of the line (signature restofline), copied to buffer 0x7ce6f8 and parsed by FUN_005bfee0/0x5bff00: text in double quotes is a button label (up to ~200 chars), a number outside quotes after a space is that button's value, commas and spaces separate; each pair calls FUN_005c00d0(dialogue menu, label, 2, value). Anything else on that line, including other functions, is part of the choice string and does not run (unquoted non-numeric characters are dropped); a function on the next line runs normally after the buttons are added. It needs the dialogue window (FUN_00595370(DAT_007d3442)); no window, nothing. [settled; r10 §4]
- Several `Choice` commands append their lines. [settled; r53_review §"The unconfirmed list, settled"]
- Each choice is a clickable line under the response, in the answer colors. A click removes all choices, keeps the number as the current choice, picks again in the same topic, shows and runs it, then clears the number. No passing response: nothing is shown. [settled; r52_dialogue §3]
- Goodbye: the command is a Choice of the single line `sGoodbye` with number 1 and sets a flag (DAT_007d3568 = 1); clicking it closes the window, no new response is picked. A `Choice` with exactly that text and ", 1" does the same. The window's own Goodbye button does nothing while other choices are unanswered. [settled; r10 §4, r52_dialogue §3]

Sources: [r75_play_plan_and_open_rows](archive/r75_play_plan_and_open_rows.md), [r73_reading_list](archive/r73_reading_list.md), [r10](archive/r10.md), [r14](archive/r14.md), [r52_dialogue](archive/r52_dialogue.md), [r53_review](archive/r53_review.md), [r58_open](archive/r58_open.md), [r40_mcp_a](archive/r40_mcp_a.md)

## 7. Hyperlinked words
- Marking happens when the text is read (FUN_004b1b80, the text getter, reads NAME): for a response that is not a voice line (type != 1), not the quest-name entry (bit 6 clear), not deleted and not in save-load mode, it calls FUN_004b1fc0(topic name) for every non-deleted topic in the global dialogue list (world +0x3c) whose type is not 1, so Topic, Greeting, Persuasion and Journal ids all count. [settled; r14 §3]
- Rule per topic name: scan left to right; a match must start on a letter A-Z/a-z or a byte >= 0x81 (not 0x92 or 0xb4), and the character before it must be start of text, space, newline, double quote, apostrophe, or byte 0x92/0xb4 (curly quotes); then a case-insensitive prefix compare (strnicmp) with no check after the match, so "Balmora" also matches the start of "Balmoran". Inside an unclosed '@' it is skipped; otherwise the span is wrapped as @...# (FUN_004b20e0) and the scan continues after it. Topics are applied in list order and an earlier mark makes later ones skip, so the first topic in the list wins, not the longest. Existing @...# marks in the text (Morrowind.esm has them) are honored. [settled; r14 §3]
- The list is in load order: each new topic goes at its end (0x4bd670), after the fixed Voice, Greeting and Persuasion topics, made first (0x4b2aa0). [settled; r14 §3, r112 §9]
- Display (FUN_0040b500, text layout, only when the string contains '@'): each @word# (newline becomes space) is looked up as a topic by name (FUN_004ba8d0) and is a live link only if the speaker has a passing response (picker flag 0) and, when the viewer is the player, the topic is in the player's known list (+0x674); otherwise it is plain text with the markers stripped. A valid link shown from an NPC's text calls FUN_0056a470(player, topic), which teaches the topic like AddTopic. [settled; r14 §3, r52_dialogue §3, r112 §9]
- App (as of r14 changes): `matches` is the byte-wise scan above in load order; Map and Flags edges follow; the display rule is modeled for `play` only, and a topic the game deletes is not dropped from the list. [settled; r14 §"Wraithguard column, after the changes"]

Sources: [r14](archive/r14.md), [r52_dialogue](archive/r52_dialogue.md)

## 8. Voice lines (`MACT::sayDialogueVoice` 0x528f80)
- Voice topics: Hello, Idle, Intruder, Thief, Hit, Attack, Flee (0 to 6). The ten Greeting topics are a separate table and are not used here. [settled; r8, r52_dialogue §4]
- The response is picked with the normal filter, disposition tested (FUN_004b29e0(topic, base actor, ref, 1)); for the voice call the selection is first match like everywhere else. [settled; r9 §2, r52_dialogue §4]
- Refused when the speaker's head is under water (in a cell with water, flag +0x18 bit 1, using fSwimHeightScale 0.9), when knocked down or out (FUN_005275d0/FUN_005275f0) or fatigue is below 0, or while a sound of its own is already playing (the active-sound list at world+0xb4d4). The function has no clock. [corrected; r40_mcp_d §"Fix 119", r52_dialogue §4 over r8, r9 §2 (which read the stat test as health below 0 and the water gate's meaning as unclear)]
- On success: volume from voice x master (r9 reads (master x voice)/250); subtitle if the option is on; the result script runs (FUN_004b1e40); bit n (n = voice index, 0 for Hello) is set in actor+0x374. [settled; r9 §2, r52_dialogue §4]
- How often a line is tried is up to the callers. [settled; r40_mcp_d §"Fix 119"]

| Voice | When |
|---|---|
| Hello | the Hello gate puts the NPC in AI state 12; after the line it turns to the player and greets for `iGreetDuration` seconds, dropping out beyond `fGreetDistanceReset`; it may fire again only after the player is more than 2 x `iGreetDistanceMultiplier` x Hello away |
| Idle | NPCs (not the player) with Hello above 0, not in a special idle: each frame `rand % 10000 < fVoiceIdleOdds x frame seconds`, and within 3000 units with line of sight |
| Attack | an NPC entering combat (AddEnemy 0x530470 calls 0x528f80(5)); each attack of an NPC on a non-creature with `iVoiceAttackOdds` percent; a cast |
| Hit | a damaging blow or fatigue damage with `iVoiceHitOdds` percent; always on death by health damage |
| Flee | once, the first time it flees |
| Thief | from the crime witness code |
| Intruder | never: no caller passes its index [settled; r81_open_rows §2] |

[settled; r52_dialogue §4, r53_review §"The unconfirmed list, settled", r40_combat]

### 8.1 The Hello gate (`aiActionGreetWeighting` 0x530df0)
- Chain: greet score FUN_00530df0 and state machine FUN_0052eaa0 (state 0) -> FUN_00528f80(npc, 0) -> FUN_004b2c00(1, 0) (the Hello topic) -> FUN_004b29e0 -> FUN_004b0190. [settled; r9 §2, r8]
- An NPC only, toward the player only; the player standing, not flagged (bit 16), not invisible, Chameleon under 75; the NPC in no lasting AI state and not greeting already; Hello not 0; its package none, Wander or Travel (Escort, Follow and Activate do not greet). Starts nearer than Hello x `iGreetDistanceMultiplier` (3D); armed again past twice that. The bit is one per actor. [settled; r58_open §9]
- The greet distance check ignores disposition; disposition only enters through the INFO filter. So Hello is filtered by speaker id, race, class, faction and rank, PC rank, sex, disposition, cell prefix and the six conditions. [settled; r9 §2]
- App (as of r58): `77_wg_ai.js` `greet` has all of the gate. [settled; r58_open §9]

Sources: [r8](archive/r8.md), [r9](archive/r9.md), [r40_mcp_d](archive/r40_mcp_d.md), [r40_combat](archive/r40_combat.md), [r52_dialogue](archive/r52_dialogue.md), [r53_review](archive/r53_review.md), [r58_open](archive/r58_open.md)

## 9. Lip sync
- When an MP3 voice file loads it is decoded whole (`AudioController::LoadSoundFile` 0x401db0) and one level is kept per MP3 frame (1152 samples, 0x900 bytes of 16-bit mono): the sample of largest magnitude in the frame. [settled; r52_dialogue §5]
- Each sound update, for a voice sound on an actor with a head (`GetSoundBufferLipSyncLevel` 0x402ec0): level = |that value| / 32768 for frame = play position / 0x900. Not playing: 0. A WAV (no table): a constant 0.5. [settled; r52_dialogue §5]
- `setLipsyncLevel` clamps to 0..1; when the sound ends the level is set to -1. `animateLipsync` 0x470780 shows the head at time (talk stop - talk start) x level while the level is above 0, otherwise the blink cycle (r48_harmful 3). [settled; r52_dialogue §5]
- Every MP3 voice is played and measured as one channel (0x401db0), so the levels keep step with the sound for a stereo file too. [corrected; r112 §9 over r52_dialogue §5]

Sources: [r52_dialogue](archive/r52_dialogue.md)

## 10. The journal
### 10.1 Adding an entry
- `Journal` (opcode 0x10cc, body 0x50886c; operands topic at 0x7ce6f8, index at 0x7cebb4) calls FUN_004b2f80(topic, index) with the executing actor, or the player when the script has no actor. It walks the topic's INFO list in stored order and takes the FIRST whose index (DATA disposition dword, INFO +0x18) equals the value, with no deleted test. If that response's type byte is 4, its text pointer is non-null and it is not already recorded, it is logged. [settled; r14 §4, r43_script, r12]
- No match: nothing is logged and no message, but the topic's current index (+0x2c) is still raised to the value when larger; `Journal` never lowers it. [settled; r14 §4, r12]
- Message: when it returns true and the dialogue window (menu id 0x7d3442) is not open, game message setting 0x1e0 ("journal updated") is shown; with the window open, a `sJournalEntry` notice line goes under the response instead. [settled; r43_script, r12, r52_dialogue §3]
- `SetJournalIndex` (body 0x5088dc, FUN_0050f8b0) writes the index directly, down as well as up, with no entry and no message. GetJournalIndex is 0x5088f3. [settled; r12, r14 §4]
- `JournalController::addToJournal` 0x432350, `JournalHTML::update` 0x415150: a response's flag 0x100 marks its quest finished, 0x200 restarts it. A new entry is written with its day and month (`sDay`, the month GMSTs) and its text macros expanded for the actor (the speaker). [settled; r52_dialogue §3]
- Duplicate index: harmless to load; the first in list order wins, and list order is the chain order of section 3, so the winner depends on PNAM, not file order. A response with type byte not 4 inside a journal topic is never logged; an entry whose index is not in the topic is dropped silently. An empty NAME (non-null pointer) still logs an empty entry. [settled; r14 §4]

### 10.2 Quest names
- `FUN_00431fc0` (the journal index build): for each topic of type 4, the first INFO in list order with bit 6 (QSTN) supplies the name; a null text gives "QuestName info in Journal \"%s\" has no name string." (0x785c94); a second QSTN in the same topic is ignored (no check on deleted). Topics whose name text is equal (case-insensitive) are merged into one quest. [settled; r14 §4]
- The game does not need journal topics first in the file (q1_save). [settled; r14 §4]
- App (as of r14 changes): duplicate index and a second quest name are warnings naming the winner. [settled; r14 §"Wraithguard column, after the changes"]

### 10.3 The date line (`JournalHTML::update` 0x415150)
- `Day month (sDay DaysPassed)` in color 9F0000: the three globals as they stand, nothing added. [settled; r66_books §4]
- `resetStateOnLoadGame` 0x40e8a0 sets DaysPassed to 1, but a new game (`resetAlteredData` 0x4c6dc0) then reads every global a plugin has from that plugin again, so the first day is the last plugin's value: "Day 0" where a mod sets it to 0 (Static's `dgrandom.esp` does), 1 only for a load order with no such global. [settled; r66_books §4]

Sources: [r14](archive/r14.md), [r12](archive/r12.md), [r43_script](archive/r43_script.md), [r52_dialogue](archive/r52_dialogue.md), [r66_books](archive/r66_books.md)

## 11. Text macros (`Font::substituteTextMacros` 0x40be50)
- `%` or `^`, then one of 33 words (table 0x775b3c), any case, the first the text begins with, whatever follows it: Name, Race, Class, Faction, Rank, Cell, PCName, PCRace, PCClass, PCRank, NextPCRank, PCCrimeLevel, then ActionForward, Back, SlideLeft, SlideRight, Use, Activate, ReadyItem, ReadyMagic, Crouch, Run, ToggleRun, AutoRun, Jump, NextWeapon, PrevWeapon, NextSpell, PrevSpell, TogglePOV, MenuMode, Journal, RestMenu. [settled; r66_books §1]
- Name to Rank are the given actor's. Ranks are names in that actor's faction: a rank below 0 shows the first; PCRank is the player's rank in it, NextPCRank one more (the ninth stays; the first when not joined). Action words show the bound key. [settled; r66_books §1]
- A known word with nothing to show (a faction word with no faction; ActionTogglePOV has no case) leaves a lone `%`. [settled; r66_books §1]
- No known word: letters, digits, `-` and `_` after it name a global variable, shown with `%.0f` (short, long) or `%.1f` (float). No global by that name: `%` is written and the rest goes on as text. [settled; r66_books §1]
- Callers: a book's and a scroll's text and MessageBox (the actor is the player), dialogue and the journal (the speaker). MessageBox runs `sprintf` first, so its texts use `^`. Buttons are not filled in. [corrected; r66_books §1 over r43_script (which read MessageBox's call to 0x40be50 as a message history call)]

Sources: [r66_books](archive/r66_books.md), [r43_script](archive/r43_script.md)

## 12. Book markup (`ui_htmlFormatter_*` 0x5aca60, 0x5acea0, 0x5ad340)
- Tags: BR (one line break), P (two), DIV, FONT, B, IMG. Attributes: COLOR (six hex digits, no `#`), SIZE (ignored), FACE (`Daedric` is font 2, `Century Gothic` font 1, else 0), SRC, WIDTH, HEIGHT, ALIGN (first letter C, L or R). /FONT sets black and font 0 again. DIV breaks no line by itself. [settled; r66_books §2]
- A line goes on the page when its BR or P is met: text after the last one is never shown. Pictures are placed at once. [settled; r66_books §2]
- Text is wrapped to the page's width (sizes in menu pixels); a page is full when the next line or picture would pass its height. In the journal a colored line (the date) is not left alone at a page's foot. [settled; r66_books §2]

Sources: [r66_books](archive/r66_books.md)

## 13. Other game facts settled in the r53 review
These were settled while reviewing the Play commits; their subjects live in other topic files.
- Nothing turns the one spoken to: an activation (0x4e9610) and ForceGreeting (0x509f59) call `MACT::greeting` 0x529260 at
  once, which opens the window; no facing is set and the camera is not touched, and the AI does not run in menu mode. An NPC
  faces the player because its Hello turned it before (0x5268f0: only when 45 degrees or more off, then 15 a frame).
  [settled; Play 2026-12-28]
- Air control: the game steers in the air. `movementPhysics` 0x53e270 adds the held keys' move, scaled by min(1, fJumpMoveBase + fJumpMoveMult x Acrobatics / 100), to the kept momentum, and the input handler 0x568910 sets the direction bits while airborne. The keys cannot brake or turn the momentum itself. Slow Fall (0x45f840) scales the momentum only. [corrected; r53_review §"The unconfirmed list, settled" over the first Play note (partly wrong)]
- Walk slow-down: `movementPhysics` multiplies the speed by the scale (controller +0x34), so the movement slows too. [settled; r53_review §"The unconfirmed list, settled"]
- Hit voice asks on fatigue blows too (section 8). [settled; r53_review §"The unconfirmed list, settled"]
- A save's player: current and maximum health, magicka and fatigue are in the player's REFR ACDT; level, race, class and sex in the NPC_ record "player". [settled; r53_review §"The unconfirmed list, settled"]
- Jail: a Security or Sneak point of a major or minor skill adds 1 to the level progress and 1 to the attribute count, and skills stop at 100 (`crimePrisonTime` 0x56a620, `modSkillCapped` 0x401060); losses undo nothing. [settled; r53_review §"The unconfirmed list, settled"]
- The head's two angles: r52_followups 7 had them swapped; the code read at 0x46f910 matches the app. [corrected; r53_review §"Fixed" over r52_followups 7]
- Sneak roll: boot weight is counted. [settled; r53_review §"The unconfirmed list, settled"]
- App (as of r53): the review fixed, among others, the guard's crime fine globals reaching the running game, the topic list being rebuilt after the greeting's result, PlayBink in a result playing with the result going on after it, nothing activated behind the dialogue window, and jail counting DaysPassed; it found no fault in the disposition and fine arithmetic, the services mask, the creature rule, the voice pick and the sentence. Jail confiscation is left (Play marks no stolen goods); leaving Play has no game counterpart. [settled; r53_review §"Fixed", r53_review §"Checked, no fault found", r53_review §"The unconfirmed list, settled"]

Sources: [r53_review](archive/r53_review.md)
