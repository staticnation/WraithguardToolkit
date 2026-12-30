# r105: the storm's blight, body heights, PlaceAtMe's rays (game, read 2026-12-30)

H = read in the code, M = inferred. Read only: nothing in the Ghidra project or in the app was changed, and nothing was run in the game or in Play.

Program: `/CS-Ghidra/Morrowind.Original.exe` (unpatched). Questions: TODO.md "Blight storm disease", "Body heights", "PlaceAtMe's spot, left"; OPEN.md r75 §6.1/§6.4, r74 §3 (the writers of +0x2c), r72 §5.

## 1. The storm's blight (0x44efb0)

- H. The add (0x4ac880) takes only a SPEL, walks the list, refuses a spell already there and else puts it last. It starts nothing. App matches (`95_wg_play_fight.js:249`).
- H. The storm calls that add and no more: no `activateMagic` (0x454a60), no message. Catching a disease from an actor (0x56be30) does test, add, start and show sMagicContractDisease.
- H. The starter of what is in the lists, 0x52c9b0, has four callers: the starting cell (0x41a47f), the birthsign window's OK (0x5a91df), a quick start (0x5fe58d), and an actor entering or leaving the simulation (0x524960), which leaves the
  player out. A load takes effects in force from their own records (r97 §2). Of `activateMagic`'s other callers none walks the player's list. So **a storm's blight never starts by itself**.
- H. **AddSpell of a spell the actor carries does nothing** (0x50ba40 to 0x50ba5c): the actor's own list is tested first, then the race's, then for the player the birthsign's; a hit in any ends the case before the add and the start. So
  AddSpell does not start a storm's blight; RemoveSpell and then AddSpell does. App starts it (`73_wg_scripts.js:1174-1175`).
- H. The weather's update (0x440c80) runs the present weather's step with 1 - blend and the coming one's with the blend, so Blight counts by its weight on either side of a change. App matches (`blightStep`).

## 2. Body heights (mobile +0x2c)

- H. `setupCollision` (0x52b9d0) writes the height: 133 for people, else the record box's z size, or the bounding radius when that is 0. **Neither the race's height nor the reference's scale goes in.** The box is the mesh's "Bounding Box"
  node when it has one, else all its geometry (0x4eefc0).
- H. Two others write it as the mobile is made: 0x54cc70 (an NPC: race height by sex x the box's top, from 0x54cebf) and 0x55a4e0 (a creature: the box's top, from 0x55a734). M: `setupCollision` comes after, with the body, and its value stays.
- App: `bodyHeight` (`73_wg_scripts.js:3646-3652`) multiplies both by the scale, and takes a creature's from the drawn model's box.

## 3. PlaceAtMe (0x45d960, 0x45dc60, 0x590560)

- H. The level ray meets the **triangles** of what hangs under the object root, front faces only (a skinned shape by its sphere). So an earlier copy of a static blocks by its mesh, not its box. App uses the box (`placeCopyHit`): a ray
  through an arch or over a low corner is blocked there and not in the game.
- H. The anchor is not left out. An item, actor or activator is not under that root; a static anchor is met where the ray enters a front face, and a ray that starts inside a closed mesh leaves through back faces and passes. App always passes
  through the anchor: the same but for a hollow or concave static.
- H. The ground test's downward ray starts at the anchor's z + the **camera's height**, and is fFallDamageDistanceMin long, against statics alone. App starts 1 over the anchor's z and goes 1 past the length, against everything
  (`placeGround`). So indoors the game accepts a spot up to about 124 (camera height) higher than the anchor, and refuses a drop deeper than the length less that height.
- H. Outdoors, no land, land at or above the anchor, or a drop under fFallDamageDistanceMin passes at once. App matches.
- H. The last ray (from `distance` above to `distance` below) is the one for drops (r103 §1): it takes items, statics and land, wants a normal's z of 0.5, and only then moves the copy. The nearest hit decides; a skinned nearest throws its root's
  answer away. **Earlier copies of the same call are in the world by then, so later ones land on them.** App does not see them.
- H. A hit steeper than that, or none, leaves the anchor's z. With no free direction, the anchor's own position. App matches.

## Not settled

- That `setupCollision` always follows 0x54cc70 and 0x55a4e0 (read from the callers, not traced in a run).

## Proposed names (`names.tsv` unchanged)

None.

## Recommended changes, ranked

1. H. Script AddSpell: nothing when the actor carries the spell, has it by race or, for the player, by birthsign. Drop the `startIll` call (`viewer-shell/ui/src/73_wg_scripts.js:1174-1175`).
2. H. `bodyHeight`: 133 for every NPC and the record box's height for a creature, with no scale (`73_wg_scripts.js:3646-3652`, `modelHeight` below it). It moves the mid-body used by areas and bolts.
3. H. `placeGround`: the ray down from the anchor's z + the camera's height, fFallDamageDistanceMin long, statics only (`73_wg_scripts.js`, `placeGround`).
4. H. Let the last ray land on earlier copies of the call (`placeFloor`, given `earlier`). Low.
5. H. Earlier copies by their triangles where the mesh is loaded, else the box (`placeCopyHit`). Low.

No change needed: the storm's roll, list and add. Their TODO guesses can go.
