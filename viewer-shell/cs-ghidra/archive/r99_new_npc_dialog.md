# r99: a new NPC in the Construction Set (CS, read 2026-12-29)

H = read in the code or the dialog's resource, M = inferred. Read only: nothing in the Ghidra project or in the app was changed, and nothing was run in the CS.

Program: `/CS-Ghidra/TES Construction Set.exe`. App lines are those of the working tree on 2026-12-29.

## 1. The dialog's lists (dialog resource 0x94, 0x423060, 0x530a20)

- H. The race, class and faction combos (0x43b, 0x486, 0x490) and the head and hair lists (0x4a2, 0x4a3) all have the **sort** style. They are filled with ids. A new NPC gets entry 0 of the race and class combos.
- So the first race and class are the first by id, case ignored. App matches. M: Windows sorts by the user's locale, so ids with `_` or other signs may sort differently from the app's plain byte order.
- H. The head is entry `rand % the number of heads` of the sorted list, the hair `rand % the number of hairs`, each with its own call of the seeded `rand` (0x530e5f, 0x530ec7). App matches.

## 2. The Wander package (0x4aec60, 0x4ae5d0)

- H. The constructor sets the hour to 0 and leaves the reset byte (+0x10) alone. The writer copies that byte as it is, so a CS plugin holds whatever was in that memory. The app's 0 is as good as any.

## 3. What the NPC writer does with rank and disposition (0x52cb20)

- H. The 12-byte form takes level, disposition, reputation, rank and gold from the NPC as they are; the 52-byte one is the stats block as it is. The writer itself neither clamps the rank nor sets a disposition of 50.
- M. What r68 read is therefore done before the save, in the dialog. The app needs no clamp when it writes.
- H. The 12-byte form is for an auto-calculated NPC, except one with the id `player`.

## Already settled elsewhere

- Enchanting a worn item: r90_magic_and_player §1 (offered, and the worn list is not touched). FixMe's ray and tcl: r73_reading_list §5.

## Not settled

How the locale's sort treats signs in ids, against the app's.

## Proposed names (`names.tsv` unchanged)

None.

## Recommended changes, ranked

1. H. Offer worn things in the enchanting window (`viewer-shell/ui/src/95_wg_play_craft.js:511`, drop `!it.equipped`; r90 §1). Play should take the item off as it is used up, which the game forgets.
2. H. FixMe: a side is blocked by any hit of a level ray at the eye's height, 128 plus the player's widest side long (`95_wg_play_options.js`, `freeSpot`). Low.
3. Comments only: the two `TODO(guess)` notes in `editcore/src/edit.rs:583-585` and `605-607` are answered.
