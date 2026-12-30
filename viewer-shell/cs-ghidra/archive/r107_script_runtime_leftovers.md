# r107: what a save does to a script's code size, how set stores, Fall, a placed copy's first run (game, read 2026-12-30)

H = read in the code, M = inferred. Read only: nothing in the Ghidra project or in the app was changed, and nothing was run in the game or in Play.

Program: `/CS-Ghidra/Morrowind.Original.exe` (unpatched). Questions: OPEN.md r12 rows 5, 6, 7, 17, 18; r75 §4; r43_script §3; r46_todo §2; r45_magic §4.

## 1. A global script's header goes into the save and comes back (0x4ffb10, 0x4ff700, 0x4c077b)

- H. A script record that is marked changed is written to a save: SCHD, the 0x34 bytes of the record as they stand (name, three local counts, **code size**, size of the names), its locals, and RNAM with the target if it runs as a global script.
  Starting a global script marks it changed (0x40fa80). Stopping it does not unmark it (0x40fb00).
- H. While a save loads, the loader finds the script already in memory by its name and loads the save's record **onto it**. SCHD is copied whole over the counts and the code size; the compiled code stays the plugin's. A script the plugins no longer have
  gets a message and is skipped.
- H. Killing a script is writing 0 over that same size (0x4fd9c0, 0x50542a). So **a global script that died is saved dead**: a load of that save sets the size to 0 again, after a restart too. Nothing in the game puts it right.
- H. The other way round, loading a save made while the script lived gives the size back, in the same session. Corrects r75 §4 (a load does not write the size back): true of 0x4ff9d0, which reloads the code, not of the save's own record.
- H. A script that only runs on references is not marked by that, so its death is not saved: it stays dead through loads and lives again after a restart. M: that nothing else marks it.
- H for the code, M for the outcome (not run): **a global script changed in its plugin after the save runs with the old code size and the old counts**. Longer new code is cut at the old length; with shorter new code the loop reads past its end. The
  check of the counts (SLCS) compares the save with itself by then, so its messages do not come. This is where "Trying to access ... only %d local" comes from (r12 row 18): the counts are the save's, the code asks for a new local.
- H. After those messages the index is used all the same (0x4ffb90, 0x4ffc00, 0x4ffc70). A reference's own locals are not tested against their own size, only against the record's counts.
- H, seen in files (three saves in `D:\Morrowind\Saves`, read only): each holds SCPT records with SCHD's code size, stopped scripts too (no RNAM). `MWsave2003.ess` has `tribunalmain` with 0 locals and 99 bytes; the installed Tribunal.esm
  has 2 shorts and 170 bytes. By the code above that save would run the new script cut at byte 99. No script of size 0 was seen in the part of the lists read. RNAM is 4 bytes, 8 in two saves made in 2023 (M: by the Code Patch).
- App: the Runner's dead map (`viewer-shell/ui/src/73_wg_scripts.js:376`) is per session. The `.ess` export writes no script records (`viewer-shell/toolscore/src/save_ess_write.rs`), so it has no such fault.

## 2. How `set` stores (0x502b2f to 0x502dbe)

- H. **A long that overflows wraps**; it does not become 0x80000000. The runtime's `_ftol` (MSVCRT, its bytes read from the system's copy) makes a 64-bit integer and the game keeps the low half. A short keeps the low 16 bits. From 2^63 up it is 0.
  Corrects r12 row 5. App wraps too (`fit`, `73_wg_scripts.js:486`).
- H. **Every global is stored as a 32-bit float**, whatever its kind, uncut (0x502db5 is the one case for F, L and S). A long or short global is cut toward zero when an expression reads it (0x479743, 0x479759), and a short one is not cut to 16
  bits. So a long global over 16777216 loses its last digits: `set g to 16777217` reads 16777216. App cuts at the write and keeps every digit (`:570`, `95_wg_play_talk.js:180`).
- H. The two sides of a condition are compared as doubles (0x500142 and five more). `f == 0.1` after `set f to 0.1` is false, for a local and a global. App matches.

## 3. Fall (0x507148, 0x5295d0, 0x561ee0)

- H. Fall marks the actor as falling from where it stands: its present z becomes the height it fell from, and it gets the falling flag and air physics. No knock-down and no damage by itself; damage comes from the landing, by the distance since. On the ground it lands
  at once, with none. It works on the player too.
- H. So movement bit **0x4000 is falling**: set there, cleared at the landing.
- App: no Fall in the Runner.

## 4. A placed copy's first run (0x5097ea, 0x4dc030, 0x48ac30, 0x40f679)

- H. In a frame the global scripts run first, then the references' scripts: the player's, then cell by cell the persistent list, the actors' list and the temporary list. A reference runs when it has its 3D (or is disabled).
- H. A copy is put at the **end of the persistent list** (an actor at the end of the actors' list) of the player's cell, and the walk takes the next entry as it goes. So the copy's script runs **in the same frame** when a global script placed it, or
  a script whose list comes before or is the same one; else in the next frame. M: that the copy has its 3D by then.
- App: a placed copy waits for the scene to be drawn again (`_dirtyScene`, `73_wg_scripts.js:1067`).

## Not settled

- Whether a load clears the changed mark of a script (else each later save holds it too). The outcome of a changed global script on an old save, in the game.

## Proposed names (`names.tsv` unchanged)

None.

## Recommended changes, ranked

1. H/M. A check of a save against the load order: for each SCPT in the `.ess`, compare SCHD's counts and code size with the winning plugin's. Size 0: "this global script has stopped for good in this save". Different: "this script was changed after
   the save; it runs cut short or past its end". (Wraithguard's save check; the reader of `.ess` records.) Not something the game or the CS tells anyone.
2. H. `set` on a global: `Math.fround(v)` for every kind, and cut to an integer at the read (`viewer-shell/ui/src/73_wg_scripts.js:570`, `read` just above, `95_wg_play_talk.js:180`).
3. H. Fall in the Runner: note the present z as the height fallen from and let the walk's fall take over (`73_wg_scripts.js`, beside `placeatme`). Low.

No change needed: the wrap of a long, float compares.
