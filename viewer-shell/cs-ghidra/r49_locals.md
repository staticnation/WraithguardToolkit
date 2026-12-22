# R49: Astra's local variable names

Greatness7's Astra database also names local variables. The exporter in `decomp/mw/idb2ghidra`
(outside this repo) now writes them to `decomp/mw/Output/lvars.tsv`, and
`decomp/mw/ghidra_scripts/ApplyLocals.java` applies them to a Ghidra program.

The script has **not** been run on `/CS-Ghidra/Morrowind.Original.exe`: the Ghidra MCP server has
script execution turned off, so it is run from the Script Manager.

## Where the names are

- Stack variables are members of each function's frame type. The frame has unnamed holes; each
  member stores its distance from the previous one, and only a running sum of those gives the right
  offset. All 12977 members that still have an automatic `var_N` name agree with it.
- Register variables: 93, nearly all a second copy of `this`.
- No Hex-Rays saved variable settings are in this database, so a register variable renamed only in
  the decompiler has nothing to transfer.

## Exported

| What | Count |
|---|---|
| Functions with at least one named local or argument | 5192 |
| Named stack locals | 6170 |
| Named stack arguments | 8583 |
| Register variables | 93 |

## Test run

On a scratch copy of the game executable, analyzed headless with no MWSE import:

| Result | Count |
|---|---|
| Stack locals applied (9 of them untyped: the IDA type does not fit the slot) | 4734 |
| Register variables applied | 1 |
| Data types added under `/MWSE` | 590 |
| Conflicts | 0 |
| Stack entries in functions that program does not have | 4950 |
| Arguments with no parameter at that offset | 5068 |
| Register variables with no matching decompiler variable | 66 |
| Register variables in functions that program does not have | 26 |
| Stack entry not below the return address | 1 |

A second run changes nothing. In `combatWeaponStrike` (0x556f40), `scriptOp` (0x505770) and
`activateMagic` (0x454a60) every exported local is applied (6, 24 and 3).

The CS program has a different set of functions and signatures, so its counts will differ. A sample
of one function in twelve suggests that about 92% of the named stack locals are in functions it has.
Names set by hand there are kept and listed as conflicts (`--overwrite` replaces them).

## Applied (2026-12-22)

Static ran `ImportIdbData.java` and then `ApplyLocals.java` on `/CS-Ghidra/Morrowind.Original.exe`, our game program,
and `ApplyLocals.java` on `/MW/Morrowind.Original.exe`. In each, 6,169 stack locals and 1 register local were applied, with no types added.
0x556f40, 0x454a60 and 0x401060 show the names in both.

The import put the MWSE label `isFemale` back on 0x5217e0 in our program. It is `MACT::isBipedCreature` again: the bytes
return the creature's biped bit (`r47_ida_names.md`). `ImportIdbData.java` overwrites function names, so check the
corrected names after any new run; `ApplyLocals.java` does not touch them.

## Does not transfer

- Locals in functions Ghidra has not created.
- Argument names where Ghidra's prototype has no parameter at that stack offset, or already has a name.
- Register variables that the decompiler merges, splits or removes.
