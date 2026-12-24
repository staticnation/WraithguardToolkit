//! The animation file beside a mesh, by the game's rule (`cs-ghidra/archive/r26.md` 7): the path
//! builder puts an X before the file name, so `Meshes\<dir>\X<name>.NIF` walks by
//! `Meshes\<dir>\X<name>.KF`. `kf_beside` is handed the X mesh's path (`x_twin` makes it)
//! and reads the `.kf` with the same stem, whatever the case.

use viewcore::vfs::Vfs;
use viewcore::world::{kf_beside, x_twin};

/// A Tamriel Rebuilt bonelord's animation, from Gardenfell's own fixtures (read, not changed).
const KF: &[u8] = include_bytes!("../../gardenfell/crates/gardenfell-nif/tests/fixtures/xtr_cr_bonelord_grt_01.kf");

fn root(tag: &str, files: &[&str]) -> (std::path::PathBuf, Vfs) {
    let d = std::env::temp_dir().join(format!("wg-kf-{}-{}", tag, std::process::id()));
    let _ = std::fs::remove_dir_all(&d);
    for f in files {
        let p = d.join(f);
        std::fs::create_dir_all(p.parent().unwrap()).unwrap();
        std::fs::write(&p, if f.to_ascii_lowercase().ends_with(".kf") { KF } else { b"not a mesh" }).unwrap();
    }
    let v = Vfs::with_roots(&[("test".to_string(), d.clone())]);
    (d, v)
}

#[test]
fn the_x_kf_beside_the_x_nif_is_found() {
    let (d, v) = root("both", &["Meshes/r/Xsiltstrider.NIF", "Meshes/r/Xsiltstrider.KF"]);
    let twin = x_twin(&v, "r\\siltstrider.nif").expect("the X mesh is there");
    assert!(twin.to_ascii_lowercase().ends_with("r\\xsiltstrider.nif"), "{twin}");
    let kf = kf_beside(&v, &twin).expect("Xsiltstrider.KF is found beside Xsiltstrider.NIF");
    assert!(kf.idle().is_some(), "the file read is the animation");
    let _ = std::fs::remove_dir_all(d);
}

#[test]
fn the_x_kf_is_found_with_no_x_nif_when_asked_by_its_path() {
    // The game with SkipKFExtraction asks only for the X .kf; the plain mesh has no .kf of its own.
    let (d, v) = root("kfonly", &["Meshes/r/Xsiltstrider.KF", "Meshes/r/siltstrider.nif"]);
    assert!(kf_beside(&v, "r\\xsiltstrider.nif").is_some(), "the X .kf, case aside");
    assert!(kf_beside(&v, "r\\siltstrider.nif").is_none(), "the plain name has no .kf: the animation is the X one's");
    let _ = std::fs::remove_dir_all(d);
}
