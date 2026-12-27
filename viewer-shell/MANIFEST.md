# Viewer shell manifest

What is in `viewer-shell/`: `wraithguard-toolkit`, the Wraithguard program (the cell viewer, the
mesh viewer, the Editor, and the Load order, Conflicts, Tools, Setup and Help pages), and the
crates behind it. The viewer came from Gardenfell (Robin Hjelte, MIT) and was stripped to a
viewer (`GARDENFELL.md`). Sizes and counts are as of the last regeneration of this file.

## Layout

| Path | What | License |
|---|---|---|
| `src/main.rs` | Shell entry: the program on its own, URL mode, `--cell-viewer`, the mesh viewer; the Tauri context generated once | MIT |
| `src/cellviewer/` | The window, its launch arguments, and `commands.rs` with `commands/` (the Conflicts, Tools, Load order, Merge Lands and Help pages' commands, a file each): every command the page calls (below); `pick.rs`, the file dialogs and the write-permission box, opened from Rust | MIT |
| `viewcore/` | The viewer engine: the install, the merged world, meshes, textures, sound | MIT |
| `imgcore/` | Reading a texture (DDS with its BC blocks, TGA): viewcore's `img` and `bcx`, a crate of their own so the MCP server decodes textures without the viewer's engine | MIT |
| `editcore/` | The Editor: plugins as records, the queue and journal, edits, search, the Use Report, dialogue, MWScript, Verify, the patch build, Test in OpenMW; Merge objects (TES3Merge's merge) | MIT |
| `ordercore/` | The load order: openmw.cfg, mlox rules, the sort and export, MOMW lists, rule authoring, cells and references resolved as the game does, why a plugin sits where it does (`why`) | MIT |
| `conflictcore/` | Conflicts: records, fields, resources, meshes, textures, the map; the mesh editor and draw order; the Mesh optimizer and Check meshes over a load order | MIT |
| `toolscore/` | The tools: Lint, Save Check, masters, Backups, tes3cmd, settings and Setup, the Help renderer | MIT |
| `landcore/` | Merge Lands and its settings files; the Land view's encoder (not a workspace member) | MIT |
| `luacore/` | OpenMW Lua read and checked: lexer, parser, checks, the API tables, Teal, charts | MIT |
| `physcore/` | The Editor's Physics drop: Rapier (unmodified, Apache-2.0) over the scene's collision and the land | MIT |
| `cli/` | The `wraithguard` command line | MIT |
| `gardenfell/` | Robin Hjelte's seven engine crates, vendored unmodified with our patches (`VENDOR.md`); `patches/` holds the series (0001 to 0027, 0017 withdrawn), `NOTES-FOR-ROBIN.md`, and `check_series.sh`, which reverses the series newest first on a copy, applies it forward again, compares the tree byte for byte and the SHA-256 list in `VENDOR.md` with it, and edits nothing | MIT |
| `gardenfell-g7/` | Greatness7's `tes3` crates read into Gardenfell's types | MIT |
| `meshopt-port/` | meshoptimizer's algorithms, ported line for line | MIT |
| `ui/src/` | Page modules, concatenated in `ui/ORDER` order by `build.rs` | **GPL-2.0** silo (MGE XE shader ports) |
| `ui/assets/` | Files shipped beside the page: MGE XE's wave volume, Mermaid | GPL-2.0 silo / MIT |
| `ui/viewer_only.html` | What the viewer hides and adds over the page; the docks' styles | GPL-2.0 silo |
| `ui/tests/` | `boot.js` (the page against `wg-view-serve`, in cell, mesh and first-start mode; it starts whichever build of the engine is there - serve, release, debug - and fails at once without one, or after ten minutes), `editor/` (the Editor's page tests; one file per area, named `<area>.test.js`, run by `editor/run.js`), `html_sinks.js` (the innerHTML lint, with its baseline), `taint_sweep.js` (every Editor test again with markup in the answers, in five forms, and which sinks a run reaches: `html_sinks.coverage.json`), `sink_inventory.js` (the sinks by kind and file), and `golden/` (the DOM a view builds, kept in a file, and the hostile strings; see `DOM-API-PLAN.md`) | MIT |
| `cs-ghidra/` | What `TES Construction Set.exe` and `Morrowind.exe` do, read in Ghidra: notes with the addresses, `METHOD.md`, the signature table `r1_signatures.tsv`; `README.md` indexes them. Facts only, no code taken | MIT |
| `tools/` | Generators and checks for the crates: `gen_cs_slots.py` (writes `editcore/src/mwscript/cs_slots.rs` from `cs-ghidra/r1_signatures.tsv`), `lua_api_surface.py`, `mwse_api_surface.py` | MIT |
| `check/` | Compile check of `main.rs` against a stub Tauri | MIT |
| `check-commands/` | Compiles `commands.rs` and `commands/` without Tauri; builds `wg-view-serve`, the headless engine the page tests drive | MIT |
| `editcore/tests/` | The Editor engine's tests: `cases.rs` (the JSON fixtures in `../tests/fixtures`: `verify_cases.json`, `build_cases.json`, `dialogue_cases.json`, `link_cases.json`, `search_cases.json`), `inplace.rs` (a plugin edited in place, undelete after a reload), `probe_pathgrids_all.rs` (times Test/Fix all path grids on 619 synthetic plugins; ignored by default), and the rest | MIT |
| `viewcore/tests/` | `ref_moves.rs` (a moved reference and the plain record after it; `../tests/fixtures/move_cases.json` beside it), `lua_corpus/` | MIT |
| `capabilities/cellviewer.json` | Window permissions (the page's dialogs: ask, confirm and message only) | MIT |

The page is a separate frontend loaded into the webview, so the GPL-2.0 silo does not reach
the MIT code. See `ui/LICENSE`, `../License/Gardenfell`, `../License/MGE-XE` and `CREDITS.md`.

## Page modules (`ui/src`, in load order)

| Module | Size | What it does |
|---|---|---|
| `01_head.html` | 242 KB | Styles for every panel; themes. |
| `02_body.html` | 78 KB | Layout: top bar, left panels, viewport, dialogs. |
| `03_core.js` | 22 KB | Engine bridge (`Engine.call/bytes/pick`), DOM helpers, constants, the message log (`WgLog`). Everything depends on it. |
| `04_img.js` | 2 KB | Image helpers the page still does itself. |
| `04_tx_markup.js` | 16 KB | The markup's own wording by key (`data-tx`/`data-txt`/`data-txp`), generated by `ui/tests/gen_tx_markup.js` - do not edit. |
| `04_dom.js` | 4 KB | Markup built with calls (`wgEl`, `wgSet`, `wgKids`, `wgLines`, `wgHint`, `wgOptions`): a string child is text, a string attribute a value; `on*`, `innerHTML`, `srcdoc` and script URLs throw (DOM-API-PLAN.md). |
| `05_text.js` | 75 KB | All UI wording and i18n (`T()`). |
| `05_wg_perf.js` | 5 KB | Where a frame's CPU time goes: each part of the page's work timed and counted, the last 120 frames kept for the performance report and the actor overlay. |
| `06_mge.js` | 14 KB | The MGE XE ports the renderer interpolates as GLSL: tonemap, atmosphere and sky, sun-shadow receiver, point-light decode, the sky dither. **GPL-2.0**. |
| `06_wg_landblend.js` | 7 KB | How land textures meet, Morrowind's way or OpenMW's: the neighbor a square takes, its vertex alphas, and the cell's map the ground shader reads. |
| `06_gl.js` | 585 KB | WebGL2 renderer: terrain, instanced meshes, lighting, fog, shadow cascades, flipbooks and billboards, the cameras (orbit, fly, first person), picking, the lightning flash. MIT; its MGE XE pieces are in 06_mge.js. |
| `07_ini.js` | 4 KB | The small config model the settings still read. |
| `09_ui.js` | 50 KB | App state and panel rendering; side panel widths (`Panels`) and the find bar (`Finder`). |
| `10_preview.js` | 88 KB | Asset loading (meshes and textures through the engine), animation playback, preview rebuild scheduling. |
| `12_browser.js` | 6 KB | Asset lists for the pickers, and the Favorites store the cell picker uses. |
| `13_mo2.js` | 27 KB | Connecting an install: openmw.cfg, data paths, groundcover. |
| `15_esp.js` | 10 KB | `GameData`: what the install contains (cells, textures, scopes). |
| `17_cell.js` | 19 KB | One cell's contents as the engine read them. |
| `18_cellpreview.js` | 183 KB | The cell viewer: terrain, texture blending, placed objects, lights, interiors, neighbors, groundcover. |
| `19_wg_codepatch.js` | 4 KB | The Preview's Code Patch switches: one per Morrowind Code Patch fix the Preview models (20, 40, 73, 95, 132, 143, 164, 175, 190), all off (the unpatched game) by default, saved with the Preview's settings; Script Edit's Code Patch notes say which game the Preview shows. |
| `19_settings.js` | 59 KB | Preview settings (lighting, sky, water, effects, sound), the Settings dialog, themes, language. |
| `19_wg_themes.js` | 10 KB | Wraithguard's 23 color themes, generated by `tools/gen_viewer_themes.py` - do not edit. |
| `23_viewer_profile.js` | 2 KB | The viewer profile: preferences only. |
| `24_ori.js` | 11 KB | ORI object inspector: click an object for its reference, plugins and asset sources. |
| `16_gamedata_ui.js` | 13 KB | Pickers, and the `Busy`/`Status` cards. |
| `25_sky.js` | 41 KB | The game's sky: weather, sun and moons, clouds, fog color from the install. |
| `26_water.js` | 73 KB | MGE XE water (waves, reflection blur, tint, surf, sewer waves, the bundled wave volume) and sunshafts. *GPL port.* |
| `28_particles.js` | 32 KB | NIF particle systems (flames, mist, waterfalls). |
| `29_ssao.js` | 37 KB | Ambient occlusion (SSAO, or SSGI). *GPL port.* |
| `29_wg_occlusion.js` | 18 KB | Occlusion culling: the main view's depth read back a frame or two late in 8-pixel blocks (furthest depth each), reprojected to the camera now, and the runs, the batches drawn on their own, the grass's cell runs and the ground's chunks wholly behind it skipped; a read-back per view (the scene, the reflection) (Preview › Scene). |
| `33_fxaa.js` | 10 KB | FXAA antialiasing. |
| `34_outline.js` | 9 KB | Outline highlight for picked and highlighted objects. |
| `35_underwater.js` | 19 KB | Underwater effects. *GPL port.* |
| `36_dof.js` | 11 KB | Depth of field. |
| `37_shadow.js` | 55 KB | Sun shadows (cascades). |
| `30_tip.js` | 11 KB | Tooltips. |
| `31_cellmap.js` | 57 KB | The cell picker's world map. |
| `32_cellhistory.js` | 9 KB | Cell visit history (back/forward). |
| `38_wg_cellkey.js` | 4 KB | A cell named one way (`CellKey`, an interior's name matched whatever its case: `doorKey`), the page's copy of `ordercore::cells`. |
| `38_wg_viewport.js` | 8 KB | Viewport settings: zoom to cursor, frame-rate cap, pause while hidden, the Construction Set's field of view (`setCsFov`; the renderer asks `fovY()`). |
| `39_wg_coverage.js` | 11 KB | The cell map inside the cell picker: which mods touch which cells. |
| `40_wg_modhl.js` | 3 KB | Highlight every object a chosen plugin supplied. |
| `41_wg_meshview.js` | 30 KB | The mesh viewer: one mesh, or each mod's copy side by side, with the block tree, field editor, draw order and triangle checks. |
| `42_wg_bloom.js` | 8 KB | Bloom: MGE XE's Bloom Fine (Hrnchamd). *GPL port.* |
| `43_wg_rain.js` | 8 KB | Rain ripples: MGE XE's precipitation ripple simulation on the water. *GPL port.* |
| `44_wg_precip.js` | 24 KB | Weather effects: the game's rain and snowflakes around the camera, and its blizzard, ash and blight meshes. |
| `45_wg_nav.js` | 2 KB | A record found where it stands, the cell opened on it (`go`; no loopback poll since 5.0). |
| `46_wg_tfh.js` | 13 KB | The full help: owner, lock, contents and inventory with icons, leveled lists, services, travel, spells, dialogue. |
| `47_wg_overlay.js` | 5 KB | Line overlays in the viewport: path grids, light radii, collision, door links, NPC reach, the review's markers, contested vertices, the tape, cell borders. |
| `48_wg_tools.js` | 54 KB | The Preview's review, landscape, overlay and link tools. |
| `49_wg_gamepad.js` | 21 KB | A game controller (the Steam Deck or any standard pad) through the Gamepad API; its buttons from the key binding page. The D-pad also moves focus through menus, dialogs and panels (`navScope`): the nearest control in its direction, A activates, B closes, left and right change a select or number; a focus ring shows while the pad leads and the pointer follows (`cursor_park`). |
| `50_wg_editor.js` | 28 KB | The Editor mode (`WgEditor`): its state, its links, entering and leaving, the dock. The `50_wg_editor_*.js` parts add its windows. |
| `50_wg_editor_objects.js` | 37 KB | The Object Window: tabs, rows, search by any field, long lists a page at a time, new records. |
| `50_wg_editor_cells.js` | 12 KB | The Cell View: every cell, the references in the one selected, copying an interior. |
| `50_wg_editor_record.js` | 47 KB | The record dialog: a record's fields and lists, renaming, changes sent to the pool; the Construction Set's default objects Delete refuses (`isDefaultObject`), the number ranges it marks (`CS_RANGES`), Undelete (`editUndelete`) where Delete was; a text box keeps a newline its value begins with (`inputEl`). |
| `50_wg_editor_ref.js` | 14 KB | The reference dialog: one placed object's position, rotation, scale, ownership, lock, trap, door. |
| `50_wg_editor_move.js` | 38 KB | Moving the selected object in the render window, box selection, undo/redo, copy, cut, paste and duplicate of every selected reference (`placeGroup`). |
| `50_wg_editor_qmenu.js` | 45 KB | The Q menu, its settings and QuickStart, layers, the selection of several; the Preferences panel (speed and brush multipliers), Test from the camera, CSSE's render window extras. |
| `50_wg_editor_place.js` | 12 KB | Placing new references; the render window drawn as the pending changes leave it. |
| `50_wg_editor_dialogue.js` | 12 KB | The Dialogue window: topics, responses in the engine's order, drag to reorder; deleted responses struck and red, the patch's new ones marked. |
| `50_wg_editor_script.js` | 8 KB | The Script Edit window: checked as typed, compiled, saved to the patch. |
| `50_wg_editor_lua.js` | 12 KB | The Lua panel: the load order's OpenMW Lua scripts checked (Teal included), with their charts. |
| `50_wg_editor_uses.js` | 6 KB | The Use Report (Matching IDs included) and Search & Replace. |
| `50_wg_editor_tables.js` | 11 KB | The Object Window's File menu: the text tables exported and imported. |
| `50_wg_editor_build.js` | 39 KB | What waits in the pool, Build patch, Verify and Test in OpenMW (`editTestRun`, with the camera's `position` and `rotation`). |
| `50_wg_editor_keys.js` | 8 KB | The Editor's keys (through `WgKeys`: the Construction Set's clipboard keys, F1 Use Report, F11), and the page listeners that feed them. |
| `51_wg_editor_ui.js` | 78 KB | The Editor's window furniture: dockable panels, the toolbar, flyout menus, folding sections, previews, drag-to-place. |
| `52_wg_dialogue_views.js` | 42 KB | The Dialogue window's other views: a topic's flow, the topic map, the flags, the rehearsal with an NPC. |
| `53_wg_record_forms.js` | 19 KB | The record dialog's Construction Set form per record type. |
| `54_wg_pathgrid_edit.js` | 32 KB | Path grid editing in the render window with the Construction Set's keys: select, drag (X or Y held keeps an axis), right-click adds a point, Ctrl+click links, box select, delete, undo; Fix invalid points (F11) and Test/Fix all path grids (`editPathgridsTest`, `editPathgridsFix`). |
| `55_wg_messages.js` | 4 KB | The Editor's Messages panel: every toast and page error kept, filtered, copied. |
| `56_wg_workflow.js` | 24 KB | The Editor's workflow: prefabs, new cells, the condition editor, who can say this, completion, go-to, a leveled list's roll, search everything. |
| `57_wg_distant.js` | 7 KB | Distant land: the exteriors past the loaded rings, drawn coarse. |
| `58_wg_distant_objects.js` | 6 KB | Distant objects on the distant land (OpenMW-style object paging). |
| `59_wg_loadorder.js` | 46 KB | The Load order page: Sort and Export, the orders, the rule files, the warnings. |
| `60_wg_conflicts.js` | 53 KB | The Conflicts page: records, fields, resources, textures, terrain and strategies, plugins, patching. |
| `61_wg_tools.js` | 100 KB | The Tools page: Lint, Merge Lands, Merge settings, Save Check, tes3cmd, masters, Backups, the Journal, the mesh optimizer. |
| `62_wg_help.js` | 8 KB | The Help page: the program's own documents (`toolscore::docs`). |
| `63_wg_sound.js` | 31 KB | Sound: a player for records and files, a play button on every sound field, and the scene's sound (objects' loops, the region, weather, thunder, music). |
| `64_wg_setup.js` | 17 KB | The Setup page: every path the program runs on, checked as typed. |
| `65_wg_split.js` | 4 KB | Splitters for the pages' columns and rows, widths remembered. |
| `66_wg_rulemaker.js` | 17 KB | The rule maker: every mlox rule the guidelines describe, checked as written. |
| `67_wg_land.js` | 92 KB | The Land view: height, texture and color painted on the ground with the brush engine, map overlays (hillshade, tints, contours), a preview before the write, into the Editor's patch. |
| `68_wg_cellgrid.js` | 5 KB | Cell borders and names in the render window. |
| `69_wg_keys.js` | 14 KB | The key binding page: every Editor shortcut and the controller's buttons, remappable. |
| `70_wg_regions.js` | 13 KB | The region map: the cell map colored by region, regions painted onto cells, exteriors made by dragging. |
| `71_wg_walk.js` | 24 KB | The first-person body: OpenMW's pace from its stats (sliders, presets, a save), swimming, levitation, collision shapes, footsteps. |
| `72_wg_landbrush.js` | 12 KB | The Land view's brush engine: falloffs and shapes, the nine height tools, the stroke's dynamics (click, drag, hold, decay, fade, velocity, jitter, stabilizer, cap). |
| `73_wg_scripts.js` | 114 KB | The scene's MWScript, run: Enable and Disable, movement, music and sounds, weather and fades shown in the scene; a game-state panel (hour, date, globals, journal) and a log. |
| `74_wg_lua.js` | 27 KB | OpenMW Lua in the scene: the engine's copy of the scene kept current a frame at a time, and what the scripts did applied (luarun.rs runs them). |
| `75_wg_luaui.js` | 12 KB | The windows OpenMW Lua scripts make (ui.create), drawn over the Preview, their clicks and text sent back. |
| `76_wg_physics.js` | 27 KB | The Editor's Physics drop: the selection falls and comes to rest on the scene's collision and the land (phys_drop, physcore); the fall as ghosts, then Keep or Drop. |
| `77_wg_ai.js` | 22 KB | The actors' AI carried out: routes over the navmesh (A*, funnelled) or the pathgrids (A*), wander points and idle chances, pace from the record, fleeing, greetings, room, the walk and run on the mesh. |
| `78_wg_animblend.js` | 10 KB | Animation blending as OpenMW's: the load order's and each model's blending rules (`animation-config.yaml` / `.json`, OpenMW's defaults otherwise), its easings, and a live actor's new animation eased in from the pose it was in. |
| `79_wg_actorinfo.js` | 6 KB | Actor info (the viewport's 🛈): over each actor near the camera, its AI package, the animation it plays and whether it blends or waits for its mesh, and how often it is posed. |
| `80_wg_luacheck.js` | 8 KB | Tools → Lua mods: each Lua mod run on its own (`lua_check`), what its scripts said sorted into what can be done about it, what the Preview does not run yet, and the load-order lint. |
| `81_wg_luasettings.js` | 8 KB | Tools → Lua settings: the settings OpenMW keeps for Lua mods (`player_storage.bin`, `global_storage.bin`), one value changed at a time, the file written only when it reads back as meant. |
| `82_wg_htn.js` | 137 KB | Tools → HTN AI: an actor's behaviour as an HTN domain for FluadHTN, from game blocks: the editor (list and graph, undo, templates, reusable parts), who runs it (record id, faction, class, cell), places and schedules, the check, the export for OpenMW and MWSE, and the Preview run (the page's planner, or the exported Lua on FluadHTN) with breakpoints. |
| `83_wg_graph.js` | 8 KB | A tree drawn as a graph (boxes, labelled branches, folding, zoom and pan): the Dialogue window's Graph and Tools → Journal's. |
| `84_wg_views.js` | 6 KB | Camera views kept per cell (world units, `localStorage`) and put back; the 3D view saved as a PNG, clean of highlights and arrows on request. |
| `85_wg_palette.js` | 10 KB | Ctrl+P: pages, tools, key actions, buttons on screen, saved views, cells and records by id, found by typing. |
| `86_wg_editor_qol.js` | 16 KB | The Editor's back and forward, Pending's field-by-field diff with ↶ per field, Script Edit's Ctrl+Space and "Where is it set?", a response's placeholder check. |
| `87_wg_land_qol.js` | 40 KB | The Land view's mirror, color pick, road or path, painting by rules, heightmap PNG out and in, and the strokes list with Back to before this. |
| `88_wg_lo_qol.js` | 21 KB | Load order's Why here? and snapshots (compare, restore); Conflicts' reviewed marks. |
| `89_wg_luadeps.js` | 8 KB | The Lua mods check's missing dependencies found in the setup, turned on through the Load order page, or searched for on Nexus. |
| `90_wg_jobs.js` | 9 KB | The jobs panel: the long commands seen as they go through the engine, with how long, how far, Cancel and Open folder. |
| `91_wg_animsound.js` | 5 KB | The sounds an actor's animation plays from its group's `Sound:` and `SoundGen:` text keys, as Morrowind.exe fires them: footsteps by key time, NPCs' Left and Right as the Foot ids, a creature's SNDG sound. |
| `92_wg_combat.js` | 14 KB | A melee fight as the unpatched Morrowind.exe runs it (cs-ghidra/archive/r10.md, cs-ghidra/archive/r38.md): reach, approach, when and how hard to swing, the hit roll, the block, damage through armor, fatigue, knockdown, the stagger and death groups, and the swing's animation by its weapon group's text keys on the actor's pooled links; resistances by slot and the effect's resist roll (cs-ghidra/archive/r40_combat.md 1). |
| `93_wg_magic.js` | 17 KB | The magic effects the game keeps on an actor (cs-ghidra/archive/r45_magic.md 2, 3): the movement, sight and sanctuary counters, Paralyze and Silence, Charm, Command, summons and bound items by their GMSTs, and Dispel and the cures removing running spells by type; the queries the AI and the scripts read. |
| `95_wg_play_lua.js` | 45 KB | OpenMW Lua mods in Play: Play's player, menus, keys and session given to the scripts, what they change done, the Lua mods panel. |
| `11_events.js` | 125 KB | Wires every button, key and mouse event (WASD fly, orbit, picking). Loads last. |

## Engine commands (`src/cellviewer/commands.rs` and `commands/`: 166, and `pick.rs`: 2; 168 registered)

By the word they start with. `check-commands/build.rs` fails the build if `generate_handler!`
names a command that is not defined, or one is left unregistered.

- **path** (`pick.rs`): `path_pick`, `path_allow`
- **connect**: `connect_stage`
- **open**: `open_install`, `open_folder`, `open_web` (a Nexus Mods or modding-openmw.com page), `open_path` (a job's output folder)
- **startup**: `startup_install`
- **theme**: `theme_set`
- **picker**: `picker_set`
- **world**: `world_map`, `world_map_tiles`
- **distant**: `distant_land`, `distant_objects`
- **textures**: `textures_bytes`
- **scopes**: `scopes_bytes`
- **cells**: `cells_bytes`
- **texture**: `texture_usage_bytes`, `texture_data`
- **assets**: `assets_bytes`, `assets_bundle`
- **cell**: `cell_data`, `cell_coverage`
- **interior**: `interior_data`
- **atmosphere**: `atmosphere`
- **favourites**: `favourites_list`
- **favourite**: `favourite_set`
- **lang**: `lang_list`, `lang_get`, `lang_create`, `lang_update`
- **write**: `write_text`, `write_bytes`
- **cursor**: `cursor_park`
- **sound**: `sound_info`, `sound_emitters`, `sound_fallbacks`, `sound_records`, `sound_gens`, `sound_pcm`
- **music**: `music_list`
- **regions**: `regions_list`
- **region**: `region_sounds`
- **read**: `read_asset`
- **mesh**: `mesh_data`, `mesh_collision`, `mesh_inspect`, `mesh_save`
- **cpu**: `cpu_threads`
- **plugins**: `plugins_lenient` (Settings' "Read past unknown subrecords")
- **ori**: `ori`, `ori_dialogue`
- **find**: `find_record`
- **record**: `record_search` (records by id, best first)
- **editor**: `editor_tags_bytes`, `editor_records`, `editor_rows`, `editor_actors`, `editor_cell_refs_bytes`, `editor_ref_names`, `editor_record_tag`, `editor_script_flowchart`, `editor_preview_patch`, `editor_open`, `editor_setup`, `editor_link`, `editor_land_link`
- **htn**: `htn_deps`, `htn_read`, `htn_export` (Tools → HTN AI)
- **lua**: `lua_scan`, `lua_chart`, `lua_scene`, `anim_groups`, `anim_pool`, `anim_pool_keys`, `lua_run_start`, `lua_ui_font`, `lua_run_step`, `lua_run_stop`, `lua_deps`, `lua_check`, `lua_check_cancel`, `lua_find`, `lua_record`, `lua_settings_read`, `lua_settings_write`, `anim_blend_config`
- **scan**: `scan_cache_warm`
- **loadorder**: `loadorder_drop_probe`, `loadorder_compute`, `loadorder_export`, `loadorder_preview_cfg`, `loadorder_rule_ages`, `loadorder_scan`, `loadorder_update_rules`, `loadorder_update_yml`, `loadorder_fetch_data_paths`, `loadorder_author`, `loadorder_plain_sort`, `loadorder_plain_write`, `loadorder_plain_restore_dates`, `loadorder_why`
- **meshopt**: `meshopt_analyse`, `meshopt_write`, `meshopt_progress`
- **meshcheck**: `meshcheck_scan`, `meshcheck_write` (progress is `meshopt_progress`)
- **meshes**: `meshes_cancel` (stops either tool's write)
- **conflicts**: `conflicts_scan`, `conflicts_fields`, `conflicts_land_surfaces`, `conflicts_resources`, `conflicts_texture`, `conflicts_report`, `conflicts_csv`, `conflicts_patch`, `conflicts_by_plugin`, `conflicts_plugin_group`, `conflicts_verdicts`, `conflicts_plugin_bulk`, `conflicts_plugin_bulk_apply`
- **land**: `land_meta_read`, `land_meta_preview`, `land_meta_write`, `land_merge_home`, `land_merge`, `land_merge_cancel`, `land_merge_progress`, `land_merge_fork_config`
- **help**: `help_docs`, `help_doc`, `help_open_link`
- **tools**: `tools_lint`, `tools_backups`, `tools_backups_restore`, `tools_backups_delete`, `tools_masters`, `tools_remove_master`, `tools_merge_master`, `tools_rename_master`, `tools_save_check`, `play_write_ess`, `tools_journal`, `tools_tes3cmd_find`, `tools_locate`, `tools_tes3cmd`, `tools_tes3cmd_undo`, `tools_merge_objects`
- **settings**: `settings_seed`, `settings_write`
- **setup**: `setup_state`, `setup_check`, `setup_find_cfgs`, `setup_mark`, `setup_runs`
- **app**: `app_restart`
- **pathgrid**: `pathgrid`
- **navmesh**: `navmesh`
- **collision**: `collision_bundle`
- **where**: `where_used`
- **asset**: `asset_providers`
- **game**: `game_settings`
- **play**: `play_book_text` (a book's text by id, when Play opens it), `play_journal` (a quest's entries in the game's order)
- **scene**: `scene_scripts`, `scene_bolt_ray`
- **script**: `script_texts`, `script_writes` (each line that sets a variable)
- **phys**: `phys_drop`
- **dialogue**: `dialogue_state_from_save`
- **walk**: `walk_player_from_save`
- **viewer**: `viewer_profile_read`, `viewer_profile_write`
- **window**: `window_set`

## The Editor's links (`editcore/src/links.rs`, `ANSWERS`: 68)

The page asks the engine for these through `editor_link`; each takes and answers JSON. By area:

- **records**: `editRecord`, `editSet`, `editSetMany`, `editRevert`, `editInsert`, `editDuplicate`, `editUndelete` (a record the patch's stub deletes opens as the plugins before it have it, and is taken back whole), `editNew`, `editNewSet`, `editNewRemove`, `editColumns`, `editActive`, `editFilterChoices`
- **references**: `editRef`, `editRefSet`, `editRefRevert`, `editRefsSet`, `editPlace`, `editPlaceMany`
- **cells and land**: `editNewCell`, `editNewLand`, `editLandSet`, `editLandTextures`, `editLandColors`, `editLandPending`, `editLandMend`, `editCellRegions`, `editDuplicateCell`
- **path grids**: `editPathgrid`, `editPathgridSet`, `editPathgridsTest` (counts every cell's winning path grid that Fix invalid points would change; changes nothing), `editPathgridsFix` (queues every changed grid into the patch as one undo step; `pathgrids_all.rs`)
- **search**: `editSearch`, `editSearchAll`, `editReplaceAll`, `editUses`, `editReplace`
- **pool**: `editUndo`, `editRedo`, `editRevision`, `editPending`
- **scripts**: `editScript`, `editResult`, `editScriptWords`, `editScriptRefs`, `editLeveledRoll`
- **dialogue**: `editTopics`, `editTopic` (deleted responses marked, new ones too), `editNewResponse`, `editMoveResponse`, `editCopyTopic`, `editDialogueFlow`, `editDialogueMap`, `editDialogueFlags`, `editDialoguePlay`, `editWhoCanSay`
- **text tables**: `editTableExport`, `editTablePreview` (what a file would change; changes nothing), `editTableImport` (into the pool, one undo step)
- **finishing**: `editVerify`, `editBuildInfo`, `editBuildCheck`, `editBuild`, `editBuildStatus`, `editTestSetups`, `editTestPlan` (what a test would start, nothing started; the MCP server's dry run), `editTestRun` (takes `position {x, y, z}` and `rotation` for Test from the camera: a startup script of `PositionCell` in an interior, `coe` and `Position` outdoors)

## Editor modules (`editcore/src`)

| Module | Lines | What it does |
|---|---|---|
| `blank.rs` | 29 | A blank record of a type: what "New" starts from. |
| `build.rs` | 1704 | Building a patch: the queue turned into one plugin that loads last; a fresh patch's records in the Construction Set's order (`cs_order`). |
| `buildjob.rs` | 531 | The Build patch and Test in OpenMW links' jobs. |
| `cache.rs` | 949 | A cache of plugin records on disk, so a load order is read once. |
| `columns.rs` | 547 | The Object Window's columns per record type, titled as the Construction Set's. |
| `dialogue.rs` | 577 | A topic in the engine's order; the dialogue window's lists, deleted and new responses resolved (`resolve`). |
| `dialogue_graph.rs` | 1498 | A topic's flow, the map, the flags, the rehearsal. |
| `edit.rs` | 720 | The record dialog's view of a record and the changes made to it. |
| `fields.rs` | 100 | What each field is, from `data/fields.json`. |
| `frames.rs` | 35 | A plugin's records and subrecords framed without parsing. |
| `inplace.rs` | 386 | A plugin edited in place. |
| `journal.rs` | 680 | Quest journal stages and what sets each. |
| `key.rs` | 166 | How a record is keyed within its type. |
| `lib.rs` | 79 | Crate root. |
| `links.rs` | 1615 | The links above. |
| `mergeobjects.rs` | 809 | Merge objects (TES3Merge's merge). |
| `pathgrids_all.rs` | 359 | The Construction Set's Test/Fix all path grids: every cell's winning path grid in the load order given Fix invalid points (`verify::fix_path_grid`). |
| `places.rs` | 1363 | Placed objects, references the patch adds, path grids, new cells and land. |
| `plugin.rs` | 1137 | Plugins to and from JSON; the Construction Set's save layout (`cs_layout`) and deleted stubs (`cs_stub`). |
| `plugin_io.rs` | 85 | Plugins mapped for a scan and written, kept apart. |
| `pyval.rs` | 243 | JSON values read and shown as the Python Editor did. |
| `queue.rs` | 663 | The decisions queued for a patch, the journal, the undo history. |
| `rename.rs` | 88 | An id renamed inside script source. |
| `scripts.rs` | 496 | A script's source saved with its bytecode. |
| `search.rs` | 584 | The Object Window's search by any field; find and replace in every record type. |
| `session.rs` | 1829 | A load order's records and placed objects as the Editor finds them; the Use Report's index (`uses_of`), `magic_effects`, `placed_in_plugins`, `find_deleted`. |
| `texttables.rs` | 1708 | The Construction Set's text tables: written, and read back into the pool. |
| `testrun.rs` | 428 | Test in OpenMW: the scratch plugin, the game started on it, from the camera's pose when asked. |
| `uses.rs` | 742 | The Use Report and Search & Replace. |
| `verify.rs` | 2301 | Verify: checks over what the patch carries, including what the Construction Set repairs or refuses on load, an NPC placed twice, and path grid points by Fix invalid points' rule (`fix_path_grid`). |
| `mwscript/check.rs` | 1030 | Script Edit's checks as one types, with the warnings where the Construction Set's compiler would refuse a line. |
| `mwscript/compiler.rs` | 2865 | MWScript to bytecode, MWEdit's compiler ported. |
| `mwscript/cs_slots.rs` | 95 | Generated by `tools/gen_cs_slots.py` from `cs-ghidra/r1_signatures.tsv`: which argument of a statement the Construction Set reads as a number (a literal or a local only, or any number). Do not edit. |
| `mwscript/data.rs` | 2472 | The compiler's tables, generated from MWEdit's source (`tools/gen_mwscript_compiler.py`). Do not edit. |
| `mwscript/flowchart.rs` | 266 | A script's control flow as a Mermaid flowchart. |
| `mwscript/listing.rs` | 318 | A compiled script read back as named instructions. |
| `mwscript/mod.rs` | 322 | The compiler and checks as the Editor uses them. |
| `mwscript/records.rs` | 213 | The records a compile looks names up in. |

## Engine modules (`viewcore/src`)

| Module | Lines | What it does |
|---|---|---|
| `anim.rs` | 637 | Named animation groups for the scripts: the `__grp/` request, OpenMW's bone groups, a `.kf` laid out in a band per bone group and the parts timed to it, the groups a `.kf` marks; a Biped creature's base animation under its own `.kf` (`windows_over`, `layout_over`, `layered_over`, `groups_over`, `layout_filled`), and a walk's root motion taken from `bip01`, else `root bone` (`accum_root`). |
| `audio.rs` | 276 | Sounds decoded (Symphonia) for the page to play; the checks Verify uses (silent, clipped). |
| `bcx.rs` | 488 | BC4, BC5 and BC7 decoding, for a webview that cannot take the blocks (in `imgcore/src`, re-exported as `viewcore::bcx`). |
| `coverage.rs` | 168 | Land-texture coverage per cell, and which plugins touch each cell. |
| `distant.rs` | 205 | Distant land: the exteriors past the loaded rings, coarse. |
| `htn.rs` | 469 | Tools → HTN AI's file side: whether the setup has FluadHTN's OpenMW and MWSE builds (in the file list, on disk, in a chosen folder, in the customizations TOML) and Rubic0n's LuaJIT, why not when not; a domain read; the exported mod written only inside the folder picked. |
| `img.rs` | 1068 | DDS/TGA/BMP decoding and size caps, off the UI thread (in `imgcore/src`, re-exported as `viewcore::img`). |
| `inspect.rs` | 552 | The object inspector's full help, read on demand from the plugin files. |
| `lang.rs` | 582 | Language packs. |
| `lib.rs` | 71 | Crate root; `init()` installs the G7 readers. |
| `lod.rs` | 405 | Distant objects' models, simplified (meshopt-port). |
| `luacheck.rs` | 352 | Tools → Lua mods: each Lua mod run on its own and what its scripts said sorted; what each script needs on with it (`deps`). |
| `luafind.rs` | 216 | Where a Lua mod's missing interface, module or global is when it is installed and not turned on: content files outside `content=`, the mods folder's folders outside `data=`. |
| `luafiles.rs` | 543 | The files a Lua mod reads (on demand, through the worker) and the settings the player saved (`player_storage.bin`, `global_storage.bin`): read for the scripts, and one value written back for Tools → Lua settings. |
| `luaproc.rs` | 493 | The Preview's Lua in a worker process (the program with `--lua-worker`), ended when a call runs past its time. |
| `luarun.rs` | 2811 | OpenMW Lua run against the Preview's scene: the install's LuaJIT (else Lua 5.4), OpenMW's built-ins, the load order's scripts and MWSE mods' main.lua, luarun.lua's API. |
| `luaplay.lua` | - | What Play mode adds to `luarun.lua` (one chunk with it): the player's stats, things, magic, controls, menus and camera, a mod's own words, saving and loading. |
| `luarec.rs` | 658 | Any record of the load order for the Preview's Lua, by id, as OpenMW's Lua gives it (`types.X.records[id]`; MWSE's `tes3.getObject` builds on it, levelled lists, body parts, sounds, regions and globals included), and the record dialog's "As Lua sees it". |
| `lua_api/mwse.json` | - | MWSE's Lua API surface (names, documented types, events and `tes3`'s constants, from MWSE's autocomplete definitions; `tools/mwse_api_surface.py`), filled into MWSE mods' environment. |
| `lua_api/openmw.json` | - | OpenMW's Lua API surface (names and documented types, from OpenMW's `files/lua_api`; `tools/lua_api_surface.py`), filled into the Preview's Lua. |
| `luascan.rs` | 395 | The load order's Lua scripts checked through the overlay (luacore, Teal). |
| `markers.rs` | 36 | The Construction Set markers the viewer carries itself. |
| `mland.rs` | 443 | The merged-lands preview: one cell's landscape as Merge Lands would write it (landcore). |
| `models.rs` | 259 | The `[Models]` section of OpenMW's `settings.cfg`: the base animation files (`xbaseanim`, `xbaseanimkf`, `xbaseanimfemale`, `xbaseanimfemalekf`, `baseanim`, `baseanimfemale`, `baseanimkna`, and Wraithguard's `xbaseanimkna`, `xbaseanimknakf`), the files as before when none is set; `pose_kf`, the `.kf` a hull is posed from (Gardenfell patch 0026). |
| `navmesh.rs` | 871 | OpenMW's `navmesh.db` read for drawing (its own LZ4 decoder; written from the file's layout, not OpenMW's code). |
| `nifx.rs` | 178 | Wraithguard's additions to Gardenfell's mesh reading (embedded textures, gloss, names). |
| `npc.rs` | 966 | NPCs assembled for drawing: race, body parts, worn items by OpenMW's priorities, the skeleton. |
| `objects.rs` | 30 | Gardenfell's object index (`ObjKind`, `ObjectDef`, leveled lists). |
| `preview.rs` | 594 | Meshes packed as the bytes the viewport draws, and their animation as JSON. |
| `profiles.rs` | 702 | Files beside the program: the remembered install, theme, cell-picker choice; a folder or web page opened in the system's own browser. |
| `rawrec.rs` | 271 | A raw plugin walker: records and subrecords as byte slices. |
| `refkey.rs` | 38 | A reference's stable name: its plugin and index. |
| `review.rs` | 169 | One mod's part in a cell: what it added, changed, moved and took away. |
| `search.rs` | 120 | The Editor's records by id, best match first (the command palette, Script Edit's Ctrl+Space), and each script line that sets a variable. |
| `usage.rs` | 186 | Where a mesh, texture or base record is used, cell by cell. |
| `vfsindex.rs` | 396 | The overlay's file index, kept between connects. |
| `weather.rs` | 89 | Gardenfell's weather, plus the setup's sound and weather fallbacks (openmw.cfg or Morrowind.ini). |
| `wgtb.rs` | 244 | `WGTB`: the engine's lists as bytes, and the page's bulk requests read back. |
| `world.rs` | 959 | Gardenfell's world, wrapped with Wraithguard's extras pass (records index, GMSTs, path grids, land edits, NPCs and their AI ratings and packages, groundcover, sounds, regions, script loops). |

Re-exports of Gardenfell's modules (`gardenfell/`), with our additions where noted: `bsa.rs`, `esp.rs`, `json.rs`, `land.rs`, `layout.rs`, `mge.rs`, `nif.rs`, `plugins.rs`, `pool.rs`, `renderer.rs`, `toml.rs`, `vfs.rs`, `worldmap.rs`.

## Notes

- Dropping an optional effect (SSAO, FXAA, depth of field, shadows, underwater) does not
  remove the GPL: `06_mge.js` (used by every pass) and `26_water.js` also carry MGE XE ports.
  Each part's first line says which license it carries.
- The viewer runs on the OS webview: WebView2 on Windows, WebKitGTK on Linux (the system's,
  or the GNOME runtime's in the Flatpak), WKWebView on macOS.
