# r72: guesses left in the app, and the rows r70 could not settle (game, read 2026-12-28)

Asked by Static, in two lists: guesses that Play's latest patches made, and open rows. H = read in the code, M = inferred. Read only:
nothing in the Ghidra project was changed, no app code was changed, and nothing was run in the game or in Play.

Program: `/CS-Ghidra/Morrowind.Original.exe` (unpatched; every address below unless said). The chargen scripts (section 14) were
read from the retail Morrowind.esm alone (79,837,557 bytes, 2002).

Checked first: the CS (`/CS-Ghidra/TES Construction Set.exe`) has its script function table at 0x6c1350, 12-byte entries, opcodes from
0x1000; the game's twin is at 0x7a9540.

The guesses named in the request are not in this checkout's TODO.md, nor in a branch searched. The app lines below are those of the
working tree at d958af1, so a patch not yet applied here may have moved or already changed them. r69 had settled part of the moons, torch,
PlaceAtMe, Disintegrate and area rows; they were read again here, not taken from it.

## 1. How far an actor is seen

- The sight test 0x53b200 fails when the 3D distance is over the float at game object (0x7c6cdc) +0x4c [H].
- That is the registry's `Render Distance`: read at 0x428d0f and held to 2500..7168; with no registry value it is the constructor's
  4834 (0x4289c8) [H]. So it is neither a constant 7168 nor an ini setting.
- The Video menu's slider (0x638140: slider + 2500, same limits) changes only the camera. `writeRegistrySettings` 0x4293a0 copies the
  camera's value to +0x4c (0x429446-0x429465). It runs when an options page is closed or changed for another, and at exit [H].
  So sight follows the slider once the page is left.
- Separate: starting a fight uses a constant 7168 (0x530750), and must pass this sight test as well.

## 2. Mid-body for a spell's area (0x5702b0)

- The distance is 3D, from the impact point to the actor's position raised by half of **that actor's own height** (0x5702b0),
  strictly under area x 22.1 [H]. So it is not 64 for everyone: 66.5 for a body of 133 (r71 section 2), less or more by creature.
- The player is added without the tests on the others' state (dead, knocked down or out) [H].

## 3. An NPC's torch (0x524e40, 0x524d00)

- After 20:00 the chance goes up in steps of 0.06 hour (3.6 game minutes), not by the hour [H, 0x524eed-0x524f7d]:

| Hour | A check passes |
|---|---|
| 20.00 to 20.06 | 10% |
| to 20.12 | 30% |
| to 20.18 | 50% |
| to 20.24 | 70% |
| later, and before 6.00 | 90% |

- The check is about once a second per actor, with a new roll each time; a torch once out is not rolled for again while it is dark. So nearly
  all have one out within seconds of real time after 20:15 [H for the parts, M for the sum].
- Only an **interior's** "sleeping is illegal" flag counts: 0x524d00 looks at the flag on its interior path alone (behave-like-exterior rooms
  included), and never at an exterior cell's [H].

## 4. The moon's eight pictures and GetSecundaPhase (0x444e20, 0x442500)

- `Moon::update` turns the phase day / 3 into a picture number through the jump table 0x4456e0, and the number picks the file at 0x445718.
  The two do not start at the same place [H]:

| Phase days | Picture | Number | GetSecundaPhase and GetMasserPhase |
|---|---|---|---|
| 0-2 | one_wan | 7 | 1 |
| 3-5 | new | 0 | 0 |
| 6-8 | one_wax | 1 | 1 |
| 9-11 | half_wax | 2 | 2 |
| 12-14 | three_wax | 3 | 3 |
| 15-17 | full | 4 | 4 |
| 18-20 | three_wan | 5 | 3 |
| 21-23 | half_wan | 6 | 2 |

- Both functions read Secunda's [H]. The app's `Sky.moonPhase().phase` is the phase day / 3, so 0 is one_wan and 1 is new there: folding that
  number as it stands would be wrong.

## 5. PlaceAtMe (0x45d960, 0x45dc60)

- **Blocked** is any hit of a level ray against the world object root (data handler +0x8c, where each cell's statics node hangs), from the anchor at
  z + the player's camera height, as long as the distance + the object's wider side (x or y) [H]. Doors, containers and activators hang under the pick root
  (+0x90) and do not block; which kinds go under which node was not read again here.
- Then ground is needed: outdoors, land that is at or above the anchor, less than fFallDamageDistanceMin below it, or not loaded; otherwise a
  ray straight down of that length must hit [H].
- Order 0, 3, 1, 2, 0, four tries; if all fail, the anchor's own position [H].
- **How far it looks for the surface**: from the distance above the anchor's z to the distance below it, a ray 2 x distance long at the spot,
  against the pick root, the world object root and, outdoors, land (0x590560). The nearest hit is used only when its normal's z is at least 0.5; else the anchor's z
  stays [H]. So a distance of 0 finds nothing and keeps the anchor's z [M].

## 6. A refused Lock (0x45f9a0)

- **No message.** A thing that is no door or container, an organic container, or one already locked at the same or a higher level: the handler
  returns without a word and changes nothing [H].
- sMagicInvalidTarget (setting 0x5a9) has one user, Soul Trap (0x463369), so Lock never shows it [H].
- The player still sees and hears the hit: the effect updater 0x518460 plays the effect's hit visual and hit sound without looking at what
  the handler did [H for the code]. An organic container does not get the glow over the object [H].
- Success: the level, the sound "Open Lock" and sMagicLockSuccess (0x5aa) [H].

## 7. The legs, swimming and in mid-swing (0x53fba0, 0x540a90, 0x470ae0)

The slots are worked out again every frame: the legs ask for the move if there is one, else the stance idle; then the legs may copy the arms.

- **On land**, legs that hold the stance idle copy the torso's group, mode and forced time, so a standing swing is whole-body. Sneaking:
  never [H].
- **Swimming**, it turns on whether the model has the group SwimAttack1 [H]:
  - without it: legs that hold IdleSwim keep it, and only the arms swing;
  - with it: the legs copy only one of the groups between Attack3 and HandToHand (the swim groups), not a weapon's.
  Which of the retail skeletons has the group was not checked.
- **Starting to move in mid-swing**: the legs take the move at once, from its Start, and the swing goes on above them [H].
- **Stopping in mid-swing**: the legs take the swing's group at once, from that attack's own Start key, so for a moment they trail the arms
  [H for the code, M for how it looks]. They fall in step whenever the game forces the swing's time, which it writes to every slot that asks
  for it: held at the top (0x541518), at the release (0x541862) and at the start of the follow-through (0x5415f0).
- A readied spell's idle (IdleSpell) is copied over on the legs only by SpellCast [H].

## 8. Disintegrate Armor's order (0x460926-0x460a6f, table 0x460b38)

- A fixed ranking over the whole worn list, not the first in the list: shield, cuirass, left pauldron, right pauldron, left bracer, right
  bracer, left gauntlet, right gauntlet, helmet, greaves, boots (slots 8, 1, 2, 3, 9, 10, 6, 7, 0, 4, 5) [H].
- Left before right is confirmed by the slot names (table 0x7944f8, read by `getSlotName`): 2, 6 and 9 are the left ones, 3, 7 and 10 the right [H].

## 9. Where the ranged aim angle is set (animation data +0x1c)

- One setter, 0x46fd70, with three calls [H]. Its value is the sine of the pitch (the aim matrix's third row, second value), not an angle.
- The player: in the input handler, only in a frame where the mouse moved up or down (0x569472-0x569498): the body gets the look's pitch, the first-person
  arms get 0.
- Anyone else: once, when the shot leaves, from the aim of the shot itself (0x572fd0-0x572fed, in the launch 0x572970). So an NPC draws
  with the aim of its previous shot, and tilts to the new one at the release [H for the calls, M for the look].
- No reset was found; `proceduralAnimation` 0x46e970 only reads it. The torso shows it only while a ranged group plays (animation_and_nif.md
  10.2).

## 10. Skill books (`readSkillBook` 0x4a2700)

Called when a book is activated (0x4e97fa, 0x4e980e) and when one is used from the inventory (0x5cfd24).

- If the book record's skill is not -1: the base skill goes up by 1, held to 100 (0x401060). Then, for the player [H]:
  - level progress and the governing attribute's count both rise by **iLevelupMajorMult for a minor skill** and iLevelupMinorMult for a major one; a misc
    skill adds iLevelupMiscMultAttriubte to the attribute alone. It is the same swap as in training, and nothing shows while all are 1.
  - This happens at skill 100 too, where the skill itself does not move.
  - Nothing goes to the specialization count, and practice in the skill is kept (an ordinary increase sets it to 0).
  - The message is sBookSkillMessage followed by sNotifyMessage39 (the skill and its new value); the sound is the file `Fx\inter\levelUp.wav`, not
    the `skillraise` of an ordinary increase.
- Then the **record's** skill is set to -1 and the record is marked as changed: every copy of the book is spent, and it goes into the save [H for the
  write and the mark, M for the save].
- Last, sLevelUpMsg when level progress is at least iLevelupTotal, and the book opens [H].

## 11. What Move does to the starting position

- **Nothing.** GetStartingPos (0x506d60) reads the reference's own position (+0x38). Move and MoveWorld write only the drawn node, or give it a velocity;
  for doors, containers, activators and statics `processProps` 0x563af0 then moves the node and writes the separate "new position" block
  (attachment 10, 0x4e59f0) [H]. SetPos (0x506d47) and Position do write +0x38.
- **An actor is different**: walking writes +0x38 every time (0x55fd20), Move included, since on an actor it only adds velocity. So GetStartingPos on an NPC or a
  creature gives where it is now [H].
- GetStartingAngle reads the reference's own rotation (+0x2c), and SetAngle and Rotate write attachment 10, so it keeps the placed angle [H].

## 12. Taunt when the roll equals the target (0x52a62e-0x52a785)

- It **fails**. Taunt needs the roll under the target; Admire, Intimidate and Bribe succeed on a tie [H].
- The difference is 0, not a leftover: the slot is cleared at 0x52a639. Disposition, Fight and Flee do not change; it gives the failure's practice and the
  failure's reply [H].
- A tie needs a whole-number target, for example one raised to iPerMinChance.

## 13. What was not read

- Which kinds of object hang under which root (section 5), and the SwimAttack1 group in the retail skeletons (section 7).

## 14. The vanilla chargen scripts' message boxes (Morrowind.esm)

All have one button, "Ok". The numbers are the scripts' own [H]. Each script's test at its top stops it in menu mode, so a box that comes "next" waits for the
one before to be closed [M for the box counting as menu mode]. Scripts marked * have no such test, but act only on activation. The Xbox texts are never used on the PC.

| Script | When | Boxes, in order |
|---|---|---|
| `CharGenWalkNPC` | 8 s, walks up, speaks, then once the line is done | how to move and look; controls come on the pass after it |
| `CharGenCustomsDoor` (now the ship's hatch) | player within 300, once | how to open the hatch |
| `CharGenClassNPC` | 1 s after the stat review closes; Stats menu, controls and RaceCheck come first in the same pass | 1: the Stats menu. 2, next pass: how to open and close menus. Then he speaks and the papers appear; 1 s after the line, 3: how to read and take them, with view switch and vanity on |
| `CharGenStatsSheet` | the papers picked up (inventory menu on) | 1: the Inventory menu, with fighting and magic on. 2, next pass: how to use it |
| `CharGenStuffRoom` | carrying the bread or the crab meat, the candle, the pick, the whiskey, the note: each once; standing on it, once | one box for each; several can follow in one pass |
| `CharGenDagger` * | first activation; then when equipped | 1: how to equip. 2: how to ready and swing |
| `CharGenBed` | first activation | about beds and resting; rest comes on. The next activation opens the rest menu |
| `CharGenDoorEnterCaptain` * | activated without the ring | look in the barrel; the door stays shut |
| `CharGen_ring_keley` | the ring picked up | 1: the Magic menu (on). 2: choosing a spell. 3: readying and casting, one a pass |
| `CharGenFatigueBarrel` | within 400, once | the Map menu (on before the box); jumping, fighting and magic after |
| `CharGenDialogueMessage` | the captain within 300, once | how to talk |
| `CharGenDoorExitCaptain` * | activated without the package | ask about your duties; the door stays shut |
| `CharGenJournalMessage` | within 300, once | the journal, and where to go |

- `CharGenClassNPC`'s other waits: 1 s after the class menu and 1 s after the birthsign, each before the next line; the menu opens when the line is done.
- `EnableRest` belongs to the bed: the bed's first activation is what turns Rest on. Play has Rest off until then already (`95_wg_play_chargen.js:175`).

## Proposed names (not written; names.tsv is unchanged)

| Address | Now | Proposed |
|---|---|---|
| 0x46fd70 | `adjustSpineForMarksmanAiming` | `setMarksmanAimPitchSine` |
| 0x572970 | `initStats` | `launchFromActor` |
| 0x53fba0 | `actionDataStateMachine` | `composeBodySections` |
| 0x4e5850 | `addAttachmentANewPosOri` | `getOrAddNewPosOri` |
| 0x78848c | none | `g_placeAtMeLastDirection` |
| game object +0x4c | none | `renderDistance` |

## Recommended changes, ranked

All in `viewer-shell/ui/src` unless said. None is made. These mirror the unpatched game; none needs a new Code Patch switch.

1. H: skill books. `95_wg_play_books.js:181-190`: a path of its own, not `skillUse`: +1 held to 100, the swapped settings for level progress and attribute, no
   specialization, practice kept, sBookSkillMessage and levelUp.wav; mark the book record as spent and keep that in the save, not for the session.
2. H: GetSecundaPhase and GetMasserPhase give 0..4. `73_wg_scripts.js:843`: with p the app's phase, i = (p + 7) % 8, answer min(i, 8 - i).
3. H: GetStartingPos on an NPC or creature gives its present position. `73_wg_scripts.js:837`. Move and MoveWorld (`:978`) are right as they are.
4. H: a standing swing, cast, draw or sheathe is played by the legs too; not when sneaking, and in water by the rule of section 7. `92_wg_combat.js:537-576`.
   M for the timing: legs that stop in mid-swing start at the attack's Start key and fall in step at the top, the release and the follow-through.
5. H: the area from the impact point to each actor's position + half its own height, strictly under. `73_wg_scripts.js:3235-3241` (now feet, and `<=`). The player should
   also skip the state test there.
6. H: sight ends at the render distance: `73_wg_scripts.js:1418` (`los`), which `95_wg_play_rest.js:119` (`seen`) goes through. The value is M: a setting held to 2500..7168; 7168 is the slider's top,
   4834 the exe's own default.
7. H: Taunt succeeds only under the target. `95_wg_play_services.js:126`: `<` for taunt, `<=` for the rest; at `:137-139` a tie then changes nothing by itself.
8. H: Disintegrate Armor by the ranking of section 8. `92_wg_combat.js:1115-1116`; the comment "Guess" there can go.
9. H: PlaceAtMe's block test, ground test and surface. `73_wg_scripts.js:1045-1060`. Test statics only for the block.
10. H: a refused Lock stays silent but plays its hit visual and sound; organic containers refuse it. `93_wg_magic.js:374-379` and `:390-398`; the log text can stay. The container's flag
    must reach the page.
11. H: torches: no torch in an interior where sleeping is illegal, and the five steps after 20:00. `18_cellpreview.js:23-52`; beasts too, `viewcore/src/npc.rs:1304`. For a still
    picture a fixed roll per NPC against the step's chance would do (M).
12. H: an NPC's torso tilts to its shot at the release, by the sine of the pitch; the player's follows the look. Wherever the ranged aim is added to the spine (not found in
    `92_wg_combat.js`); small.

The chargen boxes need no change if Play runs the load order's scripts as they are: check only that a box counts as menu mode there.
