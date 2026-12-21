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
  and no decompiled code.
- **The files themselves:** three of Morrowind's videos in the install's `Video` folder (`bethesda logo`,
  `bm_werewolf2`, `mw_menu`; all signature `BIKi`, revision `i`) were used to check every reading below. A build of
  another decoder installed on the build machine served only as a test oracle (its decoded pictures compared with this
  crate's); its source was not read and nothing was taken from it.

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
