# r52: follow-ups from OPEN.md, game side (2026-12-21)

Read in `/MW/Morrowind.Original.exe` (Ghidra, read only; Astra's names). Confidence: H read in the code.
Animation items are in `r52_anim.md`, dialogue and voice in `r52_dialogue.md`, CS items in `r52_cs.md`;
mind effects, Turn Undead, Remove Curse, jump, Slow Fall and the other magic handlers in `r52_magic.md`.

## 1. An NPC's worn constant enchantments before the first fight
Updates r39_settle 8 (right) and r40_combat 1.2 (wrong on this point).
- **H** `Actor::equipItem` 0x4958b0 calls `ActiveMagicManager::activateMagic` 0x454a60 (at 0x4964ce) for any equipped
  item whose enchantment is constant effect. There is no combat or player test. The NPC and creature clone code equips
  the best items (0x49ef60, 0x4d9a20), so the effects are on from load. (How that source runs before the actor has a
  mobile was not re-read.)
- **H** `startCombat` 0x530470 applies them again (0x52cf40) and `stopCombat` 0x558720 removes them for anyone but the
  player (0x52d010). So: on from load, off after a fight ends, back at the next fight.

## 2. StopCombat
Updates r38 (StopCombat) and r39_backlog U8; agrees with r40_combat 4.4.
- **H** Case 0x5073c6 needs the actor to be in combat. 0x5564f0 then forces `stopCombat` on each fighting member of
  the actor's friendly list and then of the target's friendly list. It does not end every actor's fight.

## 3. Lock and Open
Updates r45_magic 8.4.
- **H** Lock 0x45f9a0: a door or container (some containers are refused by a test not identified). It locks at the
  magnitude when the object is unlocked or its level is lower. It never lowers a level.
- **H** Open 0x45fb40: the same object kinds, and only one that already has lock or trap data. It unlocks when the lock
  level is **at most** the magnitude, plays "Open Lock" and shows `sMagicOpenSuccess`. It does not touch the trap.
- **H** Open on an owned object the player may not use is a trespass, whether or not it unlocks, when someone notices
  and witnesses. Allowed: no owner; the player; an NPC's object whose global is set and not 0; a faction's object when
  the player is a member with the required rank.

## 4. Invisibility ending
- **H** The effect ends itself (0x460d30) while its actor's attack state is swinging down, hitting, casting, or
  picking or probing.
- **H** `cancelInvis` 0x52d200 removes all Invisibility (not Chameleon) on: activating anything (0x4e96f0), a pick or
  probe attempt, casting from an enchanted item or drinking a potion (0x514c5e), the alchemy Create button, and
  repair or recharge.
- **H** Opacity while invisible: 0.25 for the player, 0.05 for others; 1 when the effect is gone.

## 5. RaiseRank and LowerRank are not saved
Updates r37 1 (right), r39_settle 9 g and the TODO.
- **H** The case (0x508932) changes the rank byte in the **base** NPC record (under 9, going up) and marks only the
  reference changed. The NPC reference's save (0x4d9670) writes no rank, and the base record is not marked. So the
  change is lost on loading a save, and until then it applies to every copy of that NPC.

## 6. Third-person camera
- **H** `updateCameraMode` 0x542570 puts the camera 180 units behind the pivot; no wheel zoom in that path. FOV 75
  (the werewolf FOV as a werewolf). The pivot is the player's position plus the camera height (race height x 124).
- **H** Collision (0x5434f0): rays against objects, and the terrain outdoors. The offset is scaled by the hit
  fraction (at least 0.1), then pulled 3 units toward the pivot.
- **M** The offset turns with the look direction (the flat one combined with the swim or fly tilt; 0x542e60).
- **H** Vanity mode keeps the distance within 75 to 500 and turns at 0.05 rad/s when the camera is not being moved.

## 7. How the head takes the two angles
Adds to r52_anim 5 (easing).
- **H** `headTracking` 0x46f910 (re-read for r53; this entry had the two angles the other way round): the field at +0x24
  takes minus the sine of the horizontal angle, held within 0.6; the field at +0x28 minus the sine of the vertical
  angle, within 0.8. Nothing is set when the target is behind, or when both the horizontal sine is over 0.7 and the
  vertical over 0.9. Both are used as radians: the head's local rotation times a turn about X, then about Z (**M** for
  the order; which field turns which axis was not re-read).
