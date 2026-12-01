# cs-ghidra

Notes from reading `TES Construction Set.exe` and `Morrowind.exe` in Ghidra. Read only; facts in our own words, no
code taken. Each note gives the Ghidra addresses. `METHOD.md` says how to ask Ghidra.

- `METHOD.md`: how a research pass reaches Ghidra (its HTTP endpoints, the rules, facts already settled).
- `q1_save.md` (Q1): how the Construction Set saves a plugin: the order of records, how a cell is written, deleted
  records and header flags, INFO inside a topic.
- `q2_q7_limits.md` (Q2, Q7): the record dialogs' text limits and numeric ranges, the path grid mode's first
  reading, the Cell View's and Object Window's column titles.
- `q3_q6_dialogue_load.md` (Q3, Q6): dialogue condition functions, Matching IDs, a response's length, and the
  messages the Construction Set gives when it loads a plugin.
- `q4_q5_script_runtime.md` (Q4, Q5): the script compiler's keyword and per-function argument checks, and what
  `Morrowind.exe` does with a script at run time.
- `q7_pathgrid_keys.md` (Q7): path grid mode's keys and mouse in the Construction Set, compared with the Editor's.
- `r1_compiler.md` (R1): the script compiler: argument signatures, keywords, a variable where a literal is wanted,
  id resolution order, commas, and where Wraithguard stands.
- `r1_signatures.tsv`: R1's table of the 445 functions (opcode, name, statement arguments, reference prefix).
- `r2_load_prefs.md` (R2): an NPC placed twice, weapon types above 13, constant effects, the deleted stub, the
  Preferences dialog, Fix invalid points, copy and paste of a selection, Use Report.
- `r3.md` (R3): the deleted topic's stub, spell and ingredient effect forcing, the render window's field of view,
  its keys, Test/Fix all path grids, weapon types 128 to 255.
- `r4.md` (R4): a reference moved by one plugin and edited by a later one (Phase 2b; its duplicate-copy case for an
  interior or far destination is corrected by r5); interior cell names match whatever their case (Phase 2c).
- `r5.md` (R5): which cell record carries a move on save and when two copies arise, weapon types 128 to 255 in the
  game, and the game's camera field of view.
- `r6.md` (R6): which NIF versions the game reads, two roots in one file, and the walk velocity.
- `r7.md` (R7): how `GetFactionReaction` compiles (opcode 0x1153) in the Construction Set and how the game reads it.
- `r8.md` (R8): the game's NPC AI rules: greeting, fleeing, starting a fight, wander and idle.
- `r9.md` (R9): actor movement speed, how the Hello voice line is picked, and head tracking.
- `r10.md` (R10): the female base animation, `GetEffect` and `Cast`, the combat core (hit chance, block, damage,
  fatigue), a Choice in a dialogue result, and Set/Mod on another reference.
