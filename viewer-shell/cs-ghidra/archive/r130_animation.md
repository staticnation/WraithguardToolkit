# r130: animation functions against Play

Game addresses are in the unpatched Morrowind.Original.exe. H = read in the code, M = inferred. Nothing was run. App lines are in `viewer-shell/ui/src/`.

## 1. A dead face keeps one look; in Play the dead go on blinking (0x470700, from 0x523aa0)

- H. The death routine, run when the death animation has ended, rolls r = rand % 100 and sets the head's morph clock once, with f = r / 100:
  - r odd: Talk Stop - f x Talk Start;
  - r even: Blink Stop - f x Blink Start.
- H (data). 148 of the 150 heads in `Morrowind.bsa` whose keys were read have Talk 0 to 1.333 and Blink 1.4 to 2.0 (two Argonian ones Talk Stop 1.267). So half of the dead get 1.333, the end of the talk morph, whatever the roll; the other half a time between 0.63 and 2.0: part of the talk morph, or part of a blink.
- H. The same routine takes the actor out of the mobile manager (unless it falls or jumps), and the blink clock (`animateLipsync` 0x470780) runs only inside the animation update. M: so the face stays so. Until the death animation ends the blink goes on.
- Not read: the face of a body loaded from a save, or placed dead.
- Wraithguard: `WgBlink.time` (`18_cellpreview.js:3151`) asks only the voice's level; it never asks whether the actor is dead. A corpse blinks every 2 to 5 seconds.
- Recommendation: `WgBlink.time` asks whether the actor (`b.key`) is dead: at the end of the death group, one roll kept on the clock (`b.dead`), the formula above, and no blink after that. A body placed dead or loaded: hold the open eye (M).

## 1b. No stock head's face keys are found (0x4704b0)

- H. Every stock head checked (150 of 150) writes its keys with a colon: `Talk: Start`. `face_marks` (`viewer-shell/gardenfell/crates/gardenfell-nif/src/nif.rs:687`) wants `talk start`, so all four times stay unknown. r92 §4 found this; it was never put in OPEN.md and the code still has it.
- What follows in `WgBlink.time`: no voice moves the mouth, and a blink runs over the controller's whole range, 0 to 2.0 in the head looked at, so through the talk morph (M: the mouth opens at each blink).
- Recommendation: look for the four texts with the colon anywhere in a key; the form without it may stay. The test in `preview.rs:749` uses the wrong form too. The rest of this section's times need this first.

## 2. Who follows the player does not ease its legs (0x540a90)

- H. A follower's animation rate is eased toward its leader's within 600 units when the leader's is lower. The leader is the package's target, the player too: its rate is read from its own animation.
- Wraithguard: `followRate` is right, but `leadOf` (`77_wg_ai.js:1496`) gives nothing for the player, "no body in the Preview". Play has a body with a rate (`95_wg_play_body.js:248`).
- Recommendation: let `leadOf` take the shown body's rate in Play. The legs only; the pace is not changed by it.

## 3. A werewolf's run is not played faster

- H. With the Running flag, as a werewolf and with no weapon drawn, the speed that sets the animation rate is x fWereWolfRunMult (1.5). The movement itself is not.
- Wraithguard: `gameRate` has `werewolfRun`, but no caller passes it (`95_wg_play_body.js:248`, `92_wg_combat.js:622`, `77_wg_ai.js:1371`).
- Recommendation: pass it from the body when the player is a werewolf.

## 4. Things out of reach stand still (0x4e6e20), low

- H. An animated thing that is not an actor, and without one mark set on it (bit 4 of a flag word; M: seen in the last frame), is not advanced when it is further from the camera than the far distance. It goes on from where it was, so doors or banners far away do not keep the clock.
- Wraithguard runs every clip on one clock. Nothing to do; noted.

## What agrees

H: the rates, their clamp, the 0.75 sideways, the turns at 1 (`gameRate`); the near-target scale (0x53ec70, `walkScale`); the weapon's Speed (0x556580, `weaponRate`); the mouth's level held to 0..1 with -1 let through (0x4706a0); the first-person body's turn, 0.75 of the pitch, 1 in an attack and back over two seconds (0x5684e0, `follow`); the first person's `.1st` chest and hands, with the arms and the shield as they are (0x473cb0, `npc.rs`); a light with no mesh gets an empty node (0x4d2440).

## Ranked

1. **H** `gardenfell-nif/src/nif.rs:687` `face_marks`: the colon form of the face keys is not read, so no mouth moves and blinks run through the talk morph.
2. **H** `18_cellpreview.js:3151` `WgBlink.time`: corpses blink; the game sets the face once at death.
3. **H** `77_wg_ai.js:1496` `leadOf`: a follower of the player does not ease its legs.
4. **H**, low: `95_wg_play_body.js:248` a werewolf's run lacks the x 1.5 rate.
