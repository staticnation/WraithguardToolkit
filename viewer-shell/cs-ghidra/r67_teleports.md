# r67: Mark, Recall, the Interventions, doors in motion, and which cells run (Morrowind.exe, read 2026-12-23)

H = read in the code, M = inferred from it.

## 1. Mark, Recall, Divine and Almsivi Intervention

- Handlers 0x463580, 0x463650, 0x463820, 0x463900 [H]: only when the target is the player, once as the effect starts; it
  then ends at once. While teleporting is disabled (world controller +0xe0) the message `sTeleportDisabled` shows instead.
- Mark (0x56b710) keeps the player's position, facing and current cell. One mark; a new one replaces it [H].
- Recall (0x56b770) goes there; with no mark it does nothing and says nothing [H].
- An Intervention goes to the marker section 2 finds, with the player's own facing (not the marker's), then shows
  `VFX_Summon_end` on the player; with no marker nothing happens and nothing is said [H].
- All three move the player with `game_cellChange` 0x45cef0: no followers [H].

## 2. The marker (0x48ef40, 0x4b96f0, 0x4b93f0; jail's `PrisonMarker` by the same search, 0x48ee30)

- Outside [H]: by grid square, not by distance. The player's own square first, then square rings of growing size; each ring
  is walked from its south-west corner east, then north, west, south, and the first square holding the marker wins. The
  search stops at the first ring in which no square has a CELL record, and at once when the player's own has none.
- In a room [H]: the room itself, then the rooms its load doors lead to, depth first, each once. With no marker in any of them, the
  ring search starts at the exterior spot where the first exterior door met comes out. (The caller also works out the last
  exterior square, but that value is not used when a room is loaded.)
- In a square, persistent references before temporary ones, deleted ones skipped; a disabled one still counts [H]. Which plugin
  placed the marker makes no difference.

## 3. Swinging doors in someone's way, and who opens them

- A door turns on by itself (`updateDoorMovement` 0x4e7210); who collides with it jams it (`VsMovingActivators` 0x551af0) [H]: an
  opening door when the one hit is on the side its leaf opens to, a closing one when on the other side. It goes back by one
  frame's turn, its sounds stop, and the next frame it tries again the same way. So it waits for them.
- Someone other than the player whom a moving leaf touches turns and steps out of its way for about half a second [H on the call, M on the direction].
- Walking into a door that is no load door (`WalkingVsActivator` 0x550df0) opens it [H]: NPCs and two-legged creatures; in a
  fight, or with a package that follows or walks a path (not wandering, not done). A door with a lock record (level, key or
  trap) only when it is locked and they carry its key; an unlocked one with such a record they leave. It is a normal
  activation, so one that bumps into an open door shuts it; one already opening is left.

## 4. Whose scripts run (`executeReferenceScripts` 0x48ac30)

- The player's first, then every reference of the loaded cells [H]: the current room, or the 3 x 3 squares round the grid's centre
  outside. Only those with a model in the scene, or disabled. Doors turn in the same pass.
- A cell left keeps its references and their script variables; its scripts stop and go on when it is loaded again [H for the
  stop, M for the rest]. Looping sounds are stopped at a change of cell (0x48c720 with its loops-only switch) [H]; a script starts its own again.
