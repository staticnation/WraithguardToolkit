# r46: seven open questions, answered from Ghidra (/Morrowind.Original.exe, read-only)

Facts in my own words; H/M/L = confidence. Written progressively; later sections follow.

## 1. GetCurrentAIPackage numbering (opcode 0x10FA, case 0x50a9f6)  [H]

- No actor attachment (unloaded ref): the first word of the base record's script-level package (vfunc +0x178): Travel 1, Wander 2, Escort 3, Follow 4, Activate 5 (r43). Confirmed: AITravel writes 1 at 0x50a8e7, AIWander 2 at 0x50a946, AIEscort 3 at 0x50a479, AIFollow 4 at 0x50a6cc, AIActivate 5 at 0x50a381.
- Loaded actor (actor+0xc8 manager exists): returns the +0x10 field of the ACTIVE RUNTIME package (0x564df0 picks element [mgr+0xc+idx*4], idx at mgr+0x90, needs mgr+0x8c non-zero; 0x50fb90 is just "return [this+0x10]"). If there is no active runtime package the result is -1.0.
- The runtime package is a DIFFERENT object from the script package, built by the factory 0x56ebf0 (called when the actor is loaded; switch on the script kind, jump table 0x56ee98). The runtime kind numbers it writes (constructors write +0x10 and the vtable):
  - script Travel (1) -> class 0x74ad80, ctor 0x5341e0, runtime kind 1
  - script Wander (2) -> class 0x74ad6c, ctor 0x533270, runtime kind 0
  - script Escort (3) -> class 0x74ad98, ctor 0x534a40, runtime kind 2
  - script Follow (4) -> class 0x74adb0, ctor 0x535420, runtime kind 3
  - script Activate (5) -> class 0x74adc4, ctor 0x5361c0, runtime kind 4
  (The classes' base vtable 0x74ad58 sets kind -1 in the destructor chain only.)
- Result for a loaded actor: Wander 0, Travel 1, Escort 2, Follow 3, Activate 4, none -1. For an unloaded one: Travel 1, Wander 2, Escort 3, Follow 4, Activate 5, none -1. The game is inconsistent with itself between the two states.
- Correction to r39_settle: "kind 2 = Follow (0x534d70), kind 3 = Escort (0x535730)" is the other way round (those names were guesses): runtime kind 2 is built from AIEscort, kind 3 from AIFollow. The group-rebuild 0x5648e0 over kinds 2 and 3 still covers both.
- Preview implication: the page's `AI` table (wander 0, travel 1, escort 2, follow 3, activate 4) is EXACTLY the loaded-actor numbering: correct for any actor in the loaded cell, which is every actor the Preview shows. Only an actor that is not loaded would give 1..5. No change needed (keep, and add a comment).

## 2. PlaceAtMe 0x5097ea / PlaceAtPC 0x50994e / PlaceItem 0x509ab0 / PlaceItemCell 0x509c0c

PlaceAtMe (0x11BA) [H on structure, M on two names]
- Needs an executing ref (else nothing) and a signed count > 0 (global 0x7cebb4); the loop runs count times with no cap at all. Count 0 or negative does nothing.
- Cell: the PLAYER's current cell (0x48e350 = field +0xb540 of the global 0x7c67e0), not the executing ref's cell. The new ref is added to it (0x4dc030) even when the anchor is in another loaded cell. [H]
- Position (0x45d960 with the try-function 0x45dc60): start at the anchor ref's position; the angle is the table at 0x78847c indexed by the direction arg (0 -> 0 deg, 1 -> 180, 2 -> 270, 3 -> 90) in degrees, PLUS the anchor's own heading (its rotation z, +0x34); x += sin(angle) x distance, y += cos(angle) x distance, z unchanged. So direction 0 = in front, 1 = behind, 2 = to its left, 3 = to its right (Morrowind angles run clockwise from +y). A collision ray from the anchor to that spot (0x6f3050) tests it; if blocked it tries the next direction in the order 0 -> 3 -> 1 -> 2 -> 0 (up to 4 tries); if all four are blocked the copy goes exactly onto the anchor's position. In exteriors a terrain-height check (0x48e410) can also lift/clamp z (M). Direction 5 is an internal "next in rotation" code (uses the global at 0x78848c), not scriptable. [H on formula, M on the ground clamp]
- Rotation: the new ref copies the anchor's whole rotation vector (the three floats at anchor +0x2c). No separate facing is derived from the direction. [M]
- Script: 0x4e7050 creates the new ref's script instance right after placement, so its script is active from the next script pass (not run synchronously inside PlaceAtMe). [M]
- Actors (NPC_ or CREA base only): the new actor is re-registered with the AI registry ([0x7c67dc]+0x5c, 0x5636a0) and enabled (vfunc +0x70, arg 1). Other types are not touched further. [H]

PlaceAtPC (0x10E6) [H]: the same body, but the anchor is the player's ref ([player]+0x14 via 0x40ff20/0x467350) and the placement helper is 0x45d460 (wraps the same 0x45d490/0x45dc60 path); it needs no executing ref. Same cell, same count rule, same script start, same actor enable.

PlaceItem (0x1195) [H]: args id, x, y, z, angle (degrees). Count is always 1. The angle is converted to radians and wrapped into 0..2pi; the new ref gets rotation (0, 0, angle) and position (x, y, z) exactly. Cell rule: start from the player's current cell; an INTERIOR cell is used as is; an EXTERIOR candidate is kept only if its grid (cell x, y) equals floor(x / 8192), floor(y / 8192) of the target position, otherwise the exterior cell for that grid square is looked up through the cell manager (0x4baa10; this can create or load it). A null current cell takes the same lookup. Then 0x50edd0 places it, 0x4e7050 starts its script, and if it has a scene node the node is attached and updated. No AI registration, no enable call, no cap.

PlaceItemCell (0x1196) [H]: the same tail and the same grid rule, but the starting cell is the NAMED cell argument (resolved before the call) instead of the player's cell. An interior name is used as is; an exterior one is corrected by the position's grid square.

Preview changes:
- 73_wg_scripts.js `placeatme` case: place into the PLAYER's cell (the loaded scene's cell) and drop the cap of 20 (or keep a safety cap but label it a Preview limit).
- Position = anchor pos + distance x (sin, cos)(anchor heading + {0, 180, 270, 90}[direction]); copy the anchor's rotation; if the spot is blocked try 0 -> 3 -> 1 -> 2, else the anchor's own position. The Preview's offset table [[0,1],[0,-1],[-1,0],[1,0]] for directions 0..3 already equals front, behind, left, right (matches); its `rot:[0,0,r[2]]` keeps only the heading where the game copies all three anchor rotation floats (equal for upright refs).
- Start the placed ref's script; enable placed actors; PlaceAtPC must work without an executing ref.
- PlaceItem / PlaceItemCell: put at x, y, z with rotation z = angle in degrees, correct the exterior cell by floor(x / 8192) and floor(y / 8192).

## 3. GetDetected (0x114E, case 0x50ca03)

Subject and call [H]: the SUBJECT is the actor named by the operand (or, with no operand, the executing actor); a non-actor gives 0. The script asks "is the subject noticed by anyone?", never "does the named actor see me". It calls the registry method 0x570a60 (this = [[0x7c67dc]+0x5c]+0x24, the registry's actor list; the two pushed values are the subject and the flag 1) and returns 1.0 or 0.0. Not cached, so every call rerolls.

Observer scan 0x570a60 [H on the gates, read from the compare chain]:
1. The subject must be loaded (flag +0x10 bit 2), its ref not disabled (ref flags bit 11), and be an NPC or the player (kind byte +0x228 != 0). A creature as subject gives 0. The subject must not be in dying/dead state (+0xdd 0x12 or 0x13).
2. Walk every actor in the registry list. Skip: the subject itself; observers not loaded or disabled; observers that are creatures (the flag 1 passed by GetDetected requires observer kind != 0, so creatures never notice); observers in the subject's ally group (0x521b50 / 0x47e7d0). In an INTERIOR (world flag +0xac set) the observer must be in the same cell as the subject; in an exterior there is no cell test. No test on the observer being asleep, in combat, or facing the subject.
3. The observer's flag bits 29-30 are cleared, then 0x53b200 checks sight: distance <= the view-distance global ([[0x7c6cdc]+0x4c]) AND a clear line from a point 5 units above the observer to 5 units above the subject (cell geometry ray; interiors one test, exteriors a few more through the neighbouring cells). Facing is NOT part of this test.
4. For an observer that passes, 0x570600 decides: if the subject is NOT the player it returns "noticed" at once (so any non-player subject with any sighted non-allied NPC observer gives 1). If the subject is the player it rolls the sneak roll below. The first observer that notices ends the scan with 1; a failed roll goes on to the next observer. No observer notices: 0.

Sneak roll 0x570600 [H on constants and the final compare, M-H on how the x87 groups the products] (agrees with r39_down):
- sneaker term x = fatigueTerm(player) x Sneaking_part x (fSneakDistanceBase 0.5 + fSneakDistanceMultiplier 0.0005 x distance) + Chameleon (+0x31c) + 100 if the player is Invisible (+0x34c != 0). Sneaking_part = Sneak skill x fSneakSkillMult(1.0) + 0.2 Agility + 0.1 Luck when the player is crouched (flag +8 bit 10), 0 otherwise; the boot term fSneakBootMult(-0.5) x boot weight (0x526f30) is added regardless.
- observer term y = ((Sneak + 0.2 Agility + 0.1 Luck of the observer) - Blind (+0x344)) x fatigueTerm(observer) x view, view = fSneakNoViewMult 0.5, replaced by fSneakViewMult 1.5 when the observer faces the player (angle test 0x5264c0, within the front half).
- noticed iff (GameRand % 100) >= x - y (I re-read the compare: a roll BELOW x - y returns 0 = unnoticed). A roll sets observer flag bit 30 and clears bit 29 when noticed, the reverse when not.
- Invisibility and Chameleon only enter through x (Chameleon as a plain additive percentage, Invisible as +100), and only when the subject is the player. They do not stop the sight test. A standing player's x is only Chameleon/Invisible/boot term, so with no Chameleon he is noticed almost always; Chameleon 100 or Invisible makes x - y >= 100 - y, i.e. unnoticed unless the observer term is large.
- fatigueTerm = 0x527610 (fFatigueBase - fFatigueMult x (1 - fatigue/max)), read as r39 did (M).

Preview change (73_wg_scripts.js line 589 `getdetected`): today it returns 1 when the NAMED actor has LOS to the executing ref within 2000 units (wrong direction, wrong range, deterministic). Replace with: subject = operand (or executing actor); walk the loaded NPC list; skip creatures, the subject, allies, disabled and (interior) other-cell actors; need distance <= the view distance and LOS (eye +5); if the subject is not the player return 1 for any such observer; if the player apply the roll above (the Preview already has fSneak* GMSTs in 71_wg_walk.js / its sneak code, check `setPlayerChameleon`/`setPlayerInvisible` feed x). Reroll on every call.

(Correction to section 3: GetDetected takes a refid parameter (r1_signatures). The subject is the actor named by that parameter (explicit ref / the parameter object at 0x7ce6f8; only if both are absent the executing actor). The executing actor is NOT an observer filter: the scan covers every registry actor, so `GetDetected player` is the global question "does anyone notice the player". The Preview's wrong direction (named actor as observer, executing ref as subject) is the thing to flip.)

## 4. Guard "pursuit" float and the bounty / arrest path

The float at [[0x7c67dc]+0xc0]+0x34 is NOT a pursuit state. [H]
- The game object's fields +0xa8..+0xc4 are GlobalVariable records created in InitWorldGlobals (0x40e8a0 sets their defaults: 12.0, 427.0, 7.0, 17.0, 1.0, 30.0 ... i.e. GameHour, Year, Month, Day, DaysPassed, TimeScale in that order); +0xc0 is the global "CharGenState" (string 0x776380 is looked up and stored into +0xc0 at 0x40ed79; xrefs from InitWorldGlobals) and +0xc4 the next global (string 0x776370). The record's value is the float at +0x34.
- 0x40e8f8 resets it to 0.0 at world init; 0x41a468 (in the starting-cell load, GUESS_LoadStartingCell, reached from new-game after character generation) writes -1.0. -1 is the "character generation finished" value, so the guard test means only "chargen is done". A running chargen (value 0..10..) blocks the guard rule; every loaded save and every normal game has -1.
- Guard rule 4 (inside ComputeFightScoreAgainstTarget 0x530a20, at 0x530bb5..0x530c2d) is therefore, for a guard (NPC with class id "guard", case-insensitive) looking at the player who is in combat (bit 16): attack (score 100) when ALL hold: the scanning guard's own flag bit 20 is clear; the target is the scan's target (the player); the player's bounty value 0x5688b0 (reads the global "bounty" through the player's script, string 0x7b1918) is non-zero; the player's byte +0x668 is set; and CharGenState == -1. The player-werewolf shortcuts (flag bit 10, 0x56dd20) come before it.

Byte +0x668 on the player = "a guard has already confronted the player over the current bounty" (my name): [M-H] cleared to 0 when a crime is witnessed (ReactToWitnessedCrime 0x531065), set to 1 by the guard approach 0x531a00 once the player has been spoken to (at 0x531a67 and 0x531b23), set at load/construct as the table says (0x56754d writes 1 on a game load, 0x565d09 clears it on construct).

Bounty / arrest path (read 0x531a00, the mode-9 state, M-H): 
1. 0x531870 scores the confront (r42: Alarm + 0.1 x bounty, bounty >= iCrimeThreshold 100... as r42); the result-3 handler 0x531980 uses threshold iCrimeThresholdMultiplier x iCrimeThreshold = 1000: bounty >= 1000 -> hostility (fight at once); below that the guard is put in mode 9 (state 0x531a00).
2. State 0x531a00 each tick (me = guard, p = player): if the guard's package condition 0x52d770 fails -> mode 3 (combat). If p+0x668 is set AND bounty > 0 AND CharGenState == -1 -> 0x556320 (hit reaction = turn hostile, fight). Else if the bounty is 0: set +0x668 = 1, end mode 9 (back to 0xff). Else (bounty != 0, +0x668 clear): copy p's position into the guard's goal (+0xb4..0xbc); if the guard is within 128 units AND sees the player (0x53b830, 128.0) and can turn toward p (0x5266d0 with 15 degrees) and +0x668 is clear and bounty >= 1: set the player's flag +0x10 bit 20 (arrest-dialogue state), open the dialogue (0x40fbe0 on the game object), stop the guard (0x529260), then set +0x668 = 1. If not within 128 units: approach with the sight-less path walker 0x52fa00(me, p, 1) when 0x5588f0 allows.
So: the guard walks up; at 128 units with sight it starts the arrest dialogue once; if the player ignores/escapes and the guard sees him again with the bounty still non-zero and +0x668 set, it attacks.
Preview change (77_wg_ai.js guard rule): replace any "pursuit float" with: (in combat, bounty > 0, `confronted` flag set, not in chargen -> always true in the Preview). Add a per-player `confronted` flag set when the arrest talk starts or the bounty is 0, cleared on a new crime; the arrest dialogue opens at 128 units with LOS, one time per crime.

## 5. Jump gravity G = [[0x7c67dc]+0x5c]+0xc

- [H] G = -627.2 (the float 64.0 at 0x74b160 times -9.8 at 0x74b168, stored once at 0x5632f9 in the constructor 0x563240 of the physics/AI world object the game keeps at [0x7c67dc]+0x5c; the same constructor writes -4000.0 into +0x18 and a cosine at +0x1c). I found no other writer (the constructor is the only one stored with a plain float move; no script or GMST changes it; scan was by xref of the constructor and by the function's own store, not an exhaustive instruction search).
- Effect on the jump: StartActorJump (0x541ee9) computes vz = (v3 - G) x (1/3) = (v3 + 627.2) / 3, where v3 is the product chain of r45 5.2 up to the encumbrance and run factors. So the launch speed carries +209.07 units/s from the gravity term, independent of Acrobatics. Check against the 3D check: with Acrobatics 0, v3 = 128 x (0.5 + 1 x unencumbered) = 192 -> vz = (192 + 627.2) / 3 = 273.1 standing, 193.1 moving (x 0.707 on both parts).
- The per-frame airborne integration (0x53e270) does not read this float in the places I could find; the GMST read there (indices 0x3d1..0x3d3) belong to the fall/airborne model of r45 5.3. So G is a jump-only term in my reading. [M]
Preview: the Preview player has no body; if a jump model is added use vz = (v3 + 627.2) / 3 and read the rest from r45 5.2.

## 6. Light (effect id 41, handler 0x460ed0) and Night Eye (id 43, handler 0x4610f0)

Light [M-H on mechanics, M on how the radius is turned into a world light]
- Handler 0x460ed0 (r45 listed it): once-effect. It first runs the standard per-target updater 0x518460 (rolled magnitude M stored in the effect slot as every once-effect). Then, for a target that has a model:
  - the effect record (0x4ba590 by effect id) supplies a colour: the three bytes at record +0xf8/+0xfc/+0x100, each x 1/255 (float 0.0039215689). A flag in the effect table (runtime flag 0x800, 0x747d88[id]) negates the colour and the sign (a darkening twin; not set for Light itself as far as the table says, M); the second negate block in the body (local sign < 0) is dead in this handler (the local stays 0).
  - 0x562490(actor, M): stores M in the actor's attached light wrapper ([actor+0x78], int at +4) and writes the float at the wrapper's light object +0xd4 = 3.0 / M (float 3.0 at 0x746488; 1.0 / M x 3). With M = 0 it writes 0.1 instead. This +0xd4 is the light's attenuation/dimming term (smaller for stronger Light), so the visible radius grows with M roughly as M / 3 in that term's units; no other formula for a radius exists in this handler and no GMST is read. [M: the use of +0xd4 inside the NiLight update was not traced]
  - 0x5623c0(actor, colour): ADDS the colour to the light's current colour (light object +0xb8, +0xbc, +0xc0) and stores the sum; if the new sum is exactly all zero it calls 0x562510 which tears the attached light down (releases the node). So two Light effects add their colours (it can exceed 1 per channel), and the removal happens when the summed colour returns to (0, 0, 0).
  - the actor's flag +0x10 bit 7 is cleared (0xffffff7f), and the model's scene is updated (0x6eb000).
- Expiry: the once-reversal calls the same handler with the reverse sign, subtracting the colour again (the colour/magnitude pair is stored per effect entry, as r45 section 3 describes); so the light disappears when the last Light effect on the actor ends. [M, from the add-then-zero teardown; the reversal call itself was not traced]
- It acts on ANY actor target (self or other), not only the player. Magnitude is the rolled Light magnitude (points); Resist Magicka is not consulted (no resist slot is passed: slot arg 0x1c table index, flag-only).

Night Eye (0x4610f0) [H on the value, M on the exterior use]
- Once-effect through 0x518460. Result magnitude M (> 0) on a target that is NOT the player: the effect entry's state (+0x14) is set to 7 at once (it ends immediately; NPCs get no night eye). On the player (or a negative reversal value): f = (rolled delta) x 0.01, clamped to [-1, 1]; new = current player night-eye value (player +0x5c8, getter 0x56b8a0) + f; the setter 0x56b830 clamps the stored value to [0, 1] (floor 0, ceiling 1) and, if the current cell is an INTERIOR, re-applies the cell lighting at once (0x48a2d0).
- So Night Eye 100 or more = value 1.0 (clamp per application, and clamped again in the setter); several Night Eyes add. Undone at expiry by the same call with the negative delta.
- Readers of the value n: the interior lighting (0x48a2d0 around 0x48a3c4: each channel of the cell's ambient colour gets +n, written to the ambient light colour) ; ComputeAmbientColor 0x43ef80 (exterior ambient, +n added at 0x43f513); UpdateSkyAndWeatherPerFrame (0x4105c6); IsActorInDarkness 0x524d3c (the NPC light-equip test). Script opcodes also read/write it (0x50757a, 0x508199: Get/Set night-eye style opcodes in the dispatcher).

Preview change: the Preview has neither effect (r45 section 7 listed them as missing). If added: Light = a tint + attenuation term 3 / M on the target's light with colour add/zero-teardown; Night Eye = player-only value n = clamp(sum of magnitude / 100, 0, 1) added to the ambient colour of the cell (interior ambient and exterior computed ambient) and used by the actor-in-darkness test; NPC targets ignore it.

## 7. SayDone (0x111C, case 0x50b9a1)

[H] Needs the executing ref (ECX = [0x7cebec] non-null, else it does nothing and the result stays at the default 0). It asks the ref for its attached animation/sound controller: 0x4e4ce0 walks the ref's attachment list (+0x44) for the node of kind 0 and returns its object. With a controller: result = 1.0 when that object's float at +0x2ec equals exactly -1.0 (nothing being said), else 0.0 (0x50f560 is just a read of +0x2ec). Without a controller (statics, lights, containers/activators with no animation attachment, and any ref whose attachment is not loaded) the script is KILLED: 0x4fd9c0 is called with the script, the format string at 0x7b045c, and the ref's id (vfunc +0x20); it logs `SayDone needs to have animation on "<id>"` followed by the `Current Cell Info: ...` line (the common script-error logger 0x477400 / message 0x40f970) and sets the script's size field +0x3c to 0, so the script never runs again that session (same dead state as "Need to add RunFunction code", r43 section 1). The result of that call is 0.
Preview change (73_wg_scripts.js line 586, saydone): keep `soundOn` for the done test, and when the executing ref is not an NPC/creature (no animation: statics, lights, activators without an animation, containers) mark the script dead and log that exact text instead of returning 1. A ref in an unloaded cell is also "no controller", but the Preview only runs loaded cells.

## Concrete changes for Wraithguard's Preview (summary, ranked)

1. 73_wg_scripts.js `getdetected` (line 589): flip it to the game rule (subject = the refid parameter, observers = every non-allied NPC with LOS within the view distance, sneak roll only when the subject is the player; section 3). Medium effort, fixes a wrong-direction bug.
2. `placeatme` / `placeatpc` (lines 682-693): drop the cap of 20 (or label it), put copies in the PLAYER's cell (`cellOf(at)` becomes the current cell), start the placed ref's script, enable placed actors, allow PlaceAtPC with no executing ref, try the directions 0 -> 3 -> 1 -> 2 when blocked and fall back to the anchor position. Add `placeitem` / `placeitemcell` (x, y, z, z-angle in degrees; exterior cell = floor(x / 8192), floor(y / 8192); section 2).
3. `saydone` (line 586): a ref without an animation controller kills its script with the exact log text (section 7).
4. `getcurrentaipackage` (line 616) and the `AI` table (line 126): no change; the table is the loaded-actor numbering. Add a comment citing section 1 (and that an unloaded actor would give 1..5).
5. 77_wg_ai.js guard rule: the "pursuit float" is the CharGenState global (always -1 in play); the real gate is the player's `confronted` flag (+0x668) plus a non-zero bounty; the arrest dialogue opens once at 128 units with LOS (section 4). r42 section 1.4 rule 4 and r39_settle text should be corrected the same way.
6. Jump (no Preview model): use G = -627.2; vz = (v3 + 627.2) / 3 (section 5).
7. Light / Night Eye: not in the Preview; formulas in section 6 if the magic panel gets them.

Corrections to older notes: r39_settle lines 91-92 (runtime package kinds 2 = Escort, 3 = Follow, not the reverse); r42 1.4 rule 4 and r43 line 560 (GetCurrentAIPackage numbering decoded); r45 5.2 (G = -627.2, resolved); r45 table rows 41 and 43 (Light and Night Eye bodies now read).
