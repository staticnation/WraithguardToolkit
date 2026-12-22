# Open items across the cs-ghidra notes

Swept 2026-12-21: r1 to r51, q1 to q7, the TODO's open questions and the app's "not read" comments. Columns:
the note and section, the question, its confidence when noted (H/M/L; "open" or "unread" = never read), the later
note that settled it (empty = still open), what in the app depends on it, and priority by app impact. `r52_followups.md`
holds the answers read in this pass; `r52_anim.md`, `r52_cs.md`, `r52_dialogue.md` and `r52_magic.md` the other r52 passes'. `r52_misc.md` answers the remaining game-side rows from MWSE, OpenMW and UESP (its "For OPEN.md" section says what
fills each Settled by column; to confirm in Ghidra), and `r52_rest_level.md` covers rest, wait, skill gain and level-up (read in Morrowind.exe, R53).
`r58_open.md` (R58) answers more of the game rows, all from the exe. `.js` files are in `viewer-shell/ui/src`. CS editor items are listed only.

**Applied in the app (2026-12-21, CHANGELOG 5.0.10):** worn constant enchantments, StopCombat, Lock and Open (the
lock rules; Open's trespass waits on ownership data), Invisibility ending (the actions the Preview has), RaiseRank and
LowerRank (Script Edit info), the third-person camera (distance, no zoom, collision, FOV; the pivot height is still open),
the reference speed, the weapon rate and speed scale (on the legs), head easing and how the head takes its angles, the AI
tick (already per frame), SkipAnim (pool actors), Calm, Frenzy, Demoralize, Rally, Turn Undead, Remove Curse, the jump's
fatigue (Play; Acrobatics uses not counted), Slow Fall, the moons' phases and fades, DaysPassed, Storm Threshold and
Transition Delta defaults, the wind's walk, the thunder flash, the blizzard, the leveled list drops and the dropped
mesh's model. Not yet: the weather loop sound weighting (computed, not played), snow, Cloud Speed, the Count column,
the text tables, Soultrap and Sun Damage. Rows below keep their questions; this list says what the code now follows.

## Combat and AI

| Note | Question | Conf. | Settled by | App | Pri. |
|---|---|---|---|---|---|
| r39_settle 8 / r40_combat 1.2 | Are an NPC's worn constant enchantments on before its first fight? The two notes disagree | contradicted | r52_followups 1 (H) | 92_wg_combat.js `resist`, `enchApply` | H |
| r38 StopCombat; r39_backlog U8 | Does StopCombat 0x5564f0 end every actor's fight? | M | r40_combat 4.4, r52_followups 2 (H) | 73_wg_scripts.js `stopcombat` | H |
| r10 4; TODO "Scripts in the scene" | Critical strike on an unaware target, difficulty scaling, paralyzed target's fist damage | H | r39_settle 7, r52_misc 1 (H, R53; app TODO) | 92_wg_combat.js header, blow damage | M |
| r40 0 (TODO Arena) | Bound armor's rating: what a bound piece adds | H | r52_misc 2 (H, R53) | 92_wg_combat.js `boundPick`, armor rating | M |
| TODO Code Patch switches; r39_spells 5 | How often a voice line is picked (0x528f80; fix 119) | H | r52_dialogue 4 (H); Hello gates: r58_open 9 (H) | 77_wg_ai.js Hello voice | M |
| TODO Code Patch switches | Fix 24: the unit of the potion gap clock | H | r58_open 1 (H: seconds simulated, rounded; app TODO) | 92_wg_combat.js `POTION_GAP` | M |
| r42_fight 1.4 rule 4; 1.1 | The player float in rule 4; the +0xac scan offset | H | r58_open 17 (H) | 77_wg_ai.js look | L |
| r47_review "Still needing research" | Arrest start sets actor flag bit 20?; group alert values 0..3 mapped to start-combat reasons | H | r58_open 17 (H) | 77_wg_ai.js arrest | L |
| r47_review; r48_crimes | Actor flag bit 27 (unaware) and +0xC0 persisted AI state writers | H | r39_down 3 (bit 27 writers, M-H); r58_open 15, 17 (H) | 77_wg_ai.js | L |
| r47_review 5 / r42_fight 4 | Which object owns the timer set built at 0x53a200 | H | r58_open 17 (H: none, a global list) | none | L |
| r40_combat Q1, Q2 | Slot of Drain/Damage Attribute; writer of the global re-decide byte | H | r58_open 17 (H) | 92_wg_combat.js pulse | L |
| r39_wear 5 | Equip clip playback rate; ranged wear; per-frame AI cadence; instant heading snap | H | r52_anim 3-4 (rate, cadence, H); heading snap r58_open 17 (H); ranged wear r58_open 23 (H) | 92_wg_combat.js | L |
| r39_ranged 7 | Arrow lead inputs (+0x12c, speed +0x64); water contact of projectiles; ammo weight in fatigue | H | r47_review (+0x64, +0x12c named, H); water r58_open 16 (H; in the Preview, `meetsWater`), ammo weight 17 (H); lead r58_open 23 (H) | 92_wg_combat.js bows | L |
| r50_stealth 6 | How often the combat target choice asks for the sneak roll | H | r52_misc 4 (H, R53: every frame) | 92_wg_combat.js target choice | M |
| r48_crimes 1.3 | The arithmetic of the reach test for crime witnesses (outdoors) | M | r50_stealth (canReachPosition, H) | 77_wg_ai.js crimes | L |
| r48_guards 3 | Values of `aiAfterCombatEnds` (0..4); the arrest dialogue's choices | H | r52_dialogue 7 (choices); aiAfterCombatEnds r58_open 15 (H; in the Preview, `backToPost`) | 95_wg_play.js P2 | L |
| r16 1a; U5 | Faction-rank arithmetic in disposition; a record with no NPDT | M/L |  | 77_wg_ai.js disposition (term not used) | L |
| r9 4 | Head tracking range in exteriors (400 assumed) | H | r27/r36 GMSTs; r58_open 23 (H) | 77_wg_ai.js | L |
| r8 | Wander movement: pathgrid node choice vs direct run; flee special cases for guards | H | r42_fight, r48_guards; r58_open 10 (H: any node of the cell, stops at the distance; in the Preview, `wanderPoint`) | 77_wg_ai.js | L |
| r47_review "Still needing" | A path grid with no nodes crashes the unpatched game in flee and wander | M (MWSE patch) |  | 77_wg_ai.js (skip) | L |

## Magic

| Note | Question | Conf. | Settled by | App | Pri. |
|---|---|---|---|---|---|
| r45_magic 8.4 | Lock and Open: the lock level test, the trap, what each needs | partial | r52_followups 3 (H) | 93_wg_magic.js, 73_wg_scripts.js `lock` | H |
| r45_magic 8.2 | Calm, Frenzy, Demoralize, Rally: what they write (Fight, Flee) and their sign | M | r52_magic (H) | 93_wg_magic.js, 77_wg_ai.js | H |
| r45_magic 8.3 | Turn Undead, Soultrap, Corprus, Vampirism, Sun Damage, Stunted Magicka, Extra Spell handlers | H | r52_magic (H); r52_misc 5 (H, R53) | 93_wg_magic.js | M |
| r45_magic row 100; TODO | Remove Curse's chance (taken as the magnitude) | M | r52_magic (H) | 93_wg_magic.js | M |
| 93_wg_magic.js:28; TODO | Invisibility ending on the actor's own action | unread | r52_followups 4 (H) | 93_wg_magic.js `alpha` | H |
| 93_wg_magic.js:98 | Chameleon's low-magnitude alpha ladder | H | r58_open 7 (H; app TODO) | 93_wg_magic.js `alpha` (not drawn) | L |
| TODO; 93_wg_magic.js:165 | Where a summon appears | H | r46_todo (PlaceAtMe position); r58_open 2 (H: 132.6 ahead, four sides, on the ground; in the Preview, `placeBy`) | 93_wg_magic.js summons | M |
| r45_magic 8.1; TODO | Light radius and Night Eye | partial | r46_todo 6, r52_magic (H) | 93_wg_magic.js | L |
| r30 | Abilities, diseases, curses cast by script never time out; harmful cast starts hostility; Power cooldown; Reflect | H | r40_combat (hostility gate); r58_open 3, 5 (Reflect, no timeout, H; app TODO); Power cooldown r54 | 73_wg_scripts.js Cast | L |
| r31 | What an earlier cast does on a resisted recast; is the applied magnitude truncated? | H | r48_harmful 2 (resist slots int; cast magnitude float); r58_open 4 (H: it ends; in the Preview, `recast`) | 73_wg_scripts.js `spell_effects` | L |
| r30 | Area on Self effects | H | r58_open 6 (H: none) | 73_wg_scripts.js `areaActors` | L |
| r39_spells 5 | Sound accumulator sign; failure sound's school; Touch landing +0x364; heal clamp | M | r45_magic 48 (Sound, H); r58_open 24 (school, Touch, H; app TODO); heal clamp open | 92_wg_combat.js | L |
| r37 1 | Script Cast bolt: speed index, no gravity; water | H | r39_settle a (H speed); r58_open 16, 24 (H: no gravity) | 73_wg_scripts.js bolt | L |

## Scripts

| Note | Question | Conf. | Settled by | App | Pri. |
|---|---|---|---|---|---|
| r37 1; r39_settle g; TODO Ghidra notes | Is RaiseRank / LowerRank saved in the unpatched game? | M | r52_followups 5 (H) | 73_wg_scripts.js; editcore mwscript/check.rs warning | H |
| r45_magic; TODO Magic | Levitate refused while DisableLevitation is on; DisableTeleporting and friends | H | r45_magic rows 10, 60-63, r43_script, r52_misc 6 (H, R53); whether the switches are saved: open | 73_wg_scripts.js, 93_wg_magic.js | M |
| r32 "Open" | StopSound and SayDone scope; GetAngle on an actor; MoveWorld Z (fixes 95, 143, 175) | unread | r46_todo (SayDone); r58_open 25 (StopSound, H) | 73_wg_scripts.js | M |
| r15 4; r12 rows 33, 35 | Negative AddItem; Enable/Disable persistence | open | r22 (H/M) | 73_wg_scripts.js | L |
| r12 row 28 | GetSecondsPassed in menus | M | r22 (H) | 73_wg_scripts.js | L |
| r43_script 5; TODO F-03..F-05 | SkipAnim: the one look at 0x540f1e | unread | r52_anim 6 (H) | 73_wg_scripts.js `skipanim` | M |
| r43_script; r47_review | CenterOnCell / CenterOnExterior (not in MWSE's list) | H | r58_open 18 (H) | none (console) | L |
| r37 2; r39_settle l | Game compiler: tag letters, Random under 256 in a condition loses the line | H | r58_open 30 (H for conditions; `set` M; app TODO) | editcore mwscript/check.rs | L |
| r32 30 | Where the unpatched game loses a script's value (r32 row) | H | r33, r40_mcp_a (H) | 73_wg_scripts.js, check.rs info | L |
| r7 | GetFactionReaction in an expression | M | r43_script (opcode table) | editcore mwscript | L |
| r10 1-4; r11 "Notes" | `ref->` lookup scope; `if (player->` | M | r15, r22 (H) | check.rs | L |
| r41/r43 ForceSneak | Nothing sets sneak; ForceSneak not run | n/a (app gap) | r47_mwse_ida (MACH+0x565..8) | 77_wg_ai.js | L |

## Animation

| Note | Question | Conf. | Settled by | App | Pri. |
|---|---|---|---|---|---|
| TODO Animation; r44_anim Open; r47_mwse_ida 1 | calcRootMovement 0x46fd80: which two text keys give a group's reference speed; the run branch | M/L | r52_anim 1 (H) | 78_wg_animblend.js, 77_wg_ai.js `playRate` | H |
| TODO; r47_mwse_ida 1 | Writers of anim+0x4dc (weapon rate) and controller+0x34 (speed scale) | L | r52_anim 2-3 (H) | 77_wg_ai.js:1268, 92_wg_combat.js | H |
| TODO; r47_mwse_ida 4 | Head tracking easing in proceduralAnimation 0x46e970: which axis takes 0.75/0.25 | L-M | r52_anim 5 (H) | 77_wg_ai.js `EASE` | H |
| r9 4; 77_wg_ai.js:756 | How the head bone takes the two sines | unread | r52_followups 7 (H) | 77_wg_ai.js | M |
| r29; r28 5; TODO Ghidra notes | Torch and Shield on the Special slot; drawn only with the off hand free | H | r39_backlog S10, r52_misc 8 (H, R53) | viewcore/src/anim.rs, npc.rs | M |
| r44_anim 1b; TODO Idles | The AI tick rate; IdleSneak, IdleStorm, voice idle odds | M/L | r52_anim 4 (H) | 77_wg_ai.js `chooseIdle` | L |
| r44_anim 1g; r47_review | Lipsync and blink fields | contradicted | r48_harmful 3 (H) | 18_cellpreview.js `WgBlink` | L |
| r44_anim 109 | Blink keys from the head mesh | app work | r47_mwse_ida 3, r48_harmful 3 | 18_cellpreview.js `WgBlink` | L |
| r6 16; r9 | Walk speed from the animation (old claim) | M | r44_anim, r47_mwse_ida 1 | 77_wg_ai.js | L |
| r19 1c-1d | Sequence blending internals (0x710230) | H | r58_open 26 (H: never used) | viewcore anim | L |
| TODO Creature; r19 | Per-class block loaders, skinning, creature-vs-base group fallback | unread | r45_classes (loader addresses) | viewcore, gardenfell-nif | L |

## Cells and land

| Note | Question | Conf. | Settled by | App | Pri. |
|---|---|---|---|---|---|
| r50_ui; TODO Play mode | Locks set by plugins, door sounds (load doors), crosshair, compass | app work | r50_ui 3 (crosshair, M); r52_misc 9 (locks and doors H, R53; compass M) | 95_wg_play.js | M |
| r44_cells 140 | Unread helpers (respawn test 0x4e28f0 and four more) | M/L | r58_open 13 (0x4e28f0, H); the rest named by Astra: two reference searches, moved reference, cell at a position, cell borders | 18_cellpreview.js | L |
| r44_cells; TODO Cells | Which ring-mask bit is which corner | H | r58_open 29 (H) | none | L |
| r13 2.3 | The game's own ground-height query for actor placement | M | r39_backlog S3, r50_ui 6 (slope clamp) | 71_wg_walk.js | L |
| r13; r23; r25 21 | First brush stroke: what LAND the CS makes (CS side) | M |  | 72_wg_landbrush.js | L (CS) |
| r4; r5 | Moved-reference end position; duplicate copy case | M-H/M | r41_cs, r44_cells | editcore build.rs | L |
| r16; U10 | Water test in footsteps 0x529540; swim footstep ids | H | r58_open 27 (H; app TODO) | 71_wg_walk.js, 91_wg_animsound.js | L |
| r45_ltex; TODO | Count of Tribunal/Bloodmoon tiles that change (data, not Ghidra) | M | needs the masters | gardenfell LTEX | L |

## Sky and weather

| Note | Question | Conf. | Settled by | App | Pri. |
|---|---|---|---|---|---|
| r43_sky 3; TODO Sky | Moon arc operands; third (daylight) alpha term; phase texture order | H | r52_sky 1 (H) | 25_sky.js:593 | M |
| r43_sky; TODO Sky | Storm Threshold and Transition Delta code defaults; DaysPassed at a new game | H | r52_sky 2, 6 (H) | 25_sky.js:456, 523, 575 | M |
| r43_sky 4; TODO | Rain wind jitter; what the thunder flash lights; loop sound weighting | H | r52_sky 3-5 (H) | 25_sky.js, 43_wg_rain.js | M |
| r43_sky; TODO; r47_mwse_ida 6 | Snow 0x4502a0, Blizzard 0x451380 updates; Cloud Speed arithmetic | H | r52_sky 7-9 (H) | 44_wg_precip.js, 25_sky.js | M |
| r23 3; r39_backlog U2; r20 | Sun light direction (x,75,-100) | H | r52_misc 13 (H, R53; app TODO) | 25_sky.js `sunDir` | M |
| r20 rank 4-6; r23 | Sun Disc Sunset Color blend; fog depth to distance; water plane colour | L/M | r23 (fog, water partly); sun disc r58_open 20 (H) | 25_sky.js, 26_water.js | L |
| r27 3 | Glare angle: camera heading vs view direction; occlusion ray and land | H | r58_open 20, 23 (H: the camera's full view direction; land and objects hide it) | 25_sky.js glare | L |

## Dialogue

| Note | Question | Conf. | Settled by | App | Pri. |
|---|---|---|---|---|---|
| r14 33, 49 | The "all other states" greeting list; "list in load order" append | M |  | 52_wg_dialogue_views.js | L |
| r8; TODO AI | Hello voice INFO conditions and player factions (app gap) | n/a |  | 77_wg_ai.js | L |
| r43_script Journal / ForceGreeting | ForceGreeting's pick conditions | H | r58_open 18 (H) | 73_wg_scripts.js | L |
| r48_guards 3 | Arrest dialogue choices (pay, jail, resist) | unread | r52_dialogue 7 | 95_wg_play.js P2 | M |

## Player

| Note | Question | Conf. | Settled by | App | Pri. |
|---|---|---|---|---|---|
| r50_ui; 95_wg_play.js:575; TODO Play | Third-person camera distance, zoom and collision | H | r52_followups 6 (H); pivot height r58_open 8 (H) | 95_wg_play.js `third` | H |
| r16 5b; TODO Magic | Jump fatigue cost (0x527a60) and skill use | L | r52_magic (H) | 95_wg_play.js, 71_wg_walk.js, fatigue bar | H |
| TODO Magic (Slow Fall); 71_wg_walk.js:140 | Slow Fall past 200: sign of gravity | unread | r52_magic (H) | 71_wg_walk.js jump | M |
| r16 5c | Backward walking 0.75, strafe | M-L | r39_backlog S1 (H); 71_wg_walk.js:18 comment stale | 71_wg_walk.js | L |
| r16 5a; r47 7 | Jump split 0.707 and gravity | M | r39_backlog S2, S3 (H); 71_wg_walk.js:127 comment stale | 71_wg_walk.js | L |
| r45_magic 4 | Airborne flag bits 0x1000 / 0x4000; which move vectors are sideways | M | r39_backlog S1; bits: 0x1000 jumping, 0x4000 falling (Astra) | 71_wg_walk.js | L |
| r50_ui 1, 2, 5 | Mouse sensitivity units; rebound keys from registry; MenuStates numbers; HUD corner | L/M | r50_ui 5 (keys, H); r52_misc 10 (sensitivity H, R53); MenuStates and HUD corner open | 95_wg_play.js | M |
| r50_play 1 | Bink sound path; "state after" flag; retail INI Movies and PreLoad | M | sound r58_open 21 (M); volume and INI r58_open 31 (H) | viewer-shell/bink, Play videos | M |
| r50_play 2 | saveGame2 splash; loading message texts; non-4:3 splash | unread | saveGame2 r58_open 21 (H) | 95_wg_play.js load screen | L |
| r50_play 3-4 | Race/birthsign list filters and sort; recompute on stat review; custom class guards; magicka multiplier base; new game global reset; release fee dialogue | H | r52_misc 12 (H, R53: lists, guards, magicka multiplier); release fee is dialogue; review recompute r58_open 19 (H) | 95_wg_play.js chargen (P2) | M |
| r9 1; r16 | Encumbrance divisor (race weight) | M-L | r16 3 (H) | 77_wg_ai.js | L |

## UI

| Note | Question | Conf. | Settled by | App | Pri. |
|---|---|---|---|---|---|
| r50_ui 2-3 | Notification timer durations; activate tooltip rows per item type | H | r52_misc 11 (timers H, R53; tooltip rows M) | 95_wg_play.js HUD | M |
| r50_ui 2 | Fill bar corner anchor value (0x5f57b0) | H | r58_open 21 (H: a click handler, not an anchor) | 95_wg_play.js bars | L |
| r46_tables | UI element id stubs (named; no behavior open) | done | r46_tables | none | L |

## CS editor (listed only; another agent researches these)

| Note | Question | Conf. | Settled by | App | Pri. |
|---|---|---|---|---|---|
| q2_q7 2; r2; r17 | NPC dialog level/attribute clamps; new-NPC defaults | M |  | 53_wg_record_forms.js | M |
| q4_q5 4; r1 | Compiler id checks (sound, region, spell) | open |  | check.rs | M |
| r2 5 | Which reference counts as first for an NPC placed twice | M |  | places.rs | L |
| r2 8-10; r3 | Preferences defaults; render FOV; Fix invalid points; duplicate reference pick; Use Report | M/not found | r39_backlog S13 (FOV, H); r42_cs 1 (Use Info) | Editor | L |
| r21 | Enchanting / Alchemy dialogs on zero effects; rank clamp | M |  | verify.rs | L |
| r25; r26 6 | "D" mark column; "Drop to ground" (F); record form layout | open |  | 50_wg_editor_move.js | L |
| r25-8, r25-7 | Path grid u16 point count corruption; first brush stroke strokes | M |  | 54_wg_pathgrid_edit.js | L |
| r40_cs 2; TODO | Loaders not named (object window, cell view, Land, PGRD, Creature, Region, Birthsign) | open | r41_cs, r45_classes, r46_classes | none | L |
| r41_cs 2-4; PLAN 13 | Who calls setDisabled from a dialog; CELL header flags written; re-save reference filter | M | r49_cs_compare | editcore build.rs | M |
| r42_cs; TODO Object Window | Leveled list drop rule, count/level; dropped mesh model; report list tests | M | r52_cs 1-2 (H); r49_cs_compare 4. r52_cs also corrects r42_cs: vtable +0x38 is the name, +0x48 the model | 50_wg_editor_objects.js | M |
| r42_cs 3; 5 | Render selection basics; VNML/VHGT on re-save | L/M |  | Editor | L |
| r40_cs 3; TODO text tables | Text table column order per type | answered | r59_text_tables (H) | Editor (File > Text tables) | M |
| r49_cs_compare | Dialog template sizes, icon 234, thunk targets | M | r52_cs 3 (icon 234, H); rest open | none | L |
| r57_names | Suspected mislabels in the CS (GetRTTI, monitor stubs, destructors) and the game (`bink_*`): rename? | H | r58_open 22 (H); renamed 2026-12-22 | none | L |

## Formats

| Note | Question | Conf. | Settled by | App | Pri. |
|---|---|---|---|---|---|
| r26 2; r39_backlog U6 | Detail map UV set to texture stage | H | r58_open 28 (H; app TODO) | gardenfell-nif, nif.rs | M |
| r26 4; U6 | NiVertexColorProperty default and unlit branch (mode 0) | H | r58_open 28 (H; REPLACE mode: app TODO) | 06_gl.js | M |
| r26 1; r25 f | Root node transform: replaced by the reference pose? (setter is a virtual call) | H | r58_open 29 (H: replaced) | viewcore nif.rs | L |
| r26 3 | NoSorter flag (bit 13) draw rule | H | r58_open 20 (H) | 06_gl.js:2362 | L |
| r19 2; TODO Meshes | NIF 4.0.0.0 blocks read as 4.0.0.2 (loaders not each read) | M-H | r45_classes (loader list) | gardenfell-nif | L |
| r19 1a-1b | Icon invalidation rule; CS preview resolver; mp3 rewrite scope | M | r24 | 52_wg_dialogue_views.js, sound | L |
| r24 | Which TryArchiveFirst branch stock Morrowind.bsa takes | H | r58_open 20 (H) | viewcore VFS | L |
| r37 4; r39_settle m | Depth test function in the render sort | H | r58_open 29 (H: less-or-equal) | 06_gl.js | L |
| r40_mcp_b/c | 66 Code Patch functions still inferred (menus, spellmaker) | M/L | r40_mcp_c (22 read) | 19_wg_codepatch.js (none of them) | L |
| r46_mwse; r47_ida_names; r51 | Name doubts: labels at 0x736xxx/0x745xxx, 0x4a6b70, 17 functions not created | L | r49_game_names, r51 | none (names) | L |
