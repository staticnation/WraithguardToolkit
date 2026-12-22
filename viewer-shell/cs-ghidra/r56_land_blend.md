# r56_land_blend: how land textures meet, in Morrowind and in OpenMW (2026-12-22)

Read in `/CS-Ghidra/Morrowind.Original.exe` and `/CS-Ghidra/TES Construction Set.exe`; the branches and constants below are
from the disassembly, not only the decompilation. **H** high, **M** medium. OpenMW's part is what its source tree does
(0.52.0), described, not copied.

## 1. In short

- **Morrowind** draws a cell as 256 patches of 512 units, each with its own texture and **at most one** neighbor's laid
  over it. A patch looks only **north, west and northwest**. The neighbor is full on the shared edge, half one vertex
  row (128 units) in, gone at the second (256 units). So a border between two textures is blended wholly on its south or
  east side; nothing fades the other way.
- **The Construction Set** does the same, value for value.
- **OpenMW** fades the same way and over the same 256 units, but smoothly between all the textures that meet.
- **What Wraithguard drew before** was neither: a fade centered on the border, 256 units to each side, both ways.

## 2. The patch (H)

- A cell is 4 x 4 blocks of 4 x 4 patches, both counted from the southwest, east first (`initDefaultGeometry` 0x4ca3c0,
  `findPatch` 0x4cc750). A patch is a mesh of its own (`LandscapeData::createGeom` 0x412bf0) of 25 vertices, 128 units
  apart: vertex = row x 5 + column, column 0 the west edge, row 0 the south, row 4 the north.
- Triangles: a quad whose column and row are both even or both odd is cut southwest to northeast, any other southeast
  to northwest. Four quads a patch, so the checkerboard runs unbroken across patches and cells.
- UVs run 0 to 1 over the patch, east and north: one tile a patch, every patch starting a tile. Both textures share
  them. Wrap both ways; linear filtering with the nearest mip (filter mode 5; tables filled at 0x6ba840, 0x6b90e0).

## 3. How the two textures are drawn (H)

- `LandTexture::getOrCreateTexturingProperty` 0x4c9d50 puts the patch's own texture in map 0 and the other in map 6, the
  first decal. The renderer (`setCTPipelineState` 0x6b41b0, tables from 0x6b90e0) draws a decal as a **second pass over
  the first**: color texture x vertex color, alpha texture alpha x vertex alpha, source alpha over one minus source
  alpha.
- So **vertex alpha is the neighbor's share**: 0xff all neighbor, 0 all own. The alpha runs straight across each
  triangle. A neighbor texture with an alpha channel of its own is weakened by it; the patch's own is not.
- Alpha is the fourth byte of the vertex color (`modifyAlphaByte` 0x6ed070). The terrain has no alpha property, so the
  first pass stays opaque.

## 4. Which neighbor, and the alphas (`Land::updateGeomMultiTexturing` 0x4cd460) (H)

O is the patch's own texture, N, W and D the ones to the north, west and northwest. They are compared as land texture
records, not files. An index of -1 is "none" and draws as `_land_default.tga`; it takes part like any other texture.

The neighbor used: **N if it differs from O; else W if it differs; else D if it differs; else none.**

Alphas, 0 where not named (f = 0xff, h = 0x7f):

| Case | North edge (20-24) | Row below (15-19) | West edge (0, 5, 10) | Next column (1, 6, 11) | NW corner: 20, 21, 15, 16 |
|---|---|---|---|---|---|
| N used, W is O or a third texture | f | h | 0 | 0 | D is N: f, f, h, h; else 0, h, 0, 0 |
| W used (N is O) | 0 | 0 | f | h | D is W: f, h, f, h; else 0, 0, h, 0 |
| N and W the same, not O | f | h | f | h | D the same: f, f, f, h; D is O: 0, h, h, h; D a third: h, h, h, h |
| Only D differs | 0 | 0 | 0 | 0 | f, h, h, 0 |
| N, W and D all "none", O is not | f | h | f | h | f, f, f, **f** |

- The corner column replaces the first columns' value for those four vertices.
- Where N, W and O are three textures, W is not drawn at all: the patch meets its western neighbor in a hard edge.
- The last row is a branch of its own; only vertex 16 differs from the general rule.
- Checked by stepping the two programs' own instructions, in a small interpreter over their disassembly, through all 625
  combinations of "none" and four textures: the table holds for each, and the two programs agree on every one.
- With nothing to blend, a patch whose own texture is "none" keeps the default property it was given first
  (`updatePatchTextures` 0x4cc490).

## 5. Across cells (H)

- The two conditions that looked odd are the edge tests: block and patch both 12 or more is the cell's top row, both
  multiples of 4 its west column. Only there is the cell to the north or west asked for, and D is looked up in the cell
  it really lies in.
- `updatePatchTextures` 0x4cc490 first builds each cell alone, the other cells counting as "none". Then
  `rebuildLandscapeMeshesForGrid` 0x48e150 hands every loaded cell its eight neighbors and
  `GUESS_updateBorderMultiTexturing` 0x4cbf10 redoes the top row and west column.
- That second pass skips a patch whose neighbors there are all "none", which changes nothing except at the cell's
  **northwest patch**: it asks about N and D only, so with both "none" the patch keeps a west neighbor of "none" even
  when W has a texture.
- A cell with no LAND record counts as "none" everywhere, and so does one not loaded: the outer edge of the loaded 3 x 3
  cells fades into the default texture on its north and west sides.
- A LAND whose DATA lacks the "uses textures" bit (4) is not blended at all and draws the default texture; its neighbors
  still see it as "none".

## 6. The Construction Set (H)

- `update_texture_blend_for_tile` 0x519a70 is the same function: the same choice, alphas and special cases, the same
  edge tests, the same default texture. Its triangle and UV tables (0x50e1c0) are the same as the game's.
- It splits a block into patches only when one is first needed. When its neighbors are redone while painting was not
  traced (**M**).

## 7. OpenMW (H, from its source)

`components/esmterrain` `storage.cpp` and `gridsampling.hpp`, `components/terrain` `material.cpp` and `chunkmanager.cpp`.

- Each texture of a chunk has a map of the texture squares plus **one extra column to the west and one row to the
  north**: 17 x 17 for a cell. Every square is written as 2 x 2 texels, then read with linear filtering, clamped.
- The map is shifted a quarter of a square. Worked through, a point's share of its west neighbor falls from 1 at the west
  edge to 0 at 256 units, its share of the north neighbor rises from 0 at 256 units to 1 at the north edge, and the
  corner is the product of the two: up to four textures at once.
- Layers are **added** at their shares, the first replacing what was there. The shares sum to one, so the layers' order
  does not show. Textures with the same file share a layer.
- A cell with no land, and an index with no record, is the default texture. One tile a square, as in the game.
- Against Morrowind: the same side, width and direction on a straight border. It differs where W is a third texture
  (OpenMW fades it, the game cuts), at corners (a smooth product against the triangles) and in the northwest special
  cases.

## 8. What Wraithguard did

- One 18 x 18 map per texture, linear, texel centers in the middle of each square (`06_gl.js`, from
  `gardenfell-world` `coverage.rs`). Each side of a border faded over 256 units toward a half at the line, and layers
  were laid over one another, so where three met the shares were not OpenMW's. Its comments said this was Morrowind's
  look; it was not.
- Now "Land blending" in the Preview's options draws either: `06_wg_landblend.js` works out both, the ground shader in
  `06_gl.js` reads them. Not carried over: the neighbor weakened by its own texture's alpha, and a LAND without the "uses
  textures" bit (the page is not told of it, so its squares fade like any others). A cell outside the loaded ones
  whose land is missing is known only once it is loaded.
- **Grass.** Gardenfell decides where a texture's grass may grow from the old symmetric maps
  (`coverage.rs` `taps`), so by a border grass can stand up to 256 units outside its texture as drawn, or stop short of
  it. Moving it to either real rule changes the plugins it writes: Static's decision.
