//! Timing probe for "Test/Fix all path grids" (`Editor::test_all_pathgrids`): how long the dry run takes cold
//! (the PGRDs read, the lands and cells' water looked up) and warm, over the plugins in the folders of
//! WG_DATA (a list in the platform's path separator; every plugin in them joins the order, by name).
//! Not run with the normal tests (`#[ignore]`). From `viewer-shell/editcore`:
//!
//!   WG_DATA="../ui/tests/fixture/Data Files" cargo test --release --test probe_pathgrids_all -- --ignored --nocapture
//!
//! WG_SYNTH=619 instead writes that many plugins of its own (to the temp folder), each with six exterior
//! cells (a land, a path grid of 60 points, some of them invalid), two flooded interiors with grids, and
//! a few hundred references in each cell - the shape of a big load order - and times that.

use std::path::PathBuf;
use std::time::Instant;

use editcore::edit::Editor;
use editcore::queue::PatchQueue;
use editcore::session::Session;

#[test]
#[ignore]
fn time_the_dry_run() {
    let mut plugins: Vec<(String, PathBuf)> = Vec::new();
    let synth: usize = std::env::var("WG_SYNTH").ok().and_then(|n| n.parse().ok()).unwrap_or(0);
    if synth > 0 {
        plugins = synthetic(synth);
    }
    let dirs = if synth > 0 { String::new() } else { std::env::var("WG_DATA").expect("set WG_DATA to data folders (or WG_SYNTH)") };
    for dir in std::env::split_paths(&dirs).filter(|d| !d.as_os_str().is_empty()) {
        let mut found: Vec<(String, PathBuf)> = std::fs::read_dir(dir)
            .expect("cannot read a WG_DATA folder")
            .flatten()
            .filter_map(|e| {
                let p = e.path();
                let ext = p.extension()?.to_str()?.to_ascii_lowercase();
                matches!(ext.as_str(), "esm" | "esp" | "omwaddon" | "omwgame").then(|| (p.file_name().unwrap().to_string_lossy().into_owned(), p))
            })
            .collect();
        found.sort_by_key(|a| (!a.0.to_lowercase().ends_with(".esm"), a.0.to_lowercase()));
        plugins.extend(found);
    }
    println!("{} plugin(s)", plugins.len());
    let mut ed = Editor::new(Session::new(plugins), PatchQueue::new(), None);
    for round in ["cold", "warm"] {
        let t = Instant::now();
        let r = ed.test_all_pathgrids();
        println!("{round}: {:?}: {} grids, {} changed, {} points", t.elapsed(), r["grids"], r["changed"], r["points"]);
    }
    let t = Instant::now();
    let r = ed.fix_all_pathgrids().unwrap();
    println!("fix: {:?}: {}", t.elapsed(), r["message"]);
    let t = Instant::now();
    let r = ed.test_all_pathgrids();
    println!("test after the fix: {:?}: {} changed", t.elapsed(), r["changed"]);
}

/// `count` plugins of the shape described above, in the temp folder.
fn synthetic(count: usize) -> Vec<(String, PathBuf)> {
    use serde_json::json;
    use tes3::esp::{Plugin, TES3Object};
    let dir = std::env::temp_dir().join(format!("wg_pgall_probe_{count}"));
    std::fs::create_dir_all(&dir).unwrap();
    let obj = |v: serde_json::Value| -> TES3Object { serde_json::from_value(v).unwrap() };
    let points = |n: i64, seed: i64| -> Vec<[i64; 3]> { (0..n).map(|i| [(i * 97 + seed * 31) % 8000, (i * 53 + seed * 17) % 8000, ((i * 41 + seed) % 400) - 150]).collect() };
    let pgrd = |at: (i32, i32), name: &str, pts: &[[i64; 3]]| {
        use tes3::esp::{PathGrid, PathGridPoint};
        let n = pts.len();
        let mut g = PathGrid { cell: name.to_string(), ..Default::default() };
        g.data.grid = at;
        g.data.point_count = n as u16;
        g.points = pts.iter().map(|p| PathGridPoint { location: [p[0] as i32, p[1] as i32, p[2] as i32], connection_count: 2, ..Default::default() }).collect();
        g.connections = (0..n).flat_map(|i| [((i + 1) % n) as u32, ((i + n - 1) % n) as u32]).collect();
        TES3Object::PathGrid(g)
    };
    let base_ref = serde_json::to_value(tes3::esp::Reference::default()).unwrap();
    let refs: Vec<serde_json::Value> = (0..300)
        .map(|i| {
            let mut r = base_ref.clone();
            r["refr_index"] = json!(i + 1);
            r["id"] = json!("wg_rock");
            r["translation"] = json!([i as f64, 0.0, 0.0]);
            r
        })
        .collect();
    let mut out = Vec::new();
    for i in 0..count {
        let mut objects = vec![TES3Object::Header(tes3::esp::Header { version: 1.3, ..Default::default() })];
        for c in 0..6 {
            let at = ((i % 40) as i32 - 20, (i / 40) as i32 * 6 + c);
            objects.push(obj(json!({"type": "Cell", "flags": "", "name": "", "data": {"flags": "", "grid": [at.0, at.1]}, "references": refs})));
            objects.push(obj(editcore::places::flat_land(at, if c % 2 == 0 { 120.0 } else { -40.0 }, 0).unwrap()));
            objects.push(pgrd(at, "", &points(60, i as i64 + c as i64)));
        }
        for c in 0..2 {
            let name = format!("Cave {i} {c}");
            objects.push(obj(json!({"type": "Cell", "flags": "", "name": name, "data": {"flags": "IS_INTERIOR | HAS_WATER", "grid": [0, 0]}, "water_height": -20.0, "references": refs})));
            objects.push(pgrd((0, 0), &name, &points(60, i as i64 * 7 + c as i64)));
        }
        let path = dir.join(format!("p{i:04}.esp"));
        Plugin { objects }.save_path(&path).unwrap();
        out.push((format!("p{i:04}.esp"), path));
    }
    out
}
