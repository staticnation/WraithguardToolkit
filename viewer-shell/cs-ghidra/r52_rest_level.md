# r52_rest_level: rest, wait, skill gain and level-up for Play (2026-12-21)

Not a Ghidra pass. A reading of MWSE (its C++ names Morrowind.exe functions and hooks them at exact call sites, so
its addresses are the map), OpenMW (current master; its rest, skill and level-up code is a reimplementation, with
comments where it departs from vanilla), UESP, and our own earlier reads (r39_backlog S4, r39_down 2, r43_script,
r50_play_research 3, r52_services 5, r40_mcp_a). For `PLAY_PLAN.md` 2.7 (skill use, level up) and 2.10 (rest and
wait), P5. Facts in my own words; no code copied; GMSTs by name, with their index in the GMST table (MWSE's enum
order, which matches the indices the earlier notes used, e.g. fFatigueReturnBase 0x3f0) so a search for
`[reg + index x 4]` finds the readers.

Confidence: **H** read in the exe by an earlier rN note, or two independent sources agree and MWSE ties it to an
address; **M** one good source (MWSE code, OpenMW code or UESP); **L** inferred. "OpenMW differs" marks a known
departure. Default GMST values are OpenMW-CS's defaults, which it takes from Morrowind.esm (**M**; Play reads the
load order's values anyway). Section 7 lists what to confirm in `/MW/Morrowind.Original.exe`.

## 1. Where the code is (addresses from MWSE and our name tables)

| Address | Name (MWSE / ours) | Role | Conf. |
|---|---|---|---|
| 0x610170 | `ui_showRestWaitMenu(allowRest)` | builds MenuRestWait; the flag picks Rest or Wait | H (MWSE calls it; our tables) |
| 0x41adb6 | call in `RunMainFrame` 0x41aaf0 | the Rest key opens the menu | H (MWSE hook site) |
| 0x5097ba, 0x5097dd | calls in the script dispatcher | `ShowRestMenu` (two branches: plain and from a bed) | H (MWSE hook sites) |
| 0x56f810 | `ProcessManager::checkNearbyEnemiesAllowRest` (G7: `checkIfCanRest`) | "enemies nearby" test | H for the name, M for the rule (2.1) |
| 0x564fa0 | `AIPlanner::allowsResting` | per-actor part of that test (L: inferred from the name) | L |
| 0x610420 | `UI_closeRestMenu` | closes the menu; the three button handlers follow it | H |
| 0x610630, 0x610776, 0x610970 | calls to 0x634b90 in the three button handlers (Rest, Until healed, Wait; which is which: L) | roll the interruption when the rest starts | H (MWSE hook sites) |
| 0x610578, 0x6106be, 0x6108b8 | calls to the save routine 0x4c4250 in the same three handlers | a save is written as the rest starts (2.6) | H for the call, L for what gates it |
| 0x634b90 | rest interruption roll (MWSE wraps it as `calcRestInterrupt`) | writes the interrupt hour and count globals | M |
| 0x7bc068 | global: the hour of rest at which the rest is interrupted (-1 = none) | | M (MWSE) |
| 0x7d7530 | global: how many creatures interrupt | | M (MWSE) |
| 0x6350b0 | one hour of rest or wait (`(bool updateEnvironment)`; MWSE's `tes3.advanceTime` calls it once per hour while `restHoursRemaining` > 0) | the hourly pass (3) | H for the role (MWSE drives time with it), M for the details |
| 0x6350e9 | call to `checkForDayWrapping` 0x40ff50 inside 0x6350b0 | day, month, respawn rollover | H (MWSE hook site) |
| 0x635236 | call to `LeveledCreature::resolve` 0x4cf870 inside 0x6350b0 | picks the interrupting creature | H (MWSE hook site) |
| 0x635368 | call to `Cell::insertReference` 0x4dc030 inside 0x6350b0 | places it | H (MWSE hook site) |
| 0x634e92 | call to the music change 0x410fa0 (MWSE tags it "levelup") | the level-up music at the end of a rest | H (MWSE hook site) |
| 0x52b610 | `restRecoverStats` | per-hour recovery of health, magicka, fatigue | H (r39_down 2, r47_review) |
| 0x56a620 | the player's hourly update | also calls 0x52b610 (r39_down 2) | H for the call |
| 0x60f900 | rest menu estimate | calls 0x52b610 to work out "until healed" (r39_down 2) | H for the call |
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

### 2.1 The checks, in order (M: MWSE's `tes3.canRest` and `tes3.showRestMenu` restate them with vanilla's own
### messages, and OpenMW agrees except where noted)

1. **Enemies nearby** (0x56f810): refused with `sNotifyMessage2` (0x1fc). What counts is **L/M**: OpenMW counts any
   living actor within its processing range that is in combat with the player, or would attack on sight and is not a
   follower (pure water creatures excluded). UESP adds that a guard chasing the player counts before combat starts.
   The exe's test calls a per-actor `allowsResting` (0x564fa0): its distance, its use of Fight or of the combat list,
   and whether it skips followers are for your Ghidra.
2. **Not on solid ground or under water**: refused with `sNotifyMessage1` (0x1fb). MWSE's version: the player's
   movement flags show flying (levitating) or jumping, or the player is under water. UESP: falling, jumping,
   levitating (even standing), swimming under water or lava. **M**.
3. **Sleeping is illegal in this cell** (the cell's "sleeping is illegal" flag): the menu opens as **Wait** (the flag
   to 0x610170 is 0). Text `sRestIllegal` (0x39). **M**.
4. **Werewolf**: Wait only, text `sWerewolfRestMessage` (0x250). **M**.
5. Otherwise the menu opens as **Rest**: text `sRestMenu3` (0x2e9), the button reads `sRest` (0x37); in Wait mode
   it reads `sWait` (0x38). The hour slider runs 1 to 24 (`sRestMenu2` (0x2e8) after the number). "Until healed"
   (`sUntilHealed`, 0x36) shows only in Rest mode and only when health or magicka is below its maximum. **M**
   (OpenMW; the menu ids `MenuRestWait_untilhealed_button`, `_rest_button`, `_wait_button` agree that the three exist).

- `ShowRestMenu` from a script (two sites): the bed scripts call it; activating a bed forces Rest even where the cell
  forbids sleep (UESP; **M**). r43_script read that the script path checks an owned bed against the setting and shows
  the "not allowed" message (0x56f810, 0x5f90c0) (**M** there). An owned bed is a crime by its script, not by the menu.
- `EnableRestMenu`-style switches: the menu does nothing while rest is disabled (OpenMW pops the menu when
  `getRestEnabled` is off). Which switch the exe reads: L.

### 2.2 OpenMW differs
- OpenMW tests "in the air" with its physics (on solid ground, falling height) where the exe reads movement flags.
- OpenMW uses its own processing range for enemies; the exe's distance is not known.

## 3. One hour of rest or wait (0x6350b0)

What the hour does, as far as the sources go:

- **Clock** (**M-H**): GameHour +1, then `checkForDayWrapping` (0x40ff50, called at 0x6350e9): past 24 the day,
  DaysPassed, month (with month length) and year roll over, the weather's days-remaining counter drops, and on a new
  month `MonthsToRespawn` counts down from `iMonthsToRespawn` (0x434, default 4) to the container respawn. MWSE
  replaces that call because vanilla **truncates the hour to a whole number when the rest crosses midnight**, and
  **adds small extra increments while resting** (MWSE's own patch note; **M** for both bugs). Play: keep the clock
  whole-hour exact; say in a comment that vanilla drifts.
- **Recovery** (0x52b610, **H** formula from r39_down 2 and r39_backlog S4):
  - Fatigue: + fEndFatigueMult (0x3f2, 0.04) x Endurance x (fFatigueReturnBase (0x3f0, 2.5) + fFatigueReturnMult
    (0x3f1, 0.02) x (1 - fatigue / max fatigue)) x 3600 per hour, clamped to the maximum. This runs for **wait and
    rest**. **OpenMW differs**: it uses (1 - encumbrance) where the exe uses (1 - fatigue ratio) (r39_down 2 read
    the operand), and both stop at the base value when a Fortify keeps current fatigue above it.
  - Health: + 0.1 x Endurance per hour, only while sleeping and only above 0 health. **H** for the amount (r39_down
    2), **M** for "sleeping only" (OpenMW and UESP: waiting does not heal).
  - Magicka: + fRestMagicMult (0x2eb, 0.15) x Intelligence per hour, only while sleeping (**M**: OpenMW; r39_down 2
    saw magicka restored but did not write the term). Stunted Magicka (flag +0x10 bit 18, `r52_misc.md` 5) stops it.
    OpenMW lets magicka come back for the hours after a timed Stunted Magicka would end; whether the exe does is L.
  - Who recovers: **L/M**. OpenMW: while waiting every actor gets the fatigue part; while sleeping only the player
    recovers. UESP: followers heal while the player rests. The exe calls 0x52b610 from the player's hourly update
    (0x56a620) and from 0x6350b0, so whether 0x6350b0 loops over other actors decides it.
- **Rest until healed** (**M**): hours = the larger of (missing health / health per hour) and (missing magicka /
  magicka per hour, skipped under Stunted Magicka), rounded up, at least 1 (OpenMW). The exe's estimate 0x60f900
  calls 0x52b610 itself (H for the call), so it may simulate hour by hour; whether it caps at 24 is L.
- **Magic, AI, scripts, sky** (**L/M**): the flag `updateEnvironment` lets a caller skip the weather and lighting
  update. OpenMW advances active spell effects by 3600 / timescale seconds per hour (120 s at timescale 30), so a
  rest of an hour or more ends most spells, which matches UESP ("most temporary spell effects wear off"). How far the
  exe advances spell timers, AI packages (wander and travel time windows), item recharge, and whether global scripts
  run each hour are for your Ghidra (3 in section 7).
- **Vampires** (**L**): UESP says rest does not restore a vampire's health, and resting outside as a vampire can
  kill (sun damage keeps running). Not seen in any code here.

### 3.1 The interruption (0x634b90 rolls, 0x6350b0 spawns)

- **When** (**M**, OpenMW, which reads the same two GMSTs): only when **sleeping** (UESP: waiting is never
  interrupted), only in an **exterior** cell whose region has a sleep creature (the region record's leveled creature
  list). Roll x = a random whole number from 0 to hours - 1; if x < fSleepRandMod (0x4c9, 0.25) x hours, the rest is
  interrupted with int(fSleepRestMod (0x4ca, 0.3) x hours) hours still to go (no interruption if that is 0). So a
  1 to 3 hour rest is never interrupted, and an 8 hour rest has a 2-in-8 chance, waking after hour 6.
- **What** (**M**): the region's sleep list is resolved for the player's level (0x4cf870, call at 0x635236) and the
  result is placed in the player's cell (0x4dc030, call at 0x635368); the count global 0x7d7530 says how many
  (vanilla's value: L; MWSE exposes it as a count). Message `sSleepInterrupt` (0x36a). The rest stops; the hours
  already slept count.
- Where the creature is placed (at the rest position +0x5d8, at the player, or by the PlaceAtMe rule of r46_todo 2):
  L, for your Ghidra.
- Interiors: UESP says dungeons can interrupt too. OpenMW does not, and a region list does not exist indoors. The
  exe's 0x634b90 decides it (L). Scripted wake-ups (the Dark Brotherhood assassin, dreams) are their own scripts with
  `WakeUpPC` (0x56bbb0), not this roll.

### 3.2 After the last hour

- Wake, fade back in, close the menu (**M**, OpenMW: 0.2 s fades and a 0.4 s pause before the hours start).
- **Level-up**: if the rest was a **sleep** (not a wait) and level progress (+0x5e8) is at least `iLevelupTotal`
  (0x440, 10), the level-up menu opens; the level-up music plays first (0x634e92, H for the site). One hour is
  enough, and an interrupted sleep still levels (UESP, **M**). Waiting never levels.

## 4. Skill experience and skill increases

### 4.1 Experience needed (0x56a520) (**M**: OpenMW and UESP agree; the address is MWSE's)
- Needed for the next point = (base skill + 1) x type factor x specialization factor, where the type factor is
  `fMajorSkillBonus` (0x48a, 0.75) for a major skill, `fMinorSkillBonus` (0x48b, 1.0) for a minor one,
  `fMiscSkillBonus` (0x48c, 1.25) otherwise, and the specialization factor is `fSpecialSkillBonus` (0x489, 0.8) when
  the skill's specialization is the class's, else 1.
- The type comes from the skill statistic's +0xc on the player, not from the class directly. **Vanilla bug** (r40_mcp_a
  fix 195, M there): after character creation +0xc stays "misc" until the game is saved and reloaded, so a new
  character's majors and minors train at the misc rate until the first reload. The Code Patch sets it at once. Play
  should set it at once too and say so.

### 4.2 Gaining experience (0x56a5d0) (**M**)
- Each use adds a fixed amount from the SKIL record (`UDAT`, up to four "actions" per skill, e.g. Athletics: running
  per second, swimming per second; Security: disarm, pick). The amount is per event, and the running and swimming
  ones are per second of real time (MWSE's athletics patch multiplies by the frame time).
- Experience is added and, once it reaches the requirement, 0x56bbe0 raises the skill. Nothing happens at 100.
  OpenMW also stops all gain while the player is a werewolf (vanilla: L).
- The skill's experience is kept as a float in +0x5f4; the Stats menu shows it as a percentage of the requirement
  (`sSkillProgress`, 0x3a5).

### 4.3 Who calls it (MWSE's 22 hook sites; the function is the nearest one in our name tables, so **L** where the
### offset is large)

| Site | Nearest named function | Likely use |
|---|---|---|
| 0x4eb387, 0x4eb586 | `Reference_activate` 0x4e9610 | Security: pick a lock, disarm a trap |
| 0x5154ee, 0x5158e3 | after `ApplySpellCastFatigue` 0x514380 | a successful cast (the school's skill); using an enchanted item |
| 0x5259ad | after `MACT_resolveCollisions` 0x525230 | Athletics or Acrobatics (L) |
| 0x52985a | `jumpingFalling` 0x5295d0 | Acrobatics: jump or fall |
| 0x52cfb9 | near 0x52cf40 | unclear (L) |
| 0x54db5a | near 0x54d820 | unclear (L) |
| 0x5568be | `ResolveSwingRelease` 0x556810 | weapon hit (the weapon skill) |
| 0x556ca8 | `ProcessWeaponHitResult` 0x5568f0 | armor hit (the armor skill) or Block |
| 0x55771b | `ApplyHitFrameDamage` 0x556f40 | hand-to-hand or Block (L) |
| 0x59d187 | `AttemptPotionBrew` 0x59c030 | Alchemy: make a potion |
| 0x5a6777 | `GameBarterOffer` 0x5a66c0 | Mercantile: a successful offer |
| 0x5b5971 | `UI_showContentsMenu` 0x5b4220 | Sneak: pickpocket |
| 0x5c4cb6 | `AttemptCreateEnchantedItem` 0x5c3d90 | Enchant: create |
| 0x5d1ea8 | inventory, near `AttachTileToCursor` | Alchemy: eat an ingredient (L) |
| 0x6003b5, 0x600427, 0x60049c, 0x6004cd | the persuasion menu (0x600xxx) | Speechcraft: success and failure |
| 0x60e81c, 0x60ecb2 | `OnClickRepairOrRecharge` 0x60e260 | Armorer: repair; Enchant: recharge |

Sneak "avoid notice" and the athletics per-second gain come from code MWSE patches separately (PatchUtil), so they
may be outside this list. OpenMW: the Mercantile bribe action is listed in the data but never used in vanilla.

### 4.4 The increase (0x56bbe0) (**M**: OpenMW and UESP; r52_services 5 read the same counters for training, **H**)
- Base skill +1 (cap 100); experience back to 0 (OpenMW; whether the exe keeps the overflow: L).
- Level progress (+0x5e8) + `iLevelupMajorMult` (0x441, 1) for a major skill, + `iLevelupMinorMult` (0x442, 1) for a
  minor one, nothing for misc.
- The governing attribute's counter (+0x56c) + `iLevelupMajorMultAttribute` (0x443), `iLevelupMinorMultAttribute`
  (0x444) or `iLevelupMiscMultAttriubte` (0x445, the game's spelling), all 1.
- The skill's specialization counter (+0x58c) + `iLevelupSpecialization` (0x446, 1).
- Sound "skillraise" (r40_mcp_c: vanilla plays it with no owner reference; the Code Patch passes the player), the
  message (0x629fc0) "your skill increased to N", and when level progress has reached `iLevelupTotal`,
  `sLevelUpMsg` (0x2aa) after every such increase (UESP). Books show `sBookSkillMessage` (0x252) first.
- Training (r52_services 5, H) and books go through the same counters; jail lowers a random skill per day without
  touching the counters (OpenMW; Security and Sneak are the exception that can rise). The jail itself is the dialogue
  thread's.
- UESP: a save stores level progress in one byte, so 256 or more major and minor increases lose all but the low byte
  (**M**; for the .ess work).

## 5. The level-up menu

### 5.1 Opening (**M**)
- After a sleep (3.2), or by `EnableLevelupMenu` (r43_script). Title `sLevelUpMenu1` (0x2a6) and the new level.
  The text is Morrowind.ini's `[Level Up]` entry for that level (OpenMW reads `Level_Up_Level2` ... and
  `Level_Up_Default` from the converted ini; UESP lists texts for levels 2 to 20 and one for 21 and up). Music: the
  triumph track (OpenMW names `Music/Special/MW_Triumph.mp3`; the exe's level-up music call is at 0x634e92).

### 5.2 Choosing (**M**: OpenMW and UESP agree)
- Three picks (fewer when fewer than three attributes are below 100). OK with fewer than three picked shows
  `sNotifyMessage36` (0x221).
- Each attribute's bonus comes from its counter n (+0x56c), capped at 10: n = 0 gives 1; otherwise `iLevelUp0nMult`
  (0x447 ... 0x450): 2, 2, 2, 2, 3, 3, 3, 4, 4, 5 for n = 1 to 10. Luck has no governed skills, so it is always 1.
- **Vanilla bug** (UESP, fixed by the Code Patch and by OpenMW): when base + bonus would pass 100, the bonus is lost
  (UESP's example: 96 with x5 gives nothing; another build hides or resets it). OpenMW instead shows and gives
  min(bonus, 100 - base). Which form the unpatched exe has (no gain, +1, or not selectable) is for your Ghidra.

### 5.3 The picture (**M** for the table, **L** for the shared function)
- The picture is a class picture (`Textures\levelup\<class>.dds` in OpenMW) chosen from the specialization counters
  (+0x58c): each is turned into tenths of their total (rounded down) and run through the **same table as the class
  quiz** (r50 3.4) with combat, magic and stealth tenths in place of the answers. No increases at all gives the
  acrobat picture. OpenMW notes that vanilla has a nightblade branch that cannot be reached. Because the three tenths
  are rounded down they can add up to less than 10, so a branch that is dead in the quiz (Bard: 3 magic and 3
  stealth with combat at most 3) can be reached here. Where nothing matches, OpenMW falls back to the acrobat picture
  and r50's quiz table to Warrior; one of them is wrong for the level-up. That the exe calls 0x605390 (named
  "resolveClassImage...") from MenuLevelUp is the first thing to check.
- OpenMW compares two of the conditions with the raw count (Healer: "combat count = 3"; Assassin and Monk: "magic
  count = 3") where the others use tenths. That reads like an OpenMW slip; r50's quiz table uses the points (out of
  10) throughout, and with tenths the counts and tenths only agree when the total is 10.

### 5.4 Applying (**M**)
- Each picked attribute's base + its bonus, capped at 100 (with the bug in 5.2).
- Level + 1. Health base and current + `fLevelUpHealthEndMult` (0x40b, 0.1) x Endurance, using Endurance after this
  level's raise; not rounded; never retroactive (UESP, OpenMW: OpenMW uses the base Endurance; whether the exe uses
  base or current is for your Ghidra, UESP says "current").
- Level progress - `iLevelupTotal` (not to 0: 15 becomes 5, UESP), so the next level needs fewer, and the leftover
  is not levelled automatically.
- The attribute counters (+0x56c) are cleared (UESP: extra increases do not carry into the next level's bonuses).
  Whether the specialization counters (+0x58c) are cleared too: OpenMW keeps them (they are only for the picture);
  L for the exe.
- Then the stats pane is refreshed (0x626220 at 0x5da620).

## 6. What Play needs (`95_wg_play.js`; nothing of this exists yet beyond the Rest key binding)

1. The Rest key opens the menu after the checks of 2.1 (enemy test with an assumed range until Ghidra gives the
   exe's), in Rest or Wait form; beds call it through `ShowRestMenu`.
2. The hourly pass of 3: whole hours, recovery per 0x52b610, the sky and the clock by `25_sky.js`, spells advanced,
   the interruption roll and spawn, a level-up after a sleep.
3. Skill experience from the uses in 4.3 (the combat and magic code in `92_wg_combat.js` and `93_wg_magic.js`
   already know when a hit or cast lands), the requirement of 4.1, the counters of 4.4, the messages.
4. The level-up menu of 5 in the game's style, with the picture table shared with chargen's quiz code.
5. Write in comments where Play follows vanilla's bugs and where it does not: the midnight truncation (3), the
   misc-rate skills before a reload (4.1), the lost bonus over 100 (5.2), the one-byte progress (4.4).

## 7. For your Ghidra

| # | Address | Name | What to confirm | Section |
|---|---|---|---|---|
| 1 | 0x56f810, 0x564fa0 | `checkNearbyEnemiesAllowRest`, `allowsResting` | which actors block a rest: distance, combat list or Fight, followers, guards in pursuit | 2.1 |
| 2 | 0x41aaf0 near 0x41adb6; 0x505770 near 0x5097ba / 0x5097dd | Rest key, `ShowRestMenu` | the order of the checks and the messages (`sNotifyMessage1`, `sNotifyMessage2`, illegal cell flag, werewolf); the bed branch | 2.1 |
| 3 | 0x6350b0 | one rest hour | which actors get 0x52b610; how far spell timers, AI and item recharge advance; global scripts per hour; what `updateEnvironment` skips | 3 |
| 4 | 0x52b610 | `restRecoverStats` | health and magicka only when sleeping; the magicka term (fRestMagicMult 0x2eb x Intelligence); Stunted Magicka; vampire case | 3 |
| 5 | 0x40ff50 (call 0x6350e9) | `checkForDayWrapping` | the hour truncation past midnight; the small extra increments while resting (where) | 3 |
| 6 | 0x60f900 | rest estimate | how "until healed" counts hours; a cap at 24 | 3 |
| 7 | 0x634b90 | interruption roll | the formula with fSleepRandMod 0x4c9 and fSleepRestMod 0x4ca; exterior only or interiors too; sleeping only; the count written to 0x7d7530 | 3.1 |
| 8 | 0x6350b0 near 0x635236 / 0x635368 | spawn | where the creature is placed and how many; the message | 3.1 |
| 9 | 0x6350b0 near 0x634e92 | end of rest | the level-up test (sleep only, progress at least iLevelupTotal 0x440) | 3.2 |
| 10 | 0x610578 / 0x6106be / 0x6108b8 | save calls in the rest buttons | what gates the save at rest start and its file name | 1 |
| 11 | 0x56a520 | `getSkillProgressRequirement` | the formula of 4.1; that it reads the skill's +0xc type | 4.1 |
| 12 | 0x56a5d0 | `exerciseSkill` | no gain at 100 or as a werewolf; the requirement check | 4.2 |
| 13 | 0x56bbe0 | `progressSkillLevelIfRequirementsMet` | experience reset to 0 or overflow kept; the counters and GMSTs of 4.4; sLevelUpMsg | 4.4 |
| 14 | the 22 sites of 4.3 | `exerciseSkill` callers | which skill and which UDAT action each passes (the L rows) | 4.3 |
| 15 | 0x5d90a0, the MenuLevelUp builder around 0x5d9xxx | level-up menu | three picks; the bonus table GMSTs 0x447..0x450; how a bonus over 100 is handled | 5.2 |
| 16 | MenuLevelUp builder | picture | does it call 0x605390, with tenths of the +0x58c counters | 5.3 |
| 17 | 0x5da818 up to 0x5da620 | finish | health + fLevelUpHealthEndMult 0x40b x Endurance (base or current); progress minus iLevelupTotal; which counters are cleared | 5.4 |

When these are read, the sections marked M or L move to H; the rest of the note stands as the plan for Play.
