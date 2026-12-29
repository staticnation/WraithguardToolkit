# r70: more of the open rows that matter to the app (game, read 2026-12-28)

H = read in the code, M = inferred from it. Read only: nothing in the Ghidra project was changed, and nothing was run in
the game.

Program: `/CS-Ghidra/Morrowind.Original.exe` (unpatched; every address below). `/CS-Ghidra/Morrowind.exe` (the Code Patch build)
was compared where said. Checked first: the CS's script function table is at 0x6c1350, the game's twin at 0x7a9540. These are
rows r69 did not reach, or tried and left.

## 1. Dispel, the Cures and Remove Curse (0x461bc0, 0x461c40, 0x461cc0, 0x461d40)

Researched a second time, which overturned the first reading's advice (that a timed Dispel should roll at its magnitude every frame).

- Each handler keeps one static whole number (0x7c8304 common disease, 0x7c8308 blight, 0x7c830c Dispel, 0x7c8310 Remove Curse). It
  adds the effect's amount through 0x518460 and 0x519110, then calls the remover 0x4556c0 while the number is above 0 [H].
- **Nothing resets it** in the unpatched game: a search of the whole program for each address finds only its own handler's two
  uses, an add and a read. It is 0 when the program starts; not per cast, per effect, per target, on load or on a new game, and it is
  not saved [H]. These effects lack the 0x1000 flag that would take the amount back at the end [H].
- **What is added**: with no duration, the whole roll, once. With a duration, each frame's roll x the frame's time (0x514ab0 passes
  no more than what is left of the duration), cut to a whole number on its own, nothing carried over (0x5197c6) [H]. Durations are
  kept as the record has them (0x4aa3b0, 0x4ab040, 0x4abde8) [H].
- **All 19 Dispels among the masters' spells, enchantments and potions last 1 second** [H, read from the records]. So the frame
  rate decides: below (frames a second) points of magnitude a frame adds 0. Worked out from those steps, from a sum of 0 [M, not
  seen in play]: Dispel 5 and 20 never do anything at 30 frames a second or more; 50 is near certain at 30 and does nothing at 60;
  100 is near certain at 60 and does nothing at 144.
- Once the sum is above 0, any later Dispel rolls against it on every frame, so it is near certain however weak [M, as above].
- **The Code Patch mends Dispel** (fix 21): the number is set to 0 after every call (0x461d34), effect 57 gets the 0x1000 flag
  (0x11c4 for 0x1c4), so the whole roll counts once, and the effect ends after its first try (0x461d30). Its chance is the rolled
  magnitude, one try, any duration or frame rate [H]. Remove Curse and the Cures are the same in both builds [H].
- The Cures have no magnitude and add 1 a frame, and pass 100 as the chance, so their sum does no harm [H]. No spell,
  enchantment, potion or ingredient of the masters has Remove Curse [H].
- Wraithguard: `ui/src/93_wg_magic.js:164-169` rolls Dispel once at the rolled magnitude: the Code Patch's behavior. Keep it.

## 2. PlayGroup and LoopGroup (cases 0x507166, 0x5071bf; 0x470ae0)

- The script's flag is handed over unchanged as the request mode [H]. (0x7a91c0, which r43 took for a flag, is the group.)
- Groups 0-18, 35, 41, 43-127, 129, 130 and 146-149 are of the looping kind (table 0x78b0a8) [H]. For these: 0 waits for the
  current group, 1 starts now, 2 starts now with playback mode 2 [H]. PlayGroup's loop count is -1, so they loop until something
  else is asked; LoopGroup's count holds in all three modes [H].
- Asked again for the group already playing, before its Loop Stop, nothing restarts; only a waiting request is dropped [H].
- Groups 19-34, 36-40 and 42 play once: modes 0 and 1 only, 2 does nothing [H].
- Wraithguard: `73_wg_scripts.js:1202` plays a PlayGroup once unless the flag is 2, and loops a LoopGroup with flag 2 for ever.

## 3. SetAngle in the two builds (0x506e55)

- Unpatched: one axis is written into the reference's stored orientation, for every reference [H]. Patched: an NPC or creature
  uses the vector at reference +0x2c instead, and GetAngle reads the same place [H]. The rest is the same [H].

## 4. OnActivate's two bits (0x4e9610)

- Bit 1: the default action is allowed. Bit 2: activated, waiting for the script [H]. Activating while bit 1 is clear sets bit 2,
  stores who did it and stops there [H].

## 5. Tooltips (0x590d90, from 0x41cc2e)

- The world's tooltip is the inventory's: an item aimed at shows its icon and every row, not just its name [H].
- Order: name and count; then by type; weight; value; effects; enchantment; charge bar [H].
  - Weapon: Type and skill (melee adds one- or two-handed); Attack for bows, crossbows and thrown, else Chop, Slash, Thrust;
    Condition for types up to 10 only, so not for thrown weapons and ammunition [H].
  - Armor: rating, condition; the class stands in brackets after the weight [H].
  - Lockpick, probe, repair tool: uses, quality. Apparatus: quality [H]. A light has no duration row [H].
  - Weight has one decimal, quality two. No weight row at 0; no value row when the value or the weight is 0 [H].
  - A filled soul gem's value is its value times the soul [H].
- Doors and containers: "Lock Level: N", or "Lock Level: Unlocked" when a level remains; Trapped on its own line [H].
- Nothing is shown for a living actor in combat (behavior 3) that is not knocked down [H].
- Wraithguard: `95_wg_play_menus.js:905` shows only an item's name; `:536` (`itemTip`) differs in the rows above;
  `95_wg_play.js:330` writes "Unlocked" alone, and containers not at all.

## 6. Breath (0x568114, 0x5299f0, 0x5298e0)

- An actor cannot breathe when the cell has water, Water Breathing is 0, and feet z + its height x 0.03125 (a rescaled whole
  number) is under the surface; or, knocked out, whenever its feet are. Creatures that swim are exempt [H].
- Breath starts at fHoldBreathTime on coming up, falls by the frame's time, and below 0 costs fSuffocationDamage a second [H].
  Being knocked down, knocked out or out of fatigue empties it at once [H]. The HUD bar shows while it runs [H].
- Wraithguard: nothing in Play does this (`71_wg_walk.js:491` has the swim).

## 7. The map picture (0x420fb0, 0x4212f0, 0x41fea0)

- Before the picture every reference that is not an activator, a container or a static is hidden, and shown again after [H].
  So people, creatures, doors, items and lights are left out.
- Water is shown for the picture in a cell with the water flag [M: the same call shows and hides references].
- Wraithguard: `95_wg_play_map.js:88` (`people`) leaves out only people.

## 8. Combat choices

- 0x5375a0: the SHOOTER swimming, or under water by more than 0.7 of its height, scores a ranged weapon 0. r39_ranged was right
  over r39_spells [H]. A stack at condition 0 is never picked; thrown needs the ThrowWeapon group [H].
- 0x4958b0 (equip) has no condition test [H].
- 0x54d820: with no armor piece worn the blow is whole: no Unarmored rating, floor or minimum; the player still practices
  Unarmored [H]. Matches.
- 0x538940: an enchanted item counts when not cast once or constant, not already on the target, with a full charge [H]; the score
  uses its maximum charge, not its cost [H]. r39_spells had both otherwise.
- 0x539410: a Target spell is dropped with the target at the surface; a summon when one is active [H].
- 0x514ed7: the charge cost uses the caster's own Enchant, whoever casts [H]. Matches (`92_wg_combat.js:414`).
- 0x528630: actor flag bit 1 set answers false; an actor whose base does not swim is refused deep water [H; the names M].
- Wraithguard: `92_wg_combat.js:703` (`weaponScore`) tests neither the shooter's water nor a condition of 0.

## 9. Practice (0x56a5d0's other callers)

- Barter: Mercantile use 0 x the haggle in whole percent, only when the offer is above or below the price and taken (0x5a6777) [H].
- Persuasion: Speechcraft use 0 on success, 1 on failure; a bribe that works also gives Mercantile Speechcraft's use 1
  (0x600230) [H]. The app matches both. Repair 0x60e81c: Armorer use 0; recharge 0x60ecb2:
  Enchant use 0 [H].
- 0x52cfb9: as a fight starts, each constant-effect item the player wears is activated again and practices Enchant, use 1 [H].

## 10. Settled in passing

- Head turn (0x46e970): the local rotation, then about X by the horizontal value, then about Z by the vertical [H].
- Fortify Maximum Magicka (0x4626e0): 0.1 of the multiplier per point, then the derived values again [H].
- Night Eye outdoors: the value is added to each channel of the ambient light, in 0x43ef80 and again in 0x4105c6 [H].
- EnableLevelupMenu (0x5da820) opens the level menu with no test [H]. Matches.
- The class list keeps records with the byte at +0x84 set (Playable by position, M), sorted by name [H].
- PositionCell's lookup 0x4ba9b0 walks all cells by name with no interior test [H], so a named exterior can match [M].
- Movies: 0x424cd0 stretches width and height separately [H]. `startMovie`'s fifth argument shows the splash afterwards [M].
- Snow (0x4502a0): each frame, with chance (target - active) / target, it adds (target - active) x time / Entrance Speed flakes, at
  least one, as rain does [H].
- Ripples (0x51c9a0, 0x51c1e0, 0x51e860): a quad 1 unit under the surface, frames `water\<RippleTexture>NN.tga`, life
  RippleLifetime, size from RippleScale x to y, alpha through the three RippleAlphas at 0, 0.75 and the end of its life; none within 10 units
  of one in its first half; the oldest is reused [H].

## 11. Character creation

All H unless marked; read in the unpatched game, records in the three masters.

- **Heads and hairs** (0x60aeb0; the same bytes in both builds), read in the disassembly [H]. A body part is offered when all hold:
  its not-playable bit is clear (0x60b008), its race id is the player's, no case (0x60b023), its type is skin (0x60b034), its sex
  is the player's (0x60b04d), and its part is 0, head, or 1, hair (0x60b059). There is **no vampire test** (the vampire byte, +0x39,
  is never read) and **no first-person test** (the id is only compared with the player's present head or hair). In the masters the
  vampire heads carry the not-playable bit, so they stay out all the same.
- **Their order is load order** [H]. The builder walks the game's one list of records from first to last and adds each at the end. A
  new record goes to the list's end as its file is read (0x4c0cee, 0x4f1a40), files and records in order (0x4bd3b0); a later
  plugin's record with the same id is copied over the old one, which keeps its place (0x4c0d34 to 0x4c0db1). Nothing sorts
  them. In Morrowind.esm 17 of 40 race, sex and part groups are not in id order. The one the player has is chosen, else the first.
- A plugin that deletes a part marks the old record deleted (0x4c0d42); the builder does not test that mark. Whether the record
  is gone from the list by then was not read [M]; the app takes it out.
- **Before the race menu** the `player` record (Morrowind.esm, Tribunal.esm) is a male Dark Elf with `b_n_dark elf_m_head_01` and
  `b_n_dark elf_m_hair_01`.
- **The head's picture** (0x60a4a0, 0x60b170, 0x60c730, 0x60c900): head and hair at a fixed scale of 9, never fitted to the
  frame, so big and small heads differ in size. The camera is set up like the menus' own and takes its rotation (that it is
  otherwise the same is M). One directional light: ambient 0.25, diffuse white, no specular. The slider (0 to 100) starts at 60;
  a full sweep is one whole turn, 50 facing front.
- **Name** (0x5f8090): sNotifyMessage37 is shown for an empty name, and the window stays.
- **Create class** (0x5b8d40, defaults 0x4a7ee0): left to right name; specialization and two attributes; five major, five minor
  skills; then the description, Back and OK. It opens already filled: name sCustomClassName, Combat, Strength and Intelligence,
  majors skills 0 to 4, minors 5 to 9. Back or a finished class keeps the choices for the next opening.
- **Its pickers**: a skill already used elsewhere trades places with the slot being changed (0x61dc90); an attribute likewise
  (0x59f730). So the "twice" messages (sNotifyMessage24, 25) and "no specialization" (26) cannot come up by hand. The skill list is
  in three groups, Combat, Magic, Stealth (0x61d380). The description is typed in its own window (0x5bae30, 0x5c7fc0); OK is
  refused while it is open (sCreateClassMenu2).
- **Class list**: the byte at +0x84 is Playable: the record's 60 data bytes start at +0x50 (written whole at 0x4a7fc0).
- **Birthsign OK's jump to Seyda Neen**: the flag (0x7c67dc's object, +0xe6) is set only by the main menu's Quickstart button
  (0x5fe070), which exists when the ini's Quickstart is 1. A normal new game never does it.
- **CharGenState**: in the three masters only `CharGen` (10) and `CharGenDoorExitCaptain` (-1) set it; no dialogue result does.
- **A new game's globals**: 0x4c6dc0 puts every global on its list of records to read again from their plugins, after writing
  DaysPassed 1, so a plugin's value wins.
- **Fortify Maximum Magicka** (0x4626e0): adds magnitude x 0.1 to the magicka multiplier and works out the derived values again. The
  app matches (`95_wg_play_chargen.js:48`).

## Left open

- Where the ranged aim angle is set; the drawn look of playback mode 2.
- What Move and MoveWorld do to the starting position; Taunt when the roll equals the target; skill raises from books.
- The waits and exact order of the chargen scripts' message boxes (the scripts that have them are known, not walked through).

## Proposed names (not applied; `names.tsv` unchanged)

| Address | Now | Proposed |
|---|---|---|
| 0x7c8304, 0x7c8308, 0x7c830c, 0x7c8310 | (data) | `g_cureCommonSum`, `g_cureBlightSum`, `g_dispelSum`, `g_removeCurseSum` |
| 0x420fb0 | `attachCellSceneNodes` | `MapController_hideNonMapRefsAndAttach` |
| 0x4212f0 | `showCellAndAttachToWorld` | `MapController_restoreRefsAndDetach` |
| 0x5da820 | `ui_MenuLevelUp_sub_5DA820` | `ui_openLevelUpMenu` |
| 0x60b5a0 | `ui_MenuRaceSex_sub_60B5A0` | `ui_MenuRaceSex_releaseHeadParts` |
| 0x61dc90 | `ui_MenuSkills_sub_61DC90` | `ui_MenuSkills_onPickSkill` |
| 0x59f730 | `ui_MenuAttributes_sub_59F730` | `ui_MenuAttributes_onPickAttribute` |
| 0x5baac0 / 0x5bac80 | `ui_MenuCreateClass_sub_5BAAC0` / `_5BAC80` | `ui_MenuCreateClass_findMinorSlot` / `_findMajorSlot` |

## Recommended changes, ranked

1. H: running out of breath under water, with its HUD bar: new in Play, beside `71_wg_walk.js:491`.
2. H: an item aimed at shows its whole tooltip: `95_wg_play_menus.js:905`; the rows of section 5 in `itemTip` (`:536`), and "Lock
   Level: Unlocked" for doors and containers (`95_wg_play.js:330`, `95_wg_play_menus.js:908`).
3. H: PlayGroup loops a looping group until something else is asked, LoopGroup keeps its count with flag 2, and flag 2 does
   nothing for a once-only group: `73_wg_scripts.js:1202`.
4. H: the map picture leaves out doors, items and lights as well as people: `95_wg_play_map.js:88`.
5. H: no ranged weapon for a shooter in the water, no weapon at condition 0: `92_wg_combat.js:703`.
6. H: the create-class window opens filled (sCustomClassName, Combat) and trades places when a skill or attribute already used is
   picked: `95_wg_play_chargen.js:503` (defaults), `:513` and `:531` (pickers); keep the choices after OK (`:520`).
7. H: heads and hairs in load order, with no vampire or `1st` test: `95_wg_play_chargen.js:41-44` (filter and sort). The data must
   carry the order: `viewcore/src/playdata.rs:410` should number each body part when its id is first met and keep the number when a
   later plugin replaces it. `ui/tests/editor/play_chargen.test.js:67` expects a playable vampire head left out, so it changes too.
   With the masters alone only the order changes.

Withdrawn after the second look at section 1: "a timed Dispel rolls every frame" (every Dispel of the masters lasts 1 second, so a
Dispel of 5 would succeed about 97 times in 100 at 60 frames a second) and "Dispel's chance adds up over a session". Leave
`93_wg_magic.js:164-169` as it is.
