//! Wraithguard: Play's world map before a cell is visited, as the game colors it (Morrowind.exe
//! `Land::drawBaseMapCell` 0x4ce800, `cs-ghidra/archive/r64_maps.md` 4): nine by nine points a cell, each colored by its
//! height alone. The record's own WNAM holds one byte a point, the height over 128, and the colors run over that
//! byte over 128; `World` does not keep WNAM, so the points are read from the landscape's heights.
//!
//! Packed for the page: a little-endian u32 count, then per cell an i32 x, an i32 y and 81 RGB triplets, north up.

use crate::land::{Land, CELL_SIZE};
use crate::world::World;

/// Points a side.
pub const SIDE: usize = 9;

/// The game's color of a height `h` in world units: the sea's three blends of one dark green, the land's sand, brown
/// and rock.
pub fn color(h: f32) -> [u8; 3] {
    let c = (h / 16384.0).clamp(-1.0, 1.0);
    let mix = |base: [f32; 3], by: [f32; 3], t: f32| -> [u8; 3] { std::array::from_fn(|i| (base[i] + by[i] * t) as u8) };
    if c < 0.0 {
        mix([38.0, 56.0, 51.0], [14.0, 20.0, 18.0], c)
    } else if c > 0.3 {
        mix([34.0, 25.0, 17.0], [-29.0, -20.0, -12.0], (c - 0.3) * 1.428)
    } else {
        mix([66.0, 48.0, 33.0], [-32.0, -23.0, -16.0], if c > 0.1 { c - 0.1 + 0.8 } else { c * 8.0 })
    }
}

fn cell(land: &Land) -> [u8; SIDE * SIDE * 3] {
    let mut out = [0u8; SIDE * SIDE * 3];
    let at = |i: usize| (i as f32 * CELL_SIZE / (SIDE - 1) as f32).min(CELL_SIZE - 0.01);
    for (n, px) in out.chunks_exact_mut(3).enumerate() {
        px.copy_from_slice(&color(land.height_at(at(n % SIDE), at(SIDE - 1 - n / SIDE))));
    }
    out
}

pub fn pack(w: &World) -> Vec<u8> {
    let mut cells: Vec<_> = w.real_lands().collect();
    cells.sort_by_key(|(g, _)| **g);
    let mut out = Vec::with_capacity(4 + cells.len() * (8 + SIDE * SIDE * 3));
    out.extend((cells.len() as u32).to_le_bytes());
    for (g, land) in cells {
        out.extend(g.0.to_le_bytes());
        out.extend(g.1.to_le_bytes());
        out.extend(cell(land));
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn heights_take_the_games_colors() {
        assert_eq!(color(-16384.0), [24, 36, 33]);
        assert_eq!(color(-90000.0), [24, 36, 33]);
        assert_eq!(color(0.0), [66, 48, 33]);
        assert_eq!(color(1638.0), [40, 29, 20]);
        assert_eq!(color(16384.0), [5, 5, 5]);
    }
}
