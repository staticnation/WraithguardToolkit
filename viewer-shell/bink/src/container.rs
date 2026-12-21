//! The file's container: the header, the audio track headers, the frame index and the
//! split of one frame's packet into its audio blocks and its video data.

use crate::error::{BinkError, Result};

/// Bit in the header's video flags: the file has an alpha plane.
const FLAG_ALPHA: u32 = 0x0010_0000;
/// Bit in the header's video flags: the file is grayscale (no chroma planes).
const FLAG_GRAYSCALE: u32 = 0x0002_0000;
/// Bit in a track's flags: the track uses the DCT transform (otherwise the RDFT).
const AUDIO_DCT: u16 = 0x1000;
/// Bit in a track's flags: two channels (otherwise one).
const AUDIO_STEREO: u16 = 0x2000;

/// More frames than this is taken as a damaged header.
const MAX_FRAMES: u32 = 1 << 22;
/// Larger pictures than this are taken as a damaged header.
const MAX_DIMENSION: u32 = 8192;

/// One audio track as the header lists it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AudioTrack {
    /// Samples per second, per channel.
    pub sample_rate: u32,
    /// 1 or 2.
    pub channels: u8,
    /// The transform: true for the DCT, false for the RDFT.
    pub dct: bool,
    /// The track's id (the game's own numbering).
    pub id: u32,
    /// The largest decoded block the track lists (bytes), kept as the header gives it.
    pub max_block: u32,
    /// The track's raw flag bits.
    pub flags: u16,
}

/// The file header.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Header {
    /// The revision letter after `BIK` (`b'i'` for Morrowind's files).
    pub revision: u8,
    /// The size the header gives for the file, less the first 8 bytes.
    pub file_size: u32,
    pub frame_count: u32,
    /// The largest frame packet the header lists, bytes.
    pub largest_frame: u32,
    pub width: u32,
    pub height: u32,
    pub fps_num: u32,
    pub fps_den: u32,
    /// The raw video flag bits.
    pub video_flags: u32,
    pub alpha: bool,
    pub grayscale: bool,
    pub audio: Vec<AudioTrack>,
}

/// One entry of the frame index.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct FrameEntry {
    /// Offset of the frame's packet from the start of the file.
    pub offset: u32,
    /// The packet's size in bytes.
    pub size: u32,
    pub keyframe: bool,
}

/// A frame packet cut into its audio blocks and its video data.
#[derive(Debug, Clone)]
pub struct Packet<'a> {
    /// One slice per audio track (its block, with the leading sample-count word).
    pub audio: Vec<&'a [u8]>,
    /// The video data.
    pub video: &'a [u8],
}

fn u32_at(d: &[u8], at: usize, what: &'static str) -> Result<u32> {
    let s = d.get(at..at + 4).ok_or(BinkError::Truncated(what))?;
    Ok(u32::from_le_bytes([s[0], s[1], s[2], s[3]]))
}

fn u16_at(d: &[u8], at: usize, what: &'static str) -> Result<u16> {
    let s = d.get(at..at + 2).ok_or(BinkError::Truncated(what))?;
    Ok(u16::from_le_bytes([s[0], s[1]]))
}

/// Reads the header and the frame index. Returns both and the offset where the
/// index ended.
pub fn parse(data: &[u8]) -> Result<(Header, Vec<FrameEntry>)> {
    let sig = data.get(0..4).ok_or(BinkError::Truncated("signature"))?;
    if &sig[0..3] == b"KB2" {
        return Err(BinkError::Unsupported("Bink 2 (KB2) is not read".into()));
    }
    if &sig[0..3] != b"BIK" {
        return Err(BinkError::NotBink);
    }
    let revision = sig[3];
    if !(b'b'..=b'k').contains(&revision) {
        return Err(BinkError::Unsupported(format!(
            "revision {:?}",
            revision as char
        )));
    }
    let file_size = u32_at(data, 4, "file size")?;
    let frame_count = u32_at(data, 8, "frame count")?;
    let largest_frame = u32_at(data, 12, "largest frame")?;
    // Offset 16 repeats the frame count; it is not used.
    let width = u32_at(data, 20, "width")?;
    let height = u32_at(data, 24, "height")?;
    let fps_num = u32_at(data, 28, "frame rate")?;
    let fps_den = u32_at(data, 32, "frame rate")?;
    let video_flags = u32_at(data, 36, "video flags")?;
    let track_count = u32_at(data, 40, "audio track count")?;

    if frame_count == 0 || frame_count > MAX_FRAMES {
        return Err(BinkError::BadHeader("frame count"));
    }
    if width == 0 || height == 0 || width > MAX_DIMENSION || height > MAX_DIMENSION {
        return Err(BinkError::BadHeader("picture size"));
    }
    if fps_num == 0 || fps_den == 0 {
        return Err(BinkError::BadHeader("frame rate"));
    }
    if track_count > 32 {
        return Err(BinkError::BadHeader("audio track count"));
    }
    let n = track_count as usize;

    // Per track: a maximum size word, then a (rate, flags) pair, then an id.
    let mut at = 44usize;
    let mut audio: Vec<AudioTrack> = Vec::with_capacity(n);
    let max_at = at;
    at += 4 * n;
    let rate_at = at;
    at += 4 * n;
    let id_at = at;
    at += 4 * n;
    for i in 0..n {
        let max_block = u32_at(data, max_at + 4 * i, "audio header")?;
        let rate = u16_at(data, rate_at + 4 * i, "audio header")?;
        let flags = u16_at(data, rate_at + 4 * i + 2, "audio header")?;
        let id = u32_at(data, id_at + 4 * i, "audio header")?;
        if rate == 0 {
            return Err(BinkError::BadHeader("audio sample rate"));
        }
        audio.push(AudioTrack {
            sample_rate: rate as u32,
            channels: if flags & AUDIO_STEREO != 0 { 2 } else { 1 },
            dct: flags & AUDIO_DCT != 0,
            id,
            max_block,
            flags,
        });
    }

    // The frame index: frame_count + 1 words; bit 0 marks a keyframe, the rest is the
    // offset; the last word is the end of the last frame.
    let words = frame_count as usize + 1;
    let index_end = at
        .checked_add(words.checked_mul(4).ok_or(BinkError::BadHeader("frame index"))?)
        .ok_or(BinkError::BadHeader("frame index"))?;
    if index_end > data.len() {
        return Err(BinkError::Truncated("frame index"));
    }
    let mut raw = Vec::with_capacity(words);
    for i in 0..words {
        raw.push(u32_at(data, at + 4 * i, "frame index")?);
    }
    let mut entries = Vec::with_capacity(frame_count as usize);
    for i in 0..frame_count as usize {
        let offset = raw[i] & !1;
        let next = raw[i + 1] & !1;
        if (offset as usize) < index_end || next < offset {
            return Err(BinkError::BadHeader("frame offsets"));
        }
        if next as usize > data.len() {
            return Err(BinkError::Truncated("frame data"));
        }
        entries.push(FrameEntry {
            offset,
            size: next - offset,
            keyframe: raw[i] & 1 != 0,
        });
    }

    let header = Header {
        revision,
        file_size,
        frame_count,
        largest_frame,
        width,
        height,
        fps_num,
        fps_den,
        video_flags,
        alpha: video_flags & FLAG_ALPHA != 0,
        grayscale: video_flags & FLAG_GRAYSCALE != 0,
        audio,
    };
    Ok((header, entries))
}

/// Cuts one frame's packet into the audio blocks (one per track, each led by a length
/// word) and the video data after them.
pub fn split_packet<'a>(packet: &'a [u8], tracks: usize) -> Result<Packet<'a>> {
    let mut at = 0usize;
    let mut audio = Vec::with_capacity(tracks);
    for _ in 0..tracks {
        let len = u32_at(packet, at, "audio block length")? as usize;
        at += 4;
        let end = at
            .checked_add(len)
            .ok_or(BinkError::Corrupt("audio block length"))?;
        let block = packet
            .get(at..end)
            .ok_or(BinkError::Truncated("audio block"))?;
        audio.push(block);
        at = end;
    }
    Ok(Packet {
        audio,
        video: &packet[at..],
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Builds a small file: one audio track, `frames` frames of `payload` bytes each.
    pub(crate) fn synth(frames: u32, payload: usize, stereo: bool, dct: bool) -> Vec<u8> {
        let mut d = Vec::new();
        d.extend_from_slice(b"BIKi");
        d.extend_from_slice(&0u32.to_le_bytes());
        d.extend_from_slice(&frames.to_le_bytes());
        d.extend_from_slice(&(payload as u32).to_le_bytes());
        d.extend_from_slice(&frames.to_le_bytes());
        d.extend_from_slice(&64u32.to_le_bytes());
        d.extend_from_slice(&48u32.to_le_bytes());
        d.extend_from_slice(&30u32.to_le_bytes());
        d.extend_from_slice(&1u32.to_le_bytes());
        d.extend_from_slice(&0u32.to_le_bytes());
        d.extend_from_slice(&1u32.to_le_bytes());
        d.extend_from_slice(&4096u32.to_le_bytes());
        let mut flags = 0u16;
        if stereo {
            flags |= AUDIO_STEREO;
        }
        if dct {
            flags |= AUDIO_DCT;
        }
        d.extend_from_slice(&22050u16.to_le_bytes());
        d.extend_from_slice(&flags.to_le_bytes());
        d.extend_from_slice(&7u32.to_le_bytes());
        let index_end = d.len() + 4 * (frames as usize + 1);
        for i in 0..=frames {
            let off = (index_end + i as usize * payload) as u32;
            d.extend_from_slice(&(off | u32::from(i == 0)).to_le_bytes());
        }
        for _ in 0..frames {
            // audio block: length 8, then 8 bytes; the rest video
            let mut p = Vec::new();
            p.extend_from_slice(&8u32.to_le_bytes());
            p.extend_from_slice(&[9u8; 8]);
            p.resize(payload, 0xAA);
            d.extend_from_slice(&p);
        }
        d
    }

    #[test]
    fn parses_a_synthetic_file() {
        let d = synth(3, 40, true, true);
        let (h, idx) = parse(&d).unwrap();
        assert_eq!(h.revision, b'i');
        assert_eq!((h.width, h.height, h.frame_count), (64, 48, 3));
        assert_eq!(h.audio.len(), 1);
        assert_eq!(h.audio[0].sample_rate, 22050);
        assert_eq!(h.audio[0].channels, 2);
        assert!(h.audio[0].dct);
        assert_eq!(h.audio[0].id, 7);
        assert_eq!(idx.len(), 3);
        assert!(idx[0].keyframe && !idx[1].keyframe);
        assert_eq!(idx[1].size, 40);
        let o = idx[1].offset as usize;
        let p = split_packet(&d[o..o + 40], 1).unwrap();
        assert_eq!(p.audio[0].len(), 8);
        assert_eq!(p.video.len(), 40 - 12);
    }

    #[test]
    fn refuses_other_formats() {
        assert_eq!(parse(b"RIFFxxxxxxxxxxxxxxxxxxxxxxxx"), Err(BinkError::NotBink));
        assert!(matches!(
            parse(b"KB2jxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"),
            Err(BinkError::Unsupported(_))
        ));
        assert!(matches!(parse(b"BI"), Err(BinkError::Truncated(_))));
    }

    #[test]
    fn every_truncation_and_flipped_byte_is_an_error_or_ok_never_a_panic() {
        let d = synth(4, 40, false, false);
        for cut in 0..d.len() {
            let _ = parse(&d[..cut]);
        }
        for i in 0..d.len().min(120) {
            for bit in 0..8 {
                let mut e = d.clone();
                e[i] ^= 1 << bit;
                if let Ok((h, idx)) = parse(&e) {
                    for f in idx {
                        let o = f.offset as usize;
                        let _ = split_packet(&e[o..o + f.size as usize], h.audio.len());
                    }
                }
            }
        }
    }

    #[test]
    fn rejects_a_damaged_header() {
        let mut d = synth(2, 40, false, false);
        d[20..24].copy_from_slice(&0u32.to_le_bytes());
        assert_eq!(parse(&d), Err(BinkError::BadHeader("picture size")));
    }
}
