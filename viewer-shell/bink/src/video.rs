//! The video decoder: planes of 8x8 blocks, each coded as one of ten block types, with
//! the per-block side data (types, colors, offsets, DC values, run lengths) sent in
//! "bundles" that are refilled row by row.

use crate::bits::BitReader;
use crate::dct::{idct, Quant};
use crate::error::{BinkError, Result};
use crate::huff::{read_tree, Luts, Tree};
use crate::tables::{PATTERNS, SCAN};

const SKIP: u8 = 0;
const SCALED: u8 = 1;
const MOTION: u8 = 2;
const RUN: u8 = 3;
const RESIDUE: u8 = 4;
const INTRA: u8 = 5;
const FILL: u8 = 6;
const INTER: u8 = 7;
const PATTERN: u8 = 8;
const RAW: u8 = 9;

// Bundle numbers, in the order the stream sends and refills them.
const B_TYPES: usize = 0;
const B_SUB_TYPES: usize = 1;
const B_COLORS: usize = 2;
const B_PATTERN: usize = 3;
const B_X_OFF: usize = 4;
const B_Y_OFF: usize = 5;
const B_INTRA_DC: usize = 6;
const B_INTER_DC: usize = 7;
const B_RUN: usize = 8;
const BUNDLES: usize = 9;

/// The run lengths a block-type value 12 to 15 stands for.
const TYPE_RUNS: [usize; 4] = [4, 8, 12, 32];
/// A bundle never holds more values than this (a damaged length cannot make memory grow).
const BUNDLE_LIMIT: usize = 1 << 17;
/// Bits of the first DC value of a row.
const DC_START_BITS: u32 = 11;

fn log2(v: u32) -> u32 {
    31 - v.max(1).leading_zeros()
}

/// One 8-bit-per-sample plane, padded to whole 16x16 areas so blocks and scaled blocks
/// never leave it.
#[derive(Clone)]
pub struct Plane {
    pub stride: usize,
    pub rows: usize,
    pub data: Vec<u8>,
}

impl Plane {
    fn new(w: usize, h: usize) -> Plane {
        let stride = (w + 15) & !15;
        let rows = (h + 15) & !15;
        Plane {
            stride,
            rows,
            data: vec![0; stride * rows],
        }
    }

    fn load(&self, x: usize, y: usize) -> Result<[u8; 64]> {
        let mut out = [0u8; 64];
        for r in 0..8 {
            let at = (y + r) * self.stride + x;
            let src = self
                .data
                .get(at..at + 8)
                .ok_or(BinkError::Corrupt("block outside the plane"))?;
            out[r * 8..r * 8 + 8].copy_from_slice(src);
        }
        Ok(out)
    }

    fn store(&mut self, x: usize, y: usize, b: &[u8; 64]) -> Result<()> {
        for r in 0..8 {
            let at = (y + r) * self.stride + x;
            let dst = self
                .data
                .get_mut(at..at + 8)
                .ok_or(BinkError::Corrupt("block outside the plane"))?;
            dst.copy_from_slice(&b[r * 8..r * 8 + 8]);
        }
        Ok(())
    }

    /// Writes an 8x8 block doubled to 16x16.
    fn store_scaled(&mut self, x: usize, y: usize, b: &[u8; 64]) -> Result<()> {
        for r in 0..16 {
            let at = (y + r) * self.stride + x;
            let dst = self
                .data
                .get_mut(at..at + 16)
                .ok_or(BinkError::Corrupt("block outside the plane"))?;
            for (c, d) in dst.iter_mut().enumerate() {
                *d = b[(r / 2) * 8 + c / 2];
            }
        }
        Ok(())
    }

    /// An 8x8 block of the reference picture displaced by (dx, dy).
    fn load_displaced(&self, x: usize, y: usize, dx: i32, dy: i32) -> Result<[u8; 64]> {
        let sx = x as i64 + dx as i64;
        let sy = y as i64 + dy as i64;
        if sx < 0 || sy < 0 || sx as usize + 8 > self.stride || sy as usize + 8 > self.rows {
            return Err(BinkError::Corrupt("motion vector leaves the picture"));
        }
        self.load(sx as usize, sy as usize)
    }
}

/// One bundle: a queue of values decoded ahead and consumed block by block.
#[derive(Default)]
struct Bundle {
    tree: Tree,
    len_bits: u32,
    vals: Vec<i32>,
    pos: usize,
    /// Set when a refill announced no values: the stream sends nothing more for this
    /// bundle in this plane.
    finished: bool,
}

impl Bundle {
    /// True when the values of the last refill are used up and the next row must refill.
    fn needs_refill(&self) -> bool {
        !self.finished && self.pos >= self.vals.len()
    }

    fn reset(&mut self) {
        self.vals.clear();
        self.pos = 0;
        self.finished = false;
    }

    fn next(&mut self) -> Result<i32> {
        let v = *self
            .vals
            .get(self.pos)
            .ok_or(BinkError::Corrupt("a bundle ran out of values"))?;
        self.pos += 1;
        Ok(v)
    }

    fn push_n(&mut self, v: i32, n: usize) -> Result<()> {
        if self.vals.len() + n > BUNDLE_LIMIT {
            return Err(BinkError::Corrupt("bundle too long"));
        }
        self.vals.extend(std::iter::repeat_n(v, n));
        Ok(())
    }
}

/// The decoder state for one video stream.
pub struct VideoDecoder {
    revision: u8,
    width: usize,
    height: usize,
    alpha: bool,
    gray: bool,
    luts: Luts,
    quant: Quant,
    /// Planes of the picture being decoded and of the one before: alpha (when present),
    /// then Y, U, V.
    cur: Vec<Plane>,
    prev: Vec<Plane>,
}

impl VideoDecoder {
    pub fn new(revision: u8, width: u32, height: u32, alpha: bool, gray: bool) -> VideoDecoder {
        let (w, h) = (width as usize, height as usize);
        let (cw, ch) = (w.div_ceil(2), h.div_ceil(2));
        let mut planes = Vec::new();
        if alpha {
            planes.push(Plane::new(w, h));
        }
        planes.push(Plane::new(w, h));
        planes.push(Plane::new(cw, ch));
        planes.push(Plane::new(cw, ch));
        VideoDecoder {
            revision,
            width: w,
            height: h,
            alpha,
            gray,
            luts: Luts::new(),
            quant: Quant::new(),
            prev: planes.clone(),
            cur: planes,
        }
    }

    /// Forgets the previous picture (a seek to a keyframe starts from nothing).
    pub fn reset(&mut self) {
        for p in self.prev.iter_mut().chain(self.cur.iter_mut()) {
            p.data.fill(0);
        }
    }

    /// Decodes one frame's video data into the current picture; on success the picture
    /// becomes the reference for the next frame. On an error the reference is unchanged.
    pub fn decode(&mut self, video: &[u8]) -> Result<()> {
        let mut br = BitReader::new(video);
        let planes = self.cur.len();
        let first_color = usize::from(self.alpha);
        // From revision `i` a word precedes the alpha plane and another precedes the
        // luma plane (it gives the size of the plane that follows it); the chroma planes
        // follow without one.
        for p in 0..planes {
            if self.gray && p > first_color {
                break;
            }
            if self.revision >= b'i' && p <= first_color {
                br.skip(32)?;
            }
            let chroma = p > first_color;
            // From revision `h` the stream sends the V plane before the U plane.
            let slot = if self.revision >= b'h' && chroma {
                first_color + 3 - (p - first_color)
            } else {
                p
            };
            self.decode_plane(&mut br, slot, chroma)?;
            br.align32()?;
        }
        if self.gray {
            for p in self.cur.iter_mut().skip(first_color + 1) {
                p.data.fill(128);
            }
        }
        std::mem::swap(&mut self.cur, &mut self.prev);
        // `prev` is now the finished picture; `cur` holds the one before and is rewritten
        // wholesale by the next decode (every block of every plane is stored).
        Ok(())
    }

    /// The finished picture's planes: alpha (if any), Y, U, V.
    pub fn picture(&self) -> &[Plane] {
        &self.prev
    }

    pub fn has_alpha(&self) -> bool {
        self.alpha
    }

    fn decode_plane(&mut self, br: &mut BitReader, p: usize, chroma: bool) -> Result<()> {
        let (pw, ph) = if chroma {
            (self.width.div_ceil(2), self.height.div_ceil(2))
        } else {
            (self.width, self.height)
        };
        let bw = pw.div_ceil(8);
        let bh = ph.div_ceil(8);
        let wide = ((self.width + 7) & !7).max(8) as u32;

        let mut b: [Bundle; BUNDLES] = Default::default();
        b[B_TYPES].len_bits = log2((wide >> 3) + 511) + 1;
        b[B_SUB_TYPES].len_bits = log2((wide >> 4) + 511) + 1;
        b[B_COLORS].len_bits = log2(bw as u32 * 64 + 511) + 1;
        let dc_x_len = log2((wide >> 3) + 511) + 1;
        b[B_INTRA_DC].len_bits = dc_x_len;
        b[B_INTER_DC].len_bits = dc_x_len;
        b[B_X_OFF].len_bits = dc_x_len;
        b[B_Y_OFF].len_bits = dc_x_len;
        b[B_PATTERN].len_bits = log2((bw as u32) * 8 + 511) + 1;
        b[B_RUN].len_bits = log2(bw as u32 * 48 + 511) + 1;

        let mut col_high = [Tree::default(); 16];
        let mut col_last = 0usize;
        for (i, bundle) in b.iter_mut().enumerate() {
            if i == B_COLORS {
                for t in col_high.iter_mut() {
                    *t = read_tree(br)?;
                }
                col_last = 0;
            }
            if i != B_INTRA_DC && i != B_INTER_DC {
                bundle.tree = read_tree(br)?;
            }
            bundle.reset();
        }

        for by in 0..bh {
            self.refill_types(br, &mut b[B_TYPES])?;
            self.refill_types(br, &mut b[B_SUB_TYPES])?;
            self.refill_colors(br, &mut b[B_COLORS], &col_high, &mut col_last)?;
            self.refill_patterns(br, &mut b[B_PATTERN])?;
            self.refill_motion(br, &mut b[B_X_OFF])?;
            self.refill_motion(br, &mut b[B_Y_OFF])?;
            self.refill_dc(br, &mut b[B_INTRA_DC], false)?;
            self.refill_dc(br, &mut b[B_INTER_DC], true)?;
            self.refill_runs(br, &mut b[B_RUN])?;

            let mut bx = 0;
            while bx < bw {
                let kind = b[B_TYPES].next()? as u8;
                // A scaled block on an odd row is the lower half of the one above.
                if by & 1 == 1 && kind == SCALED {
                    bx += 2;
                    continue;
                }
                let (x, y) = (bx * 8, by * 8);
                match kind {
                    SKIP => {
                        let blk = self.prev[p].load(x, y)?;
                        self.cur[p].store(x, y, &blk)?;
                    }
                    SCALED => {
                        let sub = b[B_SUB_TYPES].next()? as u8;
                        let blk = self.plain_block(br, &mut b, sub, x, y, p)?;
                        self.cur[p].store_scaled(x, y, &blk)?;
                        bx += 1;
                    }
                    MOTION => {
                        let dx = b[B_X_OFF].next()?;
                        let dy = b[B_Y_OFF].next()?;
                        let blk = self.prev[p].load_displaced(x, y, dx, dy)?;
                        self.cur[p].store(x, y, &blk)?;
                    }
                    RESIDUE => {
                        let dx = b[B_X_OFF].next()?;
                        let dy = b[B_Y_OFF].next()?;
                        let mut blk = self.prev[p].load_displaced(x, y, dx, dy)?;
                        let masks = br.read(7)? as i32;
                        let mut res = [0i32; 64];
                        read_residue(br, &mut res, masks)?;
                        for (px, r) in blk.iter_mut().zip(res.iter()) {
                            // The residue is added without clamping (it wraps).
                            *px = (*px as i32 + r) as u8;
                        }
                        self.cur[p].store(x, y, &blk)?;
                    }
                    INTRA => {
                        let mut coef = [0i32; 64];
                        coef[0] = b[B_INTRA_DC].next()?;
                        self.read_dct(br, &mut coef, false)?;
                        idct(&mut coef);
                        let mut blk = [0u8; 64];
                        for (px, c) in blk.iter_mut().zip(coef.iter()) {
                            *px = (*c).clamp(0, 255) as u8;
                        }
                        self.cur[p].store(x, y, &blk)?;
                    }
                    INTER => {
                        let dx = b[B_X_OFF].next()?;
                        let dy = b[B_Y_OFF].next()?;
                        let mut blk = self.prev[p].load_displaced(x, y, dx, dy)?;
                        let mut coef = [0i32; 64];
                        coef[0] = b[B_INTER_DC].next()?;
                        self.read_dct(br, &mut coef, true)?;
                        idct(&mut coef);
                        // Like the residue, the inter block's transform output wraps.
                        for (px, c) in blk.iter_mut().zip(coef.iter()) {
                            *px = (*px as i32 + c) as u8;
                        }
                        self.cur[p].store(x, y, &blk)?;
                    }
                    RUN | FILL | PATTERN | RAW => {
                        let blk = self.plain_block(br, &mut b, kind, x, y, p)?;
                        self.cur[p].store(x, y, &blk)?;
                    }
                    _ => return Err(BinkError::Corrupt("unknown block type")),
                }
                bx += 1;
            }
        }
        Ok(())
    }

    /// The block types that can also sit inside a scaled block: run, intra, fill, pattern
    /// and raw (they produce an 8x8 block without reference to the previous picture).
    fn plain_block(
        &self,
        br: &mut BitReader,
        b: &mut [Bundle; BUNDLES],
        kind: u8,
        _x: usize,
        _y: usize,
        _p: usize,
    ) -> Result<[u8; 64]> {
        let mut out = [0u8; 64];
        match kind {
            RUN => {
                let scan = &PATTERNS[br.read(4)? as usize];
                let mut i = 0usize;
                loop {
                    let run = b[B_RUN].next()? as usize + 1;
                    if i + run > 64 {
                        return Err(BinkError::Corrupt("run block overruns"));
                    }
                    if br.bit()? {
                        let v = b[B_COLORS].next()? as u8;
                        for k in i..i + run {
                            out[scan[k] as usize] = v;
                        }
                    } else {
                        for k in i..i + run {
                            out[scan[k] as usize] = b[B_COLORS].next()? as u8;
                        }
                    }
                    i += run;
                    if i >= 63 {
                        break;
                    }
                }
                if i == 63 {
                    out[scan[63] as usize] = b[B_COLORS].next()? as u8;
                }
            }
            INTRA => {
                let mut coef = [0i32; 64];
                coef[0] = b[B_INTRA_DC].next()?;
                self.read_dct(br, &mut coef, false)?;
                idct(&mut coef);
                for (px, c) in out.iter_mut().zip(coef.iter()) {
                    *px = (*c).clamp(0, 255) as u8;
                }
            }
            FILL => {
                let v = b[B_COLORS].next()? as u8;
                out.fill(v);
            }
            PATTERN => {
                let c0 = b[B_COLORS].next()? as u8;
                let c1 = b[B_COLORS].next()? as u8;
                for r in 0..8 {
                    let bits = b[B_PATTERN].next()? as u32;
                    for c in 0..8 {
                        out[r * 8 + c] = if (bits >> c) & 1 == 1 { c1 } else { c0 };
                    }
                }
            }
            RAW => {
                for v in out.iter_mut() {
                    *v = b[B_COLORS].next()? as u8;
                }
            }
            _ => return Err(BinkError::Corrupt("block type not allowed here")),
        }
        Ok(out)
    }

    // ---- bundle refills -------------------------------------------------------------

    /// Block types and sub-block types: a count, then either one repeated 4-bit value or
    /// symbols from the tree where 12 to 15 repeat the last value 4, 8, 12 or 32 times.
    fn refill_types(&self, br: &mut BitReader, b: &mut Bundle) -> Result<()> {
        if !b.needs_refill() {
            return Ok(());
        }
        b.reset();
        let n = br.read(b.len_bits)? as usize;
        if n == 0 {
            b.finished = true;
            return Ok(());
        }
        if n == 0 {
            return Ok(());
        }
        if br.bit()? {
            let v = br.read(4)? as i32;
            b.push_n(v, n)?;
        } else {
            let mut last = 0i32;
            while b.vals.len() < n {
                let s = self.luts.decode(br, &b.tree)? as usize;
                if s < 12 {
                    last = s as i32;
                    b.push_n(last, 1)?;
                } else {
                    b.push_n(last, TYPE_RUNS[s - 12])?;
                }
            }
        }
        Ok(())
    }

    /// Colors: each value is a high nibble chosen through one of 16 trees by the previous
    /// high nibble, then a low nibble from the bundle's own tree.
    fn refill_colors(
        &self,
        br: &mut BitReader,
        b: &mut Bundle,
        high: &[Tree; 16],
        last: &mut usize,
    ) -> Result<()> {
        if !b.needs_refill() {
            return Ok(());
        }
        b.reset();
        let n = br.read(b.len_bits)? as usize;
        if n == 0 {
            b.finished = true;
            return Ok(());
        }
        if n == 0 {
            return Ok(());
        }
        if br.bit()? {
            *last = self.luts.decode(br, &high[*last & 15])? as usize;
            let lo = self.luts.decode(br, &b.tree)? as i32;
            b.push_n(((*last as i32) << 4) | lo, n)?;
        } else {
            for _ in 0..n {
                *last = self.luts.decode(br, &high[*last & 15])? as usize;
                let lo = self.luts.decode(br, &b.tree)? as i32;
                b.push_n(((*last as i32) << 4) | lo, 1)?;
            }
        }
        Ok(())
    }

    /// Patterns: each value is two tree symbols, low nibble first.
    fn refill_patterns(&self, br: &mut BitReader, b: &mut Bundle) -> Result<()> {
        if !b.needs_refill() {
            return Ok(());
        }
        b.reset();
        let n = br.read(b.len_bits)? as usize;
        if n == 0 {
            b.finished = true;
            return Ok(());
        }
        for _ in 0..n {
            let lo = self.luts.decode(br, &b.tree)? as i32;
            let hi = self.luts.decode(br, &b.tree)? as i32;
            b.push_n(lo | (hi << 4), 1)?;
        }
        Ok(())
    }

    /// Motion offsets: either one repeated signed 4-bit value, or tree symbols each
    /// followed by a sign bit when nonzero.
    fn refill_motion(&self, br: &mut BitReader, b: &mut Bundle) -> Result<()> {
        if !b.needs_refill() {
            return Ok(());
        }
        b.reset();
        let n = br.read(b.len_bits)? as usize;
        if n == 0 {
            b.finished = true;
            return Ok(());
        }
        if n == 0 {
            return Ok(());
        }
        if br.bit()? {
            let mut v = br.read(4)? as i32;
            if v != 0 && br.bit()? {
                v = -v;
            }
            b.push_n(v, n)?;
        } else {
            for _ in 0..n {
                let mut v = self.luts.decode(br, &b.tree)? as i32;
                if v != 0 && br.bit()? {
                    v = -v;
                }
                b.push_n(v, 1)?;
            }
        }
        Ok(())
    }

    /// DC values: a first value, then groups of up to 8 deltas, each group with its own
    /// 4-bit width (0 repeats the running value).
    fn refill_dc(&self, br: &mut BitReader, b: &mut Bundle, signed: bool) -> Result<()> {
        if !b.needs_refill() {
            return Ok(());
        }
        b.reset();
        let n = br.read(b.len_bits)? as usize;
        if n == 0 {
            b.finished = true;
            return Ok(());
        }
        if n == 0 {
            return Ok(());
        }
        let mut v = br.read(DC_START_BITS - u32::from(signed))? as i32;
        if signed && v != 0 && br.bit()? {
            v = -v;
        }
        b.push_n(v, 1)?;
        let rest = n - 1;
        let mut done = 0;
        while done < rest {
            let group = (rest - done).min(8);
            let width = br.read(4)?;
            if width != 0 {
                for _ in 0..group {
                    let mut d = br.read(width)? as i32;
                    if d != 0 && br.bit()? {
                        d = -d;
                    }
                    v = (v + d) as i16 as i32;
                    b.push_n(v, 1)?;
                }
            } else {
                b.push_n(v, group)?;
            }
            done += group;
        }
        Ok(())
    }

    /// Run lengths: one repeated 4-bit value or tree symbols.
    fn refill_runs(&self, br: &mut BitReader, b: &mut Bundle) -> Result<()> {
        if !b.needs_refill() {
            return Ok(());
        }
        b.reset();
        let n = br.read(b.len_bits)? as usize;
        if n == 0 {
            b.finished = true;
            return Ok(());
        }
        if n == 0 {
            return Ok(());
        }
        if br.bit()? {
            let v = br.read(4)? as i32;
            b.push_n(v, n)?;
        } else {
            for _ in 0..n {
                let v = self.luts.decode(br, &b.tree)? as i32;
                b.push_n(v, 1)?;
            }
        }
        Ok(())
    }

    // ---- coefficients ---------------------------------------------------------------

    /// Reads the AC coefficients of an intra or inter block into `coef` (row-major),
    /// dequantizes every coefficient set including the DC already in `coef[0]`, and
    /// leaves the block ready for the inverse transform.
    fn read_dct(&self, br: &mut BitReader, coef: &mut [i32; 64], inter: bool) -> Result<()> {
        let mut list = CoefList::new(&[(4, 0), (24, 0), (44, 0), (1, 3), (2, 3), (3, 3)]);
        let mut set = [false; 64];
        set[0] = true;
        let mut bits = br.read(4)? as i32 - 1;
        while bits >= 0 {
            let mask = 1i32 << bits;
            let mut pos = list.start;
            while pos < list.end {
                let (c, mode) = list.at(pos)?;
                if (mode == 0 && c == 0) || !br.bit()? {
                    pos += 1;
                    continue;
                }
                match mode {
                    0 | 2 => {
                        if mode == 0 {
                            list.set(pos, c + 4, 1)?;
                        } else {
                            list.set(pos, 0, 0)?;
                            pos += 1;
                        }
                        for k in 0..4 {
                            let idx = c + k;
                            if br.bit()? {
                                list.push_front(idx, 3)?;
                            } else {
                                let v = read_coef_value(br, bits, mask)?;
                                put_coef(coef, &mut set, idx, v)?;
                            }
                        }
                    }
                    1 => {
                        list.set(pos, c, 2)?;
                        for k in 1..4 {
                            list.push_back(c + 4 * k, 2)?;
                        }
                    }
                    _ => {
                        let v = read_coef_value(br, bits, mask)?;
                        put_coef(coef, &mut set, c, v)?;
                        list.set(pos, 0, 0)?;
                        pos += 1;
                    }
                }
            }
            bits -= 1;
        }
        let q = br.read(4)? as usize;
        let matrix = if inter {
            &self.quant.inter[q]
        } else {
            &self.quant.intra[q]
        };
        for (idx, is_set) in set.iter().enumerate() {
            if *is_set {
                let at = SCAN[idx] as usize;
                coef[at] = ((coef[at] as i64 * matrix[at] as i64) >> 11) as i32;
            }
        }
        Ok(())
    }
}

fn read_coef_value(br: &mut BitReader, bits: i32, mask: i32) -> Result<i32> {
    if bits == 0 {
        return Ok(1 - ((br.read(1)? as i32) << 1));
    }
    let mag = (br.read(bits as u32)? as i32) | mask;
    Ok(if br.bit()? { -mag } else { mag })
}

fn put_coef(coef: &mut [i32; 64], set: &mut [bool; 64], idx: i32, v: i32) -> Result<()> {
    let i = usize::try_from(idx)
        .ok()
        .filter(|&i| i < 64)
        .ok_or(BinkError::Corrupt("coefficient index"))?;
    coef[SCAN[i] as usize] = v;
    set[i] = true;
    Ok(())
}

/// A double-ended work list of (coefficient index, mode) pairs with room to grow at both
/// ends, as the coefficient coders need.
struct CoefList {
    coef: [i32; 160],
    mode: [u8; 160],
    start: usize,
    end: usize,
}

impl CoefList {
    fn new(initial: &[(i32, u8)]) -> CoefList {
        let mut l = CoefList {
            coef: [0; 160],
            mode: [0; 160],
            start: 80,
            end: 80,
        };
        for &(c, m) in initial {
            l.coef[l.end] = c;
            l.mode[l.end] = m;
            l.end += 1;
        }
        l
    }

    fn at(&self, pos: usize) -> Result<(i32, u8)> {
        match (self.coef.get(pos), self.mode.get(pos)) {
            (Some(c), Some(m)) => Ok((*c, *m)),
            _ => Err(BinkError::Corrupt("coefficient list")),
        }
    }

    fn set(&mut self, pos: usize, c: i32, m: u8) -> Result<()> {
        match (self.coef.get_mut(pos), self.mode.get_mut(pos)) {
            (Some(cs), Some(ms)) => {
                *cs = c;
                *ms = m;
                Ok(())
            }
            _ => Err(BinkError::Corrupt("coefficient list")),
        }
    }

    fn push_front(&mut self, c: i32, m: u8) -> Result<()> {
        if self.start == 0 {
            return Err(BinkError::Corrupt("coefficient list"));
        }
        self.start -= 1;
        let at = self.start;
        self.set(at, c, m)
    }

    fn push_back(&mut self, c: i32, m: u8) -> Result<()> {
        let at = self.end;
        self.set(at, c, m)?;
        self.end += 1;
        Ok(())
    }
}

/// Reads the residue of a residue block: magnitudes sent bit-plane by bit-plane from a
/// start plane the stream names, refining coefficients already found and discovering new
/// ones, until `budget` coefficient events (new values and refinements) are spent.
fn read_residue(br: &mut BitReader, block: &mut [i32; 64], mut budget: i32) -> Result<()> {
    let mut list = CoefList::new(&[(4, 0), (24, 0), (44, 0), (0, 2)]);
    let mut found: Vec<usize> = Vec::new();
    let planes = br.read(3)?;
    let mut mask = 1i32 << planes;
    while mask != 0 {
        for &at in &found {
            if !br.bit()? {
                continue;
            }
            if block[at] < 0 {
                block[at] -= mask;
            } else {
                block[at] += mask;
            }
            budget -= 1;
            if budget < 0 {
                return Ok(());
            }
        }
        let mut pos = list.start;
        while pos < list.end {
            let (c, mode) = list.at(pos)?;
            if (c == 0 && mode == 0) || !br.bit()? {
                pos += 1;
                continue;
            }
            match mode {
                0 | 2 => {
                    if mode == 0 {
                        list.set(pos, c + 4, 1)?;
                    } else {
                        list.set(pos, 0, 0)?;
                        pos += 1;
                    }
                    for k in 0..4 {
                        let idx = (c + k) as usize;
                        if br.bit()? {
                            list.push_front(c + k, 3)?;
                        } else {
                            let at = *SCAN.get(idx).ok_or(BinkError::Corrupt("residue index"))? as usize;
                            found.push(at);
                            block[at] = if br.bit()? { -mask } else { mask };
                            budget -= 1;
                            if budget < 0 {
                                return Ok(());
                            }
                        }
                    }
                }
                1 => {
                    list.set(pos, c, 2)?;
                    for k in 1..4 {
                        list.push_back(c + 4 * k, 2)?;
                    }
                }
                _ => {
                    let at = *SCAN
                        .get(c as usize)
                        .ok_or(BinkError::Corrupt("residue index"))? as usize;
                    found.push(at);
                    block[at] = if br.bit()? { -mask } else { mask };
                    list.set(pos, 0, 0)?;
                    pos += 1;
                    budget -= 1;
                    if budget < 0 {
                        return Ok(());
                    }
                }
            }
        }
        mask >>= 1;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::huff::tests::BitWriter;

    /// Writes the start of a plane: 23 trees of shape 0 (the identity order).
    fn trees(w: &mut BitWriter) {
        for _ in 0..23 {
            w.put(0, 4);
        }
    }

    /// A refill that announces no values.
    fn none(w: &mut BitWriter) {
        w.put(0, 10);
    }

    /// One plane of fill blocks (all of block type 6) with the given colors, in a picture
    /// whose bundles all use 10-bit counts (16 pixels wide or less).
    fn fill_plane(w: &mut BitWriter, colors: &[u8]) {
        trees(w);
        w.put(colors.len() as u32, 10); // block types: count
        w.put(1, 1); // one repeated value
        w.put(FILL as u32, 4);
        none(w); // sub-block types
        w.put(colors.len() as u32, 10); // colors: count
        w.put(0, 1); // each value coded
        for &c in colors {
            w.put((c >> 4) as u32, 4); // high nibble through its tree
            w.put((c & 15) as u32, 4); // low nibble
        }
        for _ in 0..6 {
            none(w); // patterns, x, y, intra dc, inter dc, runs
        }
    }

    /// The bytes of a finished plane, padded to a 32-bit boundary.
    fn bytes_of(w: BitWriter) -> Vec<u8> {
        let mut out = w.bytes;
        while out.len() & 3 != 0 {
            out.push(0);
        }
        out
    }

    #[test]
    fn a_hand_built_frame_of_fill_blocks_decodes_to_the_colors() {
        // a 16x16 picture: 2x2 luma blocks of 8x8, then V and U planes of one block each
        let mut luma = BitWriter::default();
        luma.put(0, 32); // the size word of revision i
        fill_plane(&mut luma, &[0x10, 0x20, 0xF0, 0x80]);
        let mut v = BitWriter::default();
        fill_plane(&mut v, &[0x90]);
        let mut u = BitWriter::default();
        fill_plane(&mut u, &[0x70]);
        let mut frame = bytes_of(luma);
        frame.extend(bytes_of(v));
        frame.extend(bytes_of(u));
        frame.extend([0u8; 8]);

        let mut d = VideoDecoder::new(b'i', 16, 16, false, false);
        d.decode(&frame).unwrap();
        let pic = d.picture();
        assert_eq!(pic.len(), 3);
        let y = &pic[0];
        assert_eq!(y.data[0], 0x10);
        assert_eq!(y.data[8], 0x20);
        assert_eq!(y.data[8 * y.stride], 0xF0);
        assert_eq!(y.data[8 * y.stride + 15], 0x80);
        // the stream sends V first from revision h on
        assert_eq!(pic[1].data[0], 0x70);
        assert_eq!(pic[2].data[0], 0x90);
    }

    #[test]
    fn garbage_never_panics() {
        let mut seed = 0x1234_5678u32;
        let mut next = || {
            seed = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
            (seed >> 24) as u8
        };
        for round in 0..60 {
            let len = 16 + round * 37;
            let data: Vec<u8> = (0..len).map(|_| next()).collect();
            let mut d = VideoDecoder::new(b'i', 64, 48, round % 3 == 0, round % 7 == 0);
            let _ = d.decode(&data);
            let _ = d.decode(&data);
        }
        let mut d = VideoDecoder::new(b'i', 33, 17, false, false);
        assert!(d.decode(&[]).is_err());
        assert!(d.decode(&[0; 4]).is_err());
    }

    #[test]
    fn bundle_with_no_values_is_finished_for_the_plane() {
        let mut b = Bundle::default();
        assert!(b.needs_refill());
        b.finished = true;
        assert!(!b.needs_refill());
        b.reset();
        assert!(b.needs_refill());
        assert!(b.next().is_err());
    }

    #[test]
    fn residue_reader_places_and_refines_coefficients() {
        // plane count 0 -> mask 1; list entries: mode-0 (4) bit 0 ... exercise the
        // "nothing found" path and a short stream
        let mut w = BitWriter::default();
        w.put(0, 3); // mask = 1
        w.put(0, 1); // list entry 4: not split
        w.put(0, 1); // entry 24
        w.put(0, 1); // entry 44
        w.put(1, 1); // entry (0, mode 2): split
        w.put(0, 1); // coefficient 0 found
        w.put(1, 1); // negative
        for _ in 0..3 {
            w.put(1, 1); // the other three deferred
        }
        let bytes = w.finish();
        let mut block = [0i32; 64];
        let mut br = BitReader::new(&bytes);
        read_residue(&mut br, &mut block, 5).unwrap();
        assert_eq!(block[0], -1);
        let mut empty = BitReader::new(&[]);
        assert!(read_residue(&mut empty, &mut [0; 64], 5).is_err());
    }
}
