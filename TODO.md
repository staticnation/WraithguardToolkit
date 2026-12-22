# To do

Open work only. Done items go to `CHANGELOG.md`; what a finished item taught us goes beside its code, or in
`viewer-shell/gardenfell/VENDOR.md` for the vendored crates. Decisions open work depends on: `DECISIONS.md`.
Design notes that still guide open work: `viewer-shell/GLAM-PLAN.md`, `viewer-shell/TES3CMD-REWRITE.md`,
`viewer-shell/GARDENFELL.md`, `viewer-shell/DOM-API-PLAN.md`. What is waiting to be tried on Static's setup is
not kept here, unless it is the only way an item gets closed.

## Play mode

A Play tab beside Editor (character creation from the prison ship, walk, talk, fight with the game's controls and
menus): the plan and phases are in `viewer-shell/PLAY_PLAN.md`, Static's answers in its section 5. P1 is under way: the tab, the
start form, the game's default keys, the step and slope rules and the three bars are in (`95_wg_play.js`, `cs-ghidra/r50_ui.md`);
teleport doors with the fade, loading bar and tooltip are in; the crosshair, compass arrow, sneak icon and thin borders are the install's art (the
compass frame holds no local map yet and ignores an interior's north marker; the weapon and magic slots are not there);
plugin locks, keys, traps and a load door's open sound are in
(left there: swinging doors with their open and close sounds); left in P1: reading rebound keys from the registry.
The Bink 1 decoder (`viewer-shell/bink`, crate `wg-bink`) is under way for the game's videos: the container, the header tool
and the video decoding are in (frames match another decoder's output byte for byte); the audio decoding is in too (checked against another decoder's output); the program's side of playing it is in (the `video_*` commands, `cellviewer/commands/video.rs`), and so is the page's player (`96_wg_video.js`: the logos, the intro and `PlayBink`). Left: the load screens (`Splash\*.tga`, r50 2), the credits video and the menu logo's place behind the main menu (no main menu yet), and whether the game's volume setting reaches Bink's sound (unread, r50 1).
What the game does around its videos and load screens (`PlayBink`, Esc skip, the world stops, music, the Splash pick and what triggers it): `viewer-shell/cs-ghidra/r50_play_research.md` (sections 1 and 2). Character creation, the class quiz's scoring, the starting numbers and what a new game sets: sections 3 and 4.
Read in the exe since (`cs-ghidra/r52_misc.md` 9, 11, 12), all in `95_wg_play.js`: locks, the door order and open sound, activation ending Invisibility, message box timing and the cell name are in; left: weapon and spell names (4 s); chargen lists playable races and all birthsigns by name, warns sNotifyMessage26 (no specialization) and 10 (no name), and takes magicka from fPCbaseMagickaMult x Intelligence. Mouse look, when it is made the game's: radians = mouse counts x sensitivity (0.002 by default, horizontal and vertical apart; `r52_misc.md` 10).
**Player combat (P3):** the player's draw, swing, bow, critical strike, difficulty and death are in
(`95_wg_play_fight.js`), casting, locks, traps, lockpicks, probes, theft and trespass,
and skill gain with a simple level-up menu. Left: stolen goods offered to an enchanting service and taken by a pickpocket, and which prison's chest holds
the confiscated ones (`cs-ghidra/r61_stolen_goods.md`);
a separate charge for each copy of an enchanted item, timed Fortify and Drain effects of spells and items (but Absorb's and
Strength's), and the vitals an attribute raised by worn things would raise; an OpenMW save's spells, and a Morrowind save's
own made spells and enchantments; the "always use best attack" option.
**Dialogue window (P2):** the window, topics known, result scripts, `Choice` and `Goodbye`, the arrest and jail, and voice lines are in (`95_wg_play_talk.js`). Persuasion, Barter, Training, Travel, Spells and Repair are in (`95_wg_play_services.js`). Left: in barter, tile values of part-burned lights and filled soul gems (Play keeps neither; wear of weapons, armor and tools is in); followers through doors (travel takes them); the other services' windows (Spellmaking, Enchanting, Companion Share); scripts of carried items (only a repaired one's runs, for `OnPCRepair`); whether intimidate or taunt start combat on the spot; the service windows in the game's own layout and `.fnt` fonts; the journal menu and whether a quest index has an entry before the notice shows (`r14.md` 4); PayFine's confiscation (no stolen marks are kept yet); the prison marker outside the loaded cells; the player's sleeping recovery in jail (`r52_rest_level.md` 3: hourly, magicka not when stunted) and a jail Security or Sneak gain counting toward the level when it is a class skill (+1 progress, +1 attribute count); the game's month lengths in `95_wg_play_talk.js` `addDays` (0x40ff50 uses the previous month's length, month 0 has none, after month 11 comes month 1; `r52_rest_level.md` 0); macros that need rank names (`%Rank`, `%PCRank`, `%NextPCRank`); the player's factions and skills beyond the form's three (they start at 30); the Intruder and Thief voice triggers, a head under water, voice x master volume; the lip sync's head clock (the engine does not send the head's Talk Start and Talk Stop keys); the player's starting topic list (`r52_dialogue.md` 6).
**One condition per copy (inventory):** Play keeps wear by object id (`A.items` id to count, `A._cond`, `A._tools`), so
all copies of an item share it, and it does not travel to a merchant, a container or the ground. The game keeps item data
on the copy. It would take: stacks that hold a list of per-copy data (condition, uses, light time, soul) beside the count,
on every holder (player, actors, containers, placed references); one helper to move copies between holders, used by
barter, containers, drop and pick up, scripts' `AddItem`/`RemoveItem`, and equip (which copy is worn); one inventory tile
per distinct data, as the game; and save/reset of it. It touches `73_wg_scripts.js`, the fight, menus and services.

**Menus (P4):** Menu Mode with the inventory, stats and magic windows is in (`95_wg_play_menus.js`). The readied spell is kept on the player (`A.readyMagic`, which casting takes). The look and layout are the game's (`95_wg_play_look.js`, `cs-ghidra/r58_menus.md`; tried on made-up records with the install's font and a few of its pictures, not yet in the app). Left: the map as the game draws it (a rendered local map, only explored cells, notes and markers; ours shows the cell tiles and, indoors, the placed things), level progress; pinning a window (the game's dock button); in the inventory: the character's picture, quantity prompt on drop, item condition after wear, using a potion, book or ingredient.
**Rest and wait (P5):** in (`95_wg_play_rest.js`). Left: a run on the real install; standing on lava (the script of what is underfoot is named `lava`), containers' respawn and enchanted items' recharge over the hours (`cs-ghidra/r58_open.md` 12-14); the owned bed's Trespass belongs to `ShowRestMenu` when an NPC sees it, not to the activation (r58_open 11).
**Character creation:** in (`95_wg_play_chargen.js`). Left: a run on the real install from the ship to the census office door (only the scripts' parsing, `CharGen` and `RaceCheck` were run outside the app); the birthsign's Fortify Attribute is folded into the attribute, not shown as an effect; the start spells are tried in the records' id order, not the file's (matters only past `iAutoPCSpellMax`).

## The Editor beside the Construction Set

Found in `TES Construction Set.exe` and `Morrowind.exe` in Ghidra: notes with every address in
`viewer-shell/cs-ghidra/`; how to ask it: `viewer-shell/cs-ghidra/METHOD.md`. Facts only, no code taken.

- **Ghidra notes still to act on:** notes r1-r38 are acted on, but for: torch and shield shown only
  with the off hand free (`r29.md`, once the Preview's NPCs draw weapons). r52's high-confidence findings are applied but
  for what the sections below still list, and ZNAM's default (`cs-ghidra/PLAN.md` row 13), which waits on two Ghidra
  checks: whether anything in the CS calls 0x547bb0 from a dialog, and whether Morrowind.exe's 0x4de380 reads a
  plugin's ZNAM as well as a save's.
- **Arena fights in the Preview** (`cs-ghidra/r38.md`, `r39_*.md`, `r40_combat.md`): melee, bows with the arrow lead,
  spells, wear, strafing, draw and sheathe are in; a blow or harmful spell makes the two groups hostile through the
  game's gate (r40_combat 4.3); resistances, Absorb (all five), the heal and buff choice with cures, potions, summons and
  Bound items, OnKnockout and OnMurder, and an NPC's worn constant enchantments (on from load, off after a fight, back
  at the next: `r52_followups.md` 1) are in, and Bound armor's rating.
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
  the player and the pulse's situational buffs are in. Left: the crimes the Preview has no layer for (`r48_crimes.md` 1.3: theft, pickpocket, trespass, a werewolf's
  transformation, a harmful spell's own crime; `commitCrime` takes them once something drives them); the arrest outside Play
  (no window there, so it counts as dismissed and the guard attacks); the sneak roll in the combat's target choice (`r50_stealth.md` 6: how often the game asks is not read); the bounty-suspended byte from a save (done: an `.ess`'s flag word goes to the page as `pcflags`; untested on a real save, `SAVES.md`
  in the tes3 fork). Play from a save: a Morrowind save's place, stats, inventory and equipped items are in (untested on a
  gate for interiors.
- **The CS's Object Window** (`cs-ghidra/r52_cs.md`, `r49_cs_compare.md` 4). For the Editor to do:
  - Leveled lists (r52 1) and a mesh dropped on the Object Window (r52 2) are in. Left: the CS's flags test (bit 3)
    before a list is sorted, whose meaning is not read. A file dropped from outside `Data Files\Meshes\` now makes
    nothing, as in the CS (a mod manager's or OpenMW's data folder included): say if those should still make a record.
  - The reports (r49 4.1), not in the Editor: Exterior Doors (exterior DOOR references with no load door), Interior
    Doors (interiors with no load door), no North Marker, Dialogue Conflicts (a topic whose ID is also an object's),
    Cells with Bad Land (edge heights that do not match a neighbour's).
  - The CS's Count column (r52 6) is a use count, not only placed references: it also counts leveled list entries and
    the items and spells of placed containers, NPCs and creatures. Needs viewcore's World to hold the leveled entries,
    base inventories and spells, and `placed_counts` (`src/cellviewer/commands/editor.rs`) to add them.
- **The CS's text tables** (`cs-ghidra/r52_cs.md` 4; dialogue `r49_cs_compare.md` 4.2): the Editor has no
  counterpart. To match: one tab-separated file per type, no header row, the type tag then each field quoted, rows
  ending CR LF, `[CRLF]` and `[TAB]` in text, the columns of r52 4.2; import changes only records that exist
  (r52 4.3).
- **Ghidra names**: the r39 and r40 passes are applied (`cs-ghidra/names.tsv`). Left: the r39 plate comments
  (`r39_plates.tsv`; the comment tools were not reachable), and the CS's object window, cell view, Land, PGRD,
  Creature, Region and Birthsign loaders (`r40_cs.md` 2).
  - Left unnamed (`r57_names.md`): 156 of the CS's own functions, and the libraries in both programs.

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
- **OpenMW Lua mods in Play:** in (`95_wg_play_lua.js`, `luaplay.lua`). To try on a real load order: InventoryExtender,
  a HUD mod, a leveling mod. What is left, by what it unlocks: `viewer-shell/PLAY_LUA.md`. **MWSE in Play** is not
  started: the same file says what it would take, for Static to decide.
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
- The existing-seams repair (`--merge-repair-seams`, gap 24): no gap above 24 is shown safe. Three borders stay
  open on the audit's order, each a corner vertex the cells outside the merge disagree on ((13,-30)/(14,-30),
  (-116,12)/(-115,12), (-12,-15)/(-11,-15)); closing them means moving terrain outside the merge.
- Memory, if a bigger order needs it: 451 MB peak on `big_order`, mostly what is read; a merged cell's heights
  are still `i32`.

## The viewer

- Orbit navigation: polish it; add a page test for the renderer's mouse handling.
- The Preview on a weak GPU: the "reflection: objects" and "objects" passes each on and off, on an Intel UHD;
  the Report's split of the OpenMW Lua round trip on Static's install.

## Scripts against the game (`cs-ghidra/r43_script.md` 5)

(Checked against the source 2026-12-19, an audit of F-01 to F-06; `r43_script.md` 5's items 5, 9 and 18's SetDelete 0
are done and marked so.)

- F-03 to F-05 are in (see the CHANGELOG). Left of them: PositionCell into another interior takes the object out of the
  scene only (the Preview shows one cell); an exterior's grid square picking the cell is not modeled; SkipAnim (one frame
  a call, as the game) holds only an actor drawn from its animation pool (the game holds any animated reference for
  that frame, `r52_anim.md` 6).
- Attributes and skills of auto-calculated NPCs, of the player outside a save, and creatures' 27 skills: the Preview
  has no values for them (stand-ins and 0, logged). The game's formula is read (`cs-ghidra/r52_services.md` 11); only the
  services use it.

## Animation against the game (`cs-ghidra/r44_anim.md`, ranked at its end)

- From `cs-ghidra/r52_anim.md` (weapon rate, walk scale on legs and step, reference speed, head ease are in):
  `WgAI.arrived` (the game's arrival test) is not wired into 73_wg_scripts.js `go`. The draw (Equip Start to Stop) still plays at 1: which rate
  the game has then is not read. A creature's arrival (distance less half its bound height) is not modeled.
- Idles: IdleSneak is never chosen because nothing sets an actor's sneak (ForceSneak is not run); IdleStorm is picked
  by nothing read.
- Head tracking: the Code Patch's fix 30 constants are the ranged aim pitch over the spine (crossbow, bow, thrown),
  which the Preview does not pose: r52_anim 5 has the split. The order of the head's two turns is M (the Preview's
  kept).
- Text keys: `anim.rs` `released_at` and `bad_notes` are not used yet by playback or Verify; a creature attack's
  release keys were not read. The blink: +0x300 / +0x304 are the head mesh's "Blink Start" / "Blink Stop" text keys and
  +0x2f8 / +0x2fc "Talk Start" / "Talk Stop" (r47 3, `setHead` 0x4704b0): `WgBlink` should read those keys from the
  head mesh; the lip-sync level (+0x2ec) driving the talk morph is not modeled.

## Cells against the game (`cs-ghidra/r44_cells.md`, ranked at its end)

- Land textures: same plugin only, as the game (Gardenfell patch 0037, `r45_ltex.md`). Left: count on the real masters
  how many Tribunal and Bloodmoon tiles change (the masters were not reachable from the session).
- Streaming: the game also keeps 25 exterior and 5 interior cells cached and evicts the oldest only when full; the
  Preview's cell cache does not copy that. The retail INI raises them to 32 and 10 (`r58_open.md` 31).

## Magic and the player against the game (`cs-ghidra/r45_magic.md` section 6, `r52_magic.md`)

- Effects not modeled, by value: Cure Corprus (no Corprus effect; its worsening every 24 hours is r52_magic's). The
  model fade of Invisibility and Chameleon is not drawn (`WgMagic.alpha` has the numbers). Invisibility ending on a
  pick or probe, an enchanted item's cast, alchemy, repair and recharge (`r52_followups.md` 4: the Preview has none of
  these actions), and Levitate refused while levitation is disabled (the Preview has no DisableLevitation switch).
  Lock and Open (`r52_followups.md` 3) work on the levels scripts set: a record's own lock level, its trap and its owner
  are not sent to the Preview, so Open's trespass is not filed and any non-actor counts as a door or container.
  A script's `Cast`/`ExplodeSpell` still
  works out only Burden, Feather and Fortify/Drain Strength (`spell_effects` sends no others).
- From `cs-ghidra/r58_open.md`: Reflect and Spell Absorption against Burden, Feather and the Strength effects (`73_wg_scripts.js` `castSpell`) and from the\n  Play player's worn enchantments, whose constant effects are not applied (3);
  Chameleon's alpha limits, 0.25 and the player's 0.75 (7); fix 24's rounded seconds (1).
- Touch (`cs-ghidra/r58_open.md` 24): also refuse a target farther than the larger of `iMaxActivateDist` and the caster's width;
  with nobody found, the player's goes to the reference under the crosshair. `aimed` takes 60 degrees each way, the game the
  whole front half (blows too).
- Formulas read and not in the Preview (`r52_magic.md`; Light and Night Eye: `r46_todo.md` 6): Soultrap's gem choice;
  Vampirism's head; Sun Damage's scale (the Preview has no soul gems or vampires).
- The player: a jump's fatigue is taken in Play only (outside it the Fatigue slider has no maximum); the Acrobatics uses
  are not counted. A knockdown from a fall is only reported. NPCs neither jump nor take fall damage.

## Decomp coverage next (`cs-ghidra/r42_game.md`, `r45_classes.md`)

- Classes: the record vtable's slots 11-81 (most unread); the actor magic list, AI planner, animation controller and
  inventory manager past their constructors; the record loaders in slot 1 that Ghidra has no function for (Weapon's
  0x4f2190 and the like) to be made functions and named.
- MWSE's names: carried over by address (`cs-ghidra/r47_ida_names.md`; the 59 that differed in r46 are among them).
  Left: create functions at the 33 MWSE addresses Ghidra has none for.
- Check: r39_spells.md's "NPC_ record +0xdc list = spells" against r46_classes.md (vtable slot 55, +0xdc, is the AI
  package list; the spell list is slot 54): r39 likely meant a field offset. Check 0x6e4740 (named Activator_GetScript,
  created by the r46 pass, but it sits in the NetImmerse range). The 34 low-confidence vtable slots left uncreated.
- Still thin: the script engine's helpers, sky and weather particles, the NetImmerse renderer (0x6c-0x6f), the UI
  (0x58-0x63).

## Sky and weather in the Preview (`cs-ghidra/r43_sky.md`, ranked at its end)

- `25_sky.js` `sunLight`: the game's sun light comes from (-x, -75, 100) (x from -400 at sunrise; `cs-ghidra/r52_misc.md`
  13), a fixed lean south and up, not from the disc: use normalize(lx, -75, 100).
- Moons (`cs-ghidra/r52_sky.md` 1-2; phases, fades, the arc's times and DaysPassed are in): the arc's frame (the game
  turns progress x 180 about X, then Axis Offset about Z; the moon node's start is not read, so the Preview keeps its
  arc from the east), which angle key is which field (M), and the moon-phase script functions.
- Rain and storms (r52_sky 3-6; the flash, the wind's walk, the code defaults are in): 63_wg_sound.js plays only the
  current weather's loops at full volume; `Sky.loopGains()` has the game's volumes for both sides of a change, to be
  played. The rain's tilt is taken as downwind (the note's sign depends on the matrix convention). Blight's disease roll
  lands on the player, whom the Preview does not simulate.
- The glare occlusion's ray does not test the land.
- Snow (r52_sky 8): the game spawns its own flakes by Max Snowflakes and Snow Threshold (alpha (w - T)/(1 - T), Snow
  Gravity Scale, kill heights); the Preview runs snow.nif's particle systems. Needs the snow keys in viewcore's
  `weather.rs` and a flake pool. Cloud Speed (r52_sky 7): the game's scroll (dt x 0.005 x Cloud Speed x 0.5, wrapping at
  4) and the incoming layer's opacity min(t / Clouds Maximum Percent, 1) are not in 06_gl.js; needs Clouds Maximum
  Percent and Timescale Clouds from `weather.rs`.

## Scripts in the scene (`73_wg_scripts.js`)

- AI, wander (`cs-ghidra/r58_open.md` 10): six path failures in a row drop the grid for that actor; the Preview keeps trying.
- Swim footsteps (`cs-ghidra/r58_open.md` 27): NPCs and the player should play the creature-less sound generators' swim sounds
  (`91_wg_animsound.js`, `71_wg_walk.js`; `world.rs` must send them), and a creature lacking a type falls to them too.
- Meshes (28): the texture apply mode REPLACE (unlit, texture alone) is not read; a map naming a UV set past the end takes the
  last set, not set 0 (`nif.rs`).
- Script check (30): warn when anything follows a Random under 256 in a condition. `StopSound` with no reference stops the
  sounds that have none (25).
- An arrow with a cast-on-strike enchantment should also go off where it meets the water, area and all
  (`cs-ghidra/r58_open.md` 16).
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
  and SetDisposition/ModDisposition are not run); crimes only as the player's Attack and Killing (`r48_crimes.md`); no werewolf actors (the guard rule reads
  PCKnownWerewolf only); actors keep room by a fixed radius, not collision. Pace: nothing sets an actor's sneak
  (ForceSneak is not run), and a flyer moves at its fly pace along the path grid, not in the air. Hello voice: the
  INFO's six condition slots and the player's factions are not evaluated (no dialogue state), and it needs the Editor
  open on an OpenMW setup.
- MWScript: GetEffect does not see worn constant-effect enchantments, potions or instant effects (`WgMagic.has`
  adds the running magic effects).
- Combat against the exe (`cs-ghidra/r52_misc.md` 1, 2, 4), in `92_wg_combat.js`, smaller: the target choice starts at 4000 units
  and rolls the sneak check for a hidden player every step (`73_wg_scripts.js` / `77_wg_ai.js`).

## MWScript compiler

- **Wait for G7:** his compiler goes into the tes3 crate; then drop our MWEdit port (`editcore::mwscript`) after
  running both on `MwEditScriptTest.esp`.
- A region name given to `PositionCell`: the game looks for a cell of that name and silently does nothing
  (`cs-ghidra/r15.md`); the checker needs the cell and region lists to warn. (`mycompanion.` and `RemoteLocalVar`
  are modder conventions, not engine rules; the CS recompiles a script only when it is edited, as Wraithguard does.)

## MCP server (`viewer-shell/mcp`, `PLAN.md`)

The server is complete (PLAN step 9, G-28): it reaches everything but what is read only on purpose. What follows is open questions and Static's decisions, not gaps.

- **Reachable from the GUI: what is left after G-21** (the program hosts the server from the Tools page's Claude card
  and `--serve-mcp`; no extra message box: Static, 2026-12-21, the card's switch is enough): handing the server the program's own transport for the downloads in place of
  `updates::Net`; and `--mcp-headless` (the window hidden, for the cloud tests of the next steps).
- **Demo driving (PLAN step 8):** open: a
  native window screenshot in place of the page-side drawing (three platform calls), and which free buttons the
  word list refuses by mistake (mark them, or give them an allow mark).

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
