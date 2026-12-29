# r83: services, crime lists and head tracking (game, read 2026-12-29)

Rows of OPEN.md left after r81, outside r76's topics. H = read in the code, M = inferred. Read only: nothing in the Ghidra project or in the app
was changed, and nothing was run in the game or in Play.

Program: `/CS-Ghidra/Morrowind.Original.exe` (unpatched). App lines are those of commit 1cae805; `.js` files are in `viewer-shell/ui/src`.

## 1. Disposition after an offer

H. `ui_onBarter` 0x5a6f90 adds iBarterSuccessDisposition or iBarterFailDisposition to the window's temporary change (0x5c08e0) and to the NPC (0x54dc90); a creature's disposition is not
touched. `ui_MenuDialog_goodbye` 0x5bf7c0 writes back the disposition stored at the start and adds only the permanent change, which an offer never adds to. So it is temporary.
App matches (`95_wg_play_services.js:439`, `:95`).

## 2. Service Refusal

H. Seven buttons ask for entry 7 of the persuasion table: Barter 0x5bf008, Repair 0x5bf168, Spells 0x5bf248, Training 0x5bf328, Travel 0x5bf428, Spellmaking 0x5bf508 and
Enchanting 0x5bf618. Persuasion 0x5bef00 does not. App matches (`95_wg_play_services.js` `show`).

## 3. The world controller's list +0x33c

H. Every actor's mobile adds itself in its constructor (0x51f8df), and the destructor reads the same list (0x51f99d). So it holds every actor that has a mobile, the player included, with
no test of distance. Travel (0x6197e7), jail (0x56a74b), rest (0x63513a) and `stopCombatAfterArrest` (0x531bce) all walk it. M that the destructor's read is the removal.

## 4. Who can notice an attack

H. `detectAttack` 0x570c60 walks the process manager's planner list. An actor counts when its flag bit 2 is set, its reference is not disabled, it is not on the attacker's side, and,
with an interior loaded, it is in the attacker's cell. Then fAlarmRadius, line of sight and the sneak roll. Its callers are a spell's hit, a weapon's strike, the knockdown report and an actor collision.

## 5. Skill use

H. The amount comes from the skill's record: Security's second value (record 0x12, +0x20) for a pick or probe (0x4eb36e), an armor skill's first (+0x1c) for a hit (0x54db41), Mercantile's first times the haggle's percent for an
offer (0x5a6759). The other callers were not each read. App matches for Mercantile.

## 6. Head tracking and creatures

- H. The animation data looks for a node named `Bip01 Head` in any actor's model (`addData` 0x46b9ac), with no test for NPC or creature.
- H. The caller (0x56f4d0) tests only for animation data and the state of both sides.
- M. So a creature turns its head when its skeleton has a node of that name, and otherwise not.

## 7. The flag that forces animation rate 1.0

H for the test (0x540e9d, settings +0x24 bit 0x10000). No instruction was found that sets that bit by itself, so it is likely always off. M.

## Not settled

- The victim's faction in an Attack event: the event's field is read in `crimeWitnessed` 0x530fb0, but not the code that fills it.
- "Equip Stop" for the first-person weapon group (r62 §5): not reached.

## Proposed names (`names.tsv` unchanged)

None.

## Recommended changes, ranked

None. Sections 1, 2 and 5 (Mercantile) match the app; the others confirm the notes.
