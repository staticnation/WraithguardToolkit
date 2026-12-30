# r132: the Follow and Escort packages, and the player's blow up and down

Game addresses are in the unpatched Morrowind.Original.exe. H = read in the code, M = inferred. Nothing was run. App lines are in `viewer-shell/ui/src/`. "Body distance" is 0x53add0: from middle to middle in 3D, less half of each one's bound along Y.

## 1. Follow (start 0x5357f0, each step 0x536030, next point 0x535a20, movement 0x535b30)

- H. It begins only when both are active and the leader is within D + 384 body distance and in sight. Until then nothing happens and it asks again each step. A follower who came through a door with its trail begins at once.
- H. D is the follower's place in the line: 0 while the leader's group has two members or fewer; with more, its index in that list x 128. So a second and third follower keep further back.
- H. The leader's way is remembered: whenever the leader is more than D + 128 from the last point kept, a new point goes at the end of a list. The follower walks the points one after the other, and only without any straight to the leader. It goes round corners as the leader did.
- H. At D + 128 body distance or less it stops, forgets the points and turns to the leader (15 degrees a frame). It sets off again over D + 128.
- H. Over D + 384 it runs; once running, it goes on running until under 0.8 x (D + 384). Else it walks, slowed by `slowMovementNearTarget`.
- H. With a destination of its own and no cell named, it heads for that point itself as soon as it is within 384 of it, and is done on arriving. With a cell named (AiFollowCell) that short cut is not there: it is done only when the trail itself brings it to the point, in that cell.
- Wraithguard `73_wg_scripts.js:2584`: runs when the middles are over 600 apart, walks to within 180 of the leader by the grid or navmesh, no trail, no line of followers, no sight test at the start; done within 200 of the destination.

## 2. Escort (start 0x534da0, each step 0x535330, movement 0x534b40)

- H. It begins as Follow does, within 384 and in sight of the one it leads. With a cell named that it is not in, it is done at once. It plans a path on the grid; with a grid and no path it is done at once.
- H. When the one it leads is over 384 behind (body distance), it stops and plays an idle (offset 2: Idle3 by the table). It walks on when that one is under 192 again (M for the wait between 192 and 384: its state byte stays 1 until then).
- H. It never sets the running flag.
- Wraithguard, same case: it walks on whatever the distance, and **runs** when the player is over 600 behind: the opposite.

## 3. How long a package lasts (0x536030, 0x535330, 0x5340f0)

- H. The start keeps the GameHour (0 to 24). The package ends when GameHour now - GameHour then >= the duration. The day is not counted. So one that would pass midnight does not end on its hour: begun at 22:00 for 5 hours, the difference is never over 2, so it does not end by time at all. Begun at 8:00 for 5 hours it ends at 13:00.
- H. Wander, Escort and Follow alike. The hours are one byte. 0 is for ever. The time counts from the start of section 1 or 2, not from the script's line.
- H. A second test compares a time-of-day value x 0.01 with the hour for exact equality; it can hardly ever be true.
- Wraithguard `:1618`, `:2552`: counts seconds at a fixed 30 to 1. So TimeScale, a rest or a wait does not shorten it, and midnight does not matter.
- Recommendation: keep `ai.from=GameHour` at the start and end at `GameHour-ai.from>=hours`.

## 4. The player's blow has no limit up and down (0x554f20)

- H. The vertical test compares the difference of two sines, at most 2, with fCombatAngleZ, 60 in the game's data. So it never turns a blow down. It is left out altogether for an attacker that swims or flies. (The one across is the same, as r58 §24 has.)
- Wraithguard `95_wg_play_fight.js:608`: `az` is 60 taken as degrees, so a blow with the view 60 degrees over or under the body's ends misses.
- Recommendation: `az` Infinity with `half`; for a GMST under 2 the difference of the sines.

## 5. What agrees

H: the attack line's odds at each swing (0x5411c0), the ammunition by the highest chop maximum (0x49b570), sight and then the sneak roll (0x570960, `unaware`).

## Ranked

1. **H** `73_wg_scripts.js:2584` an escort runs ahead when the player falls behind; it should wait at 384 and go on at 192, never running.
2. **H** `73_wg_scripts.js:2584` followers: run over D + 384, stop at D + 128, D by the place in the line, the leader's trail.
3. **H** `73_wg_scripts.js:2552` a package's hours by GameHour, without the day; a rest must count.
4. **H** `95_wg_play_fight.js:608` no vertical limit on blows and Touch.
