# r97: spells in force in a save, item copies, who the same cell test is for (game, read 2026-12-29)

H = read in the code, M = inferred. Read only: nothing in the Ghidra project or in the app was changed. No exported save was loaded in the game.

Program: `/CS-Ghidra/Morrowind.Original.exe` (unpatched). App lines are those of the working tree on 2026-12-29.

## 1. Effect state 8 must not be in a save (0x518460, 0x464490)

- H. State 8 ("Fortify working") is Corprus's own: when it worsens it puts an effect in 8, calls its handler **once**, and puts the old state back (0x464a12). It does the same with 9 to take the sum off.
  No other place that sets 8 was found (M: a write through a register could have been missed).
- H. A working Fortify is in state **5**, like every other effect. The start sets 5 (0x5186ba, 0x5186d7), or 6 when the duration is 0.
- H. In state 8 the updater applies the whole magnitude **on every call**, without a roll, and returns before the test of the duration (0x5186ed, 0x51889d, 0x5188a9). So an effect loaded in 8 adds its magnitude
  again each time it is processed and does not run out.
- H for the code, M for the outcome: the app writes 8 for effects 79 to 84 and 117, so an exported save with one of them in force would make that number climb without end. Static should not trust such an export until it is fixed.

## 2. What a load does with an effect (0x513c00, 0x4546c0, 0x5213c0)

- H. The states are taken as saved. The actor's stats and its effect slots are taken from its own record as they stand. A working effect (5) is **not started again**, so a change already in the numbers counts once.
- H. While loading, eleven effects are applied again unless they are ending: Slow Fall, Lock, Open, Light, Blind, Spell Absorption, Reflect, Command Creature, Command Humanoid, Corprus, Vampirism.
- H. A Fortify in state 5 ends by its magnitude less the resisted part. The sum so far (+48) is used for the end only in state 9.
- H. NAME is the spell's own serial number, and the load raises the game's counter to the highest it meets. Counting from 0 is valid.
- H. NAM0 and XNAM are one byte, 0. The load reads one byte of them.
- H. No SPLM is written when nothing is in force.
- H. SPDT +120 is the place of the item's data in its stack, -1 for none. With -1 and a charge that is not -1 the load makes new data with that charge; with -1 and -1 it keeps none. The spell loads either way.
- H. SPDT +159 is the ignore resistances byte (+156 to +158 are padding).

## 3. Each copy's own data (0x4998e0)

- H. XIDX is 4 bytes: the place in the stack's data list, from 0, in the list's order. No order by worn or not.
- H. XHLT (4 bytes) is written for every copy that has data, whatever the thing.
- H. XCHG is written when the charge is not -1, is not below 0 and the object has an enchantment; the cast type is not asked. A filled soul gem gets XSOL, the creature's id with its NUL.

## 4. The same cell test (0x570a60, 0x5ecac0)

- H. `detectPresence` is the one test behind nine calls: activate, a werewolf's change, `checkTheft`, two script functions, the Contents menu's theft, Open, the player's input and the leaving of a menu. It walks
  the active actors and, **only indoors**, wants the same cell. App matches (`cellHere`).
- H. Detect on the map walks the present interior's lists, or the nine loaded cells' outside; people and creatures come from the actors' list alone. App matches.
- Not read: the head turn, the Idle lines and actor spacing.

## Not settled

What TNAM names; the item's id at +84 beside +124; which of the two script functions is GetDetected; the lists in §4's last line.

## Proposed names (`names.tsv` unchanged)

None.

## Recommended changes, ranked

1. H. **Write state 5 for every working effect** in the `.ess` export: drop `ESS_FORTIFY` (`viewer-shell/ui/src/95_wg_play_save.js:607-609`, `637`). The writer's default is 5 already (`toolscore/src/save_ess_write.rs:284`).
   Then load one export with a Fortify in Morrowind before relying on it.
2. H. Write NAM0 and XNAM as one byte (`save_ess_write.rs:289`, `291`), as the game does. Its reader takes only the first of the four.
3. H. Put ignore resistances at +159, if Play ever exports one (now 0, so nothing to do).

No change needed: NAME from 0, no SPLM when empty, the Detect lists, `detectPresence`'s test.
