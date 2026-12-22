# Play mode plan

Goal: a **Play** page beside Editor, Land and the rest, where the Cell Preview becomes a game you can walk around in:
the game's controls, its menus and dialogue, its AI and scripts running as the Preview already runs them (Static,
2026-12-21: "Preview has no dialogue ... we should prob have a 'Play' mode at the top like Editor etc. that we give
the game's controls in and run AI and scripts, we are so close to having an accurate game engine we may as well push to
see if we can do it").

This is a plan only. No code has changed. Facts come from the Ghidra notes in `viewer-shell/cs-ghidra/` (read in
`Morrowind.exe`, checked against MWSE's IDA names, `r47_review.md`); never game assets or text copied, never code taken.

## 1. Goal and scope

**What Play is.** A mode of the Cell Preview page, entered the way Editor is (`WgEditor.enter` / `leave`, the
`wgEditMode` body class, `#btnEditor`; the page names live in `GUI_PAGES` in `94_wg_mcp.js`). Play would be
`wgPlayMode` with `#btnPlay`, a `WgPlay` object in new files `95_wg_play*.js`, and it shares the Preview's cell, scene,
Scripts panel state and actors. Leaving Play returns to the Preview with nothing written to any plugin.

**What you can do in Play (target):**

- Pick a start: a cell and a spot (a door, the last Editor selection, a marker), or later a save's position
  (`walk_player_from_save`, `dialogue_state_from_save` already read a save's player, globals and journal).
- Spawn a player actor: race, sex, class, birthsign, attributes and skills picked on a form, or taken from a save, or a
  preset. The Preview's walk body already takes stats as sliders, a preset or a save.
- First or third person; the game's controls: move, strafe, jump, sneak, run (and always-run), activate, attack (hold
  for strength), cast, ready weapon / magic / hand to hand, use quick keys, journal / inventory / map / magic menus,
  rest / wait, and the game's own key and mouse settings (names from Morrowind.ini's `[Input]` / the game's key table).
- AI and scripts as the Preview runs them: `77_wg_ai.js`, `73_wg_scripts.js`, `92_wg_combat.js`, `93_wg_magic.js`, with
  the player now a real actor that things happen to (greeted, attacked, arrested, robbed of nothing yet).

**Out of scope at first** (each is a later phase or a "no"):

- Writing saves. Play reads a save; it never writes one (a written save is a file a person could load into the real
  game, and the Preview's state is not the game's whole state).
- Multiplayer, networking, controllers beyond what `49_wg_gamepad.js` already does.
- The main menu's options screens.
- Exact frame timing, rendering parity with the game's fixed-function look (the Preview's renderer is its own).
- Lua UI mods in the first phases (see 5.3).

**Which rules, Morrowind or OpenMW.** The app serves both: the Preview follows OpenMW's data rules (load order,
`openmw.cfg`, `game_settings` for the fGMSTs) and uses the original exe's behavior where Ghidra found it and the
Preview already adopted it (the notes, then the Code Patch switches in `19_wg_codepatch.js`). Play keeps that split and
says so on screen:

| Area | Follows | Why |
|---|---|---|
| Load order, loose files, GMSTs, leveled lists, cell data | OpenMW's reader | what the app already loads |
| Walk speeds, jump (OpenMW's formula, `71_wg_walk.js`), strafe 3/4 | OpenMW, checked against the exe | both agree to within the notes |
| Combat, magic, AI packages, guards, crime | the exe (r39 to r48 notes) | the Preview already follows the exe |
| Dialogue filters and response order | the exe (r14, q3_q6) | the Editor's In game tab already does |
| Menus, HUD, journal text | the exe's menus (see section 2.6) | Static's call: the game's layouts |
| Mods with OpenMW Lua | OpenMW (`74_wg_lua.js`) | only when Static opts in (5.3) |

A setting, "Rules: Morrowind / OpenMW", can later pick per area (the Code Patch switches are the model). The first
cut ships one choice per row of this table.

## 2. What exists, and what is missing

The Preview already has a walking body, actors with AI and combat, a scripts interpreter with game state, sound,
weather, and an Editor-side dialogue stand-in. What it lacks is the player as an actor, a HUD, any menus, and the
glue. Numbers in parentheses are read from the notes.

### 2.1 Input and player controller

- Exists: `R.walkBody` (`06_gl.js`) with the first-person walking camera; `71_wg_walk.js` (`WgWalk`): speeds from
  GMSTs and stats, jump, fall damage, swimming, levitate, Water Walking, Slow Fall, encumbrance, footsteps, save-read
  stats. `49_wg_gamepad.js` for pads. `69_wg_keys.js` and `50_wg_editor_keys.js` for the app's own key table.
- Missing: a game key map (the game's names, rebinding), mouse look settings, attack by holding the button, the
  quick keys and the ready-state key chords, auto-run, and the player as an entry in `S.actors` (`'player'` exists as a
  key in `92_wg_combat.js` and `73_wg_scripts.js`, as a stand-in; it has no inventory, equipment, stats object or
  effect slots of its own in the way an NPC has).
- Accuracy: high for movement (settled in r16 5, r26 8; the exe's integrator is inference at medium for the strafe
  axis). The key table is data the exe binds by call sites (r46_tables: no function table exists), so key names come
  from the INI, not from Ghidra.
- Research: none for movement. (The Preview's greeting gate is already the exe's: `77_wg_ai.js` head, r8, r9 `helloPick`.) For attack-hold strength and the swing-to-damage tie, `r48_combat_stats.md` and
  `0x5568f0` (the weapon hit path) already give the damage side; the draw of the bow by hold time needs a read.
- Confidence: high (movement), medium (input details).

### 2.2 Camera

- Exists: the walking camera, an orbit camera, the Editor's cameras, head bob none.
- Missing: third person with the game's camera rules (distance, collision with walls, auto-zoom), the "look" key
  that turns the camera without the body, a headbob / bone-attached first-person view (the game shows the player's
  arms; the Preview shows nothing for the player body).
- Accuracy: medium. The game's third-person camera distance and its smoothing constants are not in the notes.
- Research: Ghidra read of the camera class (find with `r44_anim`'s names and MWSE's `PlayerCamera` / `WorldController`
  names in `ida_mwse_cs_names.md` / `r47_ida_names.md`): third-person distance, zoom step, collision, first-person
  arm model, the sneak camera drop.
- Confidence: medium.

### 2.3 Collision and movement physics

- Exists: collision against `RootCollisionNode` or drawn triangles (`collision_bundle`), actors as cylinders, gravity
  627.2 (r26 8), terminal fall speed, water depth, Slow Fall, fall damage by the exe's rule (r45_magic 5.3). `physcore`
  (Rapier) is for the Editor's drop tool only; the walk body has its own integrator. A grep of `71_wg_walk.js` and `06_gl.js`
  finds no slope limit or step height rule, so the ground test is probably the plain collision shape (to confirm in P1).
- Missing: slope and step rules checked against the exe; sliding along walls; pushing out of actors; doors that block
  until open; collision with the rotating door swing; a stuck-in-geometry recovery; swim surface transitions.
- Accuracy: medium-high is enough. OpenMW's own rules are the stand-in until the exe is read (not looked up here). Players notice a wrong slope limit at once; they do not notice a few
  units of step height.
- Research (one Ghidra pass): the exe's walk integrator around `0x541ca0` and its neighbors (the jump and strafe
  were read; the ground test, slope limit and step height were not): `MACT` move / `slideMove` style functions in
  `r47_ida_names.md`.
- Confidence: medium.

### 2.4 Activation (doors, containers, items, NPCs)

- Exists: Activate on a script's `Activate` command, `OnActivate` in scripts (`73_wg_scripts.js`, `EXPR.onactivate`),
  hover highlight (a greeting shown as gold), the Editor's pick of a reference, door data (teleport targets, locks and
  traps in `46_wg_tfh.js`), a lock's rule (r44_cells), cell change with `coc` / `cow`.
- Missing: the activate ray (reach from the player's head: the game's `fActivateDistance` family, which the notes may
  not carry: check `game_settings`), the crosshair tooltip (name, value, weight, "Locked" lines, owner / steal flag),
  opening a container's menu, picking up an item (the "take" and the theft rule), opening and closing a plain door
  (the swing, the sound ids), a teleport door's cell change with the player's position, a trap trigger, a key and
  a lockpick / probe use.
- Accuracy: high for who may open what (r44 2.3 has lock, trap, soul, charge, health, door); medium for tooltip layout.
- Research: the activation order (a script's OnActivate first, then the default action) and the theft / owner
  rules around `crimeWitnessed` (`0x530fb0`, r48 2.4); reach distance constants.
- Confidence: high (rules), medium (the tooltip).

### 2.5 Dialogue (the main gap)

- Exists, in the Editor: the Dialogue window (`50_wg_editor_dialogue.js`) and its views (`52_wg_dialogue_views.js`,
  `WgDial`): the **In game** tab (`play`) rehearses the game's window with an NPC picked: the greeting, the topics the
  speaker answers (speaker conditions: id, race, class, faction, rank, sex, cell), the line the engine would pick for
  each (the order and the failing filter from r14 2), hyperlinked words (r14 3), Choice buttons, with the player's
  race, faction, rank, level and sex, and the shared game state (globals, quest indexes) from the Scripts panel. The
  call is `editDialoguePlay` (Rust, `cellviewer/commands.rs`) with `{speaker, topic, choice, cell, disposition, strict,
  state}`. `forActor(tag, id)` and `greetFrom(id)` open it for one actor, and `ForceGreeting` already routes there
  (`73_wg_scripts.js:975`). `ori_dialogue` and `dialogue_state_from_save` exist on the Rust side.
- The Preview itself has none: a guard's arrest "opens" the dialogue, which counts as dismissed without a choice (the
  guard attacks on the next frame); the Scripts panel's Resist Arrest and a bounty of 0 act while the guard walks up,
  as a stand-in (CHANGELOG 5.0.10, `73_wg_scripts.js:1477`).
- Missing in Play:
  1. The window as a game menu inside the scene (not an Editor dock): the speaker's name and portrait line, the topic
     list with colors for new topics (the game greys topics already heard and keeps a hyperlink color), the text pane
     with highlighted words, the Goodbye button, the services row (Barter, Persuasion, Training, Travel, Spells, Repair,
     Enchanting, Companion Share) shown by the speaker's class services flags (what flags a service: NPC AIDT
     services bits, plus travel destinations, training skills; names are in r14 / r45_classes / q3_q6).
  2. The speaker's turn to face the player, the camera zoom on the face, the head's lip sync (the notes: the blink
     and talk morph times, +0x2ec to +0x304 in r47_mwse_ida 3) and the voice line file (the INFO's Sound, played as a
     sound file: `sound_file` already reads them).
  3. The result script running for real: the INFO's result runs through the same interpreter (`73_wg_scripts.js`),
     including `Journal`, `AddTopic`, `Choice`, `Goodbye`, `ForceGreeting`, `ModDisposition`, `StartCombat`,
     `AIFollow` and the others (in `EXPR` / the command table at line 118). The In game tab already does a subset, so
     Play reuses it by making the engine one object both call (see 4, P2).
  4. The journal: AddTopic and quest index updates showing "Your journal has been updated" and the quest log;
     `journal` and `setjournalindex` are in the interpreter (`73_wg_scripts.js:957`); the quest names and entry text are
     the INFO's. The game's rules for duplicates and names are in r14 4. The entry text is read when an index is raised
     (`play_journal`, `95_wg_play_books.js`, duet plan 07).
  5. Disposition: the player's Personality, faction reaction and race terms beyond the base are still open in the
     Preview (TODO, "the disposition terms beyond the base"), and Persuasion's rules (Admire, Intimidate, Taunt,
     Bribe) and its outcome need the exe's formulas: `r16 1a` has a default disposition; the persuasion formulas have
     not been read for the Preview.
  6. Services as windows: Barter (price formula; the NPC's gold and re-stock), Training (skill cost, cap by the
     trainer's own skill, 5 per day), Travel (silt strider and boat destinations, the cost, the fade and the time that
     passes), Spellmaking and Enchanting (later), Repair (the NPC's `fRepairAmount` terms), Spell buying.
- Accuracy: high for filters and order (settled r14, q3_q6, and the In game tab already matches them), medium for
  disposition and barter until read, high for travel when read.
- Research (Ghidra agents, by game functions): the dialogue window's topic
  list builder and its "heard" colors, the response run (`runResult` in the script runtime, r43), the persuasion and
  barter formula functions (names from MWSE: `MobilePlayer`-side `calculateBarter` style names are in
  `r47_ida_names.md`; search `Barter`, `Persuasion`, `Training`, `Travel`, `Repair` in that file and in `names.tsv`
  before asking Ghidra), the disposition modifier function, the journal entry's name and its date stamp.
- Confidence: high for the window and flow; medium for the service math until read.

### 2.6 Menus and HUD

- Exists: toasts, `55_wg_messages.js` (`wgMessage`-style boxes for the app, not the game's), the Lua UI shell
  (`75_wg_luaui.js`) for OpenMW Lua, the Editor's panels.
- The game's menus are known by name: `r46_tables.md` Table A lists **1228 UI element id stubs** in
  `0x593a40-0x64c150`, one per element, grouped by menu (InterfaceManager, MenuAlchemy, ..., PartTextSelect), each
  pairing an element name string with `ui_registerID` (`0x58df10`). That gives every menu's element names and their
  grouping, not their layouts, positions or colors. Layouts come from the game's own menu data files (the game reads
  them as data, they are the user's install, not ours).
- Missing: the whole HUD (health, magicka, fatigue bars, the effects row, the weapon / magic icons, the compass-less
  minimap, a crosshair, messages, the sneak and "in combat" cues); every menu (Inventory, Magic, Map, Stats, Journal,
  Dialogue window, Container, Barter, Spellmaking, Enchanting, Alchemy, Repair, Rest, Training, Travel, MessageBox /
  MenuDialog with `MessageBox` buttons, Options, Console); the game's tooltip system; drag and drop of items.
- Two ways, Static's call (5.1):
  - **A. the app's own style:** the menus built from `wgEl` widgets like the rest of the app, with the game's
    element names and content rules. Fast, readable, themeable (`19_wg_themes.js`), wrong-looking beside the game.
  - **B. the game's layouts:** read each menu's layout from the install's UI data (the menu resource the game loads;
    where it lives and its format are a research item) and draw it in a canvas / DOM layer with the install's own
    textures and fonts. Accurate, bigger, legal (the user's own data at runtime; nothing shipped).
  Recommendation: A for P1 to P3 (HUD, dialogue, messages), then B for the inventory, magic and journal if Static wants
  the game's look. Build the menu code so the layout is data (a table of element name, kind, rect, text), so B swaps
  in later.
- Research: (a) the menu file format and where the exe finds it; (b) the HUD element rects and the bar colors; (c)
  the inventory's sort and filter rules (the game's sort order is documented in OpenMW's behavior; the exe's own
  comparator is unread); (d) the tooltip lines for each item type (the game's value / weight / condition lines).
- Accuracy: medium for look; high for content rules (cost, weight, damage numbers: all computed by the Preview's
  engine already).
- Confidence: medium.

### 2.7 Combat and magic for the player

- Exists: NPC and creature melee, bows with the arrow lead, spells, wear, draw and sheathe, resistances, Absorb, the
  healing and buff choice, potions, summons, Bound items, OnKnockout / OnMurder, constant enchantments, the hostile gate
  (r40_combat 4.3), the damage function reading current Strength (CHANGELOG 5.0.10). `92_wg_combat.js` says critical
  strikes on an unaware target and difficulty are "not modeled" and are "the player's only (r39 1)".
- Missing for the player: the player's own attack (the swing, the hit roll against a target in front, the strength
  from the hold, fatigue cost, the weapon's reach), the critical strike, the difficulty slider, the player casting from
  the magic menu (cost, skill check chance, the cast animation time, the fizzle, spell effects on the player),
  using a potion, equipping from the inventory, taking damage (hit stagger, knockdown, death and the death screen),
  skill use (the skill gain per use and level-up: the notes may have the experience formula: check `r45_classes`),
  encumbrance from the real inventory, hunger-less rest.
- Accuracy: high where the Preview's NPC code is the same function (the hit roll, the damage, the magic effects all
  run on any actor); medium for skill gain until read.
- Research: skill advancement (`progressSkill`-style names in `r47_ida_names.md`), level-up and attribute multipliers,
  the player's attack input to hit event timing (text keys "Hit" in the animation, r44_anim).
- Answered from MWSE, OpenMW and UESP, to confirm in Ghidra (2026-12-21): `cs-ghidra/r52_rest_level.md` 4-5 (skill
  experience, the increase and its counters, the level-up menu, the bonus table and picture, 17 checks listed).
- Confidence: medium-high.

### 2.8 Crime, bounty and guards

- Exists: guards confront and arrest by the game's rule (`r48_guards.md`, 5.0.10): the confront weighting, the arrest
  walk (mode 9), the crime-pursuit branch, the bounty-suspended byte, Resist Arrest as a panel button, `pcBountySuspended`.
- Missing: crimes themselves: `crimeWitnessed` (`0x530fb0`) collects witnesses; `crimeReport` (`0x521eb0`) and
  `processCrimes` (`0x522040`) are named but their arithmetic is not read (TODO). Theft, assault, murder, trespass,
  lockpicking, breaking things, and the owner / faction reactions to each. The arrest dialogue itself (Go to jail, Pay
  fine, Resist arrest, Go to jail time passing and the skill loss).
- Research: read `crimeReport` and `processCrimes` first (the TODO already asks); `isTargetAttackable`; the jail
  outcomes (days served, skill loss, item confiscation: where the stolen items go).
- Confidence: medium (named, not read).

### 2.9 Stealth and detection

- Exists: the 1 s look as the game's chooser (r42_fight), Chameleon, Invisibility, Sanctuary in the hit roll, werewolf
  rules. TODO says the "sneak roll in its notice test" and the "look's same-cell gate for interiors" are not modeled.
- Missing: the sneak roll (the player's Sneak skill, the distance, the NPC's Sneak / Willpower terms, the "in sight"
  cone), the sneak attack bonus, the pickpocket-free "being noticed" cue, sound-based detection (footstep
  noise, `fSneakNoiseMult` family).
- Research: the notice test in `aiScanForTargets` (`0x558bc0`, r47_mwse_ida 2) and the sneak terms.
- Confidence: medium.

### 2.10 Time, rest and wait

- Exists: `state:{day, month, year}` in the scripts, the sky and weather clock (`25_sky.js`, r43_sky), the Preview's
  time controls for the sky.
- Missing: the game's time scale (timescale global), the rest menu (the rule that you cannot rest with enemies near,
  in an owned bed, in water; the health / magicka restore per hour; random encounters), wait, the hour-by-hour AI
  schedule (Travel and Wander packages' time windows are in the AI), magic effect expiry on wait, scripts' `GetSecondsPassed`
  with a real frame time.
- Research: the rest function (find `Rest` in `r47_ida_names.md`), the restore formulas per hour, the "you cannot
  rest here" test, the random encounter spawn.
- Answered from MWSE, OpenMW and UESP, to confirm in Ghidra (2026-12-21): `cs-ghidra/r52_rest_level.md` 1-3 (the
  addresses, the checks, the hourly pass, recovery, the interruption roll and spawn, level-up after a sleep).
- Confidence: medium.

### 2.11 Cell transitions and exterior streaming

- Exists: the Preview loads a cell or an exterior grid, `r44_cells` 1.1 gives "what is loaded around the player" and
  1.4 when a cell leaves; `57_wg_distant.js` and `58_wg_distant_objects.js` for distant land; `coc` / `cow` in scripts.
- Missing: moving the player across exterior cell borders without a reload (loading the new row of cells and dropping
  the far row at the game's radius), going through a door with the fade and the new cell's scripts started,
  actors following through the door (a follower follows, an enemy chasing can follow), persistent references that
  move between cells, "cell changed" script events (`EXPR.cellchanged` exists), the load time budget, the memory use.
- Accuracy: high on rules (r44 1.x), the performance is the risk (see 5.4).
- Research: r44 1.1 / 1.4 already read; whether following actors cross doors (the follow package's door rule).
- Confidence: high on rules, medium on performance.

### 2.12 Leveled lists and spawn

- Exists: the Preview resolves leveled lists for the Editor's In game view and for containers' preview (grep
  `leveled` in `17_cell.js` / `46_wg_tfh.js`); r45 (classes), the CS's leveled list rules in r42.
- Missing: the game's roll at cell load for leveled creatures and items (the level cap rule, "calculate from all
  levels <= player's level", chance none), re-roll on respawn (the game's respawn time in `fCorpseRespawnDelay` and
  the container respawn), based on the real player level.
- Research: the leveled list pick function (find `LeveledList` in the IDA names), exact order of the random call
  (matters only if exact random sequences matter: they do not; the distribution does).
- Confidence: high for the distribution.

### 2.13 Save and load (read first)

- Exists: `list_saves` / `save_check` in the MCP server, `walk_player_from_save`, `dialogue_state_from_save`, and
  `73_wg_scripts.js:2338` ("A save's game: its globals, its journal and what the player carries"), the CS notes q1_save.
- Done (2026-12-21): a Morrowind save's cell and position (the player's `REFR` `DATA`, the cell's name from `GAME`, an
  exterior placed by the grid under the position), skills, attributes and fatigue (`REFR` `CHRD`, `ACDT`), what the player
  carries and has equipped (`NPCC` `PlayerSaveGame`: `NPCO`, `WIDX`), on the start form's From a save
  (`toolscore::save_ess`; the fork's `SAVES.md` has the layouts), and since then the spells, powers and abilities the
  player knows (the changed `player` record's `NPCS`), the charges of enchanted items and what was stolen from whom.
- Missing: the changed references (a save holds the changed state of each cell: moved, deleted, owner, inventory, dead
  actors), active effects, the factions and ranks (partly there), the time and weather, and an
  OpenMW save's place and equipped slots. Writing is out of scope (2, "Out of scope").
- Research: `q1_save.md` first; which record types a save carries for a cell's changes (the notes' r44 2.x
  reference loader "also reads savegame subrecords").
- Confidence: medium; saves are the long pole (see P5).

## 3. Missing pieces: accuracy, research and confidence (summary)

| Piece | How accurate | Notes that answer it | Research still needed (game functions / menus) | Confidence |
|---|---|---|---|---|
| Walk, jump, swim, fall | high | r16 5, r26 8, r45_magic 5 | slope, step, ground test near `0x541ca0` | high |
| Player actor object | high | r40_combat, r47_review (effect slots at +0x2f0) | the player's own record layout; `MobilePlayer` fields | medium-high |
| Camera (first, third) | medium | none | camera class distances, zoom, arm model | medium |
| Activation, tooltip | high / medium | r44 2.3, r48 2.4 | reach distance, tooltip lines, take / steal rule | medium-high |
| Dialogue window and flow | high | r14, q3_q6, In game tab | topic colors, run-result order (the `Hello` gate is done: r8, r9) | high |
| Services (Barter, Persuasion, Training, Travel, Repair) | medium until read | r45_classes (services flags) | barter and persuasion formulas, training cost, travel fare and time, repair | medium |
| HUD and menus | medium look, high content | r46_tables Table A (1228 element ids) | the menu layout file, the HUD rects, sort and filter rules | medium |
| Player combat and magic | high where shared | r39, r40, r48_combat_stats | player attack input, skill gain, level up, cast fail | medium-high |
| Crime and bounty | medium | r16 1c, r48 2.4 | `crimeReport` 0x521eb0, `processCrimes` 0x522040, jail | medium |
| Stealth | medium | r42_fight | sneak roll in `aiScanForTargets` 0x558bc0 | medium |
| Rest and wait | medium | r43_sky | the rest function and its restore formulas | medium |
| Cell transitions and streaming | high rules | r44 1.1, 1.4 | followers through doors | high / medium |
| Leveled lists | high | r42, r45 | the level cap rule, respawn | high |
| Save read | medium | q1_save, r44 2 | cell-change records in a save | medium |

Rule for research: an agent reads the function, writes a note (`r49_*.md` onward, facts with addresses and a confidence),
and a later pass acts on it in the Preview. Names come from `names.tsv` and `r47_ida_names.tsv` first (MWSE's names take
priority, Static's rule in `r47_review.md`).

## 4. Phases

Each phase is small and shippable by itself. Play is behind an opt-in switch (Setup or Tools: "Play mode (experimental)")
until P2 is done.

### P1: Walk around

Status (2026-12-21): in: the tab and its Setup switch, the start form, the player actor, the game's default key map
(`cs-ghidra/r50_ui.md` 5: keys are in the Windows registry, not Morrowind.ini), first and third person, the 32 unit step
and 46 degree slope (r50 6), the health / magicka / fatigue bars, the kept globals and journal. Menu and HUD layouts
are built in the exe's code, not in data files (r50 1); the install supplies art, fonts and colors. Door and teleport
changes show the loading bar with a one second fade, not a splash image (`cs-ghidra/r50_play_research.md` 2.4).
Teleport doors are in too (Activate on the door within reach, its tooltip, fade, loading bar, the door marker).
Since done: locks, keys and traps set by plugins and a load door's open sound (`cs-ghidra/r52_misc.md` 9), the crosshair
and compass art, the game's message timing, and the third-person camera's pivot at race height x 124.

Deliverables:

- The Play page: `#btnPlay` beside `#btnEditor`, `WgPlay.enter / leave`, `wgPlayMode` body class, entry in
  `GUI_PAGES` and `page()` of `94_wg_mcp.js`, and the palette (`85_wg_palette.js`) command.
- A start form: cell (searchable, from the Preview's cell list), spot (a door, a marker, the Editor's selection, or
  "x y z"), race / sex / class / stats (preset or sliders), first / third person.
- The player actor: one object in `S.actors` ('player') with inventory, equipment, stats and effects, so combat, magic
  and scripts address it as they address an NPC. Move `WgWalk`'s stats under it.
- Controls: the game's key map and mouse look; pointer lock; Esc opens a pause card.
  In (2026-12-22): the mouse looks with no button held (`freeLook`; the shell hides and re-centers the pointer, the
  browser's lock only where there is no shell); Esc lets the pointer go instead of a pause card. Left: the game's
  sensitivity and inverted mouse settings.
- Collision and gravity as now, plus the slope and step rules (after the Ghidra pass).
- Doors: activate a door, swing or teleport, fade, new cell loaded (interiors first, then exterior border streaming).
- HUD: health, magicka and fatigue bars, crosshair and a message line (the app's own style, A in 2.6). Since done in the
  game's art (B): the crosshair, the compass arrow and its frame, the sneak icon. The sneak icon shows while unnoticed
  (OpenMW's rule, `fSneakUseDelay` 1 s and `fSneakUseDist` 500; the exe's timer is untraced).
- AI and scripts start with the cell; the player is a target and a witness.

Tests (ui/tests patterns: `boot.js`, node tests with fixtures in `ui/tests/fixture`, `vis_controller.test.js`): a test
that enters and leaves Play without a leftover body class; the key map's default table; the controller step with a fake
floor (a node test of `WgWalk`'s existing speeds; add slope and step cases); a door's cell-change plan (pure function:
door ref in, target cell and position out; use the fixture's doors); a bars test that the HUD reads the player's
stats. A golden of the start form's defaults.

Acceptance, "matches the game when": the player's walk, run, sneak, jump heights and fall damage numbers equal the
notes' (r16 5, r45_magic 5) for a set of stat presets; a door goes where the door record says, with the cell's
position; the HUD bars match the player's stats; no console errors loading Seyda Neen and Balmora.

Research tasks (Ghidra): slope / step / ground test near `0x541ca0`; the camera's distance constants; the door
swing time and the sounds ids; the activate distance.

### P2: Activation and the dialogue window

Status (2026-12-21): in: the shared engine's game mode (`editDialoguePlay` with `state.game`, `editcore`
`dialogue_game.rs`); the window (`95_wg_play_talk.js`, `WgTalk`: Activate on an actor, ForceGreeting, the arrest; the
greeting, topics the player knows, links that teach, Choice, Goodbye, the disposition bar, the services listed); result
scripts through `73_wg_scripts.js` with the speaker's locals; the arrest from the data and jail; voice lines (Hello,
Idle, Hit, Attack, Flee) through `editDialoguePlay`'s `voice`; the lip sync level. The Persuasion, Barter, Training, Travel, Spells and Repair windows are in (`95_wg_play_services.js`, P5). Next: the other services' windows, the
journal menu, the head's talk keys for lip sync. The Editor's In game tab keeps its own call (`52_wg_dialogue_views.js`);
both ask the same engine.

Deliverables:

- The crosshair tooltip and activate: items (take, with the theft rule left as a log line until P3), containers (a
  plain list menu), doors, NPCs.
- The game's dialogue window as a Play menu: greeting, topics (new and heard colors), hyperlinks, Choice, Goodbye,
  the speaker turning to the player, the voice line file played, the result script run through the real interpreter
  (Journal, AddTopic, ModDisposition, ForceGreeting, Choice, StartCombat, AIFollow).
- One dialogue engine for both: pull the In game tab's call (`editDialoguePlay`) and state handling out of
  `52_wg_dialogue_views.js` into a `WgDialogue` object that Play and the Editor both use; the Editor's tab keeps
  working unchanged.
- The journal menu (a list of quests with entries, the index and the date of the entry), "Your journal has been
  updated" message.
- The guard's arrest dialogue as the game's menu (Go to jail, Pay fine, Resist arrest) in place of the Scripts panel's
  button. Pay and Jail apply the bounty rules from P3 (placeholders until then).
- Disposition shown on the window's bar with its modifiers, from what is known (base plus the open terms, marked as
  such).

Tests: node tests for `WgDialogue`'s pick (the fixture's dialogue: a greeting chosen by the speaker's rank / faction,
a topic hidden by a failing filter, a choice branch, a journal result, a disposition change, a hyperlinked word
adding a topic); the Editor's In game tab keeps passing the same cases; a guard arrest flow test; a journal index
rule test (r14 4).

Acceptance: for a set of NPCs (a quest giver, a guard, a trader, a faction head) the greeting, the topics and the line
for each topic match what the Editor's In game tab shows today (same function), and a topic chain that sets a journal
index and adds a topic works end to end in Play; guard arrest gives the three choices; the journal shows the entry.

Research: the topic list's heard coloring, the run-result order and what a
result does when the player is in a menu, and the disposition terms beyond the base (TODO: the player's race,
Personality and faction terms).

Answered (2026-12-21): `cs-ghidra/r52_dialogue.md` (no heard coloring found; results run at once after their text; the disposition terms; also the filter, voice lines and lip sync).

### P3: Player combat, magic and crime

Status (2026-12-21): the player's attack is in (`95_wg_play_fight.js`: draw and sheathe, swing, bow and hand to hand
through the NPCs' blow and hit roll, the critical strike, the difficulty slider, death and its panel) and casting
(Ready Magic, the NPCs' cost, chance and effects), enchanted items (used, on strike, recharging, worn constant effects:
`cs-ghidra/r60_enchanted_items.md`), crime (theft, trespass, locks, traps, lockpicks and probes), and
skill gain with a simple level-up menu (after a sleep).

Deliverables:

- The player's attack (weapon swing, bow draw, hand to hand, the hit roll vs the target, damage with strength, fatigue
  cost and the critical strike on an unaware target); draw and sheathe keys (r39 draw / sheathe states).
- Casting: ready magic, pick a spell (a simple list until P4's menu), the cast with its cost, skill check, effects on
  the target and on self; the player takes damage and magic like any actor; death and a "reload / load save" panel
  that goes back to the start.
- Crime: theft (take owned item), assault, murder, trespass, lockpicking; witnesses and the bounty from `crimeWitnessed`
  and `crimeReport` once read; the arrest (P2's dialogue) and jail outcome.
- Stealth: the sneak roll in the notice test.
- Skill gain and level up (if read), with the game's "level up" menu simplified.
- The difficulty slider.

Tests: node tests with a seeded roll (`92_wg_combat.js` has `r100()`): the player's blow equals the NPC's blow function
for the same stats; crime table (theft of value N gives bounty by the exe's rule once read); a sneak notice test over
distances; death flow.

Acceptance: a fight in the Preview's arena between the player and an NPC gives the same numbers as the NPC-NPC fight
with the stats swapped (the damage function is one); stealing from an owned container with a witness gives a bounty
and the guard confronts; a murder triggers OnMurder (it already does for NPCs).

Research: `crimeReport` 0x521eb0, `processCrimes` 0x522040, `isTargetAttackable`, the sneak roll, skill progress and
level up, jail.

### P4: Menus

Status (2026-12-21): in: Menu Mode (right mouse), the inventory, stats, magic and map windows, MessageBox and Container (`95_wg_play_menus.js`; records by the new
`play_data` command), and a new game with character creation (`95_wg_play_chargen.js`: New game on the start card,
the load order's CharGen scripts, the name, race, class, birthsign and stat review menus). The menus' look and
layout are the game's (2026-12-22): `95_wg_play_look.js` reads the frames, bars and font from the install and
`cs-ghidra/r58_menus.md` has every menu's parts and sizes (the exe builds its menus in code). In so far: inventory,
stats, magic, map, container, message box, dialogue, the services, rest, level-up and character creation, the race
menu with its 3D head. Left: the player's figure in the inventory (its box holds only the armor rating), pinned windows.

Deliverables: Inventory (sort, filter, equip, drop, tooltips, weight and encumbrance), Magic (spells and powers, the
selected spell, enchanted items, the icons), Map (local and world, with the player marker; the cell map `31_cellmap.js`
and the map heat view are the base), Stats (attributes, skills, factions, reputation, bounty), MessageBox and
MenuDialog (the `MessageBox` command with buttons, `Choice`), a Container menu, Options (the few that matter:
sound volume, always run, difficulty), the Console (a thin one: the script interpreter's own commands, the way
the Scripts panel already runs `coc`, `player->AddItem`, etc.).

If Static picks the game's layouts (B), this phase carries the layout reader.

Tests: node tests for the sort and filter rules, the encumbrance sum (r16 4), the equip slot rules; a layout test for
each menu (element names from Table A are all present).

Acceptance: the stats and numbers on each menu equal what the engine computes (weights, value, armor rating, damage,
magic costs); equip in the menu changes combat and the walk (encumbrance); the map shows the player moving.

Research: the menus' layout data, sort comparators, the tooltip lines, the map's marker rules.

### P5: Services, rest and wait, save read

Status (2026-12-22): rest and wait are in (`95_wg_play_rest.js`), by `cs-ghidra/r52_rest_level.md` 2 and 3.

Deliverables: Barter, Persuasion (Admire, Intimidate, Taunt, Bribe), Training, Travel, Repair, Spell buying; the Rest
menu and Wait (time passes, restore, effects expire, AI moves by the clock, the sky moves); reading a save (cell,
position, stats, spells, factions, changed references) as a start; "Play from this save" in the start form.

Tests: node tests on each service's price or cost against the formulas once read; the rest restore; a save fixture
(`tests/fixtures/mwedit`, `testdata`, the MCP `save_check` fixtures) start-up test.

Acceptance: a trade's prices equal the game's formula for a set of cases (read from the exe); resting restores as the
exe does; "Play from save" lands in the saved cell with the saved stats and journal.

Research: the barter, persuasion, training, travel and repair formulas; the rest function; the save's changed-reference
records.

Answered in part (2026-12-21): `cs-ghidra/r52_services.md` (barter, haggling, persuasion, training, travel, spells,
repair, spellmaking, enchanting). The rest function: `cs-ghidra/r52_rest_level.md` (from MWSE and OpenMW; its
section 7 lists what to confirm in Ghidra).

### Later (not scheduled)

Enchanting, Spellmaking, Alchemy (the Preview may already hold the potion math for potions NPCs drink; the table of
ingredients' effects is data), OpenMW Lua mods (5.3), controller play,
recording a Play session for replay.

## 5. Risks and open questions for Static

Static's answers (2026-12-21):

- **UI fidelity (5.1):** the game's style for the menus and HUD (option B), read from the install's UI data at
  runtime and never shipped. The research pass on the menu file format moves up to P1, so the HUD and the dialogue
  window (P2) use it from the start.
- **Mods in Play (5.3):** OpenMW Lua mods run in Play, configurable (on or off per mod). MWSE Lua mods the same way,
  configurable per mod, once the Preview can run them.
- **First demo (5.6 question 3):** Play starts as the game does (the prison ship, then Seyda Neen's census office),
  not at a chosen cell.
- **Session state (5.6 question 7):** a Play session keeps its changes (globals, journal); it does not start clean.
- **Release (5.6 question 2):** Play ships in the next release, off by default behind a setting, as its own tab at
  the top beside Editor once turned on.
- **Fidelity card (5.5):** hidden unless the person opens it (and always hidden in a recorded demo).
- **Keys and voice (5.6 questions 4 and 6):** key names and bindings come from Morrowind.ini's `[Input]` as the game
  reads them. Voice plays in P2 with lip sync: greetings, the hello/attack/idle/flee lines and script `Say`.
- **Character creation is in scope (Static, 2026-12-21):** the game's own flow from the prison ship: name, race and
  appearance (head and hair), class (pick, the class quiz, or a custom class), birthsign, and the stat review, in the
  game's menu style, driven by the CharGen scripts and globals the way the game runs them (`CharGenState`, the census
  office). A start form stays as a shortcut for testing. Research task: the chargen menus' order and the script
  functions that open them (`EnableNameMenu`, `EnableRaceMenu`, `EnableClassMenu`, `EnableBirthMenu`,
  `EnableStatReviewMenu`), and the class quiz's questions and scoring as data the install holds.
- **Bink video and load screens:** Play uses the game's own videos from the install's `Video` folder, read at runtime
  and never shipped: the intro before the prison ship, `PlayBink` from scripts (with its skippable flag), and the
  ending. Load screens as the game does them (`cs-ghidra/r50_play_research.md` 2): a random
  `Splash\*.tga` during long loads (new game, loading a save), swapped every 5 seconds; a door or cell change shows only
  the fade and the loading bar. Decoding (Static, 2026-12-21): the app's own Bink 1
  decoder (video and audio) in plain Rust, std only, no new crates and no FFmpeg; written from the format's facts, no
  copied code (FFmpeg's and others' decoders are LGPL/GPL: facts only). Research task for P1: the game's video player (what `PlayBink` does to
  the game clock and input while it plays) and which load-screen image is picked.
  Status (2026-12-21): the decoder is `viewer-shell/bink` (crate `wg-bink`, format notes in its `FORMAT.md`); container, header tool and video
  (RGBA frames, checked byte for byte on three of the game's videos) and audio (both transforms, within 8e-7 of another decoder's floats) are in; playing it in the Play mode is next.
  The program's side is in (2026-12-21, `cellviewer/commands/video.rs`: `video_list`, `video_open`, `video_frames`,
  `video_close`); the page's player is in too (2026-12-21, `ui/src/96_wg_video.js`): full window, Esc only when allowed,
  the world held, the game's sound paused, queued videos chained, `PlayBink` waiting and going on from the next statement,
  the two logos when Play opens and the intro on Start when `[PreLoad]` has a first cell. The load screens are in too
  (2026-12-22, `ui/src/95_wg_play_splash.js`, `splash_list`): a new game and a start from a save. Not yet: the
  credits video and the main menu the logo plays behind. The retail INI
  writes `[PreLoad]` keys as `Cell 0` (the exe's format is `Cell %d`), so r50's `Cell0` is a misspelling there.

### 5.1 UI fidelity: the game's layouts or the app's own style

Option A (the app's style) is quick and robust. Option B (the game's layouts read from the install's UI data) looks
right but needs a research pass on the menu file format and costs time per menu. Recommendation: A for P1 to P3, B for
inventory, magic, journal and the dialogue window if you want the game's look. Decision needed before P4; P2's dialogue
window can be built data-driven so either works.

### 5.2 Licensing: facts only

Play reads the user's own install at runtime (meshes, textures, sounds, voice files, the menu layouts, text). It
ships none of it. Notes carry facts and addresses, never code or text from the game, MWSE or OpenMW (MWSE's names and
types are used as names, facts only, as `r47_review.md` does). Menu layouts, if read from the install, stay in the
user's memory only. Say this in the Play start card.

### 5.3 OpenMW Lua mods in Play

`74_wg_lua.js` and `75_wg_luaui.js` run OpenMW Lua in the Preview. Running them in Play means the OpenMW API's player
object, input handlers, UI and the settings. Many mods assume OpenMW's own engine rules. Options: off in Play at first
(Play is "vanilla rules plus scripts"); on with a per-mod checkbox; or on only for `onFrame` / `onUpdate` and no UI.
Open question: which mods Static wants to see run first (a combat mod, a UI mod, a magic mod).

Static chose the per-mod checkbox. In since 2026-12-22 (`95_wg_play_lua.js`, `viewcore/src/luaplay.lua`): the Lua mods
button turns each mod on or off. What a mod asks for, what is in and what is left: `PLAY_LUA.md`.

### 5.4 Performance

The Preview draws a cell for looking. Play adds a per-frame AI and combat load, exterior streaming, and a HUD. Budget:
a steady frame in Balmora and Vivec; streaming without a hitch at the border. Tools: the perf counters in
`05_wg_perf.js`; the occlusion culling (`29_wg_occlusion.js`) and distant land (`57_wg_distant.js`) already help.
Risk: the border reload; plan: build the next row in the background and swap.

### 5.5 Accuracy honesty

The Preview should say what it does not model, as the Scripts panel does ("assumed true", "unknown"). Play should have
a "Fidelity" card listing the open items (sneak roll, crime arithmetic, barter formula, camera, etc.) so a person
comparing against the game knows where a difference is expected. Static's call whether the card is on by default.

### 5.6 Smaller questions

1. Entry: a top button beside Editor, or a command-palette entry first? (This plan assumes the button.)
2. Should Play ship in the next release behind the switch, or stay in a fork branch until P2?
3. Which cell is the first demo: Seyda Neen (a guard, a trader, the census office: it uses dialogue, a bounty,
   a door, a container)?
4. Game's key names: read from Morrowind.ini's `[Input]`, or the app's own table?
5. Death: a death panel with "Reload from the start" only, or also "Load save" (read-only saves)?
6. Voice lines: play the INFO's voice file with lip sync at P2, or silent first?
7. Is a Play session allowed to change the Preview's Scripts state (globals, journal) permanently, or does it start
   clean each time and offer "Keep this state" (a save-like, Preview-only snapshot)?

## 6. Driving Play from the MCP server and the planned gui tools

`mcp/PLAN.md` step 8 plans the gui tools (profiles, settings, more of the page). What exists: the hosted server's
bridge (G-22): `gui_state` (page, tool, cell, setup, loading) and `gui_navigate` (a page, a tool, a cell, a record), and
`preview_render` (a PNG of the Preview's canvas), all through `wg-mcp-gui` events handled in `94_wg_mcp.js`.

For recorded demos and tutorials (Static has OBS; the fixed-token opt-in lets a session reconnect to the server), Play
needs a small set of tools. The bridge's rule stays: no path comes from the model.

- `gui_navigate` page `play` (and `gui_state` reports `play` with the cell, the player's position and stats, the open
  menu, the speaker if talking, the HUD bars, the journal index).
- `play_start {cell, position | door | marker, character preset}` (a dry-run style answer first: where the player would
  stand).
- `play_input {keys down, mouse delta, duration}`: pressed keys by the game's action names (forward, activate, ready
  weapon), for a time; and `play_do {action}` for single steps ("activate the thing under the crosshair", "choose
  topic X", "choose the Choice button 2", "close the menu", "wait 1 hour").
- `play_walk_to {target ref or position}`: uses the game's pathgrid or a straight line and stops on arrival; makes
  demos steady.
- `play_look_at {ref}`: the camera.
- `play_state` and `play_events` (a paged log: what a script said, what a response did, a journal update, a combat
  hit) so a demo script can wait for something.
- `play_step {n frames}` and `play_pause`: a deterministic mode (a fixed time step, a seeded random) so a take can be
  repeated; the engine's random calls go through one seeded function (the combat code's `r100()` is the model).
- `preview_render` (exists) for a still; for video OBS captures the window. If the page is not on top, a
  `gui_capture_frame` tool could return a PNG stream; not needed if OBS is used.

A demo script is then a list of calls Claude makes, with `play_events` for waits; tutorials for the Editor (place an
object, then "see it in Play") use the same calls. Open question for Static: a recorded-demo mode that hides the
Fidelity card and the debug panels, and shows a key-press overlay.

## 7. What the first step is

1. Static decides 5.1 (menu style), 5.3 (Lua in Play), and the first demo cell (5.6 3).
2. Ghidra agents start the P1 research (slope / step, camera, activate reach) and the P2 research (greeting gate, topic
   colors, run-result order, disposition terms) in parallel; both write `r49_*.md`.
3. Build P1 behind a switch; ship it as a small patch; then P2.
