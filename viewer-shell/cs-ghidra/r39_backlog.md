# r39: backlog of older medium / low / unresolved findings (Morrowind.Original.exe unless marked)

Method: all notes r1-r38 and q1-q7 grepped for medium, medium-low, low, "not read", "not traced", "unresolved", GUESS; ranked by
how much Wraithguard code cites the note (grep of viewer-shell for the note number); then re-read in the unpatched game
(`/Morrowind.Original.exe`) through callers, field writes, vtable slots and constant tables. No decompiled code is pasted.
Ghidra was reachable (own tab "tab-3"). **Disclosure:** one call to `disassemble_bytes` (0x4811a0-0x48125f, POST) was made by mistake while
reading raw code that has no function; that endpoint can create instructions. It was not repeated; nothing else was written. The CS-side
GUESS sample (14 functions) was read in `/TES Construction Set.exe`; every other item is the unpatched game.

Result: 15 findings settled to HIGH (S1-S15) plus the GUESS name check (S16), 10 left below HIGH with the reason (U1-U10), and a name check of 40 GUESS_ functions (see
`r39_backlog_names.tsv`). Wraithguard changes are listed per item as file:line.

## Settled (ranked by Wraithguard reliance)

### S1. Backward walking and strafing (r16 5c; was medium / medium-low) -> HIGH
- Integrator 0x53e270 (IntegrateActorMovement). The actor's 3x3 basis is copied out column-wise: column 0 (side axis) is scaled by speed x 0.75
  (constant 0x746920 = 0.75, read), column 1 (facing) by speed x 1.0, the up component by 0.35. Forward flag (bit 0 of the movement word) takes the
  facing vector unscaled; backward flag (bit 1) takes the facing vector x 0.75 negated (0x53e6e6-0x53e737); left (bit 2) subtracts and right (bit 3) adds
  the side vector (0x53e77f-0x53e7c8). Backward = 0.75 of forward, strafe = 0.75, both literals in code, not GMSTs.
- On ordinary ground the forward and side parts are simply summed: no re-normalisation (the unit-vector rescale at 0x53e92a+ is only the
  swim/flying/near-water branch). So forward+strafe is 1.25 long, not 1.
- WG: `ui/src/06_gl.js:8211` applies `strafe` only when neither W nor S is held, and `:8205-8213` normalises the diagonal (`s=top/wl`); `71_wg_walk.js:125,142` carry
  `strafe:0.75` but no backward factor. Differs: add `back:0.75` (S alone, or S with A/D: S term 0.75 and the side term 0.75 each) and drop the diagonal normalisation
  on the ground (keep it for fly/swim). Air control (new; scaling read, bit meaning inferred from the jump routine = medium; 0x53e7cc-0x53e85e): when movement bit 12 or 14 is set (the airborne bits; the jump routine refuses to start while either is set) the horizontal result is multiplied by min(1, fJumpMoveBase [0x3c5 = 965] + fJumpMoveMult [0x3c6 = 966] x Acrobatics (skill 0x14) x 0.01 (constant 0x746608)). WG: `06_gl.js:8214-8216` uses a fixed in-air response (1-exp(-1.5 dt)); `fJumpMove*` is not read anywhere in `ui/src`: add the factor to the in-air speed cap.

### S2. Jump launch split (r16 5a; "medium on the 0.707 split") -> HIGH
- Launch 0x541ca0: vz = (x - settings+0xc) x 0.3333 (0x74ae1c). Standing jump: the velocity delta is (0, 0, vz) (0x541f09 stores vz; the walk/run branch is skipped when movement bits 0x100/0x200 are clear).
  Walking or running (bit 8 or bit 9 of the movement word, tested at 0x541f0d-0x541f1d): direction = unit vector of the HORIZONTAL part (x,y) of the vector at the actor node's +0x74
  (zero if shorter than 1e-6); z = vz x 0.707, horizontal = direction x vz x 0.707 (0x74ae18 = 0.707 read). Then FUN_0055eba0 (instant velocity, zero) and
  FUN_0055e7a0 (add velocity delta) are called and the jump fatigue cost FUN_00527a60 runs.
- WG: `06_gl.js:8237` comment and `71_wg_walk.js:114-115` already say 0.707/0.707 along the move direction: matches. One detail: the game's direction is the horizontal motion vector of the
  node (the velocity the physics object has), not the key direction; for a stationary actor with a walk flag the horizontal part is 0 and only 0.707 x vz goes up. Add that to the comment only.

### S3. Gravity, terminal speed and the fall chain (r26 8 medium-high, r28 3 medium on order, r25 "low") -> HIGH
- Physics settings object built at 0x563240 (the object at game+0x5c): +4,+8 = 0, +0xc = -627.2 (0xC41CCCCD), +0x18 = -4005.5 (0xC57A5800); +0x20 = 46.0 (float at 0x7b2024) and +0x1c = cos(46 deg).
- Per frame, FUN_0055edd0 (0x55edd0; actor physics update): if the game "may move" byte (+0xd8) is set and the controller's flags bits 4 and 5 are set it builds (frame time x settings +4, +8, +0xc)
  and passes it to FUN_0055e7a0 ("UpdateConstantVelocity" string): adds the delta to the constant velocity (+0x3c..), clamps z at settings+0x18, then sets velocity on the physics object (0x50e040).
  So the fall is Euler: v += g x dt, floored at -4005.5; the jump adds its launch through the same routine (0x542007). (r28's "order add gravity then move": read, high.)
- WG: `71_wg_walk.js:58-59` GRAVITY 627.2 / TERMINAL_FALL 4005.5 match; `:139-140` (x+GRAVITY)/3 matches. New: the walkable-slope constants (46 degrees, +0x20/+0x1c) are stored next to gravity; WG has no slope-limit constant in the walk code (not searched for use sites: role of 46 as max walk slope is medium).

### S4. Fatigue regeneration (r38 4 "the exe's was not read"; WG relies: `92_wg_combat.js:177-185`) -> HIGH, WG differs
- 0x5272c0 (called every frame from the actor update 0x524070 at 0x5242a2, actor vtables at 0x74ab6c, 0x74ae8c, 0x74afc4; skipped in states 0x12/0x13 dying/dead): when fatigue < max,
  fatigue += frame time x (fFatigueReturnBase [0x3f0] + fFatigueReturnMult [0x3f1] x Endurance current), clamped to max. No encumbrance term, no fEndFatigueMult.
- fEndFatigueMult [0x3f2] is used only in the rest/wait routine 0x52b610 (called from 0x56a620 and 0x6350b0): per rest hour = fEndFatigueMult x Endurance x (fFatigueReturnMult x (1 - current/capacity ratio at that call's `this`) + fFatigueReturnBase) x 3600 (the ratio operand is read from an unnamed helper 0x4012b0; role medium).
- Same frame update: when the actor runs (movement bit 9) fatigue falls by frame time x (fFatigueRunBase [0x3f9] + fFatigueRunMult [0x3fa] x burden ratio) through 0x527680.
- Fatigue reaching zero or below (0x527680, delta applied, flag arg zero) knocks the actor out: state byte +0xdd = 0xf, OnKnockout bit 0x20 set via 0x4e55a0, +0xdc = 0xe and the knock-out group; skipped if already dying/dead/knocked out or in the KnockOut group; the player is exempt when the settings flag at (game+0x2e4)+0x24 bit 2 is set (a cheat toggle; role medium).
- WG `92_wg_combat.js:183`: uses OpenMW's (base + mult x (1-enc)) x fEndFatigueMult x End. Replace with `(fFatigueReturnBase + fFatigueReturnMult x Endurance) x dt` (ESM 2.5 + 0.02 End = 3.5/s at 50), no encumbrance. Fix the comment at :177-178. `:239,243,250` clamp fatigue at 0 with no knock-out: add "fatigue <= 0 while not already down -> knocked out (OnKnockout)" if combat grows. The run drain is not modelled in `71_wg_walk.js`.

### S5. Death threshold (r38 3 "at or below 1.0, medium-high") -> HIGH, WG differs
- 0x524070 (actor update): health read from the stat at actor+0x2b4; FCOMP with 1.0 and test of the carry bit: dies when health is STRICTLY below 1.0 (and state is not 0x12/0x13). Then state 0x12, 0x401250(0,1) sets health to 0, plays the death routine.
- WG: `92_wg_combat.js:253` uses `D.hp - x.health <= 0`; change to `< 1` (a hit leaving 0 < hp < 1 kills in the game: hp is a float). Same in `73_wg_scripts.js` `hurt` if it tests <= 0.

### S6. NPC auto-equip, clothing rule (r37 3 "by value, medium"; r27 2 "clothing value: medium") -> HIGH, WG matches
- 0x4d9a20: for a CLOT item the compared quantity is the clothing object's virtual at vtable+0xa0 (class vtable 0x748634, built at 0x4a2c70; slot address 0x7486d4 -> 0x4adfb0) which returns the u16 at object +0xb0 = the record's value (CLDT type, weight, value, enchant). The item is worn only when it is strictly greater than the value of the item already in that clothing slot (slot byte at +0xa8). Beast races (race flag +0xd8 bit 1) skip a clothing piece only when it lists a foot part (0x0f or 0x10), NOT a head part; armor skips on part 0 (head) or 0xf/0x10.
- Armor: candidate rating (0x4a0fd0) must exceed the worn piece's and the unarmored floor (iBaseArmorSkill-style GMST 0x3e6 x 0x3e7 x skill^2: terms read, names not mapped).
- WG `src/cellviewer/commands.rs:3997` auto_equip: beast armor {0,15,16}, clothing {15,16}, `d.rank > v.0` strict: matches. No change.

### S7. Which enemy a fighting actor targets (r38 3 "the two disagree") -> HIGH, no disagreement
- 0x558b40 (called only from the combat-end routine 0x558720): re-pick = first enemy in list order that passes the validity test 0x5588f0, then set as target. 0x549fb0 (called each frame from the combat loop 0x559120): scans the whole list, keeps the nearest valid one within 4000 units (running minimum starts at 4000.0, `<=` so a later equal wins; 3D distance 0x53ad70); if the candidate is the current target its distance is reduced by a float held in the caller's object (r38 reads 128). No valid target -> 0x54a7a0 fallback, then end of combat.
- WG: `92_wg_combat.js` takes list order always. Differs only with 2+ enemies: during the fight use nearest valid within 4000 with the current target's distance minus 128; at a kill/lose use list order.

### S8. Constant-effect removal after combat excludes the player (r38 3 "medium-low") -> HIGH
- 0x558720: local flag = (actor kind byte +0x228 != 2); the removal 0x52d010 and the clear of +0x36e run only when it is true. Kind 2 is the player (same test in the movement code). So NPCs and creatures lose worn constant-effect effects at the end of every fight; the player does not. Also: combat-end flips a swimming actor to idle state 9 and a flying one to 0xd, clears the combat bit 0x10000 and the +0x1b8/+0x1bc/+0x1c0 AI objects.
- WG: nothing relies on it yet (no equipping in a fight); note stands.

### S9. Spell bolt speed setting (r37 "index 0x463 not mapped to a name") -> HIGH
- 0x463 = 1123 = `fTargetSpellMaxSpeed` in `/tmp/gh/gmst_index.txt` (the same table maps 0x3ee=1006=fFatigueBase, 0x3f0..0x3f2 = ReturnBase/ReturnMult/EndFatigueMult, 0x3f9/0x3fa = RunBase/RunMult, all verified against the code read here). WG `73_wg_scripts.js:1762,2019` already name it: matches.

### S10. Special animation slot (r28 "medium-low", r29 "not found; do not claim it") -> HIGH, found
- Slot requests are a 3-entry array in the actor animation controller (stride 16 from +0xa4: group byte, mode word, loops; slot 2 = +0xc4/+0xc8) applied by 0x540a90's slot loop (0x540ed0-0x540f37). The group chooser is FUN_0053fba0 (0x53fba0-0x5409e9, 3658 bytes); it writes slot 2 alone in two places:
  - 0x53fc60-0x53fc72: when the actor's defence byte +0xde == 2 and the controller timer (+0x14, reduced by frame time) falls below 0: slot 2 group = 0x90 = 144 "Shield" (mode 1) and actor +0xe3 = 0x90. (+0xde = 2 is set by the attacker's swing release, r29.) So Shield is the block animation, on Special only, delayed to land on the hit.
  - 0x54082e: when a light is equipped (actor+0x394 non-null), spell-ready bit 14 clear, and (weapon-drawn bit 13 clear, or +0x388 non-null): slot 2 group = 0x12 = 18 "Torch".
  - Default fill (0x540762-0x5407ba): if slot 2 holds no group it copies slot 1's, else slot 0's; attack/cast/hit groups (0x2a, 0x22, 0x23, 0x29, 0x13...) are written to all three slots (0x53ffbb-0x540100).
- Names verified in the group name table at 0x78a970: index 18 Torch, 34 KnockDown, 35 KnockOut, 128 SpellCast, 144 Shield.
- WG: `viewcore/src/anim.rs:19` ("Which groups the game plays on Special alone was not found") and `:7-11`, `:40-43`, `:52`: reword: Special carries Shield (144) while blocking and Torch (18) while a light is carried (not in spell stance); otherwise it mirrors Upper. `viewcore/src/npc.rs:962` area (torch replaces shield at night): the game plays Torch on Special rather than swapping meshes; r29's recommendation to hide shield/torch with two-handed weapons stays.

### S11. Region weather pick at load (r25 "medium (read as assembly)") -> HIGH, plus a new condition
- Code at 0x4811a0-0x481229 (no Ghidra function): sum the ten signed chance bytes (+0x50..+0x59); if the sum is not 100 log the string at 0x789f84; ONLY IF the region's current-weather field (+0x74) is -1: roll = rand() % 100 (signed IDIV), walk the slots adding each byte, the first slot where roll < running total (unsigned compare) becomes the current weather; if the sum is below 100 and the roll is past it, nothing is set (field stays -1); then the region's vtable slot +0x14 is called with 1.
- WG `editcore/src/verify.rs:871` message ("only log it and load the region") is right; add: below 100 a roll past the sum leaves the region with no weather picked at load; above 100 the last slots never occur.

### S12. KnockedDown / KnockedOut state tests (r10 line 53 "FUN_005275d0/f0") -> HIGH
- 0x5275d0 true when state byte +0xdd == 0x0e or (state 1 and +0xe2 == 34 = KnockDown group); 0x5275f0 true when +0xdd == 0x0f or (state 1 and +0xe2 == 35 = KnockOut). 0x527580 (CanActorAct): fatigue >= 0 and none of those states. Names in `names.tsv` ("StateBlockingSpeech") are wrong: see names file. WG: `92_wg_combat.js:104` (`D.dead || D.down`) matches the evasion rule.

### S13. Render-window FOV convention (r3 3 "medium for 53 degrees") -> HIGH
- Game 0x404960 and CS 0x40be60 write the same NiCamera frustum fields (+0x100 left, +0x104 right, +0x108 top, +0x10c bottom, +0x110 near, +0x114 far). The game computes right = tan(fov/2) from a 75-degree-class field, so extents are at unit distance; the CS writes +-0.5 literals (top = h/w x 0.5; near = max(12, far/10000 (0x6cac24)) floored by the constant at 0x6cac20) -> 2 x atan(0.5) = 53.13 degrees horizontal. WG `06_gl.js:8076`, `ui/tests/editor/fov.test.js:2,25`: matches.

### S14. Frame / script interplay facts used by r12 (IF/WHILE stack sizes, r12 row 16 "sizes not read") -> HIGH (as "unreachable")
- The run-time arrays are the if-flag array at 0x7cead0 (index 0x7cebd0) and while arrays at 0x7ce91c (start pcs) / 0x7ce944 (flags) (index 0x7cebd4); the while arrays hold 10 entries (0x28 bytes between them). The only increments (0x500510 at 0x50073a and 0x5007dc) carry no bound check; the OVERFLOW/UNDERFLOW strings (0x7ac894-0x7ac8f4) are only entries of the error-name table at 0x7a9200-0x7a9210. The compiler already refuses more than 9 nested levels (r5), so run-time overflow cannot be reached by compiled scripts. WG `check.rs:792` CS_MAX_NESTING stays right.

### S15. Moved-reference compare ignores the master byte (r25-10 "not read") -> HIGH, WG matches
- `gardenfell-tes3/src/esp.rs:222-224` documents the mismatch as comparing the reference index alone; `world.rs:307-317` `drop_mismatched_move`. Same as the game's low-24-bit compare (r25). No change.

### S16. GUESS name check: 40 functions read; 30 confirmed, 8 corrected, 2 left medium. See `r39_backlog_names.tsv`.
Notable corrections that change how older notes read: `GUESS_GetReferenceHeadController` (0x4e4ce0) is the reference's ANIMATION CONTROLLER (attachment type 0; the animation request routine is called on it); `GUESS_RollPercentChance` (0x47b3b0) is the game's lazily seeded `rand()`; `GUESS_ClampActorFatigue` (0x527680) applies a fatigue delta and knocks the actor out at <= 0; `GUESS_IsActorStateBlockingSpeechA/B` are KnockedDown / KnockedOut; CS `GUESS_IsValidBookTextCharA` takes a whole string and validates markup, only B takes a char.

## Left below HIGH (why)

| # | Old note | Old conf | Now | Reason / what is missing |
|---|---|---|---|---|
| U1 | r12 28 GetSecondsPassed | medium | medium | 0x50f590 returns the float at game+0x2c (read). All gameplay uses it as the frame time (gravity, movement, fatigue regen read above). Writer not found: scanned the frame function 0x41aaf0 (no store) and its 71 callees' decompiles (none store +0x2c of the game object); the writer sits behind a function pointer/import or in the menu loops. Whether it is 0 in menus stays open. WG: no change (`Doc only`). |
| U2 | r23 sun light direction (x,75,-100) | medium-low | medium-low | The matrix column 1 holds the vector; which NI axis the engine's directional light reads (X in Gamebryo; the D3D light fill was not located in the renderer 0x64e000-0x66f000). WG `25_sky.js` sunDir/sunLight: leave as is. |
| U3 | r30 Ability/Disease no timeout; Power cooldown; Reflect only when +0x14==0 | medium | medium | 0x514380 (37 KB) tests the source type (+0xa4: 1 spell, 2 enchant, 3 alchemy) and the spell type (+0x30: 0 spell, 5 power) at 8 sites; consistent with "types 0 and 5 get the cost/chance/duration handling" but the duration clip site was not isolated. WG: scripted Cast rules (r30 7-9) unchanged. |
| U4 | r16 swim footstep ids | low | low | SNDG types 2/3 played by a routine not found (0x46f4e0 ignores them). WG `71_wg_walk.js:311-325` adds "Swim Left/Right" (OpenMW). |
| U5 | r16 faction-rank term / no-NPDT default in disposition | medium / low | unchanged | not re-read (WG does not use the term). |
| U6 | r26 detail-map UV set; root-node transform setter; NiVertexColorProperty default | low / medium-low | unchanged | writer is a virtual call; renderer stage-index mapping not found. WG comments should say "unverified" (`nif.rs` 2488, 3136). |
| U7 | q3/q6 book text high-bit bytes | unresolved | unresolved | valid char = isalnum or (not < 0x20 as SIGNED char and not 0x7f). Bytes 0x80-0xFF are negative, so they fail the second test and pass only if the CRT's isalnum returns nonzero for them (locale/CRT dependent; not testable statically). WG `verify.rs:795` should not warn on high-bit bytes. |
| U8 | r38 StopCombat 0x5564f0 "appears to end every actor's fight" | medium | medium | not re-read. |
| U9 | r37 RaiseRank saved or not; "Ring: exe two" | medium | medium | not re-read. |
| U10 | r16 water test in footsteps (0x529540) | medium | medium | reads the cell water flag and level; the player-in-water branch via 0x48e350 not traced. |

## Ranked WG changes
1. `92_wg_combat.js:177-185` fatigue regeneration (S4). 2. `92_wg_combat.js:253` death at health < 1 (S5). 3. `06_gl.js:8205-8213` + `71_wg_walk.js:125,142` backward 0.75, no diagonal normalisation on the ground (S1). 4. `viewcore/src/anim.rs:7-19,40-52` Special slot comment (S10). 5. `92_wg_combat.js` target pick by distance in the fight (S7). 6. `verify.rs:871` weather-chance message (S11). 7. fatigue <= 0 knock-out when combat grows (S4).
