//! The 16 fixed Huffman trees and the way a stream picks the order of a tree's symbols.
//!
//! Each of the 16 trees is a prefix code over 16 codes, listed by `TREE_LENS` and
//! `TREE_BITS` (codes are read least-significant bit first). A decoded code is an index
//! 0 to 15; a stream then maps that index to a symbol through a permutation it sends
//! at the start of each plane, so the same tree shape can serve different statistics.

use crate::bits::BitReader;
use crate::error::{BinkError, Result};
use crate::tables::{TREE_BITS, TREE_LENS};

/// The longest code in any tree.
const MAX_LEN: u32 = 7;

/// One tree choice and its symbol permutation, as read from the stream.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Tree {
    /// Which of the 16 fixed trees (0 to 15).
    pub shape: u8,
    /// Code index to symbol.
    pub symbols: [u8; 16],
}

impl Default for Tree {
    fn default() -> Self {
        Tree {
            shape: 0,
            symbols: identity(),
        }
    }
}

fn identity() -> [u8; 16] {
    let mut a = [0u8; 16];
    for (i, v) in a.iter_mut().enumerate() {
        *v = i as u8;
    }
    a
}

/// Lookup tables for the 16 shapes: for each `MAX_LEN` bits of lookahead, the code index
/// and its length.
pub struct Luts {
    index: [[u8; 1 << MAX_LEN]; 16],
    len: [[u8; 1 << MAX_LEN]; 16],
}

impl Luts {
    pub fn new() -> Luts {
        let mut index = [[0u8; 1 << MAX_LEN]; 16];
        let mut len = [[0u8; 1 << MAX_LEN]; 16];
        for shape in 0..16 {
            for code in 0..16 {
                let l = TREE_LENS[shape][code] as u32;
                let bits = TREE_BITS[shape][code] as usize;
                if l == 0 || l > MAX_LEN {
                    continue;
                }
                let mut x = bits;
                while x < (1 << MAX_LEN) {
                    index[shape][x] = code as u8;
                    len[shape][x] = l as u8;
                    x += 1 << l;
                }
            }
        }
        Luts { index, len }
    }

    /// Reads one symbol of `tree`.
    pub fn decode(&self, br: &mut BitReader, tree: &Tree) -> Result<u8> {
        let x = br.peek(MAX_LEN) as usize;
        let shape = (tree.shape & 15) as usize;
        let l = self.len[shape][x];
        if l == 0 {
            return Err(BinkError::Corrupt("huffman code"));
        }
        br.skip(l as u32)?;
        Ok(tree.symbols[(self.index[shape][x] & 15) as usize])
    }
}

impl Default for Luts {
    fn default() -> Self {
        Luts::new()
    }
}

/// Merges two sorted-by-the-stream runs of `size` entries: for each output slot one bit
/// says which run supplies the next entry (0 the first, 1 the second); when one run runs
/// out the other is copied.
fn merge(br: &mut BitReader, dst: &mut [u8], a: &[u8], b: &[u8]) -> Result<()> {
    let (mut i, mut j, mut k) = (0, 0, 0);
    while i < a.len() && j < b.len() {
        if br.bit()? {
            dst[k] = b[j];
            j += 1;
        } else {
            dst[k] = a[i];
            i += 1;
        }
        k += 1;
    }
    while i < a.len() {
        dst[k] = a[i];
        i += 1;
        k += 1;
    }
    while j < b.len() {
        dst[k] = b[j];
        j += 1;
        k += 1;
    }
    Ok(())
}

/// Reads a tree choice and its symbol order from the stream.
///
/// A 4-bit shape number comes first. Shape 0 keeps the identity order. Otherwise one bit
/// picks how the order is sent: either an explicit list (a 3-bit count less one, then that
/// many 4-bit symbols, the symbols not named following in ascending order), or a merge
/// sort driven by the stream (a 2-bit pass count, each pass merging neighboring runs whose
/// length doubles per pass, one bit per output slot).
pub fn read_tree(br: &mut BitReader) -> Result<Tree> {
    let shape = br.read(4)? as u8;
    if shape == 0 {
        return Ok(Tree::default());
    }
    let mut cur = identity();
    if br.bit()? {
        let named = br.read(3)? as usize + 1;
        let mut used = [false; 16];
        let mut order = [0u8; 16];
        let mut n = 0;
        for _ in 0..named {
            let s = br.read(4)? as usize;
            used[s] = true;
            order[n] = s as u8;
            n += 1;
        }
        // Repeated symbols leave the list short of 16; the unnamed ones fill the rest.
        for (s, u) in used.iter().enumerate() {
            if !u && n < 16 {
                order[n] = s as u8;
                n += 1;
            }
        }
        // A repeated name makes fewer than 16 distinct symbols; pad deterministically.
        while n < 16 {
            order[n] = order[n - 1];
            n += 1;
        }
        cur = order;
    } else {
        let passes = br.read(2)? as usize + 1;
        let mut next = [0u8; 16];
        for pass in 0..passes {
            let size = 1usize << pass;
            let mut t = 0;
            while t < 16 {
                let (a_end, b_end) = (t + size, (t + 2 * size).min(16));
                let (a, b) = (cur[t..a_end].to_vec(), cur[a_end..b_end].to_vec());
                merge(br, &mut next[t..b_end], &a, &b)?;
                t += 2 * size;
            }
            std::mem::swap(&mut cur, &mut next);
        }
    }
    Ok(Tree {
        shape,
        symbols: cur,
    })
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;

    /// Writes bits least-significant first, like the reader reads them.
    #[derive(Default)]
    pub(crate) struct BitWriter {
        pub bytes: Vec<u8>,
        bitpos: usize,
    }

    impl BitWriter {
        pub fn put(&mut self, value: u32, n: u32) {
            for i in 0..n {
                if self.bitpos & 7 == 0 {
                    self.bytes.push(0);
                }
                let bit = ((value >> i) & 1) as u8;
                let last = self.bytes.len() - 1;
                self.bytes[last] |= bit << (self.bitpos % 8);
                self.bitpos += 1;
            }
        }
        pub fn finish(mut self) -> Vec<u8> {
            while self.bytes.len() & 3 != 0 || self.bytes.len() < 8 {
                self.bytes.push(0);
            }
            self.bytes
        }
    }

    #[test]
    fn every_tree_is_a_complete_prefix_code() {
        for (shape, lens) in TREE_LENS.iter().enumerate() {
            let kraft: u32 = lens.iter().map(|&l| 1u32 << (MAX_LEN - l as u32)).sum();
            assert_eq!(kraft, 1 << MAX_LEN, "tree {shape}");
        }
    }

    #[test]
    fn decoding_inverts_the_code_table() {
        let luts = Luts::new();
        for shape in 0..16u8 {
            let tree = Tree {
                shape,
                symbols: identity(),
            };
            for code in 0..16usize {
                let mut w = BitWriter::default();
                w.put(TREE_BITS[shape as usize][code] as u32, TREE_LENS[shape as usize][code] as u32);
                w.put(0b101_0101, 7);
                let bytes = w.finish();
                let mut br = BitReader::new(&bytes);
                assert_eq!(luts.decode(&mut br, &tree).unwrap(), code as u8);
                assert_eq!(br.position(), TREE_LENS[shape as usize][code] as usize);
            }
        }
    }

    #[test]
    fn shape_zero_is_the_identity() {
        let mut w = BitWriter::default();
        w.put(0, 4);
        let bytes = w.finish();
        let t = read_tree(&mut BitReader::new(&bytes)).unwrap();
        assert_eq!(t, Tree::default());
    }

    #[test]
    fn an_explicit_order_lists_then_fills_ascending() {
        let mut w = BitWriter::default();
        w.put(5, 4); // shape 5
        w.put(1, 1); // explicit
        w.put(2, 3); // three symbols named
        for s in [9u32, 2, 15] {
            w.put(s, 4);
        }
        let bytes = w.finish();
        let t = read_tree(&mut BitReader::new(&bytes)).unwrap();
        assert_eq!(t.shape, 5);
        assert_eq!(&t.symbols[..3], &[9, 2, 15]);
        assert_eq!(&t.symbols[3..], &[0, 1, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14]);
    }

    #[test]
    fn the_merge_order_with_all_zero_bits_keeps_the_identity() {
        let mut w = BitWriter::default();
        w.put(3, 4);
        w.put(0, 1); // merge mode
        w.put(3, 2); // four passes
        let bytes = w.finish();
        let t = read_tree(&mut BitReader::new(&bytes)).unwrap();
        assert_eq!(t.symbols, identity());
    }

    #[test]
    fn the_merge_order_with_all_one_bits_swaps_neighbors_then_runs() {
        // One pass of all-ones: each pair is emitted second-first.
        let mut w = BitWriter::default();
        w.put(3, 4);
        w.put(0, 1);
        w.put(0, 2); // one pass
        for _ in 0..8 {
            w.put(1, 1); // second run first; the first run is copied after
        }
        let bytes = w.finish();
        let t = read_tree(&mut BitReader::new(&bytes)).unwrap();
        assert_eq!(&t.symbols[..4], &[1, 0, 3, 2]);
    }

    #[test]
    fn a_short_stream_is_an_error() {
        let mut br = BitReader::new(&[]);
        assert!(read_tree(&mut br).is_err());
    }
}
