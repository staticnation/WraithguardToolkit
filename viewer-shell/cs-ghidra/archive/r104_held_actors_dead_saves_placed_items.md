# r104: a script-held actor's walk and death, the dead in a save, a placed item's own data, the breath label (game, read 2026-12-30)

H = read in the code, M = inferred. Read only: nothing in the Ghidra project or in the app was changed, and nothing was run in the game or in Play.

Program: `/CS-Ghidra/Morrowind.Original.exe` (unpatched). App lines are those of commit e614d42; `.js` files are in `viewer-shell/ui/src`.
Questions: what r74 and r86 left open, OPEN.md r73_reading_list §5 and r74_todo_guesses §6.5. Of r74's own "Left open" list, five were already settled (r86 §1 to §5, r91 §3, §5, r93 §3); the sixth is §3 here.

## 1. An actor held by a script's PlayGroup (mobile flag bit 28)

- H. **It stops walking in the next frame.** `MobManager::processMobs` 0x563870 ends each frame with `ProcessManager::resetMovement` 0x56f9e0, which sets the instant velocity of the player and of every active, enabled actor to zero
  (0x564f70). The walk is added to it anew each frame by `movementPhysics` 0x53e270 alone, and a held actor does not get there (0x53e070). The constant velocity (a jump, a fall) is another field and goes on. Settles r86 §1 and r88 §2.
- M. 0x564f70 passes over an actor with mobile flag bit 9 set; what that bit is was not read.
- H. **Killed while held, it does not finish dying.** `simulate` 0x524070 picks its death group and sets the state to dying (18), with the voice line and the essential message. Only 0x540a90 turns dying into dead (19), when the group
  has ended, and it is not run for a held actor. `onDeath` 0x523aa0 is called when the state is dead (0x523961). So until the script lets go there is no kill counted, no OnDeath, no OnMurder, no hour of death and no end of its fight by death.
- H. Let go (PlayGroup `Idle`, or a LoopGroup count run out), it plays its death group and all of that follows.
- App: `77_wg_ai.js:1347` `scripted` holds back the AI's groups only, while the group plays; the actor walks on (`73_wg_scripts.js`, the actors' step).

## 2. A dead actor in a save with health 0 and no ACSC

- H. **It dies again.** ACDT (read in 0x4de380, applied by `restoreLoadDataACDT` 0x5213c0) makes a new actor and gives it its numbers; no test of health 0 is made there. The action state is ACSC's alone; without it it stays as made, idle (0x52e7a0).
  Being not dead, the actor enters the simulation when near (0x524960), and its first `simulate` finds health under 1: a new death group, the voice line, then `onDeath` once more, with the kill counted a second time, OnDeath set and the hour
  of death written anew.
- H. With ACSC's state 19 it never enters: it is posed at the end of the group ACSC names (0x524960).
- So an export that writes the dead must write ACSC. App writes no other actors yet (`toolscore/src/save_ess_write.rs:12-15`).

## 3. A placed item's own data (`loadReference` 0x4de380)

- H. A reference's condition, uses or light time is **INTV**, its charge **XCHG**, its soul **XSOL**, its count **NAM9**. Each makes the copy's data when there is none and is stored there. So they do reach the copy (r74's last open question).
- H. **XHLT is not a reference's tag.** The only readers are the three inventory loaders (0x49de49, 0x4a4dc9, 0x4d8c42), the only writer 0x499b39. By r44_cells §2.1 a tag the reference loader does not know is a hard error.
- H. XSOL is kept only when the creature's record has a soul over 0, and is no clone; else "Invalid trapped soul".
- App: a placed item is taken as new. `95_wg_play_menus.js:1104-1120` `take` gives a copy's data only for things Play itself put down (`lay.data`). The fields are read already (`viewcore/src/inspect.rs:102-105`) and reach the page
  through `WgPlayFight.refData` (`95_wg_play_fight.js:670`), which `take` uses for the owner only.

## 4. The breath window's label, and a bar in the HUD (0x588be0, 0x5f3180)

- H. The label is made by the plain label maker, not black: the color every plain label of the game has (property 0x80d1, the first of the settings' font colors). M that this one is `color_normal`. App matches (`95_wg_play.js:1911`).
- H. The HUD builds six fill bars: the target's health, health, magicka, fatigue, and one each in the weapon's and the magic's box. **None is for breath.** Settles r74 §6.5's last question.

## The ledger

`PARITY_LEDGER.tsv` now has a row for every game function in `names.tsv`. A row has a status only where a note says so and the app's lines were looked at on 2026-12-30; all others are unread. `wg_location` on an unread row is only a line
of the app that cites the address. Rows another round wrote are kept as they were. Functions that notes have read but `names.tsv` lacks have no row from this round.

## Not settled

- Mobile flag bit 9 (0x564f70). The numbers of the death groups past Death5.

## Proposed names (`names.tsv` unchanged)

None; the names used are the project's.

## Recommended changes, ranked

1. H. A placed item keeps its own condition, charge and soul when taken (`95_wg_play_menus.js:1104-1120`: build the copy's data from `refData` when `lay` has none).
2. H. A held actor does not walk (`77_wg_ai.js:1347` `scripted`; the actors' step in `73_wg_scripts.js`). r86's change 1, whose stop of the walk was M.
3. H. A held actor that is killed finishes dying, and counts as killed, only when the script lets go. Low.
4. H, for later: an export that writes dead actors writes ACSC with state 19 (`toolscore/src/save_ess_write.rs`), or each dies and is counted again.

No change needed: the breath label's color.
