# r117: open rows in crime, combat, magic, animation and sound (game, read 2026-12-30)

H = read in the code, M = inferred. Read only: nothing in the Ghidra project or in the app was changed, and nothing was run in the game or in Play.

Program: `/CS-Ghidra/Morrowind.Original.exe` (unpatched). "Seen" is from the three saves in `D:\Morrowind\Saves`: they back the layout, not the unpatched rules.

## 1. Who reads the sneak roll's two bits (0x56f8b0, 0x568378, 0x51ffc0, 0x5213c0)

- H. Bits 29 and 30 are one number: 0 not looked, 1 looked and did not notice, 2 noticed. A search of the whole code for shifts by 29 and 30 gives two readers in the game's own code: the sneak icon's count and the save.
- H. The icon, each frame while the player sneaks: every active, enabled actor outside the player's friends counts. **One with 2 hides the icon and sets the timer back to 0, at any distance.** One with 1 is counted only within fSneakUseDist. The timer passing fSneakUseDelay with a count above 0 exercises Sneak.
- H. The number is set by the actor's own scan, about once a second, for a player within 2000 units (crime_and_stealth.md 11.2).
- App: `sneakHidden` (`95_wg_play.js:962`) asks only actors within 500. Someone who sees the player from 500 to 2000 units leaves the icon up and lets Sneak be exercised.
- H. In a save the number is in ACDT's flags at +12: 0x200 for 0, 0x1000 for 2, neither for 1. The load turns it back. So 0x200 means "has not looked", not "at rest". App writes 0x200 for the player (`save_ess_write.rs:450`): right.
- H. The rest of those flags, as mobile flag bits: 0x1 bit 11, 0x4 bit 12, 0x8 bit 13, 0x10 bit 14, 0x20 bit 15, 0x40 bit 16, 0x100 bit 17, 0x400 bit 18, 0x2000 bit 20, 0x4000 bit 28, 0x8000 bit 10. 0x800 (bit 19) is written and never read back.

## 2. The death's animation group in a save (0x53f120)

- H. **Corrects r73 §5**: Death1 to Death5 are **0x1b to 0x1f**, not 0x13 to 0x17 (those are Hit1 to Hit5). DeathKnockDown 0x20, DeathKnockOut 0x21, SwimDeath 0x24 to 0x26, SwimDeathKnockDown 0x27, SwimDeathKnockOut 0x28. The number goes to the actor's +0xe2, which is ACSC's +22.
- Seen: all 180 bodies in state 0x13 (dead) have 0x1b to 0x20.
- H. A swimming death the model lacks becomes SwimDeath, and anything it still lacks Death1.
- App: writes no ACSC yet, so nothing is wrong today.

## 3. Lockpicks and probes and the off hand (0x5cd560, 0x52d5b0, 0x4a5f60)

- H. Neither the paper doll nor the drawn stance asks what the readied thing is. Both read a weapon's type byte at +0x5c. In a lockpick or probe that is **the 25th character of its name** (32 bytes from +0x44, zeroed when made).
- H. A name of up to 24 characters gives 0, the type of a short blade: the shield or light stays. "Secret Master's Lockpick" is exactly 24.
- H. A longer name gives a letter, and the table's bytes there are no one-handed group: the shield comes off. An accident of the game.
- App: `dollPath` (`95_wg_play_menus.js:812`) keeps the off hand for both: right for names up to 24.

## 4. The prison marker and its chest (0x48ee30, 0x4dbbc0)

- H. Only the one marker that the search finds is asked (magic.md 10.2: not by plain distance). With no destination the search **ends**: no marker and no chest, so nothing is taken.
- H. The chest is the first reference in the persistent, then the temporary list whose object (or whose clone's original) is `stolen_goods`, and whose deleted flag is clear. **A disabled chest counts**; one that a script has marked deleted does not.
- App: the first two match (`viewcore/src/usage.rs:126`). It reads the plugins' `deleted`, not a chest deleted by a script in play.

## 5. A model that does not load (0x4f1380)

- H. The plain objects' loader answers false when there is no node, as the animated ones do (0x4f0400). 0x57b880 lays out a node a window element already has: it loads no file.

## 6. Rows that reading cannot settle

These need a run of the game or of Play:

- the NPCs held up on stairs (r71 §5);
- how the endings of a flight combine (r42 §2.4). H, read again at 0x539410: Flee above 0 keeps the flight until the next decision, and Flee 0 drops it as soon as the target may be attacked;
- how often the mode buffs fire (r40 §2.4);
- sound past its maximum distance on each card (r113 §2).

## Ranked code changes

1. **H** `ui/src/95_wg_play.js:962` `sneakHidden`: an actor that notices within 2000 hides the icon and restarts the timer; only the unnoticing ones are held to fSneakUseDist.
2. **H** `viewcore/src/usage.rs:126` `prison_chest`: leave out a chest a script has deleted in play.
3. **H** `toolscore/src/save_ess_write.rs`, when ACSC is written for the dead: the groups 0x1b to 0x21 and 0x24 to 0x28.
4. **M** `ui/src/95_wg_play_menus.js:812` `dollPath`: drop its TODO(r77 guess); it is right.
