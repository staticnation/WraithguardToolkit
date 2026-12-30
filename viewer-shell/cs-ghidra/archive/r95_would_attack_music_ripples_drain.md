# r95: who refuses to talk, the music pick, snow ripples, stats below 0 (game, read 2026-12-29)

H = read in the code, M = inferred. Read only: nothing in the Ghidra project or in the app was changed, and nothing was run in the game or in Play.

Program: `/CS-Ghidra/Morrowind.Original.exe` (unpatched). App lines are those of the working tree on 2026-12-29 (commit f41fb39 with patches 115 to 118).

## 1. sActorInCombat (0x4e9610, 0x530a20)

- H. A living NPC refuses when it is in combat and not knocked out, or when its fight score against the player is not 0.
- H. The score asks nothing about **fleeing, line of sight or sneaking**. It is 0 for a player who is invisible or at Chameleon 75 or more, and for one in the NPC's own ally group; 100 when the player is
  on its enemy list or an ally of it fights the player; otherwise Fight, distance and disposition, counted only from 100 up.
- H. So a **knocked-out NPC that fights the player still refuses**; one knocked out in a fight with somebody else does not. App matches (`fighting`).
- H. A living creature is never asked for a score. In combat (behavior 3, 0x4e9ccf) it gives this message too, knocked out or not; otherwise it greets. [corrected; r90_magic_and_player §3]

## 2. The music pick (0x410ea0)

- H. `rand() % the number of tracks`, then that file in the folder's own order. The track just played is not left out. App matches; the unevenness of the remainder is far too small to hear.

## 3. Snow ripples (0x4525d0, 0x51c1e0)

- H. A flake under the water makes Ripples Per Flake rings each frame, each at **a random place within Snow Ripple Radius of the flake** (both axes on their own, so a square), and only where the land is at 0 or below.
- H. There is **no test of the distance to the eye**. The app takes the radius as one.
- H. With the pixel shader water a ring is a stamp in the water's ripple field, with no cap, and Snow Ripple Scale and Speed are not used. The app's way of drawing them is the game's.
- H. Without it they are sprites from a pool of MaxNumberRipples (75 in the shipped Morrowind.ini). A new ring within 10 units of a young one is skipped; with the pool full the oldest is used again.
- The Code Patch was not compared.

## 4. Stats below 0 (0x519110, 0x519850, 0x401150)

- H. The floor at 0 is asked for by every effect without the AppliedOnce flag. So Damage Fatigue stops at 0 and Drain Fatigue does not, through one handler. App matches.
- H. Damage on a value already below 0 leaves it where it is. A gain adds what it adds, and is not lifted to 0. App matches.
- H. Restore stops at the base value; a value already above it stays.
- H. The attribute rows and the health, magicka and fatigue bars are given the value as it is read: 0 for a negative one, except fatigue, which is given as the negative number.
- H. Get<Attribute>, Get<Skill> and GetHealth read the same way, so they answer 0 (r43_script §3 for the getter).
- M. The skill rows do too (their text was not read), as does the bar's own drawing of a negative fatigue.

## Not settled

- What the fatigue bar prints for a negative number; the skill rows' text.

## Proposed names (`names.tsv` unchanged)

None.

## Recommended changes, ranked

1. H. An NPC that would attack but flee still refuses: score it without the flee veto (`viewer-shell/ui/src/95_wg_play_items.js:123-128`, the veto at `77_wg_ai.js:527`). The pickpocket test uses the same one.
2. H. Snow Ripple Radius is the scatter round the flake, not a distance from the eye: drop the test and move each ring by a random amount up to the radius on each axis, where the land is at or below 0
   (`44_wg_precip.js:311-312`). Snow Ripples are off in the shipped Morrowind.ini.
3. H. A negative magicka shows as 0 on its bar; only fatigue shows the negative (`95_wg_play_menus.js`; TODO says magicka shows it).

4. H. A creature in a fight gives sActorInCombat too: `inCombat` answers no for every creature (`95_wg_play_items.js:115-116`). Its score is not asked.
No change needed: the music pick, the Drain, Damage and Restore floors, the script getters. Their TODO guesses can go.
