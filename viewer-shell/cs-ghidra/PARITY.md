# Play against Morrowind.exe: parity

Written by `tools/parity.py` from `viewer-shell/cs-ghidra/PARITY_LEDGER.tsv`; do not edit by hand. After changing the ledger run `python3 tools/parity.py` (and `--check` to validate it).

How it counts: a row's status is one of matches, differs, guess, not_ported, out_of_scope, or unread (an empty status with the note `unread`). In scope is every row but out_of_scope, so unread rows count as in scope and not matched; matched is status matches; the percent is matched / in scope.

Open guesses in `TODO.md`: each leaf bullet in a block whose column-0 bullet starts with Guesses and says confirm or correct, to the next blank or column-0 line (Still to do leaves left out; a block with none counted counts as one), and each column-0 bullet that starts with Guess. Open rows in `viewer-shell/cs-ghidra/OPEN.md`: every table row but header and separator rows.

## Overall

| Status | Rows |
|---|---:|
| matches | 39 |
| differs | 81 |
| guess | 5 |
| not_ported | 10 |
| unread | 4020 |
| out_of_scope | 9 |
| **all** | 4164 |

In scope: 4155. Matched: 39 (0.9%).

## By topic

| Topic | matches | differs | guess | not_ported | unread | out_of_scope | in scope | % matched |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| (none) | 4 | 2 | 0 | 0 | 2696 | 0 | 2702 | 0.1% |
| ai_and_actors.md | 1 | 2 | 0 | 1 | 68 | 0 | 72 | 1.4% |
| animation_and_nif.md | 4 | 3 | 0 | 0 | 177 | 1 | 184 | 2.2% |
| code_patch.md | 2 | 3 | 0 | 0 | 147 | 0 | 152 | 1.3% |
| combat.md | 2 | 4 | 0 | 1 | 90 | 0 | 97 | 2.1% |
| crime_and_stealth.md | 3 | 7 | 0 | 0 | 11 | 0 | 21 | 14.3% |
| cs_editor.md | 0 | 0 | 2 | 0 | 3 | 0 | 5 | 0.0% |
| dialogue_and_journal.md | 2 | 4 | 0 | 0 | 3 | 0 | 9 | 22.2% |
| ghidra_project_names.md | 2 | 4 | 0 | 0 | 215 | 1 | 221 | 0.9% |
| items_services_and_lists.md | 0 | 4 | 0 | 2 | 27 | 0 | 33 | 0.0% |
| magic.md | 0 | 6 | 0 | 0 | 173 | 2 | 179 | 0.0% |
| player_and_progress.md | 2 | 5 | 0 | 0 | 31 | 0 | 38 | 5.3% |
| records_and_files.md | 1 | 3 | 1 | 0 | 188 | 4 | 193 | 0.5% |
| script_runtime.md | 4 | 10 | 0 | 4 | 79 | 0 | 97 | 4.1% |
| sky_weather_and_render.md | 8 | 8 | 2 | 0 | 29 | 1 | 47 | 17.0% |
| sound.md | 0 | 9 | 0 | 2 | 23 | 0 | 34 | 0.0% |
| ui_menus_and_video.md | 4 | 5 | 0 | 0 | 27 | 0 | 36 | 11.1% |
| world_and_cells.md | 0 | 2 | 0 | 0 | 33 | 0 | 35 | 0.0% |

## Open elsewhere

- Open guesses in TODO.md: 164
- Open rows in OPEN.md: 114
