# r88: AI and combat leftovers: race weight and pace, mobile flag bits 1 and 3, the swim knockout, broken gear, arrows (game, read 2026-12-29)

H = read in the code, M = inferred. Read only: nothing in the Ghidra project or in the app was changed, and nothing was run in the game or in Play.

Program: `/CS-Ghidra/Morrowind.Original.exe` (unpatched). App lines are those of commit f41fb39; `.js` files are in `viewer-shell/ui/src`.

## 1. A heavier race does move faster (fix 73's question)

- H. The actor's scene rotation is not a pure rotation: `calculateSceneMatrix` 0x4e8450 multiplies it by race weight (X and Y) and race height (Z) for every NPC, the player's third-person body too.
- H. `syncRotation` 0x53eeb0 copies that scaled matrix into the animation controller each frame, and `getRotation` (0x53f100, the player's 0x543a40) hands it to the step code `movementPhysics` 0x53e270. The step is
  that matrix's forward and side vectors x speed x frame time, or, when the root motion is used, the clip's own delta turned by the scene node's rotation (0x470400), which holds the same scale.
- So **every pace of an NPC and of the player is multiplied by its race's weight**: walk, run, sneak, swim and fly, forward, back and sideways. The walk formula 0x526f70 has no race term.
- H. Back and side steps are x 0.75 (side vectors scaled before the two are added), which settles the strafe factor.
- H. The camera is freed of the scale (0x5438f0 multiplies by 1 / weight and 1 / height).
- H. Correction: 0x524033, named until now as "the actor's scene scale", sizes a water ripple (`WaterController::createRipple` 0x51c1e0).
- M. Fix 73 divides the walk only, so run, sneak and swim lose the factor with it (they are made from the walk) and flying (0x5271f0) keeps it.

## 2. Mobile flag bits 1 and 3

- H. **Bit 1: ran into a static this frame.** Set for a non-player by the walking, falling, flying and swimming collision tests (0x54f983, 0x550025, 0x550503, 0x5509e3), cleared at the start of each `resolveCollisions` 0x525230.
  With it set `canReachPosition` 0x528630 answers no.
- H. **Bit 3: moving.** Set by `updateInstantVelocity` 0x55ea90, and by `setInstantVelocity` 0x55eba0 when the velocity that results is not zero (cleared when it is). So a moving actor tests each frame whether it is still active.
- Held by a script's animation (r86 §1): nothing found zeroes the velocity at that moment, and nothing found clears bit 28 at death. Both stay open.

## 3. AI packages and targets

- H. Package vtable slots 1 to 3 are Simulate, Movement and Initialize: Wander 0x5340f0, 0x5333b0, 0x533750; Travel 0x5349b0, 0x534740, 0x534330; Escort 0x535330, 0x534b40, 0x534da0; Follow 0x536030, 0x535b30, 0x5357f0;
  Activate 0x536480, 0x5331b0 (the base one), 0x5362b0.
- H. The target setter 0x534d70 is Escort's, 0x535730 is Follow's (0x564a13 and 0x564a22 choose by package type; the Command effect uses Follow's).
- H. 0x561a20 clears the movement request bits (`cancelActorMovement`). 0x52fa00 is `beginPursuingTarget`: it keeps the place and facing from before the fight, then paths to the target and goes to behavior state 5. A
  target that is dead, disabled, inactive, invisible or at Chameleon 75 or more is not pursued: the path is dropped.

## 4. An NPC with no NPDT

- H. The constructor 0x4d5a00 gives disposition **50**, level 1, Hello 30, Fight 30, Flee 30, Alarm 0. So 50 is the game's own default too.

## 5. The swim knockout

- H. Out of fatigue while swimming: behavior state 0x0e, and the greeting's short +0x36c is set to iGreetDuration (3) as a clock. The AI tick counts it down in seconds (the greeting timer).
- H. In that state (`aiCorpseFloatUp`, holding 0x52e8ce) the body **rises at 25 units a second**, on top of nothing else. It leaves the state once the 3 seconds are over and it moved under 0.001 in the frame
  (at the surface, or under a ceiling). The same routine floats the dead up, without the wait.

## 6. Gear

- H. A broken weapon, shield or armor piece **stays in the inventory**: 0x496710 frees only the worn entry. The flag it is called with deletes that entry, not the item.
- H. Armor wears by trunc(damage stopped) and a shield by trunc(damage), with no minimum of 1; a weapon by at least 1.
- H. Armor's wear flag is the low byte of the attacker's address (0x556ab3-0x556ac6). An attacker whose address ends in 00 never wears its victim's armor, for as long as it is loaded. M: with 8-byte allocation about 1 in 32,
  not 1 in 256.
- H. The in-force test 0x52d0e0 is called on the caster (all three calls), on spells only.
- The harmful byte +0x10 of an active effect was already settled by r48_harmful §1 (the Harmful flag, 0x10).

## 7. Arrows

- H. Start: the nocked arrow's world position; when that is the zero vector, 0.9 of the height up and 0.7 of the width along the aim.
- H. **Beyond max(4912, the view distance) from the player the arrow is removed**, not hidden: it leaves the simulation, and the same update marks it expired (0x573300). No other lifetime.
- H. Gravity: the vertical velocity loses 22.5 x frame seconds each frame, and the velocity is in units per second, so 22.5 units / s^2.
- H. Reach of any bow, crossbow or thrown weapon: max(fProjectileMaxSpeed, 1000) x the readied ammunition's speed.
- H. After a hit the flags of `HitOnMe` and `HitAttemptOnMe` are set: the victim's script data keeps one entry per object asked about. A hit answers an entry asked for with bit 4 (sets 0x10, clears 0x20); a miss
  one asked for with bit 8 (sets 0x20). It is done for the arrow and, on a hit, for the weapon. M on which function owns which bit.
- H. At the end of Follow Stop the next arrow is nocked when any is left (0x5415f0).

## 8. Still open

Flee's endings in play; KnockOut's keys (animation data); a creature with a weapon entry; the doubled thrown damage; the mode 6 and 8 repeats.

## Code changes, ranked

1. H. `92_wg_combat.js:1369`: end an arrow when it is over max(4912, `viewDistance()`) from the player, not after 32768 units flown.
2. H. `77_wg_ai.js:318`: the fly pace of an NPC x its race weight (M: also with fix 73 on).
3. H. Swim knockout: the body rises 25 units a second until it stops, for at least 3 seconds. No such rule was found in `92_wg_combat.js` or `77_wg_ai.js`.
4. Comment only: `77_wg_ai.js:285-291` can say the factor is read (this note), not the patch's word. The code at line 314 is right.
