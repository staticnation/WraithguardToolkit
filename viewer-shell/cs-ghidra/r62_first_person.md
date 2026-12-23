# R62: the first-person body and its camera

Read in `/CS-Ghidra/Morrowind.Original.exe` (decompiled bodies, 2026-12-22). H = read in the code, M = read with a gap.

## 1. Where the first-person body stands (`updateFirstPersonTransform` 0x5684e0, called from `updateScenegraph` at 0x567a09)

- The first-person body is a reference of its own (`Player1stPerson`) with its own scene node. (H)
- Position: the player's x and y, and z plus the global player camera height. So the node's origin is the eye. (H)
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

Flags 6 leave the color and clear the rest (depth and stencil), so nothing in the world covers the arms. (M: 7 is all three)

## 3. Files

See `r44_anim.md` 3b: `base_anim.1st.nif`, `base_anim_female.1st.nif`, `Wolf_Skin.1st.nif` for a werewolf, each with its X
twin. The file must have two roots, the second being the camera.

## Not read

- The arm camera's field of view and near plane (`setFOV` 0x50f8c0 is a lead), and its lights.
- Which body parts the first-person body gets, and what hides it in the third person (`getFirstPersonReference` 0x50f9e0).
- What sets `postAttackHandRecoilTimer`, and `i1stPersonSneakDelta` (string 0x79e52c) in the camera height.
