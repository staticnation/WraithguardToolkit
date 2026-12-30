# r101: which actors the head turn, the idle lines and the spacing go through (game, read 2026-12-29)

H = read in the code, M = inferred. Read only: nothing in the Ghidra project or in the app was changed, and nothing was run in the game or in Play.

Program: `/CS-Ghidra/Morrowind.Original.exe` (unpatched).

- H. **Head turn** (`ProcessManager::update` 0x56f4d0, 0x46f910): every active actor against every other in the process manager's list, and the player both ways. No test of the cell; the range is the only limit. An
  actor in a fight looks at its target alone. One that is dead, knocked down or paralyzed does not look, and an invisible one or one at Chameleon 75 or more is not looked at.
- H. **Idle lines** (0x53fba0): each active NPC rolls for itself as its animation is chosen, within 3000 units, then the line of sight. No test of the cell. Its lower body must be in a group before the
  weapon idles (number under Idlehh), so an NPC in a weapon stance says none.
- H. **Spacing** (0x525230, 0x561020): the contacts of the collision sweep, so whatever bodies are in the world; there is no walk over actors and no test of the cell (r93_stuck_actors_and_walls §3).
- M. The game holds one interior at a time, so its active list is the present interior's. Play's list keeps people of cells left behind, so `cellHere` gives the same people. App matches in all three.

## Not settled

Nothing of this question. The Preview with several cells loaded is the app's own case.

## Proposed names (`names.tsv` unchanged)

None.

## Recommended changes, ranked

1. H. No idle line from an NPC in a weapon stance (`viewer-shell/ui/src/95_wg_play_talk.js`, `idleTick`, which asks for a fight only). Low.

No change needed: `cellHere`, in the head turn, the idle lines and `room`. TODO "The same cell test beyond crimes" can go, but for its line on the Preview.
