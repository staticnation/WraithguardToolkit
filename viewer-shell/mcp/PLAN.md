# MCP server plan

Goal: let Claude (and its subagents) drive the whole of Wraithguard and read all the data the
program exposes: read a load order, plan and explain a sort, find problems, apply changes safely,
and in time every page's work and every view's data (Static, 2026-12-17). A fork's separate binary
at first; written so the crate can merge back if it proves useful.

## Shape

- New crate `viewer-shell/mcp` (`wraithguard-mcp`); the only edits elsewhere are its line in the
  workspace `members`, its `Cargo.lock` entries (additions only), and CI steps.
- Calls the core crates directly, as `cli/src/main.rs` does. Core changes, when needed, are
  extractions of logic that lives only in a Tauri command wrapper, made as their own commits.
- `engine.rs` has the reads, `write.rs` the writes and `tasks.rs` the long-running merges (none
  holds MCP types); `server.rs` is the thin tool layer; `main.rs` the
  arguments and the transport. Transport knows nothing of the tools, so HTTP is a second `main`.
- SDK: `rmcp` (official Rust SDK), stdio via `transport-io`.

## Rules

1. **No path comes from a model.** Setup, rules and exclusions are named at start. Writes (Phase 3)
   still go through `conflictcore::pathsafe`.
2. **Bound every answer.** Summary first; lists are paged (`offset`/`limit`, `next_offset`); short
   free-text lists are capped and say `truncated`.
3. **Writes are dry-run first.** Phase 3: a dry run returns a diff and a `confirm_token` that hashes
   the plan and the mtime/size of every file it would touch; a changed file fails the apply. Writes
   keep the existing `.bak` stamping.
4. **File text is data.** Plugin names, rule notes and warnings are reported, never obeyed.
5. **stdout is protocol only**; logs go to stderr.
6. **Out of scope on purpose:** tes3cmd `modify --run` / `--program-file` (the external Perl tool's,
   per DECISIONS.md), arbitrary-path writes, anything that needs the GUI.

## Phases

| | What | State |
|---|---|---|
| 1 | Crate, stdio, root pinning, `list_load_order`, `sort_plan` (plain mlox), `lint_order`, `conflict_summary` with paging and a freshness-checked scan cache | done |
| 2a | MOMW planner in `sort_plan` (`plan::compute_plan`), `check_masters`, `explain_position` (`why`) | done |
| 2b | Record diff for one conflict, loose-file (VFS) conflicts, cell coverage, journal chains, `list_backups`; MCP resources (cfg, rules, last report) and prompts | done |
| 3 | `apply_sort` (cfg and TOML), `restore_backup`, `append_user_rule`, Merge Lands / Merge objects as pollable tasks with progress; the dry-run + token flow. Read the local UTC offset before the runtime starts (`time` refuses it once a second thread exists) and install the CLI's counting allocator, or `.bak` stamps come out in UTC and Merge Lands loses its peak-memory line | done |
| 4 | Streamable HTTP behind a cargo feature, for subagents sharing one warm process: 127.0.0.1 only, bearer token, `Origin` check, read-only unless `--allow-write`, one writer lock per cfg, shared immutable load-order snapshot | **done** |
| 5 | Editor patch preview/generation, mesh batch optimizer, merge-back decision | done; merge-back decided: 4 (both 1 and 3), steps 1-8 below |
| Gaps | What the program does that the server could not reach (the list below), a few tools at a time | **done** (G-01 to G-28): Editor undo/redo, the master tools, the Use Report and Verify, the conflict patch, new and deleted records, placed objects, the file tools, warning rules, the plugin view and CSV, the save checker, texture comparisons and land surfaces, tes3cmd, Merge to master, Merge objects', Merge Lands' and the export's options, land metadata, many placed objects at once; nothing is left but what is read only on purpose (step 9, G-28); **MCP complete** |

Whether Claude Code subagents already inherit a parent's stdio servers was checked for Phase 4
(2026-12-17, Claude Code's subagent docs at code.claude.com/docs/en/subagents): they do. A
subagent gets the main conversation's MCP tools, and a server it names by string shares the
parent's connection, so one stdio server already serves a session and its subagents (some issue
reports say subagents miss MCP tools in some setups). HTTP is for what stdio cannot do: several
sessions or clients (two Claude Code windows, an editor, a script) sharing one warm process, its
snapshot, scans and tasks.

## Phase 1 notes

- The conflict scan is kept in memory while every plugin's size and modified time, and the cfgs',
  are unchanged. `from_cache` in the answer says which.
- `sort_plan` returns moves biggest-jump first so a 600-plugin order's page one is the useful one.
- Tools run on `spawn_blocking`; the scans use the cores' own thread pools.

## Phase 2b notes

- The tools call what the Tauri commands call (`fields::diff`, `resources::detect`,
  `journal::resolve`/`scan`, `backups::scan`, `records::report`). The one core change is the
  shared cache's: `keycache::open`, `FILE`, the load-order signatures and `put_last`/`last` (the
  program's `scan_cache` now opens the file through `open`, and its two scans keep their reports).
- `cell_coverage` comes from the record scan (CELL, LAND, PATH), not viewcore's `World`, so the
  map's reference-heat modes are not in it.
- Three caches, each with its own freshness stamp: records (cfgs and plugins), loose files (cfgs
  and each data folder's own entry, plus `rescan`, since a file changed deep in a folder does not
  touch the folder's time) and journal (cfgs and plugins).
- The scans' SQLite cache is shared with the program (`--cache`, default the file in the
  program's folder as `ordercore::appdir` chooses it, beside the binary or the per-user one): plugin keys and record spans (so `record_diff` is a seek each), and each one's last
  record and loose-file report, kept by load-order signature (`keycache::put_last`, `last`). The
  program writes its report after a Conflicts-page scan; the record scan reads the same plugins
  (`OpenmwCfg::plugins`, groundcover included). A GUI-hosted server can open the same file.
- `engine` holds no MCP types: `Document` and `prompts::render` are plain Rust, so another front
  end (the GUI, HTTP) can serve the same answers.

## Phase 3 notes

- The writes are in `write.rs`, the merges in `tasks.rs`. Each calls what the CLI and the program
  call: `plain::write_cfg`/`write`/`write_exported_cfg`/`write_toml`, `plan::export`,
  `backups::restore`, `authoring::append_user_rule`, `service::build_merged_lands`,
  `mergeobjects::run`. No core change.
- The dry run's diff comes from the cores' own pure functions (`cfg_with_order`, `ini_with_order`,
  `list_with_order`, `plugins_txt_with_order`, `customizations_toml`, `cfg_segments` +
  `splice_cfg_lines`, the export's dry run for the TOML); `append_user_rule`'s from the writer run
  on a scratch copy. The write is the writer itself, so a diff and a write cannot disagree on what
  the writer does, and the token fails if the files changed in between.
- `confirm_token`: SHA-256 (`sha2`, already in the build) of a secret drawn at start, the tool, its
  arguments, each file's new bytes, and the size and modified time of every file touched; 128 bits
  shown. A merge's token covers its options, the cfgs, every plugin and the output, taken when the
  dry run starts.
- One writer at a time: an atomic flag whose guard moves into a merge's thread, so a merge holds it
  until it ends (the merges also share the counting allocator's peak window).
- `restore_backup` copies the original as it is first (`.bak-<stamp>`), which the Backups window
  does not; `append_user_rule` copies the rule file first, so `restore_backup` undoes either.
- Tasks are the server's own tools (`task_status`, `cancel_task`), not the MCP tasks extension,
  so every client can poll them. Merge Lands' cancel is the core's `cancel` flag; Merge objects has
  none.
- `main` reads the local offset, then builds the tokio runtime by hand (no `#[tokio::main]`).
  `WRAITHGUARD_MCP_NOW` fixes the clock for the tests, as `WRAITHGUARD_CLI_NOW` does for the CLI's.
- Left out on purpose: `--sort-data-paths` (data= ordering), a Morrowind.ini's "restore dates",
  disabled plugins/data, Merge Lands' fork config, cell-ignore lists and seam repair, and Merge
  objects' filters and patch switches. Each is an argument away; see below. (Since then: restore
  dates is `restore_plugin_dates`, G-06, and Merge objects' filters and switches are G-13.)
- Checked for real on 2026-12-17, on a cloud machine with the program's Linux libraries: the whole
  workspace builds, program side included. The server ran as a stdio server against the fixtures
  (`ui/tests/fixture`, `tests/ingame`, `tests/fixtures/mwedit`, two data folders sharing a mesh,
  `testdata/mlox_*.txt`): every tool, resource and prompt answered, each write's dry run, apply,
  wrong and reused token. The program's own scans (`conflicts_scan`, `conflicts_resources` through
  `wg-view-serve`, the same command bodies the program runs) showed in a new server's report
  resources through the shared cache. The program starts under Xvfb. To close what those fixtures
  could not show, `tests/fixture` (examples/make_fixture.rs) adds a quest, land two plugins change
  in one cell and conflicts of five record types; against it, 81 checks passed and Merge Lands wrote
  (its `masters` model; `load_order` measures Land B against Land A, so B's flat north-west reads
  as undoing A's rise, the merge equals Land B and nothing is written). Not covered: a real game
  install, MO2 and Morrowind.ini setups end to end (the tests cover those), and clicking the
  program's own Conflicts page.
  `--read-only` now refuses each write's dry run too, so a merge starts no task it could not finish.

## Phase 4 notes

- `cargo build -p wraithguard-mcp --features http` adds `--http ADDR`: rmcp's streamable HTTP
  server (`transport-streamable-http-server`), served by hyper's HTTP/1 directly (no axum), at
  `http://ADDR/mcp`. Without the feature the flag says how to get it; stdio is unchanged. The
  release packages' server is the http build (`build-app.yml` builds it last, after the tests).
- Only this machine's clients: `ADDR` must be a loopback address (`127.0.0.1:PORT`, `[::1]:PORT`,
  or a bare port); a name is refused, so nothing resolves it elsewhere. rmcp refuses a `Host` that
  is not a loopback name (DNS rebinding), and the server refuses any request with an `Origin`
  (403): a page in a browser is never a client.
- The bearer token: `WRAITHGUARD_MCP_TOKEN` (32 characters or more), or else a fresh one printed on
  stderr at start (never on stdout). It is compared in constant time; a request without it gets
  401 and `WWW-Authenticate: Bearer`, another path 404.
- Read-only unless `--allow-write`; the refusal names both flags. `--allow-write` without `--http`,
  or with `--read-only`, stops the server before it starts.
- One writer per cfg, across processes: besides this server's own flag, a write or merge takes
  `wraithguard-mcp-<hash>.lock` in the temp folder (the setup's canonical path, hashed) with
  `File::try_lock`, so a stdio and an HTTP server on one setup never write at once. A lock file
  that cannot be made leaves only this server's flag, said on stderr.
- One immutable load-order snapshot (`engine::load`), shared by every call and client (stdio
  too), read again only when a file it came from changes: the cfgs (an MO2 profile's whole
  folder), the data folders and each plugin (time and size).
- Each client has its own session (rmcp's stateful mode: an `Mcp-Session-Id`, answers as
  server-sent events); the sessions share one `Wraithguard`, so its scans cache and merge tasks.
- Tests: `tests/http.rs` (the real binary on a free port, in plain HTTP/1.1: the gate, a fresh
  token, two clients sharing one read-only server, a confirmed merge with `--allow-write`, the
  flags), and unit tests for the snapshot and the lock. CI builds, lints and tests the feature.
- Left out: TLS (loopback only), rmcp's stateless mode and resumable streams, and a GUI-hosted
  server (TODO, "Reachable from the GUI").

## Phase 5 notes

- The Editor is the program's own: `editor.rs` opens `editcore::links::Links` (the Editor links the
  program's Editor page calls) on the load-order snapshot and the journal, and answers through its
  links (`editSearch`, `editSearchAll`, `editRecord`, `editSet`, `editSetMany`, `editRevert`,
  `editPending`, `editBuildInfo`, `editBuildCheck`, `editBuild`, `editBuildStatus`). It opens again
  when the snapshot, the code page or the journal changes. Nothing in a core changed.
- The journal (`--journal`, default beside the server, where the program keeps
  `wraithguard_patch_journal.json`; `--no-journal`: memory only) is shared with the program's Editor:
  each side reads it again when the other changed it (`Links::sync`), checked with the program's own
  command layer (`wg-view-serve`'s `editor_open`/`editor_link`) both ways.
- `queue_edit` and `revert_edit` change only the queue: no token, but refused in a read-only server.
  A change to a value the record already has answers `changed: 0`.
- `build_patch` is the Editor's Build patch: where it goes is the program's choice (`editBuildInfo`'s
  `suggested`: the last patch, or `Wraithguard Patch.esp` in the highest-priority data folder), never
  a model's. The dry run names it, the mode (`new`/`append`/`replace`; `inplace` is left out) and what
  it holds, and its token hashes the mode, the queue and the target's size and time. Confirmed, it
  runs as a task over `editBuild`/`editBuildStatus`; the queue is spent. The patch is not added to
  the load order (`apply_sort` and the user decide that).
- `mesh_optimize` and `mesh_check` are the Tools page's Mesh optimizer and Check meshes over
  `conflictcore::nif_batch` and `nif_repair`, as the program's `meshopt_*` and `meshcheck_*` call
  them, as tasks (a first run reads every mesh). Where the copies go is named at start
  (`--optimize-out`, `--repair-out`), never by a model; without it a tool only measures or checks.
  A setup's data folder is refused as the output unless it holds only what these tools write, and
  the output folder is left out of the inputs, as in the program. The token hashes the options and
  every mesh file and archive read. Measurements and checks go into the shared scan cache under the
  program's own tags, so either side's run is the other's lookup. `cancel_task` sets
  `nif_batch::STOP`: the writers stop at their next mesh.
- Left out for now: record creation, duplication, deletion and references (`editInsert`,
  `editDuplicate`, `editDelete`, the cell links), Verify, Test in OpenMW, the Use Report.

## Gap notes

- G-01: `undo_edit` is the Editor's `editUndo`/`editRedo` (a step is any queue change, this server's
  or the program's, read from the journal); `pending_edits` gains the step counts (`editRevision`).
  `remove_master` and `rename_master` are the Tools page's master tools over `toolscore::masters`
  (the bytes worked out in the dry run, written by `editcore::plugin_io::write_whole` as the program
  writes them, with its one-time `.premaster.bak`). The plugin and the new master are named, never a
  path, and found through the setup's plugin index. Unlike the program, the plugin keeps its date
  (one microsecond later, so the scans' caches see the change): in a Morrowind.ini setup the dates
  are the load order. The token covers the plugin and, for a rename, the new master's size.
- G-02: `record_uses` is the Editor's `editUses` (the Use Report) and `verify_edits` its
  `editVerify`. The Editor now opens as the program's does, with the Use Report's index
  (`wraithguard_use_index.sqlite3`) and the record cache (`wraithguard_record_cache.sqlite3`) beside
  the journal, so both are shared with the program. Verify's file check is the setup's data folders
  walked and its archives' entries read (`gardenfell-bsa`, already in the build); it does not open
  sound files (the program decodes them with `viewcore::audio`) or add the original engine's
  older-loose-file notes (`viewcore::vfs`).
- G-03: `take_version` is the Conflicts page's Use this record / Use this field (`conflicts_patch`)
  and `take_plugin_fields` the plugin view's Merge fields (`conflicts_plugin_bulk` and `_apply`, over
  `conflictcore::summary::bulk_candidates` and `bulk_takes`). Both write the journal through
  `editcore::queue::PatchQueue` as the program does, after asking the Editor for its revision (so its
  own changes are in the file) and under one lock; the Editor then sees the change as one undo step.
  The records are read from the record scan's offsets (`keycache::record_at`), not opened whole.
  Without a journal (`--no-journal`) they refuse: the choice has nowhere to go.
- G-04: `new_record` is the Editor's `editInsert` (New) and `editDuplicate` (Copy); `delete_record`
  sets the DELETED flag through `editSet` as the record page's Delete record does, takes it off again,
  or calls `editUndelete` for a record a plugin deletes. The program's refusals come along: the
  Construction Set's default objects, and the player (which the program asks about first; the
  server refuses it). `record_view` now gives a field's queued value and its source beside the
  winner's value, which it had dropped; `pending_edits` marks the records the patch makes.
- G-05: `cell_references` lists a cell's placed objects from the Editor's own session (each plugin's
  CELL record, resolved by `Session::winning_reference`, `ordercore::refs`), not from the Cell View's
  world (`editor_cell_refs_bytes`, which needs viewcore): `Session::cell_versions` is taken out of
  `find_ref` for it, an extraction. It gives no owner column (the Cell View reads each plugin again
  for that); `reference_view` has the owner fields. `reference_view` and `queue_reference_edit` are
  the reference dialog's `editRef`, `editRefSet` and `editRefRevert`. The fixture's hall now has
  placed objects: Base places the guard and a cup, Tweaks moves the cup, Tweaks 2 deletes the guard
  and places a cup of its own.
- G-06: the Tools page's file tools. `delete_backups` (Delete Backups, `toolscore::backups::delete`,
  only over what `list_backups` lists), `restore_plugin_dates` (the Load order page's Restore dates,
  `ordercore::plain::restore_dates`, a Morrowind.ini install only) and `sync_master_sizes` (the
  master-size fix, `toolscore::tes3cmd::sync_master_sizes`, worked out on a copy for the dry run),
  each in two calls. Locating a file needs no tool: `list_load_order` gives each plugin's path,
  `file_conflicts` each loose file's copies, and `list_backups` each backup's; showing one in a file
  manager is the GUI's.
- G-07: `append_warning_rule` is the rule maker's `loadorder_author` append: the rule from its JSON
  fields, its expressions read from rule text by `authoring::expr_from_text`, written by
  `append_authored_rule` (the user rule's two calls, now shared as `append_rule`). So an appended
  warning shows, the plain `sort_plan` now runs `predicates::check_predicates` over the rule files and
  the planned order, as the MOMW plan does; `plan::load_rules_raw_text` is made public for it, an
  extraction. (The program's plain sort shows no warning rules yet.)
- G-08: `plugin_conflicts` is the Conflicts page's plugin view (`conflicts_by_plugin`,
  `conflicts_plugin_group`): `group_by_plugin`'s types, `judge` over each record's versions read
  through the shared cache, `tally` and `worst_this`. The program's `conflicts_verdicts` (every
  record's verdict as one byte each) has no tool of its own: a plugin's view carries the same verdicts.
  Export CSV is two resources, `wraithguard://report/records.csv` and `files.csv`, from the scans this
  server holds (`conflict_csv`, `resources::csv`), not files written to a path a model names. The loose
  files' mesh columns stay empty, as the server does not measure meshes in a file scan.
- G-09: `list_saves` and `save_check` are the Tools page's save checker (`save_check`, `save_compare`):
  the saves folder is fixed at start (`--saves`), as the setup is, and a save is picked by the path
  `list_saves` gives. The report is the program's own, `save::report` or `save::report_diff` with the
  load order's content files and data folders, two saves of one character compared older first. The
  fixture's two saves are minimal made-up ones: a real save's references and scripts are not covered.
- G-10: `texture_compare` and `land_surfaces` are the Conflicts page's texture comparison and land
  surfaces (`conflicts_texture`, `conflicts_land_surfaces`), and the first tools to answer with
  pictures: PNG images after the JSON (written by `png.rs` with deflate's stored blocks, so no
  compressor joins the build). To decode a texture as the viewer does without the viewer's engine
  (its Lua and physics), viewcore's `img` and `bcx` moved, unchanged, into a crate of their own,
  `imgcore`, which viewcore re-exports; `img::first_level_rgba` is the GUI's `cf_rgba` taken out
  of the Conflicts commands. A texture is named by its path in the loose-file scan, never a path
  of the model's own, and read only from the folders that scan lists. The land surfaces include
  every plugin with heights in the cell, its master's flat ground too, as the page does; the
  fixture's two land plugins raise corners that do not overlap, so its strategies agree.
- G-11: `tes3cmd` and `tes3cmd_undo` are the Tools page's tes3cmd (`tools_tes3cmd`,
  `tools_tes3cmd_undo`), always the built-in engine (`toolscore::tes3cmd::run` with
  `Engine::Builtin`): the external tes3cmd runs a program, and a command that needs Perl is refused.
  The plugins named are copied into a scratch folder and tes3cmd runs on the copies, the dry run and
  again with the token, whose seal holds the bytes it would write; the masters are read where they
  are. Each changed plugin is diffed with `toolscore::recdiff`, backed up and written with its date
  kept. No flag may name a file or folder or run a program, and no plugin is named among the flags,
  so tes3cmd reads and writes only the plugins in `plugins`. The undo is kept in memory while the
  server runs, by plugin: the backup, a digest of what was written and the record changes, and
  `recdiff::undo` puts records back only while the plugin is still what tes3cmd wrote. A note beside
  the backup (`name.bak-<stamp>.tes3cmd.json`: the plugin's name and that digest) lets a later server
  undo it too, the changes diffed again from the backup; Delete Backups takes the note with its backup.
- G-12: `merge_to_master` is the Tools page's Merge to master (`tools_merge_master`,
  `toolscore::mergemaster`), as a task like the other merges, since a whole list of plugins can take
  a while. The program asks where to write with a file picker; here `out` is only a file name, put
  beside the master (or the list's first plugin), where that picker starts, and never the name of a
  file being merged. A file already there is backed up as the server's other writes are
  (`name.bak-<stamp>`, which `list_backups` lists) rather than the program's one-time
  `.premerge.bak`. The token covers the arguments, the cfgs, the files merged and the output.
- G-13: `merge_objects` takes the Tools page's options (`tools_merge_objects`): the fixes, inclusive
  inventories, plugins left out and id filters go to `editcore::mergeobjects::Options` as the page
  passes them. A filter line not of the form `regex = true|false` is refused before the task
  starts (the core would skip it with a warning); a regex that does not compile is still the
  core's warning in the task's lines. `out` is a file name in the folder the merge writes into.
  The merge leaves its own output out, so a name of another plugin would be overwritten by a merge
  that never read it: only the default names, or a plugin whose header says Merge objects made it,
  are written over. The token covers every option.

- G-14: `merge_lands` takes what the Land page and the CLI's `--merge-*` flags have: `ignore_plugins`
  (file names, instead of the fork's default list), `cell_ignore` and `cell_ignore_by_plugin`
  (`X,Y;X,Y`, and `PLUGIN=X,Y;X,Y`, read by `pipeline::parse_cell_list`), `repair_seams` with
  `seam_except` (`ExistingSeams`), `keep_world_map`, `strict_steps` (no clamping) and `fork_config`
  (`landcore::forkconfig`: `merged_lands.toml` found beside the cfg or in OpenMW's config folder, as
  the CLI finds it). Layered as the CLI layers them: the fork's file first, what is given here over
  it. No path comes from the model: plugins are file names (a folder to leave out is the fork file's
  to name), and the fork's `output_file_dir` is not used, so the merge still writes into the data
  folder holding most of the load order; the task says so when the file names one. The token is the
  SHA-256 over the options as resolved (`MergeOptions`'s debug text, the fork file's content
  included), so another set of options, or a changed `merged_lands.toml`, is another merge.

- G-15: `apply_sort` takes the Load order page's export options. `order` replaces the sort's order
  (it has to name every plugin of the sorted order once; rules are not re-checked, as in the page),
  `disabled_plugins` opts plugins out (`#content=` in an openmw.cfg, left out of a Morrowind.ini's
  `[Game Files]`, off in an MO2 profile's `plugins.txt`, a `removeContent` in the customizations
  TOML), `sort_data_paths` puts an openmw.cfg's `data=` lines in the order their plugins load
  (`plain::data_order`, the same call the CLI's `--sort-data-paths` makes) and `disabled_data`
  writes `#data=` for folders the setup lists (a choice among `list_load_order`'s data section,
  never a path of its own; a folder whose line is in another cfg of the chain is refused). The dry
  run's diff is made by the same pure functions the writer uses (`cfg_with_data` is now public), and
  the token covers the options. For a MOMW plan `order` replaces `plan.final_order` in both the cfg
  and the TOML, `disabled_plugins` is for `target` `toml` (the cfg has no `removeContent`), and the
  two data options are G-28's (below).

- G-16: land metadata. `land_meta` and `land_meta_write` read and write a plugin's
  `.mergedlands.toml` through `landcore::meta`, as the Land page's Merge Settings editor does
  (`meta::write_settings`: the header and every layer spelled out); the plugin comes by name, never
  a path, layers not named keep what the file says, the dry run shows the whole file as a diff, and
  a file already there is backed up. `land_merge_settings` is the page's `land_merge_home` and
  `land_merge_fork_config`: where the merge writes, the default list left out and the fork's file
  that `merge_lands`' `fork_config` reads, found in the same folders (`engine::fork_folders`, now
  shared by both).
- G-17: many placed objects in one step. `queue_reference_edits` is the Editor's `editRefsSet`, the
  call the Cell View makes when a group is moved, turned or scaled together: a list of changes, each
  a placed object (cell, origin, refr) or a new one (cell, uid), a field and its value. Each field
  is checked against `editcore::places::REF_FIELDS` before anything is queued (so the list grows with
  the Editor's, `disabled` included once the tes3 fork has it), the links call is all or none, and
  the queue's batch makes it one undo step. At most 5000 changes a call (the Editor's own test moves
  about 600).

- G-28: the last two gaps. **Verify's sound decoding and archive-date notes:** the program's own Verify
  (`editor_link` for `editVerify`) opens the sounds records name with `viewcore::audio` and adds the original
  engine's older-loose-file notes, which the standalone server did not link `viewcore` to make. The bridge's new `verify`
  op asks the page's Editor for `editVerify` and sends back only the findings the server cannot make: the sound
  ones (on `sound_path`) and the `Archive` notes. On the hosted server `verify_edits` gains `program`
  (`sound` errors first, `archive_dates`, their totals, capped at 200 each; a note when the window could not
  be read, e.g. the Editor not open there). No new tool, so the count stays 86. The standalone server makes
  the same answer itself (step 9). **A MOMW plan's data= options:** they were
  refused only because the plan had to be computed with `PlanArgs::sort_data_paths` (which fills
  `plan.data_result`) and `disabled_data` needed lines to name; the program's export does both
  (`loadorder_compute` with `sortDataPaths`, then `loadorder_export` with `dataOrder`, only when the plan has
  a data result, and `disabledData`). `apply_sort` now does the same: `engine::momw_plan_with`, the data lines
  the plan would write (`data_result`, else `data_order`), `disabled_data` matched to one of them by line or
  by folder (`normalize_data_path`, never a path of its own), `dataOrder` the plan's lines without the
  opted-out ones, and `disabledData` for the TOML's `removeData`. As in the program, the cfg's data= lines
  are rewritten only when the plan inserts data= lines of its own (from the customizations TOML or MOMW's data
  paths); with none, `sort_data_paths` says so in the notes and changes nothing, and `disabled_data` alone is
  a `removeData` in the TOML (`target: toml`; on the cfg it is refused, saying why). The token covers both
  options. Covered end to end on the fixture only for the case with no inserted lines (the cfg unchanged,
  `removeData` in the TOML); a plan with inserted data= lines is covered by the core's tests, not by a
  server test.

## Static's test (2026-12-18)

Static ran the 5.0.7 server against a copy of `tests/fixture` with a small stdio client
(`MCP-TEST-PLAN.md`, `mcp_smoke_client.py`, outside the repo). What came of it:

- **Refusals are the tool's own answer.** Every tool's refusal was a JSON-RPC error (-32600), and
  his client showed nothing for one, so `queue_reference_edit` with `field: position` looked like an
  empty answer. A tool now answers a refusal as a result with `isError: true` and the message as its
  text (MCP's tool execution error, which the model is shown); `run` and `blocking` in `server.rs`
  return a `Refusal` (the message). Resources and prompts still answer a JSON-RPC error.
- **No argument is dropped.** Every tool's arguments are `deny_unknown_fields`: a name the tool does
  not take is refused with the ones it does (rmcp answers it as a tool error too). Before,
  `queue_reference_edit` with `position: [...]` and no `field` took back every queued change to the
  object.
- **Field names:** `queue_reference_edit` checks the field when it takes a change back too, and takes
  `position` for `translation` (`cell_references` calls the object's place `position`). `queue_edit`
  on several records refuses when every one was refused (`nothing was queued: id: why`), and lists a
  refused record as `id: why`, not as JSON in a string.
- **Two writes in one second:** the second was refused, its backup's name taken. Each write of the
  server now takes a stamp no earlier write had (the next second when the clock has not moved; the
  writes are one at a time), and a backup whose name is there already (another process's) takes the
  next free second, so every backup keeps the name the Backups list reads.
- **A dry run's task holds the writer's place** (a merge's or mesh tool's, until it ends). That stays
  (the merges share the counting allocator's peak); the refusal now names the task, and the tools'
  descriptions say so.
- **`build_patch` answered before the file existed.** The confirmed call now waits up to 20 seconds
  for its task (Static) and answers `state: done` with `written` and the summary, or `state: running`
  with the task to poll. The merges and mesh tools still answer at once: they run for minutes, and
  their dry runs are what the user reads first.
- **Where the patch goes:** as the program's Editor suggests it (`editcore::buildjob::build_info`):
  the patch last written, else `Wraithguard Patch.esp` in the first data folder of the highest
  priority, which in a mod-per-folder setup is the last mod's folder. The program offers every data
  folder and a file picker beside that; the server offers only the suggestion. Adding the patch to
  the cfg stays the user's (the dry run says how).
- **Still not run against a confirmed write:** `merge_to_master`, `merge_objects`, `merge_lands`,
  `mesh_optimize`, `remove_master`, `tes3cmd_undo`, `delete_backups`,
  `apply_sort target=toml`, the HTTP transport, a Morrowind.ini setup, and the texture, mesh and land
  tools on real data (the fixture's DDS and NIF files were placeholders then; its cup is a real
  tiny NIF and DDS now). `cancel_task` is covered now (`cancel_task_names_a_task_it_does_not_know_and_one_that_has_ended`
  and `a_cancel_stops_merge_lands_and_cannot_stop_a_merge_to_master`, which hold the answer and the end to each other
  whether the cancel landed while the task ran or after it ended), and so is a standalone-game install, a total
  conversion with no Morrowind and an `.omwgame` as its game file in a data folder of its own
  (`a_standalone_game_install_loads_with_its_game_file_first_and_no_morrowind`: the game file first, the masters check
  naming each dependent of the old master until `rename_master` points them at it, then conflicts, the sort and a
  record's winner as on any install). `tests/stdio.rs` covers
  most of these on its own fixtures; Static's run did not. Also unchecked: what the patch writes for
  a `take_version` entry (`pending_edits` shows `data.value: null`).

- **Edit a plugin and in-place builds (Static: add it).** `edit_plugin` sets the queue's `active` plugin
  (`editActive`, the program's own link); `editor::links` opens the Editor with it read last
  (`with_active_last`, the program's `withActiveLast`) and opens it again when the choice changes,
  here or in the program. The journal keeps the choice only while the queue holds something (an
  empty queue removes the file), so the server keeps it too, as the program's page does, and gives
  it to an Editor opened again unless the journal's queue is another plugin's. `build_patch` then
  defaults to `inplace` into that plugin (`editcore::build::prepare_in_place` refuses another
  file), and keeps its date a microsecond later as `write_plugin_keeping_date` does; the
  program's own Build patch leaves the date at now (TODO, "The program's master tools change the
  plugin's date", applies to it too).
- **`build_patch`'s `folder` (Static: add it):** one of the setup's data folders, matched as
  `apply_sort`'s `disabled_data` matches them (`write::listed_data`), never a path of the model's
  own; the patch's default name in it. The token's options carry the target.

- **New objects in a cell (Static: add it).** `place_object` is the Cell View's placing through
  `editPlaceMany` with one item (one undo step; an exterior object goes in the square it stands
  in, the scale set in the same step), its tag found as `queue_edit` finds one; `edit_new_object`
  is `editNew`, `editNewSet` and `editNewRemove` on the cell and uid it answers, which
  `pending_edits` now lists for each new object (`new_object`). The fields are the placed objects'
  (`ref_field`, `position` taken for `translation`); persistence is the Editor's, by the record's
  type, as the Construction Set sets it.

- G-18: the Load order page's downloads. `update_rules`, `update_plugin_order_yml` and
  `fetch_data_paths` run the program's own flows (`ordercore::updates`, which decides what is safe
  to do with what comes back) over a small https-only `ureq` transport (`mcp/src/updates.rs`), so
  **this is the one place the server reaches out**, and only to the sources the program uses; the
  person who starts it may repoint them with the same `MLOX_RULES_URL_TEMPLATE`,
  `MLOX_PLUGIN_ORDER_URL` and `MOMW_API_HOST` the program reads. The model names no URL and no path:
  the files written are `--rules`, `--plugin-order-yml` and the new `--data-paths-cache` (also read
  by the planner), and a list name is checked to be a plain name before it goes into a request. The
  flows download, check and write in one go, so each tool runs them on throwaway copies: the dry run
  shows the diff and a token, and the confirmed call downloads again and writes (old file kept as
  `.bak-<stamp>`) only if the bytes are the same. Any other file an agent wants it fetches itself.
  When the program hosts the server (the merge-back), it passes its own transport in place of
  `Net`.

- G-19: tools that put the others together (Static: "QoL tools"), in `mcp/src/qol.rs`, all
  read-only. `setup_health` runs the masters, the sort and its warning rules, the lint, record and
  loose-file conflicts, backups and the Editor's queue, and ranks what they found in one list
  (errors, then warnings, then the rest; a check that cannot run is named, never dropped).
  `compile_script` is Script Edit's check (`editScript`, `editResult`): the program's compiler and
  its notes, by line, for a script or a response's result, on text the model gives, queuing
  nothing. `search_dialogue` walks the topics as the Editor shows them (`editTopics`, `editTopic`)
  and writes each match's conditions with the dialogue map's own wording
  (`dialogue_graph::describe_filter`). `take_snapshot` keeps a load order (beside the journal or the
  scan cache, else in memory; never in the setup) and `compare_snapshots` gives what was added,
  removed and moved (the fewest moves, by a longest-increasing-subsequence) and which plugins were
  written since; a cfg backup from `list_backups` can stand for the before. `unused_records` asks the
  Use Report's index (the program's, beside the journal) with one new query,
  `editcore::cache::Cache::unused`, after indexing what it lacks.

## Windows and CI notes (2026-12-18)

The release workflow runs the server's tests on Windows (`build-app.yml`), where the first run found
what Linux could not. All of it was in the paths and line endings, and each is now a rule:

- **A path may carry both separators.** A cfg's `data=` line is `dir/mods/20 Tweaks`; a folder walk
  adds `\`. Text built one way and compared with text built the other is a different string on
  Windows. `toolscore::backups::same_file_key` (lowercase, and on Windows `/` and `\` alike) is
  the key for "the same file": `backups::scan` and the server's folder list de-duplicate by it, or
  a backup reached through two spellings of its folder was listed twice. `pick_backup` takes a
  path in either spelling. The tests compare printed paths through `slashes()`.
- **Rule files end their lines as the platform does** (`LineEnding::platform()`: CRLF on Windows,
  as Python's text mode did), so a test reads one back with `\r\n` turned into `\n`.
- **The clippy in CI is the newest stable** (1.100 in December 2026) and takes `-D warnings`, so a
  new lint fails the build with no change of ours. The first was `chunks_exact_to_as_chunks`
  (`imgcore`: `as_chunks::<4>().0`). `tools/build_and_check_rust.ps1` now runs the `mcp` tests
  (plain and `--features http`), its release build, and clippy on `imgcore` and `mcp` (also with
  the feature), the same list CI has, so these show before a push.
- The fixtures' two saves get explicit modified times in the save checker's test: a fresh checkout
  gives every file one time, and `save_check` orders two saves older first (ties by name).

## The merge-back decision (decided: 4, both 1 and 3)

The server has proved itself on its own; where it lives from here is Static's call. The options:

1. **Keep it a binary of its own (as now).** Headless, no Tauri, shipped beside `wraithguard`; the
   program and the server share the scan cache and the Editor's journal through files. Costs
   nothing more; the GUI's open setup and page stay out of reach.
2. **Fold it into the CLI** (`wraithguard mcp ...`): one binary fewer to ship and name in a client's
   config; the CLI takes on rmcp and tokio. Nothing new becomes reachable.
3. **Host it in the program** (the `http` transport served from the program's own process, a
   setting to turn it on, the token shown there): reaches the setup and page the GUI has open and
   its in-memory state, and needs the program's command bodies that only live in Tauri wrappers
   extracted into crates first. The largest change, to the shell.
4. **Both 1 and 3:** keep the binary for headless use and add the program-hosted server later
   (TODO, "Reachable from the GUI"). To make 2 or 3 cheap whichever is chosen, the crate can become
   a library (`lib.rs` with the engine, the tools and both transports) that a binary, the CLI or the
   program each start.

**Decided (Static, 2026-12-18 and -19): 4.** "Build it", with the program passing the server its
token over loopback, and everything the list below has out of reach brought into reach through
the program, a hidden window and loopback live control. The plan, a patch per step:

1. **The library (G-20, done).** `src/lib.rs` holds the engine, the tools and the loopback
   transport (`wraithguard_mcp::loopback`: `address`, `token`, `bind`, `serve_on` with a stop
   future in place of Ctrl+C, so a host stops it with its switch); `main.rs` is the binary's
   arguments only, and the binary behaves as before.
2. **Hosting (G-21, done).** The Tools page's Claude card (and `--serve-mcp PORT`) starts the
   server in the program's process on a runtime of its own (`wraithguard_mcp::host`): off by
   default, `127.0.0.1` only, a fresh token each start handed over in-process (never in a file, unless the person keeps it, step 8),
   read-only unless the person ticks the write switch first. The setup and rule files are Setup's
   own fields, so no path comes from a model. Starting and stopping run on a thread of their own,
   since a Tauri command already runs on Tauri's runtime and may not block on another. Left open:
   the program's own message box before a start or before allowing writes, if Static wants it.
3. **The bridge (G-22, done).** The hosted server has a `gui::Bridge`: requests go to the page as
   the `wg-mcp-gui` event, `94_wg_mcp.js` carries them out with the command palette's own page,
   tool, cell and record openers and answers through `mcp_gui_answer`. Tools `gui_state` (page,
   tool, cell, setup, loading) and `gui_navigate` (a page, a tool, a cell, a record in the
   Editor). Profiles and settings are step 7.
4. **Pictures (G-23, done).** The Cell Preview and the map's heat modes read back from the page's
   own canvases as PNG (`preview_render`, `map_heat`), through the bridge, checked by the server
   (a PNG of the size the window said) and answered as images.
5. **Sounds, music and regions (G-24, done)**: `regions`, `music`, `sound_file` and
   `sound_records`, answered by the program's own commands (`commands/sound.rs`, over the world
   `viewcore` loaded) through the bridge, so there is one copy of how OpenMW plays a sound.
   **The standalone server answers them too (Static, 2026-12-21):** it links `viewcore` and calls
   the same functions the commands call (`viewcore::soundlist`, `viewcore::luascan`,
   `viewcore::openinstall`, the last two also opening the install and building its world), from
   the setup it was started on (`src/preview.rs`). The install is opened when first needed, the
   world only for the tools that read records, and both again when the setup's file or a plugin
   changes, or after ten minutes. The binary grew from 27.8 MB to 32.1 MB (Linux release, default
   features): the engine's Lua, physics and decoders are now in it.
6. **The Editor's rest (G-25, done):** script flowcharts are `script_flowchart` (the standalone
   server too) and a Lua or Teal script's charts `lua_chart` (the program's own server), from the text
   given or the Editor's. `lua_scan` lists the load order's OpenMW Lua scripts (which `lua_chart` does
   not) or the scan's findings, through the bridge's `lua` op (the Lua panel's own `readLuaScan`),
   or on the standalone server from `viewcore::luascan` itself (2026-12-21, step 5).
   Test in OpenMW is `test_setups` (read) and `test_in_openmw` (a write: a dry run through the Editor's
   new `editTestPlan` link says what would start and gives a token over that plan; the token starts
   OpenMW through the Test button's own `testRun`, answered once the game has started). No path comes
   from the model, so where OpenMW is stays the Test button's question. It is refused when writes
   are off, its dry run too (Static, 2026-12-21: the token is enough).
7. **Program state (G-26, done):** `program_settings` reads the viewer profile (the cell viewer has one, Wraithguard's)
   and, with `area` setup, the Setup page's fields (the paths read only: no path comes from a model); `change_program_settings`
   changes the settings the Preview's controls hold, after a dry run that shows each change as from and to and gives
   a token over that plan, and only when writes are allowed. Both go through the bridge's `settings` op: the page
   checks each value against its control, and applies it with `PrevSettings.setByKey`, the control taking the value
   and hearing an input or change as a click would, so the page's own listeners run and the page saves the profile
   (`flush`); the server never writes the settings file. The settable keys are `PrevSettings.applyKeys()`, the list
   `applyNative` restores through controls. **Also settable (Static, 2026-12-21):** `language` and `theme`, through
   the Settings window's own pickers (`Lang.choose`, `Themes.choose`), and the Setup page's plain-text fields,
   `setup_listname` and `setup_exclude`, typed into the Setup page's field and saved by its own Save (which writes
   the settings file). So is the grass plugin list, `setup_groundcover` (Static, 2026-12-21): plugin names one a
   line, each trimmed and the empty ones dropped as the page saves them; a line that is a path, holds a comma (the
   settings file keeps the list comma separated) or runs past 100 characters is refused. A value with a path in it is refused, and so is a Setup change while the page holds edits
   that are not saved. Not settable here (read only): window state (`panel_left`, folds) and the Setup page's paths
   and lists of paths.

8. **Driving the window for demos and tutorials (G-27, done):** Static records with OBS while Claude drives the
   program. `gui_controls` lists the visible controls (an id that is the element id or a path, label, kind, enabled,
   value); `gui_press` and `gui_set` act on one through the bridge, the element clicked or given the value and the
   input and change events fired, so the page's own handlers run; `gui_highlight` outlines one for a moment;
   `gui_capture` is a picture of the window. What changes only what the window shows is allowed in read-only mode.
   A control that writes files, starts a merge, sort or patch, launches a process or deletes is refused and the
   tool that does it with a dry run and a token is named: by `data-mcp-writes="tool"` on the element or an
   ancestor, by the id list `WgMcp.GUARD_IDS`, and, as a precaution, by the words of a button's label
   (`GUARD_WORDS`: apply, build, merge, save, delete, restore, sort, run, test in ...). The Preview settings
   (`PrevSettings.applyKeys()`) go through `change_program_settings`, and the Setup page's paths are never set from
   here. Open questions for Static: (1) the capture is page-side: the document drawn through an SVG
   foreignObject with the live canvases over it, falling back to canvases alone. A native window screenshot
   (WebView2 `CapturePreview`, WKWebView `takeSnapshot`, WebKitGTK `get_snapshot`) would be exact on each system but
   is three platform-specific calls wry does not expose; OBS can capture the window itself, so this is for
   Claude to see its own result. (2) The word list refuses by default, so a free button it catches (a "Save view"
   that only keeps a camera) needs a `data-mcp-writes` or an allow mark to be freed. (3) Preview display
   options that are profile settings go through `change_program_settings`, not `gui_set`.
   **A kept token (opt-in):** the Claude card's "Keep the same token between starts" (and `--mcp-keep-token`) makes
   the token once and keeps it in `mcp_token.txt` in the program's own folder (`ordercore::appdir`), mode 0600 on
   Unix; "New token" replaces it. Off by default; while off nothing is written.

9. **Last gaps (G-28, done):** Verify's sound and archive-date notes on the hosted server (`verify_edits`'
   `program`, through the bridge's `verify` op) and a MOMW plan's `sort_data_paths` and `disabled_data` in
   `apply_sort`, as the program's export does them. With these the server reaches everything the program does
   except what is read only on purpose (the Setup page's paths, tes3cmd's
   `--run`/`--program-file`, and files a model names). **MCP is complete.**
   **The standalone server too (Static, 2026-12-21):** its `verify_edits` makes the same `program` answer itself
   (`preview::verify`): `editVerify` with the sound files opened from the overlay, through the functions the
   program's `editor_link` calls (`viewcore::soundlist::sound_problem`, `viewcore::vfs::older_loose_notes`). If the
   install cannot be opened, `program` is absent and `notes` says why.

`--mcp-headless` starts the program with its window hidden and the server on: renders without a
desk (Xvfb on Linux), and how the steps are tested in the cloud.

## Not reachable through the server yet

Nothing, but what is read only on purpose (G-28, 2026-12-21; MCP is complete). What the program shows or
does that no tool, resource or prompt reaches, by page:

- **Cell Preview:** nothing left from the program's own server. (The 3D cell and the map's heat
  modes are `preview_render` and `map_heat`, G-23; sounds, music and regions are `regions`,
  `music`, `sound_file` and `sound_records`, G-24.)
- **Load order:** nothing left. (The rule maker's warning rules are `append_warning_rule`; the export's
  options, a MOMW plan's data= options too, are `apply_sort`'s, G-15 and G-28; MOMW's online rule and list
  updates are `update_rules`, `update_plugin_order_yml` and `fetch_data_paths`, G-18.)
- **Conflicts:** nothing left. (Texture comparisons and land surfaces are `texture_compare` and
  `land_surfaces`; the plugin view and its verdicts are `plugin_conflicts`; Export CSV is the
  `.csv` reports. Use this record / field and Merge fields are `take_version` and `take_plugin_fields`.) (The mesh optimizer and Check meshes are `mesh_optimize` and
  `mesh_check`.)
- **Editor:** the text tables (File > Export Data and Import Data): their links `editTableExport`, `editTablePreview` and
  `editTableImport` (`editcore/src/links.rs`) are the natural tools `export_table` and `import_table` (a preview unless told
  to go on; into the pool). Not built.
- **Editor, the rest:** nothing left. (Verify's sound decoding and archive-date notes are `verify_edits`' `program`
  answer, G-28, on both servers. A
  script's flowchart and a Lua script's charts are `script_flowchart` and `lua_chart`, the Lua scan is
  `lua_scan`, and Test in OpenMW is `test_setups` and `test_in_openmw`, G-25.) (Finding and
  reading records, queuing field changes, new, copied and deleted records, a cell's placed objects and
  changes to them, new objects placed in a cell, the plugin being edited, undo/redo, the Use Report, Verify
  and building the patch (in place too) are `find_records` .. `build_patch`, `place_object`, `edit_new_object`, `edit_plugin`, `new_record`, `delete_record`, `cell_references`, `reference_view`,
  `queue_reference_edit`, `queue_reference_edits` (many at once), `undo_edit`, `record_uses` and
  `verify_edits`.)
- **Land:** nothing left. (Land metadata is `land_meta` and `land_meta_write`, and the page's
  Merge Lands settings `land_merge_settings`, G-16; Merge Lands' plugin and cell ignore lists, seam
  repair, world maps, strict steps and OpenMWMergedLands' settings are `merge_lands`' options, G-14.)
- **Tools:** nothing left. (Merge objects with its filters and patch switches is `merge_objects`; Merge to master is `merge_to_master`; tes3cmd and its undo are `tes3cmd` and `tes3cmd_undo`;
  removing and renaming a master are `remove_master` and `rename_master`; deleting backups, restoring plugin dates and syncing master sizes are `delete_backups`, `restore_plugin_dates` and `sync_master_sizes`; the save checker is `list_saves` and `save_check`.)
- **Program state:** nothing left but what is read only on purpose: the Setup page's paths (named at start,
  never by a model). The program hosts the server (G-21); the page and setup it
  has open are `gui_state` (step 3), its profile and settings `program_settings` and `change_program_settings`
  (step 7).
