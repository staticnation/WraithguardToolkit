# R63: the character's picture in the inventory

Read in `/CS-Ghidra/Morrowind.Original.exe` (decompiled bodies, 2026-12-23) and in two skeleton mods Static gave ("Jammings off").
H = read in the code or the file, M = read with a gap. Nothing here is built yet; section 7 says how.

## 1. When (`ui_updateCharacterImage` 0x5cd2a0)

The picture is drawn again only when something asks for it and the inventory is up. Not while the player is dead or dying. (H)

## 2. What stands in it (`ui_characterImage_setupPose` 0x5cd560, `..._restorePose` 0x5cda80)

- The player's own third-person scene node, taken out of the world for the moment, put into a scene of its own, drawn, and put
  back with its place, animation and opacity. So it wears exactly what the body wears. (H)
- Turned half round, and sized by the race's weight across and height up for the sex; drawn at full opacity. (H)
- The readied weapon is put in the hand whether or not it is drawn. (H) The shield or light goes by the weapon: one-handed,
  thrown and nothing leave the off hand; the others clear it. (M: the flags of the branch)

## 3. The pose (H)

One moment of a group on all three body sections, the group's Start:

| Readied | Group |
|---|---|
| Nothing | InventoryHandToHand (0x92) |
| One-handed, bow, crossbow, thrown, lockpick, probe | InventoryWeaponOneHand (0x93) |
| Two-handed, close (`2c`) | InventoryWeaponTwoHand (0x94) |
| Two-handed, wide (`2w`) | InventoryWeaponTwoWide (0x95) |

With a light in the slot the left arm stands at the Torch group's Loop Start instead (key 2).

## 4. The camera

- H = the height of the player's bounding box, h = the race's height for the sex. The box is the skeleton file's "Bounding Box"
  node: the box volume's center and extents, the node's own translation not added (`game_setBBoxFromBoxBV` 0x4ef1d0;
  without the node, the shapes' extent, `createBoundingBox` 0x4eefc0). **So a skeleton with a resized box moves this camera.** (H)
- Level, straight in front, at height H x h x 0.5. Distance: H x (3.4 + 2 x (h - 1)), or H x h x 3.2 with
  `UniformScaling` in Morrowind.ini `[Inventory]`. (H)
- The view (`initialize` 0x417880), as tangents: left and right 0.085, up 0.18, down 0.17. So about 1.19 H high, about half as
  wide as high. (H) The target is 512 x 512 and is stretched to the window's element. (H for the target, M for the element's shape)

## 5. The light (`ui_characterImage_getLighting` 0x4308e0) (H)

One directional light, "Inv Light", from Morrowind.ini `[Inventory]`: `DirectionalDiffuseR/G/B`, `DirectionalAmbientR/G/B` (each held to
-1..1), `DirectionalRotationX/Y` in degrees. Without a line: diffuse 1.0, ambient 0.5, X 1.0, Y 0.0. The stock INI has diffuse 1,
ambient 0, X 110, Y 90, UniformScaling 0. The light shines along RotX(X) x RotY(Y) x (1, 0, 0) with the engine's matrices (0x6e7d20,
0x6e7d60); the stock values give (0, 0.94, -0.34): from the camera's side, 20 degrees above.

## 6. The skeleton's own shapes

- Nothing in the picture's code shows them. On loading (`sg_removeNonBipOrBBoxObjectsRecursive` 0x472c00) every **named** shape but
  "Tri Bounding Box" goes, "Tri Shadow" is hidden, and a shape **without a name stays**. (H)
- The mod's background shapes have no name and hang under a node ("Bip01 Spine8") with a visibility controller of its own: hidden
  from 0, visible from 355.43 to 359.43 seconds. (H, from the file) A skeleton's controllers run on the animation file's clock, and
  the picture sets that clock to its group's Start; so they show when the Inventory groups lie in that stretch, and not in
  the world. (M: the stock file's Inventory times were not read)
- The bones added for beast armor only have to exist by name; ours already leaves a bone the skeleton lacks to the part's own file.

## 7. Clicking it

- Each worn part is drawn with its slot's number as alpha, and the picture's alpha is kept; the pixel under the cursor gives the slot
  (`setupCharacterImageRT` 0x430130, `findItemUnderCursor` 0x5cdd70): 0x19 the readied weapon, else the item that put the armor part, or
  the clothing part, there. Blending is off for them. (H)
- `ui_MenuInventory_clickCharacterImage` 0x5cb740. Something on the cursor: it is equipped; a weapon while an attack plays is refused with
  `sCantEquipWeapWarning`. Nothing on the cursor and a worn item under it: its Down sound, and one of it comes off onto the cursor;
  the armor rating, the weight and the window's title follow. (H) Hovering shows the item's tooltip.

## 8. For ours (`95_wg_play_menus.js` `figure`, `figureFrame`; `viewcore` `npc.rs`)

- It is small because `figureFrame` fits the skinned parts' rest pose, the arms out. Frame it by section 4 instead.
- Engine: a `&figure` option after `look`: the weapon always held; the unnamed skeleton shapes whose visibility is on at the
  Start of the group of section 3 in the `.kf` that has it (their controllers then taken off); an empty part carrying the bounding
  box, as `CAMERA_PART` carries the camera; the item's ID on each part it puts on.
- Page: the third-person body's pool (`WgPlayBody.pool`) with the four Inventory groups, one still moment of them; `thumbDraw` with a view, light
  and culling given; a second draw in flat colors, one an item, for the click.
- No head before the race menu: the prison ship's start has the player record's own head; a race chosen without a head should take the
  race menu's first. (Not read; which head the menu starts on is to be checked.)
