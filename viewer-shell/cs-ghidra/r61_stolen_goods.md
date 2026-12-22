# r61_stolen_goods: whose a stolen thing is, and what comes of it (2026-12-22)

Read in `/CS-Ghidra/Morrowind.Original.exe`, for Play. All **H** (read in the bytes) unless marked.

## 1. The mark

- Every kind of item has its own list of owners it was stolen from, on the **base record**, not on the copy
  (`crimeAddStolenFlag` 0x4efee0, `crimeCheckStolenFlag` 0x4efeb0, `removeStolenFlag` 0x4eff10). So one stolen cup makes
  every such cup the player has or finds a stolen one to that owner. A save keeps them as `STLN` (item; `ONAM` an NPC,
  `FNAM` a faction).
- An owner is an NPC or a faction, each once. Gold is never marked (0x49a7d0).
- Marked as it is taken: from the world (`checkTheft` 0x52c010) and from another's container, or a pickpocket's victim,
  a stack at a time (`ui_MenuContents_pickStack`, 0x5b55ca, 0x5b5bd6); not from a container whose NPC owner is dead.

## 2. The crime

- From the world: one theft of the thing's value at once.
- From a container: value x count is added up while the menu is open and reported once as it closes
  (`game_checkForTheftWitnesses` 0x5b7c50; its callers are the menu's ways of closing). Putting a thing back takes nothing
  off the sum: the only writes to it add.

## 3. Offered to its owner (`ui_MenuBarter_checkOffersForStolenGoods` 0x5a6a60, called first by `ui_onBarter`)

- An NPC merchant only. The first offered thing marked as stolen from that NPC or from its faction: the stack goes to the
  merchant for nothing, `sNotifyMessage49` names it, a theft of its value is reported with the merchant at the center of
  the alarm (0x5a67d0: everyone within `fAlarmRadius` of the merchant but the merchant itself, no sneaking or sight asked)
  and the barter menu closes. The gold and the haggling are not reached. Any other merchant buys it as anything else.
- The merchant remembers whom it was stolen from; `PayFine` or `PayFineThief` said to it then ends that owner's marks on
  every kind of item.
- The enchanting service makes the same test of the item and the soul gem (0x5c6ca0, 0x5c7020).

## 4. Confiscation (`crimePayFine` 0x56ae70, `crimePrisonTime` 0x56a620)

- `PayFine` and a jail sentence, not `PayFineThief`: every carried item whose kind has any owner on its list is
  unequipped and moved, the whole stack, into the `stolen_goods` container of the cell the nearest `PrisonMarker` leads
  to; that chest is locked at 50. No chest, nothing is taken. The marks stay on.

## 5. Locks on scripted things (`Reference::activate` 0x4e9610)

- The script is told first; when its `Activate` runs the default action, the lock, key and trap are tested then as for any
  other. A locked container sounds `LockedChest`, a door `LockedDoor`.
