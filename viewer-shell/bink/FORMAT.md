# The Bink 1 format, as this crate reads it

Written in this crate's own words for `wg-bink`. Bink is not an openly published format and
the best-known decoders are LGPL or GPL, so none of their code or comments is used here. The
facts below (field positions, block types, table meanings, transform behavior) come from
format descriptions (the MultimediaWiki's "Bink Video" page), from the author's own
knowledge of the format, from the two sources checked below, and from decoding Morrowind's
own files and looking at the pictures.

## Sources checked

- **Morrowind's own `binkw32.dll`** (RAD's decoder that ships with the game), read only, in
  Static's Ghidra project (`/CS-Ghidra/binkw32.dll`, image base `0x30000000`). Its constant
  tables are in `.rdata`; each table below says where it was read. Only numbers were taken,
  and no decompiled code. `tables.rs` carries a checksum test per table over the DLL's
  bytes, so a mistyped number fails a test.
- **The files themselves:** three of Morrowind's videos in the install's `Video` folder (`bethesda logo`,
  `bm_werewolf2`, `mw_menu`; all signature `BIKi`, revision `i`) were used to check every reading below. A build of
  another decoder installed on the build machine served only as a test oracle (its decoded pictures compared with this
  crate's, and likewise its audio output, as floats); its source was not read and nothing was taken from it.

## 1. Container

All numbers are little-endian 32-bit unless noted.

| Offset | Field |
| --- | --- |
| 0 | `BIK` and the revision letter (`b` to `k` accepted by the header reader; `i` is the one the video decoder is checked on). `KB2` is Bink 2 and is refused. |
| 4 | File size less 8 |
| 8 | Frame count |
| 12 | Largest frame packet, bytes |
| 16 | Frame count again (unused) |
| 20, 24 | Width, height |
| 28, 32 | Frame rate as numerator, denominator |
| 36 | Video flags: `0x100000` alpha plane present, `0x20000` grayscale (checked only as zero in Morrowind's files; the alpha bit is read as the format's convention) |
| 40 | Number of audio tracks `n` |

Then, only when `n > 0`: `n` words (the track's largest decoded block, bytes), `n` pairs of
16-bit (sample rate, flags), `n` words (track ids). Track flags: `0x2000` stereo, `0x1000`
transform is the DCT rather than the RDFT (the other high bits are set in Morrowind's files
and no effect was found). Seen in Morrowind's files: `0xE000` (stereo, RDFT) in
`bethesda logo` and `0x7000` (stereo, DCT) in `bm_werewolf2`; `mw_menu` has no audio track.

The **frame index** follows: `frames + 1` words. Bit 0 of a word marks a keyframe; the rest is
the offset of the frame's packet from the start of the file; the last word is where the last
frame ends. A frame's size is the next offset less its own.

A **frame packet** is, for each audio track in order, a word with the block's byte length and
then that many bytes (the block starts with a word giving the decoded size in bytes), followed
by the video data for the rest of the packet.

## 2. Bit reading

Every bitstream (video data, audio blocks) is read least-significant bit first from a stream
of little-endian 32-bit words. That is the same as taking the bytes in order and each byte's
low bit first, which is what `bits.rs` does. Planes and audio blocks end on 32-bit boundaries.

## 3. The video data of a frame

From revision `i` the video data starts with one word (the size of the first plane that
follows); it is skipped, and the same happens before an alpha plane. The planes then follow
in turn, each ending on a 32-bit boundary: alpha (when the header has it), luma, then the two
chroma planes. **From revision `h` on, the stream sends the V plane before the U plane.**
Chroma planes are half the picture size each way (rounded up); every plane is coded in 8x8
blocks, so a plane's block grid is its size rounded up to 8 (chroma: the picture width and
height plus 15, over 16).

### 3.1 Huffman trees

There are 16 fixed prefix codes of 16 symbols each (`TREE_LENS`, `TREE_BITS` in `tables.rs`,
read at `0x3004d1e0` and `0x3004d2e8`; codes are read least-significant bit first, none is
longer than 7 bits). A tree in the stream is a 4-bit shape number plus a symbol order. Shape 0
is the identity (the code index is the symbol, and each code is just 4 bits). For other
shapes one bit chooses how the order is sent. **Listed:** a 3-bit count less one, that many
4-bit symbols in order, then the symbols not named in ascending order. **Merged:** a 2-bit
pass count less one; pass `i` takes the 16 entries (starting as 0 to 15) as runs of `2^i`
and merges each pair of neighboring runs, one bit per output slot saying which run supplies
the next entry (0 the first run, 1 the second); when one run is spent the other is copied.

### 3.2 Bundles

Each plane starts with its trees: for each of nine bundles in the order below, a tree
(except for the two DC bundles); before the colors bundle's own tree come 16 more trees, one
per value of the previous color's high nibble.

| # | Bundle | Values |
| --- | --- | --- |
| 0 | block types | 0 to 9 (see 3.3) |
| 1 | sub-block types | the types allowed inside a scaled block |
| 2 | colors | 8-bit |
| 3 | patterns | 8-bit |
| 4, 5 | x and y offsets | signed |
| 6, 7 | intra and inter DC | 16-bit signed |
| 8 | run lengths | 8-bit |

At the start of every row of blocks the stream may refill each bundle in that order. A bundle
is refilled only when the values of its last refill are all used. A refill starts with a count
(its width in bits depends on the plane: with `w` the luma width rounded up to 8, block
types, sub-block types, offsets and DCs use `log2(w/8 + 511) + 1` bits (sub-block types use
`w/16`), colors `log2(blocks_wide * 64 + 511) + 1`, patterns `log2(blocks_wide * 8 + 511) + 1`,
runs `log2(blocks_wide * 48 + 511) + 1`). **A count of 0 means the bundle sends nothing more
for the whole plane** (it is not read again on later rows). Then the values:

- **Block types and sub-block types:** a bit; if set, one 4-bit value repeated count times;
  else tree symbols, where symbols 12 to 15 repeat the last value 4, 8, 12 or 32 times.
- **Colors:** a bit; each value is a high nibble from the tree chosen by the previous high
  nibble, then a low nibble from the bundle's tree; if the bit was set one such value is
  repeated count times.
- **Patterns:** per value two tree symbols, low nibble first.
- **Offsets:** a bit; if set, one 4-bit magnitude (with a sign bit when nonzero) repeated;
  else tree symbols, each followed by a sign bit when nonzero.
- **DCs:** a first value (11 bits for intra; 10 bits plus a sign bit if nonzero for inter),
  then groups of up to 8 deltas, each group with a 4-bit width (0 repeats the running value);
  a delta is a magnitude of that width plus a sign bit when nonzero.
- **Runs:** a bit; if set one 4-bit value repeated; else tree symbols.

### 3.3 Block types

On the odd rows of a scaled block's pair the type 1 is read and ignored (the block above
covers it). `prev` is the previous frame's plane, `(dx, dy)` the block's two offsets.

| Type | Meaning |
| --- | --- |
| 0 | skip: copy the block from `prev` |
| 1 | scaled: one sub-block type from the bundle, an 8x8 block of that type (3, 5, 6, 8 or 9) doubled to 16x16; takes two block columns |
| 2 | motion: copy the block from `prev` displaced by `(dx, dy)` |
| 3 | run: a 4-bit pattern number (the scan), then runs of pixels: each run length from the run bundle plus 1, then a bit saying one color for the run or a color per pixel; runs continue until 63 pixels are placed and the last one takes a color |
| 4 | motion plus residue: the displaced copy, then a 7-bit residue budget and the residue (3.5), added without clamping |
| 5 | intra: DC from the intra DC bundle, the coefficients (3.4), inverse transform, clamped to 0 to 255 |
| 6 | fill: one color |
| 7 | inter: the displaced copy, then DC from the inter DC bundle and the coefficients (3.4), added without clamping (the byte wraps) |
| 8 | pattern: two colors, then 8 pattern bytes, each a row with bit 0 the left pixel |
| 9 | raw: 64 colors, row by row |

A motion vector that would leave the plane is an error.

### 3.4 Coefficients

An intra or inter block's coefficients are sent bit plane by bit plane. A 4-bit count less one
gives the first plane's bit. A work list starts with entries `(4, group)`, `(24, group)`,
`(44, group)` and `(1, single)`, `(2, single)`, `(3, single)`. For each bit plane the list is
walked in order; an entry that is not blank is tested with one bit:

- **group** entry (first time): it becomes `(index + 4, tail)`; then its four coefficients are
  handled (below). The entry is tested again.
- **tail** entry: it becomes a `(index, run)` entry and three more `(index + 4k, run)`
  entries (k = 1 to 3) are appended; it is tested again.
- **run** entry: it is blanked; its four coefficients are handled.
- **single** entry: the coefficient's value is read and the entry blanked.

Handling four coefficients: for each, a bit; if set it is deferred and pushed at the front of
the list as a single entry (tested in later, lower planes); if clear its value is read now. A
value is the plane's magnitude: with 0 bits left a single sign bit giving +1 or -1; otherwise
`bits` more bits ORed with the plane's high bit, then a sign bit.

After the planes a 4-bit quantizer level follows. A coefficient at stream position `i` lands
at raster position `SCAN[i]` (`tables.rs`, `0x3004cd90`) and is multiplied by the level's
matrix entry at that raster position, as `(value * matrix) >> 11`; the DC is multiplied by
the matrix's first entry the same way.

**The matrices** are 16 levels of 64 values in 16.16 fixed point, one set for intra blocks
(at `0x30048d70`) and one for inter blocks (at `0x3004ad80`). Level `q` is level 15 times
`scale(q) / 44`, rounded to nearest, where `scale` for levels 0 to 15 is 1, 4/3, 5/3, 2, 8/3,
7/2, 4, 5, 6, 8, 12, 17, 22, 28, 34, 44. The DLL's values differ from
that rounding by one in about 6 percent of the entries (it was built from unrounded floats),
so `tables.rs` keeps the 53 and 61 corrections too. (The DLL holds a third table at
`0x30049d78`, eight times the reciprocal of the intra one; this decoder does not use it.)

**The inverse transform** is an 8-point rotation network used on the columns and then the
rows, with the constants 2896, 2217, 3784 and -5352 as 11-bit fixed-point multipliers; the row
pass rounds with `(x + 0x7F) >> 8`.

### 3.5 Residue

The residue of a residue block follows the 7-bit budget with a 3-bit number whose power of two is the first bit plane. It is
sent bit plane by bit plane with the same kind of work list
(starting `(4, group)`, `(24, group)`, `(44, group)` and `(0, run)`), but each value is just
the current plane's bit with a sign bit, already-found coefficients get one
refinement bit per plane (set adds the plane's bit to their magnitude), and every found or
refined coefficient spends one of the 7-bit budget; at an exhausted budget the block ends.
The residue is in pixel units: it is added to the displaced copy.

### 3.6 Output

The decoded planes are studio swing (black is 16, white 235): the pictures of Morrowind's
videos have 16 for black. Converted with BT.601 coefficients, chroma replicated 2x2. Every
block type and every sub-block type occurs in these three files (residue blocks in the
tens of thousands), so every path above was checked. Checked:
every frame of `bethesda logo` (481), `bm_werewolf2` (181) and `mw_menu` (885) decodes to the
same Y, U and V bytes as an independent decoder's output.

## 4. Audio

Each audio track's data in a frame packet starts with a 32-bit word: the number of bytes of
sound the packet decodes to (16-bit samples, so twice the sample count). Then come the
blocks, each starting on a 32-bit boundary. A block covers `frame_len - frame_len / 16`
output samples per coded channel (the overlap is `frame_len / 16`), so the number of
blocks is the first word divided by twice that size per coded channel, rounded up. The
first packet of a file holds many blocks (18 in the samples, a bit over 0.4 s); every
later packet of the samples holds one. The last packet may be partial and its block is
still decoded in full.

The flags word of the track picks the transform: bit `0x1000` set means a DCT, clear means
a real DFT; `0x2000` means stereo. The frame length is 512, 1024 or 2048 coefficients
for rates under 22050, under 44100 and the rest. The real-DFT variant codes stereo as one
stream with the two channels interleaved, so for it the frame length gets one more bit
(4096 at 44100 Hz stereo) and the rate used for the band layout is doubled; it has one
coded channel. The DCT variant codes each channel on its own, and each block starts with
two bits to skip. (A mono real-DFT track uses the plain frame length; no sample here has
one, so that is unchecked.)

Per coded channel a block holds:

1. Two floats: the first two coefficients (the DC term and, for the real DFT, the
   highest frequency). A float is a 5-bit power, a 23-bit mantissa and a sign bit, worth
   `mantissa * 2^(power - 23)`. Both are multiplied by `root = 2 / (sqrt(frame_len) * 32768)`.
2. One 8-bit quantizer value per band, capped at 95, worth `exp(value * 0.15289164787221953) * root`.
3. The other coefficients from index 2 up in runs: a bit says whether the run is 8 coefficients
   (clear) or a number of groups of 8 from a 4-bit index into 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13,
   14, 15, 16, 32, 64 (set); the run is cut at the frame length. A 4-bit width follows. Width 0
   makes the whole run zeros. Otherwise each coefficient is `width` bits of magnitude and, if
   not zero, a sign bit, times the quantizer of its band. The current quantizer changes when the
   coefficient index reaches a band start; for a zero run the quantizer moves to the last band
   that starts below the run's end.

Bands: take half the (possibly doubled) sample rate, rounded up. The band count is the
smallest `nb` from 1 to 25 for which that half rate is not above entry `nb - 1` of the 24
critical frequencies (100, 200, 300, 400, 510, 630, 770, 920, 1080, 1270, 1480, 1720, 2000,
2320, 2700, 3150, 3700, 4400, 5300, 6400, 7700, 9500, 12000, 15500 Hz; read at the DLL
address in section 5), or 25 if there is none. Band 0 starts at coefficient 2; band `i` starts at
`freq[i-1] * frame_len / half_rate` rounded down to even; the last band ends at the frame length.

The transforms (no extra scaling anywhere): the DCT output is
`y[n] = sum_k c[k] cos(pi (2n+1) k / (2 N))` with `c[0]` at weight 1. The real DFT takes the packed
spectrum `c[0]` (DC), `c[1]` (highest), then (real, imaginary) pairs for bins 1 up, and gives
`y[n] = (c0 + (-1)^n c1) / 2 + sum_k (re_k cos(2 pi k n / N) + im_k sin(2 pi k n / N))`.

Blocks are joined by a cross-fade: the last `overlap` samples of each transform output are kept;
at the next block the first `overlap` samples of its output are replaced by
`(kept[i] * (count - j) + new[i] * j) / count` with `count = overlap * coded_channels` and
`j` starting at the channel number and growing by the number of coded channels per sample.
All but the last `overlap` samples of a block are emitted (interleaved by channel). The first
block has nothing to fade from. The result is already in the range of 16-bit samples divided by
32768 (a peak can slightly exceed 1).

Checked: the audio of `bm_werewolf2` (DCT, 266880 samples per channel) and `bethesda logo`
(real DFT, 706560 samples per channel) matches an independent decoder's floating-point output
to within 8e-7 for every sample. The two address-checked tables are in section 5.

## 5. Tables and where each was read (`binkw32.dll`)

| Table | Address |
| --- | --- |
| Scan order (64 bytes) | `0x3004cd90` |
| Run, pattern and scaled-block scans (16 x 64) | `0x3004cdd8` |
| Huffman code lengths (16 x 16) | `0x3004d1e0` |
| Huffman codes (16 x 16) | `0x3004d2e8` |
| Intra quantizer matrices (16 x 64 x 4) | `0x30048d70` |
| Inter quantizer matrices (16 x 64 x 4) | `0x3004ad80` |
| Audio run lengths (16 x 4, groups of 8) | `0x300645f8` |
| Audio critical frequencies (24 x 4) | `0x3006460c` |
