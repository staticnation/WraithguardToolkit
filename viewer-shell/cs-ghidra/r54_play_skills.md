# r54_play_skills: skill uses, level-up stats, powers and lock tools (2026-12-22)

Read in `/CS-Ghidra/Morrowind.Original.exe`, for Play. All **H** (read in the bytes or the decompilation of the
function named), except where marked.

## 1. Which use value each action counts (`exerciseSkill` 0x56a5d0, player only; nothing for a werewolf)

| Action | Skill, use value | Where |
|---|---|---|
| A melee hit whose damage before armor is over 1 | the weapon's skill (none: Hand-to-hand), 0 | `applyPhysicalHit` 0x5568f0 |
| The same from a projectile | Marksman, 0 | 0x5568f0 |
| A fist that takes fatigue | Hand-to-hand, 0 | `combatWeaponStrike` 0x556f40 |
| The player blocks | Block, 0 | `attackCheckMeleeHit` 0x556810 |
| The player takes a physical hit (damage over 0.001) | the struck piece's weight class (Light, Medium, Heavy Armor), else Unarmored, 0 | `applyAR` 0x54d820 |
| A jump | Acrobatics, 0 | `resolveCollisions` 0x525230 |
| Landing from more than `fFallDamageDistanceMin` | Acrobatics, 1 | `jumpingFalling` 0x5295d0 |
| Running, each second | Athletics, 0 x frame time | `playerGameInputHandler` 0x568910 |
| Swimming while moving, each second | Athletics, 1 x frame time | 0x568910 |
| Sneaking unseen near someone, every `fSneakUseDelay` seconds | Sneak, 0 | `simulate` 0x567cb0 |
| A lock picked / a trap disarmed | Security, 1 / 0 | `attemptPickProbe` 0x4eb160 |
| The player's "when used" item cast / an on-strike one | Enchant, 1 / 3 | the spell instance's `process` 0x514380 |

- Running is movement flag bit 9: set while a movement key is held and the player is not flying (a jump counts),
  cleared by sneaking on the ground.
- The struck slot (0x54d820, rand%100): below 30 cuirass, 40 shield, 50 left pauldron, 60 right, 70 greaves, 80
  helmet, 90 boots, 95 left gauntlet (empty: left bracer), else right gauntlet (empty: right bracer). The roll, the
  wear and the skill use happen for every hit, whether or not the armor takes anything off.
- Sneak "unseen" (`getDetectedCount` 0x56f8b0): no actor outside the player's friends has detected the player, and at
  least one within `fSneakUseDist` has tried and failed. The timer runs while sneaking and nobody has.

## 2. Level-up (`ui_MenuLevelUp_onClickFinish` 0x5da190, `calcDerivedStats` 0x527bc0)

- Each pick raises the attribute's base and current (capped at 100), then recalculates what depends on it: Intelligence:
  magicka base = Intelligence x the magicka multiplier; Strength, Endurance, Agility or Willpower: fatigue base = the
  sum of the four. Both keep the **ratio** of current to base (nothing is refilled or added flat).
- Then level + 1, `postLevelUp` 0x56bdd0 (progress over 9: the attribute counters cleared and `iLevelupTotal` taken
  off; never below 0), then health: base **and current** + `fLevelUpHealthEndMult` x base Endurance.

## 3. Powers once a day (`activateMagic` 0x454a60, `process` 0x514380, `simulate` 0x567cb0 and 0x524070)

- An actor keeps a map of used powers with the game hour count of the cast (`getSimulationTimestamp` 0x411000: (year x
  365 + days before the month + day) x 24 + GameHour).
- A power in the map is refused (the player is told `sPowerAlreadyUsed`). The entry is removed when its stamp + 24 is
  before now: **24 game hours** after the cast, not the next day. The stamp is written when the cast succeeds.

## 4. Lockpicks and probes

- Gate (`canPickProbeObject` 0x4eb0d0): a lockpick needs lock data with level over 0, the **locked** bit and a use
  left; a probe needs a trap and a use left. Else nothing happens: no wear, no message, no crime.
- Use (`playerGameInputHandler`): Invisibility ends, the attempt, then **Trespass** if the reference's owner is an NPC
  other than the player with no global, or a global at 0.
- The attempt (0x4eb160): one use off the tool. x = Security + 0.2 x Agility (float at 0x749544) + 0.1 x Luck
  (0x7475f4).
  - Lock: x = x x quality x fatigue term + `fPickLockMult` x level. Opens when x > 0 and rand%100 <= x (the locked bit
    flips, the level stays). Else `sLockFail` when x > 0, `sLockImpossible`.
  - Trap: x = (x + `fTrapCostMult` x the trap spell's magicka cost) x quality x fatigue term. Disarmed when x > 0 and
    rand%100 <= x (the trap is removed). Else `sTrapFail` / `sTrapImpossible`.
