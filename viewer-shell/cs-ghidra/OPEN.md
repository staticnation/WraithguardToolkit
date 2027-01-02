# Open questions across the cs-ghidra notes

Gathered 2026-12-23 when the notes were consolidated by topic: every question still open after all rounds (q1 to q7,
r1 to r75, r77, r79, r81, r83, r85, r86, r87, r88, r89, r90, r91, r92, r93, r95, r97, r99, r101, r103, r104, r105, r106, r107, r108, r109, r110, r111, r112, r113, r114, r115, r116, r117, r118, r119, r120, r121, r122, r123, r124, r125, r126, r127, r128, r129, r130, r131, r132) are applied. Each topic's section lists its questions; the facts already settled are in that topic's file,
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
| r69_open_rows §1; r74_todo_guesses §2 | A Random maximum with a letter low byte (65-84, or up to 8191 with a high byte under 0x20; r74: the roll is settled and warned on, fix 141 cures it) in a condition: what the reader takes past it (r74: it skips more of the expression, M). A multiple of 256: is the high byte left in the buffer always 0 (a division by zero)? | M | check.rs `game_bugs`, 73_wg_scripts.js `gameRead` (guessed: the rest read as written; a multiple of 256 a divide fault) | L |
| r91_dialogue_rank_and_playgroup §3 | Does an actor's own movement (`selectMovementAnimAndUpdate` 0x540a90) take over from a script's PlayGroup, and when? (r86_r74_leftovers §1, H: while mobile flag bit 28 is set, 0x53e070 skips 0x540a90 and the movement step, so the AI never replaces a script's group; r91 still lists it as not settled) | M | TODO.md "PlayGroup and LoopGroup" | L |
| r12 row 13 | Is there any limit on the length of an elseif chain in the game? None was found (Left/Right eval are the condition errors); not tested in game. | M-L | check.rs warning at 20 elseifs ("very long chains are fragile") | |
| r73_reading_list §2.2; r122 §8 | RemoveItem's copy (settled, with two alike worn: the first in the worn list goes; Play keeps one worn per id). Left: where a worn copy's data stands in the stack's list (Play: the active copy first, then the others in the order they came; 0x499370, 0x4958b0); whether MWSE's tes3.removeItem goes through 0x4965d0 (TODO.md "RemoveItem copy order") | M | 95_wg_play_menus.js `WgCopies.remove`, 73_wg_scripts.js `removeitem` | L |
| q4_q5_script_runtime §Q5 | Where plugin INFO text, BOOK text and record names are loaded with a size (probably table-driven); no run-time limit was found. | M | verify.rs:429 (INFO 512), verify.rs:413 (BOOK 29000) | |

## Dialogue, the journal and books ([dialogue_and_journal.md](dialogue_and_journal.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r112_dialogue_leftovers §6 | A result's mistakes the note does not name: is a `ref->Function` line judged by its function (a missing reference refusing the result, an unknown function after the arrow a cut)? Does an unknown word in a `set` refuse the result as one in an `if` does? Which of the CS compiler's other errors (a missing argument, an `if` left open) refuse it, and does a cut inside an open `if` still run the lines before it? Read the result compiler 0x4f7350, 0x4f73e0 and 0x4fcd10. | M | `editcore/src/mwscript/mod.rs` `starts_with_no_function`, `result_fate`; `95_wg_play_talk.js` `runResult` | M |
| parity 2027-01-01 | `NextPCRank` at the top rank: is "the ninth stays" index 8 or index 9? | open | 95_wg_play_talk.js `fill` |  |

## NPC and creature AI ([ai_and_actors.md](ai_and_actors.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r71_theft_and_stairs §5 | What held up the NPCs Static saw on stairs (the path-grid replay finds no fault in the rays; `room`'s push is suspected): needs a look in Play | M | 77_wg_ai.js `room`, 73_wg_scripts.js `stepTo` | H |
| r42_fight §2.4 | Needs a run (r117 §6): how the flee endings (fFleeDistance without sight, Flee 0 drop, 3 s re-decision) combine in play | M | 77_wg_ai.js `flees` | |
| parity 2027-01-01 | Stepping away from a fight (0x531f20): is sight tested before or after the nearest fighter is picked? | open | 73_wg_scripts.js `nearFighter` |  |
| parity 2027-01-01 | Wander (0x533be0): what is the package +5 flag that skips the idle roll, and does Play need it? | open | 77_wg_ai.js `wanderTick` |  |

## Combat ([combat.md](combat.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r126 §1 | App: silver, dwarven, glass, ebony and daedric weapons (WPDT flag bit 0) are cut by Resist Normal Weapons as iron is; arrows are never cut by it | H | commands.rs `weapons` table, 92_wg_combat.js `damage`, `arrowLands` | H |
| r126 §2 | App: the delay before a swing starts again out of reach, so the first blow waits up to a second; in the game it has run on and comes at once | H | 92_wg_combat.js `step` | H |
| r126 §5 | App: one lying down, out or paralyzed, or in its down swing or cast, can block | H | 92_wg_combat.js `swingStep`, 95_wg_play_fight.js `release` | |
| r126 §3 | App: a fist on fatigue can knock down and does not stagger; health lost to a spell does neither; a hit animation or a creature's swing does not stop a stagger | H | 92_wg_combat.js `resolve`, `arrowLands`, `statChange` | |
| r126 §4 | App: a swing and a block cost the whole weapon weight; the game takes weight x swing, none on a miss | H | 92_wg_combat.js `swingCost`, `resolve` | |
| r126 §6 | App: weapon wear counts the critical strike and the resistance; a creature hit loses at least 1; a fist on a downed target trains only above 1 after its 0.1 | H | 92_wg_combat.js `resolve`, `damage` | L |
| r128 §1 | App: an NPC's or creature's bolt hits whoever stands in its way; in the game it flies past anyone not in its enemy list (but a script's named target) | H | 73_wg_scripts.js `boltsFrame` | |
| r128 §2 | App: Bound items take off only a weapon or the same armor slot (no shield, torch, two-handed weapon or tool), put all back without a look at the slot (two weapons on), and set no weapon stance | H | 92_wg_combat.js `wearBound`, `endBound` | |
| r128 §3-5 | App: a Command leaves a fight with others going; the save against a caster short of magicka is divided by its chance; Soultrap runs without a soul gem; a mixed spell's later areas go off at the land | H | 93_wg_magic.js `land`, 92_wg_combat.js `resistRoll`, `area` | L |
| r127 §1 | App: arrows and thrown weapons pass through walls, objects and interior floors; the game ends them there and an on-strike enchantment goes off | H | 92_wg_combat.js `arrowsFrame` | H |
| r127 §2 | App: a fight goes on over any distance (the game ends it past 4000), and the attackable test is not asked in it: no flight from a player that cannot be reached; `targetAttackable` lacks the swimmer's and the flyer's water tests | H | 73_wg_scripts.js `retarget`, `actorStep`, `targetAttackable` | |
| r127 §4 | App: biped creatures never sidestep; an arrow's spell goes off before its blow; a shot flies 32768 instead of the view distance (at least 4912) | H | 92_wg_combat.js `strafe`, `arrowLands`, `arrowsFrame` | L |
| r123 §1 | App: creatures with FLAG 0x4 (Weapon and Shield) never fight with the weapon they carry; an unarmed Biped one should fight hand to hand | H | commands.rs `actor_gear`, 92_wg_combat.js `weaponPick`, `stance`, `pickSwing` | H |
| r123 §2 | App: an actor left with its fists runs while its own summon is out | H | 77_wg_ai.js `fleeWins`, 92_wg_combat.js `decide` | |
| r124 §1 | App: an attack spell its target already has on it is left out; the app tests the caster and recasts it | H | 92_wg_combat.js `spellPick` | H |
| r124 §2 | App: with no armor worn the rating is the bare skin's (inventory, AI weapon score) but blows are not reduced, Shield effect or not; the app has the Shield effect alone for both | H | 92_wg_combat.js `armorRating` | |
| r40_combat 2.4; r58_open 17 | Needs a run (r117 §6): with the 3 s re-decision pulse, how often do the mode-specific buffs (Levitate, Sanctuary, Shield, Chameleon, Invisibility) actually fire? | M | 92_wg_combat.js pulse |  |
| r39_backlog U7 | Book text bytes 0x80-0xFF: valid only if the CRT's isalnum accepts them (locale dependent) | unresolved | verify.rs:795 |  |
| parity 2027-01-01 | Friendly fire (0x556ed0): when does the gate reset the hit count? | open | 73_wg_scripts.js `struck` |  |

## Crime, guards and stealth ([crime_and_stealth.md](crime_and_stealth.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r74_todo_guesses §3; r89_play_guesses §4 | Line of sight (settled: both faces block, land every 128 units; the app's step is 64). Left: combat's ranged heights (0.7 / 0.05 of height, not given to `los` yet) | M | `73_wg_scripts.js` `los`, `headOf`, `landIn` | |
| r50_stealth §4 | That no path other than the ordinary combat flee makes a witness run from a crime | M | | |
| r52_dialogue §7.1 | The vanilla wording and INFO ids of the guard's arrest greeting and its Choice lines (the load order read had mods over some guard lines) | M | `95_wg_play_talk.js` | |

## Magic ([magic.md](magic.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r125 §1 | App: Restore and Damage Attribute and Skill (74, 22, 78, 26), Burden and Feather (7, 8) from a spell, potion, ingredient, trap or enchantment do nothing (Burden and Feather land from a script's Cast and as constant effects) | H | 92_wg_combat.js `effects` | H |
| r125 §2 | App: Sound (48) does not lower the cast chance | H | 92_wg_combat.js `castChance` | |
| r125 §3 | App: a Detect potion shows no marks; `drink` and `eat` do not fill the list the map reads | H | 92_wg_combat.js `drink`, 95_wg_play_items.js `eat` | |
| r125 §1 | App: Telekinesis (59) does not lengthen the reach | H | 95_wg_play.js `reach` | L |
| r109 §7 | App: Fortify Maximum Magicka (84) from a spell, potion or worn enchantment does nothing; the game raises the maximum by 0.1 x magnitude x Intelligence while it lasts | H | 92_wg_combat.js `effects`, 95_wg_play_fight.js `constants` | |
| r30 §1; r124 §3 | App: a script Cast goes off at once; the game waits for the release key of the cast animation, and a caster dead or dying before it ends the spell | H | 73_wg_scripts.js Cast | L |
| parity 2027-01-01 | Drain and Fortify Health, Magicka, Fatigue from a spell: the maximum and current, or current only (magic.md 8.1 against 0x519850)? | open | 92_wg_combat.js `onceOn` |  |

## The player: movement, cameras, skills and character creation ([player_and_progress.md](player_and_progress.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r50_play_research §4 | Nothing beyond the `player` record's shirt, pants and shoes is added at the start; the release fee is a dialogue result | M | | |

## Items, services and leveled lists ([items_services_and_lists.md](items_services_and_lists.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r30 §5; r72_guesses_and_rows §3 | App: torch only at night outdoors from 20:00 to 6:00 with the dusk ramp (10, 30, 50, 70, 90%, a step each 0.06 hour), an interior torch when the cell's ambient sum is under 0.8 at any hour and sleeping is allowed there, and the first light in inventory order (any light, unpatched) | H | viewcore/src/npc.rs `choose_kit` | |
| r109 §1, §2; r119 §2 | App: a two-hander, bow or crossbow takes the shield off (the game keeps it worn: it counts for armor but cannot block); a second ring always goes on; a bracer is rated against a gauntlet; the record's order is walked, not the sorted one (boots beat shoes, gauntlets beat gloves and bracers, a weapon tie to the lowest type) | H | commands.rs `auto_equip`, npc.rs `choose_kit`, 95_wg_play_menus.js `displaced`, 92_wg_combat.js `gear.shield` | H |
| r119 §4 | App: the inventory joins copies that are alike into one row, and all copies of a scripted item; the game has a tile for each | H | 95_wg_play_menus.js `WgCopies.list` | L |
| r109 §3 | A leveled creature list that is disabled when its cell loads spawns at once (H in the code): seen in the game? App: it waits until enabled | M | 95_wg_play_spawn.js `lists` | |
| r73_reading_list §2.5; r90_magic_and_player §1 | Enchanting a worn item (settled: worn things are offered with the worn mark, the very copy goes with its data, and the game takes nothing off; done in `enchantable`, `makeEnchantment`: by default the worn entry stays with nothing carried behind it, `WgCopies.leaveWorn`; Options > Wraithguard "Enchanting takes a worn piece off" is Play's fix). Left: what the game does with the worn entry left on the freed copy (the figure, the armor rating, the weapon in hand and their condition, a copy still carried, what takes it off, a save written then; 0x4958b0, 0x4a0fd0, 0x5d46b0, 0x4998e0) (TODO.md "Enchanting a worn item") | M | 95_wg_play_craft.js `makeEnchantment`; 95_wg_play_menus.js `WgCopies.wornGone`; 95_wg_play_save.js `essGone` | L |
| parity 2027-01-01 | Travel price (0x619170): barter before or after multiplying by the followers? Play's listed price and charge differ in order | open | 95_wg_play_services.js `fare` |  |

## Animation and NIF models ([animation_and_nif.md](animation_and_nif.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r19 §5; r24 §4 | Do any per-class NIF block loaders compare against a version loaded from the stream (the immediate-compare scan cannot see that)? | M-H | gardenfell-nif | L |
| r26 §1 | A bare-shape root (no NiNode): does its own transform apply under the wrapper node? | L | viewcore nif.rs `node_trafo` | L |
| r28 §2 | NiSortAdjustNode SUBSORT: is the node's sub-accumulator (+0xb4) the same alpha accumulator class? | M | 06_gl.js sort groups | L |
| r28 §2; r27 §1 | The geometry's DisplayInternal "register, else render" (inferred from both ends, not read). | M-H | | |
| r45_classes §1.2 | Vtable slot 1 (+0x04) role: type query? | L | | |
| r24 §3a | Sequence activation: is the root's controller parked in the manager (+0x2c) so its translation is not applied, and the root motion read separately? | M | | |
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
| r77_open_rows §7 | Rain and snow have no depth test and are drawn after everything solid: do they show over nearer walls and roofs in the game (look at it)? (5.0.11 draws them so, the old look behind a switch) | M | 44_wg_precip.js `depthAsGame` | L |
| r23 §4 | The pixel-shader "NVWater" water path | unread | 26_water.js | L |
| r26 §4 | A shape with no vertex colours in its data under a NiVertexColorProperty (expected: nothing to use) | open |  | L |
| parity 2027-01-01 | Secunda's fade angles (0x43ce50): Play takes Masser's. What are the game's? | open | 25_sky.js `moonParams` |  |
| parity 2027-01-01 | Moon update (0x444e20): which frame does the arc start from? | open | 25_sky.js `moons` |  |

## Menus, HUD, load screens and videos ([ui_menus_and_video.md](ui_menus_and_video.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r50_play_research §2.2, §"Unread (topic 2)" | How the splash looks on non-4:3 screens (full-screen quad, stretched; a widescreen patch could change it) | unread | 95_wg_play.js load screen | L |
| r58_menus §7 | Which pictures the frame and scroll NIFs name (taken from the texture names) | M | | |
| r73_reading_list §5.2; r122 §2 | The console's tcl and tm (settled but for these): whether the player's pace under tcl takes the sneak pace and the 0.75 back and side factors (0x543a40); whether the notify messages and the console itself hide under tm (0x583e24) (TODO.md "Play's console") | M | 95_wg_play_options.js `collision`, `toggleMenus` | L |

## Sound ([sound.md](sound.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r129 §1 | App: taking, wearing, dropping and moving an item is silent; the game plays `Item <kind> Up` or `Down` (0x411050) | H | 95_wg_play_menus.js `take`, `equip`, `drop`, `move` | |
| r129 §2 | App: no near-water loop (0x48a560: a grid of land heights outdoors, the height over the water indoors, 0.9 and pitch 0.3 under water in the retail ini); the weather loops keep their pitch under water | H | 63_wg_sound.js `worldSound` | |
| r129 §3 | App: no MW_Death.mp3 when the player dies (0x56a120) | H | 95_wg_play_fight.js `died` | |
| r130 §1b, r92 §4 | App: `face_marks` reads "talk start" and not the stock heads' "Talk: Start" (all four keys have the colon), so mouths never move and a blink runs through the talk morph | H | gardenfell-nif nif.rs `face_marks` | |
| r130 §1 | App: corpses blink; the game sets the head's morph clock once at death: r = rand % 100, odd: Talk Stop - r/100 x Talk Start, even: Blink Stop - r/100 x Blink Start (0x470700) | H | 18_cellpreview.js `WgBlink.time` | |
| r130 §2 | App: a follower of the player does not ease its animation rate (`leadOf` has no player), and a werewolf's run lacks the x fWereWolfRunMult rate (no caller passes `werewolfRun`) | H | 77_wg_ai.js `leadOf`, 95_wg_play_body.js `pose` | |
| r131 §1 | App: archers and casters do not run backward from a foe who can reach them (0x549a40: R is the target's attack reach, under 1000, the foe nearer than it) | H | 92_wg_combat.js `step` | |
| r131 §2 | App: the sidestep's test is the target's reach, not the fighter's own, and it runs during the approach too (0x549bac); Biped creatures sidestep | H | 92_wg_combat.js `strafe` | |
| r131 §3 | App: a fighter once running runs on until the bodies are 64 apart (0x549940); the app walks the last stretch and stops at its reach | H | 92_wg_combat.js `step` | |
| r131 §4 | App: a Target spell or summon mode ends in each step while a summon of its own is out, a Target spell also with the target deep under water; the choice is made again at once (0x539410) | H | 92_wg_combat.js `step` | |
| r132 §2 | App: an escort waits when the one it leads is over 384 behind, goes on under 192, and never runs (0x534b40); the app runs ahead | H | 73_wg_scripts.js `actorStep` escort | |
| r132 §1 | App: a follower stops at D + 128, runs over D + 384, D its place in the group x 128, along the leader's trail (0x535b30) | H | 73_wg_scripts.js `actorStep` follow | |
| r132 §3 | App: a package's hours are GameHour now less GameHour at its start, without the day; a rest and TimeScale count, midnight stops it (0x536030) | H | 73_wg_scripts.js `ai`, `actorStep` | |
| r132 §4 | App: the player's blow and Touch have no vertical limit (0x554f20: sines against 60) | H | 95_wg_play_fight.js `aimed` | |
| r113 §2 | Needs a run (r117 §6): hardware 3D sound: is a sound past its maximum distance silent on every card (creation flag 0x20000)? | M | 73_wg_scripts.js `playAt` | L |

## The Construction Set's editor tools ([cs_editor.md](cs_editor.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r24 §1b; r121 §7 | Is there any limit on the number of packages or travel destinations in the CS? What does the reset byte OK sets do? | open | 53_wg_record_forms.js `WgForms.AI` | L |
| r21 §2; r121 §7 | Enchanting and Alchemy OK handlers: any silent return on zero effects (Spell has none)? The ENCH and ALCH record loaders are not traced | M / M-L | verify.rs "no magic effects" | L |
| r25 §R25-7; r23 §5; r13 | Landscape brush: radius x 128, falloff, 640-unit fade, 5080 skip and Land Mult x 4.0 read in part; vertex-colour and texture strokes not read; the first stroke (r23 reads DATA 9, no VCLR, no VTEX; r25 still calls it unanswered) | M | 67_wg_land.js; 72_wg_landbrush.js; places.rs `flat_land` | L |
| r42_cs §"Filter (M)", §7 | No text filter box in the 1.2 Object Window (inferred from the proc having no edit-control handling) | M | 50_wg_editor_objects.js | |
| r49_cs_compare §4.1 | Dialogue Name Conflicts: the id lookup's case rule; Cells with Bad Land: exact float compare and only land with the height-data flag | M | | |
| r49_cs_compare §2 | Do any of the 77 re-laid-out templates interact with code that sizes child windows from the template (the report procs do not) | M | none | L |

## The Morrowind Code Patch ([code_patch.md](code_patch.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r40_mcp_a A | Fix 141: the per-function token widths other than Random's (Random's settled by r74) | M | `check.rs` `game_bugs` | |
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

<!-- parity:begin -->
## From the parity ledger

Every `guess` row that nothing above names by address. Written by
`python3 tools/parity.py --sync`; edit the ledger, not this block.

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| parity `0x40be50` dialogue_and_journal §11; r66_books §1 | NextPCRank at the top: the notes say the ninth stays, Play clamps at index 9 | open | viewer-shell/ui/src/95_wg_play_talk.js:356 |  |
| parity `0x43d5f0` r120 §5 | the app side not looked up | open |  |  |
| parity `0x444250` r120 §5 | the app side not compared | open | viewer-shell/ui/src/25_sky.js |  |
| parity `0x4a7ea0` r121 §9 | no guard on 0 or less; the app side not compared | open |  |  |
| parity `0x4a7ec0` r121 §9 | no guard on 0 or less; the app side not compared | open |  |  |
| parity `0x4aa7b0` r122 §7 | no check for a spell sharing an object id | open | viewer-shell/editcore/src/verify.rs:166 |  |
| parity `0x4e25e0` r118 §5 | the last loaded spelling; the app side not looked up | open |  |  |
| parity `0x4f0ea0` r124 §5 | the app side not compared | open |  |  |
| parity `0x5239c0` r122 §2 | clamp tries; the app places at once | open | viewer-shell/ui/src/73_wg_scripts.js:1838 |  |
| parity `0x541c30` r124 §3 | the script Cast has no delay in Play | open |  |  |
| parity `0x459a10` r122 §8 | each picture twice; the app side not compared | open |  |  |
| parity `0x6d0c90` r123 §5 | the app side not compared | open |  |  |
| parity `0x6d19a0` r123 §5 | the app side not compared | open |  |  |
| parity `0x40e8a0` r124 §5 | the app side not compared | open |  |  |
<!-- parity:end -->
