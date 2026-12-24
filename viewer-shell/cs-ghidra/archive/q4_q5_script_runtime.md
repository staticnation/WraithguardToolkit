# Q4 / Q5: CS script compiler per-function checks, and Morrowind.exe runtime limits

Read-only research in Ghidra ("TES Construction Set.exe" and "Morrowind.exe"). Wraithguard sources at c2df826.
Confidence is marked "verified" (read in the decompile) or "inferred".

## Q4a. Keyword opcodes below 0x1000

Verified from the CS compile loop FUN_00559ad0, the statement compiler FUN_00559f30 (a switch on the opcode) and the block scanners FUN_0055f8b0 / FUN_0055f9a0.

| word | CS opcode | Wraithguard |
|---|---|---|
| begin | 0x100 (name copied into the script header; no output) | matches |
| end | 0x101 (writes the 2 bytes) | `compiler.rs:1461` 0x0101 |
| short / long / float | 0x102 / 0x103 / 0x104, no bytes emitted; the name goes into the local lists | matches (declarations emit nothing) |
| set | 0x105 | `compiler.rs:2425` |
| if / else / elseif / endif | 0x106 / 0x107 / 0x108 / 0x109 | `compiler.rs:1482`, 2358, 2348, 2372 |
| while / endwhile | 0x10A / 0x10B | `compiler.rs:1557`, 2381 |
| `ref->` prefix | 0x10C, then a length byte (min 4) and the id | `compiler.rs:886` 0x010C |
| Show and the other console words (0x10D-0x129) | emitted like functions; `Return` is 0x124 | matches (`data.rs` 0x010D etc.; `compiler.rs:1538` 0x0124) |

Compile-time limits in the CS:
- **Script size.** After every statement the CS refuses once the compiled bytes exceed 0x3FFF, with "MAX_SCRIPT_SIZE breached ... Memory may be bashed" (FUN_00559ad0, string 0x6c52cc). The limit is 16383 bytes plus one statement.
  - Wraithguard has `DATA_SIZE = 65535` (`compiler.rs:96`) and `check.rs` has no size warning.
  - A script of 16 KB or more compiles in Wraithguard and is refused by the CS.
- **Nesting.** FUN_0055f8b0 (the `if` scan) and FUN_0055f9a0 (the `while` scan) count only levels nested inside the block being scanned.
  - They raise "Max nesting of 10 exceeded" when that relative depth passes 9, so the 10th nested `if`/`while` inside an outer one is the first refused.
  - `check.rs:310` counts the same kind of block on the stack and warns at 10 deep, which is about the same threshold.
  - The CS counts `if` against `if` and `while` against `while` separately, and Wraithguard also counts by kind. Matches.
- **MessageBox.**
  - More than 9 `%` in the line is refused as "Max variables of 10" (FUN_0055f7a0).
  - 10 or more quote pairs is refused as "Max buttons of 10" (FUN_0055f7f0). That is the message plus 9 buttons. `MAX_MSGBUTTONS = 9` matches.
  - A text of 512 bytes or more is refused. `CS_MAX_MESSAGE = 511` matches.
- **Local variable names.** The names go into a 0x1000-byte block ("MAX_VAR_NAMES_SIZE too small", FUN_00560590). I found no per-type count limit.
  - Wraithguard has `MAX_LOCALVARS = 255` per type (`compiler.rs:97`). I did not find a matching CS limit.

## Q4b. Per-function argument checks (FUN_00559f30)

The first thing FUN_00559f30 does for these statements is read a raw word (FUN_00561180) and apply atoi / atof to it.

- A variable name in a literal slot therefore reads as 0. I inferred this from the code and did not run it.
- For ID arguments it checks that the id exists. Wraithguard's `cs_refuses` has no loaded data, so it cannot do these checks. The Editor's `check.rs` only knows the globals list.

| function | what the CS requires (verified) | Wraithguard |
|---|---|---|
| FadeIn / FadeOut | one float, > 0 and <= 10 | `cs_refuses` agrees for literals. A variable reads as 0 and is refused by the CS (inferred); Wraithguard skips it. |
| FadeTo | integer alpha 0..100, then float time > 0 and <= 10; emits int32 + float | `cs_refuses` agrees for literals. Flags `[0x4,0x8]` match. |
| Lock | a lock level integer is required; any value | matches (flag 0x2, required) |
| GetEffect | name of the effect (an `sEffect...` GMST name), matched by prefix against the 143-entry effect table; emits the short index | **Differs.** MWEdit's compiler (`compiler.rs:1880`) also accepts a number 0..141. In the CS expression compiler (FUN_0055fb60, opcode 0x1138) a digit has no table entry. |
| GetPos / GetAngle / GetStartingPos / GetStartingAngle (0x100A-0x100F, in expressions) | the axis letter must be X, Y or Z after at most one leading quote or space character; otherwise "You need to enter an axis" | `compiler.rs` handles TK_XYZ. `check.rs` does not check it. |
| SetPos / SetAngle (0x100B / 0x100D, statements) | the axis word is read and its first letter upper-cased; the CS does not check X/Y/Z here, then a literal value (first char below ':') or a local variable | MWEdit flags `[0x40,0x8]`. Looser in the CS than the expression path. |
| Move / Rotate / MoveWorld / RotateWorld (0x1006-0x1009) | axis word (any letter is upper-cased; no X/Y/Z check) + literal value, atof | same flags `[0x40,0x8]` |
| PlaySound, PlaySound3D, PlayLoopSound3D, StopSound, GetSoundPlaying | a sound filename is required, and the sound id must exist ("Sound %s was not found", lookup FUN_005001d0) | not checkable in `cs_refuses` |
| PlaySoundVP / PlaySound3DVP / PlayLoopSound3DVP | sound id must exist; volume float 0..1 required; pitch required (any value) | `cs_refuses` checks the volume for literals. It does not check that the pitch exists or that the sound exists. |
| ModRegion | region id must exist. It reads 10 chances; a missing one counts as 0 and a value over 100 is clamped to 100. The sum must be exactly 100. Emits the name, then 10 bytes. | `cs_refuses` sums only when every chance is literal and at least one is given. A variable reads as 0 in the CS (inferred). |
| AddItem / RemoveItem / Drop (0x10D4 / 0x10D5 / 0x110D) | item id must exist (FUN_004fd7a0); count required, atoi, any int | flags `[0x20,0x2]` agree. The `Count of 0` rule is a load warning, not a compile check. |
| Journal / SetJournalIndex | the topic must exist in the dialogue list (FUN_00500380); the index is a literal digit or a local variable (s/l/f), not a global ("Only local variables allowed") | flags `[0x80020, 0x2]`. Wraithguard's F_VAR rule on global variables is similar but not identical. |
| PositionCell | x, y, z, z-rotation (4 required floats), then a cell id | flags agree. The CS does not check cell existence at compile time (`Cell %s was not found` applies to COC / CenterOnCell). |
| AITravel | x, y, z required; the 4th argument is optional | flags `[8,8,8,0x900]` agree |
| AIWander | range, duration and time required (3 numbers), then up to 10 idle chances | flags agree |
| Cast | spell id and target id must both exist; both go through the same generic lookup (FUN_004fd7a0), so any form id passes | flags `[0x40000020, 0xA0000020]`; no existence check |
| ChangeWeather | region id must exist; weather type is atoi with no range check | flags agree |
| PlaceAtPC / PlaceAtMe | item id must exist; count, distance and direction all required; direction must be at least 0 and below 4 ("direction entered is wrong") | flags `[0x20,0x2,0x8,0x2]` agree. **Gap:** no direction range check anywhere in Wraithguard. |

### Bare id versus a local variable

Verified in the expression compiler FUN_0055fb60, and the lookup order is the same for a quoted id, so `GetSoundPlaying "Drink"` is affected as well.
- For each word it first looks it up in the current script's own declared locals (FUN_00560650). It also matches globals ('G') and an object-variable form ('V') there.
- Only then does it try the function table (FUN_00560b80).
- Only after that does it fall through to the id types: script, global, object, topic, race, faction, sound.
- Only the script being compiled is searched, not every script's locals.
- A local named `drink` therefore wins over the sound "Drink" in `GetSoundPlaying "Drink"`. The statement then compiles with the variable and no sound id. I did not run the case.
- Wraithguard's tokenizer does the same for unquoted words (`compiler.rs:1283` finds locals before globals and functions), so unquoted ids match the CS.
- For a quoted id, `check.rs` does not warn about a local with the same name.

## Q5. Morrowind.exe at run time

- **Compiler inside the game.** The game carries the same compiler as the console, with the same "Script %s ..." strings and the same limits (nesting 10 at 0x7aebac, MessageBox buttons and variables at 0x7ae938 and 0x7ae968). Console compile errors appear as "Compiled script not saved!".
- **Run-time errors (interpreter FUN_005028a0 and the dispatcher FUN_00505770).**
  - The opcode minus 0x1000 is the index into the 0x7a9540 table.
  - An index below 0: "Trying to RunFunction less than index 0".
  - An index of 0x1BD (445) or more: "Trying to RunFunction index greater than function count".
  - A table entry with no code (CellUpdate): "Need to add RunFunction code for ...".
  - Each of the three logs via FUN_00477400 and sets script field +0x3C to 0. Its text says "The script will not run anymore"; I did not follow what that field controls.
  - A bad `set` expression also logs and sets +0x3C to 0.
  - `Expression Error: STACKOVERFLOW` and `STACKUNDERFLOW` are error codes from the expression evaluator (FUN_004790e0, FUN_00478620). `Script Error: IFSTACKOVERFLOW`, `IFSTACKUNDERFLOW`, `WSTACKOVERFLOW` and `WSTACKUNDERFLOW` are in the same error-name table. I did not find the stack sizes.
- **Local variable access.**
  - "Trying to access / set short|long|float %d in script %s when there are only %d local ..." is logged when an index is out of range (for example 0x7af718).
  - "No variables in script %s" is the console command 0x10E (a variable dump for global scripts), not an error.
  - The interpreter's scratch buffer for expressions is 0x200 bytes.
- **Text limits when loading.** The loader helper `GetChunkData` is FUN_004b6880.
  - Called with a size, it reads size-1 bytes, writes a NUL, and logs "Chunk size %d too big ... Max size is %d, data truncated". It truncates and does not refuse the file.
  - Called with 0 it reads the whole chunk, and I saw no limit.
  - Fixed sizes I saw:
    - script header name 0x34 (FUN_004ff9d0, the script reload path)
    - file name fields 0x104
    - one `SCVR` read at 0x200, in a save-game loader chain (`NPCC`, `QSTR`, `ACDT`), not the plugin loader
  - I did not find where plugin INFO text, BOOK text or record names are loaded with a size. Those fields are probably table-driven. So Wraithguard's 512-character INFO warning (`verify.rs:429`) and 29000-character BOOK warning (`verify.rs:413`) are CS-side rules, not run-time game limits.
- **LAND missing.**
  - FUN_004ca9e0 (the terrain query) returns (0, 0, -2048.0) for a position with no land.
  - FUN_004ca3c0 pre-fills its grid with -2048.0 (0xC5000000).
  - FUN_004c54c0 sets a default land value of -2048.0 at +0x40.
  - Wraithguard's `build.rs:1474` creates a new LAND with -2048.0, which is consistent.

## Ranked recommendations

1. `check.rs`: add a "compiled script may exceed 16383 bytes, the CS refuses" warning. The simplest route is to warn when `Compiler` reports a size above 0x3FFF. `compiler.rs` `DATA_SIZE = 65535` should stay for MWEdit parity, so add the CS limit as a separate constant.
2. `check.rs` / `cs_refuses`: add the PlaceAtPC / PlaceAtMe direction check (0 to 3). Add an SetPos / GetPos axis check (X, Y or Z) for the expression path.
3. `compiler.rs:1880` (GetEffect): add a warning that the CS does not accept a numeric effect id; only the `sEffect...` name works.
4. `check_script` / `cs_refuses`: pass a known-id set from the loaded records and flag missing sound, region, spell, item, topic and cell ids. These are the CS's "was not found" compile errors. It needs loaded data, which `check_script` currently lacks beyond globals.
5. `cs_refuses`: treat a non-literal in FadeIn / FadeOut / FadeTo / ModRegion slots as a likely CS refusal (the CS reads it as 0). Mark it inferred.
6. `check.rs`: a quoted id equal to a local variable name (e.g. `GetSoundPlaying "Drink"` with `drink` declared) should warn.
7. Do not present the INFO 512 and BOOK 29000 rules as game limits; keep them CS-only.
