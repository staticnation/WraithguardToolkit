# r124: spells recast too soon, bare skin, and small open lines

Game addresses are in the unpatched Morrowind.Original.exe unless the Code Patch is named. H = read in the code or the data files, M = inferred. The game and Play were not run.

## 1. An attack spell its target already has is not cast again (0x538b80, 0x52d0e0)

- H. When an actor weighs its attack spells, the "already in force" test is made on its target (the call at 0x538c9d gets the target read from the actor's +0xec), not on itself. Any running effect of that spell on the target counts, whoever cast it. Such a spell is left out until the last of it is over.
- H. The other two callers, the heal and buff search 0x537d40 (0x537dd6) and the cure search 0x537e50 (0x537f21), test the actor itself.
- Wraithguard: `spellPick` (`92_wg_combat.js:868`, the test at `:875`) looks at the caster's own `_inForce`, and `castLands` (`:1525`) fills that only for spells with a Self effect. So a Touch or Target spell is never held back, and a caster repeats a long Weakness, Burden or Poison on a target that still has it. The game would go to its next best spell or its weapon.
- H (data). In the three masters 230 attack spells reach another actor and last 5 seconds or more; 418 NPCs and creatures list at least one (Dire Weakness to Magicka, Crushing Burden, Poisonbloom).
- Recommendation: test the target's running effects by spell id. `A.on` (`73_wg_scripts.js:792`, `inForceAdd`) already keeps them per actor.
- Not checked: how `A.on` behaves when a spell is resisted, reflected or dispelled.

## 2. No armor worn (0x54d820, 0x54d3b0)

- H. With nothing in any armor slot a blow does its full damage: no Unarmored, no Shield effect, no floor of 1 (the jump at 0x54d87d). The player still trains Unarmored (0x54db3a). This was M-H.
- H. The rating itself is not 0 then. 0x54d3b0 gives bare skin its share in every slot, plus the Shield effect. Its other readers are the AI's weapon score (0x5375a0) and the Armor number of the inventory (0x5cadd0, 0x5cdc30).
- Wraithguard: `armorRating` (`92_wg_combat.js:97`) serves all of these and answers the Shield effect alone when nothing is worn. So:
  - a Shield effect softens blows on someone unarmored (`:223`, `:1421`); in the game it does not;
  - the inventory shows Armor 0 (`95_wg_play_menus.js:915`); the game shows Unarmored x Unarmored x 0.0065, 65 at 100;
  - an unarmored NPC's weapon score lacks that number (fAIMeleeArmorMult is 1), so it casts or flees sooner (`:791`, `:859`).
- Recommendation: let `armorRating` return the full rating always, and skip the reduction where no piece is worn.

## 3. Script Cast (0x52f830, 0x541c30, 0x514380)

- H. The spell is made as the cast animation starts and waits. It goes off when the animation reaches its release key, which moves the actor from casting (0xa) to follow-through (0xb). A caster dead or dying before that ends it unseen. Play has no such delay (noted before).

## 4. Activation (0x4e9610)

- H. The OnActivate bit is set by the activation routine itself, for any activator: the player, an actor's AI, one walking into it, another script. It happens when event bit 1 is off, which is what an earlier OnActivate leaves behind; the activator is kept beside it. With bit 1 on, the object acts as usual and no bit is set.
- H. A dead, dying or paralyzed activator does nothing.

## 5. Saves and switches

- H. DisableTeleporting and DisableLevitation go into the save (`PCDT` `PNAM`, bits 0x40000 and 0x80000), come back on load, and are cleared by the reset before a load or a new game (0x40e8a0).
- H (data). A read skill book stays read: a real save holds its `BOOK` record with skill -1. Level progress is one byte there.
- H. SetScale and ModScale are not limited. The setter (0x4f0ea0) can hold a scale to 0.5 to 2.0, but only when its second argument is on, and the script passes 0.

## 6. Values from Morrowind.esm

- H. fFatigueSpellBase and fFatigueSpellMult are 0: casting costs no fatigue. fAIFleeHealthMult 7, fAIFleeFleeMult 0.3, fUnarmoredBase1 0.1, fUnarmoredBase2 0.065, fHandToHandReach 1, iGreetDuration 4. The default swim generators name `Swim Left` and `Swim Right`.

## 7. Small ones

- H. The Harmful byte of a running effect is flag 0x10 of the effect table, its summon byte 0x8000 (0x516d90, 0x454a60).
- H. Constant effects are looked up by the item's own data, so an item never put on has none to remove (0x454df0).
- H. 0x5f73d0 shows the enemy health bar.
- H. Random's `rand` is imported from MSVCRT, whose range is 0 to 32767.

## 8. The Code Patch's console and water

- H. ToggleWater hides the water object by its own hidden bit and flips a byte of the water, not through the show and hide call. The debug toggle it replaces is ToggleCollisionGrid ("Collision Grid"), not the boxes.
- H. Fix 83: GetWaterLevel in an interior without water gives about -3.4e38 in place of the stored height; elsewhere nothing changes.

## Ranked

1. **H** `92_wg_combat.js:875` attack spells are tested on the caster, so a fighter recasts what its target already has.
2. **H** `92_wg_combat.js:97`, `95_wg_play_menus.js:915` bare skin rates 0 in the inventory and in the AI's choice.
3. **H**, low: `92_wg_combat.js:223`, `:1421` a Shield effect should not protect someone wearing no armor.
