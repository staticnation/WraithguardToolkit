# The Construction Set's script compiler

This file covers how `TES Construction Set.exe` turns MWScript source into compiled bytes: when it compiles, how it
reads lines and words, its keyword and function tables, blocks and limits, local variables, the argument rules of every
statement function, expressions, how a word is resolved to a variable or an id, references (`ref->`, `ref.var`), the
bytes it writes (with GetFactionReaction 0x1153 as the worked case) and the quirks that make it accept or refuse what
other compilers do not. How the game runs the bytes belongs to the script runtime notes; it appears here only where a
round read both sides of one encoding.

Each fact ends with [status; sources]. Status: settled (read in the program, high confidence), corrected (a later
round overturned an earlier claim; the fact given is the current one), open (not settled: medium or low confidence,
inferred, or unread). A source like r58_open §7 is section 7 of archive/r58_open.md. Programs: the game means
/Morrowind.Original.exe (unpatched) unless /Morrowind.exe (the Code Patch build) is named; the CS is /TES Construction
Set.exe. Open questions are gathered in OPEN.md.

All addresses below are in the CS unless the game is named.

## 1. Where the compiler sits and when it runs

### 1.1 The functions

- Compile driver `CompileScriptSource` FUN_00559ad0 (0x559ad0): the first statement must be `begin` (0x100), else
  "You need to start scripts with "begin ScriptName"" (string 0x6c538c); it runs the statement compiler once per
  statement; it refuses after any statement that leaves the output above 0x3FFF bytes ("MAX_SCRIPT_SIZE breached ...
  Memory may be bashed", 0x6c52cc); with no `end` it reports "You need to end a script with end scriptname" (0x6c5264).
  [settled; r1_compiler §Architecture, q4_q5_script_runtime §Q4a, r11 rows 10, 13, 19]
- Statement compiler `CompileScriptStatement` FUN_00559f30 (0x559f30): one big switch on the opcode, grouping the 445
  functions into about 60 handlers (groups g0..g60 in the signature table) plus the keyword cases. It is one of the
  large `JMP [reg*4+table]` switches; its case labels are opcode numbers with no name table. [settled; r1_compiler
  §Architecture, r46_tables "Other switch tables"]
- Expression compiler FUN_0055fb60 (0x55fb60): compiles the functions and terms inside `if`, `elseif`, `while` and the
  right side of `set`, after the infix converter `InfixToPostfix` FUN_00486b60 (0x486b60). [settled; r1_compiler
  §Architecture, r11 intro]
- Line reader FUN_00560e40, word reader FUN_00561180 with its skip FUN_00561150, command-word reader FUN_00560cb0
  (`ParseScriptCommandOpcode`), `->` splitter FUN_00560fd0, function-name lookup FUN_00560b80, animation-group lookup
  FUN_00560c40, variable lookup FUN_00560650, local-name block writer FUN_00560590, `%` counter FUN_0055f7a0, button
  counter FUN_0055f7f0, `if` scanner FUN_0055f8b0, `while` scanner FUN_0055f9a0, parenthesis check FUN_0055fa80, quote
  check FUN_0055faf0, error reporter FUN_00559a10, store results `StoreCompiledScriptResults` FUN_00561ce0, compare
  results FUN_00561dd0, dialogue wrapper FUN_005680d0. [settled; r11 intro, r1_compiler §Architecture, r22 §4]
- The bytes at 0x560b98-0x560daf are code, not a table: 0x560b80 (name lookup), 0x560c40 (animation group lookup),
  0x560cb0 (command word to opcode). [settled; r1_compiler §Architecture]
- The error reporter FUN_00559a10 shows a message box and sets the error flag 0x6d61c0. It formats with vsprintf into a
  260-byte stack buffer, so a very long id in a message (a word can be 511 characters) overruns it. [settled; r108 §5] That the CS then
  crashes: open (M).

### 1.2 When the CS compiles

- The compiler has three kinds of caller, and nothing else calls FUN_00559ad0, FUN_00559e70, FUN_00559f30 or
  FUN_00561ce0 [settled; r15 §2, r22 §4]:
  - Dialogue results: the wrapper FUN_005680d0, called only from FUN_004f2810 with the INFO result text, mode
    "Dialogue CompileAndRun". [settled; r15 §2]
  - The Script Edit window: two spots (0x42cbfe and 0x42d124-0x42d157) take the edit control's text with GetWindowText,
    store it as the record's source via 0x4044ad, compile with FUN_00559ad0, and only on success call FUN_00561ce0 to
    store the results. [settled; r15 §2]
  - "Recompile All": the Script Edit window's WM_COMMAND handler FUN_0042c6c0, cases 0x9ce6 and 0x9d12. [corrected;
    r22 §4 over r15 §2 (which found the menu string 0x697cf2 with no code reference and no handler; the string sits in
    an ASCII table with no pointer xref)]
- Nothing in the record loader or the save path compiles (SCPT writers 0x5643c0 / 0x5643a0, loader FUN_005641d0). The
  CS recompiles a script only when its window compiles it (or a dialogue result is edited), or on Recompile All; never
  on load or save. [settled; r15 §2, r22 §4]
- Recompile All loops over every script record in the data handler's script list (DataHandlerGlobal+0x28; first/next
  FUN_00490660 / FUN_00490680), skipping deleted ones (flag 0x20). For each it writes "Script (n\total) name" to the
  status control, compiles the stored source (record+0x54) with the shared compiler DAT_006cea28, ignoring the return
  value, then FUN_00561dd0 compares the output with the record (name case-insensitive, the five header counts, SCDT
  bytes, SCVR bytes). Only when they differ does FUN_00561ce0 rewrite header, SCVR and SCDT and mark the record
  modified; unchanged scripts are untouched. Then a uniqueness check on each id: a record of another type with the same
  id logs 'Script ID "%s" is not unique! Previous object is type %s' (or "type UNKNOWN") to the warnings log. It ends
  with FUN_005004c0 on the data handler and clears the status. [settled; r22 §4]
- Recompile All on a script that no longer compiles: the caller ignores the result and FUN_00561ce0 has no guard, so the
  empty output is stored and the record marked modified: code size 0, no names, but the counts of the locals read before
  the error stay in the header. Read, not run. [corrected; r108 §6 over r22 §4 (which said no locals)]
  - App (as of r22): Wraithguard has no recompile-all; it keeps the old bytecode on a failed compile (the safer
    behaviour).

### 1.3 What a script record keeps

- The record holds the 13-dword SCHD (name 32 bytes, short / long / float counts, code size, local-name size), the SCVR
  name block (+0x50, size at +0x40) and the SCDT bytes (+0x58, size at +0x3c); the source text is at +0x54.
  FUN_00561ce0 overwrites all of them together on a successful compile (header copied whole, name block and code freshly
  allocated). [settled; r15 §2, r22 §4]
- An unedited script keeps its SCDT byte for byte; the loader FUN_005641d0 even reloads SCDT from the file on demand
  ("Unable to reload compiled data"). [settled; r15 §2]
- The SCHD name is rewritten from the `begin` word on each successful compile, so a script whose `begin` name differs
  from its id gets that name in SCHD. [settled; r15 §2]
  - App (as of r15): the tes3 `Script` writes its id as the SCHD name and has no separate field, so following the
    `begin` word would rename the record; left as is (low impact).
- A failed compile still stores the text (it is stored before compiling); the old header, SCVR and SCDT stay. Every
  error string says "Compiled script not saved!". [settled; r15 §2]
- Line numbers in CS messages count physical lines, blank and comment lines included. [settled; r11 Notes]

Sources: [r1_compiler](archive/r1_compiler.md), [q4_q5_script_runtime](archive/q4_q5_script_runtime.md),
[r11](archive/r11.md), [r15](archive/r15.md), [r22](archive/r22.md), [r46_tables](archive/r46_tables.md)

## 2. Reading the source: lines, comments and words

### 2.1 Lines

- Only CR ends a line. A lone LF is an ordinary character, swallowed only when it directly follows a CR. [settled;
  r11 row 1, r15 §3]
- `;` starts a comment anywhere on the line, even inside a quoted string (there is no quote tracking), and the comment
  runs to the next LF. So `MessageBox "a; b" "OK"` becomes `MessageBox "a` and fails with "Miss matched quotes"; in
  Say and StreamMusic the text is silently cut. [settled; r11 row 2, r1_compiler §Q5]
- Hence: an LF-only script is read as one long line in which the word reader (which skips only space, tab and comma)
  meets LF as a bad character; a CR-only script is read as separate lines, except that a `;` comment swallows
  everything up to the next LF, i.e. the rest of the file. CRLF is the only safe form. The game runs SCDT, so the
  source form does not matter in game. [settled (rule), settled for the comment; r11 row 1, r15 §3, r108 §5]
  - App (as of r15): `edit.rs` turns every line break into CRLF on a script edit; `scripts.rs bare_lf_finding` warns on
    stored text with a bare LF; Script Edit warns on a lone CR and on a `;` before a CR-only break.
- Characters at the start of a line that are not a letter, digit or quote are dropped (space, tab, `-`, `(`, `.`, `_`,
  `,`, `;` ...). `(if x == 1)` reads as `if x == 1)`; `_foo` reads as `foo`. [settled; r11 row 4, r1_compiler §Q5]
- A line of 512 or more characters, counted after the comment and leading junk are dropped (command word, ids,
  strings and trailing spaces all count), reports "Script %s Line %d too long in script" (0x6c7d80) as a message box,
  once per extra character; the reader keeps copying past the 512-byte buffer into the neighbouring word buffer and
  compiling carries on. This whole-line limit, not the 511-byte text limit, is what really bounds a MessageBox or Say
  text. The script is stored if the rest compiles (the error flag is read for dialogue results only), and the characters
  past 512 are overwritten by the next word read, so the end of the line is lost. [settled; r108 §5, r11 row 3]
- Trailing blanks are trimmed. [settled; r1_compiler §Q5]

### 2.2 Words

- Before each word the reader skips any mix of spaces, tabs and commas. So between arguments a comma is whitespace,
  any number of them: `Position 1,2,3,4`, `AddItem "gold_001",100` and `AddItem "gold_001" , , 100` are identical. Tabs
  are plain whitespace. [settled; r1_compiler §Q5, r11 row 6, r11 Notes]
- A word is letters, digits, `.`, `-` and `_` (C-library `isalnum`, so a byte above 127 ends it). Any other character
  (a comma, apostrophe, `#`, `+`, an accented letter) ends the word, so ids with apostrophes, spaces or accents need
  quotes. A word that starts with a quote runs to the closing quote and may then be followed by `.name`. [settled;
  r1_compiler §Q5, r11 row 5 (rule read; M on the aftermath)]
- A comma ends a number: `1,000` reads 1; `PlaySoundVP "s", 0,5, 1` reads volume 0, pitch 5; `Move X, 1,5` moves 1.
  [settled (rule), open (I) for the examples; r1_compiler §Q5, r11 row 6]
- A word that starts with a letter and contains `.` (or a quoted word followed by `.name`) is split at the dot: the
  left part must be "Player", an object with a placed reference, or a script id, else "Object/Script ID (%s) not
  found"; the right part is looked up as a variable of that object or script. [open (M); r11 row 8, r1_compiler §Q4]

Sources: [r1_compiler](archive/r1_compiler.md), [r11](archive/r11.md), [r15](archive/r15.md)

## 3. The keyword and function tables

### 3.1 Lookup order for a command word

- `ParseScriptCommandOpcode` 0x560cb0 looks the first word up in the keyword table first (name or alias,
  case-insensitive), then in the function table; a miss is "Script command "%s" not found on line %d" (0x6c7cf0).
  [settled; r1_compiler §Architecture, r22 §5]
- The function table at 0x6c1350 has 12-byte rows (name, alias, opcode), ends at 0x6c282f and holds NO argument data.
  FUN_00560b80 is only a name-to-opcode lookup: linear, case-insensitive against the name, then the alias. A miss
  prints "Syntax Error Line %d. Could not find function". [settled; r1_compiler §Architecture]
- The game's function table 0x7a9540 has the same names, aliases and opcodes (checked for 0x1110, 0x1111, 0x1153 and,
  per r43_script, the whole table). [settled; r7 intro, r43_script intro]
- The CS's own table spells one name `GetPlayerViewSwitch,` (opcode 0x10E4, with the comma, in the CS table and the
  game's). The lookup compares the whole word and a comma ends a word, so the function can never be typed: it is
  always "not found". [settled; r1_compiler §Q5]
- Full list of the 445 functions (opcodes 0x1000-0x11BC) with their statement arguments, from the handler groups:
  [r1_signatures.tsv](r1_signatures.tsv). Its legend is in §6.5 below. [settled; r1_compiler intro]

### 3.2 The keyword table

- The keyword table is at 0x6c1038: 66 rows of 12 bytes (name, alias, opcode), opcodes 0x100-0x141. Rows 0-12 are the
  language (Begin 0x100, End 0x101, Short 0x102, Long 0x103, Float 0x104, Set 0x105, If 0x106, Else 0x107, ElseIf
  0x108, EndIf 0x109, While 0x10A, EndWhile 0x10B, `->` 0x10C). Rows 13-65 are 53 console words, Show (row 13) and
  Return (row 36) among them. [corrected; r22 §5 over r11 row 14 (which said 54 console keywords)]
- The 53 words, with the CS's aliases: Show 0x10d; ShowVars/SV 10e; ToggleStats/TST 10f; ToggleCombatStats/TCS 110;
  ToggleLights/TL 111; ToggleGodMode/TGM 112; ToggleAI/TAI 113; ToggleBorders/TB 114; ToggleSky/TS 115; ToggleWorld/TW
  116; ToggleWireframe/TWF 117; ToggleCollision/TCL 118; ToggleCollisionBoxes/TCB 119; ToggleCollisionGrid/TCG 11a;
  ToggleDebugText/TDT 11b; ToggleTextureString/TTS 11c; ToggleGrid/TG 11d; ToggleMenus/TM 11e; StopCellTest/SCT 11f;
  TestCells 120; TestInteriorCells 121; TestModels/T3D 122; ShowScenegraph/SSG 123; Return 124; ToggleScriptOutput/TSO
  125; MenuTest 126; MoveOneToOne/MOTO 127; ToggleVanityMode/TVM 128; ToggleWater/TWA 129; BetaComment/BC 12a;
  ToggleMagicStats/TMS 12b; ToggleDialogueStats/TDS 12c; ToggleKillStats/TKS 12d; PurgeTextures/PT 12e; ShowAnim/SA
  12f; ToggleScripts 130; FixMe 131; ToggleLoadFade/TLF 132; ShowGroup/SG 133; ShowTargets/ST 134; Help 135;
  TogglePathGrid/TPG 136; ToggleFullHelp/TFH 137; TestThreadCells 138; CreateMaps 139; ToggleFogOfWar/TFOW 13a;
  OutputRefInfo/ORI 13b; ResetActors/RA 13c; FillJournal 13d; FillMap 13e; EnableRest 13f; OutputRefCounts 140;
  OutputObjCounts 141. [settled; r22 §5]
- The CS does not refuse console words in a script. The statement compiler emits just the 2-byte opcode, with no
  argument read, for 0x10E-0x129 and 0x12B-0x138 (jump table 0x55e1c8, index bytes 0x55e1fc, shared target 0x55a9b5).
  Show 0x10D reads a variable word through 0x560650 (global or local). MenuTest 0x126 takes one word, copied.
  BetaComment 0x12A and CreateMaps 0x139 compile to nothing and return success (the rest of a BetaComment line is
  ignored). [corrected; r22 §5 over r1_compiler §Q2 (which had 0x12B-0x141 all emitted and BetaComment only "no
  checks")]
- 0x13A-0x141 take the same emit path (read from the branch structure). [open (M); r22 §5]
- The game runs them: `ExecuteScriptStatements` 0x5028a0 (game) has a case for each of 0x10D-0x141. ShowVars 0x10E lists
  globals and script variables; 0x10F flips the stats flags; ToggleScripts 0x130 flips flag 0x400000, which gates ALL
  script running. Output goes to the console only when the verbose byte DAT_007cebdc (game) is set. [settled; r22 §5]
  - App (as of r22): 15 of the 53 were in `data.rs`, and `TA` was listed as ToggleAI's alias (the CS alias is TAI); the
    rest got "is not a function the game knows".

### 3.3 Other name tables the compiler uses

- Animation groups: 150 names at 0x69ab3c (Idle .. InventoryWeaponTwoWide), matched exactly, case-insensitive, by
  0x560c40. [settled; r1_compiler §Architecture]
- Magic effects: GetEffect matches against the 143-entry effect table of `sEffect...` GMST names. [settled;
  q4_q5_script_runtime §Q4b, r1_compiler §Q1]

Sources: [r1_compiler](archive/r1_compiler.md), [r11](archive/r11.md), [r22](archive/r22.md), [r7](archive/r7.md),
[q4_q5_script_runtime](archive/q4_q5_script_runtime.md), [r43_script](archive/r43_script.md)

## 4. Script structure, blocks and limits

### 4.1 Begin and end

- `begin` (0x100) takes one word, copied into the script name used in messages and into SCHD; it is NOT compared to the
  record id, and it emits nothing. [settled; r1_compiler §Q2, q4_q5_script_runtime §Q4a, r11 row 10]
- A second `begin` is accepted: it only re-copies the name and emits nothing. [settled; r11 row 11]
- `end` (0x101) writes its 2 bytes and the driver stops; text after the first `end` is never read by the compiler.
  [settled; r1_compiler §Q2, r11 row 12]
- The if/while scanners do keep reading past `end`, so an `endif` after `end` can satisfy a missing one. [settled;
  r11 row 12]

### 4.2 If, else, while

- `if` 0x106, `elseif` 0x108 and `while` 0x10A: a balanced-parentheses check ("Miss mached parenthesis", 0x6c7960),
  then the expression is compiled. `else` 0x107, `endif` 0x109 and `endwhile` 0x10B take no arguments. [settled;
  r1_compiler §Q2]
- `else if (cond)` is read as plain `else`: the case reads no argument, so `if (cond)` is silently dropped, no block
  opens, the else branch runs unconditionally, and the author's matching `endif` is one too many (which the CS
  accepts). [settled; r11 row 15]
- The CS never pairs `endif` / `endwhile` itself: only forward scans from `if`, `elseif`, `else` and `while` exist. An
  `endif` with no `if`, an `else` or `elseif` after an `else`, and crossings like `if ... while ... endif ... endwhile`
  all compile. An `if` or `while` with no closer, or an `else` / `elseif` with no `endif` after it, is "Miss matched
  if/else/endif" (or while/endwhile) at the opening line. [settled; r11 row 16]
- Nesting: the scanners FUN_0055f8b0 (`if`) and FUN_0055f9a0 (`while`) count only levels nested INSIDE the block being
  scanned, per kind (`if` against `if`, `while` against `while`, across interleaved blocks). "Max nesting of 10
  exceeded" is raised when that inner depth passes 9 (`9 < depth`), so the 11th level counted from the outermost (the
  10th inside it) is the first refused. [settled; r11 row 17, q4_q5_script_runtime §Q4a]
  - App (as of r11): check.rs had warned one level early; fixed 2026-12-07 to warn at the 11th level.
- Skip counts for if / else / elseif / while are statement counts in ONE byte (declarations not counted, nested
  if/endif lines counted); over 255 wraps silently. The expression length byte wraps the same way, with no check.
  [settled; r11 row 18]
- There is no limit on the length of an `elseif` chain in the CS itself (the 20-chain issue is game-side). [settled;
  r11 Notes]

### 4.3 Size

- After any statement that leaves the compiled output above 0x3FFF bytes, the driver refuses with "MAX_SCRIPT_SIZE
  breached ... Memory may be bashed" (0x6c52cc). The limit is 16383 bytes plus one statement. [settled;
  q4_q5_script_runtime §Q4a, r1_compiler §Architecture, r11 row 19]
  - App (as of r11): `compiler.rs` keeps `DATA_SIZE = 65535` for MWEdit parity and warns at `CS_MAX_SCRIPT_SIZE`.

Sources: [r1_compiler](archive/r1_compiler.md), [q4_q5_script_runtime](archive/q4_q5_script_runtime.md),
[r11](archive/r11.md)

## 5. Local variables

- `short` / `long` / `float` (0x102 / 0x103 / 0x104) take a word, add it to the local lists and emit nothing. There is
  no duplicate check and no keyword check. [settled; r1_compiler §Q2, q4_q5_script_runtime §Q4a]
- Each declaration stores a POINTER into the raw source line, found with a case-sensitive `strstr(line start, name)`.
  A name that is a substring of earlier text on the same line (the keyword as typed) points into the keyword: `short
  s`, `short o`, `long l`, `long n`, `float f`, `float a`, `float t`, `float lo` ... The lookup then compares "s" with
  "short", finds a letter next, and never finds the variable ("Could not find variable"); the script header gets the
  name "short". Case matters: `short S` is fine. Rare in practice. [settled; r108 §6, r11 row 26]
- All local names are copied into one 0x1000-byte block (name + NUL each; shorts, then longs, then floats) by
  FUN_00560590. When the total reaches 4096 bytes it reports "MAX_VAR_NAMES_SIZE too small" (0x6c7b5c); the message
  only, the compile result is not flagged. [settled; r11 row 27, r1_compiler §Q2, q4_q5_script_runtime §Q4a]
- No per-type count limit and no name-length limit besides that block: the index is a u16, written as index+1.
  [settled; r108 §6, r11 row 28]
  - App (as of r11): Wraithguard's compiler refuses over 255 per type and over 32 characters (MWEdit's limits), so a
    256th local or a longer name is not a CS error.
- Duplicate declarations are accepted; each takes a slot and the first match is used. The lists are searched short,
  then long, then float. [settled; r11 row 29]
- A local named like a keyword is accepted; the keyword wins only in command position. [settled; r11 Notes]

Sources: [r11](archive/r11.md), [r1_compiler](archive/r1_compiler.md),
[q4_q5_script_runtime](archive/q4_q5_script_runtime.md)

## 6. Statement arguments

### 6.1 How arguments are checked

- Arguments are checked BY HAND, per function, in the statement compiler FUN_00559f30, and for functions inside
  expressions in FUN_0055fb60; the function table carries no argument data. [settled; r1_compiler §Architecture]
- Statement handlers start by reading a raw word (FUN_00561180) and applying atoi or atof to it where a number is
  wanted. [settled; q4_q5_script_runtime §Q4b]
- There is no per-function "needs a reference" flag (see §9). [settled; r1_compiler §Architecture]
- Nothing checks the end of the line: words after the last argument are ignored in every statement (`AddItem gold_001
  10 20` compiles). Next to an optional trailing argument (PlayGroup flag, AIEscort reset, PCRaiseRank faction) a stray
  comma-separated word or extra word becomes that argument. [settled; r1_compiler §Q1, §Q5, r11 row 7]
  - App (as of r1): Wraithguard's compiler errors on stray words (stricter; kept).

### 6.2 A variable where the CS wants a number

Two kinds of slot, and neither says "literal required" [settled; r1_compiler §Q3, r11 row 32]:

1. Literal-or-local slots (`val`): a word whose first character is below ':' (digit, `-`, `.`, `+`) is read as a
   number by atof; otherwise the word must compile (via 0x55fb60) to exactly one LOCAL variable of type short, long or
   float. A global, a function, an id or another script's variable gives "Script %s Only local variables allowed on
   line %d?" (0x6c7430); a word found nowhere gives only the Could-not-find message; a missing value gives "You need to
   enter a value (float or int)" (0x6c7490). Slots: Set*/Mod* values (g1, g7, g17, g19), SetPos / SetAngle value,
   Journal and SetJournalIndex index, PlaceItem and PlaceItemCell coordinates and rotation, GetSquareRoot.
2. Pure number slots: atof or atoi directly on the word, so a variable name reads as 0 with no message. Covers
   Position, PositionCell, Move / Rotate / MoveWorld / RotateWorld value, AddItem / RemoveItem / Drop count, PlaceAtPC /
   PlaceAtMe count, distance and direction, Random (statement), SetLevel, GetArmorType, Lock, RemoveEffects,
   ChangeWeather type, ModRegion chances, CenterOnExterior, PlaySound*VP volume and pitch, AIEscort / AIFollow /
   AITravel / AIWander values, Face, AddToLev* level, PlayGroup / LoopGroup counts, PlayBink flag, SetFactionReaction
   amount, SetPCFacRep / ModPCFacRep. Where a range rule exists the silent 0 can trip it: FadeIn / FadeOut (0 is
   refused, "greater than 0"), FadeTo time, ModRegion (sum not 100), SetDelete ("1 or 0"); a PlaceAtPC / PlaceAtMe
   direction of 0 passes.

- The "variable reads as 0" outcome is what atof / atoi give, not run in the CS. [settled; r108 §6, r1_compiler
  §Q3, q4_q5_script_runtime §Q4b]
- An int slot truncates: `AddItem x 2.5` adds 2, `1e3` reads 1, `0x10` reads 0, `5abc` reads 5. A float slot reads `1e3`
  as 1000 but no hex. [settled; r108 §6, r11 row 31]
- SetDelete (g59) takes only a literal 0 or 1; a variable reads 0 and is refused too ("You need to enter a 1 or 0",
  0x6c55d8). [settled; r11 row 33, r1_compiler §Q1]

### 6.3 Per-function rules (statement form)

String addresses are the CS's message strings; their xref sites are in 0x55a2xx-0x55e1xx. "Exists (any record)"
means the generic lookup FUN_004fd7a0, which passes any record kind. [settled for every row unless marked;
r1_compiler §Q1, q4_q5_script_runtime §Q4b]

| Group | Functions | Arguments and rule | Messages |
|---|---|---|---|
| g0, g3, g10, g16, g20 | every Get* and no-argument command | no argument read; trailing words ignored | |
| g7, g1, g17, g19, plus 0x1030 / 0x1031 / 0x1060 / 0x1061 | Set*/Mod* stats, skills, resists, Fight/Flee/Alarm/Hello, Mod/Hurt health, SetScale ... | `val` (literal or local) | 0x6c7430, 0x6c7490. The four listed opcodes sit outside the case lists and follow the same pattern [settled; r108 §6] |
| g8 | SetPos, SetAngle (0x100B / 0x100D) | axis word: only its first character is taken and upper-cased, not checked for X/Y/Z; then `val` | missing axis: "You need to enter an axis (X,Y,Z)" (0x6c755c) |
| g9 | GetPos, GetAngle, GetStartingPos, GetStartingAngle as statements | axis, first character only, not checked | |
| g15 | Move, Rotate, MoveWorld, RotateWorld (0x1006-0x1009) | axis (first letter upper-cased, no X/Y/Z check) + float by atof | "You need to enter a value (float or int)." |
| g13 | Position | 4 floats: x, y, z, z rotation | 0x6c774c, 0x6c76e8, 0x6c7684, 0x6c7620 |
| g14 | PositionCell | the same 4 floats, then a cell name that is NOT looked up | "You need to enter a cell id" (0x6c75c0) |
| g11 / g12 | PlayGroup / LoopGroup | group name, [loop count], [flag]; the name must be one of the 150 groups; LoopGroup's count is required; flag by atoi, optional | "Animation group "%s" not found" (0x6c7364); missing name 0x6c73c8; "Animation group loop count not found" (0x6c72fc) |
| g2, g36, and 0x1001 | StartCombat, GetLineOfSight/GetLOS, GetDetected, GetTarget, GetDistance | refid: "Player" or an object with a placed reference | "NPC/Creature %s was not found" (0x6c6d44) / "Need an NPC/Creature id" (0x6c6da4) |
| g4 | StartScript, StopScript, ScriptRunning | script id must exist | "Script %s was not found" (0x6c7254) / "Need a script id" (0x6c72ac) |
| g5 | Random (statement) | int by atoi; 0 passes here | "You need to enter an integer" (0x6c6ce4) |
| g6, g23 | AddTopic, GetJournalIndex | topic must exist as a DIAL record (any dialogue type; lookup FUN_00500380) | "Dialogue topic %s was not found" (0x6c6c04) / "Function needs to have a dialogue topic ID" (0x6c6c68) |
| g22 | Journal, SetJournalIndex | topic + index; the index is a literal (atoi) or a LOCAL variable (short, long or float), not a global | "You need to enter a journal index" (0x6c6b24); "Journal needs to have a dialogue jounal ID" (0x6c6b88); "Only local variables allowed" |
| g18, g24 | PCExpelled, PCRaiseRank, PCLowerRank, PCExpell, PCClearExpelled, GetPCFacRep, GetPCRank, PCJoinFaction | optional faction id, copied as is; NO existence check, no message | |
| g27 | SetPCFacRep, ModPCFacRep | float + optional faction | "You need to enter a value (float or int)" |
| g25 | AddItem, RemoveItem, Drop (0x10D4 / 0x10D5 / 0x110D) | item id exists (any record) + count by atoi (required, any integer) | "Item %s was not found" (0x6c6a54) / "Item function needs to have an item ID" (0x6c6aac); "You need to enter a count" (0x6c69f8) |
| g28 | PlaceAtPC, PlaceAtMe | item id exists; count, distance (float) and direction all required; direction by atoi must be 0 to 3 | "The direction entered is wrong" (0x6c6070); "enter a distance" (0x6c6134); "enter a direction" (0x6c60d4) |
| g29 | HasSoulGem, RemoveSoulGem, DropSoulGem, GetItemCount, GetDeadCount, Equip, RepairedOnMe, HitOnMe, HitAttemptOnMe, HasItemEquipped | one id, exists (any record) | the two item messages |
| g30 | AddSoulGem | two ids, both must exist | |
| g31 | AIActivate | refid ("Player" allowed) + optional reset word | any word at all means reset [settled; r108 §6] |
| g32 | AIEscort, AIFollow | refid, duration (int), x, y, z, optional reset | duration 0x6c5f98; target x/y/z 0x6c774c, 0x6c76e8, 0x6c7684 |
| g33 | AIEscortCell, AIFollowCell | refid, cell id (must exist), duration, x, y, z | "Cell %s was not found" (0x6c6730); "Need a Cell id" (0x6c5f48) |
| g34 | AITravel | x, y, z required; the 4th (reset) optional | |
| g35 | AIWander | range, duration and time required, then any number of idle chances (atoi), then reset | range 0x6c5eec, duration 0x6c5f98, time 0x6c5e90 |
| g37 | SetFactionReaction, ModFactionReaction, GetFactionReaction (0x1110 / 0x1111 / 0x1153) | faction, faction (both must exist), amount (atoi; required for all three) | "Faction ... was not found" (0x6c5db8); "Faction reaction needs to have two faction IDs" (0x6c5d38); "You need to enter an amount" (0x6c5cd8) |
| g38 | Say | sound filename (NOT looked up), quoted text; quotes must balance; text of 512 bytes or more refused | "Syntax Error Line %d. Miss matched quotes"; "Your text message on line %d is too big" (0x6c5bac) |
| g39, and 0x11AD | AddSpell, RemoveSpell, GetSpell, RemoveSpellEffects, GetSpellEffects, ExplodeSpell | spell id, exists as ANY record (kind not checked) | "Spell %s was not found" (0x6c5adc) / "Spell function needs to have a spell ID" (0x6c5b34) |
| g41 | Cast | spell id, then target id; both through the generic lookup, any record passes | "Target ID %s was not found" (0x6c5994); "Cast function needs to have a target ID after the spell ID" (0x6c59f0) |
| g40 | RemoveEffects | int | "You need to enter the effect integer" (0x6c5a74) |
| g42 | ChangeWeather | region id must exist; weather type by atoi, no range check | 0x6c58c0 / 0x6c5918; "You need to enter the weather type" (0x6c5858) |
| g43 | ModRegion | region id must exist, then 10 chances, each atoi, a missing one is 0, each clamped to 100; the sum must be exactly 100; emits the name, then 10 bytes | "The weather chances must total 100" (0x6c57f0) |
| g44 | CenterOnExterior / COE | cell x, cell y (int) | 0x6c6f40 / 0x6c6ed8 |
| g26 | CenterOnCell / COC, GetPCCell, ShowMap | cell name, NOT looked up | "You need to enter a cell id" |
| g45 | PlaySoundVP, PlaySound3DVP, PlayLoopSound3DVP | sound id must exist; volume float 0..1 required; pitch required, any value | sound 0x6c7190; volume missing 0x6c7134; "Your volume must be between 0.0 and 1.0" (0x6c706c); pitch 0x6c70d8 |
| g46, and 0x1002 | PlaySound3D, PlayLoopSound3D, StopSound, GetSoundPlaying, PlaySound | sound id must exist (lookup FUN_005001d0) | "Sound %s was not found"; "Well what sound do you want me to play" (0x6c71e8) |
| 0x1003 | StreamMusic | quoted file; quotes must balance; not looked up | |
| g47 | FadeIn, FadeOut | one float, > 0 and <= 10 | 0x6c5720; missing 0x6c5784 |
| g51 | FadeTo | alpha int 0..100, then time float > 0 and <= 10; emits int32 + float | alpha 0x6c5634 (missing 0x6c56a8) |
| g48 | Lock | lock level int, required, any value | "You need to enter a lock level integer" (0x6c556c) |
| g49 | GetEffect (statement) | an exact `sEffect...` name; no match silently emits nothing | "You need to enter a Magic Effect name" (0x6c6e6c) |
| g50 | GetRace | race id must exist | 0x6c54a0 / 0x6c54f8 |
| g52 | PlayBink | file (not looked up) + interrupt flag (int) | "Well what bink do you want me to play" (0x6c5434); "You need to enter a flag for interupt" (0x6c53c8) |
| g53 | SetLevel, GetArmorType (statement) | int | 0x6c6ce4 |
| g54 | Face | x, y floats | "You need to enter target x/y position" (0x6c7004, 0x6c6f9c) |
| g55 / g56 | PlaceItem / PlaceItemCell | item [cell] X Y Z zrot; item and cell must exist; every coordinate and the rotation is `val` (literal or local) | X/Y/Z coordinate 0x6c6994, 0x6c6930, 0x6c68cc; Z rotation 0x6c6868 |
| g57 | AddToLevCreature, RemoveFromLevCreature | first must be a LEVC; second must be CREA, NPC_ or LEVC; PC level by atof | "Object %s on line %d must be a LeveledCreature" (0x6c65e8) / "LeveledCreature %s was not found" (0x6c6650); second 0x6c6458; "You need to enter a PC level" (0x6c63f8) |
| g58 | AddToLevItem, RemoveFromLevItem | first must be a LEVI (0x6c62bc, 0x6c6320); second refused if DOOR, ENCH, CREA, LEVC, ACTI, SPEL, BODY, STAT, CONT or NPC_; everything else, a LEVI included, passes; PC level | "Object %s on line %d is invalid type" (0x6c6194) |
| g59 | SetDelete | literal 0 or 1 | "You need to enter a 1 or 0" (0x6c55d8) |
| g60 | GetSquareRoot | `val` (statement form; inside an expression the CS lets anything through, r108 §3, §7.3) | |
| g21 | Choice | the rest of the line: text and quoted buttons copied as is | |
| 0x1000 | MessageBox | see §6.4 | |

- Neither PositionCell nor CenterOnCell / COC looks its cell name up at compile time; "Cell %s was not found"
  (0x6c6730) belongs to the slots that do (AIEscortCell, AIFollowCell, PlaceItemCell). [corrected; r1_compiler §Q1
  over q4_q5_script_runtime §Q4b (which said the message applies to COC / CenterOnCell)]
- A region name given to PositionCell compiles, and the game takes it when an exterior without a name lies in
  that region (by its display name). [corrected; r92_scripts_items_keys §1 over r15]
- The `Count of 0` rule for AddItem is a load warning, not a compile check. [settled; q4_q5_script_runtime §Q4b]

### 6.4 MessageBox, Say and Choice

- MessageBox (0x1000): the remaining text must have at least 2 quotes and an even number ("Miss matched quotes",
  0x6c79a8; quote check FUN_0055faf0); the text is the FIRST quote pair only; 10 or more quote pairs after the text is
  "Max buttons of 10 exceeded" (0x6c7858; FUN_0055f7f0), i.e. the text plus at most 9 buttons. [settled; r11 row 41,
  r1_compiler §Q1, q4_q5_script_runtime §Q4a]
- MessageBox `%`: EVERY `%` anywhere in the line counts as one variable (FUN_0055f7a0), and the loop then reads that many
  words after the text as variable names; 10 or more is "Max variables of 10 exceeded" (0x6c781c). A literal `%`
  (`"50%"`), or fewer variables than `%`, makes the CS take the next word (often the first quoted button) as a variable
  and fail. Each %-variable is resolved by 0x560650 with errors on, so it must exist. [corrected; r11 row 40 over
  q4_q5_script_runtime §Q4a (which counted `%` in the text only)]
- MessageBox text length: q4_q5 read a 512-byte text refusal (511 bytes allowed); the whole-line limit of 511
  characters (§2.1) binds first. [corrected; r11 rows 3, 42 over q4_q5_script_runtime §Q4a]
- Say text of 512 bytes or more is "Your text message on line %d is too big"; quotes must balance. [settled; r1_compiler
  §Q1, r11 row 43]
- Choice copies the rest of the line as its button list (quoted labels, numbers); other words, a function included,
  are dropped. [settled; r1_compiler §Q1, §Wraithguard compared (from r10 §4)]

### 6.5 The signature table

[r1_signatures.tsv](r1_signatures.tsv) has one row per function (445 rows, opcodes 0x1000-0x11BC), decoded from the
handler groups. Columns: opcode, name, alias (CS table), statement_args, ref_prefix (always "any": no function check),
basis (handler group gN in FUN_00559f30; "if" = reached by the range tests ahead of the switch; "inferred"; "plain" =
falls to the generic emit). Tokens, statement form, in order: `-` none; `val` number literal (first character below
':') or LOCAL variable; `float`, `int` read by atof / atoi (names read as 0); `int?` `flag?` optional; `int*` any number
of; `axis` first letter only; `refid` "Player" or an object with a placed reference;
`id:item|spell|object|script|sound|topic|faction|region|race|cell|levc|levi` must exist in the loaded data (for
`object` and `item` any record kind passes unless a kind is shown); `id:faction?` optional and unchecked; `cellname`,
`filename` free text, not looked up; `qstr` quoted text; `restofline` the whole remainder; `animgroup` one of the 150
group names; `effectname` an sEffect GMST name; `dir0-3` integer 0..3; `float0-1`, `float(0,10]`, `int0-100`
range-checked; `0/1` SetDelete; `int*10(sum=100)` ModRegion chances. Every row is read in the decompile except the
four marked inferred (0x1030, 0x1031, 0x1060, 0x1061) and the AI reset word. [settled; r1_compiler §Legend, §Q1]

- App (as of r1, 2026-12-01): Wraithguard's compiler already errors on a missing id for every slot the CS looks up;
  where it differs it is stricter on the record kind (Journal wants a Journal-type DIAL; RemoveItem and the item checks
  want a carryable record; soul-gem functions want a creature; spells want SPEL; Cast's target an NPC or creature;
  AddToLevCreature's second refuses LEVC; it errors on unchecked optional faction ids, on CenterOnCell / PositionCell
  cell names and on an unquoted Say file). The one CS kind rule the compiler lacks (AddToLevItem / RemoveFromLevItem's
  refused types) is a Script Edit warning (`cs_levlist`). Full comparison: [r1_compiler §Wraithguard
  compared](archive/r1_compiler.md).

Sources: [r1_compiler](archive/r1_compiler.md), [q4_q5_script_runtime](archive/q4_q5_script_runtime.md),
[r11](archive/r11.md), [r15](archive/r15.md)

## 7. Expressions (if, elseif, while, set)

### 7.1 Set and the expression text

- `set <var> to <expr>` (0x105): the variable is resolved by 0x560650 with errors on; the next word only has to START
  with "to" (first two letters t, o): `top`, `tomorrow`, `to5` and `to-1` pass (the word reader takes `to-1` as one
  word). Whatever follows the cursor is the expression, so `set x to-1` and `set x to5` have an EMPTY expression and
  fail with "InfixToPostfix Error in line %d" (0x6c77e8). A missing `to` is "Syntax Error in line %d missing "to""
  (0x6c77b0). [settled; r108 §6, r11 row 20, r1_compiler §Q2]
- An empty condition (`if ()`, a bare `if` or `while`) fails the same way: InfixToPostfix FUN_00486b60 returns error 5 on
  empty input. [settled; r11 row 20]
- The parenthesis check FUN_0055fa80 counts `(` and `)` over the whole rest of the line for `if`, `elseif`, `while` and
  `set`, quoted text included, so an unbalanced pair inside a string is "Miss mached parenthesis". [settled; r11 row 21,
  r1_compiler §Q2]

### 7.2 Words in an expression

- The text after the first word is passed raw to InfixToPostfix (0x486b60) and then FUN_0055fb60. A word starts only at
  a letter or a quote; anything else (digits, operators, spaces) is copied raw, one byte each, so a digit-led id like
  `1gr_comp2_wb` is not read as an id. [settled; r11 row 35, r7 §1]
- A comma in an expression is NOT whitespace: it is copied into the compiled expression, with no message. After a
  function's name and before a space it is harmless (300 vanilla lines have one). Glued to the next word
  (`GetDistance,Player`) or inside a number (`1,000`) the game fails the expression and stops the script. [settled;
  r108 §4]
  - App (5.0.11): `check.rs` `breaking_comma` warns only for those two forms, in an `if`, `elseif`, `while` or a `set`'s
    value, that the game fails it (error 5 or 6) and stops the script for good; a comma before a space (`GetDistance,
    Player`, `GetItemCount gold_001, 5`) and one inside quotes get no warning. [settled; r108_compiler_leftovers §4]
    Guessed alike (silent): a comma at the end of an expression or before an operator or a parenthesis, and a spaced
    comma after a variable or a number rather than a function's name (TODO.md "A comma in an expression"). The Runner
    (`73_wg_scripts.js` `tokens`) still skips every comma as a space, so it runs such a script on.
- A hyphen glued to a name does NOT stay in the word: the infix converter runs first and its tokenizer (0x401221) ends a
  word before a `-`. So `a-1`, `a -1` and `(a)-1` compile in silence to two values with no operator between them, and
  `1-a` to `1` and a `-` glued to the variable; the game then fails the expression (error 5) and stops the script, in a
  condition and in a `set`. `a - 1` and `a- 1` are right. Seen in the compiled bytes of two mods (`saveState -30`).
  [corrected; r108 §2 over r15 §4]
  - App (5.0.11): `check.rs` `quirks` (`glued_sign`) warns that such a form compiles and the game stops the script, for
    `a-1`, `a -1`, `(a)-1` and `1-a` in an `if`, `elseif`, `while` or a `set`'s value; silent on `a - 1` and `a- 1`, and
    on a minus after a Random (the Random warnings take it). [settled; r108_compiler_leftovers §2] Guessed alike: two names
    (`a-b`, `a -b`) and `1 -a`; not warned: `1e-3`, a minus glued to `(` (TODO.md "A minus glued to a value").
  - App (5.0.11): Play's Runner stops the script at such a line as the game does, found the way Script Edit finds it
    (`73_wg_scripts.js` `gluedSign`, a port of `glued_sign`; `gluedStop` puts a stop in place of the condition or the
    `set`'s value, logged with the form and the line). [settled; r108_compiler_leftovers §2]

### 7.3 Functions with arguments inside an expression

The statement rules of §6.3 do NOT apply in expressions. FUN_0055fb60 gives extra bytes only to these [settled;
r1_compiler §Q1, r11 rows 34, 36, 37, r7 §1, q4_q5_script_runtime §Q4b]:

- 0x100A-0x100F (GetPos, GetAngle, GetStartingPos, GetStartingAngle): the next one or two characters after the name are
  skipped, then ONE letter must be X, Y or Z (any case), else "You need to enter an axis (X,Y,Z)". Only that letter is
  consumed, so `GetPos Zoo` reads axis Z. (The statement forms SetPos, Move ... take the first letter unchecked.)
- 0x1021 Random: a literal integer within two characters of the name, non-zero; `Random 0`, `Random x`, `Random(10)`
  fail with "You need to enter the max integer" (0x6c7aa8).
- 0x1198 GetArmorType: a literal integer, else "You need to enter the armor part" (0x6c7a44).
- 0x1138 GetEffect: the text after the name is matched as a PREFIX of an effect GMST name (`sEffect...`) and the short
  effect index is emitted; a number has no entry. (The statement form wants the exact name, §6.3.)
  - App (as of q4_q5): MWEdit's compiler also accepts a number 0..141; Script Edit warns (`cs_effect_number`).
- Every other function: the argument is just the next term, resolved by the order in §8.2; existence in ANY class
  suffices, with no record-kind check. [settled; r1_compiler §Q1, r11 row 39]
- Some of what compiles here the game cannot read: GetFactionReaction never works, GetPCFacRep takes the expression's
  own text as its faction (M: a crash), GetPCRank and PCExpelled fail with no faction, and GetSquareRoot takes only a
  local of 0 or more (with a parenthesis, the first value in it alone). All but the last form stop the script.
  [settled; r108 §3]
  - App (5.0.11): the compiler stores GetSquareRoot with a parenthesis as the CS does, the function then the values in
    the order the infix converter leaves them (`GetSquareRoot ( ( luck / 10 ) + 1 )` as `X ac 11`, the local luck, ` 10 / 1
    +`, the bytes of `GetSquareRoot luck / 10 + 1`), where MWEdit's grammar refused it ("Missing required argument(s)";
    compiler.rs `square_root_paren`, a rewrite of the line before it is read). `check.rs` `square_root_reads` warns on
    GetSquareRoot in an `if`, `elseif`, `while` or `set`'s value whose operand is anything but a local (a number, a global,
    `ref.var`, a function, a sign, nothing) and on every parenthesis, saying what the game does. [settled;
    r108_compiler_leftovers §3] Guessed: the CS's bytes for the operand and the rest are MWEdit's for the plain form, read
    from the stored order and not from a CS-compiled script (TODO.md "GetSquareRoot with a parenthesis").
  - App (5.0.11): `check.rs` `faction_reads` (from `game_bugs`, so dialogue results too) warns on GetFactionReaction and
    GetPCFacRep anywhere in an `if`, `elseif` or `while` condition or a `set`'s value, and on GetPCRank and PCExpelled
    there with no faction, and says the script stops; the Code Patch changes none of it. [settled; r108_compiler_leftovers §3]
    Guessed: a word or a quoted text right after GetPCRank or PCExpelled is taken as its faction, whatever the CS
    resolves it to (TODO.md "Faction reads in an expression").

Sources: [r1_compiler](archive/r1_compiler.md), [r11](archive/r11.md), [r15](archive/r15.md), [r7](archive/r7.md),
[q4_q5_script_runtime](archive/q4_q5_script_runtime.md)

## 8. Resolving a word to a variable or an id

### 8.1 Statement form

- In a statement (`PlaySound "Drink"`, `AddItem x 1`) the word goes straight to the one lookup that function wants
  (sound, item, topic ...); variables are NOT consulted. [corrected; r1_compiler §Q4 over q4_q5_script_runtime §Bare id
  (which said the local-first order applies to a quoted id such as `GetSoundPlaying "Drink"` in general; it does only in
  an expression)]

### 8.2 Expression form

Each word in an expression (quoted or not; quotes are stripped first) is tried in this order, case ignored [settled;
r1_compiler §Q4, r11 rows 30, 39]:

1. A `name.` prefix: "Player", then an object with a placed reference (0x4fda00), then a script id (0x500060); else
   "Object/Script ID (%s) not found". The word after the dot is looked up in that object's or script's locals only.
2. A variable, FUN_00560650: (a) the locals of the script being compiled, short then long then float; (b) the
   already-known locals of the current script, short, long, float; (c) a GLOBAL variable record (0x500310; type 'G');
   (d) ANY other non-deleted script that declares a local of that name (FUN_00568610 loops over every script record
   and asks FUN_00568500), returned as type 'V' and compiled as a variable reference.
3. A function name or alias (0x560b80).
4. A script id (tag 'm'), then a cell (0x5008e0, 'c'), then any object record (0x4fd7a0, 'o', or 'r' for opcodes
   0x1001, 0x10F3, 0x10FC, 0x114E, 0x1150), a faction ('t'), a race ('a'), a dialogue topic ('d'), a sound ('b').
5. Else "Syntax Error Line %d. Could not find variable or function "%s."" (0x6c79e8).

- The CS does search the locals of every script, after the globals. [corrected; r1_compiler §Q4 over
  q4_q5_script_runtime §Bare id (which read only the current script's locals)]
- Consequences: `if GetSoundPlaying "Drink"` compiles "Drink" as a variable, never as the sound, whenever the current
  script, a global, or ANY script in the plugin or its masters has a local named drink; a local also hides function
  names (a local `random`); an id shared by a script, cell or object and a sound resolves as the earlier class, and
  there is no sound check at all in expressions. [settled; r1_compiler §Q4]
  - App (as of r1): `cs_local_shadows` covered only the current script's locals and quoted words (it rightly skips
    MessageBox, Say, Choice); r1 asked for globals, other scripts' locals and unquoted words in conditions and `set`.
- What case (d) emits: `V 01 00`, always, with no script name, type or number (the lookup hands back no index). In a
  condition the game stops the script (the 0 byte ends the expression and 'V' is no operand, error 5); as the target of a
  `set` the value is stored nowhere. It is not the 'M' form and nobody's locals are written. [corrected; r108 §1 over
  r1_compiler §Q4 and r15 §1a] What a MessageBox does with it in the game: open.
  - App (5.0.11): `check.rs` `advice` warns on such a name in an `if`, `elseif`, `while` or `set` and says what the game
    does: the CS compiles it as a variable of no script, a condition stops the script, a `set` to it stores nothing.
    [settled; r108_compiler_leftovers §1] Guessed: in a `set`'s value the script stops as in a condition (TODO.md "A bare
    name that is only another script's local").
  - App (5.0.11): Play's Runner finds such a name as `advice` does (`73_wg_scripts.js` `bareNames`, `bareStop`): a condition
    that reads it stops the script, a `set`'s value is taken to stop it too (the same guess), and a `set` to it stores
    nothing (`assign`, logged as setting neither a local nor a global). It knows only the scripts it has loaded, not the
    whole load order (TODO.md, same entry). [settled; r108_compiler_leftovers §1]

### 8.3 Names that are not engine rules

- `mycompanion.`: there is no companion rule in either program; neither the CS nor the game has a string
  "mycompanion" ("Companion Share" strings are the UI feature, 0x6b4f74 CS / 0x79f528 game). It is a modder convention
  against the wrong-target write described above. [settled; r15 §1a (high for "no engine rule", medium for the reading
  of the folklore)]
- `RemoteLocalVar`: not a function or keyword in either program (no string, no entry among the 445, no "remote" row in
  the signature table). The only remote-variable forms are `ref.var` and `script.var` (CS word reader dot branch; game
  operands 'R' and 'M'). It is almost certainly morromod.htm's heading for `ref.var`. [settled; r15 §1b]

Sources: [r1_compiler](archive/r1_compiler.md), [q4_q5_script_runtime](archive/q4_q5_script_runtime.md),
[r11](archive/r11.md), [r15](archive/r15.md), [r33](archive/r33.md), [r12](archive/r12.md)

## 9. References: `ref->` and `ref.var`

- There is NO per-function "needs a reference" flag. `ref->` is cut from the line by FUN_00560fd0 before the statement
  is compiled, for ANY command; the CS checks only that the text before `->` (a quoted id or a run of letters, digits,
  `.`, `-`, `_`) is "Player" or an object with a placed reference (FUN_004fda00), else "Line %d function reference
  object "%s" not found" (0x6c7dac). The CS compiles `GetItemCount "x"` with or without a reference. [settled;
  r1_compiler §Architecture, r11 row 25]
  - App (as of r1): the "ref required" flags in Wraithguard's tables (from MWEdit) are stricter than the CS. Script
    Edit warns when the id has no placed reference (`cs_placed`, `Session::placed_in_plugins`).
- When the object is neither persistent nor an NPC or creature, a log warning "Object '%s' is not persistent. Its
  presence is not guaranteed in game." (0x6bd490) is written. [settled; r1_compiler §Architecture]
- The prefix opcode 0x10C goes before the whole statement (an `if` included), followed by a length byte (minimum 4) and
  the id. [settled; r11 row 25, q4_q5_script_runtime §Q4a]
- Only the FIRST `->` in a line is split off, and it is searched ANYWHERE in the line, quotes included: `MessageBox
  "Mark -> Recall" "OK"` or `Say "x" "a->b"` is cut at the arrow, the word before it is taken as a reference id, and
  "function reference object not found" follows. [settled; r11 row 22, r1_compiler §Q5]
- A second `->` in an if / while / set line compiles: the converter splits `b->Fn` into `b` and `->Fn`, so the id
  becomes an operand and `->` is copied before the function. In a condition whose comparator comes first, the game drops
  the `>`, skips the id and reads the `-` as a sign: `player->getShortblade > player->getBluntWeapon` compares with minus
  the second value, on the FIRST arrow's reference. In a `set` it is error 5 and the script stops. Seen in 5 lines of 3
  mods. [corrected; r108 §2 over r11 row 23]
  - App (5.0.11): `check.rs` `quirks` (`second_arrow`) warns once on a line's second `->` outside quotes, with what the
    game does: in an `if`, `elseif` or `while` whose comparator comes first, that the value reads as negative on the
    first arrow's reference; in a `set`, that the script stops. The old "fails on the second" message (r11 row 23) is
    gone. [settled; r108_compiler_leftovers §2] Not settled, so the warning says it was not checked: a second arrow
    before the comparator, and one on a statement line (TODO.md "A second arrow in a condition"). The condition
    arithmetic (`condition_arithmetic`) does not judge such a line and the glued minus (`glued_sign`) ignores an
    arrow's `-`, so the line gets no second warning. Not changed: the app's compiler (MWEdit's) refuses the line
    ("Multiple object references found on line!", an error but at the weak level), and Play's Runner runs `b->Fn` on `b` as written (positive, no stop).
- The splitter takes the character just before `->` as part of the id without testing it, then walks left over word
  characters and leaves the cursor ON the character before the id. The word reader skips only space, tab and comma; if
  that character is `(` (or any non-word character) it returns an empty word and leaves the previous word in its buffer
  (+0x26c), and the reference lookup uses that stale word. So `if (player->GetX ...` with no space is parsed wrongly;
  with a space after `(` it is read normally. The message is "function reference object not found" (0x6c7dac; M: with the stale
  word in it). [settled; r108 §6, r15 §4 over r11 row 24]
- At run time, a `ref->` Set/Mod stat function (0x1024-0x10C8, ModCurrentHealth) on a base that is not NPC_ or CREA is
  a silent no-op; the CS does not check it at compile time. [settled; r1_compiler §Wraithguard compared (from r10 §5)]
- `ref.var`: at bind time an error when the base has no script; at run time a set on a reference with no script block
  is skipped. The dotted id must be Player, a placed object or a script id at compile time (§2.2). [settled;
  r1_compiler §Wraithguard compared (from r10 §5), r15 §1b]

Sources: [r1_compiler](archive/r1_compiler.md), [r11](archive/r11.md), [r15](archive/r15.md),
[q4_q5_script_runtime](archive/q4_q5_script_runtime.md)

## 10. Compiled encoding

### 10.1 General layout

- A statement starts with its u16 opcode. `begin`, the declarations, BetaComment and CreateMaps emit nothing; `end`
  emits its 2 bytes; console words emit the 2-byte opcode alone. [settled; q4_q5_script_runtime §Q4a, r1_compiler §Q2,
  r22 §5]
- A reference prefix is 0x10C, a length byte (minimum 4) and the id. [settled; q4_q5_script_runtime §Q4a]
- A local variable reference carries its index as `(short)index+1`. [settled; r11 row 28]
- Inside an expression a function is 'X' + u16 opcode (3 bytes); only 0x1021, 0x1138, 0x1198 and the axis functions
  0x100A-0x100F get extra bytes. Following words compile as ordinary tokens: an id gets its class tag (§8.2) + u8 length
  (minimum 4) + the name bytes; other characters are copied raw, one byte each. [settled; r7 §1, r1_compiler §Q1]
- FadeTo emits int32 + float; ModRegion emits the region name then 10 bytes; GetEffect emits the short effect index.
  [settled; q4_q5_script_runtime §Q4b]
- If / else / elseif / while skip counts are one byte; the expression length is one byte (§4.2). [settled; r11 row 18]

### 10.2 GetFactionReaction 0x1153 and its pair

- Opcodes, the same in the CS table 0x6c1350 and the game table 0x7a9540: SetFactionReaction 0x1110,
  ModFactionReaction 0x1111, GetFactionReaction 0x1153. [settled; r7 intro]
- Statement form, compiled by one shared case in FUN_00559f30 with no per-opcode difference, all three:
  u16 opcode | u8 len1 | faction1 id (len1 bytes, no NUL; length floored at 4) | u8 len2 | faction2 id | i16 amount
  (atoi, little endian). The amount is REQUIRED for Get too ("You need to enter an amount", 0x6c5cd8), so the Get form
  writes it. [settled; r7 §1, r1_compiler §Q1]
- Expression form (inside if / while / set): 'X' + u16 opcode, i.e. 58 53 11, then whatever tokens follow (each faction
  word 't' 0x74 + u8 length (minimum 4) + name); no amount is parsed or written. [settled; r7 §1]
- Game side: the jump table 0x50d648 (index = opcode - 0x1000, used by FUN_00505770 at 0x505847) sends 0x1110 to
  0x50b433, 0x1111 to 0x50b469, 0x1153 to 0x50b49e. Statement operands are read by FUN_00500510 (called from
  FUN_005028a0), whose case for the three is shared: u8 length + faction1, u8 length + faction2, then the i16 amount
  (stored in DAT_007cebb4), advancing 2 more bytes; so the reader takes the amount for Get too. Set calls
  FUN_004ad720(faction1, faction2, amount), Mod FUN_004ad7c0(..., amount); Get calls FUN_004ad6c0(faction1, faction2),
  which returns an int and ignores the amount. [settled; r7 §2, r43_script opcode table]
- A statement-form GetFactionReaction compiled without the amount makes the game's reader take the first 2 bytes of the
  next statement (its opcode) as the amount, misaligning the stream from there. The CS never produces this, as it
  refuses to compile without the amount. [settled; r7 §2, §3]
  - App (as of r1, 2026-12-01): Wraithguard's statement form always writes the i16 (the given number, else 0) and warns
    when the amount is missing; the expression form writes none.
- In an `if`, the game's expression evaluator FUN_004790e0 ('X' case) has special cases for many opcodes but none for
  0x1110 / 0x1111 / 0x1153; 0x1153 falls to the default and calls FUN_00505770(0x1153, ...) with no faction operands
  parsed from the 't' tokens that follow (the infix converter FUN_00478620 treats 'X' as 3 bytes only). What
  FUN_00505770 takes as the factions is the expression's own text, and the first 't' operand is then error 5: it can
  never work and the script stops (M: a crash may come first). [settled; r108 §3, r7 §2]

Sources: [r7](archive/r7.md), [r1_compiler](archive/r1_compiler.md), [r11](archive/r11.md), [r22](archive/r22.md),
[q4_q5_script_runtime](archive/q4_q5_script_runtime.md), [r43_script](archive/r43_script.md)

## 11. Run-time points raised alongside

These came up in the compiler rounds but are about the game; the script runtime notes hold the full answers.

- GetSecondsPassed: the field world+0x2c is the per-frame delta; it is passed to the world advance (FUN_00563870 only
  when MenuMode is 0) and used for the frame-rate figure (1/dt) in FUN_0041aaf0, which never writes it. It is written
  every tick by the frame timer FUN_00453630 with no MenuMode test (dt clamped to 0.2 s), so it is the real frame time,
  never 0, while a menu is open. [corrected; r22 §1 over r15 §4 (which left "zero in menus?" open)]
- Negative AddItem counts and Enable / Disable persistence were left untraced in r15 and answered in r22 §2-§3 (AddItem
  -N adds N and marks the stack negative; Enable / Disable mark the reference modified whatever its persistent flag).
  [settled; r22 §2, §3 over r15 §4]

Sources: [r15](archive/r15.md), [r22](archive/r22.md)
