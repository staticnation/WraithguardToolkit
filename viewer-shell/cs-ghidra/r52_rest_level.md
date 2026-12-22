# r52_rest_level: rest, wait, skill gain and level-up for Play (2026-12-21)

Written first from MWSE, OpenMW, UESP and earlier notes; **read in the game since (R53, 2026-12-21,
`/MW/Morrowind.Original.exe`)**. Section 0 lists where the game differs from that first account; sections 2 to 5 are
corrected in place. For `PLAY_PLAN.md` 2.7 and 2.10, P5. Facts in my own words; GMSTs by name.

Confidence: **H** read in the exe (address given); **M** one good outside source; **L** inferred.

## 0. Where the game differs from MWSE's and OpenMW's account (all H)

1. **Training swaps the two class multipliers** (`ui_MenuTraining_onTrain` 0x618190, test at 0x61835f). A class's
   skills are five pairs (minor, major). An ordinary increase (0x56bbe0) uses the Major settings for the second of a
   pair; training uses `iLevelupMajorMult` for the **first** (the minor skill) and `iLevelupMinorMult` for the second
   (the major). The attribute counter gets the same setting (not the `...MultAttribute` ones; misc uses
   `iLevelupMiscMultAttriubte`). Training also adds **no specialization count** and does **not** reset the skill's
   experience. With the exe's defaults (2 and 1) a trained minor skill gives 2, a trained major 1; with both 1 (the
   usual data) nothing shows.
2. **Rest fatigue uses encumbrance, not the fatigue ratio** (0x52b610, `LEA ECX,[actor+0x2cc]` at 0x52b7d0).
   OpenMW is right; r39_down 2's reading was wrong.
3. **An interrupted sleep does not level up.** The test is only in the time-passing menu's own end (0x634d40); the
   interruption closes that menu from inside the hour (0x6350b0) first. A werewolf, a jailed player or an open
   message box also get no level-up. The next completed sleep does it.
4. **One creature interrupts**, never more: 0x6350b0 returns after the first one placed (`iNumberCreatures` only
   fills a counter).
5. **Level progress is spent only from 10 up**: `postLevelUp` 0x56bdd0 tests a hardcoded `> 9`, then subtracts
   `iLevelupTotal`.
6. **A bonus that would reach 100** (x5 at 95, x5 at 96): for Strength, Intelligence, Willpower and Agility the exe
   gives no bonus at all when base + bonus >= 100 (picking it gives +1); Speed, Endurance, Personality and Luck keep
   the bonus and are capped at 100.
7. **Month lengths are one month late** (0x40ff50 reads the table at month - 1): month 0 has no days, each month gets
   the previous month's length, and after month 11 comes month **1**, not 0. MWSE's replacement indexes correctly.
   Past midnight GameHour becomes **0** (the fraction, or the whole overshoot, is dropped).
8. **The level-up picture is its own function** (0x5dbb00), not the class quiz's 0x605390; Healer, Assassin and Monk
   do compare raw counts with 3 where the rest use tenths (not an OpenMW slip).
9. **Enemies nearby** is one number per actor: its fight weight toward the player, at least 100. No follower, guard or
   range rule beyond what goes into that number (2.1).

## 1. Where the code is (addresses from MWSE and our name tables)

| Address | Name (MWSE / ours) | Role | Conf. |
|---|---|---|---|
| 0x610170 | `ui_showRestWaitMenu(allowRest)` | builds MenuRestWait; the flag picks Rest or Wait | H (MWSE calls it; our tables) |
| 0x41adb6 | call in `RunMainFrame` 0x41aaf0 | the Rest key opens the menu | H (MWSE hook site) |
| 0x5097ba, 0x5097dd | calls in the script dispatcher | `ShowRestMenu` (two branches: plain and from a bed) | H (MWSE hook sites) |
| 0x56f810 | `ProcessManager::checkNearbyEnemiesAllowRest` (G7: `checkIfCanRest`) | "enemies nearby" test over every simulated actor | H |
| 0x564fa0 | `AIPlanner::allowsResting` | per-actor part of that test (2.1) | H |
| 0x610420 | `UI_closeRestMenu` | closes the menu; the three button handlers follow it | H |
| 0x610490, 0x610640, 0x6107d0 | `ui_onClickSleep` (Rest), `ui_onClickRestUntilHealed`, `ui_onClickWait` | autosave, set sleeping or waiting, set the hours, roll the interruption (true, true, false) | H |
| 0x610578, 0x6106be, 0x6108b8 | the autosave in those handlers | only when the world controller's byte +0xe3 is set (the option) and CharGenState is -1; the name is Morrowind.ini's `Autosave` entry | H |
| 0x634b90 | `game_restCalcInterruption(isSleeping)`; also opens the time-passing menu | writes the interrupt hour and count globals | H |
| 0x634d40 | the time-passing menu's repeating event | one `game_restOneHour` per bar step; the end of the rest and the level-up test | H |
| 0x7bc068 | global: the hours left at which the rest is interrupted (-1 = none) | | H |
| 0x7d7530 | global: a creature count, used only as "greater than 0" | | H |
| 0x6350b0 | one hour of rest or wait (`(bool updateEnvironment)`; MWSE's `tes3.advanceTime` calls it once per hour while `restHoursRemaining` > 0) | the hourly pass (3) | H for the role (MWSE drives time with it), M for the details |
| 0x6350e9 | call to `checkForDayWrapping` 0x40ff50 inside 0x6350b0 | day, month, respawn rollover | H (MWSE hook site) |
| 0x635236 | call to `LeveledCreature::resolve` 0x4cf870 inside 0x6350b0 | picks the interrupting creature | H (MWSE hook site) |
| 0x635368 | call to `Cell::insertReference` 0x4dc030 inside 0x6350b0 | places it | H (MWSE hook site) |
| 0x634e92 | call to the music change 0x410fa0 (MWSE tags it "levelup") | the level-up music at the end of a rest | H (MWSE hook site) |
| 0x52b610 | `restRecoverStats` | per-hour recovery of health, magicka, fatigue | H (r39_down 2, r47_review) |
| 0x56a620 | `MACP::crimePrisonTime`, the jail sentence (not an hourly update) | calls 0x52b610 at 0x56a7c7; the only other callers are 0x6350b0 and travel (0x619809) | H |
| 0x60f900 | `game_calcHoursToFullyHeal` | works "until healed" out by division; does not call 0x52b610 | H |
| 0x56bbb0 | `MobilePlayer::wakeUp` | `WakeUpPC` (0x10e1) ends a rest (r43_script) | H |
| 0x56a5d0 | `MobilePlayer::exerciseSkill(skill, amount)` | adds skill experience (4) | H (name), 22 callers in 4.3 |
| 0x56a520 | `MobilePlayer::getSkillProgressRequirement(skill)` | experience needed for the next point | H (name), M (formula) |
| 0x56bbe0 | `MobilePlayer::progressSkillLevelIfRequirementsMet(skill)` | raises the skill and the level counters | H (name), M (rules) |
| 0x629fc0 | `ui_messageOnSkillLevelUp(skill, buffer)` | the "skill increased" message | H |
| 0x5d90a0 | called at 0x5da091 while MenuLevelUp is built (MWSE `preLevelUp`) | level-up menu setup | H (MWSE hook site) |
| 0x5da181 | MenuLevelUp `performLayout` | | H (MWSE hook site) |
| 0x5da620 | call to 0x626220 (stats pane update) at the end of applying the level (MWSE `levelUp`) | | H (MWSE hook site) |
| 0x5da818, 0x5db0fc, 0x5dc407 | MenuLevelUp finish, attribute select, tooltip (our labels) | | H (labels) |
| 0x605390 | `ui_resolveClassImageAndGetClassID` (r50 3.4) | the class quiz table; very likely also the level-up picture (5.3) | L for the reuse |
| 0x50b936 | `EnableLevelupMenu` (0x1158) case | opens the level-up menu from a script | H (r43_script) |

MobilePlayer fields (MWSE layout, **M**): +0x56c eight ints, skill increases per attribute since the last level;
+0x58c three ints, skill increases per specialization (combat, magic, stealth); +0x5b9 sleeping; +0x5bb waiting;
+0x5d8 the position where the rest started; +0x5e8 level progress (major and minor increases); +0x5ec rest hours
remaining; +0x5f4 27 floats, skill experience. A skill's statistic is 16 bytes: base, current and so on, then +0xc
the skill's type for this character (major, minor, misc).

## 2. Opening the menu: can the player rest here?

### 2.1 The Rest key (`mainLoop`, 0x41ac40 to 0x41adb6) (H)

The menu is not opened while the player's byte +0x5b0 or the world controller's menu byte +0xd6 is set. Then:

1. **Footing**: `sNotifyMessage1` when the player is flying (levitating) or jumping (movement bits 13, 12), has its
   feet below the water level of a cell with water (0x529540; ankle-deep counts), or stands on a reference whose
   script is named `lava`.
2. **Enemies** (0x56f810, asked even after 1, so both messages can show): `sNotifyMessage2`.
3. Then 0x610170(allowRest), if neither message showed: **Wait** (0) in a cell flagged no-sleep (cell flag bit 2) or
   when the player is a werewolf (flag bit 10); else **Rest** (1).

**Enemies, per actor** (0x564fa0): an actor blocks rest when it is in the simulation, not disabled or deleted, not
dead or dying, not under water (0x5293b0 with 64: swim height still below the surface), and its fight weight toward
the player (`getActionWeightFight` 0x530a20) is 100 or more. That weight: 100 if the player is on its hostile list;
else 0 with Invisibility, or Chameleon above 74, on the player; else 0 if the player is its own friend (followers);
100 if a friend of it is fighting the player; guards in the special cases of the same function (the player in combat,
a werewolf, or a wanted player) get 100; otherwise Fight (+ `iWereWolfFightMod` for guards against a werewolf), plus,
when Fight is not 0, `iFightDistanceBase - fFightDistanceMultiplier x distance` (height left out for a flying or
swimming actor), plus for NPCs `fFightDispMult x (50 - disposition)`; below 100 counts as 0.

### 2.2 `ShowRestMenu` from a script (0x509583) (H)

Enemies (`sNotifyMessage2`), then feet under water only (`sNotifyMessage1`); no flying, jumping, no-sleep cell or
werewolf test; it always opens in **Rest** form (beds work in forbidding cells). If the scripted reference is owned
(by an NPC other than the player with no permitting global, or a faction whose required rank the player lacks) and
some NPC detects the player (0x570a60), a crime is raised and `sNotifyMessage64` shows instead of the menu.

### 2.3 The menu (0x610170, `ui_MenuRestWait_setRestType`) (H)

- Until CharGenState is -1, the menu opens only after `EnableRest` (the flag 0x610170 tests).
- Rest form: `sRestMenu3`, the Rest button, and "Until healed" when 0x60f900 gives more than 0 hours (so also when
  only fatigue is short). Wait form: `sRestIllegal`, the Wait button. A werewolf sees `sWerewolfRestMessage`.
- The hour slider starts at its first step (1 hour).

## 3. One hour of rest or wait (`game_restOneHour` 0x6350b0) (H)

In order: GameHour + 1; `advanceDay` 0x40ff50; lighting and weather if asked; global scripts (once per hour); a dead
or dying player ends the rest here; then **every loaded mobile actor** (the world controller's list +0x33c, the player
included) gets `restRecoverStats(waiting)`; then the interruption test (3.1); else: magic items recharge by
3600 / timescale seconds, the player's casting is interrupted and **all active magic advances 3600 / timescale
seconds** (`processMagicsOneHour` 0x455240), effects and projectiles are cleared, `updateAIOneHour` 0x56fcd0 (a
finished wander goes home, a travel jumps to its end, done escorts and follows are dropped, an unfinished wander with a
distance jumps to a path grid node in range), and the hours left drop by one.

- **Clock**: `advanceDay` also adds the frame's own time (timescale x frame time / 3600) to GameHour, the "small extra
  increments". Past 24 (strictly): weather days-remaining - 1, day + 1, DaysPassed + 1, **GameHour = 0**; a day past
  the month's length (table 0x775e40, read at month - 1) rolls the month (12 and up: month = 1, year + 1), and then
  `MonthsToRespawn` - 1, at 0 containers respawn and it resets to `iMonthsToRespawn`.
- **Recovery** (`restRecoverStats(isWaiting)` 0x52b610):
  - Sleeping only (not waiting): health + 0.1 x current Endurance, when 0 < health < base, capped at base.
  - Sleeping only: magicka + `fRestMagicMult` x current Intelligence, when below base and the Stunted Magicka bit
    (+0x10 bit 18) is clear, capped at base.
  - Always: fatigue (below base) + `fEndFatigueMult` x Endurance x (`fFatigueReturnBase` + `fFatigueReturnMult` x
    (1 - encumbrance / capacity)) x 3600, capped at base. No clamp on the encumbrance ratio.
  - No vampire case in this function.
- **Rest until healed** (0x60f900): the largest of three counts, each rounded up (tolerance 0.001), no cap and no
  minimum (the button uses at least 1): missing health / (0.1 x End); missing magicka / (`fRestMagicMult` x Int), 0
  when stunted; missing fatigue / the hourly fatigue above.

### 3.1 The interruption (H)

- **Rolled once, as the rest starts** (0x634b90), only when sleeping and the player's cell is exterior or behaves as
  one (or there is no cell). x = rand mod hours; if x < `fSleepRandMod` x hours, the interrupt point is
  int(`fSleepRestMod` x hours) hours left, and the count is rand mod `iNumberCreatures` (0 becomes 1).
- **Fired** in the hour (after recovery, before magic) when the hours left are at or below that point, the player is
  not jailed, no message box is up, and the cell's region has a sleep creature list. The list is re-rolled until it
  gives a creature; **one** is placed 256 units in front of the player (the PlaceAtMe routine, direction 0) with the
  player's rotation. Then the rest ends (hostility expiry, wake, `sSleepInterrupt`); **no level-up**.
- With `fSleepRandMod` 0.25 and `fSleepRestMod` 0.3, 1 to 3 hours are never interrupted (the point rounds to 0 or the
  roll fails).

### 3.2 After the last hour (0x634d40) (H)

Menu closed with a 0.5 s fade. If it was Rest (sleep), not a werewolf, not jailed, no message box, and level progress
(+0x5e8) >= `iLevelupTotal`: the music `Data Files/Music/Special/MW_Triumph.MP3` and the level-up menu. Then
hostility expiry and `wakeUpPC`. Waiting never levels. Training and travel also pass time without this test
(training: 2 hours as waiting).

## 4. Skill experience and skill increases

### 4.1 Experience needed (0x56a520) (H)
- (base skill + 1) x the type setting (`fMajorSkillBonus` for type 0, `fMiscSkillBonus` for type 2, else
  `fMinorSkillBonus`), x `fSpecialSkillBonus` when the skill's specialization is the class's.
- The type is the player's skill statistic +0xc, not read from the class here.
- **Vanilla bug** (r40_mcp_a fix 195, M): after character creation the type stays "misc" until a save and reload.

### 4.2 Gaining experience (0x56a5d0) (H)
- Nothing for a werewolf (flag bit 10). Else experience += amount (which may be negative; not below 0), then 0x56bbe0.
- The amount per action is the SKIL record's `UDAT` (M). The float is at +0x5f4 + 4 x skill (H).

### 4.3 Who calls it (22 calls; the calling function is H from the exe's references, the skill and action passed
### were not read, so the "use" column stays M/L)

| Site | Nearest named function | Likely use |
|---|---|---|
| 0x4eb387, 0x4eb586 | `attemptPickProbe` | Security: pick a lock, disarm a trap |
| 0x5154ee, 0x5158e3 | the spell instance's `process` | a successful cast (the school's skill); using an enchanted item |
| 0x5259ad | after `resolveCollisions` | Athletics or Acrobatics (L) |
| 0x52985a | `jumpingFalling` 0x5295d0 | Acrobatics: jump or fall |
| 0x52cfb9 | `applyEquippedConstantEffectEnchs` | Enchant (L) |
| 0x54db5a | `applyAR` | armor skill (M) |
| 0x5568be | `attackCheckMeleeHit` | weapon hit (the weapon skill) |
| 0x556ca8 | `applyPhysicalHit` | armor hit (the armor skill) or Block |
| 0x55771b | `combatWeaponStrike` | hand-to-hand or Block (L) |
| 0x59d187 | `AttemptPotionBrew` 0x59c030 | Alchemy: make a potion |
| 0x5a6777 | `GameBarterOffer` 0x5a66c0 | Mercantile: a successful offer |
| 0x5b5971 | `UI_showContentsMenu` 0x5b4220 | Sneak: pickpocket |
| 0x5c4cb6 | `AttemptCreateEnchantedItem` 0x5c3d90 | Enchant: create |
| 0x5d1ea8 | `game_eatIngredient` | Alchemy: eat an ingredient (L) |
| 0x6003b5, 0x600427, 0x60049c, 0x6004cd | the persuasion menu (0x600xxx) | Speechcraft: success and failure |
| 0x60e81c, 0x60ecb2 | `OnClickRepairOrRecharge` 0x60e260 | Armorer: repair; Enchant: recharge |

Sneak "avoid notice" and the athletics per-second gain come from code MWSE patches separately (PatchUtil), so they
may be outside this list. OpenMW: the Mercantile bribe action is listed in the data but never used in vanilla.

### 4.4 The increase (0x56bbe0) (H)
- Happens when int(experience) >= int(requirement) and base skill < 100. One point; experience set to 0 (no
  overflow kept).
- Major (second of a class pair): progress + `iLevelupMajorMult`, attribute counter + `iLevelupMajorMultAttribute`.
  Minor (first): `iLevelupMinorMult`, `iLevelupMinorMultAttribute`. Misc: counter + `iLevelupMiscMultAttriubte`,
  no progress. The specialization counter (+0x58c) + `iLevelupSpecialization`.
- Message, sound `skillraise` (no owner), stats pane, and `sLevelUpMsg` whenever progress >= `iLevelupTotal`.
- Training: section 0, 1. Books and jail: M (not read here).
- UESP: a save stores level progress in one byte (M; for the .ess work).

## 5. The level-up menu

### 5.1 Opening (H for the menu; M for the text's source)
- After a sleep (3.2), or by `EnableLevelupMenu` (r43_script). Built by 0x5d90a0, shown by 0x5da050. Title
  `sLevelUpMenu1` and the new level; a text read from Morrowind.ini (a section named by `sLevelUp`, one entry per
  level, else the default entry).

### 5.2 Choosing (`game_capLevelling` 0x5db2b0, select 0x5da870, finish 0x5da190) (H)
- Eight attributes, shown at base value; one at 100 cannot be picked. Coin icons = min(3, attributes below 100);
  finishing with a shown coin unplaced gives `sNotifyMessage36`.
- Bonus from the attribute's counter n (+0x56c): 0 gives 1; 1 to 9 `iLevelUp01Mult` to `iLevelUp09Mult`; 10 and up
  `iLevelUp10Mult`. For attributes 0 to 3 the bonus is offered only if base + bonus < 100, else the pick is +1; for 4
  to 7 it is always offered and the result capped at 100.

### 5.3 The picture (`ui_MenuLevelUp_setLevelUpImage` 0x5dbb00) (H for the method)
- From the specialization counters (+0x58c combat, magic, stealth): each as tenths of their total, truncated, then
  its own switch over combat, magic and stealth tenths in turn (later matches replace earlier ones), with
  `levelup/<class>` pictures from the table at 0x7b7b34; the start value is Acrobat. 8 or more tenths gives Warrior,
  Mage or Thief. Raw-count tests: at magic 6 tenths with combat not 2, Healer when the **raw combat** count is 3
  (else Battlemage); at stealth 6 with magic not 1, Assassin when the **raw magic** count is 3; at stealth 5 the raw
  magic count 3 picks one of two pictures. Read the function for the full table when Play builds it; do not reuse the
  chargen quiz table.

### 5.4 Applying (0x5da190) (H)
- Each pick: attribute + bonus (capped at 100), derived stats recalculated. Level + 1. `postLevelUp` 0x56bdd0: if
  progress > 9, the eight attribute counters are cleared and `iLevelupTotal` subtracted; never below 0. The
  specialization counters are kept.
- Health: base and current + `fLevelUpHealthEndMult` x **base** Endurance (after this level's raise), not rounded,
  not capped at 100.

## 6. What Play needs (`95_wg_play.js`; nothing of this exists yet beyond the Rest key binding)

1. The Rest key and `ShowRestMenu` with the checks of 2.1 and 2.2.
2. The hourly pass of 3 and the interruption of 3.1; level-up only from a completed sleep.
3. Skill experience (4) from the uses in 4.3, the increase of 4.4, training's swapped settings (0, 1).
4. The level-up menu of 5.
5. Say in comments where Play follows the game's oddities (section 0) and where it does not.

## 7. Still unread

- Which skill and `UDAT` action each of the 22 `exerciseSkill` calls passes (4.3).
- The writer of the skill type after character creation (4.1); `EnableLevelupMenu`'s own path; which option sets the
  byte +0xe3; the full picture table of 0x5dbb00; books and the jail's skill changes.
