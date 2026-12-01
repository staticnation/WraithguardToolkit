//! Patch 0007 from Wraithguard (Static): with `LoadOpts::openmw_kinds`, what a placed
//! object of an id defined as two kinds is, as OpenMW resolves it (`esmstore.cpp`:
//! records load into their own kind's store, a deletion erases from that store only, and
//! `rebuildIdsIndex` walks the stores in record-name order, the later overwriting).

use gardenfell_install::vfs::Vfs;
use gardenfell_world::world::{LoadOpts, World};
use std::path::PathBuf;

/// A record as a plugin file holds it: tag, size, header words, then subrecords.
fn record(tag: &[u8; 4], subs: &[(&[u8; 4], &[u8])]) -> Vec<u8> {
    let mut body = Vec::new();
    for (t, d) in subs {
        body.extend_from_slice(*t);
        body.extend_from_slice(&(d.len() as u32).to_le_bytes());
        body.extend_from_slice(d);
    }
    let mut out = tag.to_vec();
    out.extend_from_slice(&(body.len() as u32).to_le_bytes());
    out.extend_from_slice(&[0; 8]);
    out.extend(body);
    out
}

fn header() -> Vec<u8> {
    let mut hedr = vec![0u8; 300];
    hedr[..4].copy_from_slice(&1.3f32.to_le_bytes());
    record(b"TES3", &[(b"HEDR", &hedr)])
}

fn write(dir: &PathBuf, name: &str, parts: &[Vec<u8>]) -> PathBuf {
    let p = dir.join(name);
    std::fs::write(&p, parts.concat()).unwrap();
    p
}

fn tmp(name: &str) -> PathBuf {
    let d = std::env::temp_dir().join(format!("gdn-wg-{name}-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&d);
    std::fs::create_dir_all(&d).unwrap();
    d
}

#[test]
fn an_id_of_two_kinds_is_placed_as_openmw_places_it_whatever_the_order() {
    // A.esp has `wg_clash` as a weapon; B.esp, later, as a misc item. OpenMW keeps both and
    // places the weapon (WEAP's tag outranks MISC's), so the world draws the weapon's mesh.
    let dir = tmp("clash");
    let a = write(&dir, "A.esp", &[header(), record(b"WEAP", &[(b"NAME", b"wg_clash\0"), (b"MODL", b"w\\sword.nif\0")])]);
    let b = write(&dir, "B.esp", &[header(), record(b"MISC", &[(b"NAME", b"WG_Clash\0"), (b"MODL", b"m\\cup.nif\0")])]);
    let w = World::load_with(&[a.clone(), b.clone()], &Vfs::default(), false, &LoadOpts { openmw_kinds: true, ..LoadOpts::default() });
    assert_eq!(w.models.get("wg_clash").map(String::as_str), Some("w\\sword.nif"));
    // The other order places the weapon too.
    let w = World::load_with(&[b, a], &Vfs::default(), false, &LoadOpts { openmw_kinds: true, ..LoadOpts::default() });
    assert_eq!(w.models.get("wg_clash").map(String::as_str), Some("w\\sword.nif"));
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn a_deleted_kind_gives_way_to_the_other() {
    let dir = tmp("dele");
    let a = write(
        &dir,
        "A.esp",
        &[
            header(),
            record(b"WEAP", &[(b"NAME", b"x\0"), (b"MODL", b"w\\sword.nif\0")]),
            record(b"MISC", &[(b"NAME", b"x\0"), (b"MODL", b"m\\cup.nif\0")]),
        ],
    );
    let b = write(&dir, "B.esp", &[header(), record(b"WEAP", &[(b"NAME", b"x\0"), (b"DELE", &[0; 4])])]);
    let w = World::load_with(&[a, b], &Vfs::default(), false, &LoadOpts { openmw_kinds: true, ..LoadOpts::default() });
    assert_eq!(w.models.get("x").map(String::as_str), Some("m\\cup.nif"));
    let _ = std::fs::remove_dir_all(&dir);
}

/// Patch 0026: `LoadOpts::pose_kf` is asked, for each mesh whose hull is read, whether it is a
/// Biped creature's - the answer the pre-read beside the merge could not have - and with it unset
/// the read is as it always was (`kf_beside`).
#[test]
fn the_hull_pose_hook_is_asked_whether_the_mesh_is_biped() {
    use gardenfell_world::world::PoseKf;
    use std::sync::{Arc, Mutex};
    let dir = tmp("posekf");
    let flag = |f: u32| f.to_le_bytes();
    let crea = |id: &[u8], mesh: &[u8], f: u32| record(b"CREA", &[(b"NAME", id), (b"MODL", mesh), (b"FLAG", &flag(f)), (b"NPDT", &[0u8; 96])]);
    let frmr = |n: u32, id: &[u8]| {
        [record_sub(b"FRMR", &n.to_le_bytes()), record_sub(b"NAME", id), record_sub(b"DATA", &[0u8; 24])].concat()
    };
    let mut cell = record(b"CELL", &[(b"NAME", b"wgroom\0"), (b"DATA", &[1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])]);
    // The references are subrecords of the cell record: rebuild it with them appended.
    let refs = [frmr(1, b"wg_bip\0"), frmr(2, b"wg_plain\0")].concat();
    let body_len = (cell.len() - 16 + refs.len()) as u32;
    cell[4..8].copy_from_slice(&body_len.to_le_bytes());
    cell.extend(refs);
    let p = write(&dir, "A.esp", &[header(), crea(b"wg_bip\0", b"r\\bip.nif\0", 1), crea(b"wg_plain\0", b"r\\plain.nif\0", 0), cell]);
    let data = dir.join("data");
    std::fs::create_dir_all(data.join("meshes/r")).unwrap();
    std::fs::write(data.join("meshes/r/bip.nif"), b"not a nif").unwrap();
    std::fs::write(data.join("meshes/r/plain.nif"), b"not a nif").unwrap();
    let vfs = Vfs::with_roots(&[("data".to_string(), data)]);

    let calls: Arc<Mutex<Vec<(String, bool)>>> = Default::default();
    let seen = calls.clone();
    let pose_kf = Some(PoseKf(Arc::new(move |v, mesh, biped| {
        seen.lock().unwrap().push((mesh.to_ascii_lowercase(), biped));
        gardenfell_world::world::kf_beside(v, mesh)
    })));
    let w = World::load_with(&[p.clone()], &vfs, false, &LoadOpts { pose_kf, ..LoadOpts::default() });
    assert!(w.is_biped_mesh("r\\bip.nif") && !w.is_biped_mesh("r\\plain.nif"));
    let calls = calls.lock().unwrap();
    assert!(calls.iter().any(|(m, b)| m == "r\\bip.nif" && *b), "a Biped mesh is asked with true: {calls:?}");
    assert!(!calls.iter().any(|(m, b)| m == "r\\plain.nif" && *b), "a plain one never is: {calls:?}");
    assert!(calls.iter().any(|(m, _)| m == "r\\plain.nif"), "and it is asked: {calls:?}");
    // Unset: the same world, no hook to ask.
    let plain = World::load_with(&[p], &vfs, false, &LoadOpts::default());
    assert_eq!((plain.stats.mesh_wanted, plain.stats.meshes), (w.stats.mesh_wanted, w.stats.meshes));
}

fn record_sub(tag: &[u8; 4], d: &[u8]) -> Vec<u8> {
    let mut o = tag.to_vec();
    o.extend_from_slice(&(d.len() as u32).to_le_bytes());
    o.extend_from_slice(d);
    o
}
