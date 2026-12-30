# r86: what r74 left open: script animations against the AI, active actors, Detect, GetDetected, deleted heads (game, read 2026-12-29)

H = read in the code, M = inferred. Read only: nothing in the Ghidra project or in the app was changed, and nothing was run in the game or in Play.

Program: `/CS-Ghidra/Morrowind.Original.exe` (unpatched). App lines are those of commit f41fb39; `.js` files are in `viewer-shell/ui/src`.

## 1. A script's animation shuts the AI's out

- H. PlayGroup (0x507166) and LoopGroup (0x5071bf) first set **mobile flag bit 28** (0x50f840) on an actor: on for any group but the first (group 0, `Idle`), off for `Idle`.
  They do so for every flag, a queued request (flag 0) too, and before the request is made, so also when the model lacks the group or its kind ignores the flag.
- H. While the bit is set `ActorAnimController::update` 0x53e070 does **nothing at all**: not the choice of the idle or walk (0x53f2d0), not the attack, cast and draw states, not the
  stored requests (0x540a90), and not the movement step (0x53e270). So the AI never replaces the script's group.
- H. The group itself is advanced elsewhere: `animIdleUpdate` 0x4e6e20, run on every reference of the loaded cells by `updateAllIdles` (the function holding 0x48af25; the 3 x 3, or the room), skips an actor unless bit 28 is set.
- H. The bit is cleared in two places only: PlayGroup / LoopGroup of `Idle`, and 0x46e4cb, when a loop counter that is not -1 is counted down to 0 at a Loop Stop. A once-only group that ends, or
  PlayGroup's endless loop, clears nothing: the actor stays held until the script asks for `Idle`. (Clears were searched as AND with the mask, whole and by byte, and as a pushed mask.)
- H. It is saved: ACDT flag 0x4000 (written 0x5200ea, read 0x52145d).
- M. A held actor does not walk or turn: 0x53e270 is what gives it its new velocity. Whether the last velocity goes on for a moment was not read.
- M. A held actor that is killed gets no death group, since 0x540a90 is what plays it. `simulate` 0x524070 picks one and sets the state to dying, and nothing found there clears the bit. Worth a look in the game.
- The player's update (0x5439c0) goes through the same test.
- App: `77_wg_ai.js:1342` `scripted` holds back the AI's groups only while the script's group is still playing, and the actor still walks.

## 2. What makes an actor active (bit 2)

- H. `enterLeaveSimulationByDistance` 0x55ffc0. The player is always active. Another actor is active when both hold: with the player indoors, its cell is the player's; and its distance
  from the player (3D) is at most **max(4912, the view distance)**. Beyond, or in another interior, it is not. The same number both ways, no margin.
- H. A disabled actor that is active keeps the bit when out of range; the tests on the bit look at "disabled" beside it.
- H. It is asked again: for every planner's actor when the player has moved over 64 units from the last time (0x5616a0), on a cell change, on SetPosition and at the start; for one actor when a
  script moves or enables it (0x50edd0, 0x5090d1, 0x509eff), and each frame in its own `simulate` when mobile flag bit 3 is set (what sets bit 3 was not read).
- H. Leaving (0x524960 with 0) retires its magic, deletes its animation controller, removes its AI packages (not for an instance whose own test says keep), ends any fight and sheathes. Entering makes
  the controller and the packages anew and starts its abilities. A dead actor never enters: it is posed at the end of its death group.
- App: `73_wg_scripts.js:1970` `cellHere` has the cell half of the test and no distance.

## 3. Which cells and what Detect marks

- H. `ui_MenuMap_markClassOnNode` 0x5ecac0: outdoors **all nine cells** of the 3 x 3; indoors the player's cell. In each, the actors' list, and for keys and enchantments also the persistent and the
  temporary lists. Both the map window and the HUD's map are marked.
- H. Never a disabled or deleted reference. An animal mark needs an NPC or creature (0x463a55, 0x463a6e) whose state is not Dead; one still falling is marked. Keys and enchantments: the
  thing itself, or an actor's (living or dead) or a container's inventory flags.
- H. Marks are renewed every fMagicDetectRefreshRate seconds and when the effect ends.
- App: `95_wg_play_map.js:318` `detect` agrees: loaded cells, the range, dead ones not marked as animals but searched for keys.

## 4. Which actors GetDetected asks

- H. `detectPresence` 0x570a60 walks the process manager's whole planner list and keeps those that are active (section 2) and not disabled, not the subject, not on its friendly list, not creatures, and, with the
  player indoors, in the subject's cell. The subject itself must be active, enabled, not a creature, and not dead or dying. The other two crime searches (r74 §3.5) use the same active test.
- H. Both cells come from the actors' own present cell, so an actor a script moved counts where it now is.
- So outdoors the observers are those within max(4912, view distance) **of the player**, then in sight of the subject.
- App: `73_wg_scripts.js:864` stops at 2000 units, answers for a creature or dead subject, and gives the player no sneak roll.

## 5. Deleted heads and hair

- H. A later plugin's deleted record only sets the deleted bit on the record already loaded (0x4c0d34); its fields are **not** copied, so the head keeps its race, sex and part. Its place in the list stays.
- H. Nothing after the load (0x4bb65d's function) takes deleted records out of the object list, and the menu (0x60aeb0) tests playable, race, sex, skin and part, not deleted.
- So a deleted head or hair **is still offered**. One whose only record is the deleted stub has no race and never matches.
- App: `playdata.rs:377` drops a deleted record. Change for heads only; the other tables were not read for this.

## Left open

- What sets mobile flag bit 3; a held actor's last velocity; its death (above).

## Recommended code changes, ranked

1. H: hold an actor from PlayGroup / LoopGroup of anything but Idle until PlayGroup Idle, or a LoopGroup count run out: no AI group, no walk (`77_wg_ai.js:1342` `scripted`, `:1360`, `:1542`; set in `73_wg_scripts.js:1205`). The stop of the walk is M.
2. H: "active" also needs a distance of at most max(4912, `viewDistance()`) from the player (`73_wg_scripts.js:1970` `cellHere`; Detect must not take it: `95_wg_play_map.js:325`).
3. H: GetDetected: no 2000 limit (sight already ends at the view distance), 0 for a creature, dead or disabled subject, the sneak roll for the player (`73_wg_scripts.js:864-873`).
4. H: keep a deleted head or hair with its earlier fields and place (`viewcore/src/playdata.rs:377-390`).
