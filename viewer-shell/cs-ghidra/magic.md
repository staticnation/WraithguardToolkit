# Magic

This file covers magic in the game: the objects that hold a running spell, the cast flow (who casts, cast chance,
cost, the roll, sounds), how an effect is delivered (Self, Touch, the Target bolt, area), what happens when an effect
reaches a target (Absorption, Reflect, recasts), the per-target updater (magnitude, duration, reversal), resistances
and the saving throw, the 143 magic effects (ids 0-142) and their handlers, summons and bound items, the teleport
spells, abilities, diseases and curses, and enchanted items in use (charge, cast on strike, recharge, constant
effects). Combat use of spells by the AI is in the combat file; script opcodes other than Cast and ExplodeSpell are in
the script interpreter file.

Each fact ends with [status; sources]. Status: settled (read in the program, high confidence), corrected (a later
round overturned an earlier claim; the fact given is the current one), open (not settled: medium or low confidence,
inferred, or unread). A source like r58_open §7 is section 7 of archive/r58_open.md. Programs: the game means
/Morrowind.Original.exe (unpatched) unless /Morrowind.exe (the Code Patch build) is named; the CS is /TES Construction
Set.exe. Open questions are gathered in OPEN.md.

Note on the early rounds: r16, r30 and r31 were read in /Morrowind.exe before r33 found that it carries the Code
Patch; r33, r34 and r35 re-checked their claims against /Morrowind.Original.exe, and the facts below give the
unpatched result [settled; r33 §"What happened", r35 §"intro"].

## 1. The objects that hold magic

### 1.1 The magic manager (MagicInstanceController)
- The manager is `*(GameSettings+0x70)` (world+0x70); `CreateActiveSpell` is one of its methods. It holds three
  red-black maps: +0x8 serial -> active spell, +0x18 item data -> serial, +0x28 reference -> serial (by the project's types, M);
  +0x14 is the first map's count [open (M); r90_magic_and_player §1 over r46_classes §2.1: by the project's types, not read in use].
- Methods: `CreateActiveSpell` / `activateMagic` 0x454a60 (manager, caster ref, 0, {source, type}) creates and
  registers an active spell; `registerActiveSpell` 0x4546c0 (each effect pushes a node onto its target's list);
  `UpdateActiveSpellList` 0x455290 (per frame: `UpdateActiveSpell` 0x514380 for every spell, then drops those in state 7
  through retireMagicBySerial); `getInstanceFromSerial` 0x4553b0; `FindMatchingActiveSpellOnTarget` 0x4555b0; 0x455610
  (clears AI packages pointing at an actor); `RemoveActiveSpellsOfType` / `clearSpellByCastType` 0x4556c0;
  `removeSpellsByEffect` 0x455880 (effect id + percent chance) [settled; r46_classes §2.1, r30 §"Map of the code (what",
  r47_review CONFIRMED 0x454a60].
- `CreateActiveSpell` refuses a power the actor has already used (spell type 5 found in the actor's table at
  actor+0x214/+0x220; GMST 0x5a8 for the player) [settled; r46_classes §2.1, r54_play_skills §3].

### 1.2 The active spell (MagicSourceInstance)
- Tag SPLL, size 0x12c (300 bytes), constructor 0x5122c0, vtable 0x74aa14 [settled; r30 §"Map of the code (what",
  r46_classes §2.1].
- Fields: +0x10 float "casting chance override" (a script Cast writes 100.0); +0x14 target reference (set by script
  Cast/ExplodeSpell); +0x18 a "no resist" flag byte (cleared by the constructor, written by neither script handler);
  +0x1c..+0x9c eight per-effect target sets (0x10-byte sub-tables); +0x9c projectile; +0xa0 source form, +0xa4 source
  kind (1 spell, 2 enchantment, 3 alchemy); +0xa8 serial/handle (global counter 0x7cf0fc, never 0); +0xb0 a flag marking
  the first update done; +0xb4 state (0 new, 1 releasing, 5 running, 6 ending, 7 done/failed); +0xc0 item data; +0xe4
  source id string (copied for kinds 1-3); +0x104..+0x124 eight-dword per-effect state [settled for the listed roles;
  r30 §"Map of the code (what", r31 §"The resist roll (FUN_00517e40, called", r39_spells §2.3, r46_classes §2.1].
- +0xb8 is the caster reference (0x518460 and 0x517e40 read it so) [settled; r90_magic_and_player §1]; +0xbc / +0xc0 the item
  cast with and its data; +0x104 to +0x120 a sound for each effect, +0x124 a count of effects on targets: by the project's
  types, and at odds with the line above (+0x104..+0x124 per-effect state) [open (M); r90_magic_and_player §1 over r46_classes
  §2.1]. +0xb0, which r90 reads as when the cast began (M), is the line above's "first update done" flag: not reconciled
  [open (M); r90_magic_and_player §1].
- `MagicSourceInstance::process` 0x514380 (project name `ApplySpellCastFatigue`; really the active spell's per-frame
  update, about 6.6 KB, 37 KB of code by r39_backlog's count) runs the states 0/1/5/6/7 [settled; r30 §"Map of the code
  (what", r60_enchanted_items §1].
- Other routines: `spellHit` / `ApplySpellEffectsToTarget` 0x516d90 applies ONE effect to ONE target; 0x517b40 the Touch
  resolver; 0x5175c0 the Target impact; 0x5165b0 builds the bolt; `spellEffectEvent` / `UpdateSpellEffectOnTarget`
  0x518460 the per-target updater; 0x517e40 the resist roll; `game_attributeSpellEffect` 0x519110 the stat delta;
  0x68fd60 / 0x512940 remove an old instance's effects from one target [settled; r30 §"Map of the code (what",
  r52_magic §"intro", r58_open §3, r47_review CONFIRMED 0x517e40 0x518460].

### 1.3 The actor's active-effect list
- A `std::list` at actor+0x1c4 (sentinel node pointer +0x1c8, count +0x1cc). Node: next [0], prev [1], then an entry
  copied by 0x51a6a0 (0x519de0 allocates): +8 serial of the owning active spell, +0xc effect slot (byte, 0-7), +0xe word
  effect id, +0x10 byte isHarmful, +0x11 byte isSummon, +0x12 word duration, +0x14 word unresisted magnitude
  [settled; r46_classes §2.1, r48_harmful §1].
- `activateMagic` 0x454a60 makes one node per effect of a cast spell or enchantment and stores +0x10 as the effect's
  table flags shifted right by 4, low bit only: the Harmful flag 0x10. It does not read flag 0x20 (ContinuousVFX)
  [corrected; r48_harmful §1, r47_review CONTRADICTED 2-3 over r40_combat §2.3 (a guess of "visible damage over time",
  flag 0x20)].
- Readers: `MobileActor_isAffectedBySpell` 0x52d0e0, ...ByEnchantment 0x52d145, ...ByAlchemy 0x52d1a5,
  `MobileActor_isDiseased` 0x54db85, `UpdateActiveMagicEffectIcons` 0x5e25b3, PickSummonSpell/CounterEffect
  (0x537fc0, 0x538140), ComputeHitChance [settled; r46_classes §2.1].

### 1.4 The effect flags table 0x747d88 and the counter table 0x787950
- 0x747d88 holds one 4-byte flag word per effect id. Bits read: 0x8 NoMagnitude, 0x10 Harmful, 0x20 ContinuousVFX,
  0x1000 AppliedOnce (one roll, reversed at the end), 0x4000 NonRecastable, 0x10000 "no attack" (the AI never uses it as
  an attack spell; also the reflect/landing rule of 4.3), 0x20000 needs an actor caster (the five Absorbs); 0x8000 marks
  the summons 102-116; runtime flag 0x800 negates Light (a darkening twin) [settled; r45_magic §2, r58_open §3,
  r46_todo §6, r47_review CONTRADICTED 3].
- 0x1 names a skill, 0x2 an attribute, 0x4 no duration. No reader of the table tests 0x40, 0x80, 0x100 (they fit self, touch, target, M) or
  0x2000 (Chameleon alone; the CS's cap of 100 at load: r118 §2). [settled; r90_magic_and_player §1]
- The Code Patch build changes only effect 57's (Dispel) entry among those compared (7, 8, 17, 79, 31, 93 unchanged)
  [settled; r33 §"Checked against the original, and"].
- 0x787950: 143 rows of 5 dwords, one per effect id, listing the effects that counter it (0x8f = none); used by
  `ChooseCombatAction`'s cure scan 0x538140, which tests the node's Harmful byte. Rows: Burden 7: 57, 8; Fire, Shock,
  Frost 14-16: 57 and their Resist and Shield; Drain 17-21 and Damage 22-26: 57 and the Restore, Fortify and Absorb of
  the same stat (Attribute 74, 79, 85; Health 75, 80, 86; Magicka 76, 81, 87; Fatigue 77, 82, 88; Skill 78, 83, 89);
  Poison 27: 72, 97, 57; Weakness 28-30: shield, resist, 57 (28: 4, 90, 57; 29: 6, 91, 57; 30: 5, 92, 57); 31-36: its
  Resist, 57; Disintegrate 37, 38: 57, 3, 5, 6, 4; Paralyze 45: 73, 57; Absorb 85-89: 57, itself, Drain, Damage of the
  stat; Resist 90-98: 57 and its Weakness; 118, 119: 57 and themselves; 132: only 71. Empty: 12, 13, 67, 68, 117, 126,
  133, 135, 136 [settled; r48_harmful §1].
- Which effects carry Harmful is data (MGEF flags), so a load order can change it [settled; r48_harmful §1].
- App (as of r48): `harmful(e)` takes the bit from `mgefInfo`, else the vanilla set 7, 14-38, 45; `COUNTERS` holds
  every row [r48_harmful §1].

### 1.5 The handler table 0x7884b0
- 143 entries (ids 0-142), 4 bytes each: handler = [0x7884b0 + 4 x id]; e.g. 0x788558 = id 42 Sanctuary (0x460e70)
  [settled; r16 §3, r45_magic §2, r47_review CONFIRMED 0x7884b0].
- About 35 handlers are thin wrappers that call 0x518460 with a stat/accumulator pointer, a type tag, the resist slot to
  consult, a sign and the AppliedOnce flag; about 15 are big handlers [settled; r40_combat §1.1, r45_magic §"intro"].
- 69 of the 112 distinct handler addresses are not Ghidra functions (read through the assembly-context endpoint); 0x461690
  (Sound) is one [settled; r45_magic §"intro", r45_magic §7].
- Shared handlers: 17/22 0x460040, 18/23 0x460120, 19/24 0x460180, 20/25 0x460300, 21/26 0x460240, 67/68 0x463b90
  [settled; r45_magic §2, r47_review CONFIRMED 0x7884b0].
- Old project names that are wrong: 0x461ec0 `GUESS_ApplyRestoreAttributeEffectB` is Cure Poison (72); 0x462180
  `GUESS_ApplyFortifyAttributeEffect` is Restore Fatigue (77); 0x462530 `GUESS_ApplyAbsorbEffects` is Fortify Fatigue
  (82); `GUESS_ApplyCalmEffectA/B` 0x461800/0x4619e0 are Calm Humanoid/Creature [settled; r45_magic §7].
- The Code Patch changed bytes in Disintegrate 0x460780 / 0x4608c0, Light 0x460ed0, Blind 0x4614f0, Damage / Restore /
  Fortify Attribute 0x460040 / 0x461f40 / 0x462330, the Absorbs 0x462820-0x462cc0, Dispel 0x461cc0, the Calms, Detect
  0x4639e0, the summon helpers 0x4664c0 / 0x466760, the updater 0x518460 (21) and 0x516d90 (8) (code_patch.md 4); the resist roll 0x517e40, the table 0x7884b0 and the slots each handler
  passes are unchanged [settled; r45_magic §"intro", r33 §"Checked against the original, and"].

Sources: [r16](archive/r16.md), [r30](archive/r30.md), [r31](archive/r31.md), [r33](archive/r33.md), [r35](archive/r35.md), [r39_spells](archive/r39_spells.md), [r40_combat](archive/r40_combat.md), [r45_magic](archive/r45_magic.md), [r46_classes](archive/r46_classes.md), [r46_todo](archive/r46_todo.md), [r47_review](archive/r47_review.md), [r48_harmful](archive/r48_harmful.md), [r52_magic](archive/r52_magic.md), [r54_play_skills](archive/r54_play_skills.md), [r58_open](archive/r58_open.md), [r60_enchanted_items](archive/r60_enchanted_items.md)

## 2. The cast flow

### 2.1 Who starts a cast
- The player: with the spell stance up, the Use key creates the active spell at once with the readied spell, enchanted
  item or potion (kind byte actor+0x37c: 1 spell, 2 enchanted item, 3 other) through `CreateActiveSpell` 0x454a60; the
  cast animation starts at the same time and a timer field +0x5e4 is set to 2.0 (its reader not traced)
  [settled; r45_magic §1].
- An AI actor casts through its combat action (the combat file) [settled; r45_magic §1].
- Script `Cast spell, target` (opcode 0x1123, handler 0x50c219 in jump table 0x50d648) and `ExplodeSpell spell`
  (0x11AD, handler 0x50c17d). The spell argument (`[0x7ce6f8]`) must be a SPEL; Cast's second argument must be an NPC_
  or CREA, resolved to the player's reference or a loaded reference of that id (0x4f0ff0 / 0x4b90f0; 0x431170), none
  loaded = nothing [settled; r30 §"Map of the code (what", r43_script §2.4].
- The caster is the script's executing reference `[0x7cebec]` (its own, or the explicit `ref->` one); with none the
  handler does nothing (null test at 0x50c2cb), so a global script's Cast without `ref->` is a no-op [settled;
  r30 §1, r43_script §2.4].
- Actor caster (ESI non-zero, 0x50c2d8): it must be active and enabled (0x50f5f0); `FUN_0052b220(actor, spell, 1)`
  readies the spell, `FUN_0052f790` sets AI action 0x10 and the aim target at +0xec; the cast goes through
  `aiScriptedCasting` 0x52f830 (turns toward the target, plays the cast animation; at release calls
  `CreateActiveSpell(manager, actor ref, 0, readied spell)`, then writes +0x10 = 100.0 and +0x14 = the target)
  [settled; r30 §1, r43_script §2.4, r47_review CONFIRMED 0x52f830].
- `aiScriptedCasting` starts the cast animation and the magic in the same step, once the caster faces the target within 15
  degrees, any drawn weapon is away and magic is readied; when the animation is over it puts magic away [settled; r113 §6].
- `FUN_0052f790` skips re-aiming when +0xc0, +0xdd in {0x12, 0x13} or +0xdc in {3, 5, 6, 9, 0x10}; the release is the
  cast animation's key (0x541c30: +0xdd 0xa to 0xb) [settled; r124 §3].
- Non-actor caster (door, container, static with a script): no animation; the instance is made at once with caster =
  that reference, +0x10 = 100.0, +0x14 = the named target (0x50c30d-0x50c34f) [settled; r30 §1].
- ExplodeSpell: the same two paths with the caster as target: an actor aims at itself (`FUN_0052f790(ESI, ESI)`,
  0x50c1c6); a non-actor makes the instance with caster = +0x14 = itself (0x50c1d0-0x50c214) [settled; r30 §1].
- A script Cast is free and never fails: the cost block runs only while +0x10 is about 0, and the roll passes against
  +0x10 = 100 [settled; r30 §1, r39_spells §2.3].
- A caster that is dead or dying before the release cancels the spell (state 7) [settled; r124 §3].

### 2.2 The cast chance (0x4aa950)
- Called with (caster, check-magicka flag, out school). Returns 0 while the caster's Silence counter (+0x340, effect
  46) is non-zero, and 0 when the flag is set and magicka < cost [settled; r39_spells §2.1, r47_review CONFIRMED 0x4aa950].
- Spell type 0 without the "always succeeds" flag (bit 2): for each effect slot v = 2 x skill(school) - effectCost; the
  slot with the smallest v gives the skill s (truncated) and the school out; 2s = 100 when every slot is empty.
  School 0-5 = skill 11, 13, 10, 12, 14, 15 (Alteration, Conjuration, Destruction, Illusion, Mysticism, Restoration;
  school from MGEF +0xec). Skill read through vfunc +0xd4 (includes Fortify/Drain) [settled; r39_spells §2.1].
- effectCost (0x4aa700) = base x 0.05 x area + base x 0.1 x (min + max)/2 x max(1, duration) (duration taken as 1 when
  below 2 and the effect is not applied-once), x 1.5 for Target range, x fEffectCostMult (GMST 1037, 0x40d)
  [settled; r39_spells §2.1].
- chance = fatigueTerm x (0.1 x Luck + (2s - spellCost) + Sound + 0.2 x Willpower); spellCost is the record's ushort,
  Sound is the accumulator at +0x33c (effect 48), Willpower vfunc +0x26c, Luck +0x2a8; fatigueTerm = max(0, fFatigueBase
  - fFatigueMult x (1 - fatigue/max)) (exe defaults 1 and 1; the usual ESM 1.25 and 0.5). The result is not clamped
  [settled; r39_spells §2.1, r45_magic §1].
- Sound's total goes down while the effect lasts (0x461690), so its addition lowers the chance [settled; r69_open_rows
  §5].
- 100 for: the player in god mode (`[0x7c67dc+0x2e4]+0x24 & 4`, toggled at 0x503d6c; r69_open_rows §3); a spell flagged "always succeeds"; any
  ability-like type other than 5. A power: 100, or 0 when this actor already used it [settled; r39_spells §2.1].

### 2.3 Paying the cost (first update)
- On the FIRST update of the active spell (same frame as the cast, before the roll; the flag in +0xb0 marks it done),
  for an actor caster and a spell of type 0 or 5, when +0x10 is not above 0.001: if current magicka (integer part) <
  cost, state 7, the failure sound, sMagicInsufficientSP (1446, 0x5a6) for the player, nothing paid; else magicka -=
  cost (0x401150), then the fatigue cost. A failed roll refunds neither, so an NPC that keeps casting with too little
  magicka fizzles in a loop, one cadence apart [settled; r39_spells §2.3, r45_magic §1].
- Fatigue cost (0x515468 in the unpatched game): for an actor caster, a spell record (source type 1) of record type 0 or
  5 with cost c > 0: fatigue changes by -(fFatigueSpellBase x fFatigueSpellMult x R) x c, R = 0x4012b0 of the
  encumbrance object at actor+0x2cc (burden / capacity, not fatigue). GMSTs 0x40f (1039) and 0x410 (1040), exe defaults 1
  and 1, so the loss is c x R and an unburdened caster loses nothing. Clamped through 0x527680. The same routine serves
  NPCs and the player [corrected; r35 §"intro", r39_spells §4 over r16 §3 (which read the Code Patch's sum
  -(base + mult x R) x c)].
- fFatigueSpellCostMult (0x411) has no reader in the exe [settled; r16 §3, r39_spells §4].
- Morrowind.esm has fFatigueSpellBase and fFatigueSpellMult at 0: no spell fatigue in the shipped game [settled; r124 §6].
- Enchanted items pay charge instead (section 12.1) [settled; r39_spells §2.3, r60_enchanted_items §1].

### 2.4 The roll, success and failure
- The active spell waits in state 0 while the caster's +0xdd is 0xa; at the release key (+0xdd = 0xb) roll = rand() x
  0.003051851 (100/32767, 0-100); success when roll <= chance or <= the override +0x10 (0 for an AI cast) [settled;
  r39_spells §2.2].
- A power (type 5) has no roll: it always succeeds and records itself as used [settled; r39_spells §2.2]. The used
  power is refused (sPowerAlreadyUsed) until 24 game hours after the cast (a stamp of (year x 365 + days before the month
  + day) x 24 + GameHour, `getSimulationTimestamp` 0x411000), not "the next day" [settled; r54_play_skills §3].
- Success: state 1 (the effects are released); for the player only, the school's skill is exercised [settled;
  r39_spells §2.2].
- Failure: the "Spell Failure <School>" sound (fallback "Spell Failure"), sMagicSkillFail (1445) for the player, state 7.
  If at release the caster is not in sub-state 0xa/0xb (hit, knocked down...), state 6 (fizzle) with the same sound
  [settled; r39_spells §2.2].
- The failure sound's school is that of the spell's FIRST effect (0x515210, 0x5155b1, 0x51570c) [corrected; r58_open §24
  over r39_spells §2.2 (which effect's school: not matched, M)].
- Sound volume: (audio settings byte 0x298 x byte 0x290) / 250 [settled; r39_spells §2.2, r45_magic §1].

### 2.5 Sounds, animation and VFX
- At the first update each of the 8 effect slots plays its MGEF cast sound (+0x5c) or the school default ("Alteration
  Cast", "Conjuration Cast", "Destruction Cast", "Illusion Cast", "Mysticism Cast", "Restoration Cast"; table 0x79259c)
  [settled; r39_spells §2.2, r45_magic §1].
- The animation group is chosen by the FIRST effect's range: Self keys 6/7, Touch 9/10, Target 12/13 (start/release)
  [settled; r45_magic §1, r39_spells §5].
- Hit and area VFX play where the effect lands (Touch on the target, area at the impact point, Target where the bolt
  ends) [settled; r45_magic §1].

Sources: [r16](archive/r16.md), [r30](archive/r30.md), [r35](archive/r35.md), [r39_spells](archive/r39_spells.md), [r43_script](archive/r43_script.md), [r45_magic](archive/r45_magic.md), [r47_review](archive/r47_review.md), [r54_play_skills](archive/r54_play_skills.md), [r58_open](archive/r58_open.md), [r60_enchanted_items](archive/r60_enchanted_items.md),
[r69_open_rows](archive/r69_open_rows.md)

## 3. Range, delivery and area

### 3.1 Self
- Self (range 0) lands on the CASTER (`FUN_00516d90(spell, caster ref, i)`, 0x5145c6), not on a script Cast's named
  target [settled; r30 §1, r58_open §6].
- A Self effect's area is never read: an area on a Self effect does nothing [corrected; r58_open §6 over r30 §3
  ("not read", M)].
- App (as of r30): Self lands on the script's owner; a non-actor caster's Self effect is lost (logged) [r30 §"Status
  (Preview, 2026-12-07)"].

### 3.2 Touch
- A script Cast/ExplodeSpell (+0x14 set): a hit record is built at the target reference's position with +0x30 =
  target, and `FUN_00517b40` applies the effect with no reach test. Doors and containers take only Lock and Open
  (0xc/0xd) [settled; r30 §1].
- An actor's own Touch (0x554c30, 0x554ba0): the nearest actor the melee test 0x554f20 accepts: within reach x
  fCombatDistance, body to body, anywhere in the front half circle (angle compared with a sine); for any actor a line of
  sight from the player is also checked [settled; r58_open §24].
- A second limit (0x5147d5-0x51485f): the two positions at most max(iMaxActivateDist, the caster's width) apart; +0x364
  is that width in units x 32. Farther: nothing is hit [corrected; r58_open §24 over r39_spells §5 / r45_magic §1
  ("within max(iMaxActivateDist 128, ...)", +0x364 M)].
- Nobody found: the player's Touch goes to the reference under the crosshair (0x5148b1-0x514907), such as a door or a
  chest, with no distance test there [settled; r58_open §24].
- The reach is the readied weapon's (0x5584c0): melee its own, at least 1; magic readied and no weapon 1, not fHandToHandReach; a readied
  ranged weapon max(1000, fProjectileMaxSpeed) x its ammunition's speed, so only the second limit holds it. The height difference must
  be under it too. An NPC tests only its own targets, without a line of sight. [settled; r77_open_rows §1]
  App (5.0.11): `92_wg_combat.js` `touchReach`, the player's cast (`95_wg_play_fight.js` `landCast`) and an NPC's (`reachFor`).
- App (as of r58): `95_wg_play_fight.js` `castStep` has fCombatDistance right; it lacks the second limit and the
  crosshair reference, and narrows the front to 60 degrees each way [r58_open §24].

### 3.3 Target: the bolt
- `FUN_005165b0` only builds the bolt's look; the projectile is its own object (vtable 0x74b360, made at 0x5751b0,
  aimed at 0x574230, moved by the projectile resolver 0x561020; its contact handlers call the impact 0x5175c0)
  [corrected; r37 §1 over r30 §1 (0x5165b0 "launches" the bolt)].
- Speed: the average MGEF speed over all the spell's effects that have a record (1 if that is not above 0) x
  `fTargetSpellMaxSpeed` (GMST index 0x463 = 1123, 1000 if 0 or less); one speed for the whole flight [corrected;
  r58_open §24, r39_backlog §S9, r37 §1 over r45_magic §1 (MGEF speed of one effect)].
- No gravity: launching the projectile clears mobile flag bit 4 (0x516afd, 0x561630), the one 0x55edd0 needs, whoever
  casts it [settled; r58_open §24].
- Start: an actor caster's position moved forward along its facing by its body width and up 0.7 of its body height; a
  non-actor caster launches from its own origin, no offset [corrected; r37 §1 over r30 §1 (origin unresolved, L)].
- Aim: the target's position plus half its height. An actor caster leads a moving target beyond 512 units,
  horizontally; a dead or missing target: along the caster's facing; the player: along the view [settled; r37 §1].
- A bolt from an NPC or a creature goes off only on an actor in its caster's enemy list or on a script Cast's named target; it
  flies past any other actor (0x574c20). The player's and a non-actor's goes off on anyone. App (as of r128): on anyone. [settled; r128 §1]
- At the land or the water (no object in the contact) the first Target effect without an area ends the impact: later effects do
  not go off. At an object they do. [settled; r128 §5]
- Every contact (actor, object, land) is one impact at the contact point, area included, then the bolt is gone; the
  caster is ignored. No range or lifetime: it flies until it hits or its cell unloads [settled; r37 §1].
- Water: a spell's bolt goes off where it meets the water surface (0x574da0), as on land [settled; r58_open §16].
- So a Target effect is not guaranteed to reach a script Cast's named target [settled; r30 §1].
- App (as of r30/r58): `launchBolt` models one bolt per Cast at the target's body centre, speed MGEF x 1000, a 30 x 128
  cylinder per actor, an 8192 range (32768 later), walls through `scene_bolt_ray`; no lead, no view direction, no water
  test [r30 §"The Target projectile (Preview, 2026-12-10)", r37 §1, r58_open §16].

### 3.4 Area
- Touch (0x517b40) and Target impact (0x5175c0), after the direct hit: if the effect's area (effect struct +0x8, feet)
  > 0, a VFX plays and `FUN_005702b0(actor manager, hitPos, area x 22.1)` collects every living actor (the player and
  active NPCs/creatures) within that radius of the impact point; each gets the effect through 0x516d90 except the primary
  target (already hit) and the CASTER, who is excluded [settled; r30 §3, r45_magic §1].
- Skipped: actors in state 0x12/0x13, and in the unpatched game also any actor failing `FUN_00527580` (knocked down or
  incapacitated); the Code Patch's fix 192 drops that test [settled; r35 §"intro", r31 §"The magnitude roll, and the"].
- The test is a 3D squared distance to the body centre (z + half of that actor's own height) and strictly under the radius; the
  player is added without the tests on the others' state [settled; r69_open_rows §5, r72_guesses_and_rows §2].
- An actor's own height (mobile +0x2c, `setupCollision` 0x52b9d0): 133 for people, a creature's record box's z size ("Bounding Box" node, else all geometry), its bounding radius when that is 0; no race height, no
  scale. [settled; r105_blight_heights_placeatme §2]
- App (as of r72): `73_wg_scripts.js` `areaActors` measures to half of each actor's height (`bodyHeight`: 133 x scale for people, a creature's
  drawn box, M), strictly inside, the player even when knocked down (TODO.md "Body heights").
- The impact point: Touch with +0x14 set = the target reference's position (+0x38..+0x40); Target = where the bolt hit
  [settled; r30 §3].
- Each target reached has its own entry, so magnitude and resist are rolled per target (section 5.2) [settled;
  r39_spells §3]. App (as of r30): one roll shared by all it reaches [r30 §"Status (Preview, 2026-12-07)"].

Sources: [r72_guesses_and_rows](archive/r72_guesses_and_rows.md), [r30](archive/r30.md), [r31](archive/r31.md), [r35](archive/r35.md), [r37](archive/r37.md), [r39_backlog](archive/r39_backlog.md), [r39_spells](archive/r39_spells.md), [r45_magic](archive/r45_magic.md), [r58_open](archive/r58_open.md),
[r69_open_rows](archive/r69_open_rows.md)

## 4. Landing an effect on a target (`spellHit` 0x516d90)

### 4.1 Spell Absorption and Reflect
- `MagicSourceInstance::spellHit` 0x516d90 runs once per effect and target, and its Absorption/Reflect walk runs only
  when the target is an actor other than the caster; it walks the target's running effects in order [settled;
  r58_open §3, r30 §1].
- Spell Absorption (67): rand % 100 <= that effect's magnitude (magnitude + 1 in 100). On success this effect of the
  incoming spell does not land and the walk goes on [corrected; r58_open §3 over r30 §1 / r45_magic §3 (M, "a roll
  against the Absorption magnitude")].
- The caller then gives the target magicka equal to the WHOLE spell's cost, or an enchantment's charge cost, up to its
  maximum (`onAbsorbMagicka` 0x519900); a potion gives none. Each absorbed effect pays the whole cost again. The callers
  pay whenever `spellHit` says no, so an effect refused by the flags in 4.3, or a Bound effect cast again, gives the
  target magicka too [settled; r58_open §3].
- Reflect (68): the same roll, not for a script's targeted Cast (+0x14 set) nor for a caster that is no actor. On
  success the effect lands on the caster and the walk ends; the caster's own Reflect or Absorption is not asked
  [settled; r58_open §3, r30 §1].
- Several Reflect or Absorption effects each roll; they do not add up. This covers enchantments and bolts as well as
  spells [settled; r58_open §3].
- Handler 0x463b90 (shared by 67 and 68) only keeps the effect running; the rule lives in 0x516d90 [settled;
  r45_magic §2].
- App (as of r58): `92_wg_combat.js` `effects` has neither [r58_open §3].

### 4.2 Recasts and stacking
- Before any resistance is rolled, the target's other active spells are walked (`FindMatchingActiveSpellOnTarget`
  0x4555b0). One is "the same" when it has a different handle, the same source record (+0xa0), the same item copy (+0xc0)
  and the same caster (+0xb8), or the old caster is none and the new caster is not an actor [settled; r30 §2, r58_open §4].
- A match is ended on that target, ALL its effects with their stat changes undone (0x512940 / `FUN_0068fd60`), and the
  new one is added: duration restarts at full and the magnitude is rolled again. If the incoming effect is NonRecastable
  (0x4000), it does not land and the old keeps running, its duration not restarted [settled; r30 §2, r58_open §4].
- A recast that is then fully resisted still ends the old one (the resist roll comes later, in 0x518460); an absorbed
  effect stops earlier and leaves the old instance alone [settled; r58_open §4].
- The match is per spell on the target; the NonRecastable test is per effect [settled; r30 §2].
- A different caster's same spell is not a match: both run and add. Two different spells with the same effect are
  independent instances whose deltas add [settled; r30 §2].
- Potions follow the same rule: the same potion drunk again replaces its first dose [settled; r58_open §4].
- None of Burden, Feather, Drain/Fortify Attribute is NonRecastable; the Bound items 120-131 are [settled; r30 §2,
  r45_magic §2].
- App (as of r58): `92_wg_combat.js` `effects` stacks two casts of one fire spell; `castSpell` keeps the old instance
  when the recast is resisted; `93_wg_magic.js` `land` replaces only the same effect [r58_open §4].

### 4.3 Effects that cannot land
- Flag 0x10000 (Lock, Open, Calm to Rally 49-56, Soultrap, Turn Undead): the player's own are never
  reflected, and none of them can land on the player [settled; r58_open §3].
- Flag 0x20000 (the five Absorbs): nothing lands without an actor as caster [settled; r58_open §3].
- A dead target drops the effect [settled; r39_spells §3, r40_combat §1.4].

### 4.4 Hostility
- A harmful effect (flag 0x10) from an actor on another actor starts hostility: the harmful spell hit in 0x516d90 calls
  AddHostilityBetweenGroups through the same gate as a weapon hit (0x556ed0) [settled; r40_combat §4.3, r30 §1,
  r39_spells §3].
- A harmful spell sets the victim's flag bit 27 ("unaware") when the victim has not detected the attacker (0x5174e4)
  [settled; r58_open §17].
- On health, a negative change also runs the health-damage reaction 0x5577f0 (nothing for the dead, the dying or
  a player in god mode; else the health loss, the knockdown test and the crime report) [settled; r69_open_rows §5].

Sources: [r30](archive/r30.md), [r39_spells](archive/r39_spells.md), [r40_combat](archive/r40_combat.md), [r45_magic](archive/r45_magic.md), [r58_open](archive/r58_open.md),
[r69_open_rows](archive/r69_open_rows.md)

## 5. The per-target updater (0x518460)

### 5.1 States and events
- 0x518460 (`UpdateSpellEffectOnTarget`, `spellEffectEvent`, `GUESS_ApplyActorStatEffect`) is the only place that rolls
  magnitude, resists, ends and reverses. The handler is called EVERY frame with the active spell, the frame time, the
  target entry and the effect index [settled; r45_magic §1, r45_magic §3, r47_review CONFIRMED 0x518460].
- State codes on the per-target record (+0x14): 4/8 start, 5 running, 6 ends (reverse), 7 done/failed [settled;
  r45_magic §1].
- At the start: a dead target drops it; the resist roll (section 6.4); at resist 100 (within 0.001) "target resisted"
  (GMST 0x5d8 when the player is the target, 0x5d9 when the player is the caster), state 7, nothing lands. Else state 5
  when the duration is 1 or more, 6 (ends at once) when it is 0; a source that is no spell or power (ability, disease...)
  always runs [settled; r39_spells §3, r40_combat §1.4].
- The updater hands back a signed delta: for handlers that pass sign 1 (Command, Telekinesis, Detect*, all stat effects)
  the START delta is +magnitude and the END delta -magnitude; for NoMagnitude effects that pass sign 0 (Summons, Bound
  items, Mark, Recall, Interventions) START is -1 and END +1. The handler acts on the sign [settled; r45_magic §1].

### 5.2 The magnitude roll
- An integer from min + trunc(rand() / 32767 x (max - min)) at both sites (0x51870c, 0x518c7d): the top value comes only
  when rand() = 32767 (1 draw in 32768). This is the "spell magnitude" bug the Code Patch's fix 20 cures (patched: x
  (max - min + 1), uniform in [min, max]) [corrected; r33 §"Checked against the original, and", r40_combat §1.2,
  r45_magic §3 over r30 §4 and r31 §"The magnitude roll, and the" (read in the patched exe), and over r31's claim that the
  saving throw causes fix 20's symptom].
- AppliedOnce effects (0x1000) and every effect of duration 0: ONE roll at the start, the delta applied once at the
  full value and undone at the end with the stored value [settled; r30 §4, r39_spells §3].
- Effects without the flag (Fire/Frost/Shock Damage, Poison, Damage 22-26, Restore 74-78, Absorb 86-88...): rolled
  AGAIN every frame in state 5, the delta x frame seconds; so a Damage Health of M for D seconds deals about M x D (a sum
  of per-frame rolls, mean about (min + max)/2 less the truncation) [settled; r30 §4, r39_spells §3].
- A script Cast's +0x10 = 100 override does not scale magnitude [settled; r30 §4].
- App (as of r33): `castSpell` uses the unpatched roll (`draw` 0..32767) [r33 §"Checked against the original, and"].

### 5.3 Duration
- Counted in seconds of frame time: elapsed += dt, the last frame's dt cut to what remains; the end test is time >=
  duration within 0.001 s [settled; r39_spells §3, r58_open §5].
- Only spells of type 0 (spell) or 5 (power), potions, and enchantments that are not constant are clipped
  (0x518e40-0x518eb8). An ability, blight, disease or curse, however started (a script's Cast too), runs until something
  ends it or its actor dies [corrected; r58_open §5 over r30 §1 (M)].
- So a constant effect (an ability's, disease's, blight's, curse's or a worn item's) with the AppliedOnce flag is rolled
  once, from its least to its most, as it starts and keeps that; without the flag (Damage Attribute and Skill 22 and 26,
  Sun Damage 135) it is rolled again every frame x the frame's seconds for as long as it lasts, and one with a duration of
  0 has already taken one whole roll as it started. At its end only the AppliedOnce ones are reversed: a cure stops a
  Damage Attribute but gives nothing back. (`spellEffectEvent` 0x518460; flags at 0x747d88.) [settled; Play 2026-12-28]

### 5.4 The delta (0x519110) and the stat change (0x519850)
- delta = magnitude x (1 - resist/100) x sign x scale, scale 1 for AppliedOnce, frame seconds for continuous; NoMagnitude
  effects use +-1; |delta| < 0.001 changes nothing [settled; r39_spells §3, r40_combat §1.4].
- Integer fields (the effect slots at actor+0x2f0, section 6.1) take the delta truncated toward zero; removal subtracts
  the stored value, so a running total returns exactly [corrected; r48_harmful §2, r47_review CONTRADICTED 1, r52_magic
  §"intro" over r40_combat §1.1-1.2 ("float array")]. Stat values keep the float.
- 0x519850 changes the stat's CURRENT (+8; via 0x401150: add, optional floor at 0, optional cap at +4), or, for ability
  sources of non-drain effects, its +4 modifier with current rescaled by the ratio (0x401100) [settled; r40_combat §1.6,
  r47_review CONFIRMED 0x519850].
- Clamp flags: the floor at 0 is asked for when the effect is not AppliedOnce, so Damage (22-26) and Restore (74-78) have it and Drain (17-21) has none, for
  attributes and skills too; the cap at the most is for 17-21, 74-78 and a Fortify's end. A Restore stops at the most. [settled; r73_reading_list §3 over
  r40_combat §1.6, r39_spells §3 (M-H)]
- So a Drain can leave a value below 0, and its end gives back exactly what it took. Attributes, skills, health and magicka then read as 0 (0x401040);
  fatigue reads as it is (0x40d3b0), so Drain Fatigue can go below 0. [settled; r73_reading_list §3]
- Damage on a value already below 0 leaves it; a gain only adds; Restore stops at the base. The attribute rows, the bars and the script getters use the value as read. [settled; r95_would_attack_music_ripples_drain §4]
- Clamp flags: Damage effects floor at 0 with no cap; Drain/Restore (17-21, 74-78) cap and do not floor; Fortify no
  cap [open (M-H); r40_combat §1.6]. Drain's part is answered: a Drain has no floor, it can take an attribute, skill,
  health, magicka or fatigue below 0; a negative value is read as 0 everywhere except fatigue (negative fatigue knocks
  out) [settled; r73_reading_list §3.2]. App (2026-12-29): `92_wg_combat.js` `onceOn` (no floor), `attr` / `skill` and
  `73_wg_scripts.js` `famGet` read a negative as 0; corrects stack 84's Drain Fatigue floor. A Restore that would heal above max is therefore limited by 0x519850
  [open (M-H); r39_spells §3, r40_combat §1.6].
- The melee armor formula does not apply to spells [settled; r39_spells §3].

### 5.5 What reverses at expiry
- AppliedOnce effects undo with their stored value: Fortify, Drain, Burden, Feather, Resist, Weakness, Shield, Absorb
  Attribute/Skill, Chameleon, Invisibility, Sanctuary, Jump, Levitate, Swift Swim, Water Walking/Breathing, Silence,
  Sound, Blind, Paralyze, Charm, Telekinesis, Detect [settled; r45_magic §1].
- Continuous effects (Damage*, Fire/Frost/Shock, Poison, Restore*, Absorb Health/Magicka/Fatigue) leave their change
  behind. Summons and Bound items are removed at END. Cure, Dispel, Open, Lock, Mark, Recall, the Interventions have no
  reversal. A once effect fully resisted never starts [settled; r45_magic §1].

Sources: [r73_reading_list](archive/r73_reading_list.md), [r30](archive/r30.md), [r31](archive/r31.md), [r33](archive/r33.md), [r39_spells](archive/r39_spells.md), [r40_combat](archive/r40_combat.md), [r45_magic](archive/r45_magic.md), [r47_review](archive/r47_review.md), [r48_harmful](archive/r48_harmful.md), [r52_magic](archive/r52_magic.md), [r58_open](archive/r58_open.md)

## 6. Resistances and the saving throw

### 6.1 The effect-slot array at actor+0x2f0
Integer per slot, 4 bytes each, getter 0x50f7b0 `GetActorResist(slot)`, setter 0x50f7c0; a plain percent (100 = immune,
negative = weakness, no clamp on the stored sum). Slot numbers follow MWSE's effect-attribute enum; slot 0x1c (28) means
"none" when a handler passes it [settled; r40_combat §1.1, r47_review CONFIRMED 0x50f7b0, r48_harmful §2,
r48_combat_stats §2].

| slot | offset | holds | raised by / lowered by |
|---|---|---|---|
| 0 | +0x2f0 | Attack bonus | 117 Fortify Attack |
| 1 | +0x2f4 | Sanctuary | 42 |
| 2 | +0x2f8 | Resist Magicka | 93 / 31 |
| 3 | +0x2fc | Resist Fire | 90, 4 Fire Shield / 28 |
| 4 | +0x300 | Resist Frost | 91, 6 Frost Shield / 29 |
| 5 | +0x304 | Resist Shock | 92, 5 Lightning Shield / 30 |
| 6 | +0x308 | Resist Common Disease | 94 / 32 |
| 7 | +0x30c | Resist Blight | 95 / 33 |
| 8 | +0x310 | Resist Corprus | 96 / 34 |
| 9 | +0x314 | Resist Poison | 97 / 35 |
| 10 | +0x318 | Resist Paralysis | 99 / none |
| 11 | +0x31c | Chameleon | 40 |
| 12 | +0x320 | Resist Normal Weapons | 98 / 36 |
| 13 | +0x324 | Water Breathing | 0 |
| 14 | +0x328 | Water Walking | 2 |
| 15 | +0x32c | Swift Swim | 1 |
| 16 | +0x330 | Jump | 9 |
| 17 | +0x334 | Levitate | 10 |
| 18 | +0x338 | Shield (armor bonus) | 3 |
| 19 | +0x33c | Sound | 48 |
| 20 | +0x340 | Silence | 46 |
| 21 | +0x344 | Blind | 47 |
| 22 | +0x348 | Paralyze | 45 |
| 23 | +0x34c | Invisibility | 39 |
| 24-27 | +0x350.. | Fight, Flee, Hello, Alarm | 49-56, 101 (Fight +0x350, Flee +0x354) |

[settled; r40_combat §1.1, r45_magic §2, r16 §3, r47_review CONFIRMED 0x50f7b0, r47_mwse_ida §5, r48_combat_stats §2]

### 6.2 How a slot's value is built
- An accumulator, never recomputed: a Resist/Weakness effect is AppliedOnce; when it starts its magnitude is rolled once,
  multiplied by (1 - r/100) (r = that effect's own resist), signed (+ Resist, - Weakness), and added to the slot; at its
  end the stored values are applied with the opposite sign. So resist[slot] = sum over running effects of +/- rolled
  magnitude x (1 - r_effect/100), each term truncated toward zero [settled; r40_combat §1.2, r48_harmful §2].
- Sources: spells, powers, potions and enchantments cast on the actor (while they run); abilities, diseases, blights and
  curses (SPEL types 1-4) in its spell list, started as active spells at load by 0x52c9b0 (the actor's list, then for an
  NPC or the player the race/class/birthsign spells from base vfunc +0x60, then for the player the extra player list),
  persisting with no duration clip; worn constant-effect enchantments (section 11.2) [settled; r40_combat §1.2,
  r52_followups §1].
- A Resist effect is never resisted itself (slot 0x1c); Weakness effects take Resist Magicka (slot 2), so Resist
  Magicka shrinks a Weakness to Fire [settled; r40_combat §1.2].
- The r applied to an effect is a SNAPSHOT taken at its start and stored (entry +4); later changes to the array do not
  alter an effect already running [settled; r40_combat §1.2, r40_combat §1.4].

### 6.3 Which slot each effect consults
- Own slot only (Resist Magicka is not added): 14 Fire Damage (3), 16 Frost Damage (4), 15 Shock Damage (5), 27 Poison
  (9), 45 Paralyze (10) [settled; r40_combat §1.3].
- Slot 2 (Resist Magicka): 7 Burden; 17-21 Drain; 22-26 Damage of the same stats (17 and 22 at 0x460087); 28-36 all
  Weakness; 44 Charm; 46 Silence; 47 Blind; 48 Sound; 49-56 Calm/Frenzy/Demoralize/Rally; 85-89 Absorb; 101 Turn Undead
  [settled; r40_combat §1.3, r58_open §17].
- Others: 132 Corprus by Resist Corprus; 133 Vampirism by Resist Common Disease [corrected; r52_magic §"Corprus
  (0x464490)", r52_magic §"Vampirism (0x464280)" over r45_magic §2 rows 132-133 (never resisted)].
- Never resisted (0x1c): 0-6, 8-13, 39-43, 57 Dispel, 58 Soultrap, 59-66, 67/68, 69-73 Cures, 74-78 Restore, 79-84
  Fortify, 90-99 Resist, 100, 102-116 Summons, 117-129 Bound and others; Sun Damage 135 [settled; r40_combat §1.3,
  r52_magic §"Sun Damage (0x464bb0, calcSunDamageScalar 0x440630)"].
- 37/38 Disintegrate go through 0x518460 with resist slot 0 (none): 8.11. [corrected; Play 2026-12-28 over r40_combat
  §1.3]

### 6.4 The resist roll (0x517e40)
Done once per target entry, at the start (state 4/8); arguments: the active spell, the target's entry, the effect index,
the slot [settled; r31 §"The resist roll (FUN_00517e40, called", r40_combat §1.4, r33 §"Checked against the original, and"
(unpatched)].
1. r = 0 with no roll when: the slot is 0x1c; the active spell's "no resist" byte +0x18 is set; the source is an
   ability (source type 1 and SPEL type 1); or the target is not the player and the source is a disease (SPEL type 3)
   or blight (+0x30 == 2) spell.
2. base = the target's slot value (0 for 0x1c).
3. save = (Willpower + 0.1 x Luck) x fatigueTerm (0x527610). cc = the CASTER's cast chance (0x4aa950 with check-magicka
   1) when the source is a spell with a living caster, else 100; if cc != 0, save = save / cc x 50 (an enchantment or
   potion source halves it; a silenced caster or one now short of magicka gives cc = 0 and the division is skipped).
4. roll = rand() x 100/32767 (0-100); for a NoMagnitude effect (flag 0x8: Water Breathing, Water Walking,
   Invisibility, Paralyze 45, Silence 46, Soultrap 58...) roll = roll - base.
5. save <= roll: extra = 0. Else NoMagnitude: extra = 100. Else extra = roll/save if save < 100, else roll x 0.01.
6. r = min(base + extra, 100); no lower bound (a weakness makes the effect stronger).
7. r within 0.001 of 100: resisted (message, state 7). Else the effect lands with magnitude x (1 - r/100).

- Net: for magnitude effects the base resist is the whole story (the saving throw adds under one point); for
  NoMagnitude effects it is a chance, resisted with probability min(1, (save + base)/100), and a Paralyze that lands
  lands at full strength [settled; r40_combat §1.4, r31 §"The resist roll (FUN_00517e40, called"].
- App (as of r31): `castSpell` lands Burden and Drain Strength as magnitude x (1 - min(resist, 100)/100) with Resist
  Magicka less Weakness to Magicka as `move.resistMagicka`; the saving throw is left out [r31 §"Status (Preview,
  2026-12-07)"].

### 6.5 Resist Normal Weapons on a weapon blow (0x5568f0)
- Reads the VICTIM's slot 12 (+0x320): dmg' = dmg x (1 - R/100) (negative R raises it; R >= 100 makes it <= 0, skipping
  the health/knockdown step, which needs dmg' > 0.001). Applied only when the attacker's weapon exists, is not enchanted
  (vfunc +0xd0 == 0) and its flag byte +0x70 bit 0 (ignore normal weapon resistance) is clear; for a projectile the ammo
  must pass the same two tests. No weapon (creature attacks, fists): not reduced [settled; r40_combat §1.5].
- Player attacker and a victim value of exactly 100: sMagicTargetResistsWeapons (GMST 1452, 0x5ac) [settled;
  r40_combat §1.5].
- Then the werewolf rule: victim flag +0x10 bit 10 and weapon flag +0x70 bit 1 (silver): dmg x
  fWereWolfSilverWeaponDamageMult (GMST 1238, 0x4d6). Then the hit reaction 0x557840; spells never take this path
  [settled; r40_combat §1.5].

Sources: [r16](archive/r16.md), [r31](archive/r31.md), [r33](archive/r33.md), [r40_combat](archive/r40_combat.md), [r45_magic](archive/r45_magic.md), [r47_mwse_ida](archive/r47_mwse_ida.md), [r47_review](archive/r47_review.md), [r48_combat_stats](archive/r48_combat_stats.md), [r48_harmful](archive/r48_harmful.md), [r52_followups](archive/r52_followups.md), [r52_magic](archive/r52_magic.md), [r58_open](archive/r58_open.md)

## 7. The effects, ids 0-142

Flags are the raw word from 0x747d88 (section 1.4). Slot is the resist slot the handler passes (- = 0x1c, never
resisted). Details for groups are in section 8 onwards. Unless the row says otherwise, the source is r45_magic §2.

| id | effect | handler | flags | slot | what it does | status; sources |
|---|---|---|---|---|---|---|
| 0 | Water Breathing | 0x45f170 | 0x11c8 | - | +0x324 counter; while > 0 the drowning timer does not run | settled; r45_magic §2 |
| 1 | Swift Swim | 0x45f1d0 | 0x11c0 | - | +0x32c; swim speed x (1 + this/100) | settled; r45_magic §2 |
| 2 | Water Walking | 0x45f230 | 0x11c8 | - | +0x328; stands on water; at the end vfunc +0x74(1) restores the water test | settled; r45_magic §2 |
| 3 | Shield | 0x45f2b0 | 0x11e0 | - | +0x338 armor-rating bonus | settled; r45_magic §2 |
| 4 | Fire Shield | 0x45f310 | 0x11e0 | - | adds to Resist Fire +0x2fc; burns melee/ranged attackers (8.3) | settled; r60_enchanted_items §5, r45_magic §2 |
| 5 | Lightning Shield | 0x45f410 | 0x11e0 | - | as 4, Resist Shock +0x304 | settled; r60_enchanted_items §5, r45_magic §2 |
| 6 | Frost Shield | 0x45f390 | 0x11e0 | - | as 4, Resist Frost +0x300 | settled; r60_enchanted_items §5, r45_magic §2 |
| 7 | Burden | 0x45f490 | 0x11d0 | 2 | encumbrance (+0x2cc) current up by magnitude | settled; r45_magic §2, r31 §"Which slot each modeled effect" |
| 8 | Feather | 0x45f5c0 | 0x11c0 | - | encumbrance current down by magnitude | settled; r45_magic §2, r31 §"Which slot each modeled effect" |
| 9 | Jump | 0x45f6f0 | 0x11c0 | - | +0x330; +64 x magnitude to the jump launch, minus magnitude from fall distance | settled; r45_magic §2 |
| 10 | Levitate | 0x45f750 | 0x11e0 | - | +0x334, flying state; refused while levitation is disabled (8.2) | settled; r45_magic §2, r52_misc §6 |
| 11 | Slow Fall | 0x45f840 | 0x11c0 | - | caps fall speed: whole speed x (1 - m/200) each frame; no fall damage (8.2) | corrected; r52_magic §"Slow Fall (0x45f840, updateConstantVelocity 0x55e7a0)" over r45_magic §2 |
| 12 | Lock | 0x45f9a0 | 0x11184 | - | door/container: lock at magnitude if unlocked or lower; never lowers (8.7) | settled; r45_magic §2, r52_followups §3 |
| 13 | Open | 0x45fb40 | 0x11184 | - | unlocks when lock level <= magnitude; trap untouched (8.7) | corrected; r52_followups §3 over r45_magic §2 |
| 14 | Fire Damage | 0x45ff20 | 0x1f0 | 3 | health current down per frame | settled; r45_magic §2 |
| 15 | Shock Damage | 0x45ff80 | 0x1f0 | 5 | as 14 | settled; r45_magic §2 |
| 16 | Frost Damage | 0x45ffe0 | 0x1f0 | 4 | as 14 | settled; r45_magic §2 |
| 17 | Drain Attribute | 0x460040 | 0x11d2 | 2 | attribute modifier (+0x254 + 12 x index) down, restored at end | settled; r45_magic §2, r58_open §17 |
| 18 | Drain Health | 0x460120 | 0x11f0 | 2 | health modifier down (max drops, current rescaled), restored | settled; r45_magic §2 |
| 19 | Drain Magicka | 0x460180 | 0x11d0 | 2 | as 18 on +0x2c0; player HUD refresh | settled; r45_magic §2 |
| 20 | Drain Fatigue | 0x460300 | 0x11d0 | 2 | as 18 on +0x2d8 | settled; r45_magic §2 |
| 21 | Drain Skill | 0x460240 | 0x11d1 | 2 | skill (vfunc +0xd0) modifier down, restored | settled; r45_magic §2 |
| 22 | Damage Attribute | 0x460040 | 0x1d2 | 2 | attribute current down per frame, floor 0, stays | settled; r45_magic §2, r58_open §17 |
| 23 | Damage Health | 0x460120 | 0x1f0 | 2 | health current down per frame; death/knock reaction; 0 duration = one hit | settled; r45_magic §2 |
| 24 | Damage Magicka | 0x460180 | 0x1d0 | 2 | magicka current down per frame | settled; r45_magic §2 |
| 25 | Damage Fatigue | 0x460300 | 0x1d0 | 2 | fatigue current down per frame | settled; r45_magic §2 |
| 26 | Damage Skill | 0x460240 | 0x1d1 | 2 | skill current down per frame, floor 0 | settled; r45_magic §2 |
| 27 | Poison | 0x4603c0 | 0x1f0 | 9 | health current down per frame | settled; r45_magic §2 |
| 28 | Weakness to Fire | 0x460420 | 0x11d0 | 2 | subtracts from +0x2fc | settled; r45_magic §2 |
| 29 | Weakness to Frost | 0x460480 | 0x11d0 | 2 | subtracts from +0x300 | settled; r45_magic §2 |
| 30 | Weakness to Shock | 0x4604e0 | 0x11d0 | 2 | subtracts from +0x304 | settled; r45_magic §2 |
| 31 | Weakness to Magicka | 0x460540 | 0x11d0 | 2 | subtracts from +0x2f8 | settled; r45_magic §2, r31 §"Which slot each modeled effect" |
| 32 | Weakness to Common Disease | 0x4605a0 | 0x11d0 | 2 | subtracts from +0x308 | settled; r45_magic §2 |
| 33 | Weakness to Blight | 0x460600 | 0x11d0 | 2 | subtracts from +0x30c | settled; r45_magic §2 |
| 34 | Weakness to Corprus | 0x460660 | 0x11d0 | 2 | subtracts from +0x310 | settled; r45_magic §2 |
| 35 | Weakness to Poison | 0x4606c0 | 0x11d0 | 2 | subtracts from +0x314 | settled; r45_magic §2 |
| 36 | Weakness to Normal Weapons | 0x460720 | 0x11d0 | 2 | subtracts from +0x320 | settled; r45_magic §2 |
| 37 | Disintegrate Weapon | 0x460780 | 0x1d0 | none | the readied weapon's condition (8.11) | settled; Play 2026-12-28 |
| 38 | Disintegrate Armor | 0x4608c0 | 0x1d0 | none | a worn armor piece's condition (8.11) | settled; Play 2026-12-28 |
| 39 | Invisibility | 0x460d30 | 0x11c8 | - | +0x34c; model alpha 0.25 player / 0.05 others; ends on own actions (8.4) | settled; r45_magic §2, r52_followups §4 |
| 40 | Chameleon | 0x460be0 | 0x31c0 | - | +0x31c; alpha 1 - N/100, N capped 75, player at least 25 (8.4) | corrected; r58_open §7 over r45_magic §2 |
| 41 | Light | 0x460ed0 | 0x11c0 | - | attaches/adds a coloured point light, attenuation 3/(22 M) (8.5) | settled; r46_todo §6, r52_magic §"Light and Night Eye" |
| 42 | Sanctuary | 0x460e70 | 0x11c0 | - | +0x2f4 (slot 1); lowers attackers' hit chance | settled; r16 §3, r45_magic §2 |
| 43 | Night Eye | 0x4610f0 | 0x11c0 | - | player only: vision value +0x5c8 + m/100, clamped 0..1 (8.5) | settled; r46_todo §6 |
| 44 | Charm | 0x4611f0 | 0x1180 | 2 | NPCs only: disposition modifier via 0x54dc90, total kept <= 100; undone | settled; r45_magic §2 |
| 45 | Paralyze | 0x461350 | 0x11d8 | 10 | +0x348 counter; state +0xdc 0xe (land) / 0xf (water); player input dead | settled; r45_magic §2 |
| 46 | Silence | 0x461490 | 0x11d8 | 2 | +0x340; cast chance 0 while non-zero | settled; r45_magic §2, r39_spells §2.1 |
| 47 | Blind | 0x4614f0 | 0x11d0 | 2 | +0x344 (slot 21), less from the attacker's hit roll; on the player added with its sign turned (0x4615e8), so a blinded player hits better, and the screen darkens | corrected; Play 2026-12-28 over r48_combat_stats §2, r16 §3 over r45_magic §2 (NPC effect unread) |
| 48 | Sound | 0x461690 | 0x11d0 | 2 | taken off +0x33c, which the cast chance adds in; plays `magic sound` on the player; App (as of r125): not in the chance | settled; r125 §2, r45_magic §2 |
| 49 | Calm Humanoid | 0x461800 | 0x11180 | 2 | Fight minus magnitude; stops combat each frame (8.6) | corrected; r52_magic §"Calm, Frenzy, Rally, Demoralize (0x461800-0x461b50)" over r45_magic §2 (M-L) |
| 50 | Calm Creature | 0x4619e0 | 0x11180 | 2 | as 49, creatures | corrected; r52_magic §"Calm, Frenzy, Rally, Demoralize (0x461800-0x461b50)" over r45_magic §2 |
| 51 | Frenzy Humanoid | 0x461890 | 0x11180 | 2 | Fight plus magnitude | corrected; r52_magic §"Calm, Frenzy, Rally, Demoralize (0x461800-0x461b50)" over r45_magic §2 |
| 52 | Frenzy Creature | 0x461a70 | 0x11180 | 2 | as 51, creatures | corrected; r52_magic §"Calm, Frenzy, Rally, Demoralize (0x461800-0x461b50)" over r45_magic §2 |
| 53 | Demoralize Humanoid | 0x461970 | 0x11180 | 2 | Flee plus magnitude | corrected; r52_magic §"Calm, Frenzy, Rally, Demoralize (0x461800-0x461b50)" over r45_magic §2 |
| 54 | Demoralize Creature | 0x461b50 | 0x11180 | 2 | as 53, creatures | corrected; r52_magic §"Calm, Frenzy, Rally, Demoralize (0x461800-0x461b50)" over r45_magic §2 |
| 55 | Rally Humanoid | 0x461900 | 0x11180 | 2 | Flee minus magnitude | corrected; r52_magic §"Calm, Frenzy, Rally, Demoralize (0x461800-0x461b50)" over r45_magic §2 |
| 56 | Rally Creature | 0x461ae0 | 0x11180 | 2 | as 55, creatures | corrected; r52_magic §"Calm, Frenzy, Rally, Demoralize (0x461800-0x461b50)" over r45_magic §2 |
| 57 | Dispel | 0x461cc0 | 0x1c4 | - | removes each active type-0 spell with rand%100 <= the shared number 0x7c830c, grown by m x frame time each frame (8.8) | corrected; r70_open_rows §1 over r45_magic §2, r45_magic §3 |
| 58 | Soultrap | 0x463270 | 0x111b8 | - | fills the caster's smallest fitting soul gem when the target dies (8.9) | corrected; r52_magic §"Soultrap (0x463270, fillSoulGemForActor 0x49ac30)" over r45_magic §2 |
| 59 | Telekinesis | 0x4634d0 | 0x1040 | - | player only: + magnitude x 22 units of activate reach | settled; r45_magic §2 |
| 60 | Mark | 0x463580 | 0x104c | - | player only: stores position, facing, cell (section 10) | settled; r67_teleports §1 |
| 61 | Recall | 0x463650 | 0x104c | - | player only: goes to the mark | settled; r67_teleports §1 |
| 62 | Divine Intervention | 0x463820 | 0x104c | - | player only: to the Imperial-shrine marker found by grid search | corrected; r67_teleports §1-2 over r45_magic §2 |
| 63 | Almsivi Intervention | 0x463900 | 0x104c | - | as 62 with the temple marker | corrected; r67_teleports §1-2 over r45_magic §2 |
| 64 | Detect Animal | 0x4639e0 | 0x1040 | - | player only: range bucket player+0x5d4 (creatures and NPCs) | settled; r45_magic §2 |
| 65 | Detect Enchantment | 0x463a90 | 0x1040 | - | bucket player+0x5d0, ENCH scan | settled; r45_magic §2 |
| 66 | Detect Key | 0x463b10 | 0x1040 | - | bucket player+0x5cc, key scan | settled; r45_magic §2 |
| 67 | Spell Absorption | 0x463b90 | 0x11c0 | - | runs only; the rule is in 0x516d90 (4.1) | settled; r58_open §3 |
| 68 | Reflect | 0x463b90 | 0x11c0 | - | as 67 (4.1) | settled; r58_open §3 |
| 69 | Cure Common Disease | 0x461bc0 | 0x1cc | - | removes type-3 spells at 100%, off the spell list | settled; r45_magic §2-3 |
| 70 | Cure Blight Disease | 0x461c40 | 0x1cc | - | removes type-2 spells, sparing those with Corprus | settled; r45_magic §2-3 |
| 71 | Cure Corprus | 0x461dc0 | 0x1cc | - | ends every effect 132 (0x455880, 100%) | settled; r45_magic §2-3 |
| 72 | Cure Poison | 0x461ec0 | 0x1cc | - | ends every effect 27 | settled; r45_magic §2-3 |
| 73 | Cure Paralyzation | 0x461e40 | 0x1cc | - | ends every effect 45 | settled; r45_magic §2-3 |
| 74 | Restore Attribute | 0x461f40 | 0x1c2 | - | attribute current up per frame, capped at base; App (as of r125): only constant and disease effects of 7, 8, 22, 26, 74, 78 land, not a cast or potion | settled; r45_magic §2 |
| 75 | Restore Health | 0x462030 | 0x1c0 | - | health current up per frame, then 0x527bc0 | settled; r45_magic §2 |
| 76 | Restore Magicka | 0x4620b0 | 0x1c0 | - | magicka current up; HUD refresh | settled; r45_magic §2 |
| 77 | Restore Fatigue | 0x462180 | 0x1c0 | - | fatigue current up; HUD refresh | settled; r45_magic §2 |
| 78 | Restore Skill | 0x462250 | 0x1c1 | - | skill current up, capped at base | settled; r45_magic §2 |
| 79 | Fortify Attribute | 0x462330 | 0x11c2 | - | attribute modifier up; state 7 at once if the attribute byte is -1 | settled; r45_magic §2, r31 §"Which slot each modeled effect" |
| 80 | Fortify Health | 0x462410 | 0x11c0 | - | health modifier up, current rescaled | settled; r45_magic §2 |
| 81 | Fortify Magicka | 0x462470 | 0x11c0 | - | as 80 on magicka; HUD refresh | settled; r45_magic §2 |
| 82 | Fortify Fatigue | 0x462530 | 0x11c0 | - | as 80 on fatigue; HUD refresh | settled; r45_magic §2 |
| 83 | Fortify Skill | 0x4625f0 | 0x11c1 | - | skill modifier up | settled; r45_magic §2 |
| 84 | Fortify Maximum Magicka | 0x4626e0 | 0x11c0 | - | adds 0.1 per point to the magicka multiplier, then the derived values again; App (as of r109): at character creation only | settled; r70_open_rows §10, r109_autoequip_shields_disabled_lists §7 |
| 85 | Absorb Attribute | 0x4627f0 | 0x21192 | 2 | target modifier down, caster up, once, undone both sides (8.1) | settled; r40_combat §5 |
| 86 | Absorb Health | 0x462940 | 0x20190 | 2 | per frame target loses t, caster gains t (8.1) | settled; r40_combat §5 |
| 87 | Absorb Magicka | 0x462a00 | 0x20190 | 2 | as 86 on magicka | settled; r40_combat §5 |
| 88 | Absorb Fatigue | 0x462b60 | 0x20190 | 2 | as 86 on fatigue | settled; r40_combat §5 |
| 89 | Absorb Skill | 0x462cc0 | 0x21191 | 2 | as 85 on a skill | settled; r40_combat §5 |
| 90 | Resist Fire | 0x462e00 | 0x11c0 | - | adds to +0x2fc | settled; r45_magic §2 |
| 91 | Resist Frost | 0x462e60 | 0x11c0 | - | +0x300 | settled; r45_magic §2 |
| 92 | Resist Shock | 0x462ec0 | 0x11c0 | - | +0x304 | settled; r45_magic §2 |
| 93 | Resist Magicka | 0x462f20 | 0x11c0 | - | +0x2f8 | settled; r45_magic §2, r31 §"Which slot each modeled effect" |
| 94 | Resist Common Disease | 0x462f80 | 0x11c0 | - | +0x308 | settled; r45_magic §2 |
| 95 | Resist Blight | 0x462fe0 | 0x11c0 | - | +0x30c | settled; r45_magic §2 |
| 96 | Resist Corprus | 0x463040 | 0x11c0 | - | +0x310 | settled; r45_magic §2 |
| 97 | Resist Poison | 0x4630a0 | 0x11c0 | - | +0x314 | settled; r45_magic §2 |
| 98 | Resist Normal Weapons | 0x463100 | 0x11c0 | - | +0x320 | settled; r45_magic §2 |
| 99 | Resist Paralysis | 0x463160 | 0x11c0 | - | +0x318 | settled; r45_magic §2 |
| 100 | Remove Curse | 0x461d40 | 0x1c0 | - | each frame removes each curse with rand%100 <= its shared number 0x7c8310, grown by m x frame time (8.8) | corrected; r70_open_rows §1, r52_magic §"Remove Curse (0x461d40, clearSpellByCastType 0x4556c0)" over r45_magic §2 |
| 101 | Turn Undead | 0x4631c0 | 0x11190 | 2 | Undead creatures only: Flee plus magnitude (8.6) | corrected; r52_magic §"Turn Undead (0x4631c0)" over r45_magic §2 |
| 102 | Summon Scamp | 0x463e00 | 0x9048 | - | summon routine 0x466950 with sMagicScampID (section 9) | settled; r45_magic §2 |
| 103 | Summon Clannfear | 0x463e30 | 0x9048 | - | as 102 | settled; r45_magic §2 |
| 104 | Summon Daedroth | 0x463e60 | 0x9048 | - | as 102 | settled; r45_magic §2 |
| 105 | Summon Dremora | 0x463e90 | 0x9048 | - | as 102 | settled; r45_magic §2 |
| 106 | Summon Ancestral Ghost | 0x463ec0 | 0x9048 | - | as 102 | settled; r45_magic §2 |
| 107 | Summon Skeletal Minion | 0x463ef0 | 0x9048 | - | as 102 | settled; r45_magic §2 |
| 108 | Summon Least Bonewalker | 0x463f20 | 0x9048 | - | as 102 | settled; r45_magic §2 |
| 109 | Summon Greater Bonewalker | 0x463f50 | 0x9048 | - | as 102 | settled; r45_magic §2 |
| 110 | Summon Bonelord | 0x463f80 | 0x9048 | - | as 102 | settled; r45_magic §2 |
| 111 | Summon Winged Twilight | 0x463fb0 | 0x9048 | - | as 102 | settled; r45_magic §2 |
| 112 | Summon Hunger | 0x463fe0 | 0x9048 | - | as 102 | settled; r45_magic §2 |
| 113 | Summon Golden Saint | 0x464010 | 0x9048 | - | as 102 | settled; r45_magic §2 |
| 114 | Summon Flame Atronach | 0x464040 | 0x9048 | - | as 102 | settled; r45_magic §2 |
| 115 | Summon Frost Atronach | 0x464070 | 0x9048 | - | as 102 | settled; r45_magic §2 |
| 116 | Summon Storm Atronach | 0x4640a0 | 0x9048 | - | as 102 | settled; r45_magic §2 |
| 117 | Fortify Attack | 0x464220 | 0x11c0 | - | +0x2f0 (slot 0), added to the attacker's hit chance | settled; r45_magic §2, r48_combat_stats §2 |
| 118 | Command Creature | 0x463490 | 0x1180 | - | creature becomes the caster's follower if magnitude >= its level | settled; r45_magic §2 |
| 119 | Command Humanoid | 0x4634b0 | 0x1180 | - | as 118, NPCs | settled; r45_magic §2 |
| 120 | Bound Dagger | 0x463be0 | 0x5048 | - | bound weapon routine 0x465b70 (section 9) | settled; r45_magic §2 |
| 121 | Bound Longsword | 0x463c10 | 0x5048 | - | as 120 | settled; r45_magic §2 |
| 122 | Bound Mace | 0x463c40 | 0x5048 | - | as 120 | settled; r45_magic §2 |
| 123 | Bound Battle Axe | 0x463c70 | 0x5048 | - | as 120 | settled; r45_magic §2 |
| 124 | Bound Spear | 0x463ca0 | 0x5048 | - | as 120 | settled; r45_magic §2 |
| 125 | Bound Longbow | 0x463cd0 | 0x5048 | - | as 120 | settled; r45_magic §2 |
| 126 | Extra Spell | 0x464c90 | 0x1188 | - | NPC only: strips worn armor/clothing except helmet and pants (8.12) | settled; r52_misc §5 |
| 127 | Bound Cuirass | 0x463d00 | 0x5048 | - | bound armor routine 0x466270 | settled; r45_magic §2 |
| 128 | Bound Helm | 0x463d30 | 0x5048 | - | as 127; refused for beast races | settled; r45_magic §2 |
| 129 | Bound Boots | 0x463d60 | 0x5048 | - | as 127; refused for beast races | settled; r45_magic §2 |
| 130 | Bound Shield | 0x463d90 | 0x5048 | - | as 127 | settled; r45_magic §2 |
| 131 | Bound Gloves | 0x463dc0 | 0x5048 | - | as 127, both gauntlet ids | settled; r45_magic §2 |
| 132 | Corprus | 0x464490 | 0x1048 | 8 | every 24 game hours re-applies the spell's once effects (8.12) | corrected; r52_magic §"Corprus (0x464490)" over r45_magic §2 |
| 133 | Vampirism | 0x464280 | 0x104c | 6 | sets the vampire flag and swaps the head (8.12) | corrected; r52_magic §"Vampirism (0x464280)" over r45_magic §2 |
| 134 | Summon Centurion Sphere | 0x4640d0 | 0x1048 | - | as 102 with sMagicCenturionSphereID | settled; r45_magic §2 |
| 135 | Sun Damage | 0x464bb0 | 0x40 | - | health per second = magnitude x sun scale (8.12) | settled; r52_magic §"Sun Damage (0x464bb0, calcSunDamageScalar 0x440630)" |
| 136 | Stunted Magicka | 0x464f20 | 0x11c8 | - | sets/clears actor flag +0x10 bit 18 (8.12) | settled; r52_misc §5 |
| 137 | Summon Fabricant | 0x464100 | 0x1048 | - | as 102 with sMagicFabricantID | settled; r45_magic §2 |
| 138 | Summon Creature01 | 0x464130 | 0x1048 | - | as 102 with sMagicCreature01ID | settled; r45_magic §2 |
| 139 | Summon Creature02 | 0x464160 | 0x1048 | - | as 102 with sMagicCreature02ID | settled; r45_magic §2 |
| 140 | Summon Creature03 | 0x464190 | 0x1048 | - | as 102 with sMagicCreature03ID | settled; r45_magic §2 |
| 141 | Summon Creature04 | 0x4641c0 | 0x1048 | - | as 102 with sMagicCreature04ID | settled; r45_magic §2 |
| 142 | Summon Creature05 | 0x4641f0 | 0x1048 | - | as 102 with sMagicCreature05ID | settled; r45_magic §2 |

- The handler table's ids match MWSE's IDA names for all 143 entries [settled; r47_review CONFIRMED 0x7884b0].
- In the shipped data 138-142 were wolf, bear, bonewolf and Creature 04/05 [open (M); r45_magic §2].

Sources: [r16](archive/r16.md), [r31](archive/r31.md), [r40_combat](archive/r40_combat.md), [r45_magic](archive/r45_magic.md), [r46_todo](archive/r46_todo.md), [r47_review](archive/r47_review.md), [r48_combat_stats](archive/r48_combat_stats.md), [r52_followups](archive/r52_followups.md), [r52_magic](archive/r52_magic.md), [r52_misc](archive/r52_misc.md), [r58_open](archive/r58_open.md), [r60_enchanted_items](archive/r60_enchanted_items.md), [r67_teleports](archive/r67_teleports.md),
[r70_open_rows](archive/r70_open_rows.md)

## 8. Effects in detail

### 8.1 Stat effects: Damage, Drain, Restore, Fortify, Absorb
- Handlers pass the stat object: 0x460120 Damage/Drain Health on +0x2b4; 0x460180 Magicka on +0x2c0; 0x460300 Fatigue on
  +0x2d8; attributes at +0x254 + 12 x index; skills through vfunc +0xd0(skill id). Sign - for Damage and Drain, + for
  Restore (0x462030 Health) and Fortify (0x462410 Health) [settled; r39_spells §3, r40_combat §5].
- Damage Health/Magicka/Fatigue (23-25): the CURRENT value drops each frame (0x401150), not the max; Damage
  Magicka/Fatigue refresh the player's bars; 0-duration Damage Health is one hit of the rolled value [settled;
  r39_spells §3].
- Drain (17-21): applied once, lowers the modifier by the rolled value for the duration (current rescaled by the ratio,
  0x401100), restored at the end. Fortify (79-84): the opposite sign, never resisted [settled; r39_spells §3, r31 §"Which slot each modeled effect"].
- Restore Health/Magicka/Fatigue (75-77): continuous, + current, then 0x527bc0 on health [settled; r39_spells §3].
- Absorb (85-89): thin wrappers (85 0x4627f0, 86 0x462940, 87 0x462a00, 88 0x462b60, 89 0x462cc0; none is a Ghidra
  function) that build a PAIR {target's stat, caster's stat or 0} and pass type tag 0x788790, slot 2, sign "-" and the
  once flag. The caster half exists only when the active spell's caster is an actor (vfunc +0x24) [settled;
  r40_combat §5].
- Absorb's delta t = rolled x (1 - r/100) x (-1) x scale. Target: stat += t (loses |t| of current, floor 0, no cap).
  Caster: gains |t|, capped at max for Health/Magicka/Fatigue; Attribute/Skill have no cap and a floor at 0 [settled;
  r40_combat §5].
- Absorb Health/Magicka/Fatigue (86-88) re-roll every frame x dt (Absorb Health 10 for 5 s moves about 50); r rolled once
  at the start; target loss and caster gain are the same number each frame. Absorb Attribute/Skill (85, 89) roll once;
  at the end the target regains it (capped at max only if it would exceed) and the caster loses it (floor 0) [settled;
  r40_combat §5].
- For the player (either side) the HUD bar is refreshed (0x6262d0 health, 0x626410 attributes/skills) [settled;
  r40_combat §5].
- A spell with an Absorb is harmful (0x10), so the AI scores it as an attack spell [settled; r40_combat §5].
- App (as of r45): `92_wg_combat.js` and `castSpell` follow these rows for Fire/Frost/Shock/Poison, Damage/Restore/Absorb
  22-26, 75-77, 86-88, Drain/Fortify/Burden/Feather [r45_magic §6].

### 8.2 Movement effects
- Burden (7) / Feather (8): change the CURRENT of the encumbrance object (+0x2cc) by magnitude (a sign-flipped delta
  through 0x519850; modifier for ability sources), so carried weight can pass capacity; Feather is never resisted
  [settled; r45_magic §2, r31 §"Which slot each modeled effect"].
- Jump (9): +0x330 (int); StartActorJump adds 64 x magnitude to the launch term; the fall rule subtracts magnitude from the
  fall distance [settled; r45_magic §2].
- Levitate (10): unless levitation is disabled (world controller +0xe1), magnitude to +0x334, vfunc +0x68(magnitude > 0)
  sets the flying state and, if not already flying or swimming, vfunc +0x50(1) starts it; reversed at expiry.
  ComputeFlySpeed: fraction = Speed/100 + Levitate/100; speed = (1 - fEncumberedMoveEffect x burden/capacity) x
  (fMinFlySpeed + (fMaxFlySpeed - fMinFlySpeed) x fraction) [settled; r45_magic §2].
- Levitation disabled: the refusal has no target check: every actor's Levitate fails (state 7) and message 0x242
  (sLevitateDisabled) shows whoever cast it. DisableLevitation (0x1194) also ends the PLAYER's running Levitate (removes
  the sources, zeroes the slot, clears flying, starts a fall when not otherwise flying or swimming); an NPC already
  levitating keeps flying. OpenMW differs (it stops any actor) [settled; r52_misc §6].
- Slow Fall (11; `updateConstantVelocity` 0x55e7a0): every frame of a fall (vertical speed < 0) speed = (speed + gravity
  x dt) x k, k = 1 - magnitude/200, and the physics step adds no gravity of its own that frame; while airborne the
  horizontal speed is also x k. The fall height is reset every frame: no fall damage at any magnitude. It is a top fall
  speed, gravity x dt x k / (1 - k), frame-rate dependent (60 fps: magnitude 10 about 199 units/s, 100 about 10). At 200
  the actor creeps down at one frame's gravity; above 200 k < 0 and the actor bobs [corrected; r52_magic §"Slow Fall
  (0x45f840, updateConstantVelocity 0x55e7a0)" over r45_magic §2 (only the vertical increment scaled by 1 - 0.5 x m/100,
  M)]. Each falling frame turns into a rise [settled; r113 §6]. Mobile flag bit 9 is its mark: set each frame by the effect, cleared by
  the velocity update, and the frame's end (0x564f70) leaves such an actor's speed alone [settled; r116 §3].
- Swift Swim (1): ComputeSwimRunSpeed multiplies by (1 + magnitude/100) [settled; r45_magic §2].
- Water Walking (2) / Water Breathing (0): counters; Water Walking's end calls vfunc +0x74(1); the drowning timer lives in
  the per-frame actor update (not read) [settled; r45_magic §2].
- App (as of r45): none of Levitate, Water Walking, Swift Swim, Slow Fall, Jump, Feather or Burden moves the Preview's
  player (it has no body) [r45_magic §6].

### 8.3 Shield and the elemental shields
- Shield (3): +0x338, added to armor rating in the hit path [settled; r45_magic §2].
- Fire, Lightning, Frost Shield (4, 5, 6; `fireShield` 0x45f310, `lightningShield` 0x45f410, `frostShield` 0x45f390):
  add their magnitude to Fire, Shock and Frost resistance through a private accumulator; the armor Shield is not touched
  [settled; r60_enchanted_items §5, r45_magic §2]. The add is an integer add of the whole-number
  magnitude (read in Fire Shield) [settled; r90_magic_and_player §1].
- Whenever a hit roll on the bearer succeeds (melee or projectile, before any block; 0x555620-0x55578e), each such effect
  burns the attacker: fElementalShieldMult x magnitude x (1 - r/100), r at most 100 = the attacker's resistance to that
  element + max(0, save - rand x 100/32767), save = the share of its fatigue left x 1.25 x (Destruction + 0.2 Willpower +
  0.1 Luck). The difficulty applies when the player is burned; an NPC burned by the player's shield takes it unscaled
  [settled; r60_enchanted_items §5].

### 8.4 Concealment and the senses: Invisibility, Chameleon, Sanctuary, Blind, Sound, Silence, Paralyze
- Invisibility (39, 0x460d30): +0x34c; opacity 0.25 for the player, 0.05 for others (0x542030), 1 when gone. The AI's
  target choice and greeting treat it as unseen (target choice: Invisibility, or Chameleon > 74) [settled;
  r45_magic §2, r52_followups §4, r42_fight §1.3].
- Invisibility ends itself while its actor's attack state is swinging down, hitting, casting, or picking/probing.
  `cancelInvis` 0x52d200 removes all Invisibility (not Chameleon) on: activating anything (0x4e96f0), a pick or probe
  attempt, casting from an enchanted item or drinking a potion (0x514c5e), the alchemy Create button, the player's own
  repair or recharge click (0x60e295), and nothing else: not a repair paid for [settled; r52_followups §4, r60_enchanted_items
  §1; Play 2026-12-28].
- Chameleon (40, `chameleon` 0x460be0), only while no Invisibility runs: N = the Chameleon sum, at most 75; for the
  player at least 25; alpha = 1 - N/100; at a sum <= 0, 1. A model never goes below 0.25 and the player shows 0.75 or less
  from the first point. Set again only when the sum changes or the model stands opaque [corrected; r58_open §7 over
  r45_magic §2 (extra rules at >= 75 and a different mapping <= 25, M)]. Combat hit chance reads it (min(100,
  fCombatInvisoMult x slot)) [settled; r48_combat_stats §2].
- Sanctuary (42, 0x460e70): passes actor+0x2f4 to 0x518460; read in the hit roll as min(100, slot) on the defender's side
  [settled; r16 §3, r48_combat_stats §2].
- Blind (47, 0x4614f0): reads and writes +0x344; for the player magnitude x 0.01 goes into the screen blind object (world
  +0x358); the hit roll subtracts slot 21 from the attacker's side [settled; r16 §3, r45_magic §2, r48_combat_stats §2].
- Sound (48, 0x461690): +0x33c, added into the cast chance (2.2) [settled; r45_magic §2].
- Silence (46, 0x461490): +0x340; cast chance 0 while non-zero; NoMagnitude, so Resist Magicka acts as a chance
  [settled; r45_magic §2, r40_combat §1.4].
- Paralyze (45, 0x461350): counter +0x348; at the start the actor's state +0xdc becomes 0xe on land or 0xf in water (the
  near-water test with 50.0); its actions stop and the player's input is dead while > 0; Resist Paralysis (slot 10)
  acts as a chance; undone at expiry [settled; r45_magic §2].
- App (as of r45/r58): Chameleon, Invisibility, Sanctuary exist only as test switches; `93_wg_magic.js` `alpha` lacks
  Chameleon's two limits and nothing draws it [r45_magic §6, r58_open §7].

### 8.5 Light and Night Eye
- Light (41, 0x460ed0): once-effect through 0x518460; then, for a target with a model: the colour from the effect record
  (0x4ba590 by id) bytes +0xf8/+0xfc/+0x100, each /255; flag 0x800 would negate colour and sign (a darkening twin), but it is
  looked up by the effect's place in the spell and no word of the table has it: it never happens [corrected; r90_magic_and_player §1 over r46_todo §6].
- The radius grows by 22 for each point of magnitude M: 0x460ed0 passes the old radius + 22 x M [corrected; r90_magic_and_player §1 over r52_magic (radius M)].
- `setLightEffectFalloff` 0x562490(actor, radius) stores the radius in the actor's light wrapper ([actor+0x78], int +4) and writes the
  light's linear attenuation (+0xd4) = 3.0 / radius (0.1 when it is 0); no other radius formula and no GMST [corrected;
  r52_magic §"Light and Night Eye", r47_mwse_ida §5 over r46_todo §6 (use of +0xd4 not traced)].
- 0x5623c0 (with 0x562350) ADDS the colour to the light's current colour (+0xb8, +0xbc, +0xc0); when the sum is exactly
  zero 0x562510 tears the light down. Two Lights add (over 1 per channel possible). Actor flag +0x10 bit 7 is cleared and
  the scene updated (0x6eb000) [settled; r46_todo §6, r47_mwse_ida §5].
- Expiry: the reversal subtracts the colour again, and 22 x M off the radius, so the light goes when the last Light ends [settled;
  r90_magic_and_player §1].
- Any actor target, self or other; Resist Magicka is not consulted [settled; r46_todo §6].
- Night Eye (43, 0x4610f0): on a target that is not the player the entry goes to state 7 at once (NPCs get none). On the
  player: f = delta x 0.01 clamped to [-1, 1]; the vision value (player +0x5c8, `MACP::setVisionModifier` 0x56b830,
  getter 0x56b8a0) += f, clamped to [0, 1]; in an interior the cell lighting is re-applied at once (0x48a2d0). Several
  add; undone at expiry [settled; r46_todo §6, r47_mwse_ida §5].
- Readers of the value n: interior lighting (0x48a2d0 near 0x48a3c4, each ambient channel + n); ComputeAmbientColor
  0x43ef80 (exterior, + n at 0x43f513); UpdateSkyAndWeatherPerFrame (0x4105c6); IsActorInDarkness 0x524d3c (NPC torch
  test); the Get/Set/ModPCVisionBonus opcodes (0x50757a, 0x508199). Both exterior paths add n to each channel of the
  ambient light [settled; r46_todo §6, r47_mwse_ida §5, r70_open_rows §10].

### 8.6 Mind effects: Charm, Calm, Frenzy, Demoralize, Rally, Turn Undead, Command
- Charm (44, 0x4611f0): NPCs only (player ignored); magnitude to the disposition modifier through 0x54dc90, capped so the
  total stays <= 100; undone by subtracting what was added; Resist Magicka roll [settled; r45_magic §2].
- Calm, Frenzy, Demoralize, Rally (49-56, 0x461800-0x461b50): the Humanoid ones end at once on a creature, the Creature
  ones end at once on anything else. Calm: Fight (+0x350) minus magnitude, and while it runs an actor in combat is made to
  stop (every frame; `MACT::stopCombat` 0x558720, the call the Code Patch's fix 8 patches). Frenzy: Fight plus magnitude.
  Demoralize: Flee (+0x354) plus magnitude. Rally: Flee minus magnitude. All resisted by Resist Magicka, all undone at
  expiry; none starts or stops anything else itself [corrected; r52_magic §"Calm, Frenzy, Rally, Demoralize
  (0x461800-0x461b50)", r47_mwse_ida §5 over r45_magic §2 (writes unread, M-L)].
- Command clears the target's combat flag and takes it out of its group; the running package is finished, and at the end only a
  former Follow comes back. One too weak for the level runs that end too. [settled; r128 §3]
- None of 49-56 or 101 can land on the player (flag 0x10000) [settled; r58_open §3].
- Turn Undead (101, 0x4631c0): ends at once on anything but a creature and on a creature whose record type is not Undead
  (2); else Flee plus magnitude, Resist Magicka, undone at expiry [corrected; r52_magic §"Turn Undead (0x4631c0)" over
  r45_magic §2 (fleeing "when the magnitude beats its level", L-M)].
- Command Creature/Humanoid (118/119, 0x463490/0x4634b0): shared routine 0x4651c0 (kind 0 creature, 1 NPC); target must
  be that kind and not the player, else state 7. With magnitude > 0: magnitude < the target's level (vfunc +0x74 of its
  stat block) drops the effect (state 6); else the target becomes the caster's follower (0x464fb0). At expiry 0x4650d0
  returns it to its own behaviour. A Command sets the player's flag bit 15 (0x46504f) [settled; r45_magic §2,
  r60_enchanted_items §4].

### 8.7 Lock and Open
- Lock (12, 0x45f9a0): magnitude > 0 and a door or container (an organic container, flag bit 0 read by vfunc
  +0x174 = 0x4aded0, is skipped; r69_open_rows §5). It locks at the magnitude when the object is unlocked or its level is
  lower; it never lowers a level. Plays "Open Lock" (the same sound both ways) and shows sMagicLockSuccess. Permanent
  [settled; r45_magic §2, r52_followups §3]. Refused, it says nothing; only the effect's hit visual and sound play (0x518460)
  [settled; r72_guesses_and_rows §6].
- App (as of r69): `93_wg_magic.js` `lockOpen` leaves an organic container alone; `castAtObject` still plays the hit (as of r72).
- Open (13, 0x45fb40): the same object kinds, only one that already has lock or trap data. It unlocks when the lock level
  is at most the magnitude, plays "Open Lock", shows sMagicOpenSuccess. It does not touch the trap [corrected;
  r52_followups §3 over r45_magic §2 (compare unread; trap path via 0x4eb0d0)].
- Open on an owned object the player may not use is a trespass, whether or not it unlocks (details in the crime file),
  raised after the lock-or-trap-data test and before the level's [settled; r52_followups §3; Play 2026-12-28].
- Doors and containers take only these two from a Touch (3.2) [settled; r30 §1].

### 8.8 Dispel, the Cures and Remove Curse
- All use 0x4556c0 (`clearSpellByCastType`: manager, target, SPEL type, chance, remove-from-list): it walks the
  target's active spells whose source is a spell record of that type and removes each when rand % 100 <= chance; for
  type 2 (blight) it spares blights that contain Corprus (132) [settled; r45_magic §3].
- Dispel (57, 0x461cc0): type 0 (ordinary spells only; powers, abilities, potions and enchantments survive), chance = the
  rolled magnitude, one try (Code Patch); unpatched, the counter below; never resisted [settled; r45_magic §2-3].
- Cure Common Disease (69, 0x461bc0): type 3, chance 100, removed from the spell list. Cure Blight (70, 0x461c40): type 2
  [settled; r45_magic §2-3].
- Remove Curse (100, 0x461d40): type 4, chance = the counter below (counter + 1 in 100), also taken off the spell list; not
  resisted; it rolls on every frame the effect runs [corrected; r52_magic §"Remove Curse (0x461d40, clearSpellByCastType
  0x4556c0)" over r45_magic §2 (chance unnamed, one-shot, M)].
- All four keep one static counter each (0x7c8304, 0x7c8308, 0x7c830c, 0x7c8310), never reset or saved in the unpatched game: 0 only
  when the program starts. The effect's amount is added, and the remover is called on every frame while it is above 0. With a
  duration the amount is cut to a whole number each frame, so below (frames a second) points it adds nothing; every Dispel of the
  masters lasts 1 second. [corrected; r70_open_rows §1 over r45_magic §2 (one-shot, chance = m)]
- Order and re-rolls: the amount is added first, then the remover is called if the number is over 0. Neither effect has AppliedOnce, so with a
  duration the magnitude is rolled again every frame. The spell the Dispel came from is not spared. After each removal the walk starts again
  at the first spell, so survivors are rolled again. [settled; r74_todo_guesses §1]
- With no duration it is added once but rolled in two frames; with one, the first frame adds nothing; a magnitude of 0 still rolls. Only
  running magic is walked. [settled; r89_play_guesses §5]
- The Code Patch (fix 21) clears Dispel's counter after every call, counts the roll once and ends the effect after one try.
  Remove Curse and the Cures are unchanged. [settled; r70_open_rows §1]
- App (as of r74): `93_wg_magic.js` `chanceStep` keeps Dispel's and Remove Curse's counters (`dispelChance`, `removeCurseChance`) as the
  unpatched game does: added first, the magnitude rolled again each frame with a duration, a Dispel's own spell not spared, the walk
  (`removeType`) started again after each removal; switch 21 is the patch's Dispel. The Cures are still one try at 100. Guesses: TODO.md
  "Dispel and Remove Curse".
- Cure Corprus, Cure Poison, Cure Paralyzation (71, 72, 73) use `removeSpellsByEffect` 0x455880 to end every active
  effect 132, 27, 45 at 100% [settled; r45_magic §3].

### 8.9 Soultrap (58, 0x463270)
- First frame: no caster, nothing; a caster with no soul gem ends it silently; a target that is not a creature or has no
  soul value ends it (sMagicInvalidTarget for the player caster). Never resisted [settled; r52_magic §"Soultrap
  (0x463270, fillSoulGemForActor 0x49ac30)"].
- While it runs: once the creature is dead or dying, the caster's gems are searched (`fillSoulGemForActor` 0x49ac30, in
  the handler itself) and the effect ends, filled or not [corrected; r52_magic §"Soultrap (0x463270, fillSoulGemForActor 0x49ac30)", r47_mwse_ida §5 over r45_magic §2 (filling
  "at death, not read")].
- The gem: only the six built-in soul gem records; an empty instance; capacity = trunc(fSoulGemMult) x the gem's value
  >= the creature's soul; of those, the smallest capacity. On success the soul is written on that gem, the hit effect and
  Conjuration hit sound play and sSoultrapSuccess shows [settled; r52_magic §"Soultrap (0x463270, fillSoulGemForActor 0x49ac30)"].

### 8.10 Telekinesis and the Detects
- Telekinesis (59, 0x4634d0): player only; + magnitude x 22 units of activate reach (stored at 0x56b810/0x56b820),
  lowered at expiry [settled; r45_magic §2].
- Detect Animal/Enchantment/Key (64-66): player only; magnitude added to a range bucket (player +0x5d4, +0x5d0, +0x5cc)
  through 0x4652c0, which rebuilds the map/HUD markers every fMagicDetectRefreshRate seconds; reversed at expiry. The
  animal bucket is shared with NPCs, so 64 detects both [settled; r45_magic §2].

### 8.11 Disintegrate Armor and Weapon (37, 38)
- 0x460780 is the weapon's handler (effect 37), 0x4608c0 the armor's (38); on NPCs and the player only. Each hands the
  piece's condition, as a whole number, to the updater 0x518460. The armor's takes the worn piece itself, the shield
  first (0x460926-0x460a6f). The weapon's takes a copy (`canonicalCopy` 0x465420) that drops the item data of an item that
  is as new, and with none the effect ends: a weapon never worn down is not touched. Each frame's part (magnitude x frame time) is cut to a whole number before it comes off (0x519110), so with a
  duration nothing comes off unless magnitude x frame time reaches 1. Under 1 the piece is taken off at condition 0 and
  the effect ends. The Code Patch's fix 112 takes magnitude x duration off at once. [corrected; Play 2026-12-28 over
  r45_magic §2, r40_combat §1.3]
- With no duration the magnitude is rolled once and taken whole (0x518460); with one it is rolled every frame (flags
  0x1d0 have no "applied once"). The armor order is shield, cuirass, left and right pauldron, left and right bracer, left
  and right gauntlet, helmet, greaves, boots (slots 8, 1, 2, 3, 9, 10, 6, 7, 0, 4, 5), whatever the order of
  the worn list; 2, 6 and 9 are the left ones by the slot names (0x7944f8) [settled; r69_open_rows §5, r72_guesses_and_rows §8].
- App (as of r69): `92_wg_combat.js` `disintegrate`, `disintegrateStep` (Code Patch switch 112), in the game's order
  (`DISINTEGRATE_ORDER`), a bracer known by its record's type (`ownSlot`, as of r72).

### 8.12 Corprus, Vampirism, Sun Damage, Stunted Magicka, Extra Spell
- Corprus (132, 0x464490): resisted by Resist Corprus. It keeps an hour count on the spell instance (game hours, 1 per
  frame in the sleep/wait menu; MWSE: `MagicSourceInstance+0xac corprusHoursSinceLastWorsen`). At 24 it resets and
  worsens: every other AppliedOnce effect of the same spell (Drain, Fortify...) is applied again with its rolled
  magnitude, adding up; the player reads sMagicCorprusWorsens. No other roll or cap. When Corprus is removed (Cure
  Corprus), those effects are reversed by their accumulated total [settled; r52_magic §"Corprus (0x464490)",
  r47_mwse_ida §5].
- Vampirism (133, 0x464280): resisted by Resist Common Disease. A living target only (not state 0x12/0x13): the vampire
  flag is set (`MACH::setVampire` 0x54e840, one byte at MACH+0x564) and the head body part swapped to the race and sex's
  `B_V_..._head_01`; removal clears the flag and restores the old head; the player's portrait is redrawn. No stats
  change (the vampire bonuses are other effects of the disease's spells) [settled; r52_magic §"Vampirism (0x464280)",
  r47_mwse_ida §5].
- Sun Damage (135, 0x464bb0; `calcSunDamageScalar` 0x440630): health lost per second = magnitude x scale, not resisted;
  scale = max(glare x day, fMagicSunBlockedMult x day) held to 0..1 (fMagicSunBlockedMult is GMST 1495, 0.5 in the exe's own table [settled; Play 2026-12-28]); 0 in an
  interior that does not behave like an exterior, and with the sky off. `day` is 1 between sunrise end and sunset, ramps
  0 to 1 over sunrise and 1 to 0 over sunset, 0 at night; `glare` is the weather's Glare View, blended to the next
  weather by transition / its Clouds Maximum Percent (the next weather's value past that) [settled; r52_magic §"Sun
  Damage (0x464bb0, calcSunDamageScalar 0x440630)", r45_magic §2].
- Stunted Magicka (136, 0x464f20): sets actor flag +0x10 bit 18 on a positive change and clears it on a negative one,
  with no check for other sources: a timed one ending on an Atronach ends the birthsign's too. The bit stops magicka
  returning on rest [settled; r52_misc §5]. App (as of r52): a plain per-actor flag, set and cleared by any source
  [r52_misc §5].
- Extra Spell (126, 0x464c90): an NPC only, never the player. It takes off the worn armor and clothing whose type is not
  0, so the helmet and the pants stay (up to seven items), with the sound "item clothes down"; at the end the NPC puts
  exactly those back. Weapons and lights untouched; no shipped spell has it (OpenMW's "all but the pants" is wrong about
  the helmet) [settled; r52_misc §5].

Sources: [r74_todo_guesses](archive/r74_todo_guesses.md), [r72_guesses_and_rows](archive/r72_guesses_and_rows.md), [r16](archive/r16.md), [r30](archive/r30.md), [r31](archive/r31.md), [r39_spells](archive/r39_spells.md), [r40_combat](archive/r40_combat.md), [r42_fight](archive/r42_fight.md), [r45_magic](archive/r45_magic.md), [r46_todo](archive/r46_todo.md), [r47_mwse_ida](archive/r47_mwse_ida.md), [r48_combat_stats](archive/r48_combat_stats.md), [r52_followups](archive/r52_followups.md), [r52_magic](archive/r52_magic.md), [r52_misc](archive/r52_misc.md), [r58_open](archive/r58_open.md), [r60_enchanted_items](archive/r60_enchanted_items.md),
[r69_open_rows](archive/r69_open_rows.md),
[r70_open_rows](archive/r70_open_rows.md)

## 9. Summons and bound items

### 9.1 Summons (102-116, 134, 137-142)
- Each handler fetches its creature id from a GMST (sMagic<X>ID, GMST 1457-1471 in order for 102-116;
  sMagicCenturionSphereID for 134; GMST 1473-1478 sMagicFabricantID, sMagicCreature01ID..05ID for 137-142) and calls the
  common summon routine 0x466950 [settled; r45_magic §2].
- It runs the updater sign-inverted (NoMagnitude, +-1): START spawns the creature (`game_summonCreature` 0x4664c0) as an
  ally following the caster; END (expiry, the caster's death or Dispel) removes it (0x466760). A dead caster/target
  (state 0x13) ends the spell. The summon is a real creature record with its own actor [settled; r45_magic §2].
- One summon per spell per caster: a recast replaces it by the stacking rule (4.2) [settled; r45_magic §2, r30 §2].
- Placement: `game_placeAtActor` 0x45d490 with 132.6 units, direction 0 (front). For each direction
  (`game_placeAtActor_pickLogic` 0x45d7a0) a level ray from the caster's position raised by the player's camera height
  (4), as long as the distance plus the creature's wider horizontal extent; anything hit, next direction. Then the
  ground: outdoors the spot passes at once when the land there is less than fFallDamageDistanceMin below the caster's
  feet; otherwise (always indoors) a ray that long straight down from the raised height must hit something. Order: front,
  left (270 degrees), right (90), behind; none passes: the caster's own position. A found spot is dropped onto what is
  below (a ray from 132.6 above, twice that long). It takes the caster's whole orientation, the player's current cell,
  and a Follow package on the caster [settled; r58_open §2].
- App (as of r58): `93_wg_magic.js` `spawn` places 128 ahead with no wall or ground test [r58_open §2].

### 9.2 Bound weapons and armor (120-131)
- Weapons 120-125: the GMST item id (sMagicBound<X>ID) goes to 0x465b70, sign-inverted: START adds the item to the caster
  and equips it (0x4658f0, after the 0x4657b0 variant for the id); END removes it, and for a dead non-player owner the
  leftover is cleaned from the corpse (0x4efd50) [settled; r45_magic §2].
- Armor 127-131: the same through 0x466270; Bound Gloves uses both the left and right gauntlet ids. Beast-race actors are
  refused Bound Helm and Bound Boots (sNotifyMessage13/14, state 6) [settled; r45_magic §2].
- The equip takes off what the slot rules say (a two-handed one the shield and torch, a shield the two-handed weapon and torch),
  remembered per effect. END: the weapon back only if nothing or the bound one is held, shield and torch only into a free place,
  armor always; nothing on a dead or downed actor. A bound weapon puts the player in the weapon stance (0x56a100). [settled; r128 §2]
- All are NonRecastable (0x4000): a recast while one runs does not land (and, by 4.1, gives the target magicka from a
  running Spell Absorption) [settled; r45_magic §2, r58_open §3].

Sources: [r30](archive/r30.md), [r45_magic](archive/r45_magic.md), [r58_open](archive/r58_open.md)

## 10. Teleport spells and the world switches

### 10.1 Mark, Recall and the Interventions (60-63)
- Handlers 0x463580, 0x463650, 0x463820, 0x463900: only when the target is the player, once as the effect starts; it
  then ends at once. Never resisted. While teleporting is disabled (world controller +0xe0) sTeleportDisabled shows
  instead [settled; r67_teleports §1, r45_magic §2, r52_misc §6].
- Mark (0x56b710) keeps the player's position, facing and current cell; one mark, a new one replaces it; kept in the
  player record [settled; r67_teleports §1, r45_magic §2].
- Recall (0x56b770) goes there (a re-entry byte makes it fire once); with no mark it does nothing and says nothing
  [settled; r67_teleports §1, r45_magic §2].
- An Intervention (Divine: Imperial-shrine marker list; Almsivi: temple marker list; via 0x463740) goes to the marker of
  10.2 with the player's own facing (not the marker's), then shows `VFX_Summon_end` on the player; with no marker nothing
  happens and nothing is said [corrected; r67_teleports §1 over r45_magic §2 ("nearest" marker, "usual spell hit VFX")].
- All three move the player with `game_cellChange` 0x45cef0: no followers [settled; r67_teleports §1].

### 10.2 Finding the marker (0x48ef40, 0x4b96f0, 0x4b93f0; jail's PrisonMarker uses the same search, 0x48ee30)
- Outside: by grid square, not distance. The player's own square first, then square rings of growing size; each ring is
  walked from its south-west corner east, then north, west, south; the first square holding the marker wins. The search
  stops at the first ring in which no square has a CELL record, and at once when the player's own has none [settled;
  r67_teleports §2].
- In a room: the room itself, then the rooms its load doors lead to, depth first, each once. With no marker in any, the
  ring search starts at the exterior spot where the first exterior door met comes out (the caller's last-exterior-square
  value is not used when a room is loaded) [settled; r67_teleports §2].
- In a square, persistent references before temporary ones, deleted ones skipped, a disabled one still counts; which
  plugin placed the marker makes no difference [settled; r67_teleports §2].

### 10.3 DisableTeleporting and DisableLevitation
- Two world-controller bytes (MWSE `WorldController`): +0xe0 teleporting disabled, +0xe1 levitation disabled; the
  constructor (0x40dc7a) starts both at 0 (enabled). Script opcodes 0x10ee/0x10ef and 0x1193/0x1194 set them (the script
  file). Levitate's refusal and DisableLevitation's effect are in 8.2 [settled; r52_misc §6].
- Travel services and doors are not affected by either flag [settled; r52_misc §6].
- Both are saved (PCDT PNAM bits 0x40000 and 0x80000), read back, and cleared by `resetStateOnLoadGame` 0x40e8a0 [settled; r124 §5].

Sources: [r45_magic](archive/r45_magic.md), [r52_misc](archive/r52_misc.md), [r67_teleports](archive/r67_teleports.md)

## 11. Abilities, diseases, curses and constant effects

### 11.1 Spell kinds that never time out
- SPEL types: 0 spell, 1 ability, 2 blight, 3 disease, 4 curse, 5 power [settled; r30 §1, r40_combat §1.2, r45_magic §3].
- Abilities, blights, diseases and curses run until removed or their actor dies, however started (section 5.3); they are
  started as active spells at load by 0x52c9b0 (6.2) [settled; r58_open §5, r40_combat §1.2].
- An ability is never resisted; a disease or blight is not resisted on an actor other than the player [settled;
  r31 §"The resist roll (FUN_00517e40, called", r40_combat §1.4].
- App (as of r58): matches where a disease or ability is worn; a script's Cast of one gets no special case
  [r58_open §5].

### 11.2 Worn constant-effect enchantments
- `Actor::equipItem` 0x4958b0 calls `activateMagic` 0x454a60 (at 0x4964ce) for any equipped item whose enchantment is
  constant effect, with no combat or player test; the NPC and creature clone code equips the best items (0x49ef60,
  0x4d9a20), so the effects are on from load [corrected; r52_followups §1 over r40_combat §1.2 (only while in a fight)].
- `startCombat` 0x530470 applies them again (`applyEquippedConstantEffectEnchs` 0x52cf40) and `stopCombat` 0x558720
  removes them for anyone but the player (0x52d010). So: on from load, off after a fight ends, back at the next fight
  [settled; r52_followups §1, r39_settle §8, r47_review CONFIRMED 0x52cf40].
- A source whose caster has no mobile when it is first processed is dropped (0x514380) [settled; r79_open_rows §6]; a cell load adds the mobiles before
  the next frame's pass, so the effects stay [open (M); r79_open_rows §6].
- The player's constant items stay on always [settled; r40_combat §1.2].

Sources: [r30](archive/r30.md), [r31](archive/r31.md), [r39_settle](archive/r39_settle.md), [r40_combat](archive/r40_combat.md), [r45_magic](archive/r45_magic.md), [r47_review](archive/r47_review.md), [r52_followups](archive/r52_followups.md), [r58_open](archive/r58_open.md)

## 12. Enchanted items in use

### 12.1 Using the readied item (`playerGameInputHandler` 0x568910, `process` 0x514380)
- Picking an item in the magic menu equips it first, unless it is a scroll (0x5e2060) [settled; r60_enchanted_items §1].
- Use with an item readied activates its enchantment at once (the cast animation starts with it), but not for one that
  casts on strike (cast type 1). Cast when used (2) then joins the recharger; cast once (0) is deselected and the magic
  hand put away; one is taken from the inventory (and unequipped) as it is used [settled; r60_enchanted_items §1].
- Cost (0x514ed7-0x514f3b): cast once, none; otherwise (110 - Enchant) x the enchantment's cost / 100, at least 1. The
  charge and the cost are each cut to a whole number and compared; short: the first effect's school failure sound and GMST
  0x5a7 (sMagicInsufficientCharge, 1447), and nothing happens [settled; r60_enchanted_items §1, r39_spells §2.3].
- It never fails otherwise: cast chance 100 whatever the skill, no magicka or fatigue taken. It ends the caster's
  Invisibility (sources 2 and 3) before the charge is looked at [settled; r60_enchanted_items §1].
- Enchant is trained on a paid cast by the player only: use value 1 for cast when used, 3 for cast on strike, none for
  cast once [settled; r60_enchanted_items §1].
- The (110 - Enchant) scale uses the caster's own Enchant, whoever casts [corrected; r70_open_rows §8 over r39_spells §2.3
  ("for the player")].

### 12.2 Cast on strike (`game_combatHitRoll` 0x555290, `MobileProjectile::onActorCollision` 0x573860)
- As the hit roll succeeds, before any block: a readied weapon of type 0-8 whose enchantment casts on strike activates
  it, by the same cost, and joins the recharger; any actor's [settled; r60_enchanted_items §2].
- A bow or crossbow never does (type 9 and up). An arrow, bolt or thrown weapon that hits activates its OWN on-strike
  enchantment with a fresh item's full charge; one with any enchantment is never kept by whoever it hit. On water it goes
  off there, area and all (0x573670) [settled; r60_enchanted_items §2, r58_open §16].

### 12.3 Recharging (`rechargeMagicItems` 0x4107f0, `rechargerAddItem` 0x410790)
- Every item on the recharge list gains fMagicItemRechargePerSecond (GMST 0x43c; exe 0.00277777) x seconds, up to its
  enchantment's charge, then leaves the list (and stacks again if nothing else sets it apart); fractions are kept
  [settled; r58_open §14, r60_enchanted_items §3].
- Seconds: every simulated frame's time, and for each hour of rest, wait, travel or jail 3600 / TimeScale seconds (120 at
  30: 0.33 points an hour) (`game_restOneHour`, 0x6352a6) [settled; r58_open §14, r60_enchanted_items §3].
- On the list: an item the player used (cast when used), and any actor's weapon that struck with a cast-on-strike
  enchantment (0x55560f); a save's part-used items are put on it at load [settled; r58_open §14].

### 12.4 Worn constant effects and Enchant
- `applyEquippedConstantEffectEnchs` 0x52cf40's one caller is `startCombat` (0x530656). The player's branch runs only
  when the player's flags (+0x10) hold bit 15, set only when knocked out by lost fatigue (0x527785, 0x567ee0) and under a
  Command effect (0x46504f), cleared by `simulate` (0x568004). So the player's worn constant items train Enchant only
  when a fight starts while the player lies knocked out or is commanded: in ordinary play, never [settled;
  r60_enchanted_items §4].
- App (as of r58/r60): Play has no item charges and does not model this [r58_open §14, r60_enchanted_items §4].

Sources: [r39_spells](archive/r39_spells.md), [r58_open](archive/r58_open.md), [r60_enchanted_items](archive/r60_enchanted_items.md),
[r70_open_rows](archive/r70_open_rows.md)

- Shipped fFatigueSpellBase, fFatigueSpellMult and fFatigueSpellCostMult are 0, so casting costs no fatigue. Summons 138 to 140 are the grey wolf, black bear and bonewolf; 141 and 142 have no
  effect record. [settled; [r85_data_rows](archive/r85_data_rows.md) §7]
