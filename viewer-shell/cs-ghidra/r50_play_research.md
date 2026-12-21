# R50: Play mode research (video player, load screens, character creation, new game)

Read-only Ghidra pass for the Play mode (`viewer-shell/PLAY_PLAN.md`). Programs: `/MW/Morrowind.Original.exe` (Astra
names, typed, parameter names) and `/CS-Ghidra/Morrowind.Original.exe` (same addresses). Morrowind.esm data was read
through the Editor's own record tools (the served load order has mods on top; where a mod wins, only the vanilla
behavior the mod leaves intact is stated, and it is said so). Facts only: no code copied, no game text quoted; GMSTs
are named, not quoted. Confidence: H = read in the code or data and the readings agree, M = read once or inferred from
structure, L = guess. "Unread" lists what would settle the rest.

Menu and HUD layouts and the Morrowind.ini key bindings are `r50_ui.md` (another agent), not repeated here.

## 1. The video player

### 1.1 The classes and the call chain (H)

- `LoadScreenManager` (game object at `TES3Game+0x108`; ctor 0x4586c0) owns a `CutscenePlayer` (ctor 0x424c00, vtable
  0x7467a0). The manager's state word: 0 = nothing shown (black), 1 = a movie is playing, 2 = a splash image is up,
  3 = normal play (no cover).
- Entry: `LoadScreenManager::startMovie` 0x4587e0 (7 args: file name, close-on-Esc flag, repeat flag, run-on-own-thread
  flag, "state after" flag, 2 unused-looking flags incl. pause-music). It clears the splash, clears the camera, calls the
  player's vtable `openBink` (slot 3, 0x424cd0) and, if the player reports state 2 or 3, sets the manager state to 1.
- Per frame: `LoadScreenManager::render` 0x458910. In state 1 it pumps the Windows message queue (PeekMessage /
  Translate / Dispatch until empty), then calls the player's `decodeFrame` (vtable slot 1, 0x4252e0). If the player is no
  longer in state 2 or 3 it calls `stopMovie` 0x458cc0.
- `openBink` 0x424cd0: builds `Data Files\Video\<name>` and calls `BinkOpen`; if that fails and a CD drive letter is
  known (global 0x7c6d8c), tries `<drive>:\Video\<name>`; if both fail it shows the "could not find the movie" error
  box and the player stays in state 1 (closed). It scales the video to the screen (screen width and height divided by the
  video's, so it fills the screen, not letterboxed: M, from the two divisions), allocates two textures and a D3D state,
  unpauses Bink, sets player state 2. A second `openBink` while one plays (state 2 or 3) does not replace it: it opens the
  new file and queues it behind the current one (an 8-byte list entry: Bink handle + flags). So back-to-back movies chain.
- `decodeFrame` 0x4252e0, one call per `render`: (a) if close-on-Esc is on, read the key state and test the fixed Esc
  key for "pressed this frame": if so, close (below) and stop; (b) `BinkWait`: if the next frame is not due, return and do
  nothing (the caller just spins; there is no Sleep in the loop); (c) `BinkDoFrame`, copy the frame into the textures
  (`BinkCopyToBuffer` path), begin scene, draw one full-screen quad, end scene; (d) if repeat is off and the frame number
  equals the frame count: close; else `BinkNextFrame`. (e) the music rule (1.4).
- `close` (vtable slot 5, 0x424ff0): `BinkClose`, then either starts the next queued movie (restoring its
  close-on-Esc / repeat / pause-music flags) or releases the D3D textures and state and goes to player state 1 (closed);
  it also unpauses the music (`AudioController::MediaUnpause`) when the movie had paused it.
- Player states (word at +0x4c): 1 closed, 2 playing, 3 paused (`CutscenePlayer_pause` 0x424fb0 toggles with
  `BinkPause`), 5 = dead/disabled (every method returns at once).
- An optional thread: when `startMovie`'s thread flag is set, a thread (`PlayerThreadFunction` 0x4244a0) calls
  `decodeFrame(1,1)` in a loop with `Sleep(1)` while the player is in state 2 or 3. All five callers pass the flag as 0
  (checked in their argument pushes), so no shipped path uses it. (H for the five callers; the thread is unused in
  normal play.)

### 1.2 `PlayBink` (script) (H for the mechanics, M for the argument meaning)

- Function table entry 0x7aa53c, opcode 0x1155; handler reached through the jump table 0x50d648 (index 0x155) at 0x50cb2c;
  the call into `startMovie` is at 0x50cc2a.
- Script syntax in the data: `PlayBink "<file>" <0 or 1>`; the only vanilla caller found with its text is the ending: the
  script on Azura's disabled copy plays `mw_end.bik` with the second argument 1, after disabling player controls, then
  gives the ring and sets the journal. The compiler error string says the file name is required.
- The second argument becomes the byte global 0x7ceba8 (the script parameter parser writes it; the handler reads it
  right before the call): nonzero = close-on-Esc on. So `1` means "the player may skip with Esc", `0` means unskippable (M:
  the global is written by the shared parameter reader, not read in PlayBink-specific code; the ending script's use of 1
  agrees).
- What the handler does, in order (H):
  1. Reads the game's volume settings (three byte values: effects, footsteps and voice-class channels, by the three getters at
     0x50e410, 0x50e450, 0x50e490, and the music volume as a float) and sets all four to 0. The video's own sound is the
     Bink library's, not these channels, so it is still heard (M: Bink's sound system calls were not traced).
  2. `switchToInteractiveState(1)` on the manager (stops any movie, drops the splash, state 3), then a state-reset call
     (0x50fc70).
  3. `startMovie(file, closeOnEsc, repeat 0, thread 0, stateAfter 0, 0, pauseMusic 1)`: pause-music is ON, so the
     background music is paused for the video (`MediaPause`) and resumed when it closes.
  4. A blocking loop: while the manager's movie player is still playing (0x50fc90 true), call
     `render(renderSplash 1, readEscKeyState 1, renderMenu 1)`.
  5. Restores the four volumes it saved.
- So the script call does not return until the video ends or Esc is pressed (if allowed). H.

### 1.3 Does the world stop? (H by structure)

`PlayBink` runs inside the script interpreter on the main thread and spins in `render`, which draws only the video
(and pumps messages). The main loop is not entered, so while a video plays: the game clock (GameHour and the day
counters advance in the per-frame update), AI, physics, other scripts (global scripts and local scripts run from the
frame update), animations, the weather and the sound system update all stop; player input is not read except the Esc
test; the window stays responsive to the OS (messages are dispatched). One caveat (M): the script that called
`PlayBink` resumes on the next statement, so anything after it runs the same frame the video ends.

### 1.4 Music and sound (H unless noted)

- `PlayBink`, the new-game intro and the startup logo pass pause-music = 1: the music is paused at open (`MediaPause`)
  and unpaused at close. The main-menu logo and the credits pass 0.
- In `decodeFrame`, when pause-music is 0 the music system is given a turn each frame (`MusicEvent`); if the music is
  not playing, the music volume is above 0.001 and `CharGenState` is 0, it starts the title track
  (`Data Files/Music/Special/morrowind title.mp3`). That is how the menu logo gets its music.
- Volumes are muted only by the `PlayBink` handler (1.2 step 1); the other callers do not touch them.

### 1.5 Where each video starts (H)

| Video (default file) | Ini key | Caller | When | Esc | Music |
|---|---|---|---|---|---|
| `mwind_logo.bik` | `[Movies] Company Logo` | `TES3Game_initialize` 0x417880 (call at 0x418f03) | at startup, before the menu | yes | paused |
| `mw_logo.bik` | `[Movies] Morrowind Logo` | `ui_mainMenu` 0x5fc540 (call 0x5fc90a) | the first time the main menu opens in a run, when `CharGenState` is 0 and the intro-done flag (`tes3_isIntroDone`) is not set | yes | not paused; title music plays |
| `mw_intro.bik` | `[Movies] New Game` (M: key string not separately confirmed) | `game_startNewGame` 0x5faea0 (call 0x5fb4b8) | new game, inside the `[PreLoad]` loop (1.6) | yes | paused |
| `mw_credits.bik` | `[Movies] Credits` | `ui_MenuOptions_CreditsButton_onClick` 0x5fd740 (call 0x5fd7c4) | the Credits button on the main menu | yes (flag word M) | not paused |
| `mw_end.bik` and any script's file | n/a | `PlayBink` | scripts | script's 2nd argument | paused |

- No `mw_menu` file name exists in the program: the main-menu video is `mw_logo.bik`. The three defaults are the
  `GetPrivateProfileString` default values, so the ini can rename them.
- Main menu (`ui_mainMenu`): after the logo finishes (or Esc), it sets the intro-done flag, stops the movie, and shows the
  static splash `Textures\menu_morrowind.tga` (the pattern `%s\menu_morrowind.tga` with the texture folder). The menu
  buttons are laid out with the movie behind them.
- The game never plays a video from the looped path: `repeat` is 0 at all five callers (H).

### 1.6 New game and the intro video (H for the code, M for what the install does)

`game_startNewGame` reads `[PreLoad]` `Cell 0`, `Cell 1`, ... (the exe formats `Cell %d`, with a space) from Morrowind.ini; for each non-empty value it loads that
cell (an exterior cell through the starting-cell loader, an interior at 0,0,0), and **after the first one** it plays the
`New Game` movie (blocking loop, Esc allowed). If `[PreLoad]` has no `Cell 0`, no cell is preloaded and **no intro movie
plays**. The retail ini has `Cell 0=Imperial Prison Ship` (read from the install for wg_video_1), so this is
what decides whether Play shows the intro. After the loop: `switchToInteractiveState`, `CharGenState` = 1, and
`ProcessGlobalScripts` (the `Main` script then starts chargen, topic 4).

### Unread (topic 1)
- Bink's sound path: which calls open the DirectSound output and whether Bink volume follows the game's volume setting
  (`BinkSetSoundSystem`/`BinkOpenDirectSound` callers not traced).
- The exact meaning of the "state after" flag (byte at +0x28: 0 after the movie for the new-game intro, 3 for others).
- Whether `maybeRepeat`/credits flags equal what the table shows (the credits call has one extra push).
- The retail `Morrowind.ini` `[Movies]` and `[PreLoad]` sections (read the install's ini to settle 1.5 and 1.6).

## 2. Load screens

### 2.1 Which splash image (H)

- `LoadScreenManager::initLoadScreens` 0x459a10 (from the ctor) lists `Data Files\Splash\*.tga` with FindFirstFile. Loose
  files only (the archives are not searched). It builds two copies of the list, tagged pass 0 and pass 1 (the same files
  twice; M that the second search pattern is the same string: all four FindFirstFile calls use the one pattern at 0x787938).
- `getRandomSplashScreen` 0x459830 (flags 1 and 2, callers pass 3): alternates between the two pass tags on successive
  calls; picks a random index (game RNG times the time value, modulo the total), tries up to twice the list size for an
  entry with the wanted pass tag that is not the last one shown for that tag, else takes the one after the last. Result:
  `Data Files/Splash/<file>`; an empty string when the folder is empty. So: a random `.tga` from `Data Files\Splash`, not
  repeating the previous pick, no list in Morrowind.ini and no weighting by place or region.
- `skipLoadingScreens` 0x459c70 always returns 0 (a stub): loading screens are never skipped by an option.

### 2.2 Showing it and how long (H)

- `displaySplashScreen` 0x458dd0: stops any movie, then builds a full-screen 4-vertex polygon with the image as its
  texture (it covers the whole screen; the image is stretched, not letterboxed; M from the 0..1 vertex data); manager
  state 2. If the file is missing: "Splash screen image not found" error and state 0.
- `loadSplashTexture` 0x459420 swaps the texture on the existing polygon (if state is 2) or calls `displaySplashScreen`.
- It stays until `switchToInteractiveState` 0x4599e0 (state 3). There is no minimum time.
- During a long load, `ui_loadingScreenUpdate(percent)` 0x4c7d90 updates the bar, and if the splash is up it adds the frame
  delta to a timer; when the timer is above 5.0 seconds it picks a new random splash, swaps it in and resets the timer. So a
  splash changes every 5 seconds of loading, and a short load shows one image.

### 2.3 The progress bar (H)

`ui_showLoadingMenu(text, progress)` 0x5ded20 builds the `MenuLoading` menu (a label and a fill bar, element
`MenuLoading_fill` with the fill-bar "current" property); `ui_updateLoadingBar(percent)` 0x5def50 sets the fill from 0
to 100 and relayouts. Position: bottom-right (x 0.87, y 0.91 of the screen) normally, centered (0.5, 0.5) when the
`MenuNotify3` help-layer menu is up (M: read once). The label text is a GMST: `sLoadingMessage2` for an interior change,
`sLoadingMessage3` for an exterior grid load; the new game uses a literal "Loading..." string; `sLoadingMessage1` was not
traced to its caller (M). The cursor is hidden while it shows.

### 2.4 What triggers which (H)

| Trigger | Full-screen splash | Bar | Other |
|---|---|---|---|
| Interior door / teleport into an interior (`cellChangeToInterior` 0x489050) | no | yes (`sLoadingMessage2`) | a 1.0 second fade out before and fade in after (the Fader), the bar is destroyed when done |
| Exterior grid load (`loadCellsInGridRadius` 0x48eb70, `processBackgroundCellLoad` 0x48f5f0) | no | yes (`sLoadingMessage3`), at 0% then 100% | the background loader thread does the work |
| Interior to exterior and exterior to exterior steps | no | the same grid-load bar when cells must load | |
| New game (`game_startNewGame`) | yes, random | yes | splash first, then the preload loop |
| Load a save (`loadGameIngame` 0x4c4800, `loadGameMainMenu` 0x4c4eb0, `loadSaveGameCommonCode` 0x4c54c0) | yes, random | yes (`ui_loadingScreenUpdate` steps in the loader: dialogue sort, ref resolve) | |
| Starting up the game (`TES3Game_initialize`), quick-start | yes | yes | |
| Saving (`saveGame2` 0x4bbc30 calls `loadSplashTexture` too) | M: it swaps the splash only if one is already up | | not traced |
| Plain cell-to-cell exterior walking | no | only when the loader must stop and load (`loadCellsInGridRadius`) | |

So the Splash art is for new game, loading a game and starting up; **door and teleport changes show only the bar
with the fade, not a Splash image** (this corrects the PLAY_PLAN line "Splash art shows at cell changes").
The 5-second cycle matters only for the long loads.

### Unread (topic 2)
- Whether `saveGame2` shows a splash of its own when saving (its callee list has the splash functions but the path was not
  decompiled in full).
- Which `sLoadingMessage1` caller exists and the precise texts per step of a save load.
- The splash's aspect handling on non-4:3 screens (the quad is full-screen by its vertex data; a widescreen-patch
  could change it).

## 3. Character creation

### 3.1 The order (H for the script calls, read from Morrowind.esm; a mod in the served order, `nopopup-chargen.esp`,
### comments out the message boxes in some of these, so the box texts and waits were not checked against vanilla)

| Step | Script | What happens | Function opened |
|---|---|---|---|
| 0 | `Main` then `CharGen` | when `CharGenState` is 1, `Main` starts `Startup`, `VampireCheck` and `CharGen`. `CharGen` disables player controls, jumping, view switch, vanity, fighting and magic, moves the player to `Imperial Prison Ship` at 61, -135, 24 facing 340, forces weather 1 in the Bitter Coast Region, sets `CharGenState` to 10 and stops | |
| 1 | `CharGenNameNPC` | after at least 1 s the prisoner speaks | `EnableNameMenu` |
| 2 | `CharGenWalkNPC` | the guard waits 8 s, walks to the player, speaks, `EnablePlayerControls`, escorts up to the stairs | |
| 3 | `CharGenBoatNPC`, `CharGenBoatWomen` | barks within 180 units | |
| 4 | `CharGenRaceNPC` | the dock guard walks to the plank; player within 108: controls off, speaks | `EnableRaceMenu`; 1.5 s later speaks, controls on |
| 5 | `CharGenClassNPC` | within 100 (or on activate): disables the ship and dock objects, controls off | `EnableClassMenu`, 1 s, `EnableBirthMenu`, 1 s, `EnableStatReviewMenu`, then `EnableStatsMenu`, controls on, `StartScript RaceCheck`, enables the papers object, then view switch and vanity |
| 6 | `CharGenStatsSheet` | picking up the papers | `EnableInventoryMenu`, fighting, magic |
| 7 | `CharGenStuffRoom`, `CharGenDagger`, `CharGen_ring_keley` | tutorial items; the ring enables the magic menu | `EnableMagicMenu` |
| 8 | `CharGenDoorExit` | the door out of the first part of the office | enables stats, inventory, magic, map, fighting, magic |
| 9 | `CharGenFatigueBarrel` | courtyard, within 400 | `EnableMapMenu`, jumping, fighting, magic |
| 10 | `CharGenDoorExitCaptain` | exit only with the Caius package (`bk_a1_1_caiuspackage`) in the inventory: sets `CharGenState` to -1, enables every menu | |

- The writers of `CharGenState` found are the engine (1), `CharGen` (10) and the captain's door (-1) (M:
  `CharGenDisable` and dialogue results were not read). The chain between the steps is each script's own local `state`
  and the player's distance, not `CharGenState` (H).
- The main menu shows the Save buttons only when `CharGenState` is -1, the Return button only when it is not 0, and hides
  Credits when it is not 0 (`ui_mainMenu` 0x5fc540, H).

The menu functions (opcodes 0x1126-0x1129 and 0x1160): name 0x5f8490, race 0x60bcb0, class choice 0x5b0870,
birthsign 0x5aaa20, stat review 0x62ce60 (H).

### 3.2 What each menu sets

- **Name** (`ui_MenuName_onOK` 0x5f8090): an empty name is not accepted; the menu closes only with text and shows
  `sNotifyMessage37` (M: which branch shows it was not followed).
- **Race** (`ui_MenuRaceSex_changeRace` 0x60bb60, `changeSex` 0x60b9b0, `changeFace`, `changeHair`, `onClickOK`
  0x60b750): each change writes the player's base NPC record at once (`setRaceById` 0x4d7750, the female flag, head,
  hair). OK rebuilds the player's body, unequips and re-equips, sets up the cameras and adds the player to collision. No
  attribute or skill is computed here (H). Height and weight come from the race record by sex (`Race::getHeight` 0x4a7ea0,
  `getWeight` 0x4a7ec0), used for the model scale, the collision shape, the camera height and the actor size (H).
- **Class** (`ui_showClassChoiceMenu`): three routes, quiz (3.4), pick from a list, or create (3.5); each ends in
  `setClassById` 0x4d77d0 on the base NPC. No stats yet (H). The pick list shows the classes with a set flag, which is
  taken to be the record's playable flag (M: the decompiler mistypes the field).
- **Birthsign** (`ui_MenuBirthSign_onOK` 0x5a9150): **this is where the character is computed** (H). In order: retire and
  process running magic; set level to 1; `calcActorAutoSpells` 0x4d78f0 (despite the name it computes attributes, skills,
  health, magicka, fatigue and the starting spells into the base NPC record); copy them to the mobile player
  (`setupDataFromNPC` 0x54ccc0); apply permanent abilities (`activatePermanentAbilitiesDiseases`: race and birthsign
  abilities); process magic. The birthsign record only contributes spells; it changes no base stat directly.
- **Stat review** (`ui_showStatReviewMenu` 0x62ce60): runs `calcDerivedStats` and shows the result; its race, class and
  birthsign entries reopen those menus, and OK on the birthsign recomputes (`ui_MenuBirthSign_onOKWithStatReview`
  0x5a9300) (M for the edit buttons: the handlers were listed, not read).
- There is a second path in the birthsign OK: a flag byte moves the player to Seyda Neen (-10198.9, -71534.2, 232,
  heading 0.785). What sets it was not read; it looks like a quick-start aid (L).

### 3.3 The numbers (`calcActorAutoSpells` 0x4d78f0; the same routine builds auto-calculated NPCs) (H)

Level `L` = level - 1, so 0 at creation. Attribute order: Str, Int, Wil, Agi, Spd, End, Per, Luck.

- **Attribute** = the race's value for the sex, + 10 if it is one of the class's two favored attributes, + for each skill
  governed by it: `L` if a major skill, `L x 0.5` if minor, `L x 0.2` otherwise; capped at 100, rounded.
- **Skill** = major `L + 30`; minor `L + 15`; other `L x 0.1 + 5`; + `L x 0.5 + 5` if the skill's specialization is the
  class's; + the race's bonus for that skill (up to 7 pairs); capped at 100, rounded. So at creation: 30 / 15 / 5, +5 for
  specialization, + race.
- **Health** = (Strength + Endurance) / 2, rounded down, + `L x k`; `k` = 4, or 5 if Endurance is favored, then + 1 for a
  Combat class, - 1 for a Magic class. At creation: (Str + End) / 2.
- **Magicka** = Intelligence x `fPCbaseMagickaMult` (the record with id `player`; `fNPCbaseMagickaMult` otherwise),
  truncated. Afterwards `calcDerivedStats` 0x527bc0 keeps the maximum at Intelligence x the actor's magicka multiplier,
  which the Fortify Maximum Magicka effect changes (M: the multiplier's base value was not read).
- **Fatigue** = Strength + Willpower + Agility + Endurance.
- **Encumbrance limit** = Strength x `fEncumbranceStrMult`.
- **Starting spells** (the player): from spell records of type Spell flagged as a player start spell; cost no more than
  the magicka; not already a race ability; every effect's governing skill or attribute at least `iAutoSpellAttSkillMin`;
  chance to cast at least `fAutoPCSpellChance`; at most `iAutoPCSpellMax` of them: once full, a dearer spell replaces the
  cheapest one.
- (NPCs, for reference: per-school limits `iAutoSpell<School>Max`, `fAutoSpellChance`, `iAutoSpellTimesCanCast`, and
  faction reputation from `iAutoRepFacMod` and `iAutoRepLevMod`.)

### 3.4 The class quiz

**Where the data is (H):** `.\Morrowind.ini`, not GMSTs. Sections `[Question 1]` to `[Question 10]` (format `%s %d`),
keys `Question`, `AnswerOne`, `AnswerTwo`, `AnswerThree`, `Sound`. `ui_showQuestionAnswerMenu` 0x6049c0 reads them with
`GetPrivateProfileString`; `Sound` is played on the player at voice volume x master volume. The retail values were not
read (the install was not reachable); Play reads them from the user's ini at runtime.

**Flow (H):** `ui_openGenerateClassQAMenu` 0x605220 shows question 1. Each question shows its three answers in one of
six orders (random number modulo 6). The category is fixed by the ini key, not by the position: `AnswerOne` = combat,
`AnswerTwo` = magic, `AnswerThree` = stealth (`ui_MenuQuestionAnswer_onClickAnswer` 0x605240). Ten answers, one point
each, so combat + magic + stealth = 10.

**Result (H; `ui_resolveClassImageAndGetClassID` 0x605390, branches checked against its three jump tables).** Take the
first rule that matches (C, M, S = the points):

| Test | Class |
|---|---|
| C >= 8 | Warrior |
| M >= 8 | Mage |
| S >= 8 | Thief |
| C = 7 | Warrior |
| C = 6 | S = 1 Barbarian; S = 3 Crusader; else Knight |
| C = 5 | S = 3 Scout; else Archer |
| C = 4 | Rogue |
| C <= 3, M = 7 | Mage |
| C <= 3, M = 6 | C = 2 Sorcerer; C = 3 Healer; else Battlemage |
| C <= 3, M = 5 | Witchhunter |
| C <= 3, M = 4 | Spellsword |
| C <= 3, M <= 3, S = 7 | Thief |
| C <= 3, M <= 3, S = 6 | M = 1 Agent; M = 3 Assassin; else Acrobat |
| C <= 3, M <= 3, S = 5 | M = 3 Monk; else Pilgrim |
| C <= 3, M <= 3, S = 4 (that is 3 / 3 / 4) | Warrior |

- There is no tie rule beyond this order. **Bard cannot come out**: its branch asks for S = 3 and M = 3 inside C <= 3,
  which ten points cannot give, and 3 / 3 / 4 falls to the Warrior default. Play should copy this.
- The class id is the text of the GMST for the class name (`sWarrior`, `sMage`, ..., `sSorceror`), so it is looked up in
  the class records by that text; a localized install carries matching ids. The result is applied with `setClassById`,
  then shown with `sMessageQuestionAnswer1` and the class name in `MenuClassMessage`.

### 3.5 Custom class (M unless noted)

`ui_buildCreateClassMenu` 0x5b8d40: name, specialization, two favored attributes, five major and five minor skills.
`charGen_validateCustomClass` 0x5baf70 (H): the two favored attributes must differ (`sNotifyMessage25`); no skill may
appear twice among the ten (`sNotifyMessage24`). OK (`ui_MenuCreateClass_onOK1` 0x5b9f50) also guards with
`sNotifyMessage26` and `sNotifyMessage10` (which fields they check was not followed), takes `sUserDefinedClass` as the
description when none is typed, adds the class to the class list and sets it on the player.

## 4. Starting a new game

`game_startNewGame` 0x5faea0 (H): creates the player and starts the scripts if there is none yet; holds `CharGenState`
at 0 while it disables the inventory, magic, stats and map menus, then restores it; clears the UI. When a game was already
going (the restored `CharGenState` not 0, or the player dead) it also clears the journal, resets cells, the map and every
altered record, reopens the masters, creates the player, the global variables and script ids again, and starts `Main` and
every StartScript record as global scripts. In all cases it then shows a random splash, runs the `[PreLoad]` loop with
the intro movie (1.6), sets `CharGenState` to 1 and runs the global scripts once.

- **Where:** not set by the engine. `CharGen` moves the player to `Imperial Prison Ship` (61, -135, 24, rotation 340)
  (H).
- **Time and date** (Morrowind.esm global defaults, H for the values): `GameHour` 9, `Day` 16, `Month` 7 (month index 7 is
  Last Seed, `sMonthLastseed`), `Year` 427, `TimeScale` 30. `DaysPassed` 0 (as the served order gives it: it is declared
  by Tribunal.esm and overridden by a mod there; M for retail). That the engine resets globals to these values on a new
  game is M (the record reset was not read through).
- **Globals set by the start itself:** `CharGenState` 0, then 1, then 10 by `CharGen`. `RaceCheck` sets the race global
  after the stat review.
- **Inventory and gold** (the `player` NPC record as Tribunal.esm gives it; M that nothing else adds at start): `common_shirt_01`,
  `common_pants_01`, `common_shoes_01`; gold 0. The record's race, class, attributes (30) and skills are placeholders that
  chargen overwrites. Everything else comes from the rooms (the captain's gold was not traced: it is a dialogue result).

## Unread (topics 3 and 4)

- The retail `Morrowind.ini` `[Question N]`, `[Movies]`, `[PreLoad]` sections: read the install's ini.
- The race and birthsign list filters (playable flags) and their sort order: read `ui_buildRaceMenu`'s list loop and
  `ui_buildBirthsignMenu` 0x5a8b10.
- Whether changing race or class from the stat review recomputes the numbers without the birthsign OK.
- The custom class guards `sNotifyMessage26` / `10` and the edit buttons of the stat review.
- The magicka multiplier's base value, and what resets globals on a new game.
- The vanilla (unmodded) texts of the chargen scripts with message boxes: read Morrowind.esm alone.
- The dialogue result that pays the release fee.
