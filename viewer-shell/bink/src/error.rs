//! Errors are values: no function in this crate panics on bad input.

use std::fmt;

/// Why a file or a frame could not be read.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum BinkError {
    /// The data ended before a field or a frame was complete.
    Truncated(&'static str),
    /// The file does not start with `BIK` and a revision letter.
    NotBink,
    /// A Bink file this decoder does not read (Bink 2, an old revision, ...).
    Unsupported(String),
    /// A header or an index field has a value that cannot be right.
    BadHeader(&'static str),
    /// The bitstream of a frame is inconsistent.
    Corrupt(&'static str),
}

impl fmt::Display for BinkError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            BinkError::Truncated(what) => write!(f, "bink: data ends early ({what})"),
            BinkError::NotBink => write!(f, "bink: not a Bink file (no BIK signature)"),
            BinkError::Unsupported(what) => write!(f, "bink: unsupported ({what})"),
            BinkError::BadHeader(what) => write!(f, "bink: bad header ({what})"),
            BinkError::Corrupt(what) => write!(f, "bink: corrupt frame ({what})"),
        }
    }
}

impl std::error::Error for BinkError {}

/// The crate's result type.
pub type Result<T> = std::result::Result<T, BinkError>;
