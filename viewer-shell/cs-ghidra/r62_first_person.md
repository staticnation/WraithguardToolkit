# R62: the first-person body and its camera

Read in `/CS-Ghidra/Morrowind.Original.exe` (decompiled bodies, 2026-12-22). H = read in the code, M = read with a gap.

## 1. Where the first-person body stands (`updateFirstPersonTransform` 0x5684e0, called from `updateScenegraph` at 0x567a09)

- The first-person body is a reference of its own (`Player1stPerson`) with its own scene node. (H)
- Position: the player's x and y, and z plus the global player camera height. The height is race height x 124
  (`r58_open.md` 8). (H)
- **The eye is not that origin.** In first person the world and arm cameras stand at the world position of the camera node
  inside the first-person skeleton (`updateCameraTransforms` 0x542e60), so the body's clip moves the view, and what
  counts for the arms on the screen is where they are from that node. Sneaking takes `i1stPersonSneakDelta` x race height
  off the body and the camera together. (H)
- Its rotation is set whole each frame, with no race weight or height in it: the first-person body is not scaled. (H)
- Rotation: the camera's rotation matrix x a turn about X of `(1 - k) x pitch`. The angle comes from the arc cosine
  of the camera's forward vector and is made negative when the forward's z is negative. (H for the form; the sign's
  effect, that the turn takes pitch away, is M: the operands of the arc cosine are lost in the decompiled text)
- `k` is how much of the pitch the arms follow:
  - 0.75 normally;
  - 1.0 while in an attack animation;
  - after an attack, while its timer `t` runs down: `0.75 + 0.25 x (1 - (2 - t) x 0.5)`, so from 1.0 to 0.75 over
    2 seconds. (H; what sets the timer was not read)

## 2. How it is drawn (`renderMainScene` 0x41c400)

1. The world camera is cleared with flags 7 and drawn.
2. The water is drawn.
3. The next camera in the world controller is cleared with flags 6 and drawn: the arm camera. (H for the order and flags;
   the import's field names are shifted by one here, so "arm" is from the local's name `armCameraPtr1`, M)

The arm camera keeps what every camera is made with (0x4046b0): 75 degrees across, near 1, far 7168. (H)

Flags 6 leave the color and clear the rest (depth and stencil), so nothing in the world covers the arms. (M: 7 is all three)

## 3. Files

See `r44_anim.md` 3b: `base_anim.1st.nif`, `base_anim_female.1st.nif`, `Wolf_Skin.1st.nif` for a werewolf, each with its X
twin. The file must have two roots, the second being the camera.

Its animations (`loadReloadMergeBaseAnims` 0x4e6220): the man's `.1st` first; for a beast the groups of
`base_animKnA.1st.nif` over it, whatever the sex; else for a woman hers over it. The skeleton stays the one by sex. (H)

## 4. Which body parts it gets (`setBodyPartForItem` 0x473cb0, `updateBodyParts` 0x4d9e10, `resetBaseLayer` 0x473080)

The first-person body is dressed by the same code as any NPC: the race's base parts, head, hair, then what is worn. A
flag set when the reference's ID is `Player1stPerson` filters each part by its slot: (H)

| Slot | In first person |
|---|---|
| Chest, right hand, left hand | Another BODY record: the part's own ID with the first-person suffix (`.1st`) |
| Wrists, forearms, upper arms, shield | The normal part |
| Everything else (head, hair, neck, groin, skirt, legs, feet, knees, ankles, pauldrons, tail) | Not shown |

When the first-person record is missing: (H)

- the race's own chest is left out without a word;
- clothing on the chest is left out without a word, unless it is a robe, which logs an error;
- everything else (hands, armor) logs an error. In every case nothing is put on in that slot.

The ID is the part's own with `.1st` added (strings at 0x78996c and 0x789974). (H)
A pauldron is its own slot, so armor pauldrons do not show. The weapon is attached apart from this (`attachWeapon`).

## 5. Weapon group (`updateBipedParts` 0x4e8b50)

Weapon type to animation group through one table; hand to hand with nothing in hand, `PickProbe` for a lockpick or probe.
With the weapon drawn, all three body sections are set to that group at the time of its action 2. (H; the action is read
as "Equip Stop", M)

## 6. Switching between first and third person (`updateCameraMode` 0x542570)

- Both bodies always exist. A switch turns the cull flag (vtable +0x50) of the two scene nodes: to third person, the
  normal body is shown and the first-person one culled; back to first person, the reverse. Nothing is rebuilt. (H)
- To third person the camera's offset becomes y = -180; to first person it is zero. (H)
- Each switch sets the world camera and the shadow camera to 75 degrees and rebuilds their frustums (a werewolf's own
  value in first person). **The arm camera is not touched**, so it keeps its start value. (H)
- The switch waits while any of three animation state bytes is above 0x7f. (H; which states those are, M)
- Dead or dying forces third person. (H)
- `buildFrustum` 0x404960: the field of view is across the width; the height follows the viewport's shape; the near
  plane is never under 0.1. (H)

## Not read

- The arm camera's lights. Lead: `attachLightEffectToThirdPersonSceneNode` 0x56bb30.
- What sets `postAttackHandRecoilTimer`.
