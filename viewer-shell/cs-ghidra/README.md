# cs-ghidra

Notes from reading `TES Construction Set.exe` (the CS) and `Morrowind.exe` in Ghidra. Read only; facts in our own
words, no code taken. `METHOD.md` says how to ask Ghidra.

The notes were written round by round (q1 to q7, r1 to r75, r77, r79, r81, r83, r85, r86, r87, r88, r89, r90, r91, r92, r93, r95, r97, r99, r101, r103, r104, r105, r106, r107, r108, r109, r110, r111, r112, r113, r114, r115, r116, r117, r118, r119, r120, r121, r122, r123, r124, r125, r126, r127, r128, r129, r130, r131, r132). On 2026-12-23 they were consolidated by subject: the
topic files below hold what is known now, with every later correction applied. The round notes themselves are kept
unchanged in `archive/`, so nothing is lost and every older citation still resolves there.

## How to read it

- **By subject:** the topic files below are the main read. Each is laid out like a spec, in numbered sections.
- **Each fact** ends with `[status; sources]`. Status is `settled` (read in the program, high confidence), `corrected`
  (a later round overturned an earlier claim; the fact given is the current one and the tag names what it replaced) or
  `open` (medium or low confidence, inferred, or unread). A source like `r58_open §7` is section 7 of
  `archive/r58_open.md`; each section ends with links to the round notes it draws on. Addresses are given with each
  fact. "The game" is `/Morrowind.Original.exe` (unpatched) unless `/Morrowind.exe` (the Code Patch build) is named.
- **By address:** `names.tsv` is the address index: every name the project carries in Ghidra, beside the old `FUN_`
  name, and in its last column (`topic`) the topic files that mention that address, most mentions first (`-` for none). The column
  matches by address alone, so check the program in the topic file.
- **By Wraithguard code:** `BY_MODULE.md` lists each file of the app that cites these notes, with links to the topic
  sections that hold the facts it relies on.
- **Open questions:** `OPEN.md`, by topic, with the code that depends on each.

## Topic files

- `records_and_files.md`: the plugin file layer and header, record classes and their virtual slots, how the CS saves
  a plugin, deleted records, CELL records and references, moved references and a later plugin's partial record
  (Phase 2b), ZNAM, LAND, LTEX and VTEX, path grid records, load-time repairs and the CS's load messages, game settings
  as data, save games.
- `world_and_cells.md`: cells and their flags, the loaded grid and cell streaming, references in a loaded cell, which
  references' scripts run, interior and exterior, water level, land, doors.
- `script_compiler.md`: the CS's script compiler: lines and words, the keyword and function tables, blocks and limits,
  locals, statement arguments, expressions, how a word resolves to a variable or an id, `ref->` and `ref.var`, the
  compiled encoding.
- `script_runtime.md`: the game's script interpreter: run-time errors, expressions, control flow, variables, the
  executing reference, which scripts run each frame, global scripts, events and flags, and every function at run time.
- `dialogue_and_journal.md`: conditions as stored, Matching IDs, the order of responses, the filter, disposition,
  greetings and the dialogue window, hyperlinks, result scripts, Choice and Goodbye, voice lines and lip sync, the
  journal, books and text macros.
- `ai_and_actors.md`: actor fields and flags, the AI tick and packages, wander and idles, greeting, the target scan,
  what starts a fight, allies, fleeing, the re-decision pulse, going back to a post, actor speeds.
- `combat.md`: who fights whom, the combat loop, attack types, hit chance, block, damage, knockdown and knockout,
  death, fatigue, wear, strafing, drawing, the AI's choice of weapon, spell, potion or flight, ranged weapons.
- `crime_and_stealth.md`: the crime event and where crimes are made, witnesses, the report, the bounty, guards and the
  arrest, the arrest dialogue, the fine and jail, stolen goods and confiscation, sneaking and detection.
- `magic.md`: the cast flow, range and area, how an effect lands, resistances, every effect (ids 0-142), summons and
  bound items, teleport spells, abilities, diseases and curses, enchanted items.
- `player_and_progress.md`: the player controller, speeds, the jump, gravity and falling, swimming, the cameras, skill
  use values, level-up, rest and wait, powers, character creation.
- `items_services_and_lists.md`: inventories and equipment, the NPC auto-equip, torches, prices and haggling,
  persuasion, training, travel, spells, repair, spellmaking and enchanting services, leveled lists and spawns,
  containers, locks, lockpicks and probes.
- `animation_and_nif.md`: NIF versions and the reader, NetImmerse classes, loading a model, draw order, animation
  files and skeletons, groups and text keys, the animation controller and its slots, playback rate, head tracking,
  blink and lip sync, the first-person body, the paper doll's model.
- `sky_weather_and_render.md`: field of view, the weather manager, choosing and changing the weather, colours by time
  of day, sun, stars, moons, clouds, fog, underwater, wind and precipitation, the water plane, how a shape is drawn,
  Chameleon's alpha.
- `ui_menus_and_video.md`: how menus are built, layout rules, colors and fonts, `[MenuStates]`, the HUD, messages and
  tooltips, Menu Mode's windows, maps, book, scroll and journal windows, load screens, Bink videos, keys and settings.
- `sound.md`: sound records, volumes, footsteps and animation sound keys, fight, magic and voice sounds, script sound
  commands, doors and items, weather and water, music and sound during movies.
- `cs_editor.md`: the CS's own tools: its two builds and their resources, record dialogs' limits and clamps, dialog
  layouts, what the CS and the game accept (Verify's basis), the render window, path grid mode, the landscape brush,
  Preferences, the Object Window, Use Info and the reports, the text tables.
- `code_patch.md`: the Morrowind Code Patch: the two programs and their byte comparison, how the patch edits code, and
  each fix by subsystem with the functions it changes (all of them in `mcp_fixes.tsv`, read from one exe per fix).
- `ghidra_project_names.md`: the Ghidra project: naming rules and passes, how much of each program is named, address
  maps, classes and tables, data labels, names found wrong, the r47 review, and every name table in this folder.

## Other files

- `METHOD.md`: how a research pass reaches Ghidra (its HTTP endpoints, the rules, facts already settled).
- `PLAN.md`: where Ghidra checks Wraithguard next (written 2026-12-07; its rows cite the round notes in `archive/`).
- `OPEN.md`: the open questions, by topic.
- `BY_MODULE.md`: Wraithguard's code files and the topic sections each relies on.
- `PARITY_LEDGER.tsv`: one row per function or rule of Morrowind.exe with whether Play matches it (`matches`,
  `differs`, `guess`, `not_ported`, `out_of_scope`, or empty with the note `unread`); `PARITY.md` is the report
  `tools/parity.py` writes from it (counts by status and topic, the share matched, and the open guesses in `TODO.md`
  and rows in `OPEN.md`). Run `python3 tools/parity.py` after changing the ledger; `--check` validates it (CI runs it).
- `names.tsv` and the other `.tsv` and `.txt` tables: data, unchanged in place (`ghidra_project_names.md` section 10
  says what each holds). `r1_signatures.tsv` feeds `tools/gen_cs_slots.py`.
- `archive/`: every round note as it was written, and `archive/README.md`, the old index of the rounds (what each round
  covered). `archive/OPEN-2026-12-21.md` is the earlier open list with its Settled by column.

## A new research round

Write the round's note as before (`rNN_<subject>.md`, as `METHOD.md` says) into `archive/`, then fold what it settles
into the topic files with its tags (a fact it overturns becomes `corrected`), move what it leaves open into `OPEN.md`,
and add any new names to `names.tsv`.
