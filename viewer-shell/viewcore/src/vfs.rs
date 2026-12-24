//! Gardenfell's `vfs`: Robin Hjelte's, from `gardenfell-install` (viewer-shell/gardenfell,
//! vendored; carried patches in its `patches/`), re-exported so viewcore's callers keep
//! their paths. Below it, what Wraithguard adds.

pub use gardenfell_install::vfs::*;

/// A path as the overlay keys it (lower case, forward slashes): Robin's, from
/// `gardenfell_bytes::paths`. `Vfs::providers` is carried patch 0003 in his crate.
pub use gardenfell_bytes::paths::norm;

/// One archive's loose files that the original engine would not use: they shadow an entry of
/// the archive (Wraithguard shows the loose one, as OpenMW does) but are not newer than the
/// archive file itself.
#[derive(Debug, PartialEq)]
pub struct OlderLoose {
    /// The archive's file name.
    pub archive: String,
    /// How many files, before the cap.
    pub total: usize,
    /// The first `cap` of them, in the archive's entry order, as the archive spells them.
    pub files: Vec<String>,
}

/// Morrowind.exe registers an archive and then switches off each entry whose loose twin under
/// `Data Files` has a later modified time than the archive file
/// (`DisableArchiveEntriesWithNewerLooseFiles`, `cs-ghidra/archive/r24.md`), so a loose file wins
/// there only when it is newer than the archive; Wraithguard always lets the loose file win.
/// For each archive the overlay holds, these are the loose files (the one the overlay would
/// resolve, from the roots' own file times) that the engine would pass over. Only for a setup
/// that runs the original engine; OpenMW has no such rule. `cap` bounds each archive's list.
pub fn older_loose_files(vfs: &Vfs, cap: usize) -> Vec<OlderLoose> {
    let mtime = |p: &std::path::Path| std::fs::metadata(p).and_then(|m| m.modified()).ok();
    let mut out = Vec::new();
    for archive in &vfs.archives {
        let Some(at) = mtime(&archive.path) else { continue };
        let (mut total, mut files) = (0, Vec::new());
        for name in archive.names() {
            let Some(loose) = vfs.resolve_disk(name) else { continue };
            if mtime(loose).is_some_and(|t| t <= at) {
                total += 1;
                if files.len() < cap {
                    files.push(name.clone());
                }
            }
        }
        if total > 0 {
            let archive = archive.path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
            out.push(OlderLoose { archive, total, files });
        }
    }
    out
}

/// Most files named in one archive's Verify note.
const OLDER_LOOSE_NAMED: usize = 20;

/// Verify's notes on [`older_loose_files`]: one `(archive, message)` per archive with any. The
/// program's Verify and the standalone MCP server's `verify_edits` both say these.
pub fn older_loose_notes(vfs: &Vfs) -> Vec<(String, String)> {
    older_loose_files(vfs, OLDER_LOOSE_NAMED)
        .into_iter()
        .map(|o| {
            let more = if o.total > o.files.len() { format!(" and {} more", o.total - o.files.len()) } else { String::new() };
            let (what, uses) = if o.total == 1 { ("loose file shadows an entry", "the loose copy is") } else { ("loose files shadow entries", "the loose copies are") };
            let message = format!(
                "{} {what} of {} but {uses} not newer than it, so the original engine uses the archived copy (Wraithguard shows the loose one): {}{more}",
                o.total,
                o.archive,
                o.files.join(", ")
            );
            (o.archive, message)
        })
        .collect()
}

#[cfg(test)]
mod older_loose_tests {
    use super::*;
    use std::time::{Duration, SystemTime};

    /// A version-0x100 archive of empty files named `names`.
    fn bsa_bytes(names: &[&str]) -> Vec<u8> {
        let n = names.len();
        let mut name_offs = Vec::new();
        let mut blob = Vec::new();
        for s in names {
            name_offs.push(blob.len() as u32);
            blob.extend_from_slice(s.as_bytes());
            blob.push(0);
        }
        let hash_off = (12 * n + blob.len()) as u32;
        let mut b = Vec::new();
        for v in [0x100u32, hash_off, n as u32] {
            b.extend_from_slice(&v.to_le_bytes());
        }
        for _ in 0..n {
            b.extend_from_slice(&[0; 8]); // size 0, offset 0
        }
        for o in name_offs {
            b.extend_from_slice(&o.to_le_bytes());
        }
        b.extend_from_slice(&blob);
        b.extend_from_slice(&vec![0u8; 8 * n]);
        b
    }

    fn set_time(p: &std::path::Path, t: SystemTime) {
        std::fs::File::options().write(true).open(p).unwrap().set_modified(t).unwrap();
    }

    #[test]
    fn loose_not_newer_than_the_archive_is_listed_and_capped() {
        let dir = std::env::temp_dir().join(format!("wg_older_loose_{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let data = dir.join("Data Files");
        std::fs::create_dir_all(data.join("meshes")).unwrap();
        let names = ["meshes\\old.nif", "meshes\\new.nif", "meshes\\only_packed.nif", "meshes\\a.nif", "meshes\\b.nif"];
        let bsa = data.join("Test.bsa");
        std::fs::write(&bsa, bsa_bytes(&names)).unwrap();
        let base = SystemTime::now() - Duration::from_secs(10_000);
        set_time(&bsa, base);
        for (f, delta) in [("old", -100i64), ("new", 100), ("a", -5), ("b", 0)] {
            let p = data.join(format!("meshes/{f}.nif"));
            std::fs::write(&p, b"x").unwrap();
            let t = if delta < 0 { base - Duration::from_secs(-delta as u64) } else { base + Duration::from_secs(delta as u64) };
            set_time(&p, t);
        }
        let mut vfs = Vfs::with_roots(&[("Data Files".to_string(), data.clone())]);
        assert!(vfs.add_archives(&[bsa]).is_empty());
        let all = older_loose_files(&vfs, 20);
        // old, a and b (the same time as the archive: not later, so the archive wins); not new, not the packed-only one.
        assert_eq!(all, vec![OlderLoose { archive: "Test.bsa".into(), total: 3, files: vec!["meshes\\old.nif".into(), "meshes\\a.nif".into(), "meshes\\b.nif".into()] }]);
        let capped = older_loose_files(&vfs, 2);
        assert_eq!((capped[0].total, capped[0].files.len()), (3, 2));
        let _ = std::fs::remove_dir_all(&dir);
    }
}
