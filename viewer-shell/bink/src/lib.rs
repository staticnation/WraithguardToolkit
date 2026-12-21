//! A Bink 1 (`.bik`) decoder in plain Rust, std only.
//!
//! Written for the Play mode, which plays Morrowind's own videos from the user's install
//! at runtime (nothing is shipped). The format is described in `FORMAT.md`, in this
//! crate's own words; no code from any other decoder was used.
//!
//! No function here panics on bad input: errors are [`BinkError`] values.

pub mod audio;
pub mod bits;
pub mod color;
pub mod container;
pub mod dct;
pub mod error;
pub mod huff;
pub mod png;
pub mod tables;
pub mod video;

pub use container::{AudioTrack, FrameEntry, Header, Packet};
pub use error::{BinkError, Result};
use audio::AudioDecoder;
use video::VideoDecoder;

/// One decoded frame.
#[derive(Debug, Clone)]
pub struct Frame {
    /// The frame's number in the file.
    pub index: u32,
    pub keyframe: bool,
    pub width: u32,
    pub height: u32,
    /// `width * height * 4` bytes, R G B A.
    pub rgba: Vec<u8>,
    /// This frame's audio, one entry per audio track: float samples around -1 to 1,
    /// interleaved by channel (see [`AudioTrack`] for the rate and channel count). Empty
    /// when the frame carries none.
    pub audio: Vec<Vec<f32>>,
}

/// An opened Bink file: the header, the frame index and the file's bytes.
pub struct Bink {
    data: Vec<u8>,
    header: Header,
    index: Vec<FrameEntry>,
    video: VideoDecoder,
    audio: Vec<AudioDecoder>,
    next: usize,
}

impl Bink {
    /// Reads the header and the frame index. The file's bytes are kept; frames are cut
    /// from them as they are asked for.
    pub fn open(bytes: impl Into<Vec<u8>>) -> Result<Bink> {
        let data: Vec<u8> = bytes.into();
        let (header, index) = container::parse(&data)?;
        let video = VideoDecoder::new(
            header.revision,
            header.width,
            header.height,
            header.alpha,
            header.grayscale,
        );
        let audio = header
            .audio
            .iter()
            .map(AudioDecoder::new)
            .collect::<Result<Vec<_>>>()?;
        Ok(Bink {
            data,
            header,
            index,
            video,
            audio,
            next: 0,
        })
    }

    pub fn header(&self) -> &Header {
        &self.header
    }

    pub fn width(&self) -> u32 {
        self.header.width
    }

    pub fn height(&self) -> u32 {
        self.header.height
    }

    pub fn frame_count(&self) -> u32 {
        self.header.frame_count
    }

    /// Frames per second (numerator over denominator).
    pub fn fps(&self) -> f64 {
        self.header.fps_num as f64 / self.header.fps_den as f64
    }

    /// The frame index: offsets, sizes and which frames are keyframes.
    pub fn index(&self) -> &[FrameEntry] {
        &self.index
    }

    /// The packet of frame `n`, cut into its audio blocks and its video data.
    pub fn packet(&self, n: usize) -> Result<Packet<'_>> {
        let e = self
            .index
            .get(n)
            .ok_or(BinkError::BadHeader("frame number"))?;
        let start = e.offset as usize;
        let bytes = self
            .data
            .get(start..start + e.size as usize)
            .ok_or(BinkError::Truncated("frame data"))?;
        container::split_packet(bytes, self.header.audio.len())
    }
}

impl Bink {
    /// The number of the frame `next_frame` will decode.
    pub fn position(&self) -> usize {
        self.next
    }

    /// Decodes the next frame; `None` after the last. A frame that fails to decode is
    /// returned as an error and the position moves past it.
    pub fn next_frame(&mut self) -> Option<Result<Frame>> {
        let n = self.next;
        if n >= self.index.len() {
            return None;
        }
        self.next += 1;
        Some(self.decode_frame(n))
    }

    fn decode_frame(&mut self, n: usize) -> Result<Frame> {
        let e = self.index[n];
        let start = e.offset as usize;
        let bytes = self
            .data
            .get(start..start + e.size as usize)
            .ok_or(BinkError::Truncated("frame data"))?;
        let packet = container::split_packet(bytes, self.header.audio.len())?;
        self.video.decode(packet.video)?;
        let mut audio = Vec::with_capacity(self.audio.len());
        for (dec, data) in self.audio.iter_mut().zip(packet.audio.iter()) {
            let mut samples = Vec::new();
            dec.decode_packet(data, &mut samples)?;
            audio.push(samples);
        }
        let (w, h) = (self.header.width as usize, self.header.height as usize);
        let rgba = color::to_rgba(self.video.picture(), self.video.has_alpha(), w, h);
        Ok(Frame {
            index: n as u32,
            keyframe: e.keyframe,
            width: self.header.width,
            height: self.header.height,
            rgba,
            audio,
        })
    }

    /// Starts again from the first frame.
    pub fn rewind(&mut self) {
        self.next = 0;
        self.video.reset();
        for a in self.audio.iter_mut() {
            a.reset();
        }
    }

    /// The raw decoded planes of the last frame (alpha if present, Y, U, V) as tightly
    /// packed bytes at the plane's own size; for tests and tools.
    pub fn last_planes(&self) -> Vec<(usize, usize, Vec<u8>)> {
        let first = usize::from(self.video.has_alpha());
        let (w, h) = (self.header.width as usize, self.header.height as usize);
        self.video
            .picture()
            .iter()
            .enumerate()
            .map(|(i, p)| {
                let (pw, ph) = if i > first {
                    (w.div_ceil(2), h.div_ceil(2))
                } else {
                    (w, h)
                };
                let mut out = Vec::with_capacity(pw * ph);
                for r in 0..ph {
                    out.extend_from_slice(&p.data[r * p.stride..r * p.stride + pw]);
                }
                (pw, ph, out)
            })
            .collect()
    }
}
