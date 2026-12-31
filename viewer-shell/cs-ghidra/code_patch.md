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

The fix ties are now certain: Static made one exe per fix (208 of them), and each was compared with the unpatched exe
(section 10, with the whole table fix -> functions). Where a tie below was wrong before 2026-12-28 it has been
corrected in place; the archive notes keep the old guesses.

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
- Every changed function is now tied to its fix, the menus and the spellmaker included; the places of the gameplay
  fixes were read in both versions. A script, `mcp_function_diff.py`, prints both versions of each changed place of
  any function; `mcp_attribute.py` compares every single-fix exe. [settled; Play 2026-12-28]
- 0x4ad400 (`lowerPCRank`) does differ in behaviour (fix 100, allow faction leaving): both lower the rank by 1 when it
  is above 0; at rank 0 the unpatched game does nothing, the patch clears the membership flags (+0x29c), so the player
  leaves the faction. PCLowerRank's case then also jumps on (0x508a9f) as a changed rank does. [settled; Play
  2026-12-28]
- The start list in `mcp_changed_functions.txt` is coarser than the real functions: a listed function can hold
  several. Read by its own start, 0x54d330's change is `applyAR` 0x54d820, 0x567990's is in 0x5679e0, 0x627350's in
  0x6273d0 / 0x627d70, 0x5a7750's in 0x5a7b10-0x5a7c40, 0x600180's is `ui_closePersuasionMenu`'s follow-up 0x600230,
  0x615520's is `ui_onRepairService` 0x6155c0, 0x460720's are the two Disintegrate handlers 0x460780 / 0x4608c0,
  0x52e200's is the creature's `calcOverallAR` 0x52e2c0. Section 10's table uses the real starts. [settled; Play
  2026-12-28]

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
- Every stub that a fix enters is placed by the single-fix exes (2.3), those Ghidra shows with no caller included.
  5,183 bytes are the same in every single-fix exe, whatever the fix: both blocks, twenty bytes of the console's part
  of 0x5028a0, three each in 0x5379e0 and the main menu 0x5fb660, and two data words. So a stub's presence says
  nothing about which fixes are on; only the planted call does. [settled; Play 2026-12-28]

### 2.3 Stub index
What each stub does, where its call is planted, and its fix (each from the exe of that fix alone):

| Stub | Called from | What it does | Fix |
|---|---|---|---|
| 0x736200 | 0x61209d (save list) | warns when the save's record count is within 400 of its limit | 58 |
| 0x736240, 0x736272, 0x736280 | 0x452850, 0x451ee2, 0x451d0b, 0x4525a0 | a droplet's collision query and end | 128 |
| 0x7362e0 | 0x56f6c2 | sets flag 0x7de9b8 around the call 0x564f60 | 29 |
| 0x7362f8, 736400 (+), 736600, 736628 | 0x6af250, 0x6ad84b, 0x6adc92, 0x6aef14, 0x6af243, 0x6c2696, 0x5cd38c | the paper doll's draw flag and alpha states | 11 |
| 0x736300 | 0x48d2e3 | Createmaps: skips cells when the console state is 4 | 36 |
| 0x736348 | 0x557512, 0x557574, 0x5575d3 | the blocked blow's sound volume held at 0 instead of wrapping round | 38 |
| 0x736350 | 0x4a1ab2 | clones the enchantment's texture effect list on to the figure, with its reference count | 35 |
| 0x736370 | 0x45cf49 | state 7 (retired) for every state-0 active spell whose caster is not the player | 37 |
| 0x7363c0 | 0x572a7d | normalizes the projectile's rotation columns | 30 |
| 0x7364e0 | 0x6b5663 | blend mode 2: fog colour set to black | 12 |
| 0x736570 | 0x45d472 | sets, for the call, a flag on the player's reference data | 46 |
| 0x73658c | 0x591760, 0x5a4775 | soul worth: k1 x soul^3 + k2 x soul | 65 |
| 0x7365b0 | 0x5ac48d, 0x5ac582 | book text size | 270 |
| 0x7365d0 | 0x5193d5 | effect id 80 counts as a change of the most | 44 |
| 0x7365e0 | 0x461881, 0x461a61 | StopCombat only when the effect's counter matches | 8 |
| 0x7365f4, 0x7367a0, 0x7367b2, 0x7367c0, 0x736800, 0x736830, 0x736840, 0x736860, 0x736880, 0x736890, 0x7368b0, 0x736b40, 0x736b90 | the save code | moved references' ids, Keep Replaced Refs | 1 |
| 0x736640, 0x736680, 0x7366b8, 0x736ba8 | 0x4552a0, 0x46007d, 0x461f7e, 0x4600d1, 0x461fd2, 0x46236c | the eight fortify totals | 6 |
| 0x736664 | 0x5eae59 | the map drawn unsmoothed | 258 |
| 0x736670 | 0x591214 | AMMO read as WEAP, so the tooltip prints damage | 135 |
| 0x7366d0, 0x736ae0, 0x736af8, 0x736b10 | 0x516f50, the Absorb handlers | the caster kept at +0x128, and used | 10 |
| 0x7366e8 (uses 745c30) | 0x5c495a, 0x5c49fe, 0x5c4aa5 | raises the enchanted item's value | (enchanting increases value) |
| 0x736760 | 0x617c10 ... 0x618253, 0x628248 | a skill's base value | 33 |
| 0x736770 | 0x5194cf | the enemy health bar shown on healing | 13 |
| 0x736818 | 0x496800 | the magic menu refreshed for the player only | 47 |
| 0x736870 | 0x4603af | Damage Fatigue may go under 0 | 18 |
| 0x736918 | 0x619985 | the fare bartered once | 34 |
| 0x736928, 0x736a20, 0x736a70, 0x736aa0, 0x736c00, 0x736d00, 0x736d14 | map and save code | the larger map | 256 |
| 0x736a14 | 0x46bc28 | `strstr` for `_stricmp` | 132 |
| 0x736a62 | 0x537df2 | powers the AI may pick | 67 |
| 0x736be0, 0x736ed4 | 0x5cf163, 0x5d075e, 0x5ce240 | the armor rating's text refreshed | 23 |
| 0x736bf0 | 0x5fb84f ... | a texture property for the main menu | 257 |
| 0x736cb0 | 0x562125 | the fall's start height set to the height now, at the water | 32 |
| 0x736ce0 | 0x54d21f, 0x54d303 | x Strength / 40 | 40 |
| 0x736d30 | 0x51870c | max - min + 1 | 20 |
| 0x736d40 (736d55) | 0x5c3ae6, 0x622278 | the area's cost | 42 (736fec: 57) |
| 0x736d60, 0x736d88, 0x736da0 | 0x538f30, 0x538fff, 0x5386f2 | the potion gap, and the magicka kinds | 24 |
| 0x736dd8 | 0x49b007 | the filled gem's tile only when the container is the player | 23 |
| 0x736e00, 0x736e48, 0x736ec0, 0x736ee0 | 0x5c4085, 0x5c4101, 0x5c4798, 0x5c4a16 | a stack of ammunition enchanted | 43 |
| 0x736e70, 0x745a50 | 0x5151c4, 0x5f714e | the enchanted item cooldown | 69 |
| 0x736f20 | 0x485fca | the player's own light data updated with a reference's | 27 |
| 0x736f40 | 0x70998a | three axis vectors normalized | 29 |
| 0x736f80 | 0x6c1ba4 | texture stage operations for bump and reflect maps | 131 |
| 0x736fd4 | 0x495a79 | cast-on-use rings not counted | 66 |
| 0x736fec | 0x5c3c2d | the price modifier left out for a scroll | 57 |
| 0x7457b0 | 0x592c68, 0x592c78, 0x592cb3 | adds a tooltip row | 273 |
| 0x7457c0, 0x7458ae | 0x40b46e, 0x40b7ad, 0x40bede | double-byte text | 263 |
| 0x745900 | 0x527004 | the race's weight, the walk's divisor | 73 |
| 0x745920 | 0x50efa2 | the moved actor's collision | 125 |
| 0x745930 | 0x556718 | fDamageStrengthMult x 0.1 x Strength + fDamageStrengthBase | 74 |
| 0x745950, 0x745970 | 0x5b56ae, 0x5b74b9 | an item's difficulty from its weight; -50 as the window closes | 77 |
| 0x745980 | 0x527bef | 0 when the magicka's most is 0 | 80 |
| 0x745990 | 0x45cb54 | the fall's start height cleared | 79 |
| 0x7459a0 | 0x569975 | swift casting's first timing key | 71 |
| 0x7459e0 with 7459c0, 0x745bd0, 0x745c00 | 0x5bdd1c, 0x5ac116, 0x61335b | menu keys | 82 |
| 0x7459e0 with 745c80 | 0x594d78 | the magic menu picks by name | 268 |
| 0x745a10 | 0x56954c | lets the held arrow go | 146 |
| 0x745a30 | 0x4b1242 | the service asked for, in the refusal filter | 84 |
| 0x745aa0 | 0x542633, 0x54264c, 0x5426ca | the vanity key toggles | 89 |
| 0x745ac0 | 0x4da02b, 0x4da054 | an Argonian's parts: male | 88 |
| 0x745ae8, 0x745b00 | 0x59c015, 0x59eafc | the potion's typed name kept | 55 |
| 0x745b10 | 0x60ef87 | the recharge's size | 91 |
| 0x745b50 | 0x41b836 | the player's animation updated | 132 |
| 0x745b78 | 0x5071b5, 0x507213 | PlayGroup on the three slots | 132 |
| 0x745bc0 | 0x50ef25 | the reference marked changed | 123 |
| 0x745c58 | 0x5d4919 | the item selector's rows | 269 |
| 0x745d60 | 0x600162 | the persuasion menu's place | 271 |
| 0x745da0 | 0x5a55e6, 0x5cc8d6 | the filter's text match | 272 |
| 0x745dc0 | 0x506082, 0x5060fa | the volume operand | 103 |
| 0x745de0 | 0x48b44b, 0x48b7b3, 0x48c1c2, 0x48c22c | the lip sync reset only when no other voice plays | 95 |
| 0x745df0 | 0x4eb410 | a probe with no trap | 70 |
| 0x745e00 | 0x5b7bc7 | Dispose without Take All | 107 |
| 0x745e24 | 0x54319e | the vanity distance | 89 |
| 0x745e30 | 0x60d90e | names the repair list leaves out | 93 |
| 0x745e70, 0x745f00, 0x745f50 | 0x4607ea, 0x460842, 0x460ab9, 0x46085e, 0x460ad5 | Disintegrate: magnitude x duration at once | 112 |
| 0x745e90, 0x745eb0, 0x745ee0, 0x745ef0 | 0x465e72, 0x465cbe, 0x465d58 | what a bound piece displaces: gauntlet, bracer, glove | 49 |
| 0x745f70 | 0x48c7a9 | the water sound's pointer cleared | 116 |
| 0x745f80 | 0x5bf868 | the talked-to-PC mark | 117 |
| 0x745f90 | 0x4ea75d, 0x5b719b, 0x5cb70b | picked up ammunition joins the readied stack | 182 |
| 0x745fc0 | 0x54a78e | the NPC's enchantment starts to recharge | 134 |
| 0x745fe0 | 0x52c318, 0x5b55b8 | a thing already stolen | 115 |

[settled for the stub, the caller and the fix; the words for what the menus' and drawing stubs do are readings at medium
confidence; Play 2026-12-28 over r40_mcp_a, r40_mcp_b, r48_combat_stats, r58_open §1, r47_mwse_ida]

Sources: [r33](archive/r33.md), [r40_mcp_a](archive/r40_mcp_a.md), [r40_mcp_b](archive/r40_mcp_b.md),
[r40_mcp_c](archive/r40_mcp_c.md), [r47_mwse_ida](archive/r47_mwse_ida.md), [r48_combat_stats](archive/r48_combat_stats.md),
[r58_open](archive/r58_open.md)

## 3. Scripts: the compiled-script reader and the commands

### 3.1 Fix 141, the expression reader
- Changed: the infix-to-postfix converter 0x478620 (binary mode), the operand copy 0x478e90, `resolveParams` 0x4fdb00, and the condition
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
  (`if ( 50 > Random 100 )`) the comparison is kept (H). `set` also stops at the first zero byte
  (0x47912b-0x479164), so an operator after it is lost (H). A maximum whose low byte is one of the letters A B D F G L M O R S T
  rolls to N + 1023 in `set` (H). Details in script_runtime.md 3.4. [corrected; r69_open_rows §1, r58_open §30 over r37 §2]
- App (as of r74): Script Edit also warns on those maxima, and on any up to 8191 with such a low byte (r74 §2: 0 to 1023 + the low
  byte, cured by fix 141), and on anything after a Random under 256 in a `set`.
- App (5.0.11): Play has a switch for fix 141 ("Script expression parser fix"): off, a script's or result's Random is read back as the
  unpatched game does (script_runtime.md 3.4); on, as written (`19_wg_codepatch.js`, `73_wg_scripts.js` `gameRead`). The switch models
  Random's reading only, not the other functions' widths. [settled; r69_open_rows §1, r74_todo_guesses §2]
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
- Fix 97 changes 0x4fe910 (operand skipper) and 0x500510 (statement operand reader); the change in
  0x4fdb00 (bind operands) is fix 141's.
  Unpatched, the parse pointer is a single global (0x7cebb0) advanced by `base - ESI`; the operand skip for opcode
  classes advances 3, or reads a signed byte without +1; reading id operands leaves the cursor short. Patched: a second
  global (0x7cebb8) holds the length, the short operand class advances by 2 (not 3), the length-prefixed class by one
  more, and 0x500510 moves the cursor past an id operand. A loader bug (wrong opcodes found inside ids), no gameplay.
  [settled for the tie, open (M) for
  the reading; Play 2026-12-28, r40_mcp_a A, r37 §2]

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
- Patched (`RunMainFrame` 0x41aaf0; 0x41c774 new; `RunObjectScripts` 0x48ac30): the frame start copies the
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
  Cast's case is fix 188's, Equip's fix 166's, PCLowerRank's fix 100's; the PlaySound cases only move with fix 103's (fix
  95 is in StopSound's routine 0x48c0d0; the torches it mutes: r81_open_rows §1). [settled; Play 2026-12-28 over r34, r40_mcp_a A]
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
  0x4e28b0 at 0x507986. An interior without water then gives about -3.4e38, not its stored height; the rest is as before. [settled; r124 §8, r37 §1]
- **GetWeaponType (fix 158)**: the byte at record +0x5c for weapons, lockpicks and probes alike; a lockpick or probe
  has the 25th character of its name there, so 0 for any vanilla one. [settled; r39_settle §9c, r37 §1]
- **GetLevel (fix 120)**: the actor's level only; the patch adds a lock level. [settled; r37 §1]
- **GetEffect / RemoveEffects (fix 177)**: compare the argument at full width against a 16-bit field (the patch masks
  it, at 0x50cd14 / 0x50cd31); no failing case found. [settled; r37 §1, r40_mcp_a A]
- **Position / PositionCell (fix 125)**: the patch adds starting the moved actor's script and a collision update.
  [settled; r37 §1]
- **Cast**, 0x50c2a7: a helper call where the patch reads the same field; the caster and target rules of r30 are the
  game's. [settled; r34]
- **Equip**: 0x50b3a6 is fix 166 (scriptable potion use): it calls 0x54a168, which tells a potion from gear;
  unpatched, Equip on a potion only puts it in the pack. `magicEquipItem` 0x54a120 is the same fix. Fix 180 (not in
  Static's full build) rewrites `wearItem` 0x52c770: unpatched there is no check of what the actor is doing. 0x4658f0
  is fix 49 (bound items), not Equip. [settled for the tie and the change; open (M) for the effect in words; Play
  2026-12-28]
- **PlaceAtPC and Drop (fix 46)**: 0x45d460 (cave 0x736570), 0x45e5c4 and `dropItemScriptCommand` 0x52c460. Unpatched,
  Drop puts the thing where the screen's own pick ray meets the world within iMaxActivateDist (0x3d8), whoever drops
  it; the patch drops it where the actor stands. PlaceAtPC gets a flag set on the player's reference data for the
  call, and the new reference one more copied word (their meaning L). App (5.0.11): the Drop part, switch 46 (`73_wg_scripts.js` `scriptDrop`;
  r103_drops_and_view §4). Fix 169 (multiple summons overlap):
  `game_placeAtActor_pickLogic` 0x45d7a0 and `game_summonCreature` 0x4664c0; unpatched every summon is asked for at
  the same distance (133.6) and angle, so several land on one spot. Fix 92 (summoned creature crash) is
  `game_unsummonCreature` 0x466760: unpatched, its scripted and carried state is taken apart while its equipment still
  holds effects; the patch takes the gear off first (0x52c990). [settled for the tie and the change; open (M) for the
  effect in words; Play 2026-12-28]

### 3.7 Console and the frame
- The Code Patch's own console command: in `ExecuteScriptStatements` 0x5028a0 (6 ranges, the console's part) one
  debug toggle (flag 0x400 of a world word) is replaced by a new command that flips bit 0 of byte 0x78a450 and prints
  On / Off: the Keep Replaced Refs switch. The toggle replaced is ToggleCollisionGrid. ToggleWater
  flips the water object's own hidden bit and a byte of the water instead of calling show or hide. [settled; r124 §8 over r40_mcp_a A,
  r37 §2 (ToggleCollisionBoxes)]
- In the unpatched game there is no Keep Replaced Refs behaviour: the bytes at 0x78a448-0x78a45f are the strings
  "s' list!" / "Invalid REFR..."; a replacement reference overwrites in place and is never kept as a second copy.
  [settled; r44_cells]
- Fix 36 (Createmaps / FillMaps), 0x48cfb0 with cave 0x736300, and one branch of the console's 0x5028a0 (0x505323):
  unpatched, each cell is also added to a list as it is walked; the patch leaves that out while the console state is
  4. [settled; Play 2026-12-28]
- Global script list (r12): the change at 0x40fa6c (`lookupScriptTarget` 0x40fa30) is fix 1's Keep Replaced Refs;
  append (0x40fa80) and removal (0x40fb00) are unchanged. [settled; Play 2026-12-28, r34]
- `RunMainFrame` 0x41aaf0: fix 138's call at the start; at 0x41b26e a jump past a block is fix 153 (mouse cursor
  movement); 0x41b836 is fix 132 (the player's animation updated through cave 0x745b50). The frame order r12 read is
  unchanged. [settled; Play 2026-12-28, r34]
- `RunObjectScripts` 0x48ac30 is fix 138; 0x40f633 (cave 0x736c00) is fix 256, the map expansion's zoom. [settled;
  Play 2026-12-28]

Sources: [r12](archive/r12.md), [r29](archive/r29.md), [r32](archive/r32.md), [r33](archive/r33.md),
[r34](archive/r34.md), [r35](archive/r35.md), [r37](archive/r37.md), [r40_mcp_a](archive/r40_mcp_a.md),
[r43_script](archive/r43_script.md), [r44_cells](archive/r44_cells.md), [r46_todo](archive/r46_todo.md),
[r52_followups](archive/r52_followups.md), [r58_open](archive/r58_open.md),
[r69_open_rows](archive/r69_open_rows.md)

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
- Handler bytes the patch does change: `disintegrateWeapon` 0x460780 and `disintegrateArmor` 0x4608c0 (fix 112), Light
  0x460ed0 (99), Blind 0x4614f0 (25), the Absorb handlers 0x462820-0x462cc0 (10), Damage / Restore Attribute 0x460040
  / 0x461f40 and Fortify Attribute 0x462330 (6), Dispel 0x461cc0 (21), Detect 0x4639e0 (86), the summon helpers
  0x4664c0 / 0x466760 (169, 92), the updater 0x518460 (20), `ApplySpellEffectsToTarget` 0x516d90 (10, 194), the stat
  change 0x519850 (9) and its caller 0x519110 (13, 44), the player controller 0x568910 (45, 71, 146). The other
  handlers of those blocks (Weakness to Normal Weapons, Invisibility, Chameleon, Sanctuary, Frost Damage, Fortify
  Fatigue / Skill / Maximum Magicka) are the unpatched game's. [settled; Play 2026-12-28]
- 0x516d90's changes at 0x516f50 / 0x517109 are two helper calls the patch routes through its own code. [settled;
  r35]
- **Fix 192, spell area hits** (`GUESS_CollectActorsInRadius` 0x5702b0, at 0x570341): unpatched, an actor in the area
  must also pass `FUN_00527580` (not knocked down or incapacitated) besides the states 0x12 / 0x13; the patch drops
  that test, so knocked-down actors are hit. [settled; r35, r40_mcp_b]
  The player is reached knocked down either way, so the switch matters for NPCs and creatures only. [settled; r69_open_rows §5]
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
- **Fix 9, vampire stats** (`game_modDerivedAttribute` 0x519850, 0x5198a4 / 0x5198a9): a change that an ability makes
  (Fortify or Drain of the most). Unpatched, the most changes by the amount and the current value is set to the new
  most x (old current / old most), the proportion kept; patched, the current value moves by the same amount. The two
  agree when the current value was at the most. [settled; Play 2026-12-28]
- **Fix 112, Disintegrate** (`disintegrateWeapon` 0x460780, `disintegrateArmor` 0x4608c0; caves 0x745e70, 0x745f00,
  0x745f50; first tied to fix 9): both do go through the updater 0x518460 (resist slot 0: none), as a change of an
  integer, the item's condition. Unpatched, (a) the weapon is taken as a copy whose item data is dropped when the item
  is as new (`canonicalCopy` 0x465420), and with no item data the effect ends: a weapon that has never been worn down
  cannot be disintegrated (the armor's handler takes the worn piece itself, the shield first); (b) the change of each
  frame (magnitude x frame time) is cut to a whole number before it is taken off (0x519110), so with a duration
  nothing comes off unless magnitude x frame time reaches 1. At condition under 1 the item is taken off and the effect
  ends. Patched: magnitude x duration (1 if 0) comes off at once, whatever the item's state. App: `92_wg_combat.js`
  `disintegrate`, both ways (switch 112). [settled; Play 2026-12-28]
- **Fix 8, calm spells** (0x461800 and 0x4619e0, which call StopCombat 0x558720): unpatched, each frame the calm
  effect calls StopCombat(actor, 1) unconditionally; patched, through 0x7365e0, only when the handler's counter equals
  the effect's own +0xc. [settled for the unpatched game; open (L) for what the counter counts; Play 2026-12-28,
  r40_mcp_a B, r47_mwse_ida]
- **Fix 21, Dispel** (handler 0x461cc0, and effect 57's flag in the table, 0x747e6d): unpatched, a Dispel that
  succeeded stays in the list and works again every frame; patched, its state is set to 6 (ending) and 0x7c830c
  cleared at once, and the effect counts as applied once: one try at the rolled magnitude. Unpatched, the sum is never cleared and
  weak Dispels add nothing at common frame rates (r70_open_rows §1). 0x4556c0 is fix 194's. [settled; Play 2026-12-28]
  App (as of r70): both ways, switch 21 (`93_wg_magic.js` `chanceStep`, `land`).
- **Fix 194, magic effect retirement** (0x4556c0 at 0x4557df; 0x516d90 at 0x517109; new code 0x68fd60): unpatched, a replaced spell stays
  in the list one more frame and a dispelled summoner's spells are left to expire; patched, both removal calls go to
  0x68fd60, which also calls UpdateActiveSpell(null) so the active-spell record retires at once. [open (M); r40_mcp_a
  B, r40_mcp_b]
- **Fix 25, Blind** (`blind` 0x4614f0, 0x4615e8): on the player only, the effect's total is negated before it is added
  to the Blind slot (21); on anyone else it is added as it is. The hit roll takes the slot off, so unpatched, a
  blinded player hits BETTER by the magnitude. The patch removes the NEG. (The screen's darkening is the same in
  both.) App (2026-12-28): `92_wg_combat.js` `blindTerm`, with a switch. [settled; Play 2026-12-28]
- **Fix 124, creature magicka and fatigue** (`calcDerivedStats` 0x527bc0 at 0x527d4d; `MACR::setReference` 0x55a510):
  unpatched, a creature's most fatigue is worked out as an NPC's (Strength + Willpower + Agility + Endurance) when an
  attribute changes, and its magicka multiplier stays the NPC's; patched, the fatigue part is skipped for a creature,
  and the multiplier becomes its magicka / its Intelligence. The capacity formula (fEncumbranceStrMult 0x438 x
  Strength) is the same in both. [settled; Play 2026-12-28]
- Fix 80 (drain Intelligence exploit) is the other change in 0x527bc0 (0x527bef, cave 0x745980): the current / most
  magicka ratio is taken before the most is worked out again; unpatched, when the most is 0 (Intelligence drained
  away) the ratio's reader answers 1, so magicka comes back full as Intelligence returns (0x4012b0 returns 1.0 for a
  most of 0); patched, the ratio is 0 then. 0x52b9d0, once put here, holds `Actor collision box fix` and `Sliding
  after jumping fix` (5.1). [settled; Play 2026-12-28]
- **Fix 74, spell-casting fatigue** (0x514380 at 0x51546e / 0x515468): unpatched, fatigue = -(fFatigueSpellBase x
  fFatigueSpellMult x burden / capacity) x cost: the base MULTIPLIES; the patch adds the base (FMUL -> FADD, base +
  mult x ratio), the formula the settings suggest. App (2026-12-28): `92_wg_combat.js` `castStart`, with a switch.
  [corrected; r35 over r16 §5; r40_mcp_a B]
- **Fix 18, exhaust NPCs with Damage Fatigue** (0x460300 at 0x460377-0x4603b0; not in Static's full build): unpatched,
  Damage Fatigue stops at fatigue 0, so it never knocks an NPC out; Drain Fatigue has no floor (magic.md 5.4) [corrected; r73_reading_list §3 over Play
  2026-12-28 (both)]. 0x519850 and 0x519110, once tied here,
  are fixes 9, 13 and 44. App (2026-12-28): `92_wg_combat.js` `fatigueFloor`, with a switch. [settled; Play 2026-12-28]
  13 and 44. App (2026-12-28): `92_wg_combat.js` `fatigueFloor`, with a switch. [settled; Play 2026-12-28] The Drain
  Fatigue half is corrected: a Drain has no floor, unpatched too, so the switch covers Damage Fatigue only (2026-12-29)
  [corrected; r73 over Play 2026-12-28]. Open (M): whether 0x460300's floor is on the Damage path only (TODO.md
  "Drain below 0").
- **Fixes 13 and 44 in `game_attributeSpellEffect` 0x519110**: 13 (0x5194cf) shows the enemy health bar when a spell
  heals an NPC or creature; unpatched only the player's bar is refreshed. 44 (0x5193d5): unpatched, Fortify Health
  (80) from anything but an ability raises the current health only; patched it raises the most too. [settled; Play
  2026-12-28]
- **Fix 37, delayed spell crash** (`game_cellChange` 0x45cef0 at 0x45cf49): unpatched, a spell still in state 0 (being
  cast) stays in the list as the player leaves the cell; patched, every such spell whose caster is not the player is
  set to state 7. 0x4097c0 is fix 109, the hit fader (8.3). [settled; Play 2026-12-28]
- **Fix 79, Slowfall on companions** (0x45c9b0 at 0x45cb54): unpatched, a repositioned actor keeps its fall-start
  height; patched, cave 0x745990 sets the fall field (+0x22c) to -3.4e38 before the original call.
  [settled; Play 2026-12-28]
- **Fix 99, Light spell** (0x460ed0 `light`, 0x5165b0, `setLightEffectFalloff` 0x562490): unpatched, the light's
  radius is the magnitude x 22 and its attenuation the linear term 3 / radius, and the light's flicker data are reset
  through 0x5623c0; patched, magnitude x 44, the quadratic term 10 / radius^2 with no linear one. The light of a
  target bolt has radius 30 unpatched, 120 patched. [settled; Play 2026-12-28]
- **Fix 190, constant effects on NPCs after combat**: the end of combat (StopCombat 0x558720) calls 0x52d010 (at
  0x55888c), which walks the actor's equipped items and removes the effects of each constant-effect enchantment; it
  runs for every actor but (it seems) the player (M-L). The mirror 0x52cf40 adds them again, called from AddEnemy
  (0x530656) when the actor next enters combat; equip 0x4958b0 and unequip 0x496710 / 0x4968a1 handle them item by
  item. So NPCs and creatures carry their constant effects while peaceful, lose them when a fight ends and get them
  back at the next fight. The patch removes the one call. App (as of r37): the Preview keeps worn effects (the patched
  state). [settled; r37 §3, r39_settle, r40_mcp_b]
- **Fix 134, NPC enchant recharge** (`magicCastSpellSelf` 0x54a670): unpatched, an NPC's item enchantment cast on
  itself starts no recharge; patched, after the cast cave 0x745fc0 starts it when the source is an enchantment.
  [settled; Play 2026-12-28]
- **Fix 71, swift casting** (`magicCastStance` 0x54a180, `playerGameInputHandler` 0x568910 at 0x56965e, 0x569848,
  0x569976, `keybindTest` 0x406f40, the quick keys 0x6085c0): unpatched, the ready-magic key puts the spell hand up
  and Use casts; `magicCastStance` answers false when the stance was already the spell's; patched, the ready-magic key
  casts at once with the weapon in hand (one more key slot, 0x32, read), Use no longer casts, and choosing a quick
  spell does not draw. 0x54a18f (a drawn weapon is put away first and the cast refused) is fix 166's. The same input
  handler holds fix 146 (arrow de-nocker, 0x56952c: ready weapon does nothing while an arrow is held; patched it lets
  the arrow go) and fix 45 (toggle sneak, 0x5697c5: sneaking lasts while the key is held). [settled; Play 2026-12-28]

Sources: [r73_reading_list](archive/r73_reading_list.md), [r70_open_rows](archive/r70_open_rows.md), [r16](archive/r16.md), [r31](archive/r31.md), [r33](archive/r33.md), [r34](archive/r34.md),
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
- The actor's scene matrix is scaled by race weight and height (0x4e8450) and the step code (0x53e270) moves it through
  that matrix, so every pace is x race weight; the patch divides the walk to cancel that. The patch's own description: unpatched, heavier races move faster (Bosmer about
  95%, Orcs up to 135%). (0x524033 sizes a water ripple.)
  App (as of r33): `77_wg_ai.js` `speeds` uses walk x race weight, the unpatched net. [settled;
  r88_ai_and_combat §1 over r32 "Checked in Ghidra", r33]
- **Fix 155, sneaking boots penalty** (`getBootsWeight` 0x526f30, used by the sneak roll): unpatched, only worn
  CLOTHING of type 1 (shoes) is looked at, so armored boots do not weigh on sneaking at all; patched, the armor boots
  (slot 5), then the shoes. App (2026-12-28): `95_wg_play_fight.js` `stealthTerms`, with a switch. [settled; Play
  2026-12-28]
- **Fix 186, falling creatures collision** (`onDeath` 0x523aa0, `handleMovementCollision` 0x5259f0, `Falling`
  0x552a40): unpatched, the death routine asks the ground only for an actor with movement bit 13 (falling), the patch
  for bit 13 or 14 (jumping); the falling and swimming resolvers run with the global 0x7d12f9 left as it was, the
  patch clears it first; and the ground is looked for within 32 (0x7b1e1c), the patch 128 for a falling actor.
  [settled for the tie; open (M) for the bits' names; Play 2026-12-28]
- **`setupCollision` 0x52b9d0**: `Actor collision box fix` (0x52bc62): unpatched, an actor's collision box is half its
  bounds wide and deep; patched, an NPC's and the player's is 0.63 of that. `Sliding after jumping fix` (0x52bd2d,
  0x52bdb5): two factors taken out of the box's height sums. Their numbers are not known. [settled for the tie; open
  (M) for the widths, (L) for the sliding one; Play 2026-12-28]
- **Fix 152, first-person swim** (`selectActorAnimIdle` 0x53ded0, `SelectMovementGroup` 0x53f2d0): unpatched, the
  swim idle (group 0x0d) and the swim / ready branches (flag 0x800 and the 0x30 block) need a virtual check (+0xac);
  patched, the check is dropped for the idle and for the first two movement blocks (the later two keep it), and
  0x4c27c0 loads the first person's swim groups. [settled for the tie; open (M); Play 2026-12-28, r40_mcp_b]

### 5.2 Fights, allies and voice
- **Fix 179, followers defend at once** (`ComputeFightScoreAgainstTarget` 0x530a20 at 0x530ab9 / 0x530ac3): unpatched,
  the ally loop looks at the wrong actor (ECX instead of EDI) and calls "is ally in combat with target" with the wrong
  object; patched, EDI and the target's +0x80 list. The fight-score formula (iFightDistanceBase 0x49e,
  fFightDistanceMultiplier 0x49f, fFightDispMult 0x4a1, the werewolf bonus 0x4df, the guard rules) is the same in both
  builds; only the ally loop changed. [settled; Play 2026-12-28, r40_mcp_a C, r34]
- **AddEnemy 0x530470 (0x53065b) is fix 119**: unpatched, the Attack voice line on combat start is said only by kind 1
  (NPC); patched, by every kind except the player (2). It gates the line only; who is added as an enemy is the same in
  both. [settled; Play 2026-12-28]
- **Fix 119, creature voiceover**: `BeginAttackSwing` 0x5411c0: unpatched, the Attack line only when the attacker is
  kind 1 and the target is not a creature (kind != 0); patched, every attacker kind except 2, same target test.
  `ComputeGreetingScore` 0x530df0 (0x530dff): the first test, a byte of the actor at +0x228 that stopped the greeting
  when 0 (a creature), no longer stops it, so creatures get a greeting score. Kind byte +0x228: 0 creature, 1 NPC,
  2 player. [settled (the byte's meaning M); r40_mcp_b, r40_mcp_d, r40_mcp_a C, r39_ranged]
- The unpatched voice-line routine `sayDialogueVoice` 0x528f80 has no clock: a line is said only when none of the
  actor's temporary sounds is playing, its fatigue is not below 0, it is neither knocked down nor out, and (in a cell
  with water) its head is above it; how often is up to the callers (fight start, a blow taken, a swing, a cast, a
  crime seen, the idle step). [settled; r40_mcp_d, r52_dialogue §4]
- **Fix 15, stealing from a knocked-out NPC** (`Reference::activate` 0x4e9610, 0x4eab5c-0x4eab67): unpatched, a
  knocked-out NPC is searched only if its fight score against the player (0x530a20) is exactly 0; one that would fight
  gives the message GMST 0x3d and nothing opens; patched, any knocked-out one is searched. [settled for the tie and
  the change; open (M) for the effect in words; Play 2026-12-28]
- **Fix 115, confiscated items** (`checkTheft` 0x52c010 and six others, first read as fix 15): what is stolen is kept
  as a list on the item and its owner. Unpatched, taking a thing the owner lies dead or dying over is never a theft
  (the state test 0x52c311), a second theft of a thing already stolen counts again, and at the jail and at a fine only
  stacks with item data are looked at; patched, a thing already on the list (0x745fe0) is no new theft. [settled for
  the tie and the change; open (M) for the effect in words; Play 2026-12-28]
- **Fix 149, safe dispose corpse** (`ui_showContentsMenu` 0x5b4220, 0x5b440b; first read in the death routine
  0x523aa0, which is fix 186): unpatched, Dispose of Corpse shows whatever state the body is in; patched, it is hidden
  until the body's state is 0x13 (dead, the fall done). [settled; Play 2026-12-28]
- **Fix 96, weapon reach** (`getActorAttackReach` 0x5584c0): unpatched, a melee weapon's reach of 1.0 or less counts
  as 1.0, and fHandToHandReach is used only when no weapon is out AND no spell is chosen (+0x378 empty); an unarmed
  actor with a spell chosen reaches 1.0; patched, a reach is taken as it is, and the hands' case tests the action
  state (< 10) instead. App (2026-12-28): `92_wg_combat.js` `reach`. [settled; Play 2026-12-28]
- **Fix 72, blight storm disease** (`WeatherBlight::simulate` 0x44efb0, 0x44f266; first read as a reach clamp):
  unpatched, each frame of a blight storm a roll under (transition x the storm's Disease Chance x frame time), while
  the transition is at or under the disease's threshold, gives the PLAYER one of the weather's blight diseases,
  whatever the cell's shelter or the player's resistance (the spell is added straight to the list). The patch jumps
  over it. [settled; Play 2026-12-28] The threshold is a constant 1, so it always passes. [corrected; r73_reading_list §6.1]
  App (2026-12-29): `95_wg_play_fight.js` `blightStep`, switch 72. [settled; r73_reading_list §6.1, r75_play_plan_and_open_rows §6.1]
- **Fix 134, flee distance** (`UpdateFleeMovement` 0x549da0): unpatched, flee stops when the distance to the foe
  reaches a threshold built from a combat-distance setting (index 0x4b4), scaled by (index 0x501 + 1) for an airborne
  foe, compared to the attack reach, and capped at 1000 -> infinite; patched, the threshold is the single setting index
  0x502. [settled; r40_mcp_b]
- MWSE patches 0x549e76 (flee) and 0x5339d8 (wander) against a path grid with zero nodes. In the unpatched game flee
  divides by zero there; 0x5339d8 is no node pick. [corrected; r69_open_rows §7 over r47_review]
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
- **Fix 191, NPC AI shield switch** (`wearItem` 0x52c770 at 0x52c8fa; `selectShieldForWeapon` 0x5379e0 at 0x537a1f /
  0x537a27): unpatched, putting a shield on writes it as the readied shield even with a two-hander out, and the choice
  of a shield gives up when the weapon's group is not one of the one-handed ones; patched, neither. 0x52cb93
  (`setReadiedWeapon`) is fix 76: unpatched, taking the weapon off sets the flag that plays the put-away; patched it
  does not. 0x52c460 is fix 46. [settled for the tie and the change; open (M) for the effect in words; Play
  2026-12-28]
- **Fix 150, shield hit location** (`applyAR` 0x54d820, 0x54d993-0x54d9f6): unpatched, d100 30-39 is the shield; with
  no shield worn that hit lands on bare skin (no wear, the player practises Unarmored); patched, it falls to the
  cuirass (30-34) or the left pauldron (35-39). Everything else of the split is the same. **Fix 3, Unarmored**, the
  same function at 0x54d87d: unpatched, with no armor piece worn at all the damage passes unchanged, with no roll, no
  minimum and no hit sound; patched, the bare slots' rating counts. App: `92_wg_combat.js` `armorWear`, `armorRating`
  are the unpatched game's. [settled; Play 2026-12-28]

### 5.3 Damage
- **Fix 74, the weapon damage's Strength term** (`ComputeSwingDamage` 0x556660, 14 bytes): unpatched, weapon damage x
  (0.5 + 0.01 x Strength); fDamageStrengthBase / Mult are read only by the tooltip; patched, x (fDamageStrengthBase +
  0.1 x fDamageStrengthMult x Strength), equal at default settings. [settled; r40_mcp_b, r38]
- **Fix 159, probe quality** (`attemptPickProbe` 0x4eb160, 0x4eb499; first read as fix 74): unpatched, a trap's chance
  is (Security + 0.2 Agility + 0.1 Luck + fTrapCostMult x the trap's cost) x the probe's quality x the fatigue term,
  so a better probe also multiplies the trap's part; patched, fTrapCostMult x cost is added after the product. App:
  `95_wg_play_fight.js` has the unpatched one. [settled; Play 2026-12-28]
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
- **`Creature armor damage fix`** (`applyPhysicalHit` 0x5568f0, 0x556a5f): the word handed to `applyAR` as "wear the
  armor" starts as 0 when the blow has neither a weapon nor a projectile. So unpatched, claws, and fists on a downed
  NPC, never wear the victim's armor; the hit's sound and the player's armor skill still come. Patched, they wear it.
  App (2026-12-28): `92_wg_combat.js` `armorWear`. **Fix 111** (weapon resistance; not in Static's full build) is the
  same function's 0x55697b / 0x556997: unpatched, an enchanted weapon passes Resist Normal Weapons. [settled; Play
  2026-12-28]
- **Fix 75, creature armor rating** (the creature's `calcOverallAR` 0x52e2c0 and `applyAR` 0x558660): unpatched, a
  creature's rating is always 0 and a blow on it is max(damage, 1), so the Shield effect does nothing for a creature;
  patched, damage^2 / (damage + its Shield, +0x338). App: the unpatched game's. [settled; Play 2026-12-28]
- **Fix 135, ammunition fixes** (`onReleaseProjectile` 0x5590e0; the weapon-type table at 0x7a8c3c; the tooltip
  0x590d90): unpatched, letting go with no arrow held leaves by another exit, and arrows and bolts have no skill in
  the table (-1); patched, Marksman (23). **Fix 168, avoid blame for NPC deaths** (`knockdownTestAndReportCrime`
  0x557840, 0x557b26): unpatched, the blow that kills an NPC is the player's murder when the victim's enemy list holds
  the player OR is empty, whoever or whatever struck it; patched, only when the list holds the player. App:
  `73_wg_scripts.js` (the death) is the unpatched game's. **0x550df0 (`WalkingVsActivator`, 0x550f1c) is fix 134**:
  unpatched, a door with a lock record that is NOT locked stops an NPC (it neither opens it nor tries); patched, it
  opens. App: `95_wg_play.js` `npcDoor` is the unpatched game's. [settled; Play 2026-12-28]

Sources: [r16](archive/r16.md), [r32](archive/r32.md), [r33](archive/r33.md), [r34](archive/r34.md),
[r38](archive/r38.md), [r39_ranged](archive/r39_ranged.md), [r40_mcp_a](archive/r40_mcp_a.md),
[r40_mcp_b](archive/r40_mcp_b.md), [r40_mcp_d](archive/r40_mcp_d.md), [r47_mwse_ida](archive/r47_mwse_ida.md),
[r47_review](archive/r47_review.md), [r48_combat_stats](archive/r48_combat_stats.md), [r52_anim](archive/r52_anim.md),
[r52_dialogue](archive/r52_dialogue.md), [r52_misc](archive/r52_misc.md), [r58_open](archive/r58_open.md),
[r69_open_rows](archive/r69_open_rows.md)

## 6. AI packages and NPC behaviour (fix 134)

- **The NPC light pick** (0x524e40, at 0x524fba): unpatched, the first LIGH in the inventory, carriable or not (a type
  test only); patched, also needs Can Carry (+0x6c & 2). r30 §5 had read the patched rule; r32 had found it at odds
  with the patch's description (unpatched NPCs try to equip non-carry lights at night). App (as of r33): `npc.rs`
  `choose_kit` takes the first light (`WearDef.light`). Fix 134. [corrected; r33 over r30 §5 and r32 "Checked in Ghidra";
  r40_mcp_a C]
- 0x52c770 and 0x5259f0, once put under fix 134, are fixes 180 / 191 and 186. [settled; Play 2026-12-28]
- **AIActivate update** (0x536480): unpatched, within 128 units the actor activates the target but the done flag is not
  set, so the package keeps running; patched, it activates (with a new extra argument), clears the package target
  (+0x50) and sets the done flag (+0x30), so the package ends. Fix 134. [settled; Play 2026-12-28, r40_mcp_a C]
- **AIActivate's clean-up** (`AIPackageActivate::Cleanup` 0x5363f0, fix 134; first read as the package's start): run
  once as the package ends. Unpatched, the actor's stored position becomes the activated thing's when the package
  still has a target, else the actor's own; patched, always the actor's own, and the actor's record is marked changed.
  [settled; Play 2026-12-28]
- **AIFollow's and AIEscort's start** (`AIPackageFollow::Initialize` 0x535880, 0x5359fe; the listed 0x5357e0 is the
  setter before it; fix 134): unpatched, a started package answers "usable" at once, whatever the actor's state;
  patched, it answers whether the actor is neither knocked down nor out (0x527580). [settled; Play 2026-12-28]
- **0x565090 (`AIPlanner::simulatePackages`, fix 134)**: the same steps in both builds; the patch makes room for one
  test, that the planner still has an actor before its package index is written (+0x104): unpatched, a package that
  removed its actor crashes there. [settled; Play 2026-12-28]
- **Fix 95's other half, voices** (`updateSounds` 0x48b000 at 0x48b44b, 0x48b7b3; `removeSound` 0x48c0d0; cave
  0x745de0; first read as fix 76): unpatched, any sound of the actor that ends or is removed resets the actor's lip
  sync (0x4706a0 with -1), so SayDone turns true while the voice still plays; patched, only the voice's own does. Fix
  76 is one branch in `setReadiedWeapon` 0x52cb70 (5.2), and 0x402730 is fix 38. [settled; Play 2026-12-28]
- **Fix 47, spell deselection** (`unequipItem` 0x496710 at 0x496800, cave 0x736818): unpatched, when ANYONE takes an
  item off, the player's magic menu is refreshed for it, which can clear the player's chosen spell; patched, only the
  player's own. 0x499370 is **fix 160** (RemoveItem weight): unpatched, the item's weight is taken off the actor's
  burden before the item is looked for, so removing a thing the actor does not have still lightens it; patched, only
  when it is found. 0x49b007 (`fillSoulGemForActor`) is fix 23: unpatched, a gem filled in anyone's pack gets a tile
  in the player's inventory. [settled; Play 2026-12-28]
- **Fix 195, skill experience modifier** (`setupDataFromNPC` 0x54ccc0, its call at 0x54cd08; new code 0x4012d8): every
  time the player's numbers are set from the record (load, race, class and character review), each skill gets its base
  and current, then the class's five major skills type 0 and its five minor ones type 1 (+0xc). Unpatched, the type of
  a skill that is in neither list is left as it was; the constructor's is misc (2), so a skill that was major or minor
  in a class accepted EARLIER in character creation keeps gaining experience at that class's rate until the game is
  loaded again; patched, all are set to misc first. 0x496eb0, once put here, is fix 158 (GetWeaponType). [settled;
  Play 2026-12-28]

Sources: [r30](archive/r30.md), [r32](archive/r32.md), [r33](archive/r33.md), [r40_mcp_a](archive/r40_mcp_a.md),
[r40_mcp_b](archive/r40_mcp_b.md), [r40_mcp_c](archive/r40_mcp_c.md), [r40_mcp_d](archive/r40_mcp_d.md),
[r52_rest_level](archive/r52_rest_level.md)

## 7. Equipment, inventory, services and dialogue

- **Fix 88, Argonian clothing** (0x4d9e10, 2 sites calling 0x745ac0): unpatched, the female / male body-part model is
  chosen by the female flag alone; patched, if the race name (vfunc +0x60) is "Argonian" the female flag is ignored
  (male variants). [settled; r40_mcp_a C]
- **`equipItem` 0x4958b0**: fix 157 (0x495bb6, 0x495c54, 0x496264), 66 (0x495a5b-0x495a8b) and 142 (0x496105: a
  two-hander takes the shield off; unpatched it takes off only a light; not in Static's full build). The
  light-replaces-shield rule stands as r30 read it. [settled; Play 2026-12-28, r34, r33]
- **Fix 157, gloves with bracers** (0x4958b0 at 0x495bb6, 0x495c54, 0x496264): unpatched, a clothing glove and a worn
  bracer or gauntlet of that hand take each other off; patched, only a gauntlet and a glove do. **Fix 49, bound
  items** (`game_swapBoundGauntlets` 0x465c40, `game_swapBoundArmor` 0x465de0, `game_boundWeapCleanup` 0x4658f0, first
  put under 157): unpatched, what a bound gauntlet displaces is looked for in the gauntlet's own slot only, so bracers
  and gloves (and shoes under bound boots) are not put back when it ends, and a bound weapon's end does not draw the
  old one while the actor is down; patched, gauntlet, then bracer, then glove, and shoes. [settled for the tie and the
  change; open (M) for the effect in words; Play 2026-12-28]
- **Fix 66, on-use ring extra slot** (0x4958b0 at 0x495a5b, 0x495a79, cave 0x736fd4; `equipOnLoad` 0x495110):
  unpatched, an actor wears two rings; a third takes the first of them off; patched, putting on a ring whose
  enchantment is cast when used is counted one less, so a third fits, and three are kept on load. [settled; Play
  2026-12-28]
- **Fix 23, inventory bugs** (`unequipItem` 0x496710 at 0x496950, 0x49ac30, the contents and inventory menus 0x5b4790,
  0x5b4d70, 0x5b5d00, 0x5b67e0, 0x5cbae0 with new code 0x5cbc80, 0x5ce130): unpatched, taking one of two alike things
  off finds the tile by the item alone (0x633e80), so the wrong one of two equal rings is unmarked; a count over 9999
  is written in full; and the armor rating's text is not worked out again on every change; patched, the tile is found
  by item, data and the worn mark, large counts are shortened, and the rating is refreshed. 0x50ef95 is fix 125
  (PositionCell). [settled for the tie and the change; open (M) for the effect in words; Play 2026-12-28]
- **Fix 123, PlaceItem** (`relocateReference` 0x50edd0, 0x50ef25): the moved reference is marked changed before it is
  put in its cell; unpatched it is not, so its new place can be lost on saving. **Fix 182, auto-stack ammunition**
  (cave 0x745f90; `activate` 0x4ea75d, Take All 0x5b719b, the inventory 0x5cb70b; first put under 23): unpatched,
  arrows picked up that are the same as the readied ones lie in the pack as a stack of their own until equipped;
  patched they join the readied stack. [settled for the tie and the change; open (M) for the effect in words; Play
  2026-12-28]
- **Fix 113, inventory sounds** (`playItemUpDownSound` 0x411050, the potion maker 0x59c030, eating 0x5d1b40,
  `levelSkill` 0x56bbe0, `onTrain` 0x618190): unpatched, axes use the bows' sounds, thrown weapons the blunt ones',
  and potions share the swallow sound; patched, a table by type. [settled for the tie; open (M) for the table; Play
  2026-12-28, r40_mcp_a D]
- **Fix 135, ammo tooltip** (0x590d90, the item tooltip builder): unpatched, no damage for ammo; patched, cave 0x736670
  reads AMMO as WEAP so the damage range prints; the builder also uses cave 0x73658c and cave 0x7457b0 (adds a row).
  [settled (the cave, H); r40_mcp_b]
- **Fix 122, ammunition** (`decreaseTileCount` 0x5d0fc0; 0x5cbae0 is fix 23): unpatched, the item's count is lowered
  only when the inventory menu exists; patched, always. [settled for the tie and the change; open (M) for the effect
  in words; Play 2026-12-28]
- **Fix 85, armor indicator** (`ui_showInventory` 0x5d1ad0, 0x5d1b35; 0x5ce130 is fix 23): unpatched, opening the
  inventory does not work the armor rating out again; patched, it calls 0x5cdc30 as it shows. [settled; Play
  2026-12-28]
- **Fix 11, transparent clothes in the inventory** (paper doll; `draw` 0x42de10, `setupCharacterImageRT` 0x430130,
  `pickItemSlotFromRT` 0x430890, 0x5cd2a0, 0x6aeb80, 0x6aef90, 0x6ad0a0, 0x6ad890, 0x6c2680): unpatched, the figure is
  copied without alpha, near-black pixels (each channel at most 0x23) counting as background; patched, a 32-bit copy
  keyed on one colour (0xff010000), with alpha test and blend set while it is drawn (caves 0x736400, 0x736600,
  0x736628). [settled for the tie; open (M); Play 2026-12-28, r40_mcp_b, r40_mcp_a D]
- **Fix 33, training price** (`ui_showTrainingWindow` 0x617b20, `onTrain` 0x618190, the stats tooltip 0x627d70):
  unpatched, everything is by the CURRENT value: the trainer's three best skills, the price (iTrainingMod x the
  player's skill), the refusal when the player's is above the trainer's, and the test against the governing attribute
  (0x618314); patched, the base value (cave 0x736760) for all but that last test, and a trainer no better than the
  player refuses. App (2026-12-28): `95_wg_play_services.js` `trainValue`, with a switch. [settled; Play 2026-12-28]
- **Fix 34, travel price** (`onClickDestination` 0x6195f0; the list 0x619170): unpatched, the fare is the price x the
  followers when there are any (the player is not counted), and a guild guide's flat fare is not bartered; patched,
  price + price x followers, bartered once (cave 0x736918). [settled; Play 2026-12-28]
- **Fix 65, soul gem value** (0x5a46e0; also the tooltip 0x590d90): unpatched, a filled gem is worth its value x the
  soul; patched, 0.0001 x soul^3 + 2 x soul, whatever the gem. [settled; Play 2026-12-28]
- **Fix 2, mercantile** (`determineBarterPrice` 0x52aa50; repairs 0x6155c0): unpatched, the two sides' terms weigh 0.5
  each and a selling price is held at or under the buying one, and anything costs at least 1; patched, 0.25 each, no
  hold, and an item of value 0 stays 0 (a repair still at least 1). [settled for the tie and the change; open (M) for
  the effect in words; Play 2026-12-28]
- **Fix 77, pickpocket** (`pickPocket` 0x52afd0, `pickStack` 0x5b4d70, `closeMenu` 0x5b7330). Unpatched, with T(x) =
  (Sneak + 0.2 x Agility + 0.1 x Luck + add) x the fatigue term: t = 2 x T(player) - T(victim), add for the victim 10
  x fPickPocketMod x d, d = the item's value x the whole stack's count (0 as the window closes); under Sneak /
  iPickMinChance, that is the chance, else min(t, iPickMaxChance), each cut to a whole number; it goes well when a
  roll 0..99 is at or under it. Patched, d is the weight x 200 (at least 1) x the count, -50 at the close, and t =
  Sneak part x fatigue - 1.6 x the victim's Sneak x its fatigue - d's term + iPickMinChance. App:
  `95_wg_play_items.js` `caught` is the unpatched one. [settled for the unpatched game; open (M) for the patched sum;
  Play 2026-12-28]
- **Fix 277, better haggling** (0x5a73d0, body rewritten, 62 B): unpatched, each click steps the haggle value
  (0x7d287c) by +/- 1; patched, by 100 when a modifier flag (bit 4 of a UI flags word) is set, else 1, then the
  follow-up update. [settled; r40_mcp_c]
- **Fix 170, barter haggle** (`ui_barterIncrHaggle` 0x5a7b70, `ui_barterDecrHaggle` 0x5a7c40): unpatched, holding a
  haggle button adds frame time x 100, at most 10, to each step; patched, x 1000, at most 100. 0x5def50 is **fix 140**
  (improved loading speed: `ui_updateLoadingBar`): unpatched, the loading bar is redrawn whenever its whole number
  moves; patched, at most every 50 ms. [settled; Play 2026-12-28]
- 0x5b4d70 (`ui_MenuContents_pickStack`): fix 77 at 0x5b56ae, 115 at 0x5b5597, 23 at 0x5b52d6 / 0x5b5a9b. [settled;
  Play 2026-12-28]
- **Fix 273, ownership tooltip**: 0x592db0 is new code in a former data hole (84 B), a helper of the tooltip builder
  0x590d90: it compares the owner id, returns -1 / 1 / 0 and writes the strings Permitted or Owned. [settled;
  r40_mcp_c]
- **Fix 126, telekinesis** (`checkBaseObjectActivation` 0x41d210, 0x41d7a8; first read as fixes 106 / 70): unpatched,
  Telekinesis lengthens the reach for every kind of thing, people and creatures too; patched, not for an NPC or
  creature, and a door by its own test. **Fixes 106 and 70, hidden locks and traps** (the tooltip 0x590d90 at 0x5913de
  / 0x5915f5; 70 also `activate` 0x4eb12e and `attemptPickProbe` 0x4eb160): unpatched, the tooltip shows the lock
  level and that a thing is trapped; neither is in Static's full build. [settled; Play 2026-12-28]
- **Fix 84, service refusal filtering** (`filter` 0x4b0190 at 0x4b1242; the seven service buttons 0x5beffa-0x5bf60a):
  unpatched, each service button asks the Service Refusal topic with the same number (1), and the filter's Choice test
  there only asks that the dialogue menu is open; patched, each button passes its own (0x11 barter, 0x12 repair, 0x13
  spells, 0x14 training, 0x15 travel, 0x16 spellmaking, 0x17 enchanting), which the entry's Choice is then compared
  with (1 to 7). [settled; Play 2026-12-28]
- **Fix 52, Intimidate** (`persuade` 0x529d10, 0x52a5f9): unpatched, an Intimidate that works by less than
  iPerMinChange leaves the shown change at 0 and puts -iPerMinChange in the other number, which is then overwritten;
  so disposition does not move; patched, it rises by iPerMinChange. App: `95_wg_play_services.js` `outcome` is the
  unpatched one. 0x4d2f40 is fix 27 (8.4). **Fix 19, disposition** (`modDisposition` 0x4d5d20, 0x4d5d7d): unpatched,
  when the changed disposition comes over 100, the base value is lowered until it is 100; patched, the base keeps the
  whole change. [settled; Play 2026-12-28]
- **Barter**: `Permanent barter disposition changes` (`ui_onBarter` 0x5a6f90, 0x5a70fd / 0x5a735b): unpatched,
  iBarterSuccessDisposition and iBarterFailDisposition change the talk's own disposition, gone when it ends; patched,
  the permanent one. `Merchant equipping fix` (0x5a720e): unpatched, after a sale the merchant takes everything off
  and dresses again from what it now has, the goods it bought included; patched, not. Fix 139 (barter gold reset,
  `ui_buildBarterMenu2` 0x5a2f00, `ui_showDialogMenu` 0x5be3d0): unpatched, the day's gold is looked at when the
  barter window opens; patched, when the dialogue does. [settled for the tie and the change; open (M) for the effect
  in words; Play 2026-12-28]
- **Repairs and recharging**: fix 93 (`game_attemptRepair` 0x60ecd0, the list 0x60d580): unpatched, the chance is
  DIVIDED by the fatigue term, and bound and conjured things can be repaired; patched, multiplied, and they are left
  out. Fix 91 (`game_rechargeWithSoulgem` 0x60ee80): unpatched, x = (Enchant + 0.2 x Intelligence, 1 to 20 + 0.1 x
  Luck, which counts as 1 when it is over 10 or under 1) x the fatigue term; a roll 0..99 at or over x fails, and a
  lower one gives roll / x of the soul; patched, x against half the roll, and 60 to 100 percent of x. [settled; Play
  2026-12-28]
- **Fix 105, empty messages** (0x5f90c0, the message display): unpatched, the display time = text length x a per-char
  constant (or GMST 0x43b) by two separate paths, with no empty-text test; patched, one length x constant path, and an
  empty text is skipped (the FPU cleaned). 0x5a5430 and 0x5cc720 are fix 272 (the filters'
  text match). [settled; Play 2026-12-28, r40_mcp_c]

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
- Fix 1 is 0x40fa30, 0x4dcbb0, 0x4dd6a0, 0x4e0ab0, 0x4e1400, 0x4ff815 (`copyScriptData` 0x4ff700) and the console's
  part of 0x5028a0: the slot in the top byte, the moved reference's match on the low 24 bits, and Keep Replaced Refs
  (§3.7). Not fix 1: 0x4bbc30 and 0x4c7fd0 (fix 256: the mark stamped into the save's map picture says it is a large
  map), 0x495110 (66), 0x48cfb0 (36), 0x4e5560 (102, mod removal: unpatched, a loaded actor flag is taken over as it
  is; patched, its bit 0 is set) and 0x495690 (98, below). [settled; Play 2026-12-28]
- App (as of r35): Gardenfell `RefNum::resolve` resolves the patched way; the build warns when a master of the patch
  whose references it changes or whose cells it takes has a place that ANDs wrong with its load place
  (`build::master_slot_warnings`), and "Declare the plugins in between as masters" (`Plan::fill_masters`) removes the
  cause. [settled; r35]
- Cell loading 0x4dcbb0 otherwise, base animations 0x4c27c0 (its 0x4c2ac9 change is fix 152, the first person's
  swim groups), and r13's 0x536463 (a CS address) stand. [settled; r35, r40_mcp_a Z]

### 8.2 Animation
- **Fix 132, bone sets** (`SplitSkeletonBodyParts` 0x46bb50, 2 ranges): unpatched, each listed bone name is matched
  exactly (`_stricmp`), first match only, and a bone in no list (Shield Bone, extra bones) is driven by no slot;
  patched, a substring match (via the `strstr`-style import 0x746264) and every match. App (as of r35): `bone_group`
  matches by substring and puts Shield Bone with the left arm, closer to the patched game; only a skeleton with bones
  outside the lists shows the difference. [settled; r35, r40_mcp_a D]
- **Fix 101, run groups** (`calcRootMovement` 0x46fd80): the patch changes table bytes 0 -> 1, merging switch cases.
  The unpatched game has no run-group branch: the 84-case switch only picks the movement groups (looped class 1, table
  0x78b0a8) and logs an error when the speed came out 0 and the node is not the player's first-person one; the
  run-group merge MWSE mentions is Code Patch code. The fix is `Slow movement anim fix`. [settled for the unpatched game; open (M) for the fix number;
  r52_anim §1, r47_mwse_ida, r40_mcp_a Z]
- **Fix 163, bow sound glitch** (`PlayAnimationSoundEvent` 0x46f4e0 at 0x46f4ff-0x46f51a, a stub at 0x46f908):
  unpatched, on a group change the "last sound played" index is compared with a byte, so the sound plays again after
  the movement animation ends; patched, the compare is against the previous group's stored index, and when equal the
  previous slot is copied (a repeat suppress). [open (M); r40_mcp_a D]
- **Head tracking**: the change at 0x46fd6d is new code of fix 30 in the padding after `UpdateHeadTracking` 0x46f910;
  the tracking routine is unchanged. 0x56f4d0 (cave 0x7362e0) is fix 29, particle effects. [settled; Play 2026-12-28,
  r34]
- **Fix 187, morpher controller** (`OnPreDisplay` 0x717370, `Update` 0x725e80): unpatched, a morpher's controller
  takes the time as it is and works its targets out before it is shown; patched, the time is scaled by the
  controller's own start and frequency first. **Fix 12, enchant glow in fog** (`setBlendingState` 0x6b5640, cave
  0x7364e0, first read as 187): unpatched, an added-light layer (blend mode 2) is fogged like the rest, so an
  enchanted thing glows as a fog-coloured shape in the distance; patched, black fog for it. 0x6b6f70 is fix 39 (8.4).
  [settled for the ties; open (M) for the words; Play 2026-12-28]
- **Fix 131, bump and reflection maps' local light** (`updateRenderer` 0x6c1b00, cave 0x736f80, first read as
  animation): texture stage operations 2 and 7 become 4 and 0x19 for one kind of layer. [settled for the tie; open
  (M); Play 2026-12-28]
- 0x54d330 (`getRdyWeaponAnimGroup`) itself is unchanged; the changes listed at it are `applyAR`'s, 0x54d820 (fixes 3,
  38, 150; 5.2, 8.3). [settled; Play 2026-12-28]

### 8.3 Sound
- **Fix 183, sea water sound** (`updateWaterSystem` 0x48a560 at 0x48a923; `readINIData` 0x51bb30; new code 0x402b42):
  unpatched, the near-water loop's volume is linear in the points of water near, and NearWaterRadius and
  NearWaterPoints are read as the ini has them; patched, a log2 volume, at least 2000 and 10. **Fix 116, water
  environment sound** (0x48a63b; `removeSounds` 0x48c720): unpatched, an exterior-like interior asks another field of
  the world's data (+0x90) for its water loop's name than the exterior does (+0x70), and the near-water loop's pointer
  stays after the sound is deleted; patched, neither. [settled for the tie and the change; open (M) for the effect in
  words; Play 2026-12-28]
- **Fix 7, StreamMusic and the master volume** (`MusicEvent` 0x403650, `initialize` 0x417880, the options' write
  0x4293a0, new code 0x403b14): unpatched, a new track can start at full volume whatever the slider, the master slider
  is not read from the settings at the start, and one volume is written under another's key; patched, the slider's
  value is kept and used. **Fix 87, scripted music uninterruptible** (`game_streamMusic` 0x45c930): unpatched, a
  StreamMusic track is ended by the explore and battle music and starts with no fade; patched, the music state byte
  (+0x350) is 2 and it fades in over 1000 ms. [settled for the ties; open (M) for the words; Play 2026-12-28,
  r40_mcp_a D]
- **Fix 181, Doppler** (`cellChangeToExterior` 0x4897e0, `updateSounds` 0x48b000 at 0x48b0f6; 0x403727 is fix 7):
  unpatched, going outside sets a sound factor of 2.0 (taken to be the Doppler shift's) and the listener's movement is
  read each frame; patched, both are jumped over. [settled for the tie; open (M) for the words; Play 2026-12-28]
- **Fix 109, hit fader** (`completeImmediately` 0x4097c0, 0x40982b): unpatched, a fade ended at once has its time
  (+0x28) set to 0 first; patched, that store is left out, so the red flash of a hit fades away as it should. [settled
  for the tie and the change; open (M) for the sight; Play 2026-12-28]
- **Fix 38, gameplay sounds from the load screen on** (`applyAR` 0x54d820 at 0x54d906 / 0x54d96a, the blocked blow
  0x556f40, `DuplicateSoundBuffer` 0x402730): unpatched, an armor hit plays at full volume (250) when the armor took
  at least twice what was left (corrected from "more than"; r73_reading_list §6.2, r111), whatever the sliders, and at
  (200 + the whole part of 50 x the swing's strength) / 250 of the
  sliders otherwise; a blocked blow's volume (the sliders' less a part by the swing, less 10) wraps round to loud when
  it falls under 0; and a copied sound buffer keeps the last volume set; patched, the sliders always count, 0 is the
  least, and a copy starts at the buffer's own. 0x56bbe0 is fixes 110 and 113, 0x60ee80 fix 91. [settled for the tie
  and the change; corrected for the armor hit's compare, r73_reading_list §6.2, r111; open (M) for the rest of the effect
  in words; Play 2026-12-28, the armor hit 5.0.11 `92_wg_combat.js` `armorHitVolume`]
- **Fix 32, water walking** (`waterImpact` 0x5620d0, 0x562125, cave 0x736cb0; first read as a volume): as an actor
  that was falling comes into water, the fall's start height (+0x22c) is left as it was; the patch sets it to the
  actor's height then. The fall damage at `MACT`'s landing (0x5295d0) takes that field less the height now and clears
  it only outside water, so unpatched, a caster of Water Walking who rises from the water can be hurt by the fall that
  ended in it. The sounds there (DefaultLandWater) are the same in both. [settled for the change; open (M) for how the
  lift ends in a landing; Play 2026-12-28]

### 8.4 Weather, rendering, camera
- **Fix 128, rain and snow collision** (`loadPrecipitationParticles` 0x43c030; 0x451ac0, 0x451d60, 0x452300, 0x4525d0,
  calling 0x736240-0x736280): unpatched, particles fall through statics; patched, each droplet runs a collision query
  (0x6f3050) at its position + 2048 and ends if it hits, and rain is drawn at size 3 instead of 10. [settled; Play
  2026-12-28, r40_mcp_a D]
- **Fix 27, lighting fixes** (`updateLightingForReference` 0x485e40, `dropItem` 0x49b090, `game_dynamicLightTest`
  0x4d2f40, `updateDynamicLightSource` 0x5616a0; 0x430890 and 0x430130 are fix 11): unpatched, a light is tested
  against a thing's centre as if it had no size (compared with 0, patched with its radius), a dropped light is not
  given the light update, and a carried light tests the player's own data on every actor's move. [settled for the
  ties; open (M) for the words; Play 2026-12-28]
- **Fix 29, particle effects** (0x709710, the particle / matrix update): cave 0x736f40 normalizes three axis vectors
  (removing scale from the rotation) before the base call. [open (L-M); r40_mcp_b]
- **Fix 39, splash and title 32 bpp** (`FindMatchingPixelFormat` 0x6b6f70; 0x42de10 is fix 11): unpatched, a picture
  whose format the card does not have takes one of two stand-ins, the patch the other one (by the patcher's name for
  it, the finer). [settled for the tie; open (M) for the words; Play 2026-12-28]
- **Fix 133, camera clipping** (`GUESS_CameraBoomCollision` 0x5434f0, 894 bytes vs 1017): unpatched, the camera boom
  casts two rays, and the second (an extra pass over hit objects whose flag lets them block) shortens the boom when
  NPCs or activators are in view; patched, the second pass is removed, so only the first ray (static geometry) shortens
  it. [settled; r40_mcp_b]
- **Fix 130, over the shoulder** (`updateCameraMode` 0x542570, 0x542bcf): unpatched, the third person camera sits
  straight behind (one offset, a negated constant); patched, 18 to the side and -73 behind. **Fix 267, UI display
  quality** (`configUIScaling` 0x40f2a0, `initialize` 0x418b61 / 0x418c14; first read as the camera): the interface's
  planes are shifted by half a pixel and never turned. r5's 75-degree FOV (0x542a26, 0x542c04) is unchanged. [settled
  for the tie and the change; open (M) for the effect in words; Play 2026-12-28]
- **Fix 89, vanity camera lock** (`updateCameraMode` 0x542570, cave 0x745aa0; `updateCameraTransforms` 0x542e60, cave
  0x745e24): unpatched, the vanity view lasts while its key is held; patched, a tap turns it on and off (key state XOR
  0x7d00c4), and the distance has other limits. [settled for the tie and the change; open (M) for the effect in words;
  Play 2026-12-28]
- **Fix 35, reflections on skinned models** (`applyEnchantEffect` 0x410b00; `setupHumanoidNodes` 0x4a1760 at 0x4a1ab2,
  cave 0x736350; first read as fix 98): unpatched, an enchanted thing's shine is put only on a shape that has no
  texture effect list, and a skinned figure's list is not carried over; patched, a figure's is. **Fix 98, animated
  container crash** (`releaseContainerSceneNode` 0x495690, 0x49570c / 0x49578a): two reference counts of the scene
  node, one taken and one given back, both left out by the patch. **Fix 26, gloss maps** (0x47c180): unpatched, a
  mesh's gloss map is taken off as an enchanted thing's shine is put on; patched, it stays. [settled for the tie and
  the change; open (M) for the effect in words; Play 2026-12-28]

### 8.5 Menus, video and settings
- **Fix 4, calendar** (`advanceDay` 0x40ff50, 0x411000, the table at 0x775e60): unpatched, the month's length is read
  one entry off (0x775e3e + 2 x month, the table starts at 0x775e40), so each month gets the length of the one BEFORE
  it and month 0 has none; after the last month comes month 1, not 0; and the year's day sums are one entry off too,
  four of them a day too many; patched, months 0..11 with their own length, and 0 after 11. **Fix 193, container
  respawn** (0x4a41b0, 0x4a4460, `respawnContainers` 0x4c3b00, new code 0x4c3cf4; first put here): unpatched, a
  container that respawns rolls its leveled lists with the same seed again and gives the same things (the seed is the
  address of its scene node, 0x4a428d, so only while that node stays: M; r69_open_rows §10); patched, a counter
  (0x77446a) is added to the seed. **Fix 167** (0x40ffff / 0x41003b): unpatched, the count down to a respawn
  (iMonthsToRespawn) goes down by one as a MONTH begins; patched, every day. 0x60d580 has no calendar in it: fixes 93,
  144, 171, 262. [settled; Play 2026-12-28]
- **Fix 136, resolution options** (0x429f90, 0x42bb90, 0x42bea0, 0x42c1e0, `setSceneRootViewports` 0x596c50; 0x4293a0
  is fix 7, 0x5fb660 fix 257): unpatched, only 4:3 modes are listed, with their colour depth (three numbers); patched,
  every one, by two numbers. [settled; Play 2026-12-28, r40_mcp_a D]
- **Fix 256, map expansion** (`mapLoad` 0x4c7fd0, 0x4c81c0, 0x4c8540, 0x4c8680, 0x4c8750, 0x4c8b50, 0x4ce800,
  `ui_MenuMap_onPlayerMove` 0x5ec250, 0x5eefe0, `saveGame2` 0x4bbc30, the zoom in 0x40f610): unpatched, the world map
  is 512 wide with 9 pixels a cell; patched, 5 a cell with another origin, so it holds more of the world, and it
  zooms. [settled for the tie; open (M); Play 2026-12-28, r40_mcp_a D]
- **Fix 54, hi-def cutscenes**: 0x64f7c0: unpatched, the movie buffer is 640 x 480 (height 480, pitch 2560) and the
  copy loop runs 256 rows; patched, height 1024, pitch 8192 (2048 x 1024 x 4), 1024 rows, row stride 0x2000. 0x64f5b0:
  unpatched, 8 sub-surfaces, the first 512 x 256-class, frame buffer 0x12c000 bytes (640 x 480 x 4); patched, the first
  2048 x 1024-class (0x800 / 0x400), frame buffer 0x800000. 0x64fc10: size arguments 0x200 / 0x100 -> 0x800 / 0x400,
  and a conditional skip after a failed call becomes a forced jump (size rejection removed) (M). [settled; r40_mcp_c]
- **Fix 94, book and scroll scaling** (0x5ac2a0, 0x5ac520, 0x6138a0; 0x5ec250 is fix 256): unpatched, a book's and
  scroll's size follows the screen's width; patched, its height (over 400). [settled; Play 2026-12-28]
- **Fix 153, mouse cursor** (`mainLoop` 0x41b26e): unpatched, the cursor is put back to the window's middle by the
  main loop whether or not a menu is up; patched, that block is jumped over. **Fix 55, potions' names** (0x59e120 with
  caves 0x745ae8 / 0x745b00, first read as 153): unpatched, the typed name is lost when an ingredient changes and
  every brew is a new potion even when it is the same as one there is; patched, neither. **Fix 64** (0x59c030,
  0x59e120): unpatched, a potion counts each effect once whatever the attribute, so of two Fortify Attribute effects
  shared by the ingredients only the first is made; patched, both are. [settled for the ties; open (M) for 153's
  words; Play 2026-12-28]
- **Fix 127, map texture** (`ui_buildMapMenu` 0x5e8de0, 0x5e9231): the player's mark on the map gets a name of its
  own, so a mod's texture cannot take its place. **Fix 58, save file limit** (`ui_MenuSave_populateSaves` 0x611d50,
  cave 0x736200; first read as 127): unpatched, nothing warns as a save nears the most references a save can hold.
  [settled for the tie and the change; open (M) for the effect in words; Play 2026-12-28]
- 0x416e10 is fix 263 (Japanese), 0x406f40 fix 71, 0x4897e0 fix 181, 0x4639e0 / 0x4652c0 fix 86 (detect life:
  unpatched, Detect Animal looks for creatures, and for NPCs only when a flag is set; patched, for both, with another
  test on each creature, unread), 0x402730 fix 38. [settled; Play 2026-12-28]

Sources: [r5](archive/r5.md), [r13](archive/r13.md), [r25](archive/r25.md), [r26](archive/r26.md),
[r34](archive/r34.md), [r35](archive/r35.md), [r40_mcp_a](archive/r40_mcp_a.md), [r40_mcp_b](archive/r40_mcp_b.md),
[r40_mcp_c](archive/r40_mcp_c.md), [r40_mcp_d](archive/r40_mcp_d.md), [r47_mwse_ida](archive/r47_mwse_ida.md),
[r52_anim](archive/r52_anim.md),
[r69_open_rows](archive/r69_open_rows.md)

## 9. What is left

- Every one of the 307 listed functions is tied to a fix but for the two added code blocks (the patcher's own). The
  menus' and the renderer's fixes are tied and only some were read; nothing in the Preview or Play needs the rest.
  [settled; Play 2026-12-28]
- 0x54a120 is fix 166, 0x5616a0 fix 27, 0x5679e0 `Fog of war fix` (unpatched, the player's cell on the map comes from
  the position cut toward 0, so cells west and south of 0 are opened one off along their edge; patched, rounded),
  0x56a620 / 0x56ae70 fix 115, 0x57f610 fix 265, 0x5a2f00 fix 139, 0x59e0b1 fix 113, 0x61be04 fix 56, 0x5d1ad0 fix 85,
  0x717370 fix 187, 0x594c10 fix 268, 0x5d46b0 fix 269, 0x5ffcf0 fix 271, 0x590560 `Dropping from inventory fix`.
  [settled for the ties; Play 2026-12-28 over r40_mcp_b, r40_mcp_c, r40_mcp_d]
- **Fix 48, level-up** (`game_capLevelling` 0x5db2b0): unpatched, the first four attributes are shown their bonus by
  one loop that gives +1 when the gain would reach 100, the last four by another that caps at 100; patched, all by the
  second. [settled; Play 2026-12-28]
- Left open: the numbers of the 14 fixes shown with - in section 10 (the Ghidra comments and the readme's catalogue do
  not give them); what fixes 27, 29, 39, 131 and 187 look like on screen. [open (L); Play 2026-12-28]

Sources: [r40_mcp_b](archive/r40_mcp_b.md), [r40_mcp_c](archive/r40_mcp_c.md), [r40_mcp_d](archive/r40_mcp_d.md)

## 10. Every fix and the functions it changes

### 10.1 How it was found
- Static ran the patcher once per fix, on the unpatched exe each time (208 exes, 2026-12-28). Bytes that differ from
  the unpatched exe in EVERY copy (5,183) are the patcher's own; what else differs in a copy is that fix's. The full
  patch differs in 15,035 bytes; the single copies together give 15,025 of them, and 305 of its 307 changed functions;
  the two left are the added code blocks. Scripts: `mcp_attribute.py`, `mcp_function_diff.py`. The functions and byte
  counts are in [mcp_fixes.tsv](mcp_fixes.tsv). [settled; Play 2026-12-28]
- The number is the Code Patch's own. It comes from a comment the Ghidra program holds at the changed bytes; one with
  * comes from the readme's catalogue only (section 1.3), and - means none was found. The exe itself does not name
  them. [settled; Play 2026-12-28]
- Not in Static's full build (27; so `/Morrowind.exe` behaves as the unpatched game there): Equip script fix (180),
  Land height limit fix (189), Attribute uncap (108), Enchanted item cooldown (69), Enchanted item rebalance (172),
  Exhaust NPCs with Damage Fatigue (18), Hidden locks (106), Hidden traps (70), Skill uncap (110), Slowfall overhaul
  (137), Spellmaker area effect cost (42), Spellmaking matches editor (156), Two-handed weapon removes shield (142),
  Better typography (270), Convenient defaults (276), Disable map smoothing (258), Don't loot on dispose (107),
  Shortcut key improvements (82), Japanese localization (263), Main menu wider textures (257), Polish character
  corrections, Polish keyboard support (260), Russian fixes (264), NPC AI casts zero cost powers (67), Separate axe
  inventory sounds, Talked to PC extension (117), Weapon resistance change (111). [settled; Play 2026-12-28]

### 10.2 The table

Real function starts, with the bytes changed in each; "no" under Full: not in Static's full build.

| Fix | Nr. | Full | Functions (bytes) |
|---|---|---|---|
| **Beta** | | | |
| Actor collision box fix | - |  | 0x52b9d0 |
| Auto-stack ammunition | 182 |  | 0x4e9610 (3), 0x5b7040 (3), 0x5cb530 (3) |
| Constant effect enchantments on NPCs fix | 190 |  | 0x558720 |
| Container respawn fix | 193 |  | 0x4a41b0 (13), 0x4a4460 (14), 0x4c3b00 (5), 0x4c3cf4 (11) |
| Doppler audio fix | 181 |  | 0x4897e0 (2), 0x48b000 (2) |
| Equip script fix | 180 | no | 0x52c770 (128), 0x5d1190 (58) |
| Falling creatures collision fix | 186 |  | 0x523aa0 (10), 0x5259f0 (78), 0x552a40 (71) |
| Land height limit fix | 189 | no | 0x412890 (116), 0x4caf40 (24), 0x4cb5e0 (26), 0x4cbdf0 (23) |
| Magic effect retirement fix | 194 |  | 0x4556c0 (3), 0x516d90 (4), 0x68fd60 (25) |
| Morpher anim controller fix | 187* |  | 0x717370 (4), 0x725e80 (68) |
| NPC AI shield switch fix | 191 |  | 0x52c770 (2), 0x5379e0 (3) |
| Sea water sound falloff fix | 183 |  | 0x402b42 (14), 0x48a560 (80), 0x51bb30 (60), 0x746474 (4) data |
| Skill experience modifier fix | 195 |  | 0x4012d8 (6), 0x54ccc0 (1) |
| Sliding after jumping fix | - |  | 0x52b9d0 |
| Spell area hit detection fix | 192* |  | 0x5702b0 |
| Voice dialogue script error fix | 188 |  | 0x40e920 (52), 0x4b1e40 (1), 0x505770 (5), 0x50e588 (17) |
| **Bug Fixes** | | | |
| Alchemy naming stacking fix | 55 |  | 0x59b9f0 (3), 0x59c010 (3), 0x59c030 (6), 0x59e120 (43) |
| Allow reflection effects on skinned models | 35 |  | 0x410b00 (23), 0x4a1760 (7) |
| Ammo fixes | 135 |  | 0x5590e0 (1), 0x590d90 (4), 0x7a8c3c (10) data |
| Ammunition fix | 122 |  | 0x5d0fc0 |
| Animated container crash fix | 98 |  | 0x495690 |
| Armor indicator fix | 85 |  | 0x5d1ad0 |
| Barter gold reset fix | 139 |  | 0x5a2f00 (258), 0x5be3d0 (51) |
| Barter haggle fix | 170* |  | 0x5a7b70 (3), 0x5a7c40 (3) |
| Better quality splash and title screens | 39 |  | 0x6b6f70 |
| Blight storm disease fix | 72 |  | 0x44efb0 |
| Blind fix | 25 |  | 0x4614f0 |
| Book and scroll scaling fix | 94 |  | 0x5ac2a0 (2), 0x5ac520 (2), 0x6138a0 (2), 0x74ad42 (2) data |
| Bound items expiry fix | 49 |  | 0x4658f0 (1), 0x465c40 (6), 0x465de0 (3) |
| Bow sound glitch fix | 163 |  | 0x46f4e0 |
| Calendar fix | 4 |  | 0x40ff50 (13), 0x411000 (1), 0x775e60 (4) data |
| Calm spells fix | 8 |  | 0x461800 (3), 0x4619e0 (3) |
| CellChanged fix | 138 |  | 0x41aaf0 (50), 0x41c774 (12), 0x48ac30 (22) |
| Confiscated item fix | 115 |  | 0x52c010 (18), 0x56a620 (16), 0x56ae70 (16), 0x5a6a60 (2), 0x5b4d70 (43), 0x5c6ca0 (4) |
| Createmaps fillmaps fix | 36 |  | 0x48cfb0 (3), 0x5028a0 (1) |
| Creature armor damage fix | - |  | 0x5568f0 |
| Creature armor rating fix | 75 |  | 0x52e2c0 (5), 0x558660 (26) |
| Creature magicka fatigue fix | 124 |  | 0x527bc0 (20), 0x55a510 (55) |
| Delayed spell crash fix | 37 |  | 0x45cef0 |
| Detect water level fix | 83* |  | 0x505770 |
| Disintegrate fix | 112 |  | 0x460780 (53), 0x4608c0 (34) |
| Dispel fix | 21 |  | 0x461cc0 (16), 0x747e6d (1) data |
| Disposition fix | 19 |  | 0x4d5d20 |
| Drain intelligence exploit fix | 80 |  | 0x527bc0 |
| Dropping from inventory fix | - |  | 0x590560 |
| Enchant glow in fog fix | 12 |  | 0x6b5640 |
| Fix enchant options on ranged | 104 |  | 0x5c6050 |
| Fix reading vars from a global script | 164 |  | 0x4790e0 |
| Fog of war fix | - |  | 0x5679e0 |
| Game formula restoration | 74 |  | 0x514380 (1), 0x556660 (8) |
| GetEffect RemoveEffects fix | 177* |  | 0x505770 |
| GetWeaponType fix | 158 |  | 0x496eb0 (13), 0x505770 (21) |
| Gloss map fix | 26 |  | 0x47c180 |
| Hit fader fix | 109 |  | 0x4097c0 |
| Improved loading speed | 140 |  | 0x5deef0 (3), 0x5def50 (62) |
| Incorrect inventory sounds fix | 113 |  | 0x411050 (129), 0x56bbe0 (54), 0x59c030 (45), 0x59e0b1 (15), 0x5ce130 (16), 0x5d1b40 (72), 0x618190 (83), 0x77695d (4) data |
| Initializing data fix | 97 |  | 0x4fe910 (28), 0x500510 (20) |
| Intimidate fix | 52 |  | 0x529d10 |
| Inventory bugs fix | 23 |  | 0x496710 (65), 0x49ac30 (12), 0x5b4790 (3), 0x5b4d70 (24), 0x5b5d00 (32), 0x5b67e0 (8), 0x5cbae0 (143), 0x5ce130 (13) |
| Level-up stats bug fix | 48 |  | 0x5db2b0 |
| Light spell fix | 99 |  | 0x460ed0 (4), 0x5165b0 (1), 0x562490 (32) |
| Lighting fixes group | 27 |  | 0x485e40 (3), 0x49b090 (1), 0x4d2f40 (5), 0x5616a0 (2) |
| Load interface gameplay sounds fix | 38 |  | 0x402730 (18), 0x54d820 (3), 0x556f40 (15) |
| Load warning crash fix | 178 |  | 0x476e20 (21), 0x477400 (21), 0x477b50 (21) |
| Magicka display accuracy | 53 |  | 0x5e1db0 (2), 0x6262d0 (4), 0x63e8f0 (4) |
| Map-texture conflict fix | 127 |  | 0x5e8de0 |
| Menu mode world interaction fix | 171 |  | 0x599a30 (17), 0x5d07d0 (33), 0x60d580 (101) |
| Mercantile fix | 2 |  | 0x52aa50 (29), 0x6155c0 (73) |
| Merchant equipping fix | - |  | 0x5a6f90 |
| Mod removal fixes | 102 |  | 0x4e5560 |
| Mouse cursor movement fix | 153* |  | 0x41aaf0 |
| Mouseover menu display fixes | - |  | 0x627d70 |
| MoveWorld Z fix | 175* |  | 0x505770 |
| Multiple attribute fortify potions | 64 |  | 0x59c030 (35), 0x59e120 (39) |
| Multiple summons overlap fix | 169 |  | 0x45d7a0 (18), 0x4664c0 (43) |
| NPC minor behaviour fixes | 134 |  | 0x524e40 (13), 0x535880 (14), 0x5363f0 (55), 0x536480 (15), 0x549da0 (4), 0x54a670 (44), 0x550df0 (2), 0x565090 (39) |
| NPC potion use AI | 24 |  | 0x5386b0 (7), 0x538f00 (15) |
| NPC rank change fix | 173* |  | 0x505770 |
| Particle effects fix | 29 |  | 0x56f4d0 (4), 0x709710 (4) |
| PlaceAt Drop fix | 46 |  | 0x45d460 (30), 0x45e5c4 (10), 0x52c460 (5) |
| PlaceItem fix | 123 |  | 0x50edd0 |
| PlaySoundVP volume fix | 103* |  | 0x505770 |
| Position PositionCell fix | 125 |  | 0x505770 (28), 0x50edd0 (20) |
| Prevent empty messages | 105 |  | 0x5f90c0 |
| Probe quality fix | 159 |  | 0x4eb160 |
| Projectile aiming fix | 30 |  | 0x46e970 (8), 0x46f910 (15), 0x572970 (3) |
| Reflected spells fix | 10 |  | 0x4545b0 (1), 0x454a60 (1), 0x462820 (12), 0x462940 (9), 0x462a00 (14), 0x462b60 (14), 0x462cc0 (12), 0x512190 (1), 0x5122c0 (1), 0x516d90 (4) |
| RemoveItem weight fix | 160 |  | 0x499370 |
| Repair item fixes | 93 |  | 0x60d580 (30), 0x60ecd0 (1) |
| Resolution options fix | 136 |  | 0x429f90 (2), 0x42bb90 (3), 0x42bea0 (23), 0x42c1e0 (22), 0x596c50 (24) |
| Restore drain attributes fix | 6 |  | 0x455290 (5), 0x460040 (12), 0x461f40 (8), 0x462330 (3) |
| Safe dispose corpse | 149 |  | 0x5b4220 |
| Save file limit warning | 58 |  | 0x611d50 |
| Savegame corruption fix | 1 |  | 0x40fa30 (10), 0x4dcbb0 (54), 0x4dd6a0 (88), 0x4e0ab0 (8), 0x4e1400 (38), 0x4ff700 (4), 0x5028a0 (103), 0x7ac6c4 (21) data, 0x7afa09 (23) data, 0x7affec (16) data |
| Script data fix | 154 |  | 0x4ff5f4 (10), 0x4ff700 (6), 0x4ff9d0 (19) |
| Script expression parser fix | 141 |  | 0x478620 (127), 0x478e90 (62), 0x4fdb00 (12), 0x4ffcc0 (75) |
| Self-enchanting fix | 121 |  | 0x5c3840 (1), 0x5c3d90 (84), 0x5c6390 (1) |
| Shield hit location fix | 150 |  | 0x54d820 |
| Show NPC health bar on healing | 13 |  | 0x519110 |
| Show transparent clothes in the inventory | 11 |  | 0x42de10 (36), 0x430130 (72), 0x430890 (13), 0x5cd2a0 (4), 0x6ad0a0 (5), 0x6ad890 (5), 0x6aeb80 (12), 0x6aef90 (20), 0x6c2680 (9) |
| Slow movement anim fix | 101* |  | 0x46fd80 |
| Slowfall on companions fix | 79 |  | 0x45c9b0 |
| Sneaking boots penalty fix | 155 |  | 0x526f30 |
| Spell deselection bug fix | 47 |  | 0x496710 |
| Spell effect tooltip fix | 176 |  | 0x454a60 |
| Spell magnitude fix | 20 |  | 0x518460 |
| Spellmaker enchant edit effect fix | 56 |  | 0x61a9c0 (46), 0x61be04 (12) |
| Stable enchantment sort | 50 |  | 0x5e3070 |
| StreamMusic master volume fix | 7 |  | 0x403650 (6), 0x403b14 (10), 0x417880 (27), 0x4293a0 (1) |
| Summoned creature crash fix | 92 |  | 0x466760 |
| Telekinesis fix | 126 |  | 0x41d210 |
| Training price stats fix | 33 |  | 0x617b20 (114), 0x618190 (17), 0x627d70 (5) |
| Travel price fix | 34 |  | 0x619170 (1), 0x6195f0 (80) |
| Unarmored fix | 3 |  | 0x54d820 |
| Vampire stats fix | 9 |  | 0x519850 |
| Voiceover script functions fix | 95 |  | 0x48b000 (8), 0x48c0d0 (123) |
| Water environment sound fix | 116 |  | 0x48a560 (1), 0x48c720 (21) |
| Waterwalk fix | 32 |  | 0x5620d0 |
| Weapons reach issues | 96 |  | 0x5584c0 |
| **Game Mechanics** | | | |
| Alchemy potion weight rebalance | 90 |  | 0x59c030 |
| Allow gloves with bracers | 157 |  | 0x4958b0 |
| Allow stealing from KO'd NPCs | 15 |  | 0x4e9610 |
| Argonian clothing choice | 88 |  | 0x4d9e10 |
| Arrow de-nocker | 146 |  | 0x568910 |
| Arrow enchanting | 43 |  | 0x5c3d90 (86), 0x5c5490 (1), 0x5c6b40 (1) |
| Attribute uncap | 108 | no | 0x505770 (1), 0x5d9010 (4), 0x5da050 (2), 0x5da190 (57), 0x5db2b0 (4) |
| Avoid blame for NPC deaths | 168 |  | 0x557840 |
| Detect life spell variant | 86 |  | 0x4639e0 (7), 0x4652c0 (1) |
| Enchanted item cooldown | 69 | no | 0x514380 (4), 0x5f70c0 (4) |
| Enchanted item rebalance | 172 | no | 0x514380 (2), 0x5c6390 (2), 0x5dfbb0 (4), 0x5e1db0 (2), 0x5e3070 (4), 0x74aa52 (2) data |
| Enchanting increases item value | - |  | 0x5c3d90 |
| Exhaust NPCs with Damage Fatigue | 18 | no | 0x460300 |
| Followers defend immediately | 179 |  | 0x530a20 |
| Fortify maximum health | 44 |  | 0x519110 |
| Healthy appetite | 147 |  | 0x5d1b40 |
| Hidden locks | 106 | no | 0x590d90 |
| Hidden traps | 70 | no | 0x4e9610 (2), 0x4eb160 (49), 0x590d90 (2) |
| Item recharging rebalance | 91 |  | 0x60ee80 |
| On-use ring extra slot | 66 |  | 0x495110 (1), 0x4958b0 (36) |
| Permanent barter disposition changes | - |  | 0x5a6f90 |
| Pickpocket overhaul | 77 |  | 0x52afd0 (110), 0x5b4d70 (13), 0x5b7330 (4) |
| Quality-based potion icons models | 145 |  | 0x59c030 |
| Racial variation in speed fix | 73 |  | 0x526f70 |
| Skill uncap | 110 | no | 0x4a2700 (1), 0x505770 (1), 0x56a620 (2), 0x56bbe0 (3), 0x627d70 (5) |
| Slowfall overhaul | 137 | no | 0x45f840 |
| Soulgem value rebalance | 65 |  | 0x590d90 (13), 0x5a46e0 (13) |
| Spellmaker area effect cost | 42 | no | 0x5c3840 (14), 0x622020 (14) |
| Spellmaker enchant multiple effects | - |  | 0x5c2e50 (1), 0x621990 (1) |
| Spellmaking matches editor | 156 | no | 0x61a9c0 (183), 0x61b9d0 (1), 0x61c0d0 (1), 0x622020 (22) |
| Spellmaking max duration reduced | 17 |  | 0x61a9c0 |
| Spellmaking max magnitude increase | 16 |  | 0x61a9c0 |
| Strength-based hand to hand damage | 40 |  | 0x54d160 (3), 0x54d250 (3) |
| Swift casting | 71 |  | 0x406f40 (25), 0x54a180 (2), 0x568910 (8), 0x6085c0 (2) |
| Toggle sneak | 45 |  | 0x568910 |
| Two-handed weapon removes shield | 142 | no | 0x4958b0 |
| **Interface Changes** | | | |
| Better haggling | 277 |  | 0x5a73d0 (122), 0x5a74c0 (2), 0x5a7b10 (2), 0x5a7c40 (1) |
| Better ingredient and item selector | 269 |  | 0x5d3390 (6), 0x5d46b0 (83) |
| Better recharging | 144 |  | 0x599b00 (1), 0x59a240 (257), 0x60d330 (1), 0x60d580 (3), 0x60e260 (28) |
| Better spell merchants | 274 |  | 0x616360 (60), 0x7b133c (19) data |
| Better typography | 270 | no | 0x5ab6a0 (18), 0x5ac2a0 (4), 0x5ac520 (4), 0x5d59b0 (34), 0x5d73c0 (5), 0x5d7c90 (1), 0x613040 (9) |
| Convenient defaults | 276 | no | 0x565b80 (3), 0x5e8de0 (2) |
| Disable map smoothing | 258 | no | 0x5e99c0 |
| Display more accurate item weight | - |  | 0x7b3d17 data |
| Don't loot on dispose | 107 | no | 0x5b7b60 |
| Improved inventory filters | 272 |  | 0x5a5430 (64), 0x5cc720 (64) |
| Journal text color configuration | 265 |  | 0x57f610 |
| Larger service Chargen menus | 262 |  | 0x599040 (8), 0x5a8b10 (4), 0x5a9330 (3), 0x5c19b0 (2), 0x5e7120 (2), 0x60bd90 (5), 0x60d330 (3), 0x60d580 (61), 0x614f20 (2), 0x616120 (1), 0x62ba10 (5) |
| Level-up skills tooltip | - |  | 0x6273d0 |
| Map Expansion (for Tamriel Rebuilt) | 256 |  | 0x40f610 (4), 0x4bbc30 (4), 0x4c7fd0 (4), 0x4c81c0 (27), 0x4c8540 (17), 0x4c8680 (108), 0x4c8750 (8), 0x4c8b50 (6), 0x4ce800 (27), 0x5ec250 (67), 0x5eefe0 (2), 0x7469ca (4) data, 0x7498ac (4) data, 0x74b512 (7) data |
| Ownership tooltip | 273 |  | 0x590d90 (137), 0x592db0 (82), 0x7b3cc4 (17) data |
| Persuasion improvement | 271 |  | 0x5ffaa0 (1), 0x5ffcf0 (27), 0x600230 (78) |
| See all standard potion effects | 162 |  | 0x590d90 |
| Self-enchanting success chance | 151 |  | 0x5c19b0 (102), 0x5c3840 (73), 0x5c6280 (5) |
| Shortcut key improvements | 82 | no | 0x5a3b00 (2), 0x5ab6a0 (4), 0x5b4790 (2), 0x5b7b30 (35), 0x5bdc00 (4), 0x5c0960 (45), 0x5c3160 (4), 0x5c3d90 (4), 0x5cb530 (2), 0x5d38a0 (2), 0x613040 (4), 0x621c60 (4), 0x622020 (4) |
| Spell select by name | 268 |  | 0x594c10 |
| Spellmaker enchanting improvement | 148 |  | 0x61b9d0 |
| UI display quality fix | 267 |  | 0x40f2a0 (5), 0x417880 (4) |
| Un-restrict menu size | 261 |  | 0x5e0aa0 (3), 0x5e8de0 (3), 0x624dc0 (2), 0x628de0 (2) |
| **International** | | | |
| Japanese localization | 263 | no | 0x40b190 (43), 0x40b500 (21), 0x40bbc0 (22), 0x40be50 (53), 0x416e10 (2), 0x41aaf0 (6) |
| Main menu wider textures | 257 | no | 0x5fb660 (84), 0x5fe6a0 (2) |
| Polish character corrections | - | no | 0x775b0f data |
| Polish keyboard support | 260 | no | 0x406950 (15), 0x58ee90 (1), 0x775354 (18) data, 0x77539e (1) data, 0x77544b (28) data, 0x77549e (1) data |
| Russian fixes | 264 | no | 0x5d9010 (5), 0x61a670 (3), 0x7a887c (10) data |
| **Mod Specific** | | | |
| AddItem with levelled items | 174* |  | 0x505770 |
| AIActivate enhancement | 165* |  | 0x505770 |
| Allow faction leaving | 100 |  | 0x4ad400 (23), 0x505770 (4) |
| Allow scroll enchant price modifier | 57 |  | 0x5c3840 |
| Container respawn timescale | 167 |  | 0x40ff50 |
| Creature voiceover enable | 119 |  | 0x530470 (2), 0x530df0 (2), 0x5411c0 (2) |
| Disable weapon transition on unequip | 76 |  | 0x52cb70 |
| First person swim animations | 152 |  | 0x4c27c0 (1), 0x53ded0 (2), 0x53f2d0 (4) |
| Get SetAngle enhancement | 143* |  | 0x505770 |
| GetSpellEffects tweak | 161* |  | 0x505770 |
| Hi-def cutscene support | 54 |  | 0x64f5b0 (6), 0x64f7c0 (14), 0x64fc10 (4) |
| Improved animation support | 132 |  | 0x41aaf0 (3), 0x46bb50 (47), 0x505770 (8) |
| Lock level scripting | 120* |  | 0x505770 |
| NPC AI casts zero cost powers | 67 | no | 0x537d40 |
| Scriptable potion use | 166 |  | 0x505770 (3), 0x54a120 (38) |
| Scripted music uninterruptible | 87 |  | 0x45c930 |
| Separate axe inventory sounds | - | no | 0x7768d8 data |
| Service refusal filtering | 84 |  | 0x4b0190 (25), 0x5beffa (1), 0x5bf15a (1), 0x5bf23a (1), 0x5bf31a (1), 0x5bf41a (1), 0x5bf4fa (1), 0x5bf60a (1) |
| Talked to PC extension | 117 | no | 0x529260 (3), 0x5bf7c0 (5) |
| Weapon resistance change | 111 | no | 0x5568f0 |
| **Visuals** | | | |
| Bump reflect map local lighting | 131 |  | 0x6c1b00 |
| Over-the-shoulder third person camera | 130 |  | 0x542570 |
| Rain snow collision | 128 |  | 0x43c030 (12), 0x451ac0 (17), 0x451d60 (17), 0x452300 (15), 0x4525d0 (8) |
| Reduce camera clipping | 133 |  | 0x5434f0 |
| Vanity camera lock | 89 |  | 0x542570 (13), 0x542e60 (11) |
