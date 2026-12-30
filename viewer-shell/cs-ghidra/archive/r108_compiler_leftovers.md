# r108: the CS script compiler's leftovers (CS and game, read 2026-12-30)

H = read in the code, M = inferred. Read only: nothing in the Ghidra project or in the app was changed, and nothing was run in the CS or the game.

Programs: `/CS-Ghidra/TES Construction Set.exe`; `/CS-Ghidra/Morrowind.Original.exe` (unpatched) for what a compiled form does. Questions: OPEN.md "The Construction Set's script compiler". Counts are from the 571 plugins under 260 MB in `D:\Morrowind\Data Files`, read only. "Killed" = the game stops the script for good.

## 1. A bare name that is only another script's local (CS 0x560650; game 0x4790e0, 0x50554c)

- H. It always compiles to `V 01 00`: no script name, no real type or number. Neither r1's nor r15's reading: it is not the 'M' form and writes to nobody's locals.
- H. In a condition the 0 byte ends the expression, and 'V' is no operand: error 5, killed. As the target of a `set` the value is worked out and stored nowhere.
- H, seen: MockChangeScript (Bloodmoon.esm, `firstdream`; its declaration is misspelt), ColonyFalco (`set timer`). The bytes `V 01 00` turn up in 54 scripts (a raw search; a chance match is possible).
- Not read: such a name as a MessageBox variable in the game.
- App: `check.rs` `advice` (:843) warns, without the consequence.

## 2. A minus or an arrow glued to a name (CS 0x486b60, 0x401221)

- H. The infix converter splits the text before the word loop sees it: a `-` ends the word before it. **Corrects r15 §4 and r11 row 23.**
- H. `a-1`, `a -1` and `(a)-1` all compile without a message, to two values and no operator. The game finds a value left over: error 5, killed. `1-a` compiles too and is killed. `a - 1` and `a- 1` are right.
- H, seen in bytes: `( saveState -30 )` in TravelingMerchants_v2_3.esp; `( KS_Julan->GetAlteration -14 )` in KS_Julan 3.0 compiles to the function and ` -14`.
- H. A second `->` compiles: the id becomes an operand, then `->` and the function. Seen in 5 lines of 3 mods, among them Tamriel_Data's T_ScObj_RuneHestra. In a condition with its comparator before the second arrow, the game drops the `>`, skips the id and
  reads the `-` as a sign: `player->getShortblade > player->getBluntWeapon` tests against MINUS the blunt skill, on the first arrow's reference, so it is true for any normal skill. In a `set`: error 5, killed.
- App: `quirks` (:799-808) says the CS refuses `a-1`; nothing for `a -1` or for two arrows.

## 3. Functions the game cannot read inside an expression (0x4790e0, 0x508edc, 0x50b49e)

- H. GetFactionReaction gets no factions there, and its operand is then error 5: it can never work (M: it may crash first).
- H. GetPCFacRep reads the expression's own text as its faction: a crash is likely (M), else killed.
- H. GetPCRank and PCExpelled with no faction: error 6, killed. With one they work.
- H. GetSquareRoot: the CS lets anything through; the game takes only a short, long or float local of 0 or more. With a parenthesis it takes the root of the FIRST value in it alone. Settles r22 §6. Seen: 6 lines, all Tamriel Rebuilt
  (`GetSquareRoot ( ( luck / 10 ) + 1 )`, TR_m3_q_OE_Ulka_gamble_p_sc).
- None of the first three was found in a plugin. The Code Patch changes none of this.
- App: compiles the first three in silence; refuses GetSquareRoot with a parenthesis ("Missing required argument(s)", `compiler.rs:2261`), and the Runner throws (`73_wg_scripts.js:933`).

## 4. A comma in an expression

- H. After a function's name and before a space it is harmless (`GetDistance, Player < 512`; 300 vanilla lines have a comma). Glued to the next word, or in a number (`1,000`): error 5 or 6, killed. None of those was found.
- App: warns on every comma (`check.rs:236`).

## 5. Long lines, long ids, CR-only text (CS 0x560e40, 0x559a10)

- H. From character 512 each further one gives a message box, then compiling goes on and the script is stored if the rest compiles: the error flag is read only for dialogue results. The text past 512 is overwritten by the next word read, so the line's end is lost.
- H for the code, M for the crash: the error message is written into about 260 bytes with no limit, and a word can be 511 long.
- H. In CR-only text a `;` drops everything to the next LF.

## 6. Smaller ones

- H. `short s`, `float f`: the name is searched from the start of the line and found inside the keyword. App matches (`check_script_cells`).
- H. No limit on the number of locals of a type.
- H by atoi / atof: an int slot reads 2.5 as 2, 1e3 as 1, a name as 0; a float slot reads 1e3 as 1000.
- H. `set x to-1`: the converter's error 5 on an empty text, "InfixToPostfix Error". App matches.
- H. `(` glued before `id->`: the word is empty and the one before is looked up; "function reference object not found" (0x6c7dac), M: naming that stale word. No plugin has it.
- H. 0x1030, 0x1031, 0x1060, 0x1061 take one `val`. The reset word of AIActivate, AIEscort and AIFollow: any word at all means reset.
- H for the code, not run: Recompile All stores the empty output of a script that fails: code size 0 and no names, but **the counts of the locals read before the error stay** (corrects r22 §4).

## Not settled

A second compile path near 0x42cbfe seems to store with no test of the result; r15 §2 says "only on success". 'V' in a MessageBox in the game.

## Proposed names (`names.tsv` unchanged)

None.

## Recommended changes, ranked

1. H. `check.rs` `quirks` :799-808: say that `a-1` compiles and stops the script; warn the same for `a -1`, `(a)-1` and `1-a` in `if`, `elseif`, `while` and `set`.
2. H. `check.rs` `advice` :843: say what a bare other-script local does (a condition stops the script, a `set` stores nothing).
3. H. `check.rs` `game_bugs` :614: warn on GetFactionReaction and GetPCFacRep in any expression, and on GetPCRank / PCExpelled with no faction in one.
4. H. `check.rs`: warn on a second `->` in one expression: a condition reads the second value as negative, a `set` stops the script.
5. H. GetSquareRoot: warn on anything but a local; compile the parenthesis form as the CS does (`compiler.rs:2261`, `data.rs:800`); the Runner takes the first value (`73_wg_scripts.js:933`).
6. H. `check.rs:236`: warn on a comma only when glued to the next word or inside a number, and say the script stops.
7. M. `check.rs` `line_checks` :175: add that the end of the line is lost though the script is stored.
