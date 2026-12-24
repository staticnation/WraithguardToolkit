# r42: Object Window, usage dialog, land and region (CS 1.2, /TES Construction Set.exe)

Read only (decompile, read_memory, strings). No xref endpoint: found by caller chains and by reading jump stubs. Confidence H/M/L in brackets.
Names file: r42_cs_names.tsv.

## 0. Three existing names are wrong (H)
- 0x451320 (named GUESS_CreateObjectFromFile) is the real **Object Window dialog proc** (7.8 KB: tab control id 0x412, list control id 0x411, menus, drag and drop, WM_DROPFILES, mouse capture). It calls FormatObjectWindowColumn (through stub 0x402b3a) from LVN_GETDISPINFO.
- 0x435b80 / 0x4360a0 (named "cell view") are the **Use Info dialog** (what uses this record): proc 0x435b80, list filler 0x4360a0. Not the Cell View window. It is opened from the Object Window right-click menu command 0x70 (template 0xdc, proc stub 0x402d2e).
- 0x43b6f0 (named ObjectWindowDialog) is the **"Cells with Bad Land"** list (title string), titled "Land Test" for its saved window position.
The main Cell View window (interior/exterior switch) was not found in this run: no proc in 0x435xxx-0x43bxxx has it. The strings "Go To Cell" (0x6962fc), "Cell View" (0x6928f0) are referenced from code I could not reach without xrefs. Item 2's interior/exterior switch is therefore unanswered (open).

## 1. Object Window (0x451320)
### Tabs (H)
23 tabs, in this order; tab label table 0x6a3c08, record tag table 0x6a3cc4 (the tab index is the index into both; current tab global 0x6ceffc; per-tab column-set objects 0x6cef38, 0x10 bytes each: tag, saved sort, column widths state, list of forms):
0 Activator, 1 Apparatus, 2 Armor, 3 Body Part, 4 Book, 5 Clothing, 6 Container, 7 Door, 8 Ingredient, 9 Light, 10 Lockpick, 11 Misc Item, 12 Probe, 13 Repair Item, 14 Static, 15 Weapon, 16 NPC, 17 Creature, 18 Leveled Creature, 19 Spellmaking (SPEL), 20 Enchanting (ENCH), 21 Alchemy (ALCH), 22 Leveled Item.
Spells and magic-effect-using records come from the data handler's spell list (+0xc); every other tab from the object list (+8). A tab holds only the forms whose type tag equals the tab's tag. Tab key: Tab / Shift+Tab (list key handler, notify -155 with key 9) moves to the next / previous tab, wrapping at 23. Not on the tabs: Static is tab 14 (so statics are listed), but there is no Region/Cell/Script tab.

### Columns per tab (H; from the column builder 0x441050 and the cell formatter 0x43c330)
Every tab starts with **ID** (left) and **Count** (centred). Then, in this order (C = centred numbers/flags, L = left text):
- Activator: Name, Script, Model*.
- Apparatus: Type(C), Name, Script, Weight, Value, Quality, Inventory.
- Armor: Type(C), Name, Script, Weight, Weight Class(C), Value, Health, Enchanting, Enchantment, Rating, Inventory.
- Body Part: Type(C), Race, Part? (header 0x694874 "Part"), Female(C), Playable(C). It has no Model/Persists columns after it; it ends with Blocked.
- Book: Name, Script, Weight, Value, Scroll(C), Teaches, Enchanting, Enchantment, Inventory.
- Clothing: Type(C), Name, Script, Weight, Value, Enchanting, Enchantment.
- Container: Name, Script, Weight, Organic, Respawns, Item List.
- Door: Name, Script.
- Ingredient: Name, Script, Weight, Value, Effect 1..4, Inventory.
- Light: Name, Script, Sound, Weight, Value, Time, Radius, Inventory.
- Lockpick / Probe / Repair Item: Name, Script, Weight, Value, Quality, Inventory (Lockpick, Probe, Repair also have the Quality column; Misc Item has only Name, Script, Weight, Value, Inventory).
- Static: only the common ones (below).
- Weapon: Type(C), Name(C?), Script, Weight, Health, Value, Enchanting, Enchantment, Speed, Reach, Chop Min/Max, Slash Min/Max, Thrust Min/Max, Inventory, Ignores Resist, Silver Weapon.
- NPC: Name, Script, Level, Race, Female, Class, Faction, (the 0x6944d4 header, probably Rank/Cost), AutoCalc, Essential, Respawns, Animation, Persists.
- Creature: Name, Type(C), Script, Sound, Level, Essential, Respawns, Movement Type, Weapon/Shield, Biped Anim, Persists.
- Leveled Creature: All <= PC(C), Creature List, Persists.
- Leveled Item: All <= PC(C), Item List.
- Spellmaking: Name, Type(C), (0x694558 header, Cost), AutoCalc, PC Start Spell, Persists-less.
- Enchanting: Charge, Type, Cost, AutoCalc.
- Alchemy: Name, Script, Weight, Cost, AutoCalc, Inventory.
Common tail for every tab that falls through (all except those that jump straight to Persists): **Model**, then **Persists**(C) for the types that can persist, then always **Blocked**(C). Exact per-type tail is in 0x441050; types that go to LAB_004411cc (Body Part) skip Persists.
Header strings (global header table 0x6944b0, 64 entries, index = sort key): 0 ID, 1 Count, 2 Model, 3 Name, 4 Race, 5 Class, 6 Faction, 7 Script, 8 header at 0x69437c, 9 Rank, 10 Type, 11 Weight, 12 Value, 13 Health, 14 Quality, 15 Inventory, 16 Enchantment, 17 Rating, 18 Speed, 19 Block, 20 Reach, 21..26 Chop Min, Chop Max, Slash Min, Slash Max, Thrust Min, Thrust Max, 27 Ignores Resist, 28 Part, 29 Female, 30 Scroll, 31 Teaches, 32 Level, 33 Key, 34 Trap, 35..38 Effect 1..4, 39 Time, 40 Radius, 41 Uses, 42 Cost, 43 Item Name, 44 Animation, 45 Creature List, 46 Item List, 47 Enchanting, 48 Playable, 49 Charge, 50 Weight Class, 51 AutoCalc, 52 Organic, 53 Essential, 54 Respawns, 55 Movement Type, 56 Weapon/Shield, 57 Biped Anim, 58 All <= PC, 59 Persists, 60 PC Start Spell, 61 Blocked, 62 Sound, 63 Silver Weapon. (Per-index assignments from 8 up are medium, read by address order; the strings are exact.)
Column widths are kept globally by header text (0x442770 reads the live widths on tab leave and window close; 0x442700 inserts each column with its saved width). Columns inserted with format 0 are left, format 2 centred. Column id order is the creation order.

### Count and users (M)
Column "Count" shows the integer returned by the form's virtual slot +0x1c (for items it is the field at form+0x40; in the Armor class vtable the slot is stub 0x4042c3 to 0x4b6980: return form+0x40). The display is "%d", then " *" when the form's modified bit (form flags bit 1) is set, then " D" when the deleted bit (bit 5) is set. The same value is the "Ref Count" of the objects list in the Use Info dialog. What increments form+0x40 was not found (no xrefs); the reference report 0x4ff4d0 recounts by walking every cell's persistent (+0x30) and temporary (+0x40) lists, so it is the number of references. The editor's Count (placed refs) is the same idea (M).
"Users": the Use Info dialog (menu command 0x70). It lists, for the selected record, objects (list 0x665: Type, Object ID 200px wide, Ref Count) and cells (list 0x666: Cell Name 200px, a "x, y" column 60px, Ref Count 40px). Rules (H, 0x4360a0): for a SPEL/MGEF/ENCH record the objects come from who uses it (spells use script +0x37 etc.); for an ordinary form each object that references it by id in its own fields (leveled lists, containers by inventory, NPCs and creatures by spell/item/class/faction, cells by references whose base object (ref+0x28) is that form and which are not deleted). The cell list is built by walking every cell (interior and exterior) in the cell tables (+0xafb8) and counting references in the persistent list (+0x30; exteriors/others use temp list +0x40 when the target is not an NPC/creature/container, see bVar1) that point to the form and are not flag-bit-5 deleted; one row per cell with a count. Region records list the cells whose region matches.
Sort in Use Info: object list key = column*2+bit; Type column sorts by tab index order of the form's type then... actually 0x436c70: column 0 compares the type's tab-label text (case-insensitive), column 1 compares the id text; the cell list (0x436d80) compares name / grid text case-insensitive and the count numerically. Click on the header toggles bit 0 when the same column is clicked again. Double-click on a cell row (when the target is not SPEL/ENCH/LEVI/LTEX): finds the reference in that cell, moves the camera there and selects it (0x4a1370, 0x469b40); "Cell Name" 200, "Cell Coord" are the Bad-Land list titles.

### Sort rules (H, comparator 0x43ed10)
- Comparator arg is the stored sort state = headerIndex*2 + bit. Initial state 1 for all 23 tabs: ID column, bit 1. Bit 1 = ascending (the comparator returns the reversed sign when bit is set). Click a header: the clicked header text is matched by string compare against the 64-entry header table; clicking the same header toggles the bit, clicking another sets bit 1 (so a new column starts ascending). The sort key is the header, not the column position, so the key stays valid across tabs.
- Text columns (ID, Name, Model, Race, Class, Faction, Script, Item Name, Teaches, Animation, Sound, Item/Creature list first entry, Effect 1-4 etc.): case-insensitive _stricmp of the virtual accessor's string (ID slot +0x20, Name +0x48, Model +0x38, Script +0x4c, ...).
- Number columns (Count, Weight float, Value int, Health int, Quality float, Enchantment Points int, Rating, Speed, Reach, damage min/max bytes, Level, Cost, Radius, Time, Uses, Charge): numeric compare of the field. Flag columns (Persists, Blocked, Essential, Respawns, AutoCalc, Playable, Female, Organic, Scroll, PC Start, Silver, Ignores Resist...): by bit.
- Weight Class: by ClassifyArmorWeightClass result. Weapon Type / Armor Type / Light-Medium-Heavy: by text through the type name table (0x6a3d40 etc.) or by index.
- Ties: there is **no secondary key**. Equal keys return +1 both ways (before the sign flip), so the order of equal rows is whatever the list control's sort happens to leave (not stable, not deterministic). A non-existing value (a null script or enchantment pointer) sorts as "less" than any value (explicit checks make a missing one sort after in ascending order).
- Numbers are not parsed from text: the compare reads the record, never the cell text, so "10" does not sort before "9" (the editor compares the same way: number kind compares numbers, text compares lowercase).
- The list re-sorts after: tab switch, tab key, a new object added (0x453b70), after delete, and message 0x41b.

### Filter (M)
There is no text filter box in this window in 1.2 beyond the tab itself. What looks like a filter is the global Search dialog (0x4378d0 / 0x4370c0, named in r41) that lists hits elsewhere. The only filtering is the tab = type and the list view's own quick-search by typing (default list control). Editor's "Filter / Modified only / Defined in" are all additions.

### Double click, drag, menus (H)
- **Double-click** (NM_DBLCLK, -3) on a row: 0x43ff60: opens that record's edit dialog modelessly: Enchanting, Creature, Leveled Creature (A), Leveled Item (B), Spell, NPC use their own dialog proc; Alchemy uses an unnamed proc 0x4035bc; everything else the generic object dialog GUESS_HandleObjectDialogMessages. Dialog template id table at 0x69460c, 8 bytes per tab (a 0 id means no dialog: Static has none for edit? entries with 0 return silently).
- **Right-click** (NM_RCLICK, -5): popup menu chosen by tab: Alchemy, Enchanting, Spell each have a menu (ObjPopup_AC_P, ObjPopup_AC, ObjPopup_SM), Leveled Creature/Item and Body Part use the base ObjPopup; NPC adds "Toggle Auto Calc" (menu id 0x9d2f inserted before and deleted after) to ObjPopup_P. Menu loaded names: ObjPopup, ObjPopup_SM (spells), ObjPopup_AC (alchemy/enchant), ObjPopup_AC_P, ObjPopup_P. Menu commands seen: 0x9cf6/0x9cf8 (new object variants, sends a synthetic click at the cursor), 0x9cf7 (edit selected, dbl click), 0x9d2c (toggle AutoCalc on every selected: flips the flag on non-deleted ones; only Spell/Alchemy/Enchanting/NPC), 0x9d3b (toggle a spell flag bit 1 "PC start" on selected non-deleted spells), 0x9d1b.. (make an Enchanting from the selected spell/item: asks for "<id>_EN" name, rejects duplicates by looping the "ID is not unique" dialog, adds via DataHandler_AddNewObject), 0x2d new, 0x2e delete (with ConfirmDeleteObject for each selected; Body Part tab revalidates default body parts), 0x70 Use Info, 0x71 select all, 0x9d2f Toggle... (the 0x9d2f case also toggles the "persistent" flag on every selected record for non-spell/enchant types, and asks to alter references, per string at 0x697734).
- **Rename in place** (LVN_ENDLABELEDIT): 0x440630: ids longer than 32 chars (23 for creature, container and NPC records) are cut; empty ids give "All objects must have an ID"; an id that differs asks "Create a new object? Yes/No" (title "Create New Object"); Yes: makes a copy under the new id of the same class via the right constructor and adds it (the old one stays); an existing id gives "Object's ID is not unique. Previously defined in ..." (the CS shows the defining plugin).
- **Drag** (LVN_BEGINDRAG, -109): starts a drag with a custom cursor unless the tab is Enchanting (20); it first pre-loads the model nif of each selected item ("Meshes\\%s") for tabs with a model; mouse capture; on release (0x202) it posts message 0x407 with the drop point to (a) the render window when dropped there, except for Spellmaking, Enchanting and Leveled Item (tabs 19,20,22): places new reference(s) at the cursor; (b) a child list of an edit dialog (list control ids 0x3fa, 0x5cd, 0x3eb, 0x639) when the dialog title contains "Leveled", "Container", "NPC", "Creature", "Birth..." etc: adds the dragged forms to that list. Rules: Leveled Creature lists accept NPC, Creature, Leveled Creature only; Birthsign lists accept spells only; Leveled Item: items; Container/NPC/Creature inventory: items (incl. leveled items). The not-allowed cursor is shown otherwise (mouse move 0x200).
- **Drop files** (WM_DROPFILES 0x233, only tabs 0-17 and 21): each dropped file's base name (<32 chars, else logged "Filename too long") becomes the id and, if the id is unused, a new record of the tab's type is built (default constructor), its id set, edit-dialog Fill called, added to the data handler and the id table, and the list refreshed. For a .nif this is the "drop a mesh to make a static/item" shortcut (the file name is the id; the model is set by the Fill/model default).
- Delete: command 0x2e. New: 0x2d via 0x4404a0 (creates the dialog for the tab).

### Window and column state
Window position under "Object Window" in HKCU Software\Bethesda Softworks\TES3\<class> (Screen X, Y, W, H); first run places it left half of the main client area below the toolbar. Column widths saved by header name. Sort state is per tab and kept for the session only.

## 2. Use Info dialog (0x435b80) - the thing named cell view
Described above (two lists: ids 0x665 objects, 0x666 cells). Initial: both sorted col 0 ascending. Selecting a row does nothing; double-click on an object row does nothing for SPEL/ENCH/LEVI/LTEX targets; on a cell row, for other targets: finds the first matching reference of that cell (0x535140) and, if the cell is the current one, moves the camera to it; otherwise loads the cell and centres (0x4a1370 then 0x469b40). Closes on OK/Cancel (ids 1 and 2).
The sibling reports with identical shape: "Interior Doors" (0x43a6f0 / 0x43ab80: interior cells (0x5397a0 true) none of whose references are a teleport door / reference to base 0x6d566c; one column; double-click moves to the first door reference ref+0x38..0x40), "Dialogue Conflicts" (0x43b1c0: records ID, Type columns, lists forms found by id from the data handler list +0x38), "Cells with Bad Land" (0x43b6f0: columns Cell Name, Cell Coord, double-click centres the camera: x = (grid<<13)+4096). Same sort scheme: header*2+bit, toggled. These are the CS's report/diagnostic lists.

## 3. Render window selection basics (L)
Not read. Known: Snap Grid and Snap Angle are registry/INI strings at 0x6965cc and 0x6965d8; "Snap to grid" and "Snap to angle" are menu strings at 0x6980bf, 0x6980cc. The camera-centre helpers are 0x4a1370 (change active cell to a form and centre on position) and 0x469b40 (refresh/render to a position). The selection-box and snap code paths were not located.

## 4. Land and Region
### Region record save (H)
Region save is the vtable slot at +8 of vtable 0x6735a8, stub 0x403b16 -> **0x495bd0** (292 bytes), not 0x495600 (that is the copy-from used by Region-copy: copies name, display name, the 10 weather bytes, sleep creature, map colour, sound list). Subrecord order of 0x495bd0:
1. record header flags from ComputeRecordHeaderFlags.
2. DELE (4 zero bytes) **first**, only when form flag bit 5 (deleted) is set. (This differs from CELL, which writes NAME then DELE.)
3. NAME: region id (null-terminated, strlen+1).
4. FNAM: display name (strlen+1).
5. WEAT: 10 bytes (the weather chances).
6. BNAM: sleep creature id (strlen+1), only when a creature is set.
7. CNAM: 4-byte map colour.
8. SNAM per sound entry in list order: 33 bytes = 32-byte sound id (padded; the buffer is not cleared, only copied up to the NUL) followed by 1-byte chance.
Region constructor defaults (H, 0x4953e0): weather chances 0,5? read: bytes at +0x50..: 5, 0x19 (25), 0x23 (35), 0x14 (20), 10, 5, 0, 0, 0, 0: clear 5, overcast? 25 etc. i.e. defaults the chances sum 100 in the first 7 entries only after rounding (5+25+35+20+10+5 = 100). Map colour default 0.

### Land record load (H, 0x50ec00)
Eager for every plugin: header (flags offset/size words to +8; the form file offset +0x18 and the file's (+0x280,+0x284) pair to +0x1c/+0x20), **DATA** (4 bytes flags into land+0x14; then the "built" bit is cleared by 0x5108c0(0)), **INTV** (grid x, y to +0x240/+0x244), **VTEX** only if DATA bit 4 (texture list) is set (per 16x16 texture cells: index-1 mapped to the LTEX form by index; "Land (%i, %i) unable to load texture" warning when missing).
On demand / active-plugin only: VNML, VHGT, VCLR are decoded **only** when the loading file is the active plugin (check 0x4f6f00) or the data handler's merge-mode flag +0xb0c8 is set, and only when the matching DATA bit is set (VNML+VHGT: bit 1; VCLR: bit 2). Before the loop, BuildLandArraysFromTemplates allocates the 16 sub-meshes only in those same cases. Land of a plain master is therefore left unallocated and later loaded from the stored offsets. The offsets are stored two ways: by the loader itself and by pass 0x503a40 (LAND forms: reads only INTV, finds the cell by grid, stores the file offset +0x18 and the file pair +0x1c/+0x20 into the cell's land object via 0x539e40) and by 0x503b50 (PGRD forms: reads DATA (44-byte layout reads the 0x2c record including a 0x20 name tail; the 12-byte old layout reads x,y) and NAME, finds the cell by interior name else by grid, stores offset and pair into the cell's path grid object at +0x34/+0x38/+0x3c). **What triggers the on-demand read from those offsets was not found** (M that master LAND and PGRD are read lazily when a cell is activated; inferred).
Decoding (H): VHGT = float base + 65x65 signed bytes; running sum along a row, the first value of each new row restarts from the previous row's first value (so column 0 integrates up the rows), height stored x8; vertices are 16 sub-meshes of 17x17 (stride 65 in the source), x,y = index*128-1024, z = height*8. VNML = 65x65x3 signed bytes /127 and renormalised (zero vectors stay zero). VCLR = 65x65x3 bytes -> ARGB (alpha 0xff). After the loop, for the active plugin and not merge mode: set the "built" bit (0x8), **RecomputeLandNormals** (stored VNML is not what ends up used), then 0x510ec0 (builds meshes). The land object's scene node name is "LAND (x,y)".

## 5. Differences from Wraithguard's Editor, ranked (facts)
1. Object Window columns: the Editor already has ID, Count (placed refs), the type's own columns from the engine (`editColumns`), Model, "Defined in", Persists, Blocked, Modified. The CS has no "Defined in"/"Modified" columns; it marks a modified row with " *" and a deleted one with " D" inside the Count cell. Count in the CS is a stored per-form counter, the editor's is computed.
2. Sort: the CS gives no tie-break; the Editor's stable JS sort ties keep the previous order. Not a gap.
3. Rename in place with "Create a new object?" (CS) - Editor: not checked here (editor creates via dialog); worth checking that renaming an id in the Editor asks, makes a copy, and does not rename the original.
4. Drag from the Object Window: render window (place reference), list controls in Container/NPC/Creature/Leveled/Birthsign dialogs with type rules; Editor has drag to render only? (not checked in detail; 50_wg_editor_objects.js has no dragstart/drop at all by grep: gap).
5. Drop of a file onto the list creates an object named after the file: no equivalent.
6. Menu commands: toggle AutoCalc, toggle PC-start spell, make Enchanting "_EN" from a spell, Use Info with objects+cells lists: Editor has a "Count"; the Use Info dialog (objects and cells that use a record, double-click to go) is a gap unless "Users" exists elsewhere in 50_wg_editor_*.js (not found by grep).
7. Region save order: DELE is first, NAME second (unlike CELL). Check the Editor's REGN writer follows this and writes SNAM as 33 bytes with the id NUL-padded (a stale-byte tail is possible in the CS: the buffer is copied, not cleared).
8. LAND: the CS recomputes normals for the active plugin on load; do not trust stored VNML when re-saving an edited plugin (VNML is still written back from the recomputed normals on save). Not verified how the CS writes LAND (not read).
9. Reports (Interior Doors, Dialogue Conflicts, Cells with Bad Land): no equivalents.

## 6. Open items
- Main Cell View window (interior/exterior switch, columns "name, grid, references, pathgrid" are in the Editor's cell list per 50_wg_editor_cells.js; the CS original was not located): needs xrefs for strings 0x6928f0 / 0x6962fc.
- What increments form+0x40; what triggers lazy LAND/PGRD reads from the stored offsets; LAND and PGRD save.
- Render-window selection box and snap.

## 7. Caveats on this file (read before relying on it)
- H items are read directly from decompiles: tab list and tag order, header table strings, sort state encoding (header index*2 + ascending bit, initial 1), comparator behaviour (no tie-break), double-click / drag / drop / right-click dispatch, Region save order (0x495bd0), Land eager-vs-active-only chunks.
- Per-type column lists in section 1 come from 0x441050; the type names for Body Part's "Part" column and the exact header for index 8/9/0x6944d4 are inferred from address order (M). The Creature "Type" and Weapon "Name" centred-vs-left flags are as decoded (format 2 = centred) but I did not re-check each one.
- The "Filter (M)" statement (no text filter box in the 1.2 Object Window) is from the proc having no edit-control handling; not proven.
- The region constructor default weather bytes in section 4 are listed as read (5, 25, 35, 20, 10, 5, 0, 0, 0, 0) with my guess about their meaning; treat the arithmetic comment as unverified.
- Use Info row-selection details (which lists use which field) are summarised from 0x4360a0; the per-type field offsets were not mapped one by one (M).
