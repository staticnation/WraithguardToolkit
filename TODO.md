# To do

Open work only. Done items go to `CHANGELOG.md`; what a finished item taught us goes beside its code, or in
`viewer-shell/gardenfell/VENDOR.md` for the vendored crates. Decisions open work depends on: `DECISIONS.md`.
Design notes that still guide open work: `viewer-shell/GLAM-PLAN.md`, `viewer-shell/TES3CMD-REWRITE.md`,
`viewer-shell/GARDENFELL.md`, `viewer-shell/DOM-API-PLAN.md`. What is waiting to be tried on Static's setup is
not kept here, unless it is the only way an item gets closed.

## Play mode

The plan and phases: `viewer-shell/PLAY_PLAN.md`, Static's answers in its section 5. `cs-ghidra/r50_*`, `r52_*`
and `r58_menus.md` hold what the game does.

**Player body** (`95_wg_play_body.js`, `cs-ghidra/r62_first_person.md`)
- Third person: women's and beasts' own animations (`model_kfs`, `anim_pool_keys` take race and sex from the NPC
  record, not the `look` name); casts, blocks, hits, jumps, death; each attack type's own swing keys.
- First person: the real first-person skeleton, parts and `.1st` animations in place of the arms cut from the third
  person body, drawn after the water with the depth cleared.
- Inventory figure: click it to take things off, drag items onto it to wear them; a `figureFrame` test.

**Leveled spawns** (`cs-ghidra/r65_leveled_spawns.md`)
- Not yet run on the real install.
- NPCs are dressed from their leveled items by the engine's fixed pick, not by the roll; Dispose of Corpse; spawns are not
  in a saved session or read from a save.
- `17_cell.js` drops a reference's ZNAM on the way to the Preview, so "Hide ZNAM references" does nothing there.

**Movement and doors**
- To watch in Play: fatigue, which did not come back on 2026-12-22 (a Lua mod setting it every frame no longer undoes it);
  whether enemies come at the game's distance; whether bodies stay down after a door is opened.
- Swinging doors do not stop for whoever stands in the way, and NPCs do not open doors.
- Mark, Recall and the Interventions do nothing when cast. `WgPlay.goDoor` without a party is their way there (r52_services.md 6).
- Joystick bindings and mouse sensitivity are not read; the game's look speed is mouse counts x sensitivity
  (`r52_misc.md` 10).

**HUD, menus and videos**
- The compass frame has no local map and ignores an interior's north marker; the hand-to-hand icon's path is not read;
  the enchantment mark on a magic item's HUD slot is not drawn.
- The map as the game draws it (rendered local map, explored cells, notes and markers); pinning a window; the quantity
  prompt on drop; using a potion or ingredient.
- Two menus at once (`duet_plans/REVIEW.md` 17): Menu Mode opens under a video, beside the death panel and under a
  MessageBox, and one Esc can close two things.
- The credits video, and a main menu with the menu logo behind it; whether the game's volume reaches Bink's sound
  (r50 1).

**Items**
- Which copy the game's RemoveItem and a sale of part of a stack take (not read); a light's time left and a filled soul
  gem's soul (barter values lights and gems as new); a save's own conditions; Lua mods see only the copy in use.
- Scripts of carried items do not run (only a repaired one's, for `OnPCRepair`).

**Fight, magic and crime**
- Stolen goods offered to an enchanting service or taken by a pickpocket; which prison's chest holds the confiscated
  ones (`r61_stolen_goods.md`).
- Timed Fortify and Drain effects of spells and items (but Absorb's and Strength's), and the vitals an attribute raised
  by worn things would raise.
- An OpenMW save's spells, and a Morrowind save's own made spells and enchantments.
- The "always use best attack" option.
- The prison marker outside the loaded cells; Stunted Magicka in jail's recovery.
- A tool wearing one use is written twice (`REVIEW.md` 27).

**Dialogue, factions and services**
- The Spellmaking, Enchanting and Companion Share windows.
- Whether intimidate or taunt start combat on the spot.
- Whether a quest index has an entry before the journal notice shows (`r14.md` 4).
- Macros that need rank names (`%Rank`, `%PCRank`, `%NextPCRank`); rank requirements in the stats window.
- Guild commands: check in the game how one without an ID picks the faction (ours: the speaker's), the expulsion
  message, and RaiseRank and LowerRank on NPCs.
- The player's skills beyond the start form's three start at 30.
- Voice: the Intruder and Thief triggers, a head under water, voice x master volume; the head does not move its mouth
  (the engine does not send its Talk Start and Talk Stop keys).
- The player's starting topic list (`r52_dialogue.md` 6).

**Character creation**
- The birthsign's Fortify Attribute is folded into the attribute, not shown as an effect; start spells are tried in id
  order, not the file's (matters only past `iAutoPCSpellMax`).

**World and speed**
- Leveled creatures and loose leveled items are not rolled when a cell loads (`PLAY_PLAN.md` 2.12); spawn points
  show placeholder meshes.
- Scripts of cells the player has left still run every frame; Seyda Neen sends 283 MB of textures.
- The first-person frame rate's graphics side was never profiled.

## The Editor beside the Construction Set

Found in `TES Construction Set.exe` and `Morrowind.exe` in Ghidra: notes with every address in
`viewer-shell/cs-ghidra/`; how to ask it: `viewer-shell/cs-ghidra/METHOD.md`. Facts only, no code taken.

- **Ghidra notes still to act on:** notes r1-r38 are acted on, but for: torch and shield shown only
  with the off hand free (`r29.md`, once the Preview's NPCs draw weapons). r52's high-confidence findings are applied but
  for what the sections below still list, and ZNAM's default (`cs-ghidra/PLAN.md` row 13), which waits on two Ghidra
  checks: whether anything in the CS calls 0x547bb0 from a dialog, and whether Morrowind.exe's 0x4de380 reads a
  plugin's ZNAM as well as a save's.
- **Code Patch switches** (`19_wg_codepatch.js`, `cs-ghidra/r40_mcp_a.md`, `r40_mcp_b.md`), left: 119's line frequency
  (0x528f80 not read: the Preview speaks when the actor is silent); 134's NPC light pick and enchantment recharge (not
  modeled); fix 24's gap unit (its clock byte is not read: the Preview takes 6 seconds). 66 of `r40_mcp_b.md`'s
  functions read only by inference (mostly menus and the spellmaker) need a byte diff of the two exes on disk; there is
  no unpatched copy outside Ghidra.
- **Fights between actors** (`cs-ghidra/r42_fight.md`, `r48_guards.md`), left: the crimes the Preview has no layer for
  (`r48_crimes.md` 1.3: theft, pickpocket, trespass, a werewolf's transformation, a harmful spell's own crime;
  `commitCrime` takes them once something drives them); the arrest outside Play (no window there, so it counts as
  dismissed and the guard attacks); the sneak roll in the combat's target choice (`r50_stealth.md` 6: how often the game
  asks is not read). From a Morrowind save, the cells and references the save changed are not read.
- **The CS's Object Window** (`cs-ghidra/r52_cs.md`, `r49_cs_compare.md` 4). For the Editor to do:
  - Leveled lists (r52 1): the CS's flags test (bit 3) before a list is sorted, whose meaning is not read.
  - **Decision (Static):** a file dropped from outside `Data Files\Meshes\` makes nothing, as in the CS (a mod
    manager's or OpenMW's data folder included): say if those should still make a record.
  - The reports (r49 4.1), not in the Editor: Exterior Doors (exterior DOOR references with no load door), Interior
    Doors (interiors with no load door), no North Marker, Dialogue Conflicts (a topic whose ID is also an object's),
    Cells with Bad Land (edge heights that do not match a neighbour's).
  - The CS's Count column (r52 6) is a use count, not only placed references: it also counts leveled list entries and
    the items and spells of placed containers, NPCs and creatures. Needs viewcore's World to hold the leveled entries,
    base inventories and spells, and `placed_counts` (`src/cellviewer/commands/editor.rs`) to add them.
- **The CS's text tables** (`cs-ghidra/r59_text_tables.md`; `editcore/src/texttables.rs`): the Hint Guide (0x44b870,
  its format is not read).

## Security

- **The Windows builds are not signed.** The WebView2 pin does nothing until `WEBVIEW2_FIXED_SHA256` is set.
  The release checksums and `--locked` are untested until a tag.
- **innerHTML** (`DOM-API-PLAN.md`), left as literals for now: Land's texture tip card, the Load order hint and clears,
  Workflow's "Reading..." and "Searching every record..." lines and its search shell. The tests do not drive the Load
  order page after a successful MOMW (non-plain) sort.
- **The Lua worker** has no memory limit of its own: with LuaJIT's compiler on, a compiled loop runs until the
  15 s deadline or the 2 GB cap; on macOS the cap does not hold mmap.

## Lua API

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
- **OpenMW Lua mods in Play**, what is left, by what it unlocks: `viewer-shell/PLAY_LUA.md`. **MWSE in Play** is not
  started: the same file says what it would take, for Static to decide.
- **Each new OpenMW release:** its engine handlers and built-in events (`luacore::api`). When 0.52 is released:
  its `API_REVISION` (166 is RC1's) and its pages. Check with
  `WG_OPENMW_RESOURCES=<resources> cargo test -p luacore an_install -- --nocapture`.

## Creature animation (Preview)

- A filled bone (a base key for a bone the creature's `.kf` leaves out): vanilla leaves such a bone undriven
  (`cs-ghidra/r19.md`), Wraithguard fills it from the base as OpenMW does. A vanilla switch, if wanted.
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

## Scripts against the game (`cs-ghidra/r43_script.md` 5)

- Left of F-03 to F-05: PositionCell into another interior takes the object out of the
  scene only (the Preview shows one cell); an exterior's grid square picking the cell is not modeled; SkipAnim (one frame
  a call, as the game) holds only an actor drawn from its animation pool (the game holds any animated reference for
  that frame, `r52_anim.md` 6).
- Attributes and skills of the player outside a save, and creatures' 27 skills: the Preview has no values for them
  (stand-ins and 0, logged). Auto-calculated NPCs have theirs; the spells the game picks for them (0x4d78f0) are not
  given.

## Animation against the game (`cs-ghidra/r44_anim.md`, ranked at its end)

- From `cs-ghidra/r52_anim.md`: `WgAI.arrived` (the game's arrival test) is not wired into 73_wg_scripts.js `go`. The draw (Equip Start to Stop) still plays at 1: which rate
  the game has then is not read. A creature's arrival (distance less half its bound height) is not modeled.
- Idles: IdleSneak is never chosen because nothing sets an actor's sneak (ForceSneak is not run); IdleStorm is picked
  by nothing read.
- Head tracking: the Code Patch's fix 30 constants are the ranged aim pitch over the spine (crossbow, bow, thrown),
  which the Preview does not pose: r52_anim 5 has the split. The order of the head's two turns is M (the Preview's
  kept).
- Text keys: `anim.rs` `released_at` and `bad_notes` are not used yet by playback or Verify; a creature attack's
  release keys were not read. The blink: +0x300 / +0x304 are the head mesh's "Blink Start" / "Blink Stop" text keys and
  +0x2f8 / +0x2fc "Talk Start" / "Talk Stop" (r47 3, `setHead` 0x4704b0): `WgBlink` should read those keys from the
  head mesh; the lip-sync level (+0x2ec) driving the talk morph is not modeled.

## Cells against the game (`cs-ghidra/r44_cells.md`, ranked at its end)

- Streaming: the game also keeps 25 exterior and 5 interior cells cached and evicts the oldest only when full; the
  Preview's cell cache does not copy that. The retail INI raises them to 32 and 10 (`r58_open.md` 31).

## Magic and the player against the game (`cs-ghidra/r45_magic.md` section 6, `r52_magic.md`)

- Effects not modeled, by value: Cure Corprus (no Corprus effect; its worsening every 24 hours is r52_magic's). The
  model fade of Invisibility and Chameleon is not drawn (`WgMagic.alpha` has the numbers). Invisibility ending on a
  pick or probe, an enchanted item's cast, alchemy, repair and recharge (`r52_followups.md` 4: the Preview has none of
  these actions), and Levitate refused while levitation is disabled (the Preview has no DisableLevitation switch).
  Lock and Open (`r52_followups.md` 3) do not look at a reference's owner, so Open's trespass is not filed, and any
  non-actor counts as a door or container.
  A script's `Cast`/`ExplodeSpell` still
  works out only Burden, Feather and Fortify/Drain Strength (`spell_effects` sends no others).
- Reflect and Spell Absorption do not turn away Burden, Feather and the Strength effects (`73_wg_scripts.js`
  `castSpell`; `cs-ghidra/r58_open.md` 3). Chameleon's alpha limits, 0.25 and the player's 0.75 (7).
- Formulas read and not in the Preview (`r52_magic.md`; Light and Night Eye: `r46_todo.md` 6): Soultrap's gem choice;
  Vampirism's head; Sun Damage's scale (the Preview has no soul gems or vampires).
- The player: a jump's fatigue is taken in Play only (outside it the Fatigue slider has no maximum); the Acrobatics uses
  are not counted. A knockdown from a fall is only reported. NPCs neither jump nor take fall damage.

## Decomp coverage next (`cs-ghidra/r42_game.md`, `r45_classes.md`)

- Classes: what `r46_classes.md` section 4 lists as not done (some vtable slots at low confidence, the package
  vtables' slots 1-3, the NPC and Creature instance interfaces, Reference's slot 5-10 overrides).
- MWSE's names (`cs-ghidra/r47_ida_names.md`): create functions at the 33 MWSE addresses Ghidra has none for.
- Check: r39_spells.md's "NPC_ record +0xdc list = spells" against r46_classes.md (vtable slot 55, +0xdc, is the AI
  package list; the spell list is slot 54): r39 likely meant a field offset. The 34 low-confidence vtable slots left uncreated.
- Still thin: the script engine's helpers, sky and weather particles, the NetImmerse renderer (0x6c-0x6f), the UI
  (0x58-0x63).

## Sky and weather in the Preview (`cs-ghidra/r43_sky.md`, ranked at its end)

- Moons (`cs-ghidra/r52_sky.md` 1-2): the arc's frame (the game
  turns progress x 180 about X, then Axis Offset about Z; the moon node's start is not read, so the Preview keeps its
  arc from the east), which angle key is which field (M), and the moon-phase script functions.
- Rain and storms (r52_sky 3-6): the rain's tilt is taken as downwind (the note's sign depends on the matrix convention). Blight's disease roll
  lands on the player, whom the Preview does not simulate.
- The glare occlusion's ray does not test the land.
- Snow (r52_sky 8): the game spawns its own flakes by Max Snowflakes and Snow Threshold (alpha (w - T)/(1 - T), Snow
  Gravity Scale, kill heights); the Preview runs snow.nif's particle systems. Needs the snow keys in viewcore's
  `weather.rs` and a flake pool.
- Clouds: where the game's incoming layer starts its scroll when a change begins was not read; the Preview starts it
  where the current layer stands (M).

## Scripts in the scene (`73_wg_scripts.js`)

- AI, wander (`cs-ghidra/r58_open.md` 10): six path failures in a row drop the grid for that actor; the Preview keeps trying.
- An arrow with a cast-on-strike enchantment should also go off where it meets the water, area and all
  (`cs-ghidra/r58_open.md` 16).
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
  (`cs-ghidra/r8.md`, `r9.md`, `r16.md` 1a): the disposition is the record's byte only (the actor's running modifier
  and the player's race, Personality, faction, bounty, disease and drawn-weapon terms need a player the Preview lacks,
  and SetDisposition/ModDisposition are not run); crimes only as the player's Attack and Killing (`r48_crimes.md`); no werewolf actors (the guard rule reads
  PCKnownWerewolf only); actors keep room by a fixed radius, not collision. Pace: nothing sets an actor's sneak
  (ForceSneak is not run), and a flyer moves at its fly pace along the path grid, not in the air. Hello voice: the
  INFO's six condition slots and the player's factions are not evaluated (no dialogue state), and it needs the Editor
  open on an OpenMW setup.
- MWScript: GetEffect does not see worn constant-effect enchantments, potions or instant effects (`WgMagic.has`
  adds the running magic effects).
- Combat against the exe (`cs-ghidra/r52_misc.md` 1, 2, 4), in `92_wg_combat.js`, smaller: the target choice starts at 4000 units
  and rolls the sneak check for a hidden player every step (`73_wg_scripts.js` / `77_wg_ai.js`).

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
- The 40 corpus meshes at NIF 4.0.0.0 (patch 0028): the game reads 4.0.0.0 to 4.0.0.2 alike (`cs-ghidra/r19.md`);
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
