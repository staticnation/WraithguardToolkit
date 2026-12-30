# r110: an if's expression is converted twice; the script interpreter's leftovers (game, read 2026-12-30)

H = read in the code, M = inferred. Read only: nothing in the Ghidra project or in the app was changed, and nothing was run in the game or in Play.

Program: `/CS-Ghidra/Morrowind.Original.exe` (unpatched); `/CS-Ghidra/Morrowind.exe` (Code Patch) compared where said. Questions: OPEN.md "The game's script interpreter", and one that came up in r108.

## 1. Arithmetic in an `if`, `elseif` or `while` mostly goes wrong (0x4ffcc0, 0x478620, 0x4790e0)

- H. The CS already stores an expression operands first (`a 1 +`). `set` evaluates those bytes as they are and is right. The condition reader sends each side through the infix converter **once more** (call at 0x4fffcc), as if it were ordinary text. Three things follow:
  - The operators are put in order again without the parentheses, which are gone: `a * 2 + 1` is read as a + 2 * 1, `( a + 1 ) * 2` as a + 1 * 2, `a - 1 - 1` as a - (1 - 1), `a * 2 / 2` as a * (2 / 2) with whole numbers.
  - A minus counts as a sign when the last plain character before it is an operator or there is none. Variables and functions do not count as one (0x4787f3 to 0x478892 leave the remembered character alone). So `f - g` leaves two values.
  - A local is written out with no space before it (0x478c95) and the reader joins it to the value before, so it is lost: `f + a`, `a + b`, `1 + a`.
- H. With a, b locals and f, g functions or globals, one side of a condition:

| Right | Silently wrong | Script stopped for good |
|---|---|---|
| `a + 1`, `a - 1`, `a * 2`, `a / 2` | `a - b` gives -a; `f - a` gives -f | `a + b`, `a * b`, `f + a` |
| the same with f; `1 + f`, `5 - f`, `-f`, `-5` | `a * 2 + 1`, `( a + 1 ) * 2`, `f / 2 + g` | `1 + a`, `5 - a`, `-a` |
| `a + f`, `f + g`, `f * g` | `a - 1 - 1`, `a / 2 / 2`, `a * 2 / 2` | `a - f`, `f - g`, `a - 2 * 3` |

- The table comes from a small model of the two converters and the evaluator, written from the assembly; the CS half gives the bytes found in real plugins. The game itself was not run (M for what a player sees).
- H, seen in files (571 plugins, read only): of 94825 compiled conditions the model could read (16787 it could not), 176 sides hold arithmetic. 170 are of the shapes that work, 2 are broken for another reason, **4 are silently wrong**, none is of a shape that stops the script. That
  fits: authors would have met those at once.
  - TR_m1_q71_SmuggleSeeker (TR_Mainland): `( GameHour - myHour ) >= 1` tests minus GameHour, so it is never true.
  - TR_m4_q_S_dur_juu_script (TR_Mainland): `( GetDisposition / 2 ) + player->GetSpeechcraft` is read as disposition + 2 / speechcraft.
  - Uvirith_Verena (Uvirith's Legacy 3.53), twice: `DayCount != ( DaysPassed - DayOne )` compares with minus DaysPassed: always true for a DayCount of 0 or more.
  - Bethesda's own TestMoveRock (Tribunal) has `startingpos - currentpos < 30`, the same fault.
- H. The Code Patch does not cure it: fix 141 changes how wide a function's bytes are in this code, not these three things.
- Corrects r12 row 3 (precedence and parentheses "work"): true of `set` and of the console and results' text, not of a condition.
- App: the Runner evaluates a condition like a `set` (`73_wg_scripts.js:422`, `val` :492), so it gives the intended answer. No warning in Script Edit. What OpenMW does with these lines was not checked.

## 2. A stopped global script drops out of the second save (0x4c9850 / 0x4b8840, 0x4ff700, 0x40fa80, 0x4ff9d0)

- H. "Changed" is bit 2 of a record's flags. A save writes only the bits 0x420, so the file never says it (seen: flags 0 in every script record of three saves). Loading a script's record puts the file's flags over the script's own: **a load clears the mark**. A script saved as running
  is then started again, which sets it.
- H. A record is saved when it is marked or came from the save itself; loading onto a plugin's script does not make it the save's. So a stopped script is in the first save, and after a load of it no longer in the next, unless it was started again.
- H. A load first reloads every script and clears its locals (0x4ff9d0). So a stopped script that kept a value in its locals for a later StartScript has 0 there after save, load, save, load. Settles r107 §1's open point.
- App: the Runner has no saves of scripts. `save_ess_write.rs` writes none.

## 3. Rows settled by reading

- H. `ref.var` takes the reference by pointer and looks for its variables; nothing tests its cell. It works in an unloaded cell as long as the reference keeps its variables (r67 §4, M).
- H. A negative count is a restocking stack: [items_services_and_lists.md](../items_services_and_lists.md) §1.2. `AddItem` with a negative count makes the stack restocking.

## Not settled

What a condition reads after a Random whose maximum has a letter low byte. The size at which INFO, BOOK and names are loaded. An elseif chain's limit (needs the game).

## Proposed names (`names.tsv` unchanged)

None.

## Recommended changes, ranked

1. H. Script Edit: a warning for arithmetic in `if`, `elseif` or `while` that is not one of the "Right" shapes, saying which of the two happens and "work it out with a `set` on the line before" (`viewer-shell/editcore/src/mwscript/check.rs`, `game_bugs` :614; the compiler has the
   operands' kinds). Not cured by the Code Patch, so no mention of a fix number. Say that OpenMW is not covered.
2. H. The Runner: evaluate a condition's arithmetic as the game does, with a log line when the answer differs from the intended one (`viewer-shell/ui/src/73_wg_scripts.js:422` and `whileLoop` :433).
3. H. `check.rs:837`: the comment says parenthesized forms compile alike "by their usual precedence"; add that this holds for `set` only.
4. M. A note in Script Edit on a StopScript whose script keeps state in its locals: use a global instead. Low.
