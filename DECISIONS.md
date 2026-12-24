# Decisions

Choices made on purpose, kept so they are not reopened by accident. Moved out of `TODO.md` on 2026-11-30, which
keeps open work only. A decision that changes goes to `CHANGELOG.md` with the change.

## Platforms and translations (Static, 2026-10-26/27)

- The command line stays, in Rust. The platforms are Windows, Linux, macOS, Android and iOS.
- Translations keep the `.po` files as their source; English only until everything is in and working.

## Security

- **F4, kept:** the rule files follow `main` of a third-party repository, not a pinned commit (Static,
  2026-11-23: new rules arrive without a release). Whoever can push there decides what the sort and the warnings
  say; the rules are data, never run, so the reach is wrong advice, not code.
- **F5's edges, accepted:** a plugin written over in place is accepted when it exists and is named as a plugin
  (the writers read it as one first); the Editor's preview setup is written beside the openmw.cfg the page names,
  under the program's own name. Reads are not limited (the page names what to show).
- Attestation covers public builds only (`build-app.yml`, `!github.event.repository.private`).
- A `style` given to `wgEl` goes through `cssText`, so the attribute holds the browser's form of it, not the
  string's literal text. It draws the same; no selector reads a `style` attribute's text.

## Merge Lands (Static, 2026-11-16/17), different from OpenMWMergedLands on purpose

- The step repair runs after the slope limiter: the limiter shares a cliff out first, the fork's lowering takes
  what it refused. `--merge-no-clamp` stays for a repair given up.
- A cell the step repair brings in keeps its own phase; where it differs, the encoder floors the lowered vertex
  onto it (reported as a border a few units apart).
- The world map is made again where the ground under it moved; the fork's way is `--merge-keep-world-map`.
- The fork's `merged_lands.toml` is read only when asked (`--merge-fork-config`), once, into Wraithguard's
  settings.
- Its `LTEX` order is ours but for its end pass over previous merges and deleted `LTEX` records: left as is.
- Only here, kept as options: `Curvature`, the masters model, the existing-seams repair, the Python-recorded
  cases.
- No record count cut by suppressing small mismatches; known intentional discontinuities go in as exceptions.
  Record counts against Merged Lands are not a measure.

## Load order

- Plain Morrowind order (2026-11-11/12): the game sorts the ini's plugins by file date, masters first
  (`ordercore::install`, the viewer's connect). `gardenfell-install` shows the ini's order and changes the files'
  dates to match it (`ordercore::plain::dates_for`). A master is told by its extension everywhere; the master
  check only notes a header that disagrees.

## The Editor

- Phase 2b (as the Construction Set and the game do, read in Ghidra 2026-12-01, `cs-ghidra/archive/r4.md`, `cs-ghidra/archive/r5.md`; it turned round
  the rule of 2026-11-09): a later plugin's plain record for a reference an earlier plugin moved edits that
  reference where the move put it, however far (Gardenfell patch 0023; the move is saved in the home cell and
  carried out after every plugin loads, `cs-ghidra/archive/r5.md`). A field the later record leaves out (DATA, XSCL) keeps the earlier
  plugin's value: both programs reuse the reference and touch only what the record carries (`cs-ghidra/archive/r13.md`, 2026-12-07).
- `read_tag` builds its values through JSON text, and `editRevision` is not answered without the lock (a stale
  revision would hide the refresh the poll is for). Both on purpose.
- The record forms leave a creature's level and gold unmarked: the Construction Set gives them no range.
- The clipboard keys are the Construction Set's (Static, 2026-11-30): Ctrl+V pastes all in front of the camera,
  Ctrl+Shift+V the first, Ctrl+D duplicates the first selected; the earlier keys moved to the Quick Menu.
- The Construction Set's field of view (53.13 degrees horizontal) is a Settings toggle, off by default (Static,
  2026-11-30).
- OpenMW-CS (`openmw-master/apps/opencs`) is a reference for what a modder expects, never for code (GPL-3).

## The viewer

- A female NPC animates by `xbase_anim` unless `settings.cfg` names `xbaseanimfemale` (2026-12-01): the game itself
  has no `xbase_anim_female`, only the `base_anim_female.nif` skeleton laid over the male one when it exists
  (`cs-ghidra/archive/r10.md` 1); OpenMW's female default is its own.

- The Preview measures a creature's walk velocity as OpenMW does (the translation keys of `Bip01`, else
  `Root Bone`, over the group's window, `viewcore::anim::velocity`), not as the game does: the game measures no
  walk speed from the `.kf`; it moves those horizontal keys onto its own track and takes speed from stats and the
  walk-speed settings (`cs-ghidra/archive/r6.md` 3). The Preview does not claim vanilla parity here.

## Vendored Gardenfell (Static, 2026-12-22)

- Our copy may be changed as the work needs, with no approval per change, as long as every change is a patch: a
  numbered file in `viewer-shell/gardenfell/patches/`, its entry in `VENDOR.md` (what, why, evidence, test), the file
  hashes updated and `patches/check_series.sh` passing.

## Tools

- tes3cmd: `modify --run` and `--program-file` run Perl, so they stay the external tes3cmd's. The master cache is
  not ported (it holds every record of the master, so reading it back costs what reading the master does).

## The window

- The window keeps the program's own themes (dark by default on a light system; 2026-11-17), so the AppImage
  catalog's warning about it stands.

## The MCP server (Static, 2026-12-19)

- The server may download what the Load order page's buttons download (the mlox rules, MOMW's `plugin-order.yml` and a
  curated list's data paths), from the program's own sources, through the same dry run and token; any other file an
  assistant needs, it fetches itself. The model names no URL and no path.
- The way on is for the program to host the server on its loopback with a token and to start it from the GUI with the
  GUI's own setup, so the assistant can read and drive what the GUI has open; the standalone `wraithguard-mcp` stays
  for scripts and headless machines.
- The QoL tools (`setup_health`, `compile_script`, `search_dialogue`, snapshots and `unused_records`) are in; all of
  the "not reachable" list is to be brought into reach.
