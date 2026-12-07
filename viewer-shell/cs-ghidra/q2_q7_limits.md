# Q2 / Q7: CS record-dialog limits and path grid mode

Source: Ghidra "/TES Construction Set.exe" (read-only). Wraithguard at c2df826.
Method note: the CS has almost no spin controls in record dialogs (UDM_SETRANGE 0x465/0x46F found only in unrelated code). Limits are EM_LIMITTEXT (0xC5) on edit controls plus one silent clamp helper (FUN_0046b180, below).

## Q2 text limits

Text limits are EM_LIMITTEXT sends in each dialog's init (control id after the length push):

| Dialog (proc) | Control | Limit | Meaning |
|---|---|---|---|
| Generic object dialog FUN_0041afd0 (ACTI/ALCH-like items, WEAP, ARMO, BOOK, CLOT, CONT, DOOR, INGR, LIGH, LOCK, MISC, PROB, REPA, APPA, STAT) | 0x404 (the ID: its OK handler reads it for "All Objects must have an ID!") | **31**; **23 when the record is CONT** | object ID |
| same | 0x424 / 0x425 / 0x414 (icon, label "Inventory Image") | 31 each (0x414 is the icon path) | name / script / icon |
| NPC dialog FUN_00423060 | 0x404 ID | **23**; 0x424 | **31** |
| Creature dialog FUN_00425560 | 0x404 ID | **23**; 0x424 | **31** |
| Spell FUN_00432ae0 | 0x404 ID / 0x424 | 31 / 31 |
| Enchanting FUN_00433a40 | 0x3e8 / 0x404 | 31 / 31 |
| Alchemy FUN_00434940 | 0x404 / 0x424 | 31 / 31 |
| Faction FUN_004270b0, Magic effect FUN_004318d0 (0x414-0x419), Sound FUN_0056da30, Birthsign FUN_0047fe00, Region FUN_00496220, others | 31 each | ID, names, icon/particle/sound ids |
| Leveled lists FUN_0051d5e0, FUN_00520240 | one control 4 chars (chance), ID 31 | |
| Infostring/Book edit FUN_004eaea0 | 0x40 (64) and 0x200 (512) | strings "Characters beyond the 64th/512th will be truncated" (006a6d6c / 006a6de8) |
| Rename-object dialog (FUN_00503e70, DialogBoxParam 0xAE) | max 31 (global 0x692c58 set to 0x1f) | "You didn't rename the object" if unchanged |

Over-length ID cannot be typed (the edit control stops at the limit); no message. An empty ID gives "All Objects must have an ID!" ("No ID"). A changed ID asks "Create a new object?" (Old ID/New ID); a duplicate gives "Objects ID is not unique! Previous object is type %s." (title "Object ID Error").

Path/model fields: the Model/icon/texture paths are not typed by hand. The model button (control 0x413, "Add Art File") picks a file; icons use control 0x414 with limit 31. Strings found:
- "Filename must contain less than 32 characters" (0x692cc4) used by NIF/Sound/Image/Texture import dialogs (FUN_0044fbb0, 0042dff0, 00414bc0, 00414e10): file name must be < 32 chars (length <= 31).
- "Filename \"%s\" too long. Must be less than %d characters. The texture/object will not be created." (0x693ea4 / 0x696968): both callers (FUN_0044d470/0042f293 for textures, FUN_00451320 for objects) push **%d = 0x20 = 32** and refuse when the name is 32 or more (31 usable).
- So every path field/file name in a record is capped at **31 characters**, in effect. No per-field "%d" differs.

Script name: control limit 31 (same as ID).

Load-time warnings (not typing limits): "The name for NPC '%s' exceeds 23 characters" (0x6bef20, code at 0x4bb7ec) and "...Creature..." (0x6a3930, code at 0x52d158). **The compared string is the record's ID (the 0x20-byte NAME subrecord via the same getter the dialog's ID box uses), not FNAM.** It matches the dialog's 23-character ID limit on NPC/Creature/Container.

## Q2 numeric ranges

One clamp helper FUN_0046b180(hwnd, controlId, min, max) (thunk 0x4044c6): reads the control's integer; non-number reads as 0; silently clamps to [min,max]; no message. Calls found (24):
- NPC dialog (FUN_00423060): control 0x427 clamped 0..65535 (level) and the eight attribute controls 0x640-0x647 clamped 0..255 (r18.md 3). Those are the only two clamps the NPC procedure makes; skills, AI Hello/Fight/Flee/Alarm, disposition, reputation and rank are in sub-dialogs not read, so their limits are **unconfirmed** (an earlier version of this note said every NPC numeric control was 0..255; that was wrong).
- Creature dialog (FUN_00425560): stats 0..255; paired min/max damage controls 0..2147483647 (min/max coupled: editing one reads its +/-3 partner).
- Faction (FUN_004270b0): reaction (0x3e9) -128..128; 0x4a7, 0x4a8, 0x4aa, 0x4ab 0..255; 0x4a9 (rank cost-type value) 0..2147483647.
- Object dialog (FUN_0041afd0): value/health/quality/etc. 0..2147483647; one field 1..2147483647 (minimum 1). Weight is float, no clamp helper.
- 0x405 -32768..32767 in one dialog (0x430443) and full signed int range in another (0x430471); 0x3ea/0x3eb 0..255 (0x42edb5/0x42ee11); control 0x427 0..100 (0x420cd6); 0x400 0..2^31-1 (0x4210ac).
- Spell (0x432f0b/0x432f6e) and Enchanting (0x433f66/0x433fc9) numeric boxes: 0..2147483647.
- Magnitude: "The maximum magnitude can not be less then the minimum magnitude!" (0x6b5798, runtime game string); "Range Error" (0x6a5674) "The effect you selected has no range defined." (0x6a5604); Enchant: "Enchanting '%s' effect %i has invalid forced Self range." (load warning).
- Spell cost vs charge: "The cast cost can not exceed the charge amount put into the time" (runtime).

I did not find hard-coded limits for health/enchant points/weight beyond the helper's ranges above, and no per-field messages for out-of-range.

## Wraithguard comparison (Q2)
- `50_wg_editor_record.js:530` new-id/copy box has maxlength 31: matches the generic limit but is **too loose for NPC, Creature and Container (23)**. Recommend: maxlength 23 when the type is Npc/Creature/Container.
- `verify.rs:405-409`: warns when `name` (FNAM) of Npc/Creature is over 23. **Wrong field**: the CS compares the ID. Recommend: check `id` chars (> 23, add Container only if wanted, the CS dialog caps it but the load check string only exists for NPC and Creature), keep the "name" limit at 31 (typed) and drop the 23 check on name. The test at verify.rs:1059 should be changed to use a long id.
- `53_wg_record_forms.js` has no per-field limits: add maxlength 31 on Name, Script, Icon and model path fields; numeric: NPC attributes 0..255 (the rest of the NPC numbers unconfirmed), Creature stats 0..255, level 0..65535, faction reaction -128..128, damage 0..2^31-1. Verify has none of these; add warnings (the CS clamps silently, so anything out of range is changed when the CS next saves).
- Verify has "the response is over 512": matches (infostring 512).

## Q7 path grid

Strings: "Path Grid editing" (0x6980ec) is a toolbar tooltip in a name table (no code xref); "Path Grid Point" (0x696ebc, used at 0x45cad3 in render-window proc FUN_0045a3f0, the hover label, with "%.0f, %.0f, %.0f (idx %i)"); window title "Path Grid - %s (%i, %i)" (0x6c0b94); "Save changes to path grid of cell '%s' (%i, %i)?" (0x6c0bbc); "TogglePathGrid" (0x6c4b6c); "Connection List", "PGPt -%i", "Tossing connect Point %i -> Point %i...". FUN_0045a3f0 is too large to decompile (timeout), so the exact mouse/key bindings were not recovered. The point list for edit/rendering is a link list, no fixed array.

Limits and checks found:
- **Warning above 2000 points**: "PathGrid contains %i points!!" (exterior 0x6c07a8, interior 0x6c07ec) in FUN_00552cb0, which tests count > 2000 (not a hard limit). Zero points: "PathGrid now EMPTY!!" (0x6c0824/0x6c0860).
- No hard max on connections per point was found.
- "Invalid PathGrid data." (0x6be158, FUN_00503e70 at 0x50439c) fires when a PGRD record's cell name is empty (an interior with no name), and the grid is rejected.
- Tools menu command 0x76 (FUN_00444590) runs the pass over every loaded cell: FUN_00552cb0 ("FixInvalidPoints", 0x697018 also from FUN_0045a3f0 for the open cell), then "Fixed %i pathgrids with invalid points. Check the Warning file for more info." / "PathGrid test complete. All PathGrid points valid." (title "All good").
- What FUN_00552cb0 fixes, logged to the Warning file: exterior point whose ground height cannot be read ("Unable to GetLandHeight for Pt"); exterior point under the land: if land height <= 0 "Removing underwater point", else "Elevating underground point" (set to land height + 5); interior point below the water level (only when the cell has water, flag 2): "Removing underwater point"; two points at identical x,y,z: "Removing duplicate point"; a point with no connections: "Removing unconnected point" (exterior 0x6c0890, interior 0x6c08ec).

Wraithguard: `verify.rs` path_grid (line 225) checks duplicates (matches), unlinked points (matches, when >1 point), links to missing points (extra). `under_ground(..., 16.0)` at line 958 uses its own margin; CS rule: below land -> raise to land+5; land height <= 0 or below interior water -> remove. Missing: the 2000-point warning and the empty-grid case. Recommend adding both to `path_grid` (warning: "more than 2000 points: the Construction Set warns"), and use +5 in any auto-fix. `54_wg_pathgrid_edit.js` (shift-click add, ctrl-drag connect, Delete, Escape, box select, Ctrl+Z) cannot be compared with the CS keys since they were not recovered; the file has no limits (no 2000 cap) - fine.

## Column titles
- Cell View (FUN_004360a0/0043b6f0) strings at 0x6928d0..: "Ownership", "Type", "Object ID", "Path", "Ref Count", "Grid", "Cell Name", plus "Cell View", "Status": exact case confirmed ("Ref Count" 0x6928d0, "Cell Name" 0x6928e4).
- Object Window (title "Object Window" 0x696624) column strings sit in a block at 0x6945xx-0x694900. Order in memory (reverse of columns): Silver Weapon, Sound, Blocked, PC Start Spell, Persists, All <= PC, Biped Anim, Weapon/Shield, Movement Type, Respawns, Essential, Organic, AutoCalc, Weight Class, Charge, Playable, Enchanting, Item List, Creature List, Animation, Item Name, Cost, Uses, ... Radius, Time, Effect 4..1, Trap, Key, Level, Teaches, Scroll, Female, Part, Ignores Resist, Thrust Max/Min, Slash Max/Min, Chop Max/Min, Reach, Block, Speed, Rating, Enchantment, Inventory, Quality, Health, Weight, Rank, Script, Class, Race, Name, Model, Count, Armor, Clothing, Skin (a separate "ID", "Type" earlier).
- Differences from `columns.rs` / `objColumns` (labels): CS "AutoCalc" vs WG "Autocalc"; CS "Ignores Resist" vs "Ignores resist"; CS "Silver Weapon" vs "Silver"; CS "PC Start Spell" vs "PC start"; CS "All <= PC" vs "All levels"; CS "Item List"/"Creature List" vs "Item list"/"Creature list"; CS "Movement Type" vs "Movement"; CS "Biped Anim" vs "Biped"; CS "Weapon/Shield" (absent in WG); CS "Enchantment" (points) vs WG "Ench. pts" and CS "Enchanting" matches; CS "Chop/Slash/Thrust Min and Max" are two columns, WG one "Chop" (min-max); CS "Chance None" not found (WG "Chance none"); CS "Item Name" (leveled/ingredient? WG "Name"); CS "Weight Class" matches; WG "Open sound"/"Close sound", "Fight", "Soul", "Defined in", "Matched", "Modified" are WG-only. Matching exactly: Name, Script, Weight, Value (if present), Quality, Health, Rating, Speed, Reach, Inventory, Persists, Blocked, Respawns, Essential, Organic, Playable, Teaches, Scroll, Female, Part, Key, Time, Radius, Charge, Cost, Uses, Level, Rank, Race, Class, Sound, Weight Class.
- Table-driven fix: edit `columns.rs` labels (const lines 45-54, 60-194) to the CS spellings above where wanted; low priority (cosmetic).

## Ranked recommendations
1. `verify.rs:405`: the 23-char rule is on the **ID**, not the name; fix field and test.
2. `50_wg_editor_record.js:530` (and new-record forms): maxlength 23 for Npc/Creature/Container IDs, 31 otherwise.
3. Add 31-char limits for Name/Script/Icon/model in `53_wg_record_forms.js`, plus the 0..255 / 0..65535 / -128..128 numeric ranges (NPC attributes are 0..255; NPC/Creature AI limits are unconfirmed).
4. `verify.rs path_grid`: add the >2000 points warning and empty grid.
5. Match the underground fix (+5 over land, remove when land <= 0) if Wraithguard ever repairs grids.
6. Cosmetic: align column labels listed above.
Unresolved: the path grid mouse/key bindings (FUN_0045a3f0 will not decompile); identity of the numeric controls other than NPC/Creature/Faction.
