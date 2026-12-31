# The player: movement, cameras, skills and character creation

This file covers the player as the game runs it: the per-frame player controller and its keys, the movement flags,
walk, run, swim and fly speeds, the jump, gravity, the fall and fall damage, ground contact, the first- and third-person
cameras, skill experience and skill increases, the level-up, rest and wait, powers once a day, character creation (the
chargen scripts, the menus, the numbers and the class quiz) and the start of a new game.
Each fact ends with [status; sources]. Status: settled (read in the program, high confidence), corrected (a later
round overturned an earlier claim; the fact given is the current one), open (not settled: medium or low confidence,
inferred, or unread). A source like r58_open §7 is section 7 of archive/r58_open.md. Programs: the game means
/Morrowind.Original.exe (unpatched) unless /Morrowind.exe (the Code Patch build) is named; the CS is /TES Construction
Set.exe. Open questions are gathered in OPEN.md.

## 1. Flags and fields the player code uses

### 1.1 The actor's movement word (actor +8)
- Bit 0 (0x1) forward, bit 1 (0x2) back, bit 2 (0x4) slide left, bit 3 (0x8) slide right; 0x10 / 0x20 turn flags (turn
  animations); bit 8 (0x100) walk; bit 9 (0x200) run; bit 10 (0x400) sneak; bit 11 (0x800) swimming; bit 12 (0x1000)
  jumping / airborne; bit 13 (0x2000) flying (Levitate); bit 14 (0x4000) falling; bit 15 (0x8000) tested with the actor's
  velocity by the jump. [settled; r45_magic §4, r45_magic §5.2, r16 §5a, r47_review (bits 11 and 13 confirmed by MWSE)]
- 0x1000 is set by a jump, together with 0x4000 (0x562000); 0x4000 alone is a fall (0x561ee0); 0x8000 is sliding down a slope
  (0x561f50). [settled; r123 §4]
- Actor flag word (+0x10): bit 2 active (the tick returns early when clear), bits 4 and 5 the gravity pair tested by the
  physics update, bit 10 werewolf, bit 18 Stunted Magicka. [settled; r28 §3, r45_magic §5.1, r52_rest_level §3, r47_review]
- Effect magnitudes read by movement code: Water Breathing +0x324, Water Walking +0x328, Swift Swim +0x32c, Jump +0x330,
  Levitate +0x334. [settled; r16 §5a, r16 §5b, r45_magic §5.1, r45_magic §5.4]
- Encumbrance: the burden statistic at actor +0x2cc (`StatGetCurrentOverMax` gives burden / capacity). [settled; r45_magic §5.1, r52_rest_level §0]
- Actor state byte +0xdd: 0x12 / 0x13 knocked down / out (the player code bails out), 0xe the fall knockdown, 8/9 weapon
  and 0xc/0xd spell stance animations. [settled; r45_magic §4, r45_magic §5.3]

### 1.2 The player object's switches (MobilePlayer)
- Bytes in the player object: +0x5b0 controls disabled (nothing in the movement part of the controller runs; the Rest key
  is refused too), +0x5b1 jumping disabled, +0x5b2 looking disabled, +0x5b5 weapon stance disabled, +0x5b6 magic stance
  disabled, +0x5b7 always-run, +0x5b8 auto-run, +0x5bd weapon drawn, +0x5be spell stance. [settled; r45_magic §4, r52_rest_level §2.1]
- The DisablePlayer* script commands write them (0x50fa50 to 0x50fb10): controls, jumping, looking, +0x5b3 view switch, +0x5b4 vanity, fighting, magic. [settled; r90_magic_and_player §2]
- More MobilePlayer fields (MWSE layout): +0x56c eight ints, skill increases per attribute since the last level;
  +0x58c three ints, skill increases per specialization (combat, magic, stealth); +0x5b9 sleeping; +0x5bb waiting; +0x5d8
  the position where the rest started; +0x5e8 level progress; +0x5ec rest hours remaining; +0x5f4 27 floats, skill
  experience; +0x614 the skill counter the controller adds Athletics use to; +0x688 the vanity idle timer. A skill's
  statistic is 16 bytes: base, current and so on, then +0xc the skill's type for this character (major, minor, misc).
  [open (M) for the MWSE layout, settled for +0x5f4, +0x614, +0x688; r52_rest_level §1, r52_rest_level §4.2, r45_magic §4]

Sources: [r16](archive/r16.md), [r28](archive/r28.md), [r39_backlog](archive/r39_backlog.md), [r45_magic](archive/r45_magic.md), [r47_review](archive/r47_review.md), [r52_rest_level](archive/r52_rest_level.md)

## 2. The player controller (0x568910, `GUESS_UpdatePlayerControls` / `playerGameInputHandler`)

### 2.1 Inputs
- 0x568910 is the per-frame control update of the player actor (its argument is the actor). It does not hold the jump,
  swim or fall physics. Input queries go through `FUN_00406f40(input, action, mode)`, mode 1 = held, 2 = pressed this
  frame, 3 = released; `FUN_00406780` reads analog axes. [settled; r45_magic §4]
- The action indices are the control-name table at 0x775768: 0 Forward, 1 Back, 2 SlideLeft, 3 SlideRight, 4 Use,
  5 Activate, 6 Ready Item (weapon), 7 Ready Magic, 8 Crouch/Sneak, 9 Run, 10 Always Run, 11 Auto Run, 12 Jump,
  13/14 Next/Prev Weapon, 15/16 Next/Prev Spell, 17 Toggle POV, 18 Menu Mode, 19 Journal, 20 Rest, 21 Quick Menu,
  22-31 Quick1-10, 32 QuickSave, 33 QuickLoad. [settled; r45_magic §4]

### 2.2 Order of work each frame
1. Bail out if the actor is knocked down or out (state 0x12 / 0x13); the movement part stops while +0x5b0 is set. [settled; r45_magic §4]
2. Joystick: axis 2 (Y) other than 0 presses Forward or Back, axis 1 (X) Slide Left or Right (with `Joystick X Turns`, `[General]`, 1 without a line and on only at 1, it
   turns the player, and so do the Slide keys). The speed scale is the axis pushed farther x 0.02, capped at 1, so half way
   is the whole pace; an axis above 98 presses Run. The look adds a fifth of the axes the INI names (`Joystick Look
   Left/Right` 3, `Joystick Look Up/Down` 6) as mouse counts each frame, with no frame time. An axis runs -100 to 100 with
   a tenth of it dead (`gamepadEnumCallback` 0x407010). The joystick is on when `Morrowind.ini` `[General] Use Joystick` is
   not 0 (default 0; `InputController` 0x4061e0, the Controls menu's switch 0x5bce70) and DirectInput finds one: +0x18f0 is
   the count of pads. [settled; Play 2026-12-28 over r45_magic §4 (M)] Button N is DirectInput's own, 0 to 31 (0x4067f0); a code of 0x20 or more is a
   direction of the hat in steps of 45 degrees, a diagonal counting for both neighbors (0x406dc0). [settled; r73_reading_list §4] The code is 0x20 + angle / 45 clockwise from up; its high 16 bits name the hat; `Use Joystick` 0 finds no pad. [settled; r115 §4]
   Axis numbers: 1 X, 2 Y, 3 Z, 4 Rx, 5 Ry, 6 Rz. With X Turns, X turns at the look's fifth and no longer counts for the
   pace or Run; the Slide keys turn by frame time x (+0xe8) x 50000 counts, with no joystick needed. [settled; r122 §1]
3. Run state: action 10 (pressed) toggles the always-run byte +0x5b7; action 9 (held) inverts it while held (always-run on
   + Run = walk; off + Run = run). When any direction bit is set and the actor is not flying, walk 0x100 (not running) or
   run 0x200 (running) is OR'd into the movement word. Always Run starts from `Morrowind.ini` `[General] Always Run`, 0
   when missing (0x565eab). [settled; r45_magic §4, r39_down Addendum]
   - Running is therefore set while a movement key is held and the player is not flying (a jump counts), and cleared by
     sneaking on the ground. [settled; r54_play_skills §1]
4. Auto-run: action 11 (pressed) toggles +0x5b8; while on and no direction key is down it injects Forward each frame;
   any direction key (0-3 held or pressed) cancels it. [settled; r45_magic §4]
5. Sneak: action 8 held (not a toggle), when not swimming (0x800) or flying (0x2000) and the actor can act: sets walk
   0x100 + sneak 0x400 and clears run 0x200. The walk speed is then x fSneakSpeedMultiplier (0.5). [settled; r45_magic §4]
6. Weapon / spell stance: actions 6 / 7 (pressed; blocked by +0x5b5 / +0x5b6, a dead, knocked or forbidden actor, and a
   werewolf with the message sWerewolfRefusal) toggle +0x5bd (weapon drawn) and +0x5be (spell stance), each clearing the
   other; the draw / sheathe animations follow the state byte +0xdd (8/9 weapon, 0xc/0xd spell) when idle. Next/Prev
   Weapon and Spell (13-16) call 0x56c090, 0x56c2a0, 0x56c4e0, 0x56c690 (refused for a werewolf). Quick keys (22-31) run
   only once `CharGenState` is -1: each calls 0x6085c0(index), or is queued in a 4-slot buffer at 0x7d5598 while the
   player is mid-swing, knocked down or out, or paralyzed; the frame it is free all of them run (0x608b30).
   [corrected; Play 2026-12-28 over r45_magic §4 (which took the global for an input mode byte)] See 2.4.
7. Move direction: actions 0-3 (pressed or held) set the movement bits 1, 2, 4, 8. For forward / back (and slide) the
   attack type +0xe0 (combat 5.1: 1 slash, 2 chop, 3 thrust) is set to thrust, and a slide key then moves it 3 -> 2 or
   0 -> 1: forward or back thrusts, a side slashes, both together chop, none chops. Not with Use Best Attack on, nor during
   an attack. The direction bits are set while airborne too. [settled; r45_magic §4, r53_review "Slow Fall and air
   control", Play 2026-12-28]
8. Look: see 2.3. [settled; r45_magic §4]
9. Jump: action 12 (pressed), when none of bits 13, 12, 11, 10 (flying, airborne, swimming, sneaking) is set, +0x5b1 is
   clear and controls are enabled, sets the jump request (controller +0x9c = 1); `IntegrateActorMovement` 0x53e270 turns
   it into `StartActorJump` 0x541ca0 (section 4). Sneaking blocks jumping outright. [settled; r45_magic §4]
10. Use: in the weapon stance a press starts the swing (BeginAttackSwing), holding winds up, release releases
    (ReleaseAttack); a ranged weapon needs usable ammo. In the spell stance it creates the active spell and starts the
    cast animation. With a lockpick / probe equipped it runs the lock / trap test (tags LOCK / PROB) on the looked-at
    reference, wearing the tool and possibly raising the alarm (NPCs within the alarm radius). [settled; r45_magic §4]
11. Camera: Toggle POV (17) pressed only counts as activity here; the camera object and PCForce1stPerson / 3rdPerson live
    elsewhere (section 7). The vanity idle timer +0x688 adds the frame time while nothing is pressed and at fVanityDelay
    (30 s) calls 0x542530(controller, 1) (the orbiting camera); any input calls 0x542530(controller, 0). [settled; r45_magic §4] Input is: a move direction, the mouse or a look axis
    moved, Always Run, Run held (not flying), a Next / Prev key that acted, Ready Weapon or Magic, Sneak, Jump, Toggle POV,
    Use with a weapon or magic ready, controls off, vanity disabled. The wheel, Activate, the quick keys and the menus' keys
    are not. [settled; Play 2026-12-28]
12. Athletics use (skill 8): while the run flag 0x200 is set, the skill's first use value x frame time is added to the
    skill counter (+0x614); while swimming (0x800) with a move bit set, the second use value x frame time. [settled; r45_magic §4, r54_play_skills §1]
- The unpatched game has no other jump logic, no dodge, roll or step; the only view toggle is the POV key. [settled; r45_magic §4]

### 2.3 Looking and mouse sensitivity
- Yaw delta = (mouse x + key turn) x the sensitivity at world +0xec; pitch = (mouse y + key look) x the sensitivity at
  world +0xe8, negated when invert-Y (0x7d16dd) is set. While Toggle POV (17) is held the body does not turn (free look)
  and pitch goes to the camera / head. A turn of more than 0.096 per frame sets the turn flags 0x10 / 0x20. Disabled
  while +0x5b2 is set. [settled; r45_magic §4]
- Units: +0xec is the registry's "Horizontal Sensitivity", +0xe8 its "Mouse Sensitivity"; both start at 0.002
  (constructor 0x40dcbc; a horizontal 0 from the registry becomes 0.002, 0x428e68). The controller takes the DirectInput
  counts as they are (0x406a50) and turns by radians = counts x sensitivity, with no frame time on the mouse path; the
  turn keys add counts of frame time x vertical sensitivity x 50000. [settled; r52_misc §10]
- App (as of r52_misc): `95_wg_play.js` mouse look uses two rates, vertical from "Mouse Sensitivity". [r52_misc §10]

### 2.4 Best attack, the cycle keys and the quick keys
- Use Best Attack (world +0xe2; `chooseBestAttackDirection` 0x56b630, asked at the press of Use): the weapon's kind with
  the highest least + most damage, by a small sort of slash, thrust, chop (all equal: slash). Bare hands: rand % 99 below 33
  slash, below 66 chop, else thrust. A bow, crossbow or thrown weapon is left alone. [settled; Play 2026-12-28]
- Next / Prev Weapon (0x56c090, 0x56c2a0) walk the list of the player's weapon stacks in the order they were added
  (0x7d3b30; `addItem` 0x498780 puts a new stack at the end), WEAP records only (no arrows, bolts, lockpicks or probes;
  thrown ones count), the copy in the best condition, one with a condition under 2 passed over, wrapping round; none in hand:
  the first or the last. The weapon is put on the character (as with the mouse), the stance unchanged. From a lockpick in
  hand Next begins at the second. [settled; Play 2026-12-28]
- Next / Prev Spell (0x56c4e0, 0x56c690) walk the magic menu's powers, spells and enchanted items as one ring; with none
  chosen both take the first. Chosen only, not readied. [settled; Play 2026-12-28]
- A quick key (`game_quickSlotActivate` 0x6085c0): the tenth is bare hands for good (the weapon off, the weapon stance on).
  An item: worn already, it only draws the weapon if that is what it is; not carried, the player is told (`sQuickMenu5` and
  the name); else it is equipped or used as from the inventory (a book or scroll opens, a potion is drunk), and a weapon in
  hand then drawn. Magic: chosen in the magic menu and the spell stance taken; an item no longer carried is told, a spell no
  longer known does nothing. An empty slot does nothing. A book pressed while knocked down waits like the rest.
  [settled; Play 2026-12-28]
- The quick keys window (`ui_buildQuickMenu2` 0x6067b0): `sQuickMenuTitle`, `sQuickMenuInstruc`, two rows of five 60 x 60
  slots, the tenth with the Hand-to-hand icon and no click; a click on a slot asks `sQuickMenu1` with the buttons
  `sQuickMenu2` to `sQuickMenu4` and `sCancel` (0x6076c0). [settled; Play 2026-12-28]

Sources: [r73_reading_list](archive/r73_reading_list.md), [r39_down](archive/r39_down.md), [r45_magic](archive/r45_magic.md), [r52_misc](archive/r52_misc.md), [r53_review](archive/r53_review.md), [r54_play_skills](archive/r54_play_skills.md)

## 3. Speeds and the movement integrator

### 3.1 Speeds (0x526f70 walk, no Ghidra function; 0x527050 `ComputeRunSpeed`; 0x527130 `ComputeSwimRunSpeed`; 0x5271f0 `ComputeFlySpeed`; 0x53e1a0 `ComputeActorMoveSpeed`)
- Walk = (fMinWalkSpeed 150 + (fMaxWalkSpeed 300 - fMinWalkSpeed) x Speed/100) x (1 - fEncumberedMoveEffect 0.75 x
  burden/capacity), x fSneakSpeedMultiplier 0.5 with the sneak bit, floor 0. [settled; r45_magic §5.1]
- Run = Walk x (fBaseRunMultiplier 1.5 + fAthleticsRunBonus 1.5 x Athletics/100) (skill 8 through the fortify-aware vfunc). [settled; r45_magic §5.1]
- Swim walk / run: both (fSwimRunBase 0.5 + fSwimRunAthleticsMult 0.1 x Athletics/100) (0x5270b0, 0x527130), times the walk
  or run speed, times (1 + Swift Swim magnitude/100) (+0x32c). fSwimWalkBase and fSwimWalkAthleticsMult are read by
  nothing. [corrected; r69_open_rows §7, r9 over r45_magic §5.1 (the Walk pair for the walk)]
- Fly (Levitate): fraction = Speed/100 + Levitate magnitude/100 (+0x334); speed = (1 - fEncumberedMoveEffect x
  burden/capacity) x (fMinFlySpeed 5 + (fMaxFlySpeed 300 - 5) x fraction). The fly bit 0x2000 selects it. [settled; r45_magic §5.1, r16 §5b]
- Choice by flags: flying 0x2000 first, then swimming 0x800 (run or walk variant), then run 0x200, then walk 0x100;
  none = 0. [settled; r45_magic §5.1]
- Encumbrance: when the burden's current value is above the capacity the speed is 0 (the player gets sNotifyMessage59,
  568, and a pending jump is cancelled). A hard stop strictly above capacity; at or below it the 0.75 effect applies.
  Burden (7) and Feather (8) change that current value, so Burden past capacity roots the player. [settled; r45_magic §5.1]
- Werewolf (+0x10 bit 10) running: speed x fWereWolfRunMult (1.5) and a looping sound. fWereWolfAcrobatics (0x4e2, 150)
  exists for werewolf jumping (not modelled here). [settled; r45_magic §5.1, r16 §5b]
- A script's walk slow-down also slows the movement: `movementPhysics` 0x53e270 multiplies the speed by the scale at
  controller +0x34. [settled; r53_review "Walk slow-down"]

### 3.2 Direction and backward movement (`IntegrateActorMovement` / `movementPhysics` 0x53e270)
- The actor's 3x3 basis is copied out by column: column 0 (side axis) x speed x 0.75 (constant 0x746920 = 0.75), column 1
  (facing) x speed x 1.0, the up component x 0.35. Forward (bit 0) takes the facing vector unscaled; back (bit 1) takes the
  facing vector x 0.75 negated (0x53e6e6-0x53e737); left (bit 2) subtracts and right (bit 3) adds the side vector
  (0x53e77f-0x53e7c8). So backward = 0.75 of forward and strafe = 0.75; both literals in code, not GMSTs. The result is x
  the frame time (Game +0x2c). [corrected; r39_backlog §S1 over r16 §5c (medium, axis mapping inferred, backward
  medium-low) and r45_magic §5.1 (which vector is which unresolved)]
- On ordinary ground forward and side parts are summed without re-normalising (the unit-vector rescale at 0x53e92a+ is
  only the swim / flying / near-water branch), so forward + strafe is 1.25 long. [settled; r39_backlog §S1]
- App (as of r39_backlog): `06_gl.js` applies strafe only when neither W nor S is held and normalises the diagonal;
  `71_wg_walk.js` has strafe 0.75 but no backward factor (backward at 1.0). [r39_backlog §S1, r16 §5c]

### 3.3 Air control
- While airborne (bit 12 or 14), the held keys' move, scaled by min(1, fJumpMoveBase (0x3c5, 0.5) + fJumpMoveMult (0x3c6,
  0.5) x Acrobatics (skill 0x14) x 0.01 (constant 0x746608)), is added to the kept momentum (0x53e7cc-0x53e85e). The keys
  cannot brake or turn the momentum itself. [corrected; r53_review "Slow Fall and air control" over r39_backlog §S1 and
  r45_magic §5.1, which had the horizontal result itself scaled]
- App (as of r53_review): `06_gl.js` `_walkStep` keeps momentum and adds the scaled move. [r53_review]

### 3.4 Ash storms
- Ash-storm wind (fStromWindSpeed 0.7, fStromWalkMult 0.2) changes the walking speed (0x53e270): when moving outdoors in
  wind over the first and not submerged, speed x (1 + fStromWalkMult x the dot of the way and the wind's). One standing at the surface of water drifts
  with the wind (10 units a second x wind / fStromWindSpeed), and one moving there gets the factor in any wind [settled; r87_storm_breath_witnesses §4]. [corrected; r74_todo_guesses §4 over r45_magic §5.1 (bends the vector, M)]
- App (as of r74): `77_wg_ai.js` `stormWalk` scales the NPCs' (`73_wg_scripts.js` `go`, `byControls`) and the player's
  (`06_gl.js` `_walkStep`) move by it, the ways taken as unit ones and the swim test as submerged; the drift is not coded
  (TODO.md "Storm walk"). [r74_todo_guesses §4]

Sources: [r74_todo_guesses](archive/r74_todo_guesses.md), [r16](archive/r16.md), [r39_backlog](archive/r39_backlog.md), [r45_magic](archive/r45_magic.md), [r53_review](archive/r53_review.md),
[r69_open_rows](archive/r69_open_rows.md)

## 4. The jump (`StartActorJump` / `jumpActor` 0x541ca0)

### 4.1 Preconditions
- The world's "player may move / jump-enabled" byte (Game +0xd8) set; the actor can act (FUN_00527580); not state 0x12 /
  0x13; not flying (0x2000), airborne (0x1000), swimming (0x800) or bit 0x4000; and bit 15 clear or the actor's
  horizontal speed near 0 (0.01). The controller also refuses while sneaking (2.2 step 9). [settled; r16 §5a, r45_magic §5.2]

### 4.2 The launch height term
With A = Acrobatics (skill 20 = 0x14, current value through the fortify / drain-aware vfunc, not capped):
- v0 = fJumpAcrobaticsBase (0x3c0, 128) + (min(A, 50)/15)^fJumpAcroMultiplier (0x3c1, 4) + 3 x fJumpAcroMultiplier x
  max(A - 50, 0). At A = 0: 128; A = 50: 251; A = 100: 851. [settled; r16 §5a, r45_magic §5.2]
- v1 = v0 + 64 x the Jump effect magnitude (int at +0x330, shifted by 6). [settled; r16 §5a, r45_magic §5.2]
- v2 = v1 x (fJumpEncumbranceBase (0x3c2, 0.5) + fJumpEncumbranceMultiplier (0x3c3, 1) x (1 - burden/capacity)); with
  zero capacity the second term is the full multiplier. [settled; r16 §5a, r45_magic §5.2]
- Running (0x200): v2 x fJumpRunMultiplier (0x3c4, exe default 1.2). Walking (0x100) adds no factor. [settled; r16 §5a, r45_magic §5.2]
- v3 = v2 x the fatigue term (fFatigueBase - fFatigueMult x (1 - fatigue/max), floor 0). [settled; r16 §5a, r45_magic §5.2]
- App (as of r16): the x term matches term for term in `71_wg_walk.js`; Wraithguard's GMST defaults are OpenMW's
  (fJumpRunMultiplier 1) where the exe's default is 1.2. [r16 §5a]

### 4.3 The launch velocity
- vz = (v3 - G) x 0.3333 (constant 0x74ae1c), G being the gravity z of the physics settings, -627.2 (section 5.1), so
  vz = (v3 + 627.2) / 3 (0x541ee9): +209.07 units/s from the gravity term whatever the Acrobatics. Example: Acrobatics 0,
  unencumbered: v3 = 192, vz = 273.1 standing, 193.1 moving. [corrected; r26 §8, r39_backlog §S2, r46_todo §5, r47_mwse_ida §7
  over r16 §5a (G unread, low) and r45_magic §5.2 (G unresolved, M)]
- Standing: the velocity delta is (0, 0, vz) (0x541f09). Walking or running (bit 8 or 9, tested at 0x541f0d-0x541f1d): the
  direction is the unit vector of the horizontal part (x, y) of the vector at the actor node's +0x74 (the node's own motion,
  not the key direction; zero if shorter than 1e-6); z = vz x 0.707 and horizontal = direction x vz x 0.707 (0x74ae18 =
  0.707). A moving jump is about 29% lower and goes as far sideways; a stationary actor with a walk flag only gets
  0.707 x vz upward. [corrected; r39_backlog §S2 over r16 §5a (0.707 split medium)]
- Then FUN_0055eba0 (instant velocity, zero) and `UpdateConstantVelocity` 0x55e7a0 (add the delta, 0x542007) run.
  [settled; r39_backlog §S2, r39_backlog §S3]
- App (as of r39_backlog): `06_gl.js` and `71_wg_walk.js` already split 0.707 / 0.707 along the move direction. [r39_backlog §S2]

### 4.4 Cost and skill use
- Fatigue lost = fFatigueJumpBase (0x3fb, 3) + fFatigueJumpMult (0x3fc, 10) x (burden / capacity)
  (`fatigueUseJump` / `GUESS_ApplyJumpFatigueCost` 0x527a60); no skill gate, and a jump is not refused for low fatigue.
  [corrected; r52_magic "The jump's cost", r45_magic §5.2 over r16 §5a (not traced)]
- Acrobatics is exercised with its first use value (jump) once the player is airborne from a jump (`resolveCollisions`
  0x525230, call at 0x5259ad); no Athletics use for a jump. [corrected; r52_magic "The jump's cost", r54_play_skills §1
  over r52_rest_level §4.3 (0x5259ad guessed Athletics or Acrobatics, L)]
- Levitate: the jump refuses while flying. [settled; r16 §5b]

Sources: [r16](archive/r16.md), [r26](archive/r26.md), [r39_backlog](archive/r39_backlog.md), [r45_magic](archive/r45_magic.md), [r46_todo](archive/r46_todo.md), [r47_mwse_ida](archive/r47_mwse_ida.md), [r52_magic](archive/r52_magic.md), [r52_rest_level](archive/r52_rest_level.md), [r54_play_skills](archive/r54_play_skills.md)

## 5. Gravity, falling and fall damage

### 5.1 The physics settings object (`MobManager_ctor` 0x563240)
- The object at [0x7c67dc]+0x5c (GameSettingsObjectGlobal / WorldController +0x5c, MWSE's MobManager*). Its fields:
  +0x04, +0x08 = 0 and +0x0c = -627.2 (0xC41CCCCD), the gravity vector (MWSE: MobManager +0x4 vec3 gravity); +0x10 the terminal velocity vector, its z +0x18 =
  -4005.5 (0xC57A5800); +0x20 = 46.0 (float at 0x7b2024), the walkable slope in degrees; +0x1c
  = cos(46 deg) = 0.6947; +0x24 the ProcessManager. [settled; r26 §8, r28 §3, r39_backlog §S3, r47_review, r50_ui §6]
- -627.2 is the float 64.0 at 0x74b160 times -9.8 at 0x74b168, stored once at 0x5632f9; 627.2 = 9.8 x 64, which is also
  OpenMW's value. No GMST, script or other writer changes it (scan by xref and the constructor's own store, not an
  exhaustive instruction search). [settled; r46_todo §5, r26 §8, r47_mwse_ida §7]
- The terminal value is -4005.5, not -4000.0. [corrected; r26 §8, r28 §3, r39_backlog §S3, r47_review over r46_todo §5 ("-4000.0")]
- MWSE names +0x10 `terminalVelocity`; the clamp reads +0x18. If MWSE's field is a vector at +0x10, +0x18 is its z (an
  inference). [open (L); r47_mwse_ida §7, r39_backlog §S3]
- r25 had searched for 0x441c6666 = 627.2, the wrong bit pattern; the float is 0x441CCCCD. [settled; r26 §8]

### 5.2 Per-frame fall
- Each frame `FUN_0055edd0` (actor physics update, called from FUN_005239c0): when the "may move" byte (+0xd8) is set and
  the actor's flag bits 4 and 5 are set, it builds frame time x (settings +4, +8, +0xc) (dt = GameSettingsObjectGlobal
  +0x2c) and passes it to `UpdateConstantVelocity` 0x55e7a0, which adds it to the constant velocity (actor +0x3c..+0x44),
  clamps z at settings +0x18, then sets the velocity on the physics object (0x50e040). So the fall is semi-implicit Euler,
  v += g x dt, then move; only z is clamped. [corrected; r39_backlog §S3, r28 §3 over r46_todo §5 (M: G read only by
  the jump; it had checked 0x53e270 only)]
- The fall speed caps at -4005.5 units/s (about 62.6 m/s at 64 units a metre), reached after 4005.5/627.2 = 6.39 s, about
  12,800 units of fall. [settled; r28 §3]
- 0x55e7a0 also records the apex height (actor +0x22c) when a rising actor would turn downward; the "instant velocity"
  companion (FUN_0055ea90 / FUN_0055eba0, slots +0x48..+0x50) is not affected by gravity. [settled; r28 §3]
- App (as of r28 / r39_backlog): `71_wg_walk.js` GRAVITY 627.2 and TERMINAL_FALL 4005.5 match, and physcore
  `lib.rs` GRAVITY 627.2 (earlier 685.9 and 689.7, fixed after r26); physcore has no speed cap but its longest run
  (`max_seconds` 6.0) ends below the cap. [r26 §8, r28 "Wraithguard", r39_backlog §S3]

### 5.3 Landing and fall damage (`jumpingFalling` 0x5295d0, no Ghidra function; a bool: true on leaving the ground, false on landing)
- Leaving the ground stores the current z in actor +0x22c. [settled; r45_magic §5.3]
- Landing: skipped when swimming or flying, and the world / cell water test excludes water landings. fall = start z - z.
  If fall <= fFallDamageDistanceMin (300): nothing but the reset. [settled; r45_magic §5.3]
- Else d = fall - 300 - 1.5 x A - Jump magnitude, floor 0 (A = Acrobatics, fortify-aware): Acrobatics 100 forgives 150
  units. dmg = (fFallDistanceBase 0 + fFallDistanceMult 0.1 x d) x (fFallAcroBase 0.25 + fFallAcroMult 0.01 x (100 - A));
  above A = 100 the second factor drops under 0.25 and turns negative past 125 (a negative result is not applied).
  The GMSTs read there are indices 0x3d1..0x3d3. [settled; r45_magic §5.3, r46_todo §5]
- If dmg > 0: health damage = dmg x (1 - 0.25 x fatigue term), through `ApplyFinalHealthDamage` 0x557cf0, no armor.
  [settled; r45_magic §5.3]
- Then, unless already down: if A x fatigue term < dmg (the figure before the fatigue factor) the actor is knocked down
  (+0xdd = 0xe); this runs even when the damage was 0. [settled; r45_magic §5.3]
- Player only: Acrobatics' second use value (fall) is exercised for any fall past fFallDamageDistanceMin, even with zero
  damage (call at 0x52985a). Finally +0x22c is set to the most negative float (disarmed). [settled; r45_magic §5.3, r52_magic "The jump's cost", r54_play_skills §1]

### 5.4 Slow Fall (0x45f840, through 0x55e7a0)
- Each frame of a fall (vertical speed below 0): speed = (speed + gravity x dt) x k, k = 1 - magnitude/200, and the
  physics step adds no gravity of its own that frame; while the falling flag is set the horizontal speed is also x k. The
  fall height is reset each frame, so no fall damage at any magnitude. It is a top fall speed, gravity x dt x k / (1 - k),
  frame-rate dependent (60 fps: magnitude 10 about 199 units/s, 100 about 10). At 200 the actor creeps down at one frame's
  gravity; above 200 k is negative and the actor bobs. Slow Fall scales the momentum only. [settled; r52_magic "Slow Fall", r53_review]

Sources: [r26](archive/r26.md), [r28](archive/r28.md), [r39_backlog](archive/r39_backlog.md), [r45_magic](archive/r45_magic.md), [r46_todo](archive/r46_todo.md), [r47_mwse_ida](archive/r47_mwse_ida.md), [r47_review](archive/r47_review.md), [r50_ui](archive/r50_ui.md), [r52_magic](archive/r52_magic.md), [r53_review](archive/r53_review.md), [r54_play_skills](archive/r54_play_skills.md)

## 6. Ground, water, swimming and movement fatigue

### 6.1 Slope and step
- Walkable slope: `FUN_00552290` (the per-frame ground clamp) finds the drop point (`FindDropPoint`), normalises its
  normal and counts the floor as standing ground only when normal . (0, 0, 1) > cos(46 deg) (settings +0x1c); steeper
  floors take the "unsupported" branch (the actor keeps falling / slides). [corrected; r50_ui §6, r47_review over
  r39_backlog §S3 (role of 46 as the slope limit medium)]
- Step height: the float 32.0 at 0x7b1e1c. `MACT_setupCollision` 0x52b9d0 builds an actor's collision as two boxes, one
  of the full height and a body box starting 32 above the feet [corrected; r71_theft_and_stairs §4 over r50_ui §6 ("a lower step box")]; if the body height minus 32 is not positive the game logs
  "Step box height of 0" and drops the collision. The clamp lets an actor step onto a floor up to 2 x 32 = 64 above its
  feet (string 0x7b1b44, "ignoring clamp for object over 2*stepheight above actor's footpoint"), and within 64 (float at
  0x7b1e18) of the floor counts as grounded; farther is airborne and falling begins. [settled; r50_ui §6]
- Contacts with statics while walking (0x54f940): a face under 46 degrees turns the move along it; a steeper one touched by the full box
  alone (under 32) turns it up over the step; one touched by the body box is slid along. None just stops the body.
  [settled; r71_theft_and_stairs §4]
- The floor is the highest of a ray at the middle and, when that is over 2 from the feet, four at the box's corners (0x553180, 0x525ee0), each
  from 32 above the feet; the feet go 2 above it. [settled; r71_theft_and_stairs §4]
- The box is 29.28 across and 28.48 along for people, a creature's own (else its bounding radius); the land is asked under the middle only;
  the slope test is on the winning ray's normal. No floor under the middle is no edge stop; an edge stop needs an object underfoot and a
  drop from floor + 2 over max(64, the box's larger side). [settled; r89_play_guesses §1, §2]
- Walls, doors, actors and land are resolved in one pass, each against the speed the ones before left; on a slope or step the move keeps its
  length; a body still in something afterwards has its move undone (0x561020, 0x522c00). [settled; r93_stuck_actors_and_walls §3]
- App (as of r71): `71_wg_walk.js` `wallIn` / `aiMove` (NPCs) and `06_gl.js` `_wall` (the player) slide along walls, walk faces under 46
  degrees (an overhang facing down is a wall) and step onto what is under 32; actors slide past each other (`77_wg_ai.js` `room`). The floor
  is the middle's, and when that is over 2 from the feet the highest of it and the box's four corners (29.28 by 28.48), turned with the
  heading and scaled, no slope test on a corner (`bodyFloor`, `_bodyFloorAt`; as of r74_todo_guesses §4.1, was: asked always, axis-aligned
  29 out, a steep one left out).
  Guesses: TODO.md "Walls, slopes and steps", "The floor from the body's corners", "Actors sliding past each other". Before, NPCs stopped at
  any face and stood on the middle ray alone (r71_theft_and_stairs §5).
- App (as of r39_backlog): no slope-limit constant in the walk code. [r39_backlog §S3]

### 6.2 Water and swimming
- The swim flag 0x800 is set by the actor update (UpdateActorPerFrame) when the actor is deeper than fSwimHeightScale
  (0.9) x its height in water. While swimming the ground clamp puts the feet at the water level - 2.5. [settled; r45_magic §5.4, r50_ui §6]
- Water Walking (+0x328) lets the actor stand on the surface (the near-water test 0x5293b0 with 64 / 50 unit bands) and
  ends by calling the actor vfunc +0x74(1). Levitate sets the flying flag 0x2000 through vfunc +0x68 / +0x50. [settled; r45_magic §5.4]
- Breath: fHoldBreathTime 20 s, fHoldBreathEndMult 0.5, fSuffocationDamage 3/s, used by the per-frame update, not by the
  effect handler; Water Breathing (+0x324 > 0) turns the timer off. [settled; r45_magic §5.4] `canBreathe` 0x5299f0: no when feet z +
  the actor's height is under the surface of a cell with water, or knocked out with the feet under it (App 5.0.11: in, `71_wg_walk.js` `underWater` with `06_gl.js`'s `feetUnder` [r115 §5]); swimming creatures always can.
  The time is refilled on coming up, runs down by the frame's time (0x5298e0), is emptied by a knockdown, a knockout or no fatigue, and
  below 0 costs fSuffocationDamage a second. The HUD bar shows meanwhile. [settled; r70_open_rows §6] The height is the box's x the race's; the
  damage is taken each frame by its time; the bar is a window of its own (ui_menus_and_video.md 5). fHoldBreathEndMult (0x3cd) is unused [settled; r90_magic_and_player §2].
  [settled; r74_todo_guesses §6]
- App (as of r74): `71_wg_walk.js` `breathe` (the player only) and the bar `95_wg_play.js` `drawBreath`. It tests the feet + 133 x the
  race's height (`headHeight`; 06_gl.js `_walkStep`), sneaking or not, and takes fSuffocationDamage x the frame's time each frame.
  The bar is the window of r74 6.5 (`drawBreath`, `BREATH`). Guesses: TODO.md "Breath under water" (the sound's cadence,
  fHoldBreathEndMult, the window's label color). The game starts Drowning Damage again when it has ended, not once a second. [settled; r87_storm_breath_witnesses §5]

### 6.3 Fatigue spent by moving (read in 0x567cb0, 0x524070, 0x527800, 0x527870, 0x565b80)
- Run (bit 9), each tick: dt x (fFatigueRunBase + fFatigueRunMult x burden/capacity), clamped at 0; the player
  (`simulate` 0x567cb0) and every other actor (0x524070) alike. [settled; r39_down Addendum]
- Swim: both callers test the swim bit (11) first, and the swim routine 0x527870 returns at once when that bit is set
  (0x5278b1), so the four fFatigueSwim* settings do nothing in the unpatched game; swimming with Run costs the run's
  fatigue. [corrected; r39_down Addendum over r39_down §2 (swim cost charged in 0x527870)]
- Sneak (bit 10): charged only in 0x524070 (0x52431f), the non-player tick; sneaking costs the player nothing. [settled; r39_down Addendum, r45_magic §4]
- Jump: 4.4.

Sources: [r74_todo_guesses](archive/r74_todo_guesses.md), [r39_backlog](archive/r39_backlog.md), [r39_down](archive/r39_down.md), [r45_magic](archive/r45_magic.md), [r47_review](archive/r47_review.md), [r50_ui](archive/r50_ui.md), [r71_theft_and_stairs](archive/r71_theft_and_stairs.md),
[r70_open_rows](archive/r70_open_rows.md)

## 7. Cameras

### 7.1 First and third person (`updateCameraMode` 0x542570)
- Both bodies always exist. A switch turns the cull flag (vtable +0x50) of the two scene nodes: to third person the
  normal body shows and the first-person one is culled, back to first person the reverse; nothing is rebuilt. [settled; r62_first_person §6]
- To third person the camera offset becomes y = -180 (180 units behind the pivot); to first person it is zero. No wheel
  zoom in that path. [settled; r52_followups §6, r62_first_person §6]
- Each switch sets the world camera and the shadow camera to 75 degrees (a werewolf's own value in first person) and
  rebuilds their frustums; the arm camera is not touched and keeps its start value. `buildFrustum` 0x404960: the field of
  view is across the width, the height follows the viewport's shape, the near plane is never under 0.1. [settled; r62_first_person §6, r52_followups §6]
- The switch waits while any of three animation state bytes is above 0x7f; dead or dying forces third person. [settled; r62_first_person §6]
- Those bytes are the three body slots' animation groups. 128 and up are the casts, attacks, weapon groups, Shield, PickProbe and the inventory
  poses, so the view does not change during a swing, cast, block, pick or probe. [settled; r81_open_rows §4]
- Drawing and putting away hold it too (the weapon's group plays), and so do the start and the end of the idle camera, which only ask for a change (0x542530). [settled; r103_drops_and_view §5]

### 7.2 The pivot
- The pivot is the player's position plus race height (by sex) x 124 (`setupCameras` 0x566500, the global 0x7d1558),
  worked out once when the player's cameras are made (the race menu's OK sets the cameras up). Sneaking does not lower it:
  `i1stPersonSneakDelta` is taken off in first person only (`updateCameraTransforms` 0x542e60). [settled; r58_open §8, r52_followups §6, r50_play_research §3.2]
- App (as of r58_open): pivots at 116 whatever the race. [r58_open §8]

### 7.3 Collision and turning
- Collision (0x5434f0): rays against objects, and the terrain outdoors; the offset is scaled by the hit fraction (at least
  0.1), then pulled 3 units toward the pivot. [settled; r52_followups §6]
- The offset turns with the look direction (the flat one times the swim or fly tilt; 0x542e60). [settled; r52_followups §6, r90_magic_and_player §2]

### 7.4 Orbit and vanity
- Holding the view key for more than 0.25 s swings the camera round the player (`updateCameraTransforms` 0x542e60; a tap
  changes the view when it is let go, 0x542570). [settled; r58_open §8, Play 2026-12-28]
- Its place, level: (sin a, cos a) x distance from the player, a clockwise from north. The distance starts at 140 in the
  constructor (0x542290) and is kept from one swing to the next; the wheel takes counts / 15 off it (8 a notch), 75 to 500.
  The angle is a global kept too (0 at first), the mouse adding 1/120 radian a count. [settled; Play 2026-12-28]
- Its height: the pivot (race height x 124) plus a lift that starts each time at a quarter of the body's height and takes
  0.25 a mouse count, held between -50 and 100 x race height; it looks at race height x 100. So it stands from 26 under to
  124 over the look point (x race height). Mouse Flip Y does not reach it. [corrected; Play 2026-12-28 over r58_open §8 (the
  same bounds taken as over the look point)]
- Vanity mode (after fVanityDelay idle, 2.2 step 11) is the same camera, the angle growing 0.05 rad/s: clockwise seen from
  above. It goes to the third person and back to the view it came from; Toggle POV ends it and changes the view.
  [settled; r52_followups §6, r45_magic §4, Play 2026-12-28]

Sources: [r45_magic](archive/r45_magic.md), [r50_play_research](archive/r50_play_research.md), [r52_followups](archive/r52_followups.md), [r58_open](archive/r58_open.md), [r62_first_person](archive/r62_first_person.md)

## 8. Skill experience and skill increases

### 8.1 Where the code is
| Address | Name | Role |
|---|---|---|
| 0x56a5d0 | `MobilePlayer::exerciseSkill(skill, amount)` | adds skill experience; 22 callers |
| 0x56a520 | `MobilePlayer::getSkillProgressRequirement(skill)` | experience needed for the next point |
| 0x56bbe0 | `MobilePlayer::progressSkillLevelIfRequirementsMet(skill)` | raises the skill and the level counters |
| 0x629fc0 | `ui_messageOnSkillLevelUp(skill, buffer)` | the "skill increased" message |
| 0x56bdd0 | `postLevelUp` | spends level progress (section 9) |
[settled for the roles and names; r52_rest_level §1]

### 8.2 Experience needed (0x56a520)
- (base skill + 1) x the type setting (fMajorSkillBonus for type 0, fMiscSkillBonus for type 2, else fMinorSkillBonus),
  x fSpecialSkillBonus when the skill's specialization is the class's. The type is the skill statistic's +0xc, not read
  from the class here. [settled; r52_rest_level §4.1]
- The type is set by `setupDataFromNPC` 0x54ccc0 (at 0x54cd1a) from the class. It runs as a character is loaded and as
  character creation's class menu and review are left (0x5a91cd, 0x5fe57b). Vanilla bug: a skill in neither of the class's
  lists keeps the type it had, so one that was major or minor in a class taken EARLIER in character creation still counts
  as such until the game is loaded again (Code Patch fix 195 sets misc first). [corrected; Play 2026-12-28 over
  r52_rest_level §4.1, r40_mcp_a fix 195]

### 8.3 Gaining experience (0x56a5d0)
- Player only; nothing for a werewolf (flag bit 10). Else experience += amount (may be negative, not below 0), then
  0x56bbe0. The experience float is at +0x5f4 + 4 x skill. [settled; r52_rest_level §4.2, r54_play_skills §1]
- The amount per action is the SKIL record's `UDAT` use value. [settled at all 22 calls; r83_open_rows §5, r90_magic_and_player §2] Also:
  putting on an item with a constant enchantment gives Enchant value 1 (0x52cfb9); a bribe that works gives Mercantile Speechcraft's value 1. [settled; r90_magic_and_player §2]

### 8.4 Which action counts which use value
| Action | Skill, use value | Where |
|---|---|---|
| A melee hit whose damage before armor is over 1 | the weapon's skill (none: Hand-to-hand), 0 | `applyPhysicalHit` 0x5568f0 (call 0x556ca8) |
| The same from a projectile | Marksman, 0 | 0x5568f0 |
| A fist that takes fatigue | Hand-to-hand, 0 | `combatWeaponStrike` 0x556f40 (call 0x55771b) |
| The player blocks | Block, 0 | `attackCheckMeleeHit` 0x556810 (call 0x5568be) |
| The player takes a physical hit (damage over 0.001) | the struck piece's weight class (Light, Medium, Heavy Armor), else Unarmored, 0 | `applyAR` 0x54d820 (call 0x54db5a) |
| A jump | Acrobatics, 0 | `resolveCollisions` 0x525230 (call 0x5259ad) |
| Landing from more than fFallDamageDistanceMin | Acrobatics, 1 | `jumpingFalling` 0x5295d0 (call 0x52985a) |
| Running, each second | Athletics, 0 x frame time | `playerGameInputHandler` 0x568910 |
| Swimming while moving, each second | Athletics, 1 x frame time | 0x568910 |
| Sneaking unseen near someone, every fSneakUseDelay seconds | Sneak, 0 | `simulate` 0x567cb0 |
| A lock picked / a trap disarmed | Security, 1 / 0 | `attemptPickProbe` 0x4eb160 (calls 0x4eb387, 0x4eb586) |
| The player's "when used" item cast / an on-strike one | Enchant, 1 / 3 | the spell instance's `process` 0x514380 (calls 0x5154ee, 0x5158e3) |
[corrected; r54_play_skills §1 over r52_rest_level §4.3 (whose "likely use" column put the weapon hit at 0x5568be and
armor-or-Block at 0x556ca8, and left the jump site as Athletics or Acrobatics)]
- The struck armor slot (0x54d820, rand % 100): below 30 cuirass, 40 shield, 50 left pauldron, 60 right, 70 greaves, 80
  helmet, 90 boots, 95 left gauntlet (empty: left bracer), else right gauntlet (empty: right bracer). The roll, the wear
  and the skill use happen for every hit, whether or not the armor takes anything off. [settled; r54_play_skills §1]
- Sneak "unseen" (`getDetectedCount` 0x56f8b0): no actor outside the player's friends has detected the player and at
  least one within fSneakUseDist has tried and failed; the timer runs while sneaking and nobody has. [settled; r54_play_skills §1]
- Call sites whose skill and use value were not read (the calling function is known): 0x52cfb9 in
  `applyEquippedConstantEffectEnchs` (Enchant, L); 0x59d187 is settled in 14;
  0x5a6777 `GameBarterOffer` 0x5a66c0 (Mercantile: a successful offer); 0x5b5971 `UI_showContentsMenu` 0x5b4220 (settled,
  crime_and_stealth.md 4.3); 0x5c4cb6 is settled (items_services_and_lists.md 12); 0x5d1ea8 is
  settled in 15; 0x6003b5, 0x600427, 0x60049c, 0x6004cd in the persuasion menu (Speechcraft: success and failure); 0x60e81c,
  0x60ecb2 in `OnClickRepairOrRecharge` 0x60e260 (Armorer: repair; Enchant: recharge). OpenMW: the Mercantile bribe action
  is listed in the data but never used in vanilla. [open (M/L) for the use; r52_rest_level §4.3]

### 8.5 The increase (0x56bbe0)
- When int(experience) >= int(requirement) and base skill < 100: one point; experience set to 0 (no overflow kept).
  [settled; r52_rest_level §4.4]
- A skill listed twice: the last pair sets its type (0x54ccc0), the first counts at level-up. [settled; r122 §5]
- A class's skills are five pairs (minor, major). Major (second of a pair): level progress + iLevelupMajorMult, the
  governing attribute's counter + iLevelupMajorMultAttribute. Minor (first): iLevelupMinorMult and
  iLevelupMinorMultAttribute. Misc: attribute counter + iLevelupMiscMultAttriubte (sic), no progress. The specialization
  counter (+0x58c) + iLevelupSpecialization. [settled; r52_rest_level §4.4, r52_rest_level §0]
- Then the message, the sound `skillraise` (no owner), the stats pane, and sLevelUpMsg whenever progress >= iLevelupTotal.
  [settled; r52_rest_level §4.4]
- Training (`ui_MenuTraining_onTrain` 0x618190, test at 0x61835f) swaps the two class settings: iLevelupMajorMult for the
  first of a pair (the minor skill) and iLevelupMinorMult for the second (the major); the attribute counter gets the same
  setting (not the ...MultAttribute ones; a misc skill uses iLevelupMiscMultAttriubte). Training adds no specialization
  count and does not reset the skill's experience. With the exe's defaults (2 and 1) a trained minor skill gives 2 and a
  trained major 1; with both 1 (the usual data) nothing shows. Training passes 2 hours as waiting, without the level-up
  test. [settled; r52_rest_level §0, r52_rest_level §3.2]
- Jail (`crimePrisonTime` 0x56a620, `modSkillCapped` 0x401060): a Security or Sneak point of a major or minor skill adds 1
  to level progress and 1 to the attribute count; skills stop at 100; losses undo nothing. [settled; r53_review "Jail and level progress"]
- Skill books (0x4a2700, from activation and from the inventory): base skill +1, held to 100. For the player level progress and the attribute's
  count rise by the class settings swapped as in training (iLevelupMajorMult for a minor skill, iLevelupMinorMult for a major;
  a misc skill iLevelupMiscMultAttriubte, attribute only), at 100 too; no specialization count, and practice is kept. Message
  sBookSkillMessage then sNotifyMessage39; sound `Fx\inter\levelUp.wav`; sLevelUpMsg as usual. Then the book record's skill becomes -1 and the
  record is marked changed, so every copy is spent. [settled; r72_guesses_and_rows §10] It stays so in a save (a real one read). [settled; r124 §5]
- App (as of r72): `95_wg_play_books.js` `point`; the ids read are in Play's save.
- A save stores level progress in one byte (0x566770). [settled; r124 §5]

Sources: [r72_guesses_and_rows](archive/r72_guesses_and_rows.md), [r40_mcp_a](archive/r40_mcp_a.md), [r52_rest_level](archive/r52_rest_level.md), [r53_review](archive/r53_review.md), [r54_play_skills](archive/r54_play_skills.md)

## 9. Level-up

### 9.1 Opening
- After a completed sleep (10.4) or by `EnableLevelupMenu` (opcode 0x1158, case at 0x50b936; 0x5da820 opens it with no
  test, r70_open_rows §10). Built by 0x5d90a0 (MWSE
  `preLevelUp`, called at 0x5da091), shown by 0x5da050, layout at 0x5da181; finish 0x5da818, attribute select 0x5db0fc,
  tooltip 0x5dc407 (labels). [settled; r52_rest_level §1, r52_rest_level §5.1]
- Title sLevelUpMenu1 and the new level; the text is from Morrowind.ini: the section named by sLevelUp, key sLevel + the
  level, else `Default`. Frame 400 wide: picture 384 x 192 (`Textures\levelup\<class>`), the text (width 400, border 10),
  three coins 30 x 20 (`Icons\Tx_goldicon`), attributes in two columns of four, 150 wide, 20 high rows each with its
  multiplier before it, OK at the right. [settled; r52_rest_level §5.1, r58_menus §5]

### 9.2 Choosing (`game_capLevelling` 0x5db2b0, select 0x5da870, finish 0x5da190)
- Eight attributes shown at base value; one at 100 cannot be picked. Coins = min(3, attributes below 100); finishing with
  a shown coin unplaced gives sNotifyMessage36. [settled; r52_rest_level §5.2]
- Bonus from the attribute's counter n (+0x56c): 0 gives 1; 1 to 9 iLevelUp01Mult to iLevelUp09Mult; 10 and up
  iLevelUp10Mult. For attributes 0 to 3 (Strength, Intelligence, Willpower, Agility) the bonus is offered only if base +
  bonus < 100, else the pick gives +1; for 4 to 7 (Speed, Endurance, Personality, Luck) it is always offered and the result
  capped at 100. [settled; r52_rest_level §5.2, r52_rest_level §0]

### 9.3 Applying (`ui_MenuLevelUp_onClickFinish` 0x5da190, `calcDerivedStats` 0x527bc0)
- Each pick raises the attribute's base and current (capped at 100), then recomputes what depends on it: Intelligence:
  magicka base = Intelligence x the magicka multiplier; Strength, Endurance, Agility or Willpower: fatigue base = the sum
  of the four. Both keep the ratio of current to base (nothing refilled or added flat). [settled; r54_play_skills §2]
- Level + 1, then `postLevelUp` 0x56bdd0: only when progress > 9 (a hardcoded test, not iLevelupTotal) the eight attribute
  counters are cleared and iLevelupTotal is subtracted, never below 0. The specialization counters are kept. [settled; r52_rest_level §0, r52_rest_level §5.4, r54_play_skills §2]
- Health: base and current + fLevelUpHealthEndMult x base Endurance (after this level's raise), not rounded, not capped at
  100. [settled; r52_rest_level §5.4, r54_play_skills §2]
- At the end the stats pane updates (call to 0x626220 at 0x5da620, MWSE `levelUp`). [settled; r52_rest_level §1]

### 9.4 The picture (`ui_MenuLevelUp_setLevelUpImage` 0x5dbb00, table 0x7b7b34)
- Its own function, not the class quiz's 0x605390. [corrected; r52_rest_level §0 over r52_rest_level §1 (L: very likely the quiz's routine reused)]
- From the specialization counters (+0x58c): combat, magic and stealth increases as tenths of their total (C, M, S,
  truncated). Start Acrobat; 8 or more: Warrior, Mage, Thief (the first that holds). Then each match replaces what came
  before: C 4 Rogue; C 5 Scout if S 3, else Archer; C 6 Barbarian if S 1, Crusader if S 3, else Knight; C 7 Warrior.
  M 4 Spellsword; M 5 Witchhunter; M 6 Sorcerer if C 2, Healer if the raw combat count is 3, else Battlemage; M 7 Mage.
  S 3 with M 3 Bard; S 5 Monk if the raw magic count is 3, else Pilgrim; S 6 Agent if M 1, Assassin if the raw magic
  count is 3, else Acrobat; S 7 Thief. Nightblade's picture is in the table but no mix reaches it. Healer, Assassin and
  Monk comparing raw counts with 3 is the game's own code (not an OpenMW slip). [settled; r58_menus §5, r52_rest_level §5.3, r52_rest_level §0]

Sources: [r52_rest_level](archive/r52_rest_level.md), [r54_play_skills](archive/r54_play_skills.md), [r58_menus](archive/r58_menus.md),
[r70_open_rows](archive/r70_open_rows.md)

## 10. Rest and wait

### 10.1 Where the code is
| Address | Name | Role |
|---|---|---|
| 0x41ac40-0x41adb6 (call at 0x41adb6 in `RunMainFrame` 0x41aaf0) | `mainLoop` | the Rest key and its checks |
| 0x5097ba, 0x5097dd (0x509583) | script dispatcher | `ShowRestMenu`, plain and from a bed |
| 0x610170 | `ui_showRestWaitMenu(allowRest)` / `ui_MenuRestWait_setRestType` | builds MenuRestWait (frame 0x60fc40) |
| 0x56f810 | `ProcessManager::checkNearbyEnemiesAllowRest` (G7 `checkIfCanRest`) | the enemies test over every simulated actor |
| 0x564fa0 | `AIPlanner::allowsResting` | the per-actor part |
| 0x610420 | `UI_closeRestMenu` | closes the menu |
| 0x610490, 0x610640, 0x6107d0 | `ui_onClickSleep`, `ui_onClickRestUntilHealed`, `ui_onClickWait` | autosave, set sleeping / waiting, hours, roll the interruption (true, true, false) |
| 0x634b90 | `game_restCalcInterruption(isSleeping)` | rolls the interruption, opens the time-passing menu (frame 0x634980) |
| 0x634d40 | the time-passing menu's repeating event | one hour per bar step; end of rest; level-up test |
| 0x6350b0 | `game_restOneHour(bool updateEnvironment)` | the hourly pass |
| 0x52b610 | `restRecoverStats(isWaiting)` | hourly recovery |
| 0x60f900 | `game_calcHoursToFullyHeal` | "until healed" by division |
| 0x56bbb0 | `MobilePlayer::wakeUp` | `WakeUpPC` (0x10e1) ends a rest |
| 0x7bc068 | global | hours left at which the rest is interrupted (-1 none) |
| 0x7d7530 | global | creature count, used only as "> 0" |
[settled; r52_rest_level §1; H for 0x6350b0's role, M for its details]
- 0x52b610's callers: 0x6350b0, the jail sentence `MACP::crimePrisonTime` 0x56a620 (at 0x56a7c7; not an hourly update)
  and travel (0x619809). [corrected; r52_rest_level §1, r39_down §2 (R53 note) over r39_down §2's first reading (0x56a620 as the player's hourly update)]

### 10.2 The Rest key (H)
- Not opened while +0x5b0 or the world controller's menu byte +0xd6 is set. Then: [settled; r52_rest_level §2.1]
  1. Footing: sNotifyMessage1 when the player is flying or jumping (bits 13, 12), has its feet below the water level of a
     cell with water (0x529540; ankle-deep counts), or stands on a reference whose script is named `lava` (whole name,
     case ignored; 0x41aca8). Asked once; nothing looks at the footing during the hours. [settled; r52_rest_level §2.1, r58_open §12]
  2. Enemies (0x56f810, asked even after 1, so both messages can show): sNotifyMessage2. [settled; r52_rest_level §2.1]
  3. If neither showed, 0x610170(allowRest): Wait (0) in a cell flagged no-sleep (cell flag bit 2) or for a werewolf
     (flag bit 10), else Rest (1). [settled; r52_rest_level §2.1]
- An actor blocks rest (0x564fa0) when it is in the simulation, not disabled or deleted, not dead or dying, not under
  water (0x5293b0 with 64), and its fight weight toward the player (`getActionWeightFight` 0x530a20) is 100 or more. That
  weight: 100 if the player is on its hostile list; else 0 with Invisibility, or Chameleon above 74, on the player; else 0
  if the player is its friend (followers); 100 if a friend of it fights the player; guards in the function's special cases
  (the player in combat, a werewolf, or wanted) 100; otherwise Fight (+ iWereWolfFightMod for any NPC against a werewolf: corrected; r69_open_rows §7 over r52_rest_level §2.1),
  plus, when Fight is not 0, iFightDistanceBase - fFightDistanceMultiplier x distance (height left out for a flying or
  swimming actor), plus for NPCs fFightDispMult x (50 - disposition); below 100 counts as 0. There is no follower, guard
  or range rule beyond that number. [settled; r52_rest_level §2.1, r52_rest_level §0]
- App: `95_wg_play_rest.js` `onLava`, asked by `key`. [r58_open §12; App line checked 2026-12-28]

### 10.3 `ShowRestMenu` from a script (0x509583)
- Enemies (sNotifyMessage2), then feet under water only (sNotifyMessage1); no flying, jumping, lava, no-sleep cell or
  werewolf test; always the Rest form, so beds work in forbidding cells. [settled; r52_rest_level §2.2, r58_open §12]
- Owned bed (0x5096a0-0x5097b3): when the scripted reference belongs to another (an NPC other than the player with no
  permitting global, or a faction whose required rank the player lacks) and some NPC (no creature) outside the player's
  group sees the player (`detectPresence` 0x570a60: line of sight and the sneak roll, the same cell indoors, up to the
  view distance), sNotifyMessage64 shows and no menu opens; a Trespass is filed only if there are witnesses, the NPCs within
  fAlarmRadius. Unseen: the menu opens and nothing is filed. The activation before it files nothing when the script has
  OnActivate (`Reference::activate` 0x4e9610 only notes it, 0x4e9743). [settled; r58_open §11, r52_rest_level §2.2]
- App (as of r58_open): the reverse: `95_wg_play_fight.js` `activateHook` files a Trespass for every owned scripted
  activator and `95_wg_play_rest.js` `fromScript` none; `seen()` stops at 4096 units, the game does not; `commitCrime`
  lets creatures notice a Trespass, the game does not. [r58_open §11]

### 10.4 The menu, the hours and the end
- Until CharGenState is -1 the menu opens only after `EnableRest`. Rest form: sRestMenu3, the Rest button, and "Until
  healed" when 0x60f900 gives more than 0 hours (so also when only fatigue is short). Wait form: sRestIllegal and the Wait
  button. A werewolf sees sWerewolfRestMessage. The hour slider starts at 1 hour (slider 0 to 23, adds 1; step 1, jump 2).
  [settled; r52_rest_level §2.3, r58_menus §5]
- The date line (0x60fc40): day, month name (sMonth...), `(` sDay days passed `)`, the hour and sSaveMenuHelp04 or 05
  (a.m. / p.m.: hours above 12 lose 12, 12 is p.m., 0 is 12 a.m.). [settled; r58_menus §5]
- Autosave in the three button handlers (0x610578, 0x6106be, 0x6108b8): only when the world controller's byte +0xe3 is set
  and CharGenState is -1; the save's name is Morrowind.ini's `Autosave` entry. The byte is Options'
  "Quick Save on Rest" (0x601ea0), on at first. [settled; r52_rest_level §1, r79_open_rows §4]
- One hour (0x6350b0), in order: GameHour + 1; `advanceDay` / `checkForDayWrapping` 0x40ff50 (call 0x6350e9); lighting
  and weather if asked; global scripts once; a dead or dying player ends the rest here; every loaded mobile actor (the
  world controller's list +0x33c, the player included) gets `restRecoverStats(waiting)`; then the interruption test; else
  magic items recharge by 3600 / timescale seconds, the player's casting is interrupted, all active magic advances 3600 /
  timescale seconds (`processMagicsOneHour` 0x455240), effects and projectiles are cleared, `updateAIOneHour` 0x56fcd0 (a
  finished wander goes home, a travel jumps to its end, done escorts and follows are dropped, an unfinished wander with a
  distance jumps to a path grid node in range), and the hours left drop by one. [settled; r52_rest_level §3]
- The clock: `advanceDay` also adds the frame's own time (timescale x frame time / 3600) to GameHour. Past 24 (strictly):
  weather days-remaining - 1, day + 1, DaysPassed + 1, and GameHour = 0 (the fraction or whole overshoot is dropped); a day
  past the month's length (table 0x775e40, read at month - 1) rolls the month (12 and up: month = 1, year + 1), then
  MonthsToRespawn - 1, and at 0 containers respawn and it resets to iMonthsToRespawn. Because of the month - 1 read, month
  0 has no days, each month gets the previous month's length, and after month 11 comes month 1, not 0; MWSE's
  replacement indexes correctly. [settled; r52_rest_level §3, r52_rest_level §0]
- Recovery (`restRecoverStats(isWaiting)` 0x52b610), per hour: [settled; r52_rest_level §3]
  - Sleeping only: health + 0.1 x current Endurance, when 0 < health < base, capped at base.
  - Sleeping only: magicka + fRestMagicMult x current Intelligence, when below base and Stunted Magicka (+0x10 bit 18) is
    clear, capped at base.
  - Always: fatigue (below base) + fEndFatigueMult x Endurance x (fFatigueReturnBase + fFatigueReturnMult x (1 -
    encumbrance / capacity)) x 3600, capped at base; no clamp on the ratio; the encumbrance statistic is +0x2cc
    (`LEA ECX,[actor+0x2cc]` at 0x52b7d0). This is the only user of fEndFatigueMult. [corrected; r52_rest_level §0,
    r39_down §2 (R53 note) over r39_down §2's first reading (the fatigue ratio)]
  - No vampire case in this function.
- Rest until healed (0x60f900): the largest of three counts, each rounded up (tolerance 0.001), no cap and no minimum (the
  button uses at least 1): missing health / (0.1 x End); missing magicka / (fRestMagicMult x Int), 0 when stunted;
  missing fatigue / the hourly fatigue above. It does not call 0x52b610. [settled; r52_rest_level §3, r52_rest_level §1]

### 10.5 The interruption
- Rolled once as the rest starts (0x634b90), only when sleeping and the cell is exterior or behaves as one (or there is no
  cell): x = rand mod hours; if x < fSleepRandMod x hours, the interrupt point is int(fSleepRestMod x hours) hours left, and
  the count is rand mod iNumberCreatures (0 becomes 1). [settled; r52_rest_level §3.1]
- Fired in the hour (after recovery, before magic) when the hours left are at or below that point, the player is not
  jailed, no message box is up, and the region has a sleep creature list. The list is re-rolled (`LeveledCreature::resolve`
  0x4cf870, call 0x635236) until it gives a creature; one creature, never more (the count only fills a counter), is placed
  256 units in front of the player (the PlaceAtMe routine, direction 0; `Cell::insertReference` 0x4dc030, call 0x635368)
  with the player's rotation. Then the rest ends (hostility expiry, wake, sSleepInterrupt) with no level-up. [settled; r52_rest_level §3.1, r52_rest_level §0]
- With fSleepRandMod 0.25 and fSleepRestMod 0.3, rests of 1 to 3 hours are never interrupted. [settled; r52_rest_level §3.1]

### 10.6 After the last hour (0x634d40)
- The menu closes with a 0.5 s fade. If it was a sleep, the player is not a werewolf, not jailed, no message box is up and
  level progress (+0x5e8) >= iLevelupTotal: the music `Data Files/Music/Special/MW_Triumph.MP3` (music change 0x410fa0,
  call 0x634e92) and the level-up menu. Then hostility expiry and `wakeUpPC`. Waiting never levels; an interrupted sleep
  does not level (the interruption closes the menu from inside the hour first); the next completed sleep does. Training
  and travel pass time without this test. [settled; r52_rest_level §3.2, r52_rest_level §0]

Sources: [r39_down](archive/r39_down.md), [r52_rest_level](archive/r52_rest_level.md), [r58_menus](archive/r58_menus.md), [r58_open](archive/r58_open.md),
[r69_open_rows](archive/r69_open_rows.md)

## 11. Powers once a day (`activateMagic` 0x454a60, `process` 0x514380, `simulate` 0x567cb0 and 0x524070)
- An actor keeps a map of used powers with the game-hour count of the cast (`getSimulationTimestamp` 0x411000: (year x
  365 + days before the month + day) x 24 + GameHour). The stamp is written when the cast succeeds. [settled; r54_play_skills §3]
- A power in the map is refused (the player is told sPowerAlreadyUsed). The entry is removed when its stamp + 24 is
  before now: 24 game hours after the cast, not the next day. [settled; r54_play_skills §3]

Sources: [r54_play_skills](archive/r54_play_skills.md)

## 12. Character creation

### 12.1 The script chain (read from Morrowind.esm; the served order includes `nopopup-chargen.esp`, which comments out some message boxes; vanilla's boxes are listed below the table)
| Step | Script | What happens | Menu opened |
|---|---|---|---|
| 0 | `Main` then `CharGen` | when CharGenState is 1, `Main` starts `Startup`, `VampireCheck` and `CharGen`. `CharGen` disables player controls, jumping, view switch, vanity, fighting and magic, moves the player to `Imperial Prison Ship` at 61, -135, 24 facing 340, forces weather 1 in the Bitter Coast Region, sets CharGenState to 10 and stops | |
| 1 | `CharGenNameNPC` | after at least 1 s the prisoner speaks | `EnableNameMenu` |
| 2 | `CharGenWalkNPC` | the guard waits 8 s, walks to the player, speaks, `EnablePlayerControls`, escorts up to the stairs | |
| 3 | `CharGenBoatNPC`, `CharGenBoatWomen` | barks within 180 units | |
| 4 | `CharGenRaceNPC` | the dock guard walks to the plank; player within 108: controls off, speaks | `EnableRaceMenu`; 1.5 s later speaks, controls on |
| 5 | `CharGenClassNPC` | within 100 (or on activate): disables the ship and dock objects, controls off | `EnableClassMenu`, 1 s, `EnableBirthMenu`, 1 s, `EnableStatReviewMenu`, then `EnableStatsMenu`, controls on, `StartScript RaceCheck`, enables the papers object, then view switch and vanity |
| 6 | `CharGenStatsSheet` | picking up the papers | `EnableInventoryMenu`, fighting, magic |
| 7 | `CharGenStuffRoom`, `CharGenDagger`, `CharGen_ring_keley` | tutorial items; the ring enables the magic menu | `EnableMagicMenu` |
| 8 | `CharGenDoorExit` | the door out of the first part of the office | enables stats, inventory, magic, map, fighting, magic |
| 9 | `CharGenFatigueBarrel` | courtyard, within 400 | `EnableMapMenu`, jumping, fighting, magic |
| 10 | `CharGenDoorExitCaptain` | exit only with `bk_a1_1_caiuspackage` in the inventory: sets CharGenState to -1, enables every menu | |
[settled for the script calls; r50_play_research §3.1]
- Vanilla's message boxes (Morrowind.esm alone), each with one "Ok", in order: `CharGenWalkNPC` (moving, before the controls come on);
  `CharGenCustomsDoor` (the hatch, within 300); `CharGenClassNPC` (1 s after the stat review: the Stats menu; next pass, using menus;
  1 s after his last line, the papers); `CharGenStatsSheet` (the Inventory menu, then using it); `CharGenStuffRoom` (bread or crab
  meat, candle, pick, whiskey, note, and standing there: once each); `CharGenDagger` (activated, then equipped); `CharGenBed` (first
  activation, which also turns on Rest); `CharGenDoorEnterCaptain` (without the ring); `CharGen_ring_keley` (three, one a pass);
  `CharGenFatigueBarrel` (the Map menu, within 400); `CharGenDialogueMessage` (the captain, within 300); `CharGenDoorExitCaptain`
  (without the package); `CharGenJournalMessage` (within 300). [settled; r72_guesses_and_rows §14] A following box waits for the one before
  because the scripts return in menu mode. [open (M: that a box counts as menu mode); r72_guesses_and_rows §14]
- The chain between steps is each script's own local `state` and the player's distance, not CharGenState. [settled; r50_play_research §3.1]
- Writers of CharGenState: the engine (0 and 1), `CharGen` (10), the captain's door (-1); no other script and no dialogue
  result of the three masters. [settled; r70_open_rows §11, r50_play_research §3.1]
- The main menu shows the Save buttons only when CharGenState is -1, the Return button only when it is not 0, and hides
  Credits when it is not 0 (`ui_mainMenu` 0x5fc540). [settled; r50_play_research §3.1]
- The menu functions (opcodes 0x1126-0x1129 and 0x1160): name 0x5f8490, race 0x60bcb0, class choice 0x5b0870, birthsign
  0x5aaa20, stat review 0x62ce60. [settled; r50_play_research §3.1]

### 12.2 What each menu sets
- Name (`ui_MenuName_onOK` 0x5f8090; frame 0x5f7e00, 31 characters): an empty name is not accepted; the menu closes only
  with text. An empty name shows sNotifyMessage37. [settled; r70_open_rows §11, r50_play_research §3.2, r58_menus §5]
- Race (`ui_MenuRaceSex_changeRace` 0x60bb60, `changeSex` 0x60b9b0, `changeFace`, `changeHair`, `onClickOK` 0x60b750):
  each change writes the player's base NPC record at once (`setRaceById` 0x4d7750, the female flag, head, hair). OK
  rebuilds the player's body, unequips and re-equips, sets up the cameras and adds the player to collision. No attribute
  or skill is computed here. Height and weight come from the race record by sex (`Race::getHeight` 0x4a7ea0, `getWeight`
  0x4a7ec0) and set the model scale, the collision shape, the camera height and the actor size. [settled; r50_play_research §3.2]
- The race list (`ui_buildRaceSexMenu`, loop near 0x60a156): playable races only (flag bit 0), sorted by name.
  [corrected; r52_misc §12 over r50_play_research "Unread" (unread)]
- Heads and hairs (0x60aeb0): skin parts of the race and sex without the not-playable bit, in load order (a replaced part keeps
  its first place); no test for vampire or first-person parts. The player's own is chosen, else the first. [corrected;
  r70_open_rows §11 over r52_misc §12 (from OpenMW)] App (as of r70): the same (`95_wg_play_chargen.js` `parts`, `playdata.rs`
  `tables`), a part a plugin deletes left out. In the game a part a later plugin deletes keeps its fields and its place and **is still offered**: only its deleted bit is
  set, nothing takes it out after the load, and the menu does not test the bit. [settled; r86_r74_leftovers §5]
- The head's picture: fixed scale 9, not fitted; ambient 0.25 and one white directional light; the slider starts at 60 of 100, 50
  facing front, a full sweep one turn. [settled, open (M) that the camera is the menus' own; r70_open_rows §11]
- Class (`ui_showClassChoiceMenu`): three routes, the quiz (12.4), pick from a list, or create (12.5); each ends in
  `setClassById` 0x4d77d0 on the base NPC; no stats yet. [settled; r50_play_research §3.2]
- The pick list shows playable classes sorted by name: records with the byte at +0x84 set
  (0x5ae902). [settled; r70_open_rows §10, §11]
- Birthsign (`ui_MenuBirthSign_onOK` 0x5a9150) is where the character is computed. In order: retire and process running
  magic; level = 1; `calcActorAutoSpells` 0x4d78f0 (computes attributes, skills, health, magicka, fatigue and the starting
  spells into the base NPC record); copy them to the mobile player (`setupDataFromNPC` 0x54ccc0); apply permanent
  abilities (`activatePermanentAbilitiesDiseases`: race and birthsign abilities); process magic. The birthsign record only
  contributes spells. [settled; r50_play_research §3.2]
- The birthsign list (0x5a8b10, sort 0x5a8a60): every birthsign, sorted by name without case; with none chosen yet the
  first is taken. [corrected; r52_misc §12 over r50_play_research "Unread" (unread)]
- A second path in the birthsign OK: a flag byte moves the player to Seyda Neen (-10198.9, -71534.2, 232, heading 0.785);
  only the main menu's Quickstart button sets it (ini Quickstart=1, 0x5fe070). [settled; r70_open_rows §11, r50_play_research §3.2]
- Stat review (`ui_showStatReviewMenu` 0x62ce60): runs `calcDerivedStats` and shows the result. Any edit from it (race
  by `ui_MenuRaceSex_onClickNext` 0x60b940, class by `ui_MenuChooseClass_onNext` 0x5aee90 or `ui_MenuCreateClass_onOK2`
  0x5ba260, name 0x5f8260, or the birthsign's OK) closes the review, runs `ui_MenuBirthSign_onOKWithStatReview` 0x5a9300,
  which calls the birthsign's OK routine 0x5a9150 (level 1, the auto spells picked again, attributes, skills and derived
  values set from the record again, abilities started again), and opens the review again: the whole character is computed
  anew. [corrected; r52_misc §12, r58_open §19 over r50_play_research §3.2 (M: the edit handlers listed, not read)]
- App (as of r52_misc): `95_wg_play.js` chargen follows: playable races by name, all birthsigns by name, playable classes
  by name, the custom class guards, magicka from the multiplier, and a full recompute after a review edit. [r52_misc §12, r58_open §19]

### 12.3 The numbers (`calcActorAutoSpells` 0x4d78f0; the same routine builds auto-calculated NPCs)
L = level - 1 (0 at creation). Attribute order: Str, Int, Wil, Agi, Spd, End, Per, Luck.
- Attribute = the race's value for the sex, + 10 if it is one of the class's two favoured attributes, + for each skill
  it governs: L if major, L x 0.5 if minor, L x 0.2 otherwise; capped at 100, rounded. [settled; r50_play_research §3.3]
- Skill = major L + 30; minor L + 15; other L x 0.1 + 5; + L x 0.5 + 5 if the skill's specialization is the class's; +
  the race's bonus for that skill (up to 7 pairs); capped at 100, rounded. At creation: 30 / 15 / 5, +5 for
  specialization, + race. [settled; r50_play_research §3.3]
- Health = (Strength + Endurance) / 2, rounded down, + L x k; k = 4, or 5 if Endurance is favoured, then + 1 for a Combat
  class, - 1 for a Magic class. At creation: (Str + End) / 2. [settled; r50_play_research §3.3]
- Magicka = Intelligence x fPCbaseMagickaMult (the record with id `player`; fNPCbaseMagickaMult otherwise), truncated.
  [settled; r50_play_research §3.3]
- The magicka multiplier (actor +0x2e4) is set when the actor is made: fPCbaseMagickaMult for the player (0x565c2a),
  fNPCbaseMagickaMult for an NPC (0x51f851); `calcDerivedStats` 0x527bc0 keeps maximum magicka = multiplier x
  Intelligence. [corrected; r52_misc §12 over r50_play_research §3.3 (M: the multiplier's base value not read)]
- Fortify Maximum Magicka (effect 84, handler 0x4626e0) raises that multiplier, by 0.1 per point. [settled; r70_open_rows §11, r52_misc §12, r50_play_research §3.3]
- Fatigue = Strength + Willpower + Agility + Endurance. Encumbrance limit = Strength x fEncumbranceStrMult. [settled; r50_play_research §3.3]
- Starting spells (the player): spell records of type Spell flagged as a player start spell; cost no more than the
  magicka; not already a race ability; every effect's governing skill or attribute at least iAutoSpellAttSkillMin; chance
  to cast at least fAutoPCSpellChance; at most iAutoPCSpellMax of them, and once full a dearer spell replaces the
  cheapest. [settled; r50_play_research §3.3]
- NPCs, for reference: per-school limits iAutoSpell<School>Max, fAutoSpellChance, iAutoSpellTimesCanCast, and faction
  reputation from iAutoRepFacMod and iAutoRepLevMod. [settled; r50_play_research §3.3]

### 12.4 The class quiz
- The data is in `.\Morrowind.ini`, not GMSTs: sections `[Question 1]` to `[Question 10]` (format `%s %d`), keys
  `Question`, `AnswerOne`, `AnswerTwo`, `AnswerThree`, `Sound`; `ui_showQuestionAnswerMenu` 0x6049c0 reads them with
  `GetPrivateProfileString`; `Sound` plays on the player at voice volume x master volume. [settled; r50_play_research §3.4]
  A retail ini has all ten; Play's order of the answers and its class table are those of `ui_showQuestionAnswerMenu` 0x6049c0
  and 0x605390. [settled; Play 2026-12-28]
- The retail values of those sections were not read. [open (unread); r50_play_research §3.4, r50_play_research "Unread"]
- Flow: `ui_openGenerateClassQAMenu` 0x605220 shows question 1; each question shows its three answers in one of six orders
  (random number modulo 6); the category is fixed by the key, not the position: AnswerOne = combat, AnswerTwo = magic,
  AnswerThree = stealth (`ui_MenuQuestionAnswer_onClickAnswer` 0x605240). Ten answers, one point each, so C + M + S = 10.
  [settled; r50_play_research §3.4]
- Result (`ui_resolveClassImageAndGetClassID` 0x605390, checked against its three jump tables): the first rule that
  matches. [settled; r50_play_research §3.4]

| Test | Class |
|---|---|
| C >= 8 | Warrior |
| M >= 8 | Mage |
| S >= 8 | Thief |
| C = 7 | Warrior |
| C = 6 | S = 1 Barbarian; S = 3 Crusader; else Knight |
| C = 5 | S = 3 Scout; else Archer |
| C = 4 | Rogue |
| C <= 3, M = 7 | Mage |
| C <= 3, M = 6 | C = 2 Sorcerer; C = 3 Healer; else Battlemage |
| C <= 3, M = 5 | Witchhunter |
| C <= 3, M = 4 | Spellsword |
| C <= 3, M <= 3, S = 7 | Thief |
| C <= 3, M <= 3, S = 6 | M = 1 Agent; M = 3 Assassin; else Acrobat |
| C <= 3, M <= 3, S = 5 | M = 3 Monk; else Pilgrim |
| C <= 3, M <= 3, S = 4 (that is 3 / 3 / 4) | Warrior |

- No tie rule beyond this order. Bard cannot come out: its branch asks for S = 3 and M = 3 inside C <= 3, which ten
  points cannot give, and 3 / 3 / 4 falls to the Warrior default. [settled; r50_play_research §3.4]
- The class id is the text of the class-name GMST (sWarrior, sMage, ..., sSorceror), looked up in the class records by
  that text (a localised install carries matching ids); it is applied with `setClassById`, then shown with
  sMessageQuestionAnswer1 and the class name in `MenuClassMessage` (frame 0x5b1190). [settled; r50_play_research §3.4, r58_menus §5]

### 12.5 Custom class
- `ui_buildCreateClassMenu` 0x5b8d40: name, specialization, two favoured attributes, five major and five minor skills, a
  description. It opens filled: sCustomClassName, Combat, Strength and Intelligence, majors skills 0 to 4, minors 5 to 9
  (0x4a7ee0), and keeps its choices when opened again. [settled; r70_open_rows §11, r50_play_research §3.5]
- Picking a skill or attribute that is used already trades the two slots' places (0x61dc90, 0x59f730), so the messages below about
  doubles, and the one about no specialization, cannot come up by hand. [settled; r70_open_rows §11] App (as of r70): the same
  (`95_wg_play_chargen.js` `ui_create`).
- `charGen_validateCustomClass` 0x5baf70: the two favoured attributes must differ (sNotifyMessage25); no skill may appear
  twice among the ten (sNotifyMessage24). [settled; r50_play_research §3.5]
- OK (`MenuCreateClass_onOK1` 0x5b9f50), after the validation: sNotifyMessage26 when the specialization label still reads
  sSpecialization (none chosen); sNotifyMessage10 when the name is empty. With no description typed it takes
  sUserDefinedClass, adds the class to the class list and sets it on the player. [corrected; r52_misc §12 over
  r50_play_research §3.5 (M: which fields the two messages check not followed)]

Sources: [r72_guesses_and_rows](archive/r72_guesses_and_rows.md), [r50_play_research](archive/r50_play_research.md), [r52_misc](archive/r52_misc.md), [r58_menus](archive/r58_menus.md), [r58_open](archive/r58_open.md),
[r70_open_rows](archive/r70_open_rows.md)

## 13. Starting a new game
- `game_startNewGame` 0x5faea0: creates the player and starts the scripts if there is none yet; holds CharGenState at 0
  while it disables the inventory, magic, stats and map menus, then restores it; clears the UI. When a game was already
  going (the restored CharGenState not 0, or the player dead) it also clears the journal, resets cells, the map and every
  altered record, reopens the masters, creates the player, the globals and script ids again, and starts `Main` and every
  StartScript record as global scripts. In all cases it then shows a random splash, runs the `[PreLoad]` loop with the
  intro movie, sets CharGenState to 1 and runs the global scripts once. [settled; r50_play_research §4]
- Where: the engine sets no place; `CharGen` moves the player to `Imperial Prison Ship` (61, -135, 24, rotation 340).
  The retail `[PreLoad]` lists the prison ship and then Seyda Neen; the intro plays after the first. [settled; r50_play_research §4, r58_open §31]
- Time and date (Morrowind.esm global defaults): GameHour 9, Day 16, Month 7 (index 7 is Last Seed, sMonthLastseed),
  Year 427, TimeScale 30. [settled; r50_play_research §4]
- DaysPassed: `resetStateOnLoadGame` 0x40e8a0 (run by a new game through `resetAlteredData`) writes 1; 1 is also what
  `initScriptGlobals` 0x40ebf0 gives the global when no plugin defines it. [corrected; r52_sky §2, r52_misc §12 over
  r50_play_research §4 (0, as the served order gave it)]
- `resetAlteredData` then re-reads every global that came from a plugin, so a new game starts at the plugins' GLOB
  values (DaysPassed is declared by Tribunal.esm and overridden by a mod in the served order). [settled; r70_open_rows §11, r52_sky §2, r50_play_research §4]
- Globals set by the start: CharGenState 0, then 1, then 10 by `CharGen`; `RaceCheck` sets the race global after the stat
  review. [settled; r50_play_research §4]
- Inventory and gold: the `player` NPC record as Tribunal.esm gives it: `common_shirt_01`, `common_pants_01`,
  `common_shoes_01`, gold 0. The record's race, class, attributes (30) and skills are placeholders chargen overwrites
  (male Dark Elf, head and hair `b_n_dark elf_m_head_01`, `b_n_dark elf_m_hair_01`; r70_open_rows §11).
  Everything else comes from the rooms; the release fee the captain pays is a dialogue result (not traced here). That
  nothing else adds items at the start is M. [open (M); r50_play_research §4, r52_misc §12]

Sources: [r50_play_research](archive/r50_play_research.md), [r52_misc](archive/r52_misc.md), [r52_sky](archive/r52_sky.md), [r58_open](archive/r58_open.md),
[r70_open_rows](archive/r70_open_rows.md)

## 14. Alchemy (`AttemptPotionBrew` 0x59c030, the window 0x599040-0x59eb90)
All read in /Morrowind.Original.exe; magnitudes and durations in the disassembly. [settled; Play 2026-12-28]

- The window (0x59d730) puts in each apparatus slot the one the player last used there if it is still carried, else the
  best quality of that type (0x49b770: the first in the pack of two alike). A slot emptied by hand forgets the last used.
  Four ingredient slots; a second lot of the same ingredient joins its slot.
- Created effects (0x59e120): each ingredient against each later one, effect by effect. A skill's or attribute's effect must
  name the same one in both, and an effect id goes in once (a second Drain Attribute on another attribute is lost). The
  first (Alchemy / fWortChanceValue, whole, 0 to 4) x 2 of the list are named, the rest are sQuestionMark, whatever they
  are. The first effect's name is written in the name box at every change of the ingredients, known or not.
- Tooltips (0x590d90): an ingredient names its first 0 to 4 effects by the same steps, a potion its first 0, 2, 4, 6 or 8.
- Create (0x59c010) brews, then ends the player's Invisibility (0x52d200), whatever came of it.
- Checks, in order: no mortar (sNotifyMessage45), no name (sNotifyMessage37), fewer than two ingredients (sNotifyMessage6a).
  Then one of each ingredient is gone, before the roll.
- The roll (0x59d610): chance x = Alchemy + 0.1 Intelligence + 0.1 Luck, no fatigue term; rand % 100 above x fails
  (sNotifyMessage8, sound `potion fail`). Strength s = x * mortar quality * fPotionStrengthMult.
- No shared effect after a roll that succeeds: nothing is made and nothing is said.
- Each effect, b its base cost: magnitude m = s / fPotionT1MagMult / b, duration d = s / fPotionT1DurMult / b. With R, A, C
  the retort's, alembic's and calcinator's quality (0 for none), each is changed by:
  - a harmful effect (flag 0x10): A and C: / (2A + 3C); A alone: / (A + 1); C alone: as below.
  - any other: R and C: + 2R + C; R alone: + R. C alone, either kind: + C.
  - an effect with only a magnitude or only a duration: R and C: + 2/3 (R + C) + 0.5; R alone or C alone: x (quality + 0.5);
    A as above.
  Then floor(value + 0.5); a number that comes to 0 drops the effect; a missing magnitude or duration is 1. Range Self, area
  0. If every effect dropped: sNotifyMessage8, no sound. fPotionT2..T4 are not used here.
- The record: value trunc(s * iAlchemyMod) in 16 bits; weight the sum of all the ingredients' weights over the menu's count
  of ingredients put in (`number_icons`; a slot emptied by brewing does not lower it, so later potions of that window can
  weigh less); model and icon one of the six vanilla looks by rand % 6 (0 standard, 1 bargain, 2 cheap, 3 exclusive, 4
  fresh, 5 quality).
- An ALCH there already, the plugins' own included, with the same value, weight and effects (id, duration, most magnitude,
  attribute; 0x4ac1a0) is given instead and takes the new name. The test never holds for a skill's effect except in the
  old record's eighth slot, so such potions do not stack.
- Alchemy use 0 on success (call 0x59d187), sPotionSuccess, sound `potion success`.

## 15. Eating and drinking from the pack (0x5ce130, 0x5d1b40)
Read in the disassembly. [settled; Play 2026-12-28]

- One of the stack is used at a time. A potion and an ingredient both play `Swallow` (0x5cf1a7, 0x5d1c17).
- An ingredient (0x5d1b40) with no first effect does nothing and is kept. Else the sound, and it is gone.
- x = (Alchemy + 0.2 Intelligence + 0.1 Luck) x the fatigue term. n = rand % 100 above x: sNotifyMessage50 with its name.
- Else y = n / min(x, 100) x 0.25 x. The first effect only, on Self with an area of 1: duration trunc(y), 1 for an effect with
  none (0 can come out); magnitude trunc(0.05 y / (0.1 b)), or trunc(y / (0.1 b)) for an effect with no duration, at least 1,
  and 1 for an effect with none; b its base cost. It runs as an alchemy source, so it ends Invisibility (0x514c5e).
- Alchemy use 1 on success (call 0x5d1ea8).
