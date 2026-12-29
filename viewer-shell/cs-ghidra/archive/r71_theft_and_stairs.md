# r71: who sees a theft, and how actors move over stairs (game, read 2026-12-28)

Asked by Static after two faults in Play: an owned thing taken in the Seyda Neen Census Office, in a room with no NPC in sight, was
seen; and NPCs get stuck on stairs. H = read in the code, M = inferred. Read only: nothing in the Ghidra project was changed, and
nothing was run in the game or in Play's window.

Program: `/CS-Ghidra/Morrowind.Original.exe` (unpatched; every address below). Play's code was read as it stood that day. The
replays (sections 2 and 5) are a copy of Play's ray, floor and walk arithmetic, run on the real cells and collision shapes of
Morrowind.esm: they do not cover the page itself, exteriors, mods or the walk mesh.

## 1. How the game notices a theft

- `checkTheft` 0x52c010 asks `detectPresence` 0x570a60 with its "ignore creatures" argument on (0x52c1e8): **only NPCs notice a
  theft** [H]. Only if one does, `checkAlarmRadius` 0x5704b0 collects the witnesses. An empty list files no crime.
- `detectPresence` goes through the active actors: not the thief, not of its group, not disabled; the thief not dead or dying;
  indoors **the same cell** as the thief (0x570a60, compared through both actors' `getCell`). Then the line of sight, then the
  sneak roll 0x570600. The first that notices ends it [H].
- A player who does not sneak is noticed by nearly everyone with a line of sight (the roll has only Chameleon, Invisibility and the
  shoes on the player's side) [H].

## 2. The line of sight (0x53b200, 0x53b190, 0x53af90)

- One ray between two points, each the actor's position + its height + 5, so just above both heads [H]. The height is that of
  the body's box, 133 for base_anim (section 3).
- False at once past the view distance (game +0x4c) [H]. Outdoors the land is tested first, then nine cells; indoors the
  present cell only [H].
- What it can hit: things under the cell's statics node and its activators node. Skipped by type: carried kinds of item (weapon,
  armor, clothing, book, ingredient, potion, apparatus, tools, misc), NPCs, creatures, leveled creatures, locks, sounds, and a
  light that its own test (vfunc +0x9c) answers for, the carried ones by the look of it (M). So statics, activators,
  doors, containers and fixed lights block; **an actor never does** [H].
- The shape is the thing's collision root where it has one, else its drawn one (0x53af90) [H]. The pick's front-only switch
  (0x7cfc00) is 0, so back faces block as well [H for the value, M for its meaning].
- Any hit along the whole length blocks. There is no slack at either end [H].

App (`73_wg_scripts.js` `los`, lines 1418-1434): one ray, at 100 and 116 above the feet, through the **drawn** triangles, **front faces
only** (`06_gl.js` `_hitParts`), starting 40 past the first head and passing whatever is within 40 of the second. Another
actor in between blocks. Replayed for every owned thing in five interiors, with the cell's own NPCs where they are placed: no difference
from the game's ray at any spot, so these are real differences but not what Static met.

## 3. What Static met: people of cells left behind

- `commitCrime` (`73_wg_scripts.js:1838-1841`) takes every actor in the list as a possible witness. The list keeps the actors of
  interiors the player has left; `actorsFrame` passes over them with `here(A)` (`:1485`), `commitCrime` does not, though its comment
  says "the same cell indoors" [H, read in Play's code].
- Interiors share the same small coordinates near the origin, so those people stand, invisible, in or about the present room, and
  the front-faces-only ray sees in through the walls from outside.
- Replay: at the 136 spots by an owned thing in the Census Office that none of its three NPCs can see, somebody from another interior
  "sees" the thief at: Imperial Prison Ship 81, the Census Warehouse 66, the Lighthouse 113, Arrille's Tradehouse 35, Addamasartus 86.
  Every new game starts on the prison ship. That this is what happened in Static's session is M: the list was not read there.
- It also lets a creature notice a theft; the game does not (section 1) [H].
- The same test is missing in: the sneak indicator (`95_wg_play.js:900`), `ShowRestMenu`'s trespass (`95_wg_play_rest.js:122`), a blow's target
  (`95_wg_play_fight.js:559`), who an actor looks at (`77_wg_ai.js:473`), room between actors (`77_wg_ai.js:1037`), the player's body
  against actors (`71_wg_walk.js:324`), GetDetected (`73_wg_scripts.js:859`) and idle voices (`95_wg_play_talk.js:669`) [H, read].

## 4. How the game walks over steps

- **The body** (0x52b9d0): a union of two boxes, first one of the full height, then one from 32 up to the head [H]. (r50_ui called the
  first "a lower step box": it is the whole body.) From base_anim's "Bounding Box": 29.28 and 28.48 half wide, 133 tall [H, file].
- **A contact** knows which box was touched (0x55ef30). The full box alone means the thing is under 32: a step. Both boxes means a wall
  (0x55f6b0 joins two contacts of one thing) [H].
- **Walking into a static** (`WalkingVsStatic` 0x54f940) never simply stops the body [H]:
  - a face less steep than 46 degrees: the rest of the frame's move is turned along the face, its length kept;
  - steeper, the low box only (a step): the move is turned to go up over the point touched, its length kept;
  - steeper, the body box (a wall): the normal is laid level and the part of the move into the wall is dropped: it **slides**.
- **The feet** (`Walking` 0x552290, `FindDropPoint` 0x553180): a ray down from 32 above the feet at the middle; if that floor is more than
  2 from the feet, four more at the corners of the box (0x525ee0). The **highest** floor wins, and the feet go 2 above
  it. So the feet are on the next tread as soon as the box's front edge is over it [H]. Up: under 64 and not steep. Down: under 64, else it falls [H].
- **After it** (0x522c00, 0x5231e0): if the body is still pressing into something, it is put back at its last good place [H].
- **An NPC that hit a wall** turns to go along it, and keeps that way for 0.25 s + 50 / its speed (speed 100 at least) before it steers for its point again
  (`modifyFacingAfterCollision` 0x548af0, called at 0x5481bb and 0x548424) [H].
- **Actor against actor** (`WalkingVsActor` 0x5511d0): a slide too. Nobody is pushed, and there is no radius beside the boxes. An
  NPC that meets another nearly head on (within about 45 degrees) has the normal turned a little sideways, so it goes round [H].

## 5. Play's walk on stairs

- `stepTo` (`73_wg_scripts.js:2409-2446`) with `aiBlocked` and `aiFloor` (`71_wg_walk.js:367-404`): two level rays ahead, at 36 and 69.6 above
  the feet; any hit **stops** the step, whatever the face's slope, with no slide. After 0.75 s the whole leg is dropped. The floor is one ray at
  the middle [H, read].
- Replay over every path-grid leg of the 55 or so interiors of Seyda Neen and Balmora: 260 of 260 legs with a rise of over 40 were
  walked. Two legs in a row, cutting the corner at 48 as Play does, from the line and 20 to either side (35 interiors): 742 of
  744. **So the rays against the stairs themselves are not what holds people up there.** The two stops were a sloped face at chest height
  in `in_hlaalu_hall_stairsr` (Hlaalo Manor).
- What is left, by reading: `room` (`77_wg_ai.js:1028-1046`) runs after each step and pushes the walker out to 56 from every other
  actor and the player. It does not look at walls or floors, and it counts the unseen people of section 3. Head on, it undoes the step; `stepTo` then
  answers "moving", not "blocked", so nothing ever gives the leg up: the NPC walks in place. On a stair there is no way round,
  and the push can leave it past the edge [H for the code, M that it is what Static saw].
- Not covered: exteriors, modded meshes, the walk mesh's routes, people chasing the player off the path grid.

## Left open

- Static's own two cases were not watched in Play. A temporary Report line would settle them: for a theft, who noticed, their cell and
  distance; for a walker making no way for a second, what held it (the object's id and face, or the actor pushing).
- The race's height in the sight ray: whether the box height at +5 above is scaled by it was not followed.

## Proposed names (not written)

| Address | Now | Proposed |
|---|---|---|
| 0x525ee0 | dropObjectRayTests | findDropPointAtCorners |
| 0x7cfc00 | DAT_007cfc00 | global_pick_LoS_bFrontOnly (M) |

## Recommended changes, ranked

1. H: only actors of the present cell can witness, and no creature notices a theft: add `here(B)` in `73_wg_scripts.js:1838`, and take NPCs only
   for Theft as for Trespass in `:1841`.
2. H: the same `here` test for the other lists: `77_wg_ai.js:1037` first (unseen people hold up walkers), then `71_wg_walk.js:324`,
   `77_wg_ai.js:473`, `95_wg_play.js:900`, `95_wg_play_rest.js:122`, `95_wg_play_fight.js:559`, `73_wg_scripts.js:859`, `95_wg_play_talk.js:669`.
3. H for the game's rule, M that it cures the stairs: no push between actors. `77_wg_ai.js:1028-1046` and its call at `73_wg_scripts.js:2435`: drop the part of
   the step that goes into the other actor and keep the rest, turned a little sideways when head on; and count a walker that
   makes no way as blocked.
4. H for the game's rule: slide along a wall rather than stop, and let a face under 46 degrees pass: `71_wg_walk.js:367-385` must hand back the face's
   normal, `73_wg_scripts.js:2426-2432` uses it.
5. H: the sight ray through the collision shapes, both faces, head to head (each height + 5), nothing passed at either end, actors and carried
   items not counted: `73_wg_scripts.js:1418-1434`.
6. H: the floor as the highest of the middle and the box's four corners: `71_wg_walk.js:392-404`. Small in the replay; do it with 4 or not at all.
