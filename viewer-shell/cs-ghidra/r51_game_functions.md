# R51: Astra's functions that the game program lacked, created and named

r49 left the functions that Astra (Greatness7's database, imported as `/MW/Morrowind.Original.exe`;
text export `decomp/mw/Output/functions.tsv`) has at addresses where
`/CS-Ghidra/Morrowind.Original.exe` had no function. Static asked for them on 2026-12-21. Only that
program was written, and it was saved. `/MW` and the CS program were not written.

## Counts

| | Count |
|---|---|
| Real-named functions attempted | 2723 (2713 from `/MW`, 10 only in the text export) |
| Created with `create_function` and named | 2692 |
| Already created by Ghidra as a discovered callee (`FUN_`), then named | 14 |
| Not created | 17 |
| Prototype set | 503 |
| Functions that got a `_<address>` suffix for a name already in use | 2 |

Function count (`get_function_count`): 13060 before, 15766 after (+2706). `find_functions` lists
12806 before and 15512 after. `/MW` stayed at 31037. None of the program's earlier function names
changed, including the five MWSE mislabels fixed in r49.

1129 of the new functions are named `*_SEH` (exception-handling stubs that Astra names after their
parent).

## Skipped (`/MW` functions with no function in ours)

| Reason | Count |
|---|---|
| `sg_init_sub_*` (216 of them as `j_sg_init_sub_*`) | 13200 |
| `crt_init_sub_*` | 1365 |
| `iostream_init_sub_*` | 836 |
| `FUN_*` | 341 |
| `SEH_<address>` | 70 |
| `sub_*` | 58 |
| `j_nullsub*` | 2 |
| Anonymous `$n` type, `aliased_method` or `_or_` guess | 25 |
| Generic name with no class | 2 |

The `crt_init_sub_*`, `iostream_init_sub_*` and `SEH_<address>` names are treated as placeholders:
they only say what kind of compiler stub sits at an address (r47 left `crt_init_sub_*` as `FUN_` too).
They can be added if wanted.

## Not created

All 17 are MWSE `patch*` entries, places where MWSE writes its patches, not functions in this
executable.

| Bytes at the address | Count | Status in the TSV |
|---|---|---|
| NOP padding | 7 | `not_created_nop_padding` |
| Zero bytes | 4 | `not_created_zero_bytes` |
| Middle of other code | 6 | `not_created_mid_code` |

## Body ends

Ends are exclusive. 2554 of the 2706 match the end in Astra's text export; 152 differ.

- 128 are `patch*` entries in or near patch space.
- 24 are others. 13 stop short because a function that the program has as separate (for example
  `GUESS_ShowServiceRefusal` after `ui_clickBarter`, or the small `FUN_` after several
  `NiRTTI_ctor_*`) starts inside Astra's range. The remaining differences (`ui_onSelectMortar`,
  `ui_onSelectRetort` and `ui_onSelectAlembic` are 89 bytes longer, for example) were not examined.
- Against the body ends of the `/MW` Ghidra program, only 80 differ (78 `patch*` entries by 2 bytes,
  `patchResetLipsync` by 16, `ui_MenuBook_onTakeBook` by 3).

`ui_MenuJournal_onClickTopic` (0x6361b0) first came out 1 byte long because the bytes after its first
instruction had been disassembled one byte off. It was repaired (delete, clear flow, disassemble)
and now ends where Astra says (`created_repaired`).

## Names and prototypes

- Names follow r49: Astra's `Class::name` as `Class_name`; `j_` becomes `thunk_`; a name already in
  use gets `_<address>`. Library names are kept as `/MW` has them (some are mangled C++ names).
- Functions that Ghidra marks as thunks keep Astra's own name, without a `thunk_` prefix.
- A prototype was set only where every return and parameter type already exists in the program and
  Astra gives a calling convention. Skipped: the `*_SEH` stubs, prototypes with a missing type
  (mostly `UiElement`, `UIProperty`, `vec3`, `NiStream`, `NiRTTI`), ones with no convention and ones
  that return a structure through a hidden pointer. `this` stays `void*`; no types were imported.

## Files

- `r51_game_functions.tsv`: the 2723 attempted functions (address, name, `end_astra`, `end_ghidra`,
  status). It is the record of this pass; the rows were not appended to `names.tsv`.

## Next

Run `decomp/mw/ghidra_scripts/ApplyLocals.java` on the game program again, so that Astra's local
names are applied inside the new functions.
