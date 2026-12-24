# R64: the local map, the fog of war and the world map (2026-12-23)

Read in `/Morrowind.Original.exe`. H = read in the code, M = inferred from it. Built in `ui/src/95_wg_play_map.js`,
`06_gl.js` `mapPicture`, `viewcore/src/mapbase.rs`.

## 1. The picture of a cell (`MapController::renderMapTile` 0x41fea0)
- One picture a cell outdoors, 3 x 3 of them kept. Taken when the cell is loaded (callers in `updateCellThreadLoader`
  0x486b7b and on, `createInteriorCellMappingVisuals` 0x41fd87), not while the player is dead or dying (H).
- The camera stands 1,000,000 units over the middle (z 0 outdoors), looks straight down and sees 4096 units each way
  (slope 0.004096, `setupOffscreenCamera` 0x42eb50): 8192 units a side, as good as without perspective (H).
- Up on the picture is north, in an interior the NorthMarker's z turn `n`: up = (sin n, cos n), right = (cos n, -sin n) (H).
- Light (`setupTarget` 0x42db00): ambient 0.3, one directional light of 0.7 turned -45 degrees about Y (H), so from the west,
  45 degrees up (M, the sign). Fog off, cleared to black. The water is hidden for a cell with the has-water flag (0x2) (H).
- Interiors: the box of every reference's bounding sphere, along the turned axes, is cut into 8192-unit squares from its
  corner; one square and no turn: centered on the box (H).

## 2. What was explored
- A cell holds 16 x 16 bits (512 units each); an interior a set for each square (`setFogOfWarVisibilityAt` 0x4e2de0,
  `updateSubCellInFogOfWarInterior` 0x4e2e80). A new bit is set when the player has moved over 256 units since the last
  one (`MACP::updateScenegraph` 0x567b00) (H).
- It shows through a 64 x 64 target (`createSmallRenderedTexture` 0x42f9d0). Each bit lays a square of `Textures\MapFOWTexture.tga`
  (the ini's "Map FOW Texture") on it, side 5 squares outdoors, 4 indoors; drawn afresh with a cell, 5 and 3 (`renderFogOfWar`
  0x42fc60). Within 3 squares of an edge it is laid on the neighbors too (`updateFogOfWarNeighbors` 0x420710) (H).
- A place counts as uncovered over 2 of 255 (`ui_MenuMap_isPositionUncoveredByFogOfWar` 0x5edec0) (H).

## 3. The map window and the HUD's box
- 512 pixels a cell in the window, 256 in the box (`ui_MenuMap_worldToLocalMapPosition` 0x5ed190 with 0x200 and 0x100); centered
  on the player when the menus open and always in the box (`ui_MenuMap_centerOnPlayer` 0x5ebca0); dragged with the mouse (H).
- Title: the cell's ID, so its name, else the region's; the world map keeps it (H).
- Doors: every reference with a load door that is not disabled or deleted (`setTileTextureAndFogOfWar` 0x41f310), as
  `textures\door_icon.tga` in color_normal, shown once its place is uncovered. The nearest within 15 pixels of the pointer turns
  color_normal_over and its tooltip is the destination cell's ID, with that cell's notes (0x5eefe0, 0x5ef600) (H).
- Notes: a double click opens the editor; kept on a grid of 16 window pixels, `icons\map_marker_red.tga` (0x5ee340) (H).
- Detect (`game_applyClassDetection` 0x4652c0, `ui_MenuMap_detectionScanRefrList` 0x5ecd50): within the magnitudes' sum x 22.1 units,
  again every fMagicDetectRefreshRate seconds. Detect Animal marks creatures and NPCs, not the dead; Enchantment and Key mark the
  thing itself, its carrier or its container. `textures\detect_animal_icon.tga`, `detect_enchantment_icon.tga`, `detect_key_icon.tga` in the
  effect's color, alpha 0.8 (H).
- Mark: `Textures\menu_map_smark.tga`, else a 4 x 4 square, in the Mark effect's color (0x5eb8c0) (H).
- A click on the HUD's box (`ui_MenuMulti_onClickMap` 0x5f5870) shows or hides the map window (H).

## 4. The world map
- 512 x 512 pixels, 9 a cell, cell (0, 0) at 256, shown twice as large: 18 pixels a cell (H).
- Before a cell is visited: `Land::drawBaseMapCell` 0x4ce800, color by WNAM alone. c = WNAM / 128 in -1 to 1.
  Below 0: (38, 56, 51) + c x (14, 20, 18). To 0.1: (66, 48, 33) - 8c x (32, 23, 16). To 0.3: the same with c + 0.7 for 8c.
  Above: (34, 25, 17) - 1.428 (c - 0.3) x (29, 20, 12). The red byte's lowest bit is odd at sea, even on land (H).
- When a cell is loaded (`mapDrawCell` 0x4c81c0, from `applyMappingVisuals`) its picture is laid over its 9 x 9 pixels, but not on
  pixels in the sea's colors (red 24-38, green 36-56, blue 33-51); a named cell gets a hollow 5 x 5 square in
  (202, 165, 96) and the flag 0x20, which is what the pointer's tooltip asks for (H).
- ShowMap marks every exterior cell whose name begins with its argument (0x4c8480) (H).
- In an interior the player stands where a door to the outside leads, else in the last exterior cell (0x5ec250) (H).

## 5. Ours, apart from it
The world map reaches as far as the load order's land; its base is worked out from the heights, not WNAM. The wheel zooms.
An interior's blob is 4 squares in both cases. People are left out of the picture (not read in the exe). A blob's middle is its
square's middle; the exe's is the square's corner, which way up was not settled. The game's Mark is not kept in Play.
