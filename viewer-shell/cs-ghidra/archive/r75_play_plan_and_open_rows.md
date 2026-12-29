# r75: PLAY_PLAN's reading list and open rows (game, read 2026-12-29)

The items PLAY_PLAN.md ("Still to read") and OPEN.md still held after r72 to r74, for Play. H = read in the code, M = inferred.
Read only: nothing in the Ghidra project or in the app was changed, and nothing was run in the game or in Play.

Program: `/CS-Ghidra/Morrowind.Original.exe` (unpatched; every address below). Checked first: the CS's script function table is at
0x6c1350, the game's at 0x7a9540. App lines are those of commit 7e391b3; `.js` files are in `viewer-shell/ui/src`.

PLAY_LUA.md's leftovers are questions about OpenMW and MWSE, not about the exe, so none is here.

## 1. Inventory

1. **The windows' order** (`UiInventoryTile` comparator 0x6319f0, `sortTiles` 0x631ea0). H. In turn: tiles with flag 4 first (laid out
   for barter: M); then what is worn; then the kind: weapons, ammunition, armor, clothing, potions, ingredients, apparatus; then
   every other kind by its record tag as a number, the larger first, which gives books (scrolls among them), lockpicks, lights, miscellaneous, probes, repair items;
   then the name, byte by byte (so capitals come before small letters). There is no sort by weight or value.
   - The item picker (`MenuInventorySelect` 0x5d4420) starts the same way, worn first, then the same kinds, tags and names. H.
   - The inventory object's own pass (0x49a0f0 with 0x49a880) is another order, of the stored stacks: H, a bubble sort that only runs on
     inventories with flag bit 0. Weapons and ammunition count as one kind, by weapon type; armor and clothing are ordered by slot.
   - App: by name alone, weapons and worn things mixed in (`95_wg_play_menus.js:221-240`). Change.
2. **Tile backgrounds** (0x5cc910, the tests at 0x5cce93 to 0x5ccfb8; Contents 0x5b67e0). H for the pictures' tests. Worn: `menu_icon_equip`. Enchanted:
   `menu_icon_magic`. Both: `menu_icon_magic_equip`. Flags exactly 5 (a split part with flag 4): `menu_icon_barter`, enchanted too:
   `menu_icon_magic_barter`; that this means laid out for barter is M (where flag 4 is set was not found). None of these: `menu_icon_none`. The Contents window knows only worn and enchanted. App has the first three (`95_wg_play_look.js:57`,
   `95_wg_play_menus.js:454-456`), not the barter pair. Small change.
3. Ammunition worn in part is split: the readied count is the worn tile, the rest a tile of its own (0x632500). H.

## 2. Dialogue

1. **Heard topics have no color of their own.** H. The list builder 0x5be6c0 gives every row the normal color, new or already there
   (0x5bed90 too), and it is made again after every click (0x5c0960), which sets no color either. App matches.
2. **A link goes dead when its topic leaves the list.** H (0x5be6c0). For each topic dropped from the list, its links in the text above are
   given the plain text's color and stop answering clicks. App: not checked.

## 3. Crimes

1. **A harmful spell** (`spellHit` 0x516d90, 0x5174af, 0x5174c9). H. An Attack crime under the weapon's own conditions (victim's side in no
   fight yet, the caster's not in the crime state). The difference: both the "did anyone see" test (0x570c60) and the alarm radius (0x5704b0) are
   asked about the **victim**, where a weapon's (0x556f40) are asked about the striker. So a spell from afar is judged by who is near and
   sees the target; the seer must not be of the victim's own group. Whether the player is in the list walked was not settled (0x56ef60's callers). The victim itself is added in any case, and does not know who did it (its flag bit 27) unless it
   sees the caster. App runs both through `struck` and centers on the player (`73_wg_scripts.js:1737`, `:1880-1893`). Change.
2. **An arrow, bolt or thrown weapon** (0x573860). H. As the weapon's: centered on the shooter.
3. **On leaving a menu** (0x595450). H. When a theft was done inside a menu, one Theft crime is filed as the menus close.
4. **The werewolf change** (`changeWerewolf`, 0x56dbd6, 0x56dbf5). H. First "does any non-creature outside the player's group see the player" (0x570a60);
   then the alarm radius around the player. Play has no transformation.
5. Seen by (0x570c60, 0x570a60): not in the player's group, active, the same cell indoors, sight, then the sneak roll. For an Attack the seer must
   also be within fAlarmRadius and may be a creature. H.
6. **GetAttacked is never cleared by a script or the fight.** H: the only clear is the setter's own false branch (0x50f660), whose one caller passes true.
   A save keeps it: ACDT flag 0x100 is written from it and read back (0x51ffc0, 0x52143c). The loader rebuilds these bits by OR, so it cannot
   take one away. App keeps `A.attacked` for the session; whether its saves write ACDT 0x100 was not checked.

## 4. Scripts

1. **MenuMode's list** (`ui_requestMenuModeOn` 0x595230, its callers). H. Set by: the inventory key's windows, dialogue, Contents, barter, book, scroll,
   journal, quick keys, alchemy, repair, rest and wait, level up, the console, the main menu and Options (Escape), a message box **with buttons**,
   every character creation window, the prison and death messages, and the engine's own error boxes. Not by a plain notice, a tooltip or the
   loading bar by itself; a load sets the byte directly. App's `menuOpen` (`73_wg_scripts.js:611`) covers these by `holds()`; the console was not checked.
2. **A `ref->` id is found once.** H (0x4fdb00, called by 0x40fc40 at start and each load, and by a console or result script's compile). The place in the
   compiled script is overwritten with the object, and a script marked done is not looked at again. For an object placed many times it is the
   first instance found.
3. **A killed script** (0x5028a0 sets the size to 0). H: the in-game load reads its compiled bytes again and clears its locals (0x4ff9d0, from 0x4c78a3),
   but does not write the size. So it stays dead until the game is restarted: M, no other writer was looked for.
4. **PositionCell's lookup** (0x4ba9b0) walks one list of all cells and compares each one's id, case ignored, with no interior test. H. An
   exterior with a name should then match: M, how an exterior's id reads was not checked.
5. **Random** (0x47b3b0). H: the C runtime's own `rand`, imported from the system's library, seeded from the clock at the first call. The
   range 0 to 32767 is that library's, so it stays M in the exe itself, but every user scales by 1/32767.
6. **After `PlayBink`** the script goes on in the same frame: the call holds a loop of frames until the video ends (0x50cc35 to 0x50cc71). H.

## 5. Videos and load screens

1. **`startMovie`'s arguments** (0x4587e0). H: file, close on Esc, repeat, decode on a thread, show the splash afterwards, unused, pause the music. So
   the fifth is the splash (byte +0x28). `PlayBink`'s second argument is close on Esc and nothing else. New game: Esc, splash after, music
   paused. Main menu and Credits: Esc only. The Credits call's extra push is a saved register, not an argument.
2. **The game's volume does not reach a video.** H: of Bink the exe imports open, close, pause, wait, frame and copy calls and the sound system's
   choice, and no volume call. App follows its master volume (`96_wg_video.js:239-245`): keep it if wanted, but it is not the game's.
3. **Labels.** H. `sLoadingMessage1`: the program's own start (`createScene`, 0x41a001). A save loaded in game: "Loading...", then `sLoadingMessage9` while
   the world is reset, "Loading..." for the file, then `sLoadingMessage4` for its cells. Reading the plugins: messages 3 and 4.
   A save being written: `sNotifyMessage4`.

## 6. Other rows

1. **Blight from a storm** (corrects r73 §6, "may wait for the next load"). The one function that starts carried diseases, 0x52c9b0, has four callers: the
   program's own starting cell (0x41a47f), the birthsign window's OK (0x5a91df), the quick start (0x5fe58d), and an actor entering play (0x524a3a), which
   leaves the player out. H. A normal save load is none of them. So a storm's blight sits in the player's list, seen by GetBlightDisease and cured
   as any other, **with no effect on the numbers**: M (the save's own spell list was not checked for it).
2. **Corprus** (0x464490). H. When it worsens, only its other effects that are AppliedOnce (flag 0x1000) start again, for that target, from a sum of 0; its
   clock goes back to 0. This confirms r73 §3.3.
3. **Landing sounds** (0x525d2d to 0x525dcd, 0x5620d0). H. Every actor but a creature coming down from a jump or a fall plays DefaultLand at the **full**
   footsteps volume, pitch 1; DefaultLandWater when the cell has water and the feet are below it, or on falling into deep water. The
   height or speed does not matter. App plays it over a speed of 150 only, louder with speed (`71_wg_walk.js:731`). Change.
4. **A werewolf's activation** (0x4e9610). H. Doors open. Anything else gives `sWerewolfRefusal` after one random growl, for the player only:
   containers `WolfContainer1` or `2`, items and books `WolfItem1` to `3`, creatures `WolfCreature1` to `3`, activators `WolfActivator1` (people were not read). The string
   names are the exe's symbols; their spelling as sound ids is M. Play has only the Scripts panel's test switch, so low value.
5. **The HUD compass** (0x5ec250, 0x5eb7bc). H. Each frame out of menus the arrow is put at the middle of its box and turned by the player's own rotation and the
   map's north. App matches (`95_wg_play.js:871`).
6. **0x5f73d0** shows the struck one's health bar: its maximum and current, full alpha, for fNPCHealthBarTime. H. Called on damage and by the hit roll,
   so a miss shows it too. App matches (`foeSeen`).
7. **Actor +0x36c** is the seconds an actor stays in its present busy state: a greeting, a corpse floating up, a knockout. H for its users (0x527680, 0x52e8b0,
   0x52eaa0, 0x523aa0). A greeting needs it at 0 (0x530df0), and every new package, fight or crime clears it.
8. **`canReachPosition`** (0x528630). H: true at once for no target or where it stands; flag bit 1 refuses; then a non-swimmer refuses a point deeper than a quarter
   of its height; flying, swimming, falling, attacking or following a path passes; else it must be able to stand there. What sets bit 1: still open.

## Not settled

- The wander idle's loop count: 0x533be0 asks for the idle with no count, and 0x53ded0 only stores the group and a second byte (1). Where it is played
  was not reached.
- Whether the AI asks an NPC to use a load door; the map's fog blob; the Touch spell's weapon part; the crosshair; the flags of the
  paper doll; the snow node's sorting: not reached this round.

## Proposed names (`names.tsv` unchanged)

Every function here has its name. Fields: tile +0x18 flags (1 part of a split stack, 4 laid out for barter (M), 8 worn); actor +0x36c `busyDuration`
(now `greetDuration`).

## Recommended changes, ranked

Built 2026-12-29: 1, 2, 3 (Play's NPCs do not fall), 6, 7 (the old way is a switch in Options). Not built: 4, 5, 8.

1. H. The inventory's order: worn first, then the game's kinds, then the name (`95_wg_play_menus.js:221-240`; the Order box at `:665` can keep the others, with
   the game's as the default). The barter and container windows use the same tiles.
2. H. A harmful spell's crime is seen from the victim, not the caster (`73_wg_scripts.js:1737`, `:1880-1893`: a center for `commitCrime`; the call is at
   `92_wg_combat.js:1646`).
3. H. Landing: always, full footsteps volume, NPCs too (`71_wg_walk.js:731`).
4. M. Blight from storms (r73's change 6), if built: the spell joins the list and the cure list, with no effect started.
5. M. `menu_icon_barter` and `menu_icon_magic_barter` on what is laid out for barter (`95_wg_play_look.js:57`, `95_wg_play_menus.js:454`, `95_wg_play_services.js`).
6. H. Links whose topic left the list go plain and dead (`95_wg_play_talk.js`; check first what it does now).
7. H. A video's sound at full, not the master volume (`96_wg_video.js:245`). Optional: the slider is handy.
8. M. A werewolf's activation refused with a growl (`95_wg_play.js:347`), once Play has the transformation.
