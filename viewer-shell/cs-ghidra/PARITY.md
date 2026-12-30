# Play against Morrowind.exe: parity

Written by `tools/parity.py` from `viewer-shell/cs-ghidra/PARITY_LEDGER.tsv`; do not edit by hand. After changing the ledger run `python3 tools/parity.py` (and `--check` to validate it).

How it counts: a row's status is one of matches, differs, guess, not_ported, out_of_scope, or unread (an empty status with the note `unread`). In scope is every row but out_of_scope, so unread rows count as in scope and not matched; matched is status matches; the percent is matched / in scope.

Open guesses in `TODO.md`: each leaf bullet in a block whose column-0 bullet starts with Guesses and says confirm or correct, to the next blank or column-0 line (Still to do leaves left out; a block with none counted counts as one), and each column-0 bullet that starts with Guess. Open rows in `viewer-shell/cs-ghidra/OPEN.md`: every table row but header and separator rows.

## Overall

| Status | Rows |
|---|---:|
| matches | 129 |
| differs | 154 |
| guess | 13 |
| not_ported | 11 |
| unread | 3864 |
| out_of_scope | 9 |
| **all** | 4180 |

In scope: 4171. Matched: 129 (3.1%).

## By topic

| Topic | matches | differs | guess | not_ported | unread | out_of_scope | in scope | % matched |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| (none) | 4 | 2 | 0 | 0 | 2690 | 0 | 2696 | 0.1% |
| ai_and_actors.md | 1 | 11 | 0 | 1 | 66 | 0 | 79 | 1.3% |
| animation_and_nif.md | 9 | 6 | 2 | 0 | 170 | 1 | 187 | 4.8% |
| code_patch.md | 2 | 3 | 0 | 0 | 143 | 0 | 148 | 1.4% |
| combat.md | 35 | 33 | 0 | 1 | 33 | 0 | 102 | 34.3% |
| crime_and_stealth.md | 3 | 7 | 0 | 0 | 11 | 0 | 21 | 14.3% |
| cs_editor.md | 0 | 0 | 2 | 0 | 3 | 0 | 5 | 0.0% |
| dialogue_and_journal.md | 2 | 4 | 0 | 0 | 3 | 0 | 9 | 22.2% |
| ghidra_project_names.md | 2 | 4 | 0 | 0 | 213 | 1 | 219 | 0.9% |
| items_services_and_lists.md | 0 | 4 | 0 | 2 | 27 | 0 | 33 | 0.0% |
| magic.md | 46 | 28 | 2 | 0 | 108 | 2 | 184 | 25.0% |
| player_and_progress.md | 4 | 7 | 0 | 0 | 31 | 0 | 42 | 9.5% |
| records_and_files.md | 1 | 3 | 2 | 0 | 186 | 4 | 192 | 0.5% |
| script_runtime.md | 4 | 10 | 1 | 4 | 79 | 0 | 98 | 4.1% |
| sky_weather_and_render.md | 8 | 8 | 2 | 0 | 29 | 1 | 47 | 17.0% |
| sound.md | 4 | 14 | 0 | 3 | 13 | 0 | 34 | 11.8% |
| ui_menus_and_video.md | 4 | 8 | 2 | 0 | 26 | 0 | 40 | 10.0% |
| world_and_cells.md | 0 | 2 | 0 | 0 | 33 | 0 | 35 | 0.0% |

## Open elsewhere

- Open guesses in TODO.md: 164
- Open rows in OPEN.md: 129
