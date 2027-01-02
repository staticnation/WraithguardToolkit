# Play against Morrowind.exe: parity

Written by `tools/parity.py` from `viewer-shell/cs-ghidra/PARITY_LEDGER.tsv`; do not edit by hand. After changing the ledger run `python3 tools/parity.py` (and `--check` to validate it).

How it counts: a row's status is one of matches, differs, guess, not_ported, out_of_scope, or unread (an empty status with the note `unread`). In scope is every row but out_of_scope, so unread rows count as in scope and not matched; matched is status matches; the percent is matched / in scope.

Open guesses in `TODO.md`: each leaf bullet in a block whose column-0 bullet starts with Guesses and says confirm or correct, to the next blank or column-0 line (Still to do leaves left out; a block with none counted counts as one), and each column-0 bullet that starts with Guess. Open rows in `viewer-shell/cs-ghidra/OPEN.md`: every table row but header and separator rows.

## Overall

| Status | Rows |
|---|---:|
| matches | 226 |
| differs | 176 |
| guess | 19 |
| not_ported | 14 |
| unread | 3736 |
| out_of_scope | 9 |
| **all** | 4180 |

In scope: 4171. Matched: 226 (5.4%).

## By topic

| Topic | matches | differs | guess | not_ported | unread | out_of_scope | in scope | % matched |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| (none) | 6 | 2 | 0 | 0 | 2688 | 0 | 2696 | 0.2% |
| ai_and_actors.md | 11 | 14 | 2 | 1 | 51 | 0 | 79 | 13.9% |
| animation_and_nif.md | 9 | 7 | 2 | 0 | 169 | 1 | 187 | 4.8% |
| code_patch.md | 4 | 3 | 0 | 0 | 141 | 0 | 148 | 2.7% |
| combat.md | 38 | 33 | 0 | 1 | 30 | 0 | 102 | 37.3% |
| crime_and_stealth.md | 8 | 8 | 0 | 0 | 5 | 0 | 21 | 38.1% |
| cs_editor.md | 0 | 0 | 2 | 0 | 3 | 0 | 5 | 0.0% |
| dialogue_and_journal.md | 3 | 4 | 1 | 0 | 1 | 0 | 9 | 33.3% |
| ghidra_project_names.md | 2 | 4 | 0 | 0 | 213 | 1 | 219 | 0.9% |
| items_services_and_lists.md | 1 | 6 | 1 | 2 | 23 | 0 | 33 | 3.0% |
| magic.md | 93 | 34 | 2 | 3 | 52 | 2 | 184 | 50.5% |
| player_and_progress.md | 14 | 11 | 0 | 0 | 17 | 0 | 42 | 33.3% |
| records_and_files.md | 1 | 3 | 2 | 0 | 186 | 4 | 192 | 0.5% |
| script_runtime.md | 8 | 11 | 1 | 4 | 74 | 0 | 98 | 8.2% |
| sky_weather_and_render.md | 14 | 9 | 4 | 0 | 20 | 1 | 47 | 29.8% |
| sound.md | 6 | 14 | 0 | 3 | 11 | 0 | 34 | 17.6% |
| ui_menus_and_video.md | 6 | 11 | 2 | 0 | 21 | 0 | 40 | 15.0% |
| world_and_cells.md | 2 | 2 | 0 | 0 | 31 | 0 | 35 | 5.7% |

## Open elsewhere

- Open guesses in TODO.md: 80
- Open rows in OPEN.md: 152
