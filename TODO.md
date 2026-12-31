# To do

Open work only. Done items go to `CHANGELOG.md`; what a finished item taught us goes beside its code, or in
`viewer-shell/gardenfell/VENDOR.md` for the vendored crates. Decisions open work depends on: `DECISIONS.md`.
Design notes that still guide open work: `viewer-shell/GLAM-PLAN.md`, `viewer-shell/TES3CMD-REWRITE.md`,
`viewer-shell/GARDENFELL.md`, `viewer-shell/DOM-API-PLAN.md`. What is waiting to be tried on Static's setup is
not kept here, unless it is the only way an item gets closed.

## Play mode

Where each part stands and what is open: `viewer-shell/PLAY_PLAN.md`, Static's answers in its section 2. `cs-ghidra/r50_*`, `r52_*`
and `cs-ghidra/archive/r58_menus.md` hold what the game does.

**The census agent's class menu** (Static 2026-12-27, `73_wg_scripts.js` `bindMissed`, `95_wg_play_menus.js` `unscripted`)
- Not confirmed on Static's load order: walking up to Socucius did nothing and Activate gave plain dialogue, so CharGenClassNPC
  was not taking the activation. With its instance bound the chain works (`play_activate_scripted`, a stand-in script); patch 79
  starts a missed reference and says in the Log why an activation was not taken. Run the census office again and read the
  Log's "bound late" or "is not running" line; run the test against the real CharGenClassNPC text.

**Not bodies, and objects not loaded** (stack 60+, `73_wg_scripts.js` `isBody`, `call`, `bindScene`)
- Guess: Static's invisible walls in character creation (2026-12-26) came from trigger activators kept in `WgScripts.actors`
  and stood as an actor's cylinder (`71_wg_walk.js` `actorAt`). Not confirmed with the load order: if walls remain, check the
  trigger meshes' collision (`gardenfell-nif` `nif.rs` collision walk: NC, MRK, hidden shapes) against the game's.
- An Enable or Disable of an id placed several times goes to the first one Play loads; the game's is the first in the
  plugins' cell order (script_runtime.md 6). It needs the engine to say where an id is first placed.

**Player body** (`95_wg_play_body.js`, `cs-ghidra/archive/r62_first_person.md`)
- Both bodies play the fight's clips but have not been seen on the real install yet.
- The arrow on the bow, the camera's own sway with the first-person clip, a carried torch's light and flame, werewolf
  and vampire bodies, the shine of an enchantment.
- Inventory figure: a first version stands in the inventory with what it wears; left (`cs-ghidra/archive/r63_paper_doll.md`, how in
  its section 8): the game's pose, camera and light, a skeleton's own background shapes; and its test. (Drag on to wear is in:
  `letGo`'s 'figure'.)
- Inventory figure, click to take off (stack 76): in. Left: the game puts the item on the cursor with its Down sound
  (`ui_MenuInventory_clickCharacterImage` 0x5cb740); here it goes back into the pack and makes no sound, and hovering the
  figure shows no tooltip. The pick is worked on the CPU from the portrait's framing (`06_gl.js` `thumbPick`), not read
  from a second draw as the game does (`setupCharacterImageRT` 0x430130).
- The player has no head before the race menu has run, in the world and in the picture.

**Leveled spawns** (`cs-ghidra/archive/r65_leveled_spawns.md`)
- Not yet run on the real install: read the Log's "spawned ... in ... ms" and "NPCs with leveled items" lines there.
- A save's own spawns and corpses are not read; a session keeps leveled spawns, not the placed actors' deaths.
- A merchant's stock is rolled apart from what lies on the merchant's body.

**Movement and doors**
- To watch in Play: fatigue, which did not come back on 2026-12-22 (a Lua mod setting it every frame no longer undoes it);
  whether enemies come at the game's distance; whether bodies stay down after a door is opened.
- Swinging doors and the bodies round them (`95_wg_play.js` `inDoorWay`, `npcDoor`, `stepAside`; test `play_doors`): not yet
  seen on the real install. Watch an NPC with a travel package or an escort walk through a door that opens toward it, and
  one walking into a door that stands open (the game's shuts it and, still against it, opens it again; Play lets it shut).
- Mark and Recall: a Morrowind save's own mark is not read; the flash on arriving by an Intervention (`VFX_Summon_end`).
- The view's sway with the first-person clip (`cs-ghidra/archive/r62_first_person.md` 1).
- Guess (joystick, `95_wg_play.js` `JOY_STD`): a DirectInput joystick button N is taken as the standard pad's (0-5 as they
  are, 6 and 7 as Back and Start, 8 and 9 the sticks' clicks). Compare with a real pad in the game. The INI's `Use
  Joystick` (0 without a line, 0x4061d0) is not read: any pad drives Play. Game buttons 10-13 land on the D-pad (12-15),
  which is also the hat now.
- Guess (joystick hat, `95_wg_play.js` `HAT`, `hatHolds`): a binding code of 0x20 + k is taken as the hat at k x 45 degrees
  clockwise from up (0x20 up, 0x22 right, 0x24 down, 0x26 left), and codes past 0x27 hold nothing. Read 0x406dc0: which
  code is which direction, whether a straight push holds anything but its own code, and whether codes from 0x28 are a
  second hat (DIJOYSTATE has four). The browser side is ours: the standard pad's D-pad (12-15) stands for the hat; a raw
  pad's hat (often an axis) is not read.
- Guess (`Joystick X Turns`, `95_wg_play.js` `pad`): the left stick's X turns at the look's rate (a fifth of the axis in
  counts a frame, by the mouse sensitivity), and still counts for the pace and Run. Read 0x568910's X Turns branch for the
  turn's rate and whether the X axis still sets the speed scale; player_and_progress 2.2 says the Slide keys turn too then
  (not done: read whether that is only with the joystick on). `Joystick Look Up/Down` (6) and `Look Left/Right` (3) are read
  (`iniJoystick`), not used: read 0x568910 / 0x406780 for what the numbers index (DIJOYSTATE axes from 1, X Y Z Rx Ry Rz,
  so 3 Z and 6 Rz, a DirectInput pad's right stick?) before mapping them to the browser's axes.

**HUD, menus and videos**
- The maps (`95_wg_play_map.js`): what a save has explored. Pinned windows (`95_wg_play_menus.js` `pin`, 2026-12-26) start
  as Morrowind.ini's [MenuStates] has them (`docked` 0) and are Play's own list once one is changed; a map pinned outside Menu Mode
  is drawn again once a second, not live. The Mark on the world map (`worldMarkAt`)
  stands where an outside mark is, and for a mark in a room only while you are in that room (where its door out leads):
  keep each room's way out with the mark to show it from anywhere.
- Drag and drop (`95_wg_play_menus.js` `letGo`, `askCount`; the barter window's `dropTile`, 2026-12-26). An item dragged from a container to the world is taken (a theft when owned) and dropped, a take
  and then a drop as the game's (`cs-ghidra/ui_menus_and_video.md` 14.5); where the game's drop puts it (0x58f810) is not
  read, Play's goes at the player's feet.
- Saves (`95_wg_play_save.js`): the Morrowind `.ess` export's later steps (world changes, the journal, the rest: "Play's
  .ess export" below); a picture of the view in
  the save list; an autosave (on rest or a door) if Static wants one; the region weather timers and animations, sounds and
  bolts in flight are not kept (they start again on a load). Options: the console's own window place. The console-only commands Play does not run yet are
  `95_wg_play_options.js` `CONSOLE_ONLY` (filljournal, the views, the stats and the test commands).
- The credits video, and a main menu with the menu logo behind it; whether the game's volume reaches Bink's sound
  (r50 1).
- **Options sliders, guesses to confirm or correct in Ghidra** (r73 5.1; `95_wg_play_options.js` `menuAlpha`,
  `95_wg_play_menus.js` `tip`, `73_wg_scripts.js` `aiTurns`, `byTurns`):
  - Menu Transparency: the slider over 100 is the alpha (sFull, clear, at 0; sNone, solid, at 100; 0.8 at first). Read
    `ui_MenuOptions_updateMenuTransparency` 0x602030 and the slider's handler for the conversion and its direction.
  - Whether the tooltip (`PartHelpMenu_*`, 0x63f620) is one of the `color_background` elements 0x602030 sets (Play gives it the
    alpha too), and whether the world's aim tooltip (`95_wg_play.js`) waits out Help Delay as the menus' do (r50 3 says so, M).
  - Help Delay: the wait counts from the pointer's coming onto an element, and a move over it does not start it again. Read
    0x595f30's timer: what resets it.
  - The AI distance's turns: which half of the actors past it goes on a frame (Play: every other one in the actors' order,
    swapping each frame), and whether the distance is in 3D or on the ground. Read `fillProcessLists` 0x571190.

**Items**
- **Guesses to confirm or correct in Ghidra (Toggle POV waits)** (`viewer-shell/ui/src/95_wg_play.js` `viewHeld`, `viewStep`,
  `swingEnd`; `cs-ghidra/archive/r81_open_rows.md` 4):
  - Guess: drawing a weapon and putting it away hold the view too, since they play the weapon group's Equip and Unequip keys (groups 137 to 145).
  - Guess: the empty slot value 0xff, which the game's test would also count, is never seen by it with a body standing.
  - Guess: the idle camera's end goes back to the first person at once, whatever plays (`setVanityState` not read).
  - Picking a lock and probing hold the view and take the whole pitch in the game; Play shows no PickProbe clip, so neither is in.
- **A drop onto the world, left** (`viewer-shell/ui/src/95_wg_play_menus.js` `drop`, `landing`, `settle`, `lift`;
  `73_wg_scripts.js` `scriptDrop`; `06_gl.js` `pickRay` `noSkin`; `cs-ghidra/archive/r103_drops_and_view.md`): r73 and r103 (H)
  are in: the ray, one reference with its count, gold as a pile by its amount, the fall in the air with no slope test, the
  script Drop (one taken, the whole count placed, fix 46 where the actor stands). Left (r103, H, low):
  - Raise by |lowest z| when under 128, a mesh wholly over its origin too, from the "Bounding Box" node when it has one
    (`lift` raises only one reaching under its origin, by the drawn box).
  - Back faces passed through and the normal not turned for a drop; a skinned nearest throws its root's answer away, so
    a person in front hides items and activators behind (`06_gl.js` `pickRay` under `opt`).
  - Cursors 3 and 4 while a thing is held over the world.
  Guesses (M): copies with data of their own dropped together lie 4 apart, one reference each; the script Drop takes an
  as-new copy first, and a gold count stays gold_001 with that count, not a pile.
- RemoveItem copy order (r73_reading_list §2.2 read it: a worn one off, then the stack's first copy with data, the last
  such into its place, as-new last; a sale takes the tile picked). Two guesses left in `95_wg_play_menus.js`
  `WgCopies.remove`: (1) Play keeps one worn copy per id, so with two of the same ring worn which one the game takes off
  is not modeled; read 0x4965d0's call to `unequipItem` 0x496710 (which equipment entry it matches). (2) Play puts the
  active copy (worn or in use) first of those with data, then `_spare` in the order they came; read where 0x499370 and
  the equip side (0x4958b0) put a worn copy's data in the stack's list (index 0, or where it was).
- A light's time left and a filled soul gem's soul (barter values lights and gems as new); a save's own conditions; a
  copy a Lua mod splits off or puts in the world comes as new. Lua's remove (a count only, `74_wg_lua.js` `inv`) still
  takes as-new copies first: read whether MWSE's tes3.removeItem goes through the game's remove-one (0x4965d0).
- Scripts of carried items do not run (only a repaired one's, for `OnPCRepair`).

**Fight, magic and crime**
- Confiscation chest (r73 change 11 coded: the `PrisonMarker` by the Interventions' search, its door's cell, the first
  undeleted `stolen_goods`; `95_wg_play_fight.js` `goodsChestKey`, viewcore `usage.rs` `prison_chest`). Guesses to read:
  (1) a found marker with no destination ends it with no chest (nothing taken); read 0x48ee30 for whether it skips such a
  marker and searches on. (2) A disabled chest, or one a script deleted in play, still counts (only the files' deleted
  references are skipped); read what 0x48ee30 tests on the `stolen_goods` reference. (3) In jail the marker is looked for
  after the move, from the prison (`95_wg_play_talk.js` `serve`); read in `crimePrisonTime` 0x56a620 whether 0x48ee30 is
  called after `game_cellChange`.
- Alchemy: an apparatus is picked by clicking its slot through those carried; the game empties the slot and shows a list.
- The pickpocket window is not a Lua `Container` mode (the Lua's `I.UI` sees no window open).
- Timed Fortify and Drain (`92_wg_combat.js` `onceOn`, 2026-12-26) change the current value only, as the game's spells
  do; left: the vitals an attribute raised by worn things would raise. r73 (H, `cs-ghidra/archive/r73_reading_list.md`) answered the
  floors: a Drain has none (attribute, skill, health, magicka, fatigue), a negative value is read as 0 except fatigue;
  in since 2026-12-29 (corrects stack 84's Drain Fatigue). Damage Fatigue still stops at 0 (`fatigueFloor`, fix 18).
- **Guesses to confirm or correct in Ghidra (Drain below 0)** (`viewer-shell/ui/src/92_wg_combat.js` `onceOn`, `attr`,
  `skill`, `fatigueFloor`; `73_wg_scripts.js` `famSet`, `famGet`; `95_wg_play_items.js`, `95_wg_play_craft.js` `attr`,
  `skill`; `cs-ghidra/archive/r73_reading_list.md`): r73 (H) says a Drain has no floor and a negative value reads as 0 except fatigue.
  Guesses (M):
  - The HUD and the stats window: Play shows 0 for a negative attribute (`95_wg_play_menus.js` `attr` clamps) and the
    negative for a skill, magicka or fatigue bar. Read what the stats menu and the bars print for a negative value.
  - Scripts: Get<Attribute> / Get<Skill> answer 0 for a negative value (`famGet`), taken from r73's "everywhere". Read
    the script getter (r43_script §3) for a clamp.
  - Damage after a Drain: a Damage Attribute or Skill (or a script's Mod) on a value already below 0 leaves it where it
    is, and a gain on it is not lifted past 0 by more than it adds. Read 0x460040 / 0x460240's floor for that case.
  - Damage Fatigue: 84 (fix 18, 0x460377-0x4603b0) has the shared handler 0x460300 stop it at 0, r73 says Drain has no
    floor through the same handler. Read whether the floor in 0x460300 is on the Damage path only (kept as 84 has it).
  - Readers: the sneak test (`77_wg_ai.js` `sneakNoticed`) and `95_wg_play_menus.js` `skill` read a negative as 0 since
    2026-12-29; `95_wg_play_lua.js` `mods` / `statSet` keep the raw value on purpose (the Lua's stat API is a modding
    API showing the current value, not a game read).
- An OpenMW save's spells, and a Morrowind save's own made spells and enchantments.

**Dialogue, factions and services**
- **Guesses to confirm or correct in Ghidra (Companion Share)** (`viewer-shell/ui/src/95_wg_play_menus.js` `share`,
  `move`, `shareWarn`, `shareEnd`; `95_wg_play_talk.js` `companionShare`; `cs-ghidra/archive/r73_reading_list.md` 2.3): r73 (H) is
  in: giving adds the item's value x the count to the profit and taking subtracts it, the profit starts from and is
  written back to the script's `minimumProfit` and shows only when there is one, closing below 0 asks
  sCompanionWarningMessage (the first answer writes it, closes and ends the talk; the second stays), and the dialogue is
  hidden, not closed. Guess (M): with no `minimumProfit` there is no warning. Read the close's test before the question
  (0x5b7970).
  - Still to do (r73, H): worn gear taken in the share is taken off and the companion dresses again (0x5b67e0).
- A Morrowind save's own made spells, enchantments and filled gems are not read.
- Whether a quest index has an entry before the journal notice shows (`cs-ghidra/archive/r14.md` 4).
- Rank requirements in the stats window.
- Guild commands: check in the game how one without an ID picks the faction (ours: the speaker's), the expulsion
  message, and RaiseRank and LowerRank on NPCs.
- The player's skills beyond the start form's three start at 30.
- Voice: the Intruder and Thief triggers, a head under water, voice x master volume. The mouth moves (stack 76); NPC
  heads in the world got their face morph for the first time there, so check on the install that heads look right.
- The topics a save knows are not read (each game starts with none); whether a new game's start adds any is unread
  (`cs-ghidra/archive/r52_dialogue.md` 6).
- Guesses in Play's faction conditions to confirm or correct in Ghidra (`editcore/src/dialogue_game.rs`; the filter's
  function cases in `DialogueInfo::filter` 0x4b0190, the disposition in `NPC::getDisposition` 0x4da330):
  - A faction the player joined that has no entry in the speaker's faction's reaction list counts as reaction 0
    (`reaction`, used by Reaction Low and High and the disposition). Read what the reaction lookup returns for a missing
    faction, and whether such a faction is skipped instead.
  - The disposition's "lowest reaction toward a joined faction" leaves out factions the player was expelled from, as
    Reaction Low does (`disposition`, `sorted_standing`). Read whether 0x4da330's fallback loop tests the expelled flag.
  - Rank Requirement for one not in the faction looks at rank 0's requirements (`rank_requirement`): read whether it is
    rank 0 or rank 1 ("rank 0 when not joined", `dialogue_and_journal.md`), and the favored-skill count test (open, M).
  - Rank Requirement compares the sheet's attributes and skills (`95_wg_play_talk.js` `stateFor`, `baseAttributes`,
    `baseSkills`) as the base values; read which fields the game takes, and check whether Play's sheet includes fortify
    effects.
  - When two joined factions tie for the lowest reaction, the disposition takes the first by id; read the order the game
    walks the player's factions in.

**Character creation**
- The birthsign's Fortify Attribute is folded into the attribute, not shown as an effect; start spells are tried in id
  order, not the file's (matters only past `iAutoPCSpellMax`).

**World and speed**
- Seyda Neen sends 283 MB of textures.
- Cells (`73_wg_scripts.js` `cellNow`, `95_wg_play_spawn.js` `WgCellCache`; test `play_cells`): not yet seen on the real
  install. Walk out of Seyda Neen and back, and watch a wandering NPC cross a border. Play's guesses are under "Guesses to
  confirm or correct in Ghidra (Play's cells)" below.
- The first-person frame rate's graphics side was never profiled.
- The first exterior load took 22 s in the recording of 2026-12-22 (NOTES_2026-12-23): nothing measured yet. Read the Log's load
  timings from a new game to the first exterior.

## The Editor beside the Construction Set

Found in `TES Construction Set.exe` and `Morrowind.exe` in Ghidra: notes with every address in
`viewer-shell/cs-ghidra/`; how to ask it: `viewer-shell/cs-ghidra/METHOD.md`. Facts only, no code taken.

- **Ghidra notes still to act on:** notes r1-r38 are acted on, but for: torch and shield shown only
  with the off hand free (`cs-ghidra/archive/r29.md`, once the Preview's NPCs draw weapons). r52's high-confidence findings are applied but
  for what the sections below still list. ZNAM's default (`cs-ghidra/PLAN.md` row 13) is settled as it is: nothing
  in a CS dialog reaches 0x547bb0 (`cs-ghidra/archive/r68_cs_editor.md`), and Morrowind.exe's 0x4de380 reads a
  plugin's ZNAM as well as a save's (`cs-ghidra/archive/r65_leveled_spawns.md` 7).
- **Guesses to confirm or correct in Ghidra (Play's items and pickpocketing).** Each is in the code until its read:
  - sActorInCombat's "would attack" test (`95_wg_play_items.js` `wouldAttack`, cs-ghidra/archive/r73_reading_list.md): Play asks
    `77_wg_ai.js` `fightFor` (0x530a20) for a score to the player above 0, so the Preview's flee veto (one whose flee would
    win is not refused) and no line-of-sight or sneak test go with it. Read in 0x4e96f0 how it calls 0x530a20 (with the
    flee, the sight test, a knocked-out NPC), and whether a creature is refused the same way (Play: NPCs only). M.
- **To compare on Windows (Play's controls).**
  - A page pixel taken as one mouse count a device pixel (`95_wg_play.js` `lookRates`): not a Ghidra question; compare the
    turn with the game's on Windows.
- **Guesses to confirm or correct in Ghidra (Play's menus).** Each is in the code until its read:
  - Options lacks the game's Help Delay, Menu Transparency and AI Distance sliders (registry `Help Delay`, `Menu Alpha`,
    `AIDistance`; `95_wg_play_options.js` `show`): Play has nothing they would set yet. Controls and Video neither.
  - Play's .ess export (`toolscore/src/save_ess_write.rs`, `95_wg_play_save.js` `essSnapshot`): the layouts are read
    (cs-ghidra/records_and_files.md 11); not yet loaded in Morrowind. Left: `ACSC` (112 bytes) field by field for the dead.
    The spells in force (`save_ess_write.rs` `splm`, `95_wg_play_save.js` `essActive`; read 0x4544e0, 0x4545b0, 0x513560
    and 0x513c00 for each):
    - Field types: SPDT +36 cast chance (100, a float), +40 Corprus hours (0, a float), +44 cast time (a float: DaysPassed x 24
      + the hour, less the time the spell has run at the timescale; a constant one's the hour now), +48 the spell's state (5),
      +116 the item's charge (the worn copy's, else 0, a float), +159 ignore resistances (0; r97: a byte, +156 to +158 padding); NPDT +36 resisted (a
      float percent, Play's share for a running health one, else 0), +44 time (seconds run, a float; 0 for a constant one),
      +48 the sum so far (a float: Play's applied value for a Fortify, Drain, Resist or counter, else 0), +40 the magnitude (an int;
      for a timed Fortify or Drain the one left after resistance, its resisted share then 0, as Play keeps no other). Read what each
      field is and counts in.
    - Ids taken as 32 bytes (the gaps between the offsets) and the player as `PlayerSaveGame` at the caster (+52), in TNAM
      and as the target (NPDT +0). Read what TNAM names and what id the game writes for the player.
    - NAME counts the spells from 0 in the order written (r97: valid, the load raises its counter to the highest): abilities,
      diseases and curses by the spell list, then worn things, then running ones in the order Play holds them. Read the
      order 0x4544e0 walks.
    - VNAM written as 4 bytes of 0. Read its size and contents (r97 settled NAM0 and XNAM as one byte of 0).
    - Load an export with a Fortify in force in Morrowind (every working effect is state 5 now, r97 1) and check its
      number does not climb.
    - A disease, blight and curse written as kind 1, as an ability. Read the source kind 0x513560 gives them.
    - The effect's index: its place in the source's effect list, the first not taken (Self first) for a running one.
    - A running enchantment's item: the first carried thing with that enchantment (Play does not keep which cast it).
    - Left out: another's spell on the player (its caster is a clone the export does not write), INAM (Disintegrate,
      Bound) and CNAM (summons) effects, an eaten ingredient (read what source it is in the game).
    Each copy's own data (`save_ess_write.rs` `copy_data`, `95_wg_play_save.js` `essCopies`; read 0x4998e0 for each):
    - Settled by r97 §3 (H): XIDX is 4 bytes, the place in the stack's data list from 0 in its own order (worn or not); XHLT for
      every copy with data; XCHG when the charge is not -1, not below 0 and the thing is enchanted, any cast type. Play's
      order (the active copy first) is its own list's. Left: what `WIDX` +4 counts at the load.
    - `XHLT` 0 for a copy of a thing with no condition (a soul gem, clothing): read what the item data's condition holds
      for such a thing when it is made (0x4998e0 writes it always).
    - `XSOL` written as the creature's id with its NUL, as a plugin reference's (records_and_files.md 6.2); read its form
      in 0x4998e0.
  - Play's console (`95_wg_play_options.js`): FixMe picks a free side by whether the body can stand there, not by the game's ray
    at the eye's height (0x45d7a0).
    - tcl (`95_wg_play_options.js` `collision`, `ground`; `73_wg_scripts.js` `groundAll`; r73 5.2 settled the rest): how the game
      puts everyone on the ground when it is on again (a ray down from the feet, or up onto the land when under it, as Play
      does?), and whether it puts down fliers and swimmers too (Play does: every NPC and creature not disabled). Read 0x118's
      "on" branch in 0x5028a0 and what it calls per actor. Also whether the player's tcl pace takes the sneak pace and the 0.75
      back and side factors (Play: walk, run or sneak, the look's pitch, no 0.75), 0x543a40.
    - tm (`95_wg_play_options.js` `toggleMenus`; 95_wg_play.js's `wg-tm` rules): Play hides everything it puts in the view,
      the console too, and keeps the Preview's own messages (#toasts); whether the game's notify messages and the console
      itself hide under tm is not read (0x583e24, 0x5b2d90). Esc's main menu opens hidden under tm, as everything does until the
      console brings them back: not read either.
- **Guesses to confirm or correct in Ghidra (Spellmaking and Enchanting).** Left of the round of 2026-12-28
  (`95_wg_play_craft.js`, `cs-ghidra/items_services_and_lists.md` 12):
  - Enchanting a worn item (`makeEnchantment`; `95_wg_play_menus.js` `WgCopies.wornGone`, `leaveWorn`, `unGone`): the list
    has worn things (r73_reading_list §2.5) and the game takes nothing off as one is made from (r90_magic_and_player §1:
    neither 0x5c3d90 nor 0x499550 touches the worn list, and the copy's data is freed). Play now does the same by default
    (Static 2026-12-30, "Game's way, add switch"): the id stays in `A.equipped` with nothing carried behind it. Guesses,
    each to read in the game:
    - the figure keeps drawing it, the armor rating counts it and the weapon stays in hand (0x4958b0's equipment list
      walked by the paper doll 0x5cd560, the rating 0x4a0fd0 and the readied weapon), at the gone copy's last condition
      (the freed data's bytes; what 0x4a0fd0 and the weapon's wear read from the freed pointer);
    - a copy of it still carried is not the worn one (the worn mark 0x5d46b0 by object and data, or by object alone?);
    - the entry comes off when a copy carried is put on (0x495110 by slot), when the figure is clicked (0x5cb740), on a
      script's RemoveItem (0x4965d0's unequip by object) and when the last copy carried goes in a drop or a sale (0x58f810
      "unequipped first when none would be left", by object?);
    - the .ess export leaves it out of WIDX (`95_wg_play_save.js` `essGone`): what the game's save writes for a worn entry
      whose data is freed (0x4998e0), and what a load of that does;
    - Play's Lua condition list (`95_wg_play_lua.js`) reads the entry's condition for the id while a copy is carried.
    Options > Wraithguard > "Enchanting takes a worn piece off" (`95_wg_play_options.js` `enchantTakeOff`, off at first)
    is Play's fix: the piece comes off and the gear is told. It sits beside Play's other not-the-game's-rule switches
    (Videos follow the Master volume, Shuffled music); confirm the home with Static.
  - A soul gem's script variable OnPCSoulGemUse is set by its use in enchanting; Play does not run carried items' scripts.
- **Code Patch fix 30** (`viewer-shell/ui/src/92_wg_combat.js` `AIM_SPINE`; `cs-ghidra/animation_and_nif.md` 10.2): it makes the four
  shares of the ranged aim over the spine 0.347 each; a switch could offer it.
- **Code Patch switches** (`19_wg_codepatch.js`; which fix changes what: `cs-ghidra/code_patch.md` 10), left: 134's NPC
  light pick and enchantment recharge (not modeled); in Preview fights a voice line is not held back by fatigue below 0, a
  knock-down or a head under water (`cs-ghidra/code_patch.md` 5.2).
- **Unpatched behaviour read with the single-fix exes and not in Play yet** (`cs-ghidra/code_patch.md`): a
  merchant dressing again after a sale (0x5a720e; 7). (The armor hit at full volume, 0x54d906, is in: `92_wg_combat.js` `armorHitVolume`.)
- **Guesses to confirm or correct in Ghidra (armor hit volume)** (`viewer-shell/ui/src/92_wg_combat.js` `armorHitVolume`,
  `arrowLands`'s `armorWear` call; `73_wg_scripts.js` `playAt` `flat`; `cs-ghidra/archive/r73_reading_list.md` 6.2, `sound.md` 9):
  - r113 §3 (H) answers the split (taken before the floor of 1), the shot's swing (its own) and fix 38 (the swing's share
    always); all three are in. Left: **Full volume past the sliders**: the 250 case goes through the record's volume
    (r113 §3, as Play has it); whether the master slider still scales it (0x402730 and its caller) is unread.
- **Fights between actors** (`cs-ghidra/archive/r42_fight.md`, `cs-ghidra/archive/r48_guards.md`), left: the crimes the Preview has no layer for
  (`cs-ghidra/archive/r48_crimes.md` 1.3: theft, pickpocket, trespass, a werewolf's transformation, a harmful spell's own crime;
  `commitCrime` takes them once something drives them); the arrest outside Play (no window there, so it counts as
  dismissed and the guard attacks); in the combat's target choice the other enemies' `isTargetAttackable` (reach and
  path) is not asked, only the hidden player's sneak roll. From a Morrowind save, the cells and references the save
  changed are not read.
- **The CS's Object Window** (`cs-ghidra/archive/r52_cs.md`, `cs-ghidra/archive/r49_cs_compare.md` 4). For the Editor to do:
  - Leveled lists (r52 1): the CS's flags test (bit 3) before a list is sorted, whose meaning is not read.
  - **Decision (Static):** a file dropped from outside `Data Files\Meshes\` makes nothing, as in the CS (a mod
    manager's or OpenMW's data folder included): say if those should still make a record.
- **The CS's text tables** (`cs-ghidra/archive/r59_text_tables.md`; `editcore/src/texttables.rs`): the Hint Guide (0x44b870,
  its format is not read).
- **Guesses to confirm or correct in Ghidra (New NPCs)** (`editcore/src/edit.rs` `new_npc_defaults`, `first_id`,
  `cs_new_wander`; `cs-ghidra/archive/r68_cs_editor.md`). Each is in the code until its read:
  - "First race and class in their lists" is taken as first by id, case ignored (a sorted combo): read how the NPC
    dialog's init fills its race and class combos (sorted or in load order) and which index it selects.
  - Head and hair (settled by r74 §9 item 2, H: a random Skin part of that part, race and sex, never a vampire's, no
    Playable test; done in `random_head_part`, MSVC `rand` seeded from the time once, as 0x4029b9's `srand(time)`).
    Left: the parts are taken in id order and drawn as `rand() % count`: read at 0x530e43-0x530e88 (head) and
    0x530eab-0x530ef0 (hair) in what order the dialog lists the race's parts and how it turns `rand` into one.
  - The Wander package's reset byte is written 0; the CS's constructor leaves it unset: read what the AI_W writer puts
    there for a package made by that constructor.
  - The Wander package's time of day (`game_hour`) is written 0, which r68 as relayed does not state: read the byte the
    constructor sets between duration and the idles.
  - Not done yet: r68 reads the NPC writer clamping rank to 0 when there is no faction and writing disposition 50 for an
    auto-calculated NPC. Wraithguard's writer does neither (a new NPC already has rank 0, no faction, disposition 50).
    Read the NPDT write in the NPC save path to see whether an edited NPC should be clamped too.
- **PlaceAtMe's spot, left** (`viewer-shell/ui/src/73_wg_scripts.js` `placeSpot`; `cs-ghidra/archive/r72_guesses_and_rows.md` 5):
  - A spot for each copy, a static's earlier copies in the way (r74 2.1, H; done). The earlier copies are tested by their model
    box (the drawn one or the mesh read before; none known, they do not block), not their collision shapes; read in 0x6f3050
    what the level ray meets on a freshly placed static (its NiNode bounds or its collision triangles). The ray down for the
    surface does not see this call's earlier copies, so items do not stack on them as r74 says they can (M; 0x590c50).
  - The anchor itself is passed through by the ray for something in the way, and a floor is looked for from a unit over the
    anchor's height (M).
- **NPC torches, a chosen difference** (`viewer-shell/ui/src/18_cellpreview.js` `npcRoll`, `npcNightTenths`): the game rolls about
  once a second until an NPC's torch is out (`cs-ghidra/archive/r72_guesses_and_rows.md` 3); Play gives each NPC one lasting roll
  against the steps after 20:00 and everyone a torch after 20.24, since a torch means building the NPC again.
- **Guesses to confirm or correct in Ghidra (r104's changes)** (`cs-ghidra/archive/r104_held_actors_dead_saves_placed_items.md`): a
  placed item's own data and a held actor's stop are in. Left: (H, low) an actor killed while held finishes dying, and counts
  as killed (OnDeath, OnMurder, the hour of death), only once the script lets go; (H, later) an export that writes dead actors
  writes ACSC with state 19, or each dies again (`save_ess_write.rs`). Guesses (M):
  - A placed stack of several with data gives each copy the same data (`95_wg_play_menus.js` `placedData`); a light's time
    (INTV on a light) is not kept.
  - What holds an actor: any slot a script's PlayGroup or LoopGroup plays that is not Idle, the upper body's alone too
    (`73_wg_scripts.js` `scriptHeld`). Mobile flag bit 9, which 0x564f70 passes over, was not read.
- **Guesses to confirm or correct in Ghidra (r106's changes)** (`cs-ghidra/archive/r106_replaced_refs_cell_cache_loot_bag.md`): the two
  readers of a cell record, a move to a cell no plugin has, and the cell cache's order are in (Gardenfell patch 0047,
  `95_wg_play_spawn.js` `WgCellCache`). Left (M):
  - After NAM0, a master's reference found by the full id with this plugin's own place is edited, as one found by its full
    id is (world.rs `in_cell`). Read 0x4dd80b to 0x4dd9a5 for which branch that hit takes.
  - A ring cell put into a full list with no cell of the 5x5 to unload: the last one falls off the end (`WgCellCache.put`).
    Read what 0x48fa00 does when it finds none.
  - The overflow loot bag (`95_wg_play_spawn.js` `WgLootBag`): a plugin's item counts as changed when a script or the physics
    moved it (`WgScripts.moved`), and the temporary list's order is the cell's references' order. Read 0x4ddde0 for what
    sets record flag bit 1 on an item, and the list's order.
- **Guesses to confirm or correct in the game (r106 5)**: Write the patch warns that a master's temporary reference the patch
  moves stands twice when that master's place in the patch's list is not its load place (`editcore/src/build.rs`
  `moved_twice_warnings`). The code is read (r106 2, H); the doubling itself was not seen in the game (M). Load such a patch
  in the unpatched game and look in the reference's old cell.
- **Guesses to confirm or correct in Ghidra (r107's changes)** (`cs-ghidra/archive/r107_script_runtime_leftovers.md`): globals are
  stored as 32-bit floats and cut toward zero where a script reads them, and Fall on the player is in. Left (M):
  - The dialogue's Global filter and a text's %global get a short or long global cut toward zero, as a script's read does
    (`95_wg_play_talk.js`). Read how the INFO condition test for a Global filter and the text macro read the global's float.
  - Fall on an NPC or creature does nothing in Play, which has no fall for them (`73_wg_scripts.js` `fall`). The game drops
    it through its air physics (0x5295d0).
  - **Save Check's script outcomes** (`toolscore/src/save_ess.rs` `script_report`): r107 1 rates the outcome M (not run): a
    script changed since the save runs cut at the old code size or reads past its end, and a new local gives "only %d local".
    Load a save whose script header differs from its plugin's (`MWsave2003.ess`, tribunalmain 99 bytes vs 170) and watch
    what 0x4ffb10's copy does to the running script; correct the report's words if it differs.
- **Guesses to confirm or correct in Ghidra (r105's changes)** (`cs-ghidra/archive/r105_blight_heights_placeatme.md`): AddSpell,
  body heights (133, a creature's box, no scale), PlaceAtMe's ground ray and landing on earlier copies are in. Left (M):
  - A creature's box is its drawn model's; the game takes the mesh's "Bounding Box" node when it has one (0x4eefc0).
  - PlaceAtMe's rays against an earlier copy whose mesh is not loaded use its box; the game always meets its triangles, and a
    skinned shape by its sphere (r105 3; `placeCopyHit`).
- **Guesses to confirm or correct in Ghidra (Music, region sounds and snow ripples)** (`viewer-shell/ui/src/63_wg_sound.js`
  `musicPick`, `worldSound`; `viewer-shell/ui/src/44_wg_precip.js` `_snowStep`; `cs-ghidra/archive/r69_open_rows.md`): r69 says the
  music is a fresh random pick each time (not a shuffle) and snow ripples form every frame a flake is under the water. Each of these is in the code until read (M):
  - The music pick is even over the folder's tracks and leaves none out, the one just played included (r69 gives no
    exclusion). Read the music change 0x410fa0 and `MusicEvent` 0x403650 for the roll: whether it is `rand() % count`
    (slightly uneven) and whether it rerolls the track just played.
  - Snow ripples: `rainHit` keeps at most 256 rings a step, so with many flakes under the water near the eye some of a
    frame's are dropped; the game's ring sprites have a cap of their own. Read 0x4525d0's water test and the ripple pool
    in 0x4502a0 for that cap and what happens past it.
  - Whether the Code Patch changes either of the two (no fix is noted in `cs-ghidra/code_patch.md`); if it does, give it a
    switch (Play's Options > Wraithguard "Shuffled music" is the non-game shuffle for now).
  - NearWaterUnderwaterFreq's value with no Morrowind.ini line or fallback is taken as 0.3 (`63_wg_sound.js` FALLBACK),
    Morrowind.ini's own; read the game's default for a missing `[Water]` line.
  - Under water Play plays as the game's software 3D sound: the hardware path's 0.7 speed for every listed sound (r113 §5)
    is not taken, and Play has no 3D Sound Quality setting. Read 0x48cdb0 for whether the software path also slows them.
  - The master slider is multiplied into the music volume v before its decibel scale (`63_wg_sound.js` `placeMusicVolume`,
    `musicGain`; r113 §1 names the master for sounds only). Read 0x403a10's callers for whether the master enters v.
  - A slider at its top is taken as the full byte 255 (`level`); r113 §1 has `changeVolume` 0x510c30 divide by 250 and
    `Sound::Play` 0x510a40 by 255, and the sliders' own bytes are /250 (sound.md section 5). Read which divisor each of the
    page's sounds takes (a one-shot, a loop, a footstep) and whether a full slider is 250 or 255.
  - The music volume Play starts at, 0.5, is now a gain of 0.10 on the game's decibel scale (`musicGain`, r114 §2). Read
    the default the game's settings reader (`writeRegistrySettings` and its reader, sound.md section 5) gives the music
    volume when the registry has none, and start Play there.
- **Lock and Open on an object, left** (`viewer-shell/ui/src/93_wg_magic.js` `lockOpen`; `cs-ghidra/archive/r72_guesses_and_rows.md` 6): one that
  works should also play "Open Lock" and tell the player sMagicLockSuccess or sMagicOpenSuccess; Play only logs it.
- **Guesses to confirm or correct in Ghidra (r75's changes)** (`cs-ghidra/archive/r75_play_plan_and_open_rows.md`):
  - A spell's crime (`viewer-shell/ui/src/73_wg_scripts.js` `commitCrime`): the player is not counted as one who sees the
    victim; whether the player stands in the list 0x570c60 walks is not read. A victim that did not notice the caster (flag
    0x8000000) reacts as one that did.
  - Landing (`71_wg_walk.js` `land`, `06_gl.js` `_walkStep`): the drop of a few units after an arrival or the end of a
    levitation sounds too. NPCs make no landing sound because Play's do not jump or fall.
- **Guesses to confirm or correct in Ghidra (Storm idle)** (`viewer-shell/ui/src/77_wg_ai.js` `idleState`, `stormNow`,
  `facesStorm`; `cs-ghidra/archive/r74_todo_guesses.md` 5, `cs-ghidra/animation_and_nif.md` 8.2). r74 settled that only the
  wind's speed counts (over fStromWindSpeed), rooms that behave as outdoors count, and nobody is turned; the code now does
  that. Still to read:
  - Which wind value 0x5404f6 compares with fStromWindSpeed: the code takes the blend's own Wind Speed (each weather's
    record value x its weight, 0 to 1), not the sky's walking speed (Wind Speed x 8, at most 70, `25_sky.js` `windBase`),
    nor that speed's per-frame walk. Read the WeatherManager field it loads.
  - The facing test (0x5407c0, dot under -0.5, M): the code takes the actor's heading [sin, cos] against the wind's way
    (toward +Y; ash and blight away from Red Mountain), so it means facing into the wind. Read which two vectors 0x5407c0 takes.
  - Creatures (M): r74 found no kind test there, so the code lets a creature whose model has IdleStorm play it. Confirm
    no caller of 0x53fba0 keeps creatures out.
  - "It loops until something replaces it" (r74 5.1): the code goes back to the plain idle once the wind drops or the
    actor no longer faces so. Read whether 0x53fba0 takes IdleStorm off then, or leaves it until another group replaces it.
  - Where the test stands among the idles (the code: after the crossbow, sneak, swim and spell tests), and the werewolf
    and submerged tests r74 lists (the Preview has no werewolf actors; its swim test comes first).
- **Guesses to confirm or correct in Ghidra (Blight storm disease)** (`viewer-shell/ui/src/95_wg_play_fight.js` `blightStep`,
  `idle`, `startIll`; `cs-ghidra/archive/r73_reading_list.md` 6.1, `r75_play_plan_and_open_rows.md` 6.1). The roll, the chance
  and the list are read (H); a storm's blight sits in the player's list with nothing started. Still to read:
  - M (r75 §6.4): whether such a blight ever starts its effects (the code: never, until AddSpell or a Lua mod gives the same
    spell; r75 found 0x52c9b0 runs for the player only at the starting cell, the birthsign window and a quick start). Read
    the save's own spell and active-magic records for one (r75: not checked) and any other caller of 0x52c9b0's work. No Code
    Patch fix is known for it, so no switch.
  - That the add at 0x44efb0 refuses a spell already in the list (the code: one already carried, started or not, stays as
    it is). Read the spell list's add it calls.
  - That AddSpell of a blight already in the list starts it (the code: the mark goes and its effects go on). Read AddSpell's
    handler on a spell the actor already has.
  - That 0x44efb0 runs only where the cell has weather (the code: outdoors or a room that behaves so, as the per-frame
    step 0x440c80 tests, `sky_weather_and_render.md` 2.1), and for Blight as the coming weather too (the code: its weight
    in the transition either way). Read 0x440c80's call of the weathers' simulate.
  - The pick (the code: rand x the list's length, the list in the order the menus' records hold them, not the load
    order's); read 0x44efb0's index and 0x4415e0's order.
- **Guesses to confirm or correct in Ghidra (Storm walk)** (`viewer-shell/ui/src/77_wg_ai.js` `stormWalk`;
  `73_wg_scripts.js` `go`, `byControls`; `06_gl.js` `_walkStep`; `cs-ghidra/archive/r74_todo_guesses.md` 4.4). r74 (H): outdoors in
  wind over fStromWindSpeed, moving and not submerged, the speed x (1 + fStromWalkMult x the dot of the way and the wind's);
  the code does that for NPCs, Lua-driven actors and the player. Still to read in `movementPhysics` 0x53e270:
  - Whether both are unit ways (the code: the move's way and the wind's way, each of length 1, so 0.8 to 1.2), or one is
    the wind's own vector (its speed in it).
  - Which wind speed is compared with fStromWindSpeed: the code shares `stormNow`'s guess (the blend's Wind Speed, "Storm
    idle" above).
  - "Submerged": the code takes the swim test (water over fSwimHeightScale x 128 above the feet); read the flag 0x53e270 tests.
    Whether it applies in the air (the code: the player's keys' move while airborne too) and to a flyer or levitator (the
    code: yes).
  - One standing at the surface of water drifts with the wind (r74 4.4): not coded; read how far a frame and which actors.
- **Guesses to confirm or correct in Ghidra (Who is looked at for a crime)** (`viewer-shell/ui/src/73_wg_scripts.js`
  `crimeHere`, `commitCrime`; `cs-ghidra/archive/r71_theft_and_stairs.md`, `cs-ghidra/crime_and_stealth.md` 5.1-5.3, 11.2): r71 (H) says
  only NPCs in the player's cell witness a theft and no creature notices one; the notes say "active (flag bit 2)" and
  "the same cell when the interior flag +0xac is set". Guesses (M):
  - "Active" is taken to be an actor in a loaded cell (Play's room indoors, its 3x3 outdoors: `here`), so outdoors any
    loaded exterior cell's actor within fAlarmRadius counts and no interior's does. Read which list 0x570c60, 0x5704b0 and
    0x570a60 walk (the process manager's active actors?) and what sets and clears bit 2 as cells load and leave.
  - The Preview (not Play) has no loaded-cell test: the scene's centre interior is the player's cell, and outdoors any
    exterior actor of the scene counts.
  - An actor a script moved (Position, PositionCell) is in the cell `cellNow` gives; read whether 0x5704b0 compares the
    actor's own cell or its reference's list.
  - Whether the Code Patch changes any of it (no fix is noted in `cs-ghidra/code_patch.md`); if it does, add a switch.
- **Guesses to confirm or correct in Ghidra (Expelled for a crime)** (`viewer-shell/ui/src/73_wg_scripts.js` `commitCrime`,
  `crimeSeen`; `cs-ghidra/archive/r85_data_rows.md` 1, `cs-ghidra/crime_and_stealth.md` step 7): r85 (H) is in: the first witness
  with Alarm 100 expels the player from the victim's faction (the NPC victim's own, for an Attack or a Killing) when joined and
  not expelled, before the bounty and with or without one; r114 §1 (H) is in: a Pickpocket's is the victim's, a Theft's or
  Trespass's the owner's. Guesses (M):
  - Play shows sExpelledMessage with the faction's name, as its PCExpell does. Read whether `setExpelled` 0x4ad2e0
    shows it or only the script function's wrapper does.
  - A hidden werewolf's Attack or Killing never reaches a witness in Play (`crimeSeen`'s processCrimes gate, r48), so the
    expulsion r85 has for it ("also when a hidden werewolf gets no bounty") is reached only by the crimes past that gate.
    Read whether 0x522040 really drops such an offender, or only `crimeWitnessed` holds back its bounty.
- **Guesses to confirm or correct in Ghidra (The same cell test beyond crimes)** (`viewer-shell/ui/src/73_wg_scripts.js`
  `cellHere`; `cs-ghidra/archive/r71_theft_and_stairs.md`): r97 §4 and r101 (H) settle the callers: `detectPresence`'s nine
  callers, Detect on the map, the head turn, the idle lines and the spacing all match `cellHere`. Left (M):
  - GetDetected: its observers are taken to be the loaded cells' only, whatever cell the subject is in. Read which of the
    two script functions behind `detectPresence` is GetDetected (r97 §4 left it open) and its loop.
  - The Preview (not Play) loads several cells: an actor of an interior other than the scene's centre now neither walks nor
    blocks there. That is the game's one interior, not an editor need; if it gets in the way, it wants a switch.
- **Guesses to confirm or correct in the game (rain and snow over walls, r77 7)**: rain and snow are drawn with no depth test,
  over walls, roofs and ground nearer than a drop (`44_wg_precip.js` `depthAsGame`; the old look is Options' "Rain and snow
  behind walls"). The depth property and the draw order are read (H); the look is inferred (M). Stand under a roof in the
  rain in the unpatched game and look up.
- **Guesses to confirm or correct in Ghidra (r77's changes)** (`cs-ghidra/archive/r77_open_rows.md`): the crosshair, Touch's
  reach, the map's fog, the doll's shield and the Activate package on a load door are in. Guesses (M):
  - The map's blob on its square's south-west corner: H for x, H/M for y (`95_wg_play_map.js` `blobs`). Read 0x420710 and
    0x420520's row once more if the fog looks shifted north or south.
  - Load doors (`95_wg_play.js` `npcThroughDoor`): r114 §5 (H) is in: the NPC's own key, the LockedDoor sound at the door,
    the trap first. Once through it stands on the far side with its package not done (`73_wg_scripts.js` activate,
    `through`): read what the package does with a target in another cell. The trap's Disarm Trap and Open Lock Fail sounds
    are played at the door (`npcBlocked`): read where 0x4e9610 plays them for a non-player. A script's Activate with an
    actor (r77 5) is not in yet.
  - Touch's reach (`92_wg_combat.js` `touchReach`): Code Patch fix 96 is taken to change it as it changes a blow's (one
    function, 0x5584c0).
- **Guesses to confirm or correct in Ghidra (Idle lines)** (`viewer-shell/ui/src/95_wg_play_talk.js` `idleTick`, `idleBody`;
  `cs-ghidra/archive/r101_who_is_near.md`): r101 (H) is in: a line is rolled only while the NPC's lower body is in a group
  under Idlehh, so none in a weapon's stance. Guesses (M):
  - A walk, a turn or any other group is taken as past Idlehh too, by the group numbers of `cs-ghidra/archive/r44_anim.md` 1b
    (so a walking NPC says none), and nothing played on the lower body (the mesh's own pose) as Idle. Read 0x53fba0's
    compare and which group a standing NPC with no play has.
- **Guesses to confirm or correct in Ghidra (Actors sliding past each other)** (`viewer-shell/ui/src/77_wg_ai.js` `room`,
  `HEAD_ON`, `HEAD_TURN`, `KEEP`; `viewer-shell/ui/src/73_wg_scripts.js` `stepTo`, `NO_PROGRESS`, `go`; `cs-ghidra/archive/r71_theft_and_stairs.md`): r71 (H)
  says actors slide past each other instead of pushing, and an NPC making no progress counts as blocked (M that this
  fixes the NPCs stuck on stairs: Static to test in Play). Guesses (M):
  - "No progress" is taken to be the movement: less than a tenth (`NO_PROGRESS` 0.1) of the step it asked, after the
    room is kept. Read whether the game measures the distance to its target instead, and its threshold (the movement
    code at 0x53e270 and the walk's blocked handling in the travel/wander packages, 0x534740, 0x5333b0).
  - The slide (r74 4.3, H, 0x5511d0: 0.99 of the way to the contact kept, the rest slid; head on, a dot under -0.7, the
    normal turned by a quarter of its perpendicular, never for the player; coded in `room`): the dot is taken as the
    step's way with the contact normal (from the other's centre to the meeting point), and the perpendicular as the one
    to the mover's own right ((-ny, nx)); the rest of the step as (1 - t) of it. Read 0x5511d0 for the dot's two vectors,
    the perpendicular's sense and what is slid after the 0.99.
  - The room's size (56) and its height window (128) are the Preview's own, unchanged (r16 1d: no game constant found).
  - A travel package whose leg is given up is ended (`go` returns true, travel marks itself done), as it already was for
    a wall; read whether the game's travel tries again.
  - The "is held up" line in the Scripts log is temporary, for Static's stairs test: take it out once confirmed.
  - The room's slide (or push out) is asked of the walls too (`aiBlocked` on the whole move, `stepTo`; 88g): held by a
    wall there, the actor stands where it was (no progress, so blocked) rather than sliding on round the other. Read
    whether 0x53e270 resolves walls and actors in one sweep (and slides along both) or one after the other.
  - Whether the Code Patch changes any of it (no fix is noted in `cs-ghidra/code_patch.md`); if it does, add a switch.
- **Guesses to confirm or correct in Ghidra (Walls, slopes and steps)** (`viewer-shell/ui/src/71_wg_walk.js` `wallIn`,
  `stepUp`, `slid`, `aiRays`, `aiMove`, `STEP_PROBE`, `RISE_MIN`, `SLIDE_MIN`; `viewer-shell/ui/src/06_gl.js` `_wall`,
  `_walkStep`; `cs-ghidra/archive/r71_theft_and_stairs.md`, `cs-ghidra/player_and_progress.md` 6.1): r71 (H) says actors slide along
  walls, walk slopes under 46 degrees and are lifted over steps under 32. Settled: 46 degrees and the step 32 (the body
  box starts 32 above the feet). Guesses (M):
  - The body: level rays from the middle of the feet at 32.5 (just over the step box; it was a step + 4) and at 69.6
    (0.6 of the eye), reaching 14.5 (an NPC's lower ray) or 29 (the rest) past the step. The game's body is a box
    (`MACT_setupCollision` 0x52b9d0): read its size, and the sweep the movement code does with it (0x53e270), to replace the
    rays.
  - The slide: the step less its part along the wall's normal (the hit triangle's), tested again; head-on (less than
    `SLIDE_MIN` 0.01 of the step left) it stops. Read how 0x53e270 resolves a hit (one slide, several, a push out).
  - The step: the floor is looked for `STEP_PROBE` (2) past and short of where a ray met something; the rise is measured
    from the floor the body's front stands over (a tread within a step of the feet), not the feet, since the body's front
    meets the next riser before its middle is over the first. Read how the game's step box lifts the actor (the ground
    clamp `FUN_00552290`, `FindDropPoint`), and whether the 64 (2 x step) clamp limit counts here.
  - The slope: a floor ahead that rises more than `RISE_MIN` (0.05) of the step's length and is steeper than 46 degrees is
    a wall for an NPC (the land's normal from its heights 16 round). The game instead lets the actor stand unsupported and
    slide down (player_and_progress 6.1): read whether an NPC on such a slope slides back or is held.
  - The player keeps its own slope test (Play only, a rise over 1) and falls back to each axis on its own where the
    normal is not known (the drawn meshes, an actor in the way).
  - An overhang (a surface met by a body ray whose normal, turned to the body, points down: the underside of a stair
    run) is a wall whatever its tilt (`slopeAhead`, 88g); only a surface facing up counts for the 46 degrees. Read
    whether 0x53e270's sweep tells the two apart the same way.
  - Whether the Code Patch changes any of it (no fix is noted in `cs-ghidra/code_patch.md`); if it does, add a switch.
- **Guesses to confirm or correct in Ghidra (Breath under water)** (`viewer-shell/ui/src/71_wg_walk.js` `breathe`,
  `breathBar`, `holdMax`, `headHeight`; `viewer-shell/ui/src/06_gl.js` `_walkStep`; `viewer-shell/ui/src/95_wg_play.js`
  `drawBreath`; `cs-ghidra/archive/r70_open_rows.md`, `cs-ghidra/archive/r74_todo_guesses.md` 6, `cs-ghidra/player_and_progress.md`
  6.2): r70 and r74 (H) settle the test (the feet + the box's 133 x the race's height, +0x366, 0x5299f0; a sneak changes
  nothing), the damage (fSuffocationDamage x the frame's time every frame, 0x567cb0 at 0x568112), the whole refill on
  surfacing or under Water Breathing, and fatigue *under* 0 emptying it. Guesses (M):
  - The Drowning Damage sound and the log line once a second out of breath, the first as it runs out. Read how often
    0x567cb0 / `applyHealthDamage` 0x557cf0 starts the sound when the damage comes each frame (each frame, not restarted
    while it plays, as sound.md has for Health Damage?).
  - fHoldBreathEndMult (0.5) is not used: r74 6.3 found no use of it (M). Confirm nothing reads it.
  - The breath window (r74 6.5, H, made as the game's: `95_wg_play.js` `drawBreath`, `BREATH`): its place, size, label,
    border, padding and colors are settled. Guesses: "red" when empty as 255, 0, 0; the sine's 8 a second as radians
    (alpha 0.6666 + 0.3333 x sin(8 x seconds since it emptied)); the label sBreath in `color_normal`; the frame a plain
    5 border, not the game's border art. Read 0x62fdb0 / 0x6300e0 / 0x630190 for the red's floats, the sine's argument,
    the label's color and the frame's NIF; and whether the HUD also builds the fourth 65 x 12 bar of r50_ui §2.
  - The player only: Play's NPCs do not swim. The update is every actor's; once NPCs swim, give them breath too.
  - A door, a travel or a load starts with the head out of the water and the breath full (`06_gl.js` arrival branch,
    `95_wg_play_save.js` `wipe`) until the first step finds water. Read whether the game keeps the breath (ACDT +16)
    across a cell change and what a save stores and brings back for it.
- **Guesses to confirm or correct in Ghidra (The floor from the body's corners)** (`viewer-shell/ui/src/71_wg_walk.js`
  `bodyFloor`, `FOOT`, `BOX`, `aiFloor` with `body`; `viewer-shell/ui/src/06_gl.js` `_bodyFloorAt`; `viewer-shell/ui/src/73_wg_scripts.js`
  `floorAt`; `cs-ghidra/archive/r71_theft_and_stairs.md`, `cs-ghidra/archive/r74_todo_guesses.md` 4.1, 3.4): r74 (H) settled that the
  corners are asked only when the middle's floor is over 2 from the feet, win only when higher, have no slope test, and
  are the actor's own box turned and scaled. Guesses (M):
  - The box: 29.28 across and 28.48 along the heading (r74 3.4 gives the two half-widths, not which is which), the same
    for every creature, and scaled by the reference's scale (r74 4.1 "turned and scaled"; 3.4 says the height is not
    scaled by the reference). Read in `MACT_setupCollision` 0x52b9d0 which half-width is x and which y, a creature's box,
    and what scale 0x553180 applies to the corners.
  - The player's box turns with the look (or with `walkAz` during Play's camera swing). Read which heading 0x552290
    uses for the player.
  - The slope rule stays on the step ahead (`wallIn`, `_wall`); "the winner's slope decides" (r74 4.1: up needs under 46
    degrees and a rise under 64, down stays grounded within 64) is not applied to the floor the corners give. Read in
    0x552290 how the winner's normal is used after the five rays.
  - Only a walking body's floor (an NPC's step, the player's walk and landing) uses the corners; a spot looked for
    something else (a summon's place, arrivals, the probe ahead in `stepUp`) is still one point. Read whether the game's
    drop point (`FindDropPoint`) uses the corners too.
- **Guesses to confirm or correct in Ghidra (Line of sight)** (`viewer-shell/ui/src/73_wg_scripts.js` `los`, `headOf`,
  `modelHeight`, `landIn`; `viewer-shell/ui/src/71_wg_walk.js` `lineIn`; `cs-ghidra/archive/r71_theft_and_stairs.md`,
  `cs-ghidra/archive/r74_todo_guesses.md` 3.1-3.2, `cs-ghidra/crime_and_stealth.md` 5.3, `cs-ghidra/script_runtime.md`
  GetLineOfSight, `cs-ghidra/combat.md` line of sight): r71 (H) says the sight ray (`HasLineOfSight` 0x53b200) runs from
  head to head against the collision shapes; r74 (H) settled the heights (5 over +0x2c: 138 for people, a creature's box,
  no scale), the land blocking out of doors before statics and activators, and no slack at the ends. Guesses (M):
  - Walls block from both sides: the ray meets a collision triangle whichever way it faces. Read 0x53b200's ray (and
    the cell geometry test under it) for a face test.
  - A creature's height: Play takes its drawn model's box (z1 - z0), and 128 for one not drawn yet. Read the other
    writers of +0x2c (r74 searched only 0x52b9d0) and the box-with-no-height case (the bounding radius) against Play's box.
  - The land test samples the land's heights 64 apart along the ray (`LAND_STEP`), so a ridge narrower than that can
    be missed; the game tests the ray against the land itself. Read 0x53b200's land test for its step or triangle test.
  - Combat's ranged and target-spell modes (2, 5) aim from the shooter's 0.7 of its height to the target's 0.05
    (combat.md, r39_ranged 1): Play's combat still asks the head-to-head ray for every mode. Confirm and give `los`
    those heights for them.
  - With the Collision shapes off, or before the world is built, the drawn meshes are asked as before (back faces
    culled, 40 past the observer, ignoring 80 short of the target): Play's own, not the game's.
- **Guesses to confirm or correct in Ghidra (Play's map picture)** (`viewer-shell/ui/src/95_wg_play_map.js` `leftOut`,
  `hidden`; `viewer-shell/ui/src/06_gl.js` `mapPicture`, `_mapHide`; `cs-ghidra/archive/r70_open_rows.md`,
  `cs-ghidra/ui_menus_and_video.md` 9.1): r70 (H) says the local map picture leaves out doors, items and lights as well as
  people. Guesses (M):
  - "Lights" is taken as every LIGH reference, a fire or a glow that cannot be carried as well as a lantern. Read
    `MapController::renderMapTile` 0x41fea0's test on the reference (the object type, or the light's carry flag).
  - "Items" is taken as the twelve carriable kinds (ALCH, APPA, ARMO, BOOK, CLOT, INGR, LOCK, MISC, PROB, REPA, WEAP and
    LIGH); containers and activators stay. Read the same test for which object types it skips.
  - The picture's lamps stay off (as r64_maps 1 has the light: the ambient and one directional, Play draws no lamp
    there), so a light left out takes nothing else away. Read whether the scene's lights are detached for the picture.
- **Guesses to confirm or correct in Ghidra (Dispel and Remove Curse)** (`viewer-shell/ui/src/93_wg_magic.js` `chanceStep`,
  `land`, `frame`, `removeType`; `cs-ghidra/archive/r70_open_rows.md`, `cs-ghidra/archive/r74_todo_guesses.md` §1,
  `cs-ghidra/magic.md` 8.8, `cs-ghidra/code_patch.md` fix 21): r70 (H) says Dispel's chance is one number shared by
  everyone (0x7c830c), Remove Curse's another (0x7c8310), 0 at program start, never reset or saved, each frame adding
  magnitude x frame time cut to a whole number. r74 §1 (H) settled the add before the roll (the remover only while the
  number is over 0), the magnitude rolled again every frame with a duration (no AppliedOnce), one whole roll with none,
  a Dispel's own spell not spared, and the walk started again after each removal. Guesses (M):
  - A Dispel or Remove Curse with no duration runs once, as one second. Read how long an effect of duration 0 stays in
    the list after the updater 0x518460 hands it to 0x461cc0 / 0x461d40 (code_patch.md fix 21: a Dispel that succeeded
    stays in it), and so how many frames it adds and rolls.
  - The frame time is the whole frame's, not the last frame cut to what is left. Read which time 0x518460 passes.
  - One with a duration whose magnitude range is 0 is kept and still rolls against the shared number each frame; one
    with no duration that rolls 0 does nothing. Read whether 0x518460 runs an effect whose roll is 0.
  - The edge stop (r74 4.2, H, 0x552290; `edgeStop`, `edgeFree`): an NPC that only a corner holds, the middle's floor
    more than max(64, its width) lower, stops at the edge. Guesses: the width is the box's across (2 x 29.28 x its
    scale); the drop is measured from the feet; no floor under the middle counts as a drop; "on a path" is a walk the
    path grid or navmesh routed through points (`_route.path`), "following" an AiFollow or AiEscort being carried out;
    the stopped step counts as blocked (`go` gives the leg up). Read 0x552290's width, its exemption test, and what the
    stop does to the walk.
  - The walk's restart (r74 §1.4) is coded for the running spells only; the disease, blight or curse taken off the
    actor's own spell list are still rolled once each. Read whether 0x4556c0's spell-list removal restarts too.
  - Patched (fix 21): one try at the rolled magnitude, the number cleared, nothing kept for a duration. Read what
    0x461cc0's patched path passes as the chance.
- **Guesses to confirm or correct in Ghidra (Weapon choice)** (`viewer-shell/ui/src/92_wg_combat.js` `weaponPick`,
  `takePick`, `condNow`, `decide`, `wear`, `shoot`; `cs-ghidra/archive/r70_open_rows.md`, `cs-ghidra/combat.md` 14.2, 11.4, 15.8):
  r70 (H) says an NPC picks no ranged weapon while it is swimming or deep enough under water itself, and never a weapon
  at condition 0; r74 §7.4 (H, 0x5375a0) settles that only the best-scoring weapon's copies with data of their own are
  tested, and when all of them are at 0 no weapon is chosen, not the next best (coded). Guesses (M):
  - The water test (r74 7.1, H: swimming, or the feet under water and its level over 0.7 x (feet z + height); coded in
    `tooWet`): the height is taken as the actor's own (+0x2c, 133 for an NPC), not +0x366 (x the race's height). Read
    which field 0x5376f9 to 0x537728 loads.
  - The ThrowWeapon test (r74 7.2, H; coded): a model whose groups are not known yet passes. Read 0x470a50 for what it
    asks (the model's .kf, or the actor's loaded animation).
  - Only a weapon with condition data (health above 0) has copies with data of their own (r74 §7.4: only those are
    tested); a thrown weapon or one with no health is never "broken". Read which item records 0x5375a0's copy test finds
    item data on (a thrown stack, a weapon with health 0).
  - A broken NPC weapon's 0, and the wear of a weapon it puts away for another (`takePick`), is kept by its id
    (`A._cond`), so every copy of the same weapon reads as that one: an id at 0 counts as every copy broken, so no
    weapon (r74 §7.4), though the game would take a sound copy of it. Read how
    the inventory keeps each copy's item data (0x496710, `items_services_and_lists.md` 1) to keep it per copy.
  - Equipping a new pick (0x52c770) does not put on the best shield, or take it off for a bow or a two-hander, and the
    NPC's mesh still shows the weapon the auto-equip pass gave it (the engine builds it). Read 0x52c770's shield branch;
    the shown weapon needs the engine to rebuild the hand model.
- **Guesses to confirm or correct in Ghidra (Tooltips)** (`viewer-shell/ui/src/95_wg_play_menus.js` `tipFor`, `itemTip`;
  `viewer-shell/ui/src/95_wg_play.js` `lockLine`, `tipFor`; `cs-ghidra/archive/r70_open_rows.md`, `cs-ghidra/ui_menus_and_video.md`
  6.2): r70 (H) says an item aimed at in the world shows its full tooltip, and a door or container reads "Lock Level: N"
  locked and "Lock Level: Unlocked" unlocked. Guesses (M):
  - Which unlocked doors and containers show "Lock Level: Unlocked": here those where a lock level remains (a plugin's
    unlocked lock with a level, or one a script or spell unlocked), none with no lock data or a level of 0, as
    r52_misc 9 has it. Read the tooltip builder's lock branch (the lock attachment's level and locked flag) for whether
    any lock attachment shows the row, and whether a level-0 lock does.
  - The world item's stack (r74 §8 item 3, H, settled and done: a stack of 2 or more gets its NAM9 count in the name, a
    gold pile its amount; taking it gives the whole stack). Left (M): the amount is coded as the count times the pile's
    size from its id (gold_005: 5), as `take` gives it, not the record's value; a single gold coin shows "Gold (1)"
    (OpenMW's rule); gold keeps the sWeight and sValue rows; a taken stack's theft value is one item's. Read 0x590d90's
    gold branch (what it multiplies, the test for 1, the rows it skips) and the crime value 0x52c010 is given for a stack.
  - The world item's condition, charge and soul come from its own copy (a dropped one's) else the record's full values;
    a plugin reference's own health or charge (XHLT, XCHG) is not read yet. Read whether the tooltip takes them.
  - itemTip's rows against `cs-ghidra/ui_menus_and_video.md` 6.2 (OpenMW's rows, open M; r70's row fixes are not in
    this tree), unchanged until read: weapons have no sType row (the notes put it first); armor shows the weight class
    before sCondition (the notes: after it; OpenMW puts it in the sWeight row, "Weight: 30 (Heavy)"); lights have no
    sDuration; lockpicks, probes and hammers show sUses before sQuality (the notes list sQuality first); apparatus has no
    sQuality; potions and ingredients show their effects after sWeight and sValue. Read the tooltip builder for each
    item type's rows in order, and their GMSTs.
- **Guesses to confirm or correct in Ghidra (Race menu heads and hairs)** (`viewer-shell/ui/src/95_wg_play_chargen.js`
  `parts`; `viewer-shell/viewcore/src/playdata.rs` `tables`; `cs-ghidra/archive/r70_open_rows.md`, `cs-ghidra/player_and_progress.md`
  12.2): r70 (H) says 0x60aeb0 offers playable skin heads and hairs of the race and sex with no vampire or first-person
  test, in load order (new parts at the end, 0x4c0cee / 0x4f1a40; a replaced part in its place, 0x4c0d34); all in.
  Guesses (M):
  - A part a plugin deletes (DELE) is left out of the list. Read whether 0x60aeb0's list, or the load at 0x4c0cee /
    0x4c0d34, skips or removes deleted BODY records.
  - A part that a plugin deletes and a still later plugin brings back keeps the place it first had. Read whether the
    deletion takes it out of the list at 0x4c0d34 so that the return goes to the end.
- **Guesses to confirm or correct in Ghidra (Faction reactions)** (`viewer-shell/editcore/src/dialogue_game.rs`
  `toward`, `disposition`, `faction_values`; `cs-ghidra/archive/r73_reading_list.md`, `cs-ghidra/dialogue_and_journal.md` 4, 6):
  r73 (H) says a joined faction with no reaction entry in the speaker's faction is skipped and a tie goes to the first
  in the speaker's faction's list, and a member of the speaker's own faction takes that faction's entry for itself, 0
  without one (r73 1.5); all are in, for the disposition and for Reaction Low and High. Guesses (M):
  - A list with two entries for the same faction: here each counts. Read whether the loop stops at the first match.
- **Dropped dialogue conditions** (`viewer-shell/editcore/src/dialogue_graph.rs` `KnownIds`, `speaker_ok`;
  `cs-ghidra/archive/r112_dialogue_leftovers.md` 5): r112 (H) is in for the speaker's id, race, class and faction, the PC
  faction and the Global, Journal, Item, Dead and Not ID / Faction / Class / Race conditions. Not yet: a speaker cell or
  Cell / Not Cell that is no cell's whole name (an unnamed exterior's is its region's name, sDefaultCellname with none),
  and a Local or Not Local that no script declares. Both are dropped by the game too; the cells need the load order's
  cell and region names, the locals every script's declarations.
- **Dialogue conditions Play does not answer** (`viewer-shell/ui/src/95_wg_play_talk.js` `stateFor`;
  `cs-ghidra/archive/r112_dialogue_leftovers.md` 7, `cs-ghidra/dialogue_and_journal.md` 4.4): Alarmed (the speaker's AI state 9),
  Friend Hit (the friendly-fire hit count), Should Attack (the fight weight toward the player at least 100) and Werewolf
  are sent as 0; Play keeps none of the four as the game does. PC Common and Blight Disease are taken as GetCommonDisease
  reads them (a spell of that type in the player's list); read whether the condition (0x4b0190's cases 40 and 41) asks
  the same.
- **Not Local's array** (`viewer-shell/editcore/src/dialogue_graph.rs` `speaker_ok`; `cs-ghidra/archive/r112_dialogue_leftovers.md`
  2): r112 (H) is in: no such local passes, and with one the comparison must be false. The game picks the short, long or
  float array by the condition's own kind letter, not the variable's; the rehearsal compares the local's value as the
  page sends it. Read what a short local named in a float condition (or the other way) reads in 0x4b04c8.
- **Guesses to confirm or correct in Ghidra (PC rank with no PC faction)** (`viewer-shell/editcore/src/dialogue_graph.rs`
  `speaker_ok`, `viewer-shell/editcore/src/dialogue.rs` `new_response`; `cs-ghidra/archive/r73_reading_list.md`,
  `cs-ghidra/dialogue_and_journal.md` 4.2): r73 (H) says a response with a PC rank (byte not -1) and no PC faction tests
  the player's rank in the speaker's faction; that is in, with a non-member at -1. Guesses (M):
  - A speaker with no faction: here the byte is not tested (passes), as before r73. r52_dialogue 1 read this branch as
    failing when the NPC has no faction. Read the no-PC-faction branch of the INFO filter (FUN_004b0190) for what it
    does when the speaker's faction is null.
  - A member at a rank the window does not give (In game tab): passes for a byte of 0 or below, else assumed and listed
    unchecked. Play always gives the rank.
  - The CS's own new response: here -1 in the PC rank (and the speaker's rank). Read the CS's new-INFO defaults.
- **Guesses to confirm or correct in Ghidra (Create class)** (`viewer-shell/ui/src/95_wg_play_chargen.js` `ui_create`;
  `cs-ghidra/archive/r70_open_rows.md`, `cs-ghidra/player_and_progress.md` 12.5): r70 (H) says the create-class window opens
  filled in (a default name, Combat, Strength and Intelligence, the first ten skills), a pick already in another slot
  swaps the two slots, and the window keeps its choices after OK; all three are in. Guesses (M):
  - The default name: here the GMST sCustomClassName, "Custom Class" when the load order has none. Read
    `ui_buildCreateClassMenu` 0x5b8d40 for the text or GMST it puts in MenuCreateClass_Classname.
  - The first ten skills: here skill indices 0-4 (Block, Armorer, Medium Armor, Heavy Armor, Blunt Weapon) major and
    5-9 (Long Blade, Axe, Spear, Athletics, Enchant) minor. Read 0x5b8d40 for the order it fills the ten slots in and
    which five are major.
  - The swap: here it covers any slot among the ten (major with minor and within one column) and the two favored
    attributes. Read the skill and attribute pick handlers for whether a pick within one column swaps too.
  - After OK the window keeps its choices until a new game (reset). Read whether loading a save or the Back button
    clears them.
- **Guesses to confirm or correct in Ghidra (PlayGroup and LoopGroup)** (`viewer-shell/ui/src/73_wg_scripts.js`
  `playgroup` / `loopgroup`, `groupKind`, `sameBeforeLoopStop`, `loopCut`; `cs-ghidra/archive/r70_open_rows.md` 2,
  `cs-ghidra/archive/r74_todo_guesses.md` 2.2-2.4, `cs-ghidra/animation_and_nif.md` 6.3, 7.4): r70 and r74 (H) settle the
  flags by kind, flag 2 at Loop Start, no loop counter for kinds 2 to 7, and the same group asked again before its Loop
  Stop. Guesses (M):
  - "Something else asked for" is taken as another script request on those bones (PlayGroup, LoopGroup, openmw.animation):
    Play's AI walk and wander idles already stand aside while a script's group plays (77_wg_ai.js `scripted`), so its
    AI never takes the loop back. Read whether the game's AI requests (the wander idle, the walk under 0x540a90's
    reconcile) replace a script's stored PlayGroup request, and when.
  - "Only the waiting request is dropped" (r74 2.2) is taken as every request queued on those bones, of any group, and the
    loop it would have cut goes on. Read 0x470ae0 / 0x470df0 for whether it is the slot's pending group alone (slot 0).
  - The same group asked again after its last Loop Stop (a LoopGroup whose count ran out, on to Stop): Play restarts
    nothing and keeps what waits. Read 0x470ae0 / 0x470df0 for that case, and for a kind 0 group asked again while it plays.
  - Kinds 6 and 7 (SpellCast, the melee weapon groups) with a flag over 2 (3 and 4 are the Equip / Unequip Start modes):
    Play plays the whole group once, at once. Read what a script's flag 3 or 4 does for them in 0x470ae0.
  - A group name outside the game's 150 (the compiler refuses it; Play still runs it) counts as play-once for PlayGroup
    and flag 2, and keeps LoopGroup's count.
  - Play loops the whole group, Start to Stop, not Loop Start to Loop Stop (flag 2's first pass from Loop Start): not a
    guess about the game, a limit of Play's clips.

## Security

- **The Windows builds are not signed.** The WebView2 pin does nothing until `WEBVIEW2_FIXED_SHA256` is set.
  The release checksums and `--locked` are untested until a tag.
- **innerHTML** (`DOM-API-PLAN.md`), left as literals for now: Land's texture tip card, the Load order hint and clears,
  Workflow's "Reading..." and "Searching every record..." lines and its search shell. The tests do not drive the Load
  order page after a successful MOMW (non-plain) sort.
- **The Lua worker** has no memory limit of its own: with LuaJIT's compiler on, a compiled loop runs until the
  15 s deadline or the 2 GB cap; on macOS the cap does not hold mmap.
- **Lua sandbox, shared tables** (code audit 2026-12-27): `rawset` is refused on guarded tables, but `openmw.types` and
  `openmw.util` are still one table for every script, so a plain write (`types.Actor.stats = nil`) changes them for all
  (OpenMW refuses it). Needs proxies cached so `obj.type == types.NPC` still holds (`luarun.lua` `TYPES`, `packages`).
- **Lua JSON reader** (code audit 2026-12-27): text after the value is now refused. A guess for MWSE mods: check MWSE's
  own `json.decode` (dkjson) and `json.loadfile` on a config file with trailing text, and whether a bad file raises or
  answers nil; Play raises, and `loadConfig` falls back to the defaults.

## Lua API

- **MWSE in Play, report-only events** (`95_wg_play_lua.js` `mw`, `viewcore/src/luaplay.lua` `MW_BUILD`): guesses to check
  against MWSE itself, not the exe: `damaged`'s `source` ('attack' with an attacker, else 'script'); `menuEnter` has no
  `menu` element (Play's menus are HTML); `equip` is sent for a drunk potion after it is drunk; `skillRaised`'s source
  'jail' for a prison day (MWSE's list has no such value); `crimeWitnessed`'s `type` is Play's crime name lowercased.
  Left: the player's numbers on `tes3mobilePlayer` from Play's sheet; events that block or change an action.
- **OpenMW**, what the calls still answer from the Preview's own state, not the game's: a reference's key and trap as
  the plugin places them (the Lua side has only what a script set), the journal's entry text (the INFO is not read), the
  disposition terms beyond the base (the player's race, Personality, faction), and `menu`'s saves (the Preview plays
  none, so `newGame`, `loadGame`, `saveGame` and `deleteGame` are said, not done). The ESM4 types are not counted (a
  Morrowind load order has none).
- **MWSE:** left: a base object's own inventory (the record's NPCO: only a
  placed actor's or container's, as the page keeps it, is read), attributes and skills before a script sets them
  (50 and 30, as OpenMW's stand-ins; the record's autocalc is not worked out), `uiActivated` for menus other than the
  HUD's MenuMulti (the Preview opens none of the game's menus), `tes3.iterateObjects` (it would need every record of
  the load order listed), and the rest of the events (`damage`, `spellCast`, `equip`...). Re-run
  `tools/mwse_api_surface.py` on a newer MWSE.
- **OpenMW Lua mods in Play**, what is left, by what it unlocks: `viewer-shell/PLAY_LUA.md`. **MWSE in Play**: only what the
  Preview answers, behind the Lua mods panel's switch; the same file says what more would take, for Static to decide.
- **Guesses to confirm or correct (Play's Lua: raises, windows, copies).** Each is in the code until it is read in OpenMW's
  own scripts (`resources/vfs/scripts/omw/` of Static's install) or tried in its `luap` console:
  - A raise goes to the Lua only with `scripts/omw/playerskillhandlers.lua` running, as a use does (`viewcore/src/luaplay.lua`
    `status`, `raise`). Read which built-in script registers `_onSkillLevelUp` and which holds the default handler.
  - With the Lua taking a trainer's or a book's point, its default handler says the "skill increased" line and plays
    `skillraise`, so Play's own line is left out (`95_wg_play_services.js` `train`, `95_wg_play_books.js` `point`). Read the
    default skill level up handler for the message and the sound.
  - A sentence's days go to the Lua one raise each, and Play's prison message still lists the changes it drew
    (`95_wg_play_talk.js` `serve`, `jailSkills`). Read whether OpenMW's jail screen words its message from the skills after
    the Lua's handlers ran.
  - The bribe's Mercantile reaches the Lua as `Mercantile_Bribe` (1), scaled to keep the game's value (Speechcraft's failure
    value, `95_wg_play_services.js` persuasion). Read how OpenMW's persuasion calls `skillUsed` for a bribe.
  - A mode's windows by OpenMW's ids (`95_wg_play_lua.js` `MODE_WINDOWS`, `luaplay.lua` `MODE_WINDOWS`): Rest WaitDialog,
    LevelUp LevelUpDialog, Jail JailScreen, Enchanting EnchantingDialog, QuickKeysMenu QuickKeys, Barter Trade and Inventory;
    none for character creation, Loading, LoadingWallpaper and MainMenu. Read `scripts/omw/ui.lua`'s table of windows by
    mode, or `I.UI.getWindowsForMode` for each mode in `luap`.
  - Loading is the bar alone (a door, travel), LoadingWallpaper the splash picture (a new game, a load); Jail lasts the whole
    sentence, the walk to the prison door's load included (`95_wg_play_lua.js` `own`). Read when OpenMW's window manager
    pushes each mode.
  - A worn copy is an object apart from the others of its kind, and a condition set on a stack's object is every copy's
    (`95_wg_play_lua.js` `copies`, `copySet`). Try in `luap`: equip one of two like daggers and list `findAll`; set the
    condition of a stack of two.
  - A repair tool's, lockpick's or probe's uses are its `itemData.condition` (`95_wg_play_lua.js` `copies`, `copySet`). Read
    OpenMW's `types.Item.itemData` page or try it on a used lockpick.
- **Each new OpenMW release:** its engine handlers and built-in events (`luacore::api`). When 0.52 is released:
  its `API_REVISION` (166 is RC1's) and its pages. Check with
  `WG_OPENMW_RESOURCES=<resources> cargo test -p luacore an_install -- --nocapture`.

## Creature animation (Preview)

- A filled bone (a base key for a bone the creature's `.kf` leaves out): vanilla leaves such a bone undriven
  (`cs-ghidra/archive/r19.md`), Wraithguard fills it from the base as OpenMW does. A vanilla switch, if wanted.
- Try a Dremora's, a spider's and the magic archer daedra's `.kf` (`cargo run --example kfdump` in
  `gardenfell-nif` shows a `.kf`'s root and keys).

## Merge Lands

- Speed: a Verbose run of Static's real order (619 plugins: 4.4 s between "declaring" and "wrote") says whether
  that time is the disk or the encoding. Benchmark:
  `cargo test --release -p landcore --test merge_cases -- --ignored --nocapture big_order`.
- If the plugin read is still a large share (`tests/probe_land_read.rs`): keep each plugin's `LAND`/`LTEX` on
  disk, and ask the scan cache whether a plugin has terrain (needs a cache crate both can use).
- The existing-seams repair (`--merge-repair-seams`, gap 24): no gap above 24 is shown safe. Three borders stay
  open on the audit's order, each a corner vertex the cells outside the merge disagree on ((13,-30)/(14,-30),
  (-116,12)/(-115,12), (-12,-15)/(-11,-15)); closing them means moving terrain outside the merge.
- Memory, if a bigger order needs it: 451 MB peak on `big_order`, mostly what is read; a merged cell's heights
  are still `i32`.

## The viewer

- Orbit navigation: polish it; add a page test for the renderer's mouse handling.
- The Preview on a weak GPU: the "reflection: objects" and "objects" passes each on and off, on an Intel UHD;
  the Report's split of the OpenMW Lua round trip on Static's install.

## Scripts against the game (`cs-ghidra/archive/r43_script.md` 5)

- Left of F-03 to F-05: PositionCell into another interior takes the object out of the
  scene only (the Preview shows one cell); an exterior's grid square picking the cell is not modeled; SkipAnim (one frame
  a call, as the game) holds only an actor drawn from its animation pool (the game holds any animated reference for
  that frame, `cs-ghidra/archive/r52_anim.md` 6).
- Attributes and skills of the player outside a save, and creatures' 27 skills: the Preview has no values for them
  (stand-ins and 0, logged). Auto-calculated NPCs have theirs.
- Condition arithmetic (Script Edit's warning, `editcore` `mwscript/check.rs` `condition_arithmetic` and `reconvert`;
  r110_condition_reconversion §1). Guesses to read in Ghidra: (1) a local that the second conversion writes out right
  after an operator (`( a * 2 + 1 ) * b`) is taken as lost like one after a value; read what 0x478c95 glues it to and
  how the condition reader (0x4ffcc0) reads an operator with a name stuck to it. (2) A global is taken as a float on the
  evaluator's stack, so a reorder of a whole-number division with a global (`g * 3 / 2`) is not warned of; read the
  'F', 'L', 'S' read cases of 0x4790e0 for the tag they push. (3) A unary minus in a condition side is taken as compiled
  to `-1 *` (r12 row 3, which reads the game's own compiler; it fits the table's `-a` and `-f` rows), and a minus glued
  to the word after it in front of a value (`-a`) as a sign, not as part of the word; read the CS's word reader and converter on
  `if ( -a > 1 )` (r15 §4 said '-' is a word character there; r108_compiler_leftovers §2 corrects that: a '-' ends a word,
  and one glued to the value after it, with a value before it, is that value's sign).
- A minus glued to a value (Script Edit's warning, `editcore` `mwscript/check.rs` `glued_sign`, in `quirks`;
  r108_compiler_leftovers §2, which read `a-1`, `a -1`, `(a)-1` and `1-a`). Guesses to read in Ghidra (CS 0x486b60 and its
  tokenizer 0x401221; the game's error 5): (1) the same two values and no operator are taken where both are names
  (`a-b`, `a -b`) or a name follows a spaced number (`1 -a`); (2) a number's exponent (`1e-3`) is not warned of: read how
  the tokenizer splits it; (3) a minus glued to a `(` after a value (`a-(b)`, `a -(b)`) is not warned of: read whether the
  converter takes it for a sign.
- A bare name that is only another script's local (Script Edit's warning, `editcore` `mwscript/check.rs` `advice`;
  r108_compiler_leftovers §1, which read a condition and a `set`'s target). Guess to read in Ghidra: such a name in a
  `set`'s value (`set a to state + 1`, compiled `V 01 00`) is taken to stop the script for good, as in a condition; read
  the `set` case's evaluation of its value (0x50554c, the evaluator 0x4790e0 on a 'V' operand) for error 5.
- Condition arithmetic in the Runner (`73_wg_scripts.js` `condRead`, `reconvert`; r110_condition_reconversion §1; the same
  model as Script Edit's, so its three guesses above hold here too). Guesses to read in Ghidra: (1) Random's own reading
  (`gameRead`: a maximum under 256 ending the side, a letter low byte rolling wide) is taken to happen first, as 0x478e90
  copies the stored side into the second conversion (0x478620 called at 0x4fffcc), and the second conversion then works on
  what is left; read the order in 0x4ffcc0 / 0x478620. (2) A Random (its maximum included) is taken as a function to the
  sign rule, leaving the remembered character alone; read 0x4787f3-0x478892 on Random's argument byte. (3) A side with
  `ref.var`, and a line Script Edit does not judge (a second `->`, `<>`, a minus glued to a word: `rcJudged`), are run as
  written; read what 0x478c95 writes out for a remote variable, and the converter on those lines.

## Animation against the game (`cs-ghidra/archive/r44_anim.md`, ranked at its end)

- From `cs-ghidra/archive/r52_anim.md`: `WgAI.arrived` (the game's arrival test) ends a walk to a fixed point in
  73_wg_scripts.js `go` (travel, wander, flee, the post, an escort's goal; not a follower or a fighter). The draw
  (Equip Start to Stop) still plays at 1: which rate the game has then is not read. A creature's arrival (distance less half its bound height) is not modeled.
- Idles: IdleSneak is never chosen because nothing sets an actor's sneak (ForceSneak is not run). IdleStorm: r74 has it
  in wind over fStromWindSpeed on one facing against it, played now ("Storm idle" above for what is guessed).
- Head tracking: the Code Patch's fix 30 constants are the ranged aim pitch over the spine (crossbow, bow, thrown),
  which the Preview does not pose: r52_anim 5 has the split. The order of the head's two turns is M (the Preview's
  kept).
- Text keys: `anim.rs` `released_at` and `bad_notes` are not used yet by playback or Verify; a creature attack's
  release keys were not read. The blink and talk windows are the head mesh's text keys now (`WgBlink`, stack 76). Guess:
  the clock while speaking is (Talk Stop - Talk Start) x the level, as cs-ghidra/animation_and_nif.md 11 reads it, not
  Talk Start plus that: check in 0x470780 whether Talk Start is added (it matters only for a head whose Talk Start is
  not 0). The mouth after the voice stays where its last level left it until the next blink, as read.

## Cells against the game (`cs-ghidra/archive/r44_cells.md`, ranked at its end)

- Streaming: the game also keeps 25 exterior and 5 interior cells cached and evicts the oldest only when full; Play copies
  that (`95_wg_play_spawn.js` `WgCellCache`), the Preview's own cache outside Play does not. The retail INI raises them to 32 and 10 (`cs-ghidra/archive/r58_open.md` 31).

## Magic and the player against the game (`cs-ghidra/archive/r45_magic.md` section 6, `cs-ghidra/archive/r52_magic.md`)

- Effects not modeled, by value: Cure Corprus (no Corprus effect; its worsening every 24 hours is r52_magic's). The
  model fade of Invisibility and Chameleon is not drawn (`WgMagic.alpha` has the numbers). Invisibility ending on
  alchemy's Create button and on a recharge (`cs-ghidra/archive/r52_followups.md` 4: Play has neither window), and Levitate
  refused while levitation is disabled (the Preview has no DisableLevitation switch). A script's `Cast`/`ExplodeSpell` still
  works out only Burden, Feather and Fortify/Drain Strength (`spell_effects` sends no others).
- Formulas read and not in the Preview (`cs-ghidra/archive/r52_magic.md`; Light and Night Eye: `cs-ghidra/archive/r46_todo.md` 6): Vampirism
  (the vampire flag and the head swapped to the race and sex's `B_V_..._head_01`: the Preview and Play keep no vampire
  state, and Play's body would need the head swap). Corprus's worsening and its cure wait on the disease's Damage
  effects (the next line). (Soultrap's gem is Play's, `95_wg_play_craft.js` `trap`.)
- Diseases on the player (`95_wg_play_fight.js` `illApply`): their Fortify and Drain Attribute and Skill are on its
  numbers, and Damage Attribute and Skill (22, 26) wear them down while the disease lasts (`wearing`). To watch in Play.
- Sun Damage (`93_wg_magic.js` `sunScale`, `92_wg_combat.js`): an NPC's or creature's own Sun Damage ability (a vampire
  NPC's) is not sent with its record (`actor_shields`' way), so only a cast, a potion and the player's own run.
- The player: a jump's fatigue is taken in Play only (outside it the Fatigue slider has no maximum); the Acrobatics uses
  are not counted. A knockdown from a fall is only reported. NPCs neither jump nor take fall damage.

## Decomp coverage next (`cs-ghidra/archive/r42_game.md`, `cs-ghidra/archive/r45_classes.md`)

- Classes: what `cs-ghidra/archive/r46_classes.md` section 4 lists as not done (some vtable slots at low confidence, the package
  vtables' slots 1-3, the NPC and Creature instance interfaces, Reference's slot 5-10 overrides).
- MWSE's names (`cs-ghidra/archive/r47_ida_names.md`): create functions at the 33 MWSE addresses Ghidra has none for.
- Check: cs-ghidra/archive/r39_spells.md's "NPC_ record +0xdc list = spells" against cs-ghidra/archive/r46_classes.md (vtable slot 55, +0xdc, is the AI
  package list; the spell list is slot 54): r39 likely meant a field offset. The 34 low-confidence vtable slots left uncreated.
- Still thin: the script engine's helpers, sky and weather particles, the NetImmerse renderer (0x6c-0x6f), the UI
  (0x58-0x63).

## Sky and weather in the Preview (`cs-ghidra/archive/r43_sky.md`, ranked at its end)

- Moons (`cs-ghidra/archive/r52_sky.md` 1-2): the arc's frame (the game
  turns progress x 180 about X, then Axis Offset about Z; the moon node's start is not read, so the Preview keeps its
  arc from the east), which angle key is which field (M), and the moon-phase script functions.
- Rain and storms (r52_sky 3-6): the rain's tilt is taken as downwind (the note's sign depends on the matrix convention). Blight's disease roll
  lands on the player: Play has it (`95_wg_play_fight.js` `blightStep`); the Preview outside Play has no player to give it to.
- The glare occlusion's ray does not test the land.
- An ini without a pre/post window line or a [Water] underwater line gets the retail ini's value from Gardenfell's reader
  (`gardenfell-install` weather.rs `ini_json_with`, `water_json`), not the exe's code default (`sky_weather_and_render.md`
  2.1). Only an ini with lines taken out shows it.
- Snow (r52_sky 8, r73_reading_list 6.3; `25_sky.js` `SNOW_DEFAULTS`, `snowNow`, `44_wg_precip.js` `_snowStep`, `_drawSnow`):
  the flake pool follows the game's spawn chance, start over the player, wrap and life, and unlit clones of the flake's shape;
  these details are the Preview's guesses until read in Ghidra:
  - How many come in a frame (`_snowSpawnCount`): with a chance of (wanted - falling) / wanted, max(1, floor((wanted - falling)
    x dt / Entrance Speed)), at most the room; the count taken as rounded down and the roll as passing strictly below the
    chance. Read the cast and the compare in 0x4502a0.
  - A flake's life (`_snowLife`, `_snowStep`): an even spread over 7.5 to 30 s, and "topped up" taken as a new life from that
    range when the time runs out with no change under way. Read the life's roll in 0x452300 and the top-up in 0x4525d0.
  - "A change is under way" (`25_sky.js` `snowNow` `ending`): taken as snow the current weather with a transition to
    another one in progress (`Sky.next`, `Sky.blend` > 0). Read the two tests in 0x4525d0 (which manager fields).
  - The wrap's centre: taken as the player's position, as the start is (r52_sky 8 says round the player); the Preview's
    eye stands in where there is no player (`_snowAt`). Read the centre 0x4525d0 compares against.
  - The pool is let go when the snow's weight falls to its threshold (`snowNow` null); whether the game keeps the flakes
    hidden and stepping until the change ends is not read. Read 0x4502a0 below the threshold.
  - The wind's tilt on the flakes (`_snowTilt`): about X by atan(wind speed x 0.02), positive, taken as the usual right-hand
    turn (the top upwind of the +Y wind); the sign under Gamebryo's matrix convention is not read. Read where 0x4502a0 sets
    the snow node's rotation.
  - The flake's shape (`_snowFlakeGeo`): `BM_Snow_01.nif`'s first shape, drawn in its own frame; a shape under a
    NiBillboardNode is put back at the node's origin and scale but not turned to the eye. An older note here called the
    mesh's root a billboard: if the clones keep such a node the game's renderer would turn them. Read which object
    0x43c030 clones.
  - The flake's alpha: the snow node's (w - T) / (1 - T) alone; the shape's own NiMaterialProperty alpha taken as not
    multiplying in. Read where 0x43c030 / 0x4502a0 write the material.
  - Snow Ripples (`44_wg_precip.js` `_snowStep`, `43_wg_rain.js` `rainHit`): a flake under the water (each frame it is
    under, r69) within Snow Ripple Radius rings it in MGE's ripple field (so only with the dynamic ripples on), Snow Ripple Scale
    sizing the stamp and Per Flake deepening it (by its square root, a guess); Snow Ripple Speed is not used. The game
    draws its own ring sprites for these: read where 0x4502a0's ripple fields are used (the flake's water test in
    0x4525d0) for the ring's texture, size, life and how Per Flake and Speed act, and draw those instead.

## Scripts in the scene (`73_wg_scripts.js`)

- OpenMW Lua: run the Scripts again and see which of fresh-loot, MRF, PerfectPlacement, steelfist, SBMR,
  BetterArmorTraining, UIToolkit tooltips and go-home still fail, and where (the camera, input and console built-ins
  may change some of their errors). The mods are not in the repo: add their folders to
  `viewcore/tests/lua_corpus/expected.json` and run `tools/lua_corpus.ps1` (with `-Bless` to record today's errors).
- OpenMW Lua left out: the game's own camera view (a script's camera mode, position and angles are kept for the
  scripts, not applied to the Preview's view), real mouse and game-controller input, the game's HUD widgets, and saved
  key bindings (input_v3.xml; OpenMW's defaults are used); `openmw.animation`'s `priority` and `autoDisable`, a
  startKey/stopKey stretch on an actor not drawn from its animation pool, and crossfades on objects that are not live;
  `addVfx`'s bone, its particle texture override, and a one-shot effect's real length (taken down after 2 s).
- AI (`77_wg_ai.js`): an actor that is not live waits for the scene to be redrawn. Left of the exe's rules
  (`cs-ghidra/archive/r8.md`, `cs-ghidra/archive/r9.md`, `cs-ghidra/archive/r16.md` 1a): the disposition is the record's byte only (the actor's running modifier
  and the player's race, Personality, faction, bounty, disease and drawn-weapon terms need a player the Preview lacks,
  and SetDisposition/ModDisposition are not run); crimes only as the player's Attack and Killing (`cs-ghidra/archive/r48_crimes.md`); no werewolf actors (the guard rule reads
  PCKnownWerewolf only); actors keep room by a fixed radius, not collision. Pace: nothing sets an actor's sneak
  (ForceSneak is not run), and a flyer moves at its fly pace along the path grid, not in the air. Hello voice: the
  INFO's six condition slots and the player's factions are not evaluated (no dialogue state), and it needs the Editor
  open on an OpenMW setup.
- MWScript: GetEffect does not see worn constant-effect enchantments, potions or instant effects (`WgMagic.has`
  adds the running magic effects).
- Guild commands with no faction (r73 change 12 coded: `73_wg_scripts.js` `factionOf`, the executing reference's faction when it
  is an NPC, else nothing). Guess to read: `player->PCRaiseRank` (and the other guild commands with no faction named) is taken
  as doing nothing because the player's record has no faction; a mod could give the `player` NPC_ record one. Read in the
  cases 0x5089f3 / 0x50b30b which faction field of the executing reference is read (the base record's ANAM, or none for the
  player), and whether a player reference is let through there at all.
- Random as the unpatched game reads it (`73_wg_scripts.js` `gameRead`; switch: Code Patch fix 141). Guesses to read in
  Ghidra: (1) a letter maximum in an `if`, `elseif` or `while` (65-84, 67 included, up to 8191 with a high byte under 0x20) is
  taken as rolling 0 to 1023 + the low byte with the rest of the condition read as written, and 67 only at 67 itself; read
  what 0x478620 and 0x4ffcc0 take past such a maximum (r69 §1 and r110 "Not settled": unpredictable, M). The same in a `set`: Play
  reads the rest of a `set` after a letter maximum as written (`gameRead`, editcore `check.rs` warns of the roll only), but
  r74 §5 says the reader skips more of the expression there too (M); read what 0x478e90's copy leaves after the maximum. (2) A condition
  side whose Random under 256 is not its first value (`if ( a + Random 10 > 3 )`, `if ( 3 < 5 + Random 10 )`) is taken as
  leaving two values, an error that stops the script, as `set` does (r69 §1, H) and as r110 §1's two-value shapes do; read
  0x4ffcc0 with the converter's second pass (0x4fffcc) on such a side. (3) A multiple of 256 is taken as a maximum of 0, a
  divide fault that stops the script, in `set` and conditions alike (r69 §1, M: the high byte is what the buffer held);
  read 0x478e90's copy of a zero low byte and the buffer at 0x4ffcc0. (4) A unary minus over a Random (`-Random 10`) is
  taken as `-1 *` before it (r12 row 3), so it leaves two values; read the converter 0x478620 on a leading minus. (5) A
  maximum of 256 or more with no letter low byte is read as written in a condition, though code_patch.md 3.1 says the
  unpatched reader gives Random a one-byte argument; read 0x4ffcc0 on `if ( Random 300 > 200 )`.

## MWScript compiler

- **Wait for G7:** his compiler goes into the tes3 crate; then drop our MWEdit port (`editcore::mwscript`) after
  running both on `MwEditScriptTest.esp`.

## MCP server (`viewer-shell/mcp`, `PLAN.md`)

Open questions and Static's decisions, not gaps:

- **Reachable from the GUI:** handing the server the program's own transport for the downloads in place of
  `updates::Net`; and `--mcp-headless` (the window hidden, for the cloud tests of the next steps).
- **Demo driving (PLAN step 8):** a
  native window screenshot in place of the page-side drawing (three platform calls), and which free buttons the
  word list refuses by mistake (mark them, or give them an allow mark).

## Release and CI

- The MOMW Tools Pack (`C:\tools\build\momw-tools-pack`): move it to the current release (its four archives' and
  the AppImage's sha256s), then open the merge request.
- AppImage catalog PR (`appimage.github.io#11424`): the PR's data file, if it names the asset.
- Each Tauri release: drop `gtk-0.18-patches` when `webkit2gtk` leaves `Cargo.lock`; recheck the string_cache 0.9
  and jsonptr 0.7 pins (last: Tauri 2.12.7).
- Pins that move with others: generic-array 0.14.7 (wry), lua-src 551.0 (mlua), toml 0.8 (htl), chrono's OSV
  ignore (`serde_with`).

## Forks and Gardenfell

- Offer merge_to_master's LUAL work upstream once tes3#7 is merged; ask greatness7 for the `ignore/` pairs behind
  the `MW`, `MW_TB`, `MW_BM`, `MW_TB_BM` dialogue tests. When both are upstream, delete the `[patch]` sections.
- Greatness7: the NIF field-swap fix goes into his next tes3 update (drop it from our fork then); LUAL/LUAD waits
  for his next breaking release.
- Offer Greatness7 our tes3 fork's four fixes (write-ups in `subset sort\tes3-patches`): `bytes_io-length-bounds`,
  `esp-lenient-unknown-subrecords`, `nif-uv-sets-by-count`, `reserve-count-bounds`.
- Send Robin `subset sort\Gardenfell-offering-2026-10-19.zip` (0001-0014), and 0024 with the next offering (0025 and 0026
  are written up in `NOTES-FOR-ROBIN.md`; 0026 and 0027 are marked not offered in `VENDOR.md`). His
  `fixture/` stays out of the repo.
- `gardenfell-nif --test wraithguard_kf_clock` (not in CI): `with_no_kf_the_controllers_stand_at_time_zero` fails
  ("robe at 0.06666667"), from 0021/0022; and the ripples test 0020 once carried
  (`oaab_ripples_draw_the_circle_and_not_the_distortion_normal_map`) is not in the crate: restore it or let it go.
- `gardenfell-g7`'s differential tests: ARMO, CLOT, BOOK, ALCH, APPA, INGR, CONT, LOCK, PROB, REPA have no fixture.
- The text delta after Robin's string audit, and the rebase onto his release after that.

## Meshes and distant view

- "Optimize draw order": compare with G7's Blender exporter on the same mesh.
- The 40 corpus meshes at NIF 4.0.0.0 (patch 0028): the game reads 4.0.0.0 to 4.0.0.2 alike (`cs-ghidra/archive/r19.md`);
  run Check meshes on the corpus to see all 40 read, and see what OpenMW does with 4.0.0.0.
- Check meshes' guess repair (`dbs_meatstick.nif`'s two "Emitter" roots): see the mesh in OpenMW before and after;
  the first root's guess is the one that decides what the game shows.
- From MGE XE: VRAM streaming with eviction, a frame-budgeted upload pump, terrain horizon culling, static
  texture atlases, building classification.

## After 5.0

- Translations, once everything is in: the page's string tables from `locale/`'s `.po` files, and its strings
  in the same `.pot`.
- Android and iOS: first an audit of the desktop assumptions (spawned processes, file paths and `openmw.cfg`
  locations, window management, hover-only controls, gamepad and keyboard), then CI builds and a device test.
- An installer.
- Lint on the scan cache.
- First person: encumbrance from what the body wears rather than a slider.
- glam (`viewer-shell/GLAM-PLAN.md`): a benchmark and a test on a
  real skinned fixture (Robin's `fixture/`).

**Dialogue, left on 2026-12-23:** the "all topics" switch belongs in Play's options, not the dialogue window; the pressed colors of links and choices; `AF_SaveTarhielCheck` (AFFresh.esm) wrote its journal entry because `GetPos` of an object in no loaded cell answers 0 (likely; fixed only for objects a script has found once: `73_wg_scripts.js` `target`), and `Disable` on such an object, as the `Startup` script does by the dozen, is lost instead of kept for when its cell loads; clickable words in the journal; the book and scroll sounds; the barter gold's stamp and the window closing after an accepted offer (`cs-ghidra/archive/r52_services.md` 2).
