# To do

Open work only. Done items go to `CHANGELOG.md`; what a finished item taught us goes beside its code, or in
`viewer-shell/gardenfell/VENDOR.md` for the vendored crates. Decisions open work depends on: `DECISIONS.md`.
Design notes that still guide open work: `viewer-shell/GLAM-PLAN.md`, `viewer-shell/TES3CMD-REWRITE.md`,
`viewer-shell/GARDENFELL.md`, `viewer-shell/DOM-API-PLAN.md`. What is waiting to be tried on Static's setup is
not kept here, unless it is the only way an item gets closed.

## Play mode

Where each part stands and what is open: `viewer-shell/PLAY_PLAN.md`, Static's answers in its section 2. `cs-ghidra/r50_*`, `r52_*`
and `cs-ghidra/archive/r58_menus.md` hold what the game does.

**The census agent's class menu** (Static 2026-12-27, `73_wg_scripts.js` `bindMissed`, `95_wg_play_menus.js` `unscripted`)
- Not confirmed on Static's load order: walking up to Socucius did nothing and Activate gave plain dialogue, so CharGenClassNPC
  was not taking the activation. With its instance bound the chain works (`play_activate_scripted`, a stand-in script); patch 79
  starts a missed reference and says in the Log why an activation was not taken. Run the census office again and read the
  Log's "bound late" or "is not running" line; run the test against the real CharGenClassNPC text.

**Not bodies, and objects not loaded** (stack 60+, `73_wg_scripts.js` `isBody`, `call`, `bindScene`)
- Guess: Static's invisible walls in character creation (2026-12-26) came from trigger activators kept in `WgScripts.actors`
  and stood as an actor's cylinder (`71_wg_walk.js` `actorAt`). Not confirmed with the load order: if walls remain, check the
  trigger meshes' collision (`gardenfell-nif` `nif.rs` collision walk: NC, MRK, hidden shapes) against the game's.
- Guess: an Enable or Disable of an id with no loaded reference acts on the first reference of that id found when a scene with
  it is bound. Read in Ghidra which reference the game binds `ref->` to when several are placed, and whether it is bound
  across unloaded cells at compile or at run time (script_runtime.md; OPEN.md "script interpreter").

**Player body** (`95_wg_play_body.js`, `cs-ghidra/archive/r62_first_person.md`)
- Both bodies play the fight's clips but have not been seen on the real install yet.
- The arrow on the bow, the camera's own sway with the first-person clip, a carried torch's light and flame, werewolf
  and vampire bodies, the shine of an enchantment.
- Inventory figure: a first version stands in the inventory with what it wears; left (`cs-ghidra/archive/r63_paper_doll.md`, how in
  its section 8): the game's pose, camera and light, a skeleton's own background shapes; and its test. (Drag on to wear is in:
  `letGo`'s 'figure'.)
- Inventory figure, click to take off (stack 76): in. Left: the game puts the item on the cursor with its Down sound
  (`ui_MenuInventory_clickCharacterImage` 0x5cb740); here it goes back into the pack and makes no sound, and hovering the
  figure shows no tooltip. The pick is worked on the CPU from the portrait's framing (`06_gl.js` `thumbPick`), not read
  from a second draw as the game does (`setupCharacterImageRT` 0x430130).
- The player has no head before the race menu has run, in the world and in the picture.

**Leveled spawns** (`cs-ghidra/archive/r65_leveled_spawns.md`)
- Not yet run on the real install: read the Log's "spawned ... in ... ms" and "NPCs with leveled items" lines there.
- A save's own spawns and corpses are not read; a session keeps leveled spawns, not the placed actors' deaths.
- A merchant's stock is rolled apart from what lies on the merchant's body.

**Movement and doors**
- To watch in Play: fatigue, which did not come back on 2026-12-22 (a Lua mod setting it every frame no longer undoes it);
  whether enemies come at the game's distance; whether bodies stay down after a door is opened.
- Swinging doors and the bodies round them (`95_wg_play.js` `inDoorWay`, `npcDoor`, `stepAside`; test `play_doors`): not yet
  seen on the real install. Watch an NPC with a travel package or an escort walk through a door that opens toward it, and
  one walking into a door that stands open. Play's guesses are under "Guesses to confirm or correct in Ghidra (doors)" below.
- Mark and Recall: a Morrowind save's own mark is not read; the flash on arriving by an Intervention (`VFX_Summon_end`).
- The view's sway with the first-person clip (`cs-ghidra/archive/r62_first_person.md` 1).
- Guesses (joystick, stack 76, `95_wg_play.js` `JOY_STD`, `pad`): a DirectInput joystick button N is taken as the
  standard pad's (0-5 as they are, 6 and 7 as Back and Start, 8 and 9 the sticks' clicks). The game's joystick is on
  whenever a pad is connected (the game tests slot 2 only when its joystick flag, this+0x18f0, is set: read where that
  flag comes from, the registry or the Options window). The sticks: pushed past half holds a move action, and the right
  stick looks at the pad's own rate. Read in Ghidra how the game reads a joystick's axes (the player controller 0x568910).
  The controls' guesses are under
  "Guesses to confirm or correct in Ghidra (Play's controls)" below.

**HUD, menus and videos**
- Bare hands on the HUD's weapon slot show `icons\k\stealth_handtohand.dds` (the skill's icon, OpenMW's choice;
  `95_wg_play.js` `HAND_ICON`), a guess: read the slot's bare-hands path in the HUD builder (0x5f4cde). An enchanted item on a HUD slot stands on the inventory's magic glow
  (`menu_icon_magic`, scaled to the 32 x 32 icon; `95_wg_play.js` `drawSlots`), a guess: read how the HUD's slot draws
  an enchanted item (its picture and size) in the HUD builder beside the slots (0x5f4cde).
- The maps (`95_wg_play_map.js`): what a save has explored. Pinned windows (`95_wg_play_menus.js` `pin`, 2026-12-26) are
  Play's own list: Morrowind.ini's [MenuStates] `docked` 0 is not read to pin them, and a map pinned outside Menu Mode
  is drawn again once a second, not live. The Mark on the world map (`worldMarkAt`)
  stands where an outside mark is, and for a mark in a room only while you are in that room (where its door out leads):
  keep each room's way out with the mark to show it from anywhere.
- Drag and drop (`95_wg_play_menus.js` `letGo`, `askCount`; the barter window's `dropTile`, 2026-12-26). An item dragged from a container to the world is taken (a theft when owned) and dropped at the
  player's feet: a guess, read whether the game allows it and whether it goes through the pack.
- Saves (`95_wg_play_save.js`): the Morrowind `.ess` export's later steps (world changes, the journal, the rest: "Play's
  .ess export" below); a picture of the view in
  the save list; an autosave (on rest or a door) if Static wants one; the region weather timers and animations, sounds and
  bolts in flight are not kept (they start again on a load). Options: the console's own window place. The console-only commands Play does not run yet (`95_wg_play_options.js`
  `CONSOLE_ONLY`): tcb, twf, tb, tfh, tg, tkm, tmg, tw, twa, ts, tst, tcg, tct, sva, ssg, filljournal, bc, tpg.
- The credits video, and a main menu with the menu logo behind it; whether the game's volume reaches Bink's sound
  (r50 1).

**Items**
- Which copy the game's RemoveItem and a sale of part of a stack take (not read); a light's time left and a filled soul
  gem's soul (barter values lights and gems as new); a save's own conditions; a copy a Lua mod splits off or puts in
  the world comes as new.
- Scripts of carried items do not run (only a repaired one's, for `OnPCRepair`).

**Fight, magic and crime**
- Stolen goods offered to an enchanting service; which prison's chest holds the confiscated ones
  (`cs-ghidra/archive/r61_stolen_goods.md`).
- Eating an ingredient and pickpocketing are Play's guesses after OpenMW (`95_wg_play_items.js`); each guess and the
  address to read for it is under "Guesses to confirm or correct in Ghidra" below.
- Alchemy's numbers are Play's guesses after OpenMW (`95_wg_play_craft.js`); each is under "Guesses to confirm or correct
  in Ghidra (Alchemy)" below.
- The pickpocket window is not a Lua `Container` mode (the Lua's `I.UI` sees no window open).
- Timed Fortify and Drain (`92_wg_combat.js` `onceOn`, 2026-12-26) change the current value only, as the game's spells
  do; left: the vitals an attribute raised by worn things would raise. Guesses until read (0x519850's clamp flags, open
  in cs-ghidra/magic.md 5.4): an attribute or skill drained stops at 0, and a Drain Health, Magicka or Fatigue has no floor.
- An OpenMW save's spells, and a Morrowind save's own made spells and enchantments.

**Dialogue, factions and services**
- The speaker facing the player (`95_wg_play_talk.js` `face`, 2026-12-26): guesses until read. Play turns the speaker at
  `WgAI.turnTo`'s pace (15 degrees each 30 ms, at most a second) while the world is held, and not one that is down, dead or
  paralyzed; the camera stays where it is. Read in Morrowind.exe how the actor turns when dialogue opens (the AI's turn
  before a greeting, near `MACT::greeting` 0x529260) and whether the camera moves at all.
- Companion Share (`95_wg_play_menus.js` `share`, `95_wg_play_talk.js` `companionShare`, 2026-12-26): guesses until read in
  the Contents menu's companion mode (`ui_showContentsMenu`): the profit is the value of what was taken less what was
  given, the dialogue closes as it opens, what the companion wears is offered, and nothing sets the script's profit
  variable for a mercenary's script.
- Spellmaking's and Enchanting's guesses after OpenMW (`95_wg_play_craft.js`) are under "Guesses to confirm or correct in
  Ghidra (Spellmaking and Enchanting)" below; a Morrowind save's own made spells, enchantments and filled gems are not read.
- Whether intimidate or taunt start combat on the spot.
- Whether a quest index has an entry before the journal notice shows (`cs-ghidra/archive/r14.md` 4).
- Rank requirements in the stats window.
- Guild commands: check in the game how one without an ID picks the faction (ours: the speaker's), the expulsion
  message, and RaiseRank and LowerRank on NPCs.
- The player's skills beyond the start form's three start at 30.
- Voice: the Intruder and Thief triggers, a head under water, voice x master volume. The mouth moves (stack 76); NPC
  heads in the world got their face morph for the first time there, so check on the install that heads look right.
- The topics a save knows are not read (each game starts with none); whether a new game's start adds any is unread
  (`cs-ghidra/archive/r52_dialogue.md` 6).
- Guesses in Play's faction conditions to confirm or correct in Ghidra (`editcore/src/dialogue_game.rs`; the filter's
  function cases in `DialogueInfo::filter` 0x4b0190, the disposition in `NPC::getDisposition` 0x4da330):
  - A faction the player joined that has no entry in the speaker's faction's reaction list counts as reaction 0
    (`reaction`, used by Reaction Low and High and the disposition). Read what the reaction lookup returns for a missing
    faction, and whether such a faction is skipped instead.
  - The disposition's "lowest reaction toward a joined faction" leaves out factions the player was expelled from, as
    Reaction Low does (`disposition`, `sorted_standing`). Read whether 0x4da330's fallback loop tests the expelled flag.
  - Rank Requirement for one not in the faction looks at rank 0's requirements (`rank_requirement`): read whether it is
    rank 0 or rank 1 ("rank 0 when not joined", `dialogue_and_journal.md`), and the favored-skill count test (open, M).
  - Rank Requirement compares the sheet's attributes and skills (`95_wg_play_talk.js` `stateFor`, `baseAttributes`,
    `baseSkills`) as the base values; read which fields the game takes, and check whether Play's sheet includes fortify
    effects.
  - When two joined factions tie for the lowest reaction, the disposition takes the first by id; read the order the game
    walks the player's factions in.

**Character creation**
- The birthsign's Fortify Attribute is folded into the attribute, not shown as an effect; start spells are tried in id
  order, not the file's (matters only past `iAutoPCSpellMax`).

**World and speed**
- Seyda Neen sends 283 MB of textures.
- Cells (`73_wg_scripts.js` `cellNow`, `95_wg_play_spawn.js` `WgCellCache`; test `play_cells`): not yet seen on the real
  install. Walk out of Seyda Neen and back, and watch a wandering NPC cross a border. Play's guesses are under "Guesses to
  confirm or correct in Ghidra (Play's cells)" below.
- The first-person frame rate's graphics side was never profiled.
- The first exterior load took 22 s in the recording of 2026-12-22 (NOTES_2026-12-23): nothing measured yet. Read the Log's load
  timings from a new game to the first exterior.

## The Editor beside the Construction Set

Found in `TES Construction Set.exe` and `Morrowind.exe` in Ghidra: notes with every address in
`viewer-shell/cs-ghidra/`; how to ask it: `viewer-shell/cs-ghidra/METHOD.md`. Facts only, no code taken.

- **Ghidra notes still to act on:** notes r1-r38 are acted on, but for: torch and shield shown only
  with the off hand free (`cs-ghidra/archive/r29.md`, once the Preview's NPCs draw weapons). r52's high-confidence findings are applied but
  for what the sections below still list, and ZNAM's default (`cs-ghidra/PLAN.md` row 13), which waits on two Ghidra
  checks: whether anything in the CS calls 0x547bb0 from a dialog, and whether Morrowind.exe's 0x4de380 reads a
  plugin's ZNAM as well as a save's.
- **Guesses to confirm or correct in Ghidra (Play's items and pickpocketing).** Each is in the code until its read:
  - Open's trespass (`95_wg_play_fight.js` `openAt`) is filed only where Open lands: a door or container with lock or trap
    data (or one a Lock of the same spell has just given some). Read in `open` 0x45fb40 whether the alarm at 0x45fdd1
    comes after the lock-or-trap-data test, or is raised for any owned door or container.
  - Which repair ends Invisibility (`95_wg_play_services.js` `useTool`): the player's own repair tool is taken
    (`OnClickRepairOrRecharge` 0x60e260), not an NPC's repair for gold (`repairBy`, `ui_onRepairService` 0x6155c0). Read the
    callers of `cancelInvis` 0x52d200 for the repair and recharge ones.
  - Eating an ingredient (`95_wg_play_items.js` `eat`): its first effect only; a d100 over (Alchemy + 0.2 Intelligence +
    0.1 Luck) x the fatigue term has no effect; the duration and magnitude from the roll and the effect's base cost; used
    up either way; Alchemy use 1 on success; Play's own "has no effect." message; the sound `Swallow`. Read
    `game_eatIngredient` 0x5d1ea8 (named in `cs-ghidra/archive/r52_rest_level.md` 4.3, L).
  - The pickpocket roll (`95_wg_play_items.js` `caught`): 2 x the thief's (Agility x 0.2 + Luck x 0.1 + Sneak) x fatigue
    term less the victim's with 10 x fPickPocketMod x the stack's value added, floored by Sneak / iPickMinChance and capped
    at iPickMaxChance (defaults 0.3, 5, 75). Read 0x52afd0 (`GUESS_RollPickpocketSuccess`, `cs-ghidra/archive/r46_mwse.md`;
    the Code Patch's fix 77 changes it, `cs-ghidra/archive/r40_mcp_a.md`).
  - The pickpocket window (`95_wg_play_items.js` `close`, `worn`, `move`, `canPick`): a roll with no value as it closes;
    what the victim wears not offered; things put into the victim's pockets with no roll; no Take All; who can be
    pickpocketed (a living NPC, not fighting, not down); Sneak use 1 per stack taken. Read the Contents menu's pickpocket
    branch from `UI_showContentsMenu` 0x5b4220, its pick around 0x5b55ca-0x5b5bd6 and the Sneak use at 0x5b5971.
  - The pickpocket's witnesses (`73_wg_scripts.js` `commitCrime`): the victim first, then everyone near. Read who fills the
    list (the Contents menu's `checkAlarmRadius` call 0x5b5869, `cs-ghidra/archive/r48_crimes.md` 1.3).
  - Drinking from the pack (`95_wg_play_items.js` `drink`): the sound `Drink`. Read which sound the player's drink plays.
  - A fighter whose hidden target went unnoticed (`73_wg_scripts.js` `hiddenPick`, `actorStep`) stands the step out. Read
    what `aiActorCombat` 0x559120 does when `selectAttackableHostile` 0x549fb0 finds no target (`cs-ghidra/archive/r52_misc.md` 4).
- **Guesses to confirm or correct in Ghidra (Play's controls).** Each is in the code until its read:
  - The idle camera (`95_wg_play.js` `vanityStep`, after fVanityDelay with nothing pressed): it starts at the swing's 140
    units, turns the way the azimuth grows, and a mouse move counts as input. Read 0x542530(controller, 1) for the start
    distance and the turn's sign, and the idle timer +0x688's reset in `playerGameInputHandler` 0x568910 for what counts.
  - Always Use Best Attack (`95_wg_play_fight.js` `attackType`, Options): the kind with the highest most damage, chop before
    slash before thrust on a tie, hands left to the movement. Read where the registry's "Use Best Attack" byte is tested in
    `playerGameInputHandler` 0x568910 (near the attack direction at 0x569bf1): most or average damage, the tie order, and
    whether it changes a hand-to-hand swing.
  - Next and Previous Weapon and Spell's order (`95_wg_play_quick.js` `weapons`, `magicList`, `cycleWeapon`, `cycleSpell`) is
    OpenMW's: the weapons carried by name without arrows and bolts, the magic window's list, both wrapping round, a spell
    chosen but not readied. Read `PlayerNextWeapon` 0x56c090, `PlayerPrevWeapon` 0x56c2a0, `PlayerNextSpell` 0x56c4e0 and
    `PlayerPrevSpell` 0x56c690: the list walked, what is skipped (thrown, broken, lockpicks), whether the weapon comes to
    hand.
  - What a quick key does (`95_wg_play_quick.js` `use`) is OpenMW's: an item worn and a weapon drawn, a book read, a potion
    or ingredient used, a spell or enchanted item chosen and magic readied. Read `UseQuickKey` 0x6085c0 for each kind, a key
    with nothing on it, a thing no longer carried, and the 4-slot wait at 0x7d5598; and the quick keys window's own words
    (Play uses `sQuickMenuTitle`, `sQuickMenuInstruc`, `sQuickMenu1` to `sQuickMenu4`, OpenMW's names). A book's key does
    nothing while a menu, the dialogue or a video is up, or while the player is dead, knocked down or mid-swing (`why`); read
    the same function for whether a knocked-down player can open a book.
  - The registry's mouse values (`viewcore/src/winkeys.rs` `mouse_from_values`) are read as a 4-byte little-endian float of
    any value type, Mouse Flip Y as a byte. Read `writeRegistrySettings` 0x4293a0 (and its reader near 0x428e68) for the
    type each is written with.
  - The swing on a held Toggle POV (`95_wg_play.js` `SWING`, `swingBounds`): 140 taken as the distance across and the height
    as the camera over the look point; the wheel's step of 25 a notch; the change of view on a tap happening on release.
    Read the swing's camera code from `setupCameras` 0x566500 and `MobilePlayer_setVanityState` 0x567960 on.
  - `i1stPersonSneakDelta`'s 10 where the load order sets none (`95_wg_play.js` `sneakDrop`): check the exe's GMST default
    table.
  - A page pixel taken as one mouse count a device pixel (`95_wg_play.js` `lookRates`): not a Ghidra question; compare the
    turn with the game's on Windows.
- **Guesses to confirm or correct in Ghidra (Play's menus).** Each is in the code until its read:
  - The first main menu (`95_wg_play_options.js` `title`, 2026-12-26): Play shows New, Load, Credits and Exit with no game
    going (no Return, Save or Options), plus Wraithguard's Start; that `menu_morrowind.tga` is stretched to the window, the
    buttons sit low and centered, and Credits keeps the menu up after. Read `ui_mainMenu` 0x5fc540 for which buttons it
    shows before a game, their layout over the splash, and whether the splash is also shown when Esc opens the menu in a
    game (Play shows it only before one).
  - The HUD's active-effects row (`95_wg_play.js` `drawEffects`, CSS `.fx`): left of the local map box, one 16 x 16 icon an
    effect in force, as OpenMW places it. Read `ui_buildMultiMenu2` 0x5f3180 for the effects part: its place, the icon size,
    whether it is one icon a spell or an effect, and its order.
  - The target's health bar (`95_wg_play.js` `noteFoe`, `foeBar`, CSS `.npc`): above the player's three bars, shown on a blow
    or a harmful spell of the player's for fNPCHealthBarTime (5) and fading over fNPCHealthBarFade (1), defaults as OpenMW
    has them. Read where `MenuMulti_npc_health_bar` is placed in 0x5f3180, what sets its actor (search the callers that
    write it, from the player's hit path `applyHealthDamage` 0x557cf0), and those two GMSTs' defaults in the exe's table.
  - The Options window (`95_wg_play_options.js` `show`): its rows and the GMST names of its words (`sOptions`, `sAudio`,
    `sMaster`, `sEffects`, `sMusic`, `sPrefs`, `sDifficulty`, `sAlwaysRun`, `sSubtitles`, `sReturn`) are OpenMW's settings
    window's. Find the MenuPrefs builder through `ui_registerID` 0x58df10's caller for "MenuPrefs", and the main menu's
    through `ui_MenuOptions_CreditsButton_onClick` 0x5fd740's parent.
  - The main menu on Esc (`95_wg_play_options.js` `MAIN`, `main`, `ask`, `mainArt`; Static 2026-12-25): its buttons top
    to bottom Return, New, Save, Load, Options, Credits, Exit; their English words; New's question ("Start a new game? What
    is not saved will be lost.") and Exit's ("Leave Play?"), with sYes and sNo; Options going back to the main menu on its
    Return and on Esc; a second Esc closing the menu; and the button pictures as `textures/menu_<name>_idle.dds` and
    `_over.dds`. Read `ui_init_MenuOptions` 0x5fa980 and the `UIId_MenuOptions_*` ids (0x5faa60..0x5fac00, r47_ida_names)
    for the layout and the pictures' names, the New and Exit buttons' click handlers (beside
    `ui_MenuOptions_CreditsButton_onClick` 0x5fd740) for the GMSTs of their questions, the MenuPrefs OK handler for where
    it goes back to, and the main loop's Esc test for what Esc does with the main menu up.
  - Play's .ess export (`toolscore/src/save_ess_write.rs`, `95_wg_play_save.js` `essSnapshot`; stack 79, step 1 of the
    plan: the player and the globals). Guesses to read in Morrowind.exe, the save loader first (the reader beside the
    player record's writer `FUN_00566770` 0x566770):
    - The loader's minimum: which records and `PCDT` subrecords it needs. The export writes `PNAM` (zero but the flag
      word), `CNAM`, `BNAM` and `FNAM`, and leaves out `SNAM` (360, the position at +12), `NAM9`, `ENAM`, `LNAM`, `AADT`,
      `KNAM`, `ANIS`, `WERE`, `DNAM` and `MNAM`; the header's `SCRD` and `SCRS`; the reference's `STPR`, `ACSC`, `ACSL`
      and `ND3D`. Read whether a missing one is an error, a default or a crash, and whether it accepts a save that names
      no other cell.
    - The record order: written GLOB, NPC_ (player), REFR (PlayerSaveGame), NPCC, PCDT, CELL (an interior), GAME. Read
      whether the loader needs the game's order.
    - Actor layouts in a save: `ACDT` (144 bytes; only +40..+64 vitals, +72 weight, +80 attributes are known, the rest
      written 0), `CHRD` (base written as the current), `NPDT` of the player's `NPC_` (the plugin layout, disposition 50,
      gold 0) and of `NPCC` (8 bytes, 0), the player's `NPC_` `FLAG` (0x18 and 0x1 for female, as our reader's test save).
    - `PCDT`: `PNAM` past the flag word (a byte at +4, 27 floats at +8, ...; written 0, so skill progress starts at 0),
      the flag word's other bits (only 0x400, the bounty suspended, written), and `FNAM`'s flags (0x1 joined written).
    - The header's `GMDT`: the three floats after the hour (written 0) and whether the "day" float is the days passed.
      `GAME`'s `GMDT` past the cell's name (96 bytes, written 0: weather?).
    - How a changed reference points back to its plugin (`FRMR`'s master index), and whether `MNAM` marks save records:
      for step 2 (world changes). The player's `FRMR` is written 0.
    - A custom class (Play's class creation) needs its own `CLAS` record in the save: not written yet, so a custom
      class's id goes in `CNAM` with no record.
  - Play's saves (`95_wg_play_save.js`; Static 2026-12-24). The save and load lists (`saveMenu`, `loadMenu`: a name box
    over a list, Save or Overwrite, Delete asking once, Load, Cancel back to the main menu; their GMST words `sSaveGame`,
    `sLoadGame`, `sSave`, `sLoad`, `sOverwrite`, `sDelete`, `sCancel`) are guesses after OpenMW's: read `ui_init_MenuSave`
    and `ui_init_MenuLoad` (find them through `ui_registerID` 0x58df10's callers for "MenuSave" and "MenuLoad", or from the
    main menu's Save and Load click handlers beside 0x5fd740) for the layout, the words and the overwrite and delete
    questions. QuickSave and QuickLoad (`quickSave`, `quickLoad`): one slot written over, its name "Quicksave", the HUD
    line "Game saved" and "There is no quicksave", and QuickLoad loading at once with no question; read the main loop's
    handling of action 32 and 33 (`QuickSave`, `QuickLoad`, beside the key handler near 0x40f0d0) for the file name, the
    messages and whether it asks. When the game refuses to save (`whyNot`: in dialogue, a character creation menu, dead,
    a load under way) and the line it shows (`sSaveGameDenied`): read the save path's checks before it writes the file
    (`TES3File::save` callers, from the Save button's click handler). The death panel's Load game, and the start card's,
    are Wraithguard's own.
  - Play's console commands (`95_wg_play_options.js` `COMMANDS`), all after OpenMW's console, the game's own handlers
    unread: FixMe moves the player to the nearest spot round it where it can stand and step away (rings of 64 units out to
    512, 16 ways each; read the game's FixMe handler for its distance and direction); FillMap counts only the outside as
    explored and is kept with the map; ToggleFogOfWar shows whole squares the map has a picture of, for the session;
    SaveGame and LoadGame take Play's own saves by name (the game's take a file name); coc in a room stands the player 96 units in from the room's first door that leads out, facing in (OpenMW
    goes to the door marker of a door elsewhere that leads in, `findInteriorPosition`; read what the game's
    CenterOnCell picks); coc with an exterior's name takes the first square of that name in the cell list; coe and coc
    outside stand on the land at the square's middle and keep the facing; tgm keeps health, magicka and fatigue full and
    the player from dying (`73_wg_scripts.js` `godFill`; whether the game's also makes spells always cast and costs
    nothing is not read); tcl flies through everything at the run speed or the levitation speed, whichever is faster
    (06_gl.js `noclip`; the game's speed is not read); tai holds every actor's AI step, combat included; ra puts the
    actors of the cells loaded back at their references' places and drops their fights (one a script sent to another
    cell stays; whether the game's also heals or revives them is not read); tm hides the HUD only; sv lists the picked
    object's locals as "name = value" (the game's layout is not read); qqq leaves Play at once. Find the console's
    command table (the strings "coc", "tgm", "tcl" near the console's Enter handler) and read each handler.
  - Options' five sound sliders (`95_wg_play_options.js` `show`, `OWN_SOUND`): Master, Voice, Effects, Footsteps and Music
    in OpenMW's order with the GMST words sVoice and sFootsteps; Voice scales every spoken line from 100 (Play's own,
    kept in the browser), Footsteps is the walking body's steps volume (default 20, the Preview's). Read the game's
    MenuAudio builder for the order, words and defaults, and which sounds each slider scales (do Hit and Idle lines go
    under Voice?).
  - The Mark spell's map marker (`95_wg_play_map.js` `markAt`, `MARK_ICON`): the install's `menu_map_smark.dds` (OpenMW's
    picture), on the local map and the world map. Read how the game's map menu draws the mark (its texture, size, and
    where the world map puts a mark made in a room).
  - The quantity window (`95_wg_play_menus.js` `askCount`, MenuQuantity): it starts at the whole stack, as OpenMW's,
    its title is the action and the item's name, and Shift skips it; read the game's MenuQuantity builder for its start,
    words and keys, and whether the game asks when the stack is taken from a container by a click.
  - The console (`95_wg_play_options.js` `run`): a value printed as "Name >> value", and the functions taken as answering
    one (`answers`: every Get..., the On... and Is... tests). Read the console's run path (MenuConsole's Enter handler,
    found through `ui_registerID` 0x58df10's caller for "MenuConsole") for how it prints a result and picks a reference.
  - A script's ForceGreeting or a guard's arrest while Menu Mode, a modal dialog (MessageBox, Container, rest, quick keys),
    a video or a load screen is up (`95_wg_play_talk.js` `held`, `later`): the dialogue waits until they are shut, the
    newest one kept. Read ForceGreeting (op 0x10E8, case 0x509f09) and `MACT::greeting` 0x529260 for what they do when a
    menu is up: open the dialogue over it, shut Menu Mode first, wait, or drop it. The same for the arrest's greeting.
  - Esc with a Container or another modal dialog over Menu Mode (`95_wg_play_menus.js` `_key`, `over`): it shuts nothing.
    Read the menus' Esc handling (the main loop's key test for Esc, near `ui_registerID` 0x58df10's callers for
    "MenuContents" and "MenuInventory") for whether Esc shuts the container, Menu Mode, both or neither.
- **Guesses to confirm or correct in Ghidra (doors).** Each is in the code until its read (`95_wg_play.js`):
  - How near a leaf touches a body (`DOOR_BODY`, 24 units round the box, a body 128 tall). Read the collision of a moving
    door with an actor in `VsMovingActivators` 0x551af0: the actor's box or radius it uses.
  - The step aside (`stepAside`, `ASIDE`): away from the middle of the leaf, 100 units a second for half a second, the walk
    held meanwhile. Read the call at 0x551af0 for the direction, the speed, the time and the animation it plays.
  - How far ahead a walker feels a door (`DOOR_AHEAD`: 0, 25 and 50 units), how far one is looked for (`DOOR_NEAR`, 400) and
    how long the walker waits once it opened one (`DOOR_WAIT`, 1.25 s). Read `WalkingVsActivator` 0x550df0: what it is
    called with, and what the walker does next.
  - The door's script asked first (`npcDoor`: OnActivate set, then the script's own `Activate` swings it). Read whether
    0x550df0 activates through `Reference::activate` 0x4e9610, so that a door's OnActivate is set for an NPC as for the player.
  - An NPC with the key unlocks the door for good (`npcDoor`: `unlockRef`). Read in 0x550df0 or 0x4e9610 whether the lock is
    taken off or only passed, and whether a trap on such a door goes off on the NPC (Play leaves the trap set).
  - Which actors open doors (`opensDoors`): an NPC, or a creature with the Biped flag (CREA FLAG 0x1), in a fight, arresting,
    or with a package that is no wander and not done. Read the actor and package tests at the top of 0x550df0.
- **Guesses to confirm or correct in Ghidra (Alchemy).** Each is in the code until its read (`95_wg_play_craft.js`); the
  brewing is `AttemptPotionBrew` 0x59c030 (Alchemy's use at 0x59d187, `cs-ghidra/player_and_progress.md` 8.4), the window's
  ids 0x598d00-0x599020 (`cs-ghidra/archive/r46_tables.md` Table A):
  - The strength (`brew`): (Alchemy + 0.1 Intelligence + 0.1 Luck) x the mortar's quality x fPotionStrengthMult, with no
    fatigue term. Read the factor and its attributes in 0x59c030.
  - Each effect's magnitude and duration (`brew`): strength / fPotionT1MagMult / the effect's base cost and strength /
    fPotionT1DurMult / base cost, rounded, an effect with no magnitude or no duration getting 1, one that rounds to 0 left
    out, one with no base cost skipped. Read the per-effect loop of 0x59c030 (and whether the fPotionT2..T4 settings are used).
  - The apparatus (`applyTools`): the retort adds its quality to a good effect's numbers, the alembic alone divides a harmful
    one's by twice its quality, the calcinator alone adds its quality, the calcinator with the retort or alembic adds both.
    Read how 0x59c030 combines the four qualities, for good and harmful effects.
  - Which effects count (`common`): every effect two different ingredients share (by its skill or attribute where it names
    one), known or not; the window shows '?' for one the player does not know (`effectLine`). Read whether the game drops
    effects the player does not know, and the known count Alchemy / fWortChanceValue (`known`).
  - The roll (`create`): a d100 over Alchemy + 0.1 Intelligence + 0.1 Luck fails; one of each ingredient used either way;
    Alchemy use 0 on success only. Read the roll and the use value at 0x59d187.
  - The checks and their words (`create`): sNotifyMessage37 (no name), sNotifyMessage45 (no mortar), sNotifyMessage6a (fewer
    than two), sNotifyMessage8 (no effect or failed), sPotionSuccess; the sounds `potion success` and `potion fail`. OpenMW's
    ids; read the message ids and sounds the game uses.
  - The potion's value (x x iAlchemyMod), weight (the ingredients' mean), look (one of the six vanilla potions by value,
    `LOOKS`) and its record (`potionRecord`: one made before with the same name and numbers used again so they stack). Read
    how 0x59c030 builds the ALCH record and picks its model and icon.
  - The apparatus slots filled with the best of each kind carried (`tools`). Read how the menu fills them when an apparatus
    is used from the inventory.
- **Guesses to confirm or correct in Ghidra (Play's cells).** Each is in the code until its read:
  - An NPC or creature outdoors is in the square it stands in, so a walk over a border moves it into the next cell
    (`73_wg_scripts.js` `cellNow`, `overlay`). Find the callers of `Cell::insertReference` 0x4dc030 in the mobile's
    movement update (around 0x5636a0 and the mobile manager), and whether a persistent actor leaves its cell's +0x30 list.
  - An exterior cell walked back into while it is still in the cache keeps its 3D, so its dead are not looked at again
    (`95_wg_play_spawn.js` `arrived`). Read 0x485880 (the 3x3's leading cells on a shift): does it skip a cell already
    cached (state 1) before 0x486100 and `scanClearRespawnCorpses` 0x4e29b0? And 0x484f60 for a jump: are cached cells
    attached (and scanned) again?
  - A room's dead are looked at on each entry (`arrived`): read whether `cellChangeToInterior` 0x489050 attaches a room
    found in the interior cache again (0x486100) or keeps it with its 3D.
  - Looping sounds stop only on a change of cell that keeps none of the loaded cells (`73_wg_scripts.js` `cellsChanged`).
    Read the callers of 0x48c720 with its loops-only switch: 0x489050 and 0x484f60 only, or also the shift in 0x486620.
  - A looping sound of a reference whose cell was left is stopped (`loopsFrame`). Read what happens to a cached cell's 3D
    sounds when it leaves the 3x3 (0x487210 -> 0x483410).
- **Guesses to confirm or correct in Ghidra (Spellmaking and Enchanting).** Each is in the code until its read
  (`95_wg_play_craft.js`); the windows' ids are `MenuSpellmaking` 0x6205d0, `MenuEnchantment` 0x5c1390 and `MenuSetValues`
  0x61a3d0 (`cs-ghidra/archive/r46_tables.md` Table A), the player's create `AttemptCreateEnchantedItem` 0x5c3d90:
  - The effects offered (`knownEffects`): those of the type-0 spells known with MGEF flag 0x200 (spellmaking) or 0x400
    (enchanting). Read how each menu fills its effect list (powers, abilities, an effect known twice).
  - The ranges (`ranges`): the MGEF's own cast bits, a constant enchantment self only, one cast on strike never self. Read
    the range button's handler in both menus.
  - The values (`clamp`): magnitude 1 to 100, duration 1 to 1440, area 0 to 50, the same effect once, eight at most. Read
    `MenuSetValues`' sliders' ranges and the menus' duplicate test.
  - The running cost (`cost`, `items_services_and_lists.md` 12, M): area and magnitudes 0 counting as 1, a spell's duration
    + 1, an enchantment's 0 as 1, a constant one's D 100 when area and both magnitudes are 1; the made spell's and
    enchantment's cost cut to a whole number. Confirm the assembly read and how the SPDT and ENDT cost is stored.
  - The cast types an item takes (`castTypes`): a scroll cast once; arrows, bolts and thrown on strike; other weapons on
    strike, used or constant; armor and clothing used or constant. Read the cast-type button in `MenuEnchantment`.
  - One's own roll (`makeEnchantment`): a d100 under the shown chance succeeds, with no fatigue term or constant multiplier;
    the gem used either way, Azura's Star coming back empty; Enchant use 2 on success (the call at 0x5c4cb6). An NPC's
    service always succeeds. Read 0x5c3d90.
  - Only the item's capacity is checked (`makeEnchantment`); whether the soul limits the cost too is not read. The
    enchantment's charge is the soul's value (0 for a constant one); the made item keeps the old one's value. Read the
    record 0x5c3d90 builds.
  - The checks and their words: sNotifyMessage30, 10, 18 (Spellmaking); sEnchantmentMenu11, sNotifyMessage10, 52, 11, 29, 18,
    34 and sEnchantmentMenu12 (Enchanting); the sounds `item gold down`, `enchant success`, `enchant fail`. OpenMW's ids; read
    the game's.
  - The settings' stand-ins where the load order has none: fSpellMakingValueMult 7, fEnchantmentValueMult 25,
    fEnchantmentChanceMult 3, fEnchantmentConstantDurationMult 100, fEnchantmentMult 0.1, fSoulGemMult 3. Check the exe's GMST
    default table.
- **Code Patch switches** (`19_wg_codepatch.js`, `cs-ghidra/archive/r40_mcp_a.md`, `cs-ghidra/archive/r40_mcp_b.md`, `cs-ghidra/archive/r40_mcp_d.md`), left: 134's NPC
  light pick and enchantment recharge (not modeled); in Preview fights a voice line is not held back by fatigue below 0, a
  knock-down or a head under water (check against `cs-ghidra/archive/r40_mcp_d.md`); the meaning of the changes `cs-ghidra/archive/r40_mcp_d.md` marks M.
- **Fights between actors** (`cs-ghidra/archive/r42_fight.md`, `cs-ghidra/archive/r48_guards.md`), left: the crimes the Preview has no layer for
  (`cs-ghidra/archive/r48_crimes.md` 1.3: theft, pickpocket, trespass, a werewolf's transformation, a harmful spell's own crime;
  `commitCrime` takes them once something drives them); the arrest outside Play (no window there, so it counts as
  dismissed and the guard attacks); in the combat's target choice the other enemies' `isTargetAttackable` (reach and
  path) is not asked, only the hidden player's sneak roll. From a Morrowind save, the cells and references the save
  changed are not read.
- **The CS's Object Window** (`cs-ghidra/archive/r52_cs.md`, `cs-ghidra/archive/r49_cs_compare.md` 4). For the Editor to do:
  - Leveled lists (r52 1): the CS's flags test (bit 3) before a list is sorted, whose meaning is not read.
  - **Decision (Static):** a file dropped from outside `Data Files\Meshes\` makes nothing, as in the CS (a mod
    manager's or OpenMW's data folder included): say if those should still make a record.
- **The CS's text tables** (`cs-ghidra/archive/r59_text_tables.md`; `editcore/src/texttables.rs`): the Hint Guide (0x44b870,
  its format is not read).

## Security

- **The Windows builds are not signed.** The WebView2 pin does nothing until `WEBVIEW2_FIXED_SHA256` is set.
  The release checksums and `--locked` are untested until a tag.
- **innerHTML** (`DOM-API-PLAN.md`), left as literals for now: Land's texture tip card, the Load order hint and clears,
  Workflow's "Reading..." and "Searching every record..." lines and its search shell. The tests do not drive the Load
  order page after a successful MOMW (non-plain) sort.
- **The Lua worker** has no memory limit of its own: with LuaJIT's compiler on, a compiled loop runs until the
  15 s deadline or the 2 GB cap; on macOS the cap does not hold mmap.
- **Lua sandbox, shared tables** (code audit 2026-12-27): `rawset` is refused on guarded tables, but `openmw.types` and
  `openmw.util` are still one table for every script, so a plain write (`types.Actor.stats = nil`) changes them for all
  (OpenMW refuses it). Needs proxies cached so `obj.type == types.NPC` still holds (`luarun.lua` `TYPES`, `packages`).
- **Lua JSON reader** (code audit 2026-12-27): text after the value is now refused. A guess for MWSE mods: check MWSE's
  own `json.decode` (dkjson) and `json.loadfile` on a config file with trailing text, and whether a bad file raises or
  answers nil; Play raises, and `loadConfig` falls back to the defaults.

## Lua API

- **MWSE in Play, report-only events** (`95_wg_play_lua.js` `mw`, `viewcore/src/luaplay.lua` `MW_BUILD`): guesses to check
  against MWSE itself, not the exe: `damaged`'s `source` ('attack' with an attacker, else 'script'); `menuEnter` has no
  `menu` element (Play's menus are HTML); `equip` is sent for a drunk potion after it is drunk; `skillRaised`'s source
  'jail' for a prison day (MWSE's list has no such value); `crimeWitnessed`'s `type` is Play's crime name lowercased.
  Left: the player's numbers on `tes3mobilePlayer` from Play's sheet; events that block or change an action.
- **OpenMW**, what the calls still answer from the Preview's own state, not the game's: a reference's key and trap as
  the plugin places them (the Lua side has only what a script set), the journal's entry text (the INFO is not read), the
  disposition terms beyond the base (the player's race, Personality, faction), and `menu`'s saves (the Preview plays
  none, so `newGame`, `loadGame`, `saveGame` and `deleteGame` are said, not done). The ESM4 types are not counted (a
  Morrowind load order has none).
- **MWSE:** left: a base object's own inventory (the record's NPCO: only a
  placed actor's or container's, as the page keeps it, is read), attributes and skills before a script sets them
  (50 and 30, as OpenMW's stand-ins; the record's autocalc is not worked out), `uiActivated` for menus other than the
  HUD's MenuMulti (the Preview opens none of the game's menus), `tes3.iterateObjects` (it would need every record of
  the load order listed), and the rest of the events (`damage`, `spellCast`, `equip`...). Re-run
  `tools/mwse_api_surface.py` on a newer MWSE.
- **OpenMW Lua mods in Play**, what is left, by what it unlocks: `viewer-shell/PLAY_LUA.md`. **MWSE in Play**: only what the
  Preview answers, behind the Lua mods panel's switch; the same file says what more would take, for Static to decide.
- **Guesses to confirm or correct (Play's Lua: raises, windows, copies).** Each is in the code until it is read in OpenMW's
  own scripts (`resources/vfs/scripts/omw/` of Static's install) or tried in its `luap` console:
  - A raise goes to the Lua only with `scripts/omw/playerskillhandlers.lua` running, as a use does (`viewcore/src/luaplay.lua`
    `status`, `raise`). Read which built-in script registers `_onSkillLevelUp` and which holds the default handler.
  - With the Lua taking a trainer's or a book's point, its default handler says the "skill increased" line and plays
    `skillraise`, so Play's own line is left out (`95_wg_play_services.js` `train`, `95_wg_play_books.js` `point`). Read the
    default skill level up handler for the message and the sound.
  - A sentence's days go to the Lua one raise each, and Play's prison message still lists the changes it drew
    (`95_wg_play_talk.js` `serve`, `jailSkills`). Read whether OpenMW's jail screen words its message from the skills after
    the Lua's handlers ran.
  - The bribe's Mercantile reaches the Lua as `Mercantile_Bribe` (1), scaled to keep the game's value (Speechcraft's failure
    value, `95_wg_play_services.js` persuasion). Read how OpenMW's persuasion calls `skillUsed` for a bribe.
  - A mode's windows by OpenMW's ids (`95_wg_play_lua.js` `MODE_WINDOWS`, `luaplay.lua` `MODE_WINDOWS`): Rest WaitDialog,
    LevelUp LevelUpDialog, Jail JailScreen, Enchanting EnchantingDialog, QuickKeysMenu QuickKeys, Barter Trade and Inventory;
    none for character creation, Loading, LoadingWallpaper and MainMenu. Read `scripts/omw/ui.lua`'s table of windows by
    mode, or `I.UI.getWindowsForMode` for each mode in `luap`.
  - Loading is the bar alone (a door, travel), LoadingWallpaper the splash picture (a new game, a load); Jail lasts the whole
    sentence, the walk to the prison door's load included (`95_wg_play_lua.js` `own`). Read when OpenMW's window manager
    pushes each mode.
  - A worn copy is an object apart from the others of its kind, and a condition set on a stack's object is every copy's
    (`95_wg_play_lua.js` `copies`, `copySet`). Try in `luap`: equip one of two like daggers and list `findAll`; set the
    condition of a stack of two.
  - A repair tool's, lockpick's or probe's uses are its `itemData.condition` (`95_wg_play_lua.js` `copies`, `copySet`). Read
    OpenMW's `types.Item.itemData` page or try it on a used lockpick.
- **Each new OpenMW release:** its engine handlers and built-in events (`luacore::api`). When 0.52 is released:
  its `API_REVISION` (166 is RC1's) and its pages. Check with
  `WG_OPENMW_RESOURCES=<resources> cargo test -p luacore an_install -- --nocapture`.

## Creature animation (Preview)

- A filled bone (a base key for a bone the creature's `.kf` leaves out): vanilla leaves such a bone undriven
  (`cs-ghidra/archive/r19.md`), Wraithguard fills it from the base as OpenMW does. A vanilla switch, if wanted.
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

## Scripts against the game (`cs-ghidra/archive/r43_script.md` 5)

- Left of F-03 to F-05: PositionCell into another interior takes the object out of the
  scene only (the Preview shows one cell); an exterior's grid square picking the cell is not modeled; SkipAnim (one frame
  a call, as the game) holds only an actor drawn from its animation pool (the game holds any animated reference for
  that frame, `cs-ghidra/archive/r52_anim.md` 6).
- Attributes and skills of the player outside a save, and creatures' 27 skills: the Preview has no values for them
  (stand-ins and 0, logged). Auto-calculated NPCs have theirs.

## Animation against the game (`cs-ghidra/archive/r44_anim.md`, ranked at its end)

- From `cs-ghidra/archive/r52_anim.md`: `WgAI.arrived` (the game's arrival test) ends a walk to a fixed point in
  73_wg_scripts.js `go` (travel, wander, flee, the post, an escort's goal; not a follower or a fighter). Guesses until read
  in `onWalkToTarget` 0x53ed30: the test's "rate" is taken as the speed scale (controller +0x34), and which walks use it
  (Play applies it to a point sent within 64 only). The draw (Equip Start to Stop) still plays at 1: which rate
  the game has then is not read. A creature's arrival (distance less half its bound height) is not modeled.
- Idles: IdleSneak is never chosen because nothing sets an actor's sneak (ForceSneak is not run); IdleStorm is picked
  by nothing read.
- Head tracking: the Code Patch's fix 30 constants are the ranged aim pitch over the spine (crossbow, bow, thrown),
  which the Preview does not pose: r52_anim 5 has the split. The order of the head's two turns is M (the Preview's
  kept).
- Text keys: `anim.rs` `released_at` and `bad_notes` are not used yet by playback or Verify; a creature attack's
  release keys were not read. The blink and talk windows are the head mesh's text keys now (`WgBlink`, stack 76). Guess:
  the clock while speaking is (Talk Stop - Talk Start) x the level, as cs-ghidra/animation_and_nif.md 11 reads it, not
  Talk Start plus that: check in 0x470780 whether Talk Start is added (it matters only for a head whose Talk Start is
  not 0). The mouth after the voice stays where its last level left it until the next blink, as read.

## Cells against the game (`cs-ghidra/archive/r44_cells.md`, ranked at its end)

- Streaming: the game also keeps 25 exterior and 5 interior cells cached and evicts the oldest only when full; Play copies
  that (`95_wg_play_spawn.js` `WgCellCache`), the Preview's own cache outside Play does not. The retail INI raises them to 32 and 10 (`cs-ghidra/archive/r58_open.md` 31).

## Magic and the player against the game (`cs-ghidra/archive/r45_magic.md` section 6, `cs-ghidra/archive/r52_magic.md`)

- Effects not modeled, by value: Cure Corprus (no Corprus effect; its worsening every 24 hours is r52_magic's). The
  model fade of Invisibility and Chameleon is not drawn (`WgMagic.alpha` has the numbers). Invisibility ending on
  alchemy's Create button and on a recharge (`cs-ghidra/archive/r52_followups.md` 4: Play has neither window), and Levitate
  refused while levitation is disabled (the Preview has no DisableLevitation switch). A script's `Cast`/`ExplodeSpell` still
  works out only Burden, Feather and Fortify/Drain Strength (`spell_effects` sends no others).
- Formulas read and not in the Preview (`cs-ghidra/archive/r52_magic.md`; Light and Night Eye: `cs-ghidra/archive/r46_todo.md` 6): Vampirism
  (the vampire flag and the head swapped to the race and sex's `B_V_..._head_01`: the Preview and Play keep no vampire
  state, and Play's body would need the head swap). Corprus's worsening and its cure wait on the disease's Damage
  effects (the next line). (Soultrap's gem is Play's, `95_wg_play_craft.js` `trap`.)
- Diseases on the player (`95_wg_play_fight.js` `illApply`): their Fortify and Drain Attribute and Skill are on its
  numbers (the least magnitude, a guess as for its other constant effects). Damage Attribute and Skill (22, 26), which
  wear a number down while the disease lasts (Corprus's worsening), are not applied yet: read how the game ticks a
  constant Damage effect of an ability-like spell (0x464bb0's caller for constant effects) and whether a cure gives it back.
- Sun Damage (`93_wg_magic.js` `sunScale`, `92_wg_combat.js`): an NPC's or creature's own Sun Damage ability (a vampire
  NPC's) is not sent with its record (`actor_shields`' way), so only a cast, a potion and the player's own run. Guesses
  until read: fMagicSunBlockedMult is 0.5 when no load order sets it (read GMST 1495's default in the exe's table); a
  constant Sun Damage takes its least magnitude, as the resistances do (read how 0x464bb0 rolls it).
- The player: a jump's fatigue is taken in Play only (outside it the Fatigue slider has no maximum); the Acrobatics uses
  are not counted. A knockdown from a fall is only reported. NPCs neither jump nor take fall damage.

## Decomp coverage next (`cs-ghidra/archive/r42_game.md`, `cs-ghidra/archive/r45_classes.md`)

- Classes: what `cs-ghidra/archive/r46_classes.md` section 4 lists as not done (some vtable slots at low confidence, the package
  vtables' slots 1-3, the NPC and Creature instance interfaces, Reference's slot 5-10 overrides).
- MWSE's names (`cs-ghidra/archive/r47_ida_names.md`): create functions at the 33 MWSE addresses Ghidra has none for.
- Check: cs-ghidra/archive/r39_spells.md's "NPC_ record +0xdc list = spells" against cs-ghidra/archive/r46_classes.md (vtable slot 55, +0xdc, is the AI
  package list; the spell list is slot 54): r39 likely meant a field offset. The 34 low-confidence vtable slots left uncreated.
- Still thin: the script engine's helpers, sky and weather particles, the NetImmerse renderer (0x6c-0x6f), the UI
  (0x58-0x63).

## Sky and weather in the Preview (`cs-ghidra/archive/r43_sky.md`, ranked at its end)

- Moons (`cs-ghidra/archive/r52_sky.md` 1-2): the arc's frame (the game
  turns progress x 180 about X, then Axis Offset about Z; the moon node's start is not read, so the Preview keeps its
  arc from the east), which angle key is which field (M), and the moon-phase script functions.
- Rain and storms (r52_sky 3-6): the rain's tilt is taken as downwind (the note's sign depends on the matrix convention). Blight's disease roll
  lands on the player, whom the Preview does not simulate.
- The glare occlusion's ray does not test the land.
- Snow (r52_sky 8; `25_sky.js` `SNOW_DEFAULTS`, `snowNow`, `44_wg_precip.js` `_snowStep`, `_drawSnow`): the flake pool
  follows the game, and these are the Preview's guesses until read in Ghidra:
  - The code defaults of Snow Diameter, Snow Height Min and Max, Snow Entrance Speed, Max Snowflakes, Snow Threshold and
    Snow Ripples Per Flake are the retail ini's (800, 400, 700, 6, 750, 0.5, 1). Read where 0x4502a0's fields
    +0x318..+0x32c are set up.
  - How the chance enters the flakes added a frame (up to (wanted - active) x dt / Entrance Speed): taken as that times a
    roll, rounded with the chance of the rest (`_snowSpawnCount`). Read in 0x4502a0.
  - Where a new flake starts: anywhere in the square, Snow Height Min to Max above the eye, as the rain does. Read
    `WeatherParticleSnowflake::create` 0x452300.
  - A flake falling past Low Kill while more fall than wanted leaves instead of wrapping (the rain's rule). Read 0x4525d0.
  - The flake (`BM_Snow_01.nif`) is drawn as its texture on a quad facing the eye, lit with its own material. Read its
    properties in 0x43c030 and 0x452300.
  - Snow Ripples (`44_wg_precip.js` `_snowStep`, `43_wg_rain.js` `rainHit`): a flake that falls through the water
    within Snow Ripple Radius rings it in MGE's ripple field (so only with the dynamic ripples on), Snow Ripple Scale
    sizing the stamp and Per Flake deepening it (by its square root, a guess); Snow Ripple Speed is not used. The game
    draws its own ring sprites for these: read where 0x4502a0's ripple fields are used (the flake's water test in
    0x4525d0) for the ring's texture, size, life and how Per Flake and Speed act, and draw those instead.
- Clouds: where the game's incoming layer starts its scroll when a change begins was not read; the Preview starts it
  where the current layer stands (M).

## Scripts in the scene (`73_wg_scripts.js`)

- MWScript `Lock 0`: Play locks at 100 (`73_wg_scripts.js` lock case, `lv||100`; Lua's `Lockable.unlock` goes to
  `unlockRef` instead, `74_wg_lua.js` `lock`). A guess: read in Ghidra what the Lock opcode does with an argument of 0
  (lock at 100, at the level it had, or leave it unlocked).
- RemoveItem of an actor's last equipped item takes it off (`73_wg_scripts.js` removeitem; code audit 2026-12-27). A
  guess on the order: read in Ghidra whether the game's RemoveItem unequips before the count reaches 0 or only at 0, and
  whether it plays the unequip.
- AI, wander: six path failures in a row now drop the grid for that wander (`73_wg_scripts.js` wander case, `77_wg_ai.js`
  `wanderPoint`, `cs-ghidra/ai_and_actors.md` 3.1). A guess until read: what counts as a failure. Play counts a leg given
  up against a wall (0.75 s blocked) and a point the grid has no way to (`route`'s `failed`), and an arrival resets the
  count. Read in `AIPackageWander::updateMovement` 0x533f10 / the walk 0x5333b0 where the failure counter is raised and
  cleared, and what the pathfinder returns on no path.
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
  (`cs-ghidra/archive/r8.md`, `cs-ghidra/archive/r9.md`, `cs-ghidra/archive/r16.md` 1a): the disposition is the record's byte only (the actor's running modifier
  and the player's race, Personality, faction, bounty, disease and drawn-weapon terms need a player the Preview lacks,
  and SetDisposition/ModDisposition are not run); crimes only as the player's Attack and Killing (`cs-ghidra/archive/r48_crimes.md`); no werewolf actors (the guard rule reads
  PCKnownWerewolf only); actors keep room by a fixed radius, not collision. Pace: nothing sets an actor's sneak
  (ForceSneak is not run), and a flyer moves at its fly pace along the path grid, not in the air. Hello voice: the
  INFO's six condition slots and the player's factions are not evaluated (no dialogue state), and it needs the Editor
  open on an OpenMW setup.
- MWScript: GetEffect does not see worn constant-effect enchantments, potions or instant effects (`WgMagic.has`
  adds the running magic effects).

## MWScript compiler

- **Wait for G7:** his compiler goes into the tes3 crate; then drop our MWEdit port (`editcore::mwscript`) after
  running both on `MwEditScriptTest.esp`.

## MCP server (`viewer-shell/mcp`, `PLAN.md`)

Open questions and Static's decisions, not gaps:

- **Reachable from the GUI:** handing the server the program's own transport for the downloads in place of
  `updates::Net`; and `--mcp-headless` (the window hidden, for the cloud tests of the next steps).
- **Demo driving (PLAN step 8):** a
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
- The 40 corpus meshes at NIF 4.0.0.0 (patch 0028): the game reads 4.0.0.0 to 4.0.0.2 alike (`cs-ghidra/archive/r19.md`);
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
- glam (`viewer-shell/GLAM-PLAN.md`): a benchmark and a test on a
  real skinned fixture (Robin's `fixture/`).

**Dialogue, left on 2026-12-23:** the "all topics" switch belongs in Play's options, not the dialogue window; the pressed colors of links and choices; `AF_SaveTarhielCheck` (AFFresh.esm) wrote its journal entry because `GetPos` of an object in no loaded cell answers 0 (likely; fixed only for objects a script has found once: `73_wg_scripts.js` `target`), and `Disable` on such an object, as the `Startup` script does by the dozen, is lost instead of kept for when its cell loads; clickable words in the journal; the book and scroll sounds; the barter gold's stamp and the window closing after an accepted offer (`cs-ghidra/archive/r52_services.md` 2).
