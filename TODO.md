# To do

Open work only. Done items go to `CHANGELOG.md`; what a finished item taught us goes beside its code, or in
`viewer-shell/gardenfell/VENDOR.md` for the vendored crates. Decisions open work depends on: `DECISIONS.md`.
Design notes that still guide open work: `viewer-shell/GLAM-PLAN.md`, `viewer-shell/TES3CMD-REWRITE.md`,
`viewer-shell/GARDENFELL.md`, `viewer-shell/DOM-API-PLAN.md`. What is waiting to be tried on Static's setup is
not kept here, unless it is the only way an item gets closed.

## The Editor beside the Construction Set

Found in `TES Construction Set.exe` and `Morrowind.exe` in Ghidra: notes with every address in
`viewer-shell/cs-ghidra/`; how to ask it: `viewer-shell/cs-ghidra/METHOD.md`. Facts only, no code taken.

- **Load checks left:** a weapon type above 13 (the CS forces it to 0) fails the plugin's load, since the `tes3`
  crate's list ends at 13: reading it needs a crate change. An NPC placed twice: rule not confirmed. A constant
  effect with no magnitude or duration, which the CS forces to 1: not checked.
- **Saving:** a deleted record keeps its body (the CS writes a stub). A stub would lose the body of a record
  deleted and undeleted before saving, so it waits on keeping that body somewhere else.
- **Path grid:** its "Fix invalid points" (`q7_pathgrid_keys.md`): an exterior point under the land goes to land
  + 5 (the Editor's margin is 16); an interior point under water, a duplicate and an unlinked one are removed.
- **Object Window:** its split damage columns (`q2_q7_limits.md`).
- **Script compiler, still to compare:** each function's arguments and flags (the CS's table at
  0x560b98-0x560daf), the keywords below 0x1000, the error messages; the rest of its 147 messages' per-function
  checks (an id of the right type, a direction, an axis); a variable where the CS wants a literal.
- **CSSE** (`subset sort\MWSE-master\CSSE`, MIT, facts only):
  - Needs the engine: a deleted flag on `editTopic`'s responses (to mark them red), a plugin's master flag
    (masters are told by extension now), new responses in the dialogue lists.
  - The render window's "CTRL+Wheel to move pivot" hint (`02_body.html` `vp.orbit_*2`) is wrong with the Editor
    on, where Ctrl+wheel steps the snap.
  - Ctrl+Alt+N: on some Windows layouts AltGr is Ctrl+Alt.
  - Placing and pasting snap only x and y (`50_wg_editor_place.js`).
  - Not done: the Quick Menu's hide water, align, randomize turns and scale, test from the camera; QuickStart
    keeping the data files; a dark theme; icon overrides; F1 Use Report; Ctrl+F2 to a door's marker. Its field
    of view (53.13) and the Editor's (48 degrees vertical) may not be the same measure.
- **Render window:** copy and paste take one object (a Ctrl+click group is not copied whole). The right-drag
  turn (objects, and the path grid mode's right-click add) is tested in the page tests only, not with a mouse.
- **The CS's Preferences** not in the Editor: movement and camera speeds, view distance, autosave every so many
  minutes to `AutoSave.bak`.
- **`tests/boot.js`** is not run here (no `wg-view-serve`): CI runs it.

## Security

- **The Windows builds are not signed.** The WebView2 pin does nothing until `WEBVIEW2_FIXED_SHA256` is set; the
  checksums and `--locked` are untested until a tag.
- **The innerHTML lint's 153 known places** (`ui/tests/html_sinks.baseline.json`) were read as escaped, not
  proven: convert them a view at a time (`viewer-shell/DOM-API-PLAN.md`). `npm run taint` reaches 10 of them.
  - The build summary (`50_wg_editor_build.js` `drawBuild`) is built by `WgUI.sectionsHtml`, which other views
    use: convert it with them.
  - `moreHtml` (`50_wg_editor_objects.js`) stays for the Dialogue topics list until that list is built with calls.
  - Not driven by the tests: the Load order page after a successful MOMW (non-plain) sort.
  - Left as literals for now: Land's texture tip card, the Load order hint and clears, Workflow's "Reading..."
    and "Searching every record..." lines and its search shell.
- **The Lua worker** has no memory limit of its own: with LuaJIT's compiler on, a compiled loop runs until the
  15 s deadline or the 2 GB cap; on macOS the cap does not hold mmap. The cap's Windows half has not been run.

## Lua API

- **OpenMW:** real behavior for what is only answered by type: 39 module calls in a global script's packages
  (`WG_API_REPORT=1 cargo test -p viewcore every_documented`), then the type tables (`types.Actor`, `NPC`,
  `Item`..., 220 calls) and the player-only packages (`self`, `nearby`, `camera`, `input`, `ui`, `ambient`),
  which the test does not count yet.
- **MWSE:** more of `tes3` on the scene (`tes3.getObject` for every record, `createReference`, `getCell`,
  inventories, mobiles' stats) and the events the Preview could make (`keyDown`, `uiActivated`,
  `combatStarted`). MWSE in the Preview runs main.lua's events, timers, config and core calls only. Re-run
  `tools/mwse_api_surface.py` on a newer MWSE.
- **Each new OpenMW release:** its engine handlers and built-in events (`luacore::api`). When 0.52 is released:
  its `API_REVISION` (166 is RC1's) and its pages. Check with
  `WG_OPENMW_RESOURCES=<resources> cargo test -p luacore an_install -- --nocapture`.

## Creature animation (Preview)

- The `xbase_anim` file is hard-coded (also in `viewcore::npc`); OpenMW takes it from `settings.cfg`
  `[Models] xbaseanim`/`xbaseanimkf`.
- A creature's collision hull (`gardenfell-world` `kf_beside`) is posed from its own `.kf` while its picture uses
  the base's idle: the same pose should build both.
- A creature `.kf` that keys a few bones of a group the base also keys should get the base's keys for the rest
  (OpenMW blends by node).
- Walk velocity: OpenMW takes it between the last `Loop Start`/`Start` and `Loop Stop`/`Stop` keys,
  interpolated; ours uses the translation keys inside that window.
- Not tried on real data: a Dremora's, a spider's, the magic archer daedra's `.kf`
  (`cargo run --example kfdump` in `gardenfell-nif` shows a `.kf`'s root and keys).

## Merge Lands

- Speed: a Verbose run of Static's real order (619 plugins: 4.4 s between "declaring" and "wrote") says whether
  that time is the disk or the encoding. Benchmark:
  `cargo test --release -p landcore --test merge_cases -- --ignored --nocapture big_order`.
- If the plugin read is still a large share (`tests/probe_land_read.rs`): keep each plugin's `LAND`/`LTEX` on
  disk, and ask the scan cache whether a plugin has terrain (needs a cache crate both can use).
- The real order through this build (the terrain audit's 74 decoded inputs are done).
- The existing-seams repair (`--merge-repair-seams`, gap 24): no gap above 24 is shown safe. Three borders stay
  open on the audit's order, each a corner vertex the cells outside the merge disagree on ((13,-30)/(14,-30),
  (-116,12)/(-115,12), (-12,-15)/(-11,-15)); closing them means moving terrain outside the merge.
- Memory, if a bigger order needs it: 451 MB peak on `big_order`, mostly what is read; a merged cell's heights
  are still `i32`.

## The viewer

- Orbit navigation: wants polish; the renderer's mouse handling has no page test.
- Scripted actors glide (`18_cellpreview.js` `previewMoveRef`); not carried between rebuilds: a carried torch's
  light and flame, and a static or activator a script moves.
- The Preview on a weak GPU: the "reflection: objects" and "objects" passes each on and off, on an Intel UHD;
  the Report's split of the OpenMW Lua round trip on Static's install.

## Opening a big install

Measured on 621 plugins: read 5 s, parse 8.7 s, merge loop 40-47 s (exteriors 26-31 s).

- Exteriors (history about a third, the rest per-reference bookkeeping).
- A cache of the merged world only if that is not enough.

## The Editor

- A mask for landscape texture painting and vertex color: an area the brushes (`72_wg_landbrush.js`) paint
  inside, or are kept out of.
- Phase 2b check: `WG_Move_B.esp` moves a rock, `WG_Move_C.esp` edits its scale at home; load both in the CS.
  If the rock stands where B moved it, Gardenfell patch 0023 and the Editor's rule turn round together
  (`tests/fixtures/move_cases.json`).
- Phase 2c: the viewer's own scene keys (`17_cell.js` lowercases the name, the others do not): fold onto
  `CellKey.doorKey` if one shows a case bug.
- Verify's game settings: time Verify again on the real order.

## Scripts in the scene (`73_wg_scripts.js`)

- OpenMW Lua: run the Scripts again and see which of fresh-loot, MRF, PerfectPlacement, steelfist, SBMR,
  BetterArmorTraining, UIToolkit tooltips and go-home still fail, and where.
- OpenMW Lua left out: the camera, input bindings, console and HUD built-ins; `openmw.animation` crossfades;
  `addVfx` is not drawn.
- MWSE-Lua for Morrowind.ini and MO2 setups: `mwse.*`, `tes3.*`, `event.register` on the same scene layer. Not
  started.
- AI (`77_wg_ai.js`): an actor that is not live waits for the scene to be redrawn; fleeing, greeting and keeping
  room are approximations (no disposition, greeting voice or actor collision).
- MWScript not run: a spell's effects (GetEffect); combat has no weapons, armor or fatigue.

## MWScript compiler

- **Wait for G7:** his compiler goes into the tes3 crate; then drop our MWEdit port (`editcore::mwscript`) after
  running both on `MwEditScriptTest.esp`.
- Mark the scripts a patch recompiled; never recompile one it did not change.
- Tests: TESCS resolves an id against every script's locals first (`GetSoundPlaying "Drink"` vs `bittercup`'s
  `drink`); a comma in the wrong place breaks silently. Both can be read in Ghidra (expression compiler,
  0x55fb60).
- Checker warnings (morromod.htm): `set x to x + 1` without parentheses; a local another script declares but
  this one does not; `SetHealth`/`Mod*` on a remote variable or missing `mycompanion.`;
  `StopScript ItsOwnName`; `RemoteLocalVar` in targeted scripts, region names with `PositionCell`, anything under
  `Choice` in a result.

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
- Send Robin `subset sort\Gardenfell-offering-2026-10-19.zip` (0001-0014), and 0024 with the next offering. His
  `fixture/` stays out of the repo.
- `gardenfell-g7`'s differential tests: ARMO, CLOT, BOOK, ALCH, APPA, INGR, CONT, LOCK, PROB, REPA have no fixture.
- The text delta after Robin's string audit, and the rebase onto his release after that.

## Meshes and distant view

- "Optimize draw order": compare with G7's Blender exporter on the same mesh.
- 40 corpus meshes are NIF 4.0.0.0: what the game and OpenMW do with them; read them if they load.
- Check meshes' guess repair (`dbs_meatstick.nif`'s two "Emitter" roots) against OpenMW and the game.
- From MGE XE: VRAM streaming with eviction, a frame-budgeted upload pump, terrain horizon culling, static
  texture atlases, building classification.

## Controllers

- D-pad focus navigation for the menus; move the real pointer where the system allows (Tauri
  `set_cursor_position`).

## After 5.0

- Translations, once everything is in: the page's string tables from `locale/`'s `.po` files, and its strings
  in the same `.pot`.
- Android and iOS: first an audit of the desktop assumptions (spawned processes, file paths and `openmw.cfg`
  locations, window management, hover-only controls, gamepad and keyboard), then CI builds and a device test.
- An installer.
- Lint on the scan cache.
- First person: encumbrance from what the body wears rather than a slider.
- glam (`viewer-shell/GLAM-PLAN.md`): the NIF transform pipeline, with tests against the current code first.
