# r55_weapon_sounds: the sounds the game's code plays in a fight (2026-12-22)

Read in `/CS-Ghidra/Morrowind.Original.exe`, for Play. Confidence: **H** read in the bytes, **M** the sound's name is
inferred from the engine's own strings (the slot it plays from was not traced to its loader).

| When | Sound | Where |
|---|---|---|
| A swing reaches Min Attack on the way down (fists and thrown weapons too; not a bow or crossbow, whose pull sounds are stopped there) | `Weapon Swish` (M), pitch attack swing x 0.4 (float at 0x746ab8) + 0.75 (0x746920) (H) | `swingAnimationStateMachine` 0x5415f0 |
| A weapon, lockpick or probe comes to hand | the thing's own sound + ` Up` (H) | `onWeaponEquip` 0x527eb0, `playItemUpDownSound` 0x411050 |
| The player's Ready Weapon key puts it away | the same + ` Down` (H) | `playerGameInputHandler` 0x568910 |
| The player's blow does no damage on a target in reach | `Miss` (M) | `combatWeaponStrike` 0x556f40 |
| A shield block | `Light` / `Medium` / `Heavy Armor Hit` by the shield's weight class (M) | 0x556f40 |
| A blow that takes fatigue | `Hand To Hand Hit` or `Hand to Hand Hit 2`, one of two at random (M) | `applyFatigueDamage` 0x5581b0 |
| Health lost | `Health Damage`; `Critical Damage` on a critical blow (M) | `applyHealthDamage` 0x557cf0 |

- `playItemUpDownSound` by weapon type (H): 0 `Item Weapon Shortblade`, 1-2 `Longblade`, 6 `Spear`, **7-9 `Bow`** (the
  axes share the bow's case), 10 `Crossbow`, the rest `Blunt`; a lockpick `Item Lockpick`, a probe `Item Probe`.
- The swing's times are the text keys of the animation it plays (`startAttackAnimation` 0x5411c0: Start, Min Attack,
  Max Attack, Min Hit, Hit), as already read (r38, r39). The bow's pull and shot sounds are the groups' `Sound:` keys.
