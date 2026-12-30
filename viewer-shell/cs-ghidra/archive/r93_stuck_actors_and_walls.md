# r93: what an actor does when it is stuck, walls and steps in one pass, Companion Share's warning (game, read 2026-12-29)

H = read in the code, M = inferred. Read only: nothing in the Ghidra project or in the app was changed, and nothing was run in the game or in Play.

Program: `/CS-Ghidra/Morrowind.Original.exe` (unpatched). App lines are those of the working tree on 2026-12-29 (commit f41fb39 with patches 115 to 118).

## 1. When an actor counts as blocked (0x547e30, 0x5333b0, 0x534740)

- H. The game measures **no progress**: neither the step made nor the distance to the goal. An actor is in trouble when its last frame had a contact that counted (+0x24, a steep wall touched by the body box, or a
  move that was undone), when it met an AvoidNode shape, or when the place it would be in one second at its speed cannot be reached (0x53b700, `canReachPosition`). Otherwise its trouble count (+0x226) goes to 0.
- H. A wander without a path gives its leg up at the first counted contact, and one on a path does so when what it touches is a door. A travel only gives up through §2.
- H. A travel given up on its way to its last point is done; one to a point on the way goes on to the next. App matches.

## 2. What it tries before giving up (0x547e30)

An actor on the ground with a contact, by the count:

| Count | What it does |
|---|---|
| 0 | In a cell with a path grid and not already on a path: stops, and works out **a path** to its goal (to its target when it follows or fights, unless it is in sight) |
| 1 to 7 | **Turns along the wall** it touched (0x548af0) and walks that way for 0.25 s + 50 / its speed (the speed at least 100); the count goes up once a second |
| 8, 9 | Turns away from the goal, 45 degrees a call, for a second each |
| 10 to 13 | Turned by a set facing for a second each (which way was not read) |
| 14 | Gives up, as below |

- H. With no contact, only the way ahead closed (a ledge), the counts are shorter: it turns away and walks (up to 2), is turned (3, 4), picks another wander point (5), then gives up.
- H. **Giving up**: on a path to a node of the path grid that it can see, it is **put on that node** at once; not on a path, on the nearest node it can see. Else it stops and the leg is over.
- H. The one-second timer is one for all actors, and each stuck actor's call moves it on, so several stuck at once go through the counts faster.
- Flying and swimming actors have their own counts (up to 18), with a new height for the goal.

## 3. Walls, steps and actors (0x561020, 0x54f940, 0x525230, 0x522c00)

- H. One sweep finds every contact, and one pass goes through them all: walls, doors, actors and land. Each is tested against the speed as the ones before it left it, and one the body no longer moves into is
  skipped. So a body in a corner slides twice, and slides round an actor and along a wall together.
- H. A face counts as walkable by how far its normal points up (46 degrees). An overhang does not, so it is a wall. App matches.
- H. On a walkable face, and on a step, the rest of the move **keeps its length** along the face: an actor goes up a slope at its speed along the slope, so slower over the ground. Along a wall only the part along it is left.
- H. A steep face touched by the step box alone (under 32) is not a wall: the move is turned over it, away from the contact toward the top of the body, so the actor is lifted as it goes.
- H. After the move the body is tested where it now stands. If it still moves into something, **the whole move is undone** to the last good place and it stops. The player has the last 30 places kept and goes back through them.

## 4. Companion Share (0x5b7330, 0x5b7970)

- H. The warning needs the script to have `minimumProfit` and the profit to be below 0. Without the local there is no warning and nothing is written. App matches.
- H. Only a float `minimumProfit` is written back.

## Not settled

- The facing given at counts 10 to 13.

## Proposed names (`names.tsv` unchanged)

None.

## Recommended changes, ranked

1. H for what the game does, M that it cures Play's stuck NPCs: before a leg is given up, try a path, then turn along the wall, then turn away; and at the end put the actor on a path grid node it can see
   (`viewer-shell/ui/src/73_wg_scripts.js:2522-2533`, which gives up after 0.75 s of standing).
2. H. Count contacts with walls in place of the tenth of a step (`73_wg_scripts.js:2553`, `2605-2609`, `NO_PROGRESS`).
3. H. Slide round an actor and along a wall in the same step; undo the move only when the body still stands in something (`73_wg_scripts.js`, `stepTo` after `WgAI.room`).
4. H. Going up or down a slope, keep the speed along the slope (`71_wg_walk.js`, `aiMove`). Low.

No change needed: the overhang rule, travel's end, the Companion Share warning. Their TODO guesses can go.
