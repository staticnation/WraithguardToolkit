# r81: sounds, voices, moons and view changes (game, read 2026-12-29)

Rows of OPEN.md left after r79, outside r76's topics. H = read in the code, M = inferred. Read only: nothing in the Ghidra project or in the app
was changed, and nothing was run in the game or in Play.

Program: `/CS-Ghidra/Morrowind.Original.exe` (unpatched) unless "CS" is said. App lines are those of commit 1cae805; `.js` files are in
`viewer-shell/ui/src`.

## 1. StopSound and a carried torch

- H. A carried light's loop is added with the actor as its reference, by `updateLight` 0x4eb7b0 (0x4eb9af) and `startTorchSounds` 0x484c10, through
  `addSound` 0x48bd40. The lights' list takes only LIGH references, so a carried one goes to the other two lists.
- H. If no loop of that sound is playing yet, it goes to the loops' list, and StopSound (0x48c0d0) stops it only by its own name. If one is already playing (another torch), it is
  made as a temporary sound (0x48c2b0) and goes to the voices' and one-shots' list, where **StopSound on that actor stops it whatever sound is named**.
- H. `updateLight` starts it again when the light is next updated and no such sound is found on the actor.
- So the Code Patch's note on fix 95 (StopSound mutes torches) is right, for every carried torch of a sound but the first. The Preview and Play have no
  carried light's loop that I found, so nothing to change.

## 2. The Intruder voice line

H. `sayDialogueVoice` 0x528f80 has 15 callers, all direct calls. The index is 1, 3, 4, 5 or 6 in fourteen; the last (0x52ec71) passes a register, the Hello call of r9. **No caller passes 2**,
so the game never says an Intruder line.

## 3. The moon's angle keys

H. Fade Start Angle (0x43d04c) is the constructor's 11th argument and goes to +0x34; Fade End Angle (0x43d076) is the 12th, to +0x38; Early Fade Angle to +0x28. 0x445780 ramps from
+0x38 up to +0x34. App matches (`25_sky.js:798`).

## 4. What holds off a change of view

- H. The three bytes (0x5428fa) are the animation groups of the three body slots (+0x38 of the animation data). The change waits while any is 128 or more, unsigned.
- H. By the name table 0x78a970 those are: 128 to 130 SpellCast and the spell turns, 131 to 136 the creatures' attacks, 137 to 143 the weapon groups (HandToHand to WeaponTwoWide), 144 Shield, 145 PickProbe, 146
  to 149 the inventory poses. So no change in the middle of a swing, a cast, a block, a pick or a probe. 0xff (an unset slot) would count too.
- App: `95_wg_play.js` `povUp` calls `third` at once, whatever plays.

## 5. The first-person body's turn

H. `toRotationX` 0x6e7d20 with a positive angle turns forward (0, 1, 0) down. `updateFirstPersonTransform` 0x5684e0 gives it a positive angle when the camera looks up and a negative one when it
looks down, so the turn takes pitch away. App matches.

## 6. PC Clothing Modifier (function 42)

H. It walks the player's worn list and adds one number for each ARMO and CLOT, from the item's vtable +0xa0 (0x4b108d). M that +0xa0 is the value: the two vtables were not resolved.

## 7. The trapped soul test (corrects r79 §8)

- H. FUN_00549a80 of q3_q6 is the **CS's**, not the game's. The game's twin is `isClone` 0x4f0ff0: true for CNTC, NPCC and CRCC, and for CONT, NPC_ and CREA when bit 3 of +0x34 is clear.
- H. In the game +0x34 is the record's FLAG (0x49c9d7, 0x4d66cc, 0x4a3dc1). So bit 3 is FLAG's value 8, and a record without it passes for a clone. M that the CS's +0x4c is FLAG too.

## 8. Texts over 512 characters

H. `substituteTextMacros` 0x40be50 writes to a buffer that grows by 0x400, and `loadDialogueInfo` 0x4af490 reads the text by its own size, so neither clips. The window's own text layout was not read.

## Not settled

- The barter test's vtable +0x9c, for the same reason as section 6.
- The arm camera's lights; whether an unset slot is ever seen by section 4's test.

## Proposed names (`names.tsv` unchanged)

None.

## Recommended changes, ranked

1. H. Toggle POV waits until a swing, cast, block, pick or probe is over (`95_wg_play.js` `povUp`).
