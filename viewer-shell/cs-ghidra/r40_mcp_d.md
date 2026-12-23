# R40 MCP part D: the Code Patch's changes, by a byte comparison of the two programs on disk

2026-12-23. Both programs are on Static's disk: `Decomp/MW/Morrowind.Original.exe` (unpatched) and `Decomp/Morrowind.exe`
(patched). Same size, same section table. 15,035 bytes differ, in 726 places: 702 in code, the rest in data, imports and the
header. Every one of the 307 functions of `mcp_changed_functions.txt` differs, and no code outside them does, so that list is
complete. H = read from the instructions; M = the change is read, its meaning is not certain.

## The gameplay functions that `r40_mcp_b.md` had not read

| Function | What the patch changes | Trust |
|---|---|---|
| 0x530df0 greeting score | The first test, a byte of the actor at +0x228 that stopped the greeting when 0, no longer stops it | H, the byte's meaning M |
| 0x550df0 combat helper | One failed test goes on to another place in the function instead of leaving it | M |
| 0x54ccc0 actor stats set-up | One helper call goes to another helper (0x4012d8 for 0x401290) | M |
| 0x54d330 weapon animation group | One branch is always taken, one never, and the thresholds of a random choice are arranged differently | M |
| 0x5568f0 weapon hit | A flag on the stack starts as 1, not 0 | M |
| 0x557840 knock-down test | One branch is always taken, so what it skipped never runs | M |
| 0x55a510 actor step | A value read from a setting is replaced by one worked out from two of the actor's own fields | M |
| 0x5616a0 mobile helper | The reading of a setting is jumped over | M |
| 0x565090 package event, mode 3 | One extra comparison before a call is gone, and the exits are moved | M |
| 0x567990 mobile helper | The same whole numbers by a quicker instruction, which rounds to nearest where the old call cut off | H |
| 0x56a620, 0x56ae70 player updates | A lookup through the actor is dropped for a value already at hand, then a helper (0x47e2f0) is called | M |
| 0x56bbe0 player update | At least partly the same sum in shorter code; the rest not followed | M |
| 0x57f610 | Its body is jumped over from the start | H |
| 0x6b6f70 controller code | Two pairs of fields are read in the other order or from the neighbor field (keys of a controller) | M |
| 0x627350 | The Stats window's builder: moved registers, two shorter blocks, a call to a stub (0x736760) | M |

The menus and the spellmaker (about 65 functions) were compared but not read one by one: nothing in the Preview or Play needs
them. For any function: `mcp_function_diff.py` prints both versions of each changed place.

## Fix 119, the voice line's own conditions (`sayDialogueVoice` 0x528f80, unpatched) [H]

It has no clock. An actor says a voice line only when
- none of its own temporary sounds is still playing (so: when it is silent, as the Preview has it);
- its fatigue is not below 0 and it is neither knocked down nor knocked out;
- in a cell with water, its head is above it.
How often a line is tried is up to the callers: fight start, a blow taken, a swing, a cast, a crime seen, the idle step.

## Fix 24, the gap

Read in `r58_open.md` 1 (seconds of simulated time, rounded, 6 or more); ours follows it since `wg_review_34`.
