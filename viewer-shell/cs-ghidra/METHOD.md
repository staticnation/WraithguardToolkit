# Reading the Construction Set and Morrowind.exe in Ghidra (for research subagents)

**The unpatched game is `/Morrowind.Original.exe` (archive/r33.md).** `/Morrowind.exe` has the Morrowind Code Patch applied
and carries the project's names; read behavior in the original (same addresses outside `mcp_changed_functions.txt`),
and check any finding inside a changed function against it before relying on it.

Static's Ghidra (GUI, project "TES CS") holds two analyzed programs: `/TES Construction Set.exe` and `/Morrowind.exe`
(32-bit x86, image base 0x400000). Its HTTP server is `http://127.0.0.1:8089` on Static's machine. You cannot reach
it from Bash. Reach it from the built-in browser pane on Static's machine:

1. Load the browser tools once: ToolSearch `{ "query": "mcp__remote-devices__Claude_Browser__", "max_results": 64 }`.
2. Open your OWN tab: `mcp__remote-devices__Claude_Browser__preview_start` with url `http://127.0.0.1:8089/mcp/schema`.
   Use the returned `tabId` on every call (other agents use other tabs; never use tabId "seed").
3. Run page scripts with `mcp__remote-devices__Claude_Browser__javascript_tool` (`action: "javascript_exec"`,
   `tabId`, `text`). Each call must finish within 45 s: for a slow call start the fetch, store the result on
   `window`, and read it in a later call.

Endpoints (GET unless noted; always add `&program=` + encodeURIComponent('/TES Construction Set.exe') or
'/Morrowind.exe'):
- `/search_strings?search_term=...&limit=100&offset=0` → `{strings:[{address, value}]}` (addresses are hex without 0x)
- `/get_xrefs_to?address=0x...&limit=20` → `{references:[{from_address, type, from_function}]}`
- `/get_functions?function=0x...&fields=entry_point,decompiled_code` (decompile the function containing an address; can take 20 s)
- `/force_decompile?function=FUN_xxxxxxxx` → `{decompiled}`
- `/read_memory?address=0x...&length=N` (N ≤ 0x800 per call) → `{data:[bytes]}`
- `/search_byte_patterns?pattern=aa bb cc dd` → `[{address}]` (a table of pointers to a string: search the string's
  address as 4 little-endian bytes)
- `/search_instructions?mnemonic=PUSH&operand_pattern=0x52444548&function=0x...&limit=50`
- POST `/get_assembly_context` with JSON `{"xref_sources":"0x...,0x...","context_instructions":20}` → for each address
  `{instruction, context_before (nearest first), context_after}` (read-only; works where Ghidra made no function)
- `/mcp/schema` lists every endpoint and its params.

Names: since 2026-12-07 the project carries the names from these notes (`names.tsv`: 802 function rows, 29 table
labels, 86 parameters; a `GUESS_` prefix marks a role a note read with medium or low confidence, and each function
has a one-line plate comment naming its note). The r39 naming pass (2026-12-14) added 405 function rows (210 in
`/Morrowind.Original.exe`, 186 in `/Morrowind.exe`, 9 in the CS; 22 of them are functions created at an address that had
none) and 16 `confirmed` rows (name already in place); `/Morrowind.Original.exe` now carries names too. The r39 rows have
no plate comment yet (the comment endpoint was not reachable in that pass; text is in r39_plates.tsv). The r40 naming pass (2026-12-14) added 402 rows
(224 in the CS, 108 in `/Morrowind.exe`, 70 in `/Morrowind.Original.exe`, 5 of them created there: the Absorb
handlers at 0x4627f0-0x462cc0); a row that met a real name already in place kept it (`kept`). The r41 pass added 25 more
(17 CS, 7 `/Morrowind.exe`, 1 `/Morrowind.Original.exe`). The r42 pass 333 (302 `/Morrowind.Original.exe`, 31 CS,
four of them correcting older CS names: 0x435b80 and 0x4360a0 are the Use Info dialog, 0x43b6f0 the Bad Land list,
0x451320 the Object Window). Where an address appears twice in `names.tsv`, the later row is its name now. The r43
pass 150 more in `/Morrowind.Original.exe` (sky and weather, the script interpreter's helpers; 0x50f590 is a generic
getter, `GetFloatAt2C`, not GetSecondsPassed's). The r44 pass 67 more (animation, NIF loading, cell and reference
loading). The r45 pass 152 more (magic effect handlers and the player), 75 of them functions
created at the effect handler table's entries (0x7884b0), which Ghidra had not made functions. The
r45 classes pass 319 more: the 87 NetImmerse block types' create functions and constructors, about 50 record and
Mobile classes' constructors, destructors and first slots (`archive/r45_classes.md`); 0x4f2490, 0x4a60b0 and 0x4a6b70 are
Weapon_Save, Lockpick_Save and Probe_Save, not loaders. The r46 MWSE pass 665 (632 renames, 33 thunks; `archive/r46_mwse.md`): MWSE's own names,
applied over FUN_ and GUESS_ names; 59 real names that differ from MWSE's are kept and listed for review. The r46
classes pass 243 (150 functions created: record loaders, savers and vtable slots Ghidra had none for; `archive/r46_classes.md`). The r46 tables pass 2512 (`archive/r46_tables.md`): the game's 1228 UI element id
stubs, created and named `UIId_<element>` in both builds, and 56 CS dialog procs and menu command handlers. Search and
decompile by those names; the old `FUN_` name is in `names.tsv` beside each, so older notes still resolve.

Rules: read only (never call endpoints that change the program: no rename, create, set_*, save), unless your task
is a naming pass Static approved. Facts only: the
findings describe behavior, limits, orders, names in your own words; never paste decompiled code into Wraithguard
or into your findings beyond a short identifier. Known facts already established (don't redo): the CS's script
function table is at 0x6c1350 (12-byte entries: name ptr, alias ptr, opcode; 445 functions 0x1000-0x11BC),
Morrowind.exe's identical one at 0x7a9540; the game's interpreter jump table is at 0x50d648 (only CellUpdate has no
code); the CS's HEDR writer is FUN_004f62b0 (header matches Wraithguard's); the CS's script error strings start with
"Script %s"; the CS's load warnings were listed ("Count of 0 not allowed on items", "Weapon ... type is wrong",
"Enchanting '%s' effect %i has invalid forced Self range", "Script '%s' is not allowed on Ammo", "Race ... already has
a default body part", "This npc ... has already been used", "Trap spell '%s' is invalid trap", "Invalid trapped soul
cleared for soul gem", "The name for NPC '%s' exceeds 23 characters", "Book '%s' is contains over 29000 characters").

Wraithguard's sources (read with Bash/Read/Grep, never edit): the repository copy named in your task:
the Rust Editor backend `viewer-shell/editcore/src` (verify.rs = Verify checks, build.rs / inplace.rs = writing
plugins, mwscript/ = the compiler and Script Edit checks, edit.rs), the tes3 record codec
`viewer-shell/gardenfell/crates/gardenfell-tes3/src/tes3/types/*.rs`, and the page `viewer-shell/ui/src` (Editor:
`50_wg_editor*.js`, record forms `53_wg_record_forms.js`, dialogue `50_wg_editor_dialogue.js`,
`52_wg_dialogue_views.js`, conditions `56_wg_workflow.js`, path grid `54_wg_pathgrid_edit.js`).

Output: write your findings to the file named in your task (Markdown; a round note goes in `archive/`, and its
settled facts are then folded into the topic files and its open questions into `OPEN.md`, as `README.md` says). For each finding: what the CS (or the game)
does, the evidence (function/string address), what Wraithguard does (file:line), and a concrete recommendation
(which file/function to change and how, or "matches"). Keep it factual and under ~1200 words. End with a ranked
list of recommended changes.
