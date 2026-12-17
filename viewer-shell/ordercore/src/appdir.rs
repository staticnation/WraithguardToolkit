//! The program's own folder, chosen once and the same way for Wraithguard Toolkit
//! (`viewcore::profiles::dir_beside_exe`, where its settings, the scans' cache and the Editor's
//! journal are kept) and the MCP server (whose `--cache` and `--journal` default to the files
//! there): beside the executable when that folder takes writes, else the per-user Gardenfell
//! folder. Moved here from `viewcore::profiles` so the server, which does not take the viewer's
//! engine, finds the folder the program uses when the program's own is read-only.

use std::path::{Path, PathBuf};

/// The program's own folder — beside the executable — when that folder takes writes
/// (`viewcore::profiles::dir_beside_exe`, and the MCP server's default `--cache` and `--journal`).
///
/// An installed program often lives somewhere it may not write: `Program Files` from the
/// Windows installer, `/usr/bin` from the `.deb`, or the read-only image an AppImage
/// mounts for itself, which is gone the moment it exits. Writing beside the program there
/// would fail on Windows and Linux alike, and silently lose everything on the AppImage.
/// So the folder is probed once per run, and when it will not take a file the per-user
/// data folder stands in: `%APPDATA%\Gardenfell`, `~/Library/Application Support/Gardenfell`,
/// `$XDG_DATA_HOME/gardenfell` (`~/.local/share/gardenfell`). Somebody who unpacks the
/// program into a folder of their own keeps the old behaviour exactly: files beside it.
pub fn program_dir() -> Result<PathBuf, String> {
    /* Overridable so a test run gets its own folder. Without it every suite shares the
       profiles next to the binary, one test's active profile leaks into the next, and
       the order they happen to run in decides whether they pass. Not a product
       feature: nothing sets this but a harness. */
    /* The old spelling is still read, and read *second*: somebody with both set means
       the new one. Every sidecar this program has ever written keeps its old name as a
       fallback for the same reason — a rename must not lose the settings somebody spent
       a month making. */
    if let Some(p) = override_dir() {
        std::fs::create_dir_all(&p).map_err(|e| format!("{}: {}", p.display(), e))?;
        return Ok(p);
    }
    /* Decided once: the answer does not change while the program runs, and the probe
       writes a file. */
    static DIR: std::sync::OnceLock<Result<PathBuf, String>> = std::sync::OnceLock::new();
    DIR.get_or_init(|| Ok(app_dir_for(&beside_exe()?))).clone()
}

/// `GARDENFELL_PROFILE_DIR` (or the old `GRASSFORGE_PROFILE_DIR`): a test harness's folder.
fn override_dir() -> Option<PathBuf> {
    let d = std::env::var("GARDENFELL_PROFILE_DIR").or_else(|_| std::env::var("GRASSFORGE_PROFILE_DIR")).ok()?;
    if d.is_empty() {
        return None;
    }
    Some(PathBuf::from(d))
}

/// The folder the running program is in (an AppImage's: the folder its file is in).
pub fn beside_exe() -> Result<PathBuf, String> {
    /* Started as an AppImage, the program runs from a read-only mount that goes away when
       it ends: the folder that matters is the one the .AppImage file sits in (`APPIMAGE`,
       set by the AppImage runtime), so the settings stay beside the file people keep. */
    if let Some(dir) = std::env::var_os("APPIMAGE").map(PathBuf::from).and_then(|p| p.parent().map(Path::to_path_buf)) {
        return Ok(dir);
    }
    let exe = std::env::current_exe().map_err(|e| format!("cannot locate the app: {}", e))?;
    Ok(exe.parent().ok_or("the app has no parent directory")?.to_path_buf())
}

/// `beside` when it takes writes, else the per-user data folder, else `beside` after all
/// — so that a machine with neither fails where it always failed, on the write, with the
/// path in the message.
pub fn app_dir_for(beside: &Path) -> PathBuf {
    if takes_writes(beside) {
        return beside.to_path_buf();
    }
    match user_data_dir() {
        Some(d) if std::fs::create_dir_all(&d).is_ok() && takes_writes(&d) => d,
        _ => beside.to_path_buf(),
    }
}

/// Whether a file can be made in `dir`, found out the only reliable way: by making one.
/// Permission bits say what the owner may do, not what this user may; a read-only mount
/// says nothing at all until it refuses.
fn takes_writes(dir: &Path) -> bool {
    let probe = dir.join(".gardenfell-write-probe");
    match std::fs::OpenOptions::new().write(true).create_new(true).open(&probe) {
        Ok(_) => {
            let _ = std::fs::remove_file(&probe);
            true
        }
        // Left by a run that ended between making it and removing it. Removable means
        // writable.
        Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => std::fs::remove_file(&probe).is_ok(),
        Err(_) => false,
    }
}

/// The platform's per-user data folder, with the program's name on it.
pub fn user_data_dir() -> Option<PathBuf> {
    #[cfg(windows)]
    {
        let a = std::env::var_os("APPDATA")?;
        Some(PathBuf::from(a).join("Gardenfell"))
    }
    #[cfg(target_os = "macos")]
    {
        let home = std::env::var_os("HOME")?;
        Some(PathBuf::from(home).join("Library").join("Application Support").join("Gardenfell"))
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        if let Some(x) = std::env::var_os("XDG_DATA_HOME") {
            if !x.is_empty() {
                return Some(PathBuf::from(x).join("gardenfell"));
            }
        }
        let home = std::env::var_os("HOME")?;
        Some(PathBuf::from(home).join(".local").join("share").join("gardenfell"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_folder_that_takes_writes_is_kept_and_the_probe_is_gone() {
        let dir = std::env::temp_dir().join(format!("wg_appdir_{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        assert!(takes_writes(&dir));
        assert_eq!(app_dir_for(&dir), dir);
        assert!(!dir.join(".gardenfell-write-probe").exists());
        // One left by a run that ended between making it and removing it does not count against the folder.
        std::fs::write(dir.join(".gardenfell-write-probe"), b"").unwrap();
        assert!(takes_writes(&dir));
        assert!(!dir.join(".gardenfell-write-probe").exists());
        // A folder that is not there takes nothing.
        assert!(!takes_writes(&dir.join("missing")));
        let _ = std::fs::remove_dir_all(&dir);
    }
}
