# The Morrowind Code Patch

This file covers the Morrowind Code Patch (MCP) as the notes found it in Ghidra: which program in the project is
patched and which is not, the byte comparison of the two builds, how the patch edits code and what its added code
blocks hold, and, fix by fix (by the Code Patch's own fix numbers), which functions each fix changes and what the
unpatched game does there. It also keeps the corrections the comparison forced on notes that had read the patched
build as the original, and the Code Patch's own console command.

Each fact ends with [status; sources]. Status: settled (read in the program, high confidence), corrected (a later
round overturned an earlier claim; the fact given is the current one), open (not settled: medium or low confidence,
inferred, or unread). A source like r58_open §7 is section 7 of archive/r58_open.md. Programs: the game means
/Morrowind.Original.exe (unpatched) unless /Morrowind.exe (the Code Patch build) is named; the CS is /TES Construction
Set.exe. Open questions are gathered in OPEN.md.

Confidence letters inside a fact (H, M, L) are the reading notes' own; r40_mcp_b's basis letters are D (both builds
decompiled and compared), C (the patch's added routine and its callers read), N (an earlier note read it), I
(inferred only, body not read); r40_mcp_c's B is a byte-level read.

## 1. The programs and the byte comparison

### 1.1 Which program is patched
- `/Morrowind.exe` in the Ghidra project (TES CS) is the Code Patch 2.5 beta build, not the unpatched game. Evidence:
  a block of small added routines at 0x736200-0x736fff and another at 0x7457b0-0x745ff8, a Code Patch string
  ("...exported with MCP 2.5"), and NOP padding after patched calls. [settled; r33 "What happened", r40_mcp_a intro]
- Static imported the untouched copy the Code Patch keeps (`D:/Morrowind/Morrowind.Original.exe`) as
  `/Morrowind.Original.exe`. It is the unpatched game; read behaviour there. [settled; r33 "What happened"]
- `/Morrowind.exe` keeps the project's names (397 functions at r33, `names.tsv`). Its addresses match the original's
  except inside the changed ranges, so a name found there can be looked up at the same address in the original; any
  finding inside a changed function must be checked against the original. METHOD.md says so. [settled; r33 "What
  happened", r43_script (names note)]
- Rounds r1-r32 read `/Morrowind.exe` as the unpatched game. Their findings inside changed code were rechecked in
  r33-r35 and r37; the corrections are given under each fix below (fixes 20, 73, 74, 134, 138, 164, 174, the moved
  reference id). [settled; r33 "Checked against the original", r34, r35]
- On Static's disk the two programs are `Decomp/MW/Morrowind.Original.exe` (unpatched) and `Decomp/Morrowind.exe`
  (patched); later notes also name the patched exe `/CS-Ghidra/Morrowind.exe`. [settled; r40_mcp_d intro, r52_misc §3,
  r58_open §1]
- The MWSE / IDA programs under /MW carry the Code Patch's cave labels at 0x736200 and 0x745900 on zero bytes: those
  labels describe a Code Patch build's layout and cannot be checked directly against the project's bytes. [settled;
  r47_review]

### 1.2 The byte comparison
- First comparison (r33, the two Ghidra images over 0x400000-0x7e5000): 648 changed ranges in 305 functions plus the
  two added blocks, written to [mcp_changed_functions.txt](mcp_changed_functions.txt) (start, end, bytes changed,
  name in the project). [corrected; r40_mcp_d intro over r33 "What happened"]
- Current count (r40_mcp_d, the two files on disk): same size, same section table; 15,035 bytes differ in 726 places,
  702 of them in code, the rest in data, imports and the header. Every one of the 307 functions in
  `mcp_changed_functions.txt` differs and no code outside them does, so the list is complete (r33 had counted 305
  functions and 648 ranges). [corrected; r40_mcp_d intro over r33 "What happened"]
- The function-by-function pass split the list in two: the first half (154 ranges, 0x4012d8-0x536520, r40_mcp_a) and
  the second half (158 functions, 0x52e200-0x725de0, r40_mcp_b). Of r40_mcp_b's 158 rows, 35 were read at medium or
  high confidence (D/C/N), 35 more read at low confidence, and 88 only inferred (I); r40_mcp_c then read 22 of the 88
  byte by byte, and r40_mcp_d compared the rest of the gameplay ones. [settled; r40_mcp_a intro, r40_mcp_b "How far
  each row can be trusted", r40_mcp_c intro, r40_mcp_d]
- The menus and the spellmaker (about 65 functions) were compared but not read one by one; nothing in the Preview or
  Play needs them. A script, `mcp_function_diff.py`, prints both versions of each changed place of any function.
  [settled; r40_mcp_d "The gameplay functions"]
- 0x4ad400 differs in bytes but not in behaviour (rewritten, same behaviour). [open (M); r40_mcp_a intro, r40_mcp_a Z]
- Ghidra's function extent can be shorter than the changed range: r40_mcp_c found no change inside the Ghidra extent
  of 0x600180 (80 B), 0x615520 (153 B), 0x5a7750 (42 B) and 0x627350 (52 B), 0x54d330 (65 B), 0x567990 (18 B); r40_mcp_d's
  file comparison shows every listed function differs, so those changes lie outside the extent Ghidra gives (for
  0x54d330, 0x567990 and 0x627350 r40_mcp_d read them: §9). [corrected; r40_mcp_d intro over r40_mcp_c "Read rows"]

### 1.3 The Code Patch's own material
- Static supplied the Code Patch 2.4 and 2.5 beta 19 (with its Python version) and a GMST reference (an index of the
  game's GMST table by category). The Code Patch's readme forbids redistributing its program or patch files without
  its author's permission, and its patch files are encoded: nothing from either is in the repository. Its fix
  descriptions were read as a list of the unpatched game's bugs. [settled; r32 intro]
- The fixes are named by the Code Patch's own numbers ("fix 164"); fix names follow the readme's catalogue,
  paraphrased. [settled; r32 intro, r40_mcp_a intro]
- From the patch's descriptions (not read in code): the unpatched game crashes on `Random` with a multiple of 256
  (fix 141; see §3.1 for what the code shows); `SetAngle` on U, V or W is an axis only the patch adds (fix 143); land
  higher than 32767 units is a problem in the unpatched game (fix 189). [open (M); r32 "Done"]
- Exe defaults of the movement and greeting GMSTs (used where no plugin sets them): walk 150 / 300, run 1.5, athletics
  1.5, encumbrance 0.75, sneak 0.5, maximum fly 300; greeting distance multiplier 10, greeting time 3. [settled;
  r32 "Done", r9 §1, r8]

Sources: [r32](archive/r32.md), [r33](archive/r33.md), [r34](archive/r34.md), [r35](archive/r35.md),
[r40_mcp_a](archive/r40_mcp_a.md), [r40_mcp_b](archive/r40_mcp_b.md), [r40_mcp_c](archive/r40_mcp_c.md),
[r40_mcp_d](archive/r40_mcp_d.md), [r43_script](archive/r43_script.md), [r47_review](archive/r47_review.md),
[r52_misc](archive/r52_misc.md), [r58_open](archive/r58_open.md), [r9](archive/r9.md), [r8](archive/r8.md),
[mcp_changed_functions.txt](mcp_changed_functions.txt)

## 2. How the patch edits code, and its added code

### 2.1 Kinds of edit
- Four kinds: (a) a conditional jump made unconditional or NOP'ed (a test skipped); (b) a call retargeted into the
  added blocks, to small wrappers that make the old call plus a condition; (c) a constant or table index changed;
  (d) a few routines rewritten in place. Each fix is therefore a small, separable switch, which suits a per-fix
  toggle. [settled; r40_mcp_a intro]
- The patch also plants new code in padding or data holes inside the original ranges (0x4012d8, 0x41c774, 0x4ff5f4,
  0x50e588, 0x402b42, 0x403b14, 0x46fd6d, 0x59e0b1, 0x61be04, 0x592db0) and relocates a body (0x5a2f00 to 0x5a2f10);
  those have callers in the same ranges. [settled; r40_mcp_c "Cave stubs with no callers", r40_mcp_a A-D]
- App (as of r40): the Preview has a Code Patch switch per modelled fix, under Preview > Code Patch
  (`19_wg_codepatch.js`). [settled; r40_mcp_a, OPEN.md]

### 2.2 The two added blocks
- Block 1: 0x736200-0x736fff (3584 bytes). Block 2: 0x7457b0-0x745ff8 (2121 bytes; r33 gives its start as 0x7457b0,
  r40_mcp_a as 0x745800). Each holds dozens of small stubs (Ghidra lists them as functions) reached by a call or jump
  the patch plants in a function; a stub's role is the fix of that function. [settled; r40_mcp_b "How far", r33]
- Stubs with no callers in Ghidra (e.g. 0x736680, 0x7366b8, 0x7366e8, 0x736ae0-0x736b10, 0x736b40, 0x736ba8,
  0x736e00, 0x736e48, 0x736ec0, 0x736ee0, 0x745ae8, 0x745b78, 0x745dc0, 0x745e70, 0x745f00, 0x745f50, 0x7451c0 and the
  larger 0x745030-0x745550 routines) are entered by patched jumps Ghidra did not turn into references. Several are
  placed by the first-half reads (0x736680, 0x7366b8, 0x736ae0-0x736b10, 0x736ba8 fix 6/10; 0x745b78 fix 132;
  0x745dc0 fix 103; 0x745f00 / 0x745f50 fix 9); none of r40_mcp_c's 22 functions jumps into either block, so the rest
  stay unlinked. [open (M); r40_mcp_b "How far", r40_mcp_c "Cave stubs with no callers"]

### 2.3 Stub index
What each placed stub does and where it is called from (both halves). Details are under the fix.

| Stub | Called from | What it does | Fix | Conf. |
|---|---|---|---|---|
| 0x736200 | 0x611d50 (texture load) | if a size field is within a limit, shows a message via 0x5f90c0, then the imported call | 127 | L |
| 0x7362e0 | 0x56f4d0 | sets flag 0x7de9b8, runs 0x564f60, clears the flag | 132/143? | L |
| 0x7362f8 | 0x6aef90 | tail jump to a virtual slot +0x118 | 11 | M |
| 0x736300 | 0x48cfb0 | Createmaps: skips interiors when the console state is 4 | 36 | M |
| 0x736348 | ApplyHitFrameDamage 0x556f40 | byte add-with-carry test in the armor-slot pick | 150? | L |
| 0x736350 | 0x4a1760 | adds a reference to the container's animation | 98 | M |
| 0x736370 | 0x45cef0 | ends (state 7) every state-0 active spell whose caster is not the player | 37 | M |
| 0x7363c0 | MobileProjectile_Launch 0x572970 | normalizes the horizontal aim, rescales the rest | 30 | M |
| 0x736400 (+0x7364b0, 0x736510, 0x736540) | 0x6aeb80, 0x6aef90 | skinned-geometry render state by flag byte 0x77445b (bit 0 paper doll, bit 1 non-opaque material) | 11 | M |
| 0x7364e0 | 0x6b5640 | controller mode 2: clears a field, sends message 0x1c | 187? | L |
| 0x736570 | 0x45d460 | sets then restores a flag on the player's reference data | 125/46/118/160 | L-M |
| 0x73658c | 0x590d90, 0x5a46e0 | value curve x^3 x k1 + x x k2, rounded | 65? | L |
| 0x7365d0 | 0x519850 / 0x519110 | effect id 0x50 test | 18 | L |
| 0x7365e0 | calm handlers 0x461800, 0x4619e0 | StopCombat only when the calm test passes | 8 | M |
| 0x736600 | 0x6c2680 | render flag bit 1 from material alpha (1.0 or not) | 11 | M |
| 0x736628 | 0x5cd2a0 | render flag = 1 around the paper doll draw | 11 | M |
| 0x736640 | per frame | zeroes the 8 fortify totals at 0x78a420 | 6 | M-H |
| 0x736670 | 0x590d90 | tag AMMO read as WEAP, so the tooltip prints damage | 135 | H |
| 0x736680 / 0x7366b8 | restore / drain handlers | add the fortify total back | 6 | M-H |
| 0x7366d0 | active-effect apply | stores the original caster at +0x128 | 10 | M |
| 0x736760 | 0x617b20, 0x627350 | base value of a skill (virtual 0xd0, field +4) | 33 | M |
| 0x736770 | 0x519850 / 0x519110 | actor / vtable test, then 0x5f73d0 | 18 | L |
| 0x736818 | UnequipItem 0x496710 | UI refresh for the player only | 23 | M |
| 0x736ae0, 0x736af8, 0x736b10 | absorb handlers | target lookup: the stored original caster when the target is the reflector | 10 | M |
| 0x736ba8 | Fortify Attribute handler 0x462180 | adds to the fortify totals | 6 | M-H |
| 0x736be0, 0x736ed4 | 0x5ce130 | compute armor rating, refresh its text; sets force flag 0x7b6d04 | 85 | M |
| 0x736c00 | 0x40f610 | sets a 2^n texture / scale after a call, reads two option bits | ? | L |
| 0x736cb0 | 0x5620d0 | copies +0x5c to +0x22c, returns the reciprocal for /250 | ? | L |
| 0x736ce0 | GetFistMinDamage 0x54d160, GetFistMaxDamage 0x54d250 | x Strength x 0.25 x 0.1, rounded | 40 | H |
| 0x736d00, 0x736d14 | 0x5ec250 | layout-scale float formulas | 94? | L |
| 0x736d60, 0x736d88 | ChooseCombatAction 0x538f00 | potion gap: ready test and stamp | 24 | H |
| 0x736da0 | 0x5386b0 | extra restore-item tries when magicka is low | 24 | M |
| 0x736dd8 | 0x49ac30 | spell deselection only for the selected item | 47 | M |
| 0x736ef3 | 0x5fb660 | stores a constant pointer, returns | 136? | L |
| 0x736f40 | 0x709710 | normalizes three axis vectors | 29? | L |
| 0x736f80 | 0x6c1b00 | remaps animation states for cycle type 0x30000, sends a message | 76/132? | L |
| 0x736fd4 | EquipItem 0x4958b0 | on-use rings not counted | 66 | M |
| 0x7457b0 | 0x590d90 | adds a tooltip row (string index 0xffff80b4) | ? | L |
| 0x745900 | 0x526f30 (0x527004) | two vtable calls then 0x4a7ec0: the race weight divisor | 73 | H |
| 0x745950 | 0x5b4d70 | float x constant, rounded, at least 1 | ? (barter) | L |
| 0x745970 | 0x5b7330 | calls 0x52afd0 with -50 | 68/170/77? | L |
| 0x745980 | RecomputeActorCapacity 0x527bc0 | 0.0 when the stat pointer is null | 124 | M |
| 0x745990 | 0x45c9b0 | fall-start field +0x22c = -3.4e38 | 79 | M |
| 0x7459a0, 0x745a10 | 0x568910 | stance / ready-magic handling; frees a held object | 71/76? | L |
| 0x7459e0 / 0x745c80 | 0x594c10 | sets a menu field from a global | ? | L |
| 0x745a30 | TestInfoConditions 0x4b0190 | service-refusal choice value | 84 | M |
| 0x745aa0 | 0x542570 | key state XOR flag 0x7d00c4 | 89/45? | L |
| 0x745ac0 | 0x4d9e10 | Argonian body parts: male variants | 88 | H |
| 0x745b00 | 0x59e120 | skip a cursor reposition when bit 0 of 0x774469 is set | 153 | M |
| 0x745b10 | 0x60ee80 | (rand % 41 + 60) percent x constants, clamped | 38/103? | L |
| 0x745b78 | PlayGroup / LoopGroup | the request on all three slots (`patchPlayGroup` in MWSE's names) | 132 | H |
| 0x745c58 | 0x5d46b0 | builds a menu item, sub-type 0xe | ? | L |
| 0x745d60 | 0x5ffcf0 | two layout offsets from the window controller, two -1.0 fields | ? | L |
| 0x745da0 | 0x5a5430, 0x5cc720 | message helper with default arguments | 105/58? | L |
| 0x745dc0 | PlaySound(3D)VP 0x506082, 0x5060fa | volume from the byte pair | 103 | H |
| 0x745de0 | 0x48b000 / 0x48c0d0 | skips the lower-weapon request when the weapon controller is pending | 76 | L-M |
| 0x745e24 | 0x542e60 | distance x a world-controller field (+0xec) | 89/130/133? | L |
| 0x745e30 | 0x60d580 | compares a name against the 12 month-name settings | 4 | M |
| 0x745e90 / 0x745eb0, 0x745ee0, 0x745ef0 | 0x465c40, 0x465de0 | body-part caches: gauntlet, then bracer, then glove | 157 | M-H |
| 0x745f00, 0x745f50 | 0x460720 | Fortify Attribute as ability: magnitude x duration | 9 | L-M |
| 0x745f70 | 0x48c720 | clears the water sound pointer after delete | 183/116 | M |
| 0x745f90 | 0x5b7040, 0x5cb530, 0x4e9610 | refresh the inventory menu when the open container matches | 23 | L |
| 0x745fc0 | TryCastSelfSpell 0x54a670 | starts an enchantment's recharge after an NPC casts it | 134 | M |
| 0x745fe0 | 0x52c010, 0x5b4d70 | hostile-and-unaware test (+0x34 bit 2, then 0x55d900) | 15 / 23 | M / L |

[open (mixed, per the Conf. column); r40_mcp_b "The two added-code blocks", r40_mcp_a A-D, r48_combat_stats, r58_open §1, r47_mwse_ida]

Sources: [r33](archive/r33.md), [r40_mcp_a](archive/r40_mcp_a.md), [r40_mcp_b](archive/r40_mcp_b.md),
[r40_mcp_c](archive/r40_mcp_c.md), [r47_mwse_ida](archive/r47_mwse_ida.md), [r48_combat_stats](archive/r48_combat_stats.md),
[r58_open](archive/r58_open.md)

## 3. Scripts: the compiled-script reader and the commands

### 3.1 Fix 141, the expression reader
- Changed: the infix-to-postfix converter 0x478620 (binary mode), the operand copy 0x478e90, and the condition
  evaluator 0x4ffcc0 (its operand-width table and tag test). [settled; r40_mcp_a A, r37 §2]
- Unpatched: every function token in a compiled expression is read with one fixed width (3 bytes) and `Random` has a
  one-byte argument. Patched: the width depends on the function: tokens 0x100a-0x100f (the position and angle
  functions) copy 4 bytes, 0x1021 (`Random`) copies 5 (a 2-byte argument), all others 3; 0x4ffcc0's operand-class
  table bytes are remapped to match. [open (M); r40_mcp_a A, r37 §2]
- The game compiles dialogue results and the console itself through the same converter 0x478620 in its text mode;
  every change the patch makes is in the binary mode, used only by the run-time condition evaluator 0x4ffcc0. So a
  result compiles the same in both builds; the fix changes how a compiled `if` / `while` / `set` expression is read
  back when it runs, for CS scripts and results alike. [settled; r37 §2]
- Unpatched, the tag letters the reader scans are 0x41-0x54, the patch notes' "65 to 84": some tags / lengths in that
  range are mis-scanned. Letters that start a tag with a short length byte after them: A B C D F G L M O R S T; X
  starts a function; s, l, f a local. [open (M) for the 65-84 link, settled for the letters; r37 §2, r40_mcp_a A,
  r58_open §30]
- What the unpatched game does with `Random` (read later, settles r37's question): the CS writes Random's maximum in
  two bytes (CS 0x55ff50); the condition reader (0x4ffcc0; tables 0x500298, 0x5002f4, 0x50034c) copies one as a number
  and takes the other as text, so under 256 that byte is 0 and ends the expression: in `if` / `while` what follows
  `Random N` is lost, the comparison included, and the test is true when the roll is not 0 (H). With Random last
  (`if ( 50 > Random 100 )`) the comparison is kept (M). `set` reads the number whole (0x479903) but also stops at the
  first zero byte (0x47912b-0x479164), so an operator after it is likely lost too (M). A maximum that is a multiple of
  256 reads as 0 in a condition (M: a division by zero; the patch notes call it a crash). [settled for conditions;
  r58_open §30 over r37 §2]
- The 34th local's index byte (0x22) is refused (the compiler's WARNING_LOCALVAR34). [settled; r37 §2, r32 "Done"]
- App (as of r37): Script Edit (`check.rs` `game_bugs`) warns on `Random` with a multiple of 256, gives an info on a
  set of the 65th-84th local of its type to an expression naming a global or object id, and runs these notes on
  dialogue results too (`result_game_bugs`); an expression whose compiled text is 65-84 bytes is not flagged (it needs
  the compiled length per line). [settled; r32 "Done", r37 §2]

### 3.2 Fix 154, script data; fix 97, initializing data
- Fix 154 is in 0x4ff600 (second range), `ReloadScriptHeader` 0x4ff9d0 and a new helper in padding at 0x4ff5f4.
  Unpatched, the compiled script buffer is used exactly as long as stored and reads can run past its end. Patched, the
  loaded buffer's base is returned as `[script+0x240] + 4`, leaving 4 spare zero bytes after the data. Results never
  load that way. [settled; r40_mcp_a A, r37 §2]
- Fix 97 changes 0x4fdb00 (bind operands), 0x4fe910 (operand skipper) and 0x500510 (statement operand reader).
  Unpatched, the parse pointer is a single global (0x7cebb0) advanced by `base - ESI`; the operand skip for opcode
  classes advances 3, or reads a signed byte without +1; reading id operands leaves the cursor short. Patched: a second
  global (0x7cebb8) holds the length, the short operand class advances by 2 (not 3), the length-prefixed class by one
  more, and 0x500510 moves the cursor past an id operand. A loader bug (wrong opcodes found inside ids), no gameplay.
  r37 read the 0x500510 change but tied it to no fix. [open (M); r40_mcp_a A, r37 §2]

### 3.3 Fix 164, reading a global script's variable
- The `script.var` read in the expression evaluator 0x4790e0 (three sites 0x4797b1, 0x4797cf, 0x4797ea). Unpatched,
  each pushes 1 ("use the running block"): the read gives the READING script's own local of that type and number.
  Patched, they pass 0 and read the named script's block (script +0x5c / +0x60 / +0x64), global or not. [corrected;
  r33 "Checked" over r32 "Checked in Ghidra" (which read the patched exe and found the evaluator reading the target's
  live value)]
- The readers called are `GUESS_ReadLocal{Short,Long,Float}Variable` 0x4ffb90 / 0x4ffc00 / 0x4ffc70; a global script
  run with no reference (`RunGlobalScriptList` 0x40fbe0 passes none) keeps its live locals in that block
  (`ExecuteScriptStatements` 0x5028a0 points its variable block at script +0x5c); the operand resolver 0x478e90 copies
  the 'M' operand's stored name and marks it 4 bytes long. [settled; r32 "Checked in Ghidra"]
- Where the unpatched game loses the value (r32's open question) is settled: it reads the reader's own local. [settled;
  r33, r40_mcp_a A, r58_open §30]
- App (as of r33): the Preview gives the reader's own local in that place (0 if none); Script Edit's info says so; a
  write is not flagged. [settled; r33, r32 "Done"]

### 3.4 Fix 188, voice dialogue script error
- Changed: `InitWorldGlobals` 0x40e920, `RunInfoResultScript` 0x4b1e40, and a new stub 0x50e588. Unpatched, one
  0x70-byte scratch script object (world +0x54) is shared by every "Dialogue CompileAndRun" compile. Patched, the
  object is 0xe0 bytes (two script objects); 0x50e588 picks the second (object +0x70) while a flag at 0x7cec14 says a
  result script is already running, so a result script that starts voice dialogue with a script no longer overwrites
  it. [settled; r40_mcp_a A]

### 3.5 Fix 138, CellChanged
- Unpatched, the cell-changed flag is set at the teleport and cleared at the end of the script loop, so a script in the
  destination cell can miss it when a script of the same kind (global or local) moved the player. 0x41c774 is padding
  in the unpatched game: the frame-start copy r12 described is the patch's own code. [corrected; r35 over r12 row 30]
- Patched (`RunMainFrame` 0x41aaf0, two sites; 0x41c774 new; `RunObjectScripts` 0x48ac30): the frame start copies the
  player-cell-changed byte to 0x776d11, and the end-of-loop clear (`[player+0xa8] = 0`) runs only if that copy was 0,
  so a change made mid-loop is seen next frame. [settled; r40_mcp_a A, r35]
- App (as of r35): the Preview sets CellChanged 1 on a script's first run in a cell and does not move the player by
  script; unchanged. [settled; r35]

### 3.6 The script commands the patch changed
- In the opcode dispatcher `DispatchScriptFunctionOpcode` 0x505770 (jump table 0x50d648, one entry per opcode
  0x1000 + n; 855 changed bytes in 34 ranges) only these cases changed: PlaySound, PlaySound3D, PlaySoundVP,
  PlaySound3DVP, Position, PositionCell, MoveWorld, GetAngle, SetAngle, PlayGroup, LoopGroup, GetWaterLevel,
  GetWeaponType, RaiseRank, LowerRank, PCLowerRank, AddItem, AIActivate, GetSpellEffects, GetEffect, RemoveEffects,
  Cast, GetLevel, CellUpdate's case and one unnamed entry. Every other command's case is the unpatched game.
  [settled; r34 "The script command cases", r40_mcp_a A]
- Fix numbers by command: Position / PositionCell 125, GetWaterLevel 83, GetWeaponType 158, GetLevel 120, Raise /
  LowerRank 173, AIActivate 165, GetSpellEffects 161, GetEffect / RemoveEffects 177, PlayGroup / LoopGroup 132,
  PlaySound / PlaySound3D 95, PlaySoundVP / PlaySound3DVP 103, GetAngle / SetAngle 143, MoveWorld 175, AddItem 174.
  [open (M); r34, r40_mcp_a A]
- **MoveWorld Z (fix 175)**, case 0x506826 (0x5067da): unpatched, z += speed + frame time every frame (`FADD`; the
  patch has `FMUL`); X and Y move per second. [settled; r34, r43_script]
- **GetAngle / SetAngle (fix 143)**: GetAngle 0x506dd2 reads the reference's own rotation for every object
  (`FUN_004e58f0`, times 57.29578); an NPC or creature turns through its actor data, so it gives the starting angle.
  The patch calls 0x4e5970 at 0x506de6 / 0x506e79 (the actor's real rotation). SetAngle's own change (0x506e55-0x506eca)
  was not compared. [settled for GetAngle; r34, r40_mcp_a A, r43_script]
- **PlaySoundVP / PlaySound3DVP (fix 103)**, 0x50605c: the unpatched game uses the pitch operand (second float,
  0x7cea4c) and a settings-derived volume; the volume operand is never read. The patch calls 0x745dc0 at 0x506082 /
  0x5060fa for a volume computed from the byte pair. [settled; r37, r43_script, r40_mcp_a A]
- **PlayGroup / LoopGroup (fix 132)**, cases 0x507166 / 0x5071bf: the unpatched game makes one animation request, on
  its first slot (the lower body, slot byte 0x7a91c0); the patch replaces that call (0x5071b5 / 0x507213) with its
  routine 0x745b78, which asks on all three slots. r29 had read the patched routine. [corrected; r37 §1 over r29]
- **AddItem (fix 174)**, 0x508b54: the unpatched game adds the LEVI itself, with no branch; the patch resolves the list
  (a LEVI branch after the add, 0x508b97; calls 0x49a190 / 0x40ff20 / 0x632270 around 0x508bb2-0x508be4, fix 174 or
  160, L). [corrected; r33 over r12 row 33 (which said the game resolves it); r43_script, r40_mcp_a A]
- **StopSound / PlaySound (fix 95)**: unpatched StopSound (0x505f6b, 0x48c0d0) goes through three lists: lights'
  sounds (same reference and sound), loops and record sounds (same reference and sound, lip sync reset), voices and
  one-shots (same reference, whatever sound is named), so every voice and one-shot on the reference stops; with no
  reference it stops only sounds that have none. SayDone is true when the actor's voice position field is -1: only a
  voice sets it, but any sound on the actor ending or being removed resets it. Torch loops: not shown from the code.
  [settled; r37 §1, r58_open §25, r46_todo]
- **GetSpellEffects (fix 161)**, 0x50bf72: unpatched, only a spell record, and only effects in force whose source is a
  spell; the patch drops both tests, so enchantments count. [settled; r37 §1]
- **RaiseRank / LowerRank (fix 173)**: the same cap and floor in both builds; the unpatched game changes the rank
  byte in the base NPC record and marks only the reference changed, so the change is not saved. [settled; r37 §1,
  r52_followups §5]
- **AIActivate (fix 165)**: the second argument is a repeat flag; the patch makes it a swap flag. [settled; r37 §1]
- **GetWaterLevel (fix 83)**: an interior's stored water height, 0 otherwise; the patch calls 0x51d760 instead of
  0x4e28b0 at 0x507986. [settled (unpatched), open (M) for the patch's call; r37 §1, r40_mcp_a A]
- **GetWeaponType (fix 158)**: the byte at record +0x5c for weapons, lockpicks and probes alike; what a lockpick holds
  there was not read (the patch's description: 0 for a lockpick or probe is wrong unpatched). [open (M); r37 §1, r32]
- **GetLevel (fix 120)**: the actor's level only; the patch adds a lock level. [settled; r37 §1]
- **GetEffect / RemoveEffects (fix 177)**: compare the argument at full width against a 16-bit field (the patch masks
  it, at 0x50cd14 / 0x50cd31); no failing case found. [settled; r37 §1, r40_mcp_a A]
- **Position / PositionCell (fix 125)**: the patch adds starting the moved actor's script and a collision update.
  [settled; r37 §1]
- **Cast**, 0x50c2a7: a helper call where the patch reads the same field; the caster and target rules of r30 are the
  game's. [settled; r34]
- **Equip (fix 166/180)**: at 0x50b3a6 the patch calls 0x54a168 instead of 0x52c770; in the equip function 0x4658f0
  (0x465a41) a guarded branch's JZ becomes JMP. [open (L); r40_mcp_a A, C]
- **PlaceAtPC in third person and Drop (fix 46, with 125/118/160)**: 0x45d460 calls 0x736570, which sets then
  restores a flag on the player's reference data; 0x45d7a0 changes; 0x4664c0 inserts a call to 0x45d950, 0x466760 a
  call to 0x52c990. Unpatched: a drop from the inventory view lands in the wrong position; patched: position from the
  actor's feet and encumbrance recomputed after RemoveItem / Drop. [open (L-M); r40_mcp_a D, r32 "Open"]

### 3.7 Console and the frame
- The Code Patch's own console command: in `ExecuteScriptStatements` 0x5028a0 (6 ranges, the console's part) one
  debug toggle (flag 0x400 of a world word) is replaced by a new command that flips bit 0 of byte 0x78a450 and prints
  On / Off: the Keep Replaced Refs switch. The ToggleWater case is rewritten to flip a byte of its own object (read,
  intent not checked). r37 found the 0x5028a0 changes only in the console's ToggleWater and ToggleCollisionBoxes.
  [open (M); r40_mcp_a A, r37 §2]
- In the unpatched game there is no Keep Replaced Refs behaviour: the bytes at 0x78a448-0x78a45f are the strings
  "s' list!" / "Invalid REFR..."; a replacement reference overwrites in place and is never kept as a second copy.
  [settled; r44_cells]
- Fix 36 (Createmaps), 0x48cfb0 with cave 0x736300: unpatched iterates all cells; patched skips the cells for which
  0x4e22f0 is true (interiors) when the console state is 4. [open (M); r40_mcp_a D]
- Global script list (r12): the patch's change at 0x40fa6c is in the lookup before the append (0x40fa30), which it
  routes through its own code; append (0x40fa80) and removal (0x40fb00) are unchanged. [settled; r34]
- `RunMainFrame` 0x41aaf0: the patch adds a call of its own at the start; the frame order r12 read is unchanged; at
  0x41b26e a JMP skips a block (fix not determined). [settled; r34, r40_mcp_a Z]
- `RunObjectScripts` 0x48ac30 and the frame / script loops 0x40f610: small changes (0x40f633: a call to 0x4065e0 goes
  to cave 0x736c00, which sets a 2^n texture / scale after the call and reads two option bits; likely a UI / scale
  option). [open (L); r33 "Still to recheck", r40_mcp_a Z]

Sources: [r12](archive/r12.md), [r29](archive/r29.md), [r32](archive/r32.md), [r33](archive/r33.md),
[r34](archive/r34.md), [r35](archive/r35.md), [r37](archive/r37.md), [r40_mcp_a](archive/r40_mcp_a.md),
[r43_script](archive/r43_script.md), [r44_cells](archive/r44_cells.md), [r46_todo](archive/r46_todo.md),
[r52_followups](archive/r52_followups.md), [r58_open](archive/r58_open.md)

## 4. Magic

- **Fix 20, spell magnitude** (`ApplyActorStatEffect` 0x518460, both sites 0x51870c and 0x518c7d): unpatched,
  magnitude = min + trunc(rand / 32767 x (max - min)), so the maximum comes on 1 draw in 32768; patched, + 1 on the
  span (min + trunc(rand / 32767 x (max - min + 1))), so the maximum is reached flat. r31 had explained the fix as a
  saving throw shaving a fraction: it is the roll itself; the saving throw's effect stands as r31 read it (the resist
  roll is unpatched). App (as of r33): `castSpell` uses the unpatched roll (`draw` 0..32767). [corrected; r33 over
  r31; r40_mcp_a B]
- **Unchanged by the patch** (read in the original's bytes, or no change near): the resist roll `FUN_00517e40`; the
  effect handler table 0x7884b0 and the resist slots each handler passes (the Fortify Attribute handler's only change
  is a called helper); the effect flags table 0x747d88 for effects 7, 8, 17, 79, 31, 93 (only effect 57's entry
  differs). [settled; r33 "Checked"]
- Handler bytes the patch does change (so a read in `/Morrowind.exe` would differ): the block 0x460720-0x460e70 (90
  bytes: Weakness to Normal Weapons, Disintegrate, Invisibility, Chameleon, Sanctuary region) and 0x462530-0x462e00
  (127: Fortify Fatigue / Skill / Max Magicka, Absorb), Frost Damage 0x45ffe0 (12), Dispel 0x461cc0 (16), Cure Poison
  0x461ec0 (8), the summon / bound helpers 0x4664c0 / 0x466760 (44 / 25), the updater 0x518460 (21),
  `ApplySpellEffectsToTarget` 0x516d90 (8); the player controller 0x568910 (107). Unchanged or nearly: the jump
  0x541ca0, movement integration 0x53e270, the fall 0x5295d0, the cure / dispel remover 0x4556c0 (3 bytes). [settled;
  r45_magic]
- 0x516d90's changes at 0x516f50 / 0x517109 are two helper calls the patch routes through its own code. [settled;
  r35]
- **Fix 192, spell area hits** (`GUESS_CollectActorsInRadius` 0x5702b0, at 0x570341): unpatched, an actor in the area
  must also pass `FUN_00527580` (not knocked down or incapacitated) besides the states 0x12 / 0x13; the patch drops
  that test, so knocked-down actors are hit. [settled; r35, r40_mcp_b]
- **Fix 6, restore and drain attributes** (0x455290 active-effect loop, 0x462180 Fortify Attribute handler, 0x45ffe0
  and 0x461ec0 restore / drain handlers; added 0x736640, 0x736680, 0x7366b8, 0x736ba8): unpatched, restore stops at
  the base value and fortify is not counted. Patched, a table of 8 per-attribute "fortify so far" totals (0x78a420) is
  zeroed each frame (0x736640), filled by the Fortify handler (0x736ba8, unless the effect is the 0x749408 kind with a
  flag) and added back by the restore / drain handlers (0x736680): restore reaches base + fortify, and a drain that
  ends restores the fortified value. [open (M-H); r40_mcp_a B, r32 "Open"]
- **Fix 10, reflected spells** (the absorb handlers 0x462530 with 19 call sites; 0x516d90 at 0x516f50; active-spell
  alloc 0x454a60 + 0x4545b0, 0x128 -> 0x12c bytes; constructors 0x5122c0 and 0x512190 clear 10 dwords, not 8; added
  0x7366d0, 0x736ae0, 0x736af8, 0x736b10): unpatched, a reflected absorb resolves its target as the caster itself, so
  nothing happens to the reflector. Patched, the active effect carries the original caster at +0x128 (stored at apply,
  0x7366d0) and the absorb handlers' target lookup uses it when the target is the reflector. [open (M); r40_mcp_a B]
- **Fix 9, vampire stats** (Fortify Attribute as ability; 0x460720, 3 sites wrapping the calls to 0x518460 with
  0x745f00 / 0x745f50, which save the effect's magnitude pair and duration at 0x774968, multiply by the duration (1 if
  0) and restore): unpatched, a constant-effect Fortify Attribute applies its raw min / max; patched, ability and spell
  give the same stat change (no double count on becoming a vampire). [open (L-M); r40_mcp_a B]
- **Fix 8, calm spells** (the two calm handlers 0x461800 and 0x4619e0, which call StopCombat 0x558720): unpatched,
  each frame the calm effect calls StopCombat(actor, 1) unconditionally; patched, through 0x7365e0, only when a
  handler value equals field +0xc of the effect (the calm test). [open (M; fix H, exact test L); r40_mcp_a B,
  r47_mwse_ida]
- **Fix 21, Dispel** (handler 0x461cc0, 0x4556c0): unpatched, the dispel stays in the list after it succeeds and its
  removal is queued (0x512940); patched, the effect's state byte is set to 6 (removed) and the global 0x7c830c cleared
  at once, and 0x4556c0 calls 0x68fd60 (remove now) instead of 0x512940 (queue). [open (M-H); r40_mcp_a B]
- **Fix 194, magic effect retirement** (0x4556c0; 0x516d90 at 0x517109; 0x68fd60): unpatched, a replaced spell stays
  in the list one more frame and a dispelled summoner's spells are left to expire; patched, both removal calls go to
  0x68fd60, which also calls UpdateActiveSpell(null) so the active-spell record retires at once. [open (M); r40_mcp_a
  B, r40_mcp_b]
- **Fix 25, Blind** (a handler in 0x461490-0x461800, byte change at 0x4615e8): unpatched, the penalty is negated before
  it is applied (net: an attack bonus for the player); the patch removes the NEG (two NOPs). [open (M); r40_mcp_a B]
- **Fix 124, creature magicka and fatigue** (`RecomputeActorCapacity` 0x527bc0 at 0x527bef, 0x527d4d; 0x52b970 at
  0x52bc62 and others; new 0x745980, which returns 0 when the stat block is empty): unpatched, on save / load or an
  attribute change a creature's maximum magicka and fatigue are recomputed with the NPC formula; patched, the NPC
  formula is skipped for a creature (type byte +0x228 = 0) and creature magicka scales with intelligence from its own
  value. The capacity formula itself (fEncumbranceStrMult 0x438 x Strength) is the same in both. [open (M-H);
  r40_mcp_a B, r34]
- Possibly also fix 124: 0x55a510 (actor step), after copying the 8 attributes, derives a stat from a vtable value x
  GMST 0x438; patched, if the second attribute is non-zero it sets stat +0x2e4 = value(+0x2c4) / attribute, skipping
  the GMST product. [open (L-M); r40_mcp_c, r40_mcp_d]
- **Fix 74, spell-casting fatigue** (0x514380 at 0x51546e / 0x515468): unpatched, fatigue = -(fFatigueSpellBase x
  fFatigueSpellMult x burden / capacity) x cost: the base MULTIPLIES; the patch adds the base (FMUL -> FADD, base +
  mult x ratio), the formula the settings suggest. App (as of r35): the Preview does not charge spell fatigue.
  [corrected; r35 over r16 §5; r40_mcp_a B]
- **Fix 18, Damage Fatigue exhausts NPCs** (0x519850; 0x519110 at 0x5193d5, 0x5194d0): unpatched, the stat modifier
  goes through the clamped setter 0x401030 with a multiplicative combine; patched, the unclamped setter 0x401040 and an
  additive combine, plus 0x7365d0 (effect id 0x50 test) and 0x736770 (actor / vtable test, then 0x5f73d0). [open (L);
  r40_mcp_a B]
- **Fix 37, delayed spell crash** (cell-leave cleanup 0x45cef0 at 0x45cf49; 0x4097c0, one JMP): unpatched, an actor
  casting when the player leaves the cell keeps its spell in the list; patched, 0x736370 sets every active spell in
  state 0 whose caster is not the player to state 7 (ended). [open (M); r40_mcp_a B]
- **Fix 79, Slowfall on companions** (0x45c9b0 at 0x45cb54): unpatched, a repositioned actor keeps its fall-start
  height; patched, cave 0x745990 sets the fall field (+0x22c) to -3.4e38 before the original call. [open (M);
  r40_mcp_a B]
- **Fix 99, Light spell** (`GUESS_SetLightRadiusFalloff` 0x562490, which MWSE names
  `MobileObject::setLightEffectFalloff`): unpatched, the light's attenuation has a linear term (1 / radius) x 3;
  patched, a quadratic term 10 / radius^2 (dimmer). Fix 99 or 27. [open (M); r40_mcp_b, r47_mwse_ida]
- **Fix 190, constant effects on NPCs after combat**: the end of combat (StopCombat 0x558720) calls 0x52d010 (at
  0x55888c), which walks the actor's equipped items and removes the effects of each constant-effect enchantment; it
  runs for every actor but (it seems) the player (M-L). The mirror 0x52cf40 adds them again, called from AddEnemy
  (0x530656) when the actor next enters combat; equip 0x4958b0 and unequip 0x496710 / 0x4968a1 handle them item by
  item. So NPCs and creatures carry their constant effects while peaceful, lose them when a fight ends and get them
  back at the next fight. The patch removes the one call. App (as of r37): the Preview keeps worn effects (the patched
  state). [settled; r37 §3, r39_settle, r40_mcp_b]
- **Fix 134, NPC enchant recharge** (`TryCastSelfSpell` 0x54a670): unpatched, the NPC calls `FUN_005264b0` before the
  cast animation; patched, that call is removed and after the cast cave 0x745fc0 starts the recharge when the source
  is an enchantment record (tag ENCH). [open (M); r40_mcp_b]
- **Fix 71, swift casting (the NPC half)** (`SheatheOrReadySpell` 0x54a180): unpatched, if the weapon-drawn flag
  (+0x10 bit 13) is set the NPC goes to state 9 (sheathe) and returns false, else to the ready-spell state 0xc;
  patched, that first branch is gone: an NPC with a drawn weapon goes straight to ready-spell. 0x568910 (the player
  controller; spell-ready flag +0x10 bit 14, hides a held shield or torch) calls caves 0x7459a0 (clears a field when
  the stance byte is 1) and 0x745a10 (frees a held object): fix 71 and 76 (L). [settled for 0x54a180; open (L) for
  0x568910; r40_mcp_b]

Sources: [r16](archive/r16.md), [r31](archive/r31.md), [r33](archive/r33.md), [r34](archive/r34.md),
[r35](archive/r35.md), [r37](archive/r37.md), [r39_settle](archive/r39_settle.md), [r40_mcp_a](archive/r40_mcp_a.md),
[r40_mcp_b](archive/r40_mcp_b.md), [r40_mcp_c](archive/r40_mcp_c.md), [r40_mcp_d](archive/r40_mcp_d.md),
[r45_magic](archive/r45_magic.md), [r47_mwse_ida](archive/r47_mwse_ida.md)

## 5. Actors, AI and combat

### 5.1 Movement
- **Fix 73, racial speed**: unpatched, the NPC walk has no race term: walk = (fMinWalkSpeed + Speed% of the span) x
  (1 - fEncumberedMoveEffect x burden ratio), then the sneak multiplier, clamped at 0 (0x526f70-0x527044). Patched
  (0x526f30 second range: the call at 0x527004 goes to cave 0x745900, two vtable calls then 0x4a7ec0), the walk is
  divided by the race weight (bytes `DE F9` at 0x527009). [corrected; r33 over r32 "Checked in Ghidra" and r16 §2
  (which read the patched divide as the game's)]
- The actor's scene scale is race weight x the reference's scale (0x524033: `FUN_004a7ec0` x vfunc +0x120, into
  `FUN_0051c1e0`), so a heavier race is drawn larger and its animation, with how far each step carries, scales with
  it; the patch divides to cancel that. The patch's own description: unpatched, heavier races move faster (Bosmer about
  95%, Orcs up to 135%). How the scaled animation and the walk combine was not traced (the net is the patch's word).
  App (as of r33): `77_wg_ai.js` `speeds` uses walk x race weight, the unpatched net. [open (M) for the net; settled
  for the reads; r32 "Checked in Ghidra", r33]
- **Fix 155, sneaking boots penalty** (0x526f30 first range: the boot-weight getter used by sneak): unpatched, looks
  only at worn clothing in slot 1 (shoes); patched, first worn armor in slot 5 (boots) via 0x496e60, then shoes via
  0x496e00. [settled; r40_mcp_a C]
- **Fix 186, falling creatures collision** (`GUESS_ClampActorToGround` 0x552a40): unpatched, the ground-check range
  comes from a default (0x7b1e1c) and the actor can fall until it meets ground; patched, for an actor with flag +0x08
  bit 13 (flying) the range is 128, plus signature / frame changes. [open (L); r40_mcp_b]
- **Fix 152, first-person swim** (`selectActorAnimIdle` 0x53ded0, `SelectMovementGroup` 0x53f2d0): unpatched, the
  swim idle (group 0x0d) and the swim / ready branches (flag 0x800 and the 0x30 block) need a virtual check (+0xac);
  patched, the check is dropped for the idle and for the first two movement blocks (the later two keep it). [open (L);
  r40_mcp_b]

### 5.2 Fights, allies and voice
- **Fix 179, followers defend at once** (`ComputeFightScoreAgainstTarget` 0x530a20 at 0x530ab9 / 0x530ac3): unpatched,
  the ally loop looks at the wrong actor (ECX instead of EDI) and calls "is ally in combat with target" with the wrong
  object; patched, EDI and the target's +0x80 list. The fight-score formula (iFightDistanceBase 0x49e,
  fFightDistanceMultiplier 0x49f, fFightDispMult 0x4a1, the werewolf bonus 0x4df, the guard rules) is the same in both
  builds; only the ally loop changed. [open (M) for the fix; settled for the formula; r40_mcp_a C, r34]
- **AddEnemy 0x530470 (0x530661), two readings of the same change**: (a) unpatched, AddEnemy adds an NPC (+0x228 == 1)
  only; patched, it skips only the player (type 2), so creatures and summons are added too (fix 179, M); (b)
  unpatched, the Attack voice line on combat start is said only by kind 1 (NPC); patched, by every kind except 2, so
  creatures speak (fix 119, H, decompiled). Which fix the branch belongs to, and whether it gates more than the voice
  line, is not settled. [open (M); r40_mcp_a C, r40_mcp_b]
- **Fix 119, creature voiceover**: `BeginAttackSwing` 0x5411c0: unpatched, the Attack line only when the attacker is
  kind 1 and the target is not a creature (kind != 0); patched, every attacker kind except 2, same target test.
  `ComputeGreetingScore` 0x530df0 (0x530dff): the first test, a byte of the actor at +0x228 that stopped the greeting
  when 0 (a creature), no longer stops it, so creatures get a greeting score. Kind byte +0x228: 0 creature, 1 NPC,
  2 player. [settled (the byte's meaning M); r40_mcp_b, r40_mcp_d, r40_mcp_a C, r39_ranged]
- The unpatched voice-line routine `sayDialogueVoice` 0x528f80 has no clock: a line is said only when none of the
  actor's temporary sounds is playing, its fatigue is not below 0, it is neither knocked down nor out, and (in a cell
  with water) its head is above it; how often is up to the callers (fight start, a blow taken, a swing, a cast, a
  crime seen, the idle step). [settled; r40_mcp_d, r52_dialogue §4]
- **Fix 15, stealing from a knocked-out NPC** (0x52c010 at 0x52c311): unpatched, the activation test refuses when the
  target's state byte (+0xdd) is 0x12 or 0x13 (knocked down / out) and "in combat"; patched, the state compare is
  replaced by cave 0x745fe0: refuse only if the target is hostile and unaware (+0x34 & 4 clear, then 0x55d900). [open
  (M); r40_mcp_a C]
- **Fix 149, safe dispose corpse** (death routine 0x523aa0, 2 sites): unpatched, tests actor flag bit 13 (0x2000);
  patched, 0x6000 (bits 13 and 14), so the actor counts as finished only when both death flags are set. [open (L-M);
  r40_mcp_a C]
- **Fix 96, weapon reach** (`GetAttackReach` 0x5584c0, 49 bytes): unpatched, a melee weapon reach of 1.0 or less
  returns 1.0, and fist reach is used when there is no weapon and no selected spell (+0x378 empty); patched, a reach
  below 1.0 is returned as is, and the fist case tests the action state (< 10) instead (the low part may be fix 71).
  Also 0x44efb0 (0x44f266, JZ -> JMP): a compare against the minimum reach 1.0 that clamps is skipped (L-M). [settled
  for 0x5584c0; r40_mcp_b, r40_mcp_a D, r39_ranged]
- **Fix 134, flee distance** (`UpdateFleeMovement` 0x549da0): unpatched, flee stops when the distance to the foe
  reaches a threshold built from a combat-distance setting (index 0x4b4), scaled by (index 0x501 + 1) for an airborne
  foe, compared to the attack reach, and capped at 1000 -> infinite; patched, the threshold is the single setting index
  0x502. [settled; r40_mcp_b]
- MWSE patches the random path-grid node pick at 0x549e76 (flee) and 0x5339d8 (wander) because the unpatched game
  crashes on a path grid with zero nodes. [settled; r47_review]
- **Fix 24, NPC potion use** (`ChooseCombatAction` 0x538f00; 0x5386b0): unpatched, an NPC below half health tries
  three restore items and drinks any ready potion on every call, with no gap. Patched, 0x5386b0 then jumps to cave
  0x736da0, which tries two more item kinds (0x51, 0x4c) when the other stat (+0x2c0, magicka) fraction is below the
  limit; and 0x736d60 / 0x736d88 add a gap between potions. [open (M) for 0x736da0; r40_mcp_b, r47_review]
- **The potion gap's clock (fix 24)**: the clock is the float at 0x7c6708, seconds the world has been simulated;
  `mainLoopBeforeInput` adds the frame time to it (0x40f6bb) just before the frame's magic. It is not the game clock
  (TimeScale plays no part) and an hour of rest does not move it (0x6350b0 never touches it). The stamp 0x736d88 rounds
  it to the nearest whole second and keeps 16 bits on the fight session (CombatSession +0x6); the ready test 0x736d60
  allows a drink when the two rounded values differ by 6 or more, unsigned. So a gap is more than 5 and up to 6
  seconds. The patch's own page: "potion drinking is now limited to once every 5-6 seconds game time". App (as of
  r58): `92_wg_combat.js` `POTION_GAP` (6 s) is right in unit; to match, stamp and compare `Math.round(clock)`.
  [corrected; r58_open §1 over r52_misc §3 and r40_mcp_b (a byte compare of whole seconds)]
- **Fix 191, NPC AI shield switch**: 0x52c460 (0x52c577), 0x52c770 (0x52c8fa), 0x52cb70 (0x52cb93): unpatched, the
  unequip / equip paths record the shield in +0x390 and clear 0x2000 on a 0x52cb70 branch; patched, the shield slot is
  no longer overwritten and one branch is jumped over, so a two-hander does not leave a ghost shield (M).
  `PickBestShield` 0x5379e0 (fix 191 or 142): for non-NPC actors it tests a flag at +0x30 of the equipped-weapon object,
  patched +0x34; the rest (Unarmored-skill threshold, best armor-rating shield) is the same (L). [open (M / L);
  r40_mcp_a C, r40_mcp_b]
- **Fix 150, shield hit location** (`ApplyHitFrameDamage` 0x556f40, 15 bytes): cave 0x736348 (an add-with-carry byte
  test) in the armor-slot choice; likely the shield-slot redistribution. [open (L); r40_mcp_b, r39_ranged]

### 5.3 Damage
- **Fix 74, the weapon damage's Strength term** (`ComputeSwingDamage` 0x556660, 14 bytes): unpatched, weapon damage x
  (0.5 + 0.01 x Strength); fDamageStrengthBase / Mult are read only by the tooltip; patched, x (fDamageStrengthBase +
  0.1 x fDamageStrengthMult x Strength), equal at default settings. [settled; r40_mcp_b, r38]
- Also fix 74 (L): in 0x4eb160 (0x4eb499) the additive Strength term, added before the later multipliers unpatched,
  is stored separately and added after them. [open (L); r40_mcp_a B]
- **Fix 40, Strength-based hand-to-hand** (in 0x54d0d0, `GetFistMinDamage` 0x54d160 / `GetFistMaxDamage` 0x54d250):
  unpatched, fist damage from skill only (trunc(0.5 x Hand to Hand) to trunc(Hand to Hand)); patched, each result goes
  through cave 0x736ce0, which multiplies by the raw current Strength float (+0x25c), then by 0.25 and 0.1 (0x746bb0,
  0x7475f4), and rounds: a factor of Strength / 40, exactly 1.0 at 40 (up to 2.5x at 100). The cave does not floor a
  negative Strength at 0 as the getter does. [settled; r40_mcp_b, r48_combat_stats, r38]
- **Fix 30, projectile aiming**: `MobileProjectile_Launch` 0x572970 calls cave 0x7363c0, which normalizes the
  horizontal aim components and rescales the rest (M). In `proceduralAnimation` 0x46e970, the four constants
  0.75 / 0.25 / 0.5 / 0.5 that split the ranged aim pitch over the spine (Spine1 x 0.75 about Z and x -0.25 about Y,
  Spine2 x 0.5 about Z and x -0.5 about Y, while a bow, crossbow or thrown group plays on the upper body) are all
  0.347 in the patched build. [corrected; r52_anim §5 over r40_mcp_a Z ("animation speed factors", fix not
  determined) and r47_mwse_ida (head-tracking easing)]
- 0x5590e0 (fire the held projectile, 1 byte), 0x5568f0 (weapon hit, 1 byte: a flag on the stack starts as 1, not 0),
  0x557840 (knock-down test, 2 bytes: one branch always taken, so what it skipped never runs), 0x550df0 (combat helper:
  one failed test goes on elsewhere in the function instead of leaving it): changed, fix not placed. [open (M);
  r40_mcp_d, r40_mcp_b, r39_ranged]

Sources: [r16](archive/r16.md), [r32](archive/r32.md), [r33](archive/r33.md), [r34](archive/r34.md),
[r38](archive/r38.md), [r39_ranged](archive/r39_ranged.md), [r40_mcp_a](archive/r40_mcp_a.md),
[r40_mcp_b](archive/r40_mcp_b.md), [r40_mcp_d](archive/r40_mcp_d.md), [r47_mwse_ida](archive/r47_mwse_ida.md),
[r47_review](archive/r47_review.md), [r48_combat_stats](archive/r48_combat_stats.md), [r52_anim](archive/r52_anim.md),
[r52_dialogue](archive/r52_dialogue.md), [r52_misc](archive/r52_misc.md), [r58_open](archive/r58_open.md)

## 6. AI packages and NPC behaviour (fix 134 and 165)

- **The NPC light pick** (0x524e40, at 0x524fba): unpatched, the first LIGH in the inventory, carriable or not (a type
  test only); patched, also needs Can Carry (+0x6c & 2). r30 §5 had read the patched rule; r32 had found it at odds
  with the patch's description (unpatched NPCs try to equip non-carry lights at night). App (as of r33): `npc.rs`
  `choose_kit` takes the first light (`WearDef.light`). [corrected; r33 over r30 §5 and r32 "Checked in Ghidra";
  r40_mcp_a C]
- 0x52c770 (light equip) and 0x525230 (4 call arguments) also change under fix 134. [open (L); r40_mcp_a C]
- **AIActivate update** (0x536480): unpatched, within 128 units the actor activates the target but the done flag is not
  set, so the package keeps running; patched, it activates (with a new extra argument), clears the package target
  (+0x50) and sets the done flag (+0x30), so the package ends. [settled (H in r40_mcp_a, M in r40_mcp_b); r40_mcp_a C,
  r40_mcp_b]
- **AIActivate start** (0x5363f0, fix 134 / 165): unpatched, the package start sets the state, stops combat and copies
  the target's stored position from the package (+0x50) into the actor when present, else the actor's own; patched, it
  always uses the actor's own position (0x55fe60) and calls actor vfunc 0x17c(0, 0); the +0x50 branch is gone. [open
  (M); r40_mcp_b, r40_mcp_a C]
- **0x5357e0, two readings**: r40_mcp_a: the follow / escort test (0x5359fe, 0x535a14) unpatched ends with "usable";
  patched, it returns the result of 0x527580 (not knocked down) through a stub at 0x535a14 (M). r40_mcp_b: the
  function is a 2-line setter (store the target when non-null) with the same decompile in both builds, 14 bytes
  differing only in encoding (L). [open (L-M); r40_mcp_a C, r40_mcp_b]
- **0x565090, the AI package event for mode 3** (fix 134, L): unpatched, the package-list advance always writes the
  package index to actor +0x104 and calls the current package's callback only if a flag test passes; patched, one flag
  compare (cl vs bl) before the callback is dropped, the exits move, and the actor is null-checked before the final
  +0x104 write. [open (L-M); r40_mcp_c, r40_mcp_d]
- **Fix 76, no weapon transition on unequip** (0x48b000 at 0x48b44c, 0x48b7b4; 0x48c0d0 at 0x48c1c3 and a rewritten
  block; 0x402730): unpatched, the lower-weapon animation request (0x4706a0 with -1) is made on every unequip / equip;
  patched, cave 0x745de0 skips it when the weapon controller has a pending state (+4 != 0). [open (L-M); r40_mcp_a C]
- **Fix 47, spell deselection** (0x499370 range 0x4993ce; 0x49ac30 at 0x49b007, cave 0x736dd8): unpatched, when an
  actor uses an item and the actor is the player, the player's selected spell is cleared; patched, the clear / update
  runs only if the used item is the selected one (+0x3c compare). [open (M); r40_mcp_a C]
- **Fix 195, skill experience modifier** (new stub 0x4012d8 in padding: sets the skill's category byte (+0xc) to 2,
  then jumps to 0x401290; 0x496eb0 returns category bits 11-12 as a value): unpatched, character creation sets the
  class's major / minor skills but each skill's modifier stays "misc" until a save and reload; patched, the category is
  read from the class bits (0-2) and applied at once. 0x54ccc0 (actor stats set-up) calls 0x4012d8 instead of
  0x401290. [open (M); r40_mcp_a C, r40_mcp_d, r52_rest_level]

Sources: [r30](archive/r30.md), [r32](archive/r32.md), [r33](archive/r33.md), [r40_mcp_a](archive/r40_mcp_a.md),
[r40_mcp_b](archive/r40_mcp_b.md), [r40_mcp_c](archive/r40_mcp_c.md), [r40_mcp_d](archive/r40_mcp_d.md),
[r52_rest_level](archive/r52_rest_level.md)

## 7. Equipment, inventory, services and dialogue

- **Fix 88, Argonian clothing** (0x4d9e10, 2 sites calling 0x745ac0): unpatched, the female / male body-part model is
  chosen by the female flag alone; patched, if the race name (vfunc +0x60) is "Argonian" the female flag is ignored
  (male variants). [settled; r40_mcp_a C]
- **The light-and-shield swap** `FUN_004958b0` (EquipItem): the patch makes two conditional jumps unconditional
  (0x495bb6, 0x495c54) and touches the ring and gauntlet (slot 6 / 9) searches: the gauntlet-and-bracer and ring fixes,
  not the light-replaces-shield rule, which stands as r30 read it. [settled; r34, r33]
- **Fix 157, gloves with bracers** (0x4958b0 at 0x495bb6, 0x495c54, 0x496264-0x49628c; 0x465c40 / 0x465de0 with
  caches 0x745ee0, 0x745ef0, 0x745e90 / 0x745eb0; 0x4658f0): unpatched, gloves and bracers remove each other and the
  visual picks one; patched, the remove-other branches are skipped for bracers, only the left gauntlet (armor type 6)
  conflicts, and the body-part builders try the gauntlet slot, then the bracer slot, then the glove. [open (M-H);
  r40_mcp_a C]
- **Fix 66, on-use ring extra slot** (0x4958b0 at 0x495a79, cave 0x736fd4): unpatched, two equipped rings block more;
  patched, an equipped ring whose enchantment is cast-on-use (type 2) is not counted, leaving a third slot. [open (M);
  r40_mcp_a C]
- **Fix 23, inventory bugs** (`UnequipItem` 0x496710 at 0x496801, 0x496951; 0x50edd0 at 0x50ef95; 0x48c0d0):
  unpatched, unequipping the lower of two identical rings removes both, and unequip always calls 0x5e4500; patched,
  unequip refreshes the UI only for the player (0x736818) and the ring search takes the matching ring with flag 8 set
  (0x633e40). Menu callers of cave 0x745f90 (refresh the inventory menu when the open container matches): 0x5b7040,
  0x5cb530, 0x4e9610 (0x4ea75e; also 0x4eab5c / 0x4eab68, "drop the held item" in r40_mcp_a Z). [open (M / L);
  r40_mcp_a C, Z, r40_mcp_b]
- **Fix 113, inventory sounds** (0x411050, the item-type -> sound id table, names at 0x7768xx; jump table moved to
  0x411214): unpatched, axes use bow sounds, thrown weapons blunt sounds, and potions share the swallow sound; patched,
  a per-type table with the axe / thrown / potion changes. [open (M); r40_mcp_a D]
- **Fix 135, ammo tooltip** (0x590d90, the item tooltip builder): unpatched, no damage for ammo; patched, cave 0x736670
  reads AMMO as WEAP so the damage range prints; the builder also uses cave 0x73658c and cave 0x7457b0 (adds a row).
  [settled (the cave, H); r40_mcp_b]
- **Fix 122, ammunition** (0x5cbae0, L): unpatched, the count label of a stack of 10000 or more is formatted inline,
  with no refresh at exit; patched, the formatting moves to a new helper and at exit a menu refresh (argument 1) runs
  unless a flag argument is set. [open (L); r40_mcp_c]
- **Fix 85, armor indicator** (0x5ce130): unpatched, the inventory menu's armor rating text updates only on equip /
  unequip; patched, caves 0x736be0 (compute the rating, then the text refresh 0x5cc910) and 0x736ed4 (force flag
  0x7b6d04, then the refresh) recompute it on every open. [open (M); r40_mcp_b]
- **Fix 11, transparent clothes in the inventory** (paper doll): 0x5cd2a0 sets the render flag 0x77445b = 1 around the
  paper-doll draw (cave 0x736628); 0x6c2680 (material set-up) sets bit 1 of that flag when the material alpha is not
  1.0 (cave 0x736600); the skinned render set-ups 0x6aeb80 / 0x6aef90 (via 0x736400 and 0x7362f8) enable the alpha-test
  state on bit 0 (render state 0x1b read, states 0xf, 0x18, 0x19 set) and alpha blend on bit 1; 0x6acfc0 (the skinned
  render dispatch, fix 11 / 35 family) calls them (L). [open (M); r40_mcp_b]
- **Fix 33, training price** (0x617b20, the training menu): unpatched, price and limit from the current (fortified /
  drained) skill; patched, cave 0x736760 reads the skill's base value (vfunc 0xd0, field +4). The Stats window's
  builder 0x627350 also calls 0x736760 (M). [open (M); r40_mcp_b, r40_mcp_d]
- **Fix 34, travel price** (0x619170): unpatched, guides use the base price and the passenger count is miscounted;
  patched, the adjusted price per passenger, counting the group. [open (M); r40_mcp_b, r39_settle]
- **Fix 65, soul gem value** (0x5a46e0, item value; also 0x590d90): cave 0x73658c, a value curve x^3 x k1 + x x k2,
  rounded. [open (L); r40_mcp_b]
- **Fix 2, mercantile** (0x52aa50 at 0x52aa50, 0x52ac73, 0x52ac8d, 0x52acb0): unpatched, the price after mercantile
  uses modifiers x 0.5, a zero-value item becomes 1, and the result is capped by the other price; patched, 0 for a
  0-value item, modifiers x 0.25, cap branch removed. [open (M-H); r40_mcp_a C]
- **Fix 77, pickpocket** (0x52afd0 at 0x52b0d5, 0x52b14a, 0x52b16f; cave 0x745970 adds -50): unpatched, chance = skill
  terms x fatigue term, minimum about 5%; patched, a weight-based formula (extra constant 1.6 at 0x75166c). 0x5b7330
  (barter result) also calls 0x745970 (68 or 170, L). [open (M); r40_mcp_a C, r40_mcp_b]
- **Fix 277, better haggling** (0x5a73d0, body rewritten, 62 B): unpatched, each click steps the haggle value
  (0x7d287c) by +/- 1; patched, by 100 when a modifier flag (bit 4 of a UI flags word) is set, else 1, then the
  follow-up update. [settled; r40_mcp_c]
- **Fix 170, barter haggle** (0x5def50, the repeat-timing block): unpatched, the rate limiter converts a float time to
  int and compares, and stalls above 50 fps; patched, a timeGetTime limiter acts only when 50 ms or more have passed
  since the stored last time (+0x70), then stamps it. [open (M-H); r40_mcp_c]
- 0x5b4d70 (barter / inventory): caves 0x745950 (round a price-like float, at least 1) and 0x745fe0 (item flag test
  +0x34 bit 2 before the call); fix 23 / 68 / 122. [open (L); r40_mcp_b]
- **Fix 273, ownership tooltip**: 0x592db0 is new code in a former data hole (84 B), a helper of the tooltip builder
  0x590d90: it compares the owner id, returns -1 / 1 / 0 and writes the strings Permitted or Owned. [settled;
  r40_mcp_c]
- **Fix 106 / 70, hidden locks and traps** (0x41d210): the switch on record type now takes 'NPC_', 'CREA', 'DOOR' in
  place of SPEL / MISC / REPA, changing which types the tooltip shows a lock or trap for. [open (L); r40_mcp_a D]
- **Fix 84, service refusal filtering**: `TestInfoConditions` 0x4b0190 (one site, 0x4b1242): unpatched, the Service
  Refusal topic's choice test is a plain condition test; patched, it calls 0x745a30 (loads the player / dialogue state
  and computes a value) and takes the service type into the test (`choice > 0` jumps into the filtered path). The
  dialogue service sites `GUESS_ShowServiceRefusal` 0x5beffa and 0x5bf15a, 0x5bf23a, 0x5bf31a, 0x5bf41a, 0x5bf4fa,
  0x5bf60a: unpatched, one shared refusal flag (0x11); patched, one byte per service site (barter, spells, training,
  travel, repair, ...). [open (M); r40_mcp_a C, r40_mcp_b]
- **Fix 52, Intimidate** (0x4d2f40 at 0x4d3060): unpatched, the minimum disposition rise is tested against 0.0; patched,
  against a computed minimum on the stack. **Fix 19, disposition** (0x4d5d20 at 0x4d5d7d): unpatched, a value over 100
  is clamped; patched, the over-100 branch is always taken. [open (L-M); r40_mcp_a C]
- **Fix 105, empty messages** (0x5f90c0, the message display): unpatched, the display time = text length x a per-char
  constant (or GMST 0x43b) by two separate paths, with no empty-text test; patched, one length x constant path, and an
  empty text is skipped (the FPU cleaned). 0x5a5430 and 0x5cc720 call cave 0x745da0 (a message helper with default
  arguments; 105 or 58, L). [open (M-H); r40_mcp_c, r40_mcp_b]

Sources: [r30](archive/r30.md), [r33](archive/r33.md), [r34](archive/r34.md), [r39_settle](archive/r39_settle.md),
[r40_mcp_a](archive/r40_mcp_a.md), [r40_mcp_b](archive/r40_mcp_b.md), [r40_mcp_c](archive/r40_mcp_c.md),
[r40_mcp_d](archive/r40_mcp_d.md)

## 8. Files, the world, animation, sound, rendering and UI

### 8.1 Saves and moved references (fix 1)
- A moved reference's id in `LoadCellRecord` 0x4dcbb0: the FRMR's top byte is the master's place in the plugin's own
  list. The unpatched game ANDs it with that master's load-order slot (`slot x 0x1000000 + 0xffffff & frmr`), looks for
  a reference with exactly that id, and when there is none (whenever the AND is not the slot, or the master is not
  loaded) takes the first reference in the cell with the same low 24 bits, whatever plugin it came from. The MovedRef
  mismatch test is on the low 24 bits. The patch puts the slot in the top byte. The slot is the file's 1-based place
  among the loaded files, set by FUN_004bb1d0's two appends (`+0x4dc = count + 1`). [corrected; r35 over r25]
- The fix touches 0x40fa30, 0x4bbc30, 0x4c7fd0, 0x4dcbb0, 0x4dd6a0, 0x4e0ab0, 0x4e1400, 0x4ff600 (0x4ff815), 0x495110,
  0x4e5560, 0x48cfb0: slot in the top byte, moved-reference match on the low 24 bits, an MCP signature (a hash of
  "Hrnchamd") stamped on save and checked on load, and Keep Replaced Refs (§3.7). 0x4e5560 sets flag |= 1 on set; in
  0x495690 a list-head insert / remove tweak (fix 1 or 102). [open (M-H; 0x4e5560 / 0x495690 L); r40_mcp_a D]
- App (as of r35): Gardenfell `RefNum::resolve` resolves the patched way; the build warns when a master of the patch
  whose references it changes or whose cells it takes has a place that ANDs wrong with its load place
  (`build::master_slot_warnings`), and "Declare the plugins in between as masters" (`Plan::fill_masters`) removes the
  cause. [settled; r35]
- Cell loading 0x4dcbb0 otherwise, base animations 0x4c27c0 (its 0x4c2ac9 / 0x4c2aca change is a branch past an error
  log), and r13's 0x536463 (a CS address) stand. [settled; r35, r40_mcp_a Z]

### 8.2 Animation
- **Fix 132, bone sets** (`SplitSkeletonBodyParts` 0x46bb50, 2 ranges): unpatched, each listed bone name is matched
  exactly (`_stricmp`), first match only, and a bone in no list (Shield Bone, extra bones) is driven by no slot;
  patched, a substring match (via the `strstr`-style import 0x746264) and every match. App (as of r35): `bone_group`
  matches by substring and puts Shield Bone with the left arm, closer to the patched game; only a skeleton with bones
  outside the lists shows the difference. [settled; r35, r40_mcp_a D]
- **Fix 101, run groups** (`calcRootMovement` 0x46fd80): the patch changes table bytes 0 -> 1, merging switch cases.
  The unpatched game has no run-group branch: the 84-case switch only picks the movement groups (looped class 1, table
  0x78b0a8) and logs an error when the speed came out 0 and the node is not the player's first-person one; the
  run-group merge MWSE mentions is Code Patch code. [settled for the unpatched game; open (M) for the fix number;
  r52_anim §1, r47_mwse_ida, r40_mcp_a Z]
- **Fix 163, bow sound glitch** (`PlayAnimationSoundEvent` 0x46f4e0 at 0x46f4ff-0x46f51a, a stub at 0x46f908):
  unpatched, on a group change the "last sound played" index is compared with a byte, so the sound plays again after
  the movement animation ends; patched, the compare is against the previous group's stored index, and when equal the
  previous slot is copied (a repeat suppress). [open (M); r40_mcp_a D]
- **Head tracking**: the change at 0x46fd6d is a separate small setter after `UpdateHeadTracking` 0x46f910 (a `RET 4`
  stub in padding), now calling the patch's code; the tracking routine is unchanged. 0x56f4d0
  (`GUESS_UpdateHeadTrackingForNearbyActors`) wraps its call to 0x564f60 with cave 0x7362e0, which sets a global flag
  (0x7de9b8) around it (132 or 143, L). [settled for 0x46f910; r34, r40_mcp_a Z, r40_mcp_b]
- **Fix 187, morpher controller** (0x6b5640, L): cave 0x7364e0 after the base update, when the controller mode
  (+0x298) is 2, clears a timer field and sends message 0x1c. 0x6b6f70 (controller code, 4 bytes): two pairs of fields
  (keys of a controller) are read in the other order or from the neighbouring field (M). [open (L-M); r40_mcp_b,
  r40_mcp_d]
- 0x6c1b00 (animation / sequence state, 76 or 132): cave 0x736f80 remaps state 2 -> 4 or 7 -> 0x19 for a cycle type
  0x30000 and sends message 0x1a. 0x725de0 (keyframe range over tracks, 101 or 132): guards empty tracks (count 0
  skipped), 70 bytes, same loop. [open (L); r40_mcp_b]
- 0x54d330 (`GUESS_GetWeaponAnimationGroup`, weapon type to group id): one branch always taken, one never, and the
  thresholds of a random choice arranged differently (76 or 132?). [open (M); r40_mcp_d over r40_mcp_c ("identical
  within extent")]

### 8.3 Sound
- **Fix 183 / 116, sea water sound** (0x48a560: at 0x48a63c the GMST offset +0x90 becomes +0x70, and 0x48a924-0x48a98f
  compute the volume on a log scale via new stub 0x402b42; 0x51bb30, the water plane; 0x48c720 at 0x48c777, 0x48c7a7):
  unpatched, a linear volume from two byte volumes, and the near-water radius and points from the INI as given;
  patched, the volume in dB (a log2 term), NearWaterRadius and NearWaterPoints clamped up to at least 2000 and 10, and
  the water sound pointer cleared after delete (0x745f70). [open (M-H); r40_mcp_a D]
- **Fix 7, master volume and music** (0x417880, 3 sites; 0x45c930; new stub 0x403b14, a 1000 ms fade): unpatched,
  StreamMusic sets the maximum volume and cuts the old track; patched, the master volume is remembered (the master byte
  +0x290 written, +0x30 kept from being reset), the old track fades out, and the music state byte (+0x350) is set to 2.
  [open (M); r40_mcp_a D]
- **Fix 181, Doppler** (0x403650 at 0x403727, a jump past a float compare): applied unpatched, skipped patched. [open
  (L); r40_mcp_a D]
- **Fix 109, hit fader** (0x48c720): a pointer left set after deletion is cleared. [open (L); r40_mcp_a D]
- **Fix 38, loud sounds (L)**: the skill-raise handler 0x56bbe0 plays 'skillraise' with no owner reference
  unpatched; patched, the sound call receives the player reference (loads rewritten as movzx to make room); r40_mcp_d
  saw at least part of it as the same sum in shorter code. 0x60ee80 (sound volume / pitch pick, 38 or 103): cave
  0x745b10, (rand % 41 + 60) percent x a constant, clamped to a maximum. [open (L); r40_mcp_c, r40_mcp_d, r40_mcp_b]
- 0x5620d0 (137 / 32?): on a state switch it plays the damage / flag sounds scaled by stats / 250; patched, the first
  sound's volume goes through cave 0x736cb0 (copies +0x5c to +0x22c; division by 250 by a reciprocal). [open (L);
  r40_mcp_b]

### 8.4 Weather, rendering, camera
- **Fix 128, rain and snow collision** (0x43c030, weather set-up particle flag bytes; 0x451ac0 / 0x452300, the rain and
  snow particle updates, calling 0x736280; size 10.0 -> 3.0): unpatched, particles fall through statics; patched, each
  droplet runs a collision query (0x6f3050) at its position + 2048 and ends if it hits, with a smaller size constant.
  [open (M); r40_mcp_a D]
- **Fix 27, land lighting** (0x430890: bytes read as signed, `-0x80`; 0x430130): unpatched, land normals are read
  unsigned; patched, signed. [open (M for 0x430890, L for 0x430130); r40_mcp_a D]
- **Fix 29, particle effects** (0x709710, the particle / matrix update): cave 0x736f40 normalizes three axis vectors
  (removing scale from the rotation) before the base call. [open (L-M); r40_mcp_b]
- **Fix 39, splash and title 32 bpp** (0x42de10, the colour-key pixel copy): unpatched, RGB bytes copied, opacity 1.0;
  patched, a 32-bit copy with colour key 0xff010000, scale 1 / 255. [open (L-M); r40_mcp_a D]
- **Fix 133, camera clipping** (`GUESS_CameraBoomCollision` 0x5434f0, 894 bytes vs 1017): unpatched, the camera boom
  casts two rays, and the second (an extra pass over hit objects whose flag lets them block) shortens the boom when
  NPCs or activators are in view; patched, the second pass is removed, so only the first ray (static geometry) shortens
  it. [settled; r40_mcp_b]
- **Fix 130 / 133 camera** (0x40f2a0: two sites store -0.5 instead of 0, a JZ becomes JMP): unpatched the camera snaps
  and is centred; patched, an offset of -0.5 on two axes (over the shoulder) and the snap skipped. 0x542bcf (r5's
  camera): a field at +0xdc set from a negated constant becomes two fixed values (133 and the like). r5's 75-degree FOV
  (0x542a26, 0x542c04) is unchanged. [open (L) for 0x40f2a0; settled for the FOV; r40_mcp_a D, r35]
- **Fix 89, vanity camera lock** (`GUESS_UpdatePlayerCameraFov` 0x542570): cave 0x745aa0, key state XOR a global flag
  (0x7d00c4), so a tap toggles. 0x542e60 (third-person offset): cave 0x745e24 multiplies a distance by a field of the
  world controller (+0xec) (89 / 130 / 133). [open (L); r40_mcp_b]
- **Fix 98, animated container crash** (0x410b00; 0x4a1760 at 0x4a1ab2, cave 0x736350): the missing reference count on
  the container's animation is incremented, and the scan of the list at +0xa8 compares the node's type (0x7507c0), not
  the pointer. [open (M); r40_mcp_a D]

### 8.5 Menus, video and settings
- **Fix 4, calendar** (0x40ff50: month loop, tables 0x775e3e / 0x775e56 read one entry later, 12 months; 0x411000 the
  same table; 0x4c3b00 / 0x4c3cf4 counter byte 0x77446a; 0x4a41b0 / 0x4a4460 add it to the month-name id; 0x495690;
  0x60d580, date display / parse, cave 0x745e30 compares a name against the 12 consecutive month-name settings
  0x5c7-0x5d2): unpatched, the year table is off by one against the month names; patched, month index 0..11, correct
  days per month, twelve months with Morning Star first. [open (M for 0x40ff50, 0x411000, 0x60d580; L for the rest);
  r40_mcp_a D, r40_mcp_b]
- **Fix 136, resolution options** (0x429f90 at 0x42a0a4; 0x42bb90 at 0x42bbc0, 0x42bc25; 0x42bea0 and 0x42c1e0, format
  "%u x %u x %u" -> "%d x %d"; 0x4293a0, a push 4 -> 3; 0x5fb660, cave 0x736ef3, L): unpatched, only 4:3 modes listed
  and a three-number parse; patched, a two-number parse and the 4:3 filter jumps removed. [open (M); r40_mcp_a D,
  r40_mcp_b]
- **Fix 256, map expansion** (0x4c81c0, 0x4c8540, 0x4c8680, 0x4c8750, 0x4c8b50, 0x4ce800; save converter 0x736940):
  unpatched, the local map grid is 9 x 9; patched, 5 per row (0x200 -> 0x1f8, x9 -> x5) with a different origin and
  scale. [open (M); r40_mcp_a D]
- **Fix 54, hi-def cutscenes**: 0x64f7c0: unpatched, the movie buffer is 640 x 480 (height 480, pitch 2560) and the
  copy loop runs 256 rows; patched, height 1024, pitch 8192 (2048 x 1024 x 4), 1024 rows, row stride 0x2000. 0x64f5b0:
  unpatched, 8 sub-surfaces, the first 512 x 256-class, frame buffer 0x12c000 bytes (640 x 480 x 4); patched, the first
  2048 x 1024-class (0x800 / 0x400), frame buffer 0x800000. 0x64fc10: size arguments 0x200 / 0x100 -> 0x800 / 0x400,
  and a conditional skip after a failed call becomes a forced jump (size rejection removed) (M). [settled; r40_mcp_c]
- **Fix 94, book and scroll scaling** (0x5ec250): caves 0x736d00 and 0x736d14, float formulas (x x k + c) x a global
  screen-height scale, in place of scaling by screen width. [open (L); r40_mcp_b]
- **Fix 153, mouse cursor** (0x59e120): unpatched, the cursor is always repositioned; patched, cave 0x745b00 skips the
  reposition when bit 0 of 0x774469 is set (the cursor moves only while a menu is visible). [open (M); r40_mcp_b]
- **Fix 127, map texture** (0x611d50, texture load): cave 0x736200 shows a message (0x5f90c0) when the texture size is
  within a limit (+0x20 vs +0x1c + 400). [open (L); r40_mcp_b]
- 0x416e10: the decimal separator is forced to '.' (a locale test skipped); 0x406f40: a 3-case input switch gains a
  case pushing 0x32 (called 5 times from `RunMainFrame`); 0x4897e0 (0x489843): a skip; 0x463740: an effect handler's
  tail rewritten; 0x4652c0: the ENCH test's branch target moved; 0x402730: a vfunc call after the constructor (caller
  0x48c2b0). Fixes not determined. [open (L); r40_mcp_a Z]

Sources: [r5](archive/r5.md), [r13](archive/r13.md), [r25](archive/r25.md), [r26](archive/r26.md),
[r34](archive/r34.md), [r35](archive/r35.md), [r40_mcp_a](archive/r40_mcp_a.md), [r40_mcp_b](archive/r40_mcp_b.md),
[r40_mcp_c](archive/r40_mcp_c.md), [r40_mcp_d](archive/r40_mcp_d.md), [r47_mwse_ida](archive/r47_mwse_ida.md),
[r52_anim](archive/r52_anim.md)

## 9. Changed functions not tied to a fix

- Read, fix not placed: 0x52e200 (hash-bucket remove; same decompile, 5 bytes of encoding); 0x54a120 (state 0x11 ->
  0, else calls 0x52ccb0 with the list head; same logic in shorter code, 72 vs 93 bytes, and 0x52ccb0 also changed);
  0x5616a0 (a player-only path: after one call it also sets +0x660 and calls a helper; patched, 2 bytes `8b 0d -> eb
  1b` jump over that part, which r40_mcp_d reads as the reading of a setting jumped over); 0x567990 (the same whole
  numbers by a quicker instruction, which rounds to nearest where the old call cut off, H); 0x56a620, 0x56ae70 (player
  updates: a lookup through the actor dropped for a value at hand, then helper 0x47e2f0); 0x57f610 (its body is jumped
  over from the start, H); 0x5a2f00 (entry stub call 0x5a2f10 then jmp 0x5a3000; the real body moved to 0x5a2f10,
  frame 0x18 vs 8, also called from 0x5be3d0); 0x59e0b1 (new 15-byte helper in padding: loads 0x7c67dc, calls
  0x40ff20, returns field +0x14; called from 0x59c030); 0x61be04 (new 12-byte helper: calls 0x580bb0, returns the
  byte read; called from 0x61a9c0); 0x5d1ad0 (an extra call to the inventory refresh 0x5d0c30, inside Ghidra's
  FUN_005d0870, before return; fix 23 / 85 / 122); 0x717320 (scene-graph type check against the chain 0x7dea2c, 5
  bytes); 0x594c10 (cave 0x745c80); 0x5d46b0 (cave 0x745c58); 0x5ffcf0 (cave 0x745d60). [open (M / L); r40_mcp_b,
  r40_mcp_c, r40_mcp_d]
- The rest of r40_mcp_b's inferred rows (about 66 menu, tooltip, barter, dialogue-UI, spellmaker and enchanting-menu
  functions, 0x590560-0x63e640, with their changed-byte counts and family guesses) were compared but not read one by
  one: the list is [r40_mcp_c "Unread rows"](archive/r40_mcp_c.md), with r40_mcp_b's guesses in
  [r40_mcp_b "Fix Unplaced"](archive/r40_mcp_b.md). [open (unread); r40_mcp_c, r40_mcp_d]

Sources: [r40_mcp_b](archive/r40_mcp_b.md), [r40_mcp_c](archive/r40_mcp_c.md), [r40_mcp_d](archive/r40_mcp_d.md)
