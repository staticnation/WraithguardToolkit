# Play against Morrowind.exe: parity

Written by `tools/parity.py` from `viewer-shell/cs-ghidra/PARITY_LEDGER.tsv`; do not edit by hand. After changing the ledger run `python3 tools/parity.py` (and `--check` to validate it).

How it counts: a row's status is one of matches, differs, guess, not_ported, out_of_scope, or unread (an empty status with the note `unread`). In scope is every row but out_of_scope, so unread rows count as in scope and not matched; matched is status matches; the percent is matched / in scope.

Open guesses in `TODO.md`: each leaf bullet in a block whose column-0 bullet starts with Guesses and says confirm or correct, to the next blank or column-0 line (Still to do leaves left out; a block with none counted counts as one), and each column-0 bullet that starts with Guess. Open rows in `viewer-shell/cs-ghidra/OPEN.md`: every table row but header and separator rows.

## Overall

| Status | Rows |
|---|---:|
| matches | 6 |
| differs | 25 |
| guess | 0 |
| not_ported | 0 |
| unread | 4105 |
| out_of_scope | 0 |
| **all** | 4136 |

In scope: 4136. Matched: 6 (0.1%).

## By topic

| Topic | matches | differs | guess | not_ported | unread | out_of_scope | in scope | % matched |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| (none) | 3 | 0 | 0 | 0 | 2709 | 0 | 2712 | 0.1% |
| ai_and_actors.md | 0 | 1 | 0 | 0 | 68 | 0 | 69 | 0.0% |
| animation_and_nif.md | 0 | 0 | 0 | 0 | 182 | 0 | 182 | 0.0% |
| code_patch.md | 1 | 2 | 0 | 0 | 158 | 0 | 161 | 0.6% |
| combat.md | 0 | 3 | 0 | 0 | 94 | 0 | 97 | 0.0% |
| crime_and_stealth.md | 0 | 2 | 0 | 0 | 13 | 0 | 15 | 0.0% |
| cs_editor.md | 0 | 0 | 0 | 0 | 3 | 0 | 3 | 0.0% |
| dialogue_and_journal.md | 0 | 0 | 0 | 0 | 3 | 0 | 3 | 0.0% |
| ghidra_project_names.md | 0 | 3 | 0 | 0 | 227 | 0 | 230 | 0.0% |
| items_services_and_lists.md | 0 | 1 | 0 | 0 | 32 | 0 | 33 | 0.0% |
| magic.md | 0 | 3 | 0 | 0 | 176 | 0 | 179 | 0.0% |
| player_and_progress.md | 1 | 2 | 0 | 0 | 34 | 0 | 37 | 2.7% |
| records_and_files.md | 0 | 0 | 0 | 0 | 192 | 0 | 192 | 0.0% |
| script_runtime.md | 0 | 3 | 0 | 0 | 82 | 0 | 85 | 0.0% |
| sky_weather_and_render.md | 0 | 0 | 0 | 0 | 39 | 0 | 39 | 0.0% |
| sound.md | 0 | 0 | 0 | 0 | 29 | 0 | 29 | 0.0% |
| ui_menus_and_video.md | 1 | 5 | 0 | 0 | 27 | 0 | 33 | 3.0% |
| world_and_cells.md | 0 | 0 | 0 | 0 | 37 | 0 | 37 | 0.0% |

## Open elsewhere

- Open guesses in TODO.md: 147
- Open rows in OPEN.md: 225
