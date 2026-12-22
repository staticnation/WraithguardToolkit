# r55_weapon_sounds: the sounds the game's code plays in a fight (2026-12-22)

Read in `/CS-Ghidra/Morrowind.Original.exe`, for Play. All **H** (read in the bytes). The names
marked M at first are traced now: `loadVFXSFX` 0x40eec0 looks each name up and keeps it on the world controller
(0x7c67dc): +0x2ec `Weapon Swish`, +0x2f0 / +0x2f4 / +0x2f8 `Light` / `Medium` / `Heavy Armor Hit`, +0x2fc
`Health Damage`, +0x300 `Drown`, +0x304 `Drowning Damage`, +0x308 `Hand To Hand Hit`, +0x30c `Hand to Hand Hit 2`,
+0x310 `Miss`, +0x314 `Critical Damage`; each row below plays from its slot.

**On a real install:** the first-person base animation's keys were read once from Static's install (2026-12-22): every key
name Play asks for is there (Equip, the three attacks' Start to Hit and follow stretches, Shoot, SpellCast by range), and
the bow's pull lies between Shoot Start and Min Attack, its shot on Shoot Release. That reading found the follow
stretches' mistake below. Playing it on a real install, sounds and all, has still not been tried.

| When | Sound | Where |
|---|---|---|
| A swing reaches Min Attack on the way down (fists and thrown weapons too; not a bow or crossbow, whose pull sounds are stopped there) | `Weapon Swish`, pitch attack swing x 0.4 (float at 0x746ab8) + 0.75 (0x746920) (H) | `swingAnimationStateMachine` 0x5415f0 |
| A weapon, lockpick or probe comes to hand | the thing's own sound + ` Up` (H) | `onWeaponEquip` 0x527eb0, `playItemUpDownSound` 0x411050 |
| The player's Ready Weapon key puts it away | the same + ` Down` (H) | `playerGameInputHandler` 0x568910 |
| The player's blow does no damage on a target in reach | `Miss` | `combatWeaponStrike` 0x5573c5 |
| A shield block | `Light` / `Medium` / `Heavy Armor Hit` by the shield's weight class, at the **striker's** place (its reference is the one passed), 10 + up to 10 less loud | 0x5575e3 |
| Any hit on an NPC or the player (not a creature), armor or none: the slot rolled holds a piece | the same three by that piece's class, at the one hit | `applyAR` 0x54da50 |
| A blow that takes fatigue | `Hand To Hand Hit` or `Hand to Hand Hit 2`, one of two at random | `applyFatigueDamage` 0x5581b0 |
| Health lost | `Health Damage` (not started again while it plays on that actor); `Critical Damage` on a critical blow; `Drowning Damage` out of breath, and `Drown` when that kills | `applyHealthDamage` 0x557cf0 |

- The weight class (`Armor::getWeightClass` 0x4a0f30) has no case for a weightless piece: it is Light.
- A werewolf swings with one of three files of its own in place of the swish (0x5416ae).
- `playItemUpDownSound` by weapon type (H): 0 `Item Weapon Shortblade`, 1-2 `Longblade`, 6 `Spear`, **7-9 `Bow`** (the
  axes share the bow's case), 10 `Crossbow`, the rest `Blunt`; a lockpick `Item Lockpick`, a probe `Item Probe`.
- **The follow-through is a stretch of its own** (0x5415f0): at the Hit the clip jumps to the Small (strength under 0.33),
  Medium (under 0.66) or Large Follow Start and ends at its Stop. In the file the three lie one after another, Large
  first, so running on from the Hit to Small Follow Stop plays all three.
- **Where the blow comes down from** (0x5415f0): let go at clip time t before Max Attack, it goes on at Max Attack +
  (Min Hit - Max Attack) x (Max Attack - t) / (Max Attack - Min Attack); fully wound, at Max Attack itself.
- The swing's times are the text keys of the animation it plays (`startAttackAnimation` 0x5411c0: Start, Min Attack,
  Max Attack, Min Hit, Hit), as already read (r38, r39). The bow's pull and shot sounds are the groups' `Sound:` keys.
