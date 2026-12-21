# R47: MWSE's IDA names carried into the working programs

Static imported MWSE's IDA database into Ghidra as `/MW/Morrowind.Original.exe` and
`/MW/TES Construction Set.original.exe`. Its names map back to MWSE's own understanding of the
game, so Static asked that they take priority over ours (2026-12-21). This pass copied them, by
address, into `/CS-Ghidra/Morrowind.Original.exe` and `/CS-Ghidra/TES Construction Set.exe`.
Nothing was written to the `/MW` programs. Both working programs were saved.

## Counts

| | CS | Game |
|---|---|---|
| Unnamed functions (`FUN_`, `thunk_FUN_`, `GUESS_`) given the IDA name | 5180 | 4279 |
| Our own names replaced by the IDA name | 574 | 2347 |
| Our name kept (same name, or a generic IDA name with no typed `this`) | 52 | 297 |
| Skipped: the IDA name is a placeholder (`sub_`, `FUN_`, `sg_init_sub_*`, ...) | 3890 | 4401 |
| Skipped: a generic IDA name with no typed `this` | 697 | 824 |

A function is paired when the same address is a function in both programs. 235 CS names and
232 game names already existed elsewhere in the program; they carry `_<address>` (for example
`loadRecordSpecific_004c05c0`), and are mostly one IDA name used at several addresses.

## Rules

- A generic IDA name (`ctor`, `getName`, `SetAt`, a single word) gets its class as a prefix
  (`Alchemy_ctor`) only when IDA types it as `__thiscall` with a typed `this`; otherwise it is
  skipped. IDA's `j_` thunk types lose the `j_`.
- A thunk keeps the `thunk_` prefix on its target's new name.
- A name that repeats within one program gets `_2`, `_3`, ... or `_<address>`.

## Files

- `r47_ida_names.tsv`: each of our names the pass replaced (2921 rows, result `renamed`) and
  each one it kept (349 rows, `kept ours`), with the IDA name beside it. Read it to follow the
  older notes (r30-r46), which use our old names.
- `names.tsv`: the 2921 replacements appended (status `renamed_ida`). The 9459 unnamed functions
  that took an IDA name are not listed one by one; their names can be read again from Ghidra
  (`find_functions`) and their old names were `FUN_<address>`, `thunk_FUN_<address>` or a `GUESS_`.

## IDA names the review doubts (confirmed MWSE mislabels, fixed in r49)

`r47_review.md` read the bytes of five functions whose IDA names this pass applied and found
the names do not fit. Static's other session checked them against MWSE's own exports and
confirmed all five as MWSE mislabels. `r49_game_names.md` fixed them in the game program
(the names below are what Ghidra holds now). They are marked in `r47_review` and in
`r47_ida_names.tsv`:

| Address | MWSE label | Name now in Ghidra | What the bytes show |
|---|---|---|---|
| 0x531d70 | aiActionLookAtWeighting | MACT_aiActionAvoidWeighting | r42's step-away (avoid) score |
| 0x5217e0 | MACT_isFemale | MACT_isBipedCreature | returns the creature's biped bit |
| 0x440820 | ToggleSkyOff | WeatherController_enableSky | enable and disable were swapped |
| 0x440870 | ToggleSkyOn | WeatherController_disableSky | enable and disable were swapped |
| 0x4a6b70 | Lockpick_saveRecordSpecific (MWSE: Probe::saveRecordSpecific with a copy-pasted this=Lockpick*) | Probe_saveRecordSpecific | the class is Probe |

The pass also noticed IDA names that look odd and are worth a check before building on them:
`isBiped` on a CS repair-item text export, `getName` on a static's model getter, and
`NetImmerseInstance_readRegistryAndGetProcAddress` on the CS's save-preferences function.
