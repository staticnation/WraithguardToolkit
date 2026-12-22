# r50: the game's menus, HUD, key map and load screens (Ghidra, `/CS-Ghidra/Morrowind.Original.exe`, read-only)

Facts in my own words, with addresses; H / M / L = confidence. Written for Play P1 (`PLAY_PLAN.md` 2.6, 4). No game
text, art or code is copied: the Preview reads the install's files at run time.

**Read further in `r58_menus.md`** (each menu's layout, `[MenuStates]`, the fonts). It corrects two things here: the bar color
ids are one higher (0x80f9 health, 0x80fa magic, 0x80fb fatigue; 0x80f8 is `color_npc_health`), and `[MenuStates]` holds sizes
and shares of the free room, not corners.

## 1. Where the menu layouts live: in code, not in data  [H]

- No menu layout file exists. Every menu is built by a C++ builder that creates elements one call at a time
  (`UiElement_createBlock / createRect / createLabel / createImage / createNIF / createWidget`, sizes by `setWidth`,
  `setHeight`, `setAutoWidth`, `setAutoHeight`, properties by `setProperty_00581f30`). Example: `ui_buildMultiMenu2`
  (0x5f3180) builds the HUD; `ui_buildDialogMenu2` (0x5be...), `ui_buildMagicMenu2` (0x5e0...), `ui_buildStatReviewMenu3`
  (0x62d...) are the same kind. So a menu's structure and its proportions are facts from the builders, not from a file.
- `r46_tables.md` Table A (the `ui_init_*` stubs at 0x593a40-0x64c150) only registers element names:
  each stub passes a name string to `ui_registerID` (0x58df10) and stores the returned 16-bit id in a global (for
  instance `ui_init_MenuMulti_fillbars_layout` 0x5f2ab0 stores into 0x7d4b3e). Names are ids, not layouts.
- What IS data, read from the install: textures (`Textures\menu_*.tga`, `Textures\Tx_menubook_*`, `Textures\compass.tga`),
  NIF borders (`menu_thin_border.NIF` 0x7b4680, `menu_thick_border.NIF` 0x7b4274, `menu_rightbuttondown/up.NIF`,
  `Menu_Book.NIF`), icons (`Icons\...`, with `Icons\Default Icon.tga` as the fallback when a path does not resolve:
  format strings 0x775a78, 0x775a64), fonts (`%s\%s.fnt` 0x7766dc under `Data Files\Fonts` 0x775dd0, with a `.tex` per
  font page: `%s\%s.tex` 0x775dc4), colors and font names from `Morrowind.ini` (section 4), a few strings from GMSTs.
- Window positions the player moved are saved to Morrowind.ini `[MenuStates]` (name 0x7b4314): one line per menu,
  `MenuName=<version 1.7> <8 fractions of the screen> <3 flags>` (the values in a stock file: MenuStat, MenuMagic,
  MenuMap, MenuInventory, MenuConsole, MenuDialog, MenuBarter, and `-` pairs for stacked menus). Fractions are of the screen
  width and height. Play may read them to place the HUD windows exactly as the player left them. The reader and the
  meaning of each of the 8 numbers (position and size, normal and pinned) were not traced: M that they are
  x, y, w, h twice (docked / floating).

## 2. The HUD (MenuMulti), from `ui_buildMultiMenu2` 0x5f3180  [H on numbers, M on nesting]

- The menu is a full-screen fixed frame: width and height are the screen's (`DAT_007c67dc + 0x78 / 0x7c`).
- Bars (`ui_createFillBar` widget, `PartFillbar_*` names): health, magicka and fatigue bars are each **65 x 12**
  (0x41 x 0xc); a fourth 65 x 12 bar with the next color (the swim / breath bar, `MenuSwimFillBar`; and a
  `MenuMulti_npc_health_bar` for the target). Bar colors are the INI's `[FontColor]` entries by font-color id:
  0x80f8 = `color_health`, 0x80f9 = `color_magic`, 0x80fa = `color_fatigue`, 0x80fb = `color_misc` (the ids follow the
  INI's order; the fill and the red / green / blue are read through `ui_selectFontColour{Red,Green,Blue}`). Stock:
  health 200,60,30; magicka 53,69,159; fatigue 0,150,60; misc 0,205,205.
- The three bars sit in one block (`MenuMulti_fillbars_layout`), stacked top to bottom as health, magicka, fatigue in the
  build order; the block is anchored to a screen corner by the property pair at 0x5f57b0 (the corner value was not
  decoded: M). Players know it as the bottom-left cluster; Play uses that.
- Weapon and magic quick slots (`MenuMulti_weapon_layout`, `MenuMulti_magic_layout`): each a **36 x 36** thin-border NIF
  frame holding a **32 x 32** icon (the item's icon, `Icons\...`, or `Textures\menu_icon_magic_mini.tga` for a spell),
  with a **36 x 6** fill bar under it. The weapon bar shows condition (`color_weapon_fill`), the magic one the charge
  (`color_magic_fill`). The selected-enchantment icon sits on the item (`MenuMulti_enchantment_icon`).
- Sneak indicator (`MenuMulti_sneak_icon`): a 32 x 32 image `Icons\k\Stealth_Sneak.tga` (path 0x7b8ec4) in a thin border,
  hidden until sneaking.
- Local map (`MenuMulti_map_layout`): a **65 x 65** thin-border frame containing a map pane and
  `Textures\compass.tga` as a rotating image centered in it (the compass image has its pivot at -99 / -99 pixels, i.e.
  it is drawn larger than the frame and clipped). The map pane is the cell map the game renders to a texture.
- Notification (`MenuMulti_weapon_magic_notify`, `MenuMulti_map_notify`) timers: the name of the selected weapon or
  spell, and the cell name, appear briefly after a change (timers `MenuMulti_weapon_magic_timer`, `MenuMulti_map_timer`;
  durations not traced).
- Messages: `MenuMulti_help_box` with a left, center and right help line (`MenuMulti_left_help` ...); the tooltip
  delay is the INI/registry `Help Delay` (0x785454; GMST `sMenu_Help_Delay`).
- Fonts: INI `[Fonts]`: Font 0 `magic_cards_regular` (the HUD and menus' default), Font 1 `century_gothic_font_regular`,
  Font 2 `daedric_font`; each `.fnt` is 14632 bytes and refers to up to a few `.tex` pages in `Data Files\Fonts`.

## 3. Crosshair and the activate tooltip  [M]

- Crosshair: a NIF, `<Meshes>\menu_target.nif` (format 0x777080, scene node "Center Target" 0x777040; load failure
  text 0x777050), loaded in `TES3Game_initialize` (0x4188c1) and drawn at the screen center in the "Menu" camera
  scene (`Menu Camera Root` 0x777210). It is a mesh, so Play reads `Meshes\menu_target.nif` through its normal NIF path.
- Activate tooltip: the game's tooltip system (`PartHelpMenu_*`, 0x7bcd88...) shows a name block, with value, weight and
  condition rows, in a thin border; the delay is `Help Delay`. Exact rows per item type were not traced (L): Play
  shows the name, the Locked / Trapped lines and value / weight with the game's border and font.
- Activate reach: GMST `iMaxActivateDist` (name 0x79ed1c; read from the load order's GMSTs, the Preview's `game_settings`).

## 4. Colors and fonts from Morrowind.ini  [H]

`[FontColor]` (name 0x7b4258) carries, as `r,g,b`: `color_normal`, `_over`, `_pressed`, `color_active`, `color_disabled`,
`color_link`, `color_journal_link`, `color_journal_topic`, `color_answer`, `color_header`, `color_notify`, the `color_big_*`
set, `color_background`, `color_focus`, `color_health`, `color_magic`, `color_fatigue`, `color_misc`, `color_weapon_fill`,
`color_magic_fill`, `color_positive`, `color_negative`, `color_count`. The HUD and tooltips in Play read these at run time.
`[Question 1]` to `[Question 10]` hold the class quiz (for the later character creation; it is not in GMSTs).
`[Fonts]`, `[Cursors]` (`Cursor n=` names into `Meshes\Cursors` NIFs: format 0x775a0c, 0x775a20, 0x775a28) and `[Movies]`
(`Company Logo`, `Morrowind Logo`, `New Game`, `Loading`, `Options Menu`: `.bik` names under `Data Files\Video`) are the other
UI facts the INI holds.

## 5. Keys and mouse: NOT in Morrowind.ini; in the Windows registry  [H]

Static's plan said "`[Input]` in Morrowind.ini". The exe has no such section. `saveKeybinds` (0x406430) and
`loadKeybinds` (0x406510) use `HKEY_LOCAL_MACHINE\Software\Bethesda Softworks\<name>` (format 0x7855ac, the key string
at [0x7c6cdc]+4), the value `Controls Version` (DWORD 100; a different number makes the loader skip the keys), and one
DWORD per action named below. `writeRegistrySettings` (0x4293a0) saves the other settings in the same key (Screen X /
Y, Render Distance, Master / Voice / Effect / Footsteps / Media Volume, 3D Sound Quality, Shadows, Use Best Attack,
Quick Save Rest, Help Delay, HUD Style, Menu Alpha, Mouse Flip Y, Cursor Off, AIDistance, Difficulty, Subtitles,
Mouse Sensitivity, Horizontal Sensitivity). OpenMW and a clean Morrowind.ini carry none of it, so Play uses the
defaults below unless a registry export is supplied (a Windows-only reader is a later addition).

- The 34 actions, in index order (the registry value names, table 0x775768): 0 Forward, 1 Back, 2 SlideLeft, 3 SlideRight,
  4 Use, 5 Activate, 6 Ready Item, 7 Ready Magic, 8 Crouch/Sneak, 9 Run, 10 Always Run, 11 Auto Run, 12 Jump, 13 Next
  Weapon, 14 Prev Weapon, 15 Next Spell, 16 Prev Spell, 17 Toggle POV, 18 Menu Mode, 19 Journal, 20 Rest, 21 Quick Menu,
  22-31 Quick1..Quick10, 32 QuickSave, 33 QuickLoad. Three fixed ones follow (keybindTest 0x406f40, 0x22-0x24):
  scan code 0x01 (Esc), 0x29 (the key left of 1: the console), 0xb7 (Print Screen) tested on the keyboard device.
- Each action has two slots of (code, device): slot 1 at struct+0x1b3c + 16 x index (code) and +0x1b40 (device); slot
  2 at +0x1b44 / +0x1b48. Device 0 = keyboard (DirectInput scan code), 1 = mouse (button 0-7; wheel 8 = up and 9 =
  down per `getKeybindDisplayString` 0x4072bd), 2 = joystick (button). Slot 2 is tested only when the joystick is enabled
  (this+0x18f0; `keybindTest`). The registry DWORD packs bytes high to low: slot 1 device+1, slot 1 code+1, slot 2
  device+1, slot 2 code+1 (0 = unset); `loadKeybind` (0x407650) undoes it.
- Defaults (`resetControls` 0x4073b0), keyboard scan codes in hex (DirectInput): Forward 11 (W), Back 1F (S), SlideLeft
  1E (A), SlideRight 20 (D), Use mouse button 0, Activate 39 (Space), Ready Item 21 (F), Ready Magic 13 (R), Crouch/Sneak 1D
  (left Ctrl), Run 2A (left Shift), Always Run 3A (Caps Lock), Auto Run 10 (Q), Jump 12 (E), Next Weapon 1B (]),
  Prev Weapon 1A ([), Next Spell 0D (=), Prev Spell 0C (-), Toggle POV 0F (Tab), Menu Mode mouse button 1, Journal 24 (J),
  Rest 14 (T), Quick Menu 3B (F1), Quick1..Quick9 02..0A (1..9), Quick10 0B (0), QuickSave 3F (F5), QuickLoad 43 (F9).
  Joystick slot 2 defaults: button 1 Use, 0 Activate, 2 Ready Item, 3 Ready Magic, 4 Crouch, 5 Run, 6 Jump, 9 Toggle POV,
  7 Journal, 8 Rest.
- Mouse look: `Mouse Sensitivity` and `Horizontal Sensitivity` (registry), `Mouse Flip Y` (byte); the INI `[General]` also has
  `Flip Control Y`. The sensitivity units and defaults were not traced (L): Play uses a 1.0 scale as a setting.

## 6. Collision rules (P1 slice 3)  [H]

- Slope: the walkable-slope limit is the angle at 0x7b2024 = **46 degrees** (read as the float 46.0); the world object
  (`MobManager_ctor` 0x563240) stores it at +0x20 and cos(46 deg) = 0.6947 at +0x1c. `FUN_00552290` (the per-frame
  ground clamp, "GUESS_ClampActorToGround" neighbor) finds the drop point (`FindDropPoint`), normalizes its normal,
  and counts the floor as standing ground only when normal . (0,0,1) > that cosine; steeper floors count as not
  walkable (the actor keeps falling / slides; the code takes the "unsupported" branch).
- Step height: the float 32.0 at 0x7b1e1c. `MACT_setupCollision` (0x52b9d0) builds an actor's collision as the union of
  two boxes: a lower "step box" and an upper body box that starts 32 above the feet; if the body's height minus 32 is
  not positive the game logs "Step box height of 0" and drops the actor's collision. The clamp (`FUN_00552290`) lets an
  actor step onto a floor up to 2 x 32 = 64 above its feet (the string "ignoring clamp for object over 2*stepheight above
  actor's footpoint", 0x7b1b44) and treats being within 64 (the float at 0x7b1e18) of the floor as grounded, farther as
  airborne (falling begins).
- Gravity -627.2 and terminal -4005.5 are already used (r16, r26, r28). Water: the actor's feet are put at the water
  level minus 2.5 when swimming (the clamp's `getWaterLevel - 2.5`).

## 7. Load screens and videos

See `r50_play_research.md` (sections 1 and 2): the video player, which `Splash` image is picked, the loading bar, and
that a door or teleport change shows the bar with a fade and no splash.

## 8. Not yet read (the next Ghidra pass)

Third-person camera distance, zoom step and collision (no GMST names the constants; the `Toggle POV` handler is the
entry); the menu tooltip rows per item type; the HUD block's corner anchor value (0x5f57b0 and neighbors); the
`[MenuStates]` field meaning; the sensitivity defaults; door swing time and sound ids.
