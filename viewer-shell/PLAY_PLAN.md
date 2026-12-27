# Play mode

**Play** is a page beside Editor, Land and the rest, where the Cell Preview becomes a game you can walk around in: the
game's controls, its menus and dialogue, its AI and scripts running as the Preview runs them (Static, 2026-12-21:
"Preview has no dialogue ... we should prob have a 'Play' mode at the top like Editor etc. that we give the game's
controls in and run AI and scripts, we are so close to having an accurate game engine we may as well push to see if we
can do it").

This file started on 2026-12-21 as a plan with five phases. All five are built, so on 2026-12-23 it was rewritten to say
what Play does now, what is open and which notes answer what. The first plan is in git history (9ed19ac and earlier).
The phase names (P1 to P5) stay, because the code's file headers point at them.

Facts come from the Ghidra notes in `viewer-shell/cs-ghidra/` (read in `Morrowind.exe`, checked against MWSE's IDA
names, `cs-ghidra/archive/r47_review.md`). Never game assets or text copied, never code taken. Play reads the user's own install at run
time (meshes, textures, fonts, menu art, sounds, voices, videos, text) and ships none of it.

The day-to-day list of what is left is `TODO.md`, "Play mode". What Play does not do as the game does, as the player
reads it, is the Fidelity card (`FIDELITY` in `ui/src/95_wg_play.js`). What OpenMW Lua mods get in Play is
`PLAY_LUA.md`.

## 1. What Play is

- **Where.** A tab, `#btnPlay` beside `#btnEditor`, shown once Setup's "Play mode" switch is on (off by default).
  `WgPlay.enter` / `leave`, the `wgPlayMode` body class, `GUI_PAGES.play` in `94_wg_mcp.js`. Leaving returns to the
  Preview with nothing written to any plugin.
- **The files.** `ui/src/95_wg_play.js` (the page, keys, camera, doors, HUD, start card, session, Fidelity card),
  `_body` (the player's bodies), `_books` (books, scrolls, the journal), `_chargen` (new game), `_fight` (the player's
  fight, magic, locks, crime, skills, level-up), `_look` (the install's frames, bars and font), `_lua` (OpenMW Lua
  mods), `_map`, `_menus` (Menu Mode, inventory, stats, magic, container, message box, item copies), `_rest`,
  `_services`, `_spawn` (leveled spawns, disabled things, the dead), `_splash` (load screens), `_talk` (dialogue,
  arrest, jail, voice), and `96_wg_video.js` (Bink). The program's side: `play_data`, `play_journal`, `play_book_text`,
  `editPlayServices`, `editDialoguePlay` (`editcore`), `video_*` and `splash_list`; the decoder is the `wg-bink` crate.
- **The session.** A Play session keeps its changes (globals, journal, what was taken, spawns, books read, the Mark),
  kept in the browser with the page, while you switch between Play and the other pages. Saves (`95_wg_play_save.js`,
  Static 2026-12-24): the main menu's Save and Load, QuickSave on F5 and QuickLoad on F9, keep and bring back the whole
  session in Wraithguard's own format (`wraithguard-play-save`, JSON in the browser's IndexedDB; Export and Import to a
  `.wgsave` file). New Game, Load and the death panel's buttons end the game in hand cleanly first (`wipe`). Play does not
  can also export a save as a Morrowind `.ess` (the load list's "Export as Morrowind save", stack 79, step 1 of the
  plan Static said go to on 2026-12-26: the player and the globals, loading you where you stand; `toolscore/src/save_ess_write.rs`).
  Step 2 is the world's changes (changed and disabled references, containers, the dead), step 3 the rest (the journal's
  info ids, kills, stolen items, active spells, script locals, made potions and spells, the map). Its layout guesses are
  TODO.md "Play's .ess export"; the real test is loading one in Morrowind.

**Which rules.** The app serves both games' data. Play keeps this split:

| Area | Follows | Why |
|---|---|---|
| Load order, loose files, GMSTs, leveled lists, cell data | OpenMW's reader | what the app already loads |
| Walk, run, jump, fall, slope and step | the exe (r16 5, r26 8, r45_magic 5, r50_ui 6) | OpenMW and the exe agree within the notes |
| Combat, magic, AI packages, guards, crime | the exe (r39 to r48, r54, r60, r61) | the Preview already followed the exe |
| Dialogue filters, response order, disposition | the exe (r14, q3_q6, r52_dialogue) | one engine with the Editor's In game tab |
| Menus, HUD, journal | the exe's menus, built in its code (r50_ui 1, r58_menus); the install's art and font | Static's call: the game's look |
| Keys | the game's defaults, and on Windows the registry where the game keeps rebound keys (r50_ui 5) | Morrowind.ini has no key table |
| OpenMW Lua mods | OpenMW's API over Play's player (`PLAY_LUA.md`) | each mod on or off, Static's call |

A "Rules: Morrowind / OpenMW" setting per area exists only for land blending so far.

**Out of scope:** an `.ess` as Play's main save format (Static 2026-12-26: the export is a copy for the game, Play's own
saves stay the main format, since an `.ess` has no place for Lua mods' data); multiplayer; controllers beyond the game's joystick bindings (stack 76) and `49_wg_gamepad.js` in menus; the main menu's options screens; frame timing
and the fixed-function look.

## 2. Static's decisions

From 2026-12-21 unless dated otherwise.

- **Look:** the game's menus and HUD. The exe builds its menus in code; there is no layout file to read (r50_ui 1), so
  the parts and sizes come from `cs-ghidra/archive/r58_menus.md` and the art, frames and font from the install (`95_wg_play_look.js`).
- **Start:** as the game does, the prison ship and the census office, with character creation run by the load order's
  CharGen scripts. A start form (a cell, a spot, a preset, or a save) stays as a shortcut.
- **Character creation is in scope:** name, race with the head and hair, class (pick, quiz or custom), birthsign and the
  stat review, in the game's menus.
- **Session:** keeps its changes while you switch pages; it does not start clean on its own. (2026-12-24: "not having a
  save is lame, and not being able to restart it was lame when I hit bugs": saves, quicksave and quickload, and New Game
  and Load that start clean.)
- **Two worlds** (2026-12-25): Play and the Preview's Scripts each keep their own world. Entering Play puts the
  Preview's aside (`73_wg_scripts.js` `swapWorld`, `95_wg_play.js` `snapshot`, `restore`) and leaving brings it back as it
  was; Play's waits for the next visit.
- **Release:** in the next release, off by default behind a setting, as its own tab beside Editor once on.
- **Fidelity card:** hidden until opened (and in a recorded demo).
- **Keys:** the game's own key names and bindings. They are in the Windows registry, not in Morrowind.ini (r50_ui 5),
  and Play reads the rebound ones there (2026-12-22).
- **Voice:** greetings, Hello, Idle, Hit, Attack and Flee lines, and script `Say`, with lip sync.
- **Mods:** OpenMW Lua mods run in Play, each on or off. MWSE mods have a switch too, with the Preview's events and
  Play's report-only ones (2026-12-26, stack 63).
  (2026-12-25: Play runs every Lua mod of the load order at first, as the game does, with its own switches apart from the
  Preview's, which stay off at first; one tick box selects or clears them all.)
- **Video:** the game's own videos from the install, decoded by the app's own Bink 1 decoder in plain Rust (std only,
  no FFmpeg, written from the format's facts, no code taken).
- **Death:** a death panel; start again, or start from a save (read only).

## 3. Where each part stands

Each part: what is in, the notes behind it, and what is open. "Open" here is the short form; `TODO.md` has the detail.

### P1: Walk around

- **In:** the tab and its switch, the start card and form, the player as an actor (`WgScripts.actorOf({player:true})`
  with items, equipment, spells, factions and effects, so the fight, magic and scripts treat it as they treat an NPC).
  The game's 34 actions with their default keys and the registry's rebound ones (`ACTIONS`, `keymap`); Always Run; Auto
  Run (r45_magic 4.4); the mouse looks with no button held (the shell hides and re-centres the pointer; the browser's lock
  only without the shell) at the game's radians = counts x sensitivity, 0.002 unless the registry has the player's, with
  Mouse Flip Y (r52_misc 10; `lookRates`, `viewcore::winkeys::mouse`), Shift+Esc lets the pointer go (Esc is the game's, the main menu). While Play has the view the Preview's own interface hides (top bar, columns, bottom bar, the view's buttons and hints; `syncChrome`, body class `wgPlayFull`) so the game fills the window; Shift+Esc or another window brings it back, a click in the view hides it again, and the start card shows it (Static 2026-12-25). Next and Previous Weapon and
  Spell, the quick keys 1 to 10 and the Quick Menu key's quick keys window (`95_wg_play_quick.js`; their order and what a
  key does are OpenMW's until read, `TODO.md`). Movement as the Preview's walking body, with the 46 degree slope and the
  32 unit step (r50_ui 6); sliding along walls; actors block the body. The HUD: health, magicka and fatigue bars in the INI's colours,
  the weapon and magic slots with condition and charge, the crosshair, the compass and its map box, the sneak icon while
  unnoticed, the game's message timing. Doors: Activate within `iMaxActivateDist`, the tooltip, swinging doors with their
  sounds and their collision where they end up, teleport doors with the fade and the loading bar, locks, keys and traps
  as plugins and scripts set them.
- **Camera and bodies:** first and third person, Toggle POV tapped; held over 0.25 s, the camera swings round the player
  (140 out, 75 to 500 by the wheel, the player keeping its heading; r58_open 8, `swingStart`); in the first person a
  sneaking player's eye and arms drop `i1stPersonSneakDelta` x race height (r62 1, `sneakDrop`). Third person stands 180
  units behind the head with no zoom, pulled in by objects and the land, round a pivot at race height x 124, FOV 75
  (r52_followups 6, r58_open 8). First person draws the game's arms and weapon from the first-person skeleton; third person draws the player's own body
  (`95_wg_play_body.js`, r62_first_person).
- **Open:**
  - Joystick: in (stack 76), the game's joystick bindings on a game controller; how the game reads the axes is a guess
    (TODO.md).
  - The view's sway with the first-person clip (r62 1: the eye rides the skeleton's camera node; there is no separate
    head bob). (The idle camera after `fVanityDelay`: in 2026-12-26, its start and turn a guess in TODO.md.)
  - To read in Ghidra: the cycling order (0x56c090 to 0x56c690), what a quick key does (0x6085c0), the registry type of the
    mouse values (0x4293a0) and the swing's own camera code (`TODO.md`, "Guesses to confirm or correct in Ghidra (Play's controls)").
  - Swinging doors wait for whoever is in the way and NPCs open doors (r67_teleports 3); the reach, the step aside and the waits are guesses (`TODO.md`).
  - The swim surface transition (not checked against the exe). Getting out when stuck in geometry: the console's FixMe
    (2026-12-26, its rule a guess in TODO.md); nothing gets the player out by itself.

### P2: Activation and the dialogue window

- **In:** one dialogue engine for Play and the Editor's In game tab (`editDialoguePlay` with `state.game`,
  `editcore/src/dialogue_graph.rs`, `dialogue_game.rs`). The game's window (`95_wg_play_talk.js`, `WgTalk`): Activate on
  an actor, ForceGreeting, the greeting, the topics the player knows, links that teach topics, Choice, Goodbye, the
  disposition bar, the services the speaker offers. Result scripts through `73_wg_scripts.js` with the speaker's
  locals, run at once after their text (r52_dialogue 3). The player's factions and ranks go to the engine
  (`SameFaction`, rank, `FactionRankDifference`), with expulsion and the reputation in each (PC Expelled, Reaction Low and
  High, Rank Requirement, the disposition's faction term). Text macros as the game fills them, rank names too (r66 1). The arrest from the data (Go to jail, Pay fine, Resist arrest) and
  jail: days, skill changes, the sentence's recovery (the player's as sleep, so Stunted Magicka gives none; others' magicka not if Stunted: crime_and_stealth 9.3) and confiscation (r52_dialogue 7, r61). Voice lines picked as the game picks them, and the
  lip sync level. The journal: "Your journal has been updated", dated entries in the game's order, the topic list with
  who said it, the quest list active or all (`95_wg_play_books.js`, r66 4; `play_journal`).
- **Notes:** r14, q3_q6, r52_dialogue (filter, disposition terms, voice, lip sync), r66_books.
- **Open:**
  - The mouth moves with the voice on the head's Talk keys (stack 76); the clock's form is a guess (TODO.md).
  - The speaker turns to face the player (`face`, 2026-12-26); its pace, and that the camera stays, are guesses (TODO.md).
  - The topics a save knows are not read; each game starts with none. Whether a new game's start adds any is unread
    (r52_dialogue 6).
  - Whether the disposition's "lowest reaction toward a joined faction" skips factions you were expelled from is inferred
    (Play skips them, as Reaction Low does; `cs-ghidra/dialogue_and_journal.md`).
  - The game sets no colour for new or heard topics in the list builder (r52_dialogue 3, M); whether a later pass
    recolours them is unread.

### P3: The player's fight, magic and crime

- **In** (`95_wg_play_fight.js`): draw and sheathe; the swing wound up by holding Use, the bow drawn by hold time; hand
  to hand; all through the NPCs' blow and hit roll, so the numbers are the same function. The critical strike, the
  difficulty slider, death and its panel. Casting with the NPCs' cost, chance and fizzle; Ready Magic; enchanted items
  used, on strike, recharging, worn constant effects (r60). Mark, Recall and the Interventions (r67). Skill gain per use
  and the game's level-up window with its coins and the `iLevelup*` settings (r54, r52_rest_level 4-5). Crime:
  `commitCrime` with witnesses for theft, attack, killing and trespass (r48_crimes 1, 3), theft from taking, trespass from
  a pick on an NPC's lock, an Open spell on another's door or container (r52_followups 3) or an owned bed, stolen marks and confiscation (r61). The sneak roll (`WgAI.sneakNoticed`, r50_stealth 1);
  the sneak attack is the critical strike; a hidden player (Invisibility or Chameleon) rolled for again on every step of an
  NPC's target choice (`WgScripts.hiddenPick`, r52_misc 4); Chameleon's opacity with the game's limits (0.25 floor, the player 0.75; not drawn yet, magic 8), and a script Cast's area rolling each actor's own magnitude (magic 3.4). Area in fights (magic 3.3-3.4, combat 15): a
  spell's Touch and Target area reaches the other actors around the impact, a bolt meeting a wall, the land or the water
  goes off there, and an arrow's on-strike enchantment goes off where it hits an actor, the land or the water. A
  script's Cast of Burden, Feather or Strength meets the target's Spell Absorption, never its Reflect (magic 4.1). Items used from the pack (`95_wg_play_items.js`): a potion drunk
  as the NPCs drink one; an ingredient eaten (its first effect; Play's guess, the routine 0x5d1ea8 unread).
  Pickpocketing: Activate on a living NPC while sneaking opens its pockets in the Contents window; each stack taken and
  the closing roll against being caught (Play's guess, 0x52afd0 unread); caught is the Pickpocket crime with the victim as
  its witness (r48_crimes 4); what is taken is stolen from the victim (r61 1).
- **Open:**
  - Read in Ghidra: eating an ingredient (0x5d1ea8) and the pickpocket roll (0x52afd0), now Play's guesses (TODO.md).
  - Diseases and blights: their Fortify and Drain Attribute and Skill are on the player's numbers (`95_wg_play_fight.js`
    `illApply`, 2026-12-25); their Damage effects (Corprus's worsening) are not applied yet, waiting on how the game
    ticks a constant Damage effect (TODO.md).
  - The other enemies' `isTargetAttackable` in the target choice (reach, path); a fighter with no target for a frame
    stands it out (not read).
  - (Done 2026-12-26: timed Fortify and Drain of spells and items, magic 5.4-5.5; Stunted Magicka in jail's recovery; Always Use Best
    Attack in Options, its rule a guess in TODO.md.)
  - Which prison's chest holds confiscated goods; werewolf and harmful-spell crimes (r48_crimes 1.3).

### P4: Menus

- **In** (`95_wg_play_menus.js`, `95_wg_play_look.js`, r58_menus): Menu Mode on the right mouse button, holding the world.
  The inventory (the game's four filters, equip by slot, drop, tooltips, weight against encumbrance, the player's
  figure with what it wears, a first version), stats, magic, the map (local and world, fog of war, notes, door marks;
  `95_wg_play_map.js`, r64), the container, the message box with buttons, the journal, books and scrolls (skill books
  teach once). Windows can be moved. Each item copy keeps its own condition, uses and charge (`WgCopies`). No menu opens
  over a load screen, and a load closes them; Menu Mode does not open under a video, beside the death panel, under a
  message box, the console, the main menu or Options (`blocked`). The game's main menu on Esc (`95_wg_play_options.js`
  `main`: Return, New with a question, Save and Load (the save and load lists of `95_wg_play_save.js`), Options, Credits playing `mw_credits.bik`, Exit
  with a question; Shift+Esc lets the mouse go), Options from it (the Preview's three volumes, difficulty, Always Run,
  Subtitles, and Wraithguard's all topics and videos switches; its Return goes back to the main menu) and
  the console on the key left of 1 (a line runs as a one-line script with the clicked object as its reference). The
  HUD's active-effects row and the target's health bar (fNPCHealthBarTime, then fNPCHealthBarFade). Alchemy (`95_wg_play_craft.js`): an apparatus clicked in the pack opens
  it with the best of each kind; the potion made is the player's own record, drunk from the pack, kept with the session
  (its numbers Play's guess after OpenMW, 0x59c030 unread). New game and character creation (`95_wg_play_chargen.js`): the load
  order's CharGen scripts, the name, race (with the 3D head, framed as it is drawn), class with the quiz, birthsign and
  stat review windows. Only the player, NPCs and creatures walk, settle, block and are hit: a container's or activator's
  state is kept beside theirs but is no body (`isBody`). A script's Enable or Disable of an object not loaded is done when
  its cell loads (CharGenClassNPC's ship and dock).
- **Open:**
  - The inventory figure as the game draws it: its pose, camera and light (r63_paper_doll 8). Drag on to wear is in.
  - Click the figure to take off: in (stack 76); the item onto the cursor and its sound are left (TODO.md).
  - (Pinned windows: in 2026-12-26, a pin on each of the four; the ini's docked flag not read.) Where the HUD's effects row and target bar stand, and the Options window's parts
    and words, as the game builds them (OpenMW's for now; `TODO.md`, "Guesses ... (Play's menus)").
  - The save and load lists, QuickSave's and QuickLoad's messages and when saving is refused, read in the game (guesses
    now, `TODO.md` "Play's saves"); a Morrowind `.ess` written; the main menu's own layout and art read in the game (its buttons' order,
    words, questions and pictures are guesses, `TODO.md`); the console-only commands Play lacks (tw, ts, tcb and
    the rest; coc, coe, tgm, tcl, tai, ra, tm, sv, qqq, tfow, fillmap, fixme, savegame and loadgame run, after OpenMW's).
  - Read in Ghidra: Alchemy's numbers (`AttemptPotionBrew` 0x59c030), now Play's guesses (TODO.md).
  - The inventory's sort comparator (unread, r58 7) and the tooltip row order (r52_misc 11, M).

### P5: Services, rest and wait, starting from a save

- **In:** Persuasion, Barter (prices by wear, merchants sell out and restock), Training, Travel (followers come along),
  Spells and Repair (by an NPC and with a tool, each copy mended on its own) in the game's parts and sizes
  (`95_wg_play_services.js`, r52_services 1-10). Spellmaking and Enchanting (`95_wg_play_craft.js`): the effects of the
  spells known, the exe's running cost and prices (r52_services 9, M), the made spell known and cast as any; one's own
  enchanting from a filled soul gem in the pack, its chance trunc(Enchant - fEnchantmentChanceMult x cost); the item's
  capacity its points x fEnchantmentMult; the made item strikes, casts or is worn as the load order's. Soultrap fills
  the smallest gem that holds the soul (cs-ghidra/magic.md 8.9); a filled gem sells at its value x the soul. Guild
  commands: join, rank, expulsion, faction reputation. Rest and wait (`95_wg_play_rest.js`, r52_rest_level 2-3, read in the exe in R53): the checks, the hourly pass, recovery, the
  interruption roll and spawn, effects run on, level-up after a sleep.
- **From a save** (the start card's "From a save…", `toolscore/src/save_ess.rs`, `save.rs`): a Morrowind save gives
  where the player stands, the stats, level, race, class and sex, what is carried and equipped, the spells known, the
  charges left, what was stolen from whom, the factions joined with their ranks (the player record's `FNAM`s; not yet
  checked on a real save), the globals and the bounty. An OpenMW save gives the stats, factions, globals, journal and
  inventory.
- **Open:**
  - (The Companion Share window: in 2026-12-26, its profit a guess in TODO.md.)
  - Read in Ghidra: the spell and enchantment success (0x5c3d90), which effects and values the two windows allow, the cast
    types an item takes, the made item's value and charge (TODO.md).
  - Whether intimidate or taunt start a fight on the spot (r52_services, unread).
  - From a save: the cells and references the save changed, active effects, the weather, the explored map, a save's
    own made spells and enchantments, a save's spawns and corpses; an OpenMW save's place, equipped items and spells.

### Bink video and load screens

- **In:** the `wg-bink` crate (video checked byte for byte on three of the game's videos, audio within 8e-7), the
  program's `video_list`, `video_open`, `video_frames`, `video_close`, and the page's player (`96_wg_video.js`): full
  window, Esc only when allowed, the world held, the game's sound paused, queued videos chained, `PlayBink` waiting and
  going on from the next statement. The logos play when Play opens, then the first main menu with `menu_morrowind.tga` behind it (`title`; its buttons are a guess, TODO.md), the intro on Start when `[PreLoad]` names a first
  cell (the retail INI writes `Cell 0`; the exe's format is `Cell %d`). Load screens (`95_wg_play_splash.js`,
  `splash_list`): a random `Splash\*.tga` on a new game or a start from a save, swapped every 5 seconds; a door or cell
  change shows only the fade and the loading bar (r50_play_research 2.4).
- **Open:** whether the game's volume reaches Bink's sound
  (r50 1).

### Cells, streaming and spawns

- **In:** the exterior streams without a reload by the game's 3x3 re-centre (`18_cellpreview.js`, `GameStream`);
  followers go through doors and on travel (r52_services 6; Interventions take no followers, r67 1). A placed leveled
  creature is rolled once as its cell comes in, disabled things are not drawn, the dead clear or come back by the load
  order's delays, actors' inventory lists are rolled (`95_wg_play_spawn.js`, r65). The game never rolls a leveled item
  placed loose in the world (r65 2). Only the scripts of the loaded cells run, the room or the 3x3 (r67 4; a left cell's
  locals are kept), and a door or a teleport stops the looping sounds. The game's cell cache: Morrowind.ini's Exterior
  and Interior Cell Buffer (25, at least 16; 5, at least 1), the oldest cell the ring does not want let go with the page's
  record of it (r44_cells 1.1, `WgCellCache` in `95_wg_play_spawn.js`); a room's dead are looked at on each entry, an
  exterior cell's when it comes into the cache. References move between cells: an NPC or creature outdoors is in the
  square it stands in, Position and PositionCell send a thing to another cell (script_runtime 10.4), and each is drawn,
  and runs its script, where it is now (`73_wg_scripts.js` `cellNow`, `overlay`). Test: `play_cells`. An actor walking to a
  point stops by the game's arrival test, |dx| + |dy| within 64 (animation_and_nif 9.4). A wanderer drops
  its path grid after six failed walks in a row (ai_and_actors 3.1; what counts as a failure is Play's guess, TODO.md).
- **Open:** Seyda Neen sends 283 MB of textures; a merchant's stock is rolled apart from what lies on its body; spawns
  and the cells' rules not yet run on a real install; the guesses in TODO.md "Play's cells" (the walk between cells, a
  cached cell's dead, which change of cell stops the loops).

### Lua mods (Static's 5.3 answer)

In since 2026-12-22 (`95_wg_play_lua.js`, `viewcore/src/luaplay.lua`): the Lua mods button turns each mod on or off (all on at first, Play's own switches; an All box turns every one on or off),
and a mod's window can take the place of the game's. What a mod asks for, what is in and what is left: `PLAY_LUA.md`.
MWSE mods have a switch too, and get what the Preview answers (events, timers, the simplest `tes3` calls) plus
Play's report-only events since 2026-12-26 (skills, equip, fights, spells, crime, barter, locks, the journal, menus;
`PLAY_LUA.md`).

### Performance

Budget: a steady frame in Balmora and Vivec, and streaming without a hitch at the border. Silent streaming is in, and the
left cells' scripts no longer run. Open: the texture load above; the first-person frame time was never profiled. Tools: the perf
counters in `05_wg_perf.js`, occlusion culling (`29_wg_occlusion.js`), distant land (`57_wg_distant.js`).

## 4. Ghidra questions still open for Play

Answered since the first plan, so no longer asked: slope, step and the ground clamp (r50_ui 6); reach (r50_ui 3); the
camera (r52_followups 6, r58_open 8, r62); the menu layouts (r50_ui 1, r58_menus); crime arithmetic and jail
(r48_crimes 3, r52_dialogue 7, r61); the sneak roll (r50_stealth 1; it has no noise term); skill gain and level-up
(r54, r52_rest_level); rest (r52_rest_level, confirmed R53); services (r52_services); leveled spawns (r65); teleports
(r67); the faction-rank term of disposition (r52_dialogue 2).

Still to read:

- The inventory's sort comparator, and each item type's tooltip rows in order.
- Whether a pass after the topic list builder colours heard topics.
- Whether a new game starts with any topics known (Play starts with none).
- Whether intimidate or taunt start combat.
- Which prison's chest holds confiscated goods.
- The records a save uses for the cells it changed (q1_save first).
- A save's `PCDT` `FNAM` against a real save (Play reads rank +0, flags +8 with 0x1 joined, id +12).
- Which copy `RemoveItem` and a part sale take.
- The console's own commands (coc, coe, tgm, tcl, tai, ra, tm, sv, qqq: Play runs them after OpenMW's) and the quantity
  window (MenuQuantity), now Play's guesses (TODO.md, `cs-ghidra/OPEN.md`).
- Options' sound sliders (MenuAudio: order, words, defaults, what Voice covers) and the Mark's map marker.
- How a disease's constant Damage Attribute and Skill tick on the player (Corprus).

## 5. Driving Play from the MCP server

What exists (`mcp/src/server.rs`, through `wg-mcp-gui` events handled in `94_wg_mcp.js`): `gui_state`, `gui_navigate`
(page `play` works), `gui_capture`, `gui_controls`, `gui_press`, `gui_set`, `gui_highlight` and `preview_render`.
`gui_state` reports the page and the cell, and on the Play page the player (name, race, class, level, position, health,
magicka, fatigue), the menus up and the speaker (stack 76); not yet the journal.

Planned, none built: `play_start {cell, position | door | marker, character preset}` (a dry run first);
`play_input {keys down, mouse delta, duration}` by the game's action names and `play_do {action}` for single steps;
`play_walk_to {ref or position}`; `play_look_at {ref}`; `play_state` and `play_events` (a paged log a demo can wait
on); `play_step {n frames}` and `play_pause` for a repeatable take, which needs the engine's random calls through one
seeded function (today each module has its own). The bridge's rule stays: no path comes from the model. For video, OBS
captures the window. Open question for Static: a recorded-demo mode that hides the Fidelity card and the debug panels
and shows a key-press overlay.
