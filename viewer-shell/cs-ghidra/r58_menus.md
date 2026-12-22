# r58: how the game lays out its menus (Ghidra, `/CS-Ghidra/Morrowind.Original.exe`, read-only)

Facts in my own words, with addresses, for Play's windows (`PLAY_PLAN.md` P4, P5). Sizes were read in the decompiler and
each menu's own numbers found again as immediates in its disassembly; H unless a line says otherwise (M = decompiler only
or one step inferred, L = guess). No game art, font or text is copied: the Preview reads the install at run time.

## 1. The rules every menu shares

- **Units are screen pixels.** Sizes are plain pixels and nothing scales them with the resolution; only limits are taken
  from the screen (0.85 of the view's width or height, or all of it). A higher resolution makes menus smaller.
- **Box model.** *Border* is space outside an element's edge, *padding* inside it (from the outer edge, so a frame's own
  thickness counts in it). A side's own value wins when above 0, else the all-sides one. `width / height proportional` 1 shares
  what is left of the parent (written "fill" below); *auto* fits the content. Children run left to right unless
  *top to bottom* is set. `align` 0, 0.5, 1 puts them at the start, middle or end; **-1 spreads them** (first at the start,
  last at the end), which is how every "label ... value" row is made.
- **Text** is font 0 unless a font is set; no menu below sets another. Labels take `color_normal`.
- **Place** is counted from the screen's center, x to the right, y **up**.

### 1.1 The two frames

- **Drag menu** (`ui_createDragMenu` 0x63b5e0: inventory, stats, magic, map, dialogue, barter, container): background
  `color_background` at the Menu Alpha setting; a thick frame (`menu_thick_border.nif`); inside it the title row, then a second
  thick frame around the content. Title row: `menu_head_block.nif` left and right, each filling half of what the caption leaves;
  the caption between them with 10 left and right and 3 below, in `color_normal` (not the header color). Content: padding 4, 8 on top. Grab
  strips for sizing: 4 thick on all sides, corners 16 x 4 and 4 x 12. Least size 50 x 50, most the screen. A click brings it to
  the front.
- **Fixed frame** (`ui_createFixedFrame` 0x642550: message box, persuasion, all services, rest, character creation,
  level-up): one thick frame, padding 10, no title row, centered, fits its content unless a size is set. Its heading is a
  centered label in `color_header`.

### 1.2 Parts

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

- **Tile backgrounds** (`Textures\menu_icon_*.tga`, drawn unscaled from the top left): `none`, `equip`, `barter`, `magic`,
  `magic_equip`, `magic_barter`. M: which goes with which state is read from the names.
- **Item panes fill by column**: each column is as many 44 px tiles as fit, the next column to its right, and the pane
  scrolls sideways (step 44).

### 1.3 Colors (`init` 0x5941xx reads them in order; id = 0x80d1 + place in the list)

Three each (plain, over, pressed): normal 0x80d1, active, disabled, link, journal_link, journal_topic,
journal_finished_quest, answer 0x80e6; then header 0x80e9, notify 0x80ea; big_normal, big_link, big_answer (three each),
big_header, big_notify, background 0x80f6, focus, **npc_health 0x80f8, health 0x80f9, magic 0x80fa, fatigue 0x80fb**, misc,
weapon_fill, magic_fill, positive, negative 0x8100, count 0x8101. This corrects `r50_ui.md` 2 and 4, which had health at 0x80f8
and lacked the finished quest's three and `npc_health`.

Uses that surprise: the encumbrance, disposition and time-passing bars are `color_magic` (blue); a repair row's bar is `color_health`.

### 1.4 Fonts (`loadFonts` 0x40f190, `Font::load` 0x40c7b0, `appendGlyph` 0x40c3b0)

- `[Fonts]` `Font 0` to `Font 2` name files under `Data Files\Fonts`; a missing name is an error.
- `.fnt` (14632 bytes): float line height, int page count (8 at most), eight 36-byte page names, then 256 glyphs of 14
  floats: one not used, the corners' u, v (top left, top right, bottom left, bottom right), width, height, left kerning, right
  kerning, ascent. `.tex`: int width, int height, RGBA.
- A glyph's top is `ascent` above the baseline; the first baseline is one line height below the text's top. The pen moves by
  left kerning, width, right kerning. A block of `n` lines is `n` line heights plus the font's overhang (the largest
  `line height - ascent + height`, less the line height). Bytes above 127 go through a table first.
- Glyph color is the label's, multiplied in. Wrapping breaks at the last space that fits.
- That table (0x775a3c + byte) turns Windows-1252 into the DOS page 437, which is how the glyphs are numbered: é is 130.
  A letter with no glyph falls back to its plain form (À to A).
- The stock fonts carry the 437 page's western accented letters and little else above 127.

## 2. `[MenuStates]` (`ui_saveMenuPosition` 0x596fa0, `ui_loadMenuPosition` 0x5972c0; arithmetic read in assembly)

`MenuName=1.7  hw hh hx hy  mw mh mx my  home docked hidden`. A menu opened over another has the key `Menu-Owner`
(`MenuInventory-MenuBarter`): the same window has a place for each company.

- Two places: *home* (h, where the double click sends it) and *moved* (m). `home` 1 uses the first.
- `w`, `h`: the size over the screen's.
- `x`, `y`: **not** a position but where the window sits in the room it leaves:
  `left = x * (screenW - width)`, `top = y * (screenH - height)`. 0 is against the left / top, 1 against the right / bottom.
- `docked`: shown with Menu Mode only, 0 = pinned (stays up in play); pinned windows ignore `hidden`. `hidden`: closed by hand.
- Any version but 1.7, or no line: 0.8 of the screen (the float at 0x749938), held to the menu's limits and centered, and
  saved. With the HUD menu up it is the HUD's middle area instead of the 0.8.

## 3. The windows of Menu Mode

Sizes "W x H" are what the builder sets before the saved place replaces it.

- **Inventory** (0x5c9f90, 0x5c9ca0): 550 x 250; least 92 x 72 (grown so that one tile and the figure fit, 0x5cab40), most
  0.85 of the screen. Title: the **readied weapon's name**, or `sSkillHandtohand`. Row 1: the weight bar 100 x 24 (border 4, 0
  below) and the filters (All, Weapon, Apparel, Magic, Misc; 2 apart), the chosen one in the active color. Below, left: a
  thin frame (border 4, 3 on top, padding 4) with the figure, as wide as its height gives, and the armor rating centered
  under it; right: the item pane, sideways scroll.
- **Stats** (0x624dc0, skills 0x6266d0): 168 x 120, most 500 wide; its least and greatest height come from the left column.
  Title: the player's name. Left, at least 220 wide, three thin frames (border 4, padding 4): health, magicka, fatigue (label in
  header color, bar 130 x 18 with numbers); level, race, class (labels in header color); the eight attributes. Right: a scroll
  pane: Major, Minor, Misc, each a header-colored heading with rows indented 10, a divider after each; then factions (name
  only), birthsign, a divider, reputation, bounty. A value above its base is `color_positive`, below it `color_negative`.
- **Magic** (0x5e0aa0): 166 x 100, width 186 to 386, height 100 to 0.85 of the screen. Title: the readied spell or item, or
  `sNone`. Top: a thin frame with the icons of the effects in force, 16 x 16, 21 to a row, up to three rows. Below, one scroll
  pane: `sTypePower`; divider; `sTypeSpell` with `sCostChance` at the right; divider; `sMagicItem` with `sCostCharge`. Each
  list is a names column and right-aligned numbers, headings in header color.
- **Map** (0x5e8de0): 128 x 160, both also its least; most 0.85. Title: the cell's name, else its region or `x, y`. The map
  fills the window with no padding (4 on top); the world's background is 25, 36, 33, the local one black. The player is
  `Textures\compass.tga`, 32 x 32, turned about its middle. One button 10 from the bottom right corner: `sWorld` on the local
  map, `sLocal` on the world.
- Each of the four has a small dock button (`menu_rightbuttonup / down.nif`, 18 wide) at the title row's right end.

## 4. Dialogue, barter, container

- **Dialogue** (0x5bdd90, text 0x5c00d0): 275 x 350. Title: the speaker. Left: a scroll pane (border 4, padding 4), fills. Right
  column: the disposition bar, full width, 19 high, `color_magic`; the topics pane, **166** wide (210 in one language
  build): Persuasion and the services, a divider, the topics; the Goodbye button, full width. In the text: a topic's
  name in header color with half a line above; the answers to a question in the answer colors; notices in the notify color.
  At most 20 pieces are kept, the oldest dropped.
- **Barter** (0x5a3000): 350 x 270, least 350 x 220, most 0.85. The five filters; the item pane; a row with two 30 wide up and
  down buttons on top of each other, the total (label over number, centered) and `sYourGold`, `sSellerGold`, spread; a last row with
  `sMaxSale` left and Offer (`sBarterDialog8`), Cancel right. The player's own goods are in the **inventory window**
  beside it, not in this one.
- **Container** (0x5b3d10): 300 x 250, least 80 x 120, most the screen. The item pane, then buttons at the right (`sTakeAll`,
  `sClose`), with `sDisposeofCorpse` at the left for a body. The inventory window stands beside it. A companion's has a weight
  bar 100 x 24 at the left and the profit value.

## 5. Fixed frames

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

- **The date line** (0x60fc40): day, month name (`sMonth...`), then `(` `sDay` days passed `)`, the hour and `sSaveMenuHelp04` or `05`
  (a.m. or p.m.): hours above 12 lose 12, 12 takes p.m., 0 is written 12 with a.m. The pieces stand as `16 Month (Day 12) 2 p.m.`.
- **The level-up picture** (0x5dbb00, table 0x7b7b34): combat, magic and stealth increases as tenths of their total (C, M, S,
  truncated); start Acrobat; 8 or more: Warrior, Mage, Thief (the first that holds). Then, each replacing what came before:
  C 4 Rogue; 5 Scout if S 3, else Archer; 6 Barbarian if S 1, Crusader if S 3, else Knight; 7 Warrior. M 4 Spellsword;
  5 Witchhunter; 6 Sorcerer if C 2, Healer if the combat *count* is 3, else Battlemage; 7 Mage. S 3 with M 3 Bard; 5 Monk if
  the magic *count* is 3, else Pilgrim; 6 Agent if M 1, Assassin if the magic count is 3, else Acrobat; 7 Thief. Nightblade's
  picture is in the table but no mix reaches it. The text is the INI's section `sLevelUp`, key `sLevel` + the level, else `Default`.
- A row in a service list is `name - price sgp`; one that costs too much is in the disabled color and does nothing.

## 6. What the install holds for this

`Textures\menu_thick_border_*`, `menu_thin_border_*`, `menu_button_frame_*`, `menu_head_block_*` (eight pieces each, the head
block also `_middle`; 4, 2, 4 and 2 px thick), `menu_scroll_up / down / left / right / elevator` (32 x 32), `menu_bar_gray`,
`menu_divider`, `menu_icon_*` (64 x 64), `compass`, `Textures\levelup\*`, `Textures\Birthsigns\*`.

## 7. Not read

The body parts of one head share an origin: upright, the face toward -Y (measured on a stock head and hair), so Play draws the
two meshes together. Not read: the figure's and the race menu's camera (`ui_updateCharacterImage` 0x5cd2a0, `ui_MenuRaceSex_setupScenegraph` 0x60aeb0,
`_renderHead` 0x60c730); which pictures the frame and scroll NIFs name (taken from the texture names, M); the code page
table for bytes above 127; the tile background choice.
