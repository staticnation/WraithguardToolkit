//! `wraithguard-mcp` as a library: the MCP server over the Wraithguard core crates, which the
//! `wraithguard-mcp` binary serves over stdio or loopback HTTP and the program (Wraithguard
//! Toolkit) can host in its own process (`PLAN.md`, "Hosting the server in the program").
//!
//! The setup, the rule files and the exclusions are named once, in [`Config`], and no tool takes
//! a path (see `engine`). Whoever starts the server chooses them; a model never does.

mod editor;
mod engine;
pub mod gui;
pub mod host;
mod png;
mod preview;
#[cfg(feature = "http")]
mod http;
mod program;
mod prompts;
mod qol;
mod server;
mod sounds;
mod tasks;
mod updates;
mod write;

pub use engine::Config;
pub use server::Wraithguard;
pub use write::read_local_offset;

/// The Editor's journal's file name, which the program keeps in its own folder too.
pub const JOURNAL_FILE: &str = editor::JOURNAL_FILE;

/// The scans' cache in the program's own folder as Wraithguard Toolkit chooses it
/// (`ordercore::appdir`): beside the program, where the packages put Wraithguard Toolkit too,
/// or the per-user Gardenfell folder when that one is read-only.
pub fn default_cache() -> Option<std::path::PathBuf> {
    Some(ordercore::appdir::program_dir().ok()?.join(conflictcore::keycache::FILE))
}

/// The Editor's journal in the same folder, where Wraithguard Toolkit keeps its own.
pub fn default_journal() -> Option<std::path::PathBuf> {
    Some(ordercore::appdir::program_dir().ok()?.join(editor::JOURNAL_FILE))
}

/// Loopback HTTP: the address check, the token and the server, for the binary's `--http` and
/// for the program that hosts it.
#[cfg(feature = "http")]
pub mod loopback {
    pub use crate::http::{PATH, TOKEN_MIN, bind, loopback as address, serve_on, token};
}
