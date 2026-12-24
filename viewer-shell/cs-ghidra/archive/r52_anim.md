# r52: animation against the game (2026-12-21)

Read in `/MW/Morrowind.Original.exe` (Ghidra, read only; Astra's names). Settles the items r44_anim.md and
r47_mwse_ida.md left open. Confidence: H read in the code.

## 1. Reference speed: `calcRootMovement` 0x46fd80
- **H** Only for groups of note class 1 (table 0x78b0a8), the looped movement kind. The two text keys are action
  indices 2 and 3 of the action name table (0x78abc8, 8 columns per action): **Loop Start** and **Loop Stop**.
- **H** speed = horizontal length of (movement root at Loop Stop - at Loop Start) / (Loop Stop - Loop Start). Z is
  zeroed first. The result is truncated to an integer and stored in the int16 table at anim +0x3aa. It is 0 when the
  two times are equal or the group has no sequence.
- **H** There is no run-group branch in the unpatched game. The 84-case switch only picks the movement groups, and
  for those it logs an error when the speed came out 0 and the node is not the player's first-person one. (The run
  merge MWSE mentions is Code Patch code.)

## 2. Movement rate and the AI speed scale (controller +0x34)
- **H** `movementAnimAndUpdate` 0x540a90: rate (anim +0x4d8) = actor speed / reference speed x scale, clamped 0 to 10.
  With no forward or back flag (strafing) the speed is first x 0.75. Turn groups play at 1 (the player: at the scale).
  Jumping or no group: 1. A follower faster than its target is eased to the target's rate between 200 and 600 units
  (the target's rate inside 200; its own beyond 600).
- **H** The scale is 1.0 from the constructor (0x53dadd) and is written by `slowMovementNearTarget` 0x53ec70 and the
  same code inlined in `onWalkToTarget` 0x53ed30 (unless the caller says not to slow). Only while the Running flag
  is clear: a scale under 1 is first reset to 1; then, for a distance d with 64 < d < 512,
  scale = (d / 64 + 2) x 0.1, held within 0.7 to 1.0 (x 0.5 before the hold if the old scale was above 2).
  So 0.7 up to 320 units out, rising to 1.0 at 512. d <= 64 or >= 512 leaves it as it was.
- **H** `onWalkToTarget` counts the actor as arrived when |dx| + |dy| <= max(64, speed x frame time x rate)
  (creatures: distance less half the bound height).

## 3. Weapon rate (anim +0x4dc)
- **H** Written by `startAttackAnimation` 0x541346 and the swing's release from `MACT::getWeaponSpeed` 0x556580: the
  readied weapon record's Speed, 1.0 with none. `startCastAnimation` sets it to 1.0. A dead or paralyzed actor gets
  0 (with the movement rate); 0 is refilled from the weapon.
- **H** `ActorAnimationData::update` (0x46cac0): groups 0x2b-0x7f (movement) advance at the movement rate, 0x8a-0x8f
  (crossbow, bow, thrown, one-hand, two-hand, two-wide) at the weapon rate, everything else (hand to hand too) at 1.

## 4. AI tick rate
- **H** There is none: `ProcessManager::calculateMovement` 0x56f250 runs `aiDecideAction` (0x564ef0 -> `decideActionAI`
  -> `aiGeneralBehaviour` 0x52eaa0) for every simulated actor every frame. The wander package's idle roll
  (`selectIdleAnimation` 0x533be0) therefore runs every frame the actor is standing with no idle playing.
- **H** What is timed: the target scan and night torch (per actor, frame time summed until `scanInterval` + 1 s), and
  shared timers built at 0x53a200 with periods 5, 3 and 1 s (the 3 s one is the re-decision pulse of r42; the 1 s one
  is used in `aiMovement`). Frame time is capped at 0.2 s (`updateDeltaTime` 0x453630).

## 5. Head tracking and the 0.75 / 0.25 / 0.5 / 0.5 constants (`proceduralAnimation` 0x46e970)
- **H** Those four constants are not head tracking. They split the **ranged aim pitch** over the spine while a
  crossbow, bow or thrown group plays on the upper body: Spine1 gets angle x 0.75 about Z and x -0.25 about Y,
  Spine2 x 0.5 about Z and x -0.5 about Y. The angle is weighted: rising from Shoot Start to Shoot Min Attack
  (held at 1 until Shoot Release), then falling to 0 at Shoot Follow Start. (Code Patch fix 30 makes all four 0.347.)
- **H** The head: each frame, for each of the two angles, current += (target - current) x 0.2 x ticks, snapping when
  the difference is under 0.01. `ticks` (world +0x18) = 15 / frames per second, smoothed 0.75 old + 0.25 new every 3
  frames (`initFrameTimers` 0x4535d0 sets 15; `updateDeltaTime`). That is about **3.0 per second** toward the target
  (time constant about 1/3 s), independent of frame rate. No easing in menu mode (world +0xd6). The targets are
  cleared to 0 after each step, so a head with nothing to look at eases back.

## 6. SkipAnim (0x540f1e)
- **H** anim +0x54 is a 3-bit hold mask, one bit per body slot (lower 1, upper 2, left arm 4). `update` 0x46c860 does
  not advance a held slot's time.
- **H** At 0x540f1e the controller, after starting a new group in a slot with an immediate play type (not 0, not 8),
  holds that slot for the frame, so a new group is not advanced on the frame it starts.
- **H** The script SkipAnim (0x507252) sets 0xffff (all held) on the reference. `proceduralAnimation` runs its aim and
  head code only when the mask is 0xffff and then clears it, and `update` ends by setting 0xffff for any reference
  with a mobile. So SkipAnim holds for one frame: a script has to call it every frame.

## Still unread
- Where the ranged aim angle (anim +0x1c) is set.
- Whether a movement group with no Loop keys gets default times.

## What to change in the app, ranked
1. Weapon rate: play weapon-group attacks at the weapon's Speed (hand to hand and casting at 1).
2. Head tracking: replace the 0.2 s ease with 3 per second toward the target.
3. Scale of 0.7 to 1.0 for a walking actor within 512 units of where it is going.
4. Idle rolls per frame, not per step, if the Preview's step is coarser.
5. Reference speed from the root travel between Loop Start and Loop Stop, XY only.
