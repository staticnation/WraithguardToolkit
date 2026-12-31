# Crime, guards and stealth

This file covers the game's crimes and how they are witnessed and reported, the bounty, guards (the confront, the arrest
walk, the guard rules of the fight score), the arrest dialogue, the fine and jail, stolen goods and confiscation, trespass,
and sneaking and detection (the sneak roll, `GetDetected`, `isTargetAttackable`). The general fight score, AI states and
combat live in the AI and combat topic files; this file keeps only their crime and guard parts.

Each fact ends with [status; sources]. Status: settled (read in the program, high confidence), corrected (a later
round overturned an earlier claim; the fact given is the current one), open (not settled: medium or low confidence,
inferred, or unread). A source like r58_open §7 is section 7 of archive/r58_open.md. Programs: the game means
/Morrowind.Original.exe (unpatched) unless /Morrowind.exe (the Code Patch build) is named; the CS is /TES Construction
Set.exe. Open questions are gathered in OPEN.md.

All addresses below are in the game. Names are MWSE's IDA names where the rounds give them (r48 onward). [settled;
r48_crimes §"intro", r48_guards §"intro"]

## 1. Fields, flags and states used by the crime code

### 1.1 Actor fields
- Kind byte +0x228: 0 creature, 1 NPC, 2 player. Fight +0x350, Alarm +0x35c. [settled; r16 §1c, r48_crimes §4]
- Actor flag word `mobileFlags` +0x10. Bits that matter here: 2 active (loaded); 10 werewolf form; 11 swimming and 13
  flying (also read as movement flags); 12 a movement wait (the arrest walk waits on it); 15 skips a witness; 16 in combat;
  17 (0x20000) GetAttacked; 20 (0x100000) arresting the player; 27 the target is unaware of its attacker; 29 (0x20000000)
  and 30 the last sneak roll's result. [settled; r48_crimes §"intro", r48_crimes §4, r48_guards §0, r50_stealth §1.2]
- `startCombatReason` +0x224, the alert reason of the actor's group: 0 responding to an attack, 1 began the attack,
  2 arresting the player (the crime state), 3 a friend was killed, 255 (-1) none. [corrected; r58_open §17 over
  r48_crimes §"intro" (which called 3 "marked victim")]
  - `setStartCombatReasonAllFriends` 0x556e50 writes it for every active member of the group not already at 3; 0x556de0
    reads the first active member's value. [settled; r48_crimes §4, r39_settle §7]
- `persistedAIState` +0xc0 (an enum 0..4; 0 and 1 matter here, 2 to 4 are written by `aiAfterCombatEnds`). [corrected;
  r48_guards §0 over r42_fight §1.2 (which called it an "idle flag")]
- `fightAttrCombatChange` +0xcc (a short) and `dispositionCombatChange` +0xce: the Fight and disposition a crime added, kept
  so they can be taken back. A witness's last crime timestamp is at +0x138. [settled; r48_crimes §4]
- Effect slots read by the sneak code: Chameleon slot 0xb (+0x31c, an integer), Blind slot 0x15 (+0x344), Invisibility
  slot 0x17 (+0x34c). [settled; r46_todo §3, r50_stealth §1.2, r48_crimes §8.1]
- Behavior state (+0xdc) 9 is "alarmed", the arrest walk; 3 is combat. [settled; r48_guards §1, r47_review]

### 1.2 Player fields and globals
- The player's bounty is the "bounty" entry of the player's crime dictionary, read by 0x5688b0 (through the player's
  script, string 0x7b1918). [settled; r46_todo §4, r48_guards §1]
- The bounty-suspended byte, `bountySuspendedFlag`, is +0x668 of the player (`MACP`); see 6.6. [settled; r48_guards §0,
  r48_crimes §8.3]
- "Known werewolf": `GUESS_IsPlayerWerewolfState` 0x56dd20 reads the player's KnownWerewolf (the Global
  `PCKnownWerewolf`, MACP +0x690), not the transformed flag (bit 10). [settled; r27 §4, r47_review]
- The guard rule's "player float" is the Global `CharGenState`: the game object's fields +0xa8..+0xc4 are GlobalVariable
  records made in InitWorldGlobals 0x40e8a0 (GameHour, Year, Month, Day, DaysPassed, TimeScale ... with defaults 12.0,
  427.0, 7.0, 17.0, 1.0, 30.0); +0xc0 is `CharGenState` (string 0x776380, stored at 0x40ed79), its value the float at
  +0x34. 0x40e8f8 resets it to 0.0 at world init; 0x41a468 (in `GUESS_LoadStartingCell`, reached from a new game after
  character generation) writes -1.0. -1 means character generation is done; every loaded save and normal game has -1.
  [corrected; r46_todo §4, r48_guards §0, r58_open §17 over r16 §1c ("wanted, being arrested" state) and r42_fight §1.3
  ("crime pursuit" float)]
- `MACT::isGuard` 0x52d770 asks the reference's base NPC whether its class is the one with id "guard" (case-insensitive;
  string at 0x7a7c34; the class record is looked up once and kept). [corrected; r48_guards §0, r47_review over r42_fight
  §1.2 and r46_todo §4 (which read 0x52d770 as a package condition)]

Sources: [r16](archive/r16.md), [r27](archive/r27.md), [r39_settle](archive/r39_settle.md), [r42_fight](archive/r42_fight.md), [r46_todo](archive/r46_todo.md), [r47_review](archive/r47_review.md), [r48_crimes](archive/r48_crimes.md), [r48_guards](archive/r48_guards.md), [r50_stealth](archive/r50_stealth.md), [r58_open](archive/r58_open.md)

## 2. Game settings

The exe's GMST table is rows of 0x14 bytes from 0x79a364 (the row of id 0x492; the int at +0xc, the float at +0x10); row =
0x79a364 + (id - 0x492) x 0x14. These are the exe's defaults; Morrowind.esm and plugins may set other values, and which
values the esm sets was not checked. [settled; r48_crimes §6, r50_stealth §1.3]

| Id | GMST | Default | Used in |
|---|---|---|---|
| 0x46f | iDispAttackMod | -20 | witness disposition, Attack (not the victim) |
| 0x473 | fDispPickPocketMod | -25.0 | witness disposition, Pickpocket |
| 0x475 | fDispAttacking | -10.0 | witness disposition, Attack (the victim) |
| 0x476 | fDispStealing | -0.1 | witness disposition, Theft (x value) |
| 0x477 | iDispTresspass | -20 | witness disposition, Trespass |
| 0x478 | iDispKilling | -50 | witness disposition, Killing |
| | fDispWeaponDrawn | -5 | the disposition formula (not crime code) |
| 0x492 | fAlarmRadius | 4096.0 | witness radius |
| 0x493 | iCrimeKilling | 1000 | bounty |
| 0x494 | iCrimeAttack | 40 | bounty |
| 0x495 | fCrimeStealing | 1.0 | bounty (x value) |
| 0x496 | iCrimePickPocket | 25 | bounty |
| 0x497 | iCrimeTresspass | 5 | bounty |
| 0x498 | iCrimeThreshold | 100 | confront and guard report |
| 0x499 | iCrimeThresholdMultiplier | (x iCrimeThreshold = 1000) | confront's fight level |
| 0x49c | iFightAttack | 100 | witness Fight, Attack (the victim) |
| 0x49d | iFightAttacking | 50 | witness Fight, Attack (not the victim) |
| 0x49e | iFightDistanceBase | 20 | fight score, witness Fight |
| 0x49f | fFightDistanceMultiplier | 0.005 | fight score, witness Fight |
| 0x4a0 | iFightAlarmMult | 1 | no code reader found |
| 0x4a1 | fFightDispMult | 1.0 | fight score, witness Fight |
| 0x4a2 | fFightStealing | 0.1 | witness Fight, Theft (x value) |
| 0x4a3 | iFightPickpocket | 25 | witness Fight, Pickpocket |
| 0x4a4 | iFightTrespass | 25 | witness Fight, Trespass |
| 0x4a5 | iFightKilling | 50 | witness Fight, Killing |
| 0x4ad-0x4b3 | fSneakDistanceBase 0.5, fSneakDistanceMultiplier 0.0005, fSneakViewMult 1.5, fSneakNoViewMult 0.5, fSneakSkillMult 1.0, fSneakBootMult -0.5, fSneakSpeedMultiplier 0.5 | as listed | sneak roll |
| 0x4d7 | iWereWolfBounty | 10000 | bounty, Werewolf |
| 0x4de | iWereWolfLevelToAttack | 20 | flee from a werewolf |
| 0x4df | iWereWolfFightMod | 100 | fight score against a werewolf |
| 0x4e0 | iWereWolfFleeMod | 100 | flee from a werewolf |
| | fFatigueBase, fFatigueMult | 1.0, 1.0 | fatigue term |
| | fCrimeGoldDiscountMult, fCrimeGoldTurnInMult, iDaysinPrisonMod | not given | fine globals, jail |

[settled; r48_crimes §6, r50_stealth §1.3, r16 §1c, r8 §3, r42_fight §1.2] iFightAlarmMult has no code
reader: its index 0x4a0 is pushed nowhere. [settled (M on "none"); r16 §1c, r8 §3, r69_open_rows §7]

Constants in `crimeWitnessed`: 0.01 (0x746608), 4.0 (0x74648c), 50.0 (0x746490), 100.0 (0x74646c). In the sneak roll:
0.2 (0x749544), 0.1 (0x7475f4), 90 (0x74b2a4), 270 (0x74b2a8), 100 (0x74646c). [settled; r48_crimes §6, r50_stealth §1.2]

- App (as of r48): the crime GMSTs come from the load order: commands.rs `AI_GMSTS` sends every name in `CRIME_GMSTS`
  and `WgAI.takeSettings` puts the load order's value in place of the exe default; only a setting no plugin has keeps the
  default. The sneak GMSTs are forwarded the same way (r50). [settled; r48_crimes §7, r50_stealth §6]

Sources: [r8](archive/r8.md), [r16](archive/r16.md), [r42_fight](archive/r42_fight.md), [r48_crimes](archive/r48_crimes.md), [r50_stealth](archive/r50_stealth.md),
[r69_open_rows](archive/r69_open_rows.md)

## 3. The crime event

- A crime event (MWSE's `CrimeEvent`) holds: type (Attack, Killing, Pickpocket, Theft, Trespass, Werewolf,
  WitnessReaction), a timestamp (a float of `timeGetTime`), the bounty key text, a position, the stolen value, a witness
  list (planners), "criminal" (+0x84 in the witness call's frame), "victim" (+0x88), the victim's faction and the actor
  stolen from. [settled; r48_crimes §0]
- In the original event of an Attack, Pickpocket, Theft, Trespass or Werewolf, criminal = the player or one of its group
  and victim = the wronged actor. [settled; r48_crimes §0]
- In the WitnessReaction event (the one a witness reacts to) the two names read the wrong way round: the field named
  `criminal` is the wronged actor and `victim` is the player (`processCrimes` builds it with `criminal` := the original
  `victim`, `victim` := the player; `crimeWitnessed` insists the second is the player and compares the first with the
  witness to ask "is this the victim?"). For a Killing the reaction keeps `criminal` = the killer, so its first field is
  the killer, never the witness. r48_guards 2.4's "the victim is the player" is this second field. [settled; r48_crimes
  §0, r48_guards §2.4]
- A crime with a non-empty witness list is filed in an actor's list of committed crimes: the player's for an Attack, the
  dead victim's own for a Killing. [settled; r48_crimes §1.1, §1.2]

Sources: [r48_crimes](archive/r48_crimes.md), [r48_guards](archive/r48_guards.md)

## 4. Where crimes are made

### 4.1 Attack: the player's weapon hit, `combatWeaponStrike` 0x556f40
- Only when the striker is the player and the target is not the player. After the friendly-fire gate (a blow on a member
  of its own group is a crime and a fight only from the fourth: 3 blows tolerated), when either side is not in a fight both
  groups are made hostile; then, whether or not both were already fighting: [settled; r48_crimes §1.1, r48_guards §2.4]
  - Gate: the first living member of the target's group must have alert state -1 (none) and the target must not be a
    werewolf (flag bit 10); the first living member of the player's group must not hold state 2. Otherwise nothing below
    runs. [settled; r48_crimes §1.1]
  - The target (not a creature) takes flag bit 17 (GetAttacked), if the player is in the striker's friendly list
    (always); every living member of the target's group not at 3 takes state 0; every living member of the player's group
    not at 3 takes state 1. [settled; r48_crimes §1.1]
  - The event: type Attack, empty key, time `timeGetTime`, position of the player, criminal = player, victim = target,
    the victim's faction when the target is an NPC (through a virtual call). [settled, open (M) on which virtual call;
    r48_crimes §1.1]
  - Witnesses: when `detectAttack(player)` answers true, `checkAlarmRadius` fills the list with the NPCs around the player
    (section 5). Then, if the target did not notice the player (`checkIfDetectedByActor` false), it takes flag bit 27
    (unaware; the critical strike, `fCombatCriticalStrikeMult`). Then the target's own planner is added to the list
    whatever `detectAttack` said. A non-empty list files the event in the player's committed list. [settled;
    r48_crimes §1.1, r48_guards §2.4]
- Bit 27 is set by a weapon hit, a projectile hit and a harmful spell when the victim has not detected the attacker
  (0x5572fc, 0x573b55, 0x5174e4). [settled; r58_open §17] It changes nothing in the victim's reaction to the crime. A spell's crime asks
  who notices the victim, not the caster, and the player is never counted. [settled; r87_storm_breath_witnesses §1, §3]
- A follower's blow is no Attack crime (this block is the player's alone); a follower's kill is blamed on the player by
  4.2. [settled; r48_crimes §7]

### 4.2 Killing: `knockdownTestAndReportCrime` 0x557840 with `wasKillingBlow`
- Called by `applyPhysicalHit` 0x556ae9 (every blow that lands, any attacker) and `combatSpellHit` 0x557835 (every
  instant health damage), with the result of `applyHealthDamage` 0x557cf0: true whenever the damage brings the victim's
  health to 1 or below, whoever struck. So the player is blamed for the death of a peaceful NPC killed by anyone.
  [settled; r48_crimes §1.2, r39_settle §7]
- Gate (first living member of the victim's group, three reads in turn): state 0, or else 2, or else -1 passes; 1 and 3
  do not. Then the victim is not a creature; its hostile list holds the player or is empty; it is not a werewolf (bit
  10); a player victim who is a known werewolf is no crime. [settled; r48_crimes §1.2]
- Effects: the victim's `startCombatReason` := 3 (the victim only, not its group); event Killing, empty key, position of
  the victim, criminal = the player always, victim = the dead actor, faction; `detectAttack(player)` then
  `checkAlarmRadius(player)` only (the victim is not added); a non-empty list files the event in the victim's own
  committed list; the victim leaves the player's hostile list, and the player's combat stops when that list is empty.
  [settled; r48_crimes §1.2]
- The same exact gate also sets OnMurder. [settled; r48_crimes §7]

### 4.3 Theft and pickpocket
- From the world (`checkTheft` 0x52c010): one theft of the thing's value at once. [settled; r61_stolen_goods §2]
- Pickpocketing (`activate` 0x4e96f0, the Contents menu 0x5b4220-0x5b7330). [settled; Play 2026-12-28]
  - Who: a living NPC, when the player sneaks or the NPC is knocked out. sActorInCombat instead for one in a fight and not
    knocked out, or whose `getActionWeightFight` 0x530a20 to the player is not 0 (so 100 or more: an enemy already, an ally's
    fight, a guard rule, or Fight, distance and disposition). It refuses talk as well (0x4eab3b). [settled; r73_reading_list §2]
    The score has no flee, sight or sneak test; a knocked-out NPC that fights the player still refuses; a creature is not scored, but one in a fight gives the message too (0x4e9ccf). [corrected; r90_magic_and_player §3 over r95_would_attack_music_ripples_drain §1]
  - The window hides what the victim wears (0x633d10; of a stack of clothing one piece), has Take All and no Dispose, and takes
    nothing in: a thing dropped on it is refused with no word (0x5b5d00).
  - A stack taken (0x5b4d70): the roll 0x52afd0 on its value x the whole stack's count, however many are asked for. Passed:
    Sneak use 1 (0x5b5971) and the thing marked as stolen from the victim. Failed: that stack stays, a Pickpocket crime.
    A victim knocked down or out, or with fatigue below 0 (0x527580): no roll, no practice; its value goes to the sum below.
  - The roll: with term = (0.2 Agility + 0.1 Luck + Sneak) x the fatigue term, t = 2 x the thief's - the victim's, whose
    bracket has 10 x fPickPocketMod x value added. If the thief's Sneak / iPickMinChance is over t, rand % 100 <= trunc of that
    passes; else rand % 100 <= trunc(min(t, iPickMaxChance)). Defaults 0.5, 5, 75.
  - Closing (0x5b7330) rolls once more with value 0; failed, a Pickpocket crime. A failed stack leaves menu mode, which calls
    the same close (0x595450), so it can make two crimes. Take All goes through every stack first, caught or not.
  - The witnesses are `checkAlarmRadius` around the player with no test of who noticed; the victim is one of them.
- From another's container or a pickpocket's victim that is down: value x count is added up while the menu is open and reported once
  as it closes (`game_checkForTheftWitnesses` 0x5b7c50; its callers are the menu's ways of closing). Putting a thing back
  takes nothing off the sum: the only writes to it add. [settled; r61_stolen_goods §2]
- A thing offered to its owner in barter is a theft (10.3). [settled; r61_stolen_goods §3]
- Callers of `checkAlarmRadius` for these: `checkTheft` 0x52c206, `game_checkForTheftWitnesses` 0x5b7e5f, the Contents
  menu's pick and close (0x5b5869, 0x5b75c5), the barter and enchantment menus' theft reports (0x5a697e, 0x5c71be).
  [settled (callers); r48_crimes §1.3]

### 4.4 Trespass
- `ShowRestMenu` files its own Trespass (0x5096a0-0x5097b3) when the scripted bed reference is another's and some NPC (no
  creature) outside the player's group sees the player (`detectPresence` 0x570a60: line of sight and the sneak roll, the
  same cell indoors, up to the view distance). The witnesses are the NPCs within fAlarmRadius; with none of them no crime is
  filed. Either way `sNotifyMessage64` shows and no menu opens. Unseen: the menu opens and nothing is filed. [settled;
  r58_open §11]
- The activation before it files nothing: with `OnActivate` in the script, `Reference::activate` 0x4e9610 only notes the
  activation (0x4e9743) and leaves. Its own Trespass is for an owned activator that goes through the default activation.
  [settled; r58_open §11]
- Other callers that raise an alarm: `activateObject` 0x4e9af3, `open` 0x45fdd1, `playerGameInputHandler` 0x569bf1 (the
  trespass rules of Open and of using a lock tool are in the items topic). [settled (callers); r48_crimes §1.3]
- App (as of r58): the reverse of the game. `95_wg_play_fight.js` `activateHook` files a Trespass for every owned scripted
  activator, seen or not, and `95_wg_play_rest.js` `fromScript` files none; `seen()` stops at 4096 units, which the game
  does not; `commitCrime` lets creatures notice a Trespass, the game does not. [settled; r58_open §11]

### 4.5 Werewolf and other sources
- `changeWerewolf` 0x56dbf5 raises a Werewolf crime when a transformation is seen (section 6.2). [settled; r48_crimes §1.3,
  §3]
- A harmful spell (`spellHit`, 0x5174af, 0x5174c9) files an Attack under the weapon's conditions, but whether anyone saw it and who is within the
  alarm radius are asked around the VICTIM, not the striker: the one who sees must not be of the victim's own group, and the radius
  leaves out only the victim. A projectile (`onActorCollision` 0x573860) asks around the shooter, as a weapon does.
  Leaving the menus (0x595450) files one Theft when a theft was done inside one. [settled; r75_play_plan_and_open_rows §3]
- App (as of r48): only 4.1 and 4.2 are driven; Theft, Pickpocket, Trespass, Werewolf and harmful spells' own crime are
  not modeled (a layer for them can call `commitCrime`), nor flag bit 17 of the victim. [settled; r48_crimes §7]

Sources: [r75_play_plan_and_open_rows](archive/r75_play_plan_and_open_rows.md), [r73_reading_list](archive/r73_reading_list.md), [r39_settle](archive/r39_settle.md), [r48_crimes](archive/r48_crimes.md), [r48_guards](archive/r48_guards.md), [r58_open](archive/r58_open.md), [r61_stolen_goods](archive/r61_stolen_goods.md)

## 5. Who sees a crime

### 5.1 `detectAttack(attacker)` 0x570c60
- True when any active (flag bit 2, not disabled) actor other than the attacker, not in the attacker's friendly list
  (creatures count), within fAlarmRadius (in the same cell when the data handler's interior flag +0xac is set), with the
  attacker neither dead nor dying, passes: the observer's flags 0x60000000 (bits 29, 30) cleared, a line of sight between
  the two (`game_getLineOfSight`, the two heights), and `detectSneak(observer, attacker, 0)` (11.1). True at the
  first that notices. So a sneaking player can strike or kill unseen. [settled; r48_crimes §2, r50_stealth §1.4]

### 5.2 `checkAlarmRadius(center, list)` 0x5704b0
- Adds every active actor's planner that is not a creature, not the center, within fAlarmRadius of the center (the
  player), in the same cell when the interior flag is set. No sight, no knocked-down or dead test. fAlarmRadius is 4096 by
  default. It is a collection radius only. [settled; r48_crimes §2, r16 §1c, r42_fight §1.5, r47_review]
- For a stolen thing offered to its owner, the merchant is the center (0x5a67d0: everyone within fAlarmRadius of the
  merchant but the merchant, no sneaking or sight asked). [settled; r61_stolen_goods §3]

### 5.3 `detectPresence` 0x570a60
- The same shape as `detectAttack` (it may skip creatures); used for theft, lock and activation checks, menus closing,
  `ShowRestMenu` and `GetDetected` (11.4). [settled; r50_stealth §1.4, r58_open §11, r46_todo §3]
- Theft (0x52c1e8) asks it with creatures ignored: no creature notices a theft. [settled; r71_theft_and_stairs §1]
- The sight test 0x53b200: one ray from above one head to above the other (position + body height + 5), no slack at the ends. Statics,
  activators, doors, containers and fixed lights block it, by their collision shape where they have one; actors and carried items do not.
  Back faces count too (M). [settled; r71_theft_and_stairs §2] Land blocks out of doors. The height is 133 for people and the model box's for
  creatures, not scaled by race or reference. [settled; r74_todo_guesses §3]
- What blocks it: both faces of statics, activators, doors, containers and lights that cannot be carried, never actors or items; the land
  first, a sample every 128 units (0x48e7a0). [settled; r89_play_guesses §4]
- App (as of r71): `73_wg_scripts.js` `commitCrime` asks only actors in the player's own cell (`crimeHere`, `cellHere`; outdoors, the
  loaded exteriors), and NPCs alone for a Theft or Trespass; the same cell test is in every search for nearby actors. `los` casts from head
  to head (`headOf`: 116 x scale for everyone, not the body's height + 5) through the collision shapes, both faces (`71_wg_walk.js`
  `lineIn`). It ends at `viewDistance()` (as of r72: 7168, or an OpenMW install's held to 2500..7168), as `95_wg_play_rest.js` `seen()` does.
  Before, actors of interiors left behind and creatures counted, and a wall seen from behind let the ray through (r71_theft_and_stairs
  §2, §3). Guesses: TODO.md "Line of sight", "Who is looked at for a crime".
- Distance: its sight test 0x53b200 stops at the view distance (the registry's Render Distance, 2500..7168: ui_menus_and_video.md
  13.2), so it is bounded by that, not by fAlarmRadius; the
  observer must share an interior, and the target's allies are skipped. [corrected; r69_open_rows §7, r46_todo §3 over
  r58_open §11 ("no distance limit")]

Sources: [r74_todo_guesses](archive/r74_todo_guesses.md), [r16](archive/r16.md), [r39_down](archive/r39_down.md), [r42_fight](archive/r42_fight.md), [r46_todo](archive/r46_todo.md), [r47_review](archive/r47_review.md), [r48_crimes](archive/r48_crimes.md), [r50_stealth](archive/r50_stealth.md), [r58_open](archive/r58_open.md), [r61_stolen_goods](archive/r61_stolen_goods.md),
[r69_open_rows](archive/r69_open_rows.md), [r71_theft_and_stairs](archive/r71_theft_and_stairs.md)

## 6. The report and the witnesses' reaction

### 6.1 `crimeReport` 0x521eb0
- Run by `aiDecideAction` 0x564f17 for each actor, and by `onDeath` 0x523aa7. It takes each committed event of the actor:
  for Attack, Killing, Pickpocket, Theft, Trespass and Werewolf `multicastCrimeEvent` 0x56fbf0 (each active, enabled
  planner on the event's witness list receives it); for WitnessReaction `singlecastCrimeEvent` 0x56fb20 (the first planner
  of its list). The event is then dropped. So the report is on the criminal's (a Killing: the victim's) next decision, a
  frame later at most. [settled; r48_crimes §3]
- The report is not carried anywhere: an Alarm 100 witness adds the bounty at once, wherever it is. [settled;
  r50_stealth §4]
- App (as of r48): the Preview acts at once, not a frame later. [settled; r48_crimes §7]

### 6.2 `processCrimes` 0x522040
Run from `decideActionAI` 0x521db2 for each witness; it takes its received events newest first. [settled; r48_crimes §3]
- An event whose victim is a creature not in the witness's own friendly list is dropped. [settled; r48_crimes §3]
- Attack: when the event's criminal is in the player's friendly list (the player or a follower) and the witness is not a
  creature, and either the criminal is not a werewolf (bit 10) or it is the player and a known werewolf: a
  WitnessReaction event (first field the attacked actor, key "Attack", the witness's position) goes into the witness's own
  list and is processed next. Apart from that: if the witness is the victim and (the criminal was not of the player's
  group, or the witness is a creature) and its `startCombatReason` is 0, it fights the criminal
  (`mutualCombatAggroWhenHit`). So an attacked NPC reacts through the witness path; an attacked creature fights back
  directly. [settled; r48_crimes §3]
- Killing: the same test and werewolf rule; the reaction's first field is the killer; no direct fight. [settled;
  r48_crimes §3]
- Pickpocket, Theft, Trespass: the criminal in the player's list and the witness not a creature: the reaction (no
  werewolf test; the theft's value and the actor stolen from are carried). [settled; r48_crimes §3]
- Werewolf (a transformation seen, 0x56dbf5): every non-creature witness gets a reaction with key "Werewolf" and the
  player becomes a known werewolf (message `sWerewolfAlarmMessage`). It matches no crime in `crimeWitnessed`: no Fight or
  disposition change, but the bounty (iWereWolfBounty 10000) is reported by an Alarm 100 witness. [settled; r48_crimes §3]
- The crime code is for the player only: NPC-vs-NPC fights call no crime or faction code. [settled; r39_settle §3,
  r42_fight §1.5]

### 6.3 `crimeWitnessed` 0x530fb0
Read in the disassembly (the decompiler drops its floating-point arithmetic). It is not a Fight-value table: it changes
both the witness's disposition and its Fight. [corrected; r48_crimes §4, r50_stealth §3 over r8 §3 (Fight constants only)
and r16 §1c (medium)]
- Skipped when: the witness is a creature (+0x228 = 0), has flag bit 15, is knocked down or out (`isNotKnockedDownOrOut`
  0x527580 false), the event's second field is not the player, or the witness is in the player's friendly list.
  [settled; r48_crimes §4, r48_guards §2.4]
- Step 1: a new event timestamp (compared with the global one at 0x7cfda8, float equality) stores it, clears the global
  "once" byte (0x7cfdac) and the player's bounty-suspended byte +0x668 (written at 0x531065). A witness acts once per
  timestamp (its +0x138). [settled; r48_crimes §4, r48_crimes §8.3]
- Step 2: with flag bit 20 clear: if its `persistedAIState` is 0, it is not dead or dying (attack states 0x12, 0x13) and
  its behavior state is none of 5, 3, 9, 6, 0x10, it stores its position and facing as "before combat" and copies its
  action data; then flag bit 20 := 1 (at 0x53111a) and `setStartCombatReasonAllFriends(2)`: the group's state 2.
  [settled; r48_crimes §4, r58_open §17]
- Step 3, by the event's key, `a` (disposition change) and `b` (Fight change); "is the victim" means first field = the
  witness: [settled; r48_crimes §4]
  - Attack: the victim: a = fDispAttacking, b = iFightAttack; any other witness: a = iDispAttackMod, b = iFightAttacking.
    An Attack whose first field is a vampire is skipped, as is a Killing whose killer is a vampire (a virtual `getVampire`
    +0xd8 on the first field).
  - Theft: a value of 0 ends it; a = fDispStealing x value, b = fFightStealing x value.
  - Pickpocket: a = fDispPickPocketMod, b = iFightPickpocket; for the victim b = iFightPickpocket x 4.0 and an Alarm
    factor of 0 or less becomes 1.0.
  - Trespass: a = iDispTresspass, b = iFightTrespass. Killing: a = iDispKilling, b = iFightKilling.
- Step 4: Alarm factor m = Alarm x 0.01. d = the 3D distance between witness and player; for a witness with movement bit
  13 or 11 (flying or swimming) the vertical difference is taken off. If the witness is not the victim, or is a guard
  (`isGuard` 0x52d770), a := a x m. Then b := (iFightDistanceBase - fFightDistanceMultiplier x d + b + fFightDispMult x
  (50 - a)) x m. With the witness's current Fight F: F + b over 100 gives b := 100 - F; b under 0 gives 0. [corrected;
  r48_crimes §4, re-checked instruction by instruction in r50_stealth §3, over r16 §1c (which added the fight score's
  distance and live-disposition terms unscaled)]
- Step 5: `fightAttrCombatChange` += trunc(b); the disposition is changed by trunc(a) (`MACH::modDisposition` 0x54dc90:
  clamped to 0..100, answering the change that really happened); that real change is added to `dispositionCombatChange`
  only if the witness is not the victim or is a guard; the Fight changes by trunc(b) (`modFight` 0x54dcb0, clamped
  0..100). A Fight change is therefore recorded even when the clamp cut it. [settled; r48_crimes §4, r50_stealth §3]
  (r48_guards 2.4's "guard bonus" is this: a guard's disposition change is always Alarm-scaled and recorded.)
- Step 6: a witness whose disposition is under 100, in sight of the player, to a Theft or Pickpocket, calls out (the
  "Thief" Voice line, Voice index 3). [settled; r48_crimes §4, r16 §1c]
- Step 7, Alarm 100 or more (+0x35c): the first such witness of the event (the "once" byte) reports: [settled;
  r48_crimes §4, r50_stealth §3]
  - if the crime's victim faction is one the player has joined and is not expelled from, the player is expelled from it
    (`setExpelled`); the faction is expelled, not charged;
    for an attack or a killing it is the NPC victim's own faction (instance slot +0x68, `NPC::getFaction` 0x4daf40), none for a creature [settled; r85_data_rows §1];
    App (5.0.11, `73_wg_scripts.js` `commitCrime`, `crimeSeen`): in, through PCExpell's own `faction`, the engine sending
    each NPC's faction (`actor_faction`); a pickpocket's is the victim NPC's own (0x5b7330), a theft's or trespass's the owner's: the
    owning faction, or the owning NPC's faction, else a person's body or pockets' own (0x52c010, 0x5b7c50, 0x4e9610, 0x45fb40,
    0x568910); the witness code tests no type. [settled; r114 §1] App (5.0.11): in (`commitCrime` `o.owner`/`o.faction`,
    `ownerFaction`; the take, container, pickpocket, pick, Open spell and bed callers pass the owner).
  - then, unless the player is in werewolf form and not a known werewolf, the bounty is raised (section 7);
  - then, if the witness is a guard: already in behavior state 9, nothing more; else it stops its idle animation, its
    attack state := idle, greeting length 0, its target := the player, itself in the player's hostile list,
    `persistedAIState` := 0 (1 when the target is not the player), and with the player's bounty: a bounty of 0 or
    iCrimeThreshold (100) or more is a fight (`mutualCombatAggroWhenHit` 0x556320), else behavior state 9 (the arrest walk,
    8.3). This path uses the threshold alone; the confront (8.2) uses iCrimeThresholdMultiplier x iCrimeThreshold.
    [corrected; r48_crimes §4 over r16 §1c (which said the guard path 0x556320 is taken under iCrimeThreshold; 0x556320
    is the fight, `mutualCombatAggroWhenHit`, r39_settle §3)]
- Step 8, any other witness, and a guard with Alarm under 100: when its current Fight is under 100 it takes back both
  changes (Fight by -`fightAttrCombatChange`; unless it is the victim, the disposition by the absolute value of
  `dispositionCombatChange`) and the two fields := 0; else its greeting length := 0, `persistedAIState` := 0 and it
  fights the player (`mutualCombatAggroWhenHit`). [settled; r48_crimes §4]
- No crime-specific flight exists: `processCrimes` calls nothing that flees (its callees: list handling, the werewolf
  known flag, a message, `mutualCombatAggroWhenHit`, `crimeWitnessed`), and every non-guard witness ends in one of the two
  ways above. A witness who runs does so through the ordinary combat flee score once it fights. [settled (M on "no other
  path"); r50_stealth §4]
- App (as of r48): `crimeSeen` has all of this but the faction expulsion, the thief voice, the vampire skips and the
  before-combat state. [settled; r48_crimes §7]

Sources: [r8](archive/r8.md), [r16](archive/r16.md), [r39_settle](archive/r39_settle.md), [r42_fight](archive/r42_fight.md), [r48_crimes](archive/r48_crimes.md), [r48_guards](archive/r48_guards.md), [r50_stealth](archive/r50_stealth.md), [r58_open](archive/r58_open.md)

## 7. The bounty

- `PlayerBounty::reportBounty` 0x55ba50 adds one to a count kept under the crime's name (once per crime), and
  `updateBounty` 0x55be50 adds the amount to "bounty": Killing iCrimeKilling (1000), Attack iCrimeAttack (40), Pickpocket
  iCrimePickPocket (25), Trespass iCrimeTresspass (5), Theft trunc(fCrimeStealing (1.0) x value) (0 for a value of 0),
  Werewolf iWereWolfBounty (10000). The bounty never goes under 0; a message (`sCrimeMessage`) shows when the amount is
  over 0. [settled; r48_crimes §4, r50_stealth §3]
- There is no multiplier for repeated crimes. A witness's disposition and faction do not change the amount. [settled;
  r50_stealth §3]
- The bounty is added only by an Alarm 100 (or more) witness, the first one of the event. [settled; r48_crimes §4, r16
  §1c]
- In a Morrowind save the bounty is `CNAM` of the `PCDT` record (written when not 0). [open (M: read against the exe
  only, no real .ess checked); r48_crimes §8.3]

Sources: [r16](archive/r16.md), [r48_crimes](archive/r48_crimes.md), [r50_stealth](archive/r50_stealth.md)

## 8. Guards and the arrest

### 8.1 Who is a guard
- An NPC (kind 1) whose class id is "guard", case-insensitive (`isGuard` 0x52d770; the fight score makes the same test).
  A non-guard NPC with Alarm never confronts for a bounty. [settled; r48_guards §0, r27 §4, r16 §1c]

### 8.2 The confront, `aiActionAlarmWeighting` 0x531870
- Counts only when all of: the actor is not a creature, not knocked down or out, not a werewolf (bit 10), its Alarm is
  not 0, it is a guard, the target is the player and not knocked down or out, the target's Invisibility is 0 and its
  Chameleon under 75, the player's bounty is not 0, the bounty-suspended byte is 0, and the bounty is at least
  iCrimeThreshold. Weight = Alarm + 0.1 x bounty; the caller (the scan) takes it at 100 or more. [settled (H on the
  conditions, M-H on the return); r48_guards §1, r42_fight §1.2, r47_review]
- The scan's result "arrest" calls `aiBeginStateArrest` 0x531980 (target, iCrimeThresholdMultiplier x iCrimeThreshold =
  1000, false); the call site 0x5590b8 passes `forceAlarmed` false, and it is this exe's one caller. [settled;
  r48_guards §1]
- `aiBeginStateArrest`: target the player: `persistedAIState` := 0; if forceAlarmed, or the bounty is not 0 and under the
  level argument (1000): the guard is added to the player's hostile set (one-sided) and its behavior state becomes 9;
  otherwise (bounty 1000 or more) `mutualCombatAggroWhenHit(guard, player)`: a fight, both groups. Any other target:
  `persistedAIState` := 1 and nothing else. It does not set flag bit 20. [settled; r48_guards §1, r58_open §17]

### 8.3 The arrest walk, `aiStopInTheNameOfTheLaw` 0x531a00
Run each frame in behavior state 9 (from `aiGeneralBehaviour` 0x52ef79). Not a guard: behavior state := 3, nothing else.
For a guard, in order: [settled; r48_guards §2.1, r46_todo §4]
1. Bounty-suspended byte set and bounty > 0 and CharGenState == -1: `mutualCombatAggroWhenHit(guard, player)`; return (it
   attacks).
2. Bounty == 0: byte := 1; `stopCombatAfterArrest`; behavior state := none (-1); return.
3. Movement flag bit 12 set: return (it waits).
4. Stores the player's position as its target position (+0xb4..0xbc). If the guard and the player are within 128 and in
   sight (`game_aiAreActorsWithinDistanceAndLOS(guard, player, 128)`): turn toward the player at 15 degrees a frame
   (0x5266d0; its result says when it faces it); once facing: if the byte is set, return; if the bounty > 0 and the player
   is not a werewolf (bit 10): flag bit 20 := 1, the guard is stopped (0x529260), the global scripts run and the guard
   greets the player (the arrest dialogue opens, 0x40fbe0 on the game object). Then the byte := 1 (at 0x531a67 and
   0x531b23), even when the dialogue did not open.
5. Not close: if the target is attackable (`isTargetAttackable` with its sneak test, 0x531b2c / 0x531b31; 11.3), it
   pursues it (walks to it; r46_todo read the walker as the sight-less path walker 0x52fa00(me, p, 1)); else behavior
   state := 3 (fight) and it does not walk.
- The flag bit 20 of step 4 is the player's, not the guard's. [corrected; r69_open_rows §7, r46_todo §4 over r58_open §17]
- `game_aiAreActorsWithinDistanceAndLOS` 0x53b830, for an actor not in combat: within when the 3D distance less half of
  each one's bound height is under the limit (128 here), in the same cell for an interior, and a line of sight between the
  two; for an actor in combat it asks for reach instead. [settled; r48_guards §2.1]
- So: the guard walks up; at 128 units with sight it opens the arrest dialogue once; the dialogue's choices end the walk:
  paying and jail zero the bounty (branch 2 next frame), resisting leaves it (branch 1: the guard attacks). [settled;
  r48_guards §2.1, r52_dialogue §7.2]

### 8.4 `stopCombatAfterArrest` 0x531b60 and `aiCancelArrest` 0x531c30
- `stopCombatAfterArrest`: ends the player's combat on both sides; clears the player's flag bit 20; for every actor in the
  player's ally group, `aiCancelArrest` and empties its hostile list; then for every actor that has a mobile (`worldController` +0x33c,
  r83_open_rows §3) whose flag bit 20 is set or whose Fight change from the arrest is not 0: both sides stop, hostile list
  emptied, `aiCancelArrest`. [settled; r48_guards §2.2, r83_open_rows §3]
- `aiCancelArrest`: flag bit 20 := 0; movement stopped; its destination := where it stands; path and planner objects
  freed; behavior state := none; Fight changed back by -(`fightAttrCombatChange`) and, for an NPC, its disposition by the
  absolute value of its combat disposition change; an open dialogue with this actor has its disposition refreshed; the
  alert reason of its whole group := invalid; the two combat change fields := 0 (also in the saved pre-combat copy); and
  `persistedAIState` := 1 if it was 0. The two change fields stay set on a guard that walks up so this can take them
  back. [settled; r48_guards §2.2, r48_crimes §5, r47_review]
- App (as of r48): `WgScripts.arrestEnd` does the same. [settled; r48_crimes §5]

### 8.5 The guard and werewolf rules in the fight score, `aiActionFightWeighting` 0x530a20
The fight score's extras in order (the plain Fight, distance and disposition terms are in the AI topic): [settled;
r16 §1c, r42_fight §1.3, r48_guards §2.3]
1. The actor already has the target in its hostile list: 100.
2. The Invisibility / Chameleon gate (target Invisibility not 0, or Chameleon over 74: 0).
3. Guard rule (rule 4), when the target is in combat (bit 16) and the actor is an NPC whose class id is "guard": 100 when
   (a) the target is a creature whose group alert is 1 (aggressor) and whose group is under 2; or (b) the target has the
   werewolf flag (bit 10); or (c) the target is the player and a known werewolf (0x56dd20); or (d) the actor's own flag
   bit 20 is clear, the target is the player, the player's bounty is not 0, the bounty-suspended byte is set and
   CharGenState is -1.0 (0x530bb5..0x530c2d; the byte read at 0x530c07). [corrected; r48_guards §2.3, r46_todo §4,
   r58_open §17 over r16 §1c (branch (a) read as "first valid enemy an NPC, fewer than 2 enemies"; (d) as "the actor not
   in combat" with a "wanted, being arrested" float) and r27 §4]
   - So once an arrest was settled or refused (the byte stays set until a new crime), a guard attacks a player who is in
     combat and still has a bounty, at once and at any distance (the 100 is returned before the distance term). The guard
     that is itself arresting (bit 20) does not take it. A chargen in progress (CharGenState 0..10) blocks (d).
     [settled; r48_guards §2.3, r46_todo §4]
   - Guards do not attack an NPC criminal (the crime code is player-only); a guard whose ally is already fighting the
     target joins by the ally rule. [settled; r42_fight §1.5]
4. The target must be in the player's ally group (the player or a follower or escorted actor; 0x47e7d0); any other
   target scores 0 here. [corrected; r42_fight §0 over r16 §1c (which read it as "the player in the actor's detection
   list")]
5. Fight (+0x350); against a werewolf target (bit 10, or the player in werewolf state) add iWereWolfFightMod (100),
   for any NPC. [corrected; r69_open_rows §7, r16 §1c over r52_rest_level §2.1 (guards)]
- Flee (0x538d60): an NPC whose enemy is a werewolf and whose level is below iWereWolfLevelToAttack (20) flees with
  f = iWereWolfFleeMod (100). [settled; r16 §1c]
- App (as of r27/r48): `77_wg_ai.js` takes `guard`, `werewolf`, `creatureVsNpc` from its caller; guard rule (d) is in as
  `WgAI.fightExtras` `pursuit`. CharGenState is always -1 in the Preview (no chargen). [settled; r27 §4, r48_guards §0,
  §4]

### 8.6 The bounty-suspended byte (+0x668)
- Meaning: the arrest for the current crime was settled or refused. A new crime clears it; the arrest greeting or a
  bounty of 0 sets it; a new player has it 0. [settled; r48_guards §0, r46_todo §4]
- Writers, all of them: the constructor (0x565d09, to 0), `crimeWitnessed` (0x531065, to 0), `aiStopInTheNameOfTheLaw`
  (0x531a67 and 0x531b23, to 1), and `MACP::load` 0x56754d, which sets it to 1 when bit 0x400 of the player's saved flag
  word is set (and never clears it). [corrected; r48_crimes §8.3 over r46_todo §4 (which read the load as writing 1 on
  every game load)]
- Readers: the guard rule 0x530c07, the confront 0x53192c, the arrest walk 0x531a1e and 0x531ae5, and `MACP::save`
  0x56693a, which sets bit 0x400 of the word when the byte is not 0 (bit 0x800 is the next byte, +0x669, not read).
  [settled; r48_crimes §8.3]
- In a Morrowind `.ess` the word is the first four bytes of the `PCDT` record's `PNAM` subrecord (212 bytes; `MACP::save`
  is 0x566770). [open (M: read against the exe only, no real .ess checked); r48_crimes §8.3]
- App (as of r48_crimes 8.3): `toolscore::save_ess` reads `.ess` saves; `dialogue_state_from_save` sends the word as the
  optional `pcflags` row, `suspendedOf` reads bit 0x400 and `fromSave` applies it. OpenMW saves have no such word.
  [settled; r48_crimes §8.3]

Sources: [r16](archive/r16.md), [r27](archive/r27.md), [r39_settle](archive/r39_settle.md), [r42_fight](archive/r42_fight.md), [r46_todo](archive/r46_todo.md), [r47_review](archive/r47_review.md), [r48_crimes](archive/r48_crimes.md), [r48_guards](archive/r48_guards.md), [r52_dialogue](archive/r52_dialogue.md), [r52_rest_level](archive/r52_rest_level.md), [r58_open](archive/r58_open.md),
[r69_open_rows](archive/r69_open_rows.md)

## 9. The arrest dialogue, the fine and jail

### 9.1 Opening and choices
- No special menu: on reaching the player (within 128, in sight, facing) the guard runs the global scripts and calls the
  ordinary `greeting` (`Greeting 0` to `9`, first pass), then sets the bounty-suspended byte. [settled; r52_dialogue §7.1]
- The options are dialogue data, not code: guard-class greetings with crime conditions run `Choice` with pay, jail and
  resist lines, and the answers' result scripts do the work, with the commands `PayFine`, `PayFineThief`, `GoToJail`,
  `Goodbye`. [settled (H on the mechanism; M on the vanilla wording and ids, the load order read had mods over some guard
  lines); r52_dialogue §7.1]
- Fine globals (`crimeCalcFineGlobals` 0x52d7a0, run by every greeting, `PayFine` and jail): `PCHasCrimeGold` = 1 when
  the PC's gold is at least the bounty; `CrimeGoldDiscount` = fCrimeGoldDiscountMult x bounty and `CrimeGoldTurnIn` =
  fCrimeGoldTurnInMult x bounty (above 0 and under 1 becomes 1); `PCHasGoldDiscount` and `PCHasTurnIn` say whether the gold
  covers them. [settled; r52_dialogue §7.1]

### 9.2 Outcomes

| Choice | What the script does | What the engine does |
|---|---|---|
| Pay | removes the gold itself, `SetPCCrimeLevel 0`, `PayFine` | `PayFine` (`crimePayFine` 0x56ae70): confiscates stolen goods, ends the arrest and the fights with the player's side. It takes no gold and does not clear the bounty |
| Pay (Thieves Guild style) | `SetPCCrimeLevel 0`, `PayFineThief` | `crimePayFineThief` 0x56b3a0: ends the arrest and fights; keeps the stolen goods |
| Jail | `GoToJail` | 9.3 |
| Resist | nothing is needed | the byte is set and the bounty stays, so on the next frame out of the menu the guard attacks (8.3 branch 1) |

[settled; r52_dialogue §7.2]
- Both pay commands also end stolen marks: see 10.3. [settled; r61_stolen_goods §3]
- App (as of r52): `73_wg_scripts.js` treats `PayFine` as clearing the bounty; in the game the script's
  `SetPCCrimeLevel 0` does that (the difference shows only in a mod that calls `PayFine` alone). As of r53 Play's talk
  passes the fine globals to the running game and `serve` runs jail. [settled; r52_dialogue §7.3, r53_review §"Fixed"]
- App (as of r48, before Play had a dialogue window): the arrest dialogue counted as dismissed without a choice, so the
  guard attacked on the next frame. [settled; r48_guards §4]

### 9.3 Jail, `goToJail` 0x56b5d0 and `crimePrisonTime` 0x56a620
- Days = bounty / iDaysinPrisonMod (whole part), at least 1. The bounty is set to 0 and the arrest ends at once; the
  sentence itself runs from the player's simulation once the menus are closed. [settled; r52_dialogue §7.3]
- Then: the player is moved to the prison marker's destination; other active actors get health, magicka (not if Stunted)
  and fatigue back; a loading bar under `sInPrisonTitle`; days x 24 passes of the hourly clock and of the player's
  sleeping recovery; then confiscation (10.4). [settled; r52_dialogue §7.3]
- One skill per day, picked uniformly from the 27: Security or Sneak gains 1 point, any other loses 1. A Security or Sneak
  point in a major or minor skill adds 1 to the level progress and 1 to the attribute count, as a skill increase does;
  skills stop at 100 (`modSkillCapped` 0x401060). A loss undoes nothing. [corrected; r53_review §"unconfirmed list" over
  r52_dialogue §7.3 (M, counters unnamed)]
- Messages: the days (`sNotifyMessage42` for one, `43` for more) and each changed skill (`sNotifyMessage39` up, `44`
  down). [settled; r52_dialogue §7.3]
- The nearest prison is the `PrisonMarker` closest to the player (from the last exterior cell when indoors); its door
  destination is the cell the player is sent to. [settled; r52_dialogue §7.2]

Sources: [r48_guards](archive/r48_guards.md), [r52_dialogue](archive/r52_dialogue.md), [r53_review](archive/r53_review.md), [r61_stolen_goods](archive/r61_stolen_goods.md)

## 10. Stolen goods and confiscation

### 10.1 The mark
- Every kind of item has its own list of owners it was stolen from, on the base record, not on the copy
  (`crimeAddStolenFlag` 0x4efee0, `crimeCheckStolenFlag` 0x4efeb0, `removeStolenFlag` 0x4eff10). So one stolen cup makes
  every such cup the player has or finds a stolen one to that owner. [settled; r61_stolen_goods §1]
- An owner is an NPC or a faction, each once. Gold is never marked (0x49a7d0). [settled; r61_stolen_goods §1]
- A save keeps them as `STLN` (item; `ONAM` an NPC, `FNAM` a faction). [settled; r61_stolen_goods §1]

### 10.2 When a thing is marked
- As it is taken: from the world (`checkTheft` 0x52c010) and from another's container, or a pickpocket's victim, a stack
  at a time (`ui_MenuContents_pickStack`, 0x5b55ca, 0x5b5bd6); not from a container whose NPC owner is dead. [settled;
  r61_stolen_goods §1]

### 10.3 Offered to its owner (`ui_MenuBarter_checkOffersForStolenGoods` 0x5a6a60, called first by `ui_onBarter`)
- An NPC merchant only. The first offered thing marked as stolen from that NPC or from its faction: the stack goes to the
  merchant for nothing, `sNotifyMessage49` names it, a theft of its value is reported with the merchant at the center of
  the alarm (5.2), and the barter menu closes; the gold and the haggling are not reached. Any other merchant buys it as
  anything else. [settled; r61_stolen_goods §3]
- The merchant remembers whom it was stolen from; `PayFine` or `PayFineThief` said to it then ends that owner's marks on
  every kind of item. [corrected; r61_stolen_goods §3 over r52_dialogue §7.2 (M: "both pay commands remove the matching
  marks")]
- The enchanting service makes the same test of the item and the soul gem (0x5c6ca0, 0x5c7020). [settled;
  r61_stolen_goods §3]

### 10.4 Confiscation (`crimePayFine` 0x56ae70, `crimePrisonTime` 0x56a620)
- `PayFine` and a jail sentence, not `PayFineThief`: every carried item whose kind has any owner on its list is
  unequipped and moved, the whole stack, into the first `stolen_goods` in the cell the `PrisonMarker` leads to, the marker found by
  the search of `magic.md` 10.2 (0x48ee30), not by distance [corrected; r73_reading_list §2 over r61_stolen_goods §4 ("nearest")]; that chest is then locked at level 50. No chest, nothing is taken. The marks stay on. [settled; r61_stolen_goods §4,
  r52_dialogue §7.2]
- App (as of r53): Play does not mark stolen goods, so there is nothing to confiscate. [settled; r53_review §"unconfirmed
  list"]
- App (as of r73 change 11, 5.0.11): Play takes the goods into that chest alone (`95_wg_play_fight.js` `goodsChestKey`,
  viewcore `usage::prison_chest`): the marker by the 10.2 search, its door's cell, the first `stolen_goods` not deleted in the
  game's order there; it is locked at 50 then, and any other `stolen_goods` is a plain container. No marker, no destination
  or no chest: nothing is taken. A marker with no destination ends the search, a disabled chest counts, one a script marked deleted does not (0x48ee30, 0x4dbbc0) [settled; r117 §4]. [settled;
  r73_reading_list §2.6]

Sources: [r73_reading_list](archive/r73_reading_list.md), [r52_dialogue](archive/r52_dialogue.md), [r53_review](archive/r53_review.md), [r61_stolen_goods](archive/r61_stolen_goods.md)

## 11. Sneaking and detection

### 11.1 The sneak roll, `ProcessManager::detectSneak` 0x570600 (formerly `sneakDetection`)
Read in the disassembly (the decompiler drops the arithmetic). [settled; r50_stealth §1.2, r46_todo §3]
- Only the player is rolled for: any other target is noticed at once. [settled; r50_stealth §1.1, r48_crimes §8.2]
- ft(x) = max(0, fFatigueBase - fFatigueMult x (1 - x's fatigue / its maximum)) (0x527610). [corrected; r50_stealth §1.2
  over r46_todo §3 (M, without the max)]
- Player's term P = ft(player) x K x (fSneakDistanceBase + distance x fSneakDistanceMultiplier) + Chameleon (slot 0xb,
  an integer, a plain additive percentage) + 100 when the Invisibility field (+0x34c) is not 0. K = (only while
  sneaking, movement bit 10: Sneak (skill 19, current) x fSneakSkillMult + 0.2 x Agility + 0.1 x Luck) + shoes' weight
  (0x526f30) x fSneakBootMult; that part applies whether or not the player sneaks. 0x526f30 looks only at worn CLOTHING
  of type 1 (shoes): armored boots weigh nothing here (the Code Patch's fix 155 counts them first). The distance is the
  3D distance. [corrected; Play 2026-12-28 over r50_stealth §1.2, r46_todo §3 ("boots")]
- Observer's term O = (its Sneak + 0.2 x Agility + 0.1 x Luck - its Blind (slot 0x15)) x V x ft(observer). V =
  fSneakViewMult when the absolute facing difference (`getFacingDifferenceInDegrees` 0x5264c0) is under 90 or over 270
  (the observer faces the player), else fSneakNoViewMult. [settled; r50_stealth §1.2, r46_todo §3]
- Noticed (true) when rand % 100 >= P - O; unnoticed when the roll is under P - O. [settled; r50_stealth §1.2, r46_todo
  §3]
- The observer's flag bit 29 (0x20000000) is set and bit 30 cleared when unnoticed, the reverse when noticed. [settled;
  r50_stealth §1.2, r46_todo §3] The two bits are one number: 0 not looked, 1 not noticed, 2 noticed. Two places read it: the
  sneak icon's count (0x56f8b0: anyone at 2, outside the player's friends and at any distance, hides the icon and restarts its
  timer; those at 1 count only within fSneakUseDist) and the save (ACDT +12: 0x200 for 0, 0x1000 for 2). [settled; r117 §1]
- Consequences: Invisibility and Chameleon enter only through P and only when the subject is the player; they do not
  stop the sight test. A standing player's P is only Chameleon, Invisibility and the boots' term, so with no Chameleon
  the player is noticed almost always; Chameleon 100 or Invisible makes P - O >= 100 - O, unnoticed unless the
  observer's term is large. [settled; r46_todo §3]
- A fSneakDistanceMultiplier of 1 or more logs an error. A console toggle prints the terms. [settled; r50_stealth §1.2]
- App (as of r53): `WgAI.sneakNoticed` counts the boots' weight (`stealthTerms`). The player's stealth values come from
  the Scripts panel's "Player stealth". Not modeled: a creature observer's Sneak, an auto-calculated NPC's skills (0, as
  `GetSneak` answers), the flag bits 29 and 30, `detectPresence`. [settled; r50_stealth §6, r53_review §"unconfirmed
  list"]

### 11.2 Where the roll is asked
- `checkIfDetectedByActor` 0x570960: observer and target active, neither disabled, the observer not the target, the target
  not dead or dying, the same cell when indoors; clears bits 29 and 30; line of sight; then the roll. [settled;
  r50_stealth §1.4]
- The look: `aiScanForTargets` 0x558bc0 first calls `checkIfDetectedByActor` for the player when within 2000 units and
  drops the answer (it only sets the two flag bits). `aiSelectActionByWeight` 0x530750, once an action is chosen for a
  candidate, asks `isTargetAttackable(candidate, false)` and then `checkIfDetectedByActor`: either false drops the whole
  choice (no fallback to another candidate from that call). [settled; r50_stealth §1.4]
- A crime: `detectAttack` (5.1). Theft, locks, activation, menus closing: `detectPresence` (5.3). [settled;
  r50_stealth §1.4]
- `isTargetAttackable` with its sneak test, only for a target with Invisibility or Chameleon above 0: the arrest walk,
  and the combat's target choice. [settled; r50_stealth §1.4, r48_crimes §8.1]
- The combat's target choice: `aiActorCombat` 0x559120 (returning early when not in combat, unable to act, paralyzed or
  dead) calls `selectAttackableHostile` 0x549fb0 on every call with no timer, and the AI runs every frame; it keeps the
  nearest hostile (the player's distance less the preferred combat distance) starting from 4000.0 and asks
  `isTargetAttackable` (sneak test on) only of one nearer than the best so far. So a hidden player (Invisibility or
  Chameleon above 0) gets a fresh d100 per fighting actor per frame; a failed one hides the player for that frame only, and
  the odds over a second depend on the frame rate. [settled; r52_misc §4]
  - App (as of r52): suggested change in `92_wg_combat.js` / `73_wg_scripts.js` `retarget`: roll once per step for the
    hidden player and skip it for that step on a failure. [settled; r52_misc §4]

### 11.3 `isTargetAttackable(this, target, useSneakTest)` 0x5588f0
- False for: no target; the target dead or dying; the target not active (bit 2 clear) or disabled; the target is the
  actor. [settled; r48_crimes §8.1]
- With `useSneakTest`, a target whose Invisibility (slot 0x17) or Chameleon (slot 0xb) is above 0 is false unless the
  sneak roll notices it. [settled; r48_crimes §8.1]
- An actor that can only swim needs the target's feet in water and itself fully submerged there. Then true when
  `game_aiAreActorsWithinDistanceAndLOS(this, target, 0.0)`. [settled; r48_crimes §8.1]
- Past that: an actor that can only fly is false when the target can move up 64 to the water surface; an actor that can
  only walk (an NPC) is false when the target is swimming (movement bit 11); an actor that cannot fly facing a target that
  is flying or levitating (bit 13) is false when the target is higher than its reach above both the actor and the
  land (exteriors only; the attack reach, times fCombatDistance when it is under that). [settled; r48_crimes §8.1,
  r69_open_rows §7]
- Then true when the actor cannot walk or is itself swimming or flying; else true when its melee reach
  (`game_getEffectiveMeleeDistance`) is over 0 and `canReachPosition` 0x528630 holds (a standing test under the point, no
  path search; detail in the AI topic); else false. [settled; r48_crimes §8.1, §8.2, r50_stealth §2]
- On false the arrest walk sets the guard's behavior state to 3 (combat) and does not walk. [settled; r48_crimes §8.1]
- App (as of r50): the arrest walk uses `targetAttackable`'s sneak test and `canReach`'s standing test. [settled;
  r50_stealth §6]

### 11.4 `GetDetected` (opcode 0x114E, case 0x50ca03)
- "Loaded" below is flag bit 2: within max(4912, the view distance) of the player and, indoors, in the player's cell (ai_and_actors.md 2.5). The cell compared is each actor's own present
  one. 5.1 and 5.2 use the same test. [settled; r86_r74_leftovers §2, §4]
- `GetDetected` takes a refid parameter. The subject is the actor that parameter names (explicit ref / the parameter
  object at 0x7ce6f8; only if both are absent the executing actor); a non-actor gives 0. The question is "is the subject
  noticed by anyone?", never "does the named actor see me": `GetDetected player` asks whether anyone notices the player.
  [settled; r46_todo §3 (with its own correction), r1_signatures]
- It calls `detectPresence` 0x570a60 (this = [[0x7c67dc]+0x5c]+0x24, the registry's actor list; pushed: the subject and
  the flag 1) and returns 1.0 or 0.0. Not cached: every call rerolls. [settled; r46_todo §3]
- The scan: the subject must be loaded (+0x10 bit 2), its ref not disabled (ref flags bit 11), an NPC or the player
  (+0x228 != 0; a creature subject gives 0), and not dying or dead (+0xdd 0x12 or 0x13). Every registry actor is walked,
  skipping the subject, observers not loaded or disabled, creature observers (the flag 1), and observers in the subject's
  ally group (0x521b50 / 0x47e7d0). In an interior (world flag +0xac) the observer must be in the subject's cell; in an
  exterior there is no cell test. No test on the observer being asleep, in combat or facing the subject. [settled;
  r46_todo §3]
- Each observer's bits 29-30 are cleared, then 0x53b200 checks sight: distance <= the view-distance global
  ([[0x7c6cdc]+0x4c]) and a clear line from 5 units above the observer to 5 units above the subject (a cell geometry ray;
  interiors one test, exteriors a few more through the neighbouring cells). Facing is not part of it. [settled (see 5.3 on
  r58's "no distance limit"); r46_todo §3]
- For an observer that passes, 0x570600 decides: a subject that is not the player is noticed at once; the player gets
  the sneak roll. The first observer that notices ends the scan with 1; a failed roll goes on to the next. None: 0.
  [settled; r46_todo §3]
- App (as of r46): `73_wg_scripts.js` `getdetected` returned 1 when the named actor had line of sight to the executing ref
  within 2000 units: the wrong direction, range and determinism. [settled; r46_todo §3]

Sources: [r1_signatures](r1_signatures.tsv), [r46_todo](archive/r46_todo.md), [r48_crimes](archive/r48_crimes.md), [r50_stealth](archive/r50_stealth.md), [r52_misc](archive/r52_misc.md), [r53_review](archive/r53_review.md),
[r69_open_rows](archive/r69_open_rows.md)
