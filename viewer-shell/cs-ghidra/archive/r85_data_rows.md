# r85: rows that needed the data files, the arms' lights, "Equip Stop" and an attack's victim faction (game, read 2026-12-29)

H = read in the code or in the file, M = inferred. Read only: nothing in the Ghidra project or in the app was changed, and nothing was run in the game or in Play.

Program: `/CS-Ghidra/Morrowind.Original.exe` (unpatched). App lines are those of commit 8a11440; `.js` files are in `viewer-shell/ui/src`.
Data: Static's install, read from disk with a small script: the three BSAs and the three masters as shipped (no mods). Wraithguard's MCP server has no
tool for a NIF's nodes and text keys, and its load order has 690 plugins over the masters, so it was asked only for the load order and the Swim sound generators.

## 1. An attack's victim faction

- H. All four makers of an attack or killing event fill it: a weapon's strike (0x5572ab), the knockdown and killing report 0x557840, a spell's hit 0x516d90 and an actor
  collision 0x573860. The strike's call was read in the instructions, the other three in the decompiled text.
- H. Only for a victim that is an NPC (mobile type 1): the call is slot +0x68 of the NPC instance at mobile +0x560. The instance's vtable is 0x749f68, so the slot is
  0x749fd0, `NPC::getFaction` 0x4daf40, which asks the base NPC. So it is the **victim's own faction**; none for a creature.
- H. `crimeWitnessed` 0x5315be: at the first witness with Alarm 100 or more, a victim faction the player has joined and is not expelled from expels the player
  (`setExpelled` 0x4ad2e0, the same function as PCExpell), before the bounty and also when a hidden werewolf gets no bounty.
- App: **missing**. `73_wg_scripts.js:2028-2033` raises the bounty only; nothing but the script function expels.

## 2. "Equip Stop"

H. The key name table 0x78abc8, action 2: kinds 3, 5, 6 and 7 (every weapon group, HandToHand and PickProbe) name "Equip Stop". So `updateBipedParts` 0x4e8b50 sets the three
sections to the weapon group at Equip Stop, weapon drawn. It does so for `Player1stPerson`, `PlayerSaveGame` and `player`, only while data handler byte +0xb375 or +0xb376 is set
(what those bytes are was not read).

## 3. The arms' lights

- H. The arms are lit as any reference is. `updateDynamicLightSource` 0x5616a0 treats the player's two bodies alike: for each it takes the lights off and puts on those of the
  cell's references that reach it (0x485e40), a carried light and a light effect included.
- H. It runs again when the player is more than 64 units from where it last ran, or when mobile flag bit 7 is clear.
- H. The shipped `.1st` skeletons hold no light.
- M. The arm camera has no light of its own: none was found, not every user of the camera was read.

## 4. X files

- H. They ship: 97 `.kf` in Morrowind.bsa, 31 in Tribunal.bsa, 34 in Bloodmoon.bsa, each with its X `.nif` and its source `.nif`. One X `.nif` has no `.kf`: `r\xundeadwolf_1.nif`.
  (`xyz_pole2.nif` only starts with an x.) There is no X file for `base_anim_female.1st.nif`.
- H. 0x47d0c0 has no test for an existing X file: called, it writes both again.
- H. In the shipped X `.nif` files the keyframe controllers are gone and **the other controllers stay** (morph, visibility, alpha, UV, particles). Two still hold a text key
  block (`xazura`, `xwingedtwilight`). So r26 and r44 were each half right.
- H. Roots: a count other than 1 (2 for the two `.1st` names it tests) only logs and shows an error; the loader goes on with the first root.

## 5. Text keys of the shipped skeletons

- H. **No skeleton of people has SwimAttack1**, nor does any beast's or the werewolf's. Only `horker`, `horker_larger` and `swimmer` (Bloodmoon) do. So in water people's legs do not copy a swing
  by that rule. App matches: `92_wg_combat.js:570` asks the model.
- H. Equip Start to Equip Stop in seconds (`xbase_anim.kf`; the `.1st` and the beasts' files agree): HandToHand, BowAndArrow, ThrowWeapon, WeaponOneHand and PickProbe 0.467; Crossbow 0.533;
  WeaponTwoHand and WeaponTwoWide 0.333; SpellCast 0.2.
- H. Knockout has Start, Loop Start, Loop Stop, Stop. Knockdown is 2.667 s.

## 6. Creatures with a `Bip01 Head`

H. Of the 89 models creatures use in the three masters, 56 have a node of exactly that name and 33 do not: among the latter wolves, bears, the alit, kwama workers and foragers, netches, cliff racers, shalks,
mudcrabs, scribs, dreughs, bonelords, slaughterfish, durzogs, fabricants, and centurion spheres and spiders. The frost giant's is named `Bip01 Head nolook`. With r83 §6: those never turn the head (M).

## 7. Shipped settings and records

- H. The masters' values: fAlarmRadius **2000**, fFatigueSpellBase, fFatigueSpellMult and fFatigueSpellCostMult **0** (casting costs no fatigue), fFatigueBase 1.25, fFatigueMult 0.5,
  fFatigueReturnBase 2.5, fFatigueReturnMult 0.02, fEndFatigueMult 0.04, fUnarmoredBase1 0.1, fUnarmoredBase2 0.065, iBlockMinChance 10, iBlockMaxChance 50, fHandToHandReach 1, fAIMagicSpellMult 3,
  fAIRangeMagicSpellMult 5, fAIRangeMeleeWeaponMult 5, fCombatDelayCreature and NPC 0.1, iMaxActivateDist 192, fAIFleeHealthMult 7, fAIFleeFleeMult 0.3,
  iAutoRepFacMod 2, iAutoRepLevMod 0.
- H. Crime: iCrimeAttack 40, iCrimeKilling 1000, iCrimePickPocket 25, iCrimeTresspass 5, fCrimeStealing 1, iCrimeThreshold 1000, iDispAttackMod -50, iDispKilling -50,
  fDispPickPocketMod -25, iDispTresspass -20, iFightAttack 100, iFightAttacking 50, iFightKilling 50, fSneakViewMult 1.5, fSneakNoViewMult 0.5.
- H. The generators with no creature: Swim Left names the sound `Swim Left`, Swim Right `Swim Right`.
- H. Summons 138 to 140 are `BM_wolf_grey_summon`, `BM_bear_black_summon` and `BM_wolf_bone_summon`. 141 and 142 have no effect record and their settings hold only their own names.

## Not settled

- WereWolfClawMult (a global) was not looked up. Data handler bytes +0xb375 and +0xb376.
- The rest of OPEN.md and TODO.md's guesses: the round stopped at the usage limit.

## Proposed names (`names.tsv` unchanged)

None.

## Recommended changes, ranked

1. H. A crime reported by a witness with Alarm 100 expels the player from the victim's faction when joined and not expelled, before the bounty and whether or not the werewolf form hides it
   (`73_wg_scripts.js:2028-2033`, inside the `crimeOnce` test; the event at `:1952` needs the NPC victim's faction for Attack and Killing; use `faction('pcexpell', ...)`).
2. M. `AI`'s fallback for fAlarmRadius is 4096 (`77_wg_ai.js:90`); the shipped value is 2000. It only matters with no setting in the load order. Low.
