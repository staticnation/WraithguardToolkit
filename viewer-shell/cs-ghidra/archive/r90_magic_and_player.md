# r90: magic and player rows: Light's radius, effect flags, the active spell, player switches, practice, creatures in a fight (game, read 2026-12-29)

H = read in the code, M = inferred. Read only: nothing in the Ghidra project or in the app was changed, and nothing was run in the game or in Play.

Program: `/CS-Ghidra/Morrowind.Original.exe` (unpatched). App lines are those of the working tree on 2026-12-29; `.js` files are in `viewer-shell/ui/src`.

## 1. Magic

- H. **Light (0x460ed0): the body light's radius grows by 22 for each point of magnitude**, and the linear attenuation is 3 / radius. So one Light of magnitude M gives 3 / (22 M), not 3 / M. At its end the same
  function runs with a negative magnitude: the color is taken off again and the radius falls by the same 22 a point.
- H. The test of flag 0x800 there looks the flag table up by the effect's place in the spell (0 to 7), not by the effect's id. No word of the table has 0x800 set, so the darkening twin never happens.
- H. Effect flags (0x747d88): 0x1 the effect names a skill, 0x2 an attribute, 0x4 no duration. **0x40, 0x80, 0x100 and 0x2000 are tested by none of the table's 83 readers found.** The first three fit "can be cast on self, touch,
  target" by which effects lack them (M). 0x2000 is set for Chameleon (40) alone; its purpose is unknown.
- H. The active spell (300 bytes): +0xb0 when the cast began, +0xb4 state, **+0xb8 the caster**, +0xbc / +0xc0 the item cast with and its data, +0x104 to +0x120 one sound for each effect, +0x124 a count of effects on
  targets. The caster is by use (0x518460 and 0x517e40 read it so); the other names are the project's types (M). +0x10 is the cast chance a script's Cast gives (100).
- M. The manager's maps by the project's types: +0x8 serial to spell, +0x18 item data to serial, +0x28 reference to serial. +0x14 is the first map's own count.
- H. Fire, Frost and Lightning Shield: the magnitude is a whole number and is added as an integer. Read in Fire Shield; the other two by name (M).
- H. Slow Fall: above 200 the factor 1 - m/200 is negative, so a falling body's speed turns upward and is cut each time. How it looks was not seen.
- H. **Enchanting a worn item takes nothing off**: neither the menu (0x5c3d90) nor the removal (0x499550) touches the worn list, on success or failure, and the item's data is freed. The worn entry is left pointing at it.
  That is a fault of the game; Play should take the piece off.
- H. 0x52f790 (a script's Cast at an actor) has no skips for the aim. The target and behavior 16 are always set. What the listed states skip is keeping the actor's place, facing and action to come back to.

## 2. The player

- H. DisablePlayerControls, Jumping, Looking, ViewSwitch, VanityMode, Fighting and Magic are +0x5b0 to +0x5b6 in that order: the setters 0x50fa50 to 0x50fb10 write them, and the script cases call those.
- H. The gamepad: the scale is the larger of the two axes x 0.02, at most 1, and Run is pressed when either is over 98. The attack type (+0xe0) and its 3 -> 2 and 0 -> 1 are the thrust, chop and slash of combat.md 5.1.
- H. MobManager +0x10 is a vector, terminal velocity (0, 0, -4005.5); +0x18 is its z.
- H. **fHoldBreathEndMult (setting 0x3cd) is unused**: no code pushes its number, while its neighbors 0x3cc and 0x3ce are pushed in eight and two places.
- H. Practice (0x56a5d0): at every one of the 22 calls but the barter one the amount is a use value of the skill's record, taken as it is. The barter one is scaled (r83_open_rows §5). Two were unnamed: wearing an item with a
  constant enchantment gives Enchant its second value (0x52cfb9), and a bribe that works gives Mercantile **Speechcraft's** second value (`ui_onPersuade`, calls 0x6003b5 to 0x6004cd: it holds one record for both). The app has the bribe.
- H. The third-person offset is turned by the ground rotation times the swim or fly rotation (0x542e60), then added to the player's place at the camera height.
- M. The MobilePlayer fields of player_and_progress.md 1.2 agree with the project's types one for one.

## 3. A creature in a fight does refuse

- H. **Corrects r95 §1.** `activate` (0x4e9ccf to 0x4e9cea): a living creature whose behavior is 3 (fighting) gives sActorInCombat, whoever it fights and knocked out or not. Only the fight score is left to NPCs. Otherwise it greets; when no
  dialogue window came of that and its script has `companion` at 1 or more, its share window opens at once.

## 4. Still open

How Slow Fall above 200 looks; what 0x2000 is for; the names of movement bits 0x1000 and 0x4000; whether a script Cast's release is the animation's key; the starting clothes.

## Code changes, ranked

1. H. `95_wg_play_items.js:115-118` (`inCombat`; `npcAt` at 105-110 answers for NPCs only): a creature in a fight gives sActorInCombat. The app greets it.
2. H. `95_wg_play_craft.js:508-512`: offer worn things in the enchanting list; take the piece off as it is used, which the game forgets to do.
3. M. A creature with `companion` set and no greeting: open its share. Whether the app does was not checked (`95_wg_play_talk.js:219-229`).
4. Comment only: `71_wg_walk.js` `holdMax` can say fHoldBreathEndMult is unused.
