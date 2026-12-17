# wraithguard-mcp

An [MCP](https://modelcontextprotocol.io) server (stdio) over the Wraithguard core crates, so an
assistant such as Claude can read a Morrowind/OpenMW load order, plan a sort, lint it and scan its
record conflicts, check masters and explain why a plugin sits where it does. **Read-only so far:** nothing it does writes a file.

It is its own binary and crate (`viewer-shell/mcp`); it depends only on `ordercore`,
`conflictcore` and `toolscore`, never on the viewer shell, so it builds headless like `cli`.
See [PLAN.md](PLAN.md) for the design and what comes next.

## Run

```
wraithguard-mcp --setup <openmw.cfg | Morrowind.ini | mo2:FOLDER[|PROFILE]>
                [--rules <FILE|FOLDER>]... [--exclude <PATTERN>]...
```

- `--setup` is the one setup the server reads. It is fixed at start: **no tool takes a path.**
- `--rules` are mlox rule files (or folders of `*.txt`), lowest priority first. `sort_plan` needs them.
- `--exclude` leaves plugins out of the conflict scan and the lint (same patterns as the CLI's).

stdout carries the protocol only; the server's own messages go to stderr.

## Tools

All six are read-only and annotated so. Lists are paged: pass a result's `next_offset` as `offset`.
`limit` defaults to 100 and is capped at 500.

| Tool | What it answers |
|---|---|
| `list_load_order` | `content`, `groundcover`, `data`, `missing_data` or `archives` (`section`), with counts of every section and the cfg's warnings |
| `sort_plan` | The sort the rule files would make, **not written**: which plugins move (biggest jumps first); in `momw` mode which it adds, with the planner's warnings; in `plain` mode the rules refused for closing a cycle and the rule files' notes. `mode` says which ran |
| `check_masters` | Missing masters, masters loading after the plugin that needs them, header-size differences, `.esm`/`.esp` flag mismatches (`kind` picks the list) |
| `explain_position` | One plugin: its place now and in the plain plan (with neighbours), its masters and where each loads, every rule block that names it and which named plugins the order has on the wrong side |
| `lint_order` | The tes3lint-style findings over the load order, with scan counts |
| `conflict_summary` | Record conflicts: totals, the 25 busiest plugins, a page of conflicts, filterable by `plugin` and `record_type`. The scan is kept while the plugin files and cfgs are unchanged, so paging and filtering again does not re-read them (`from_cache`) |

Without MOMW inputs `sort_plan` is the plain mlox sort (`ordercore::plain`), the CLI's
`--plain-mlox`; with them it is `plan::compute_plan`, the CLI's default, computed and not exported.
`explain_position`'s plan position is always the plain plan's.

Plugin names, rule-file notes and cfg warnings in the answers come from files on disk. The server
says so in its instructions: they are data to report, not instructions to follow.

## Register it

Claude Code:

```
claude mcp add wraithguard -- /path/to/wraithguard-mcp --setup /path/to/openmw.cfg --rules /path/to/rules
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
```

`tests/stdio.rs` starts the real binary on a tiny setup and speaks JSON-RPC to it: the tool list,
paging, a sort plan that must leave the cfg and its folder untouched (plain and MOMW), the no-rules
error, the master check, `explain_position`, the conflict cache (and its invalidation when a plugin changes), and a check that stdout holds only
protocol lines.
