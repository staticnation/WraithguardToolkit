# Play against Morrowind.exe: parity

Written by `tools/parity.py` from `viewer-shell/cs-ghidra/PARITY_LEDGER.tsv`; do not edit by hand. After changing the ledger run `python3 tools/parity.py` (and `--check` to validate it).

How it counts: a row's status is one of matches, differs, guess, not_ported, out_of_scope, or unread (an empty status with the note `unread`). In scope is every row but out_of_scope, so unread rows count as in scope and not matched; matched is status matches; the percent is matched / in scope.

Open guesses in `TODO.md`: each leaf bullet in a block whose column-0 bullet starts with Guesses and says confirm or correct, to the next blank or column-0 line (Still to do leaves left out; a block with none counted counts as one), and each column-0 bullet that starts with Guess. Open rows in `viewer-shell/cs-ghidra/OPEN.md`: every table row but header and separator rows.

## Overall

| Status | Rows |
|---|---:|
| matches | 287 |
| differs | 184 |
| guess | 22 |
| not_ported | 30 |
| unread | 3648 |
| out_of_scope | 9 |
| **all** | 4180 |

In scope: 4171. Matched: 287 (6.9%).

## By topic

| Topic | matches | differs | guess | not_ported | unread | out_of_scope | in scope | % matched |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| (none) | 8 | 2 | 0 | 0 | 2686 | 0 | 2696 | 0.3% |
| ai_and_actors.md | 12 | 16 | 2 | 1 | 48 | 0 | 79 | 15.2% |
| animation_and_nif.md | 9 | 7 | 2 | 0 | 169 | 1 | 187 | 4.8% |
| code_patch.md | 6 | 3 | 0 | 0 | 139 | 0 | 148 | 4.1% |
| combat.md | 38 | 33 | 0 | 1 | 30 | 0 | 102 | 37.3% |
| crime_and_stealth.md | 9 | 8 | 0 | 0 | 4 | 0 | 21 | 42.9% |
| cs_editor.md | 0 | 0 | 2 | 0 | 3 | 0 | 5 | 0.0% |
| dialogue_and_journal.md | 3 | 4 | 1 | 0 | 1 | 0 | 9 | 33.3% |
| ghidra_project_names.md | 6 | 4 | 0 | 1 | 208 | 1 | 219 | 2.7% |
| items_services_and_lists.md | 2 | 6 | 1 | 2 | 22 | 0 | 33 | 6.1% |
| magic.md | 116 | 35 | 2 | 6 | 25 | 2 | 184 | 63.0% |
| player_and_progress.md | 17 | 13 | 0 | 1 | 11 | 0 | 42 | 40.5% |
| records_and_files.md | 1 | 3 | 2 | 0 | 186 | 4 | 192 | 0.5% |
| script_runtime.md | 30 | 14 | 3 | 14 | 37 | 0 | 98 | 30.6% |
| sky_weather_and_render.md | 16 | 9 | 5 | 1 | 16 | 1 | 47 | 34.0% |
| sound.md | 6 | 14 | 0 | 3 | 11 | 0 | 34 | 17.6% |
| ui_menus_and_video.md | 6 | 11 | 2 | 0 | 21 | 0 | 40 | 15.0% |
| world_and_cells.md | 2 | 2 | 0 | 0 | 31 | 0 | 35 | 5.7% |

## Open elsewhere

- Open guesses in TODO.md: 84
- Open rows in OPEN.md: 151
