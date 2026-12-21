# r40_mcp_b: Code Patch changes in the second half of the changed-function list (0x52e200-0x725de0) and the two added-code blocks (2026-12-14)

Read-only pass through Ghidra (`/Morrowind.Original.exe` = unpatched, `/Morrowind.exe` = Code Patch 2.5 build). Facts in my own words; no decompiled code copied.

## How far each row can be trusted

The Ghidra server offered no byte-diff tool, so rows rest on four kinds of evidence, shown in the `basis` column: **D** = I decompiled the function in both builds and diffed the logic; **C** = I read the patch's added routine (cave) that the function calls, plus its caller list; **N** = an earlier note (r34, r35, r37, r38, r39) already read it; **I** = inferred from the neighbouring functions, the changed-byte count and the fix list only (the function body was NOT read). Only D/C/N rows say what the patched game does; I rows only narrow the fix to a family and are marked low. Of 158 functions, 35 rows are D/C/N at medium or high confidence (these say what the patched game does), 35 more are D/C/N at low confidence, and 88 are I rows; the rest (mostly UI, rendering, audio, 0x58-0x6c) are I rows. Nothing was written to either program.

Both added-code blocks are mostly small stubs reached by a call or jump the patch plants in a function; their role is the fix of that function. Block 1 (0x736200-0x736fff, 3584 bytes) and block 2 (0x7457b0-0x745ff8, 2121 bytes) each hold dozens of small stubs (Ghidra lists them as functions). Cave stubs with no callers (e.g. 0x736680, 0x7366b8, 0x7366e8, 0x736ae0-0x736b10, 0x736b40, 0x736ba8, 0x736e00, 0x736e48, 0x736ec0, 0x736ee0, 0x745ae8, 0x745b78, 0x745dc0, 0x745e70, 0x745f00, 0x745f50, 0x7451c0 and the larger 0x745030-0x745550 routines) are entered by patched jumps Ghidra did not turn into references; those that belong to the first half are in the other note. 0x745b78 is the PlayGroup/LoopGroup routine (r37, fix 132).


## Fix 4 Calendar fix

| address | function (patched build) | other fix candidates | unpatched game | patched game | Preview-relevant | confidence | basis |
|---|---|---|---|---|---|---|---|
| 0x60d580 | FUN_0060d580 | 4 (calendar) | date display / parse (203 bytes differ) | cave 0x745e30 tests a name against 12 consecutive month-name settings (0x5c7-0x5d2): twelve months incl. Morning Star | yes (calendar if the Preview shows dates/Month global) | medium | C |

## Fix 11 Show transparent clothes in the inventory

| address | function (patched build) | other fix candidates | unpatched game | patched game | Preview-relevant | confidence | basis |
|---|---|---|---|---|---|---|---|
| 0x5cd2a0 | FUN_005cd2a0 | 11 | paper doll draw | cave 0x736628 sets a global render flag (0x77445b = 1) around the draw call | no (Preview draws clothes from NIF alpha as is) | medium | C |
| 0x6acfc0 | FUN_006acfc0 | 11 / 35 family | render dispatch for a skinned geometry | calls the render functions 0x6aeb80 and 0x6aef90 | no | low | D |
| 0x6aeb80 | FUN_006aeb80 | 11 (paper doll alpha) | skinned render setup | cave 0x736400: if the paper-doll flag bit 0 is set enables alpha test state (render state 0x1b read, states 0xf,0x18,0x19 set); bit 1 branch alpha blend | no | medium | C |
| 0x6aef90 | FUN_006aef90 | 11 (paper doll alpha) | skinned render setup | cave 0x7362f8 (tail call to a virtual, +0x118) and 0x736400 | no | medium | C |
| 0x6c2680 | FUN_006c2680 | 11 | material set-up | cave 0x736600: sets bit 1 of the render flag when the material alpha is not 1.0, else clears bit 1 | no | medium | C |

## Fix 23 Inventory bugs fix

| address | function (patched build) | other fix candidates | unpatched game | patched game | Preview-relevant | confidence | basis |
|---|---|---|---|---|---|---|---|
| 0x5b7040 | FUN_005b7040 | 23 (low) | inventory/barter | calls cave 0x745f90 (refresh of the inventory menu when its container matches) | no | low | C |

## Fix 24 NPC potion use AI

| address | function (patched build) | other fix candidates | unpatched game | patched game | Preview-relevant | confidence | basis |
|---|---|---|---|---|---|---|---|
| 0x5386b0 | FUN_005386b0 | 24 | NPC low-health branch: if health fraction < 0.5 try three restore items | same, then jumps to the patch's routine (cave 0x736da0): if the other stat (+0x2c0, magicka) fraction is below the limit it tries two more item kinds (0x51, 0x4c) | yes (NPC potion use, if the Preview models AI items) | medium | C |
| 0x538f00 | ChooseCombatAction | 24 | NPC chooses weapon/spell/flee; drinks any ready potion every call | calls cave 0x736d60/0x736d88: a cooldown stamp (clock byte compare, 6-tick gap) before a potion may be drunk and set after | yes (potion cadence) | medium | C |

## Fix 29 Particle effects fix

| address | function (patched build) | other fix candidates | unpatched game | patched game | Preview-relevant | confidence | basis |
|---|---|---|---|---|---|---|---|
| 0x709710 | FUN_00709710 | 29 (low-medium) | particle / matrix update | cave 0x736f40: normalizes three axis vectors (removes scale from the rotation) before the base call | yes (particles on scaled weapons: Preview attaches them correctly already) | low | C |

## Fix 30 Projectile aiming fix

| address | function (patched build) | other fix candidates | unpatched game | patched game | Preview-relevant | confidence | basis |
|---|---|---|---|---|---|---|---|
| 0x572970 | MobileProjectile_Launch | 30 | projectile launch aims along the aim vector | calls cave 0x7363c0: normalizes the horizontal aim components and scales the rest, then continues | no (Preview has no projectiles) | medium | C |

## Fix 33 Training price/stats fix

| address | function (patched build) | other fix candidates | unpatched game | patched game | Preview-relevant | confidence | basis |
|---|---|---|---|---|---|---|---|
| 0x617b20 | FUN_00617b20 | 33 (training price / limit) | training menu: price and limit from the current (fortified/drained) skill | cave 0x736760: reads the base value of the skill (vfunc 0xd0, field +4) | no (no training in Preview) | medium | C |

## Fix 34 Travel price fix

| address | function (patched build) | other fix candidates | unpatched game | patched game | Preview-relevant | confidence | basis |
|---|---|---|---|---|---|---|---|
| 0x619170 | FUN_00619170 | 34 (travel price) | travel fare: guides use the base price, passenger count miscounted | price uses the adjusted price per passenger, counting the group (r39_settle) | no | medium | N |

## Fix 40 Strength-based hand to hand damage

| address | function (patched build) | other fix candidates | unpatched game | patched game | Preview-relevant | confidence | basis |
|---|---|---|---|---|---|---|---|
| 0x54d0d0 | FUN_0054d0d0 | 40 | contains GetFistMinDamage/GetFistMaxDamage: damage from skill only | each calls cave 0x736ce0: multiplies the result by Strength (+0x25c) and two constants, then rounds (fix 40 scale: vanilla value at 40, up to 2.5x at 100; r48 read the constants 0.25 and 0.1 and the raw current Strength float +0x25c: factor Strength/40) | yes (hand-to-hand damage; no combat in Preview yet) | high | C |

## Fix 65 Soulgem value rebalance

| address | function (patched build) | other fix candidates | unpatched game | patched game | Preview-relevant | confidence | basis |
|---|---|---|---|---|---|---|---|
| 0x5a46e0 | FUN_005a46e0 | 65 (low) | item value/price (barter or tooltip) | calls cave 0x73658c (a cubic-in-size value curve: x^3 * k1 + x * k2) | no | low | C |

## Fix 71 Swift casting

| address | function (patched build) | other fix candidates | unpatched game | patched game | Preview-relevant | confidence | basis |
|---|---|---|---|---|---|---|---|
| 0x54a180 | SheatheOrReadySpell | 71 (swift casting, NPC part) | if the weapon-drawn flag (+0x10 bit 13) is set: state 9 (sheathe) and return false, else ready spell state 0xc | that first branch is gone: an NPC with a drawn weapon goes straight to the ready-spell state | yes (NPC casts with a weapon drawn) | high | D |
| 0x568910 | FUN_00568910 | 71 (and 76) | spell-ready flag (+0x10 bit 14) handling; hides held shield/torch (r29) | calls caves 0x7459a0 (clears a field when the stance byte is 1) and 0x745a10 (frees a held object) : stance/ready-magic handling | yes (readying magic/weapon stance) | low | C |

## Fix 74 Game formula restoration

| address | function (patched build) | other fix candidates | unpatched game | patched game | Preview-relevant | confidence | basis |
|---|---|---|---|---|---|---|---|
| 0x556660 | ComputeSwingDamage | 74 | weapon damage x (0.5 + 0.01 x Strength) | x the helper (fDamageStrengthBase + 0.1 x fDamageStrengthMult x Strength); equal at default settings | yes (combat damage, if modelled) | high | D |

## Fix 84 Service refusal filtering

| address | function (patched build) | other fix candidates | unpatched game | patched game | Preview-relevant | confidence | basis |
|---|---|---|---|---|---|---|---|
| 0x5beffa | GUESS_ShowServiceRefusal | 84 | dialogue service refusal: one shared refusal flag (0x11) | one byte per service site: the refusal is tested per service type (barter, spells, training, travel, repair, ...) | yes (refusal filtering by service; dialogue) | medium | N |
| 0x5bf15a | FUN_005bf15a | 84 | dialogue service refusal: one shared refusal flag (0x11) | one byte per service site: the refusal is tested per service type (barter, spells, training, travel, repair, ...) | yes (refusal filtering by service; dialogue) | medium | N |
| 0x5bf23a | FUN_005bf23a | 84 | dialogue service refusal: one shared refusal flag (0x11) | one byte per service site: the refusal is tested per service type (barter, spells, training, travel, repair, ...) | yes (refusal filtering by service; dialogue) | medium | N |
| 0x5bf31a | FUN_005bf31a | 84 | dialogue service refusal: one shared refusal flag (0x11) | one byte per service site: the refusal is tested per service type (barter, spells, training, travel, repair, ...) | yes (refusal filtering by service; dialogue) | medium | N |
| 0x5bf41a | FUN_005bf41a | 84 | dialogue service refusal: one shared refusal flag (0x11) | one byte per service site: the refusal is tested per service type (barter, spells, training, travel, repair, ...) | yes (refusal filtering by service; dialogue) | medium | N |
| 0x5bf4fa | FUN_005bf4fa | 84 | dialogue service refusal: one shared refusal flag (0x11) | one byte per service site: the refusal is tested per service type (barter, spells, training, travel, repair, ...) | yes (refusal filtering by service; dialogue) | medium | N |
| 0x5bf60a | FUN_005bf60a | 84 | dialogue service refusal: one shared refusal flag (0x11) | one byte per service site: the refusal is tested per service type (barter, spells, training, travel, repair, ...) | yes (refusal filtering by service; dialogue) | medium | N |

## Fix 85 Armor indicator fix

| address | function (patched build) | other fix candidates | unpatched game | patched game | Preview-relevant | confidence | basis |
|---|---|---|---|---|---|---|---|
| 0x5ce130 | FUN_005ce130 | 85 (armor indicator) | inventory menu refresh: armor rating text updated only on equip/unequip | calls cave 0x736be0 (compute rating, then the text refresh 0x5cc910) and 0x736ed4 (sets a force flag 0x7b6d04 then the refresh): the rating is recomputed every open | no | medium | C |

## Fix 89 Vanity camera lock

| address | function (patched build) | other fix candidates | unpatched game | patched game | Preview-relevant | confidence | basis |
|---|---|---|---|---|---|---|---|
| 0x542570 | GUESS_UpdatePlayerCameraFov | 89 (vanity camera lock), 45/130 candidates | player camera and FOV update; vanity camera key held | calls cave 0x745aa0: key-state test XOR a global flag (0x7d00c4) so a tap toggles the state | no | low | C |
| 0x542e60 | FUN_00542e60 | 89 / 130 / 133 | third-person camera offset update | cave 0x745e24 multiplies a distance by a field of the world controller (+0xec) | no | low | C |

## Fix 94 Book and scroll scaling fix

| address | function (patched build) | other fix candidates | unpatched game | patched game | Preview-relevant | confidence | basis |
|---|---|---|---|---|---|---|---|
| 0x5ec250 | FUN_005ec250 | 94 (book/scroll scaling) | book/scroll layout scaled by screen width | calls caves 0x736d00 and 0x736d14: float formulas (x*k + c) * a global scale (screen-height based) | no | low | C |

## Fix 96 Weapon reach issues

| address | function (patched build) | other fix candidates | unpatched game | patched game | Preview-relevant | confidence | basis |
|---|---|---|---|---|---|---|---|
| 0x5584c0 | GetAttackReach | 96 (low part: 71) | weapon reach: a melee weapon reach of 1.0 or less returns 1.0; fist reach used when no weapon and no selected spell (+0x378 empty) | reach below 1.0 is returned as is (no clamp); fist case tests the action state (<10) instead of the empty spell | yes (AI approach/attack distance) | high | D |

## Fix 99 Light spell fix

| address | function (patched build) | other fix candidates | unpatched game | patched game | Preview-relevant | confidence | basis |
|---|---|---|---|---|---|---|---|
| 0x562490 | GUESS_SetLightRadiusFalloff | 99 (or 27) | sets a light's attenuation: linear term (1/radius) x 3 | quadratic term 10 / radius^2 instead (lower brightness; the Light effect dim-down) | yes (Light spell / carried light intensity, if the Preview models Light effect) | medium | D |

## Fix 119 Creature voiceover enable

| address | function (patched build) | other fix candidates | unpatched game | patched game | Preview-relevant | confidence | basis |
|---|---|---|---|---|---|---|---|
| 0x530470 | FUN_00530470 | 119 | add an enemy and start combat: when the actor kind byte is not 1 (NPC) ... Attack voice line only for kind 1 | Attack voice line for every kind except 2 (the player), so creatures also speak | yes (voice line on combat start; creature case) | high | D |
| 0x5411c0 | BeginAttackSwing | 119 | Attack voice line only if the attacker kind is 1 (NPC) and the target is not a creature (kind != 0) | voice line for every attacker kind except 2 (player) with the same target test | yes (voice, creature case) | high | D |

## Fix 127 Map-texture conflict fix

| address | function (patched build) | other fix candidates | unpatched game | patched game | Preview-relevant | confidence | basis |
|---|---|---|---|---|---|---|---|
| 0x611d50 | FUN_00611d50 | 127 (map texture) low | texture load | cave 0x736200: if the texture size is within a limit (+0x20 vs +0x1c + 400) shows a message (0x5f90c0) | no | low | C |

## Fix 133 Reduce camera clipping

| address | function (patched build) | other fix candidates | unpatched game | patched game | Preview-relevant | confidence | basis |
|---|---|---|---|---|---|---|---|
| 0x5434f0 | GUESS_CameraBoomCollision | 133 | camera boom: casts two rays; the second ray (extra pass over hit objects whose flag lets them block) shortens the boom when NPCs/activators are in view | second pass removed, so only the first ray (static geometry) shortens the camera; 894 bytes vs 1017 | no | high | D |

## Fix 134 NPC minor behaviour fixes

| address | function (patched build) | other fix candidates | unpatched game | patched game | Preview-relevant | confidence | basis |
|---|---|---|---|---|---|---|---|
| 0x5357e0 | FUN_005357e0 | 134 | setter: store target when non-null | same decompile (2-line setter; 14 bytes differ in encoding) | no | low | D |
| 0x5363f0 | FUN_005363f0 | 134 (AIActivate ends properly) / 165 | AI package start: sets state, stops combat, copies the target's stored position from the package (+0x50) into the actor when present, else the actor's own | always uses the actor's position, then calls a virtual with (0,0); the +0x50 branch is gone | no | medium | D |
| 0x536480 | FUN_00536480 | 134 (AIActivate ends properly) / 165 | AIActivate update: when within 128 units activate the target; the done flag is not set | activates (with a new extra argument), clears the package target and sets the done flag (+0x30) so the package ends | yes (AIActivate package completes; Preview AI) | medium | D |
| 0x549da0 | UpdateFleeMovement | 134 (flee distance) | flee stops when distance to the foe reaches a threshold built from a combat-distance setting (idx 0x4b4), scaled by (idx 0x501 + 1) for an airborne foe, then compared to the attack reach, capped at 1000 -> infinite | threshold is the single setting idx 0x502 | yes (flee behaviour; Preview has flee state) | high | D |
| 0x54a670 | TryCastSelfSpell | 134 (cast-on-use recharge) | NPC casts its own spell/item; calls FUN_005264b0 before the cast animation | that call removed; after the cast calls cave 0x745fc0, which, when the source is an enchantment record (tag ENCH), starts its recharge | yes (NPC enchant use; recharge not shown) | medium | D |

## Fix 135 Ammo fixes

| address | function (patched build) | other fix candidates | unpatched game | patched game | Preview-relevant | confidence | basis |
|---|---|---|---|---|---|---|---|
| 0x590d90 | FUN_00590d90 | 135 (ammo tooltip damage) + 65/259 candidates | item tooltip builder; shows no damage for ammo | a tag test (cave 0x736670): AMMO is treated as WEAP so the damage range prints; also uses cave 0x73658c (soul-gem value curve) and cave 0x7457b0 (adds a row) | no | medium | C |

## Fix 136 Resolution options fix

| address | function (patched build) | other fix candidates | unpatched game | patched game | Preview-relevant | confidence | basis |
|---|---|---|---|---|---|---|---|
| 0x5fb660 | FUN_005fb660 | 136 (low) | options/resolution callback | cave 0x736ef3 stores a fixed pointer and returns | no | low | C |

## Fix 150 Shield hit location fix

| address | function (patched build) | other fix candidates | unpatched game | patched game | Preview-relevant | confidence | basis |
|---|---|---|---|---|---|---|---|
| 0x556f40 | ApplyHitFrameDamage | 150 (low) | hit frame: chooses the armor slot to damage, applies damage | calls cave 0x736348 (add-with-carry byte test) in the slot choice; likely the shield-slot redistribution | no | low | C |

## Fix 152 First person swim animations

| address | function (patched build) | other fix candidates | unpatched game | patched game | Preview-relevant | confidence | basis |
|---|---|---|---|---|---|---|---|
| 0x53ded0 | FUN_0053ded0 | 152 (low) | idle animation group: a swim-idle (group 0x0d) is chosen only when a virtual check (+0xac) is true | that check is dropped; swim idle chosen on the swimming flag alone | no | low | D |
| 0x53f2d0 | SelectMovementGroup | 152 (low) | movement group: the swim/ready branches (flag 0x800 and 0x30 block) require a virtual check (+0xac) | that check is dropped on the first two blocks (the later two keep it) | no (Preview picks walk/run groups only) | low | D |

## Fix 153 Mouse cursor movement fix

| address | function (patched build) | other fix candidates | unpatched game | patched game | Preview-relevant | confidence | basis |
|---|---|---|---|---|---|---|---|
| 0x59e0b1 | FUN_0059e0b1 | 153 (low) | menu input | 15 bytes differ | no | low | I |
| 0x59e120 | FUN_0059e120 | 153 | menu/cursor input: always repositions the cursor | cave 0x745b00: when a global bit (0x774469 bit 0) is set the reposition is skipped (cursor moves only while a menu is visible) | no | medium | C |

## Fix 186 Falling creatures collision fix

| address | function (patched build) | other fix candidates | unpatched game | patched game | Preview-relevant | confidence | basis |
|---|---|---|---|---|---|---|---|
| 0x552a40 | GUESS_ClampActorToGround | 186 (low-medium) | ground check range from a default (idx 0x7b1e1c); the actor can fall until it meets ground | for an actor with flag +0x08 bit 13 (flying) the check range is 128; plus signature/frame changes | no (Preview has no actor physics) | low | D |

## Fix 187 Morpher anim controller fix

| address | function (patched build) | other fix candidates | unpatched game | patched game | Preview-relevant | confidence | basis |
|---|---|---|---|---|---|---|---|
| 0x6b5640 | FUN_006b5640 | 187 (low) | controller update | cave 0x7364e0: after the base update, if the controller mode (+0x298) == 2 clears a timer field and sends message 0x1c | no | low | C |
| 0x6b6f70 | FUN_006b6f70 | 187 (low) | controller code | 4 bytes differ | no | low | I |

## Fix 190 Constant effect enchantments on NPCs fix

| address | function (patched build) | other fix candidates | unpatched game | patched game | Preview-relevant | confidence | basis |
|---|---|---|---|---|---|---|---|
| 0x558720 | FUN_00558720 | 190 | end of combat: calls the routine that strips each worn constant-effect enchantment (0x52d010) | that call removed (r37) | yes (constant effects stay after combat; Preview already shows the patched state) | high | N |

## Fix 191 NPC AI shield switch fix

| address | function (patched build) | other fix candidates | unpatched game | patched game | Preview-relevant | confidence | basis |
|---|---|---|---|---|---|---|---|
| 0x5379e0 | PickBestShield | 191 (or 142) | NPC shield pick: for non-NPC actors tests a flag at +0x30 of the equipped-weapon object | tests the flag at +0x34 instead; the rest is the same (Unarmored-skill threshold, best armor-rating shield) | no (Preview draws one fixed kit) | low | D |

## Fix 192 Spell area hit detection fix

| address | function (patched build) | other fix candidates | unpatched game | patched game | Preview-relevant | confidence | basis |
|---|---|---|---|---|---|---|---|
| 0x5702b0 | GUESS_CollectActorsInRadius | 192 | area-effect target list: an actor in the radius must also pass the can-act test (not knocked down/incapacitated) | that test is dropped; only the dead states (0x12/0x13) are excluded | yes (area spell hits knocked-down actors) | high | D |

## Fix 194 Magic effect retirement fix

| address | function (patched build) | other fix candidates | unpatched game | patched game | Preview-relevant | confidence | basis |
|---|---|---|---|---|---|---|---|
| 0x68fd60 | FUN_0068fd60 | 194 (or 92/21) | remove an old effect instance on a target | also calls UpdateActiveSpell(null) so the active-spell record retires at once | no | medium | D |

## Fix Unplaced (family guess only)

| address | function (patched build) | other fix candidates | unpatched game | patched game | Preview-relevant | confidence | basis |
|---|---|---|---|---|---|---|---|
| 0x52e200 | FUN_0052e200 | none found | hash-bucket remove (virtual compare, unlink, free) | same decompile in both builds (5 bytes differ; only call-frame/operand encoding) | no | low | D |
| 0x530a20 | ComputeFightScoreAgainstTarget | 179 or 134 (unplaced) | fight score (r27 formula) | same formula; the change is in the loop over the actor's allies (r34), which the Preview does not model | no | low | N |
| 0x530df0 | ComputeGreetingScore | unplaced | greeting score (r16) | 2 bytes differ; not read | no | low | I |
| 0x54a120 | FUN_0054a120 | none found (call-shape only) | if the actor state is 0x11 set 0; if 0 call FUN_0052ccb0 with the list head | same logic, shorter code (72 vs 93 bytes); the called function 0x52ccb0 also changed | no | low | D |
| 0x54ccc0 | GUESS_InitNpcStatsFromRecord | 74 or 124 (unplaced) | init NPC stats (Strength burden etc.) | 1 byte differs | no | low | I |
| 0x54d330 | GUESS_GetWeaponAnimationGroup | 76 or 132 (unplaced) | maps weapon type to animation group id (r5) | 108 bytes differ; not read | no | low | I |
| 0x550df0 | FUN_00550df0 | unplaced | combat/AI helper | 2 bytes differ; not read | no | low | I |
| 0x5568f0 | GUESS_ProcessWeaponHitResult | unplaced (22/111/135/150 candidates) | weapon hit resolution (r38) | 1 byte differs | no | low | I |
| 0x557840 | GUESS_TryKnockDownTarget | unplaced | knock-down test | 2 bytes differ | no | low | I |
| 0x5590e0 | FUN_005590e0 | unplaced (96/135 candidates) | fire the held projectile (r39) | 1 byte differs | no | low | N |
| 0x55a510 | FUN_0055a510 | unplaced | actor process step | 57 bytes differ; not read | no | low | I |
| 0x5616a0 | FUN_005616a0 | unplaced | mobile-object helper | 2 bytes differ | no | low | I |
| 0x5620d0 | FUN_005620d0 | 137/32 candidates (low) | on a state switch plays the damage/flag sounds scaled by stats / 250 | same, but the first sound volume is computed through cave 0x736cb0 (copies +0x5c to +0x22c; division by 250 via reciprocal) | no | low | D |
| 0x565090 | FUN_00565090 | unplaced (AI package event; r39_settle) | package event for mode 3 | 70 bytes differ; not read | no | low | I |
| 0x567990 | FUN_00567990 | unplaced | mobile helper | 36 bytes differ; not read | no | low | I |
| 0x56a620 | FUN_0056a620 | unplaced (hourly update, r39_down) | player hourly update (rest/wait timing) | 21 bytes differ; not read | no | low | I |
| 0x56ae70 | FUN_0056ae70 | unplaced | player update | 21 bytes differ; not read | no | low | I |
| 0x56bbe0 | FUN_0056bbe0 | unplaced | player update | 57 bytes differ; not read | no | low | I |
| 0x56f4d0 | GUESS_UpdateHeadTrackingForNearbyActors | 132 or 143 (unplaced) | loops actors and runs head tracking (r9) | the call to 0x564f60 is wrapped by cave 0x7362e0, which sets a global flag (0x7de9b8) around it | no | low | C |
| 0x57f610 | FUN_0057f610 | unplaced | UI/world helper | 5 bytes differ | no | low | I |
| 0x590560 | FUN_00590560 | unplaced (tooltips 70/106/135/176/259/273) | tooltip builder (178 bytes differ) | not read | no | low | I |
| 0x592db0 | FUN_00592db0 | unplaced (tooltip family) | tooltip builder | 84 bytes differ; not read | no | low | I |
| 0x594c10 | FUN_00594c10 | unplaced (UI) | menu element update (cave 0x745c80 sets a field of the world controller menu) | calls cave 0x745c80 | no | low | C |
| 0x596c50 | FUN_00596c50 | unplaced (UI) | menu code | 25 bytes differ | no | low | I |
| 0x599040 | FUN_00599040 | unplaced (UI) | menu code | 26 bytes differ | no | low | I |
| 0x599a30 | FUN_00599a30 | unplaced (UI) | menu code | 18 bytes differ | no | low | I |
| 0x59a240 | FUN_0059a240 | unplaced (UI; 290 bytes) | menu code (stats/magic menu region) | not read | no | low | I |
| 0x59ac20 | FUN_0059ac20 | unplaced (UI) | menu code | 3 bytes differ | no | low | I |
| 0x59ba70 | FUN_0059ba70 | unplaced (UI) | menu code | 3 bytes differ | no | low | I |
| 0x59c030 | FUN_0059c030 | unplaced (UI; 257 bytes) | menu code (map/stats region) | not read | no | low | I |
| 0x5a2f00 | FUN_005a2f00 | unplaced (UI; 269 bytes) | menu code | not read | no | low | I |
| 0x5a5430 | FUN_005a5430 | 105 or 58 (low) | menu action | calls cave 0x745da0 (message-display helper with defaults) | no | low | C |
| 0x5a6a60 | FUN_005a6a60 | unplaced (UI) | menu code | 9 bytes differ | no | low | I |
| 0x5a73d0 | FUN_005a73d0 | unplaced (UI) | menu code | 128 bytes differ | no | low | I |
| 0x5a74c0 | FUN_005a74c0 | unplaced (UI) | menu code | 2 bytes differ | no | low | I |
| 0x5a7750 | FUN_005a7750 | unplaced (UI) | menu code | 31 bytes differ | no | low | I |
| 0x5a8b10 | FUN_005a8b10 | unplaced (UI) | menu code | 4 bytes differ | no | low | I |
| 0x5a9330 | FUN_005a9330 | unplaced (UI) | menu code | 3 bytes differ | no | low | I |
| 0x5ac2a0 | FUN_005ac2a0 | unplaced (UI) | menu code | 2 bytes differ | no | low | I |
| 0x5ac520 | FUN_005ac520 | unplaced (UI) | menu code | 2 bytes differ | no | low | I |
| 0x5b4220 | FUN_005b4220 | unplaced (barter/inventory UI) | menu code | 58 bytes differ | no | low | I |
| 0x5b4790 | FUN_005b4790 | unplaced (barter/inventory UI) | menu code | 12 bytes differ | no | low | I |
| 0x5b4d70 | FUN_005b4d70 | 23/68/122 candidates | barter/inventory handling | calls cave 0x745950 (round a price-like float, at least 1) and 0x745fe0 (item flag test +0x34 bit 2 before the call) | no | low | C |
| 0x5b5d00 | FUN_005b5d00 | unplaced (barter UI) | menu code | 32 bytes differ | no | low | I |
| 0x5b67e0 | FUN_005b67e0 | unplaced (barter UI) | menu code | 8 bytes differ | no | low | I |
| 0x5b7330 | FUN_005b7330 | 68 or 170 (low) | barter result | calls cave 0x745970 (a -50 value passed to 0x52afd0, a first-half function) | no | low | C |
| 0x5be3d0 | FUN_005be3d0 | unplaced (dialogue UI) | dialogue code | 53 bytes differ | no | low | I |
| 0x5c19b0 | FUN_005c19b0 | 16/17/41/42/56/148/156 (spellmaker) | spellmaking menu code | 113 bytes differ; not read | no | low | I |
| 0x5c2990 | FUN_005c2990 | 16/17/41/42/56/148/156 | spellmaking/enchanting menu code | 1 byte differs | no | low | I |
| 0x5c3840 | FUN_005c3840 | 16/17/41/42/56/148/156 | spellmaking menu (286 bytes differ) | not read | no | low | I |
| 0x5c5490 | GUESS_UpdateEnchantingMenuCapacity | 43/57/14/151 family | enchant menu capacity (r17) | 1 byte differs | no | low | I |
| 0x5c6050 | FUN_005c6050 | 16/17/41/42/56/148/156/151 family | spellmaker/enchanting menu code | 27 bytes differ; not read | no | low | I |
| 0x5c6280 | FUN_005c6280 | 16/17/41/42/56/148/156/151 family | spellmaker/enchanting menu code | 5 bytes differ; not read | no | low | I |
| 0x5c6390 | FUN_005c6390 | 16/17/41/42/56/148/156/151 family | spellmaker/enchanting menu code | 1 bytes differ; not read | no | low | I |
| 0x5c69d0 | FUN_005c69d0 | 16/17/41/42/56/148/156/151 family | spellmaker/enchanting menu code | 1 bytes differ; not read | no | low | I |
| 0x5c6ca0 | FUN_005c6ca0 | 16/17/41/42/56/148/156/151 family | spellmaker/enchanting menu code | 4 bytes differ; not read | no | low | I |
| 0x5cb530 | FUN_005cb530 | 23/85 (low) | inventory menu | calls cave 0x745f90 | no | low | C |
| 0x5cbae0 | FUN_005cbae0 | 23/85/122 family | inventory menu code | 166 bytes differ; not read | no | low | I |
| 0x5cc720 | FUN_005cc720 | 85/23 | inventory menu | calls cave 0x745da0 | no | low | C |
| 0x5d0fc0 | FUN_005d0fc0 | 23/85/122 family (inventory/contents) | inventory / container menu | 27 bytes differ; not read | no | low | I |
| 0x5d1ad0 | FUN_005d1ad0 | 23/85/122 family (inventory/contents) | inventory / container menu | 6 bytes differ; not read | no | low | I |
| 0x5d1b40 | FUN_005d1b40 | 23/85/122 family (inventory/contents) | inventory / container menu | 75 bytes differ; not read | no | low | I |
| 0x5d3390 | FUN_005d3390 | 23/85/122 family (inventory/contents) | inventory / container menu | 6 bytes differ; not read | no | low | I |
| 0x5d46b0 | FUN_005d46b0 | unplaced (UI) | menu | calls cave 0x745c58 (builds a menu item with a fixed sub-type 0xe) | no | low | C |
| 0x5db2b0 | FUN_005db2b0 | unplaced (UI / widget / service menus) | UI code | 41 bytes differ; not read | no | low | I |
| 0x5deef0 | FUN_005deef0 | unplaced (UI / widget / service menus) | UI code | 3 bytes differ; not read | no | low | I |
| 0x5def50 | FUN_005def50 | unplaced (UI / widget / service menus) | UI code | 70 bytes differ; not read | no | low | I |
| 0x5e0aa0 | FUN_005e0aa0 | unplaced (UI / widget / service menus) | UI code | 3 bytes differ; not read | no | low | I |
| 0x5e1db0 | FUN_005e1db0 | unplaced (UI / widget / service menus) | UI code | 2 bytes differ; not read | no | low | I |
| 0x5e3070 | FUN_005e3070 | unplaced (UI / widget / service menus) | UI code | 2 bytes differ; not read | no | low | I |
| 0x5e7120 | FUN_005e7120 | unplaced (UI / widget / service menus) | UI code | 2 bytes differ; not read | no | low | I |
| 0x5e8de0 | FUN_005e8de0 | unplaced (UI / widget / service menus) | UI code | 20 bytes differ; not read | no | low | I |
| 0x5eefe0 | FUN_005eefe0 | unplaced (UI / widget / service menus) | UI code | 2 bytes differ; not read | no | low | I |
| 0x5f90c0 | FUN_005f90c0 | unplaced (UI / widget / service menus) | UI code | 64 bytes differ; not read | no | low | I |
| 0x5ffaa0 | FUN_005ffaa0 | unplaced (UI / widget / service menus) | UI code | 1 bytes differ; not read | no | low | I |
| 0x5ffcf0 | FUN_005ffcf0 | unplaced (UI positioning) | menu layout | cave 0x745d60: sets two layout offsets from the window controller and two -1.0 fields | no | low | C |
| 0x600180 | FUN_00600180 | unplaced (UI / widget / service menus) | UI code | 81 bytes differ; not read | no | low | I |
| 0x6085c0 | FUN_006085c0 | unplaced (UI / widget / service menus) | UI code | 2 bytes differ; not read | no | low | I |
| 0x60bcb0 | FUN_0060bcb0 | unplaced (UI / widget / service menus) | UI code | 5 bytes differ; not read | no | low | I |
| 0x60d330 | FUN_0060d330 | unplaced (UI / widget / service menus) | UI code | 4 bytes differ; not read | no | low | I |
| 0x60e260 | FUN_0060e260 | unplaced (UI / widget / service menus) | UI code | 29 bytes differ; not read | no | low | I |
| 0x60ecd0 | FUN_0060ecd0 | unplaced (UI / widget / service menus) | UI code | 1 bytes differ; not read | no | low | I |
| 0x60ee80 | FUN_0060ee80 | 38 or 103 (low) | sound volume/pitch pick | cave 0x745b10: (rand % 41 + 60) percent x constant, clamped to a maximum | no | low | C |
| 0x6138a0 | FUN_006138a0 | unplaced (UI / widget / service menus) | UI code | 16 bytes differ; not read | no | low | I |
| 0x614f20 | FUN_00614f20 | unplaced (UI / widget / service menus) | UI code | 2 bytes differ; not read | no | low | I |
| 0x615520 | FUN_00615520 | unplaced (UI / widget / service menus) | UI code | 74 bytes differ; not read | no | low | I |
| 0x616120 | FUN_00616120 | unplaced (UI / widget / service menus) | UI code | 1 bytes differ; not read | no | low | I |
| 0x616360 | FUN_00616360 | unplaced (UI / widget / service menus) | UI code | 65 bytes differ; not read | no | low | I |
| 0x61a9c0 | FUN_0061a9c0 | unplaced (UI / widget / service menus) | UI code | 57 bytes differ; not read | no | low | I |
| 0x61b9d0 | FUN_0061b9d0 | unplaced (UI / widget / service menus) | UI code | 218 bytes differ; not read | no | low | I |
| 0x61be04 | FUN_0061be04 | unplaced (UI / widget / service menus) | UI code | 12 bytes differ; not read | no | low | I |
| 0x621450 | FUN_00621450 | unplaced (UI / widget / service menus) | UI code | 1 bytes differ; not read | no | low | I |
| 0x624dc0 | FUN_00624dc0 | unplaced (UI / widget / service menus) | UI code | 2 bytes differ; not read | no | low | I |
| 0x6262d0 | FUN_006262d0 | unplaced (UI / widget / service menus) | UI code | 4 bytes differ; not read | no | low | I |
| 0x627350 | FUN_00627350 | unplaced (audio/image; 399 bytes differ) | low-level code | not read | no | low | I |
| 0x628de0 | FUN_00628de0 | unplaced (UI / widget / service menus) | UI code | 2 bytes differ; not read | no | low | I |
| 0x62ba10 | FUN_0062ba10 | unplaced (UI / widget / service menus) | UI code | 5 bytes differ; not read | no | low | I |
| 0x63e640 | FUN_0063e640 | unplaced (UI / widget / service menus) | UI code | 4 bytes differ; not read | no | low | I |
| 0x64f5b0 | FUN_0064f5b0 | unplaced (UI / widget / service menus) | UI code | 10 bytes differ; not read | no | low | I |
| 0x64f7c0 | FUN_0064f7c0 | unplaced (UI / widget / service menus) | UI code | 34 bytes differ; not read | no | low | I |
| 0x64fc10 | FUN_0064fc10 | unplaced (UI / widget / service menus) | UI code | 8 bytes differ; not read | no | low | I |
| 0x6c1b00 | FUN_006c1b00 | 76 or 132 (low) | animation/sequence state update | cave 0x736f80: for a cycle type 0x30000 remaps state 2->4 or 7->0x19 (and sends message 0x1a) | yes (animation state; PlayGroup/LoopGroup) | low | C |
| 0x717320 | FUN_00717320 | unplaced (scene-graph type check) | tests the object against a type chain (0x7dea2c) | 5 bytes differ; not read beyond the patched build | no | low | D |
| 0x725de0 | FUN_00725de0 | 101 or 132 (low) | keyframe range (min/max time over tracks) | guards empty tracks (count 0 skipped); 70 bytes differ, same loop | yes (animation loading; sequences with empty tracks) | low | D |

## The two added-code blocks (what each stub does, and where it is called from)

| stub | called from | what it does | fix | confidence |
|---|---|---|---|---|
| 0x736200 | FUN_00611d50 (texture load) | if a size field is within a limit, shows a message via 0x5f90c0, then continues to the imported call | 127 (low) | low |
| 0x7362e0 | 0x56f4d0 | sets a global flag (0x7de9b8), runs 0x564f60, clears the flag | 132/143 (low) | low |
| 0x7362f8 | 0x6aef90 | tail jump to a virtual slot (+0x118) | 11 | medium |
| 0x736348 | ApplyHitFrameDamage 0x556f40 | byte add with carry test used in the armor-slot pick | 150 (low) | low |
| 0x7363c0 | MobileProjectile_Launch 0x572970 | normalizes the horizontal aim and rescales the other components, then jumps on | 30 | medium |
| 0x736400 (+0x7364b0, 0x736510, 0x736540) | 0x6aeb80, 0x6aef90 | render-state setup for skinned geometry, branching on the render flag byte (0x77445b): bit 0 paper doll, bit 1 non-opaque material | 11 | medium |
| 0x7364e0 | 0x6b5640 | controller: when mode 2, clears a field and sends message 0x1c | 187 (low) | low |
| 0x73658c | 0x590d90, 0x5a46e0 | integer-to-value curve: x^3 * k1 + x * k2, rounded (soul gem value rebalance shape) | 65 (low) | low |
| 0x736600 | 0x6c2680 | sets/clears render flag bit 1 from the material alpha (1.0 or not) | 11 | medium |
| 0x736628 | 0x5cd2a0 | render flag = 1 around the paper doll draw | 11 | medium |
| 0x736670 | 0x590d90 | tag AMMO becomes WEAP so the tooltip prints a damage range | 135 | high |
| 0x736760 | 0x617b20 | returns the base value of a skill (virtual 0xd0, field +4) | 33 | medium |
| 0x736be0, 0x736ed4 | 0x5ce130 | compute armor rating then refresh the armor text; second sets a force flag | 85 | medium |
| 0x736cb0 | 0x5620d0 | copies a field and returns the reciprocal constant for /250 | unplaced | low |
| 0x736ce0 | GetFistMinDamage 0x54d160, GetFistMaxDamage 0x54d250 | x Strength x two constants, round | 40 | high |
| 0x736d00, 0x736d14 | 0x5ec250 | float formulas for a layout scale | 94 (low) | low |
| 0x736d60, 0x736d88 | ChooseCombatAction 0x538f00 | potion cooldown: ready test (clock minus last use >= 6) and stamp | 24 | medium |
| 0x736da0 | 0x5386b0 | extra restore-item tries when the second stat fraction is low | 24 | medium |
| 0x736ef3 | 0x5fb660 | stores a constant pointer, returns | 136 (low) | low |
| 0x736f40 | 0x709710 | normalizes three axis vectors | 29 (low-medium) | low |
| 0x736f80 | 0x6c1b00 | remaps animation states for cycle type 0x30000 and sends a message | 76/132 (low) | low |
| 0x745950 | 0x5b4d70 | float x constant, rounded, at least 1 | unplaced (barter) | low |
| 0x745970 | 0x5b7330 | calls 0x52afd0 with -50 | 68/170 (low) | low |
| 0x745980 | RecomputeActorCapacity 0x527bc0 | returns 0.0 when the stat pointer is null (max magicka/fatigue guard) | 124 | medium |
| 0x7459a0, 0x745a10 | 0x568910 | stance/ready-magic handling; frees a held object | 71/76 (low) | low |
| 0x7459e0 / 0x745c80 | 0x594c10 | sets a menu field from a global | unplaced (UI) | low |
| 0x745aa0 | 0x542570 | key state XOR a global flag | 89/45 (low) | low |
| 0x745ac0 | 0x4d9e10 (first half) | - | - | - |
| 0x745b00 | 0x59e120 | skip a cursor reposition when a global bit is set | 153 | medium |
| 0x745b10 | 0x60ee80 | random 60-100 percent x constants, clamped | 38/103 (low) | low |
| 0x745c58 | 0x5d46b0 | builds a menu item (sub-type 0xe) | unplaced (UI) | low |
| 0x745d60 | 0x5ffcf0 | sets layout offsets from the window controller | unplaced (UI) | low |
| 0x745da0 | 0x5a5430, 0x5cc720 | message helper with default arguments | 105/58 (low) | low |
| 0x745e24 | 0x542e60 | distance x a controller field | 89/130/133 (low) | low |
| 0x745e30 | 0x60d580 | compares a name against the 12 month-name settings | 4 | medium |
| 0x745f90 | 0x5b7040, 0x5cb530, 0x4e9610 | refresh the inventory menu when the open container matches | 23 | low |
| 0x745fc0 | TryCastSelfSpell 0x54a670 | after an NPC casts from an enchanted item, starts its recharge | 134 | medium |
| 0x745fe0 | 0x5b4d70, 0x52c010 | item flag test (+0x34 bit 2) before a call to 0x55d900 | 23 (low) | low |
| 0x7457b0 | 0x590d90 | adds a menu row (string index 0xffff80b4) | unplaced (tooltip) | low |

## What matters for Wraithguard's Preview (only rows that are read, medium or high)

Gameplay behaviour the Preview models today or could model, with the toggle it would need:

- **134 NPC minor behaviour fixes (flee distance; AIActivate ends; NPC enchant recharge)**: flee threshold is the single setting idx 0x502 (patched) vs a combat-distance-derived reach rule (unpatched). Toggle affects the flee state in `77_wg_ai.js`.
- **119 Creature voiceover**: creatures also say combat lines (patched); only NPCs do (unpatched).
- **71 Swift casting (NPC half)**: an NPC with a drawn weapon casts without sheathing (patched); unpatched forces the sheathe state first.
- **96 Weapon reach**: patched keeps a reach below 1.0; unpatched clamps to 1.0 (AI approach distance).
- **24 NPC potion AI**: patched waits about 6 ticks between potions and also drinks magicka restoratives under the limit; unpatched drinks every call and only health/fatigue kinds.
- **190 Constant effects after combat**: patched keeps them (the Preview already shows this); unpatched strips them at the end of combat (r37).
- **74 / 40 Strength damage / hand-to-hand**: damage factor from settings (equal at defaults) / Strength-scaled fist damage.
- **192 Area hits**: patched also hits knocked-down actors; unpatched skips them.
- **99 Light effect falloff** (562490): quadratic term 10/r^2 (patched) vs 3/r linear (unpatched).
- **4 Calendar**: 12 months with Morning Star first (patched) vs the unpatched month table (the table itself is in the first half; 0x60d580 is a user of it).
- **84 Service refusal filtering**: per-service refusal flags in dialogue.

Everything else in this half (UI, tooltips, paper doll, camera, rendering, audio) is not simulated by the Preview.
