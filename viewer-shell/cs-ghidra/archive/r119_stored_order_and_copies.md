# r119: the stored order of an inventory, copies and tiles, four ledger functions (game, read 2026-12-30)

H = read in the code, M = inferred. Read only: nothing in the Ghidra project or in the app was changed, and nothing was run in the game or in Play.

Program: `/CS-Ghidra/Morrowind.Original.exe` (unpatched). App lines are those of commit 283c569. Takes up the functions r111 had read but not compared.

## 1. The stored order (0x49a0f0, 0x49a880)

- H. An inventory's own list is kept sorted: weapons and ammunition by weapon type, **the highest type first**; then clothing by slot, highest first; then armor by slot, highest first; then all else by record tag, highest first. (r75 §1 named the pass, not the direction.)
- H. Equal ones keep their places: the pass swaps neighbors only when the first is strictly lower, and new stacks go on at the end (0x47e360).
- H. When: at the end of the load of a plugin or a save (0x499bd0), after every add (0x497cd0, 0x498530), after the leveled lists are rolled (0x49a190), and when a container is closed (0x4a4460). A clone's list is copied from a sorted one (0x49a000).
- H. So **the record's order counts only between things of the same type or slot.**

## 2. What it does to the auto-equip pass (0x4d9a20)

The clone's constructor 0x4d8300 rolls the leveled lists first, then runs the pass over the sorted list. H for the order; what follows is worked out from it with r109 §1's rules.

- **A gauntlet beats a bracer** on the same hand: bracers (9, 10) come before gauntlets (6, 7), so the gauntlet goes on last and takes the bracer off, if its rating is over the Unarmored floor. This sharpens r109 §1's "the later in the inventory wins".
- **Boots beat shoes, and gauntlets beat gloves**, the same way: clothing comes before armor.
- **A tie between weapons of one skill** goes to the lowest type, as the last seen wins: one-handed long blades (1) before two-handed (2), bows (9) before crossbows (10) before thrown (11). Within a type, the later in the record.
- Rings, and two pieces of one slot, are as before: the record's order.
- M. A leveled pick comes after the plain things of its type or slot, not at its list's place.
- App: `auto_equip` (`viewer-shell/src/cellviewer/commands.rs:4539`) walks the record's order in both loops. Its test `boots_and_shoes_and_gauntlets_and_gloves_take_each_other_off` has shoes after boots, a glove after a gauntlet, and a bracer over a gauntlet win: none can happen in the game.

## 3. The weapon chosen in a fight (0x5375a0, 0x5374d0)

- H. It goes through the six weapon skills in the exe's order and, for each, the sorted list; a tie goes to the later. So within a skill the tie goes to the lowest type, as in §2. App: `weaponPick` (`92_wg_combat.js`) takes the later in the record's order.
- H. 0x5374d0: a thrown weapon needs no ammunition; a bow or crossbow takes the first stack of its class, and that stack's highest chop is added. App matches (`ammoOf`): the sort does not move stacks of one type.

## 4. When a copy is as new (0x4e7970), and tiles (0x633400, 0x632fc0)

- H. A copy's data can be dropped when it has no owner, **no script**, the usual count, full condition, uses or light time, no soul, and full charge. One caller (barter's loose things, 0x6337c0) lets an owner pass. App: `norm` has condition, uses, charge and soul; Play keeps no light time, and owners by kind.
- H. **Every copy with data is a tile of its own, count 1**, even when two are alike: tiles join only when they have the very same data (or none). App: `list` (`95_wg_play_menus.js`) joins copies that are alike into one row.
- H. **Every copy of a scripted item has data**, made as it is added (0x497cd0), because its script's variables are its own. So scripted things never stack in the window. A restocking stack is the exception. App: one row for them all.

## 5. Clouds (0x43ec20, 0x43ed00)

- H. Matches: the layers' opacity, the speeds, the turn at 4 (`cloudStep` in `25_sky.js`, the second layer in `06_gl.js`). As r52 §7 and r73 §6.4 have it.

## Recommended changes, ranked

1. **H** `src/cellviewer/commands.rs:4539` `auto_equip`: sort the items as §1 (a stable sort) before both loops, and correct the test named in §2. It changes what NPCs with both boots and shoes, gauntlets and gloves, or a bracer and a gauntlet wear. Goes with r109's changes 1 to 3.
2. **H** `ui/src/95_wg_play_menus.js` `WgCopies.list`: a row for each copy with data, and for each copy of a scripted item.
3. **H**, low. `ui/src/92_wg_combat.js` `weaponPick`: a tie to the lowest weapon type, then the later.
4. **M**, low. `auto_equip`: leveled picks after the plain things of their type or slot.
