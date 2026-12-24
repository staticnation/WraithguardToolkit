# R2: CS load rules, deleted stubs, preferences, path grid fix, duplicate, use report

Source: Ghidra `/TES Construction Set.exe` (CS) and `/Morrowind.exe` (MW), read only. All addresses are Ghidra addresses (image base 0x400000). Findings are in my own words.

## 1. An NPC placed twice

- Message (CS 0x6bf010, MW 0x7a7b74, same text in both): `This npc "%s" has already been used.` + newline + `Only the first reference will be used.`
- Where: CS FUN_00531e80 (a virtual method on the NPC base object, called through a vtable at 0x675ff8). MW has the same logic inline at 0x4d81a6 (no Ghidra function there).
- Trigger: each NPC base object holds a single "live instance" in its extra-data list (entry type 1, pointer at +8; helpers FUN_0053cf50 find, FUN_0053d410 get, FUN_0053d320 set). When a reference tries to instantiate the NPC and that slot is already filled, the method logs the message and returns NULL. Only the first instantiated reference is used.
- Scope: keyed by NPC base object, not by cell. Any second reference to the same NPC base id, in the same cell or another loaded cell, hits it. I did not find any check of the persistent flag or of "unique actor". This is at instantiation (cell/object build), not in the record loader.
- Action: warns only (message goes to Warnings.txt via FUN_00485400 and the CS message path). The second reference is not instantiated (nothing created); nothing is deleted from the data, and it stays in the plugin.
- Morrowind.exe: yes, the same code. It logs through its own warning function (0x477400) and returns 0, so the duplicate NPC reference is not created in the world. Result: same as CS, the first wins.
- Confidence: medium (message, slot logic and the NULL return are read directly; "which reference counts as first" = first instantiated, so cell load order; the exact `this` class is inferred from the 0xa94-byte actor object it builds).
- Wraithguard Verify idea: warn when an NPC base id is referenced by more than one placed reference across the loaded cells (info level), with this text.

## 2. Weapon type above 13

- Message (CS 0x6c0490, MW 0x7a8e00): `Weapon "%s" type is wrong. It is being forced to a ShortBladeOneHand.` (type 0).
- CS: in the WEAP loader FUN_0054c800, right after WPDT is read (accepts WPDT sizes 0x20 and 0x38; otherwise a message "Unrecognized TES3ObjectWEAP WPDT"). The type is held as a signed byte; if it is greater than 13 the message is logged and the type is set to 0. Because the byte is signed, values 0x80..0xFF read as negative and are NOT caught (they stay as is). 0xE..0x7F are reset.
- MW: xref 0x4f2418 does the same test (signed byte, `>= 14` -> message + type 0), in the WEAP loader. It then also treats types 12 and 13 specially: it switches the object's record class to ammo (tag 'AMMO' 0x4f4d4d41 stored at +4), i.e. arrows/bolts are ammo-class objects. So valid types are 0..13; anything else the game forces to 0, same as the CS.
- Unrelated import string 0x6c0658 `Invalid weapon type for weapon '%s'. Weapon type will remain...` is the weapons.txt import only.
- Confidence: high.

## 3. Constant effects (and "no magnitude / no duration" forcing)

Table: 143 dwords of magic-effect flags at 0x673a60, indexed by effect id (in-memory bits, not the file MGEF bits): 0x4 = no duration, 0x8 = no magnitude, 0x40 = can cast on self, 0x80 touch, 0x100 target, 0x20000 and 0x1000 are cost-related.
- Effects with bit 0x4 (duration forced to 1): ids 12, 13, 57, 60, 61, 62, 63, 69, 70, 71, 72, 73, 133.
- Effects with bit 0x8 (magnitude min and max forced to 1): ids 0, 2, 39, 45, 46, 58, 60-63, 69-73, 102-116, 120-134, 136-142.
- Bit 0x40 set for 122 of the 143 effects.

When (all at load, in a post-load virtual, not at save):
- ENCH: FUN_004df710 (called from a vtable thunk at 0x401519). For each of the 8 effect slots with a valid id:
  1. If the enchantment type is 3 (constant effect): range is set to 0 (Self). Then, if the effect lacks bit 0x40 (cannot be cast on self), it logs `Enchanting '%s' effect %i has invalid forced Self range.` (0x6a5700) and clears the slot (id = -1).
  2. If the effect has bit 0x8: magnitude min = max = 1. If it has bit 0x4: duration = 1. (This part applies to every enchantment type, not only constant effect, and is silent: no message.)
  3. For type 3 afterwards: the autocalc bit (bit 0 of the flags) is cleared and two 16-bit cost/charge fields are zeroed (exact field names unconfirmed).
- ALCH (potions): FUN_004e2440 has the same two forced-to-1 rules (0x8 and 0x4) on its 8 effects at load, silently. It then recomputes the value if autocalc is set.
- SPEL (spells): I did not find the equivalent in the spell loader (scan of all users of the flag table found only ENCH and ALCH doing this). Unknown whether spells are forced. Not located, not proven absent.
- MW: no "forced Self range" string in Morrowind.exe, so the message is CS-only; I did not locate a game-side equivalent.
- Confidence: high for ENCH/ALCH rules and flag bits; medium for the cost/charge zeroing; spells unresolved.

## 4. Deleted record stub

Header flags written for any record: flags & 0x2420 (deleted 0x20, persistent 0x400, blocked 0x2000) (FUN_00547c50). The driver FUN_004fd1d0 picks: a deleted form that is new to this file is not written at all. A deleted form loaded from a file goes through the stub writer, vtable slot +0x10, which for the generic base class is FUN_00547550 (in the table of many vtables, e.g. 0x67368c). A live form uses slot +8 (full writer).

Generic stub FUN_00547550 (keyed on the record tag):
- GLOB: NAME (id + NUL), DELE (4 zero bytes).
- SKIL, MGEF: INDX (4 bytes), DELE.
- DIAL: NAME (topic id), DATA (4 bytes read from the object at +0x14 in this code path; earlier note q1 said 1 byte, I see a length of 4 pushed, please treat as unverified), DELE.
- INFO and SSCR: the full normal body (virtual +8), then DELE.
- SOUN: NAME (id taken from the object at +0x11), DELE.
- One more type (internal tag 0x47494e41) writes a 4-byte subrecord (tag 0x59544741) from a byte at +0x10, then DELE. Type not identified.
- Everything else (the default, which includes SCPT, LTEX, CLAS, and most records using this slot): NAME (id + NUL), DELE. Subrecords kept: only these.

Records with their own full writers also have a deleted branch (reached only when the driver calls slot +8 on a deleted form, i.e. effectively not on the normal save path): SCPT FUN_005643c0 writes SCHD (0x34 bytes), then DELE, then SCVR/SCDT/SCTX; LTEX FUN_0050cff0 writes DELE, NAME, INTV (renumbered), DATA; BSGN FUN_0047f890 and others (0x495bd0, 0x49ba80: DELE with value 1 there) write DELE first and then the whole body.
- CELL FUN_00538f00: NAME, DELE, then the full cell (DATA, ...); refs: full record with DELE instead of DATA.
- LAND (FUN_00510070) and PGRD (FUN_005514b0): no DELE branch in either writer. They are written normally if the cell has them (PGRD: DATA 12 bytes, NAME, PGRP only if points, PGRC only if edges; when the editor flag at +0xb0c8 is set and the grid has no points the PGRD record is skipped). A deleted LAND/PGRD is therefore never marked by a stub.
- Confidence: medium. Per-type default is read from code; whether a given class overrides slot +0x10 was not enumerated. SCPT/LTEX/CLAS stub = NAME + DELE assumes they use the base slot.

## 5. Preferences dialog

- Dialog proc FUN_0042bbb0 (menu "Preferences"); load/save FUN_0044ac70 (defaults + registry read) and FUN_0044a770 (registry write).
- Storage: Windows registry, HKEY_LOCAL_MACHINE, key `Software\Bethesda Softworks\TES3 Editor\Movement` (DWORD values; floats stored as raw 4 bytes). Sub-keys: `...\Landscape` (Flags, Radius, Falloff, defColors, LColR/G/B, RColR/G/B) and `...\FilePath` (string FilePath). Not in Morrowind.ini. (Morrowind.ini `[General]` only holds `Editor Starting Cell`, `Editor Starting Pos`, `Editor Starting Dir 0/1/2`, written by FUN_00449700.)
- Defaults (FUN_0044ac70) and dialog fields:

| Value name | Dialog control | Default | Notes |
|---|---|---|---|
| Obj Rotate | 0x403 | 1.0 | text, atof, no clamp |
| Obj Move | 0x404 | 1.0 | text, atof, no clamp |
| Camera Rotate | 0x405 | 1.0 | text, atof, no clamp |
| Camera Zoom | 0x406 | 2.0 | text, atof, no clamp |
| Camera Pan | 0x407 | 5.0 | text, atof, no clamp |
| Land Mult | 0x408 | 1.0 | text, atof |
| Snap Grid | 0x450 | 64 | GetDlgItemInt |
| Snap Angle | 0x452 | 45 | GetDlgItemInt |
| Flags | checkboxes | 0x3c | bit 0x1 snap to grid (toolbar 0x9cc6), 0x2 snap to angle (0x9cc7), 0x4/0x10 = checkboxes 0x3f0/0x3f1, 0x20 = use local files (checkbox 0x3f2; checks for the CS CD path, message "Could not find Construction Set CD. Using Local Files." / title "Invalid Path") |
| Clip Dist | slider 0x3f6 | 40960.0 (float 0x47200000) | view distance; slider range 5..100 (percent), tick 20, value = pos * 0.01 * 40960, so 2048..40960; the label (0x68a) is formatted differently when outside 2000..8192 |
| AS Time | 1000 (edit) + check 0x3ee | 0 = off | autosave interval in minutes (SetTimer id 2, minutes * 60000 ms, FUN_0046b5e0); unchecking sets 0 |

- Autosave file: `Data Files\AutoSave.bak` (strings 0x693054, 0x6bd764), written by FUN_00501e00 using the normal save driver; "AutoSaving..." / "AutoSaving...Done!" status text (0x69770c / 0x6976f4).
- No range clamps in the dialog for speeds. The only min/max helper (FUN_0046b180) is a generic integer clamp not used here.
- Movement speed: there is no separate "movement speed" setting. The relevant ones are Obj Move, Camera Pan, Camera Zoom, Camera Rotate and Obj Rotate (multipliers).
- Render-window field of view: NOT found. There is no FOV string, registry value or ini key; the Preferences dialog has none. The camera frustum is set by a scene-manager virtual (+0x7c) taking width, height and the far distance (the Clip Dist) (call sites 0x45a6d3, 0x460141, 0x463d52); I did not decompile that method, so the FOV angle and whether it is horizontal or vertical are unresolved. Tried: string searches (FOV, frustum, perspective, aspect, angle), FPTAN/FPATAN scan (FPATAN only in unrelated code 0x5e8e18, 0x66d7c8).
- Confidence: high for registry keys, defaults, slider math and autosave; low (not found) for FOV.

## 6. Path grid "Fix invalid points"

- Function FUN_00552cb0 (path grid object method, returns the number fixed; reached through the thunk 0x402fc2). Callers: the render-window key handler (message "FixInvalidPoints fixed %i PathGrid points." 0x697018, key table case F11 at 0x45c17c) for the current grid, and the "Test/Fix all path grids" batch FUN_00444590 (messages 0x695140 `--------------------%i invalid points found in pathgrid.--------------------` per grid, then `Fixed %i pathgrids with invalid points. Check the Warning file for more info.` 0x6950e0, or `PathGrid test complete. All PathGrid points valid.` when none).
- Passes in order (each removal also removes the point's links):
  1. Exterior cell: for each point, world position = cell * 8192 + local x/y. Get landscape height at that x,y. If the height cannot be found: warn `Unable to GetLandHeight for Pt ( x, y, z ) in Cell ...` and leave the point. If land height <= point z (point on or above the land): remove only if z < 0 (message "Removing underwater point"; counts as fixed). If land height > z (point under the terrain): count it; if land height <= 0 remove it ("Removing underwater point"), otherwise raise it to land height + 5.0 ("Elevating underground point"). A point above the land with z >= 0 is left alone, however high.
     Interior cell: only if the cell has the water flag (cell +0x18 bit 2): water height (FUN_00539fe0); every point with z strictly below it is removed (counted, warned). No land test for interiors.
  2. Duplicates: for each point, compare against all later points; a duplicate is exactly equal x, y and z as floats (no tolerance). The duplicate is removed, counted, "Removing duplicate point". (Which of the pair is removed was not resolved from the decompile; it acts on the later one in the nested loop.)
  3. Unconnected: any point whose connection list is empty is removed ("Removing unconnected point"). One pass only, so points that became unlinked because of earlier removals in the same call are caught here (they are processed after pass 1/2) but not a second time.
  4. Warnings only: grid with 0 points -> `PathGrid now EMPTY!!`; more than 2000 points -> `PathGrid contains %i points!!`. No change made.
- Links to nonexistent indices / more links than a count are not examined here (no "links beyond count" check).
- If the count is > 0 it marks the grid modified (virtual +0x14); a grid loaded only for the test is unloaded when nothing changed.
- Interior messages use `Interior '%s' - ...` formats (not all printed).
- Confidence: high for passes and thresholds (+5.0, 2000, 8192, strict < for water), medium for which duplicate is dropped.

## 7. Copy/paste of a multi-selection

- The CS has no Ctrl+C / Ctrl+V clipboard for references: no "Paste" or clipboard string for references exists (only "clipboardCollection" 0x694f1c, unrelated). What exists is a duplicate command: FUN_00465da0 ("REFR CopyReference" 0x6973b4) creates a new reference of the same base object, copying position, rotation and scale (if not 1.0); owner and other extra data are not copied; the new position = old position + an offset that is the global zero vector (0x6d7194), so the copy lands exactly on the original.
- Render-window WM_COMMAND handler (index = id - 0x9cd5, table 0x460d50, byte table 0x460d64): command 0x9cd7 loops over every selected reference (selection list at 0x6ce96c), duplicates each in place, clears the selection first and selects the new copies. Command 0x9cfc duplicates only the first selected reference. Both refused while path grid mode, landscape mode or another mode is active (flags 0x6cf790/791/792). Which keys or menu items map to these ids is in the accelerator/menu resources, which I could not read.
- Relative positions: trivially kept (every copy is at offset zero from its original, so the arrangement is identical but in the same place).
- Confidence: medium.

## 8. Use Report

- No "Use Report" or "Uses" report string exists in the CS (only "Uses Left" and the item-use string). The dialog text may be in a resource template, which I could not read.
- What exists in code: a use count is kept on every object (vtable slot +0x1c). The delete confirmation (FUN_004401b0) shows `%s is in use %d times.` + `Delete it and its references?` (0x694a74), `... in use 1 time...` (0x694ab4), `Delete object '%s'?` for 0 uses (0x694a5c); scripts: `Script '%s' is used %i times. Are you sure you wish to delete it?` (0x693b64). So the "use" number is the object's reference count (placed references and users), and deleting removes those references too.
- Not found: any list-building report. Unresolved.
- Confidence: low.

## Not-found summary
- Q5 FOV, Q7 key bindings for duplicate, Q8 Use Report dialog content, Q3 spell forcing, Q4 type with internal tag 0x47494e41.

## Extra facts seen
- Preferences Flags bit 0x20 = "use local files".
- Render-window F11 (path grid mode) runs FixInvalidPoints on the current grid.
- Weapon types 12 and 13 become ammo-class objects in Morrowind.exe.

## Ranked changes for Wraithguard
1. Verify: add the Constant effect/ALCH rules: effects with no magnitude (ids above) store magnitude 1/1, with no duration store duration 1; constant-effect enchantments: range Self, remove effects that cannot be cast on self.
2. Verify/load: weapon type above 13 (as signed byte) is reset to 0 (as the CS and the game do).
3. Path grid Fix: implement the exact rules in section 6 (8192 cell size, +5.0, water strict <, duplicate = exact equality, unconnected removal, warnings for empty and > 2000).
4. Deleted stub for loaded records: NAME + DELE (INDX + DELE for SKIL/MGEF, full body + DELE for INFO/SSCR).
5. NPC duplicate warning in Verify.
6. Preferences defaults: Obj Rotate 1, Obj Move 1, Camera Rotate 1, Zoom 2, Pan 5, snap 64 / 45, view distance 40960, autosave in minutes to Data Files\AutoSave.bak.
