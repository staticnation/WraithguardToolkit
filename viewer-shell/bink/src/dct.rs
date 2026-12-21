//! The 8x8 inverse transform and the quantizer matrices.

use crate::tables::{
    INTER_CORRECTIONS, INTER_Q15, INTRA_CORRECTIONS, INTRA_Q15, QUANT_SCALES,
};

/// Rounds `n / d` to nearest, halves up.
fn rdiv(n: u64, d: u64) -> u64 {
    (2 * n + d) / (2 * d)
}

/// The 16 intra and 16 inter quantizer matrices (16.16 fixed point), built from the
/// compact form in `tables.rs`.
pub struct Quant {
    pub intra: [[i32; 64]; 16],
    pub inter: [[i32; 64]; 16],
}

impl Quant {
    pub fn new() -> Quant {
        let mut intra = [[0i32; 64]; 16];
        let mut inter = [[0i32; 64]; 16];
        for q in 0..16 {
            let (n, d) = QUANT_SCALES[q];
            for i in 0..64 {
                intra[q][i] = rdiv(INTRA_Q15[i] as u64 * n, d * 44) as i32;
                inter[q][i] = rdiv(INTER_Q15[i] as u64 * n, d * 44) as i32;
            }
        }
        for &(at, delta) in INTRA_CORRECTIONS.iter() {
            let (q, i) = (at as usize / 64, at as usize % 64);
            intra[q][i] += delta as i32;
        }
        for &(at, delta) in INTER_CORRECTIONS.iter() {
            let (q, i) = (at as usize / 64, at as usize % 64);
            inter[q][i] += delta as i32;
        }
        Quant { intra, inter }
    }
}

impl Default for Quant {
    fn default() -> Self {
        Quant::new()
    }
}

// Fixed-point constants of the transform (11 fractional bits): sqrt(2), the sine-ish
// and cosine-ish rotation terms of the odd half.
const A1: i32 = 2896;
const A2: i32 = 2217;
const A3: i32 = 3784;
const A4: i32 = -5352;

fn mul(x: i32, y: i32) -> i32 {
    x.wrapping_mul(y) >> 11
}

/// One 8-point inverse transform. `s` are the eight inputs; returns the eight outputs.
fn idct8(s: [i32; 8]) -> [i32; 8] {
    let a0 = s[0].wrapping_add(s[4]);
    let a1 = s[0].wrapping_sub(s[4]);
    let a2 = s[2].wrapping_add(s[6]);
    let a3 = mul(A1, s[2].wrapping_sub(s[6]));
    let a4 = s[5].wrapping_add(s[3]);
    let a5 = s[5].wrapping_sub(s[3]);
    let a6 = s[1].wrapping_add(s[7]);
    let a7 = s[1].wrapping_sub(s[7]);
    let b0 = a4.wrapping_add(a6);
    let b1 = mul(A3, a5.wrapping_add(a7));
    let b2 = mul(A4, a5).wrapping_sub(b0).wrapping_add(b1);
    let b3 = mul(A1, a6.wrapping_sub(a4)).wrapping_sub(b2);
    let b4 = mul(A2, a7).wrapping_add(b3).wrapping_sub(b1);
    [
        a0.wrapping_add(a2).wrapping_add(b0),
        a1.wrapping_add(a3).wrapping_sub(a2).wrapping_add(b2),
        a1.wrapping_sub(a3).wrapping_add(a2).wrapping_add(b3),
        a0.wrapping_sub(a2).wrapping_sub(b4),
        a0.wrapping_sub(a2).wrapping_add(b4),
        a1.wrapping_sub(a3).wrapping_add(a2).wrapping_sub(b3),
        a1.wrapping_add(a3).wrapping_sub(a2).wrapping_sub(b2),
        a0.wrapping_add(a2).wrapping_sub(b0),
    ]
}

/// The 2-D inverse transform of a row-major 8x8 block: columns first, then rows, the row
/// pass rounding down by 8 bits. The result is in pixel units (before clamping).
pub fn idct(block: &mut [i32; 64]) {
    let mut tmp = [0i32; 64];
    for c in 0..8 {
        let col = idct8([
            block[c],
            block[8 + c],
            block[16 + c],
            block[24 + c],
            block[32 + c],
            block[40 + c],
            block[48 + c],
            block[56 + c],
        ]);
        for (r, v) in col.iter().enumerate() {
            tmp[r * 8 + c] = *v;
        }
    }
    for r in 0..8 {
        let mut row = [0i32; 8];
        row.copy_from_slice(&tmp[r * 8..r * 8 + 8]);
        let out = idct8(row);
        for (c, v) in out.iter().enumerate() {
            block[r * 8 + c] = v.wrapping_add(0x7F) >> 8;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn checksum(set: &[[i32; 64]; 16]) -> u32 {
        let mut sum: u32 = 0;
        for lvl in set.iter() {
            for v in lvl.iter() {
                for b in (*v as u32).to_le_bytes() {
                    sum = sum.wrapping_mul(31).wrapping_add(b as u32);
                }
            }
        }
        sum
    }

    /// Checksums over the 16 x 64 values of each matrix set (as 32-bit little-endian
    /// bytes), computed over the tables as they sit in `binkw32.dll` at 0x30048d70 (intra)
    /// and 0x3004ad80 (inter).
    #[test]
    fn quant_matrices_match_the_dlls_tables() {
        let q = Quant::new();
        assert_eq!(checksum(&q.intra), 1870075105);
        assert_eq!(checksum(&q.inter), 2250223422);
    }

    #[test]
    fn a_dc_only_block_is_flat() {
        let mut b = [0i32; 64];
        b[0] = 100 * 32;
        idct(&mut b);
        // 3200 / 256 rounds to 13 across the whole block
        assert!(b.iter().all(|&v| v == b[0]));
        assert_eq!(b[0], (3200 + 0x7F) >> 8);
    }

    #[test]
    fn the_transform_is_linear_enough_to_be_symmetric() {
        // A horizontal-only frequency gives rows that are identical and columns that vary.
        let mut b = [0i32; 64];
        b[1] = 4096;
        idct(&mut b);
        for r in 1..8 {
            assert_eq!(&b[r * 8..r * 8 + 8], &b[0..8]);
        }
        assert!(b[0] > b[7]);
    }
}
