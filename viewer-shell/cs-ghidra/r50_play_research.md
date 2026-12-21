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

`game_startNewGame` reads `[PreLoad]` `Cell0`, `Cell1`, ... from Morrowind.ini; for each non-empty value it loads that
cell (an exterior cell through the starting-cell loader, an interior at 0,0,0), and **after the first one** it plays the
`New Game` movie (blocking loop, Esc allowed). If `[PreLoad]` has no `Cell0`, no cell is preloaded and **no intro movie
plays**. Whether the retail ini has `Cell0` is not read here (the install is not reachable from this session): this is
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
