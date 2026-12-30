//! Where a moved exterior reference stands: the shared move cases
//! (tests/fixtures/move_cases.json at the repository's root), which the Python Editor runs
//! too. Each case's plugins are built as bytes and loaded through the engine's merge
//! (`viewcore::world::World::load_with`), then every exterior cell is searched for the
//! reference. The byte helpers are Robin Hjelte's (MIT), from Gardenfell's
//! `gardenfell-world/tests/round18gf.rs`.

use viewcore::json::{parse, Val};
use viewcore::vfs::Vfs;
use viewcore::world::{LoadOpts, World};
use std::path::PathBuf;

const CASES: &str = include_str!("../../../tests/fixtures/move_cases.json");

// ---- a plugin as bytes (round18gf.rs) -----------------------------------------------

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

fn header(masters: &[String], records: u32) -> Vec<u8> {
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

fn stat(id: &str, mesh: &str) -> Vec<u8> {
    rec(b"STAT", 0, &[sub(b"NAME", &zstr(id)), sub(b"MODL", &zstr(mesh))])
}

fn exterior(gx: i32, gy: i32, body: &[Vec<u8>]) -> Vec<u8> {
    let mut d = 2u32.to_le_bytes().to_vec();
    d.extend_from_slice(&gx.to_le_bytes());
    d.extend_from_slice(&gy.to_le_bytes());
    let mut subs = vec![sub(b"NAME", &zstr("")), sub(b"DATA", &d)];
    subs.extend_from_slice(body);
    rec(b"CELL", 0, &subs)
}

/// A point inside a grid square.
fn inside(g: (i32, i32)) -> (f32, f32) {
    (g.0 as f32 * 8192.0 + 10.0, g.1 as f32 * 8192.0 + 10.0)
}

/// One reference record: MVRF/CNDT first when it moves, then FRMR/NAME and either DATA
/// (placed where it moves to, or at home) or DELE.
fn reference(word: u32, id: &str, deleted: bool, home: (i32, i32), to: Option<(i32, i32)>) -> Vec<u8> {
    let mut out = Vec::new();
    if let Some((gx, gy)) = to {
        let mut g = gx.to_le_bytes().to_vec();
        g.extend_from_slice(&gy.to_le_bytes());
        out.extend([sub(b"MVRF", &word.to_le_bytes()), sub(b"CNDT", &g)].concat());
    }
    out.extend([sub(b"FRMR", &word.to_le_bytes()), sub(b"NAME", &zstr(id))].concat());
    if deleted {
        out.extend(sub(b"DELE", &[0u8; 4]));
    } else {
        let (x, y) = inside(to.unwrap_or(home));
        let mut data = Vec::new();
        for v in [x, y, 0.0, 0.0, 0.0, 0.0] {
            data.extend_from_slice(&v.to_le_bytes());
        }
        out.extend(sub(b"DATA", &data));
    }
    out
}

struct Dir(PathBuf);

impl Dir {
    fn new(tag: &str) -> Dir {
        let d = std::env::temp_dir().join(format!("wg-moves-{}-{}", tag, std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        Dir(d)
    }
}

impl Drop for Dir {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

fn grid(v: &Val) -> Option<(i32, i32)> {
    let a = v.as_arr()?;
    Some((a[0].as_i64()? as i32, a[1].as_i64()? as i32))
}

/// Every exterior cell the case's reference stands in, as the engine merges the plugins.
fn stands_in(case: &Val, tag: &str) -> Vec<(i32, i32)> {
    const HOME: (i32, i32) = (1, 1);
    let d = Dir::new(tag);
    let mut paths = Vec::new();
    // Every grid a move sends it to is a cell the master states: the game leaves a reference moved to a cell no plugin has
    // in its home cell (Wraithguard r106 2, `cs-ghidra/archive/r106_replaced_refs_cell_cache_loot_bag.md`), and these cases
    // are about where moves put it, not about missing cells.
    let mut dests: Vec<(i32, i32)> = Vec::new();
    for p in case.get("plugins").and_then(Val::as_arr).unwrap() {
        for r in p.get("refs").and_then(Val::as_arr).unwrap() {
            if let Some(g) = grid(&r.as_arr().unwrap()[3]) {
                if g != HOME && !dests.contains(&g) {
                    dests.push(g);
                }
            }
        }
    }
    for p in case.get("plugins").and_then(Val::as_arr).unwrap() {
        let name = p.str_or("name", "");
        let masters: Vec<String> =
            p.get("masters").and_then(Val::as_arr).unwrap().iter().map(|m| m.as_str().unwrap().to_string()).collect();
        let mut body = Vec::new();
        for r in p.get("refs").and_then(Val::as_arr).unwrap() {
            let r = r.as_arr().unwrap();
            let word = ((r[0].as_i64().unwrap() as u32) << 24) | r[1].as_i64().unwrap() as u32;
            body.push(reference(word, "rock", r[2].as_bool().unwrap(), HOME, grid(&r[3])));
        }
        let mut records = Vec::new();
        if masters.is_empty() {
            records.push(stat("rock", "f\\rock.nif"));
            records.extend(dests.iter().map(|g| exterior(g.0, g.1, &[])));
        }
        records.push(exterior(HOME.0, HOME.1, &body));
        let mut bytes = header(&masters, records.len() as u32);
        for r in &records {
            bytes.extend_from_slice(r);
        }
        let path = d.0.join(&name);
        std::fs::write(&path, bytes).unwrap();
        paths.push(path);
    }
    let vfs = Vfs::with_roots(&[("t".to_string(), d.0.clone())]);
    let w = World::load_with(&paths, &vfs, true, &LoadOpts::default());
    let mut at: Vec<(i32, i32)> =
        w.cells.iter().filter(|(_, c)| c.refs.values().any(|r| r.id == "rock")).map(|(g, _)| *g).collect();
    at.sort();
    at
}

#[test]
fn every_move_case_stands_where_the_editor_says() {
    let cases = parse(CASES).unwrap();
    let mut failed = Vec::new();
    for (i, case) in cases.get("cases").and_then(Val::as_arr).unwrap().iter().enumerate() {
        let name = case.str_or("name", "");
        let got = stands_in(case, &i.to_string());
        // An open case pins each side's answer apart (`expect.engine`).
        let expect = case.get("expect").unwrap();
        let expect = expect.get("engine").unwrap_or(expect);
        let want: Vec<(i32, i32)> = expect.as_arr().unwrap().iter().map(|g| grid(g).unwrap()).collect();
        if want != got {
            failed.push(format!("{name}: want {want:?}, the engine has {got:?}"));
        }
    }
    assert!(failed.is_empty(), "{}", failed.join("\n"));
}

// ---- a plain record after a move (Phase 2b, cs-ghidra/archive/r4.md) ---------------------------

/// A reference of `rock` at `pos` with scale `scale` (`XSCL`), moved to `to` when given; the
/// way the Construction Set writes a full record (DATA always, XSCL when it is not 1).
fn rock(word: u32, pos: (f32, f32), scale: f32, to: Option<(i32, i32)>) -> Vec<u8> {
    let mut out = Vec::new();
    if let Some((gx, gy)) = to {
        let mut g = gx.to_le_bytes().to_vec();
        g.extend_from_slice(&gy.to_le_bytes());
        out.extend([sub(b"MVRF", &word.to_le_bytes()), sub(b"CNDT", &g)].concat());
    }
    out.extend([sub(b"FRMR", &word.to_le_bytes()), sub(b"NAME", &zstr("rock"))].concat());
    if scale != 1.0 {
        out.extend(sub(b"XSCL", &scale.to_le_bytes()));
    }
    let mut data = Vec::new();
    for v in [pos.0, pos.1, 0.0, 0.0, 0.0, 0.0] {
        data.extend_from_slice(&v.to_le_bytes());
    }
    out.extend(sub(b"DATA", &data));
    out
}

/// A.esm creates `rock` (index 1) at (1, 1); B.esp moves it to `dest`; C.esp has a plain record
/// for it in (1, 1), scale 1.5 at a position of its own. The merged world.
fn a_b_c(tag: &str, dest: (i32, i32)) -> World {
    let d = Dir::new(tag);
    let masters = vec!["A.esm".to_string()];
    let files: Vec<(&str, Vec<String>, Vec<u8>)> = vec![
        ("A.esm", vec![], rock(1, inside((1, 1)), 1.0, None)),
        ("B.esp", masters.clone(), rock(1 | 1 << 24, inside(dest), 1.0, Some(dest))),
        ("C.esp", masters, rock(1 | 1 << 24, (8192.0 + 500.0, 8192.0 + 700.0), 1.5, None)),
    ];
    let mut paths = Vec::new();
    for (name, m, body) in files {
        let mut records = Vec::new();
        if m.is_empty() {
            // The master states the cell B moves it to (r106 2: a move to a cell no plugin has stays home).
            records.extend([stat("rock", "f\\rock.nif"), exterior(dest.0, dest.1, &[])]);
        }
        records.push(exterior(1, 1, &[body]));
        let mut bytes = header(&m, records.len() as u32);
        for r in &records {
            bytes.extend_from_slice(r);
        }
        let path = d.0.join(name);
        std::fs::write(&path, bytes).unwrap();
        paths.push(path);
    }
    let vfs = Vfs::with_roots(&[("t".to_string(), d.0.clone())]);
    World::load_with(&paths, &vfs, true, &LoadOpts::default())
}

fn rocks(w: &World, g: (i32, i32)) -> Vec<(f32, [f32; 3])> {
    w.cells.get(&g).map(|c| c.refs.values().filter(|r| r.id == "rock").map(|r| (r.scale, r.pos)).collect()).unwrap_or_default()
}

#[test]
fn a_plain_record_after_a_move_to_the_next_cell_edits_it_where_it_stands() {
    let w = a_b_c("next", (2, 1));
    // One rock, in B's cell, with C's scale and C's position; none left at home.
    assert_eq!(rocks(&w, (2, 1)), vec![(1.5, [8692.0, 8892.0, 0.0])]);
    assert!(rocks(&w, (1, 1)).is_empty());
}

#[test]
fn a_plain_record_after_a_move_far_away_is_still_one_reference_at_the_destination() {
    let w = a_b_c("far", (4, 1));
    // The lookup always finds the reference (`cs-ghidra/archive/r5.md`): one rock, at B's destination,
    // with C's scale and position; none at home. (The model has no interior destination: a move
    // names an exterior grid.)
    assert_eq!(rocks(&w, (4, 1)), vec![(1.5, [8692.0, 8892.0, 0.0])]);
    assert!(rocks(&w, (1, 1)).is_empty());
}

/// A reference's XSCL as Morrowind.exe keeps it (`cs-ghidra/archive/r44_cells.md` 2.1): printed with
/// two decimals and read back, then clamped to 0.5-2.0. Before, the Preview drew 2.567 and 0.25
/// as written.
#[test]
fn a_reference_scale_is_drawn_with_two_decimals_within_half_and_double() {
    let d = Dir::new("xscl");
    let body = [rock(1, inside((1, 1)), 2.567, None), rock(2, inside((1, 1)), 0.25, None), rock(3, inside((1, 1)), 1.234, None)].concat();
    let records = [stat("rock", "f\\rock.nif"), exterior(1, 1, &[body])];
    let mut bytes = header(&[], records.len() as u32);
    for r in &records {
        bytes.extend_from_slice(r);
    }
    let path = d.0.join("A.esm");
    std::fs::write(&path, bytes).unwrap();
    let vfs = Vfs::with_roots(&[("t".to_string(), d.0.clone())]);
    let w = World::load_with(&[path], &vfs, true, &LoadOpts::default());
    let mut scales: Vec<f32> = rocks(&w, (1, 1)).into_iter().map(|(s, _)| s).collect();
    scales.sort_by(f32::total_cmp);
    assert_eq!(scales, vec![0.5, 1.23, 2.0]);
}
