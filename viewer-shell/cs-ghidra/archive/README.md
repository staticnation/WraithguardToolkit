# cs-ghidra

Notes from reading `TES Construction Set.exe` and `Morrowind.exe` in Ghidra. Read only; facts in our own words, no
code taken. Each note gives the Ghidra addresses. `METHOD.md` says how to ask Ghidra.

- `METHOD.md`: how a research pass reaches Ghidra (its HTTP endpoints, the rules, facts already settled).
- `q1_save.md` (Q1): how the Construction Set saves a plugin: the order of records, how a cell is written, deleted
  records and header flags, INFO inside a topic.
- `q2_q7_limits.md` (Q2, Q7): the record dialogs' text limits and numeric ranges, the path grid mode's first
  reading, the Cell View's and Object Window's column titles.
- `q3_q6_dialogue_load.md` (Q3, Q6): dialogue condition functions, Matching IDs, a response's length, and the
  messages the Construction Set gives when it loads a plugin.
- `q4_q5_script_runtime.md` (Q4, Q5): the script compiler's keyword and per-function argument checks, and what
  `Morrowind.exe` does with a script at run time.
- `q7_pathgrid_keys.md` (Q7): path grid mode's keys and mouse in the Construction Set, compared with the Editor's.
- `r1_compiler.md` (R1): the script compiler: argument signatures, keywords, a variable where a literal is wanted,
  id resolution order, commas, and where Wraithguard stands.
- `r1_signatures.tsv`: R1's table of the 445 functions (opcode, name, statement arguments, reference prefix).
- `r2_load_prefs.md` (R2): an NPC placed twice, weapon types above 13, constant effects, the deleted stub, the
  Preferences dialog, Fix invalid points, copy and paste of a selection, Use Report.
- `r3.md` (R3): the deleted topic's stub, spell and ingredient effect forcing, the render window's field of view,
  its keys, Test/Fix all path grids, weapon types 128 to 255.
- `r4.md` (R4): a reference moved by one plugin and edited by a later one (Phase 2b; its duplicate-copy case for an
  interior or far destination is corrected by r5); interior cell names match whatever their case (Phase 2c).
- `r5.md` (R5): which cell record carries a move on save and when two copies arise, weapon types 128 to 255 in the
  game, and the game's camera field of view.
- `r6.md` (R6): which NIF versions the game reads, two roots in one file, and the walk velocity.
- `r7.md` (R7): how `GetFactionReaction` compiles (opcode 0x1153) in the Construction Set and how the game reads it.
- `r8.md` (R8): the game's NPC AI rules: greeting, fleeing, starting a fight, wander and idle.
- `r9.md` (R9): actor movement speed, how the Hello voice line is picked, and head tracking.
- `r10.md` (R10): the female base animation, `GetEffect` and `Cast`, the combat core (hit chance, block, damage,
  fatigue), a Choice in a dialogue result, and Set/Mod on another reference.
- `r11.md`, `r15.md`, `r22.md` (R11, R15, R22): the Construction Set's script compiler quirks and the MWScript
  run time's, with what r11 and r12 left open.
- `r12.md` (R12): the game's script interpreter beside Wraithguard's runner.
- `r13.md` (R13): loading a plugin and a cell, reference and land records.
- `r14.md` (R14): dialogue and the journal in the game.
- `r16.md` (R16): NPC and actor behavior (race weight, encumbrance, the fight score).
- `r17.md`, `r18.md` (R17, R18): the record dialogs and Verify's checks (class, race, birthsign, levelled lists,
  enchantment capacity, armor weight class, required ids, the NPC, weapon, armor and spell forms).
- `r19.md`, `r24.md` (R19, R24): assets, animation and NIF; the CS's dialog layouts and asset resolver.
- `r20.md`, `r23.md`, `r26.md` (R20, R23, R26): sky, stars, fog, water, land and the render's leftovers.
- `r21.md` (R21): ground height, effect records with no effect, the NPC dialog's clamps.
- `r25.md` (R25): an audit of PLAN's claims against r11 to r21 and the code.
- `r27.md` (R27): the last open items of that series.
- `r28.md`, `r29.md` (R28, R29): the Special animation slot (the left arm), NiSortAdjustNode, the per-frame fall.
- `r30.md`, `r31.md` (R30, R31): script Cast and ExplodeSpell, stacking, area, magnitude, NPC torches; how a spell
  effect is resisted.
- `r32.md` (R32): the Morrowind Code Patch's fixes and a GMST index, beside Wraithguard.
- `r33.md` (R33): the program in the project was the Code Patch build; `/Morrowind.Original.exe` is the unpatched game.
- `r34.md`, `r35.md` (R34, R35): r33's recheck list, read again in the unpatched game.
- `r36.md` (R36): game settings the Preview had as fixed numbers, and GMST names in Verify.
- `r37.md` (R37): the Code Patch's other commands, the game's script compiler, sounds, equipment, the bolt, the sort.
- `r38.md` (R38): a melee fight in the unpatched game.
- `r39_*.md` (R39): knockdown and knockout (`r39_down`), ranged weapons (`r39_ranged`), spells in a fight
  (`r39_spells`), wear, strafing and drawing (`r39_wear`), r37 and r38's open items (`r39_settle`) and the older
  medium and low findings (`r39_backlog`). Each has a `_names.tsv`; `r39_plates.tsv` holds the plate comments not
  yet written into Ghidra.
- `r40_mcp_a.md` (R40): what each Code Patch fix changes, function by function, in the first half of the changed
  code; which fixes the Preview models (and so has a switch for, under Preview > Code Patch).
- `r40_mcp_b.md` (R40): the same for the second half and the Code Patch's added code (its stubs); about 88 of
  its 158 functions were inferred, not read, and are marked so.
- `r40_combat.md` (R40): resistances, the AI's heal and buff choice, the arrow's lead, ally groups and StopCombat,
  Absorb.
- `r40_cs.md` (R40): how much of the Construction Set is named, its record classes' shared layout and its file
  class, and where the Editor still differs (ZNAM, two cell writers, text table import and export).
- `r40_mcp_c.md` (R40): r40_mcp_b's inferred rows read byte by byte where it paid (22 of 88; the rest still inferred).
- `r40_mcp_d.md` (R40): the byte comparison of the patched and unpatched programs, and when an actor says a voice line.
- `r41_cs.md` (R41): the CS's cell writers (both, by a virtual on the cell), the initially disabled reference (ZNAM:
  read by both exes, which corrects r40_cs.md), the Creature, Birthsign, Region and path grid loaders, the dialogue
  export, the object window's search, and where the Editor differs.
- `r42_fight.md` (R42): what starts a fight between actors (only against the player's side, or by joining an ally's
  fight; guards' own rules), fleeing, OnPCHitMe, and the 3-second re-decision pulse.
- `r42_game.md` (R42): how much of `/Morrowind.Original.exe` is named, its subsystem map, and the gaps ranked for the
  Preview.
- `r42_cs.md` (R42): the CS's Object Window (tabs, columns, sort, drag, file drop), the Use Info dialog (three older
  names were wrong), the Region save order and what the Land loader reads eagerly.
- `ida_mwse_cs_names.md`: what MWSE's IDA database of the CS (Static's export, names only, no code or strings) says on
  the open CS questions: the report lists' functions (and a fourth, Exterior Doors; r42's base 0x6d566c is the
  NorthMarker), and every text table's writer and reader by name.
- `r43_sky.md` (R43): the weather (a region's chances, the re-roll every Hours Between Weather Changes, following the
  player's region, the crossfade), colours by time of day, the sun, stars, the moons' shared 24-day clock, rain, thunder,
  ash and blight storms, against the Preview's sky.
- `r43_script.md` (R43): the interpreter's 445 opcodes mapped to their cases (the jump table read whole), the game's
  behavior for every function the Preview runs and a line for each it does not, ranked.
- `r44_anim.md` (R44): the animation controller (three slots, the movement and idle choice, no blend, text keys by
  group kind, the playback rate), wander idles and head tracking, and the NIF loader (classes by name, X files made at
  first load, the base animation files by race and sex).
- `r44_cells.md` (R44): cell streaming (a 3x3 grid and its half ring, the loader thread, the cell buffers), what a
  plugin's CELL read keeps until the cell is activated, the reference loader's every tag (XSCL clamped 0.5-2.0, MNAM the
  blocked flag, UNAM ignored), cells behaving like exteriors, water, and LAND's textures (same-plugin LTEX only).
- `r45_ltex.md` (R45): how a LAND's VTEX finds its LTEX (its own plugin only; a miss and 0 draw the default), what
  the CS writes, and what OpenMW does.
- `r45_magic.md` (R45): every magic effect's handler (ids 0-142) and what it does, the cast flow, and the player
  controller: input, walk, run, jump and fall formulas.
- `r45_classes.md` (R45): the game's classes: the 87 NetImmerse block types (create function, size, vtable, base
  chain; NIF virtuals: Load at +0xc), the record classes' shared vtable (destructor, Load, Save, SetModified, GetId,
  CopyFrom, SetId, GetName, GetModelPath) in its two families, and the Mobile classes; r44's NIF slot order corrected.
- `r46_mwse.md` (R46): MWSE's function names by address (taken as facts), the earlier guesses they replaced, the real
  names that differ from MWSE's (to review), and MWSE addresses Ghidra has no function for.
- `r46_todo.md` (R46): answers to TODO's open questions: GetCurrentAIPackage's numbers, PlaceAtMe and PlaceItem,
  GetDetected, the guards' confronted flag and arrest approach, the jump's gravity (-627.2), Light and Night Eye, SayDone.
- `r46_classes.md` (R46): the record vtable's slots 11-81, the actor's magic list, the AI planner and its packages, the
  inventory, and the record loaders Ghidra had no function for.
- `r46_tables.md` (R46): the pointer-table search (the game and the CS keep no name-to-function tables; their pairings
  are call sites): the game's 1228 UI element id stubs, the CS's dialog procs by template and its menu commands.
- `r47_mwse_ida.md` (R47, no Ghidra): TODO's open questions against the IDA export of MWSE's database: the animation
  reference speeds' writer (`calcRootMovement`, from the NIF's root travel), the blink and talk times as head-mesh text
  keys, the head tracking's targets, the unread magic effects and weather updates by name, the jump's G, and names that
  differ from these notes.
- `r47_ida_names.md`, `r47_ida_names.tsv` (R47): MWSE's IDA names carried into the working programs by address
  (9459 unnamed functions named, 2921 of our names replaced, 349 kept), the rules, and five IDA names the review doubts.
- `r47_review.md`, `r47_review.tsv` (R47): the r30-r46 findings re-checked against MWSE's IDA names and source; verdict
  per finding (confirmed, refined, contradicted, no data), what changes in the app, and what still needs reading.
- `r48_guards.md` (R48): guards and the arrest: `MACT::isGuard` (only guards confront a bounty, correcting r42), the
  bounty-suspended byte (+0x668), the arrest walk and its end at a bounty of 0, the step-away score and its package vetoes,
  and the idle flag's writers.
- `r48_combat_stats.md` (R48): a blow reads current Strength (`calcWeaponDamage` 0x556660; a fist takes none), the hit
  roll's Sanctuary, Chameleon, Invisibility and Paralysis counters (the effect slots at +0x2f0), and Code Patch fix 40's
  fist damage confirmed as Strength/40 in the patched exe.
- `r48_harmful.md` (R48): the active-effect node's Harmful byte (+0x10, from effect flag 0x10, not 0x20), the 143-row
  counter table at 0x787950, resist slots held as whole numbers, and the head's lipsync and blink fields (+0x2e8 to +0x304).
- `r48_crimes.md` (R48): crimes, witnesses and the bounty: the crime event, `crimeWitnessed` (who witnesses, the Fight and
  disposition arithmetic), `crimeReport`, `processCrimes`, `isTargetAttackable`, and the bounty-suspended byte's writers and
  readers and its save flag bit 0x400.
- `r49_game_names.md`, `r49_game_names.tsv` (R49): Greatness7's updated ("Astra") database carried into the game program by address:
  the five confirmed MWSE mislabels fixed, a namespace audit against Astra's class names, the names new or renamed since
  r47, and 24 functions created (1099 changes, saved).
- `r49_locals.md` (R49): Astra's local variable names: where the database keeps them, what was exported, the
  `ApplyLocals.java` script's test run, and what does not transfer.
- `r49_cs_compare.md`, `r49_cs_rsrc.tsv`, `r49_cs_names.tsv`, `r49_cs_data_labels.tsv` (R49): the two Construction Set programs compared (only the resources differ: a "Resdayn Revival UI" re-skin of all 77 dialogs, 2 bitmaps, 7 icons and the version info; menus and code identical), about 11,700 functions created or named from MWSE's IDA, and the settled report lists (what puts a row in each) and dialogue export columns.
- `r50_ui.md` (R50): the game's menus and HUD (built in code, sizes of the HUD), the key map and its registry format, the
  step and slope rules, what the INI carries.
- `r50_play_research.md` (R50): the Play mode's research: the game's video player (`PlayBink`, the intro, logo and credits movies, Esc skip, what stops while one plays,
  music), the load screens (Splash choice, the 5-second cycle, the progress bar, what triggers which), then character creation (the chargen order, what each menu sets, the
  attribute, skill, health and magicka numbers, the class quiz from Morrowind.ini and its scoring) and a new game.
- `r50_stealth.md` (R50): the sneak roll's formula and callers, `canReachPosition`, the bounty per crime, witnesses (no flight
  of their own) and the potion choice's buffs.
- `r51_game_functions.md`, `r51_game_functions.tsv` (R51): the functions Astra has that the game program lacked:
  2,706 created or named at Astra's entries, 503 prototypes set, the 17 that could not be created and what was skipped.
- `r52_cs.md`, `r52_cs_data_labels.tsv` (R52): the leveled lists' drop rules and the level a dropped entry gets, a
  dropped mesh becomes the model, bitmap 234 (splash and About), every text table's columns, the Count column as a use
  count, and the IDA data labels that would name unlabeled data.
- `OPEN.md`: what is still open across these notes, by area, with the app code that depends on each and a priority
  (swept 2026-12-21; `r52_followups.md` answers what it could).
- `r52_followups.md` (R52): worn constant enchantments, StopCombat, Lock and Open, Invisibility ending, ranks not
  saved, the third-person camera and how the head takes its angles.
- `r52_anim.md` (R52): `calcRootMovement`'s two text keys (Loop Start, Loop Stop), the movement rate and the slow-down
  near a destination, the weapon rate, the AI running every frame and its timers, head tracking's ease, the ranged aim
  split over the spine, and SkipAnim.
- `r52_magic.md` (R52): Calm, Frenzy, Demoralize, Rally, Turn Undead, Soultrap, Corprus, Vampirism, Sun Damage and
  Remove Curse; the jump's fatigue cost and Acrobatics uses; what Slow Fall does to the fall speed, above 200 too.
- `r52_sky.md`: moon arc, phases and alpha, DaysPassed, wind, thunder flash, weather sounds, code defaults, Cloud Speed, snow and blizzard.
- `r54_play_skills.md` (R54): which use value each of the player's actions counts, the struck armor slot, what a
  level-up recalculates, powers' 24 hours, and lockpicks and probes.
- `r55_weapon_sounds.md` (R55): the swing, draw, put-away, miss, block and hit sounds the code plays, with their
  addresses, for Play.
- `r60_enchanted_items.md` (R60): using an enchanted item (charge, cost, Enchant), cast on strike, recharging, why worn
  constant effects do not train the player's Enchant, and the elemental shields' burn.
- `r61_stolen_goods.md` (R61): the owners a stolen kind of item is marked with, a container's one theft, offering a thing
  to whom it was stolen from, confiscation, and the locks of scripted things.
- `r62_first_person.md` (R62): where the first-person body stands, how much of the pitch it follows, and its own camera pass.
- `r63_paper_doll.md` (R63): the inventory's character picture: pose, camera by the Bounding Box, INI light, a skeleton's own shapes, clicks.
- `r65_leveled_spawns.md` (R65): how a placed leveled list becomes a creature without its marker, the pick, when it is rolled
  again, corpse and container respawn times, and which markers the game leaves out.
- `r64_maps.md` (R64): the local map's picture, what was explored, the doors', notes' and Detect marks, the world map's colors and
  the cells laid on it, the HUD's box.
- `r67_teleports.md` (R67): Mark, Recall and the Interventions, how the nearest marker is found, swinging doors in someone's
  way, who opens doors, and which cells' scripts run.
- `r68_cs_editor.md` (R68): the CS's ZNAM, a new NPC's defaults, dialog limits and what its lists take.
- `r69_open_rows.md` (R69): the open rows the app depends on most: Random, PlaceAtMe, NPC torches, Disintegrate, weather, music and
  region sounds, animation slots, the CS's LAND.
- `r70_open_rows.md` (R70): more open rows: Dispel's counters, PlayGroup's flag, tooltips, breath, the map picture, combat
  choices, skill practice, character creation.
- `r71_theft_and_stairs.md` (R71): who sees a theft, the line of sight, how actors walk over steps and along walls, and Play's two faults.
- `r72_guesses_and_rows.md` (R72): guesses left in the app and r70's unsettled rows: sight distance, moon phases, torches, PlaceAtMe, Lock,
  the legs in a swing, the ranged aim, skill books, Move, Taunt, the vanilla chargen boxes.
- `r73_reading_list.md` (R73): Static's reading list: faction reactions and guild commands, companion Share, drops, enchanting worn things, Drain's floor,
  joystick buttons, the Preferences sliders, FixMe, tcl and tm, ACSC, SPLM and item data in a save, blight disease, armor hit volume, snow, clouds.
- `r74_todo_guesses.md` (R74): the guesses TODO.md marks for Ghidra: Dispel's rolls, PlaceAtMe, PlayGroup's flags, sight, floors, the storm idle, breath,
  weapon choice, region sounds, tooltips, a new NPC in the CS.
- `r75_play_plan_and_open_rows.md` (R75): the inventory's order and tile pictures, topic colors, the other crime callers, MenuMode's list, dead scripts,
  video and load screen arguments, storm blight, landing sounds, a werewolf's activation.
- `names.tsv`: every name the project carries in Ghidra, beside the old `FUN_` name; the `_names.tsv` files are each
  pass's proposals.
- `mcp_changed_functions.txt`: the functions the Code Patch changes (read behavior in `/Morrowind.Original.exe`).
- `r56_land_blend.md` (R56): how two land textures meet: the 25-vertex patch, the one neighbor it takes and the vertex
  alphas for every case, across cells, in the Construction Set, and against OpenMW's blend maps.
- `r59_text_tables.md` (R59): the CS's text tables read in full: the File menu's commands and file names, how each row is
  read back, what is checked and what is refused, and dialogue's columns corrected (`r52_cs.md` 4, `r49_cs_compare.md` 4.2).
- `r57_names.md`, `r57_names.tsv` (R57): 2,945 names written for unnamed functions and globals in both programs, how each
  group was reached, the suspected mislabels, and where the game's own code ends.
- `r58_menus.md` (R58): every menu's element tree with its sizes, paddings, colors and pictures, the two frames and the
  shared parts, the font files, and what `[MenuStates]`' numbers mean.
- `r58_open.md` (R58): open game questions read in the exe: the potion gap clock, where a summon lands, Reflect and Absorption,
  recasts, chameleon's alpha, the third-person pivot, Hello, wander, the owned bed, lava, container respawn, recharge; the walk
  back after a fight, projectiles and water, small combat rows, NoSorter, TryArchiveFirst; the verdicts on r57's suspected
  mislabels; Touch, StopSound, swim footsteps, UV sets, the REPLACE mode, the depth test, Random under 256, movies and the retail INI.
- `PLAN.md`: where Ghidra checks Wraithguard next.
- `r52_dialogue.md` (R52): dialogue at run time for Play: the filter and every function condition, the disposition formula, the window, result scripts, Choice and Goodbye, voice lines and lip sync.
- `r66_books.md` (R66): the text macros, book markup, the book, scroll and journal windows, the journal's date line.
- `r52_services.md` (R52): the game's barter price, haggling and persuasion formulas, training, travel, spell, repair, spellmaking and enchanting prices.
