# MCP server plan

Goal: let Claude (and its subagents) drive Wraithguard: read a load order, plan and explain a sort,
find problems, and later apply changes safely. A fork's separate binary at first; written so the
crate can merge back if it proves useful.

## Shape

- New crate `viewer-shell/mcp` (`wraithguard-mcp`); the only edits elsewhere are its line in the
  workspace `members`, its `Cargo.lock` entries (additions only), and CI steps.
- Calls the core crates directly, as `cli/src/main.rs` does. Core changes, when needed, are
  extractions of logic that lives only in a Tauri command wrapper, made as their own commits.
- `engine.rs` has the work (no MCP types); `server.rs` is the thin tool layer; `main.rs` the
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
| 2a | MOMW planner in `sort_plan` (`plan::compute_plan`), `check_masters`, `explain_position` (`why`) | **done** |
| 2b | Record diff for one conflict, loose-file (VFS) conflicts, cell coverage, journal chains, `list_backups`; MCP resources (cfg, rules, last report) and prompts | next |
| 3 | `apply_sort` (cfg and TOML), `restore_backup`, `append_user_rule`, Merge Lands / Merge objects as pollable tasks with progress; the dry-run + token flow. Read the local UTC offset before the runtime starts (`time` refuses it once a second thread exists) and install the CLI's counting allocator, or `.bak` stamps come out in UTC and Merge Lands loses its peak-memory line | |
| 4 | Streamable HTTP behind a cargo feature, for subagents sharing one warm process: 127.0.0.1 only, bearer token, `Origin` check, read-only unless `--allow-write`, one writer lock per cfg, shared immutable load-order snapshot | |
| 5 | Editor patch preview/generation, mesh batch optimizer, merge-back decision | |

Whether Claude Code subagents already inherit a parent's stdio servers should be checked before
Phase 4: if they do, HTTP is only worth it for the shared warm cache.

## Phase 1 notes

- The conflict scan is kept in memory while every plugin's size and modified time, and the cfgs',
  are unchanged. `from_cache` in the answer says which.
- `sort_plan` returns moves biggest-jump first so a 600-plugin order's page one is the useful one.
- Tools run on `spawn_blocking`; the scans use the cores' own thread pools.
