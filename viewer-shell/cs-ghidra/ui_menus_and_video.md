# Menus, HUD, load screens and videos

This file covers the game's user interface as read in Ghidra: how menus are built and laid out (sizes, frames, parts,
colors, fonts), the saved window places in `[MenuStates]`, the HUD, message boxes and tooltips, the Menu Mode windows and
the inventory's paper doll window, dialogue, barter and service windows, the fixed-frame menus (character creation,
rest, level-up), the book, scroll and journal windows, the local and world maps with the fog of war, load screens and the
loading bar, the Bink video player and every place a movie starts, and the key map and the UI settings kept in the
registry and in Morrowind.ini. Each fact ends with [status; sources]. Status: settled (read in the program, high
confidence), corrected (a later round overturned an earlier claim; the fact given is the current one), open (not
settled: medium or low confidence, inferred, or unread). A source like r58_open §7 is section 7 of archive/r58_open.md.
Programs: the game means /Morrowind.Original.exe (unpatched) unless /Morrowind.exe (the Code Patch build) is named; the
CS is /TES Construction Set.exe. Open questions are gathered in OPEN.md.

All addresses below are in the game (`/Morrowind.Original.exe`; r50 and r58 read it as `/CS-Ghidra/Morrowind.Original.exe`,
same addresses). No game text, art or code is copied: the app reads the install's files at run time.

## 1. Where menus come from

### 1.1 Layouts are built in code, not read from data

- No menu layout file exists. Every menu is built by a C++ builder that creates elements one call at a time
  (`UiElement_createBlock`, `createRect`, `createLabel`, `createImage`, `createNIF`, `createWidget`; sizes by `setWidth`,
  `setHeight`, `setAutoWidth`, `setAutoHeight`; properties by `setProperty_00581f30`). Examples: `ui_buildMultiMenu2`
  0x5f3180 (the HUD), `ui_buildDialogMenu2` (0x5be...), `ui_buildMagicMenu2` (0x5e0...), `ui_buildStatReviewMenu3`
  (0x62d...). A menu's structure and proportions are facts read from its builder. [settled; r50_ui §1]
- The `ui_init_*` stubs (0x593a40-0x64c150, r46_tables Table A) only register element names: each passes a name string to
  `ui_registerID` 0x58df10 and stores the returned 16-bit id in a global (e.g. `ui_init_MenuMulti_fillbars_layout`
  0x5f2ab0 stores into 0x7d4b3e). Names are ids, not layouts. [settled; r50_ui §1]
- What is data, read from the install: textures (`Textures\menu_*.tga`, `Textures\Tx_menubook_*`, `Textures\compass.tga`),
  NIF borders (`menu_thin_border.NIF` 0x7b4680, `menu_thick_border.NIF` 0x7b4274, `menu_rightbuttondown/up.NIF`,
  `Menu_Book.NIF`), icons (`Icons\...`, with `Icons\Default Icon.tga` as the fallback when a path does not resolve: format
  strings 0x775a78, 0x775a64), fonts (`%s\%s.fnt` 0x7766dc under `Data Files\Fonts` 0x775dd0, a `.tex` per font page:
  `%s\%s.tex` 0x775dc4), colors and font names from Morrowind.ini (section 3), a few strings from GMSTs.
  [settled; r50_ui §1]

### 1.2 What the install holds for the menus

- `Textures\menu_thick_border_*`, `menu_thin_border_*`, `menu_button_frame_*`, `menu_head_block_*` (eight pieces each,
  the head block also `_middle`; 4, 2, 4 and 2 px thick), `menu_scroll_up / down / left / right / elevator` (32 x 32),
  `menu_bar_gray`, `menu_divider`, `menu_icon_*` (64 x 64), `compass`, `Textures\levelup\*`, `Textures\Birthsigns\*`.
  [settled; r58_menus §6]
- Which pictures the frame and scroll NIFs name was taken from the texture names, not read in the NIFs. [open (M); r58_menus §7]

Sources: [r50_ui](archive/r50_ui.md), [r58_menus](archive/r58_menus.md)

## 2. Layout rules every menu shares

### 2.1 Units, box model, text, place

- Units are screen pixels. Nothing scales sizes with the resolution; only limits are taken from the screen (0.85 of the
  view's width or height, or all of it). A higher resolution makes menus smaller. [settled; r58_menus §1]
- Box model: *border* is space outside an element's edge, *padding* inside it (counted from the outer edge, so a frame's
  own thickness counts in it). A side's own value wins when above 0, else the all-sides value. `width / height
  proportional` 1 shares what is left of the parent ("fill"); *auto* fits the content. Children run left to right unless
  *top to bottom* is set. `align` 0, 0.5, 1 puts them at the start, middle or end; -1 spreads them (first at the start,
  last at the end), which is how every "label ... value" row is made. [settled; r58_menus §1]
- Text is font 0 unless a font is set; no menu in r58 sets another. Labels take `color_normal`. [settled; r58_menus §1]
- A menu's place is counted from the screen's center, x to the right, y up. [settled; r58_menus §1]

### 2.2 The two frames

- Drag menu (`ui_createDragMenu` 0x63b5e0: inventory, stats, magic, map, dialogue, barter, container): background
  `color_background` at the Menu Alpha setting; a thick frame (`menu_thick_border.nif`); inside it the title row, then a
  second thick frame around the content. Title row: `menu_head_block.nif` left and right, each filling half of what the
  caption leaves; the caption between them with 10 left and right and 3 below, in `color_normal` (not the header color).
  Content: padding 4, 8 on top. Grab strips for sizing: 4 thick on all sides, corners 16 x 4 and 4 x 12. Least size
  50 x 50, most the screen. A click brings it to the front. [settled; r58_menus §1.1]
- Fixed frame (`ui_createFixedFrame` 0x642550: message box, persuasion, all services, rest, character creation,
  level-up): one thick frame, padding 10, no title row, centered, fits its content unless a size is set. Its heading is a
  centered label in `color_header`. [settled; r58_menus §1.1]

### 2.3 Parts

| Part | Built at | Numbers |
|---|---|---|
| Button | 0x639420 | `menu_button_frame.nif`; border 4, padding 3 left, 0 top, 8 right, 8 below: text + 11 wide, one line + 8 high; text `color_normal`, `_over`, `_pressed`; chosen (state 4) `color_active*`; off `color_disabled*` |
| Text to click | 0x64c180 | a label with the same nine colors, no frame |
| Vertical scroll bar | 0x646670 | 14 wide; 14 x 14 arrows (`menu_scroll_button_up / down.nif`), a thin-framed track, a 14 x 14 handle (`menu_scroll_scroller.nif`); all tinted 0.9, 1, 0.9 |
| Slider | 0x645eb0 | the same lying down, 14 high |
| Scroll pane | 0x648fd0 | thin frame, padding 4, fills; the bar hides when all fits (the inventory's stays) |
| Fill bar | 0x63e640 | thin frame, 200 x 20 unless set; `menu_bar_gray.tga` 2 px in, multiplied by its color; the text in the middle |
| Divider | many | `menu_divider.tga`, full width, border 8 |
| Item tile | 0x5cbcc0, 0x5cc910 | 44 x 44 background, the 32 x 32 icon at 6, 6, a half-transparent black copy of it 4 px down and right, the count at the bottom right in `color_count`, 10000 and up as thousands with a K |
| Tooltip | 0x63f620 | thin frame, padding 6, least 50 x 10, centered lines, name in `color_header` |

[settled; r58_menus §1.2]

- Tile backgrounds (`Textures\menu_icon_*.tga`, drawn unscaled from the top left): `none`, `equip`, `barter`, `magic`,
  `magic_equip`, `magic_barter`. Worn: `equip`; enchanted: `magic`; both: `magic_equip`; else `none` (0x5cc910; Contents 0x5b67e0 the same).
  [settled; r75_play_plan_and_open_rows §1] `barter` and `magic_barter` are for tile flags 5, laid out for barter: set and
  cleared as a tile is taken up or dropped in that window (0x5a4310, 0x5a4820). [settled; r122 §4]
- Order of the tiles (0x6319f0): flag 4 (barter), worn, then weapons, ammunition, armor, clothing, potions, ingredients, apparatus, then books and
  scrolls, lockpicks, lights, miscellaneous, probes, repair items, then the name byte by byte. The item picker (0x5d4420) uses the same without the
  barter step. [settled; r75_play_plan_and_open_rows §1]
- Item panes fill by column: each column is as many 44 px tiles as fit, the next column to its right, and the pane
  scrolls sideways (step 44). [settled; r58_menus §1.2]

Sources: [r75_play_plan_and_open_rows](archive/r75_play_plan_and_open_rows.md), [r58_menus](archive/r58_menus.md)

## 3. Colors and fonts (Morrowind.ini)

### 3.1 `[FontColor]`

- `[FontColor]` (section name 0x7b4258) carries each color as `r,g,b`: `color_normal`, `_over`, `_pressed`, `color_active`,
  `color_disabled`, `color_link`, `color_journal_link`, `color_journal_topic`, `color_answer`, `color_header`,
  `color_notify`, the `color_big_*` set, `color_background`, `color_focus`, `color_health`, `color_magic`, `color_fatigue`,
  `color_misc`, `color_weapon_fill`, `color_magic_fill`, `color_positive`, `color_negative`, `color_count` (plus the
  finished-quest and `npc_health` entries below). [settled; r50_ui §4, r58_menus §1.3]
- Ids: `init` 0x5941xx reads them in order; id = 0x80d1 + place in the list. Three each (plain, over, pressed): normal
  0x80d1, active, disabled, link, journal_link, journal_topic, journal_finished_quest, answer 0x80e6; then header 0x80e9,
  notify 0x80ea; big_normal, big_link, big_answer (three each), big_header, big_notify, background 0x80f6, focus,
  npc_health 0x80f8, health 0x80f9, magic 0x80fa, fatigue 0x80fb, misc, weapon_fill, magic_fill, positive, negative
  0x8100, count 0x8101. [corrected; r58_menus §1.3 over r50_ui §2, §4 (which had health at 0x80f8, magic 0x80f9,
  fatigue 0x80fa, misc 0x80fb, and lacked the finished quest's three and `npc_health`)]
- The red, green and blue are read through `ui_selectFontColour{Red,Green,Blue}`. Stock values: health 200,60,30;
  magicka 53,69,159; fatigue 0,150,60; misc 0,205,205. [settled; r50_ui §2]
- Uses that surprise: the encumbrance, disposition and time-passing bars are `color_magic` (blue); a repair row's bar is
  `color_health`. [settled; r58_menus §1.3]

### 3.2 Fonts (`loadFonts` 0x40f190, `Font::load` 0x40c7b0, `appendGlyph` 0x40c3b0)

- `[Fonts]` `Font 0` to `Font 2` name files under `Data Files\Fonts`; a missing name is an error. Stock: Font 0
  `magic_cards_regular` (the HUD's and menus' default), Font 1 `century_gothic_font_regular`, Font 2 `daedric_font`.
  [settled; r50_ui §2, r58_menus §1.4]
- `.fnt` (14632 bytes): float line height, int page count (8 at most), eight 36-byte page names, then 256 glyphs of 14
  floats: one not used, the corners' u, v (top left, top right, bottom left, bottom right), width, height, left kerning,
  right kerning, ascent. `.tex`: int width, int height, RGBA. [settled; r58_menus §1.4, r50_ui §2]
- A glyph's top is `ascent` above the baseline; the first baseline is one line height below the text's top. The pen moves
  by left kerning, width, right kerning. A block of `n` lines is `n` line heights plus the font's overhang (the largest
  `line height - ascent + height`, less the line height). Glyph color is the label's, multiplied in. Wrapping breaks at
  the last space that fits. [settled; r58_menus §1.4]
- Bytes above 127 go through a table first (0x775a3c + byte) that turns Windows-1252 into DOS code page 437, which is how
  the glyphs are numbered (é is 130); a letter with no glyph falls back to its plain form (À to A). The stock fonts carry
  the 437 page's western accented letters and little else above 127. The whole table is
  in r122 §3: signs with no place there become plain ones (™ is T, † is +), the rest _. [settled; r122 §3]

### 3.3 Other UI sections of Morrowind.ini

- `[Question 1]` to `[Question 10]` hold the class quiz (not in GMSTs). `[Cursors]` (`Cursor n=` names into
  `Meshes\Cursors` NIFs: formats 0x775a0c, 0x775a20, 0x775a28). `[Movies]` (`Company Logo`, `Morrowind Logo`, `New Game`,
  `Loading`, `Options Menu`: `.bik` names under `Data Files\Video`; see 12.5). `[Level Up]` / `sLevelUp` texts (8.3).
  `[Inventory]` `UniformScaling` (6.2). [settled; r50_ui §4, r58_menus §5, r63_paper_doll §4]

Sources: [r50_ui](archive/r50_ui.md), [r58_menus](archive/r58_menus.md), [r63_paper_doll](archive/r63_paper_doll.md)

## 4. `[MenuStates]`: saved window places

- Read and written by `ui_loadMenuPosition` 0x5972c0 and `ui_saveMenuPosition` 0x596fa0 (section name 0x7b4314);
  arithmetic read in assembly. One line per menu: `MenuName=1.7  hw hh hx hy  mw mh mx my  home docked hidden`. A menu
  opened over another has the key `Menu-Owner` (e.g. `MenuInventory-MenuBarter`): the same window keeps a place for each
  company. Stock files carry MenuStat, MenuMagic, MenuMap, MenuInventory, MenuConsole, MenuDialog, MenuBarter and such
  pairs. [corrected; r58_menus §2 over r50_ui §1 (guessed x, y, w, h twice, docked / floating) and r52_misc §10 (L, no
  source)]
- Two places: *home* (h, where a double click sends the window) and *moved* (m). `home` 1 uses the first.
  [settled; r58_menus §2]
- `w`, `h`: the size over the screen's. [settled; r58_menus §2]
- `x`, `y` are not a position but where the window sits in the room it leaves: `left = x * (screenW - width)`,
  `top = y * (screenH - height)`; 0 is against the left / top, 1 against the right / bottom. [settled; r58_menus §2]
- `docked`: shown with Menu Mode only; 0 = pinned (stays up in play). Pinned windows ignore `hidden`. `hidden`: closed by
  hand. [settled; r58_menus §2]
- The line's end checked in the code: the writer's format (0x7b4320) puts the home, docked and not-shown flags in that order
  (0x596fa0), the reader's (0x7b4390) takes them back so and sets hidden to 0 when docked is 0; a menu with no line is
  docked. Only the four HUD-button windows take docked. [settled; Play 2026-12-28] App: `95_wg_play_menus.js` `pinned`.
- Any version but 1.7, or no line: 0.8 of the screen (the float at 0x749938), held to the menu's limits, centered, and
  saved. With the HUD menu up it is the HUD's middle area instead of the 0.8. [settled; r58_menus §2]

Sources: [r58_menus](archive/r58_menus.md), [r50_ui](archive/r50_ui.md), [r52_misc](archive/r52_misc.md)

## 5. The HUD (MenuMulti, `ui_buildMultiMenu2` 0x5f3180)

- A full-screen fixed frame: width and height are the screen's (`DAT_007c67dc + 0x78 / 0x7c`). [settled; r50_ui §2]
- Bars (`ui_createFillBar`, `PartFillbar_*` names): health, magicka and fatigue are each 65 x 12 (0x41 x 0xc);
  `MenuMulti_npc_health_bar` for the target, and one each in the weapon's and the magic's box. None is for breath. [corrected; r104_held_actors_dead_saves_placed_items §4 over r50_ui §2] Colors are the
  `[FontColor]` entries by id (3.1). [settled; r50_ui §2, with ids corrected by r58_menus §1.3]
- The three bars sit in one block (`MenuMulti_fillbars_layout`), stacked top to bottom as health, magicka, fatigue in the
  build order (0x5f3180, r122 §8). Their place comes from their rows' layout; players know them as the bottom-left cluster.
  [settled; r50_ui §2, r58_open §21]
- The breath bar is a window of its own (0x62fdb0, 0x630190 `MenuSwimFillBar`): centered at half the screen's width and 0.05 down, sBreath over a
  200 x 10 bar, border 5, no numbers, color 0, 0.8, 0.8 at alpha 0.8; empty it is full and red, its alpha 0.6666 + 0.3333 x a sine
  (red 1, 0, 0; radians, 8 a second; the frame is the game's fixed frame art: r87_storm_breath_witnesses §5). [corrected;
  r74_todo_guesses §6 over r50_ui §2 (a fourth HUD bar, 65 x 12)] The label has the color of every plain label. [settled; r104_held_actors_dead_saves_placed_items §4]
- 0x5f57b0 is not a corner anchor: it is the fill bars' click handler, which opens the stats menu (it sat beside a layout
  property in `ui_buildMultiMenu2`). [corrected; r58_open §21 over r50_ui §2 (a corner anchor, value not decoded)]
- Weapon and magic quick slots (`MenuMulti_weapon_layout`, `MenuMulti_magic_layout`): each a 36 x 36 thin-border NIF
  frame holding a 32 x 32 icon (the item's icon, `Icons\...`, or `Textures\menu_icon_magic_mini.tga` for a spell), with a
  36 x 6 fill bar under it: weapon condition (`color_weapon_fill`), magic charge (`color_magic_fill`). The selected
  enchantment's icon sits on the item (`MenuMulti_enchantment_icon`). [settled; r50_ui §2]
- Sneak indicator (`MenuMulti_sneak_icon`): a 32 x 32 image `Icons\k\Stealth_Sneak.tga` (path 0x7b8ec4) in a thin border,
  hidden until sneaking. [settled; r50_ui §2]
- Local map box (`MenuMulti_map_layout`): a 65 x 65 thin-border frame containing the map pane and `Textures\compass.tga`
  as a rotating image centered in it (pivot at -99 / -99 pixels, so drawn larger than the frame and clipped). The map
  pane is the cell map the game renders to a texture (section 9); the box is north-up and the compass turns with the
  heading (M, from r52_misc). A click on the box (`ui_MenuMulti_onClickMap` 0x5f5870) shows or hides the map window.
  [settled; r50_ui §2, r64_maps §3; the compass's turning (0x5ec250) too; r75_play_plan_and_open_rows §6]
- Name notices (`MenuMulti_weapon_magic_notify`, `MenuMulti_map_notify`, timers `MenuMulti_weapon_magic_timer`,
  `MenuMulti_map_timer`): the selected weapon's or spell's name shows for 4 seconds (0x5f4cde, 0x5f51eb; tick 0x5f5602);
  the cell name for 4 seconds when it changes (0x5f536b). [settled; r52_misc §11 (r50_ui §2 had the durations untraced)]
- The target's health bar (`MenuMulti_npc_health_bar`, 65 x 12) has a line of its own above the three bars, under the
  weapon and spell name; hidden, it leaves no room. It shows when the player's blow, shot or spell takes health
  (0x557cf0) and when the player's attack roll misses (0x555290): base and current health at that moment (0x5f73d0). It
  lasts fNPCHealthBarTime (exe 3); in the last fNPCHealthBarFade (exe 0.5) of them its alpha is (left / fade + 1) / 2, so
  it goes at half (0x5f74c0). [settled; Play 2026-12-28, over r52_misc §11 (OpenMW's 5 and 1, fading after)]
- Active effects (0x5e2480): one icon a magic effect however many spells give it, in the order they came, 16 x 16. They
  stand right-aligned between the slots and the map: as many a row as fit (width / 16), the first row at the bottom,
  three at most, each in `menu_thin_border` (padding 2). [settled; Play 2026-12-28]
- Bare hands: the slot shows `Icons\k\Stealth_HandToHand.tga` and no name (0x5f3a85, 0x5f48a0). An enchanted weapon or
  readied item has `Textures\menu_icon_magic_mini.tga`, 32 x 32, centered under its icon; a spell has none (0x5f3a2a,
  0x5f4e70). The sneak box stands right of the magic slot. [settled; Play 2026-12-28]
- Help box: `MenuMulti_help_box` with a left, center and right help line (`MenuMulti_left_help` ...); the tooltip delay is
  the registry `Help Delay` (0x785454; GMST `sMenu_Help_Delay`). [settled; r50_ui §2]
- Crosshair: a NIF, `<Meshes>\menu_target.nif` (format 0x777080, scene node "Center Target" 0x777040, load failure text
  0x777050), loaded in `TES3Game_initialize` (0x4188c1) and drawn at the screen center in the "Menu" camera scene
  (`Menu Camera Root` 0x777210). [open (M); r50_ui §3] The main loop hides it in third person or with the option off (0x41ab9f-0x41ac08); an
  open menu, the loading window and ToggleMenus hide it as well. [settled; r77_open_rows §6] A change of view
  shows or hides it at once (0x542570 through 0x4106c0). [settled; r79_open_rows §3] App (5.0.11): the third person,
  `95_wg_play_options.js` `drawCross`.

Sources: [r75_play_plan_and_open_rows](archive/r75_play_plan_and_open_rows.md), [r74_todo_guesses](archive/r74_todo_guesses.md), [r50_ui](archive/r50_ui.md), [r52_misc](archive/r52_misc.md), [r58_open](archive/r58_open.md), [r58_menus](archive/r58_menus.md), [r64_maps](archive/r64_maps.md)

## 6. Messages and tooltips

### 6.1 Message boxes and notices

- `ui_messagePlayer` 0x5f90c0: a box lasts its text length x fMessageTimePerChar seconds (exe default 0.1), counting down
  by frame time (`MenuNotify_onTick` 0x5f9750), with no minimum. Three slots; a fourth message drops the oldest. A
  message asked for while the dialogue menu is on top (and the caller allows it) goes into the dialogue text instead.
  [settled; r52_misc §11]
  App (as of r52): `95_wg_play.js` `say` used a fixed 2500 ms and one box.
- Notice frame (0x5f8eb0): 320 text width, padding 6 (8 below), centered text at the bottom middle of the screen. Message
  box (0x5f18c0): fits, at most 400 wide; text (border 5), buttons in a centered row. [settled; r58_menus §5]

### 6.2 Tooltips

- The tooltip part (0x63f620; system `PartHelpMenu_*` at 0x7bcd88...) is a thin frame, padding 6, least 50 x 10, centered
  lines, the name in `color_header`; it appears after `Help Delay`. [settled; r58_menus §1.2, r50_ui §3]
- Built by 0x590d90 for the world and the menus alike, so an item aimed at shows its icon and every row. Order: name (count); the
  type's rows; weight; value; effects; enchantment and charge bar. Weapon: sType with the skill (melee: one- or two-handed);
  sAttack (bow, crossbow, thrown) or the three attacks; sCondition for types up to 10. Armor: rating, condition, its class in brackets
  after the weight. Lockpick, probe, repair tool: uses, quality; apparatus: quality; a light: no duration. Weight one decimal,
  quality two; no weight at 0, no value when it or the weight is 0; a filled soul gem's value is times its soul.
  [corrected; r70_open_rows §5 over r52_misc §11 (from OpenMW)]
- Gold in the world: a pile shows its record's size (5, 10, 25, 100), with a count of its own the count and not a product; a single coin
  no number; no weight or value row. A filled soul gem has the soul's name in brackets in its own name. [settled; r89_play_guesses §8]
- Doors and containers: "sLockLevel: N" when locked, "sLockLevel: sUnlocked" when a level remains, then sTrapped; a load door first
  sTo and the destination. Nothing for a living actor in combat that is not knocked down. [settled; r70_open_rows §5]
- App (as of r70): `95_wg_play_menus.js` `tipFor` shows an aimed item's whole tooltip and `95_wg_play.js` `lockLine` the lock row as above;
  the rows' order and make-up in `itemTip` are not matched yet (TODO.md "Tooltips").
- Activate reach: GMST `iMaxActivateDist` (name 0x79ed1c). [settled; r50_ui §3]

Sources: [r52_misc](archive/r52_misc.md), [r58_menus](archive/r58_menus.md), [r50_ui](archive/r50_ui.md),
[r70_open_rows](archive/r70_open_rows.md)

## 7. The windows of Menu Mode

Sizes "W x H" are what the builder sets before the saved place (section 4) replaces them. [settled; r58_menus §3]

### 7.1 Inventory, stats, magic, map

- Inventory (0x5c9f90, 0x5c9ca0): 550 x 250; least 92 x 72 (grown so that one tile and the figure fit, 0x5cab40), most
  0.85 of the screen. Title: the readied weapon's name, or `sSkillHandtohand`. Row 1: the weight bar 100 x 24 (border 4,
  0 below) and the filters (All, Weapon, Apparel, Magic, Misc; 2 apart), the chosen one in the active color. Below, left:
  a thin frame (border 4, 3 on top, padding 4) with the figure (7.2), as wide as its height gives, and the armor rating
  centered under it; right: the item pane, sideways scroll. [settled; r58_menus §3]
- Stats (0x624dc0, skills 0x6266d0): 168 x 120, at most 500 wide; its least and greatest height come from the left column.
  Title: the player's name. Left, at least 220 wide, three thin frames (border 4, padding 4): health, magicka, fatigue
  (label in header color, bar 130 x 18 with numbers); level, race, class (labels in header color); the eight attributes.
  Right: a scroll pane: Major, Minor, Misc, each a header-colored heading with rows indented 10 and a divider after each;
  then factions (name only), birthsign, a divider, reputation, bounty. A value above its base is `color_positive`, below
  it `color_negative`. [settled; r58_menus §3]
- Magic (0x5e0aa0): 166 x 100, width 186 to 386, height 100 to 0.85 of the screen. Title: the readied spell or item, or
  `sNone`. Top: a thin frame with the icons of the effects in force, 16 x 16, 21 to a row, up to three rows. Below, one
  scroll pane: `sTypePower`; divider; `sTypeSpell` with `sCostChance` at the right; divider; `sMagicItem` with
  `sCostCharge`. Each list is a names column and right-aligned numbers, headings in header color. [settled; r58_menus §3]
- Map (0x5e8de0): 128 x 160, both also its least; most 0.85. Title: the cell's name (its ID), else its region (or `x, y`);
  the world map keeps it. The map fills the window with no padding (4 on top); the world's background is 25, 36, 33, the
  local one black. The player is `Textures\compass.tga`, 32 x 32, turned about its middle. One button 10 from the bottom
  right corner: `sWorld` on the local map, `sLocal` on the world. Map content: section 9. [settled; r58_menus §3,
  r64_maps §3]
- Each of the four has a small dock button (`menu_rightbuttonup / down.nif`, 18 wide) at the title row's right end.
  [settled; r58_menus §3]

### 7.2 The inventory's character picture (paper doll)

- `ui_updateCharacterImage` 0x5cd2a0: the picture is drawn again only when something asks for it and the inventory is up;
  not while the player is dead or dying. [settled; r63_paper_doll §1]
- Its camera: level, straight in front, at height H x h x 0.5 (H the player's bounding-box height, h the race's height for
  the sex); distance H x (3.4 + 2 x (h - 1)), or H x h x 3.2 with `[Inventory]` `UniformScaling`; the 512 x 512 target is
  stretched to the window's element (element shape M). The pose, light and skeleton details are in the animation topic.
  This settles r58_menus §7's "figure's camera not read". [settled; r63_paper_doll §4 over r58_menus §7]
- Clicking it: each worn part is drawn with its slot's number as alpha and the picture's alpha is kept; the pixel under
  the cursor gives the slot (`setupCharacterImageRT` 0x430130, `findItemUnderCursor` 0x5cdd70): 0x19 is the readied
  weapon, else the item that put the armor part, or the clothing part, there. Blending is off for them.
  [settled; r63_paper_doll §7]
- `ui_MenuInventory_clickCharacterImage` 0x5cb740: with something on the cursor, it is equipped (a weapon while an attack
  plays is refused with `sCantEquipWeapWarning`). With nothing on the cursor and a worn item under it: its Up sound (r129 §1), and
  one of it comes off onto the cursor; the armor rating, the weight and the window's title follow. Hovering shows the
  item's tooltip. [settled; r63_paper_doll §7]

Sources: [r58_menus](archive/r58_menus.md), [r63_paper_doll](archive/r63_paper_doll.md), [r64_maps](archive/r64_maps.md)

## 8. Dialogue, barter, container and the fixed-frame menus

### 8.1 Dialogue, barter, container

- Dialogue (0x5bdd90, text 0x5c00d0): 275 x 350. Title: the speaker. Left: a scroll pane (border 4, padding 4) that
  fills. Right column: the disposition bar, full width, 19 high, `color_magic`; the topics pane, 166 wide (210 in one
  language build): Persuasion and the services, a divider, the topics; the Goodbye button, full width. In the text: a
  topic's name in header color with half a line above; the answers to a question in the answer colors; notices in the
  notify color. At most 20 pieces are kept, the oldest dropped. [settled; r58_menus §4]
- Barter (0x5a3000): 350 x 270, least 350 x 220, most 0.85. The five filters; the item pane; a row with two 30-wide up and
  down buttons on top of each other, the total (label over number, centered) and `sYourGold`, `sSellerGold`, spread; a
  last row with `sMaxSale` left and Offer (`sBarterDialog8`), Cancel right. The player's own goods are in the inventory
  window beside it, not in this one. [settled; r58_menus §4]
- Container (0x5b3d10): 300 x 250, least 80 x 120, most the screen. The item pane, then buttons at the right (`sTakeAll`,
  `sClose`), with `sDisposeofCorpse` at the left for a body. The inventory window stands beside it. A companion's has a
  weight bar 100 x 24 at the left and the profit value. [settled; r58_menus §4]

### 8.2 Fixed frames

| Menu | Built at | Size | Content, top to bottom |
|---|---|---|---|
| Message box | 0x5f18c0 | fits, most 400 | text (border 5), buttons in a centered row |
| Notice | 0x5f8eb0 | 320 text, padding 6 (8 below) | centered text at the bottom of the screen, middle |
| Persuasion | 0x5ffaa0, 0x5ffcf0 | 220 wide | heading; thin frame (border 4, padding 4) with the six choices, a bribe one cannot pay off; gold left, Cancel right |
| Training | 0x6178e0 | 320 x 200 | heading, a line under it, scroll pane, gold left, OK right |
| Travel | 0x618f00 | 500 x 250 | the same with Cancel |
| Spells | 0x616120 | 450 x 290 | the same with OK |
| Repair by an NPC | 0x614f20 | 420 x 250 | the same with OK |
| Repair with a tool | 0x60d330, 0x60d580 | 330 x 250 | the tool's icon, uses and quality, spread; a list of icon (32, 20 apart) and condition bar 200 x 20; Cancel right |
| Rest and wait | 0x60fc40 | fits, slider at least 250 | the date line; the question; hours; slider 0 to 23 (it adds 1), step 1, jump 2; buttons at the right, 3 apart |
| Time passing | 0x634980 | 200 | the fill bar, `color_magic`, hours done of all |
| Name | 0x5f7e00 | 300 | `sName`, a thin frame 300 x 30 with the text, OK right; 31 characters |
| Race | 0x609890 | fits | left: `sRaceMenu1`, the head 240 x 230 in a thin frame, a turning slider, then three rows of arrow, label, arrow (sex, face, hair). Right: `sRaceMenu5`, the races 130 x 160 with the skill bonuses (160 x 170) beside it, the specials 200 x 175 under them. Back, OK right |
| Class choice | 0x5b04c0 | fits | three wide buttons (padding 11, 3 on top, 6 below), Back at the right |
| Pick a class | 0x5ae740 | 470 | the classes 190 x 135 beside the picture (256 x 128, thin frame, padding 4); three columns of 155: specialization and attributes, majors, minors |
| Create a class | 0x5b8d40 | 455 | name in a thin frame 250 x 30; columns 150, 150, 155; buttons at the right |
| Class quiz | 0x604570 | 500 | the question centered in a thin frame; three buttons 400 wide with wrapped text |
| Class result | 0x5b1190 | 310 | picture 256 x 128, the words, the class; Back, OK |
| Birthsign | 0x5a8b10, 0x5a9330 | 460 | the signs 195 x 135 beside the picture (256 x 128); abilities, powers and spells under it (460 x 180): name in header color, then a 16 x 16 icon and the effect |
| Stat review | 0x62ba10 | least 520, 360 high | left 250: four buttons (name, race, class, birthsign) each with its value at the right; the bars (130 x 18); attributes. Right: the scroll pane of skills and spells. Back, OK right |
| Level-up | 0x5d90a0 | 400 | picture 384 x 192 (`Textures\levelup\<class>`), `sLevelUpMenu1` and the level, the `[Level Up]` text (width 400, border 10), three coins 30 x 20 (`Icons\Tx_goldicon`), attributes in two columns of four 150 wide, 20 high rows each with the multiplier before it, OK at the right |

[settled; r58_menus §5]

- The race menu's head: the body parts of one head share an origin, upright, face toward -Y (measured on a stock head and
  hair), so the two meshes draw together. [settled; r58_menus §7] The race menu's camera
  (`ui_MenuRaceSex_setupScenegraph` 0x60aeb0, `_renderHead` 0x60c730) was not read. [open (unread); r58_menus §7]
- A row in a service list is `name - price sgp`; one that costs too much is in the disabled color and does nothing.
  [settled; r58_menus §5]

### 8.3 The date line and the level-up picture

- The date line (0x60fc40): day, month name (`sMonth...`), then `(` `sDay` days passed `)`, the hour and `sSaveMenuHelp04`
  or `05` (a.m. or p.m.): hours above 12 lose 12, 12 takes p.m., 0 is written 12 with a.m. The pieces stand as
  `16 Month (Day 12) 2 p.m.`. [settled; r58_menus §5]
- The level-up picture (0x5dbb00, table 0x7b7b34): combat, magic and stealth increases as tenths of their total (C, M, S,
  truncated); start Acrobat; 8 or more: Warrior, Mage, Thief (the first that holds). Then, each replacing what came
  before: C 4 Rogue; 5 Scout if S 3, else Archer; 6 Barbarian if S 1, Crusader if S 3, else Knight; 7 Warrior. M 4
  Spellsword; 5 Witchhunter; 6 Sorcerer if C 2, Healer if the combat *count* is 3, else Battlemage; 7 Mage. S 3 with M 3
  Bard; 5 Monk if the magic *count* is 3, else Pilgrim; 6 Agent if M 1, Assassin if the magic count is 3, else Acrobat;
  7 Thief. Nightblade's picture is in the table but no mix reaches it. [settled; r58_menus §5]
- The level-up text is the INI's section `sLevelUp`, key `sLevel` + the level, else `Default`. [settled; r58_menus §5]

Sources: [r58_menus](archive/r58_menus.md)

## 9. Maps and the fog of war

### 9.1 The picture of a cell (`MapController::renderMapTile` 0x41fea0)

- One picture per outdoor cell, 3 x 3 of them kept. Taken when the cell is loaded (callers in `updateCellThreadLoader`
  0x486b7b and on, `createInteriorCellMappingVisuals` 0x41fd87), not while the player is dead or dying. [settled; r64_maps §1]
- The camera stands 1,000,000 units over the middle (z 0 outdoors), looks straight down and sees 4096 units each way
  (slope 0.004096, `setupOffscreenCamera` 0x42eb50): 8192 units a side, as good as without perspective. [settled; r64_maps §1]
- Up on the picture is north; in an interior the NorthMarker's z turn `n` gives up = (sin n, cos n),
  right = (cos n, -sin n). [settled; r64_maps §1]
- Light (`setupTarget` 0x42db00): ambient 0.3, one directional light of 0.7 turned -45 degrees about Y [settled], so from
  the west, 45 degrees up [settled; r122 §8]. Fog off, cleared to black. The water is hidden for a cell with the
  has-water flag (0x2). [settled; r64_maps §1]
- Interiors: the box of every reference's bounding sphere, along the turned axes, is cut into 8192-unit squares from its
  corner; one square and no turn: centered on the box. [settled; r64_maps §1]
- Every reference that is not an activator, a container or a static is hidden for the picture (0x420fb0, shown again by 0x4212f0),
  so people, creatures, doors, items and lights are not in it. [settled; r70_open_rows §7]
- App (as of r70): `95_wg_play_map.js` `people`, `leftOut`, `hidden` and `06_gl.js` `mapPicture` `hide` leave out the same.

### 9.2 What was explored (fog of war)

- A cell holds 16 x 16 bits (512 units each); an interior a set for each square (`setFogOfWarVisibilityAt` 0x4e2de0,
  `updateSubCellInFogOfWarInterior` 0x4e2e80). A new bit is set when the player has moved over 256 units since the last
  one (`MACP::updateScenegraph` 0x567b00). [settled; r64_maps §2]
- It shows through a 64 x 64 target (`createSmallRenderedTexture` 0x42f9d0). Each bit lays a square of
  `Textures\MapFOWTexture.tga` (the ini's "Map FOW Texture") on it, side 5 squares outdoors, 4 indoors; drawn afresh with
  a cell, 5 and 3 (`renderFogOfWar` 0x42fc60). Within 3 squares of an edge it is laid on the neighbors too
  (`updateFogOfWarNeighbors` 0x420710). [settled; r64_maps §2]
- A blob's middle is its square's south-west corner (0x42fa50; y by 0x420710 and 0x420520). [settled; r77_open_rows §2]
- A place counts as uncovered over 2 of 255 outdoors, over 32 indoors (`ui_MenuMap_isPositionUncoveredByFogOfWar` 0x5edec0).
  [corrected; r77_open_rows §2 over r64_maps §2 (2 for both)] App (5.0.11): both, `95_wg_play_map.js` `blobs`, `shown`.

### 9.3 The map window and the HUD's box

- 512 pixels a cell in the window, 256 in the HUD box (`ui_MenuMap_worldToLocalMapPosition` 0x5ed190 with 0x200 and
  0x100); centered on the player when the menus open and always in the box (`ui_MenuMap_centerOnPlayer` 0x5ebca0);
  dragged with the mouse. [settled; r64_maps §3]
- Doors: every reference with a load door that is not disabled or deleted (`setTileTextureAndFogOfWar` 0x41f310), drawn as
  `textures\door_icon.tga` in color_normal, shown once its place is uncovered. The nearest within 15 pixels of the
  pointer turns color_normal_over and its tooltip is the destination cell's ID, with that cell's notes (0x5eefe0,
  0x5ef600). [settled; r64_maps §3]
- Notes: a double click opens the editor; kept on a grid of 16 window pixels, `icons\map_marker_red.tga` (0x5ee340).
  [settled; r64_maps §3]
- Detect walks all nine cells of the 3 x 3 outdoors, the player's cell indoors (0x5ecac0); no disabled or deleted reference; one still falling dead is marked. [settled; r86_r74_leftovers §3]
- Detect (`game_applyClassDetection` 0x4652c0, `ui_MenuMap_detectionScanRefrList` 0x5ecd50): within the magnitudes' sum x
  22.1 units, again every fMagicDetectRefreshRate seconds. Detect Animal marks creatures and NPCs, not the dead;
  Enchantment and Key mark the thing itself, its carrier or its container. `textures\detect_animal_icon.tga`,
  `detect_enchantment_icon.tga`, `detect_key_icon.tga` in the effect's color, alpha 0.8. [settled; r64_maps §3]
- Mark: `Textures\menu_map_smark.tga`, else a 4 x 4 square, in the Mark effect's color (0x5eb8c0). [settled; r64_maps §3]

### 9.4 The world map

- 512 x 512 pixels, 9 a cell, cell (0, 0) at 256, shown twice as large: 18 pixels a cell. [settled; r64_maps §4]
- Before a cell is visited (`Land::drawBaseMapCell` 0x4ce800) the color is by WNAM alone. c = WNAM / 128 in -1 to 1.
  Below 0: (38, 56, 51) + c x (14, 20, 18). To 0.1: (66, 48, 33) - 8c x (32, 23, 16). To 0.3: the same with c + 0.7 for
  8c. Above: (34, 25, 17) - 1.428 (c - 0.3) x (29, 20, 12). The red byte's lowest bit is odd at sea, even on land.
  [settled; r64_maps §4]
- When a cell is loaded (`mapDrawCell` 0x4c81c0, from `applyMappingVisuals`) its picture is laid over its 9 x 9 pixels,
  but not on pixels in the sea's colors (red 24-38, green 36-56, blue 33-51); a named cell gets a hollow 5 x 5 square in
  (202, 165, 96) and the flag 0x20, which is what the pointer's tooltip asks for. [settled; r64_maps §4]
- ShowMap marks every exterior cell whose name begins with its argument (0x4c8480). [settled; r64_maps §4]
- In an interior the player stands where a door to the outside leads, else in the last exterior cell (0x5ec250).
  [settled; r64_maps §4]
  App (as of r64): the world map reaches as far as the load order's land with its base worked out from the heights, not
  WNAM; the wheel zooms; an interior's blob is 4 squares in both cases; a blob's middle is its square's middle; the
  game's Mark is not kept in Play.

Sources: [r64_maps](archive/r64_maps.md), [r52_misc](archive/r52_misc.md),
[r70_open_rows](archive/r70_open_rows.md)

## 10. Book, scroll and journal windows

- Book (`ui_buildBookMenu` 0x5ab6c0): 595 x 408, no frame, behind it `Menu_Book.NIF`: one quad with `Tx_menubook.tga` from
  u 0.099 to 0.901. Each page is 250 x 328, 15 from the top, centered in its half (left padding 20; right 10 and 20).
  Under the left page Take, the number (100 wide), Prev; under the right Next, the number, Close. The buttons are 57 wide;
  their pictures are 24 high and 40, 41, 42, 45 wide (English; German and French widths differ). Prev shows from the
  second spread, Take only for a book in the world. The mouse wheel turns the page. [settled; r66_books §3]
- Drawn larger: a book by 0.9 x view width / 640 (0x5ac2a0); a scroll by view width / 640 (0x6138a0). [settled; r66_books §3]
- Scroll (`ui_buildScrollMenu` 0x613060): 512 x 335 on `scroll.tga`; Take top left and Close top right (46 x 20); the
  text 384 wide in a pane 32 from the sides, 43 from the top, 38 from the foot, which scrolls. [settled; r66_books §3]
- Journal (`ui_buildJournalMenu` 0x5d59d0): the book, with Options (`Tx_menubook_options_*`, 62 x 24) in Take's place. It
  opens on the last spread. Options puts a bookmark (`Tx_menubook_bookmark.tga` stretched 1.5244 x 1.4086, at 0.908 of
  the free width) over the right page and hides both button rows: the topics by letter, or the quests with one button
  that says Active or All (it switches), then Topics, Quests and Cancel. From a topic's or quest's pages Close goes back to
  the journal. [settled; r66_books §3]
- Sounds: `book open`, `book page`, `scroll`. [settled; r66_books §3] App (as of r66): not played yet.

Sources: [r66_books](archive/r66_books.md)

## 11. Load screens

### 11.1 Which splash image

- `LoadScreenManager::initLoadScreens` 0x459a10 (from the manager's ctor) lists `Data Files\Splash\*.tga` with
  FindFirstFile: loose files only (the archives are not searched). It builds two copies of the list, tagged pass 0 and
  pass 1 (the same files twice). [settled; r50_play_research §2.1] All four FindFirstFile
  calls use the one pattern at 0x787938. [settled; r122 §8]
- `getRandomSplashScreen` 0x459830 (flags 1 and 2; callers pass 3): alternates between the two pass tags on successive
  calls; picks a random index (game RNG times the time value, modulo the total), tries up to twice the list size for an
  entry with the wanted pass tag that is not the last one shown for that tag, else takes the one after the last. Result
  `Data Files/Splash/<file>`, or an empty string when the folder is empty. So: a random `.tga` from `Data Files\Splash`,
  not repeating the previous pick, no list in Morrowind.ini, no weighting by place or region. [settled; r50_play_research §2.1]
- `skipLoadingScreens` 0x459c70 always returns 0 (a stub): no option skips loading screens. [settled; r50_play_research §2.1]

### 11.2 Showing it and for how long

- `displaySplashScreen` 0x458dd0 stops any movie, then builds a full-screen 4-vertex polygon textured with the image;
  manager state 2. A missing file gives the "Splash screen image not found" error and state 0. [settled;
  r50_play_research §2.2] The image is stretched to the whole screen, not letterboxed (from the 0..1 vertex data); how
  it looks on non-4:3 screens was not read (a widescreen patch could change it). [open (M); r50_play_research §2.2, §"Unread (topic 2)"]
- `loadSplashTexture` 0x459420 swaps the texture on the existing polygon (if state is 2) or calls `displaySplashScreen`.
  [settled; r50_play_research §2.2]
- It stays until `switchToInteractiveState` 0x4599e0 (state 3); there is no minimum time. [settled; r50_play_research §2.2]
- During a long load `ui_loadingScreenUpdate(percent)` 0x4c7d90 updates the bar and, if the splash is up, adds the frame
  delta to a timer; above 5.0 seconds it picks a new random splash, swaps it in and resets the timer. So a splash changes
  every 5 seconds of loading and a short load shows one image. [settled; r50_play_research §2.2]

### 11.3 The progress bar

- `ui_showLoadingMenu(text, progress)` 0x5ded20 builds `MenuLoading` (a label and a fill bar, element `MenuLoading_fill`
  with the fill bar's "current" property); `ui_updateLoadingBar(percent)` 0x5def50 sets the fill from 0 to 100 and
  relayouts. The cursor is hidden while it shows. [settled; r50_play_research §2.3]
- Position: bottom-right (x 0.87, y 0.91 of the screen) normally, centered (0.5, 0.5) when the `MenuNotify3` help-layer
  menu is up. Bottom-right needs the HUD with its info button; without
  it the bar is where it is built, at 0.5, 0.99. [settled; r122 §8]
- Label: GMST `sLoadingMessage2` for an interior change, `sLoadingMessage3` for an exterior grid load; the new game uses
  a literal "Loading..." string. [settled; r50_play_research §2.3] `sLoadingMessage1` is the program's own start (0x41a001).
  A save loaded in game: "Loading...", `sLoadingMessage9` (the reset), "Loading...", `sLoadingMessage4` (its cells). A save being written:
  `sNotifyMessage4`. [settled; r75_play_plan_and_open_rows §5]

### 11.4 What triggers which

| Trigger | Full-screen splash | Bar | Other |
|---|---|---|---|
| Interior door / teleport into an interior (`cellChangeToInterior` 0x489050) | no | yes (`sLoadingMessage2`) | a 1.0 second fade out before and fade in after (the Fader); the bar is destroyed when done |
| Exterior grid load (`loadCellsInGridRadius` 0x48eb70, `processBackgroundCellLoad` 0x48f5f0) | no | yes (`sLoadingMessage3`), at 0% then 100% | the background loader thread does the work |
| Interior to exterior and exterior to exterior steps | no | the same grid-load bar when cells must load | |
| New game (`game_startNewGame` 0x5faea0) | yes, random | yes | splash first, then the preload loop (12.6) |
| Load a save (`loadGameIngame` 0x4c4800, `loadGameMainMenu` 0x4c4eb0, `loadSaveGameCommonCode` 0x4c54c0) | yes, random | yes (`ui_loadingScreenUpdate` steps in the loader: dialogue sort, ref resolve) | |
| Starting up the game (`TES3Game_initialize` 0x417880), quick-start | yes | yes | |
| Saving (`saveGame2` 0x4bbc30) | no splash of its own; only when one is already up (state 2) does it change the picture every 5 seconds, as loading does | | |
| Plain cell-to-cell exterior walking | no | only when the loader must stop and load (`loadCellsInGridRadius`) | |

[settled; r50_play_research §2.4; the saving row r58_open §21 (r50 had it M, not traced)]

- So the Splash art is for a new game, loading a game and starting up; door and teleport changes show only the bar with
  the fade, never a Splash image (this corrects the Play plan's line "Splash art shows at cell changes"). The 5-second
  cycle matters only for long loads. [settled; r50_play_research §2.4]

Sources: [r75_play_plan_and_open_rows](archive/r75_play_plan_and_open_rows.md), [r50_play_research](archive/r50_play_research.md), [r58_open](archive/r58_open.md), [r50_ui](archive/r50_ui.md)

## 12. Bink videos

### 12.1 The classes and the call chain

- `LoadScreenManager` (game object at `TES3Game+0x108`; ctor 0x4586c0) owns a `CutscenePlayer` (ctor 0x424c00, vtable
  0x7467a0). Manager state word: 0 = nothing shown (black), 1 = a movie is playing, 2 = a splash image is up, 3 = normal
  play (no cover). [settled; r50_play_research §1.1]
- Entry: `LoadScreenManager::startMovie` 0x4587e0 (7 args: file name, close-on-Esc flag, repeat flag, run-on-own-thread
  flag, "state after" flag, and two unused-looking flags including pause-music). It clears the splash, clears the camera,
  calls the player's vtable `openBink` (slot 3, 0x424cd0) and, if the player reports state 2 or 3, sets the manager state
  to 1. [settled; r50_play_research §1.1] "State after" (byte at +0x28: 0 for the new-game intro, 3 for the others)
  says whether the splash is shown afterwards. [open (M: the mapping to +0x28); r70_open_rows §10]
- Per frame: `LoadScreenManager::render` 0x458910. In state 1 it pumps the Windows message queue (PeekMessage /
  Translate / Dispatch until empty), then calls the player's `decodeFrame` (vtable slot 1, 0x4252e0). If the player is
  no longer in state 2 or 3 it calls `stopMovie` 0x458cc0. [settled; r50_play_research §1.1]
- `openBink` 0x424cd0 builds `Data Files\Video\<name>` and calls `BinkOpen`; if that fails and a CD drive letter is known
  (`global_cdDriveLetter` 0x7c6d8c, read at 0x424d39, 0x424ee0), it tries `<drive>:\Video\<name>`, so a movie can come
  from the disc; if both fail it shows the "could not find the movie" error box and the player stays in state 1 (closed).
  The drive letter is set by the disc check inside `_WinMain@16` 0x416e10 (0x416e59-0x41703b). [settled;
  r50_play_research §1.1, r57_names "The disc check"]
- `openBink` then scales the video to the screen (screen width and height divided by the video's, each on its own, so it is
  stretched, not letterboxed) [settled; r70_open_rows §10, r50_play_research §1.1], allocates two textures and a D3D state,
  unpauses Bink and sets player state 2. A second `openBink` while one plays (state 2 or 3) does not replace it: it opens
  the new file and queues it behind the current one (an 8-byte list entry: Bink handle + flags), so back-to-back movies
  chain. [settled; r50_play_research §1.1]
- `decodeFrame` 0x4252e0, one call per `render`: (a) if close-on-Esc is on, read the key state and test the fixed Esc key
  for "pressed this frame": if so, close and stop; (b) `BinkWait`: if the next frame is not due, return and do nothing
  (the caller just spins; no Sleep in the loop); (c) `BinkDoFrame`, copy the frame into the textures (`BinkCopyToBuffer`
  path), begin scene, draw one full-screen quad, end scene; (d) if repeat is off and the frame number equals the frame
  count: close, else `BinkNextFrame`; (e) the music rule (12.4). [settled; r50_play_research §1.1]
- `close` (vtable slot 5, 0x424ff0): `BinkClose`, then either starts the next queued movie (restoring its close-on-Esc /
  repeat / pause-music flags) or releases the D3D textures and state and goes to player state 1; it unpauses the music
  (`AudioController::MediaUnpause`) when the movie had paused it. [settled; r50_play_research §1.1]
- Player states (word at +0x4c): 1 closed, 2 playing, 3 paused (`CutscenePlayer_pause` 0x424fb0 toggles with `BinkPause`),
  5 dead/disabled (every method returns at once). [settled; r50_play_research §1.1]
- An optional thread: with `startMovie`'s thread flag set, `PlayerThreadFunction` 0x4244a0 calls `decodeFrame(1,1)` in a
  loop with `Sleep(1)` while the player is in state 2 or 3. All five callers pass the flag as 0 (checked in their argument
  pushes), so no shipped path uses it. [settled; r50_play_research §1.1]

### 12.2 `PlayBink` (script)

- Function table entry 0x7aa53c, opcode 0x1155; handler reached through the jump table 0x50d648 (index 0x155) at
  0x50cb2c; the call into `startMovie` is at 0x50cc2a. [settled; r50_play_research §1.2]
- Syntax: `PlayBink "<file>" <0 or 1>`. The CS compiler requires both: a missing file gives the error at 0x6c5434, a
  missing flag the one at 0x6c53c8; the file name is not looked up. The only vanilla caller found with its text is the
  ending: the script on Azura's disabled copy plays `mw_end.bik` with the second argument 1, after disabling player
  controls, then gives the ring and sets the journal. [settled; r50_play_research §1.2, r1_compiler]
- The second argument becomes the byte global 0x7ceba8 (written by the script parameter parser, read by the handler right
  before the call): nonzero = close-on-Esc on. So 1 means the player may skip with Esc; 0 means unskippable. Only Esc skips
  (no other key or the mouse). [corrected (meaning M: the global is written by the shared parameter reader); r50_play_research
  §1.2, §1.1 over r43_script §3 (which said the video ends on a key or the mouse unless the flag blocks it)]
- What the handler does, in order: (1) reads the game's volume settings (three byte values for the effects, footsteps
  and voice-class channels, by the getters at 0x50e410, 0x50e450, 0x50e490, and the music volume as a float) and sets all
  four to 0; (2) `switchToInteractiveState(1)` on the manager (stops any movie, drops the splash, state 3), then a
  state-reset call (0x50fc70); (3) `startMovie(file, closeOnEsc, repeat 0, thread 0, stateAfter 0, 0, pauseMusic 1)`,
  so the background music is paused (`MediaPause`) and resumed when it closes; (4) a blocking loop: while the manager's
  movie player is still playing (0x50fc90 true), call `render(renderSplash 1, readEscKeyState 1, renderMenu 1)`;
  (5) restores the four volumes. The script call does not return until the video ends or Esc is pressed (if allowed).
  [settled; r50_play_research §1.2]
- The video's own sound is Bink's, not those channels, so it is still heard, and no game volume reaches it (the exe imports no Bink volume call). [settled; r50_play_research §1.2, r58_open §31, r75_play_plan_and_open_rows §5]
  App (as of r53): `95_wg_play_talk.js` `runResult`: PlayBink in a dialogue result plays and the result goes on after it
  (r53_review).

### 12.3 Does the world stop?

- `PlayBink` runs inside the script interpreter on the main thread and spins in `render`, which draws only the video and
  pumps messages. The main loop is not entered, so while a video plays the game clock (GameHour and the day counters
  advance in the per-frame update), AI, physics, other scripts (global and local), animations, the weather and the sound
  system update all stop; player input is not read except the Esc test; the window stays responsive to the OS.
  [settled (by structure); r50_play_research §1.3]
- The script that called `PlayBink` resumes on the next statement, so anything after it runs in the same frame the video
  ends. [open (M); r50_play_research §1.3]

### 12.4 Music and sound

- `PlayBink`, the new-game intro and the startup logo pass pause-music = 1: the music is paused at open (`MediaPause`)
  and unpaused at close. The main-menu logo and the credits pass 0. [settled; r50_play_research §1.4]
- In `decodeFrame`, when pause-music is 0 the music system gets a turn each frame (`MusicEvent`); if the music is not
  playing, the music volume is above 0.001 and `CharGenState` is 0, it starts the title track
  (`Data Files/Music/Special/morrowind title.mp3`). That is how the menu logo gets its music. [settled; r50_play_research §1.4]
- Volumes are muted only by the `PlayBink` handler; the other callers do not touch them. [settled; r50_play_research §1.4]
- Movies ignore the volume settings: Bink is only handed DirectSound (0x424cb0) and the game imports no volume call from
  Bink. [settled; r58_open §31, §21 (r50_play_research had Bink's sound path unread)]
  App (as of r58): `96_wg_video.js` uses the Preview's master volume; keeping that is Static's choice.

### 12.5 Where each video starts

| Video (default file) | Ini key | Caller | When | Esc | Music |
|---|---|---|---|---|---|
| `mwind_logo.bik` | `[Movies] Company Logo` | `TES3Game_initialize` 0x417880 (call at 0x418f03) | at startup, before the menu | yes | paused |
| `mw_logo.bik` | `[Movies] Morrowind Logo` | `ui_mainMenu` 0x5fc540 (call 0x5fc90a) | the first time the main menu opens in a run, when `CharGenState` is 0 and the intro-done flag (`tes3_isIntroDone`) is not set | yes | not paused; title music plays |
| `mw_intro.bik` | `[Movies] New Game` | `game_startNewGame` 0x5faea0 (call 0x5fb4b8) | new game, inside the `[PreLoad]` loop (12.6) | yes | paused |
| `mw_credits.bik` | `[Movies] Credits` | `ui_MenuOptions_CreditsButton_onClick` 0x5fd740 (call 0x5fd7c4) | the Credits button on the main menu | yes | not paused |
| `mw_end.bik` and any script's file | n/a | `PlayBink` | scripts | script's 2nd argument | paused |

[settled; r50_play_research §1.5, r50_ui §4]

- The credits call has one extra push; whether its Esc and repeat flags are what the table shows was not checked.
  [open (M); r50_play_research §1.5, §"Unread (topic 1)"]
- No `mw_menu` file name exists in the program: the main-menu video is `mw_logo.bik`. The defaults are the
  `GetPrivateProfileString` default values, so the ini can rename them. [settled; r50_play_research §1.5]
- Main menu (`ui_mainMenu`): after the logo finishes (or Esc) it sets the intro-done flag, stops the movie and shows the
  static splash `Textures\menu_morrowind.tga` (pattern `%s\menu_morrowind.tga` with the texture folder). The menu buttons
  are laid out with the movie behind them. [settled; r50_play_research §1.5]
- The game never plays a video looped: `repeat` is 0 at all five callers. [settled; r50_play_research §1.5]
- `[Movies]` `Loading` and `Options Menu` keys exist in the ini but are never read by the exe. [settled; r58_open §31]
- Retail Morrowind.ini `[Movies]` names another file for the company logo than the exe's default, keeps the default
  Morrowind logo and intro, and has no Credits entry (so the exe's default plays). [settled; r58_open §31]

### 12.6 New game and the intro video

- `game_startNewGame` reads `[PreLoad]` `Cell 0`, `Cell 1`, ... (the exe formats `Cell %d`, with a space) from
  Morrowind.ini; for each non-empty value it loads that cell (an exterior through the starting-cell loader, an interior at
  0,0,0), and after the first one it plays the `New Game` movie (blocking loop, Esc allowed). With no `Cell 0`, no cell is
  preloaded and no intro movie plays. After the loop: `switchToInteractiveState`, `CharGenState` = 1, and
  `ProcessGlobalScripts` (the `Main` script then starts chargen, topic 4). [settled; r50_play_research §1.6]
- Retail `[PreLoad]` lists two cells, the Imperial Prison Ship and then Seyda Neen; the intro plays after the first.
  [settled; r58_open §31 (r50_play_research §1.6 had only Cell 0 read)] App (as of r58): matches.

Sources: [r75_play_plan_and_open_rows](archive/r75_play_plan_and_open_rows.md), [r50_play_research](archive/r50_play_research.md), [r58_open](archive/r58_open.md), [r57_names](archive/r57_names.md), [r1_compiler](archive/r1_compiler.md), [r43_script](archive/r43_script.md), [r53_review](archive/r53_review.md), [r50_ui](archive/r50_ui.md),
[r70_open_rows](archive/r70_open_rows.md)

## 13. Keys, mouse and settings outside Morrowind.ini

### 13.1 The key map lives in the registry

- The exe has no `[Input]` section in Morrowind.ini. `saveKeybinds` 0x406430 and `loadKeybinds` 0x406510 use
  `HKEY_LOCAL_MACHINE\Software\Bethesda Softworks\<name>` (format 0x7855ac, the key string at [0x7c6cdc]+4), the value
  `Controls Version` (DWORD 100; a different number makes the loader skip the keys), and one DWORD per action.
  [settled; r50_ui §5, r52_misc §10]
- The 34 actions in index order (registry value names, table 0x775768): 0 Forward, 1 Back, 2 SlideLeft, 3 SlideRight,
  4 Use, 5 Activate, 6 Ready Item, 7 Ready Magic, 8 Crouch/Sneak, 9 Run, 10 Always Run, 11 Auto Run, 12 Jump, 13 Next
  Weapon, 14 Prev Weapon, 15 Next Spell, 16 Prev Spell, 17 Toggle POV, 18 Menu Mode, 19 Journal, 20 Rest, 21 Quick Menu,
  22-31 Quick1..Quick10, 32 QuickSave, 33 QuickLoad. Three fixed ones follow (`keybindTest` 0x406f40, 0x22-0x24), tested on
  the keyboard: scan code 0x01 (Esc), 0x29 (the key left of 1: the console), 0xb7 (Print Screen). [settled; r50_ui §5]
- Each action has two slots of (code, device): slot 1 at struct+0x1b3c + 16 x index (code) and +0x1b40 (device); slot 2
  at +0x1b44 / +0x1b48. Device 0 = keyboard (DirectInput scan code), 1 = mouse (button 0-7; wheel 8 = up and 9 = down per
  `getKeybindDisplayString` 0x4072bd), 2 = joystick (button). Slot 2 is tested only when the joystick is enabled
  (this+0x18f0; `keybindTest`). The registry DWORD packs bytes high to low: slot 1 device+1, slot 1 code+1, slot 2
  device+1, slot 2 code+1 (0 = unset); `loadKeybind` 0x407650 undoes it. [settled; r50_ui §5]
- Defaults (`resetControls` 0x4073b0), DirectInput scan codes in hex: Forward 11 (W), Back 1F (S), SlideLeft 1E (A),
  SlideRight 20 (D), Use mouse button 0, Activate 39 (Space), Ready Item 21 (F), Ready Magic 13 (R), Crouch/Sneak 1D (left
  Ctrl), Run 2A (left Shift), Always Run 3A (Caps Lock), Auto Run 10 (Q), Jump 12 (E), Next Weapon 1B (]), Prev Weapon 1A
  ([), Next Spell 0D (=), Prev Spell 0C (-), Toggle POV 0F (Tab), Menu Mode mouse button 1, Journal 24 (J), Rest 14 (T),
  Quick Menu 3B (F1), Quick1..Quick9 02..0A (1..9), Quick10 0B (0), QuickSave 3F (F5), QuickLoad 43 (F9). Joystick slot 2
  defaults: button 1 Use, 0 Activate, 2 Ready Item, 3 Ready Magic, 4 Crouch, 5 Run, 6 Jump, 9 Toggle POV, 7 Journal,
  8 Rest. [settled; r50_ui §5]
  App (as of r52): the registry reader (Windows only, or a .reg export) is not written; Play uses these defaults.

### 13.2 Other registry settings

- `writeRegistrySettings` 0x4293a0 saves the other settings in the same key: Screen X / Y, Render Distance, Master /
  Voice / Effect / Footsteps / Media Volume, 3D Sound Quality, Shadows, Use Best Attack, Quick Save Rest, Help Delay, HUD
  Style, Menu Alpha, Mouse Flip Y, Cursor Off, AIDistance, Difficulty, Subtitles, Mouse Sensitivity, Horizontal
  Sensitivity. OpenMW and a clean Morrowind.ini carry none of it. [settled; r50_ui §5] Mouse Sensitivity and Horizontal
  Sensitivity are written as REG_DWORD holding the float's four bytes, as are Render Distance and Media Volume; Mouse Flip Y
  as REG_BINARY of one byte. The reader asks for no type. [settled; Play 2026-12-28]
- Render Distance is held to 2500..7168 when read (0x428d0f); with none in the registry it is 4834 (0x4289c8). The game keeps it at game
  object (0x7c6cdc) +0x4c, where the actors' sight test 0x53b200 reads it. The Video menu's slider (0x638140) changes the camera only;
  `writeRegistrySettings` copies the camera's value there when an options page is left, and at exit. [settled; r72_guesses_and_rows §1]
- That slider (`MenuVideo_RenderSlider`, built in 0x6372a0): sRender_Distance over it, sNear and sFar under it; 0 to 4668, the distance less
  2500, an arrow moving it 46 and the track 466. A move sets the far plane of both cameras at once. [settled; Play 2026-12-28]
- App: `95_wg_play_options.js` `viewDist` (Play's Video page), read by `73_wg_scripts.js` `viewDistance` and `25_sky.js` `farView`.

### 13.3 Mouse look

- Sensitivity: the world controller's +0xec (horizontal, registry "Horizontal Sensitivity") and +0xe8 (vertical, registry
  "Mouse Sensitivity"). Both start at 0.002 (constructor 0x40dcbc; a horizontal 0 from the registry becomes 0.002,
  0x428e68). The player controller (0x568910) takes the DirectInput counts as they are (0x406a50) and turns by
  radians = counts x sensitivity, with no frame time and no other factor on the mouse path; flip Y (`Mouse Flip Y` byte)
  negates the vertical counts. The turn keys add counts of frame time x vertical sensitivity x 50000.
  [corrected; r52_misc §10 over r50_ui §5 (units and defaults untraced, L; a 1.0 scale assumed)]
- The INI `[General]` also has `Flip Control Y`. [settled; r50_ui §5]

### 13.4 Retail Morrowind.ini values that bear on this topic

- The retail INI keeps 32 exterior and 10 interior cells cached (the exe's defaults are 25 and 5: 0x48377c, 0x48378f) and
  sets PC Footstep Volume to 0.7. [settled; r58_open §31] Its `[Movies]` and `[PreLoad]`: 12.5, 12.6.

Sources: [r72_guesses_and_rows](archive/r72_guesses_and_rows.md), [r50_ui](archive/r50_ui.md), [r52_misc](archive/r52_misc.md), [r58_open](archive/r58_open.md)

## 14. The main menu, saves and Options (Play 2026-12-28)

All read in `/CS-Ghidra/Morrowind.Original.exe`. `CharGenState` is 0 before a game, above 0 in character creation, -1 after.

### 14.1 The main menu (`ui_mainMenu` 0x5fc540, built by 0x5fb660, shown again by 0x5feb30)

- The buttons, top to bottom: Return, New, Save, Load, Options, Credits, Exit, each a picture 120 x 50 with nothing between
  them and no frame round them: `menu_return`, `menu_newgame`, `menu_savegame`, `menu_loadgame`, `menu_options`,
  `menu_credits`, `menu_exitgame` (`.tga` in `Textures`), with `_over` and `_pressed`. [settled; Play 2026-12-28, 0x5fb660]
- Centered across; down the screen at 0.95 of the room left before a game, at 0.5 once `CharGenState` is not 0.
  [settled; Play 2026-12-28, 0x5fc540]
- Left out: Credits once `CharGenState` is not 0; Return before a game and for the dead or dying; Save unless
  `CharGenState` is -1, for the dead or dying, in dialogue, and when Menu Mode was on before the menu opened. Options is
  always there. The splash is shown only before a game. [settled; Play 2026-12-28, 0x5fc540, 0x5feb30]
- New asks sNotifyMessage54 unless `CharGenState` is 0 or the player is dead (0x5fcc40); Exit always asks sMessage2
  (0x5fda70); both with sYes and sNo. Credits returns to the menu. [settled; Play 2026-12-28]
- Esc (`mainLoop` 0x41afa0, then 0x597f20): nothing while a question (MenuMessage), the save's name (MenuInputSave) or the
  race menu is up. In Options, the save list or the load list it goes back to the main menu; with the main menu up it
  shuts it; none of this before a game. [settled; Play 2026-12-28]

### 14.2 Saving and loading

- Both lists are 312 x 390 fixed frames: a heading (sSaveGame, sLoadGame), a scroll pane of names sorted by the file's
  time, and sCancel at the right. A save's tooltip: the cell, the picture (168 x 128), the player, sDay, sHealth, and
  the time of writing. No delete on the PC. [settled; Play 2026-12-28, 0x611350, 0x5dce20, 0x6122b0, 0x5dde80]
- The load list: a click loads, after sMessage1 (sYes, sNo) unless there is no game or the player is dead.
  [settled; Play 2026-12-28, 0x5dd1e0]
- The save list's first row is sSaveMenu1. Any row opens MenuInputSave: a text box 280 x 30 of at most 31 characters
  (empty for a new save, else the save's name), sOK, sCancel. A new save with no name gets sNotifyMessage65; writing over
  one asks sMessage4; Cancel shuts the list too. A failure shows sSaveGameFailed.
  [settled; Play 2026-12-28, 0x611950, 0x5c89b0, 0x5c8d70, 0x611a60, 0x5c9070]
- The Save button tests `CharGenState` -1, no dialogue, alive; else sSaveGameDenied (0x5fcf90). QuickSave's key works only
  outside Menu Mode and tests `CharGenState` alone (0x41b0d3). It writes `Quiksave.ess` over, named by `[SaveNames]`
  `Quiksave` ("Quicksave"). Every save shows the loading window with sNotifyMessage4 (0x4bbc30); no line follows.
  QuickLoad asks nothing and does nothing when there is no file (0x4c4800, 0x4c4530). [settled; Play 2026-12-28]

### 14.3 Options (four windows, `ui_buildPrefsMenu` 0x600fd0, `ui_buildAudioMenu` 0x5a10d0)

- Not one window but four fixed frames, 390 high, each with the same row of tabs: sPrefs, sAudio, sControls, sVideo. The
  tab used last opens first (0x5ff260, 0x5fd4f0); sOK and Esc save the registry and go back to the main menu. Always Run is
  not among them. [settled; Play 2026-12-28]
- Preferences, top to bottom: sDifficulty with its value in brackets, a slider 0 to 180 for -1 to 1 (shown x 100,
  0x602300), sEasy and sHard under it; sMenu_Help_Delay (0 to 100, sFast, sSlow); sTransparency_Menu (sFull, sNone);
  sAIDistance (sNear, sFar); then buttons saying sOn or sOff: sQuick_Save, sBestAttack, sSubtitles, sCursorOff. Defaults
  (0x40dac0): difficulty 0, help delay 0, menu alpha 0.8, AI distance 1/6, quick save on, the crosshair on, the other two
  off. [settled; Play 2026-12-28]
- The three sliders under Difficulty always show (0x600fd0). Help delay x 0.02 is the wait in seconds, 0 to 2 (0x595f30); menu transparency is the alpha of
  every `color_background` element, the help layer's (tooltips) too, at once (0x602030) [r114 §4]; AI distance is 1000 + 6000 x its fraction, 2000 at the default (0x602170, 0x571510).
  [settled; r73_reading_list §5]
  No Morrowind.ini key holds them: the registry's Help Delay, Menu Alpha and AIDistance (13.2). App (5.0.11): `95_wg_play_options.js`
  `helpDelay` (the menus' tooltips, `95_wg_play_menus.js` `tip`), `menuAlpha` (`--gm-background`, `95_wg_play_look.js` `paint`),
  `aiDistance` (`73_wg_scripts.js` `aiTurns`), kept in the browser.
- sQuick_Save writes a save named `[SaveNames]` `Autosave` before every sleep, rest until healed and wait, once
  `CharGenState` is -1 (0x610490, 0x610640, 0x6107d0). [settled; Play 2026-12-28]
- Audio: sMaster (0 to 250), sVoice, sEffects, sFootsteps, sMusic (0 to 100), sLow and sHigh, then s3dAudio. Kept as bytes
  of 250; defaults 250, 250, 250, 163 (65 %), music 0.8 (0x4288a0). Voice, Effects and Footsteps are each x Master / 250
  and not over each other; music has no Master. [settled; Play 2026-12-28]
- What each scales: Voice every voice line (Hello, Idle, Hit, Attack, Flee and the rest go through 0x528f80) and a
  script's Say; Footsteps the left and right foot sound generators (x 0.95 while sneaking, x the INI's `PC Footstep
  Volume` for the player, 0x46f4e0) and a jump's end in water (0x5620d0); Effects every other sound, the moan, roar,
  scream and land generators too. [settled; Play 2026-12-28]

### 14.4 The Mark on the map (`ui_MenuMap_updateMarkLocation` 0x5eb8c0)

- `Textures\menu_map_smark.tga` (a 4 x 4 square when the install has none), its corner 4 up and 4 left of the spot, in the
  Mark effect's color; on the map window's local map and the HUD's box, when the marked cell is among those drawn. The
  world map shows no mark. [settled; Play 2026-12-28]

### 14.5 Quantities, Esc over a menu, a forced greeting

- MenuQuantity (0x602d70, 0x603170): at least 300 wide; a centered heading (sPickUp; in a trade sQuanityMenuMessage01 for
  the player's goods, 02 for the merchant's), the thing's name (sGold for gold) with the count beside it, a slider that
  starts at the whole stack, sCancel and sOK. Enter and the space bar are sOK (0x6037c0, 0x603910). The count is a label,
  not a box. [settled; Play 2026-12-28]
- A click on a stack asks, in the pack (0x5cb530) and in a container (0x5b4bd0, 0x5b4d70) alike; Shift takes it all, Ctrl
  one. [settled; Play 2026-12-28]
- What is picked up from a container is put in the player's inventory (and counted as stolen) as it goes on the cursor
  (0x5b4d70); a click on the world then drops it (0x58f810). So it is a take, then a drop. [settled; Play 2026-12-28]
- Where it lands (0x590560): a ray from the camera through the cursor, iMaxActivateDist long, asks items and actors, statics, and outdoors the land; the nearest takes it when its normal's
  z is 0.5 or more, else it goes to the player's own position. Front faces only, the flat triangle's normal, not turned to the ray. [settled; r73_reading_list §2, r103_drops_and_view §1]
- A skinned shape is met by its bounding sphere (0x7dea4c is 1), and as the nearest of its root it throws that root's answer away: a person in front hides the items behind, not the statics or
  the land. [settled; r103_drops_and_view §1]
- At the player's position: standing (mobile flag bit 21, set by walking, falling and swimming on a floor) that is all; else a ray straight down from half the height, of any length and with no slope
  test, gives the floor. [corrected; r103_drops_and_view §2 over r73_reading_list §2.4 (bit 21 taken to skip the fall-back)]
- The reference (0x49b090): a stack is one reference with its count; gold becomes gold_001, 005, 010, 025 or 100 by the count (from 5, 10, 25, 100). Raised by the absolute lowest z of the record's box ("Bounding Box" node, else all
  geometry) when under 128; turned by all three of the player's angles; OnPCDrop set. Bound items are told by the sMagicBound...ID settings and refused (sBarterDialog12); nothing is dropped while bartering. [settled; r73_reading_list §2,
  r103_drops_and_view §3] (Play: `95_wg_play_menus.js` `drop`, `landing`.)
- The cursor over the world while a thing is held: 3 where it would land, 4 when it would go to the player's feet (0x58f810). [settled; r103_drops_and_view §1]
- Esc (`ui_handleEscapeKey` 0x597f20) shuts no menu of the game's. In Menu Mode it asks the top menu's unfocus handler
  (property 0x8043). With none (inventory, stats, map, magic) or a yes, the main menu opens over it, and all the others are
  hidden until it shuts (0x596610); a no makes Esc do nothing. The menu button asks the same before it leaves Menu Mode
  (`ui_toggleInventory` 0x594c10). [settled; Play 2026-12-28]
- Yes: a container (0x5b6fe0), so Esc opens the main menu over it and the menu button shuts it with Menu Mode. No: a
  companion's things (0x5b6fe0), dialogue (0x5be660), barter (0x5a7640), and all with 0x58f790: message box, quantity,
  rest, quick keys, book, scroll, alchemy, repair, persuasion, training. [settled; Play 2026-12-28]
- `MACT::greeting` 0x529260 (ForceGreeting, case 0x509f09) has no test for a menu: it turns Menu Mode on and opens the
  dialogue at once, over whatever is up. It does nothing for one dead, dying, below 0 fatigue or knocked down, and a
  werewolf player needs the script's `AllowWerewolfForceGreeting`. [settled; Play 2026-12-28]

### 14.6 The console (`ui_MenuConsole_onKeyEnter` 0x5b29b0; the commands 0x5028a0, opcodes 0x10d to 0x141)

- Enter writes the line in its own color, then compiles and runs it as a script with the picked object
  (`MenuConsole_current_ref`) as its reference and that object's script variables as its own. [settled; Play 2026-12-28]
- A function that answers prints `Name >> value` with two decimals; whole for XBox, PCGet3rdPerson, GetMasserPhase,
  GetSecundaPhase, GetAttacked, GetCommonDisease, GetBlightDisease, GetDetected and a few whose names were not matched
  (0x507479, 0x5074cb, 0x50751e). The reference is not written. [settled; Play 2026-12-28, 0x505770]
- Show prints `script->name = value`, a global `name = value`: shorts and longs whole, floats with four decimals.
  ShowVars (SV) lists the picked object's shorts, longs, then floats; with no object, or one with no script, every global
  and the running global scripts' variables. [settled; Play 2026-12-28, 0x10d, 0x10e]
- CenterOnCell (0x45d2d0): an exterior is entered at its middle on the land, not below 0; a room at its first DoorMarker,
  else at its first reference. Both face 0 (north). CenterOnExterior is the same for a square.
  [settled; Play 2026-12-28, 0x5064e5, 0x5064f9]
- ToggleGodMode: the player loses no health (0x557d0d) and no fatigue (0x5276d3), the readied weapon does not wear
  (0x55840f), and a spell always succeeds even without the magicka for it (0x4aab7c, 0x514e59), which is still spent.
  Nothing is filled up. [settled; Play 2026-12-28]
- ToggleCollision turns collision off for everyone and zeroes their speeds (0x118): no gravity and no jumps
  for anyone, the player moving along the look's pitch at the usual speed (0x55eeac, 0x543a40), and all put back on the ground when it is on
  again [settled; r73_reading_list §5]. App (5.0.11): every actor, `95_wg_play_options.js` `collision`, `73_wg_scripts.js`
  `collideOff`, `groundAll`, `06_gl.js` `_walkStep`; the game tries for about three updates, by the walker's
  ground step; fliers other than the player stay up, swimmers keep their depth, and outdoors anyone under the land goes to it + 2
  [settled; r122 §2]. ToggleAI (0x113), ToggleSky (0x115),
  ToggleWorld (TW, 0x116: objects, pick objects and land), ToggleWater (TWA, 0x129) and the rest say `Name -> On` or
  `Off`. TCB is the collision boxes, TCS the combat stats. [settled; Play 2026-12-28]
- ResetActors (0x13c, `ProcessManager::resetActor` 0x570f40): each actor in the simulation goes to the position its plugin
  gives, its movement stopped; no turn, no healing, no raising, and no fight ended. [settled; Play 2026-12-28]
- FixMe (0x131, 0x45d490): tries four sides at 128 units (ahead, right, behind, left, going on from the last
  one used) with a ray at the eye's height, and needs ground nearer than fFallDamageDistanceMin; the facing is kept, and
  with none free the player stays. [settled; Play 2026-12-28] The ray is level and 128 + the player's widest side long, and any hit blocks the side
  (0x45d7a0). [settled; r73_reading_list §5]
- FillMap (0x13e) marks every named exterior on the world map as ShowMap does (0x4c8540); it uncovers no ground.
  FillJournal (0x13d) adds every topic and journal entry. ToggleFogOfWar 0x13a. ToggleMenus (0x11e) also shuts an open
  dialogue (0x5be5b0). [settled; Play 2026-12-28] It hides every window, the HUD, the tooltips and the cursor (0x583e24) until it is turned back or the
  console opens (0x5b2d90). [settled; r73_reading_list §5] App (5.0.11): `95_wg_play_options.js` `toggleMenus`, the page's
  `wg-tm` (every window in the view, the console with them, the tooltip and the cursor).
- ShowGroup (0x133) and ShowTargets (0x134) list the ids of the picked actor's friends and of those it fights; OutputRefInfo
  (0x13b) its id, file indexes, file, cell and 3D state. [settled; Play 2026-12-28]
