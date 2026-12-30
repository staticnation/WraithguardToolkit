# r121: the Construction Set's editor tools (OPEN.md rows)

All addresses are in TES Construction Set.exe unless a line says "game". H = read in the code, M = inferred. Nothing was
run.

## §1 Turning objects (0x4652d0)
- H. One mouse pixel turns by Obj Rotate x 0.1 radian (default 1.0, so 5.7 degrees). No key: about Z by the horizontal
  move; Z held: about Y by the horizontal move; X held: about X by the **vertical** move (0x45eecc).
- H. **An NPC, creature, leveled creature or the north marker always turns about Z**, whatever key is held.
- H. Several selected: each turns by its own angles, and its position also turns about the selection's center.
- H. Snap to Angle (flag 2) rounds all three stored angles to the step, not only the turned one, nearest step. The
  unrounded sum is kept beside it, so slow drags still add up. With several selected and no whole step yet, nothing moves.
- Wraithguard: `ui/src/50_wg_editor_move.js:59-94` has the same keys; it turns NPCs on X and Y too, uses the horizontal
  move for all three, rounds only the turned axis, and 0.01 radian a pixel (`50_wg_editor.js:262`). A group can only be
  moved (`grabGroup`), not turned.

## §2 The selection box (0x45d914, 0x468270)
- H. On release, every reference of both cell lists, in all 25 loaded cells or the interior, is taken when its **origin**
  is inside the box's frustum. Ctrl adds; without it a box with nothing inside clears the selection.
- Wraithguard: `pickInRect` tests the middle of the bounding box, and Shift adds too.

## §3 Scaling
- H. S held: each pixel adds 0.01 to every selected reference's scale (0x404949).

## §4 Render window keys
- H. Modifiers are read with GetAsyncKeyState (Ctrl, Shift, and Space with the middle button) at the start of each message.
- H, with the menu's own text: A Bright Light, H Landscape Editing, M Markers, L Light Radius, W Wireframe, C Isometric,
  T Top, F2 Find Prev, F3 Find Next, F4 Collision, Ctrl+Shift+V Paste in Place, Ctrl+D Duplicate. B: cell borders,
  exterior only. Backspace: undo. F5: adds the interior's references to the scene and lights them again.
- H. Ctrl+Shift+Space+R: a box with the reference's position, rotation, source file and indexes. Space+I: object counts by
  type; Ctrl+I or Ctrl+Space+I: reference counts; Ctrl+Shift+Space+I: checks for repeated indexes.
- H. Scroll Lock turns on animation keys for the selected actors: Pause plays the next group the model has, 5 changes
  between idle and group 0x35, 6 to 9 and 0 play group 0x8d with actions 3 to 7. 1 remembers the first selected reference.
- H. The Edit menu has its own ids (Cut 0x9ca2, Copy 0x9ca3, Paste 0x9ca4, Undo 0x9ca1, Redo 0x9ce2), not the keys' ones.

## §5 Path grid drag (0x464000)
- H. X held moves along X by the horizontal pixels, Y along Y by the vertical ones, Z along Z; no key: over the ground by
  the camera's heading. Snap to Grid rounds x, y and z. **An exterior point is held inside its own cell** (0..8192).
  0x403396 only sets a flag, so a right click links nothing.
- Wraithguard: `54_wg_pathgrid_edit.js:299-318` lets a point leave its cell and leaves z off the grid.

## §6 Text Search (0x4378d0, 0x4370c0)
- H. The typed text is lowered. Each field is copied up to 4096 characters, lowered and searched, so later text in a long
  script or book is missed. **An INFO's response is not lowered**: a word with a capital there is never found. Searched:
  script text, topic ids, INFO responses, result text and filters, string settings, classes, races, factions with rank
  names, birthsigns, spells, and each object's id, name and script. No reason to copy the faults.

## §7 Dialogs
- H. 0x427 with 0..100 is the lock level and 0x400 with 0..2147483647 the health or uses left, both in the Reference dialog
  (0x41ef80).
- H. Creature attack boxes are clamped to 0..2147483647 and coupled: a minimum over its maximum raises the maximum, and
  the other way round (0x425560). q2 was right.
- H. Weapon damage is stored from the box's low byte (0x54e280): 256 becomes 0.
- H. The NPC dialog's Disposition box also clamps what is read from it to 100 (0x46d400), so a loaded value over 100 becomes
  100 on OK.
- H. Wander has eight idle boxes, 0x3ec to 0x3f3 (defaults 60, 20, 10, then 0), written to all eight record bytes; distance
  512, duration 5. OK sets the reset byte to 1 (0x4aa510).
- H. Clothing and Armor share the seven biped rows, each a list of all 27 part names. A picked row fills the Male and the
  Female lists with body parts of the item's kind and that part, by the sex flag only; **Playable is not looked at**
  (0x41ac90). Neither does the NPC dialog's Head and Hair list: it leaves out vampire parts (byte +0x51 = 1) and other races.
- H. Spell OK refuses only an empty or repeated ID (0x432ae0).

## §8 Lists
- H. Use count: a loaded or placed reference adds one to its object (0x5369f0); a container's, NPC's or creature's items add
  their whole stack, its spells one each (0x46a500).
- H. Use Info: objects show Type, Object ID, Ref Count; cells show Cell Name, Grid, Ref Count.
- H. Cell View: the left list has Cell Name, Grid, Ref Count, Path; the right one Object ID, Type, Ownership.
- H. Object Window headers: 8 Cell, 9 Rank, 28 Part, 42 Cost.
- H. Reports sort ids without case (0x43b010); door reports show the door's id, then its cell (0x43a110).
- H. Every record read from the active plugin gets the modified bit (0x4fd150), so Export "New" writes all of them.
- H. Hint Guide (0x44b870) is a text file, quoted fields with tabs: trainers that are placed, each with its cell and three
  best skills; then all objects with type, id, name and each cell, or holder and count, that has them.

## §9 The game
- H. A race's height and weight go straight into the NPC's matrix (0x4e86b0): 0 flattens it, a negative one mirrors it, and
  nothing is refused.
- H. A magnitude range with max under min still rolls min + part of the difference, so a value between the two.

## Not settled
Landscape strokes; which list sets the type of a class skill listed twice; package and destination limits; template child
sizes.

## Ranked
1. **H** `ui/src/50_wg_editor_move.js:59` (`modeOf`): NPCs, creatures, leveled creatures and the north marker turn about Z only.
2. **H** `ui/src/54_wg_pathgrid_edit.js:299`: hold a dragged exterior point inside its cell.
3. **H** `ui/src/50_wg_editor_move.js:129` (`grabGroup`): a group turns about its center.
4. **H, low** `ui/src/50_wg_editor_move.js:86`: X held turns by the vertical move; Snap to Angle rounds all three angles.
5. **H, low** `ui/src/50_wg_editor_move.js:193` (`pickInRect`): test the object's origin.
