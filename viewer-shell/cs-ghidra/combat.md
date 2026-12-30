# Combat

This file covers the fight itself in the game: who fights whom and how a fight starts, picks its target and ends;
the combat loop and its timing; attack types and swings; hit chance; block; damage (strength, condition, hand to hand,
critical and knocked-down hits, Resist Normal Weapons, armor, difficulty); knockdown, knockout and death; fatigue
costs and return; weapon, armor and shield wear; strafing; drawing and sheathing; the AI's choice of weapon, spell,
potion, item or flight; and ranged weapons, arrows and projectiles. Crime, sneaking as a crime, AI packages and the
magic effects themselves are in their own topic files.
Each fact ends with [status; sources]. Status: settled (read in the program, high confidence), corrected (a later
round overturned an earlier claim; the fact given is the current one), open (not settled: medium or low confidence,
inferred, or unread). A source like r58_open §7 is section 7 of archive/r58_open.md. Programs: the game means
/Morrowind.Original.exe (unpatched) unless /Morrowind.exe (the Code Patch build) is named; the CS is /TES Construction
Set.exe. Open questions are gathered in OPEN.md.

## 1. Settings, notation and actor fields

### 1.1 Game settings (GMSTs)
- GMST defaults quoted in this file are the exe's own table. The index is the decimal of the hex id the code passes to
  the getters (floats via 0x40f950, ints via 0x40f930); entries are 0x14 bytes (table 0x794800 + id x 0x14, default at
  entry +8 int / +12 float; r10 reached it as idx = 0x502 - (0x79ac28 - entry)/0x14). Names come from the index table
  (`editcore/data/gmst_names.txt`). [settled; r10 §"intro", r39_down §"intro", r39_ranged §"intro"]
- Morrowind.esm overrides many of these defaults; no round could read a real Morrowind.esm (only 324-byte stubs were on
  the machine), so the shipped values stay unverified. Memory-only guesses in the notes: fFatigueBase 1.25,
  fFatigueMult 0.5, fUnarmoredBase1 0.1, fUnarmoredBase2 0.065, fFatigueReturnBase about 2.5 and fFatigueReturnMult about
  0.02, WereWolfClawMult 25 (Bloodmoon.esm; r87_storm_breath_witnesses §6). A stored UESP list (not an ESM read) shows iBlockMinChance 10 and fHandToHandReach 1.0
  against the exe's 5 and 0.7, and the same -90 / 30 / 60 / 60 for the block and attack angles. The app must read all
  of these from the loaded plugins. [open (unverified); r10 §"intro", r39_down §2, r39_down §3, r39_settle §6, r39_spells §6]

### 1.2 Actor fields used in combat
- Flags dword +0x10: bit 2 (the actor tick runs only when set; origin not read), bit 10 werewolf form, bit 13 weapon
  drawn (0x2000), bit 14 spell ready, bit 15, bit 16 in combat (0x10000), bit 17 GetAttacked (0x20000), bit 20 (crime /
  arrest), bit 27 unaware victim (critical), bits 29/30 the sneak roll's result. [settled; r39_wear §"intro",
  r39_down §"intro", r39_settle §7, r58_open §17]
- Bit 20 is set by `crimeWitnessed` (0x53111a) and by the arrest's own step 0x531a00, not by the arrest's start
  0x531980; `aiCancelArrest` clears it. [settled; r58_open §17]
- Movement flag word +8 (this tick) and +0xa (one AI update earlier): 0x1 forward, 0x2 back, 0x4 left, 0x8 right,
  0x10/0x20 turn, 0x100 walk, 0x200 run (bit 9), 0x400 sneak (bit 10), 0x800 swim (bit 11), 0x2000 fly/levitate (bit 13).
  Bit 0 of +8 is "moving forward" for the block bonus. [settled; r39_wear §"intro", r39_down §2, r39_settle §6]
- +0xdd body state byte: 0 idle, 1 playing a one-shot group (waits on slot +0xe1 / group +0xe2), 2 winding up, 3/4/5
  release stages, 8 draw, 9 sheathe, 0xa casting, 0xc ready spell, 0xd unready spell, 0xe knocked down, 0xf knocked out,
  0x11 ready, 0x12 dying, 0x13 dead. +0xdc a second (AI behaviour) mode byte (3 = combat). +0xdf a pending reaction
  request. [settled; r39_down §"intro", r39_wear §"intro", r38 §1, r39_settle §6]
- Stats: a stat object holds its max at +4 and current at +8; its first vfunc returns current. Health +0x2b4, magicka
  +0x2c0, fatigue +0x2d8, Endurance +0x290, Agility +0x278, Luck +0x2a8, Strength's current float at +0x25c,
  Hand-to-Hand +0x550, encumbrance +0x2cc. [settled; r39_down §"intro", r10 §"Hit chance", r48_combat_stats §1,
  r39_down §3, r39_down §2]
- Effect slots: the actor's effect array starts at +0x2f0, slot n at +0x2f0 + 4 x n: 0 Attack Bonus (+0x2f0), 1 Sanctuary
  (+0x2f4), 11 Chameleon (+0x31c), 12 Resist Normal Weapons (+0x320), 18 Shield (+0x338), 21 Blind (+0x344), 22 Paralysis
  (+0x348), 23 Invisibility (+0x34c); also 14 Water Walking, 15 Swift Swim, 16 Jump, 17 Levitate, 20 Silence. [settled;
  r48_combat_stats §2, r40_combat §1.5, r10 §"Hit chance"]
- Kind byte +0x228: 0 creature, 1 NPC, 2 player (set in the player constructors 0x565c0b and 0x5662f0; the player class
  derives from the NPC class; 0x40ff20 is "the player" everywhere). [settled; r39_settle §8, r39_ranged §"intro"]
- Equipment slots: +0x388 weapon entry {item, data}, +0x38c ammo slot, +0x390 shield, +0x394 light; ammo count +0x368.
  An entry's data +0xc is its condition (int); a weapon record's max condition is the ushort +0x5e; armor's max via
  vfunc 0xa8. +0x58 is the worn list. [settled; r39_wear §"intro", r39_wear §1.5, r39_ranged §5, r39_settle §6]
- Combat fields: +0x80 enemy list, +0x94 ally group list (helpers 0x521b60 / 0x521b50 return this+0x80 / +0x94), +0xec
  target, +0xf0 swing target, +0xd0 swing strength, +0xd8 stored swing damage, +0xe0 attack type, +0xfc blocked flag,
  +0x100 held arrow object, +0x1b8 / +0x1bc / +0x1c0 the three combat objects (+0x1c0 the combat controller), +0x224
  the group alert byte, +0x226 path-stuck counter, +0x36e friendly-fire counter, +0x378 readied spell, +0x364 / +0x366
  width / height in units x 32, +0xc0 the after-combat state, +0xac the scan offset. [settled; r38 §1, r39_settle §2,
  r39_wear §"intro", r39_settle §6, r39_ranged §2, r39_spells §1.4, r40_combat §4.4, r58_open §17, r58_open §24]
- Groups named by number (0x78a970 names, 0x78b0a8 kinds): 0x13-0x1a Hit1-5 and SwimHit1-3, 0x1f-0x21 Death5 /
  DeathKnockDown / DeathKnockOut, 0x22 KnockDown (kind 0, plays once), 0x23 KnockOut (kind 1, loops like Idle), 0x24-0x26
  SwimDeath, 0x29 SwimKnockOut (kind 1), 0x2a SwimKnockDown, 0x80 SpellCast, 0x83 Attack1, 131-136 creature Attack1-3,
  137 HandToHand, 138 Crossbow, 139 BowAndArrow, 140 ThrowWeapon, 141 WeaponOneHand, 142 WeaponTwoHand, 143
  WeaponTwoWide, 144 Shield, 145 lockpick / probe. [settled; r39_down §"intro", r39_settle §4, r39_settle §5,
  r39_settle §9]

### 1.3 Code Patch
- Functions in the combat and ranged path that the Code Patch changed (all read in the original): 0x5584c0 (49 bytes),
  0x538f00, 0x572970 (3), 0x5590e0 (1), 0x5568f0 (1), 0x556f40 (15), 0x556660 (14), 0x5411c0 (2),
  0x54a120 / 0x54a180 / 0x54a670, 0x52c770 / 0x52cb70 (2), and `applyAR` 0x54d820 (72). Which fix changes which is
  certain: [code_patch.md](code_patch.md) 5.2, 5.3 and 10. [settled; r39_ranged §"intro", Play 2026-12-28]
- The Code Patch uses fDamageStrengthBase / fDamageStrengthMult in combat (unpatched: tooltip only), drops the
  constant-enchantment removal at the end of combat, and its fix 40 gives fists a Strength factor (section 7.2).
  [settled; r38 §3, r39_settle §8, r48_combat_stats §1]

Sources: [r10](archive/r10.md), [r38](archive/r38.md), [r39_down](archive/r39_down.md), [r39_ranged](archive/r39_ranged.md), [r39_settle](archive/r39_settle.md), [r39_spells](archive/r39_spells.md), [r39_wear](archive/r39_wear.md), [r40_combat](archive/r40_combat.md), [r48_combat_stats](archive/r48_combat_stats.md), [r58_open](archive/r58_open.md)

## 2. Who fights whom: start, target and end

### 2.1 Enemy lists, groups and the combat mode
- An actor keeps an enemy list (+0x80) and one target (+0xec); combat is a mode of its AI (+0xdc = 3) over its
  package, which goes on when the fight ends. [settled; r38 §1]
- +0x94 is the actor's ally group: the actors that stand together, always including itself (followers and escorted
  actors merge into it). [settled; r39_settle §3, r39_settle §2]
- Group alert byte +0x224 (written for every active member of a group by 0x556e50, read from the first active member by
  0x556de0): 255 none, 0 responding to an attack (the assaulted side), 1 began the attack (the aggressor), 2 arresting
  the player (crime / guard state), 3 a friend was killed (the marked victim that leads to OnMurder). [settled;
  r58_open §17, r39_settle §7]

### 2.2 StartCombat and AddEnemy
- StartCombat (opcode 0x1019, case 0x5072ee) adds the foe through AddEnemy / `startCombat` 0x530470: if the target
  slot is empty the new enemy becomes the target; an NPC says its Attack line (no roll). [settled; r38 §1, r39_settle §4]
- The foe is not left untouched: it gets GetAttacked (bit 17) and its group's alert state is set to 0, the starter's
  group to 1. [corrected; r39_settle §7 over r38 §1 ("nothing is set on the foe")]
- AddEnemy also re-applies the actor's worn constant-effect enchantments (0x52cf40 at 0x530656, after the combat object
  is made; for the player it also shows a message). [settled; r39_settle §8, r52_followups §1]

### 2.3 A blow or a harmful spell starts a fight
- A weapon blow (0x556f40), a harmful spell hit (0x516d90) and the scan's "fight" result call the hit reaction 0x556320
  (when either fighter is not yet in combat and the victim is in the attacker's enemies, or the player hits a non-ally).
  It makes every active, enabled member of each side's group an enemy of the other side's whole group (set union
  0x47e3c0, plus AddEnemy of the striker). A victim already fighting keeps its target and gains the striker in its
  list. [corrected; r39_settle §3 over r38 §1 (followers "medium-low, not done")]
- When the other side is the player and a member's script has a local short OnPCHitMe, that variable is set to 1
  instead of the member fighting. [settled; r39_settle §9q, r39_settle §3]
- The player hitting a member of his own group: the victim's counter +0x36e absorbs the first three hits (the fourth
  turns it hostile); reset by 0x558720 and 0x556ed0 (the "is this blow hostile" gate). [settled; r39_settle §3, r39_down §3]
- A non-player attacker's arrow hits only actors in its enemy list; see 15.8. [settled; r39_ranged §3]

### 2.4 Starting by itself
- A fight starts by itself when the fight score (r8) is 100 or more against an actor within 7168 units in the same
  cell (scan `aiScanForTargets` 0x558bc0, awareness `aiSelectActionByWeight` 0x530750). [settled; r38 §1]
- The scan runs every (+0xac + 1.0) s of accumulated frame time, whatever the mode; +0xac = 0.1 s x the number of
  actors the process manager held when this actor was made (0x51f92a), so scans are spread out. In a fight with a live
  target the scan returns early (it only drops a dead or disabled target) and it can choose a target only when +0xec is
  empty. [settled; r39_settle §1, r58_open §17]
- Crime and alarm settings (iFight*, iAlarm*, iCrime*) apply to the player's offences only; fAlarmRadius 4096 is a
  sight and hearing range, not a call for help. Bystanders do not join a fight. [settled; r38 §1, r39_settle §3]
- Guard rule 4's float (r42_fight 1.4) is `CharGenState` = -1: a guard starts on a wanted player only once character
  creation is over, with the bounty-suspended byte (+0x668) set (0x530c07-0x530c26). [settled; r58_open §17]

### 2.5 Which enemy is the target
- Every frame of a fight, `aiActorCombat` 0x559120 calls `selectAttackableHostile` 0x549fb0 (no timer). It clears the
  target and walks the whole enemy list: 3D distance (0x53ad70); the player as a candidate has fCombatDistance (1204,
  128; the controller's first float, copied in its constructor 0x537120) taken off his distance; an entry qualifies if
  its distance is at most the running best (starting at 4000.0) and it passes the validity test; a later entry at an
  equal distance wins. So: nearest valid within 4000 units, the player 128 nearer, ties to the later list entry, and no
  stickiness for the current target (two non-player enemies at similar distances can swap every frame). [corrected;
  r39_settle §1, r52_misc §4 over r39_backlog S7 (the 128 for "the current target") and r38 §3 (list order)]
- Only a candidate nearer than the best so far is put through the validity test (with its sneak test); so for a
  player with Invisibility or Chameleon above 0 a fresh sneak roll (`detectSneak` 0x570600) is made per fighting actor
  per frame, a failed roll hides him for that frame only, and the odds over a second depend on the frame rate.
  [settled; r52_misc §4]
- Validity `isTargetAttackable` 0x5588f0: not null, not state 0x12/0x13, active and not disabled, not the actor itself;
  a target with Invisibility (+0x34c > 0) or Chameleon (+0x31c > 0) must pass the detection roll 0x570600; then in reach
  and visible (0x53b830) is valid at once; otherwise a non-flyer is valid only if the actor can path to it (0x528630)
  and the distance is positive; flyers and swimmers get a height test from fCombatDistance and the reach (0x5584c0).
  [settled; r39_settle §1] The test: an actor that cannot fly refuses a flying target, outdoors, that is higher than the
  reach above both the actor and the land; the reach is the attack reach, times fCombatDistance when it is under that.
  [settled; r69_open_rows §7]
- No valid enemy: fallback 0x54a7a0: if the player is in combat, alive, and the actor is in the player's enemy list,
  the target becomes the player and the mode is forced to 7 (flee); else the fight ends (forced). [settled; r39_settle §1] App: `73_wg_scripts.js` `retarget` (no enemy left) and `actorStep` (the hidden player unnoticed, `hiddenPick`; Ghidra
  findings 2026-12-28).
- App (as of r127): with no enemy within 4000 the first in the list stays the target, and validity is asked only for a hidden
  player. [settled; r127 §2]
- List order matters only when the target slot is empty: AddEnemy, and `PickFirstValidEnemyAsTarget` 0x558b40 (first
  valid entry in insertion order), whose only caller is the end-of-combat routine called unforced (0x568794 in
  0x568780 when actor flag bit 15 is set; 0x557cbc, the player's kill branch after his list emptied; 0x54e04d in the
  werewolf change 0x54dd10). What it picks is overwritten by 0x549fb0 on the next combat frame. [settled; r39_settle §1]

### 2.6 The end of a fight (`stopCombat` / EndActorCombat 0x558720)
- A fight ends when no valid enemy is left; there is no timer and no distance rule; a flee ends at fFleeDistance (3000).
  [settled; r38 §1]
- Forced callers (force 1): StopCombat's loops, 0x559120 (twice: dead states 0x12/0x13, and no target after the
  fallback), the death routine 0x523aa0, 0x565090 (package event for mode 3), 0x461881 / 0x461a61. With force 0 it first
  tries 0x558b40 and keeps fighting if someone is found. [settled; r39_settle §1, r40_combat §4.4]
- What it does: for a non-player, a drawn weapon goes to state 9 (sheathe) and a ready spell to 0xd (the player is never
  made to sheathe); clears the target and swing target; sets the alert byte to 0xff unless the group's first active
  member has alert 2 (crime state); clears the enemy list; frees the three combat objects +0x1b8 / +0x1bc / +0x1c0;
  for a non-player removes worn constant-enchantment effects (0x52d010) and clears +0x36e; clears the in-combat bit
  (0x10000); +0xdc := 0xff unless 0xe/0xf; a swimming actor goes to idle state 9 and a flying one to 0xd; +0xc0 := 1 when
  alive and 0 (the walk back to the post, see the AI topic). [corrected; r39_wear §3.3, r40_combat §4.4 over r38 §1
  and r39_settle §9j ("sheathing not seen"); r39_backlog S8, r58_open §15]
- Constant effects: the removal test is kind byte != 2, so NPCs and creatures lose worn constant-effect effects at the
  end of every fight and the player does not. 0x52d010 walks the record's entry list (reference +0x28, list +0x58) and
  asks the active-effect manager (0x454df0 on the world's +0x70) to drop every constant-effect (enchantment type 3)
  item's effects, without an "equipped" test. They are on from load (`equipItem` 0x4958b0 calls `activateMagic`
  0x454a60 at 0x4964ce for any equipped constant-effect item; the clone code 0x49ef60 / 0x4d9a20 equips the best items)
  and come back at the next AddEnemy. [settled; r39_backlog S8, r39_settle §8, r52_followups §1]
- The removal finds the effects by the item's own data (0x454df0), so an item never put on has none. [settled; r124 §7]

### 2.7 StopCombat
- StopCombat (opcode 0x101a, case 0x5073c6, call at 0x5073df) needs the script's actor to be in combat (0x50f710 test at
  0x5073d0; no argument; the player as script actor works the same). 0x5564f0 (EndCombatForActorGroupAndTargetGroup)
  reads the actor's target first, then forces 0x558720 on every member of the actor's ally group that has the in-combat
  bit (active / enabled not tested), then, if there was a target, on every in-combat member of the target's group. It
  does not touch anyone else in the cell; each ended actor clears its own list, so both sides stop. [corrected;
  r39_settle §2, r40_combat §4.4, r52_followups §2 over r38 §1 ("every actor", medium) and r39_backlog U8]

### 2.8 A death
- The death routine 0x523aa0 empties the dead actor from every list (+0x84 / +0x98) and runs 0x558720(1). [settled;
  r38 §1, r39_settle §9k]

Sources: [r38](archive/r38.md), [r39_backlog](archive/r39_backlog.md), [r39_settle](archive/r39_settle.md), [r39_wear](archive/r39_wear.md), [r40_combat](archive/r40_combat.md), [r52_followups](archive/r52_followups.md), [r52_misc](archive/r52_misc.md), [r58_open](archive/r58_open.md), [r39_ranged](archive/r39_ranged.md), [r39_down](archive/r39_down.md),
[r69_open_rows](archive/r69_open_rows.md)

## 3. The combat loop and its timing
- The per-actor state machine `aiGeneralBehaviour` 0x52eaa0 runs for every simulated actor every frame (called from
  `calculateMovement` 0x56f250 through 0x564ef0); there is no AI tick rate. Frame time is capped at 0.2 s
  (`updateDeltaTime` 0x453630). In combat mode it calls the combat loop 0x559120 every frame. [corrected; r52_anim §4
  over r39_wear §2 ("per frame, medium")]
- 0x559120 order: return early when the actor is not in combat, cannot act, is paralyzed or dead; dead states end the
  fight (forced); target choice 0x549fb0 (fallback 0x54a7a0, else forced end); mode check 0x539410 / mode choice
  0x538f00; the line-of-sight test; the mode handler. [settled; r39_settle §1, r52_misc §4]
- A new decision is forced for every actor in the same frame once every 3 s: the process manager's byte +0x19 is
  written every frame by `calculateMovement` 0x56f250 from a global timer list (0x7cfb20, built by 0x53a200; periods
  5, 3 and 1 s; no object owns it) and is true for one frame every 3 s; its single reader is at 0x5591cc. [corrected;
  r58_open §17 over r39_spells §1.4 ("no periodic re-decision") and r40_combat §2 (writer not found, "treat as 0")]
- Line of sight (0x53b200, before the mode switch): a ray between the two actors from 5 units above each origin; for
  ranged and target-spell modes (2, 5) from the shooter's feet + 0.7 x its height to the target's feet + 0.05 x its
  height, other modes full heights; also limited by the view distance (DAT_007c6cdc+0x4c, the registry's Render Distance: ui_menus_and_video.md 13.2).
  Blocked, and the mode is not 6 or 7: the blocked flag is cleared, the actor goes to the search / path routine
  0x52fa00 and does not attack or cast that tick. [settled; r39_ranged §1, r39_spells §1.5]
- An unarmed actor with a spell chosen (+0x378) reaches 1.0, not fHandToHandReach (0x5584f5). [settled; Play
  2026-12-28]
- Reach (0x5584c0, in-reach test 0x554e50): the weapon's reach (at least 1) x fCombatDistance (1204, 128); bare hands
  fHandToHandReach (1115, exe 0.7) x 128; for a reach under 128 the value is multiplied by 128. In reach: both alive and
  active, the height difference under the reach, and the 3D distance less half of each body (0x53add0) under it.
  [settled; r10 §"Hit chance", r38 §3, r39_ranged §1]
- Attack angle (0x554f20): the test compares the |cross product| of two unit vectors (a sine) with fCombatAngleXY
  (1205, 60) and needs dot > 0; at 60 the sideways test never rejects, so only the front half-plane counts;
  fCombatAngleZ (1206, 60) is used the same way vertically (never a miss at 60; not asked of one that swims or flies). App
  (as of r132): the player's blow takes it as degrees (r132 §4). [settled; r10 §"Hit chance", r39_settle §6]
- Movement (melee): out of reach it runs at the target (flags 0x201) when more than fCombatDistance 128 away across the
  ground, else walks (0x101) (generic approach 0x549940), but one already running keeps running; in reach, one that was
  moving forward runs on until the bodies are 64 apart (0x549a12), then stands and faces it. Melee never backs off.
  [settled; r131 §3, r38 §3, r39_wear §3.4]
- App (as of r38): each actor's body is a cylinder 30 units in half-width for the reach test. [settled; r38 §4]
- Facing: the turn step (0x549c70, via 0x53efa0) runs every update before the strafe and keeps the actor facing the
  target; a turn is 15 degrees a frame and the last step snaps (0x5266d0). [corrected; r58_open §17 over r39_wear §2
  ("heading set outright, no turn-rate limit seen", medium)]
- Order of one melee update: sight test; swim/fly gate 0x549ce0; turn; draw check (draws on the first update, then
  passes); attack only if the draw check passed, in reach and the cadence allows; approach; strafe only in reach. So an
  NPC draws at once while running at its target. [settled; r39_wear §3.4]
- Cadence: a timer runs while ready (+0x40 += frame time); past its threshold (+0x44) a new one is drawn,
  fCombatDelayNPC (1214) or fCombatDelayCreature (1213) (both 0.1) + min(rand%100 x 0.01, 0.9), and the swing comes once
  the timer is past it too (about 0.8 s of readiness on average). The timer runs out of reach too, so one that ran up
  swings in its first update in reach. App (as of r126): the timer is reset out of reach. [settled; r126 §2, r38 §3,
  r39_spells §1.5]

Sources: [r38](archive/r38.md), [r39_ranged](archive/r39_ranged.md), [r39_settle](archive/r39_settle.md), [r39_spells](archive/r39_spells.md), [r39_wear](archive/r39_wear.md), [r40_combat](archive/r40_combat.md), [r10](archive/r10.md), [r52_anim](archive/r52_anim.md), [r52_misc](archive/r52_misc.md), [r58_open](archive/r58_open.md)

## 4. Attack types and the swing
- Attack type numbering (+0xe0): 1 slash, 2 chop, 3 thrust, 4 shot (bow, crossbow, thrown), 5 / 6 / 7 a creature's
  three attacks. Proof: the min-damage getter 0x5565a0 reads +0x6c / +0x6a / +0x6e / +0x6a for types 1-4 (record order
  chop 0x6a/0x6b, slash 0x6c/0x6d, thrust 0x6e/0x6f); 0x5373b0's ids; the swing start 0x5411c0's key blocks (type 1 keys
  6-10, type 2 0x11-0x15, type 3 0x1c-0x20) and the key-name table 0x78abc8 (Slash, Chop, Thrust). [settled; r39_settle §4]
- Which swing (0x5373b0, r = rand%100): with a weapon (+0x388) the three attacks are rated min + max and sorted
  ascending (ties keep slash, thrust, chop): r 0-80 the best (81%), 81-90 the middle (10%), over 90 the worst (9%).
  Without a weapon: r < 33 slash, 33-65 chop, 66-99 thrust. [corrected; r39_settle §4 over r38 §3 and an r38 pass
  ("10/10/80, which end not settled")]
- Who calls it: 0x54a290 maps the weapon class (0x54d330: HandToHand 137 with no weapon, 145 for lockpick / probe, else
  the weapon-type table 0x7a8c44) through the class table 0x78b0a8: creature groups 131-136 = class 2 -> type 5/6/7 by
  r < 33, < 66, else; groups 138-140 = class 3 -> type 4 unless swimming (flag +8 bit 11; then the type stays unset);
  137 and 141-143 = class 7 -> 0x5373b0; 144 Shield = 4; 145 = 5 (no attack). Weapon type to group: types 0, 1, 3, 7
  (short blade, long blade 1H, blunt 1H, axe 1H) -> 141 WeaponOneHand; 2, 4, 8 -> 142 WeaponTwoHand; 5, 6 -> 143
  WeaponTwoWide; 9 bow -> 139; 10 crossbow -> 138; 11 thrown -> 140. [settled; r39_settle §4, r39_ranged §2]
- Swing strength s = min(1, 0.1 + rand%100 x 0.01), drawn in 0x54a290; the swing is held until the time over the
  weapon's speed reaches s or the Max Attack key. [settled; r38 §3, r39_settle §4]
- The weapon rate (animation +0x4dc) is the readied weapon record's Speed (1.0 with none), written by
  `startAttackAnimation` 0x541346 and at the release from `MACT::getWeaponSpeed` 0x556580; `startCastAnimation` sets 1.0;
  dead or paralyzed gets 0, refilled from the weapon. Groups 0x8a-0x8f (crossbow, bow, thrown, one-hand, two-hand,
  two-wide) advance at the weapon rate, movement groups 0x2b-0x7f at the movement rate, everything else (HandToHand too)
  at 1. [settled; r52_anim §3]
- Attack voice: at the swing start (0x5411c0) an NPC attacker whose target is an NPC or the player (target kind != 0)
  says its Attack line with chance iVoiceAttackOdds (1117, 30); creatures as targets are excluded. AddEnemy says it with
  no roll. [corrected; r39_settle §4 over r39_ranged §0 and an r38 pass ("NPC attacking the player")]

Sources: [r39_settle](archive/r39_settle.md), [r38](archive/r38.md), [r39_ranged](archive/r39_ranged.md), [r52_anim](archive/r52_anim.md)

## 5. Hit chance (`game_combatHitRoll` 0x555290)
- The release (`MACT::attackCheckMeleeHit` 0x556810) runs the hit roll first; a miss zeroes the stored damage and the
  swing; a hit computes the damage (0x556660) and then the block test, so the block sees the damage it will cut. For
  weapon types >= 9 the release skips the roll (projectiles roll at impact, 15.8). [corrected; r48_combat_stats §1,
  r39_settle §6 over r38 §3 (damage "at the Hit key")]
- ft(x) = max(0, fFatigueBase - fFatigueMult x (1 - fatigue / max fatigue)) (0x527610); fFatigueBase 1006 (0x3ee),
  fFatigueMult 1007 (0x3ef), both 1.0 in the exe. [settled; r10 §"Hit chance", r38 §3]
- Attacker side = Attack Bonus (slot 0, +0x2f0) + ft(attacker) x (weapon skill + 0.2 x Agility + 0.1 x Luck) - Blind
  (slot 21, +0x344). The skill is the readied weapon's current skill (vfunc 0xe8; 0xd4 when the skill argument is
  non-zero), or Marksman (skill 0x17 = 23) for any projectile. [settled; r48_combat_stats §2, r10 §"Hit chance",
  r39_ranged §4]
- Target side, only when the target's fatigue is 0 or more (otherwise all of it is 0): if the target is not knocked down
  or out, its Paralysis (slot 22) is under 1 and its unaware bit 27 is clear: min(100, Sanctuary slot 1) + ft(target) x
  (0.2 x Agility + 0.1 x Luck); then, still only with fatigue 0 or more: + min(100, fCombatInvisoMult (1030, 0x406, 0.2)
  x Chameleon) + min(100, fCombatInvisoMult x Invisibility). [corrected; r48_combat_stats §2 over r10 §"Hit chance"
  (the Chameleon and Invisibility terms counted regardless of fatigue; Sanctuary / Blind offsets medium)]
- Chance = round(attacker side - target side); hit iff chance > 0 and rand%100 < chance (0x47b3b0). A miss by the player
  plays the miss sound (0x5f73d0). [settled; r10 §"Hit chance", r48_combat_stats §2, r39_ranged §4]
- The Agility and Luck getters are stat slots 0x9e and 0xaa, the same ones block and the sneak roll use. [settled;
  r39_settle §6, r39_settle §9p]

Sources: [r10](archive/r10.md), [r38](archive/r38.md), [r48_combat_stats](archive/r48_combat_stats.md), [r39_settle](archive/r39_settle.md), [r39_ranged](archive/r39_ranged.md)

## 6. Block (`TryBlockAttack` 0x5557f0)
- When: the block roll is made at the release and sets the attacker's flag +0xfc; at the hit frame 0x556f40 sees the
  flag and takes the block path. [settled; r39_settle §6]
- Gate (all must hold): a defender that can act (0x527580), Paralysis (+0x348) < 1, an equipped shield in +0x390, and
  body state 0 (idle), 2 (winding up) or 0x11 (ready). If either actor has no scene node the block is simply true
  (0x5557d0 path). [settled; r39_settle §6]
- Only an equipped shield blocks: +0x390 is filled by 0x52d5b0 and 0x496e60(8) (armor type 8) and cleared by 0x496710.
  The shield is in hand only while a one-handed weapon, a thrown weapon (groups 0x8c, 0x8d) or nothing is drawn; a
  two-hander, bow, crossbow or readied spell clears +0x390 (0x52d5b0), but the shield stays worn and still counts for the
  armor rating (0x54d3b0). [settled; r109_autoequip_shields_disabled_lists §2] 0x5379e0 only picks the best shield in the inventory for the
  controller (+0x18); its threshold uses Unarmored (skill 0x11) x fUnarmoredBase1 (998) and fUnarmoredBase2 (999): the
  shield must beat the unarmored floor. A carried but unequipped shield never blocks. [corrected; r39_settle §6 over an
  r38 pass ("the slot 0x538f00 fills with the best shield")]
- Angle: dot of the defender's facing with the defender-to-attacker direction > 0, and the cross value (a sine in
  [-1, 1]) inside [fCombatBlockLeftAngle (1211, -90), fCombatBlockRightAngle (1212, 30)]; at the exe values the second
  test never rejects. [settled; r10 §"Block", r39_settle §6]
- Chance = round(ft(def) x (fSwingBlockBase (0x3ec, 0.5) + fSwingBlockMult (0x3ed, 0.5) x s) x (Block + 0.2 x Agility +
  0.1 x Luck) [x 1.25 when the defender's +8 bit 0 is clear, i.e. not moving forward: hard-coded, equal to
  fBlockStillBonus (0x3e9) default] - ft(att) x (attacker's weapon skill + 0.2 x Agility + 0.1 x Luck)), clamped min
  first then max to iBlockMinChance (1033, 0x409, exe 5) .. iBlockMaxChance (1034, 0x40a, exe 50); blocked when chance > 0
  and rand%100 < chance. Block is skill 0 (vfunc +0xd4 with 0). [settled; r10 §"Block", r39_settle §6]
- On a block: no health damage and no armor routine (so armor pieces never wear on a block); the shield sound by weight
  class (0x4a0f30); fatigue cost on the blocker (0x5279e0) = fFatigueBlockBase (1014, 0x3f6, 1) + fFatigueBlockMult
  (1015, 0x3f7, 1) x burden / capacity + fWeaponFatigueBlockMult (1016, 0x3f8, 0.2) x weight; the shield wears (11.3).
  [settled; r10 §"Block", r39_settle §6, r39_wear §1.4]
- Projectiles are never blocked: the shield is not consulted. [settled; r39_ranged §4]

Sources: [r10](archive/r10.md), [r39_settle](archive/r39_settle.md), [r39_wear](archive/r39_wear.md), [r39_ranged](archive/r39_ranged.md)

## 7. Damage

### 7.1 The swing's damage (`MACT::calcWeaponDamage` 0x556660)
- min and max for the attack type (vfunc 0xbc / 0xc0; the min getter 0x5565a0): the weapon's chop / slash / thrust
  min and max; a bow or crossbow adds the loaded ammo's chop min / max (+0x6a / +0x6b) when the ammo's type matches the
  weapon's ammo class (0x4f2810), max raised to min if lower; creatures use their attack min / max. r10 read 0x556660 as
  acting on attack types 1..4 only. damage = min + (max - min) x s. [settled; r10 §"Damage", r48_combat_stats §1,
  r39_ranged §4]
- With a weapon only: x (0.5 + 0.01 x current Strength) (`strength.getCurrent()`, so Fortify / Drain Strength count;
  constants hard-coded, the 0.1 at 0x7475f4), then, when the item has item data, x condition / max condition (entry
  +0xc over the record ushort +0x5e; linear; float division). A fist (no weapon) gets no Strength factor. Condition
  changes nothing else (hit chance, reach and speed do not read it). [corrected; r38 §3, r48_combat_stats §1,
  r39_wear §1.2 over r10 §"Damage" (strength factor from fDamageStrengthBase / Mult; in the unpatched game those are read
  only by the tooltip)]
- The result is stored at +0xd8; the later x2, x4, resist, silver, armor and difficulty factors work on local copies.
  [settled; r39_wear §1.1]
- Code Patch (in /Morrowind.exe): fix 40's fist multiplies by the raw current Strength float (+0x25c) x 0.25 x 0.1
  (0x746bb0, 0x7475f4) and rounds: a factor of Strength / 40, exactly 1.0 at 40, with no floor at 0 for a negative
  Strength (cave 0x736ce0). [settled; r48_combat_stats §1]

### 7.2 Hand to hand and werewolf claws
- Fist damage range (0x54d160 / 0x54d250): ftol(Hand to Hand x fMinHandToHandMult (0x403, 0.5)) to ftol(Hand to Hand x
  fMaxHandToHandMult (0x404, 1.0)), the actor's own Hand-to-Hand stat (+0x550). [settled; r39_down §3, r38 §3]
- A fist (an NPC with no weapon, or a creature with flag bit 0) goes to fatigue only when the attacker is not a
  werewolf, the target is not knocked down or out, and the target's Paralysis (+0x348, slot 22) is below 1; otherwise it
  goes to health x fHandtoHandHealthPer (0x405, 0.1). The fatigue path calls 0x5581b0, which passes flag 0 to the fatigue
  clamp (so it can knock out, section 8.2). [corrected; r52_misc §1b, r38 §3 over r10 §"Damage" (fist damage x 0.1 "to
  fatigue")]
- Werewolf form (attacker +0x10 bit 10): the min / max products are also multiplied by the global WereWolfClawMult
  (the player's +0x5ac points at it; created with 1.0 if the plugin has none, 0x565b80; PCKnownWerewolf is created with
  0 beside it). The min path skips the factor when the global is 0, the max path only when the pointer is null. The form
  sets Hand to Hand from fWereWolfHandtoHand (1244, 100; 0x56cd6b, r79_open_rows §5). A werewolf's blow never goes to fatigue.
  [settled; r39_down §3]

### 7.3 The hit frame's multipliers (`combatWeaponStrike` / ApplyHitFrameDamage 0x556f40)
- x fCombatKODamageMult (1031, 0x407, 2.0) when the target is knocked down or out (0x5275d0 or 0x5275f0). Paralysis
  does not count: the Paralyze handler 0x461350 writes +0xdc, not +0xdd, and only for a swimmer (0xe) or a flyer near
  water (0xf, or 0xff if it can swim up). [corrected; r52_misc §1b, r39_down §1b over r10 §"Damage" ("knocked
  down / paralyzed")]
- x fCombatCriticalStrikeMult (1032, 0x408, 4.0) when the victim's unaware bit 27 is set, after the x2 (so x8 on a
  downed unaware victim); it prints sTargetCriticalStrike (1215). It is applied before the hand-to-hand branch, so fists
  to fatigue are x4 too. [settled; r39_down §3, r52_misc §1b]
- The unaware bit: set in 0x556f40 at the engaged-hit block (0x5572fc) and cleared at its end (0x5577ce). Conditions:
  the attacker is the player, the victim is not; the hit is engaged (not one of the three tolerated hits on a member of
  the player's group); the group alert scan yields none (the first active member has no +0x224 state); the victim is
  not a werewolf (+0x10 bit 10); then `detectAttack` 0x570c60 runs for witnesses and the bit is set if
  `checkIfDetectedByActor` 0x570960(victim, player) returns 0. 0x570960 clears the victim's bits 29-30 and returns
  "noticed" only when the victim is active, alive, can see the player (0x53b200: within the view distance, a clear line
  from 5 units above each origin) and the sneak roll says noticed. [settled; r39_down §3, r39_settle §7, r58_open §17]
- Only the player can be unnoticed: the sneak roll returns "noticed" at once for anyone else; the player need not
  sneak (the sneak term is then 0), so a victim that can see him almost always notices him, and one that cannot see him
  is unaware. Facing matters through the roll. [settled; r39_settle §7, r39_down §3]
- The sneak roll used here (`detectSneak` 0x570600): P = ft(player) x K x (fSneakDistanceBase (0x4ad, 0.5) +
  fSneakDistanceMultiplier (0x4ae, 0.0005) x 3D distance) + Chameleon + 100 if Invisible; K = (only while sneaking: Sneak
  x fSneakSkillMult (0x4b2, 1.0) + 0.2 x Agility + 0.1 x Luck) + boots' weight (0x526f30) x fSneakBootMult (0x4b3, -0.5),
  the boots' part whether or not he sneaks. O = (observer's Sneak + 0.2 x Agility + 0.1 x Luck - Blind) x V x
  ft(observer), V = fSneakViewMult (0x4b0, 1.5) when the facing difference (0x5264c0) is under 90 or over 270 degrees,
  else fSneakNoViewMult (0x4b1, 0.5). Unnoticed when rand%100 < P - O (bit 29 set, 30 cleared), else the reverse. Full
  detail in the crime and stealth topic. [corrected; r50_stealth §1.2 over r39_down §3 (product grouping medium-high,
  boots inside the sneaking-only term)]
- Bit 27 is also set by a projectile hit (0x573b55) and by a harmful spell (0x5174e4) when the victim has not detected
  the attacker. [settled; r58_open §17] A spell does not clear it, so the next weapon or projectile hit on that actor counts as unnoticed. [settled; r87_storm_breath_witnesses §3]

### 7.4 Resist Normal Weapons and silver (`ProcessWeaponHitResult` 0x5568f0)
- dmg x (1 - R/100), R = the victim's Resist Normal Weapons (+0x320, slot 12; negative R raises it; R >= 100 makes it
  <= 0, which skips the health and knockdown step, as that needs dmg > 0.001). Applied only when the attacker's weapon
  exists, is not enchanted (vfunc +0xd0 == 0) and its flag byte +0x70 bit 0 (ignore normal weapon resistance) is clear;
  for a projectile the ammo must pass the same two tests. No weapon (natural attacks, fists): never reduced. When the
  player strikes a victim at exactly 100, sMagicTargetResistsWeapons (1452) is shown. [settled; r40_combat §1.5,
  r10 §"Damage", r39_ranged §4]
- 127 unenchanted weapons of the three masters have that flag (silver, dwarven, glass, ebony, daedric). App (as of r126): the
  flag is not read, and arrows skip the step. [settled; r126 §1]
- Then a werewolf victim (+0x10 bit 10) hit by a silver weapon (flag +0x70 bit 1): x fWereWolfSilverWeaponDamageMult
  (1238, 0x4d6, 1.5). [settled; r40_combat §1.5, r10 §"Damage"]

### 7.5 Armor (0x54d820, actor vfunc 0xe0; total rating 0x54d3b0, vfunc 0xe4; one piece 0x4a1120)
- Called from 0x5568f0 with the damage d after resist and silver, the swing strength (only for the hit sound's volume)
  and a third word, the "wear" flag (below). The knockdown test uses the pre-armor d. r40_combat §1.5 placed armor before the resist step on r38's
  word, without a re-read. [settled; r39_wear §1.3, r39_ranged §4]
- If no piece is worn in any of the 11 slots, d is returned unchanged: no 0.25 floor, no minimum of 1, no Unarmored or
  Shield-effect protection, no wear; the player still trains Unarmored. The rating (0x54d3b0) keeps the bare skin's share for the AI's
  weapon score and the inventory. App: the rating is the Shield effect alone. [settled; r124 §2, r39_wear §1.3]
- Rating (0x54d3b0) = sum over slots of slot weight x piece rating, plus the Shield effect (+0x338). Slot weights:
  cuirass 0.3 (0x749940); helmet, greaves, boots, each pauldron, shield 0.1 (0x74993c); each gauntlet or bracer 0.05
  (0x746bf4); total 1.0. Piece rating = record rating x armor skill / iBaseArmorSkill (1000, 0x3e8, 30) x condition / max
  condition (linear; a piece at 0 adds 0). The skill is decided by weight against the slot's base weight (iHelmWeight 5,
  iPauldronWeight 10, iCuirassWeight 30, iGauntletWeight 5, iGreavesWeight 15, iBootsWeight 20, iShieldWeight 15; GMSTs
  0x3dd..0x3e3): weight <= base x fLightMaxMod (996, 0x3e4, 0.6) Light Armor (skill 21); <= base x fMedMaxMod (997, 0x3e5,
  0.9) Medium (2); else Heavy (3) (0x4a1120, 0x4a0f30, 0x4a0fd0). An empty slot adds Unarmored skill^2 x fUnarmoredBase1
  (998, 0.05) x fUnarmoredBase2 (999, 0.1) x its slot weight. [settled; r10 §"Damage", r39_wear §1.3, r52_misc §2]
- A piece of weight 0 (a bound piece) counts its record's rating unscaled, whatever the skill; `getWeightClass` 0x4a0f30
  gives light for weight 0 (`calcItemARWithNPCBase` 0x4a0fd0, `calcActorARWithMACT` 0x4a1120). [settled; r52_misc §2]
- Reduction: x = d / (d + AR); reduced = x x d; if x < fCombatArmorMinMult (1114, 0x45a, 0.25) then reduced = 0.25 x d;
  absorbed = d - reduced (taken before the last clamp); then reduced is raised to at least 1.0. The whole rating is used
  (the slots' shares), not the slot hit. [settled; r10 §"Damage", r38 §3, r39_wear §1.3]
- The struck piece's sound, at pitch 1: volume 250 (past the sliders) when what the armor took is at least twice what was
  left, else the sliders' product x (200 + floor(50 x the swing)) / 250 (0x54d8e0-0x54d970; sound.md 9). [settled;
  r73_reading_list §6.2, r111]
- The hit slot (rand%100): 0-29 cuirass, 30-39 shield, 40-49 left pauldron, 50-59 right pauldron, 60-69 greaves, 70-79
  helmet, 80-89 boots, 90-94 left gauntlet (else left bracer), 95-99 right gauntlet (else right bracer). It takes the
  wear (11.2), gives the Armor skill experience and the hit sound class; an empty slot takes no wear (the player gets
  Unarmored experience). [corrected; r39_wear §1.3 over r38 §3 ("cuirass 30%, the rest 10%, gauntlets 5% each")]
- Creatures as victims: 0x558660 returns max(d, 1): no armor, no wear; their rating getter 0x52e2c0 answers 0, so a
  Shield effect does nothing for a creature (the Code Patch's fix 75 changes both). [settled; r38 §3, r39_wear §1.3,
  Play 2026-12-28]
- The wear flag (the third word, 0x556a5f / 0x556a66): 0 when the blow has neither a weapon nor a projectile, else 1. So
  claws, and fists on a downed actor, take nothing off the struck piece's condition; the hit slot is still rolled, for
  the sound and the player's armor skill. The word is no attacker pointer, as was read before. [corrected; Play
  2026-12-28 over r39_wear §1.3]

### 7.6 Difficulty (`applyHealthDamage` 0x557cf0)
- Arguments (damage, isPlayerAttack, scaleWithDifficulty, doNotChangeHealth). With d the world controller's difficulty
  (+0x9c, -1..1) and k = fDifficultyMult (0x4d4), only when scaling is asked and health changes: the player is hit:
  d > 0 x (1 + k x d), d <= 0 x (1 + d / k); the player strikes: d > 0 x (1 - d / k), d <= 0 x (1 - k x d); otherwise
  unchanged. [settled; r52_misc §1a]
- Scaled: blows, melee and ranged (`applyPhysicalHit` 0x556ae0, after armor), and the elemental shields' damage
  (0x555789). Not scaled: spells (0x55782c passes the flag with doNotChangeHealth), suffocation (0x524884, 0x5299cb),
  falls (0x52978f), script damage (0x50b72c, 0x50b7ab, 0x50d138, 0x50d1b4), fatigue. [settled; r52_misc §1a, r38 §3]

### 7.7 Order of a melee blow
- Release: hit roll; damage stored; block roll. Hit frame (0x556f40): blocked -> block path; else x2 (down / out), x4
  (unaware), then the hand-to-hand branch or 0x5568f0: Resist Normal Weapons, silver, armor, difficulty, health
  (0x557cf0), knockdown (0x557840, pre-armor damage); then weapon wear (0x5583d0); the unaware bit is cleared.
  [settled; r48_combat_stats §1, r39_wear §1.1, r39_wear §1.3, r40_combat §1.5, r52_misc §1a, r39_down §3]
- App (as of r52_misc): `92_wg_combat.js` `damage` doubled for paralysis and kept the fist on fatigue; `arrowLands`
  doubled for paralysis and not for an unaware victim. [settled; r52_misc §1b]

Sources: [r10](archive/r10.md), [r38](archive/r38.md), [r39_down](archive/r39_down.md), [r39_ranged](archive/r39_ranged.md), [r39_settle](archive/r39_settle.md), [r39_wear](archive/r39_wear.md), [r40_combat](archive/r40_combat.md), [r48_combat_stats](archive/r48_combat_stats.md), [r50_stealth](archive/r50_stealth.md), [r52_misc](archive/r52_misc.md), [r58_open](archive/r58_open.md)

## 8. Knockdown, stagger and knockout

### 8.1 State tests
- 0x5275d0 (knocked down): +0xdd == 0xe, or state 1 on group 0x22 (KnockDown). 0x5275f0 (knocked out): +0xdd == 0xf, or
  state 1 on group 0x23 (KnockOut). 0x527580 (CanActorAct): fatigue >= 0 and none of those. The project's names for them
  ("StateBlockingSpeech") are wrong. [settled; r39_backlog S12, r39_down §1a]

### 8.2 Knockdown and stagger (`TryKnockDownTarget` 0x557840)
- Arguments: victim, damage before armor, died flag; callers 0x5568f0 and 0x5577f0 (direct damage). With the died flag
  set it only does the kill bookkeeping. Otherwise, in order: damage > 0; the victim can act (0x527580); the victim's
  current animation group (byte +0x38 of the object at +0xcc) is not one of 0x13-0x1a (Hit1-5, SwimHit1-3); then
  knockdown when fKnockDownMult (0x457, 0.5) x Agility <= damage AND rand%100 >= iKnockDownOddsBase (0x458, 25) + Agility
  x iKnockDownOddsMult (0x459, 25) x 0.01: state 0xe, and 0x455610 on the actor's ref (marks AI packages that point at
  it). Else a stagger (pending request 0x22 -> a Hit1..Hit5 pick), always. [corrected; r39_settle §9p over r39_down §1a
  (byte +0x38 "unidentified"); r38 §3]
- Knocked down: no fatigue test. The animation pass (0x53fba0, case 0xe) turns the state into state 1 on the lower
  slot with KnockDown (0x22; SwimKnockDown 0x2a when swimming), clears the pending reaction and drops a held spell
  effect object; when the once-group ends (the animation code writes group -1) the state returns to 0 and the AI
  resumes. Time down = the KnockDown group's length in the model's animation file. [settled; r39_down §1b]
- A fist's fatigue damage (0x5581b0) staggers under the same tests and never rolls the knockdown; a creature in its own
  swing, cast or pick is not staggered. [settled; r126 §3]
- App (as of r38): a knockdown lies 3 seconds. [settled; r38 §4]

### 8.3 Knockout
- `ClampActorFatigue` 0x527680 (every fatigue change): after fatigue += delta, if the caller's flag is 0 (hand-to-hand
  damage 0x5581b0) and fatigue <= 0.0 (zero counts), the actor is knocked out unless already in state 0x13, 0x12, 0xf or
  state 1 on group 0x23. Swing, block, run, sneak and swim costs pass 1: they clamp at 0 and skip the test.
  [settled; r39_down §1a, r39_backlog S4]
- The actor tick (0x524070 for NPCs and creatures, 0x567cb0 for the player): every tick, fatigue < 0.0 strictly, with
  the same exclusions -> state 0xf. This catches drains, Damage Fatigue and direct writes, and also fires from state 0xe.
  [settled; r39_down §1a, r39_settle §5]
- On a knockout: state 0xf, OnKnockout (0x20) raised (0x4e55a0; also set by the script path 0x508521), +0xdc = 0xe and
  the knock-out group. When the swim flag (+8 bit 11) is set, +0xdc = 0xe and the short +0x36c is set to iGreetDuration
  (0x4a8, 3), the seconds its body at least floats up at 25 units / s (r88_ai_and_combat §5); for the player also flag 0x8000. [settled; r39_down §1a, r39_backlog S4, r39_settle §7]
- The player is exempt when the settings flag (game +0x2e4) +0x24 bit 2 is set: god mode.
  [settled; r69_open_rows §3]
- Standing up (0x53fba0 case 0xf): each tick it requests group 0x23 on all three slots in mode 1 (SwimKnockOut 0x29 when
  swimming or +0xdc = 0xe), clears the pending reaction, then tests current fatigue > 0.0 strictly (not a GMST, not a
  fraction, not a timer). While fatigue <= 0 the looping group holds. When fatigue > 0: anim record +0x48/+0x4c/+0x50 :=
  1, state 1, slot 0, group 0x23 in "keep playing" mode 8; the clip plays to its end, then state 0. The player is the same
  (0x567cb0 also clears flag 0x8000 and mode 0xe when fatigue > 0 in the swim case). With the fatigue return this is a
  fraction of a second to a few seconds. [settled; r39_down §1b]
- The KnockOut group is kind 1, whose play modes (0x470ae0 / 0x470df0) use key slots 0..3, so it runs Start -> loop
  (Loop Start .. Loop Stop, held while down) -> Stop (the get-up); the index-to-name mapping (0 Start, 1 Loop Start,
  2 Loop Stop, 3 Stop) is inferred from the mode code and the key-name table 0x78abc8. [open (M-H); r39_down §1b]

### 8.4 Hits on a downed actor
- Down or out: the blow is x fCombatKODamageMult (7.3); it cannot evade (5), cannot be knocked down again, is not
  staggered, and the AI treats it as unavailable (0x527580); fists go to health (7.2); DeathKnockDown / DeathKnockOut
  are used for a death while down / out. Nothing else (no timer, no extra damage type). [settled; r39_down §1b]

Sources: [r39_backlog](archive/r39_backlog.md), [r39_down](archive/r39_down.md), [r39_settle](archive/r39_settle.md), [r38](archive/r38.md), [r39_wear](archive/r39_wear.md),
[r69_open_rows](archive/r69_open_rows.md)

## 9. Death
- Two thresholds. After a blow (`applyHealthDamage` 0x557cf0, used by weapon hits 0x5568f0 and by 0x5577f0): health -=
  damage (clamped at 0 by 0x401150), dead iff health <= 1.0 (0x557fe0; the constant at 0x746470 is 1.0). Per frame
  (0x524070 at 0x5241b3, the player's 0x567cb0 at 0x567ef7): dead iff health < 1.0 strictly; this catches drain, poison,
  falls and other loss outside 0x557cf0. So an actor left at exactly 1.0 by Set / Mod or a drain lives, while a hit that
  leaves 1.0 or less kills; health is a float, so 0 < hp < 1 dies. [corrected; r39_down §4, r39_settle §5, r52_misc §1a
  over r38 §3 ("at or below 1.0" only) and r39_backlog S5 ("strictly below" only)]
- Both paths set state 0x12 (counted as dead by every validity test at once), clear health to 0 (0x401250(0,1)), choose
  the death animation (0x53f120: rand%100 0-19 Death5 (group 0x1f), 20-39 Death4, 40-59 Death3, 60-79 Death2, 80-99
  Death1; knocked down DeathKnockDown 0x20; knocked out DeathKnockOut 0x21; swimming rand%99 over SwimDeath 0x24-0x26
  plus the swim knock-down / out pair) and play the Say line type 4. [settled; r39_settle §5, r38 §3]
- The death routine 0x523aa0 (vtable slot +0xb8: creature 0x74ac04, NPC 0x74af24, player 0x74b05c) runs later, when the
  animation update (0x523961) sees state 0x13, which the animation system sets when the death group ends; so OnDeath
  (0x10) fires after the death animation, not at the blow. OnMurder and the alert byte: see the script topic.
  [settled; r39_settle §5, r39_settle §7]
- App (as of r39_settle): the Preview killed at health 0; use <= 1 for blows and < 1 per frame. [settled; r39_backlog S5,
  r39_settle §5]

Sources: [r38](archive/r38.md), [r39_backlog](archive/r39_backlog.md), [r39_down](archive/r39_down.md), [r39_settle](archive/r39_settle.md), [r52_misc](archive/r52_misc.md)

## 10. Fatigue

### 10.1 Costs
- Swing or shot (0x527960, hit or miss): fFatigueAttackBase (1011, 0x3f3, 1.0) + fFatigueAttackMult (1012, 0x3f4, 1.0) x
  burden / capacity (+0x2cc) + fWeaponFatigueMult (1013, 0x3f5, 0.2) x vfunc +0xc8 (0x54d0d0), which returns the readied
  weapon's weight x the swing; the ammunition's weight is not in it. [corrected; r58_open §17 over r10 §"Fatigue" ("does
  not depend on swing strength") and r39_ranged §7 (ammo weight unread)]
- Block: see section 6. Running (+8 bit 9): per second fFatigueRunBase (0x3f9, 1.5) + fFatigueRunMult (0x3fa, 1.5) x
  burden ratio; jump 0x3fb / 0x3fc (3 / 10); swim 0x3fd..0x400 (0x527870); sneak 0x401 / 0x402 (1.5 / 1.5). Movement
  costs go through 0x527680 with the clamp flag, so movement never takes fatigue below 0. [settled; r10 §"Fatigue",
  r39_backlog S4, r39_down §2]
- Fatigue also feeds spell casting (fFatigueSpellBase 0x40f and others; the magic topic) and 0x529d10 with fLuckMod
  (0x47f, 10). [settled; r10 §"Fatigue"]

### 10.2 Return in the world (0x5272c0)
- Called every actor tick (from 0x524070 at 0x5242a2 and from 0x567cb0; actor vtables 0x74ab6c, 0x74ae8c, 0x74afc4),
  skipped in states 0x12 / 0x13; the tick itself returns early when actor flag +0x10 bit 2 is clear. When fatigue < max:
  fatigue += dt x (fFatigueReturnBase (0x3f0, exe 1.5) + fFatigueReturnMult (0x3f1, exe 1.0) x current Endurance),
  clamped to max; dt = the frame time (global +0x2c). No encumbrance, running, combat, kind or fraction term; not
  fEndFatigueMult. [corrected; r39_backlog S4, r39_down §2 over r38 §4 (OpenMW's formula with burden and
  fEndFatigueMult, "the exe's was not read")]
- App (as of r39_down): the Preview used OpenMW's formula. [settled; r38 §4, r39_down §2]

### 10.3 Return over time passing (`restRecoverStats` 0x52b610)
- Called by the rest / wait screen code (0x6350b0), its estimate (0x60f900) and 0x56a620 (the jail sentence, not an
  hourly update): per hour fatigue += fEndFatigueMult (0x3f2, exe 0.01) x Endurance x (fFatigueReturnBase +
  fFatigueReturnMult x (1 - encumbrance / capacity)) x 3600, clamped to max; the only user of fEndFatigueMult. When
  sleeping (argument 0) it also restores health (+0.1 x Endurance, only above 0 health) and magicka. Full detail in the
  player topic. [corrected; r39_down §2 (R53 correction), r52_rest_level §3 over r39_backlog S4 (ratio operand from
  0x4012b0, "hourly update")]

Sources: [r10](archive/r10.md), [r38](archive/r38.md), [r39_backlog](archive/r39_backlog.md), [r39_down](archive/r39_down.md), [r58_open](archive/r58_open.md), [r39_ranged](archive/r39_ranged.md), [r52_rest_level](archive/r52_rest_level.md)

## 11. Wear and condition

### 11.1 Weapon wear (`ApplyWeaponWear` 0x5583d0)
- Called at the very end of the hit frame 0x556f40 after a landed hit, a miss or a blocked blow, but only when the hit
  frame finds a target (+0xec / +0xf0) still in reach and in the front arc (0x554e50); a swing that finds nobody in reach
  causes no wear. [corrected; r39_wear §1.1 over r10 §"Damage" and r38 §3 ("after every swing")]
- Loss = max(1, trunc(fWeaponDamageMult (1109, 0x455, 0.1) x the stored damage +0xd8)): a miss (damage zeroed at the
  release) costs 1; a blocked blow the full amount; damage 9 -> 1, 25 -> 2, 100 -> 10. A worn weapon wears less (the
  stored damage already has the condition factor). [settled; r39_wear §1.1, r38 §3]
- Preconditions: a weapon entry with condition data, the drawn flag (bit 13) set, and not the player in god mode
  ((game +0x2e4) +0x24 & 4). Fists and creatures' natural attacks never wear. [settled; r39_wear §1.1]
- Ranged: the bow or crossbow wears on every shot as it lets go (0x556f72-0x556f9f), by the same rule, hit or miss; a
  thrown weapon does not (it is consumed). App (as of r58_open): right. [corrected; r58_open §23, r39_ranged §4 over
  r39_wear §1.1 (ranged wear medium)]
- At condition <= 0: condition 0; unequipped (0x496710); the drawn flag and hand model cleared (0x528000); +0x388 = 0;
  the player's screen refreshed. The mode check (0x539410) then sees the empty slot (or condition < 1) and the chooser
  re-picks another weapon or hand to hand. [settled; r39_wear §1.1]
- A weapon at 0 condition would deal 0 damage; the equip path 0x4958b0 has no condition test, so it can be equipped
  [settled; r70_open_rows §8]. A creature with FLAG 0x4 (Weapon and Shield) chooses, wears and
  fights with a carried weapon as an NPC does (chosen by its combat or, for short blades and
  marksman weapons, stealth skill); without the flag never; an unarmed Biped one fights hand to
  hand. App: creatures have no weapon. [settled; r123 §1]

### 11.2 Armor wear
- On an unblocked hit that reaches the armor routine: the hit slot (7.5) loses trunc(absorbed) (the part of d the
  armor soaked up; d near 1 or a tiny AR gives 0); at <= 0 the piece goes to 0 and is unequipped (0x496710, body parts
  refreshed) and the total rating lacks it from then on. [settled; r39_wear §1.3]

### 11.3 Shield wear on a block (`GUESS_DamageShieldCondition` 0x558690)
- In the blocked branch, after the blocker's fatigue cost: condition -= trunc(damage), the damage being the stored
  swing damage with the x2 / x4 factors, before armor, with no 0.1 factor (a blocked 20 costs 20), only when damage >
  0.001. At <= 0: condition 0, unequipped, +0x390 = 0. A second check in 0x540a90 does the same when the Shield (Block
  Hit) animation ends with the shield under 1. [corrected; r39_wear §1.4 over r10 §"Block" (wear rule unread)]

### 11.4 Broken items
- 0x496710 is the unequip / remove-from-worn-list routine (clears the matching slot, resets OnPCEquip, refreshes body
  parts, unlinks the entry from +0x58); equip 0x4958b0 uses it to swap, 0x496680 loops it. So a broken item is only
  unequipped and stays in the inventory. [settled; r39_wear §1.5, r88_ai_and_combat §6]

Sources: [r10](archive/r10.md), [r38](archive/r38.md), [r39_ranged](archive/r39_ranged.md), [r39_wear](archive/r39_wear.md), [r58_open](archive/r58_open.md),
[r70_open_rows](archive/r70_open_rows.md)

## 12. Strafing (0x549b80)
- A step of the combat loop for modes 1, 2, 3, 4, 5, 6 and 8 (not flee 7, not 9 / 10), after the approach step, once
  per AI update (every frame). Creatures strafe only when biped (record flags +0x34 bit 0, via 0x5217e0); NPCs and the
  player-as-AI always; only when the target can reach it (r131 §2). [settled; r39_wear §2, r52_anim §4]
- Sides: 0x4 left, 0x8 right of the actor's own facing (WalkLeft group 55 / WalkRight 56, Run 61/62, Sneak 65/66 with
  the stance suffix; the player's SlideLeft / SlideRight actions, table 0x775b6c; the integrator 0x53e270). [settled;
  r39_wear §2]
- The in-reach test before the roll is the target's reach to the fighter (0x549bac: the target is the first argument), so a fighter
  weaves on its way to an archer and an archer far from a swordsman stands still. App (as of r131): the fighter's own reach.
  [settled; r131 §2]
- Per update, r = rand%100: stop flag +0x226 set -> clear a side flag, no strafe; r <= 20 (21%) -> nothing (a strafe in
  progress ends); r > 20 and last update had left / right -> keep going (flags |= 0x104 / 0x108); else r > 96 -> start
  with the walk flag 0x100: r 99 left (1%), r 97-98 right (2%). So 3% to start, right twice as likely. A run lasts while
  r > 20: mean 4.8 updates. The fraction of time strafing (about 12.6%) does not depend on the frame rate; the burst
  length does (about 80 ms at 60 fps). Odds hard-coded. [settled; r39_wear §2, r39_wear §4]
- Speed: the walk speed W (fMinWalk 150 + (fMaxWalk 300 - fMinWalk) x Speed / 100, x (1 - 0.75 x burden / capacity),
  x 0.5 sneaking), the side axis scaled by 0.75 in the integrator (backward also 0.75): sideways 0.75 x W, x the global
  time scale. [open (M-H); r39_wear §2]
- Strafing does not interrupt an attack (Upper swings while Lower plays WalkLeft / WalkRight) and is not gated by the
  draw. [settled; r39_wear §2]

Sources: [r39_wear](archive/r39_wear.md), [r52_anim](archive/r52_anim.md), [r38](archive/r38.md)

## 13. Drawing and sheathing

### 13.1 When an actor draws (0x54a0b0)
- Melee mode (1), every update after the turn step: spell ready -> state 0xd (unready), no attack; state 0xd or 8 -> no
  attack; an actor that can draw (0x528050: attack class not "creature natural attack") with the drawn flag clear and a
  weapon entry -> state 8 (draw), no attack this update; else attack allowed (0x54a290). So an NPC draws on the first
  update that passes the sight test, at any distance. [settled; r39_wear §3.1]
- Hand to hand / natural mode (3): a weapon entry is first sheathed (0x54a1e0: state 9, shield slot +0x390 = 0), the
  weapon slot cleared, then state 8 draws the fists (0x54a240: group HandToHand). A creature never draws. [settled;
  r39_wear §3.1]
- Spell modes (4, 5, 6, 8, 10; 0x54a180): a drawn weapon goes to state 9 first, then state 0xc (spell ready) with the
  SpellCast group's Equip keys. [settled; r39_wear §3.1, r39_spells §1.5]

### 13.2 The draw animation (0x53fba0 case 8, key times 0x470a70)
- State 8 plays the weapon's attack group (vfunc 0xec: 141 / 142 / 143 / 139 / 138 / 140; none readied -> 137) on the
  Upper slot only from "Equip Start"; Lower keeps moving; Special copies Upper. Weapon groups have Equip Start (row 0),
  Equip Attach (row 1), Equip Stop (row 2); HandToHand has Equip Start / Stop and Unequip Start / Stop only. [settled;
  r39_wear §3.2]
- At Equip Attach the drawn flag is set and the weapon model is made on Weapon Bone (vfunc 0xf0); state 1 until the
  group ends, then 0 and the actor can attack. HandToHand counts as drawn at once. [settled; r39_wear §3.2]
- Duration = the model's Equip Start -> Equip Stop (NIF data). The weapon groups play at the weapon rate (the weapon's
  Speed, section 4); the draw code itself does not read Speed. [corrected; r52_anim §3 over r39_wear §3.2 (rate
  untraced, low)]
- The actor can move while drawing (Upper slot only; the approach and strafe steps run after the draw step in the same
  update). [settled; r39_wear §3.2]

### 13.3 Sheathing
- At the end of combat (0x558720) every non-player with a drawn weapon goes to state 9, with a ready spell to 0xd.
  Also state 9 from the chooser 0x538f00 switching to a spell, from 0x54a1e0 / 0x54a180, from the package state 0x52f830
  (not fighting) and from the player's controls (0x568910). [settled; r39_wear §3.3, r40_combat §4.4]
- 0x53fba0 case 9: Unequip Start (row 3); at Unequip Detach (row 4) the drawn flag is cleared, the model deleted
  (0x528000) and, for non-players, +0x388 emptied (0x52cb70(0)); state 1 until Unequip Stop (row 5). HandToHand has no
  Detach (falls back to the clip's start). So after a fight an NPC holds nothing and the next fight's chooser equips the
  best weapon again. [settled; r39_wear §3.3]

Sources: [r39_wear](archive/r39_wear.md), [r39_spells](archive/r39_spells.md), [r40_combat](archive/r40_combat.md), [r52_anim](archive/r52_anim.md), [r39_settle](archive/r39_settle.md), [r38](archive/r38.md)

## 14. The AI's choice of action (`ChooseCombatAction` 0x538f00)

### 14.1 Modes and when it decides
- Controller (+0x1c0) mode +0x28: 0 undecided, 1 melee weapon, 2 ranged weapon, 3 unarmed / natural, 4 self or touch
  spell, 5 target spell, 6 summon, 7 flee, 8 utility spell or bound item, 9 potion, 10 enchanted item. [settled;
  r39_spells §1.4, r40_combat §2.1, r40_combat §2.5, r39_ranged §1]
- 0x538f00 runs when the mode is 0 (fight start, or a stale mode reset by 0x539410) or on the 3 s re-decision pulse
  (section 3). [corrected; r58_open §17 over r39_spells §1.4, r40_combat §2]
- A mode goes stale (0x539410): 1 no weapon in the slot or its count < 1; 2 the ammo test fails, the weapon's stack
  condition is under 1 or the slot is empty (a thrown weapon no longer equipped); 4, 8 (and 5, 6 by fall-through)
  magicka exactly 0 or the readied spell cleared; 5 and 6 also run the active-effect cleanup; 5 also when 0x5293b0(50.0)
  is true for the target (under water by its swim height + 64); 5 and 6 end while an effect of the actor is a summon, and the
  choice is made again in the same step [corrected; r131 §4 over r39_spells, r69 (the caster, 50; "cleanup")]; 7 not while paralyzed, ends when
  the target is valid again; 9 and 10 at once. There is no check that magicka >= cost once in mode 4/5: a caster short
  of magicka stays and its casts fail at the start. [settled; r39_spells §1.4, r39_ranged §1]
- Controller scan bytes: +0x48 has potions, +0x49 has usable spells, +0x4a has enchanted items (0xff unknown, 1 / 0
  after a scan). If the actor already has something drawn (flag bit 13) at the fight start and the unnamed option byte
  `[*0x7c67e0 + 0xb375]` is set, the constructor presets the mode (4 no weapon, 1 melee, 2 ranged) and zeroes the three
  bytes, so it never scans. [open (L); r39_spells §1.1]

### 14.2 Weapon score W (0x5375a0)
- Per inventory weapon: skill / 100 x the best of its chop / slash / thrust max (+0x6b with the ammo bonus, +0x6d, +0x6f)
  x multiplier; skill by type (tables 0x7a8c0c / 0x7a8bf4): short blade 22, long blade 5, blunt 4, spear 7, axe 6, bow /
  crossbow / thrown Marksman 23. Melee (type < 9): fAIMeleeWeaponMult (1216, 0x4c0, 2.0), no condition. Bow (9) /
  crossbow (10): needs ammo of its class in the inventory (arrow 12, bolt 13; 0x5374d0 takes the first matching AMMO
  entry and adds its chop max; it need not be equipped), multiplier fAIRangeMeleeWeaponMult (1217, 0x4c1, 5.0). Thrown
  (11): no inventory check, but skipped unless the model has ThrowWeapon (group 140; 0x470a50 test). No ammo: 0.
  Ties: the later weapon wins (>=). [settled; r39_ranged §1, r38 §3]
- W also adds fAIMeleeArmorMult (1220) x the actor's armor rating (vtable +0xe4 = 0x54d3b0, unarmored base included),
  so armor makes the weapon choice stronger. [corrected; r39_spells §0 over an r38 pass (fAIMeleeArmorMult unused)]
- A copy at condition 0 is never used (only copies with data of their own are tested). When every copy of the best-scoring weapon is at 0, no
  weapon is chosen, not the next best. [corrected; r74_todo_guesses §7 over r70_open_rows §8 (such a stack is only skipped)]
- A ranged weapon scores 0 when the shooter is swimming (movement bit 0x800) or its feet are under water and the water's level
  is over 0.7 x (feet z + height), the world height and not the body's. [corrected; r74_todo_guesses §7 over r70_open_rows §8, r39_ranged §1
  (0.7 of its height), r39_spells §1.4 (the target)]
- App (as of r70): `92_wg_combat.js` `weaponPick` / `takePick` score every carried weapon at each decision, skip one at condition 0, and
  skip ranged ones while Play's own swim test holds (not the 0.7 of its height). The best shield is not put on (TODO.md "Weapon choice").
- 0x52c770 itself puts nothing on or off: a two-handed or ranged weapon hides the worn shield, a one-handed one shows it, else the torch.
  [settled; r74_todo_guesses §7]
- Of the chosen weapon's copies the best kept one is taken. Equipping (0x4958b0) a two-hander, bow or crossbow takes off a carried light,
  not a shield (fix 142 does); a shield or light takes such a weapon off. [settled; r89_play_guesses §6]
- Equipping the choice: through 0x52c770 and, for NPCs, the best shield too if the shield slot is empty (hidden while a
  bow, crossbow or two-hander is drawn). [settled; r39_ranged §1]

### 14.3 The attack-spell score S (0x538b80)
- Candidates: the controller's spell list (+0x38 list, +0x3c count; built by the constructor 0x537120 via 0x538ae0, no
  duplicates): the actor's own spells (0x52b3c0: AddSpell, race, class, birthsign) and, for an NPC, its NPC_ record's
  spells (+0xdc); a creature has the first only. [settled; r39_spells §1.1]
- Spell record: +0x30 type (0 spell, 1 ability, 2 disease, 3 curse?, 4 blight?, 5 power), +0x32 cost (ushort), +0x34
  eight 24-byte effects (id short; range byte +4: 0 self, 1 touch, 2 target; area +8; duration +0xc; min +0x10; max +0x14),
  +0xf4 flags (bit 2 always succeeds). Effect flag table 0x747d88, 4 bytes per id: 0x10 harmful, 0x10000 never an attack
  spell, 0x1000 applied once, 0x8 no magnitude, 0x2 enchanted items' target test. [settled; r39_spells §"intro"]
- Runs every decision with a target, a non-empty list and magicka non-zero. A spell is scored only if: type 0 (powers pass
  the first test but are not scored); at least one harmful effect (ids 7, 14-38, 45-48, 58, 85-89, 101: Burden, the
  elemental damages, Drain / Damage, Poison, Weaknesses, Disintegrate, Paralyze, Silence, Blind, Sound, Soultrap, Absorb,
  Turn Undead); no effect with 0x10000 (12, 13, 49-56, 58, 101: Lock, Open, Calm, Frenzy, Demoralize, Rally, Soultrap,
  Turn Undead) - one drops the whole spell; not already in force on the target (0x52d0e0); cost <= current magicka (read
  once). Buffs and cures never enter this scan. [settled; r39_spells §1.2]
- The in-force test 0x52d0e0 (0x538c9d) is made on the TARGET: a spell it already has on it, from anyone, is left out. The buff and
  cure searches test the actor itself. App: tests the caster. [corrected; r124 §1 over r39_spells §1.2]
- Score = mult x stored cost x castChance (0x4aa950 with the magicka check; 0 when silenced or short; unclamped). mult =
  fAIMagicSpellMult (1218, 3.0); fAIRangeMagicSpellMult (1219, 5.0) when the spell has a Target-range effect and the
  target is not swimming (target +8 bit 11); a Target spell against a swimming target scores 0. Best kept in controller
  +0x20; ties to the later spell; a score <= 0 is never kept. [settled; r39_spells §1.3]

### 14.4 Order of a decision (H)
1. Werewolf (flag +0x10 bit 10): mode 3, nothing else. [settled; r40_combat §2.1]
2. Potion block (+0x48; no roll, no magicka), see 14.6. [settled; r40_combat §2.1]
3. Enchanted-item block (0x538940, +0x4a): a "cast when used" item (cast type not 1 or 3) with a full charge, not already on the
   target, with a harmful effect and no 0x10000 effect scores 5.0 x its maximum charge if it has a flag-0x2 effect, else 3.0 x;
   any non-zero result sets mode 10 and returns. [corrected; r70_open_rows §8, r40_combat §2.1 over r39_spells §1.4 (enough
   charge, the charge cost)]
4. Spell block (+0x49): with rand%100 < 33 and spells and magicka present, the utility roll (14.5); a pick readies the
   spell (0x52b390 -> +0x378), mode 8, return. [settled; r40_combat §2.1, r39_spells §1.4]
5. With no roll: summons (0x537fc0, effects 102-116) when no summon is active (no active-effect node with byte +0x11
   set): mode 6. [settled; r39_spells §1.4, r40_combat §2.1]
6. Bound items: effects 120-125 and 127-131 (126 skipped) via 0x537d40: mode 8. [settled; r40_combat §2.1]
7. The attack scan S (14.3), then the comparison: spell when S > W and S > F (strict); weapon when W > S and W > F
   (mode 1 if the best type <= 8, mode 2 for bow, crossbow or thrown); flee when F > both and > 100 (plus the 0x56dd20
   checks); otherwise unarmed / natural (mode 3), but flee (7) instead when a summon of its own is running (0x5393b1;
   r123 §2; not in the app). Ties give neither. A spell with a Target-range effect is mode 5, else
   4. F (the flee score) is 0 unless >= 100. [settled; r39_spells §1.4, r39_ranged §1, r38 §3]
- Scale: a weapon rating is about 20-120 plus the armor term; a spell is 3 x cost x chance (cost 10 x chance 60 x 3 =
  1800), so casters use any affordable attack spell until magicka runs out. [settled; r39_spells §1.4]

### 14.5 The utility roll: heals, cures and buffs
- All steps share one running best (+0x2c score, +0x20 spell), never reset between calls; the highest cost x chance over
  all steps wins, ties to the later call. [settled; r40_combat §2.1, r40_combat §2.2]
- a. health ratio (+0x2b4, current / base) < 0.5 (constant 0x746498): Absorb Health (86), Fortify Health (80), Restore
  Health (75). b. fatigue ratio (+0x2d8) < 0.5: Absorb Fatigue (88), Fortify Fatigue (82), Restore Fatigue (77).
  [settled; r40_combat §2.1, r39_spells §1.4]
- c. "restore the most damaged attribute or skill" (0x5380f0 -> 0x537c50 / 0x537e50, table 0x787950) can never fire: the
  finder's result word stays 0xffff, which the caller skips (and it would only accept a stat at <= 0 of base, skills from
  index 8). The potion twin (0x538700 -> 0x538400) is dead the same way. [corrected; r40_combat §0 over r39_spells §1.4]
- `FindSpellWithEffect` 0x537d40 (one effect id): spells of type 0 or 5 with that id in any slot (other effects and range
  ignored); rejected if in force on the actor (0x52d0e0, source type 1); score = cost x castChance (powers 100 or 0);
  accepted if cost <= magicka and best <= score; a 0 score means no action. It favours the costliest affordable spell
  with the best chance, not the biggest heal. [settled; r40_combat §2.2]
- d. Cures (0x538140 -> 0x537e50): for each active-effect node (+0x1c8; node +8 spell handle, +0xc slot, +0xe effect
  id, +0x10 byte, +0x11 summon byte, +0x12 duration, +0x14 magnitude) whose byte +0x10 is set; magnitude x duration < 26
  passes only with rand%100 < 25. Counter table 0x787950 (20 bytes per id, up to 5 counters, 0x8f none; 57 Dispel first in
  nearly every row): Fire 14: 57, 90, 4; Shock 15: 57, 92, 5; Frost 16: 57, 91, 6; Drain / Damage 17-26: 57, Restore,
  Fortify, Absorb of that stat; Poison 27: 72, 97, 57; Weakness 28-30: shield, resist, 57; 31-36: their Resist, 57;
  Disintegrate 37/38: 57, 3, 4, 5, 6; Paralyze 45: 73, 57; Burden 7: 57, 8. The candidate's slot max magnitude must be >=
  the active magnitude (when non-zero). [settled; r40_combat §2.3]
- Node byte +0x10 is the effect table's Harmful bit 0x10, +0x11 its summon bit 0x8000 (0x516d90). [settled; r124 §7]
- e. Situational buffs (`selectSpellDefensive` 0x538240) switch on the current mode: 1, 3, 4: Levitate (10) when the
  base record's predicate "flies" (vfunc +0x170) is false and either own z + 128 < target z or the target flies (flag bit 13),
  then Sanctuary (42), then Shield (3); 2, 5: Chameleon (40); 7: Invisibility (39), Chameleon (40). The switch's tail
  (0x5382da) runs in every mode: against a target holding a spell ready (target flag bit 14), Silence (46), Reflect (68),
  Resist Magicka (93). No target: nothing. [corrected; r40_combat §2.4 (r48 re-read), r50_stealth §5 over r39_spells §1.4
  (melee / ranged / flee lists in every decision)]
- At a decision from mode 0 only the tail runs (the mode-specific buffs need a decision while in a mode); with the 3 s
  pulse (section 3) such decisions do happen, so the mode buffs are reachable. [open (M); r40_combat §2.4, r58_open §17
  (r40 called them "nearly unreachable" assuming the pulse byte was always 0)]
- Base record vfuncs: +0x168 "swims", +0x16c "walks", +0x170 "flies". [settled; r69_open_rows §4]

### 14.6 Potions (the +0x48 block)
- Order: summon potions (0x538540: dead, the pick is wiped because +0x2c stays 0 and +0x30 is zeroed); bound-item
  potions (0x538620, 120-125, 127-131); health < 0.5: 86, 80, 75; fatigue < 0.5: 88, 82, 77 (0x5386b0); damaged stat
  (dead); counters (0x538750 using `selectCounterAlchemy` 0x538400); situational buffs (`selectAlchDefensive` 0x538850).
  No roll, no magicka; runs before the spell roll on every decision; found -> mode 9 (drunk via 0x54a120). [settled;
  r40_combat §2.6, r40_combat §0]
- The pick (`selectAlchWithEffect` 0x538330): an ALCH in the inventory holding the effect in any slot (+0x5c) and not in
  force, judged by potion value (ushort +0x58). One best is kept across the whole potion block (cleared once, before the
  bound items): a potion is taken only when its value is above the best so far, so the dearest potion any step finds is
  drunk; a tie keeps the earlier search; a value of 0 never. [corrected; r50_stealth §5 over r40_combat §2.6 ("the
  first step that finds one")]
- The potion buffs differ in one point: Levitate is wanted when the target flies, or when the predicate is false and the
  target stands more than 128 above; the spell version asks for neither when the predicate is true. [settled;
  r50_stealth §5]
- Unpatched there is no gap between potions; the Code Patch (fix 24) adds one of about 5-6 s. [settled; r52_misc §3]

### 14.7 Casting in a fight
- Modes 4 / 5 per tick (0x559120): turn to face (0x549ce0, 0x549c70); stance 0x54a180 (something drawn: +0xdd = 9 and
  wait; spell stance bit 14 clear: +0xdd = 0xc and wait); then 0x54a500 (target / touch) or, for modes 6, 8, 10, 0x54a670
  (`TryCastSelfSpell`, no range test); then 0x549a40 (mode 5) or the approach 0x549940 (mode 4) and the strafe roll.
  [settled; r39_spells §1.5]
- 0x54a500 needs the spell stance, +0xdd == 0 (0x11 is reset to 0) and +0xde == 0, a readied spell (+0x378) and the
  cadence (section 3); in range and timer past the new threshold: timer 0 and the cast starts. The gap between casts is
  the cast animation + about 0.8 s of readiness. [settled; r39_spells §1.5]
- Starting a cast: 0x541a90 plays SpellCast (0x80; Attack1 0x83 if the model lacks it) with keys by the FIRST effect
  slot's range (+0x38): Self 6 "Self Start" / 7 "Self Release", Touch 9 / 10, Target 12 / 13 (Stop keys 8, 11, 14); +0xdd
  = 10; `activateMagic` 0x454a60(actor ref, {readied spell, type 1}) makes the active spell at once. Magicka and fatigue
  are paid at each cast start (magic topic). For a Target spell by an NPC against an NPC or the player's side the
  actor says voice line 5 (Attack) with chance iVoiceAttackOdds (30%; M-H). [settled; r39_spells §1.5, r40_combat §2.5]
- Target-spell reach (0x5584c0 in mode 5; tested by 0x554e50): R = max(fTargetSpellMaxSpeed (1123, 0x463, 1000), 1000) x
  the MGEF speed (+0x108) of the first Target-range effect with a non-zero speed (1.0 when none), floored at 1.0; in range
  = |dz| < R and body-adjusted distance < R. Outside R it approaches (run beyond 128 across the ground, else walk);
  it backs off by the target's own reach (15.2, 0x549a40). [corrected; r131 §1 over r39_spells §1.5, r39_settle §9a]
- Touch (mode 4): reach is the weapon's when one is in +0x388, else 1.0 -> 128; the cast starts only in reach. At the
  release the effect lands on the nearest actor the melee test (0x554f20) accepts (`WouldHitActor` 0x554c30, 0x554ba0:
  reach x fCombatDistance, body to body, front half circle; line of sight checked from the player), then only if the two
  positions are at most max(iMaxActivateDist (984, exe 128; the ESM gives 192 in play), the caster's width +0x364 / 32) apart (0x5147d5-0x51485f);
  farther: nothing. Nobody found: the player's Touch goes to the reference under the crosshair, with no distance test.
  [corrected; r58_open §24 over r39_spells §1.5 ("else the AI target", +0x364 unverified)]
- The weapon's part in the Touch reach. [open (M); r58_open §24]
- Self effects land on the caster; Target effects start a projectile per Target slot (0x5165b0). [settled; r39_spells §1.5]
- Modes 8 and 6 (0x559120 case 8): face, ready the spell stance, `TryCastSelfSpell` 0x54a670, strafe; no range test, no
  approach or back-off: it casts at any distance once it has line of sight (mode 6 is exempt from the LOS check). Mode 6
  approaches when the target is farther than 1024, else readies and casts. Mode 8 / 6 is dropped only when magicka is
  exactly 0 or +0x20 is zero (the only writers of +0x20 / +0x28 are the constructor, 0x5371a4 / 0x5371aa, 0x538f27 /
  0x538f39 and the chooser), so the actor re-casts the same buff, heal or summon every cadence (the in-force test is only
  at the choice) until magicka is 0, the fight ends or a new decision comes (the 3 s pulse). [settled; r40_combat §2.5,
  r58_open §17]
- Two more writers of the mode: 0x5591a5 (flee, only the player left as target) and 0x52eeec (undecided, a flight over); neither ends
  mode 6 or 8, so the repeated casts stand. [settled; r123 §3]
- The health-damage reaction 0x5577f0: nothing for the dead, the dying or a player in god mode; else the health loss, then
  the knockdown test and the crime report. [settled; r69_open_rows §5]

Sources: [r74_todo_guesses](archive/r74_todo_guesses.md), [r38](archive/r38.md), [r39_ranged](archive/r39_ranged.md), [r39_settle](archive/r39_settle.md), [r39_spells](archive/r39_spells.md), [r40_combat](archive/r40_combat.md), [r50_stealth](archive/r50_stealth.md), [r52_misc](archive/r52_misc.md), [r58_open](archive/r58_open.md),
[r69_open_rows](archive/r69_open_rows.md),
[r70_open_rows](archive/r70_open_rows.md)

## 15. Ranged weapons and projectiles

### 15.1 Settings (exe defaults)
| idx | name | default | role |
|---|---|---|---|
| 1119 (0x45f) | fProjectileMinSpeed | 400 | arrow / bolt speed at zero draw |
| 1120 (0x460) | fProjectileMaxSpeed | 1000 | speed at full draw; the AI's ranged reach (floored at 1000) |
| 1121 (0x461) | fThrownWeaponMinSpeed | 100 | thrown speed at zero strength |
| 1122 (0x462) | fThrownWeaponMaxSpeed | 500 | thrown speed at full strength; the lead's G for thrown |
| 1123 (0x463) | fTargetSpellMaxSpeed | 1000 | the spell bolt's counterpart |
| 1124 (0x464) | fProjectileThrownStoreChance | 75 | percent a non-enchanted projectile goes into the victim's inventory |
| 1216 (0x4c0) / 1217 (0x4c1) | fAIMeleeWeaponMult / fAIRangeMeleeWeaponMult | 2.0 / 5.0 | AI weapon score multipliers |
| 1204 (0x4b4) | fCombatDistance | 128 | approach run / walk split; reach scale |
| 1213 / 1214 | fCombatDelayCreature / NPC | 0.1 / 0.1 | shot cadence |
| 1031 (0x407) | fCombatKODamageMult | 2 | projectile x on an unaware or downed victim |
| 1109 (0x455) | fWeaponDamageMult | 0.1 | bow wear per shot |
| 1011-1013 | fFatigueAttackBase / Mult, fWeaponFatigueMult | 1 / 1 / 0.2 | fatigue of a shot, as a swing |
| 1117 (0x45d) | iVoiceAttackOdds | 30 | Attack voice line at the start |

- Not used by the ranged path: fDamageStrengthBase / Mult (the Strength factor is hard-coded), any gravity or lifetime
  GMST (gravity 22.5 is a literal). [settled; r39_ranged §0, r39_settle §9a]

### 15.2 The ranged mode (2)
- Chosen when the best weapon (14.2) is type > 8. No distance rule and no melee switch when the target is close: an
  archer shoots point blank and only changes weapon after its ammo is gone and the re-choice finds nothing better.
  [settled; r39_ranged §1]
- Mode 2 tick (0x559120 case 2): face (0x549ce0 / 0x549c70); if drawn (0x54a0b0) try to shoot (0x54a290); then
  0x549a40; then the strafe roll 0x549b80. [settled; r39_ranged §1]
- Reach R (0x5584c0) = max(fProjectileMaxSpeed, 1000) x the equipped ammo record's speed (+0x60; a thrown weapon's ammo
  is itself); normal arrows have speed 1.0, so R = 1000; R is 1.0 if the product is not positive. [settled; r39_ranged §1]
- A thrown weapon's reach is the same sum, with its own speed. [settled; r124, 0x5584c0 re-read]
- 0x549a40: out of reach -> the generic approach. In reach, not under water: stand still, except back away at run speed
  (flags 0x202) when the TARGET's attack reach (0x5584c0 of the target, x fCombatDistance under 128) is < 1000 and the
  distance is under it: archers and casters retreat from a melee foe who can hit them, not from another archer. Blocked
  (+0x24, +0x226), it stops and does not back off again until it chooses anew or loses sight. Under water: nothing here.
  The same function serves spell mode 5. App (as of r131): by the shooter's own reach. [corrected; r131 §1 over r39_ranged §1]

### 15.3 Firing sequence
- Attack kind: an NPC with a BowAndArrow (139), Crossbow (138) or ThrowWeapon (140) group = kind 3 in table 0x78b0a8 ->
  attack type 4 (unset when swimming, flag 0x800). The shot starts (0x54a290) when the weapon is drawn (0x2000, else
  refused), state 0 (or 1 outside the swing frames), in reach, and the cadence allows; draw strength s = min(1, 0.1 +
  rand%100 x 0.01). [settled; r39_ranged §2]
- Keys of kind 3: 6 Shoot Start, 7 Shoot Attach, 8 Shoot Min Attack, 9 Shoot Max Attack, 10 Shoot Min Hit, 11 Shoot
  Release, 12 Shoot Follow Start, 13 Shoot Follow Attach (crossbow and throw only), 14 Shoot Follow Stop. 0x5411c0 stores
  Start (+0x18), Min Attack (+0x1c), Max Attack (+0x20), Min Hit (+0x24), Release (+0x28), Attach (+0x30; Follow Attach if
  Attach is absent). [settled; r39_ranged §2]
- Wind-up (state 2): Upper plays from Shoot Start to Max Attack and holds; the AI releases (0x541460 -> 0x541530) when
  hold / weapon speed (+0x60) >= s or the clock reaches Max Attack; the strength is fixed to s itself. [settled;
  r39_ranged §2]
- Released (state 3, 0x5415f0): waits until Min Attack, then state 4. Draw sound bowPull / crossbowPull for types
  9 / 10, otherwise the swing sound (pitch / volume 0.75 + 0.4 x s). Released before Max Attack, the clock jumps to
  MaxAttack + (MinHit - MaxAttack) x (MaxAttack - t) / (MaxAttack - MinAttack). [settled; r39_ranged §2]
- At the Release key (clock >= +0x28): state 5, the end time = Follow Stop; the shot's fatigue is paid (0x527960); 0x556f40
  runs, which for type 4 only calls actor vfunc +0xf4 (0x5590e0, fire), then (bow / crossbow, not thrown) the wear
  0x5583d0: no hit roll, block or damage there. [settled; r39_ranged §2]
- Fire (0x5590e0): if the actor holds an arrow object (+0x100), the damage is computed (vfunc +0xc4 = 0x556660, stored at
  +0xd8) and the projectile's launch (vtable +0x98 = 0x572970) gets the strength (+0xd0) and the damage; then always
  0x528200 (ammo spent). No arrow object: nothing flies but the ammo is spent. [settled; r39_ranged §2]
- At Shoot Attach / Follow Attach the next arrow object is attached to ArrowBone (0x5280f0 makes it from the equipped
  ammo with 0x575100 if none is held and ammo remains); at the end of Follow Stop the attach is also done if still
  missing (0x5415f0 cases 5-7). [open (H-M); r39_ranged §2]

### 15.4 The projectile object
- An arrow, bolt or thrown weapon is a MobileProjectile, vtable 0x74b2b4, tag "MPRJ" (0x4a52504d), 0xac bytes;
  constructor 0x572340 (this, base object, shooter), copy constructor 0x572420 (the flying copy made at launch), held
  arrow made by 0x575100. The spell bolt is the subclass "MPSP" (vtable 0x74b360, 0xb4 bytes) with its own contact
  handlers; one manager (`AddProjectile` 0x5733e0, `CalculateMovement` 0x575350, `ResolveCollisions` 0x5753a0, `Update`
  0x575410). Fields: +0x80 shooter, +0x84 the shooter's weapon record, +0x88 finished, +0x8c speed x strength, +0x90
  speed, +0x98..+0xa0 velocity, +0xa4 damage. [settled; r39_ranged §3]
- Start: the world position of the held arrow (ArrowBone) at release; if that is the zero vector, the shooter position
  + 0.9 x its height (+0x366 / 32) up and 0.7 x its width (+0x364 / 32) forward along the aim. [settled; r39_ranged §3,
  r40_combat §3, r88_ai_and_combat §7]
- Speed (0x5733e0): Min + (Max - Min) x (s x record speed +0x60), Min / Max = fProjectileMin / MaxSpeed (400 / 1000) for an
  AMMO object, fThrownWeaponMin / MaxSpeed (100 / 500) for a WEAPON (thrown); units per second; velocity = aim direction
  x speed (full draw 1000; s = 0.1 gives 460). [settled; r39_ranged §3]
- Gravity (0x5731c0, objects with mobile flag bit 4: arrows, bolts, thrown; a spell bolt has it cleared at launch,
  0x516afd / 0x561630, the bit 0x55edd0 needs): each frame the vertical velocity (+0xa0) falls by 22.5 x frame time and
  the model pitches down 0.2138 x frame time radians; the velocity is re-applied each frame (0x55e960, with a terminal
  floor from the fall limit). About 11 units of drop in the first second at full draw. [settled; r39_ranged §3,
  r58_open §24]
- That 22.5 is in units / s^2. [settled; r39_ranged §7, r88_ai_and_combat §7]
- Lifetime: none; it flies until contact or its cell unloads, and is removed beyond max(view distance, 4912) from the
  player (0x573300 ends its simulation and marks it expired). [corrected; r88_ai_and_combat §7 over r39_ranged §3]

### 15.5 Aim and lead (launch 0x572970)
- No random spread anywhere, no gravity compensation. No target (dead, none): along the shooter's facing; the player:
  along the view. [settled; r39_ranged §3, r40_combat §3]
- Terms: S = shooter node position with z + 0.9 x height; T = target position (0x55fe60), Ht its height; R = max(speed,
  1.0) x G with G = fProjectileMaxSpeed for types 9 / 10, fThrownWeaponMaxSpeed (500) otherwise (1000 if G < 1), so a
  thrown weapon's lead R is 500 x speed, unlike the AI's reach; v = (frame rate) x target +0x64 (`thisFrameDistanceMoved`,
  written in 0x56151e; 0 when its short +0x24 is set) x 1.25; D = the target's walk destination (+0x12c..+0x134, action
  data `walkDestination`, written by 0x5330a0, 0x5331b0, 0x535a20, 0x5464e0) - T, or T itself when that triple is zero.
  [corrected; r40_combat §3, r47_review, r58_open §23 over r39_ranged §3 (a movement vector and "time scale")]
- Plain aim when the target is within 512 units of the shooter's feet (0x7475e4), v <= 1.0 or |D|^2 <= 1.0: yaw = the
  current facing, pitch = -atan2((T.z + 0.7 x Ht) - S.z, horizontal distance). [settled; r40_combat §3, r58_open §23]
- Lead otherwise (two time-of-flight steps, horizontal only, the arrow speed taken as R): n = D's horizontal direction
  (zero if its length <= 1e-6); L1 = (|T - S| / R) x v, P1 = T + L1 x n; d1 = |P1 - S|; hf = 0.7 if d1 < R else 1.0;
  L2 = (d1 / R) x v, P2 = T + L2 x n; yaw = atan2(P2.x - S.x, P2.y - S.y); pitch = -atan2((T.z + hf x Ht) - S.z,
  |(P2.x - S.x, P2.y - S.y, T.z - S.z)|). App (as of r58_open): `aim` the same. [settled; r40_combat §3, r58_open §23]

### 15.6 Contact (resolver 0x561020 calling vtable +0x80..+0x90)
- Each contact ends the projectile: no ricochet, no stuck arrow object. [settled; r39_ranged §3]
- An actor (`onActorCollision` 0x573860, NPC_ or CREA): ignores the shooter (and the player's own proxy); a non-player
  shooter hits only actors in its enemy list (0x47e7d0), any other actor just makes the arrow vanish; if both were not
  fighting, the fight starts (0x556320); the alert bookkeeping (0x556e50 x2). [settled; r39_ranged §3, r39_settle §7]
- World objects, terrain and items lying around (0x573820, 0x5737f0, 0x573670): the arrow ends; a cast-on-strike
  enchantment (type byte +0x2c = 1, with an effect) is cast at the contact point (0x5175c0); otherwise nothing, not
  recoverable. App (as of r127): arrows are not stopped by objects or interior floors. An object with an AvoidNode collision
  is flown through (0x573820). [settled; r127 §1, r39_ranged §3]
- Water (`onWaterCollision` 0x573790): an arrow, bolt or thrown weapon stops with a ripple and is gone; an on-strike
  enchantment goes off there, area and all (0x573670); a spell bolt goes off where it meets the water (0x574da0). App (as
  of r58_open): neither the arrows nor `launchBolt` looked at the water. [corrected; r58_open §16 over r39_ranged §3
  (water unread; 0x573790 listed among world contacts)]
- The per-object flag bookkeeping after a hit (0x4e5460 / 0x4fd7f0, bits 0x10 / 0x20) looks like a "used / hit" mark
  with no gameplay effect. [open (L); r39_ranged §7]

### 15.7 Hit roll and damage of a projectile
- The hit roll is at impact (0x573860 calls 0x555290 with the projectile as second argument), with Marksman as the skill
  (section 5); no block. The damage is fixed at release (+0xd8 -> projectile +0xa4) with the bow's condition then.
  [settled; r39_ranged §4]
- Damage (0x556660, type 4): low = bow or crossbow chop min (+0x6a) + ammo chop min; high = chop max (+0x6b) + ammo chop
  max (ammo added only when its type matches: bow 9 -> arrow 12, crossbow 10 -> bolt 13, thrown 11 -> itself); raw = low +
  (high - low) x s (high floored at low), x (0.5 + Strength x 0.01) (the shooter's current Strength), x the bow's
  condition / max (the ammo's condition is irrelevant). [settled; r39_ranged §4, r48_combat_stats §1]
- Thrown weapons: the equipped ammo slot is the weapon itself (0x52cb70), so its own chop min / max is added to itself:
  the range is doubled (2 x chop min .. 2 x chop max; `getAmmoType` 0x4f2810 answers 11 for 11). [settled; r113 §6, r39_ranged §4]
- At impact: x fCombatKODamageMult (2) when the victim is unaware of the shooter (bit 27 set just before, 0x573b55, from
  0x570960), knocked down or knocked out (0x573bfa-0x573c30); not for paralysis; no x4 for projectiles. Then 0x5568f0
  with the projectile: Resist Normal Weapons (bow or ammo enchanted or flagged skips it), silver, armor (slot by the hit
  roll), health and knockdown as melee; difficulty as melee; the player exercises Marksman on a blow of more than 1
  damage. [settled; r39_ranged §4, r52_misc §1b]
- After a hit: an enchanted (cast-on-strike) arrow, bolt or thrown weapon casts on the victim (0x5175c0) and is not
  stored; a plain one goes into the victim's inventory (0x497bc0, count 1 or the stack's count) with chance
  fProjectileThrownStoreChance (rand x 100 / 32767 <= 75, about 75%) when the victim is neither the player nor the
  shooter; never to the player. A miss: the arrow disappears. [settled; r39_ranged §3]

### 15.8 Ammo
- Auto-equip (0x52cb70, non-player actors): equipping a bow or crossbow also equips the AMMO of its class with the
  highest chop max (+0x6b; first of equals) via 0x49b570, setting the ammo slot +0x38c and count +0x368; a thrown weapon
  sets the ammo slot to its own entry. The player equips ammo by hand. [settled; r39_ranged §5]
- Consumption (0x528200, once per shot at the Release key): count -1 and one removed from the inventory (0x499550); at
  zero a bow actor unequips that ammo and takes the next best stack the same way; a thrown weapon at zero is unequipped
  and the mode goes stale; a shot is spent even when no arrow flew. [settled; r39_ranged §5]

Sources: [r39_ranged](archive/r39_ranged.md), [r39_settle](archive/r39_settle.md), [r40_combat](archive/r40_combat.md), [r48_combat_stats](archive/r48_combat_stats.md), [r52_misc](archive/r52_misc.md), [r58_open](archive/r58_open.md), [r47_review](archive/r47_review.md), [r39_wear](archive/r39_wear.md)

## 16. Other rows of the r39 below-high tables
These rows of r39_backlog's and r39_settle §9's tables, and a few lines of r10 and r58_open §23, sat in the combat bundle but concern other topics; their current
state is given so nothing is lost.
- NPC auto-equip armor floor: the terms are fUnarmoredBase1 / 2 (998 / 999); clothing is chosen by value, strictly
  greater, and the beast part tests hold (r39_backlog S6). [settled; r39_settle §9b]
- GetWeaponType with a lockpick or probe: weapon data sits at +0x54 (type +0x5c), but lockpick / probe records keep a
  32-byte name at +0x44, model +0x68, icon +0x88, data from +0xa8 (loaders 0x4a60b0, 0x4a6b70 vs 0x4f2490), so the byte read
  is the 25th character of the item's name: 0 for names of 24 characters or fewer (all vanilla names). [settled;
  r39_settle §9c]
- StopSound on a carried torch's loop: sound.md section 3. [corrected; r81_open_rows §1 over r39_settle §9f]
- GetSpellEffects counts only an effect in force from a spell source (the Preview counted known spells). [settled;
  r39_settle §9h]
- Game compiler tag letters 0x41-0x54 and Random under 256 in a condition: settled for conditions by r58_open 30
  (OPEN.md). [settled; r39_settle §9l]
- The render sort's depth function: less-or-equal, r58_open 29 (OPEN.md). [settled; r39_settle §9m]
- GetSecondsPassed (0x50f590) returns the float at game +0x2c, which all gameplay uses as the frame time; r39 found no
  writer in the frame function 0x41aaf0 or its callees. The frame time is capped at 0.2 s by `updateDeltaTime` 0x453630;
  its value in menus was settled by r22 (OPEN.md). [settled; r39_backlog U1, r52_anim §4]
- The sun's light direction (x, 75, -100): settled by r52_misc 13 (OPEN.md). [settled; r39_backlog U2]
- 0x514380 (37 KB) tests the source type (+0xa4: 1 spell, 2 enchant, 3 alchemy) and the spell type (+0x30: 0 spell, 5
  power) at 8 sites; abilities / diseases cast by script never time out and Reflect were settled by r58_open 3 and 5, the
  Power cooldown by r54 (OPEN.md). [settled; r39_backlog U3]
- Swim footstep ids and the water test in footsteps (0x529540; 0x46f4e0 ignores SNDG types 2 / 3): settled by r58_open
  27 (OPEN.md). [settled; r39_backlog U4, r39_backlog U10]
- The faction-rank term and the no-NPDT default in disposition: not re-read. [open (M / L); r39_backlog U5]
- Detail-map UV set, the root-node transform and the NiVertexColorProperty default: settled by r58_open 28-29 (OPEN.md).
  [settled; r39_backlog U6]
- Book text bytes 0x80-0xFF: a valid character is isalnum or (not < 0x20 as a signed char and not 0x7f); high bytes are
  negative, so they pass only if the CRT's isalnum accepts them (locale dependent, not testable statically).
  [open (unresolved); r39_backlog U7]
- RaiseRank / LowerRank: not saved (r52_followups 5). [settled; r39_backlog U9, r39_settle §9g]
- The script interpreter as r10 read it: 0x505770 (prelude and jump table 0x50d648, index = opcode - 0x1000; the case
  bodies have no Ghidra function), operand parser 0x500510, statement loop 0x5028a0, result-script runner 0x50e5a0.
  [settled; r10 §"intro"]
- Head tracking's range (0x46f910): `fMaxHeadTrackDistance` x the target's scale / the looker's, 3D, outdoors and in
  interiors that behave so; other interiors also x `fInteriorHeadTrackMult`; the nearest target wins. App (as of
  r58_open): right. [settled; r58_open §23]
- The sun glare's angle (0x452f30) is between the camera's full view direction (up and down included) and the line from
  the camera to the sun, not the heading alone. [settled; r58_open §23]

Sources: [r39_backlog](archive/r39_backlog.md), [r39_settle](archive/r39_settle.md), [r52_anim](archive/r52_anim.md), [r10](archive/r10.md), [r58_open](archive/r58_open.md)

- Shipped combat, fatigue, flee and crime settings, and the seconds from Equip Start to Equip Stop for each weapon group: [settled; [r85_data_rows](archive/r85_data_rows.md) §5, §7]
