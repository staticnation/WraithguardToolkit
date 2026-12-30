# Open questions across the cs-ghidra notes

Gathered 2026-12-23 when the notes were consolidated by topic: every question still open after all rounds (q1 to q7,
r1 to r75, r77, r79, r81, r83, r85, r86, r87, r88, r89, r90, r91, r92, r93, r95, r97, r99, r101, r103, r104, r105, r106, r107, r108, r109, r110, r111, r112, r113, r114, r115, r116, r117, r118, r119) are applied. Each topic's section lists its questions; the facts already settled are in that topic's file,
where an open fact is tagged `[open ...]`. Columns: the round(s) that raised it (a tag like r58_open §7 is section 7 of
`archive/r58_open.md`), the question, its confidence when noted (H/M/L; open or unread = never read), the Wraithguard code
that depends on it (`.js` files are in `viewer-shell/ui/src`), and priority by app impact where a note gave one.
The earlier list, swept 2026-12-21 with its Settled by column and the applied-in-the-app list, is kept unchanged as
`archive/OPEN-2026-12-21.md`.

PLAN.md row 13 (ZNAM) is answered: nothing in the CS but its loaders touches the flag (r68_cs_editor §1), and the game reads
a plugin's ZNAM (r65 §7 with r44_cells §2; see records_and_files.md 6.4).

## Records, plugin and save files ([records_and_files.md](records_and_files.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r2_load_prefs 1 | Which reference counts as first for an NPC placed twice (expected: the first instantiated, by cell load order) | M | places.rs | L |
| r97_saved_effects; r116 §1 | An export with a Fortify loaded in the game: does its number stay? And a worn constant enchantment taken off after a load: does it end? | M | save_ess_write.rs `splm`, 95_wg_play_save.js `essActive` | M |
| r23 5; r13 7 | Persistence is positional (before NAM0); the tail of the cell loader was not read fully | M-L | places.rs |  |
| r42_cs 5; r23 5 | How the CS recomputes the normals it writes back as VNML on re-save (VHGT's steps and clamp are read: r69_open_rows §9) | M | Editor | L |
| r13 4 | The 17x17 per-vertex template byte of 1 (DAT_006d3180) | L |  |  |
| r45_ltex a | A plugin with LTEX after LAND gets unmatched textures (derived from the code, not tested with data) | M | gardenfell LTEX |  |
| r45_ltex 4; TODO | Count of Tribunal/Bloodmoon tiles whose textures depend on cross-file INTV (data, needs the masters) | M | gardenfell LTEX | L |
| r45_ltex 2 | Data: how often a used master LTEX is left unwritten on save | L/M |  |  |
| r13 6 | The search for a room by a 64-byte CELL NAME with no end (the kept name is cut to 63: r118 §5) | open |  |  |
| r44_cells 1.2 | An AMBI inside an exterior CELL would overwrite the land pointer and grid x/y slots | M |  |  |
| r5 Save | A CS-saved plugin that only edits a moved reference re-emits MVRF + CNDT in the home cell (code path; no real plugin inspected) | M | editcore build.rs |  |
| q3_q6_dialogue_load | Does the game's dialogue window clip INFO text over 512 characters on display? | unread |  |  |
| q3_q6_dialogue_load | Book export: how high-bit bytes fare in the C locale's `isalnum` | M |  |  |
| r3 6; r5 2 | Weapon types 128-249: the crash on the player's first hit and the animation group path (derived, not run); what the CS does later with a negative type | M-H/M |  |  |
| r44_cells 2.1 | MNAM (flag 0x2000) as a save-game marker; field names of the save-only subrecords | M/L |  |  |
| r46_classes 4 | Roles of record vtable slots 13, 16, 17, 20, 32, 45, 49, 50, 57, 60, 64, 65, 68, 70, 74, 75, 78; slot-9 CopyFrom semantics beyond APPA and BODY; NPC/Creature instance interfaces | L |  |  |

## The world: cells, land, water and doors ([world_and_cells.md](world_and_cells.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r23 §5 | No joining of land across cell edges (mesh builder 0x4cc490 sees only its own cell's arrays) | M-H |  | L |
| r106 §1 | How many references of a real load order the old low-number rule hid, and how many plugins with the master flag lose a temporary reference to a number taken (5.0.11 counts them: `refs_low_index`, `refs_low_kept`) | not counted | gardenfell-world world.rs `in_cell` | H |
| r106 §2 | A master's temporary reference moved by a plugin that lists that master at another place than its load place stands twice: seen in the game? (5.0.11: Write the patch warns of it) | M | editcore build.rs `moved_twice_warnings` | L |
| r58_open §29 | Ring-mask bit 0x80 = north-east (by the pattern only) | M | none | L |
| r44_cells Differences 1 | Do real mods omit LTEX for the land they edit (so the Preview's load-order fallback shows)? | H (code) | gardenfell-world world.rs `ltex_for` | L |
| r67_teleports §4 | A left cell's references keep their variables and their scripts go on when it loads again | M |  | L |
| r56_land_blend §6 | When the CS redoes the neighbours' texture blending while painting | M |  | L |

## The Construction Set's script compiler ([script_compiler.md](script_compiler.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r108 §1 | A bare name that is only another script's local (`V 01 00`) as a MessageBox variable: what does the game show? | L | check.rs `advice` | L |
| r108 §6; r15 §2 | The Script Edit window has a second compile path near 0x42cbfe that seems to store with no test of the result (r15 §2: "only on success"): which command reaches it? | M | none | L |
| r108 §5 | An id of over 260 characters in an error message overruns the stack buffer (read): does the CS crash? Run it. | M | none (note only) | L |
| r11 rows 4, 5, 8 | Outcomes of leading-symbol dropping, non-word characters ending a word and the dotted `ref.var` id check: decompile read, aftermath not run. | M | check.rs `line_checks`, `quirks`, `refid_words` | L |

## The game's script interpreter ([script_runtime.md](script_runtime.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r12 row 18; r107 §1 | A global script changed in its plugin after a save runs with the save's code size and local counts (read, H): what happens in the game? Run it. (A load does clear the changed mark: r110 §2.) | M | a save check: SCHD in the `.ess` against the load order | H |
| r22 §6 | Random's 0..32767 range is the CRT rand's, taken from the runtime, not read in the exe. | M | 73_wg_scripts.js `rand15` | L |
| r69_open_rows §1; r74_todo_guesses §2 | A Random maximum with a letter low byte (65-84, or up to 8191 with a high byte under 0x20; r74: the roll is settled and warned on, fix 141 cures it) in a condition: what the reader takes past it (r74: it skips more of the expression, M). A multiple of 256: is the high byte left in the buffer always 0 (a division by zero)? | M | check.rs `game_bugs` | L |
| r91_dialogue_rank_and_playgroup §3 | Does an actor's own movement (`selectMovementAnimAndUpdate` 0x540a90) take over from a script's PlayGroup, and when? (r86_r74_leftovers §1, H: while mobile flag bit 28 is set, 0x53e070 skips 0x540a90 and the movement step, so the AI never replaces a script's group; r91 still lists it as not settled) | M | TODO.md "PlayGroup and LoopGroup" | L |
| r12 row 13 | Is there any limit on the length of an elseif chain in the game? None was found (Left/Right eval are the condition errors); not tested in game. | M-L | check.rs warning at 20 elseifs ("very long chains are fragile") | |
| r73_reading_list §2.2 | RemoveItem's copy (settled: a worn one off, then the stack's first copy with data, the last such into its place, as-new last; done in `WgCopies.remove`). Left: with two of one id worn (two rings), which one 0x4965d0 takes off (Play keeps one worn per id); where a worn copy's data stands in the stack's list (Play: the active copy first, then the others in the order they came; 0x499370, 0x4958b0); whether MWSE's tes3.removeItem goes through 0x4965d0 (Lua's remove takes as-new first) (TODO.md "RemoveItem copy order") | M | 95_wg_play_menus.js `WgCopies.remove`, 73_wg_scripts.js `removeitem` | L |
| q4_q5_script_runtime §Q5 | Where plugin INFO text, BOOK text and record names are loaded with a size (probably table-driven); no run-time limit was found. | M | verify.rs:429 (INFO 512), verify.rs:413 (BOOK 29000) | |

## Dialogue, the journal and books ([dialogue_and_journal.md](dialogue_and_journal.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r112 §8 | What a spell copied into another object of the same id does (0x4bd670) | M | verify.rs `object_tags` | L |

## NPC and creature AI ([ai_and_actors.md](ai_and_actors.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r71_theft_and_stairs §5 | What held up the NPCs Static saw on stairs (the path-grid replay finds no fault in the rays; `room`'s push is suspected): needs a look in Play | M | 77_wg_ai.js `room`, 73_wg_scripts.js `stepTo` | H |
| r42_fight §2.4 | Needs a run (r117 §6): how the flee endings (fFleeDistance without sight, Flee 0 drop, 3 s re-decision) combine in play | M | 77_wg_ai.js `flees` | |

## Combat ([combat.md](combat.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r39_wear 1.1, 5 | Would a creature carrying a weapon entry wear it? | L |  |  |
| r40_combat 2.4; r58_open 17 | Needs a run (r117 §6): with the 3 s re-decision pulse, how often do the mode-specific buffs (Levitate, Sanctuary, Shield, Chameleon, Invisibility) actually fire? | M | 92_wg_combat.js pulse |  |
| r40_combat 2.5, 6 | Repeat-casting of mode 8 / 6 until magicka 0 rests on a byte-pattern search for other writers of +0x20 / +0x28 | M-H | 92_wg_combat.js |  |
| r39_backlog U7 | Book text bytes 0x80-0xFF: valid only if the CRT's isalnum accepts them (locale dependent) | unresolved | verify.rs:795 |  |

## Crime, guards and stealth ([crime_and_stealth.md](crime_and_stealth.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r74_todo_guesses §3; r89_play_guesses §4 | Line of sight (settled: both faces block, land every 128 units; the app's step is 64). Left: combat's ranged heights (0.7 / 0.05 of height, not given to `los` yet) | M | `73_wg_scripts.js` `los`, `headOf`, `landIn` | |
| r50_stealth §4 | That no path other than the ordinary combat flee makes a witness run from a crime | M | | |
| r52_dialogue §7.1 | The vanilla wording and INFO ids of the guard's arrest greeting and its Choice lines (the load order read had mods over some guard lines) | M | `95_wg_play_talk.js` | |

## Magic ([magic.md](magic.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r109 §7 | App: Fortify Maximum Magicka (84) from a spell, potion or worn enchantment does nothing; the game raises the maximum by 0.1 x magnitude x Intelligence while it lasts | H | 92_wg_combat.js `effects`, 95_wg_play_fight.js `constants` | |
| r30 §1; r113 §6 | A script Cast's start is settled (0x52f830). Left: is the release the cast animation's key; a dead or dying caster cancels | M | 73_wg_scripts.js Cast (animation delay not modeled) | L |

## The player: movement, cameras, skills and character creation ([player_and_progress.md](player_and_progress.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r45_magic §4; r39_backlog §S1 | Movement bit 0x1000: "jumping" is Astra's name; the code only shows it as an airborne bit the jump refuses (0x4000 is falling: r107 §3) | M | 71_wg_walk.js | L |
| r50_play_research §4 | Nothing beyond the `player` record's shirt, pants and shoes is added at the start; the release fee is a dialogue result | M | | |
| r73_reading_list §4 | The joystick (settled: button N is DirectInput's own, codes from 0x20 the hat in 45-degree steps with a diagonal for both neighbors, `Joystick X Turns` 1 by default and on only at 1; done in `joyHeld`, `pad`). Left: which code is which hat direction (Play: 0x20 up, clockwise) and whether codes from 0x28 are a second hat (0x406dc0); the X Turns turn's rate, whether X still sets the pace, and whether the Slide keys turn only with the joystick on (0x568910); what `Joystick Look Up/Down` 6 and `Left/Right` 3 index (0x406780) (TODO.md "joystick hat", "Joystick X Turns") | M | 95_wg_play.js `hatHolds`, `pad`, `iniJoystick` | L |

## Items, services and leveled lists ([items_services_and_lists.md](items_services_and_lists.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r30 §5; r72_guesses_and_rows §3 | App: torch only at night outdoors from 20:00 to 6:00 with the dusk ramp (10, 30, 50, 70, 90%, a step each 0.06 hour), an interior torch when the cell's ambient sum is under 0.8 at any hour and sleeping is allowed there, and the first light in inventory order (any light, unpatched) | H | viewcore/src/npc.rs `choose_kit` | |
| r109 §1, §2; r119 §2 | App: a two-hander, bow or crossbow takes the shield off (the game keeps it worn: it counts for armor but cannot block); a second ring always goes on; a bracer is rated against a gauntlet; the record's order is walked, not the sorted one (boots beat shoes, gauntlets beat gloves and bracers, a weapon tie to the lowest type) | H | commands.rs `auto_equip`, npc.rs `choose_kit`, 95_wg_play_menus.js `displaced`, 92_wg_combat.js `gear.shield` | H |
| r119 §4 | App: the inventory joins copies that are alike into one row, and all copies of a scripted item; the game has a tile for each | H | 95_wg_play_menus.js `WgCopies.list` | L |
| r109 §3 | A leveled creature list that is disabled when its cell loads spawns at once (H in the code): seen in the game? App: it waits until enabled | M | 95_wg_play_spawn.js `lists` | |
| r73_reading_list §2.5; r90_magic_and_player §1 | Enchanting a worn item (settled: worn things are offered with the worn mark, the very copy goes with its data, and the game takes nothing off; done in `enchantable`, `makeEnchantment`: by default the worn entry stays with nothing carried behind it, `WgCopies.leaveWorn`; Options > Wraithguard "Enchanting takes a worn piece off" is Play's fix). Left: what the game does with the worn entry left on the freed copy (the figure, the armor rating, the weapon in hand and their condition, a copy still carried, what takes it off, a save written then; 0x4958b0, 0x4a0fd0, 0x5d46b0, 0x4998e0) (TODO.md "Enchanting a worn item") | M | 95_wg_play_craft.js `makeEnchantment`; 95_wg_play_menus.js `WgCopies.wornGone`; 95_wg_play_save.js `essGone` | L |

## Animation and NIF models ([animation_and_nif.md](animation_and_nif.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r19 §5; r24 §4 | Do any per-class NIF block loaders compare against a version loaded from the stream (the immediate-compare scan cannot see that)? | M-H | gardenfell-nif | L |
| r26 §1 | A bare-shape root (no NiNode): does its own transform apply under the wrapper node? | L | viewcore nif.rs `node_trafo` | L |
| r44_anim §3b | General mesh loader: really no stripping of NiStencilProperty or rewriting of property flags? | M | | |
| r28 §2 | NiSortAdjustNode SUBSORT: is the node's sub-accumulator (+0xb4) the same alpha accumulator class? | M | 06_gl.js sort groups | L |
| r28 §2; r27 §1 | The geometry's DisplayInternal "register, else render" (inferred from both ends, not read). | M-H | | |
| r45_classes §1.2 | Vtable slot 1 (+0x04) role: type query? | L | | |
| r44_anim §3b; OPEN.md (TODO Creature; r19) | Skinning: NiSkinInstance / NiSkinData loaders and the bone-name lookup (0x410b00) | unread | viewcore, gardenfell-nif | L |
| r24 §3a | Sequence activation: is the root's controller parked in the manager (+0x2c) so its translation is not applied, and the root motion read separately? | M | | |
| r44_anim §1b | Movement word bits 8, 11, 12, 13 (walk fallback, swimming, airborne) | M | 77_wg_ai.js | L |
| r44_anim §1b | `GetMovementGroupStanceOffset`: stance offset mapping not re-read | M | | L |
| r52_misc §8; r29 §6 | OpenMW's torch / shield rule (one left-hand slot, torch at night or dark interiors) as described | M | viewcore npc.rs | L |
| r83_open_rows §7 | What sets the settings flag +0x24 bit 0x10000 that forces animation rate 1.0 (no writer found) | L | | |
| r85_data_rows §3 | Has the arm camera a light of its own? None was found; the arms are lit as any reference | M | | |
| r62_first_person §2 | Arm camera identity (import field names shifted by one) and clear flags 6 = keep colour, clear depth and stencil | M | | |
| r63_paper_doll §4 | Shape of the window element the 512 x 512 picture is stretched to | M | 95_wg_play_menus.js `figureFrame` | |
| r63_paper_doll §6 | The stock skeleton file's Inventory group times vs the visibility windows of a skeleton's own shapes | M | viewcore npc.rs `&figure` | |
| r74_todo_guesses §4.4; r87_storm_breath_witnesses §4 | Storm wind on the walk (settled: unit ways, and at the water's surface any wind and a drift, not coded). Left: whether it is meant in the air or flying (no test seen), and the surface test's depth for actors that are not people | M | 77_wg_ai.js `stormWalk`; 06_gl.js `_walkStep` | L |

## Sky, weather and rendering ([sky_weather_and_render.md](sky_weather_and_render.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r23 §3 | Unit of dt in the weather transition step (world +0x2c): seconds assumed | M | 25_sky.js (no crossfade yet) | L |
| r43_sky §2; r52_sky §4 | Per-weather colour blenders 0x443350..0x443df0 vs `lerpSun*`/`lerpFog*` 0x442bd0..0x443ed0: exact roles and names not re-read | M |  | L |
| r27 §3; r23 §2 | Is the "SunGlare" quad (+-200, tx_sun_flash_grey_05) attached and drawn at all? r27 found no attach call; r23 put it under the sunVisNode with the disc's colour and alpha | M | 25_sky.js glare | L |
| r43_sky §3 | Glare fader fade rate (about 4 per second) after the occlusion test | M | 25_sky.js glare | L |
| r43_sky §3 | Star vertex alpha 0x43d5f0: halo vertices (grey 245) alpha 0 | M |  | L |
| r43_sky §3 | Star dome rotation multiplier chain (hour/24 x pi/2 + fmod(daysPassed, 4) x 0.25 x 2pi), read from disassembly only | M-H | 25_sky.js | L |
| r43_sky §4 | Rain's code defaults (diameter 300, height 150..200, entrance 5, max 200, land fog depth 1.5) and the pools from 0x43c030 were not re-read (the spawn rule is: r69_open_rows §6) | M-H | 43_wg_rain.js, 44_wg_precip.js | L |
| r77_open_rows §7 | Rain and snow have no depth test and are drawn after everything solid: do they show over nearer walls and roofs in the game (look at it)? | M | 44_wg_precip.js | L |
| r73_reading_list §6.3 | Snow (settled: the spawn chance and at-least-one, the start over the player, the snap's Low Kill to High Kill, the wrap past Low Kill always, leaving only by age while a change is under way, unlit clones with the wind's tilt; done in `_snowStep`, `_drawSnow`). Left: the spawn count's rounding (0x4502a0), the life's spread and the top-up (0x452300, 0x4525d0), the wrap's centre (0x4525d0), the tilt's sign, which object 0x43c030 clones (a billboard node?) and whether the shape's material alpha multiplies in, and whether hidden flakes are kept below the threshold (TODO.md "Snow") | M | 44_wg_precip.js, 25_sky.js `snowNow` | L |
| r23 §1 | Fog depth to distance: sign of the near term; what "far" is for the main camera | M | 25_sky.js `openmwFog`, `underwaterFog` | L |
| r23 §4 | Water plane: no per-frame material change found (not every caller checked) | M | 26_water.js, 06_gl.js | L |
| r23 §4 | The pixel-shader "NVWater" water path | unread | 26_water.js | L |
| r26 §4 | A shape with no vertex colours in its data under a NiVertexColorProperty (expected: nothing to use) | open |  | L |
| r58_open §29 | Cell ring bit 0x80 = north-east (by the pattern) | M |  | L |

## Menus, HUD, load screens and videos ([ui_menus_and_video.md](ui_menus_and_video.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r50_play_research §2.1 | Do all four FindFirstFile calls in `initLoadScreens` use the same pattern (0x787938) for both passes? | M | 95_wg_play.js load screen | L |
| r50_play_research §2.2, §"Unread (topic 2)" | How the splash looks on non-4:3 screens (full-screen quad, stretched; a widescreen patch could change it) | unread | 95_wg_play.js load screen | L |
| r50_play_research §2.3 | The loading bar centered (0.5, 0.5) when `MenuNotify3` is up: read once | M | 95_wg_play.js load screen | L |
| r50_ui §2 | The nesting of the HUD bars' block (`MenuMulti_fillbars_layout`) and how its rows place it | M | 95_wg_play.js HUD | |
| r75_play_plan_and_open_rows §1 | Where tile flag 4 is set (taken to be "laid out for barter": first in the order, `menu_icon_barter`) | M | 95_wg_play_menus.js, 95_wg_play_services.js | L |
| r58_menus §7 | Which pictures the frame and scroll NIFs name (taken from the texture names) | M | | |
| r58_menus §1.4, §7 | The code page table 0x775a3c for bytes above 127 (Windows-1252 to page 437): listed as not read in full | M | | |
| r64_maps §1 | The map light's direction sign (from the west, 45 degrees up) | M | `06_gl.js` `mapPicture` | |
| r73_reading_list §5.2 | The console's tcl and tm (settled: everyone, no gravity, no jumps, the look's pitch, all put down when on again; tm hides every window, the HUD, the tooltips and the cursor, shuts a dialogue, the console brings them back; done). Left: what the mark 0x565380 puts on every active actor, fliers and swimmers too (r116 §6), does to one later (Play: the floor under the feet, else the land above, everyone not disabled); whether the player's pace there takes the sneak pace and the 0.75 back and side factors (0x543a40); whether the notify messages and the console itself hide under tm (0x583e24) (TODO.md "Play's console") | M | 95_wg_play_options.js `collision`, `toggleMenus`; 73_wg_scripts.js `groundAll` | L |

## Sound ([sound.md](sound.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r113 §2 | Needs a run (r117 §6): hardware 3D sound: is a sound past its maximum distance silent on every card (creation flag 0x20000)? | M | 73_wg_scripts.js `playAt` | L |

## The Construction Set's editor tools ([cs_editor.md](cs_editor.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r68_cs_editor | Whether opening the NPC dialog changes a loaded disposition over 100 (its edit box holds 0..100, OK 0..255) | M | 50_wg_editor_record.js `CS_RANGES` | L |
| q2_q7_limits §Q2 | Clamp calls whose dialog and field are not identified: 0x427 0..100 (0x420cd6); 0x400 0..2^31-1 (0x4210ac) | M | 53_wg_record_forms.js | |
| q2_q7_limits §Q2; r24 §1a | Creature Attack 1-3 min/max (0x4af-0x4b4): clamped 0..2147483647 and coupled (q2), or no clamp (r24)? | M | 53_wg_record_forms.js (attack boxes, min 0 only) | |
| r24 §1b | Wander dialog read as seven idle boxes (0x3ed-0x3f3) where the record has eight (Idle2..Idle9); meaning of a package's reset byte in the CS; any limit on the number of packages or travel destinations | M | 53_wg_record_forms.js `WgForms.AI` | |
| r24 §1b | Clothing dialog (137): biped row count (7 assumed, as Armor); the female part's sex filter; whether the Head and Hair dialogs also filter on Playable | open | 53_wg_record_forms.js biped grid, head/hair pickers | |
| r18 §3 | Weapon damage typed over 255 is cut to a byte on save (WPDT): not decoded | M | | |
| r21 §2 | Spell/Enchanting/Alchemy OK handlers: no silent early return on zero effects (every message box read, not every branch); ENCH and ALCH record loaders not traced (loading appears silent) | M / M-L | verify.rs "no magic effects" (Enchanting, Alchemy still errors as of r18) | L |
| r18 §4 | What the game does in play with a spell whose max magnitude is below its min (negative range) | unread | verify.rs magnitude warning | |
| r17 §1 | The game at run time with a class skill listed twice (which list sets the major/minor type) | L | | |
| r17 §2 | The game with a race height of 0 or less (NPC scale) | L | verify.rs race height/weight warnings | |
| r3 §4b | Render window keys whose meaning is unresolved: T (message 0x40e), Ctrl+Shift+Space+R, 0, 1, 5-9, H, A, M, L, W, B, Backspace, Pause, Shift, F2-F5; arrow / PageUp / Home details | L (arrows M) | Editor | |
| r3 §4b; q7_pathgrid_keys | Are the modifier flags read with GetAsyncKeyState (r3) or GetKeyState (q7, Ctrl at 0x45a56d)? | M | | |
| r3 §4b | Do Edit menu items send the same command ids as the keys (0x9cd5-0x9cd7, 0x9cfc)? | open | | |
| r42_cs §3, §6 | Render window selection box and snap-to-angle code paths not located | L | Editor | L |
| q7_pathgrid_keys | Path grid drag: X/Y lock and Z vertical inferred from the move helper's flags (0x403ad0 not decompiled); no auto-link on right click inferred (callee 0x403396 not decompiled) | M | 54_wg_pathgrid_edit.js | |
| r25 §R25-7; r23 §5; r13 | Landscape brush: radius x 128, falloff, 640-unit fade, 5080 skip and Land Mult x 4.0 read in part; vertex-colour and texture strokes not read; the first stroke (r23 reads DATA 9, no VCLR, no VTEX; r25 still calls it unanswered) | M | 67_wg_land.js; 72_wg_landbrush.js; places.rs `flat_land` | L |
| r42_cs §7 | Object Window: the Body Part "Part" header, the headers at 0x69437c, 0x6944d4, 0x694558, the header indexes from 8 up, and the centred flags of Creature Type and Weapon Name | M | columns.rs | |
| r42_cs §"Filter (M)", §7 | No text filter box in the 1.2 Object Window (inferred from the proc having no edit-control handling) | M | 50_wg_editor_objects.js | |
| r52_cs §6; r42_cs §6 | Does placing a reference add one to the use count (form+0x40, +0x128)? | M | Object Window Count column (not yet applied) | |
| r42_cs §"Count and users (M)", §7; r41_cs §4 | Use Info: the per-type fields each object list reads, the cell-list rule (+0x30 vs +0x40 by target type), the row display details | M | 50_wg_editor_uses.js | L |
| r41_cs §4 | Text Search (0x4378d0 / 0x4370c0): what each list searches (medium read) | M | | |
| r42_cs §6; q2_q7_limits §"Column titles" | The main Cell View window (interior/exterior switch, columns) not located; strings 0x6928f0 / 0x6962fc | open | 50_wg_editor_cells.js | |
| r49_cs_compare §4.1 | Dialogue Name Conflicts: the id lookup's case rule; Cells with Bad Land: exact float compare and only land with the height-data flag | M | | |
| ida_mwse_cs_names §"The report lists (TODO: the" | Door::getDisplayName 0x43a110 and the Type column's compareObjectsByType 0x43b010 / formatObjectTypeDisplayText 0x43b0d0: named by address, not read | M | | |
| r49_cs_compare §2 | Do any of the 77 re-laid-out templates interact with code that sizes child windows from the template (the report procs do not) | M | none | L |
| r59_text_tables §1 | Export "New": do the active plugin's records carry the modified bit from load (setter not read)? | M | texttables.rs | |
| r52_cs §4.2; r59_text_tables §5 | Hint Guide (0x44b870): its file format | unread | | |

## The Morrowind Code Patch ([code_patch.md](code_patch.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r40_mcp_a A | Fix 141: the per-function token widths other than Random's (Random's settled by r74) | M | `check.rs` `game_bugs` | |
| r40_mcp_a A; r37 §2 | Console 0x5028a0: is the replaced flag-0x400 toggle ToggleCollisionBoxes; what the ToggleWater rewrite does | M | | |
| r40_mcp_a A | GetWaterLevel (fix 83): what the patch's call to 0x51d760 changes | M | | |
| r40_mcp_a B; r32 "Open" | Fix 6: the fortify totals (0x78a420) and the 0x749408-kind exception, read at M-H | M-H | (not modeled) | |
| r40_mcp_a B | Fix 8: the exact calm test (handler value vs effect +0xc) before StopCombat | L (fix H) | | |
| r40_mcp_b; r47_review | Fix 24: the extra magicka restoratives (0x736da0, item kinds 0x51, 0x4c) and the limit used | M | `92_wg_combat.js` | |
| r40_mcp_a D | Fix 1: the MCP save signature (hash of "Hrnchamd"), 0x4e5560's flag and 0x495690's list tweak (fix 1 or 102) | M-H / L | | |
| r32 "Done" | Fix 189 (land above 32767 units): not read in code | unread | `verify.rs` `land_too_high` | |
| Play 2026-12-28 | The numbers of the 14 fixes that have none (code_patch.md 10.2, "-") | unread | | L |
| Play 2026-12-28 | Fix 32: how a Water Walking caster who rises out of the water lands with the old fall height (+0x22c, 0x5295d0) | M | not in Play | L |
| Play 2026-12-28 | What fixes 27, 29, 39, 131 and 187 change on screen | L | | L |

## The Ghidra project: names and maps ([ghidra_project_names.md](ghidra_project_names.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r42_cs §0 | The CS Cell View's interior/exterior switch: how it works (the window proc is 0x40efa0, template 175, found by r46_tables; the switch itself is unread) | open | | L |
| r46_tables §Table B | Dialog calls whose template id is a register (`GUESS_OpenNewObjectDialogForTab`, `OpenObjectEditDialogFromRow`, the render window creator) and object-edit tab pages that share a generic proc: which template each serves | open | | L |
| r46_tables §Table C | Menu commands not paired with a worker: Go To Cell, Compare Dialogue Conditions, Test/Fix All PathGrids, 0x4731f0 (Landscape Editing 40191 and Edit Cell Path Grid 40194); the compare-tree handlers of the render window 0x45a3f0, object window 0x451320 and script edit 0x42c6c0 were not extracted | open | | L |
| r47_ida_names §doubts | IDA's `getName` on a static's model getter looks wrong | L | | L |
| r47_review §patch 2 item 7 | Audit the game's other constructor and destructor names from r45/r46 against the vtables they write (as done for 0x51f970, 0x54ca50 and the CS destructors) | L | | L |
| r47_review §Summary (NO DATA), §Still needing | Eleven `/MW` Code Patch labels differ from ours (0x736200, 0x736a20, 0x736a70, 0x736d00, 0x736d14, 0x736f80, 0x745e30, 0x745990, 0x7362e0, 0x736be0, 0x736ed4): compare against `/Morrowind.exe` bytes | L | none (names) | L |
| r51_game_functions §Body ends | 24 non-patch function ends differ from Astra's export; 11 not explained (e.g. `ui_onSelectMortar`, `ui_onSelectRetort`, `ui_onSelectAlembic` 89 bytes longer) | open | | L |
| r49_locals §Applied | Astra's local names were applied to the game programs only; apply them to the CS program? | open | | L |
| r57_names §What stays | Globals left unnamed: those used only in the CS render window proc 0x45a3f0 (too large to decompile); the game's hand effect slots 0x7cefcc-0x7cf0f4, particle and D3D state blocks | open | | L |
| r57_names §How the CS's, §batch 1-3 | Classes of the r57 `GUESS_` names (13 game, 18 CS functions, 2 CS globals; e.g. 0x5a6a40 `GUESS_NiDX8SourceCubeMapData_dtor`, a dtor of a class with a resource at +0x68) and of the plain names ending in an address | L | | L |
| r57_names §Existing names | CS names that look wrong, not changed: 0x56a0e0 `SoundGen_dtor` (a tree node's destructor?), 0x4d6340 `getAttributeBonus` / 0x4d6310 `getSkillBonus` (the race's weight and height by sex?), 0x52c770 `vanilla_NPCBase_getRaceId` (reads the head, `BNAM`) | open | | L |
| r57_names §disc | `GUESS_CDAPFN_*` 0x411b80-0x411c90: is the copy protection kit SafeDisc? | M | none | L |
