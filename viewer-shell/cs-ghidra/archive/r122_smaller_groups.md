# r122: the smaller open groups (OPEN.md rows)

Game addresses are in the unpatched Morrowind.Original.exe. H = read in the code, M = inferred. The game and Play were not run.

## 1. Joystick (0x406dc0, 0x406780, 0x568910)

- H. Hat codes as Play has them: 0x20 up, then clockwise in 45 degree steps, a diagonal counts for both neighbors. The hat's number is in the code's high 16 bits, so 0x28 and up never match.
- H. Axis numbers: 1 X, 2 Y, 3 Z, 4 Rx, 5 Ry, 6 Rz. `Joystick Look Up/Down` 6 is Rz, `Look Left/Right` 3 is Z.
- H. `Joystick X Turns` on: X turns at 0.2 counts per axis unit, each axis cut to a whole number on its own (0x569166). Play the same (`95_wg_play.js:157`).
- H. X is then set to 0 before the pace and Run are worked out (0x568995). Play still counts it: `far` takes the larger of X and Y (`95_wg_play.js:147`), so turning hard on the spot holds Run, and turning while walking slowly speeds the walk up.
- H. The Slide keys turn too then, for the keyboard as well: frame time x the world's +0xe8 x 50000 counts, + for Right, - for Left, and the slide bits are cleared (0x569187-0x5691f4). This block has no test of its own for a joystick being on. The setting is 1 when the INI has no line; the INI read here has 0. Play slides.
- Recommendation: `far` from Y only while `turns`; Slide keys turn while `turns`.

## 2. Collision back on (tcl: 0x565380, 0x5239c0, 0x5259f0)

- H. Each active actor gets a clamp state of 1. Every update after that runs its collision step with "clamp" set, zeroes its speeds and adds 1, until it touches ground or the state reaches 4. So it lasts three tries or so, not until it lands.
- H. A flier is not put down (0x552de0): only the player is, by the walker's step. A swimmer is held between the floor + 2 and its swimming height (0x552e00), not dropped to the floor. Outdoors anyone under the land goes to the land + 2.
- Play: `groundAll` (`73_wg_scripts.js:1838`) puts every enabled actor but the player on the floor, fliers and swimmers too.
- Recommendation: skip those flying; leave swimmers at their depth, no lower than the floor.

## 3. Text above 127 (table 0x775a3c + byte, valid from 0x775abc)

- H. All 128 entries read. Besides the letters Play has, signs go to page 437's places: inverted ! and ? (0xad, 0xa8), « » (0xae, 0xaf), ° ± ² · (0xf8, 0xf1, 0xfd, 0xfa), ¼ ½ (0xac, 0xab), µ (0xe6), ÷ (0xf6), ª º ¬ (0xa6, 0xa7, 0xaa).
- H. Others fall to plain signs: ‚ ¸ to a comma, „ ¨ to ", † to +, ‰ to %, ‹ › to < >, ™ to T, © to c, ® to r, × to x, Ø ø to O o, Œ œ to O o, ¹ ³ to 1 3, Ð ð to D d, and what has nothing to _.
- H (data). The four fonts installed here have no glyph at any of those page 437 places, so ° or ½ has no picture in them; the plain signs do.
- Play's `glyphOf` (`95_wg_play_look.js:125`) has the letters, ß and eight signs. The rest give -1, so they are left out of the font it builds (`:178`) and the browser draws them in another font (M).
- Recommendation: carry the table's 128 bytes as they are.

## 4. Barter tiles (0x5a4310, 0x5a4820)

- H. Tile flags 5 is "laid out for barter": taking a tile up in the barter window, or dropping one there, sets 5 and moves the price; doing it to a tile with 5 sets 1 again and takes the price back. So flag 4 sorts what is on offer first and gives it `menu_icon_barter`.

## 5. A class skill listed twice (0x54ccc0, 0x56bbe0)

- H. The type a character's skill has (experience speed) is written pair by pair, major then minor, so the last one written wins. A level-up looks through the same pairs and takes the first, major before minor. A skill that is major 1 and minor 3 learns as a minor and counts as a major.
- Play takes major for both (`95_wg_play_fight.js:784`). Only broken classes show it, and Verify warns of them.

## 6. The new class (0x4a7ee0, 0x5b8d40)

- H. Majors are skills 0 to 4 and minors 5 to 9, stored in pairs, and the name is sCustomClassName. Play's guess (`95_wg_play_chargen.js:509-512`) is right.

## 7. A spell with another object's id (0x4bd670, the SPEL branch)

- H. The spell is handed to the found object's own copy method. Those of ACTI, APPA, ARMO, BODY, BOOK, CLOT, CONT, CREA, DOOR, INGR, LIGH, LOCK, MISC, NPC_, PROB, REPA, STAT, WEAP and AMMO test the tag and copy nothing. ALCH, ENCH and the leveled lists do not test it and take the spell's bytes as their own.
- H. In every case the object found gets the spell's plugin as its source, and its deleted mark when the spell is deleted. The spell itself is thrown away.
- M. So a spell sharing a weapon's id is missing in the game, and sharing a potion's id gives a broken potion. Verify's `object_tags` (`verify.rs:166`) does not have SPEL.

## 8. Settled, nothing to change

- H. Load screens (0x459a10): both passes list the same pattern and read the same name field, so every picture is in the list twice and the odds stay even.
- H. The loading bar is at 0.5, 0.5 while `MenuNotify3` is up, at 0.87, 0.91 when the HUD with its info button exists, and otherwise at 0.5, 0.99, where it is built (0x5deb50, 0x5ded20).
- H. HUD bars (0x5f3180): one top-to-bottom block, each bar 65 x 12 in a frame with a margin of 2 at the sides.
- H. The map's light travels along (0.71, 0, -0.71): from the west, 45 degrees up (0x6e7d60, 0x6d7420).
- H. RemoveItem with two alike worn takes off the first in the worn list (0x4965d0). A newly worn thing goes at the list's end, but a skirt and then a robe are swapped behind it (0x4958b0), so for rings it is the one put on first.
- H. The creature clone code (0x49ef60) puts on shields only, and only for a creature that respawns. Whether combat has a creature take up a carried weapon was not read here.

## Ranked

1. **H** `73_wg_scripts.js:1838` tcl back on: fliers and swimmers are dropped to the floor.
2. **H**, low: `95_wg_play.js:147` with X Turns on, X still sets the pace and Run; the Slide keys should turn.
3. **H**, low: `95_wg_play_look.js:125` signs above 127 that the game shows as plain ones (™ as T, † as +, Ø as O) are not in Play's font.
4. **M**, low: `verify.rs:166` a spell sharing an object's id is lost or breaks a potion; no warning.
5. **H**, low: `95_wg_play_fight.js:784` a skill listed twice in a class.
6. **H**, low: the loading bar's third place (0.5, 0.99) when there is no HUD; Play's `loading` (`95_wg_play.js:720`) has one place.
