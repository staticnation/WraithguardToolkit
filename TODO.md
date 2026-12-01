# To do

Open work only. Done items go to `CHANGELOG.md`; what a finished item taught us goes beside its code, or in
`viewer-shell/gardenfell/VENDOR.md` for the vendored crates. Decisions open work depends on: `DECISIONS.md`.
Design notes that still guide open work: `viewer-shell/GLAM-PLAN.md`, `viewer-shell/TES3CMD-REWRITE.md`,
`viewer-shell/GARDENFELL.md`, `viewer-shell/DOM-API-PLAN.md`. What is waiting to be tried on Static's setup is
not kept here, unless it is the only way an item gets closed.

## The Editor beside the Construction Set

Found in `TES Construction Set.exe` and `Morrowind.exe` in Ghidra: notes with every address in
`viewer-shell/cs-ghidra/`; how to ask it: `viewer-shell/cs-ghidra/METHOD.md`. Facts only, no code taken.

- **CSSE** (`subset sort\MWSE-master\CSSE`, MIT, facts only):
  - Not done: QuickStart keeping the data files; icon overrides (icons load through the engine's data-files lookup
    via `loadTexture('icons\\...')`; a replacement folder needs a new layer there, no seam in the page).
- **Mouse checks not done here:** the right-drag turn, the path grid mode's right-click add, and the camera speed
  multipliers are tested in the page tests only.
- **`tests/boot.js`** is not run here (no `wg-view-serve`): CI runs it.

## Security

- **The Windows builds are not signed.** The WebView2 pin does nothing until `WEBVIEW2_FIXED_SHA256` is set; the
  checksums and `--locked` are untested until a tag.
- **The innerHTML lint's 150 known places** (`ui/tests/html_sinks.baseline.json`) were read as escaped, not
  proven: convert them a view at a time (`viewer-shell/DOM-API-PLAN.md`). `npm run taint` reaches 8 of them (146 distinct lines).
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

- A female NPC keeps `xbase_anim` unless `settings.cfg` names `xbaseanimfemale` (OpenMW's default is
  `xbase_anim_female.nif`): decide whether to follow OpenMW's default where that file exists.
- A filled bone (a base key for a bone the creature's `.kf` leaves out) plays on the creature's window length.
- Walk velocity: OpenMW takes it between the last `Loop Start`/`Start` and `Loop Stop`/`Stop` keys,
  interpolated; ours uses the translation keys inside that window.
- The game computes no walk speed from the `.kf` (`cs-ghidra/r6.md` 3): it moves Bip01's or Root Bone's
  horizontal keys onto its own track and takes speed from stats and the walk-speed settings, so the Preview's
  OpenMW-style measure follows OpenMW, not vanilla.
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

- Confirm Phase 2b in the CS: load `WG_Move_B.esp` and `WG_Move_C.esp`; the rock should stand in B's cell with
  C's scale (DECISIONS.md). A field C's record leaves out (a scale of 1)
  reads as its default, not B's.
- Verify's game settings: time Verify again on the real order.

## Scripts in the scene (`73_wg_scripts.js`)

- OpenMW Lua: run the Scripts again and see which of fresh-loot, MRF, PerfectPlacement, steelfist, SBMR,
  BetterArmorTraining, UIToolkit tooltips and go-home still fail, and where.
- OpenMW Lua left out: the camera, input bindings, console and HUD built-ins; `openmw.animation` crossfades;
  `addVfx` is not drawn.
- MWSE-Lua for Morrowind.ini and MO2 setups: `mwse.*`, `tes3.*`, `event.register` on the same scene layer. Not
  started.
- AI (`77_wg_ai.js`): an actor that is not live waits for the scene to be redrawn. Left of the exe's rules
  (`cs-ghidra/r8.md`, `r9.md`): no disposition unless the NPC record has one (else the Hello filter skips it),
  no player invisibility/Chameleon, crime or werewolves, no fight start by proximity, actors keep room by a
  fixed radius, not collision. Pace: the race-weight divisor of the NPC walk (`r9.md` 1, medium-low
  confidence), sneaking, Swift Swim, flying and the over-encumbered stop are not applied, and the Preview has
  no item weights, so there is no encumbrance factor. Hello voice: the INFO's six condition slots and the
  player's factions are not evaluated (no dialogue state), and it needs the Editor open on an OpenMW setup.
- Preview head tracking: the Preview does not turn NPC heads at all. Rules from `cs-ghidra/r9.md` 3: any actor
  with a head controller looks at the nearest other actor within 400 units (x 0.5 when the player's cell is an
  interior without "behave like exterior"; exteriors unconfirmed, assume 400), scaled by the target/self scale
  ratio, in front only (dot(forward, self - target) <= 0) and within |sin yaw| <= 0.7 or |sin pitch| <= 0.9;
  output yaw = -sin(yaw) clamped to +/-0.6 and pitch = -sin(pitch) clamped to +/-0.8 (sine units, how the
  animation consumes them not traced); skip invisible targets and Chameleon >= 75.
- MWScript not run: a spell's effects (GetEffect); combat has no weapons, armor or fatigue.

## MWScript compiler

- **Wait for G7:** his compiler goes into the tes3 crate; then drop our MWEdit port (`editcore::mwscript`) after
  running both on `MwEditScriptTest.esp`.
- Mark the scripts a patch recompiled; never recompile one it did not change.
- Checker warnings (morromod.htm; the page itself was not read): `SetHealth`/`Mod*` on a remote reference or a
  missing `mycompanion.`; `RemoteLocalVar` in targeted scripts; a region name given to `PositionCell` (needs the
  cell and region lists); a function under `Choice` in a result (the checker sees script text, not results). Their
  exact rules were not found. (`set x to x + 1` without parentheses compiles to the same bytes as with them.)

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
- The 40 corpus meshes at NIF 4.0.0.0: the game loads them (its range is 3.3.0.4 through 4.0.0.2) and the
  reader now reads 4.0.0.0 and 4.0.0.1 as 4.0.0.2 (patch 0028). Left: run Check meshes on the corpus to see
  all 40 read, and what OpenMW does with 4.0.0.0 (its source is not in the container).
- Check meshes' guess repair (`dbs_meatstick.nif`'s two "Emitter" roots): the game loads the original and
  attaches only the first root, and the report now says so, keeping every root. Left: see the mesh in OpenMW
  before and after; the first root's guess is the one that decides what the game shows.
- From MGE XE: VRAM streaming with eviction, a frame-budgeted upload pump, terrain horizon culling, static
  texture atlases, building classification.

## Controllers

- Try the menus' D-pad navigation (`49_wg_gamepad.js` `navScope`) with a real pad: tested in the page tests only.

## After 5.0

- Translations, once everything is in: the page's string tables from `locale/`'s `.po` files, and its strings
  in the same `.pot`.
- Android and iOS: first an audit of the desktop assumptions (spawned processes, file paths and `openmw.cfg`
  locations, window management, hover-only controls, gamepad and keyboard), then CI builds and a device test.
- An installer.
- Lint on the scan cache.
- First person: encumbrance from what the body wears rather than a slider.
- glam (`viewer-shell/GLAM-PLAN.md`): the NIF transform pipeline, with tests against the current code first.
