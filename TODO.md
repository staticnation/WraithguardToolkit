# To do

Open work only. Done items go to `CHANGELOG.md`; what a finished item taught us goes beside its code, or in
`viewer-shell/gardenfell/VENDOR.md` for the vendored crates. Decisions open work depends on: `DECISIONS.md`.
Design notes that still guide open work: `viewer-shell/GLAM-PLAN.md`, `viewer-shell/TES3CMD-REWRITE.md`,
`viewer-shell/GARDENFELL.md`, `viewer-shell/DOM-API-PLAN.md`. What is waiting to be tried on Static's setup is
not kept here, unless it is the only way an item gets closed.

## Play mode

A Play page beside Editor (walk, talk, fight in the Preview with the game's controls): the plan, phases and open
questions for Static are in `viewer-shell/PLAY_PLAN.md`. Nothing is built yet.

## The Editor beside the Construction Set

Found in `TES Construction Set.exe` and `Morrowind.exe` in Ghidra: notes with every address in
`viewer-shell/cs-ghidra/`; how to ask it: `viewer-shell/cs-ghidra/METHOD.md`. Facts only, no code taken.

- **Ghidra notes still to act on:** notes r1-r38 are acted on, but for: whether RaiseRank / LowerRank is saved in the unpatched game (r37.md 1,
  `r39_settle.md` 9 g: needs the NPC reference's save writer in Ghidra before Script Edit says either way); torch and shield shown only
  with the off hand free (`r29.md`, once the Preview's NPCs draw weapons).
- **Arena fights in the Preview** (`cs-ghidra/r38.md`, `r39_*.md`, `r40_combat.md`): melee, bows with the arrow lead,
  spells, wear, strafing, draw and sheathe are in; a blow or harmful spell makes the two groups hostile through the
  game's gate (r40_combat 4.3); resistances, Absorb (all five), the heal and buff choice with cures, potions, summons and
  Bound items, OnKnockout and OnMurder, and an NPC's worn constant enchantments while it fights are in. Left: the
  crime alert state (r39_settle 7: 2; its writer is `crimeWitnessed`, `r48_guards.md` 2.4), bound armor's rating; and
  whether an NPC's worn constant enchantments are on before its first fight (r39_settle 8 says yes, r40_combat 1.2 says
  only in a fight: the Preview takes the latter, but keeps their Burden, Feather and Strength on always).
- **Code Patch switches** (`19_wg_codepatch.js`, `cs-ghidra/r40_mcp_a.md`, `r40_mcp_b.md`): fixes 20, 24, 40, 73, 95,
  96, 119, 132, 134, 143, 164, 175, 190 and 192 have a switch, off by default, and "Follow the Code Patch's record" sets
  them from `mcpatch\installed` at each connect (opt-in). Left: 119's line frequency (0x528f80 not read: the Preview
  speaks when the actor is silent); 134's NPC light pick and enchantment recharge (not modeled); fix 24's gap unit (its
  clock byte is not read: the Preview takes 6 seconds). `r40_mcp_b.md` read about 88 of its 158 functions by inference
  only; `r40_mcp_c.md` read 22 of them byte by byte (none Preview-relevant). The other 66 (mostly menus and the
  spellmaker) need a byte diff of the two exes on disk; there is no unpatched copy outside Ghidra.
- **Fights between actors** (`cs-ghidra/r42_fight.md`, `r48_guards.md`): the 1 s look as the game's chooser (joining, the
  guards' rule with its crime-pursuit branch, the bounty confront and the arrest walk as guards only, stepping away
  within 640 with the idle flag's writers and the package veto), the werewolf flee rules, the hunted actor's flee from
  the player and the pulse's situational buffs are in. Left: crimes themselves (`crimeWitnessed` 0x530fb0's witness
  collection, `crimeReport` 0x521eb0 and `processCrimes` 0x522040 are named but their arithmetic is not read; the Preview's
  player attacks and steals nothing, so the bounty comes from scripts and the panel); `isTargetAttackable` (the arrest
  walk always walks); the byte read from a save's player flags (bit 0x400: `fromSave`); the situational buffs sharing
  `utilityPick`'s one roll and one best (the pulse rolls its own: have `utilityPick` take the mode and add
  `situationalPick`'s effects to its list), and the potion twin's buffs (0x538850). Not modeled: the look's same-cell
  gate for interiors and the sneak roll in its notice test.
- **The CS's Object Window** (`r42_cs.md`): the report lists (Interior Doors, Dialogue Conflicts, Cells with Bad Land)
  are not in the Editor. Their shape is known (r42 2: columns, sort, double-click), not what puts a row in each, so
  they wait on Ghidra: Interior Doors (0x43a6f0 / 0x43ab80) lists interiors "none of whose references are a teleport
  door", yet its double-click goes to the first door reference, so which doors it counts (and what base 0x6d566c is);
  Dialogue Conflicts (0x43b1c0), what makes a conflict (an id shared by a topic and an object, or another test);
  Cells with Bad Land (0x43b6f0), the test a cell's land fails. MWSE's IDA names (`cs-ghidra/ida_mwse_cs_names.md`) name these functions
  (and a fourth report, Exterior Doors, 0x43a190) and make base 0x6d566c the NorthMarker; they hold no code to settle
  the tests. Also for Ghidra: whether the CS's leveled item list takes a leveled item list dropped on it (r42
  says "items"; the inventory rule says "incl. leveled items"); the count or level a dropped entry gets (the Editor
  uses 1); and for a file dropped on the Object Window, whether "base name" drops the extension (the Editor drops it)
  and whether the CS sets a dropped mesh as the new record's model (the Editor leaves it blank).
- **The CS's text tables** (`r40_cs.md` 3): Tools-menu import and export of record text tables has no counterpart in
  the Editor. Needs a Ghidra pass before it can match the CS: the column order of each type's table writer (r40 2.1
  lists only the functions), and for dialogue (`r41_cs.md` 3, 0x4e84b0) the exact columns between the topic name and
  the response text, whether a header row is written, and the six condition columns' text. Every writer and reader is named in
  `cs-ghidra/ida_mwse_cs_names.md` (MWSE's IDA export), which has no code to give their columns.
- **Ghidra names, five IDA names to revisit** (`cs-ghidra/r47_review.md`, table in `r47_ida_names.md`): 0x531d70, 0x5217e0, 0x440820, 0x440870 and 0x4a6b70. Static (2026-12-21): the IDA names stay; the doubt is probably ours, and deeper reading (callers, shared or reused code) should explain them. Rename nothing in Ghidra over them.
- **Ghidra names**: the r39 and r40 passes are applied (`cs-ghidra/names.tsv`). Left: the r39 plate comments
  (`r39_plates.tsv`; the comment tools were not reachable), and the CS's object window, cell view, Land, PGRD,
  Creature, Region and Birthsign loaders (`r40_cs.md` 2).

## Security

- **The Windows builds are not signed.** The WebView2 pin does nothing until `WEBVIEW2_FIXED_SHA256` is set; the
  checksums and `--locked` are untested until a tag.
- **The innerHTML lint's 4 known places** are our own fixed text (`61_wg_tools.js` 2, `64_wg_setup.js`,
  `66_wg_rulemaker.js`); the DOM API plan is done. One place is marked `html-ok` on purpose (the Lua chart's
  Mermaid SVG, D11).
  - Not driven by the tests: the Load order page after a successful MOMW (non-plain) sort.
  - Left as literals for now: Land's texture tip card, the Load order hint and clears, Workflow's "Reading..."
    and "Searching every record..." lines and its search shell.
- **The Lua worker** has no memory limit of its own: with LuaJIT's compiler on, a compiled loop runs until the
  15 s deadline or the 2 GB cap; on macOS the cap does not hold mmap. The cap's Windows half has not been run.

## Lua API

- **OpenMW:** every call the test counts now runs (`WG_API_REPORT=1 cargo test -p viewcore every_documented`
  lists none). What they still answer from the Preview's own state, not the game's: a reference's lock level, key and
  trap as the plugin places them (the scene does not send FLTV, KNAM, TNAM: a lock starts at 0 unless MWScript set
  one), the journal's entry text (the INFO is not read), the disposition terms beyond the base (the player's race,
  Personality, faction), and `menu`'s saves (the Preview plays none, so `newGame`, `loadGame`, `saveGame` and
  `deleteGame` are said, not done). The ESM4 types are not counted (a Morrowind load order has none).
- **MWSE:** `tes3` on the scene now covers objects, inventories, mobiles, `createReference`, `getCell` and the
  `keyDown`, `uiActivated` and `combatStarted` events. Left: a base object's own inventory (the record's NPCO: only a
  placed actor's or container's, as the page keeps it, is read), attributes and skills before a script sets them
  (50 and 30, as OpenMW's stand-ins; the record's autocalc is not worked out), `uiActivated` for menus other than the
  HUD's MenuMulti (the Preview opens none of the game's menus), `tes3.iterateObjects` (it would need every record of
  the load order listed), and the rest of the events (`damage`, `spellCast`, `equip`...). Re-run
  `tools/mwse_api_surface.py` on a newer MWSE.
- **Each new OpenMW release:** its engine handlers and built-in events (`luacore::api`). When 0.52 is released:
  its `API_REVISION` (166 is RC1's) and its pages. Check with
  `WG_OPENMW_RESOURCES=<resources> cargo test -p luacore an_install -- --nocapture`.

## Creature animation (Preview)

- A filled bone (a base key for a bone the creature's `.kf` leaves out): vanilla leaves such a bone undriven
  (`cs-ghidra/r19.md`), Wraithguard fills it from the base as OpenMW does. A vanilla switch, if wanted.
- Try a Dremora's, a spider's and the magic archer daedra's `.kf` (`cargo run --example kfdump` in
  `gardenfell-nif` shows a `.kf`'s root and keys).

## Merge Lands

- Speed: a Verbose run of Static's real order (619 plugins: 4.4 s between "declaring" and "wrote") says whether
  that time is the disk or the encoding. Benchmark:
  `cargo test --release -p landcore --test merge_cases -- --ignored --nocapture big_order`.
- If the plugin read is still a large share (`tests/probe_land_read.rs`): keep each plugin's `LAND`/`LTEX` on
  disk, and ask the scan cache whether a plugin has terrain (needs a cache crate both can use).
- The real order through this build (the terrain audit's 74 decoded inputs are done).
- The existing-seams repair (`--merge-repair-seams`, gap 24): no gap above 24 is shown safe. Three borders stay
  open on the audit's order, each a corner vertex the cells outside the merge disagree on ((13,-30)/(14,-30),
  (-116,12)/(-115,12), (-12,-15)/(-11,-15)); closing them means moving terrain outside the merge.
- Memory, if a bigger order needs it: 451 MB peak on `big_order`, mostly what is read; a merged cell's heights
  are still `i32`.

## The viewer

- Orbit navigation: polish it; add a page test for the renderer's mouse handling.
- The Preview on a weak GPU: the "reflection: objects" and "objects" passes each on and off, on an Intel UHD;
  the Report's split of the OpenMW Lua round trip on Static's install.

## The Editor

- Verify's game settings: time Verify again on the real order.

## Scripts against the game (`cs-ghidra/r43_script.md` 5)

(Checked against the source 2026-12-19, an audit of F-01 to F-06; `r43_script.md` 5's items 5, 9 and 18's SetDelete 0
are done and marked so.)

- F-03 to F-05 are in (see the CHANGELOG). Left of them: PositionCell into another interior takes the object out of the
  scene only (the Preview shows one cell); an exterior's grid square picking the cell is not modeled; SkipAnim holds only
  an actor drawn from its animation pool, and the one Ghidra look at 0x540f1e is still worth making.
- Attributes and skills of auto-calculated NPCs, of the player outside a save, and creatures' 27 skills: the Preview
  has no values for them (stand-ins and 0, logged).

## Animation against the game (`cs-ghidra/r44_anim.md`, ranked at its end)

- Playback rate: the reference speeds (anim +0x3aa, one per group) are written by `calcRootMovement` 0x46fd80 from the
  NIF's root travel between two of the group's text-key times (`cs-ghidra/r47_mwse_ida.md` 1: which two keys, and its
  run-group branch, need a Ghidra look); the Preview takes the clip's own speed, likely the same number. The AI's speed
  scale (+0x34, probably `slowMovementNearTarget` 0x53ec70) and a weapon group's rate (anim +0x4dc, probably from
  `MACT::getWeaponSpeed` 0x556580) are still 1 in the Preview.
- Idles: the exe's AI tick rate is not found, not in MWSE's IDA names either (r47 2; the Preview rolls on its actors'
  step); IdleSneak is never chosen because
  nothing sets an actor's sneak (ForceSneak is not run); IdleStorm is picked by nothing read.
- Head tracking: the game eases from target angles (+0x24, +0x28) to current ones (+0x2c, +0x30), likely a per-frame
  blend in `proceduralAnimation` 0x46e970 at the constants the Code Patch's fix 30 replaces (r47 4: needs a Ghidra look
  for which axis takes 0.75 / 0.25 and which 0.5 / 0.5); the Preview's 0.2 s ease is its own.
- Text keys: `anim.rs` `released_at` and `bad_notes` are not used yet by playback or Verify; a creature attack's
  release keys were not read. The blink: +0x300 / +0x304 are the head mesh's "Blink Start" / "Blink Stop" text keys and
  +0x2f8 / +0x2fc "Talk Start" / "Talk Stop" (r47 3, `setHead` 0x4704b0): `WgBlink` should read those keys from the
  head mesh; the lip-sync level (+0x2ec) driving the talk morph is not modeled.

## Cells against the game (`cs-ghidra/r44_cells.md`, ranked at its end)

- Land textures: same plugin only, as the game (Gardenfell patch 0037, `r45_ltex.md`). Left: count on the real masters
  how many Tribunal and Bloodmoon tiles change (the masters were not reachable from the session).
- Streaming: the game also keeps 25 exterior and 5 interior cells cached and evicts the oldest only when full; the
  Preview's cell cache does not copy that. Which corner bit of the game's ring mask is which is not in the note.
- Gardenfell patches 0038 and 0039 (`NOTES-FOR-ROBIN.md`): Static's approval.
- **The lock row's two missing parts** (F-02, `46_wg_tfh.js` 156, `r44_cells.md` 81-82): a KNAM key that resolves to
  a real record forces the locked bit on when the file is a plugin, not a save (so FLTV -50 plus a key is locked, and
  Full Help says "unlocked (level 50)"), and FLTV 0x7fffffff is level 0. `locked = lk > 0 || key resolves`,
  `level = lk == 0x7fffffff ? 0 : |lk|`, a test for each sign and for the key (`Cell_static::loadReference` 0x4de380,
  `Reference::getOrCreateSecurityAttachment` 0x4e7df0).
- **Decision (Static): how Blocked shows** (F-06, `46_wg_tfh.js`, `viewcore/src/inspect.rs` 109, `cs-ghidra/r44_cells.md`).
  The CS writes UNAM and Wraithguard shows it as "Blocked: yes"; r44 says the game reads MNAM through
  "SetReferenceBlockedFlag 0x4eecc0", but MWSE's IDA names those two functions `Record::setFlagEmptyInventory`
  (bit 0x2000) and `Record::setLinksResolved`, so the "clears blocked" call is not about blocked and MNAM is most
  likely a saved-game marker. Recommended: label the UNAM row "Blocked (Construction Set only; the game does not read
  it)" and leave serialization alone; the other choice shows the game's effective MNAM state (almost always empty
  in plugins). Either way correct `r44_cells.md` lines 65, 87, 103 and 128 with the IDA names.

## Magic and the player against the game (`cs-ghidra/r45_magic.md`, section 6)

- Effects not modeled, by value: Cure Corprus (no Corprus effect). The model fade of Invisibility and Chameleon is not
  drawn (`WgMagic.alpha` has the numbers). Invisibility ending on the actor's own action, and Levitate refused while
  levitation is disabled (the Preview has no DisableLevitation switch). Summons and Bound items in the AI's spell choice
  (`r40_combat.md` 2: modes 6 and 8); Bound armor's rating; where a summon appears (the Preview: 128 units ahead).
  Remove Curse's chance (taken as the magnitude, M in r45). A script's `Cast`/`ExplodeSpell` still works out only
  Burden, Feather and Fortify/Drain Strength (`spell_effects` sends no others). Unread in the game: Light's radius,
  Night Eye, Calm/Frenzy/Demoralize/Rally's writes, Turn Undead, Soultrap, Corprus, Vampirism, Sun Damage. MWSE's IDA
  names place most of them (`cs-ghidra/r47_mwse_ida.md` 5: Night Eye writes the player's vision bonus,
  Calm/Frenzy/Demoralize/Rally write fight and flee, Soultrap fills the gem itself, Vampirism `setVampire`), formulas
  still unread.
- The player: the jump's G ([[world+0x5c]+0xc]) is the MobManager's gravity Z (r47 7), its value not exported; the body
  takes G = -627.2, the world's gravity, which OpenMW's (x + 627.2) / 3 agrees with. The jump's fatigue cost
  (fFatigueJumpBase + fFatigueJumpMult x burden / capacity) and Acrobatics/Athletics skill use are not applied (the
  body's fatigue is a percent with no maximum). A knockdown from a fall is only reported. NPCs neither jump nor take
  fall damage. Slow Fall past 200 is held at 0 gravity (the game's sign was not traced).

## Decomp coverage next (`cs-ghidra/r42_game.md`, `r45_classes.md`)

- Classes: the record vtable's slots 11-81 (most unread); the actor magic list, AI planner, animation controller and
  inventory manager past their constructors; the record loaders in slot 1 that Ghidra has no function for (Weapon's
  0x4f2190 and the like) to be made functions and named.
- MWSE's names (`cs-ghidra/r46_mwse.md`): review the 59 real names that differ from MWSE's and rename the ones that
  are wrong; create functions at the 33 MWSE addresses Ghidra has none for.
- Check: r39_spells.md's "NPC_ record +0xdc list = spells" against r46_classes.md (vtable slot 55, +0xdc, is the AI
  package list; the spell list is slot 54): r39 likely meant a field offset. Check 0x6e4740 (named Activator_GetScript,
  created by the r46 pass, but it sits in the NetImmerse range). The 34 low-confidence vtable slots left uncreated.
- Still thin: the script engine's helpers, sky and weather particles, the NetImmerse renderer (0x6c-0x6f), the UI
  (0x58-0x63).

## Sky and weather in the Preview (`cs-ghidra/r43_sky.md`, ranked at its end)

- Moons: the arc's operands and the third (daylight) alpha term (r43 3, medium) are not modeled; the phase-to-texture
  order is UESP's and OpenMW's, not read in the exe. The game's DaysPassed at a new game is not known (the Preview
  starts at 0).
- Rain and storms: the wind's jitter and the rain's wind direction; what the thunder flash lights in the game is not
  traced (the Preview adds it to the sun and ambient); the weather loop sounds are not weighted across a change (r43 4:
  volume x w, ambient from 0.05, the rain loop from the threshold); blight's disease roll lands on the player, whom the
  Preview does not simulate. Storm Threshold's and Transition Delta's code defaults are not in the notes (0.7 and 0.015
  stand in).
- The glare occlusion's ray does not test the land.
- Unread: Snow (0x4502a0) and Blizzard (0x451380) updates, Cloud Speed's consumer. Their structure is now named
  (`cs-ghidra/r47_mwse_ida.md` 6: snow is rain's scheme with flakes, the blizzard a storm-cloud node past its threshold,
  Cloud Speed feeds `updateCloudLayer` 0x43ed00 for both layers); the arithmetic needs Ghidra.

## Scripts in the scene (`73_wg_scripts.js`)

- OpenMW Lua: run the Scripts again and see which of fresh-loot, MRF, PerfectPlacement, steelfist, SBMR,
  BetterArmorTraining, UIToolkit tooltips and go-home still fail, and where (the camera, input and console built-ins
  may change some of their errors). The mods are not in the repo: add their folders to
  `viewcore/tests/lua_corpus/expected.json` and run `tools/lua_corpus.ps1` (with `-Bless` to record today's errors).
- OpenMW Lua left out: the game's own camera view (a script's camera mode, position and angles are kept for the
  scripts, not applied to the Preview's view), real mouse and game-controller input, the game's HUD widgets, and saved
  key bindings (input_v3.xml; OpenMW's defaults are used); `openmw.animation`'s `priority` and `autoDisable`, a
  startKey/stopKey stretch on an actor not drawn from its animation pool, and crossfades on objects that are not live;
  `addVfx`'s bone, its particle texture override, and a one-shot effect's real length (taken down after 2 s).
- AI (`77_wg_ai.js`): an actor that is not live waits for the scene to be redrawn. Left of the exe's rules
  (`cs-ghidra/r8.md`, `r9.md`, `r16.md` 1a): the disposition is the record's byte only (the actor's running modifier
  and the player's race, Personality, faction, bounty, disease and drawn-weapon terms need a player the Preview lacks,
  and SetDisposition/ModDisposition are not run); no crime or witnesses; no werewolf actors (the guard rule reads
  PCKnownWerewolf only); actors keep room by a fixed radius, not collision. Pace: nothing sets an actor's sneak
  (ForceSneak is not run), and a flyer moves at its fly pace along the path grid, not in the air. Hello voice: the
  INFO's six condition slots and the player's factions are not evaluated (no dialogue state), and it needs the Editor
  open on an OpenMW setup.
- MWScript: GetEffect does not see worn constant-effect enchantments, potions or instant effects (`WgMagic.has`
  adds the running magic effects); combat: the critical strike on an unaware target, the difficulty, and whether a
  paralyzed target's fist damage goes to health (`r10.md` 3 does not say).

## MWScript compiler

- **Wait for G7:** his compiler goes into the tes3 crate; then drop our MWEdit port (`editcore::mwscript`) after
  running both on `MwEditScriptTest.esp`.
- A region name given to `PositionCell`: the game looks for a cell of that name and silently does nothing
  (`cs-ghidra/r15.md`); the checker needs the cell and region lists to warn. (`mycompanion.` and `RemoteLocalVar`
  are modder conventions, not engine rules; the CS recompiles a script only when it is edited, as Wraithguard does.)

## MCP server (`viewer-shell/mcp`, `PLAN.md`)

- **Run the confirmed writes Static's test left out (2026-12-18, `PLAN.md` "Static's test"):** `merge_to_master`,
  `merge_objects`, `merge_lands`, `mesh_optimize`, `remove_master`, `tes3cmd_undo`, `delete_backups`,
  `apply_sort target=toml`, the HTTP transport, a Morrowind.ini setup, and the texture, mesh and land
  tools on real data: on his setup, through a client, as he ran the rest. (`cancel_task` on a running Merge Lands and
  on a Merge to master that cannot stop, and an install with no Morrowind whose game is an `.omwgame` in a data folder
  of its own, are tested on the fixture now.) Since then: the options of `merge_lands`
  (G-14) and `apply_sort` (G-15), the downloads (`update_rules`, `update_plugin_order_yml`, `fetch_data_paths`, G-18:
  they reach the network, so try them live) and the QoL tools (G-19). (The fixture's cup is a real NIF and DDS now, so
  `texture_compare` and `mesh_check` are checked here on tiny files; real game data is still his.)
- **Reachable from the GUI: what is left after G-21** (the program hosts the server from the Tools page's Claude card
  and `--serve-mcp`). The program's own message box before a start, or before allowing writes, if Static wants one
  (the card starts it on a click now); handing the server the program's own transport for the downloads in place of
  `updates::Net`; and `--mcp-headless` (the window hidden, for the cloud tests of the next steps).
- **Live control of the GUI (Static, 2026-12-19: "the out of reach stuff in PLAN can be brought into reach, with a
  virtual window and GUI loopback passthrough"):** once the program hosts the server, add tools that read and drive
  what the GUI has open (the page, tool, cell and setup are `gui_state` and `gui_navigate`, G-22): the profiles and
  settings (`program_settings`, `change_program_settings`, step 7); the Preview is reached (`preview_render`, `map_heat`, G-23; sounds, music and regions, G-24, from
  the program's own server only: whether the standalone server should link `viewcore` for them is Static's call) (`sound_*`, `region_sounds`). Plan it from that list; the writes
  keep the dry run and token.
- **The Editor's links the server still lacks:** in Verify the sound decoding and the original engine's archive-date
  notes (they need `viewcore`, which the standalone server does not link; the program-hosted server has it). Script
  flowcharts, Lua charts, the Lua scan and Test in OpenMW are in (`script_flowchart`, `lua_chart`, `lua_scan`,
  `test_setups`, `test_in_openmw`, PLAN step 6).
- **The Load order's MOMW data options:** `sort_data_paths` and `disabled_data` are refused on a MOMW plan (its
  `data=` lines come from the planner; naming them needs a listing the server does not give yet).

## Release and CI

- The MOMW Tools Pack (`C:\tools\build\momw-tools-pack`): move it to the current release (its four archives' and
  the AppImage's sha256s), then open the merge request.
- AppImage catalog PR (`appimage.github.io#11424`): the PR's data file, if it names the asset.
- Each Tauri release: drop `gtk-0.18-patches` when `webkit2gtk` leaves `Cargo.lock`; recheck the string_cache 0.9
  and jsonptr 0.7 pins (last: Tauri 2.12.7).
- Pins that move with others: generic-array 0.14.7 (wry), lua-src 551.0 (mlua), toml 0.8 (htl), chrono's OSV
  ignore (`serde_with`).

## Forks and Gardenfell

- Offer merge_to_master's LUAL work upstream once tes3#7 is merged; ask greatness7 for the `ignore/` pairs behind
  the `MW`, `MW_TB`, `MW_BM`, `MW_TB_BM` dialogue tests. When both are upstream, delete the `[patch]` sections.
- Greatness7: the NIF field-swap fix goes into his next tes3 update (drop it from our fork then); LUAL/LUAD waits
  for his next breaking release.
- Offer Greatness7 our tes3 fork's four fixes (write-ups in `subset sort\tes3-patches`): `bytes_io-length-bounds`,
  `esp-lenient-unknown-subrecords`, `nif-uv-sets-by-count`, `reserve-count-bounds`.
- Send Robin `subset sort\Gardenfell-offering-2026-10-19.zip` (0001-0014), and 0024 with the next offering (0025 and 0026
  are written up in `NOTES-FOR-ROBIN.md`; 0026 and 0027 are marked not offered in `VENDOR.md`). His
  `fixture/` stays out of the repo.
- `gardenfell-nif --test wraithguard_kf_clock` (not in CI): `with_no_kf_the_controllers_stand_at_time_zero` fails
  ("robe at 0.06666667"), from 0021/0022; and the ripples test 0020 once carried
  (`oaab_ripples_draw_the_circle_and_not_the_distortion_normal_map`) is not in the crate: restore it or let it go.
- `gardenfell-g7`'s differential tests: ARMO, CLOT, BOOK, ALCH, APPA, INGR, CONT, LOCK, PROB, REPA have no fixture.
- The text delta after Robin's string audit, and the rebase onto his release after that.

## Meshes and distant view

- "Optimize draw order": compare with G7's Blender exporter on the same mesh.
- The 40 corpus meshes at NIF 4.0.0.0 (patch 0028): the game reads 4.0.0.0 to 4.0.0.2 alike (`cs-ghidra/r19.md`);
  run Check meshes on the corpus to see all 40 read, and see what OpenMW does with 4.0.0.0.
- Check meshes' guess repair (`dbs_meatstick.nif`'s two "Emitter" roots): see the mesh in OpenMW before and after;
  the first root's guess is the one that decides what the game shows.
- From MGE XE: VRAM streaming with eviction, a frame-budgeted upload pump, terrain horizon culling, static
  texture atlases, building classification.

## After 5.0

- Translations, once everything is in: the page's string tables from `locale/`'s `.po` files, and its strings
  in the same `.pot`.
- Android and iOS: first an audit of the desktop assumptions (spawned processes, file paths and `openmw.cfg`
  locations, window management, hover-only controls, gamepad and keyboard), then CI builds and a device test.
- An installer.
- Lint on the scan cache.
- First person: encumbrance from what the body wears rather than a slider.
- glam (`viewer-shell/GLAM-PLAN.md`): step 1 (the NIF node transforms) is done; left, a benchmark and a test on a
  real skinned fixture (Robin's `fixture/`).
