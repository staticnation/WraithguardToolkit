# wraithguard-mcp

An [MCP](https://modelcontextprotocol.io) server (stdio, or streamable HTTP in a build with the `http`
feature, which the release packages carry) over the Wraithguard core crates, so an
assistant such as Claude can read a Morrowind/OpenMW load order, plan a sort, lint it and scan its
record and loose-file conflicts, diff one conflicting record, map which plugins touch which cells,
trace journal chains, list backups, check masters and explain why a plugin sits where it does.
It can find and read records as the Editor shows them, queue changes in the Editor's queue (the same
queue the program's Editor shows) and build them as a patch plugin, and run the Tools page's Mesh optimizer and
Check meshes.
It can also write, always in two calls: apply a sort, restore a backup, append a rule to the
user's own rule file, run Merge Lands and Merge objects, build the Editor's patch, and write optimized or repaired copies of meshes. The first call is a dry run that shows
what would change and returns a token; only the second, with that token, writes.

It is its own binary and crate (`viewer-shell/mcp`); it depends only on `ordercore`,
`conflictcore`, `toolscore`, `editcore` and `landcore`, never on the viewer shell, so it builds headless like
`cli`. The release packages carry it beside `wraithguard` (`.github/workflows/build-app.yml`).
See [PLAN.md](PLAN.md) for the design and what comes next.

## Run

```
wraithguard-mcp --setup <openmw.cfg | Morrowind.ini | mo2:FOLDER[|PROFILE]>
                [--rules <FILE|FOLDER>]... [--exclude <PATTERN>]...
                [--cache <FILE> | --no-cache]
                [--toml <FILE>] [--user-rules <FILE>] [--read-only]
                [--journal <FILE> | --no-journal]
                [--optimize-out <FOLDER>] [--repair-out <FOLDER>] [--saves <FOLDER>]
                [--http <ADDR> [--allow-write]]          (a build with --features http: the release packages')
```

- `--setup` is the one setup the server reads. It is fixed at start: **no tool takes a path.**
- `--rules` are mlox rule files (or folders of `*.txt`), lowest priority first. `sort_plan` needs them.
- `--exclude` leaves plugins out of the conflict scan and the lint (same patterns as the CLI's).
- `--cache` is the scans' cache to share with Wraithguard Toolkit: `wraithguard_scan_cache.sqlite3`, which the program
  keeps in its own folder. Without it the server looks in that folder as the program chooses it (`ordercore::appdir`):
  beside itself, where the release packages put both programs, or, when that folder is read-only, the per-user
  Gardenfell folder the program then uses (`%APPDATA%\Gardenfell`, `~/Library/Application Support/Gardenfell`,
  `~/.local/share/gardenfell`).
  `--no-cache` keeps the scans in memory only.
- `--toml` is the customizations TOML `apply_sort` writes with `target: toml` (default: the `--customizations` file).
- `--user-rules` is the user's own mlox rule file `append_user_rule` and `append_warning_rule` append to. List it last among `--rules` too, so
  the sort reads it and its rules win.
- `--read-only` makes every tool that writes refuse, its dry run included (a merge starts no task).
- `--journal` is the Editor's queue, `wraithguard_patch_journal.json`, which the program keeps in its own folder.
  Without it the server looks in the program's folder, as for `--cache`. `--no-journal` keeps the queue in memory only.
- `--optimize-out` and `--repair-out` are the folders `mesh_optimize` and `mesh_check` write their copies into (the
  Mesh optimizer's and Check meshes' "Write into"): a new, empty folder, added last among the data folders to use the
  copies. Without one the tool only measures or checks. A data folder that holds more than these tools write is
  refused, so no mod's own mesh is written over, and the folder is left out of the meshes read.
- `--saves` is the folder of the game's saves that `list_saves` and `save_check` read: OpenMW's `saves` folder, with
  a folder per character (Morrowind's `Saves` folder of `.ess` files works too). Without it the two tools refuse. A save is named by the path `list_saves` gives, never by
  a path of the model's own.

stdout carries the protocol only; the server's own messages go to stderr.

### Over HTTP

A build with the `http` feature (the release packages' server, or `cargo build -p wraithguard-mcp --features http`) can serve one
warm process to several clients at once, such as two Claude Code sessions, so the load order, the
scans and the merge tasks are read or run once for all of them. A single session does not need it:
Claude Code's subagents already share their session's stdio server.

- `--http ADDR` serves `http://ADDR/mcp` instead of stdio. `ADDR` is a loopback address only
  (`127.0.0.1:8765`, `[::1]:8765`, or just a port), so only this machine's clients reach it.
- Every request carries `Authorization: Bearer <token>`. The token is `WRAITHGUARD_MCP_TOKEN` (32
  characters or more) when it is set; otherwise the server prints a fresh one on stderr at start.
- A request from a browser page (any `Origin`) or for another host name is refused, so a web page
  cannot reach the server through the user's browser.
- It is read-only unless `--allow-write`: the tools that write refuse, their dry runs included.
- Writes are one at a time per setup across servers: a stdio and an HTTP server on the same cfg
  never write it at once (a lock file in the temp folder).

### From the program

The program serves the same server itself: the Tools page's **Claude** card starts it on
`127.0.0.1` at the port you give, for the setup the Setup page has, with a fresh token each start
(never written to a file unless you tick **Keep the same token between starts**, below), and copies the `claude mcp add --transport http` line, a `.mcp.json`
entry or the token for you. It is read-only unless you tick **Allow the tools that write** before
starting; Stop, or closing the program, ends it. `wraithguard-toolkit --serve-mcp 8765` starts it
with the program (add `--mcp-allow-write` for writes) and prints the address and token on stderr.
The code is `wraithguard_mcp::host`; `tests/host.rs` starts and stops it, from another runtime too.

**Keep the same token between starts** (off by default; `--mcp-keep-token` on the command line) makes the token
once and saves it on disk, in `mcp_token.txt` in the program's own folder (the one the settings are in), readable by
you alone where the system allows it (mode 0600 on Unix; on Windows the folder's own rights). Every start then has
that token, so a client's saved config (the Claude desktop app's MCP entry) keeps working after a restart. **New
token** replaces it and starts the server again on the same port. With the option off, no token is ever written.

The program's server also reaches its window: `gui_state` says what it shows and `gui_navigate`
opens a page, a tool, a cell or a record there, as the command palette would; `preview_render` and
`map_heat` answer pictures of the Cell Preview and of the world map's heat; `regions`, `music`,
`sound_file` and `sound_records` read the world's sounds as the Preview plays them. They change what the
window shows, never a file, so they work read-only too. The standalone server has no window, but
answers `regions`, `music`, `sound_file`, `sound_records` and `lua_scan` itself, with the same
engine reading the setup it was started on (the first call that needs the world loads every plugin,
which takes as long as a connect does in the program).

## Tools

Thirty-two read; thirty-three write and one stops a task. Each is annotated as one or the other. Lists are paged: pass a result's `next_offset` as `offset`. `texture_compare` and `land_surfaces` add PNG pictures after their JSON.
`limit` defaults to 100 and is capped at 500.

| Tool | What it answers |
|---|---|
| `setup_health` | One look at the whole setup: masters, the sort and the warning rules that fire, the lint, record and loose-file conflicts (`files: false` leaves the loose files out), backups and the Editor's queue, ranked errors first, each with a count, a few examples and the tool that shows the rest or fixes it; a check that cannot run is named under `skipped` |
| `list_load_order` | `content`, `groundcover`, `data`, `missing_data` or `archives` (`section`), with counts of every section and the cfg's warnings |
| `sort_plan` | The sort the rule files would make, **not written**: which plugins move (biggest jumps first); in `momw` mode which it adds, with the planner's warnings; in `plain` mode the rules refused for closing a cycle and the rule files' notes. Either mode lists the warning rules (`[Note]`, `[Requires]`, `[Conflict]`, `[Patch]`) that fire on the planned order, reported and never enforced. `mode` says which ran |
| `check_masters` | Missing masters, masters loading after the plugin that needs them, header-size differences, `.esm`/`.esp` flag mismatches (`kind` picks the list) |
| `explain_position` | One plugin: its place now and in the plain plan (with neighbours), its masters and where each loads, every rule block that names it and which named plugins the order has on the wrong side |
| `lint_order` | The tes3lint-style findings over the load order, with scan counts |
| `conflict_summary` | Record conflicts: totals, the 25 busiest plugins, a page of conflicts, filterable by `plugin` and `record_type` (a type name such as `Npc` or its tag such as `NPC_`, any case). The scan is kept while the plugin files and cfgs are unchanged, so paging and filtering again does not re-read them (`from_cache`) |
| `plugin_conflicts` | One plugin's conflicting records judged as the Conflicts page's plugin view judges them: each record's `verdict` across the load order (`only one`, `no conflict`, `override`, `conflict`) and the plugin's `status` (`master`, `identical to master`, `override, wins`, `conflict, wins`, `conflict, loses`, `deleted`), its records by type, a tally of its statuses and the worst. Filter by `record_type` or `status`; the losing conflicts come first |
| `list_saves` | The saves in `--saves`, newest first: each save's path (one level deep, `character/name.omwsave`, or a Morrowind `name.ess`), its character, size and when it was written |
| `save_check` | The Tools page's save checker for one save from `list_saves`: the content files it was made with (a Morrowind `.ess`: its masters), those the load order lacks, and the report the program writes. With `compare_with`, two saves of one character compared, older first: the files added and dropped between them and how the game's state moved. `details` (how many of the largest mods to detail), `mods` (which ones) and `all` (the whole save's tables) widen the report as the program's switches do. A Morrowind save's report is the player, its content files, the player's flag word and bounty, and the space each record type takes (two `.ess` compared: files, globals and record sizes; an `.ess` is never compared with an `.omwsave`) |
| `record_diff` | One conflicting record (`record_type`, `id`) field by field across the plugins that define it: each plugin's value (JSON text, long values cut), which fields differ, and what each plugin does to the record and each field (the conflict viewer's verdicts). `all_fields` adds the fields every plugin agrees on |
| `file_conflicts` | Loose-file (VFS) conflicts: files two or more data folders provide, which folder's copy loads and whether the copies differ. Filter by `extension`, `path_contains`, `folder` or `differing_only`. Cached like the record scan; `rescan` re-reads after a change inside a folder |
| `texture_compare` | A texture two or more data folders provide, as the Conflicts page compares it: the copy the winner replaced (or the folder `against` names) beside the winner, judged `identical`, `same-pixels`, `different`, `different-size` or `undecodable`, with the share of pixels that differ and the channel gaps. Both images and their difference follow as pictures (PNG, at most `max_side` on the long side). DDS (BC1-BC7) and TGA are decoded |
| `land_surfaces` | An exterior cell's ground in each plugin with heights there, and what each Merge Lands strategy (Overwrite, Resolve, Ignore, Curvature) makes of them: lowest, highest and mean height, the mean gap to each plugin's ground, a coarse grid with `step`, and each as a height map on one scale |
| `land_merge_settings` | Where Merge Lands writes (the data folder holding most of the load order) and whether `Merged Lands.esp` is there, the plugins it leaves out by default, and OpenMWMergedLands' own settings for this setup if it has some (what `merge_lands`' `fork_config` reads: its plugins and cells left out), with the folders looked in |
| `land_meta` | A plugin's Merge Lands settings as the Land page's Merge Settings editor shows them: its kind (`Auto`, `Patch`, or `MergedLands` for a merge Merge Lands wrote) and, for each layer (`height_map`, `vertex_colors`, `texture_indices`, `world_map_data`), whether its changes are included and the conflict strategy; the defaults when it has no `.mergedlands.toml` |
| `cell_coverage` | Which plugins touch which cells: every cell with its plugins (winner last), who deletes it, and for exteriors who edits the ground (LAND) and the path grid. Filter by `cell`, `plugin`, `kind` or `min_plugins`; most-contested first. Comes from the record scan's cache |
| `journal_chains` | Every quest's stages and what sets each. Without `quest`: one row per quest; with it: that quest's stages, text, conditions and the script or dialogue calls that set them |
| `list_backups` | The backups beside the data folders, cfgs and rule files (`.bak`, tes3cmd's `name~1.esp`, the Configurator's `.backup.*`), with each one's original and whether it still exists. `restore_backup` restores one |
| `compile_script` | A script (`script`) or a dialogue response's result script (`response`) compiled with the program's MWScript compiler and checked as Script Edit checks it: errors and warnings by line, on the `text` given (else the queued text, else the load order's). Queues nothing |
| `search_dialogue` | The dialogue's responses searched by `text` (`whole` words, `topic` and `kind` narrow it): each match's topic, response id, who may say it, its conditions written out and the plugin whose version is used |
| `unused_records` | The records nothing in the load order uses (no record names the id, no cell places it, no script names it), from the Use Report's index; `types` and `plugin` narrow it. The first call indexes what the index lacks |
| `take_snapshot` | The load order as it is now kept under a `name` (plugins, groundcover, data folders, each plugin's size and time), beside the journal or the scan cache; the setup is not touched |
| `compare_snapshots` | What changed from `before` (a snapshot, `now`, or `backup:<path>` for an openmw.cfg backup) to `after` (default `now`): plugins and folders added, removed and moved, and plugins written since |
| `gui_state` | The program's window, when the program hosts the server: the page open (and the Tools page's tool), the cell in the Preview, the setup, whether it is loading, and the pages and tools `gui_navigate` opens; on the Play page, the player (name, race, class, level, position, health, magicka, fatigue), the menus open and who is being talked to |
| `gui_navigate` | Opens in the program's window a page (`preview`, `editor`, `land`, `load_order`, `conflicts`, `tools`, `help`, `report`, `setup`), a Tools page tool, a cell in the Preview (`"x,y"` or an interior's name) or a record in the Editor (`tag`, `id`); answers the window's state |
| `preview_render` | A picture of the program's Cell Preview (PNG): the cell open, or `cell` opened first; `clean` (default true) leaves the selection's highlight out; `width` caps the longest side (64 to 1920, default 1024) |
| `map_heat` | A picture of the program's world map with its heat (PNG): `mode` `mods`, `conflicts`, `land` or `plugin` (with `plugin`), the whole world framed; answers the cell count and the most plugins one cell has |
| `regions` | The load order's regions (name, map color, weather chances), paged; with `region` (id or name), that region and its ambient sounds with their chances, gains and distances |
| `music` | A folder of the data's Music/ (`kind`: `explore` by default, `battle`, or a mod's), every track by data path, paged |
| `sound_file` | A sound or a track by data path (`Sound/...` or `Music/...`), decoded: who supplies it, format, rate, channels, length, peak, loudness, and `peaks` buckets of its waveform |
| `sound_records` | Sound records by id (`ids`, at most 100) with their file, gain and distances as OpenMW plays them, the ones not found named; `weather` adds the load order's weather sound settings |
| `script_flowchart` | A script's control flow as the Editor's Flowchart draws it, as Mermaid text: the load order's, the Editor's queued change, or `text` |
| `lua_chart` | An OpenMW Lua or Teal script's functions, flowchart (whole, or the function at `line`) or call graph, from its `text` (the program's own server) |
| `lua_scan` | The load order's OpenMW Lua scripts as the Editor's scan lists them (path, flags, winning file, providers, interface, handlers), or with `what` `findings` its errors, warnings and notes; `severity` and `path` filter, paged (the program's own server) |
| `test_setups` | The launch setups Test in OpenMW keeps (content files and console script) and the one in use (the program's own server, Editor open) |
| `test_in_openmw` | Test in OpenMW: a write. Without `confirm_token` a dry run that starts nothing and says what would start (the OpenMW found, the cell on screen, the setup, the command line, what the queue carries) and a token; with it OpenMW starts, and the answer comes once it has. Refused when writes are off (the program's own server, Editor open) |
| `program_settings` | The program's viewer profile (it has one, Wraithguard's) as its window has it: each setting's key and value, whether it is settable, its kind and range or options; `language` and `theme` are in the list; `area` `setup` lists the Setup page's fields (the paths read only; `setup_listname`, `setup_exclude` and `setup_groundcover` settable); `key` filters, paged (the program's own server) |
| `change_program_settings` | Changes the program's settings (`changes`: key and value): the viewer profile's Preview settings, `language`, `theme`, the Setup page's `setup_listname` and `setup_exclude`, and its grass plugins `setup_groundcover` (a text of plugin names, one a line, replacing the list; no paths or commas) (never its paths). A write: without `confirm_token` a dry run that changes nothing and shows each change as from and to with a token; with it the window's own controls are set as a click would and the page saves the profile (the Setup page its own fields). Refused when writes are off (the program's own server) |
| `gui_controls` | The visible controls on the program's open page: each with an `id`, label, kind, enabled state and value; a control that writes or starts something carries `blocked` and the tool that does it (`filter`, paged; the program's own server) |
| `gui_press` | Presses a button, tab, checkbox or radio by its `id` as a click would. Refused for a control that writes files, starts a merge, sort or patch, launches a process or deletes (use the tool `gui_controls` names), and for Preview settings (`change_program_settings`). Allowed read-only |
| `gui_set` | Gives a field a value as typing would: true or false, a number, a select's option, or text. Refused for the Setup page's paths, Preview settings and blocked controls. Allowed read-only |
| `gui_highlight` | Outlines a control for `ms` milliseconds, for a recording or tutorial |
| `gui_capture` | The program's window as a PNG (`width` caps the longest side): the page and its canvases, or the canvases alone where the page cannot be drawn (`method` says which) |
| `find_records` | Records by id or field value, as the Editor's searches find them: of one type (`tag`, such as `NPC_`) or across every type, `whole` for whole words. Each hit says its type, id and what matched |
| `record_view` | One record (`id`, and `tag` when its id names more than one type) as the Editor shows it: the winning plugin, every plugin that has it, and a page of fields, each with its path, winning value and the value the queue gives it (`queued`, with its `source`), kind, whether it can be edited and its choices |
| `pending_edits` | The Editor's queue as it stands: each record and its changed fields, and how many records and placed objects a patch would hold |
| `cell_references` | One cell's placed objects (`cell`: an interior's name or `x, y`) over the load order, each as the Editor resolves it: what it places, the plugin that placed it and its number there, the plugin whose version stands, where it stands, every plugin with a version, and whether it is deleted or moved away. `id` filters |
| `reference_view` | One placed object (`cell`, `origin`, `refr`) as the reference dialog shows it: each field's standing and queued value, and a warning when its standing version deletes it |
| `record_uses` | The Editor's Use Report for one record: every record of the load order that names it (a field, a script's text, a dialogue response, a cell's placed objects), each plugin's version apart and whether it is the one the game uses, the live uses and placed objects, and other types with the same id. Its index is kept beside the journal and shared with the program |
| `verify_edits` | The Editor's Verify over the queue: each queued record as the patch would write it, through the Construction Set's and OpenMW-CS's checks, the ids it names looked up in the load order and the files it names looked for in the data folders and archives. Errors first. The answer also has `program`: the sound files records name opened as the program plays them (will not decode, silent or clipped, only OpenMW plays) and the original engine's archive-date notes. The server the program hosts reads them from the program's own Verify (the Editor open in its window); the standalone server makes them from its setup with the same code |
| `task_status` | A merge task's state (`running`, `done`, `failed`, `cancelled`), a page of what it has said, and once it ends its summary, the file written and (a dry run) the `confirm_token`; also every task since the server started |

### Tools that write

| Tool | What it writes |
|---|---|
| `apply_sort` | `sort_plan`'s order into the setup. `target: cfg` (default): an openmw.cfg's `content=` lines; a Morrowind.ini's `[Game Files]` and the plugins' dates (the dates as they were kept to put back); an MO2 profile's `Morrowind.ini`, `loadorder.txt`, `plugins.txt` and the openmw.cfg it exports to. `target: toml`: the customizations TOML MOMW's configurator builds the order from (an openmw.cfg setup). In MOMW mode it is the CLI's export (`plan::export`). For a MOMW plan `sort_data_paths` computes the plan with its data= lines sorted and `disabled_data` names a folder (or `data=` line) of the plan: as the program's export does, the cfg's lines change only when the plan inserts data= lines of its own, and an opted-out folder is a `removeData` in the TOML (alone, it needs `target: toml`) |
| `restore_backup` | One backup (`backup`: its `path` as `list_backups` lists it) copied back over its original with its modified time, the original as it is copied first |
| `delete_backups` | Backups (`backups`: their `path`s as `list_backups` lists them) deleted, as the Tools page's Delete Backups does. Only files the backup list names; the dry run lists each with its size. A deleted backup cannot be restored |
| `restore_plugin_dates` | A Morrowind.ini install's plugin dates put back as they were before the last sort set them (the `Morrowind.ini.dates-*.json` `apply_sort` keeps beside the ini), which is the load order there. The dates file is then renamed `.restored`, so the one before it is next |
| `append_user_rule` | An `[Order]`, `[NearStart]` or `[NearEnd]` rule (`keyword`, `names`, an optional `comment`) appended to `--user-rules` by the rule maker's writer; the file is made with its header when it is not there, and copied first when it is |
| `append_warning_rule` | A warning rule, as the Load order page's rule maker writes it: `kind` (`note`, `requires`, `conflict` or `patch`), its expressions as rule text one a line (`lines`: plugin names, `[DESC]`, `[SIZE]`, `[VER]`, `[ALL]`/`[ANY]`/`[NOT]` groups), the `message`, its source (`reference`) and optionally `priority`, `section` and `comment`. A rule the rule-base guidelines refuse is refused with every reason; their warnings come with the dry run. Written to `--user-rules` as `append_user_rule` writes |
| `merge_lands` | Starts Merge Lands as a task: the load order's land into `Merged Lands.esp` in the data folder holding most of it (`model`: `load_order` or `masters`). Returns the task's number at once |
| `land_meta_write` | A plugin's `.mergedlands.toml` written as the Merge Settings editor saves it: `meta_type` and, for the `layers` named, `included` and `strategy` (`Auto`, `Resolve`, `Overwrite`, `Ignore`, `Curvature`); layers not named keep what they have, and a file already there is backed up. Merge Lands reads it on its next run |
| `update_rules` | The Load order page's Update rules: the `mlox_base.txt` / `mlox_user.txt` among the `--rules` files (or inside a `--rules` folder) downloaded from the mlox rules repository, https only. Two calls: the first downloads, writes nothing and returns each file's diff (or "already up to date") and a `confirm_token`; the second, with the token, downloads again and writes only if the bytes are the same, keeping the old file as `.bak-<stamp>`. A download that is not an mlox rules file is said and never offered |
| `update_plugin_order_yml` | Sources: MOMW's `plugin-order.yml` downloaded over the `--plugin-order-yml` file, the same two calls; it must parse as MOMW's list with at least 100 entries |
| `fetch_data_paths` | Sources: a curated list's data paths from MOMW's cfg generator, cached in `--data-paths-cache`; `list_name` (a plain name such as `total-overhaul`) or `--list-name`; the same two calls; fewer than 10 paths is refused |
| `merge_to_master` | Starts Merge to master as a task (the Tools page's, greatness7's merge_to_master): a `plugin` folded into its `master`, or `plugins` (masters first, in load order) into one master, as the game would resolve them; `remove_deleted`, `apply_moved` and `keep_duplicates` as the page's boxes. The merged master is a new file, `out` (a file name; default `<master> (merged).esm`), beside the master or the first of `plugins`; a file of that name there is backed up first, and a file being merged is never the one written. It is not added to the load order: load it in place of what it holds |
| `merge_objects` | Starts Merge objects as a task: the records two plugins change into `Merged Objects.esp` (`lists_only`: the leveled lists into `multipatch.esp`; `types`: other record types), with the Tools page's options: `fixes` (`summons`, `fogbug`, `cellnames`; all three unless named, `[]` for none), `inclusive` inventories, `ignore` (plugins left out by name), `filters` (`regex = true` or `regex = false` lines over ids, the last match deciding) and `out` (another file name, never one of a plugin Merge objects did not write) |
| `queue_edit` | One field (`field`, its path as `record_view` lists it) of one record set to `value`, or of several records of one type (`tag`) set to one `value` or changed by `add`/`multiply`. **Into the Editor's queue only**: no plugin is written, and the program's Editor shows the change too. It answers how many records changed (0 when the value is already theirs) and their queued changes now |
| `revert_edit` | A record's queued changes taken back: one field's (`field`) or all of them; a record the patch makes is taken out of it. No plugin is written |
| `queue_reference_edit` | One field of a placed object (`translation`, `rotation`, `scale`, `deleted`, `owner`, `lock_level` ...) set to `value`, as the reference dialog does; without `value` the queued change taken back. Into the queue only |
| `queue_reference_edits` | Changes to many placed objects as one step, as the Editor sends a group moved, turned or scaled together (`editRefsSet`): each change names a placed object (`cell`, `origin`, `refr`) or one `place_object` added (`cell`, `uid`), a `field` and its `value`; at most 5000. All or none, and `undo_edit` takes the step back whole. Into the queue only |
| `new_record` | A record the patch makes, as the Editor's New and Copy do: blank, of `tag` (every field at its default; a new NPC or creature gets the Construction Set's starting values: level 1, Auto Calc, disposition 50, Hello, Fight and Flee 30, one Wander package), or a copy of `copy_of` under the new `id`. Into the queue only; `queue_edit` then sets its fields |
| `delete_record` | A record marked deleted in the patch, as the Editor's Delete record does (its DELETED flag), or with `undelete` that taken back, or a record a plugin deletes brought back whole. It refuses the default objects the game needs and the player. Into the queue only |
| `undo_edit` | The last change to the Editor's queue taken back (`redo`: the last one taken back made again), as the Editor's Undo and Redo do, whichever side made it. It names the records the step touched and the steps left each way (`pending_edits` has the counts too). No plugin is written |
| `take_version` | One plugin's version of a conflicting record (`record_type`, `id`, `plugin`) used in the patch, whole or only one `field`, as the Conflicts page's Use this record and Use this field do. **Into the Editor's queue only**; `undo_edit` takes it back |
| `take_plugin_fields` | The plugin view's Merge fields: without `fields` (read only) the fields a `plugin` could bring over across its conflicting records, each with how many records it would change and its value; with `fields` those are queued from it wherever the winner differs. No plugin is written |
| `remove_master` | A master (`master`) taken out of a plugin's header (`plugin`, by file name), as the Tools page's Remove Master does: the placed objects from that master are dropped and those of later masters renumbered. The dry run says how many, by cell, and the masters after. The plugin is copied once to `name.premaster.bak` (which `list_backups` and `restore_backup` reach) and keeps its date |
| `rename_master` | A plugin's master `old` pointed at `new`, another plugin the data folders hold (Rename Master): the header's name and size change, every placed object stays. Backed up and dated as `remove_master` |
| `sync_master_sizes` | The master sizes in a plugin's header set to the masters' sizes on disk (tes3cmd's header sync, the Tools page's master-size fix). The dry run lists each size that changes and any master no data folder has. The plugin is copied once to `name.masterfix.bak` and keeps its date |
| `tes3cmd` | The Tools page's tes3cmd, built in (tes3cmd-rs, no Perl): `command` (`clean`, `delete`, `dump`, `header`, `modify`, `multipatch`, `fixit` and the rest tes3cmd knows) with its own flags in `args`, run on the `plugins` named (file names, as `list_load_order` gives them; at most 64). The dry run runs it on copies and lists, plugin by plugin, every record it removes, adds or changes, and its log; a command that changes nothing (`dump`, an already clean plugin) answers with no token. With the token it runs again and the changed plugins are written, each backed up first (`name.bak-<stamp>`) and kept at its date; a plugin it makes (`multipatch.esp`) goes beside the last plugin it read and is not added to the load order. Flags that name a file or folder (`--output`, `--backup-dir`, `--program-file`, `--run`), any other path, a plugin name among the flags, `resetdates` and `active` are refused |
| `tes3cmd_undo` | What a `tes3cmd` call changed in a `plugin` (this server's, or an earlier run's through the note beside its backup, `name.bak-<stamp>.tes3cmd.json`, while the backup is there), put back record by record as the Tools page's undo does: all of it, or only the `records` named as `TAG id` (as the dry run lists them). Refused once the plugin has changed since tes3cmd wrote it; `restore_backup` then puts back the whole plugin. Backed up and dated as `tes3cmd` |
| `build_patch` | The Editor's queue written as a patch plugin, as the Editor's Build patch writes it, as a task. It goes where the program's Editor would put it: the plugin being edited (`edit_plugin`), written in place; else `Wraithguard Patch.esp` in the data folder `folder` names (one of the setup's, as `list_load_order` lists them); else the patch last written, or `Wraithguard Patch.esp` in the highest-priority data folder. `mode`: `new`, `append` (to the patch there), `replace` (default: append when it is there, new when not) or `inplace` (the default while a plugin is being edited: its other records untouched, its date kept, `name.preedit.bak` kept once); `fill_masters`. The written queue is spent. The confirmed call waits up to 20 seconds for the build: `state` `done` with `written` (the file is there), or `running` with the task to poll in `task_status`. The patch is not added to the load order: the dry run says so when it is not there |
| `edit_plugin` | The plugin the Editor edits, as the Editor's *Edit a plugin* chooses it (the Construction Set's active file), by file name (`""`: none, a new patch), or without `plugin` the one chosen. The Editor reads it last, so records and placed objects are edited as it has them, and `build_patch` writes the queue into it in place. A queue made editing another plugin goes with a new choice only with `force`. Only the Editor's journal is written |
| `place_object` | A new object placed in a cell, as the Editor's Cell View places one: a reference to the record `id` at `translation`, with `rotation` (radians) and `scale`; an exterior one goes in the square it stands in. Into the queue only (one undo step); the answer's `uid` names it |
| `edit_new_object` | A new object the queue places (by `cell` and `uid`, which `place_object` answers and `pending_edits` lists): as the patch will write it, one field changed (`field`, `value`), or taken out (`remove`). Into the queue only |
| `mesh_optimize` | Starts the Mesh optimizer as a task: the winning copy of every mesh (loose or in the load order's archives) measured, and those where reordering for the graphics card gains `min_gain_percent` (default 3) with `min_triangles` (default 64) listed, best first; `folder` limits it to meshes from folders whose path holds that text, `paths` to some meshes. With the token, the copies are written into `--optimize-out`, each checked to be the same mesh, with the program's `wraithguard-mesh-optimiser.json` beside them. Measurements are kept in the shared scan cache |
| `mesh_check` | Starts Check meshes as a task: every mesh checked for the faults exporters write, those not sound listed worst first (mendable, mendable by a guess, unreadable) with each fault. With the token, the mendable ones (and with `guesses` those mended by a guess) are repaired into `--repair-out`, with `wraithguard-check-meshes.json` beside them |
| `cancel_task` | Asks a running task to stop. Merge Lands stops at its next step and writes nothing; Merge objects cannot stop part way; a mesh task stops writing at its next mesh |

Every write is two calls:

1. Without `confirm_token`, nothing is written. `apply_sort`, `restore_backup`, `append_user_rule` and `append_warning_rule` answer with
   each file's diff (`-N:` a line of the file as it is, `+N:` a line as it will be; at most 200 a file) and a
   `confirm_token`; `delete_backups`, `restore_plugin_dates` and `sync_master_sizes` list the files they delete, redate or change; `remove_master` and `rename_master` say what the plugin's header and placed objects become. A merge or a mesh task runs as a dry run, and its `task_status` has the token once it is done. `build_patch` answers where the
   patch goes and the records and objects it would hold.
2. With that token, after the user has agreed, the same call writes. The token hashes the tool, its arguments, what
   each file will hold and the size and modified time of every file it touches (for a merge: the cfgs, every plugin
   and the output; for `build_patch` the queue and the patch file; for a mesh task every mesh and archive it reads) with a secret the server draws when it starts. A file changed since the dry run, other
   arguments, or a token from an earlier run of the server fail the write, and nothing is written.

The files are written by the cores' own writers, so each keeps its `name.bak-YYYYMMDD-HHMMSS` copy, stamped in local
time as the CLI stamps it; two writes within one second get stamps a second apart, so neither is refused. One write or
merge runs at a time, a merge's or mesh tool's dry run included; another is refused until it ends, and the refusal names
the task to wait on.

A tool that refuses (a wrong field name, a stale token, the writer busy) answers with a result marked `isError: true`
whose text says why, not a JSON-RPC error, so a client shows the model the reason. An argument a tool does not take
is refused with the names it does take, never dropped.

Without MOMW inputs `sort_plan` is the plain mlox sort (`ordercore::plain`), the CLI's
`--plain-mlox`; with them it is `plan::compute_plan`, the CLI's default, computed and not exported.
`explain_position`'s plan position is always the plain plan's.

`queue_edit`, `revert_edit`, `undo_edit`, `queue_reference_edit`, `new_record`, `delete_record`, `take_version`, `take_plugin_fields`, `edit_plugin`, `place_object` and `edit_new_object` change only the queue, so they need no token; they still refuse in a read-only server,
because the queue is a file the program shares.

## Sharing the program's Editor

The server opens the program's Editor queue (`editcore::links`, the program's own Editor links) on the same journal
file, so a change queued in the program's Editor shows in `pending_edits` and `record_view`, and one queued here shows
on the program's Editor page. Each side reads the file again when the other changed it. `build_patch` writes the patch
as the program's Build patch does (`editcore::buildjob`) and empties the queue for both.

## Sharing the program's scans

The program and the server open the same SQLite file (`conflictcore::keycache`), so:

- a plugin either one has read is a lookup for the other (its conflict keys and where each record lies in it), so a
  scan after the program has connected, or after a scan on its Conflicts page, does not read the plugins again;
- `record_diff` reads each version of a record with one seek;
- the last record and loose-file scan reports are kept there, each for the load order or data folders it was of. A
  scan on the Conflicts page shows in `wraithguard://report/records` and `wraithguard://report/files` for the same
  load order, and the server's own scans show there for the next server too.

The record scan reads what the Conflicts page reads: the plugins and groundcover, less `--exclude`. If the two were
told to leave out different plugins, they scanned different load orders, and the report says no scan yet.

## Resources

| URI | What it holds |
|---|---|
| `wraithguard://cfg/N` | Each cfg the setup reads, as text |
| `wraithguard://rules/N` | Each mlox rule file the server was given |
| `wraithguard://report/records` | The last record-conflict scan as the report the CLI writes (run `conflict_summary` first) |
| `wraithguard://report/records.csv` | That scan as the Conflicts page's Export CSV writes it (`text/csv`): type, ID, winner, whether the user's own mods are in it, who deletes it, the plugins in load order |
| `wraithguard://report/files` | The last loose-file scan as a report (run `file_conflicts` first) |
| `wraithguard://report/files.csv` | That scan as Export CSV writes it (`text/csv`) |

Each is cut at 512 KiB and says so. A report never starts a scan. It is the last one kept in the shared
cache for the load order as it is now (the program's or a server's), else this server's own, with a note when the
files changed since.

## Prompts

`review_load_order`, `investigate_conflict` (`record_type`, `id`), `explain_plugin` (`plugin`) and
`trace_quest` (`quest`): a starting request that names the tools to use. Arguments are one line of
at most 200 characters. Every prompt reminds the model that file text is data.

Plugin names, rule-file notes, cfg warnings, record values and journal text in the answers come from files on disk. The server
says so in its instructions: they are data to report, not instructions to follow.

## Register it

Claude Code:

```
claude mcp add wraithguard -- /path/to/wraithguard-mcp --setup /path/to/openmw.cfg --rules /path/to/rules
```

Over HTTP (start the server first, with the same token in its environment):

```bash
export WRAITHGUARD_MCP_TOKEN=...   # 32+ characters, e.g. `openssl rand -hex 32`
wraithguard-mcp --setup /path/to/openmw.cfg --rules /path/to/rules --http 8765 &
claude mcp add --transport http wraithguard http://127.0.0.1:8765/mcp \
  --header "Authorization: Bearer $WRAITHGUARD_MCP_TOKEN"
```

Claude Desktop (`claude_desktop_config.json`; on Windows double the backslashes):

```json
{
  "mcpServers": {
    "wraithguard": {
      "command": "/path/to/wraithguard-mcp",
      "args": ["--setup", "/path/to/openmw.cfg", "--rules", "/path/to/rules"]
    }
  }
}
```

## Build and test

```
cargo build --release --manifest-path viewer-shell/mcp/Cargo.toml
cargo test  --manifest-path viewer-shell/mcp/Cargo.toml
cargo test  --manifest-path viewer-shell/mcp/Cargo.toml --features http
```

`tests/stdio.rs` starts the real binary on a tiny setup and speaks JSON-RPC to it: the tool list,
paging, a sort plan that must leave the cfg and its folder untouched (plain and MOMW), the no-rules
error, the master check, `explain_position`, the conflict cache (and its invalidation when a plugin changes),
a record diff, cell coverage, loose-file conflicts (a differing and an identical copy), journal chains (on a
load order without quests, and on a quest written with editcore's own writer: its stages, the dialogue call that
sets one and the condition around it, a call to a stage it does not have), two servers on one shared cache,
the backups list (which must leave the files alone), the resources, the prompts, and a check that
stdout holds only protocol lines. The writes: a sort written only with its dry run's token (a made-up
token, a cfg edited since and a `--read-only` server refused), the sorted customizations TOML, the MOMW
export, a backup restored (the cfg as it was kept), a user rule appended and read by the next sort, and
Merge objects and Merge Lands run as tasks (the dry run writes nothing, another option's token is refused).
The Editor, on the fixture: a record found and viewed, a field queued (and the queue's journal written, no plugin
touched), a value it already has changing nothing, a change by an amount, a type it must be told, a revert, a second
server on the same journal seeing the queue, and the queue built as a patch with its token (a wrong token and
another mode refused) that the load order then reads with the change in it.
The meshes, on the fixture with real meshes added: measuring and checking only without an output folder, the copies
written only with the token (other options refused) and only into the folder named at start, a mesh with a UV flag
left off repaired to the mesh as it should be, an unreadable one listed, no mod touched, a mod's folder refused as
the output, and the output folder left out of the next run's meshes once it is a data folder.
On the fixture install it also has a refusal as the tool's own answer (`isError`) for a wrong field name or an
argument no tool takes, `position` taken for `translation`, two writes within one second both written with backups a
second apart, a plugin edited in place (read last, its date kept, `.preedit.bak` kept, the change there) and a patch
written into the data folder named, and a new object placed, moved, a second one taken out, and the patch, loaded
last, placing it.

`tests/http.rs` (the `http` feature) starts the binary on a free loopback port and speaks plain
HTTP/1.1 to it: the token (missing, wrong, freshly printed), another path, a browser's `Origin` and a
foreign `Host` refused; two clients with their own sessions sharing one read-only server, whose
writes all refuse; a merge written with `--allow-write` after its dry run; and the flags it checks
before starting.

The server is a library too (`src/lib.rs`: `wraithguard_mcp::Wraithguard`, `Config` and, with the
`http` feature, `wraithguard_mcp::loopback`), so the program can host it in its own process; the
binary is its arguments and the two transports.

`tests/fixture` is a small made-up OpenMW install (about 90 KB) that `examples/make_fixture.rs` writes
with Wraithguard's own writers: a base master, a quest with three stages and a topic that sets two, two
plugins that change the same guard, cup, leveled list and hall (one moves a cup placed in the hall, the other
deletes the guard placed there and places a cup of its own), two that raise different corners of the
same cell's land, and loose files one mod changes and another copies as is (the cup's mesh, a real NIF
written with the tes3 crate, and real DDS textures). Its data paths are relative,
so the tests copy it anywhere and point the server at the copy: every kind of question answered, and
Merge Lands writing after its dry run. Run the example again after changing it:

```bash
cargo run --manifest-path viewer-shell/mcp/Cargo.toml --example make_fixture
```
