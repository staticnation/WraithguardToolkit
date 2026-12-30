# r103: a drop onto the world, the script Drop, what holds a change of view (game, read 2026-12-30)

H = read in the code, M = inferred. Read only: nothing in the Ghidra project or in the app was changed, and nothing was run in the game or in Play.

Program: `/CS-Ghidra/Morrowind.Original.exe` (unpatched). Questions: TODO.md "A drop onto the world" and "Toggle POV waits"; OPEN.md r73_reading_list §2.4.

## 1. The ray (0x590560, 0x6f3050, 0x6f0350, set up at 0x58e0f0)

- H. Three searches: the pick root (items, actors, activators), the object root (statics), and outdoors the land, in steps of 32. The player's own body is hidden for them. **The nearest of the three decides**: with a normal's z
  under 0.5 nothing behind it is tried. App matches.
- H. The normal is the flat triangle's by its winding, turned with the object, not smoothed and **not turned to the ray**. Only front faces are met, two-sided shapes included: a back face is passed through. App: turned to the ray, and
  two-sided shapes met from both sides (`06_gl.js:7067-7125`).
- H. A skinned shape is met by its bounding sphere, not its triangles (the switch 0x7dea4c is set to 1 at start, 0x41792d). When it is the nearest of its root, **that root's answer is thrown away**, whatever lies behind it there. So a
  person in front hides items and activators behind, while statics and the land still count. App leaves skinned shapes out and takes what is behind.
- H. While something is on the cursor the same ray runs each frame: cursor 3 when it finds a place, 4 when the thing would go to the player's feet (0x58f810). App has neither.

## 2. With no place found

- H. The place is the player's own position. **Mobile flag bit 21 is "standing on something"**: set by walking, falling and swimming when they find a floor (0x55258a, 0x552cda, 0x552f7e), cleared before each looks. With it set, that is all.
- H. With it clear (in the air, levitating, swimming), a ray goes straight down from half the body's height, with **no limit of length and no test of the normal**, against both roots and outdoors the land's height; the nearest wins. So a
  thing dropped while levitating falls to the ground. This corrects r73 §2.4 ("bit 21 skips the fall-back").
- App: `settle` always asks, only as far as the feet, and wants a normal of 0.5 (`95_wg_play_menus.js:465-471`): in the air the thing hangs at the feet.

## 3. The reference (0x49b090)

- H. **A stack is one reference with its count.** App places up to 20 single ones, 4 apart, and loses the rest (`95_wg_play_menus.js:384-390`).
- H. **Gold becomes a pile by its count**: under 5 gold_001, from 5 gold_005, from 10 gold_010, from 25 gold_025, from 100 gold_100 (table 0x791c54), and keeps the count as its own data. App drops coins.
- H. Raised by the absolute value of the box's lowest z when that is under 128, so a mesh wholly over its origin goes up too. The box is the record's (0x4eefc0): the mesh's "Bounding Box" node when it has one, else all its geometry.
  App: only a mesh reaching under its origin, and the drawn box (`lift`, `:473-483`).
- H. All three of the player's angles are copied (0x5902f0 on). The player's x and y are 0 as a rule (M), so the heading alone is the same.
- H. A bound item is told by its id against the twelve sMagicBound...ID settings, without case (0x6313e0). App matches. H. The item's Down sound plays.

## 4. The script Drop (0x50b353, 0x52c460)

- H. Unpatched, the thing lands where a ray through the **middle of the screen** meets the world (§1, §2), whoever drops it, turned as that actor is. Fix 46 puts it where the actor stands.
- H. **There is no test that the actor carries it.** One is taken from the pack if there is one, and one reference with the whole count is placed: `Drop gold_001 100` takes one coin and leaves a pile of 100. Corrects script_runtime ("must be
  carried"). When the copy taken has data of its own, the count is not written: one is placed. A count of 0 places one.
- App: takes the count, needs the item carried, places one reference without a count 40 beside the actor, not turned (`73_wg_scripts.js:1151-1165`).

## 5. A change of view (0x542530, 0x542570)

- H. The end of the idle camera only asks for the change back; it then waits as any other does, for a knockdown or a group of 128 or more. App goes back at once (`95_wg_play.js:1446`, `swingEnd(true)`).
- H. So does its start from the first person. App matches (`swingStart`).
- H. Drawing and putting away hold the view: they play the weapon's group (137 to 145) on the upper body. App matches.
- H. 0xff is what the animation update writes as a slot's group ends (0x46cc50 and twelve more places). M: the next group is asked for in the same frame, so it is not met.

## Not settled

- Whether a person's bounding sphere is asked in its resting pose or as animated.

## Proposed names (`names.tsv` unchanged)

0x7dea4c `global_NiPick_pickIgnoresSkinInstances` is the project's own; "skinned shapes by their sphere" says it better.

## Recommended changes, ranked

1. H. One reference with a count for a dropped stack, and gold as a pile by its count (`viewer-shell/ui/src/95_wg_play_menus.js:384-392`; `refCount` at `:1099` reads `lay.count` already). Nothing is lost over 20 then.
2. H. In the air or water with no floor, drop to whatever is under the player, however far, with no slope test; standing, use the feet's own position (`95_wg_play_menus.js:465-471`).
3. H. Script Drop: the ray through the middle of the screen, the actor's angles, one reference with the count, one taken from the pack, no test of carrying; where the actor stands as fix 46's switch
   (`viewer-shell/ui/src/73_wg_scripts.js:1151-1165`).
4. H. The idle camera's end waits for a swing or a cast (`viewer-shell/ui/src/95_wg_play.js:1446`: `swingEnd()` without `now`; keep `now` for the end of Play at `:1618`).
5. H. Raise by |lowest z|, from the "Bounding Box" node when the mesh has one (`95_wg_play_menus.js:473-483`). Low.
6. H. For a drop, back faces are passed through and the normal is not turned (`viewer-shell/ui/src/06_gl.js:7067-7125`, under `opt`); a person in front hides items and activators behind. Low.
7. H. Cursors 3 and 4 while a thing is held over the world. Low.

No change needed: bound items, the heading, the hold while drawing. Their TODO guesses can go.
