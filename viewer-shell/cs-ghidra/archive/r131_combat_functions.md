# r131: how a fighter moves, and when it drops its spell

Game addresses are in the unpatched Morrowind.Original.exe. H = read in the code (the argument order checked in the assembly), M = inferred. Nothing was run. App lines are in `viewer-shell/ui/src/92_wg_combat.js`.

## 1. An archer or caster backs away from whoever can reach it (0x549a40)

- H. The move of the bow and Target-spell modes: out of its own reach it approaches. In reach, and not under water, it asks the attack reach R **of its target** (0x549ad1: the object is the target, not itself), x fCombatDistance when under 128.
  - R of 1000 or more (a target with a bow, or on a Target spell): it stands.
  - R under 1000 and the target nearer than R: it runs backward (flags 0x202). The 0.8 x R test after it can never add anything.
  - It has been stopped by something, or is held by its path (+0x24, +0x226): it stands, and does not back off again until it next chooses or loses sight.
- So against someone with a sword (reach 1: 128 units, bodies taken off) every archer and mage steps back as soon as they come within the blade's reach. Against fists 0.7 x 128.
- The notes had it as the shooter's own R (r39_ranged §1, r39_spells §1.5: "with ammo speed >= 1 an NPC archer never backs off"). That was wrong.
- Wraithguard `:722`: backs off only when its own R is under 1000 and the target within half of it, so never with common arrows.
- Recommendation: `const F=this.reachFor(fa)`; back off when `F<1000 && d3-2*this.BODY<F`, running, facing the target; a flag on `_cb` when the way back is blocked, cleared in `decide` and when sight is lost.

## 2. The sidestep asks the target's reach too (0x549b80)

- H. The in-reach test before the sidestep's roll is called with the target first (0x549bac): can **it** reach me. The fighter's own reach plays no part, and it is asked also while it is still coming closer.
- So a swordsman running at an archer weaves from 1000 units on; an archer facing a swordsman far away stands still.
- H. The rest is as the app has it: the roll at most 20 ends it, 97 and 98 one way, 99 the other, kept otherwise; a creature that is not Biped never does. A Biped creature does; the app leaves all creatures out.
- Wraithguard `strafe`: called only in the fighter's own reach.
- Recommendation: call it in every step with sight, with the target's reach as the test.

## 3. It keeps running until the bodies are 64 apart (0x549940)

- H. In reach, a fighter that was moving forward in the last frame and is more than 64 units off (the 3D distance, bodies taken off) goes on forward at a run. At 64 or less it stops. One that was standing stays.
- H. Out of reach: more than the session's combat distance away across the ground it runs; at that or less it walks, slowed by `slowMovementNearTarget`; but one already running keeps running.
- Wraithguard: `:715` runs or walks by the distance alone, so it falls into a walk for the last stretch, and stops as soon as it is in reach.
- Recommendation: run on while `A._running`; end the approach at 64 instead of at reach.

## 4. A Target spell is dropped while a summon is out, or the target is deep (0x539410)

- H. Before each step the mode is checked. Mode 5 (a Target spell) and mode 6 (a summon) become undecided when an effect of the actor is a summon. Mode 5 also when the **target** (not the caster) is under water by its swim height and 64 more (0x42800000 is 64; the notes had 50, and the caster).
- H. Undecided means the whole choice is made again at once, in the same step (0x559120): potions, the 33 % roll for a heal or a buff, then the attack spell. So a caster with its summon beside it chooses again in every frame, and the roll soon finds any heal or buff there is reason for; without one the Target spell comes back each time.
- H. A summon is cast once: mode 6 ends when the creature is there.
- Wraithguard: `castStart` (`:1482`) and the pulse are the only ends of a mode, so the choice is made once in 3 seconds.
- Recommendation: at the head of `step`: `if((st.mode==='spell' && target range || st.reach===1024) && a summon is out) st.mode=null`, the same for a target that deep.

## 5. What agrees

H: the spell searches (0x537d40, 0x537e50: `findSpell`, a tie to the later), the harmful effects' 26 and 25 % rule (0x538750, `hurts`), the Bound list without 126 (0x538620), the potions by mode with the Levitate twin (0x538850, `situationalWant`), the dead searches for summon potions and damaged stats (0x538540, 0x538700), the cast cadence (0x54a500, 0x54a670).

## Ranked

1. **H** `92_wg_combat.js:722` archers and casters do not back away from a foe who can hit them.
2. **H** `92_wg_combat.js:1131` `strafe`: the test is the target's reach, and it holds during the approach.
3. **H** `92_wg_combat.js:715` the approach ends at reach instead of 64, and drops to a walk.
4. **H** `92_wg_combat.js:698` `step`: a Target spell is not chosen again while a summon is out or the target is deep.
