# Play against Morrowind.exe: parity

Written by `tools/parity.py` from `viewer-shell/cs-ghidra/PARITY_LEDGER.tsv`; do not edit by hand. After changing the ledger run `python3 tools/parity.py` (and `--check` to validate it).

How it counts: a row's status is one of matches, differs, guess, not_ported, out_of_scope, or unread (an empty status with the note `unread`). In scope is every row but out_of_scope, so unread rows count as in scope and not matched; matched is status matches; the percent is matched / in scope.

Open guesses in `TODO.md`: each leaf bullet in a block whose column-0 bullet starts with Guesses and says confirm or correct, to the next blank or column-0 line (Still to do leaves left out; a block with none counted counts as one), and each column-0 bullet that starts with Guess. Open rows in `viewer-shell/cs-ghidra/OPEN.md`: every table row but header and separator rows.

## Overall

| Status | Rows |
|---|---:|
| matches | 166 |
| differs | 171 |
| guess | 19 |
| not_ported | 11 |
| unread | 3804 |
| out_of_scope | 9 |
| **all** | 4180 |

In scope: 4171. Matched: 166 (4.0%).

## By topic

| Topic | matches | differs | guess | not_ported | unread | out_of_scope | in scope | % matched |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| (none) | 5 | 2 | 0 | 0 | 2689 | 0 | 2696 | 0.2% |
| ai_and_actors.md | 6 | 14 | 2 | 1 | 56 | 0 | 79 | 7.6% |
| animation_and_nif.md | 9 | 6 | 2 | 0 | 170 | 1 | 187 | 4.8% |
| code_patch.md | 2 | 3 | 0 | 0 | 143 | 0 | 148 | 1.4% |
| combat.md | 35 | 33 | 0 | 1 | 33 | 0 | 102 | 34.3% |
| crime_and_stealth.md | 6 | 8 | 0 | 0 | 7 | 0 | 21 | 28.6% |
| cs_editor.md | 0 | 0 | 2 | 0 | 3 | 0 | 5 | 0.0% |
| dialogue_and_journal.md | 3 | 4 | 1 | 0 | 1 | 0 | 9 | 33.3% |
| ghidra_project_names.md | 2 | 4 | 0 | 0 | 213 | 1 | 219 | 0.9% |
| items_services_and_lists.md | 1 | 5 | 1 | 2 | 24 | 0 | 33 | 3.0% |
| magic.md | 52 | 31 | 2 | 0 | 99 | 2 | 184 | 28.3% |
| player_and_progress.md | 11 | 11 | 0 | 0 | 20 | 0 | 42 | 26.2% |
| records_and_files.md | 1 | 3 | 2 | 0 | 186 | 4 | 192 | 0.5% |
| script_runtime.md | 8 | 11 | 1 | 4 | 74 | 0 | 98 | 8.2% |
| sky_weather_and_render.md | 14 | 9 | 4 | 0 | 20 | 1 | 47 | 29.8% |
| sound.md | 4 | 14 | 0 | 3 | 13 | 0 | 34 | 11.8% |
| ui_menus_and_video.md | 6 | 11 | 2 | 0 | 21 | 0 | 40 | 15.0% |
| world_and_cells.md | 1 | 2 | 0 | 0 | 32 | 0 | 35 | 2.9% |

## Open elsewhere

- Open guesses in TODO.md: 80
- Open rows in OPEN.md: 130
