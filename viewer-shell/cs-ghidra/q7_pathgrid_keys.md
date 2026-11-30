# Q7: Construction Set path grid editing mode - keys and mouse

Method: no decompile of FUN_0045a3f0. Found the mode flag via the Path Grid dialog's messages to the render window, then read the message jump tables and the instructions at each read site. All addresses are in TES Construction Set.exe. Read only.

## Globals (render window proc FUN_0045a3f0)
- Message 0x41A (user message the Path Grid dialog at 0x553xxx sends to the render window, 0x6ce93c): the case at 0x45fe58, sub-code in wParam. 0 clears (0x6cf7a0, 0x6cf7a4 = 0, 0x696db8 = -1, 0x6cf791 = 0). 1 sets 0x6cf7a0. 2 sets 0x6cf7a4 (+ 0x696db8 = point index).
- 0x6cf791 (byte) = **path grid editing mode on** (every path branch tests it). 0x6cf790 = landscape-edit mode (other branch).
- 0x6cf7a0 = the cell's path grid being edited; 0x6cf7a4 = the ONE selected point (single selection); 0x696db8 = its index (shown in the status text "%.0f, %.0f, %.0f (idx %i)", 0x45cad3 "Path Grid Point").
- 0x6cf78c = Ctrl held (refreshed by GetKeyState(VK_CONTROL) at the top of every message, 0x45a56d); 0x6cf784 = Shift held (kept while VK_SHIFT is down); 0x6cf78f = left button down; 0x6cf794/0x6cf795 = left/right button used for camera navigation; 0x6cf786/787/788 = X/Y/Z key held (set by VK 'X' 0x45b00a, 'Y' 0x45b037, 'Z' 0x45b069, cleared on key-up, 0x45c0a0..).
- Picking: a point's scene node is named "PGPt<index>" (string 0x696e7c); a hit whose node name has that prefix is a point.
- The "Path Grid editing" string 0x6980ec has no code xref: it is a toolbar tooltip in a string table (next to "Landscape editing").

## CS bindings while the mode is on
| Input | Action | Evidence |
|---|---|---|
| Left click on a point (no Ctrl) | Select it (the old one is deselected; clicking the already-selected one does nothing) | WM_LBUTTONDOWN case 0x45ce18 -> 0x45d166 -> select at 0x45d28d..0x45d2d9 |
| Ctrl+left click on another point | Toggle the connection between the selected point and the clicked one: if connected, remove it; else add it; both directions (helpers 0x550020 "is linked", 0x550070 add link both ways, 0x5500f0 remove both ways). The selected point stays the old one. Click on a point with Ctrl and none selected: nothing | 0x45d2e3..0x45d32c |
| Left click on empty space (or a non-point) | Deselect | 0x45d3a4..0x45d3c1 |
| Left-button drag, no Ctrl, a point selected | Moves the selected point with the mouse (mouse delta; its links redraw live). Holding X or Y while dragging constrains the move along that axis; holding Z moves it vertically. Ctrl blocks dragging | WM_MOUSEMOVE 0x45e359 -> 0x45e466..0x45e557, move helper 0x403ad0 -> FUN_00464000 (also reads the snap flags in 0x6ce9a4) |
| Right click | Adds a new point at the surface under the cursor (nearest of static / landscape hit; with no hit, 500 units out along the view ray). Exterior: position wrapped/clamped to the current cell. The previously selected point is deselected and the NEW point becomes the selected one. No link to the previous point is made in this path (only add-to-grid 0x552110 + select) | WM_RBUTTONDOWN 0x45da12 -> 0x45da7c..0x45ddf7 |
| Delete | Deletes the selected point (and its links; helper FUN_005521e0), then clears the selection. Ignored while Shift is down or in camera-nav states. Outside path grid mode the same key deletes the selected references | 0x45b998, 0x45b9f1..0x45ba37 |
| C / T | With a point selected, view-centering uses the point's position instead of an object's | 0x45b294..0x45b313, 0x45b446..0x45b4d3 |
| 0,1,5,6,7,8,9 and Pause | Disabled while the mode is on (these are object-selection keys, gated on 0x6cf791) | 0x45b5b1, 0x45b67f, 0x45bc3d |
| Alt | No binding (VK_MENU not in the key table) | table 0x460b30 |
| Shift+click, box select, J/U chains | Not present: no Shift branch in the click path; selection is single | - |
| Esc | Not path grid specific | - |

The CS help (cell window / world testing pages) has nothing on these controls; only "Test/Fix All Path Grids" (removes points underwater and points without connections, moves underground points to ground level).

## Wraithguard (54_wg_pathgrid_edit.js) vs the CS
Wraithguard: click selects (Shift adds to selection); drag moves (Z held up/down, Alt onto surface); Shift+click ground adds a point linked to the selected one (lines 187-203, add()); Ctrl+click toggles a link and moves selection to the clicked point (190-197); Ctrl+drag from a point makes a connection; ground drag box-selects; J/U chain; Delete/Backspace remove; Ctrl+Z/Y; Esc.

Differences:
1. Add point: CS uses RIGHT click on the ground, no Shift, no auto-link. WG uses Shift+click and links to the selection.
2. After Ctrl+click link, the CS keeps the OLD point selected; WG selects the clicked one (line 197: `this.sel=[hit]`).
3. Axis keys: CS X/Y constrain the drag to an axis and Z drives vertical movement; WG has Z (vertical) but no X/Y lock. Alt-onto-surface has no CS equivalent (harmless extra).
4. New point becomes the selection in the CS (WG: check add()).
5. Multi-select, box select, J/U, Ctrl+drag linking, Backspace-as-delete: WG extras, not in the CS.
6. CS ignores Delete when Shift is held; the number keys are inert in the mode.

## Recommended changes (ranked)
1. Add right-click on empty ground = add a point there (no link), select the new point (`54_wg_pathgrid_edit.js`: contextmenu handler calling `add()` with a `link:false` option). Keep Shift+click add-and-link as an extra, or document it as WG's own.
2. Ctrl+click link/unlink: keep the previously selected point selected (change `this.sel=[hit]` at line 197 to leave `this.sel` unchanged), matching the CS's chaining behaviour.
3. Add X/Y axis-lock keys during point drag (extend the `E.held.has('z')` logic at ~line 268 with 'x'/'y').
4. Delete: ignore while Shift is held (CS); optionally stop deleting on Backspace.
5. Keep box select, J/U and Ctrl+drag as documented Wraithguard extras; list in the header which keys are CS-compatible.
6. Add the CS's "Test/Fix All Path Grids" behaviour check if not present (remove points underwater / unconnected, lift underground points).

Confidence: mouse down/right-click/delete/drag semantics read directly from instructions; the X/Y/Z axis meaning is inferred from which key flags the move helper receives (move helper not decompiled); "no auto-link on right-click" is inferred from the absence of a link call in 0x45da12..0x45ddf7 (callee 0x403396 not decompiled).
