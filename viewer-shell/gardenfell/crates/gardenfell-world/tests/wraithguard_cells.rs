//! Wraithguard's cell-loading rules from Morrowind.exe (`cs-ghidra/r44_cells.md`): patch 0038,
//! the reference a later plugin's record edits is found in the cell being loaded only, by its
//! full id and then by the low 24 bits of its number; patch 0039, an interior's water level.
#![allow(dead_code)]

use gardenfell_install::vfs::Vfs;
use gardenfell_tes3::land::VERTS;
use gardenfell_world::world::{LoadOpts, World};
use std::path::PathBuf;

fn sub(tag: &[u8; 4], data: &[u8]) -> Vec<u8> {
    let mut v = tag.to_vec();
    v.extend_from_slice(&(data.len() as u32).to_le_bytes());
    v.extend_from_slice(data);
    v
}

fn zstr(s: &str) -> Vec<u8> {
    let mut v = s.as_bytes().to_vec();
    v.push(0);
    v
}

fn rec(tag: &[u8; 4], flags: u32, subs: &[Vec<u8>]) -> Vec<u8> {
    let body: Vec<u8> = subs.concat();
    let mut v = tag.to_vec();
    v.extend_from_slice(&(body.len() as u32).to_le_bytes());
    v.extend_from_slice(&0u32.to_le_bytes());
    v.extend_from_slice(&flags.to_le_bytes());
    v.extend_from_slice(&body);
    v
}

/// The TES3 header: version 1.3, type 0, author, description, record count, then one
/// MAST/DATA pair per master.
fn header(masters: &[&str], records: u32) -> Vec<u8> {
    let mut hedr = Vec::with_capacity(300);
    hedr.extend_from_slice(&1.3f32.to_le_bytes());
    hedr.extend_from_slice(&0u32.to_le_bytes());
    hedr.extend_from_slice(&[0u8; 32]);
    hedr.extend_from_slice(&[0u8; 256]);
    hedr.extend_from_slice(&records.to_le_bytes());
    let mut subs = vec![sub(b"HEDR", &hedr)];
    for m in masters {
        subs.push(sub(b"MAST", &zstr(m)));
        subs.push(sub(b"DATA", &0u64.to_le_bytes()));
    }
    rec(b"TES3", 0, &subs)
}

fn stat(id: &str, mesh: &str, flags: u32) -> Vec<u8> {
    rec(b"STAT", flags, &[sub(b"NAME", &zstr(id)), sub(b"MODL", &zstr(mesh))])
}

fn cell_data(flags: u32, gx: i32, gy: i32) -> Vec<u8> {
    let mut d = flags.to_le_bytes().to_vec();
    d.extend_from_slice(&gx.to_le_bytes());
    d.extend_from_slice(&gy.to_le_bytes());
    sub(b"DATA", &d)
}

fn frmr(word: u32, id: &str, x: f32, y: f32) -> Vec<u8> {
    let mut data = Vec::new();
    for v in [x, y, 0.0, 0.0, 0.0, 0.0] {
        data.extend_from_slice(&v.to_le_bytes());
    }
    [sub(b"FRMR", &word.to_le_bytes()), sub(b"NAME", &zstr(id)), sub(b"DATA", &data)].concat()
}

fn mvrf(word: u32, gx: i32, gy: i32) -> Vec<u8> {
    let mut g = gx.to_le_bytes().to_vec();
    g.extend_from_slice(&gy.to_le_bytes());
    [sub(b"MVRF", &word.to_le_bytes()), sub(b"CNDT", &g)].concat()
}

fn nam0(n: u32) -> Vec<u8> {
    sub(b"NAM0", &n.to_le_bytes())
}

fn exterior(gx: i32, gy: i32, body: &[Vec<u8>]) -> Vec<u8> {
    let mut subs = vec![sub(b"NAME", &zstr("")), cell_data(2, gx, gy)];
    subs.extend_from_slice(body);
    rec(b"CELL", 0, &subs)
}

fn interior(name: &str, body: &[Vec<u8>]) -> Vec<u8> {
    let mut subs = vec![sub(b"NAME", &zstr(name)), cell_data(1, 0, 0)];
    subs.extend_from_slice(body);
    rec(b"CELL", 0, &subs)
}

fn land(gx: i32, gy: i32, data_flags: Option<u32>, heights: Option<f32>, vtex: bool) -> Vec<u8> {
    let mut g = gx.to_le_bytes().to_vec();
    g.extend_from_slice(&gy.to_le_bytes());
    let mut subs = vec![sub(b"INTV", &g)];
    if let Some(f) = data_flags {
        subs.push(sub(b"DATA", &f.to_le_bytes()));
    }
    if let Some(h) = heights {
        // One base height and all-zero deltas: a flat cell at `h` after the ×8.
        let mut v = (h / 8.0).to_le_bytes().to_vec();
        v.extend_from_slice(&[0u8; VERTS * VERTS + 3]);
        subs.push(sub(b"VHGT", &v));
    }
    if vtex {
        subs.push(sub(b"VTEX", &[0u8; 512]));
    }
    rec(b"LAND", 0, &subs)
}

struct Dir(PathBuf);

impl Dir {
    fn new(tag: &str) -> Dir {
        let d = std::env::temp_dir().join(format!("gfwgcells-{}-{}", tag, std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        Dir(d)
    }
    fn plugin(&self, name: &str, masters: &[&str], records: &[Vec<u8>]) -> PathBuf {
        let mut bytes = header(masters, records.len() as u32);
        for r in records {
            bytes.extend_from_slice(r);
        }
        let p = self.0.join(name);
        std::fs::write(&p, bytes).unwrap();
        p
    }
    fn load(&self, paths: &[PathBuf], opts: &LoadOpts) -> World {
        let vfs = Vfs::with_roots(&[("t".to_string(), self.0.clone())]);
        World::load_with(paths, &vfs, true, opts)
    }
}

impl Drop for Dir {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

fn ids(w: &World, grid: (i32, i32)) -> Vec<String> {
    let mut v: Vec<String> =
        w.cells.get(&grid).map(|c| c.refs.values().map(|r| r.id.clone()).collect()).unwrap_or_default();
    v.sort();
    v
}


fn interior_flags(name: &str, flags: u32, body: &[Vec<u8>]) -> Vec<u8> {
    let mut subs = vec![sub(b"NAME", &zstr(name)), cell_data(flags, 0, 0)];
    subs.extend_from_slice(body);
    rec(b"CELL", 0, &subs)
}

// ---- patch 0038: a replaced reference is found within the cell being loaded -------------

/// B's own new reference 5 (master byte 0) lands in a cell where A has a reference 5: the
/// game looks it up by the low 24 bits and B's record edits A's rock (one object, B's tree);
/// OpenMW keys by the full id and keeps both. In a cell with no reference 5 it is new.
#[test]
fn a_plugins_own_reference_takes_over_a_masters_with_the_same_number_in_that_cell_only() {
    let d = Dir::new("low");
    let a = d.plugin(
        "A.esm",
        &[],
        &[
            stat("rock", "f\\rock.nif", 0),
            stat("tree", "f\\tree.nif", 0),
            exterior(1, 1, &[nam0(1), frmr(5, "rock", 8192.0 + 10.0, 8192.0 + 10.0)]),
            exterior(2, 1, &[nam0(1), frmr(6, "rock", 2.0 * 8192.0 + 10.0, 8192.0 + 10.0)]),
        ],
    );
    let b = d.plugin(
        "B.esp",
        &["A.esm"],
        &[
            exterior(1, 1, &[nam0(1), frmr(5, "tree", 8192.0 + 20.0, 8192.0 + 20.0)]),
            exterior(2, 1, &[nam0(1), frmr(5, "tree", 2.0 * 8192.0 + 20.0, 8192.0 + 20.0)]),
        ],
    );
    let game = d.load(&[a.clone(), b.clone()], &LoadOpts::default());
    assert_eq!(ids(&game, (1, 1)), vec!["tree".to_string()], "B's 5 edits A's 5 in this cell");
    let r = game.cells[&(1, 1)].refs.values().next().unwrap();
    assert_eq!((r.num.content_file, r.num.index, r.plugin), (0, 5, 1), "A's reference, B's record");
    assert_eq!(ids(&game, (2, 1)), vec!["rock".to_string(), "tree".to_string()], "no 5 there: a new reference");
    assert_eq!(game.stats.refs_low_index, 1);
    let openmw = d.load(&[a, b], &LoadOpts { ref_low_index: false, ..Default::default() });
    assert_eq!(ids(&openmw, (1, 1)), vec!["rock".to_string(), "tree".to_string()]);
    assert_eq!(openmw.stats.refs_low_index, 0);
}

/// A record for a master's reference that is not in the cell (C names A's 9, which A put in
/// another cell) edits the reference of this cell with the same number, as the game's second
/// lookup does; the A reference in the other cell stays where it is.
#[test]
fn a_masters_reference_not_in_the_cell_is_found_by_its_number_there() {
    let d = Dir::new("scope");
    let a = d.plugin(
        "A.esm",
        &[],
        &[
            stat("rock", "f\\rock.nif", 0),
            exterior(1, 1, &[nam0(1), frmr(9, "rock", 8192.0 + 10.0, 8192.0 + 10.0)]),
            interior_flags("Room", 1, &[nam0(1), frmr(3, "rock", 0.0, 0.0)]),
        ],
    );
    let b = d.plugin("B.esp", &["A.esm"], &[interior_flags("Room", 1, &[nam0(1), frmr(9, "rock", 1.0, 0.0)])]);
    let c = d.plugin("C.esp", &["A.esm", "B.esp"], &[interior_flags("Room", 1, &[nam0(1), frmr(0x0100_0009, "rock", 5.0, 0.0), frmr(0x0200_0003, "rock", 7.0, 0.0)])]);
    let w = d.load(&[a, b, c], &LoadOpts::default());
    let room = &w.interiors["room"];
    // B's 9 is B's own reference (no 9 in the room); C's A-9 finds it by number; C's B-3 finds A's 3.
    let mut got: Vec<(i32, u32, f32)> = room.refs.values().map(|r| (r.num.content_file, r.num.index, r.pos[0])).collect();
    got.sort_by(|x, y| x.partial_cmp(y).unwrap());
    assert_eq!(got, vec![(0, 3, 7.0), (1, 9, 5.0)]);
    assert_eq!(w.cells[&(1, 1)].refs.len(), 1, "A's 9 in the exterior untouched");
}

// ---- patch 0039: an interior's water ---------------------------------------------------

fn whgt(v: f32) -> Vec<u8> {
    sub(b"WHGT", &v.to_le_bytes())
}

fn intv(v: i32) -> Vec<u8> {
    sub(b"INTV", &v.to_le_bytes())
}

/// WHGT and the older INTV are one field: the last one read wins (before, WHGT won wherever a
/// record had both).
#[test]
fn of_whgt_and_intv_the_last_read_wins() {
    let d = Dir::new("whgt");
    let a = d.plugin("A.esm", &[], &[interior_flags("Pool", 3, &[whgt(-12.5), intv(-760)]), interior_flags("Bath", 3, &[intv(-760), whgt(-12.5)])]);
    let w = d.load(&[a], &LoadOpts::default());
    assert_eq!(w.interiors["pool"].water, Some(-760.0));
    assert_eq!(w.interiors["bath"].water, Some(-12.5));
}

/// A room that behaves like an exterior (0x80) has the sea's water at 0 whatever its WHGT says
/// and whether or not its water bit is set; and a later record that makes a room behave like an
/// exterior drops the level an earlier one stated. Before, the canton took its WHGT, and one with
/// its water bit clear had none.
#[test]
fn a_room_behaving_like_an_exterior_has_water_at_zero() {
    let d = Dir::new("quasi");
    let a = d.plugin(
        "A.esm",
        &[],
        &[
            interior_flags("Canton", 1 | 2 | 0x80, &[whgt(-300.0)]),
            interior_flags("Plaza", 1 | 0x80, &[]),
            interior_flags("Cave", 1 | 2, &[intv(-500)]),
        ],
    );
    let b = d.plugin("B.esp", &["A.esm"], &[interior_flags("Cave", 1 | 0x80, &[])]);
    let c = d.plugin("C.esp", &["A.esm", "B.esp"], &[interior_flags("Cave", 1 | 2, &[])]);
    let w = d.load(&[a.clone()], &LoadOpts::default());
    assert_eq!(w.interiors["canton"].water, Some(0.0));
    assert_eq!(w.interiors["plaza"].water, Some(0.0), "the water bit is forced on");
    assert_eq!(w.interiors["cave"].water, Some(-500.0));
    let w = d.load(&[a.clone(), b.clone()], &LoadOpts::default());
    assert_eq!(w.interiors["cave"].water, Some(0.0));
    let w = d.load(&[a, b, c], &LoadOpts::default());
    assert_eq!(w.interiors["cave"].water, Some(0.0), "the level was reset when it behaved like an exterior");
}
