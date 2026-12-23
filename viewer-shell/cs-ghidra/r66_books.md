# r66: books, scrolls, the journal and text macros (Morrowind.exe, read only)

`/CS-Ghidra/Morrowind.Original.exe`, 2026-12-23. H = read directly, M = one link inferred. Sizes are menu pixels.

## 1. Text macros (`Font::substituteTextMacros` 0x40be50) [H]
- `%` or `^`, then one of 33 words (table 0x775b3c), any case, the first the text begins with, whatever follows it: Name,
  Race, Class, Faction, Rank, Cell, PCName, PCRace, PCClass, PCRank, NextPCRank, PCCrimeLevel, then ActionForward, Back,
  SlideLeft, SlideRight, Use, Activate, ReadyItem, ReadyMagic, Crouch, Run, ToggleRun, AutoRun, Jump, NextWeapon, PrevWeapon,
  NextSpell, PrevSpell, TogglePOV, MenuMode, Journal, RestMenu.
- Name to Rank are the actor's it is given. Ranks are names in that actor's faction: a rank below 0 shows the first, PCRank is
  the player's in it, NextPCRank one more (the ninth stays; the first when not joined). Actions show the bound key.
- A known word with nothing to show (a faction word with no faction; ActionTogglePOV has no case) leaves a lone `%`.
- No known word: letters, digits, `-` and `_` after it name a global variable, shown with `%.0f` (short, long) or `%.1f`
  (float). None by that name: `%` is written and the rest goes on as text.
- Callers: a book's and a scroll's text and MessageBox (the actor is the player), dialogue and the journal (the speaker).
  MessageBox runs `sprintf` first, so its texts use `^`. Buttons are not filled in.

## 2. Book markup (`ui_htmlFormatter_*` 0x5aca60, 0x5acea0, 0x5ad340) [H]
- Tags: BR (one line break), P (two), DIV, FONT, B, IMG; attributes COLOR (six hex digits, no `#`), SIZE (ignored), FACE
  (`Daedric` is font 2, `Century Gothic` font 1, else 0), SRC, WIDTH, HEIGHT, ALIGN (first letter C, L or R). /FONT sets
  black and font 0 again. DIV breaks no line by itself.
- A line goes on the page when its BR or P is met: **text after the last one is never shown**. Pictures are placed at once.
- The text is wrapped to the page's width; a page is full when the next line or picture would pass its height. In the
  journal a colored line (the date) is not left alone at a page's foot.

## 3. Windows
- **Book** (`ui_buildBookMenu` 0x5ab6c0) [H]: 595 x 408, no frame, behind it `Menu_Book.NIF`: one quad with `Tx_menubook.tga`
  from u 0.099 to 0.901. Each page is 250 x 328, 15 from the top, centered in its half (left padding 20; right 10 and 20).
  Under the left page Take, the number (100 wide), Prev; under the right Next, the number, Close. The buttons are 57 wide; their
  pictures are 24 high and 40, 41, 42, 45 wide (English; German and French widths differ). Prev shows from the second spread,
  Take only for a book in the world. The mouse wheel turns the page.
- Drawn larger: 0.9 x view width / 640 (0x5ac2a0). A scroll: view width / 640 (0x6138a0).
- **Scroll** (`ui_buildScrollMenu` 0x613060) [H]: 512 x 335 on `scroll.tga`; Take top left and Close top right (46 x 20); the text
  384 wide in a pane 32 from the sides, 43 from the top, 38 from the foot, which scrolls.
- **Journal** (`ui_buildJournalMenu` 0x5d59d0) [H]: the book, with Options (`Tx_menubook_options_*`, 62 x 24) in Take's place.
  It opens on the last spread. Options puts a bookmark (`Tx_menubook_bookmark.tga` stretched 1.5244 x 1.4086, at 0.908 of the
  free width) over the right page and hides both button rows: the topics by letter, or the quests with one button that says
  Active or All (it switches), then Topics, Quests and Cancel. From a topic's or quest's pages Close goes back to the journal.
- Sounds: `book open`, `book page`, `scroll`. Ours does not play them yet.

## 4. The journal's date line (`JournalHTML::update` 0x415150) [H]
- `Day month (sDay DaysPassed)` in color 9F0000: the three globals as they stand, nothing added.
- `resetStateOnLoadGame` 0x40e8a0 sets DaysPassed to 1, but a new game (`resetAlteredData` 0x4c6dc0) then reads every
  global that a plugin has from that plugin again. So the first day is the last plugin's value: "Day 0" is right where
  a mod sets it to 0 (Static's `dgrandom.esp` does), and 1 is only for a load order with no such global.
