# To do

Open work only. Done items go to `CHANGELOG.md`; what a finished item taught us goes beside its code, or in
`viewer-shell/gardenfell/VENDOR.md` for the vendored crates. Decisions open work depends on: `DECISIONS.md`.
Design notes that still guide open work: `viewer-shell/GLAM-PLAN.md`, `viewer-shell/TES3CMD-REWRITE.md`,
`viewer-shell/GARDENFELL.md`, `viewer-shell/DOM-API-PLAN.md`. What is waiting to be tried on Static's setup is
not kept here, unless it is the only way an item gets closed.

## Play mode

Where each part stands and what is open: `viewer-shell/PLAY_PLAN.md`, Static's answers in its section 2. `cs-ghidra/r50_*`, `r52_*`
and `cs-ghidra/archive/r58_menus.md` hold what the game does.

**A traveling actor that stood still for a frame** (CI run #731 on 44f6a40, `tests/editor/ai_routes.test.js` glide check;
`77_wg_ai.js` travel, `73_wg_scripts.js` `place`): once, in CI only, the guard did not move on the frame after its walk
started, so nothing was written and nothing marked for a redraw. The test now measures the first frame it steps in. Guess:
a real hold (warming or route state) that shows in Play as a one-frame stall. To do: find what holds it, or rule it out.

**The census agent's class menu** (Static 2026-12-27, `73_wg_scripts.js` `bindMissed`, `95_wg_play_menus.js` `unscripted`)
- Not confirmed on Static's load order: walking up to Socucius did nothing and Activate gave plain dialogue, so CharGenClassNPC
  was not taking the activation. With its instance bound the chain works (`play_activate_scripted`, a stand-in script); patch 79
  starts a missed reference and says in the Log why an activation was not taken. Run the census office again and read the
  Log's "bound late" or "is not running" line; run the test against the real CharGenClassNPC text.

**Mouse held in the window while Play looks** (5.0.12, `commands.rs` `cursor_park` `grab`, `06_gl.js` `_confine`)
- Guess, not tried on Static's Windows build: Tauri's `set_cursor_grab` keeps the pointer in the client area after the
  window is moved or resized mid-look, and lets it go when another window takes the focus. If the pointer still gets out,
  or stays held after Alt+Tab, say how. On Linux (Steam Deck) and macOS the re-centring alone holds it; a fast flick can
  still leave there.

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
  are, 6 and 7 as Back and Start, 8 and 9 the sticks' clicks). Compare with a real pad in the game. Game buttons 10-13
  land on the D-pad (12-15), which is also the hat now.
- Still to do (`cs-ghidra/archive/r115_todo_guesses_2.md` 4, H, or keep as a chosen difference): the INI's `Use Joystick`
  is 0 without a line (0x4061d0), and then no pad is looked for; any pad drives Play (`95_wg_play.js` `joyHeld`).
- The joystick hat (`95_wg_play.js` `HAT`, `hatHolds`) is as the game's (`cs-ghidra/archive/r115_todo_guesses_2.md` 4,
  `r122_smaller_groups.md` 1, H). The browser side is ours: the standard pad's D-pad (12-15) stands for the hat; a raw pad's
  hat (often an axis) is not read.
- `Joystick X Turns` (`95_wg_play.js` `pad`), still to do (`cs-ghidra/archive/r122_smaller_groups.md` 1, H, low): the turn's
  rate is the game's, but X is set to 0 before the pace and Run are worked out (Play's `far` still takes it), and the Slide
  keys turn then, the keyboard's too (frame time x the world's +0xe8 x 50000 counts). `Joystick Look Up/Down` (6) is Rz and
  `Look Left/Right` (3) is Z (axes from 1: X Y Z Rx Ry Rz); they are read (`iniJoystick`), not used yet.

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
- **Options sliders, guesses to confirm or correct in Ghidra** (r73 5.1; `95_wg_play.js` aim tooltip, `73_wg_scripts.js`
  `aiTurns`; `cs-ghidra/archive/r114_todo_guesses.md` 3, 4): r114 (H) settled Menu Transparency (alpha = slider / 100, the
  tooltip too), Help Delay's scale (slider x 0.02 s) and which half of the actors go by turns. Left:
  - Whether the world's aim tooltip waits out Help Delay as the menus' do (r50 3 says so, M), and what resets the wait
    (Play: the pointer's coming onto an element; 0x595f30 is only the slider's).
  - Whether the AI distance is in 3D or on the ground (its writer was not read).

**Items**
- **Toggle POV, left** (`viewer-shell/ui/src/95_wg_play.js` `viewHeld`): picking a lock and probing hold the view and take the
  whole pitch in the game; Play shows no PickProbe clip, so neither is in.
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
  `WgCopies.remove`: (1) still to do (`cs-ghidra/archive/r115_todo_guesses_2.md` 5, `r122_smaller_groups.md` 8, H): the
  game takes off the first worn entry of that object, whichever copy, then removes the stack's copy 0, so of two rings worn
  the one put on first; Play keeps one worn copy per id. (2) Play puts the
  active copy (worn or in use) first of those with data, then `_spare` in the order they came; read where 0x499370 and
  the equip side (0x4958b0) put a worn copy's data in the stack's list (index 0, or where it was).
- A light's time left and a filled soul gem's soul (barter values lights and gems as new); a save's own conditions; a
  copy a Lua mod splits off or puts in the world comes as new. Lua's remove (a count only, `74_wg_lua.js` `inv`) still
  takes as-new copies first: read whether MWSE's tes3.removeItem goes through the game's remove-one (0x4965d0).
- Scripts of carried items do not run (only a repaired one's, for `OnPCRepair`).

**Fight, magic and crime**
- A caster's mode checked each step (`92_wg_combat.js` `modeDropped`; `cs-ghidra/archive/r131_combat_functions.md` 4,
  coded). Guesses: the target's swim height is 0.9 x 128, as `WgAI.swimming` has it, not its own height x its scale;
  and a cast or swing under way finishes before the mode is asked. Read 0x539410's callers for the height and whether a cast
  in progress is cut.
- Confiscation chest (`95_wg_play_fight.js` `goodsChestKey`, viewcore `usage.rs` `prison_chest`;
  `cs-ghidra/archive/r115_todo_guesses_2.md` 2, `r117_open_rows.md` 4, H): a marker with no destination ends the search
  with no chest, and a disabled chest counts, as here. Still to do: the marker and chest are found before the player is moved
  (Play looks after the move, `95_wg_play_talk.js` `serve`); a chest a script has deleted in play does not count (Play reads
  only the plugins' deleted mark).
- Alchemy: an apparatus is picked by clicking its slot through those carried; the game empties the slot and shows a list.
- The pickpocket window is not a Lua `Container` mode (the Lua's `I.UI` sees no window open).
- Timed Fortify and Drain (`92_wg_combat.js` `onceOn`, 2026-12-26) change the current value only, as the game's spells
  do; left: the vitals an attribute raised by worn things would raise. r73 (H, `cs-ghidra/archive/r73_reading_list.md`) answered the
  floors: a Drain has none (attribute, skill, health, magicka, fatigue), a negative value is read as 0 except fatigue;
  in since 2026-12-29 (corrects stack 84's Drain Fatigue). Damage Fatigue still stops at 0 (`fatigueFloor`, fix 18).
- **Drain below 0, left** (`viewer-shell/ui/src/95_wg_play_menus.js` `attr`; `cs-ghidra/archive/r95_would_attack_music_ripples_drain.md` 4):
  r95 (H) settled the script getters (0 for a negative value), and the floors (Damage stops at 0 and Drain does not, through one
  handler; Damage on a value below 0 leaves it there; a gain is not lifted to 0). To change (H): the attribute rows and the health,
  magicka and fatigue bars show 0 for a negative value, fatigue alone the negative; Play shows a negative magicka. M: the skill
  rows show 0 too.
  - Readers: the sneak test (`77_wg_ai.js` `sneakNoticed`) and `95_wg_play_menus.js` `skill` read a negative as 0 since
    2026-12-29; `95_wg_play_lua.js` `mods` / `statSet` keep the raw value on purpose (the Lua's stat API is a modding
    API showing the current value, not a game read).
- An OpenMW save's spells, and a Morrowind save's own made spells and enchantments.

**Dialogue, factions and services**
- **Companion Share, left** (`viewer-shell/ui/src/95_wg_play_menus.js` `share`; `cs-ghidra/archive/r73_reading_list.md` 2.3): worn gear
  taken in the share is taken off and the companion dresses again (r73, H, 0x5b67e0).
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
- Rank Requirement compares the sheet's attributes and skills (`95_wg_play_talk.js` `stateFor`, `baseAttributes`,
  `baseSkills`) as the base values. The game's base leaves a spell's, potion's or worn item's Fortify out and has an
  ability's in (`cs-ghidra/archive/r73_reading_list.md` 1.4, H): check that Play's sheet hands over that base.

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

**Suggested fixes from the parity checks** (2027-01-01; Play read against the `cs-ghidra` notes, not run in game or
checked against the exe; rows are in `viewer-shell/cs-ghidra/PARITY_LEDGER.tsv`). The first five come first.
- Target scan (0x558bc0, `77_wg_ai.js` `look`): run the attack, sight and notice tests on each candidate before comparing
  scores, so one that fails does not hide the others.
- `PositionCell` (0x50edd0, `73_wg_scripts.js` `fn`): find exteriors by cell or region name, not only interiors.
- Ally merge (0x521b70, `ai`): clear the two from each other's enemy lists and share enemy lists.
- Quick keys (0x6085c0, `95_wg_play_quick.js`): use repair tools and apparatus.
- Mark on the map (0x5eb8c0, `95_wg_play_map.js` `markAt`): the Mark effect's color; a 4 x 4 fallback square.
- Rest enemy check (0x564fa0, `95_wg_play_rest.js` `enemy`): add the friend-is-fighting rule; let the guard cases run at
  Fight 0.
- Reach test (0x528630, `canReach`): the deep-water and ran-into-static refusals and the slope test.
- Rain (0x44ab50, `44_wg_precip.js` `_rainStep`): the per-frame chance, at least one drop when it succeeds.
- Arrest cleanup (0x531c30, `arrestEnd`): clear the alert for the actor's whole group.
- Skill increase (0x56bbe0, `skillUse`): the game's message settings (`sLevelUpMsg`) in place of Play's own English.
- Invisibility (0x460d30): fade the model (0.25 player, 0.05 others).
- Books and scrolls (0x5ac2a0, 0x6138a0): decide whether the 96% height cap and 0.5 floor stay.
- Open Lock (0x45f9a0, 0x45fb40, `93_wg_magic.js`): the sound and the success message.
- Chameleon (0x460be0): fade the model, with Invisibility's fade above.
- Night torches (0x524e40, `18_cellpreview.js`): roll again about once a second, not once per NPC.
- Werewolf (0x56a5d0, `95_wg_play_fight.js`): no experience while in werewolf form.
- Cure Corprus (0x461dc0, `93_wg_magic.js` `BY_EFFECT`): end every effect 132. Not ported yet.
- Recharging (0x410790, `92_wg_combat.js` `recharge`): an NPC's cast-when-used item should not recharge (Code Patch fix
  134 changes this for self casts).
- Stunted Magicka (0x464f20, `95_wg_play_rest.js` `stunted`): decide whether to copy the game's one shared flag, where a
  timed effect ending also clears the Atronach's.
- Vampirism (0x464280) and Corprus (0x464490) effects: not ported yet.
- Faction reactions (0x4ad720): `SetFactionReaction`, `GetFactionReaction` and `ModFactionReaction` are not ported
  (`73_wg_scripts.js`).
- Leveled list commands (0x4cfc40, 0x4cfcc0, 0x4d0e60, 0x4d0ee0): `AddToLevCreature`, `RemoveFromLevCreature`,
  `AddToLevItem` and `RemoveFromLevItem` are not ported.
- Barter (0x5a66c0, `95_wg_play_services.js` `makeOffer`): close the window after an accepted offer.
- Skill message (0x629fc0, `skillUse`): use the game's setting, with the skill increase fix (0x56bbe0) above.
- Bug (0x50f6c0, 0x50f6d0, `73_wg_scripts.js`): `GetStandingPC`, `GetStandingActor`, `GetCollidingPC`, `GetCollidingActor` and
  `GetPCRunning` fall through to `GetPCSleep`, so all return 1 while the player sleeps and 0 otherwise.
- `GetButtonPressed` (0x5f2170, `73_wg_scripts.js`): keep one shared press that the first script to read takes, not one per script.
- Greeting (0x530df0, `73_wg_scripts.js` and `77_wg_ai.js` `greet`): let a travelling NPC greet, and stop creatures greeting.
- Voice lines (0x528f80, `95_wg_play_talk.js` `canVoice`): refuse while the head is under water (`fSwimHeightScale`).
- `GetPCSneaking` (0x50f5a0) always returns 0, as do `GetPCJumping`, `GetPCTraveling` and `GetPCInJail` (`73_wg_scripts.js`).
- Telekinesis (0x56b810, 0x56b820): add its activate reach.
- `GetPCVisionBonus` and `ModPCVisionBonus` (0x56b8a0): not ported.
- Swimming fatigue (0x527870): not ported.

## The Editor beside the Construction Set

Found in `TES Construction Set.exe` and `Morrowind.exe` in Ghidra: notes with every address in
`viewer-shell/cs-ghidra/`; how to ask it: `viewer-shell/cs-ghidra/METHOD.md`. Facts only, no code taken.

- **Ghidra notes still to act on:** notes r1-r38 are acted on, but for: torch and shield shown only
  with the off hand free (`cs-ghidra/archive/r29.md`, once the Preview's NPCs draw weapons). r52's high-confidence findings are applied but
  for what the sections below still list. ZNAM's default (`cs-ghidra/PLAN.md` row 13) is settled as it is: nothing
  in a CS dialog reaches 0x547bb0 (`cs-ghidra/archive/r68_cs_editor.md`), and Morrowind.exe's 0x4de380 reads a
  plugin's ZNAM as well as a save's (`cs-ghidra/archive/r65_leveled_spawns.md` 7).
- **To compare on Windows (Play's controls).**
  - A page pixel taken as one mouse count a device pixel (`95_wg_play.js` `lookRates`): not a Ghidra question; compare the
    turn with the game's on Windows.
- **Guesses to confirm or correct in Ghidra (Play's menus).** Each is in the code until its read:
  - Options lacks the game's Help Delay, Menu Transparency and AI Distance sliders (registry `Help Delay`, `Menu Alpha`,
    `AIDistance`; `95_wg_play_options.js` `show`): Play has nothing they would set yet. Controls and Video neither.
  - Play's .ess export (`toolscore/src/save_ess_write.rs`, `95_wg_play_save.js` `essSnapshot`): the layouts are read
    (cs-ghidra/records_and_files.md 11); not yet loaded in Morrowind. Left: `ACSC` (112 bytes) field by field for the dead.
    The spells in force (`save_ess_write.rs` `splm`, `95_wg_play_save.js` `essActive`;
    `cs-ghidra/archive/r116_unread_leftovers.md` 1). r116 (H) settled the kind (1 for any SPEL, so a disease, blight and
    curse too) and the order (by serial number, lowest first, as written):
    - Still to do (r116 1, H): VNAM is the number of the head the actor had before Vampirism (Play: 0); Play keeps no such
      number yet.
    - Guess (M): a spell Play writes (cast on itself, drunk, worn, or the player's own ability, disease or curse) is not
      "aimed at a reference", so none has TNAM; and the day added is the Day global as it stands (from 1). Read 0x4544e0
      for when TNAM is written and whether the day counts from 0.
    - Field types still to read: +40 Corprus hours, +48 the state, +116 the charge, and NPDT +36 resisted, +44 time, +48 the
      sum so far, +40 the magnitude, as `splm` writes them; and what id the game writes for the player as caster (+52) and as
      the target (NPDT +0).
    - Load an export with a Fortify in force in Morrowind (every working effect is state 5 now, r97 1) and check its
      number does not climb.
    - The effect's index: its place in the source's effect list, the first not taken (Self first) for a running one.
    - A running enchantment's item: the first carried thing with that enchantment (Play does not keep which cast it).
    - Left out: another's spell on the player (its caster is a clone the export does not write), INAM (Disintegrate,
      Bound) and CNAM (summons) effects, an eaten ingredient (r116 1: the game makes a one-effect ALCH and casts it, kind 3).
    Each copy's own data (`save_ess_write.rs` `copy_data`, `95_wg_play_save.js` `essCopies`): r97 3 and r116 2 (H) settled
    XIDX, XHLT for every copy with data (0 for a thing with no condition), XCHG and XSOL (the creature's id with its NUL,
    only for the game's own soul gems). Left: what `WIDX` +4 counts at the load.
  - Play's console (`95_wg_play_options.js`): FixMe picks a free side by whether the body can stand there. To change
    (`cs-ghidra/archive/r99_new_npc_dialog.md` 2, H, low): a side is blocked by any hit of a level ray at the eye's height,
    128 plus the player's widest side long (0x45d7a0, `freeSpot`).
    - tcl (`95_wg_play_options.js` `collision`, `ground`; `73_wg_scripts.js` `groundAll`), still to do
      (`cs-ghidra/archive/r122_smaller_groups.md` 2, `r116_unread_leftovers.md` 6, H): on again, the player and every active
      actor not disabled get a clamp state, and for about three updates each runs its collision step clamped until it
      touches ground; a flier is not put down (only the player is), a swimmer is held between the floor + 2 and its swimming
      height, and outdoors one under the land goes to the land + 2. Play puts every NPC and creature on the floor. Left:
      whether the player's tcl pace takes the sneak pace and the 0.75 back and side factors (Play: walk, run or sneak, the
      look's pitch, no 0.75), 0x543a40.
    - tm (`95_wg_play_options.js` `toggleMenus`): r115 5 (H) settled that it hides the cursor and closes the dialogue window
      for good, and that the console opens with menus off and brings everything back, as Play has it. Left: whether the
      game's notify messages hide under tm (0x583e24); Play keeps the Preview's own messages (#toasts).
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
- **NPC torches, a chosen difference** (`viewer-shell/ui/src/18_cellpreview.js` `npcRoll`, `npcNightTenths`): the game rolls about
  once a second until an NPC's torch is out (`cs-ghidra/archive/r72_guesses_and_rows.md` 3); Play gives each NPC one lasting roll
  against the steps after 20:00 and everyone a torch after 20.24, since a torch means building the NPC again.
- **Guesses to confirm or correct in Ghidra (r104's changes)** (`cs-ghidra/archive/r104_held_actors_dead_saves_placed_items.md`): a
  placed item's own data and a held actor's stop are in. Left: (H, low) an actor killed while held finishes dying, and counts
  as killed (OnDeath, OnMurder, the hour of death), only once the script lets go; (H, later) an export that writes dead actors
  writes ACSC with state 19, or each dies again (`save_ess_write.rs`). Guesses (M):
  - A placed stack of several with data gives each copy the same data (`95_wg_play_menus.js` `placedData`).
  - A carried light's time left is kept and priced (r104 3), but Play burns no light down: read how the game lowers the
    time left of a light that is worn (how fast, only while equipped, what happens at 0) before it is coded.
    (r86 1 settled what holds an actor, and r116 3 that mobile flag bit 9 is Slow Fall's.)
- **Guesses to confirm or correct in Ghidra (r106's changes)** (`cs-ghidra/archive/r106_replaced_refs_cell_cache_loot_bag.md`): the two
  readers of a cell record, a move to a cell no plugin has, and the cell cache's order are in (Gardenfell patch 0047,
  `95_wg_play_spawn.js` `WgCellCache`). Left (M):
  - Still to do (`cs-ghidra/archive/r116_unread_leftovers.md` 5, H): after NAM0 only a master's reference found by the
    master's own full id is read over; one found by this plugin's own place, or by the low 24 bits, is kept and the record
    skipped, a plugin's own number already in the cell too (world.rs `in_cell` edits it).
  - A ring cell put into a full list with no cell of the 5x5 to unload: the last one falls off the end (`WgCellCache.put`).
    r116 5: 0x48fa00's caller does not look whether a place was freed (M: the new cell is then not in the buffer); the
    write into it was not read.
  - The loot bag counts an item moved, turned, scaled, enabled or disabled (r116 5). Guesses (M): Enable on a reference
    already enabled (and Disable on one disabled) marks nothing, as Play does; a script's locals written on an item's own
    instance mark nothing; a disabled loose item is left out, not put in the bag. Read which setters reach 0x4e5a40 and
    whether 0x4ddde0 skips the disabled flag as it skips the deleted one.
- **Guesses to confirm or correct in the game (r106 5)**: Write the patch warns that a master's temporary reference the patch
  moves stands twice when that master's place in the patch's list is not its load place (`editcore/src/build.rs`
  `moved_twice_warnings`). The code is read (r106 2, H); the doubling itself was not seen in the game (M). Load such a patch
  in the unpatched game and look in the reference's old cell.
- **Guesses to confirm or correct in Ghidra (r107's changes)** (`cs-ghidra/archive/r107_script_runtime_leftovers.md`): globals are
  stored as 32-bit floats and cut toward zero where a script reads them, and Fall on the player is in. Left (M):
  - A text's %global gets a short or long global cut toward zero, as a script's read does (`95_wg_play_talk.js`); read how
    the text macro reads the global's float. (The Global filter is as here: r112 9.)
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
  `musicPick`, `worldSound`; `viewer-shell/ui/src/44_wg_precip.js` `_snowStep`): r95 (H) settled the music pick (`rand() % count`,
  the track just played not left out); the ripples' change is under "Sky and weather in the Preview". Left (M):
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
  - Landing (`71_wg_walk.js` `land`, `06_gl.js` `_walkStep`): the drop of a few units after an arrival or the end of a
    levitation sounds too. NPCs make no landing sound because Play's do not jump or fall.
- **Storm idle, to change** (`viewer-shell/ui/src/77_wg_ai.js` `idleState`, `stormNow`, `facesStorm`;
  `cs-ghidra/archive/r87_storm_breath_witnesses.md` 4, H): the wind value, the facing and creatures are as the code has them.
  IdleStorm goes on the upper body only: the legs keep their idle or their walk and the left arm takes the legs' group, or
  Torch, so it plays while walking into the wind too. Not with a weapon drawn, a spell readied, in water or as a werewolf;
  it ends as soon as a test fails. Play plays it on the whole body, standing only.
- **Guesses to confirm or correct in Ghidra (Blight storm disease)** (`viewer-shell/ui/src/95_wg_play_fight.js` `blightStep`;
  `cs-ghidra/archive/r105_blight_heights_placeatme.md` 1): r105 (H) settled the add, the roll and the list, that a storm's
  blight never starts by itself, AddSpell, and the blend on both sides of a change. Still to read (M): that 0x44efb0 runs
  only where the cell has weather (the code: outdoors or a room that behaves so, as the per-frame step 0x440c80 tests,
  `sky_weather_and_render.md` 2.1).
- **Guesses to confirm or correct in Ghidra (Storm walk)** (`viewer-shell/ui/src/77_wg_ai.js` `stormWalk`; `06_gl.js` `_walkStep`;
  `cs-ghidra/archive/r87_storm_breath_witnesses.md` 4): r87 (H) settled that both ways are unit vectors and the wind value is
  the idle's; it saw no test for flying or falling (M: it applies there too, as coded). To change (H): at the water's surface
  a moving actor gets the factor in any wind, and one that is not moving drifts along the wind at 10 units a second x
  (wind / fStromWindSpeed). Still to read: the "submerged" flag 0x53e270 tests (the code takes the swim test).
- **Guesses to confirm or correct in Ghidra (Who is looked at for a crime)** (`viewer-shell/ui/src/73_wg_scripts.js` `crimeHere`, `commitCrime`, `cellHere`;
  `cs-ghidra/archive/r86_r74_leftovers.md` 2, 4, `cs-ghidra/archive/r87_storm_breath_witnesses.md` 1). To change (H): an actor is
  active, so a witness, when it is at most max(4912, the view distance) from the player in 3D and, with the player indoors,
  in the player's cell; the view distance is the registry's Render Distance, written again only when the settings are saved.
  Play takes any loaded cell's actor. An actor a script moved counts where it now is, as Play has it (r86 4).
  - The Preview (not Play) has no loaded-cell test: the scene's centre interior is the player's cell, and outdoors any
    exterior actor of the scene counts.
  - Whether the Code Patch changes any of it (no fix is noted in `cs-ghidra/code_patch.md`); if it does, add a switch.
- **Guesses to confirm or correct in Ghidra (The same cell test beyond crimes)** (`viewer-shell/ui/src/73_wg_scripts.js` `cellHere`; `cs-ghidra/archive/r86_r74_leftovers.md` 4):
  r97 4 and r101 (H) settle the callers: `detectPresence`'s nine callers, Detect on the map, the head turn, the idle lines and
  the spacing all match `cellHere`.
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
  - Still to do (`cs-ghidra/archive/r93_stuck_actors_and_walls.md` 1, 2, H): the game measures no progress. An actor is in
    trouble when its last frame had a counted contact (a steep wall touched by the body box, or a move undone), when it met
    an AvoidNode, or when it cannot reach where it would be in a second. By the count it works out a path, turns along the
    wall, turns away, is turned, and at the end is put on a path grid node it can see (r93 2's table). Play gives up after
    0.75 s with less than `NO_PROGRESS` of the step.
  - Still to do (r93 3, H): one sweep finds every contact (walls, doors, actors and land) and one pass slides along each in
    turn, so a body slides round an actor and along a wall together; the move is undone only when the body still stands in
    something. Play asks the room's slide of the walls and stands still when a wall holds it.
  - The room's size (56) and its height window (128) are the Preview's own, unchanged (r16 1d: no game constant found).
  - The "is held up" line in the Scripts log is temporary, for Static's stairs test: take it out once confirmed.
  - Whether the Code Patch changes any of it (no fix is noted in `cs-ghidra/code_patch.md`); if it does, add a switch.
- **Guesses to confirm or correct in Ghidra (Walls, slopes and steps)** (`viewer-shell/ui/src/71_wg_walk.js` `wallIn`,
  `stepUp`, `slid`, `aiRays`, `aiMove`, `STEP_PROBE`, `RISE_MIN`, `SLIDE_MIN`; `viewer-shell/ui/src/06_gl.js` `_wall`,
  `_walkStep`; `cs-ghidra/archive/r71_theft_and_stairs.md`, `cs-ghidra/player_and_progress.md` 6.1): r71 (H) says actors slide along
  walls, walk slopes under 46 degrees and are lifted over steps under 32. Settled: 46 degrees and the step 32 (the body
  box starts 32 above the feet). Guesses (M):
  - The body: level rays from the middle of the feet at 32.5 (just over the step box; it was a step + 4) and at 69.6
    (0.6 of the eye), reaching 14.5 (an NPC's lower ray) or 29 (the rest) past the step. To change: the game's body is a box,
    29.28 across, 28.48 along and 133 tall for people (`cs-ghidra/archive/r89_play_guesses.md` 1, H), and one sweep with it finds
    every contact (`cs-ghidra/archive/r93_stuck_actors_and_walls.md` 3, H): replace the rays.
  - The slide: the step less its part along the wall's normal (the hit triangle's), tested again; head-on (less than
    `SLIDE_MIN` 0.01 of the step left) it stops. r93 3 (H): one pass takes every contact in turn against the speed the ones
    before it left; along a wall only the part along it is left; on a walkable face or a step the rest of the move keeps its
    length along the face (so an actor goes up a slope at its speed along it); the move is undone only when the body still
    stands in something: change the slide to that.
  - The step: the floor is looked for `STEP_PROBE` (2) past and short of where a ray met something; the rise is measured
    from the floor the body's front stands over (a tread within a step of the feet), not the feet. r93 3 (H): a steep face
    touched by the step box alone (under 32) is not a wall, and the move is turned over it, toward the top of the body, so
    the actor is lifted as it goes; r89 2 (H): a rise under 64 on a walkable slope lifts. Compare Play's probe with that.
  - The slope: a floor ahead that rises more than `RISE_MIN` (0.05) of the step's length and is steeper than 46 degrees is
    a wall for an NPC (the land's normal from its heights 16 round). r89 2 (H): rising on a steep face does nothing that
    frame, so the actor is held, as here.
  - The player keeps its own slope test (Play only, a rise over 1) and falls back to each axis on its own where the
    normal is not known (the drawn meshes, an actor in the way).
  - Whether the Code Patch changes any of it (no fix is noted in `cs-ghidra/code_patch.md`); if it does, add a switch.
- **Guesses to confirm or correct in Ghidra (Breath under water)** (`viewer-shell/ui/src/71_wg_walk.js` `breathe`,
  `breathBar`, `holdMax`, `headHeight`; `viewer-shell/ui/src/06_gl.js` `_walkStep`; `viewer-shell/ui/src/95_wg_play.js`
  `drawBreath`; `cs-ghidra/archive/r70_open_rows.md`, `cs-ghidra/archive/r74_todo_guesses.md` 6, `cs-ghidra/player_and_progress.md`
  6.2): r70 and r74 (H) settle the test (the feet + the box's 133 x the race's height, +0x366, 0x5299f0; a sneak changes
  nothing), the damage (fSuffocationDamage x the frame's time every frame, 0x567cb0 at 0x568112), the whole refill on
  surfacing or under Water Breathing, and fatigue *under* 0 emptying it. Left:
  - The breath window's frame is the fixed frame's art (r87 5); its red, sine and label color are settled (r87 5, r104 4),
    and the HUD builds no breath bar (r104 4). Guess (M): the layout's "border 5" is the inset inside the 4-thick frame, as
    the message box's text has it (`95_wg_play.js` `.breath` style).
  - The player only: Play's NPCs do not swim. The update is every actor's; once NPCs swim, give them breath too.
  - A door, a travel or a load starts with the head out of the water and the breath full (`06_gl.js` arrival branch,
    `95_wg_play_save.js` `wipe`). r89 9 (H): the breath is the actor's own, saved (ACDT) and brought back; going into or out
    of the water sets it full, and so does making the actor's animation anew when not swimming; no door test. Read whether
    a door or travel makes the animation anew.
- **Guesses to confirm or correct in Ghidra (The floor from the body's corners)** (`viewer-shell/ui/src/71_wg_walk.js`
  `bodyFloor`, `FOOT`, `BOX`, `aiFloor` with `body`; `viewer-shell/ui/src/06_gl.js` `_bodyFloorAt`; `viewer-shell/ui/src/73_wg_scripts.js`
  `floorAt`; `cs-ghidra/archive/r71_theft_and_stairs.md`, `cs-ghidra/archive/r74_todo_guesses.md` 4.1, 3.4): r74 (H) settled that the
  corners are asked only when the middle's floor is over 2 from the feet, win only when higher, have no slope test, and
  are the actor's own box turned and scaled. Guesses (M):
  - A creature's own box is in (r89 1). Guesses (M): the box is the drawn model's, not the mesh's "Bounding Box" node
    (0x4eefc0) when it has one; a creature not drawn yet keeps the shared box; the bounding radius is the model box's half
    diagonal; the reference's scale is in it, the race's taken out (`73_wg_scripts.js` `bodyBox`).
  - The player's box turns with the look (or with `walkAz` during Play's camera swing). r89 1 (H): the box turns with the
    actor's own drawn body, the player's too; check that Play's heading is the drawn body's.
  - Still to do (r89 2, H): the slope test is on the normal of whichever ray won, a corner's too (rising under 64 on a
    walkable slope lifts, on a steep one does nothing that frame; dropping under 64 stays grounded). The land asked once,
    under the middle, not at the corners, is in (`71_wg_walk.js` `aiFloor`, `06_gl.js` `_bodyFloorAt`).
  - Only a walking body's floor (an NPC's step, the player's walk and landing) uses the corners; a spot looked for
    something else (a summon's place, arrivals, the probe ahead in `stepUp`) is still one point. Read whether the game's
    drop point (`FindDropPoint`) uses the corners too.
- **Guesses to confirm or correct in Ghidra (Line of sight)** (`viewer-shell/ui/src/73_wg_scripts.js` `los`, `headOf`,
  `modelHeight`, `landIn`; `viewer-shell/ui/src/71_wg_walk.js` `lineIn`; `cs-ghidra/archive/r71_theft_and_stairs.md`,
  `cs-ghidra/archive/r74_todo_guesses.md` 3.1-3.2, `cs-ghidra/crime_and_stealth.md` 5.3, `cs-ghidra/script_runtime.md`
  GetLineOfSight, `cs-ghidra/combat.md` line of sight): r71 (H) says the sight ray (`HasLineOfSight` 0x53b200) runs from
  head to head against the collision shapes; r74 (H) settled the heights (5 over +0x2c: 138 for people, a creature's box,
  no scale), the land blocking out of doors before statics and activators, and no slack at the ends. Guesses (M):
  - The land is sampled as r89 4 has it (H); both faces of a wall block. Guess (M): the 128 steps are along the ray in 3D
    and the first sample is at the observer itself (`73_wg_scripts.js` `landIn`).
  - Combat's ranged and target-spell modes (2, 5) aim from the shooter's 0.7 of its height to the target's 0.05
    (combat.md, r39_ranged 1): Play's combat still asks the head-to-head ray for every mode. Confirm and give `los`
    those heights for them.
  - With the Collision shapes off, or before the world is built, the drawn meshes are asked as before (back faces
    culled, 40 past the observer, ignoring 80 short of the target): Play's own, not the game's.
- **Guesses to confirm or correct in Ghidra (Play's map picture)** (`viewer-shell/ui/src/95_wg_play_map.js` `leftOut`,
  `hidden`; `viewer-shell/ui/src/06_gl.js` `mapPicture`, `_mapHide`; `cs-ghidra/archive/r70_open_rows.md`,
  `cs-ghidra/ui_menus_and_video.md` 9.1): r70 (H) says the local map picture leaves out doors, items and lights as well as
  people. Guesses (M):
  - The picture's lamps stay off (as r64_maps 1 has the light: the ambient and one directional, Play draws no lamp
    there), so a light left out takes nothing else away. Read whether the scene's lights are detached for the picture.
- **Guesses to confirm or correct in Ghidra (Dispel and Remove Curse)** (`viewer-shell/ui/src/93_wg_magic.js` `chanceStep`,
  `land`, `frame`, `removeType`; `cs-ghidra/archive/r70_open_rows.md`, `cs-ghidra/archive/r74_todo_guesses.md` §1,
  `cs-ghidra/magic.md` 8.8, `cs-ghidra/code_patch.md` fix 21): r70 (H) says Dispel's chance is one number shared by
  everyone (0x7c830c), Remove Curse's another (0x7c8310), 0 at program start, never reset or saved, each frame adding
  magnitude x frame time cut to a whole number. r74 §1 (H) settled the add before the roll (the remover only while the
  number is over 0), the magnitude rolled again every frame with a duration (no AppliedOnce), one whole roll with none,
  a Dispel's own spell not spared, and the walk started again after each removal. Left:
  - Still to do (`cs-ghidra/archive/r89_play_guesses.md` 5, H, low): with no duration the magnitude is added whole in its first
    frame and the effect runs once more in the next frame to end it, rolling again then (two rolls); a magnitude that rolls 0
    adds nothing and still rolls. The frame time is the whole frame's, as here.
  - The edge stop is as r89 2 (H), in the walk's guesses above (`71_wg_walk.js` `edgeStop`, `73_wg_scripts.js` `edgeFree`).
    Guesses (M): the box's "sizes" are its half-widths (29.28, 28.48, scaled); AI state 6 and the "in combat and making an
    arrest" exception are not kept in Play; a stop leaves the actor where it was, not with a collision away from the edge
    (`stepTo`).
  - Patched (fix 21): one try at the rolled magnitude, the number cleared, nothing kept for a duration. Read what
    0x461cc0's patched path passes as the chance.
- **Damage and Restore Attribute and Skill, guesses** (`viewer-shell/ui/src/92_wg_combat.js` `wearOn`;
  `cs-ghidra/archive/r125_effect_handlers.md` 1): the effects land (H). Guesses (M): Play keeps no base apart from the
  current number, so "no higher than its base" is kept as no more than what Damage effects took (`_dmg`): a script's
  ModStrength or a level-up in between does not move that base, and a Restore does not undo a Drain or an Absorb. Read
  0x461f40 for which base it caps at. Still to do (r125 1, H): after a Restore the derived values (the most health, magicka
  and fatigue from the attributes) are worked out again, as 0x461f40 does; Play leaves them.
- **Shots through walls, guesses** (`viewer-shell/ui/src/92_wg_combat.js` `arrowsFrame`; `cs-ghidra/archive/r127_shots_and_targets.md`
  1): a shot ends at the first thing in the collision world (H). Guesses (M): the actors' collision world stands in for the
  game's, so an object with an AvoidNode collision (which a shot flies through in the game) is not told apart, and a shot far
  from the camera, past the world built round it, still flies through; Play's 32768 flight limit is unchanged (r127 4).
- **Resist Normal Weapons, guesses** (`viewer-shell/ui/src/92_wg_combat.js` `damage`, `arrowLands`, `beatsNormal`;
  `cs-ghidra/archive/r126_blow_against_play.md` 1): the flag and the bow-and-arrow rule are in (H). Guesses (M): the player's
  sMagicTargetResistsWeapons is said for a blow alone, not for a shot; the resistance is taken before the critical strike
  and the knock-down multiplier for an arrow as for a blow. Read 0x5568f0's callers for a shot's message and the order.
  `src/cellviewer/commands.rs` (the `weapons` table's new column) is not built in the cloud: build it on Windows.
- **Weapon choice, left** (`viewer-shell/ui/src/92_wg_combat.js` `weaponPick`,
  `takePick`, `condNow`, `decide`, `wear`, `shoot`; `cs-ghidra/archive/r70_open_rows.md`, `cs-ghidra/combat.md` 14.2, 11.4, 15.8):
  r70 (H) says an NPC picks no ranged weapon while it is swimming or deep enough under water itself, and never a weapon
  at condition 0; r74 §7.4 (H, 0x5375a0) settles that only the best-scoring weapon's copies with data of their own are
  tested, and when all of them are at 0 no weapon is chosen, not the next best (coded). Guesses (M):
  - Guess (M): of copies in equal condition the active one is kept, then the first of the others (`92_wg_combat.js`
    `bestCopy`). Read 0x5375a0's copy loop for which of equals wins.
  - Equipping a new pick (0x52c770) chooses no shield and a two-hander, bow or crossbow takes off only a light, as here
    (r89 6, r109 2). The NPC's mesh still shows the weapon the auto-equip pass gave it (the engine builds it); the shown
    weapon needs the engine to rebuild the hand model.
- **Tooltips, to change** (`viewer-shell/ui/src/95_wg_play_menus.js` `tipFor`, `itemTip`;
  `viewer-shell/ui/src/95_wg_play.js` `lockLine`, `tipFor`; `cs-ghidra/archive/r70_open_rows.md`, `cs-ghidra/ui_menus_and_video.md`
  6.2): r70 (H) says an item aimed at in the world shows its full tooltip, and a door or container reads "Lock Level: N"
  locked and "Lock Level: Unlocked" unlocked. Left (r89 8, H, to change):
  - The weapon's type row is written "Type: <skill>, <One Handed|Two Handed>" (sType, sSkill*, sOneHanded, sTwoHanded;
    `95_wg_play_menus.js` `itemTip`); r89 8 gives the order, not the punctuation. Read the tooltip builder's weapon branch
    (r89 8's) for how the three strings are joined.
- **Race menu heads and hairs, to change** (`viewer-shell/ui/src/95_wg_play_chargen.js`
  `parts`; `viewer-shell/viewcore/src/playdata.rs` `tables`; `cs-ghidra/archive/r70_open_rows.md`, `cs-ghidra/player_and_progress.md`
  12.2): r70 (H) says 0x60aeb0 offers playable skin heads and hairs of the race and sex with no vampire or first-person
  test, in load order (new parts at the end, 0x4c0cee / 0x4f1a40; a replaced part in its place, 0x4c0d34); all in.
  Left:
  - Still to do (`cs-ghidra/archive/r86_r74_leftovers.md` 5, `cs-ghidra/archive/r91_dialogue_rank_and_playgroup.md` 5, H): a
    part a plugin deletes is still offered, in its place; Play drops it (`playdata.rs` `tables`). A part brought back keeps
    its place, as here. The two rounds differ on the deleted part's fields: r86 has the earlier record's kept, r91 has them
    filled from the deleting record (so one whose deletion holds only the name has no race and is not offered). Read
    0x4c0d34 once more for which.
- **Faction reactions, to change** (`viewer-shell/editcore/src/dialogue_game.rs`
  `toward`, `disposition`, `faction_values`; `cs-ghidra/archive/r73_reading_list.md`, `cs-ghidra/dialogue_and_journal.md` 4, 6):
  r73 (H) says a joined faction with no reaction entry in the speaker's faction is skipped and a tie goes to the first
  in the speaker's faction's list, and a member of the speaker's own faction takes that faction's entry for itself, 0
  without one (r73 1.5); all are in, for the disposition and for Reaction Low and High.
  - Still to do (`cs-ghidra/archive/r91_dialogue_rank_and_playgroup.md` 2, H, low): with two entries for one faction, the lowest
    and highest reactions look at every entry, as here, but a member's disposition toward its own faction takes the last
    entry, not the first (`dialogue_game.rs` `disposition`). Only Census and Excise differ by it.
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
  the player's rank in the speaker's faction; that is in, with a non-member at -1. Left:
  - Still to do (`cs-ghidra/archive/r91_dialogue_rank_and_playgroup.md` 1, H): a speaker NPC with no faction fails the line; a
    creature is not tested and passes (here the byte is not tested). By the code the game never says four of Fedris Hler's
    Tribunal Hello lines.
  - A member at a rank the window does not give (In game tab): passes for a byte of 0 or below, else assumed and listed
    unchecked. Play always gives the rank.
  - The CS's own new response: here -1 in the PC rank (and the speaker's rank). Read the CS's new-INFO defaults.
- **Guesses to confirm or correct in Ghidra (Create class)** (`viewer-shell/ui/src/95_wg_play_chargen.js` `ui_create`; `cs-ghidra/archive/r91_dialogue_rank_and_playgroup.md` 4):
  r70 and r91 (H) settle the name (sCustomClassName), the first ten skills (0 to 4 major, 5 to 9 minor), Strength and
  Intelligence, and the swap within a column too. Left (M): after OK the window keeps its choices until a new game (reset).
  The window works on one class object made once (r91 4); read whether loading a save or the Back button clears it.
- **Guesses to confirm or correct in Ghidra (PlayGroup and LoopGroup)** (`viewer-shell/ui/src/73_wg_scripts.js`
  `playgroup` / `loopgroup`, `groupKind`, `sameBeforeLoopStop`, `loopCut`; `cs-ghidra/archive/r70_open_rows.md` 2,
  `cs-ghidra/archive/r74_todo_guesses.md` 2.2-2.4, `cs-ghidra/animation_and_nif.md` 6.3, 7.4): r70 and r74 (H) settle the
  flags by kind, flag 2 at Loop Start, no loop counter for kinds 2 to 7, and the same group asked again before its Loop
  Stop. Left:
  - Still to do (`cs-ghidra/archive/r91_dialogue_rank_and_playgroup.md` 3, H): there is one waiting group for the whole actor,
    not one for each body part, so "the waiting request is dropped" is that one, whatever group it is.
  - Still to do (r91 3, H): a looping group asked for again past its Loop Stop is a new request (flag 0 waits, 1 starts at
    Start, 2 at Loop Start); a play-once group with flag 1, and kinds 2 to 4 with any flag, start again at every call, and
    flag 0 makes it wait and play once more. Play restarts nothing.
  - Still to do (r91 3, H): kinds 6 and 7 with flag 3 start at the group's first key and with 4 at its fourth (equip and
    unequip); 7 also takes 5 to 7 and 6 takes 9 to 11. Play plays the whole group once, at once.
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
  converter takes it for a sign. Play's Runner stops the script on the same forms (`73_wg_scripts.js` `gluedSign`, a port
  of `glued_sign`, and `gluedStop`), so these guesses hold there too.
- Faction reads in an expression (Script Edit's warning, `editcore` `mwscript/check.rs` `faction_reads`, in `game_bugs`;
  r108_compiler_leftovers §3). Guess to read in Ghidra: a word or a quoted text right after GetPCRank or PCExpelled in an
  `if`, `elseif`, `while` or `set` (a comma between allowed) is taken as its faction, so no warning; where that word is a
  local, a global or a number the CS compiles it as that (script_compiler.md §8.2), not as a faction ('t'): read what the
  game's cases 0x50b299 (GetPCRank) and 0x50871a (PCExpelled) do with such an operand inside the evaluator 0x4790e0 (error
  6, or the value read as a faction).
- GetSquareRoot with a parenthesis (Script Edit's warning, `editcore` `mwscript/check.rs` `square_root_reads`; the
  compiler's `mwscript/compiler.rs` `square_root_paren`; Play's Runner, `73_wg_scripts.js` `unary`;
  r108_compiler_leftovers §3). Guesses to read in Ghidra: (1) the rest of the parenthesis is worked out on the root
  (`GetSquareRoot ( ( luck / 10 ) + 1 )` is sqrt(luck) / 10 + 1), taken from the order the infix converter (CS 0x486b60)
  stores the values; read what the evaluator 0x4790e0, case 0x11ac, does with the values after its operand. (2) The CS's
  bytes for the form are MWEdit's for `GetSquareRoot luck / 10 + 1` (`X ac 11`, ` f 02 00 00`, ` 10 / 1 +`), trailing 00
  after the local included; read the SCDT of Tamriel Rebuilt's TR_m3_q_OE_Ulka_gamble_p_sc, or what FUN_0055fb60 writes
  for a local after 'X' 0x11ac.
- A comma in an expression: `check.rs` `breaking_comma` stays silent on a comma at the end of an expression, one before
  an operator or a parenthesis (`a ,< 5`, `,(`), and a spaced comma after a variable or a number (r108 §4 read only a
  comma after a function's name, before a space). Read in the game (0x4790e0 expression reader, InfixToPostfix 0x486b60
  / 0x55fb60 output) whether these forms also fail the expression (error 5 or 6) and stop the script.
- A bare name that is only another script's local (Script Edit's warning, `editcore` `mwscript/check.rs` `advice`;
  r108_compiler_leftovers §1, which read a condition and a `set`'s target). Guess to read in Ghidra: such a name in a
  `set`'s value (`set a to state + 1`, compiled `V 01 00`) is taken to stop the script for good, as in a condition; read
  the `set` case's evaluation of its value (0x50554c, the evaluator 0x4790e0 on a 'V' operand) for error 5. Play's Runner
  stops the script there on the same guess (`73_wg_scripts.js` `bareStop`, role 'value'), and, as Script Edit, takes only
  the first place of a name on a line (`set state to state + 1` is a target: nothing stops). Also a guess: a dialogue
  result's compile makes the same `V 01 00` of such a name (the game's compiler for results, r37 §2); read the result
  compile path into 0x560650's lookup. Not a guess, to do in the app: the Runner knows only the scripts it has loaded (the
  scene's and those started, `localOwner`), not the load order's, and leaves out only the functions its own tables know
  (`EXPR`, `STMT`, `FAMILY`), not check.rs's `KNOWN_NAMES`; give it the load order's script locals and known names from the
  engine (a `scene_scripts` table) so it always agrees with Script Edit.
- A second arrow in a condition (Script Edit's warning, `editcore` `mwscript/check.rs` `second_arrow`, in `quirks`;
  r108_compiler_leftovers §2, which read a condition whose comparator comes before the second `->`, and a `set`). Guesses to
  read in Ghidra: (1) a second `->` before the comparator, or in a condition with none (`if ( a->GetX + b->GetX > 1 )`), is
  taken to compile the same way (the id as a value of its own), and the warning says only that the game's reading was not
  checked; read the game's condition reader (0x4ffcc0) and evaluator (0x4790e0) on that shape. (2) A second `->` on a
  statement line (not an if, elseif, while or set; `a->StartCombat b->GetX`) gets a warning that only says the CS splits
  off the first; read what the CS's statement compiler (after FUN_00560fd0 cuts the first arrow) does with the second.
- Condition arithmetic in the Runner (`73_wg_scripts.js` `condRead`, `reconvert`; r110_condition_reconversion §1; the same
  model as Script Edit's, so its three guesses above hold here too). Guesses to read in Ghidra: (1) Random's own reading
  (`gameRead`: a maximum under 256 ending the side, a letter low byte rolling wide) is taken to happen first, as 0x478e90
  copies the stored side into the second conversion (0x478620 called at 0x4fffcc), and the second conversion then works on
  what is left; read the order in 0x4ffcc0 / 0x478620. (2) A Random (its maximum included) is taken as a function to the
  sign rule, leaving the remembered character alone; read 0x4787f3-0x478892 on Random's argument byte. (3) A side with
  `ref.var`, and a line Script Edit does not judge (a second `->`, `<>`, a minus glued to the word before it: `rcJudged`),
  are run as written (a minus glued to the value after it with a value before it stops the script, `gluedStop`); read
  what 0x478c95 writes out for a remote variable, and the converter on those lines.
- **Guesses to confirm or correct in Ghidra (a result's mistake in the game)** (`viewer-shell/editcore/src/mwscript/mod.rs`
  `starts_with_no_function`, `result_fate`, `game_reads`; `viewer-shell/ui/src/95_wg_play_talk.js` `runResult`;
  `cs-ghidra/archive/r112_dialogue_leftovers.md` §6). r112 (H): a line that starts with no function ends the compile (the lines
  before it run), a bad argument or an unknown word in an `if` or `while` refuses the whole result. Guesses (M), read in the
  result compiler 0x4f7350, 0x4f73e0, 0x4fcd10 (CS 0x559e70):
  - A `ref->Function` line is judged by the function after the arrow: a missing reference refuses the result, an unknown
    function after the arrow is a cut.
  - Each other error of Wraithguard's compiler (MWEdit's) stands for a refusal at its line: an unknown word in a `set`, a
    missing argument, an `if` or `while` left open.
  - A cut inside an open `if` or `while` still runs the lines before it (Play runs them with the block left open).
  - Words after a known function's last argument are dropped and the line runs (script_compiler.md 6.1); Play's check takes the
    longest start of the line that compiles, where the game may read a stray word as an optional trailing argument.

## Animation against the game (`cs-ghidra/archive/r44_anim.md`, ranked at its end)

- From `cs-ghidra/archive/r52_anim.md`: `WgAI.arrived` (the game's arrival test) ends a walk to a fixed point in
  73_wg_scripts.js `go` (travel, wander, flee, the post, an escort's goal; not a follower or a fighter). The draw
  (Equip Start to Stop) still plays at 1: which rate the game has then is not read. A creature's arrival (distance less half its bound height) is not modeled.
- Idles: IdleSneak is never chosen because nothing sets an actor's sneak (ForceSneak is not run). IdleStorm: r74 has it
  in wind over fStromWindSpeed on one facing against it, played now ("Storm idle" above for what is left).
- Head tracking: the Code Patch's fix 30 constants are the ranged aim pitch over the spine (crossbow, bow, thrown),
  which the Preview does not pose: r52_anim 5 has the split. The order of the head's two turns is M (the Preview's
  kept).
- Text keys: `anim.rs` `released_at` and `bad_notes` are not used yet by playback or Verify; a creature attack's
  release keys were not read. The blink and talk windows are the head mesh's text keys now (`WgBlink`, stack 76); the
  clock while speaking, after the voice and after a blink is as the game's (`cs-ghidra/archive/r115_todo_guesses_2.md` 3,
  stack 220). Guess: the face before the first blink is Talk Start too (r115 read only what follows a blink); check the
  head morph clock's first value (+0x2f4) where `setHead` 0x4704b0 sets it.
  Guess (r130 1, M): a body placed dead, or loaded dead from a save, holds the face between blinks (Talk Start) and never
  blinks (`WgBlink.time`, no death seen); r130 did not read what the game sets then: read the load and placement paths'
  head clock (0x4704b0's callers).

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
- The glare occlusion (`25_sky.js` `glareOcclusion`; `cs-ghidra/archive/r120_sky_and_weather.md` 2, H): its ray does not test
  the land; under water it should be 0 at once, and going down it drops to 0 once under 0.25.
- An ini without a pre/post window line or a [Water] underwater line gets the retail ini's value from Gardenfell's reader
  (`gardenfell-install` weather.rs `ini_json_with`, `water_json`), not the exe's code default (`sky_weather_and_render.md`
  2.1). Only an ini with lines taken out shows it.
- Snow (r52_sky 8, r73_reading_list 6.3; `25_sky.js` `SNOW_DEFAULTS`, `snowNow`, `44_wg_precip.js` `_snowStep`, `_drawSnow`):
  the flake pool follows the game's spawn chance, start over the player, wrap and life, and unlit clones of the flake's shape.
  r115 1 and r120 4 (H) settled the life (7.5 to 30 s, even), the leaving test, the wrap round the player, the flakes put
  away under the threshold, and the alpha; how many come in a frame, 15 s more at a life's end, the tilt's way and no tilt on
  a billboard flake are in (`_snowSpawnCount`, `_snowStep`, `_snowTilt`). Still to do (`cs-ghidra/archive/r120_sky_and_weather.md`
  4, H):
  - The flake faces the eye: `BM_Snow_01.nif`'s root is a NiBillboardNode kept by every clone, so the retail flake is a
    flat square turned to the camera at every draw. Play draws it in its file's own frame, not turned to the eye
    (`_snowFlakeGeo`; the shader's `uTilt` would take the camera's axes).
  - Snow Ripples, to change (`44_wg_precip.js` `_snowStep`, `43_wg_rain.js` `rainHit`;
    `cs-ghidra/archive/r95_would_attack_music_ripples_drain.md` 3, H): a flake under the water makes Ripples Per Flake rings
    each frame, each at a random place within Snow Ripple Radius of the flake on each axis, only where the land is at 0 or
    below. The radius is no distance from the eye and Per Flake is a count, not a depth. With the shader water a ring is a
    stamp in the ripple field with no cap, Scale and Speed unused (Play's way; its 256 a step is its own); without it the
    game draws sprites from a pool of MaxNumberRipples (75), skipping a new ring within 10 units of a young one and using
    the oldest again when the pool is full.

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
  is an NPC, else nothing). Still to do (`cs-ghidra/archive/r115_todo_guesses_2.md` 5, H): the faction of the executing
  reference's NPC record is used with no test for the player, so a `player` NPC_ record with a faction gives one (Play:
  always none).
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

- Script functions with no handler in the runtime. These 68 vanilla names are in `editcore/src/mwscript/data.rs` and appear nowhere
  in `ui/src` outside, at most, a comment (a text search; check each before fixing):
  - AddSoulGem DropSoulGem HasSoulGem RemoveSoulGem
  - AddToLevCreature AddToLevItem RemoveFromLevCreature RemoveFromLevItem
  - AIEscortCell AIFollowCell
  - BecomeWerewolf UndoWerewolf SetWereWolfAcrobatics
  - CellUpdate CenterOnExterior COE DontSaveObject
  - ForceJump ForceMoveJump ForceRun ForceSneak ClearForceJump ClearForceMoveJump ClearForceRun ClearForceSneak GetForceJump GetForceMoveJump
  - DisableLevitation EnableLevitation DisablePlayerLooking EnablePlayerLooking GetPlayerFightingDisabled GetPlayerJumpingDisabled GetPlayerLookingDisabled GetPlayerMagicDisabled GetPlayerViewSwitch GetVanityModeDisabled PCForce1stPerson PCForce3rdPerson
  - ClearInfoActor HitAttemptOnMe RepairedOnMe HurtCollidingActor HurtStandingActor
  - GetDisposition GetFactionReaction SetFactionReaction ModFactionReaction GetReputation SetReputation ModReputation RaiseRank LowerRank
  - GetArmorType GetWeaponType GetHealthGetRatio GetWindSpeed GetPCVisionBonus SetPCVisionBonus ModPCVisionBonus
  - PlaceItem PlaceItemCell RemoveEffects RemoveSpellEffects SetWaterLevel ModWaterLevel TurnMoonRed TurnMoonWhite
- Named in `ui/src` tables but with no handler found: `SetAtStart`, `HasItemEquipped`.

<!-- parity:begin -->
## Parity findings from the ledger

Every `differs` and `not_ported` row that nothing above names by address. Written by
`python3 tools/parity.py --sync`; edit the ledger, not this block.

- `0x590560` pickItemRaycast (differs; `95_wg_play_menus.js landing, settle`): the fall in the air, back faces, skinned shapes
- `0x49b090` Inventory::dropItem (differs; `95_wg_play_menus.js drop, lift`): a stack is one reference; gold piles; the raise
- `0x52c460` dropItemScriptCommand (differs; `73_wg_scripts.js drop`): screen ray, no test of carrying; fix 46 changes it
- `0x542530` setVanityCameraState (differs; `95_wg_play.js vanityEnd`): the end waits for a swing
- `0x6f3050` NiPick::PickObjects (differs; `06_gl.js pickRay`): front faces only, two-sided shapes included
- `0x4029f0` AudioController_SetSoundBufferVolume (differs; `viewer-shell/viewcore/src/soundlist.rs:69`): sliders multiplied after the curve
- `0x410fa0` PlayEventMusic (differs; `viewer-shell/ui/src/95_wg_play_fight.js:1166`): no death music
- `0x411000` getSimulationTimestamp (differs; `viewer-shell/ui/src/95_wg_play_save.js:803`): the export sends DaysPassed x 24
- `0x43c030` loadPrecipitationParticles (differs; `viewer-shell/ui/src/44_wg_precip.js`): a billboard root
- `0x43d890` GUESS_BuildSunDiscGeometry (differs; `viewer-shell/ui/src/06_gl.js:2179`): the flash over the world
- `0x43f5f0` updateSunCols (differs; `viewer-shell/ui/src/25_sky.js`): Clouds Maximum Percent
- `0x440250` GUESS_UpdateSunGlareOcclusion (differs; `viewer-shell/ui/src/25_sky.js`): 0 under water, the 0.25 cut
- `0x440af0` GUESS_UpdateCameraUnderwaterState (not_ported; `sound.md`): the Underwater loop
- `0x4420e0` GUESS_GetWindSpeed (not_ported; `viewer-shell/ui/src/73_wg_scripts.js`): GetWindSpeed has no handler
- `0x445780` GUESS_ComputeMoonAlpha (differs; `viewer-shell/ui/src/25_sky.js:774`): only for ini fade hours that do not cross midnight
- `0x446170` Weather_transition (differs; `viewer-shell/ui/src/25_sky.js:626`): pitch under water
- `0x44a840` GUESS_UpdateRainSoundVolumes (differs; `viewer-shell/ui/src/25_sky.js:626`): pitch under water
- `0x44c360` WeatherStorm_transition (differs; `viewer-shell/ui/src/25_sky.js:626`): pitch under water
- `0x4556c0` clearSpellByCastType (differs; `viewer-shell/ui/src/93_wg_magic.js:475`): a disease or curse off the spell list restarts the walk; the app goes on
- `0x45d960` GUESS_ComputePlacementOffset (differs; `73_wg_scripts.js placeSpot, placeFloor`): later copies land on earlier ones
- `0x45f490` GUESS_EffectHandlerBurden (differs; `viewer-shell/ui/src/92_wg_combat.js:1693`): a cast or potion does nothing
- `0x45f5c0` GUESS_EffectHandlerFeather (differs; `viewer-shell/ui/src/92_wg_combat.js:1693`): a cast or potion does nothing
- `0x45f750` GUESS_EffectHandlerLevitate (differs; `viewer-shell/ui/src/93_wg_magic.js:56`): no DisableLevitation
- `0x460040` GUESS_EffectHandlerDrainAttributeAndDamageAttribute (differs; `viewer-shell/ui/src/92_wg_combat.js:1693`): a cast or potion does nothing
- `0x460240` GUESS_EffectHandlerDrainSkillAndDamageSkill (differs; `viewer-shell/ui/src/92_wg_combat.js:1693`): a cast or potion does nothing
- `0x460ed0` GUESS_EffectHandlerLight (differs; `viewer-shell/ui/src/92_wg_combat.js:1693`): a cast or potion does nothing
- `0x4610f0` GUESS_EffectHandlerNightEye (differs; `viewer-shell/ui/src/92_wg_combat.js:1693`): a cast or potion does nothing
- `0x461690` GUESS_EffectHandlerSound (differs; `viewer-shell/ui/src/92_wg_combat.js:1455`): not in the cast chance
- `0x461800` GUESS_EffectHandlerCalmHumanoid (differs; `viewer-shell/ui/src/93_wg_magic.js:205`): resisted Calm stops nothing
- `0x461d40` removeCurse (differs; `viewer-shell/ui/src/93_wg_magic.js:192`): with no duration it rolls in two frames, the app in one
- `0x462250` GUESS_EffectHandlerRestoreSkill (differs; `viewer-shell/ui/src/92_wg_combat.js:1693`): a cast or potion does nothing
- `0x4626e0` GUESS_EffectHandlerFortifyMaximumMagicka (differs; `viewer-shell/ui/src/95_wg_play_chargen.js:72`): counted at character creation only; not from a spell, potion or worn enchantment
- `0x462b60` absorbFatigue (differs; `viewer-shell/ui/src/92_wg_combat.js:1944`): Absorb Fatigue takes the target's fatigue below 0; the game stops it at 0
- `0x463270` GUESS_EffectHandlerSoultrap (differs; `viewer-shell/ui/src/93_wg_magic.js:235`): no gem test
- `0x463490` GUESS_EffectHandlerCommandCreature (differs; `viewer-shell/ui/src/93_wg_magic.js:216`): others' fights go on
- `0x4634b0` GUESS_EffectHandlerCommandHumanoid (differs; `viewer-shell/ui/src/93_wg_magic.js:216`): others' fights go on
- `0x4634d0` GUESS_EffectHandlerTelekinesis (differs; `viewer-shell/ui/src/92_wg_combat.js:1693`): a cast or potion does nothing
- `0x4651c0` commandActor (differs; `viewer-shell/ui/src/93_wg_magic.js:216`): others' fights go on
- `0x465b70` boundWeapon (differs; `viewer-shell/ui/src/93_wg_magic.js:287`): what comes off, what goes back, stance
- `0x466270` boundArmor (differs; `viewer-shell/ui/src/93_wg_magic.js:287`): what comes off, what goes back, stance
- `0x46bb50` ActorAnimationData_linkAnimationSequenceToBones (differs; `viewer-shell/viewcore/src/anim.rs:106`): no all-or-nothing rule
- `0x46f4e0` updateSoundGenEvents (differs; `viewer-shell/ui/src/91_wg_animsound.js:130`): key volume unused, pitch used, werewolf steps
- `0x470780` GUESS_UpdateEyeBlinkController (differs; `viewer-shell/ui/src/18_cellpreview.js:3150`): the mouth after a voice; Talk Start after a blink
- `0x486330` GUESS_AttachReference3D (differs; `viewer-shell/ui/src/95_wg_play_spawn.js:446`): a disabled leveled list waits until it is enabled
- `0x489ec0` GUESS_CacheExteriorCell (differs; `viewer-shell/ui/src/95_wg_play_spawn.js:567`): newest first; the app keeps the first load's place
- `0x48ac30` executeReferenceScripts (differs; `viewer-shell/ui/src/73_wg_scripts.js:1067`): a placed copy can run in the same frame
- `0x48bd40` addSound (differs; `viewer-shell/ui/src/73_wg_scripts.js:3528`): the same sound restarts, not layered
- `0x48c2b0` addTemporarySound (differs; `viewer-shell/ui/src/73_wg_scripts.js:3518`): voices 200 to 3000 units
- `0x48ee30` findClosestPrisonAndGoodsChest (differs; `viewer-shell/ui/src/95_wg_play_fight.js:723`): the jail asks before the move
- `0x49a0f0` GUESS_Inventory_sortPass (not_ported; `viewer-shell/src/cellviewer/commands.rs:4539`): the stored list is sorted by type and slot; the app keeps the record order
- `0x49a880` GUESS_Inventory_compareStacks (not_ported; `viewer-shell/src/cellviewer/commands.rs:4539`): the order itself: weapons, clothing, armor, then by tag, each highest first
- `0x4aa950` calcCastChance (differs; `viewer-shell/ui/src/92_wg_combat.js:1455`): no Sound term
- `0x4ad7c0` modReaction (not_ported; `viewer-shell/ui/src/73_wg_scripts.js`): ModFactionReaction has no handler
- `0x4af490` DialogueInfo_loadDialogueInfo (differs; `viewer-shell/editcore/src/dialogue_graph.rs:1141`): a missing name drops the condition; FFFF
- `0x4d5df0` getModelPath_004d5df0 (differs; `viewer-shell/viewcore/src/npc.rs:920`): no werewolf first-person skeleton (Wolf_Skin.1st.nif)
- `0x4d9a20` equipBestItems_004d9a20 (differs; `viewer-shell/src/cellviewer/commands.rs:4539`): a second ring always goes on; a bracer is rated against a gauntlet; a two-hander takes the shield off
- `0x4da330` getDisposition (differs; `viewer-shell/editcore/src/dialogue_game.rs:186`): a member takes the last entry of its own faction; the app the first
- `0x4dc610` resolveMovedRefs (differs; `viewer-shell/gardenfell/crates/gardenfell-world/src/world.rs:2251`): a missing destination cell is made up in the app
- `0x4dcbb0` Cell_Load (differs; `viewer-shell/gardenfell/crates/gardenfell-world/src/world.rs:388`): own references take a master's over in the app
- `0x4dd6a0` loadTempRefsSingleMod (differs; `viewer-shell/gardenfell/crates/gardenfell-world/src/world.rs:388`): own references take a master's over in the app
- `0x4e2890` GUESS_SetCellWaterHeight (not_ported; `viewer-shell/ui/src/73_wg_scripts.js:1317`): SetWaterLevel and ModWaterLevel are not handled; only GetWaterLevel is
- `0x4e59a0` GUESS_CopyReferenceStartingPosition (not_ported; `viewer-shell/ui/src/73_wg_scripts.js:130`): SetAtStart is in the argument table but has no handler
- `0x4e59f0` GUESS_CopyReferenceStartingRotation (not_ported; `viewer-shell/ui/src/73_wg_scripts.js:130`): SetAtStart is in the argument table but has no handler
- `0x4e7970` game_isItemDataStackable (differs; `viewer-shell/ui/src/95_wg_play_menus.js:29`): no script, light time or owner test
- `0x4f40e0` loadData (differs; `viewer-shell/viewcore/src/world.rs:625`): links after one to a missing point
- `0x4fd6f0` GUESS_FindHitAttemptRecord (not_ported; `viewer-shell/ui/src/73_wg_scripts.js`): HitAttemptOnMe has no handler
- `0x4ff700` loadRecordSpecific_004ff700 (not_ported; `script_runtime.md`): a save's SCHD over the live script
- `0x4ff9d0` GUESS_ReloadScriptHeader (not_ported; `script_runtime.md`): a load reloads each script and clears its locals
- `0x5028a0` ScriptRecord_execute (differs; `viewer-shell/ui/src/73_wg_scripts.js:570`): globals are 32-bit floats of every kind
- `0x50e5a0` CompileAndRun (differs; `viewer-shell/ui/src/95_wg_play_talk.js:468`): the Runner runs the lines before a bad one
- `0x50f840` GUESS_SetActorScriptedAnimationFlag (differs; `viewer-shell/ui/src/77_wg_ai.js:1347`): held only while the group plays; the actor walks on
- `0x5175c0` projectileHit (differs; `viewer-shell/ui/src/92_wg_combat.js:1573`): mixed spell at the land
- `0x517e40` game_checkSpellResist (differs; `viewer-shell/ui/src/92_wg_combat.js:1674`): caster short of magicka
- `0x523aa0` MACT_onDeath (differs; `viewer-shell/ui/src/18_cellpreview.js:3151`): the face at death; the rest is in combat.md
- `0x524d00` GUESS_IsActorInDarkness (differs; `viewer-shell/ui/src/18_cellpreview.js:35`): no vision term: Night Eye and SetPCVisionBonus are not taken from the ambient sum
- `0x527960` fatigueUseAttack (differs; `viewer-shell/ui/src/92_wg_combat.js:235`): whole weight
- `0x5279e0` fatigueUseBlock (differs; `viewer-shell/ui/src/92_wg_combat.js:507`): whole weight
- `0x52c010` GUESS_TestActivateActorTarget (differs; `viewer-shell/ui/src/95_wg_play_menus.js:1238`): no owner's faction on a theft
- `0x52d0e0` isAffectedBySpell (differs; `viewer-shell/ui/src/92_wg_combat.js:875`): attack spells: called on the target
- `0x52d5b0` updateOffhandVisual (differs; `viewer-shell/ui/src/92_wg_combat.js:1187`): the shield in hand does not follow the stance; one flag for the fight
- `0x530a20` getActionWeightFight (differs; `viewer-shell/ui/src/95_wg_play_items.js:123`): the refusal asks nothing of fleeing; the app keeps the flee veto
- `0x535a20` GUESS_SetChaseGoalToTarget (differs; `viewer-shell/ui/src/73_wg_scripts.js:2584`): differs, no note in the ledger
- `0x538b80` CombatSession_nextActionCastWeighting (differs; `viewer-shell/ui/src/92_wg_combat.js:868`): in force is tested on the target
- `0x538f00` CombatSession_determineNextAction (differs; `viewer-shell/ui/src/92_wg_combat.js:1068`): a summoner left with its fists flees
- `0x53f120` selectDeathAnimation (not_ported; `combat.md`): no ACSC is written yet; the groups 0x1b to 0x28
- `0x547e30` GUESS_StepTowardPointWithStuckRecovery (differs; `viewer-shell/ui/src/73_wg_scripts.js:2548`): no path, turn or path node tried before a leg is given up
- `0x549b80` attackMoveStrafing (differs; `viewer-shell/ui/src/92_wg_combat.js:1131`): the target's reach, not its own
- `0x549da0` UpdateFleeMovement (differs; `viewer-shell/ui/src/92_wg_combat.js:65`): turns to the foe while standing
- `0x549fb0` selectAttackableHostile (differs; `viewer-shell/ui/src/73_wg_scripts.js:2355`): goes on past 4000
- `0x54a290` checkAttackWithWeapon (differs; `viewer-shell/ui/src/92_wg_combat.js:713`): delay reset out of reach
- `0x54ccc0` GUESS_InitNpcStatsFromRecord (differs; `viewer-shell/ui/src/95_wg_play_fight.js:784`): only a skill listed twice was compared
- `0x54d3b0` calcOverallAR (differs; `viewer-shell/src/cellviewer/commands.rs:4060`): a shield worn behind a two-hander is not counted
- `0x54d820` applyAR_0054d820 (differs; `viewer-shell/ui/src/92_wg_combat.js:1199`): taken before the floor of 1; fix 38
- `0x5557f0` game_blockCheck (differs; `viewer-shell/ui/src/92_wg_combat.js:365`): a readied spell does not stop the block
- `0x5567d0` isInAttackAnim (differs; `viewer-shell/ui/src/95_wg_play_body.js:136`): no lockpick or probe animation
- `0x556f40` combatWeaponStrike (differs; `viewer-shell/ui/src/92_wg_combat.js:492`): wear counts the critical strike
- `0x5577f0` GUESS_ApplyNonWeaponDamage (differs; `viewer-shell/ui/src/92_wg_combat.js:1844`): no knockdown or stagger from spells
- `0x557840` knockdownTestAndReportCrime (differs; `viewer-shell/ui/src/92_wg_combat.js:522`): no hit animation test
- `0x557cf0` applyHealthDamage (differs; `viewer-shell/ui/src/71_wg_walk.js:268`): Drowning Damage starts again when it has ended; the app once a second
- `0x5581b0` applyFatigueDamage (differs; `viewer-shell/ui/src/92_wg_combat.js:522`): knocks down, no stagger
- `0x5583d0` weaponConditionWear (differs; `viewer-shell/ui/src/92_wg_combat.js:1144`): counts the critical strike
- `0x558660` GUESS_ArmorStubCreature (differs; `viewer-shell/ui/src/92_wg_combat.js:224`): no least of 1
- `0x5588f0` isTargetAttackable (differs; `viewer-shell/ui/src/73_wg_scripts.js:2272`): no swimmer or flyer water tests
- `0x559120` aiActorCombat (differs; `viewer-shell/ui/src/92_wg_combat.js:698`): the choice again in the same step
- `0x55ffc0` MobileObject_enterLeaveSimulationByDistance (differs; `viewer-shell/ui/src/73_wg_scripts.js:2000`): no distance limit, max(4912, view distance); the cell half is there
- `0x561020` MobileObject_resolveCollisions (differs; `viewer-shell/ui/src/73_wg_scripts.js:2620`): one pass over all contacts; the app takes actors and walls apart
- `0x568910` playerGameInputHandler (differs; `viewer-shell/ui/src/95_wg_play.js:144`): X Turns: X still sets pace and Run; Slide keys do not turn
- `0x570a60` detectPresence (differs; `viewer-shell/ui/src/73_wg_scripts.js:873`): the app stops at 2000 units, answers for a creature or dead subject, no sneak roll for the player
- `0x5731c0` MobileProjectile_updateScenegraph (differs; `viewer-shell/ui/src/92_wg_combat.js:1372`): range
- `0x573670` standardCollision (differs; `viewer-shell/ui/src/92_wg_combat.js:1402`): not at objects
- `0x573860` MobileProjectile_onActorCollision (differs; `viewer-shell/ui/src/92_wg_combat.js:1402`): spell before the blow
- `0x574c20` onActorCollide (differs; `viewer-shell/ui/src/73_wg_scripts.js:3979`): hits bystanders
- `0x5b7330` ui_MenuContents_closeMenu (differs; `viewer-shell/ui/src/95_wg_play_items.js:166`): no victim faction on a pickpocket
- `0x5ded20` ui_showLoadingMenu (differs; `viewer-shell/ui/src/95_wg_play.js:720`): one place; the game has three
- `0x632fc0` mergeTile (differs; `viewer-shell/ui/src/95_wg_play_menus.js:100`): the app joins copies that are alike
- `0x50ba10` AddSpell (case) (differs; `73_wg_scripts.js addspell`): nothing for a spell carried
- `0x52b9d0` MACT::setupCollision (differs; `73_wg_scripts.js bodyHeight`): height without scale
- `0x45dc60` PlaceAtMe try (differs; `73_wg_scripts.js placeBlocked, placeGround`): ground ray start; triangles
- `0x4e2590` Cell::getID (differs; `viewer-shell/ui/src/95_wg_play_talk.js:159`): an unnamed exterior is its region's name (M for the app)
- `0x402b50` SetSoundBufferPosition (differs; `viewer-shell/ui/src/73_wg_scripts.js:3541`): inverse distance; the software drop not done
- `0x5b7c50` game_checkForTheftWitnesses (differs; `viewer-shell/ui/src/95_wg_play_menus.js:1490`): no owner's faction on a theft
- `0x4502a0` WeatherSnow_simulate (differs; `viewer-shell/ui/src/44_wg_precip.js:308`): the count is rounded up
- `0x4525d0`  (differs; `viewer-shell/ui/src/44_wg_precip.js:366`): 15 s more, not a new life
- `0x5511d0`  (differs; `viewer-shell/ui/src/77_wg_ai.js:1088`): no side step for a follower
- `0x5536a0` ActorCollisionResolver_WalkingVsActorWhileFollowing (not_ported; `viewer-shell/ui/src/77_wg_ai.js:1088`): no side step for a follower
- `0x513560` MagicSourceInstance_saveRecordSpecific (differs; `viewer-shell/toolscore/src/save_ess_write.rs:242`): place -1 with charge 0, chance, TNAM, +124, VNAM
- `0x56f8b0` getDetectedCount (differs; `viewer-shell/ui/src/95_wg_play.js:962`): one who notices beyond 500 units does not hide the icon
- `0x4dbbc0` Cell_findReferenceOfObjectId (differs; `viewer-shell/viewcore/src/usage.rs:126`): a chest deleted by a script in play still counts
- `0x6d3c00` NiBillboardNode_RotateToCamera (differs; `viewer-shell/ui/src/44_wg_precip.js`): mode 2 takes the camera's axes
- `0x565380` resetMobileGroundCollision (differs; `viewer-shell/ui/src/73_wg_scripts.js:1838`): fliers and swimmers put on the floor
- `0x552de0` ActorCollisionResolver_Flying (differs; `viewer-shell/ui/src/73_wg_scripts.js:1838`): only the player is put down
- `0x55aa70` MACR_getRdyWeaponAnimGroup (differs; `viewer-shell/ui/src/92_wg_combat.js:143`): an unarmed Biped uses HandToHand
- `0x55a8c0` MACR_getWeaponAttackMin (differs; `viewer-shell/ui/src/92_wg_combat.js:157`): an unarmed Biped by fMinHandToHandMult
- `0x55a950` MACR_getWeaponAttackMax (differs; `viewer-shell/ui/src/92_wg_combat.js:157`): an unarmed Biped by fMaxHandToHandMult
- `0x5357f0` AIPackageFollow_Initialize (differs; `viewer-shell/ui/src/73_wg_scripts.js:2584`): differs, no note in the ledger
- `0x534da0` AIPackageEscort_Initialize (differs; `viewer-shell/ui/src/73_wg_scripts.js:2584`): differs, no note in the ledger
- `0x535330` AIPackageEscort_Simulate (differs; `viewer-shell/ui/src/73_wg_scripts.js:2552`): differs, no note in the ledger
- `0x5340f0` AIPackageWander_Simulate (differs; `viewer-shell/ui/src/73_wg_scripts.js:2552`): differs, no note in the ledger
<!-- parity:end -->
