# r79: more open rows for Play (game, read 2026-12-29)

Rows of OPEN.md left after r77, outside r76's topics. H = read in the code, M = inferred. Read only: nothing in the Ghidra project or in the app
was changed, and nothing was run in the game or in Play.

Program: `/CS-Ghidra/Morrowind.Original.exe` (unpatched; every address below). App lines are those of commit 1cae805; `.js` files are in
`viewer-shell/ui/src`.

## 1. The moons' size

H. The moon and its shadow (0x4443b0) are flat squares with corners at plus and minus the ini's Size, 512 units from the sky's middle. No scale was seen on
them. So half the width over the distance is **Size / 512**: Masser at 94 is 0.184, Secunda at 40 0.078. App: 0.5 x 450 x Size / 125 / 1000
(`25_sky.js:804`), 0.169 and 0.072, taken from OpenMW, so 8% too small.

## 2. The arms after an attack

- H. The timer (player +0x5e4) is set to 2 seconds when the player starts an attack (0x569e00) and when a cast starts (0x56997a).
- H. While `isInAttackAnim` 0x5567d0 is true the arms follow the whole pitch and the timer stands still; it covers the swing, its follow-through, **casting and
  its follow-through, and picking or probing**. Then the timer runs down and the share goes from 1 to 0.75.
- App: `95_wg_play_body.js:134` `follow` asks for a swing only (`_cb.swing`), not a cast (`_cb.cast`) or a pick.

## 3. The crosshair (r77 section 6, the open end)

H. The camera mode function 0x542570 ends every change of view with 0x4106c0, which shows the crosshair in first person with the option on and hides it otherwise. So it comes
back at once.

## 4. The rest autosave

H. WorldController +0xe3 is Options' "Quick Save on Rest" (0x601ea0, on at first: 0x40dcb5). Sleep, Until Healed and Wait all ask it (0x610511,
0x610657, 0x610851). App matches (`95_wg_play_options.js:94`).

## 5. Werewolf

H. `changeWerewolf` 0x56c920 sets the current Hand to Hand from fWereWolfHandtoHand (0x56cd6b), and every attribute, skill and health from its own fWereWolf... setting;
the human values are kept aside first. It takes everything worn off and runs the magic of three hours. Play has no transformation.

## 6. Constant enchantments before the actor is loaded

- H. The clone's constructor (0x49d5cb) stores the reference before it equips, so the source is made with its caster (0x454a60).
- H. A source whose caster has no mobile when it is first processed is dropped, but for a roll of 0 against its chance of 0 (0x514380).
- M. That does not happen on a cell load: the cell change itself adds the mobiles (`addMobilesToCell` 0x484e50, called from 0x4895f1 and the loader), before the next
  frame's pass (0x455290). So "on from load" stands.
- H. A fight's start puts them on again either way (0x530656).

## 7. GetEffect and constant effects

H. The list GetEffect walks (0x50c092, actor +0x1c4) gets an entry from `spellHit` 0x5172e0 for every source, with no test of its kind. M that a constant enchantment and an ability
reach it: they are Self effects, sent there by 0x514380. So GetEffect answers 1 for them.

## 8. Settled before, still listed

- GetWeaponType on a lockpick or probe: r39_settle §9c (the 25th character of the name, so 0).
- FUN_00549a80 of the trapped soul check is the CS's address, not the game's (there it is `backOffToCast`): r81_open_rows §7.

## Not settled

- The arm camera's lights: 0x56bb40 only puts the light the player carries back on the third-person body after a change of view. Nothing about the arms.
- StopSound and a carried torch: r81_open_rows §1. The dialogue window and texts over 512 characters: r81_open_rows §8.

## Proposed names (`names.tsv` unchanged)

None. Fields: WorldController +0xe3 `quickSaveOnRest`, player +0x5e4 `postAttackHandRecoilTimer`.

## Recommended changes, ranked

1. H. The moons' size: `radius: P.size/512` (`25_sky.js:804`, and its comment).
2. H. The arms follow the pitch during a cast and a pick too (`95_wg_play_body.js:134`).
3. M. GetEffect counts worn constant enchantments (`73_wg_scripts.js:712` `effectOn`; check first whether `WgMagic.has` already does).
