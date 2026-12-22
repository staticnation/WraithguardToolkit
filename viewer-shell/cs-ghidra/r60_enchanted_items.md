# r60_enchanted_items: enchanted items in use, and elemental shields (2026-12-22)

Read in `/CS-Ghidra/Morrowind.Original.exe`, for Play. All **H** (read in the bytes) unless marked.

## 1. Using the readied item (`playerGameInputHandler` 0x568910, `MagicSourceInstance::process` 0x514380)

- Picking an item in the magic menu equips it first, unless it is a scroll (0x5e2060).
- Use with an item readied activates its enchantment at once (the cast animation starts with it), but not for one that
  casts on strike (cast type 1). One that casts when used (2) then joins the recharger; a cast-once one (0) is
  deselected and the magic hand put away.
- Cost (0x514ed7-0x514f3b): cast once, none; otherwise (110 - Enchant) x the enchantment's cost / 100, at least 1. The
  charge and the cost are each cut to a whole number and compared: short of it, the first effect's school failure sound
  and message GMST 0x5a7 (a spell short of magicka shows 0x5a6), and nothing happens.
- It never fails otherwise: a cast chance of 100, whatever the skill, with no magicka or fatigue taken. It ends the
  caster's Invisibility (sources 2 and 3), before the charge is looked at.
- Cast once: one is taken from the inventory (and unequipped) as it is used.
- Enchant is trained on a paid cast by the player only: use value 1 for cast when used, 3 for cast on strike, none for
  cast once.

## 2. Cast on strike (`game_combatHitRoll` 0x555290, `MobileProjectile::onActorCollision` 0x573860)

- As the hit roll succeeds, before any block: a readied weapon of type 0-8 whose enchantment casts on strike activates
  it, by the same cost, and joins the recharger. Any actor's, the player's or not.
- A bow or crossbow never does (type 9 and up). An arrow, bolt or thrown weapon that hits activates its **own** on-strike
  enchantment with a fresh item's full charge. One with any enchantment is never kept by whoever it hit.

## 3. Recharging (`rechargeMagicItems` 0x4107f0, `rechargerAddItem` 0x410790)

- Each used item gains GMST 0x43c (`fMagicItemRechargePerSecond`) a second, real time, up to its best, then leaves the list.
- An hour's rest or wait gives it 3600 / timescale seconds' worth (`game_restOneHour`, 0x6352a6). `r58_open.md` 14 has
  the exe's own rate (0.00277777) and which items join the list.

## 4. Worn constant effects and Enchant (`applyEquippedConstantEffectEnchs` 0x52cf40)

- Its one caller is `startCombat` (0x530656). There the player's branch is passed over unless the player's flags
  (+0x10) hold bit 15, which is set for the player only when knocked out by lost fatigue (0x527785,
  0x567ee0) and under a Command effect (0x46504f); `simulate` clears it (0x568004). So the player's worn constant items
  train Enchant only when a fight starts while the player lies knocked out or is commanded: in ordinary play, never.
  Play does not model it.

## 5. Elemental shields (0x555620-0x55578e, `fireShield` 0x45f310, `frostShield` 0x45f390, `lightningShield` 0x45f410)

- Fire, Lightning and Frost Shield (4, 5, 6) add their magnitude to the bearer's Fire, Shock and Frost resistance.
- Whenever a hit roll on the bearer succeeds, melee or projectile, before any block, each such effect on it burns the
  attacker: `fElementalShieldMult` x magnitude x (1 - r / 100), with r at most 100: the attacker's resistance to that
  element + max(0, save - rand x 100 / 32767), save = the share of its fatigue left x 1.25 x (Destruction + 0.2 Willpower
  + 0.1 Luck).
- The difficulty applies when it is the player who is burned; an NPC burned by the player's shield takes it unscaled.
