//! A Bink 1 (`.bik`) decoder in plain Rust, std only.
//!
//! Written for the Play mode, which plays Morrowind's own videos from the user's install
//! at runtime (nothing is shipped). The format is described in `FORMAT.md`, in this
//! crate's own words; no code from any other decoder was used.
//!
//! No function here panics on bad input: errors are [`BinkError`] values.

pub mod bits;
pub mod container;
pub mod error;

pub use container::{AudioTrack, FrameEntry, Header, Packet};
pub use error::{BinkError, Result};

/// An opened Bink file: the header, the frame index and the file's bytes.
pub struct Bink {
    data: Vec<u8>,
    header: Header,
    index: Vec<FrameEntry>,
}

impl Bink {
    /// Reads the header and the frame index. The file's bytes are kept; frames are cut
    /// from them as they are asked for.
    pub fn open(bytes: impl Into<Vec<u8>>) -> Result<Bink> {
        let data: Vec<u8> = bytes.into();
        let (header, index) = container::parse(&data)?;
        Ok(Bink {
            data,
            header,
            index,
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
