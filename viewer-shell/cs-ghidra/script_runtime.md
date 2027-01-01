# The game's script interpreter

This file covers how the game runs compiled MWScript: the statement loop, the function dispatcher and its opcode jump
table, how expressions and conditions are evaluated from the compiled bytes, control flow, what kills a script,
local, global and remote variables, `ref->` and the executing reference, the frame order and which scripts run, the
global script list, the event flags scripts read (OnActivate, OnDeath, OnMurder, GetAttacked and the rest), and the
run-time behaviour of the script functions one by one, PlaceAtMe and PlaceItem and Random included. How the
Construction Set compiles the source is in the script compiler notes; it appears here only where the game reads the
bytes back.

Each fact ends with [status; sources]. Status: settled (read in the program, high confidence), corrected (a later
round overturned an earlier claim; the fact given is the current one), open (not settled: medium or low confidence,
inferred, or unread). A source like r58_open §7 is section 7 of archive/r58_open.md. Programs: the game means
/Morrowind.Original.exe (unpatched) unless /Morrowind.exe (the Code Patch build) is named; the CS is /TES Construction
Set.exe. Open questions are gathered in OPEN.md.

`r12 row N` is row N of the table in archive/r12.md; `q4_q5_script_runtime §Q5` is section Q5 of
archive/q4_q5_script_runtime.md. Rounds up to r32 (q4_q5, r10, r12, r15, r22) read `/Morrowind.exe`, which carries
the Code Patch; where the patch changed a function, a later round's reading of the unpatched game is the one given.
All addresses are in the game unless the CS is named. "Ref" is the executing reference (the script's own object; a
start or global script has none); "actor" means a ref whose base is NPC_ or CREA and which has a live actor
attachment; "node" is the ref's 3D object.

## 1. The interpreter's parts

### 1.1 Functions and tables

- Statement loop `ExecuteScriptStatements` 0x5028a0: runs one script's compiled statements; its cases are the keyword
  opcodes (0x105 `set`, 0x106 to 0x109 the `if` block keywords, 0x10a/0x10b `while`/`endwhile`, 0x124 `Return`,
  0x10c `ref->`, 0x10d `ref.var`) and it calls the dispatcher for functions. [settled; q4_q5_script_runtime §Q5, r12
  intro, r12 rows 12, 14, 15]
- Function dispatcher `DispatchScriptFunctionOpcode` 0x505770: 32,472 bytes, 8,800 instructions, one `ret 0xc`
  function. [settled; r43_script intro, q4_q5_script_runtime §Q5]
- Operand reader 0x500510 (handles `ref->` case 0x10c and the `ref.var` operand 0x10d); expression evaluator
  `GUESS_EvaluateScriptExpression` 0x4790e0; infix-to-postfix converter 0x478620; condition evaluator 0x4ffcc0 (used by
  `if`, `elseif`, `while`). [settled; r12 intro, r22 §6]
- Operator priority table 0x789ad8 (+ and - = 1, * and / = 2); expression error-name table 0x789abc. [settled; r12
  rows 3, 4]
- The script error-name table at 0x7a9200-0x7a9210 holds `IFSTACKOVERFLOW`, `IFSTACKUNDERFLOW`, `WSTACKOVERFLOW` and
  `WSTACKUNDERFLOW` (strings 0x7ac894-0x7ac8f4); these strings are used nowhere else. q4_q5 placed them in the same
  table as the expression's `STACKOVERFLOW` / `STACKUNDERFLOW` codes. [settled; r39_backlog §S14, q4_q5_script_runtime
  §Q5]
- Function table 0x7a9540: one entry per function (name, alias), the same names and aliases as the CS table
  (`r1_signatures.tsv`). The opcode minus 0x1000 is the index into it. Jump table 0x50d648: 445 entries of 4 bytes,
  opcodes 0x1000 to 0x11BC. [settled; r43_script intro, r43_script §1, q4_q5_script_runtime §Q5]

### 1.2 How the dispatcher is called

- Three arguments: the opcode; a small second slot that carries the axis character for GetPos, SetPos, Move and
  Rotate; a third slot carrying the first record, ref or int operand. [settled; r43_script intro]
- At entry it loads the executing ref (global 0x7cebec) and its base object (0x7cebf4). Prelude 0x505770-0x50582e:
  ESI = the ref's actor attachment (`FUN_004e5750`, attachment node type 8) when the base is NPC_ (tag 0x5f43504e) or
  CREA (0x41455243), else 0; EBX = the same for NPCs only; EDI = the ref's 3D node (ref+0x10). [settled; r43_script
  intro, r43_script §2, r10 §2, r10 §5, r12 row 22]
- The result is a float left at [esp+0xc]; when the verbose byte 0x7cebdc is set a branch prints it. [settled;
  r43_script intro]
- Operands arrive in dispatcher globals: the first record or id operand at 0x7ce6f8, the first float at 0x7cebac, the
  first int at 0x7cebb4, the second int at 0x7cebb8, up to ten numeric arguments plus kind bytes for MessageBox (button
  count at 0x7cebc8); the second float (a VP form's pitch) at 0x7cea4c; the animation group operand at 0x7cebe0; the
  "M" remote-script operand slot at 0x7ce6fd / 0x7ce6ff. [settled; r43_script §2, §2.1, §2.2, §2.3]
- Other run state: the executing script instance `DAT_007cebf8` (set by `ExecuteScriptStatements` at entry); the
  DontSaveObject byte 0x7cebdd (zeroed at each entry); the dialogue-result context flag 0x7cec18 and the speaker ref
  0x7cebf0; the remote operand pointers `DAT_007cec04` ('R', a ref) and `DAT_007cec08` ('M', a script). [settled; r22
  §3, r43_script §2.3, r10 §5]

### 1.3 Opcode range errors and shared case bodies

- Index below 0: "Trying to RunFunction less than index 0" (string 0x7b03a8). Index 0x1BD (445) or more: "Script %s /
  Trying to RunFunction index greater than function count / The script will not run anymore." (0x7b0340). Both kill
  the script (section 2). [settled; q4_q5_script_runtime §Q5, r43_script §1]
- CellUpdate (0x1013) has no case: its entry points at the default path 0x50d5a8, which logs "Script %s / Need to add
  RunFunction code for "%s" / The script will not run anymore." (0x7b02ec, name from the function table) and kills the
  script. It is the last case before the default path. [settled; q4_q5_script_runtime §Q5, r43_script §1, r43_script
  §3]
- 280 distinct case addresses serve the 445 opcodes. The attribute, skill and effect-slot families share one body per
  verb (Get, Set, Mod) and pick the slot from the opcode itself as (opcode - base) / 3 (a multiply by 0x55555556):
  attributes 0x1023-0x103A (Get 0x5075a4, Set 0x507d06, Mod 0x5081c4); skills 0x103B-0x108B (Get 0x507614, Set
  0x507d85, Mod 0x508218); effect slots 0x10A2-0x10C8 (13 groups: Get 0x507c76, Set 0x508111, Mod 0x50879e); effect
  slots 0x1167-0x1187 (11 groups: Get 0x507cd3, Set 0x508149, Mod 0x5087d8). Together 177 opcodes. The three family
  totals land on 0x10C9, 0x1167 and 0x11BC exactly (cross-check of the 1,780-byte jump table read). [settled;
  r43_script §1, r43_script §5, r43_script "Notes on method and confidence"]
- The full opcode-to-case table (opcode, name, alias, case address, shared body): [r43_script §1](archive/r43_script.md).
  The only aliases in the game's function table are COC (CenterOnCell 0x10D6), GetLOS (GetLineOfSight 0x10FC) and COE
  (CenterOnExterior 0x112A). [settled; r43_script §1]

### 1.4 Console words in the statement loop

- `ExecuteScriptStatements` has a case for every console word 0x10d-0x141 (Show, ShowVars, the Toggle words, Return
  0x124 and the rest), so a compiled script that contains one runs it. ShowVars (0x10e) lists globals and script
  variables ("No variables in script %s" is its output for a script with none, not an error); 0x10f flips the stats
  flags; ToggleScripts (0x130) flips flag 0x400000, which gates all script running. Output goes to the console only
  when the verbose byte `DAT_007cebdc` is set. [settled; r22 §5, q4_q5_script_runtime §Q5]
- The Code Patch changes only the console's ToggleWater and ToggleCollisionBoxes in 0x5028a0. [settled; r37 §2]

### 1.5 The compiler inside the game

- The game carries the same compiler as the CS console, with the same "Script %s ..." strings and limits (nesting
  limit string at 0x7aebac; MessageBox buttons and variables at 0x7ae938 and 0x7ae968); console compile errors end
  with "Compiled script not saved!". It compiles dialogue results and console lines itself. The compiler refuses more
  than 9 nested levels (r5). [settled; q4_q5_script_runtime §Q5, r37 §2, r12 row 16]
- Results and the console go through the same infix converter 0x478620 as the condition reader, in its text mode;
  every change the Code Patch makes there is in the binary mode, which only the run-time condition evaluator 0x4ffcc0
  uses. So a result compiles the same in both builds, and the patch's fixes 141 and 154 change how a compiled `if`,
  `while` or `set` is read back when it runs, for CS scripts and results alike. [settled; r37 §2]
- The 34th local's index byte (0x22) is refused. [settled; r37 §2]
- In 0x500510 the patch moves the cursor past an id operand where the original does not (not tied to a listed fix).
  [settled; r37 §2]
- Fix 154 (0x4ff600, 0x4ff9d0, helper 0x4ff5f4): the loaded compiled script gets 4 zero bytes of room after it, so
  nothing reads past its end; results never load that way. The script reload path 0x4ff9d0 reads the header name with
  a fixed size of 0x34. [settled; r37 §2, q4_q5_script_runtime §Q5]
- App (as of r37): Script Edit runs its game-bug notes on dialogue results too (`result_game_bugs`).

Sources: [q4_q5_script_runtime](archive/q4_q5_script_runtime.md), [r10](archive/r10.md), [r12](archive/r12.md),
[r22](archive/r22.md), [r37](archive/r37.md), [r39_backlog](archive/r39_backlog.md), [r43_script](archive/r43_script.md)

## 2. Run-time errors and dead scripts

- A script is killed by setting its compiled-size field (+0x3C) to 0, which makes the statement loop's `pc < size`
  test false from then on. `GUESS_DisableScriptAfterError` 0x4fd9c0 does it (it also sets `DAT_007cec10` = 1); the
  message goes through the common script-error logger 0x477400 (message 0x40f970), followed by a "Current Cell Info:
  ..." line. The texts say "The script will not run anymore". [settled; r12 row 17, q4_q5_script_runtime §Q5,
  r43_script intro, r46_todo §7]
  A load in the running game reads the compiled bytes again (0x4ff9d0) but not the size. The save's own SCPT record does write it: SCHD (counts and code size) is copied over the script in memory. [corrected; r107_script_runtime_leftovers §1 over
  r75_play_plan_and_open_rows §4]
- So a global script that died is saved with size 0 and stays dead in that save for good; a save made while it lived gives the size back. A script that runs only on references is not saved: dead until a restart. [settled; r107_script_runtime_leftovers §1]
- A load clears a script's changed mark; only a script started again gets it back. So a stopped global script is in the first save and missing from the next one made after loading it, and its locals are then 0. [settled for the code, not run; r110_condition_reconversion §2]
- A global script changed in its plugin after the save runs with the save's code size and local counts (`MWsave2003.ess`: `tribunalmain` 99 bytes, Tribunal.esm now 170). [settled for the code; outcome open (M); r107_script_runtime_leftovers §1]
  - App (5.0.11): the Save Check lists a Morrowind save's scripts saved dead (size 0), changed in their plugin since (code size or
    counts), or gone from the order (`toolscore/src/save_ess.rs` `script_report`). Play's own dead map is per session.
- What kills a script: an expression error in `set` (a "Set expression returned" line); a Left eval / Right eval error
  in a condition; "Unable to find referenced object" for a `ref->` id; a RunFunction index below 0 or above 444; a
  function with no case (CellUpdate); SayDone on a ref with no animation controller (section 10.2). [settled; r12
  row 17, r12 row 21, r43_script §1, r46_todo §7]
- The compiled script lives in the script record, which every ref using that script shares, so all refs running it
  stop, not one. Nothing restores the field during the session. [settled; r12 row 17, r46_todo §7]
- Errors that do not stop the script: an out-of-range local index logs "Trying to access / set short|long|float %d in
  script %s when there are only %d local ..." (strings 0x7af718, 0x7af7b4, 0x7af84c; checks `FUN_004ffb90`,
  `004ffc00`, `004ffc70`) and then reads or writes anyway, touching memory past the locals. A typical cause is a script
  edited to have more locals than an old save holds (the counts are the save's). [settled; r107_script_runtime_leftovers §1, r12 row 18]
- App (as of r12, Runner 2026-12-07): the Preview keeps a dead-script map (script id to message), checked for every
  ref and global; any thrown error kills, logged once; Reset clears it.

Sources: [r75_play_plan_and_open_rows](archive/r75_play_plan_and_open_rows.md), [q4_q5_script_runtime](archive/q4_q5_script_runtime.md), [r10](archive/r10.md), [r12](archive/r12.md),
[r43_script](archive/r43_script.md), [r46_todo](archive/r46_todo.md)

## 3. Expressions and conditions

### 3.1 Values and arithmetic

- Values on the evaluator's stack are tagged int or float. int op int stays int (32-bit, wraps, no overflow check);
  anything with a float becomes a double. int / int truncates toward zero (7 / 2 = 3). Literals without a dot are
  ints (literal tests `FUN_0047b2d0` / `0047b330`), locals take their declared type, shorts are sign-extended. [settled;
  r12 row 1]
- A function inside an expression always pushes a float (the tag is set to float after the dispatcher call), even
  GetItemCount, GetHealth or Random, so `GetItemCount x / 2` is float division. [settled; r12 row 2]
- Precedence, in a `set`, a result and the console: * and / bind tighter than + and -, left to right; parentheses work;
  unary minus is rewritten to `-1 *`.
  The operator stack holds 63 entries; more is STACKOVERFLOW (error 2) and the infix-to-postfix step fails the script.
  The value stack's size was not read. The evaluator's scratch buffer is 0x200 bytes. [settled; r12 row 3,
  q4_q5_script_runtime §Q5]
- **In an `if`, `elseif` or `while` most arithmetic goes wrong**, with the Code Patch too. The compiled side is already in
  operands-first order and the condition reader converts it once more: the operators are ordered again without the
  parentheses, a minus after a variable or a function is taken for a sign, and a local that follows another value is lost.
  Right: one operator with a literal on the right (`a - 1`), `a + f`, `f + g`, `f * g`, `1 + f`. Silently wrong: `a - b`
  (gives -a), `f - a`, `a * 2 + 1`, `( a + 1 ) * 2`, `a - 1 - 1`. Script stopped: `a + b`, `a * b`, `f + a`, `1 + a`, `-a`,
  `a - f`, `f - g` (a, b locals; f, g functions or globals). Read and modelled, not run. [corrected; r110 §1 over r12 row 3]
  - Of 176 condition sides with arithmetic in 571 plugins, 4 are of a silently wrong shape (Bethesda's TestMoveRock among
    them) and none of a shape that stops the script. The Code Patch does not change it. [settled; r110_condition_reconversion §1]
  - App (5.0.11): Script Edit warns of each `if`, `elseif` or `while` side (in a script or a dialogue result) that this second
    conversion gets wrong, saying whether the answer is silently wrong (and what is worked out) or the script stops, and to
    work it out with a `set` on the line before (`check.rs` `condition_arithmetic`, from `game_bugs`). [settled; r110_condition_reconversion §1]
  - App (5.0.11): the Runner evaluates each side of an `if`, `elseif` or `while` (a dialogue result's with the speaker's
    locals) as this second conversion leaves it, by the same model (`73_wg_scripts.js` `condRead`, `reconvert`): the game's
    value, said once a line in the Log where it differs from what is written, and an expression error that stops the
    script where the values and operators no longer fit. No switch: the Code Patch does not change it. Random's own reading
    (`gameRead`, fix 141) is taken to come first, as the stored side is copied into the converter, and what it leaves is
    converted (a guess: TODO.md "Condition arithmetic in the Runner"). [settled; r110_condition_reconversion §1]
- Two forms the CS compiles in silence stop the script for good (error 5) when the game reaches them: a minus glued to the
  value after it with a value before it (`a-1`, `a -1`, `(a)-1`, `1-a`: two values, no operator), in a condition or a `set`'s
  value; and a bare name that only another script declares (`V 01 00`, no operand) in a condition, while a `set` to it
  stores nothing (script_compiler.md §7.2, §8.2). [settled; r108_compiler_leftovers §1, §2]
  - App (5.0.11): the Runner stops the script at such a line (a dialogue result's goes to the Log), finding the forms as
    Script Edit does (`73_wg_scripts.js` `gluedStop`, `bareStop`; check.rs `glued_sign`, `advice`); a glued line is not
    converted again (`rcJudged`). Guessed: a bare other-script local in a `set`'s value stops too; the Runner knows only
    the scripts it has loaded (TODO.md "A bare name that is only another script's local"). [settled; r108_compiler_leftovers §1, §2]
- Division by zero (int / int, or a zero float divisor) is expression error 4 DIVIDEBYZERO. In `set` it logs the "Set
  expression returned" line and kills the script; in `if` / `while` it logs "Script Error: EXPRESSION" plus "Left eval"
  or "Right eval" (strings 0x7af8f4 / 0x7af8e8), the condition is false and the script is killed. [settled; r12 row 4]
- `Journal` inside an expression prints "Don't use Journal in an if statement." (0x789bd8) and fails the expression
  (error 5). [settled; r12 row 9]
- GetSquareRoot inside an expression (evaluator case 0x11ac) accepts only a LOCAL short, long or float (the type byte
  is tested; a literal, a global or `ref.var` fails) whose value is >= 0; anything else is expression error 5 and kills
  the script. [corrected; r22 §6 over r12 row 10 (r12 read it from the decompile only, medium-low)] The CS lets anything
  through. With a parenthesis it takes the root of the first value in it alone. [settled; r108 §3]
  - App (5.0.11): Play's Runner reads `GetSquareRoot ( ... )` as the CS stores it: the root of the first value in the
    parenthesis, that value judged as any operand (a local of 0 or more, else the script stops), and the rest of the
    parenthesis worked out on the root (`GetSquareRoot ( ( luck / 10 ) + 1 )` is sqrt(luck) / 10 + 1), the grouping kept
    with what is outside it (`73_wg_scripts.js` `unary`). Script Edit warns on any operand but a local and on every
    parenthesis (check.rs `square_root_reads`, in `game_bugs`, so dialogue results too), and the compiler stores the form
    as the CS does (compiler.rs `square_root_paren`). Guessed: the rest is worked out on the root, read from the stored
    order (TODO.md "GetSquareRoot with a parenthesis"). [settled; r108_compiler_leftovers §3]

### 3.2 Storing into variables

- `set` to a local (case 0x105, kinds 's', 'l', 'f'): the value goes through ftol (truncate toward zero). A short
  stores only the low 16 bits (40000 becomes -25536); a long that overflows wraps (the low 32 of 64 bits); a float local is rounded
  to a 32-bit float. [corrected; r107_script_runtime_leftovers §2 over r12 row 5 (0x80000000)]
- A literal like 0.1 is parsed as a double (atof) while a float local or global is stored as a 32-bit float, and the
  comparison is done in extended precision on the loaded values; so `if ( f == 0.1 )` after `set f to 0.1` is false.
  [settled; r107_script_runtime_leftovers §2, r12 row 6] The two sides are compared as doubles.
- Global variables are stored as a float in the global record (+0x34); a short or long global is truncated on READ
  (ftol, evaluator kinds 'F', 'L', 'S'), not on write: `set g to 2.7` on a short global keeps 2.7 and reads back 2;
  a long global over 16777216 loses its last digits, and a short one is not cut to 16 bits. [settled; r107_script_runtime_leftovers §2, r12 row 7]
- App (5.0.11): `73_wg_scripts.js` `assign` stores every global as `Math.fround`, and `read` cuts a short or long one toward zero; the
  dialogue's filters and a text's %global get the cut value too (`95_wg_play_talk.js`; a guess for the filters, TODO.md "r107's changes").

### 3.3 Conditions

- `if`, `elseif` and `while` take exactly ONE comparator (< <= > >= == != and a single `=` as equals); a second
  comparator character is dropped, so `a < b < c` is not chained. With no comparator the test is "value != 0.0". Both
  sides are always evaluated (MWScript has no and/or). Evaluator 0x4ffcc0 (switch on '<' '>' '=' '!' with a 'seen'
  bit 2; final switch 0..5). [settled; r12 row 8]

### 3.4 How compiled expressions are read back (the reader's quirks)

- The unpatched condition reader gives every function token the same width and Random a one-byte argument; the Code
  Patch (fix 141) sizes the position and angle functions and gives Random two bytes. [settled; r37 §2]
- Random under 256: the CS writes Random's maximum in two bytes (CS 0x55ff50). The condition reader 0x4ffcc0 (tables
  0x500298, 0x5002f4, 0x50034c) copies one byte as the number and reads the other as text; under 256 that byte is 0
  and ends the expression. So in `if` and `while`, whatever follows `Random N` is lost, the comparison included, and
  the test is true when the roll is not 0. [corrected; r58_open §30 (H) over r37 §2 (medium-low, untested)]
- With Random last (`if ( 50 > Random 100 )`) the comparison is kept: 0x4ffcc0 evaluates each side apart. [settled;
  r69_open_rows §1]
- `set` reads the number whole (0x479903) but also stops at the first zero byte (0x47912b-0x479164), so an operator
  after a Random under 256 is lost; one that needed the Random as its second value (`5 + Random 100`) fails the script.
  [settled; r69_open_rows §1]
- A maximum of 65, 66, 68, 70, 71, 76, 77, 79, 82, 83 or 84 (the letters A B D F G L M O R S T) gets its high byte replaced by 4 as the
  operand is copied (0x478f6a-0x478f99), so `set x to Random 70` rolls 0..1093. 67 (C) is safe in `set`; in a condition 0x478620 changes it
  too. [settled; r69_open_rows §1] The same goes for a larger maximum with such a low byte and a high byte under 0x20 (up to 8191): `Random 321`
  rolls 0..1088. Fix 141 copies Random's maximum whole. [settled; r74_todo_guesses §2] What a condition reads past such a maximum is not predictable, and these are likely the patch
  notes' "65 to 84". [open (M); r69_open_rows §1]
- A maximum that is a multiple of 256: its low byte is 0 and its high byte is left from the buffer, usually 0 (a division
  by zero). [open (M); r69_open_rows §1]
- Tag letters: the letters that start a tag, with a short length byte after them, are A B C D F G L M O R S T; X
  starts a function; s, l, f start a local. [corrected; r58_open §30 over r37 §2 (the range 0x41-0x54, "65 to 84" in
  the patch notes, medium)]
- App (as of r74): `check.rs` `game_bugs` warns on a multiple of 256, on the letters' maxima (up to 8191, with the roll 0 to 1023 + the
  low byte and fix 141 named), and on a Random under 256 with something after it, in a condition or a `set`.
- App (5.0.11): Play reads a literal Random back as above by default (`73_wg_scripts.js` `gameRead`, for scripts and dialogue results); the
  Code Patch switch for fix 141 reads it as written. Guessed there (TODO.md): a letter maximum in a condition rolls wide with the rest read
  as written, a condition side whose Random is not its first value stops the script as `set` does, a multiple of 256 is a divide fault.
  Script Edit also warns on a Random under 256 that is not a `set`'s first value, and not on a letter maximum dropping the rest of a `set`.
  [settled; r69_open_rows §1, r74_todo_guesses §2]

Sources: [r74_todo_guesses](archive/r74_todo_guesses.md), [q4_q5_script_runtime](archive/q4_q5_script_runtime.md), [r12](archive/r12.md), [r22](archive/r22.md),
[r37](archive/r37.md), [r58_open](archive/r58_open.md),
[r69_open_rows](archive/r69_open_rows.md)

## 4. Control flow

- `if` / `elseif` / `else` (cases 0x106, 0x108, 0x107, 0x109): a per-level flag (bit 2 in `DAT_007cead0`) records that
  a branch was taken. An `elseif` condition is evaluated only when no earlier branch ran, `else` runs only if none did;
  the conditions of skipped branches are never evaluated, so their functions do not run. [settled; r12 row 12]
- No limit on the length of an elseif chain was found: Left eval / Right eval are the condition evaluator's error
  messages and an elseif takes no extra stack level. [open (M-L); r12 row 13 (not tested in game)]
- `while` runs completely inside one frame: `endwhile` (cases 0x10a / 0x10b) jumps back to the saved loop start with
  no iteration cap and no frame budget, so an endless loop freezes the game. [settled; r12 row 14]
- `Return` (case 0x124) leaves the whole run at once, even from inside `if` or `while`. `end` (0x101) is just the last
  compiled opcode and falls to the default (no-op); the loop ends at the code size (+0x3c). Text after `end` is
  dropped by the compiler. [settled; r12 row 15]
- Run-time block stacks: the if-flag array at 0x7cead0 (index 0x7cebd0); the while arrays at 0x7ce91c (start pcs) and
  0x7ce944 (flags) (index 0x7cebd4), 10 entries each (0x28 bytes apart). The only increments (in 0x500510 at 0x50073a
  and 0x5007dc) carry no bound check, and the OVERFLOW / UNDERFLOW strings are only table entries. Since the compiler
  refuses more than 9 nested levels, a run-time overflow cannot be reached by compiled scripts. [settled; r39_backlog
  §S14 over r12 row 16 ("sizes not read")]

Sources: [r12](archive/r12.md), [r39_backlog](archive/r39_backlog.md)

## 5. Variables

### 5.1 Locals

- A global (start) script's locals live in the script record (the statement loop takes the locals pointer from
  this+0x5c when there is no ref), so StopScript followed by StartScript continues with the OLD values. [settled; r12
  row 20, r43_script §2.1]
- An object script's variables live in a script instance on the reference: attachment node type 6
  (`FUN_004e7020`), block at +0x18 with shorts at +0, longs at +4, floats at +8. `FUN_004e7050` creates the instance
  (lazily during bind, and for placed refs at placement). [settled; r10 §5, r46_todo §2]
- Out-of-range local indices: section 2.

### 5.2 Another reference's variables: `ref.var`

- Operand 0x10d: kind byte 'R' = a remote ref (pointer in the bytecode, `DAT_007cec04`); 'M' = a member by script
  pointer (`DAT_007cec08`); lowercase s/l/f = local short/long/float with a 0-based index; uppercase F/L/S = a literal
  number. [settled; r10 §5]
- Write (`set ref.var to ...`): uses the target ref's script block (`FUN_004e7020`); if the ref has NO script block the
  set is silently skipped; if it has one, the value is written with NO bounds check and the ref is marked modified.
  The remote path has none of the local "Trying to set" checks. [settled; r10 §5, r12 row 24]
- Read: 0 when the ref has no script instance (evaluator case 'R'). [settled; r92_scripts_items_keys §2]
- At bind time (`FUN_004fc900`) the ref's base object must have a script, else "Script %s Could not find a script for
  ..." / "Could not find variable "%s.%s"". [settled; r10 §5]
- Nothing tests the ref's cell: `ref.var` works in an unloaded cell as long as the ref keeps its script block (M: it
  does, r67 §4). [settled; r110 §3]

### 5.3 Another script's variables: `script.var` (operand 'M')

- In the unpatched game the 'M' read (calls at 0x4797b1, 0x4797cf, 0x4797ea with "running block" on, push 1) reads
  the READING script's own local of that type and index, not the target script's. Reading the target global script's
  locals is the Code Patch's fix 164. [corrected; r33 (table row `script.var`), r58_open §30 over r12 row 24 (which
  read the patched build: "reads another script's locals")]
- App (as of r33): the Preview reads the reader's own local in that place (0 if none); Script Edit's info says so.

Sources: [r10](archive/r10.md), [r12](archive/r12.md), [r33](archive/r33.md), [r43_script](archive/r43_script.md),
[r46_todo](archive/r46_todo.md), [r58_open](archive/r58_open.md)

## 6. The executing reference and `ref->`

- `ref->Func` (operand reader 0x500510, case 0x10c): the id is resolved to "Player" / "PlayerSaveGame" (the player
  ref) or, through `FUN_004b8f50`, to the base object by id and then the FIRST non-deleted placed reference of it
  across the data handler's cell list (+0xb264, `dh_cell_List`); for NPC_, CREA and CONT a fallback tries the cloned
  form "<id>00000000". The pointer is written into the compiled code. No ref found: "Unable to find referenced object"
  and the script is killed. [settled; r10 §5, r12 row 21]
- The resolution happens at BIND time (0x500510 with its second argument non-zero, called from `ScriptRecord::resolveParams`
  0x4fdb00) and the pointer is kept. `resolveScriptInternalIDs` 0x40fc40 does it for every script at once, at a new game
  and at a load. The cells are walked in the order of the cell list, loaded or not; in each, an actor's id in the actor
  list, any other in the persistent list and then the temporary one; the first reference not deleted wins
  (`findFirstInstanceOfObjectId` 0x4b8f50). So `ref->Enable` / `Disable` acts at once on that one reference, its cell
  loaded or not. [settled; Play 2026-12-28] A temporary reference is there only once its cell is loaded, so one found this
  way is a persistent one. [open (M); Play 2026-12-28]
- The prefix applies to the next statement only: the statement loop restores the executing ref after it. `ref->`
  rebinds the executing ref before the function call. [settled; r10 §5, r12 row 21, r43_script §2]
- No executing ref (a start or global script) and no `ref->`: functions that need a ref return 0 and do nothing (the
  prelude exits when the ref is null). [settled; r12 row 22]
- A ref whose base is not NPC_ or CREA, or an actor ref with no actor attachment (not loaded), gets ESI = 0: the
  actor-only functions (stats, health, GetEffect, Cast as caster, the Set/Mod stat codes 0x1024-0x10C8, SetHealth
  0x108D, ModHealth 0x108E) do nothing and return 0, with no error. Containers, statics and doors are silent no-ops.
  [settled; r10 §2, r10 §5, r12 row 22]
- Persistence does not matter to a function's effect; it matters only for whether an unloaded non-persistent ref can
  be reached by `ref->` at all. [settled; r22 §3, r12 row 35]

Sources: [r10](archive/r10.md), [r12](archive/r12.md), [r22](archive/r22.md), [r43_script](archive/r43_script.md)

## 7. The frame, and which scripts run

### 7.1 Frame order

- One frame (`RunMainFrame` 0x41aaf0): (1) `RunGlobalScriptsAndAdvanceWorld` 0x40f610 runs the global/start script
  list in order (loop 0x40fbe0), then, only if MenuMode is 0, advances world time, animation and AI (0x563870); (2)
  later in the same frame `RunObjectScripts` 0x48ac30 runs object scripts: the PLAYER ref's script first, then every
  ref of every loaded cell (three lists each) that has a script. A cell-update re-entrancy guard (`DAT_007c9c9b`)
  skips a nested call. [settled; r12 row 25, r15 §4]
- The frame function returns early when the game window is not active (GetActiveWindow differs and the 0xb4dd flag is
  clear): no scripts run while the game is in the background. [settled; r92_scripts_items_keys §2]

### 7.2 Which object scripts run

- `RunObjectScripts` calls its per-ref update only for refs whose 3D node exists (ref+0x10 != 0) or that carry the
  disabled flag 0x800, so a disabled ref's script keeps running. `GUESS_RunReferenceScript` 0x4e7170 returns at once
  when the ref's deleted flag 0x20 is set, before the script and before owned-item scripts; deleted refs that nothing
  references are freed during the pass. [settled; r22 §6 over r12 row 26 (medium-high)]
- A script on an item inside a container or NPC runs only while that owner ref runs (0x49a4c0), and on an unloaded
  ref never. [settled; r92_scripts_items_keys §2]

### 7.3 Menus

- Scripts do NOT pause in menus. MenuMode is a byte at world+0xd6 (getter 0x50f900). Object scripts and global scripts
  run every frame while any menu is open (0x48ac30 is called unconditionally), and the global list also runs from the
  menu loops (5 callers of 0x40fbe0). What pauses is the world advance (time, animation, AI). [settled; r12 row 27]
- Set (0x595230) by the inventory windows, dialogue, Contents, barter, book, scroll, journal, quick keys, alchemy, repair, rest and wait, level up, the console,
  the main menu, a message box with buttons, the character creation windows, and the prison, death and error boxes. Not by a notice, a tooltip or the
  loading bar. [settled; r75_play_plan_and_open_rows §4]

### 7.4 Frame time: GetSecondsPassed

- world+0x2c is written once per tick by the frame timer `FUN_00453630` (43 callers, including load screens and
  warning paths; called with the world object at the top of 0x40f610): it stores timeGetTime, computes dt = (now -
  previous tick) x 0.001, stores 0.2 when dt > 0.2, and sleeps to hold the frame-rate cap. Nothing there tests
  MenuMode, so dt is the real frame time (never 0) while a menu is open; a script running in a menu keeps moving things
  by dt, and a long stall (load, alt-tab) is clamped to 0.2 s. The same dt feeds the world advance and the FPS figure
  in 0x41aaf0. [settled; r22 §1 over r12 row 28 and r15 §4 (writer not found)]
- **GetSecondsPassed** (op 0x1012, case 0x507103; `GUESS_GetSecondsPassedValue` 0x50f590) returns world+0x2c; no ref needed. [settled; r22 §1,
  r43_script §2.1]

### 7.5 CellChanged

- **CellChanged** (op 0x101F, case 0x50748c) returns the data handler's cell-changed byte (+0xa8; getter 0x50e4d0) as 0/1. In the unpatched game the
  byte is set at the teleport and cleared at the end of the script loop, so a script in the destination cell can miss
  it when a script of the same kind (global or local) moved the player. The copy at frame start (0x41c774) that made
  it "1 for every script for one frame" is the Code Patch's fix 138. [corrected; r35 (table row CellChanged) over r12
  row 30]

Sources: [r75_play_plan_and_open_rows](archive/r75_play_plan_and_open_rows.md), [r12](archive/r12.md), [r15](archive/r15.md), [r22](archive/r22.md), [r35](archive/r35.md),
[r43_script](archive/r43_script.md)

## 8. The global script list

- **StartScript** (op 0x101B, case 0x5073e9): appends the script record to the world's global list (0x40fa80) at the END unless the same record
  is already in it (compared by pointer); marks the entry through vfunc +0x14(1). No type check, no restart, no
  message, locals untouched. The new entry is reached in the same pass, so it runs this frame. [settled; r12 row 19,
  r43_script §2.1]
- **StopScript** (op 0x101C, case 0x507401): unlinks the entry (0x40fb00; the list cursor is repaired if it was the current one); a script not in
  the list: nothing. The run in progress finishes (it only stops the next frames). Locals persist in the record, so a
  later StartScript continues with the old values. [settled; r12 row 20, r43_script §2.1]
- **ScriptRunning** (op 0x101D, case 0x507418): 1.0 if the script record is in the global list, else 0. A missing operand falls back to the "M"
  remote-script operand slot; empty: 0. [settled; r43_script §2.1]

Sources: [r12](archive/r12.md), [r43_script](archive/r43_script.md)

## 9. Events and the flags scripts read

### 9.1 The reference's event bits

- Script event bits live in a small data node of kind 9 on the REFERENCE: 0x4e55a0 sets, 0x4e55e0 clears, 0x4e5520
  tests. Bits: 1 and 2 (activation), 0x10 OnDeath, 0x20 OnKnockout, 0x40 OnMurder.
  The readers test the bit, return it, then clear it unconditionally: one shot per event, and a second read in the
  same frame (or a `ref->` read from another script) sees 0. [settled; r39_settle §7, r12 row 29, r43_script §2.1,
  §2.4] Bit 1: the default action is allowed; bit 2: activated, waiting for the script.
  Activating while bit 1 is clear only sets bit 2 (0x4e9610). [corrected; r70_open_rows §4 over r39_settle §7 (the labels)]
- **OnActivate** (op 0x1018, case 0x5072af): needs a ref (else 0). Returns event bit 2 of the ref's kind-9 node, then clears bits 1 and 2. It is
  not "once per frame": the bit stays set until some script reads it, so a script that returns before reaching
  OnActivate (for example `if ( MenuMode ) return`) gets the activation later. [settled; r12 row 29, r43_script
  §2.1] The activation routine 0x4e9610 sets it, for any activator,
  when bit 1 is off (as OnActivate leaves it); a dead, dying or paralyzed activator does nothing. [settled; r124 §4]
- **Activate** (op 0x1017, case 0x507268): needs a ref. Sets event bits 1 and 2 on it, runs the object's real activation routine (0x4e9610, 6.8
  KB) with the activator taken from the same node (0x4e5650; the player unless something else was recorded), then
  clears bit 2. So `Activate` opens the door, takes the item, opens the container or starts the dialogue, and the same
  script's `OnActivate` reads 0 afterwards (bit 1 may linger). [settled; r43_script §2.1]
- App (as of r43): the Preview's Activate only set `_activate`, so an Activate / OnActivate pair looped and nothing
  real happened (r43_script §5 item 1).
- **OnDeath** (op 0x10F0, case 0x50a2ec; calls 0x10): set once, by the death routine `FinishActorDeath` 0x523aa0 (at 0x523d41), which runs when the
  death animation ends. [settled; r39_settle §7, r42_fight §3, r43_script §2.4]
- **OnKnockout** (op 0x10F1, case 0x50a316; calls 0x20): set when fatigue < 0 puts the actor in state 0xf (0x524070 at 0x524172 for NPCs and creatures,
  0x567cb0 at 0x567eaf for the player, the fatigue clamp 0x527680 at 0x527740) and by a script path at 0x508521. [settled; r39_settle §7, r43_script §3]
- **OnMurder** (op 0x10F2, case 0x50a340; calls 0x40): set by the death routine only when the dying actor's group "alert" byte (+0x224) is 3
  (0x523af8), which then resets it to 0xff. The byte becomes 3 only in 0x557840's kill branch (at 0x557b61): the victim
  is an NPC or the player (+0x228 != 0), not a werewolf (flag +0x10 bit 10 clear), its enemy list contains the player or
  is empty, and its group's alert state is none, 0 or 2 (not 1, not 3). The killer is never tested: a peaceful NPC
  killed by anything (an NPC, a spell, a trap, a fall) while its list holds nobody or only the player is a murder; an
  NPC attacked by an NPC has that NPC in its list (0x556320 adds it first) and is not. [corrected; r39_settle §7 over
  r38 §1 ("set when the killer is the player or the witnessed-murder path"); r42_fight §3 re-checked; r43_script
  §2.4 calls +0x224 a "killer kind" byte and did not decode the case]
- The alert byte +0x224 of the actor's group: 0xff none; 0 the assaulted side; 1 the aggressor side (set in the
  weapon-hit and spell-hit blocks, by the scan and by StartCombat); 2 crime / guard state (0x531125); 3 marked victim.
  0x556e50(state) writes it for every active member of the owner's group not already at 3; 0x556de0 reads the first
  active member's value. [settled; r39_settle §7]
- App (as of r43): the Preview fires OnMurder on any death (r43_script §5 item 4).

### 9.2 GetAttacked

- **GetAttacked** (op 0x1148, case 0x50c82a) returns bit 17 (0x20000) of the ACTOR's own flags (+0x10, reader 0x50f660). It is set by:
  StartCombat on the TARGET (0x5073b4 via 0x50f670) when the target's group has no alert state yet (-1 or 0), which
  also sets the target's group state to 0 and the starter's to 1; a weapon hit (0x556f40 at 0x557178) and a harmful
  spell hit (0x516d90 at 0x5173df) on a non-creature victim whose group has no alert state and whose bit 10 is clear,
  when the attacker's group contains the player (the player or his followers and escorts); the scan (0x558bc0 at
  0x558fde, marking the target of a "fight" result). [corrected; r39_settle §7 over r38 §1 ("Nothing is set on
  the foe"); r42_fight §3, r43_script §2.5]
- Nothing clears it: the clear form 0x50f670(0) has no caller and a search for the mask finds only that function, so it
  stays true until the actor object is rebuilt (cell unload and reload: M). A save keeps it: ACDT flag 0x100, put back by OR (0x51ffc0, 0x52143c), so
  the loader never takes it away. [settled; r39_settle §7, r75_play_plan_and_open_rows §3]
- The "unaware" bit (+0x10 bit 27, for critical hits) is set in 0x556f40 and cleared at its end; the detection roll
  0x570600 returns "detected" at once for any observed actor that is not the player, so only the player's blows can be
  critical. [settled; r39_settle §7]

### 9.3 Script-local event variables

- **OnPCHitMe** is not an engine flag: it is a local short of the member's own script. `AddHostilityBetweenGroups`
  0x556320 sets it to 1 for each ACTIVE ally-group member on the victim side when the other party is the player
  (+0x228 == 2) and that member's script declares the local; those members do NOT get the enemy list or AddEnemy (the
  script decides). It is called from the weapon hit 0x556f40, the harmful spell hit 0x516d90 and the scan. A
  non-player attacker never sets it. [settled; r42_fight §3]
- The engine never clears OnPCHitMe in any function read; the script must. [settled; r92_scripts_items_keys §2 (both
  uses of the string are in 0x556320)]
- **OnPCAttack** does not exist: the exe's strings hold OnPCEquip, OnPCAdd, OnPCDrop, OnPCRepair, OnPCSoulGemUse,
  OnPCHitMe, OnDeath, OnKnockout and OnMurder only. [settled; r42_fight §3]
- OnPCAdd, OnPCDrop, OnPCHitMe, OnPCSoulGemUse, OnRepair and OnPCEquip are not opcodes 0x1000-0x11BC; they are
  script-event variables outside the function table. [settled; r43_script §2.6]

### 9.4 Other event readers

- **HitOnMe** (op 0x1115, case 0x50b7c9): 1 once when the named actor hit the ref since the last read; the hit record is cleared (0x4fd7f0).
  **HitAttemptOnMe** (op 0x1116, case 0x50b82d): the same for an attempted hit too (0x4fd6f0). **RepairedOnMe** (op 0x110F, case 0x50b3b0): 1 once when a repair tool was
  used on the ref this frame, then the event record is cleared (0x4fd6f0, 0x4fd7f0). [settled; r43_script §3]
- **GetButtonPressed** (op 0x101E, case 0x505d78): returns the single global cell `DAT_007b88c0` (-1 if none); when it is not -1 the read resets it
  to -1 (0x5f2170). Whichever script reads first gets the press. [settled; r43_script §2.1]

Sources: [r75_play_plan_and_open_rows](archive/r75_play_plan_and_open_rows.md), [r12](archive/r12.md), [r38](archive/r38.md), [r39_settle](archive/r39_settle.md), [r42_fight](archive/r42_fight.md),
[r43_script](archive/r43_script.md),
[r70_open_rows](archive/r70_open_rows.md)

## 10. The functions at run time

Opcode and case address follow each name; the full table is in [r43_script §1](archive/r43_script.md). "Nothing"
means the case does nothing (no error) when its precondition fails. Lines from r43_script §3 are one-line readings of
the case; where r43 marked a callee as not decoded the fact is open (M).

### 10.1 Time, weather and screen

- **GetCurrentTime** (op 0x1011, case 0x5070cd): the float hour from the world time object (+0x34), the same field as GameHour. [settled;
  r43_script §2.1]
- **MenuMode** (op 0x1020, case 0x5074de): world+0xd6 as 0/1 (section 7.3). [settled; r43_script §2.1, r12 row 27]
- **Random** (op 0x1021, case 0x507531): `GameRand(0)` (CRT rand, 0..32767, seeded once with time(NULL) by `FUN_0047b3b0`) modulo n with a signed
  IDIV: 0..n-1; n = 0 is an integer divide fault (the CS refuses a zero or a non-literal); a negative n gives
  0..|n|-1; n above 32768 never exceeds 32767. [settled; r22 §6, r43_script §2.1 over r12 row 11] The CRT range comes
  from the runtime, not a read. [open (M); r22 §6]
- **GetSquareRoot** (op 0x11AC, case 0x506bf3): float argument; >= 0 gives sqrt (0x50dff0), negative gives -1.0 (compare constant 0.0 at
  0x746468). Inside an expression the evaluator rejects non-locals and negatives first (section 3.1), so -1 is only
  reachable outside that check. [settled; r22 §6, r43_script §2.1]
- **GetCurrentWeather** (op 0x10A1, case 0x50c408): the weather controller's current weather index (0x4424e0). [settled; r43_script §2.2]
- **ChangeWeather** (op 0x1124, case 0x50c354): operands a region record and an int; an int outside 0..9 does nothing; otherwise sets that
  REGION's weather (0x4812f0) and marks the region modified (unless DontSaveObject). It changes the player's weather
  only when the player is in that region. ForceWeather is not in the game's function table. [settled; r43_script
  §2.2, §2.6]
- **GetWindSpeed** (op 0x10A0, case 0x50c3d5): the current wind speed from the weather controller (0x4420e0). [settled; r43_script §3]
- **GetMasserPhase** (op 0x1146, case 0x50c786) / **GetSecundaPhase** (op 0x1147, case 0x50c7d8): both read Secunda's phase, whichever moon is asked for, as 0 (new) to 4 (full) (0x442500); by picture in sky_weather_and_render.md 8.2. [corrected; r69_open_rows §3, r72_guesses_and_rows §4 over r43_script §3 (0..7)]
- **TurnMoonRed** (op 0x11B7, case 0x50d473) / **TurnMoonWhite** (op 0x11B8, case 0x50d48d): set Masser's colour to red for the cell (0x445760) / back to white (0x445770).
  [settled; r43_script §3]
- **FadeIn** (op 0x1131, case 0x50c486) / **FadeOut** (op 0x1130, case 0x50c443) / **FadeTo** (op 0x1145, case 0x50c4c8): seconds are the float operand; FadeTo takes an int percent then float seconds
  and fades to percent x 0.01 (constant 0x746608). They call the world's screen fader (0x4092b0 / 0x4092d0 / 0x409290)
  and write a debug line; the script does not wait. [settled; r43_script §2.2]
- **XBox** (op 0x113A, case 0x50c698): always 0 on the PC build (the case only prints in verbose mode). [settled; r43_script §3]
- **PlayBink** (op 0x1155, case 0x50cb2c): plays a Bink video (quoted file name) with an optional flag; takes over the screen; ends on a key or
  mouse press unless the flag blocks it. [settled; r43_script §3]

### 10.2 Messages, journal and dialogue

- **MessageBox** (op 0x1000, case 0x50584e): reads up to ten numeric arguments (each variable kind, global or local, converted to a double) and
  formats the text with the C sprintf into the shared buffer 0x7c6568, so every `%` conversion sees a double: `%g`,
  `%f`, `%.0f` work and `%d` prints garbage. Up to nine button strings follow (count at 0x7cebc8). No buttons: a plain
  message (0x5f90c0). Buttons: opens the message box with the labels (0x5f1aa0); the script does not wait; the press
  lands in the GetButtonPressed cell. The text is also recorded by a history call (0x40be50). [settled; r43_script
  §2.1]
- **Journal** (op 0x10CC, case 0x50886c): operands topic (0x7ce6f8) and index (0x7cebb4). Calls 0x4b2f80 with the executing actor (the player when
  the script has none): it adds the journal entry only when the topic has an INFO with exactly that journal index
  (otherwise no entry and no message); the topic's index is raised to the value when higher, whether or not an entry
  matched, and never lowered. When it returns true and the Dialogue window (menu id 0x7d3442) is not open, game message
  setting 0x1e0 ("journal updated") shows. [settled; r12 row 32, r43_script §2.1]
- **SetJournalIndex** (op 0x11AA, case 0x5088dc): writes the index straight into the topic (0x50f8b0), down as well as up, with no entry and no
  message. **GetJournalIndex** (op 0x10CD, case 0x5088f3): the topic record's stored index (0x50e030) as an int. [settled; r12 row 32, r43_script
  §2.1]
- **AddTopic** (op 0x1022, case 0x507550): adds the topic (operand 0x7ce6f8) to the player's known-topic list (0x56a470): duplicates are ignored;
  a new topic is inserted before the first known topic that contains it, else appended. No message. [settled;
  r43_script §2.1]
- **Choice** (op 0x10C9, case 0x508814): passes the rest of the line to the choice-label parser (0x5bfee0) with no check that the script is a
  dialogue result, and sets the dialogue's choice list; another function on that line is not run. [settled; r43_script
  §2.1, r12 row 36, r10 §Ranked]
- **Goodbye** (op 0x10CA, case 0x508826): parses an empty choice list (0x5bfee0) and sets the dialogue to end; in practice for dialogue results.
  [settled; r43_script §3]
- **ClearInfoActor** (op 0x10CB, case 0x508852): clears the actor stored on the current info line so it cannot be used again (0x4b2170: its first
  speaker is emptied); dialogue results. [settled; r92_scripts_items_keys §2]
- **ForceGreeting** (op 0x10E8, case 0x509f09): actor only. If 0x50f6a0(player) is true the greeting is picked only when 0x50e7b0(...) succeeds,
  else directly; `PickGreetingResponse(actor)` runs with the dialogue context saved and restored around it (0x7cebb0,
  ref field +0x3c). The actor starts the greeting dialogue with the player. [settled; r43_script §2.5] The pick
  (`MACT::greeting` 0x529260): Greeting 0 to 9 in turn, the first topic with an entry whose filters pass; none: no
  window; not for a dead, unconscious or knocked-down speaker, nor a werewolf (flag bit 10). [settled; r58_open §18]
- **Say** (op 0x111B, case 0x50b94a): operand 0x7ce6f8 is the voice file (a string), operand 2 the subtitle text. The subtitle shows only when the
  settings flag world+0x344 (a game option) is on (0x5f90c0). The voice is queued as a temporary sound on the
  executing ref (`AddTmpSound` 0x48c2b0, volume 1.0). [settled; r43_script §2.3]
- **SayDone** (op 0x111C, case 0x50b9a1): needs the executing ref (`[0x7cebec]`; else nothing, result 0). It asks the ref for its animation /
  sound controller (0x4e4ce0 walks the ref's attachment list +0x44 for the node of kind 0). With a controller: 1.0
  exactly when that object's voice-position float at +0x2ec is -1.0 (0x50f560 reads it), else 0. Only a voice sets the
  field, but any sound on the actor ending or being removed resets it to -1 (a footstep, a StopSound). Without a
  controller (statics, lights, containers or activators with no animation attachment, any ref whose attachment is not
  loaded) the script is KILLED: 0x4fd9c0 logs `SayDone needs to have animation on "<id>"` (string 0x7b045c, id from
  vfunc +0x20) and the Current Cell Info line; the result is 0. [settled; r46_todo §7, r43_script §2.3, r37 §1]

### 10.3 Object state: enable, delete, save marks, locks, scale

- **Enable** (op 0x10DA, case 0x508feb) / **Disable** (op 0x10DB, case 0x5090db): act on the bound ref (own ref or `ref->`). In order: (1) clear / set bit 0 of byte
  [script instance+0xc]; for a start script with no ref this bit IS the disabled state. (2) Unless DontSaveObject ran
  earlier in this run, call ref vfunc +0x14 (`FUN_004e5a40`): sets the ref's "modified" bit 0x2 and the owning cell's
  modified bit (cell+0x18 bit 3), so the change is saved for any ref, persistent or not. (3) Clear / set ref flag 0x800
  (`GUESS_SetReferenceDisabledFlag` 0x4eee10). The persistent flag 0x400 is tested nowhere in either handler.
  [settled; r22 §3, r43_script §2.2]
- Enable then acts only if the node exists: if node vfunc +0x54 (hidden?) is true it unhides (+0x50(0)); by base type:
  NPC_ / CREA re-attach the actor to the AI manager (0x5636a0) and refresh it; LIGH re-registers the light in the cell
  (0x485e40, 0x485b00) then refreshes (0x488950); any other just refreshes. No node (cell not loaded, ref not
  realized): only the flags change. [settled; r43_script §2.2, r22 §3] The actor re-attach details: [open (M); r22 §3]
- Disable: for an actor calls actor vfunc +0x70(0); sets flag 0x800; detaches the ref's 3D (0x4eba00 on the ref's
  type-2 attachment); for base types whose vfunc +0x50 reports something (light and sound sources) removes the sounds
  the ref plays (0x48c0d0), so loop sounds on a disabled ref stop; hides the node (vfunc +0x50(1)) if not already
  hidden; removes an actor from the AI manager (0x5637f0). A disabled ref's script still runs. [settled; r43_script
  §2.2, r22 §3]
- **GetDisabled** (op 0x10DC, case 0x5091a9): with a ref, ref flag 0x800 (0x50e3b0); without one (start script), bit 0 of byte +0xc of the script
  instance. [settled; r43_script §2.2, r22 §3]
- **SetDelete** (op 0x11AB, case 0x50c521): ref required. Nonzero argument: sets ref flag 0x20 (deleted); zero: CLEARS it. Marks the ref modified.
  It neither detaches the 3D nor disables the ref; a deleted ref stops running its script (0x4e7170) and is freed by
  `RunObjectScripts` when nothing references it. [settled; r43_script §2.2, r22 §6] r43's case reading says SetDelete
  "always" marks the ref modified, and it does: DontSaveObject is not asked. [settled; r92_scripts_items_keys §2]
- **DontSaveObject** (op 0x115F, case 0x50cdaf): sets the run's "no save" byte 0x7cebdd (zeroed at each `ExecuteScriptStatements`
  entry); later Enable, Disable, Lock, LoopGroup and ChangeWeather calls in the same run skip the "modified" mark, so
  their change is not saved. [settled; r22 §3, r43_script §2.2, §3]
- **Lock** (op 0x1136, case 0x50c54f): ref; sets the lock level (int) on the ref's lock attachment (creating it), sets the locked bit whatever the level (`Lock 0`: locked at level 0 [settled; Play 2026-12-28]), clears the
  open / trap event bits (0x100, 0x200, 0x400, 0x800), rebuilds the node, marks modified unless DontSaveObject.
  **Unlock** (op 0x1137, case 0x50c61a): ref with a lock attachment; clears the locked bit (the level stays); ends in the shared tail that marks the
  ref modified. **GetLocked** (op 0x1161, case 0x50cdbb): ref with a lock attachment: 1 when the locked bit is set. [settled; r43_script §3]
- **GetScale** (op 0x118D, case 0x5078f4) / **SetScale** (op 0x118E, case 0x507929) / **ModScale** (op 0x118F, case 0x50794a): ref required; through ref vfunc +0x120 (get) and +0x124 (set, with a
  second argument 0); Set and Mod end in the shared "mark modified" tails (0x507218, 0x50c5fb). [settled; r43_script
  §2.2] The setter's clamp (0.5 to 2.0) is off for scripts: the second
  argument is its switch (0x4f0ea0). [settled; r124 §5]
- **SetAtStart** (op 0x1010, case 0x506f3b): puts the ref back at its starting data: rebuilds the node from the stored position and rotation
  vectors and refreshes the scene graph (copies 0x4e59f0 / 0x4e59a0). [settled; r43_script §3]

### 10.4 Position and movement

- The reference's stored placement block is at ref+0x28: rotation at +0x4..+0xc, position at +0x10..+0x18 (so the
  stored position is ref+0x38..+0x40). Position, PositionCell and SetPos write it. [settled; r43_script §2.2, §2.5]
- **GetPos** (op 0x100A, case 0x506c3e): needs the node (else 0); reads the node's translation (node+0x30..0x38). [settled; r43_script §2.2]
- **SetPos** (op 0x100B, case 0x506cbe): needs the node. Sets one axis of the node translation, copies the vector into the ref's stored position
  (ref+0x38), updates the node's world transform (0x6eb000) unless the ref has an animation controller. No collision,
  no cell change; works for any ref, actors included; the player is not special-cased. [settled; r43_script §2.2]
- **GetAngle** (op 0x100C, case 0x506dd2): reads the ref's own rotation vector (type-10 attachment, else the ref's stored one; 0x4e58f0) for X, Y
  or Z, times 57.29578 (degrees); needs no node. An NPC or creature turns through its actor data, so GetAngle on an
  actor gives its placed angle or the last SetAngle, never the AI's turning (the Code Patch's fix 143 changes this).
  [settled; r34 (table row GetAngle), r43_script §2.2, r52_misc §7]
- **SetAngle** (op 0x100D, case 0x506e55): writes one axis (degrees to radians) into the ref's rotation vector (0x4e5970), rebuilds the node's
  rotation matrix from the ref (0x4e8450, 0x50e020) and shares the tail of Move (0x50677b: a plain world object
  registers with the mob manager). [settled; r43_script §2.2] The Code Patch only changes where an NPC's or creature's
  angle is kept (reference +0x2c, not the stored orientation), for GetAngle too. [settled; r70_open_rows §3]
- **GetStartingPos** (op 0x100E, case 0x506d60) / **GetStartingAngle** (op 0x100F, case 0x506ee5): need a ref; read the reference's own position (+0x38) and
  rotation (+0x2c; times 57.29578). Position and SetPos write that position, so after them it is the NEW place. Move and MoveWorld
  do not: a prop's new place goes to the node and to the type-10 attachment (0x563af0). Walking does (0x55fd20), so for an
  NPC or a creature GetStartingPos is where it is now. SetAngle and Rotate write the type-10 attachment, so the starting
  angle stays. [corrected; r72_guesses_and_rows §11 over r43_script §2.2 (Move's effect not decoded)]
- **Position** (op 0x1004, case 0x5062b8): needs a ref. The player: teleports within the cell (0x45cef0 with the new position and the current
  rotation). Otherwise: finds the ref's cell; if it is an exterior and the new X/Y fall outside it (8192-unit grid,
  coordinate >> 13) the exterior cell for the new grid square is looked up (0x4baa10); then the placement routine
  0x50edd0 writes position and Z rotation (degrees to radians, wrapped to 0..2 pi) into the stored block, rebuilds the
  node, moves the ref between cells (0x4dc030) when the cell differs, re-attaches an actor to the AI (0x5636a0) and
  resets its AI state; levelled-creature refs (LEVC) follow. X and Y rotation are left alone. The Code Patch adds
  starting the moved actor's script and a collision update. [settled; r43_script §2.2, r37 §1]
- **PositionCell** (op 0x1005, case 0x5063b3): as Position plus a cell name; the CS does not look the name up at compile time, so a region name
  compiles. The player teleports to that cell (0x45c970). Otherwise the name is compared (case-insensitive) with the
  current cell's name and, failing that, looked up by `FUN_004ba9b0`, which scans the data handler's cell list
  (+0xb264) for the first cell whose name equals it (`_stricmp`). No match: the statement exits with no message and
  nothing happens. An exterior destination is the cell at the grid square of the target X/Y (>> 13). What is
  compared is the cell's id (0x4e2590): its name, else for an exterior its region's display name, else the default cell name. So a named
  exterior and a region's name both match. [corrected; r92_scripts_items_keys §1 over r15 §1c, r43_script §2.2] The current cell is the moved REF's
  own. [corrected; r69_open_rows §3, r43_script §2.2 over r15 §1c (the player's)] The lookup 0x4ba9b0 walks every
  cell by name with no interior test [settled; r70_open_rows §10].
- **Move** (op 0x1006, case 0x506526): needs the node. Displacement along the ref's own axis (the node's local basis) of speed x dt (dt =
  world+0x2c). An actor: the vector is added to its instant-velocity accumulators (0x55ea90), which the movement system
  applies with collision at its next update. A door, container, activator or static (a 0x4f7210-style test, non-persistent):
  its node gets a velocity and it is registered with the mob manager (0x563a20), whose `processProps` 0x563af0 moves the node and
  writes the type-10 attachment. Anything else: the node only. The reference's own position is not written. [corrected;
  r72_guesses_and_rows §11 over r43_script §2.2 (moves the node and copies the position)]
- **MoveWorld** (op 0x1008, case 0x5067da): needs the node. World axes: X and Y move by speed x dt; Z moves by speed PLUS dt every frame (0x506826,
  `FADD`; the Code Patch's fix 175 makes it `FMUL`). Then the same tail as Move for non-actors; actors have no velocity
  path here (the position is set). [settled; r34 (table row MoveWorld Z), r43_script §2.2, r52_misc §7]
- **Rotate** (op 0x1007, case 0x5068e6): needs the node. Adds speed x dt (degrees to radians) to one axis of the ref's own rotation vector
  (type-10 attachment), wraps it into 0..2 pi by repeated subtraction, rebuilds the node matrix and updates the scene
  graph unless the ref has an animation controller; plain world objects register with the mob manager. [settled;
  r43_script §2.2]
- **RotateWorld** (op 0x1009, case 0x506ac4): turns the node's CURRENT matrix about the world axis by speed x dt and writes it to the node; the
  ref's stored rotation vector is not updated, so GetAngle afterwards still shows the old stored angle. [settled;
  r43_script §2.2]
- **CenterOnCell** (COC; op 0x10D6, case 0x5064e5): moves the player to the named cell (0x45d2d0): an interior at its `DoorMarker`, else at its
  first reference. **CenterOnExterior** (COE; op 0x112A, case 0x5064f9): the exterior cell at grid (x, y) (0x4baa10 then 0x45d2d0), placed at the
  cell's middle, on the land but not under 0. [settled; r43_script §3, r58_open §18]
- **GetDistance** (op 0x1001, case 0x505da4): needs a ref (else 0). The target is the operand ref (or the "M"-slot ref); a null target gives
  FLT_MAX (3.4028235e38, constant 0x7f7fffff at 0x505db1). Each end's cell is the player's cell for the player, else
  the ref's own cell (0x4eb670). The 3D distance between the stored positions (+0x38..+0x40) is returned when the
  target exists and either cell is unknown, both are exterior, or both are the same interior; different interiors or
  an interior against an exterior give FLT_MAX. [settled; r43_script §2.5, r12 row 23]
- **GetLineOfSight** (GetLOS; op 0x10FC, case 0x50ab1d): both ends must be ACTORS (the executing ref's actor and the operand ref's); a non-actor
  on either side gives 0. `HasLineOfSight` 0x53b200 runs between the two eye positions (each actor's float at +0x2c is
  passed as its eye height). [settled; r43_script §2.5] The ends are 5 above that height; land blocks too. [settled; r74_todo_guesses §3]
- **GetStandingPC** (op 0x1113, case 0x50b5cc): 1 when the player is standing on this ref (0x50f6c0 compared with the ref). **GetStandingActor** (op 0x1114, case 0x50b5ff):
  1 when the operand actor is standing on it (looked up in the AI list, 0x50f920 / 0x47e710). **GetCollidingPC** (op 0x11A3, case 0x50cfca): 1
  when the player is colliding with the ref (0x50f6d0). **GetCollidingActor** (op 0x11A4, case 0x50d02b): the same for the named actor.
  [settled; r43_script §3]
- **HurtStandingActor** (op 0x1135, case 0x50b6aa): applies the damage to the actor standing on the ref (a trap plate) through 0x557cf0, the
  player or an actor. **HurtCollidingActor** (op 0x11A5, case 0x50d0c9): damage to the colliding actor. [settled; r43_script §3]
- **Face** (op 0x1162, case 0x50622c): an actor with a ref: sets its AI action to face the point (x, y, z) and clears any move velocity; ignored
  when the ref is disabled. [settled; r43_script §3]
- **Fall** (op 0x1166, case 0x507148): an actor with a ref is marked as falling from its present height (0x5295d0): the falling flag (movement bit 0x4000) and air physics, no knock-down, no damage by itself; the landing works out the damage from
  that height. [settled; r107_script_runtime_leftovers §3]
  App (5.0.11): on the player the walk's own fall takes over from the present height (`73_wg_scripts.js` `fall`, 06_gl.js `_walkStep`);
  Play has no fall for an NPC or creature, so there it does nothing and says so.

### 10.5 Animation

- **PlayGroup** (op 0x1014, case 0x507166) / **LoopGroup** (op 0x1015, case 0x5071bf): need a ref with an animation controller (else nothing). For an actor the case first
  calls 0x50f840(actor, flag) with the module byte 0x7a91c0 (0 in the unpatched game), then makes ONE animation request,
  on its first slot (the lower body). LoopGroup passes the loop count, PlayGroup -1. LoopGroup marks the ref modified
  (unless DontSaveObject); PlayGroup ends in the shared tail 0x50c5fb. The request on all three slots (Lower, Upper,
  Special) is the Code Patch's routine 0x745b78. [corrected; r37 §1, r43_script §2.2 over r29 §1 (which read the
  patched routine)]
- The flag (0x7cebe0) is passed on unchanged as the request mode; 0x7a91c0 is the group. PlayGroup's loop count is -1, so a looping
  group goes on until something else is asked; LoopGroup's count holds in every mode; mode 2 does nothing for a once-only
  group (animation_and_nif.md 7.4). [corrected; r70_open_rows §2 over r43_script §2.2]
- 0x50f840 sets mobile flag bit 28 for any group but `Idle`: the AI's animation and movement stay off until a script asks for `Idle` or a LoopGroup's count runs out. [settled; r86_r74_leftovers §1] A held actor that is killed counts as dead only once let go. [settled; r104_held_actors_dead_saves_placed_items §1]
- **SkipAnim** (op 0x1016, case 0x507237): needs a ref with an animation controller; sets the hold mask to 0xffff (all held) on it (0x507252,
  `FUN_0046c850(ctl, 0xffff)`). The animation's +0x54 is a 3-bit hold mask, one bit per body slot (lower 1, upper 2,
  left arm 4), and `update` 0x46c860 does not advance a held slot's time; `proceduralAnimation` runs its aim and head
  code only when the mask is 0xffff and then clears it, and `update` ends by setting 0xffff for any ref with a mobile.
  So SkipAnim holds the animation for one frame; a script has to call it every frame. [corrected; r52_anim §6 over
  r43_script §2.2 ("skips the running animation groups ahead")]
- After starting a new group in a slot with an immediate play type (not 0, not 8), the controller holds that slot for
  the frame (0x540f1e), so a new group is not advanced on the frame it starts. [settled; r52_anim §6]

### 10.6 Sound and music

- The sound record is operand 0x7ce6f8 (a null operand: nothing). The sound manager is the object at 0x7c67e0; the
  settings block (world+0x34) holds two volume bytes (+0x290, +0x298) whose product divided by 250 is the master volume
  the VP forms pass on. [settled; r43_script §2.3]
- **StreamMusic** (op 0x1003, case 0x50621a): passes the file operand to 0x45c930 (streams a music file). [settled; r43_script §2.3]
- **PlaySound** (op 0x1002, case 0x505f00): plays the record at volume 1.0, pitch 1.0 (flag 1) through 0x510a40: a 2D sound, no ref needed.
  [settled; r43_script §2.3]
- **PlaySoundVP** (op 0x112B, case 0x50605c): the same call with the PITCH operand (second float, 0x7cea4c) and the settings-derived volume; the
  VOLUME operand (first float) is never read (the Code Patch's fix 103). [settled; r43_script §2.3, r37 §1]
- **PlaySound3D** (op 0x112C, case 0x505f23) / **PlaySound3DVP** (op 0x112D, case 0x5060af): the sound plays AT a ref: the executing ref when its node exists, else (in a
  dialogue-result context, flag 0x7cec18) the speaker ref 0x7cebf0; nothing when neither exists, so a global script's
  PlaySound3D does nothing. 3DVP forwards the pitch operand and the settings volume, ignoring the volume operand.
  [settled; r43_script §2.3]
- **PlayLoopSound3D** (op 0x112E, case 0x505f8a) / **PlayLoopSound3DVP** (op 0x112F, case 0x50612d): the same ref choice. The loop starts ONLY if the player is closer than
  2048 units to that ref (distance from player+0x38 to the ref); the check runs on every call, so a script that calls
  it each frame starts the loop when the player walks into range. The VP form scales the settings volume by the VOLUME
  operand (honoured here) and passes the pitch. [settled; r43_script §2.3]
- **StopSound** (op 0x1151, case 0x505f6b; calls 0x48c0d0(sound, ref)): goes through three lists: lights' sounds (same reference and same sound); loops
  and record sounds (same reference and same sound; lip sync reset); voices and one-shots (same reference, WHATEVER sound
  is named), so every voice and one-shot on the ref stops. A null sound operand does nothing. With no reference it
  stops only the sounds that have none, not that sound everywhere. [corrected; r58_open §25 over r43_script §2.3 ("no
  ref: removes by sound only"); r37 §1, r52_misc §7] The Code Patch's notes (fix 95) say the unpatched command also
  mutes torch noise: true of a carried torch while another of the same sound plays (sound.md section 3). [settled; r81_open_rows §1]
- **GetSoundPlaying** (op 0x1188, case 0x505e82): needs the ref with a node (or the dialogue speaker) and a sound operand, else 0; 1.0 when the
  playing lists hold that sound on that ref (0x48bbd0). [settled; r43_script §2.3]

### 10.7 Items and inventory

- **GetItemCount** (op 0x10FD, case 0x50abbe): needs a ref whose base is NPC_, CREA or CONT and that does not carry ref flag 0x2000 (0x50e3a0, a
  flag not named); finds the stack by item id in the base's inventory (0x49a6c0, case-insensitive on ids, or by record
  pointer) and returns the ABSOLUTE value of the stack count (CDQ/XOR/SUB); not found: 0. [settled; r43_script §2.4,
  r22 §2]
- **AddItem** (op 0x10D4, case 0x508b54): needs a ref whose base is NPC_, CREA or CONT (else nothing). Calls the base instance's add vfunc +0x150
  (the CONT, CREA and NPC_ instance vtables 0x7488fc / 0x747bf4 / 0x749f68 all point to `FUN_004957f0`, which calls the
  inventory add `FUN_00497cd0` on this+0x3c) with the item and the signed count. Count 0: logs "Count of 0 not allowed
  on items" and adds 1. Count < 0 on an existing stack: a positive stack is flipped negative and |count| is added
  (stack 5, AddItem -2: stack -7, quantity 7); with no stack, a node with the raw negative count is created (per-item
  data is built only for positive counts). Every reader uses the absolute value (GetItemCount,
  `ComputeInventoryBurden` 0x49a080), so AddItem -N adds N items and marks the stack negative, the sign the record
  loader uses for "not restocked / fixed" stacks. [corrected; r22 §2 over r12 row 33 ("negative counts not decoded")]
  A negative stack is a restocking one ([items_services_and_lists.md](items_services_and_lists.md) §1.2). [settled; r110 §3]
- AddItem adds a levelled item record (LEVI) itself, with no resolution through the list; resolving it is the Code
  Patch's fix 174. [corrected; r33 (via r12 row 33's note), r43_script §2.4 over r12 row 33 ("resolved through the
  list")]
- After AddItem, for the PLAYER the inventory UI refreshes and, only when the Dialogue window is open, the notification
  shows (game settings 0x239 "X added" / 0x23a "N X added"). For an NPC given an ARMO or CLOT item the NPC's equipment
  choice re-runs (base vfunc +0x110, 0x4e8b50), so it may put the item on. [corrected; r43_script §2.4 over r12 row 33
  ("for the player a message shows")]
- **RemoveItem** (op 0x10D5, case 0x508d06): needs a ref. Finds the stack (0x496dd0), then calls remove-one (0x4965d0) `count` times: count <= 0
  removes nothing, removing more than carried just stops. Each remove-one first takes a worn one off (`unequipItem` 0x496710,
  no sound), then takes one off the stack, so RemoveItem 1 of three with one worn leaves two unworn; the actor does not
  dress again. [settled; Play 2026-12-28] The one taken is the stack's first copy with data of its own (0x499370, index 0; the last such copy
  moves into its place), as-new copies last. [settled; r73_reading_list §2.2] Play: `WgCopies.remove` (95_wg_play_menus.js), the active copy
  counted first of those with data. [open (M); r73_reading_list §2.2] NPC and creature: equipment refresh (0x4e8b50, animation
  update). Player: UI refresh and, with the Dialogue window open, a message (settings 0x23b / 0x23c). [settled; r22 §2,
  r43_script §2.4]
- **Drop** (op 0x110D, case 0x50b353): actor only. Calls 0x52c460(actor, item, 0, count, 1). Unpatched it lands where a ray through the middle of the screen meets the world, turned as the actor (fix 46: where
  the actor stands). One is taken from the pack and one reference with the whole count is placed; nothing tests that the item is carried. A copy with data of its own is placed alone. Containers do nothing.
  [corrected; r103_drops_and_view §4 over r43_script §2.4 (the item must be carried)]
- **Equip** (op 0x110E, case 0x50b378): actor only. Looks the item up in the actor's inventory (0x521610, then 0x50f620 / 0x4997a0) and equips it
  through 0x52c770, the helper the AI uses (`EquipNpcLight`). [settled; r43_script §2.4]
- **HasItemEquipped** (op 0x1199, case 0x507c24): actor: 1 when the named item is in the inventory AND equipped (0x496dd0). [settled; r43_script
  §3]
- **GetWeaponType** (op 0x1197, case 0x507b4f): actor: the type byte of the equipped weapon (record +0x5c, +8 of the weapon data), -1.0 when none;
  lockpicks and probes in hand are read at the same place. [settled; r43_script §3, r37 §1] What a lockpick or probe
  holds in that byte: [open (L); r37 §1]
- **GetArmorType** (op 0x1198, case 0x507ba5): actor: operand is a slot index (0 up to a limit constant); returns the weight class (0x4a0f30) of the
  armor equipped there, -1.0 when none or the index is out of range. [settled; r43_script §3]
- **HasSoulGem** (op 0x10EA, case 0x509fb3): 1 when the actor carries a soul gem (any, or with the given soul; 0x49a9b0). **AddSoulGem** (op 0x10EB, case 0x50a239): adds one
  with the given soul (0x49aae0) and refreshes the UI for the player. **RemoveSoulGem** (op 0x10EC, case 0x50a035): removes one (0x49ab60) and
  refreshes. **DropSoulGem** (op 0x10ED, case 0x50a0b9): removes one (0x49aa80) and places it in the world. [settled; r43_script §3]

### 10.8 Spells and effects

- The actor's active effects are a std::list at actor+0x1c4; each entry is a handle into the active-spell manager
  (world+0x70, lookup `FUN_004553b0`); `FUN_0050fc20` gives an entry's source id. [settled; r10 §2]
- **AddSpell** (op 0x111D, case 0x50ba10): actor only; the operand must be a SPEL record. Nothing when the actor's own list already has it (so a storm's blight is not started by it; r105 §1), or when its
  race (or, for the player, birthsign) spell list already contains it; else adds it (0x4ac880). (App 5.0.11: an NPC's race's
  list comes from the engine's `race_spells`, so RemoveSpell does not take it away; `carriesSpell`.) Spell types 1..4
  (ability, blight, disease, curse) apply their effects at once (`CreateActiveSpell` 0x454a60; the player's Dialogue
  window gets a UI refresh); type 5 (power) and type 0 only refresh the UI. [settled; r43_script §2.4]
- **RemoveSpell** (op 0x111E, case 0x50bc73): actor only; removes the spell from the list, cancels any active effect whose source is that spell,
  refreshes the UI. [settled; r43_script §2.4]
- **GetSpell** (op 0x111F, case 0x50be04): actor only; operand must be a SPEL, else 0; 1.0 when the actor's own spell list (0x52b3d0: for NPCs via
  base +0x6c then +0xdc; races and creatures differ) contains it. [settled; r43_script §2.4]
- **GetSpellEffects** (op 0x1121, case 0x50bf72): only a spell record, and only effects in force whose source is a spell (source type 1): an
  enchantment or potion with the same effects does not count. The Code Patch drops both tests. With operand 0 the
  default is the "current spell" global. [corrected; r37 §1, r43_script §2.4 over r10 §2 (read in the patched build:
  a count test NOP-patched at 0x50c013, first source id only)]
- **RemoveSpellEffects** (op 0x1120, case 0x50be6e): removes the active effects of a spell from the actor: a loop over the active spell list
  (0x50f490) with the same source test, marking matching entries for removal (state field 6). [settled; r43_script §3,
  r10 §2]
- **GetEffect** (op 0x1138, case 0x50c092): actor; 1 when any active effect with the given effect id is in force (loop of 0x50f480 over the
  active spells), whatever its source (spell, enchantment, potion, ability); magnitude and time are not looked at. The
  argument is compared at full width against a 16-bit field (the Code Patch masks it); no failing case was found.
  [corrected; r37 §1, r43_script §3 over r10 §2 (low byte compared, read in the patched build)] Whether constant-effect
  and ability instances sit in that list: [open (L); r10 §2]
- **RemoveEffects** (op 0x1122, case 0x50c154): removes every active effect with the given effect id from the actor: 0x455880(manager, actor
  handle, id, 0x64). [settled; r10 §2, r43_script §3]
- **Cast** (op 0x1123, case 0x50c219): needs a ref. Operand 1 a SPEL, operand 2 an NPC_ or CREA record id, else nothing. The target is the player
  ref for the player's id, else the loaded ref of that id (or the first placed ref found by id, 0x431170 / 0x4b90f0);
  no ref found: nothing. If the executing ref is an actor it must be active and enabled (0x50f5f0); then 0x52b220(actor,
  spell, 1) starts the cast with the normal cast rules and 0x52f790 sets the target actor. If it is not an actor (a
  trap, a door) an active spell is created directly (0x454a60) with strength 100.0 (0x42c80000) and the target ref.
  [corrected; r43_script §2.4 over r10 §2 (the no-actor path was read as "no caster ref, a global script")]
- The cast bolt is its own object (vtable 0x74b360, made at 0x5751b0, aimed at 0x574230, moved by the projectile
  resolver 0x561020; its contact handlers call the impact 0x5175c0); `FUN_005165b0` only builds its look. [corrected;
  r37 §1 over r30]
- Bolt speed: the average MGEF speed over all the spell's effects that have a record (1 if that is not above 0), times
  the setting at index 0x463 = `fTargetSpellMaxSpeed` (1000 if that is 0 or less). Launching turns gravity off (0x516afd,
  0x561630 clears mobile flag bit 4, which 0x55edd0 needs), whoever casts. [settled; r37 §1, r39_settle (row a), r58_open
  §24]
- Bolt start: an actor caster's position moved forward along its facing by its body width and up 0.7 of its body
  height; a caster that is not an actor launches from its origin. Aim: the target's position plus half its height; an
  actor caster leads a moving target beyond 512 units, horizontally; a dead or missing target: along the caster's
  facing; the player: along the view. [settled; r37 §1]
- Every contact (actor, object, land) is one impact at the contact point, its area included, then the bolt is gone;
  the caster is ignored. No range or lifetime: it flies until it hits or its cell unloads. The water surface sets it
  off where it meets it, as land does (0x574da0). [settled; r37 §1, r58_open §16]
- **ExplodeSpell** (op 0x11AD, case 0x50c17d): needs a ref and a SPEL. An actor starts the cast and targets itself; a non-actor gets an active
  spell on the ref at strength 100.0. [settled; r43_script §2.4]
- **GetCommonDisease** (op 0x1149, case 0x50c87c): actor: 1 when any common disease spell (type 3) is in its spell list. **GetBlightDisease** (op 0x114A, case 0x50c905): 1
  when a blight disease (type 2) is there. [settled; r43_script §3]
- App (as of r37): the Preview follows the bolt in all but the lead and the player's view direction (its range cap is
  32768).

### 10.9 Actor statistics

- **GetHealth** (op 0x108C, case 0x507640): an actor: the current value of the health stat (vtable slot 0 of the stat at actor+0x2b4). No actor
  but a ref: the base object's vfunc +0xa8 (an item's condition). **GetMagicka** (op 0x108F, case 0x5076e5) / **GetFatigue** (op 0x1092, case 0x50771f): actor only, current
  value. [settled; r43_script §2.4]
- **SetHealth** (op 0x108D, case 0x507dc1): if the ref's base is an item with health, sets the base's health (vfunc +0xa4) and marks it modified
  (skipped in verbose-error mode). An actor: sets BASE and CURRENT to the value (0x401290 writes both); if the new
  current is <= 0 and the actor is not already dying, it kills it (state 0x12; death animation 0x53f120, combat ends,
  a voice line). For the player the HUD bar updates. **SetMagicka** (op 0x1090, case 0x507fb0) / **SetFatigue** (op 0x1093, case 0x508012): the same without the death part.
  [corrected; r43_script §2.4 over r10 §5 ("sets the BASE health")]
- **ModHealth** (op 0x108E, case 0x508258) / **ModMagicka** (op 0x1091, case 0x508338) / **ModFatigue** (op 0x1094, case 0x50835e): actor only: add the float to the base (clamped at 0, no upper clamp)
  through 0x401060; health <= 0 kills as SetHealth. [settled; r43_script §2.4] The current value moves by the
  same amount. [settled; r69_open_rows §3]
- **ModCurrentHealth** (op 0x1132, case 0x508383) / **ModCurrentMagicka** (op 0x1133, case 0x508465) / **ModCurrentFatigue** (op 0x1134, case 0x5084cd): actor only: StatAddDelta on the CURRENT value,
  clamped to 0..base; health <= 0 kills; fatigue goes through the knockout machinery (OnKnockout). [settled; r43_script
  §2.4, r10 §5]
- **GetHealthGetRatio** (op 0x1154, case 0x507695): actor: current health divided by base health (0x4012b0), a 0..1 float. [settled; r43_script §3]
- Attributes (0x1023-0x103A; Strength, Intelligence, Willpower, Agility, Speed, Endurance, Personality, Luck): Get =
  the CURRENT value (vtable slot 0 of the stat, modifiers included); Set = base and current to the value (0x401290),
  Strength also recomputes capacity (0x527bc0), the player's stats UI refreshes; Mod = adds to base and current, floor 0
  (0x401060). Actor only. [settled; r43_script §3]
- Skills (0x103B-0x108B; Block through HandToHand, 27 skills): Get = the value through the actor's vfunc +0xd0 (current;
  the NPC's skill record); Set = base and current (0x401290 on the skill stat); Mod = adds (0x401060). Actor only.
  [settled; r43_script §3]
- Effect slots (0x10A2-0x10C8: AttackBonus, DefendBonus, ResistMagicka, ResistFire, ResistFrost, ResistShock,
  ResistDisease, ResistBlight, ResistCorprus, ResistPoison, ResistParalysis, Chameleon, ResistNormalWeapons; and
  0x1167-0x1187: WaterBreathing, WaterWalking, SwimSpeed, SuperJump, Flying, ArmorBonus, CastPenalty, Silence,
  Blindness, Paralysis, Invisible): Get = the integer sum the actor's active effects and script Set/Mod hold for the
  slot (`GetActorResist` 0x50f7b0); Set = sets the script-controlled slot (0x50f7c0), rounded to int; Mod = adds to it
  (0x521b20), rounded to int. Actor only. [settled; r43_script §3]
- AI stats: **GetFight** (op 0x10FF, case 0x50ace6; vfunc +0xd8, 0x50f770), **SetFight** (op 0x1100, case 0x50ad5c; calls 0x50f7e0), **ModFight** (op 0x1101, case 0x50adcf); **GetFlee** (op 0x1102, case 0x50ae65) / **SetFlee** (op 0x1103, case 0x50aedb) /
  **ModFlee** (op 0x1104, case 0x50af25); **GetAlarm** (op 0x1105, case 0x50af95) / **SetAlarm** (op 0x1106, case 0x50b00f) / **ModAlarm** (op 0x1107, case 0x50b059); **GetHello** (op 0x1108, case 0x50b0c9) / **SetHello** (op 0x1109, case 0x50b143; marks the base modified,
  0x50f800) / **ModHello** (op 0x110A, case 0x50b1c7). [settled; r43_script §3]
- **GetLevel** (op 0x1157, case 0x50ccc3): the actor's level (base vfunc +0x74) only (the Code Patch adds a lock level). **SetLevel** (op 0x1156, case 0x50ccfe): NPC: sets the
  level and marks the base modified; for the player updates the level UI (0x626540). [settled; r43_script §3, r37 §1]
- **GetRace** (op 0x1139, case 0x50c638): NPC: 1 when the race (base vfunc +0x60) equals the operand race. [settled; r43_script §3]
- **GetReputation** (op 0x1095, case 0x507759): NPC: base vfunc +0x84. **SetReputation** (op 0x1096, case 0x508051): sets it (base vfunc +0x14 marks modified).
  **ModReputation** (op 0x1097, case 0x50856b): adds, and updates the player's UI when it is the player (0x6266d0). [settled; r43_script §3]
- **GetDisposition** (op 0x1098, case 0x5077af): NPC: its disposition toward the player (0x4da330 applies faction and relation modifiers, base
  vfunc +0x10c). **SetDisposition** (op 0x1099, case 0x5080ad): sets the stored value. **ModDisposition** (op 0x109A, case 0x5085d2): adds (clamped) and, with the dialogue
  window open, refreshes the disposition bar (0x5bfea0, 0x5c0780). [settled; r43_script §3]
- **Resurrect** (op 0x10E7, case 0x509ed7): needs an actor and a ref that is not disabled; calls 0x529af0(actor, 0) then 0x55ffc0 (re-enter the
  world's AI). [settled; r43_script §2.4]
- **GetDeadCount** (op 0x10FE, case 0x50ac74): the world's kill tracker (world+0x60, 0x55d900) by actor id: how many of that id were killed so
  far, updated at every actor death (`FinishActorDeath` calls 0x55d820) and saved with the game; a missing argument
  falls back to the operand slot. It counts kills out of view and survives cell changes. [settled; r43_script §2.4]

### 10.10 Placing objects: PlaceAtMe, PlaceAtPC, PlaceItem, PlaceItemCell

- **PlaceAtMe** (op 0x11BA, case 0x5097ea): needs an executing ref (else nothing) and a signed count (0x7cebb4) > 0; 0 or negative does nothing
  (JLE on the count); the loop runs `count` times with no cap. Each copy is a new reference for the base id
  (0x4e4510) added (0x4dc030) to the PLAYER's current cell (0x48e350 = field +0xb540 of the global 0x7c67e0), not the
  executing ref's cell, even when the anchor is in another loaded cell. [settled; r46_todo §2, r43_script §2.5, r12
  row 34]
- PlaceAtMe position (0x45d960 with the try-function 0x45dc60): from the anchor's position, angle = the table 0x78847c
  indexed by direction (0 -> 0 degrees, 1 -> 180, 2 -> 270, 3 -> 90) PLUS the anchor's heading (its rotation Z,
  +0x34); x += sin(angle) x distance, y += cos(angle) x distance (z: see below). So direction 0 = in front, 1 = behind,
  2 = to its left, 3 = to its right (angles run clockwise from +y). A collision ray from the anchor to the spot
  (0x6f3050) tests it (this is done for each copy, the earlier ones already placed [settled; r74_todo_guesses §2]); if blocked it tries the next direction in the order 0 -> 3 -> 1 -> 2 -> 0 (up to 4 tries); if
  all are blocked the copy goes exactly onto the anchor's position. Direction 5 is an internal "next in rotation" code
  (global 0x78848c), not scriptable. [settled; r46_todo §2, r12 row 34]
- A direction is taken only when a level ray at the anchor's z + the player's camera height is clear for the distance +
  the object's widest extent, and there is ground: outdoors land less than fFallDamageDistanceMin below, else a ray down
  that far that hits. The level ray tests the world object root (data handler +0x8c, where each cell's statics node hangs), not the
  pick root with the doors, containers and activators; "widest" is the larger of x and y. [settled; r69_open_rows §2, r72_guesses_and_rows §5]
- Then a ray down from z + distance, 2 x distance long (0x590c50), puts the copy on the nearest surface whose normal has
  z >= 0.5; with no hit it keeps the anchor's z. The land lift in 0x4c0e80 is for a null reference only. [corrected;
  r69_open_rows §2 over r46_todo §2 (z unchanged, or a land check)]
- App (as of r72): `73_wg_scripts.js` `placeSpot`, `placeBlocked`, `placeGround`, `placeFloor` follow the rays above; the engine names the statics
  (`scene_scripts` `statics`). As of r74 a spot is worked out for each copy: a static's earlier copies (their model box, turned
  as placed, front faces only) block the later ones' level ray; a non-static's copies share the first spot (`placeCopyHit`).
  As of 5.0.11 (r105 §3) an earlier copy whose mesh is loaded is met by its triangles (the renderer's own test, front faces
  only), the box only when it is not. Left: TODO.md "r105's changes".
- The level ray meets triangles, front faces only, of statics, earlier copies included; the anchor is not left out. The ground ray starts at the anchor's z + the camera's height and is fFallDamageDistanceMin long, statics only. The last ray is
  the drop's (0x590560): items, statics and land, so later copies can land on earlier ones. [settled; r105_blight_heights_placeatme §3]
- The new ref copies the anchor's whole rotation vector (three floats at anchor+0x2c); no facing is derived from the
  direction. [settled; r69_open_rows §2]
- `FUN_004e7050` creates the new ref's script instance right after placement, so its script is active from the next
  script pass (not run inside PlaceAtMe). [settled; r46_todo §2, r43_script §2.5] The copy goes to the end of the persistent list (an actor: the actors' list) of the player's cell, so its script runs in the same frame when a global script or one earlier in the
  lists placed it, else in the next. [settled; r107_script_runtime_leftovers §4]
- A new NPC or creature is re-registered with the AI registry ([0x7c67dc]+0x5c, 0x5636a0) and enabled (vfunc +0x70,
  argument 1); other types are not touched further. [settled; r46_todo §2]
- **PlaceAtPC** (op 0x10E6, case 0x50994e): the same body with the player's ref as the anchor ([player]+0x14 via 0x40ff20 / 0x467350) and the
  placement helper 0x45d460 (wrapping the same 0x45d490 / 0x45dc60 path); it needs no executing ref. Same cell, count
  rule, script start and actor enable. [settled; r46_todo §2]
- **PlaceItem** (op 0x1195, case 0x509ab0): arguments id, x, y, z, angle (degrees); always one copy. The angle is converted to radians and wrapped
  into 0..2 pi; the new ref gets rotation (0, 0, angle) and position (x, y, z) exactly. Cell: start from the player's
  current cell; an interior is used as is; an exterior candidate is kept only if its grid equals floor(x / 8192),
  floor(y / 8192), otherwise the exterior cell for that square is looked up through the cell manager (0x4baa10, which
  can create or load it); a null current cell takes the same lookup. Then 0x50edd0 places it, 0x4e7050 starts its
  script, and a scene node is attached and updated. No AI registration, no enable call, no cap. [settled; r46_todo
  §2, r43_script §3]
- **PlaceItemCell** (op 0x1196, case 0x509c0c): the same tail and grid rule, starting from the NAMED cell (resolved before the call): an interior
  as is, an exterior corrected by the position's grid square. [settled; r46_todo §2]
- App (as of r46): the Preview placed copies in the anchor's cell with a cap of 20 (r46_todo "Concrete changes" item 2;
  r43_script §5 item 3).

### 10.11 AI packages and combat

- **AIWander** (op 0x10F9, case 0x50a93d) / **AITravel** (op 0x10F8, case 0x50a8aa) / **AIEscort** (op 0x10F4, case 0x50a3d8) / **AIFollow** (op 0x10F6, case 0x50a62b) / **AIActivate** (op 0x10F3, case 0x50a36a): build a package object (Travel 1: position
  and a repeat byte; Wander 2: range, duration, time of day and the idle chance bytes; Escort 3 and Follow 4: duration,
  destination, target id; Activate 5: target ref and a flag byte) and hand it to the base object's SetAIPackage (vfunc
  +0x17c, with the executing ref) when the ref's base is NPC_ or CREA. 0x49f090 REPLACES the one package slot of the
  base object (base+0x88; the old one is freed) and, if the actor is loaded, points its controller at it. Nothing is
  added to the record's package list. [settled; r43_script §2.5]
- AIActivate's second argument is a repeat flag (the Code Patch makes it a swap flag). [settled; r37 §1]
- **AIEscortCell** (op 0x10F5, case 0x50a4fc) / **AIFollowCell** (op 0x10F7, case 0x50a750): like AIEscort / AIFollow with a destination cell stored on the package.
  [settled; r43_script §3]
- **GetCurrentAIPackage** (op 0x10FA, case 0x50a9f6): with no actor attachment (an unloaded ref) it returns the first word of the base record's
  script-level package (vfunc +0x178): Travel 1, Wander 2, Escort 3, Follow 4, Activate 5 (written by AITravel at
  0x50a8e7, AIWander 0x50a946, AIEscort 0x50a479, AIFollow 0x50a6cc, AIActivate 0x50a381). A loaded actor (manager at
  actor+0xc8) returns the +0x10 field of the ACTIVE runtime package (0x564df0 picks [mgr+0xc+idx*4], idx at mgr+0x90,
  needs mgr+0x8c non-zero; 0x50fb90 returns [this+0x10]); no active runtime package: -1. [corrected; r46_todo §1 over
  r43_script §2.5 (loaded numbering not decoded)]
- The runtime package is a different object, built by the factory 0x56ebf0 when the actor is loaded (switch on the
  script kind, jump table 0x56ee98): Travel -> class 0x74ad80 (ctor 0x5341e0) kind 1; Wander -> 0x74ad6c (0x533270)
  kind 0; Escort -> 0x74ad98 (0x534a40) kind 2; Follow -> 0x74adb0 (0x535420) kind 3; Activate -> 0x74adc4 (0x5361c0)
  kind 4; the base vtable 0x74ad58 sets kind -1 in the destructor chain only. So a loaded actor gives Wander 0, Travel
  1, Escort 2, Follow 3, Activate 4, none -1, while an unloaded one gives 1..5: the game disagrees with itself between
  the two states. Runtime kind 2 is built from AIEscort and kind 3 from AIFollow; the group rebuild 0x5648e0 over kinds
  2 and 3 covers both. [corrected; r46_todo §1 over r39_settle ("kind 2 = Follow (0x534d70), kind 3 = Escort
  (0x535730)")]
- App (as of r46): the Preview's `AI` table (wander 0, travel 1, escort 2, follow 3, activate 4) is exactly the
  loaded-actor numbering.
- **GetAIPackageDone** (op 0x10FB, case 0x50aa84): a loaded actor: the active package wrapper's "done" byte (+0x30, 0x564e10), 0 when there is no
  wrapper entry; not loaded: 1 when the base has no package. [settled; r43_script §2.5]
- **StartCombat** (op 0x1019, case 0x5072ee): the operand (0x7ce6f8) must be a placed reference (type 'REFR') whose base is NPC_ or CREA; the
  executing actor and the target's actor attachment must exist. If the actor is already in combat and the target is
  already in its enemy list: nothing. Else: sets the actor's group alert state to 1 (0x556e50); if the TARGET's alert
  state is -1 or 0, sets it to 0 and sets the target's ATTACKED flag (0x50f670), so GetAttacked becomes 1 on the
  target; then AddEnemy(actor, target). [settled; r43_script §2.5, r39_settle §7]
- **StopCombat** (op 0x101A, case 0x5073c6): actor only; only when the actor's in-combat flag (bit 16) is set; ends combat for every actor in the
  actor's ally group that is in combat, and for the allies of its current target (0x5564f0). [settled; r43_script
  §2.5, r39_settle §7]
- **GetTarget** (op 0x1150, case 0x50caab): actor only; the operand ref must be an actor; 1.0 when the actor's current combat target (actor+0x20
  via 0x50f630) is that ref's actor. [settled; r43_script §2.5]
- **GetWeaponDrawn** (op 0x11AE, case 0x50d1d8): actor: 1 when its weapon is drawn (0x50f830). **GetSpellReadied** (op 0x11AF, case 0x50d1ee): actor: 1 when a spell is readied (0x50f820). [settled; r43_script §3]
- **GetDetected** (op 0x114E, case 0x50ca03): the SUBJECT is the actor named by the operand (with no operand, the executing actor); a non-actor
  gives 0. It asks "is the subject noticed by anyone?" through the registry method 0x570a60 (flag 1) and is not
  cached, so every call rerolls. The subject must be loaded, not disabled, an NPC or the player (a creature gives 0),
  and not dying or dead. Observers: every actor in the registry except the subject, unloaded or disabled ones,
  creatures (they never notice) and the subject's allies; in an interior only the same cell; no test of the observer
  being asleep, in combat or facing. Sight (0x53b200): distance <= the view-distance global and a clear line from 5
  units above the observer to 5 units above the subject. A sighted observer of a non-player subject notices at once
  (no roll); for the player the sneak roll 0x570600 decides, and the first observer that notices ends the scan with
  1. [corrected; r46_todo §3 over r43_script §2.5 ("any awake observer ... wins the sneak roll; random per call")]
  The roll itself is in the crime and stealth notes (r46_todo §3).
- **ForceSneak** (op 0x1163, case 0x50cdfb) / **ClearForceSneak** (op 0x1164, case 0x50ce11) / **GetForceSneak** (op 0x1165, case 0x50ce27), **ForceRun** (op 0x119A, case 0x50ce79) / **ClearForceRun** (op 0x119B, case 0x50ce8f) / **GetForceRun** (op 0x119C, case 0x50cea5),
  **ForceJump** (op 0x119D, case 0x50cee3) / **ClearForceJump** (op 0x119E, case 0x50cef9) / **GetForceJump** (op 0x119F, case 0x50cf0f), **ForceMoveJump** (op 0x11A0, case 0x50cf4c) / **ClearForceMoveJump** (op 0x11A1, case 0x50cf62) /
  **GetForceMoveJump** (op 0x11A2, case 0x50cf78): set, clear and read the actor's forced-movement flags (bytes MACH+0x565..0x568). [settled;
  r43_script §3, r47_mwse_ida]

### 10.12 The player: controls, camera, menus, travel switches

- **GetPCCell** (op 0x1112, case 0x50b4de): the operand is a cell record; compares the player's CURRENT cell name with the operand's name by
  strnicmp over the length of the operand's name (a prefix match); 1.0 on a match. [settled; r43_script §2.2]
- **GetInterior** (op 0x110B, case 0x50b271): the current cell's interior flag (cell+0x18 bit 0). [settled; r43_script §2.2]
- **GetWaterLevel** (op 0x1190, case 0x507979): the current (player's) cell's water height (0x4e28b0): an interior's stored water height, 0 for an
  exterior. **SetWaterLevel** (op 0x1191, case 0x5079b0): sets the current cell's water height (0x4e2890) and refreshes the water (0x48a540,
  0x50f0a0). **ModWaterLevel** (op 0x1192, case 0x507a00): adds to it, same refresh. [settled; r43_script §2.2, §3, r37 §1]
- **DisablePlayerControls** (op 0x10DE, case 0x509208) / **EnablePlayerControls** (op 0x10DD, case 0x509204) / **GetPlayerControlsDisabled** (op 0x10DF, case 0x509221): set (0x50fa50), clear and read
  the player's controls-disabled flag; while set, movement and view input are ignored. [settled; r43_script §3]
- **DisablePlayerViewSwitch** (op 0x10E3, case 0x50c991; calls 0x50fab0) / **EnablePlayerViewSwitch** (op 0x10E2, case 0x50c98d) / **GetPlayerViewSwitch** (op 0x10E4, case 0x50c9aa) (the first / third
  person toggle); **DisablePlayerJumping** (op 0x1140, case 0x509269; calls 0x50fa70) / **EnablePlayerJumping** (op 0x113F, case 0x509265) / **GetPlayerJumpingDisabled** (op 0x1141, case 0x509282);
  **DisablePlayerLooking** (op 0x1143, case 0x5092f4) / **EnablePlayerLooking** (op 0x1142, case 0x5092db) / **GetPlayerLookingDisabled** (op 0x1144, case 0x509366) (Disable also zeroes the player's
  pitch and yaw velocities, 0x5264b0 and camera vfuncs); **DisableVanityMode** (op 0x114C, case 0x5093ae; calls 0x50fad0) / **EnableVanityMode** (op 0x114B, case 0x5093aa) /
  **GetVanityModeDisabled** (op 0x114D, case 0x5093c7) (the free camera that starts on inactivity); **DisablePlayerFighting** (op 0x115A, case 0x509424; calls 0x50faf0) /
  **EnablePlayerFighting** (op 0x1159, case 0x509420) / **GetPlayerFightingDisabled** (op 0x115B, case 0x50943d); **DisablePlayerMagic** (op 0x115D, case 0x509486; calls 0x50fb10) / **EnablePlayerMagic** (op 0x115C, case 0x509482) /
  **GetPlayerMagicDisabled** (op 0x115E, case 0x50949f): set, clear and read one player flag each. [settled; r43_script §3]
- **PCForce3rdPerson** (op 0x113C, case 0x50c6c8) / **PCForce1stPerson** (op 0x113D, case 0x50c6f9): set the camera mode (0x50fc50 / 0x50fc60). **PCGet3rdPerson** (op 0x113E, case 0x50c72a): 1 when the
  camera is in third person (vfunc +0xac). [settled; r43_script §3]
- **GetPCSneaking** (op 0x118A, case 0x507870; calls 0x50f5a0), **GetPCRunning** (op 0x118B, case 0x50789c; calls 0x50f5b0), **GetPCJumping** (op 0x118C, case 0x5078c8; calls 0x50f5c0): the player's state flags.
  **GetPCSleep** (op 0x10E0, case 0x5094e3): 1 while the player sleeps or waits (0x50fa00). **WakeUpPC** (op 0x10E1, case 0x50953c): ends the sleep or rest (0x50fa10) and
  runs the wake-up routine (0x56bbb0). **GetPCInJail** (op 0x11BB, case 0x50d4f5; calls 0x50fa20), **GetPCTraveling** (op 0x11BC, case 0x50d54f; calls 0x50fa30): 1 while in jail /
  travelling. [settled; r43_script §3]
- **ShowRestMenu** (op 0x10E5, case 0x509583): opens the rest / wait menu; when enemies near forbid rest
  (0x56f810) it prints the "not allowed" message instead (0x5f90c0). 0x56f810 is no bed or setting test. [corrected;
  r69_open_rows §3 over r43_script §3]
- **EnableStatsMenu** (op 0x1117, case 0x50b8b0; calls 0x5969b0; opens it on first use in character creation), **EnableInventoryMenu** (op 0x1118, case 0x50b8c7; calls 0x5968d0),
  **EnableMapMenu** (op 0x1119, case 0x50b8df; calls 0x596b70), **EnableMagicMenu** (op 0x111A, case 0x50b8f7; calls 0x596a90): enable the menu. **EnableNameMenu** (op 0x1126, case 0x50b90e),
  **EnableRaceMenu** (op 0x1127, case 0x50b918), **EnableClassMenu** (op 0x1128, case 0x50b922), **EnableBirthMenu** (op 0x1129, case 0x50b92c), **EnableLevelupMenu** (op 0x1158, case 0x50b936), **EnableStatReviewMenu** (op 0x1160, case 0x50b940): open
  that dialog. [settled; r43_script §3]
- **ShowMap** (op 0x1152, case 0x50cb10): marks the named cell as visited on the map (0x4c8480). [settled; r43_script §3]
- **DisableTeleporting** (op 0x10EF, case 0x50a2da) / **EnableTeleporting** (op 0x10EE, case 0x50a2c8): set / clear the world controller byte +0xe0; Mark, Recall and both
  Interventions check it and show sTeleportDisabled; they are player-only. Travel services and doors are not affected.
  [settled; r52_misc §6 over r43_script §3 ((m) on what it blocks)]
- **DisableLevitation** (op 0x1194, case 0x507a76) / **EnableLevitation** (op 0x1193, case 0x507a44): the world controller byte +0xe1. The Levitate handler 0x45f750 refuses
  while it is set, with no target check: EVERY actor's Levitate fails (state 7) and message 0x242 (sLevitateDisabled)
  shows whoever cast it. DisableLevitation also ends the PLAYER's running Levitate at once: removes the player's
  Levitate sources (effect id 10), zeroes the Levitate / Flying slot (0x11), clears the flying state and, when not flying or
  swimming otherwise, starts a fall; an NPC already levitating keeps flying. The world controller's constructor
  (0x40dc7a) starts both bytes at 0 (enabled). [settled; r52_misc §6, r43_script §3] Both are saved
  and are cleared by `resetStateOnLoadGame` 0x40e8a0. [settled; r124 §5]
- **GetPCVisionBonus** (op 0x11B0, case 0x50756d): the player's night-eye / vision bonus (0x56b8a0). **ModPCVisionBonus** (op 0x11B2, case 0x50818c): adds to it.
  **SetPCVisionBonus** (op 0x11B1, case 0x508183): sets it (writes through 0x56b830, the Mod form's setter). [settled; r43_script §3] (The Set
  path: [open (M); r43_script §3])
- **BecomeWerewolf** (op 0x11B3, case 0x50d212): player or NPC: starts the transformation (0x50f6a0 checks, 0x4c9560 swaps the body, resets
  stats). **UndoWerewolf** (op 0x11B4, case 0x50d376): reverts. **IsWerewolf** (op 0x11B5, case 0x50d3c9): 1 in werewolf form (the Preview's `ispcwerewolf` is not a game
  name). **GetWerewolfKills** (op 0x11B6, case 0x50d41b): the player's werewolf kill count. **SetWerewolfAcrobatics** (op 0x11B9, case 0x50d4a7): sets the Acrobatics skill used
  in werewolf form. [settled; r43_script §3, §2.6]

### 10.13 Factions and crime

- **RaiseRank** (op 0x10CE, case 0x508932) / **LowerRank** (op 0x10CF, case 0x508992): change the rank byte in the BASE NPC record (RaiseRank up to
  the last rank, under 9; LowerRank down to 0) and mark only the reference changed. The NPC reference's save (0x4d9670)
  writes no rank and the base record is not marked, so the change is lost on loading a save, and until then it applies
  to every copy of that NPC. Both builds have the same cap and floor. [corrected; r52_followups §5 over r39_settle (row
  g, "leans saved") and r37 §1 ("likely not saved", medium)]
- App (as of the 2026-12-21 OPEN.md sweep): RaiseRank / LowerRank carry a Script Edit info.
- **PCRaiseRank** (op 0x10D0, case 0x5089f3) / **PCLowerRank** (op 0x10D1, case 0x508a4e): raise / lower the player's rank in the given faction (or the NPC's faction when none
  is given) by 1 (0x4ad360 / 0x4ad400). **PCJoinFaction** (op 0x113B, case 0x50b30b): makes the player a member with rank 0 (0x50fb20), UI refresh.
  **PCExpell** (op 0x10D2, case 0x508aa4): expels the player (the NPC's faction when no operand; 0x4ad2e0). **PCClearExpelled** (op 0x10D3, case 0x508afc): clears the mark.
  **GetPCRank** (op 0x110C, case 0x50b299): the player's rank in the given (or the NPC's) faction, -1 when not a member (0x4ad880). [settled;
  r43_script §3]
- With no faction given these take that of the script's own reference when it is an NPC, else do nothing (so `player->PCRaiseRank` alone does
  nothing). PCRaiseRank makes an outsider a member and no more; else one up while under 9 and the next rank has a name. PCLowerRank stops at 0.
  PCExpell tests no membership and shows sExpelledMessage with the faction's name. [settled; r73_reading_list §1]
- App (5.0.11, r73 change 12): `73_wg_scripts.js` `factionOf` takes the faction named, else the executing reference's (the
  script's own or the `ref->` one) when it is an NPC, else none, for every guild command and the faction reads (GetPCRank,
  PCExpelled, GetPCFacRep, SameFaction); it no longer falls back on the one being spoken to. A dialogue result runs with the
  speaker as its reference (0x4b1e40), so there it is the speaker's. The player taken as having no faction is a guess
  (TODO.md "Guild commands with no faction"). [settled; r73_reading_list §1.7]
- **SameFaction** (op 0x109E, case 0x5086ab): NPC: 1 when the executing NPC and the operand NPC share the faction (0x50fb30). **PCExpelled** (op 0x109F, case 0x50871a): 1
  when the player is expelled from the NPC's faction (0x50fb40). **GetPCFacRep** (op 0x10D7, case 0x508edc; calls 0x50fb50) / **SetPCFacRep** (op 0x10D8, case 0x508f47)
  (0x50fb60) / **ModPCFacRep** (op 0x10D9, case 0x508f99; calls 0x50fb70): the player's reputation in a faction. [settled; r43_script §3]
- **GetFactionReaction** (op 0x1153, case 0x50b49e; calls 0x4ad6c0) / **SetFactionReaction** (op 0x1110, case 0x50b433; calls 0x4ad720, marks modified) / **ModFactionReaction** (op 0x1111, case 0x50b469)
  (0x4ad7c0): faction A's reaction to faction B. [settled; r43_script §3]
- Inside an expression (the evaluator 0x4790e0): GetFactionReaction gets no factions and its operand is error 5, so it never
  works there (M: it may crash first); GetPCFacRep (case 0x508edc) reads the expression's own text as its faction (M: a
  crash is likely, else the script is killed); GetPCRank and PCExpelled with no faction are error 6 and kill the script,
  and with one they work. None is found in a plugin; the Code Patch changes none of it. [settled; r108_compiler_leftovers §3]
  - App: Script Edit warns (`check.rs` `faction_reads`). Play's Runner (`73_wg_scripts.js` `EXPR`, `factionOf`) does not
    follow this: GetPCRank, PCExpelled and GetPCFacRep in an expression take the executing NPC's faction when none is
    named and answer a value, GetPCFacRep with one answers the reputation, and GetFactionReaction, not in its list of
    expression functions (`EXPR`), is read as a bare word (its own text, `read`); none stops the script.
- **GetPCCrimeLevel** (op 0x109B, case 0x50781c; calls 0x5688b0) / **SetPCCrimeLevel** (op 0x109C, case 0x5080ee; calls 0x5688d0) / **ModPCCrimeLevel** (op 0x109D, case 0x508688; calls 0x5688f0): the player's
  bounty. **PayFine** (op 0x114F, case 0x50ca7d): pays it (0x56ae70). **PayFineThief** (op 0x1189, case 0x50ca94): pays the theft fine only (0x56b3a0). **GoToJail** (op 0x10E9, case 0x509f70): serves
  the bounty (read through 0x5688b0), shows the jail message (0x40f930) and runs the jail routine (0x56b5d0).
  [settled; r43_script §3]

### 10.14 Records changed at run time

- **AddToLevCreature** (op 0x11A6, case 0x509ddf; calls 0x4cfcc0, marks the list modified) / **RemoveFromLevCreature** (op 0x11A7, case 0x509e1d; calls 0x4cfc40): add or remove
  (creature, level) entries of a levelled creature list. **AddToLevItem** (op 0x11A8, case 0x509e5b; calls 0x4d0ee0) / **RemoveFromLevItem** (op 0x11A9, case 0x509e99; calls 0x4d0e60):
  the same for levelled item lists. [settled; r43_script §3]
- **ModRegion** (op 0x1125, case 0x50c393): sets the region's sound chances (up to 10 byte values) and marks the region modified. [settled;
  r43_script §3]

### 10.15 Names that are not game functions

- `ForceWeather` and `COW` are in neither the 445-entry function table nor the CS console words (the table has COC /
  CenterOnCell and COE / CenterOnExterior); `ToggleSky` is a CS console word, not a function; the game's name for a
  werewolf test is IsWerewolf; `RemoteLocalVar` is no function or keyword in either program (it is the morromod.htm
  heading for `ref.var`). [settled; r43_script §2.6, r43_script "Name coverage", r15 §1b]

Sources: [r74_todo_guesses](archive/r74_todo_guesses.md), [r73_reading_list](archive/r73_reading_list.md), [r72_guesses_and_rows](archive/r72_guesses_and_rows.md), [r10](archive/r10.md), [r12](archive/r12.md), [r15](archive/r15.md), [r22](archive/r22.md),
[r29](archive/r29.md), [r30](archive/r30.md), [r33](archive/r33.md), [r34](archive/r34.md), [r37](archive/r37.md),
[r39_settle](archive/r39_settle.md), [r43_script](archive/r43_script.md), [r46_todo](archive/r46_todo.md),
[r47_mwse_ida](archive/r47_mwse_ida.md), [r52_anim](archive/r52_anim.md), [r52_followups](archive/r52_followups.md),
[r52_misc](archive/r52_misc.md), [r58_open](archive/r58_open.md),
[r69_open_rows](archive/r69_open_rows.md),
[r70_open_rows](archive/r70_open_rows.md)

## 11. Other facts read in the same rounds

- The loader helper `GetChunkData` `FUN_004b6880`: called with a size, it reads size-1 bytes, writes a NUL and logs
  "Chunk size %d too big ... Max size is %d, data truncated"; it truncates and does not refuse the file. Called with 0 it
  reads the whole chunk with no limit seen. Fixed sizes seen: the script header name 0x34 (`FUN_004ff9d0`, the script
  reload path), file name fields 0x104, one `SCVR` read at 0x200 in a save-game loader chain (`NPCC`, `QSTR`, `ACDT`),
  not the plugin loader. [settled; q4_q5_script_runtime §Q5]
- No sized load was found for plugin INFO text, BOOK text or record names (probably table-driven), so the 512-character
  INFO and 29000-character BOOK limits are CS-side rules, not run-time game limits. [open (M); q4_q5_script_runtime §Q5]
- Missing LAND: the terrain query `FUN_004ca9e0` returns (0, 0, -2048.0) for a position with no land;
  `FUN_004ca3c0` pre-fills its grid with -2048.0 (0xC5000000); `FUN_004c54c0` sets a default land value of -2048.0 at
  +0x40. [settled; q4_q5_script_runtime §Q5]
- App (as of q5): Wraithguard's `build.rs:1474` makes a new LAND at -2048.0, consistent; its 512-character INFO
  (`verify.rs:429`) and 29000-character BOOK (`verify.rs:413`) warnings are CS-side rules.

- Female NPCs: base_anim.nif always, with base_anim_female.nif layered when present (no xbase_ / .kf files). [settled;
  r10 §Ranked]
- Combat formulas read their GMSTs from the loaded plugins; the exe's defaults are only a fallback. [settled; r10
  §Ranked]

Sources: [q4_q5_script_runtime](archive/q4_q5_script_runtime.md), [r10](archive/r10.md)
