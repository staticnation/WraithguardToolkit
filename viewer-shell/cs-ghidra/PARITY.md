# Play against Morrowind.exe: parity

Written by `tools/parity.py` from `viewer-shell/cs-ghidra/PARITY_LEDGER.tsv`; do not edit by hand. After changing the ledger run `python3 tools/parity.py` (and `--check` to validate it).

How it counts: a row's status is one of matches, differs, guess, not_ported, out_of_scope, or unread (an empty status with the note `unread`). In scope is every row but out_of_scope, so unread rows count as in scope and not matched; matched is status matches; the percent is matched / in scope.

Open guesses in `TODO.md`: each leaf bullet in a block whose column-0 bullet starts with Guesses and says confirm or correct, to the next blank or column-0 line (Still to do leaves left out; a block with none counted counts as one), and each column-0 bullet that starts with Guess. Open rows in `viewer-shell/cs-ghidra/OPEN.md`: every table row but header and separator rows.

## Overall

| Status | Rows |
|---|---:|
| matches | 16 |
| differs | 45 |
| guess | 0 |
| not_ported | 3 |
| unread | 4074 |
| out_of_scope | 3 |
| **all** | 4141 |

In scope: 4138. Matched: 16 (0.4%).

## By topic

| Topic | matches | differs | guess | not_ported | unread | out_of_scope | in scope | % matched |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| (none) | 4 | 0 | 0 | 0 | 2707 | 0 | 2711 | 0.1% |
| ai_and_actors.md | 0 | 1 | 0 | 0 | 68 | 0 | 69 | 0.0% |
| animation_and_nif.md | 0 | 2 | 0 | 0 | 179 | 1 | 181 | 0.0% |
| code_patch.md | 2 | 2 | 0 | 0 | 153 | 0 | 157 | 1.3% |
| combat.md | 0 | 4 | 0 | 0 | 93 | 0 | 97 | 0.0% |
| crime_and_stealth.md | 1 | 2 | 0 | 0 | 12 | 0 | 15 | 6.7% |
| cs_editor.md | 0 | 0 | 0 | 0 | 3 | 0 | 3 | 0.0% |
| dialogue_and_journal.md | 0 | 0 | 0 | 0 | 3 | 0 | 3 | 0.0% |
| ghidra_project_names.md | 1 | 4 | 0 | 0 | 223 | 0 | 228 | 0.4% |
| items_services_and_lists.md | 0 | 4 | 0 | 0 | 29 | 0 | 33 | 0.0% |
| magic.md | 0 | 5 | 0 | 0 | 174 | 2 | 179 | 0.0% |
| player_and_progress.md | 1 | 3 | 0 | 0 | 32 | 0 | 36 | 2.8% |
| records_and_files.md | 0 | 1 | 0 | 0 | 191 | 0 | 192 | 0.0% |
| script_runtime.md | 3 | 9 | 0 | 3 | 80 | 0 | 95 | 3.2% |
| sky_weather_and_render.md | 3 | 1 | 0 | 0 | 36 | 0 | 40 | 7.5% |
| sound.md | 0 | 0 | 0 | 0 | 29 | 0 | 29 | 0.0% |
| ui_menus_and_video.md | 1 | 5 | 0 | 0 | 27 | 0 | 33 | 3.0% |
| world_and_cells.md | 0 | 2 | 0 | 0 | 35 | 0 | 37 | 0.0% |

## Open elsewhere

- Open guesses in TODO.md: 147
- Open rows in OPEN.md: 187
