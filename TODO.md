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
  - Not done: icon overrides (icons load through the engine's data-files lookup
    via `loadTexture('icons\\...')`; a replacement folder needs a new layer there, no seam in the page). The game's
    order (`cs-ghidra/r19.md`): archives first, a loose file only if newer than the BSA, `.dds` tried before
    `.tga`/`.bmp`, then `Icons\Default Icon.tga`.
- **Ghidra notes still to act on:** notes r1-r38 are acted on, but for: the Script Edit notes r37.md 1 left (RaiseRank / LowerRank not saved, GetWeaponType of a lockpick,
  GetLevel's lock level), and GetSpellEffects counting a spell only while it is in force; torch and shield shown only
  with the off hand free (`r29.md`, once the Preview's NPCs draw weapons); an "off" sort group keeps tree order only
  within a texture batch (`r37.md` 4 gives the change), and NoSorter shapes draw after the solids, not among them in
  tree order (`r28.md`).
- **Arena fights in the Preview** (`cs-ghidra/r38.md`, `r39_*.md`, `r40_combat.md`): melee, bows, spells, wear,
  strafing, draw and sheathe are in; StopCombat ends the actor's and its target's ally groups and a hit makes the two
  groups hostile (followers and the one followed; the player's friendly-fire count and OnPCHitMe are not modeled); the
  target pick gives the player the fCombatDistance bonus; resistances, Absorb (Health, Magicka, Fatigue) and the heal and
  buff choice are in. Next: the arrow lead (`r40_combat.md` 3); the heal choice's cures, potions, summons and bound items
  (2.1-2.6); Absorb Attribute and Skill; NPC-vs-NPC fight
  start; OnMurder/OnKnockout flags (r39_settle 7); the constant enchantments' other effects (only their resistances
  are modeled).
- **Code Patch switches** (`19_wg_codepatch.js`, `cs-ghidra/r40_mcp_a.md`, `r40_mcp_b.md`): fixes 20, 40, 73, 95, 132,
  143, 164, 175 and 190 have a switch, off by default. Candidates once the Preview models them: 134 (flee distance, AIActivate
  ends), 119 (creatures' attack voice), 96 (reach clamp), 24 (NPC potion cooldown), 192 (area spells hit the knocked
  down). Later, as an option the user switches on, not a default: set the
  switches from the Code Patch's own record of what it applied (`viewcore::mge::mcp_features`, already read for the
  connect log), never from the exe's bytes (every set of fixes makes a different exe). `r40_mcp_b.md` read about 88 of
  its 158 functions by inference only; `r40_mcp_c.md` read 22 of them byte by byte (none Preview-relevant). The other 66
  (mostly menus and the spellmaker) need a byte diff of the two exes on disk; there is no unpatched copy outside Ghidra.
- **Initially disabled references** (`cs-ghidra/r41_cs.md` 4): read, written back and hidden in the Preview (Gardenfell
  patches 0035, 0036; a Scene switch). The Editor's own reference list does not mark them yet.
- **Fights between actors** (`cs-ghidra/r42_fight.md`): the 1 s look, joining an ally's fight, flee against the weapon and
  spell scores and the 3 s pulse are in. Left: the guards' exact rules and the bounty path (1.4), a bystander moving
  away from a fight within 640 (mode 4), the werewolf-player flee rule, a hunted actor with no foe fleeing the player
  (2.4 c), and the pulse's situational buffs (Levitate, Sanctuary, Shield, Chameleon, Invisibility: r40_combat.md 2.4).
- **The CS's Object Window and Use Info** (`r42_cs.md`): drag from the Object Window, Use Info, file-drop-to-create and
  the report lists are not in the Editor; check its REGN writer against DELE first and the 33-byte SNAM; check that
  rename in place makes a copy.
- **The CS's cell writers** (`r41_cs.md` 3): a cell loaded from a file is written with header flags 0, a DELE after
  NAME when deleted, and only its modified references; check `plugin.rs`'s cell path against that.
- **The CS's text tables** (`r40_cs.md` 3): Tools-menu import and export of record text tables has no counterpart in
  the Editor.
- **Ghidra names**: the r39 and r40 passes are applied (`cs-ghidra/names.tsv`). Left: the r39 plate comments
  (`r39_plates.tsv`; the comment tools were not reachable), and the CS's object window, cell view, Land, PGRD,
  Creature, Region and Birthsign loaders (`r40_cs.md` 2).

## Security

- **The Windows builds are not signed.** The WebView2 pin does nothing until `WEBVIEW2_FIXED_SHA256` is set; the
  checksums and `--locked` are untested until a tag.
- **The innerHTML lint's 4 known places** are our own fixed text (`61_wg_tools.js` 2, `64_wg_setup.js`,
  `66_wg_rulemaker.js`); the DOM API plan is done. One place is marked `html-ok` on purpose (the Lua chart's
  Mermaid SVG, D11).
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
- The real order through this build (the terrain audit's 74 decoded inputs are done).
- The existing-seams repair (`--merge-repair-seams`, gap 24): no gap above 24 is shown safe. Three borders stay
  open on the audit's order, each a corner vertex the cells outside the merge disagree on ((13,-30)/(14,-30),
  (-116,12)/(-115,12), (-12,-15)/(-11,-15)); closing them means moving terrain outside the merge.
- Memory, if a bigger order needs it: 451 MB peak on `big_order`, mostly what is read; a merged cell's heights
  are still `i32`.

## The viewer

- Orbit navigation: polish it; add a page test for the renderer's mouse handling.
- The Preview on a weak GPU: the "reflection: objects" and "objects" passes each on and off, on an Intel UHD;
  the Report's split of the OpenMW Lua round trip on Static's install.

## Opening a big install

Measured on 621 plugins: read 5 s, parse 8.7 s, merge loop 40-47 s (exteriors 26-31 s).

- Exteriors (history about a third, the rest per-reference bookkeeping).
- A cache of the merged world only if that is not enough.

## The Editor

- Verify's game settings: time Verify again on the real order.

## Scripts against the game (`cs-ghidra/r43_script.md` 5)

- Left from the ranked list: GetStartingPos/Angle following
  Position and SetPos; ChangeWeather per region (the 0-9 range and ForceWeather's warning are in); global scripts' 3D sounds silent, loop sounds only within 2048, the VP forms'
  pitch; GetLevel
  (the engine does not send it yet); the attribute, skill and effect-slot families (177 opcodes, one formula each).

## Animation against the game (`cs-ghidra/r44_anim.md`, ranked at its end)

- Playback rate: the game's locomotion rate is speed / a per-direction reference speed x the actor's scale, clamped to
  0..10, x 0.75 when strafing, with followers easing toward the leader's between 200 and 600 units; weapon groups have a
  rate of their own. The Preview's `playRate` derives the rate from the clip's own speed instead (what writes the
  game's reference speeds is not found yet).
- Idles: the stance, sneak, swim, spell and crossbow idles (ChooseIdleGroup's order); the wander idle rolled once per
  AI tick.
- Head tracking: the game's candidates (dead, dying, unable to act and paralysed left out); the Preview's 0.2 s ease is
  its own.
- Text keys per group kind and where a slot is released; the eye blink (2-5 s); check npc.rs picks base_animKnA for
  Argonian and Khajiit NPCs.

## Cells against the game (`cs-ghidra/r44_cells.md`, ranked at its end)

- Land textures: same plugin only, as the game (Gardenfell patch 0037, `r45_ltex.md`). Left: count on the real masters
  how many Tribunal and Bloodmoon tiles change (the masters were not reachable from the session); the Editor's own
  land saving should write the LTEX its land uses, before the LAND, numbered from 0, as the CS does.
- A replaced reference is found only within the cell being loaded (the Preview resolves by plugin id world-wide).
- XSCL rounded to two decimals and clamped to 0.5-2.0 (the Preview's raw reader does neither).
- Streaming: a fixed 3x3 recentred 1024 units into a neighbor, plus the outer ring's cells within 2048 of the centre
  cell's edge (the Preview uses a radius setting).
- Interior water: a cell behaving like an exterior gets no WHGT water height; INTV and WHGT, the last read wins.

## Magic and the player against the game (`cs-ghidra/r45_magic.md`, section 6)

- Effects not modeled, by value: Cure Common Disease, Cure Blight and Remove Curse (list removals by spell type, as
  Dispel); Chameleon, Invisibility and Sanctuary as effects (the Preview has only switches); Summons (GMST creature ids)
  and Bound items (refused for a beast race's helm and boots); Command, Charm, Paralyze, Silence; Levitate, Water Walking,
  Slow Fall and Jump. Unread in the game: Light's radius, Night Eye, Calm/Frenzy/Demoralize/Rally's writes, Turn Undead,
  Soultrap, Corprus, Vampirism, Sun Damage.
- The player: walk, run, jump and fall formulas are read (section 5); the Preview's player has no body. The jump's
  gravity term G is unresolved.

## Decomp coverage next (`cs-ghidra/r42_game.md`, `r45_classes.md`)

- Classes: the record vtable's slots 11-81 (most unread); the actor magic list, AI planner, animation controller and
  inventory manager past their constructors; the record loaders in slot 1 that Ghidra has no function for (Weapon's
  0x4f2190 and the like) to be made functions and named.
- MWSE's names (`cs-ghidra/r46_mwse.md`): review the 59 real names that differ from MWSE's and rename the ones that
  are wrong; create functions at the 33 MWSE addresses Ghidra has none for.
- Check: r39_spells.md's "NPC_ record +0xdc list = spells" against r46_classes.md (vtable slot 55, +0xdc, is the AI
  package list; the spell list is slot 54): r39 likely meant a field offset. Check 0x6e4740 (named Activator_GetScript,
  created by the r46 pass, but it sits in the NetImmerse range). The 34 low-confidence vtable slots left uncreated.
- Still thin: the script engine's helpers, sky and weather particles, the NetImmerse renderer (0x6c-0x6f), the UI
  (0x58-0x63).

## Sky and weather in the Preview (`cs-ghidra/r43_sky.md`, ranked at its end)

- No weather simulation: a region's ten chances rolled every [Weather] Hours Between Weather Changes (12), following
  the player's region, the crossfade by Transition Delta (from 0.01). ChangeWeather and ModRegion then act on it.
- No moons: Masser and Secunda share one clock ((days + 16) % 24, 3 days a phase).
- Rain from the weather record (drops scaled by the threshold, wind x 8 capped at 70), not OpenMW's constants; thunder
  strikes and the flash; ash and blight storms' alpha ramp and wind (blight's disease is the player's).
- The star dome's turn (about 90 degrees a day); the sun's glare occlusion.
- Unread: Snow (0x4502a0) and Blizzard (0x451380) updates, Cloud Speed's consumer.

## Scripts in the scene (`73_wg_scripts.js`)

- OpenMW Lua: run the Scripts again and see which of fresh-loot, MRF, PerfectPlacement, steelfist, SBMR,
  BetterArmorTraining, UIToolkit tooltips and go-home still fail, and where.
- OpenMW Lua left out: the camera, input bindings, console and HUD built-ins; `openmw.animation` crossfades;
  `addVfx` is not drawn.
- AI (`77_wg_ai.js`): an actor that is not live waits for the scene to be redrawn. Left of the exe's rules
  (`cs-ghidra/r8.md`, `r9.md`): no disposition unless the NPC record has one (else the Hello filter skips it),
  no player invisibility/Chameleon, crime or werewolves, actors keep room by a
  fixed radius, not collision. Pace: sneaking, Swift Swim, flying and the over-encumbered stop are not applied, and the Preview has
  no item weights, so there is no encumbrance factor. Hello voice: the INFO's six condition slots and the
  player's factions are not evaluated (no dialogue state), and it needs the Editor open on an OpenMW setup.
- MWScript not run: a spell's effects (GetEffect: 1 when any active effect of that id is on the actor, from any
  source; GetSpellEffects by spell; `cs-ghidra/r10.md` 2); combat has no weapons, armor or fatigue (the game's hit,
  block, damage, armor and fatigue formulas: `r10.md` 3).

## MWScript compiler

- **Wait for G7:** his compiler goes into the tes3 crate; then drop our MWEdit port (`editcore::mwscript`) after
  running both on `MwEditScriptTest.esp`.
- A region name given to `PositionCell`: the game looks for a cell of that name and silently does nothing
  (`cs-ghidra/r15.md`); the checker needs the cell and region lists to warn. (`mycompanion.` and `RemoteLocalVar`
  are modder conventions, not engine rules; the CS recompiles a script only when it is edited, as Wraithguard does.)

## MCP server (`viewer-shell/mcp`, `PLAN.md`)

- **Toward driving the whole program (Static, 2026-12-17):** `PLAN.md`, "Not reachable through the server yet",
  lists by page what the program shows or does that the server does not reach yet; plan the next phases from it.
- **The server's tes3cmd undo lasts while it runs:** `tes3cmd_undo` keeps what each call changed in memory, so a
  restarted server can only `restore_backup` the whole plugin. Keeping it beside the backup would let the undo outlast
  the server, as the program's does within its session.
- **Delete Backups does not list `.premerge.bak`:** the program's Merge to master keeps the file it replaces as
  `name.premerge.bak`, which `toolscore::backups::SUFFIXES` leaves out, so neither the Backups window nor the
  server's `list_backups` shows it. The server's `merge_to_master` uses a timestamped `.bak` instead.
- **HTTP in the release packages:** they carry the stdio build; the `http` feature is tested on every platform
  but not shipped. Ship it (or a second binary) once a client needs it outside a source build.
- **The Editor's links Phase 5 left out:** placing a new reference and changing many at once (`editRefsSet`),
  Test in OpenMW, building in place (`inplace`), and in the server's Verify the sound decoding and the original engine's
  archive-date notes (they need `viewcore`).
- **The options Phase 3 left out:** data= sorting, disabled plugins and data, Merge
  Lands' fork config and cell-ignore and seam options, Merge objects' filters and patch switches.
- **The program's master tools change the plugin's date:** Remove and Rename Master write the plugin whole, so its
  modified time becomes now and, in a Morrowind.ini setup, it moves to the end of the load order. The MCP server's
  `remove_master`, `rename_master` and `tes3cmd` keep the date (a microsecond later, so the caches see the change); the
  program's commands could do the same.
- **Reachable from the GUI:** the same server in the program. The scans' cache is already shared (`--cache`), and
  the HTTP transport (phase 4) is what the program would serve; what is left is serving it from the program's own
  process, so the server can read the setup and page the GUI has open.
- **The cache's folder when the program's is read-only:** the program then keeps it in the per-user Gardenfell folder
  (`viewcore::profiles::app_dir_for`), which the server does not look in by itself (`--cache` names it). Moving that
  choice into a crate both use would let it.

## Release and CI

- The MOMW Tools Pack (`C:\tools\build\momw-tools-pack`): move it to the current release (its four archives' and
  the AppImage's sha256s), then open the merge request.
- The MOMW Tools Pack's `get_wraithguard` copies README, QUICKSTART, FAQ, MLOX_RULES, CHANGELOG and CREDITS into
  `Readmes/` (Help finds them there now) but not `MERGED_LANDS.md`, which the Read me links to: add it in that merge
  request as `Readmes/MERGED_LANDS-Wraithguard.md`.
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
- glam (`viewer-shell/GLAM-PLAN.md`): step 1 (the NIF node transforms) is done; left, a benchmark and a test on a
  real skinned fixture (Robin's `fixture/`).
