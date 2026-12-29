# Changelog

## 5.0.11

### Added

- **Play: the game's View Distance slider** (`95_wg_play_options.js` `viewDist`; `25_sky.js` `farView`; `73_wg_scripts.js`
  `viewDistance`; `cs-ghidra/ui_menus_and_video.md` 13.2). Options has the game's Video page, with View Distance, 2500 to
  7168, kept between sessions. It ends the fog and how far anyone can see, as in the game; distant fog keeps its own
  distances. Until you move it, OpenMW's viewing distance stands, and Options > Wraithguard's "OpenMW's view distance"
  goes back to it. Tests: `play_options`, `sky_timing`, `sight_los_r71`.
- **Play: breath under water** (`71_wg_walk.js` `breathe`, `breathBar`, `headHeight`; `95_wg_play.js` `drawBreath`). With your
  head under water (your feet + 133 x your race's height, as the game tests it, sneaking or not) the breath now runs down
  from fHoldBreathTime with a breath bar on the HUD, and once it is gone you lose fSuffocationDamage a second, taken
  every frame by its time (Drowning Damage once a second, Drown when it kills), as the game does
  (`cs-ghidra/archive/r70_open_rows.md`, `cs-ghidra/archive/r74_todo_guesses.md` 6). A
  knockdown, a knockout or fatigue under 0 empties it at once; Water Breathing (a spell, the Argonians' ability, a worn
  ring) stops it, and surfacing fills it. A door, a travel or a load starts with the head out of the water and the
  breath full, so you no longer drown standing still in a dry cell after leaving one under water. The breath bar is the
  game's window of its own (r74 6.5): centered at half the screen's width and a twentieth down, the label sBreath over a
  200 x 10 bar (border 5, padding 2, no numbers) in 0, 0.8, 0.8 at alpha 0.8, full and pulsing red once the breath is
  gone. The red, the label's color and how often the Drowning Damage sound plays are guesses (TODO.md). You start to swim when the water is
  fSwimHeightScale x that same height over your feet (it was x 128 for every race), so a short race's head stays out
  while it swims along the top (`71_wg_walk.js` `swimDepth`; `cs-ghidra/player_and_progress.md` 6.2, r74 3.4). Tests:
  `play_breath`, `walk_body`.
- **Play: Export as Morrowind save** (`95_wg_play_save.js` `essSnapshot`, `exportEss`; toolscore `save_ess_write`;
  the program's `play_write_ess`). The load list has an "Export as Morrowind save…" button: the picked save is written as
  a Morrowind `.ess` with the player and the globals, so the game can load you where you stand. It holds the masters
  (the load order's .esm and .esp, with their sizes), the header's health, hour, cell, day and name, every global with
  GameHour, Day, Month and Year from Play's clock, the player's record (name, race, class, sex, level, attributes,
  skills, spells), its reference (health, magicka, fatigue, attributes, skills, position and heading), what it carries
  and wears, the birthsign, factions and bounty, and the cell. World changes, the journal, kills, stolen items, active
  spells and the rest are later steps; Play's own saves stay the main format. The layouts are read in the
  game (`cs-ghidra/records_and_files.md` 11), so the real test is loading it in Morrowind. Needs the program rebuilt. Tests:
  `save_ess_write` (each file read back by our own reader, byte for byte through the tes3 fork), the program's
  `only_what_the_person_chose_is_written`, page `play_save_ess`.
- **Play: the main menu with the Morrowind logo behind it** (`95_wg_play_options.js` `title`). When Play opens, after
  the logos, the game's first main menu now comes up with the install's `menu_morrowind` picture filling the window
  behind its buttons, as the game shows it (`cs-ghidra/ui_menus_and_video.md` 12.5). New, Load, Credits and Exit work as
  they do in a game, and Start opens Play's start form. Which buttons the game shows here is a guess until read
  (TODO.md). Test: `play_options`.
- **Fights and Play: Fortify and Drain for a time** (`92_wg_combat.js` `onceOn`). A spell, potion or enchantment that
  fortifies or drains an attribute, a skill, health, magicka or fatigue for a time now works: it is rolled once, put on,
  and taken back exactly when it ends, as the game's do (`cs-ghidra/magic.md` 5.4-5.5). A spell changes the current value
  only, not the most. Test: `magic`.
- **Play: people's mouths move when they speak** (`18_cellpreview.js` `WgBlink`, `10_preview.js`; viewcore `npc.rs`,
  `preview.rs`; gardenfell-nif `face_marks`). An NPC's head now keeps its face animation, and the engine sends the head
  mesh's Blink Start, Blink Stop, Talk Start and Talk Stop marks. While a voice line plays, the mouth opens with the
  voice's loudness and the eyes don't blink, as the game does it (`cs-ghidra/animation_and_nif.md` 11); blinks use the
  head's own blink window. Tests: `play_rust_round`; viewcore `a_head_s_face_windows_and_a_figure_s_items_end_the_payload`.
- **Play: click the inventory figure to take something off** (`95_wg_play_menus.js` `figureClick`, `06_gl.js`
  `thumbPick`; viewcore `npc.rs` tags each worn part with its item). Clicking a piece of gear on the figure in the
  inventory takes it off. Tests: `play_rust_round`; viewcore `the_first_person_wears_its_own_chest_and_hands_and_no_head_or_legs`.
- **Play: a game controller works as the game's joystick** (`95_wg_play.js` `joymap`, `pad`; `49_wg_gamepad.js`). In
  the world, a controller's buttons do what the game's joystick bindings say (the game's defaults: A activates, B uses,
  X readies a weapon, Y readies magic, and so on; your own from the registry on Windows). The left stick moves and the
  right stick looks. In menus the controller works the page as before. Test: `play_rust_round`.
- **MCP: `gui_state` reports Play** (`mcp/src/server.rs` `GuiPlayState`, `94_wg_mcp.js` `playState`). On the Play page
  it now gives the player's name, race, class, level, position, health, magicka and fatigue, the menus that are open
  (character creation's too) and who the dialogue window is talking to. Tests: mcp `host`, `play_rust_round`.
- **Play: Companion Share** (`95_wg_play_menus.js` `share`, `95_wg_play_talk.js`). A companion whose script sets
  `companion` now offers Companion Share in dialogue: it opens the companion's things as a container you can take from
  and give to, with no theft, the companion's weight bar and the profit. How the game counts the profit is a guess
  until read (TODO.md). Test: `play_menus`.
- **Play: pinned windows** (`95_wg_play_menus.js` `pin`, `pinTick`). Each of Menu Mode's four windows (stats, map,
  inventory, magic) has a Pin in its title bar. A pinned window stays up when Menu Mode closes, as the game's pinned
  windows do, kept fresh once a second and taking no clicks until Menu Mode is back. The pins are kept in the browser.
  Test: `play_menus`.
- **Play: drag and drop in the barter window** (`95_wg_play_services.js` `dropTile`). Things in the barter window can
  now be dragged between your side and the merchant's, onto the table and back off it, as in the game; a stack asks
  how many unless Shift is held. A click still moves one. Test: `play_services`.
- **Play: the idle camera** (`95_wg_play.js` `vanityStep`). After 30 seconds (the game's fVanityDelay) with nothing
  pressed, the camera swings out and turns slowly round you, as the game's vanity mode does; any key, click, mouse move
  or wheel brings it back. A script's DisableVanityMode keeps it off. Where it starts and which way it turns are guesses
  until read (TODO.md). Test: `play_controls`.
- **Play: MWSE mods hear what happens** (`95_wg_play_lua.js` `mw`, `viewcore/src/luaplay.lua`). MWSE mods running in
  Play now get MWSE's own events for what Play does, after it happens: skills used and raised, a potion drunk, gear put
  on and taken off, attacks, damage and deaths, spells cast, crimes witnessed, barter offers, lock picking and trap
  disarming, journal updates, and menus opening and closing. They report only: a mod cannot block or change the action
  with them yet. Only the events some running mod registered are sent. Needs the program rebuilt (the Lua side is built
  in). Tests: `play_lua`; viewcore `play_tells_mwse_mods_what_happened`.
- **Play: more console commands** (`95_wg_play_options.js`, `95_wg_play_map.js`). The console now runs FixMe (moves
  you to the nearest spot nearby where you can stand and walk away, for when you are stuck in a wall or a rock),
  ToggleFogOfWar (the maps show whole squares, for the session), FillMap (the world map explored, kept with the map and
  your saves), and SaveGame and LoadGame by a save's name. FixMe's distance is a guess until read (TODO.md). Tests:
  `play_options`, `play_map`.
- **Play: Always Use Best Attack** (`95_wg_play_fight.js` `attackType`, `95_wg_play_options.js`). Options has the game's
  Always Use Best Attack: with it on, a weapon swings its strongest kind of attack whatever movement you hold. Which
  attack counts as strongest (the highest most damage, chop first on a tie) is a guess until read (TODO.md). Tests:
  `play_fight`, `play_options`.
- **Play runs your Lua mods from the start, with one box for all of them** (`95_wg_play_lua.js`, `74_wg_lua.js`).
  Play now runs every OpenMW Lua mod of the load order and OpenMW's own scripts at first, as the game does, instead of
  starting with them off. Its switches are its own: the Preview keeps its own list, still off at first, and gets it back
  when you leave Play. The Lua mods window has an All tick box at the top that turns every mod on or off, and shows
  partly ticked when only some are on. MWSE's few calls stay off until you turn them on. Test: `play_lua`.

### Changed

- **Play: PlayGroup and LoopGroup by the group's kind** (`73_wg_scripts.js` `playgroup` / `loopgroup`, `groupKind`,
  `sameBeforeLoopStop`; `91_wg_animsound.js` `frame`; `commands.rs` `anim_groups`; `cs-ghidra/archive/r74_todo_guesses.md`
  2.2-2.4). As the unpatched game: flag 2 starts a looping group at its Loop Start, the sound keys before it skipped (the
  engine now sends each group's Loop Start and Loop Stop); the group already playing, asked for again before its Loop Stop,
  restarts in no mode and only what waits on those bones is dropped; the creature attacks, the ranged weapon groups and
  Shield start at once whatever the flag; PickProbe plays with flag 1 alone; SpellCast, HandToHand and the melee weapon
  groups play for no flag 0 to 2 (said once in the log). Tests: `scripts_anim`, `scripts_r22`, `anim_sound`.

- **Editor: a new NPC gets a random head and hair** (`editcore/src/edit.rs` `random_head_part`). New on an NPC now draws
  its head and its hair, as the Construction Set's NPC dialog does, from the body parts of type Skin of that part, of the
  NPC's race and sex (male for a new NPC), never a vampire's and with no Playable test
  (`cs-ghidra/archive/r74_todo_guesses.md` §9 item 2, over r68's "playable"); the draw is the CS's `rand`, seeded from the
  time once a session. Both stay empty when no part fits. Which order the parts are drawn from is a guess (TODO.md, "New
  NPCs"). Test: editcore `new_actor_defaults`.

- **Script Edit: Random's wide rolls for larger maxima** (`editcore` `mwscript/check.rs` `game_bugs`;
  `cs-ghidra/archive/r74_todo_guesses.md` §2 5-6). The warning that the unpatched game rolls wide now covers every
  maximum up to 8191 whose low byte is one of the letters A B D F G L M O R S T (65, 66, 68, 70, 71, 76, 77, 79, 82-84),
  not only those exact maxima: the game puts 4 in the high byte, so it rolls 0 to 1023 + the low byte (Random 321 rolls
  0 to 1088). A high byte of 4 already rolls right, and 8192 up is left alone. The message names the Code Patch's
  fix 141, which copies the maximum whole. Test: `unpatched_game_bugs`.
- **Play: region sounds keep their wait across regions and wait indoors** (`63_wg_sound.js` `worldSound`, `regionStop`;
  `cs-ghidra/archive/r74_todo_guesses.md` §8.1, 0x48a9e0, 0x481250). As in the game, the timer to a region's next ambient
  sound runs only outdoors, or in a room that behaves like outdoors, and only in a region; entering a new region no
  longer starts a fresh wait at the minimum, so the running wait carries on (and a sound still playing plays on, its
  end starting the wait). Going indoors stops the sound. A roll that picks none starts a new wait, and the first wait is
  drawn like the others. Test: `music_battle`.

- **Play and the Preview: the floor's corners turn with the body and are asked only off level floor**
  (`71_wg_walk.js` `bodyFloor`, `aiFloor`; `06_gl.js` `_bodyFloorAt`; `73_wg_scripts.js` `floorAt`;
  `cs-ghidra/archive/r74_todo_guesses.md` §4.1, 0x552290, 0x553180). As in the game, an actor's floor is the ray at its
  middle, and only when that floor is over 2 from its feet (or there is none) are the four corners of its own box asked
  (29.28 by 28.48, turned with its heading and scaled with it), a corner winning only when higher. The corners were a
  square 29 out level with the world, asked always, and one over a steep slope was left out; the game has no slope test
  on a corner. So on level floor an NPC or the player no longer rises onto a step before its middle reaches it, and a
  body turned at a ledge's edge stays up as far as its corner reaches. Which half-width is which, a creature's box and
  the scale are guesses (TODO.md). Tests: `walls_slopes_steps_r71`, `walk_body`, `scripts_collide`.
- **Play and the Preview: an NPC whose best weapon is broken takes no weapon** (`92_wg_combat.js` `weaponPick`;
  `cs-ghidra/archive/r74_todo_guesses.md` §7.4, 0x5375a0). The game scores every weapon an NPC carries and tests the
  condition only of the best one: when every copy of it is at 0, the NPC fights with its fists instead of passing on to
  the next best weapon, as Wraithguard did. Play keeps one condition per weapon id, so an id at 0 counts as every copy
  broken (a guess: TODO.md "Weapon choice"). Test: `weapon_pick`.
- **Play and the Preview: Dispel and Remove Curse roll as the unpatched game** (`93_wg_magic.js` `chanceStep`, `land`,
  `frame`, `removeType`; `cs-ghidra/archive/r74_todo_guesses.md` §1). One with a duration rolls its magnitude again every
  frame instead of keeping the first roll; a Dispel can take off its own spell like any other ordinary spell; and after
  each spell taken off the walk starts again at the first, so the spells that stayed are rolled again in the same frame.
  The add still comes before the roll. Code Patch fix 21 is unchanged. Guesses left: TODO.md "Dispel and Remove Curse".
  Tests: `magic`, `codepatch`.
- **Play: sight runs at the game's heights and the land blocks it** (`73_wg_scripts.js` `headOf`, `modelHeight`, `los`,
  `landIn`; `cs-ghidra/archive/r74_todo_guesses.md` 3.1-3.2). The sight ray runs from 5 over one actor's own height to
  5 over the other's, as the game's: 138 for the player and every NPC, a creature its own model's box + 5, never scaled
  (it was 116 times the scale). Out of doors the land is asked first, so a hill between two actors hides them from
  each other; indoors it is not. Test: `sight_los_r71`.

- **Play: five more rules read in Morrowind.exe** (`cs-ghidra/archive/r75_play_plan_and_open_rows.md`), as the unpatched game has them:
  - Items are listed in the game's order (`95_wg_play_menus.js` `byGame`): what is worn, then weapons, ammunition, armor,
    clothing, potions, ingredients, apparatus, books, lockpicks, lights, miscellaneous, probes and repair items, by name within
    each. In the inventory, containers, barter, the quick keys' list and the pickers; the inventory's Order box has Game first
    and keeps Name, Type, Weight and Value. Test: `play_menus`.
  - A harmful spell's crime is judged round the one it hits (`73_wg_scripts.js` `commitCrime`): someone near the victim has to
    see it, wherever you cast from. A blow is still judged round you. Test: `crime_r48`.
  - Landing always sounds, at the full footsteps volume, however short the fall; falling into deep water splashes
    (`71_wg_walk.js` `land`, `splash`). Test: `walk_body`.
  - A dialogue link whose topic has left the topic list turns to plain text (`95_wg_play_talk.js` `dropLinks`). Test: `play_talk`.
  - Videos play at their own loudness, whatever the volumes. "Videos follow the Master volume" on Options' Wraithguard page
    (off at first) puts them under Master as before. Tests: `video`, `play_options`.

- **Play: a dozen rules read in Morrowind.exe** (`cs-ghidra/archive/r72_guesses_and_rows.md`), as the unpatched game has them:
  - Skill books take a path of their own (`95_wg_play_books.js` `point`): the skill up by 1 to at most 100, the class
    settings swapped as in training, your practice kept, the book's own message and sound.
  - An NPC's or creature's GetStartingPos is where it is now (`73_wg_scripts.js`).
  - Standing legs join a swing, cast or draw by the game's rules (`92_wg_combat.js` `legsCopy`): not while sneaking, not in
    water, a readied spell's only for a cast; legs that stop in mid-swing trail the arms for a moment.
  - A spell's area is measured to half of each actor's own height (`bodyHeight`), and from the middle of the one a bolt hit.
  - Sight ends at the view distance everywhere (`viewDistance`: 7168, or an OpenMW install's held to 2500..7168).
  - A Taunt that ties its target fails; Disintegrate Armor takes bracers before gauntlets.
  - PlaceAtMe is blocked by statics only, on a ray at eye height as long as the distance and the object's width, needs
    ground, and looks for a surface no farther up or down than its distance (`placeSpot`). The engine sends which objects
    are statics (`scene_scripts`), so the viewer has to be built again.
  - A Lock or Open spell on a door or container is seen and heard to hit, a refused Lock too.
  - NPCs keep their torches all night, and everyone out of doors has one from about 20:15 (`18_cellpreview.js`).
  - The torso tilts along a shot (`92_wg_combat.js` `torsoFrame`; `06_gl.js` `setBoneTilt`): an NPC's from its release, the
    player's third-person body with the look.
  Tests: `play_books`, `scripts_stats`, `combat`, `codepatch`, `sight_los_r71`, `play_services`, `disintegrate`,
  `scripts_placeatme`, `magic`, `npc_dark`, `head_turn`.
- **Music, region sounds and snow ripples as the game's** (Play and the Preview) (`63_wg_sound.js` `musicPick`, `worldSound`;
  `44_wg_precip.js` `_snowStep`; `cs-ghidra/archive/r69_open_rows.md`). Each explore or battle track is now a fresh random pick, so
  the same one can play twice in a row as in the game; Options > Wraithguard has "Shuffled music" (off, not the game's
  rule) to play every track once before any repeats. The wait to the next region sound now starts when the last one ends,
  not when it started. With Snow Ripples on, a flake rings the water every frame it is under, not once as it goes in.
  Tests: `music_battle`, `sky_snow`, `play_options`.
- **Play is always a tab beside Editor.** Setup's "Play mode" switch is gone, and what it had saved no longer matters. The
  MCP's `gui_navigate` lists `play` among its pages. Test: `play`.
- **Play: the console's commands as the game has them** (`95_wg_play_options.js`). `coc` puts you at the room's door marker,
  facing north. `tgm` stops damage, tiredness and weapon wear, and spells always work; it no longer fills you up. `fixme`
  moves you 128 units to a free side. `fillmap` marks the named places and no longer uncovers the ground. `ra` only puts
  people back in their places. `sv` with nothing picked lists the globals. New: `show`, `sg`, `st` and `ori`. Numbers are
  printed as the game prints them. Tests: `play_options`, `play_map`, `play_fight`.
- **Play: Esc, stacks and forced talks as the game has them** (`95_wg_play_menus.js`, `95_wg_play_options.js`,
  `95_wg_play_talk.js`). Esc no longer shuts the inventory: it opens the main menu over it or over a container, and
  leaving the main menu brings them back. The menu button or key shuts them, a container too. Clicking a stack in a
  container asks how many; hold Shift for all of it or Ctrl for one. The quantity window is laid out as the game's, and
  the space bar accepts. A script that makes someone talk to you opens the dialogue at once, over an open menu. Tests:
  `play_menus`, `play_one_window`, `play_options`.
- **The Code Patch notes rest on one exe per fix** (`cs-ghidra/code_patch.md`, `cs-ghidra/mcp_fixes.tsv`). Which of the 208
  fixes changes which function is now certain; about forty wrong ties are corrected with what the unpatched game does there,
  and the 27 fixes that are not in the full patched build are listed.
- **Docs catch up with Play** (README.md, PLAY_PLAN.md, PLAY_LUA.md, viewer-shell/mcp/README.md; reviewed against
  stacks 56 to 79). The README has a Play section (Setup's Play mode, the main menu, the controls and a controller, the
  game's menus and console, saves and the Morrowind save export, Lua and MWSE mods) and a line in Setup for its switch.
  PLAY_LUA.md says Lua mods run in Play from the start with one box for all, that MWSE mods get Play's report-only
  events, and what 77 and 78 changed for mods (strict JSON, locks). PLAY_PLAN.md no longer says MWSE mods wait for the
  Preview or that controllers are left out. The MCP readme's `gui_state` names what it reports on the Play page.
- **ZNAM notes cite the CS check** (`verify.rs` `save_flag`, `places.rs`, `17_cell.js`; `cs-ghidra/OPEN.md`, `PLAN.md`
  13). The Construction Set cannot set ZNAM from its UI (`cs-ghidra/archive/r68_cs_editor.md`), as Wraithguard already
  assumed; comments and notes only, nothing behaves differently.
- **Editor: a new NPC or creature starts as the Construction Set's does** (`editcore/src/edit.rs` `insert`). New on an
  NPC now gives Auto Calculate on (the short NPDT), level 1, disposition 50, Hello, Fight and Flee 30, Alarm 0, not
  persistent, no faction, the first race and class, and one Wander package (distance 512, duration 5, idles 60, 20 and
  10); a new creature gets the same Wander package. Read in the CS's NPC dialog init
  (`cs-ghidra/archive/r68_cs_editor.md`). Which race and class come first is a guess until
  read (TODO.md). Test: editcore `new_actor_defaults`.
- **Editor: an inventory item dropped again adds to its count** (`50_wg_editor_record.js` `dropOnList`). Dropping an
  item or leveled item list from the Object Window on a container's, NPC's or creature's inventory that already holds it
  (its id, case ignored) now gives that row one more instead of a second row, as the Construction Set does
  (`cs-ghidra/archive/r68_cs_editor.md`). Leveled lists still get a new entry. Test: `record_drop`.
- **Editor: spells dropped on an NPC's or creature's spell list** (`50_wg_editor_record.js` `dropList`, `listTakes`,
  `npcAutoCalc`). A spell dragged from the Object Window onto an NPC's or creature's Spells list is added to it, as on a
  birthsign's; an NPC with "Auto calc all" on refuses it and says why, and a container's inventory still refuses spells,
  as the Construction Set's shared drop filter does (`cs-ghidra/archive/r68_cs_editor.md`). Test: `record_drop`.

### Fixed

- **Play: a world stack's tooltip shows its count, and gold its amount** (`95_wg_play_menus.js` `tipFor`, `refCount`,
  `take`; `17_cell.js` `refs`; `src/cellviewer/commands.rs` `refs_tables_marked`; `viewcore/src/rawrec.rs`; gardenfell
  `esp.rs` `CellRef::count`; `cs-ghidra/archive/r74_todo_guesses.md` §8 item 3, 0x590d90). The program now sends each
  reference's stack size (NAM9) with the cell. Aimed at in the world, a stack of 2 or more reads "Iron Arrow (5)" as in
  the game, a single item no count, and a gold pile its amount ("Gold (15)" for three gold_005). Taking a stack gives the
  whole of it, not one. Tests: `play_tooltips`; Rust `a_nam9_is_its_references_count`,
  `a_typed_references_count_is_its_nam9`.
- **Scripts: PlaceAtMe and PlaceAtPC find a spot for every copy** (`73_wg_scripts.js` `placeatme`, `placeSpot`,
  `placeCopyHit`; `cs-ghidra/archive/r74_todo_guesses.md` §2.1, 0x5097f2 to 0x509943). As in the game, each copy looks for
  its own spot with the earlier copies already placed: since only statics block the way, the second copy of a static
  placed in front goes to the next direction when the first is in its way, while copies of anything else still share
  one spot. Test: `scripts_placeatme`.

- **Edit: an item dropped again on a restocking count goes one further down** (`50_wg_editor_record.js` `dropOnList`;
  `cs-ghidra/archive/r74_todo_guesses.md` §9). A container's, NPC's or creature's inventory row with a negative
  (restocking) count now goes from -3 to -4 when the item is dropped on it again, as the Construction Set does
  (0x4b6f50), instead of -2; a positive count still goes up by one, and neither has a limit. Test: `record_drop`.
- **Preview Hello voice and the sneak roll follow r73** (`77_wg_ai.js` `helloMatch`, `sneakNoticed`; `95_wg_play_menus.js` `skill`; `cs-ghidra/archive/r73_reading_list.md`). The Hello line's PC faction test now matches the dialogue filter: a named PC faction needs membership at a rank at or above the byte, with no "rank 0 means not a member" rule, and a PC rank with no PC faction tests the player's rank in the speaker's faction (a non-member counts as -1; a speaker with no faction is not tested). The sneak roll and Play's skill reads take a Sneak, Agility, Luck or skill drained below 0 as 0; Play's Lua still sees the raw value, as the Lua stat APIs show it. Tests: `hello_voice`, `stealth`.

- **Fights and Play: a Drain has no floor at 0** (`92_wg_combat.js` `onceOn`, `attr`, `skill`; `73_wg_scripts.js` `famSet`, `famGet`; `95_wg_play_fight.js`; `cs-ghidra/archive/r73_reading_list.md`). This corrects stack patch 84's Drain Fatigue: Drain Attribute, Skill, Health, Magicka and Fatigue (spells, worn enchantments, diseases) now take the value below 0, and a timed one gives back exactly what it took; a negative attribute or skill is read as 0 by the fight, the scripts and the menus, while negative fatigue is real and knocks you out. Damage Fatigue still stops at 0 unpatched, and Code Patch switch 18 now covers Damage Fatigue only. Test: `codepatch`.

- **Play: an NPC that would attack you on sight refuses to talk or be robbed** (`95_wg_play_items.js` `inCombat`, `wouldAttack`; `95_wg_play_menus.js` `open_`; `95_wg_play_talk.js` `activate`; `cs-ghidra/archive/r73_reading_list.md`). Activating a living NPC that is in a fight, or whose fight score to you (`77_wg_ai.js` `fightFor`, the game's 0x530a20) is not 0, now shows the game's sActorInCombat ("This character is in combat.") and opens neither the dialogue nor its pockets, as the game does; Play used to talk to it, also when you sneaked up to pickpocket one that was fighting. Whether the flee veto and line of sight count is a guess (TODO.md "Play's items and pickpocketing"). Tests: `play_items`, `play_talk`.

- **Play and the In game tab: a PC rank with no PC faction tests your rank in the speaker's faction** (editcore `dialogue_graph.rs` `speaker_ok`, `dialogue.rs` `new_response`; `cs-ghidra/archive/r73_reading_list.md`). A response with a PC rank but no PC faction now passes only when you are at that rank or above in the speaker's faction (not a member counts as -1), as the game does; it was not tested at all. A PC faction set is still the one tested. A speaker with no faction is not tested, as before (a guess, TODO.md "PC rank with no PC faction"). New responses get -1 (none) in the PC rank, as in the speaker's rank, where they had 0, so they ask nothing. Tests: editcore `a_pc_rank_with_no_pc_faction_tests_the_speakers_faction`, the dialogue and link cases (their responses now -1 in the PC rank).

- **Play: faction reactions skip factions the speaker's faction has no entry for** (editcore `dialogue_game.rs` `toward`, `disposition`, `faction_values`; `cs-ghidra/archive/r73_reading_list.md`). A faction you have joined that the speaker's faction lists no reaction toward is now skipped, where it counted as 0: it no longer pulls the disposition's lowest reaction, or Reaction Low and High, toward 0. When two of your factions get the same lowest reaction, the first in the speaker's faction's list gives the rank for the disposition (it was the first by id). A member of the speaker's own faction takes that faction's entry for itself, 0 without one, as the game does. Tests: editcore `a_joined_faction_with_no_reaction_entry_is_skipped`, `a_tie_between_reactions_takes_the_first_in_the_speakers_list`.

- **Play: Companion Share's profit as the game keeps it** (`95_wg_play_menus.js` `share`, `move`, `closeContainer`, `shareEnd`, `shareWarn`; `95_wg_play_talk.js` `companionShare`; `cs-ghidra/archive/r73_reading_list.md` 2.3). Giving the companion an item now adds its value to the profit and taking one subtracts it (it was the other way round); the profit starts from the companion script's `minimumProfit` local and is written back to it when the share ends; below 0, leaving brings the game's warning (sCompanionWarningMessage): its first answer writes the profit back, closes the share and ends the talk, its second goes back to the share; and the dialogue window is hidden while the share is up and comes back after, in place of closing. The profit shows only when the script has `minimumProfit` (with none, no warning either: a guess, TODO.md "Companion Share"). The value moved is the item's value x the count. Tests: `play_menus`, `play_talk`.

- **Play: the race menu's faces and hairs as the game offers them** (`95_wg_play_chargen.js` `parts`; viewcore `playdata.rs` `tables`; `cs-ghidra/archive/r70_open_rows.md`, Morrowind.exe 0x60aeb0). Every playable skin head or hair of the race and sex is offered, vampire heads and parts named "1st" too (no vampire or first-person test), in load order and not sorted by id: each body part is numbered when a plugin first has it, a new part goes at the end (0x4c0cee, 0x4f1a40) and a part a later plugin replaces keeps its place (0x4c0d34). A part a plugin deletes is still left out (a guess, TODO.md "Race menu heads and hairs"). Needs the program rebuilt for the load order; without it the parts keep the data's order. Tests: `play_chargen`, viewcore `body_parts_are_numbered_in_load_order`.

- **Play: the create-class window as the game has it** (`95_wg_play_chargen.js` `ui_create`; `cs-ghidra/archive/r70_open_rows.md`). It now opens filled in (the name sCustomClassName, Combat, Strength and Intelligence, the first ten skills), a skill or favored attribute already in another slot swaps the two slots in place of an error, and it keeps your choices after OK, so going back to it shows them. The default name and the major/minor split are guesses (TODO.md "Create class"). Test: `play_chargen`.

- **Play and the Preview: Dispel and Remove Curse as the unpatched game rolls them** (`93_wg_magic.js` `chanceStep`, `land`, `frame`; `19_wg_codepatch.js` fix 21; `cs-ghidra/archive/r70_open_rows.md`). Each now has one chance shared by everyone, 0 as Play starts and never reset (not per cast, at a load or a new game) or saved, grown each frame it runs by its magnitude x the frame's seconds cut to a whole number (so a weak one with a duration adds nothing, and a second Dispel 50 is certain); a Dispel or Remove Curse with a duration is kept and rolls every frame. Code Patch fix 21 gives each Dispel one try at its magnitude, as before. Guesses: TODO.md "Dispel and Remove Curse". Tests: `magic`, `codepatch`.

- **Play and the Preview: an NPC's weapon choice in a fight** (`92_wg_combat.js` `weaponPick`, `takePick`, `decide`;
  `cs-ghidra/archive/r70_open_rows.md`, `cs-ghidra/combat.md` 14.2). At each decision an NPC now takes the best weapon it carries
  by the game's score (skill x most damage x fAIMeleeWeaponMult, a bow or crossbow with ammunition of its class
  x fAIRangeMeleeWeaponMult, plus the armor term), not only the one it started with, and as the game does it never
  takes a weapon at condition 0 (a broken one stays in its inventory) and no bow, crossbow or thrown weapon while it is
  swimming: an archer in deep water fights with its dagger, or its fists. A weapon it takes in hand comes at its own
  condition, and one it puts away keeps its wear. Its arrows and thrown weapons now leave its inventory as it shoots.
  Creatures and the player choose nothing. Guesses: TODO.md "Weapon choice". Test:
  `weapon_pick`.
- **Play: doors, items and lights off the local map picture** (`95_wg_play_map.js` `leftOut`, `hidden`; `06_gl.js`
  `mapPicture`, `_mapHide`; `cs-ghidra/archive/r70_open_rows.md`). The game's map picture of a cell leaves out doors, items and
  lights as well as people; Play's drew them. Now a door, a sword on the floor or a lantern is not on the map, and the
  statics and the land still are. Every LIGH is left out, carriable or not (a guess, TODO.md "Play's map picture"). Test:
  `play_map`, `map_picture_hide`.
- **Play and the Preview: PlayGroup and LoopGroup by the group's kind** (`73_wg_scripts.js` `playgroup` / `loopgroup`,
  `groupLoops`, `loopCut`; `cs-ghidra/archive/r70_open_rows.md`). PlayGroup on a looping group (the idles, the walks, Torch...)
  now keeps it looping until something else is asked for, as the game does; it played once and went back to the idle.
  LoopGroup with flag 2 keeps its count (it looped for ever), and flag 2 on a play-once group (KnockDown, the hits and
  deaths) does what flag 0 does. A group queued behind a loop on the same bones starts at the end of the loop's pass
  (one on other bones leaves it alone). Guesses: TODO.md
  "PlayGroup and LoopGroup". Tests: `scripts_anim`, `scripts_r22`.
- **Play: the full tooltip on items in the world, and "Lock Level: Unlocked"** (`95_wg_play_menus.js` `tipFor`;
  `95_wg_play.js` `lockLine`, `tipFor`; `cs-ghidra/archive/r70_open_rows.md`). An item you aim at now shows the same tooltip as in
  the inventory (attacks, armor rating, condition, weight, value, charge, effects), not just its name, read off that
  copy's own wear and charge. A locked door or container shows "Lock Level: N" and an unlocked one "Lock Level: Unlocked"
  (sLockLevel with sUnlocked; doors showed "Unlocked" alone and containers nothing), as the game does. Guesses: TODO.md
  "Tooltips". Test: `play_tooltips`.
- **Play and the Preview: only NPCs in the player's cell see a theft** (`73_wg_scripts.js` `commitCrime`, `crimeHere`;
  `cs-ghidra/archive/r71_theft_and_stairs.md`, `cs-ghidra/crime_and_stealth.md` 5.1-5.3). Everyone Play had met stayed on its list of actors,
  at their own cell's coordinates, and interiors sit near the same origin, so in the Census Office an NPC of the prison ship
  (Jiub, a guard) could count as seeing a theft through the wall. A crime's observers and witnesses are now only actors in a loaded cell,
  and in the player's own cell when the player is indoors, as the game has it; and no creature notices a theft. Guesses:
  TODO.md "Who is looked at for a crime". Tests: `crime_cell_r71.test.js`.
- **Play and the Preview: people of a cell left behind are no longer unseen bodies in the room** (`73_wg_scripts.js`
  `cellHere`; `cs-ghidra/archive/r71_theft_and_stairs.md`). The same cell test now holds wherever actors near something are looked for:
  the AI's frame, its look for a fight and its avoid, the head turn, the spacing between actors, what blocks the player,
  the player's blows, arrows, GetDetected, the sneak eye, "enemies nearby" for rest, Idle lines, Detect on the map, the door's
  way and the actor info overlay. Their state is kept, so they go on when their cell is loaded again. Guesses: TODO.md "The
  same cell test beyond crimes". Tests: `play_cell_r71.test.js`.
- **Play and the Preview: NPCs slide past each other instead of walking in place** (`77_wg_ai.js` `room`;
  `73_wg_scripts.js` `stepTo`, `go`; `cs-ghidra/archive/r71_theft_and_stairs.md`). Two actors that met were pushed straight back out of
  each other's room, which cancelled a head-on step while Play still counted the NPC as walking, so it could walk in
  place forever (likely NPCs stuck on stairs). Now an actor slides along the other's circle, losing only the part of its
  step that heads into it, and one that makes no progress counts as blocked: it stands, and after 0.75 s gives that leg
  up, as the game's do. Two walking head-on pass each other. For testing, the Scripts log says once what holds up such
  an NPC. Guesses: TODO.md "Actors sliding past each other". Test: `room_slide_r71`.
- **Play and the Preview: NPCs climb stairs and slide along walls** (`71_wg_walk.js` `wallIn`, `stepUp`, `aiMove`;
  `73_wg_scripts.js` `stepTo`; `06_gl.js` `_wall`, `_walkStep`; `cs-ghidra/archive/r71_theft_and_stairs.md`). An NPC that met a wall
  stopped, and real stairs (20-unit risers, 16-unit treads) stopped it at a tread's front edge, its knee ray meeting the
  riser two steps up as a wall. Now, as the game's actors do, an NPC slides along a wall it meets and stops only when the
  slid step is blocked too or it walks in head-on; something whose top is under a step (32) above the floor its front
  is over is stepped onto; a slope under 46 degrees is walked and one steeper is a wall, land included. The player's own
  walk slides along a slanted wall too, instead of each axis on its own, and its lowest ray is just over the step box (32)
  rather than at 36, so a 33-unit ledge no longer lets the body walk into it. Guesses: TODO.md "Walls, slopes and steps".
  Tests: `walls_slopes_steps_r71`, `walk_body`.
- **Play and the Preview: no walking into the underside of stairs, nor through a wall while sliding round someone**
  (`71_wg_walk.js` `slopeAhead`, `wallIn`; `06_gl.js` `_wall`; `73_wg_scripts.js` `stepTo`; `cs-ghidra/archive/r71_theft_and_stairs.md`).
  The new slope rule took a surface's tilt either way up, so an overhang (the underside of a stair run, a sloping
  ceiling) counted as a ramp and NPCs and the player walked into it; a surface facing down is a wall again. And an NPC
  sliding round another actor was moved without asking the walls, so it could pass through a wall beside them; that
  slide is now asked of the walls too, and held there the NPC stands (and counts as blocked). Guesses: TODO.md "Walls,
  slopes and steps", "Actors sliding past each other". Test: `walls_review_r71`.
- **Play and the Preview: the floor under the body's corners, not only its middle** (`71_wg_walk.js` `bodyFloor`,
  `aiFloor`; `73_wg_scripts.js` `floorAt`; `06_gl.js` `_bodyFloorAt`, `_walkStep`; `cs-ghidra/archive/r71_theft_and_stairs.md`). An actor
  or the player found its floor under its middle alone, so one half over a step's edge sank to the lower floor and one at
  a ledge's edge dropped as soon as its middle was past it. Now, as the game's, the floor height is taken from the
  body's four corners (29 out on each axis, square to the world) as well as its middle, the highest within a step (32)
  of the feet, a corner over something steeper than 46 degrees left out: half over a step it stands on the step, and at
  a ledge it stays up until it is wholly off. On a slope the body rests on its uphill corners. Guesses: TODO.md "The
  floor from the body's corners". Tests: `walls_slopes_steps_r71`, `walk_body`.
- **Play and the Preview: walls block sight from both sides** (`73_wg_scripts.js` `los`, `headOf`; `71_wg_walk.js`
  `lineIn`; `cs-ghidra/archive/r71_theft_and_stairs.md`). The sight ray went through the drawn meshes with their back faces culled, so an
  NPC behind a wall could see through it from the wall's back side (a theft seen with no one in view), and it ignored
  anything within 80 of the target. Now, as the game's, it runs from head to head through the collision shapes, both
  faces, where no actor's own body stands, so a wall blocks either way and a low table does not. Every sight test uses
  it: theft and the other crimes, GetLOS, GetDetected, the AI's fights, flee and avoid, combat, sneaking and rest. Head
  heights are Play's eye (116, times scale). Guesses: TODO.md "Line of sight". Test: `sight_los_r71`.
- **Preview and Play: people cover up in a storm** (`77_wg_ai.js` `chooseIdle`, `idleState`, `stormNow`, `facesStorm`;
  `cs-ghidra/archive/r69_open_rows.md`, `cs-ghidra/archive/r74_todo_guesses.md` 5). When the wind is over fStromWindSpeed
  (0.7, the game's own spelling, read from the load order), whatever the weather is called, out of doors or in a room
  that behaves like it, an actor standing or waiting that already faces against the wind plays its storm idle (IdleStorm)
  instead of its own idle. The game turns nobody, so neither does the Preview, and a creature whose model has the group
  plays it too; indoors, in calm weather, in water, with a spell readied or in a fight it keeps the idle it had. Which
  wind value the game compares, what the facing test means, creatures and where the test stands in the game's idle order
  are guesses until read (TODO.md "Storm idle"). This is the game's own behavior, so there is no switch. Test: page `ai_rules`.
- **Play and fights: a spell's area measures to the mid-body, strictly inside** (`73_wg_scripts.js` `areaActors`;
  `cs-ghidra/archive/r69_open_rows.md`). The area of a Touch or Target effect (a script's Cast and a fight's spell, bolt or arrow)
  now reaches an actor only when its mid-body (its feet plus half of Play's one actor height, 128) is less than area x
  22.1 units from the impact, as the unpatched game measures; one exactly on the edge is missed, and one whose feet are in
  but body is out no longer counts. The player is reached even when knocked down; NPCs and creatures knocked down are
  still left out unless Code Patch switch 192 is on. The one height for every actor is a guess (TODO.md). Test: `codepatch`.
- **Play: the Lock spell leaves organic containers alone** (`93_wg_magic.js` `lockOpen`, `73_wg_scripts.js` `readScene`;
  the program's `scene_scripts` table `actor_organic`, viewcore `organic`; `cs-ghidra/archive/r69_open_rows.md`). A Lock cast at a
  container with the Organic flag (a plant, a barrel of the kind the game marks organic) now does nothing and the log says
  so, as the game's Lock does; doors and other containers lock as before, and Open is unchanged. What the game shows the
  player on such a Lock is a guess until read (TODO.md). This is the game's own behavior, so there is no switch. Needs the
  program rebuilt. Test: page `magic`.
- **Play: no one sees you beyond the view distance** (`95_wg_play_rest.js` `seen`, `viewDistance`;
  `cs-ghidra/archive/r69_open_rows.md`). Whether an NPC sees the player (sleeping in another's bed) now stops at the view distance,
  as the game's sight test does: an NPC farther off with a clear line no longer sees you. Play has no registry Render
  Distance, so it uses an OpenMW install's viewing distance, else 7168; which distance the game compares is a guess until
  read (TODO.md). This is the game's own behavior, so there is no switch. Test: page `play_rest`.
- **Preview and Play: NPC torches as the game has them** (`18_cellpreview.js` `npcTorchOut`, `npcNightTenths`, `npcRoll`,
  `roomNoSleep`; `17_cell.js`, the program's cell command `noSleep`; viewcore `npc.rs` `held_torch`;
  `cs-ghidra/archive/r69_open_rows.md`). No NPC takes out a torch in a room where sleeping is illegal; out of doors after 20:00 each
  NPC now rolls for it as the game does, 1 in 10 at 20:00 rising to 9 in 10 after 20:15 and through the night (the same
  NPC keeps its roll for the hour), where every NPC had one at 20:00; and Argonians and Khajiit carry torches too. Whether
  a failed roll puts a torch away, and whether an exterior's own flag counts, are guesses until read (TODO.md). No Code
  Patch fix for it is noted, so there is no switch. The room flag needs the program rebuilt. Tests: page `npc_dark`,
  viewcore `a_beast_holds_its_torch_out_at_night_too`.
- **Scripts and Play: GetMasserPhase and GetSecundaPhase answer 0 to 4, both Secunda's** (`73_wg_scripts.js`
  `moonPhaseValue`; `cs-ghidra/archive/r69_open_rows.md`). Both now give Secunda's phase from 0 (new) to 4 (full), as the unpatched
  game does, instead of the moon texture's place 0 to 7; the crescents are 1, the halves 2 and the gibbous moons 3, waxing
  or waning (a guess until read, TODO.md). No Code Patch fix for it is noted, so there is no switch. Test:
  `sky_weather_r43`.
- **Scripts and Play: PlaceAtMe and PlaceAtPC put the copy on the surface and around what is in the way**
  (`73_wg_scripts.js` `placeSpot`; `cs-ghidra/archive/r69_open_rows.md`). The copy now lands on the floor, table or land under its
  spot instead of floating at the anchor's height, goes in the next direction (front, right, behind, left) when something
  stands in the way, or onto the anchor's own spot when all four are blocked, and takes the anchor's whole rotation (with
  PlaceAtPC, the player's heading; the direction follows the heading alone). Test: `scripts_placeatme`.
- **Fights and Play: Disintegrate Armor's order after the shield** (`92_wg_combat.js` `disintegrateStep`,
  `DISINTEGRATE_ORDER`; `cs-ghidra/archive/r69_open_rows.md`). After the shield it now wears down the cuirass, then the pauldrons,
  bracers and gauntlets, then the helmet, greaves and boots, as the game does, instead of whichever piece was put on
  first. Test: `disintegrate`.
- **Fights and Play: a standing attack, cast or draw moves the legs too** (`92_wg_combat.js` `anim`,
  `95_wg_play_body.js` `parts`; `cs-ghidra/archive/r69_open_rows.md`). Standing still, an NPC's or the player's legs now play the
  swing, the cast or the weapon draw with the torso and arms, instead of staying in the idle pose; moving, the legs still
  walk or run under it. Tests: `combat`, `play_body`.
- **Script Edit: more of Random's unpatched bugs** (`editcore` `mwscript/check.rs` `game_bugs`; `cs-ghidra/archive/r69_open_rows.md`
  §Random). A warning on a Random with a maximum of 65, 66, 68, 70, 71, 76, 77, 79 or 82-84: without the Morrowind Code
  Patch the game rolls 0 to N + 1023 (Random 70 gives 0 to 1093). And a warning when something follows a Random under
  256 in a `set`, as in an `if`: the game drops it, so the variable gets the roll alone. Test: `check.rs`
  `unpatched_game_bugs`.
- **Fights and Play: Damage and Drain Fatigue stop at 0** (`92_wg_combat.js` `fatigueFloor`; Code Patch switch 18). As
  the unpatched game does (`cs-ghidra/code_patch.md`, fix 18, 0x460300), they no longer take fatigue below 0, so they
  never knock anyone out; a timed Drain gives back exactly what it took. With fix 18 switched on they go on below 0.
- **Fights and Play: a Code Patch switch for spell-casting fatigue** (fix 74, `castStart`). Unpatched, as before, a cast
  costs fFatigueSpellBase x fFatigueSpellMult x burden / capacity x its cost; switched on, (base + mult x burden /
  capacity) x its cost. Tests for both: `codepatch`.
- **Fights and Play: a fighter that loses sight of a hidden player** (`73_wg_scripts.js` `actorStep`). When the player,
  invisible or with Chameleon, goes unnoticed and no one else is there to fight, the fighter no longer stands still for
  that step. As the game does (`cs-ghidra/combat.md` 2.5, 0x54a7a0), it runs from the player when the player is fighting
  it, until its next decision, and otherwise its fight is over. Test: `stealth_r50`.
- **Fights and Play: Disintegrate Weapon and Armor** (`92_wg_combat.js` `disintegrate`; Code Patch switch 112). The two
  effects did nothing; they now wear a worn piece down as the unpatched game does (`cs-ghidra/magic.md` 8.11): each frame
  takes its magnitude x the frame's seconds cut to a whole number, so a small one takes nothing at usual frame rates;
  a weapon as new is never touched, armor loses the shield first, a piece under 1 is taken off and the effect ends, and
  creatures are not touched. With the Code Patch's fix 112 switched on, magnitude x duration comes off at once.
  Test: `disintegrate`.
- **CI: Clippy on Rust 1.101** (toolscore `save_ess_write.rs`). Rust 1.101's new `chunks_exact_to_as_chunks` lint failed
  the CI job on the quick keys' 40-byte slots of the `.ess` export; they are now taken as fixed-size chunks. Same bytes
  written. Checked: `cargo clippy --all-targets -D warnings` on every crate CI checks, with Rust 1.101.
- **Videos: a video let go gives no more frames** (`commands/video.rs` `Ahead::start`). When a video was closed while
  its thread was decoding a frame, that frame still went into the emptied queue, so the next batch handed it out after
  the video had stopped. The thread now drops it and ends. This made the CI test
  `a_video_let_go_answers_no_more_and_its_thread_ends` fail about one run in four. Checked: that test 2,000 times in a
  row (four loops at once), all passed.
- **Play: windows you have undocked in Morrowind stay pinned** (`95_wg_play_menus.js` `pinned`). A window that Morrowind.ini
  has undocked ([MenuStates]) now stays up in Play from the start, until you pin or let go of one here. Test: `play_look`.
- **Preview: snow without its lines in Morrowind.ini** (`25_sky.js` `SNOW_DEFAULTS`). A setup whose ini has no snow numbers now
  gets the game's own instead of a guess: a smaller square, fewer flakes. Test: `sky_snow`.
- **Play: pickpocketing by the game's own rules** (`95_wg_play_items.js`; read in Morrowind.exe). You can rob someone knocked
  out without sneaking: no roll, but a theft if seen. The roll is on the whole stack, even for one piece of it. Take All is
  there and does not stop when you are caught. Nothing can be put into a pocket. Being caught shuts the window, which rolls
  once more. Test: `play_items`.
- **Play: eating and drinking as the game does** (`95_wg_play_items.js`). Both play the game's `Swallow` sound. A failed
  ingredient uses the game's message, and one with no first effect is not used up. Test: `play_items`.
- **Play: Options and the HUD as the game has them** (`95_wg_play_options.js`, `95_wg_play.js`). Options has the game's
  Preferences and Audio pages, plus one for Wraithguard's own switches. New there: the crosshair switch, and Quick save,
  which writes an Autosave before you rest or wait (on by default, as in the game). Voices and footsteps have their own
  volume, no longer under Effects; footsteps in Play start at the game's 65. The target's health bar also shows when you
  miss, lasts 3 seconds and fades at its end. The sneak icon stands beside the magic slot. The Mark is no longer drawn on
  the world map, only on the local one. Tests: `play_options`, `play_save`, `play_map`, `play_hud_slots`.
- **Play: Spellmaking and Enchanting work by the game's own rules** (`95_wg_play_craft.js`; read in Morrowind.exe). With more
  than one effect an enchantment costs as much of the item as in the game, which is more than before. A constant effect needs
  a soul of 400. The soul must hold one use. Your own enchanting rolls once for each effect, with Intelligence, Luck and
  fatigue in it, and no longer shows a chance. A made item comes whole. Magnitudes start at 0, effects are sorted by name and
  a new effect starts on Touch. An enchanter keeps what was stolen from them. Tests: `play_craft_magic`, `play_services`.
- **Spell bolts fly at their effect's speed** (viewcore `npc`). The speed was read from the field beside it, the effect's
  size.
- **Play: Alchemy works by the game's own rules** (`95_wg_play_craft.js`; read in Morrowind.exe, 0x59c030). The retort,
  alembic and calcinator change a potion as in the game, one potion gets each effect once, and a potion's look is random.
  The name box fills with the first effect. A potion equal to one you have joins it and takes the new name. Create ends
  Invisibility. Tooltips of potions and ingredients hide the effects your Alchemy does not know yet. Test: `play_craft`.
- **Play: magic effects have the game's fixed flags in the menus** (viewcore `playdata`). A plugin's record holds only
  three of them, so the crafting windows did not know which effects are harmful, have no duration or ask for a skill.
- **Play: the main menu, saving and loading as the game has them** (`95_wg_play_options.js`, `95_wg_play_save.js`). The
  main menu uses the game's own button pictures. In a game it has no Credits; before one it has Options. Clicking a save
  loads it, after a question if you are playing. The save list starts with a row for a new save, and any row opens a box
  for the name. New, Exit, loading and writing over a save ask in the game's own words. You cannot save before character
  creation is over. Tests: `play_options`, `play_save`, `play_save_lists`.
- **Play: diseases that damage an attribute or a skill wear it down** (`95_wg_play_fight.js` `wearing`): a first hit, then on
  every second until you are cured, and a cure gives nothing back, as in the game (Restore does). A constant effect
  with a range takes a roll as it starts, not always its least. Tests: `play_fight`, `sun_damage`.
- **Play: the person you talk to no longer turns by itself** (`95_wg_play_talk.js`). The game never turns them: they face you when
  they have greeted you first, and otherwise keep their back to you. Test: `play_talk`.
- **Play and fights: five rules set to the unpatched game's** (`92_wg_combat.js` `resolve`, `reach`, `blindTerm`,
  `95_wg_play_fight.js` `stealthTerms`, `95_wg_play_services.js` `trainValue`; `cs-ghidra/code_patch.md`). Claws and fists no
  longer wear down the armor they hit; only weapons do. Armored boots no longer weigh on your sneaking; shoes do. Training
  goes by your skill as it stands, a fortified part counted. Blind from a spell now counts in the hit roll, and, as in the
  game, makes the player hit better and everyone else worse. Bare hands reach 1 while a spell is chosen. Preview > Code Patch
  has a switch for the boots (155), training (33) and Blind (25), and Weapon reach (96) covers the hands. Tests:
  `codepatch`, `play_fight`, `play_services`.
- **Play: the swinging and the idle camera stand where the game puts them** (`95_wg_play.js` `swingStart`, `vanityStep`).
  Hold Toggle POV and the camera begins where you last left it, at the distance you last chose, 8 units a wheel notch,
  a little above the head; the idle camera turns clockwise, and only the keys that count in the game end it (not the wheel
  or a quick key). Test: `play_controls`.
- **Play: Always Use Best Attack, and forward with a side** (`95_wg_play_fight.js` `attackType`). The best attack counts the
  least and most damage together, and bare hands then swing any way; moving forward and sideways at once chops. Test: `play_fight`.
- **Play: Next and Previous Weapon and the quick keys as the game's** (`95_wg_play_quick.js`). Weapons come in the order you
  took them, worn out ones passed over; the tenth quick key is always bare hands; keys pressed while knocked down or
  mid-swing wait and all run; a thing you no longer carry is said. No quick keys before character creation ends. Test: `play_controls`.
- **Play: a controller's stick walks slower when pushed a little, and runs when pushed all the way** (`95_wg_play.js` `pad`,
  `06_gl.js`), as the game reads a joystick. Test: `play_rust_round`.
- **Play: the Morrowind save export follows the game's own save loader** (toolscore `save_ess_write`;
  `95_wg_play_save.js` `essSnapshot`). The first version had the player's records in an order that would have crashed the
  game, left the camera with no rotation, made everyone fall down slopes and could dress you in the wrong things. Now the file
  also carries your progress in skills and toward the level, the race's and birthsign's resistances, faction reputations
  and expulsions, topics, the Mark, quick keys, the weather, your face and hair, a class you made and the save's own name.
  Potions, spells and enchanted things made in Play are left out until the save carries their records, and abilities other
  than resistances and worn enchantments' effects are not in force until put on again. Not loaded in Morrowind yet. Needs
  the program rebuilt. Tests: `save_ess_write`, page `play_save_ess`.
- **Starting from a Morrowind save: magicka and fatigue were swapped** (toolscore `save_ess`). A Morrowind `.ess` picked for
  Play or the walking body gave your fatigue as your magicka and the other way round. Needs the program rebuilt. Test:
  `a_morrowind_save_gives_the_players_place_inventory_equipped_items_and_stats`.
- **Play: cells follow the game's rules for the dead and for sounds** (`95_wg_play_spawn.js` `arrived`, `73_wg_scripts.js`
  `cellsChanged`). The dead of a square are looked at each time you walk back into its neighbourhood, a door or teleport
  stops looping sounds even when it lands close by (never your own), and voices left behind stop. Test: `play_cells`.

- **Play: doors and the people round them follow the game** (`95_wg_play.js` `npcDoor`, `stepAside`, `doorOut`). Someone an
  opening door touches runs straight out of its way for half a second; a closing door just waits for them. An NPC's key
  also takes the trap off. Creatures that use weapons open doors too, but not with a key, and people going back to their
  post after a fight open them. Tests: `play_doors`.
- **Play: `Lock 0` locks at level 0 and RemoveItem takes a worn item off first** (`73_wg_scripts.js`), as the game does.
  GetDisabled answers for a thing whose cell is not loaded. Tests: `scripts_r43`, `scripts_r22`, `play_not_bodies`.
- **Play: wanderers give up their path grid as the game's do** (`73_wg_scripts.js`): after seven points in a row they have no
  way to, not after bumping into walls; and every walk passes its corners by the game's arrival test. Test: `ai_routes`.

- **Play: a scripted reference the scene missed is started, and an activation says why it was not taken**
  (`73_wg_scripts.js` `bindMissed`, `95_wg_play_menus.js` `activate`, `unscripted`). A scripted reference whose script was
  known but which had no running instance never ran its script, so an NPC whose script takes the Activate key gave plain
  dialogue instead. Play now starts such a reference once a second and before an activation, and says so in the Log.
  When an activated object's script can't take the activation (not read, didn't parse, stopped), the Log says why the
  default action happened. Tests: `play_activate_scripted`, `play_scripts_late`.
- **Play: a door a script unlocked opens for the Lua too** (`74_wg_lua.js` `delta`). Between scene builds, Play told the
  Lua only what scripts had moved, placed or switched on and off, not a lock a script changed. So after the Census
  Office's script unlocked its door, the tooltip said Unlocked while OpenMW Lua and MWSE mods still saw it locked, and a
  mod that handles locked doors refused to let you open it. A changed lock is now sent the next frame. Test:
  `play_lua_locks`.
- **Lua: the worker no longer runs scripts without its memory cap** (`viewcore/src/luaproc.rs` `serve`, `cap_memory`;
  code audit 2026-12-27). The Lua worker set its own memory limit and went on whether or not the system took it. Now a
  refused limit stops the worker before any script runs, and the program says why. A tighter limit already set on the
  program (`ulimit -v` on Linux) counts as the cap. Test: `luaproc` `a_lower_hard_limit_counts_as_the_cap`.
- **Lua: the JSON reader refuses what is not JSON** (`viewcore/src/luarun.lua` `json.decode`; code audit 2026-12-27).
  It used to skip the `:` and `,` between members without looking, take a missing closing bracket, ignore text after the
  value, take any letter after a backslash, and read a `\u` surrogate pair as two broken characters. A mod's config file
  that is not JSON (MWSE `loadConfig`, `json.loadfile`) was then taken in part; now it is refused and the mod gets its
  defaults. A pair of surrogates is now one character, and a null in an array still keeps its place. Test: `luarun`
  `json_reader_is_strict`.
- **Lua: `rawset` no longer gets past a guarded write** (`viewcore/src/luarun.lua` `sandbox`; code audit 2026-12-27).
  OpenMW's read-only libraries and the objects scripts share refuse a plain write, but `rawset` went straight past that,
  so one script could change them for every other. Those are now refused; a script's own tables work as before. Test:
  `luarun` `rawset_does_not_get_past_a_guarded_write`.
- **The file index cache keeps every file under its folder** (`viewcore/src/vfsindex.rs` `sound`; code audit
  2026-12-27). An edited cache file could name a file outside the Data Files folder (`..`, a root or a drive). Such an
  entry is now walked again as if its folder had changed. Test: `vfsindex` `a_cache_entry_outside_the_root_is_walked_again`.
- **Play: Use is not taken by a lockpick you no longer carry** (`95_wg_play_fight.js` `tool`, `73_wg_scripts.js`
  RemoveItem; code audit 2026-12-27). A script's RemoveItem of your last lockpick or probe left it on the equipped list,
  so Use still tried to pick the lock under the crosshair. RemoveItem of the last one now takes it off, and only a pick or
  probe you still carry takes Use. Tests: `play_fight`, `scripts_r22`.
- **Verify: no false "cannot be a constant effect" warnings** (`editcore/src/verify.rs` `effect_bits`). With MGEF
  records in the load order, Verify read an effect's no magnitude, no duration, cast range and cap bits from the record,
  where the Construction Set keeps them in its own table and the record holds only spellmaking, enchanting and the dark
  light. It now takes them from that table by the effect's number (`ordercore::effects`, which matches the CS's lists in
  `cs-ghidra/records_and_files.md` 10.1), so an effect a mod's MGEF flags differently is judged as the CS will load it.
  Tests: editcore `verify` (`the_effect_flags_come_from_the_construction_sets_table_not_the_mgef_records`).
- **AI: actors stop where the game's do** (`73_wg_scripts.js` `go`, `77_wg_ai.js` `arrived`). A walk to a point (a
  travel package, a wander, a flight, the walk back to a post, an escort's goal) now ends by the game's arrival test:
  |dx| + |dy| within max(64, speed x frame time x rate), so actors stop up to 64 units short as in the game, not at the
  Preview's own 16 to 64 units, and slow to rest there (`onWalkToTarget` 0x53ed30, `cs-ghidra/animation_and_nif.md`
  9.4). Which rate the test reads is a guess (TODO.md). Tests: `ai_routes`, `ai_walk_rates`.
- **Magic: a script's Cast meets Spell Absorption** (`73_wg_scripts.js` `castSpell`, `92_wg_combat.js` `absorbs`). A
  script's Cast or ExplodeSpell of Burden, Feather or Strength went past the target's Spell Absorption. Each Absorption
  now rolls for it and, when one takes it, the target gets the spell's cost in magicka; Reflect is not asked, as the game
  does not for a script's Cast (`cs-ghidra/magic.md` 4.1). Test: `magic`.
- **Fights: spells and enchanted arrows have their area** (`92_wg_combat.js` `area`, `boltMiss`, `shotAt`). A fight's
  spell with an area now reaches every other living actor within area x 22.1 units of the impact, as the game's Touch and
  Target impacts do, the caster and the one hit left out, each with its own roll. A bolt that meets a wall, the land or
  the water goes off there, and an arrow's on-strike enchantment goes off where it lands on the ground or in the water,
  area and all (`cs-ghidra/magic.md` 3.3-3.4, `cs-ghidra/combat.md` 15). Test: `magic`.
- **Play: containers and activators are no longer treated as people** (`73_wg_scripts.js` `isBody`, `actorsFrame`,
  `startPlay`; `71_wg_walk.js` `actorAt`; `77_wg_ai.js`; `92_wg_combat.js`). Play keeps some state for any object a
  script touches, such as a group it plays or an item count asked of it. That state sat with the people's, so such
  objects were treated as people: they stood as invisible walls the size of a person, were dropped onto the floor, played
  idles and footsteps, were pushed out of people's way, and stopped arrows. Character creation's trigger boxes and
  animated containers (OpenMW Graphic Herbalism's plants) showed it most. Now only the player, NPCs and creatures walk,
  settle, block, are pushed and are hit, and a group played on an animated object makes no actor of it. Test:
  `play_not_bodies`.
- **Play: a script's Enable or Disable of an object in a cell that isn't loaded** (`73_wg_scripts.js` `call`,
  `bindScene`; kept in saves). CharGenClassNPC hides the prison ship and the dock from inside the Census Office. Those
  objects weren't loaded there, so Play dropped the call, and the ship and dock were still there outside. The call is now
  kept by id and done on that object once its cell loads. Test: `play_not_bodies`.
- **AI: a wanderer gives up its path grid after six failed walks** (`73_wg_scripts.js`, `77_wg_ai.js` `wanderPoint`).
  As in the game, six path failures in a row drop the grid for that wander, which then picks its spots as an actor with
  no grid does instead of trying the same blocked way again (`cs-ghidra/ai_and_actors.md` 3.1). Test: `ai_routes`.
- **Magic: each actor an area reaches rolls its own magnitude** (`73_wg_scripts.js` `castSpell`). A script's Cast or a
  bolt with an area rolled one magnitude for everyone it reached; the game gives each its own entry and roll
  (`cs-ghidra/magic.md` 3.4). Tests: `ai_r27`, `scripts_bolt`.
- **Magic: Chameleon's fade has the game's limits** (`93_wg_magic.js` `alpha`). The model's opacity holds the Chameleon
  sum at 75, so nothing fades below 0.25, and the player shows 0.75 or less from the first point (`chameleon` 0x460be0,
  `cs-ghidra/magic.md` 8). The fade is still not drawn. Test: `magic`.
- **Play: jail's recovery and Stunted Magicka** (`95_wg_play_talk.js` `serve`). A sentence now gives you the days of
  sleeping recovery the game gives (hour by hour, by your Endurance and Intelligence), so Stunted Magicka keeps your
  magicka where it was; the other actors get their health and fatigue back, and their magicka unless Stunted
  (`cs-ghidra/crime_and_stealth.md` 9.3). Test: `play_talk`.

## 5.0.10

### Added

- **Play: drag from a container straight to the ground** (`95_wg_play_menus.js` `letGo`). An item dragged out of an
  open container onto the world is now taken and dropped at your feet in one go (a theft if it is owned, as any take).
  Test: `play_menus`.
- **Play: bare hands show the Hand-to-hand icon** (`95_wg_play.js` `slots`). With no weapon in hand the HUD's weapon slot
  shows the Hand-to-hand skill's icon from your install instead of an empty frame. Test: `play_hud_slots`.
- **Play: the Mark on the world map** (`95_wg_play_map.js` `worldMarkAt`). The Mark spell's mark now shows on the world
  map too: where it stands outside, and for a mark made in a room, where that room's door out leads while you are in it.
  Test: `play_map`.
- **Play: an enchanted item glows on its HUD slot** (`95_wg_play.js` `drawSlots`). A readied enchanted item, or an
  enchanted weapon in hand, now stands on the inventory's magic glow (your install's `menu_icon_magic`) in its HUD slot.
  Test: `play_hud_slots`.
- **Play: Voice and Footsteps volumes, the ini's credits video, and the Mark on the map** (`95_wg_play_options.js`,
  `73_wg_scripts.js`, `src/cellviewer/commands/video.rs`, `95_wg_play_map.js`). Options now has the game's five sound
  sliders: Master, Voice, Effects, Footsteps and Music. Voice scales every spoken line and Footsteps your steps (the
  same setting as the walking body's panel). The main menu's Credits play the video Morrowind.ini's `[Movies] Credits`
  names, else `mw_credits.bik`. The Mark spell's mark shows on the local map and the HUD's map in its room or outside.
  Tests: `play_options`, `play_map`; the ini's Credits key in `video.rs`'s own test.
- **Snow ripples** (`44_wg_precip.js`, `43_wg_rain.js`). With Morrowind.ini's Snow Ripples on (off in the retail ini),
  every snowflake that falls into the water within Snow Ripple Radius now rings it where it landed, in the same ripple
  field the rain uses, so the dynamic ripples have to be on. Snow Ripple Scale sizes the ring and Snow Ripples Per Flake
  deepens it; the game's own ring sprites are not read yet (`TODO.md`). Test: `sky_snow`.
- **Play: diseases and blights show on your numbers** (`95_wg_play_fight.js` `illApply`). The Fortify and Drain
  Attribute and Skill effects of every disease and blight you carry now go on your attributes and skills, so the stats
  window and every roll feel them, and come off again when you are cured. Damage effects (Corprus's slow worsening) are
  not applied yet (`TODO.md`). Test: `play_fight`.
- **Play's console runs the console's own commands** (`95_wg_play_options.js` `COMMANDS`, `95_wg_play.js` `goCell`,
  `73_wg_scripts.js`, `06_gl.js`). `coc "Cell name"` (CenterOnCell) takes you to a room, standing just inside its door,
  or to a named exterior; `coe x y` (CenterOnExterior) to the middle of that square, on the land. `tgm` is god mode
  (health, magicka and fatigue stay full and nothing kills you), `tcl` turns collision off (you fly through walls and
  floors), `tai` holds every actor's AI, `ra` puts the actors of the cells loaded back where they started, `tm` hides
  the HUD, `sv` lists the picked object's script variables, `help` lists them and `qqq` leaves Play. They follow
  OpenMW's console; the game's own handlers are not read yet (`TODO.md`). The other console-only commands still say
  they are not run. Tests: `play_options`, `play_fight`.
- **Play: item drag and drop** (`95_wg_play_menus.js`). Drag an item out of the inventory into the world to drop it,
  onto your figure to wear or use it, or between your pack and an open container (or a pickpocket's victim) to move it.
  A stack asks how many first in the game's quantity window (a slider and the number, starting at the whole stack);
  hold Shift to move it all. A click still does what it did. Test: `play_menus`.
- **Play fills the window** (`95_wg_play.js` `syncChrome`). While Play has the view, the Preview's own interface hides:
  the top bar, both columns, the bottom status bar and the view's buttons, sliders and hints, so the game fills the
  window. Shift+Esc lets the mouse go and brings it all back (also with a game window up), as does switching to another
  window; a click in the view hides it again. The start card shows it, and leaving Play puts it back. Play's own HUD,
  menus, main menu, console, books, conversations and videos stay. Test: `play_mouse`.
- **Play mode: saves, quicksave and quickload, and a clean restart** (`95_wg_play_save.js`, `95_wg_play_options.js`,
  `95_wg_play.js`, `95_wg_play_chargen.js`, `95_wg_play_fight.js`, `95_wg_play_map.js`). The main menu's Save and Load
  now work: Save asks for a name (or a save to write over), Load lists your saves newest first with Delete, and Export
  and Import move one to a `.wgsave` file and back. F5 quicksaves and F9 quickloads (or the keys you rebound in the game).
  A save keeps the whole Play session: the scripts' globals, locals and running scripts, the journal and topics, every
  actor with what it carries and wears, its health and its AI, what was disabled, moved, placed or killed, leveled
  spawns, doors, made potions, books read, the map, merchants' gold and stock, disarmed traps, the hour and the weather,
  where you stand and what Lua mods saved. Saves are Wraithguard's own format kept beside the page, not Morrowind
  `.ess` files. New Game, Load and the death panel's buttons now end the game in hand cleanly first, so a bug no longer
  means restarting the program; the start card and the death panel have a Load game button too. Switching between Play
  and the other pages keeps the session as before. The save lists' layout and words, the quicksave messages and when
  saving is refused are guesses until read in the game (`TODO.md`). Test: `play_save`.
- **Sun Damage burns in daylight** (`93_wg_magic.js` `sunScale`, `92_wg_combat.js` `effects`, `dotsFrame`,
  `95_wg_play_fight.js` `constants`; `cs-ghidra/archive/r52_magic.md`). A Sun Damage spell or potion, and in Play your own
  (a vampire's ability or a worn constant enchantment), take magnitude x scale health a second, never resisted. The scale
  is the game's: 0 indoors (unless the room behaves as outdoors) and at night; else max(glare x day,
  fMagicSunBlockedMult x day), with day the sun's rise and set by the clock and glare the weather's Glare View, blended
  into the next weather's by its Clouds Maximum Percent. Vampirism and Corprus's worsening are still not modeled
  (`TODO.md`). Test: `sun_damage`.
- **Play mode: Spellmaking, Enchanting and Soultrap** (`95_wg_play_craft.js`, `95_wg_play_services.js`, `93_wg_magic.js`,
  `viewcore` `playdata.rs`). The Spellmaking and Enchanting services in a conversation open the game's windows: pick
  effects from the spells you know, set their range, magnitude, duration and area, and see the cost and price as the game
  sums them. A spell you make is known and casts like any other. A filled soul gem clicked in your pack opens your own
  enchanting, with the game's chance; a merchant's always works. The item you make strikes, casts or is worn like the load
  order's own. Soultrap now fills the smallest gem that holds a creature's soul when it dies, and a filled gem sells for
  its value times the soul. Which effects and values the windows allow, the cast types and your own roll follow OpenMW
  until they are read in the game (`TODO.md`). Tests: `play_craft_magic`, viewcore `creatures_send_their_souls`.
- **The game's own snowflakes** (`44_wg_precip.js` `_snowStep`, `_drawSnow`, `25_sky.js` `snowNow`, `viewcore`
  `weather.rs`; `cs-ghidra/archive/r52_sky.md` 8 and 9). Snow no longer runs `snow.nif`'s particle systems (they stand in
  only where the install has no `BM_Snow_01.nif`). As in the game, floor((w - Snow Threshold) x Max Snowflakes /
  (1 - Threshold)) flakes fall for the snow's weight w, coming in by chance at up to (wanted - falling) x dt / Snow
  Entrance Speed a frame, and all at once after a fixed weather is picked or a cell is crossed. Each drifts with the
  blended wind and falls at Snow Gravity Scale x Precip Gravity (75 a second at the code defaults), wrapping round you
  in a square Snow Diameter across and between Snow Low Kill below and Snow High Kill above, hidden under the water,
  at alpha (w - T) / (1 - T). The snow keys are read from Morrowind.ini's `[Weather Snow]` and `[Weather]` and from
  openmw.cfg. The spawn chance, where a flake starts, the default values and how a flake is lit are the Preview's own until
  read in the game (`TODO.md`); snow ripples are not drawn. Tests: `sky_snow`, `weather` `snow_keys_come_from_both_ini_sections_or_openmw_cfg`.
- **Play mode: an Open spell on another's door or container is a trespass, and a pick or a repair ends Invisibility**
  (`95_wg_play_fight.js`, `93_wg_magic.js`, `95_wg_play_services.js`; `cs-ghidra/archive/r52_followups.md` 3 and 4,
  `cs-ghidra/archive/r54_play_skills.md` 4). Your Open on a door or container you may not use (an NPC's whose global is
  not set, or a faction's you lack the rank for) is a Trespass whether or not it opens the lock: the same crime with the
  same witnesses as picking someone's lock. A Lock spell files nothing. Lock and Open now take only doors and
  containers, from your spells and from a script's `Cast`. Trying a lockpick or probe ends your Invisibility before the
  attempt, so the trespass that follows is seen; picking a faction's lock is no longer a trespass (in the game only an
  NPC's is). Trying a repair tool ends Invisibility too. Play's guesses (whether Open's trespass needs the lock data
  Open itself needs, and which repair ends Invisibility) are in `TODO.md`. Tests: `play_open_trespass`, `magic`,
  `play_services`.
- **Play mode: Esc opens the game's main menu** (`95_wg_play_options.js`, `95_wg_play_menus.js`, `96_wg_video.js`). A plain
  Esc in the world now opens the main menu the game maps to it, with Return, New, Save, Load, Options, Credits and Exit,
  instead of going straight to Options; Shift+Esc still lets the mouse go. New asks first, then starts a new game on the
  prison ship. Options opens the Options window, and its Return or Esc comes back to the main menu. Credits plays the
  install's `mw_credits.bik`. Exit asks first, then leaves Play. Save and Load are shown but can't be used yet, because
  Play keeps no saves. A second Esc closes the menu, and Esc on a question answers No. The buttons use your install's
  button pictures when it has them, else the words. Their order, the words, the two questions and the pictures' names
  are guesses until read in the game (`TODO.md`). Tests: `play_options`, `play_mouse`.
- **Play mode: Options, a console, the HUD's active effects and your target's health** (`95_wg_play_options.js`,
  `95_wg_play.js`, `95_wg_play_menus.js`). Esc opens Options as in the game, and Shift+Esc now lets the mouse go. Options
  has the volumes, the difficulty, Always Run, Subtitles, and Wraithguard's all topics and videos switches. The key left
  of 1 opens a console: type a script line, click an object to make it the line's reference, and a Get function prints
  its value. The HUD shows a row of icons for the effects on you and, after you strike someone, their health bar for a
  few seconds. Menu Mode no longer opens under a video, the death panel, a message box, the console or Options. Where
  the effects row and the bar stand, and the Options window's words, follow OpenMW until read in the game (`TODO.md`).
  Tests: `play_options`, `play_mouse`.
- **Play mode: the Alchemy window** (`95_wg_play_craft.js`). Click a mortar, alembic, calcinator or retort in your pack and
  the game's Alchemy window opens with the best of each kind you carry. Put in two to four ingredients, see the effects
  they share (a '?' for one you don't know yet), name the potion and press Create: you can fail, and one of each
  ingredient is used either way. A potion you make stacks with the same one made before, drinks from the pack like any
  other and is kept with the session; success practices Alchemy. An OpenMW Lua mod's `Alchemy` mode opens the same window.
  The potion's numbers follow OpenMW until the game's own routine is read (`TODO.md`, the Fidelity card). Test:
  `play_craft`.
- **Play mode: OpenMW Lua mods see every skill raise, OpenMW's window names and each copy of an item** (`95_wg_play_lua.js`,
  `viewcore` `luaplay.lua`; `viewer-shell/PLAY_LUA.md`). A trainer's point, a skill book's and each day of a prison sentence
  go to `I.SkillProgression`'s level up with their source (trainer, book, jail), and persuasion's Speechcraft, barter's
  and a bribe's Mercantile and a repair tool's Armorer go to its skill use with OpenMW's use types, so a mod's handlers can
  change or stop them; with OpenMW's own skill scripts off, Play raises the skill as before. Windows are reported by
  OpenMW's ids (`WaitDialog`, `LevelUpDialog`, `Trade`...), and a sentence served is the `Jail` mode, a load screen
  `Loading` or `LoadingWallpaper`. The copies of an item that differ (the one in use, a worn-down one, those as new) are an
  object each, with their own condition and charge; a script's change to one, or a move of it into a container, keeps to
  that copy. Which windows each mode has, and when the load modes start, follow OpenMW until read in its own scripts
  (`TODO.md`). Tests: `play_lua`, `luarun` `play_gives_each_copy_its_object`, `play_raises_with_their_source_and_names_openmw_s_windows`.
- **Play mode: cells as the game keeps them** (`73_wg_scripts.js`, `95_wg_play_spawn.js`, `95_wg_play.js`;
  `cs-ghidra/world_and_cells.md` 2 and 4, `script_runtime.md` 10.4). Only the scripts of the room you are in, or of the
  3x3 squares round you outdoors, run; a cell you leave keeps its things and their scripts' values, and they go on when
  you come back. The game's cell cache sets when a cell is read again: Morrowind.ini's Exterior and Interior Cell Buffer
  (25 and 5 unless it says otherwise), the oldest cell you left let go first, never the ones round you; so a long walk no
  longer keeps every cell it crossed. An NPC or creature that walks into the next square is in that cell from then on, and
  so is anything a script's Position or PositionCell sends to another cell: drawn there, its script running there, with
  the same state. A door or a teleport stops the looping sounds, which their scripts start again. The walk between cells,
  an outdoor cell walked back into keeping its dead, and which changes of cell stop the loops are Play's guesses until
  read in the game (`TODO.md`). Test: `play_cells`.
- **Play mode: swinging doors wait for whoever is in the way, and NPCs open doors** (`95_wg_play.js`, `73_wg_scripts.js`,
  `viewcore` `world.rs`; `cs-ghidra/archive/r67_teleports.md` 3). A door turning on to someone on the side its leaf moves to
  goes no further and falls silent until they are out of the way; anyone but you whom a leaf touches turns and steps
  aside. An NPC, or a creature with the Biped flag, that is fighting, arresting or on a package other than wandering
  opens the door it walks into, and stands while it swings: a locked one only with its key (then unlocked), a scripted
  one by asking its script, which opens it with its own `Activate`; one standing open it shuts, as in the game. A
  follower's old copy left behind a load door no longer runs its script. The reach, the step aside and the waits are
  Play's own until read in the game (`TODO.md`). Tests: `play_doors`, `commands` `an_npc_s_boots_class_and_a_creature_s_flies_flag_are_sent`.
- **Play mode: the rest of the game's controls** (`95_wg_play.js`, `95_wg_play_quick.js`, `06_gl.js`, `viewcore` `winkeys.rs`;
  `cs-ghidra/archive/r52_misc.md` 10, `r45_magic.md` 4, `r58_open.md` 8, `r62_first_person.md` 1). The mouse turns at the game's
  rate, 0.002 radians a count, or at the sensitivity and Flip Y you set in the game (read from the registry on Windows).
  Auto Run walks you on until you press a direction. Next and Previous Weapon and Spell go through what you carry and know.
  The quick keys 1 to 0 are real quick keys: the Quick Menu key (F1) opens a window to give each one an item or magic,
  and a key wears or draws its item, reads its book, drinks its potion, or readies its spell; they are kept with the session. Holding Toggle
  POV swings the camera round you, the wheel taking it from 75 to 500; in the first person, sneaking lowers your view.
  The cycling order and what a quick key does follow OpenMW until they are read in the game (`TODO.md`). Test:
  `play_controls`.
- **Play mode: potions, ingredients and pickpocketing** (`95_wg_play_items.js`). A click on a potion in your pack drinks it,
  as NPCs drink one in a fight; a click on an ingredient eats it, for its first effect. Activate a person while sneaking to
  open their pockets: each stack you take, and closing the window, can get you caught, which is the game's Pickpocket crime
  with the victim reacting first; what you take is stolen from them. Eating and the pickpocket roll are guesses after
  OpenMW until the game's own routines are read (the Fidelity card says so). OpenMW Lua mods' `UseItem` drinks and eats
  the same way and gets `onConsume`. Tests: `play_items`, `stealth_r50`.
- **NPCs look for you each moment while you are invisible or have Chameleon** (`73_wg_scripts.js` `hiddenPick`;
  `cs-ghidra/archive/r52_misc.md` 4). A fighting NPC makes the sneak roll on every step of its target choice, as the game does every
  frame; unnoticed, it has no target for that step, or takes another foe that is nearer.
- **Editor: the Construction Set's reports** (`50_wg_editor_reports.js`, `commands/reports.rs`; `cs-ghidra/archive/r49_cs_compare.md` 4.1).
  The toolbar's Reports lists doors outside that lead nowhere, interiors with no way out, interiors with no north marker,
  topics whose ID is an object's too, and cells whose land does not meet a neighbor's (with the side and the gap). A double
  click goes there, a column's head sorts, Copy takes the whole list. Test: `reports_dom`.
- **Editor: the Object Window's Count is a use count, as in the Construction Set** (`commands/reports.rs` `uses_of`; `cs-ghidra/archive/r52_cs.md` 6).
  Placed references, entries of leveled lists, what containers, NPCs and creatures carry, and spells for each who knows them.
- **Play mode: the map is a picture of the place, as in the game** (`95_wg_play_map.js`, `06_gl.js` `mapPicture`,
  `cs-ghidra/archive/r64_maps.md`). Each cell is drawn once from above a moment after it stands, one at a time, and only what you have
  walked shows. Doors are marked and say where they lead, an interior turns to its north marker, Detect effects mark what
  they find, a double click writes a note, the map can be dragged. The HUD's box shows the same map; a click on it opens the
  map. The world map has the game's colors by height, the cells you visited laid over it and squares with names on the
  named ones; `ShowMap` works. Explored squares, notes and marks are kept between sessions. Test: `play_map`.
- **Women and beasts move by their own animations** (`viewcore` `models.rs` `person_files`; `cs-ghidra/archive/r44_anim.md` 3b), your
  character in Play too. A woman's file goes over the man's, an Argonian's swimming over the beasts' file, as in the game.
- **Preview: flat light** (`06_gl.js` `opts.flatLight`, `p_flat`). A switch under Fog that lights everything the same from all sides
  with no sun, like the Construction Set's bright lights, for working in dark places. Off at every start; Play ignores it.
- **Play mode: leveled creatures instead of their markers** (`95_wg_play_spawn.js`, `cs-ghidra/archive/r65_leveled_spawns.md`). The
  black figures were the Construction Set's placeholder. Each list is rolled as its cell comes in, by the game's pick and your
  level, and gives a real creature or NPC that is kept over visits. A cleared body, or a list that gave nothing, is rolled
  again on a later visit.
- **Play mode: the dead are cleared or live again** after the load order's `fCorpseClearDelay` or `fCorpseRespawnDelay`, seen as
  their cell comes in. Actors dead from the start lie as bodies, not as a slab. Containers fill at the first turn of a month,
  then every `iMonthsToRespawn`, by the global `MonthsToRespawn`.
- **Play mode: NPCs wear and carry what their leveled items rolled** (`95_wg_play_spawn.js` `rollFor`, `npc.rs` `roll=`).
  Rolled once for each NPC at your level, then equipped by the game's own pass: the mesh, the fight's numbers and the body
  agree. It was one fixed pick by the NPC's level to look at, and another roll to loot.
- **Play mode: leveled spawns are kept in the session** left and taken up again: where each stood, its health and things, the
  dead, and the lists that gave nothing. Starting from a save drops them. The Log says how many came in and how long it took.
- **Fixed: "Hide ZNAM references" works again in the Preview** (`17_cell.js`): the flag was dropped as a cell was kept.
- **Play mode: Dispose of Corpse** (`95_wg_play_spawn.js` `dispose`): takes everything, then the body goes, but not a persistent
  one. NPCs and creatures with the Respawn flag now do live again; only containers' flag was read, so they were cleared.
- **Play mode: Enable, Disable, taking, dropping and summoning show at once.** They waited for the scene to be built again.
  What a script can turn off is held back until that script has run once, so it no longer flashes. The Preview's switches for
  actors, corpses, drawn weapons and ZNAM no longer decide what Play shows. The Preview and the Editor are as they were.
- **Play mode: your own two bodies** (`95_wg_play_body.js`, `viewcore` `npc.rs`, `06_gl.js` `setArms`; `cs-ghidra/archive/r62_first_person.md`).
  First person has the game's own arms: the first-person skeleton, chest and hands with the sleeves, gloves, armor and shield worn,
  drawn over the world so they never cut into walls. Third person shows the whole character. Both stay loaded, so the
  switch is at once. They draw and put away the weapon, wind up and release each attack's own swing, shoot, cast, block,
  are hit and knocked down, jump, swim, sneak and die, in step with the fight. A lockpick or probe is held. Dying is
  seen from outside. An error turns the bodies off and leaves Play be.
- **Play mode: guild commands work** (`73_wg_scripts.js` `faction`, `factionOf`). `PCJoinFaction`, `PCRaiseRank`, `PCLowerRank`,
  `PCExpell`, `PCClearExpelled`, `SetPCFacRep`, `ModPCFacRep`, `GetPCRank`, `PCExpelled`, `GetPCFacRep` and `SameFaction` run from
  dialogue and scripts, by the game's own rules, on the one record that the stats window, ownership, dialogue and Lua mods
  read. Without a faction's ID the speaker's is meant. Dialogue now knows a player who is in no guild. Tests: `scripts_r43`.
- **Play mode: your character stands in the inventory** (`95_wg_play_menus.js` `figure`, `figureFrame`). The box beside the
  items shows the player's own body with its head, hair and what is worn, and changes when something is put on or taken
  off. Clicking the figure to take things off, and dragging items onto it, are not in yet.
- **Play mode: condition, uses and charge belong to each copy of an item** (`95_wg_play_menus.js` `WgCopies`). They were
  kept by kind, so one worn sword wore out all of them. Every window shows a tile for each different copy with its own
  tooltip and price; the one you click is the one worn, dropped, sold, stored, repaired or used. What was worn down stays so on the
  ground, in a container, with a merchant (who asks the price of that copy) and in the prison's chest, and comes back as it was.
  Who a thing was stolen from stays with the kind, as in the game (`cs-ghidra/archive/r61_stolen_goods.md` 1).
- **Play mode: the keys for weapon and magic are on the screen** (`95_wg_play.js` `keyHint`; `11_events.js`). The start form and
  the view's bottom hint list Ready Weapon, Ready Magic, Use, Activate, Menu, Jump, Sneak, Journal and Rest as they are bound
  now, your own rebound keys included. Tab no longer drops the walk for the Preview's orbit view: it is Play's camera key.
- **Play mode: a Ready key that does nothing says why in the Log** (`95_wg_play_fight.js` `refusal`): what a script turned
  off, an open menu, a swing or cast under way, nothing to cast. The game shows nothing, so the screen does not either; a
  werewolf gets the game's own refusal.
- **Play mode: DisablePlayerMagic and DisablePlayerFighting each stop their own** (`cs-ghidra/archive/r50_play_research.md` 3.1):
  the first was ignored, the second stopped spells too. The readied weapon's box no longer covers the weapon and magic
  slots, and an error in one part of the player's frame goes to the Log once and no longer stops the draw, the swing and
  fatigue coming back.
- **Play mode: merchants, the calendar and smaller fixes** (`95_wg_play_services.js`, `95_wg_play_rest.js`). A restocking
  item stays bought out until the barter window is opened again. Rest, waiting, travel, training and jail turn hours into
  days by one rule, the game's (`WgPlayRest.passHour`), and the barter gold's reset counts by DaysPassed. Without their
  settings, rest's recovery uses the stock values. A script-placed object's lock and disarmed trap show in the tooltip.
  Armor settings no longer carry over to another load order. The Editor's dialogue views keep a response at the top when it
  is also said with no choice made.

- **Play mode and the Preview: auto-calculated NPCs have their numbers** (`ordercore::autocalc`, `viewcore`'s `World`;
  `cs-ghidra/archive/r52_services.md` 11). Attributes, skills, health, magicka and fatigue are worked out from race, sex, class
  and level as the game does, so these NPCs fight, move, carry, resist and equip by them instead of by stand-ins. The
  services windows use the same sums. The spells the game picks for them are not given.

- **Editor: the Construction Set's text tables, import** (File > Import Data). The file is read and what it would change is
  listed first, value by value; Import puts it into the pending changes as one undo step, and no plugin is written. Only
  records that exist are changed, and only the fields that differ. What cannot be used is named with its row: an unknown ID, a
  number out of range, a name too long, a condition or other column of a response (the text and the result are read, as in
  the Construction Set). A file saved by a spreadsheet reads too. An interior is not renamed, and no response is made.
- **Editor: skills and magic effects can be found and edited by the engine** (`key.rs`): they have no ID and were passed over,
  so Play also takes the load order's own skill values now, not only the defaults.
- **Editor: the Construction Set's text tables, export** (Object Window, File > Export Data; `texttables.rs`,
  `50_wg_editor_tables.js`, `cs-ghidra/archive/r59_text_tables.md`). One tab-separated file for a kind of record, 28 in all, dialogue
  and game settings included, laid out as the Construction Set writes it, from the load order with the pending changes. "Only
  new and changed records" is its "New"; Export All Data writes every table into a folder. On the three game masters each
  table reads back with nothing changed.
- **Play mode: the HUD's weapon and magic slots** (`95_wg_play.js` `slots`, `drawSlots`; `cs-ghidra/archive/r50_ui.md` 2,
  `cs-ghidra/archive/r52_misc.md` 11). Beside the bars, two 36 x 36 frames in the game's thin border: the weapon in hand with its icon and a
  condition bar in `color_weapon_fill`, and the readied spell (its first effect's icon) or enchanted item (its icon and a
  charge bar in `color_magic_fill`). A newly picked weapon's or spell's name shows over them for 4 seconds. Condition and
  charge are the inventory's own reads. Bare hands show an empty slot: the hand-to-hand icon's path has not been read.
- **Play mode: the journal** (`95_wg_play_books.js`, `play_journal`, duet plan 07). The Journal key opens it on the book's two
  pages. A script's `Journal` writes the index's entry as the game picks it (the first of that index in the topic's order,
  `cs-ghidra/archive/r14.md` 4), once, with its macros filled and the day it was written; `SetJournalIndex` writes none. The entries
  are kept with the Play session; quests raised before Play kept them (a save's) show their current entry without a date.
  Lua mods see the Journal mode. Its bookmark lists the topics heard in Play's dialogue window by letter, each with who said
  what, and the quests by their name, active or all; one quest's or one topic's pages open from the list.
- **Play mode: load screens** (`95_wg_play_splash.js`, `splash_list` in `cellviewer/commands/video.rs`,
  `cs-ghidra/archive/r50_play_research.md` 2). A new game and a start from a save show a random picture from the install's
  `Splash` folder over the whole window behind the loading bar until the cell is drawn, never the same one twice
  running, the next one after every 5 seconds of loading. Only loose `.tga` files count, as in the game; a door or
  travel keeps the fade and the bar alone. A video plays after it, never under it.
- **Play mode: books and scrolls** (`95_wg_play_books.js`, `viewcore/src/playdata.rs`, duet plan 07). Using a book in the
  inventory, or activating one lying in the world, opens it: two facing pages for a book, one sheet for a scroll, with
  Close, page turning, and Take in the world (a theft when it is owned). The text is the game's simple HTML, read by id
  when the book opens (`play_book_text`) and built from its own tags only, with the BookArt pictures from the install. A
  skill book raises its skill once a session; an enchanted scroll that casts once is readied as magic. The page sizes
  are Wraithguard's own (the game's book layout was not read) and are on the Fidelity card. Lua mods see the Book and
  Scroll modes.
- **OpenMW Lua mods run in Play mode** (`95_wg_play_lua.js`, `viewcore/src/luaplay.lua`, `PLAY_LUA.md`), each on or off
  in the new Lua mods panel (off at first; what a mod needs is turned on with it). Scripts get Play's player: stats,
  skills, level, inventory and equipment, factions, spells and effects, keys and mouse, the menus as OpenMW's UI modes,
  the camera. They can change them, put a window of their own in place of the game's, stop an activation, change a
  skill's gain or a hit, pause or slow the world, set a merchant's gold or god mode, and save and load. What they save
  stays with its character, and the field of view and keys they held are given back on a restart. An NPC's worn armor
  shows in `getEquipment`, and an unlock keeps the lock's level. MWSE mods still have only the few calls the Preview
  answers. With no mod on, Play and the Preview are as they were.
- **The Lua mods check knows Play** (`luacheck.rs`): mods are checked with a player as Play gives them, so what works
  there is no longer counted as a gap.
- **Lua windows: children by name** (`luarun.lua`): `pairs` over a window's content gives its children only, and a child
  moved or added in the middle is found by its name. InventoryExtender stopped at it.

- **Play mode: stolen goods** (`95_wg_play_fight.js`, `95_wg_play_services.js`, `cs-ghidra/archive/r61_stolen_goods.md`). A stolen
  thing marks its kind with whom it is from, a save's marks too; its owner, or a merchant of the owning faction, keeps it
  when it is offered and calls it theft; paying a fine or jail takes every marked thing to the prison's stolen goods
  chest, locked at 50. Emptying another's container is one theft of all of it as the menu closes, not one a click.
- **Play mode: scripted doors' and containers' locks and traps** stand when their script activates them.
- **Fights: Bound armor counts** (`92_wg_combat.js` `wearBound`, `cs-ghidra/archive/r52_misc.md` 2). A Bound piece goes on in place
  of what fills its slot, for the player too, adds its rating as any piece does (a weightless one its own, whatever the
  skill), and what it replaced comes back at its end. A beast-race player is refused the helm and boots.
- **Play mode: enchanted items** (`95_wg_play_fight.js`, `92_wg_combat.js`, `cs-ghidra/archive/r60_enchanted_items.md`). Pick one
  in the magic window or with Ready Magic and Use casts it at the game's charge cost by Enchant, scrolls are used up,
  used items recharge with time and rest, and what is worn with a constant effect takes hold on the player, with the
  race's and birthsign's resistances. Weapons, arrows and thrown weapons cast on strike, NPCs' too.
- **Play mode: the menus look and are laid out as the game's** (`95_wg_play_look.js`, `95_wg_play_menus.js`,
  `cs-ghidra/archive/r58_menus.md`). The frames, title rows, buttons, scroll bars, fill bars, dividers and item tiles are drawn from
  the install's own pictures, and all text in its own font (`Fonts\*.fnt`), made into a font of the page as Play starts.
  Inventory, stats, magic, map, container and message boxes have the game's parts, sizes and colors; items fill their pane
  by columns. An install without a part keeps the plain look.
- **Play mode: the dialogue window as the game's** (`95_wg_play_talk.js`): its frame, disposition bar, panes, colors and
  Goodbye button; it moves, sizes and is remembered as the menu windows are.
- **Play mode: the service windows as the game's** (`95_wg_play_services.js`): persuasion, training, travel, spells and
  repair at its sizes, and barter as two windows of item tiles, the player's and the merchant's, with the five filters;
  what is on the table stands in the other's pane until the offer is taken. The dialogue window steps aside meanwhile.
- **Play mode: rest, wait and level-up as the game's** (`95_wg_play_rest.js`, `95_wg_play_fight.js`). The rest menu has its
  date line and slider, the passing hours their bar. The level-up menu shows the picture the game picks from what you
  trained (`cs-ghidra/archive/r58_menus.md` 5), the level's text from Morrowind.ini, coins to spend and the multipliers.
- **Play mode: character creation as the game's** (`95_wg_play_chargen.js`): the name, race, class, quiz, birthsign and
  stat review menus at its sizes, with the class and birthsign pictures. The custom class's lists now show what each
  holds (all ten skills read as the first).
- **Play mode: the race menu shows the head** (`95_wg_play_chargen.js`): the chosen face and hair in 3D, turned by the slider.
- **Play mode: windows where Morrowind left them**. Until you move one, a window stands where Morrowind.ini's
  `[MenuStates]` has it. They now size by any edge, a click brings one to the front, and a double click on its title puts
  it back.
- **Fights: a swing's length** (`92_wg_combat.js`, `cs-ghidra/archive/r55_weapon_sounds.md`). After the hit a swing plays only the
  follow-through of its own strength, as the game does (light and medium swings ran through the others' too), and one let
  go early comes down from where the game takes it. Found by reading a real install's first-person animation.
- **Fights: elemental shields burn** (`92_wg_combat.js` `shieldBurn`, `cs-ghidra/archive/r60_enchanted_items.md` 5). Whoever
  lands a blow or an arrow on a bearer of Fire, Lightning or Frost Shield is burned by the game's formula, and the shields
  resist their own element.
- **Play mode: a Morrowind save's spells** (`toolscore/src/save_ess.rs`). From a save, the character knows the spells,
  powers and abilities the save's player knew; what is left of its enchanted items' charges is read too.
- **Play mode: the mouse always looks around, as in the game** (`06_gl.js` `freeLook`, `95_wg_play.js` `syncLook`). No
  button is held any more. The right button opens and shuts the menus, which it never did while the pointer was over the
  view (the look took the press). Menus, conversations, videos and message boxes give the pointer back; so do Esc and
  another window, and a click in the view takes it again without a swing.
- **Play mode: barter sells what the merchant owns around it** (`95_wg_play_services.js`, `cs-ghidra/archive/r52_services.md`
  10): the contents of its containers and its loose things in the cell.
- **Play mode: auto-calculated NPCs as the game works them out** (`play_services.rs`, `cs-ghidra/archive/r52_services.md` 11).
  The attributes and skills the services use were checked against the exe and stand; their reputation now comes from
  their faction rank and level, not the record.
- **Land blending: Morrowind or OpenMW** (Preview options, Scene; `06_wg_landblend.js`, `cs-ghidra/archive/r56_land_blend.md`).
  How one land texture meets the next, as Morrowind.exe and the Construction Set draw it (the default) or as OpenMW does.
  Both fade a square only into its north and west neighbors, over 256 units; the game takes one neighbor at most, so some
  corners are hard. Until now it was an even fade across the line, which neither does, and showed seams between cells.
  Saved with the view settings; the Editor and Play follow it, as do the grass tint, the texture highlight and the land
  brush's "As drawn" mask.

- **Fights: struck armor sounds** (`cs-ghidra/archive/r55_weapon_sounds.md`). Every hit on an NPC or the player sounds the
  piece it lands on by that piece's weight class, and a block the shield's own class, NPCs' too; the sound names are
  traced to the game's loader.
- **Play mode: travel's hours restore everyone** (`95_wg_play_services.js`, `cs-ghidra/archive/r52_services.md` 6), not the
  player alone.
- **Play mode: barter prices worn picks, probes and repair tools by their uses left** (`95_wg_play_services.js`,
  `cs-ghidra/archive/r52_services.md` 10).
- **Play mode: a repair sets the item script's `OnPCRepair`** (`95_wg_play_services.js`), by an NPC or a tool; such a
  script runs from then on.
- **Play mode: travel takes the followers** (`95_wg_play_services.js`, `cs-ghidra/archive/r52_services.md` 6). Those counted in
  the fare stand at the destination with their state; one whose script sets `stayoutside` waits outside an interior.
- **Play mode: swing, draw and cast timing and weapon sounds** (`cs-ghidra/archive/r55_weapon_sounds.md`). The player's
  draws, swings and casts follow the first-person animation's text keys and play its sounds; swishes, draw and
  put-away, hit, block and miss sounds, for NPCs' fights too.
- **Play mode: repair** (`95_wg_play_services.js`, `cs-ghidra/archive/r52_services.md` 8). An NPC repairs worn weapons and armor
  at the game's price; a repair tool used from the inventory rolls Armorer (over the fatigue term, as the game does),
  restores by the roll, spends a use and breaks on its last.

- **Play mode: Athletics, Sneak and falls train** (`cs-ghidra/archive/r54_play_skills.md`). Athletics by the second while
  running or swimming, Sneak for each window that passes unnoticed near someone, Acrobatics on a long fall's landing.
- **Play mode: buying spells** (`95_wg_play_services.js`, `cs-ghidra/archive/r52_services.md` 7). Every spell of the NPC's that
  the player does not know, at the game's price; bought ones go into the magic window.

- **Play mode: skill uses, level-up and powers as the game does them** (`cs-ghidra/archive/r54_play_skills.md`). Armor and
  Unarmored are practiced on every hit taken; a level-up keeps the share of magicka and fatigue left; a power comes back
  after 24 game hours; a lockpick or probe does nothing on an open or untrapped lock.
- **Play mode: travel** (`95_wg_play_services.js`, `cs-ghidra/archive/r52_services.md` 6). The NPC's destinations with the
  game's fares (the guild guide's flat one indoors, by distance outdoors, times the followers past one), the hours
  passing with rest's recovery, and the player moved there.

- **Play mode: training** (`95_wg_play_services.js`, `cs-ghidra/archive/r52_services.md` 5, `cs-ghidra/archive/r52_rest_level.md` 0). The
  trainer's three highest skills, the game's price and refusals, one point for the gold with the level counters taking
  the class settings swapped as the game does, the talk closing, and two hours passing (clock, date and fatigue).

- **Play mode: Menu Mode's windows** move by their titles and size by their corners, stay on the screen and are
  remembered.

- **Play mode: leveled lists in containers** are rolled at a container's (or body's) first opening, by the list's chance
  of nothing, its level rule and "calculate for each", and stay as rolled. The Activate key's block under
  `DisablePlayerControls` is now read in the exe (`checkPlayerActivationTarget` 0x41ca50; the tooltip stays).

- **Play mode: rest and wait** (new `95_wg_play_rest.js`; `cs-ghidra/archive/r52_rest_level.md` 2, 3). The Rest key and a
  script's `ShowRestMenu` open the menu by the game's checks (in the air or in water, enemies nearby, cells that forbid
  sleeping, another's bed, `EnableRest` during character creation); hours or "until healed", health and magicka asleep and
  fatigue by encumbrance for everyone loaded, magic running on, one creature of the region's sleep list interrupting,
  `GetPCSleep` and `WakeUpPC`, and the level-up menu after a sleep run to its end (it no longer opens straight from the
  Rest key). `play_data` also answers the leveled lists, the regions' sleep lists and the cells that forbid sleeping.

- **Play mode: the magic window's cast chance** is now the fight's own (`92_wg_combat.js` `castChance`), so the shown
  percentage is the one a cast rolls against, Silence included; the menu's second copy of the formula is gone.

- **Play mode: barter** (`95_wg_play_services.js`, `cs-ghidra/archive/r52_services.md` 1, 2, 10). The merchant's stock and your
  things, the game's price formula (a stack priced as one), the offer box with the game's haggling roll and Mercantile
  use, the disposition change for an accepted or refused offer, both gold checks, the merchant's barter gold and its
  return after `fBarterGoldResetDelay` hours, restocking items, leveled lists in the stock, and only the items the
  merchant's service flags trade (read in the game: enchanted items by the magic items flag, never keys or gold).

- **Play mode: skills and levels** (`95_wg_play_fight.js`). Hits, blocks, hits on armor, casts, locks, probes, jumps and
  persuasion now raise skills (the new `WgPlay.skillUse`) by the game's requirement and level counters; when a level is
  due, the Rest key (there is no resting yet) or a script's `EnableLevelupMenu` opens a menu to pick three attributes.

- **Play mode: plugin locks in the cell data, door sounds and tooltips, the game's message timing** (`95_wg_play.js`, `viewcore`,
  `gardenfell-tes3`, `commands.rs`; `cs-ghidra/archive/r52_misc.md` 9, 11). The cell data carries each reference's lock level,
  key and trap (FLTV, KNAM, TNAM), so plugin locks hold in Play, for `GetLocked` and for the Lock and Open spells; an
  unlock keeps the level. A load door plays its record's open sound. The door tooltip shows its name, destination, lock level and trap; activating ends
  Invisibility. Messages last their length x fMessageTimePerChar seconds, three at once, and the cell's name shows for
  4 seconds when it changes. Swinging doors are not in yet.
- **Play mode: the third-person camera's pivot** is the player's race height x 124 above the feet, as the game's is
  (`cs-ghidra/archive/r58_open.md` 8), sneaking or not; it was the Preview's eye height.
- **Play mode: your rebound keys** (`viewcore/src/winkeys.rs`, `95_wg_play.js`). On Windows, Play reads the keys as
  Morrowind saved them in the registry (`cs-ghidra/archive/r50_ui.md` 5), including the per-user VirtualStore copy Windows keeps
  for the game; nothing is written. Elsewhere, and with no saved keys, the game's defaults.
- **Play mode: swinging doors** (`95_wg_play.js`). Activate turns a door a quarter turn in a second and plays its open
  or close sound, turning back when used while it moves, as the game does (`updateDoorMovement`, `Reference::activate`;
  `cs-ghidra/archive/r52_misc.md` 14). Locks, keys and traps count for them too. It does not stop for whoever stands in its way.
- **Play mode: locks and the player's crimes** (`95_wg_play_fight.js`). Doors and containers take the lock, key and trap
  the plugins give them: the key unlocks, a locked one stays shut, a trap goes off on the player. A lockpick or probe is
  equipped as a weapon and used with Use (Security, its quality and fatigue decide); picking another's lock or using
  another's bed is trespass. A faction's things are theft below the needed rank, and a theft is counted as one item's
  value.
- **Play mode: casting** (`95_wg_play_fight.js`, `92_wg_combat.js` `castRoll`, `scene_scripts`). Ready Magic puts a
  spell to hand (chosen in the magic window, a list on the HUD or the quick keys) and Use casts it by the NPCs' cost,
  fatigue, cast chance and effects: on the player, on the one in reach under the view, or as a bolt where the view
  looks. A power costs nothing and comes back the next day. The player's spells are the start form's ids and what
  `AddSpell` gives.
- **Play mode: the player fights** (new `95_wg_play_fight.js`, `92_wg_combat.js`). Ready Weapon draws and sheathes; Use
  held winds a swing or a bow and its release strikes, the attack's direction taken from the movement held. The
  player hits, blocks, is hit and pays fatigue by the very rules the NPCs fight by, with the critical strike on one who
  has not noticed the player, arrows that skip that one's evasion, and a difficulty slider on the start form
  (`fDifficultyMult`; blows by or at the player only). The nearest actor under the view within reach is the target; a
  blow is an assault and a kill a murder, as before. Death shows a panel: reload from the start, or load a save. The
  start form also takes item ids to have equipped, until there is an inventory. Play now runs the Preview's scripts and
  AI while it is up (they pause on leaving).
- **Play mode: persuasion** (`95_wg_play_services.js`, `editcore` `play_services.rs`, the `editPlayServices` link;
  `cs-ghidra/archive/r52_services.md`). The dialogue window's Persuasion button opens Admire, Intimidate, Taunt and the three
  bribes: the game's three ratings and target, its rand 0..99 roll, the temporary and permanent disposition changes
  (Goodbye keeps only the permanent part), Fight and Flee for Intimidate and Taunt, the skill uses (a paying bribe gives
  Mercantile Speechcraft's failure value, as the game does), the gold, and the Persuasion topic's reply with its result
  script. An auto-calculated NPC's attributes and skills are worked out from its race, class and level.

- **Play mode: a new game and character creation** (`95_wg_play_chargen.js`). New game on the start card puts the
  player on the prison ship, sets `CharGenState` and starts the load order's `Main` script, whose scripts run the rest:
  name, race, sex, head and hair, class (the list, the ten questions from your `Morrowind.ini`, or a custom class),
  birthsign and the stat review. Attributes, skills, health, magicka, fatigue and the starting spells are worked out as
  the game does. The scripts' `Position` and `PositionCell` now move the player, `GetRace` answers for the player,
  and `DisablePlayerControls` and the other chargen switches hold. A menu record with id 0 (the first skill or effect)
  is no longer read as missing.
- **Play mode: the map, MessageBox and containers** (`95_wg_play_menus.js`). Menu Mode shows a local and a world map
  with the player's arrow and the doors. A script's `MessageBox` with buttons is the game's box over a held world;
  without buttons it shows for its length x `fMessageTimePerChar`, three at once. Activate opens a container or a dead
  body (take, put, Take All) and picks up an item; owned things count as theft. A script that asks `OnActivate` decides
  what activating its object does, and its `Activate` then does the default; `OnPCAdd` answers after a pickup.
- **Play mode: the stats and magic menus** (`95_wg_play_menus.js`). Menu Mode also shows the stats (health, magicka,
  fatigue, level, race, class, birthsign, attributes, major, minor and misc skills, factions, reputation, bounty) and
  the magic window: powers, spells with cost and chance to cast, used enchantments and abilities, with the effects'
  icons and lines. A click readies a spell or an enchanted item.
- **Play mode: Menu Mode and the inventory** (`95_wg_play_menus.js`, `viewcore` `playdata.rs`, the `play_data`
  command). Right mouse (the game's Menu Mode button) opens the inventory and holds the world. It has the game's
  filters (All, Weapon, Apparel, Magic, Misc), equips by the game's slots (a two-handed weapon and a shield never
  together, shoes and boots share the feet, gloves and bracers the hands, two rings, no footwear for a beast race),
  drops with Ctrl+click, and shows tooltips, armor rating and encumbrance. The weight carried against 5 x Strength
  (`fEncumbranceStrMult`) slows the walking body and stops it when over. The frame, icons and title font are read
  from your install at run time.
- **Play mode: the HUD's art from your install** (`95_wg_play.js`, `cs-ghidra/archive/r50_ui.md` 2, 3). The crosshair is the
  texture of the game's crosshair mesh, the compass is the game's arrow in a 65 x 65 frame at the bottom right, turning
  with the player, and sneaking unnoticed shows the Sneak icon; both frames use the game's thin border. All read at run
  time from the data folders and archives. Play's sneak roll now uses the Play character's Sneak, Agility, Luck and
  fatigue rather than the Scripts panel's stand-in.
- **Play mode: the dialogue window** (`95_wg_play_talk.js`, `editcore` `dialogue_game.rs`, `cs-ghidra/archive/r52_dialogue.md`).
  Activate (Space) on a person or creature opens the game's dialogue window; so do `ForceGreeting` and a guard that
  reaches the player to arrest. The world holds still while it is up (scripts see `MenuMode`). The greeting and each
  topic are the game's own pick with every condition answered from Play (the bounty, the player's stats and gold, the
  speaker's health, Hello, Fight and the rest), and the disposition bar shows the game's sum. The topic list holds what
  the player has learned (links shown in the text, `AddTopic`), sorted as the game sorts it; a switch shows every topic
  the speaker answers. A response's result script runs at once after its text, with the speaker's own locals:
  `Choice` puts its lines up in the answer color, `Goodbye` leaves only Goodbye, `ModDisposition` moves the byte while
  holding the disposition within 0 to 100, and a raised quest index shows "Your journal has been updated". The services
  are listed (Persuasion first) but open in later phases; words on screen are your install's own.
- **Play mode: the arrest from the game's data, and jail** (`95_wg_play_talk.js`, `73_wg_scripts.js`). The guard greets
  with its ordinary greeting and its `Choice` lines; `GoToJail` clears the bounty and, once the window closes, sends the
  player through the nearest prison marker of the loaded cells, passes bounty / `iDaysinPrisonMod` days (at least one),
  gives the other actors their health, magicka and fatigue back, and changes one skill a day (Security or Sneak up,
  any other down), with the game's message. Resisting needs nothing: the guard attacks once the window closes.
- **Play mode: voice lines picked as the game picks them** (`95_wg_play_talk.js`, `77_wg_ai.js`, `editDialoguePlay`'s
  new `voice`). Hello, Attack, Hit (with `iVoiceHitOdds`, always on a death), Flee (once) and Idle (`fVoiceIdleOdds`,
  within 3000 units and in sight) go through the engine with the disposition tested; one that cannot speak (knocked
  down or out, fatigue below 0, already speaking) says nothing; a line's result script runs; subtitles follow
  Morrowind.ini. Each swing's Attack line takes `iVoiceAttackOdds`. The lip sync level is worked out per MP3 frame; the
  head does not move its mouth yet.

- **Calm, Frenzy, Demoralize, Rally and Turn Undead in the Preview's fights** (`93_wg_magic.js` `MIND`, `mindTakes`;
  `cs-ghidra/archive/r52_magic.md`). Fight or Flee goes down or up by the magnitude after Resist Magicka and comes back at
  expiry; a Humanoid effect ends at once on a creature and a Creature effect on anything else; a Calm stops its actor's
  fight every frame it runs; Turn Undead takes Undead creatures only (the scene tables now send a creature's type,
  `actor_fight`'s 19th column, `viewcore` `FightDef::kind`). Tests: `magic.test.js`.
- **Invisibility ends on the actor's own actions** (`93_wg_magic.js` `cancelInvis`, `frame`; `92_wg_combat.js` `drink`;
  `73_wg_scripts.js`; `cs-ghidra/archive/r52_followups.md` 4). A swing past its release, a cast, a potion, an AiActivate
  activation and the player's Ctrl+click activation end every Invisibility, a worn enchantment's too; Chameleon stays.
  Tests: `magic.test.js`.
- **Lock and Open from a script's Cast at an object** (`93_wg_magic.js` `lockOpen`, `castAtObject`;
  `cs-ghidra/archive/r52_followups.md` 3). Lock locks at the magnitude and never lowers a level; Open unlocks a lock of at most
  the magnitude, needs a lock to be there and leaves a trap alone. Only the levels scripts set: the Preview has no
  record lock levels, traps or owners yet. Tests: `magic.test.js`.
- **A jump costs fatigue in Play** (`71_wg_walk.js` `jumpFatigue`, `jumped`; `95_wg_play.js`; `cs-ghidra/archive/r52_magic.md`).
  fFatigueJumpBase + fFatigueJumpMult x the load comes off the fatigue bar, and the body's jump height follows the bar.
  Outside Play the Fatigue slider has no maximum, so nothing is taken. Tests: `magic.test.js`, `play.test.js`.
- **Script Edit: RaiseRank and LowerRank are not saved by the unpatched game** (`editcore` `mwscript/check.rs`;
  `cs-ghidra/archive/r52_followups.md` 5). An info on the line: the rank changes on the NPC's base record, so it reaches every
  copy of that NPC and is lost when a save is loaded; the Code Patch changes the function (fix 173).
- **Script Edit: a cell's name that no cell has** (`editcore` `mwscript/check.rs` `cs_cell_name`, `scripts.rs`;
  `cs-ghidra/archive/r15.md` 1c). A warning on `PositionCell` when no cell in the load order or the patch has that name: the game
  looks for a cell of exactly that name and ignores the line when there is none, and says so when it is a region's name.
  `PlaceItemCell`, `AIEscortCell` and `AIFollowCell` warn the same way, as the Construction Set refuses them. Dialogue
  results too. Nothing is said without a load order; the compiled bytes are unchanged.

- **Play mode: the game's videos play** (`96_wg_video.js`, `cs-ghidra/archive/r50_play_research.md` 1). A video fills the whole
  window at its own rate with its own sound, and the world stands while it plays: scripts, AI, walking, the clock and the
  game's sound (paused, then given back). Esc skips only when the caller allows it, and a video asked for while one
  plays follows it. Play opens with the company and Morrowind logos (once a run, the title track under the second), and
  Start plays the intro after the cell loads when Morrowind.ini's `[PreLoad]` names a first cell, as a new game does
  (starting from a save plays none, as loading one does not).
  Scripts' `PlayBink "file" 0/1` plays the file and the script goes on from the next statement when it ends. The start
  form lists the install's videos with a Play button each, and has a switch for the logos and the intro.
- **Play mode: the program's side of the game's videos** (`cellviewer/commands/video.rs`, `wg-bink`; the page's player
  is the entry above). Commands list the install's `Video/*.bik` through the data folders, read
  from Morrowind.ini the logo and intro names and whether `[PreLoad]` has a first cell (without one the game plays no
  intro), and hand over a video's frames (RGBA) and first sound track a few at a time. The decoder is built optimized
  in development builds too.
- **Play mode: start from a Morrowind save** (`toolscore` `save_ess.rs`, `95_wg_play.js`, `73_wg_scripts.js`). The start
  form's **From a save…** takes an `.ess` as well as an OpenMW save, picked once: the player stands where the save left
  them (an interior by its name, an exterior in the grid cell under the saved position, the saved facing), with the
  save's stats (skills, attributes, fatigue), what the player carries and what the player has equipped. An equipped
  weapon the scene knows goes in hand and equipped arrows or bolts in the quiver. The Scripts panel's From a save and
  the walking body's take an `.ess` too, and now get its inventory. Read with the tes3 fork's `esp::save` (the player's
  `REFR`, `NPCC`, `GAME` and `CELL` records); the cells and references a save changed are not read yet.

- **MCP: the standalone server's `verify_edits` opens sounds and reads archive dates** (`program` in its answer, the
  same shape as on the program's own server). It asks the functions the program's Verify uses, now in `viewcore`
  (`soundlist::sound_problem`, `vfs::older_loose_notes`), and the "not available here" note is gone.
- **MCP: the Setup page's grass plugins can be set** (`change_program_settings`, `setup_groundcover`: names, one a
  line). Each line is refused if it is a path or holds a comma; the Setup page's own Save writes them.
- **Play mode: the dialogue engine's game mode** (`editcore` `dialogue_game.rs`, `dialogue_graph.rs`,
  `cs-ghidra/archive/r52_dialogue.md`; the first piece of Play's dialogue window, which is not there yet). `editDialoguePlay`,
  which the Editor's In game tab calls, takes `state.game` and then answers as the running game does: every condition
  has a value (what is not given is 0), a creature says only what names it, an unanswered choice shows nothing, the
  speaker's disposition is the game's sum, and the globals for a guard's fine (`PCHasCrimeGold`, `CrimeGoldTurnIn`
  and the rest) are set from the bounty and the gold carried. The In game tab itself behaves as before.

- **Play mode: teleport doors** (`95_wg_play.js`). Aiming at a door within the game's reach (`iMaxActivateDist`) shows
  where it leads; Activate (Space) fades out, shows the loading bar, stands the player at the door's marker in the other
  cell and fades back in, with no splash picture, as the game does. A door a script has locked stays shut. Locks set by
  plugins are not checked yet.
- **Play mode, first slice (experimental, off by default)** (`95_wg_play.js`, `PLAY_PLAN.md` P1). Setup's "Play mode"
  switch adds a Play tab beside Editor. A start form stands a character (cell, spot, attributes or a save, first or third
  person) in the Preview with the game's default keys (W A S D, E to jump, Left Ctrl to sneak, walk unless Shift is held,
  Caps Lock for always run, Tab for the camera), the game's 32 unit step and 46 degree slope limit, and health, magicka
  and fatigue bars in the game's 65 x 12 size and your Morrowind.ini's colors. Globals and the journal are kept between
  visits. The walking view outside Play now climbs a 32 unit step (it was 34).

- **Ghidra: names for what was still unnamed** (`cs-ghidra/archive/r57_names.md`, `r57_names.tsv`). 710 functions and 291 globals
  in the game program and 1,190 functions and 754 globals in the Construction Set's, among them MWSE's data labels, with
  ten of those corrected by the bytes; the suspected mislabels are listed, not renamed.
- **Ghidra notes by subject** (`cs-ghidra/README.md`). The round-by-round research (q1 to q7, r1 to r67) is consolidated
  into 18 topic files (records and files, the world, the script compiler and interpreter, dialogue, AI, combat, crime,
  magic, the player, items and services, animation, sky, menus, sound, the CS's tools, the Code Patch, the Ghidra
  project), each laid out like a spec with every later correction applied. Each fact carries its addresses, a status
  (settled, corrected or open) and the round it came from. `names.tsv` gains a `topic` column naming the topic files
  that cover each address, `BY_MODULE.md` lists each code file with the topic sections it relies on, and `OPEN.md`
  gathers the 467 questions still open. The round notes are kept unchanged in `cs-ghidra/archive/`, and every citation
  in the code and docs now points there.

### Removed

- **The "Land textures from earlier plugins" switch** (Preview > Scene; Gardenfell patch 0042). It brought back a wrong
  reading of the game: land painted with an index its own plugin has no land texture record for is always the default
  texture there (`cs-ghidra/archive/r45_ltex.md`). The load report still names the plugins that do it. The page's own unused copy
  of the old rule (`_ltexForVtex`) is gone too.

### Fixed

- **Play mode: a cell's scripts run when its scripts were read late** (`73_wg_scripts.js` `gather`). Play builds a cell
  after 6 seconds without waiting longer for its scripts read ahead (`18_cellpreview.js` `scriptsAhead`). When that read
  came in later, the cell's own read had already skipped those objects as asked and bound none of them, so no script of
  that cell ever ran. In a new game on a big load order that was the Census Office: Socucius Ergalla answered with plain
  dialogue instead of opening the class menu, and the stats sheet already lay on the table. The cell's own read now waits
  for one still out (30 seconds at most), and one that lands later binds the cell itself. Test: `play_scripts_late` (in a
  bare vm).
- **Play mode: swinging doors turn again** (`95_wg_play.js` `useDoor`, `73_wg_scripts.js` `place`). Since the doors
  commit (9f1ea79), a swinging door played its open and close sounds but never turned, so you couldn't leave the Census
  Office in a new game. The door's handle carried a stand-in record holding only its lock, and `place` took that for the
  reference to move: with no key the door was never asked to be drawn live, and a door already drawn live would have
  gone to 0,0,0. The handle is the door's key and id again, and `place` skips a lock-only stand-in and moves the scene's
  own reference, as `posOf` and `rotOf` already do. Test: `play_door_draw` (the real `place`, in a bare vm).

- **Play mode: dialogue reads your standing in each faction** (`95_wg_play_talk.js` `stateFor`; `editcore` `dialogue_game.rs`
  `faction_values`, `disposition`; `cs-ghidra/dialogue_and_journal.md`). Expulsion and faction reputation only reached
  MWScript's `PCExpelled` and `GetPCFacRep`; the engine answered 0 to their conditions. Now PC Expelled is your expulsion from
  the speaker's faction, Reaction Low and High the speaker's faction's lowest and highest reaction toward one you joined and
  were not expelled from, and Rank Requirement what you meet of its next rank (the favored attributes, one favored skill at
  the first value and three at the second, your reputation there). An expelled member counts as an outsider in disposition.
  Each game you start, new or from a save, begins with no topics known; another game's list stayed before. Tests:
  `dialogue_game` `the_faction_conditions_read_reputation_and_expulsion`,
  `an_expelled_member_counts_as_an_outsider_in_disposition`; `play_talk` (the factions sent, the list emptied).
- **Play mode: a save's factions reach your character** (`95_wg_play.js` `fromSave`; `toolscore/src/save_ess.rs` `factions`).
  "From a save…" left the factions out of what the start carries, so a member started in none. A Morrowind save now gives
  the factions joined and their ranks from the player record (`PCDT` `FNAM`: rank, the joined bit; not yet checked on a real
  save). Tests: `play` (the start card's path), `save_ess` `a_morrowind_save_gives_the_factions_joined_with_their_ranks`.
- **Play's docs say what Play does now** (`PLAY_PLAN.md` rewritten as where each part stands; `PLAY_LUA.md`; the Fidelity
  card). The plan's phases are all built; the Lua page had the wrong file name, stale rows and the MWSE event count.
- **Play mode: no menus over a load screen, and solid window backs** (`95_wg_play.js` `loadingScreen`, `shutMenus`;
  `95_wg_play_menus.js` `show`; `95_wg_play_books.js` `journalKey`; `95_wg_play_rest.js` `key`). The menu key during a door's,
  travel's or a start's load opened the inventory, stats, magic and map over the black screen. Menu Mode, the journal and rest
  now wait until the player stands in the world, as the game's do, and a load that begins closes them. The windows were 92%
  opaque, so the lists behind them and the app's own panel showed through; their back is the game's `color_background`,
  solid. Tests: `play_menus_loading.test.js`.
- **Play mode: Mark, Recall, Divine and Almsivi Intervention** (`95_wg_play.js` `teleport`; `93_wg_magic.js`; the new command
  `nearest_marker`, viewcore's `usage.rs`; `cs-ghidra/archive/r67_teleports.md`). They work from spells, scrolls and potions as in the
  game: the marker is searched for square by square round you, and from a room through its doors first, whichever plugin placed
  it; you go alone; with no mark or no marker nothing happens. `DisableTeleporting` refuses them with the game's message. A
  mark is kept with the session. Jail now finds its prison the same way, also outside the loaded cells. Not yet: the flash on
  arrival (`VFX_Summon_end`), and the mark of a Morrowind save. Tests: `play_arrival`, `usage.rs`.
- **Play mode: the view inside your own head after a door** (`95_wg_play.js` `camStep`; `95_wg_play_body.js` `inHead`). The third
  person's camera takes its distance at once when you arrive, against the new cell; with a wall right behind you the game
  pulls it to 15 units, and then your body is not drawn (ours: the game's own rule there is not read). Test: `play_arrival`.
- **Play mode: the dock guard on the sea floor** (`73_wg_scripts.js` `settleActor`, `floorAt`; `18_cellpreview.js`). While objects
  are still coming in, someone whose only floor is the land far below waits at the placed height instead of dropping to it
  (with the arrival's own fix, which stops them stepping by the old cell's collision). Test: `play_settle`.
- **Play mode: followers come through doors** (`95_wg_play.js` `goThrough`; `95_wg_play_services.js` `moveFollowers`, `besidePlayer`).
  Whoever follows you within 512 units plus 128 for each of the party comes along, as travel had it, with its health, things,
  package and script's variables; it is gone from the old cell and stands beside you. A script's `stayoutside` keeps it out of
  a room. A spell, jail or a script's Position takes you alone, as in the game (`cs-ghidra/archive/r52_services.md` 6). A follower on
  your own spot no longer holds you, and nobody walks or fights on in a cell you have left. Tests: `play_services`, `play_arrival`.
- **Play mode: stuck outside a cave, under water beside the prison ship** (`71_wg_walk.js` `near`, `worldOf`; `95_wg_play.js`
  `standing`). The body was put down while the collision of the cell just left still stood, so it found no floor but the land:
  inside the rocks at Addamasartus (the land is 156 units under the door's marker), on the sea bed below the ship (1,083 units).
  There it could only turn and jump. Now the collision round the arrival is waited for before the screen clears, the old cell's no longer counts,
  the body stands still meanwhile, and people keep their height until the floor under them is in. Tests: `play_arrival`.
- **Play mode and the Preview: spellcasters cast** (`ordercore::effects`, `npc.rs` `collect_mgef`). Whether an effect is harmful is
  in the game's program, not in its record, and the record alone was read: no spell was ever an attack, so a mage drew his
  dagger, and one struck by a spell did not count it as an attack. The game's own table is used now.
- **Play mode and the Preview: auto-calculated NPCs have the spells the game picks for them** (`ordercore::autocalc::spells`,
  `cs-ghidra/archive/r52_services.md` 11), in fights, for `GetSpell` and at spell sellers. An NPC can use its race's powers too,
  and `AddSpell` and `RemoveSpell` change what it casts.
- **Play mode: enemies attack on sight** (`77_wg_ai.js` `fightNear`). The Preview's "Fight on sight" switch, off by default,
  held in Play too, so bandits stood idle until they were struck. In Play the game's Fight score always counts.
- **Play mode: the dead stay down** (`92_wg_combat.js` `keep`, `18_cellpreview.js` `previewLieBox`, `06_gl.js` `_hitParts`). When
  the scene was built again, by a door for one, a body stood up in its idle pose; it lies where it fell now, one knocked
  out stays down and a fighter keeps its weapon in hand. The crosshair finds an actor where its body is, lying or moving.
- **Play mode: eighteen fight settings came from the program's fallbacks, not the load order** (`commands.rs` `AI_GMSTS`): what
  a cast costs in fatigue, how fast an enchanted item recharges, how fast arrows and bolts fly, how weapons wear and how
  an enemy chooses its attack.
- **Play mode: running costs fatigue** (`92_wg_combat.js` `runCost`), by the load, for the player and for anyone else who
  runs. Swimming has no cost of its own: the unpatched game's test for it never passes (`cs-ghidra/archive/r39_down.md`).
- **Play mode: moving back and to the side at three quarters**, and a diagonal as the sum of the two, as in the game
  (`06_gl.js` `_walkStep`). Always Run starts as `Morrowind.ini` has it and is kept when Play is left and entered again.
- **Play mode: a new weapon's or spell's name shows for four seconds** (`95_wg_play_fight.js` `nameNow`), not all the time.
- **Lua mods: a change to health, magicka or fatigue is a change** (`74_wg_lua.js` `dyn`, `luarun.lua`). A script that set one
  every frame put an older value back, which undid the fatigue coming back and could undo a blow.
- **The fatigue term's fallback is the game's own, 1 and 1, everywhere.**
- **Play mode: menus that opened and shut at once, or not at all** (`95_wg_play_menus.js` `tooSoon`, `95_wg_play_chargen.js`
  `open`, `resume`, `95_wg_play_lua.js` `setModes`, `95_wg_play.js` `enter`). A second right click made before the windows
  were on the screen shut them as they appeared; it is not counted now. A Lua mod's list of modes, worked out before a
  window opened, no longer shuts that window. A character creation menu asked for while the records were still being read
  held the world with nothing on the screen (over 8 seconds in Static's recording): the records are read when Play
  opens, the name menu waits for none, and the others say "Loading...". The Preview's own "hold right button to look"
  line is gone from Play, where the right button opens the menus.

- **Preview and Play: the potion gap under Code Patch fix 24** (`92_wg_combat.js`; `cs-ghidra/archive/r58_open.md` 1). The two
  times are rounded to the second before they are compared, as the patch does.
- **Preview and Play: meshes in REPLACE mode and UV sets past the end** (Gardenfell patch 0045;
  `cs-ghidra/archive/r58_open.md` 28). A shape whose base map replaces was lit like any other; it now shows its texture alone. A
  map naming a UV set the shape lacks took the first set; it takes the last, as the game does.
- **Play mode: two tooltips at once in the inventory** (`95_wg_play_menus.js` `tile`, `icon`, `tip`). Beside the game's tooltip
  the browser showed its own with the item's name, over the tiles. Icons carry the game's tooltip alone, and the innermost
  one shows. Dragging in a window no longer marks its text or drags a picture of an icon.

- **The game's videos play evenly** (`96_wg_video.js` `_clock`, `_pump`, `commands/video.rs` `Ahead`). The picture was
  timed by the sound card's clock, which goes forward in blocks, so one frame stood for one refresh of the screen and the
  next for three; it now runs on the page's clock, held to the sound's. In a trial with a clock that steps 20 ms, frames
  stood 1, 2 and 3 refreshes a third of the time each, and now 2 refreshes for 447 of 449. The program decodes ahead on a
  thread of its own, half a second is in before the first frame, and when the sound does run dry the picture waits with
  it. What a cell load left for after waits for the video too. The Log says how each one went: frames dropped, the
  slowest batch, the page's longest stop. Tests: `video.rs`.
- **Play mode: swimming is heard** (`91_wg_animsound.js`, `71_wg_walk.js`, `world.rs` `creature_sound_gens`;
  `cs-ghidra/archive/r58_open.md` 27). NPCs' and the player's swim strokes were silent. They play the default SwimLeft and
  SwimRight sounds, and a creature without a sound of some type now takes the default one. Tests: `anim_sound`,
  `world.rs`.
- **Play mode: Touch spells and the reach of a blow** (`95_wg_play_fight.js` `aimed`, `landCast`;
  `cs-ghidra/archive/r58_open.md` 24). Blows and Touch now find anyone in the front half, as the game does, not only within 60
  degrees; Touch also stops at `iMaxActivateDist`, and no longer works a lock behind the actor it hits. Tests:
  `play_fight`.
- **First person: the frame rate** (`71_wg_walk.js` `rayIn`, `watch`, `build`; `06_gl.js` `pickRay`). Every step of the
  body asks several rays of the collision world, and every walking actor three a frame; each tried every triangle in nine
  to eighty-one squares of the ground. A ray now goes only through the squares on its way and stops at its hit: 0.45 ms
  to 0.01 ms for a step's ray, 1.1 ms to 0.1 ms for a long one, on a quarter of a million triangles, with the same
  answers. What is under the crosshair, asked ten times a second in Play, was 2.4 ms and is 0.2 ms with 14,000 objects.
  The body and the actors share one collision world, where two were built from the same triangles, and it is built a few
  milliseconds at a time as you walk. Tests: `walk_rays.test.js`.
- **Play mode: the crosshair's tooltip said ids** (`playdata.rs` `named`, `95_wg_play_menus.js` `nameOf`, `tipFor`). An actor not
  yet spoken to showed "chargen dock guard", a barrel "chargen barrel fatigue". `play_data` sends the names of the NPCs,
  creatures, containers and activators (`names`) and the tooltip, the container's window and the talk use them; an
  activator with a name shows it too, a thing without one shows none. A locked container says its lock level and a
  trapped one that it is, as a door does.

- **Play mode: a dialogue choice that did nothing when clicked** (`95_wg_play_talk.js` `said`, `free`, `choose`). Clicks were
  refused until the topic list had been made again, seconds on a big load order. The choices now answer at once and go away when
  clicked, a topic clicked while an answer is out is asked after it, and two choices with one number (Goodbye is always 1) are
  told apart. The window opens with the speaker's name, not the ID. A failing result script's line is quoted in the Log.
- **Play mode: talking to someone answers sooner** (`editcore` `play_find`, `Quick`; `links.rs` `play_warm`). Every greeting, topic and
  choice looked up some 70 settings and records again, each a question about every plugin. They are kept while the load order
  and the patch stay the same, and a response for another speaker is passed over at once. The responses picked are the same.
  An answer of half a second or more says in the Log where its time went.
- **Play mode: names and other words in books, papers, dialogue and message boxes** (`95_wg_play_talk.js` `fill`, `macro`). The
  release papers said %PCName: a book's text was never filled in. All 33 words the game knows are, by its own rules: ranks, the
  key of an action, a global variable's value, and ^ in place of %. In a book and a message box they speak of the player.
- **Play mode: books, scrolls and the journal look as in the game** (`95_wg_play_books.js`; `cs-ghidra/archive/r66_books.md`). The buttons were
  blank lines: the menus' button frame lay over their pictures. The pages now stand on the install's own book and scroll
  pictures at the game's sizes, enlarged with the view, and the wheel turns them. The journal has its Options button and
  bookmark, and Close leads back from a topic or quest. As in the game, words after a book's last line break are not shown.
- **Play mode: merchants' restocking goods** (`95_wg_play_services.js` `unstock`; `cs-ghidra/archive/r52_services.md` 2). Such a stack never runs
  down, and what is sold onto it makes it larger for good. A creature takes an offer less than one percent off its price.
- **Scripts: an object named by a script stays known when its cell is left** (`73_wg_scripts.js` `target`): `GetPos` answered 0.
- **Scripts: StopSound in a global script** (`73_wg_scripts.js`; `cs-ghidra/archive/r58_open.md` 25). It did nothing, so a
  script's own `PlaySound` played on. It now stops that sound. Tests: `scripts_r22`.
- **Script Edit: Random under 256 in a condition** (`mwscript/check.rs`; `cs-ghidra/archive/r58_open.md` 30). A warning when
  something follows it in an `if` or `while`: the game drops it, the comparison included.
- **Play mode: the Travel, Barter and other service windows open at once** (`editcore` `Session::find_last`, `places_of`,
  `play_services.rs`, `dialogue_graph.rs`, `95_wg_play_services.js`). The first one of a session read every record of
  twenty types from every plugin before it opened: about 28 seconds in Static's recording for four destinations. Now the
  key index says which plugin has the last word on each id, and that one record is read. An answer in a conversation
  reads its speaker, faction and settings the same way. A destination's name is looked up by its square, where the whole
  cell list was sorted for each. A window that takes over half a second says so in the Log. Tests: `session.rs`.
- **Play mode: containers respawn** (`95_wg_play_rest.js` `monthTurned`; `world.rs`, `scene_scripts`' new
  `actor_respawns`; `cs-ghidra/archive/r58_open.md` 13). After `iMonthsToRespawn` month changes, every container with the
  Respawns flag goes back to its record's contents. Tests: `play_rest`.
- **Play mode: the menus stand in the view, side by side** (`95_wg_play_menus.js` `view`, `statesApart`). Menu Mode's
  windows, the message boxes, containers and character creation were laid out over the whole window, and so over the
  app's left panel. Shares of the screen in `[MenuStates]` are shares of the view now. Places that hide one window
  behind another, as the game's own first ones do, are left for Wraithguard's side by side arrangement. Windows moved
  before this start from their first places once.

- **Play mode: in sooner, and nothing over the view while walking** (`18_cellpreview.js` `streamsInPlay`, `cellStands`,
  `finishScene`; `16_gamedata_ui.js` `Busy.show`; `95_wg_play.js` `loadCell`, `loadShare`). A load screen used to stay
  until the grass was built (36 s of Seyda Neen's 50 s of black, with every object already placed). It now goes as soon
  as the ground and the objects within a cell's width of the player stand, the nearest asked for first; the actors
  farther off, the other objects, the grass and the distant land come in after. The loading bar shows how far the
  load is. The next cell walked into comes in under the running game: no card, no dark veil, no held picture, only the
  status line below the view, with the ground and its objects swapped in together and the building spread over frames.
  The intro waits for the first cell; it used to start while that cell was loading and stuttered with it. The Report's
  timeline says when Play opened and when the rest was in. Tests: `play_loads.test.js`.
- **Play mode: the race menu's head was cut in half beside water** (`06_gl.js` `thumbDraw`, `95_wg_play_chargen.js`
  `headFrame`). A portrait borrows the scene's program and did not turn off the reflection pass's clip plane, so whatever
  of the mesh stood under the water line's height (0) was dropped: in Seyda Neen only the top of the skull showed. The
  plane and the room's view distance are off for a portrait now, the mesh picker's thumbnails with it. The picture also
  holds the whole head and its hair at any turn: a snout, an ear or a crest no longer leaves it.

- **Play mode: tool uses in the tooltip** (`95_wg_play_menus.js` `itemTip`). A worn lockpick, probe or repair hammer
  showed its full uses; it shows those left.
- **Play mode: ammunition and quick keys** (`95_wg_play_fight.js` `gear`, `pick`). A crossbow shot arrows and a bow
  bolts. Number keys changed the readied spell, and put an enchanted item on, behind an open menu or while the player
  was down. Tests: `play_fight`.
- **Actors no longer hold up every load** (`18_cellpreview.js` `playLive`, `previewSwapActor`, `WgAnimPool`,
  `anim_pool_keys`, `models.rs` `kf_read`, `sources_key`). When the scene was built again - each step to the next cell - an
  actor playing a group was built anew as a mesh of its own, under a name with the time the group began, so it was never
  the same one twice; a group asked for before the actor's animation pool was in did the same. Static's recording of
  Vivec: 7 meshes, 160 s of the engine's time, 628 s of waiting, and about 2,000 such requests that everything else queued
  behind. A live actor is now built from its base mesh, which is kept, and set on its group from the pool. One pool is
  read for each set of animation files rather than each NPC, and a `.kf` is parsed once a file. The Report's load lines
  say how many pools were read and shared, and how many actor meshes were still built. Tests: `anim_pool.test.js`.
- **Play mode: spells run out over rested, travelled and trained hours** (`95_wg_play_rest.js` `hourPasses`, `hourRuns`;
  `95_wg_play_services.js` `passHours`). Resist, Weakness, damage over time, Burden, Feather and Strength spells kept
  their full time after hours passed, and travel also left Levitate, Invisibility and summons running. One function now
  moves an hour on for rest, waiting, travel and training. Tests: `play_rest`.
- **Play mode: the player's factions** (`95_wg_play.js` `carry`; `95_wg_play_fight.js`; `95_wg_play_talk.js`). A loaded
  save's factions and ranks were dropped, so a member's own faction's things counted as stolen and its dialogue lines
  never matched. Picking or Opening a lock a faction owns is now trespass too.
- **Play mode: no more walk hint from the Preview** (`11_events.js` `syncVpHint`): its keys were not Play's. "Click the
  view to look around" no longer stays over a loading screen.
- **Play mode: leaving it puts the Preview back** (`95_wg_play.js` `snapshot`/`restore`, `WgScripts.suspend`). The
  Scripts' on and pause state, the walking body's numbers and the navigation scheme are as before, and Play's world
  (taken items, the dead, swung doors) comes off the Preview and is there again on return. Also: a Start left mid-load
  no longer arms Play on the Preview; a waiting MessageBox is drawn again on return; an open container's theft is
  filed; a creation menu or jail box left open no longer stays; a movie still opening is stopped; a new game has
  fresh merchants; a reset door swings from where it was placed.
- **Play mode: standing actors no longer hang above the ground or steps** (`73_wg_scripts.js` `settleActor`): once the
  collision of the scene as drawn reaches an actor that is standing still, it drops onto what is under it, as the game's
  gravity has it. Fliers and swimmers stay.
- **Play mode: fortified attributes and skills and levelling** (`95_wg_play_fight.js` `modOf`;
  `95_wg_play_services.js`). A Fortify item or spell counted as base: a fortified attribute past 100 could not be
  picked at level-up, skills stopped gaining early and cost more, and training compared the wrong numbers. All read the
  base now. Tests: `play_fight`.
- **Play mode: one armor rating** (`95_wg_play_fight.js` `armorNow`, `pieceRating`; `95_wg_play_menus.js` `armor`,
  `rating`). The inventory and containers showed a different number from the one blows met for worn pieces, weightless
  (Bound) armor and the Shield effect. The menus now ask the fight. Tests: `play_fight`.
- **Play mode: the player's constant effects** (`95_wg_play_fight.js` `constants`; `92_wg_combat.js` `wards`). Only the
  resistances and elemental shields counted. Worn Chameleon, Sanctuary and Fortify Attack now reach the fight, and the
  player's abilities and worn things give Reflect and Spell Absorption. Tests: `play_fight`.
- **Play mode: broken weapons and armor stay broken** (`92_wg_combat.js` `broke`; `95_wg_play_fight.js` `gear`). The
  player's broken armor kept its rating and, with the weapon, came back whole the next time the gear was built. A broken
  piece is now taken off, stays at condition 0 until repaired, and cannot be put on. Tests: `play_fight`.
- **Play mode: the menu font reads again** (`95_wg_play_look.js`). Letters were taken from the font's page by their size on
  the screen, so a font with a finer page (a mod's) showed only a corner of each letter; they are now taken by the page's own
  coordinates and scaled to the letter's size. Thin strokes of the stock font no longer break up.
- **Weather sounds follow the weather's change** (`63_wg_sound.js` `weatherStep`, `25_sky.js` `loopGains`,
  `cs-ghidra/archive/r52_sky.md` 5). Each weather in the blend plays its own loops at the game's volumes: the ambient loop at
  its record's volume x the weather's share (off under 0.05), the rain loop by how far the share is past Rain
  Threshold (or by the share while both sides are rain or a thunderstorm). A change from clear to rain now fades the
  rain in instead of switching at once, a loop still wanted never restarts, and two weathers with one sound keep
  their own voices. Thunder is as it was.
- **The sun lights the world from the game's own direction** (`25_sky.js` `sunLightDir`, `cs-ghidra/archive/r52_misc.md` 13).
  The light comes from (-x, -75, 100) with the disc's x, so it always leans 75 south and 100 up, about 53 degrees high
  at midday, from the east at sunrise and the west at the end of sunset, and back over the top at night. It was the
  disc's own direction (mirrored above the horizon at night), so shadows lay flat at sunrise and sunset. The disc is
  unchanged.
- **The clouds move and fade at the game's speed** (`25_sky.js` `cloudStep` and `cloudOpacity`, `06_gl.js`;
  `cs-ghidra/archive/r52_sky.md` 7). Each layer scrolls by its own weather's Cloud Speed, 0.005 x Cloud Speed x 0.5 a second
  (OpenMW's rate was used before, both layers at one blended speed), wrapping at 4. In a weather change the incoming
  layer fades in by min(t / its Clouds Maximum Percent, 1) over the current one, and goes on from where it stood when
  the change ends. With the ini's Timescale Clouds on, they move by the game hours passed instead. With it off the Time
  slider still speeds them up, as asked before. Gardenfell patch 0044 reads Clouds Maximum Percent and Timescale Clouds,
  from Morrowind.ini and openmw.cfg alike. Tests: `sky_clouds`, `wraithguard_weather.rs`.
- **Play mode: no rest on lava** (`95_wg_play_rest.js` `onLava`; `cs-ghidra/archive/r58_open.md` 12). The Rest key opened its
  menu while the player stood on lava. As in the game, standing on a reference whose script is `lava` shows the
  in-air-or-water message instead. A bed's `ShowRestMenu` does not ask. Tests: `play_rest`.
- **Play mode: the owned bed's trespass** (`95_wg_play_rest.js` `fromScript`, `95_wg_play_fight.js` `activateHook`;
  `cs-ghidra/archive/r58_open.md` 11). Using another's bed filed a trespass whether or not anyone saw it, and the bed's own
  refusal filed none. As in the game, activating it files nothing; `ShowRestMenu` files it when an NPC sees the player, at
  any distance, and opens the menu otherwise. Creatures no longer notice a trespass. Tests: `play_rest`.
- **Arrows and bolts stop at the water** (`92_wg_combat.js` `arrowsFrame`, `73_wg_scripts.js` `boltsFrame`;
  `cs-ghidra/archive/r58_open.md` 16). Both flew through the surface. An arrow, bolt or thrown weapon is now gone there, and a
  spell's bolt goes off there as on land. Tests: `scripts_bolt`, `magic`.
- **Where a summon appears** (`93_wg_magic.js` `placeBy`; `cs-ghidra/archive/r58_open.md` 2). It was put 128 units ahead, through
  walls and over drops. As in the game it goes 132.6 ahead, else left, right or behind, wherever no wall is in the way and
  there is ground, is set on that ground, and else appears on the caster. The player's summons now use the player's
  heading. Tests: `magic`.
- **After a fight an NPC goes back to its post** (`73_wg_scripts.js` `backToPost`; `cs-ghidra/archive/r58_open.md` 15). It stayed
  where the fight ended. As in the game, one that wanders or has no package puts its weapon away, walks back to where the
  fight found it and turns to its old heading; Travel, Escort and Follow just go on. Tests: `ai_routes`.
- **Wandering goes where the game's does** (`77_wg_ai.js` `wanderPoint`, `73_wg_scripts.js`; `cs-ghidra/archive/r58_open.md` 10).
  A wanderer picked only path-grid points inside its distance. As in the game, it now picks any point of its cell's grid,
  walks toward it, stops as soon as it is its distance from where it started, and goes back there next. Without a grid it
  takes a point 128 to the distance off its start on each axis. Tests: `ai_routes`.
- **Reflect and Spell Absorption** (`92_wg_combat.js` `wards`, `turnAway`; `commands.rs` `constant_shields`;
  `cs-ghidra/archive/r58_open.md` 3). Neither did anything. Each effect of another actor's spell now rolls against each of the
  target's Reflects and Absorptions (from abilities, worn enchantments on NPCs, spells and potions): absorbed, the target
  gets the spell's cost in magicka; reflected, it lands on the caster. Calm, Frenzy, Demoralize, Rally and Turn Undead no
  longer land on the player. Burden, Feather and the Strength effects are not turned away yet. Tests: `magic`.
- **A recast ends the earlier copy** (`92_wg_combat.js` `recast`, `73_wg_scripts.js` `castSpell`;
  `cs-ghidra/archive/r58_open.md` 4). Two casts of one fire spell burned twice, and a recast that was fully resisted left the old
  one running. As in the game, the same caster's earlier copy of a spell (or of the same potion) ends on the target, all
  its effects, before resistance is rolled; a Bound effect still does not restart. Tests: `magic`.
- **Play mode: a jail sentence counts toward the level** (`95_wg_play_talk.js`, `95_wg_play_fight.js` `jailGains`). A
  Security or Sneak point gained in prison, when the skill is major or minor, adds 1 to the level's progress and to its
  attribute's count, and the two skills stop at 100, as in the game (`crimePrisonTime` 0x56a620). Tests: `play_talk`,
  `play_fight`.
- **Play mode: a script's SetSneak before the first frame is kept** (`95_wg_play_fight.js` `spawned`). A skill or
  attribute a script set on the player as the game started was dropped when the fight first read the sheet.
  Tests: `play_fight`.
- **Play mode: ModDisposition and voice lines before anyone is spoken to** (`95_wg_play_talk.js`, `77_wg_ai.js`,
  `92_wg_combat.js`). A ModDisposition that ran before the NPC's record had been read started from 50 and replaced the
  record's value; it is now added to the record's value once read, and a conversation reads it first. The voice odds are
  read without waiting for a first conversation, and fatigue damage from a fist can say the Hit line, as in the game.
  Tests: `ai_walk_rates`, `play_talk`, `play_fight`.
- **Fights: paralysis** (`92_wg_combat.js`, `cs-ghidra/archive/r52_misc.md` 1b). A paralyzed target no longer takes double
  damage from blows or arrows, and a fist on one goes to its health, as in the game. The player also faces where the
  camera looks, and in the third person stands at the head rather than at the camera (`73_wg_scripts.js`).
- **Play mode: a start from a Morrowind save takes health, magicka, fatigue, level, race, class and sex**
  (`toolscore` `save_ess.rs`, `walk_player_from_save`, `95_wg_play.js`). The character started at full strength from the
  level 1 sums, with the form's race and sex. The save's current and maximum values are used while the form's
  attributes and level are still the save's. Tests: `save_ess.rs`, `play.test.js`.
- **Dialogue Choice conditions use their comparison** (`editcore` `dialogue_graph.rs`; `cs-ghidra/archive/r53_review.md`).
  `Choice > 1` and the like were matched as `Choice = 1`; the game compares the number clicked by the condition's own
  operator, and fails it when nothing was clicked. A second `Choice` in one result now adds its lines under the first
  instead of replacing them. Tests: `dialogue_graph.rs`, `play_talk.test.js`.
- **Air control is the game's** (`06_gl.js` `_walkStep`; `cs-ghidra/archive/r53_review.md`). The Preview and Play eased the
  whole horizontal velocity toward the keys in the air. The game keeps the momentum the body left the ground with (a
  running jump's forward part; nothing after walking off an edge), which the keys cannot brake or turn, and adds the
  keys' move at fJumpMoveBase + Acrobatics% of fJumpMoveMult. Slow Fall shrinks only the momentum. Test:
  `walk_body.test.js`.
- **Play: PlayBink in a dialogue result** (`95_wg_play_talk.js` `runResult`). It was reported as a script error: no
  video played and the statements after it were lost. The video now plays and the result goes on when it ends.
- **Play mode: starting from a save takes all the save's stats** (`95_wg_play.js`, `71_wg_walk.js`). Only Speed,
  Athletics and Acrobatics reached the player; the eight attributes (so health, magicka, fatigue and disposition) and
  the 27 skills (dialogue's conditions) now do. A new start also drops the last character's skills. Test: `play.test.js`.
- **Play mode: paying a fine takes the gold** (`95_wg_play_talk.js`; `cs-ghidra/archive/r52_dialogue.md` 7.1). The greeting's
  fine globals (`PCHasCrimeGold`, `CrimeGoldDiscount`, `CrimeGoldTurnIn` and the rest) were used to pick the guard's
  lines but never set in the running game, so its result script removed 0 gold.
- **Play mode: dialogue conditions and the window** (`95_wg_play_talk.js`, `95_wg_play.js`, `editcore`
  `dialogue_game.rs`). `GameHour`, `Day`, `Month` and `Year` conditions read the running clock instead of the records'
  start values; the Weather condition reads the current weather outdoors and fails indoors; a walking key held when
  the window opens no longer keeps the body walking; Activate does nothing behind the window; the topic list is made
  again after a greeting's result; Travel is listed after Spells, or after Barter without them; a jail sentence adds
  its days to `DaysPassed` and the player wakes restored. Tests: `play_talk.test.js`, `play.test.js`, `dialogue_game.rs`.
- **PayFine and PayFineThief take no gold and leave the bounty** (`73_wg_scripts.js`, `cs-ghidra/archive/r52_dialogue.md` 7.2), as
  in the game: they end every arrest and the fights with the player's side, and the guard's own result script clears the
  bounty with `SetPCCrimeLevel 0`. The Preview used to clear the bounty in PayFine. Stolen goods are not tracked, so
  PayFine confiscates nothing yet.

- **An NPC's worn constant enchantments are on from load** (`73_wg_scripts.js` `actorOf`, `combatEnd`;
  `92_wg_combat.js` `resist`, `enchApply`; `cs-ghidra/archive/r52_followups.md` 1). They come off when its fight ends (never the
  player's) and go back on at its next fight, as the game equips them; before, they were on only while it fought.
  Tests: `resist.test.js`.
- **StopCombat follows the game's groups** (`73_wg_scripts.js` `stopcombat`; `cs-ghidra/archive/r52_followups.md` 2). It does
  nothing unless the script's actor is fighting, then ends the fight of each fighting member of its group and of its
  target's group (the player counts in its own group).
- **Remove Curse rolls every frame it runs** (`93_wg_magic.js`; `cs-ghidra/archive/r52_magic.md`): magnitude + 1 in 100 for each
  curse, each frame. Tests: `magic.test.js`.
- **Weapon attacks play at the weapon's Speed** (`92_wg_combat.js` `swingStart`, `swingStep`, `anim`; `77_wg_ai.js`
  `gameRate`, `weaponRate`; `cs-ghidra/archive/r52_anim.md` 3). The crossbow, bow, thrown, one-hand, two-hand and two-wide groups
  play at the readied weapon's Speed (hand to hand and casting at 1; 0 for a dead or paralyzed actor), and the swing's
  key times run at that rate, so a fast blade reaches Max Attack and its hit sooner. The draw still plays at 1. Tests:
  `combat.test.js`.
- **Head tracking eases the game's way** (`77_wg_ai.js` `headEase`, `headTarget`, `headFrame`; `cs-ghidra/archive/r52_anim.md` 5,
  `cs-ghidra/archive/r52_followups.md` 7). A head moves 3 a second of the way to its target, snaps within 0.01, eases back to rest with
  nothing to look at, holds while a menu is up, and turns by the clamped sines (0.6, 0.8) taken as radians, in place of
  the 0.2 s ease. Tests: `ai_headtrack`, `ai_headframe`.
- **A walking actor slows its stride near where it is going** (`77_wg_ai.js` `walkScale`, `loop`, `playRate`;
  `cs-ghidra/archive/r52_anim.md` 1-2). Within 512 units of its route's end a walker's legs play at 0.7 to 1.0 of their rate, the
  game's speed scale; a clip's reference speed is truncated to a whole number as the game stores it. The body's own
  step slows by the same scale (`73_wg_scripts.js` `go`), as the game's movement does (`movementPhysics` 0x53e270).
  Tests: `ai_walk_rates`.
- **SkipAnim holds one frame per call** (`73_wg_scripts.js` `skipanim`; `cs-ghidra/archive/r52_anim.md` 6): two calls in one
  frame hold it once, and a script keeps a pose by calling it every frame. Tests: `scripts_r43`.
- **Play's third-person camera follows the game** (`95_wg_play.js`; `cs-ghidra/archive/r52_followups.md` 6). It stands 180 units
  behind the head with no zoom (it was 150), objects and the land pull it in (the hit's fraction of the offset, at least
  0.1, less 3 units), and the field of view is 75 degrees across while Play holds the camera. Going back to first person
  no longer moves the body to where the camera stood. Tests: `play.test.js`.
- **Slow Fall works as the game's does** (`71_wg_walk.js` `fallSpeed`, `fall`; `06_gl.js` `_walkStep`;
  `cs-ghidra/archive/r52_magic.md`). Each frame of a fall the fall speed is scaled by 1 - magnitude/200 in place of weaker gravity,
  the sideways speed in the air too, and no fall hurts while it runs; above 200 the body bobs, as the game's arithmetic
  does. Tests: `magic.test.js`; the walk goldens for the slider's tip.
- **The Preview's moons follow the game's phases and fades** (`25_sky.js`; `cs-ghidra/archive/r52_sky.md` 1-2). The phase textures
  go in the game's order (one_wan, new, one_wax, half_wax, three_wax, full, three_wan, half_wan), a moon changes phase
  only once the day has changed and it is hidden, its rise and set follow the game's arc times, its disc fades by the
  least of the hour, angle and glare fades (not their product), its shadow ramps from Fade End Angle less Early Fade
  Angle, and the day count starts from the DaysPassed global, or 1. Tests: `sky_weather_r43`.
- **Thunder, wind and storms use the game's arithmetic** (`25_sky.js`, `44_wg_precip.js`, `63_wg_sound.js`, `06_gl.js`;
  `cs-ghidra/archive/r52_sky.md` 3-6, 9). A strike adds (n - i)/n to the sun and fog colors by which of the n thunder sounds plays
  (that sound now plays), and no longer lights the ambient; the wind wanders frame to frame toward +Y and the rain leans
  with it; with no INI value, weathers change at the game's defaults (Transition Delta .030 to .040, not .015), Precip
  Gravity is 300 and the blizzard shows from its Storm Threshold (.5), faded in and turned 270 degrees. Tests:
  `sky_weather_r43`.
- **Leveled lists take, level and sort entries as the Construction Set does** (`50_wg_editor_record.js`;
  `cs-ghidra/archive/r52_cs.md` 1). A Leveled Item list takes other leveled item lists (not itself) and refuses actors, leveled
  creature lists, body parts, statics, activators, doors, containers, spells and enchantments; a Leveled Creature list
  takes NPCs, creatures and leveled creature lists. A dropped or added entry gets the level of the list's last entry (1
  in an empty list) in place of 1, the list stays sorted by level, a level under 1 is refused and Chance None is held to
  0..100 as it is typed. Tests: `record_drop`, the LEVC and LEVI form goldens.
- **A mesh dropped on the Object Window becomes the new record's model** (`50_wg_editor_objects.js` `dropFiles`,
  `fileDropModel`; `cs-ghidra/archive/r52_cs.md` 2). The model is the path after `Data Files\Meshes\` (folders and extension
  kept), refused at 32 characters or more; as in the CS, a file outside `Data Files\Meshes\` or a path with no dot makes
  nothing (before, any file made a blank record). Tests: `file_drop`.

- **A guard that reaches the player attacks, as the game does when the arrest dialogue is dismissed** (Static,
  2026-12-21; `73_wg_scripts.js`, `cs-ghidra/archive/r48_guards.md`). The Preview's guard used to stand there waiting. Until Play
  has a dialogue window the dialogue counts as dismissed without a choice; the Scripts panel's **Resist arrest** acts on
  a guard walking up, and a bounty of 0 before it arrives ends the arrest. Tests: `fight_r42.test.js`, the `stt_*`
  goldens.

- **The crime settings come from the load order** (Static, 2026-12-21; `commands.rs` `AI_GMSTS`, `77_wg_ai.js`,
  `cs-ghidra/archive/r48_crimes.md`). `fAlarmRadius`, the `iCrime*`, `iDisp*` and `iFight*` amounts and `iWereWolfBounty` were
  the exe's defaults in the Preview whatever a plugin set; the load order's values are used now, and a default only for
  a setting no plugin has. Tests: `speed.test.js`, `crime_r48.test.js`.

- **A fighter in the Preview picks its potion as the game does** (`92_wg_combat.js`, `73_wg_scripts.js`,
  `cs-ghidra/archive/r50_stealth.md`; read in Morrowind.exe). One best runs through the whole potion choice, so the dearest potion
  any step finds is drunk (the Preview stopped at the first step that found one), a potion of value 0 never is, the
  situational buffs (Levitate, Sanctuary, Shield, Chameleon, Invisibility by what the fighter is doing) are asked for, and
  the 3-second pulse asks for potions before spells.
- **Sneaking and hiding work against the Preview's actors** (`77_wg_ai.js`, `73_wg_scripts.js`, `06_gl.js`, `commands.rs`,
  `cs-ghidra/archive/r50_stealth.md`; read in Morrowind.exe). The game's sneak roll is in: an actor's look at the player and the
  sight test of an attack or killing now weigh the player's Sneak, Agility, Luck, fatigue, boots, distance, Chameleon and
  Invisibility against the observer's Sneak, Agility, Luck, Blind, fatigue and facing, with the load order's `fSneak*`
  settings; an arrest walk to a hidden player rolls too, and an actor no longer picks a target it cannot attack. Ctrl in
  the walking body sneaks, and the Scripts panel's "Player stealth" sets the numbers. Not sneaking and not hidden, every
  look is noticed as before. A player more than fFallDamageDistanceMin above any floor cannot be reached.
- **Code Patch fix 40's fist damage is confirmed against the patched exe** (`cs-ghidra/archive/r48_combat_stats.md`, `cs-ghidra/archive/r40_mcp_b.md`,
  `cs-ghidra/archive/r48_guards.md`; read in the patched Morrowind.exe, no code change). The patch's cave multiplies the fist range by
  Strength's current value, then by 0.25 and 0.1, so the factor is Strength over 40, the Preview's formula; the cave reads the
  raw field with no floor at 0. The bounty-suspended byte's writers and readers are all listed, so its meaning is now H.
- **The AI cures every harmful effect it has a counter for, and the resist slots hold whole numbers** (`92_wg_combat.js`,
  `18_cellpreview.js`, `cs-ghidra/archive/r48_harmful.md`; Morrowind.exe, MWSE's IDA names). The byte the game checks before it
  looks for a cure is the effect's Harmful flag, not "visible damage over time": the cure scan now covers a Weakness,
  Damage Magicka and Fatigue, Paralyze, Absorb and the rest of the counter table (all 143 rows, in the game's order), not
  only Fire, Shock, Frost, Health and Poison, using the effect table's Harmful bit. A Resist or Weakness adds its share cut
  toward zero to the slot (the slots are ints) and takes the same number back at its end. The blink comment and
  `cs-ghidra/archive/r44_anim.md` 1g now name the animation data's fields as the game has them (head geometry, lipsync level, countdown).
- **A blow now reads the actor's current Strength, and the hit roll sees running Chameleon, Invisibility and Sanctuary**
  (`92_wg_combat.js`, `cs-ghidra/archive/r48_combat_stats.md`; Morrowind.exe, MWSE's IDA names). The damage function takes
  Strength's current value, so an ability's, a worn enchantment's or a spell's Fortify or Drain Strength changes a melee
  blow, a bow shot and a patched fist; the Preview had used the sheet's number. The hit roll read the effect slots, but
  Chameleon, Invisibility, Sanctuary, Paralysis and the other counters that `93_wg_magic.js` keeps were not in them: a
  target under a Chameleon spell was as easy to hit as a bare one. They are now (the slots are the same memory in the
  game), and a worn Chameleon is not counted twice. A target whose fatigue is under 0 also loses the Chameleon and
  Invisibility terms along with its evasion, as the game's roll does.
- **Guards' arrest and attack on sight now follow the game** (`77_wg_ai.js`, `73_wg_scripts.js`,
  `cs-ghidra/archive/r48_guards.md`; read in Morrowind.exe with MWSE's IDA names). Only a guard (class id "guard") confronts the
  player for a bounty: the Preview let any NPC with Alarm do it (what r42 took for a package test is `MACT::isGuard`).
  The confront also needs the guard not knocked down and the player's bounty-suspended byte clear. The arrest walk is the
  game's mode 9: within 128 (less half of each height) and in sight the guard turns and opens the arrest dialogue, which
  sets the byte; a bounty of 0 ends every arrest; with the byte set and a bounty left the guard attacks. The Preview has no
  dialogue, so the guard stands while it is "open" and the Scripts panel has a Resist arrest button for the choice that
  keeps the bounty. A guard also attacks at once a player who is in combat with a bounty once the byte is set (the guard
  rule's fourth branch, which the Preview had left out). A bounty typed into the panel counts as a new crime and clears the
  byte, as a witnessed crime does. The step away from a fight now honors the actor's active AI package (a Travel,
  Follow, Escort or other package that is not done holds it, so does a Wander with no range that is its only package),
  stays under 640 (not up to it), skips an actor in the fighter's ally group, and the idle flag is the game's: any look
  that finds something clears it and the end of a step away sets it.
- **Full Help called a lock with a key "unlocked" when the game keeps it locked, and showed Blocked as if the game
  used it** (`46_wg_tfh.js`, `cellviewer/commands.rs`; audit F-02 and F-06, `cs-ghidra/archive/r44_cells.md`). The game locks a
  reference whose key names a real record whatever its FLTV level, so FLTV -12 with a key now reads "locked (level 12):
  its key locks it in the game"; a key that names nothing leaves it unlocked. FLTV 0x7fffffff reads as level 0. UNAM,
  the "blocked" tag the Construction Set writes, is skipped by the game's loader, so the row now reads "Blocked: yes
  (Construction Set only; the game does not read it)". Files are read and written as before. r44 now gives the MWSE IDA
  names of the two flag functions it had read as "blocked" (`Record::setLinksResolved`, `Record::setFlagEmptyInventory`).
- **Two loopback tokens drawn in the same instant could be the same** (`wraithguard-mcp` `write::fresh_token`). The
  token mixed the time and the process id only; it now mixes a counter too, so each start of the hosted server gets a
  token of its own.
- **Two tests of the bonelord's hood had gone stale, and one of them had the robe wrong** (Static, 2026-12-20: "look
  into it"). What the game does with a creature's own visibility controllers is decided before the page sees them
  (Gardenfell 0021 and 0022): they have no clock of their own, so the animation drives them, the `.kf`'s idle clip
  where there is one and time 0 where there is none. A controller that does free-run and clamps holds its last key
  past its stop, as OpenMW's controller function clamps the time (Constant extrapolation). The Preview was right on
  both counts. `ui/tests/vis_controller.test.js` still fed the page the raw clamped keys of the fallback that
  `ed8f852` replaced, so it failed, and it had been dropped from `npm run preview`. It now checks what the page is given
  (the still instant, the idle clip looping) and the clamp holding its last key, and it is back in the run. The
  bonelord's robe shares its hood's keys (on from 0.07 to 18.5 s): what comes on in `Death1` (18.4-20.6 s) is its two
  death sprays. `with_no_kf_the_controllers_stand_at_time_zero` (`wraithguard_kf_clock.rs`, patch 0022) expected the
  robe hidden and failed. It now expects it shown, with the comments in `nif.rs`, the test and patches 0021 and 0022
  corrected to match (`check_series.sh`: the series reproduces the tree, the hashes match). CI now runs
  `wraithguard_kf_clock`, so this test can't go stale unnoticed again.

- **The MCP crate's unit tests failed in CI with "another write or merge is running"** (`wraithguard-mcp`, CI,
  2026-12-19). `cargo test` runs a crate's tests in parallel in one process, and every test that takes the writer's
  place met on the same `WRITING` flag, so one of them was refused as busy. Those tests now hold a test-only lock
  (`write::TEST_WRITE_LOCK`) first and run one at a time; the server still writes one thing at a time.

- **The Read me's Merge Lands row linked `MERGED_LANDS.md`, the port's technical audit, as if it were help**
  (Static). The link is gone; the file stays in the project for whoever works on the port.

- **An MCP tool's refusal could look like an empty answer** (`wraithguard-mcp`, Static's test, 2026-12-18). Every
  refusal went out as a JSON-RPC error, which a client may not show the model: `queue_reference_edit` with the field
  `position` seemed to do nothing. A tool now answers a refusal as its own result, marked `isError: true` with the
  reason as text. An argument a tool does not take is refused by name instead of dropped (`position: [...]` with no
  `field` had taken back every queued change to the object); `queue_reference_edit` checks the field when it takes a
  change back too and takes `position` for `translation`, as `cell_references` names it; and `queue_edit` on several
  records refuses, with each record's reason, when none was changed. A second write within the same second (two rules
  appended back to back) is no longer refused for its backup's name: each write gets a stamp of its own. A write
  refused because a merge's dry run holds the writer's place names that task. The confirmed `build_patch` call waits
  up to 20 seconds for its build and says `done` with the file written, or `running` with the task to poll; before,
  it answered before the file existed. `tests/stdio.rs` has the refusals, the two writes and the finished build.

- **A condition on a "Use part" step was planned in the Preview but left out of the Lua** (`82_wg_htn.js` `luaDomain`,
  `always`). The planner checks a splice node's own conditions before it plans the part (`decompose`), but the export
  wrote `:Splice(PART[...])` with none of them, so a document that had one (the editor does not offer it on the step,
  but a hand-edited or imported `.wghtn.json` can) was planned one way in the Preview and ran another in the game.
  Writing the `:Condition` after the splice is not the fix: in OdaiHTN a `:Condition` prefaces what comes after it
  (Safeicus Boxius, 2026-12-16), so it would guard the steps after the splice, not the splice. The conditions are now
  written in a Select of their own above it, `:Select(name) :Condition(...) :Splice(PART[...]) :End()`; the Select is
  tested hierarchically (its own conditions first, then its children), which is what the planner does with the node.
  A splice with no conditions is written as before. The same step also stopped the editor's check "X can always be
  done, so the N after it never are" from firing for a part behind a condition (`always` looked at the part and
  skipped the step's own conditions). `htn.test.js` has the wrapper in the generated Lua,
  none after a splice, the plain splice unchanged, the Preview taking the part when the value holds and the next
  branch when it does not, and the warning gone; the first two and the last fail on the old code.

- **Conditions on a domain's or a reusable part's own root were dropped from the Lua** (`82_wg_htn.js` `normalize`).
  The editor cannot set them (the inspector for a part shows only its name), but a hand-edited or imported
  `.wghtn.json` can carry them, and `luaDomain` has never written a root's `:Condition`; the Preview's planner clears a
  root's as well, so the two agreed, and the condition did nothing in either. The root is always a Select, and
  a Select is done only when its conditions hold and one of its steps can be, so loading now gives each step a copy
  of the root's conditions (in front of its own) and leaves the root with none: the plan is the same, and the Lua
  has them. A Pause is not given any (a Select does not try it), a root with no steps keeps its conditions (nothing
  can be done there anyway, and the empty-domain and empty-part errors say so), and a toast names what was moved.
  Loading the result again moves nothing. `htn.test.js`: the roots left empty, each step's conditions in order and
  as its own copy, a splice step included, the Pause left alone, the Lua carrying them, a second load moving nothing
  and a root with no steps unchanged (six of the checks fail without it).

- **Help found none of its documents in the MOMW Tools Pack** (`toolscore::docs::locate`). The pack copies them
  into a `Readmes` folder beside the binaries under its own names (`Readmes/README-Wraithguard.md`,
  `QUICKSTART-Wraithguard.md`, `FAQ-Wraithguard.md`, `MLOX_RULES-Wraithguard.md`, and the `CHANGELOG` and `CREDITS`
  the Read me links to), so its binaries' Help said "not found" for each (the AppImage carries its own copies). Each folder Help looks in (the one Wraithguard passes, the
  program's own and the three above it, the AppImage's) is now searched for the plain name and then the pack's,
  before the next folder, so the pack's own `Readmes` wins over a `README.md` in a folder above it and a checkout or
  a release archive reads as before. A unit test in `docs.rs` holds the names and the order.

- **A finished task still held the writer's place** (`wraithguard-mcp`, Windows CI, 2026-12-19). `Tasks::spawn`
  marked a merge or a write `done` first and let go of the writer's place only when its thread ended, so a client that
  saw `done` and started the next write or merge at once could be refused with "another write or merge is running"
  (the lock file is slower to release on Windows, where the Merge Lands options test met it). The place is released
  before the task says it is done.

- **On Windows a backup was listed twice, and a path with `/` was not found** (`toolscore::backups`, the MCP server,
  CI, 2026-12-18). A cfg's `data=` line is `dir/mods/20 Tweaks` and a folder walk adds `\`, so one backup was reached
  through two spellings of its folder and `list_backups` showed it twice. `backups::same_file_key` (lowercase, and on
  Windows `/` and `\` alike) now decides what is the same file in the scan and in the server's folder list, and
  `restore_backup` and `delete_backups` take a path in either spelling. Three tests that compared printed paths and
  rule files byte for byte now compare them as the platform writes them.

- **Appending a rule changed the rule file's line endings** (`append_user_rule`, `append_warning_rule`, 2026-12-19).
  The writer re-ends every line of the file it rewrites, so giving it the platform's ending turned an LF file into CRLF
  on Windows and a CRLF file into LF elsewhere. The file's own ending is kept (the one most of its lines have); a new
  file, or one with no line break yet, gets the platform's. The dry run's diff is what the write makes.

- **The Editor's Object Window and Cell View could be lost** (the Editor, 2026-12-19). A pane popped out of the column
  could be docked "under the Object Window", which moved its window into a column that shows nothing while both its
  panes are out, and the layout was saved that way; "Close every panel" hid the popped-out windows too, leaving nothing
  to click. A popped-out pane is no longer offered the dock (its ✕ puts it back), a saved layout with one in the
  column is healed on the next start (`healPanes`), "Close every panel" sends them back to the column, and "Put the
  panels and toolbar back" brings every pane home and forgets it was out.

- **Full Help read a lock of zero or less as locked.** A reference's Lock row said "level N" for a positive lock and
  "locked (level 0)" for anything else; the game locks above zero and a zero or negative level is unlocked. It says
  "locked (level N)" and "unlocked (level N)" now (a key and the 0x7fffffff level are still to do, `TODO.md`).

- **Blur reflections never came on** (the Preview). The line that sets the blur-reflections uniform sat inside the
  comment on the line above it, so the shader never got it. It is set every frame now.

- **The version metadata said 5.0.7 and 0.1.0.** The program's, the command line's and the MCP server's versions and
  `tauri.conf.json` said 5.0.7 and the other crates 0.1.0; every crate, the Tauri config and `Cargo.lock` say 5.0.10
  now, and the MCP server reports its own (`CARGO_PKG_VERSION`). The walk tests' mode count and the goldens follow.

- **CI's clippy refused `imgcore`** (2026-12-19). Rust 1.100's `chunks_exact_to_as_chunks` lint, with `-D warnings`,
  failed `rgba.chunks_exact(4)` in `imgcore`; it is `as_chunks::<4>()` (the same pixels, a trailing part still dropped).

- **Remove Master and Rename Master keep the plugin's date, so it keeps its place in a Morrowind.ini load order**
  (the Tools page; `toolscore::masters` `write_with_backup`, `keep_date`). The plugin is written whole, which gave it
  the time of the write: in a Morrowind.ini setup, where the plugins' dates are the load order, it moved to the end.
  It keeps the modified time it had now, one microsecond later, so its place stays and the scans' caches (keyed on size
  and time) still see that it changed. A date that cannot be set is no error, since the plugin was written; a dry run
  leaves the date alone. The FAQ's answer on a missing master says so. `masters.rs` test
  `the_file_tools_keep_the_plugins_date`.

- **The Backups window did not list Merge to master's `.premerge.bak`** (`toolscore::backups` `SUFFIXES`, `delete`).
  Merge to master keeps a file it replaces once as `name.premerge.bak`, but the window did not count that name as a
  backup, so it was neither listed nor deletable there. It is one now. Delete Backups also takes away the MCP server's
  undo note beside a tes3cmd backup (`name.bak-<stamp>.tes3cmd.json`, `UNDO_NOTE`), which is never listed as a backup
  of its own. Tests in `backups.rs`.

- **Play mode: the race menu opens again in a new game** (`73_wg_scripts.js`). EnableNameMenu, EnableRaceMenu, the other
  character-creation menus, EnableInventoryMenu and its kind, and the fighting, magic and jumping switches all fell through
  to EnableTeleporting since the teleport switch was added between them, so a new game's CharGen scripts opened no menu and
  the inventory stayed locked. Each call reaches Play's character creation again. Test: `scripts_chargen_calls`.

- **Play mode: one window at a time** (`95_wg_play_menus.js` `_key`, `95_wg_play_talk.js` `talkTo`; `duet_plans/REVIEW.md`
  17). One Esc now shuts only the topmost thing: a book read from the inventory, a Lua mod's own window or a video no
  longer takes Menu Mode down with it, and with a container or a message box over Menu Mode, Esc and the menu key leave
  Menu Mode alone. A script's ForceGreeting or a guard's arrest that comes while Menu Mode, a dialog, a video or a load
  screen is up waits until they are shut, so the dialogue no longer opens under them where it could not be clicked.
  Whether the game waits too is not read yet (`TODO.md`). Test: `play_one_window`.

- **Play mode: the review's smaller leftovers** (`duet_plans/REVIEW.md` 2, 3, 7, 25, 26, 27, 28). The Preview's Scripts
  turned on after leaving Play start from the load order instead of bringing Play's world back (it waits for Play's next
  visit). Going back into Play keeps the camera you left it with, not the start form's. The class quiz's spoken
  question stops when the quiz ends or is cancelled. A Lua mod window's clicks and typing made while the mods start are no
  longer dropped. A book's quick key does nothing behind a menu, the dialogue or a video. A lockpick, probe or repair
  hammer wears by one rule, kept with the item's copies: when one of a stack breaks, the next is in hand. Training checks
  the skill's own governing attribute where the trainer's skill table was not sent, not Strength. Without the load
  order's GMSTs, resting and the services take the exe's own fatigue recovery defaults (fFatigueReturnBase 1.5,
  fFatigueReturnMult 1, fEndFatigueMult 0.01), as the fight and the AI already did; a `TODO.md` line asking for 1.25 and
  0.5 as fFatigueBase and fFatigueMult is gone, since 1.0 and 1.0 are the exe's own and every copy already used them.
  Tests: `scripts_after_play`, `play_fight`.

- **Play mode: notes in the code that were no longer true** (`duet_plans/REVIEW.md` 31). The fight's header, the Fidelity
  card's Activate and magic lines, the key hook's and the elemental shields' notes say what the code
  does now; an unused icon helper is gone. Activating a dead NPC without the menus says that they are dead, not that
  looting comes later. The start form's Equipped field no longer says it waits for an inventory.

- **Play mode and the Preview each keep their own world** (`73_wg_scripts.js` `swapWorld`, `95_wg_play.js` `snapshot`,
  `restore`; `duet_plans/REVIEW.md` 2). With the Preview's Scripts on when you enter Play, what they had done (moved,
  turned off or placed objects, globals, the journal, a waiting message box) is put aside while Play has its own, and it
  comes back as it was when you leave; Play's world waits for the next visit. Turning the Scripts on in the Preview after
  Play also puts Play's world aside instead of dropping it. The scene is built again when either world changed it, and
  sounds playing and spells in flight stop at the change. The Preview's OpenMW Lua starts again after Play, as before.
  Tests: `scripts_after_play`, `play_leave`.

### Added

- **`change_program_settings` changes the language, the theme and the Setup page's text fields** (Static, 2026-12-21):
  `language` and `theme` go through the Settings window's pickers, `setup_listname` and `setup_exclude` through the
  Setup page's own field and Save. The same dry run and token. The Setup page's paths are still never set from a model,
  a value with a path in it is refused, and so is a Setup change while the page has unsaved edits. `gui_set` on those
  fields and on the language list points to the tool. Tests: `ui/tests/editor/mcp_settings.test.js`.

- **The standalone MCP server has the Preview's read tools** (Static, 2026-12-21): `regions`, `music`, `sound_file`,
  `sound_records` and `lua_scan` are answered by `wraithguard-mcp` itself, from the setup it was started on, instead of
  being refused. It links `viewcore`, and the code is shared with the program: opening an install and building its world
  moved to `viewcore::openinstall`, the sound, music and region answers to `viewcore::soundlist`, and the program's
  commands call them. The program's server still asks its window. The binary grew from 27.8 MB to 32.1 MB (Linux
  release). Tests: `mcp/tests/stdio.rs`, `tests/host.rs`.

- **Morrowind saves (`.ess`) are read, and the bounty-suspended byte has a source** (`toolscore/src/save_ess.rs`,
  `mcp/src/engine.rs`, `commands.rs`, `commands/tools.rs`, the fork's `esp::save` and its `SAVES.md`). The Save Check
  (the Tools page and the MCP `list_saves` / `save_check`) lists and checks an `.ess`: its masters against the load
  order, and a report of the player, the content files, the player's flag word with the bounty, and the space each
  record type takes (two `.ess` compared: files, changed globals, record sizes; an `.ess` and an `.omwsave` are not
  compared). The Preview's "From a save" reads an `.ess` for the player's name, the globals and the bounty, and sends
  the player's flag word (`PCDT`'s `PNAM`) as the `pcflags` row, so the guards' bounty-suspended byte (bit 0x400,
  `cs-ghidra/archive/r48_crimes.md` 8.3) now has a source. An `.ess`'s journal, race, class, level, factions and items are not read
  (records not modeled yet, `SAVES.md`). Built on the fork's new `tes3::esp::save`, so the lock must move to the
  fork's new commit (`cargo update -p tes3 -p bytes_io`) before `--locked` builds. Tests in `save_ess.rs` and
  `mcp/tests/stdio.rs`; no real `.ess` was available, so they run on bytes made to the format notes.
- **A Bink 1 decoder crate, step 3: the audio** (`viewer-shell/bink`, `FORMAT.md` 4). Each `Frame` now carries its
  audio, one float buffer per track (interleaved, around -1 to 1), for both transforms Morrowind's files use: the real
  DFT (`bethesda logo`, stereo coded as one interleaved stream) and the DCT (the Bloodmoon `bm_*` files), with the band
  layout, the run-length coefficient coder and the cross-fade between blocks, all on small radix-2 FFTs that are tested
  against the direct sums. The two audio tables (run lengths and critical frequencies) were read from `binkw32.dll`
  in Ghidra (addresses in `FORMAT.md`). Checked against another decoder's floating-point output on `bm_werewolf2` (DCT,
  266880 samples per channel) and `bethesda logo` (real DFT, 706560): every sample within 8e-7. `wg-bink decode` now also
  reports the audio and can write the first track with `--wav FILE` (16-bit) or `--f32 FILE` (raw floats). Damaged
  audio returns errors, not panics. This completes the decoder; hooking it into the Play mode is next.

- **A Bink 1 decoder crate, step 2: the video** (`viewer-shell/bink`, `FORMAT.md` 3 and 4). `Bink::next_frame()` now
  returns each frame as RGBA: the nine bundles with their Huffman trees, all ten block types (skip, scaled, motion, run,
  residue, intra, fill, inter, pattern, raw), the coefficient and residue coders, the quantizer matrices and the inverse
  transform, the planes in the order revision `i` sends them (V before U), then studio-swing BT.601 to RGB. The
  tables (scan, patterns, the 16 Huffman trees, the quantizer matrices) were read from Morrowind's own `binkw32.dll` in
  Ghidra (addresses in `FORMAT.md`) and each has a checksum test over the DLL's bytes. Checked against another decoder's
  output on `bethesda logo` (481 frames), `bm_werewolf2` (181) and `mw_menu` (885): every Y, U and V byte equal, with every
  block and sub-block type occurring; about 400 to 700 frames a second at 640 x 480 in a release build.
  `wg-bink decode <file.bik> [--frames N] [--png DIR[:EVERY]] [--yuv FILE]` decodes a file with timing and can write
  frames as PNG. Garbled and truncated input returns errors (tests on synthetic and, with `WG_BINK_SAMPLE`, real files).
  The audio is the next step.

- **The MCP server is complete: Verify's sound and archive-date notes, and a MOMW plan's data= options** (`wraithguard-mcp`,
  `94_wg_mcp.js`, PLAN G-28 and step 9). On the server the program hosts, `verify_edits` also answers `program`: the
  sound files records name, opened as the program plays them (will not decode, silent or clipped, only OpenMW plays), and
  the original engine's notes on loose files an archive's older copy replaces, read from the program's own Verify through
  a new `verify` bridge op (the Editor has to be open in its window). The standalone server says in `notes` that these
  are not available there and names the Claude card. `apply_sort` now takes `sort_data_paths` and `disabled_data` for a
  MOMW plan, as the Load order page's export does: the plan is computed with its data= lines sorted, an opted-out folder
  (named as the plan lists it, never by a path of the model's own) leaves the cfg's lines and is a `removeData` in the
  customizations TOML, and the cfg's lines change only when the plan inserts data= lines of its own (the notes say
  when it has none). The token covers both. PLAN's "Not reachable" list is now only what is read only on purpose.
  86 tools (no new tool). Tests: `tests/stdio.rs`, `tests/host.rs`, `ui/tests/editor/mcp_bridge.test.js`.

- **A Bink 1 decoder crate, step 1: the container and the header tool** (`viewer-shell/bink`, crate `wg-bink`,
  `FORMAT.md`; PLAY_PLAN 5 "Bink video"). Plain Rust, no dependencies: an LSB-first bit reader, the file header (the
  `BIK` revision letter, size, frame rate, video flags, the audio track headers), the frame index with keyframes, and the
  split of each frame's packet into its audio blocks and its video data. Errors are values (`BinkError`), never panics:
  the tests cut and flip bytes of a synthetic file. `wg-bink info <file.bik>` prints the header; a real-file test runs
  when `WG_BINK_SAMPLE=<path>` is set and needs no game files otherwise. Checked on Morrowind's own `bethesda logo`,
  `bm_werewolf2` and `mw_menu` (revision `i`, 640 x 480, RDFT audio in one, DCT audio in another, none in the menu loop).
  The video and the audio follow in the next steps.

- **The 3-second pulse's buffs now share the heal and cure roll** (`92_wg_combat.js` `utilityPick`, `situationalWant`;
  `73_wg_scripts.js` `actorStep`; `cs-ghidra/archive/r40_combat.md` 2.4, `0x538240` re-read). The game draws one 33% roll for the
  whole heal and buff choice and keeps one best over the health and fatigue spells, the cures and the situational buffs
  (Levitate, Sanctuary, Shield, Chameleon, Invisibility by the mode it is in); the Preview had rolled for the buffs on their
  own and again for the rest. The mode's buffs are now asked between the cures and Silence, Reflect and Resist Magicka, and
  those last are asked after them in every mode (the game's block at 0x5382da runs whatever the mode; the Preview had
  skipped it in the modes that have buffs). A roll that finds nothing is the choice's roll: the weapon or spell choice that
  follows does not roll again. `situationalPick` is gone: `utilityPick` takes the mode.

- **Claude can drive the window for a recorded demo or tutorial, and keep its token** (`wraithguard-mcp`,
  `wraithguard-toolkit`, PLAN merge-back step 8). Five tools for the server the program hosts: `gui_controls` (the
  visible controls with an id, label, kind, enabled state and value), `gui_press` and `gui_set` (a click, or a value
  with its input and change events, so the page's own handlers run), `gui_highlight` (an outline for a moment) and
  `gui_capture` (the window as a PNG, drawn by the page). They change only what the window shows, so a read-only server
  allows them. A control that writes files, starts a merge, sort or patch, launches a process or deletes is refused,
  naming the tool that does it with a dry run and a token (`gui_controls` shows it as `blocked`); the Preview settings
  go through `change_program_settings` and the Setup page's paths are never set from here. The Claude card has
  **Keep the same token between starts** (off by default; `--mcp-keep-token`): the token is made once and saved in
  `mcp_token.txt` in the program's folder, mode 0600 on Unix, so a client's config survives a restart; **New token**
  replaces it. Off, nothing is written. 86 tools. Tests: `tests/host.rs`, `tests/stdio.rs`, `program.rs`,
  `ui/tests/editor/mcp_drive.test.js`.

- **A guard that cannot attack the player no longer walks to arrest it, and the Scripts panel can take the bounty-suspended
  byte from a save's flag word** (`73_wg_scripts.js` `targetAttackable`, `suspendedOf`, `readSave`;
  `cs-ghidra/archive/r48_crimes.md` 8; Morrowind.exe, MWSE's IDA names). The arrest walk's last step asks `isTargetAttackable`
  (0x5588f0) with the sneak test on: a walking NPC cannot follow a swimming target (unless it is within reach and in
  sight), and then the guard's state is combat, so it fights (the Preview now does). The sneak roll, the path check and
  the levitating-target height are not modeled (cs-ghidra/archive/r48_crimes.md 8.1). The player's byte (+0x668) is bit 0x400 of the player flag
  word that `MACP::save` and `load` write in a Morrowind save: nothing the program reads has it (OpenMW saves carry none), so
  `fromSave` applies it only when the engine sends a `pcflags` row.

- **The player's attack and kill are crimes now, seen by witnesses, as the game files them** (`73_wg_scripts.js`
  `commitCrime` / `crimeSeen`, `77_wg_ai.js` `CRIME_GMSTS`, `cs-ghidra/archive/r48_crimes.md`, `ui/tests/editor/crime_r48.test.js`;
  Morrowind.exe, MWSE's IDA names). A blow of the player's on an NPC whose group has no alert state yet (and when the
  player's group is not in the crime state) is an Attack: the victim always reacts, and when anything outside the player's
  group within fAlarmRadius (4096) sees the player, every NPC within that radius does too. Each witness adds a Fight and a
  disposition change worked out as `crimeWitnessed` does (the Alarm factor, the distance, the GMSTs), takes the arrest
  flag and the crime alert state, and then: an Alarm of 100 or more reports the bounty once for the crime (Attack 40,
  Killing 1000, a theft its value) and a guard fights at a bounty of 0 or 100 and over, else comes to arrest; any other
  witness takes its two changes back while its Fight is under 100, else attacks. A new crime clears the bounty-suspended
  byte. A Killing is filed for any blow or spell that kills a peaceful NPC (blamed on the player whoever struck) when its
  group's alert state is 0, 2 or none, and only those who see the player witness it. The kill gate now also sets OnMurder
  (it let state 3 through). The player's blow no longer overwrites a crime state of its own group with the aggressor's.
  Left out: theft, pickpocket, trespass, a werewolf's transformation and harmful spells' own crime (nothing drives them),
  the sneak roll, the report's one-frame delay, the faction expulsion and the vampire skips. The crime GMSTs are the exe's
  defaults (the engine does not send them yet). The read also settled what `crimeWitnessed`'s two actor fields are (the
  wronged actor first, the player second) and that the guard's own path uses iCrimeThreshold alone.

- **The program's profile and settings through the MCP server** (`wraithguard-mcp`, `wraithguard-toolkit`, PLAN
  merge-back step 7, done). `program_settings`: the viewer profile as the window has it (each setting's key, value,
  whether it can be changed, its kind and range or options), or with `area` setup the Setup page's fields, read only
  since no path comes from a model. `change_program_settings`: a write, refused unless writes are allowed. The dry run
  shows each change as from and to and gives a token over that plan, out-of-range values and words the control does
  not list are refused whole; the call with the token sets the window's own controls as a click would, so the page's
  listeners run and the page saves the profile itself: the server never writes the settings file. Language, theme,
  window state and the Setup page stay read only. `PrevSettings.applyKeys()` is now the one list of what a profile
  puts back through controls, with `setByKey` beside it. 81 tools. Tests: `program.rs`, `tests/host.rs`,
  `tests/stdio.rs`, `ui/tests/editor/mcp_settings.test.js`.

- **The Lua scan and Test in OpenMW through the MCP server** (`wraithguard-mcp`, `wraithguard-toolkit`, PLAN merge-back
  step 6, done). Three tools for the server the program hosts (the standalone one lists them and refuses, naming the
  Tools page's Claude card). `lua_scan`: the load order's OpenMW Lua scripts as the Editor's Lua scan lists them (path,
  flags, winning file, providers, interface, handlers), or with `what` findings its errors, warnings and notes; paged,
  `severity` and `path` filter. `test_setups`: the launch setups Test in OpenMW keeps and the one in use.
  `test_in_openmw`: the Editor's Test button, as a write because it starts a program: refused unless writes are
  allowed; the dry run starts nothing and says what would start (the OpenMW found, the cell on screen, the setup and its
  console script, the command line, what the queue carries) with a token; the call with the token starts OpenMW and
  answers once it has started. A changed cell, setup or queue is another token. No path comes from the model: where
  OpenMW is stays the Test button's one-time question. The Editor has a new link, `editTestPlan`, for the dry run, and
  `testRun` takes a callback so the page tells the server instead of asking. 79 tools. Tests: `buildjob.rs`,
  `program.rs`, `tests/host.rs`, `tests/stdio.rs`, `ui/tests/editor/mcp_bridge.test.js`.

- **Script and Lua charts through the MCP server** (`wraithguard-mcp`, PLAN merge-back step 6). `script_flowchart`: a
  script's control flow as the Editor's Flowchart draws it (Mermaid text), from the load order, the Editor's queued
  change or `text` given, in the standalone server too. `lua_chart`: an OpenMW Lua or Teal script's functions, its
  flowchart or its call graph, as the Editor's Lua panel draws them, from the program's own server. 76 tools.

- **Claude hears what the world plays** (`wraithguard-mcp`, `wraithguard-toolkit`, PLAN merge-back step 5). Four more
  tools for the server the program hosts, answered by the same commands the Preview plays from: `regions` (each
  region's name, map color and weather chances, or one region and the ambient sounds it plays, with their chances),
  `music` (a Music/ folder's tracks as OpenMW's playlists find them), `sound_file` (a sound or a track decoded: who
  supplies it, its format, length, peak and loudness, its waveform if asked) and `sound_records` (Sound records with
  the gain and distances OpenMW plays them at, and the load order's weather sound settings). A sound's path must be a
  data path under Sound/ or Music/ before the window sees it; lists are paged. The standalone server lists them and
  refuses, since the world they read is the one the program has loaded. 74 tools.

- **Claude sees the Cell Preview and the world map's heat** (`wraithguard-mcp`, `wraithguard-toolkit`, PLAN
  merge-back step 4). Two more tools for the server the program hosts: `preview_render` (the 3D view as the Preview
  draws it, of the cell open or one named first, without the selection's highlight unless asked) and `map_heat` (the
  cell picker's map of the whole world with its heat: mods, reference conflicts, land edits or one plugin's cells).
  Each answers as a PNG picture, read back from the page's own canvas (the saved views' capture and the map's own
  canvas) and scaled to `width` (at most 1920). The server checks the picture is a PNG of the size the window says
  before passing it on, and the map is left as it was, its heat and view not saved. The standalone server lists both
  and refuses them. 70 tools.

- **Claude sees and moves the program's window** (`wraithguard-mcp`, `wraithguard-toolkit`, PLAN merge-back step 3).
  The server the program hosts has two more tools: `gui_state` (the page open and the Tools page's tool, the cell in
  the Preview, the setup open, whether it is still loading, and the pages and tools it can open) and `gui_navigate`
  (open a page, a tool of the Tools page, a cell in the Preview or a record in the Editor, as the command palette
  does). Each request goes to the page as an event and is answered through one command, `mcp_gui_answer`; the server
  checks every argument first, the page checks them again, and a window that does not answer in 20 seconds is
  reported, not waited on. Only what the window shows changes, never a file, so read-only allows it. The standalone
  server lists both tools and refuses them, naming the Claude card. `wraithguard_mcp::gui::Bridge` is the server's
  end; `tests/host.rs` drives both tools through a stand-in window. 68 tools.

- **The program serves its setup to Claude** (`wraithguard-toolkit`, `wraithguard-mcp`, Static, 2026-12-19 and -20:
  "Build it"). The Tools page has a **Claude** card: **Start** serves the setup the Setup page has (the install, the
  rule files and your own rule file, the customizations TOML, the MOMW planner's inputs, the program's scan cache and
  the Editor's journal) at `http://127.0.0.1:PORT/mcp` from the program's own process, with a fresh token each start
  that never goes into a file, and shows the address, the setup and buttons that copy the `claude mcp add` line, a
  `.mcp.json` entry and the token. It is read-only unless **Allow the tools that write** is ticked before it starts;
  **Stop** ends it, and so does closing the program. The port and the switch are remembered. `--serve-mcp PORT`
  (with `--mcp-allow-write`) starts it with the program and prints the address and token on stderr. The server crate
  gains `wraithguard_mcp::host` (a `Config` from Setup's fields, the client lines, start and stop from a thread of
  their own) and `tests/host.rs`; the Tauri commands are `mcp_status`, `mcp_start` and `mcp_stop`.

- **The MCP server places new objects in a cell** (`wraithguard-mcp`, Static, 2026-12-18). `place_object` puts a
  reference to a record in a cell, as the Editor's Cell View does (position, turn in radians, scale; an exterior object
  goes in the square it stands in; persistent or not by its type), into the queue as one undo step; `edit_new_object`
  shows, changes or takes out a new object by the cell and uid it answers, which `pending_edits` now lists.
  `build_patch` writes them as the program's Build patch does, with the cell's plugins as masters.

- **The MCP server edits a plugin in place, and picks the patch's folder** (`wraithguard-mcp`, Static, 2026-12-18).
  `edit_plugin` chooses the plugin the Editor edits, as the Editor's *Edit a plugin* does (the Construction Set's
  active file): the Editor reads it last, and `build_patch` then writes the queue into it in place (`mode: inplace`,
  the default while one is chosen), as the program's Build patch does for one of the load order's own plugins: its
  other records stay byte for byte, `name.preedit.bak` keeps it as it was the first time, and its date is kept (a
  microsecond later), as the server's master tools keep theirs. A queue made editing another plugin moves only with
  `force`. `build_patch` also takes `folder`, one of the setup's data folders as `list_load_order` lists them (never a
  path of its own), for `Wraithguard Patch.esp`, as the Build patch panel offers each folder; the token covers it.

- **wraithguard-mcp, an MCP server for Claude and other assistants** (`viewer-shell/mcp`, its `README.md` and
  `PLAN.md`): a binary of its own beside `wraithguard`, spoken to over stdio, that reads one setup named when it
  starts (`--setup` an `openmw.cfg`, a `Morrowind.ini` or an MO2 folder, with `--rules`, `--exclude` and the MOMW
  planner's inputs). No tool takes a path, every list is paged (`offset`, `limit`, `next_offset`), stdout carries
  the protocol only, and plugin names, rule notes, record values and journal text are reported as data, never
  followed. It names itself to the client as `wraithguard-mcp` and its version. A tool that writes does so in two
  calls: a dry run that shows what would change and returns a confirm token, then the write with that token.
  - Load order and sort (phases 1 and 2a): `list_load_order` (content, groundcover, data folders, missing folders,
    archives, the cfg's warnings), `sort_plan` (the plain mlox sort, or the MOMW planner's when its inputs are
    given, computed and not written: who moves, biggest jumps first), `check_masters` (missing masters, masters
    loading late, header sizes, `.esm`/`.esp` flags), `explain_position` (one plugin's place now and in the plan,
    its masters and every rule that names it) and `lint_order` (the tes3lint-style checks).
  - Conflicts (phases 1 and 2b): `conflict_summary` (record conflicts, the busiest plugins, filtered by plugin or
    by type name or tag), `record_diff` (one conflicting record field by field across its plugins, with the
    conflict viewer's verdicts), `file_conflicts` (loose files two or more data folders provide, which copy loads
    and whether the copies differ) and `cell_coverage` (which plugins touch each cell, its ground and its path
    grid, most contested first).
  - Quests and backups (phase 2b): `journal_chains` (each quest's stages, their text, and the script and dialogue
    calls that set them, with the conditions around each) and `list_backups` (the backups beside the data folders,
    cfgs and rule files, listed and left alone).
  - Resources and prompts (phase 2b): the cfgs, the rule files and the last record and loose-file scan reports as
    MCP resources, and four starting prompts (`review_load_order`, `investigate_conflict`, `explain_plugin`,
    `trace_quest`).
  - The scans' cache is shared with the program: the server opens `wraithguard_scan_cache.sqlite3`, which the
    program keeps beside itself (`--cache` names another, `--no-cache` keeps the scans in memory). A plugin either
    one has read is a lookup for the other, a record's diff is a seek into its plugin, and each one's last scan
    report is the other's to read: a scan on the Conflicts page shows in the server's report resources for the same
    load order (`conflictcore::keycache::put_last` and `last`). The record scan reads the plugins and groundcover
    the Conflicts page reads, so the two scan the same load order.
  - Writing (phase 3): `apply_sort` writes the sorted order into the setup (an openmw.cfg's `content=` lines, a
    Morrowind.ini's `[Game Files]` and plugin dates, an MO2 profile's lists, or with `target: toml` the
    customizations TOML named by `--toml`), `restore_backup` copies one listed backup back (the original as it is
    copied first) and `append_user_rule` adds an `[Order]`, `[NearStart]` or `[NearEnd]` rule to the user's rule
    file (`--user-rules`). Without `confirm_token` each writes nothing and answers with every file's diff and a
    token; the token covers the arguments, what each file will hold and the size and modified time of every file
    touched, so a file changed since the dry run, other arguments or a token from an earlier run fail the write.
    The cores' own writers do the writing, so each file keeps its `.bak-YYYYMMDD-HHMMSS` copy, stamped in local
    time (the offset is read before the server starts its threads). `--read-only` refuses every write, its dry run and a merge's included.
  - Merges as tasks (phase 3): `merge_lands` (Merged Lands.esp) and `merge_objects` (Merged Objects.esp, or the
    leveled lists into multipatch.esp) run on a thread of their own and answer at once with a task number;
    `task_status` pages through what the merge says and gives its summary and, after a dry run, its token;
    `cancel_task` stops Merge Lands. One merge or write at a time. The CLI's counting allocator is installed, so
    Merge Lands says its peak memory.
  - Over HTTP (phase 4): a build with the `http` feature serves one warm process to several clients at once with
    `--http ADDR` (`http://ADDR/mcp`, streamable HTTP), so two Claude Code sessions share the load order, the scans
    and the merge tasks. A loopback address only; every request needs `Authorization: Bearer` with
    `WRAITHGUARD_MCP_TOKEN` (32 characters or more) or the fresh token printed on stderr at start; a browser's
    request (any `Origin`) and a foreign `Host` are refused. Read-only unless `--allow-write`. Claude Code's
    subagents already share their session's stdio server, so one session does not need it.
  - One writer per setup across servers: a write or merge also takes a lock file in the temp folder named for the
    setup, so a stdio and an HTTP server on one cfg never write it at once. The load order is read once into a
    snapshot every call and client shares, read again only when a cfg, data folder or plugin it came from changes.
  - The Editor (phase 5): `find_records` (records by id or field value, of one type or across every type),
    `record_view` (one record as the Editor shows it: the winner, every plugin that has it, each field's value,
    kind, choices and any queued change), `queue_edit` (one field of a record, or of several of one type, set or
    changed by an amount) and `revert_edit` (changes taken back) in the Editor's queue, `pending_edits` (the queue)
    and `build_patch` (the queue written as a patch plugin, as the Editor's Build patch writes it, where the
    program's Editor would put it, after a dry run and its token, as a task). The queue is the program's own
    journal (`wraithguard_patch_journal.json`, `--journal` or `--no-journal`), so a change queued on the program's
    Editor page shows in the server and one queued in the server shows there. Queuing writes no plugin; it still
    refuses in a read-only server.
  - Meshes (phase 5): `mesh_optimize` (the Tools page's Mesh optimizer: the load order's meshes, loose or in its
    archives, reordered for the graphics card where the gain reaches a threshold) and `mesh_check` (Check meshes:
    the faults exporters write, and which can be mended), each a task whose dry run lists what it found. With the
    token they write optimized or repaired copies into the folder named at start (`--optimize-out`,
    `--repair-out`), never into a mod, with the program's record of the run beside them. Measurements are kept in
    the shared scan cache, so a run in the program and one in the server measure a mesh once.
  - The Editor's undo and the master tools: `undo_edit` (the Editor's Undo, or Redo, over the shared queue,
    whichever side made the change; `pending_edits` now counts the steps), `remove_master` and `rename_master`
    (the Tools page's Remove Master and Rename Master, after a dry run that says what the plugin's header and
    placed objects become and a token). The plugin is copied once to `name.premaster.bak` and keeps its date, which
    is its place in a Morrowind.ini load order.
  - The Use Report and Verify: `record_uses` (every record that names one, each plugin's version apart) and
    `verify_edits` (the Editor's checks over the queue before a build, the files records name looked for in the
    data folders and archives). The server's Editor keeps the Use Report's index and its record cache beside the
    journal, as the program does, so the two share them.
  - The conflict patch: `take_version` (the Conflicts page's Use this record and Use this field) and
    `take_plugin_fields` (the plugin view's Merge fields: what a plugin could bring over, then the fields picked,
    queued wherever the winner differs). Both go into the Editor's shared queue, one undo step each, and no plugin
    is written until `build_patch`.
  - New and deleted records: `new_record` (the Editor's New and Copy) and `delete_record` (Delete record, and
    Undelete), into the shared queue. `record_view` now shows the value the queue gives a field beside the
    winner's, which it had left out.
  - A cell's placed objects: `cell_references` (each as the load order resolves it: who placed it, whose version
    stands, where, deleted or moved), `reference_view` and `queue_reference_edit` (the reference dialog: move,
    turn, scale, delete, own or lock one, into the shared queue). The Editor's session gives the cell's versions
    through `Session::cell_versions`, taken out of `find_ref`. The test fixture's hall has placed objects now.
  - The Tools page's file tools: `delete_backups` (Delete Backups, over what `list_backups` lists),
    `restore_plugin_dates` (a Morrowind.ini install's plugin dates put back as they were before the last sort set
    them) and `sync_master_sizes` (a plugin's master sizes set to the masters on disk, the plugin copied once to
    `name.masterfix.bak` and kept at its date), each a dry run first and then a token.
  - Warning rules: `append_warning_rule` writes a `[Note]`, `[Requires]`, `[Conflict]` or `[Patch]` rule to the
    user's rule file as the Load order page's rule maker does (refused with every reason when the guidelines
    refuse it), and the plain `sort_plan` lists the warning rules that fire, as the MOMW plan already did.
  - The Conflicts page's plugin view: `plugin_conflicts` judges one plugin's conflicting records (what each record
    is across the load order, and whether the plugin wins, loses or only repeats its master), and Export CSV is two
    resources, `wraithguard://report/records.csv` and `wraithguard://report/files.csv`.
  - The Tools page's save checker: `list_saves` lists the saves in the folder named at start (`--saves`), and
    `save_check` reports what one save was made with against the load order, or compares two saves of one character.
  - The Conflicts page's texture comparison and land surfaces: `texture_compare` judges a texture two folders provide
    and shows both copies and their difference as pictures, and `land_surfaces` gives a cell's ground in each plugin
    and under each Merge Lands strategy, with height maps. The texture reader moved out of viewcore into `imgcore`, a
    crate with no dependencies, so the server decodes textures as the viewer does.
  - The Tools page's tes3cmd: `tes3cmd` runs a built-in tes3cmd command on the plugins named, listing every record
    it would change on copies first, and `tes3cmd_undo` puts back what it changed, record by record. Flags that
    name a file or run a program are refused, and each plugin is backed up and keeps its date.
  - The Tools page's Merge to master: `merge_to_master` folds a plugin into its master, or a list of plugins into
    one master, as a task, writing the merged master as a new file beside the master after its dry run.
  - `merge_objects` takes the Tools page's options: the summons, fogbug and cellnames fixes, inclusive inventories,
    plugins left out, id filters and the merged plugin's file name.
  - `merge_lands` takes the Land page's options: plugins and cells left out, seam repair, the world maps, strict
    height steps and OpenMWMergedLands' own settings. `apply_sort` takes the Load order page's export options: a
    hand-adjusted order, disabled plugins and data folders, and `data=` lines sorted by load order.
  - The Land page's Merge Settings: `land_meta` and `land_meta_write` read and write a plugin's `.mergedlands.toml`
    (after a dry run, with a backup), and `land_merge_settings` shows where Merge Lands writes, what it leaves out
    by default and OpenMWMergedLands' own settings.
  - The Editor's group edits: `queue_reference_edits` queues changes to many placed objects (and new ones) as one
    step, as the Cell View does when a group is moved, turned or scaled together, and `undo_edit` takes it back whole.
  - Tools that put the others together: `setup_health` ranks what the masters, the sort, the lint, the conflicts,
    backups and the Editor's queue find in one list; `compile_script` checks a script or a result script with the
    program's compiler, by line, queuing nothing; `search_dialogue` finds responses by text with who may say them and
    their conditions; `take_snapshot` and `compare_snapshots` show what a sort, a merge or a change by hand moved; and
    `unused_records` lists the records nothing uses, from the Use Report's index.
  - The merges take the rest of their pages' options. `merge_lands` takes `model` (`load_order`, the default, or
    `masters`: what a plugin's change is measured against). `merge_objects` takes `types` (four-letter record tags in
    place of the default ones) and refuses an `out` that is a plugin Merge objects did not write (`merged_by_us`, by
    its header's description), since the merge leaves its own output out and would write over a plugin it never read.
    `merge_to_master` takes Merge to master's three options (`remove_deleted`, `apply_moved`, `keep_duplicates`),
    names the merged master `<master> (merged).esm` when `out` is not given, refuses an `out` that is one of the files
    being merged, keeps a file of that name already there as `name.bak-<stamp>`, and says when the plugins are merged
    in an order other than the load order's; the merged master is not added to the load order.
  - The mesh tools take the Tools page's filters: `mesh_optimize` takes `min_gain_percent` and `min_triangles`, both
    take `folder` (only the meshes under it) and `paths` (only these, as the dry run lists them), and `mesh_check`
    writes the meshes mended only by a guess when given `guesses` (its dry run says how many need it). `cancel_task`
    stops a mesh task at its next mesh (`nif_batch::STOP`): the copies written by then stay. An output folder that is
    one of the setup's data folders is refused unless it holds only what these tools write.
  - `build_patch` takes the Build patch panel's modes and its "Declare the plugins in between as masters": `mode` is
    `new`, `append` (the queue added to the patch that is there, the default when there is one), `replace` or
    `inplace`, and `new` over a file that is there gives no token and says to pass `append` or `replace`;
    `fill_masters` is the panel's option (not for `inplace`). The dry run says when the load order does not load the
    patch yet (add its `content=` line last), and the token covers the mode, so a token for one mode writes no other.
  - `tes3cmd_undo` works after the server restarts: each plugin a `tes3cmd` call writes gets a note beside its backup
    (`name.bak-<stamp>.tes3cmd.json`, with the plugin's name and a digest of what tes3cmd wrote; `t3_remember`), and a
    server started later undoes from the newest note whose backup is still there, as long as the plugin is still what
    that call wrote (else it refuses and points to `restore_backup`). A note that cannot be written is said, and the
    undo then lasts the run. `write.rs` test `the_undo_note_outlasts_the_run_and_follows_its_backup`.
  - Each tool tells the client whether it writes (MCP's tool annotations, `server.rs`): the tools that only read are
    marked read-only, those that write files destructive, the ones that only change the Editor's queue or append a
    rule are not, and only the three downloads below reach outside (`openWorldHint`), so a client can ask before a
    write and let a read through. The server's instructions name every tool that writes and say that a task has
    written nothing until `task_status` says `done`. `tests/stdio.rs` checks that exactly the writes are not read-only.
  - Starting the server (`main.rs` `parse`, `http::loopback`): `--version` prints its version; a missing `--setup` or
    an unknown argument ends it with status 2 and nothing on stdout; `--allow-write` without `--http` or with
    `--read-only`, and an `--http` address that is not a loopback one (a bare port is `127.0.0.1:PORT`; a host name
    such as `localhost` is not looked up, so it is refused too), are refused before anything starts. The `README.md`'s
    *Register it* gives the Claude Code command (stdio, and HTTP with the token header) and the Claude Desktop entry.
  - The four prompts check their arguments (`prompts.rs` `arg`): a required one left out is refused, and each must be
    one line of at most 200 characters with no backtick, since it goes into the prompt quoted. Every prompt ends by
    reminding the model that names, values and journal text from disk are data, and that the prompts only read.
  - The Load order page's downloads: `update_rules` (Update rules: the `mlox_base.txt` and `mlox_user.txt` among the
    `--rules` files, or in a `--rules` folder, downloaded from the mlox rules repository), `update_plugin_order_yml`
    (Sources: MOMW's `plugin-order.yml` over `--plugin-order-yml`, checked as MOMW's and at least 100 entries) and
    `fetch_data_paths` (a curated list's data paths from MOMW's cfg generator into `--data-paths-cache`, which the
    planner reads too; `list_name` or `--list-name`). **This is the one place the server reaches out**, and only to
    the sources the program uses (the same `MLOX_RULES_URL_TEMPLATE`, `MLOX_PLUGIN_ORDER_URL` and `MOMW_API_HOST`
    repoint them): https only, redirects held to it, 32 MB at most, and a download that is not the file it should be is
    said and never offered. The model names no URL and no path, and a list name must be a plain name. Each is two
    calls: the program's own flows (`ordercore::updates`) run on throwaway copies, the dry run shows the diff or "already
    up to date" and a token, and the call with the token downloads again and writes, keeping `.bak-<stamp>`, only if
    the bytes are the same.
  - Tests for the cases Static's test left out: `cancel_task` on a running Merge Lands (it stops at its next step and
    writes nothing, or the task had ended: the answer and the end agree whichever it was), on a Merge to master (it
    cannot stop part way and writes), and on a task that is unknown or has ended; and a total-conversion install with no
    Morrowind and an `.omwgame` as its game file, which loads first, has its dependents' masters pointed at it by
    `rename_master` and then answers the conflicts, the sort and a record's winner as any install does.
  - The server is a library as well as a binary (`wraithguard_mcp`), the first step to the program hosting it.
    The program's choice of its own folder (beside the program, else the per-user Gardenfell folder) moved from
    `viewcore::profiles` to `ordercore::appdir`, so the server and the program choose the same folder for the scan cache
    and the journal; the library also offers the loopback listener, the token and the server (`loopback::bind`,
    `serve_on`, `token`) for the program to host it, which it does not do yet (`TODO.md`).
  - The local checks run the server as CI does: `tools/build_and_check_rust.ps1` has an `mcp` step (the tests, plain and
    with `--features http`, and the release build) and runs clippy on `imgcore` and `mcp` (also with the feature), and
    `tools/apply_patch.ps1` runs `imgcore`'s tests.
  - The test fixture's cup is a real mesh and texture now (an eight-sided NIF written with the tes3 crate, an 8 x 8 DDS),
    so `mesh_check` reads it and `texture_compare` gives its size.
  - New dependencies, for anyone who builds from source: `rmcp` (the MCP SDK, with `rmcp-macros`) and what it brings
    (`tokio-macros`, `tokio-stream`, `sse-stream`, `futures`, `async-trait` and a few more; `Cargo.lock`). `tokio`,
    `ureq`, `hyper`, `schemars`, `sha2` and `time` were in the build already. Only `wraithguard-mcp` uses them: the
    program and the command line build with what they had.
  - Built and tested on every platform and put in each release package beside `wraithguard` (`build-app.yml`);
    CI runs its tests and clippy (`ci.yml`). `tests/stdio.rs` starts the real binary on small built setups and
    speaks JSON-RPC to it: every tool, the paging, the caches, a quest built with editcore's writer, two servers on
    one shared cache, each write with its dry run and refused tokens, both merges as tasks, and a check that stdout
    holds only protocol lines, and the Editor on the fixture (a queued field, the journal a second server reads, the
    patch built with its token and read back by the load order), and the mesh tools (copies written only into the
    folder named at start, a mesh with a UV flag left off repaired, no mod touched). `tests/fixture` is a small made-up install the tests copy and serve (a quest, two
    plugins in conflict over four records, land two plugins raise, differing and identical loose files), written
    by Wraithguard's own writers (`examples/make_fixture.rs`); Merge Lands writes on it. `tests/http.rs` does
    the same over HTTP with the `http` feature (the token, the refused `Origin` and `Host`, two clients on one
    read-only server, a merge with `--allow-write`), which CI and the release builds test and lint too.

### Changed (the Editor beside the Construction Set)

- **A cell is written with no header flags, as the Construction Set writes it** (`editcore` `plugin::cs_layout`,
  `cs-ghidra/archive/r41_cs.md` 1). The CS writes every cell it loaded from a file (every cell a patch overrides) with a
  header flags word of 0, and says a cell is deleted only with the `DELE` after its `NAME`; the Editor kept the
  deleted bit (0x20) in the header as well. The bit is dropped; the cell still reads back deleted from its `DELE`
  (the game, `tes3` and Gardenfell all read it there). A cell new to the patch goes through the CS's other writer
  (the 0x2420 mask), but a deleted new cell is not written at all (`Plan::only_own`) and no cell carries
  persistent or blocked, so 0 holds for both. Checked against the rest of r41's cell writer: `DELE` right after
  `NAME` was already so, and a patch's cell already carries only the references it changes (`cell_patch_record`),
  which is what the CS writes for a loaded cell. Left as it is: the CS's two special base objects it never writes
  (`DAT_006d5664/68`, not named in the notes). `plugin.rs` test `a_cell_is_written_with_no_header_flags`.
- **A region with no display name is written with its id as one** (`plugin::cs_layout`, `region_name`;
  `cs-ghidra/archive/r41_cs.md` 3, `cs-ghidra/archive/r42_cs.md` 4). The CS's region loader falls back to the id for an empty `FNAM`, so a region it
  re-saves always has one; the crate left `FNAM` out. The region writer was checked against r42 at the same time:
  `NAME`, `FNAM`, `WEAT` (10 bytes), `BNAM` when set, `CNAM`, then a 33-byte `SNAM` per sound (32-byte id, then the
  chance) is the crate's order already. A deleted region stays the stub (`NAME`, `DELE`): `SavePluginFile` reaches
  the stub for a form loaded from a file (r41 1), and the `DELE`-first branch of the region's own writer only runs
  for a live form, which is never deleted. Test `a_region_with_no_display_name_gets_its_id_as_one`.
- **Checked: renaming a record makes a copy** (`cs-ghidra/archive/r42_cs.md` 1, rename in place). The CS's rename in the Object Window
  asks "Create a new object?" and makes a copy under the new id, the old one staying. The Editor's Rename (the
  record dialog's) does the same through `editDuplicate`, and then also moves the uses to the copy (Search &
  Replace), which the CS does not; the old record stays in both. Nothing changed.

- **Fixed: a plugin with a reference that has `ZNAM` could not be opened in the Editor, and now opens and keeps it
  as it is** (`cs-ghidra/archive/r41_cs.md` 2, corrected). `ZNAM` is a one-byte (0) subrecord after a reference's `TNAM` and
  before its `DATA` or `DELE`, and both the Construction Set and Morrowind.exe disable the reference when they read it.
  It is a save's disabled flag: no CS control is known to set it (UESP: "may only be possible via scripting"), and
  greatness7, `tes3`'s maintainer, calls it .ess only. A plugin can still carry one. `tes3`, which `editcore` reads
  with, did not know the tag, so a strict read refused the cell (`Unexpected Tag: REFR::ZNAM`) and with it the plugin,
  and a lenient one dropped it. The Preview never had the problem: `gardenfell-g7` hands such a cell to Gardenfell's
  own reader (patches 0035, 0036). The fix is in our `tes3` fork (`Reference::disabled`, read from `ZNAM` and written
  back in the CS's place), so every crate that reads through the fork keeps the byte, merges included. Neither the
  Editor nor the MCP can set or clear it (`places::REF_FIELDS`, `REF_KINDS` and `build::REF_FIELDS` have 19 fields,
  without `disabled`; a change keeps the winning version's, and Make a copy as… places the copy's references
  without it). The Cell View greys such a reference and says "(ZNAM)" by its id, with a hint that it is a save's
  disabled flag (`editor_cell_refs` carries it as a flags column: rows `sssdddssu`). Verify warns of each reference the patch writes back with one: Morrowind.exe starts it disabled, and
  OpenMW's reader does not know the tag and stops reading the cell's references there (`verify::save_flag`). Tests
  `editcore/tests/disabled_refs.rs` (byte-identical write-back, a partial edit, a deleted reference), `verify.rs`
  `a_save_flag_on_a_reference_is_warned_of`, `cells_dom.test.js`.
- **Corrected: `ZNAM` is a save's disabled flag, not the Construction Set's "initially disabled"** (5.0.9's
  "Initially disabled references are left out" and "A cell the Construction Set saved with an "initially disabled"
  reference loads", below; `cs-ghidra/archive/r41_cs.md` 2). Both said the CS marks a reference initially disabled with
  `ZNAM`; no CS control is known to set it. What they did stands: the Preview still leaves such a reference out, as
  Morrowind.exe starts it disabled, and Gardenfell still reads and keeps it. Preview > Scene's switch is now **Hide
  ZNAM references (a save's disabled flag)** (the profile key stays `hide_initially_disabled`). The `tes3` fork keeps
  its read and write; the proposal to offer it upstream (`tes3-znam-for-g7.md`) is withdrawn, since `tes3` is meant
  for plugins, not saves.

- **A record dragged from the Object Window can be dropped on an edit dialog's list, as in the Construction Set**
  (`cs-ghidra/archive/r42_cs.md` 1, drag; `50_wg_editor_record.js` `dropList`, `dropOnList`; `51_wg_editor_ui.js` `fieldAt`). The CS
  adds dragged forms to the list of a Leveled, Container, NPC, Creature or Birthsign dialog, by kind: a leveled
  creature list takes NPCs, creatures and leveled creature lists; a leveled item list items; a container's, an NPC's or
  a creature's inventory items and leveled item lists; a birthsign's spells spells. The Editor took a drop only on a
  one-id field. Each of those lists now takes a drop: the record becomes a new entry at the end (a level or a count of
  1), sent as the list's Add sends it. A record of the wrong kind shows the not-allowed sign over the list, and is
  refused with a note of what the list takes. Test `record_drop.test.js`; the record dialog's golden files gain the
  list's `data-ldrop`. Checked at the same time: Use Info is the Editor's Use Report (`50_wg_editor_uses.js`).

- **A file dropped on the Object Window makes a record of the tab's type named after it, as in the Construction Set**
  (`cs-ghidra/archive/r42_cs.md` 1, WM_DROPFILES; `50_wg_editor_objects.js` `dropFiles`, `fileDropArm`). The CS's shortcut for
  dropping a mesh to make a static or an item: each file's base name (without folders or extension) becomes the id
  of a new record of the tab's type, on the tabs the CS takes files on (activators through creatures, and potions;
  not leveled lists, spells or enchantments). An id past 31 characters is refused ("Filename too long"), and so is
  one already taken; the last record made opens in its dialog. The record is blank, as the CS's default constructor
  leaves it: the notes do not say that the CS sets a dropped mesh as the model, so the Editor does not. The program
  reads the drop from the shell's file-drag events, as the Load order page does; a browser has no paths, so there it
  does nothing. Test `file_drop.test.js`.


- **Script Edit notes two more of the unpatched game's script bugs** (`editcore` `mwscript::check::game_bugs`,
  `cs-ghidra/archive/r37.md` 1, `cs-ghidra/archive/r39_settle.md` 9 c, the Code Patch's numbers from `cs-ghidra/archive/r34.md`). GetWeaponType with a lockpick or
  a probe in hand: the game reads the weapon's type byte from those records too, where it is the 25th character of the
  item's name, so it answers 0 (short blade) for any name of 24 characters or fewer (fix 158). GetLevel through a
  door's or a container's id: the unpatched game answers an actor's level only, and a lock's level is the Code Patch's
  (fix 120). Both are infos, like the other Code Patch notes. RaiseRank and LowerRank get no note: whether the
  unpatched game saves the change is still unsettled (`cs-ghidra/archive/r39_settle.md` 9 g says not to tell modders either way until the
  NPC reference's save writer is read). Checked, nothing changed: the Preview's GetSpellEffects already counts only a
  spell in force (abilities, diseases and curses from the record or AddSpell, and spells cast on the actor), not one
  the actor merely knows.

- **The Preview draws NoSorter shapes in tree order among themselves, not by texture** (`cs-ghidra/archive/r37.md` 4,
  `cs-ghidra/archive/r28.md` 2; `06_gl.js` `treeOrdered`, Gardenfell patch 0040). Morrowind.exe draws a blended NoSorter shape, and a
  blended shape under an off NiSortAdjustNode, at once where its walk of the mesh's tree reaches it. The Preview draws
  them after the solids (its own choice, kept: a pool's water after the pool's bottom) and went by texture among
  themselves; it now goes by each shape's place in a depth-first walk of its mesh. That place came only for shapes under
  a sort-adjust node (patch 0034); Gardenfell patch 0040 gives it to every shape, and the mesh payload carries it for a
  NoSorter shape as a mode-0 entry of its sort section (`preview::mesh_bytes`; an older page skips such entries). A
  group of several shapes (one texture, several meshes) takes the place of its first; shapes with the same place keep
  their texture order. Not checked by eye: there is no game data here. Tests: Gardenfell's
  `every_node_has_its_tree_order`, `preview.rs` `a_no_sorter_shape_carries_its_tree_order_with_mode_0`,
  `sort_adjust.test.js`.

- **A folder of replacement icons for the Editor, as the Construction Set extender's icon overrides** (Object
  Window menu, Icon folder…; `50_wg_editor_qmenu.js` `chooseIconDir`, commands.rs `icon_override`). The Editor draws
  an icon from the chosen folder before any data folder's: the folder holds what `Icons\` holds (`m\tx_sword.tga`
  for `Icons\m\tx_sword.tga`), found without case, a `.tga` or `.bmp` looked for as `.dds` first as the game looks
  (`cs-ghidra/archive/r19.md` 1), nothing outside the folder. It is a pref, kept between runs; "Stop using the icon folder"
  goes back to the data folders, and a change draws the open record's icon again. Only what the Editor draws: the
  game, the plugin and every check of the load order still see the data folders' own icons. An icon found nowhere
  still draws `Icons\Default Icon.tga`, as the game does. Not modeled: the game's own order between an archive and a
  loose file (the archive wins unless the loose file is newer; the Preview's data folders go as OpenMW's do).
  `texture_data` takes the folder as `icons`. Tests: `icon_override_tests`, `icon_dir.test.js`.

### Added (the Preview against the game: TODO's script sections, 2026-12-18)

- **The magic effects the game keeps on an actor are worked out in the Preview's fights** (`93_wg_magic.js`
  `WgMagic.land`, `frame`, `end`; `92_wg_combat.js` `effects`, `castChance`; `73_wg_scripts.js` `readScene`,
  `actorStep`; `commands.rs` `actor_magic_tables`). The game (`cs-ghidra/archive/r45_magic.md` 2 and 3): Swift Swim, Water
  Walking, Jump, Levitate, Slow Fall, Invisibility, Chameleon, Sanctuary, Paralyze and Silence are counters on the
  actor, each rolled once and taken back at expiry (a NoMagnitude one counts 1). Paralyze is resisted by Resist
  Paralysis and Silence by Resist Magicka, both as a chance; Silence makes the cast chance 0 and Paralyze stops the
  actor's actions. Charm raises an NPC's disposition, capped at 100. Command (118 creature, 119 NPC, never the player)
  needs a level at most the magnitude, and the target follows the caster until expiry. A Summon places the creature its
  GMST names (`sMagic<X>ID`) beside the caster, which it follows; it goes at expiry or at the caster's death. A Bound
  effect gives the GMST's item (Bound Gloves gives both gauntlets), cannot be recast while it runs, and Bound Helm and
  Bound Boots are refused a beast race. Dispel, Cure Common Disease, Cure Blight Disease and Remove Curse (0x4556c0)
  remove running spells of SPEL type 0, 3, 2 and 4, each spell on its own roll with all its effects (Dispel's chance
  is its magnitude, the cures' 100); the cures also take the affliction off the actor's spell list, and a blight with
  Corprus is spared. Cure Poison and Cure Paralyzation end every Poison or Paralyze, and a recast of the same spell by
  the same caster replaces the old one. Before, these were test switches (`setPlayerInvisible`, `setPlayerChameleon`)
  or ignored, and Dispel removed each effect of any cast spell, powers included, on a roll per effect. `scene_scripts`
  now sends `magic_ids` (effect id and GMST), `actor_beast` and `actor_afflictions`, and the bound weapons ride in
  `weapons`. `WgMagic.chameleon`, `invisible`, `unseen`, `sanctuary`, `paralyzed`, `silenced` and `has` are the
  queries the AI and the scripts read. `ui/tests/editor/magic.test.js`, and the Rust test
  `magic_tables_send_the_gmst_ids_the_beasts_and_the_afflictions`.
- **The Preview's walking body takes the game's fall rule, air control, Slow Fall, Water Walking and the player's own
  effects** (`71_wg_walk.js` `fall`, `land`, `speeds`, `eff`, `fatigueTerm`; `06_gl.js` `_walkStep`; `commands.rs`
  `MOVEMENT_GMSTS`). The game (`cs-ghidra/archive/r45_magic.md` 5.1-5.3): the fall is measured from where the body left the ground, not
  from the top of a jump, and a landing in water is not one; past fFallDamageDistanceMin, d = fall - 300 - 1.5 x
  Acrobatics - Jump, the damage is (fFallDistanceBase + fFallDistanceMult x d) x (fFallAcroBase + fFallAcroMult x
  (100 - Acrobatics)), the health lost is damage x (1 - 0.25 x the fatigue term), and the body is knocked down when
  Acrobatics x the fatigue term is under the damage. In the air the move is scaled by min(1, fJumpMoveBase +
  fJumpMoveMult x Acrobatics / 100), and Slow Fall scales the fall speed's gain by 1 - 0.5 x magnitude / 100. Before,
  the body had no fall cost, full air control and only its own Levitate, Jump and Swift Swim sliders. Now a fall shows
  a toast and a "Last fall" line in the panel, Slow Fall and Water Walking have sliders (Water Walking stands the body
  on the water), and a Levitate, Jump, Swift Swim, Slow Fall or Water Walking effect running on the player adds to
  them. `game_settings.move` sends the nine GMSTs. The walk part of `magic.test.js`.
- **GetStartingPos and GetStartingAngle follow Position, PositionCell and SetPos** (`73_wg_scripts.js` `startSet`,
  `_startAt`). In the game these three write the reference's stored placement, the block GetStartingPos/Angle read
  (`cs-ghidra/archive/r43_script.md` 2); Position also writes the Z rotation, wrapped into 0..2π, and keeps X and Y. The
  Preview always answered the record's placement; it now answers what was last written there, per reference. `SetPos x
  …` in a script with a local named `x` now moves along X: the parser read the local's value and moved nothing
  (`AXIS`: the first argument of SetPos, SetAngle, Move, MoveWorld, Rotate and RotateWorld stays an axis word, as the
  game's compiler keeps it). `scripts_stats.test.js`.
- **3D sounds in a global script are silent, loop sounds start only within 2048 units, and the VP forms play at their
  pitch** (`73_wg_scripts.js` `sound`, `playAt`, `loop`, `pitch`). In the game (cs-ghidra/archive/r43_script.md 2.3) PlaySound3D,
  PlaySound3DVP, PlayLoopSound3D and PlayLoopSound3DVP play nothing in a global script, which has no reference to play
  at; PlayLoopSound3D starts only while the player is closer than 2048 units, checked again on every call; the VP forms
  play at the pitch asked for, and PlaySound(3D)VP ignores the volume (the unpatched game; Code Patch fix 103) while
  PlayLoopSound3DVP honors it. The Preview played the first, started loops at any distance and ignored pitch. Now a
  global script's 3D sound is logged once and skipped, a loop out of range is logged and tried again on later calls,
  and the pitch sets the source's `playbackRate` (GetSoundPlaying's time is scaled by it). `scripts_stats.test.js`.
- **GetLevel and SetLevel** (`73_wg_scripts.js` `levelOf`; `commands.rs` `actor_effect_tables`, `actor_level`). The game
  reads the base record's level (vfunc +0x74, cs-ghidra/archive/r43_script.md 3), so SetLevel changes every reference of that NPC. The
  engine now sends each actor's level from NPDT (an NPC's, an auto-calculated NPC's and a creature's); the player's
  comes from Scripts → From a save, and is 1 without one. `scripts_stats.test.js`, and the check-commands test
  `levels_spells_in_force_and_every_effect_slot_are_sent`.
- **The attribute, skill and effect-slot families: 177 Get, Set and Mod functions** (`73_wg_scripts.js` `FAMILY`,
  `famGet`, `famSet`, `statsOf`, `effectSlot`; `92_wg_combat.js` `resist`; `commands.rs` `resist_slot`,
  `constant_resists`). In the game (cs-ghidra/archive/r43_script.md 3 and 5, cs-ghidra/archive/r40_combat.md 1.1) Get answers an attribute's or skill's
  current value, Set gives base and current the value, Mod adds to both with the base no lower than 0, and the effect
  slots are the actor's 24 floats, read and written directly (a value set is rounded to an integer). The Preview now
  keeps attributes and skills per actor from the record, and the fight and the walk read the same values; an
  auto-calculated NPC or the player gets the Preview's stand-in attributes and 0 skills, and a creature's 27 skills are
  0 (each logged once). The engine sends all 24 effect slots, not only the 13 resistances, from every ability, blight,
  disease and curse the actor and its race have; what a script sets adds to the fight's `resist`, and
  SetResistMagicka also counts against Burden and Drain Strength. None of the 177 ran before. `scripts_stats.test.js`.
- **GetEffect and GetSpellEffects answer for effects in force** (`73_wg_scripts.js` `effectOn`, `spellOn`,
  `inForceAdd`, `standIn`, `effectId`, `EFFECTS`; `92_wg_combat.js` the cast; `commands.rs` `actor_cspells`,
  `spell_fx`). In the game (`cs-ghidra/archive/r10.md` 2) GetEffect answers 1 for any entry of that effect in the actor's
  active-effect list, from any source, and GetSpellEffects when an entry's source is that spell; both answer 0 on
  anything but an NPC or creature. The engine now sends the spells of types 1-4 on each actor (its own and its race's)
  and every spell's effects with range and duration; a spell cast by a script (Cast, ExplodeSpell, a bolt that lands)
  or in a fight puts its Self, Touch and Target effects on the right actor for their duration, RemoveSpell ends them,
  and a fight's damage over time counts too. `WgMagic.has` (`93_wg_magic.js`) is asked first. GetEffect takes an
  `sEffect…` name or an index. Before, GetEffect was not run, and GetSpellEffects answered 1 for any spell the actor
  knew, or one cast on it in the last ten seconds. `scripts_stats.test.js`.
- **The hit roll takes the effect slots, the armor rating takes Shield, and a paralyzed target takes the knockdown
  damage** (`92_wg_combat.js` `hitChance`, `armorRating`, `damage`, the arrow hit). In the game (cs-ghidra/archive/r10.md 3) the
  attacker's term is Attack Bonus (slot 0) + the fatigue term × (skill + 0.2 Agility + 0.1 Luck) less its Blind (slot
  21); the defender's evasion is min(100, Sanctuary (slot 1)) + its fatigue term × (0.2 Agility + 0.1 Luck), and 0
  when it is down, has fatigue under 0 or has Paralysis (slot 22); Chameleon (11) and Invisibility (23) each take
  min(100, magnitude × fCombatInvisoMult); Shield (18) adds to the armor rating; and the blow is × fCombatKODamageMult
  on a target knocked down or paralyzed. The Preview's fight lacked these terms and doubled the damage only on a
  target that was down. `scripts_stats.test.js`.
- **Walks and runs play at the game's rate** (`77_wg_ai.js` `gameRate`, `rateKind`, `followRate`, `leadOf`,
  `playRate`; `92_wg_combat.js` `anim`; `commands.rs` `AI_GMSTS` gains `fWereWolfRunMult`). In the game (0x540a90,
  `cs-ghidra/archive/r44_anim.md` 1e, `cs-ghidra/archive/r9.md` 1) a locomotion group's rate is speed / its reference speed x the AI's speed
  scale, clamped 0..10; the speed is x 0.75 sideways and x fWereWolfRunMult for a werewolf's run; a follower's rate
  eases toward its leader's between 200 and 600 units; turns take the scale only in one mode, and the weapon groups have
  a rate of their own. The Preview's `playRate` was pace / the clip's speed, clamped 0.25..4, with no sidestep factor
  or follower ease, and a fighter's legs always at 1. Now the game's rules, with the clip's speed standing in for the
  reference (what writes the reference speeds is not found). `ai_walk_rates.test.js`; `ai_routes.test.js` now
  expects the clamp at 10.
- **An idle is chosen in the game's order, and a wanderer rolls once per AI tick** (`77_wg_ai.js` `chooseIdle`,
  `idleState`, `wanderTick`, `still`, `idle`; `73_wg_scripts.js` the wander case; `92_wg_combat.js` `anim`). The game
  (ChooseIdleGroup 0x53ded0, UpdateWanderTick 0x533f10, PickWanderIdle 0x533be0; `cs-ghidra/archive/r44_anim.md` 1b and 2): IdleCrossbow,
  then IdleSneak, IdleSwim and IdleSpell, then the wander idle's number or the drawn weapon's stance idle; a group the
  model lacks falls back to the plain number, then Idle; the wander roll is made every AI tick while no chosen idle
  plays, with no timer. The Preview waited 2-8 s at random and knew only Idle, Idle plus a stance and IdleSpell. Now
  the game's order, a wanderer in water plays IdleSwim, and the roll comes on the tick after an idle ends.
  `ai_rules.test.js`.
- **Head tracking takes the game's candidates** (`77_wg_ai.js` `headCan`, `hiddenFrom`, `headFrame`). In the game
  (0x56f4d0, `cs-ghidra/archive/r9.md` 3) actors that are dead or dying, cannot act (fatigue below 0, knocked down or out) or are
  paralysed take no part, and a target with Invisibility, or Chameleon of 75 or more, is not looked at, either way round.
  The Preview left out only the dead and always looked at the player. Now those rules, plus disabled actors.
  `ai_headframe.test.js`.
- **Group kinds, their text keys and release points, and the eye blink** (`viewcore/src/anim.rs` `GroupKind`,
  `group_kind`, `keys`, `releases`, `released_at`, `window`, `play_window`, `bad_notes`; `npc.rs` `is_beast`;
  `18_cellpreview.js` `WgBlink`; `10_preview.js` `ctrlTime`). The game (kind table 0x78b0a8, ParseAnimationTextKeys
  0x4c30f0, UpdateActorAnimation 0x46c860, the blink at 0x470780; `cs-ghidra/archive/r44_anim.md` 1d, 1g and 3b) has eight group kinds,
  each with its own key names and the keys where it gives its slot back; the eye stays open rand%300 x 0.01 + 2.0
  seconds, then the blink plays; beast races stand on base_animKnA. Before, a weapon, shield, pick or spell group
  without plain Start/Stop keys had no window, and the blink looped as its file had it. Now those groups are read by
  their kind's keys and an adopted NPC's face blinks on the game's clock. `npc.rs` already picked base_animKnA for a
  race with RADT flag 2; it is now tested. `anim.rs` `group_kinds_and_their_keys_are_the_game_s`,
  `a_weapon_group_without_start_and_stop_is_read_by_its_kind_s_keys`; `npc.rs` `a_beast_race_stands_on_base_anim_kna`;
  `anim_pool.test.js`.
- **The AI's pace takes sneaking, Swift Swim and flying, and it reads the player's Invisibility and Chameleon and an
  NPC's own disposition** (`77_wg_ai.js` `speeds`, `effect`, `flying`, `magic`, `playerStatus`, `playerUnseen`,
  `hiddenFrom`, `fightExtras`, `dispOf`, `askDisp`, `helloLine`; `73_wg_scripts.js` `actorsFrame`; `commands.rs`
  `AI_GMSTS` gains `fSneakSpeedMultiplier`, `fMinFlySpeed`, `fMaxFlySpeed`). The game (`cs-ghidra/archive/r9.md` 1): a sneaking NPC
  walks at x fSneakSpeedMultiplier and its run and swim follow from that walk; the swim is x (1 + Swift Swim / 100);
  the fly pace (0x5271f0) is (fMaxFlySpeed - fMinFlySpeed) x (Speed + Levitate) / 100 + fMinFlySpeed, x the
  encumbrance factor, and is tried before the swim. Every NPC record stores a disposition byte (`cs-ghidra/archive/r16.md` 1a), and
  Invisibility or Chameleon above 74 stops the greeting, the fight test and head tracking (1b). The Preview had none of
  these paces, took the player's status only from two test switches, and had no disposition term in the fight score.
  Now the three paces are in (a Flies creature or a levitating actor moves at its fly pace), the player's and actors'
  Invisibility, Chameleon, Levitate and Swift Swim come from `93_wg_magic.js` (joined with the switches), and an NPC's
  record disposition (through `lua_record`'s `baseDisposition`) feeds the fight and flee scores and the Hello filter
  when the Editor's view gives none. `ai_pace_disp.test.js`.
- **The Editor's land saving writes each landscape's land textures in its own plugin's numbers, the LTEX before the
  LAND, numbered from 0 as the Construction Set does** (`editcore/src/build.rs` `number_land_textures`, `LandSpace`;
  `places.rs` `own_land_textures`, `own_land_texture`, `new_land`, `set_land_textures`; `inplace.rs`). Morrowind.exe
  matches a VTEX value only against the LTEX records of the plugin that wrote it (`cs-ghidra/archive/r45_ltex.md`), and the CS
  numbers a saved file's LTEX records 0, 1, 2, ... in the order it writes them. Before, new land with a texture wore
  the master's number with no LTEX in the patch, painting a plugin edited in place renumbered from 0 over the plugin's
  own numbers, and a new LTEX went after the LAND that uses it. Now each texture a landscape wears is copied into the
  file as an LTEX ahead of its LAND; a new file numbers them from 0, and a file edited in place keeps its own numbers
  and adds new ones after them. `editcore/tests/inplace.rs`
  `new_land_brings_its_land_texture_numbered_from_zero_before_it`,
  `painting_in_place_keeps_the_plugins_numbers_and_writes_the_new_ltex_before_its_land`; the shared case "new cells and
  land" (`tests/fixtures/place_cases.json`) now expects the copied `grass` LTEX at index 0 before LAND (4, 4).
- **A later plugin's record for a cell reference finds its reference only in the cell being loaded, by its full id and
  then by the low 24 bits of its number** (Gardenfell patch 0038: `gardenfell-world` `world.rs` `in_cell`,
  `by_low_index`, `LoadOpts::ref_low_index`, `LoadStats::refs_low_index`). Morrowind.exe (0x4dcbb0, 0x4dd6a0;
  `cs-ghidra/archive/r44_cells.md` 2.2) searches only the cell's own lists, so a plugin's new reference whose number matches a
  master reference in that cell takes it over, and a reference a move put in the cell is not found. The Preview
  resolved by full id world-wide. The rule is on for a Morrowind.ini setup and off for an `openmw.cfg` one, since
  OpenMW keys by full id. `gardenfell-world/tests/wraithguard_cells.rs`, now run by CI with `ltex`.
- **A reference's XSCL is rounded to two decimals and clamped to 0.5-2.0, as the game keeps it**
  (`viewcore/src/rawrec.rs` `game_scale`, `world.rs` `game_scales`). The game's scale setter 0x4f0ea0 prints the scale
  with `%.2f`, reads it back and clamps it to 0.5-2.0, and the CS uses the same code (`cs-ghidra/archive/r44_cells.md` 2.1, `cs-ghidra/archive/r13.md` 1).
  The Preview drew 2.567 or 0.25 as written. `rawrec.rs` `a_reference_scale_is_two_decimals_within_half_and_double`;
  `viewcore/tests/ref_moves.rs`.
- **An interior's water is read as the game reads it: of WHGT and INTV the last one read wins, and a cell behaving like
  an exterior has the sea at 0** (Gardenfell patch 0039: `gardenfell-tes3` `esp.rs` `CellHeader::of`,
  `settle_water`; the merge in `gardenfell-world` `world.rs`; `viewcore/src/rawrec.rs`). Morrowind.exe reads the
  level only for a plain interior (0x4dcbb0), and for a 0x80 cell its loader forces the water bit on with the level at
  0 (0x4bd670; `cs-ghidra/archive/r44_cells.md` 1.2 and 3). Before, WHGT won whenever a record had both, a canton took its WHGT, and a
  quasi-exterior with its water bit clear had no water. `wraithguard_cells.rs`
  `of_whgt_and_intv_the_last_read_wins`, `a_room_behaving_like_an_exterior_has_water_at_zero`; `rawrec.rs`.
- **The Preview streams exterior cells as the game does, and that is the cells pill's new default** (`18_cellpreview.js`
  `GameStream`, `adjacentRings`, `adjacentSetting`, the camera in `_rebuildCellPreview`; `09_ui.js`, `19_settings.js`,
  `31_cellmap.js`, `11_events.js`, `02_body.html`; the key `preview.adjacent_game`). The game (0x486620, every frame;
  `cs-ghidra/archive/r44_cells.md` 1 and 5) keeps a fixed 3x3 about a centre cell, moves the centre only once the player is 1024 units
  into a neighbor, and within 2048 units of the centre cell's border loads, without drawing, the 5x5's outer cells on
  that side. The Preview loaded 0 to 3 rings about the chosen cell, "this cell only" by default. Now "as the game · 3x3,
  ring ahead" draws the 3x3, watches the eye (walking or flying) or the orbit pivot every 400 ms, loads the ring cells
  into the cell cache, and past the 1024-unit band picks the new centre and rebuilds through the pan path with the
  camera kept where it is; it does nothing in the mesh editor, in interiors or while a load is under way. The 0 to 3
  rings stay as manual choices; a profile that saved a number keeps it, and the pill's icon now resets to the game's
  rule. A first load draws 9 cells instead of 1. `ui/tests/editor/cell_stream.test.js`.
- **The Preview's weather changes as the game's does** (`25_sky.js` `step`, `roll`, `timerFires`, `regionState`,
  `startTransition`, `mix`, `at`; `06_gl.js`; "Weather changes" in `02_body.html`, `11_events.js`, `19_settings.js`;
  `viewcore/src/world.rs` `RegionDef.weather`, `weather.rs` `records_json`; `commands/sound.rs`). The game
  (`cs-ghidra/archive/r43_sky.md` 1): RollRegionWeatherFromChances 0x4812a0 checks `rand() % 100` against the running sum of a
  region's ten chance bytes, and a region whose chances total under 100 keeps its weather when the roll lands past the
  total; every region is rolled at start and again each time the timer passes the next change, [Weather] Hours Between
  Weather Changes (12) later; the weather follows the player's region, set at once with no current weather, otherwise
  faded in by StartWeatherTransition 0x441a10 from 0.01 by dt x the incoming weather's Transition Delta; colors, fog
  and Glare View blend linearly by the weights. The Preview showed the one weather picked. With the Weather changes
  switch on (saved in the profile as `weather_changes`) all of that runs, following the camera's exterior cell: the
  colors, the land fog, MGE's and
  OpenMW's fog and the clouds (a second layer faded in) blend across the change, the picker shows the weather now, and
  picking one sets the region's weather as ChangeWeather would. Off, the picked weather stands as before. The day count
  follows the hour slider across midnight from 0. `regions_list` sends each region's chances, and `atmosphere` sends
  the per-weather Transition Delta, wind and rain, thunder and storm keys, the moons' keys, Hours Between Weather
  Changes and Precip Gravity from Morrowind.ini or openmw.cfg. `ui/tests/editor/sky_weather_r43.test.js`; viewcore
  `weather_records_and_moons_come_from_the_ini_or_openmw_cfg`.
- **Masser and Secunda are in the sky** (`25_sky.js` `moons`, `moon`, `moonPhase`; `06_gl.js` the sky shader's
  `moonUV`). The game (cs-ghidra/archive/r43_sky.md 3, 0x43ce50): both moons run on one clock, stage = (days passed + 16) % 24, three days
  a phase; each rises at fmod(stage x Daily Increment, 24) and crosses 180 degrees in (Sunset - Sunrise) / Speed hours;
  its alpha is the hour fade times the horizon fade, at most Glare View, and its shadow disc is set by Early Fade Angle.
  The Preview had no moons. Now each is drawn as its phase's texture, its shadow hiding the stars behind it, from the
  ini's [Moons] values. The phase order (0 full, 4 new) is UESP's and OpenMW's; the notes do not give it.
  `sky_weather_r43.test.js`.
- **Rain comes from the weather record, with the game's thunder and the storms' alpha** (`25_sky.js` `rainParams`,
  `rainWanted`, `rainNow`, `thunder`, `strike`, `stormAlpha`; `44_wg_precip.js` `precipNow`, `_rainStep`;
  `43_wg_rain.js` `rainRate`; `28_particles.js`; `63_wg_sound.js`). The game: UpdateRainWeather 0x44ab50 wants
  floor((w - Rain Threshold) x Max Raindrops / (1 - Threshold)) drops and spawns (wanted - active) x dt / Rain
  Entrance Speed a second, with wind Speed x 8, capped at 70, tilting it by atan(wind x 0.02); while w is at least
  Thunder Threshold a strike comes when rand01 <= w x Frequency x dt x 0.2 (0x44c760), setting the flash to 1, decaying
  by Flash Decrement, with one of four sounds; ash and blight show from Storm Threshold with alpha (w - T) / (1 - T)
  (0x44ddb0, 0x44efb0). The Preview used OpenMW's constants (650 or 1350 drops, gravity 575), added flashes of
  1, 0.75, 0.5 and 0.25 together, and had no storm ramp. Now the game's rules, with rain and ripples weighted across a
  change. `sky_weather_r43.test.js`.
- **The star dome turns as the game's does, and the sun's glare is occluded** (`25_sky.js` `starRot`,
  `glareOcclusion`; `06_gl.js`). The game turns the dome by hour / 24 x π/2 plus fmod(days, 4) x 0.25 x 2π (0x440c80),
  and every third frame casts a ray 8000 units toward the sun, the fader moving about 4 a second, skipped underwater
  (0x440250). The Preview's stars drifted a quarter turn a day against the slider, and the glare was never hidden. Now
  the turn is absolute (no snap at midnight) and the glare is hidden by the scene's pickable objects (not the land).
  `sky_weather_r43.test.js`.
- **ChangeWeather sets that region's weather, and ModRegion, GetMasserPhase and GetSecundaPhase run**
  (`73_wg_scripts.js`; `25_sky.js` `changeWeather`, `modRegion`). The game's ChangeWeather (0x50c354, 0x4812f0) sets
  only that region's weather and changes the view only when the player is in it (`cs-ghidra/archive/r43_script.md` 2.2); ModRegion
  writes the ten chance bytes and rolls again at once. The Preview changed its one picker for any region and did not
  run ModRegion. Now ChangeWeather on another region is logged as not seen, and on the player's region fades in (with
  "Weather changes" on) or moves the picker (off); ModRegion writes the chances as bytes (300 becomes 44); the phase
  functions return 0-7. `sky_weather_r43.test.js`.
- **OpenMW's camera, input and console built-ins run in the Preview's Lua** (`viewcore/src/luarun.rs` `BUILTINS`;
  `luarun.lua` `openmw.camera`, `openmw.input`, `openmw.ui`, `__wg_step`; `74_wg_lua.js`, `75_wg_luaui.js` `setHud`).
  Before, `openmw.camera` answered fixed values with its modes misnumbered, input actions and triggers were empty
  stand-ins (`isActionPressed` always false, `bindAction` did nothing), `printToConsole` only logged, and the camera,
  input and console scripts were not run. Now the built-ins run (camera settings, input settings, playercontrols,
  camera.lua, actionbindings, smoothmovement, gamepadcontrols, playercontroller, and the console's player, global and
  local scripts). Input actions and triggers follow OpenMW's inputactions.cpp: each action is registered once with a
  type and default, bindings are worked out each frame in dependency order before the player scripts' onFrame (a cycle
  is refused), handlers are called on a change, a value read as the wrong type is refused, and triggers go through
  `activateTrigger`. Keys use OpenMW's default bindings (bindingsmanager.cpp) and SDL's key names; the mouse and game
  controllers read as untouched. `openmw.camera` uses OpenMW's mode numbers, keeps what a script sets (mode, angles,
  offsets, field of view, view distance) for scripts to read back, says once that the Preview's own view stays as it
  is, reads its pitch from the view, and works out `viewportToWorldVector` and `worldToViewportVector`. The console's
  lines (in OpenMW's colors), `setConsoleMode` and `setConsoleSelectedObject` go to a Lua console in the Scripts
  panel, and what is typed there reaches the player scripts' `onConsoleCommand`. `I.UI.setHudVisibility` hides or
  shows the scripts' HUD-layer elements. Player scripts get `onActive`, and `onInputAction` for a key OpenMW binds an
  action to by default; `openmw.input` has OpenMW's `CONTROLLER_AXIS` values and `isSuperPressed` reads the GUI keys,
  and `openmw.self.ATTACK_TYPE` holds OpenMW's values (it was empty). luarun.rs
  `input_actions_bind_and_trigger_as_openmw_does`, `camera_console_and_hud_reach_the_page`, and (with
  `WG_RESOURCES`) `openmw_camera_input_and_console_built_ins_run`; `ui/tests/editor/scripts_lua_console_vfx.test.js`.
- **openmw.animation's play options are read as OpenMW reads them, and the stretch, start point and crossfade are
  drawn** (`luarun.lua` `openmw.animation`; `73_wg_scripts.js` `playAnim`, `windowOf`, `setWindow`, `redraw`;
  `74_wg_lua.js`; `78_wg_animblend.js` `groupOf`). OpenMW (animationbindings.cpp): `playQueued` loops forever by
  default, and a negative speed or loop count is refused. Before, queued groups played once and `startKey`, `stopKey`
  and `startPoint` were ignored. Now `startPoint` starts the first loop that far in, `startKey` and `stopKey` play the
  stretch between those text keys on the actor's animation-pool links, and the crossfade on a live actor follows
  OpenMW's rule for `group:startKey`. An actor not drawn from its pool plays the whole group (said once per model and
  group); objects that are not live still change group at once. luarun.rs `animation_options_and_vfx_reach_the_page`;
  `scripts_lua_console_vfx.test.js`.
- **addVfx and world.vfx are drawn** (`luarun.lua` `addVfx`, `removeVfx`, `removeAllVfx`, `world.vfx.spawn` and
  `remove`; `74_wg_lua.js` `vfxAdd`, `vfxRemove`, `vfxFrame`). OpenMW (Animation::addEffect) does not add a looping
  effect twice with the same vfxId on the same bone, and removeVfx removes every effect with that id. Before, addVfx
  only said it is not drawn and world.vfx.spawn only logged. Now the model is placed like a script's PlaceAtMe under a
  model id of its own and drawn live by the scene's mesh, particle and controller code; one on an object moves with it,
  and none is sent back to the Lua as a scene object. A one-shot effect is taken down after 2 seconds, since the page
  cannot read how long its controllers run. `scripts_lua_console_vfx.test.js`.

### Added (the Preview's water, 2026-12-19)

- **Shore foam is a switch.** Scene's Water group has **Shore foam** (on by default, kept with the rest of a profile):
  the surf that washes up where the water is shallow, from the OpenMW Water Shader Extension. Off, the foam is not
  drawn and the shallows keep their caustics (one `uShoreFoam` uniform gates the foam block, and the caustics are not
  part of it).

### Added (the Preview's Lua API: TODO's Lua API section, 2026-12-19)

- **OpenMW: the module calls a global script reached that were only answered by type now do what OpenMW does**
  (`viewcore/src/luarun.lua`, all 39 of `WG_API_REPORT=1 cargo test -p viewcore every_documented`). `util.bitAnd`,
  `bitOr`, `bitXor` (any number of arguments) and `bitNot` on unsigned 32-bit integers; `util.box` from a transform or
  a center and half sizes, immutable, with its eight corners. `core.getGameDifficulty` is settings.cfg's
  `[Game] difficulty`; `core.quit` stops the Lua run. `world.getObjectsByRecordId` (in a world space if one is given),
  `world.getObjectsInRange`, `world.createRecord` with each type's `createRecordDraft` (a template's fields, then the
  ones given, under `generated:0x1`...; its type's `records` finds it and `createObject` places it as that type),
  `world.advanceTime` (the clock, the days, and the game timers waiting), `pause`/`unpause`/`getPausedTags`
  (simulation time and `onUpdate` stop while any tag pauses; player scripts' `onFrame` and real-time timers go on),
  `setSimulationTimeScale` and `setGameTimeScale` (kept, and used by the timers). `async:newRealTimeTimer` and
  `newUnsavableRealTimeTimer` run on the real clock. `storage.allGlobalSections` and `allPlayerSections`.
  `vfs.type` answers `file` or `closed file` for a handle. `openmw.debug`: the toggles are one state every script
  reads back; `toggleAI` takes the Preview's AI off every actor, `toggleMWScript` stops the Scripts panel's MWScript,
  `reloadLua` starts the Lua scripts again; god mode, collision, the render modes and the shaders are kept and said
  (OpenMW's `RENDER_MODE` and `NAV_MESH_RENDER_MODE` values). `openmw.postprocessing` loads `shaders/<name>.omwfx`
  from the data folders (its technique's description, version and author), keeps the chain and the uniforms, and says
  once that the Preview does not draw them. `openmw.menu` answers NoGame while the mods' menu scripts first run and
  Running after, and no saves. `interfaces.__index` is a metamethod, not a call, and is no longer counted.
- **OpenMW: the type tables and the player's packages are counted too, and their calls do what OpenMW does** (the
  test now checks `types.*`, without the ESM4 types, and `openmw.self`, `nearby`, `camera`, `input`, `ui` and
  `ambient` from a player script; 62 were only answered by type, none is now). `types.Lockable`, and Door and
  Container through it: lock level, `lock`/`unlock` (shared with MWScript's GetLocked, Lock and Unlock), key and trap
  spell. A teleport door's `destPosition`, `destRotation` and `destCell` (the scene's DODT), its state and
  `activateDoor`. A container's capacity (its record) and load (what is in it, by weight). Items' `itemData`
  (condition over the record's health, charge, soul), charge, soul gems' souls, on every item type. NPCs' factions
  (the record's primary faction and rank to begin with), ranks, reputation, expulsion, base disposition and werewolf
  state; the Player gets NPC's calls. The player's crime level, birthsign, topics and `journal()`. `types.BodyPart`.
  `self:isActive()`, `camera.getViewTransform()`, `nearby`/`world.getObjectByFormId` (an object's `id` finds it
  again), and `ui`'s cursor, `getElements`, `registerSettingsPage` and `removeSettingsPage`. Tests:
  `the_module_calls_do_what_openmw_does`, `the_type_tables_keep_what_scripts_change`.
- **MWSE: `tes3` on the Preview's scene** (`luarun.lua` `MW`). `tes3.getObject` answers for every kind of object the
  load order has, levelled lists, body parts, sounds, regions and globals included (`luarec.rs` reads those now too),
  with MWSE's names (`mesh`, `icon`, `objectType`, `capacity`, `chanceForNothing` and `list`...) and its links as
  objects (`sword.enchantment`, `npc.race`, `npc.faction`); a reference's `object` is that object, with what the
  reference carries. Inventories: `object.inventory` (stacks of object and count, `contains`, `findItemStack`),
  `tes3.getItemCount`, `addItem` and `removeItem`, which change the page's inventory too. Mobiles: a placed NPC's or
  creature's `mobile`, and `tes3.mobilePlayer`, with health, magicka and fatigue (the page's, and a change goes back
  to it), attributes and skills by name and index, `isDead`, `inCombat`, `level`, `encumbrance`; `tes3.setStatistic`
  and `modStatistic` by name, attribute or skill. `tes3.createReference` places an object (the page draws it, its
  scripts attach, `referenceActivated` is sent); `tes3.getCell` by id, grid or position, and
  `cell:iterateReferences(filter)`; `tes3.findGlobal`; `tes3.isKeyDown`. Events: `keyDown`, `keyUp` and `key` from the
  keys pressed over the Preview (by MWSE's scan codes, filtered by `keyCode`), `uiActivated` for the HUD's MenuMulti
  as the save loads, and `combatStarted` and `combatStopped` as an actor's fight begins and ends. An actor the page
  sends again keeps what only the scripts set (factions, disposition, statistics). Tests:
  `mwse_s_tes3_works_on_the_scene`, `levelled_lists_body_parts_sounds_and_globals`.
### Added (the Preview's fights against the game, 2026-12-20)

- **An NPC's arrow leads a moving target** (`92_wg_combat.js` `aim`, `track`). The unpatched game (0x572970,
  `cs-ghidra/archive/r40_combat.md` 3) aims an NPC's arrow, bolt or thrown weapon along its own facing, pitched at 0.7 of the
  target's height, when the target is within 512 units, moves at 1 unit a second or less (its speed x 1.25) or is
  within 1 unit of its movement goal; otherwise it leads along the target's movement toward that goal, across the ground
  only, with two time-of-flight guesses at the ammunition's speed x fProjectileMaxSpeed (fThrownWeaponMaxSpeed thrown),
  pitched at 0.7 or 1 of the height as the lead point is inside that range or not. The Preview shot straight at the
  target's position. Now the game's aim, with the target's route goal and its speed over the last frame.
  `combat.test.js`.
- **The heal choice takes cures, potions, summons and Bound items** (`92_wg_combat.js` `findSpell`, `hurts`,
  `utilityPick`, `summonPick`, `boundPick`, `potionPick`, `potionWith`, `drink`, `decide`; `viewcore` `npc.rs`
  `PotionDef`; `commands.rs` `potions`, `potion_all`). The unpatched ChooseCombatAction (cs-ghidra/archive/r40_combat.md 2.1-2.6) looks at
  potions first, on every decision, with no roll and no magicka: the most valuable ALCH it carries that is not already in
  force, for a Bound item, then Absorb, Fortify or Restore Health under half health, the same for Fatigue, a counter to a
  harmful effect on it, and Silence, Reflect or Resist Magicka against a target with a spell ready (summon potions never
  fire). In the 33% spell roll it also cures: for each effect on it with a visible damage over time (Fire, Shock, Frost,
  Drain and Damage Health, Poison) a spell from the counter table whose most is at least that effect's magnitude, an
  effect whose magnitude x duration is under 26 looked at only on a 25% roll. With no roll, it summons (102-116, when
  none of its own is out, cast from within 1024 units) and binds weapons and armor (120-125, 127-131). The Preview had
  only the health, fatigue and counter-buff spells. Now a potion is drunk (one bottle used, its effects applied) and the
  next step decides again (the unpatched game has no cooldown; the Code Patch's fix 24 adds one), and summons and Bound
  items land through `93_wg_magic.js`. The engine sends the potions the scene's actors carry (`potions`, `potion_all`),
  and `spell_all` and `potion_all` carry each effect's skill as a ninth column. `resist.test.js`; the Rust tests
  `potions_the_actors_carry_are_sent` and npc.rs `skills_abilities_and_the_clothing_flag_are_read`.
- **Absorb Attribute and Absorb Skill** (`92_wg_combat.js` `absorbStat`, `dotOff`, `effects`, `dotsFrame`;
  `93_wg_magic.js` `removeType`, `removeEffect`). In the game (0x4627f0, 0x462cc0; cs-ghidra/archive/r40_combat.md 5) one roll at the
  start, reduced by Resist Magicka: the target loses that much of the attribute or skill (floor 0), the caster, when it
  is an actor, gains it (no cap), and at the end the target gets it back (no higher than before) and the caster loses it
  (floor 0). The Preview did nothing for 85 and 89. Now the per-actor values (`statsOf`, `famSet`) change, so the
  fight, the walk and the scripts see it, and a Dispel or a cure gives it back. `resist.test.js`.
- **A fight between NPCs starts as the game starts one** (`73_wg_scripts.js` `struck`, `inCombat`, `hostile`,
  `allies`, `hurt`; `92_wg_combat.js` `effects`). In the game a weapon hit (0x556f40) or a harmful spell (0x516d90) is
  hostile only when the victim is already in the striker's enemy list (for the player, any non-ally), and then, if
  either is not yet fighting, AddHostilityBetweenGroups (cs-ghidra/archive/r40_combat.md 4.3) runs; a striker hitting its own ally leaves
  its group first. Before, every blow made the two sides hostile. Now a StartCombat on an NPC draws it in at the first
  blow, a victim already fighting keeps to its fight, a harmful spell draws the target in like a blow, an NPC that
  strikes its follower fights it alone, the player's followers join when the player is hit, and GetAttacked is set only
  by the player's side on an NPC. `combat.test.js`.
- **OnKnockout and OnMurder** (`73_wg_scripts.js` `fn`, `hurt`, `alertOf`, `alertSet`, `combatEnd`, `startcombat`;
  `92_wg_combat.js` `knockOut`). In the game these are bits on the reference, set by the event and cleared by the first
  reader (`cs-ghidra/archive/r39_settle.md` 7): OnKnockout as fatigue under 0 knocks the actor out, OnMurder when damage kills an
  NPC (never a creature) whose enemy list is empty or holds the player and whose group is not the aggressor's. Before,
  OnMurder was always 0 and OnKnockout answered only while the actor was down. The group's alert state (0 the
  assaulted side, 1 the aggressor's) is set by StartCombat and a hostile hit and cleared when the fight ends.
  `combat.test.js`.
- **An NPC's worn constant enchantments work beyond resistances while it fights** (`92_wg_combat.js` `enchApply`;
  `73_wg_scripts.js` `enemyAdd`, `combatEnd`; `commands.rs` `worn_enchant_fx`, `fight_enchant_fx`, `actor_ench_fx`,
  `constant_resists`; `npc.rs` `enchant_fx`). AddEnemy (0x52cf40) puts a non-player's worn constant-effect enchantments
  on and the fight's end (0x558720) takes them off (cs-ghidra/archive/r40_combat.md 1.2; fix 190 keeps them). The Preview modeled only
  their resistances, and only Resist and Weakness to Magicka from worn items. Now the resistance slots come from the
  whole ENCH record (a ring's Resist Fire, Chameleon or Sanctuary counts in the hit roll), and while the NPC fights it
  also gets Fortify and Drain Attribute and Skill, Fortify and Drain Health, Magicka and Fatigue, and `93_wg_magic.js`'s
  counters; the end of the fight takes back exactly what was changed. `resist.test.js`; the Rust test
  `worn_enchantments_and_creature_abilities_are_summed`.
- **The 1 s look chooses as the game's does: the guards' rule, the bounty confront and arrest walk, and a bystander
  stepping away** (`77_wg_ai.js` `look`, `fightFor`, `alarmScore`, `avoidScore`, `fightExtras`, `inCombat`;
  `73_wg_scripts.js` `react`, `alertSet`, `alertOf`, `bounty`, `nearFighter`, the arrest and step-away walks,
  `SetPCCrimeLevel`, `ModPCCrimeLevel`, `PayFine`, `GetPCCrimeLevel`; Scripts panel "Player bounty"). The game
  (`cs-ghidra/archive/r42_fight.md` 1.2-1.4, 0x530750): the candidates are the player and every actor outside the scanner's ally
  group within 7168, scored as avoid, fight, confront, the last at or above 100 and the best winning. A guard scores 100
  only against a target in combat that is a creature whose group struck first (alert 1) and is alone in it, a werewolf,
  or the player as a known werewolf. An NPC with Alarm that sees the player with a bounty of at least iCrimeThreshold
  scores Alarm + 0.1 x the bounty: at iCrimeThresholdMultiplier x iCrimeThreshold (1000) or more both sides turn
  hostile, below it the NPC walks up to the player to arrest (mode 9). An actor not in combat whose idle flag is clear
  scores 100 against a seen fighter within 640 whose enemy list it is not in, and walks away from the nearest one
  (mode 4); the end of its own fight sets the flag. A fight on the player's side is one-sided (the alert state and
  GetAttacked); any other makes both groups hostile. Before, the guard rule fired without the in-combat test, there was
  no bounty (SetPCCrimeLevel did nothing) and the look only joined allies' fights and started fights on the player.
  The arrest dialogue itself is the game's: the NPC stands by the player until the bounty is under 100.
  `ui/tests/editor/fight_r42.test.js`; `ai_r16.test.js` and `ai_r27.test.js` updated.
- **A werewolf player makes NPCs flee** (`77_wg_ai.js` `fleeScore`, `wolfFlee`, `fleeWins`, `playerKnownWerewolf`,
  `playerWerewolf`; Scripts panel "Player werewolf"). The game (cs-ghidra/archive/r42_fight.md 2.1-2.2, cs-ghidra/archive/r16.md 1c): an NPC below
  iWereWolfLevelToAttack (20) facing a werewolf takes iWereWolfFleeMod (100) as its flee value when Flee is under 100,
  and a flee score strictly above 100 wins even over the weapon and spell scores while the player is a known werewolf
  (`PCKnownWerewolf`; NPCs only) or in werewolf form. Before, werewolves were left out of the flee. The Preview has no
  transformation, so a test switch stands in for the form. `fight_r42.test.js`.
- **The player keeps an enemy list, and a hunted actor with no foe of its own runs from the player**
  (`73_wg_scripts.js` `hostile`, `pcFoeAdd`, `pcFighting`, `huntedBy`, `retarget`). In the game (cs-ghidra/archive/r42_fight.md 2.4 c,
  0x54a7a0) an actor with no valid enemy left that the player, in combat, still lists takes the player as its target
  and flees (Flee 0 drops the flee); AddHostilityBetweenGroups covers the player's group. Before, the player had no list
  and a blow on the player made nobody hostile. Now its followers join, the hunted actor runs, and its fight ends once
  the player no longer lists it. `fight_r42.test.js`.
- **The 3 s pulse casts the situational buffs** (`92_wg_combat.js` `situationalPick`, `gameMode`;
  `73_wg_scripts.js` `actorStep`). When the game's pulse re-decides a fighter already in a mode (cs-ghidra/archive/r42_fight.md 4,
  cs-ghidra/archive/r40_combat.md 2.4, 0x538240), the 33% spell roll also looks for: with a weapon, bare hands or a Touch spell, Levitate
  when it cannot fly and its target stands more than 128 higher or flies, then Sanctuary, then Shield; with a bow or a
  Target spell, Chameleon; fleeing, Invisibility, then Chameleon (cost x cast chance, affordable, not in force, a tie to
  the later). Before, the pulse only cleared the mode and Shield landed nothing. Now the actor readies the buff (a
  fleer stops to cast it), and Shield adds to effect slot 18, which the armor rating reads. `fight_r42.test.js`.
- **Code Patch switches for fixes 24, 96, 134 and 192, and "Follow the Code Patch's record"** (`19_wg_codepatch.js`
  `FIXES`, `fromRecord`; `92_wg_combat.js` `reach`, `fleeClear`, `potionPick`, `drink`; `73_wg_scripts.js` the
  AIActivate package, `areaActors`; `13_mo2.js`; `commands.rs` `mcpApplied`). From `cs-ghidra/archive/r40_mcp_b.md`, each off
  by default (the unpatched game): 96, a weapon's reach under 1 counts as it is (unpatched: as 1; GetAttackReach
  0x5584c0); 134, a flee stands at fFleeDistance whatever the foe fights with (unpatched: just out of the foe's melee
  reach, never from a bow or a spell; 0x549da0), and an AIActivate package ends once it has activated (unpatched: it
  stays in force, GetAIPackageDone 0; 0x536480); 192, a spell's area also reaches actors knocked down or out
  (unpatched: only those that can act; 0x5702b0); 24, an NPC waits between two potions and drinks Restore or Fortify
  Magicka under half magicka (unpatched: a potion at every decision, health and fatigue kinds only; the gap's clock
  unit is not read, the Preview takes 6 seconds). AIActivate now activates within 128 units, the game's distance.
  "Follow the Code Patch's record" (off by default) sets every switch at each connect to what the Code Patch's own
  record beside Morrowind.exe (`mcpatch\installed`) says it applied: the switches' numbers are the Code Patch's own
  feature numbers, which its record keeps. The connect result carries `mcpApplied`, and the log says how many switches
  changed. `ui/tests/editor/codepatch.test.js`.
- **PositionCell checks the cell, Rotate wraps, RotateWorld turns about the world axis, and SkipAnim holds the pose**
  (`73_wg_scripts.js` `positioncell`, `ownCellNamed`, `rotate`, `rotateworld`, `turnWorld`, `getangle`, `skipanim`;
  the audit's F-03 to F-05). The game (`cs-ghidra/archive/r43_script.md` 2.2; MWSE's IDA names `op_PositionCell` 0x5063b3,
  `ScriptHelpers::relocateReference` 0x50edd0, `op_RotateWorld` 0x506ac4, `ActorAnimationData::setSkipAnim` 0x46c850):
  PositionCell's destination is the reference's own cell when the name is its cell's, else the interior of that name,
  and with neither it does nothing; Rotate adds to the stored rotation and wraps it into 0..2π; RotateWorld turns the
  drawn orientation about the world axis and leaves the stored angles, which GetAngle reads and Rotate and SetAngle
  build from; SkipAnim keeps the reference's animation from advancing that frame. The Preview moved the object
  whatever the cell name, treated RotateWorld as Rotate without the wrap, and did nothing for SkipAnim. Now an unknown
  cell name only warns, another interior takes the object out of the scene (GetDisabled stays 0), the two rotations
  follow the game, and SkipAnim puts a pooled actor's animation clocks back by the frame's time.
  `ui/tests/editor/scripts_r43.test.js`.
- **TODO's open animation, magic and weather questions checked against MWSE's IDA names** (`cs-ghidra/archive/r47_mwse_ida.md`,
  from the IDA export of MWSE's Morrowind.exe database). The animation reference speeds (+0x3aa, one table per group,
  which r44's separate walk and swim fields are entries of) are written by `calcRootMovement` 0x46fd80 from the NIF's
  root travel between two text-key times; the blink and talk times are the head mesh's "Blink Start"/"Blink Stop" and
  "Talk Start"/"Talk Stop" keys (r44 had +0x2f8 as a blink time); head tracking eases from target to current angles;
  the unread magic effects, the snow and blizzard updates, Cloud Speed's consumer and the jump's G are placed by name.
  The AI tick rate is not in the export. TODO's items point to the note.

- **OnPCHitMe and the player's friendly-fire count** (`73_wg_scripts.js` `struck`, `hostile`, `pcHitMe`, `combatEnd`).
  In the game (`cs-ghidra/archive/r40_combat.md` 4.3, `cs-ghidra/archive/r39_settle.md`, 0x556320 and the gate 0x556ed0) a member of either side
  whose script has a local short OnPCHitMe, when the other side is the player, has it set to 1 instead of joining the
  fight; and the player striking a member of its own group is let off three times (the victim's +0x36e count) and
  turns it hostile on the fourth, the count cleared when the victim's fight ends. The Preview had neither. The
  Preview's player strikes only through a script's Cast or ExplodeSpell: a harmful effect a script's spell lands
  (Burden, Drain Strength, the ones `castSpell` works out) is now a hit through the same gate as a fight's spell
  (0x516d90), so the player's `Cast` on an NPC that is no ally starts its fight, and these blows follow both rules.
  `combat.test.js`, `ai_r27.test.js`.

- **Scripts → From a save reads the player's bounty** (`toolscore/src/save.rs` `game_state`, `GameState::bounty`;
  `commands.rs` `dialogue_state_from_save`'s `bounty` table; `73_wg_scripts.js` `readSave`, `fromSave`). OpenMW keeps
  the player's bounty in the save's `PLAY` record, in the NPC stats after the skills and `WOLF` (`BOUN`, an int:
  `ESM::NpcStats`). Before, a save's bounty was not read, so GetPCCrimeLevel, the guards' bounty confront and the arrest
  walk started from 0 or the Scripts panel's field. Now the save's bounty fills the "Player bounty" field. save.rs
  `the_game_state_a_save_holds`; `scripts_r43.test.js`.

- **The Attack voice, and Code Patch fix 119 for creatures** (`77_wg_ai.js` `attackVoice`, `voiceLine`; `73_wg_scripts.js`
  `enemyAdd`; `92_wg_combat.js` `swingStart`; `19_wg_codepatch.js`). In the game (`cs-ghidra/archive/r40_mcp_b.md` fix 119)
  AddEnemy (0x530470) and the swing's start (0x5411c0, at a target that is no creature) have an NPC say a line of the
  Voice topic Attack; the Code Patch's fix 119 lets every actor but the player speak them. The Preview spoke no attack
  lines. Now an NPC says the first Attack line that passes its filters (read through the Editor's links, as the Hello
  voice is) as it takes a new enemy and as it swings, and with the new switch "Creature voiceover (119)" on, a creature
  says a line made for it by id. How often the game picks a line (0x528f80) is not read: the Preview speaks when the
  actor is not already speaking. `hello_voice.test.js`.

### Fixed (the Preview's fights, 2026-12-20)

- **A later plugin deleting a spell takes it out of the fights' spell table, and deleting a creature no longer does**
  (`viewcore/src/npc.rs` `NpcTables::merge`). `spells` (what actors cast in a fight) is keyed by SPEL id, but the
  deletion was filed under CREA: a deleted SPEL stayed castable, and a deleted creature took away any spell that
  happened to share its id. The npc.rs test `skills_abilities_and_the_clothing_flag_are_read` now checks both (it fails
  on the old code).

## 5.0.9

### Fixed

- **A folder dropped on the Load order page after the sort kept its place in openmw.cfg but not in the
  customizations TOML** (`ordercore/src/export.rs` `cfg_segments`). Export looked each `data=` row up in the plan;
  a row the plan did not have (a mod folder dropped in after the sort) was answered as `false, None`: not new, no
  path. The cfg still got the line, but the TOML only gets an insert for rows that are new or already declared, so
  the plugin's insert was written and its folder's was not. The next Sort read the TOML, the folder was gone, and
  the openmw.cfg Export then wrote held the plugin's `content=` line with no folder to find it in (Static,
  2026-12-09: six plugins, 690 `content=` lines and 618 merged; the cfg's 1247 `data=` lines were the same before
  and after). A row the plan does not have is the person's now: new, with the path it names, so it is written into
  the TOML as an insert like any other. `plan_cases.rs` has two new tests: the dropped folder in the written TOML
  (it fails on the old code), and every shared plan case keeping every `data=` line through Export.

- **The Editor's "read the load order again" left the Cell section empty** (`13_mo2.js` `reopenInstall`;
  `50_wg_editor_build.js`, `50_wg_editor_record.js`, `59_wg_loadorder.js`). A connect stands the cell side down
  (`unloadForSwitch` hides the cell controls and forgets the cell) and the start puts it back after its own connect, but
  the two Editor reconnects (the reload button after Build patch, and the question after the plugin being edited
  changes) did not, so the Cell section was empty until the program was restarted. The restore the Load order
  page's preview had (the mode handler, the coverage, the cell that was open) is now one helper, `reopenInstall`, and
  all three reconnects use it; the Editor's leaves the cell picker closed when no cell was open, its page is in
  front. `reopen_install.test.js` (new) fails without it.

- **NPCs slid at the game's own speeds: a walk mesh for every pace** (`77_wg_ai.js` `playRate`, `loop`, `standIn`,
  `upgrade`; `73_wg_scripts.js` `warm`, `nextWarm`, `releaseStandIns`, `warmDone`). Since the actors moved at the speeds
  of `cs-ghidra/archive/r9.md` (Speed, and the race's weight as `cs-ghidra/archive/r33.md` has it) each had a pace of its own, and a walk is played at
  its pace over the clip's velocity, to two decimals: each rate a mesh of its own, built. A town's paces (195 to 285
  units a second against a 120 clip) asked for 76 of them, built three at a time, and an actor waited where it stood for
  its own (a minute at most) and then glided in its idle pose. Now: the rate is in steps of 0.05 (16 meshes for that
  town; the feet within 2.5% of a stride); an actor whose own rate is not built walks at once on the nearest built
  rate of its model (`standIn`) and takes its own over when it is in (one hop in the stride; asked for once, `upgrade`);
  the actors nearest the player are built first; and the queue says what it took ("AI: walk meshes ready for N actors:
  R distinct rates, S started on a neighbouring rate ..., in T s"). The first of a model still builds its own before it
  walks. Runs are not warmed ahead (no one runs until a fight or a flight): the first run of a model builds on demand,
  the rest take its rate. Animations were already swapped on a live actor alone (`previewSwapActor`), not by drawing the
  scene again. `ai_walk_rates.test.js` (new): the rates, the stand-in, the upgrade, nearest first, the release and the
  line (each broken on purpose to see it fail); `ai_routes.test.js` unchanged.

- **NPCs slid while the animation blended** (`73_wg_scripts.js` `go`, `fades`, `actorStep`). A change of animation is
  eased over the rule's duration (`78_wg_animblend.js`: OpenMW's 0.25 s `sineOut` unless the load order says otherwise),
  but the body did not follow it: its pace rose in a straight line over 0.2 s and fell from full to nothing the instant it
  arrived, while the legs blended from the idle to the walk and back. A body that moves faster or slower than its legs
  show slid - at each start, and at each stop, of every wanderer. With blending on, the pace now follows the blend:
  from still by the rule's own easing and duration for the idle-to-walk change, and, coming in, it falls to rest over the
  walk-to-idle rule's duration - from where that stops it at the point (half the pace times the duration before it, less
  its arrival distance, never under 12 units a second) - while the AI plays the idle that blend runs into (`_settle`).
  Blending off, or no rule: the plain ramp and the dead stop as before. Walk and run alike. `ai_walk_rates.test.js`:
  the pace at 8 frames against the easing, the point where it begins to settle, a pace that only falls, an arrival
  within the blend's length and at the point, and blending off (each part broken on purpose to see it fail).

- **Every NPC stood for a minute, then glided** (`73_wg_scripts.js` `warm`, `warming`, `warmState`, `warmProgress`;
  `79_wg_actorinfo.js`). A recording of Seyda Neen (the Actors list at 30 s: nearly every wanderer "moved 0") shows
  Fargoth, the nearest, labelled "waiting for its walk mesh" for the best part of a minute, then "loading" and
  walking in his idle pose until the mesh came in ten seconds later. Three causes in the hold: its minute was counted from
  when the AI took the actor up, before the scene was live, so a long scene build used it up before the queue had begun; it
  held every actor of the cell ring, however far, and the far ones took queue places while the near ones waited; and only
  three meshes were built at once, where the burst of ~30 built on demand when the hold ran out took about ten seconds.
  Now the minute is counted from the actor's place in the queue; an actor farther than 3000 units from the camera is not held
  (it cannot be seen glide); and six are built at once, the nearest first. While the queue works a line says every 10
  seconds how many are built, how long they take on average and the slowest ("AI: walk meshes: 12 of 30 built, 14
  waiting, 4 building (each takes 3.1 s on average, the slowest 8.4 s: fargoth)"), and the Actor info's "waiting
  for its walk mesh" says where it stands: building for N s, queued with N waiting, or not drawn live yet. If the line
  shows long builds, the cost is in the engine's mesh build and not the queue. `ai_walk_rates.test.js` holds the timer,
  the range, the state and the line (the first two broken on purpose to see them fail).

### Added

- **The Actor info says why an actor that moves is not walking** (`79_wg_actorinfo.js` `lines`). A walker that glides in
  its idle (a recording of Seyda Neen showed one turn and cross the square with its legs still) had nothing on its
  label to say why. When an actor moves but its walk (or run) is not the animation playing, the label's last line now
  says which of four it is: a script is playing a group on it (the AI leaves it alone), its model has no such group (not
  asked again), it is farther than the AI's reach from the camera, or the walk has not started yet. `actorinfo.test.js`
  holds each (one broken on purpose to see it fail).
- **A bolt is drawn as the game's own effect mesh** (`73_wg_scripts.js` `boltMesh`, `boltRot`, `boltMeshFree`,
  `drawBolts`; `cs-ghidra/archive/r30.md`). The bolt was lines in the effect's color. It is now the static the spell's effect
  names as its bolt (MGEF BVFX; `VFX_DefaultBolt` when none, as OpenMW has it), moved to the head of the bolt and
  turned so the model's +Y points along its flight. The renderer moves an object in place only once it is drawn live and
  a new one takes a scene build, so each model has a pool of at most 3 objects the page placed, parked far below the
  world, that a bolt takes and gives back; the first bolt of a model is drawn as lines until one is live, and a model
  the scene has no static for stays lines. The mesh's own particles move with it. The game's hit and area effects and
  the bolt's light are not drawn. `scripts_bolt.test.js`: the orientation for eight directions, the pool asking
  for an object, the move to the head, no lines for a bolt with a mesh, a second bolt asking for another, the object
  parked and reused, the default model, and the bolt objects not counted as walls (broken on purpose to see it fail).
- **A bolt stops at walls and objects** (`commands.rs` `scene_bolt_ray`, `bolt_cast`; `73_wg_scripts.js` `wallAhead`,
  `wallCandidates`; `cs-ghidra/archive/r30.md`). A bolt flew through everything but actors and the ground. At the launch the page
  now sends the program the segment to the bolt's range and the renderer's objects whose box it crosses (nearest 64,
  not the caster's or an actors'); the program places their collision shapes (the ones `nearby.castRay` and first
  person use) and, outside, the land, on a collider of its own (the Lua's exists only while OpenMW Lua runs), and
  answers the distance to the first hit. The bolt stops there; an answer that comes after it has flown past ends it at the
  wall at once, and a failed question is no wall. An actor in front of a wall is still hit first. Doors count as walls
  as the renderer has them; the water is not hit; a thing that moves after the launch is as it was then. The log says
  "hit an object (key)" or "hit the land". Tests: `commands.rs` (`bolt_cast`: the nearer wall, a miss beside and short,
  no actor shapes) and `scripts_bolt.test.js` (the objects sent, the wall, an actor in front, a late answer, the land,
  a failed question, an interior with nothing to ask).
- **A Cast's bolt: a Target-range effect flies and can miss** (`73_wg_scripts.js` `launchBolt`, `boltsFrame`,
  `endBolt`, `drawBolts`; `viewcore/npc.rs` `Bolt`, `spell_target`, `mgef`; `commands.rs` `spell_bolts`;
  `cs-ghidra/archive/r30.md` 1, the TODO's last Ghidra item). The game launches a projectile for a Target effect and the effect
  lands on whatever the bolt hits, not on the actor the script named; the Preview landed it on the named actor at once.
  A Cast whose spell has a Target effect (any, not only the four effects the page works out) now launches one bolt: its
  Self and Touch effects land at the release, its Target effects where the bolt ends. The bolt flies straight at where the
  named target stood, at the effect's MGEF speed times `fTargetSpellMaxSpeed` (1000) units a second, on the Preview's clock
  (a pause stops it), and meets the first living actor with a body, the ground, or the end of its range (8192 units); the
  log says who it hit, that it was not the one aimed at, or that it missed. It is drawn as lines in the viewport in the
  effect's own color, with a ring where it ended. The speed rule is OpenMW's (the game's own use was not read), and the
  body cylinder, the range and the aim height are assumptions; its mesh is not drawn (`cs-ghidra/archive/r30.md` says so). The MGEF records are read for it (INDX, MEDT's speed and color, BVFX), and a later plugin's spell that has
  no Target effect takes the earlier one's bolt away (a test caught that merge). A spell the data has no bolt for, and
  ExplodeSpell, land at once as before. Tests: `npc.rs`, `commands.rs`, and `scripts_bolt.test.js` (new: the table, the
  release and the landing, an actor in the way, a target that steps aside, the ground, the drawing, the old path).
- **A FAQ** (`FAQ.md`), for users: getting started, Setup, the Load order page, the Cell Preview, Conflicts, the
  troubleshooting tools, and what is written and where. It is one of the documents the Help page offers
  (`toolscore/src/docs.rs` `DOCUMENTS`, after the Read me), is bundled with the program (`tauri.conf.json`) and
  copied into the release packages (`build-app.yml`), and is linked from the Read me and the Quick Start. The Quick
  Start's "your mods are never modified" (the Editor line and the golden rules) now says when a plugin of yours is
  written, as the Read me's Safety section does: Edit a plugin, tes3cmd and Remove / rename master, each with a
  backup first.
- **The map loads what is on the Load order page, with no Export first** (`59_wg_loadorder.js` `previewConnect`,
  `mapSig`; `13_mo2.js` `openInstall`; `loadorder.rs` `loadorder_preview_cfg`; `commands.rs` `open_install`). The
  map reads its load order from the openmw.cfg on disk, which only Export writes, so a plugin added on the page
  (and its folder, and its land) did not show on the map until it was exported and the program restarted. Leaving
  the page now compares its ticked plugins and data folders with what the map loaded; when they differ the map is
  connected again to a copy of the cfg with the page's lists in it, `openmw.preview.cfg` beside the real one (a
  cfg's relative paths and the `settings.cfg` next to it resolve from its folder). The install keeps its own name
  and path, so the undo history and the other pages are not reset. Nothing is asked and there is no button; the
  same lists are not loaded twice, a page that is what the cfg holds connects nothing, and another install than
  the one the page sorted is left alone. The openmw.cfg and the customizations TOML are not touched: only Export
  writes those. `loadorder_preview.test.js` (new) holds the cases (nothing changed, a plugin and its folder
  dropped, the same lists again, a row unticked, the page open, another install). A connect stands the cell side
  down (`unloadForSwitch` hides the cell controls and forgets the cell), so the reconnect puts it back as the start
  does after its own: the mode handler, the coverage, and the cell that was open again (the picker when none was).

### Added (the Preview's fights, round 2: Ghidra `cs-ghidra/r39_*.md`, 2026-12-14)

- **Knockdown, knockout, fatigue and death as the unpatched game has them** (`92_wg_combat.js` `tick`, `knockOut`;
  cs-ghidra/archive/r39_down.md). A knockdown lasts its KnockDown group; fatigue under 0 knocks out until it is above 0 again (KnockOut
  held; double damage, no dodge); every actor regains fFatigueReturnBase + fFatigueReturnMult x Endurance a second;
  death at health 1 or below. The critical strike is the player's only.
- **Bows, crossbows and thrown weapons** (`shoot`, `arrowsFrame`; `commands.rs` ammo; cs-ghidra/archive/r39_ranged.md): the equip pass
  picks the ammunition; archers shoot from max(fProjectileMaxSpeed, 1000) x the ammo's speed, at the Release key, the
  damage fixed then (bow + ammo chop range), arrows falling 22.5 units/s², landing only on the shooter's enemies, the
  hit rolled where they land, kept by the victim 75% of the time.
- **Spells in a fight** (`decide`, `spellPick`, `castChance`, `castStart`, `castStep`, `effects`; `commands.rs`
  `actor_spells`, `spells`, `spell_all`, `mgef_info`; cs-ghidra/archive/r39_spells.md): an NPC picks its best harmful spell by mult x cost
  x cast chance against its weapon score, pays magicka and fatigue at the start, rolls at the Release key, Self, Touch
  and Target (bolts) effects; damage, restore and elemental effects once or every frame over their duration.
- **Wear, strafing, drawing and sheathing** (`wear`, `armorWear`, `armorRating`, `strafe`, `drawStart`, `sheathe`;
  cs-ghidra/archive/r39_wear.md): weapons and armor lose condition and scale damage and rating by it, break and come off; a sidestep
  12.6% of the time in reach at 0.75 of the walk; the weapon drawn (Equip Start to Stop, in hand at Equip Attach) on
  first sight of the target while running at it, put away when the fight ends.
- **The target each step** is the nearest enemy within 4000 units (cs-ghidra/archive/r39_settle.md 1).
- Not done from r39 and r40: a weapon's lead on a moving target (resistances, Absorb, the heal and buff choice,
  StopCombat by ally groups and the groups joining: below).

### Added (the Preview)

- **Initially disabled references are left out, as the game leaves them** (Gardenfell patch 0036 `CellRef::disabled`;
  `viewcore` `rawrec`; the cell's reference flag 8; `17_cell.js` `live`, `hideStartsDisabled`; `73_wg_scripts.js`
  `seedDisabled`; `starts_disabled.test.js`). A reference the Construction Set marked initially disabled (its ZNAM) is
  not drawn. With the scripts running it starts disabled once: GetDisabled says 1 and Enable shows it. Preview >
  Scene > **Hide initially disabled** (on by default) draws them like any other when switched off; a script's own
  Disable stays.

### Fixed (the Editor)

- **A cell the Construction Set saved with an "initially disabled" reference loads, and keeps it** (Gardenfell patch
  0035, `gardenfell-tes3` `reference.rs` `disabled`; `gardenfell-g7` `type_record`; `cs-ghidra/archive/r41_cs.md` 4). The CS
  writes a one-byte ZNAM in such a reference, and both the CS and the game disable the reference when they read it.
  Both readers refused the tag, so the whole cell failed to load in the Preview. Robin's reader now keeps it as
  `Reference::disabled` and writes it back after TNAM, before DATA or DELE; G7's reader still refuses it, so a cell that
  has one goes to Robin's. (cs-ghidra/archive/r40_cs.md had read ZNAM as write-only; r41 found the loaders' switch.)

### Added (the Preview)

- **Code Patch switches** (Preview > Code Patch; `19_wg_codepatch.js`, `cs-ghidra/archive/r40_mcp_a.md`, `cs-ghidra/archive/r40_mcp_b.md`;
  `codepatch.test.js`). The Preview shows the unpatched game; each Morrowind Code Patch fix it models now has a switch,
  all off by default and saved with the Preview's settings: 190 (an NPC's constant enchantments stay on after a fight), 20 (every magnitude equally likely), 40 (a fist's damage
  x Strength / 40), 73 (no race weight in the walk), 95 (StopSound stops the named sound alone), 132 (PlayGroup on the
  whole body), 143 (GetAngle reads the way an actor faces), 164 (`id.var` reads a global script's own local), 175
  (MoveWorld Z per second). Nothing is guessed from the game's exe: every set of fixes makes a different one. Script
  Edit's Code Patch notes now give the fix number and say which game the Preview is showing.

### Changed (the Preview's scripts, r46 answers)

- **PlaceAtMe, GetDetected and SayDone as the game** (`73_wg_scripts.js`; `scripts_r43.test.js`;
  `cs-ghidra/archive/r46_todo.md`). PlaceAtMe and PlaceAtPC put their copies in the player's cell with the anchor's whole
  rotation and no cap of 20 (the page stops at 200 a call, with a warning); GetDetected asks whether any non-allied NPC
  in sight notices the subject named (it had the direction reversed); SayDone on a reference with no animation kills
  the script with the game's message. GetCurrentAIPackage's numbering was already the game's for a loaded actor.

### Changed (the Preview's scripts, r43 follow-up)

- **SetDelete 0 brings a deleted reference back; StartCombat marks its target attacked (GetAttacked 1); Drop on a
  non-actor warns; ChangeWeather outside 0-9 warns and does nothing; ForceWeather warns that it is not a game function**
  (`73_wg_scripts.js`; `scripts_r43.test.js`; `cs-ghidra/archive/r43_script.md` 2).

### Changed (the Preview's fights, magic)

- **Dispel and Cure Poison** (`92_wg_combat.js` `cure`; `resist.test.js`; `cs-ghidra/archive/r45_magic.md` 2). Dispel takes
  each running effect of a cast spell off with its rolled magnitude as the percent chance; Cure Poison ends every Poison.
  A Resist or Weakness taken off gives its slot back.

### Changed (the Preview's land)

- **Land textures from the plugin that painted the land only, as the game** (Gardenfell patch 0037 `ltex_for`,
  `ltex_for_with`, `ltex_misses`; `cell_data` `ltex_fallback`; `cs-ghidra/archive/r45_ltex.md`). Morrowind.exe clears every
  land texture's index after each plugin it reads, so a cell's land matches only its own plugin's LTEX, and a tile whose
  index that plugin has no LTEX for is drawn with the default land texture (OpenMW the same). The Preview fell back to an
  earlier plugin's LTEX; it now draws the default, and the connect report lists each plugin that paints land with
  indices it has no LTEX for. Preview > Scene > **Land textures from earlier plugins** (off by default) brings the old
  fall back back, to see what such a plugin meant.

### Added (the Preview's animation)

- **A switch for OpenMW's animation blending** (Preview > Scene > **Smooth animation changes (OpenMW)**, on by default;
  `78_wg_animblend.js` `switchedOn`; `cs-ghidra/archive/r44_anim.md` 1). Morrowind.exe has no blend: a new group starts at its
  Start key at once. Switched off, the Preview snaps as the game does.

### Changed (the Preview's scripts)

- **The script functions against the game's interpreter** (`73_wg_scripts.js`; `scripts_r43.test.js`;
  `cs-ghidra/archive/r43_script.md`, every one of the 445 opcodes mapped to its case). Activate no longer sets OnActivate (the
  game runs the activation itself, so `if OnActivate ... Activate` does not loop); GetPCCell reads the player's own cell
  only, not a loaded neighbor; GetDeadCount is a tally of deaths; OnMurder stays 0 (the Preview's player kills no one);
  Position keeps the X and Y rotation, and on the player says the game would teleport it; GetLineOfSight is known by its
  full name and needs actors at both ends; MessageBox warns on `%d` (the game prints garbage). New: Get, Set and Mod
  Hello, Fight, Flee and Alarm; Lock, Unlock and GetLocked; GetWeaponDrawn, GetSpellReadied, OnKnockout; Disable and
  EnablePlayerControls with GetPlayerControlsDisabled; the player-state functions (GetStandingPC, GetPCRunning and the
  like) answer 0, as the Preview has no player body.

### Changed (the Preview's fights)

- **Looking for fights, joining, fleeing and the 3-second pulse, as the unpatched game** (`73_wg_scripts.js`
  `actorStep`; `77_wg_ai.js` `fleeWins`; `92_wg_combat.js` `newPulse`, `fleeClear`; `fight_scan.test.js`;
  `cs-ghidra/archive/r42_fight.md`). An actor not fighting looks once a second, each at its own offset: it joins a fight its ally
  (a follower, its leader) is in within 7168 units, and starts one only against the player (the game scores no one
  outside the player's side). A fighter chooses its weapon, spell or heal at its first step and again every 3 seconds,
  and flees only when its flee score (counted at 100) is above both its weapon's and its best attack spell's score; a
  fleer stands once out of its foe's melee reach (never against a bow or a spell), stops fleeing past fFleeDistance only
  out of sight, and stops at once with Flee 0. It no longer ends the fight at fFleeDistance.

- **Absorb, and the AI's heal and buff choice** (`92_wg_combat.js` `utilityPick`, `gain`; `resist.test.js`;
  `cs-ghidra/archive/r40_combat.md` 2, 5). Absorb Health, Magicka and Fatigue take from the target what the caster gains (up to
  its most), once or every frame for the duration. When an NPC decides how to fight, on a 33% roll and with magicka it
  first looks for a heal (health or fatigue under half: Absorb, Fortify or Restore) or a counter to a target that has a
  spell ready (Silence, Reflect, Resist Magicka), the best cost x cast chance it can pay for and does not already have in
  force; it casts it at any distance it can see, and again every cadence until its magicka runs out, as the unpatched
  game does. Not modeled: cures for effects on it, potions, summons and bound items.

- **Resistances** (`92_wg_combat.js` `resist`, `resistRoll`; `actor_resists`; `resist.test.js`;
  `cs-ghidra/archive/r40_combat.md` 1). Each actor has the game's resistance slots: its abilities' Resist and Weakness
  effects always, its worn constant enchantments' from its first enemy to the fight's end (the Code Patch's fix 190,
  a new switch, keeps them on), and Resist and Weakness effects for their duration, taken back exactly at the end.
  An effect lands x (1 - r / 100), r rolled once as it starts: the slot it consults (Fire, Frost, Shock, Poison and
  Paralyze their own; Drain, Damage, Weakness, Absorb and the like Resist Magicka) plus a saving throw from Willpower,
  Luck, fatigue and the caster's cast chance (under a point for a magnitude, a chance for Paralyze and Silence); at
  100 it does not land. Resist Normal Weapons cuts an unenchanted weapon's damage, not a fist's.

- **StopCombat ends the actor's side and its target's, not every fight in the scene** (`73_wg_scripts.js` `allies`,
  `hostile`; `cs-ghidra/archive/r39_settle.md` 2, `cs-ghidra/archive/r40_combat.md` Q4). A hit makes the two ally groups hostile, so a follower
  joins its leader's fight; the target pick counts the player fCombatDistance nearer (it was the current target) and a
  tie goes to the later enemy.

### Fixed (the Preview's actors)

- **The scene drew black after the walk fix** (`06_gl.js`; caught by `node boot.js`, CI's "cell viewer boots"). Moving
  the hold decision into `holdReason` took the loop's own `hidden` with it, and the loop still read it: every frame
  threw before it drew. It is the loop's again.

- **Walkers no longer slide while the camera stands still** (`06_gl.js` `holdReason`; `hold_live.test.js`). With "Don't
  render when still" on, a still camera held the clock every body is posed from, while the scripts and the AI went on
  moving the actors by their own: they slid in a frozen pose until the camera moved (Static: "if I right click the
  screen and wiggle the mouse ... they walk again"). A running scene is not still; a paused one is.

### Added (the Preview's fights: Ghidra `cs-ghidra/archive/r38.md`, 2026-12-14)

- **A melee fight as the unpatched game runs it** (`ui/src/92_wg_combat.js`, new; `73_wg_scripts.js` `actorStep`,
  `hurt`; cs-ghidra/archive/r38.md 3). An actor with a target closes to its weapon's reach (its reach x fCombatDistance; bare hands
  fHandToHandReach x 128), running when more than 128 away; swings when the game's timer says (fCombatDelayNPC + a
  random part); picks the swing the game's way (the best of the weapon's three 81%, then 10% and 9%; bare hands and a
  creature's attacks by thirds) and its strength (0.1 + rand%100 / 100); rolls to hit at the release (skill, Agility,
  Luck, both fighters' fatigue) and the defender's block when it has a shield; and at the swing's Hit key takes the
  fatigue it costs and deals the damage (least to most by the strength, the Strength factor, double on a target that is
  down; a fist on fatigue), through the target's armor rating as a whole (d x d / (d + AR), at least a quarter and 1),
  then a knockdown by Agility or a stagger. The death group is the game's pick (DeathKnockDown when down, else Death1-5
  by fifths), held where the body falls. Fatigue comes back by OpenMW's formula over the game's settings (the exe's
  was not read). The settings are the load order's (`AI_GMSTS` +25; the exe's defaults otherwise). Not yet: spells,
  bows, the critical strike, wear, resistances, strafing.
- **Swings, hits and deaths are animated on the pool** (`18_cellpreview.js` `WgAnimPool.set`, `keys`; `anim.rs`
  `group_keys`; cs-ghidra/archive/r38.md 2). The legs play the stance's idle or move (the drawn weapon's suffix: hh, 1h, 2c, 2w), the torso
  and arms the swing's stretch of its weapon group by its text keys (Start to Max Attack held while it winds up, Min Hit
  to the follow-through's Stop), as the game's slots do; a hit or a knockdown plays on the whole body. The pool keeps
  the stances, the weapon groups, the hits, knockdowns and deaths, and `anim_pool` sends each group's own text keys.
  A fighter's weapon is drawn at the start of its fight (`previewDrawWeapon`: its mesh with `drawn`, one build).
- **Enemies as the game keeps them** (`73_wg_scripts.js` `enemyAdd`, `retarget`, `combatEnd`; cs-ghidra/archive/r38.md 1). An actor has a
  list of enemies and one target, the first that can be fought: StartCombat adds to it without telling the foe; a blow
  draws the victim in (and adds the striker to the list of one already fighting); a death leaves every list and each
  hunter takes its next enemy or ends its fight; StopCombat ends every actor's.
- **The equipment the game gives an NPC, drawn and fought with** (`commands.rs` `auto_equip`, `actor_fight_tables`;
  `viewcore/npc.rs` `choose_kit`, `WearDef`; `world.rs` `FightDef`; cs-ghidra/archive/r37.md 3). The auto-equip pass now picks a weapon as
  the exe does (the highest weapon skill above 0, in the order Long Blade, Axe, Spear, Short Blade, Marksman, Blunt;
  of its weapons the strongest single attack), takes the shield off for a two-handed weapon, a bow or a crossbow, wears
  two rings, and skips a beast's armor by its parts only as the exe does (hair does not count; no fallback by type). The
  NPC's mesh is dressed in exactly what that pass leaves (an auto-calculated NPC keeps the mesh's own pick, and loses
  the shield beside a two-handed weapon too). The scene sends each actor's attributes, skills, a creature's attacks, the
  equipped weapon (its attacks, speed, reach, weight) and the NPC's armor rating by the slots' shares.
  Tests: `combat.test.js` (new), `anim_pool.test.js`, `commands.rs`, `npc.rs`, `world.rs`, `anim.rs`.

### Changed (the Preview's actors)

- **An actor switches animation at once: no mesh is built for a walk, a run or an idle** (`18_cellpreview.js`
  `WgAnimPool`, `previewSwapActor`, `previewWarmActor`, `liveBatches`, `liveReplace`; `commands.rs` `anim_pool`,
  `model_kfs`; `viewcore/anim.rs` `group_tracks`; `preview.rs` `kf_data_members`; `cs-ghidra/archive/r37.md` 5). Every group
  an actor played was a mesh of its own, built by the engine for each group and each rate, seconds each: since every
  actor walks at its own pace (r9, r33), a town's people each waited for their own walk mesh, or glided in their idle.
  The renderer poses every bone in the page from each animated link's keys and clock, so none of that is needed: a
  live actor now takes links of its own once (its base mesh's parts copied, one set of batches), and a group is played
  by pointing the links at that group's keys and setting their window and clock, blended from the pose it was in.
  The keys come from the engine once per model (`anim_pool`: the idles, the walks, runs, turns, sneak and swim, each
  laid out as a whole-body play is, its root's travel off) and every actor of the model shares them; a mesh with every
  group in it would carry every bone's keys once per body part. A four-slot spec (a script's PlayGroup on the lower
  body) sets each bone group's links; a node the group does not key stands in its rest pose, as in a built mesh. A
  group the pool does not have is built as before, and the actor takes its links again at its next pooled group. The
  warm-up asks for nothing to be built when the pool covers the walk. `anim_groups` reads an NPC's sources as its
  mesh does (the beast or female base, its own model's `.kf`), so a beast's walk velocity is the beast walk's.
  Tests: `anim_pool.test.js` (new: adopting, the walk's links and clock, the blend asked before the change, the
  four slots, the idle, a group the pool lacks and back, the warm-up; each broken on purpose to see it fail),
  `anim.rs` (`group_tracks`), `ai_routes.test.js`.

### Changed (as the unpatched game does: Ghidra `cs-ghidra/archive/r37.md`, 2026-12-14)

- **A walk plays at the pace of the stride as it is drawn** (`77_wg_ai.js` `playRate`, `stretch`; `73_wg_scripts.js`
  `warm`). An NPC is drawn stretched along its walk by its race's weight (`npc.rs`), so its stride is that much longer
  than the clip's, but the rate was its pace over the clip's own velocity. Since r33 multiplied the pace by the weight,
  as the game has it, a Nord's legs (1.25) moved 25% faster than the ground they covered; before r33 the feet slid by
  the same amount the other way. The rate now divides by the stretch: the race's weight times the reference's scale (1
  for a creature). `ai_walk_rates.test.js`.
- **The bolt as the unpatched game flies it** (`73_wg_scripts.js` `launchBolt`, `endBolt`, `castSpell`, `areaActors`;
  `viewcore/npc.rs` `spell_fx`, `bolt_speed`; `commands.rs` `spell_bolts`; cs-ghidra/archive/r37.md 1). It starts at an actor caster's
  chest (0.7 of its height) half a body ahead along its facing, and at an activator's own origin with no offset (it
  started 64 up for both); its speed is the average MGEF speed of all the spell's effects, not the first Target
  effect's; the game has no range, so the Preview's cap is 32768 units (was 8192) and a missed bolt flies on to the
  ground; and a hit on a wall, an object or the land is the same impact as on an actor: an effect with an area reaches
  the actors around that point. Not modeled: the game's lead on a walking target beyond 512 units, and a player caster
  firing along the view. Tests: `npc.rs` (the average), `scripts_bolt.test.js` (the start points, the area at a land
  hit, the new numbers).
- **SayDone waits for the voice; StopSound stops what the game stops** (`73_wg_scripts.js`; cs-ghidra/archive/r37.md 1). SayDone read a
  key `Say` never wrote, so it was always done. StopSound stopped only a loop of that name; the unpatched game also
  stops every voice and one-shot sound the reference has playing, whatever the name given. `scripts_r22.test.js`.
- **PlayGroup and LoopGroup play on the lower body, as in the unpatched game** (`73_wg_scripts.js`, `anim.rs`'s note;
  cs-ghidra/archive/r37.md 1). The all-three-slots request r29 read is the Code Patch's own code; the game asks for its first slot
  alone, so an NPC's upper body and arms keep what they were doing. A creature whose bones are not Biped plays whole.
  Script Edit notes it (an info, `check.rs` `game_bugs`). `scripts_r22.test.js`, `check.rs`.
- **Script Edit's game-bug notes cover dialogue results** (`check.rs` `result_game_bugs`, `scripts.rs` `result_check`;
  cs-ghidra/archive/r37.md 2). The game compiles a result when the line is said and runs it as a script, so Random 256, a 65th-84th
  local set from a global, AddItem of a levelled list and the rest are noted there too, by the speaker's locals.

## 5.0.8

### Security (the DOM API slices, `viewer-shell/DOM-API-PLAN.md`)

- **Slice 13: the cell picker's Heat plugin list builds its options with calls** (`39_wg_coverage.js` `bindPicker`).
  The list of plugins was written into the markup with `escHtml`; it is `wgOptions(ps, this.plugins)` now, so a
  plugin's file name is text and cannot become an element. Nothing reached this place before: `coverage_dom.test.js`
  (new) holds four golden files made on the string-built code and unchanged by the conversion (ordinary names, hidden
  list, no plugins, the ten hostile names), each hostile name shown whole as text, and the wiring (the first plugin
  chosen when none was, the focus kept, the list not rebuilt while its count matches, Heat's and the list's
  `onchange`). One place leaves the baseline (150 -> 149). The sweep finds nothing in any of its modes; ids 59,
  script keys 8, as before. `boot.js` not run here.

- **Slice 14: the render window's cell labels and the region bar build their markup with calls** (`68_wg_cellgrid.js`
  `build`; `70_wg_regions.js` `bar`). A cell's name and region, and a region's id and name, were written into the
  markup with `escHtml`; they are text and attribute values now. Nothing reached either place: `cellgrid_dom.test.js`
  and `regions_dom.test.js` (new) hold eight golden files made on the string-built code and unchanged by the
  conversion (ordinary, blank and trimmed names, an interior skipped, each tool, a region that is not in the list,
  no Editor, the ten hostile strings), and check the wiring (tool buttons, the chosen region kept through a rebuild,
  Make cells). Two places leave the baseline (149 -> 147). The sweep finds nothing; ids 59, script keys 8, as
  before. `boot.js` not run here.

- **Slice 15: the Use Report and the reference dialog's error line build their markup with calls**
  (`50_wg_editor_uses.js` `showUses`, `drawUses`; `50_wg_editor_ref.js` `openRef`). The record id, the keys, plugin
  names, paths, the other types' names and the engine's error were written into the markup with `escHtml`; they are
  text and attribute values now (the reading hint and the error through `wgHint`). The error places had no test:
  `uses_dom.test.js` (new) makes the engine fail, and holds 22 golden files made on the string-built code and
  unchanged by the conversion (reading, error, none, records, one live use, the index filling and full, twins,
  cells with and without a cell on screen, only overridden uses, the ten hostile strings in every field), the Replace
  row's wiring and the record row's click. Four places leave the baseline (147 -> 143). The sweep finds nothing and no
  flow throws; ids 59, script keys 8, as before. `boot.js` not run here.

- **Slice 16: the first-person body's panel builds its markup with calls** (`71_wg_walk.js` `draw`). Nothing from
  a mod reaches it (its labels are the page's, the rest numbers the page rounds), so this is for the baseline, not a
  found hole: one place fewer to read. `walk_dom.test.js` (new) holds three golden files made on the string-built
  code and unchanged by the conversion (the defaults, levitating with a collision world and a long triangle count,
  stats out of range), and checks the sliders, number boxes, preset, buttons, volume and feet. One place leaves the
  baseline (143 -> 142). The sweep finds nothing; ids 59, script keys 8, as before. `boot.js` not run here.

- **Slice 17: the Q menu's body and the Transform panel build their markup with calls** (`50_wg_editor_qmenu.js`
  `showMenu`, `showTransform`). A menu item's label, key hint and action name (a layer's name among them) and a
  submenu's label were written into the markup with `escHtml`; they are text and an attribute value now, and the
  Transform panel (the page's own words and numbers) is built with calls too. The panel had no test:
  `qmenu_dom.test.js` (new) holds five golden files made on the string-built code and unchanged by the conversion
  (an ordinary menu with rules, key hints and two submenus, one item, an empty submenu, the ten hostile strings as
  labels, keys, action names and submenu items, the Transform panel), and checks the wiring (an item's action and
  the menu closing, a submenu's own click, a hostile action name handed over whole; Apply, Reset, the snap buttons,
  Scale together, Close, Enter in a box). Two places leave the baseline (142 -> 140). The sweep finds nothing in
  any of its modes; ids 59, script keys 8, as before. `boot.js` not run here.

- **Slice 18 (tests only): the Conflicts page's markup is covered before it is converted** (`60_wg_conflicts.js`, 21
  places, none reached by a test before). `conflicts_dom.test.js` (new) runs the page through the harness with the
  engine's tables and answers stood in, and holds 52 golden files `cf_*` made on the string-built code: the record
  list (empty, found, nothing matching, the "N more" line past 5000, the ten hostile strings in every column), the
  cell plugins' select, the file list and one file's providers, mesh note and texture comparison (success and
  error), a record's patch row and fields across its plugins with the value panel (a list, an object, a scalar)
  and the error line, a Landscape record's terrain (chips, the Difference select, the Merge settings hand-off,
  error), the plugin tree (scanning, reading, open, a type, a record, only yours, Color all), the plugins a plugin
  shares records with, and the bulk merge panel (none, error, table). Every one has its hostile variant through
  `H.inert`; it passed on the old code, so no hole was found. The wiring is checked as well (the patch buttons,
  Define value, a row's click, a list's click, Select all, Merge selected, the tick counts). The test needed a
  canvas context and `ImageData` stood in, as jsdom has neither. All 21 places are now reached (`taint_sweep.js
  --only conflicts_dom --modes tag --list`); the baseline stays at 140. The sweep finds nothing in any of its modes
  and no new flow throws (the same 8); ids 59, script keys 8, as before. `boot.js` not run here.

- **Slice 19: the Conflicts page's record list, file list and cell plugins' select build their markup with calls**
  (`60_wg_conflicts.js` `scan`, `draw`). The select's plugin names, a row's type, record id, winner and the
  deleted mark, the "N more" line and a file row's path, winner, identical and mesh marks were written into the
  markup with `loEsc`; they are text now (`wgOptions` for the select). The 52 golden files of slice 18 are
  untouched and pass. Five places leave the baseline (140 -> 135). The sweep finds nothing in any of its modes and
  no new flow throws (the same 8); ids 59, script keys 8, as before. `boot.js` not run here.

- **Slice 20: the Conflicts page's fields table, one file's detail and the texture comparison build their markup with
  calls** (`60_wg_conflicts.js` `fields`, `file`, `texture`). A record's plugin names and statuses, field names,
  values and the "click to view" links, the legend, a file's providers, mesh note and texture verdict and detail,
  and the engine's error lines were written into the markup with `loEsc`; they are text and attribute values now.
  The table is a `table > tbody` as the parser had made it. The 52 golden files of slice 18 are untouched and pass.
  Five places leave the baseline (135 -> 130). The sweep finds nothing in any of its modes and no new flow throws
  (the same 8); ids 59, script keys 8, as before. `boot.js` not run here.

- **Slice 21: the Conflicts page's value panel, terrain and patch row build their markup with calls**
  (`60_wg_conflicts.js` `showValue`, `terrain`, `drawActs`). A field's value (its keys and text), the engine's error,
  the plugins' names in the terrain's chips and selects, and the plugin names in the patch row's From list were
  written into the markup with `loEsc`; they are text and attribute values now. The values table is a
  `table > tbody` as the parser had made it, and the patch row keeps the space the template had between its
  controls. The 52 golden files of slice 18 are untouched and pass. Five places leave the baseline (130 -> 125).
  The sweep finds nothing in any of its modes; ids 59, script keys 8, as before. `boot.js` not run here.

- **Slice 22: the Conflicts page's plugin tree, peers line and bulk merge panel build their markup with calls**
  (`60_wg_conflicts.js` `drawTree`, `peers`, `bulk`). The plugin, type and record names in the tree (and in its
  `data-` attributes and titles), the peers' names and counts, the engine's error, the plugin's name in the bulk
  panel and each field's path and value were written into the markup with `loEsc`; they are text and attribute
  values now (an empty class or title is still an empty attribute, as the template had it). The 52 golden files of
  slice 18 are untouched and pass. Six places leave the baseline (125 -> 119), and `60_wg_conflicts.js` is finished.
  The sweep finds nothing in any of its modes; ids 59, script keys 8, as before. `boot.js` not run here.

- **Slice 23: tests only, the Tools page's markup before it is converted** (`61_wg_tools.js`, 24 places).
  `tools_dom.test.js` (new) holds 54 golden files made on the string-built code: the Mesh optimizer's table (rows, a
  "more" line, none, the engine's error, the not-written lines), Check meshes' (with and without guesses, all
  sound, none, error, not-written), the Merge settings form and its Your mods list, the plugin lists of Merge to
  master and tes3cmd, tes3cmd's record changes (kind chips, the filter, nothing left, the 2000 cap), the Journal's
  quests and stages, Save Check's dependency lines, the masters list, Backups and Lint's chips and warnings; each
  also with the ten hostile strings in every field the engine sends, shown whole as text through `H.inert`. It
  passes on the old code: no hole found. Every place is reached (23 of 24 by this test alone; the last is the
  fixed record-type list). Nothing is converted, so the baseline stays at 119; ids 59, script keys 8. `boot.js`
  not run here.

- **Slice 24: the Tools page's Mesh optimizer, Check meshes and Merge settings build their markup with calls**
  (`61_wg_tools.js` `moRun`, `moDraw`, `moWrite`, `mcRun`, `mcDraw`, `mcWrite`, `mergeMine`, `mergeOpen`). A mesh's
  path, folder, note and faults, the engine's error and the not-written lines, a plugin's name and path, the
  settings' types, strategies and layer names were written into the markup with `loEsc`; they are text and
  attribute values now. The tables are `table > tbody` as the parser had made them, and the not-written lines are
  put in front of the table as before. The 54 golden files of slice 23 are untouched and pass. Nine places leave the
  baseline (119 -> 110). The sweep finds nothing in any of its modes; ids 59, script keys 8, as before. `boot.js`
  not run here.

- **Slice 25: the Tools page's lists and panes build their markup with calls** (`61_wg_tools.js` `m2Draw`, `t3Draw`,
  `t3ResDraw`, `drawQuests`, `showQuest`, `saveCheck`, `loadMasters`, `drawBackups`, `drawLint`). The plugin file
  names, tes3cmd's change kinds, tags, ids and details, each quest's id, stages, conditions, effects and links,
  the saves' names, errors and missing files, the masters' names and sizes, the backups' kinds and paths and the
  lint warnings were written into the markup with `loEsc` (a change's kind and the kind chips, not at all); they are
  text and attribute values now. The 54 golden files of slice 23 are untouched and pass. Thirteen places leave the
  baseline (110 -> 97). Two stay in `61_wg_tools.js`, both the page's own fixed text (the page template, whose Tools
  list is a constant, and the record-type boxes). The sweep finds nothing in any of its modes; ids 59, script keys 8,
  as before. `boot.js` not run here.

- **Slice 26: tests only, the Dialogue window's view switch, Flow and Map before they are converted**
  (`52_wg_dialogue_views.js`). `dialogue_views_dom.test.js` (new) holds 15 golden files made on the string-built
  code: the view switch, a Flow with every kind of chip, choices and their answers, an orphan, an edited and a
  modified response, the edges, empty, one response, no topic, the reading line and the error; the Map with every
  node and edge kind, two steps out and capped, alone, no topic, reading and error; each also with the ten hostile
  strings in every field the engine sends, shown whole as text. It passes on the old code: no hole found. Nothing
  is converted, so the baseline stays at 97. The Flags and In game views follow. `boot.js` not run here.

- **Slice 27: tests only, the Dialogue window's Flags and In game views before they are converted**
  (`52_wg_dialogue_views.js`). `dialogue_views_dom.test.js` now also holds 23 more golden files made on the
  string-built code: the Flags table (filtered, no match, the 800 cap, none), a name's writers and readers (with
  none, with one side), the reading line and the errors; the In game form (default, filled in, the cell from where
  the speaker is placed, no lists), the topics, and the log (an error, a goodbye, lines with assumed conditions,
  journal and goodbye notes, empty lines, the choices of the last line); each also with the ten hostile strings
  in every field, shown whole as text. Passes on the old code: no hole found, and every place of the file is
  reached. Nothing is converted, so the baseline stays at 97. `boot.js` not run here.

- **Slice 28: the Dialogue window's view switch, Flow and Flags build their markup with calls**
  (`52_wg_dialogue_views.js` `attach`, `flow`, `flags`, and the Map's reading and error lines). A topic's id, type,
  speakers, conditions, the words and links of each line, its chips (topics, quests, variables, items), choices,
  the edges between topics, a flag's name, kind, writers and readers, and the engine's error were written into the
  markup with `escHtml`; they are text and attribute values now. `err` gives the message and `textNodes` gives a
  line's text as nodes (`textHtml` stays for the In game log). The 38 golden files of slices 26 and 27 are
  untouched and pass. Eleven places leave the baseline (97 -> 86). The sweep finds nothing in any of its modes;
  ids 59, script keys 8, as before. `boot.js` not run here.

- **Slice 29: the Dialogue window's Map drawing and In game view build their markup with calls**
  (`52_wg_dialogue_views.js` `map`, `play`, `fillLists`, `fillNpcs`, `drawTopics`, `drawLog`). The Map's header and its
  SVG (each edge's kind, each node's id, label and title, the legend), the In game form (the speaker, cell, race,
  faction, rank and level boxes, the three selects' options), the NPC, cell, race and faction lists, the topics and the
  conversation log (each line's words and links, its conditions and assumptions, the choices, the engine's error) were
  written into the markup with `escHtml`; they are text and attribute values now, the SVG made with `svg:` elements.
  `textHtml` is gone: `textNodes` serves the log too. The 38 golden files of slices 26 and 27 are untouched and
  pass. `52_wg_dialogue_views.js` has no place left but literals. Six places leave the baseline (86 -> 80). The sweep
  finds nothing in any of its modes and no new flow throws (the same 8); ids 59, script keys 8, as before. `boot.js`
  not run here.

- **Slice 30 (tests only): the record dialog's sound player is covered before it is converted** (`63_wg_sound.js`
  `player`, 3 places, none reached by a test before). `sound_player_dom.test.js` (new) runs the player through the
  harness with the engine's `sound_info` stood in, and holds 10 golden files `snd_*` made on the string-built code:
  the player (path, facts, where the file comes from, waveform and controls), the clip and silent warnings, a
  stereo and a six-channel file, one source and none, the reading line and the error line, each with its hostile
  variant through `H.inert` (the container is shown in capitals, so it is left out of that check). It passed on the
  old code, so no hole was found. The wiring is checked (Play, Stop, the volume at the record's). All 3 places are
  reached; the baseline stays at 80. The sweep finds nothing in any of its modes and no new flow throws (the same
  8); ids 59, script keys 8, as before. `boot.js` not run here.

- **Slice 31: the record dialog's sound player builds its markup with calls** (`63_wg_sound.js` `player`). The
  reading line, the error line and the player (the path the engine read, the container, codec and folders it came
  from, the warnings, the waveform and the Play, Stop, Loop and Volume controls) were written into the markup with
  `escHtml`; they are text and attribute values now. The 10 golden files of slice 30 are untouched and pass.
  Three places leave the baseline (80 -> 77). The sweep finds nothing in any of its modes and no new flow throws
  (the same 8); ids 59, script keys 8, as before. `boot.js` not run here.

- **Slice 32 (tests only): the rule maker's problems list is covered before it is converted** (`66_wg_rulemaker.js`,
  3 places, none reached by a test before). `rulemaker_dom.test.js` (new) opens the window through the harness with
  the engine's `loadorder_author` stood in, and holds 7 golden files `rm_*` made on the string-built code: the
  window as it is built, the problems list (none, an error and two warnings with and without a source, the engine's
  error line), and the hostile severities, messages, sources and error through `H.inert`. It passed on the old code,
  so no hole was found. The wiring is checked (a typed row, the rule asked about, Append, a warning leaving Append
  open and an error shutting it). The window's own template holds only the page's fixed kinds and highlights, so it
  has its golden file but no hostile variant. All 3 places are reached; the baseline stays at 77. The sweep finds
  nothing in any of its modes and no new flow throws (the same 8); ids 59, script keys 8, as before. `boot.js` not
  run here.

- **Slice 33: the rule maker's problems list builds its markup with calls** (`66_wg_rulemaker.js` `refresh`). Each
  problem's severity, message and source, and the engine's error line, were written into the markup with `loEsc`;
  they are text and a class value now. The 7 golden files of slice 32 are untouched and pass. Two places leave the
  baseline (77 -> 75). The window's whole-page template in `build` stays: its only dynamic parts are the page's own
  `KINDS` and `PRIORITY` text. The sweep finds nothing in any of its modes and no new flow throws (the same 8); ids
  59, script keys 8, as before. `boot.js` not run here.

- **Slice 34: the record dialog's error line and the object panel's Edit row build their markup with calls**
  (`50_wg_editor_record.js` `openRecord`, `decorateOri`). The engine's error, shown in place of a record, was
  written into the markup with `escHtml`; it is `wgHint` now. The Edit record / Edit reference row of the preview's
  object panel took no text from the object (its ids go to the buttons' handlers), so that one is for the baseline,
  not a found hole. Neither place had a test: `record_ori_dom.test.js` (new) holds three golden files made on the
  string-built code and unchanged by the conversion (the row for a placed object and for a base record, the error),
  the hostile error text shown whole, and the buttons' wiring. Two places leave the baseline (75 -> 73). The sweep
  finds nothing in any of its modes; ids 59, script keys 8, as before. `boot.js` not run here.

- **Slice 35: the old settings' language line and theme rows build their markup with calls** (`19_settings.js`
  `Lang.note`, `Themes.fill`). The line under the language picker carries a pack's own words (its name, author,
  file, the error it broke on, the lines it was faulted at) and was written into the markup with `escHtml`; it is
  text with a `<br>` between the lines now. The theme rows' label and tag likewise. Neither place had a test:
  `settings_dom.test.js` (new) holds eleven golden files made on the string-built code and unchanged by the
  conversion (the line with no pack, a missing one, a broken one, a good one, more than four problems, no known
  packs; the rows, an unknown code, none), the hostile text in every field shown whole, and the rows' wiring.
  Two places leave the baseline (73 -> 71). The sweep finds nothing in any of its modes; ids 59, script keys 8, as
  before. `boot.js` not run here.

- **Slice 36: the Setup page's check lines build their markup with calls** (`64_wg_setup.js` `check`). What the
  engine says under each field (its lines carry the paths and names it found) was written into the markup with
  `escHtml`; each line is a `div` of text now. It had no test: `setup_dom.test.js` (new) holds three golden files
  made on the string-built code and unchanged by the conversion (every level, a box that comes back empty and is
  cleared, the ten hostile strings in every line). One place leaves the baseline (71 -> 70). The page's own
  template in the same file (built from the constant `SECTIONS`) stays for the constant templates, last. The sweep
  finds nothing in any of its modes; ids 59, script keys 8, as before. `boot.js` not run here.

- **Slice 37: the script editor's findings, result-script messages and error lines build their markup with
  calls** (`50_wg_editor_script.js` `openScript`, `checkResult`, `drawFindings`). A script's findings and the
  compiler's messages carry names and text from the script itself, and an engine error carries whatever it
  echoes; they were written into the markup with `escHtml`, and are text now. Three of the four places had no
  test: `script_dom.test.js` (new) holds ten golden files made on the string-built code and unchanged by the
  conversion (the findings in line order with errors marked, none, the open error; the result script's messages
  with and without the speaker's script, "It compiles", empty, reading, error), the ten hostile strings in every
  message, and a finding's click selecting its line. Four places leave the baseline (70 -> 66). The sweep finds
  nothing in any of its modes; ids 59, script keys 8, as before. `boot.js` not run here.

- **Slice 38: the name dialog and the hint line build their markup with calls, and a language pack can no longer put
  an element in the dialog** (`09_ui.js` `askName`, `hint`; `19_settings.js` `create`). The dialog wrote the page's
  own word for Cancel, `T('dlg.cancel')`, into its markup unescaped, so a language pack (a file anyone can write)
  could put an element there; it is text now, as are the title, the button and the words a caller hands over (its
  two callers in `19_settings.js` passed them escaped, and now pass them as they are; `body` is documented as text).
  `hint(text, tip)` takes text, not markup (it has no callers). `askname_dom.test.js` (new) holds golden files
  for the window, its defaults and the hint made on the string-built code and unchanged by the conversion, one for
  the window with hostile words recorded on the fixed code, the ten hostile strings in every place a caller or a
  pack can reach, and the buttons' and keys' wiring. Three places leave the baseline (66 -> 63). The sweep finds
  nothing in any of its modes; ids 59, script keys 8, as before. `boot.js` not run here.

- **Slice 39: the object inspector builds its markup with calls** (`24_ori.js` `Ori.show`, `Ori.render`,
  `Ori.conflictBtn`, `OriAcc.apply`; a part of Robin Hjelte's page, so only these places changed). The reference, base
  record, cell, door, load order, mesh, texture and placement rows (ids, names, cells, plugins, folders and files the
  engine sends), the Edit / Conflicts buttons, the plugin links and the engine's error line were written into the
  markup with `escHtml`; they are text and attribute values now, `render` answers a list of nodes and `conflictBtn`
  a node (or nothing), and an accordion's heading moves its children instead of copying `innerHTML`. `Ori.recId`
  stays a string for `Tfh`, which builds its own markup until its slice. `ori_dom.test.js` (new) holds 8 golden
  files `ori_*` made on the string-built code and unchanged by the conversion (plain and linked ids, a door with
  and without a way through, sparse answers, the error, a closed section, the ten hostile strings in every place),
  and checks the buttons', the door's and the plugin links' wiring and that a closed section stays closed. Three
  places leave the baseline (63 -> 60). The sweep finds nothing in any of its modes and no new flow throws (the
  same 8); ids 59, script keys 8, as before. `boot.js` not run here.

- **Slice 40: the full help builds its markup with calls, and the numbers it was sent can no longer put an element in
  it** (`46_wg_tfh.js` `show`, `render`, `renderList`, `tile`, `renderDialogue`; and `Ori.recId` in `24_ori.js`, a
  part of Robin Hjelte's page, which now answers a node). The owner, lock, key, base record, services, travel, spells,
  leveled lists, the tiles of a container's or an actor's items (their ids, names and tags in attributes), the door's
  way through, the dialogue read on request and its error line were written into the markup with `escHtml`; they
  are text and attribute values now. Seven places took a number the engine sends (an AI value, a rank, a lock, a
  count, an entry's level, a topic's line count) into the markup as it came; they are text too, which
  `tfh_dom.test.js` (new) checks with hostile strings in them (`tfh_hostile_numbers`, recorded on the fixed code).
  The test holds 16 golden files `tfh_*`: 15 made on the string-built code and unchanged by the conversion (plain and
  linked ids, a door with and without a way through, containers empty and owned by a faction, reference-only and
  lock rows, the dialogue with topics, with none, and its error, the loading line, the ten hostile strings in every
  string place) and the one above. Its wiring is checked (a record link, a tile, View contents, Go through). Three
  places leave the baseline (60 -> 57). The sweep finds nothing in any of its modes and no new flow throws (the
  same 8); ids 59, script keys 8, as before. `boot.js` not run here.

- **Slice 41: the Help page's documents list and error line build their markup with calls** (`62_wg_help.js`
  `drawSide`, `open`). The documents' names and titles, the contents' headings and anchors, and the engine's error
  line were written into the markup with `loEsc`; they are text and attribute values now. `help_dom.test.js` (new)
  holds 7 golden files `hp_*` made on the string-built code and unchanged by the conversion (the list with an open
  document, a missing one and the contents, fewer than three headings, no open document, none found, the error, and
  the hostile names, titles, headings, anchors and error). The document's own body is not touched: it is the
  engine's rendering of a markdown file (`toolscore::docs` escapes everything, passes no raw HTML and vets link
  schemes), written as markup by design, which waits on decision D10 in the plan; no test runs that line. Two places
  leave the baseline (57 -> 55). The sweep finds nothing in any of its modes and no new flow throws (the same 8);
  ids 59, script keys 8, as before. `boot.js` not run here.

- **Slice 42: a language pack's words are set as text, never markup** (`05_text.js` `Text.apply`, `04_tx_markup.js`,
  `tests/gen_tx_markup.js`, `11_events.js`). `Text.apply` wrote a pack's text into every `data-tx` element with
  `innerHTML`, so a pack (a file anyone can write) could put an element, a link or a script URL into any of those
  elements; it uses `textContent` now, and compares with it. The wording table holds the markup's text, so
  `report.title` is "Load order & asset report" and the report dialog's title is set as text. `text_apply_dom.test.js`
  (new) runs the ten hostile strings through `Text.apply` (they made elements before), checks that an element a script
  rewrote is left alone and that English comes back with its ampersand. Nine places still put `T()` text into
  markup (11_events, 18_cellpreview). Two places leave the baseline (55 -> 53). The sweep finds nothing in any of its
  modes and no new flow throws (the same 8); ids 59, script keys 8, as before. `boot.js` not run here.

- **Slice 43: the Help page's documents are a tree the page builds, not HTML it writes** (`toolscore/src/docs.rs`,
  `src/cellviewer/commands/help.rs`, `62_wg_help.js`). `help_doc` answered the document as an HTML string and the page
  wrote it with `innerHTML`, the last such place on the page. `toolscore::docs::render` now reads a document into
  blocks (`Block`, `Inline`: headings, paragraphs, code, rules, quotes, lists, tables; text, code, strong, emphasis,
  strikethrough, links, images), `blocks_json` hands the page that tree and the page makes an element for each kind
  it knows and for nothing else (`WgHelp.blocks`); a link or image whose target is not http, https, mailto, `#` or a
  relative path is its words, in the engine and again in the page. The HTML the Python wrote is still made from the
  tree (`blocks_html`, `Rendered.body`), so the renderer's own tests and the comparison with the Python hold the
  tree to the same document: the old and new renderers give the same HTML for all 40 Markdown files in the project,
  and the page builds the same elements from the tree as from that HTML for all 40. **A hole closed in the
  renderer:** a list item, or a line continuing one, that began with `<` was taken for a list it had already
  rendered and passed through unescaped (`- <img src=x onerror=alert(1)>` made an element in a program document);
  it is text now (`markup_in_a_document_is_text`). `help_doc` answers `blocks` and no longer `body`.
  `help_body_dom.test.js` (new) holds 4 golden files `hb_*`: the sample document made on the string-built page
  and unchanged by the conversion, and the hostile strings in every kind of block and inline, links and images
  vetted again in the page, and a tree with kinds the page does not know; the fixture (`help_sample.json`) is made by
  the Rust renderer and pinned by a Rust test. This decides D10 as (c). One place leaves the baseline (53 -> 52);
  `62_wg_help.js` has no `innerHTML` left but its page template. The sweep finds nothing in any of its modes and no
  new flow throws (the same 8); ids 59, script keys 8, as before. The Rust tests of `docs.rs` were run on their own
  here (7 pass, clippy clean); the rest of the workspace and `boot.js` were not.

- **Slice 44: the Help page reads its Markdown with comrak** (`viewer-shell/toolscore`: `docs.rs`, `Cargo.toml`,
  `Cargo.lock`; `62_wg_help.js`). The hand-written subset parser, held byte for byte to the Python's HTML, is gone;
  `docs.rs` reads a document with comrak (CommonMark, and GitHub's tables, strikethrough, task lists and autolinks)
  and maps its syntax tree onto the blocks the page builds with DOM calls, so there is no HTML between the engine and
  the page. New in a document: task lists with their boxes, columns aligned left, centre or right, a list that starts
  at its own number, hard line breaks, bare addresses as links, setext headings, nested quotes. Raw HTML in a document
  comes out as text wherever it is, a link or image address with a scheme other than http, https, mailto or `#` is
  only its words (in Rust, and again in the page), and the heading ids are made as they were, so the links inside the
  documents still land (a Rust test reads the three shipped documents and checks every `#anchor`). Several things the
  old parser read wrongly are right now: `FUN_0045a3f0` and `A*` in running text, a table with an empty last cell,
  indented code, a link whose address ends in a space. `help_body_dom.test.js` takes only `left`, `center` and `right`
  for a column, a number for a list's start and a true or false for a box. comrak is BSD-2-Clause (`License/comrak`,
  `CREDITS.md`); `deny.toml` allows `Unicode-DFS-2016`, the data license of its dependency finl_unicode. `Cargo.lock`
  gains nine packages and nothing else changes in it. `boot.js` and the app build not run here.

- **Slice 45: the Help page's Markdown takes the extensions that add and do not take away** (`toolscore/src/docs.rs`,
  `62_wg_help.js`). Switched on in comrak, each with a kind in the tree, in the JSON and in the page's builder:
  alerts (`> [!NOTE]`, with a title of the document's own or the kind's), footnotes and inline footnotes (numbered in
  the order first mentioned, written last, each with its way back), definition lists, highlight (`==x==`), subscript
  (`~x~`) and superscript (`^x^`), math written in backticks (`$` + backtick + `x` + backtick + `$`, shown as its source: nothing
  typesets it), wiki links (`[[README]]` is the document `README.md`, `[[README#top|the read me]]`), multi-line quotes
  (`>>>`), front matter (read and not shown) and CJK-friendly emphasis. Measured first against the 40 Markdown files
  in the repository and against plain text that uses each one's characters: **left off, with the reason in
  `options()`**: `insert` (`++x++`: it turns `**+ New**` into literal asterisks), `math_dollars` (`$PATH, ($a)` and
  `*$x*` became maths), `underline` (`__x__` is strong in CommonMark), spoiler, greentext, subtext, shortcodes, grid
  tables, block directives, header-id prefixes, the Obsidian and Phoenix ones and every `attributes` extension (a
  document must not set an element's attributes). `^` and `~` pair up, so a caret or tilde in plain text is written
  `\^` or `\~` (a Rust test holds that). The three shipped documents read the same with the extensions on as with
  GitHub's four alone (`options_leave_the_shipped_documents_alone`), the page takes an alert's kind from five words
  and a footnote's number from a whole number, and a tree with a kind it does not know is skipped, as before.
  `help_body_dom.test.js`: the sample grew at its end, so `hb_doc` begins as it did (its first 16 nodes are the old
  golden file's), and `hb_ext2` holds the new kinds with hostile and malformed values; the other four golden files
  are unchanged. No new dependency; `Cargo.lock` unchanged. The Rust tests of `docs.rs` were run in the workspace
  (13 pass, clippy clean); `cargo deny` and the app build were not.
- **Slice 46: the Scripts panel's message box, log, player box and live summary build their markup with calls**
  (`73_wg_scripts.js` `drawMsg`, `drawLogNow`, `drawPlayer`, `drawLive`). A script's name, the text it shows, the
  items the player carries, an actor's id and the animation it plays, the OpenMW Lua line (its backend, note, failing
  scripts and resource folder) and the folder the person chose were written into the markup with `escHtml`; they are
  text and attribute values now. None of these had a test: `scripts_dom.test.js` (new) holds 18 golden files made on
  the string-built code and unchanged by the conversion (a message with one and with three buttons, the log with
  every kind of line and its 200-line cap, the player with and without items and dead, the summary in each state, no
  Lua, Lua off and starting, the actors and their 40-actor cap), the ten hostile strings in every one of those
  places, and the wiring (a button chooses, a field sets, Set carries or drops an item). Six places leave the
  baseline. The Which list and the state panel stay for the next slice. `boot.js` not run here.

- **Slice 47: the Scripts panel's Which list, state panel and globals list build their markup with calls**
  (`73_wg_scripts.js` `drawWhich`, `drawStateNow`). Script names, ids, locals and globals were written into the
  markup with `escHtml`; they are text now. `scripts_state_dom.test.js` (new) holds 22 golden files made on the
  string-built code and unchanged by the conversion (`wch_*`, `stt_*`), the ten hostile strings in every field.
  Three places leave the baseline (45 -> 42). `73_wg_scripts.js` is finished. `boot.js` not run here.

- **Slices 48 to 50: the Tools panel builds its markup with calls** (`48_wg_tools.js`). 48: the four fixed panes
  (Review, Landscape, Overlays, Links), `row` and `sw` return nodes. 49: the plugin selects, the review line and
  the check list. 50: the Landscape info line, the navmesh agent select, the where-used list and the providers
  output. Cell names, plugin and review names, notes, paths and labels are text now. 37 golden files made on the
  string-built code and unchanged by the conversion (`tpn_*`, `trv_*`, `tli_*`, `tlu_*`, `tlp_*`; the ten hostile
  strings in every field, the 300 and 400 caps, the wiring). Twelve places leave the baseline (42 -> 30); the sweep
  finds nothing in any mode and reaches 5 of the 30. `48_wg_tools.js` is finished. `boot.js` not run here.

- **Slice 51: the Lua panel builds its markup with calls** (`50_wg_editor_lua.js`: `showLua`'s hints, `drawLua`'s
  notes and its findings and scripts tables, the chart's error line, `luaSource`'s numbered source). Script paths,
  findings, notes, errors and source lines are text now. `lua_dom.test.js` (new), 15 golden files made on the
  string-built code and unchanged by the conversion, the ten hostile strings in every field. The chart itself,
  Mermaid's SVG, is the one place left writing markup, on purpose (D11, decided 2026-12-07): Mermaid draws it at
  `securityLevel:'strict'`. `html_sinks.js` takes a `// html-ok: <reason>` mark for such a place and prints it.
- **Slice 52: the mesh viewer's block fields, maps, shapes and textures build their markup with calls**
  (`41_wg_meshview.js`). Field names and values, shape names, texture paths and errors are text now.
  `meshview_dom.test.js` (new), 20 golden files. 30 places -> 20 (four converted here, five in 51, one marked).
  `boot.js` not run here.
- **Slice 53: the mesh viewer's panel builds its markup with calls** (`41_wg_meshview.js` `panel`; `treeHtml` and
  `drawOrderHtml` became `treeEl` and `drawOrderEl`). Version labels, paths, block types and names, notes and skip
  reasons are text now. 12 golden files (`mvp_*`). The old draw-order row's title left a block's index and counts
  unescaped; they are numbers from the engine, not reachable from a mod (as D9 b). `41_wg_meshview.js` is finished;
  20 places -> 19.
- **Slice 54: the Dialogue window's topics build their markup with calls** (`50_wg_editor_dialogue.js`: the kind
  tabs, the topics list and its "more" row, a topic's responses in their Topic and Journal shapes, both error
  lines). Topic ids, speakers, texts, plugins and quest names are text now. `dialogue_dom.test.js` (new), 14 golden
  files. 19 places -> 14; every one left is in Robin's parts (Phase 4) or our own fixed text.
- **Phase 4, Robin's parts: the load-order report, the no-engine and no-WebGL notes, the door tip, the cell stats
  card, the cell picker and the mode hint build their markup with calls** (slices 55-56; `11_events.js`,
  `18_cellpreview.js`, minimal diffs). Plugin names, order sources, errors, cell names and door targets are text
  now. Slice 55 recorded 25 golden files on the old code first (`evt_*`, `cpv_*`), unchanged by the conversion.
  `Tnode(key, vars)` (`05_text.js`) fills a wording's `{name}` with an element where one is given and plain text
  otherwise. `moreHtml` is gone. 14 places -> 4, all our own fixed text; the sweep reaches all 4 and finds nothing.
  **Language packs:** every pack string is now plain text, so markup such as `<b>` in a pack shows as written.
  `report.missing_plugins` and `report.order_none` now hold only their bold opening words; the rest is in the new
  keys `report.missing_plugins_tail` and `report.order_none_rest`; the page makes `{source}` and `{cell}` bold
  itself; `vp.noengine_body` uses a real ’ (and now names Wraithguard). Packs should drop their `<b>` tags and add
  the two keys; `viewcore/data/catalog.json` and the template `lang.en.toml` have them.

### Changed (as the game and the Construction Set do: read in Ghidra, 2026-12-07; notes `cs-ghidra/archive/r11.md` to `cs-ghidra/archive/r20.md`)

- **Script Edit warns where the CS's compiler or the game goes wrong** (`check.rs`; `cs-ghidra/archive/r11.md`, `cs-ghidra/archive/r12.md`, `cs-ghidra/archive/r15.md`).
  The compiler's output is unchanged. The CS: a `;` inside a string starts a comment; MessageBox `%`s counted over
  the whole line, 10 or more refused; `else if` (read as `else`, the condition dropped); `->` inside a string or
  twice on a line; a line of 512 characters or more; a lone CR; a Say text over 511 bytes; `Random` without a
  literal non-zero maximum, `GetArmorType` without a literal part (0, the helmet, is fine); `2.5`, `1e3` or `0x10`
  in an integer slot (`cs_slots` now tells integer, float and SetDelete's 0/1 apart); `set x to-1`; the 4096-byte
  block of local names; a name hidden in its own keyword (`short s`, `float f`); a comma in an expression; a leading
  symbol. The game: `==` between a float and a literal a 32-bit float cannot hold (never true); a literal `/ 0`
  (the script is killed); a second comparator in one condition (dropped); `Journal` inside an `if` (fails);
  PlaceAtPC/PlaceAtMe with a count of 0 or less; a short or long set to a literal out of its range. A new **info**
  level: OnActivate after an earlier `return`, a `while` whose body sets none of its condition's variables, and a
  start script calling a function that needs a reference with no `ref->`. Nesting now warns at the 11th level, where
  the CS refuses (it was the 10th); the 20-`elseif` warning is softer (the game has no limit); a reference with no
  placed object says the whole script stops working.
  Also (`cs-ghidra/archive/r15.md`): `set a to a-1` (the CS reads `a-1` as one word and refuses it; `a - 1` is fine), `(player->`
  with the parenthesis glued on (misread), and a `;` comment before a lone CR.
- **The Preview runs MWScript as the game does** (`73_wg_scripts.js`; `cs-ghidra/archive/r12.md`). A script that errors is dead for
  the session, for every reference using it; division by zero kills it; int/int arithmetic truncates and a
  function's result is a float; floats are 32-bit (`set f to 0.1` then `f == 0.1` is false); shorts wrap at 16 bits
  and longs at 32; a condition takes one comparator; OnActivate is cleared when read; MenuMode is 1 while a
  MessageBox with buttons or the dialogue rehearsal is open; StopScript then StartScript keeps the locals;
  GetDistance to a target that is not loaded or in another interior is 3.4028235e38; PlaceAtPC/PlaceAtMe with a
  count of 0 or less places nothing; an endless `while` is stopped with a line saying the game would hang.
  `scripts_quirks.test.js` (new).
- **Dialogue as the game reads it** (`dialogue.rs`, `dialogue_graph.rs`, `verify.rs`; `cs-ghidra/archive/r14.md`). Hyperlinked
  words: a case-insensitive prefix after the text's start, a space, a newline or a quote, no end-of-word check
  ("Balmora" links inside "Balmoran"), the first topic in load order wins, `@word#` marks are honored; Map and Flags
  follow. A deleted response stays in the chain as an anchor, and a later plugin re-adding it leaves it deleted
  in place. A response a later plugin gives an empty or unknown previous response goes to the top of the topic,
  not the end. The player's faction rank: a member at or above the rank, -1 for any. The topic list ignores
  disposition, a click and a greeting test it; a click with no response falls back to Info Refusal; Service
  Refusal's test is reversed. Only Greeting 0 to 9 are tried, the first match wins. The speaker's rank is compared
  whenever it is not -1, and a new response starts at -1. A duplicate journal index or a second quest name is a
  warning naming the response the game uses, not an error.
- **References and land** (`cs-ghidra/archive/r13.md`). A later plugin's record for a reference that leaves out its position,
  rotation or scale keeps the earlier plugin's (`ordercore::refs::inherited_from`, `build::carry_geometry`): so a
  later plugin cannot reset a scale to 1, since the CS never writes a scale of 1. A scale outside 0.5-2.0 is
  clamped, as both programs do, not refused (`places.rs`); Verify warns on a loaded one, and on a patch LAND that
  drops the heights an earlier plugin's LAND has. The land's triangles are cut as the game's and the CS's mesh
  is, a checkerboard: a quad whose x and y are both even or both odd from (x,y) to (x+1,y+1), any other from
  (x+1,y) to (x,y+1) (`physcore`, `luarun.rs` `ground`, `17_cell.js`, `18_cellpreview.js`), and Gardenfell's
  groundcover sampler places on it too (patch 0031). The game's own ground-height query reads the stored heights
  and picks the triangle by the same rule (`cs-ghidra/archive/r21.md`). The old single diagonal matched Groundcover Generator's
  placements, not the game's ground, so on half the quads Gardenfell's grass now sits a little differently.
- **Sky and fog** (`25_sky.js`; `cs-ghidra/archive/r20.md`). Stars fade out from Sunrise Time minus Stars Pre-Sunrise Finish, over
  one fade (04:00-06:00 in vanilla), and fade with the weather's Glare View; sunrise and sunset colors peak at the
  middle of their window; the sun moves on the game's straight path with its constants (the -0.268 tilt was
  OpenMW's); land fog depth ramps between night and day over Fog Depth Change Speed from sunrise and sunset;
  underwater fog follows the game's four fixed anchors. `sky_timing.test.js` (new). The ini's Fog Depth Change
  Speed and Sun Glare Fader Max are not read yet (the game's defaults are used).
- **Verify and the record forms follow what the CS and the game accept** (`verify.rs`, `50_wg_editor_build.js`,
  `50_wg_editor_record.js`, `53_wg_record_forms.js`; `cs-ghidra/archive/r17.md`, `cs-ghidra/archive/r18.md`, `cs-ghidra/archive/r19.md`). Now warnings, not errors: a class
  with an attribute or skill twice (both log "contains invalid data" and load it), a leveled-list entry with no id
  (both drop it), a race's height or weight out of range, a spell with no effects, a magnitude maximum below its
  minimum (the game's spell-making menu refuses it, the CS does not). Now info, a new level Verify draws apart:
  missing class, race and birthsign descriptions, and the required globals, which the game creates at startup
  (Day 17, DaysPassed 1, GameHour 12, Month 7; PCRace is never required). Enchantment over capacity says it is the
  player's enchanting rule. A sound's `.mp3` twin is looked for only under a `vo` folder, first, as the game does.
  The forms take the CS's clamps: weapon damage minimum 0 and maximum 1 up, kept in order as you type; NPC level
  0-65535; the unconfirmed 0-255 marks on disposition, reputation, rank, gold, health and AI are gone. A missing
  icon previews as `Icons\Default Icon.tga`.
- **The NPC form takes the rest of the CS's limits** (`cs-ghidra/archive/r21.md`): health, magicka and fatigue 0-65535, disposition
  0-100, reputation 0-255, Fight, Flee and Alarm 0-100, Hello 0-65535, and the AI packages' duration 0-24, time of
  day 0-23 and idle chances 0-100; the eight attributes 0-255 now sit on the field a real NPC has (they were on
  fields no NPC record carries). A skill above 255 is marked as one the CS resets to 0, not to 255. Verify warns on
  a loaded NPC's disposition, or an actor's Fight, Flee or Alarm, above 100; "no magic effects" is a warning on
  Enchanting and Alchemy too (the CS accepts it; the game's menus only refuse to make one).
- **Actors and the first-person body** (`77_wg_ai.js`, `71_wg_walk.js`; `cs-ghidra/archive/r16.md`). An actor over its capacity
  (fEncumbranceStrMult x Strength) stops; an NPC's walk is divided by its race's weight; a guard fights a werewolf,
  or a creature fighting an NPC, at 100; iWereWolfFightMod; a flyer's height comes off the fight distance; a
  running jump launches 0.707 up and 0.707 forward, and fJumpRunMultiplier's default is the exe's 1.2 (OpenMW's is
  1, so a jump is higher where the load order leaves it out). The weights, burden, werewolf and guard states are not
  fed by the scene yet, so only the jump changes what the Preview does today. `ai_r16.test.js` (new).
- **The Preview's NPCs are fed what those rules need** (`commands.rs` `scene_scripts`, `viewcore::World::item_weights`,
  `73_wg_scripts.js` `actorOf`): each NPC's race and sex with the races' weights from the load order, base Strength,
  and the weight of every item an actor carries. So a heavier race walks slower, and an actor whose carried weight
  passes 5 x Strength stops. A running jump goes 0.707 up and 0.707 forward, a standing one straight up
  (`06_gl.js`, minimal diff). An auto-calculated NPC has no stats here, so it never stops for weight; Feather,
  Burden and fortified or drained Strength are not counted.

### Changed (as the game and the Construction Set do: Ghidra notes `cs-ghidra/archive/r22.md` to `cs-ghidra/archive/r26.md`, 2026-12-07)

- **Script Edit knows the CS's console words** (`cs-ghidra/archive/r22.md`). The 53 words of the CS's keyword table after the
  language words (ToggleAI, ToggleCollision, ToggleGodMode, FillMap...) are valid in a script: the CS compiles each
  to its opcode and the game runs them. Script Edit called about 38 of them unknown; now it compiles them as the CS
  does (BetaComment and CreateMaps emit nothing). ToggleAI's alias is `TAI`; `TA` was wrong. Nothing that compiled
  before compiles differently.
- **The Preview runs these as the game does** (`73_wg_scripts.js`, `cs-ghidra/archive/r22.md`): AddItem adds the count's size, and a
  count of 0 adds 1 with the game's "Count of 0 not allowed on items"; RemoveItem of 0 or less removes nothing;
  GetSquareRoot kills the script unless its argument is a local of 0 or more; `Random 0` kills it, and Random never
  passes 32767; a frame is capped at 0.2 s (it was 0.1); a reference deleted by SetDelete stops running its script.
- **Footsteps and creature sounds come from the animation's text keys** (`viewcore/src/anim.rs`,
  `91_wg_animsound.js` (new), `cs-ghidra/archive/r24.md`): `Sound:` keys play their sound and `SoundGen:` keys their creature's SNDG
  sound (Left, Right, SwimLeft, SwimRight, Moan, Roar, Scream, Land), when the animation's clock passes them; an NPC
  plays Left and Right as foot sounds. The first-person body keeps its stride timing (the Preview's own) and no
  longer plays made-up swim steps. Not modeled: an NPC's boots (steps use bare feet) and a key's pitch.
- **The record forms are laid out as the CS's dialogs** (`53_wg_record_forms.js`, `cs-ghidra/archive/r24.md`): the NPC form has the
  eight attributes and health, magicka and fatigue; level beside class and rank beside faction; gold with the AI.
  The Creature form has Attack 1-3 and a None movement box. NPCs' and creatures' persist flag reads "Corpses
  persist". Spell and Enchanting effects run Range, Attribute/Skill, Effect, Area, Duration, Min, Max; a potion's
  effects have one magnitude, and its value follows them; an armor's weight class sits beside its weight.
  An **AI** section on NPCs and creatures holds Fight, Flee, Alarm, Hello, barter gold, the 18 barter and service
  flags, the AI packages as rows (Wander, Travel, Escort, Follow, Activate: add, reorder, remove, with the CS's
  limits) and the travel destinations. Armor and clothing get a **biped grid** (slot, male part, female part, the
  parts offered from BODY records of the right kind; up to 7 rows, as the CS's armor dialog has). **Head and Hair**
  offer the race's and sex's head and hair parts, as the CS's lists do. A **Dialogue** button opens the Dialogue
  window's In game tab with that actor speaking. An NPC's or creature's model reads "Animation file". Adding a
  package of a kind the actor had none of no longer fails (`edit::coerce`).
- **The sun, fog and land** (`25_sky.js`, `commands.rs`, `places.rs`; `cs-ghidra/archive/r20.md`, `cs-ghidra/archive/r23.md`). The sun disc fades in
  over Sunrise Duration from Sunrise Time and out over Sunset Duration from Sunset Time, invisible at night, capped
  by the weather's Glare View; it turns to the Sun Disc Sunset Color only over the last stretch before sunset, with
  no sunrise tint. Fog starts at far - depth x (far - near) and ends at far, so depth 0 is a hard edge at the far
  distance. Fog Depth Change Speed and Sun Glare Fader Max are read from Morrowind.ini or openmw.cfg. Land that
  has heights but no normals is lit flat, as the game lights it. New land with the default texture is written as the
  CS's first height stroke writes it: heights only, no VTEX.
- **Verify** (`cs-ghidra/archive/r23.md`, `cs-ghidra/archive/r25.md`, `cs-ghidra/archive/r19.md`): a LAND with heights but no normals, and an exterior cell with flags of
  0x100 or more (the game reads it as a corrupt interior), are warnings in the game's own words; a path grid point
  with more than 255 links is an error in a patch (the CS stores the count in a byte); a region whose weather chances
  don't total 100 is a warning, not an error (both programs only log it); a faction naming an attribute or skill
  twice is a note (neither program checks it). On a Morrowind.ini install (plain or MO2), a note lists, per archive,
  the loose files that are not newer than it: the original engine uses the archived copy there (it looks in the
  archives first and switches an entry off only for a newer loose file), while Wraithguard shows the loose one.
- Comments that overstated the CS: it writes a plugin's own masters (it does not force Morrowind.esm), nothing
  forces actors persistent, and Land Mult scales the CS's mouse drag.
- **Gravity is the game's** (`cs-ghidra/archive/r26.md`): 627.2 units a second squared (9.8 x 64), read where the game builds its
  physics settings and uses it for a jump. It was 686-690; the Preview's physics now counts 64 units to the meter,
  and a jump is a little lower.
- **Drop to ground works as the CS's F key** (`50_wg_editor_move.js`, `cs-ghidra/archive/r26.md`): from each of the object's lowest
  vertices, straight down, to the nearest surface (a hit 0.1 or more below; outdoors the land too, even above, which
  lifts a sunk object), for the whole selection; only the height changes. Vertices are taken in their rest pose.
- **Lighting mode 0 as the game's light manager sets it** (Gardenfell patch 0032, `06_gl.js`, `cs-ghidra/archive/r26.md`; Static
  approved the vendored change): a shape whose vertex colors are its emissive source is drawn with lighting off, its
  texture times its vertex colors, as before; one whose source is 0 or 2 is its texture times its material's
  emissive, the vertex colors unused, where it showed the vertex colors.
- The Object Window's deleted mark says the CS writes "DELETED"; the game's `X<name>.KF` beside `X<name>.NIF` is found
  with or without the X `.nif` (a test).
- **NiSortAdjustNode sorts as the game's does** (Gardenfell patch 0034, `preview.rs`, `10_preview.js`, `06_gl.js`;
  `cs-ghidra/archive/r26.md`; Static approved the vendored change). A node with mode 1 (off) keeps its subtree's blended shapes
  together, in tree order, unsorted; mode 2 (subsort) sorts its subtree as one unit, its shapes among themselves; both
  take their place in the far-to-near order by the group's center. Mode 0 and any other value change nothing. The
  game draws an "off" subtree at once during its walk; keeping it together is the nearest the page's sort comes. The
  mesh payload gains a section at its end; an older one reads as having no groups.
- **Particles under lighting mode 0** follow the same rule as shapes (`28_particles.js`).
- **NPC footsteps by their boots** (`cs-ghidra/archive/r16.md`, `cs-ghidra/archive/r24.md`): the engine sends each NPC's boots weight class (by the load
  order's iBootsWeight, fLightMaxMod and fMedMaxMod), and the steps play light, medium or heavy, bare without boots,
  and the water pair where the feet are under the water's level. The game's rule for which boots an NPC wears was
  not read; the first boots in its inventory are used.
- **A flying creature's height comes off the fight distance**, as the game takes it (`77_wg_ai.js`; the creature's
  Flies flag is sent with the actor).
- Gardenfell patch 0033, comments only: the root transform, the detail map's UV set and the `.kf` pairing now say
  what Morrowind.exe does, or that it was not found.
- **NPCs put on armor and clothing as the game does** (`commands.rs` `auto_equip`, `cs-ghidra/archive/r27.md`): a pass over the
  inventory in order; a piece of armor is worn if its rating times the NPC's skill for its weight class, over
  iBaseArmorSkill, beats the piece already in that slot and the NPC's Unarmored threshold; clothing goes by value
  within its slot; boots and shoes, and gauntlets and gloves, take each other off; beast races skip head and foot
  pieces. The foot sounds follow the boots left on. An auto-calculated NPC (no skills here) still takes its first boots.
- **Guards, werewolves, the player unseen** (`77_wg_ai.js`, `73_wg_scripts.js`): an NPC of class "guard" fights a known
  werewolf (the Global PCKnownWerewolf) at 100, as the game rules; an invisible target, or one above 74 Chameleon,
  starts no fight and gets no greeting. The Scripts panel's Game state has **Player invisible** and **Player
  Chameleon %** to try those rules, since the Preview has no player effects.
- **Weight and Strength:** an NPC's and its race's abilities add Burden and take off Feather, and Fortify and Drain
  Strength change its capacity, as the game counts current Strength. Spells in force and enchanted items are not
  counted.
- **The sun's glare tints the screen** (`25_sky.js`, `06_gl.js`, `weather.rs`; `cs-ghidra/archive/r27.md`): as the game draws it, a
  full-screen wash in Sun Glare Fader Color (white if the ini doesn't say), strongest at midday looking at the sun, gone
  15 degrees off it (Sun Glare Fader Angle Max), with nothing in the way hiding it. Outdoors, above water.
- **NoSorter:** a blended shape with the flag is drawn unsorted, with or without an alpha test, as the game's alpha
  sorter refuses it. The game's 3 animation slots against OpenMW's 4 are written down in `anim.rs`.
- Gardenfell's `patches/check_series.sh` works in a folder whose path has a space in it.
- **The game's animation slots are documented right** (`viewcore/src/anim.rs`, `cs-ghidra/archive/r28.md`): the game's Special slot is
  the left arm (the left clavicle, arm, hand and fingers); Upper is the spine, neck, head, right arm and weapon bone;
  Lower the pelvis, legs and tails; the three are separate bone sets with their own clocks, root motion from Lower. So
  OpenMW's LowerBody, Torso plus RightArm, and LeftArm are the game's three (the note before said LeftArm had none).
- **NiSortAdjustNode groups are drawn when the game draws them** (`06_gl.js`, `cs-ghidra/archive/r28.md`): before the sorted blended
  pass, an "off" group with the NoSorter shapes, a "subsort" group sorted far to near among itself. The page still
  draws NoSorter shapes after all solids, where the game draws them in tree order among them (labeled as the page's).
- **A fall stops speeding up at 4005.5 units a second**, the game's cap (`71_wg_walk.js`, `06_gl.js`, physcore).
- The weather tests no longer share a temporary folder when run in parallel (three failed at random in CI).
- **Constant effects count wherever the game counts them** (`npc.rs`, `commands.rs`, `73_wg_scripts.js`; `cs-ghidra/archive/r27.md`): a
  constant-effect enchantment on an item an NPC ends up wearing adds its Burden, Feather and Strength change, as the
  game applies it while worn; a creature's own abilities (its spell list) count as an NPC's do; and an ability a script
  adds or takes away (AddSpell, RemoveSpell) changes the sums while the Preview runs. **Cast** (on its target) and
  **ExplodeSpell** (on the caster) apply a spell's Burden, Feather and Fortify or Drain Strength for its duration on
  the Preview's clock and take them off when it ends; casting the same spell again restarts it (assumed, not read in
  the exe). The log names what was applied and says when a spell's other effects are not worked out. Every modeled
  effect lands on the target whatever its range, and area is not modeled.
- **A script's Cast lands where the game lands it** (`73_wg_scripts.js`, `cs-ghidra/archive/r30.md`): the caster is the script's own
  reference (a global script casts nothing); Self effects land on the caster, Touch and Target effects on the named
  target, everything on the caster for ExplodeSpell; Burden, Feather and Fortify or Drain Strength roll a whole number
  between their minimum and maximum once per cast; the same spell from the same caster replaces its last cast, from
  another caster adds a second. A Target spell's projectile is not modeled.
- **NPCs hold their torch when the game's NPCs do** (`18_cellpreview.js`, `npc.rs`, `cs-ghidra/archive/r30.md`): indoors whenever the
  cell is dark (its ambient summing under 0.8), at any hour; outdoors from 20:00 to 6:00 when the weather is dark
  enough (its ambient under 0.6, under 1.2 after 20:00). The first light it can carry, in inventory order, in place
  of the shield. Changing the weather redraws them. It was OpenMW's rule, night only.
- **What the game plays on the left arm** (`cs-ghidra/archive/r29.md`): a script's PlayGroup and LoopGroup play on all three of the
  game's slots, the whole body (the Preview's per-bone-group mask is OpenMW's); no group the game plays on the left
  arm alone was found. Comments say so in `anim.rs` and `73_wg_scripts.js`.
- **A spell's area reaches the actors around its target** (`73_wg_scripts.js` `areaActors`, `npc.rs`, `cs-ghidra/archive/r30.md` 3): a
  Cast's or ExplodeSpell's Touch or Target effect with an area also lands on every other living, enabled actor (the
  player, the scene's NPCs and creatures, those a script placed) within area x 22.1 units of the actor it hit, with
  the same magnitude; the caster is never in its own area, and Self effects have none. The log names each actor
  reached. The spell table sent to the page carries each effect's area (a new last column of `spell_effects`). The
  game measures to body centres; the Preview measures between positions.
- **Resist Magicka works against a Cast's Burden and Drain Strength** (`73_wg_scripts.js` `castSpell`, `npc.rs`,
  `commands.rs`; new note `cs-ghidra/archive/r31.md`): what lands is the magnitude less the target's Resist Magicka (less its
  Weakness to Magicka, which makes it stronger) as a percent, and nothing at 100 or more; the log gives the roll and
  the share resisted. Feather and Fortify Strength are never resisted, as in the game. An actor's Resist Magicka comes
  from its abilities and worn constant enchantments, and AddSpell / RemoveSpell move it (`actor_consts` and
  `ability_consts` gain it as a last column). The game's Willpower and Luck saving throw adds under one point for these
  effects and is left out.
- **The unpatched game's script bugs, in Script Edit** (`check.rs` `game_bugs`; new note `cs-ghidra/archive/r32.md`, from the
  Morrowind Code Patch's list of fixes, checked in Ghidra where it mattered): `Random` with a multiple of 256 (a
  warning: the game crashes); a set of locals 65-84 to an expression naming a global or an object; `PlaySoundVP` and
  `PlaySound3DVP` with a volume (the game ignores it); `SetAngle` on the U, V or W axis (only the Code Patch has them);
  reading a global script's local through the script's id (the game reads the wrong script's local); `AddItem` of a
  levelled list (the game adds the list itself). Each names the Code Patch as the fix.
- **The Preview runs those the unpatched game's way**: `PlaySoundVP` and `PlaySound3DVP` play at full volume, and a
  global script's local read through its id gives the reading script's own local of the same type and place (0 if it
  has none; logged once; writing still works).
- **Verify warns of land above 32767 units** (`land_too_high`): the Construction Set builds it, the unpatched game
  draws it wrong.
- **The walk's game-setting fallbacks are the game's own** (`commands.rs` `MOVEMENT_GMSTS`, `71_wg_walk.js`): when no
  plugin sets them, walk 150-300, run 1.5, athletics 1.5, encumbrance 0.75, sneak 0.5 and fly 300, as the AI already
  used (they were 100-200, 1.75, 1.0, 0.3, 0.75 and 50). The greeting distance multiplier and greeting time fall back to 10 and 3.
- **The Ghidra project's Morrowind.exe had the Morrowind Code Patch applied** (new note `cs-ghidra/archive/r33.md`, with the
  list of functions the patch changed, `mcp_changed_functions.txt`): readings of the patched game, compared with the
  untouched `Morrowind.Original.exe`, are corrected to the unpatched game:
  - an NPC's walk is scaled up by its race weight (heavier races cover more ground), not divided by it (`speeds`);
  - a `Cast`'s magnitude reaches its top value only on one draw in 32768, as the game rolls it (`castSpell`);
  - NPCs take the first light in their inventory in the dark, whether or not it can be carried (`npc.rs`).
  METHOD.md now says to read the original; the cited places still to recheck are listed in r33.
- **The rest of r33's list, rechecked** (new note `cs-ghidra/archive/r34.md`): the fight score, carrying capacity, the
  light-and-shield swap, head tracking and the script loop are the unpatched game as read; the Code Patch changed only
  some script command cases. Two of those now run the unpatched game's way in the Preview: `MoveWorld` on Z moves the
  speed plus the frame time every frame, and `GetAngle` on an NPC or creature reads its placed (or last `SetAngle`)
  rotation, not the way it has since turned. Script Edit notes the first.
- **The last cited places, rechecked** (new note `cs-ghidra/archive/r35.md`): notes only. In the unpatched game, a plugin's
  moved reference is matched by the master's place ANDed with its load-order slot, falling back to any reference in the
  cell with the same index; spell-casting fatigue multiplies its base; CellChanged's frame-start copy is the Code Patch's.
  r12, r16 and r25 are corrected; the bone sets, the area hit test and the camera stand.
- **The patch build warns when the unpatched game would look up a changed reference in the wrong plugin**
  (`build::master_slot_warnings`, `cs-ghidra/archive/r35.md`): Morrowind.exe finds a reference by ANDing its master's place
  in the patch's master list with that master's place in the load order; when a patch skips a plugin between its
  masters (Morrowind.esm and Bloodmoon.esm with Tribunal.esm loaded, say) the two disagree and the game may change
  another plugin's reference with the same index. The build log names the master and how to avoid it.
- **Write the patch: "Declare the plugins in between as masters"** (`Plan::fill_masters`, `editBuild`'s
  `fillMasters`): every plugin loaded before the patch's last master is declared too, so each master's place in the
  list is its place in the load order and the warning above cannot arise. Off by default (the patch then needs those
  plugins); not for a plugin edited in place, which keeps its own masters.
- **Head tracking and the AI's swim depth follow the load order's game settings** (`77_wg_ai.js`,
  `commands.rs` `AI_GMSTS`; `cs-ghidra/archive/r36.md`): fMaxHeadTrackDistance, fInteriorHeadTrackMult and fSwimHeightScale
  were fixed numbers; a plugin's values now apply, the unpatched exe's 400, 0.5 and 0.9 when none sets them.
- **Verify notes a game setting the game does not know** (`verify.rs`, `editcore/data/gmst_names.txt` from MWSE's list):
  an info, since nothing in the game reads it (a script, Lua or another tool may), with the known name one or two
  letters away when there is one ("Did you mean fMinWalkSpeed?").
- **The editor's Game Settings list shows a category, the value and the game's default** (`editcore/src/gmst.rs`,
  `columns.rs`; `cs-ghidra/archive/r36.md`). Category is Wraithguard's own grouping by the words in a setting's name
  (Movement, Combat, Magic, Social, Crime and sneaking, Services, Werewolf, Levelling, AI, Sound, Graphics,
  Respawning, Fatigue; Text for the s* settings, Other for the few left over). Game default is the unpatched
  Morrowind.exe's own value for each of the 341 number settings, read from its table of defaults: what the game uses
  when no plugin sets one. A float shows at its file precision (0.3, not 0.30000001). The filter box matches the
  new columns, so typing "Movement" lists that group. Text settings have no default here: that is game text.

### Changed (internal)

- **The Ghidra project carries our names** (`cs-ghidra/names.tsv`, Static approved 2026-12-07): 397 functions of
  the Construction Set and Morrowind.exe renamed from the notes r1-r21 (a `GUESS_` prefix where a note was not
  sure), each with a one-line comment naming its note; 29 data tables labeled; 86 parameters named where the code
  made the role plain. Every row keeps the old `FUN_` name, so any of them can be undone. `METHOD.md` says so.

- **GLAM step 1: the NIF node transforms in glam, bit for bit** (Gardenfell patch 0030, `GLAM-PLAN.md`).
  `apply`, `rotate` and `mul` use glam's `Mat3`/`Vec3`; a test compares them with the old code on 200,000 random
  cases (both zeros, subnormals, large values) and the shapes a node tree makes.

## 5.0.7

### Fixed

- **The page no longer polls a link nothing serves** (`45_wg_nav.js`): `WgNav.poll` asked the Python app's loopback
  (`wg_post`, gone since 5.0) when a `poll` link was set; nothing sets one now. MANIFEST's stale `wg` line went with it.
- **A GetFactionReaction statement is compiled with its amount** (`compiler.rs`; `cs-ghidra/archive/r7.md`): the game reads an
  amount after the two factions for Get as for Set and Mod, and the Editor's compiler wrote none, so the game read the
  next instruction's first bytes as the amount and the rest of the script wrongly. It now writes the amount given, or
  0 with a warning (the Construction Set refuses it without one). In a condition no amount is written, as there.
- **NIF 4.0.0.0 and 4.0.0.1 meshes are read** as 4.0.0.2 (the game takes 3.3.0.4 to 4.0.0.2, `cs-ghidra/archive/r6.md`; Gardenfell
  patch 0028); Check meshes refused them. Check meshes also notes every root after a mesh's first, which the game
  never attaches.
- **A plain record after a move edits the moved reference where it stands**, as the Construction Set and the game
  do (read in Ghidra, `cs-ghidra/archive/r4.md`): a later plugin's record for a reference an earlier plugin moved is applied
  to it in the moved-to cell, its position included, however far the move went: the Construction Set saves a move
  in the home cell's record and carries every move out after all plugins load (`cs-ghidra/archive/r5.md`). Was: the reference went back home (Gardenfell patch 0023, now
  `0023-a-plain-record-edits-a-moved-reference-where-it-stands.patch`; `ordercore::refs::standing`; the Editor's
  winning reference keeps the move; Verify's NPC placements). `move_cases.json`: one case turned round, two new.
- **Interior cell names match whatever their case** in the viewer's scene keys, history, favorites, doors and the
  Editor (`CellKey.doorKey` everywhere), as the Construction Set and the game match them (`_stricmp`). Test:
  `editor/cellkey_fold.test.js`.
- **A text box keeps a newline its value begins with** (`50_wg_editor_record.js` `inputEl`): the old markup lost
  one to the HTML parser, so such a field showed without it and a change sent back dropped it (DOM-API-PLAN D9).
- **A creature's walk is played at its pace and keeps its feet on the ground** (`viewcore::anim`
  `accum_root`, `velocity`, `layout`). OpenMW accumulates an actor's movement on `bip01`, else
  `root bone` (`Animation::addAnimSource`, "bip01 is preferred"); the Preview knew only `Bip01`. A
  creature skeleton with only `Root Bone` (the spiders, and the daedra built like them) measured no walk
  velocity, so `playRate` held it at one speed whatever its pace - the shuffle - and its root motion was
  left in the clip instead of being taken off. Both now follow OpenMW's order. Test:
  `a_creature_walk_accumulates_on_root_bone_and_bip01_wins_when_both_are_there`. Not yet checked on a real
  creature's `.kf`.

- **A Biped creature animates by `xbase_anim` under its own `.kf`** (`viewcore::anim::windows_over`,
  `layout_over`, `layered_over`, `groups_over`; `World::biped_meshes`; `anim_sources` in the viewer). OpenMW
  gives a creature with the Biped flag the base animation (`[Models] xbaseanim`, `xbase_anim.nif` and its
  `.kf`) as its first animation source and its own `.kf` over it, a group taken from the last source that has
  it (`CreatureAnimation`). The Preview read only the `.kf` beside the mesh: a Dremora, which has the humanoid
  skeleton and no walk, idle or attack of its own, did not animate at all, and a biped whose own `.kf` lacks
  a walk (the magic archer daedra) slid at its pace. The creature's groups, their velocities and the layered
  clips now come from both files, each bone group from the source the group is taken from; a still picture is
  posed from the last source with an idle. `gardenfell-world` carries the flag as patch 0025
  (`ActorDef::biped`, `World::biped_meshes`, `World::is_biped_mesh`; `gardenfell/patches/`, `VENDOR.md`,
  written up for Robin in `NOTES-FOR-ROBIN.md`). Test: `a_biped_creature_walks_by_the_base_and_acts_by_its_own`.
  Not run on a real Dremora: only the mesh was at hand, not its `.kf` or `xbase_anim.kf`.

### Changed (as the Construction Set does: checked against `TES Construction Set.exe` in Ghidra, 2026-11-30)

- **The Editor will not delete what the Construction Set will not** (`50_wg_editor_record.js` `isDefaultObject`,
  `50_wg_editor_qmenu.js`). A record's Delete refuses the Construction Set's default objects, the records it
  makes itself at start-up: the six markers (`DoorMarker`, `TravelMarker`, `NorthMarker`, `PrisonMarker`,
  `TempleMarker`, `DivineMarker`), the gold (`Gold_001` to `Gold_100`), the six soul gems, the four default spell
  effects (`VFX_DefaultCast`, `Bolt`, `Hit`, `Area`) and `LootBag`. The player is marked deleted only after a
  yes, as the Construction Set warns it can crash the game. Deleting a reference refuses a blocked one (take
  the flag off in its dialog first) and one of a door's or a travel service's marker (change the door or the
  service instead); the reference is read for its flag first, and when it cannot be read the delete goes ahead
  as before.
- **Snap to Grid and Snap to Angle start at 64 units and 45 degrees**, the Construction Set's defaults (were 16
  and 15). Saved preferences keep what they hold.
- **A response's text past 512 characters gets a warning**: the game reads all of it, but the Construction Set warns
  past 512 when it loads the plugin and cuts it to 512 if the response is edited there. The change still goes to the
  patch.
- Test: `editor/cs_align.test.js`. Checked and already the same: new land at -2048 (128 units between
  vertices), the Cell View's columns (name, grid, reference count, path, in that order; a grid shown `x, y`; an
  unnamed exterior "Wilderness"), the references' Object ID, Type and Ownership (the Editor adds From), and a
  door's and travel service's markers as drawn markers, not references one can select.
- **A patch is saved as the Construction Set saves a plugin** (`editcore` `plugin.rs` `cs_layout`, `build.rs`
  `cs_order`; `cs-ghidra/archive/q1_save.md`). A fresh patch's records come in its order: GMST, GLOB, CLAS, FACT, RACE, SOUN, SKIL,
  MGEF, SCPT, REGN, BSGN, SSCR, LTEX, SPEL, the objects, each CELL with its LAND and PGRD, SNDG, then each topic
  with its responses (journals first; a topic's responses keep their order, so PNAM/NNAM are untouched). A plugin
  edited in place keeps its own order. Each record's flags are written masked to the three the Construction Set
  writes (0x20, 0x400, 0x2000; the header keeps its own); a deleted cell's DELE comes right after its NAME; a
  response's QSTN/QSTF/QSTR come after its BNAM. None of this changes what the game reads. A deleted record still
  keeps its body (the Construction Set writes a stub), so undeleting it before saving loses nothing. Tests:
  `build_cases.json`'s two fresh-patch cases now expect Npc, Npc, Cell (was Npc, Cell, Npc).
- **The record dialogs mark a number outside the Construction Set's range** (`50_wg_editor_record.js` `CS_RANGES`,
  `csRange`). An NPC's level 0-65535 and its other numbers and AI 0-255, a creature's stats, soul and skills 0-255,
  a faction's reaction -128 to 128, an object's, spell's or enchantment's other whole numbers 0 to 2^31-1; names,
  scripts and icons hold 31 characters. The Construction Set clamps silently on save; the Editor marks the field
  and keeps the value. Test: `editor/record_ranges.test.js`.
- **More load checks** (`editcore` `verify.rs`; `cs-ghidra/archive/q3_q6_dialogue_load.md`): a trap spell with no effects, one not on
  Touch, or an Absorb effect; a trapped soul that is not a creature with a soul value; two default Skin body parts
  for one race, sex, vampire and part (not Head or Hair; ids with ".1st" left out).
- **Path grid mode takes the Construction Set's keys** (`54_wg_pathgrid_edit.js`, `06_gl.js`, `50_wg_editor_move.js`;
  `cs-ghidra/archive/q7_pathgrid_keys.md`). A still right-click adds a point at the surface under the cursor, unlinked, and selects it
  (500 units out along the view with nothing under it); a right-drag still turns the camera (past 5 pixels; not
  under the WASD scheme, where the right button already looks). Ctrl+click links or unlinks the clicked point and
  keeps the previous one selected (it selected the clicked one). X or Y held while dragging a point keeps it on
  that axis. Shift+Delete does nothing. The Editor's own extras stay, listed apart in the keys sheet and the Keys
  panel. Test: `editor/pathgrid_cs.test.js`; the three Keys panel goldens (its hint).
- **Column titles as the Construction Set's**: the Cell View's "Cell Name" and "Ref Count"; the Object Window's
  AutoCalc, Ignores Resist, Silver Weapon, PC Start Spell, All <= PC, Item List, Creature List, Movement Type,
  Biped Anim, Enchantment (`editcore` `columns.rs`). Tests: the 13 `cells_*` goldens, `search_cases.json`,
  `link_cases.json` (titles only).
- **Path grid mode's Fix invalid points, on F11 as in the Construction Set** (`54_wg_pathgrid_edit.js` `fixInvalid`,
  `fixPoints`; `cs-ghidra/archive/r2_load_prefs.md`). In an exterior, a point in the sea (on or above the land, below 0) is removed,
  and one under the land is raised to the land + 5, or removed where the land is at or below 0. In an interior with
  water, a point below the water is removed. Then exact duplicates (equal x, y and z) and unlinked points go. It is
  one undoable change, with the count in a toast; an empty grid or one over 2000 points only gets a warning. Also on
  the Path grid button's menu. Test: `editor/pathgrid_fix.test.js`; the Keys panel goldens (its hint).
- **Verify follows the same rules** (`verify.rs` `fix_invalid_points`): a path grid point says what Fix invalid points
  will do with it (was: a warning past 16 units under the ground). Duplicates are exact positions only.
  `verify_cases.json`'s path grid messages changed with it.
- **Verify: an NPC placed twice.** Each NPC can have one reference in the world; the game and the Construction Set
  use only the first ("This npc has already been used"). Verify warns for an NPC the patch places or edits that
  another live reference also places, naming the cells (the winner when they share a cell). A patch that places no
  NPC adds no cost; the others are found through the Use Report's index (`Session::uses_of`), else a scan of the
  plugins that hold the id.
- **Verify: effects the Construction Set changes when it loads a plugin.** An enchantment's or potion's effect whose
  magic effect has no magnitude, or no duration, is set to 1 there; a constant-effect enchantment's effect that cannot
  be cast on self is removed. The flags are read from the load order's magic effects (`Session::magic_effects`),
  with a list of the base game's as the fallback.
- **The Object Window's weapon damage in six columns** (Chop Min, Chop Max, Slash Min, Slash Max, Thrust Min,
  Thrust Max), editable in place, as the Construction Set's (`columns.rs`; `search_cases.json`).
- **Script Edit: two more warnings.** `StopScript` naming the script itself only keeps it from running again (the rest
  of the run still happens); a bare name another script declares but this one does not names that script and
  suggests a declaration or `script.var` (`check.rs` `advice`, `check_script_with`).
- **Script Edit: the Construction Set's compiler, read in Ghidra** (`check.rs`; `cs-ghidra/archive/r1_compiler.md`,
  `r1_signatures.tsv`). Warnings only; the compiler's output is unchanged.
  - In a condition or a `set`, the CS reads a word as a variable first: this script's locals, then a global, then
    any other script's local, and only then a function or a record. A record id given there that is also such a
    variable name, or a function name that is also one, says so (`GetSoundPlaying "Drink"` where some script has
    a local `drink`). Statement form looks the id up directly and no longer warns.
  - A global or another word where the CS takes only a literal or a local ("Only local variables allowed": the
    Set/Mod stat values, SetPos and SetAngle, Journal's index, PlaceItem's coordinates, GetSquareRoot); a variable
    where it reads a plain number, which it reads as 0 (Position, Move, AddItem's count, PlaySoundVP, the AI
    packages, fades and the rest): a table generated from the decoded signatures (`cs_slots.rs`,
    `tools/gen_cs_slots.py`).
  - A comma inside a number: `AddItem gold_001, 1,000` adds 1.
  - AddToLevItem and RemoveFromLevItem with a first id that is not a leveled item, or an object of a kind it
    refuses (doors, enchantments, creatures, leveled creatures, activators, spells, body parts, statics,
    containers, NPCs); AddToLevCreature with a first id that is not a leveled creature.
  - The axis: in a condition GetPos and its kin need one X, Y or Z letter (`GetPos Zoo` is Z); a statement's axis
    is not checked by the CS, but SetPos and SetAngle need one.

### Added (Construction Set and CSSE render window)

- **Preview NPCs turn their heads** toward the nearest actor, or the player (the camera), by the game's rules
  (`cs-ghidra/archive/r9.md` 3): within 400 units (half in a plain interior), front half only, the game's angle limits and
  clamps, eased over 0.2 s. A setting beside "Fight on sight", on by default. The engine's animation links now carry
  each node's name (`preview.rs`; Gardenfell patch 0029), and the renderer turns one actor's head without touching
  others that share its skeleton (`R.setBoneTurn`). Tests: `head_turn.test.js`, `ai_headtrack.test.js`,
  `ai_headframe.test.js`.
- **A carried torch's light and flame follow its actor, and a static or activator a script moves glides** (drawn
  live once a script moves it; `previewMoveRef`, `movePlacedSystems`): both survive a scene rebuild. Test:
  `live_carried.test.js`.
- **A walk's velocity is measured as OpenMW measures it** (`viewcore::anim::velocity`): the accumulation node's
  position interpolated at the last Loop Start and Loop Stop keys (else Start and Stop), not the keys inside them.
- **Script Edit: three things the game does silently** (`check.rs`; `cs-ghidra/archive/r10.md` 4, 5): a Set or Mod stat
  function on a reference that is not an NPC or creature does nothing; `ref.var` on a record with no script is
  skipped; a function after `Choice` on its line is taken as button text and never run.
- **Preview AI: fight on sight** (Scripts panel, Game state, off by default; `WgAI.startsFight`): an actor whose
  fight score against the player reaches 100 within 7168 units starts combat, by the game's rule (`cs-ghidra/archive/r8.md` 3). Test:
  `ai_fightnear.test.js`.
- **The Preview's actors move at the game's speeds** (`77_wg_ai.js` `speeds`; `cs-ghidra/archive/r9.md`): walk from Speed between
  fMinWalkSpeed and fMaxWalkSpeed (creatures their own pair), run by fBaseRunMultiplier and fAthleticsRunBonus,
  swimming by the SwimRun pair; the animation's rate follows the pace. Settings from the load order, else the game's.
  Test: `speed.test.js`.
- **An NPC says its Hello voice line when it greets** (`WgAI.hello`): the Voice topic's first matching response, as
  the game picks it (speaker, cell, disposition, race, class, faction, rank, sex), through the Editor's dialogue
  links, when the Preview's sounds are on. Test: `hello_voice.test.js`.
- **The Preview's AI follows the game's rules** (`77_wg_ai.js`; read in Ghidra, `cs-ghidra/archive/r8.md`): a greeting at Hello x
  iGreetDistanceMultiplier from the player (no disposition), armed once and again past twice that, the NPC turning to
  face for iGreetDuration; fleeing by the game's flee score (Flee, health, distance) to a path grid node or straight
  away, until fFleeDistance; the fight score with disposition; wander idles picked as the game rolls them. The game
  settings come from the load order (`game_settings` `ai`), else the game's own defaults. Test: `ai_rules.test.js`.
- **The taint sweep's throwing flows are explained** (DOM-API-PLAN): eight test stubs that cannot match a hostile
  answer, none a page bug; the harness keeps binary answers whole (`navmesh_pathgrid` no longer throws).
- **Test from the camera** (Quick Menu, Render window; CSSE's): the test run starts OpenMW with the player at the
  camera's position and heading (`editTestRun` `position`, `rotation`; a startup script of `PositionCell` in an
  interior, `coe` and `Position` outdoors). Test: `test_run.test.js`, `testrun.rs`.
- **A plugin's master flag is read from its header** (`editor_rows`, WGOR version 2; `isMaster`), the extension when
  it cannot be read; the Object Window's "Defined in" marks a plugin whose flag and extension disagree. Test:
  `wgor_rows.test.js`, `objects_dom.test.js`.
- **Script Edit: an object reference nothing places** (`check.rs` `cs_placed`, `Session::placed_in_plugins`): the
  Construction Set refuses an id given to StartCombat, GetDistance, the AI packages and the like, or before `->`,
  unless it is the player or something in the world places it ("NPC/Creature not found"). Asked of the Use Report's
  index, else a scan up to 48 MiB of plugins; an id it cannot answer is left alone.
- **The topic editor shows deleted responses**, struck and red, with who deleted them, and the patch's new responses
  marked new, in their PNAM/NNAM order (`dialogue.rs` `resolve`; CSSE's). Test: `editor/dialogue_deleted.test.js`,
  `dialogue_cases.json`.
- **F1 opens the Use Report** for the selected object, or the Object Window's selected record, as CSSE's (remappable,
  Keys panel). Test: `cs_keys.test.js`; the Keys panel goldens.
- **Verify: a weapon type the game cannot handle** (`cs-ghidra/archive/r5.md` 2), read from the record's own bytes, which the reader
  hides: 14 to 127 are forced to ShortBladeOneHand by the game and the Construction Set; 128 and up are read as
  negative and index the game's tables out of range, likely a crash when the weapon hits.
- **Script Edit's statement-form id checks compared with the Construction Set's** (`cs-ghidra/archive/r1_compiler.md`, "Wraithguard
  compared"): the compiler already refuses every missing id the CS does; its leveled-list warnings now quote the CS.
- **The clipboard keys are the Construction Set's** (Static, 2026-11-30; `cs-ghidra/archive/r3.md` 4): Ctrl+C copies the selected
  references, Ctrl+X cuts (a door or travel marker or a blocked reference is copied, not deleted), Ctrl+V pastes them
  all in front of the camera (where the view's center meets the scene), Ctrl+Shift+V pastes the first, Ctrl+D copies
  the first selected and pastes it so. Paste in place, paste under the pointer and duplicate on top stay in the Quick
  Menu (were Ctrl+Shift+V, Ctrl+V and Ctrl+D). Tests: `copy_group`, `cs_keys`, `cs_align`; the Keys panel and
  toolbar goldens.
- **Settings: the Construction Set's field of view** (53.13 degrees horizontal, the vertical following the window;
  off by default, kept in the viewer profile; `Renderer.fovY()`, which every use of the view's angle now asks).
  Test: `fov.test.js`.
- **Test and Fix all path grids**, as the Construction Set's (path grid mode's menu; `editPathgridsTest`,
  `editPathgridsFix`, `pathgrids_all.rs`): every cell's winning path grid in the load order, by the same rule as F11
  and Verify (one function, `verify.rs` `fix_path_grid`). The test counts and changes nothing; the fix asks first
  (how many grids, from which plugins), then queues every changed grid into the patch as one undo step. Test:
  `editor/pathgrid_all.test.js`; `probe_pathgrids_all.rs` times it (619 synthetic plugins: test 2-3 s, fix 9 s).
- **Deleted records are written as the Construction Set writes them** (`plugin.rs` `cs_stub`; `cs-ghidra/archive/r3.md` 1). A record a
  master or an earlier plugin has, deleted by the patch: NAME and DELE only (SKIL and MGEF their INDX; a topic NAME,
  DATA and DELE, its DATA one byte as the game's own files have it where the CS writes four; scripts and land
  textures in full, as the CS keeps them; responses and start scripts in full then DELE; cells as before; land, path
  grids and game settings keep their body, which the CS has no deleted form for or the reader needs). A record new
  to the patch and deleted is left out of the file ("N records left out"); the journal keeps it, so undeleting it
  before saving still works. Merge Objects writes the same.
- **Undelete after a reload** (`editUndelete`, `Session::find_deleted`, `Editor::undelete`): a record the patch's stub
  deletes opens in the record dialog as the plugins before it have it, with Undelete where Delete was; undeleting
  takes the whole record back from the plugin before the deletion. Before, such a record could not be opened. Test:
  `editor/undelete.test.js`, `tests/inplace.rs`.
- **Verify: spells as the Construction Set loads them** (`verify.rs`; `cs-ghidra/archive/r3.md` 2). No magnitude or no duration set to 1;
  an ability, blight, disease or curse given range Self and area 0; a range the effect does not allow changed; a
  magnitude over 100 capped for the effects flagged so. Ingredients are left alone, as the CS leaves them.
- **A Biped creature's collision is posed as its picture is**: from the base animation's idle, under its own `.kf`.
  The collision overlay and the Lua and physics shapes (`collision_payload`, `collision_tris`), and the world's own
  hull read through a hook, Gardenfell patch 0026 (`LoadOpts::pose_kf`; unset, it reads as before).
- **The base animation files from OpenMW's `settings.cfg`** (`viewcore::models`, `[Models]` `xbaseanim`,
  `xbaseanimkf`, `xbaseanimfemale`, `xbaseanimfemalekf`, `baseanim`, `baseanimfemale`, `baseanimkna`; and
  Wraithguard's own `xbaseanimkna`/`xbaseanimknakf` for the beast base, which OpenMW has no key for). Nothing set: the files as before.
- **A creature `.kf` that keys a few bones of a group takes the base's keys for the rest** (`viewcore::anim`
  `layout_filled`), as OpenMW blends its sources by node.
- **The game controller moves through menus, dialogs and panels** (`49_wg_gamepad.js`): the D-pad moves focus to
  the nearest control in its direction, A activates, B closes, left and right change a select or a number; a
  focus ring shows while the pad leads, and the real pointer follows (`cursor_park`). Six new rows on the key
  binding page. In a select, up and down now move focus (they changed the value). Test:
  `editor/gamepad_nav.test.js`; the Keys panel goldens.
- **The Editor's Preferences** (Transform menu): object move and rotate speeds, camera rotate, zoom and pan speeds,
  and the land brushes' strength, as multipliers (0.1 to 10, 1 = as before), kept with the Editor's other settings.
  The camera's apply while the Editor is on. View distance stays the viewport bar's; no autosave, since every edit
  is kept in the journal as it is made. Test: `editor/editor_prefs.test.js`.
- **Copy, paste and duplicate take every selected reference** (`50_wg_editor_move.js` `placeGroup`): a pasted group
  keeps its references' offsets (paste in place keeps their positions), each goes in the cell it stands in, it is one
  undo step and becomes the selection. Test: `editor/copy_group.test.js`.
- **CSSE's render window extras** (`50_wg_editor_qmenu.js`): hide water; align the selection's rotation to the first
  picked; randomize turns; randomize scale within a range asked for (0.9 to 1.1 by default; was a fixed 10 percent of
  each scale); Ctrl+F2 moves the camera to a door's marker, or from a marker to its door. Placing snaps z as well
  as x and y when Snap to Grid is on (as a drag does). AltGr no longer counts as Ctrl+Alt for the Editor's chords.
  The Editor's Ctrl+wheel hint says it steps the snap. Test: `editor/csse_render.test.js`; the Keys panel goldens.
- **The land brushes' painted mask holds the texture brush too** (`67_wg_land.js` `dabTexture`; it held the height
  and color brushes): a texture cell is in or out by its center vertex. Test: `editor/landbrush_mask.test.js`; two
  land goldens (the mask section now shows in Texture mode).

### Added (as CSSE, MWSE's Construction Set extender, has them: from its source, facts only)

- **The Object Window's filter** has Aa (case) and .* (regular expression) switches (an invalid expression
  matches nothing and says why on the field), matches the type's own column values too (script, enchantment,
  icon, faction...) once they are read, and is cleared on a tab change unless that is turned off (the Transform
  menu's Object Window part). Book text, effects and training are still for "All fields". Rows are tinted: changed
  from a master (amber), new to the load order (green), deleted (red), with "Modified only" beside "Patch only";
  a response more than one plugin defines is marked in the dialogue lists. `editor/objects_filter.test.js`.
- **Layers by number, as CSSE:** Ctrl+N shows or hides layer N, Shift+N tints it, and two digits quickly reach
  layer 10 and on; Ctrl+Shift+N still shows or hides. Selection sets moved to Ctrl+Alt+N (N recalls, as before).
  The Hidden layer is always there and cannot be removed or renamed. `editor/layers_keys.test.js`.
- **Scale together** (Quick Menu, Transform panel; off by default, as CSSE): several selected objects scale about
  their middle, keeping their spacing. Off, each scales in place - before this, the Transform panel always scaled
  a group about its middle.
- **Snapping:** "Snap every axis" (on by default, CSSE's default) snaps x, y and z after a drag, not only the
  axes moved; Ctrl held while dragging snaps with snapping off; Ctrl+wheel over the render window steps the grid
  (8 to 512) and Ctrl+Shift+wheel, or the wheel during a turn, the angle (5 to 90). With the Editor on, that
  Ctrl+wheel no longer moves the camera's pivot. `editor/snap_modes.test.js`.
- **Land:** F picks Flatten and S Smooth; Ctrl+right-click on the ground takes its texture to paint with; the color
  brush blends: Mix, Darken, Lighten, Multiply, Screen, Add, Subtract. `editor/land_csse.test.js`; the Land panel's
  goldens gain the Blend row.
- **Verify says what the Construction Set repairs or refuses on load** (`editcore::verify`, `record_checks`;
  read from the Construction Set, 2026-11-30): an item count of 0 in an NPC's, a creature's or a container's
  inventory ("Count of 0 not allowed on items"), a script on an arrow, a bolt or a thrown weapon ("Script is
  not allowed on Ammo"), a response over 512 characters (it warns; the game reads it all), an NPC's or a
  creature's id over 23 characters (its dialogs hold 23; the load warning says "name" but means the id), a book's
  text over 29000 (it warns), and a spell, enchantment or potion effect whose maximum magnitude is below its
  minimum (an error). Test: `what_the_construction_set_repairs_on_load`.
- **More of the Construction Set's own rules, answered from it in Ghidra** (2026-11-30, four research passes;
  facts only). Verify: an item's enchantment must suit it, or the Construction Set clears the link on load (armor
  and clothing: cast when used or constant; a book: cast once, and only a scroll; a weapon: never cast once, and an
  arrow, bolt or thrown weapon only on strike; `cast_fits`); a constant effect enchantment's effects are set to Self
  and 21 effects that cannot be constant (Lock, Open, Charm, Calm, Frenzy, Demoralize, Rally, Soul Trap, the Absorbs,
  Turn Undead, the Commands, Extra Spell) are removed on load; an empty path grid, and one past 2000 points.
  Script Edit: a compiled script over 16383 bytes (the Construction Set's MAX_SCRIPT_SIZE; the game runs it),
  `PlaceAtPC`/`PlaceAtMe` with a direction other than 0 to 3, `GetPos`/`GetAngle` without an axis X, Y or Z,
  `GetEffect` with a number instead of the effect's name, and a quoted id that is also one of the script's
  locals (the Construction Set reads the local). Dialogue conditions offer the 74 functions the Construction Set
  has (codes 00-73; it resets a higher one to Reaction Low on load; the codec's other names belong to the other
  condition types), keep showing a higher one a record already has, and the engine refuses a seventh condition.
  The Editor's id box holds 23 characters for an NPC, a creature or a container, 31 for the rest. MWSE's and
  MW-Enhanced's extended script functions (`customfunctions.dat`) are untouched. Tests:
  `what_the_construction_set_refuses`, `what_the_construction_set_repairs_on_load`; `link_cases.json` and
  `search_cases.json` expect the 74.
- **The render window's keys follow the Construction Set's** (its help file; Static's choices, 2026-11-30):
  Ctrl+Shift+V pastes in place, where the copy was taken (Verify moved to Ctrl+Alt+V); Ctrl+D duplicates on top
  of the original, as the Construction Set does (was 64 units beside it); D deselects; T looks straight down on the
  selection from close by; the arrow keys move the camera half a cell (4096 units) along the world's axes; a
  right-drag that starts on the selected object turns it (about z, x with X held, y with Z held, as the
  Construction Set has it), a right-drag anywhere else still orbits, and Shift-drag still turns. All but the
  right-drag can be changed in the Keys panel. `editor/cs_keys.test.js`; `verify.test.js` presses Ctrl+Alt+V.
- **Script Edit warns where the Construction Set's compiler would refuse a line** (`editcore::mwscript::check`,
  `cs_refuses`; read from the Construction Set itself, 2026-11-30). The Editor's compiler (MWEdit's, held byte for
  byte to MWEdit's test plugin) compiles these; the Construction Set does not, so the plugin's script would not
  compile when opened there: `if` or `while` nested ten deep (each counted apart), MessageBox text over 511 bytes,
  a literal sound volume outside 0 to 1 (`PlaySoundVP`, `PlaySound3DVP`, `PlayLoopSound3DVP`), a fade time not
  above 0 and at most 10 (`FadeIn`, `FadeOut`, `FadeTo`), a `FadeTo` alpha outside 0 to 100, and `ModRegion`
  weather chances that do not total 100. Warnings, not errors; a variable in their place is not checked. Test:
  `what_the_construction_set_refuses`.
- **The two functions MWEdit marks bad say why** (`compiler::bad_function_message`; read from Morrowind.exe and
  the Construction Set, 2026-11-30). `CellUpdate`: the game's interpreter has no code for it, so a script that runs
  it is stopped for good (its "Need to add RunFunction code"); it is the only one of the 445 functions without.
  `GetPlayerViewSwitch`: it runs, but both programs' own tables spell it `GetPlayerViewSwitch,`, so neither the
  Construction Set nor the console compiles the name. The two tables are the same, function for function.
  `GetPlayerViewSwitch` is compiled at every message level (opcode 0x10E4, which the game runs), its warning kept
  for whoever opens the plugin in the Construction Set (`WARNING_CSONLYFAILS`, never an error); `CellUpdate`
  stays an error at the strong level. Test: `the_bad_functions_say_why`.
- **The render window's hint says the Editor's mouse keys while the Editor is open** (`vp.editor`: select, move
  with Z to lift, Shift to turn, Q, and Ctrl+wheel stepping the snap, which no longer moves the pivot there).

### Security (the DOM API slices, `viewer-shell/DOM-API-PLAN.md`)

- **cross-spawn 7.1.2** (was 7.0.6; GHSA-ghv9-86vm-4v8m, critical), in the page tests' lockfile: a dev dependency of
  ESLint, not in the program. OSV-Scanner failed CI on it.
- **The build summary is built with DOM calls** (slice A of the record and reference dialogs' chain, Static's
  split of 2026-11-30, D6-D8): `WgUI.sectionsEl` beside the old string builder until the record dialog's last slice.
  The reference dialog next (slice B, `drawRef`, `doorInputs`): a field's path no longer goes into an attribute
  unescaped. Then the record dialog (C1, C2: its inputs, list tables, forms and frame), and the string
  builders (`sectionsHtml`, `input`, `listTable`, `fieldRows`, `WgForms.html`) are gone. 150 known places (was 153).
  Tests also `editor/record_dom.test.js` (108 `rec_*` goldens recorded on the old code). Tests: `editor/ref_dom.test.js` (22 `ref_*` goldens), `editor/sections_dom.test.js` (the string and node forms side by side), ten new
  `build_draw_*` goldens recorded on the old code.
- **Slice 1: markup built with calls** (`ui/src/04_dom.js`, listed in `ui/ORDER` after `04_tx_markup.js`;
  `editor/harness.js` loads it for every test page; `editor/dom_helpers.test.js`). `wgEl` makes an element
  from a tag, attributes and children, `wgSet` replaces what an element holds (one swap, through a fragment),
  and `wgLines`, `wgHint` and `wgOptions` are the three shapes the page writes most as strings (text with
  newlines, a hint line, a `<select>`'s options). Nothing in them reads a string as HTML: a string child is a
  text node, a string attribute is a value, and the ways a string could become code throw (`on*`,
  `innerHTML`, `outerHTML`, `srcdoc`, a `javascript:` or `data:text/html` URL in an href, src, action or
  formaction). No place is converted yet (205 in `html_sinks.baseline.json`). The test builds the ten hostile
  strings of `golden/hostile.js` as text, as attribute values, in a hint, in lines and in options, and checks
  that each shape is the DOM of the string it replaces (`golden/golden.js`); with the `on*` check taken out,
  string children read as HTML, or `wgSet` appending child by child, it fails. The page guards are as before
  (names 0, ids 66, script keys 8); the assembled page parses. `boot.js` not run here.

- **Slice 2: the Messages panel builds its markup with calls** (`55_wg_messages.js`: `panel`, `draw`).
  The same DOM as before: `editor/messages_dom.test.js` keeps the panel's head and controls, the rows of
  every kind (and a kind the panel has no box for), the two hints and the ten hostile strings as golden
  files made on the string-built code, and the change leaves them as they were. The old code was already safe
  (nothing found); the strings are shown as text, as messages and as kinds. The test fails if a layout space,
  a glyph or a message is changed (seen with each). Two places leave the baseline (205 -> 203; the ledger is
  44 of 196 reached, the two that went). The sweep finds nothing in any mode; names 0, ids 66, script keys 8.
  `boot.js` not run here.

- **Slice 3: the Keys and Physics panels build their markup with calls** (`69_wg_keys.js` `draw`,
  `76_wg_physics.js` `draw`). The same DOM as before: `editor/keys_dom.test.js` keeps the default keys, a
  changed and a shared key, and the hostile strings as key names; `editor/physics_dom.test.js` keeps each
  mode's sliders, a run in progress and one done (the disabled buttons), and the hostile strings in the
  blacklist's meshes, record types and the status line. Golden files made on the string-built code, left as
  they were. A range's bounds are set before its value, which they clamp (the test fails the other way round:
  Reach shows 100, not 300), and a dropped table body or layout space fails it too. Two places leave the
  baseline (203 -> 201; the ledger is 42 of 194). The sweep finds nothing; names 0, ids 66, script keys 8;
  the assembled page parses. `boot.js` not run here.

- **Slices 4 and 5: the Cell View's lists and the Object Window build their markup with calls**
  (`50_wg_editor_cells.js` `drawCells` and `loadRefs`; `50_wg_editor_objects.js` `fillTabs` and `drawRows`).
  The "N more" row under a long list has a twin built with calls, `moreEl`; `editor/more_dom.test.js` checks it
  is `moreHtml`'s DOM in each case (`moreHtml` stays for the lists not converted yet). The same DOM as before:
  `editor/cells_dom.test.js` keeps interiors and exteriors, the selected, edited and patch-own cells and their
  titles, each column sorted both ways, the references with and without an icon or an owner, the waiting and
  error hints, and the hostile strings as cell names, object ids, owners and plugins (19 golden files);
  `editor/objects_dom.test.js` keeps the type tabs and their counts, the table with and without a type's own
  columns, the deleted, own and edited marks, the Sound play button, the search's Matched column, the load
  error and the hostile strings as ids, names, models, plugins and column titles (13). Golden files made on the
  string-built code, left as they were; a dropped table body, a layout space or an empty `class` on a row fails
  them. Five places leave the baseline (201 -> 196; the ledger is 37 of 189). The sweep finds nothing; names 0, ids 66, script keys 8;
  the assembled page parses. `boot.js` not run here.

- **Slice 6: the Land panel, the Workflow panel and the Load order page build their markup with calls**
  (`67_wg_land.js`: the panel, the texture, mask and cell lists; `56_wg_workflow.js`: the conditions, who can
  say a line, the leveled-list roll, script completion, script references and search everything;
  `59_wg_loadorder.js`: the page's layout, the plugin rows, the data folders, the rule files' ages, the error
  lines and the warnings). The same DOM as before: `editor/land_dom.test.js` keeps every mode and tool, the
  masks in each state and the lists with hostile texture ids and cell names (35 golden files, the Land extras
  of `87_wg_land_qol.js` loaded); `editor/workflow_dom.test.js` keeps each box's branches and the hostile
  strings as ids, names, words, values and error messages (28); `editor/loadorder_dom.test.js` keeps the page
  for OpenMW, MO2 and the plain game, the rows on and off, the warnings and the full text, the three error
  lines and the hostile strings as plugin names, folders, warnings and notes (35). Golden files made on the
  string-built code, left as they were; a ticked plugin keeps its `checked` attribute beside the property, a
  log starting with a newline drops it as the old `<pre>` did, and three engine counts once written unescaped
  are text now. `land_qol.test.js` and `lo_qol.test.js` build their own pages and now load `04_dom.js`. The
  warning chips were left for slice 7. 22 places
  leave the baseline (196 -> 172; the ledger is 20 of 167). The sweep finds nothing; names 0, script keys 8,
  ids 59 (the seven gone are ids the page made in template strings, now seen); the assembled page parses.
  `boot.js` not run here.

- **Slice 7: the Editor's menus, toolbar and preview cards and the build panels build their markup with calls,
  and a Load order warning chip keeps its kind** (`51_wg_editor_ui.js`: menu items, the keys sheet, a list's
  names to pick from, a popped-out window, the toolbar, the preview cards (`previewEl` replaces `previewHtml`)
  and the placing banner; `50_wg_editor_build.js`: the Verify checks and results with Mend all, the launch
  setups, the pending changes and the build's notes and errors; `59_wg_loadorder.js`: the warning chips). The
  same DOM as before: `editor/editor_ui_dom.test.js` (17 golden files) and `editor/build_dom.test.js` (42), made
  on the string-built code and left as they were, with the hostile strings as labels, ids, names, models,
  plugins, setups, scripts, notes and errors; a note's lines and a setup script's first newline are drawn as
  before. Fixed: a warning chip wrote the engine's warning kind into its `data-k` unescaped, so a kind with a
  quote, `<` or `&` became markup or came back changed and its chip filtered nothing; the kind is a value now
  (`loadorder_dom.test.js`: the ten hostile strings as kinds, each shown as text and filtering to itself; it
  fails nine times on the old chip). The chips of ordinary kinds are as they were. Left: the build summary
  (`WgUI.sectionsHtml`, with the views that share it). 17 places leave the baseline
  (172 -> 155; the ledger is 11 of 151). The sweep finds nothing; names 0, ids 59, script keys 8; the
  assembled page parses. `boot.js` not run here.

- **Slice 8: the Editor's drag thumbnail takes its picture as a value** (`51_wg_editor_ui.js` `dragStart`). Its
  `<img src>` was written into the markup unescaped; the urls are the page's own (a drawn canvas, a texture's
  data: or blob: url), and those draw as before. Built with calls the url is a value, and one `wgEl` refuses
  (a script URL) shows the placeholder, not a picture. Tested with the ten hostile strings as the url
  (`editor_ui_dom.test.js`; eleven failures on the old code), and with them as the preview card's placed count
  and as Workflow's engine counts and script line (`workflow_dom.test.js`; 33 failures on the string-built boxes),
  which slices 6 and 7 made text. One place leaves the baseline (155 -> 154; the ledger is 10 of 150).

- **Slice 9 (A of the record and reference dialogs' section chain, D6): the build summary builds its markup with
  calls** (`50_wg_editor_build.js` `drawBuild`: the hint, the carries table, "Where it goes" with its select, input,
  chips and radios, and the state line). `WgUI.sectionsEl` (nodes) and the node `sectionBar` stand beside the string
  forms `sectionsHtml` and `sectionBarHtml`, which the record and reference dialogs still called until slices 10 and
  12. `build_dom.test.js` gained 10 golden files (`build_draw_*`, made on the string code) and `sections_dom.test.js`
  holds the string-versus-node oracle and the wiring. One place leaves the baseline.
- **Slice 10 (B of the section chain): the reference dialog builds its markup with calls** (`50_wg_editor_ref.js`
  `drawRef`: header rows, hints, the field table with its rows, vec rows and nudge buttons, bool, grid, number and
  text inputs; `doorInputs`: checkbox, datalist, number inputs, buttons), on `WgUI.sectionsEl` and the node
  `sectionBar`. `ref_dom.test.js` holds 22 golden files (`ref_*`, made on the string code: ordinary, warning and
  queued, a door with and without a destination, a door without cells, a new reference, every field shape, the
  hostile strings) and the wiring checks. A field's path was written into `data-rpath` unescaped (paths are names
  the engine fixes, so a mod cannot reach it); the DOM holds it whole. The message sink in `openRef` was left. One
  place leaves the baseline.
- **Slice 11 (C1 of the section chain): the record dialog's inputs and forms exist as nodes** (`Editor.inputEl`: the
  checkbox, select, box, input with range, step, `maxlength` and datalist, list and group note; `listTableEl`: the
  head, the per-cell range marks, the 300-row cut, Add and remove; `fieldRowsEl`; `WgForms.el`: every part shape),
  beside the string builders that `drawRecord` still called, so no baseline place was converted yet.
  `record_dom.test.js` holds 108 golden files (`rec_*`, made on the string code: every field shape, read-only,
  hostile, ranges, long lists, all 23 forms, queued and read-only forms) and the oracle that compared string and node
  over them. Kept as the old code had it: the HTML parser dropped one newline that began a text box's text, so
  `inputEl` does the same. A list column's name was written into `data-c` unescaped (names the engine fixes, so a
  mod cannot reach it); the node builder holds it whole.
- **Slice 12 (C2 of the section chain, the last of it): the record dialog's frame builds its markup with calls, and
  the string builders are gone** (`50_wg_editor_record.js` `drawRecord`: the Defined-in row, the whole, new, lossy
  and kept hints, the button row, the copy and rename row, the `.edAllFields` wrapper with its summary, the `INFO`
  result div), set with one `wgSet`. Deleted, with no caller left: `Editor.input`, `listTable`, `fieldRows`,
  `WgForms.html`, `WgUI.sectionsHtml` and `WgUI.sectionBarHtml`. `record_dom.test.js` and `sections_dom.test.js`
  lose their string-versus-node halves and keep the node-only checks; the 108 `rec_*` golden files and every other
  golden file are unchanged. One place leaves the baseline.

## 5.0.6

### Security (the audit of 2026-11-20)

- **A BSA entry can no longer write outside the output folder** (F1, `conflictcore::pathsafe`). Mesh
  optimizer and Check meshes took an archive's entry name when it began `meshes/` and ended `.nif`, so
  `meshes\..\..\x.nif` was joined onto the output folder with its `..`. Names now go through one helper
  that takes plain parts only (no `..`, drive, `:`, control or Windows-reserved characters); such an
  entry is not offered, and says so, and the two writers refuse a name that would leave the folder.
  The regression test builds the audit's archive.
- **Mod Lua scripts have a time and a memory limit** (F2, `luarun.lua`). Each call into a script gets
  half a second and 256 MB over what is in use; a count hook (`debug.sethook`, on LuaJIT and Lua 5.4)
  stops one that loops or fills memory, names it, and it does not run again; the scripts after it still
  do. A script cannot catch the stop with `pcall`, `xpcall` or a coroutine. Each script has its own copy
  of `string`, `math`, `bit` and `coroutine`, `getmetatable('')` answers a table of its own copy, and
  `string.rep` refuses a result over 16 MB. Lua 5.4's state now has the debug library (the sandbox's
  allow-list still leaves it out; a test asserts `io`, `debug`, `load`, `os.execute` and the rest are nil).
  Not run here: the install's own LuaJIT (the tests are Lua 5.4's; the prelude is the same Lua on both).
- **Scratch folders in the shared temp directory are the user's own** (F3, `ordercore::privdir`): the
  tes3cmd staging folder and the Test in OpenMW folder (which OpenMW takes as a data folder) are made
  `0700`, and a folder of that name that is a link, someone else's, or open to others is walked away
  from, to a new one.
- **`escHtml` escapes the single quote** (F6), and a numeric value put in an attribute on the Scripts
  and Land pages is passed through `Number()`.
- **Downloads are https only, and a redirect cannot leave it** (F4); a rules source that is plain http is
  refused with that said.
- **Only a tes3cmd is run from a path the page names** (F5, its file name starts with `tes3cmd`), and
  the folder holding `openmw.cfg` is no longer searched for one (F8): the path given, `$MLOX_TES3CMD` or
  `PATH`.
- **The release build is `--locked`, each package has its SHA-256 beside it, and the bundled WebView2 is
  pinned** (F9): the `.cab` must match `WEBVIEW2_FIXED_SHA256` (a variable, or the manual run's input)
  when it is set, is https only, and its hash is always printed to pin from.

### Security (the second audit, 2026-11-23)

- **Mod Lua cannot load precompiled code.** `require('openmw.util').loadCode` handed any string to the
  host's `loadstring`, so a script could build a binary chunk (LuaJIT runs bytecode unverified) and reach
  native code; a script file in bytecode was loaded the same way. Both take Lua source only now, as
  OpenMW compiles scripts (`load_mode::text`), and `loadCode` runs its code in the table given or an empty
  one, never the host's globals. On Lua 5.4, `loadCode` works again (it called the missing `loadstring`).
- **A runaway pattern match is stopped like any other loop.** The time limit cannot reach into C, so
  `("a"):rep(1e6):find("(.-)(.-)(.-)b")` held the Preview in the native matcher for good. A subject over
  8 KB under a pattern that repeats goes through a port of Lua's own matcher (`lstrlib.c`) instead, whose
  loops the limit does stop; everything else stays native. The port's answers are checked against the
  native matcher's (find, match, gmatch, gsub, captures, `%b`, `%f`, back-references, anchors).
- **The host's metatables are shut to scripts**: `getmetatable` on an object, vector, color, inventory or
  UI table answers `false`, and `setmetatable` cannot replace one (as `__metatable = false` does); a
  script's own metatables work as Lua's do. One script could change how every other script's objects behave.
- **A tes3cmd past its fifteen minutes is killed**, with what it started (its process group, or `taskkill /T`
  on Windows), and reaped; it was left running, changing plugins after the page had said it failed.
- **Counts read from files are bounded by the bytes behind them**: a leveled list's `INDX` (Gardenfell's
  reader; a forged `0xFFFFFFFF` asked for 137 GB, and a refused allocation aborts the process), the
  navmesh database's height counts and LZ4 sizes, and a WGTB's table count. The tes3 fork already bounded
  its own leveled lists.
- **The rule files downloaded by Update** (`plugin-order.yml`, the data paths, the rules) are written whole
  (a temporary file, then a rename), as the rest of the app writes.
- **The file browser and the kill helpers are started by full path** (F8): `%SystemRoot%\explorer.exe`,
  `System32\taskkill.exe`, `/usr/bin/open`, `xdg-open` and `kill` where the system keeps them. Windows looks
  for a bare name in the program's own folder first.
- **The program writes only where you chose** (F5). The page named the file for every export, Save as and
  output folder, and the commands wrote wherever it said; a page made to run a script it should not have
  could have had the program write over a startup script. Now:
  - The file and folder dialogs are opened by the program (`pick.rs`, `path_pick`), which records what you
    picked before the page sees it. The page's own permission to open them is gone (`capabilities/cellviewer.json`).
  - A write to any other path the page names (a typed output folder, a path kept from an earlier run, a
    settings file other than the program's own) brings up the program's message box with the path in full;
    it is written only if you allow it (`path_allow`, `Engine.inv`). The page cannot answer that box.
  - A plugin written over in place (Remove / Rename Master, the Editor's build) is one that is there, with a
    plugin's name. The openmw.cfg is rewritten in place when it is one.
  - An external tes3cmd the page names (typed, or from the settings file) is run only when you picked it or
    allowed it in the same box. This covers the settings file's program paths too; the OpenMW the Test run
    starts was already limited to an openmw executable (F8).
  - Deleting backups deletes only files whose names say they are backups.
  - Tests: `granted_tests` (refused, granted, the report's picture beside it, a folder and `..`, plugins in
    place, backups); the browser suites go through the page's ask-and-try-again.
- **Plugins read from a memory map are not rewritten under the reader** (F7). Every whole-file write to a
  plugin (the Editor's build, Merge objects, masters, tes3cmd) waits for the reads of mapped plugins to
  finish (`editcore::plugin_io`), and writes a new file and renames it, so a map open on the old one keeps
  reading the old bytes.
- **The Preview's Lua runs in a process of its own, which the program ends** when one call runs past its
  time (15 s a frame, 90 s to start), wherever the Lua is. The count hook cannot reach into a native call
  (a huge `string.rep`, `table.concat`); the worker's deadline can. The next start makes a new worker.
  `nearby.castRay` is answered by the program over the same line. Test: `luaproc` (a scene run in the
  worker; a stuck call ended in time, and every call after it refused).
- **LuaJIT is tested, and stopping a script on it works.** LuaJIT runs a compiled loop without calling the
  count hook, so an endless loop in a mod's script was never stopped there; the prelude turns the JIT off
  (`jit.off()`), as the limits need. Every Lua test runs on Lua 5.4 and on LuaJIT 2.1 (`WG_LUAJIT`, built in CI).
- **A new place the page writes markup from a string fails CI** (`ui/tests/html_sinks.js`,
  eslint-plugin-no-unsanitized): the 205 known places are in `html_sinks.baseline.json`, and a new one
  is looked at by a person before it lands.
- **Builds carry provenance**: each build job attests its artifacts (`actions/attest-build-provenance`),
  checkable with `gh attestation verify`. The Rust toolchain action is pinned to a commit. (In
  `workflows/` beside the repo, to be copied into `.github/workflows`.)

### Changed


- **The release workflow no longer warns on every Rust job** (`build-app.yml`: `build`, `linux-appimage`,
  `windows-webview2`). The `dtolnay/rust-toolchain` pin is the commit at the tip of its `1.100.0` branch, whose
  `action.yml` fixes `toolchain: 1.100.0` and declares no `toolchain` input, so `with: toolchain: 1.100.0`
  was ignored and GitHub said so ("Unexpected input(s) 'toolchain'") once per job. The input is gone; the
  compiler is the same, as the pinned commit decides it. (`ci.yml` and `audit.yml` pin the `stable` branch,
  whose action does take `toolchain:`, and are unchanged. GitHub's other note on those runs, that macOS arm64
  runners may queue longer, is its own and not ours.)
- **Lua mods start turned off** (`74_wg_lua.js`, Static 2026-11-23). The Preview runs no Lua script - a
  load order's OpenMW scripts, OpenMW's built-ins or MWSE mods - until it is turned on in the Scripts
  panel's Which scripts run; what is turned on is kept (`wgLuaOn`). It ran everything unless turned off,
  so one mod fighting the AI or the scene was in every Preview. The old list of what was turned off is
  not carried over. Test: `scripts_anim.test.js`.
- **Lua mods can be turned on and off by their file** (`73_wg_scripts.js`, `luascan::registered_by_file`,
  `lua_scene`'s `script_files`). Which scripts run has a **By script / By file** switch (kept): by file,
  each `.omwscripts` (or `.omwaddon`) that registers scripts is one switch for all of them, shown as
  neither when only some are on. Test: `scripts_anim.test.js`, `registered_scripts_and_their_source`.
- **Opening and closing the Scripts panel no longer builds the scene again** (`18_cellpreview.js`,
  `73_wg_scripts.js`). Turning the Scripts on drew every actor in batches of its own so it could move,
  which needed the whole scene built again (2.5 minutes for 25 cells of a big load order), and turning
  them off built it again. Actors are drawn that way always now, so the scene is kept both ways; closing
  puts each moved actor back and on its own idle in place, and builds the scene again only when a script
  turned an object off or placed one.
- **The Preview no longer stalls while the actors walk** (`73_wg_scripts.js` `flushScene`). What the scripts
  changed that is not moved in place asked for the preview again (every 350 ms at most, and every 1.5 s
  while the AI walked); with the scene key unchanged that never built anything, it only scattered the
  grass of every loaded cell anew - on 25 cells, a stall several times a second. Nothing is asked for
  now: actors move and swap in place, and the rest is drawn when the scene is next built.
- **LuaJIT's compiler is on again** (`luarun.lua` `__wg_set_jit`). It was turned off so the time limit's
  hook would fire in compiled loops, which made every script on OpenMW's LuaJIT interpreted and
  several times slower. What stops a runaway compiled loop now is the worker's deadline: the whole Lua
  is ended after 15 s in one frame (90 s to start), and starts fresh the next time the Scripts run. The
  hook still stops scripts within their own limit everywhere else, and on Lua 5.4 always. Tests of the
  limits on LuaJIT turn the compiler off; `luaproc`'s test stops a compiled endless loop by the deadline.
- **`nearby.castRay` is answered in the Lua worker** (`luaproc`, `luarun::Collider::apply`,
  `lua_collision`). Each ray was a round trip to the program in the middle of the script's call. The
  program now sends the worker what changed of the scene's collision ahead of each frame - each model's
  triangles once, the objects' placings as they move, the land of the 5 x 5 squares around the player
  once each - and the worker casts its rays itself. Test: `a_ray_in_the_worker_meets_what_the_program_sent`.
- **The Lua worker's memory is capped** (`luaproc::cap_memory`, 2 GB): the address space on Linux
  (`RLIMIT_AS`), the data segment elsewhere on Unix, and the process's committed memory on Windows (a Job
  object the worker puts itself in). With LuaJIT's compiler on, a compiled loop is past the prelude's
  memory check; past the cap, LuaJIT tells the script "not enough memory" and the worker goes on, and on
  Lua 5.4 the worker ends and the Preview says the Lua stopped. macOS does not hold mmap to its limit:
  there the deadline is what stops it. Test: `a_script_that_eats_memory_is_stopped_by_the_worker_s_cap`.

### Fixed

- **Search Nexus (Lua check) opened a folder window, not the browser, on Windows.** Web links went through
  `explorer.exe`, which takes its argument for a place in the shell: a link with a query, as the Nexus search
  has (`...mods?keyword=...`), opened a folder. They now go through Windows' URL handler
  (`System32\rundll32.exe url.dll,FileProtocolHandler`, by its full path), as the default browser's own
  link opening does; macOS (`open`) and Linux (`xdg-open`) are as they were. Every link opened from the app
  (`open_web`) takes this route. A test builds the command for the Nexus search link.

- **Load order: a mod dropped in after the sort survives the next Sort** (`ordercore::export::Plan::with_added`,
  `loadorder_export`'s `addedPlugins`). Export wrote content= inserts into the customizations TOML only
  for the plugins of the person's own list, so a plugin dragged onto the page after the sort was in
  openmw.cfg's order but not in the TOML, and the next Sort (which reads the TOML) dropped it. The
  page now sends the plugins it added, and they get their inserts. When "Write customizations to"
  names another file than the customizations.toml Sort reads, Export says so. Tests:
  `a_plugin_added_after_the_sort_is_kept_by_the_next_one`, `loadorder_added.test.js`.

- **OpenMW's standard libraries are read-only in the Preview, as in the game** (`luarun.lua`
  `readOnly`). OpenMW gives its scripts `string`, `table`, `math`, `coroutine` and `os` read-only
  (`components/lua/luastate.cpp`, `makeReadOnly`), and its `os` is only `date`, `difftime` and
  `time`; the Preview gave each script a copy it could change, so a script that writes
  `table.size = ...` (a library meant for MWSE adding what MWSE has, as FluadHTN's does) ran on in
  the Preview and stops in the game. A write is now the error, and `getmetatable('').__index` is
  the read-only `string` too; reading, `pairs`, `ipairs`, `next` and the string methods work. MWSE
  mods keep their libraries writable, as MWSE's are. None of Static's 446 downloaded mods writes to
  one. Test: `openmw_s_libraries_are_read_only`.
- **Lua scripts read their mods' files and the settings the player saved** (`viewcore::luafiles`,
  `luarun.lua` `hostAsk`). Static: "do settings files like tomls reach the lua scripts?" - none did.
  Now, on the record lookup's channel (the worker asks the program mid-call):
  - OpenMW's `vfs.open`, `vfs.lines` and `vfs.fileExists` read any text file of the data folders (at
    most 8 MB, text only), `vfs.pathsWithPrefix` lists them, and `markup.loadYaml`/`decodeYaml`
    read YAML (serde-saphyr, as ordercore's plugin-order.yml) - S3maphore's playlists, Variation
    Framework, Static Switching, Bullseye, Protected Beasts.
  - MWSE's `mwse.loadConfig` reads the mod's `MWSE/config/<name>.json` (the defaults fill what it
    lacks), `json.loadfile` its JSON, `toml.loadFile`/`decode`/`loadMetadata` TOML (Gardenfell's
    reader), and `io.open` reads a data file (writing is still refused).
  - The settings saved in OpenMW (`player_storage.bin` and `global_storage.bin` beside openmw.cfg)
    are read at the start and put in the storage sections before any script runs, so OpenMW's
    settings scripts keep them and the mods see the player's choices, not their defaults. The
    file is read from its layout as OpenMW writes it (none of OpenMW's code).
  Tests: `the_player_s_saved_settings_are_read`, `yaml_and_toml_are_given_as_data`,
  `files_and_saved_settings_reach_the_scripts`.
- **A Lua mod's UI nested deep is drawn whole** (`luarun.lua` `json.encode`). The encoder wrote
  null for anything more than twelve levels down, as a guard against cycles; each UI level is two,
  so an element five levels into a layout lost its props - the Horizontal Compass's letters (an
  image strip in a clipped viewport in its frame) had no texture, size or position, and only the
  frame showed. A cycle is now found as one (a table already on the way down), with 200 levels as
  the last guard. Test: `a_deep_ui_tree_reaches_the_screen_whole`.
- **OpenMW and MWSE scripts read any record of the load order, not only what the scene placed**
  (`viewcore::luarec`, `luaproc`, `luarun.lua` `hostRecord`). `types.Miscellaneous.records[id]`
  (a soul gem's value), `types.NPC.classes.record(id).majorSkills`,
  `types.NPC.races.records[id].height.female`, `types.Weapon.records[id].type`,
  `core.magic.spells.records`, `core.magic.enchantments.records`, `core.factions.records`,
  `core.mwscripts.records`, `types.Player.birthSigns`, and MWSE's `tes3.getObject` all had a stand-in
  or nil for anything not in the scene. The worker now asks the program mid-call
  (`{"t":"rec"}`), which reads the record from the plugin whose version is live (each plugin's
  record offsets read once, then only the record asked for), types it with Gardenfell and gives it
  OpenMW's field names; the worker keeps the answer. Magic effects keep their stand-ins (their
  records are numbered, not named). Tests: `a_record_not_placed_is_found_by_id_with_openmw_s_names`,
  `a_record_is_asked_of_the_program_mid_call`.
- **The blend after an animation changes, and rigid parts, use the shared node tree too**
  (`10_preview.js` `skinBlended`, `animChainCached`). For about a quarter second after each walk or
  idle change an actor's skin went back to working out every bone's chain from the root; a head,
  hair or a held weapon did so every frame. Mid-blend each node is now blended once, and a rigid
  part takes its nodes from the skin's, already worked out this frame. The same matrices to the
  last bit (`skin_tree.test.js`, against the bone-by-bone path); a bone whose old pose of a shared
  node differs from another's is blended on its own.
- **Actors' animation costs far less each frame** (`10_preview.js` `skinBoneMats`). Each bone's
  matrix was built from the root of its own chain, so the spine was worked out again for every
  bone under it and again for each skinned part of an actor, with fresh arrays at every step:
  thousands of short-lived objects an actor a frame, and the garbage collector's pauses on top
  (the choppy animation and the slow menus while actors walked). The chains are now one tree per
  skin, each node worked out once a frame and shared by the actor's other parts at the same
  moment. The result is the same to the last bit; the blend after an animation change keeps the
  bone-by-bone path. Test: `skin_tree.test.js` (4x on a small skeleton, more on a real one).
- **Lua menu scripts no longer run while their mod is off** (`74_wg_lua.js` `menuOff`). The
  Scripts panel does not list menu-only scripts, so they were never in the list of scripts turned
  off and every one ran. A menu script now runs only when a script of the same content file, or
  of the same `scripts/<mod>/` folder, is turned on.
- **Actors no longer glide during the warmup** (`73_wg_scripts.js` `warm`, `warming`). An actor the
  AI took up started walking at once while its walk mesh was still being built, sliding in its
  idle pose. It now waits where it stands until the mesh is in (a minute at most), and the walk
  meshes are built three at a time instead of one after another.
- **MWSE mods: what real mods use is there** (`luarun.lua`). Running the 1,788 MWSE mods of the
  Nexus Lua dump (github.com/MWSE/morrowind-nexus-lua-dump) on a test scene found the gaps; 1,536
  now start without an error, from 1,304. Every `tes3` enumeration (`tes3.gmst`, `weaponType`,
  `keybind`... only six were there); MWSE's additions to `table` and `string` (`table.copy`,
  `table.find`, `string.startswith`...); a working logger (`mwse.Logger`,
  `require('logging.logger')`, `mwse.logLevel`); `dofile` of a mod's own file; `mwse.loadTranslations`
  from the mod's `i18n/eng.lua`; `debug.log` and `debug.getinfo` (where the chunk came from only);
  `io.open` answering nil (no files are read); the old getters (`tes3.getMobilePlayer`,
  `getDataHandler`, `getGame`); the classes as globals (`tes3vector3.new`, `tes3matrix33`,
  `niSourceTexture`...); `mwse.memory` as a stub. A call documented to give an iterator
  (`tes3.iterateObjects`, `cell:iterateReferences`) gives an empty one instead of nil, and a field
  documented as a string (`tes3.installDirectory`) is a string, not a table. `modConfigReady` is
  sent after `initialized`, as MWSE does. Tests: `what_the_nexus_dump_s_mods_use_is_there`; the
  survey itself is `survey_one_mwse_mod` (ignored, `WG_MWSE_MOD`).
- **OpenMW Lua: what Static's 446 downloaded mods use is there** (`luarun.lua`). Running each mod's
  scripts as its `.omwscripts` register them, with OpenMW 0.51's built-ins, on a test scene: 356
  ran with no error, 364 after these. A vector's element-wise `emul` and `ediv`;
  `nearby.NAVIGATOR_FLAGS` with OpenMW's values (it was empty, so `Walk + OpenDoor` failed); the
  engine's own input actions in `input.actions` before any script registers one (`Sneak`, `Use`...);
  `core.magic.effects.records` with every effect, by id and as a list (it was empty);
  `core.dialogue.greeting`, `persuasion` and `voice`; `core.mwscripts`. All 446 together, as one
  load order: 410 global and 544 player scripts start; what stops is a missing dependency not in
  the downloads (`ErnPerkFramework`, `CharacterTraits`), a mod's own "not installed" check, or the
  mod's own syntax (DregaccioTravelLedger has a line break inside a string). Test:
  `what_static_s_openmw_mods_use_is_there`; the survey is `survey_one_openmw_mod` (ignored,
  `WG_OMW_MOD`, `WG_OMW_RES`).
- **Walking actors no longer redraw the whole scene's shadows and are posed every frame near the
  camera** (`06_gl.js`). Each time an actor started or stopped walking its batches were filtered into a
  new statics list. The material groups draw only when built from the renderer's current list, so
  after the first actor changed animation the whole scene (all 25 cells) fell off the grouped path for
  the rest of the session and was drawn object by object; and the shadow casters' revision was bumped,
  so the sun's cached shadow of the whole scene was drawn again, several times a second in a town.
  They now swap in place: the groups stay in use and only the moving casters are listed again. A live actor's pose rate was taken from the middle of its run's box, which
  grows as it walks, so one near the camera was posed as if far off (10 or 2 a second, or held); it is
  now taken from where the actor stands, every frame within 3,000 units.
- **NPCs no longer vanish for a moment when they set off or stop** (`78_wg_animblend.js`, `10_preview.js`
  `sameChain`, `boneFullTS`). The animation blend started each bone of the new animation from the old
  one's pose node by node, and checked only that the two chains were as long. An animation's chain holds
  the nodes it moves, so an idle's and a walk's can be as long and be other nodes: one node's pose was put
  on another, the body's parts were flung away, and the actor was gone until the blend ended (a quarter
  second). Chains of the same nodes (their still parts alike) blend node by node as before; otherwise the
  bone's whole transform blends. A rigid part on another chain is another shape, and is not blended.
  Test: `animblend.test.js` (chains of other nodes told apart; the bone starts where it was and turns in place).

- **MO2 with Kezyma's OpenMW Player is read and sorted as MO2 has it** (`ordercore::install`, `plain.rs`,
  the viewer's connect). Reported on the Discord: choosing the MO2 install did not read the `openmw.cfg`,
  choosing the cfg changed nothing in MO2, and what MO2 had switched off showed as on. Four causes, all
  from MO2's own files and the two plugins' source:
  - *The plugin was not known.* The cfg an MO2 install feeds OpenMW with was looked for only as
    AnyOldName3's Export to OpenMW (`OpenMW Exporter\config path`), so an install with OpenMW Player was
    taken for one that runs the game itself and its cfg was never read. OpenMW Player's is found: the
    profile's own `openmw.cfg` (in the profile folder when the profile keeps its own INI files, else under
    `plugins/data/OpenMWPlayer`), else the path set in its options (`OpenMWPlayer\openmwcfgpath`), else
    `Documents/My Games/OpenMW/openmw.cfg`. The older plugin is found as before.
  - *The wrong `Morrowind.ini`.* MO2's Morrowind support keeps the plugins that are on in a
    `Morrowind.ini`'s `[Game Files]`: the profile's when "use profile-specific game INI files" is on
    (`LocalSettings` in the profile's `settings.ini`; on when nothing says), the game folder's when it is
    off, and a copy left in the profile is then stale. The reader took the first ini that listed plugins,
    so a stale copy showed every plugin MO2 had switched off as on. It now takes the one MO2 reads, and
    when the other lists plugins the profile has off, says which file is used and which is not.
  - *The sort went to the wrong folder.* The profile's folder was taken to be the folder of the ini that
    was read, which is the game's when the profile keeps none: `loadorder.txt` was looked for there, not
    found, and skipped in silence, so MO2 read its own old order on the next start and wrote the ini back.
    The profile's folder is now the profile's, and a profile with no `loadorder.txt` is told so.
  - *Dummy plugins.* With "dummy esp" on, OpenMW Player has MO2 list `X.omwaddon.esp` and
    `X.omwscripts.esp` for the `.omwaddon` and `.omwscripts` it switches on. They are read as the files
    they stand for (so they count as OpenMW's, and match the cfg), and written back under the names MO2
    lists. Only with OpenMW Player installed.

  Choose the MO2 install, not its `openmw.cfg`, to sort a list MO2 manages: OpenMW Player rebuilds the cfg's
  `content=` from MO2's plugin list each time OpenMW is run from MO2. Tests: `with_profile_inis_off_mo2_uses_the_games_ini_not_a_stale_copy_in_the_profile`,
  `with_profile_inis_on_mo2_uses_the_profiles_ini`, `a_profile_that_says_nothing_follows_mo2s_default_which_is_profile_inis_on`,
  `the_profile_folder_is_the_profiles_not_the_inis`, `kezymas_openmw_player_is_found_by_its_profile_cfg_or_its_setting`,
  `the_older_export_plugin_is_still_found`, `open_mw_players_dummy_plugins_are_read_as_the_files_they_stand_for`,
  `a_sort_reaches_the_profiles_load_order_whichever_ini_is_in_use` (the installs are built as MO2 and the
  plugin lay them out; the first fails without the fix). Not run here: MO2 itself, or OpenMW Player running.

### Added

- **Where a frame's CPU time goes, in the performance report** (`05_wg_perf.js`, `11_events.js`). The
  report timed the GPU by pass and the page's submit as one number; it now also says the page's own
  parts a frame over its last 120 frames - drawing, posing skins, MWScript, the actors' AI, Lua's
  answers applied, actors moved and their animations swapped (mean and worst) - with how many parts
  were posed and actors moved, the gaps between drawn frames with the long tasks among them (the
  collector's pauses show up there), and Lua's round trips. Always on: a few clock reads a frame.
- **Actor info** (`79_wg_actorinfo.js`, the viewport's 🛈 switch): over each actor near the camera
  while the Scripts run, its AI package (and combat or fleeing), the animation it plays and whether
  it is blending or still loading, whether it waits for its walk mesh, and how often it is posed.
- **Tools → Lua mods** (`viewcore::luacheck`, `lua_check`, `80_wg_luacheck.js`): each Lua mod of the
  load order run on its own (OpenMW's built-ins, a small scene, records and files answered as in the
  Preview; MWSE mods each main.lua; three workers at a time) and what its scripts said sorted -
  another mod needed (a module, an interface, or its own "not installed" check), a plugin not
  loaded, the mod's own fault, other errors - and what the Preview does not run yet, ranked by how
  many mods reach for it. Above them the load-order lint: interfaces used that no script provides,
  settings groups registered in two files, a mod in two data folders.
- **The Scripts panel: each script's errors and time, and what it needs** (`73_wg_scripts.js`,
  `74_wg_lua.js`, `luacheck::deps`, `lua_deps`). A badge on each row: its errors since the start and
  its time a frame (a Lua script's from the runner's own clock, `status.cost`; an MWScript's from
  the page). Turning a Lua script or file on also turns on the scripts that provide the interfaces
  its mod uses (OpenMW's built-ins among them), and the log says which and why.
- **Tools → Lua settings** (`luafiles::storage_write`/`storage_set`, `lua_settings_read`/`write`,
  `81_wg_luasettings.js`): the settings OpenMW keeps for Lua mods (`player_storage.bin`,
  `global_storage.bin`) by section, and one changed at a time: true/false, numbers, text, vectors and
  colors; a list, a table or a value it cannot show is kept as it is (its bytes carried through).
  The file is written only when it reads back as exactly the settings meant, through a new file
  moved over the old, and the untouched original is kept once as `<file>.wg-backup`.
  Checked on Static's own `player_storage.bin` (275 sections, 1,430 values): read whole, and written
  back with the same values, key types and bytes (only the order of keys differs). It took three
  fixes found that way: the newer OpenMW's version byte (1; the layout is the same, and a file is
  written back with the version it had), an infinity (S3maphore's "no maximum": JSON has none, so
  its bytes are kept, and the scripts get `math.huge`), and tables keyed by numbers out of order
  (kept as pairs, `$table`, so `t[3]` stays a number key and is not written back as `t["3"]`).
  Test: `a_real_storage_file_round_trips` (ignored, `WG_STORAGE`, on a copy).
- **Tools → HTN AI** (`82_wg_htn.js`, `viewcore::htn`, `htn_deps`/`htn_read`/`htn_export`): an
  actor's behaviour built as an HTN domain for FluadHTN (Safebox's HTN framework): Selects, Sequences,
  Actions and Pause plans, from ready-made game blocks (wait, wander, walk to a point or an object, go
  to or follow the player, attack, show a message, play an animation, set a value) and checks (a value,
  the player near, health low, in a fight, the hour, an item carried, a chance); world-state values,
  "watched" ones set from a game check each tick so the actor plans again when the world changes;
  effects counted while planning. Checked as it is built (an empty Select, a Pause outside a
  Sequence, a missing value, a branch that hides the ones after it), saved as `*.wghtn.json`, and
  exported as a mod for OpenMW (`.omwscripts`, an actor and a player script) and MWSE (`main.lua`),
  written only inside the folder picked. FluadHTN is not included: the mod requires the copy the
  player installed, and the page shows whether the setup has FluadHTN's OpenMW and MWSE builds and,
  for OpenMW, Rubic0n's LuaJIT (told from stock LuaJIT by its table helpers), which the OpenMW build
  needs. Advanced: custom Lua checks and actions per engine, effect kinds, while-running conditions,
  and the generated Lua. *Try it in the Preview*: the behaviour planned and run on an actor of the
  loaded cell while the Scripts run, by the page's own planner (FluadHTN's rules: the first branch
  that decomposes, a Sequence's effects counted step by step, a plan replaced only by one taking an
  earlier branch, Pause plans continued), with the plan, the values and a log.
  Checked: the exported mod run on FluadHTN's Nexus OpenMW build with Rubic0n (greets once, wanders,
  continues after a Pause), told to need Rubic0n on stock LuaJIT, and on FluadHTN's Nexus MWSE build
  (`MWSE/lib/sb_htn`, which the setup check looks for); the ignored test `survey_htn_export` runs an
  export for 30 ticks.
- **Light GPU** (Preview › Scene; `26_water.js`, `06_gl.js` `LIGHT_REFL_MIN`, `58_wg_distant_objects.js`;
  Static 2026-11-24: one switch for a weak GPU): the water's reflection at a quarter of the screen
  (half before) and without parts under 160 units (a cup, a bottle, a small rock: a few pixels of a
  small, blurred picture), 2x multisampling instead of 4x, and distant objects 5 rings past the loaded
  ones instead of 10. Off by default; saved as `light_gpu`; the Report says which.
- **Occlusion culling for the reflection and the ground** (`29_wg_occlusion.js` `_occView`,
  `_occCaptureRefl`): each view keeps its own read-back - the reflection's depth is a texture now, read
  back after it is drawn and tested from the mirrored eye (its objects were 63 ms of Static's UHD
  frame) - and the ground's chunks are tested in both. **Walking actors no longer switch it off**: a
  script's move of a part under 256 units no longer drops the read-back (`OCC_MOVE_BIG`; Static's
  report, a read-back 28 frames old with the Scripts on - every actor's step had dropped it).
- **Camera views and screenshots** (`84_wg_views.js`, Preview › Links & export › Views): save where the
  camera stands, by name, for the loaded cell (in world units, kept on this machine), and go back to it,
  orbiting, flying or walking as it was; **Screenshot…** saves the 3D view as a PNG where you choose,
  the panels never in it and, ticked, without the selection's highlight and the stepping arrows.
- **HTN AI: places and schedules** (Static 2026-11-24, from Liam Mello: "place all the anchor
  points in your editor since it shows what the world looks like ... map out detailed NPC
  schedules"; `82_wg_htn.js`):
  - **Places**: named anchor points in the behaviour, each set from where the Preview's camera
    stands (**+ Place here**, **Here** to move one), kept in the `.wghtn.json`; renaming one renames
    it in every step and schedule row that goes there.
  - **Go to a place**, a new step: walks there (as Walk to a point, the place's point written into
    both engines' Lua at export, and played by the Preview's run); a place that is not there is a
    problem the check names.
  - **Schedule**: hour blocks (from, to, a place, what to do there: wander, stand, idle, or a reusable
    part). **Put in the behaviour** adds them as its last branch, a Select "Schedule" with a Sequence
    an hour block (Go to the place, then the activity, while the hour is in the block); put in again,
    it replaces the one before. Which cells' NPCs run it is the behaviour's Cells (who runs it).
  Tests: `htn.test.js` (the schedule's steps, both engines' Lua, a missing place, the Preview run
  going to bed at 22h).
- **The jobs batch, and the Lua round trip** (Static 2026-11-24, "lets do all this"; `90_wg_jobs.js`):
  - **Jobs** on the top bar: every long command the pages start (Merge Lands, Merge objects, the
    Mesh optimizer, Check meshes, the Lua check, tes3cmd, Save Check, the Conflicts scans, the Load
    order's sort and export) seen as it goes through `Engine.inv`, no page changed for it; its
    panel says how long each has taken and how far it has got (the mesh tools' count, Merge Lands'
    last line). **Cancel** where the engine can stop one: Merge Lands (as before), the mesh writes
    (`meshes_cancel`, `nif_batch::STOP`: the meshes not yet written are said as cancelled) and the
    Lua check (`lua_check_cancel`: the mods not yet started). **Open folder** for what one wrote
    (`open_path`: only a folder the person chose this run, as the writes are held to). A job under
    half a second is not listed.
  - **The OpenMW Lua round trip, about ten times shorter.** The prelude read each frame's JSON with
    `string.find`, which the scripts' safety layer answers with a matcher in Lua for a repeating
    pattern on a long string; the reader's own patterns are fixed and linear, so it now takes the C
    functions before they are replaced, and compares bytes instead of making a string a character.
    On a frame of 300 actors (`step_time_on_a_busy_scene`, release build): a step from 98 to 8.8 ms
    median, its worst from 175 to 16 ms; reading the frame from 94 to 7.6 ms. The reader answers as
    before (216 frames, edge cases and random ones, compared with the old one).
  - **The round trip split** in the Report's performance part: making the frame, the call across to
    the program, the collision, the pipe to the worker, and in the worker reading the frame, the
    scripts and writing the answer (`status.t`, the worker's `ms`, the program's `host` times).
  - **Links follow the theme** (Static 2026-11-24: "links should follow our themes so we can read
    them"): every link in the accent color, visited ones too; the new panels' colors are the
    theme's own (`--err`, `--grow`, `--ac`, `--acd`, `--bg2`) where they named ones it does not
    define, and so is the file browser's favorite star.
  Tests: `jobs.test.js`; viewcore `step_time_on_a_busy_scene` and `json_alone` (ignored: timings).
- **The Lua and HTN batch** (Static 2026-11-24, "lets do all this"; `89_wg_luadeps.js`, `82_wg_htn.js`,
  `viewcore::luafind`, `lua_find`, `open_web`):
  - **Lua mods: what the mods need, turned on.** The check's findings gathered into one list at the
    top, each need once with the mods that need it: an interface (`I.X`), a module (named in the
    message when the finding's own label lost it), a plugin's global. Each looked for in the setup:
    a content file in the data folders not in `content=` whose registered script sets
    `interfaceName = 'X'` (`.omwscripts` and `.omwaddon`), or a plugin with that GLOB; and the Load
    order page's mods folder, scanned, for those and for a module's file (`scripts/a/b.lua`, or its
    `init.lua`). **Turn on** adds it on the Load order page as a drop does (content=, and data= for
    a folder); **Turn on all**; **Search Nexus** for what is not installed, in the person's browser
    (`open_web` opens only Nexus Mods' Morrowind pages and modding-openmw.com, https, URL characters
    only).
  - **HTN AI: who runs it by faction, class or cell** as well as record id (any one). OpenMW asks
    `types.NPC.getFactions` (else the record's primary faction) and its class, and asks again when
    the actor changes cell; MWSE the NPC's faction and class and the reference's cell. A cell is a
    name or an exterior's `x,y`. The README says who.
  - **HTN AI: four more templates**: sentry (challenges at night, warns off a skooma carrier, stands
    watch; picked by the guard class), worker (works by day, eats at noon, rests at night, catches
    its breath), pilgrim (walks to a shrine, prays, moves on), coward (calls for help and runs when
    hurt or in a fight). Every template's Lua compiles (checked with Lua 5.4).
  - **HTN AI: breakpoints in the Preview run**: ○ beside a step (or the inspector's box) pauses the
    Preview as that step starts, before it acts, on the page's planner or on FluadHTN; **Step** goes
    on to the next step that starts, **Continue** to the next breakpoint. This session's only.
  Tests: `luadeps.test.js`, `htn.test.js` (breakpoints, who runs it), viewcore `luafind`.
- **The Load order and Conflicts batch** (Static 2026-11-24, "lets do all this"; `88_wg_lo_qol.js`,
  `ordercore::why`, `loadorder_why`):
  - **Why here?** (the button over content=, or double-click a plugin): where it loads and between
    which plugins; on the curated list or one of yours, and from where; the plugin the sort placed
    it right after or before (or the hint that pulled it); every rule block naming it, read again
    with its file and line (`rules::blocks_with_lines`), the installed plugins it puts before and
    after, and those the order has on the other side; its header masters, each with whether it
    loads before it; the refused rules naming it. Each plugin named is a link to its own answer.
    After a plain sort, the plugin's file is found through the setup's own folders.
  - **Snapshots**: the page's order kept by name, per openmw.cfg; one kept on its own before each
    Sort and after each Export that writes (the last 10 of those, 40 in all). Compare lists added,
    taken out, ticked on, ticked off, and moved (what is left once the longest run still in the
    same order is set aside, so one plugin moving is one, not fifty); Restore puts the order on the
    page, a plugin it lacked kept at the end, off.
  - **Reviewed marks** on Conflicts' records and files, each with the plugins (or folders) it had
    when marked; a record another plugin comes to touch shows ↻, changed since. The lists filter by
    them; Mark shown reviewed and Clear marks. Tests: `lo_qol.test.js`, ordercore `why`.
- **The Land view's batch** (Static 2026-11-24, "lets do all this"; `87_wg_land_qol.js`):
  - **Mirror**: each dab laid again across a north-south line, an east-west line, or four ways,
    round the loaded cell's middle or a center clicked; the lines drawn over the ground. Not the
    ramp, whose line runs from where its stroke began.
  - **Pick** for the Color brush: the vertex color under the next click.
  - **Road or path**: points clicked on the ground (drawn, Backspace takes the last back), then
    Build road: the ground's height along a curve through them, smoothed over the road's width
    and held to a steepest slope both ways, leveled across the width and blended back over the
    shoulder; a land texture painted along it (at least one 512-unit texture cell wide).
  - **Paint by rules**: each texture cell of the loaded land gets the first rule's texture its
    ground matches, by height, slope (across two vertices each way) and distance from ground
    under the sea; all the land, or inside or outside the painted mask.
  - **Heightmap PNG**: the loaded cells' heights out as a 16-bit grey PNG (north at the top, the
    range in a `tEXt` entry and the file name), and any non-palette PNG put back on, stretched
    over the loaded cells, between a lowest and a highest height, at a strength.
  - **Strokes**: the last 30 strokes, roads, rule paintings and imports, each with the cells it
    changed; "Back to before this" puts those cells back as they were before it (heights,
    colors, textures) and sends them to the patch. The list is cleared when the Editor's undo or
    redo steps the patch, and Drop takes the strokes it drops off it. Test: `land_qol.test.js`.
- **The Editor's batch** (Static 2026-11-24, "lets do all this"; `85_wg_palette.js`,
  `86_wg_editor_qol.js`):
  - **Ctrl+P, a command palette**: pages, every tool, the Editor's key actions, the buttons and
    switches on screen, the cell's saved views, the load order's cells, and records by id
    (`record_search`, new in `viewcore::search`: an id that starts with the words first, then one
    with a part that does, then the rest, shortest first).
  - **Back and forward** through the records and references opened (Alt+Left, Alt+Right, the ◀ ▶
    in the record dialog's title).
  - **Pending › Diff**, per record, and **Diff all**: each changed field, what the load order has
    and what the patch writes, with ↶ to take back that field alone.
  - **Bulk edits by an amount**: the Object Window's "Set a field on all of them" (and a cell typed
    in its table with several selected) takes `+10`, `-10`, `*1.25`, `x2`, `+20%`; each record
    changes from its own value, whole numbers stay whole, one undo step (editcore `change_many`,
    `editSetMany` with `op` and `by`).
  - **Script Edit**: Ctrl+Space completes a record id (quoted when it has a space) or the script's
    own variable; **Where is it set?** lists each line of every script that sets the variable under
    the caret (`script_writes`, comments left out).
  - **A response's placeholders**: a `%name` that is neither one of the game's text defines nor a
    global variable, and an `@` without its `#`, named under the text as you type (spelling is the
    box's own spell check). Tests: `editor_qol.test.js`, editcore's case "many records changed by
    an amount", viewcore `search`.
- **"No visible geometry" only for what has none** (`10_preview.js` `isMarkerMesh`; Static 2026-11-24:
  "the mist and smoke are particle emitters, the other 3 are editor markers"): a mesh with particle
  systems, and an editor marker (`editormarker`, `marker_`), are no longer reported. Test, for this and
  the three above: `preview_views.test.js` (views per cell and put back, the clean frame, a read-back
  per view and dropped on a big move, the markers).
- **TODO: the workflows** - `subset sort\workflows` and `.github/workflows` match (Static 2026-11-24);
  the lines saying the attestation and the pins waited to be copied are corrected.
- **HTN AI: Wander and the other AI steps work in the Preview's run on FluadHTN**
  (`82_wg_htn.js`; Static 2026-11-24: `actor.lua:33: attempt to index field 'AI' (a nil value)`).
  The exported mod's actions are OpenMW's AI packages (`I.AI`), which OpenMW's built-in scripts
  provide; the Preview runs those only when they are turned on, and they were off. "Run on
  FluadHTN" turns them on for the run (and says so in its log), and the exported Lua checks for
  `I.AI` and, where it is missing, prints one line saying why rather than failing each tick (in
  the game it is always there). Run on FluadHTN's Nexus OpenMW build: without the built-ins the
  greeting runs and the one line is printed; with them, Wander starts OpenMW's Wander package.
- **Docs brought up to date**: the README (the Tools table's Lua mods, Lua settings and HTN AI;
  the Journal's and the Dialogue window's graphs; occlusion culling; the actors; the Report's
  performance part; how `boot.js` finds the engine), QUICKSTART's tools, PREFLIGHT's page checks
  (`npm run sinks`, the engine `boot.js` starts), TODO (the Preview on a weak GPU, HTN AI's run on
  FluadHTN), and `viewer-shell/MANIFEST.md` (seven page files, five engine modules and the
  commands: 157 now, the sixteen new ones listed and the eight replaced by their byte versions
  taken out).
- **NPCs climb stairs again** (`73_wg_scripts.js` `stepTo`, `CLIMB_LAG`; `71_wg_walk.js`
  `aiBlocked`; Static 2026-11-24: "npcs seem to get stuck on stairs? one step and then they
  stop"). Two faults. The eased height (the smoother movement of 2026-11-23) trailed a rising
  floor by up to STEP_Z, and the knee probe, measured from those trailing feet, met the stairs
  as a wall; going up it now trails by 2 units at most (going down it still eases). And the
  knee probe reached a whole half-width and the step ahead, where 45-degree stairs are already
  above the knee; it reaches half the width now, and the chest probe, which still reaches all of
  it, stops the body short of a wall. Test (`actors_smooth.test.js`, against the walk's own
  `aiFloor` and `aiBlocked` with exact ray answers): a ramp and stairs of 16, walking and
  running, at 60 and 20 frames a second, climbed with no frame held; a wall still stops it.
- **HTN AI: choose FluadHTN's folder** (`htn::chosen_omw`, `chosen_mwse`, `omw_sources`,
  `deps_chosen`; `htn_deps`'s `fluadOmw`/`fluadMwse`; `lua_run_start`'s `extra.fluadDir`):
  clicking a FluadHTN chip on the HTN AI page picks that build's folder, kept on this machine
  (× forgets it) and sent with every check. Any level of it does: the data folder, `scripts`
  or `scripts/sb_htn` inside it, or the archive's folder that holds it; for MWSE, Data Files,
  a folder with `MWSE/lib/sb_htn`, or `sb_htn` itself. Found there, the chip is ✓; when the
  folder is not a data folder of the load order the page says the game loads it only from a
  data= line, and "Run on FluadHTN" takes its Lua from there. A folder without the build is
  said so. Tests: `a_chosen_folder_is_found_at_whatever_level_was_picked`, and the chip, the
  kept folder and × in `htn.test.js`.
- **CI: the boot checks no longer hang** (`ui/tests/boot.js`): since 2026-11-23 CI builds the
  headless engine with `--release` (`target/release/wg-view-serve`) and the boot check started
  `target/serve/wg-view-serve` only. The spawn failed into the catch-all handler and every
  engine call waited for ever, so "cell viewer boots" ran until GitHub cancelled it (an hour
  on). It now starts the first build that is there (serve, release, debug; WG_VIEW_SERVE
  still wins), fails at once with what to build when there is none or the engine does not
  start or ends early, and fails after ten minutes (`WG_BOOT_LIMIT`) naming the calls it was
  waiting on.
- **A folder unpacked again is indexed again** (`vfsindex::stamp`): the overlay's saved file
  index took a folder as unchanged while its modified time was; 7-Zip sets the folders it makes
  to the archive's stored times, so a folder deleted and unpacked again matched and its old file
  list was used (Static's FluadHTN, unpacked in place and not found). A folder's stamp is now the
  later of its modified and created times; the index's version is 2, so every root is walked
  once. Test: `a_folder_made_again_with_its_old_time_is_walked` (fails on the old stamp).
- **HTN AI: FluadHTN on disk is found** (`htn::deps`): when the loaded file list lacks it, each
  data folder is looked at on disk; found there, the chip is ✓ and the page says the kept file
  list is older (reconnect, so the Preview can read it). `why_missing` no longer says "no sb_htn
  folder is in it" of a folder that has it in place. Tests:
  `fluadhtn_on_disk_but_not_in_a_stale_file_list_is_found`, and the page's chip in `htn.test.js`.
- **Occlusion culling** (`29_wg_occlusion.js`; Preview › Scene › "Occlusion culling", on by
  default; saved as `occlusion_culling`): objects, the batches drawn on their own and the
  grass's cell runs that stand wholly behind what was drawn in front of them (a building,
  a hill) are no longer drawn. After the main view's opaque phase its depth is cut into
  8x8-pixel blocks, each keeping its furthest depth, and read back through a pixel buffer
  and a fence (asked for now, taken a frame or two later: the page never waits on the GPU).
  Each frame that read-back is reprojected into the current view (a block's far point back
  into the world through the old view and out through the new one; the furthest wins where
  several land, an empty block hides nothing, every block widened to its 3x3's furthest),
  and a run's box is skipped when the furthest thing drawn anywhere over its rectangle is
  still 2% and 8 units nearer than the box's nearest point. A read-back is dropped when the
  groups are rebuilt, when an object is moved, and after 30 frames; the reflection and the
  shadows do not use it. The Report says how many of the runs on screen it left out, and how
  old the read-back was. Tests: `occlusion.test.js` (behind, in front, through, round the
  eye, an occluder's edge, the camera moved, turned round, walked through the wall).
- **HTN AI: FluadHTN found when it is not loaded yet** (`htn::in_toml`, `htn::why_missing`,
  `htn_deps`): the setup check also reads the customizations TOML set in Wraithguard's settings, and
  when FluadHTN's OpenMW build is in one of its data folders but openmw.cfg has no data= line for it
  yet, the chip reads "in customizations.toml, not openmw.cfg yet" (not ✗) and says to run the MOMW
  configurator (or Export on the Load order page) and reload. When FluadHTN is in neither, a data
  folder that looks like FluadHTN's with `sb_htn` one folder too deep is pointed out with the data=
  line it needs. Tests: `fluadhtn_in_a_customizations_toml_only_is_found`,
  `a_misplaced_or_missing_fluadhtn_is_explained`, and the page's chip in `htn.test.js`.
- **HTN AI: run on FluadHTN in the Preview** (`luarun::start_with_extra`, `lua_run_start`'s
  `extra`, `WgLua.extra`): "Run on FluadHTN" adds the exported OpenMW Lua to the Preview's Lua
  for the chosen actor alone, on the FluadHTN the load order has, and reads its planner's own
  events back (plan, step started, done, failed, replanned, the world state) into the panel and
  the tree. Without Rubic0n's LuaJIT the Preview supplies its table functions (`size`, `new`,
  `isempty`, `removevalue`; written here, none of Rubic0n's code) and says OpenMW needs Rubic0n.
  Wraithguard's planner stays for setups without FluadHTN. Checked on FluadHTN's Nexus OpenMW
  build on stock LuaJIT. Test: `a_page_made_mod_runs_with_the_load_order_s`.
- **HTN AI: more blocks**: run from the player, use or equip an item (OpenMW's own UseItem;
  MWSE's `equip`); an object near, magicka or fatigue below, the player's health below, the
  player carries, a quest's stage. Each for both engines and Wraithguard's planner, run on
  FluadHTN's OpenMW build without an error.
- **HTN AI: editor polish**: undo and redo (the last 100 changes; Ctrl+Z, Ctrl+Y); rows dragged
  to move them (onto a Select or Sequence's right half to go in, else above or below; never into
  themselves, a Pause only into a Sequence); templates for New (guard, merchant, wildlife,
  companion, empty); and reusable parts: a Select built once and used where a "Use part" step
  names it, exported as its own domain spliced in (FluadHTN's `Splice`), built before the parts
  that use it, parts that use each other in a circle refused. A message or an item use that
  changes nothing is warned of (it repeats every tick it can be planned). The guard example now
  yields once. Checked: a part spliced in on FluadHTN's Nexus OpenMW build.
- **HTN AI: the graph view** (List / Graph beside Advanced): the domain drawn top-down as boxes
  joined by branches, a Select's numbered in the order they are tried and a Sequence's in the
  order they run, each reusable part beside it as its own tree; the Preview run's step and plan
  marked. Click a box to edit it; drag it onto another (onto a Select or Sequence's lower half to
  go in, else to its left or right); the + under a Select or Sequence adds a step; double-click
  folds one away. Wheel zooms, dragging the background pans, Fit shows it all. SVG built with
  the DOM.
- **MWScript in the Preview about nine times faster on a big scene** (`73_wg_scripts.js`; Static
  2026-11-23, the Preview's report: MWScript 163.8 ms a frame, worst 606 ms, over Balmora with 615
  plugins). Four lookups walked every object or every reference each time a script asked: `ref->`
  (`firstOf`, every scripted object), a reference by key (`refOf`, which every position and every
  AI step asks), by id (`refById`) and the interior holding one (`cellOf`); they are indexes now
  (`sceneIx`, made again when the scene changes or cells and references come or go, counted at
  most once a frame). And `Return`, which most object scripts reach every frame, is handed back up
  the blocks instead of thrown. Measured on 6,000 scripted objects: 89 ms a frame before, 7.4 ms
  after, and it now grows with the scene instead of with its square. The AI's steps use the same
  lookups. Test: `scripts_index.test.js`.
- **Smoother actor movement in the Preview** (`73_wg_scripts.js` `stepTo`, `turned`, `go`, `face`):
  an actor turns toward where it goes at a set rate (`TURN`, 8 radians a second) instead of
  snapping round, and walks the way it faces, slowed while it still faces away, so it arcs into
  a new heading rather than sliding sideways; it begins a corner a stride before the waypoint;
  its pace eases up from still over a fifth of a second; its height eases over the floor's small
  bumps (under `STEP_Z`, 8 units) instead of jittering, and still takes a stair or a ledge at
  once; turning to face someone (a greeting, a fight) is at the same rate. Test:
  `actors_smooth.test.js`.
- **Graph views for dialogue and quests** (`83_wg_graph.js`, a tree drawn as a graph: boxes
  top-down, labelled branches, folding, wheel zoom, drag to pan, Fit). The Dialogue window's
  **Graph**: the selected topic's responses left to right in the order the engine tries them,
  under a response the choices it offers and the responses answering each, and what it does
  (the topics it adds, journal entries, variables, items); click a response to open it,
  double-click a topic or quest to draw it. Tools → Journal's **List / Graph**: a quest's
  stages in index order, under each what sets it (a response with its speaker and conditions,
  or a script) or that nothing does, and the other quests' stages it also sets (double-click to
  draw that quest).
- **The Preview's MWSE mods find libraries in `MWSE/lib`** (`luarun.rs`, `luarun.lua`): `require`
  looks there after `MWSE/mods` and `MWSE/lua`, as MWSE does, and the folder's files are read as
  sources, never started on their own. FluadHTN's MWSE build lives there. Test:
  `an_mwse_mod_requires_a_library_in_mwse_lib`.
- **"As Lua sees it" in the record dialog** (`lua_record`, `50_wg_editor_record.js`): the record as
  OpenMW's Lua gives it to a script (`types.X.records[id]`), for the kinds the scripts have records of.
- **`tools/apply_patch.ps1`**: a patch checked, applied, the quick checks for what it touches run and
  its suggested commit title (`Suggested-Commit:`) printed; nothing committed.
  **`build_and_check_rust.ps1 -Clean`** trims `viewer-shell/target` first (the old test programs
  cargo leaves behind, the incremental caches); `-Only clean` does only that.
- **The Lua regression corpus** (`viewcore/tests/lua_corpus/expected.json`, `lua_corpus`,
  `tools/lua_corpus.ps1`): 31 of Static's Lua mods (HUDs, interface providers, YAML and settings
  users, AI and animation overhauls, an MWSE mod), by path under his own copy - no mod is in the
  repository - with the errors each gives on its own; a new one fails the run, one gone is said,
  `-Bless` writes the current ones.
- **MWSE mods run in the Preview** (`luarun.lua`, `luarun::start_json`). Each MWSE mod's `main.lua`
  (`MWSE/mods/**`, and the older `MWSE/lua/*`) runs once at the start, in the same sandbox and limits as
  OpenMW's scripts, with:
  - its events: `initialized`, `loaded`, `cellChanged`, `enterFrame`, `simulate` and `activate` (an
    activation a mod blocks is not done), and `event.trigger` between mods;
  - `mwse.log`, `mwse.loadConfig` / `saveConfig` (kept for the run), timers (real, simulation and game
    time), `json`, and `require` of the mod's own modules;
  - the core `tes3` calls on the Preview's scene: the player and the objects drawn (`tes3.player`,
    `getReference`, positions, cells), `messageBox`, `playSound`, globals, `positionCell`, `setEnabled`.
  Everything else in MWSE answers "not run in the preview" once in the Scripts panel and returns
  nothing: the Preview is not Morrowind.exe. The Scripts panel turns MWSE mods off as one (`@mwse`).
  Tests: `an_mwse_mod_runs_on_the_preview_s_scene`, `mwse_starts_one_main_lua_a_mod`.
- **Every call OpenMW's Lua API documents is defined in the Preview** (`luarun.lua` `api_fill`,
  `viewcore/src/lua_api/openmw.json`, `tools/lua_api_surface.py`). The surface is read from OpenMW's
  own definition files (`files/lua_api/openmw`, the commit kept in the file; names and documented types
  only). A call the Preview does not do yet answers a value of its documented type (0, false, '', a
  list, or an object of the documented type with its own calls) and says once in the Scripts panel that
  it is not run in the preview; a documented package the Preview does not make (`openmw.postprocessing`,
  `openmw.menu`) is made of such calls. What is implemented keeps its own answers; on the scene's
  objects only calls are filled (a field that is nil there is nil in the game). Calls the documentation
  keeps to some scripts (`storage.playerSection`) stay away from the others. A newer OpenMW is a re-run
  of the script. Test: `every_documented_openmw_call_is_defined` (every package a global script can
  require, every documented function a function).
- **Every call MWSE's Lua API documents is defined for MWSE mods** (`luarun.lua` `mwse_env`,
  `viewcore/src/lua_api/mwse.json`, `tools/mwse_api_surface.py`). The surface is read from MWSE's own
  autocomplete definitions (20 libraries, 410 types, 1,436 functions, 191 events; names and documented
  types only, read as data by a reader of Lua table literals, never run) and `tes3`'s 75 enumerations
  with the game's own values (`tes3.objectType.npc` is 1598246990, as in the game). Every library
  (`tes3ui`, `mge`, `lfs`, `mwscript`, `ni`, `toml`...) and `require('mwse.mcm')` is made of typed calls
  that say once they are not run in the preview; what the Preview does (the events, timers, config,
  the core `tes3` calls on the scene) keeps doing it. A reference has MWSE's documented calls and its own
  `data` and `tempData` tables. The surface is read only when the load order has an MWSE mod. Test:
  `every_documented_mwse_call_is_defined` (every function of `tes3`, `mwse`, `tes3ui`, `event`, `timer`,
  `json`, `mge`, `lfs` and `mwse.mcm`; the constants; a reference's calls and data).

- **Markup in answers is tested: a taint sweep, a golden-DOM helper, and a plan for the innerHTML strings**
  (`ui/tests/taint_sweep.js`, `golden/`, `sink_inventory.js`, `editor/markup_names.test.js`,
  `viewer-shell/DOM-API-PLAN.md`). `WG_TAINT=1` could only end an answer with a tag. It has six forms now
  (`WG_TAINT_MODE`: `tag`; `dq` and `sq`, a quote that ends an attribute; `ent`, an entity read twice; `url`, a
  script URL in an href or src; `pack`, a language pack's text through `T()`), and `npm run taint` runs every
  Editor test under each, fails if any becomes an element, and counts how often the payload was on the page as
  text (a run that never saw it proves nothing; `pack` did not, in the Editor harness, and says so). It also
  records which of the 198 known innerHTML statements a run reached (`html_sinks.coverage.json`): **46**. The
  other 152 are reached by no Editor test, so a clean run says nothing about them yet (`boot.js` reaches some;
  it is not measured). Nothing was found in the 46. `golden/golden.js` keeps the DOM a view builds as a shape in
  a file (tags, attributes, text, form properties, whitespace read the way the page lays it out), so a view can
  be built another way and shown to be the same; `golden/hostile.js` is the shared set of hostile names;
  `editor/markup_names.test.js` is the model of a per-view test, for the Load order page (seen to fail with the
  escaping taken off the plugin rows). `sink_inventory.js` lists the places by kind and file. CI runs the sweep.
  The plan is the rules, the loop and the order for converting the 205 places a view at a time. Tests:
  `golden_sig.test.js`, `markup_names.test.js`; the sweep was also seen to fail, and name the sink, with one escape
  removed.

## 5.0.5

### Changed

- **Merge objects: choose where the plugin is saved, and its name** (`61_wg_tools.js`; `tools_merge_objects`'
  `name`). The pane only had a folder box, and left empty it wrote into the data folder holding
  most of the load order, which can be a mod's own folder, without saying which. Now:
  - The box shows that default folder by name.
  - A **File name** box and **Save as...** (the system's save dialog) set the folder and the name
    together. Any plugin name ending .esp, .esm or .omwaddon; .esp is added when none is given.
  - The confirm before writing names the whole path. The button says the file it builds.
  - The output's own name, whatever it is, is still left out of the merge's inputs. The folder
    and the name are kept between sessions.
  - Tests: `tools_panes.test.js` (the default shown, Save as, the name and folder sent, a bad
    name refused) and `merge_name_tests`.
- **The Mesh optimizer and Check meshes read the load order's archives** (`nif_batch::collect_all`,
  `Candidate::read`). They read loose meshes only; now a mesh in a BSA the load order names is
  read too when no loose file overrides it, a later archive over an earlier one, as OpenMW and the
  viewer resolve them. Its optimized or repaired copy is written as a loose file, which wins over
  the archive. An archive's results are cached as one entry an archive (keyed by its size and
  time), so a second run reads Morrowind.bsa's meshes again only when it changes. A missing
  archive is named. Test: `nif_repair.rs` `meshes_in_archives_are_checked_behind_loose_files_and_written_loose`.
- **A finer physics split for slender hollow shapes** (`physcore::grid_for`). V-HACD's grid was 32
  voxels along the longest side; a vase 12 wide and 160 tall had its inside two voxels across, and
  a crate dropped into it stood on a lid at its rim. The grid now keeps the narrowest side 16
  voxels across, up to 128 along the longest, with up to 32 parts. A boxy shape keeps 32 and 16.
  Test: `something_dropped_into_a_tall_narrow_vase_rests_inside_it`.
- **The Mesh optimizer reads proven repairs first** (`nif_batch`, `nif_repair::mended`). A mesh
  with a fault Check meshes mends for certain (a UV flag left off) is measured and optimized from
  the repaired copy, and the copy written is repaired too. Its row says so. Such meshes were listed
  as unreadable before. The measurement cache's version moves to 2, so the next run measures again.
- **tes3cmd is built in** (`toolscore::tes3cmd`, `tools_tes3cmd`, `61_wg_tools.js`, `cli/src/main.rs`).
  The Tools page's tes3cmd runs staticnation/tes3cmd-rs inside the app, now a git dependency of
  `toolscore`, so no tes3cmd.exe or Perl is needed. The external tes3cmd is an opt-in fallback:
  tick "Use external" and give its path, or leave the path empty to have it found. A command that
  runs Perl code (`modify --run`, `--program-file`, a `/.../e` replacement) uses the external one
  when there is one. The log's `Engine:` line names which ran. The command line has it too:
  `wraithguard tes3cmd <command> ...` takes tes3cmd's own commands and flags, so a batch file only
  adds `wraithguard`. Compared through the engine with the Perl on the fixture, the logs and files
  match, apart from the Perl's master-cache line, its `at FILE line N.` on errors, and `fixit`,
  where the released script dies and the port finishes.
- **The built-in tes3cmd reads the masters where they are** (`tes3cmd_rs::cli::run_over`,
  `toolscore::tes3cmd::stage_set`). Only the plugins being worked on are copied for a run; the
  masters are read from the setup's data folders, never copied and never written. When a command
  writes one (`fixit` synchronizing every header, `resetdates`), the write goes to a private copy
  in the staging folder. The external tes3cmd still gets copies of the masters.
- **tes3cmd's whole-order and two-plugin commands run once** (`WHOLE_ORDER`, `PAIR`). `fixit`,
  `multipatch` and `resetdates` run once over the plugins added, staged as that load order,
  instead of once per plugin (so `fixit` over 8 plugins built the multipatch 8 times). `common`
  and `diff` run once on the two plugins added, and say so when there are not two. A plugin such a
  run makes (multipatch.esp) is put in the folder holding most of the plugins, a backup kept of one
  already there, and the log says to add it to the load order.

- **A cell reaches the page as bytes** (`cell_data` and `interior_data` answer `WGCD`, `pack_cell`
  in `viewer-shell/src/cellviewer/commands.rs`). After the cell's few other fields as JSON come
  its ground and its references:
  - the heights as f32, the engine's normal per vertex as i16 components, VCLR's RGB bytes and the
    texture indices as u16 (empty for a room). These were JSON number lists and hex strings, about
    100 KB of text a cell that the engine wrote and the page parsed back.
  - the references, and the models, lights and actors they draw, as WGTB tables
    (`refs_tables_marked`): one row a reference, its review history in a table of its own, each
    object's model, light and actor once however many references place it. These were a JSON
    object per reference.

  The page reads it with `CellWire.read` (`ui/src/17_cell.js`) into the same objects and typed
  arrays the JSON gave: positions still to the hundredth and rotations to 1e-5, heights to a tenth,
  normals divided by 32767. Checked against the engine before the change on every cell and room of
  the boot fixture, plain and reviewed (with a plugin's NPCs, groundcover and `.kf` meshes added):
  the same answers. The headless engine (`wg-view-serve`) answers both as bytes too.

- **Distant objects, path grids and Where used reach the page as bytes** (WGTB tables, read
  with `unpackTables` into the shapes the JSON had):
  - `distant_objects`: up to 30,000 references of seven numbers each, as `meta`, `models` (mesh,
    radius, tier) and `refs` (model row, position, rotation, scale), rounded as before.
  - `pathgrid`: `grids` (cell, plugin), `points` and `edges`, each row naming its grid.
  - `where_used`: `ids`, `meshes` and `places` (cell, label, count, position, rotation, ground).

  Checked against the engine before the change on the boot fixture (and with a hand-made plugin
  of two path grids): every answer the same.

- **The cell map, its heat and the Conflicts scan reach the page as bytes** (WGTB, read into the
  shapes the JSON had):
  - `world_map`: `map` (tile size, sea color), `bounds` and `cells`, a row a cell.
  - `cell_coverage`: `plugins`, then `ext` and `int` with a row per plugin a cell has, and `extc`.
  - `conflicts_scan`: every plugin named once, in `plugins`, and `list` (type, id, winner, involves
    your plugins) with its plugins and deleters in tables of their own; the per-cell summary the
    same way (`cells`, `cell_types`, `cell_plugins`, `cell_by`, `cell_winners`).
  - `conflicts_verdicts`: one byte a record, its code.

  Checked against the engine before the change, in each scan mode with and without your own
  plugins and exclusions, including hand-made plugins that conflict on statics, cells and a
  deleted record: every answer the same.

- **The Load order sort and the rest of the Conflicts page reach the page as bytes** (WGTB, read
  into the shapes the JSON had):
  - `loadorder_compute`: the report (`report`, `report_names`), the plan's lists in one `lists`
    table, `data_result` and `origins`; a refused sort says so in `head`. `loadorder_scan` and
    `loadorder_export` likewise. The Load order page and the Tools page read them with the same
    `loReadPlan` / `loReadScan` / `loReadExport` (`59_wg_loadorder.js`).
  - `conflicts_resources`: every data folder named once, then a row a conflicting file, its
    providers, and what its mesh loses where the mesh was read.
  - `conflicts_by_plugin` and `conflicts_plugin_group`: the Plugins tab's tree and a plugin
    judged.

  Checked against the engine before the change (sorts plain, with a subset, data paths,
  groundcover, scanned lines and refused; the file scan with and without compare and meshes, on
  identical, changed and broken copies of a mesh): every answer the same.

- **The Editor's object lookups and the scene's sounds reach the page as bytes** (WGTB):
  `editor_actors` answers the same `actors` and `models` tables as a cell, read with the cell's
  own reader (`CellWire.refs`), and a cell and the Editor now write an actor in one place
  (`write_actors`, `commands/editor.rs`); `editor_ref_names` (a box selection's names) a row a
  key asked, its plugins beside; `sound_emitters` a row an object whose light or script loops a
  sound. The one-id and few-row answers - `sound_records`, `region_sounds`, `regions_list`,
  `music_list` - stay JSON. Checked against the engine before the change: every answer the same.

- **Script sources and the Lua scene's record types reach the page as bytes** (WGTB):
  `script_texts` a row a script (name, id, its whole text, no longer escaped into JSON) and
  `lua_scene` a row an object of the scene with its type, beside the registered scripts. The
  editor tests' own stand-in engines answer them as the engine does (`wgtb` and `addTables` in
  `ui/tests/editor/harness.js`). Checked against the engine before the change: every answer the
  same, 102 scripts among them.

- **The scene's scripts reach the page as bytes** (`scene_scripts`, WGTB): the scripted objects,
  their scripts' whole texts and the start scripts, the globals, and the actors and containers
  with what they carry and their stats (`WgScripts.readScene`, `73_wg_scripts.js`). The editor
  tests' stand-ins answer it through `sceneTables` (harness.js). Checked against the engine
  before the change: every answer the same.

- **Lint and a save's game state reach the page as bytes** (WGTB): `tools_lint` its counts and a
  row a warning; `dialogue_state_from_save` the character, then factions, globals, journal and
  inventory a row each (`WgScripts.readSave`). Checked against the engine before the change:
  every answer the same.

- **The Physics drop's fall reaches the page as bytes** (`phys_drop`, WGTB): a row per body per
  frame, its position and rotation, beside the time taken and whether it settled
  (`WgPhysics.readDrop`). What the page sends to drop (the bodies, statics and ground) is still
  JSON. Checked against the engine before the change on falls of one and two bodies, a mesh
  with only drawn triangles, a missing mesh, drop-only, an interior and malformed requests:
  every answer the same.

- **WGTB's writer and a reader are `viewcore`'s** (`viewcore::wgtb`): the command layer uses
  it as before, and a `viewcore` answer can write bytes itself. The reader reads every table
  back, refusing anything malformed (the requests to come carry bulk numbers that way), and an
  `F` column carries a list of f32. **The Lua panel's scan reaches the page as bytes**
  (`lua_scan`): `luascan::scan` returns the scan as rows, `scan_tables` writes them, and the
  module's tests check the rows. Checked against the engine before the change, on an install
  with no Lua and one with three registered scripts: every answer the same.

- **Seven JSON lists retired**: `editor_tags`, `cells`, `textures`, `scopes`, `texture_usage`,
  `assets` and `editor_cell_refs` are gone from the engine; their byte commands are the one way.
  The page reads them with `listBytes` (`50_wg_editor.js`, was `listTwoWays`), and a list still
  never comes back empty: the engine refusing is said as it is, and bytes that do not read are an
  error naming the list. `editor_records` stays as the Object Window's second way. Boot now checks
  the lists against each other on the fixture (each cell's reference count against its own
  reference list, the scopes' cells among the cells) instead of against the JSON.

- **Requests can be bytes too** (`Engine.send(cmd, bytes, headers)`, `03_core.js`): the page
  sends a raw body, the command reads it as Tauri's `ipc::Request` (`raw_body`, `header` in
  `commands.rs`), and header values are percent-encoded so a path in any script crosses. Bulk
  numbers go as WGTB (`packTables`, `50_wg_editor.js`, read by `viewcore::wgtb::read`). The
  headless engine takes them as base64 under `body`, with `headers` (`wg-view-serve`; its
  Tauri stub has the request types).
  - **The Physics drop's request is bytes** (`WgPhysics.pack`, read by `PhysRequest`): the
    bodies' matrices and drawn triangles, the statics, and the page's 65 x 65 heights per
    square, as f32, where they were JSON text the engine parsed back. Checked against the
    engine before the change on twelve drops, the page's own ground among them: every fall the
    same.
  - **`write_b64` is `write_bytes`**: the report's screenshot goes as its PNG bytes, the path in
    a header, where it was a base64 data URL inside JSON.

- **The Editor's land links send their numbers as bytes** (`editor_land_link`): `editLandSet`,
  `editLandColors`, `editLandTextures` and `editPathgridSet` go as WGTB (`WgEditor.landTables`,
  through `Engine.send`), where a cell's 4,225 heights and 12,675 color bytes were JSON numbers.
  `editcore::links` answers them with `call_land` on the values (`LandBody`), under the same
  lock, journal sync and edit as their JSON form (`answered`, shared with `call_with`). Callers
  still ask `WgEditor.ask` as before. Checked against the engine before the change: the same
  answers, pending patch, pending land and journal after each of eight edits, refusals included.

- **tes3cmd's results are a list you can filter and undo** (`toolscore::recdiff`, `tools_tes3cmd`,
  `tools_tes3cmd_undo`, `61_wg_tools.js`). A run's answer now carries, beside the log, every record
  it removed, added or changed in each plugin. That comes from comparing each plugin before and
  after the run, so it works for any command, built in or external, and says which subrecords of a
  changed record differ (`FRMR -3` for a cell's cleaned references). The Tools page lists them
  under the run with a filter, kind chips and a plugin picker. **Undo selected** puts the ticked
  records back as they were: a removed record where it was, a changed one as it was, an added one
  taken out, the header's record count moved to match. With every record put back, the plugin is
  byte for byte the file it was. The plugin as it was is kept with the run in the staging folder's
  `results` (the last ten runs), and undo refuses a plugin that changed since the run. The log
  folds away when there are records to list. The answer is WGTB bytes (it was JSON).
- **Conflicts judges a record once** (`verdicts_of`, `JUDGED`, conflicts.rs). The record list's
  verdicts and a plugin's records (Judge all asks once per plugin) each read every plugin of every
  record again, so a plugin was read once for each plugin it shares a record with. A record is now
  judged once and kept with the scan, until the next scan or until a plugin it was judged from
  changes on disk (its size or date, checked on each use). Compared with the engine before the
  change over every plugin of the five test installs (276 answers, the same bytes), and after a
  plugin changed between calls.
- **`editor_records` checked, the TODO item closed.** The Object Window's JSON second way reads on
  every list of the five test installs (200 lists, the same rows as the bytes) and with record text
  holding quotes, backslashes, tabs, control characters, DEL and bytes the code page leaves
  undefined. The answer that did not read on Static's setup was from 4.4.1, through the Python
  app's loopback server, which 5.0 retired.
- **README revised for the program as it is** (2026-11-18): MO2 and Morrowind.ini installs
  (Setup, the Load order page's Plain mlox and Export, the command line), the Editor's *Edit a
  plugin* in place, the Land view's masks, Merge Lands' models, seam repair, cells left out and
  OpenMWMergedLands import, the Master flags warning, the three cameras, tes3cmd built in, the
  missing `--merge-repair-seams` and `--merge-seam-except`, the backups' names, and Safety
  reworded to match (a plugin is written when you ask for it, a backup first). Setup's tes3cmd
  field now says it is the external one, and "neighbouring" and "behaviour" in the Merge Lands
  text and the command line's help are American.
- **American spelling for the mesh tools**: the mesh viewer's button reads "Optimize draw order"
  (it was "Optimise"), and the Tools page's Mesh optimiser is the Mesh optimizer, its messages
  "optimized". The manifest it writes keeps its name, `wraithguard-mesh-optimiser.json`, so an
  output folder made before still has the same file; its `tool` field now reads "Wraithguard mesh
  optimizer".

- **Tauri 2.12.7** (it was 2.12.0), with tauri-build 2.7.6, wry 0.57.3, tao 0.37.2, the dialog
  plugin 2.8.4 and the fs plugin 2.7.1, and smallvec 1.16.6: the patch releases since, nothing in
  the app changed for them. generic-array (0.14.7) and lua-src (551.0) are held where they are by
  crypto-common's and mlua-sys's pins.
- **The tes3 fork at `710b0e2`**: its four fixes (`subset sort\tes3-patches`), which the
  entries on lenient reading and on reserved counts rely on.

- **Every dependency at its newest version**, majors included: toml 1 (landcore, ordercore,
  toolscore), rusqlite 0.43, sha2 0.11, base64 0.23, libloading 0.9, htl-core 0.19, symphonia 0.6
  (its new decoding API, `viewcore/src/audio.rs`) and glam 0.34 (with the tes3 fork), and about
  ninety compatible updates (`cargo update`). zstd 0.14.4 writes the content size into its frame
  headers, so the record bodies tes3's serde stores read `KLUv/SAR...` where they read
  `KLUv/QBY...`; the case fixtures are recorded from the Rust for that. The gtk-0.18-patches fork
  now carries glib-macros and gtk3-macros on proc-macro-crate 3, so proc-macro-crate 1.x/2.0 and
  their pinned `toml_edit` 0.19/0.20 leave the build.

- **The command line's clock is the `time` crate** (it was chrono, which is no longer maintained,
  RUSTSEC-2026-0543). Tauri already brings `time` in, so nothing new is built; the `.bak` and
  export stamps, the trace lines and the cell map's date read as before. The local offset is read
  once, as the run starts: on Linux `time` won't read it once a second thread is running.

- **The Linux AppImage is `Wraithguard_Toolkit-x86_64.AppImage`** (it was
  `wraithguard-linux-x86_64.AppImage`): AppImageHub's catalog wants no "linux" in the name. The
  plain tarball keeps its name.

- **Merge Lands blends two plugins' changes in Merged Lands' own arithmetic** (32-bit, as its
  `classify_conflict` and the OpenMW fork's are; it was 64-bit, the Python's). Compared over every
  pair of changes from -2,048 to 2,048: 9,746 of 16.8 million blends were a unit apart, and two
  were judged minor where the original judges them major or the other way. Only `Resolve` and
  `Auto` against the masters blend; against the load order (the default) `Auto` writes the same
  plugin as before. Two more of its rules, against the masters: a cell no master has is blended
  as any other (each plugin's change measured from zero), where it took the later plugin's heights
  (the Python's rule, kept against the load order); and the same change from two plugins is no
  conflict, where it counted as a contested vertex.

- **Merge Lands leaves `groundcover.omwaddon` out by default**, as OpenMWMergedLands does: grass
  placed as references, with no land of its own to merge. A list already saved on the Tools page
  is kept as it is.

- **Merge Lands measures each plugin against the load order by default** (`--merge-model loadorder`,
  the first choice on the Tools page; Static, 2026-11-16), as OpenMWMergedLands does: the later
  plugin's value stands where two plugins changed a vertex, and a later record that carries plain
  ground over an earlier mod's hill wins it. `--merge-model masters` is the original Merged Lands'
  model, which keeps both mods' edits. A model chosen before on the Tools page is still the one
  it remembers.
- **`Auto` against the masters blends, as the original Merged Lands does**: where two plugins both
  changed a vertex, heights, normals, colors and the world map are blended (its `Resolve`), and
  textures are the later plugin's. It took the later plugin's for every layer (the Python's rule).
  Against the load order `Auto` is the later plugin's for every layer, as the fork has it.
- **A strategy that cannot be done as written no longer stops the merge.** `Resolve` (or
  `Curvature`) on `texture_indices` is the later plugin's textures, said in the log: texture numbers
  are names, and the average of texture 3 and texture 7 is texture 5, a third and unrelated one.
  `Curvature` on a layer with no height surface is `Resolve`. Both were errors.

- The cases recorded from the Python (`tests/fixtures/land_merge_cases.json`) no longer hold
  the engine to the Python's bytes where the fixes above change them (three of the five
  cases); `landcore/tests/fixtures/land_merge_cases_audit.json` records what the engine
  answers there, and says how to re-record it.

- **Merge Lands, faster on a real order** (Static's 619 plugins, 2026-11-10: the finish step
  took 4 s, slopes 2.2 s of it, and the reference landmass 3.9 s). The slope limiter stops
  going over the cells once nothing changes (a pass then is the one before it again: its
  refusals counted for each pass left, the report the same), and goes over a handful of
  changed cells on one thread instead of waiting at every level on every core. The masters'
  terrain is decoded across the cores. The cell digests' loop is quicker (the same numbers).
  The same `Merged Lands.esp` byte for byte. With Verbose the log now also splits the digests
  from the cleaning, and the plugin's encoding from its write to disk.

### Fixed

- Scripts: a walking actor no longer slides ahead and snaps back each step (Static: "still rubberbanding"). Morrowind's walk and run carry the body forward on `Bip01` through each cycle and back at its loop; the actor was moved as well, so the body ran ahead of it and jumped back every cycle. As OpenMW's accumulation does, `Bip01`'s travel across the ground is taken off when a group is laid out (its height kept), and the walk or run is played at the actor's pace against how fast the group carries the body (`anim_groups` now gives each group's velocity), so the feet keep the ground.
- Scripts: no still copy of a walking actor left behind (Static: "a clone that didnt move and I couldnt click", "two fargoths"). The far objects, once loaded, install the scene's own list of batches with theirs; an actor's mesh swap (walk, idle) changed only the renderer's list, so that put the actor's first batches back where it stood and dropped the ones the AI moves. The swap now changes the scene's list too, and the far objects load with the Scripts on (they waited for the renderer's list to be the scene's very array, which a swap replaces). Each actor the AI walks has its walk mesh built ahead, one at a time, so it does not glide with its legs still while the first one is built.
- OpenMW Lua windows: a part a mod puts in its window's content and updates on its own (`bar:update()`) is drawn as part of that window, as OpenMW draws it, not as a window of its own laid out against the screen: BetterBars' health bar (`relativeSize = v2(0, 1)`) no longer runs down the screen's left side, and Horizontal Compass's strip and cell name stay in the compass. A window is drawn at the end of the call, as OpenMW renders at the end of the frame, so parts added after `ui.create` are in it, and many updates in a frame send it once. A widget with a size cuts what it holds to its bounds, as OpenMW's do, so the compass shows its letters through its window instead of the whole 6144-wide strip.
- Scripts: actors stand on what is under them, as the walking camera does: the higher of the land and the objects' collision surfaces under a step above their feet. They climb stairs and raised floors a step at a time, walk down off them, and have a floor indoors, where there is no land.
- Scripts: walking actors no longer snap back ("rubberbands"). Each time the scene was drawn again it took where every actor stood when the drawing began; live actors are now put straight where the scripts have them once it lands. And it is drawn again far less: an object replaying the group it already plays (a mist's `PlayGroup idle2 1` every frame) no longer redraws the scene, only a change that lasts 300 ms does.
- Scripts: actors collide as the walking camera does: a step into the objects' collision shapes (knee and chest rays, the same collision world, built around the camera) stops them, and after a moment a wanderer picks somewhere else and anything else plans its way again. Actors keep out of the walking player's room, and the walking body bumps into actors where they stand now.
- Scripts: actors walked under the AI but did not move on screen ("not drawn live" in the Actors list). Turning the Scripts on asks for the scene to be drawn again with each actor in batches of its own, but whether the Scripts run was not part of the scene's cache key, so the scene already on screen was kept. It is now; the boot check fails when the AI's actor is not drawn live.
- OpenMW Lua, from a second load-order log (each checked against the mod's own source): a global script's settings group now stores its defaults where global and actor scripts read them (`storage.playerSection` is only for player and menu scripts, as in OpenMW; FollowerDetectionUtil, GoHome, Sneak Is Good Now, signposts); `table.unpack` and `table.pack` on LuaJIT (fresh-loot); `I.Controls`, `I.Camera` and `I.GamepadControls` only in player scripts, so a global script no longer requires `openmw.self` (TakeCover, FairCare, SBMR, BMS, skill-evolution); OpenMW's `projectiles.lua` runs, giving `I.Projectiles.TYPES`; `openmw.ambient` in menu scripts (UIToolkit and the settings renderers that depend on it); `core.stats` skills and attributes by id (skill-evolution, MRF); `core.getGMST` in any case (InventoryExtender, Magic Window Extender, Stats Window) and the load order's text settings (NCG's `sFatigue`); `types.X.records` by id and `record(nil)` (FriendlierFire, NGarde); `vfs.open` and `vfs.lines` on scripts (MSS, which Sneak Is Good Now needs); `input.triggers` and `input.actions` (the Super settings renderers); `ui.layers` with OpenMW's names and the screen's size (BetterBars, HUD Weapon Charge).
- Scripts: on a big load order no object's script ran and no actor moved: the engine's answer for the scene's objects came back after the scene was drawn again (turning the Scripts on draws the actors on their own) and was dropped, and the newer scene's gathering did not ask again. The answer is now kept and bound to the current scene, so the actors' own AI packages start.
- OSV-Scanner: heapless 0.8.0's nine 2026 advisories (RUSTSEC-2026-0574 to 0582, all "unsound") are ignored with reasons in `osv-scanner.toml` and `deny.toml`. heapless comes only through rstar 0.13.1, which parry3d 0.31.1 (Rapier's latest) still requires; rstar uses only heapless's `BinaryHeap`, which none of them cover. Drop the entries when parry3d moves to rstar 0.14.
- **The AI checked against OpenMW's source** (`openmw-master/apps/openmw/mwmechanics`: aiwander.cpp,
  actors.cpp; Static, 2026-11-19: "NPCs still dont wander ... what are we doing wrong").
  - **A wanderer could wait for ever.** Its wait lasted until the idle it played ended, and an
    idle whose length never came (the model not yet known when it began, or the engine not
    answering) never ended. Now a play once with no length ends after five seconds
    (`animsFrame`).
  - **The greeting is OpenMW's** (`Actors::updateGreetingState`). The NPC greets after two
    quarter-second updates within Hello x iGreetDistanceMultiplier, turns to the player and plays
    Idle2 for `iGreetDuration`, then goes on with its wander though the player is still there.
    It greets again only once the player has been past `fGreetDistanceReset`. It used to stand
    for as long as the camera was near, which held still whoever was being looked at.
    `game_settings` sends the two settings.
  - **Lua can drive an actor, as in OpenMW.** `self:enableAI(false)` takes the AI off it
    (actors.cpp's `mDisableAI`), and `self.controls` (movement, sideMovement, yawChange, run)
    moves it: forward by its walk or run, turned by the yaw, on the ground (`byControls`).
    Both were ignored before.
  - **What the AI is doing is shown.** The Scripts panel's Actors list puts the actors with
    packages first, nearest the camera first, each with its package, what it is doing
    (walking, waiting, greeting), how far it has moved, and whether it is drawn live. The log
    says at the start how many actors took up their own packages and of which kinds, or warns
    when the scene's actors came with none.
  - Tests: `ai_routes.test.js` (the greeting's course, a play with no length,
    the controls) and `luarun::tests::lua_controls_reach_the_page`.
- **Actors' AI moves them on screen** (`06_gl.js` `moveInstance`, `18_cellpreview.js`
  `previewMoveRef`; Static, 2026-11-19: "npcs dont wander ... the ai doesnt actually affect the
  scene").
  - **The cause.** The packages ran and the actors' positions changed, but each move handed
    WebGL's `bufferSubData` a plain array, which it refuses with a throw. That threw inside the
    frame, after the position was recorded and before anything was drawn, so no move reached
    the screen. Now:
    - The matrix is a `Float32Array`.
    - A move the renderer refuses falls back to the next rebuild rather than throwing.
    - One actor's AI failing is logged once and does not stop the others.
  - **Tested end to end.** `boot.js` `WG_AI_CHECK=1` turns the Scripts on in the page with the
    real engine and reports what each actor's AI did. With a one-NPC plugin carrying its own
    AiWander, the NPC wanders. The test's stand-in renderer now refuses a plain array as WebGL
    does (`ai_routes.test.js`).
- **The Scripts panel's globals list scrolls** (`73_wg_scripts.js` `drawState`, `drawLog`).
  - **Redraws are coalesced.** A script that does something every frame rebuilt the game state
    every frame, and a list rebuilt under the wheel never moves. The state and the log are now
    drawn at most every 400 ms, held while the pointer is over them, and drawn once it leaves.
  - **Repeats are counted.** A log line repeated back to back is one line with a count (×20).
  - **Title bar pinned.** A floating or docked panel's title bar (Pause, Step, Reset, close)
    stays at the top while its body scrolls, and the browser no longer nudges the view as the
    live lists above are redrawn (`viewer_only.html`).
  - Test: `scripts_panel.test.js`.
- **Mods' settings have their defaults, and OpenMW's enums their values** (`viewcore::luarun`,
  luarun.lua).
  - **Menu scripts run once, for their settings groups.** OpenMW runs a mod's MENU scripts first,
    and their `I.Settings.registerGroup` writes each setting's default into storage. The preview
    left MENU scripts out, so a player or global script reading its own settings got nil:
    FollowerDetectionUtil's `checkFollowersEvery`, ImpactEffects' `combatDistance`, and a
    timer's period in signpost-fast-travel, wcmle and very likely go-home (`openmw_aux/time.lua`'s
    `period <= 0`). Now each MENU script runs once at the start, with a menu `I.Settings` that
    stores the defaults where OpenMW's does (player and global storage alike) and does nothing
    for pages and renderers. It does not run again.
  - **Enums carry OpenMW's own values** (from `resources/lua_api`): `types.Actor.EQUIPMENT_SLOT`,
    the Armor, Weapon, Clothing, Creature and Apparatus `TYPE`s, and `core.magic`'s
    `EFFECT_TYPE`, `RANGE`, `SPELL_TYPE` and `ENCHANTMENT_TYPE`. An empty one gave nil to a mod
    keying a table by slot or effect: "table index is nil" at load.
  - Test: `luarun::tests::a_mod_s_menu_settings_and_enums_are_there`.
- **OpenMW 0.52's Lua: what a big load order calls is answered** (`viewcore::luarun`, luarun.lua;
  Static's log of 2026-11-19).
  - **The combat and spellcasting interfaces are run.** 0.52 split `combat/interface.lua` into
    `interface_local.lua` and `interface_global.lua`, so `I.Combat` was never there, and ten mods
    and OpenMW's own music and combat scripts stopped at it. The spellcasting interfaces and
    scripts run too.
  - **The rest of 0.52's types API is answered.**
    - The skills and attributes, and `stats.ai` with the record's ratings.
    - `isSwimming`, `isOnGround`, `getWalkSpeed` and `getRunSpeed` (the actor's own pace),
      equipment and selected spells, encumbrance, barter gold, knock-down and hit recovery.
    - `NPC.races` and `classes`, dispositions, factions.
    - `Item.itemData` and `isCarriable`.
  - **The older names mods still call**: `stance`, `equipment`, and Player's `activeSpells`
    (NPC, Creature and Player now share the Actor's functions).
  - **Lists can be looped over.** An actor's spells, active spells and effects keep their
    methods on the metatable, so a loop over one finds its entries, not `add` and `remove`.
  - **Colors have their methods** (`asHex`, `asRgb`, `asRgba`).
  - **Game settings.** `core.getGMST` answers every Morrowind font color (an unlisted one, the
    normal color) and the load order's own numeric GMSTs.
  - **Rays, input and the cursor.** `nearby.asyncCastRenderingRay` (answered at once) and the
    navigation calls; `input.CONTROL_SWITCH`, mouse and controller buttons, axes and action
    types; `ui.getCursorPosition`.
  - **Records and objects.** A record carries its model; an object has an `owner`.
  - **Interfaces the preview does not run** (`I.Controls`, `I.Camera`, `I.GamepadControls`,
    `I.Projectiles`) answer with a stand-in that does nothing, named once in the log.
  - Test: `luarun::tests::what_a_big_load_order_calls_is_answered`.
- **Meshes with UV sets and their `Has UV` word 0 did not read** (`gardenfell-nif`
  `NiGeometryData`, Wraithguard patch 0024). The reader skipped the UV sets, took the texture
  coordinates as the triangle count, and the mesh failed. The viewer showed nothing, and the
  conflict and optimizer scans called it unreadable. nif.xml sizes the UV sets by `Num UV Sets`
  alone, and the reader now does too. In a 765-mesh corpus this changes six blocks in three meshes
  and nothing else, and each now ends exactly where the next block starts. OpenMW gates on the
  word the same way, so Check meshes writes such meshes with it set.
- **Two more bounds in the tes3 fork** (staticnation/tes3 `reserve-count-bounds`, with
  `nif-uv-sets-by-count`). The NIF object and root counts, and a leveled list's `INDX` count, were
  reserved as read. A damaged count of 4 billion asked for 34 to 137 GB, and the process aborted,
  which no error handling can catch. They are now capped by the bytes left (in `Cargo.lock` since
  `710b0e2`).
- **tes3cmd's own backups were copied into your mod folder** (wg_fixes61, unreleased). A command
  not told `--hide-backups` (`delete`, `modify`) keeps tes3cmd's backup beside the plugin
  (`Conf_A~1.esp`), and the new-file step took those for plugins the run made. Only plugins are
  taken now, and never a `~N` backup.
- **tes3cmd no longer writes your masters** (`toolscore::tes3cmd::stage`). The staging hard-linked
  each plugin's masters into its private `Data Files` when the drive allowed, as the Python did.
  So a command that writes the masters it finds (`fixit`'s header sync and date reset,
  `multipatch`, `resetdates`, a `modify` that matches a master) changed the real Morrowind.esm
  through the link, with the external tes3cmd as much as the built-in one. The masters are copied
  now, and dropped after a custom command so a changed one is never reused.

- **The Land view's texture mask, "As drawn", where three textures meet.** The renderer lays
  each texture over the ones below it (the most painted the opaque base, as the engine orders
  them), so what shows of a lower texture is its own coverage times what the ones over it leave;
  the mask took each texture's coverage alone, and halfway between a road and a rock cell drawn
  over it said half road where a quarter shows. It now follows the renderer's order and stacking,
  and holds a cell's edge where no neighbor is loaded, as the engine does (it had counted that
  ground as none of the textures). Where two meet nothing changes: the shader adds no curve to
  the linear blend (checked, 2026-11-17).

- **Merge Lands' "repair the seams the terrain already has" mends a seam between two cells it only
  borrowed** (the untouched neighbours of changed cells, held still so the changed cells meet them).
  Such a seam fell between the two rules that pick existing seams and stayed open: on the audit's
  order at 24 units, (-2,-12)/(-1,-12), 16 units apart along five vertices. The vertices only those
  two cells hold now go to the two heights' mean, half the gap each, within the gap given; the
  border's ends, corners other cells hold too, are left.

- **Merge Lands uses less memory**: each cell's working grids are dropped as soon as it is merged,
  not kept until every cell is done, and the plugins' records are freed once they are decoded (the
  masters' once the reference landmass is built, each mod's as its cells are read out), where they
  were held to the end of the merge. The write frees as it goes too: the load order's landmass and
  the reference once the finish step is done, each merged cell once its record is made, each
  record once it is encoded (they were all held beside the file's bytes). On the 300-plugin
  benchmark the process's peak went from 1.72 GB to 1.31 GB, then to about 0.8 GB (1.42 GB
  before the normals were merged), and what the merge itself adds to the heap from 783 MB to
  451 MB, with the same plugin written. Heights are also packed in 16 bits where they fit, not
  32; a merged cell's colors and normals in a byte each where they fit, not 32 bits (they were 228
  of its 270 MB at the finish step), and one taken whole from the masters or the winning record
  shares that record's copy; the records each cell's normals are kept against (190 MB there) are
  freed once its normals are final, and normals that come out as they went in are not copied.

### Added

- Scripts: animation blending, as OpenMW's "Smooth animation transitions": a walking actor's change of animation (walk, run, idles, a script's group) eases in from the pose it was in instead of snapping - each node's rotation slerped and its translation lerped by the rule's easing over its duration, the scale at once. The rules are OpenMW's: the load order's `animations/animation-config.yaml` (or `.json`; OpenMW's own from its resources folder; its defaults otherwise) and a model's own beside its `.kf`, matched by `group:key` with `*` and `$`, the bottom-most rule winning; OpenMW's fifteen easings. New engine command `anim_blend_config`.
- **An actor's walk starting or stopping no longer draws the whole scene again**
  (`18_cellpreview.js` `previewSwapActor`, `06_gl.js` `swapLive`; `73_wg_scripts.js` `redraw`).
  - **Each live actor draws on its own.** While the Scripts run, each actor has batches of its
    own, one instance.
  - **Only its mesh is swapped.** When its animation changes (a walk starting or stopping, an
    idle played, a script's group), its new mesh is loaded, cached after the first time, and
    batches are built for it where it stands. Its old batches are taken out and freed. The
    scene's material groups are left as they are, since live batches are never in them.
  - **A newer change wins** over one still loading.
  - An actor that is not live still waits for the scene to be drawn again.
  - Tests: `ai_routes.test.js` (walking swaps its mesh with no redraw, stopping swaps it back,
    the newer change wins).
- **The town's people walk about: each actor's own AI packages are run** (`World::ai_packages`,
  `scene_scripts`' `actor_packages`; `73_wg_scripts.js` `gather`, `ai`, `nextPackage`). Only the
  packages scripts started were run, and a town's people have theirs in their records, so
  everyone stood in their idle. Now, while the Scripts run:
  - **Their own packages.** Each actor's AI_W, AI_T, AI_F, AI_E and AI_A start from its record,
    in order, the next once one is done. A script's own Ai* replaces them.
  - **Reset and time.** The Reset flag (OpenMW's repeat) starts a package again once done, for
    the record's packages and for MWScript's Ai* alike. AiWander's `time` is read and kept;
    OpenMW keeps it too and does not act on it.
  - **Navmesh routes are straightened.** They go through the edges the polygons share by a
    funnel, so a route turns only at a corner, on the inside of a bend, instead of zig-zagging
    through the edges' middles.
  - **Animation churn.**
    - A script that plays the same group every frame (the mist and banner mods' `PlayGroup
      idle2 1`) no longer starts it over, which drew the scene again every frame.
    - A queued group a script asks for every frame is queued once.
    - A group with no length, a banner's `Idle` (its still pose), is the mesh's own idle,
      quietly.
    - A group a mesh lacks is logged once per mesh and group.
    - The AI's walks and idles are drawn at most every 1.5 s, and only within 4,096 units of
      the camera. A walk starts at 0, so an actor's walking mesh is one request each time.
  - Tests: `world`'s `an_actor_s_own_ai_packages_are_read`, `viewcore::anim` (a group with no
    length is listed), `ai_routes.test.js` (record packages in order, Reset, a script's
    package first; the funnel round a bend and a U), and `scripts_anim.test.js` (a banner's
    still Idle, the same group asked again).
- **Actors glide, walk at their own pace, flee, greet, and keep out of each other's way**
  (`18_cellpreview.js` `previewMoveRef`, `06_gl.js` `moveInstance`; `77_wg_ai.js`; `World::ai_rates`,
  the stats' Speed and Athletics, `scene_scripts`' `actor_rates`).
  - **Gliding.** While the Scripts run, an actor's batches draw on their own rather than in the
    shared material groups. A move writes the actor's matrix into them, widens its cull run
    and moves its pickable, so it glides every frame. Before, it stepped when the scene was
    rebuilt, a few times a second. Anything else a script moves still steps.
  - **The navmesh.** When one has been chosen in the navmesh overlay, routes go over OpenMW's
    navmesh first, for the agent nearest a person's size, through the middles of the edges its
    polygons share. The pathgrid is used where it does not join the two points.
  - **Pace.** Walk and run come from the record's Speed and Athletics by OpenMW's formulas over
    the game's settings (`fMinWalkSpeed` ... `fBaseRunMultiplier`; a creature's
    `fMinWalkSpeedCreature` and `fMaxWalkSpeedCreature`, added to `game_settings`).
  - **Fleeing.** In a fight, an actor whose Flee and lost share of health come to 100 runs from its
    foe and stops once it is clear.
  - **Greetings.** An actor with Hello, standing or wandering, stops and turns to the player within
    Hello x `iGreetDistanceMultiplier`, and says so once each time the player comes near.
  - **Room.** A moving actor keeps out of other actors' way.
  - The engine now sends AIDT's Hello, Fight, Flee and Alarm for each actor (an auto-calculated
    NPC too) and NPDT's Speed and Athletics.
  - Tests: `ui/tests/editor/ai_routes.test.js` (a live move, pace, fleeing, greeting, room, the
    navmesh graph and its routes) and `world`'s `an_actor_s_ai_ratings_are_read` and the stats
    test.
- **The actors' AI walks the pathgrid and plays its walk** (`77_wg_ai.js`; `73_wg_scripts.js`
  `actorsFrame`, `go`). The scripts' AI packages (MWScript's Ai* and StartCombat, OpenMW Lua's
  `I.AI`) used to step each actor in a straight line toward its goal, through walls, standing
  in its idle. Now:
  - **Routes over the loaded cells' pathgrids,** the points the game's own AI walks. A* runs
    from the grid point nearest the actor to the one nearest its goal, and the exterior cells'
    grids are joined where their points meet across a border. It is planned again every two
    seconds after a target that moves. With no grid, or a goal close by, it is a straight
    line, as before.
  - **Wander as the game does it.** The next goal is a grid point within the package's distance
    of where it began. Then it waits, playing one of Idle2 ... Idle9 by the package's chances:
    MWScript's AiWander arguments, or Lua's `idle` table, which `_startAiWander` now passes on.
    A wanderer with no distance stands and plays its idles.
  - **The walk on the mesh.** `WalkForward` (`RunForward` when it runs, as to a fight) loops
    while it moves, and its idle comes back when it stops (`playAnim`, `by: 'AI'`). A group a
    script plays wins, and the walk stands aside until it ends. A mesh with no walk is asked
    once, then slides as before, with nothing in the log.
  - Actors still step rather than glide, a few moves a second (TODO, The viewer).
  - Tests: `ui/tests/editor/ai_routes.test.js` (the graph and the join, a route around a wall
    and across a border, wander points and idle chances, the walk, a script's group first, a
    mesh without a walk) and `luarun::tests::a_wanderer_s_idle_chances_reach_the_page`.
- **Scripts play animation groups on the mesh** (`viewcore::anim`, `anim_groups`; `73_wg_scripts.js`
  `playAnim`, `18_cellpreview.js` `animModel`; luarun.lua's `openmw.animation`). MWScript's
  PlayGroup and LoopGroup and OpenMW Lua's `playBlended`/`playQueued` used to name the group
  and leave the mesh standing. Now the object is drawn playing it:
  - **On the whole body or on bone groups.** Lua's `blendMask` puts a group on OpenMW's lower
    body, torso, left arm or right arm, so legs can walk while the arms do something else.
    `getActiveGroup` answers per bone group. Bones go to a group by the Biped names, from
    OpenMW's roots: `Bip01 Spine1` is the torso and the clavicles are the arms.
  - **How the engine draws it.** It is asked for `__grp/<spec>/<model>` (an NPC: `group=<spec>`
    among its flags). The spec names each bone group's group and when it began. Each slot's
    window of the `.kf` is moved into a time band of its own, and each link gets its band's
    window and a clock that starts it on its group's first frame, at its own speed.
    Gardenfell's binding and the renderer read it as they always did.
  - **Queues.** `playQueued` and MWScript PlayGroup's default flag 0 wait until what a script
    already plays on those bones ends; flag 1 starts at once; flag 2 starts at once and loops
    until something else. `clearAnimationQueue` drops what waits.
  - **Ending.** A group goes back to the idle once its loops are done: once for PlayGroup, the
    count more for LoopGroup, and until cancelled for a Lua `loops` of infinity or `forceLoop`.
    A group the `.kf` lacks is named in the log with the groups it does have, and nothing
    changes. `isPlaying`, `getActiveGroup` and `cancel` answer from what the page is playing.
  - Blending between groups is not drawn: a group starts on its first frame, snapping from
    the pose before.
  - Tests: `viewcore::anim` (requests, specs, bone groups, bands, retiming), `npc_request`'s
    `group=`, `luarun::tests::animation_groups_are_played_and_end_where_the_page_says`, and
    `ui/tests/editor/scripts_anim.test.js` (slots, the queue, MWScript's flags).
- **Which scripts run** (the Scripts panel; `luarun::start_json`'s `off`, `lua_run_start`'s
  `off`). Each of the load order's registered Lua scripts, OpenMW's built-ins as one switch, and
  each of the scene's MWScripts can be turned off, with a filter and All/None over what it
  shows. The choices are kept between sessions. Turning a Lua script off starts the Lua again
  without it; its text is still read, so a script that `require`s it still finds it. An
  MWScript turned off stops at once.
- **Kinetic physics in the Editor** (the Physics panel, `76_wg_physics.js`; `physcore::Blast`,
  `Body::vel`, `Blacklist`; `phys_drop`'s `kinetic`, `near` and `blacklist` tables). Besides the
  drop:
  - **Blast:** Run, then click a point. Every body within reach is pushed outward with a lift,
    the push falling off to nothing at the edge, and more for a light body than a heavy one (by
    the square root of the mass, between half and twice). Reach and strength are sliders.
  - **Throw:** the selection leaves the way the camera faces, a little upward, at a speed.
  - **Scatter:** Run, then click a point. Copies of the selection (one picked at random each)
    fall from above it, spread over a circle and turned at random, and settle. Keep places them
    as one step; Drop places nothing.
  - **Struck objects move too** (off by default, so only the selection or the copies move): the
    objects around join in, the nearest 300 at most, so what is hit scatters. Those the
    blacklist holds stay as ground and still collide. The blacklist is mesh path patterns
    (`x/ex_*`, `*_wall*`, ...), record types (`DOOR`, `NPC_`, ...) and a size (512 units). It
    ships with Morrowind's buildings, walls, docks, bridges, rocks and trees, doors and actors,
    is edited in the panel, and is kept with the panel's settings. The engine applies it: the
    record's type comes from the load order, the size from the collision.
  - **Keep** moves every object that moved as one step, the struck ones too.

  Tests: `physcore` (a throw lands east, a blast pushes four crates their own way and leaves one
  out of reach, the blacklist holds by mesh, by type and by size),
  `ui/tests/editor/physics_kinetic.test.js` (each event's request, the click, Keep and Drop), and
  the boot check's blast through the engine on the fixture.
- **Battle music** (Preview's Music; `63_wg_sound.js` `musicKind`, `musicFade`). Music/Battle plays
  while an actor of the scene's scripts fights the player (StartCombat, or a blow the player
  strikes), and Music/Explore otherwise; on the switch the playing track fades out over a second,
  as OpenMW switches its playlists. With no Battle music in the data folders, Explore plays on.
  Test: `ui/tests/editor/music_battle.test.js`.
- **Verify mends a land border the patch tore** (`Editor::mend_land_borders`, `editLandMend`;
  the Verify panel's **Mend**, and **Mend all borders** when several). Verify told a cell whose
  border the patch opened ("the border with ... is N vertex/vertices apart") but could not fix
  it. Mend puts this cell's border vertices back on its neighbour's heights, as the patch leaves
  the neighbour, and writes the land as the Land view does. It says how many vertices it moved,
  and how many are still apart if a step was too steep to store. Test: `places.rs`
  `verify_tells_a_land_border_the_patch_opens`.
- **Read past unknown subrecords** (Settings, `--lenient-plugins`; `editcore::plugin::set_lenient`,
  `plugins_lenient`). Off by default. A plugin with a subrecord its record type doesn't know
  failed that record and the plugin with it, so the scans, the Editor and Merge objects left the
  plugin out. The only known case is a test fixture (Gardenfell's `mkesm.js` pads its plugins
  with FILL subrecords); none has been seen in a real plugin. With the switch on, such a record
  is read again with the tes3 fork's `Reader::lenient`, which steps over what it doesn't know
  (the fork's `esp-lenient-unknown-subrecords`, in `Cargo.lock` since `710b0e2`).
  - **Strict first:** a record that reads strictly is read exactly as before.
  - **Kept:** what was stepped over is kept with the record (`__unknown`: each subrecord, the one
    it followed, its bytes) and written back where it was (`with_unknown`), in a patch, an
    in-place edit or Merged Objects. It is kept only when that is proven on the record: the
    crate's bytes for the rest, with it put back, are the record's own bytes. An unchanged record
    is then written back byte for byte, and an edited one keeps the subrecord in its place. The
    Editor's record dialog says which subrecords a version keeps.
  - **Otherwise marked:** where that can't be proven, the record carries the strict read's error
    (`__lossy`) instead. The patch writer (`records_bytes`) refuses it and names it, and Merge
    objects leaves out a record whose last version is marked, since writing it would drop the
    subrecord.
  - **Saved** in the viewer profile (`lenient_plugins`), and set in the engine when the profile
    loads.
- **Merge objects** (Tools, `--merge-objects`; `editcore::mergeobjects`, `tools_merge_objects`).
  TES3Merge's merge, ported: one `Merged Objects.esp` keeps every mod's changes to the records
  two or more plugins change, not only the last one's. It works for an `openmw.cfg`, an MO2
  profile or the game's own `Morrowind.ini`.
  - **The rules are TES3Merge's.** The first version of a record is the base, and the merge
    starts from the last. Each field a plugin in between changed from the base, and the last
    did not, is kept. Leveled lists are combined (sorted by level, then id), effects merge slot
    by slot, and only the Wander AI package merges. A class merges only its specialization and
    flags, a faction only its flags, and a cell only its flags and name (written without its
    references). Its fog-bug, summons and cell-name fixes apply. The inclusive inventory option
    and the lists-only `multipatch.esp` are there too, with the same 32 default record types
    (FACT off).
  - **Where it differs from TES3Merge, on purpose:**
    - its fixes apply to merged records too (TES3Merge skips them there);
    - a record whose last version deletes it is not merged into;
    - a record is written only when it differs from the last version;
    - ids are compared without case;
    - a plugin that doesn't read is left out and named.
  - **Checked against TES3Merge itself**, its C# built here around a verbatim copy of its merge.
    Its test set comes out identical (19 of 19). On a real load order it wrote 452 records and
    this writes 442. The 10 are: deleted potions; records TES3Merge rewrites with no change but
    its re-encoding; the summoned creatures its fix patches wrongly; and one NPC's flags, where
    TES3Merge writes a blood type no plugin has. A run takes 0.5 to 0.8 s, against TES3Merge's
    4 to 7 s.
- **Check meshes** (Tools, `--check-meshes`; `conflictcore::nif_repair`, `meshcheck_scan`,
  `meshcheck_write`, `gardenfell-nif`'s `netimmerse::repair`). It reads the winning loose copy of
  every mesh in the load order and lists those that are not sound. Each repair is made on a copy
  and kept only if the whole file then reads to its end:
  - **A `Has UV` word left at 0 where there are UV sets** is set to 1. The file still reads as
    the same mesh, so OpenMW, older tools and the tes3 crate, which trust the word, read it too.
  - **UV sets counted that aren't there** has the count set to 0.
  - **A node whose lists after its transform are garbage**, when nothing else links to it, is
    kept with no properties, children or effects, and every block keeps its number. This one is
    a guess, marked as one, and written only when ticked (`--check-meshes-guesses`).
  - **Unreadable** for any other reason, with the reason: another NIF version, a block type
    outside Morrowind's format, or not a NIF at all.

  **Write repaired** puts the ticked ones, at their own paths, into a folder added last in the
  load order, with `wraithguard-check-meshes.json` saying what came from where and what was
  mended. Over a 765-mesh corpus: 715 sound and 5 mended (The Unhatched's `nf_x_temple_main.nif`,
  Baths of Vvardenfell's two bath-steam meshes and its `dbs_meatstick.nif`, by a guess). The other
  45 were outside these: 40 are NIF 4.0.0.0, 3 use block types outside Morrowind's format, and
  2 aren't NIFs. No sound mesh was changed.
- **The viewer wears Wraithguard's own theme from its old settings** (`log_theme`) where
  nothing else names one: a profile written before themes were kept in it, or a first start
  with no theme remembered. A theme chosen since stands.

- **A sound is decoded once, not each run.** Its facts and waveform (the Editor's sound
  player, for a Sound record or a response's voice file) are kept in the scans' cache by the
  file that supplies it, while that file is unchanged; which folders and archives have it is
  asked again each time.

- **The Editor's Verify asks less of the record cache on a launch.** A plugin the key index says
  has no records of a type (most plugins have no game settings) is given none without its cached
  records being fetched, one query for 400 plugins in place of one each, and the plugins' sizes
  come from the stamps already taken. Game settings over 620 plugins, 31 with any, the cache
  warm: 12.3-13.5 ms to 2.1-2.2 ms (a synthetic order; the real one's 0.7 s of 2.7 s not yet
  timed again).

- **Merge Lands' "Leave out" has a Default button**, as "Leave cells out" has. The box is kept as
  last typed, so once emptied the default list never came back and every generated patch was
  read (Static's order: 600 mods where the default leaves out 3). The button puts back the
  engine's list (`delta-merged`, `deleted_groundcover`, `groundcover`, `S3LightFixes`,
  `OMWLLFMod`, `merged`, `Merged Objects`).

- **Merge Lands' Verbose log says the peak memory**, after the encode and write times: "peak
  memory 952 MB for the process, 669 MB added by the merge at most". The first is the most the
  process held at once (VmHWM on Linux, the peak working set on Windows; the app's own memory
  too, and it moves by 100 MB or so between runs of the same merge). The second is the most the
  Rust heap grew above what it held when the merge started, counted by `peakmem-alloc`'s
  allocator, which the app, the command line and `wg-view-serve` now install; it reads the same
  every run. The allocator passes reallocation to the system's, so a growing buffer still grows
  in place, and cost nothing measurable on the benchmark (2.45-2.53 s with it, 2.63-3.62 s
  without, within the runs' noise).

- **Merge Lands remakes a world map made for ground that has moved.** A cell whose map no plugin
  changed has the masters' (or the winning record's), made for their heights; where a plugin then
  moved the ground under an entry, the entry kept describing the old ground. It is now made again,
  as an entry under ground seam repair moved already was (the default; "Keep world maps as merged"
  writes the merge's map as it is).

- **The Land view writes land a record can hold** (Static, 2026-11-16, with the patch journal of
  four broken cells round (-5, -1)). Two faults, both fixed:
  - Heights are made storable before they are written, and the page draws what is written: put on
    the eight-unit grid, and every stored step brought within -1,024 and +1,016 by lowering its
    higher end in every cell that has the vertex (`fitSteps`, the step repair Merge Lands uses). A
    cliff steeper than that used to be clamped by the encoder, and as a record's steps add up the
    rest of the row went with it: tears of up to 79 units and spikes where four cells meet.
  - The encoder kept the phase of a cell's first vertex (unreleased, from the OpenMWMergedLands
    alignment above), so the Land view's cells, each with its own, were written up to seven units
    apart at their borders ((-5, -1) with an offset of 88.125). A cell's heights now keep a phase
    only when all of them share it; any other cell is floored onto the whole grid, as before.

- **Merge Lands follows OpenMWMergedLands' own fixes for the terrain audit** (its
  `docs/terrain-storage-audit.md`; Static, 2026-11-16):
  - *Heights keep their phase.* `VHGT`'s offset is a float, so a record can hold 3,204 as well as
    3,200. Each connected piece of terrain is put on the eight-unit grid most of its vertices already
    have (`steps::quantize_components`; a height off it goes to the grid toward zero, as the fork
    rounds), the offset is written with that fraction, and it is read by
    scaling and truncating it once (a cell crossing zero used to split into two phases). Every height
    was floored to a whole offset before, which left a few units between a written cell and a
    neighbor with a fractional offset.
  - *A step no record can store is lowered, not clamped* (`steps::fit_steps`, after the slope
    limiter): the higher end comes down to the bound in every cell that has the vertex, a cell
    outside the merge brought in for it, until none is left. The audit's four clamped vertices are
    22 lowered ones and none clamped. Clamping stays as the fallback, and `--merge-no-clamp` with it.
  - *Normals are merged as authored data*, by the plugin's height strategy (`Auto`: the later
    plugin's). A chosen normal stands where some source has that vector over the same three heights:
    the record that loads, what an explicit `Resolve` made (kept with its geometry), a patch of
    normals alone (with the terrain under it), the plugins that touched the cell, the masters. Anywhere
    else it is worked out from the saved heights. Normals count in the cleaning against what loads.
  - *`LTEX` ids are compared ignoring letter case*, and a later `LTEX` that names no file clears the
    earlier one's.
  - *Cells can be left out of the merge*: for every plugin (`--merge-cell-ignore X,Y`), or one
    plugin's terrain there (`--merge-cell-ignore-by-plugin PLUGIN=X,Y;X,Y`; Tamriel Rebuilt's Hunza
    Camp by default, as the fork has it). A plugin left out of a cell still supplies it in the game
    unless an earlier one's terrain is restored over it, and a record with no heights is not written
    over one that has them.
  - *The world map can be written as the merge has it* (`--merge-keep-world-map`, the Tools page's
    "Keep world maps as merged"), the fork's way; Wraithguard's stays the default.

- **Merge Lands saves the heights its normals were made from** (terrain audit 2026-11-11,
  WG-A01). The heights are put on VHGT's eight-unit grid right after the seams are repaired,
  and the slopes, the normals, the border check and the cleaning all read them from there; the
  encoder used to floor them afterwards, which left 637 generated normals in 38 of the audit's
  39 cells describing terrain that was not the one saved. Equal heights stay equal, so every
  copy of a shared border vertex still agrees. A step the merge could not repair is still clamped by the encoder and the plugin is
  written, as before; the log now names the first cells and says the normals were worked out
  before it. `MergeOptions::allow_clamping` (on by default) off stops the merge instead; on the
  command line that is `--merge-no-clamp`, and on the Tools page "Stop instead of clamping".
- **A border with terrain saved off the eight-unit grid is said** (WG-A01). A neighbor whose record
  has a fractional height offset loads a few units from any cell written beside it (3,204 against
  3,200); the border check compared it floored and saw nothing. The merge now looks at the neighbor
  as the game loads it and names the worst such border in the log. No record can close that gap, so
  the plugin is still written.
- **The slope limiter moves only what VHGT cannot store** (WG-A04). Its limit was a symmetric
  1,008 world units; the byte holds -1,024 to +1,016, so legal steps were moved for nothing
  (five of the audit's cells). It now works to those bounds, in whole eight-unit moves on the
  finalized heights.

- **Merge Lands drops a cell only when the engine already loads it** (WG-A02). What loads is the
  last whole `LAND` record at a coordinate, not the earlier layers laid under it, so a later
  record that omits colors or textures (the audit's Bloodmoon colors and Sand_02 textures)
  no longer hides a restoration: the cell is written. A loaded cell with no colors counts as
  white, so an all-white layer over it is no change, and colors over a missing `LAND` are one.
  A cell written takes the layers the merge has nothing for from the winning record, heights
  included, before the seams are repaired (the OpenMW fork's `complete_landmass_layers`): the
  record replaces the winning one whole, so a layer left out would become the engine's default.
  That holds for a layer the winning plugin's `.mergedlands.toml` excludes too: the settings say
  what is merged, and the fork carries the loaded layer all the same. A cell that is then only what
  loads is cleaned away, so a new cell is not written just to carry or drop an excluded layer.
  A layer new to a cell is kept when every value of it is zero (zero heights, black colors, the
  default texture): a later record that omits it must not turn it into the engine's default
  (the fork's "present zero-valued layers").
  A subrecord the winning record's `DATA` flags do not declare is not counted as loaded (the game
  ignores it): an undeclared `VCLR` used to pass for the cell's colors and get the cell dropped.
- **A cell of textures alone is written** (WG-A06): it used to be refused for having neither
  heights nor colors. A cell the merge keeps and cannot write now stops it, where the line
  said so and the plugin was saved without that cell.

- **Merge Lands follows the configured order, not the extension** (WG-A05). Only the `.esm` /
  `.omwgame` files the order starts with are the reference terrain; one that comes after a mod is
  merged as a mod in its place, so `Base.esm`, `Early.esp`, `Late.esm` gives `Late.esm`'s ground
  as OpenMW loads it (it gave `Early.esp`'s). Orders with every `.esm` first are unchanged. An
  order that starts with a mod is read the same way from its first master on: the masters there are
  the base, later masters keep their place, and the plugins listed before them are merged as the
  first mods, with the masters loading over them (it used to take every `.esm` as the base).
  That is OpenMW's rule, where the `content=` lines are the order. A plain Morrowind install is
  ordered by the dates of its plugin files (next entry), masters first, so there a master is
  never after a plugin.

- **A plain Morrowind install is ordered by the dates of its plugin files, not by
  `Morrowind.ini`** (`ordercore::install::by_date`, `from_layout_for`; the viewer's connect). The
  game takes the plugins `[Game Files]` names and sorts them by file date, the masters first; the
  ini says *which* load, not in what order. Every page read the `GameFileN` order as the load
  order (conflicts, the Load order page, Merge Lands, the Editor's setup, and the viewer's own
  world), so a hand-edited ini, or one whose files had been re-dated, gave a different "last one
  wins" from the game's. The list is now sorted by date (masters, then plugins; the ini's order
  for equal dates; a plugin not on disk last of its kind) and says, as a warning, how many it
  moved. An MO2 profile's list and an OpenMW `openmw.cfg` are still the order as written.

- **The world map Merge Lands generates is OpenMW's** (WG-A07). A cell with no authored `WNAM`
  gets `generateWnam`'s: samples at 0, 7, 14 ... 56 on each axis (not every eighth vertex), a
  height above zero over 128 and any other over 16, truncated; a flat -1,024 reads -64, not -8.
  An authored `WNAM` is kept as it was. Nothing is done to either after that: the Python's rule
  that sank a world-map entry to -1 where the terrain at an eighth vertex was under the sea is
  gone (`sink_underwater_land`, and the generated-map variant added for it), because OpenMW has no
  such rule - it reads a stored map back unchanged and generates one with `generateWnam` alone. An authored map is kept, except the entries whose
  height seam repair or the slope limiter moved: those are made again from the saved height, the way
  the engine generates them, and the log counts them (decided 2026-11-16). `land_merge_cases.json`
  stays recorded from the Python for the two cases that still match it; the other three are held to
  `land_merge_cases_audit.json`, recorded again for this.

- **Merge Lands keeps an authored normal only where all three heights it is made from are
  unchanged** (WG-A03). A normal comes from the vertex and its east and north neighbours (the last
  row and column from the triangle before them), but was kept when the vertex's own height had not
  moved, so a neighbour that moved left the normal beside it stale. And the only source was the
  masters': a normal authored by the record the engine loads at the cell (a later plugin's, or a
  normal-only patch) is now kept first, wherever its own heights still hold, and the master's after
  it. A zero normal is still worked out.

- **Merge Lands reads OpenMWMergedLands' settings** (`merged_lands.toml`; Static, 2026-11-16): the
  Tools page's "Import from OpenMWMergedLands" finds it beside the setup's `openmw.cfg` or in
  OpenMW's config folder (Shift+click, or none found, to pick it) and fills in the plugins and
  folders it leaves out, the cells it leaves out and where it writes; `--merge-fork-config [FILE]`
  does the same for one run, under anything given on the command line. Read once into Wraithguard's
  own settings, not kept in step with the file.

- **Verify finds land borders the patch opens**: a land record whose border with a neighbor is
  apart where the load order had it whole is a warning, with how many vertices and by how much (a
  seam the load order already has is not the patch's). It finds the cells the Land view wrote broken
  before this release's fix.
- **Merge Lands' Tools page can leave cells out** ("Leave cells out": `Plugin.esp=X,Y;X,Y` for one
  plugin's terrain, `X,Y` for every plugin, entries split by `|`), Tamriel Rebuilt's Hunza Camp by
  default, as the command line has it.

- **The Land view's brushes can be held to the textures on the ground** ("Texture mask", in the
  Height and Color modes; Static, 2026-11-16). "Only on these textures" moves or tints only the
  ground painted with the land textures named, and "Everywhere but these textures" leaves that
  ground alone: a road levelled without the grass beside it moving, rock roughened and the sand
  left smooth. Textures are added with Pick (the one under the next click) or from the Texture
  brush, and taken out by a click on their name. Every height tool goes by it (raise, lower,
  smooth, sharpen, flatten, ramp, noise, terrace, erode). A texture cell is four vertices wide, so
  a vertex on the line between two textures takes part of the brush and no step is cut along it.
  Its "Edge" can follow the blend the ground is drawn with instead ("As drawn"): the brush then
  fades across the 512 units between two texture cells' centres, as the textures do.
- **Orbit navigation does not run out** (Static, 2026-11-16). An orbit (right-drag) or a pan
  (middle-drag) no longer stops where the pointer meets the edge of the screen: the pointer is
  hidden and kept in the viewport, as the WASD look does it, and comes back where it was pressed.
  The wheel keeps going in: at the orbit pivot, where the camera used to stop, each notch now
  pushes the pivot on ahead (faster while the wheel keeps turning), toward the cursor when zoom to
  cursor is on. Out, the limit is 300,000
  units, from 60,000 (the far plane is at 400,000).
- **The Land view has a mask that is painted** (the Mask mode, and "Painted mask" in the Height
  and Color modes). The brush paints it onto the ground and Alt rubs it out; it is drawn over the
  ground as a tint (Show), and Invert and Clear do what they say. The height and color brushes are
  then held inside it or kept out of it, alone or together with the texture mask. It is the
  page's own: nothing of it is written to the patch. It is kept between sessions in the page's
  storage, and drawn on the cells the scene builds again as well as on those the brush touches.

- **Merge Lands can repair the seams the terrain already has, opt-in** (`--merge-repair-seams [GAP]`,
  `--merge-seam-except X,Y`; `MergeOptions::existing_seams`). Off by default, the merge repairs only
  the borders of cells a plugin changed, as before. On, neighbouring cells no plugin changed that
  disagree about their shared vertices by at most GAP units (24 if none is given) are repaired
  too; a wider gap is left as meant, and a cell's borders can be excepted. Vertices that touch
  terrain the merge leaves out stay as the terrain has them.

- **The Tools page can repair the seams the terrain already has.** A box on Merge Lands (off), the
  widest gap (24 units) and the cells to leave alone (`X,Y; X,Y`); a cell written wrongly is refused,
  not skipped, as a skipped exception is a border repaired that was meant to stay.

- **The master check notes a plugin whose extension and header disagree** (`[MASTER FLAG]`, "Master flags"
  on the Load order page): a `.esm` whose header is not flagged as a master, or a `.esp` whose header is.
  The extension is the kind everywhere and nothing acts on the note; it is for a file renamed where a
  conversion (the Construction Set, or the merge-to-master tool) was meant.

## 5.0.4

### Added

- **Every page reads an MO2 or Morrowind.ini install, not only an `openmw.cfg`.** The Setup
  page's first field is "The install": an `openmw.cfg`, an MO2 folder (MO2..., saved as
  `mo2:<folder>|<profile>`) or the game's `Data Files` / `Morrowind.ini` (Morrowind...). The
  Load order, Conflicts, Tools and Editor pages read it through `cf_setup`, which makes a
  `viewcore::layout` install (Robin's reader: the profile's Morrowind.ini, its mods by
  priority, the game's Data Files lowest, the archives) into the cfg's shape. Opening an
  install in the viewer sets it as the pages' setup.
- **Sort and Export for an MO2 or Morrowind.ini install: plain mlox, no MOMW list**
  (`ordercore::plain`). Sort runs the mlox rules over the whole load order: each plugin goes
  where the rules and its masters put it, one no rule names keeps its place; what moves and
  the rules refused for closing a cycle are listed. Export writes the order as the page has
  it: the profile's `loadorder.txt` and `plugins.txt` (MO2) and the `[Game Files]` of the
  Morrowind.ini (byte for byte otherwise, its line ends kept), and for the game's own install
  the plugins' dates, which the game loads by: a date moves only when it is not later than
  the one before it, masters and plugins apart. Every file is copied first
  (`name.bak-<stamp>`), the dates set are kept in `Morrowind.ini.dates-<stamp>.json`, and Dry
  run says what would be written. A plugin ticked off is switched off: out of `[Game Files]`,
  its `*` taken off in `plugins.txt` (or its line, where the file lists only the plugins on).
  Restore dates (a game install) puts back the dates the last Export set.
- **The command line reads an MO2 or Morrowind.ini install:** `--mo2 DIR [--profile NAME]`
  and `--data-files DIR` beside `--cfg`, and `--plain-mlox` for a cfg. These sort by the mlox
  rules alone, print what moves, write with `--write-cfg` (each file copied first), and run
  the scans and `--merge-lands` over the install. The setup reader every page and the
  command line use is `ordercore::install` now (it was the viewer's own).
- **An MO2 install that feeds OpenMW counts as OpenMW's.** MO2's "Export to OpenMW" plugin
  writes the profile into one `openmw.cfg`; Wraithguard finds that cfg (the plugin's own
  setting in `ModOrganizer.ini`, or its default when the plugin is installed), keeps the
  OpenMW parts on (Lua, Save Check, the `.omwscripts` twins, the OpenMW folder), takes the
  grass from the cfg, says when the cfg no longer has the profile's plugins, and Export (and
  the command line's `--write-cfg`) writes the order into MO2 and into that cfg, so OpenMW
  has it without exporting again (Static, 2026-11-10: "openmw can use mo2").
- **What is OpenMW's alone is hidden on an MO2 or Morrowind.ini install** that runs the game itself. The Setup and Load
  order pages hide the customizations TOML, plugin-order.yml, the list, grass, the data=
  lines and the OpenMW folder, and say why; the Tools page drops Save Check (OpenMW's saves);
  the Lua panel and the Preview's Lua say the game's engine runs no Lua; Lint leaves out the
  `.omwscripts` twin warnings; an `.omwaddon`, `.omwscripts` or `.omwgame` in `[Game Files]`
  is warned of (the game does not load it).
- **Plain mlox for an `openmw.cfg` too: the Load order page's "Plain mlox" box.** Sort runs
  the mlox rules over the cfg's whole `content=` list with no MOMW list, `plugin-order.yml`
  or customizations TOML; Export (with Write openmw.cfg ticked) puts the `content=` lines in
  that order where they were, a plugin ticked off written `#content=`, the cfg copied first.
  The cfg written is the one of those read that holds the `content=` lines; content in two
  chained cfgs is refused. Sort data paths puts the `data=` folders that hold plugins in the
  order their plugins load (a folder with none keeps its place; ticked off: `#data=`). With a
  customizations TOML named, Export writes the customizations that make MOMW's configurator
  build the same order: the TOML's own plugins placed again, and the fewest of the list's
  plugins moved (a `removeContent` and an insert each) or switched off.
- **A plugin edited in place.** Build patch can write the pool into one of the load order's
  own plugins, as the Construction Set saves its active file: choose the plugin as where
  the patch goes, and "Edit it in place" is offered (and chosen) beside Append and Replace.
  A record the pool changes takes its own record's place; a new one is added at the end, a
  response into its topic where its links place it (as merge_to_master does); a cell whose
  references the pool changes is the plugin's own record with those changes, its own
  references still numbered as its own. Every other record is copied as its bytes: the
  reader does not write a plugin back the same (thousands of records of the game's masters
  differ - padding, a script's terminator, empty subrecords; `tests/roundtrip.rs` lists
  them), so nothing the build did not decide is re-encoded. The header keeps its author,
  description and masters; a master the build needs besides goes after its own, so no
  reference is renumbered. The plugin as it was is kept beside it once
  (`name.preedit.bak`, listed by the Tools page's Backups), and the new file is written
  beside it and put in its place. One NPC's name changed in Morrowind.esm: 5.4 s, one
  record of 48,296 different (`editcore/src/inplace.rs`, `tests/inplace.rs`).
- **The plugin being edited is chosen before editing** (Build patch, "Edit a plugin"): the
  Editor opens on the load order with it last, as the Construction Set loads its active
  file, so a record is edited as that plugin has it whatever loads after it in the game;
  Build patch then writes into it in place. "(none: a new patch)" is the load order as it
  is. The choice is kept between runs; the pool is the same either way.
- **A record deleted in the plugin being edited** (the record dialog's Delete, as before):
  taken out of the file when no other plugin of the load order has it - a DELETED record of
  something only that file ever had deletes nothing - and written as its DELETED record
  when a master or another plugin has it, as the Construction Set does. A topic taken out
  takes its responses.
- **A landscape taken from another plugin is renumbered for the plugin written**, in a patch
  and in place alike (`build::renumber_land_textures`, as merge_to_master's
  `remap_textures`): its texture numbers were the source plugin's, and pointed at whatever
  the written plugin numbered so. A texture the written plugin has takes that number; one
  it has not comes along as a copy of the source's `LTEX`, numbered next.
- **The pool remembers the plugin it is for.** The journal names it (`active`): a pool made
  editing one plugin is not written into another (refused, with which), choosing another
  with changes in the pool asks first, and a pool left from an earlier run opens on its own
  plugin again. The Object Window marks with a dot the records the plugin being edited has
  itself. A record a plugin has twice is taken as the last (the one the game has; it was
  refused as two records) and, taken out, every copy goes. After an in-place write, "Read
  the load order again" reads the install anew, so the viewer draws the plugin as written.
- **The render window draws the plugin being edited last**, as the Editor reads it: a
  record a later plugin overrides shows as the edited plugin has it (`open_install`'s
  `last`; the connect log says so). Choosing a plugin under "Edit a plugin" offers to read
  the load order again so the drawing follows; "(none)" puts it back in its place.

- **Merge Lands on the command line**: `wraithguard --cfg openmw.cfg --merge-lands [FOLDER]`
  runs the Tools page's merge (`landcore::service`) over the cfg's load order and data
  folders, printing its progress as it goes. `Merged Lands.esp` and its marker go into
  FOLDER, or the data folder holding most of the load order (the Tools page's default, now
  `landcore::service::home_folder`, which both use). Each plugin's `.mergedlands.toml`
  applies; `--merge-model masters|loadorder` and `--merge-ignore` are the page's model and
  ignore list, `--dry-run` writes nothing. `--rules` is no longer required with it; given,
  the merge follows the sort. The 4.x command line never had one (asked on Discord,
  2026-11-09). `cli/tests/merge_lands.rs` holds the command line's file to the one
  `build_merged_lands` writes, byte for byte.
- **Search all reads the plugins' own bytes, and no longer takes the machine down.** The
  Editor's Search all (Ctrl+Shift+F) read every record of every type of every plugin into
  the session and kept them: on a 621-plugin order that is all the memory a PC has (Static,
  2026-11-09: frozen after three minutes, a hard reboot). Each plugin is now mapped and
  searched on its own, on a few threads; a record is parsed only when its bytes hold the
  text, and nothing is kept but the matches (`search::scan_plugin`). Morrowind, Tribunal and
  Bloodmoon together: "the" in 3.2 s (25,411 fields), "Caius" in 0.03 s, the process at
  240 MB throughout. The same hits in the same order as the old scan
  (`editcore/tests/search_index.rs`: the patch's edits, new records, an override and a
  deletion included), but for text that is only in a name the reader makes up (a flag, a
  book's type). The full-text index of a day ago (`use_text`) is gone, dropped where it is
  found; a cache at schema 5 keeps everything it has (the first build of this dropped every
  cache). The count's hover says the time and the plugins searched.
- **A box selection is named in one answer.** Selecting an interior's objects with a box
  asked the engine about each one in turn (`ori`: a look through the whole world for it and
  a read of its plugin files, for a help text the selection does not use), seconds for a few
  hundred. `editor_ref_names` names them all in one pass. The limit is 5,000 objects, where
  it was 500 (gonzo, 2026-11-09).
- **Undo no longer picks an object of its own.** After any change the viewer opened the
  object panel on the reference last sent to the pool once the scene was drawn again - after
  an undo, or a move of several, that was some other object than the selection, picked as
  if at random. It does so now only for the object being worked on (its dialog open, or it
  alone selected) (gonzo, 2026-11-09).
- **A Use Report or Search all no longer waits behind the use index being built.** Each
  cache's lookups have a connection of their own beside the writer's (SQLite's WAL lets them
  read while it writes): asking whether the index was ready waited for the writer's lock,
  which the background build holds for one plugin after another, so either could sit until
  the build was done (Static, 2026-11-09: neither gave results while the databases grew).
- The Conflicts page times judging every record and Judge all in Messages, to see whether
  they need a cache on a big load order.
- README's "Coming from 4.x?" says to `pip uninstall wraithguard-toolkit`: the old launcher
  left on PATH answers `wraithguard` in a terminal, and fails with "No module named
  'wraithguard_toolkit'".

### Changed

- **A group of objects dragged, or changed from the group menu, is one step.** Each object was
  sent by itself, the pending list read and the scene drawn again after each: a box of about
  600 objects dragged took some four minutes (gonzo, 2026-11-10). Now they go together
  (`editRefsSet`, 600 references in about 0.3 s), and Ctrl+Z takes the whole move back. A
  new reference moved over a cell's edge is told its new cell in the answer (`cells`).
- **The Editor reads and writes plugins in the install's code page.** OpenMW's `encoding=`
  (win1250, win1251, win1252), or the edition the game's own Morrowind.ini is in: a Russian
  or Polish plugin's names show as its game shows them, and a name typed in Cyrillic is
  written as the Russian game reads it. Through `Plugin::*_with_encoding` in our tes3 fork
  (Greatness7/tes3#6); every byte of a plugin still goes back as it was read.
- **Merge Lands' slope limiter goes over a cell again only when it changed.** A cell left
  as it was does what it did the pass before (nothing moved, the same steps refused), so its
  counts are taken again instead: the same terrain and report, pass for pass. Before, all 24
  passes went over every cell whenever one step could not be fixed (a vertex shared with
  terrain outside the merge), which on a real order is always.
- **Merge Lands with Verbose says how long each finish step took** (neighbours, seams, slopes,
  normals, borders, cleaning), the Tools page's Verbose box and the command line's `-v`.
- **What was left of the Python app's loopback links is gone:** `wg_post`, the mesh viewer's
  `wg_save_edited` and the loopback POST behind them. The Editor's links are the viewer's own
  (`editor_link`, named by `editor_open`); the page tests' stand-ins answer through it. The boot
  test now runs a Sort (MOMW's and plain mlox, with a dry-run Export), a conflict scan and a
  Lint on its fixture setup. `loadorder_drop_probe` moved to the Load order commands and
  `editor_preview_patch` to the Editor's.
- **Merge Lands' finish step is faster** (seams, slopes, normals, cleaning: 0.42 s to 0.30 s
  on `big_order`, 2 cores, the same `Merged Lands.esp` byte for byte). Normals are worked out
  only where the reference's are not kept; the reference's heights and normals are read in
  place rather than unpacked; seam repair looks each border's two cells up once; the cell
  digests the cleaning compares use a fast hash instead of SipHash.

- **Three rules settled as the Construction Set has them** (Static, 2026-11-09):
  - *A moved reference, then a later plugin's plain record for it in its home cell.* The later
    record is the reference: it stands at home and is taken out of the cell the move put it
    in. The Editor already answered so; the viewer's engine kept it in both cells (Gardenfell
    patch 0023, `leave()` before the insert; `move_cases.json` has one answer for both now).
    From the CS's rule that a later plugin's record replaces the reference, not from a run of
    the CS: `WG_Move_B.esp` and `WG_Move_C.esp` are there to see it.
  - *A record the load order deletes* stays in the Object Window, marked **D** and dimmed, and
    the search still finds it (`editColumns` answers `deleted`).
  - *Moving a response* mends the chain on both sides: the two it stood between are joined,
    and the two it now stands between point at it, each as a typed field in the patch (only
    where the link changes). Its own `prev_id`/`next_id` alone left two responses moved to
    the same place both claiming it. `dialogue_cases.json` and `link_cases.json` were recorded
    again from the Rust side (`WG_CASES_GOT`, `tools/take_cases_got.py`: the Python that
    recorded them is gone).
- **`commands.rs` split by page**: `src/cellviewer/commands/` has the Conflicts, Editor, Help,
  Merge Lands, Load order, sound and Tools commands (2,600 lines moved out, 4,200 left).
  `builder()` still names every command in one place; `check-commands` reads the page
  files too.
- **The headless test server answers every command** but the three that start a program or
  end this one (`wg-view-serve`: 51 arms added for the Load order, Conflicts, Tools and Help
  pages, Merge Lands, the sound and the charts).
- `wg_open_record` is removed: nothing called it since the Python app went.
- **One Cargo workspace.** The program and its thirteen crates are one workspace
  (`viewer-shell/Cargo.toml`): one `Cargo.lock` and one `target` folder where there were
  fourteen of each, so a dependency bump is one lock file and CI builds each crate once.
  A crate is still built and tested on its own (`--manifest-path` as before, or `-p`); only
  what it needs is compiled, so the command line and the crates' tests still need no
  webview. The tes3 `[patch]` is at the root alone (a workspace reads it nowhere else). The
  lock file is the program's own with the command line's and the tests' crates added: no
  version of anything the program ships moved, and the crates' tests now run on the
  versions it ships (they had drifted a patch release or two ahead, `toml` 0.8.23 against
  the program's 0.8.2 the furthest). What moves:
  - the command line is built to `viewer-shell/target/release/wraithguard`, beside the
    program, and takes the program's release profile (link-time optimised, stripped);
  - the headless test engine is built with `--profile serve` to
    `viewer-shell/target/serve/wg-view-serve` (release speed without the link-time work);
  - `ci.yml` lints the workspace in one Clippy run; `build-app.yml` and `audit.yml` follow
    the one lock file. The vendored `gardenfell` keeps its own workspace and lock file.
- **cargo-deny** (`viewer-shell/deny.toml`, `deny.yml`): every crate comes from crates.io or
  one of our three forks, named; the tree's licenses are the fourteen listed (a new one
  fails the run); advisories as cargo audit has them. It is the check that reads the git
  dependencies, which cargo audit and OSV-Scanner do not. Passes today (cargo-deny 0.20.2).
  merge_to_master, which names no license, is recorded as its author's public-domain grant.

### Fixed

- **Audit, 2026-11-09** (every crate's tests and Clippy, `cargo audit` on every lock file, the
  workflows, the page for `eval`, remote fetches and the script order):
  - One error could leave the Editor refusing everything until a restart: 51 of its locks
    (`editcore`'s session, builds, dialogue graph and scripts; `viewcore::luarun`) were taken
    with `lock().unwrap()`, which fails for good once a thread has panicked holding one, and
    the Editor's links catch such a panic and carry on. They take the lock as the rest of
    the code does now (`unwrap_or_else(|p| p.into_inner())`).
  - `check-commands`' own tests were never run (CI and `build_and_check_rust.ps1` only built
    the crate), and one had been failing unseen: 54 commands `wg-view-serve` does not
    dispatch. They are listed as such (`NOT_SERVED`), a new command not served fails, and CI
    and the script run the tests, so the check that every `#[tauri::command]` is registered
    guards again.
  - `loopback_post` refuses a URL whose path holds a space or a line end (it went into the
    request line as given).
  - `packaging/flatpak/` is removed: the AppImage replaced the Flatpak, and nothing named it.
  - The last `paste` is gone: `gardenfell-g7`'s and `luacore`'s lock files were a commit behind
    the tes3 fork (`1f1f5bd`), whose `nif` crate moved to `pastey` in `0bda25c`; both are on it
    now, as the other eight already were.
  - `.gitignore` names every cache database (`wraithguard_*.sqlite3` and their `-wal`/`-shm`)
    and the overlay index, not the record cache alone.

- **The dependency audit is clean** (RustSec, every `Cargo.lock`). The last two were Tauri 2's
  Linux stack, gtk-rs 0.18, which no Tauri 2 release moves off: `glib` 0.18.5's unsound
  `VariantStrIter` (`RUSTSEC-2024-0429`; a test program built in release segfaults on it) and
  `proc-macro-error` 1.0.4, unmaintained (`RUSTSEC-2024-0370`), which `glib-macros` uses.
  `viewer-shell` patches both (`[patch.crates-io]`) from staticnation/gtk-0.18-patches: glib
  0.18.5 with the fix backported from 0.20, and proc-macro-error 1.0.4's API re-exported from
  proc-macro-error3. Same names and versions, so gtk and webkit2gtk take them unchanged; only
  Linux builds them. `syn` 1 left the lock file with the old proc-macro-error.
- **`paste` is gone** (unmaintained, `RUSTSEC-2024-0436`). It came in through
  `lending-iterator`, which merge_to_master used for one pass over neighbouring dialogue
  responses; our fork does that with `split_at_mut` now (staticnation/merge_to_master
  `aa147b3`), and the six lock files that hold the crate moved to it: twelve crates left
  with it (`lending-iterator`, `nougat`, `macro_rules_attribute`, `paste`, `polonius-the-crab`
  and their macros), and an old `syn` 1.
- **SQLite 3.54** (`rusqlite` 0.32 to 0.41, `libsqlite3-sys` 0.30.1 to 0.39.1): the weekly
  dependency audit failed on `RUSTSEC-2026-0459` (CVE-2026-119375; SQLite before 3.54 can
  return uninitialized memory when a database is opened beside a `-wal` file of a different
  page size). The program bundles SQLite for the Editor's record cache and OpenMW's
  `navmesh.db`. `editcore` and `viewcore` take the new `rusqlite`, and every `Cargo.lock`
  holding it moved with them; no code changed. `rusqlite` 0.41 needs Rust 1.89, which the
  crates already require.
- **CodeQL's findings, gone through** (17 open, 2026-11-09). The page tests' 10 are fixed in
  the code: their stand-in engine (`ui/tests/boot.js`) keeps what requests name (field paths,
  ids, new references' uids) in `Map`s, not plain objects a `__proto__` key could reach (9 ×
  `js/remote-property-injection`), and the harness strips its `<script>` wrapper in any case
  (`js/bad-tag-filter`). The tests are left out of the scan too (`.github/codeql/codeql-config.yml`):
  not shipped, and only the test run on 127.0.0.1 talks to that engine.
  `rust/cleartext-logging` on a save test printing the player character's sex is a false
  positive (the rule goes by field names: a Morrowind character, not a person), dismissed with
  the print kept. The 6 `js/xss-through-dom` are fixed at their one source: the page took the
  default wording of its markup (`data-tx`, `data-txt`, `data-txp`) by reading itself back
  (`Text.start`, `Text.builtin`) and put it into the page again as HTML. It comes from a table
  now, `ui/src/04_tx_markup.js` (157 keys), generated from the markup by
  `ui/tests/gen_tx_markup.js` and checked by the page tests (`editor/tx_markup.test.js`) to be
  current, and checked in Chromium to match the markup key for key.
- **A Content Security Policy** (`tauri.conf.json`; it was `null`). Scripts only from the
  program itself (Tauri hashes the page's inline scripts at build time), images, fonts and
  sound also from `data:` and `blob:`, the engine's IPC, and no objects, frames, forms or
  `<base>`. Inline styles stay allowed (`style-src 'unsafe-inline'`, kept out of Tauri's
  hashing): the page and Mermaid's charts set style attributes. The assembled page booted in
  Chromium under the policy with no violation: every top-level page, a Mermaid chart, a
  `data:` and a `blob:` image and the bundled `water_NRM.dds`.
- **physcore in the checks**: its tests and clippy run in CI (`ci.yml`) and in
  `tools/build_and_check_rust.ps1` (`-Only physics`).
- **One cell index, not two** (`Session::cell_holders`). Which plugins have a cell was kept twice:
  in memory per run (`cell_keys`, read from every plugin's framing at each launch) and in the key
  index on disk (`ids_of`, `id_holders`, which already keys a cell from its framing and keeps it
  between runs). `cell_holders` now asks the key index (`id_holders("CELL", ...)`), the in-memory
  one is gone, and the Editor's start-up read of the cells' names is `warm_ids(&["CELL"])`, which
  does nothing when the index on disk has every plugin as it is: the cell index costs a launch
  after the first only its stamps. The use index's start waits on `ids_ready("CELL")`. A name that
  is not ASCII, and the tests' sessions (their records are not the files'), still take the cells'
  own records as before. `probe_cell_index` (`tests/probe_find.rs`) checks the holders against the
  parsed cells on the real load order.
- **The Editor's stalls, measured** (Messages, 2026-11-07, a warm second launch of Static's
  619-plugin order). Where the session began with `editPlace` 100 s, `editUses` 101 s,
  `editTopics` 52 s, `editVerify` 357.8 s and `editRevision` waiting 94 s behind them: Verify
  takes 2.7 s (reading the load order 1.1 s, checking 1.6 s, dialogue 0.0 s when the patch has
  none to check), the first open of a type 4.0 s cold and the next almost instant, and no
  other link is slow enough to be said (1.5 s). Probes on the same order (`tests/probe_find.rs`)
  agree with the parsed records for the cell holders, the use index, a topic's records and a
  placed cell's spelling. The changes are the entries below.
- **The disk cache's reads no longer take turns, the dialogue is kept, and the Use Report scan
  leaves cores free** (Messages, 2026-11-06, a warm second launch: `editColumns` 16 s, `editUses`
  36 s, `editPlace` 10.9 s). A cached body was unpacked (zstd) while the cache's one connection
  was locked, so threads reading many plugins at once took turns at it; it is now fetched under
  the lock and unpacked after (`Cache::get`). A plugin's topics and responses are kept between
  runs as its records are (`Session::dialogue`, under `~DIALOGUE`, tested to be read once until
  the plugin changes). The Use Report's scan uses at most eight threads and leaves two cores
  free, as the warm-ups do (`uses::report`). Verify's header no longer says "0 records checked:
  nothing found" of a patch that has only placed copies and new records, which are not checked.
- **The Use Report of an id with a non-word character uses the index** (`Links::editUses`,
  `uses::with_mentions`). `^_l_imp_corner_01`, an id with a space or a dash: `indexable` is false
  for them, so every such report scanned all 619 plugin files - 25-34 s on every launch, however
  complete the index (Messages, 2026-11-06; the index file, 290 MB, had not been written since
  its last build). The index has every string that equals the id; the scripts and responses are
  now searched for the rest, as the Python Editor did, once the index has every plugin: their
  records come from the disk cache, and only those that mention the id are copied. Tested to
  give the report the whole sources give (`tests/mentions.rs`). Until the index is complete the
  files are scanned as before.
- **The use index is brought up to date in the background after the world loads**
  (`Links::start_indexing`). A plugin new or changed since the last run was indexed only when
  the first Use Report scanned for it. One thread now indexes what is missing, after the cell
  index is read (it waits for it, so the Editor's first minute is not shared); with every plugin
  indexed already, which the index kept between runs is, it only looks and ends. A report asked
  before it finishes is answered by the scan, as before.
- **Placing no longer parses every cell of a plugin to learn one cell's name**
  (Messages, 2026-11-07: `editPlace` 5.8 s, with `editRevision` 4.5 s behind it). Placing read
  the CELL records of the last plugin that has the cell (every cell, references and all) and
  took one thing from the record: the cell's key as that plugin spells it, an interior's name
  with its case, an exterior's `(x, y)`. That is in the file framing (`session::cell_name_of`,
  `Session::cell_spelled`: the plugin's cell headers and their `NAME` and `DATA`), so placing
  reads nothing of a cell; where the framing cannot say (a name that is not ASCII), it reads
  the cell as before. `Links::warm_cells` no longer parses the plugin's cells before the lock
  either. Tested against the parsed record; `probe_place_cell` (`tests/probe_find.rs`) checks it
  on the real load order.
- **Merge Lands reads each plugin once** (`landcore::read::read_terrain_records`, used by
  `service::records_of`). It read every plugin of the order twice - the whole file into memory,
  scanned byte by byte for `LAND` and `LTEX` (`has_landscape`), then the whole file again for the
  records - on every run. The framing walk already skips a record by its size and finds nothing
  in a plugin with no terrain, so the scan was only a second pass; one read gives the same
  records, none and no failure for a file that is not a TES3 plugin, the same words for one that
  cannot be read (tested against the scan-then-read on terrain, none, tag letters inside text,
  a deleted land, a truncated record, a non-TES3 file, an empty and a missing one; the
  Python-parity merge cases pass). A synthetic order gave 2.6x on the read; how much of a real
  Merge Lands that is has not been measured: `tests/probe_land_read.rs` times it over real
  plugins and checks the two agree.
- **Merge Lands reads the masters together and the mods biggest first, and its log keeps its
  timings** (`landcore::service::read_all`, `land_merge`'s `log`, `61_wg_tools.js`). The first
  measured run (a 619-plugin order, 14.5 s): the 23 masters, the biggest plugins of the order,
  were read one at a time (4.7 s, the reference landmass built with them); the 596 mods in
  batches of thirty-two, each waiting for its slowest, the last batch alone 1.8 s of the 2.5 s;
  the merge itself 6.9 s (seam repair, the slope limiter and the cleaning 4.7 s of it), the
  write 0.2 s. All are now read on up to eight threads (two cores left), the biggest first and
  each thread taking the next as it finishes; the answers come back in load order, so what is
  merged is the same, and the first failure in load order is still the one said (the parity
  cases, which compare the written plugin and the report with the Python's, pass). The page also
  replaced the log it showed while the merge ran - every line, with the time it took - with the
  report alone when it finished, without the timings or the progress lines; it now keeps the
  whole log and adds the closing lines to it.
- **Verify reads the dialogue it needs, not all of it** (Messages, 2026-11-07: the dialogue was
  31.8 s of a 33.8 s "reading the load order"). Verify read every plugin's whole dialogue (every
  topic, every response with its text and script) before it began, whatever the patch held, to
  learn which topic a changed response is in and to read that topic. Now it reads none when the
  patch has no response or topic to check; when it has, it lays out where each plugin's
  topics and responses lie (the file's framing, `Session::dialogue_index_of`), names a changed
  response's topic from that alone (`Session::info_owners`), and parses only the records of the
  topic it checks (`Session::dialogue_for`, used by `Editor::topic` and `latest_responses`, so the
  topic view reads one topic too, not every plugin's dialogue). A name that is not ASCII, or a
  dialogue the tests read through their own reader, takes the old way. Tested against the whole
  dialogue; `probe_dialogue` (`tests/probe_find.rs`) checks it against the real load order.
- **A Use Report no longer reads every object type whole, and the key index no longer stamps
  every plugin for each question** (`Links::uses_link`, `Session::stamps`, `Cache::*_stamped`).
  After its hits, each Use Report read every record of 25 object types from every plugin (to
  name the other types the id is also defined as, which has asked the key index since the
  Verify change): the first report of each launch took 22-60 s however the index stood
  (Messages, 2026-11-07). It now asks for the ids only. And each question to the key index
  (`stale_of`, `holders`, `all_keys`) asked every plugin's size and date, about 1,200 `stat`s,
  for each of thirty types in a Verify and twenty-five in a report: the 3-9 s Verify spent
  "reading the load order" warm and the 3.6-3.9 s of every later report. The plugins' stamps are
  now asked once and shared for a second and a half.
- Verify's "reading the load order" line says where the time went: waited for another Verify,
  the ids, the game settings, the dialogue (`took.parts`).
- **The Editor's record cache holds 4 GiB, not 1** (`cache::RECORD_CACHE_BYTES`). Over its size a
  cache dropped the largest type whole, silently (the warning went to a console a window program
  has not got): the dialogue, the biggest, was dropped when a placed cell's records pushed it
  over, and the next Verify read it again (Messages, 2026-11-07: dialogue 31.8 s of a 33.8 s
  reading). Verify's line now ends with the cache's size and how often it dropped something.
- **Verify no longer fills the machine's memory, and the Editor keeps what it reads between
  runs again** (`editcore::session`, `editcore::verify`, `editcore::links`). Since 5.0.0 the
  Rust Editor had no disk cache: `cache.rs` was ported and the session never used it (the
  Python Editor's `disk_cache` went with `recordcache.py`), so every launch read the plugins
  again, and Verify listed the ids of each type by parsing every record of every plugin - every
  reference of every cell, every vertex of every land - for 25 types over 619 plugins
  (Messages, 2026-11-06: over 2.5 minutes, the PC nearly frozen, every other link slow behind it).
  - **Ids come from the files' framing**, as the cell names already did (`Session::ids_of`): the
    `NAME` of an object, a script's `SCHD`, a cell's name or grid, a land's `INTV`, with no record
    parsed. A name that is not plain ASCII leaves that plugin to the parse, so the answer is the
    same (tested tag by tag against the parsed records' keys).
  - **The key index on disk is used** (`Session::plugin_ids`, `id_holders`): once every plugin is
    indexed as it is, "which ids / which plugins have this?" is one query, as in 4.4. Verify's
    "other types" and a cell's land look-up ask it too; a land is parsed one square from the one
    plugin, not every land of every plugin (it was the largest read of all).
  - **Records are kept between runs** (`Links::with_record_cache`,
    `wraithguard_record_cache.sqlite3` beside the journal): a plugin's records of a type are read
    once and come from the cache until the plugin's size or date changes. A cache that cannot be
    opened is skipped, never an error.
  - Also: a plugin is mapped, not copied, for each type read; a warm-up uses at most eight
    threads and leaves two cores free; a second Verify (a double click, Check again) waits for the
    first's reads instead of starting its own.
- **Verify says where its time goes, and the Use Report how far its index is** (Messages,
  2026-11-06: `editVerify` took 357.8 s, `editUses` 8 to 27 s on every report). Verify's answer
  carries `took` when it took 1.5 s or more (`read_ms` reading the load order before the lock,
  `lock_ms` waiting for the Editor, `check_ms` checking), and the Editor writes it to Messages; a Use Report that had to
  scan carries `index` (`indexed` of `total` plugins), and its panel says so. A plugin that does
  not parse is now indexed as having no uses (the scan skips it), and the index reads plugins
  mapped, so the index can be complete.
- **The Use Report held the whole Editor while it scanned** (2026-11-04: a record opened next
  to it sat on "Reading ..." for as long as the report took). `editUses` scans every plugin
  file, 14 s or so over 596 plugins, with the Editor locked, and every other link waited. The
  Editor is now locked to find the record and again to answer, not across the scan
  (`Links::uses_link`; the report is `uses::report` over `Session::plugin_paths`, and
  `Editor::uses_from` builds the answer). Sessions that read through `read_all` (the tests)
  take the old path. The scan is as long as before: the use index in the record cache
  (`uses::from_index`) is not wired to the report yet.
- **Answering a Use Report held the Editor for ~100 s, and the dialogue, land and place links
  for as long as their reads** (Messages, 2026-11-05: `editUses` 101 s with `editRevision` 94 s
  and `editNewRemove` 91 s behind it; `editTopics` 52 s, `editDialogueFlags` 66 s,
  `editDialoguePlay` 71 s, `editLandPending` 40 s, `editPlace` 12.7 s). The answer names the
  other object types the id is also defined as (`Editor::other_types`), which reads about 25
  types from every plugin, one plugin after another, under the lock - after the scan itself
  had been moved out of it. Now `other_types` reads them on threads, and the link does so
  before it locks (`Links::uses_link`). The same is done, before the lock, for the links that
  read dialogue (`Session::warm_dialogue`: `editTopics`, `editTopic`, `editDialogueFlags`,
  `editDialoguePlay`, ... - `Links::warm_for`), for `editVerify` (every type's ids and every
  plugin's LAND and responses, which it looks ids up in), for `editLandPending` when the patch has
  landscape changes (every plugin's LAND), and for `editPlace` the last plugin that has the
  cell. Each read is on threads, biggest plugin first, and the slow part no longer holds the
  other links up.
- **Which plugins have a cell is read from the plugins' own cell names** (`Session::cell_holders`,
  `session::cell_keys_of`). Placing, `find` of a cell and `cell_plugins` read the CELL records
  of every plugin (a cell's references are most of a plugin: 6 to 14 s over 596) to learn which
  have the cell. A cell's key is in the file's framing - an interior's name, an exterior's grid,
  the first bit of its flags - so each plugin is walked by its record and subrecord headers,
  the cell keys kept per plugin, and only the plugins that have the cell are read. A name that
  is not ASCII, or a session with no plugin file to read, takes the old way. The keys are read
  in the background when the Editor is opened (`Links::open`).
- **The Use Report is a query once the plugins are indexed** (`Links::with_use_index`,
  `uses::index_plugin`, `uses::index_missing`; the viewer's `editor_open` puts the database
  beside the journal, `wraithguard_use_index.sqlite3`). `uses::from_index` was written and not
  called. The first report scans the plugin files as before and starts indexing the plugins
  the index lacks, on two threads in the background; once every plugin is in it, a report is
  one query. An id with a space or a dash (not a run of word characters) is scanned, as the
  index does not search script source here.
- **Not done: the JSON round trip in `read_tag`** (the records of a tag are written as JSON text
  and read back). Building the values directly (`serde_json::to_value`) would not give the
  same values: a record's `f32` fields would come out widened to `f64` (0.1 as
  0.10000000149011612), where the text round trip gives 0.1.
- **Placing held the whole Editor while it read the cells** (Messages, 2026-11-05: the first
  `editPlace` took 100.1 s, and the `editRecord`, `editUses`, `editRevision` and `editColumns`
  asked meanwhile took 80 s and more, each saying `editPlace` was out when it began; the
  later places took about a second, the cells being read by then). Placing looks for the
  plugins holding the cell, which reads every plugin's CELL records; that read now happens
  on several threads before the Editor is locked (`Links::warm_cells`, for `editPlace`,
  `editPlaceMany`, `editNewCell` and `editDuplicateCell`; a request that names its plugins
  reads only those).
- **The other first reads of a type went one plugin at a time too** (`probe_find`: 14 s for
  the CELLs of 596 plugins). A record looked up over every plugin (`find_in`), a search over a
  type (`winners`) and the plugins holding a cell (`cell_plugins`) now read what they need on
  threads first (`Session::warm`), as the columns do; they still hold the Editor while they
  read, for a shorter time.

## 5.0.3

### Added

- **Static analysis in CI** (`.github/workflows/sast.yml`, `.github/codeql/codeql-config.yml`).
  CodeQL reads the page's JavaScript and the Rust crates on every push and pull request and
  weekly, with the security-extended queries, and reports to the Security tab. The vendored
  Mermaid bundle, the test fixtures and the locale files are left out.
- **Messages names a slow Editor link** (`50_wg_editor_record.js`, `ask`). The Editor answers
  one link at a time, so one slow answer holds the rest; any link that takes 1.5 s or more is
  now said with its name and the links still out when it began ("Editor link editColumns took
  14.2 s (out when it began: ...)"), which tells which one is holding which.
- **A timing probe for the record window's first read** (`editcore/tests/probe_find.rs`, an
  ignored test). Over the data folders of an `openmw.cfg` (`WG_CFG`; or a short list in `WG_DATA`), it times the first `Session::find` of a
  record (`WG_TAG`, `WG_ID`), the same lookup again, a missing id of the same type, and a cell (`WG_CELL`), so the
  cost of reading every plugin can be told from the cost of each lookup:
  `cargo test --release --test probe_find -- --ignored --nocapture`, from `viewer-shell\editcore`.
  `probe_lock` (same folder and variables, plus `WG_PLUGIN`) reproduces the stall: a type's
  `editColumns` and a record's `editRecord` asked together, and how long the record waits.

### Fixed

- **Opening a record no longer waits for the tab's columns** (`editcore`: `session.rs`,
  `search.rs`, `links.rs`; `50_wg_editor_record.js`). `editColumns` read every plugin's
  records of a type one after another, copied every plugin's whole record map, and held the
  Editor's one lock throughout, so an `editRecord` (the Open click) queued behind it and the
  popup said "Reading..." for as long as it took (probe, 596 plugins: 2.51 s waited for a
  2.56 s column read). Now the plugins are read on several threads, before the Editor is
  locked, each plugin and type once however many ask; the table is built from the cached
  maps without copying them; a plugin rewritten while being read is not kept as it was. The
  popup says what it waits for.
- **"ResizeObserver loop completed with undelivered notifications" in Messages**
  (2026-11-04: two of them, a couple of seconds apart, on loading a cell). `placePills`
  (`11_events.js`), which places the row of pills over the viewport, resizes the row it is
  observing (its max-width), and ran inside the observer's own delivery, so the browser could
  not deliver the notification that resize raised in the same frame. The observer now asks
  for a run on the next animation frame (several asks make one), and `placePills` writes the
  row's max-width and left only when they change. The browser's notice itself is a layout
  warning, not a failure, so it is no longer logged as an error (`03_core.js`).
- **A record's window said nothing while it read every plugin** (2026-11-04: "Reading
  AB_Misc_CeramicTeapot01 from every plugin that defines it..." on a 619-plugin order, with
  no sign of whether it was working). The first lookup of a record type reads that type from
  every plugin one after another, with the Editor locked, which is long on a big order; later
  lookups of the type come from what was read. The window now counts the seconds from the
  second one and, after six, says why it is slow, and an open that takes 3 s or more is
  written to Messages with how long it took (`50_wg_editor_record.js`). The read itself is
  not faster yet.

## 5.0.2

### Fixed

- **The Editor stalled with a cell change in the pool** (Static, 2026-11-04: a record's
  window stuck at "Reading ... from every plugin that defines it", and dragging or Place
  putting nothing down). Marking Build patch's rows "no plugin has it now" looked each record
  up in every plugin, and the pool's list is asked for again and again; for a cell that read
  every plugin's cells, all 619 of them, and the Editor answered nothing else meanwhile. The
  list now marks a row only from what has been read already, and reads nothing itself.

## 5.0.1

### Added

- **A land texture's picture on hover** (the Land view's texture list). Hovering a name shows
  a card beside the list: the texture tiled two by two, so its seams show as they will on the
  ground, with its file and size. It is the swatch the engine already makes for each texture,
  so a hover reads the file at most once.
- **Flatten to the sea floor** (the Land view's *Level to*: Sea floor (-2048)). The height
  of a square with no land, so the edge of raised ground can be brought down to meet an empty
  neighbour without a wall. (*The sea (0)* is the water's surface.)
- **A Linux AppImage, in place of the Flatpak** (`build-app.yml`, Tauri's bundler): one file
  for any distribution and the Steam Deck, WebKitGTK and GStreamer inside. Run as an
  AppImage, the program keeps its settings beside the `.AppImage` file, starts itself again
  through it (Restart, a new Cell Preview), and its Help reads the documents it carries.
- **The Physics drop keeps hollows, falls onto unsaved land and drops meshes with no
  collision** (`physcore`, `76_wg_physics.js`). A bowl, a cart or a tray is split into convex
  parts (V-HACD) so things land inside it (Hollow shapes, on by default); the ground is the
  render window's, Land view strokes not yet kept included; a mesh with no collision falls
  as what is drawn.
- **OpenMW Lua: more of the game** (`luarun.lua`, `74_wg_lua.js`, `75_wg_luaui.js`).
  `nearby.castRay` hits only the collision types asked for (World, Door, Actor, HeightMap,
  Water - the sea's surface outside; OpenMW's Default when none); `onNewExterior` for each
  exterior square entered the first time; keys over the Preview reach player scripts'
  `onKeyPress` and `onKeyRelease` and `input.isKeyPressed` (OpenMW's `input.KEY` numbers);
  `ui.create`'s mouseMove, focusGain, focusLoss and keyPress events, an Image's color tinting
  its texture, and OpenMW's own font (its resources' MysticCards). More of OpenMW's built-ins
  run: `I.Combat`, `I.UI`, `I.SkillProgression`, `I.AnimationController`, crimes and use
  handlers, the player's settings. A mod's other modules are read with it, for a `require`
  built at run time. An enum the preview does not list answers its names, and a package it
  does not run answers every call.
- **The OpenMW folder for the Scripts panel's Lua** (the OpenMW folder... button), for an
  install the cfg does not name: its LuaJIT runs the scripts and its built-ins run with them.
- **A save's game in the Scripts panel** (From a save...): its globals, its journal (OpenMW
  Lua's `types.Player.quests` reads it) and what the player carries.
- **The Dialogue window's In game tab, from a save: every faction and the inventory.** Each
  faction condition asks the player's rank in its own faction; the Item conditions see what
  the save's player carries. **Local and NotLocal** are checked against the speaker's script
  (its declared locals, at the values the scene's running script has).
- **MWScript in the Preview: ForceGreeting, spells, animations, a fairer fight.**
  ForceGreeting opens the Dialogue window's In game tab on the speaker's greeting;
  AddSpell, RemoveSpell, GetSpell, Cast, ExplodeSpell and GetSpellEffects are kept per
  actor; PlayGroup and LoopGroup are listed with the actors; a blow's chance and damage come
  from the record's attack skill, agility and strength (a creature's own attacks).
- **Physics drop in the Editor** (`76_wg_physics.js`, the engine's `phys_drop`,
  `viewer-shell/physcore` on Rapier). A Physics button beside Drop on the toolbar (also in
  the right-click menus) opens a small panel: gravity, friction, bounce, a time limit and
  Drop only (fall without tipping over). Run lets the selected object, or every object
  Ctrl+clicked, fall, tumble and come to rest on the other objects' collision near them and,
  outside, the land (OpenMW's -2048 where a square has none). The fall plays in the render
  window as gold ghosts; Keep writes where they came to rest as one move (one Ctrl+Z), Drop
  throws it away. Each body is the convex hull of its collision shape at its scale; a flat
  one (a page, a rug, a veil) is thickened a little so it has a weight. An object with no
  collision shape stays where it is and is named in the panel.
- **The Dialogue window's In game tab checks the game you give it** (`52_wg_dialogue_views.js`,
  `editcore::dialogue_graph::PlayState`).
  - **The cell:** pick one from the load order's cells, take the Preview's, or use where the
    speaker is placed (the first cell the load order puts them in). NotCell is checked
    against it.
  - **The player:** sex, race, faction and rank, and level.
  - **The speaker's rank:** their record's, or one you set.
  - **Globals, quest indexes and the player's items:** from the Scripts panel's game state,
    shared. With New game, a quest, item or death that isn't set is at 0, as when a game
    starts.
  - **From a save:** loads the player, every global and each quest's index from an OpenMW
    save (`toolscore::save::game_state`).
  - What is still unknown is said beside the line and assumed, as before.
- **The Dialogue window's Map zooms and pans:** the wheel zooms about the pointer, a drag
  moves it, and there are − / + / Fit buttons. The area is larger and can be made taller
  from its corner, and labels are written in full once zoomed in. Each ring is as wide as
  its topics need, so a busy topic's map no longer piles labels on each other.
- **OpenMW Lua runs in the scene too** (the same ▶ Scripts panel; `viewcore::luarun`,
  `74_wg_lua.js`), on the install's own LuaJIT, loaded at run time from where each
  platform's OpenMW keeps it (`lua51.dll`, `lib/libluajit-5.1.so.2`,
  `Frameworks/libluajit-5.1.*.dylib`). Where there is none it runs on the Lua 5.4 the
  viewer already has. OpenMW's own built-ins run first, from the install's `resources`
  folder: `I.AI` (`ai.lua`), activation, the music playlists, weather and the world's
  events. Then the load order's registered scripts run, each on what it is registered for:
  GLOBAL once, PLAYER on the camera, NPC, LIGHT, DOOR and the rest on every loaded object of
  that type.
  - Scripts get `onInit`, `onActive`, `onInactive`, `onUpdate`, `onFrame` and `onActivated`
    (Ctrl+click), events, interfaces, timers and storage.
  - `openmw.world`, `self`, `nearby`, `types`, `core` (sound, weather), `ambient`, `ui`,
    `util`, `async`, `vfs` and `openmw_aux` are there, with OpenMW's rules of where:
    `openmw.world` only in global scripts, another object changed only from a global one.
  - What the scripts do shows through the same scene layer as MWScript's: objects enabled,
    disabled, teleported, scaled, created and removed; sounds and music; the weather and
    the hour; MWScript globals and locals (`world.mwscript`); actors' health, inventories
    and AI packages; messages.
  - The panel says which Lua is running, and the log shows each script's prints and errors.
  - `nearby.castRay` casts against the scene's collision: each drawn object's collision
    shape (its hull, or its visible mesh where it has none) placed as the renderer places
    it, and outside the land (flat at -2048 where a square has none). It answers the point,
    the normal and the object hit, and takes `ignore`.
  - Windows made with `ui.create` are drawn over the Preview (`75_wg_luaui.js`), OpenMW's
    own `I.MWUI` templates among them (the built-in `mwui` runs). Templates are resolved as
    OpenMW resolves them. Placing, sizing and anchoring follow OpenMW's props, and so do
    Flex rows and columns, text, flat-color and texture images, and a Container sized to
    what it holds. Clicks and typed text go back to the element's own callbacks.
- **The scene's scripts, run** (the Preview's ▶ Scripts, `73_wg_scripts.js`). The loaded
  objects' MWScript (and the start scripts, and the scripts they start) runs every frame as the
  game runs it, each object with its own locals, and what it does shows in the scene: lamps
  and statics enabled and disabled (by the hour, by a global), objects moved, turned, scaled
  and placed (`SetPos`, `SetAngle`, `Move`, `Rotate`, `MoveWorld`, `RotateWorld`, `Position`,
  `PlaceAtMe`, `SetScale`), music streamed and sounds played (`StreamMusic`, `PlaySound`,
  `PlaySound3D`, `PlayLoopSound3D`, `Say`, `StopSound`), the weather changed, the view faded,
  the clock set. Actors carry what the load order gives them (AddItem, RemoveItem, Drop,
  GetItemCount), have health, magicka and fatigue (Set/Mod/ModCurrent*, OnDeath,
  Resurrect), walk their AI packages through the scene (AiWander, AiTravel, AiFollow,
  AiEscort, AiActivate) and fight (StartCombat: they close in and strike until one falls and
  lies down). GetSoundPlaying, SayDone, GetLOS and GetDetected answer from the scene; a
  MessageBox's buttons are put to you and the choice is GetButtonPressed; PlaceAtMe in a room
  stays in that room. A state panel sets what the scripts read: the hour (the Preview's clock), the
  day, month and year, every global, journal indexes; Pause, Step and Reset; Ctrl+click
  activates an object. A log says what each script did, and names once each function the
  preview does not run. Nothing is written: Reset or closing the panel puts the scene back.
  The engine reads every scriptable record's script, the scripts' text, the start scripts and
  the globals (`scene_scripts`, `script_texts`).
- **Landscape brushes with a modern brush engine** (the Land view, `72_wg_landbrush.js`),
  with GIMP's brush options and paint dynamics as the model. Nine height tools: Raise,
  Lower, Smooth (average, gaussian or a wide blur), Sharpen, Flatten (to where the stroke
  began, the brush's average, a fixed or picked height, or the sea; up and down, only up or
  only down), Ramp, Noise (fractal: scale, octaves, roughness, seed), Terrace (step and
  riser) and Erode (thermal, by talus angle). The brush has a falloff curve (smooth,
  linear, sphere, sharp, gaussian, flat; drawn under the slider), a shape (circle, square,
  diamond) with aspect ratio and angle, drawn as that outline on the ground, and spacing. The stroke has its own intensity for a
  click and for a drag, a hold rate that builds while the button is held still (with a
  delay), attack, decay (half-life), a fade over distance (none, loop, sawtooth, triangle),
  velocity and random dynamics, jitter, smooth stroke (a stabilizer), and a per-stroke cap
  (incremental at 0). Seven ready-made brushes (Gentle sculpt, Airbrush, Stamp, Clean line,
  Tapering stroke, Rough...). Shift smooths, Alt inverts, [ ] the size, { } the strength.
- **Map overlays in the Land view**, as the old 3D terrain view drew them: a hillshade from
  the ground's own slope (over the textures, or a grey relief), lit from an azimuth and
  altitude by one, three or six weighted lights; a height tint in the green-tan-white
  (hypsometric), rainbow or grey palette at an opacity; and contours at an interval or a
  round one picked for about a dozen lines, every fifth heavier and dropped where they
  would crowd. **Relief map** turns the old view's look on in one click. Drawn in the
  ground shader (06_gl.js), never in the water's reflection, and off outside the Land view.
- **The first-person body** (the viewport's **🧍 Body** while walking). It moves at OpenMW's
  pace from its stats: Speed, Athletics, Acrobatics, encumbrance and fatigue, and the
  Levitate, Jump and Swift Swim magnitudes, each a slider (the stats whole numbers, 0 to 255) or typed,
  set from a preset or from an OpenMW save's player (**From a save...**). The walk, run,
  sneak (Ctrl), sideways step, swim, levitation and jump are OpenMW's formulas over the load
  order's game settings (`game_settings` now carries them). In water deeper than
  fSwimHeightScale of the body it swims where it looks, the head held at the surface; **L**
  levitates (E up, Q down). It collides with the objects' collision shapes (a
  RootCollisionNode, else the drawn mesh, nothing for a mesh without collision) instead of
  every drawn triangle, and actors stand in its way. With Preview's Sounds on it hears its
  steps by the boots' weight, wading, swim strokes and its landings, at a footsteps volume.
  New command `walk_player_from_save` (`toolscore::save::player_stats`: the run of stats in the
  save's `PLAY` record, checked on a format 39 save; `WG_PLAYER_SAVE=<save> cargo test -p
  toolscore a_real_save -- --ignored --nocapture` prints what it reads).
- **Degenerate and duplicate triangles in the mesh viewer**, under Draw order, per shape: a
  triangle with a corner used twice or its corners in a line (it draws nothing), and one
  with the same corners in the same winding as another (drawn twice). A back face, the
  same corners wound the other way, is a two-sided part and is not counted
  (`conflictcore::nif_order::triangle_faults`; the report's `degenerate`, `duplicate`).
- **Matching IDs in Verify and the Use Report.** An object the patch changes or makes whose
  id is also another object type (a Static and an NPC both called `fargoth`, say) is a
  warning in Verify, naming the other type and the last plugin that defines it; the Use
  Report says it above the uses. Morrowind.exe will not load the two; OpenMW keeps both and
  places only one. `editUses` answers `twins` when there are any.
- **Cancel for Merge Lands** (Tools page): beside Build while it runs. The merge stops at
  its next step (each master, each batch of mods read, before and after the merge and the
  seam repair, before the write) and writes nothing; the log says so. `landcore::service`
  takes the switch as `MergeOptions::cancel`; new command `land_merge_cancel`.
- **Script loops** (Preview, under Sounds): the switch for the loops objects' scripts
  start. The viewer plays them whatever the script waits for (a quest stage, the hour, a
  lever), so a loop that starts late in the game is heard from the first; off, only the
  lights' loops play. On by default, kept with the other settings.
- **A preview in the Land view.** **Preview first** (under In the patch, kept between
  runs) holds strokes back from the patch: they are drawn, and **Keep** (Enter) writes them
  while **Drop** (Esc, or Ctrl+Z) puts the ground back as it was, land made on an empty
  square included. Leaving the Land view keeps what waits; strokes waiting on a cell follow
  it when the scene is built again (a cell arrow, **Go**), so Keep writes them and not the
  load order's ground.
- **Sound checks in Verify.** A sound record's file, and now a dialogue response's, is
  looked for as the game looks (a `.wav` nothing supplies is found as its `.mp3`, as the
  voice files ship), then opened: a file that will not decode is an error; a silent one, a
  clipped one (full scale held three samples or more, counted per place) and an OGG or FLAC
  (OpenMW plays it, Morrowind.exe does not) are warnings. A voice response with no file is
  a warning too.
- **OpenMW 0.52 in the Lua check** (`luacore::api`): its built-in interfaces
  (`Projectiles` and `SpellCasting` besides 0.51's) and built-in events (`AddGlow`,
  `ApplyMagicEffects`, `CommitCrime`, `ExplodeSpell`, `PlayOnHitEffects`, `RemoveVfx`,
  `SetSaveState`, `UnlockAttempted` besides 0.51's), read from 0.52.0 RC1's `resources`;
  0.52 is the table for an install with no documentation, and an install that has its
  `resources/lua_api` is read from them as before.
- **A region map on the cell map.** The picker's **Regions** button colors every exterior
  by its region (the region's own map color; one of its own where that is black) and opens
  a bar: **Look**, **Paint region** (drag over cells: each gets the chosen region, or none, as
  its cell's region in the Editor's patch; with **Make cells** a square without a cell gets
  the patch's own first) and **Make exteriors** (drag a box over the sea: every empty square
  in it gets flat land at the sea's level and its cell, and the chosen region). What the
  patch changed is dashed; a cell's tip says its region. New Editor link `editCellRegions`;
  the engine lists the regions (`regions_list`).
- **Cell borders in the render window** (the viewport's **▢ Cell borders**, beside Cell
  arrows): each exterior's edges on the ground, faintly through hills, and its name (or
  grid) and region at its middle, following the camera and fading with distance.
- **Path grid tools as OpenMW-CS has them.** Ctrl+drag from a point draws a link out: let
  go on a point to link the two (again: unlink), on the ground for a new point there,
  linked. A drag on the ground draws a box and selects the points in it (Shift adds), in a
  path from the westmost so **J** joins them in a sensible chain.
- **A key binding page** (the Editor's Keys menu, **Change the keys…**): every Editor
  shortcut by group, a key changed by clicking it and pressing another, a second key added,
  one taken away, a key two actions share marked, Reset per action or for everything; the
  Keys help shows the keys as they are now. Below it, the controller: each of the pad's
  functions (switch mode, Escape, the clicks, orbit/WASD, zoom or speed, the D-pad) on the
  button you choose. Kept in the browser's storage.
- **The Land view: landscape editing in the render window.** A new view mode (the **Land**
  button beside **Editor**) brings Gardenfell's brush back for the ground itself, with
  OpenMW-CS's three terrain modes: **Height** (raise, lower, smooth, and flatten to the
  height where the stroke began), **Texture** (a land texture painted onto the 16 x 16
  texture cells under the brush; pick one from the list or from the ground) and **Color**
  (the vertex colors the game tints the ground with). Size, strength and feather are the
  brush's own controls and are remembered. The ground changes under the brush as you paint;
  a vertex on a cell's border belongs to both cells and moves in both, so no seam opens.
  A moment after each stroke the touched cells go to the Editor's patch: heights with the
  normals and world map derived as Merge Lands writes them (`landcore`), textures through
  land texture records of the patch's own (a texture number means nothing outside its
  plugin), colors as vertex colors. Undo, the journal and Test in OpenMW work as for any
  record, and the view redraws what the patch has after an undo or a reconnect. Over the sea
  the first stroke makes flat land of the patch's own (and its cell when there is none).
  It is a view mode like the Editor: its dock takes the settings column's place, with the
  modes, the tools, a filterable list of the land textures, the brush and **In the patch**
  (the land cells the patch changes, each with Go and a ✕ to take it out, and Undo and Redo,
  also Ctrl+Z and Ctrl+Y). Taking a cell out, here or in the Editor's Pending or Build patch,
  puts the drawn ground back to the load order's at once, its neighbours' texture edges with
  it. Leaving the mode, or opening the Editor, sends the last stroke to the patch first and
  reads the Editor's Pending again. Its dock wears the chosen theme as the rest of the page
  does: the chosen mode and tool lit as the page lights a chosen button, the sliders the
  Preview's own, the chosen land texture in the theme's accent.
- **Merge to master on the Tools page** (greatness7's merge_to_master, as 4.x's Tk had it):
  a plugin into its master, or a whole list of plugins into one master, in the order given
  (add files, your mods or the list's mods; move them up and down). The result goes to the
  file you name, never over one of the plugins being merged; a file already there is kept
  once as `.premerge.bak`. Options: remove
  deleted records, apply moved references, keep duplicates.
- **Play a sound from any field that names one.** In the Editor's record dialog every field
  that names a Sound record - a door's open and close sounds, a light's, a magic effect's
  cast, bolt, hit and area sounds, a sound generator's, a region's ambient sounds - has a
  play button beside it (press again to stop), at that Sound's volume; so has a Sound's or a
  response's file field, and every row of the Object Window's Sound tab. What was read is
  kept for the session (the last 48 files), and dropped when the install changes.
- **Sounds in place (Preview's "Sounds", off by default, with its own volume).** The lights
  in the scene that loop a sound - a fire's crackle, a lantern's hum - play from where they
  stand, heard from the camera: as loud and as far as OpenMW plays them (its
  `10^((volume/255*3348-3348)/2000)` and the `fAudio*` range settings, from the load order),
  stopped past their range, the 16 nearest at a time, each loop starting at a point of its
  own so twenty braziers do not crackle in step. A file that cannot be played is said once in
  Messages and skipped. The engine now keeps the load order's Sound records, the lights'
  sounds and the regions' ambient sounds (`viewcore::world`; `sound_emitters`,
  `region_sounds`).
- **The world's sound and music (Preview, with Sounds on).** Outdoors, the region's ambient
  sounds play as OpenMW picks them (every 1 to 5 seconds, the first of the region's list whose
  chance comes up), and the weather chosen in Preview plays its loop (rain, a thunderstorm's
  heavy rain, ash storm, blight, blizzard), fading in and out as it changes. **Music** plays
  the data folders' Music/Explore in a shuffled order. Preview's sound controls are now
  **Sound volume** (everything), **Effects** (objects, region, weather) and **Music volume**.
  All of it follows the setup's own settings: openmw.cfg's `fallback=` lines, or
  Morrowind.ini's `[Weather ...]` sections (the time between the region's sounds, each
  weather's ambient and rain loops, the thunder), Morrowind.ini's values only where the setup
  has none.
- **Thunder in a thunderstorm**, as OpenMW strikes it: by the weather's thunder frequency, one
  of its four thunder sounds (the nearest the loudest), with a lightning flash in the sky that
  fades at the weather's flash decrement.
- **Activators, doors and containers that loop a sound from their script**
  (`PlayLoopSound3D`, `PlayLoopSound3DVP` with its volume) play it where they stand, beside
  the lights. A script's first such call on its own object is taken, whatever the script's
  conditions are.
- **A third camera: first person, the game's.** Beside Orbit and WASD (Settings, Tab, or the
  toolbar's button, which now go round the three): W A S D walk on the land and on objects'
  tops at a person's eye height whenever the render window has the keyboard, Shift walks
  slowly, Space jumps, the right button looks; gravity holds you down, a step of up to 34
  units is climbed and anything taller stops you (you slide along it), and the view is
  OpenMW's 60 degrees. The pace is an average character's (no stats are read). Collision is
  against the drawn triangles, not the collision shapes.
- **Drag files and folders onto the Load order page's lists.** Drop a plugin, or a folder of
  plugins, on **content=**: its plugins go in where you let go (the line shows where; masters
  first within a folder; any a level or two down are found too), and their folder goes into
  **data=** unless it is there. Drop a folder (or a file: its folder) on **data=** and it is
  added as a `data=` line in the cfg's own quoting. Names and folders already in the list are
  skipped and counted. The new rows are marked and selected (Alt+arrows move them). It changes
  the lists you see; Export writes them (the data= list is written when "Sort data paths" is
  ticked, and the page says so when it is not); a new Sort starts again from the inputs. It
  uses the drops the shell reports (`tauri://drag-drop`), since the webview never gets a
  file drag itself; a browser has no paths to give.
- **The bar between content= and data= can be dragged** (the page's other columns already
  could): up or down for more of the height to one or the other, remembered; a double-click
  puts it back.
- **Mesh optimiser (Tools page).** Puts the load order's meshes in draw order (vertex
  cache, overdraw, vertex fetch: the mesh viewer's Optimise) in one go, and only where it
  pays. Analyse measures the winning copy of every loose `.nif` across the data folders
  (last folder wins, case folded; archives are not read) and lists each mesh's gain; a shape
  is moved only if it really draws better, and a mesh is rewritten only if its gain reaches
  *Least gain* (default 3 %, triangle-weighted) and it has *Least triangles* (default 64).
  Write copies puts the ticked meshes, optimised, into a separate output folder at their own
  paths (add it last in the data= lines, or delete it to undo), with a record
  (`wraithguard-mesh-optimiser.json`); no mod is modified. Every copy is read back and must
  mean the same mesh as the original (triangles with the same corners, skin weights, morph
  targets) or it is not written. What was measured is kept in the scan cache, so the next run
  measures only the meshes that changed.
- **Find in the Load order page's content= and data= lists.** A box on each header lights the
  plugins (or data folders) whose text has what you type, with a count (`3/12`); Enter goes
  to the next match, Shift+Enter to the one before, Esc clears. The lights stay through
  ticking, dragging and re-sorting, and the rows are only lit, not hidden, so the order
  around a match stays in view.

### Fixed

- **The Editor reads a plugin again after writing over it** (Static, 2026-11-03: two land
  squares in Build patch, "1 change" each, whose pencil said "(-69, 23) is not a record any
  plugin of this load order defines"). The Editor read each plugin once and kept it; writing
  the patch over a copy that was in the load order left it answering from the old copy, so
  land the new patch carried was "not there" and changes could be queued against records the
  file no longer has. A written patch is now read again (`Session::forget_file`). Changes to a
  record no plugin has now are marked in Build patch ("no plugin has it now"), and opening one
  says why and what to do (delete them, or put the plugin back) instead of the bare refusal.
  **And they can always be taken out of the pool**: deleting a record's changes, a placed
  object's changes or a new object no longer needs what it names to still be there (it was
  refused with the same error), and Delete selected goes on past one that fails instead of
  stopping there.
- **Lua mods that check the OpenMW version start in the Preview** (Static's 0.52 install,
  2026-11-03). `core.API_REVISION` was a fixed 100, so a mod needing a newer OpenMW refused to
  run (NGarde: "100 is less than minimum supported 129"; Daisy's Lua Multimark's "Your OpenMW
  version is too old", every second, looks like the same check). It is now the install's: the release named in its
  `resources/version`, 166 for 0.52.0 (RC1's own `OPENMW_LUA_API_REVISION`), 129 for 0.51.
  And `core.contentFiles` said every plugin was loaded, so a mod that refuses to run beside
  another (Go Home!: "dontLoadNPCScheduleEsp", "dontLoadNighttimeDoorLocksEsp") stopped; it
  now answers from the load order's `content=` lines (`has`, `indexOf`, `list`).
- **The Load order page's drop line is where the rows go** (`59_wg_loadorder.js`). Dragging
  rows drew the line under the row they would land above, one row off; it is drawn above it
  now, and the lower half of a row puts them after it (so past the last row too). A file
  dragged in from outside had the same line, the same way round.
- **Land over open sea is written, and the patch with it builds** (`67_wg_land.js`,
  `editcore::build`). After the first stroke, strokes over the sea failed square by square
  ("has no land to shape: make land there first", a toast each): a square reached while its
  New land was still being written, or by a stroke written alongside it, never got its land.
  Now the patch makes the land first wherever the engine says there is none, at the sea floor
  the page drew (New land had been made at 0), strokes are written one after another, and a
  failed stroke says so once. Build patch then refused a patch of only new land and cells
  ("a merged landscape plugin must declare its masters"): such a patch now declares the load
  order's base file (Morrowind.esm), as the Construction Set does.
- **The Scripts panel's globals list keeps its place** (`73_wg_scripts.js`): it went back to
  the top each time a script changed something, so it could not be scrolled.
- **OpenMW Lua found an install at a drive's root** (`luacore::findings::find_resources`):
  `E:/OpenMW` was not looked in, so its LuaJIT and built-in scripts were not used.
- **A save's player is read from every save format** (`toolscore::save::player_stats`, the
  first-person body's From a save). Saves from OpenMW builds that
  write a field between the skills and the attributes (format 37's `DRTI`) were refused as
  "27 stats where 38 were expected", and format 40 saves, which name each skill and
  attribute before it, as "4 stats". Both read now (checked on format 37, 39 and 40 saves);
  a format 40 save's current values (a Fortify Speed) are used, and a drained skill is never
  below 0.
- **The Land brush works over open sea** (`67_wg_land.js`). A stroke where no square of the
  scene had land did nothing: the brush returned before it made New land. It now makes flat
  land at -2048 under the stroke and shapes it, as next to existing land.
- **OpenMW Lua: what mods on a real install called** (`luarun.lua`, `74_wg_lua.js`).
  `core.getRealFrameDuration` (questman), `camera.getThirdPersonDistance` and the rest of
  `openmw.camera`'s getters and setters (SharedRay), `types.Player.quests` with each quest's
  stage, started and `addJournalEntry` from the Scripts panel's journal, and back to it
  (Tamriel Rebuilt's strongholds), the Player's control switches and other calls, and
  `world.mwscript.getGlobalScript` for a global MWScript the panel runs, with its locals
  (BountyCancel; nil for one not started, as in OpenMW). A handler that fails every frame is
  named once in the log, not on every frame.
- **A Preview panel docked on the right no longer vanishes.** The right-hand dock column
  only showed in the Editor, so the Scripts panel (or the first-person Body panel) dragged
  to the right edge in the Preview was docked out of sight, and stayed there each time it
  was opened again. Outside the Editor the column now shows while one of the Preview's own
  panels is open in it; the Editor's panels docked there stay hidden until the Editor.
- **The In game tab's cell filter checks NotCell:** it was only ever "assumed", even with a
  cell typed.
- **New land starts where the Construction Set starts it.** An exterior square with no land
  is flat ground at -2048 (OpenMW's `ESM::Land::DEFAULT_HEIGHT`); New land, Add flat land,
  the region map's Make exteriors and the Land view's first stroke over an empty square
  made it at 0 instead, a step of 2048 against every empty square around it. They make it
  at -2048 now. The Preview draws empty squares as that flat ground too (the default
  texture under the sea), as the CS and OpenMW do.
- **New land beside an empty square no longer throws** ("Cannot read properties of null
  (reading '63')"): the Land view's lighting read the empty neighbor's heights.
- **Flat land's height was written eight times too high.** VHGT's offset is stored in
  eighths of a unit; `flat_land` wrote the height itself, which only went unnoticed
  because new land was always at 0. The pinned place cases had the same mistake.
- **A Land stroke made just before a cell arrow was lost.** In the moment before a stroke
  goes to the patch, a step to another cell built the scene again: a cell still in view
  was written with the load order's ground, and one out of view not at all. The stroke now
  follows its cell.
- **The Lua check took a built-in interface's documentation for the `openmw.interfaces`
  package** where the reader had not marked it as an interface (0.52's `Combat`,
  `SkillProgression`, `ItemUsage`), so the last one read decided where the package may be
  required - on 0.52, global scripts only, and every local or player script requiring it
  was reported. Such a module is an interface now, and the package keeps its own contexts.
- **The rule maker window opened half as wide as it needs to be, and jumped when dragged or
  resized.** It sat inside the 360px base panel style while its body asked for 860px, so the
  right half was cut off; and it was centred with `left:50%` plus `translateX(-50%)`, which
  the panel code's drag and resize (they write `left`/`top`/`width` inline) did not clear, so
  it leapt half its width to the left. It now has its own width (`min(860px, 92vw)`), is
  centred in pixels, keeps where you drag it, and its body scrolls inside the window.
- **Dragging a panel fixed to the window** (the rule maker) was measured from the render
  window instead of the browser window, so it landed off the pointer by the top bar's
  height. Such a panel is now measured from the browser window, and docking it no longer
  moves it back under the Load order page.
- **tes3cmd's "Add your mods" / "Add list mods" said "The sort found no mods of yours" / "no
  curated list"** when the Load order page had not been sorted yet. The sort the Tools page
  ran for itself left out the Mods folder (where "your mods" come from) and used only the
  settings file's fields, not what the Load order page remembered; and an empty answer was kept
  for the rest of the session. It now sorts with the page's own fields (the Mods folder
  scanned in, every flag), keeps nothing, and the messages say what to set when a list really
  is empty.
- **Clicking a record on the Conflicts page sat on "Reading..." for seconds** (and a slow
  answer arriving late replaced a newer click's). The detail pane re-listed all the data
  folders (1200+) to find the record's few plugins, read each plugin whole and decoded every
  record in it (cell references, landscapes, dialogue) into JSON to pick out one, one plugin
  after another. It now uses the files the scan already found, decodes only the record's own
  type (a path grid also reads the cells' names, without their references), reads the plugins
  side by side, and only the last click's answer is drawn. The same type filter speeds "Merge
  fields from a plugin".
- **A record's detail is now a seek.** The scan cache (`wraithguard_scan_cache.sqlite3`) also
  keeps, for each plugin, where each record key's record lies in the file (`spans`: offset and
  length, valid while the plugin's size and time are unchanged, written in the same read that
  makes the keys). Clicking a record asks the cache where it is in each plugin and reads those
  few hundred bytes, instead of reading the plugin through. A plugin without its spans (every
  one, the first time after this update) is read once on the first click or by the background
  fill after the program connects, and then it is a seek; the tables are added without
  emptying the existing cache.
- **A creature's hood, robe and other parts the model shows and hides now follow its `.kf`**
  (Gardenfell patch 0021): a creature's own visibility and morph controllers are timed to the
  animation file's clips (Greatness7: "the `.kf` has the animation timings"), so a parked
  creature shows what its idle clip says - the bonelord's hood on and robe off, its robe
  coming on only in `Death1` - for every creature with a `.kf`, not one by one. Test with TR's
  bonelord and its `.kf`. Which controllers have a clock of their own is read from the file the
  way OpenMW's loader does (the AutoPlay bit, `0x20`, of the nearest `NiBSAnimationNode`; patch
  0022): TR's water and OAAB's ripples free-run, a creature's hood and robe wait for the
  animation. With no `.kf` such a visibility controller stands where its function puts time 0
  (the hood shown, the robe hidden) rather than being run out to its last key by the preview's
  clock.
- **Animated water (TR, OAAB) was drawn with a sheet of normal-map rainbow over it.** Their
  meshes carry a second shape, `Tri Water Distortion2`, whose `omw:data` extra data asks for
  OpenMW's `distortion` shader: the game draws no color for it and bends the scene behind by
  its texture (`omw_distortion\water\NN.dds`, normal maps). The cell preview painted that
  texture as a surface. Shapes under a `distortion` shader are now left out of the picture
  (the refraction itself is not drawn); the real water, its flipbook of `tr_water*` frames,
  shows as it should (Gardenfell patch 0020, with the mesh as a test fixture).
- **The navmesh's actor-size drop-down (Overlays & measure) was a plain white browser
  control** against the dark panel: it now takes the same field style as the other drop-downs.
- **Record ids are compared without case, as the engines do.** The record scan grouped ids
  exactly as spelled, so `Iron_Dagger` in one plugin and `iron_dagger` in another were two
  records and no conflict, though both Morrowind.exe and OpenMW treat them as one (ASCII case
  only). They are one record now, listed under the first spelling met; the winner and the
  detail pane read each plugin's own spelling. The record offsets kept in the scan cache are
  rebuilt (new tables: the old ones are dropped, the plugins re-read once in the background).
  The scan's keys cache is unchanged.
- **Interior cell names are folded for case ASCII-only**, as both OpenMW and the game's own
  readers do (Gardenfell's `esp-format.md` §9.8), not through the whole alphabet: two
  interiors whose names differ only in a non-ASCII letter's case (`É`/`é`) are two cells, as
  in the engine, and a path grid is matched to its interior the same way. Only names with such
  letters are affected.
- **The panel's dock menu (and every other flyout menu) opened under the rule maker**, which
  lies over the Load order page at z-index 330 while menus sat at 70. Flyout menus are now
  above it (340).

### Changed

- **README and QUICKSTART rewritten for the program as it is**: the pages one by one (the
  Cell Preview, Load order, Conflicts, the Editor, Land, Tools), Setup's fields, the command
  line's flags, where files live. The 4.x walkthrough of the Tk windows is gone.
- **The Scripts panel's OpenMW Lua uses Setup's OpenMW folder** when no other folder was
  chosen in the panel.
- **The program is `wraithguard-toolkit`** (was `wraithguard-viewer`): the binary the build
  and the release packages hold (`viewer-shell/Cargo.toml`, `tauri.conf.json`,
  `build-app.yml`, the Flatpak). Its identifier stays `dev.wraithguard.viewer`, so its WebView
  data and settings carry over. The command line stays `wraithguard`, a program of its own,
  for headless use.
- **Merge Lands uses less memory**: each plugin's decoded cell is moved into the merge's
  copies rather than cloned (peak 1.50 to 1.22 GB on the 300-plugin benchmark), and a layer
  that repeats what it is measured against is recognised without unpacking it. The output is
  byte for byte the same.
- **Merge Lands' finish step runs across the cores**: the normals, the cells' digests and the
  seam anchor (which now takes only the cells near the merge). The 65 s "seams" step on a
  621-plugin order was memory pressure, not the work: seam repair itself is 0.1 s on 12,000
  cells.
- **Merge Lands' merge step about twice as fast.** The `Overwrite` merge (the load
  order's own rule, and what nearly every vertex two plugins both move goes through) made a
  small list for every such vertex - 28 million of them on the benchmark's 300 plugins - and
  now writes the answer straight into the grid; the plugins' land records are decoded
  across the cores (their land textures still numbered in load order, their notes in load
  order); and each core takes the next cell as it finishes one instead of a fixed share, so
  a busy stretch of the map no longer holds one core while the rest wait. On the benchmark
  the merge went from 2.15 s to 1.05 s and the whole run from 3.6 s to 2.4 s (two cores),
  writing the same plugin to the byte; a test checks the new `Overwrite` against the old.
- **Merge Lands holds a quarter less in memory, and its slope limiter runs across the
  cores.** Every land grid value is an `i32` now (`landcore::grid::Value`; it was `i64`, and
  nothing a `LAND` record holds comes near either limit). On the benchmark load order (3,000
  cells, 300 plugins) the peak went from 1.88 GB to 1.43 GB. The slope limiter gives each
  cell a level, one past the highest level of the neighbours that come before it, and runs
  the cells of a level at once. Cells on the same level share no vertex, so the answer is
  the one-after-another answer, bit for bit. A test checks this against the old limiter,
  and the benchmark writes the same plugin to the byte. A plugin whose land offset puts a
  height past 200 million units is refused (as a non-finite one already was) instead of
  overflowing.
- **The viewer's landscape routines are landcore's** (GLAM-PLAN step 1): the average and
  weighted deltas and the curvature (`viewcore::mland`) call `landcore`, and landcore's
  curvature is written with `glam::DVec3`. Bit for bit the same answers: tests keep the old
  code as the reference.
- **`glam` is a direct dependency now** (0.30, no features: the version the TES3 library already
  uses, so there is still one vector type), and Gardenfell's terrain normals
  (`land.rs`: the authored-normal blend, the face normal) and the flat face normal of a
  stand-in mesh (`draw_from_geom`) are written with `glam::Vec3` instead of hand-written
  component math (Gardenfell patch 0019). Bit for bit the same results: the operations and their
  order are unchanged, and tests keep the old lines as the reference and compare every bit. See
  `viewer-shell/GLAM-PLAN.md` for what is next and what is deliberately left alone.
- **The cell load keeps a mesh's triangle order when reordering would make the vertex cache
  worse** (Gardenfell patch 0018, `reorder_triangles_if_not_worse`). Before, every part was
  reordered whether or not it came out better; a part the file already has in good order is
  now drawn as the file has it. This is the viewer's in-memory order only; the Mesh optimiser
  is what writes files OpenMW reads.
- **The rule maker folds, docks and remembers its size and place** like the Editor's other
  panels.

### Removed

- **The finished plans in `viewer-shell/`**: `PORT.md`, `LOADORDER-PORT.md`, `CONFLICTS-PORT.md`,
  `TOOLS-PORT.md` (the port's steps 4.1 to 4.4, all landed; their history is in this file),
  `EDITOR-WORLD.md` (its items done or in `TODO.md`), `LATER-PLAN.md` (everything in it is in
  `TODO.md`), and `REBASE-18hu.md`, `R3-LEDGER.md` and `R4-CHECKLIST.md`, folded into one
  `GARDENFELL.md`: the ground rules with Robin, what our page kept and left out of his, the
  checks still to do on a real setup, and how to do the next merge. `DROP-TK.md` is now only
  what is left after 5.0; `MANIFEST.md` lists the page, the commands and the engine as they are
  (it still listed 38 commands and modules that are gone); `SOUND.md` and `GLAM-PLAN.md` say
  where they stand.
- **The documents of the Python app** (2026-11-03): `CODE_REVIEW.md` (the 4.x code's review
  log), `SMOKE_TEST.md` (the Tk GUI's checklist), `UNBAKE_MIGRATION.md` (the Python
  previewer's plan), `NIF_PROVENANCE.md` (the retired NIF reader's sources; what still applies
  is in `CREDITS.md`), the AST charts in `art/` (`AST-calls.md`, `AST-classes.md`,
  `AST-deps.md`, `wraithguard_flowcharts.md`, all of the Python package), and
  `viewer-shell/DROP-TK.md` (what was left after the port, now under "After 5.0" in
  `TODO.md`). All are in the repository's history.
- **License files for what the program no longer carries** (2026-11-03): `License/Three.js`,
  `io_scene_mw`, `Tes3conv`, `PLOX`, `Tes3EditX` and `TES3Tool` (no longer shipped or run, or
  only ever read for reference; still credited in `CREDITS.md`).

### Changed (documents)

- **`CREDITS.md` goes over the program as it is**: each port named by the crate it lives in
  now, the Python-only libraries (Tkinter, tkinterdnd2, PyYAML, tkinterweb, PyO3, maturin,
  pythonize) and three.js (no longer shipped) taken out, the program's Rust libraries listed
  (ureq, serde-saphyr, toml, zstd, encoding_rs, mlua, libloading and the rest), the NIF
  reader and texture history cut to what still applies, and in American English.
- **The packages carry the licenses.** `build-app.yml` copied a root `LICENSE` that does not
  exist (the license files are in `License/`), and hid the failure, so the zips and tarballs
  shipped with no license at all. Each package now has `License/` (with the page's GPL-2.0 as
  `License/page-GPL-2.0.txt`), the AppImage too (`tauri.conf.json` resources), and a missing
  document fails the build.
- **`PREFLIGHT.md`** describes the two workflows there are (`ci.yml`, `build-app.yml`), the
  Rust and page checks, and a release by the Tauri build; the Python environments, the
  separate per-platform build workflows and the Flatpak are gone from it.
- **`locale/README.md`** says what the catalogues are now (the 4.x translations, kept as the
  source for the program's); **`MERGED_LANDS.md`** says the port is `landcore` since 5.0;
  `tools/README.md`, `README.md` and the fixtures' `SOURCE.md` point at the current files.

## 5.0.0

The program is Rust and its page only: the Python app is gone.

It also carries everything planned as 4.5.0, which was never released: the Load order page,
the Setup page, the program on its own, the Rust command line and the rest below.

### Removed

- **The Python app (Tk), its PyInstaller builds and `native/` (the pyo3 module).** What only
  the Python could do moved into the program first (below). `wraithguard_toolkit.py`,
  `wraithguard_toolkit_gui.py`, `wraithguard/`, the Python tests, `pyproject.toml`, the
  Docker and Linux build scripts, and the Python-only scripts in `tools/` are deleted. The
  command line is the `wraithguard` program (below).
- **No migration of a Python patch queue.** A queue the Python Editor left is not carried
  over: build it into a patch with 4.x before upgrading. The settings file is still read.

- **Sort, Export, Scan, Sources and the rule maker left Wraithguard's main window**: they are
  the viewer's Load order page now. The Python sort and rule code went with them; the load
  order is Rust only (`ordercore`), and PyYAML and certifi are no longer needed.

### Added

- **The mesh viewer's block panel, field edits, Save and Optimise** for any mesh it opens,
  read and written by the program (`mesh_inspect`, `mesh_save`; `conflictcore::nifedit`).
- **The Teal checks in the Editor's Lua panel** (`luacore`, its `teal` feature: the Teal
  compiler in an embedded Lua), as the Tk Lua window ran them.
- **The Editor edits on its own**: record edits, dialogue, placing, path grids and Build
  patch open on the install the program has loaded (`editor_setup`).
- **Merge Lands says what it is doing** as it goes, with the time taken, instead of only at
  the end.
- **tes3cmd: Add your mods and Add list mods**, from the load order's sort.

- **A Setup page: the paths the program runs on, in one place.** The openmw.cfg (with Find,
  which looks where OpenMW keeps it), the rule files and your own, the customizations TOML,
  a subset file or mods folder, plugin-order.yml and the list, the data-paths cache, grass,
  tes3cmd, the Merge Lands folder and what the scans leave out. Each is checked as you type,
  the way the program will read it: a cfg's data folders that are gone, a TOML that does not
  parse, a rule file that is not there are named before anything loads. It opens by itself
  on a first start, after a start that never finished loading its install, and with
  `--setup`; otherwise it is the Setup button, and a button on the loading card, with Restart
  for a load that will not finish. Every page reads and writes the same settings file.
- **The viewer runs on its own.** Started without arguments it opens on the saved
  openmw.cfg, or on Setup when there is none.
- **Hear a sound in the Editor.** A Sound record's dialog, and a dialogue response's with a
  voice file, has a player: what the file is (format, rate, channels, length, peak and RMS,
  which folder or archive supplies it, and over which others), its waveform, play from any
  point, stop, loop and volume (starting at the record's own volume). The engine decodes it
  (Symphonia: WAV, MP3, Ogg Vorbis, FLAC), so it plays the same on every machine; a `.wav`
  nothing supplies plays as its `.mp3`, as OpenMW does. A file that reaches full scale or is
  silent is said so.
- **`wraithguard`, the command line in Rust** (`viewer-shell/cli`): every flag of
  `wraithguard_toolkit.py` - sort and export, `--check-conflicts` and its CSV, `--cell-map`,
  `--lint`, `--resource-conflicts` and its CSV - with the same report, warnings and files,
  pinned against the Python CLI (`tests/fixtures/cli_cases.json`). A console program beside
  the viewer, built without a webview.
- **Wraithguard's tools have their own page in the viewer** (the top bar's Tools button, or
  `--tools`), each tool a section on the left and its work on the right, all of it Rust
  (`toolscore`, `landcore`, `editcore::journal`):
  - **Lint**: evil GMSTs, the fog bug, interiors without a path grid, blank headers,
    expansion-only script calls in your mods and missing `.omwscripts` twins, filtered by kind.
  - **Backups**: the copies Wraithguard and tes3cmd took before changing a file, in the data
    folders, the cfg's folder and the rule files' folder, each restored over its original or
    deleted.
  - **Remove / rename master**: a master a plugin lists but OpenMW cannot find, removed (its
    references renumbered, those into it dropped, a dry run first) or pointed at the file that
    replaced it; the original kept once as `.premaster.bak`.
  - **Save Check**: the save's content files the load order lacks, and openmw-save-stats'
    report: the space each mod takes in the save, what its Lua data is made of, how to shrink
    it, and two saves compared.
  - **Journal**: every quest's stages in index order, each with the calls that set it (its own
    script, a standalone script, an NPC's response), their conditions and what else they do.
  - **tes3cmd**: clean, header and a custom command on each plugin, with its masters staged
    beside it; master sizes synced in-app. (A rewrite without Perl is planned in
    `viewer-shell/TES3CMD-REWRITE.md`.)
  - **Merge Lands**: `Merged Lands.esp` from the cfg's load order, into the folder you choose,
    with the progress as Wraithguard's log had it. Two models: each plugin measured against its
    **masters** (every mod's edits kept, as the original merged_lands) or against **the load
    order before it** (the OpenMW fork: later plugins' winners followed, cleaned against the
    load order). Plugins can be left out by name or folder; Merge Lands' own earlier output is
    always left out. The same plugin as the Python merge wrote, byte for byte
    (`landcore/tests/merge_cases.rs`).
  - **Merge settings**: a plugin's `.mergedlands.toml`, per land layer: whether Merge Lands
    takes the plugin's edits and how they resolve where they collide, previewed before it is
    written.
  Wraithguard's buttons for these open the page.
- **Help is a page in the viewer** (the Help button, or `--docs`): every document of the
  project, rendered as Wraithguard's help window rendered it, with links between them.
- **The Conflicts page has a Plugins tab**: plugin, then record type, then records, each
  plugin's records judged when it is opened, and "Merge fields" across a plugin's records.
  Wraithguard's plugin view opens it.
- **Conflicts: a `LAND` record's terrain.** Its heights in each plugin and what each merge
  strategy would make of them, shaded or as the difference against any of the others. From it, any of the cell's plugins'
  Merge settings, where the strategy is chosen.
- **The viewer has Wraithguard's 23 themes** (Settings, Theme), generated from `theme.py` by
  `tools/gen_viewer_themes.py`.
- **The Load order page's rule maker writes conditions**: one expression a line, as mlox
  writes them: `[DESC /regex/ a.esp]` (or `!/.../`), `[SIZE 1234 a.esp]` (or `!1234`),
  `[VER < 1.2 a.esp]`, and `[ANY ...]`, `[ALL ...]`, `[NOT ...]` groups, read by the sort's
  own reader so a rule the sort would misread is refused. A Source field for the rule's
  citation.

- **Conflicts have their own page in the viewer.** The records two or more plugins define (or
  only your mods, or only one other plugin), each opening its fields across its plugins,
  colored by what each plugin does to them (master, identical to master, override wins,
  conflict wins, conflict loses); a record or a field taken from a plugin, or a value typed for
  a field, queued for the patch in the journal the Editor shares. The loose files two or more
  data folders provide, the differing ones first, a mesh marked when the winner loses
  collision or animation, a texture compared with what it replaced (both sides and where they
  differ). The conflicts on the world grid, a plugin focused to see its own. The report and the
  CSVs. Open it with the top bar's Conflicts button, Wraithguard's Check Conflicts or Resource
  Conflicts, or `--conflicts`. The scans, the field diff, the mesh and texture comparisons are
  Rust (`conflictcore`), and Wraithguard's own conflict tools call the same code.
- **The load order has its own page in the viewer.** Sort and Export, the content= and data=
  orders (drag to reorder, untick to leave out), the warnings as a list you can filter by kind
  with each plugin a link into the orders, the full text behind a toggle, the rule files and
  their ages, Update rules, Update plugin-order.yml, Fetch data paths, and a rule maker. Open it
  with the top bar's Load order button, Wraithguard's "1. Load order", or `--loadorder`. Its
  Export writes the order Wraithguard's remaining tools (Conflicts, Cell Map, Merge Lands, Lint,
  Cell Preview) work from, and Wraithguard takes it in by itself.
- **The connect log times the whole merge loop by part** (setup, objects, tables,
  definitions, interiors, exteriors, moves, freeing), each in full, so the parts add up to the
  loop; and **says how much of the file index came from the saved one** (folders taken from it,
  folders read again). The definitions part is split again (lights, models, actors, and the
  `x` twin lookups and `.kf` reads inside them, with their counts). Gardenfell patch 0013
  carries the merge's timers.
- **The connect log times the mesh read beside the merge** ("meshes' geometry beside the
  merge"): how many meshes, how long, and reading vs the `.kf` beside them vs parsing
  (Gardenfell patch 0015). With the twins asked ahead it is what the merge waits on.
- **The Report says what a slow cell load waited on.** Under each load in Loading: when
  the cell's objects were placed and when its grass, the distant land and the distant
  objects started and finished; its textures by format, how many were read only in part
  (a DDS at the Texture detail), how many were read whole and cut down here, and which
  came above the detail; and every bundle of the objects phase, slowest first, with its
  meshes and each texture's size before and after, bytes read and time.
- **The connect's busy card says which step it is on** - indexing the files of N folders,
  opening the archives, reading and merging N plugins, putting the world together -
  instead of "resolving the overlay" for the whole minute a large install can take.
- **The file index is kept between connects** (`wraithguard_overlay_index.bin`, beside the
  viewer). A mod folder whose folders all kept their modified times is taken from it, and
  only a folder that changed is walked again; on a large install the walk was about 4 s
  of every connect. The connect log gives roots reused and walked (`indexReused`,
  `indexWalked`).
- **The Editor keeps what it reads from the plugins between runs**
  (`wraithguard_record_cache.sqlite3`, next to the patch journal). Plugin records, the
  moved-reference index, dialogue and plugin headers are read once and then come from the
  cache; a plugin that changed is read again, and a cache made by another build of the
  native reader is emptied, so it is never wrong, only sometimes empty. A cache that cannot
  be opened is skipped, never an error.
- **The connect log splits the merge's time.** One more line says how long the merge of the
  plugins took on its own and how long it then waited on the read of the meshes' geometry
  that runs beside it, so the long step of opening a big install can be told apart.
- **Opening a big install does less allocation in the merge.** Each reference's history
  entry is sized for the one version nearly every reference has (it took room for four, about
  250 bytes each), and the history and each cell's references are reserved up front. The merge
  line also shows sampled times for the history and the cell inserts.
- **The Editor answers "does the load order have this?" without reading every plugin.** A key
  index in the same cache says which plugins have a cell, an id or a square's land, so a new
  cell or new land, Verify's id checks and a cell's plugin list are one query. It is filled in
  the background (several plugins at once, one pass per plugin for all the tags Verify asks
  about) and before a Verify or a new cell asks, off the window's thread. A new cell or land
  checks the viewer's own cell list first, so it no longer waits on a scan of every plugin.
- **The Use Report reads from an index instead of scanning every plugin.** Every string each
  record holds is kept per plugin in the cache, by value (with where it is, how many times, a
  script's words, and which plugins define each record, so a use a later plugin took out is
  still told from a live one), and the report is read from it: the same uses, counts, paths
  and winners as the scan (tested). The index is built in the background right after the key
  index, one plugin at a time in small steps so the window is not held up. A click before a
  plugin is indexed, on a plugin changed since, or past the cache's size limit scans as before
  and starts the indexing; an id with a space or a dash is answered from the index too (its
  script words from a search of the scripts' text only). A finished report is kept for the
  load order as it is, so a second click scans nothing; any plugin or order change starts it
  fresh.
- **New cells and land of the patch's own** (Cell View's menu): a new interior under a name,
  a new exterior square no plugin has, or one with flat land at the sea's level - what the
  Construction Set makes on the first brush stroke. Editing references into a cell that does
  not exist yet makes it, and the new cell shows in the Cell View at once.
- **`tools/cache_stats.py`**: what the record cache holds - rows per table, record bodies by
  tag, and the plugins with the biggest share of the use index.

### Fixed

- **Yes/no questions** (Merge Lands, tes3cmd, masters, backups, a script with errors) asked
  nothing and went ahead: tauri-plugin-dialog 2.8's `window.confirm` calls a command it no
  longer has. They use the dialog's own question now.
- **Export writes the customizations TOML** back into customizations.toml when no other
  target is named, and says why when it writes nothing.
- **Save Check** counted every `.omwscripts` the cfg loads (and `builtin.omwscripts`) as
  missing; its warning could sit off-screen in dim text.
- **The Tools page's fields** were white on white in dark themes.

- **The Tools page never opened**: its script and the Preview's tools shared a name, so the
  page's script stopped as it loaded (and its top-bar button never appeared).
- **"1. Load order" opened the viewer on empty fields**, with no sort and nothing about the
  install: the sort's fields (rule files, customizations, list, cache, grass, options) had
  left Wraithguard's window, so the page had nothing to start from. The page now opens on
  what Wraithguard's settings file holds and the openmw.cfg Wraithguard names (not the
  setup copy the viewer is launched on), and sorts at once; Wraithguard keeps those fields
  in its settings file when it saves. The Tools page takes tes3cmd and the Merge Lands
  folder from it, and the Conflicts page its exclusions.
- **The rule maker wrote Requires, Conflict and Patch rules without their subject**, and a
  Note without the plugins it was about: the first plugin went to a field those rules do not
  write. Every line is now an expression of the rule.
- **The Use Report finds dialogue results once the use index is built.** The scan of the
  plugins counted an id named in a response's result, but the index (which answers once
  the load order is indexed, and with every id that has a space or a dash) only had
  scripts' words, so the same report lost those uses on the second click, and Search &
  Replace then left the results naming the old id. The index has results' words too (the
  cache is emptied once to rebuild it), and an id with a space or a dash is looked for in
  results as well as scripts.
- **A script can name an NPC the patch makes.** The compiler was handed the patch's own
  records with the three-letter tag the naming table has for an NPC (`NPC`, not `NPC_`)
  and passed over it, so a script naming an NPC made with "Make a copy as" did not
  compile (and Search & Replace saved its text without its bytecode).
- **Script Edit no longer warns about a global the patch makes.** Its checks knew only
  the load order's globals, so a script setting one the patch adds was flagged as naming
  neither a local nor a global, though it compiled.
- **The compiled listing shows a stray last byte at its own place.** A single byte left
  at the end of a script's bytecode was listed at the offset of an earlier span.
- **The dialogue flow and the rehearsal show a moved response where it was moved to.** A
  response dragged to a new place in the dialogue window moved there in the window, but
  the topic's flow, its map and the rehearsal still read it where the plugins have it
  (often last, as an orphan), so the rehearsal could pick a different line from the one
  the patch makes first.
- **Editing a response's disposition, rank or sex no longer changes what the Editor shows
  as the plugin's.** Opening the dialogue flow or the rehearsal laid the patch's change
  to a nested field (`data.disposition`, ...) onto the plugin's own copy the Editor keeps,
  so the dialogue window then showed the plugin with the patch's value, and taking the
  change back did not undo it there.
- **One Ctrl+Z takes back a whole Search & Replace.** A replace that changed a script
  saved each of the script's fields as its own undo step (its text, then each part of the
  bytecode), so undoing it took several presses and stopped halfway through; saving a
  script from Script Edit did the same. Both are one step now.
- **A deleted placed object stays deleted, in the viewer and the Editor alike.** Deletion is a
  flag the game keeps on the reference, not its removal: the object is still there, hidden, so a
  later plugin's record for it (an edit, a re-placing, a move) edits a hidden thing and shows
  nothing - Gardenfell's round 18fc rule and Robin's in-game cases (the Seyda Neen lighthouse,
  Wolverine Hall's flag). The first plugin to delete a reference stands and the plain records
  after it are ignored; a reference nobody deletes takes its last record whole. Wraithguard had
  the opposite rule for a while (Gardenfell patch 0017, "a later record undeletes", from a
  single in-game test whose references were all persistent and in an interior); that patch is
  withdrawn and the engine's `dead` set is back. The viewer and the Editor use the one rule
  (`ordercore::refs`), pinned by `tests/fixtures/ref_cases.json`, and where a moved object
  stands (a move, moved twice, moved back, moved then deleted, deleted then moved - now gone) by
  `tests/fixtures/move_cases.json`. What is still not settled - whether a *persistent* reference
  can come back - has its in-game test, `tests/ingame/` Variant T.
- **The Editor says a change to a deleted placed object has no effect.** The placed object's
  dialog says which plugin deletes it and that a change saved in the patch has no effect (the
  game keeps it deleted), and Verify lists each such change as a warning. (It said the change
  "brings it back" while the other rule was in.)
- **A `[Note]` rule fires when any of the plugins it lists is installed**, as mlox's does, and
  names those that are. It needed all of them, so a note listing alternatives ("these are
  modder's resources", "use only one of these") almost never showed.
- **Rules naming a plugin with brackets in its name work.** `Morrowind Rebirth [Main].ESP`,
  `[Official]Master Index.esp`, `GCD v1.08 with Startscript, fixed [Galsiah].esp` and about
  380 other uses in mlox's rules were split into empty groups and stray text, and some came
  out as another real plugin's name (`[Official]LeFemm Armor.esp` read as `LeFemm Armor.esp`),
  so a warning could fire for the wrong mod or not at all; `[Order]` lines starting with
  `[Official]` were dropped. A plain plugin name in a rule is now compared as text, as mlox
  compares it (it was matched as an expression, which read the brackets as syntax), and in a
  pattern with a wildcard every character but the wildcards is text too, so
  `Julan Ashlander Companion <VER> [Rebirth].esp` matches Julan's Rebirth file (in mlox it
  matches nothing).
- **`[VER]` reads a version as mlox does.** A plugin with no version in its header or its
  file name makes the test false; an `=` was assumed to hold, which raised notes and
  requirements about plugins of any version. With no data folder to read, `=` still holds.
- **Saving the viewer's settings no longer says "profile not saved".** The save answered with
  the file's path as bare text, which the page read as JSON; the file had been written. It now
  answers `{"path": ...}`.
- **Opening a record or quest from the viewer's inspector no longer reports an error.** The
  conflict viewer answers the click with the text `ok`; the page read every answer as JSON and
  said the engine's answer did not read, though the conflict viewer had opened.
- **Two Wraithguards (or two caches) opening the cache file at the same moment no longer lose
  it.** The one that set the file up could be refused at once with "database is locked", after
  which its cache was off for the whole session and its writes were dropped; setup now waits
  its turn, and a lock is never taken for a cache that cannot work.
- **A viewer that hangs up no longer fills the console with tracebacks.** An aborted or reset
  connection (the viewer's own timeout, or closing its window) is not an error on the editor's
  side.
- **The Editor's Q menu** acts on a single selected item again, and the menu and other
  regressions from the Gardenfell 18hu rebase are fixed.

### Changed

- **The Conflicts page reads as the Tk window did.** The records list in columns (yours,
  type, record, how many, winner) colored by verdict; the field comparison with each
  field's row in its verdict's colors (red an edit lost, amber overridden, green agree),
  each plugin's name in its status's color and the winner marked, one line a field with
  the table scrolling sideways, and a list or table (a cell's references, an inventory)
  shown as its size and opened in a panel of its own on a click, not printed whole.
- **The pages' columns can be resized**: drag the bar between them (Load order, Conflicts,
  Help); double-click it for the default. Remembered.
- **The load order's rows move**: drag them (the picked rows move together), or Alt+Up /
  Alt+Down; click, Ctrl+click and Shift+click pick rows. Dragging did nothing in the
  program's window before.
- **The rule maker is whole again**: its own panel, as the Tk window had it - the rule
  type with what each does, the plugins or expressions as a list (from the load order's
  picked rows, typed, dragged into order, grouped as ANY / ALL / NOT and taken apart), the
  message, source, @section, highlight and comment, a live preview with its problems, and
  Append (refused while there is an error) and Rule guide.
- **Scans no longer hold up the cell you are loading.** The record and loose-file scans, the
  lint, the journal and the conflict colors run one at a time on half the machine's
  threads, leaving the rest to the cell load; several started from different pages used to
  take every core, and a cell sat at 0% for minutes behind them.
- **A conflict scan of a load order already read is a lookup.** Each plugin's records and
  cells are kept in `wraithguard_scan_cache.sqlite3` beside the program, read again only when
  the plugin changes, and filled in the background (two threads) as soon as the program has
  connected, so the Conflicts page's first scan does not read 600 plugins again.
- **The viewer no longer opens Wraithguard's windows.** ORI's Conflicts link opens the
  Conflicts page on that record; the Editor's script flowchart is drawn in the viewer's own
  chart panel; "Preview it in a new Cell Preview" starts the viewer itself with the written
  patch loaded last (`editor_preview_patch`); the Editor's "Review and write in Wraithguard"
  is gone (its Build page writes the patch). Every Editor link is now the viewer's.
- **Merge Lands' arithmetic exists once**: `native/` hands landcore's functions to the Python
  run, which is kept only as the fallback while the Tk app remains.

- **Connecting no longer reads every placed mesh's collision shape.** That read (33,267
  meshes and 1.78 GB on a 621-plugin setup, 39-43 s on 16 cores, running beside the merge)
  fed Gardenfell's grass, which Wraithguard does not grow; nothing in Wraithguard used it.
  The collision overlay still reads a mesh's shape when it is shown (Gardenfell patch 0016).
- **A cell is named one way.** `ordercore::cells` reads every spelling in use (`int:Name`,
  `x,y`, `(x, y)`, a bare name) as one cell, an interior's name without case; the engine
  (the reference list, path grids, the navmesh, the launch's `--cell`) and the Editor's pool
  (through the native module) both use it. The pool used to keep `x,y` as an interior's
  name; it is the exterior now. The viewer page reads cells the same way (`CellKey`,
  `38_wg_cellkey.js`): the Cell View, Go there, Find, the navmesh-to-path-grid fill and a
  new cell's reveal each split specs their own way, and "Show in Cell Preview" took only `x,y`
  (now `(x, y)` and a bare name too). Shared cases: `tests/fixtures/cell_cases.json`, run
  by ordercore, the Python tests and the page's.
- **Connecting a big install is faster: the merge asks its animated-mesh questions ahead.**
  Whether each animated mesh has an `x` twin, and whether each twin's `.kf` makes it move by
  itself, were asked one record at a time inside the merge loop: on 621 plugins, 614 `.kf`
  files read one after another (9.5-11.4 s) and 35,073 twin lookups (2.1 s). They are now
  asked once per mesh, on all cores, before the loop (Gardenfell patch 0014); the answers
  are the same. The connect log says how long that took.
- **The Editor's other lists and the connect's lists come as bytes too** (`WGTB`, one
  format for every list: named tables of typed columns): the record types, the cells and a
  cell's references, the land textures, the cell and region names, where each texture is
  painted, and the overlay's mesh and texture files. The JSON commands stay as the fallback
  for an engine without the byte ones, said in Messages; the engine refusing (no such
  cell) is said as it is, not asked a second time.
- **The Use Report's index takes about a third of the room.** Each record's plugin, type and
  key were repeated on every string it holds, with an index of their own; they are kept once
  now and the strings are one clustered table (a real 621-plugin load order had made it
  763 MB). It is rebuilt once on the first start after this version.
- **The cache has a size limit** (the largest tag's record bodies go first; the key index and
  then the use index are the last things dropped), and **the file is rewritten smaller when the
  app closes** if more than half of it is free pages (rewrites of the index leave them behind;
  SQLite never gives them back by itself).
- **Clicking down the Object Window's tabs no longer piles up requests.** Each tab asked for
  its columns (every plugin's records of that type) and the answers queued behind each other
  until they timed out; the rows now show at once, and only the tab that is stopped on asks.
  The background indexing also waits, between plugins, for a request the viewer is waiting on.

- **The sort keeps every ordering mlox's rules imply.** A rule names plugins you may not
  have; mlox keeps each such name as a node of its graph, shared by every rule that names it,
  so `[Order] A, Gone` in one block and `[Order] Gone, B` in another still put A before B.
  Wraithguard only bridged over a missing name inside one block, and dropped the rest: on a
  687-plugin MOMW order, 920 of the 1,602 orderings mlox's rules give (the others never
  contradicted it). The rules are now read into that graph first, contradictions among them
  refused as mlox refuses them, and every ordering between installed plugins it holds goes to
  the sort; checked against mlox itself on that order and on random installs of 1,134 and
  2,835 plugins from its rule file, with the same orderings each time.
- **MOMW's `plugin-order.yml` is read with a YAML parser and a file that is not MOMW's is
  refused**, saying where (`line 2 column 3: duplicate mapping key: file_name`), instead of
  being misread: a syntax error, a duplicate key, a value of the wrong kind, an entry that is
  not a mapping or one with no `file_name` refuse the whole file. Unknown keys are passed
  over. The sort then says it could not read the file and goes on without it, as before; Update
  rules and Sources keeps the old file. PyYAML is no longer used (it refused only a syntax error
  and kept the last of two keys; without it a line reader refused nothing). MOMW's own file
  reads exactly as before.
- **The load order's rules have started moving into Rust** (`viewer-shell/ordercore`, port
  step 4.2). The rule files' ordering blocks (`rule_cases.json`), mlox's name patterns and
  versions (`pattern_cases.json`), the sort's graph and its order (`graph_cases.json`,
  `order_cases.json`), the predicate rules and the part of Python's `re` they use
  (`predicate_cases.json`, `pyre_cases.json`), MOMW's `plugin-order.yml` and the warnings
  after a sort (`momw_cases.json`), the export of `openmw.cfg` and `customizations.toml`
  with its backups (`export_cases.json`), the rule maker and the rules proposed from
  masters and conflicts (`authoring_cases.json`), and Update rules and Sources, with the
  network left to the caller (`update_cases.json`) are in Rust and give the Python's
  answers on every shared case, and **Wraithguard now runs on them** through the native
  module: the sort, the rule files, the rule warnings, MOMW's file, the export's TOML and
  `data=` inserts, the rule maker and Update rules and Sources. Where the Rust does not read
  an input it says so and the Python answers (`wraithguard/ordercore_bridge.py`); the sort
  trace (`--trace`) still comes from the Python sort. Its messages are put back into the
  user's language. What a sort is given runs on Rust too (`input_cases.json`): the subset
  file and the scan of a mods folder, `customizations.toml`, grass, the cfg's unmanaged
  entries, a list's data paths, where a new `data=` folder goes, and the master check.
- **The Editor's backend has started moving into Rust** (`viewer-shell/editcore`, port
  step 4.1; plan in `viewer-shell/PORT.md`). The plugin reader moved there from the Python
  module, which now calls it unchanged. Record keys and the Editor's record and
  placed-object lookups (including references moved to another cell) are in Rust and agree
  with the Python Editor on every shared case (`record_cases.json`, `ref_cases.json`,
  `move_cases.json`). The record cache is Rust's too (below, under Security), and so are the
  patch queue's rules, its journal and undo, pinned with the Python side by
  `queue_cases.json`, the record dialog and record edits (`edit_cases.json`, the
  refusal messages included), and placed objects, new references, path grids, and the
  cells and land the patch makes (`place_cases.json`), and the Object Window's search
  and columns and the search and replace across every type (`search_cases.json`), and
  the Use Report (the plugins scanned, the records read, or the use index) and Search &
  Replace (`use_cases.json`), and the dialogue window, a topic's flow and map, the
  dialogue's flags, the rehearsal and who can say a response (`dialogue_cases.json`),
  and Script Edit (the checks, the compiled listing, a result's check, the flowchart),
  the scripts naming a word, a leveled list's roll and the Lua panel's charts
  (`script_cases.json`), and the verifier (`verify_cases.json`), and building a patch
  (`build_cases.json`, the written file included), and the Build patch and Test in
  OpenMW links' decisions, the launch setups and OpenMW's command line
  (`buildjob_cases.json`). The viewer's Editor now runs in the viewer: every
  link but the four that open Wraithguard's own windows (its Patch Builder, the chart
  window, a Cell Preview of its own) is answered by the viewer's engine
  (`link_cases.json`), building and testing the patch included, and Wraithguard no
  longer serves them. The patch pool is shared with Wraithguard's conflict window and
  Patch Builder through the journal both write: an edit in either shows in the other,
  Wraithguard's Patch Builder redraws as the viewer's edits are made, and a merge the
  conflict window queued is written to the journal with the plugin it is based on, so
  the viewer can build it.
  The MWScript compiler
  moved into `viewer-shell/editcore` with them; the Python module calls it there.

### Security

- **The Editor's record cache no longer uses pickles.** What it keeps (records read from
  plugins, reports) is now tagged JSON, zstd-compressed, in a database the Rust side runs
  (`editcore::cache`, port step 4.1 slice 2), so reading it back runs no code. The cache
  is emptied once on the first run after the update and refills as plugins are read.
- **The report shows file names as text.** The load order's source and the names of
  plugins that were not found went into the report as markup, so a name holding `<` (a
  Linux path can) was read as HTML. Found by a new test mode that ends every answer from
  the engine in markup (`WG_TAINT=1` for `boot.js` and the Editor's tests); the rest of the
  page already escaped what it showed.
- **Opening a page or file on Windows no longer goes through cmd.exe.** `open_in_browser`
  ran `start "" <target>` with `shell=True`, so a target with `&`, `|` or `^` in it (a mod
  folder can have one) broke the command or ran what followed. It now runs `explorer.exe`
  (by full path) with the target as one argument; same handler, no shell.
- **The CI workflows pin every action to a commit** (the latest of each one's current major),
  and the build workflows grant nothing at the workflow level: `contents: write` only on the
  job that attaches the release, `contents: read` elsewhere.
- **tes3 fork: zstd 0.13 -> 0.14 (zstd-safe 7 -> 8), and `paste` (unmaintained) ->
  `pastey`.** Takes effect once the fork is pushed and the lockfiles updated.
- The `assert`s that stated a contract are explicit checks now (`python -O` drops asserts):
  four in the app, four in `tools/gen_tes3_schema.py`.
- **merge_to_master fork: `lending-iterator` dropped**, and with it the unmaintained `paste`
  (through `macro_rules_attribute` 0.1). Its one use, linking a topic's responses pairwise,
  is a `split_at_mut` loop.
- **pyo3 0.26 -> 0.29 and pythonize 0.26 -> 0.29** in the native backend
  (GHSA-36hh-v3qg-5jq4, an out-of-bounds read; GHSA-chgr-c6px-7xpp, a race condition).
- **mio 1.2.3 -> 1.2.4** in the viewer (a use-after-free in Windows named pipes; the viewer
  does not use them, through tokio or otherwise).
- **CI checkouts no longer leave the GitHub token in `.git`** (`persist-credentials: false`;
  no workflow pushes).
- **The container build (`Dockerfile.wraithguard`) runs as an ordinary user**, not root.
- Known and waiting on upstream: glib/gtk 0.18 (Linux GTK3, unmaintained), string_cache 0.9 and
  jsonptr 0.7 all come from Tauri 2, whose newest release still pins them; zstd 0.13 and paste
  come from the tes3 crates (zstd's advisories are for its seekable and prepared-dictionary
  APIs, which tes3 does not use).

## 4.4.1

### Changed

- **Every record list in the Editor comes as bytes**, not JSON: the Object Window, the actor
  list in the dialogue views, the models the place view looks up, and the ids the record
  window offers. The JSON list is the fallback, and a list that fails both ways is said in
  Messages instead of being left empty. The Object Window's lists are asked for again on every
  connect, with a Reload in the table when one does not load.
- **An engine answer that does not read is an error.** It used to be handed on as text, which
  a list then showed as empty; now it is said, with the command and the start of the answer.
  Only the viewer profile and Wraithguard's own answers may be plain text.

### Fixed

- **Loading races in the viewer**: a busy card, a cloud or water texture, a texture bundle or
  a mesh read that finishes after the install was switched or the cache reset can no longer
  overwrite, delete or refill what replaced it. A load that stalls now says what it is waiting
  on (pending bundles and decodes) in the busy card and the Report, which keeps every mesh path.
- **NPC animation clip windowing** is restored: a skeleton keeps only the active clips' keys
  (and one either side), as before the rebase.
- **Skeleton binding keeps a part's alpha and visibility tracks** while it replaces the node's
  own motion (moving and baked skins both tested; carried as a patch to Robin's crate).

## 4.4.0

### Added

- **Cell Preview: pills over the view, a find bar, a side panel you can size, and a
  window that comes back where you left it** (from Gardenfell 18hu). Brightness and
  grass distance sit in pills at the top of the view, with view distance in an interior
  and neighbour rings in an exterior; each icon resets its own. Ctrl+F finds a name
  in the lists (in the Editor, Ctrl+F stays the Editor's own filter). Drag the left
  panel's edge to size it; Settings, "Side panel", puts it back. The window opens at its
  last size and place, maximized if it was, or at the default if that screen is gone.
- **Script Edit warns about what the Construction Set compiles and the game gets
  wrong** (simania.nl's "Script quirks"): a single `=` in a condition (the CS reads it
  as `==`, MWEdit refuses it), `<>` for "not equal" (the game reads it as `<` or `>`),
  a stray `=` after `set ... to`, `<id>->GetDeadCount` (the id goes after; with it in
  front the lines under it are ignored), an unquoted id with a hyphen, an apostrophe or
  a leading digit (`Zurgim_gro-Burug`, `S'Bakha`, `1gr_comp2_wb`), and a chain of 20 or
  more `elseif`s (the game can fail on a late branch). Run over the 1,364 scripts of
  Morrowind, Tribunal and Bloodmoon: only the single `=` turns up there, 79 times.
- **A response's result script with bare LF line ends is warned about**, as Script Edit
  already warns about a script: a line ending in a comment can swallow the next one in
  the game. An edit saved in the Editor stores CRLF.
- **Cell Preview: distant land.** The exteriors past the loaded rings are drawn now,
  out to your install's view distance, instead of the world ending at the edge of the
  loaded cells: their ground, coarser the further it is (a point every 512 units next to
  the rings, then every 1024, then 2048), each point colored as the ground there is (the
  land texture's color times the record's vertex color), and the water going on over
  it to the same distance - the same sea as close by, deep where the seabed is deep; a
  cell with no landscape is open sea over OpenMW's default seabed. Lit and fogged as the land is, loaded after
  the cell so the cell itself is no slower. On when the install draws distant land
  (OpenMW's `[Terrain] distant terrain`, MGE's distant land) and when the viewer cannot
  tell; Preview, Scene, "Distant land" switches it, and the switch is remembered once
  touched.
- **Cell Preview: distant objects.** What stands on the distant land - buildings, rocks,
  trees - is drawn too, as OpenMW's object paging does: each model simplified once (about
  half its triangles next to the rings, a quarter further out, a tenth at the edge), and
  only what is big enough for its distance - near, far and very-far size tiers, each
  drawn to its own band, as MGE XE budgets its distant statics; one simplified copy per
  model, its textures small, with caps on instances and models.
  Actors, grass and markers are left out, as OpenMW leaves them. "Distant objects" in
  Preview, Scene follows Distant land until switched; "Distant simplify" chooses how:
  **plain** keeps the shape first, **texture-aware** keeps more where the texture on the
  surface is busy and where it bends (after Zhao, Jiang & Guo, ISPRS 2022). Loaded after
  the cell and the land, so neither waits for it.
- **Mesh viewer: Draw order, and Optimise.** Under the block tree, how each shape
  draws: vertices shaded per triangle (the vertex cache), bytes read over the vertex
  buffer (the vertex fetch) and overdraw, as the file has them and as they would be. With
  a mesh you can save, "Optimise draw order" queues the reorder as an edit and Save writes
  it: the triangles and vertices in the order a GPU draws fastest, as greatness7's Blender
  exporter writes them (vertex cache, overdraw, then vertex fetch). The picture does not
  change: every triangle keeps its corners, and skin weights, morph targets, every UV set
  and the match groups move with their vertices; no vertex is dropped. A shape already in
  good order (meshoptimizer's passes can make one slightly worse) is left as it is, and
  so is one that cannot be moved whole (a skin partition, skin or morph data shared with
  another shape). Checked on every mesh in a 768-file corpus: 4,432 shapes come back the
  same, 2,150 of them reordered.
- **The Editor's toolbar can run across the top or bottom of the window** (right-click
  it: "Across the top of the window" / "Across the bottom of the window"), as a bar of
  its own instead of floating over the view. The docks it had stay.
- **Script Edit warns about a plugin's script with LF line ends.** It says how many lines
  end in a bare LF instead of CRLF, from the first one; any edit saved in the Editor
  stores CRLF.
- **Every Editor link's answer is pinned in the contract, with an example the tests
  run** (developers). New pins: editScript, editResult, editUses, editTopics,
  editLuaChart, editNewResponse and the four dialogue views; editDialogueFlags' single-flag
  answer is its second shape (`alt`). The 26 links pinned without an example now have one
  (the build, test run, placed and new references, cell copy, replace, topics, leveled
  roll); `$tmp`, `$placed` and `$job` in an example are filled in as the tests run.
- **openmw.cfg is read one way everywhere, by OpenMW's documented rules.** A new shared
  crate (`viewer-shell/ordercore`) is the one reader for the viewer, the Editor and the
  Lua tools, in place of six. It follows chained cfgs (`config=`, OpenMW 0.48+) and
  `replace=`, and the `?userdata?`/`?userconfig?` tokens (a Flatpak OpenMW's own folders
  inside its sandbox); a token it cannot know (`?local?`, `?global?`) is a connect
  warning instead of a wrong path.

### Changed

- **Cell Preview's "Preview" section starts open.** It is the heading the other sections
  sit under, and it started closed.
- **Sunshafts, FXAA and depth of field start on unless the install turns them off.**
  They follow the install's post chain where it has one (as before) and are on where
  it says nothing; each still has its switch in Preview, Effects. Bloom still follows
  the install.
- **The viewer reads only the texture sizes it shows.** With a Texture detail set (512,
  say), a DDS was read whole - a 4K replacer is about 21 MB with its mips - and the levels
  above the detail thrown away: one cell on a large modded install read 1.2 GB of
  textures to show 15 MB, most of its load. Now the header is read first and then only
  the levels kept (a 4096 texture at 512: about a third of a megabyte), from loose files
  and archives alike. A texture with no mips, or one decoded to pixels, is shrunk to the
  detail before it is sent. "The install's own" detail reads everything, as before.
- **The viewer no longer reads every archive into memory.** The 18hu rebase had brought
  in a reader that loaded each BSA whole and kept it; on a large modded setup that was
  gigabytes resident and the cell load slowed with every bundle until it froze in
  "Placing objects". An archive is now opened and read from as needed (on an 800 MB
  archive: 21 s and 804 MB to open before, under a millisecond and 4 MB now).
- **The viewer's page is rebased on Gardenfell 18hu too** (Robin's newest page, without
  its grass tools; every decision in `viewer-shell/R3-LEDGER.md`). What shows:
  - Animated water textures play (flipbooks: Tamriel Rebuilt's and OAAB's water circles).
  - Glowbugs and lamp flares turn to face the camera (billboards).
  - Glow maps on their own UV set draw right (Tamriel Data's bulb mushrooms).
  - A static whose mesh has a `.kf` beside it stands still, as in the game (OpenMW plays
    a `.kf` only for activators, containers, doors, lights and actors).
  - Lights with no mesh light the scene.
  - Shadows: up to five cascades reaching as far as the fog, still objects' shadows
    cached between frames.
  - Hold Shift over a door to see where it leads.
  - Preview, Scene: "Pause rendering when still".
  - Highlight objects draws an outline by default (was the fill), and the Highlight
    texture switch is gone (texture highlighting is always on).
  - The frame cap paces frames evenly; zoom to cursor anchors better at the sky.
  - The connect log reports the load order's merge counts (deleted references kept,
    moves dropped, cells deleted, and so on).
- **The viewer's engine is rebased on Gardenfell 18hu** (Robin Hjelte's newest engine
  crates, vendored unmodified in `viewer-shell/gardenfell` with ten carried patches
  offered back to him). Greatness7's `tes3` crate still reads every plugin and mesh: a
  new crate, `viewer-shell/gardenfell-g7`, converts what it reads into Gardenfell's
  types, so updates to either arrive as a version bump or a copy. Checked both ways:
  768 records in 41 plugins and 851 meshes read the same through either reader, none
  differ. Nothing grass-related came across. Comes with Gardenfell's strict NIF reader,
  its vertex-cache ordering (`triorder`) and its cfg chain reading.

### Fixed

- **The Lua checks find OpenMW's `resources` folder through the whole cfg chain.** A
  `resources=` set in a chained cfg (`config=`) was missed, and every `resources=` line
  was tried rather than the one OpenMW uses; it is now read by the shared openmw.cfg
  reader, as OpenMW reads it.
- **The Object Window no longer sits silently on "0 records".** Its rows now come from
  the engine as bytes (`editor_rows`) built straight from the load order's record index,
  with the JSON list kept only as a second way if that fails. Placed counts are counted
  once per load, across all cores, and kept. The lists are asked for again whenever an
  install is opened, and a list that fails both ways is said in Messages and in the
  table with a Reload button, instead of a timer retrying and giving up quietly.
- **Grass from your `groundcover=` plugins is drawn again.** Since the viewer was rebased
  on Gardenfell 18hu it read only the `content=` plugins, so the groundcover plugins never
  loaded and no grass showed. They load after the content plugins again, as OpenMW loads
  them, and their grass is drawn and editable as before. (Wraithguard still never
  generates grass.)
- **The viewer's link to Wraithguard survives a low-memory moment.** When Windows ran
  short of memory, the local server the viewer talks to (the Editor, a mesh's Save) hit a
  socket error (WinError 10055) and stopped for good, and the viewer's requests went
  unanswered until Wraithguard was restarted. It now logs the error and serves again.
- **Start scripts (SSCR) open in the Editor.** Opening one from the Object Window said
  it was "not a record any plugin of this load order defines": the list names a start
  script by the script it starts, as OpenMW does, and Wraithguard looked it up by its
  DATA string, which OpenMW never reads. Wraithguard now keys it as OpenMW does, in the
  Editor and in the conflict scan (two mods starting the same script are one record).
- **The Object Window's selected row stays in its columns.** A style brought in with the
  18hu rebase, meant for a list this page does not have, turned any selected row into a
  flex row: its values bunched into the first column and pushed the rest aside. The
  same applied to the other Editor tables and the mesh viewer's block tree.
- **Body parts have a preview in the Object Window.** The hover card and the selection
  card were blank for body parts (the record window showed the mesh): the list took a
  model only from things that can be placed, which a body part is not.
- **The viewer's "supplied by" list names the file it draws.** For a texture whose mod
  ships both spellings, or archives holding different spellings, or one found without
  the `textures/` prefix, the list's winner could be a different file from the one drawn
  (or the list was empty). The list is now the resolver's own walk.
- **An id defined as two object types draws as the one OpenMW places.** If one plugin
  makes `x` a weapon and a later one a misc item, OpenMW keeps both and places the
  weapon: the type is decided by the record tag (in effect its last letter: WEAP over
  MISC, NPC_ over everything), not by load order. The viewer drew the later plugin's
  type; it now draws the placed one, and the Object Window lists the id under both
  types (the reference count under the placed one). The rule is in `ordercore::records`,
  checked by shared cases (`tests/fixtures/record_cases.json`).
- **A new object may not take another object type's id.** Insert and Duplicate refused
  only an id the same type had, so a misc item could be made with a weapon's id: the
  Construction Set flags that ("Matching IDs") and Morrowind.exe will not load it. The
  Editor now refuses it and names the type that has the id.
- **A deleted record is gone.** The Object Window still listed a record a later plugin
  deleted, with the deleting plugin among its definitions, and the Editor opened the
  deleted version. A deletion now takes the record out, as OpenMW does; a plugin after
  it may define it again.
- **A cfg written with spaces round `=` (`data = ...`) connects.** The viewer said it
  had no usable data folders, and ignored `content = ...` lines.
- **`data-local` overrides every `data=` folder, wherever it is written.** The viewer
  ranked it by its line, so with it at the top (as OpenMW's own cfg has it) every mod
  folder overrode it.
- **The Editor sees groundcover plugins' records**, as the viewer draws them.
- **A quoted data folder with text after the closing quote is read** (the text is
  ignored, as OpenMW does), and `CONTENT=` is no longer read as a content line by the Lua
  panel alone (OpenMW's option names are lower case).

- **Scripts saved from the Editor have CRLF line ends.** Script Edit's text box gives
  back bare LF, and the script was stored that way. The CS writes CRLF, and scripts saved
  with LF have broken in the game (a line ending in a comment took the next line with
  it). A script's text and a response's result script now always go into the pool as
  CRLF; typing the same text back is no change.
- **The Object Window fills on a slow load.** A tab opened before the engine had read
  the load order's records (a busy machine, a big load order) stayed empty; it now asks
  again until they are there.

## 4.3.0

### Added

- **Workflow in the Editor:**
  - Prefabs: the selection kept under a name (the Q menu, or Ctrl+Shift+P) - each
    record, its place from the group's middle, its turn and size - and placed anywhere
    with its middle under the pointer, as one change (in an exterior, each object in the
    square it lands in).
  - New cells from nothing (the Cell View's right-click): a blank interior under a name,
    or an exterior square no plugin has; references can be placed in either.
  - The dialogue condition editor: a response's conditions as rows - type, function,
    comparison from lists, the id offered from the load order, the value - saved as the
    record holds them; "Who can say this" lists the NPCs its speaker and id conditions
    let say it, and names what depends on the game (the cell, functions, variables).
  - Script Edit: functions, keywords, globals and the load order's ids completed
    (Ctrl+Space, or as a word is typed); Ctrl+click a word to open what it names; every
    script naming the word at the cursor.
  - A leveled list rolled at a chosen level (its dialog): the chance of each item or
    creature, and of nothing, with lists inside it rolled too - the game's rules
    ("calculate from all levels", chance none).
  - Search everything (Ctrl+Shift+F, the toolbar's Search all): text in any field of any
    record type, and replaced in the fields checked as one change; ids are left to
    Search & Replace, which repoints what names them.
- **Editing more at once in the Editor:**
  - The Object Window picks several rows (Ctrl+click, Shift+click for a run); right-click
    sets one field on all of them, as one change (one Ctrl+Z puts them all back). A cell
    of the table that shows a field as it is (a name, a script, a weight, a value...) is
    edited in place with a double-click - on every selected row when it is one of them.
  - Transform by numbers (Ctrl+T, or the Q menu): move by, turn by (about the world's
    axes, about the middle of a group - the group keeps its shape) and scale by (about
    the middle) for one object or several, sent as one change; snap position, rotation
    or scale to the last one Ctrl+clicked.
  - Selection sets: Ctrl+1..9 keeps the selection, 1..9 selects it again and frames it.
    H hides the selection, Shift+H shows only it (again: everything), C frames the
    selection (the middle of several).
  - A field naming a record (script, race, class, faction, body part, sound, region,
    a response's speaker, a key, an owner...) offers that type's ids as it is typed, and
    a record dragged from the Object Window onto a field fills it - refused, and said,
    when the field names another type.
  - Saved searches (the ★ beside the Object Window's filter, as OpenMW-CS's named
    filters): a search kept under a name with its tab and "All fields", run again in one
    click.
- **Verify** (the Editor toolbar's Verify, Ctrl+Shift+V): what the patch carries,
  checked as it would be written, in a table filtered by check whose rows open the
  record. It finds fields naming records that no plugin defines and the patch does not
  make (scripts, races, classes, factions, body parts, spells, inventory items, leveled
  list entries, sounds, regions, a response's speaker), leveled lists with empty entries
  or none, changed scripts that do not compile, responses whose place in their topic
  names no response, and path grids with points on top of each other, points no link
  reaches, or links to missing points. The button counts the errors. Also, OpenMW-CS's
  categories, on the records the patch carries: journals (more than one quest name, an
  index used twice, a stage with no text); exterior path grid points under the land;
  placed references naming objects nothing defines; an item whose enchantment costs more
  than it carries (enchantment points x `fEnchantmentMult`) or an enchantment costing
  more than its charge; names and descriptions missing; a class's or faction's attribute
  or skill listed twice; a race's height and weight; region weather chances not adding
  up to 100; spells, enchantments and potions with no effects; a game setting whose
  value is not the type its name says; body part meshes, sounds, birthsign images and
  magic effect icons in no data folder or archive; AI package targets and cells, travel
  destinations and dialogue filters naming nothing; and the globals every game needs.
- **Test in OpenMW** (the Editor toolbar's Test in OpenMW, Ctrl+F5): the pool written to
  a scratch plugin - the pool itself is kept - and OpenMW started on it with the player's
  own configuration, past the main menu, in the cell on screen (an interior by name, an
  exterior by its grid). What OpenMW prints goes to the Messages panel while it runs.
  When OpenMW is not found it asks where it is, and remembers; the right-click chooses
  another. **Launch setups** (the right-click's "Launch setups...", as OpenMW-CS's debug
  profiles): named sets of content files loaded before the test plugin and console
  commands run once the game is in the cell; the right-click picks the one tests use.
- **The Editor keeps in step with the pool:** a change made elsewhere - in the Patch
  Builder, by an undo - shows in the Editor within a couple of seconds: the Object
  Window's marks, the Cell View, the Pending list, the render window's changes, and the
  open record, reference, topic and path grid. A dialog with a field being typed in is
  not redrawn under the cursor; it says "changed elsewhere" instead.
- **Messages panel** (the Editor toolbar's Messages, Ctrl+Shift+M): every result,
  warning and error a toast showed, kept after the toast goes, with the page's own
  uncaught errors - a dockable log filtered by kind and text, copied as text for a bug
  report, cleared. The button counts in red the errors not seen yet.
- **One undo history for the whole Editor** (Ctrl+Z / Ctrl+Y, the toolbar's Undo and
  Redo): Wraithguard keeps it at the patch pool, so a field typed in a record, a moved,
  placed or deleted reference, a path grid, a moved dialogue response and a copied cell
  are all undone in the order they were made, up to 200 steps. The open record,
  reference, topic and path grid are read again after each step, a toast names what it
  touched, and the buttons grey out when there is nothing to undo or redo. The journal
  follows, so a crash after an undo does not bring the change back.
- **The Editor's windows are tested in the repository** (`viewer-shell/ui/tests/editor/`):
  the Object Window, the Build list, dialogue, menus, the navmesh, path grids and undo,
  run in jsdom against one stand-in for the engine and Wraithguard, by
  `build_and_check_rust.ps1 -Pages` and CI. A contract file between the page and
  Wraithguard (each link's request keys and answer keys) is checked from both sides:
  against the handlers and their real answers in pytest, and against every request the
  page makes and every stand-in answer in the page tests.
- **Search & Replace in the current cell:** the Use Report's "In this cell" beside
  "Replace with" turns only the references placed in the cell on screen into the other
  record (an exterior's: the one under the view's pivot), and no record's fields change.
  Either way, the references the patch itself places follow too.
- **Copy a whole interior** (the Cell View's right-click, "Make a copy as..."): a new
  cell of the patch's own, with every reference as the load order resolves it - every
  plugin's merged, deleted ones left out, the pool's changes and the patch's own new
  references included - placed anew, and its path grid under the new name. An exterior
  is a grid square and is not copied.
- **The navmesh against the plugins:** a navmesh tile built from what the plugins no
  longer have is framed in red, with what changed in the overlay's note. navmeshtool
  keeps everything each tile was built from in `navmesh.db`, and all of it is compared:
  its collision objects (moved, removed, or placed since); every land height it used
  against the loaded cell's own, vertex for vertex; a cell it took as flat (no LAND)
  that has land now, or the other way round; and an interior's water level. When too
  little of what the tiles were built from is drawn to compare, it says so instead.
- **Door links on the navmesh:** the links OpenMW adds through teleport doors as it
  plays (they are not in `navmesh.db`) drawn as arcs from each door to where it leads.
- **Path grid points from the navmesh, one for one** (right-click the toolbar's Path
  grid): a point for each walkable polygon of the navmesh (the overlay's actor size)
  whose middle is in the cell on screen, and a link for each pair of polygons the mesh
  joins - inside a tile from Recast's own neighbour record, across tiles where portal
  edges overlap along their shared border, as the navigator joins them. Nothing is
  sampled or thinned. Replaces the cell's grid; Ctrl+Z puts it back.
- **Search every field in the Object Window** ("All fields" beside the filter), as
  CSSE's filter does: the records of the tab whose fields match - the pool's typed
  values and the patch's own records included - with what matched in a column of its
  own. Words must all match: `text` (any field), `path:text` (a field by path, e.g.
  `script:` or `data.weight:5`), `path=value`, `path!=value`, `path>n`, `path<n`,
  `path>=n`, `path<=n`; lists are matched by their entries; quote a phrase.
- **Drag a dialogue response to reorder it** (the Dialogue window, not journals): let go
  on the upper half of a row to put it before that one, the lower half after. Queued as
  the response's `prev_id` (and `next_id`), which is how the engine moves a response a
  later plugin re-places; the topic redraws in the order the engine will read it.
- **An Ownership column in the Cell View's references**, as the Construction Set has it:
  the NPC, or the faction and rank, from the plugin that last changed each reference.
- **Flowcharts and call graphs from the Editor's Lua panel:** each script has
  "Flowchart" (the whole script, or one of its functions, from a list) and "Calls",
  opened in Wraithguard's chart window, as the Conflicts window's Lua view has them.

- **An MWScript compiler, in Rust** (`native/src/mwscript/`): script source to the
  bytecode Morrowind.exe runs (`SCDT`), with its locals (`SCVR`) and header (`SCHD`). A
  port of MWEdit's table-driven compiler (MIT), its grammar and function table generated
  from MWEdit's source by `tools/gen_mwscript_compiler.py`. Names resolve against the load
  order read with the tes3 crate (globals in their own case, object IDs, other scripts'
  locals for `id.variable`), with the patch pool's own records laid over it. It writes the
  same bytes as MWEdit for all 34 scripts of MWEdit's compiler test plugin, which the tests
  carry (`tests/fixtures/mwedit/`; `cargo test` and pytest both check it). The same port
  in Python (`wraithguard/mwscript/compiler.py`) is the reference the Rust one is held to
  and the fallback when the native module is not built.

  **In the editor's Script Edit window** the text is compiled as it is checked (the
  compiler's errors and warnings beside the checks), and saving a text that compiles
  queues its bytecode, locals and header with it, so the patch carries a script
  Morrowind.exe runs too, not only OpenMW. Without the Rust backend the text alone is
  saved, and the window says so.

  Since then:
  - **Extended functions (MWSE / MW-Enhanced):** MWEdit's own list is built in, and a
    `customfunctions.dat` beside the game or a data folder (the MWSE updater's) replaces
    it; `xAddItem` and the rest compile as MWEdit compiles them, in Rust and in Python.
  - **Dialogue results are compiled for their errors** in the response dialog, against the
    speaker's script's locals (a result reads and sets them by bare name); Morrowind
    compiles a result when it fires, so nothing is stored.
  - **Search & Replace changes scripts too:** a script's text and a response's result that
    name the record as a word (bare or quoted, not in a comment) are changed, and each
    script recompiled as it is queued; the Use Report counts results naming an id.
  - **A script's flowchart:** "Flowchart" in the Script Edit window opens its control flow
    (ifs, whiles, returns) in Wraithguard's chart window, as the Lua window draws a Lua
    function's.
  - **The Script Edit window's checks run in Rust** (`native/src/mwscript/check.rs`; the
    Python module stays as the fallback and is held to it, message for message).
- **The editor's Q menu and Layers, checked against CSSE's documentation:** Alt-drag puts
  the selected object on the surface under the pointer, its chosen axis (the Q menu's,
  +Z by default) turned out of it; Shift-drag turns about the world's axes by default (or
  the object's own, from the Q menu); the Q menu also resets rotation and scale, restores
  hidden references, hides the landscape, and sets or clears QuickStart (the cell and view
  the viewer opens on when launched without one). Layers are numbered, Ctrl+Shift+1-9
  showing or hiding the first nine. CSSE's layer tint is not here yet.
- **Several objects at once in the editor:** Ctrl+click picks them (Esc lets them go),
  and Q on them is CSSE's: align position, rotation or scale to the last picked, randomize
  rotation, scale or position, reset, drop each to the ground, hide.
- **Layer tints:** a layer's objects drawn in a color of its own (the Layers panel's
  color box), as CSSE's layers are.
- **Cyan's `global_env_def`:** a Teal mod's `tlconfig.lua` naming a module of globals is
  read, and its globals are known to every file of the mod when it is checked.
- **Game controller switch:** Settings' "Game controller" (on by default, kept in the
  viewer profile); run from Steam, a pad's cursor mode stays off and the Deck's trackpad
  is the cursor.
- **OpenMW's Lua script lists in a patch:** a LUAL record carried into the patch (whole,
  or its scripts taken from another plugin) has its per-reference entries (LUAI) and the
  references inside its Lua data (LUAD) renumbered for the patch's master list, by the
  Rust backend (merge_to_master's walker); without it, such a record is refused rather
  than written pointing at other objects.
- **The Lua checks run in Rust:** the tokenizer, the parser (Teal mode included) and the
  per-script checks (handlers, contexts, per-frame loops and garbage, the sandbox) are
  `viewer-shell/luacore/src/{lexer,parser,analysis}.rs`; the Python ones stay as the fallback and
  the reference they are held to, token, node and finding alike. The rest of the Lua side
  followed: `.omwscripts` parsing and the load-order scan (VFS lookups, LUAL records, the
  scripts read and analysed on threads, the cross-script checks) are `scan.rs` and
  `omwscripts.rs`; Teal's diagnostics mapped to findings (difflib's close matches ported
  block for block), `tlconfig.lua` reading and finding the install or `teal_declarations`
  are `findings.rs`, and the Teal check and that mapping run in one pass, so the
  declared types' members cross into Rust once rather than per script; the report text is
  `report.rs`; the flowcharts and call graphs (Lua's, and the Mermaid writer MWScript's
  flowchart shares) are `mermaid.rs`. Each Python function keeps its API and a `_py`
  fallback, and tests hold the two to each other. Still Python: reading the cfg's
  `data=`/`content=` lines and unpacking scripts from BSAs (glue that keeps paths in the
  form the rest of the toolkit uses).
- **The Object Window and record dialogs as the Construction Set has them:**
  - Each record type's tab has its own columns (Wraithguard reads them:
    `wraithguard/patch/columns.py`, `editColumns`) - a lockpick's uses and quality, a
    weapon's type, damage, speed and reach, an NPC's level, race, class, faction and
    flags, a container's organic and respawn flags and item list, a leveled list's
    entries, a spell's cost and range - with Count, Model, Defined in, Persists, Blocked
    and Modified around them, and the type's icon on every row. Without Wraithguard the
    engine's columns stay.
  - The Cell View has the CS's columns - cell name, grid, reference count, pathgrid -
    sortable, and "Modified only"; the reference list marks each object's type.
  - The record dialog opens on the type's CS form (`53_wg_record_forms.js`): the fields
    laid out as the CS lays them, flags as checkboxes (References persist, Blocked,
    Female, Essential, Organic, Silver...), a weapon's damage as a Minimum/Maximum grid, a
    light's color with a picker and its flicker as one choice, a book's text in its own
    pane, the art file turning and the inventory image beside them, "…" by a script to open
    it. Every field is still there below, folded ("All fields").
- **A dialogue result with a `Choice` no longer fails its check:** a function on a later
  line (a `StartScript` after the `Choice`) was refused as "called from within another
  function" - MWEdit leaves the Choice call open past its line; the CS does not, and now
  neither do the compilers (Python and Rust).
- **Dialogue, seen four more ways** (the Dialogue window's List / Flow / Map / Flags / In
  game; `wraithguard/patch/dialogue_graph.py`, `viewer-shell/ui/src/52_wg_dialogue_views.js`):
  - *Flow*: a topic's responses in the order the engine tries them, each falling through
    to the next ("else"), with its conditions in words, its text with the words the game
    hyperlinks, and chips for what its result script does (AddTopic, journal stages,
    variables set, items, Goodbye). A response offering a `Choice` holds, under each
    option, the responses that answer it - the tree inside the topic, nested. The topics
    that lead to it and that it leads to head the view.
  - *Map*: the topics around one, drawn - AddTopic and hyperlink arrows in and out, the
    quests it advances, the variables it sets and the topics that test them (trees linked
    through shared flags, not through each other); one or two steps out; click to
    recentre, double-click for the flow.
  - *Flags*: the blackboard - every variable, quest, item and death count the dialogue
    writes or tests, who writes it and who reads it; set-but-never-tested and
    tested-but-never-set marked.
  - *In game*: the game's dialogue window, rehearsed - choose an NPC (or creature), and
    their greeting, the topics they answer and the line the engine picks for each (the
    speaker's id, race, class, faction, sex, cell and disposition checked; what only the
    running game knows assumed and listed on the line, or skipped with Strict), with
    hyperlinks and Choice buttons that work, and every line one click from its record.
    The pool's changes to responses are what it says.
- **Object Window and Cell View lists load more:** the foot of a long list has "Show 600
  more" and "Show all", and scrolling to the bottom loads the next page.
- **Land textures preview as their texture**, and only records that can be placed drag
  into the render window.
- **The Construction Set's basics in the Editor:** Snap to Grid (G; the grid size in
  Transform, 16 units by default - drags, Alt-drags onto a surface, drops and pastes land
  on it) and Snap to Angle (Shift+G; 15° steps by default), both on the toolbar too with
  their setting shown; Undo and Redo of changes to placed objects (Ctrl+Z, Ctrl+Y or
  Ctrl+Shift+Z, and toolbar buttons); Ctrl+C / Ctrl+V to place copies under the pointer,
  turned and scaled as the original; Ctrl+D to duplicate; Delete; C to centre the view
  on the selection. Box selection: a left drag off the selected object draws a box, and
  everything placed inside it is selected when you let go (Ctrl or Shift held: added to
  what is selected), lit as the box is drawn, with its count in the corner - then Q aligns,
  randomizes, resets, drops or hides them all. Dragging one of several selected moves them all together (Z: up and down; X or Y: along an axis; on the grid when it is on). The Keys flyout lists them.
- **Editor fixes:** the Keys flyout and the menus' key chips are white and readable; the
  Object Window and Cell View pop out (⤢) into panels over the render window, as big as
  wanted, and back; their columns widen by dragging a heading's edge (a double-click
  fits them again), and a cut-short cell shows its whole text when the pointer rests on
  it. The Lua panel no longer calls Wraithguard's setup "not an OpenMW setup": any cfg
  with `data=`/`content=` lines is OpenMW's, whatever it is named.
- **Build patch, in the viewer's Editor:** the Patch Builder's sister, so the pool is
  written without leaving the viewer (the toolbar's ⚒ Build patch, or Pending's "Build
  patch…"). It shows what the patch will carry by kind, each entry openable and the
  editor's own droppable; where it goes - the last patch, one of the setup's data
  folders, or any file through the system's save dialog; Append or Replace when the file
  is there (said, with a note when a plugin of that name is in the load order); then
  Wraithguard writes it exactly as its Patch Builder does, on a thread of its own, the
  build's report shown as it goes, and the pool is cleared once it is written. After it:
  "Preview it in a new Cell Preview" and the path to copy. The Patch Builder's write is
  now three steps both use (`prepare_patch`, `run_patch`, `finish_patch` in
  `gui/patchwin.py`); the endpoints are `editBuildInfo`, `editBuildCheck`, `editBuild`,
  `editBuildStatus` and `editPreviewPatch` (`gui/editorlink.py`).
- **Record links open in the Editor while it is on:** an id in the inspector or the full
  help (an owner, a key, a trap, an item in a container, a topic) opens that record's
  dialog, with its type's tab in the Object Window and its row selected and previewed - a
  topic in the Dialogue window - rather than Wraithguard's conflict viewer. The type is
  the engine's (`editor_record_tag`), since a link often only guesses it. Outside the
  Editor the links go to the conflict viewer as before, and the record dialog keeps its
  "Conflicts" button for that.
- **The Editor, made easier to work in** (`viewer-shell/ui/src/51_wg_editor_ui.js`):
  - Panels (record dialog, Use Report, Layers, Dialogue, Script Edit, Pending, Lua) move by
    their title bar, fold to it (▾ or a double-click), keep the size they are dragged to,
    and dock: on a column at the right of the render window, or under the Object Window -
    drop one on the window edge, or pick a place from ⧉; drag a docked one out to float it.
  - The Object Window column widens by its edge, shares its height with the Cell View by
    the bar between them, folds a pane by its title, folds to a strip (« ) and changes
    sides (⇄). The record types fold to two rows ("▾ All types"); ↵ wraps long names and
    paths in the lists.
  - A toolbar over the render window: the windows (Pending with its count), what can be
    done to the selected object (record, reference, Use Report, drop, duplicate, hide,
    delete; greyed with nothing selected) and flyouts - Transform (the Alt-drag snap axis,
    world or local turns, the nudge step), View (landscape, hidden objects, layers,
    QuickStart, fold or close every panel, put the layout back) and Keys. Drag its grip
    to float it, double-click to put it back, right-click to dock it at the bottom or
    stand it up, or show icons only.
  - The Q menu has its layer moves and render-window settings in submenus, and shows keys.
  - The record and reference dialogs group their fields in folding sections (General,
    each `data`-style group, Flags, Text, each list; Placement, Door, Ownership, Lock &
    trap, Item, State), remembered per record type, with "Find a field" to filter and
    open what matches. Long text - a book's, a response's, a description, a script - is a
    box that wraps and grows (Ctrl+Enter sends it); fields are named in words, their
    paths in the tooltip.
  - Previews: resting on a record in the Object Window brings up its mesh, turning, with
    what it is and where it comes from; the selected one stays under the list with Open,
    Place and Use Report, and drags into the render window too. A drag carries the
    picture, and a marker shows where the new reference will land, with its cell.
- **Lua scripts in the viewer's Editor:** the plain-Rust Lua code is a crate of its own,
  `viewer-shell/luacore` (lexer, parser, checks, the load-order scan, the API tables per
  release, the docs reader, the findings mapping, report and charts), which `native/`
  takes by path and the viewer's engine uses directly - no Python in between. The
  Editor's Object Window has a **Lua** button: the engine scans the setup's scripts
  through its own overlay (`viewcore::luascan`, the `lua_scan` command), so a script
  packed in a BSA is read where it is and a data folder's place decides which copy runs,
  and lists the findings, most serious first, and the scripts in load order, with the
  report to copy. The API rules are the install's own when its `resources` folder is
  found, OpenMW 0.51's otherwise; the Teal type checks stay in the toolkit's Lua window.
- **Engine handlers and built-in events follow the OpenMW release:** tables for 0.49, 0.50
  and 0.51 from each release's reference, picked by the install's version - a 0.50 setup
  is no longer told `onContentFilesLoaded` exists, a 0.49 one that `ModifyStat` is built
  in.
- **The editor's highlight no longer z-fights an NPC:** the gold copy (and a layer's tint)
  is drawn a hair towards the eye, and a skinned part's copy takes the pose the NPC is
  already in that frame instead of posing the shared buffers again.
- **OpenMW's published Teal declarations** (`teal_declarations`, OpenMW's CI download) are
  used by the Lua window when no install is found but the folder is kept beside it or
  the openmw.cfg; with an install, its own documentation is still read (it is this
  OpenMW's).
- **OpenMW Lua checks** (`wraithguard/lua/`, first part of the TODO's Lua tools; no GUI
  yet - run `python -m wraithguard.lua path\to\openmw.cfg`). Reads every `.omwscripts`
  in the load order, finds each script in the data folders (case-insensitive, later
  folders winning, as OpenMW's VFS does), parses it with a Lua 5.1/LuaJIT parser of
  its own, and reports, against the OpenMW 0.51 API (revision 129):
  - missing `.omwscripts` files and scripts; scripts registered twice; script files
    more than one data folder has, and which one runs;
  - interfaces offered by two scripts that run in the same place (and whether the later
    one extends via `onInterfaceOverride` or replaces), and built-in ones overridden;
  - events sent that no script handles (typos, missing mods);
  - engine handlers a script's flags never call (`onKeyPress` in a GLOBAL script),
    unknown handler names, and `openmw.*` packages required where they do not exist
    (`openmw.nearby` in a global script);
  - per-frame cost: `onUpdate`/`onFrame` on scripts attached to every NPC/creature,
    loops over `nearby.actors`, `world.activeActors`, `*.records`, `cell:getAll()` in
    per-frame handlers (followed into the script's own functions), nested ones, and
    costly calls (`findPath`, `castRenderingRay`, ...). Code under a condition or after
    an early `return` - usually a timer or a mode check - is reported as a note, not a
    warning. Flags may be separated by commas or spaces (`PLAYER NPC: ...`), as mods do.

  **In the GUI: Conflicts window -> "Lua scripts..."** (`gui/luaview.py`): the scripts
  in load order with their flags and finding counts; for the selected one, its source
  with Lua syntax highlighting (the checks' own tokenizer, colored from the log
  panel's theme), its syntax tree (opened on demand; double-click goes to the line),
  and its findings (double-click goes to the line); "Copy report"; and **"Flowchart"**:
  the control flow of the function selected in the tree, or of the whole script
  (`lua/flowchart.py`, the Lua port of `tools/ast_mermaid.py`'s cfg chart), shown in
  the app's HTML window over the loopback server; and **"Call graph"**
  (`lua/callgraph.py`): which of the script's functions calls which, from the
  handlers it returns to OpenMW (`engineHandlers.onUpdate`, `eventHandlers.*`,
  `interface.*`) down - functions named as they are defined (`local function f`,
  `M.f`, `M:f`, functions in table constructors), callbacks counted as part of the
  function they are written in, `self:f()` followed when only one `*.f` matches;
  calls into OpenMW and other modules left out. The chart library (**mermaid.js
  12.1.0**, MIT) ships with the toolkit (`wraithguard/viz/assets/mermaid.min.js`,
  upstream's own build), so charts need no connection.
  **Teal**: the lexer and parser read Teal (`parse(src, teal=True)`) - annotations,
  generics, `record`/`enum`/`interface`/`type` declarations, `as`/`is`, `global`,
  `macroexp`, typed table fields - into the same tree; checked against all 47 `.tl`
  files of the Teal compiler (tl 0.24.8, `tl.tl` included) and Cyan 0.4.1, which all
  parse. The window's **"Teal source"** tab shows (highlighted) the `.tl` a mod ships
  beside the `.lua` that runs.
  **Checked against the setup's own OpenMW** (`lua/openmw_api.py`, `native/src/lua`).
  Every OpenMW install documents its Lua API in its `resources` folder (LDT comments in
  `lua_api/openmw/*.lua`, and the built-in interfaces and `openmw_aux.*` under `vfs/`).
  The Rust backend reads them there - nothing of them ships with the toolkit, so it
  stays MIT - writes Teal declarations from them into a temporary folder, and checks every
  script with the Teal compiler (tl 0.24.8 through htl, embedded: no Lua or luarocks).
  New findings: `API_TYPO` (a key a documented type lacks, close to one it has:
  `self.recrdId` - did you mean `recordId`?), `API_UNDOCUMENTED` / `API_INTERNAL` (notes:
  the docs leave some real members out), `TOO_MANY_ARGS`, `UNKNOWN_GLOBAL`,
  `REQUIRE_NOT_FOUND` (an `openmw.*` package this OpenMW lacks, or a module no data folder
  has), `UNUSED_LOCAL`; for a mod written in Teal (a `.tl` beside the `.lua`) every type
  error (`TEAL`). Plain Lua keeps only what is reliable without types; fewer arguments
  than documented is never reported, since the docs rarely mark optional ones. Packages,
  their contexts and the built-in interfaces follow the install's version. The install
  is found from the cfg's `resources=`, `WG_OPENMW_RESOURCES` or the usual install places;
  `--openmw` names it. With none, the checks that need no API still run against stubs.
  `--teal-declarations DIR` checks against OpenMW's published declarations instead, and
  `--write-teal-declarations DIR` keeps the generated ones for a Teal project. Tried on
  OpenMW 0.51's own 40 built-in scripts: the generated declarations check clean, and the
  only warning left is a real one (an extra `string.format` argument).
  **Garbage and the sandbox.** The per-frame walk (`onUpdate`/`onFrame`, followed into
  the script's own functions) now reports the garbage it makes: a table constructor or a
  closure every frame (a note; a warning inside a loop, where it is one per actor or per
  pass), and strings built or vectors/colors made inside loops (`GC_TABLE`,
  `GC_CLOSURE`, `GC_STRING`, `GC_USERDATA`). OpenMW tracks each script's memory and its
  collector pauses the scripts, so garbage made every frame costs every frame; code under
  a condition (a timer, a mode check) is left out. And what OpenMW's sandbox leaves out
  of Lua is an error, since the script fails there (`SANDBOX`): `collectgarbage` (the
  engine runs the collector; the message says to make less garbage instead),
  `load`/`loadstring`/`dofile`, `setfenv`, `io`, `debug`, `package`, `os.*` but
  `date`/`difftime`/`time`, and assigning into `string`, `math` and the other read-only
  packages - from OpenMW 0.51's `components/lua/luastate.cpp`. The Teal check now shares
  the scripts out over threads, a Lua state each (45 scripts: 3.2 s to 1.4 s on 4 cores).
  Scripts that `.omwaddon` files register in LUAL records are read too, in load order
  (`lua/lual.py`, the layout of OpenMW's `luascripts.cpp`). Not read: scripts packed in
  BSAs - the report says so.

- **The viewer's Editor mode: a Construction Set beside the render window** (Editor in
  the viewer's topbar, or `--editor`). A mode of its own, not the Cell Preview's
  settings: the **Object Window** - every record of the load order by type, filtered
  (Ctrl+F) and sorted by id, name, model, the plugins defining it and how many are placed,
  the ones with changes waiting marked green as the CSSE marks them; the **Cell View** -
  every cell and the references in the selected one (double-click a cell to open it, a
  reference to go to it, framed and selected); and a **dialog per record** with each field
  and an input fitting it (checkbox, list, number, text; ids and the like locked),
  "Show in world", "Conflicts" and revert. The inspector gets **Edit record (F2)** for the
  object clicked. Changes go to **Wraithguard's patch pool** - the queue the conflict
  viewer fills - as typed values on the winning record, are listed under **Pending**, and
  are reviewed and written in the Patch Builder ("Review and write in Wraithguard"), so
  the patch writer that is tested already writes them. Records no conflict lists write too
  (the pool now takes a base plugin from the editor). The record lists come from the
  viewer's engine (`editor_tags`, `editor_records`, `editor_cell_refs`); records and
  changes from Wraithguard over the loopback links (`gui/editorlink.py`,
  `wraithguard/patch/editor.py`), which touches the pool only on its Tk thread. Opened
  without Wraithguard it browses, and says editing needs it. References (moving them, the
  reference dialog) come next: see the TODO.
- **Changed references are written the way the engine merges cells**
  (`wraithguard/patch/refedit.py`, for the Editor's reference editing). From greatness7's
  merge_to_master, which implements the engine's rule: a cell's references are keyed by
  the file that created them (its position in *each plugin's own* master list) and their
  index, and a later plugin's CELL record is merged in - its references added by key,
  every other reference left alone. So the patch carries a CELL record with the winning
  cell's own fields and only the changed references, each as the load order resolves it
  with the change applied, keyed for the patch's masters; not the cell's whole reference
  list, which would re-assert every reference that version lists. Checked by writing such
  a patch and merging the load order with merge_to_master itself (embedded in the
  backend): the changed reference changes, the cell's other references and fields do not.
- **Changed references go through the patch pool and the Patch Builder.** A reference
  edit (the cell, the file that created the reference, its index, the changes) is a kind
  of its own in the pool, journalled with the rest and listed in the Patch Builder by cell,
  where it can be removed; writing the patch builds each cell's record from its changed
  references, added into the cell's record when the patch carries that cell anyway
  (whole, merged, or from the build it appends to). The Patch Builder no longer needs a
  conflict scan first: it reads the plugins of the current load order itself.
- **The Editor's reference dialog, drawn live.** Right-click a reference in the Cell View
  (Shift: its base record), or "Edit reference" (F3) in the inspector, for one placed
  object: position and rotation (in degrees) with nudge buttons (Shift: eight times as
  far), scale, deleted, owner, faction and rank, lock level, key, trap, soul, charge,
  health and count. Wraithguard reads the cell from every plugin that has it, shows the
  reference as the load order resolves it and which plugins changed it, and queues the
  changes in the patch pool (`editRef`, `editRefSet`, `editRefRevert`); a value cleared
  leaves the field out of the written reference. The render window draws every pending
  change in place - moved, turned, scaled, deleted objects - over the cell as loaded, the
  camera kept, and drops back when a change is reverted. The engine's `ori` and
  `editor_cell_refs` now say the cell's record key and the plugins with a CELL record for
  it, which is what the dialog asks Wraithguard with.
- **The Editor moves objects in the render window, as the Construction Set does.** With
  an object selected, drag it (left button) across the ground plane at its height; hold Z
  to lift or lower it, X or Y to keep to that axis; Shift-drag turns it about Z (or about
  X or Y, held); F drops it onto the ground or the object under it, its lowest point on
  the surface. A gold copy follows the pointer, and the move goes to the patch pool on
  release - drawn in place and listed with the rest. A press anywhere else, or a still
  click, does what it did.
- **A door's destination in the reference dialog**: whether it teleports, the cell (empty
  for the exterior, with the interiors to choose from), where the player lands and which
  way they face; "From the view" takes the view's pivot and direction in the cell on
  screen, "Go there" opens it. Written as DODT, with DNAM only for an interior.
- **New references: place a record from the Editor's Object Window.** Drag a row into the
  render window (it lands on the surface under the pointer) or right-click it (at the
  view's pivot). The reference is the patch's own - written `(0, n)`, numbered on from the
  highest the patch carries, an earlier build's included, into the cell's record (made
  from the winning version's fields when the patch has none), with the plugin defining
  the object a master; actors are placed persistent. It opens in the reference dialog,
  moves and turns like any other, is drawn in place, journalled, listed in the Patch
  Builder ("add") and the pending list, and "Remove from the patch" takes it out. Changing
  a reference the patch itself made in an earlier build keeps it `(0, n)` too, and the
  patch is never its own master.
- **Moving an exterior reference into the next cell** sets its `moved_cell` (it stays in
  its own cell's record, as merge_to_master moves one), and moving it back clears it; a
  new reference moves to the cell it now stands in.
- **New records and deleting, in the Editor's record dialog.** "Make a copy as" makes a
  copy of the record under a new id, the patch's own: listed in the Object Window with
  the load order's records (and placed from there like them), changed in its dialog,
  journalled, written by the patch with the plugin it came from a master, and "Remove
  from the patch" takes it out. A taken id (in any plugin, or the patch), one over 31
  bytes, and types whose identity is not their id or that name themselves (cells,
  dialogue, scripts, game settings) are refused. "Delete record" marks a record deleted
  the way the Construction Set does, with its DELETED flag; "Undelete" takes it off.
- **The Use Report, in the Editor's record dialog.** Every record of the load order that
  names the record - leveled lists, inventories, spell lists, enchantments, sounds,
  dialogue filters, scripts (as a word in their text) - and every cell it is placed in,
  with the plugin each is in; a use in a version a later plugin overrides is greyed. A
  record opens in the dialog, a cell in the render window. The scan is the Rust backend's
  (`native/src/uses.rs`, on greatness7's tes3 crate): each plugin mapped and parsed only
  when its bytes hold the id - most of a load order is passed over at the speed of a byte
  scan - on threads, with which version wins told from the files' record framing.
- **List fields are edited in the record dialog**: an inventory, a spell list, a leveled
  list's entries, AI packages - a table with a row per entry (a column per value of a row,
  an entry's JSON for a group), Add and ×. Wraithguard checks each entry against the shape
  of the first (`[count, id]` stays a count and an id).
- **Search & Replace, from the Use Report.** "Replace with" another record's id
  repoints every live use - the field of each using record that names it (a leveled list,
  an inventory, a spell list...) - to the other record, and every reference placing it
  becomes the other (its key kept, so the engine merges it as the same reference with
  another object), queued in the patch pool; the scripts naming it are counted and left.
- **The Q menu and Layers, in the Editor's render window.** Q on the selected object:
  edit its reference or record, its Use Report, drop it to the ground, duplicate it (a new
  reference of the same record beside it), delete it, hide it, or move it to a layer.
  Layers ("Layers" in the dock) are named groups of references shown or hidden in the
  render window - a view kept in this viewer, never written to the patch.
- **The Script Edit window, from a script's record dialog.** The source in an editor,
  checked as it is typed (`wraithguard/mwscript/check.py`): the `begin`/`end` frame and a
  `begin` name that is not the script's, `if`/`while` blocks out of balance, variables
  declared twice, `set` on a name that is neither a local nor one of the load order's
  globals, and statements starting with a function the game does not have (the opcode
  table); a finding selects its line. The compiled listing beside it, and "Save to the
  patch". The toolkit writes no bytecode, and the window says what that means: OpenMW
  compiles the text, Morrowind.exe runs the compiled data the record carries.
- **The patch as the Editor's active file**: "Patch only" narrows the Object Window to the
  records the patch changes or makes, each tab counts its changed records, and the Cell
  View marks the cells whose references the patch changes or adds.
- **NPCs, creatures and spawn points placed new are drawn** at once: the viewer asks the
  engine (`editor_actors`) for what draws objects it has not seen placed, as a cell
  carries it.
- **The dialogue window, in the Editor ("Dialogue" in the dock).** Every topic of the load
  order by kind (topics, greetings, persuasion, voice, journals) with a filter, and a
  topic's responses in the order the engine reads them - who says each, the text, the
  plugin whose version wins, and a response whose predecessor is missing (so it is read
  last) marked. A response opens in the record dialog; its changes are written inside its
  topic.
- **"New" in the Editor's Object Window**: a blank record of the tab's type under the id
  typed - every field at the type's default, a script a bare `begin`/`end` - made by the
  patch and opened in the record dialog.
- **Group entries in list fields are a table of fields**: a dialogue condition, an AI
  package - a column per field, with names; each entry is checked against an existing
  one of the same kind (a travel package against a travel package).
- **A reference another mod moved into the cell is edited where its record is**: the
  Editor finds it in the cell it stands in and changes it in the cell it left, its key
  kept and its `moved_cell` following it.
- **New dialogue responses, placed where they go.** In the dialogue window, "+" on a
  response adds one after it, "Add at top" one first: the patch's own response, its
  `prev_id` naming the one it follows (which is how the engine places a response it has
  not seen, the patch loading last), its `next_id` the one that followed, written inside
  its topic. It opens in the record dialog and shows in its place in the topic.
- **"Rename to" in the record dialog**: a copy under the new id, then every live use -
  fields and placed references - repointed to it, saying how many moved and which scripts
  still name the old id; the original stays, for whatever still names it.
- **Journals in the dialogue window**: a quest's stages by index under the quest's name,
  its name, finishing and restarting stages marked.
- **Scripts can be copied under a new id** ("Make a copy as"): the copy's `begin` line
  names it.
- **The Lua scripts window's "OpenMW install..."**: the install whose Lua API scripts are
  checked against, when the one found on its own is not it - kept in the settings, and
  checked to have `resources/lua_api/openmw` before it is taken.
- **Lua: a Teal project's own modules resolve.** A mod built with Cyan ships a
  `tlconfig.lua`; its `source_dir` and `include_dir` folders are where the Teal check looks
  for that mod's requires and declarations.
- **Lua: `openmw.interfaces` is typed from the install.** Each built-in interface the
  install documents (AI, Camera, ...) is its documented type, so a misspelt member of one
  is found; any other name - a mod's interface, or one looked up by a variable - is open.
- **Lua: scripts held in archives are scanned.** OpenMW reads Lua scripts out of the
  `fallback-archive=` archives too, under every loose file; their `scripts/` files are
  taken out (cached while the archive is unchanged) and read and checked like loose ones,
  a loose file overriding the archive's.
- **Lua: LUAL records are read by the Rust backend** (the tes3 crate's
  `ScriptConfigList`, only LUAL records parsed), with the Python reader kept for a build
  without it. The backend can also write an archive (`bsa_bytes`).
- **"Copy topic as" in the dialogue window**: a topic and its responses, in the order
  the engine reads them, under a new name - the patch's own topic and responses, with new
  ids linked to each other, the plugins they came from kept as masters.
- **The patch pool survives a crash.** Every decision in it - whole records, fields taken
  from a plugin, typed values - is journalled as it is made
  (`wraithguard_patch_journal.json` beside the settings) and brought back the next time
  Wraithguard starts, with a status line saying how many; writing the patch clears it. A
  viewer that runs out of memory, or a Wraithguard that crashes, loses no work.

- **OpenMW's navmesh in the cell viewer** (Tools > Overlays > Navmesh): the navigation
  mesh `openmw-navmeshtool` (or the game) keeps in `navmesh.db`, drawn over the loaded
  cells - where actors walk (green), swim (blue), open doors (orange), and the path grid
  links the navigator was given (purple) - one actor size at a time (OpenMW builds a mesh
  per collision box). The file is found beside the setup's openmw.cfg, through a
  `user-data=` line in it, or in OpenMW's user data folder (beside openmw.cfg on Windows,
  `~/.local/share/openmw` on Linux, a Flatpak's own); "navmesh.db..." picks another.
  Read by the viewer's engine (`viewcore/src/navmesh.rs`), written from the file's
  layout, not from OpenMW's GPL-3 code: SQLite through rusqlite (MIT, SQLite bundled, a
  new dependency), and its own LZ4 block decoder.
- **Path grid editing in the Editor** (toolbar: Path grid): the loaded cells' path grids
  drawn with their links and edited in the render window - click to select, drag to move
  (Z: up and down, Alt: onto the surface, the grid snap kept), Shift+click the ground for
  a new point linked to the selected one, Ctrl+click to link or unlink, J / U, Delete,
  undo and redo. Each change queues the cell's whole PGRD in the patch pool (journalled);
  a cell without one gets the patch's own. With the navmesh overlay on, the grid can be
  placed by what the navigator built.

- **The inspector and the full help can be switched off in the Editor** (toolbar: ORI,
  Full help; View menu; I / Shift+I): picking still selects, only the panels stay out of
  the way. Remembered with the Editor's other settings.

- **Deleting from the Editor's Build patch window**: rows select (click, Ctrl+click,
  Shift+click for a run, Ctrl+A), and Delete or "Delete selected" takes them out of the
  pool. Every row has its own ✕ now, whole records taken from a plugin included. Delete
  there acts on the list, not on the object selected in the render window.

- **Armor's weight class in the Editor**: a Class column (Light, Medium, Heavy) in the
  Object Window's Armor tab, and a Weight class line in the armor form that follows the
  weight and slot as they are typed, with the limits beside it. Worked out as the game
  does - the slot's base weight setting (`iHelmWeight`, `iCuirassWeight`...; bracers use
  `iGauntletWeight`) times `fLightMaxMod` or `fMedMaxMod` - from the load order's GMSTs,
  Morrowind's values where none sets them (`wraithguard/patch/armor.py`).

- **Folder walks and byte compares in Rust** (`native/src/fsio.rs`, `wraithguard/fsio.py`):
  the resource-conflict scan's walk of every data folder, its check of which re-shipped
  files are identical, the mesh reader's loose-file index and the texture index now run
  in the backend on a few threads with Python released - one list of names per folder
  crosses back instead of a Python object per directory entry, and identical files are
  compared side by side and given up on at the first differing byte rather than hashed
  whole. Without the backend built, the same answers come from `os.walk` (tests hold the
  two together). One difference: a symlinked or junctioned folder inside a data folder
  is followed (once; loops are caught), where `os.walk` followed junctions only.
  Since then, the rest of the file work too:
  - **Mesh content digests** (the mesh analyser's cache keys) are BLAKE2b-128 in Rust,
    written from RFC 7693 and checked against Python's `hashlib`, so the digests - and
    every cache keyed on them - are the same either way.
  - **The subset sort's scan for mod folders** (`--scan`) walks in Rust, stopping at each
    folder that holds an asset folder or a plugin as before.
  - **Lua scripts packed in archives** are written out for the scan by the backend
    (`bsa_extract`, a name that would climb out of the folder skipped), and whether an
    archive held any is read from the count kept beside them instead of a walk.

### Changed

- **The Editor's page code split by window:** `50_wg_editor.js` keeps the Editor's
  state, links and dock; each window (Object Window, Cell View, record and reference
  dialogs, moving, the Q menu and layers, placing, Dialogue, Script Edit, Lua, Use
  Report, Build patch, keys) is a `50_wg_editor_*.js` part of its own, in `ui/ORDER`.
  Nothing it does changed.
- **A build branch builds Windows too.** `build-windows.yml` now runs on a push to a
  branch under `build/` as the Linux, macOS and Flatpak builds already did, uploading the
  binary as an artifact and attaching nothing, so one test push gives a binary for every
  OS. Release builds (`v*` tags) are unchanged.

### Fixed

- **Path grid mode follows the cell picker.** Moving to another cell with Path grid on
  kept the old cell's grid on screen until the mode was turned off and on: one part of
  what follows a change of cells failing stopped the rest, the path grid among them.
  Each part now runs on its own (a failure is said in Messages, with where), and an
  answer for cells no longer loaded is dropped. The Cell View's reference list (and the
  Editor's other lists) are found wherever their pane is docked: one docked into another
  panel was not found, and every change of cells said "Cannot set properties of null".
- **A topic opened twice quickly shows the latest.** An earlier opening that answered
  late drew over a later one (and wiped what was marked on it).
- **The Object Window's own columns say why when they do not load** (in Messages),
  instead of the table quietly showing only the engine's.
- **Meshes with their textures inside them draw textured.** A NIF can carry its texture
  in the file (a `NiSourceTexture` with no file name, its pixels in a `NiPixelData`
  record) - Quests for Clans and Vampire Legends' torture chair and rack do - and the
  viewer drew those untextured. The pixels are now decoded (RGB and RGBA by their
  channel masks, paletted, and DXT1/3/5), and the inspector says "embedded" for them
  instead of "not found".
- **A texture not where the mesh says is found by its name.** When the path a mesh
  gives (`textures\rv_DoO\fl\passionflower1.dds` in The Doors of Oblivion's Graphic
  Herbalism meshes) is not in the setup, the file of that name at the top of Textures
  is used, as the games do.
- **The Editor's selection stays lit, and Ctrl+click is reliable.** What is selected
  shared one highlight with the hover, so moving the pointer or the camera put it out;
  the renderer now keeps the selection lit under any other highlight
  (`setSelection`), and it follows its objects when the scene is drawn again. A
  Ctrl+click that hit nothing cleared the whole selection (now it keeps it), and one
  where the hand moved a few pixels became an empty box (now it is the click it was).

- **Dragging a record from the Object Window into the render window works.** It used the
  browser's drag and drop, which the webview does not deliver reliably (on Windows the
  shell's own file-drop handling takes the drag, so the render window never saw it, and a
  drag starting on a row's text could select it instead). It is now the page's own drag,
  made of pointer events: the record's picture follows the pointer, the landing spot is
  marked over the render window, Esc cancels, and letting go anywhere else places
  nothing. The press no longer starts a text selection (dragged sideways, that scrolled
  the Object Window right instead of carrying the record), the list stays put while a
  drag is on, and the column's width grip sits astride its edge rather than over the
  rows' ends.

- **Interior path grids are each their own record.** A PGRD was keyed by its grid, which
  is 0, 0 for every interior, so all of them were one record to the conflict viewer and
  the editor; an interior's is now keyed by its cell name, an exterior's by its grid, as
  the engine finds them (merge_to_master's rule).

- **The Editor's "Add after"/"Add at top" in the dialogue window reach Wraithguard.** The
  endpoint behind them was never registered, so the buttons failed in the app (the
  viewer's own tests answer from a stand-in). A test now checks that every link the
  editor page names is one Wraithguard registers.
- **The Windows build downloads as the `.exe`.** The workflow's artifact was a zip named
  `wraithguard-toolkit-windows-x86_64-system` holding the `.exe` - with the `.zip`
  extension dropped on the way down, a file Windows would not run. Builds are now uploaded
  as the file itself (`wraithguard-toolkit-windows-x86_64.exe`; the macOS `.zip` and
  Linux `.tar.gz` likewise, no longer zipped a second time).
- **A dialogue response merged field by field is written inside its own topic.** It was
  appended to the end of the patch with no topic before it - so the engine attached it to
  whichever topic the patch carried last (another topic's responses, answering the wrong
  question), or to none. It now goes after its topic and that topic's other responses,
  the topic put in first when the patch does not carry it yet, as a response taken whole
  always was.
- **Patches of interior cells.** The patch writer keyed every interior cell as `(0, 0)` -
  an interior's record carries a placeholder grid - so every room was the same cell, and
  the same as the exterior at the origin; and the conflict viewer names a cell by its
  name, which the writer never matched, so carrying or merging a cell from it failed.
  Cells are now keyed as the engine keys them (merge_to_master's `types/cells.rs`):
  interiors by name, exteriors by grid, and a name is taken when it names one cell - a
  name several exterior cells share (a town over a few grids) is refused with their grids
  rather than one of them picked.
- **Cell Preview: "Go through" is back in the full help panel.** Clicking a teleporting
  door shows where it leads and a "Go through" button on the right again - the old object
  dialogue's "Open cell door leads to", which went missing when the full help replaced
  that dialogue. The inspector's own button and Shift+click still work; the CI's viewer
  boot test now checks both buttons.

## 4.2.1

### Added

- **Controller support in Cell Preview and the mesh viewer** (Steam Deck, or any game
  pad, standard mapping). Two modes, A switches: **fly** - right stick looks or orbits,
  left stick flies (WASD) or slides the pivot (orbit), RT/LT go up/down, RB/LB zoom
  (orbit) or set the speed (WASD), Y switches orbit/WASD, the D-pad steps to the
  neighbouring cell; **cursor** - the left stick moves a pointer, RT/LT click and
  right-click, X shift-clicks, the right stick scrolls, B is Escape, the D-pad steps a
  focused list or slider. A real mouse or touch (the Deck's trackpads) always works and
  leaves fly mode; a dialog opening switches to cursor. On the Deck, add Wraithguard to
  Steam as a non-Steam game with the "Gamepad with Mouse Trackpad" layout.

### Changed

- **Clippy on our Rust crates** (native, viewcore, check-commands and the viewer shell),
  strict: `tools/build_and_check_rust.ps1` and CI fail on any warning. The ~60 it found
  are fixed; the few style lints this code base does not follow are allowed in each
  crate's `[lints.clippy]` with the reason beside each.
- **Linux: the AppImage is replaced by a Flatpak and a plain build.**
  - `wraithguard-toolkit-linux-x86_64.flatpak` is the Steam Deck's build:
    `flatpak install --user` it in Desktop Mode. WebKitGTK, GTK, the GPU driver and
    the C++ runtime come from the GNOME runtime, matched to each other and to the
    host, and the toolkit runs on its own free-threaded Python 3.14
    (packaging/flatpak/, build-flatpak.yml).
  - `wraithguard-toolkit-linux-x86_64.tar.gz` holds one PyInstaller binary, as the
    Windows `.exe` is, for any distro with WebKitGTK 4.1 (`libwebkit2gtk-4.1-0` or
    your distro's name for it): the viewer runs on the system's own WebKit, and
    nothing of the system's is bundled.
  - The AppImage carried WebKitGTK and its whole dependency tree; every library the
    host also had could shadow the host's copy, and on the Deck they did (see Fixed).
- **Cell Preview's water looks like MGE XE's on every setup.** MoMW runs OpenMW, which
  has no MGE XE files, so the waves were a three-sine stand-in. The viewer now ships
  MGE XE's own wave volume (`water_NRM.dds`, GPL-2.0, in the viewer page's silo) and
  uses it whenever the install has none.
- **Waves**: MGE XE's dynamic ripples - the surface rises and falls with the waves
  instead of lying flat, on MGE's radial water mesh, with the reflection clip lowered
  and read from under each crest as MGE does.
- **Water controls in Preview** for what MGE XE would take from its own settings, since
  an OpenMW setup has none: **Waves** (on), **Wave height** (0-250, 50), **Caustics**
  (0-100, 50 - they only ever showed with an MGE XE install before) and **Blur
  reflections** (off). All saved in the profile.
- **Shadows no longer dim flames and glows.** A torch flame, a glowing sheet or a spell
  effect standing in shadow was darkened with everything else; MGE XE never shadows
  additive draws, and now neither does Cell Preview.
- **Bloom**: MGE XE's Bloom Fine (Hrnchamd) - the glare of lamps, lit windows and the
  sun on the water - as a Preview switch, run where MGE runs it (after the sunshafts,
  before the depth of field). Off unless the install's shader chain has it.
- **The sky no longer bands** at dusk and night: MGE XE's ordered dither over its
  gradient (XE Mod Sky.fx).
- **Shadows fade where MGE's do**: over Morrowind's own near fog (MGE's fogMWScalar),
  not the distant fog, which let them run on further than in the game.
- **Weather** in Preview: the ten weathers are back for their sky and fog colors (from
  Morrowind.ini or openmw.cfg, and Weather Adjuster presets), their fog distance, and
  how much sun comes through (the ini's Glare View); MGE's scattering runs in Clear and
  Cloudy only, as MGE does.
- **Rain, snow and storms fall** (with the Particles switch): OpenMW's rain around the
  camera in Rain and Thunderstorm (650 and 1350 drops, the game's raindrop texture, a
  storm's rain leaning with the wind), and the game's own `snow.nif`, `blizzard.nif`,
  `ashcloud.nif` and `blightcloud.nif` carried with the camera in Snow, Blizzard,
  Ashstorm and Blight - the ash and blight blowing away from Red Mountain. Outdoors only.
- **Rain ripples**: in Rain, Thunderstorm, Snow and Blizzard, drops ring the water as
  in MGE XE (its wave simulation, 150 drops a second, half as many again in a storm),
  with the Waves switch on and outdoors. They die away when the weather clears.
- **Wonders of Water** in Preview (off by default), simulating NullCascade's MWSE mod
  (MIT): the water's waves and caustics follow the weather (0.2x in Clear up to 2x in a
  Thunderstorm), water in interiors is still, and under the water the fog closes in and
  the water darkens the deeper the camera goes. Its player-only rules (sun damage, Night
  Eye) are left out.
- **Shadow detail** in Preview: follow OpenMW's `shadow map resolution` (the default,
  1024 unless MoMW changed it) or pick 512, 1024 or 2048 (MGE XE's sharpest). Saved in
  the profile.
- **NPCs, creatures and spawn points in Cell Preview** (a Preview switch, on). NPCs are
  assembled as the game assembles them: the skeleton with its idle, the race's body,
  the NPC's head and hair, and the best armour and clothing in its inventory per slot,
  laid on by OpenMW's rules (robe over skirt over the rest, armour over clothing; a
  helmet hides the hair), at the race's height and weight. Creatures stand in their
  idle; a leveled-creature list shows its creature, or the Construction Set's marker
  when it holds different ones. Weapons are not drawn yet.
- **The object inspector is a "Toggle Full Help"** for everything in Cell Preview: a
  reference's owner (an NPC, or a faction and the rank that may take it), the global
  that makes it owned, its lock, key and trap, soul, charge, uses and count; the base
  record's script; a container's contents (owned with the container) or an actor's
  inventory, spells, race, class, faction and level; and, on request, an actor's
  dialogue across the load order - its topics, how many lines of its own each plugin
  gives it, and the quests those lines touch.
- **From Cell Preview to the conflict viewer**: every record the inspector names - the
  object's base record, its cell, the owner, the script, each item - opens in
  Wraithguard's conflict viewer on a click, the list checked first if it has not been
  and filters cleared if they hide the row. (Cell Preview started from Wraithguard.)
- NPCs carry their **shield** on the arm; a **torch** in its place after dark out of
  doors, lighting the street around them with the torch's own radius and color; their **weapon** in its sheath where the setup's skeleton has OpenMW's
  sheathing bones, or in the hand with the new **Weapons drawn** switch. Leveled items
  in an inventory (a guard's random helmet) are worn, and **vampires** show their
  race's vampire face.
- **Normal and specular maps in cells by default**, as the setup's OpenMW has them
  (settings.cfg's `auto use object normal / specular maps` and its own suffixes; on when
  it does not say). **BC4, BC5 and BC7** textures now draw: passed to the GPU as they
  are where the webview takes them (WebView2 does), decoded otherwise - a BC5 normal map
  has its Z rebuilt. The mesh viewer's **Flat color** is a clay grey rather than white, and
  **Relief** (in place of the normals-as-color view) shows the textures - both under a
  key light that moves with the camera, so the normal map is seen the way it is used:
  bending the light across the surface, the specular map shining in it. As the old
  texture viewer's lit material had it: the light's angle, elevation and strength and
  the ambient are sliders, the flat grey is its diffuse-off grey, and the mesh's
  **gloss map** (NIF slot 3, which neither the game nor OpenMW draws) masks the
  highlight in these views, with its own switch under Maps. The orbit pivot (hold Ctrl) is smaller up close.
- **Every OpenMW map type in Cell Preview**: `_nh` normal maps now give parallax (the
  height in their alpha, OpenMW's own offset), and the **land** takes its layers' `_n`
  normal maps and `_diffusespec` highlights, as the setup's OpenMW settings say. The
  normal and specular maps travel in the same bundle as the textures they sit beside,
  so turning them on no longer slows a cell's loading to minutes.
- **The inspector and the full help fold**: every section is an accordion, and a
  section closed on one object stays closed on the next.
- **From the conflict viewer to Cell Preview**: "Show in Cell Preview" opens the
  selected record where it stands - a cell itself, anything else the first place it is
  placed, framed and inspected. An open Cell Preview is sent there; otherwise one starts.
- **The full help moves to its own panel on the right** (the inspector stays on the
  left), with the game's own **icons** for a container's contents and an actor's
  inventory, each item's name, a leveled list's entries by level with the chance it
  gives nothing, an actor's AI, **services** and **travel destinations**, and **View
  contents**: every item's mesh in the mesh viewer, with **Back to cell** returning to the
  cell and the view you left.
- **Plugin merging runs greatness7's merge_to_master itself**, built into the Rust
  module, instead of our Python port of it (the port stays as the test reference).
  Upstream took our stable-Rust change (commit 5ea27f1), so nothing is vendored; the
  build takes merge_to_master and tes3 from our forks (staticnation/…) until what is
  still waiting upstream lands there - OpenMW's LUAL records and our NIF fix.
- **The Preview folds into groups**: Cell, Light & sky, Scene, Water, Effects, and the
  new Review a mod, Landscape, Overlays & measure and Links & export. Each is an
  accordion and stays open or closed as you leave it.
- **Review a mod** in Cell Preview: pick a plugin and see what it placed (green) and
  changed (yellow) in the loaded cells, or switch to **Without it** - the cells as the
  load order would have them with that plugin left out: its changes undone (blue) and
  what it deleted or moved away back where it stood (red). Checks over what is on
  screen: **Floating / buried** objects (the ones a later landscape edit left hanging
  or sunk come first), **Duplicates**, references the load order **Moved**, and
  **Missing files**.
- **Merged Lands in Cell Preview**: a cell's ground as the load order has it (the last
  plugin's, whole) or as Merged Lands would build it - Overwrite, Resolve, Ignore or
  Curvature - with the vertices two plugins both moved marked on request.
- **Overlays**: path grids, light radii, collision shapes, door links (with the landing
  spot's door marker), the Construction Set's editor markers, and **NPC reach** - how
  close you must be to talk to someone, and where they greet you (their AI Hello times
  iGreetDistanceMultiplier). And a **measuring tape** (📏 in the view), with R-Zero's
  character gauge and 10 m ruler laid along it.
- **Links & export**: **Copy spot for OpenMW** (console lines that put you where the
  view is), **Save report…** (a screenshot and everything known about the place, for a
  mod author), **Where used** (every cell with a mesh, a texture - on objects and on
  the ground - or a record), and a **plugin's cells on the map**. The inspector's
  meshes and textures list every mod that supplies them, with a side-by-side compare
  of the loose versions.
- **The cell map's heat runs yellow through orange to red**, by rank, so the busiest
  cells stand out instead of the whole map sitting in yellow; and it can show reference
  conflicts, land edits or one plugin's cells instead of mods.
- **From Wraithguard to Cell Preview for a plugin**: the plugin view's **Show in Cell
  Preview** opens the map on its cells and reviews it there; after **Write patch**,
  Wraithguard offers to open the patch the same way, loaded last.
- Leveled-creature spawn markers face the way the creature will (R-Zero's marker fix,
  built in with his door, travel, character and ruler markers - "do whatever you want").

### Fixed

- **Linux: the file picker was white and hid dot-folders**, so `~/.config/openmw/openmw.cfg`
  could not be chosen. Every Open/Save/Folder dialog now uses the desktop's own picker
  (kdialog on KDE, zenity elsewhere), which follows the system theme, shows hidden
  files on Ctrl+H (KDE: Alt+.) and takes a typed or pasted path (Ctrl+L, or start
  typing `/` or `~`). Without either (the Flatpak), Tk's picker shows hidden
  files and its "Show hidden files" toggle, in the dark theme.
  `WRAITHGUARD_FILE_DIALOG=tk` (or `kdialog`/`zenity`) picks one.
- **Linux: MGE water drawn in straight horizontal bands** (black at night) where the
  sea lies almost level with the sand. The shaders read the scene's depth at low
  precision - GLSL ES makes a texture sampler low precision unless it says otherwise,
  and Linux's drivers honour that (Windows' Direct3D does not) - so every distance read
  as one of two values. Depth and other float data textures are read at high precision
  now (water, sunshafts, underwater, depth of field, bloom, shadows, paint), the scene's
  depth is a 32-bit float, and the Report's Performance section adds a "water:" line.
- **Linux: black blocks on the buttons after going fullscreen**, and pane dividers
  lagging while dragged. The scrolling forms redraw once a resize settles, and their
  relayout runs once per idle pass instead of once per pixel of a drag.
- **Big cells running the viewer out of memory** (Balmora froze at ~600 meshes): cells
  load without normal and specular maps unless Settings' "Normal and specular maps
  (cells)" is turned on, and leaving the mesh viewer no longer leaves them loading.
- **Cells with NPCs or animated meshes stalling on "Placing objects"** (Balmora: one
  bundle of eight meshes was 475 MB): an animated mesh carried every key in its `.kf` -
  xbase_anim.kf's minutes of every clip, repeated for each bone of each skinned part -
  though only the idle plays. Now only the idle's keys are kept. And every NPC read its
  skeleton, the idle `.kf` and its body part files afresh; each is now read once and
  shared.
- **Frame rate in big exteriors** (Balmora and 48 cells ran at 9 fps, the shadow pass
  73 ms of it): the shadow cascades skip the objects outside their box (every NPC was
  drawn into both, whole, each frame), and an animated actor's pose updates less often
  the further it is from the camera (30, 10, then 2 times a second; still past 12,000
  units) - skinning every NPC every frame was CPU work on the frame's critical path.
- **Load-order-wide reads run side by side** (`wraithguard/parallel.py`, eight threads,
  results folded in load order so every "last wins" answer is unchanged): the conflict
  scan's record keys, the lint, the master check's headers, field reads for judging
  conflicts, the patch writer's source plugins, the tes3conv JSON dump, and the data
  folder scan (walking 1,000+ folders, and the byte comparisons of shared files). The
  built-in reader no longer waits on the tes3conv pipe lock it never needed; tes3conv
  itself still reads one plugin at a time.
- **Journal chains opening slowly on big load orders**: it decoded every record of every
  plugin into Python, one plugin after another; it now reads only topics, their lines and
  scripts (the rest is never decoded), eight plugins at a time. Closing the window before
  it finished no longer raises an error.
- **Leveled creature lists in the full help** showed empty tiles (creatures have no
  icon): each is drawn from its mesh now. And ORI said "not found" for the meshes the
  viewer makes itself - the built-in Construction Set markers and assembled NPCs - which
  read as a missing file; it says what they are.
- **The cell map's heat** used too little of its ramp: eight color stops from lemon to
  deep red, each count's color taken half from how many cells sit below it and half from
  its place among the distinct counts, and hotter cells drawn more opaque.
- **Flat color and Relief** in the mesh viewer drew black.
- **Linux on the Steam Deck** (4.2.0's AppImage): the viewer aborted with "Could not
  create default EGL display: EGL_BAD_PARAMETER" - the Deck's GPU driver could not
  start against the build machine's libraries - and a shell the toolkit started
  failed with "undefined symbol: rl_trim_arg_from_keyseq". The Flatpak takes those
  libraries from its runtime (see Changed), and programs the toolkit starts (the
  viewer, a browser, a shell) no longer inherit the frozen app's own library path, so
  they load the system's libraries rather than the copies bundled with the app.
- **Release signing is retired.** The minisign step, `tools/sign_release.py` and
  `minisign.pub` are gone: the `.minisig` files drew false antivirus (trojan)
  detections, and a published flaw in minisign's trusted comments
  (gpg.fail/trustcomment) made the signatures a weaker guarantee than they looked.
  Check a download against the SHA-256 digest on its Release page (README).
- **The water's waves are MGE XE's alone.** The slow noise field 4.2.0 added to stop
  the waves repeating tile by tile is gone (and with it the webgl-noise code): with
  MGE's own wave volume, dynamic ripples and settings the water no longer needs it.


## 4.2.0

Game files are now read and written by greatness7's `tes3` crates, in process,
through a Rust module (`wraithguard_native`). tes3conv is no longer needed for
anything, and no JSON is written or parsed along the way. Cell Preview and the
mesh viewer are now Gardenfell's viewer, brought into this repo as
`wraithguard-viewer`.

### Changed

- **Plugins, meshes and archives are read by the `tes3` crates.** The conflict
  scan, cell map, field diff, plugin and journal views get each plugin's records
  straight from Rust, parsing only the record types a feature asks for. The JSON
  spool, its sidecar files and the `ijson` streaming are gone; each plugin's record
  keys and cells are kept in memory until the file changes. Checked identical to
  the old path on 721 plugins.
- **Merged Lands' number crunching runs in Rust.** The per-vertex work -- the
  relative grids, the per-vertex merge in every strategy, the slope limiter,
  vertex normals and height decoding -- moved to the Rust module. The settings,
  strategies, reports and UI stay in Python, and the result is the same to the
  byte. On a 4,000-cell landmass plus two mods: **54 s to 6.8 s**, and peak memory
  from **1.55 GB to 0.68 GB** (the decoded landscape is held as typed arrays).
- **Textures decode in Rust.** The DDS block decoders (DXT1-5, BC4, BC5, BC7),
  uncompressed DDS, Targa and the texture-comparison loops moved to the Rust
  module; header parsing and error messages stay the same. A 2048px texture now
  decodes in 25-70 ms instead of 2-12 s (BC7 was the slowest), so texture
  conflicts and the cell viewer's texture fallback no longer stall. Pixel-for-pixel
  identical to the Python decoders on random blocks of every format and mode and
  on 160 real textures.
- **The load-order lint reads plugins in Rust.** The per-record scan behind
  `--lint` (evil GMSTs, fog-bug interiors, interior path grids, header gaps,
  masters, Tribunal/Bloodmoon-only script calls) moved to the Rust module; the
  warnings, their wording and order are unchanged. About 10x faster on the scan
  itself, and identical output to the Python on every edge case and a real load
  order.
- **Conflict keys are computed in Rust.** The conflict scan and cell map get each
  plugin's `(type, id, deleted)` keys and cells straight from the Rust reader,
  without turning every record into Python objects first. Identical keys on 721
  plugins.
- **The Patch Builder and Merged Lands write their plugins through the crate**
  (byte-identical to the old writer on the same 721 plugins).
- **tes3conv is a fallback only**, used when the Rust module is missing. The
  *Set tes3conv...* button and the *Keep tes3conv JSON dump* option show only
  then. *Dump tes3conv JSON* is now *Dump records as JSON* and still writes
  tes3conv-format files.
- **The cell viewer's engine** reads archives, meshes and plugins with the same
  crates, falling back to its own tolerant readers for a file the crate refuses.
  38 meshes the old reader could only partly read now draw whole.
- **Water**: one shader, MGE XE's, now carrying the shore surf and shallows
  caustics, the Vivec and Molag Mar sewer waves (a switch), and **Water hue** /
  **Water color** sliders in place of the fixed water styles. Its waves are
  varied by a slow noise field so they no longer repeat tile by tile.
- **Cell map colors** run yellow to red, at the old translucency.

### Added

- **Cell Preview is Gardenfell's viewer** (Robin Hjelte, MIT; its page GPL-2.0 for
  the MGE XE shader ports), in `wraithguard-viewer`, replacing the Python/three.js
  previewer. It draws terrain with blended land textures, placed objects,
  interiors lit by their own ambient, neighbouring cells, the sky and weather,
  MGE XE water, particles, sun shadows, ambient occlusion (SSAO or SSGI), depth of
  field, FXAA and underwater effects, and it opens on Wraithguard's own setup.
  - Click an object for its **ORI** readout (reference, base record, which plugins
    created and changed it, mesh and texture sources); Shift+click a door to go
    through it.
  - **Groundcover** plugins draw through the grass renderer.
  - The **cell picker** has a world map, favourites and visit history, arrow-key
    panning, and Wraithguard's **cell map** (which mods touch which cells).
  - **Highlight a mod**: outline every object a chosen plugin supplied.
  - **Viewport settings**: zoom to cursor, a frame-rate cap, and pausing while the
    window is covered or minimised. Orbit, or fly with WASD.
- **The mesh viewer** in the viewer shell: one, side-by-side or overlaid copies,
  per-map toggles, alpha override, collision shapes, and the NIF block tree with a
  field editor. Normal maps in Cell Preview behind a setting.
- **Flip-book visibility animation** (`NiVisController`): lightning bolts and
  similar effects that switch shapes on and off now animate.

### Fixed

- A NaN or infinite float in a plugin no longer blocks editing that record: it
  round-trips as itself.

### Removed

- The Python/three.js Cell Preview (`wraithguard/scene/`,
  `wraithguard/viz/cellpreview.py`) and mesh viewer (`wraithguard/nif/viewer.py`),
  replaced by the viewer above.
- The viewer's leftover grass generation and scatter code, and the statistics
  rows that reported on it. Groundcover is still displayed.
- The Python ports of the tes3 crates' plugin, mesh and archive readers and
  writers, the conflict session's JSON spool and sidecar files, and the
  alternative water styles (their surf and sewer waves now live in the one shader).

### Build

- The Rust module is built and bundled by every build: Windows (both variants),
  Linux (the AppImage), macOS and the Docker build. The macOS build now also
  builds and bundles the viewer, which it was missing.
- **Linux ships as an AppImage** (`wraithguard-toolkit-linux-x86_64.AppImage`)
  carrying WebKitGTK and its dependencies, so the viewer runs on a machine without
  them, such as a Steam Deck.
- **A Windows `-webview2.zip`** carries a fixed-version WebView2 runtime, for PCs
  without WebView2 installed.
- The macOS viewer build no longer fails on a duplicate `_EMBED_INFO_PLIST`: the
  Tauri context is generated once for both of the viewer's modes.
- The Docker build freezes free-threaded Python 3.14t, as the release builds do.
- A `.dockerignore` keeps the cargo build folders out of the Docker context.
- **The licences ship with every build**: `CREDITS.md`, the `License/` folder and
  the viewer page's GPL-2.0 licence are bundled, and the viewer binary carries that
  licence inside the page it embeds. `viewer-shell/ui/LICENSE` and `CREDITS.md` now
  credit every MGE XE shader the page ports, with its authors (MGE: Timeslip,
  LizTail, Krzymar, Phal; MGE XE: Hrnchamd; Knu, peachykeen, phal, J. Böttcher,
  Timothy Lottes/NVIDIA), and Gardenfell is credited as the viewer's code, not only
  its approach.
- `PREFLIGHT.md`: the checks to run before pushing, and the push, test-build,
  release and rebuild sequences.
- `tools/setup_dev_env.ps1` sets up both dev venvs (3.14t and 3.14) and builds the
  Rust module into each; `tools/build_and_check_rust.ps1` builds the viewer and runs
  every Rust check CI runs, with `-Pages` for the page boot tests.
- mypy reads the Rust module's type stubs from the repo (`mypy_path = "native"`),
  so an older installed build cannot make its new functions look missing.
- Parity tests hold each piece moved to Rust to the Python it replaced
  (`tests/test_*_native_parity.py`).

## 4.1.2

- **The un-bake migration** (`UNBAKE_MIGRATION.md`): Cell Preview meshes stay in
  their own model space with their node hierarchy, and each unique model is drawn
  once with one transform per placement (instancing), rather than every placement
  baked into world-space vertices.
- A stub of the viewer shell (`viewer-shell/check`) so its URL mode compiles in CI
  without Tauri's native dependencies.
- Fixes: cross-platform mypy errors on the Windows subprocess attributes, the
  icon, the `.pot` template, and the loopback server; 4.1.1's revert undone.

## 4.1.1

- **The viewer window is `wraithguard-viewer`**, a small Tauri binary built from
  `viewer-shell/`, in place of pywebview (and its Qt / pythonnet backends). The
  Windows, Linux and macOS builds build and bundle it.
- Fixes: the Linux icon, the zstandard fallback in the JSON codec, and the Docker
  build's viewer path.

## 4.1.0

- **Whole-plugin merging** (`wraithguard/merge/`), a port of Greatness7's
  `merge_to_master`: folds a plugin or a load order into one master, with
  last-plugin-wins objects, unioned cell references, dialogue kept in order, and
  master and texture indices remapped.
- **Remove / Rename Master**: preview what removing a master from a plugin would
  drop, remove it (keeping a one-time `.premaster.bak`), or rename it.
- **Viewer animations**: UV scrolling, keyframed nodes, visibility, morph targets,
  particles, and `.kf` animation files beside a mesh.
- The un-bake migration plan (`UNBAKE_MIGRATION.md`).
- The builds freeze free-threaded Python 3.14t, and CI tests both 3.14 and 3.14t.

## 4.0.2

The Cell Preview that shipped as a prototype in 4.0.1 grows into a full feature.
An exterior cell no longer arrives as bare statics floating in the void: it now
draws its terrain with the same blended landscape textures the game paints,
animated water, and -- behind a toggle -- its eight neighbouring cells, all under
a Morrowind sky you can move through the day and weather. The headline fix is
quieter but more important: with a large landmass mod loaded, a cell could be
painted with the *wrong* ground textures. That is corrected, and the view is now
the intended way to check a cell for conflicts without loading the game.

### Added

- **Terrain, textured the way the game paints it.** An exterior cell's `LAND`
  height grid is drawn as a surface and split into one blended layer per land
  texture, so the textures cross-fade at cell boundaries rather than cutting hard
  at the seams -- reconstructed from `VTEX` coverage, since the file stores no
  per-vertex alpha.

- **Animated water.** A custom WebGL shader: layered Simplex-noise ripples with a
  low swell, depth-based color and refraction through a render target, a Fresnel
  sky reflection and sun glint, and a full-screen underwater pass when the camera
  drops below the surface. The caustics are drawn as a moving net of thin
  *lines* -- the crest of each ripple ridge traced as a filament, rather than
  filled blobs -- on both the seabed seen through the surface and the underwater
  view. It is throttled to 25 fps and the refraction pass is cached and
  half-resolution, so the effect does not cost the frame rate.

- **Adjacent cells.** An exterior preview can include the eight neighbouring
  cells -- their statics, terrain and water -- behind a toggle, so you can see how
  a cell meets its surroundings. The audit still reports only the picked cell.

- **A Morrowind sky, time of day and weather.** The view sits under the game's
  own sky textures with a sun that moves with a time-of-day control, a weather
  selector that swaps in each weather's sky (clear, cloudy, foggy, overcast,
  stormy, ashstorm, blight, snow), and a night starfield that fades in after dark.

- **Fly the camera with WASD**, in addition to drag-to-orbit.

- **An "ori"-style readout on click.** Clicking a mesh names the object and shows,
  in the left panel, which plugins define its record and which place it in this
  cell (in load order, the last of each being the winner), its winning model, and
  its winning texture path -- the load order provenance you would otherwise open
  the console in-game to read.

- **Block-compressed textures go straight to the GPU.** A DXT1/3/5 (S3TC) texture
  -- the largest and most numerous kind in a collection -- is now handed to the
  viewer as its raw compressed blocks and uploaded without a CPU decode, on the
  paths that decode textures up front (the single-mesh conflict view). The DDS
  block extraction is in `wraithguard.images.dds_passthrough`; the page falls back
  to the existing decode for anything a desktop GPU cannot take directly (BC7,
  BC4/BC5, uncompressed), so it only ever removes work, never a texture. The cell
  viewer's on-demand texture streaming is unchanged.

- **A reworked cell-viewer interface.** A cell-info and audit panel replaces the
  old shape list, the toolbar declutters into collapsible panels, each object
  category can be isolated or soloed, and a right-hand panel (hideable, with
  accordion menus) fine-tunes water, sky, time of day and lighting -- including a
  **caustic-width** control for the line thickness and an **underwater clarity**
  control for how far the murk lets you see.

### Fixed

- **Landscape textures now resolve per plugin.** Land-texture (`LTEX`) indices
  are numbered per plugin -- every plugin counts its own textures from zero -- so
  a large landmass mod such as Tamriel Rebuilt reuses the same indices as vanilla.
  The previous code built one global index table, letting that mod's textures
  bleed over vanilla cells: Seyda Neen could come up painted with the wrong
  ground. Each `LAND` now resolves its `VTEX` indices against its own plugin and
  that plugin's masters only, exactly as the engine's `(index, plugin)` lookup
  does.

- **Blended terrain no longer muddies where three textures meet.** Each land
  texture is a full-cell layer faded in over the opaque base. Fading each upper
  layer in at its raw coverage let the base show through wherever those layers did
  not add up to full opacity, so any seam shared by three or more textures came
  out muddy. Each layer's alpha is now its coverage over the *cumulative* coverage
  of itself and every layer beneath it, which composites to give every texture
  exactly its own coverage and keeps the base to where it belongs.

### Changed

- **three.js updated to r186.** Upstream dropped its self-contained CommonJS
  build, so the vendored library is now produced by bundling the ESM release to
  CommonJS with esbuild (`tools/build_three_cjs.py`).

- **Cell Preview is no longer marked a prototype** in its button tooltip or its
  documentation, now that terrain, water and adjacent cells are in.


## 4.0.1

The data-path support added in 4.0.0 read MOMW's `data-path-order.yml` seed and
fuzzy-matched each mod's folder by name. That only inspected the last two
components of a `data=` path, so any mod whose data folder nests deeper than
`ModName/Data Files` -- patch collections, numbered sub-directories -- was
missed, and could be misclassified as an unmanaged orphan and swept into your
customizations. This release replaces that guesswork with the authoritative
source.

### Changed

- **Data paths now come from MOMW's cfg-generator API, not the yml seed.** The
  `/api/cfg-generator/<list>` endpoint renders the exact, ordered `data=` block
  for a curated list -- the same data the official configurator consumes. A new
  **Fetch...** button (replacing the `data-path-order.yml` field and its
  Update button) caches that list's paths, as install-independent relative
  tails, to a local file that the sort reads offline. A cfg `data=` path is then
  matched by exact compact *suffix*: correct regardless of your mod base
  directory, umo's per-list sub-folder, slash style or case, and -- unlike the
  old matcher -- correct at any nesting depth. Validated against the live
  1,157-path total-overhaul render (every path matched, no false positives).
  Set `$MOMW_API_HOST` to point at a mirror.

- **CLI:** `--data-path-order-yml` is replaced by `--data-paths-cache`.

- **Localization:** the new data-path strings are translated across all eleven
  languages; every catalogue is now 100% complete.

### Removed

- The `data-path-order.yml` parser, its fuzzy name/`extra_dirs` matcher, and the
  seed-download updater -- superseded by the API cache above.


## 4.0.0

Two themes carry this release: making a *customized* openmw.cfg durable across a
momw-configurator rebuild, and modernizing the interface without pulling in a
widget library. The first is why the major bump -- the tool now understands
MOMW's `data-path-order.yml`, and can capture the loose `data=` folders a rebuild
would otherwise discard into the customizations file that survives it.

### Added

- **`data-path-order.yml` support (`wraithguard.momw_datapaths`).** Parses
  MOMW's per-list data-directory order (PyYAML when present, a dependency-free
  line parser otherwise), and matches each entry's mod to a folder already in
  `openmw.cfg` by a *compact* key -- lower-cased and stripped of spaces and
  punctuation -- so a umo-unpacked directory (`TAOTheArktwendOverhaul`) lines up
  with its `"TAO - The Arktwend Overhaul"` entry. From that it builds a mod's
  intended data paths and reconciles the curated order against the cfg. The GUI
  gains a `data-path-order.yml` field with its own `Update...` download button,
  below the `plugin-order.yml` one.

- **Orphan `data=` capture into `customizations.toml`.** `--subset-from-cfg`
  (the "Pull unmanaged (orphan)..." option) now captures unmanaged `data=`
  paths, not just `content=` plugins. A path the curated list does not manage,
  you did not declare, and that is not the base game is written into the emitted
  customizations as an insert anchored to the curated paths around it -- so the
  next momw-configurator rebuild re-creates it instead of dropping it. It is
  never reordered in place (it already sits in the cfg's `data=` order), and the
  classification is gated on a `data-path-order.yml` + list name, since that yml
  is the only reliable signal of which folders the list owns. The data panel
  highlights the orphans it found.

- **An editable empty sort.** Running Sort with nothing in the subset used to
  leave the panels blank; it now hands back the cfg's current `content=` and
  `data=` order so you can prune entries and Export the result. All analysis
  actions enable whenever there is loaded data, not only after a full sort.

- **Pill switches and ring radios, drawn ourselves.** A canvas `ToggleSwitch`
  and `RadioButton` (no third-party library) bring the modern look under our own
  code and palette: an accent pill with a sliding knob for the Options-panel
  toggles, and an accent outline ring with a centre dot for the radio groups
  (tes3cmd command, conflict-winner picker, rule maker). Both re-theme live on a
  theme switch.

### Changed

- **A modernized, flatter interface.** Borderless flat buttons; primary
  (Sort/Export) buttons are solid accent chips; entry and combobox fields take
  an accent outline while focused; scrollbars lose their arrow buttons for a
  clean thumb-only bar; checkboxes and radios get roomier hit targets. The two
  action rows now share leading-button widths so their group dividers line up.

- **Quieter `data-path-order.yml` reconciliation.** The per-mod "on the list but
  no matching `data=` path" lines -- normal noise, since a curated list selects
  mods you may not have installed and the yml lags upstream removals -- collapse
  to a single count line; `-v` restores the full per-mod list.

- **Localization.** The new interface and warning strings are translated across
  all eleven languages, and the catalogues rebuilt.

### Fixed

- **Accent-button text no longer washes out.** The label color is chosen by a
  proper gamma-corrected relative-luminance contrast test (black vs white
  against the fill) rather than a naive weighted average, so it reads as
  dark-on-color on the default blue and every lighter theme accent alike, and
  only flips to white on a genuinely dark accent.


## 3.1.8

Editing meshes, not just reading them. The NIF writer added in 3.1.7 had no
caller outside its own tests; this release puts it to work behind an editing
layer that changes one value inside a block and writes the file back, with every
other block and all the framing preserved byte-for-byte.

### Added

- **A NIF editing layer, `wraithguard.nif.edit`.** Built on a new
  `field_spans()` that reports where each field sits inside a block, so an edit
  is a splice into the block's retained bytes rather than a full re-encode -- an
  untouched field is copied through verbatim, so only the bytes asked for can
  change, and a field that grows or shrinks (a longer texture path) is fine
  because NIF blocks carry no internal length. `set_field` writes any scalar or
  string field, refusing -- via a re-parse check -- one that decides the size of
  a later field (a count, an array's `has_*` flag), which cannot be changed on
  its own without desynchronising the block. `field_views` describes a block's
  fields for an editor: name, kind, value, and whether each is editable. Around
  these sit the specific edits -- `set_string_field`, texture-path helpers,
  `translate_vertices` / `translate_all_vertices` (moving the bounding-sphere
  centre with the vertices) -- and `apply_edits`, which runs a list of edits
  against a mesh's bytes and writes it back. Everything returns new frozen
  objects; unedited, a read/write round trip stays byte-exact.

- **Translations, and a translation pipeline.** `tools/build_locale.py`
  builds a language's gettext catalogue from the template and a
  `locale/translations/<lang>.json` (English source to translation), standard
  library only so it works where GNU `msgfmt` is not installed. It refuses to
  build a translation that drops a `%(placeholder)s` or gives a plural the wrong
  number of forms -- a wrong translation can crash in one language only, so it is
  caught at build time, not run time. All eleven languages -- German, French,
  Spanish, Italian, Portuguese, Russian, Polish, Japanese, Korean, Chinese and
  Arabic -- ship complete (all 797 strings, plurals and all). The app discovers
  any compiled catalogue, and an untranslated string falls back to English.
  Plural rules for de/fr/es/it/pt/ru/pl, Arabic's six forms, and the no-plural
  ja/ko/zh are in place. Machine-drafted, for native review.

- **Right-to-left layout for Arabic.** A new `wraithguard/gui/rtl.py` turns the
  interface around when the active language reads right-to-left. The theme setup
  flips the Tk option database and ttk styles so every label, entry and button
  right-aligns without touching its construction site; the conflict, plugin,
  patch and journal tables mirror their column and heading anchors (a numeric
  column stays end-aligned by moving left); and tooltips justify to the reading
  edge. The split is deliberate: the direction *logic* -- `active_is_rtl` and the
  `flip_anchor` / `flip_side` / `flip_sticky` / `start_anchor` helpers -- lives
  in `wraithguard/rtl.py` with no Tk dependency, so it is unit-tested and
  100%-covered by the hermetic suite; only the three Tk appliers sit in
  `wraithguard/gui/rtl.py`, covered by the xvfb smoke run like the rest of the
  GUI. Every helper is a no-op in a left-to-right language, so the wiring costs
  the other ten nothing. Tk does not reorder bidirectional glyph runs, so this
  fixes alignment and widget geometry, not glyph-level BiDi.

- **An editable mesh view.** The 3D mesh viewer's block tree is now selectable:
  click a block and an inspector on the right shows its fields, grouped into
  editable properties and read-only structure, each with the right control -- a
  number box, a text box, a toggle. Edits are collected and saved with one
  button, which downloads the rewritten `.nif`. The editing runs over the same
  loopback server the viewer already uses: the page POSTs the edit list to a new
  handler that applies it with the layer above and returns the file, so nothing
  is written until the user saves, and the source (which may sit inside a `.bsa`)
  is never touched. Reached by "Edit mesh..." on a selected mesh conflict, and
  from the record-conflict side too: a record's "View mesh..." opens editable
  when it resolves to a single mesh (a side-by-side comparison of two stays
  read-only, since the inspector's block indices belong to one tree). The
  read-only viewer and the standalone exported page are unchanged.

### Fixed

- **`tools/build_merged_lands.py` runs again.** The standalone landscape-merge
  CLI had drifted out of step with the `wraithguard.land` refactors and could no
  longer even be imported: it pulled a `load_all` that had become the per-plugin
  `load_meta`, unpacked `compact_textures` as a two-tuple after it grew a third
  return value, and asserted a `tes3conv` its own "built-in writer instead"
  message said was optional. It now reads each plugin's sidecar with `load_meta`,
  takes the full texture result, and, when no converter is on PATH, encodes the
  merged plugin in process with the same native writer `wraithguard.land.service`
  uses -- so both `--dry-run` and a real write work with or without `tes3conv`.

### Internal

- **The developer `tools/` scripts are now under test.** Every gate checker and
  code generator that had no coverage -- `check_undefined`, `check_bsa`,
  `check_bc7`, `check_images`, `check_textures`, `check_against_tes3`,
  `check_placeholders`, `diff_roundtrip_json`, `make_pot`, the `gen_*`
  generators, `gen_merged_lands_table`, `build_merged_lands`, and both
  `check_nif_layouts` variants -- gained a direct test suite, most at full line
  and branch coverage. The generators run against small hand-built fake
  crates/CSVs with the real committed modules saved and restored byte-for-byte,
  so the suite never rewrites a generated file or its line endings.


## 3.1.7

The theme of this release is **self-sufficiency**: the toolkit no longer needs
`tes3conv` for anything, and its native NIF reader gained a writer. Both were
achieved by finishing the in-process ports the previous releases began, and
validating them against the real tools byte-for-byte rather than trusting them.

### Added

- **`tes3conv` is now optional for everything, not just record counts.** The
  built-in `wraithguard.esp` reader gained a JSON layer that reproduces
  `tes3conv`'s schema exactly, so record- and field-level conflict detection, the
  cell map and Merged Lands all run with no external converter. `tes3conv` is
  still used in preference when present (the community's trusted tool), but its
  absence no longer reduces anything. The Conflicts window's engine line, and the
  scan's `engine` field, now report `native` versus `tes3conv` honestly. Verified
  value-for-value against a real `tes3conv` binary across every record type of a
  full Tamriel Rebuilt mainland ESM -- 115,380 records, 37 types, zero
  differences.

- **Merged Lands runs without `tes3conv`.** The merge reads terrain with the
  built-in reader and encodes the result with the built-in writer; a native
  merge produces a plugin value-identical to a `tes3conv` merge of the same
  input, readable by both. The GUI's "tes3conv needed" gate on Merge Lands is
  gone.

- **A NIF *writer*.** `wraithguard.nif.write_nif` is the inverse of the reader:
  a `retain=True` read keeps each block's body plus the file header and footer,
  and the writer reassembles the framing. The guarantee is a byte-exact round
  trip -- every file the reader understands, it writes back unchanged -- verified
  over all 761 fully-parsed files of the reference corpus.

- **Ten more NIF blocks -- the reader now has no gaps.** `NiPalette`,
  `NiLinesData`, `NiSkinPartition`, `NiKeyframeManager` (from the MIT `es3`
  reference); `NiTextureProperty`, `NiParticleMeshes`,
  `NiRendererSpecificProperty`, `NiParticleMeshModifier`, `BSMirroredNode`, and
  `NiParticleMeshesData` (derived from the corpus's own bytes, since no
  permissive reference models them). The last of these was previously left
  unmodeled: measured against the wrong base (`NiParticlesData`) it looked like
  an undecodable ~84-byte trailer, but its true base is `NiRotatingParticlesData`
  -- once its per-particle rotation array (43 exact unit quaternions in the one
  sample) is accounted for, the block is that base plus a single link, and parses
  and round-trips exactly. Every block type in the 765-file corpus is now
  modelled (761 parse whole; the other four are malformed or unreadable files, no
  missing types). See `NIF_PROVENANCE.md` for how each layout was obtained.

### Changed

- **Documentation consolidated, 19 files to 16.** The spent point-in-time
  records `AUDIT_REPORT.md` and `REMAINING_WORK.md` were retired (their live
  content folded into `CODE_REVIEW.md`), and `PROJECT_LAYOUT.md` was merged into
  `README.md`, which also gained an "Advanced guide" section covering every tool
  in depth. Stale figures (test counts, version, mypy file count) were refreshed
  or removed so nothing lies.

- **The dead `wasm/` bridge was removed.** The uncompiled Rust `tes3`-to-viewer
  bridge is obsolete now that the native NIF reader serves the viewer; it is
  gone, along with its references.

- **The NIF reader distinguishes a malformed file from a wrong layout.** A
  data-plausibility guard (an implausible array count, an absurdly nested
  bounding volume) now raises `NifMalformedError` and sets `stopped_malformed`,
  so a survey can tell "this mesh is broken" (the reference reader refuses it
  too) from "a layout here is wrong" -- the two need opposite responses.

### Fixed

- **Merged Lands emitted three extra padding bytes in each `VHGT` field.**
  `tes3conv` silently truncated the over-long value to its fixed array, so the
  bug was invisible until the native writer took it literally and desynchronised
  the record. The height data field is now the heights alone.

- **Journal Chains missed every unquoted `Journal` call.** MWScript accepts the
  quest id with or without quotes -- `Journal TDM_CM_Telvanni 40` is as valid as
  `Journal "TDM_CM_Telvanni" 40` -- but the scan only matched a quoted id, so a
  mod that writes them unquoted (Caldera Mine Expanded writes all of its that
  way, in both dialogue and scripts) showed no "what sets this stage" record for
  almost any of its quests. A bareword id is now accepted alongside a quoted one;
  a purely numeric argument in the id slot is still rejected. In the one mod
  above this recovers 76 previously-dropped calls.

- **Journal Chains detail values can be copied.** A right-click "Copy" on any
  value in the detail pane puts it on the clipboard -- the stage id, quest id or
  response text a person wants to paste into the Construction Set's search.


## 3.1.6

### Added

- **The download buttons can create their file on a first run.** Clicking
  **Update...** for `plugin-order.yml` with the path blank now asks where to save
  it and remembers the choice, rather than refusing until you Browse. **Update
  Rules...** does the same: with no rule files set it asks for a folder, puts
  `mlox_base.txt` and `mlox_user.txt` there, adds them to the list, and downloads
  them -- so a fresh install can fetch its rules without hunting one down by hand
  first.

- **Pick a plugin, then pick the fields it should win across every record it
  defines -- a "Merge this plugin's fields..." button in the Plugin view.**
  Doing this by hand for a mod that fixes the same fields in a hundred records
  -- a rebalance that changes every weapon's weight, or restores every
  creature's name -- is a hundred clicks. Select a plugin in the tree, click the
  button, and pick which of its fields to take: each is queued from that plugin
  in every record it defines. The field picker lists only the fields this plugin
  would actually change, each with a count of how many records it would patch and
  a preview of the plugin's own value for that field (so you can see what you are
  forcing, not just its name), and shows a running total as you select. It stays the smallest patch that
  changes what you asked to change -- a record is included only when the plugin
  defines it, does *not* already win it, and gives a value that differs from the
  current winner's (equal values need no patch); identity fields (`type`, `id`,
  the cell grid) are never offered. The plugin is read on a background thread
  with the same batched, per-plugin-locked reader the tree coloring uses, so
  the window stays responsive even on a large mod. Everything else reuses the
  existing machinery: the same `FieldChoice` decisions into the same queue, the
  same builder window and writer, so a bulk decision is as reviewable and
  reversible as a single one, and no mod is ever modified. The judgement of
  *which* records is a pure, display-free function, `bulk_field_choices` in
  `wraithguard/patch/bulk.py` (with `BulkRecord` and `BulkFieldDecision`),
  tested exhaustively without tkinter.

- **Define your own value for a field in the patch builder -- a "Define
  value..." button beside "Merge field...".** Until now a conflicting field
  could be settled two ways: carry a whole record, or take the field from
  another plugin. This adds a third: type the value directly, so a patch can
  hold a number or string that *no* plugin in the conflict uses -- a compromise
  weight, a corrected health, a name of your own. Select a record and a field,
  click Define value, and give it one: the dialog picks an input to match the
  field's type -- a checkbox for a flag, a spinbox for a number, a multi-line box
  for a list or group, and for a string an editable dropdown of the field's known
  enum variants and the values the other plugins in the conflict use (so you can
  pick a valid variant or type your own) -- so the value comes back as the right
  JSON type (an integer stays an integer, a flag a boolean) and one tes3conv
  cannot rebuild is refused with a message rather than written and discovered
  later as a broken patch. Identity fields (`type`, `id`, the cell
  grid) are off-limits -- retyping those makes a *different* record, not a
  patched one. Everything stays additive: the value is written verbatim into one
  new plugin that loads last, and deleting it restores the previous behaviour
  exactly. A literal belongs to no plugin's master list, so unlike a taken field
  it is never reindexed -- a typed reference list is written as given. New model:
  `FieldValue`/`Choice` in `wraithguard/patch/merge.py`, the type-matching
  parser `parse_field_value` in `wraithguard/patch/values.py`; the queue,
  builder window and diff dialog carry both kinds of decision. The string
  dropdown's variants come from `wraithguard/patch/enum_data.py`, generated by
  `tools/gen_tes3_enums.py`: the vanilla masters' tes3conv output supplies the
  JSON field names, and the `tes3` crate's `enums.rs` supplies each enum's
  complete, authoritatively-spelled variant list (so a variant no vanilla record
  uses, like `SpellType::Curse`, is still offered). 42 enum fields --
  weapon/armor/clothing/apparatus/creature/book type, spell and enchant type,
  school, skill, attribute, specialization, biped and body parts, dialogue
  filters, and more -- plus the conflict's own values, merged in. The input for a
  field is chosen by the field's *declared* type, read from the `tes3` crate's
  record structs by `tools/gen_tes3_fieldtypes.py` into
  `wraithguard/patch/field_types.py` (43 record types, keyed by tes3conv `type`
  and JSON path): a `u16` like `Weapon.data.health` gets a spinbox bounded to its
  real range (0-65535, and a value outside it is refused), an `f32` a spinbox, an
  enum a dropdown, a list a JSON box; a `bitflags` field like `data.flags` gets a
  checkbox per flag (`SILVER`, `IGNORES_NORMAL_WEAPON_RESISTANCE`, ...) composed
  back to tes3conv's ` | `-joined string, preserving any unnamed `0x..` bits it
  does not cover. Where the crate does not describe a field the input still falls
  back to the current value's type, so nothing is a dead end.

- **See every quest's journal chain across your whole load order -- a "Journal
  chains..." button in the Conflicts window.** A read-only window that resolves
  each quest and lists its journal stages sorted by journal index rather than
  file order, with the winning plugin's text for each stage. The point is the row
  *under* each stage: what actually sets it. That source is followed generically
  -- a standalone `SCPT` script, another stage's own result script, or, crucially,
  an ordinary NPC dialogue response whose result script happens to set the journal
  (where most real quest progression lives, since the journal topic's own entry is
  often empty). Selecting a stage or a "Set by"/"Also sets"/"Target stage" row
  shows, in a wrapping detail pane, its raw enclosing condition verbatim (never
  evaluated -- the same restraint the script disassembler applies), the dialogue
  requirements that gate it (who must be speaking, what disposition, rank or
  filter must hold, via the same `condition_lines` the field-diff viewer already
  uses), the full result script, and everything else that script does at that
  moment -- item grants, disposition changes, other scripts starting -- captured
  generically rather than matched against a curated list that would always miss
  something. A row that resolves to a real stage is a questline link and can be
  double-clicked to jump the tree there, including across quests. The whole load
  order is read once, in the background, when the window opens (not per group or
  per click, since resolving and scanning are cheap once the records are in hand);
  it needs `tes3conv` for that read, the same as the rest of the Conflicts
  tooling. New: `wraithguard/patch/journal.py` (`resolve_journals`) resolves each
  quest's surviving stages, `wraithguard/patch/journal_scripts.py` extracts the
  call sites and effects from scripts and dialogue, and
  `wraithguard/gui/journalview.py` (`JournalViewMixin`) is the window.

- **Pull your openmw.cfg's unmanaged plugins and data paths in as a subset to
  sort -- a new `--subset-from-cfg` flag, and a "Pull unmanaged (orphan) entries
  from openmw.cfg" checkbox in the GUI.** Until now the subset to sort came from
  a folder scan, a `--subset-file`, or a `--customizations` TOML; this adds a
  fourth source: the cfg itself. Every `content=` plugin and `data=` path already
  in openmw.cfg that nothing accounts for -- neither on the curated list
  (`--plugin-order-yml` + `--list-name`) nor in your customizations -- is
  collected, in its existing cfg order (kept as the frozen starting order until
  the sort repositions it), and handed to the sorter as `already_present`
  entries it moves within the frozen order rather than new insertions. Base game
  masters (Morrowind/Tribunal/Bloodmoon.esm), the base `Data Files` folder, and
  anything the cfg declares as groundcover are never pulled. It can be the only
  subset source or combined with the others; `data=` orphans are only positioned
  with `--sort-data-paths` (otherwise just listed). This is the same "orphan"
  set the read-only `[ORPHAN]` warning already reported -- now usable as an
  input rather than only a note. Prefer exporting the result to a
  customizations.toml, since momw-configurator rebuilds openmw.cfg and would
  overwrite a direct `--write-cfg` patch. Core in
  `wraithguard/configurator/cfglines.py` (`orphan_cfg_entries`,
  `curated_covers`, `is_base_data_path`, `BASE_GAME_MASTERS`); pipeline stage
  `_pull_cfg_orphans` in `compute_plan`.

### Fixed

- **"Pull unmanaged (orphan) entries from openmw.cfg" no longer marks every
  `data=` path as moved.** With a curated list (a big MOMW total-overhaul, say)
  the option turned nearly the whole Data path panel red and reordered the VFS.
  The cause: a `data=` path is already in the cfg's own `data=` order, but the
  orphan pull was re-feeding every path a curated list did not explicitly
  declare back in as a *new* insert -- and `plugin-order.yml` has no data-path
  concept, so with a list in play that is essentially every path. The pull now
  takes only orphan `content=` plugins (where the curated set reliably tells a
  loose plugin from a listed one) and leaves `data=` exactly as `openmw.cfg` has
  it. The option is relabelled "Pull unmanaged (orphan) **plugins**" to match.

- **A folder name containing `&` no longer writes its `data=` path twice.**
  Reported from the field: a data path whose folder name held an `&` was emitted
  twice -- once with a single `&`, once doubled to `&&` -- in both `openmw.cfg`
  and the customizations TOML. Inside a *quoted* `data=` value OpenMW treats `&`
  as its escape character, so a literal `&` must be written `&&` (and a literal
  `"` as `&"`); the tool never escaped or unescaped it. A path already present in
  the cfg in escaped form (`...&& Friends`) therefore never matched a new insert
  carrying the real single-`&` path, the duplicate-check missed it, and a second
  line was added. `data=` values are now unescaped on read and escaped on write
  whenever the value is quoted (a bare, unquoted value stays literal, since `&`
  is not special there), so the two forms of the same folder compare equal and
  the duplicate is skipped -- and a genuinely `&`-bearing path is now written in
  the correct escaped form OpenMW actually reads. New `escape_cfg_value` /
  `unescape_cfg_value` in `wraithguard/configurator/cfglines.py`, applied through
  `extract_data_path_value`, `format_data_line` and `normalize_data_path`, so the
  cfg apply and the TOML emit both benefit.

- **The `openmw.cfg` file picker's extension filter no longer matches nothing on
  Linux.** The case-insensitive filter helper (which rewrites `*.cfg` to
  `*.[cC][fF][gG]` so Tk's X11 dialog stops hiding upper-case names) was being
  applied twice on some pickers -- once at the call site and once inside the path
  widget -- doubling the glob into `*.[[cC]][[fF]]...`, which matched no file, so
  `openmw.cfg` could only be selected by switching the dialog to "All files".
  The pickers now pass their filters raw and let the widget wrap them exactly
  once, and `case_insensitive_filetypes` is now idempotent -- a pattern that
  already carries a `[..]` class is left alone -- so even a future double-wrap
  cannot reintroduce the doubled form.

- **Cleaned plugins are no longer misreported as orphans (and no longer risk
  being un-frozen).** When a plugin the curated list flags `needs_cleaning` is
  fetched through umo it arrives cleaned and renamed with a `clean_` prefix --
  the list names `sm_golden_mask.ESP`, the file on disk is
  `Clean_sm_golden_mask.ESP` -- so it matched nothing on the list and was
  wrongly reported `[ORPHAN]` (and would have been scooped into the sortable
  subset by the new cfg pull). Orphan detection now goes through
  `curated_covers`: an exact list match first (which also covers yml entries
  that already carry the `clean_` prefix in their own `file_name`), else a
  single leading `clean_` is stripped and the base must be BOTH on the list AND
  flagged `needs_cleaning` for the match to count. Only one prefix is stripped
  deliberately -- `clean_clean_` never appears on the list, and stripping every
  prefix would risk mistaking a genuinely custom `Clean_MyMod.esp` for a list
  item -- so a real custom stays an orphan while a legitimately cleaned list
  plugin is recognised as managed, kept frozen, and never pulled into the
  customizations.

### Internal

- **Release artifacts are signed with minisign in CI.** Each OS build now signs
  its `.exe`/binary/`.zip` and attaches a `.minisig` to the Release, via a new
  pure-Python `tools/sign_release.py` (the `py-minisign` package -- no C or Rust
  toolchain on the runner). The signing key comes from the `MINISIGN_SECRET_KEY`
  / `MINISIGN_PASSWORD` Actions secrets; with them unset the step is skipped
  rather than failing. Verify a download with `minisign -Vm <file> -p minisign.pub`
  (README: "Verifying a download").

- **A pure-Python reader and writer for TES3 plugins has begun, in
  `wraithguard/esp/`.** The toolkit's authoritative plugin reader is
  `tes3conv`, a console binary it shells out to -- a subprocess to locate and
  bundle, a window it spawns on Windows, and a reader that refuses a whole file
  on one record it does not know (OpenMW's `LUAL`, which is why
  `wraithguard/land/native.py` had to exist). This is the start of reading and
  writing the format *in process* instead, a faithful port of the `tes3` Rust
  crate's `esp` library. The foundation is in: the binary layer
  (`wraithguard/esp/io.py` -- little-endian primitives, four-byte tags,
  length-prefixed null-terminated Windows-1252 strings), the sixteen-byte record
  framing and tag dispatch (`record.py`, `plugin.py`), and the crate's complete
  enum and bitflags tables generated from its source by `tools/gen_esp_types.py`
  into `wraithguard/esp/enums.py` and `flags.py` (29 enums, 20 flag sets; an enum
  coerces an unknown value to its default as the crate does, a flag keeps bits no
  named flag covers). **All forty-three TES3 record types are ported**,
  end-to-end and verified byte-for-byte -- a record read and written again is
  exactly its original bytes:
  `WEAP` (weapon), `STAT` (static), `ACTI` (activator), `DOOR`, `APPA`
  (apparatus), `LOCK` (lockpick), `PROB` (probe), `REPA` (repair item), `BOOK`,
  `MISC` (misc item), `LIGH` (light), `INGR` (ingredient), `ALCH` (potion),
  `ARMO` (armor), `CLOT` (clothing), `SOUN` (sound), `SNDG` (sound generator),
  `SSCR` (start script), `GLOB` (global variable -- a typed value stored as an
  `f32`, read through its `float`/`long`/`short` type as the engine does, with a
  `NaN` reading as zero for the one such global `Morrowind.esm` ships), `GMST`
  (game setting, a string/float/integer value keyed by its subrecord tag), `SKIL`
  (skill), `LTEX` (landscape texture), `BODY` (body part), `CLAS` (class), `BSGN`
  (birthsign, its granted spells fixed-width `NPCS` fields), `ENCH` (enchantment),
  `SPEL` (spell), `LEVI` (leveled item list) and `LEVC` (leveled creature list,
  both interleaving id and level subrecords), `MGEF` (magic effect), `CONT`
  (container, with a fixed-id inventory), `REGN` (region, whose weather block
  reads an 8- or 10-byte form and always writes 10) and `FACT` (faction, a
  240-byte block of ten per-rank requirements plus `ANAM`/`INTV` reactions),
  `RACE` (race), `TES3` (the plugin header itself -- its version, type, author
  and description, record count, and master list -- so a whole plugin, header and
  content, round-trips as one), `SCPT` (script -- name, counts, and the variable
  table, bytecode and source kept verbatim), `PGRD` (path grid -- its points,
  their padding, and the connection table), `DIAL` (dialogue topic), `LAND`
  (landscape -- its terrain grids kept as raw bytes and written only as the
  landscape flags call for), `NPC_` (a non-player character -- its two-form stats
  block, a flag word that packs the NPC flags with a blood type, an inventory,
  spells, and the shared AI data, packages and travel destinations) and `CREA`
  (a creature -- the same AI machinery with its own 96-byte data block and a
  clamped, default-dropping scale). The AI data, the five AI package kinds
  (`AI_T`/`AI_W`/`AI_E`/`AI_F`/`AI_A`, two of which trail an out-of-size cell
  name) and travel destinations live in `records/_ai.py`, shared by both. And
  `CELL` (a cell -- its header plus every object reference placed in it: the
  reference sub-record with its two dozen optional overrides in `records/`
  `reference.py`, moved-reference framing, and the marker separating persistent
  from temporary references, all round-tripping in file order) and `INFO` (a
  dialogue response -- its linked-list ids, speaker filters with float-or-integer
  values, quest state, and text stored without a null terminator). Alchemy,
  ingredient, enchantment and spell carry the shared
  `ENAM` effect block (`records/effect.py`); armor and clothing carry lists of
  the `INDX`/`BNAM`/`CNAM` biped-object group (`records/bipedobject.py`), whose
  read looks ahead for each slot's optional male and female meshes -- for which
  the reader gained a `try_tag` that consumes a tag only when it matches.
  `records/_common.py` holds the moves they share (the `DELE` deletion marker,
  optional strings omitted when empty, fixed data blocks sized and checked, an
  unknown tag refused by name). A record type the library does not recognise is
  still preserved verbatim rather than refused, so an OpenMW-only or future record
  never stops a read. `tes3conv` remains the tool's reader for the full
  record-by-record conflict scan, but the header read is now wired to this
  library: a new `read_header` reads just the first (`TES3`) record -- so a large
  plugin is not read whole, and a file whose later records `tes3conv` would refuse
  still yields its header -- and `read_plugin_masters`,
  `read_plugin_masters_with_sizes` (the sort engine's dependency edges and the
  missing-master / master-size checks) and `read_plugin_description` (the mlox
  `[VER]`/`[DESC]` predicates) now read through it. That replaces three
  hand-rolled byte scans that decoded as `latin-1`; the library decodes the
  format's own cp1252, so a description with a smart quote or an accented name
  comes back correct where the old scan turned bytes 0x80-0x9F into control
  characters. Each keeps its byte scan as a fallback for a header too malformed
  for the strict reader, so nothing regresses on an odd file.

- **`PatchBuilderMixin` now declares the host-class members it borrows.** The
  patch-write path calls `_ensure_conflict_session`, `_apply_exclusions` and
  `order_panel`, which live on sibling mixins of the composed window; the
  `TYPE_CHECKING` declaration block that tells the type checker about such
  members was missing these three (every other mixin that uses them declares
  them). A clean type-check run surfaced it; the declarations are added, matching
  the pattern in `journalview.py` and `conflicts.py`. No behaviour change.

- **`test_the_app_keeps_a_reference_to_its_icon_photo` is deterministic across
  platforms.** The window icon now tries `iconbitmap` first and only decodes a
  `PhotoImage` as a fallback (the X11 path, where `.ico` loading is a silent
  no-op), so on Windows -- where `iconbitmap` succeeds -- `_icon_photo` is never
  set and the test's "the reference survives GC" guarantee has nothing to check.
  The test now forces `iconbitmap` to raise (standing in for X11) so it
  exercises the fallback and its reference-keeping guarantee on every platform,
  instead of passing on Linux/xvfb and failing on a real Windows display.


## 3.1.5

### Added

- **A macOS app build.** A GitHub Actions workflow (`build-macos.yml`) now
  autobuilds `Wraithguard Toolkit.app` with PyInstaller on every `v*` tag (and
  on demand) and uploads it as an artifact, so Mac users get a real `.app`
  rather than having to run from source. It is unsigned for now (right-click ->
  Open the first time, or clear the quarantine flag); code-signing hooks can be
  added when a certificate is available.
- **Conflict status now shows as color the xEdit way -- a colored row, not
  just colored text.** In the field-comparison panes (the plugin view's detail
  tree and the Check Conflicts field list), a field's overall status now colors
  its whole **row** -- a dark green tint with green text where every plugin
  agrees, dark amber for a benign override, dark red where an edit is being
  discarded -- the same dark-tint-with-bright-text look xEdit's own dark theme
  uses, and the color language every modder already reads (see the STEP
  guide's legend). The plugin tree and the
  record list keep coloring their **text** (what each plugin does), now in the
  same Material-Design family, so the two axes -- "what this plugin does" and
  "what happens to the record overall" -- stay visually distinct. The palette
  (`wraithguard/gui/conflict_colors.py`) is the Material dark set from a
  community edit of xEdit's `xEdit.ini`; only the color values were used, no
  xEdit code (see CREDITS.md). The "these plugins conflict with the one you
  clicked" highlight is unchanged: it sits on the plugin tree, which stays
  text-colored, so its dark background still layers cleanly behind.

- **A "Read as dialogue" button in the field-diff window turns a DIAL/INFO
  record into the line an NPC actually says -- to whom, and under what
  conditions -- instead of raw subrecords.** A dialogue conflict was one of the
  least legible things the diff could show: an INFO record is a packed `DATA`
  struct, a list of `SCVR` filter conditions each encoded as a two-digit
  function code paired with a separate `INTV`/`FLTV` number, and a handful of
  one- and two-letter speaker filters (`ONAM`/`RNAM`/`CNAM`/`FNAM`/`ANAM`), so
  the table told you *that* two mods disagreed about a topic without telling you
  *what either of them says*. The button (shown only for `DialogueInfo` and
  `Dialogue` records) renders each plugin's version in turn as, e.g., `Actor:
  Fargoth` / `- If disposition is at least 50` / `- If Player Axe Skill >= 1` /
  `Response: "..."`, with journal entries read as quest-index states and the
  negated-identity filters collapsed to plain "is / is not a member of faction
  X" sentences. The decoder (`wraithguard/tes3fields/dialogue.py`) reads the
  exact shape tes3conv emits -- the enum *names* (`filter_type="Function"`,
  `comparison="GreaterEqual"`) and the adjacently-tagged `value`
  (`{"type": "Integer", "data": 1}`), both confirmed by round-tripping real
  records through tes3conv -- and the condition phrasing is adapted from
  Morrowind Dialog Explorer (MIT, Sophie Kirschner; see CREDITS.md), while the
  filter-function labels follow the `tes3` crate's own names so they match the
  JSON exactly. The result script is syntax-highlighted (keywords, strings,
  numbers, comments) with a small mwscript lexer also ported from MWDE.

- **A "Clear Memory" button next to Scan... forgets manually added
  plugins/folders and any in-memory scan result.** Manual adds (drag-drop or
  the Add plugin.../Add data folder... buttons) and an unsaved scan result are
  the one kind of state this program holds that is genuinely invisible --
  nothing on screen shows what has accumulated, and unlike the subset-file
  field there is no Browse button to just point elsewhere; restarting the
  whole program was previously the only way to be sure. It is also easy to
  want gone specifically when switching to a different mods folder or profile
  mid-session, since none of it is scoped to one scan -- it just keeps growing
  until the app closes. Clear Memory asks for confirmation first, naming
  exactly what will be lost (counts of manual plugins/folders, and whether an
  in-memory scan result exists), no-ops with a plain status message when
  there is nothing to clear, and leaves the subset-file field -- and
  everything on disk -- untouched either way. (`PathField`'s `extra_button`
  now takes a sequence of `(text, cmd, tip)` tuples instead of just one, so
  Scan... and Clear Memory can share the row.)

### Fixed

- **The window icon no longer clashes with itself on Windows, and no longer
  vanishes from every window when the app is run through a symlink.** Two
  separate bugs: (1) on Windows, `iconbitmap(default=...)` already sets a crisp
  taskbar/titlebar icon, but the follow-up `iconphoto()` call then overrode it
  with Tk's own PNG-decode of the same file -- `iconphoto` is now only a
  *fallback*, used when `iconbitmap` fails (i.e. on Linux); (2) a refactor had
  changed the resource-path lookup from `os.path.abspath` to `Path.resolve()`,
  which follows symlinks and can raise on some Windows paths -- and since the
  whole icon setup sits under a broad `except`, any such raise silently left
  *every* window icon-less. Reverted to `os.path.abspath` (a pure string op that
  cannot fail), and the same `abspath`-not-`resolve()` rule -- already documented
  for MO2 junctions and symlinked mod folders -- was re-applied to the
  "Add data folder" path it had also slipped into.
- **The dialogue topic-order analysis now accounts for deleted responses.**
  When it works out which lines a patch shifts in a topic (position is
  priority, so a shift is a line someone may start or stop hearing), a response
  a later plugin *deletes* -- the `DELETED` object flag -- is now taken out of
  the topic instead of being counted as if it were still there. Removing it
  closes the gap behind it, so the survivors' new positions are reported
  correctly; re-adding the id later inserts it fresh, as the engine does. (A
  deleted mid-chain line does not re-orphan responses that named it as their
  predecessor -- a rare enough edge that the resolver leaves them put.)
- **Browse dialogs now show upper-case file extensions on Linux, Steam Deck
  included, without having to switch the type dropdown to "All files".**
  Every "Add plugin...", "Add data folder...", executable-locator and export
  dialog filters by extension, and Tk's own file dialog -- the one used on
  Linux, since Windows and macOS get their native dialogs -- matches those
  `filetypes` globs case-sensitively. So a filter of `*.esp *.esm` silently hid
  `Mod.ESP` / `Mod.ESM`, and all-caps plugin extensions are the *norm* after
  twenty years of Morrowind mods authored on case-insensitive Windows, where
  the case was never something anyone had to get right. Picking a plugin meant
  knowing to drop the filter to "All files" first. Every extension-filtered
  Browse in the app (plugins, the tes3cmd / tes3conv executables, and the
  .cfg/.toml/.yml/.json/.csv/.html/.log dialogs) now runs its filters through a
  helper that rewrites each glob to a case-insensitive character-class form --
  `*.esp` becomes `*.[eE][sS][pP]` -- which Tk's matcher honours. It keys off
  `sys.platform`, so it covers Linux under both X11 and Wayland (Tk runs under
  XWayland there and uses the same dialog); the native Windows and macOS
  dialogs are already case-insensitive and reject those classes, so on them the
  filters are left exactly as they were. The app's own glob fields -- the
  conflict-scan exclude patterns and the groundcover/grass declarations -- were
  already case-insensitive (they lower-case both sides before matching), so
  only the Tk dialog filters needed this.
- **The program icon now shows up on Linux, Steam Deck's Desktop Mode
  included, instead of Tk's generic icon.** `root.iconbitmap(default=...)`
  works on Windows because Tk special-cases `.ico` loading there; on
  X11/Wayland it only understands the legacy XBM format, so the call was a
  silent no-op on every KWin/GNOME desktop, wrapped in a bare `except` that
  never surfaced the failure. The main window and every `Toplevel` it opens
  now also go through `iconphoto()`, the mechanism real window managers honour
  via `_NET_WM_ICON` -- fed from the largest PNG frame already embedded in the
  `.ico` (every icon built for Vista or later carries one), so no second icon
  asset has to be kept in sync with the first.
- **The cell map and mesh viewer windows now carry the program icon too,
  instead of the default Python icon.** Those are pywebview windows, not Tk,
  and pywebview opens them in a separate child process that `root`'s icon
  setting never reaches. On Windows the icon is now pushed onto that
  process's own window via `WM_SETICON` (the same mechanism `iconbitmap` uses
  internally), matched by PID rather than title since "Cell Map" / "View"
  aren't guaranteed unique on someone's desktop. On Linux/GTK,
  `webview.start(icon=...)` is honoured directly -- it's a documented no-op on
  Windows, which is why the two platforms needed separate fixes.
- **The mesh viewer now finds plugin-added meshes on Linux, including Steam
  Deck.** `wraithguard/nif/vfs.py` resolved a loose mesh with a raw
  `(folder / path).is_file()` check, which matches a reference like
  `Mesh\Foo_Bar.NIF` against a same-named-but-different-case file on
  Windows/macOS's case-insensitive filesystems, but not on Steam Deck's
  case-sensitive one -- and mismatched case in a mesh path is extremely
  common, since nobody modding on Windows over the last twenty years had a
  reason to match it exactly. The failure was silent: the mesh got dropped
  from the `sides` list before the viewer page was ever built, so a plugin
  overriding a base-game mesh showed only the one copy packed in
  `Morrowind.bsa` (already case-normalized, since BSA lookups go through a
  different path) instead of every version there was to step through.
  `read_mesh` now falls back to a cached, case-insensitive index of loose
  files, mirroring the pattern `textures.py` already used correctly.
- **The Check Conflicts field comparison now finds plugin-added icons and
  textures on Linux, including Steam Deck, not just the file already packed
  in an archive.** The same raw `(folder / path).is_file()` gap fixed above
  for meshes had an independent copy in `wraithguard/gui/conflicts.py`'s
  `_read_vfs_bytes`, which resolves the icon/texture shown when
  double-clicking a conflicting record in the comparison viewer -- it never
  went through `vfs.py`'s fix, so a case-mismatched loose icon or texture
  still silently dropped out of the comparison. Now shares `read_mesh`'s
  cached `loose_index()` (made public for this reason) instead of
  duplicating the lookup, so the two viewers can't drift out of sync again.
- **The mlox rule maker window now scrolls instead of clipping its content**
  on small screens.
- **The TES3 record conflict window no longer swallows its "include other
  mods" / "include my mods' non-conflicting records" options, or its bottom
  action buttons, on small screens** such as Steam Deck's Desktop Mode.
- **The mouse wheel now scrolls the controls panel.** `controls_canvas` never
  had `yscrollincrement` set, so `yview_scroll(n, "units")` -- what all three
  wheel bindings (`<MouseWheel>`, `<Button-4>`, `<Button-5>`) call -- was
  silently a no-op; only dragging the scrollbar itself worked, since that goes
  through `yview_moveto` instead. Fixed by setting `yscrollincrement=24`.
- **The Linux binary build works again.** PyInstaller doesn't support two Qt
  bindings packages in one frozen app, and both PyQt6 (pulled in
  transitively by `pywebview[qt]`) and an explicitly installed PySide6 were
  present -- PyInstaller's hook selected PyQt6 first, then aborted when the
  `--collect-all PySide6` step ran. PySide6 is dropped; PyQt6, what
  `webview.platforms.qt` actually uses on Linux, is the sole Qt backend.
- **The Linux binary no longer depends on the host already having Qt's
  runtime libraries installed.** `libnss3`, `libnspr4`, `libasound2t64`,
  `libpulse0`, `libxkbfile1`, and `libxtst6` -- needed by QtWebEngine for
  certs, audio, and input handling, but missing from a minimal system like
  Steam Deck's -- are now bundled into the one-file binary via the build
  image's apt packages, closing most of the `Library not found` warnings the
  freeze reported.
- **"Update plugin-order.yml" and "Update mlox rules" no longer fail with
  `CERTIFICATE_VERIFY_FAILED: unable to get local issuer certificate` on
  Steam Deck.** Both share one choke point, `fetch_url_bytes()`, which opened
  every HTTPS request with no explicit SSL context -- leaving OpenSSL to find
  a trust store through its own compiled-in default paths (`/etc/ssl/certs`
  and similar). A source checkout on an ordinary desktop Linux has those; a
  PyInstaller-frozen build doesn't reliably, and SteamOS's read-only,
  non-standard root makes it worse. The failure wasn't a bad cert on one
  host -- it was every HTTPS request failing identically, because nothing
  ever found a trust store to check against at all. Fixed by pinning an
  explicit `ssl.SSLContext` to `certifi`'s own CA bundle
  (`certifi.where()`), bundled independently of any filesystem-specific
  path; falls back to the old default-context behaviour if `certifi` isn't
  installed, so a plain source checkout is unaffected. `certifi` is now in
  `Dockerfile.wraithguard`'s pip install list and gets its own
  `--collect-all` alongside the other explicit collects, so `cacert.pem`
  actually ships in the frozen binary rather than the fix silently
  no-oping there.

### Changed

- **The Linux binary is smaller and freer of unrelated library warnings.**
  Tracing actual pywebview usage confirmed it's exactly two calls --
  `webview.create_window(...)` and `webview.start(icon=...)`, no `js_api`,
  tray icon, or anything QML-backed anywhere in the codebase -- so several Qt
  submodules PyInstaller's `QtWebEngineWidgets` hook pulls in defensively are
  dead weight for this app. `QtQml`, `QtQuick`, `QtPositioning`, `QtDBus`,
  `QtMultimedia`, and `QtTextToSpeech` (plus the leftover `PySide6`,
  `PySide2`, and `shiboken6`) are now excluded from the freeze.

### Internal

- **`test_gui_smoke.py` re-synced with the scrollable-controls refactor.**
  Several widgets it referenced had moved off `self` or been renamed --
  `help_button` -> `help_btn`; `controls_frame` / `controls_inner` are now
  reached through helpers that walk the widget tree, since the Canvas's
  window-item child and its containing frame were never stored as attributes
  -- and `clear_memory_btn` is now assigned to `self.clear_memory_button`
  like every other action-bar button, instead of staying an unreachable
  local. One real bug came out of this pass rather than a stale test: the
  `yscrollincrement` fix above.
- **`tests/test_land_service.py` gained 23 tests**, taking
  `wraithguard/land/service.py` from 31% to 84% file coverage: `_build_records`,
  `_finish_textures`, and `_write` fully closed, plus `build_merged_lands`
  itself -- the hardest piece, exercised by stubbing only `subprocess.run` so
  no real `tes3conv` binary is needed while everything downstream
  (`build_reference`, `merge_landmass`, `finish`, `write_merged_marker`) runs
  unmodified. Covers a genuine two-mod merge, a single-mod no-op that gets
  cleaned as redundant, `dry_run`, a missing load-order file, the
  `ThreadPoolExecutor` path, and a real `.mergedlands.toml` sidecar
  round-tripped through `load_meta`. Project-wide coverage: 84.92%.

## 3.1.4

### Fixed

- **A plugin added by drag-drop or the Add plugin... button now brings its
  folder along.** Only an explicit folder drop added a `data=` path -- dropping
  or picking a loose plugin filed it in the subset but not the folder it lives
  in, so nothing in `data=` paths ever pointed at it and the plugin had nowhere
  to actually be found. A plugin drop/pick now also adds its containing folder,
  the same way a bare folder drop already did. This invites an obvious pitfall,
  guarded against here: a bare filename with no directory component (e.g. a
  plugin named by itself in a subset file) has `Path(name).parent == Path(".")`,
  which always exists -- that is no longer read as "the folder" and silently
  added as the current working directory.
- **A manually added `data=` folder with no anchor is now flagged instead of
  silently going nowhere.** *Sort data= paths too* is off by default, so a
  drag-dropped or picked folder normally has no anchor of its own -- only
  `--sort-data-paths` can work one out. The unsorted passthrough branch had no
  warning for that case, unlike its sorted sibling; the entry wrote to
  `momw-customizations.toml` as `insert = "path"` with neither `before` nor
  `after` -- valid TOML, easy to scroll past, and functionally inert. Traced
  through `simulate_configurator_apply`: the real Configurator skips any
  insert missing both `after` and `before`, non-fatally, so the folder never
  reached `openmw.cfg` despite sitting right there in the file. It's now
  flagged with `# WARNING: no anchor for this path -- pass --sort-data-paths
  (or tick 'Sort data= paths too') to place it`.

## 3.1.3

### Documentation

- **The four Merged Lands documents are now one `MERGED_LANDS.md`.** The
  file-level port audit, the fidelity audit against `src`, the OpenMW-fork
  comparison, and the generated function-by-function coverage table were four
  separate files that cross-referenced each other; they are now one document
  with the same content. The coverage table is still generated and still gated
  by `tests/test_merged_lands_coverage.py` (all 191 functions accounted for).
- **The three retired hand-off briefs were deleted.** `I18N_BRIEF.md`,
  `TYPING_BRIEF.md`, and `THEMING_BRIEF.md` described finished 3.0 work and had
  been stubs pointing at `CODE_REVIEW.md` for some time; their record lives in
  §17 (i18n) and §20 (typing) and in `SMOKE_TEST.md` §5 (theming). References to
  them were updated so nothing dangles.
- **`AUDIT_REPORT.md` and `REMAINING_WORK.md` were refreshed to 3.1.3** with the
  current gate numbers.
- **`README.md` and `QUICKSTART.md` now cover Merged Lands.** The README had no
  Merged Lands section at all despite it being the flagship of this release; it
  now documents running it, the load-order-winner default, the
  `.mergedlands.toml` layers and strategies, the Merge Settings editor, master
  support, and how to read the run log. The README also describes the Plugin
  view tree and its self-coloring, and QUICKSTART points at both. `MERGED_LANDS.md`
  gained a "second cross-check against the OpenMW fork" section recording the
  zero-normal and i8-saturation findings and the load-order-default decision.

### Added

- **Add a folder or plugin the scan missed, by button or drag-drop.** The
  mods-folder scan recognises a mod by a standard asset subfolder
  (`meshes`/`textures`/`sound`/...) or a plugin file; an OpenMW Lua mod with a
  non-standard VFS layout (e.g. `NgardeParrySounds\sounds\parry\`) has neither
  and was silently skipped -- and loosening the walk to catch it risks
  mis-reading other mods. Instead there is now an escape hatch: **Add data
  folder...** and **Add plugin...** buttons under the two lists on the left, and
  drag-drop of a folder or plugin onto those lists from the file manager. A
  dropped plugin is filed as a plugin, a folder as a data path, whichever list it
  lands on. Additions merge into the subset on the next Sort, on top of any
  subset file or in-memory scan already loaded (a data folder needs *Sort data=
  paths too* checked to be placed in the load order). They are session-scoped,
  like an in-memory scan. (Prompted by Balketh.)

### Changed

- **The distribution and command are now `wraithguard`.** The packaging name was
  still the old `mlox-subset-sort`, so a built wheel and the installed console
  command carried the pre-rename identity. The distribution is now
  `wraithguard-toolkit` and the command is `wraithguard` (`pip install .` then
  `wraithguard --cfg ...`). The importable package was already `wraithguard`.
- **Dev toolchain: mypy pinned to 2.3.0** (from 1.14.1), so installing the `dev`
  extra no longer downgrades a current mypy. The tree types clean under it (0
  errors, 111 files); ruff, black and pytest pins are unchanged.
- **The conflict list colors itself on open -- no need to run Plugin summary
  first.** The verdict colors (what wins, what loses, what is benign) came from a
  survey that only ran when you opened Plugin summary or the Plugin view. The
  conflict window now kicks that same survey quietly the moment it opens, reusing
  the warm cache from the scan that just ran, reporting progress in the status
  bar, and painting in paced chunks so the window stays responsive. The manual
  **Plugin summary...** button still gives the on-demand per-mod report; this only
  fills in the colors. The Plugin view inherits the fresh index too, so it opens
  already colored.

### Fixed

- **Writing a cfg no longer rewrites its line endings on Windows.** `write_cfg`
  wrote through text mode, so every `\n` became `\r\n` on Windows -- changing the
  bytes of a user's `openmw.cfg` it was only meant to reorder. It now writes with
  `newline=""`; `read_cfg` already strips line endings, so the result is faithful
  `\n` on every platform. Found by running the full suite on Windows/Python 3.14,
  which also surfaced two test-only portability issues (a shell-script stand-in
  for tes3conv that only POSIX can execute, now skipped off POSIX; and a "no zstd
  backend" simulation that 3.14's new stdlib `compression.zstd` defeated, now
  blocked at the parent package). The suite is green on Windows/3.14: 3,438
  passed, 4 skipped.
- **Select-all in a draggable list can be undone by clicking again.** In the
  reorderable lists (plugin order, `data=` paths, the rule maker), pressing
  Ctrl+A (Tk's `<<SelectAll>>`) selected every row and then nothing but a
  programmatic reset -- "reset to mlox order" -- would clear it. The block-drag
  handler returned early for any press inside a contiguous selection so it could
  drag the whole block, and once every row is selected they *are* one contiguous
  block, so every click was read as a drag-grab. A press that never moves is now
  treated as the plain click it is and collapses the selection to the clicked
  row, so clicking any row escapes a select-all. Dragging a multi-row block is
  unaffected. (Reported by Balketh.)
- **Records touching your own mods now show their verdict color in the conflict
  list, not a flat orange.** A ★ row was painted a fixed orange that won over the
  verdict tag, so one of your records read the same whether it was losing work or
  perfectly benign - the color was spent marking ownership the ★ already marks.
  Owned rows now take the verdict color like any other, a shade brighter so they
  still catch the eye: a more-saturated amber for benign and red for a discarded
  edit. The ★ column alone carries ownership. The two "nothing lost" verdict greys
  were also too faint to read (`#9a9a9a` against the dark rows) and are now a
  legible mid-grey for every record, brighter still on your own.
- **The cell map now opens over loopback and cleans up after itself.** It was
  handed to the embedded webview as a bare `file://` path -- which some webviews
  refuse -- and written to a single fixed `cell_map.html` that housekeeping
  never touched. It is now served on `127.0.0.1` before the webview sees it (the
  same chain the other views use) and written to a timestamped `cell_map_<stamp>.html`,
  so exit-time tidy-up keeps the newest few and drops the rest. A map you *Save*
  keeps the plain name and is still never a cleanup candidate.
- **Background workers no longer crash a daemon thread when the window is gone.**
  Every worker (scan, sort, export, merge, lint, backups, downloads, plugin-tree
  judging) hands its result back with `root.after(...)`, which raises if the app
  has closed while it was still running, or -- in the headless test suite -- if
  no event loop is pumping. Those hand-backs now go through one guarded
  marshaller that drops the callback in that case instead of raising, so a
  closing window or a test cannot surface a `RuntimeError` from a dying thread.
- **A hand-written `[NearEnd]` (or `[NearStart]`) rule now ends the load order
  in the order you listed.** The tie-break among near-end plugins was their
  existing position, so `[NearEnd] Merged Lands.esp, delta-merged.omwaddon,
  deleted_groundcover.omwaddon` could still sort the addons ahead of the base
  plugin they are built on. The listed order now wins, so a base plugin pinned
  ahead of its addons loads first. This stays a soft position, not a chain: it
  invents no edges between the listed plugins, and a real edge -- a master, an
  `[Order]` rule -- still overrides it.
- **The backups window now finds mlox-rule and plugin-order.yml backups.**
  Updating rules or the plugin-order.yml keeps a timestamped `.bak` next to the
  replaced file, but those files live outside the data paths, so the scan never
  looked there and the backups seemed to vanish. The scan now also covers the
  folders holding your rule files and plugin-order.yml.
- **Merged Lands no longer paints brown squares over open water.** Underwater
  cells rendered as brown land squares on the world map. The world map (WNAM) is
  a low-resolution height downsample, and a non-negative value paints as brown
  coast - so any map vertex that read as land over below-sea-level terrain
  showed as land floating on the ocean. This came from three places, all now
  fixed: a cell with no carried world map, a carried map that was all zeros (the
  format's missing-value sentinel some plugins export), and - the one that kept
  the brown appearing at `distant_seafloor` borders - ordinary rounding, where a
  vertex in the top 64 units of water rounds up to zero. The rule now is simply
  that a vertex whose terrain is below sea level must read as water: absent and
  all-zero maps are derived from the merged heights, and any map is then made
  water-safe against those heights. The correction only ever pushes a vertex
  toward water, so real coastline and a mod's intentional deep-water (-128) map
  are both left exactly as they are.
- **A master's `.mergedlands.toml` is now read, reported, and applied.**
  Settings were only loaded for mods, so a master's sidecar (a
  `distant_seafloor_2.00.esm`, say) was silently ignored: it went uncounted in
  the "N plugin(s) carry settings" line and had no effect. Masters build the
  reference terrain rather than being diffed, so their settings apply there -- a
  layer a master marks `included = false` is now dropped from the reference, and
  a master accidentally marked as a previous merge is skipped. The run also lists
  which plugins carry settings, so it is visible that a master's was seen.
- **A plugin found in several `data=` folders now resolves to the one that
  wins.** OpenMW composes a load order from many `data=` directories and a later
  one shadows an earlier one - the *last* copy of a name is the one the game
  loads. The toolkit resolved to the *first* it found instead, so a plugin the
  user had overridden in a later folder (an updated `Dwemer Airship_Exterior.esp`
  was the report) was read from the stale copy. Fixed to last-wins in both the
  plugin index and the Merged Lands folder search, and the rest of the codebase
  was audited for the same first/last mix-up.
- **`momw-customizations.toml` no longer duplicates its inserts.** Data-path and
  content inserts were emitted once per configuration block, so a customizations
  file with more than one block repeated every inserted line (a `ktim816` report).
  The inserts are now written against the first block only.
- **`--noconsole` builds no longer flash console windows during Merged Lands.**
  The tes3conv subprocesses opened a visible command window each on Windows even
  in a windowed (`--noconsole`) build; they now run with `CREATE_NO_WINDOW`.
- **Merged Lands no longer leaves dark/black squares near water.** A vertex
  whose height did not move inherits the reference cell's authored normal -- but
  a reference normal of `(0, 0, 0)` is missing data, not a lighting choice, and
  is common in coastal and underwater cells. Inheriting it replaced a correct
  recomputed normal with one the engine lights flat, i.e. black. The zero normal
  is now rejected and the recomputed one kept, so those squares light correctly.
  This matches the fix the OpenMW fork made to its own `recompute_vertex_normals`.
- **A single out-of-range vertex can no longer abort a whole merge.** Packing a
  merged world map, normal or vertex color raised on any value outside its
  byte, and that error was not caught, so one overflowing vertex on a large load
  order aborted the entire run -- the i8 overflow the OpenMW fork reported. Those
  values now saturate to the byte the format stores, as the fork's arithmetic
  now does, keeping the cell instead of losing the merge.

### Added

- **Click a plugin in the tree to highlight what it conflicts with.** In the
  Plugin view, selecting a plugin row now marks every plugin it shares a
  contested record with, in purple, so a mod's collisions are visible at a
  glance (`ktim816`'s request). A **lost/broad toggle** narrows it: *lost* (the
  default) marks only plugins that share a record where an edit is actually
  discarded -- the conflicts worth acting on -- and *broad* marks any shared
  record. The mark is a row background, so a highlighted plugin keeps its own
  verdict color on top; purple was chosen over blue because the selection
  highlight is already blue, and it keeps every verdict color legible.
- **Preview what each conflict strategy does to a cell before choosing one.**
  A landscape field diff (or the tree view's) now has a **Compare strategies**
  button beside *Show in 3D*: it merges that cell under `Overwrite`, `Resolve`,
  `Ignore` and `Curvature` - with the first plugin as the base the others fold
  onto, exactly as the real merge would - and opens the 3D terrain view carrying
  each plugin's own version *and* the merged result for each strategy, all
  switchable in place. Preview it, then set the strategy you want in the
  plugin's `.mergedlands.toml` with Merge Settings. This is the interactive
  answer to the per-cell conflict images the original tool wrote; it only
  differs where two or more plugins actually contest a vertex.
- **A verbose Merged Lands log for troubleshooting.** A **Verbose Merged Lands
  log** option (Options; `build_merged_lands(verbose=True)` in the API) expands
  the run log to name every plugin that carries a `.mergedlands.toml` and exactly
  what each layer is set to - on/off and the conflict strategy - and to list
  everything it could not read in full, rather than the headline counts. It
  answers *why* a merge did what it did on a large load order instead of leaving
  you to infer it. Off by default; the normal summary is enough for a run that
  goes as expected.
- **A GUI editor for `.mergedlands.toml` merge settings.** The per-plugin Merge
  Lands control file used to be a template you edited by hand. **Merge Settings**
  now opens a dialog: pick a plugin, then per landscape layer (`height_map`,
  `vertex_colors`, `texture_indices`, `world_map_data`) choose whether to include
  its edits and how to resolve conflicts (`Auto`/`Overwrite`/`Ignore`/`Resolve`/
  `Curvature`), set the `meta_type`, and watch a live TOML preview. Opening it on
  a plugin that already has a sidecar loads its current settings so you edit
  rather than start over. The file it writes is still hand-editable, with the
  explanatory header.
- **`.mergedlands.toml` generation, full schema.** The toolkit reads and writes
  the Merged Lands sidecar with the same field names and values the original
  uses - `meta_type`, and per-layer `included` / `conflict_strategy` - so a
  settings file written for either tool works in the other. The generated marker
  beside a merged plugin spells every layer out rather than leaving a blank file.
- **Merged Lands port refined against the OpenMW fork.** The texture fallback for
  an index no `LTEX` defines is now on by default - the smallest valid painted
  texture is substituted so the plugin always loads, and the substitution is
  reported rather than hidden; a CLI run can opt out
  (`substitute_unknown_textures=False`) for the honest pass-through. Height
  encoding also gained NaN/inf guards so a non-finite vertex saturates to a
  valid signed byte instead of corrupting the record.
- **The plugin-diff tree gained the tools the flat conflict list already had.**
  Double-click a record or field in the load-order tree to open the field/object
  diff; the terrain visualisers (3D terrain, terrain diff, path grid), the image
  and NIF viewers, and the record patch-maker are all wired into it and into the
  field diff, so a conflict can be seen and patched without leaving the tree.
- **Image and NIF viewers in the conflict windows.** A conflicting `.nif`,
  texture or icon can be opened and compared across the plugins that provide it,
  from the record and resource conflict views.
- **A search box on the Check Conflicts and Resource Conflicts lists**, and
  **sortable columns in the field-diff conflict list** - click the star, record
  or winner header to sort, click again to reverse (both `ktim816` requests).
- **tes3cmd frontend can now queue curated-list mods, not just yours.** "My
  mods (last sort)" only ever filled the file list from your own custom mods -
  curated plugins were deliberately left out, "the list's job, not yours" - so
  cleaning or resyncing a curated plugin meant adding it by hand. A new **List
  mods (last sort)** button fills the list with everything from the last
  sort's active load order that is NOT one of your custom additions - the
  complement of the existing button - resolved across the same data folders.

### Changed

- **The default conflict strategy is now the load-order winner, not a blend.**
  Where two mods both move the same landscape vertex, Merged Lands used to
  average the two edits (`Resolve`). It now takes the later plugin's edit
  (`Overwrite`) by default - the same answer the load order would give, applied
  per vertex so everything that is *not* contested still merges. Blending every
  contested vertex synthesises a surface neither mod authored and, across a large
  load order, shows up as visible stretching; the OpenMW fork changed its default
  the same way for the same reason. **This changes merged terrain output.**
  Nothing was removed: the magnitude-weighted blend, the curvature weighting and
  the minor/major severity report all still run when a `.mergedlands.toml`
  selects `Resolve` or `Curvature` for a layer - both are one click away in the
  Merge Settings editor. If you preferred the old behaviour, set the layers you
  care about to `Resolve` in the sidecar.
- **In-app HTML views are served through the loopback server first.** The
  terrain, cell-map and comparison views opened as `file://` pages, which some
  platforms (the Steam Deck among them) will not open from disk. They are now
  hosted through the built-in loopback server by default, falling back to a
  `file://` page only if that is unavailable - so the same viewers work
  everywhere, and nothing is written to a temp file that did not need to be. The
  shipped help documents now go the same way: the help window's "Open in
  browser" button was the last view still handing the browser a `file://` path,
  and it now serves over loopback like the rest.

### Performance

- **tes3conv now converts plugins in parallel.** Reading a load order was one
  conversion at a time; it now runs several at once through a bounded worker
  pool (capped at the CPU count, four by default) so the read phase spends less
  wall-clock waiting on the converter. The cap is deliberate - each worker is a
  live tes3conv process plus its JSON, so the pool is bounded to keep peak
  memory to a few conversions rather than the whole load order. Applies to
  Merged Lands' read phase and the on-disk JSON dump.
- **Merged Lands reuses the conflict scanner's cache.** A new compact
  `<plugin>.land.json` sidecar holds just the `Landscape`/`LandscapeTexture`
  records - everything a merge needs, a fraction of a plugin that can run to
  hundreds of MB. When it is present and current, a merge reads terrain straight
  from it instead of re-running the converter, so a merge that follows a
  conflict scan barely touches tes3conv at all.
- **The plugin tree colors the whole load order on its own, not just the
  groups you open.** The plugin summary already judges every record per plugin;
  those verdicts are now kept as a compact index rather than discarded, and the
  tree colors from it. Every plugin row gets its color - so which mods are
  losing work is visible without expanding anything - and a group's records
  color instantly on expand instead of re-reading through tes3conv. And if no
  summary has been taken yet, **opening the plugin view now starts one quietly
  in the background** (no prompt, no report window), so the colors fill in over
  time on their own rather than only where you click. It reads every record
  once, carefully (digests, one pass per plugin), and paints in throttled
  batches, so it never holds a record or freezes the UI.

## 3.1.2

Everything after the 3.1.1 patch. 

The headline is that the conflict viewer stopped being a list. It now says what
*kind* of conflict each record has, shows the load order as a tree you can walk
per mod, and answers "which of my mods is losing work" with a number. Two of
those needed a read path that was quietly quadratic, and fixing it is the other
headline. Also the port if Merge Lands, and a Diff Patcher.

### Added

- **The field diff says what kind of conflict it is, not just that there is
  one.** Red or not red was the wrong resolution: five plugins editing a record
  where nothing is lost looked exactly like five where one plugin's work is
  being discarded, and only the second is worth opening. Fields are now judged
  on the rule the engine itself implies - with the versions in load order, the
  first is the original and the last is what the game uses, and nothing is lost
  so long as every version matches one or the other. Amber means overridden but
  intact; red means somebody's edit is being thrown away.

  The model (`wraithguard/patch/status.py`) is ported from yampt (MIT, Rafal
  Wierzchos) and follows xEdit's "Conflict Status All" / "Conflict Status This"
  naming.

- **A Plugin view: the load order as a tree.** Plugin, then kind of record,
  then record, with the record compared across every plugin that defines it in
  the pane beside it. The conflict list is unchanged and still opens first.

  A flat list answers "what conflicts", which is the right question exactly
  once - when you want a count. Every question after that is about a *mod*:
  what does this one change, where does it lose, is it worth moving or
  patching. 51,946 rows cannot be read that way, and no amount of filtering
  turns a list of records into a picture of a load order. The tree structure
  follows yampt's `nav_tree_model` (file -> type group -> records), which
  follows xEdit.

  Color carries the two axes: text color says what *this plugin* is doing to
  the record, and a plugin row takes the worst of everything beneath it - so a
  branch worth opening looks like one before you open it.

  **Nothing is built or read until it is opened.** A plugin's groups appear
  when the plugin is opened, its records when the group is opened, and those
  are inserted in batches with the event loop given a turn between them, so a
  group of thirty thousand fills in behind you instead of freezing the window.
  The judgement follows the same rule: reading a whole load order with tes3conv
  is far too slow, but reading the group you just expanded takes a moment, so
  each group judges itself in the background and its rows color as the answers
  arrive.

  The per-plugin verdict is always read fresh rather than taken from a Plugin
  summary that has already run. The summary judges the *record* ("is anything
  lost here"), not the *plugin* ("is this the file losing"), and a record-wide
  verdict cannot be turned into a per-plugin one without guessing - a guess
  that would color a plugin as winning a conflict it actually loses, which is
  the single answer this window exists to get right.

  Inside a record, list fields expand into their entries, matched by what they
  *are* rather than where they sit. Comparing entries by position is worse than
  not comparing them: a mod that inserts one item near the top of a leveled
  list shifts everything after it, and an ordinal diff reports every remaining
  entry as changed - one real edit buried in a hundred false ones. Identity is
  per-field and never the index: a reference by its object instance, a leveled
  entry by item *and* level, an inventory entry by item id because the count is
  what gets edited.

  Measured on this corpus: across 127 leveled lists that real mods edit, an
  ordinal comparison flags 1,523 rows and the aligned one flags 788 - with a
  check confirming no genuine addition or removal is lost.

  The alignment idea is from yampt's `content_alignment.cpp`; working from
  tes3conv's decoded JSON means the entries arrive already structured, so what
  is ported is the principle and the per-field identity rules.

- **A Plugin summary, in the conflict window.** The button judges every listed
  conflict and counts the result *per mod* rather than per record: how many it
  edits and loses, how many it wins, how many it redefines without changing
  anything. Worst first, because that is the order worth acting in.

  This is the question a flat conflict list cannot answer and the one that
  actually decides load order - "which of my mods is losing work?" - and the
  answer is a number per plugin, not four thousand rows. Running it also
  colors the conflict list itself, so red now means an edit is being discarded
  rather than merely that several mods touched the record.

  Note that "same as original" is reported, not condemned. An unchanged
  dialogue response is very often deliberate: it holds a line's place in its
  topic.

- **Dialogue position is now a number instead of a warning.** The patch report
  used to say a response's position "depends on" files it does not control,
  which is true and nearly useless. It now resolves each affected topic twice -
  as the load order reads it now, and with the patch appended - and reports the
  actual move: *goes from position 4 to position 9*.

  The placement rule is replayed from `prev_id`, including the one that does
  the damage: a response whose predecessor is nowhere to be found goes to the
  **end** of its topic, where its filters are tested last and may never match.
  Ported from yampt's `dial_info_align.cpp`, and checked against vanilla - it
  reproduces the file order of all 4,111 topics and 36,735 responses in
  Morrowind, Tribunal and Bloodmoon from the link chain alone.

- **Position anchors are reported.** To insert a line mid-topic an author drags
  the neighbouring responses into their plugin unchanged, so the plugin itself
  states where the new line goes. Measured across the 298 plugins in this
  corpus that contain dialogue: 1,729 responses are byte-identical to their
  master apart from `prev_id`/`next_id`, and 1,711 of them - 98% - sit directly
  beside a response the same plugin added or edited. Tribunal and Bloodmoon do
  it 1,125 times between them.

  These look exactly like records with no changes, which is the danger:
  `tes3cmd` lists `INFO` among the types its clean command deletes when they
  duplicate a master, while its own manual warns the duplication is often
  deliberate. The patch report now names them.

- **Greetings get their own wording.** They are numbered buckets matched on
  filters alone, so position is the whole of it - a greeting that moves down is
  a greeting that stops being said.

- **A Patch Builder window.** The patch queue is now something you can see and
  edit rather than a number on a button. It opens beside the conflict list,
  updates as you add to it, and shows every queued record - whole or merged,
  and for a merge, which field came from where. Remove a record, remove a
  single field, or clear the lot; nothing is written until you press Write.

  This exists because queuing a record is a decision, and decisions get
  revisited: you pick a winner, look at three more conflicts, then realise the
  first one should have taken one field from somewhere else. With only a count
  there was nowhere to do that - the only way to correct a mistake was to write
  the patch and start again.

  The rules live in `wraithguard/patch/queue.py`, which imports no widgets:
  re-deciding replaces rather than accumulates, a record is taken whole or
  merged but never both, and a merge left with no fields is dropped because it
  would write the base record unchanged.

- **Merging a record down, field by field.** Carrying a whole record settles a
  conflict by picking a side. Sometimes neither side is right - one mod fixed
  the script, another retextured the mesh - and what you want is a record with
  both. Select a field in the comparison panel, hit **Merge field...**, and
  choose whose version of *that field* to take; everything else stays as your
  load order already has it, so a merge reads as a list of departures rather
  than a rewrite.

  Two things are refused rather than guessed. **Identity** - `type`, `id`, the
  grid - because taking those from elsewhere does not merge a record, it makes
  a different one, which the patch would then apply somewhere you never looked.
  And **a field the chosen plugin does not have**, because that could mean
  "delete this field" or "I misread the panel", and the two produce different
  records.

  The `mast_index` trap arrives here by a second door: a `references` list
  taken from one plugin while the rest of the record comes from another is
  numbered against *its own* plugin's master list, and is remapped against
  that. Using the base record's mapping would repoint every object in the cell
  at a different file.

  A record can be taken whole or merged, never both: carrying it twice would
  leave the patch's own last-wins to decide, so the choice made last in the
  window might not be the one that reaches the game.

- **Record patcher in the conflict viewer.** Pick a conflicting record, choose
  which plugin's version should win, and write the result as one new plugin
  that loads last. TES3 has no partial records - whichever file defines one
  last supplies all of it - so a patch carries whole records, and everything it
  does not carry still comes from the original mods. **No mod file is ever
  opened for writing**; deleting the patch restores your previous behaviour
  exactly.

  The part that is not a copy is `mast_index`. Every reference inside a `Cell`
  carries one, and it is a *position*, not a name: `0` means the file being
  read, `k >= 1` means that file's k-th master. Measured on real plugins,
  `Clean Solstheim_Castle_v1.1` puts 11,972 of its references at 0 and
  `Bloodmoon` all 26,473 of its. Moving such a record into a patch changes what
  position 0 refers to and renumbers everything after it, so copied verbatim
  every placed object in that cell would silently point at a different file.
  References are remapped, and a record whose references cannot be remapped is
  refused rather than written wrong.

- **Merged Lands.** A full port of David Von Derau's Merged Lands (MIT), which
  recovers the terrain a load order throws away. Morrowind resolves a `LAND`
  record by last-wins, so where two mods edit the same cell one of them simply
  disappears - and across 300 plugins here, **19,078 height vertices are moved
  by exactly one mod** and lost anyway, against 8,082 that are genuinely
  contested. Those are free to keep; only the contested ones need a decision.

  The tool builds a reference landmass from the masters, diffs each mod against
  it, merges vertex by vertex, repairs the seams that leaves, and writes one
  new plugin to load last. It carries terrain only - no references, objects or
  scripts - so everything placed in those cells stays where it is, your plugins
  are never modified, and deleting the output restores the previous behaviour
  exactly.

  Available from the main window as **Merge Lands** and from
  `tools/build_merged_lands.py`. You choose where the plugin is written and
  the choice is remembered; the confirmation offers *write here* / *choose a
  different folder* / *cancel* every run, since a merged plugin quietly
  appearing somewhere other than last time is worse than one extra click. If
  the folder is not one OpenMW reads, it says so and gives you the `data=`
  line to add - a plugin outside every data path is invisible to the game, and
  that is a miserable thing to debug. `.mergedlands.toml` sidecars are read with the
  same schema the original uses, so per-plugin settings written for it work
  here.

  Two things are ours rather than the original's. A **slope limiter** enforces
  what `VHGT` can actually store: a vertex delta is one signed byte, so adjacent
  heights cannot differ by more than 1,016 world units, and seam repair pulling
  two borders together can exceed that. And a **curvature-weighted resolve**
  (opt-in) weighs an edit by the structure it introduces rather than by how far
  it moves the ground, so a road cut can outweigh a bulk shift eight times its
  size. Measured: a +500 shift introduces 0.000 radians of structure, a -60
  road cut introduces 0.297.

  Ten correctness faults in the port were found by reading the Rust function by
  function - all ten were silent, and the only signal any of them produced was
  in the game. The last was the merge's own post-condition: the original
  repairs the seams and then repairs them *again*, requiring the second pass to
  find nothing, and we had ported the repair but not the assertion. The toolkit
  now refuses to write a plugin with a surviving tear rather than shipping a
  wall across a cell boundary. They are written up in `MERGED_LANDS.md`
  alongside all 191 functions and where each one lives here.


### Fixed

- **Pages opened in the browser instead of the in-app window, and the app
  could not say why.** `tkinterweb` -- the *preferred* in-app viewer -- was
  never declared in `pyproject.toml`, so no install command brought it and the
  chain fell through to `tkhtmlview`, which cannot `load_file` and cannot draw
  SVG. The trace reported `pywebview=False HTMLViewer=tkhtmlview...` and
  stopped there, because both probes swallowed the import exception whole.

  Three changes. The probes now record the exception, and the trace prints
  `viewers: <name> unavailable -- <error>` beside the summary, so "never
  installed" and "bundled but its DLLs did not come too" stop looking alike.
  `pyproject.toml` gains `html = ["tkinterweb"]` and a `gui` extra that pulls
  everything the interface can use in one command. And the build config gains
  `--hidden-import tkinterweb`, because the import sits inside a `try` and
  **PyInstaller does not follow imports inside a `try`** -- so even an
  installed tkinterweb could be left out of the bundle.

  Also `--collect-submodules wraithguard`: the config relied entirely on
  import analysis, and a subpackage reached only through a mixin fails at
  runtime in one window rather than at build time.

- **`PROJECT_LAYOUT.md` named a data folder that does not exist.** It told you
  to bundle `wraithguard/nif/assets`; the vendored three.js lives at
  `wraithguard/viz/assets` and loads as `assets/three.cjs`. Following the
  instruction would have added nothing and left the 3D view broken.

- **54 private and nested functions had no docstring, and the gate could not
  see them.** pydocstyle's D103 exempts names beginning with an underscore, so
  ruff reported the tree clean while a third of `gui/` was undocumented -- a
  gap between the standard this project states (PEP 257 with Args/Returns/
  Raises, no exemptions for `wraithguard/*`) and the one it could enforce.

  All 54 written, and `test_standards.py` now walks every function in the
  package and fails with file, line and name for any that lacks one. Verified
  by deleting a docstring and watching it fail; protocol stubs whose body is
  `...` are exempt, since they declare a signature and have no behaviour.

- **Aligning a cell's references was quadratic.** Found by the deep audit, in
  code added earlier in this same version. Each new entry was inserted into a
  shared list and then the key-to-index map was rebuilt so the next insertion
  knew where to go -- O(n) per entry, O(n^2) overall. Invisible on an
  inventory of nine items; ruinous on an exterior cell, which can carry
  thousands. Measured on the same input: **3.095 seconds for 8,000 entries
  against 0.002 seconds**, byte-identical output, 1,392x. Now one pass per
  plugin, with tests pinning both the ordering rules and the size.

- **The slope limiter re-sorted every cell on every pass.** `sorted(cells)`
  sat inside the pass loop, so a real load order sorted 17,560 coordinate
  tuples 24 times to produce the same list 24 times. The order exists to make
  the result deterministic and no pass adds or removes a cell, so it is now
  sorted once.

- **Reading many records re-parsed their plugins once per record.**
  `Tes3ConvSession.record_map` caches nothing on purpose - holding every
  plugin's decoded records was multi-gigabyte - which is right for one record
  on demand and quadratic for a batch. Judging 2,000 records that Morrowind.esm
  defines re-parsed its 183 MB JSON 2,000 times, and one cold parse is 14
  seconds. The JSON sidecar cache was already saving the *tes3conv* run;
  nothing was saving the parse.

  `batch_record_fields` inverts the loops: each plugin is read once, only the
  wanted records are kept from it, and the parse is dropped before the next
  plugin is opened, so peak memory is still one plugin's JSON. Measured on the
  real cache: 159 records across 3 plugins took **109 seconds and 477 parses**
  the old way and **0.68 seconds and 3 parses** the new one, with byte-identical
  output. Both the Plugin summary and the Plugin view's on-demand judging now
  use it, and progress is reported in plugins because that is what the work is.

  Batching then exposed the memory side of the same problem. Judging only ever
  compares values for equality, so it never needs to *hold* them - and holding
  them is what runs the machine out of memory: a landscape record flattens to
  27 KB of base64 heights and normals, and a real scan has 51,946 conflicting
  records across roughly two and a half plugins each. Measured: **3.6 GB of
  values against 21 MB of hashes.** So the judging callers ask for a 16-byte
  digest per field instead, and only the display path keeps the values.

- **Two threads could talk to one tes3conv session at once.** The session is a
  single process answering one request at a time down one pipe; a background
  scan and a click on a record would interleave, and each would receive the
  other's answer. That does not fail - it returns the wrong record's fields,
  which is the worst outcome available because it looks like data. All four
  callers now go through one lock, held for a single request, so neither side
  waits more than one record. (The first fix refused to read while a worker ran,
  which was correct but made the window feel broken.)

- **Every dialogue position note was printed once per source plugin.** The
  service called `dialogue_position_risk` in a loop over the sources, but the
  notes are a property of what is being carried, not of any one source - so a
  patch drawing on three plugins repeated each warning three times. A warning
  that repeats is a warning people learn to skim.

- **A hand-written `replace` block was carried through without explanation.**
  Importing a customizations TOML containing a `[[Customizations.replace]]`
  block regenerated the file with that block moved and unlabelled, so it
  appeared somewhere it had never been with nothing to say where it came from
  -- looking exactly like something the tool had invented. Establishing that
  nothing was wrong took a Discord thread and two people reading a
  `plugin_order.yml`.

  Six comment lines now answer it in place: this is yours, this tool only ever
  regenerates insert/append/remove blocks, and -- the part that was previously
  invisible -- momw-configurator's `replace` inherits the position of `source`,
  so when mlox wants the plugin somewhere else that cannot be expressed. The
  note gives the position mlox chose and the plugin it would follow, so the
  choice to convert the block to an insert, or to leave it alone deliberately,
  is the user's and is informed.

## 3.1.1

A single fix, released on its own because it changed how an existing file is
read rather than adding anything.

### Fixed

- **Customizations TOML Blocktype was being ignored on an import from TOML**
  Fixed an issue where importing a Blocktype annotation from the customization
  TOML would skip the blocktype.

## 3.1

The 3.1 release: everything between 3.0 and it. 3.0's own entry below is
exactly as it shipped, so the two can be told apart at a glance, and
`MloxSubsetSort-3.0 release/` is the backup of what actually went out.

Work done *after* this shipped is under 3.1.1 and 3.1.2 above.

The headline is that the emitted TOML could abort a Configurator rebuild
outright (see **Fixed**), which is worth reading before anything else here.
Otherwise: the rule maker now writes every rule the format has and ships a
reference for it, the 3D terrain view was drawn 55x too steep and is now to
scale with its shading fully exposed, and the GUI has 45 automated checks where
it had none.

### Added

- **A lit material view in the texture comparison.** A flat side-by-side view
  cannot compare two normal maps at all - a picture of one is a field of pale
  blue, because what it encodes is how a surface catches light. So each texture
  is also drawn on a lit quad with its own `_n`/`_nh` and `_spec` siblings
  applied, under one light the user can drag, with sliders for key and ambient
  intensity.

  Checkboxes turn diffuse, normal and specular off independently, so the
  lighting stays fixed while the maps come and go and the thing that changes is
  the map rather than the whole scene. Each toggle appears only where such a
  map exists, since a permanently dead control implies a broken feature.

  Two details that are the opposite of the obvious choice: the camera is
  **orthographic**, because a perspective one foreshortens the two quads
  differently and makes them disagree for a reason not in the files; and normal
  maps are loaded **linear, not sRGB**, because reading a field of vectors as
  color bends every one of them before use.

- **Texture comparison** (`mlox_subset/images/compare.py` and `viewer.py`).
  The conflict scan could already say two mods ship the same texture path; it
  could not say whether that mattered. Now it can, with three views because
  each answers a different question: *side by side* ("which do I prefer"),
  *overlay with a wipe* ("what moved" - the eye detects motion far better than
  it compares two things it must look back and forth between), and *difference*
  ("where is the change", the only one that shows a change too small to see).

  Four decisions in it are worth stating, because the obvious alternative is
  wrong in each case:

  - **Different sizes are a finding, not a failure.** A retexture that doubles
    the resolution is the commonest texture conflict in this game. Nothing is
    rescaled - resampling would invent pixels and then report differences in
    the pixels it invented.
  - **Two numbers, not one.** A re-compression nudges nearly every pixel by a
    level; a real retexture moves a few pixels a long way. A single mean ranks
    the first above the second, so the share of pixels changed and the worst
    single-channel move are both reported.
  - **A one-level difference is not a change.** Every tool that touches a DDS
    rewrites it slightly. With a threshold of zero, every recompressed texture
    in a collection reports as 100% changed - true and useless.
  - **Roles are checked before pixels.** Comparing a normal map against a
    diffuse map produces a large, confident, meaningless number.

- **Nineteen more NIF block types**, and a licence worth recording. Greatness7
  relicensed the `es3` library inside `io_scene_mw` under MIT
  ([`cbe18b5`](https://github.com/Greatness7/io_scene_mw/commit/cbe18b558299e14ecd959183e3cf9ea096fe95df))
  after offering to, and `Greatness7/tes3` was already MIT. Reading them found
  two things within the hour:

  - **Confirmation** of this project's hardest-won layout. The typed bounding
    box - where a confident conclusion drawn from two files once broke thirteen
    meshes that already worked - matches `tes3` exactly on both type numbers
    and both widths, derived independently from bytes.
  - **A gap no measurement here could have found.** `NiUnionBV` is a *recursive
    list* of bounding volumes rather than a fixed width, and no file in either
    corpus carries one. A type absent from the corpus produces no failure to
    count, so 100%-of-vanilla and 99%-of-mods said nothing about it.

  Nodes, lights, controllers, triangle strips and more followed, taking the
  categorised NIF sample archive from 624 of 768 files to **754 of 768
  (98.2%)** and the reader from 66 known block types to 89. Each is marked in
  `blocks.py` as *taken* rather than *derived*: a derived layout survived the
  exact-landing test across thousands of files, a taken one is a transcription
  confirmed against however many samples carry that type - sometimes one. Both
  true, not equally well-evidenced.

  **The vanilla and mod figures are unchanged at 100% and ~99%**, because every
  one of these types was absent from both.

- **Every texture format Morrowind and OpenMW use now decodes**, still with no
  third-party dependency. `mlox_subset/dds/` has become `mlox_subset/images/`,
  because it is no longer only DDS:

  | | |
  | --- | --- |
  | DDS | BC1, BC2, BC3, **BC4**, **BC5**, **BC7**, uncompressed, and the Direct3D 10 header form |
  | Targa | plain and run-length encoded, color-mapped, 8 to 32 bits |
  | Bitmap | 1, 4, 8, 16, 24 and 32 bits, palettes, both row orders |
  | PNG | passed through to the browser untouched - it already decodes them better than we would |

  **BC7 was the real work.** A 16-byte block carries one of eight modes, and
  the mode decides everything after it: how many color subsets the block is
  cut into, how wide the endpoints are, whether alpha exists, whether a second
  index set exists, whether a channel was rotated into alpha before encoding.
  Nothing sits at a fixed bit offset. It is defined by roughly six hundred
  transcribed table entries, and a single wrong one produces a correct-looking
  image with a handful of wrong 4×4 blocks - invisible to any test written by
  the same person who transcribed the tables.

  So it is checked against a decoder that shares none of those assumptions:
  **19,380 random blocks across all eight modes and all 64 partitions, matching
  Pillow byte for byte**, plus 512 blocks each for the other formats and real
  files from the corpus. Random bits are the harsh test here - every 128-bit
  pattern is a legal BC7 block, so noise exercises endpoint ordering, P-bits
  and anchor index widths far harder than a photograph could. See
  `tools/check_bc7.py` and `tools/check_images.py`.

  **`pydds` was evaluated and rejected on licence.** It is the closest
  technical fit - BC7 bindings, actively the thing this needed - and it is
  **GPLv3**, which would relicense this entire project. It also depends on
  Pillow, so it would have been additive rather than a replacement. `quicktex`
  is Apache-2.0 and would have been permissible, but is a compiled extension in
  a PyInstaller onefile build. Pillow has never been a dependency here and
  still is not: it is the oracle these decoders are checked against, and
  nothing shipped imports it.

- **Textures are classified by role** (`mlox_subset/images/roles.py`), because
  a normal map is not a picture. Three conventions say what a texture is for
  and all three are real: vanilla puts it in the mesh's `NiTexturingProperty`
  slot, OpenMW infers it from file-name suffixes (`_n`, `_nh`, `_spec`,
  `_diffusespec`) configured under `[Shaders]`, and OSG native meshes name it
  on the texture unit outright. All three are read.

  The **bump slot is deliberately not called a normal map**. Vanilla Morrowind
  does not render bump or normal maps at all; MGE-XE and MCP add the capability
  by repurposing the *environment map* slot, and NifSkope follows that
  convention. What a bump slot contains depends on which toolchain wrote the
  file, so it is recorded as its own role rather than guessed at.

  This is what stops a report claiming a conflict between one mod's
  `tx_rock.dds` and another's `tx_rock_n.dds`, which are complementary channels
  of one material rather than rivals.

- **BC5 normal maps reconstruct their third channel.** The format stores only X
  and Y, because a unit vector's Z follows from them. Leaving blue flat would
  make two genuinely different normal maps compare as identical whenever they
  happened to share X and Y - and comparing a mod's normal map against another
  mod's is a goal of this project, not an edge case. The **DirectX** convention
  is used, matching both engines: green is *not* flipped. Tooling written for
  OpenGL flips it by default, which would report every normal map as differing
  from a byte-identical copy of itself.

- **Light controls in the 3D mesh view**: key intensity, ambient level, light
  angle, and a follow-the-camera mode. Not decoration - a normal map changes
  nothing under flat ambient light, so without a light that moves there is
  nothing to see. Follow-the-camera is off by default and deliberately so: it
  means moving the camera changes the lighting, so two providers can never be
  compared under identical light while it is on.

- **OpenMW auxiliary maps in the 3D view.** Where a `_n` or `_nh` sits beside a
  mesh's diffuse texture, it is offered as a toggle. These exist in a mod
  collection while being mentioned in no mesh at all - the Morrowind NIF has no
  dependable slot for them, so OpenMW finds them by name. The control appears
  only when the collection actually ships one, because a permanently dead
  control implies a broken feature rather than an unused one.

- **BSA archives are read**, so the base game's own assets resolve. Nearly all
  of Morrowind's textures live inside `Morrowind.bsa`; without this every
  base-game mesh looked untextured and every base-game texture looked missing -
  both false. Loose files still win over archived ones, matching the engine, so
  a retexture mod overrides the archive exactly as it does in play.

  Verified against the shipped archive: **11,090 files indexed, 300 extracted,
  every one starting with the magic its extension implies**. That last check is
  the one that matters - an index can be entirely self-consistent and still
  point at the wrong offset, and the reader's own round-trip test cannot catch
  it because the test writer shares the reader's assumptions.

  Written rather than imported. `bethesda-structs` is MIT and would have been
  usable, but pulls in `construct`, `multidict`, `attrs` and `lz4`, ships 49 MB
  of Fallout and Skyrim record formats, and every archive in its own test suite
  is the *post-Morrowind* BSA - a different format that shares an extension and
  nothing else.

- **A node tree beside the 3D view**, listing what a render structurally
  cannot: collision nodes, controllers, properties, and blocks nothing
  references. Orphans are shown rather than dropped.

- **Textured meshes.** UV coordinates, texture references resolved through the
  data folders and archives, DDS decoded to PNG. A **Textures** toggle turns it
  off, because two versions of a mesh wearing the same texture differ in
  *shape* and the texture hides it.

- **The 3D view opens in the in-app viewer**, like every other visualisation,
  rather than the browser. The viewer chain now understands a URL as well as a
  file, since this page is served rather than written.

### Changed

- **One viewport with toggles, not side-by-side panes.** Separate panes each
  framed their own mesh, which is the one thing a comparison must not do: two
  meshes at different scales look identical when each is fitted to its own
  viewport. The frame now covers every provider whether shown or not, so
  toggling never moves the camera.


- **The 3D view is served over loopback, and can still be exported as one
  file.** Viewing starts a server on `127.0.0.1` and hands the browser an
  **8 KB** page instead of a multi-megabyte document; three.js is fetched once
  and cached rather than re-embedded per view. **Export 3D file...** writes the
  standalone version, which is also the automatic fallback when no port can be
  bound.

  Both come from one builder. The difference is confined to how bytes arrive --
  a sink that either base64s a blob into the document or publishes it as a URL
  - and a test asserts the rendering half of the two pages is byte-identical,
  because a fallback sharing no code with the primary path is a second
  implementation waiting to rot.

  The server is deliberately not a web framework. It binds loopback only, on an
  OS-chosen port, requires a per-session token, and **has no filesystem
  mapping at all**: payloads are registered in memory and served by key, so
  path traversal is not defended against, it is absent. `fastapi` + `uvicorn`
  was considered and measured - 14 packages, 34 MB and a compiled
  `pydantic_core` extension, against an app that is currently ~38 MB - to serve
  a fixed dictionary of blobs to one local browser.


- **A 3D mesh viewer.** Select a conflicting `.nif` in the Resource Conflicts
  window and press **View in 3D**: both meshes open side by side, orbitable,
  in one self-contained HTML file.

  three.js r185 is vendored unmodified with its MIT licence beside it. It is
  the **CommonJS** build, which is not the obvious choice and is the only one
  that can work: modern three.js ships ESM only, split across two files, and ES
  module scripts do not load from `file://` - the origin is `null` and the CORS
  check fails. These pages are opened from disk. The CJS build is one
  self-contained file and runs as a classic script behind a three-line shim.
  The orbit controls are ours, because three.js's own `OrbitControls.js`
  imports the bare specifier `'three'` and would drag ESM straight back in.

  Geometry travels deflated and is inflated by the browser's native
  `DecompressionStream`. Measured on a 204k-triangle mesh: JSON decimals
  5.40 MB, base64 typed arrays 4.91 MB (base64's overhead hands most of the
  binary saving back), deflated typed arrays **1.86 MB**. The two-pane demo
  page went from 12.9 MB to 5.0 MB.

  Also measured, because it was worth asking: embedding the raw `.nif` and
  parsing it in the browser would ship **4.37 MB** against 1.86 - the file
  carries normals, UVs, animation and blocks a viewer never draws - and would
  need a JavaScript NIF parser, which three.js does not have and never got
  (the request is still open from 2012).


- **Mesh conflicts now say what the winner costs you.** When two mods ship the
  same `.nif` and the bytes differ, the resource report and CSV say whether the
  winning mesh loses collision, loses animation, drops to a fraction of the
  triangles, or asks for textures nobody ships.

  This is the point of the whole NIF reader. A conflict list tells you one file
  won; it cannot tell you the winner is a low-poly stand-in with no collision,
  and that is the difference between a list you skim and a list you act on.

  It stays cheap by only opening files that already conflict **and** already
  differ in bytes - a subset of a subset - and by caching on content, so a mesh
  body shipped by four mods is parsed once. It reuses the blake2b digests the
  conflict scan already computes, which matters more than it sounds: caching
  the parses alone left hashing as the dominant cost, five seconds over a
  corpus where every parse was a cache hit.

- **A mesh detail panel that reads nothing until you ask.** Selecting a row in
  the resource window reads that mesh, then and only then, and describes every
  provider - shapes, triangles, textures, collision, animation - plus what the
  winner loses against each. Reselecting is free.

- **DDS decoding with no new dependency** (`mlox_subset/dds/`). BC1, BC2 and
  BC3 plus uncompressed surfaces, decoded to RGBA, and a PNG encoder built on
  `zlib` alone so a onefile build gains nothing to bundle.

  Verified against an independent implementation: all 50 textures in the local
  corpus decode **byte-for-byte identically to Pillow**, and every PNG this
  writes reads back through Pillow with the exact pixels it was given. Pillow
  is not a dependency; it was the oracle, in the same role the layout-free scan
  plays for the NIF reader.

- **NIF 4.0.0.0 is accepted.** It differs from 4.0.0.2 in the header and not in
  the layouts, which was measured rather than taken on report: 40 such meshes
  had their version word alone rewritten and every one then parsed identically
  to the layout-free scan. Refusing them was costing 45 files in one mod
  collection for no benefit.

- **`NiSwitchNode` and `NiLODNode`**, which never occur in vanilla and together
  caused 92% of everything that stopped early in a real mod collection.


- **The conflict map is banded like the cell map** -- each of the first five
  counts gets its own color, larger counts group in fives, and the legend has
  one swatch per band instead of sampling a gradient. Same reasoning as the cell
  map: a linear ramp normalised against the worst cell rendered one, two and
  three conflicting records as three near-identical greens, and those are the
  counts that decide whether a cell is worth opening. The two maps are read one
  after the other, so banding them differently would have been the worse trap.

  **Scaled to the true maximum now, not the 95th percentile.** The percentile
  clamp existed to stop one forty-conflict cell flattening every ordinary cell
  to green -- a real problem for a continuous ramp, and one banding solves
  outright, since an outlier lands in the open-ended top band and costs the
  lower bands nothing. The legend now describes the range the map actually has.

  The page's client-side redraw (focusing one plugin) **looks a count up in a
  table** rather than re-implementing the ramp in JavaScript. The duplicated
  curve was the likeliest thing to drift between the focused and unfocused
  views; a lookup cannot drift, because there is only one copy of the
  arithmetic. `severity`, `severity_stops`, `legend_stops` and
  `saturation_point` were removed with it -- all four had become dead code held
  alive only by their own tests.

- **The customizations TOML now uses `insertBlock`.** A run of consecutive
  custom plugins is one block on one anchor instead of one `insert` per plugin
  chained on its predecessor. Besides being far shorter to read, it removes a
  real failure: anchors are matched by *substring* and more than one match makes
  momw-configurator abandon the cfg it was building, so chaining gave every
  plugin its own chance to collide. Inserting `Wares.esp` into a list that ships
  `Better Wares.esp` used to abort the whole rebuild; it now applies cleanly.
  The anchor is checked for uniqueness before it is written, falling back to
  anchoring `before` the following line when the preceding one is ambiguous.
- **Disabling your own mod no longer writes a `removeContent`/`removeData`
  block.** The Configurator rebuilds the cfg from the curated list plus these
  customizations, so a mod we simply stop inserting is already gone -- the block
  did nothing except clutter a file people hand-edit. Removals are now emitted
  only for what the curated list owns, for plugins and data paths alike. Without
  a `plugin-order.yml` there is no curated list to consult, so the old
  presence-based behaviour stays as the fallback.

- **The cell map's colors are now banded**: 1, 2, 3, 4 and 5 mods per cell each
  get their own color, then 6-10, 11-15, and so on. The distinctions that matter
  are crowded at the bottom of the range -- one, two and three mods in a cell are
  different situations, while 23 and 24 are not -- and a continuous ramp
  normalised against the busiest cell on a big map rendered all of the low counts
  as the same dark blue. The legend lists every band, so it is now the map's key
  rather than a sample of a gradient. Above 16 bands the top one becomes
  open-ended (`76+`): a ramp is only readable while its steps are.

- **Wider color ranges on both maps.** The severity ramp went from three stops
  to five: with only green → yellow → red the whole middle of a busy map
  collapsed into one narrow yellow band, so cells with genuinely different
  conflict counts looked identical. Coverage now has its own seven-stop ramp
  (slate → blue → periwinkle → violet → amber), deliberately *not* green-to-red,
  because coverage is not badness -- ten mods touching a cell is normal in a big
  load order -- and it should not be mistaken for the conflict map at a glance.
  Both legends are now generated from the same ramp the map draws with, so they
  cannot drift apart, and the conflict map's client-side recoloring is handed
  the stop table as data instead of re-implementing the curve in JavaScript.
- **Out-of-range cells are reported, not silently dropped.** One corrupt grid
  coordinate would stretch the map to millions of pixels, so filtering them is
  right -- but the page now says how many were dropped rather than quietly
  rendering an incomplete map.

### Fixed

- **A patched dialogue response lost its topic.** Found by reading a patch a
  user had actually built: it contained one `INFO` record and no `DIAL`. A
  `DialogueInfo` carries no topic of its own - the engine attaches it to the
  last `Dialogue` it read, so the response's meaning comes from its position in
  the file. Carried into a patch alone, there was nothing for the engine to
  attach it to.

  The response in question was *"Now, what was I going to do today?"*, voiced by
  `Idl_IF005.mp3`, belonging to the `Idle` topic - with nothing in the patch
  saying so. A patch now carries the owning topic immediately before the
  response, once however many responses share it.

- **The Merge field... dialog appeared to freeze the toolkit.** It was parented
  and made `transient` to the *main* window while the conflict list - a
  separate window - was the one in front. So the modal opened behind what you
  were looking at, and its `grab_set()` swallowed every click on the conflict
  list: indistinguishable from a hang. It is now parented to the window it
  belongs to, positioned over it, and raised and focused before it takes input;
  closing it with the window manager releases the grab too.

- **A carried-through `replace` block now says it is carried through.**
  *(Shipped in 3.1.1, above.)* A user
  asked publicly whether a `[[Customizations.replace]]` at the bottom of their
  exported file was normal. It was theirs - written by hand to reconcile a
  plugin momw names `CORE PATCH` with the `BASE PATCH` they have installed.
  Regenerating the file moved it, so it appeared somewhere it had never been
  with nothing to say where it came from, looking exactly like something the
  tool had invented. Establishing that nothing was wrong took a Discord thread
  and two people reading a `plugin_order.yml`.

  Six comment lines now answer it in place: this is yours, this tool only ever
  regenerates insert/append/remove blocks, and - the part that was previously
  invisible - momw-configurator's `replace` inherits the position of `source`,
  so when mlox wants the plugin somewhere else we cannot express that. The note
  gives the position mlox chose and the plugin it would follow, so the choice
  to convert the block to an insert, or to leave it alone deliberately, is the
  user's and is informed.

- **The 3D mesh view could not open a vanilla mesh.** Reported on Linux:
  "cannot read .../Data Files/meshes/b/b_n_argonian_m_head_02.nif: No such file
  or directory". Nothing was wrong with the path - **most of Morrowind's meshes
  are not files.** They live inside `Morrowind.bsa`, and plenty of mods ship
  theirs the same way. The view read `<folder>/<path>` and gave up when that
  missed.

  The tell was that the *texture* comparison in the same window worked
  perfectly: `TextureResolver` has always fallen through to the archives, and
  only the mesh side went straight to the filesystem.

  Mesh resolution now lives in `mlox_subset/nif/vfs.py` rather than in the
  window that needed it - finding a game asset is not a user-interface concern,
  and a GUI module cannot be tested without a display, which is exactly how the
  gap survived. Loose files still win over archived ones, as they do in the
  game. When a mesh really is missing, the message now says both places were
  searched instead of blaming the path.


- **The served 3D page failed with "THREE is not defined".** The CommonJS
  build needs a shim around it -- globals before, namespace after -- and the
  served path emitted the `<script src>` with neither, so the library ran
  against an undefined `exports`. The shim now wraps the library in both modes.


- **The mesh findings never reached the GUI.** The analysis pass had one
  caller: the command line. The Resource Conflicts window ran the scan without
  it, so the feature existed and was unreachable from the app. It now runs
  there too, and a column marks the rows with a finding (`!`) or an unreadable
  mesh (`?`) so they are visible without selecting anything.


- **UV data follows the set count, not the `has_uv` flag.** Meshes carrying
  `num_uv_sets=1` with `has_uv=0` write the UV data anyway; trusting the flag
  skipped it and desynchronised the rest of the block. Confirmed by an
  invariant rather than by "it parses": with the count as the gate,
  `num_triangle_points` comes out as exactly three times `num_triangles`.

- **The bounding box is typed, not fixed-width.** Type 1 carries a full
  transform (64 bytes); type 0 carries 20. Found by separating the two
  populations - the type word is 1 in all 27 blocks that parse and 0 in every
  mesh that would not - after a first attempt that took a single 20-byte width
  from the failing files alone and broke 13 that had been working. An
  unrecognised type is now refused rather than guessed.

- **A miscounted total in `--verify`.** "unverifiable but incomplete" is a
  subdivision of "unverifiable", not a category beside it, and the total summed
  the tally - so a run over 80,197 files reported 81,026. A total that
  disagrees with its own parts quietly discredits every other number in the
  report.


- **The NIF reader now reads every mesh Morrowind ships.** Against the 7,343
  meshes of a vanilla install: **7,339 identical to a layout-free cross-check,
  0 stopped early, 0 diverged.** It was at 85.5% when this run started.

  The four exceptions are not files the reader struggles with. They are files
  where the *cross-checking scan* finds more blocks than the header declares -
  its known false-positive mode, where a node happens to be named like a type -
  so it cannot serve as a reference for them. They are now checked against the
  header count instead of being skipped, because excluding a file behind a
  limitation of the check rather than of the reader teaches nothing.

  Twenty-one block types were added to get there, one at a time, each confirmed
  by landing exactly on the following type name *and* by agreeing with a scan
  that uses no layout knowledge at all. Skinning (`NiSkinInstance`,
  `NiSkinData`), morph targets, the twelve particle types, texture effects, UV
  animation, cameras, path controllers and embedded images.

  Every layout was derived by reconciling block lengths, never by assumption,
  and the derivations are recorded at the layouts and in `NIF_PROVENANCE.md`:

  - `NiParticleSystemController` is a fixed 154-byte head plus `count * 40`,
    confirmed across 51 fixtures with five distinct counts. That also proves
    nothing follows the array, since a trailing field would offset all 51.
  - Two `NiRotatingParticlesData` fixtures with 1000 particles differ by
    exactly 16000 bytes, which identified an optional 16-byte-per-particle
    rotation array behind its own flag.
  - `NiTextureEffect`'s tail is `4 + 4n + 91` across four observed shapes. Its
    counted entries hold values like `0x0b741950` - exporter memory addresses,
    not block indices - so they are counted and stepped over rather than
    offered as links a caller might try to follow.
  - `NiMorphData` writes its interpolation word even when the key count is
    zero, unlike every other key group in the format. Both readings were run
    against all 26 fixtures: "always written" lands on 26, the alternative on 3.

  Where fields could not be identified from the bytes they are stepped over as
  *measured spans* with names that admit it - `emitter_parameters`,
  `unidentified_tail`, `path_parameters`, `projection`. The width is what the
  rest of the file depends on, and an invented field name is worse than an
  admitted gap because it gets believed.


- **`NiTexturingProperty` truncated any mesh with more than one decal.**
  `texture_count` is a slot count, not a cap of seven. On `7decals.NIF` it
  reads 13, and the reader stopped 156 bytes short - exactly six more slots at
  26 bytes each. This was the worst class of bug in the reader: it stopped
  *inside a block type the reader claims to support*, so it produced
  confidently wrong output rather than an honest gap. 11 files in the corpus.

  `--verify` now separates the two cases explicitly, since a single list of
  stops had been burying these under hundreds of ordinary coverage gaps.


- **A provenance record for the NIF reader** (`NIF_PROVENANCE.md`). Where every
  field layout came from, what was deliberately not read to derive it, and the
  worked derivations in full so they can be re-run instead of taken on trust.

  It is careful not to overclaim. "Clean room" is a term of art meaning two
  isolated teams, and this project has one author and no wall, so the document
  says so plainly and describes what was actually done: an independent
  implementation from public documentation and from direct observation of files
  the user lawfully owns, under a recorded policy of not reading incompatible
  sources. A document whose only value is that it can be trusted is the wrong
  place to claim more than happened.

  It also draws the line around NifSkope explicitly - permitted as an *oracle*
  ("is this parse right?"), never as a *source* ("what are the fields?"), since
  its display is generated from `nif.xml`, which `CREDITS.md` rules out.

- **The NIF reader now checks itself against a scan that shares none of its
  code** (`mlox_subset/nif/scan.py`, `tools/check_nif_layouts.py --verify`).

  The layout reader walks a file by knowing how wide every field is, which
  gives it a specific failure mode: one wrong width desynchronises everything
  after it, and the result is not a crash but a plausible wrong answer. The
  scan recovers the block list using no field layout at all, so it cannot fail
  the same way, and the file's own header says how many blocks there should be
  - so a scan that miscounts disqualifies itself instead of misleading.

  It replaces an externally supplied census that turned out to undercount
  property blocks: `x/ex_s_longhouse_blue.nif` really has 53 `NiMaterialProperty`
  blocks where the census recorded 9, confirmed independently by the scan and
  by NifSkope. Beyond being wrong, the census was a file of unclear provenance;
  a reference generated from your own installed game raises no such question and
  works on mod folders too.

  The first version of the scan was wrong and the self-check caught it. Every
  string in a NIF is length-prefixed, so "u32 length then that many bytes"
  matches a node called `Bip01` as readily as a type name, and it over-counted
  522 of 556 files. Adding NIF's naming convention as a second filter took that
  to 553 of 556. That trade is documented in the module: the scan can no longer
  find a type named arbitrarily, only one named the way every type in this
  format is named.

  Against the corpus: 156 files identical, 397 a clean prefix, **zero
  divergences**. `--verify` also separates the two kinds of stop, which a single
  list had been burying - a file stopping on a type the reader *claims to
  support* is a layout bug, while one stopping on an unimplemented type is a
  gap. That split immediately surfaced 11 real bugs under 397 gaps.


- **`NiGeomMorpherController` was one byte short**, and it was the only
  alignment bug in all 7,319 vanilla meshes.

  Every affected file read a type name of `\x00NiMorphData` - the correct name
  behind a leading NUL, which is exactly what a cursor one byte early looks
  like. With the byte consumed the next `u32` reads 11 and the next 11 bytes
  read `NiMorphData`. It is 0 in every observed file, so it is named
  `trailing_flag`: the name says where it sits, not what it means, because the
  corpus does not say what it means.

- **A desynchronised cursor was reported as an unknown block type.** That
  blamed a missing layout for what was a wrong field width, and inflated the
  missing-type count with files that were really layout failures. The two are
  now distinguished, and the missing-type ranking changed as a result.

- **Stop reasons could carry raw binary into logs and terminals.** A
  desynchronised read produces arbitrary bytes, and those were interpolated
  into the message unescaped - one survey printed an embedded NUL and a run of
  high bytes to stdout. Messages are now escaped, length-bounded, and asserted
  `isprintable()`.

- **The census loader silently dropped records.** 17 of 7,319 records share a
  line with the next one, and splitting on lines lost *both* halves each time -
  quietly, since a mangled record simply fails to parse. That removed 34 files
  from every comparison. Records are now matched by shape rather than by line,
  and a mismatch between records present and records parsed is reported.

- **Files that stopped early were classified as over-reporting.** Excess
  outranked truncation, so 172 truncated reads were filed under the wrong
  heading. Truncation now wins, because excess is only evidence about the
  reader when the reader reached the end.


- **A rule reference, in the app** (`MLOX_RULES.md`). The rule maker can now
  write every rule the format has, which made "what should I write?" the harder
  question. The reference answers it, organised by what you are trying to *say*
  rather than by rule name, and it opens from the **Help** menu and from a
  **Rule guide** button inside the rule maker - offline, rendered by the same
  viewer as the Read me.

  It is written from scratch rather than copied. The conventions it describes
  are the community's and are credited as such, with a link to the guideline
  page as the authority; the wording and the examples are ours. A test checks
  that every rule kind the rule maker offers is actually described in it, so the
  two cannot drift apart, and another checks the document is in the build
  manifest - a Help entry that works from a checkout and opens empty in the
  release is otherwise found only by a user.

- **Declare your own grass.** Holding back what `openmw.cfg` already calls
  groundcover only helps a mod that is already installed *and* declared. One you
  just added is in neither place, so you can say so once: a `groundcover=X.esp`
  line in a subset file, `groundcover = [...]` in the TOML form, `--groundcover`
  on the command line, or the **Declare as groundcover** field in Options. The
  plugin is then kept out of `content=` and written as `groundcover=` in both
  the patched cfg and the emitted customizations (as an `append` entry, which is
  how the Configurator writes a groundcover line).

  Its `data=` folder is still inserted normally, deliberately: OpenMW has to be
  able to find the file for the groundcover line to mean anything.

- **Conflicts can now be seen, not just listed** (`mlox_subset/viz/`). Four
  self-contained HTML views, generated from data the tool already had and
  opened from the Conflicts and field-diff windows:
  - a **conflict map** plotting every colliding record onto the world grid,
    with a breakdown of *what* is being edited (terrain shape, NPC navigation,
    the cell record) rather than a bare count. This is an **alternative** to
    the cell map, not a change to it: that map answers which mods *touch* a
    cell, this one answers which mods *edit the land record and path grid* in
    it and how those edits conflict. The two are independent views built by
    separate buttons -- neither links to or depends on the other, so neither
    can be left broken by the other failing to generate. The cell map's own
    SVG is untouched.
  - a **terrain height difference**, decoding every contributing plugin's
    `VHGT` to absolute heights and showing the **chain of edits** that produced
    the cell: each step diffs a plugin against the one immediately before it in
    load order, red where that step raised the ground and blue where it lowered
    it, opening on the winner's own step. Landscape records do not merge -- the
    last plugin to touch one replaces it wholesale -- so "what did this plugin
    change" is a question about its predecessor, not about the eventual winner. This is the view that makes landscape diffs
    honest: heights are stored as cumulative deltas, so moving **one** vertex
    changes every byte after it and two nearly-identical cells look completely
    different in the raw field.
  - a **path-grid graph**, drawing the navigation mesh with edges the winner
    added in green and removed in red. A plugin that *only* removes edges has
    likely rebuilt its path grid by accident, which strands NPCs and which
    nothing else in the toolchain reports; the page says so explicitly.
  - a **3D terrain surface** you can rotate, with each plugin's version
    switchable in place. Since grown a good deal: see **Fixed** for the vertical
    scale and **Changed** for the relief shading, contours and controls.

  All four are dependency-free and work offline -- no CDN, no external script,
  matching the cell map's existing guarantee. The 3D view is hand-rolled on a
  2D canvas for exactly that reason. The severity palette (green/yellow/red)
  follows `merged_lands` (MIT), which established it for TES3 land conflicts.
- **A Help button** on the main window, offering the Quick start and the Read me
  rendered as readable pages with a contents sidebar. Handing the `.md` to the
  operating system was rejected -- what opens is whatever happens to be
  associated with `.md` on that machine -- so the Markdown is rendered by the
  app itself, offline, with no CDN and no JavaScript. Both documents are now
  bundled into the frozen build.
- **A "Format reference" view** beside a record diff: every subrecord the record
  type is documented to contain, whether the game requires it, how wide it is,
  and the named fields inside the struct ones. A diff says what changed; this
  says what it was. Built from the new TES3 schema (see below), and offered only
  for record types the reference actually covers, so the button can never open
  an empty window.
- **Fields in the diff window are labelled in the file format's own terms** where
  the correspondence is known: `vertex_heights` is also "VHGT - Height Data
  (struct, 4,232 bytes, optional)". Where it is *not* known the field is left
  unlabelled -- a confidently wrong label would send a reader looking in the
  wrong place, which is worse than no label at all.
- **MWSE and MW-Enhanced script functions now disassemble.** 360 opcodes the base
  game has no equivalent for, taken from `customfunctions.dat` (a data file in
  MWEdit's own format, installed by the MWSE updater -- not MWSE source; see
  `CREDITS.md`). Calls to them are marked in the listing, because a script using
  one will not run at all without that runtime installed.
- **Fixed: `XFileWriteFloat` disassembled one operand short.** MWEdit's function
  table omits its filename parameter, so every call to it desynchronised the rest
  of the instruction stream. Corrected against UESP's documented syntax and the
  three sibling `XFileWrite*` functions, which all take the filename first.
- **"Tidy old HTML views"** on the main window (default on, remembered between
  runs). Every generated map and terrain view is timestamped so successive ones
  can be compared, which means the folder accumulates -- and on a big load order
  a single conflict map is megabytes. On close, the newest three of each kind are
  kept and older ones removed, along with their sidecar data folders. Two
  guarantees: it only ever deletes files matching one of this tool's own
  filename stems **plus** a timestamp -- never a blanket `*.html` sweep, and
  specifically never an un-timestamped page you saved yourself -- and with the
  box unchecked nothing is removed at all.
- **A generated timestamp on the cell map**, matching the other HTML views. An
  hour-old map that looks identical to a fresh one is a real trap when several
  are sitting in the same folder.
- **Scrolling and resizable panes on the conflict map**, matching the cell map:
  the map and the worst-cells list each scroll independently and can be dragged
  taller.


- **Grass mods are no longer inserted as `content=`.** Reported by a user as
  "it toggles on ALL mods, including mods flagged as grass mods". A folder scan
  cannot tell a grass mod from any other mod -- it walks a directory and takes
  every plugin it finds -- so a shared mods folder put grass plugins into the
  subset alongside genuinely new content, and they were then written as
  `content=` in both the patched openmw.cfg and the emitted TOML. Since the
  plugin was already on a `groundcover=` line, it ended up declared **twice**:
  OpenMW loaded the grass through the groundcover system *and* spawned every
  blade as a real object, which is precisely the cost groundcover exists to
  avoid, arriving silently.

  Any plugin the cfg declares on a `groundcover=` line is now held out of
  `content=`, and the run says which plugins it held back and why. The decision
  is made on **what your cfg declares**, never on the filename -- a `*grass*`
  or `*groundcover*` pattern would wrongly hold back a plugin like
  `deleted_groundcover.omwaddon`, which is ordinary content (a real case, in
  the project's own sample cfg). The `groundcover=` lines themselves are never
  touched, and the mod's `data=` path is still written, since OpenMW has to be
  able to find the file for its groundcover line to work.

- **The 3D terrain view is shaded like a relief map.** A greyscale *hillshade*
  carries the shape and a hypsometric *tint* (green valleys through tan and rock
  to pale summits) is composited over it at 55%, adjustable from 40% to 75% or
  off. Keeping them as two layers is the point: flat-filling one blended color
  per face -- what it did before -- fuses "which way does this face" with "how
  high is it" into a single number, so neither could be read on its own.

  **Shaded per pixel, not per face.** The mesh is 32x32 after sampling, so a
  face is tens of pixels across and its edges were plainly visible as facets on
  what should be a smooth hillside. Interpolating the normal and the height
  across each triangle costs a lookup and a few multiplies per pixel and removes
  them. The light is fixed to the *terrain* rather than the camera, so turning
  the model turns it under the light like a real object -- a light pinned to the
  viewer keeps every slope equally lit however you rotate it, which is the one
  thing hillshade exists to prevent.

  **Contour lines**, derived in the same pass from the height already
  interpolated at each pixel. The interval is a round number (1, 2 or 5 times a
  power of ten) chosen to put about a dozen lines on the cell, and it is named in
  the readout -- a contour without a stated interval measures nothing. Line width
  is divided by the local slope so lines stay a constant width on screen instead
  of fattening on flat ground, and where the spacing would fall below three
  line-widths the lines are dropped rather than allowed to merge into a dark
  smear over exactly the cliffs the hillshade is describing. Paper maps drop
  them for the same reason.

  **Isometric and Top down buttons.** Neither viewpoint can be hit by dragging:
  true isometric needs a pitch of arcsin(tan 30 degrees) so all three axes
  foreshorten equally, and top-down needs an exact right angle.

  **Every setting is exposed** on a control panel: shading mode, hillshade
  on/off, light count, scale count, sun azimuth and altitude, tint palette and
  opacity, contours, and vertical exaggeration. Nothing was replaced to add
  them - the defaults reproduce the view exactly as it stood, including the
  light direction, which was a hard-coded vector and is now the same direction
  written in degrees. (Exposing it revealed that the vector's own comment
  claimed north-west while the vector was south-west; the vector was right.)
  Controls that cannot act grey out rather than disappearing, and **Reset**
  restores all of them from one block of defaults rather than a hand-maintained
  list.

  **Multidirectional lighting** (3 or 6 lights) spreads lights evenly around the
  compass at the chosen altitude, weighted toward the primary azimuth. One light
  leaves whole faces in flat black where nothing can be read; several fill those
  shadows without flattening the relief. Total brightness is unchanged - the
  weights sum to one and all lights share an altitude, so flat ground is lit
  identically at one light or six and only the shadow side moves.

  **Multiscale shading** blends slopes measured over three window widths, because
  a narrow window describes texture and a wide one describes landform, and one
  radius has to choose.

  **Three tint palettes**: hypsometric (default), a rainbow in the order Turbo
  popularised, and greyscale. The rainbow is written from our own stops rather
  than lifted from Google's table - the ordering is the useful part and is a
  fact about rainbows. It resolves small differences far better than a
  sequential ramp, which is both why it is offered and why it is not the
  default: it implies boundaries the ground does not have.

  **Both shading modes are switchable** from the panel: relief by default, the
  original flat-shaded facets one click away. A faceted surface makes the mesh
  itself visible, and "where are the vertices" is occasionally the question
  being asked. The *geometry* is identical in both - the vertical scale is a
  correctness matter and not a style, so switching shading can never bring back
  the distortion the flat view originally shipped with. A test asserts exactly
  that. Contours work in either mode.

  The tint ramp is handed to the page as a lookup table rather than
  re-implemented in JavaScript, the same decision as the conflict map's band
  table and for the same reason. 256 samples, which puts the largest step
  between neighbours at two units per channel -- at 64 it was seven, which shows
  as a band on the ramp's steepest segment.

- **The 3D terrain view was drawn 55x too steep.** Reported as "from the top it
  looks correct, but from the side the slope is way too extreme" -- which is the
  signature of a *normalised* height axis, because looking straight down hides
  the vertical entirely and only an oblique view shows it.

  Heights are in world units, and 65 vertices span a cell's 8,192 units, so
  there are 128 world units between adjacent vertices. The renderer plotted x
  and y as vertex *indices* but scaled height to a constant 110 units --
  `((z-lo)/span)*110` -- so every cell was drawn the same height on screen
  whatever its actual relief, on a footprint 32 units wide. A cell with 512
  units of relief should stand 2 units tall; it stood 110. **The exaggeration
  was worse the flatter the terrain**, which is exactly why gentle hills read as
  cliffs.

  Height is now divided by the real world-unit spacing (times the sampling
  stride, which widens the horizontal step and would otherwise reintroduce the
  bug at 2x). A 45-degree slope in the world is now a 45-degree slope on screen,
  which is the property the tests assert. A **Vertical** control offers 2x, 5x,
  10x and 25x for reading genuinely flat terrain, defaulting to 1x -- and the
  height readout says so whenever the view is exaggerated, so a distorted shape
  can never be mistaken for a true one.

- **The emitted TOML could abort the Configurator outright, and did.** Found in
  a real generated file: 389 insert entries over 2,229 lines, and one of its
  anchors fatal.

  - **`data=` inserts never got the `insertBlock` treatment.** That change
    landed for `content=` only, so the data half still wrote one
    `[[Customizations.insert]]` per path -- 372 of them in the reported file,
    152 sharing a single anchor. They are now one block per contiguous run: 389
    entries become 39.

  - **A data anchor is now checked for uniqueness, and widened when it is not.**
    The Configurator matches anchors with `strings.Contains` against whole
    lines and treats more than one match as **fatal for the entire run** -- it
    returns a nil cfg, so nothing is applied. `_anchor_is_unique` existed but
    was wired only into the content path. In the reported file
    `...\UvirithsLegacy\Data Files` was chosen as an anchor while
    `...\UvirithsLegacy\Data Files\Addons` was also a real line, so the anchor
    matched twice.

    Rather than give up on an ambiguous anchor, the emitter now *widens* it to
    the whole cfg line, which is very often unique where the bare value was
    not, because the line carries delimiters the value lacks:
    `data="...\Data Files"` is not a substring of `data="...\Data Files\Addons"`
    -- the closing quote ends it. The same widening fixes a long-standing
    content-side case: `Wares.esp` is a substring of `Better Wares.esp`, but
    `content=Wares.esp` is not a substring of `content=Better Wares.esp`. That
    ambiguity previously forced a fallback to the other neighbour; now the
    natural anchor survives. Where widening cannot help -- an unquoted path
    that is a prefix of another has no delimiter to widen to -- the other
    neighbour is still tried, and only then is the ambiguous anchor emitted
    with its warning, because a rebuild that stops and says which line was
    ambiguous beats a cfg quietly missing mods.

  - **The `after` reversal had to go with it.** N separate inserts sharing one
    `after` anchor each land immediately after that same line, so they come out
    reversed and were deliberately *written* reversed to compensate. A block is
    placed as a unit and keeps its own order, so carrying the reversal across
    would have silently inverted every run anchored that way. Both directions
    are now pinned against `simulate_configurator_apply`.

  The equivalence harness had modelled two forms -- chaining each insert on the
  previous one, and a single block -- but never the third the data emitter
  actually used, N inserts on one *fixed* anchor. That is why none of this was
  caught. It is covered now, along with the data emitter end to end.

- **The app could refuse to start over drag and drop.** `HAVE_DND` recorded
  whether the *Python* package `tkinterdnd2` imports, and every drop-target
  registration then assumed the **tkdnd Tcl package was loaded into the
  interpreter** -- which is a different fact, and only true when the root
  window was built with `TkinterDnD.Tk()`. Where they disagree (a
  half-installed tkdnd, a frozen build that shipped one side without the
  other), the first path field raised `TclError` during construction and took
  the whole window build with it. No window, and a traceback pointing at a text
  entry rather than at the missing package.

  Registration is now guarded and probes the interpreter rather than the
  import, so a missing tkdnd costs exactly what it should: no drag and drop,
  Browse buttons instead, and the banner that says so now tells the truth
  instead of reporting on the import.

  Found by running the new Tk suite on a real desktop for the first time --
  the suite built a plain root, every test errored during setup, and the test
  bug and the product bug were the same mistake.

- **Six defects found by auditing the release's own new code.** Each is fixed
  with a test, and each test was verified by re-introducing the defect and
  confirming a red run. Five of the six were in code written for 3.1, which is
  the point of auditing new work rather than only reviewing it.

  - **A rule could silently lose a plugin.** mlox reads a line beginning with
    whitespace as message text, so a name typed into the rule maker with a
    leading space vanished from the rule -- and the rule still loaded, still
    looked right, and simply did not apply to that plugin. Verified against the
    real loader before fixing. Names are now stripped.
  - **`table()` could silently drop rows** (`viz/html.py`). It paired rows with
    per-row attributes using `zip`, which stops at the shorter list, and the
    list that runs short is the attributes -- so a caller one attribute shy lost
    a *table row*. On the conflict map that means losing a conflict. The
    project's blanket `B905` exemption claims every `zip()` was reviewed
    individually; this one had not been. Now padded.
  - **A conflict record with `plugins` as a string produced ten proposals about
    single letters** (`rules/derive.py`). A bare string is iterable, so
    `"A.esp"` where `["A.esp"]` was meant was iterated by character. That module
    exists to keep guesses from being presented as facts, so confident nonsense
    is the one output it must never produce.
  - **`@@Section`** when the field is labelled `@section:` and the guidelines
    write sections as `@Name`, so typing the `@` -- the natural thing to do --
    doubled it.
  - **An out-of-range highlight priority rendered no mark at all**, silently,
    which is not what asking for one means. Now refused.
  - **A dead `_REF` regex** in `rules/authoring.py`, defined and never used.

  A sweep for the same shapes elsewhere found no others: no `TODO`/`FIXME`
  markers, no unreferenced private names, and the docs renderer emits no
  `<script` under any input tried against it.

### Internal

- **A headless Tk smoke job in CI** (`tests/test_gui_smoke.py`, run under
  `xvfb`). The GUI is excluded from the hermetic suite and from mypy because it
  needs Tk, which left it with no automated coverage at all -- and the last two
  defects to reach a user were both there. The job builds the real application
  and checks that every button exists and is bound, that no two widgets are
  gridded into the same cell, and that each window opens with content in it. It
  fails if the tests *skip*, since a skip would otherwise pass green having
  checked nothing.

  **Extended** to the things a checklist reads past: every shipped Help document
  renders to a real page, every log theme applies and repaints, the backups
  window replaces itself instead of stacking, a format reference opens for six
  record types rather than the one, and settings survive a save and load --
  each string field, each checkbox, and the rule list in order.

  That last one generalises: a test compares the keys `_gather_settings` writes
  against the keys `_load_settings` reads, because an option saved but never
  loaded is written on every exit and discarded on every start, with nothing
  erroring and the file looking correct. The manual `SMOKE_TEST.md` pass is now
  scoped to what a test cannot judge -- whether the output is *right*, and
  whether the screen is readable.

  **16 tests to 42, and run for real:** 42 passed, 0 skipped on Windows 11 /
  Python 3.14.5 / pytest 9.1.1. The expected count is recorded in
  `SMOKE_TEST.md` because a suite that quietly collects 38 instead of 42 has
  lost four checks and still reports green.

  Zero *skipped* is the harder half of that. A skip means the check did not run,
  and the first version of this suite hid its most important test behind one:
  the case covering the drag-and-drop bug below needed a second Tk root, which
  the environment declined to give it, so the check silently did not happen.
  It is now simulated on the existing root instead and cannot skip. CI fails the
  job on any skip for the same reason.
- **76 annotation-only imports moved under `TYPE_CHECKING`**, and ruff's `TC`
  rules enabled so they stay there. Safe without exception because every module
  uses PEP 563 string annotations and nothing introspects them at runtime;
  verified by importing all 53 modules in a fresh interpreter, not just by a
  green suite.
- **`lint_plugins` decomposed** (201 lines -> 88, over seven small checkers).
  Byte-identical output confirmed against a probe that trips every lint branch
  at once.
- **CI now tests 3.10, 3.11, 3.12 and 3.13** -- every version
  `requires-python` promises, rather than just the two ends.

- **A native TES3 record schema** (`mlox_subset/tes3fields/schema.py`, generated
  by `tools/gen_tes3_schema.py`): 46 record types, 313 subrecords, 62 with parsed
  struct layouts, built from UESP's format-page tables. 56 of those layouts
  declare a plain byte count, and all 56 agree with the sum of their parsed
  members -- which is how four parser defects were found and fixed, each of which
  had silently dropped a field.
- **`_build_controls` split by panel** (435 lines -> 34, largest piece 99). It was
  a flat wall of widget construction, which is the shape of code that makes
  adding one button a nervous edit; the Help button that landed in the same
  release is a two-line change because of it.

- **The cell map generator moved out of the engine** into
  `mlox_subset/viz/cellmap.py`, with its CSS and JS in
  `mlox_subset/viz/cellmap_js.py` as plain constants (`CODE_REVIEW.md` §29). It
  was 216 lines of HTML/CSS/JS in one f-string sitting in the middle of the sort
  engine, with every brace doubled -- `REMAINING_WORK.md` flagged it as
  effectively uneditable, and that is why it could not grow the features asked
  of it. It is now ten small functions that each return a fragment, and the
  client assets need no escaping at all. `mlox_subset_sort.py` keeps the public
  name as a delegation, so nothing that imported it had to change.
  `tests/test_viz_pages.py` adds 85 tests over the result, five of which were
  verified by injecting the real defect and confirming a red test.

## 3.0

Two headline changes.

**1. The engine is now a real package.** What was a single monolithic script is
split into `wraithguard/` - 7 subpackages, 33 modules - and
`wraithguard_toolkit.py` is now the engine and CLI rather than a monolith: it
imports from those packages like any other caller. The GUI and the tests import
from them directly too, so each name has exactly one import path. What changed
is that the pieces are now separable enough to test and read individually.

That is not bookkeeping - **it is what surfaced the correctness fixes in this
release.** Splitting the code exposed API that existed but was never called,
and twice now a dead accessor has turned out to be a real bug hiding in plain
sight: the `[SIZE]`/`[DESC]` fix below is `PluginFileIndex.usable`, written and
then never wired up, which meant rules asserted matches for plugins that were
not on disk. The suite grew to **984 tests** over the course of the split
(374 at the midpoint), alongside a differential baseline that pins 41
behavioural observations against a real 687-plugin load order - which is what
made a refactor this size possible without taking sorting behaviour on trust.

**2. The theme picker now themes the entire GUI, live** - window, buttons,
frames, tabs, lists and entries, not just the log panel, and switching
re-themes every open window immediately.

Also here: script `bytecode` and `variables` fields are decoded in the
field-diff window, and the PEP-conformance and blind-except passes.

### Added

- **Translation marking, complete.** `wraithguard/i18n.py` provides gettext
  lookup, plural handling and language auto-detection (`$MLOX_LANG`
  overrides), and **every user-facing string is marked** - buttons, labels,
  tooltips, dialogs, and the report/status messages that were built with
  f-strings, converted to named-placeholder form
  (`_("Loaded %(count)d files") % {"count": n}`) with `ngettext` for counted
  messages. `locale/wraithguard_toolkit.pot` is the extracted English template
  (**393 messages**), regenerated by the new **`tools/make_pot.py`**:
  standard-library only, so it works on Windows without GNU `xgettext`, and
  AST-based, so a `_()` inside a docstring is correctly not extracted. Pure
  data output (plugin names, `content=` lines, section banners) is
  deliberately unmarked. The pipeline was proven end-to-end against a
  compiled test catalogue - translation, plural selection, English fallback.
  No language ships yet; with no catalogue installed every lookup returns the
  English source unchanged.
- **`tools/check_placeholders.py`** - the checker that makes the placeholder
  form safe to use at scale: for every marked string formatted with `% {...}`
  it verifies the `%(key)s` names against the dict's keys in both directions
  (a mistyped key is otherwise a *runtime* `KeyError`, which the suite cannot
  reach in the GUI), and rejects positional `%s` in marked strings outright
  because translators reorder words. Proven against deliberately broken
  inputs in `tests/test_i18n_placeholders.py`; runs in CI and the gate list.
- **`-v/--verbose` on the CLI**, wiring up the levelled-logging foundation
  that shipped with the package split: diagnostics about the run (an
  unparseable rule file, a failed CSV write) now go to **stderr via
  `logging`** - WARNING and worse by default, `-v` adds progress, `-vv`
  per-item detail - while the report you asked for stays on stdout, pipeable
  and clean. In the GUI the same diagnostics land in the log panel as before.
- **Coverage floor.** The measured full-suite coverage (54%, branch) is now
  enforced with `fail_under = 52`, set slightly below the honest number so it
  ratchets upward instead of blocking the next change.
- **PEP 639 licence metadata**: `license = "MIT"` as an SPDX expression plus
  `license-files`, replacing the deprecated table form; pinned by a new
  standards test alongside the existing PEP conformance suite.
- **mypy now gates the entire codebase** - all **38** files, up from 28.
  Every module, including both legacy scripts, is fully annotated (the engine
  went from 19/200 typed arguments to 200/200; the GUI from 2/84 to 84/84) and
  PEP 257 clean, so every `D`/`ANN` exemption and `ignore_errors` override was
  deleted rather than relaxed. Turning the checker on found real bugs, not just
  style: two functions declared `list[str | Path]` parameters that - `list`
  being invariant - could not accept the `list[str]` their callers actually
  build (`PluginFileIndex`, `check_predicates`; both now `Sequence`); the
  tes3cmd worker could dereference a `None` staging path; and seven
  hand-written annotations were flatly contradicted by the code they described.
  The window mixins now declare the attributes they expect from their host
  `App` in a `TYPE_CHECKING` block, so that coupling is checked instead of
  implicit.
- **The packaging metadata is now exercised, not just declared.** CI runs
  `python -m build`, and the suite asserts that every package and module the
  metadata declares exists on disk - a `[build-system]`/`[project]` pair can
  be syntactically valid and still unbuildable. Building it for the first time
  confirmed the wheel is sound, and that the `setuptools>=77` floor PEP 639
  requires is genuinely newer than some distros ship (it fails loudly, which
  is correct). A companion check asserts every name in `__all__` resolves.
- **18 new built-in themes** (23 total): Monokai Pro, Tokyo Night, Night Owl,
  Nord, Shades of Purple, GitHub Dark, Catppuccin Mocha, Ayu Dark, Cobalt2,
  SynthWave '84, Winter is Coming, Material Dark, Bluloco Dark, Palenight,
  Poimandres, Noctis, Panda and City Lights - each with the scheme's published
  syntax palette *and* hand-filled chrome (window/button/field colors) from
  its own UI slots, so the whole app re-themes, not just the log panel.
  Dracula and the One Dark palette (as "Atom One Dark") were already built in
  and are unchanged.
- **Landscape and path-grid fields are decoded in the field-diff window.**
  Previously only a script's `bytecode` and `variables` were; everything else
  stored as binary showed as base64, which is actively misleading in a diff -
  two landscape cells differing by one vertex produce *entirely* different
  base64, so a one-vertex nudge read as "completely different". Now the five
  `LAND` grids (vertex heights, normals, colors, texture indices, world map)
  render one terrain row per line, with heights reconstructed to absolute
  world units, and a path grid's `connections` renders as a per-point
  adjacency list. Two of these are only meaningful beside a sibling field -
  heights need their `offset`, edges need their `points` - so the whole record
  is passed to the decoder, the same way `bytecode` uses the record's `text`.
  Validated against real plugins and real tes3conv output, which is what caught
  a decoding bug worth naming: tes3conv **prefixes `connections` with a uint32
  count** (100% of 717 path grids checked), and left in place that prefix
  shifts every edge by one slot - silently attributing each path point its
  *neighbour's* connections.
- **`theme_template.json`** - a commented, import-ready starting point for
  custom themes, sitting next to the app. Covers the 9 required fields, the 7
  optional syntax-token roles (and what each falls back to), and the optional
  `"chrome"` override object with all 11 window-color keys. Imported as-is it
  reproduces the default palette exactly, so it doubles as a reference for
  what the built-in "Dark (default)" theme actually is.

### Changed

- **The engine was split into the `wraithguard/` package.** Seven subpackages
  by concern - `rules/` (mlox pattern matching, parser, expression front-end),
  `sort/` (graph primitives + load-order engine), `configurator/` (openmw.cfg
  read/simulate/emit), `plugins/` (file location + header metadata), `net/`
  (rule and curated-order downloads), `mwscript/` (compiled-script decoding),
  `gui/` (Tk theming, widgets and the window mixins),
  `momw.py`/`versions.py`/`tracing.py`/`i18n.py`. `wraithguard_toolkit.py` briefly
  re-exported the moved names so the split could land without touching every
  call site; that shim was removed before release, and the GUI, CLI and tests
  now import from the packages directly. The package was held to a
  stricter standard than the legacy scripts while they caught up (full typing,
  PEP 257 docstrings, no silent excepts); by the end of 3.0 that standard
  applies to every shipped file, enforced in `pyproject.toml`.
- **The two largest functions were decomposed.** `compute_plan` went from
  **644 lines to 105** and `build_and_sort` from **476 to 119**, each split
  into helpers named for the pipeline stages their own comments already
  marked. Bodies moved verbatim, so report and trace output are unchanged -
  and the 41-observation differential baseline stayed green throughout, which
  is the only reason a refactor of the two functions whose output *is* the
  product was attempted at all.
- **The GUI was split too** (the second half of the same job):
  `wraithguard_toolkit_gui.py` went from ~5,600 lines to ~3,200, with the
  separable pieces moved **verbatim** into a new `wraithguard/gui/`
  subpackage - `theme.py` (chrome palette, theme parsing, the live restyle
  walk, the JSON/HTML highlighters), `widgets.py` (tooltip, queue writer,
  path field, drag-reorder listbox, typeahead), and the two window groups as
  mixins the `App` class inherits: `t3.py` (`Tes3cmdMixin`, the tes3cmd
  front-end) and `conflicts.py` (`ConflictWindowsMixin`, the record/resource
  conflict windows and field diff). `app_base_dir()` moved with them. Every
  name is re-imported by the main module, so behaviour, the smoke-test
  instructions and the build config are unchanged. The exemptions the moved
  code arrived with were then paid off in this same release (see the mypy
  entry above), so `wraithguard/gui/` now meets the package standard rather
  than the legacy one. Its runtime verification is the SMOKE_TEST.md §2/§5/§6
  run, since there is no Tk in the hermetic suite.
- **The theme picker now themes the whole GUI, live** (task #43). What was a
  log-panel-only syntax setting now drives an app-wide chrome palette:
  window, buttons, frames, tabs, entries, lists, scrollbars, tooltips,
  pane-divider grips and console-style panes all follow the selected theme,
  and switching it re-themes every open window immediately (a ttk.Style
  re-configure for the ~160 ttk widgets, plus a recursive walk over the live
  widget tree for the plain-tk remainder). Built-in presets carry hand-tuned
  chrome from each scheme's published UI palette; base16 imports take theirs
  from the base00–base04 UI slots; native-JSON imports may supply an optional
  `"chrome"` object - and any chrome color not given explicitly is derived
  from the theme's background (lightening dark themes, darkening light ones),
  so every existing imported theme keeps working unchanged. With the default
  theme the GUI looks as it always has.

### Fixed

- **Open field-diff viewers now follow theme switches fully.** The runtime
  re-apply walk recolored an open diff window's chrome and text background
  but left its syntax-token tags (json_key/json_string/html_tag/...) on the
  previous theme's colors; the walk now re-runs `style_json_syntax_tags`
  with the new theme on any Text widget that has those tags. Found in smoke
  testing, which is exactly what it is for.
- **ttk widget colors now apply in the compiled .exe.** The GUI picks a
  color-capable ttk base theme (`clam`, falling back to `alt`/`default`/
  `classic`) rather than silently swallowing a failed `theme_use("clam")` and
  landing on a Windows-native theme that ignores color options - the reason a
  frozen build previously left the main window's buttons/frames/tabs on the
  default grey while the log panel (a plain-tk widget) themed correctly. The
  active base theme is now traced, as is a build stamp (version + whether the
  run is frozen + build time) - a stale `.exe` is otherwise indistinguishable
  from a code bug, and the Log panel now shows the running build on every start.

- **A latent `NameError` in `compute_plan`.** `for line, is_new, _ in
  data_result:` bound `_` as a function-local, which would have made every
  `_()` lookup earlier in that same function raise. Harmless until the gettext
  marker was introduced, and caught immediately by ruff's `F823` when it was -
  the throwaway targets are now named (`_anchor`, `_is_new`).
- **`[SIZE]` and `[DESC]` rules no longer assert a match for plugins that are
  not on disk.** These predicates fall back to "assume true" when the plugin
  cannot be inspected -- mlox does the same, deliberately, to avoid raising a
  warning it cannot substantiate. But mlox gates that on having *no data
  directory at all* (`self.datadir is None` in its `ruleParser`), whereas this
  tool applied it whenever an individual plugin was not found.

  With readable mod folders and one missing plugin, every `[SIZE]`/`[DESC]`
  rule about it therefore claimed a size or description match for a file known
  not to exist -- which can fire a `[Conflict]` or `[Requires]` warning that
  is simply wrong. Now distinguished via `PluginFileIndex.usable`.

  The bug survived earlier audits because `testdata/` has no `data=`
  directories, so the index is unusable there and the old behaviour was
  correct. It is now covered by four tests, including the readable-directory
  case that reproduces it.

### Documentation

- The field-diff tree has a tooltip: double-clicking is now discoverable, and
  it says which fields are decoded (`bytecode`, `variables`) rather than shown
  raw.
- The **Check Conflicts** tooltip mentions script disassembly, which it
  predated.

### Internal

- **CI and coverage measurement** (`CODE_REVIEW.md` §9.3, §8.5).
  `.github/workflows/ci.yml` runs the whole gate list - ruff, black, mypy,
  `check_undefined`, `make_pot --check`, pytest - on Python 3.10 and 3.13, and
  installs `zstandard` so the 3 bytecode tests actually run instead of skipping.
  Coverage is configured in `pyproject.toml` with branch tracking, the GUI
  omitted (it cannot be imported without Tk, so counting it would report a
  meaningless ~0%), and deliberately **no `fail_under` yet** - the floor should
  be set from the first real CI run rather than guessed. `--cov` is passed by CI
  rather than baked into `addopts`, so a plain local `pytest` still needs
  nothing but pytest.
- **`CODE_REVIEW.md` is now labelled as the running log it always was**, with a
  §16 reconciling its older "roadmap" and "recommendations" sections against
  what actually shipped. Notably: §15's list of oversized functions predates the
  split and misses the largest one (`compute_plan`, 545 lines). The re-export
  shim §15 recommends deleting was deleted before release (§23), which is why
  3.0 makes no `core.<name>` compatibility promise to be held to later.
- **`BLE001` (blind-except) is now enforced.** All 68 `except Exception` sites
  were reviewed individually: 28 narrowed to their provable raise-set
  (`ValueError` for TOML/JSON decode, `(OSError, ValueError)` for the
  documented `fetch_url_bytes` contract, `(OSError, SubprocessError)` for
  checked `subprocess.run`, `tk.TclError` for stale-widget calls), and 40 kept
  broad with a `# noqa: BLE001` and a stated reason - untrusted rule-file
  input, worker-thread top levels that report tracebacks into the log, optional
  third-party imports, and deliberate "unexpected" backstops. Rationale in
  `CODE_REVIEW.md` §13. No behavioural change intended; the full test suite and
  the differential baseline re-ran green after each narrowing.
- **PEP conformance is verified rather than asserted.** `tests/test_standards.py`
  mechanically checks 15 PEPs that define a standard for this codebase -- PEP 8
  (now including **naming** and **import order**, which were never enforced),
  257, 484/526, 563, 585/604, 3120, 263, 3131, 328, 440, 621, 561, 594, 632,
  394, 518/517, 508, 420. Enabling the missing ruff rulesets found 18 issues.
- **`[project]` metadata and a `[build-system]` table** now exist (PEP 621 /
  518), with `py.typed` (PEP 561) so a consuming type checker stops silently
  ignoring the package's annotations.
- **mypy is clean and now gates.** It found 22 errors when first enabled --
  every one in a hand-written annotation, including a `Sequence` the body
  concatenated and an int-typed dict holding floats.
- **PEP 20**: the one mechanically checkable line ("Errors should never pass
  silently. Unless explicitly silenced.") is now a test. It found two silent
  `except: pass` handlers with no stated reason.

- **Compiled scripts are now readable in the field-diff window.** Double-click
  a `bytecode` field and you get a disassembly -- named instructions with their
  operands -- instead of a wall of base64. Previously any script edit at all
  looked like a total rewrite, because the whole blob changed.

  The listing is deliberately honest about its limits. Morrowind's compiler
  stores expressions (the `x == 1` in an `if`) as semi-textual data rather than
  opcodes, so no table-driven disassembler can decode a whole script. Anything
  not recognised is printed verbatim as offset/hex/ASCII and the walker
  resynchronises on the next known opcode, so it never desyncs and never
  invents an instruction. A `; decoded: N%` header tells you how much of the
  stream was accounted for.

  When the record carries its source text, that is used to suppress false
  positives: an opcode value occurring by chance inside expression data is only
  decoded if the script really calls that function. On the test corpus this
  took false positives from 52 to zero.

- **The `variables` field is decoded too.** It carries the script's local
  variable names under the same base64+zstd wrapping, so the diff previously
  showed only that the blob differed, never *which* locals changed. It now
  lists them in declaration order.

  Worth noting how close this came to shipping wrong: the field has a 4-byte
  length prefix, and a first pass that split straight on NUL produced a junk
  leading "name" on all 118 corpus scripts -- one variable too many, every
  time. Checking against the record headers caught it. With the prefix
  stripped, the body length matches both the prefix value and
  `header.variables_length`, and the name count matches
  `num_shorts + num_longs + num_floats`, across all 120 records tested.

- **Opcode table rebuilt from MIT-licensed sources only.** The table is
  generated from MWEdit's `Functions.dat` by `tools/gen_opcodes.py`, plus one
  compiler-internal opcode (`_SetReference`) measured from real scripts rather
  than copied from anyone. An earlier draft merged in MWSE's `OpCodes.h`, which
  is **GPLv2** -- that data has been removed. See `CODE_REVIEW.md` §10.

- **Attribution corrections.** `tes3cmd` is by John Moonsugar (MIT), not Paul
  Halliday; `tes3lint`'s evil-GMST table now carries its MIT notice inline; and
  abot's `missing_pathgrids` / `cell_conflicts` are credited properly, with the
  note that only their ideas were used, never their code.

## 2.3

- **Type-to-jump in every list.** Click a list (plugin order, data paths,
  rule files, tes3cmd plugins, backups) and just start typing a name:
  prefix match first, substring fallback, press one letter repeatedly to
  cycle its matches, Backspace edits, Esc clears. The panel title shows
  what you've typed; the buffer resets after a short pause.
- **Configurator dry-run preview on every TOML export.** The emitted
  customizations are applied to a simulated fresh curated cfg using a
  faithful re-implementation of momw-configurator's own apply logic
  (cfg/custom.go: substring matching, insert/replace/remove/append order,
  same-anchor stacking quirks, ambiguity aborts) and the result is verified
  against the sorted order - `VERIFIED` in green when the round trip is
  exact, a red `MISMATCH`/`PREVIEW ABORTED` with details when it isn't. What
  the Configurator will do to your cfg is now known before it runs.
- **Save Check.** Pick an `.omwsave` and every content file it depends on
  (the SAVE record's DEPE list) is verified against the sorted, enabled
  order - OpenMW refuses to load a save with missing plugins, so this warns
  before an export orphans a character.
- **Backups window.** Lists every backup this tool, tes3cmd and the
  Configurator leave behind (`.preclean.bak`, `.masterfix.bak`, `name~1.esp`,
  timestamped `.bak-*` / `.backup.*`) across the data folders, with
  restore-over-original and delete.
- **Rule maker hardening** (checked against the mlox rule guidelines). A rule
  that lists the same plugin twice is now rejected - ordering a plugin relative
  to itself is a self-cycle mlox would discard. And when a new `[Order]` rule
  contradicts the frozen curated (MOMW) order, the maker warns before writing
  that mlox will discard those orderings (it never reorders the curated list),
  so you don't get a silently-ineffective rule. Engine cycle handling was
  re-verified against the guidelines: conflicting orderings are discarded (no
  hang), user-file rules win over base rules, and the curated order is never
  broken. The comment field now hints at the `(Ref: ...)` citation convention.
- **Rule maker.** A "New Rule..." button on the rule-files panel writes mlox
  rules without knowing the syntax: pick `[Order]` / `[NearStart]` /
  `[NearEnd]`, build the plugin list by grabbing the selected rows from the
  plugin panel (their displayed order becomes the rule order), typing names
  (wildcards and `<VER>` allowed, validated with the same regex the parser
  uses - a rule that writes is a rule that loads), add an optional `;;`
  comment, watch the live preview, append. Rules go to a personal file
  (mlox_base/mlox_user are refused - "Update Rules..." would overwrite them)
  that's auto-added LAST in the rules list, so your rules win conflicts.
  This is how rules for modern mods get made; contribute good ones upstream.
- **Configurable download sources.** A "Sources..." button on the rule-files
  panel opens a dialog for pointing the two updaters at a fork or mirror if
  upstream moves: an mlox-rules URL template (must contain `{name}`, filled
  with `mlox_base.txt`/`mlox_user.txt`) and a plugin-order.yml URL. Both
  persist in settings, blank means the built-in defaults, and
  `$MLOX_RULES_URL_TEMPLATE` / `$MLOX_PLUGIN_ORDER_URL` still work as env
  overrides. Downloads are validated before anything is written regardless of
  source. (The plugin-order.yml default now points at the current upstream
  location, `.../momw/momw/data_seeds/data/plugin-order.yml`, with the GitLab
  API raw endpoint as a fallback.)
- **Tooltips stay on screen.** A tooltip on a right-edge or bottom-edge widget
  (common when the window is maximized) is now clamped to the screen - it
  slides left to fit and flips above the widget when there's no room below,
  instead of being cut off past the edge.
- **Two-row action layout.** The action buttons are split across two compact,
  left-aligned rows - primary + read-only analysis on top (with the status
  label trailing), tools below - so the growing toolset doesn't crowd into one
  long row.
- **Update plugin-order.yml button** (next to its path field). Downloads the
  current MOMW plugin-order.yml, trying the website then the site's GitLab
  repo (`$MLOX_PLUGIN_ORDER_URL` overrides for mirrors). The download must
  parse as plugin-order data with hundreds of entries before a single byte
  is written - an error page or moved URL can never clobber the file - and
  the old copy is kept as a timestamped .bak.
- **Update Rules button.** Downloads the current `mlox_base.txt` /
  `mlox_user.txt` from the actively maintained rules repo
  (github.com/DanaePlays/mlox-rules - the same source plox uses and mlox
  1.1+ auto-updates from) over the matching configured files, keeping
  timestamped backups; shows each file's age first. Personal rules files
  with other names are never touched.
- **New lint checks:** `[TWIN]` - an active `.omwaddon`/`.esp` whose
  `.omwscripts` sibling sits in the same folder but isn't in the load order
  (or vice versa), which silently disables a mod's Lua half; `[EXP-DEP]` -
  scripts calling Tribunal/Bloodmoon-only functions in a plugin that doesn't
  master the expansion (tes3lint's !TB-FUN/!BM-FUN, comment-aware).
- **Watchdogs:** `[STALE]` warns when `delta-merged.omwaddon` /
  `deleted_groundcover.omwaddon` / `S3LightFixes.esp` is older than active
  plugins (the merge no longer reflects the load order - re-run the
  Configurator); the GUI warns on Export when openmw.cfg changed on disk
  since the Sort.
- **`--lint` CLI flag** for the same checks the GUI Lint button runs.
- **Unconstrained mods keep YOUR declared order.** The subset was being
  alphabetized on input, so mods that no rule or dependency constrains landed
  at the end A→Z instead of in the order written in your subset file /
  customizations TOML (or scan order). Declaration order is now preserved
  (de-duped, not sorted). *(user feedback)*
- **Multi-line mlox expressions parse correctly.** An indented line inside a
  [Note]/[Conflict]/[Requires] body is only message text when no bracket is
  open - mlox conditions like `[ALL a.esp ⏎ [NOT b.esp] ⏎ c.esm]` continue
  across indented lines, and treating the continuations as message text
  truncated the condition (e.g. the Uvirith's Legacy "Children of Morrowind"
  note fired for people without Children of Morrowind, with the lost
  condition text leaking into the message). *(user feedback)*
- **removeContent / removeData etc. are emitted one entry per line**, matching
  the style of MOMW's own documentation examples instead of an unreadable
  single line. *(user feedback)*
- **Every emitted insert is annotated with its REAL constraint.** The
  `after=` in the generated TOML is the mod's chained position (documented
  Configurator semantics, kept deliberately - see below), but a comment above
  each insert now says *why* the sort put it there: `# constraint: must load
  after 'X'` (header master or mlox rule), `must load before 'X'`, an mlox
  NearStart/NearEnd hint, or `# no ordering constraint -- positional only`.
  The generated file reads like dependency documentation without betting the
  load order on the Configurator's undocumented same-anchor stacking
  behaviour. *(user feedback)*
- **Ambiguity warnings, verified against momw-configurator's source.** Its
  `cfg/custom.go` matches `after`/`before`/`source` values with
  `strings.Contains` against whole cfg lines and hard-errors on multiple
  matches - so a filename nested inside another (`Incantation.omwscripts`
  inside `content=Incantation.omwscripts.esp` - a real pair on a real list)
  breaks the run. Worse, `remove*` entries use the same substring match with
  NO multi-match error: every matching line is deleted **silently**
  (path-like values instead match exactly / by suffix). The emitted TOML is
  now checked both ways and collisions are flagged with the exact lines.
  Warn-only; output unchanged. Also confirmed from source while in there:
  same-anchor `before=` inserts stack in file order but same-anchor `after=`
  inserts stack in REVERSE file order - undocumented either way, which is
  why this tool keeps explicit chained anchors.
- **Cell map: "Focus on mod" filter** (the good idea in cell_conflicts.pl).
  A dropdown above the map - customs first, starred - dims every cell the
  chosen mod doesn't touch, filters both cell lists to match (combined with
  the existing text filter), and summarizes its footprint: how many
  exterior/interior cells it touches and which other mods share those cells,
  ranked by overlap. One click answers "what does this mod actually edit,
  and who else is in those cells?".
- **Lint: native tes3lint-style checks.** A Lint button runs ports of the
  worthwhile tes3lint / missing_pathgrids.pl diagnostics directly on the
  plugin binaries (VFS-aware, no perl needed): `[EVLGMST]` - the 72 evil
  GMSTs, flagged only when name AND value match tes3lint's table so
  deliberate changes aren't accused (cross-validated: tes3cmd clean removes
  exactly the ones we flag); `[FOGBUG]` - interior cells with AMBI fog
  density 0.0 (black-void bug), exact port including the behave-like-exterior
  exemption; `[NO PATHGRID]` - new interior cells with no pathgrid anywhere
  in the load order (improves on the reference script, which missed grids
  supplied by later plugins); `[HEADER]` - customs with a blank
  author/description. Vanilla masters and merged/multipatch artifacts are
  skipped, like the reference scripts do.

## 2.2

Sort-engine correctness, a conflict-detection fix, faster repeat scans, and UI
polish.

**Load-order engine (correctness)**

The subset sorter now places your custom mods properly instead of leaving many
of them stuck or dumped at the end:

- **Customs already in the cfg are no longer frozen in place.** The frozen chain
  is now built from the **curated list only** - custom mods already present in
  `openmw.cfg` are bridged over, so they can actually be re-sorted against the
  curated list and against each other. (Previously each custom was locked between
  its current neighbors and mlox rules couldn't move it.)
- **Header-master dependencies are honored.** Each custom plugin's TES3 header
  masters are read (from the cfg's data= folders *and* the data paths being
  added this run), and it's forced to load **after** every master it declares.
  Applied only to customs; the curated list is never touched.
- **Customs interleave - position comes from the whole graph, both directions.**
  A custom's place in the list is resolved from **all** of its graph neighbors,
  transitively:
  - *"After" anchors (preferred):* a custom lands right after the latest-loading
    non-master thing it must load after - a curated plugin (header master *or*
    mlox rule) or **another custom**, resolved through custom→custom chains. A
    patch of a patch of a custom mod follows its whole chain to the right spot.
  - *"Before" anchors:* a custom with no dependency anchor but an mlox rule
    saying it loads *before* something is placed just before its earliest such
    successor. Previously these customs kept their end-of-list position, and
    when the frozen chain reached their curated successor, the sort stalled
    there and dumped **every** pending custom in one alphabetical block - the
    "big block" bug.
  - Circular derivations are detected and skipped (a "before B" custom can't in
    turn be used to anchor B), `.esm` predecessors give no position signal
    (they'd cluster everything at the front), and truly standalone customs plus
    `.omwscripts` go to the end, where the Configurator would append them too.
- **Rule files parse correctly: plugin names with spaces no longer shatter.**
  `[Order]`/`[NearStart]`/`[NearEnd]` blocks were split on *all* whitespace
  instead of per line, so any rule mentioning a multi-word plugin name
  (`Friends & Frens - TR.ESP`, `Beautiful cities of Morrowind.ESP`, most of
  mlox_base…) dissolved into junk tokens - the rule silently didn't apply, and
  stray wildcard fragments matched plugins they were never about, creating
  bogus edges (and a bogus mid-list cluster). Rules with spaced names are now
  enforced, and edges only come from rules that really name the plugin.
- **Full parser audit against the reference implementations** (mlox-master's
  `ruleParser.py` and plox's `parser.rs`), fixing every divergence found:
  - *Rule headers only start at the beginning of a line* (both references
    require this). Previously a message line mentioning e.g. "[Order]"
    mid-sentence started a phantom rule block and corrupted block boundaries.
  - *[NearStart]/[NearEnd] are position hints, not ordering chains.* They were
    being chained like [Order], inventing edges between unrelated plugins
    (mlox_base's [NearEnd] alone linked Merged Objects.esp → Mashed Lists.esp
    → …). They now pull matching customs toward the start/end, edges permitting
    - real mlox semantics.
  - *mlox_user.txt rules now beat mlox_base.txt in conflicts*, matching mlox
    (which reads user rules first so they win). Precedence was inverted.
  - *Order-block lines are parsed like the references:* a name runs to a
    recognized plugin extension with trailing junk dropped (mlox), multiple
    extension-delimited names per line are accepted (plox), and conditional
    `[DESC …]`/`[SIZE …]` qualifier lines inside Order blocks are bridged over
    as not-installed phantoms exactly like mlox treats them.
  - *[Conflict]/[Requires]/[Note] message lines are identified by indentation*
    (mlox's actual rule) instead of by content-sniffing, which had turned
    thousands of indented mlox_base message lines that mention a plugin name
    into phantom logic operands - source of false conflict/note warnings.
    Header-line comments now also appear in the warning text.
  - *Smaller parity fixes:* UTF-8 BOM no longer hides a header on a file's
    first line; `[DESC]` predicates with brackets inside their `/regex/`
    tokenize correctly; `[SIZE]` accepts OpenMW plugin extensions.
- **ESM-first.** Master-type plugins (`.esm`/`.omwgame`) now tie-break before
  ordinary plugins, so a custom master with no rule floats up into the master
  block instead of sinking to the bottom.
- **The sort is deterministic run to run.** Rule-pattern expansion and the
  anchor resolver used to iterate Python sets, whose order is randomized per
  process - so a fresh app launch could produce a different (equally valid)
  order than the last one. All graph iteration now happens in a fixed order;
  the same inputs give the same output every time.

- **tes3cmd clean is now VFS-safe (staged).** tes3cmd only understands one
  flat "Data Files" directory, so on an OpenMW multi-folder setup it couldn't
  see a plugin's masters - cleaning without masters gives wrong results. Clean
  now stages each plugin into a private Morrowind-shaped folder (minimal
  Morrowind.ini + Data Files with the plugin's masters, hardlinked when
  possible and cached across runs) and runs tes3cmd there; the cleaned result
  is copied back only on success, with a one-time `.preclean.bak` of the
  original. Plugins whose masters can't be found are skipped outright, files
  are cleaned masters-before-dependents in load order, and a "MOMW
  needs-cleaning" button queues exactly the plugins plugin-order.yml flags.
  Verified against real tes3cmd: duplicate-of-master records removed, new
  records kept, original untouched. **multipatch was removed** - it needs the
  entire load order in one flat directory (unfakeable for a multi-GB setup),
  and OpenMW/MOMW users get merged leveled lists from delta-plugin instead.
- **Master-size resync is now done in-app, not by tes3cmd.** tes3cmd's
  `header --synchronize` assumes one flat "Data Files" directory; on an OpenMW
  multi-folder layout it can't find the masters and writes **empty sizes**
  into the plugin header (observed corrupting real plugins). The tes3cmd
  window's resync now resolves each master across ALL data folders and
  rewrites only the 8-byte size fields (one-time `.masterfix.bak` per file,
  idempotent, verified byte-exact). Headers zeroed by a bad tes3cmd sync are
  flagged by the master check and repaired by the same resync. Also, a
  manually-entered tes3cmd path now wins outright or errors - it never
  silently falls back to another copy found on the system.
- **tes3cmd frontend.** A `tes3cmd` button next to Resource Conflicts opens a
  frontend for tes3cmd (auto-detected; the compiled tes3cmd.exe from the MOMW
  Tools Pack is preferred, the pure-perl script works when perl is installed):
  clean plugins, `header --synchronize` to fix `[MASTER SIZE]` notes, view
  headers, or build multipatch.esp. "My mods (last sort)" fills the file list
  with your customs located across the data folders (including pending ones);
  output streams to the log; modifying commands confirm first and rely on
  tes3cmd's own backups. Morrowind.esm, Tribunal.esm and Bloodmoon.esm are
  **never cleaned** - even a careful GMST-preserving clean rewrites bytes
  other content depends on and causes in-game failures - the frontend skips
  them with a warning rather than trusting tes3cmd's own name check.
- **Plugins with master problems are flagged in the load-order panel.** Rows
  whose plugin has a missing or mis-ordered master render in purple (red
  already means "touched by this sort", gold means "yours" on the cell map),
  matching the MASTER CHECK section in the log.
- **Missing-master check on every sort.** Each active plugin's TES3 header
  masters (MAST/DATA subrecords) are verified against the final load order:
  `[MISSING MASTER]` (red) when a required master is absent - distinguishing
  "installed but not in the load order" from "not found in any data folder,
  the game will fail to load"; `[MASTER ORDER]` (red) when a master loads
  after its dependent; and tes3cmd-style `[MASTER SIZE]` notes (orange) when
  the installed master's size differs from what the plugin was built against.
  Custom mods are checked before the cfg is written, and warnings carry the
  mod's origin (scan / customizations.toml) so it's clear which is yours.
- **Conflict / Cell Map / Resource scans now see your custom mods BEFORE the
  cfg is written.** All three scans (and the CLI equivalents) searched only the
  data= folders already in openmw.cfg, so pending custom mods - the very thing
  being sorted - were invisible to them ("0 involve your custom mods") until
  after export. They now search the cfg's folders plus every pending custom
  data path from the scan/customizations TOML, so you can check conflicts and
  adjust the order before committing anything.

**Fixes**

- **Pathgrid conflicts no longer collapse into one bogus record.** Interior-cell
  pathgrids all carry grid `(0, 0)`, so (under tes3conv) every interior's pathgrid
  from every plugin was being merged into a single fake `PathGrid (0, 0)` conflict
  spanning hundreds of plugins. Pathgrids are now keyed by their cell (name for
  interiors, coords for exteriors), so only plugins editing the *same* cell's
  pathgrid are flagged. (Cached scan sidecars are versioned and rebuild
  automatically for this fix.)

**Performance**

- **Scan caching for fast repeats.** The first Check Conflicts / Cell Map reads
  each plugin's JSON once and writes two tiny per-plugin sidecars in a single pass
  - `*.keys.json` (record ids, for conflict detection) and `*.cells.json` (cells
  touched, for the map) - so running both features reads each big JSON only once
  per run. Later scans read those few-KB files instead of re-parsing the multi-MB
  JSON, so **repeat Check Conflicts and Cell Map runs are near-instant**. Sidecars
  are mtime-invalidated per plugin; the on-click field diff still reads the full
  record, so accuracy is unchanged.

**UI**

- **Custom mods flagged in the field comparison.** Your custom mods are marked
  with a ★ in the Check Conflicts field-comparison column headers, and shown in
  orange (vs grey for curated-list plugins) in the double-click field popout, so
  it's obvious which side of a conflict is yours. The popout also gained a
  **Word wrap** toggle for long values.
- **App icon.** A vector program icon (`art/wraithguard_toolkit_icon.svg`) plus a
  multi-size `.ico` for the built exe.

## 2.1

Performance and packaged-build (`.exe`) fixes, focused on big load orders and the
Windows one-file build.

- **tes3conv JSON reused within a run.** Conversions always spool to a stable
  `tes3conv_json` folder and are reused, so Check Conflicts followed by Cell Map no
  longer re-runs tes3conv; a plugin is only re-converted if it changed. "Keep
  tes3conv JSON dump" now only controls whether that folder is kept or removed on
  exit.
- **No more tes3conv console-window popups** in the windowed / auto-py-to-exe
  build - tes3conv is launched with `CREATE_NO_WINDOW`.
- **Embedded cell-map window now appears in the exe.** A console-suppression flag
  (`SW_HIDE`) was being inherited by the pywebview child's WebView2 window, so it
  spawned hidden - looking like a hang and leaking processes, then falling back to
  the browser. The viewer launch no longer hides its window.
- pywebview is the preferred in-app cell-map viewer; detection is a real import
  (reliable when frozen). A `cell_map_viewer.log` records the viewer's outcome, and
  `MLOX_MAP_VIEWER=pywebview|tkinterweb|browser` can force a viewer.
- README: PyInstaller/auto-py-to-exe steps for bundling pywebview
  (`--collect-all webview clr_loader pythonnet`, `--hidden-import clr
  webview.platforms.edgechromium`).

## 2.0

Added the inspection tools on top of the 1.0 sorter:

- **TES3 record-level conflict detection** (Check Conflicts) - flags records that
  two or more plugins define/override (last one wins), via a built-in binary
  parser or, if a `tes3conv` binary is available, tes3conv for exact record ids
  and **field-by-field diffs**.
- **Cell map** - a modmapper-style SVG heatmap of which mods touch which
  exterior/interior cells, with tabs and click-to-jump.
- **Data-path (VFS) resource conflicts** - same loose file provided by 2+ `data=`
  folders (later wins), like MO2's "Data" conflicts.
- Supporting work: exclude patterns for noisy mods, saved settings, disk-backed
  tes3conv (bounded memory on big lists), an in-app cell-map viewer, and
  frozen-`.exe` (PyInstaller / auto-py-to-exe) support.

## 1.0

First public release: the subset sorter. Sorts only your custom mods into an
existing `openmw.cfg` using mlox rules **without** reordering the curated
Modding-OpenMW.com list, and emits a corrected `momw-customizations.toml`.
Included the mlox-ported rule engine (wildcards/`<VER>`, order transitivity,
`[Conflict]/[Requires]/[Note]` + `[VER]/[SIZE]/[DESC]`), `plugin-order.yml`
curated-vs-custom awareness, a drag-and-drop GUI + full CLI, a mods-folder
scanner, row opt-out, and cross-platform (Windows/Linux/macOS) support.
