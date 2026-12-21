# r48_harmful: the harmful flag, the integer resist slots and the lipsync fields (Morrowind.exe, MWSE's IDA names)

Written for the three app fixes r47_review.md asked for (CONTRADICTED 1 to 3). Facts only, read from bytes in
`/MW/Morrowind.Original.exe` and described in my own words. Confidence in each section.

## 1. The active-effect node's byte +0x10 (H)

- `activateMagic` 0x454a60 makes one node (0x18 bytes of data, MWSE's MACTActiveMagicEffect) per effect of a cast spell
  or enchantment. It stores the byte at +0x10 (MWSE: isHarmful) as the effect's own table flags shifted right by 4, kept
  to its low bit: that is flag 0x10, the Harmful flag, from the table at `data_magicEffectFlags` (indexed by the effect id
  read from the spell's effect). It does not read flag 0x20 (ContinuousVFX). The next byte, +0x11 (isSummon), then the
  duration (word +0x12) and the unresisted magnitude (word +0x14) follow.
- So `ChooseCombatAction`'s cure scan (0x538140, r40_combat.md 2.3) tests Harmful, not "visible damage over time". Every
  effect the effect table marks harmful and that has a counter in the table at 0x787950 is a candidate. r40 2.3's guess
  (M, from flag 0x20) was wrong; the list it gave (14, 15, 16, 18, 23, 27) was a subset.
- The table at 0x787950: 143 rows of 5 dwords (20 bytes), one per effect id 0 to 142, 0x8f = no counter. Read in full;
  `92_wg_combat.js` `COUNTERS` now holds every row in the game's order. Rows worth knowing: Burden 7: 57, 8 (Feather);
  Fire, Shock, Frost 14 to 16: 57 and their Resist and Shield; Drain 17 to 21 and Damage 22 to 26: 57 and the Restore,
  Fortify and Absorb of the same stat (Attribute 74, 79, 85; Health 75, 80, 86; Magicka 76, 81, 87; Fatigue 77, 82, 88;
  Skill 78, 83, 89); Poison 27: 72, 97, 57; Weakness 28 to 30: shield, resist, 57 (28: 4, 90, 57; 29: 6, 91, 57; 30: 5, 92,
  57); 31 to 36: its Resist, 57; Disintegrate 37 and 38: 57, 3, 5, 6, 4; Paralyze 45: 73, 57; Absorb 85 to 89: 57, itself,
  Drain, Damage of the stat; Resist 90 to 98: 57 and its Weakness; 118 and 119: 57 and themselves; 132: only 71. Empty
  rows: 12, 13, 67, 68, 117, 126, 133, 135, 136.
- What the app does: `harmful(e)` takes the Harmful bit from the effect table the program sends (`mgefInfo`), else this
  vanilla set: 7, 14 to 38, 45. `hurts` looks at `A.dots` and `A._mg` (the effects `93_wg_magic.js` keeps: Paralyze).
  Burden, Disintegrate and the Drain effects are not applied by the Preview, so they never run there yet.
- Not read: how many of the rest of the table's effects carry Harmful in a load order (the flag is data). Absorb's flag is
  not in the default set for that reason.

## 2. The resist slots are whole numbers (H)

The effect slots at actor +0x2f0 are ints (r47_review.md 1). A Resist or Weakness handler hands the updater the integer
type tag and the integer branch adds the float delta cut toward zero (0x519110); removal subtracts the stored value.
`92_wg_combat.js` `effects` now stores `Math.trunc(share)` as the dot's `v` and adds the same `v` to the slot, so `dotOff`
takes back exactly what went in. The cast-time magnitude is still `rolled x (1 - r / 100)`.

## 3. The lipsync and blink fields (H; the layout and order read from 0x470780 itself)

Function 0x470780 is MWSE's `animateLipsync` (setter `setLipsyncLevel` 0x4706a0 clamps to 0 to 1 and leaves -1 alone;
getter 0x50f560). Fields of the actor's animation data: +0x2e8 head geometry (nothing runs when it is null); +0x2ec lipsync
level; +0x2f0 countdown to the next blink (0 while one runs); +0x2f4 the head morph's clock; +0x2f8 and +0x2fc talk morph
start and end; +0x300 and +0x304 blink morph start and end; +0x64 the frame time. Per frame: with the countdown over 0 the
frame time comes off it, and at 0 or under it is 0.1 s when the level is above 0 (try again), else 0 with the clock set to
+0x300; a running blink (countdown 0) adds the frame time to the clock. At level 0 or under, with the countdown 0: clock
below +0x300 goes to +0x300; clock past +0x304 ends the blink (clock to +0x2f8, countdown rand % 300 x 0.01 + 2.0). At level
above 0 the clock is (+0x2fc - +0x2f8) x level. The head geometry is updated at the clock.
r44_anim.md 1g (a controller at +0x2e8, a mode at +0x2ec, +0x2f8 the blink return) was wrong on those three; corrected.
`WgBlink` (18_cellpreview.js) matches the pause and the cycle; it has no talk morph and takes the controller's own start
and stop for the blink times (the text-key reading is TODO.md's).
